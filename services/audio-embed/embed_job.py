"""Embed every audio file in the team's Google Drive folder with Meta PE-AV small, on Modal GPUs.

Reads the Drive file lists the library PC keeps (D:/sound-library/index/drive.jsonl for the library MP3s,
drive-archives.jsonl for the original packs), downloads each file inside Modal straight from Google Drive,
cuts it into windows, embeds every window, and writes one index per set to a Modal Volume. `assemble` joins
the parts and uploads the index to Drive: VideosFactory/embeddings/pe-av-small/v1/<set>/.

How audio is split (the search service must use the same rules for an uploaded clip):
  - decode to mono 48 kHz float32 with ffmpeg
  - trim leading/trailing silence (frames of 50 ms with peak below -50 dBFS)
  - windows of 10 s, a new window every 5 s, plus one window that ends at the last sample;
    a sound of 10 s or less is one window, zero-padded to 10 s with padding_mask marking the real samples
  - at most 64 windows per file, spread evenly over its length
  - windows whose RMS is below -60 dBFS are dropped, unless every window is that quiet (then the loudest stays)
  - each window is gain-normalised to -20 dBFS RMS (at most +30 dB of gain) so loudness does not change the match
  - vectors are L2-normalised and stored as float16; a sound's overall vector is the normalised mean of its windows

Run (from this folder, with a Modal profile that has GPU credit):
    uvx --from modal modal run embed_job.py --part library --limit 40      # smoke test
    uvx --from modal modal run embed_job.py --part library
    uvx --from modal modal run embed_job.py --part archives
    uvx --from modal modal run embed_job.py --part assemble --upload
    uvx --from modal modal run embed_job.py --part eval

The Google Drive key (client_id|client_secret|refresh_token, scope drive.file) is read from
~/.config/videosfactory/gdrive-key.txt on the PC and handed to Modal as an ephemeral secret for the run only.
"""

from __future__ import annotations

import json
import os
import time
from pathlib import Path

import modal

APP = "vf-audio-embed"
MODEL_ID = "facebook/pe-av-small"
INDEX_NAME = "pe-av-small"
VERSION = "v1"
SR = 48_000
WIN_S, HOP_S, CAP = 10, 5, 64
TRIM_DB, SILENT_DB, TARGET_DB, MAX_GAIN_DB = -50.0, -60.0, -20.0, 30.0
BATCH = 16
AUDIO_EXT = {".mp3", ".wav", ".flac", ".ogg", ".opus", ".m4a", ".aac", ".aif", ".aiff"}
SETTINGS = dict(model=MODEL_ID, sample_rate=SR, window_s=WIN_S, hop_s=HOP_S, max_windows=CAP, trim_db=TRIM_DB,
                silent_db=SILENT_DB, target_rms_db=TARGET_DB, max_gain_db=MAX_GAIN_DB, dim=1024, dtype="float16",
                normalized=True, transformers="5.27.1", precision="bf16 autocast, torch.compile")

LIB = Path("D:/sound-library/index")
app = modal.App(APP)
cache = modal.Volume.from_name("vf-audio-embed-cache", create_if_missing=True)
out_vol = modal.Volume.from_name("vf-audio-embed-out", create_if_missing=True)
image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg")
    .pip_install("torch==2.7.1", "numpy<2.3", "transformers==5.27.1", "accelerate", "sentencepiece", "safetensors", "httpx")
    .env({"HF_HOME": "/cache/hf", "HF_HUB_DISABLE_PROGRESS_BARS": "1", "TOKENIZERS_PARALLELISM": "false"})
)


def _drive_secret() -> modal.Secret:
    key = Path.home() / ".config/videosfactory/gdrive-key.txt"
    return modal.Secret.from_dict({"GDRIVE_KEY": key.read_text(encoding="utf-8").strip()} if key.exists() else {})


DRIVE = _drive_secret()


# ---------------------------------------------------------------- Drive access (inside Modal)

class Drive:
    def __init__(self):
        import httpx

        self.http = httpx.Client(timeout=httpx.Timeout(60, read=300), follow_redirects=True)
        self.cid, self.secret, self.refresh = os.environ["GDRIVE_KEY"].split("|")
        self.token, self.expires = "", 0.0

    def auth(self) -> dict:
        if time.time() > self.expires - 300:
            r = self.http.post("https://oauth2.googleapis.com/token", data=dict(client_id=self.cid, client_secret=self.secret, refresh_token=self.refresh, grant_type="refresh_token"))
            r.raise_for_status()
            body = r.json()
            self.token, self.expires = body["access_token"], time.time() + body.get("expires_in", 3600)
        return {"authorization": f"Bearer {self.token}"}

    def download(self, file_id: str, dest: Path) -> None:
        for attempt in range(6):
            try:
                with self.http.stream("GET", f"https://www.googleapis.com/drive/v3/files/{file_id}?alt=media", headers=self.auth()) as r:
                    if r.status_code in (403, 429, 500, 502, 503):
                        raise RuntimeError(f"drive {r.status_code}")
                    r.raise_for_status()
                    with open(dest, "wb") as f:
                        for chunk in r.iter_bytes(1 << 20):
                            f.write(chunk)
                return
            except Exception:  # noqa: BLE001
                if attempt == 5:
                    raise
                time.sleep(2 ** attempt + 1)

    def folder(self, name: str, parent: str | None) -> str:
        q = f"name = '{name}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
        q += f" and '{parent}' in parents" if parent else ""
        r = self.http.get("https://www.googleapis.com/drive/v3/files", params={"q": q, "fields": "files(id,parents)"}, headers=self.auth())
        r.raise_for_status()
        files = r.json()["files"]
        if files:
            return files[0]["id"]
        r = self.http.post("https://www.googleapis.com/drive/v3/files?fields=id", headers=self.auth(),
                           json={"name": name, "mimeType": "application/vnd.google-apps.folder", "parents": [parent] if parent else []})
        r.raise_for_status()
        return r.json()["id"]

    def upload(self, path: Path, name: str, parent: str, mime: str) -> str:
        # replace an existing file of the same name in that folder, so a rerun does not leave duplicates
        q = f"name = '{name}' and '{parent}' in parents and trashed = false"
        r = self.http.get("https://www.googleapis.com/drive/v3/files", params={"q": q, "fields": "files(id)"}, headers=self.auth())
        r.raise_for_status()
        old = r.json()["files"]
        size = path.stat().st_size
        if old:
            url = f"https://www.googleapis.com/upload/drive/v3/files/{old[0]['id']}?uploadType=resumable&fields=id,md5Checksum"
            start = self.http.patch(url, headers={**self.auth(), "x-upload-content-type": mime, "x-upload-content-length": str(size)}, json={})
        else:
            url = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,md5Checksum"
            start = self.http.post(url, headers={**self.auth(), "x-upload-content-type": mime, "x-upload-content-length": str(size)}, json={"name": name, "parents": [parent]})
        start.raise_for_status()
        with open(path, "rb") as f:
            r = self.http.put(start.headers["location"], content=f, headers={"content-type": mime, "content-length": str(size)})
        r.raise_for_status()
        return r.json()["id"]


# ---------------------------------------------------------------- splitting (pure numpy, shared with the search service)

def decode(path: str) -> "np.ndarray":
    import subprocess

    import numpy as np

    p = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "pipe:1"], capture_output=True, timeout=1800)
    if p.returncode != 0 and not p.stdout:
        raise RuntimeError(p.stderr.decode(errors="replace")[-300:])
    return np.frombuffer(p.stdout, dtype=np.float32).copy()


def split(x: "np.ndarray") -> tuple[list["np.ndarray"], list[float], list[int]]:
    """Windows of one decoded file: (segments, start seconds in the file, valid sample counts)."""
    import numpy as np

    W, H, F = WIN_S * SR, HOP_S * SR, SR // 20
    n = len(x)
    if n == 0:
        return [], [], []
    frames = np.abs(x[: n - n % F].reshape(-1, F)).max(axis=1) if n >= F else np.array([np.abs(x).max()])
    loud = np.nonzero(frames > 10 ** (TRIM_DB / 20))[0]
    a, b = (loud[0] * F, min(n, (loud[-1] + 1) * F)) if len(loud) else (0, n)
    if b - a < SR // 4:
        a, b = 0, n
    y = x[a:b]
    if len(y) <= W:
        starts = [0]
    else:
        starts = list(range(0, len(y) - W + 1, H))
        if starts[-1] + W < len(y):
            starts.append(len(y) - W)
    if len(starts) > CAP:
        starts = sorted({starts[i] for i in np.linspace(0, len(starts) - 1, CAP).round().astype(int)})
    segs, rms = [], []
    for s in starts:
        seg = y[s : s + W]
        segs.append(seg)
        rms.append(float(np.sqrt(np.mean(seg.astype(np.float64) ** 2)) + 1e-12))
    keep = [i for i, r in enumerate(rms) if 20 * np.log10(r) >= SILENT_DB] or [int(np.argmax(rms))]
    out, st, valid = [], [], []
    for i in keep:
        gain = min(10 ** ((TARGET_DB - 20 * np.log10(rms[i])) / 20), 10 ** (MAX_GAIN_DB / 20))
        seg = np.clip(segs[i] * gain, -1.0, 1.0).astype(np.float32)
        valid.append(len(seg))
        if len(seg) < W:
            seg = np.pad(seg, (0, W - len(seg)))
        out.append(seg)
        st.append((a + starts[i]) / SR)
    return out, st, valid


# ---------------------------------------------------------------- GPU embedder

@app.cls(image=image, gpu="L4", cpu=8, memory=24576, volumes={"/cache": cache, "/out": out_vol}, secrets=[DRIVE],
         timeout=4 * 3600, max_containers=8, scaledown_window=60)
class Embedder:
    @modal.enter()
    def load(self):
        import numpy as np
        import torch
        from transformers import PeAudioFeatureExtractor, PeAudioModel

        self.fe = PeAudioFeatureExtractor.from_pretrained(MODEL_ID)
        self.model = PeAudioModel.from_pretrained(MODEL_ID).to("cuda").eval()
        self.fn = torch.compile(self.model.get_audio_embeds, dynamic=False)
        cache.commit()
        # warm up the compiled graph and check that padding_mask really hides the padding
        rng = np.random.default_rng(1)
        short = (0.1 * rng.standard_normal(SR * 3)).astype(np.float32)
        direct = self._eager([short])
        padded = self.embed([np.pad(short, (0, WIN_S * SR - len(short)))], [len(short)])
        cos = float((direct @ padded.T)[0, 0])
        print(f"padding check: cos(3 s clip, same clip padded to 10 s with mask) = {cos:.4f}", flush=True)
        if cos < 0.98:
            raise RuntimeError(f"padding_mask is not honoured (cos {cos:.3f}); refusing to embed")
        self.drive = Drive()

    def _eager(self, clips):
        import torch

        f = {k: v.to("cuda") for k, v in self.fe(clips, sampling_rate=SR, padding=True, return_tensors="pt").items()}
        with torch.inference_mode(), torch.autocast("cuda", dtype=torch.bfloat16):
            e = self.model.get_audio_embeds(**f)
        e = (e if torch.is_tensor(e) else e.audio_embeds).float()
        return torch.nn.functional.normalize(e, dim=-1).cpu().numpy()

    def embed(self, segs, valid):
        """Fixed-shape batches of 16 x 10 s through the compiled model. Returns normalised float32 [n, 1024]."""
        import numpy as np
        import torch

        W = WIN_S * SR
        out = []
        for i in range(0, len(segs), BATCH):
            chunk, vl = list(segs[i : i + BATCH]), list(valid[i : i + BATCH])
            real = len(chunk)
            while len(chunk) < BATCH:
                chunk.append(np.zeros(W, np.float32))
                vl.append(W)
            x = torch.from_numpy(np.stack(chunk)).unsqueeze(1).to("cuda")
            mask = (torch.arange(W).unsqueeze(0) < torch.tensor(vl).unsqueeze(1)).to("cuda", dtype=torch.long)
            with torch.inference_mode(), torch.autocast("cuda", dtype=torch.bfloat16):
                e = self.fn(input_values=x, padding_mask=mask)
            e = (e if torch.is_tensor(e) else e.audio_embeds).float()[:real]
            out.append(torch.nn.functional.normalize(e, dim=-1).cpu().numpy())
        return np.concatenate(out) if out else np.zeros((0, 1024), np.float32)

    def _run(self, part: str, job_id: str, sources):
        """sources: iterable of (key, meta, path_fn) where path_fn() returns a local file path (or raises)."""
        import threading
        from concurrent.futures import ThreadPoolExecutor

        import numpy as np

        dest = Path(f"/out/{part}/{job_id}.npz")
        if dest.exists():
            return {"job": job_id, "skipped": True}
        dest.parent.mkdir(parents=True, exist_ok=True)

        def prep(item):
            key, meta, get = item
            try:
                path = get()
                x = decode(path)
                Path(path).unlink(missing_ok=True)
                segs, st, valid = split(x)
                return key, meta, len(x) / SR, segs, st, valid, None
            except Exception as err:  # noqa: BLE001
                return key, meta, 0.0, [], [], [], repr(err)[:300]

        keys, metas, durs, first, count, starts, errors = [], [], [], [], [], [], {}
        vecs, pend_s, pend_v = [], [], []
        lock = threading.Lock()
        t0, nwin = time.time(), 0
        with ThreadPoolExecutor(6) as pool:
            for key, meta, dur, segs, st, valid, err in pool.map(prep, sources):
                if err or not segs:
                    errors[key] = err or "no audio"
                    continue
                with lock:
                    keys.append(key); metas.append(meta); durs.append(dur)
                    first.append(nwin); count.append(len(segs)); starts.extend(st)
                    pend_s.extend(segs); pend_v.extend(valid); nwin += len(segs)
                    if len(pend_s) >= BATCH * 8:
                        vecs.append(self.embed(pend_s, pend_v)); pend_s, pend_v = [], []
        if pend_s:
            vecs.append(self.embed(pend_s, pend_v))
        v = np.concatenate(vecs) if vecs else np.zeros((0, 1024), np.float32)
        assert len(v) == nwin, (len(v), nwin)
        np.savez(dest, keys=np.array(keys), metas=np.array([json.dumps(m) for m in metas]), durations=np.array(durs, np.float32),
                 first=np.array(first, np.int64), count=np.array(count, np.int32), starts=np.array(starts, np.float32),
                 vectors=v.astype(np.float16), errors=np.array(json.dumps(errors)))
        out_vol.commit()
        dt = time.time() - t0
        return {"job": job_id, "items": len(keys), "windows": nwin, "errors": len(errors), "seconds": round(dt), "win_per_s": round(nwin / max(dt, 1), 1)}

    @modal.method()
    def files(self, part: str, job_id: str, items: list[dict]):
        def getter(it):
            def get():
                p = Path(f"/tmp/{it['drive_id']}{Path(it['name']).suffix.lower()}")
                self.drive.download(it["drive_id"], p)
                return str(p)
            return get

        return self._run(part, job_id, ((it["key"], it, getter(it)) for it in items))

    @modal.method()
    def zip(self, part: str, job_id: str, item: dict):
        import zipfile

        dest = Path(f"/out/{part}/{job_id}.npz")
        if dest.exists():
            return {"job": job_id, "skipped": True}
        zpath = Path(f"/tmp/{item['drive_id']}.zip")
        self.drive.download(item["drive_id"], zpath)
        zf = zipfile.ZipFile(zpath)
        members = [m for m in zf.infolist() if not m.is_dir() and Path(m.filename).suffix.lower() in AUDIO_EXT and not Path(m.filename).name.startswith("._")]

        import threading

        zlock = threading.Lock()  # ZipFile is not safe to read from several threads at once

        def getter(i, m):
            def get():
                p = Path(f"/tmp/z{job_id}_{i}{Path(m.filename).suffix.lower()}")
                with zlock, zf.open(m) as src, open(p, "wb") as dst:
                    while chunk := src.read(1 << 20):
                        dst.write(chunk)
                return str(p)
            return get

        res = self._run(part, job_id, ((f"{item['key']}::{m.filename}", {**item, "member": m.filename}, getter(i, m)) for i, m in enumerate(members)))
        zpath.unlink(missing_ok=True)
        return {**res, "members": len(members)}

    @modal.method()
    def query(self, wav_bytes: bytes) -> dict:
        """Embed one clip with the index rules (used by eval)."""
        import numpy as np

        p = Path(f"/tmp/q{time.time_ns()}")
        p.write_bytes(wav_bytes)
        segs, st, valid = split(decode(str(p)))
        p.unlink(missing_ok=True)
        return {"vectors": self.embed(segs, valid).astype(np.float16), "starts": st}


# ---------------------------------------------------------------- assemble + upload

@app.function(image=image, cpu=4, memory=16384, volumes={"/out": out_vol}, secrets=[DRIVE], timeout=3 * 3600)
def assemble(part: str, upload: bool) -> dict:
    import numpy as np

    parts = sorted(Path(f"/out/{part}").glob("*.npz"))
    if not parts:
        return {"part": part, "error": "nothing embedded yet"}
    items, vec_chunks, win_item, win_start, errors = [], [], [], [], {}
    for f in parts:
        z = np.load(f, allow_pickle=False)
        errors.update(json.loads(str(z["errors"])))
        v = z["vectors"]
        for k, m, d, fi, c in zip(z["keys"], z["metas"], z["durations"], z["first"], z["count"]):
            meta = json.loads(str(m))
            items.append({"key": str(k), "drive_id": meta.get("drive_id"), "kind": meta.get("kind"), "source": meta.get("source"),
                          "member": meta.get("member"), "duration_s": round(float(d), 3), "_v": v[fi : fi + c], "_s": z["starts"][fi : fi + c]})
    items.sort(key=lambda it: it["key"])
    whole = []
    for i, it in enumerate(items):
        it["first"], it["count"] = len(win_item), len(it["_v"])
        vec_chunks.append(it.pop("_v"))
        win_start.extend(it.pop("_s").tolist())
        win_item.extend([i] * it["count"])
        m = vec_chunks[-1].astype(np.float32).mean(axis=0)
        whole.append(m / (np.linalg.norm(m) + 1e-12))
    vectors = np.concatenate(vec_chunks).astype(np.float16)
    dest = Path(f"/out/final/{part}")
    dest.mkdir(parents=True, exist_ok=True)
    np.save(dest / "vectors.npy", vectors)
    np.save(dest / "sound_vectors.npy", np.stack(whole).astype(np.float16))
    np.savez(dest / "windows.npz", item=np.array(win_item, np.int32), start_s=np.array(win_start, np.float32))
    with open(dest / "items.jsonl", "w", encoding="utf-8") as f:
        for i, it in enumerate(items):
            f.write(json.dumps({"index": i, **it}, ensure_ascii=False) + "\n")
    manifest = {"index": INDEX_NAME, "version": VERSION, "set": part, "created": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "items": len(items), "windows": int(len(vectors)), "failed": len(errors), "settings": SETTINGS,
                "files": {"vectors.npy": "float16 [windows, 1024], L2-normalised, one row per window",
                          "windows.npz": "item (row in items.jsonl) and start_s (seconds into the file) per window",
                          "sound_vectors.npy": "float16 [items, 1024], normalised mean of each item's windows",
                          "items.jsonl": "one line per file: key (library sound id, or archive path[::zip member]), drive_id, first, count, duration_s",
                          "failed.json": "files that could not be decoded, with the error"}}
    (dest / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    (dest / "failed.json").write_text(json.dumps(errors, indent=1), encoding="utf-8")
    out_vol.commit()
    uploaded = {}
    if upload:
        d = Drive()
        root = d.folder("VideosFactory", None)
        folder = d.folder(part, d.folder(VERSION, d.folder(INDEX_NAME, d.folder("embeddings", root))))
        for name, mime in [("vectors.npy", "application/octet-stream"), ("sound_vectors.npy", "application/octet-stream"), ("windows.npz", "application/zip"),
                           ("items.jsonl", "application/x-ndjson"), ("failed.json", "application/json"), ("manifest.json", "application/json")]:
            uploaded[name] = d.upload(dest / name, name, folder, mime)
    return {"part": part, "items": len(items), "windows": int(len(vectors)), "failed": len(errors), "mb": round(vectors.nbytes / 1e6, 1), "uploaded": uploaded}


# ---------------------------------------------------------------- self-retrieval check

@app.function(image=image, cpu=4, memory=16384, volumes={"/out": out_vol}, secrets=[DRIVE], timeout=3600)
def evaluate(n: int = 200) -> dict:
    """Random crops of library sounds, altered (gain, noise, MP3 re-encode, 3 % speed change), searched against the library index."""
    import subprocess

    import numpy as np

    rng = np.random.default_rng(7)
    base = Path("/out/final/library")
    vectors = np.load(base / "vectors.npy").astype(np.float32)
    item_of = np.load(base / "windows.npz")["item"]
    items = [json.loads(l) for l in open(base / "items.jsonl", encoding="utf-8")]
    picks = rng.choice([i for i, it in enumerate(items) if it["duration_s"] >= 2], size=n, replace=False)
    d, emb = Drive(), Embedder()
    hits1 = hits10 = 0
    rows = []
    for i in picks:
        it = items[i]
        src = Path(f"/tmp/e{i}.mp3")
        d.download(it["drive_id"], src)
        x = decode(str(src))
        L = len(x) / SR
        crop = float(rng.uniform(2, min(10, L)))
        start = float(rng.uniform(0, max(0, L - crop)))
        gain = float(rng.uniform(-6, 6))
        speed = float(rng.choice([0.97, 1.0, 1.03]))
        y = x[int(start * SR) : int((start + crop) * SR)] * 10 ** (gain / 20)
        rms = np.sqrt(np.mean(y ** 2)) + 1e-9
        y = (y + rng.standard_normal(len(y)).astype(np.float32) * rms * 10 ** (-30 / 20)).astype(np.float32)
        raw = Path(f"/tmp/e{i}.f32")
        raw.write_bytes(y.tobytes())
        q = Path(f"/tmp/e{i}q.mp3")
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", str(raw),
                        "-af", f"asetrate={int(SR * speed)},aresample={SR}", "-b:a", "96k", str(q)], check=True)
        res = emb.query.remote(q.read_bytes())
        qv = res["vectors"].astype(np.float32)
        sims = qv @ vectors.T  # [q windows, library windows]
        best = np.full(len(items), -1.0, np.float32)
        np.maximum.at(best, item_of, sims.max(axis=0))
        # score per sound = mean over query windows of each window's best match in that sound
        if len(qv) > 1:
            per = np.full((len(qv), len(items)), -1.0, np.float32)
            for qi in range(len(qv)):
                np.maximum.at(per[qi], item_of, sims[qi])
            best = per.mean(axis=0)
        order = np.argsort(-best)[:10]
        rank = int(np.nonzero(order == i)[0][0]) + 1 if i in order else None
        hits1 += rank == 1
        hits10 += rank is not None
        rows.append({"key": it["key"], "crop_s": round(crop, 1), "gain_db": round(gain, 1), "speed": speed, "rank": rank, "top_score": round(float(best[order[0]]), 3), "own_score": round(float(best[i]), 3)})
        for p in (src, raw, q):
            p.unlink(missing_ok=True)
    report = {"queries": n, "recall_at_1": round(hits1 / n, 3), "recall_at_10": round(hits10 / n, 3), "rows": rows}
    Path("/out/final/library/eval.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    out_vol.commit()
    return {k: v for k, v in report.items() if k != "rows"} | {"misses": [r for r in rows if r["rank"] != 1][:25]}


# ---------------------------------------------------------------- local entrypoint

def _jsonl(p: Path) -> list[dict]:
    return [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines() if l.strip()]


def _library_jobs(limit: int | None) -> list[tuple[str, list[dict]]]:
    meta = {r["id"]: r for p in ("sounds.jsonl", "procedural.jsonl") if (LIB / p).exists() for r in _jsonl(LIB / p)}
    items = []
    for d in _jsonl(LIB / "drive.jsonl"):
        r = meta.get(d["id"], {})
        items.append({"key": d["id"], "drive_id": d["drive_id"], "name": f"{d['id']}.mp3", "size": d["size"], "kind": r.get("kind", "sfx"), "source": r.get("source")})
    items.sort(key=lambda it: it["key"])
    if limit:
        items = items[:limit]
    return [(f"lib-{i // 250:04d}", items[i : i + 250]) for i in range(0, len(items), 250)]


def _archive_jobs() -> tuple[list[tuple[str, list[dict]]], list[tuple[str, dict]]]:
    files, zips = [], []
    for d in _jsonl(LIB / "drive-archives.jsonl"):
        ext = Path(d["path"]).suffix.lower()
        it = {"key": d["path"], "drive_id": d["drive_id"], "name": Path(d["path"]).name, "size": int(d["size"]), "kind": None, "source": d["path"].split("/")[0]}
        if ext == ".zip":
            zips.append(it)
        elif ext in AUDIO_EXT:
            files.append(it)
    files.sort(key=lambda it: it["key"])
    jobs, cur, size = [], [], 0
    for it in files:
        cur.append(it)
        size += it["size"]
        if size > 1.5e9 or len(cur) >= 300:
            jobs.append((f"arc-{len(jobs):04d}", cur))
            cur, size = [], 0
    if cur:
        jobs.append((f"arc-{len(jobs):04d}", cur))
    zips.sort(key=lambda it: -it["size"])
    return jobs, [(f"zip-{i:03d}", z) for i, z in enumerate(zips)]


@app.local_entrypoint()
def main(part: str = "library", limit: int = 0, upload: bool = False, n: int = 200):
    t = time.time()
    emb = Embedder()
    results = []
    if part == "library":
        jobs = _library_jobs(limit or None)
        name = "library-test" if limit else "library"
        print(f"{len(jobs)} library jobs, {sum(len(j[1]) for j in jobs)} files")
        for r in emb.files.starmap([(name, j, items) for j, items in jobs], return_exceptions=True):
            print(r, flush=True)
            results.append(r)
    elif part == "archives":
        jobs, zips = _archive_jobs()
        print(f"{len(zips)} zips, {len(jobs)} file jobs ({sum(len(j[1]) for j in jobs)} files)")
        calls = [emb.zip.spawn("archives", j, z) for j, z in zips]
        for r in emb.files.starmap([("archives", j, items) for j, items in jobs], return_exceptions=True):
            print(r, flush=True)
            results.append(r)
        for c in calls:
            try:
                r = c.get()
            except Exception as err:  # noqa: BLE001
                r = {"error": repr(err)[:300]}
            print(r, flush=True)
            results.append(r)
    elif part == "assemble":
        for s in ("library", "archives"):
            print(assemble.remote(s, upload), flush=True)
    elif part == "assemble-test":
        print(assemble.remote("library-test", False))
    elif part == "eval":
        print(json.dumps(evaluate.remote(n), indent=1))
    bad = [r for r in results if not isinstance(r, dict) or r.get("error")]
    print(f"done in {round(time.time() - t)} s; failed jobs: {len(bad)}")
    for r in bad:
        print("  ", r)
