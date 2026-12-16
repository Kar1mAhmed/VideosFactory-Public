# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy>=2.1", "matplotlib>=3.9"]
# ///
"""Music for a Dark Dream video: find where each track "hits", then lay it under the silent render.

A long track must not start from its beginning (intros are quiet fade-ins). The hit is where the most new
sound arrives: level in 8 frequency bands every 50 ms, novelty = how much louder each band is in the 2 s after
a point than in the 2 s before (new instruments, drums, bass, swells), summed. Intro fade-ins and silence are
skipped, and the music must run the whole video without reaching the track's outro. Then the hit is snapped to
the sharpest onset within 0.6 s, and the music starts 1 s before it.

    uv run tools/darkdream/music.py pick --video out/silent.mp4 --out projects/NN/music-pick  a.mp3 b.mp3 ...
        -> music-pick/hits.json (start per track) and music-pick/hits.png (curves; check the red hit lines look right)
    uv run tools/darkdream/music.py mux --video out/silent.mp4 --hits projects/NN/music-pick/hits.json --out out/
        -> out/<NN>-<track>.mp4 for every track: fade in 0.15 s, fade out 1.5 s, -14 LUFS, true peak -2 dB

Needs ffmpeg and ffprobe on PATH.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
from pathlib import Path

import numpy as np

SR = 22050
HOP = 0.05
LEAD_S = 1.0
OUTRO_MARGIN_S = 6.0
BANDS = [(30, 90), (90, 200), (200, 400), (400, 800), (800, 1600), (1600, 3200), (3200, 6400), (6400, 11000)]


def seconds(path: str) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                       capture_output=True, text=True, check=True)
    return float(r.stdout)


def decode(path: str) -> np.ndarray:
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "pipe:1"],
                       capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32)


def levels(x: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """(full-band dB per frame, dB per frame in each of BANDS), both smoothed over 0.25 s."""
    n = int(HOP * SR)
    frames = x[: len(x) // n * n].reshape(-1, n)
    smooth = lambda e: np.convolve(10 * np.log10(e + 1e-10), np.ones(5) / 5, mode="same")  # noqa: E731
    spec = np.abs(np.fft.rfft(frames * np.hanning(n), axis=1)) ** 2
    f = np.fft.rfftfreq(n, 1 / SR)
    bands = np.array([smooth(spec[:, (f >= lo) & (f < hi)].sum(1) / n) for lo, hi in BANDS])
    return smooth((frames ** 2).mean(1)), bands


def find_hit(full: np.ndarray, bands: np.ndarray, video_s: float) -> tuple[float, np.ndarray]:
    w = int(2.0 / HOP)
    n = full.shape[0]
    first = max(w, int(4.0 / HOP))
    last = n - int((video_s - LEAD_S + OUTRO_MARGIN_S) / HOP)
    nov = np.zeros(n)
    loud = full.max()
    for i in range(first, last):
        if full[i - w:i].mean() < loud - 30:  # coming out of silence is a start, not a hit
            continue
        d = bands[:, i:i + w].mean(1) - bands[:, i - w:i].mean(1)
        nov[i] = np.clip(d, 0, None).sum() + 0.3 * (full[i:i + w].mean() - full[i - w:i].mean())
    if not nov.any():  # track too short to choose: play it from the start
        return LEAD_S, nov
    i0 = int(nov.argmax())
    flux = np.clip(np.diff(bands, axis=1), 0, None).sum(0)  # onset strength
    lo, hi = max(1, i0 - 12), min(len(flux), i0 + 12)
    return round((lo + int(flux[lo:hi].argmax()) + 1) * HOP, 2), nov


def pick(args: argparse.Namespace) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    video_s = seconds(args.video)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    res = {}
    fig, axes = plt.subplots(len(args.tracks), 1, figsize=(12, 1.3 * len(args.tracks)), squeeze=False)
    for ax, track in zip(axes[:, 0], args.tracks):
        x = decode(track)
        full, bands = levels(x)
        hit, nov = find_hit(full, bands, video_s)
        start = max(0.0, round(hit - LEAD_S, 2))
        name = Path(track).stem
        res[name] = {"file": str(Path(track).resolve()), "duration": round(len(x) / SR, 1), "hit": hit, "start": start}
        if len(x) / SR < start + video_s:
            print(f"warning: {name} is shorter than the video from its start; it will end early", flush=True)
        t = np.arange(len(full)) * HOP
        ax.plot(t, full, lw=0.6, color="#7a5cff")
        ax.plot(t, full.max() - 44 + nov * (30 / (nov.max() + 1e-9)), lw=0.5, color="#ff8c00")
        ax.axvline(hit, color="red", lw=1)
        ax.axvspan(start, start + video_s, color="orange", alpha=0.18)
        ax.set_ylim(full.max() - 45, full.max() + 3)
        ax.set_yticks([])
        ax.set_title(f"{name}  hit {hit:.1f}s  start {start:.1f}s", fontsize=7, loc="left")
        ax.tick_params(labelsize=6)
        print(f"{name}: hit {hit:.2f} s, start {start:.2f} s (track {len(x) / SR:.0f} s)", flush=True)
    fig.tight_layout()
    fig.savefig(out / "hits.png", dpi=80)
    (out / "hits.json").write_text(json.dumps(res, indent=1, ensure_ascii=False), encoding="utf-8")


def mux(args: argparse.Namespace) -> None:
    dur = seconds(args.video)
    hits = json.loads(Path(args.hits).read_text(encoding="utf-8"))
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    for n, (name, h) in enumerate(hits.items(), 1):
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:40]
        cut = ["-ss", str(h["start"]), "-t", f"{dur:.3f}", "-i", h["file"]]
        fades = f"afade=t=in:d=0.15,afade=t=out:st={dur - 1.5:.2f}:d=1.5"
        measure = subprocess.run(["ffmpeg", "-v", "info", "-y", *cut, "-af",
                                  f"{fades},loudnorm=I=-14:TP=-2:LRA=11:print_format=json", "-f", "null", "-"],
                                 capture_output=True, text=True, check=True).stderr
        m = json.loads(measure[measure.rindex("{"): measure.rindex("}") + 1])
        norm = (f"loudnorm=I=-14:TP=-2:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:"
                f"measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:"
                "linear=true")
        dest = out / f"{n:02d}-{slug}.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", args.video, *cut, "-map", "0:v", "-map", "1:a",
                        "-c:v", "copy", "-af", f"{fades},{norm}", "-ar", "48000", "-c:a", "aac", "-b:a", "192k",
                        "-shortest", str(dest)], check=True)
        print(f"{dest.name}: {name} from {h['start']:.2f} s", flush=True)


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = p.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("pick", help="find the hit in each track")
    a.add_argument("--video", required=True, help="the silent render (sets how much music is needed)")
    a.add_argument("--out", required=True, help="folder for hits.json and hits.png")
    a.add_argument("tracks", nargs="+", help="audio files")
    b = sub.add_parser("mux", help="one video per track in hits.json")
    b.add_argument("--video", required=True)
    b.add_argument("--hits", required=True)
    b.add_argument("--out", required=True)
    args = p.parse_args()
    pick(args) if args.cmd == "pick" else mux(args)


if __name__ == "__main__":
    main()
