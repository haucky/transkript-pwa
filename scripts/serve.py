"""Local dev server: no caching, and the COOP/COEP headers GitHub Pages gets from sw.js.

usage: python3 scripts/serve.py [port]
Open http://localhost:<port>/ (the microphone and WebGPU need localhost or https).
"""
import functools, http.server, sys

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".webmanifest": "application/manifest+json", ".js": "text/javascript"}
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "credentialless")
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8791
print(f"serving http://localhost:{port}/", flush=True)
http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=".")).serve_forever()
