"""Generate the wanted meme and cultural sounds with ElevenLabs, then index them like any other source.

    uv run python -m soundlib.generate --dry-run                  # what would be made, and the credit estimate
    uv run python -m soundlib.generate --only A1,J35 --takes 2    # a few, to audition
    uv run python -m soundlib.generate                            # everything in wanted.json not yet made

Needs ELEVENLABS_API_KEY in the environment (a paid plan: the free plan gives no commercial licence).
Each take is an original sound of the meme's class; the meme name is stored only as an alias so searches
find it. Records go to index/elevenlabs.jsonl (not sounds.jsonl, so it can run beside an ingest).
Resumable: a take whose raw file exists is not requested again.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from datetime import date
from pathlib import Path

import httpx

from .analyze import Skip, normalise_and_measure
from .classify import tags_from
from .paths import DOWNLOADS, FILES, INDEX, ensure_dirs

WANTED = Path(__file__).with_name("wanted.json")
OUT = INDEX / "elevenlabs.jsonl"
API = "https://api.elevenlabs.io/v1/sound-generation"
MODEL = "eleven_text_to_sound_v3"
CREDITS_PER_SECOND = 40  # with duration set (ElevenLabs docs); auto duration is billed per generation
LICENCE = {
    "licence": "Generated with ElevenLabs on a paid plan: commercial use, no attribution",
    "licence_url": "https://elevenlabs.io/terms-of-use",
    "credit_required": False, "redistributable": True, "ai_training_ok": False, "licence_version": "",
}


def _key(entry: dict, take: int) -> str:
    return hashlib.sha1(f"{entry['ref']}\x1f{entry['prompt']}\x1f{take}".encode()).hexdigest()[:12]


def _done() -> set[str]:
    if not OUT.exists():
        return set()
    return {json.loads(l)["orig"] for l in OUT.read_text(encoding="utf-8").splitlines() if l.strip()}


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help="comma-separated refs from wanted.json, e.g. A1,J35")
    ap.add_argument("--takes", type=int, help="takes per sound (default: the entry's own, 3)")
    ap.add_argument("--influence", type=float, default=0.5, help="prompt_influence 0..1")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    wanted = json.loads(WANTED.read_text(encoding="utf-8"))["sfx"]
    if a.only:
        refs = {r.strip() for r in a.only.split(",")}
        wanted = [e for e in wanted if e["ref"] in refs]
    done = _done()
    jobs = [(e, t) for e in wanted for t in range(1, (a.takes or e.get("takes", 3)) + 1)
            if f"elevenlabs:{e['ref']}:{_key(e, t)}" not in done]
    secs = sum((e.get("duration_seconds") or 2.0) for e, _ in jobs)
    print(f"{len(jobs)} takes to make, about {secs:.0f} s of audio, about {secs * CREDITS_PER_SECOND:,.0f} credits")
    if a.dry_run or not jobs:
        return 0
    key = os.environ.get("ELEVENLABS_API_KEY")
    if not key:
        print("Set ELEVENLABS_API_KEY first.", file=sys.stderr)
        return 2
    ensure_dirs()
    raw_dir = DOWNLOADS / "elevenlabs"
    raw_dir.mkdir(parents=True, exist_ok=True)
    made = 0
    with httpx.Client(timeout=120, headers={"xi-api-key": key}) as client, OUT.open("a", encoding="utf-8") as out:
        for e, take in jobs:
            k = _key(e, take)
            raw = raw_dir / f"{e['ref']}-{k}.mp3"
            if not raw.exists():
                body = {"text": e["prompt"], "model_id": MODEL, "prompt_influence": a.influence, "loop": bool(e.get("loop"))}
                if e.get("duration_seconds"):
                    body["duration_seconds"] = max(0.5, min(30.0, e["duration_seconds"]))
                for attempt in range(4):
                    r = client.post(API, params={"output_format": "mp3_44100_128"}, json=body)
                    if r.status_code == 429 or r.status_code >= 500:
                        time.sleep(5 * (attempt + 1))
                        continue
                    break
                if r.status_code != 200:
                    print(f"{e['ref']} take {take}: HTTP {r.status_code} {r.text[:200]}", file=sys.stderr)
                    if r.status_code in (401, 402, 403):
                        return 1  # bad key or out of credits: stop, don't burn the queue
                    continue
                raw.write_bytes(r.content)
            sid = f"ele-{k}"
            try:
                m = normalise_and_measure(raw, FILES / "elevenlabs" / f"{sid}.mp3")
            except Skip as err:
                print(f"{e['ref']} take {take}: skipped ({err})", file=sys.stderr)
                continue
            rec = {
                "id": sid, "source": "elevenlabs", "orig": f"elevenlabs:{e['ref']}:{k}", "kind": "sfx",
                "file": str(FILES / "elevenlabs" / f"{sid}.mp3"),
                "name": f"{e['name'].strip(chr(34))} (original, take {take})",
                "description": f"Original sound in the style of the '{e['name'].strip(chr(34))}' meme, made from the prompt: {e['prompt']}",
                "aliases": e["aliases"], "library": "ElevenLabs originals (meme and cultural set)", "vendor": "ElevenLabs",
                "ucs_catid": "", "bundle": "wanted", "source_url": "", "category": e["category"],
                "use_for": e["use_for"], "tags": tags_from(" ".join(e["aliases"]), e["prompt"]),
                "is_loop": bool(e.get("loop")), "risk": "safe",
                "risk_note": "original recreation of a meme class, not the meme audio",
                "content_id": "none (original generation)", "download_date": date.today().isoformat(),
                "cue_type": e["cue_type"], "prompt": e["prompt"], **LICENCE,
                **{kk: v for kk, v in m.items() if kk != "embedded"},
            }
            out.write(json.dumps(rec, ensure_ascii=False) + "\n")
            out.flush()
            made += 1
            print(f"{made}/{len(jobs)} {e['ref']} take {take}: {m['duration_ms'] / 1000:.1f} s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
