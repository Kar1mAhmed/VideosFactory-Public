"""VideosFactory footage service on Modal: stills and moving takes on open models, for any generated-footage style.

Deployed unchanged to every Modal workspace in the pool, next to the voice service (see deploy.py). The dashboard
Worker sends a job to POST /jobs; the job generates every file and uploads it back to the Worker through the
signed link in the job, then reports done (or the failure). Nothing waits on an open connection.

    POST /jobs        stills: {job, kind: "stills", model?: "flux" | "zimage", items: [{name, prompt, seed}],
                               upload: {put, done, fail}}
                      takes:  {job, kind: "takes", takes: [{name, still, prompts, seed, motion?: "calm" | "action"}],
                               frames?, steps?, upload: {put, done, fail}}
                      -> {"call_id": ...}
    GET  /jobs/{id}   -> {"status": "running" | "done" | "failed", "error"?}
    GET  /health      -> {"ok": true, "app": "vf-footage"}

`upload.put` contains __FILE__, replaced by each output's file name. `still` is a signed https link to the still
the take starts from. Proxy auth as the voice service: the same workspace token works for both apps.

Models, chosen in a side-by-side bake-off on 2026-12-11 (reels-render docs/bench-2026-12/results.md):
  stills "flux"    FLUX 3 Image Klein (black-forest-labs/flux-3-image-klein, FLUX Kommunity licence: free for
                   commercial use under $5M revenue), 896x1600, 16 steps, about 6 s on an H100. Follows counts,
                   3D and style prompts far better than Z-Image.
  stills "zimage"  Z-Image Turbo (Apache 2.0), 896x1600, 9 steps, 3-4 s. The default when a job names no model,
                   so an older Worker keeps its look (Dark Dream was approved on it).
  takes "calm"     Wan 2.2 TI2V-5B (Apache 2.0), 704x1280, 121 frames at 24 fps, 40 steps, with TF32, FlashAttention 3
                   and MagCache (threshold 0.12): about 50 s a clip on an H100 instead of 130 s, same look. Every
                   prompt gets STEADY and NEG_TAKE: a steady camera on a nearly still subject. The default.
  takes "action"   Wan 2.2 I2V-A14B (Apache 2.0) with the lightx2v 4-step distill LoRAs fused in, 720x1280, 81 frames
                   at 16 fps, about 55 s a clip on an H200. Prompts as written, no STEADY: doors open, hands move,
                   people walk. The only tested model that performs real actions.
A take with several prompts is one continuous shot: clip k+1 starts on the last frame of clip k.
"""

from __future__ import annotations

import io
import os
import time
from pathlib import Path

import modal

APP_NAME = "vf-footage"
app = modal.App(APP_NAME)
weights = modal.Volume.from_name("vf-footage-weights", create_if_missing=True)
VOL = {"/weights": weights}
ZIMAGE = "Tongyi-MAI/Z-Image-Turbo"
WAN = "Wan-AI/Wan2.2-TI2V-5B-Diffusers"
KLEIN = "black-forest-labs/flux-3-image-klein"
A14B = "Wan-AI/Wan2.2-I2V-A14B-Diffusers"
FA3 = "kernels-community/flash-attn3"  # Hopper FlashAttention 3 for diffusers' "_flash_3_hub"; fetched by warm()
A14B_FUSED = "/weights/a14b-4step-1022"  # both experts with the 4-step LoRAs fused in, bf16 (made by warm.py)
NEG = ("bright tones, overexposed, blurred details, subtitles, text, watermark, worst quality, low quality, jpeg "
       "artifacts, deformed, disfigured, fast motion, camera shake, morphing, flicker, cuts")
# Takes only: the Dark Dream look is a steady camera on a nearly still scene with small ambient motion
# (owner, 2026-12-11), not fully locked: a very small, slow drift keeps it alive. Added to every take prompt and
# to the take negative prompt, whatever the session writes.
STEADY = ("Filmed on a steady camera that drifts very slowly and only very slightly, a barely noticeable gentle "
          "push in or a tiny sideways float, smooth like a slider. The main subject stays almost completely still. "
          "Only gentle, slow ambient motion around it, such as drifting mist, curling smoke, rippling water, floating "
          "dust or particles, flickering light, swaying grass or leaves. Calm and quiet, no sudden changes, no big "
          "movement.")
NEG_TAKE = (NEG + ", fast camera movement, panning, whip pan, tilting, fast zoom, orbiting, flying camera, large "
            "motion, subject moving, walking, running, turning around, transformation, scene change, new objects "
            "appearing, sudden change, shaky, handheld")
NEG_ACTION = NEG + ", fast cuts, morphing, distorted hands, extra fingers"
# MagCache ratios: Wan2.2-TI2V-5B, UniPC 40 steps, cfg 5, 704x1280x121 (calibrated 2026-12-11 on the cond branch).
MAG_RATIOS_40 = [1.0, 0.991, 0.9971, 0.993, 0.9945, 0.9943, 0.9937, 0.9945, 0.993, 0.9939, 0.9932, 0.9921, 0.9936,
                 0.9931, 0.9905, 0.992, 0.9898, 0.9902, 0.9897, 0.9877, 0.9869, 0.9869, 0.9851, 0.9858, 0.9821, 0.9823,
                 0.9798, 0.9772, 0.977, 0.9715, 0.9694, 0.9672, 0.963, 0.9566, 0.9506, 0.9444, 0.9361, 0.9298, 0.9181,
                 0.9053]
W, H = 704, 1280  # calm clips: both multiples of 32, the 5B model's spatial step
AW, AH = 720, 1280  # action clips: multiples of 16, the A14B model's spatial step

HF_ENV = {"HF_HOME": "/weights", "HF_HUB_ENABLE_HF_TRANSFER": "1", "HF_HUB_DISABLE_PROGRESS_BARS": "1",
          "TOKENIZERS_PARALLELISM": "false"}
gpu_image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("ffmpeg")
    .pip_install("torch==2.8.0", "torchvision==0.23.0", "diffusers>=0.36.0", "transformers>=4.57", "accelerate",
                 "sentencepiece", "ftfy", "imageio[ffmpeg]", "pillow", "numpy", "hf_transfer")
    .env(HF_ENV)
)
# Calm and action clips: the versions the bake-off measured (FA3 kernels from the Hub need torch 2.10).
wan_image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("ffmpeg")
    .pip_install("torch==2.10.0", "torchvision==0.25.0", "diffusers==0.43.0", "transformers==5.27.1", "accelerate",
                 "sentencepiece", "ftfy", "imageio[ffmpeg]", "pillow", "numpy", "kernels==0.19.1", "peft")
    # Not offline: the kernels library resolves FA3 "version 1" through the Hub API even when the files are cached.
    .env(HF_ENV)
)
# FLUX 3 Klein needs the Flux3 modular pipeline, only on diffusers main so far: pinned to a tested commit.
# Offline at run time: the gated weights are read from the volume, so no Hugging Face token is needed after warm.
klein_image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("git")
    .pip_install("torch==2.10.0", "torchvision==0.25.0", "transformers>=5.0", "accelerate", "sentencepiece",
                 "pillow", "numpy", "huggingface_hub[hf_xet]")
    .pip_install("git+https://github.com/huggingface/diffusers.git@c09288269fc9aa6902686dc29c38ef6af77c8d65")
    .env({**HF_ENV, "HF_HUB_OFFLINE": "1"})
)
cpu_image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install("httpx", "huggingface_hub[hf_transfer]")
    .env(HF_ENV)
)
GPU = dict(image=gpu_image, gpu="H100", volumes=VOL, timeout=3600, max_containers=1, scaledown_window=60)


def _crop(png_or_img, w: int, h: int):
    """Cover w x h, then centre-crop."""
    from PIL import Image

    img = png_or_img if isinstance(png_or_img, Image.Image) else Image.open(io.BytesIO(png_or_img))
    img = img.convert("RGB")
    scale = max(w / img.width, h / img.height)
    img = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
    left, top = (img.width - w) // 2, (img.height - h) // 2
    return img.crop((left, top, left + w, top + h))


def _mp4(frames, fps: int) -> bytes:
    import tempfile

    from diffusers.utils import export_to_video

    with tempfile.NamedTemporaryFile(suffix=".mp4") as f:
        export_to_video(frames, f.name, fps=fps)
        return Path(f.name).read_bytes()


def _last(frames):
    import numpy as np
    from PIL import Image

    last = frames[-1]
    return last if isinstance(last, Image.Image) else Image.fromarray((np.clip(last, 0, 1) * 255).astype("uint8"))


def _fast(*transformers) -> None:
    """TF32 matmuls (the fp32 VAE decode drops from 75 s to 10 s) and Hopper FlashAttention 3 from the kernels Hub."""
    import torch

    torch.backends.cuda.matmul.allow_tf32 = True
    torch.backends.cudnn.allow_tf32 = True
    for t in transformers:
        t.set_attention_backend("_flash_3_hub")


def _png(img) -> bytes:
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


@app.cls(**GPU)
class Stills:
    """Z-Image Turbo: the stills model when a job names none."""

    @modal.enter()
    def load(self):
        import torch
        from diffusers import ZImagePipeline

        self.pipe = ZImagePipeline.from_pretrained(ZIMAGE, torch_dtype=torch.bfloat16).to("cuda")

    @modal.method()
    def still(self, prompt: str, seed: int) -> bytes:
        import torch

        img = self.pipe(prompt, height=1600, width=896, num_inference_steps=9, guidance_scale=0.0,
                        generator=torch.Generator("cuda").manual_seed(seed)).images[0]
        return _png(img)


@app.cls(image=klein_image, gpu="H100", volumes=VOL, timeout=3600, max_containers=1, scaledown_window=60)
class FluxStills:
    """FLUX 3 Image Klein (distilled), 16 steps, no prompt upsampler (prompts come from the session)."""

    @modal.enter()
    def load(self):
        import torch
        from diffusers import Flux3Transformer2DModel, ModularPipeline
        from huggingface_hub import snapshot_download

        # Load from the local snapshot: with HF_HUB_OFFLINE the modular loader asks the Hub for the
        # transformer's revision and leaves it as None. warm.py::klein put the files there.
        local = snapshot_download(KLEIN, local_files_only=True)
        blocks = ModularPipeline.from_pretrained(local).blocks
        blocks.sub_blocks.pop("prompt_upsampler")
        pipe = blocks.init_pipeline(local)
        pipe.load_components(names=["text_encoder", "tokenizer", "vae"],
                             dtype={"vae": torch.float32, "default": torch.bfloat16})
        pipe.update_components(transformer=Flux3Transformer2DModel.from_pretrained(
            local, subfolder="transformer", torch_dtype=torch.bfloat16))
        self.pipe = pipe.to("cuda")

    @modal.method()
    def still(self, prompt: str, seed: int) -> bytes:
        import torch

        img = self.pipe(prompt=prompt, height=1600, width=896, generator=torch.Generator().manual_seed(seed),
                        output="images")[0]
        return _png(img)


@app.cls(image=wan_image, gpu="H100", volumes=VOL, timeout=3600, max_containers=1, scaledown_window=60)
class Motion:
    """Calm takes: Wan 2.2 TI2V-5B, steady camera, 121 frames at 24 fps, MagCache at the full 40 steps."""

    @modal.enter()
    def load(self):
        import torch
        from diffusers import AutoencoderKLWan, WanImageToVideoPipeline

        vae = AutoencoderKLWan.from_pretrained(WAN, subfolder="vae", torch_dtype=torch.float32)
        self.pipe = WanImageToVideoPipeline.from_pretrained(WAN, vae=vae, torch_dtype=torch.bfloat16).to("cuda")
        _fast(self.pipe.transformer)

    @modal.method()
    def take(self, png: bytes, prompts: list[str], seed: int, frames: int = 121, steps: int = 40) -> list[bytes]:
        import torch
        from diffusers import MagCacheConfig

        img = _crop(png, W, H)
        out = []
        for k, prompt in enumerate(prompts):
            try:  # fresh cache state for every clip
                self.pipe.transformer.disable_cache()
            except Exception:  # noqa: BLE001 - no cache was on
                pass
            if steps == 40:  # the ratios are calibrated for 40 steps; drafts run without the cache
                self.pipe.transformer.enable_cache(MagCacheConfig(mag_ratios=MAG_RATIOS_40, num_inference_steps=40,
                                                                  threshold=0.12))
            clip = self.pipe(image=img, prompt=f"{prompt} {STEADY}", negative_prompt=NEG_TAKE, height=H, width=W,
                             num_frames=frames, num_inference_steps=steps, guidance_scale=5.0,
                             generator=torch.Generator("cuda").manual_seed(seed + k)).frames[0]
            img = _last(clip)
            out.append(_mp4(clip, 24))
        return out


@app.cls(image=wan_image, gpu="H200", volumes=VOL, timeout=3600, max_containers=1, scaledown_window=60)
class Action:
    """Action takes: Wan 2.2 I2V-A14B with the 4-step LoRAs fused, 81 frames at 16 fps. Peak about 100 GiB: H200."""

    @modal.enter()
    def load(self):
        import torch
        from diffusers import AutoencoderKLWan, FlowMatchEulerDiscreteScheduler, WanImageToVideoPipeline, WanTransformer3DModel

        hi = WanTransformer3DModel.from_pretrained(f"{A14B_FUSED}/transformer", torch_dtype=torch.bfloat16)
        lo = WanTransformer3DModel.from_pretrained(f"{A14B_FUSED}/transformer_2", torch_dtype=torch.bfloat16)
        vae = AutoencoderKLWan.from_pretrained(A14B, subfolder="vae", torch_dtype=torch.float32)
        pipe = WanImageToVideoPipeline.from_pretrained(A14B, transformer=hi, transformer_2=lo, vae=vae,
                                                       torch_dtype=torch.bfloat16).to("cuda")
        # lightx2v 4-step: Euler, shift 5, sigmas 1 / .75 / .5 / .25; the experts switch at t = 900.
        sch = FlowMatchEulerDiscreteScheduler(num_train_timesteps=1000, shift=5.0)
        orig = sch.set_timesteps
        sch.set_timesteps = lambda num_inference_steps=None, device=None, **k: orig(sigmas=[1.0, 0.75, 0.5, 0.25], device=device)
        pipe.scheduler = sch
        _fast(pipe.transformer, pipe.transformer_2)
        self.pipe = pipe

    @modal.method()
    def take(self, png: bytes, prompts: list[str], seed: int, frames: int = 81) -> list[bytes]:
        import torch

        img = _crop(png, AW, AH)
        out = []
        for k, prompt in enumerate(prompts):
            clip = self.pipe(image=img, prompt=prompt, negative_prompt=NEG_ACTION, height=AH, width=AW,
                             num_frames=frames, num_inference_steps=4, guidance_scale=1.0, guidance_scale_2=1.0,
                             generator=torch.Generator("cuda").manual_seed(seed + k)).frames[0]
            img = _last(clip)
            out.append(_mp4(clip, 16))
        return out


def _gb(path: Path) -> float:
    return round(sum(f.stat().st_size for f in path.rglob("*") if f.is_file()) / 1e9, 1)


@app.function(image=cpu_image, volumes=VOL, cpu=4, memory=8192, timeout=3600)
def warm() -> dict:
    """Download Z-Image Turbo, Wan 2.2 TI2V-5B and the FlashAttention 3 kernel into this workspace's volume on a CPU container (cheap), so no GPU
    waits on it. FLUX 3 Klein (gated) and the fused A14B are made by warm.py, once per workspace."""
    from huggingface_hub import snapshot_download

    sizes = {}
    for repo in (ZIMAGE, WAN):
        sizes[repo] = _gb(Path(snapshot_download(repo)))
    # Cache the attention kernel too, so a clip container does not download it (branch v1 = "version 1").
    sizes[FA3] = _gb(Path(snapshot_download(FA3, revision="v1")))
    weights.commit()
    return sizes


@app.function(image=cpu_image, timeout=7200, retries=0)
def run_job(job: dict) -> dict:
    import httpx

    up = job["upload"]
    t0 = time.time()
    sent = 0

    def put(http: httpx.Client, name: str, data: bytes, ctype: str) -> None:
        for attempt in range(4):
            try:
                r = http.put(up["put"].replace("__FILE__", name), content=data, headers={"content-type": ctype})
                if r.status_code < 500:
                    r.raise_for_status()
                    return
            except httpx.TransportError:
                pass
            time.sleep(3 * (attempt + 1))
        raise RuntimeError(f"could not upload {name}")

    try:
        with httpx.Client(timeout=180) as http:
            if job["kind"] == "stills":
                gen = FluxStills() if job.get("model") == "flux" else Stills()
                for item in job["items"]:
                    put(http, item["name"], gen.still.remote(item["prompt"], int(item["seed"])), "image/png")
                    sent += 1
            elif job["kind"] == "takes":
                frames, steps = int(job.get("frames") or 121), int(job.get("steps") or 40)
                # A draft action take is shorter (4k + 1 frames); action always runs its 4 distilled steps.
                action_frames = 81 if frames >= 121 else 33
                calm, action = None, None
                for take in job["takes"]:
                    r = http.get(take["still"])
                    r.raise_for_status()
                    if take.get("motion") == "action":
                        action = action or Action()
                        clips = action.take.remote(r.content, take["prompts"], int(take["seed"]), action_frames)
                    else:
                        calm = calm or Motion()
                        clips = calm.take.remote(r.content, take["prompts"], int(take["seed"]), frames, steps)
                    for k, mp4 in enumerate(clips, 1):
                        put(http, f"{take['name']}-{k}.mp4", mp4, "video/mp4")
                        sent += 1
            else:
                raise ValueError(f"unknown kind {job['kind']!r}")
            http.post(up["done"], json={"files": sent, "seconds": round(time.time() - t0)}).raise_for_status()
        print(f"job {job.get('job')} done: {sent} files, {time.time() - t0:.0f}s", flush=True)
        return {"status": "done", "files": sent}
    except Exception as e:  # noqa: BLE001 - every failure goes back to the dashboard
        import traceback

        traceback.print_exc()
        msg = f"{type(e).__name__}: {e} (after {sent} files)"[:900]
        try:
            httpx.post(up["fail"], json={"error": msg}, timeout=30)
        except Exception:  # noqa: BLE001
            pass
        return {"status": "failed", "error": msg}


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


web_image = modal.Image.debian_slim(python_version="3.12").pip_install("fastapi[standard]").env({"VF_MONTHLY_CREDIT_USD": str(MONTHLY_CREDIT_USD)})


def check_job(job: dict) -> str:
    """Why a job cannot run, or "" when it is well formed. The Worker validates too; this guards the GPUs."""
    up = job.get("upload") or {}
    if not all(str(up.get(k, "")).startswith("https://") for k in ("put", "done", "fail")) or "__FILE__" not in up["put"]:
        return "upload.put (with __FILE__), upload.done and upload.fail must be https links"
    if job.get("kind") == "stills":
        if job.get("model", "zimage") not in ("zimage", "flux"):
            return "model is flux or zimage"
        items = job.get("items")
        if not isinstance(items, list) or not 0 < len(items) <= 40:
            return "items must be a list of 1-40 {name, prompt, seed}"
        if not all(isinstance(i, dict) and str(i.get("prompt", "")).strip() and str(i.get("name", "")).endswith(".png") for i in items):
            return "every item needs a prompt and a .png name"
        return ""
    if job.get("kind") == "takes":
        takes = job.get("takes")
        if not isinstance(takes, list) or not 0 < len(takes) <= 6:
            return "takes must be a list of 1-6 {name, still, prompts, seed}"
        for t in takes:
            if not isinstance(t, dict) or not str(t.get("still", "")).startswith("https://"):
                return "every take needs a still link"
            if not isinstance(t.get("prompts"), list) or not 0 < len(t["prompts"]) <= 3:
                return "every take needs 1-3 prompts"
            if t.get("motion", "calm") not in ("calm", "action"):
                return "motion is calm or action"
        return ""
    return "kind must be stills or takes"


@app.function(image=web_image, max_containers=2, scaledown_window=60)
@modal.asgi_app(requires_proxy_auth=True)
def web():
    from fastapi import FastAPI, HTTPException

    api = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @api.get("/credit")
    def credit():
        try:
            return credit_left()
        except Exception as e:  # noqa: BLE001 - the dashboard skips an account whose credit is unknown
            raise HTTPException(503, f"could not read the billing report: {type(e).__name__}: {e}"[:300]) from e

    @api.get("/health")
    def health():
        return {"ok": True, "app": APP_NAME}

    @api.post("/jobs")
    def submit(job: dict):
        why = check_job(job)
        if why:
            raise HTTPException(400, why)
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
def try_still(prompt: str = "A ruined black stone spire under a huge pale moon, fog, blacklight colours, dark fantasy horror film still",
              seed: int = 5, model: str = "flux", out: str = "vf-footage-test.png"):
    """One still without the Worker: modal run services/footage/app.py::try_still [--model zimage]"""
    gen = FluxStills() if model == "flux" else Stills()
    Path(out).write_bytes(gen.still.remote(prompt, seed))
    print("wrote", out)


@app.local_entrypoint()
def try_take(still: str, prompt: str = "very slow camera push in, fog drifts, a faint glow breathes", motion: str = "calm",
             frames: int = 25, steps: int = 8, out: str = "vf-footage-test"):
    """One short take without the Worker (defaults are a cheap calm test):
    modal run services/footage/app.py::try_take --still x.png [--motion action --frames 81]"""
    png = Path(still).read_bytes()
    clips = (Action().take.remote(png, [prompt], 7, frames) if motion == "action"
             else Motion().take.remote(png, [prompt], 7, frames, steps))
    for k, mp4 in enumerate(clips, 1):
        Path(f"{out}-{k}.mp4").write_bytes(mp4)
        print("wrote", f"{out}-{k}.mp4")
