"""Write D:/sound-library/library.html: an offline browser for the whole library.

    uv run soundlib page

Best opened through `uv run soundlib serve` (http://127.0.0.1:8765): search then also understands
what sounds sound like (CLAP), and every row gets a "similar" button. Double-clicking the file still
works, with keyword search only. Numbered variants of one sound are folded into one row.
Audio is loaded from files/ next to the page. Re-run after every ingest.
"""
from __future__ import annotations

import json
import os
from pathlib import Path

from .paths import ROOT

KEEP = ("id", "source", "kind", "name", "category", "use_for", "library", "duration_ms", "loudness_lufs",
        "peak_offset_ms", "risk", "licence", "credit_required", "tags", "aliases")

HTML = r"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Sound library</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root{--bg:#0f1115;--panel:#171a21;--line:#262a33;--text:#e7e9ee;--muted:#9aa0ab;--accent:#6aa7ff}
@media (prefers-color-scheme: light){:root{--bg:#f6f7f9;--panel:#fff;--line:#e3e6eb;--text:#15181d;--muted:#5d6470;--accent:#2563eb}}
*{box-sizing:border-box}body{margin:0;font:14px/1.45 system-ui,Segoe UI,Arial,sans-serif;background:var(--bg);color:var(--text)}
header{position:sticky;top:0;z-index:2;background:var(--panel);border-bottom:1px solid var(--line);padding:12px 16px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
h1{font-size:16px;margin:0 12px 0 0}input,select{font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:7px 10px}
input[type=search]{flex:1;min-width:220px}#count{color:var(--muted);margin-left:auto}
table{width:100%;border-collapse:collapse}td,th{padding:8px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{color:var(--muted);font-weight:500;font-size:12px;position:sticky;top:57px;background:var(--bg)}
tr.row{cursor:pointer}tr.row:hover{background:var(--panel)}tr.playing{background:var(--panel);box-shadow:inset 3px 0 var(--accent)}
.name{font-weight:600}.sub{color:var(--muted);font-size:12px}.chip{display:inline-block;padding:1px 8px;border:1px solid var(--line);border-radius:99px;font-size:12px;color:var(--muted)}
.risky{color:#e5484d;border-color:#e5484d}.num{font-variant-numeric:tabular-nums;white-space:nowrap}
button{font:inherit;color:inherit;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:6px 12px;cursor:pointer}
#more{display:block;margin:16px auto}footer{position:sticky;bottom:0;background:var(--panel);border-top:1px solid var(--line);padding:8px 16px;display:flex;gap:12px;align-items:center}
audio{width:100%}.chip.var,.chip.sim{cursor:pointer;color:var(--accent);border-color:var(--accent);margin-left:6px}tr.variant td:first-child{padding-left:32px}code{font-size:11px;color:var(--muted)}#now{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:40%}
</style></head><body>
<header><h1>Sound library</h1>
<input type="search" id="q" placeholder="Describe the sound… e.g. sad trombone, cartoon slip, coins on a table, vine boom" autofocus>
<select id="cat"><option value="">All categories</option></select>
<select id="src"><option value="">All sources</option></select>
<select id="len"><option value="">Any length</option><option value="0-1">under 1 s</option><option value="1-3">1–3 s</option><option value="3-10">3–10 s</option><option value="10-60">10–60 s</option><option value="60-1e9">over 1 min</option></select>
<label class="sub"><input type="checkbox" id="safe"> safe only</label>
<span id="count"></span></header>
<div id="mode" class="sub" style="padding:6px 16px"></div>
<table><thead><tr><th>Name</th><th>Category</th><th>Length</th><th>Peak</th><th>Source / licence</th></tr></thead><tbody id="rows"></tbody></table>
<button id="more">Show more</button>
<footer><span id="now">Click a row to play. Space = play/pause, ↓/↑ = next/previous, S = similar to the playing sound.</span><audio id="player" controls></audio></footer>
<script>
const DATA = __DATA__;
const $ = (id) => document.getElementById(id);
const BY = new Map(DATA.map(r => [r.id, r]));
const API = location.protocol.startsWith("http");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const fmt = (ms) => ms == null ? "" : ms < 10000 ? (ms/1000).toFixed(1)+" s" : Math.floor(ms/60000)+":"+String(Math.round(ms/1000)%60).padStart(2,"0");
for (const [sel, key] of [["cat","category"],["src","source"]]) {
  const counts = {}; DATA.forEach(r => counts[r[key]] = (counts[r[key]]||0)+1);
  Object.keys(counts).sort().forEach(k => $(sel).insertAdjacentHTML("beforeend", `<option value="${esc(k)}">${esc(k)} (${counts[k]})</option>`));
}
DATA.forEach(r => { r._n = (r.name + " " + r.nw).toLowerCase(); r._a = (r.at||[]).join(" ").toLowerCase();
  r._t = [r.category, r.use_for, r.library, (r.tags||[]).join(" "), (r.aliases||[]).join(" ")].join(" ").toLowerCase(); });
// default listing: one row per variant group
const GROUPS = new Map(); DATA.forEach(r => { if (!GROUPS.has(r.g)) GROUPS.set(r.g, []); GROUPS.get(r.g).push(r.id); });
let ranked = [], shown = [], limit = 200, current = -1, open = new Set(), note = "";

function passes(r) {
  const cat = $("cat").value, src = $("src").value, len = $("len").value.split("-").map(Number);
  return r && (!cat || r.category === cat) && (!src || r.source === src)
    && (!$("len").value || (r.duration_ms >= len[0]*1000 && r.duration_ms < len[1]*1000))
    && (!$("safe").checked || (r.risk !== "risky" && !r.credit_required));
}
function localRank(q) {  // keyword fallback: any word may match, name and auto-tags count most
  const words = q.toLowerCase().split(/\s+/).filter(w => w.length > 1);
  const scored = [];
  for (const r of DATA) {
    let s = 0;
    for (const w of words) s += (r._n.includes(w) ? 3 : 0) + (r._a.includes(w) ? 2 : 0) + (r._t.includes(w) ? 1 : 0);
    if (s) scored.push([s, r]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  const seen = new Map(), out = [];
  for (const [, r] of scored) { if (seen.has(r.g)) { seen.get(r.g).variants.push(r.id); continue; }
    const it = {id: r.id, variants: []}; seen.set(r.g, it); out.push(it); }
  return out;
}
let seq = 0;
async function search() {
  const q = $("q").value.trim(), my = ++seq; note = "";
  if (!q) ranked = [...GROUPS.values()].map(ids => ({id: ids[0], variants: ids.slice(1)}));
  else if (API) {
    $("mode").textContent = "Searching…";
    try { const j = await (await fetch(`/api/search?q=${encodeURIComponent(q)}`)).json(); if (my !== seq) return;
      if (j.error) throw new Error(j.error); ranked = j.results; }
    catch (e) { ranked = localRank(q); note = "Meaning search failed (" + e.message + "), showing keyword matches."; }
  } else ranked = localRank(q);
  limit = 200; open.clear(); apply();
}
async function similar(id) {
  const r = BY.get(id); if (!API || !r) return;
  const j = await (await fetch(`/api/similar?id=${encodeURIComponent(id)}`)).json();
  ranked = [{id, variants: []}, ...j.results]; note = `Sounds like “${r.name}”. Type a new search to leave.`;
  limit = 200; open.clear(); apply(); window.scrollTo(0, 0);
}
function apply() {
  shown = [];
  for (const it of ranked) {
    const r = BY.get(it.id), vs = it.variants.map(v => BY.get(v)).filter(passes);
    const head = passes(r) ? r : vs.shift(); if (!head) continue;
    shown.push({r: head, n: vs.length, v: false});
    if (open.has(head.id)) vs.forEach(v => shown.push({r: v, n: 0, v: true}));
  }
  $("mode").textContent = note || (API ? "Meaning search on: finds sounds by how they sound, not only by name." :
    "Keyword search only. For meaning search run `uv run soundlib serve` and use http://127.0.0.1:8765");
  render();
}
function render() {
  $("count").textContent = `${shown.length.toLocaleString()} results · ${DATA.length.toLocaleString()} sounds`;
  $("rows").innerHTML = shown.slice(0, limit).map(({r, n, v}, i) => `<tr class="row${v ? " variant" : ""}" data-i="${i}">
    <td><div class="name">${v ? "↳ " : ""}${esc(r.name)} ${n ? `<span class="chip var" data-id="${r.id}">${open.has(r.id) ? "−" : "+"}${n} variants</span>` : ""}
      ${API ? `<span class="chip sim" data-id="${r.id}">≈ similar</span>` : ""}</div>
      ${r.at && r.at.length ? `<div class="sub">sounds like: ${esc(r.at.join(", "))}</div>` : ""}
      <div class="sub">${esc(r.use_for)}</div><div class="sub">${esc(r.library)} · <code>${r.id}</code></div></td>
    <td><span class="chip">${esc(r.category)}</span></td><td class="num">${fmt(r.duration_ms)}</td>
    <td class="num">${r.peak_offset_ms != null ? r.peak_offset_ms + " ms" : ""}</td>
    <td><div>${esc(r.source)}${r.risk === "risky" ? ' <span class="chip risky">risky</span>' : ""}</div><div class="sub">${esc(r.licence)}</div></td></tr>`).join("");
  $("more").style.display = shown.length > limit ? "block" : "none";
}
function play(i) {
  const it = shown[i]; if (!it) return; const r = it.r; current = i;
  $("player").src = `files/${r.source}/${r.id}.mp3`; $("player").play();
  $("now").textContent = `${r.name} — ${r.category}, ${fmt(r.duration_ms)}`;
  document.querySelectorAll("tr.playing").forEach(t => t.classList.remove("playing"));
  const tr = document.querySelector(`tr[data-i="${i}"]`); if (tr) { tr.classList.add("playing"); tr.scrollIntoView({block:"nearest"}); }
}
$("rows").addEventListener("click", e => {
  const v = e.target.closest(".var"), s = e.target.closest(".sim");
  if (v) { const id = v.dataset.id; open.has(id) ? open.delete(id) : open.add(id); apply(); return; }
  if (s) { similar(s.dataset.id); return; }
  const tr = e.target.closest("tr.row"); if (tr) play(+tr.dataset.i);
});
$("more").onclick = () => { limit += 200; render(); };
let t; $("q").addEventListener("input", () => { clearTimeout(t); t = setTimeout(search, API ? 350 : 150); });
["cat","src","len","safe"].forEach(id => $(id).addEventListener("change", apply));
document.addEventListener("keydown", e => {
  if (e.target.tagName === "INPUT") { if (e.key === "ArrowDown") { e.preventDefault(); e.target.blur(); play(current + 1); } return; }
  if (e.key === " ") { e.preventDefault(); $("player").paused ? $("player").play() : $("player").pause(); }
  if (e.key === "ArrowDown") { e.preventDefault(); if (current + 1 >= limit) { limit += 200; render(); } play(current + 1); }
  if (e.key === "ArrowUp") { e.preventDefault(); play(Math.max(0, current - 1)); }
  if ((e.key === "s" || e.key === "S") && shown[current]) similar(shown[current].r.id);
});
search();
</script></body></html>"""


def write_page(records) -> Path:
    from .clap import auto_tags
    from .cli import group_key, name_words

    tags = auto_tags()
    rows = []
    for line in records:
        r = json.loads(line)
        row = {k: r.get(k) for k in KEEP}
        row.update(g=group_key(r), nw=name_words(r.get("name", "")), at=tags.get(r["id"], []))
        rows.append(row)
    rows.sort(key=lambda r: (r["category"] or "~", r["name"] or ""))
    out = ROOT / "library.html"
    tmp = out.with_suffix(".html.tmp")
    data = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    tmp.write_text(HTML.replace("__DATA__", data), encoding="utf-8")
    os.replace(tmp, out)
    return out
