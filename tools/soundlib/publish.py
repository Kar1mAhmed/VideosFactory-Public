"""Send the library index to the VideosFactory dashboard, so the team can search the sounds there.

    uv run soundlib publish --site https://<your-dashboard-host> --email you@example.com

What it sends: one row per sound in D:/sound-library/index/sounds.jsonl that has a file in Google Drive
(index/drive.jsonl, written by `soundlib drive-sync`). The audio itself stays in Drive; the dashboard
streams it from there.

- Logs in as an admin (password from VF_PASSWORD, or asked for).
- Sends batches of 100. Rows already sent unchanged are skipped (state in index/published-<host>.json).
- Stops after --max-writes database row writes per day (default 50,000), because the free Cloudflare
  plan allows 100,000 a day for the whole app. Run it again the next day to continue.
"""

from __future__ import annotations

import argparse
import datetime as dt
import getpass
import hashlib
import json
import os
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

import httpx

from .paths import INDEX, record_files

JSONL = INDEX / "sounds.jsonl"
DRIVE = INDEX / "drive.jsonl"
AUTO_TAGS = INDEX / "clap" / "tags.json"
BATCH = 100


def name_words(name: str) -> str:
    """'DoorCreak_03' -> 'door creak 03', so a search for the words finds camel-cased names."""
    s = re.sub(r"([a-z])([A-Z])", r"\1 \2", name or "")
    s = re.sub(r"([A-Za-z])(\d)", r"\1 \2", s)
    return " ".join(re.split(r"[^A-Za-z0-9]+", s)).strip().lower()


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")


def to_row(r: dict, auto_tags: list[str], file_key: str, slug: str) -> dict:
    """One record of sounds.jsonl as the dashboard's import expects it."""
    words = name_words(r.get("name", ""))
    desc = [r.get("description") or ""]
    if auto_tags:
        desc.append(f"Sounds like: {', '.join(auto_tags)}.")
    if words and words != (r.get("name") or "").lower():
        desc.append(f"({words})")
    tags = list(dict.fromkeys([*(r.get("tags") or [])[:10], *auto_tags]))[:16]
    return {
        "id": f"snd_{r['id']}",
        "slug": slug,
        "kind": r.get("kind", "sfx"),
        "name": (r.get("name") or r["id"])[:80],
        "description": " ".join(d for d in desc if d)[:600],
        "category": r.get("category", ""),
        "tags": tags,
        "aliases": r.get("aliases") or [],
        "useFor": r.get("use_for", ""),
        "library": r.get("library", ""),
        "fileKey": file_key,
        "size": r.get("size", 0),
        "durationMs": r.get("duration_ms"),
        "loudnessLufs": r.get("loudness_lufs"),
        "isLoop": bool(r.get("is_loop")),
        "source": r.get("source", ""),
        "sourceUrl": r.get("source_url", ""),
        "license": r.get("licence", ""),
        "credit": r.get("credit", ""),
        "peakOffsetMs": r.get("peak_offset_ms"),
        "onsetMs": r.get("onset_ms"),
        "energyLowShare": r.get("energy_low_share"),
        "bpm": r.get("bpm"),
        "risk": r.get("risk", "safe"),
        "riskNote": r.get("risk_note", ""),
        "contentId": r.get("content_id", ""),
        "licenseUrl": r.get("licence_url", ""),
        "licenseVersion": r.get("licence_version", ""),
        "downloadDate": r.get("download_date", ""),
        "creditRequired": bool(r.get("credit_required")),
        "redistributable": bool(r.get("redistributable")),
        "aiTrainingOk": bool(r.get("ai_training_ok")),
    }


def build_rows(records: list[dict], drive: dict[str, dict], auto: dict[str, list[str]], placeholder: bool) -> list[dict]:
    """Rows for every record that has a file in Drive (or a placeholder key when testing)."""
    rows, slugs = [], set()
    for r in records:
        d = drive.get(r["id"])
        if d:
            key = f"drive/{d['drive_id']}.mp3"
        elif placeholder:
            key = f"drive/placeholder{hashlib.sha1(r['id'].encode()).hexdigest()[:12]}.mp3"
        else:
            continue
        tail = r["id"].split("-")[-1][:6]
        # The dashboard caps slugs at 48 characters: keep room for "-" and the 6-character id tail.
        base = slugify(r.get("name", ""))[:41] or r.get("source", "sound")
        slug, i = f"{base}-{tail}", 2
        while slug in slugs:
            slug, i = f"{base}-{tail}-{i}", i + 1
        slugs.add(slug)
        rows.append(to_row(r, auto.get(r["id"], []), key, slug))
    return rows


def fingerprint(row: dict) -> str:
    return hashlib.sha1(json.dumps(row, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]


def read_jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


class Site:
    def __init__(self, base: str):
        self.base = base.rstrip("/")
        self.http = httpx.Client(timeout=120, follow_redirects=False)
        self.cookie = ""

    def login(self, email: str, password: str) -> None:
        res = self.http.post(f"{self.base}/api/auth/login", json={"email": email, "password": password})
        if res.status_code != 200:
            raise SystemExit(f"Login failed ({res.status_code}): {res.text[:200]}")
        # The session cookie is Secure; send it by hand so this also works against http://localhost.
        for header in res.headers.get_list("set-cookie"):
            if header.startswith("vf_session="):
                self.cookie = header.split(";", 1)[0]
        if not self.cookie:
            raise SystemExit("Login worked but no session cookie came back.")

    def post(self, path: str, payload: dict | None = None) -> dict:
        res = self.http.post(f"{self.base}{path}", json=payload or {}, headers={"cookie": self.cookie})
        if res.status_code == 403:
            raise SystemExit("The dashboard refused: this user is not an admin.")
        if res.status_code != 200:
            raise SystemExit(f"{path} failed ({res.status_code}): {res.text[:300]}")
        return res.json()


def run(args: argparse.Namespace) -> None:
    records = [r for p in record_files() if p.exists() for r in read_jsonl(p)]
    if args.source:
        records = [r for r in records if r.get("source") == args.source]
    drive = {d["id"]: d for d in read_jsonl(DRIVE)}
    auto = json.loads(AUTO_TAGS.read_text(encoding="utf-8")) if AUTO_TAGS.exists() else {}
    rows = build_rows(records, drive, auto, args.placeholder_files)
    if args.slugs:
        wanted = set(args.slugs.split(","))
        rows = [r for r in rows if r["slug"] in wanted]
    if args.limit:
        rows = rows[: args.limit]

    host = urlparse(args.site).netloc.replace(":", "_")
    state_path = INDEX / f"published-{host}.json"
    state = json.loads(state_path.read_text(encoding="utf-8")) if state_path.exists() else {"rows": {}, "writes": {}}
    today = dt.date.today().isoformat()
    written_today = state["writes"].get(today, 0)
    todo = [r for r in rows if args.all or state["rows"].get(r["id"]) != fingerprint(r)]
    no_file = sum(1 for r in records if r["id"] not in drive) if not args.placeholder_files else 0
    print(f"{len(records)} records, {no_file} not in Drive yet, {len(rows)} ready, {len(todo)} to send. "
          f"Writes today so far: {written_today:,} of {args.max_writes:,}.")
    if not todo or args.dry_run:
        if args.dry_run and todo:
            print(json.dumps(todo[0], indent=2, ensure_ascii=False))
        return

    site = Site(args.site)
    password = os.environ.get("VF_PASSWORD") or getpass.getpass(f"Dashboard password for {args.email}: ")
    site.login(args.email, password)

    sent = skipped = 0
    for i in range(0, len(todo), BATCH):
        if written_today >= args.max_writes:
            print(f"Stopped: {written_today:,} row writes today (limit {args.max_writes:,}). Run again tomorrow.")
            break
        batch = todo[i : i + BATCH]
        res = site.post("/api/sounds/import", {"rows": batch})
        refused = {s["id"]: s["reason"] for s in res.get("skipped", [])}
        for r in batch:
            if r["id"] not in refused:
                state["rows"][r["id"]] = fingerprint(r)
        for sid, why in refused.items():
            print(f"  skipped {sid}: {why}")
        written_today += res.get("rowsWritten", 0)
        state["writes"][today] = written_today
        state_path.write_text(json.dumps(state), encoding="utf-8")
        sent += res.get("upserted", 0)
        skipped += len(refused)
        print(f"  {min(i + BATCH, len(todo))}/{len(todo)} sent, {written_today:,} row writes today", flush=True)
    print(f"Done: {sent} sounds added or refreshed, {skipped} skipped.")


def add_parser(sub) -> None:
    p = sub.add_parser("publish", help="send the library index to the VideosFactory dashboard")
    p.add_argument("--site", required=True, help="dashboard address, e.g. http://localhost:8787")
    p.add_argument("--email", required=True, help="admin login email")
    p.add_argument("--source", help="only this source (kenney, bigsoundbank, sonniss, pixabay, ...)")
    p.add_argument("--limit", type=int, help="send at most this many sounds")
    p.add_argument("--slugs", help="only these sounds: comma-separated slugs, e.g. the sounds one video uses")
    p.add_argument("--max-writes", type=int, default=50_000, help="stop after this many database row writes today")
    p.add_argument("--all", action="store_true", help="send every row, even ones already sent unchanged")
    p.add_argument("--dry-run", action="store_true", help="count and show the first row, send nothing")
    p.add_argument("--placeholder-files", action="store_true",
                   help="local testing only: send rows not yet in Drive with a placeholder file key")
    p.set_defaults(fn=run)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    add_parser(ap.add_subparsers(dest="cmd", required=True))
    a = ap.parse_args()
    a.fn(a)
    sys.exit(0)
