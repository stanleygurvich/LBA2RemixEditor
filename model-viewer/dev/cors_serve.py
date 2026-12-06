# Serves a folder (the game's Common folder) on 127.0.0.1:8766 with CORS, so the editor page can fetch the game files.
import sys, os, http.server, functools
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*'); super().end_headers()
    def log_message(self, *a): pass
root = sys.argv[1]; port = int(sys.argv[2]) if len(sys.argv) > 2 else 8766
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=root)).serve_forever()
