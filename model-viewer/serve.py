"""The editor's local server: serves tools/model-viewer as before, and keeps project files on disk.

    python serve.py [port]            (default 8765, 127.0.0.1 only)

Projects live in <repo>/projects/<name>.lba2.json (local only: they hold edited game models, never commit them).
  GET  /api/projects              the list: [{ name, saved, size }]
  GET  /api/project/<name>        the file (404 if there is none)
  PUT  /api/project/<name>        writes it (to a temporary file of its own, then swapped in, so a crash never
                                  leaves half a file; one write at a time). Header X-Base-Saved: the "saved" stamp
                                  of the file the page last read or wrote; if the file on disk has another one (a
                                  second tab or window wrote it since), 409 and nothing is written.
                                  At most every 10 minutes the previous one is kept in projects/backups/ as
                                  <name>-YYYYMMDD-HHMMSS.lba2.json: the newest 20, then one an hour for a day, then
                                  one a day for 30 days
  POST /api/backup/<name>         keeps the file as it is now in projects/backups/ (before an import)
  PUT  /api/export/<stamp>/<FILE>  a changed game file (File > Export changed game files) into <repo>/exports/<stamp>/
                                  (stamp YYYYMMDD-HHMMSS; FILE a game file name: .HQR, .ILE or .OBL). Never the game folder
Names: letters, digits, space, - and _ only.
"""
import sys, os, re, json, time, shutil, http.server, functools, tempfile, threading

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
PROJ = os.path.join(REPO, 'projects')
BACK = os.path.join(PROJ, 'backups')
EXPORTS = os.path.join(REPO, 'exports')
EXPORT_NAME = re.compile(r'^/api/export/(\d{8}-\d{6})/([A-Za-z0-9_]{1,40}\.(?:HQR|ILE|OBL|hqr|ile|obl))$')
NAME = re.compile(r'^[A-Za-z0-9 _-]{1,64}$')
KEEP = 20          # the newest backups kept as they are; older: one an hour for a day, one a day for 30 days
EVERY = 600   # seconds between backups of one project
WRITE = threading.Lock()   # one write at a time (the server answers several requests at once)


def backups_of(name):
    """[(time, file)] of this project's backups, newest first (only its own: 'main' never takes 'main-old''s)."""
    pat = re.compile('^' + re.escape(name) + r'-(\d{8}-\d{6})\.lba2\.json$'); out = []
    for f in os.listdir(BACK) if os.path.isdir(BACK) else []:
        m = pat.match(f)
        if m:
            try: out.append((time.mktime(time.strptime(m.group(1), '%Y%m%d-%H%M%S')), f))
            except ValueError: pass
    return sorted(out, reverse=True)


def prune(name):
    now, keep, seen = time.time(), set(), set()
    bs = backups_of(name)
    for i, (t, f) in enumerate(bs):
        age = now - t
        if i < KEEP: keep.add(f); continue
        slot = ('h', int(t // 3600)) if age < 86400 else ('d', time.strftime('%Y%m%d', time.localtime(t))) if age < 30 * 86400 else None
        if slot and slot not in seen: seen.add(slot); keep.add(f)
    for t, f in bs:
        if f not in keep: os.remove(os.path.join(BACK, f))


def saved_stamp(p):
    """The "saved" stamp near the top of a project file (it is written first after app and v)."""
    try:
        with open(p, 'rb') as f: head = f.read(400).decode('utf-8', 'replace')
        m = re.search(r'"saved"\s*:\s*"([^"]*)"', head); return m.group(1) if m else None
    except OSError: return None


def keep_backup(name, p):
    os.makedirs(BACK, exist_ok=True)
    shutil.copy2(p, os.path.join(BACK, f"{name}-{time.strftime('%Y%m%d-%H%M%S')}.lba2.json")); prune(name)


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
        m = EXPORT_NAME.match(self.path)
        if m:   # an exported game file
            size = int(self.headers.get('Content-Length') or 0)
            if size <= 0 or size > 200 * 1024 * 1024:
                return self.reply(400, b'{"error":"bad size"}')
            body = self.rfile.read(size); d = os.path.join(EXPORTS, m.group(1)); os.makedirs(d, exist_ok=True)
            fd, tmp = tempfile.mkstemp(dir=d, suffix='.tmp')
            with os.fdopen(fd, 'wb') as f:
                f.write(body); f.flush(); os.fsync(f.fileno())
            os.replace(tmp, os.path.join(d, m.group(2).upper()))
            return self.reply(200, b'{"ok":true}')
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
        with WRITE:
            base = self.headers.get('X-Base-Saved')
            if base is not None and os.path.exists(p):   # written by someone else since this page last saw it: not over it
                cur = saved_stamp(p)
                if base and cur and cur != base:
                    return self.reply(409, json.dumps({'error': 'changed', 'saved': cur}).encode())
            if os.path.exists(p):   # the one before, kept now and then
                bs = backups_of(n)
                if not bs or time.time() - os.path.getmtime(os.path.join(BACK, bs[0][1])) > EVERY:
                    keep_backup(n, p)
            fd, tmp = tempfile.mkstemp(dir=PROJ, prefix=n + '.', suffix='.tmp')
            try:
                with os.fdopen(fd, 'wb') as f:
                    f.write(body); f.flush(); os.fsync(f.fileno())
                os.replace(tmp, p)
            except Exception:
                if os.path.exists(tmp): os.remove(tmp)
                raise
        return self.reply(200, json.dumps({'ok': True, 'saved': int(os.path.getmtime(p) * 1000)}).encode())

    def do_POST(self):
        m = re.match(r'^/api/backup/([^/?]+)', self.path)
        from urllib.parse import unquote
        n = unquote(m.group(1)) if m else None
        if not n or not NAME.match(n):
            return self.reply(400, b'{"error":"bad name"}')
        p = path_of(n)
        if not os.path.exists(p):
            return self.reply(404, b'{"error":"none"}')
        with WRITE:
            keep_backup(n, p)
        return self.reply(200, b'{"ok":true}')


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    os.makedirs(PROJ, exist_ok=True)
    print(f'serving {HERE} on http://127.0.0.1:{port}  (projects: {PROJ})', flush=True)
    http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Handler, directory=HERE)).serve_forever()
