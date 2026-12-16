"""Probe: load facebook/pe-av-small on a Modal L4 and report the audio-embedding API, dim, norm and speed.

    cd services/audio-embed && uvx --from modal modal run --env main probe.py   (profile picked by MODAL_PROFILE)
"""
import modal

app = modal.App("vf-audio-embed-probe")
cache = modal.Volume.from_name("vf-audio-embed-cache", create_if_missing=True)
image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg")
    .pip_install("torch==2.7.1", "numpy<2.3", "transformers==5.27.1", "accelerate", "sentencepiece", "safetensors")
    .env({"HF_HOME": "/cache/hf", "HF_HUB_DISABLE_PROGRESS_BARS": "1"})
)


@app.function(image=image, gpu="L4", volumes={"/cache": cache}, timeout=1800)
def probe():
    import inspect, time
    import numpy as np, torch, transformers

    print("transformers", transformers.__version__)
    from transformers import AutoTokenizer, PeAudioFeatureExtractor, PeAudioModel

    t = time.time()
    class P: pass
    proc = P()
    proc.feature_extractor = PeAudioFeatureExtractor.from_pretrained("facebook/pe-av-small")
    proc.tokenizer = AutoTokenizer.from_pretrained("facebook/pe-av-small")
    model = PeAudioModel.from_pretrained("facebook/pe-av-small").to("cuda").eval()
    cache.commit()
    print("load s", round(time.time() - t, 1))
    print("params M", sum(p.numel() for p in model.parameters()) / 1e6)
    print("methods", [m for m in dir(model) if m.startswith("get_")])
    print("forward sig", inspect.signature(model.forward))
    fe = proc.feature_extractor
    print("fe", type(fe).__name__, {k: v for k, v in fe.to_dict().items() if not isinstance(v, (list, dict))})

    sr = 48_000
    rng = np.random.default_rng(0)
    tone = lambda f, s: (0.3 * np.sin(2 * np.pi * f * np.arange(int(sr * s)) / sr)).astype(np.float32)
    clips = [tone(440, 3), tone(440, 10), tone(2000, 10), (0.1 * rng.standard_normal(sr * 10)).astype(np.float32)]
    feats = fe(clips, sampling_rate=sr, padding=True, return_tensors="pt")
    print("feature keys", {k: tuple(v.shape) for k, v in feats.items()})
    feats = {k: v.to("cuda") for k, v in feats.items()}
    with torch.inference_mode(), torch.autocast("cuda", dtype=torch.bfloat16):
        if hasattr(model, "get_audio_embeds"):
            e = model.get_audio_embeds(**feats)
            how = "get_audio_embeds"
        elif hasattr(model, "get_audio_features"):
            e = model.get_audio_features(**feats)
            how = "get_audio_features"
        else:
            txt = proc.tokenizer(["a"] * len(clips), padding=True, return_tensors="pt").to("cuda")
            e = model(**feats, **txt).audio_embeds
            how = "forward.audio_embeds"
    e = e if torch.is_tensor(e) else getattr(e, "audio_embeds", None) or e[0]
    e = e.float()
    print("via", how, "shape", tuple(e.shape), "norms", e.norm(dim=-1).tolist())
    n = torch.nn.functional.normalize(e, dim=-1)
    print("cos matrix\n", (n @ n.T).cpu().numpy().round(3))

    # text side
    try:
        txt = proc.tokenizer(["a pure sine tone", "white noise hiss"], padding=True, return_tensors="pt").to("cuda")
        with torch.inference_mode():
            te = model.get_text_audio_embeds(**txt)
        print("text out type", type(te).__name__, list(te.keys()) if hasattr(te, "keys") else "")
        tv = te if torch.is_tensor(te) else next(v for v in te.values() if torch.is_tensor(v) and v.dim() == 2)
        print("text shape", tuple(tv.shape))
        print("text x audio", (torch.nn.functional.normalize(tv.float(), dim=-1) @ n.T).cpu().numpy().round(3))
    except Exception as err:  # noqa: BLE001
        print("text path failed:", repr(err)[:200])

    def bench(label, m, bs, dtype):
        batch = [(0.1 * rng.standard_normal(sr * 10)).astype(np.float32) for _ in range(bs)]
        f = {k: v.to("cuda") for k, v in fe(batch, sampling_rate=sr, padding=True, return_tensors="pt").items()}
        for i in range(3):
            torch.cuda.synchronize(); t = time.time()
            with torch.inference_mode(), torch.autocast("cuda", dtype=dtype):
                out = m(**f)
            torch.cuda.synchronize()
            dt = time.time() - t
        out = out if torch.is_tensor(out) else out.audio_embeds
        print(label, "bs", bs, "win/s", round(bs / dt, 1), "mem GB", round(torch.cuda.max_memory_allocated() / 1e9, 2), flush=True)
        return out.float()

    ref = bench("eager bf16", model.get_audio_embeds, 16, torch.bfloat16)
    e16 = bench("eager fp16", model.get_audio_embeds, 16, torch.float16)
    with torch.inference_mode():
        f = {k: v.to("cuda") for k, v in fe([(0.1 * rng.standard_normal(sr * 10)).astype(np.float32) for _ in range(16)], sampling_rate=sr, padding=True, return_tensors="pt").items()}
        e32 = model.get_audio_embeds(**f)
        e32 = e32 if torch.is_tensor(e32) else e32.audio_embeds
    torch.cuda.reset_peak_memory_stats()
    comp = torch.compile(model.get_audio_embeds, dynamic=False)
    bench("compiled bf16", comp, 16, torch.bfloat16)
    bench("compiled bf16", comp, 32, torch.bfloat16)
    # precision check: bf16 vs fp32 on same input
    with torch.inference_mode(), torch.autocast("cuda", dtype=torch.bfloat16):
        eb = model.get_audio_embeds(**f)
        eb = eb if torch.is_tensor(eb) else eb.audio_embeds
    c = torch.nn.functional.cosine_similarity(eb.float(), e32.float(), dim=-1)
    print("bf16 vs fp32 cos min", round(c.min().item(), 4), "mean", round(c.mean().item(), 4))
