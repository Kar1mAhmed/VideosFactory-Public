"""Library page with meaning search, served on this PC only.

    uv run soundlib serve            # then open http://127.0.0.1:8765

Serves D:/sound-library/library.html (rebuilt on start) and the audio files, plus two JSON endpoints
the page calls when it is opened through this server:

    /api/search?q=sad+trombone      keyword + meaning ranking, numbered variants grouped
    /api/similar?id=<id>            sounds that sound like this one

Opened straight from disk (file://), the same page falls back to keyword search in the browser.
Bound to 127.0.0.1, so nothing is reachable from other machines.
"""
from __future__ import annotations

import json
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from .paths import ROOT


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):  # keep the console quiet
        pass

    def _json(self, obj, code: int = 200) -> None:
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):  # noqa: N802 - http.server naming
        from .cli import clap_index, rank

        u = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        try:
            if u.path == "/api/search":
                out = rank(q.get("q", ""), kind=q.get("kind") or None, all_=True, limit=int(q.get("limit", 300)))
                return self._json({"results": [{"id": r["id"], "variants": r.get("_variants", [])} for r in out]})
            if u.path == "/api/similar":
                return self._json({"results": [{"id": rid, "score": round(s, 3), "variants": []}
                                               for rid, s in clap_index().similar(q.get("id", ""))[:150]]})
        except Exception as e:  # noqa: BLE001 - report to the page instead of dropping the connection
            return self._json({"error": str(e)}, 500)
        if u.path in ("/", ""):
            self.path = "/library.html"
        return super().do_GET()


def main(port: int = 8765) -> None:
    from .cli import _records, clap_index
    from .page import write_page

    write_page(_records())
    idx = clap_index()
    print(f"{len(idx.ids)} sounds have audio vectors" if idx.ready else
          "No audio vectors yet: run `uv run soundlib embed` first. Keyword search still works.")
    srv = ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, directory=str(ROOT)))
    url = f"http://127.0.0.1:{port}/"
    print(f"Sound library on {url}  (Ctrl+C to stop)")
    webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        idx.close()
