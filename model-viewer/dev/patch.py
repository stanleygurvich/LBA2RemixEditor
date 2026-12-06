"""Scripted edits to the editor's source pieces (src/), by exact text: each edit must match exactly once across all the
pieces (or n times), or it stops before writing anything. Then the page is rebuilt (make.py).

    from patch import Patch
    P = Patch()                     # all of src/
    P.one(old, new)                 # replace one exact piece of text (n=2: exactly two places)
    P.after(marker, text) / P.before(marker, text)
    el = P.take('ipAddBar')         # cut a whole element of the markup (src/page/body.html) out by its id
    P.save()                        # write the changed pieces and rebuild index.html

For hand edits, edit the pieces directly and run `python make.py`. The steps in dev/redesign/ are history: they patched
the single work.html the editor used to be, before it was split into src/ (2026-12-06).
"""
import os, re, subprocess, sys
MV = 'G:/LBA2RT GIT/tools/model-viewer/'
SRC = MV + 'src/'
CRLF, LF = '\r\n', '\n'


class Patch:
    def __init__(self, name=None):
        order = [l.strip() for l in open(SRC + 'order.txt', encoding='utf-8') if l.strip() and not l.startswith('#')]
        raw = {n: open(SRC + n, encoding='utf-8', newline='').read() for n in order}
        self.crlf = {n: CRLF in t for n, t in raw.items()}   # (pieces with Windows line ends: matched and kept as they are)
        self.files = {n: t.replace(CRLF, LF) for n, t in raw.items()}
        self.changed = set(); self.n = 0

    def _find(self, a):
        hits = [(n, s.count(a)) for n, s in self.files.items() if a in s]
        return hits, sum(c for _, c in hits)

    def one(self, a, b, n=1):
        hits, c = self._find(a)
        assert c == n, f'expected {n} match(es), found {c}: {a[:110]!r}'
        for name, _ in hits:
            self.files[name] = self.files[name].replace(a, b); self.changed.add(name)
        self.n += 1

    def has(self, a): return self._find(a)[1] > 0
    def after(self, marker, text): self.one(marker, marker + text)
    def before(self, marker, text): self.one(marker, text + marker)

    def span(self, id_, name='page/body.html'):
        s = self.files[name]
        m = re.search(r'<([a-z0-9]+)\b[^<>]*\bid="' + re.escape(id_) + r'"', s)
        assert m, f'no element with id {id_}'
        tag = m.group(1); i = m.start(); depth = 0
        for t in re.finditer(r'<(/?)' + tag + r'\b[^<>]*?(/?)>', s[i:]):
            if t.group(1): depth -= 1
            elif not t.group(2): depth += 1
            if depth == 0: return i, i + t.end()
        raise AssertionError(f'element {id_} never closes')

    def get(self, id_):
        a, b = self.span(id_); return self.files['page/body.html'][a:b]

    def take(self, id_):
        a, b = self.span(id_); s = self.files['page/body.html']; el = s[a:b]
        self.files['page/body.html'] = s[:a] + s[b:]; self.changed.add('page/body.html'); self.n += 1; return el

    def put(self, id_, new):
        a, b = self.span(id_); s = self.files['page/body.html']
        self.files['page/body.html'] = s[:a] + new + s[b:]; self.changed.add('page/body.html'); self.n += 1

    def save(self, build=True):
        for name in self.changed:
            t = self.files[name]; open(SRC + name, 'w', encoding='utf-8', newline='').write(t.replace(LF, CRLF) if self.crlf[name] else t)
        print(f'patched {len(self.changed)} piece(s), {self.n} edit(s): ' + ', '.join(sorted(self.changed)))
        if build:
            r = subprocess.run([sys.executable, MV + 'make.py'], capture_output=True, text=True); print((r.stdout + r.stderr).strip())
            if r.returncode: raise SystemExit('the page was not rebuilt')
