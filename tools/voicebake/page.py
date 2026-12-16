"""Measure every take in <out>/takes.jsonl and write a blind listening page, <out>/index.html.

Run with librosa available:  uv run --with librosa python -m voicebake.page --out D:/voice-bakeoff/run1

For each take:
- A loudness-matched copy (-16 LUFS, mp3) goes to <out>/listen/, so the louder engine doesn't win by volume alone.
- Metrics from the original file: duration, speaking rate, pause share, integrated loudness, and pitch median, range
  and movement. Pitch movement is the semitone std of the voiced f0 track; flat, robotic reads score low.
- If <out>/stt.jsonl exists (from voicebake.stt), the transcript and character error rate against the script are
  added.
"""

from __future__ import annotations

import argparse
import html
import json
import random
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

REEL_CHARS = 900  # a 60 s Egyptian reel is about 900 characters


def letters(text: str) -> int:
    return sum(ch.isalpha() for ch in text)


def loudness_copy(src: Path, dst: Path) -> None:
    if dst.exists():
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                    "-ar", "44100", "-ac", "1", "-b:a", "160k", str(dst)], check=True)


def measure(path: Path, text: str) -> dict:
    import librosa
    import pyloudnorm as pyln

    y, sr = librosa.load(str(path), sr=24000, mono=True)
    dur = len(y) / sr
    lufs = float(pyln.Meter(sr).integrated_loudness(y))
    intervals = librosa.effects.split(y, top_db=35, frame_length=1024, hop_length=256)
    speech = float(sum(e - s for s, e in intervals)) / sr
    f0, voiced, _ = librosa.pyin(y, fmin=60, fmax=450, sr=sr, frame_length=1024, hop_length=256)
    f0 = f0[voiced & ~np.isnan(f0)]
    if len(f0) > 10:
        st = 12 * np.log2(f0 / np.median(f0))
        pitch = {"f0_median_hz": round(float(np.median(f0)), 1),
                 "pitch_range_st": round(float(np.percentile(st, 95) - np.percentile(st, 5)), 1),
                 "pitch_movement_st": round(float(np.std(st)), 2)}
    else:
        pitch = {"f0_median_hz": None, "pitch_range_st": None, "pitch_movement_st": None}
    rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=512)[0]
    rms_db = 20 * np.log10(rms[rms > 1e-4] + 1e-9)
    n = letters(text)
    return {"duration_s": round(dur, 2), "letters_per_s": round(n / speech, 2) if speech else None,
            "pause_share": round(1 - speech / dur, 3) if dur else None, "lufs": round(lufs, 1),
            "dynamics_db": round(float(np.percentile(rms_db, 90) - np.percentile(rms_db, 10)), 1) if len(rms_db) else None,
            **pitch}


def cer(ref: str, hyp: str) -> float:
    def norm(s: str) -> str:
        s = re.sub(r"[إأآ]", "ا", s.replace("ة", "ه").replace("ى", "ي")).lower()
        return "".join(ch for ch in s if ch.isalnum() or ch == " ")
    a, b = norm(ref).replace(" ", ""), norm(hyp).replace(" ", "")
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return round(prev[-1] / max(len(a), 1), 3)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser()
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--seed", type=int, default=7)
    p.add_argument("--engine", help="only takes from this engine, e.g. rawi-local")
    p.add_argument("--html", default="index.html", help="output page name")
    a = p.parse_args()
    out = a.out
    script = (out / "script.txt").read_text(encoding="utf-8")
    takes = [json.loads(l) for l in (out / "takes.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
    takes = list({t["id"]: t for t in takes}.values())
    if a.engine:
        takes = [t for t in takes if t["engine"] == a.engine]
    stt = {}
    if (out / "stt.jsonl").exists():
        for l in (out / "stt.jsonl").read_text(encoding="utf-8").splitlines():
            if l.strip():
                r = json.loads(l)
                stt[r["id"]] = r["text"]
    cache_path = out / "metrics.json"
    cache = json.loads(cache_path.read_text(encoding="utf-8")) if cache_path.exists() else {}
    for t in takes:
        src = out / t["file"]
        listen = out / "listen" / (t["id"] + ".mp3")
        loudness_copy(src, listen)
        t["listen"] = f"listen/{listen.name}"
        if t["id"] not in cache:
            cache[t["id"]] = measure(src, script)
            print(f"measured {t['id']}: {cache[t['id']]}", flush=True)
        t["metrics"] = cache[t["id"]]
        t["usd_per_reel"] = round(t["usd_per_1m_chars"] * REEL_CHARS / 1e6, 4) if t.get("usd_per_1m_chars") is not None else None
        if t["id"] in stt:
            t["transcript"] = stt[t["id"]]
            t["cer"] = cer(script, stt[t["id"]])
    cache_path.write_text(json.dumps(cache, indent=1), encoding="utf-8")
    rnd = random.Random(a.seed)
    rnd.shuffle(takes)
    # Letters stay fixed once given (codes.json), so adding takes later never renames the ones already rated.
    codes_path = out / "codes.json"
    codes = json.loads(codes_path.read_text(encoding="utf-8")) if codes_path.exists() else {}
    letter = lambda i: f"{chr(65 + i % 26)}{'' if i < 26 else i // 26}"  # noqa: E731
    used, i = set(codes.values()), 0
    for t in takes:
        if t["id"] not in codes:
            while letter(i) in used:
                i += 1
            codes[t["id"]] = letter(i)
            used.add(letter(i))
        t["code"] = codes[t["id"]]
    takes.sort(key=lambda t: (len(t["code"]), t["code"]))
    codes_path.write_text(json.dumps(codes, indent=1), encoding="utf-8")
    if not a.engine:
        (out / "results.json").write_text(json.dumps(takes, ensure_ascii=False, indent=1), encoding="utf-8")
    page = TEMPLATE.replace("__DATA__", json.dumps(takes, ensure_ascii=False)).replace("__SCRIPT__", html.escape(script))
    (out / a.html).write_text(page, encoding="utf-8")
    print(f"wrote {out / a.html} with {len(takes)} takes")
    return 0


TEMPLATE = r"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Egyptian voice bake-off</title>
<style>
:root{--bg:#f6f5f1;--card:#fff;--ink:#1d1d1f;--mute:#6b6b70;--line:#e3e1da;--acc:#1f6feb;--good:#1a7f37}
*{box-sizing:border-box}body{margin:0;font:15px/1.45 system-ui,Segoe UI,sans-serif;background:var(--bg);color:var(--ink)}
header{padding:20px 28px 8px}h1{margin:0 0 4px;font-size:22px}p.sub{margin:0;color:var(--mute)}
.bar{display:flex;gap:10px;flex-wrap:wrap;padding:10px 28px;align-items:center;position:sticky;top:0;background:var(--bg);border-bottom:1px solid var(--line);z-index:2}
button{font:inherit;border:1px solid var(--line);background:var(--card);border-radius:8px;padding:6px 12px;cursor:pointer}
button.primary{background:var(--acc);color:#fff;border-color:var(--acc)}
details.script{margin:10px 28px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 14px}
details.script pre{direction:rtl;text-align:right;white-space:pre-wrap;font:17px/1.8 "Segoe UI",Tahoma,sans-serif;margin:8px 0 0}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:14px;padding:14px 28px 40px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:8px}
.card.playing{outline:2px solid var(--acc)}
.top{display:flex;align-items:center;gap:10px}.code{font-weight:700;font-size:20px;width:44px;height:44px;border-radius:10px;background:#efeee9;display:grid;place-items:center}
.label{font-weight:600}.engine{color:var(--mute);font-size:13px}
audio{width:100%}
.stars{display:flex;gap:4px}.stars button{padding:2px 8px;font-size:16px}.stars button.on{background:#ffd34d;border-color:#e6b800}
label.chk{display:flex;gap:6px;align-items:center;font-size:14px;color:var(--mute)}
textarea{font:inherit;border:1px solid var(--line);border-radius:8px;padding:6px;min-height:34px;resize:vertical}
table.m{width:100%;border-collapse:collapse;font-size:13px}table.m td{padding:2px 0;border-bottom:1px dashed var(--line)}table.m td:last-child{text-align:right;font-variant-numeric:tabular-nums}
.hidden{display:none}.tr{direction:rtl;text-align:right;font-size:14px;color:var(--mute);background:#faf9f6;border-radius:8px;padding:6px}
.rank{font-size:13px;color:var(--good);font-weight:600}
</style></head><body>
<header><h1>Egyptian voice bake-off</h1>
<p class="sub">Same script, every engine. Playback is loudness-matched to -16 LUFS. Labels are hidden until you press Reveal. Ratings save in this browser.</p></header>
<div class="bar">
<button class="primary" id="reveal">Reveal engines</button>
<button id="sort">Sort by my rating</button>
<button id="export">Export ratings (JSON)</button>
<button id="clear">Clear ratings</button>
<span class="sub" id="count"></span>
</div>
<details class="script"><summary>Script read by every engine</summary><pre>__SCRIPT__</pre></details>
<main id="grid"></main>
<script>
const DATA = __DATA__;
const KEY = "voicebake-ratings-" + location.pathname;
let ratings = JSON.parse(localStorage.getItem(KEY) || "{}");
let revealed = false;
const save = () => { localStorage.setItem(KEY, JSON.stringify(ratings)); count(); };
const count = () => { document.getElementById("count").textContent = Object.values(ratings).filter(r => r.stars).length + " / " + DATA.length + " rated"; };
const fmt = (v, s = "") => v === null || v === undefined ? "–" : v + s;
function card(t) {
  const r = ratings[t.id] || (ratings[t.id] = {});
  const el = document.createElement("div"); el.className = "card"; el.dataset.id = t.id;
  const m = t.metrics || {};
  el.innerHTML = `
  <div class="top"><div class="code">${t.code}</div><div><div class="label secret">${t.label}</div><div class="engine secret">${t.engine} · ${t.model}</div></div></div>
  <audio controls preload="none" src="${t.listen}"></audio>
  <div class="stars">${[1,2,3,4,5].map(n => `<button data-n="${n}" class="${r.stars >= n ? "on" : ""}">★</button>`).join("")}</div>
  <label class="chk"><input type="checkbox" class="eg" ${r.egyptian ? "checked" : ""}> Sounds Egyptian, numbers included</label>
  <label class="chk"><input type="checkbox" class="energy" ${r.energy ? "checked" : ""}> Energy right for reels</label>
  <textarea placeholder="Notes">${r.notes || ""}</textarea>
  <table class="m secret">
   <tr><td>Cost per 60 s reel</td><td>${t.usd_per_reel === null ? "local (GPU)" : "$" + t.usd_per_reel}</td></tr>
   <tr><td>Duration</td><td>${fmt(m.duration_s, " s")}</td></tr>
   <tr><td>Speaking rate</td><td>${fmt(m.letters_per_s, " letters/s")}</td></tr>
   <tr><td>Pause share</td><td>${m.pause_share === undefined ? "–" : Math.round(m.pause_share * 100) + "%"}</td></tr>
   <tr><td>Pitch median</td><td>${fmt(m.f0_median_hz, " Hz")}</td></tr>
   <tr><td>Pitch range (5–95%)</td><td>${fmt(m.pitch_range_st, " st")}</td></tr>
   <tr><td>Pitch movement</td><td>${fmt(m.pitch_movement_st, " st")}</td></tr>
   <tr><td>Dynamics (10–90%)</td><td>${fmt(m.dynamics_db, " dB")}</td></tr>
   <tr><td>Original loudness</td><td>${fmt(m.lufs, " LUFS")}</td></tr>
   ${t.cer !== undefined ? `<tr><td>Transcript error (CER)</td><td>${Math.round(t.cer * 100)}%</td></tr>` : ""}
  </table>
  ${t.transcript ? `<div class="tr secret">${t.transcript}</div>` : ""}`;
  el.querySelectorAll(".stars button").forEach(b => b.onclick = () => {
    r.stars = +b.dataset.n; el.querySelectorAll(".stars button").forEach(x => x.classList.toggle("on", +x.dataset.n <= r.stars)); save(); });
  el.querySelector(".eg").onchange = e => { r.egyptian = e.target.checked; save(); };
  el.querySelector(".energy").onchange = e => { r.energy = e.target.checked; save(); };
  el.querySelector("textarea").oninput = e => { r.notes = e.target.value; save(); };
  const au = el.querySelector("audio");
  au.onplay = () => { document.querySelectorAll("audio").forEach(a => { if (a !== au) a.pause(); }); document.querySelectorAll(".card").forEach(c => c.classList.remove("playing")); el.classList.add("playing"); };
  return el;
}
function render(list) {
  const g = document.getElementById("grid"); g.innerHTML = "";
  list.forEach(t => g.appendChild(card(t)));
  document.querySelectorAll(".secret").forEach(s => s.classList.toggle("hidden", !revealed));
  count();
}
document.getElementById("reveal").onclick = e => { revealed = !revealed; e.target.textContent = revealed ? "Hide engines" : "Reveal engines"; document.querySelectorAll(".secret").forEach(s => s.classList.toggle("hidden", !revealed)); };
document.getElementById("sort").onclick = () => render([...DATA].sort((a, b) => ((ratings[b.id] || {}).stars || 0) - ((ratings[a.id] || {}).stars || 0)));
document.getElementById("export").onclick = () => {
  const rows = DATA.map(t => ({ code: t.code, id: t.id, label: t.label, ...ratings[t.id] }));
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(rows, null, 1)], { type: "application/json" }));
  a.download = "voice-ratings.json"; a.click(); };
document.getElementById("clear").onclick = () => { if (confirm("Clear all ratings?")) { ratings = {}; save(); render(DATA); } };
render(DATA);
</script></body></html>"""


if __name__ == "__main__":
    raise SystemExit(main())
