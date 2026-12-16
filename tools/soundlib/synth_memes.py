"""Meme-class sound effects synthesised from code: no samples, no third-party audio, no voices.

    uv run python -m soundlib.synth_memes          # writes files/procedural/*.mp3 and index/procedural.jsonl

Each sound is an original take on a generic comedy gesture (sub-bass boom, air horn, sad trombone,
boing, bonk, dramatic stab, flirty synth slide, bass-boosted stinger, fail impact). The meme names
live only in `aliases`, so search finds them; the sounds themselves copy no recording or melody.
Safe to run again: it rewrites every file and the record file.
"""
from __future__ import annotations

import json
import wave
from datetime import date
from pathlib import Path

import numpy as np

from .analyze import normalise_and_measure
from .paths import DOWNLOADS, FILES, INDEX

SR = 48000
OUT_WAV = DOWNLOADS / "procedural"
OUT_MP3 = FILES / "procedural"
RECORDS = INDEX / "procedural.jsonl"
LICENCE = {
    "licence": "Original, made in-house from code (no samples, no third-party audio): any use, no attribution",
    "licence_url": "",
    "credit_required": False, "redistributable": True, "ai_training_ok": True, "licence_version": "",
}


# ---------------------------------------------------------------- building blocks


def t_axis(seconds: float) -> np.ndarray:
    return np.arange(int(seconds * SR)) / SR


def phase(freq: np.ndarray | float, n: int) -> np.ndarray:
    """Running phase for a (possibly time-varying) frequency in Hz."""
    f = np.broadcast_to(np.asarray(freq, dtype=np.float64), (n,))
    return 2 * np.pi * np.cumsum(f) / SR


def saw(freq, n: int, harmonics: int = 30, bright: np.ndarray | float = 1.0) -> np.ndarray:
    """Band-limited sawtooth by additive synthesis; `bright` (0..1, may vary in time) tilts the harmonics."""
    ph = phase(freq, n)
    f0 = float(np.max(np.broadcast_to(np.asarray(freq, dtype=np.float64), (n,))))
    out = np.zeros(n)
    b = np.broadcast_to(np.asarray(bright, dtype=np.float64), (n,))
    for k in range(1, harmonics + 1):
        if k * f0 > SR / 2.2:
            break
        out += np.sin(k * ph) / k * np.power(np.clip(b, 0.02, 1.0), (k - 1) / 4)
    return out


def env_adsr(n: int, a: float, d: float, s: float, r: float) -> np.ndarray:
    """Attack, decay (s), sustain level, release (s), all over n samples."""
    e = np.full(n, s)
    na, nd, nr = int(a * SR), int(d * SR), int(r * SR)
    na = min(na, n)
    e[:na] = np.linspace(0, 1, na, endpoint=False)
    nd = min(nd, n - na)
    e[na:na + nd] = np.linspace(1, s, nd, endpoint=False)
    if nr:
        nr = min(nr, n)
        e[-nr:] *= np.linspace(1, 0, nr)
    return e


def lowpass(x: np.ndarray, cutoff: float) -> np.ndarray:
    """One-pole low-pass, applied twice (12 dB/oct)."""
    a = np.exp(-2 * np.pi * cutoff / SR)
    for _ in range(2):
        y = np.empty_like(x)
        acc = 0.0
        for i, v in enumerate(x):
            acc = (1 - a) * v + a * acc
            y[i] = acc
        x = y
    return x


def reverb(x: np.ndarray, seconds: float, mix: float, seed: int, bright: float = 0.5) -> np.ndarray:
    x = tail(x, 60)  # no hard stop where the dry sound ends
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    ir = rng.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
    ir = np.convolve(ir, np.ones(int(2 + (1 - bright) * 30)) / (2 + (1 - bright) * 30), mode="same")
    dry = np.concatenate([x, np.zeros(n)])
    wet = np.convolve(x, ir)[: len(dry)]
    wet = np.pad(wet, (0, len(dry) - len(wet)))
    wet /= np.max(np.abs(wet)) + 1e-9
    dry /= np.max(np.abs(dry)) + 1e-9
    return (1 - mix) * dry + mix * wet


def drive(x: np.ndarray, amount: float) -> np.ndarray:
    return np.tanh(x * amount) / np.tanh(amount)


def place(total: float, *parts: tuple[float, np.ndarray]) -> np.ndarray:
    out = np.zeros(int(total * SR))
    for start, sig in parts:
        i = int(start * SR)
        j = min(len(out), i + len(sig))
        out[i:j] += sig[: j - i]
    return out


def tail(x: np.ndarray, ms: float = 15) -> np.ndarray:
    n = int(ms / 1000 * SR)
    x = x.copy()
    x[-n:] *= np.linspace(1, 0, n)
    return x


# ---------------------------------------------------------------- the sounds


def sub_boom(seed: int, f_end: float, length: float) -> np.ndarray:
    """Deep sub-bass thud: fast pitch drop, a click on the front, saturation and a short room."""
    t = t_axis(length)
    f = f_end + (f_end * 2.4) * np.exp(-t / 0.035)
    body = np.sin(phase(f, len(t))) * np.exp(-t / (length * 0.2))
    rng = np.random.default_rng(seed)
    click = rng.standard_normal(len(t)) * np.exp(-t / 0.004) * 0.6
    x = drive(body + 0.35 * np.sin(2 * phase(f, len(t))) * np.exp(-t / 0.12) + click, 2.2)
    return reverb(tail(x, 350), 0.9, 0.18, seed, bright=0.2)


def air_horn(seed: int, pattern: list[tuple[float, float]], pitch: float) -> np.ndarray:
    """Stadium air horn: detuned bright saw stack with a nasal band, clipped; pattern = (start, length)."""
    blasts = []
    for start, dur in pattern:
        n = int(dur * SR)
        f = pitch * (1 + 0.012 * np.exp(-np.arange(n) / SR / 0.04))  # slight scoop up at the start
        x = sum(saw(f * d, n, harmonics=24) for d in (1.0, 1.006, 0.994)) + 0.5 * saw(f / 2, n, harmonics=24)
        x = drive(x * env_adsr(n, 0.012, 0.05, 0.9, 0.04), 3.0)
        blasts.append((start, x))
    end = max(s + d for s, d in pattern) + 0.6
    return reverb(place(end, *blasts), 0.6, 0.15, seed, bright=0.8)


def sad_trombone(seed: int, root: float, beat: float) -> np.ndarray:
    """Muted brass 'wah wah wah waaah': four falling semitones, a wah on every note, vibrato on the last."""
    notes = [root * 2 ** (-k / 12) for k in range(4)]
    parts = []
    for i, f0 in enumerate(notes):
        last = i == 3
        dur = beat * (3.2 if last else 0.9)
        n = int(dur * SR)
        t = np.arange(n) / SR
        vib = 1 + (0.018 * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - 0.25) / 0.3, 0, 1) if last else 0)
        f = f0 * vib * (1 - 0.015 * np.exp(-t / 0.05))
        wah = 0.25 + 0.75 * np.clip(np.sin(np.pi * np.clip(t / (0.55 * dur), 0, 1)), 0, 1)  # mute opens, closes
        if last:
            wah = 0.25 + 0.6 * (0.5 + 0.5 * np.sin(2 * np.pi * 2.2 * t - np.pi / 2))
        x = saw(f, n, harmonics=28, bright=wah) * env_adsr(n, 0.03, 0.08, 0.85, 0.12 if not last else 0.6)
        parts.append((i * beat, x))
    total = 3 * beat + beat * 3.2 + 0.7
    return reverb(place(total, *parts), 0.7, 0.16, seed, bright=0.4)


def boing(seed: int, f0: float, length: float) -> np.ndarray:
    """Cartoon spring: a twangy tone whose pitch wobbles fast and settles, with a short attack thunk."""
    t = t_axis(length)
    wob = np.exp(-t / (length * 0.45))
    f = f0 * (1 + 0.55 * wob * np.sin(2 * np.pi * 11 * t)) * (1 + 0.25 * wob)
    x = (np.sin(phase(f, len(t))) + 0.35 * np.sin(phase(2.01 * f, len(t)))) * np.exp(-t / (length * 0.38))
    rng = np.random.default_rng(seed)
    x += rng.standard_normal(len(t)) * np.exp(-t / 0.006) * 0.3
    return tail(drive(x, 1.4))


def bonk(seed: int, scale: float) -> np.ndarray:
    """Hollow wooden knock on a head: damped wood modes plus a low thump."""
    t = t_axis(0.5)
    modes = [(620, 0.06, 1.0), (1410, 0.035, 0.55), (2650, 0.02, 0.3), (180, 0.09, 0.8)]
    x = sum(a * np.sin(2 * np.pi * f * scale * t) * np.exp(-t / d) for f, d, a in modes)
    rng = np.random.default_rng(seed)
    x += rng.standard_normal(len(t)) * np.exp(-t / 0.003) * 0.4
    return reverb(tail(x), 0.35, 0.12, seed, bright=0.6)


def dramatic_stab(seed: int, root: float) -> np.ndarray:
    """'Dun dun DUNNN': two short low brass stabs and a long one a step lower, minor chord, timpani hit."""
    def stab(f, dur, rel):
        n = int(dur * SR)
        chord = [f, f * 2 ** (3 / 12), f * 2 ** (7 / 12), f / 2]
        x = sum(saw(c * (1 + 0.003 * i), n, harmonics=26) for i, c in enumerate(chord))
        bright = np.clip(1.2 * np.exp(-np.arange(n) / SR / 0.25), 0.15, 1)
        x = x * (0.6 + 0.4 * bright) * env_adsr(n, 0.01, 0.15, 0.7, rel)
        return drive(x, 1.6)

    def timp(f, dur):
        t = t_axis(dur)
        rng = np.random.default_rng(seed)
        return (np.sin(phase(f * (1 + 0.1 * np.exp(-t / 0.05)), len(t))) * np.exp(-t / 0.6)
                + rng.standard_normal(len(t)) * np.exp(-t / 0.02) * 0.3)

    low = root * 2 ** (-2 / 12)
    x = place(3.4, (0.0, stab(root, 0.32, 0.08)), (0.42, stab(root, 0.32, 0.08)),
              (0.84, stab(low, 1.9, 0.9)), (0.84, 1.2 * timp(low / 2, 2.0)))
    return reverb(x, 1.6, 0.25, seed, bright=0.4)


def rizz_slide(seed: int, f0: float) -> np.ndarray:
    """Smooth flirty synth 'wub': a slow glide up with vibrato, then a bright twinkle."""
    t = t_axis(1.3)
    glide = f0 * 2 ** (np.clip(t / 0.55, 0, 1) * 7 / 12)
    f = glide * (1 + 0.02 * np.sin(2 * np.pi * 6 * t) * np.clip((t - 0.4) / 0.2, 0, 1))
    pad = saw(f, len(t), harmonics=12, bright=0.35) * env_adsr(len(t), 0.08, 0.2, 0.8, 0.35)
    tw = np.zeros(len(t))
    for k, (start, fr) in enumerate([(0.62, 2637), (0.72, 3136), (0.82, 3951)]):
        seg = t_axis(0.45)
        i = int(start * SR)
        s = np.sin(2 * np.pi * fr * seg) * np.exp(-seg / 0.12) * 0.25
        tw[i:i + len(s)] += s[: len(tw) - i]
    return reverb(pad + tw, 1.1, 0.3, seed, bright=0.9)


def bass_stinger(seed: int, f0: float) -> np.ndarray:
    """Bass-boosted comedy stinger: an over-driven 808 hit, crushed to a few bits, with a crackle tail."""
    t = t_axis(1.6)
    f = f0 * (1 + 1.5 * np.exp(-t / 0.03))
    x = np.sin(phase(f, len(t))) * np.exp(-t / 0.55)
    x = drive(x * 1.0, 9.0)
    steps = 2 ** 5
    x = np.round(x * steps) / steps  # bit crush
    rng = np.random.default_rng(seed)
    x += (rng.random(len(t)) < 0.002) * rng.standard_normal(len(t)) * 0.5 * np.exp(-t / 0.5)
    return tail(x)


def fail_impact(seed: int, f0: float) -> np.ndarray:
    """Slow-motion fail: a reversed swell into a deep, dull drone impact."""
    swell_t = t_axis(1.1)
    rng = np.random.default_rng(seed)
    noise = lowpass(rng.standard_normal(len(swell_t)), 1800)
    swell = noise * (swell_t / swell_t[-1]) ** 3 * 0.6
    t = t_axis(2.6)
    f = f0 * (1 + 0.6 * np.exp(-t / 0.08))
    hit = (np.sin(phase(f, len(t))) + 0.4 * np.sin(phase(f * 1.5, len(t)))) * np.exp(-t / 1.1)
    hit += rng.standard_normal(len(t)) * np.exp(-t / 0.05) * 0.4
    x = place(3.8, (0.0, swell), (1.1, drive(hit, 1.8)))
    return reverb(x, 1.4, 0.3, seed, bright=0.2)


# ---------------------------------------------------------------- the set

SET = [
    # id, name, aliases, category, cue_type, use_for, maker
    ("boom", "Sub-bass boom", ["vine boom", "vine thud", "boom meme", "bass boom", "thud"], "Stinger", "sting",
     "After a stupid or bold statement, on a hard cut to a zoomed face or a reveal caption",
     [lambda: sub_boom(1, 46, 1.4), lambda: sub_boom(2, 52, 1.1), lambda: sub_boom(3, 40, 1.8)]),
    ("airhorn", "Stadium air horn", ["MLG air horn", "air horn", "airhorn", "hype horn"], "Stinger", "sting",
     "Hype moment, a win, an over-the-top 'let's go' beat",
     [lambda: air_horn(4, [(0, 0.16), (0.24, 0.16), (0.48, 0.9)], 466),
      lambda: air_horn(5, [(0, 0.12), (0.18, 0.12), (0.36, 0.12), (0.54, 0.12)], 440),
      lambda: air_horn(6, [(0, 1.1)], 494)]),
    ("sad-trombone", "Sad trombone", ["sad trombone", "wah wah wah", "fail trombone", "losing horn", "womp womp"],
     "Stinger", "sting", "Fail punchline, a plan that flops, a disappointing reveal",
     [lambda: sad_trombone(7, 233.1, 0.42), lambda: sad_trombone(8, 207.7, 0.5), lambda: sad_trombone(9, 261.6, 0.36)]),
    ("boing", "Cartoon boing", ["boing", "spring boing", "bounce", "cartoon spring"], "Cartoon", "sync",
     "Something bounces, springs up or pops into frame",
     [lambda: boing(10, 180, 0.9), lambda: boing(11, 240, 0.7), lambda: boing(12, 140, 1.2)]),
    ("bonk", "Head bonk", ["bonk", "head bonk", "go to horny jail", "knock"], "Cartoon", "sync",
     "A light hit on the head, a 'wake up' tap, a facepalm moment",
     [lambda: bonk(13, 1.0), lambda: bonk(14, 0.8), lambda: bonk(15, 1.25)]),
    ("dun-dun", "Dramatic dun dun dunnn", ["dun dun dun", "dun dun dunnn", "dramatic chipmunk", "dramatic sting"],
     "Stinger", "sting", "Fake-dramatic reveal, a twist, a suspicious look",
     [lambda: dramatic_stab(16, 146.8), lambda: dramatic_stab(17, 130.8)]),
    ("rizz", "Flirty synth slide", ["rizz", "rizz sound", "eyebrow raise", "smooth"], "Stinger", "sting",
     "A smooth or flirty move, a confident wink",
     [lambda: rizz_slide(18, 220), lambda: rizz_slide(19, 262)]),
    ("bass-sting", "Bass-boosted stinger", ["bass boosted", "earrape", "distorted boom", "bass boost meme"],
     "Stinger", "sting", "Absurd over-the-top moment; use sparingly and keep it under the voice",
     [lambda: bass_stinger(20, 48), lambda: bass_stinger(21, 55)]),
    ("fail-impact", "Slow-motion fail impact", ["wasted", "fail impact", "slow motion fail", "game over hit"],
     "Stinger", "sting", "Everything goes wrong: freeze frame, grey-out, the fail card",
     [lambda: fail_impact(22, 41), lambda: fail_impact(23, 49)]),
]


MAX_LUFS = -11.0


def write_wav(path: Path, x: np.ndarray, gain_db: float = 0.0) -> None:
    x = x / (np.max(np.abs(x)) + 1e-9) * 0.89 * 10 ** (gain_db / 20)
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def main() -> int:
    from .classify import tags_from  # same tagger the other sources use

    recs = []
    for key, name, aliases, cat, cue, use_for, makers in SET:
        for take, make in enumerate(makers, 1):
            sid = f"pro-{key}-{take}"
            wav = OUT_WAV / f"{sid}.wav"
            x = make()
            write_wav(wav, x)
            m = normalise_and_measure(wav, OUT_MP3 / f"{sid}.mp3")
            if m["loudness_lufs"] is not None and m["loudness_lufs"] > MAX_LUFS:
                # Dense sounds (horns) come out far louder than the rest of the library at full peak.
                write_wav(wav, x, gain_db=MAX_LUFS - m["loudness_lufs"])
                m = normalise_and_measure(wav, OUT_MP3 / f"{sid}.mp3")
            recs.append({
                "id": sid, "source": "procedural", "orig": f"procedural:{key}:{take}", "kind": "sfx",
                "file": str(OUT_MP3 / f"{sid}.mp3"),
                "name": f"{name} {take}",
                "description": f"{name}, made from code (synthesised, no samples). Variation {take} of {len(makers)}.",
                "aliases": aliases, "library": "In-house synthesised comedy set", "vendor": "VideosFactory",
                "ucs_catid": "", "bundle": "synth-memes", "source_url": "", "category": cat, "use_for": use_for,
                "tags": tags_from(" ".join(aliases), name), "is_loop": False, "risk": "safe",
                "risk_note": "original synthesis of a generic comedy gesture; copies no recording or melody",
                "content_id": "none (original)", "download_date": date.today().isoformat(), "cue_type": cue,
                **LICENCE, **{k: v for k, v in m.items() if k != "embedded"},
            })
            print(f"  {sid}: {m['duration_ms']} ms, {m['loudness_lufs']} LUFS", flush=True)
    RECORDS.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in recs), encoding="utf-8")
    print(f"wrote {len(recs)} sounds to {RECORDS}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
