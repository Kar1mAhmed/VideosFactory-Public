"""VideosFactory voice service on Modal: English and German voiceovers on the team's own voice models.

Deployed unchanged to every Modal workspace in the pool (see deploy.py). The dashboard Worker sends a job to
POST /jobs on one workspace; the job renders every segment on the voice's GPU engine, joins them with real
pauses, times every word by forced alignment, normalises loudness, encodes MP3 and uploads words.json and
the MP3 back to the Worker through the signed links in the job. On any error it reports the failure the
same way. Nothing waits on an open connection.

    POST /jobs        {job, voice, language, segments: [{text, style?, pause?}], upload: {audio, words, fail}}
                      -> {"call_id": ...}
    GET  /jobs/{id}   -> {"status": "running" | "done" | "failed", "error"?}
    GET  /health      -> {"ok": true, "voices": [...]}

The web app uses Modal proxy auth (Modal-Key / Modal-Secret headers): requests without a workspace proxy
token are refused by Modal before any container starts.

Voices (shared/tts-voices.json in the repo, copied into the image):
    en-f  Chatterbox Turbo, clone of voices/voice_F.wav, understands [laugh] [chuckle] [sigh] [gasp]
    en-d  VoxCPM2, clone of voices/voice_D.wav, steady documentary style unless a segment gives its own style
    de-d  Ming-3.0-tts 0.5B, clone of voices/ref_de.wav (Piper Thorsten CC0)
    de-l  Qwen3-TTS 1.7B CustomVoice, speaker Ryan

All model licences allow commercial use without attribution (see docs/research/sound-library).
"""

from __future__ import annotations

import io
import os
import json
import re
import time
from pathlib import Path

import modal

APP_NAME = "vf-tts"
app = modal.App(APP_NAME)
cache = modal.Volume.from_name("vf-tts-cache", create_if_missing=True)
ENV = {"HF_HOME": "/cache/hf", "TORCH_HOME": "/cache/torch", "TOKENIZERS_PARALLELISM": "false", "HF_HUB_DISABLE_PROGRESS_BARS": "1"}
VOL = {"/cache": cache}
HERE = Path(__file__).parent
VOICES_JSON = HERE.parent.parent / "shared" / "tts-voices.json"

# GPU engines: one container at most per engine, gone 30 s after the last job.
ENGINE = dict(gpu="L4", volumes=VOL, timeout=1800, max_containers=1, scaledown_window=30)

REF_DE_TEXT = "Also, hör mal zu. Du wirst nicht glauben, was ich heute herausgefunden habe. Das ist echt unglaublich!"
STEADY_EN = "calm, warm and curious documentary narrator, steady even tone, never shouting"
STEADY_DE = "Ruhiger, klarer deutscher Erzähler eines kurzen Wissensvideos, gleichmäßiges Tempo, freundlich"
TAG = re.compile(r"\[(laugh|chuckle|sigh|gasp)\]", re.I)
TAG_STYLE = {"laugh": "laughing while speaking", "chuckle": "ending with a small chuckle", "sigh": "starting with a sigh", "gasp": "starting with a gasp of surprise"}


def base(py: str = "3.11", apt: tuple = ()) -> modal.Image:
    return (
        modal.Image.debian_slim(python_version=py)
        .apt_install("git", "ffmpeg", "libsndfile1", *apt)
        .env(ENV)
    )


def with_voices(img: modal.Image) -> modal.Image:
    return img.add_local_dir(HERE / "voices", "/voices").add_local_file(VOICES_JSON, "/voices/tts-voices.json")


def strip_tags(text: str) -> tuple[str, list[str]]:
    found = [m.group(1).lower() for m in TAG.finditer(text)]
    return " ".join(TAG.sub(" ", text).split()), found


def chunks(text: str, limit: int = 260) -> list[str]:
    """Split a long segment at sentence ends so no engine sees more than about `limit` characters at once."""
    if len(text) <= limit:
        return [text]
    out, cur = [], ""
    for s in re.split(r"(?<=[.!?…])\s+", text):
        if cur and len(cur) + len(s) + 1 > limit:
            out.append(cur)
            cur = s
        else:
            cur = f"{cur} {s}".strip()
    return out + ([cur] if cur else [])


def wav_bytes(audio, sr: int) -> bytes:
    import numpy as np
    import soundfile as sf

    buf = io.BytesIO()
    sf.write(buf, np.asarray(audio, dtype="float32").squeeze(), sr, format="WAV", subtype="PCM_16")
    return buf.getvalue()


def trimmed(src: str, seconds: float = 9.0) -> str:
    """First seconds of a reference clip (the voice the listener approved)."""
    import soundfile as sf

    a, sr = sf.read(src, dtype="float32")
    out = f"/tmp/{Path(src).stem}-ref.wav"
    sf.write(out, a[: int(sr * seconds)], sr)
    return out


def render(segments: list[dict], say) -> dict:
    """One WAV per segment; long segments are spoken in pieces with a short breath between them.
    say(text, segment) -> (audio, sample_rate)."""
    import numpy as np

    out, sr = [], 24000
    for seg in segments:
        parts = []
        for piece in chunks(seg["text"]):
            a, sr = say(piece, seg)
            parts.append(np.asarray(a, dtype="float32").squeeze())
        gap = np.zeros(int(sr * 0.12), dtype="float32")
        joined = parts[0] if len(parts) == 1 else np.concatenate([x for p in parts for x in (p, gap)][:-1])
        out.append(wav_bytes(joined, sr))
    return {"sr": sr, "wavs": out}


# ------------------------------------------------------------------ en-f: Chatterbox Turbo (MIT)
CB_SHA = "ab55923c27757c90cfcc407baa57dc25a7d25217"
cb_image = with_voices(base().pip_install(f"git+https://github.com/resemble-ai/chatterbox.git@{CB_SHA}", "soundfile"))


@app.cls(image=cb_image, **ENGINE)
class ChatterboxTurbo:
    @modal.enter()
    def load(self):
        from chatterbox.tts_turbo import ChatterboxTurboTTS

        self.m = ChatterboxTurboTTS.from_pretrained(device="cuda")
        self.ref = trimmed("/voices/voice_F.wav")
        cache.commit()

    @modal.method()
    def render(self, segments: list[dict]) -> dict:
        # Turbo understands the tags itself, so the text goes in as written.
        return render(segments, lambda text, seg: (self.m.generate(text, audio_prompt_path=self.ref).cpu().numpy(), self.m.sr))


# ------------------------------------------------------------------ en-d: VoxCPM2 (Apache-2.0)
vox_image = with_voices(base(apt=("build-essential",)).pip_install("voxcpm==2.0.3", "soundfile"))


@app.cls(image=vox_image, **ENGINE)
class VoxCPM2:
    @modal.enter()
    def load(self):
        from voxcpm import VoxCPM

        try:
            self.m = VoxCPM.from_pretrained("openbmb/VoxCPM2", load_denoiser=False, optimize=False)
        except TypeError:
            self.m = VoxCPM.from_pretrained("openbmb/VoxCPM2", load_denoiser=False)
        self.sr = self.m.tts_model.sample_rate
        self.ref = trimmed("/voices/voice_D.wav")
        cache.commit()

    @modal.method()
    def render(self, segments: list[dict]) -> dict:
        def say(text: str, seg: dict):
            clean, tags = strip_tags(text)
            style = ", ".join([seg.get("style") or STEADY_EN, *(TAG_STYLE[t] for t in tags)])
            return self.m.generate(text=f"({style}){clean}", reference_wav_path=self.ref, cfg_value=2.0, inference_timesteps=10), self.sr

        return render(segments, say)


# ------------------------------------------------------------------ de-d: Ming-3.0-tts 0.5B (MIT)
MING_SHA = "c88c023ea6ccc08fd1e7a1d289cb6246c21deff1"
ming_image = with_voices(
    base(apt=("build-essential", "python3-dev")).run_commands(
        f"git clone https://github.com/inclusionAI/Ming-3.0-tts.git /opt/ming && cd /opt/ming && git checkout {MING_SHA}",
        "pip install -r /opt/ming/requirements.txt",
        "pip install pynini==2.1.6 || true",
    )
)


@app.cls(image=ming_image, **ENGINE)
class Ming:
    @modal.enter()
    def load(self):
        import os
        import sys

        os.chdir("/opt/ming")
        sys.path.insert(0, "/opt/ming")
        from ming_tts import MingTTS

        try:
            import pynini  # noqa: F401

            tn = True
        except Exception:  # noqa: BLE001
            tn = False
        self.m = MingTTS("inclusionAI/Ming-3.0-tts-0.5B", text_normalization=tn)
        cache.commit()

    @modal.method()
    def render(self, segments: list[dict]) -> dict:
        import soundfile as sf

        def say(text: str, seg: dict):
            out = f"/tmp/ming_{time.time_ns()}.wav"
            self.m.synthesize(output_path=out, task="MULTILINGUAL", language_id="de", text=strip_tags(text)[0],
                              prompt_wav_path="/voices/ref_de.wav", prompt_text=REF_DE_TEXT, use_spk_emb=True)
            return sf.read(out, dtype="float32")

        return render(segments, say)


# ------------------------------------------------------------------ de-l: Qwen3-TTS CustomVoice, Ryan (Apache-2.0)
qwen_image = with_voices(base(apt=("sox",)).pip_install("qwen-tts==0.1.1", "torch", "torchaudio", "soundfile"))


@app.cls(image=qwen_image, **ENGINE)
class QwenRyan:
    @modal.enter()
    def load(self):
        import torch
        from qwen_tts import Qwen3TTSModel

        self.m = Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice", device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa")
        cache.commit()

    @modal.method()
    def render(self, segments: list[dict]) -> dict:
        def say(text: str, seg: dict):
            clean, tags = strip_tags(text)
            how = ", ".join([seg.get("style") or "steady and clear", *(TAG_STYLE[t] for t in tags)])
            wavs, sr = self.m.generate_custom_voice(text=clean, language="German", speaker="Ryan", instruct=f"{STEADY_DE}. This line: {how}.")
            return wavs[0], sr

        return render(segments, say)


ENGINES = {"en-f": ChatterboxTurbo, "en-d": VoxCPM2, "de-d": Ming, "de-l": QwenRyan}


# ------------------------------------------------------------------ the job: render, align, master, upload
job_image = with_voices(
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg")
    .pip_install("torch==2.8.0", "torchaudio==2.8.0", "soundfile", "numpy", "num2words==0.5.14", "httpx",
                 extra_index_url="https://download.pytorch.org/whl/cpu")
    .env({"TORCH_HOME": "/cache/torch"})
)


def caption_words(text: str) -> list[str]:
    """Words as they appear on screen: punctuation stays attached, tags and lone dashes go."""
    return [w for w in TAG.sub(" ", text).split() if re.search(r"\w", w)]


class Aligner:
    """Forced alignment of the known text (torchaudio MMS_FA): when each word is spoken."""

    def __init__(self):
        import torchaudio

        self.bundle = torchaudio.pipelines.MMS_FA
        self.model = self.bundle.get_model(with_star=False).eval()
        self.tokenizer, self.aligner = self.bundle.get_tokenizer(), self.bundle.get_aligner()
        self.vocab = set(self.bundle.get_dict(star=None))

    def spoken(self, word: str, lang: str) -> str:
        """'300' -> 'dreihundert', 'Größe' -> 'grosse': only letters the aligner knows."""
        from num2words import num2words

        def num(m):
            raw = m.group().replace(",", "") if lang == "en" else m.group().replace(".", "").replace(",", ".")
            try:
                return " " + num2words(float(raw) if "." in raw else int(raw), lang=lang) + " "
            except Exception:  # noqa: BLE001
                return m.group()

        w = re.sub(r"\d[\d,.]*\d|\d", num, word.lower())
        w = w.replace("ä", "a").replace("ö", "o").replace("ü", "u").replace("ß", "ss").replace("é", "e")
        return "".join(ch for ch in w if ch in self.vocab and ch not in ("-", "*"))

    def words(self, audio, sr: int, text: str, lang: str, offset: float) -> list[list]:
        import torch
        import torchaudio

        pairs = [(w, self.spoken(w, lang)) for w in caption_words(text)]
        pairs = [(w, s) for w, s in pairs if s]
        if not pairs:
            return []
        wav = torch.from_numpy(audio).unsqueeze(0)
        if sr != self.bundle.sample_rate:
            wav = torchaudio.functional.resample(wav, sr, self.bundle.sample_rate)
        with torch.inference_mode():
            emission, _ = self.model(wav)
            spans = self.aligner(emission[0], self.tokenizer([s for _, s in pairs]))
        ratio = wav.size(1) / emission.size(1) / self.bundle.sample_rate
        return [[w, round(offset + sp[0].start * ratio, 3), round(offset + sp[-1].end * ratio, 3)] for (w, _), sp in zip(pairs, spans)]


def master(audio, sr: int) -> bytes:
    """Loudness to -16 LUFS (speech under music), true peak -1.5 dB, MP3 192 kbit/s, 44.1 kHz mono."""
    import subprocess
    import tempfile

    with tempfile.TemporaryDirectory() as d:
        src, dst = f"{d}/in.wav", f"{d}/out.mp3"
        Path(src).write_bytes(wav_bytes(audio, sr))
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", src, "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                        "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k", dst], check=True)
        return Path(dst).read_bytes()


def produce(voice: str, lang: str, segments: list[dict]) -> tuple[bytes, dict]:
    """Render every segment, join with the real pauses, time every word, master to MP3."""
    import numpy as np
    import soundfile as sf

    if voice not in ENGINES:
        raise ValueError(f"unknown voice {voice}")
    res = ENGINES[voice]().render.remote(segments)
    aligner = Aligner()
    sr, pieces, words, t = 24000, [], [], 0.0
    for seg, wav in zip(segments, res["wavs"]):
        a, sr = sf.read(io.BytesIO(wav), dtype="float32", always_2d=True)
        a = a.mean(axis=1)
        words += aligner.words(a, sr, seg["text"], lang, t)
        pause = float(seg.get("pause", 0.25))
        pieces += [a, np.zeros(int(sr * pause), dtype="float32")]
        t += len(a) / sr + pause
    audio = np.concatenate(pieces[:-1]) if len(pieces) > 1 else pieces[0]
    duration = round(len(audio) / sr, 3)
    ok = sum(0.04 <= e - s <= 2.5 for _, s, e in words) / max(len(words), 1)
    body = {"duration": duration, "model": f"local:{voice}", "plausible_share": round(ok, 3),
            "note": "Word timings from forced alignment (torchaudio MMS_FA) of the known script.", "words": words}
    return master(audio, sr), body


@app.function(image=job_image, volumes=VOL, cpu=2, memory=6144, timeout=1800)
def preview_job(voice: str, lang: str, segments: list[dict]) -> dict:
    """The whole job without uploading: for tests (modal run app.py::try_job)."""
    mp3, body = produce(voice, lang, segments)
    return {"mp3": mp3, "words": body}


@app.function(image=job_image, volumes=VOL, cpu=2, memory=6144, timeout=1800, retries=0)
def run_job(job: dict) -> dict:
    import httpx

    up = job["upload"]
    t0 = time.time()
    try:
        voice = job["voice"]
        mp3, body = produce(voice, job["language"], job["segments"])
        duration = body["duration"]
        words = body["words"]
        with httpx.Client(timeout=120) as http:
            r = http.put(up["words"], content=json.dumps(body, ensure_ascii=False).encode(), headers={"content-type": "application/json"})
            r.raise_for_status()
            r = http.put(up["audio"], content=mp3, headers={"content-type": "audio/mpeg"})
            r.raise_for_status()
        cache.commit()
        print(f"job {job.get('job')} done: {voice}, {duration}s audio, {len(words)} words, {time.time() - t0:.0f}s", flush=True)
        return {"status": "done", "duration": duration, "words": len(words)}
    except Exception as e:  # noqa: BLE001 - every failure goes back to the dashboard
        import traceback

        traceback.print_exc()
        msg = f"{type(e).__name__}: {e}"[:900]
        try:
            httpx.post(up["fail"], json={"error": msg}, timeout=30)
        except Exception:  # noqa: BLE001
            pass
        return {"status": "failed", "error": msg}


# ------------------------------------------------------------------ the web app (Modal proxy auth)


# ----------------------------------------------------------------------------------------------- credit
# The dashboard sends no job to a workspace with less than $1 of this month's credit left, and shows each workspace's
# usage on the Configuration page. A proxy token cannot read billing, but this container can read its own workspace's:
# Workspace.billing.summary() gives the month's metered cost and the adjustments Modal applied (free storage, the
# egress allowance, and "Credits": how much of the plan credit was used). Summing the billing report instead would
# overcount, because it does not subtract free storage. Credit used = "Credits" applied + any overage billed.
# The grant itself is not exposed: it is VF_MONTHLY_CREDIT_USD, set at deploy time (default 30, the Starter plan's
# credit), and is read from the summary instead once the credit is fully used (the overage is then billed).
# The same block is in services/tts/app.py and services/footage/app.py; keep them alike.
MONTHLY_CREDIT_USD = float(os.environ.get("VF_MONTHLY_CREDIT_USD", "30"))
_credit_cache: dict = {}


def credit_left() -> dict:
    """The month's credit as the dashboard reads it (GET /credit), cached for 5 minutes per container.

    credit_usd: the plan credit; spent_usd: credit used (plus overage); left_usd: credit - spent (negative when over);
    metered_usd / billed_usd: Modal's own totals; credit_source: "observed" (credit fully used, read from the
    summary) or "assumed" (VF_MONTHLY_CREDIT_USD); month: "YYYY-MM"."""
    import datetime as dt

    if _credit_cache and time.time() - _credit_cache["at"] < 300:
        return _credit_cache["value"]
    month = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m")
    s = modal.Workspace.from_context().billing.summary()
    applied = -float(s.adjustments.get("Credits", 0))
    overage = max(0.0, float(s.billed_cost) - float(s.adjustments.get("Plan Cost", 0)))
    observed = overage > 0 and applied > 0
    credit = applied if observed else MONTHLY_CREDIT_USD
    spent = applied + overage
    value = {"credit_usd": round(credit, 2), "spent_usd": round(spent, 2), "left_usd": round(credit - spent, 2), "month": month,
             "metered_usd": round(float(s.metered_cost), 2), "billed_usd": round(float(s.billed_cost), 2),
             "credit_source": "observed" if observed else "assumed"}
    _credit_cache.update(at=time.time(), value=value)
    return value


# The env step goes before with_voices: Modal refuses build steps after add_local_* files.
web_image = with_voices(
    modal.Image.debian_slim(python_version="3.11").pip_install("fastapi[standard]").env({"VF_MONTHLY_CREDIT_USD": str(MONTHLY_CREDIT_USD)})
)


@app.function(image=web_image, max_containers=2, scaledown_window=60)
@modal.asgi_app(requires_proxy_auth=True)
def web():
    from fastapi import FastAPI, HTTPException

    api = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    voices = json.loads(Path("/voices/tts-voices.json").read_text(encoding="utf-8"))["voices"]
    known = {v["id"] for v in voices}

    @api.get("/credit")
    def credit():
        try:
            return credit_left()
        except Exception as e:  # noqa: BLE001 - the dashboard skips an account whose credit is unknown
            raise HTTPException(503, f"could not read the billing report: {type(e).__name__}: {e}"[:300]) from e

    @api.get("/health")
    def health():
        return {"ok": True, "app": APP_NAME, "voices": sorted(known)}

    @api.post("/jobs")
    def submit(job: dict):
        segs = job.get("segments")
        if job.get("voice") not in known:
            raise HTTPException(400, f"unknown voice {job.get('voice')}")
        if not isinstance(segs, list) or not segs or not all(isinstance(s, dict) and str(s.get("text", "")).strip() for s in segs):
            raise HTTPException(400, "segments must be a non-empty list of {text, style?, pause?}")
        up = job.get("upload") or {}
        if not all(str(up.get(k, "")).startswith("https://") for k in ("audio", "words", "fail")):
            raise HTTPException(400, "upload.audio, upload.words and upload.fail must be https links")
        call = run_job.spawn(job)
        return {"call_id": call.object_id}

    @api.get("/jobs/{call_id}")
    def status(call_id: str):
        try:
            res = modal.FunctionCall.from_id(call_id).get(timeout=0)
        except TimeoutError:
            return {"status": "running"}
        except Exception as e:  # noqa: BLE001
            if "not found" in str(e).lower():
                raise HTTPException(404, "unknown job") from e
            return {"status": "failed", "error": f"{type(e).__name__}: {e}"[:500]}
        return res

    return api


@app.local_entrypoint()
def main(voice: str = "en-f", text: str = "", out: str = "vf-tts-test.wav"):
    """Render one test line without the Worker: modal run services/tts/app.py --voice de-d --text 'Hallo!'"""
    text = text or ("Hallo! Das ist ein kurzer Test der Stimme." if voice.startswith("de") else "Hi! This is a short test of the voice.")
    res = ENGINES[voice]().render.remote([{"text": text, "pause": 0}])
    Path(out).write_bytes(res["wavs"][0])
    print(f"wrote {out} ({res['sr']} Hz)")


@app.local_entrypoint()
def try_job(voice: str = "en-f", text_file: str = "", out: str = "vf-tts-job"):
    """Whole job (render, pauses, word timing, MP3) without the Worker. One segment per line of text_file;
    a line may be 'style | text | pause'.  modal run app.py::try_job --voice en-d --text-file script.txt"""
    lang = "de" if voice.startswith("de") else "en"
    segs = []
    for line in Path(text_file).read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        parts = [p.strip() for p in line.split("|")]
        if len(parts) == 3:
            segs.append({"style": parts[0], "text": parts[1], "pause": float(parts[2] or 0.25)})
        else:
            segs.append({"text": parts[0], "pause": 0.25})
    res = preview_job.remote(voice, lang, segs)
    Path(f"{out}.mp3").write_bytes(res["mp3"])
    Path(f"{out}.words.json").write_text(json.dumps(res["words"], ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {out}.mp3 ({res['words']['duration']} s, {len(res['words']['words'])} words, plausible {res['words']['plausible_share']:.0%})")
