#!/usr/bin/env python3
"""
Portfolio dev server + tiny CMS API (Python standard library only).

    python3 server.py            # http://localhost:5173  ·  CMS at /admin

API (localhost only):
    GET    /api/content            -> content/content.json
    PUT    /api/content            -> save (previous version kept in content/backups/)
    GET    /api/assets             -> list of files under assets/
    POST   /api/upload?name=x.png  -> raw body saved to assets/uploads/
    DELETE /api/assets?path=...    -> delete a file under assets/uploads/

The public site itself is static: deploy everything except server.py, admin/
and content/backups/ to any static host.
"""
import json
import os
import re
import shutil
import sys
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
CONTENT = os.path.join(ROOT, "content", "content.json")
BACKUPS = os.path.join(ROOT, "content", "backups")
ASSETS = os.path.join(ROOT, "assets")
UPLOADS = os.path.join(ASSETS, "uploads")
ALLOWED = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif", ".pdf", ".mp4", ".webm"}
MAX_UPLOAD = 40 * 1024 * 1024
KEEP_BACKUPS = 30


def safe_name(name):
    base, ext = os.path.splitext(os.path.basename(name or "file"))
    base = re.sub(r"[^a-zA-Z0-9_-]+", "-", base).strip("-").lower() or "file"
    return base[:60], ext.lower()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    # never cache while editing
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("[cms] " + (fmt % args) + "\n")

    def _json(self, code, obj):
        data = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_UPLOAD:
            raise ValueError("File too large (max 40 MB)")
        return self.rfile.read(n)

    def _local_only(self):
        if self.client_address[0] not in ("127.0.0.1", "::1"):
            self._json(403, {"error": "CMS is only available on this computer"})
            return False
        return True

    # ---------- routes ----------
    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/admin":
            self.send_response(301)
            self.send_header("Location", "/admin/")
            self.end_headers()
            return
        if u.path == "/admin/":
            self.path = "/admin/index.html"
        if u.path == "/api/content":
            with open(CONTENT, "rb") as fh:
                data = fh.read()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        if u.path == "/api/assets":
            if not self._local_only():
                return
            files = []
            for dirpath, _, names in os.walk(ASSETS):
                for n in sorted(names):
                    if n.startswith("."):
                        continue
                    full = os.path.join(dirpath, n)
                    rel = os.path.relpath(full, ROOT).replace(os.sep, "/")
                    files.append({
                        "path": rel,
                        "name": n,
                        "size": os.path.getsize(full),
                        "mtime": os.path.getmtime(full),
                        "deletable": rel.startswith("assets/uploads/"),
                    })
            files.sort(key=lambda f: -f["mtime"])
            return self._json(200, files)
        return super().do_GET()

    def do_PUT(self):
        if not self._local_only():
            return
        if urlparse(self.path).path != "/api/content":
            return self._json(404, {"error": "not found"})
        try:
            data = json.loads(self._body().decode("utf-8"))
            for key in ("site", "hero", "projects"):
                if key not in data:
                    raise ValueError(f"missing '{key}'")
            ids = [p.get("id") for p in data["projects"]]
            if len(ids) != len(set(ids)) or not all(ids):
                raise ValueError("every project needs a unique id")
        except Exception as e:  # noqa: BLE001
            return self._json(400, {"error": str(e)})
        os.makedirs(BACKUPS, exist_ok=True)
        if os.path.exists(CONTENT):
            shutil.copy2(CONTENT, os.path.join(BACKUPS, time.strftime("content-%Y%m%d-%H%M%S.json")))
            old = sorted(os.listdir(BACKUPS))
            for f in old[:-KEEP_BACKUPS]:
                os.remove(os.path.join(BACKUPS, f))
        tmp = CONTENT + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False, indent=2)
            fh.write("\n")
        os.replace(tmp, CONTENT)
        return self._json(200, {"ok": True, "savedAt": time.time()})

    def do_POST(self):
        if not self._local_only():
            return
        u = urlparse(self.path)
        if u.path != "/api/upload":
            return self._json(404, {"error": "not found"})
        name = (parse_qs(u.query).get("name") or ["file"])[0]
        base, ext = safe_name(name)
        if ext not in ALLOWED:
            return self._json(400, {"error": f"File type {ext or '?'} not allowed"})
        try:
            data = self._body()
        except ValueError as e:
            return self._json(413, {"error": str(e)})
        os.makedirs(UPLOADS, exist_ok=True)
        target, i = os.path.join(UPLOADS, base + ext), 1
        while os.path.exists(target):
            target = os.path.join(UPLOADS, f"{base}-{i}{ext}")
            i += 1
        with open(target, "wb") as fh:
            fh.write(data)
        return self._json(200, {"path": os.path.relpath(target, ROOT).replace(os.sep, "/")})

    def do_DELETE(self):
        if not self._local_only():
            return
        u = urlparse(self.path)
        rel = (parse_qs(u.query).get("path") or [""])[0]
        full = os.path.realpath(os.path.join(ROOT, rel))
        if u.path != "/api/assets" or not full.startswith(os.path.realpath(UPLOADS) + os.sep):
            return self._json(400, {"error": "Only files in assets/uploads can be deleted"})
        if not os.path.isfile(full):
            return self._json(404, {"error": "not found"})
        os.remove(full)
        return self._json(200, {"ok": True})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", sys.argv[1] if len(sys.argv) > 1 else 5173))
    httpd = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Portfolio → http://localhost:{port}   CMS → http://localhost:{port}/admin")
    httpd.serve_forever()
