"""Deploy the voice service (app.py) to each Modal workspace in the pool and make its dashboard key.

    uvx --from modal python services/tts/deploy.py account3 account4
    uvx --from modal python services/tts/deploy.py account3 --warm      # also render one line per voice

For each Modal profile (from ~/.modal.toml) it:
  1. deploys app.py as the app "vf-tts",
  2. with --warm, renders one test line per voice so the model weights land in that workspace's volume
     (the first real job is then fast),
  3. creates a proxy auth token named "vf-dashboard",
  4. writes the one-line key for Settings, Configuration (service Modal) to
     ~/.config/videosfactory/modal-key-<profile>.txt. The key is never printed.

Paste each file's content as a new Modal key on the Configuration page, one key per workspace, then press Test.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent
CONFIG = Path.home() / ".config" / "videosfactory"
VOICES = ("en-f", "en-d", "de-d", "de-l")


def modal(profile: str, *args: str, capture: bool = True, stdout_only: bool = False) -> str:
    env = {**os.environ, "MODAL_PROFILE": profile, "PYTHONUTF8": "1"}
    r = subprocess.run([sys.executable, "-m", "modal", *args], env=env, capture_output=capture, text=True, encoding="utf-8")
    if r.returncode != 0:
        raise SystemExit(f"[{profile}] modal {' '.join(args)} failed:\n{(r.stderr or '')[-2000:]}")
    return (r.stdout or "") if stdout_only else (r.stdout or "") + (r.stderr or "")


def deploy(profile: str, warm: bool) -> None:
    print(f"[{profile}] deploying vf-tts ...", flush=True)
    out = modal(profile, "deploy", str(HERE / "app.py"))
    m = re.search(r"https://[a-z0-9-]+--vf-tts-web(?:\.[a-z0-9-]+)?\.modal\.run", out)
    if not m:
        raise SystemExit(f"[{profile}] deployed, but no web URL in the output:\n{out[-1500:]}")
    url = m.group(0)
    print(f"[{profile}] web app: {url}", flush=True)
    if warm:
        for v in VOICES:
            print(f"[{profile}] warming {v} ...", flush=True)
            modal(profile, "run", f"{HERE / 'app.py'}::main", "--voice", v, "--out", str(Path(os.environ.get("TEMP", "/tmp")) / f"vf-tts-{profile}-{v}.wav"))
    path = CONFIG / f"modal-key-{profile}.txt"
    if path.exists() and "--new-token" not in sys.argv:
        print(f"[{profile}] keeping the key in {path} (pass --new-token to replace it)", flush=True)
        return
    tok = json.loads(modal(profile, "workspace", "proxy-tokens", "create", "--name", "vf-dashboard", "--json", stdout_only=True))
    token_id = tok.get("Modal-Key") or tok.get("token_id")
    secret = tok.get("Modal-Secret") or tok.get("token_secret")
    if not token_id or not secret:
        raise SystemExit(f"[{profile}] could not read the proxy token from the CLI answer (keys: {sorted(tok)})")
    # Workspaces with RBAC scope tokens to environments; the app is deployed to "main".
    modal(profile, "workspace", "proxy-tokens", "allow", token_id, os.environ.get("MODAL_ENVIRONMENT", "main"))
    # Older dashboard tokens of this workspace stop working: only the new key is in use.
    for old in json.loads(modal(profile, "workspace", "proxy-tokens", "list", "--json", stdout_only=True)):
        if old.get("name") == "vf-dashboard" and old.get("token_id") != token_id:
            modal(profile, "workspace", "proxy-tokens", "delete", old["token_id"], "--yes")
    CONFIG.mkdir(parents=True, exist_ok=True)
    path.write_text(f"{url}#{token_id}.{secret}\n", encoding="utf-8")
    print(f"[{profile}] key written to {path} (paste it on Settings, Configuration as a Modal key)", flush=True)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        raise SystemExit(__doc__)
    for p in args:
        deploy(p, warm="--warm" in sys.argv)
