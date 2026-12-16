"""Meaning search for the sound library: LAION CLAP audio-text embeddings, run on this PC.

Every sound is listened to once and stored as a 512-number vector in index/clap/. A text query
("sad trombone", "cartoon slip") becomes the same kind of vector, so sounds are found by how they
sound, not by their file names. "Sounds like this" uses the audio vectors directly. Nothing leaves
this PC except the one-time model download from Hugging Face.

CLAP needs PyTorch, which the main tools environment does not carry. It runs in its own uv
environment (CLAP_ENV below, Python 3.10 with the CUDA 12.8 build that is already in the uv cache):

    cd tools
    uv run soundlib embed            # embed new sounds and write auto-tags (spawns CLAP_ENV)
    uv run soundlib search "sad trombone"
    uv run soundlib serve            # library page with meaning search on http://127.0.0.1:8765

Inside CLAP_ENV this module is run as `python -m soundlib.clap embed|worker`.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from .paths import INDEX

MODEL = "laion/larger_clap_general"
SR = 48_000
WINDOW_S = 10  # CLAP's input length
DIR = INDEX / "clap"
EMB = DIR / "emb.npy"  # float16, one L2-normalised row per sound
IDS = DIR / "ids.txt"  # row order of EMB
TAGS = DIR / "tags.json"  # {id: [auto tag, ...]}
TEXT_CACHE = DIR / "text_cache.json"  # query text -> vector, so repeated searches skip the model

CLAP_ENV = [
    "uv", "run", "--no-project", "--python", "3.10",
    "--with", "torch==2.9.1+cu128", "--index", "https://download.pytorch.org/whl/cu128",
    "--with", "transformers==4.57.3", "--with", "numpy",
    "python", "-m", "soundlib.clap",
]
TOOLS = Path(__file__).resolve().parent.parent

# Words a search might use that the audio model does not know (meme and editor slang), each mapped to
# a plain description of the sound. Used for both the meaning search and the keyword search.
SLANG = {
    "vine boom": "deep bass boom impact with reverb tail",
    "sad trombone": "sad trombone wah wah wah descending",
    "wah wah": "sad trombone wah wah wah descending",
    "price is right": "sad trombone wah wah wah descending",
    "ka-ching": "cash register ching with coins", "ka ching": "cash register ching with coins",
    "cha-ching": "cash register ching with coins", "cha ching": "cash register ching with coins",
    "record scratch": "vinyl record scratch stop",
    "air horn": "air horn blast", "airhorn": "air horn blast", "mlg": "air horn blast",
    "bonk": "cartoon bonk knock on head", "boing": "cartoon spring boing bounce",
    "riser": "rising tension build up sweep", "braam": "deep cinematic brass horn blast",
    "inception": "deep cinematic brass horn blast", "dun dun dun": "dramatic orchestral sting",
    "crickets": "crickets chirping awkward silence", "metal pipe": "metal pipe falling on concrete clang",
    "ta-da": "triumphant fanfare success", "tada": "triumphant fanfare success",
    "sting": "short dramatic musical hit", "stinger": "short dramatic musical hit",
    "transition": "fast whoosh swish", "swoosh": "fast whoosh swish", "swish": "fast whoosh swish",
    "correct": "correct answer chime ding", "wrong": "wrong answer buzzer", "fail": "failure buzzer",
    "level up": "video game level up jingle", "power up": "video game power up sound",
    "glitch": "digital glitch stutter noise", "notification": "short phone notification chime",
    "pop up": "short pop bubble", "jumpscare": "loud sudden horror scream sting",
    "suspense": "tense suspense drone", "reveal": "dramatic reveal hit with swell",
    "slip": "cartoon slip and fall", "punch": "punch hit impact", "slap": "hand slap",
    "laugh track": "studio audience laughing", "audience": "crowd of people reacting",
    "gasp": "crowd gasping in surprise", "applause": "crowd clapping applause",
}

_lock = threading.Lock()


# ---- model side (runs inside CLAP_ENV) -------------------------------------------------------------

class Clap:
    def __init__(self) -> None:
        import torch
        from transformers import ClapModel, ClapProcessor

        self.torch = torch
        self.dev = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = ClapModel.from_pretrained(MODEL).to(self.dev).eval()
        if self.dev == "cuda":
            self.model = self.model.half()
        self.proc = ClapProcessor.from_pretrained(MODEL)

    def _norm(self, x) -> np.ndarray:
        x = x.float().cpu().numpy()
        return x / np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-9)

    def text(self, texts: list[str]) -> np.ndarray:
        inp = self.proc.tokenizer(texts, padding=True, truncation=True, return_tensors="pt").to(self.dev)
        with self.torch.inference_mode():
            return self._norm(self.model.get_text_features(**inp))

    def audio(self, clips: list[np.ndarray]) -> np.ndarray:
        feats = self.proc.feature_extractor(clips, sampling_rate=SR, return_tensors="pt")
        feats = {k: (v.to(self.dev).half() if v.dtype.is_floating_point and self.dev == "cuda" else v.to(self.dev))
                 for k, v in feats.items()}
        with self.torch.inference_mode():
            return self._norm(self.model.get_audio_features(**feats))


def load_audio(path: str) -> np.ndarray:
    """Mono 48 kHz float32, first 60 s at most."""
    r = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-t", "60", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
        capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32)


def windows(x: np.ndarray) -> list[np.ndarray]:
    """Up to three 10 s windows (start, middle, end), so long ambiences are judged as a whole."""
    n = WINDOW_S * SR
    if len(x) <= n:
        return [x if len(x) >= SR // 10 else np.pad(x, (0, SR // 10 - len(x)))]
    starts = sorted({0, (len(x) - n) // 2, len(x) - n})
    return [x[s:s + n] for s in starts]


def _records() -> list[dict]:
    from .cli import _records as raw
    return [json.loads(line) for line in raw()]


def _load_store() -> tuple[list[str], np.ndarray]:
    if EMB.exists() and IDS.exists():
        ids = IDS.read_text(encoding="utf-8").split()
        emb = np.load(EMB)
        if len(ids) == len(emb):
            return ids, emb
    return [], np.zeros((0, 512), dtype=np.float16)


def _save_store(ids: list[str], emb: np.ndarray) -> None:
    DIR.mkdir(parents=True, exist_ok=True)
    np.save(DIR / "emb.tmp.npy", emb.astype(np.float16))
    (DIR / "ids.tmp").write_text("\n".join(ids), encoding="utf-8")
    os.replace(DIR / "emb.tmp.npy", EMB)
    os.replace(DIR / "ids.tmp", IDS)


def embed(batch: int = 48, workers: int = 8) -> None:
    clap = Clap()
    print(f"CLAP on {clap.dev}", flush=True)
    ids, emb = _load_store()
    done = set(ids)
    todo = [r for r in _records() if r["id"] not in done and r.get("file") and Path(r["file"]).exists()]
    print(f"{len(done)} embedded, {len(todo)} to do", flush=True)
    new_ids, new_rows, failed, t0 = [], [], 0, time.time()

    def prep(r):
        try:
            return r["id"], windows(load_audio(r["file"]))
        except Exception as e:  # noqa: BLE001 - one bad file must not stop the run
            return r["id"], e

    def flush():
        nonlocal ids, emb, new_ids, new_rows
        if new_rows:
            ids, emb = ids + new_ids, np.vstack([emb, np.vstack(new_rows).astype(np.float16)])
            _save_store(ids, emb)
            new_ids, new_rows = [], []

    with ThreadPoolExecutor(workers) as pool:
        pending: list[tuple[str, list[np.ndarray]]] = []
        for i, (rid, wins) in enumerate(pool.map(prep, todo), 1):
            if isinstance(wins, Exception):
                failed += 1
                print(f"skip {rid}: {str(wins)[:120]}", flush=True)
            else:
                pending.append((rid, wins))
            if sum(len(w) for _, w in pending) >= batch or (i == len(todo) and pending):
                vecs = clap.audio([w for _, ws in pending for w in ws])
                k = 0
                for rid2, ws in pending:
                    v = vecs[k:k + len(ws)].mean(axis=0)
                    new_ids.append(rid2)
                    new_rows.append(v / max(np.linalg.norm(v), 1e-9))
                    k += len(ws)
                pending = []
            if len(new_rows) >= 1000:
                flush()
            if i % 500 == 0:
                print(f"{i}/{len(todo)} ({i / (time.time() - t0):.1f}/s)", flush=True)
    flush()
    print(f"embedded {len(ids)} sounds, {failed} failed", flush=True)
    write_tags(clap, ids, emb)


def write_tags(clap: Clap, ids: list[str], emb: np.ndarray) -> None:
    """Auto-tags: the vocabulary phrases each sound is closest to. They feed the keyword search and the
    dashboard, which cannot run the model. Kept only when clearly ahead of the vocabulary average."""
    vocab = json.loads((Path(__file__).with_name("clap_vocab.json")).read_text(encoding="utf-8"))
    tv = clap.text([f"the sound of {p}" for p in vocab])
    sims = emb.astype(np.float32) @ tv.T  # (sounds, vocab)
    z = (sims - sims.mean(axis=0)) / (sims.std(axis=0) + 1e-6)  # how unusual this match is for that phrase
    tags = {}
    for i, rid in enumerate(ids):
        top = np.argsort(-sims[i])[:12]
        keep = [vocab[j] for j in top if z[i, j] > 2.0 and sims[i, j] > sims[i, top[0]] - 0.08][:6]
        tags[rid] = keep
    TAGS.write_text(json.dumps(tags, ensure_ascii=False), encoding="utf-8")
    print(f"wrote auto-tags for {len(tags)} sounds", flush=True)


def worker() -> None:
    """Line protocol on stdin/stdout: {"text": [..]} -> {"emb": [[..], ..]}."""
    clap = Clap()
    print(json.dumps({"ready": clap.dev}), flush=True)
    for line in sys.stdin:
        req = json.loads(line)
        print(json.dumps({"emb": clap.text(req["text"]).round(5).tolist()}), flush=True)


# ---- search side (main tools environment, numpy only) ---------------------------------------------

class Index:
    """Audio vectors plus a text encoder in a child process, started on first use."""

    def __init__(self) -> None:
        self.ids, emb = _load_store()
        self.emb = emb.astype(np.float32)
        self.row = {rid: i for i, rid in enumerate(self.ids)}
        self.proc: subprocess.Popen | None = None
        self.cache = json.loads(TEXT_CACHE.read_text(encoding="utf-8")) if TEXT_CACHE.exists() else {}

    @property
    def ready(self) -> bool:
        return len(self.ids) > 0

    def _encode(self, text: str) -> np.ndarray:
        with _lock:
            if text not in self.cache:
                if self.proc is None or self.proc.poll() is not None:
                    print("loading the CLAP text model (first search only)…", file=sys.stderr)
                    self.proc = subprocess.Popen(CLAP_ENV + ["worker"], cwd=TOOLS, stdin=subprocess.PIPE,
                                                 stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
                                                 encoding="utf-8")
                    while True:
                        line = self.proc.stdout.readline()
                        if not line:
                            raise RuntimeError("CLAP worker did not start; run `uv run soundlib embed` once to check")
                        if line.startswith('{"ready"'):
                            break
                self.proc.stdin.write(json.dumps({"text": [text]}) + "\n")
                self.proc.stdin.flush()
                self.cache[text] = json.loads(self.proc.stdout.readline())["emb"][0]
                try:
                    TEXT_CACHE.write_text(json.dumps(self.cache), encoding="utf-8")
                except OSError:
                    pass
        v = np.asarray(self.cache[text], dtype=np.float32)
        return v / max(np.linalg.norm(v), 1e-9)

    def by_text(self, query: str) -> list[tuple[str, float]]:
        q = expand(query)
        sims = self.emb @ self._encode(q)
        order = np.argsort(-sims)
        return [(self.ids[i], float(sims[i])) for i in order]

    def similar(self, rid: str) -> list[tuple[str, float]]:
        if rid not in self.row:
            return []
        sims = self.emb @ self.emb[self.row[rid]]
        order = np.argsort(-sims)
        return [(self.ids[i], float(sims[i])) for i in order if self.ids[i] != rid]

    def close(self) -> None:
        if self.proc and self.proc.poll() is None:
            self.proc.stdin.close()
            self.proc.wait(timeout=10)


def expand(query: str) -> str:
    """Add the plain description for any slang in the query: 'vine boom' -> 'vine boom, deep bass boom…'."""
    q = query.lower().strip()
    extra = [desc for slang, desc in SLANG.items() if slang in q and desc not in q]
    return ", ".join([q, *extra]) if extra else q


def auto_tags() -> dict[str, list[str]]:
    return json.loads(TAGS.read_text(encoding="utf-8")) if TAGS.exists() else {}


def run_embed() -> int:
    """Called from the main environment: run `embed` inside CLAP_ENV, streaming its output."""
    return subprocess.call(CLAP_ENV + ["embed"], cwd=TOOLS)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "embed":
        embed()
    elif cmd == "worker":
        worker()
    else:
        sys.exit("usage: python -m soundlib.clap embed|worker")
