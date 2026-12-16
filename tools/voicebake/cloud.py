"""Render the bake-off script through the cloud engines (ElevenLabs, Azure, Gemini).

Each take is written to <out>/audio/<id>.<ext> and appended to <out>/takes.jsonl. Takes that already exist are
skipped, so the command can be re-run after a failure without paying twice.
"""

from __future__ import annotations

import argparse
import base64
import json
import sys
import time
from pathlib import Path
from xml.sax.saxutils import escape

import httpx

ENV_FILE = Path("d:/projects/reels/.env")

# USD per 1M characters, list price for the API tier we would use. ElevenLabs Starter credits work out higher.
PRICE = {"el-v4": 80.0, "el-v4-turbo": 40.0, "azure-neural": 16.0, "azure-hd": 30.0,
         "gemini-flash": 15.0, "gemini-lite": 7.5}

EL_VOICES = [
    # (take id, voice id, label, model, text variant)
    ("el-mohsen-v4", "OviI1qA8L4yZFsgWYXfC", "ElevenLabs Mohsen (current)", "eleven_v4", "plain"),
    ("el-mohsen-v4-tags", "OviI1qA8L4yZFsgWYXfC", "ElevenLabs Mohsen + audio tags", "eleven_v4", "tagged"),
    ("el-mohsen-turbo", "OviI1qA8L4yZFsgWYXfC", "ElevenLabs Mohsen, v4 turbo", "eleven_v4_turbo", "plain"),
    ("el-haytham", "IES4nrmZdUBHByLBde0P", "ElevenLabs Haytham (energetic)", "eleven_v4", "plain"),
    ("el-masry", "LXrTqFIgiubkrMkwvOUr", "ElevenLabs Masry", "eleven_v4", "plain"),
    ("el-fathy", "VMy40598IGgDeaOE8phq", "ElevenLabs Fathy Hammad (social media)", "eleven_v4", "plain"),
    ("el-fatima", "I3u6waC588j43py1kDN2", "ElevenLabs Fatima (expressive, female)", "eleven_v4", "plain"),
]
# the user's shortlist from run1 (G, J, N), each read plain and with audio tags
SHORTLIST = [
    ("el-fathy", "VMy40598IGgDeaOE8phq", "ElevenLabs Fathy Hammad", "eleven_v4", "plain"),
    ("el-fathy-tags", "VMy40598IGgDeaOE8phq", "ElevenLabs Fathy Hammad + audio tags", "eleven_v4", "tagged"),
    ("el-mohsen-v4-tags", "OviI1qA8L4yZFsgWYXfC", "ElevenLabs Mohsen + audio tags", "eleven_v4", "tagged"),
    ("el-fatima", "I3u6waC588j43py1kDN2", "ElevenLabs Fatima", "eleven_v4", "plain"),
    ("el-fatima-tags", "I3u6waC588j43py1kDN2", "ElevenLabs Fatima + audio tags", "eleven_v4", "tagged"),
]
AZ_VOICES = [
    ("az-shakir", "ar-EG-ShakirNeural", "Azure Shakir (ar-EG)", "azure-neural", None),
    ("az-salma", "ar-EG-SalmaNeural", "Azure Salma (ar-EG, female)", "azure-neural", None),
    ("az-hoda-dragon", "ar-EG-Hoda:DragonLatestNeural", "Azure Hoda Dragon (ar-EG, female)", "azure-hd", None),
    ("az-andrew-hd", "en-US-Andrew:DragonHDLatestNeural", "Azure Andrew Dragon HD speaking ar-EG", "azure-hd", "ar-EG"),
]
GEMINI_STYLE = ("Cairene Egyptian Arabic, spoken like a young Egyptian social-media storyteller: energetic, playful, "
                "fast pace, big emotional swings, natural street dialect, never Modern Standard Arabic.")
GM_VOICES = [
    ("gm-podcaster5", "ar-eg-podcaster-5", "Gemini Egyptian radio host (28, energetic)", "gemini-3.8-flash-tts", "gemini-flash"),
    ("gm-storyteller3", "ar-eg-storyteller-3", "Gemini Egyptian storyteller (27)", "gemini-3.8-flash-tts", "gemini-flash"),
    ("gm-storyteller8", "ar-eg-storyteller-8", "Gemini Egyptian storyteller (34)", "gemini-3.8-flash-tts", "gemini-flash"),
    ("gm-podcaster6", "ar-eg-podcaster-6", "Gemini Egyptian journalist (fun)", "gemini-3.8-flash-tts", "gemini-flash"),
    ("gm-puck", "Puck", "Gemini Puck (prebuilt) with Egyptian style", "gemini-3.8-flash-tts", "gemini-flash"),
    ("gm-lite-podcaster5", "ar-eg-podcaster-5", "Gemini Lite, Egyptian radio host", "gemini-3.8-flash-lite-tts", "gemini-lite"),
]


def load_env() -> dict[str, str]:
    env = {}
    for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    return env


class Bake:
    def __init__(self, out: Path, texts: dict[str, str]):
        self.out = out
        self.audio = out / "audio"
        self.audio.mkdir(parents=True, exist_ok=True)
        self.log = out / "takes.jsonl"
        self.done = {json.loads(l)["id"] for l in self.log.read_text(encoding="utf-8").splitlines() if l.strip()} \
            if self.log.exists() else set()
        self.texts = texts
        self.env = load_env()
        self.http = httpx.Client(timeout=180)

    def record(self, **take) -> None:
        with self.log.open("a", encoding="utf-8") as f:
            f.write(json.dumps(take, ensure_ascii=False) + "\n")
        self.done.add(take["id"])
        print(f"ok   {take['id']}  {take['seconds_to_render']:.1f}s", flush=True)

    def skip(self, tid: str) -> bool:
        if tid in self.done:
            print(f"skip {tid} (exists)")
            return True
        return False

    # ---------------- ElevenLabs
    def elevenlabs(self, voices=None) -> None:
        key = self.env["ELEVENLABS_API_KEY"]
        h = {"xi-api-key": key}
        for tid, vid, label, model, variant in voices or EL_VOICES:
            if self.skip(tid):
                continue
            text = self.texts[variant]
            body = {"text": text, "model_id": model, "apply_text_normalization": "off", "language_code": "ar"}
            t0 = time.time()
            r = self.http.post(f"https://api.elevenlabs.io/v1/text-to-speech/{vid}",
                               params={"output_format": "mp3_44100_128"}, headers=h, json=body)
            if r.status_code == 400 and "language_code" in r.text:
                body.pop("language_code")
                r = self.http.post(f"https://api.elevenlabs.io/v1/text-to-speech/{vid}",
                                   params={"output_format": "mp3_44100_128"}, headers=h, json=body)
            if r.status_code != 200:
                print(f"FAIL {tid} {r.status_code} {r.text[:300]}")
                continue
            path = self.audio / f"{tid}.mp3"
            path.write_bytes(r.content)
            tier = "el-v4-turbo" if model.endswith("turbo") else "el-v4"
            self.record(id=tid, engine="elevenlabs", voice=vid, label=label, model=model, text_variant=variant,
                        file=f"audio/{path.name}", chars=len(text), usd_per_1m_chars=PRICE[tier],
                        seconds_to_render=time.time() - t0)

    # ---------------- Azure
    def azure(self) -> None:
        key, region = self.env["AZURE_SPEECH_KEY"], self.env["AZURE_SPEECH_REGION"]
        text = self.texts["plain"]
        for tid, voice, label, tier, lang in AZ_VOICES:
            if self.skip(tid):
                continue
            body = escape(text)
            if lang:
                body = f"<lang xml:lang='{lang}'>{body}</lang>"
            ssml = (f"<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='ar-EG'>"
                    f"<voice name='{voice}'>{body}</voice></speak>")
            t0 = time.time()
            r = self.http.post(f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1",
                               headers={"Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml",
                                        "X-Microsoft-OutputFormat": "audio-48khz-192kbitrate-mono-mp3",
                                        "User-Agent": "voicebake"},
                               content=ssml.encode("utf-8"))
            if r.status_code != 200 or not r.content:
                print(f"FAIL {tid} {r.status_code} {r.text[:300]}")
                continue
            path = self.audio / f"{tid}.mp3"
            path.write_bytes(r.content)
            self.record(id=tid, engine="azure", voice=voice, label=label, model=voice, text_variant="plain",
                        file=f"audio/{path.name}", chars=len(text), usd_per_1m_chars=PRICE[tier],
                        seconds_to_render=time.time() - t0)

    # ---------------- Gemini
    def gemini(self) -> None:
        keys = [k for k in (self.env.get("GEMINI_FREE_API_KEY"), self.env.get("GEMINI_API_KEY")) if k]
        text = self.texts["plain"]
        for tid, voice, label, model, tier in GM_VOICES:
            if self.skip(tid):
                continue
            body = {"model": model,
                    "input": [{"type": "user_input", "content": [{"type": "text", "text": text,
                               "annotations": [{"type": "speech_metadata", "style": GEMINI_STYLE}]}]}],
                    "response_format": {"type": "audio"},
                    "generation_config": {"speech_config": [{"voice": voice}]}}
            t0 = time.time()
            r = None
            for k in keys:
                r = self.http.post("https://generativelanguage.googleapis.com/v1beta/interactions",
                                   headers={"x-goog-api-key": k}, json=body)
                if r.status_code == 200:
                    break
                print(f"  {tid}: key {keys.index(k)} -> {r.status_code} {r.text[:160]}")
            if r is None or r.status_code != 200:
                print(f"FAIL {tid}")
                continue
            data = None
            for step in r.json().get("steps", []):
                if step.get("type") == "model_output":
                    for c in step.get("content", []):
                        if c.get("type") == "audio":
                            data = c.get("data")
            if not data:
                print(f"FAIL {tid} no audio in response")
                continue
            path = self.audio / f"{tid}.wav"
            path.write_bytes(base64.b64decode(data))
            self.record(id=tid, engine="gemini", voice=voice, label=label, model=model, text_variant="plain",
                        file=f"audio/{path.name}", chars=len(text), usd_per_1m_chars=PRICE[tier],
                        seconds_to_render=time.time() - t0)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser()
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--plain", type=Path, required=True, help="normalised voice text")
    p.add_argument("--tagged", type=Path, help="normalised voice text with ElevenLabs audio tags")
    p.add_argument("--only", choices=["elevenlabs", "azure", "gemini"], action="append")
    p.add_argument("--shortlist", action="store_true", help="only the ElevenLabs shortlist voices")
    a = p.parse_args()
    texts = {"plain": a.plain.read_text(encoding="utf-8").strip()}
    texts["tagged"] = a.tagged.read_text(encoding="utf-8").strip() if a.tagged else texts["plain"]
    a.out.mkdir(parents=True, exist_ok=True)
    (a.out / "script.txt").write_text(texts["plain"], encoding="utf-8")
    b = Bake(a.out, texts)
    if a.shortlist:
        b.elevenlabs(SHORTLIST)
        return 0
    for name in a.only or ["azure", "gemini", "elevenlabs"]:
        getattr(b, name)()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
