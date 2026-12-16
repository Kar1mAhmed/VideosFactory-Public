"""Offline search over the downloaded sound library (D:/sound-library/index/sounds.jsonl).

    uv run soundlib search "cash register" [--kind sfx] [--category Money] [--limit 10] [--all] [--json]
    uv run soundlib stats
    uv run soundlib build      # rebuild index/sounds.sqlite after an ingest (search does it when stale)
    uv run soundlib embed      # let the audio model listen to new sounds (meaning search, auto-tags)
    uv run soundlib similar <id>
    uv run soundlib serve      # library page with meaning search: http://127.0.0.1:8765

Search mixes two rankings: keywords (names, tags, auto-tags, use) and meaning (CLAP: how the sound
actually sounds, see clap.py). Numbered variants of one sound ("Boom 005", "Boom 006") show as one
result with a variant count.

The dashboard (main-site) is the main place to search once the library is imported there; this
command works without it, straight from the files on disk. Risky (brand) sounds and sounds that need
a credit line are left out unless --all is given.
"""
from __future__ import annotations

import argparse
import json
import re
import sqlite3
import sys
from collections import Counter

from .paths import INDEX

JSONL = INDEX / "sounds.jsonl"
DB = INDEX / "sounds.sqlite"


def _sources() -> list:
    from .paths import record_files
    return record_files()


def _records():
    for path in _sources():
        if path.exists():
            with path.open(encoding="utf-8") as f:
                for line in f:
                    if line.strip():
                        yield line.strip()
COLS = ("name", "aliases", "use_for", "tags", "category", "description", "library", "auto_tags")


def name_words(name: str) -> str:
    """'threeTone2' -> 'three tone 2', 'SBsfi1_Select-Click' -> 'sbsfi 1 select click'."""
    s = re.sub(r"([a-z])([A-Z])", r"\1 \2", name or "")
    s = re.sub(r"([A-Za-z])(\d)|(\d)([A-Za-z])", lambda m: " ".join(x for x in m.groups() if x), s)
    return re.sub(r"[_\-.()\[\]]+", " ", s).lower()


def group_key(r: dict) -> str:
    """Same library and same name once the trailing variant number is gone: 'Boom 005' ~ 'Boom 036'."""
    n = (r.get("name") or "").lower().strip()
    while True:
        m = re.sub(r"[\s_\-.#]*(v|var|take|alt)?[\s_\-.]*\d+[a-z]?$", "", n).strip()
        if m == n or not m:
            break
        n = m
    return f"{r.get('library', '')}|{n}"


def build() -> int:
    tmp = DB.with_suffix(".sqlite.tmp")
    tmp.unlink(missing_ok=True)
    con = sqlite3.connect(tmp)
    con.execute("CREATE TABLE sounds (id TEXT PRIMARY KEY, rec TEXT NOT NULL)")
    con.execute(f"CREATE VIRTUAL TABLE fts USING fts5(id UNINDEXED, {', '.join(COLS)}, tokenize='porter unicode61 remove_diacritics 2')")
    from .clap import auto_tags
    tags = auto_tags()
    n = 0
    for line in _records():
        r = json.loads(line)
        con.execute("INSERT OR REPLACE INTO sounds VALUES (?, ?)", (r["id"], line))
        name = r.get("name", "")
        con.execute(
            "INSERT INTO fts VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (r["id"], f"{name} {name_words(name)}", " ".join(r.get("aliases", [])), r.get("use_for", ""),
             " ".join(r.get("tags", [])), r.get("category", ""), r.get("description", ""), r.get("library", ""),
             "; ".join(tags.get(r["id"], []))),
        )
        n += 1
    con.commit()
    con.close()
    tmp.replace(DB)
    return n


def _fresh() -> None:
    from .clap import TAGS
    newest = max((p.stat().st_mtime for p in [*_sources(), TAGS] if p.exists()), default=0)
    if not DB.exists() or DB.stat().st_mtime < newest:
        print(f"indexed {build()} sounds", file=sys.stderr)


def _match(query: str) -> str:
    words = [w for w in re.findall(r"[\w\u0600-\u06FF]+", query.lower()) if len(w) > 1][:12]
    return " OR ".join(f'"{w}"*' for w in words)


_INDEX = None
_GROUPS: tuple[float, dict[str, list[str]], dict[str, str]] | None = None


def _groups(con) -> tuple[dict[str, list[str]], dict[str, str]]:
    """group key -> all ids, and id -> group key, cached until the index file changes."""
    global _GROUPS
    mtime = DB.stat().st_mtime
    if _GROUPS is None or _GROUPS[0] != mtime:
        members, of = {}, {}
        for rid, rec in con.execute("SELECT id, rec FROM sounds"):
            g = group_key(json.loads(rec))
            members.setdefault(g, []).append(rid)
            of[rid] = g
        _GROUPS = (mtime, members, of)
    return _GROUPS[1], _GROUPS[2]


def clap_index():
    global _INDEX
    if _INDEX is None:
        from .clap import Index
        _INDEX = Index()
    return _INDEX


def rank(query: str, *, kind=None, category=None, source=None, all_=False, limit=20, group=True,
         meaning=True) -> list[dict]:
    """Keyword (FTS5 bm25) and meaning (CLAP) rankings fused by reciprocal rank. Returns records with
    `_variants` (other ids of the same sound) when group=True."""
    from .clap import expand
    _fresh()
    con = sqlite3.connect(DB)
    fused: dict[str, float] = {}
    match = _match(expand(query))
    if match:
        rows = con.execute("SELECT id FROM fts WHERE fts MATCH ? ORDER BY bm25(fts, 0, 6, 6, 3, 5, 4, 2.5, 1, 4) "
                           "LIMIT 400", (match,)).fetchall()
        for i, (rid,) in enumerate(rows):
            fused[rid] = fused.get(rid, 0) + 1 / (20 + i)
    idx = clap_index() if meaning else None
    if idx is not None and idx.ready:
        for i, (rid, _) in enumerate(idx.by_text(query)[:800]):
            fused[rid] = fused.get(rid, 0) + 1.2 / (20 + i)
    out, seen = [], set()
    members, of = _groups(con) if group else ({}, {})
    for rid in sorted(fused, key=fused.get, reverse=True):
        if group and of.get(rid) in seen:
            continue
        row = con.execute("SELECT rec FROM sounds WHERE id = ?", (rid,)).fetchone()
        if not row:
            continue
        r = json.loads(row[0])
        if kind and r.get("kind") != kind:
            continue
        if category and r.get("category", "").lower() != category.lower():
            continue
        if source and r.get("source") != source:
            continue
        if not all_ and (r.get("risk") == "risky" or r.get("credit_required")):
            continue
        if group:
            seen.add(of.get(rid))
            r["_variants"] = [v for v in members.get(of.get(rid), []) if v != rid]
        out.append(r)
        if len(out) >= limit:
            break
    return out


def _print(out: list[dict]) -> None:
    from .clap import auto_tags
    tags = auto_tags()
    for r in out:
        peak = f" peak {r['peak_offset_ms']} ms" if r.get("peak_offset_ms") is not None else ""
        lufs = f" {r['loudness_lufs']} LUFS" if r.get("loudness_lufs") is not None else ""
        var = f"  +{len(r['_variants'])} variants" if r.get("_variants") else ""
        print(f"[{r.get('category')}] {r.get('name')}  ({r.get('duration_ms', 0) / 1000:.1f} s{peak}{lufs}){var}")
        if tags.get(r["id"]):
            print(f"    sounds like: {', '.join(tags[r['id']])}")
        print(f"    {r.get('file')}   id {r['id']}")
        print(f"    {r.get('library')} | {r.get('licence')}{' | RISKY: ' + r.get('risk_note', '') if r.get('risk') == 'risky' else ''}")


def search(a: argparse.Namespace) -> None:
    if not _match(a.query):
        sys.exit("Give at least one word to search for.")
    out = rank(a.query, kind=a.kind, category=a.category, all_=a.all, limit=a.limit, group=not a.no_group,
               meaning=not a.keywords_only)
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=1))
    else:
        _print(out)
        if not out:
            print("Nothing found. Try other words, or --all to include risky and credit-only sounds.")
    if _INDEX:
        _INDEX.close()


def similar(a: argparse.Namespace) -> None:
    _fresh()
    con = sqlite3.connect(DB)
    out = []
    for rid, _ in clap_index().similar(a.id)[: a.limit]:
        row = con.execute("SELECT rec FROM sounds WHERE id = ?", (rid,)).fetchone()
        if row:
            out.append(json.loads(row[0]))
    print(json.dumps(out, ensure_ascii=False, indent=1)) if a.json else _print(out)


def stats(_: argparse.Namespace) -> None:
    by_source, by_cat, kinds, secs = Counter(), Counter(), Counter(), 0.0
    for line in _records():
        r = json.loads(line)
        by_source[r["source"]] += 1
        by_cat[r.get("category", "")] += 1
        kinds[r.get("kind", "sfx")] += 1
        secs += (r.get("duration_ms") or 0) / 1000
    print(f"{sum(kinds.values())} sounds ({dict(kinds)}), {secs / 3600:.1f} hours")
    print("sources:", ", ".join(f"{k} {v}" for k, v in by_source.most_common()))
    print("categories:", ", ".join(f"{k} {v}" for k, v in by_cat.most_common()))


def _page(_: argparse.Namespace) -> None:
    from .page import write_page
    out = write_page(_records())
    print(f"wrote {out} ({out.stat().st_size / 1e6:.1f} MB): open it in Chrome or Edge")


def main() -> None:
    ap = argparse.ArgumentParser(prog="soundlib")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("search")
    s.add_argument("query")
    s.add_argument("--kind", choices=["sfx", "music"])
    s.add_argument("--category")
    s.add_argument("--limit", type=int, default=10)
    s.add_argument("--all", action="store_true", help="include risky and credit-required sounds")
    s.add_argument("--json", action="store_true")
    s.add_argument("--no-group", action="store_true", help="list numbered variants separately")
    s.add_argument("--keywords-only", action="store_true", help="skip the audio model")
    s.set_defaults(fn=search)
    s = sub.add_parser("similar", help="sounds that sound like the given sound id")
    s.add_argument("id")
    s.add_argument("--limit", type=int, default=10)
    s.add_argument("--json", action="store_true")
    s.set_defaults(fn=similar)
    sub.add_parser("embed", help="run the audio model over new sounds (GPU, local)").set_defaults(
        fn=lambda _: sys.exit(__import__("soundlib.clap", fromlist=["run_embed"]).run_embed()))
    s = sub.add_parser("serve", help="library page with meaning search on http://127.0.0.1:8765")
    s.add_argument("--port", type=int, default=8765)
    s.set_defaults(fn=lambda a: __import__("soundlib.serve", fromlist=["main"]).main(a.port))
    sub.add_parser("stats").set_defaults(fn=stats)
    sub.add_parser("build").set_defaults(fn=lambda _: print(f"indexed {build()} sounds"))
    sub.add_parser("page", help="write D:/sound-library/library.html to browse and listen").set_defaults(fn=_page)
    sub.add_parser("drive-auth", help="connect Google Drive once (browser consent)").set_defaults(
        fn=lambda _: __import__("soundlib.drive", fromlist=["auth"]).auth())
    s = sub.add_parser("drive-sync", help="upload library MP3s (or --archives) to Google Drive")
    s.add_argument("--archives", action="store_true", help="back up D:/sound-library/downloads instead")
    s.add_argument("--workers", type=int, default=3)
    s.add_argument("--limit", type=int)
    s.add_argument("--source")
    s.add_argument("--max-mbps", type=float, default=0,
                   help="upload speed limit in MB/s across all workers, to leave room on the line (0 = no limit)")
    s.set_defaults(fn=lambda a: (lambda m: m.sync_archives(a.workers, a.max_mbps) if a.archives
                                 else m.sync_library(a.workers, a.limit, a.source, a.max_mbps))(
        __import__("soundlib.drive", fromlist=["sync_library"])))
    __import__("soundlib.publish", fromlist=["add_parser"]).add_parser(sub)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
