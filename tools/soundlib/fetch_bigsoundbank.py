"""Fetch every free (CC0) sound from BigSoundBank with its metadata.

Licence: https://bigsoundbank.com/licenses.html — CC0 / public-domain equivalent, commercial use, no attribution,
redistribution allowed, "not registered in Content ID". Only sounds whose page says "Free and royalty-free" are taken.

Polite crawl: one request at a time with a delay; resumable (already-fetched ids are skipped).
"""

from __future__ import annotations

import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx
from selectolax.lexbor import LexborHTMLParser as HTMLParser

from .paths import BROWSER_UA, DOWNLOADS, RAW_INDEX, ensure_dirs

BASE = "https://bigsoundbank.com"
OUT_DIR = DOWNLOADS / "bigsoundbank"
RAW = RAW_INDEX / "bigsoundbank.jsonl"
DELAY_S = 0.8
SOUND_LINK = re.compile(r"^/?(?:https://bigsoundbank\.com/)?([a-z0-9-]+-s(\d{4,5})\.html)$")


def _client() -> httpx.Client:
    return httpx.Client(
        headers={"User-Agent": BROWSER_UA, "Accept-Language": "en"},
        timeout=60,
        follow_redirects=True,
    )


def _get(client: httpx.Client, url: str, tries: int = 5) -> httpx.Response:
    for i in range(tries):
        try:
            r = client.get(url)
            if r.status_code == 200:
                return r
            if r.status_code in (429, 500, 502, 503, 504):
                time.sleep(10 * (i + 1))
                continue
            r.raise_for_status()
        except httpx.TransportError:
            time.sleep(10 * (i + 1))
    raise RuntimeError(f"failed after {tries} tries: {url}")


def list_sound_pages(client: httpx.Client) -> list[str]:
    urls: dict[str, str] = {}
    page = 1
    last = None
    while True:
        html = _get(client, f"{BASE}/search?page={page}").text
        tree = HTMLParser(html)
        for a in tree.css("a[href]"):
            m = SOUND_LINK.match(a.attributes.get("href") or "")
            if m:
                urls[m.group(2)] = f"{BASE}/{m.group(1)}"
        if last is None:
            nums = [int(x) for x in re.findall(r"search\?page=(\d+)", html)]
            last = max(nums) if nums else 1
        print(f"list page {page}/{last}: {len(urls)} sounds", flush=True)
        if page >= last:
            break
        page += 1
        time.sleep(DELAY_S)
    return [urls[k] for k in sorted(urls)]


def parse_sound_page(html: str, url: str) -> dict | None:
    tree = HTMLParser(html)
    ld = None
    for s in tree.css('script[type="application/ld+json"]'):
        try:
            data = json.loads(s.text())
        except json.JSONDecodeError:
            continue
        if isinstance(data, dict) and data.get("@type") == "AudioObject":
            ld = data
            break
    if ld is None:
        return None
    text = re.sub(r"\s+", " ", tree.body.text(separator=" ")) if tree.body else ""
    free = "Free and royalty-free" in text and "CC0" in text
    ucs = re.search(r"UCS Category\s*:\s*(.+?)\s*\(\s*([A-Z]{3,}[a-zA-Z]*)\s*\)", text)
    h1 = tree.css_first("h1")
    name = re.sub(r"\s+", " ", h1.text(separator=" ")).strip() if h1 else ld.get("name", "")
    # Lossless first: FLAC where offered, else broadcast WAV, else AIFF (older sounds have no FLAC).
    enc = {e.get("encodingFormat"): e.get("contentUrl") for e in ld.get("encoding", []) if isinstance(e, dict)}
    flac = enc.get("audio/flac") or enc.get("audio/wav") or enc.get("audio/x-wav") or enc.get("audio/aiff")
    num = re.search(r"-s(\d+)\.html$", url)
    rating = ld.get("aggregateRating") or {}
    return {
        "source": "bigsoundbank",
        "source_id": num.group(1) if num else "",
        "name": name,
        "description": ld.get("description", ""),
        "keywords": [k.strip() for k in (ld.get("keywords") or "").split(",") if k.strip()],
        "ucs_category": ucs.group(1).strip() if ucs else "",
        "ucs_catid": ucs.group(2) if ucs else "",
        "duration_iso": ld.get("duration", ""),
        "rating": float(rating["ratingValue"]) if rating.get("ratingValue") else None,
        "rating_count": rating.get("ratingCount"),
        "source_url": url,
        "file_url": flac,
        "licence": "CC0 1.0 (BigSoundBank: Free and royalty-free)" if free else "NOT FREE",
        "licence_url": f"{BASE}/licenses.html",
        "free": free,
    }


def backfill() -> int:
    """Re-fetch free sounds whose record has no file (pages crawled before the WAV/AIFF fallback)."""
    lines = [l for l in RAW.read_text(encoding="utf-8").splitlines() if l.strip()]
    recs = [json.loads(l) for l in lines]
    todo = [r for r in recs if r.get("free") and not r.get("download_file")]
    print(f"{len(todo)} free sounds without a file", flush=True)
    with _client() as client:
        for i, r in enumerate(todo, 1):
            try:
                new = parse_sound_page(_get(client, r["source_url"]).text, r["source_url"])
                if not new or not new["file_url"]:
                    print(f"no audio link: {r['source_url']}", flush=True)
                    continue
                dest = OUT_DIR / f"{new['source_id']}{Path(new['file_url'].split('?')[0]).suffix.lower()}"
                if not dest.exists():
                    time.sleep(DELAY_S)
                    dest.write_bytes(_get(client, new["file_url"]).content)
                r.update(file_url=new["file_url"], download_file=str(dest))
            except Exception as e:
                print(f"ERROR {r['source_url']}: {e}", flush=True)
            if i % 50 == 0:
                print(f"{i}/{len(todo)}", flush=True)
                _rewrite(recs)
            time.sleep(DELAY_S)
    _rewrite(recs)
    return 0


def _rewrite(recs: list[dict]) -> None:
    tmp = RAW.with_suffix(".jsonl.tmp")
    tmp.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in recs), encoding="utf-8")
    tmp.replace(RAW)


def main() -> int:
    if "--backfill" in sys.argv:
        return backfill()
    ensure_dirs()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    done: set[str] = set()
    if RAW.exists():
        for line in RAW.read_text(encoding="utf-8").splitlines():
            if line.strip():
                done.add(json.loads(line)["source_url"])
    with _client() as client, RAW.open("a", encoding="utf-8") as out:
        pages = list_sound_pages(client)
        todo = [u for u in pages if u not in done]
        print(f"{len(pages)} sound pages, {len(todo)} to fetch", flush=True)
        for i, url in enumerate(todo, 1):
            try:
                rec = parse_sound_page(_get(client, url).text, url)
            except Exception as e:  # keep crawling; the failure is logged and retried on the next run
                print(f"ERROR page {url}: {e}", flush=True)
                continue
            if rec is None:
                print(f"skip (no metadata) {url}", flush=True)
                continue
            if rec["free"] and rec["file_url"]:
                dest = OUT_DIR / f"{rec['source_id']}{Path(rec['file_url'].split('?')[0]).suffix.lower() or '.flac'}"
                if not dest.exists():
                    time.sleep(DELAY_S)
                    try:
                        data = _get(client, rec["file_url"]).content
                    except Exception as e:
                        print(f"ERROR file {rec['file_url']}: {e}", flush=True)
                        continue
                    dest.write_bytes(data)
                rec["download_file"] = str(dest)
            rec["download_date"] = datetime.now(timezone.utc).strftime("%Y-%m-%d")
            out.write(json.dumps(rec, ensure_ascii=False) + "\n")
            out.flush()
            if i % 50 == 0:
                print(f"{i}/{len(todo)}", flush=True)
            time.sleep(DELAY_S)
    return 0


if __name__ == "__main__":
    sys.exit(main())
