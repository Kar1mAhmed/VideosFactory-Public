"""Build the list of meme and cultural sounds to generate, from the famous-SFX research notes.

    uv run python -m soundlib.wanted            # writes tools/soundlib/wanted.json and prints a summary

Each row of the canon tables (A-I global, J Egyptian/Arabic) becomes an entry when its "safe
alternative" column carries a quoted generation prompt and its risk is not NO. The prompt describes an
original sound of the same class, never a copy: the record keeps the meme name only as an alias, so a
search for "vine boom" finds the original thud we made. Rows that call for an original voice line
(Egyptian exclamations, "bruh") are listed under `voice` for TTS later.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

NOTES = Path(__file__).resolve().parents[2] / "docs/research/sound-library/research_notes/Sound library and Egyptian voice/famous_sfx_canon.md"
OUT = Path(__file__).with_name("wanted.json")

SECTION_CATEGORY = {"A": "Stinger", "B": "Cartoon", "C": "Whoosh", "D": "Impact", "E": "Interface", "F": "Riser",
                    "G": "Money", "H": "Ambience", "I": "Human", "J": "Egyptian"}
CUE_TYPE = {"A": "sting", "B": "sting", "C": "whoosh", "D": "impact", "E": "pop", "F": "riser", "G": "money",
            "H": "ambience", "I": "sting", "J": "sting"}
QUOTED = re.compile(r'"([^"]{8,})"')
SECONDS = re.compile(r"(\d+(?:\.\d+)?)\s*s\b")


def _cells(line: str) -> list[str]:
    return [c.strip() for c in line.strip().strip("|").split("|")]


def parse(text: str) -> tuple[list[dict], list[dict]]:
    sfx, voice = [], []
    section = None
    header: list[str] = []
    for line in text.splitlines():
        m = re.match(r"####\s+([A-I])\.", line) or re.match(r"###\s+Table\s+(J)\b", line)
        if m:
            section, header = m.group(1), []
            continue
        if section is None or not line.startswith("|"):
            continue
        cells = _cells(line)
        if cells and cells[0] == "#":
            header = [c.lower() for c in cells]
            continue
        if not header or set(line) <= set("|- "):
            continue
        row = dict(zip(header, cells))
        name = row.get("name") or row.get("name (transliteration)", "")
        risk = row.get("risk", "")
        alt = row.get("safe alternative / prompt") or row.get("safe alternative / elevenlabs prompt") or ""
        if risk.upper().startswith("NO") or "do not use" in alt.lower() or alt.lower().startswith("skip"):
            continue
        aliases = [a.strip(' "“”') for a in re.split(r",|/", row.get("aliases", "")) if a.strip() not in ("", "—")]
        arabic = row.get("arabic", "")
        base = {
            "ref": f"{section}{row.get('#', '').lstrip('J')}" if section != "J" else row.get("#", ""),
            "name": name,
            "aliases": [x for x in [name, *aliases, arabic] if x and x != "—"],
            "use_for": row.get("use for") or row.get("use for (moment)", ""),
            "category": SECTION_CATEGORY[section],
            "cue_type": CUE_TYPE[section],
            "meme_risk": risk,
        }
        prompts = QUOTED.findall(alt)
        if prompts:
            p = prompts[0]
            d = SECONDS.search(p)
            sfx.append({**base, "prompt": p, "duration_seconds": float(d.group(1)) if d else None,
                        "loop": section == "H", "takes": 3})
        elif re.search(r"original (tts|voice|line)|re-voiced|record an original", alt.lower()):
            voice.append({**base, "line": arabic or name, "note": alt})
    return sfx, voice


def main() -> None:
    sfx, voice = parse(NOTES.read_text(encoding="utf-8"))
    OUT.write_text(json.dumps({"source": str(NOTES.name), "sfx": sfx, "voice": voice}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    by = {}
    for e in sfx:
        by[e["category"]] = by.get(e["category"], 0) + 1
    print(f"{len(sfx)} sound prompts ({sum(e['takes'] for e in sfx)} takes), {len(voice)} voice lines -> {OUT}")
    print(", ".join(f"{k} {v}" for k, v in sorted(by.items())))


if __name__ == "__main__":
    main()
