# Receives renders from the page: POST a PNG data URL to http://127.0.0.1:8767/NAME, saved as <dir>/NAME.png.
import sys, os, base64, http.server
out = sys.argv[1]
class H(http.server.BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS'); self.send_header('Access-Control-Allow-Headers', '*')
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_POST(self):
        n = int(self.headers.get('Content-Length', 0)); body = self.rfile.read(n).decode()
        name = os.path.basename(self.path.strip('/')) or 'shot'
        open(os.path.join(out, name + '.png'), 'wb').write(base64.b64decode(body.split(',', 1)[1]))
        self.send_response(200); self._cors(); self.end_headers(); self.wfile.write(b'ok')
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', 8767), H).serve_forever()
