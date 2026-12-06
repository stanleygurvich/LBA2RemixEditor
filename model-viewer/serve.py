"""The editor's local server: serves tools/model-viewer as before, and keeps project files on disk.

    python serve.py [port]            (default 8765, 127.0.0.1 only)

Projects live in <repo>/projects/<name>.lba2.json (local only: they hold edited game models, never commit them).
  GET  /api/projects              the list: [{ name, saved, size }]
  GET  /api/project/<name>        the file (404 if there is none)
  PUT  /api/project/<name>        writes it (to a temporary file, then swapped in, so a crash never leaves half a
                                  file); at most every 10 minutes the previous one is kept in projects/backups/
                                  as <name>-YYYYMMDD-HHMMSS.lba2.json (the newest 30 per project are kept)
Names: letters, digits, space, - and _ only.
"""
import sys, os, re, json, time, shutil, http.server, functools

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
PROJ = os.path.join(REPO, 'projects')
BACK = os.path.join(PROJ, 'backups')
NAME = re.compile(r'^[A-Za-z0-9 _-]{1,64}$')
KEEP = 30
EVERY = 600   # seconds between backups of one project


def path_of(name):
    return os.path.join(PROJ, name + '.lba2.json')


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *a):
        pass

    def reply(self, code, body=b'', kind='application/json'):
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if body and self.command != 'HEAD':
            self.wfile.write(body)

    def project_name(self):
        m = re.match(r'^/api/project/([^/?]+)', self.path)
        if not m:
            return None
        from urllib.parse import unquote
        n = unquote(m.group(1))
        return n if NAME.match(n) else None

    def do_GET(self):
        if self.path.startswith('/api/projects'):
            os.makedirs(PROJ, exist_ok=True)
            out = []
            for f in sorted(os.listdir(PROJ)):
                if f.endswith('.lba2.json'):
                    st = os.stat(os.path.join(PROJ, f))
                    out.append({'name': f[:-len('.lba2.json')], 'saved': int(st.st_mtime * 1000), 'size': st.st_size})
            return self.reply(200, json.dumps(out).encode())
        if self.path.startswith('/api/project/'):
            n = self.project_name()
            if not n:
                return self.reply(400, b'{"error":"bad name"}')
            p = path_of(n)
            if not os.path.exists(p):
                return self.reply(404, b'{"error":"none"}')
            with open(p, 'rb') as f:
                return self.reply(200, f.read())
        return super().do_GET()

    def do_PUT(self):
        n = self.project_name()
        if not n:
            return self.reply(400, b'{"error":"bad name"}')
        size = int(self.headers.get('Content-Length') or 0)
        if size <= 0 or size > 200 * 1024 * 1024:
            return self.reply(400, b'{"error":"bad size"}')
        body = self.rfile.read(size)
        try:
            j = json.loads(body)
            assert j.get('app') == 'lba2-editor project'
        except Exception:
            return self.reply(400, b'{"error":"not a project"}')
        os.makedirs(BACK, exist_ok=True)
        p = path_of(n)
        if os.path.exists(p):   # the one before, kept now and then
            last = sorted(f for f in os.listdir(BACK) if f.startswith(n + '-') and f.endswith('.lba2.json'))
            newest = os.path.getmtime(os.path.join(BACK, last[-1])) if last else 0
            if time.time() - newest > EVERY:
                shutil.copy2(p, os.path.join(BACK, f"{n}-{time.strftime('%Y%m%d-%H%M%S')}.lba2.json"))
                last = sorted(f for f in os.listdir(BACK) if f.startswith(n + '-') and f.endswith('.lba2.json'))
                for old in last[:-KEEP]:
                    os.remove(os.path.join(BACK, old))
        tmp = p + '.tmp'
        with open(tmp, 'wb') as f:
            f.write(body)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, p)
        return self.reply(200, json.dumps({'ok': True, 'saved': int(os.path.getmtime(p) * 1000)}).encode())


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    os.makedirs(PROJ, exist_ok=True)
    print(f'serving {HERE} on http://127.0.0.1:{port}  (projects: {PROJ})', flush=True)
    http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Handler, directory=HERE)).serve_forever()
