"""Re-run the classifier over index/sounds.jsonl without decoding any audio.

    uv run python -m soundlib.reclassify [--dry-run]

Use it after changing the rules in classify.py. Only `category` and `use_for` change; the file is
rewritten in place through a temporary file. Do not run it while an ingest is appending.
"""
from __future__ import annotations

import argparse
import json
import os
from collections import Counter
from pathlib import PurePosixPath

from .classify import classify
from .paths import INDEX, RAW_INDEX


def _bsb_keywords() -> dict[str, dict]:
    out: dict[str, dict] = {}
    raw = RAW_INDEX / "bigsoundbank.jsonl"
    if raw.exists():
        for line in raw.read_text(encoding="utf-8").splitlines():
            if line.strip():
                m = json.loads(line)
                out[str(m.get("source_id"))] = m
    return out


def recategorise(rec: dict, bsb: dict[str, dict]) -> tuple[str, str]:
    name = rec.get("name", "")
    if rec["source"] == "bigsoundbank":
        meta = bsb.get(rec.get("orig", "").rsplit(":", 1)[-1], {})
        cat, use = classify(name, rec.get("description", ""), rec.get("ucs_category", ""), " ".join(meta.get("keywords", [])))
    else:
        member = PurePosixPath(rec.get("orig", "").split(":", 2)[-1].replace("\\", "/"))
        folder = member.parts[0] if len(member.parts) > 1 else ""
        sub = " / ".join(member.parts[1:-1])
        lib = rec.get("library", "")
        desc = rec.get("description", "")
        if desc.endswith(")") and desc.startswith(f"{name} ("):
            desc = ""  # the fallback description only repeats the name and pack
        libname = lib.removeprefix("Kenney ") if rec["source"] == "kenney" else (folder.partition(" - ")[2] or folder)
        cat, use = classify(name, desc, sub, libname)
    if cat == "Ambience" and (rec.get("duration_ms") or 0) < 4000:
        cat, use = classify(name.replace("ambience", ""), "")
    return cat, use


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    path = INDEX / "sounds.jsonl"
    bsb = _bsb_keywords()
    out, moves = [], Counter()
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        rec = json.loads(line)
        cat, use = recategorise(rec, bsb)
        if cat != rec.get("category"):
            moves[(rec.get("category"), cat)] += 1
        rec["category"], rec["use_for"] = cat, use
        out.append(json.dumps(rec, ensure_ascii=False))
    for (old, new), n in moves.most_common(25):
        print(f"{n:5d}  {old} -> {new}")
    print(f"{sum(moves.values())} of {len(out)} records change category")
    if not a.dry_run:
        tmp = path.with_suffix(".jsonl.tmp")
        tmp.write_text("\n".join(out) + "\n", encoding="utf-8")
        os.replace(tmp, path)


if __name__ == "__main__":
    main()
