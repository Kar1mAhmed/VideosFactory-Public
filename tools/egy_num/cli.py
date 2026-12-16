"""egy-num: print the Egyptian voice text for a script (argument, file, or stdin).

    uv run egy-num "كل ودن فيها 32 عضلة"
    uv run egy-num --file script.txt --json     # voice text + spans for captions
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict
from pathlib import Path

from . import normalize, spans


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(prog="egy-num", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("text", nargs="?", help="text to convert (default: stdin)")
    p.add_argument("--file", type=Path, help="read the text from a UTF-8 file")
    p.add_argument("--json", action="store_true", help="print {voice, spans} as JSON")
    a = p.parse_args()
    text = a.file.read_text(encoding="utf-8") if a.file else (a.text if a.text is not None else sys.stdin.read())
    if a.json:
        print(json.dumps({"voice": normalize(text), "spans": [asdict(s) for s in spans(text)]}, ensure_ascii=False, indent=1))
    else:
        print(normalize(text))
    return 0


if __name__ == "__main__":
    sys.exit(main())
