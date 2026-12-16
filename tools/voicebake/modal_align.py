"""Word timings for local TTS takes by forced alignment (torchaudio MMS_FA), in the same *.words.json
format ElevenLabs takes use: {"audio", "duration", "words": [[word, start_s, end_s], ...]}.

The text is known, so the aligner only has to find when each word is spoken. Numbers are aligned as
spoken words ("300" -> "dreihundert") but keep their digits in the output, so captions show "300".
Tags such as [laugh] are dropped from the words.

    cd tools
    uvx modal run voicebake/modal_align.py --dir D:/voice-bakeoff/de-octopus --ids ming-clone-de,qwen3-ryan-de

Writes <dir>/words/<id>.words.json and <dir>/captions.html (play a take, words light up in time).
Runs on CPU; no GPU needed.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import modal

app = modal.App("voicebake-align")
cache = modal.Volume.from_name("tts-cache", create_if_missing=True)
image = (modal.Image.debian_slim(python_version="3.11").apt_install("ffmpeg")
         .pip_install("torch==2.8.0", "torchaudio==2.8.0", "soundfile", "numpy", "num2words==0.5.14",
                      extra_index_url="https://download.pytorch.org/whl/cpu")
         .env({"TORCH_HOME": "/cache/torch"}))

TAG = re.compile(r"\[[a-zA-Z ]+\]")


def caption_words(text: str) -> list[str]:
    """Words as they should appear on screen; punctuation stays attached, tags and lone dashes go."""
    text = TAG.sub(" ", text)
    return [w for w in text.split() if re.search(r"\w", w)]


@app.function(image=image, volumes={"/cache": cache}, cpu=4, memory=8192, timeout=1800)
def align(items: list[dict]) -> dict:
    """items: [{id, lang, text, wav}] -> {id: words.json dict}"""
    import io

    import numpy as np
    import soundfile as sf
    import torch
    import torchaudio
    from num2words import num2words

    bundle = torchaudio.pipelines.MMS_FA
    model = bundle.get_model(with_star=False).eval()
    tokenizer, aligner = bundle.get_tokenizer(), bundle.get_aligner()
    vocab = set(bundle.get_dict(star=None))

    def spoken(word: str, lang: str) -> str:
        """'300' -> 'dreihundert', 'Größe' -> 'grosse': letters the aligner knows."""
        def num(m):  # "200,000" -> two hundred thousand, "1.5" -> one point five
            raw = m.group().replace(",", "") if lang == "en" else m.group().replace(".", "").replace(",", ".")
            try:
                return " " + num2words(float(raw) if "." in raw else int(raw), lang=lang) + " "
            except Exception:  # noqa: BLE001
                return m.group()
        w = re.sub(r"\d[\d,.]*\d|\d", num, word.lower())
        w = w.replace("ä", "a").replace("ö", "o").replace("ü", "u").replace("ß", "ss").replace("é", "e")
        return "".join(ch for ch in w if ch in vocab and ch not in ("-", "*"))

    out = {}
    for it in items:
        a, sr = sf.read(io.BytesIO(it["wav"]), dtype="float32", always_2d=True)
        wav = torch.from_numpy(a.mean(axis=1)).unsqueeze(0)
        if sr != bundle.sample_rate:
            wav = torchaudio.functional.resample(wav, sr, bundle.sample_rate)
        shown = caption_words(it["text"])
        pairs = [(w, spoken(w, it["lang"])) for w in shown]
        pairs = [(w, s) for w, s in pairs if s]
        with torch.inference_mode():
            emission, _ = model(wav)
            spans = aligner(emission[0], tokenizer([s for _, s in pairs]))
        ratio = wav.size(1) / emission.size(1) / bundle.sample_rate
        words = [[w, round(sp[0].start * ratio, 3), round(sp[-1].end * ratio, 3)] for (w, _), sp in zip(pairs, spans)]
        # sanity: share of words with a believable length (40 ms to 2.5 s)
        ok = sum(0.04 <= e - s <= 2.5 for _, s, e in words) / max(len(words), 1)
        out[it["id"]] = {"audio": f"{it['id']}.wav", "duration": round(len(a) / sr, 3), "model": "local TTS",
                         "note": "Word timings from forced alignment (torchaudio MMS_FA) of the known script.",
                         "plausible_share": round(ok, 3), "words": words}
        print(f"aligned {it['id']}: {len(words)} words, plausible {ok:.0%}", flush=True)
    cache.commit()
    return out


PAGE = """<!doctype html><html><head><meta charset="utf-8"><title>Word timing check</title><style>
body{font:16px/1.6 system-ui,sans-serif;max-width:900px;margin:24px auto;padding:0 16px}h2{font-size:16px;margin:28px 0 6px}
.w{padding:1px 2px;border-radius:4px}.on{background:#ffd54a}.done{color:#999}audio{width:100%}.sub{color:#777;font-size:13px}
</style></head><body><h1>Word timing check</h1><p class="sub">Play a take: each word should light up exactly when it is spoken.</p>
<div id="list"></div><script>const DATA=__DATA__;
for (const [id,d] of Object.entries(DATA)) {
  const box=document.createElement("div");
  box.innerHTML=`<h2>${id}</h2><div class="sub">${d.words.length} words, ${Math.round(d.plausible_share*100)}% plausible lengths</div>
  <audio controls src="audio/${id}.wav"></audio><p>${d.words.map((w,i)=>`<span class="w" data-i="${i}">${w[0]}</span>`).join(" ")}</p>`;
  document.getElementById("list").append(box);
  const au=box.querySelector("audio"), spans=box.querySelectorAll(".w");
  const tick=()=>{const t=au.currentTime; d.words.forEach((w,i)=>{spans[i].className="w"+(t>=w[1]&&t<w[2]?" on":t>=w[2]?" done":"")}); if(!au.paused) requestAnimationFrame(tick);};
  au.addEventListener("play",tick); au.addEventListener("seeked",tick);
}</script></body></html>"""


@app.local_entrypoint()
def main(dir: str, ids: str, lang: str = ""):
    d = Path(dir)
    lang = lang or ("de" if d.name.startswith("de") else "en")
    script = (d / "script.txt").read_text(encoding="utf-8")
    expr = d / "expressive.txt"
    expr_text = " ".join(line.split("|")[2] for line in expr.read_text(encoding="utf-8").splitlines()
                         if line.strip() and not line.startswith("#")) if expr.exists() else script
    items = []
    for tid in ids.split(","):
        text = expr_text if ("expressive" in tid or "voiceF" in tid) else script
        items.append({"id": tid, "lang": lang, "text": text, "wav": (d / "audio" / f"{tid}.wav").read_bytes()})
    res = align.remote(items)
    (d / "words").mkdir(exist_ok=True)
    for tid, words in res.items():
        (d / "words" / f"{tid}.words.json").write_text(json.dumps(words, ensure_ascii=False, indent=1), encoding="utf-8")
    all_words = {p.name.removesuffix(".words.json"): json.loads(p.read_text(encoding="utf-8"))
                 for p in sorted((d / "words").glob("*.words.json"))}
    (d / "captions.html").write_text(PAGE.replace("__DATA__", json.dumps(all_words, ensure_ascii=False)), encoding="utf-8")
    print(f"wrote {len(res)} word files and {d / 'captions.html'}")
