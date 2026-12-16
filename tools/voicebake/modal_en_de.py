"""English + German local TTS bake-off on Modal: every finalist from
docs/research/sound-library/reports/Local TTS English German.md, each in its own image.

    uvx modal run tools/voicebake/modal_en_de.py --en D:/voice-bakeoff/en-octopus --de D:/voice-bakeoff/de-octopus
    uvx modal run tools/voicebake/modal_en_de.py ... --only qwen,kokoro      # subset
    uvx modal run tools/voicebake/modal_en_de.py ... --skip-tts              # only transcribe

Each folder needs script.txt. Takes go to <dir>/audio/<id>.wav and <dir>/takes.jsonl (engine "local"); takes already
present are skipped. Phase 1 makes two reference voices for the cloning models: Qwen3 preset Ryan (EN, Apache-2.0)
and Piper Thorsten CC0 (DE). Phase 2 runs every model. Phase 3 transcribes every take with faster-whisper large-v3
into <dir>/stt.jsonl. Weights are cached in the Modal volume `tts-cache`.

Only licences that allow monetised use without attribution or contact are included (see the report).
"""

from __future__ import annotations

import io
import json
import os
import time
from pathlib import Path

import modal

app = modal.App("voicebake-en-de")
cache = modal.Volume.from_name("tts-cache", create_if_missing=True)
ENV = {"HF_HOME": "/cache/hf", "TORCH_HOME": "/cache/torch", "TOKENIZERS_PARALLELISM": "false",
       "HF_HUB_DISABLE_PROGRESS_BARS": "1"}
VOL = {"/cache": cache}


# Only the selected models are registered, so one failing image build cannot stop the others:
#   VB_ONLY=qwen,kokoro uvx modal run ...   (unset = all models)
_SEL = os.environ.get("VB_ONLY")


def model_fn(name: str, **kw):
    def wrap(f):
        if _SEL is None or name in _SEL.split(","):
            return app.function(**kw)(f)
        return f
    return wrap

REF_EN_TEXT = "Okay, listen to this. You will not believe what I found out today. It is honestly kind of amazing!"
REF_DE_TEXT = "Also, hör mal zu. Du wirst nicht glauben, was ich heute herausgefunden habe. Das ist echt unglaublich!"
ENERGY = "Energetic, upbeat social-media narrator. Fast pace, excited and playful, with clear emotional swings."


def base(py: str = "3.11", apt: tuple = ()) -> modal.Image:
    return modal.Image.debian_slim(python_version=py).apt_install("git", "ffmpeg", "libsndfile1", *apt).env(ENV)


def wav_bytes(audio, sr: int) -> bytes:
    import numpy as np
    import soundfile as sf

    a = np.asarray(audio, dtype="float32").squeeze()
    buf = io.BytesIO()
    sf.write(buf, a, sr, format="WAV", subtype="PCM_16")
    return buf.getvalue()


def lines(text: str) -> list[str]:
    return [l.strip() for l in text.splitlines() if l.strip()]


def joined(chunks: list, sr: int, gap: float = 0.18):
    import numpy as np

    sil = np.zeros(int(sr * gap), dtype="float32")
    out = []
    for c in chunks:
        out += [np.asarray(c, dtype="float32").squeeze(), sil]
    return np.concatenate(out[:-1]) if out else np.zeros(1, dtype="float32")


class Takes:
    """Collect takes and errors inside a container; one failing take never loses the others."""

    def __init__(self, skip: list[str]):
        self.skip, self.out, self.errors = set(skip), {}, {}

    def want(self, tid: str) -> bool:
        return tid not in self.skip

    def run(self, tid: str, lang: str, label: str, fn) -> None:
        if not self.want(tid):
            return
        t0 = time.time()
        try:
            audio, sr = fn()
            self.out[tid] = {"wav": wav_bytes(audio, sr), "lang": lang, "label": label, "seconds": time.time() - t0}
            print(f"ok {tid} {time.time() - t0:.1f}s", flush=True)
        except Exception as e:  # noqa: BLE001 - report every failure, keep going
            import traceback

            self.errors[tid] = f"{type(e).__name__}: {e}"[:800]
            traceback.print_exc()

    def result(self) -> dict:
        cache.commit()
        return {"takes": self.out, "errors": self.errors}


def ref_file(refs: dict, lang: str) -> str:
    p = f"/tmp/ref_{lang}.wav"
    Path(p).write_bytes(refs[lang])
    return p


# ------------------------------------------------------------------ expressive re-takes (emotion per line, pauses, tags)
TAG_STYLE = {"[laugh]": "laughing while speaking", "[chuckle]": "ending with a small chuckle",
             "[sigh]": "starting with a sigh", "[gasp]": "starting with a gasp of surprise"}


def strip_tags(text: str) -> tuple[str, list[str]]:
    found = [t for t in TAG_STYLE if t in text]
    for t in found:
        text = text.replace(t, "")
    return " ".join(text.split()), found


def render_segments(segs: list, gen, sr: int):
    """segs: [{style, intensity, text, pause}]; gen(seg) -> audio array. Pauses are real silence."""
    import numpy as np

    out = []
    for seg in segs:
        out += [np.asarray(gen(seg), dtype="float32").squeeze(), np.zeros(int(sr * seg["pause"]), dtype="float32")]
    return np.concatenate(out)


def trimmed_ref(wav: bytes, name: str, seconds: float = 9.0) -> str:
    """First seconds of an earlier take, used as the voice to keep (the take the listener liked)."""
    import soundfile as sf

    a, sr = sf.read(io.BytesIO(wav), dtype="float32")
    p = f"/tmp/{name}.wav"
    sf.write(p, a[: int(sr * seconds)], sr)
    return p


# ------------------------------------------------------------------ Qwen3-TTS (Apache-2.0)
qwen_image = base(apt=("sox",)).pip_install("qwen-tts==0.1.1", "torch", "torchaudio", "soundfile")


def _qwen(repo: str):
    import torch
    from qwen_tts import Qwen3TTSModel

    return Qwen3TTSModel.from_pretrained(repo, device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa")


@app.function(image=qwen_image, gpu="L4", volumes=VOL, timeout=3600)
def make_ref_en() -> bytes:
    m = _qwen("Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice")
    wavs, sr = m.generate_custom_voice(text=REF_EN_TEXT, language="English", speaker="Ryan", instruct=ENERGY)
    cache.commit()
    return wav_bytes(wavs[0], sr)


@model_fn("qwen", image=qwen_image, gpu="L4", volumes=VOL, timeout=3600)
def qwen(texts: dict, refs: dict, skip: list) -> dict:
    import soundfile as sf

    t = Takes(skip)
    cv = _qwen("Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice")
    for lang, language in (("en", "English"), ("de", "German")):
        for spk in ("Ryan", "Aiden"):
            def go(spk=spk, lang=lang, language=language):
                wavs, sr = cv.generate_custom_voice(text=texts[lang], language=language, speaker=spk, instruct=ENERGY)
                return wavs[0], sr
            t.run(f"qwen3-{spk.lower()}-{lang}", lang, f"Qwen3-TTS 1.7B CustomVoice, {spk} + energetic instruct", go)
    if texts.get("expr_de"):
        def qline(seg):
            text, tags = strip_tags(seg["text"])
            how = ", ".join([seg["style"], *(TAG_STYLE[x] for x in tags)])
            wavs, _ = cv.generate_custom_voice(text=text, language="German", speaker="Ryan",
                                               instruct=f"Energetic German narrator of a fun short video. This line: {how}.")
            return wavs[0]

        t.run("qwen3-ryan-expressive-de", "de", "Qwen3-TTS Ryan (take L voice) + emotion instruction per line, laughs/sighs described, pauses",
              lambda: (render_segments(texts["expr_de"], qline, 24000), 24000))
    del cv
    b = _qwen("Qwen/Qwen3-TTS-12Hz-1.7B-Base")
    for lang, language, rt in (("en", "English", REF_EN_TEXT), ("de", "German", REF_DE_TEXT)):
        a, sr0 = sf.read(ref_file(refs, lang))

        def go(lang=lang, language=language, rt=rt, a=a, sr0=sr0):
            wavs, sr = b.generate_voice_clone(text=texts[lang], language=language, ref_audio=(a, sr0), ref_text=rt)
            return wavs[0], sr
        t.run(f"qwen3-clone-{lang}", lang, "Qwen3-TTS 1.7B Base, clone of the reference voice", go)
    return t.result()


# ------------------------------------------------------------------ Piper Thorsten CC0 (German reference + take)
piper_image = base().pip_install("piper-tts==1.9.0", "huggingface_hub", "soundfile", "numpy")


def _piper():
    from huggingface_hub import hf_hub_download

    try:
        from piper_tts import PiperVoice
    except ImportError:
        from piper import PiperVoice
    repo, rev = "Thorsten-Voice/Piper-Thorsten-CC0", "9beb8542b91ec176ad58adbf9f6085f96b6caa17"
    onnx = hf_hub_download(repo, "onnx/de_DE-thorsten_cc0-medium.onnx", revision=rev)
    hf_hub_download(repo, "onnx/de_DE-thorsten_cc0-medium.onnx.json", revision=rev)
    return PiperVoice.load(onnx)


def _piper_say(voice, text: str, length_scale: float = 1.0):
    import wave

    try:
        from piper_tts import SynthesisConfig
    except ImportError:
        from piper import SynthesisConfig
    import soundfile as sf

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        voice.synthesize_wav(text, wf, syn_config=SynthesisConfig(length_scale=length_scale, sentence_silence=0.15))
    buf.seek(0)
    return sf.read(buf)


@app.function(image=piper_image, volumes=VOL, timeout=1800, cpu=4)
def make_ref_de() -> bytes:
    a, sr = _piper_say(_piper(), REF_DE_TEXT, 0.9)
    cache.commit()
    return wav_bytes(a, sr)


@model_fn("piper", image=piper_image, volumes=VOL, timeout=1800, cpu=4)
def piper(texts: dict, refs: dict, skip: list) -> dict:
    t = Takes(skip)
    v = _piper()
    t.run("piper-thorsten-de", "de", "Piper Thorsten CC0 (control, no emotion)", lambda: _piper_say(v, texts["de"], 0.9))
    return t.result()


# ------------------------------------------------------------------ Ming-3.0-tts-0.5B (MIT)
MING_SHA = "c88c023ea6ccc08fd1e7a1d289cb6246c21deff1"
ming_image = (base(apt=("build-essential", "python3-dev"))
              .run_commands(f"git clone https://github.com/inclusionAI/Ming-3.0-tts.git /opt/ming && cd /opt/ming && git checkout {MING_SHA}",
                            "pip install -r /opt/ming/requirements.txt",
                            "pip install pynini==2.1.6 || true"))


@model_fn("ming", image=ming_image, gpu="L4", volumes=VOL, timeout=3600)
def ming(texts: dict, refs: dict, skip: list) -> dict:
    import os
    import sys

    import soundfile as sf

    os.chdir("/opt/ming")
    sys.path.insert(0, "/opt/ming")
    from ming_tts import MingTTS

    try:
        import pynini  # noqa: F401
        tn = True
    except Exception:
        tn = False
    m = MingTTS("inclusionAI/Ming-3.0-tts-0.5B", text_normalization=tn)
    t = Takes(skip)

    def say(**kw):
        out = f"/tmp/ming_{time.time_ns()}.wav"
        m.synthesize(output_path=out, **kw)
        return sf.read(out)

    for ip in ("US_Emma", "UK_George"):
        t.run(f"ming-{ip.lower().replace('_', '-')}-en", "en", f"Ming-3.0-tts 0.5B, built-in {ip}",
              lambda ip=ip: say(task="IP", text=texts["en"], controls={"ip": ip}, use_zero_spk_emb=True))
    t.run("ming-freeform-en", "en", "Ming-3.0-tts 0.5B, free-form energetic instruction",
          lambda: say(task="FREEFORM", text=texts["en"], instruction=ENERGY, use_zero_spk_emb=True))
    t.run("ming-clone-en", "en", "Ming-3.0-tts 0.5B, clone of the reference voice",
          lambda: say(task="TTS", language_id="English", text=texts["en"], prompt_wav_path=ref_file(refs, "en"),
                      prompt_text=REF_EN_TEXT, use_spk_emb=True))
    t.run("ming-clone-de", "de", "Ming-3.0-tts 0.5B, German, clone of the reference voice",
          lambda: say(task="MULTILINGUAL", language_id="de", text=texts["de"], prompt_wav_path=ref_file(refs, "de"),
                      prompt_text=REF_DE_TEXT, use_spk_emb=True))
    if texts.get("expr_de"):
        ming_tags = {"[laugh]": "[Laughter]", "[chuckle]": "[Laughter]", "[sigh]": "[Sigh]", "[gasp]": "[Breathing]"}
        rate = {}

        def mline(seg, tags: bool):
            text = seg["text"]
            for k, v in ming_tags.items():
                text = text.replace(k, v if tags else "")
            a, sr = say(task="MULTILINGUAL", language_id="de", text=" ".join(text.split()),
                        prompt_wav_path=ref_file(refs, "de"), prompt_text=REF_DE_TEXT, use_spk_emb=True)
            rate["sr"] = sr
            return a

        for tid, tags, label in (("ming-expressive-tags-de", True, "Ming-3.0 (take D voice) + [Laughter]/[Sigh]/[Breathing] tags, pauses"),
                                 ("ming-expressive-de", False, "Ming-3.0 (take D voice), line by line with pauses, no tags")):
            def go(tags=tags):
                first = mline(texts["expr_de"][0], tags)  # learn the sample rate before laying out silences
                rest = render_segments(texts["expr_de"][1:], lambda seg: mline(seg, tags), rate["sr"])
                import numpy as np
                return np.concatenate([first, np.zeros(int(rate["sr"] * texts["expr_de"][0]["pause"]), dtype="float32"),
                                       rest]), rate["sr"]
            t.run(tid, "de", label, go)
    return t.result()


# ------------------------------------------------------------------ VoxCPM2 (Apache-2.0)
vox_image = base(apt=("build-essential",)).pip_install("voxcpm==2.0.3", "soundfile")


@model_fn("voxcpm", image=vox_image, gpu="L4", volumes=VOL, timeout=3600)
def voxcpm(texts: dict, refs: dict, skip: list) -> dict:
    from voxcpm import VoxCPM

    try:
        m = VoxCPM.from_pretrained("openbmb/VoxCPM2", load_denoiser=False, optimize=False)
    except TypeError:
        m = VoxCPM.from_pretrained("openbmb/VoxCPM2", load_denoiser=False)
    sr = m.tts_model.sample_rate
    t = Takes(skip)
    design = {"en": "(energetic young American male narrator, fast pace, excited and playful)",
              "de": "(energetic young German male narrator, fast pace, excited and playful)"}
    for lang in ("en", "de"):
        t.run(f"voxcpm2-design-{lang}", lang, "VoxCPM2, voice design prompt",
              lambda lang=lang: (m.generate(text=design[lang] + texts[lang], cfg_value=2.0, inference_timesteps=10), sr))
        t.run(f"voxcpm2-clone-{lang}", lang, "VoxCPM2, clone of the reference voice + faster, excited style",
              lambda lang=lang: (m.generate(text="(slightly faster, excited tone)" + texts[lang],
                                            reference_wav_path=ref_file(refs, lang), cfg_value=2.0,
                                            inference_timesteps=10), sr))
    if texts.get("expr_en") and refs.get("voice_D"):
        ref_d = trimmed_ref(refs["voice_D"], "voice_D")

        def vox(seg):
            text, tags = strip_tags(seg["text"])
            style = ", ".join([seg["style"], *(TAG_STYLE[x] for x in tags)])
            return m.generate(text=f"({style}){text}", reference_wav_path=ref_d, cfg_value=2.0, inference_timesteps=10)

        t.run("voxcpm2-expressive-en", "en", "VoxCPM2, voice of take D + emotion per line, laughs/sighs as style, pauses",
              lambda: (render_segments(texts["expr_en"], vox, sr), sr))
        steady = "(calm, warm and curious documentary narrator, steady even tone, never shouting)"
        t.run("voxcpm2-steady-en", "en", "VoxCPM2, take-D voice, one steady style, whole script in one call",
              lambda: (m.generate(text=steady + " ".join(texts["en"].split()), reference_wav_path=ref_d,
                                  cfg_value=2.0, inference_timesteps=10), sr))
        if texts.get("steady_en"):
            t.run("voxcpm2-accent-en", "en", "VoxCPM2, take-D voice, steady tone with 2 accent lines, script pauses",
                  lambda: (render_segments(texts["steady_en"], vox, sr), sr))
        t.run("voxcpm2-steady-lines-en", "en", "VoxCPM2, take-D voice, same steady style every line, script pauses",
              lambda: (render_segments(texts["expr_en"], lambda seg: m.generate(
                  text=steady + strip_tags(seg["text"])[0], reference_wav_path=ref_d, cfg_value=2.0,
                  inference_timesteps=10), sr), sr))
    return t.result()


# ------------------------------------------------------------------ Chatterbox (MIT, Perth watermark)
CB_SHA = "ab55923c27757c90cfcc407baa57dc25a7d25217"
cb_image = base().pip_install(f"git+https://github.com/resemble-ai/chatterbox.git@{CB_SHA}", "soundfile")


@model_fn("chatterbox", image=cb_image, gpu="L4", volumes=VOL, timeout=3600)
def chatterbox(texts: dict, refs: dict, skip: list) -> dict:
    t = Takes(skip)
    if any(t.want(x) for x in ("chatterbox-turbo-en", "chatterbox-turbo-tags-en")):
        from chatterbox.tts_turbo import ChatterboxTurboTTS

        tb = ChatterboxTurboTTS.from_pretrained(device="cuda")
        tagged = texts["en"].replace("Meet the octopus!", "[gasp] Meet the octopus!").replace(
            "Life really isn't fair.", "[chuckle] Life really isn't fair.")
        t.run("chatterbox-turbo-en", "en", "Chatterbox Turbo, default voice",
              lambda: (joined([tb.generate(l).cpu().numpy() for l in lines(texts["en"])], tb.sr), tb.sr))
        t.run("chatterbox-turbo-tags-en", "en", "Chatterbox Turbo, default voice + [gasp]/[chuckle] tags",
              lambda: (joined([tb.generate(l).cpu().numpy() for l in lines(tagged)], tb.sr), tb.sr))
        del tb
    if t.want("chatterbox-en"):
        from chatterbox.tts import ChatterboxTTS

        en = ChatterboxTTS.from_pretrained(device="cuda")
        t.run("chatterbox-en", "en", "Chatterbox (original), exaggeration 0.7, cfg 0.3",
              lambda: (joined([en.generate(l, exaggeration=0.7, cfg_weight=0.3).cpu().numpy()
                               for l in lines(texts["en"])], en.sr), en.sr))
        del en
    if texts.get("expr_en") and any(t.want(x) for x in ("chatterbox-expressive-en", "chatterbox-turbo-voiceF-tags-en", "chatterbox-steady-en", "chatterbox-accent-en")):
        from chatterbox.tts import ChatterboxTTS
        from chatterbox.tts_turbo import ChatterboxTurboTTS

        en = ChatterboxTTS.from_pretrained(device="cuda")

        def orig(seg):  # emotion strength per line; the original model has no laugh/sigh tags
            x = seg["intensity"]
            return en.generate(strip_tags(seg["text"])[0], exaggeration=0.35 + 0.75 * x,
                               cfg_weight=0.5 - 0.25 * x).cpu().numpy()

        t.run("chatterbox-expressive-en", "en", "Chatterbox original (take F voice) + emotion strength per line, pauses",
              lambda: (render_segments(texts["expr_en"], orig, en.sr), en.sr))
        if texts.get("steady_en"):
            t.run("chatterbox-accent-en", "en", "Chatterbox original (take F voice), steady strength with 2 accent lines, pauses",
                  lambda: (render_segments(texts["steady_en"], orig, en.sr), en.sr))
        t.run("chatterbox-steady-en", "en", "Chatterbox original (take F voice), same emotion strength 0.5 every line, pauses",
              lambda: (render_segments(texts["expr_en"], lambda seg: en.generate(
                  strip_tags(seg["text"])[0], exaggeration=0.5, cfg_weight=0.45).cpu().numpy(), en.sr), en.sr))
        if refs.get("voice_F"):
            tb = ChatterboxTurboTTS.from_pretrained(device="cuda")
            ref_f = trimmed_ref(refs["voice_F"], "voice_F")
            t.run("chatterbox-turbo-voiceF-tags-en", "en",
                  "Chatterbox Turbo cloning take F's voice + real [laugh]/[chuckle]/[sigh]/[gasp] tags, pauses",
                  lambda: (render_segments(texts["expr_en"], lambda seg: tb.generate(
                      seg["text"], audio_prompt_path=ref_f).cpu().numpy(), tb.sr), tb.sr))
        del en
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS

    mtl = ChatterboxMultilingualTTS.from_pretrained(device="cuda", t3_model="v3")
    t.run("chatterbox-v3-de", "de", "Chatterbox Multilingual v3, German, exaggeration 0.7, cfg 0.3",
          lambda: (joined([mtl.generate(l, language_id="de", exaggeration=0.7, cfg_weight=0.3).cpu().numpy()
                           for l in lines(texts["de"])], mtl.sr), mtl.sr))
    t.run("chatterbox-v3-clone-de", "de", "Chatterbox Multilingual v3, German, clone of the reference voice",
          lambda: (joined([mtl.generate(l, language_id="de", audio_prompt_path=ref_file(refs, "de"),
                                        exaggeration=0.7, cfg_weight=0.3).cpu().numpy()
                           for l in lines(texts["de"])], mtl.sr), mtl.sr))
    return t.result()


# ------------------------------------------------------------------ Kokoro-82M (Apache-2.0), pinned weights
kokoro_image = (base(apt=("espeak-ng",)).pip_install("kokoro==0.9.4", "soundfile", "huggingface_hub")
                .run_commands("python -m spacy download en_core_web_sm"))


@model_fn("kokoro", image=kokoro_image, gpu="L4", volumes=VOL, timeout=1800)
def kokoro(texts: dict, refs: dict, skip: list) -> dict:
    import numpy as np
    from huggingface_hub import hf_hub_download
    from kokoro import KModel, KPipeline

    repo = "hexgrad/Kokoro-82M"
    rev_model, rev_voices = "41e5892b9d8b43e56fc560f892312a328a410973", "f3ff3571791e39611d31c381e3a41a3af07b4987"
    km = KModel(repo_id=repo, config=hf_hub_download(repo, "config.json", revision=rev_model),
                model=hf_hub_download(repo, "kokoro-v1_0.pth", revision=rev_model)).to("cuda").eval()
    pipe = KPipeline(lang_code="a", repo_id=repo, model=km)
    t = Takes(skip)
    for v in ("af_bella", "am_puck"):
        vp = hf_hub_download(repo, f"voices/{v}.pt", revision=rev_voices)
        t.run(f"kokoro-{v}-en", "en", f"Kokoro-82M {v} (control, no emotion)",
              lambda vp=vp: (np.concatenate([a for _, _, a in pipe(texts["en"], voice=vp, speed=1.1)]), 24000))
    return t.result()


# ------------------------------------------------------------------ Thorsten Kokoro (German, Apache-2.0)
tk_image = (base(apt=("espeak-ng",))
            .pip_install("huggingface_hub", "soundfile", "numpy", "torch")
            .pip_install("git+https://github.com/semidark/misaki.git@6d252a2e02f3b030f22f56686f1a73786c16ffc8")
            .pip_install("git+https://github.com/semidark/kokoro.git@b96fef95e6a746495f92443fac7c688f90fc57fc"))


@model_fn("thorsten_kokoro", image=tk_image, gpu="L4", volumes=VOL, timeout=1800)
def thorsten_kokoro(texts: dict, refs: dict, skip: list) -> dict:
    import numpy as np
    import torch
    from huggingface_hub import hf_hub_download
    from kokoro import KModel, KPipeline

    repo, rev = "Thorsten-Voice/Kokoro", "734e593d320a3d876bede7020f773dfd481a0cc7"
    cfg = hf_hub_download(repo, "config.json", revision=rev)
    t = Takes(skip)
    for tag, mfile, vfile in (("ep5", "model.pth", "voices/thorsten.pt"), ("ep10", "model_ep10.pth", "voices/thorsten_ep10.pt")):
        if not t.want(f"thorsten-kokoro-{tag}-de"):
            continue
        km = KModel(repo_id="hexgrad/Kokoro-82M", config=cfg, model=hf_hub_download(repo, mfile, revision=rev)).to("cuda").eval()
        pipe = KPipeline(lang_code="d", repo_id="hexgrad/Kokoro-82M", model=km)
        g2p = pipe.g2p
        pipe.g2p = lambda text, g2p=g2p: (lambda ps, tok: (ps.replace("ʏ", "y"), tok))(*g2p(text))
        voice = torch.load(hf_hub_download(repo, vfile, revision=rev), map_location="cpu", weights_only=True)
        t.run(f"thorsten-kokoro-{tag}-de", "de", f"Thorsten Kokoro German, {tag} (control)",
              lambda pipe=pipe, voice=voice: (np.concatenate([a for _, _, a in pipe(texts["de"], voice=voice, speed=1.0)]), 24000))
    return t.result()


# ------------------------------------------------------------------ KugelAudio-0-Open (MIT, AudioSeal watermark), 7B
KUGEL_SHA = "64c75284a4bbeaafc470e85dc9dcdc94fdcb6065"
kugel_image = base().pip_install("torch==2.9.1", "transformers==4.57.3", "setuptools", "soundfile",
                                 f"git+https://github.com/Kugelaudio/kugelaudio-open.git@{KUGEL_SHA}")


@model_fn("kugel", image=kugel_image, gpu="L40S", volumes=VOL, timeout=3600)
def kugel(texts: dict, refs: dict, skip: list) -> dict:
    import soundfile as sf
    import torch
    from kugelaudio_open import KugelAudioForConditionalGenerationInference, KugelAudioProcessor

    m = KugelAudioForConditionalGenerationInference.from_pretrained("kugelaudio/kugelaudio-0-open",
                                                                    torch_dtype=torch.bfloat16).to("cuda").eval()
    m.model.strip_encoders()
    proc = KugelAudioProcessor.from_pretrained("kugelaudio/kugelaudio-0-open")
    t = Takes(skip)

    def say(text, voice):
        chunks = []
        for l in lines(text):
            inp = proc(text=l, voice=voice, return_tensors="pt")
            inp = {k: v.to("cuda") if isinstance(v, torch.Tensor) else v for k, v in inp.items()}
            with torch.no_grad():
                out = m.generate(**inp, cfg_scale=3.0)
            p = f"/tmp/kugel_{time.time_ns()}.wav"
            proc.save_audio(out.speech_outputs[0], p)
            a, sr = sf.read(p)
            chunks.append(a)
        return joined(chunks, sr), sr

    for voice, lang in (("default", "de"), ("clear", "de"), ("english_male", "en"), ("english_female", "en")):
        t.run(f"kugel-{voice.replace('_', '-')}-{lang}", lang, f"KugelAudio-0-Open 7B, voice {voice}",
              lambda voice=voice, lang=lang: say(texts[lang], voice))
    return t.result()


# ------------------------------------------------------------------ CosyVoice 3 (Apache-2.0), zero-shot only
COSY_SHA = "074ca6dc9e80a2f424f1f74b48bdd7d3fea531cc"
cosy_image = (base(py="3.11", apt=("sox", "libsox-dev", "build-essential"))
              .run_commands(f"git clone --recursive https://github.com/FunAudioLLM/CosyVoice.git /opt/cosy && cd /opt/cosy && git checkout {COSY_SHA} && git submodule update --init --recursive",
                            "cd /opt/cosy && grep -viE '^(tensorrt|deepspeed|onnxruntime-gpu|--extra-index)' requirements.txt > req.txt",
                            "pip install torch==2.3.1 torchaudio==2.3.1 --index-url https://download.pytorch.org/whl/cu121",
                            "echo 'setuptools<81' > /tmp/c.txt && cd /opt/cosy && PIP_CONSTRAINT=/tmp/c.txt pip install -r req.txt onnxruntime-gpu==1.18.0 huggingface_hub"))


@model_fn("cosyvoice", image=cosy_image, gpu="L4", volumes=VOL, timeout=3600)
def cosyvoice(texts: dict, refs: dict, skip: list) -> dict:
    import os
    import sys

    import torch
    from huggingface_hub import snapshot_download

    os.chdir("/opt/cosy")
    sys.path[:0] = ["/opt/cosy", "/opt/cosy/third_party/Matcha-TTS"]
    from cosyvoice.cli.cosyvoice import AutoModel

    d = snapshot_download("FunAudioLLM/Fun-CosyVoice3-0.5B-2512", local_dir="/cache/cosyvoice3")
    cv = AutoModel(model_dir=d)
    t = Takes(skip)
    pre = "You are a helpful assistant.<|endofprompt|>"
    for lang, rt in (("en", REF_EN_TEXT), ("de", REF_DE_TEXT)):
        ref = ref_file(refs, lang)
        t.run(f"cosyvoice3-clone-{lang}", lang, "CosyVoice 3, clone of the reference voice",
              lambda lang=lang, rt=rt, ref=ref: (torch.cat([j["tts_speech"] for j in cv.inference_zero_shot(
                  texts[lang], pre + rt, ref, stream=False)], dim=1).numpy(), cv.sample_rate))
        t.run(f"cosyvoice3-happy-{lang}", lang, "CosyVoice 3, clone + 'very happy' instruct",
              lambda lang=lang, ref=ref: (torch.cat([j["tts_speech"] for j in cv.inference_instruct2(
                  texts[lang], "You are a helpful assistant. 请非常开心地说一句话。<|endofprompt|>", ref, stream=False)], dim=1).numpy(),
                  cv.sample_rate))
    return t.result()


# ------------------------------------------------------------------ ZONOS3-Mini (Apache-2.0), plain-PyTorch reference path
ZONOS_SHA = "77a3bafdeb2eb2b99d1c15d2bf3339b6062bfc74"
zonos_image = (base(py="3.12", apt=("build-essential",)).pip_install("uv", "huggingface_hub", "soundfile", "numpy")
               .run_commands(f"git clone --recurse-submodules https://github.com/Zyphra/ZONOS3-Mini.git /opt/zonos && cd /opt/zonos && git checkout {ZONOS_SHA} && git submodule update --init --recursive",
                             "cd /opt/zonos && uv sync --frozen --package zonos3"))


@model_fn("zonos", image=zonos_image, gpu="L4", volumes=VOL, timeout=3600)
def zonos(texts: dict, refs: dict, skip: list) -> dict:
    import base64
    import subprocess

    import soundfile as sf
    from huggingface_hub import HfApi, hf_hub_download

    files = HfApi().list_repo_files("Zyphra/ZONOS3-Mini")
    def clip(lang_dir, name):
        f = next(x for x in files if x.startswith(f"gguf/voices/{lang_dir}/{name}") and x.endswith((".mp3", ".wav")))
        return hf_hub_download("Zyphra/ZONOS3-Mini", f)
    t = Takes(skip)

    def say(text, language, clip_path):
        chunks, sr = [], 44100
        for i, l in enumerate(lines(text)):
            req = {"text": l, "language": language, "seed": 42,
                   "speaker_audio_base64": base64.b64encode(Path(clip_path).read_bytes()).decode()}
            rp, op = f"/tmp/req_{i}.json", f"/tmp/z_{time.time_ns()}.wav"
            Path(rp).write_text(json.dumps(req))
            r = subprocess.run(["uv", "run", "--frozen", "--package", "zonos3", "python", "-m", "zonos3.reference",
                                "--model", "hf://Zyphra/ZONOS3-Mini/lm/zonos3_mini", "--request", rp, "-o", op,
                                "--device", "cuda", "--dtype", "bf16"], cwd="/opt/zonos", capture_output=True, text=True)
            if r.returncode != 0:
                raise RuntimeError(r.stderr[-1500:])
            a, sr = sf.read(op)
            chunks.append(a)
        return joined(chunks, sr), sr

    for name, lang_dir, lang, code in (("Jett", "English", "en", "en_us"), ("Savannah", "English", "en", "en_us"),
                                       ("Wolfgang", "German", "de", "de"), ("Liesel", "German", "de", "de")):
        t.run(f"zonos3-{name.lower()}-{lang}", lang, f"ZONOS3-Mini, default voice {name}",
              lambda name=name, lang_dir=lang_dir, lang=lang, code=code: say(texts[lang], code, clip(lang_dir, name)))
    return t.result()


# ------------------------------------------------------------------ transcription check
SITE = "/usr/local/lib/python3.11/site-packages/nvidia"
stt_image = (base().pip_install("faster-whisper", "nvidia-cublas-cu12", "nvidia-cudnn-cu12==9.*")
             .env({"LD_LIBRARY_PATH": f"{SITE}/cublas/lib:{SITE}/cudnn/lib"}))


@app.function(image=stt_image, gpu="L4", volumes=VOL, timeout=3600)
def transcribe(files: dict) -> dict:
    from faster_whisper import WhisperModel

    m = WhisperModel("large-v3", device="cuda", compute_type="float16", download_root="/cache/whisper")
    out = {}
    for key, (lang, data) in files.items():
        p = f"/tmp/{abs(hash(key))}.wav"
        Path(p).write_bytes(data)
        segs, _ = m.transcribe(p, language=lang, beam_size=5)
        out[key] = " ".join(s.text.strip() for s in segs)
    cache.commit()
    return out


FUNCS = {n: f for n, f in {"qwen": qwen, "piper": piper, "ming": ming, "voxcpm": voxcpm, "chatterbox": chatterbox,
                            "kokoro": kokoro, "thorsten_kokoro": thorsten_kokoro, "kugel": kugel,
                            "cosyvoice": cosyvoice, "zonos": zonos}.items() if isinstance(f, modal.Function)}


def _takes(d: Path) -> list[dict]:
    p = d / "takes.jsonl"
    return [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines() if l.strip()] if p.exists() else []


@app.local_entrypoint()
def main(en: str, de: str, only: str = "", skip_tts: bool = False, skip_stt: bool = False, refs_only: bool = False):
    dirs = {"en": Path(en), "de": Path(de)}
    texts = {k: (d / "script.txt").read_text(encoding="utf-8").strip() for k, d in dirs.items()}
    if not skip_tts:
        refdir = dirs["en"].parent / "refs"
        refdir.mkdir(exist_ok=True)
        refs = {}
        for lang, fn in (("en", make_ref_en), ("de", make_ref_de)):
            p = refdir / f"ref_{lang}.wav"
            if not p.exists():
                p.write_bytes(fn.remote())
            refs[lang] = p.read_bytes()
        if refs_only:
            return
        for lang, d in dirs.items():
          for fname, key in (("expressive.txt", f"expr_{lang}"), ("steady.txt", f"steady_{lang}")):
            expr = d / fname
            if expr.exists():
                segs = []
                for line in expr.read_text(encoding="utf-8").splitlines():
                    if line.strip() and not line.startswith("#"):
                        style, inten, text, pause = (x.strip() for x in line.split("|"))
                        segs.append({"style": style.removeprefix("ACCENT").strip(), "intensity": float(inten),
                                     "text": text, "pause": float(pause)})
                texts[key] = segs
            for key, tid in (("voice_D", "voxcpm2-design-en"), ("voice_F", "chatterbox-en")):
                # refs/voice_D.wav etc. pin the voices the listener picked (octopus takes D and F)
                pinned = refdir / f"{key}.wav"
                src = pinned if pinned.exists() else dirs["en"] / "audio" / f"{tid}.wav"
                if src.exists():
                    refs[key] = src.read_bytes()
        skip = sorted({t["id"] for d in dirs.values() for t in _takes(d)})
        names = only.split(",") if only else list(FUNCS)
        calls = {n: FUNCS[n].spawn(texts, refs, skip) for n in names}
        for name, call in calls.items():
            try:
                res = call.get()
            except Exception as e:  # noqa: BLE001
                print(f"FAIL {name}: {type(e).__name__}: {str(e)[:600]}")
                continue
            for tid, r in res["takes"].items():
                d = dirs[r["lang"]]
                (d / "audio").mkdir(exist_ok=True)
                (d / "audio" / f"{tid}.wav").write_bytes(r["wav"])
                take = {"id": tid, "engine": "local", "voice": tid, "label": r["label"], "model": name,
                        "text_variant": "plain", "file": f"audio/{tid}.wav", "chars": len(texts[r["lang"]]),
                        "usd_per_1m_chars": None, "seconds_to_render": r["seconds"]}
                with (d / "takes.jsonl").open("a", encoding="utf-8") as f:
                    f.write(json.dumps(take, ensure_ascii=False) + "\n")
                print(f"ok {tid}")
            for tid, err in res["errors"].items():
                print(f"FAIL {name} {tid}: {err}")
    if skip_stt:
        return
    files = {}
    for lang, d in dirs.items():
        done = set()
        if (d / "stt.jsonl").exists():
            done = {json.loads(l)["id"] for l in (d / "stt.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()}
        for t in _takes(d):
            if t["id"] not in done and (d / t["file"]).exists():
                files[f"{lang}|{t['id']}"] = (lang, (d / t["file"]).read_bytes())
    if files:
        res = transcribe.remote(files)
        for key, text in res.items():
            lang, tid = key.split("|", 1)
            with (dirs[lang] / "stt.jsonl").open("a", encoding="utf-8") as f:
                f.write(json.dumps({"id": tid, "text": text}, ensure_ascii=False) + "\n")
        print(f"transcribed {len(res)} takes")
