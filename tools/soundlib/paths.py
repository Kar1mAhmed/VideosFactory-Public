"""Where the sound library lives on disk. Override the root with SOUNDLIB_ROOT."""

from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(os.environ.get("SOUNDLIB_ROOT", "D:/sound-library"))
DOWNLOADS = ROOT / "downloads"  # untouched originals (zips, source files)
EXTRACT = ROOT / "extract"  # temporary unpack area, emptied after ingest
FILES = ROOT / "files"  # normalised working copies, one per sound
INDEX = ROOT / "index"  # JSONL records
RAW_INDEX = INDEX / "raw"  # per-source metadata as fetched, before analysis
LOGS = ROOT / "logs"

BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/140.0 Safari/537.36"
)


def record_files() -> list[Path]:
    """Every JSONL file that holds sound records: sounds.jsonl (ingest) first, then the others such as
    procedural.jsonl (synth_memes) or elevenlabs.jsonl (generate). Not the logs: skipped.jsonl and the
    Drive upload manifests drive*.jsonl."""
    main = INDEX / "sounds.jsonl"
    return [main, *sorted(p for p in INDEX.glob("*.jsonl")
                          if p.name not in ("sounds.jsonl", "skipped.jsonl") and not p.name.startswith("drive"))]


def ensure_dirs() -> None:
    for d in (DOWNLOADS, EXTRACT, FILES, INDEX, RAW_INDEX, LOGS):
        d.mkdir(parents=True, exist_ok=True)
