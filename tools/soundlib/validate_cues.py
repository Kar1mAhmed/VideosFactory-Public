"""Check a cue sheet (cues.json) against the placement rules in docs/rules/sound-design.md.

    uv run python -m soundlib.validate_cues remotion/src/marathon/cues.json \
        --words projects/03-1904-marathon/vo/vo-marathon.words.json --preset explainer
    ... --prune --out cues.pruned.json     # drop the lowest-priority cues until the budgets pass

Timeline peak of a cue = startFrame + (peakOffsetFrames - trimBeforeFrames) / rate.
House convention: a sync hit peaks on the event frame or one frame after it (start = event - peak + 1).
Exit code 1 when any ERROR remains. WARN lines are advice.
"""
from __future__ import annotations

import argparse
import json
import sys
from dataclasses import dataclass, field
from pathlib import Path

# kind: sync (peak on the event), lead (peak on a cut), reaction (after the line ends),
#       bed (ambience / music, untimed), foley (sync but not an accent), run (tick/counter runs)
# window: allowed (peak - event) in frames. gain: advised range vs voice at 0 dB. per60: max per 60 s.
CLASSES: dict[str, dict] = {
    "hook_hit":    {"kind": "sync", "window": (0, 1), "gain": (-6, -3), "per60": 1},
    "whoosh":      {"kind": "lead", "window": (-1, 1), "gain": (-12, -8), "per60": 10},
    "swish_zoom":  {"kind": "lead", "window": (0, 1), "gain": (-14, -10), "per60": 4},
    "pop":         {"kind": "sync", "window": (0, 1), "gain": (-14, -6), "per60": 12},
    "tick_run":    {"kind": "run", "window": (-1, 1), "gain": (-20, -16), "per60": 3},
    "counter":     {"kind": "run", "window": (-1, 1), "gain": (-20, -10), "per60": 2},
    "money":       {"kind": "sync", "window": (0, 1), "gain": (-12, -8), "per60": 2},
    "impact":      {"kind": "sync", "window": (0, 1), "gain": (-8, -4), "per60": 4},
    "riser":       {"kind": "riser", "window": None, "gain": (-24, -10), "per60": 2},
    "reveal_hit":  {"kind": "sync", "window": (0, 1), "gain": (-6, -3), "per60": 2},
    "sting":       {"kind": "reaction", "window": (6, 15), "gain": (-6, -2), "per60": 3},
    "fail":        {"kind": "reaction", "window": (10, 15), "gain": (-8, -4), "per60": 1},
    "realization": {"kind": "reaction", "window": (25, 50), "gain": (-12, -8), "per60": 1},
    "awkward":     {"kind": "reaction", "window": (45, 75), "gain": (-14, -10), "per60": 1},
    "foley":       {"kind": "foley", "window": (0, 1), "gain": (-18, -12), "per60": None},
    "ambience":    {"kind": "bed", "window": None, "gain": (-30, -12), "per60": None},
    "drop_out":    {"kind": "bed", "window": None, "gain": None, "per60": 3},
}
ALIASES = {"swish": "whoosh", "swoosh": "whoosh", "transition": "whoosh", "hit": "impact", "boom": "impact",
           "ding": "pop", "click": "pop", "accent": "pop", "cash": "money", "coin": "money", "bed": "ambience",
           "reaction": "sting", "meme": "sting", "build": "riser", "reveal": "reveal_hit"}
# Accents allowed in any rolling 10 s window, per series preset (from the per-60 s budgets).
PRESETS = {"explainer": {"per10": 4, "per60": 15, "stings60": 1},
           "facts": {"per10": 6, "per60": 24, "stings60": 3},
           "comedy": {"per10": 3, "per60": 12, "stings60": 4}}
MIN_GAP = 15          # frames between two accents (tick runs count once)
REACTION_CLEAR = (-3, 12)  # no word may sound in [peak-3, peak+12] around a reaction cue
MASK_DB = -10         # a cue over a word must sit at or under this gain


@dataclass
class Issue:
    level: str
    cue: str
    rule: str
    text: str

    def __str__(self) -> str:
        return f"{self.level:5s} {self.cue:6s} {self.rule:9s} {self.text}"


@dataclass
class Cue:
    raw: dict
    cls: str
    spec: dict
    peak: float
    event: int | None
    priority: int

    @property
    def id(self) -> str:
        return str(self.raw.get("id", "?"))

    @property
    def accent(self) -> bool:
        return self.spec["kind"] in ("sync", "lead", "reaction", "run", "riser")

    @property
    def start(self) -> int:
        return int(self.raw.get("startFrame", 0))

    @property
    def end(self) -> int:
        return self.start + int(self.raw.get("durationFrames", 0))


@dataclass
class Report:
    issues: list[Issue] = field(default_factory=list)
    dropped: list[str] = field(default_factory=list)

    def add(self, level: str, cue: str, rule: str, text: str) -> None:
        self.issues.append(Issue(level, cue, rule, text))

    @property
    def errors(self) -> list[Issue]:
        return [i for i in self.issues if i.level == "ERROR"]


def load_cues(sheet: dict) -> list[Cue]:
    fps = sheet.get("fps", 30)
    out = []
    for c in sheet.get("cues", []):
        cls = ALIASES.get(c.get("type", ""), c.get("type", ""))
        spec = CLASSES.get(cls, {"kind": "sync", "window": (0, 1), "gain": None, "per60": None, "unknown": True})
        rate = c.get("rate") or 1
        peak = c.get("startFrame", 0) + (c.get("peakOffsetFrames", 0) - c.get("trimBeforeFrames", 0)) / rate
        ev = c.get("event") or {}
        frame = ev.get("frame")
        if frame is None and ev.get("time") is not None:
            frame = round(ev["time"] * fps)
        out.append(Cue(c, cls, spec, peak, frame, int(c.get("priority", 2))))
    return sorted(out, key=lambda q: q.peak)


def load_words(path: Path | None, fps: int) -> tuple[list[tuple[str, int, int]], int | None]:
    if not path:
        return [], None
    d = json.loads(path.read_text(encoding="utf-8"))
    words = [(w, round(s * fps), round(e * fps)) for w, s, e in d.get("words", [])]
    dur = round(d["duration"] * fps) if d.get("duration") else None
    return words, dur


def check(sheet: dict, words: list[tuple[str, int, int]], duration: int | None, preset: str) -> Report:
    fps = sheet.get("fps", 30)
    cues = load_cues(sheet)
    rep = Report()
    p = PRESETS[preset]
    length_s = (duration or max((c.end for c in cues), default=0)) / fps
    scale = max(length_s, 30) / 60  # per-60 s budgets, never stricter than a 30 s clip

    for c in cues:
        r = c.raw
        if c.spec.get("unknown"):
            rep.add("WARN", c.id, "type", f"unknown cue type '{r.get('type')}'; checked as a sync hit")
        # 1 anchoring
        if c.event is None:
            rep.add("ERROR", c.id, "anchor", "no event frame: every cue needs the event it serves")
        if not str(r.get("reason", "")).strip():
            rep.add("WARN", c.id, "anchor", "no reason given")
        # 2-4 timing
        win = c.spec.get("window")
        if win and c.event is not None:
            d = c.peak - c.event
            if not (win[0] - 0.01 <= d <= win[1] + 0.01):
                level = "ERROR" if c.spec["kind"] in ("sync", "lead", "reaction") else "WARN"
                rep.add(level, c.id, "timing", f"{c.cls} peaks {d:+.1f} frames from its event (allowed {win[0]:+d}..{win[1]:+d})")
        # gain advice
        g, rng = r.get("gainDb"), c.spec.get("gain")
        if g is not None and rng and not (rng[0] - 0.01 <= g <= rng[1] + 0.01):
            rep.add("WARN", c.id, "gain", f"{c.cls} at {g} dB; advised {rng[0]}..{rng[1]} dB vs voice")
        # 4-5 voice clearance and masking
        if words and c.spec["kind"] not in ("bed",):
            if c.spec["kind"] == "reaction":
                lo, hi = c.peak + REACTION_CLEAR[0], c.peak + REACTION_CLEAR[1]
                hit = [w for w in words if w[1] < hi and w[2] > lo]
                if hit:
                    rep.add("ERROR", c.id, "gap", f"'{hit[0][0]}' is spoken within {REACTION_CLEAR} frames of the {c.cls}; add a pause after the punchline")
            elif g is not None and g > MASK_DB:
                over = [w for w in words if w[1] <= c.peak <= w[2]]
                if over:
                    rep.add("WARN", c.id, "mask", f"{c.cls} at {g} dB peaks on the word '{over[0][0]}'; keep it at or under {MASK_DB} dB or move it into a gap")
        # 9 tail
        if duration and c.end > duration + 1:
            rep.add("WARN", c.id, "tail", f"runs {c.end - duration} frames past the end; it will be cut off")

    # 7 spacing and variation
    accents = [c for c in cues if c.accent]
    for a, b in zip(accents, accents[1:]):
        if b.peak - a.peak < MIN_GAP and not (a.spec["kind"] == "run" or b.spec["kind"] == "run"):
            rep.add("WARN", b.id, "spacing", f"{b.peak - a.peak:.0f} frames after {a.id}; accents need {MIN_GAP}+ frames apart")
    by_type: dict[str, list[Cue]] = {}
    for c in cues:
        by_type.setdefault(c.cls, []).append(c)
    for cls, group in by_type.items():
        for a, b in zip(group, group[1:]):
            if a.raw.get("asset") and a.raw.get("asset") == b.raw.get("asset") and cls not in ("ambience", "foley", "tick_run"):
                rep.add("WARN", b.id, "variety", f"same asset as the previous {cls} ({a.id}); alternate takes")
        if len(group) >= 3 and cls not in ("ambience",) and len({c.raw.get("asset") for c in group}) < 2:
            rep.add("WARN", group[0].id, "variety", f"{len(group)} {cls} cues all use one asset; use at least 2 takes")
        per60 = CLASSES.get(cls, {}).get("per60")
        if per60 and len(group) > per60 * scale + 0.5:
            rep.add("ERROR", group[0].id, "budget", f"{len(group)} {cls} cues in {length_s:.0f} s; budget {per60}/60 s")

    # 6 density
    def rolling_peak(cs: list[Cue]) -> tuple[int, float]:
        best, at = 0, 0.0
        runs_seen: set[str] = set()
        for c in cs:
            win = [d for d in cs if c.peak <= d.peak < c.peak + 10 * fps]
            n = sum(1 for d in win if d.spec["kind"] != "run") + len({d.id for d in win if d.spec["kind"] == "run"} - runs_seen)
            if n > best:
                best, at = n, c.peak
        return best, at

    n10, at = rolling_peak(accents)
    if n10 > p["per10"]:
        rep.add("ERROR", "-", "density", f"{n10} accents in the 10 s from frame {at:.0f}; preset '{preset}' allows {p['per10']}")
    if len(accents) > p["per60"] * scale + 0.5:
        rep.add("ERROR", "-", "density", f"{len(accents)} accents in {length_s:.0f} s; preset '{preset}' allows {p['per60']}/60 s")
    stings = [c for c in cues if c.spec["kind"] == "reaction"]
    if len(stings) > p["stings60"] * scale + 0.5:
        rep.add("ERROR", "-", "density", f"{len(stings)} reaction stings; preset '{preset}' allows {p['stings60']}/60 s")

    # 8 risers need a paired hit; at most one riser chain per 30 s
    risers = by_type.get("riser", [])
    for rz in risers:
        paired = [c for c in cues if c.spec["kind"] == "sync" and c.event is not None and 2 <= c.event - rz.end <= 6]
        if not paired:
            rep.add("WARN", rz.id, "chain", "riser has no hit 2-6 frames after it ends")
    for a, b in zip(risers, risers[1:]):
        if b.peak - a.peak < 30 * fps:
            rep.add("ERROR", b.id, "chain", "second riser chain within 30 s")

    # 9 hook: voice or a hook hit by frame 15
    first_word = words[0][1] if words else None
    first_peak = min((c.peak for c in accents), default=None)
    if (first_word is None or first_word > 15) and (first_peak is None or first_peak > 15):
        rep.add("WARN", "-", "hook", "nothing sounds by frame 15: start the voice or add a hook_hit")

    # 12 licence fields, when the cue carries library metadata
    for c in cues:
        lib = c.raw.get("library") or {}
        if lib.get("risk") == "risky":
            rep.add("ERROR", c.id, "licence", f"asset is flagged risky: {lib.get('risk_note', '')}")
        if lib.get("credit_required"):
            rep.add("WARN", c.id, "licence", "asset needs a credit line in the description")
    return rep


def prune(sheet: dict, words, duration, preset: str, max_rounds: int = 200) -> tuple[dict, list[str]]:
    """Drop the lowest-priority accent (highest priority number, latest first) while budget errors remain."""
    sheet = json.loads(json.dumps(sheet))
    dropped: list[str] = []
    for _ in range(max_rounds):
        rep = check(sheet, words, duration, preset)
        if not any(i.rule in ("density", "budget", "chain") for i in rep.errors):
            break
        cues = load_cues(sheet)
        cand = [c for c in cues if c.accent and c.cls != "hook_hit"]
        if not cand:
            break
        worst = max(cand, key=lambda c: (c.priority, c.peak))
        sheet["cues"] = [c for c in sheet["cues"] if c.get("id") != worst.id]
        dropped.append(f"{worst.id} ({worst.cls}, priority {worst.priority})")
    return sheet, dropped


def main() -> None:
    ap = argparse.ArgumentParser(prog="validate_cues")
    ap.add_argument("cues", type=Path)
    ap.add_argument("--words", type=Path, help="TTS word timings (*.words.json)")
    ap.add_argument("--preset", choices=sorted(PRESETS), default="explainer")
    ap.add_argument("--prune", action="store_true", help="drop low-priority cues until budgets pass")
    ap.add_argument("--out", type=Path, help="where --prune writes the pruned sheet")
    a = ap.parse_args()
    sheet = json.loads(a.cues.read_text(encoding="utf-8"))
    words, duration = load_words(a.words, sheet.get("fps", 30))
    if a.prune:
        sheet, dropped = prune(sheet, words, duration, a.preset)
        for d in dropped:
            print(f"dropped {d}")
        if a.out:
            a.out.write_text(json.dumps(sheet, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    rep = check(sheet, words, duration, a.preset)
    for i in rep.issues:
        print(i)
    n_err, n_warn = len(rep.errors), len(rep.issues) - len(rep.errors)
    print(f"{len(sheet.get('cues', []))} cues, {n_err} errors, {n_warn} warnings (preset {a.preset})")
    sys.exit(1 if n_err else 0)


if __name__ == "__main__":
    main()
