"""Deploy the footage service (app.py) to each Modal workspace in the pool.

    uvx --from modal python services/footage/deploy.py account3 account4 --warm

For each Modal profile (from ~/.modal.toml) it deploys app.py as the app "vf-footage" and, with --warm,
downloads Z-Image Turbo and Wan 2.2 TI2V-5B (about 45 GB) into that workspace's volume on a CPU container, so no
GPU job pays for the download.

Once per workspace, before its first FLUX still or action take, also run (see warm.py):

    HF_TOKEN=... MODAL_PROFILE=<profile> uvx --from modal modal run services/footage/warm.py::klein
    MODAL_PROFILE=<profile> uvx --from modal modal run services/footage/warm.py::a14b

The dashboard skips a workspace with less than $1 of its monthly credit left. The credit is read from the deploying
machine's VF_MONTHLY_CREDIT_USD (default 30, Modal's Starter credit); set it before deploying a workspace that has
more. The voice service (services/tts) uses the same setting.

No new key is needed: the dashboard reaches this app on the same workspace and with the same proxy token as
the voice service (the Modal key on the Configuration page), so deploy it to every workspace that has a key.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent


def modal(profile: str, *args: str) -> str:
    env = {**os.environ, "MODAL_PROFILE": profile, "PYTHONUTF8": "1"}
    r = subprocess.run([sys.executable, "-m", "modal", *args], env=env, capture_output=True, text=True, encoding="utf-8")
    if r.returncode != 0:
        raise SystemExit(f"[{profile}] modal {' '.join(args)} failed:\n{(r.stderr or '')[-2000:]}")
    return (r.stdout or "") + (r.stderr or "")


def deploy(profile: str, warm: bool) -> None:
    print(f"[{profile}] deploying vf-footage ...", flush=True)
    out = modal(profile, "deploy", str(HERE / "app.py"))
    m = re.search(r"https://[a-z0-9-]+--vf-footage-web(?:\.[a-z0-9-]+)?\.modal\.run", out)
    if not m:
        raise SystemExit(f"[{profile}] deployed, but no web URL in the output:\n{out[-1500:]}")
    print(f"[{profile}] web app: {m.group(0)}", flush=True)
    if warm:
        print(f"[{profile}] downloading the models into the volume (10-20 min) ...", flush=True)
        print(modal(profile, "run", f"{HERE / 'app.py'}::warm")[-400:], flush=True)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        raise SystemExit(__doc__)
    for p in args:
        deploy(p, warm="--warm" in sys.argv)
