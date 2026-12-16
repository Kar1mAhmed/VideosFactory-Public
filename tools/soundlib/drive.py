"""Google Drive access for the sound library.

    uv run soundlib drive-auth      # once: browser consent, saves the refresh token
    uv run soundlib drive-sync      # upload library MP3s (resumable, safe to stop and restart)
    uv run soundlib drive-sync --archives   # afterwards: back up D:/sound-library/downloads

Credentials live outside every repo, in %USERPROFILE%/.config/videosfactory/:
  google-oauth-client.json   the "Desktop app" OAuth client from the VideosFactory Library Cloud project
  google-drive-token.json    the refresh token this tool gets (scope drive.file: only files it uploads)
  gdrive-key.txt             the one-line value for the dashboard's Configuration page (Google Drive)

Nothing here prints a secret.
"""

from __future__ import annotations

import base64
import hashlib
import http.server
import json
import os
import secrets
import threading
import time
import urllib.parse
import webbrowser
from pathlib import Path

import httpx

CONFIG = Path(os.environ.get("VF_CONFIG_DIR", Path.home() / ".config" / "videosfactory"))
CLIENT_FILE = CONFIG / "google-oauth-client.json"
TOKEN_FILE = CONFIG / "google-drive-token.json"
KEY_FILE = CONFIG / "gdrive-key.txt"
SCOPE = "https://www.googleapis.com/auth/drive.file"
AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
API = "https://www.googleapis.com/drive/v3"
UPLOAD = "https://www.googleapis.com/upload/drive/v3/files"
FOLDER_MIME = "application/vnd.google-apps.folder"


def client() -> dict:
    if not CLIENT_FILE.exists():
        raise SystemExit(f"Missing {CLIENT_FILE}. Download the Desktop OAuth client JSON from Google Cloud first.")
    data = json.loads(CLIENT_FILE.read_text(encoding="utf-8"))
    return data.get("installed") or data["web"]


# ---------------------------------------------------------------- consent


def auth() -> None:
    """Loopback OAuth with PKCE: opens the consent page, catches the code on 127.0.0.1, stores the refresh token."""
    c = client()
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    state = secrets.token_urlsafe(16)
    got: dict = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            if "code" in q or "error" in q:
                got.update({k: v[0] for k, v in q.items()})
                ok = "code" in q and q.get("state", [""])[0] == state
                body = "Google Drive is connected. You can close this tab." if ok else "Something went wrong. Check the terminal."
                self.send_response(200)
                self.send_header("content-type", "text/plain; charset=utf-8")
                self.end_headers()
                self.wfile.write(body.encode())
            else:
                self.send_response(404)
                self.end_headers()

        def log_message(self, *a):
            pass

    server = http.server.HTTPServer(("127.0.0.1", 0), Handler)
    redirect = f"http://127.0.0.1:{server.server_port}"
    url = AUTH_URL + "?" + urllib.parse.urlencode({
        "client_id": c["client_id"],
        "redirect_uri": redirect,
        "response_type": "code",
        "scope": SCOPE,
        "access_type": "offline",
        "prompt": "consent",
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    })
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print("Opening Google's consent page in your browser. Pick the Drive account and click Allow.")
    print("If no browser opens, open this address yourself:\n" + url, flush=True)
    webbrowser.open(url)
    deadline = time.time() + 600
    while "code" not in got and "error" not in got and time.time() < deadline:
        time.sleep(0.5)
    server.shutdown()
    if got.get("state") != state or "code" not in got:
        raise SystemExit(f"Consent did not complete: {got.get('error', 'timed out')}")
    res = httpx.post(TOKEN_URL, data={
        "code": got["code"],
        "client_id": c["client_id"],
        "client_secret": c["client_secret"],
        "redirect_uri": redirect,
        "grant_type": "authorization_code",
        "code_verifier": verifier,
    }, timeout=60)
    if res.status_code != 200:
        raise SystemExit(f"Token exchange failed ({res.status_code}): {res.json().get('error_description', res.text[:200])}")
    tok = res.json()
    if not tok.get("refresh_token"):
        raise SystemExit("Google sent no refresh token. Remove the app's access at myaccount.google.com/permissions and run again.")
    CONFIG.mkdir(parents=True, exist_ok=True)
    TOKEN_FILE.write_text(json.dumps({"refresh_token": tok["refresh_token"], "scope": tok.get("scope", "")}), encoding="utf-8")
    KEY_FILE.write_text(f"{c['client_id']}|{c['client_secret']}|{tok['refresh_token']}", encoding="utf-8")
    d = Drive()
    about = d.get("/about", params={"fields": "user(emailAddress),storageQuota(limit,usage)"})
    q = about.get("storageQuota", {})
    free = (int(q.get("limit", 0)) - int(q.get("usage", 0))) / 1e12 if q.get("limit") else None
    print(f"Connected to {about['user']['emailAddress']}" + (f", {free:.2f} TB free." if free is not None else "."))
    print(f"Saved the refresh token in {TOKEN_FILE} and the Configuration-page value in {KEY_FILE}.")


# ---------------------------------------------------------------- API client


class Throttle:
    """Shared upload speed limit across all worker threads, so a long backup leaves room on the line
    for everything else (the dashboard, git, renders). 0 means no limit."""

    def __init__(self, mb_per_s: float = 0):
        self.rate = mb_per_s * 1e6
        self.lock = threading.Lock()
        self.next_free = time.monotonic()

    def wait(self, nbytes: int) -> None:
        if not self.rate:
            return
        with self.lock:
            now = time.monotonic()
            start = max(now, self.next_free)
            self.next_free = start + nbytes / self.rate
        if start > now:
            time.sleep(start - now)


class Drive:
    """Small Drive v3 client: refreshes its access token by itself and retries rate limits and 5xx."""

    def __init__(self, max_mbps: float = 0):
        if not TOKEN_FILE.exists():
            raise SystemExit("Not connected to Google Drive yet. Run: uv run soundlib drive-auth")
        self.client = client()
        self.refresh_token = json.loads(TOKEN_FILE.read_text(encoding="utf-8"))["refresh_token"]
        self.http = httpx.Client(timeout=httpx.Timeout(60, write=600))
        self.token = ""
        self.expires = 0.0
        self.lock = threading.Lock()
        self.throttle = Throttle(max_mbps)

    def access(self) -> str:
        with self.lock:
            if time.time() > self.expires - 120:
                res = self.http.post(TOKEN_URL, data={
                    "client_id": self.client["client_id"],
                    "client_secret": self.client["client_secret"],
                    "refresh_token": self.refresh_token,
                    "grant_type": "refresh_token",
                })
                if res.status_code != 200:
                    raise SystemExit(f"Google refused the saved token ({res.json().get('error')}). Run: uv run soundlib drive-auth")
                body = res.json()
                self.token, self.expires = body["access_token"], time.time() + int(body.get("expires_in", 3600))
            return self.token

    def request(self, method: str, url: str, **kw) -> httpx.Response:
        for attempt in range(8):
            headers = {**kw.pop("headers", {}), "authorization": f"Bearer {self.access()}"}
            try:
                res = self.http.request(method, url if url.startswith("http") else API + url, headers=headers, **kw)
            except httpx.TransportError:
                time.sleep(min(60, 2 ** attempt))
                kw["headers"] = {k: v for k, v in headers.items() if k != "authorization"}
                continue
            if res.status_code in (429, 500, 502, 503, 504) or (res.status_code == 403 and "rateLimit" in res.text):
                time.sleep(min(60, 2 ** attempt))
                kw["headers"] = {k: v for k, v in headers.items() if k != "authorization"}
                continue
            if res.status_code == 401:
                self.expires = 0
                kw["headers"] = {k: v for k, v in headers.items() if k != "authorization"}
                continue
            return res
        return res

    def get(self, path: str, **kw) -> dict:
        res = self.request("GET", path, **kw)
        res.raise_for_status()
        return res.json()

    def folder(self, name: str, parent: str | None = None) -> str:
        """Find or create a folder this app made (drive.file only sees its own files)."""
        q = f"name = '{name}' and mimeType = '{FOLDER_MIME}' and trashed = false"
        if parent:
            q += f" and '{parent}' in parents"
        found = self.get("/files", params={"q": q, "fields": "files(id)", "spaces": "drive"})["files"]
        if found:
            return found[0]["id"]
        meta = {"name": name, "mimeType": FOLDER_MIME, **({"parents": [parent]} if parent else {})}
        res = self.request("POST", "/files", json=meta, params={"fields": "id"})
        res.raise_for_status()
        return res.json()["id"]

    def upload(self, path: Path, name: str, parent: str, props: dict[str, str], mime: str = "audio/mpeg",
               chunk: int = 8 * 1024 * 1024) -> dict:
        """Resumable upload in chunks (multiples of 256 KiB). Returns {id, md5Checksum, size}."""
        size = path.stat().st_size
        init = self.request(
            "POST", UPLOAD,
            params={"uploadType": "resumable", "fields": "id,md5Checksum,size"},
            json={"name": name, "parents": [parent], "appProperties": props, "mimeType": mime},
            headers={"x-upload-content-type": mime, "x-upload-content-length": str(size)},
        )
        init.raise_for_status()
        session = init.headers["location"]
        if self.throttle.rate:
            # Small chunks keep each burst short; the throttle spaces them out to the average speed.
            chunk = min(chunk, 2 * 1024 * 1024)
        sent = 0
        with path.open("rb") as f:
            while True:
                f.seek(sent)
                data = f.read(chunk)
                end = sent + len(data) - 1
                rng = f"bytes {sent}-{end}/{size}" if data else f"bytes */{size}"
                self.throttle.wait(len(data))
                res = self.request("PUT", session, content=data, headers={"content-range": rng})
                if res.status_code in (200, 201):
                    return res.json()
                if res.status_code == 308:
                    r = res.headers.get("range")
                    sent = int(r.split("-")[1]) + 1 if r else 0
                    continue
                if res.status_code == 404:
                    raise RuntimeError("upload session expired")
                raise RuntimeError(f"upload failed {res.status_code}: {res.text[:200]}")


# ---------------------------------------------------------------- sync


def _md5(path: Path) -> str:
    h = hashlib.md5()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def _jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    return [json.loads(x) for x in path.read_text(encoding="utf-8").splitlines() if x.strip()]


SOURCE_ORDER = ["procedural", "kenney", "elevenlabs", "pixabay", "bigsoundbank", "musopen", "sonniss"]


def sync_library(workers: int = 3, limit: int | None = None, source: str | None = None, max_mbps: float = 0) -> None:
    """Upload every library MP3 not yet in Drive to VideosFactory/library/<source>/<sound id>.mp3."""
    from concurrent.futures import ThreadPoolExecutor, as_completed

    from .paths import INDEX, record_files

    manifest = INDEX / "drive.jsonl"
    done = {d["id"] for d in _jsonl(manifest)}
    records = [r for p in record_files() for r in _jsonl(p)
               if r["id"] not in done and (not source or r["source"] == source)]
    records.sort(key=lambda r: (SOURCE_ORDER.index(r["source"]) if r["source"] in SOURCE_ORDER else 99, r.get("size", 0)))
    if limit:
        records = records[:limit]
    total = sum(r.get("size", 0) for r in records)
    print(f"{len(done)} already in Drive, {len(records)} to upload ({total / 1e9:.2f} GB).", flush=True)
    if not records:
        return
    d = Drive(max_mbps)
    root = d.folder("VideosFactory")
    lib = d.folder("library", root)
    folders: dict[str, str] = {}
    for src in {r["source"] for r in records}:
        folders[src] = d.folder(src, lib)
    lock = threading.Lock()
    sent_bytes, ok, failed, t0 = 0, 0, 0, time.time()

    def one(r: dict) -> dict:
        path = Path(r["file"])
        local = _md5(path)
        meta = d.upload(path, f"{r['id']}.mp3", folders[r["source"]], {"sid": r["id"]})
        if meta.get("md5Checksum") and meta["md5Checksum"] != local:
            d.request("DELETE", f"/files/{meta['id']}")
            raise RuntimeError("checksum mismatch after upload")
        return {"id": r["id"], "drive_id": meta["id"], "md5": local, "size": path.stat().st_size}

    with ThreadPoolExecutor(workers) as pool, manifest.open("a", encoding="utf-8") as out:
        futures = {pool.submit(one, r): r for r in records}
        for i, fut in enumerate(as_completed(futures), 1):
            r = futures[fut]
            try:
                row = fut.result()
                with lock:
                    out.write(json.dumps(row) + "\n")
                    out.flush()
                ok += 1
                sent_bytes += row["size"]
            except Exception as e:  # keep going; the next run retries it
                failed += 1
                print(f"  failed {r['id']}: {e}", flush=True)
            if i % 50 == 0 or i == len(records):
                rate = sent_bytes / max(time.time() - t0, 1)
                left = (total - sent_bytes) / rate / 3600 if rate else 0
                print(f"  {i}/{len(records)} done, {sent_bytes / 1e9:.2f} GB, {rate / 1e6:.2f} MB/s, about {left:.1f} h left", flush=True)
    print(f"Uploaded {ok}, failed {failed}. Run again to retry failures.")


def sync_archives(workers: int = 2, max_mbps: float = 0) -> None:
    """Back up D:/sound-library/downloads to VideosFactory/archives, keeping the folder layout.
    Files aria2 is still downloading (a .aria2 file next to them) are skipped until finished."""
    from concurrent.futures import ThreadPoolExecutor, as_completed

    from .paths import DOWNLOADS, INDEX

    manifest = INDEX / "drive-archives.jsonl"
    done = {(d["path"], d["size"]) for d in _jsonl(manifest)}
    todo = []
    for p in sorted(DOWNLOADS.rglob("*")):
        if not p.is_file() or p.suffix == ".aria2" or p.with_name(p.name + ".aria2").exists():
            continue
        rel = p.relative_to(DOWNLOADS).as_posix()
        if (rel, p.stat().st_size) not in done:
            todo.append((p, rel))
    total = sum(p.stat().st_size for p, _ in todo)
    print(f"{len(done)} archive files already in Drive, {len(todo)} to upload ({total / 1e9:.1f} GB).", flush=True)
    if not todo:
        return
    d = Drive(max_mbps)
    base = d.folder("archives", d.folder("VideosFactory"))
    cache: dict[str, str] = {"": base}
    lock = threading.Lock()

    def folder_for(rel_dir: str) -> str:
        with lock:
            if rel_dir in cache:
                return cache[rel_dir]
        parent = folder_for(rel_dir.rsplit("/", 1)[0] if "/" in rel_dir else "")
        fid = d.folder(rel_dir.rsplit("/", 1)[-1], parent)
        with lock:
            cache[rel_dir] = fid
        return fid

    def one(p: Path, rel: str) -> dict:
        parent = folder_for(rel.rsplit("/", 1)[0] if "/" in rel else "")
        meta = d.upload(p, p.name, parent, {"rel": rel[-100:]}, mime="application/octet-stream", chunk=32 * 1024 * 1024)
        return {"path": rel, "size": p.stat().st_size, "drive_id": meta["id"], "md5": meta.get("md5Checksum", "")}

    sent, t0 = 0, time.time()
    with ThreadPoolExecutor(workers) as pool, manifest.open("a", encoding="utf-8") as out:
        futures = {pool.submit(one, p, rel): rel for p, rel in todo}
        for i, fut in enumerate(as_completed(futures), 1):
            try:
                row = fut.result()
                with lock:
                    out.write(json.dumps(row) + "\n")
                    out.flush()
                sent += row["size"]
            except Exception as e:
                print(f"  failed {futures[fut]}: {e}", flush=True)
            rate = sent / max(time.time() - t0, 1)
            print(f"  {i}/{len(todo)} files, {sent / 1e9:.1f} of {total / 1e9:.1f} GB, {rate / 1e6:.2f} MB/s", flush=True)
