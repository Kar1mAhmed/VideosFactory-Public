"""One-off model preparation for the footage service, once per Modal workspace (not deployed).

    HF_TOKEN=... uvx --from modal modal run services/footage/warm.py::klein   # FLUX 3 Klein, gated (about 20 GB)
    uvx --from modal modal run services/footage/warm.py::a14b                 # A14B with the 4-step LoRAs fused (about 40 min)

Both write into the volume vf-footage-weights that app.py reads, at the paths app.py expects. `klein` needs HF_TOKEN in
the local environment, from a Hugging Face account that accepted the FLUX 3 Klein licence; it is handed to Modal for
this run only, and the service reads the weights offline afterwards, so the token can be revoked later.
"""

from __future__ import annotations

import os
import time
from pathlib import Path

import modal

from app import A14B, A14B_FUSED, KLEIN, _gb  # noqa: F401 - same names and paths as the service

app = modal.App("vf-footage-warm")
weights = modal.Volume.from_name("vf-footage-weights", create_if_missing=True)
VOL = {"/weights": weights}
LORA = "lightx2v/Wan2.2-Distill-Loras"
LORA_HI = "wan2.2_i2v_A14b_high_noise_lora_rank64_lightx2v_4step_1022.safetensors"
LORA_LO = "wan2.2_i2v_A14b_low_noise_lora_rank64_lightx2v_4step_1022.safetensors"
HF_ENV = {"HF_HOME": "/weights", "HF_HUB_ENABLE_HF_TRANSFER": "1", "HF_HUB_DISABLE_PROGRESS_BARS": "1"}

cpu_image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install("huggingface_hub[hf_transfer,hf_xet]")
    .env(HF_ENV)
    .add_local_python_source("app")
)
# The same library versions as the clips that use the result.
fuse_image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install("torch==2.10.0", "diffusers==0.43.0", "transformers==5.27.1", "accelerate", "peft", "sentencepiece",
                 "ftfy", "huggingface_hub[hf_transfer]")
    .env(HF_ENV)
    .add_local_python_source("app")
)


# The token rides along only when it is set locally (warm.py::klein); a14b needs none.
_TOKEN = [modal.Secret.from_dict({"HF_TOKEN": os.environ["HF_TOKEN"]})] if os.environ.get("HF_TOKEN") else []


@app.function(image=cpu_image, volumes=VOL, cpu=4, memory=8192, timeout=3600, secrets=_TOKEN)
def klein_fn() -> dict:
    from huggingface_hub import snapshot_download

    gb = _gb(Path(snapshot_download(KLEIN, token=os.environ["HF_TOKEN"])))
    weights.commit()
    return {KLEIN: gb}


@app.function(image=fuse_image, volumes=VOL, cpu=8, memory=180_000, timeout=3 * 3600)
def a14b_fn() -> dict:
    """Download A14B, fuse the lightx2v 4-step LoRAs into both experts in fp32 (fusing straight into bf16 rounds most
    rank-64 deltas away), save the experts in bf16 to A14B_FUSED, and keep only the small parts of the base model in
    the cache (text encoder, VAE, configs). The fp32 download is deleted at the end."""
    import shutil

    import torch
    from diffusers import WanImageToVideoPipeline
    from huggingface_hub import snapshot_download

    t0 = time.time()
    tmp = Path("/weights/tmp-a14b-fp32")
    snapshot_download(A14B, local_dir=tmp, ignore_patterns=["examples/*"], max_workers=16)
    lora = snapshot_download(LORA, allow_patterns=[LORA_HI, LORA_LO])
    snapshot_download(A14B, ignore_patterns=["examples/*", "transformer/*.safetensors", "transformer_2/*.safetensors"])
    pipe = WanImageToVideoPipeline.from_pretrained(str(tmp), text_encoder=None, torch_dtype=torch.float32)
    w0 = [m.blocks[0].attn1.to_q.weight.detach().float().clone() for m in (pipe.transformer, pipe.transformer_2)]
    pipe.load_lora_weights(lora, weight_name=LORA_HI, adapter_name="hi")
    pipe.load_lora_weights(lora, weight_name=LORA_LO, adapter_name="lo", load_into_transformer_2=True)
    pipe.fuse_lora(components=["transformer", "transformer_2"], lora_scale=1.0)
    pipe.unload_lora_weights()
    delta = [float((m.blocks[0].attn1.to_q.weight.detach().float() - w).abs().mean())
             for m, w in zip((pipe.transformer, pipe.transformer_2), w0)]
    assert all(d > 0 for d in delta), "the LoRAs did not change the weights"
    for name in ("transformer", "transformer_2"):
        getattr(pipe, name).to(torch.bfloat16).save_pretrained(f"{A14B_FUSED}/{name}", max_shard_size="10GB")
    shutil.rmtree(tmp)
    weights.commit()
    return {"minutes": round((time.time() - t0) / 60), "delta": delta, "fused_gb": _gb(Path(A14B_FUSED))}


@app.local_entrypoint()
def klein():
    if not _TOKEN:
        raise SystemExit("Set HF_TOKEN (an account that accepted the FLUX 3 Klein licence).")
    print(klein_fn.remote())


@app.local_entrypoint()
def a14b():
    print(a14b_fn.remote())
