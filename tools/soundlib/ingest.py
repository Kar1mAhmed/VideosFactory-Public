"""Turn downloaded sources into library records: D:/sound-library/index/sounds.jsonl + files/<source>/<id>.mp3.

    uv run python -m soundlib.ingest kenney bigsoundbank sonniss [--workers 8]

Resumable: a record's `orig` key is skipped on the next run. Zips still being downloaded (a `.aria2` control file
next to them) are skipped until complete.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
import zipfile
from concurrent.futures import FIRST_COMPLETED, ProcessPoolExecutor, wait
from datetime import datetime, timezone
from pathlib import Path

from .analyze import Skip, normalise_and_measure
from .classify import brand_risk, classify, tags_from
from .paths import DOWNLOADS, EXTRACT, FILES, INDEX, LOGS, RAW_INDEX, ensure_dirs

AUDIO_EXT = {".wav", ".aif", ".aiff", ".flac", ".ogg", ".mp3", ".m4a", ".wave"}
SOUNDS = INDEX / "sounds.jsonl"

LICENCES = {
    "kenney": {
        "licence": "CC0 1.0 (public domain)", "licence_url": "https://kenney.nl/support",
        "credit_required": False, "redistributable": True, "ai_training_ok": True, "licence_version": "CC0 1.0",
    },
    "bigsoundbank": {
        "licence": "CC0 1.0 (BigSoundBank: Free and royalty-free)", "licence_url": "https://bigsoundbank.com/licenses.html",
        "credit_required": False, "redistributable": True, "ai_training_ok": True, "licence_version": "CC0 1.0",
    },
    "pixabay": {
        "licence": "Pixabay Content License: free commercial use, no attribution; not as standalone music; track "
                   "checked as not Content ID registered on download",
        "licence_url": "https://pixabay.com/service/license-summary/",
        "credit_required": False, "redistributable": False, "ai_training_ok": False, "licence_version": "Pixabay Content License",
    },
    "musopen": {
        "licence": "Public domain / CC0 (Musopen recordings of public-domain works)",
        "licence_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "credit_required": False, "redistributable": True, "ai_training_ok": True, "licence_version": "CC0 1.0 / PD mark",
    },
    "sonniss": {
        "licence": "Sonniss GDC Game Audio Bundle licence: royalty-free, no attribution; no redistribution as sound "
                   "effects; no AI training",
        "licence_url": "https://sonniss.com/gdc-bundle-license/",
        "credit_required": False, "redistributable": False, "ai_training_ok": False,
    },
}


def _sid(*parts: str) -> str:
    return hashlib.sha1("\x1f".join(parts).encode("utf-8")).hexdigest()[:12]


def _clean_name(stem: str) -> tuple[str, str]:
    """(display name, UCS CatID or '') from a file stem."""
    catid = ""
    parts = stem.split("_")
    if len(parts) >= 2 and re.fullmatch(r"[A-Z]{3,}[A-Za-z]*", parts[0]):
        catid, stem = parts[0], parts[1]
    name = re.sub(r"[_]+", " ", stem)
    name = re.sub(r"\s+", " ", name).strip(" -")
    return name, catid


def _file_date(p: Path) -> str:
    marker = p.parent / "DOWNLOADED_AT"
    if marker.exists():
        return marker.read_text().strip()[:10]
    return datetime.fromtimestamp(p.stat().st_mtime, timezone.utc).strftime("%Y-%m-%d")


def _sonniss_licence_version(date: str) -> str:
    return "2.0" if date >= "2026-08-27" else f"version in force on {date}"


# ------------------------------------------------------------------ jobs

def jobs_from_zips(source: str, zips: list[Path]):
    for z in zips:
        if z.with_name(z.name + ".aria2").exists():
            print(f"skip (downloading) {z.name}", flush=True)
            continue
        try:
            zf = zipfile.ZipFile(z)
        except zipfile.BadZipFile:
            print(f"skip (not a complete zip) {z}", flush=True)
            continue
        date = _file_date(z)
        with zf:
            for m in zf.infolist():
                p = Path(m.filename)
                if m.is_dir() or p.suffix.lower() not in AUDIO_EXT or p.name.startswith("._") or "__MACOSX" in p.parts:
                    continue
                folder = p.parts[0] if len(p.parts) > 1 else z.stem
                yield {
                    "source": source, "orig": f"{source}:{z.parent.name}/{z.name}:{m.filename}",
                    "zip": str(z), "member": m.filename, "stem": p.stem, "folder": folder,
                    "subfolders": list(p.parts[1:-1]), "bundle": f"{z.parent.name}" if source == "sonniss" else z.stem,
                    "download_date": date,
                }


def jobs_bigsoundbank():
    raw = RAW_INDEX / "bigsoundbank.jsonl"
    if not raw.exists():
        return
    for line in raw.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        r = json.loads(line)
        if not r.get("free") or not r.get("download_file") or not Path(r["download_file"]).exists():
            continue
        yield {"source": "bigsoundbank", "orig": f"bigsoundbank:{r['source_id']}", "path": r["download_file"], "meta": r,
               "download_date": r.get("download_date", "")}


def jobs_sonniss_loose():
    """Sonniss bundles downloaded as loose files (archive.org copies of 2023, 2024, 2026)."""
    base = DOWNLOADS / "sonniss-ia"
    if not base.exists():
        return
    date = (base / "DOWNLOADED_AT").read_text().strip()[:10] if (base / "DOWNLOADED_AT").exists() else ""
    for f in sorted(base.rglob("*")):
        if f.suffix.lower() not in AUDIO_EXT or f.name.endswith(".aria2") or f.with_name(f.name + ".aria2").exists():
            continue
        rel = f.relative_to(base)
        parts = [x for x in rel.parts[1:] if not x.lower().startswith("sonniss.com")]
        year = rel.parts[0].split("-")[0]
        yield {"source": "sonniss", "orig": f"sonniss:{rel.as_posix()}", "path": str(f), "stem": f.stem,
               "folder": parts[0] if len(parts) > 1 else f"GDC {year}", "subfolders": parts[1:-1], "bundle": year,
               "download_date": date}


def jobs_pixabay():
    man = DOWNLOADS / "pixabay-music" / "manifest.jsonl"
    if not man.exists():
        return
    for line in man.read_text(encoding="utf-8").splitlines():
        if line.strip():
            m = json.loads(line)
            if Path(m["file"]).exists():
                yield {"source": "pixabay", "orig": f"pixabay:{m['page']}", "path": m["file"], "music": m,
                       "download_date": m.get("download_date", "")}


MUSOPEN_MOOD = {"chopin": "Calm", "nocturne": "Calm", "funeral": "Sad", "march": "Epic", "allegro": "Upbeat",
                "presto": "Upbeat", "scherzo": "Playful", "waltz": "Playful", "mazurka": "Playful", "etude": "Tense",
                "adagio": "Sad", "largo": "Sad", "andante": "Calm", "polonaise": "Epic", "symphony": "Epic"}


def jobs_musopen():
    base = DOWNLOADS / "musopen"
    for f in sorted(base.rglob("*.flac")) if base.exists() else []:
        if f.with_name(f.name + ".aria2").exists():
            continue
        rel = f.relative_to(base)
        yield {"source": "musopen", "orig": f"musopen:{rel.as_posix()}", "path": str(f),
               "music": {"title": f.stem, "work": rel.parts[1] if len(rel.parts) > 2 else "", "item": rel.parts[0],
                         "page": f"https://archive.org/details/{rel.parts[0]}"},
               "download_date": _file_date(f)}


def _music_record(job: dict) -> dict:
    m = job["music"]
    if job["source"] == "pixabay":
        mood = m["mood"].replace("-", " ").title()
        title = re.sub(r"\s*[|\-–]\s*Royalty-free.*$", "", m.get("title", "").replace("�", "-")).strip()
        return {"name": title, "description": f"{title}: {mood.lower()} background music from Pixabay", "category": mood,
                "library": "Pixabay Music", "source_url": m["page"], "content_id": m.get("content_id", ""),
                "tags": tags_from(title, mood), "use_for": f"Background bed for {mood.lower()} videos; duck under the voice."}
    text = f"{m.get('work', '')} {m['title']}".lower()
    mood = next((v for k, v in MUSOPEN_MOOD.items() if k in text), "Classical")
    composer = "Chopin" if "chopin" in m["item"] else "Musopen orchestra"
    title = f"{m.get('work') + ' - ' if m.get('work') else ''}{m['title']}"
    return {"name": title, "description": f"{composer}: {title} (public-domain classical recording)", "category": mood,
            "library": "Musopen (public domain)", "source_url": m["page"],
            "content_id": "public domain; false claims possible", "tags": tags_from(title, composer, "classical", mood),
            "use_for": f"Classical {mood.lower()} bed; history, vintage or elegant moments."}


# ------------------------------------------------------------------ worker

def run_job(job: dict) -> dict:
    src = job["source"]
    sid = f"{src[:3]}-{_sid(job['orig'])}"
    out = FILES / src / f"{sid}.mp3"
    tmpdir = None
    try:
        if "zip" in job:
            tmpdir = Path(tempfile.mkdtemp(dir=EXTRACT))
            # Stream to a safe name: some members carry characters Windows forbids in paths (":", "?", trailing dots).
            path = tmpdir / f"member{Path(job['member']).suffix.lower()}"
            with zipfile.ZipFile(job["zip"]) as zf, zf.open(job["member"]) as src_f, path.open("wb") as dst:
                shutil.copyfileobj(src_f, dst, 1 << 20)
        else:
            path = Path(job["path"])
        m = normalise_and_measure(path, out)
    except Skip as e:
        return {"skip": str(e), "orig": job["orig"]}
    except Exception as e:  # report and continue; the orig is retried on the next run
        return {"error": f"{type(e).__name__}: {e}", "orig": job["orig"]}
    finally:
        if tmpdir:
            shutil.rmtree(tmpdir, ignore_errors=True)

    rec: dict = {"id": sid, "source": src, "orig": job["orig"], "kind": "sfx", "file": str(out)}
    lic = dict(LICENCES[src])
    if "music" in job:
        mr = _music_record(job)
        rec.update(kind="music", **mr, risk="safe", risk_note="", download_date=job["download_date"], **lic,
                   is_loop=False,
                   **{k: v for k, v in m.items() if k != "embedded"})
        return rec
    if src == "bigsoundbank":
        meta = job["meta"]
        name, catid = meta["name"], meta.get("ucs_catid", "")
        desc = meta.get("description", "")
        cat, use = classify(name, desc, meta.get("ucs_category", ""), " ".join(meta.get("keywords", [])))
        tags = tags_from(" ".join(meta.get("keywords", [])), name, desc)
        rec.update(name=name, description=desc or name, library="BigSoundBank (Joseph Sardin)",
                   ucs_catid=catid, ucs_category=meta.get("ucs_category", ""), source_url=meta["source_url"],
                   rating=meta.get("rating"))
    else:
        name, catid = _clean_name(job["stem"])
        folder = job["folder"]
        emb = m.get("embedded", {})
        desc_bits = [emb.get("description", ""), emb.get("comment", ""), emb.get("title", "")]
        desc = next((d for d in desc_bits if d and len(d) > 8 and not d.lower().startswith(("http", "www", "copyright"))), "")
        sub = " / ".join(job["subfolders"])
        vendor, _, libname = folder.partition(" - ")
        if src == "kenney":
            vendor, libname = "Kenney", job.get("bundle", "").replace("-", " ").title()
            folder = f"Kenney {libname}"
        cat, use = classify(name, desc, sub, libname or folder)
        tags = tags_from(name, desc, sub, libname or folder)
        rec.update(name=name, description=desc or f"{name} ({libname or folder})", library=folder,
                   vendor=vendor if libname else "", ucs_catid=catid, bundle=job.get("bundle", ""),
                   source_url={"kenney": f"https://kenney.nl/assets/{job.get('bundle', '')}",
                               "sonniss": "https://sonniss.com/gameaudiogdc/"}[src])
    if src == "sonniss":
        lic["licence_version"] = _sonniss_licence_version(job["download_date"])
    d = m["duration_ms"]
    loop_hint = bool(re.search(r"\bloop", f"{name} {rec.get('library', '')}", re.I))
    if cat == "Ambience" and d < 4000:
        cat, use = classify(name.replace("ambience", ""), "")  # tiny 'ambience' files are usually one-shots
    risky = brand_risk(name, rec.get("description", ""))
    rec.update(
        category=cat, use_for=use, tags=tags,
        is_loop=loop_hint or (cat == "Ambience" and d >= 20000),
        risk="risky" if risky else "safe", risk_note="brand or product sound" if risky else "",
        content_id="not registered (source statement)" if src == "bigsoundbank" else "unknown",
        download_date=job["download_date"], **lic,
        **{k: v for k, v in m.items() if k != "embedded"},
    )
    return rec


# ------------------------------------------------------------------ driver

def _done() -> set[str]:
    done: set[str] = set()
    for f in (SOUNDS, INDEX / "skipped.jsonl"):
        if f.exists():
            with f.open(encoding="utf-8") as fh:
                for line in fh:
                    if line.strip():
                        done.add(json.loads(line)["orig"])
    return done


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("sources", nargs="+", choices=["kenney", "bigsoundbank", "sonniss", "pixabay", "musopen"])
    ap.add_argument("--workers", type=int, default=max(2, (os.cpu_count() or 4) - 2))
    ap.add_argument("--limit", type=int, default=0, help="stop after N new records (testing)")
    a = ap.parse_args()
    ensure_dirs()
    done = _done()
    gens = []
    for s in a.sources:
        if s == "kenney":
            gens.append(jobs_from_zips("kenney", sorted((DOWNLOADS / "kenney").glob("*.zip"))))
        elif s == "sonniss":
            gens.append(jobs_from_zips("sonniss", sorted((DOWNLOADS / "sonniss").glob("*/*.zip"))))
            gens.append(jobs_sonniss_loose())
        elif s == "pixabay":
            gens.append(jobs_pixabay())
        elif s == "musopen":
            gens.append(jobs_musopen())
        else:
            gens.append(jobs_bigsoundbank())
    todo = (j for g in gens for j in g if j["orig"] not in done)
    n_ok = n_skip = n_err = 0
    with SOUNDS.open("a", encoding="utf-8") as out, (INDEX / "skipped.jsonl").open("a", encoding="utf-8") as sk, \
            (LOGS / "ingest-errors.log").open("a", encoding="utf-8") as errlog, ProcessPoolExecutor(a.workers) as pool:
        pending = set()
        exhausted = False
        while True:
            while not exhausted and len(pending) < a.workers * 3:
                j = next(todo, None)
                if j is None:
                    exhausted = True
                    break
                pending.add(pool.submit(run_job, j))
            if not pending:
                break
            finished, pending = wait(pending, return_when=FIRST_COMPLETED)
            for f in finished:
                r = f.result()
                if "error" in r:
                    n_err += 1
                    errlog.write(json.dumps(r, ensure_ascii=False) + "\n")
                elif "skip" in r:
                    n_skip += 1
                    sk.write(json.dumps(r, ensure_ascii=False) + "\n")
                else:
                    n_ok += 1
                    out.write(json.dumps(r, ensure_ascii=False) + "\n")
                if (n_ok + n_skip + n_err) % 200 == 0:
                    out.flush()
                    sk.flush()
                    print(f"ok {n_ok}  skipped {n_skip}  errors {n_err}", flush=True)
            if a.limit and n_ok >= a.limit:
                exhausted = True
    print(f"done: ok {n_ok}  skipped {n_skip}  errors {n_err}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
