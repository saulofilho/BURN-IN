"""Tiny local receiver for README/share images.

The page renders images with window.BURNIN and POSTs them here; each one is
written under assets/. Only listens on 127.0.0.1 and only writes .png/.jpg
files with plain names.

    python3 tools/capture_server.py   # port 9114
"""
import re
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "assets"
NAME = re.compile(r"^/((?:readme/)?[a-z0-9-]+\.(?:png|jpg))$")


class Handler(BaseHTTPRequestHandler):
    def cors(self):
        self.send_header("Access-Control-Allow-Origin", "http://localhost:9113")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_POST(self):
        m = NAME.match(self.path)
        if not m:
            self.send_response(400); self.cors(); self.end_headers(); return
        data = self.rfile.read(int(self.headers["Content-Length"]))
        out = ROOT / m.group(1)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(data)
        self.send_response(200); self.cors(); self.end_headers()
        self.wfile.write(f"{out.name} {len(data)}".encode())


HTTPServer(("127.0.0.1", 9114), Handler).serve_forever()
