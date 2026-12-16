"""Write D:/sound-library/music-review.html: every downloaded music track (Pixabay picks, finished Musopen files)
with a player, mood filter, and keep/skip marks saved in the browser. For reviewing music before ingest.

    uv run python -m soundlib.music_review
"""

from __future__ import annotations

import html
import json
import sys
from pathlib import Path
from urllib.parse import quote

ROOT = Path("D:/sound-library")


def rel(p: Path) -> str:
    return quote(p.relative_to(ROOT).as_posix())


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    tracks = []
    man = ROOT / "downloads/pixabay-music/manifest.jsonl"
    for line in man.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        r = json.loads(line)
        f = Path(r["file"])
        if f.exists():
            tracks.append({"src": rel(f), "title": r.get("title") or f.stem, "mood": r.get("mood", "?"),
                           "source": "Pixabay", "secs": r.get("secs"), "page": r.get("page"),
                           "note": r.get("content_id", "")})
    for f in sorted((ROOT / "downloads/musopen").rglob("*.flac")):
        if Path(str(f) + ".aria2").exists():
            continue  # still downloading
        tracks.append({"src": rel(f), "title": f.stem, "mood": "classical", "source": "Musopen (CC0/PD)",
                       "secs": None, "page": None, "note": f.parent.name})
    moods = sorted({t["mood"] for t in tracks})
    page = TEMPLATE.replace("__DATA__", json.dumps(tracks, ensure_ascii=False)).replace(
        "__MOODS__", "".join(f'<option>{html.escape(m)}</option>' for m in moods))
    out = ROOT / "music-review.html"
    out.write_text(page, encoding="utf-8")
    print(f"wrote {out} with {len(tracks)} tracks in {len(moods)} moods")
    return 0


TEMPLATE = r"""<!DOCTYPE html><html><head><meta charset="utf-8"><title>Music review</title>
<style>
body{margin:0;font:14px/1.4 system-ui,Segoe UI,sans-serif;background:#f6f5f1;color:#1d1d1f}
.bar{position:sticky;top:0;background:#f6f5f1;padding:12px 20px;border-bottom:1px solid #e3e1da;display:flex;gap:10px;align-items:center;flex-wrap:wrap;z-index:2}
h1{font-size:18px;margin:0 12px 0 0}select,input,button{font:inherit;padding:5px 8px;border:1px solid #d9d7cf;border-radius:7px;background:#fff}
.row{display:grid;grid-template-columns:110px 1fr 300px 150px;gap:12px;align-items:center;padding:8px 20px;border-bottom:1px solid #ecebe5}
.row.playing{background:#eaf2ff}.mood{font-size:12px;background:#efeee9;border-radius:6px;padding:2px 8px;text-align:center}
.t{font-weight:600}.s{color:#6b6b70;font-size:12px}audio{width:300px;height:32px}
.marks button{padding:3px 8px}.marks button.on.k{background:#d7f5dd;border-color:#1a7f37}.marks button.on.x{background:#fde2e1;border-color:#c62828}
</style></head><body>
<div class="bar"><h1>Music review</h1>
<select id="mood"><option value="">All moods</option>__MOODS__</select>
<select id="mark"><option value="">All</option><option value="keep">Kept</option><option value="skip">Skipped</option><option value="none">Unmarked</option></select>
<input id="q" placeholder="Search title"><button id="export">Export marks</button><span class="s" id="n"></span>
<span class="s">Keys: ↓/↑ next/prev · space play/pause · k keep · x skip</span></div>
<div id="list"></div>
<script>
const T=__DATA__;const K="music-review-marks";let marks=JSON.parse(localStorage.getItem(K)||"{}");let cur=-1,shown=[];
const fmt=s=>s?Math.floor(s/60)+":"+String(s%60).padStart(2,"0"):"";
function render(){const m=mood.value,mk=mark.value,q=document.getElementById("q").value.toLowerCase();
shown=T.filter(t=>(!m||t.mood===m)&&(!q||t.title.toLowerCase().includes(q))&&(!mk||(mk==="none"?!marks[t.src]:marks[t.src]===mk)));
list.innerHTML=shown.map((t,i)=>`<div class="row" id="r${i}"><div class="mood">${t.mood}</div><div><div class="t">${t.title}</div><div class="s">${t.source} ${fmt(t.secs)} ${t.page?`· <a href="${t.page}" target="_blank">page</a>`:""} · ${t.note}</div></div><audio controls preload="none" src="${t.src}"></audio><div class="marks"><button class="k ${marks[t.src]==="keep"?"on":""}" data-i="${i}" data-v="keep">Keep</button> <button class="x ${marks[t.src]==="skip"?"on":""}" data-i="${i}" data-v="skip">Skip</button></div></div>`).join("");
n.textContent=shown.length+" tracks · "+Object.values(marks).filter(v=>v==="keep").length+" kept";
list.querySelectorAll("audio").forEach((a,i)=>a.onplay=()=>{list.querySelectorAll("audio").forEach(b=>{if(b!==a)b.pause()});setCur(i)});
list.querySelectorAll(".marks button").forEach(b=>b.onclick=()=>setMark(+b.dataset.i,b.dataset.v));}
function setCur(i){document.querySelectorAll(".row").forEach(r=>r.classList.remove("playing"));cur=i;const r=document.getElementById("r"+i);if(r){r.classList.add("playing");r.scrollIntoView({block:"nearest"})}}
function setMark(i,v){const s=shown[i].src;marks[s]=marks[s]===v?undefined:v;if(!marks[s])delete marks[s];localStorage.setItem(K,JSON.stringify(marks));const c=cur;render();if(c>=0)setCur(c)}
function play(i){if(i<0||i>=shown.length)return;list.querySelectorAll("audio").forEach(a=>a.pause());const a=document.querySelector("#r"+i+" audio");setCur(i);a.play()}
document.onkeydown=e=>{if(e.target.tagName==="INPUT")return;if(e.key==="ArrowDown"){e.preventDefault();play(cur+1)}else if(e.key==="ArrowUp"){e.preventDefault();play(cur-1)}else if(e.key===" "){e.preventDefault();const a=document.querySelector("#r"+cur+" audio");if(a)a.paused?a.play():a.pause()}else if(e.key==="k"&&cur>=0)setMark(cur,"keep");else if(e.key==="x"&&cur>=0)setMark(cur,"skip")};
mood.onchange=render;mark.onchange=render;document.getElementById("q").oninput=render;
document.getElementById("export").onclick=()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(marks,null,1)],{type:"application/json"}));a.download="music-marks.json";a.click()};
render();
</script></body></html>"""


if __name__ == "__main__":
    raise SystemExit(main())
