"""Normalise one audio file to the library format and measure it.

Working copy: 48 kHz MP3 320 kb/s, mono kept mono, everything else stereo. Measurements are taken on the same
decode, so `peak_offset_ms` matches the file the renderer plays.
"""

from __future__ import annotations

import json
import subprocess
import warnings
from pathlib import Path

import numpy as np

SR = 48000
ANALYSE_MAX_S = 600
MIN_DURATION_S = 0.05
SILENT_PEAK = 10 ** (-60 / 20)


class Skip(Exception):
    pass


def probe(path: Path) -> dict:
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries",
         "format=duration:format_tags:stream=channels,sample_rate,bits_per_raw_sample,codec_name", "-of", "json", str(path)],
        capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120,
    )
    if r.returncode != 0:
        raise Skip(f"ffprobe failed: {r.stderr.strip()[:200]}")
    d = json.loads(r.stdout or "{}")
    streams = d.get("streams") or []
    if not streams:
        raise Skip("no audio stream")
    fmt = d.get("format") or {}
    tags = {k.lower(): v for k, v in (fmt.get("tags") or {}).items()}
    return {
        "duration_s": float(fmt.get("duration") or 0),
        "channels": int(streams[0].get("channels") or 1),
        "sample_rate": int(streams[0].get("sample_rate") or 0),
        "tags": tags,
    }


def _loudness(x: np.ndarray) -> float | None:
    if len(x) < SR * 0.4:
        return None
    import pyloudnorm

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        v = pyloudnorm.Meter(SR).integrated_loudness(x.astype(np.float64))
    return round(float(v), 1) if np.isfinite(v) and v > -70 else None


def _low_share(x: np.ndarray) -> float:
    seg = x[: SR * 30]
    if len(seg) < 256:
        return 0.0
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg)))) ** 2
    freqs = np.fft.rfftfreq(len(seg), 1 / SR)
    total = spec.sum()
    return round(float(spec[freqs < 200].sum() / total), 3) if total > 0 else 0.0


def normalise_and_measure(src: Path, out_mp3: Path) -> dict:
    info = probe(src)
    if info["duration_s"] < MIN_DURATION_S:
        raise Skip("too short")
    ac = 1 if info["channels"] == 1 else 2
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    tmp = out_mp3.with_suffix(".part.mp3")
    cmd = [
        "ffmpeg", "-v", "error", "-y", "-i", str(src),
        "-map", "0:a:0", "-ar", str(SR), "-ac", str(ac), "-c:a", "libmp3lame", "-b:a", "320k", str(tmp),
        "-map", "0:a:0", "-t", str(ANALYSE_MAX_S), "-ar", str(SR), "-ac", "1", "-f", "f32le", "pipe:1",
    ]
    r = subprocess.run(cmd, capture_output=True, timeout=1800)
    if r.returncode != 0:
        tmp.unlink(missing_ok=True)
        raise Skip(f"ffmpeg failed: {r.stderr.decode('utf-8', 'replace').strip()[:200]}")
    x = np.frombuffer(r.stdout, dtype=np.float32)
    if x.size == 0:
        tmp.unlink(missing_ok=True)
        raise Skip("empty decode")
    a = np.abs(x)
    peak_i = int(a.argmax())
    peak = float(a[peak_i])
    if peak < SILENT_PEAK:
        tmp.unlink(missing_ok=True)
        raise Skip("silent")
    onset_i = int(np.argmax(a > peak * 0.1))
    tmp.replace(out_mp3)
    return {
        "duration_ms": round(info["duration_s"] * 1000),
        "channels": ac,
        "source_sample_rate": info["sample_rate"],
        "peak_dbfs": round(20 * np.log10(peak), 1),
        "peak_offset_ms": round(peak_i / SR * 1000),
        "onset_ms": round(onset_i / SR * 1000),
        "loudness_lufs": _loudness(x),
        "energy_low_share": _low_share(x),
        "embedded": {k: v for k, v in info["tags"].items() if k in ("title", "comment", "description", "genre", "artist", "keywords", "subject")},
        "size": out_mp3.stat().st_size,
    }
