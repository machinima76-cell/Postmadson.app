#!/usr/bin/env python3
"""Prévia local: serve somente a interface empacotada e o APK (nunca o restante do repo)."""
from argparse import ArgumentParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote
import mimetypes
import shutil

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'android/app/src/main/assets'


class Preview(BaseHTTPRequestHandler):
    def serve(self, body):
        route = unquote(urlsplit(self.path).path)
        download = route == '/apk/Prumo.apk'
        if download or route == '/apk/Prumo.apk.sha256':
            path = ROOT / route[1:]
        else:
            path = (ASSETS / (route.lstrip('/') or 'index.html')).resolve()
            if not path.is_relative_to(ASSETS):
                self.send_error(404)
                return
        if not path.is_file():
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type', 'application/vnd.android.package-archive' if download else mimetypes.guess_type(path)[0] or 'application/octet-stream')
        self.send_header('Content-Length', str(path.stat().st_size))
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        if download:
            self.send_header('Content-Disposition', 'attachment; filename="Prumo.apk"')
        self.end_headers()
        if body:
            with path.open('rb') as source:
                shutil.copyfileobj(source, self.wfile)

    def do_GET(self):
        self.serve(True)

    def do_HEAD(self):
        self.serve(False)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--port', default=8000, type=int)
    args = parser.parse_args()
    server = ThreadingHTTPServer(('0.0.0.0', args.port), Preview)
    print(f'Prévia do Prumo na porta {server.server_port}', flush=True)
    server.serve_forever()
