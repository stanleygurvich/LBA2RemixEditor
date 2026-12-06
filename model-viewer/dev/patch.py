"""Patching the editor's page by exact text (each edit must match exactly once, or it stops before writing anything).

    from patch import Patch
    P = Patch('next.html')          # the file under tools/model-viewer to change
    P.one(old, new)                 # replace one exact piece of text (n=2: exactly two places)
    el = P.take('ipAddBar')         # cut a whole element out by its id (returns its markup)
    P.after(marker, text) / P.before(marker, text)
    P.save()

The redesign's steps are in dev/redesign/, run in order on a fresh copy of work.html (see dev/redesign/build.py).
"""
import re
MV = 'G:/LBA2RT GIT/tools/model-viewer/'
class Patch:
    def __init__(self, name='next.html'):
        self.p = MV + name; self.s = open(self.p, encoding='utf-8').read(); self.n = 0
    def one(self, a, b, n=1):
        c = self.s.count(a)
        assert c == n, f'expected {n} match(es), found {c}: {a[:110]!r}'
        self.s = self.s.replace(a, b); self.n += 1
    def has(self, a): return a in self.s
    def span(self, id_):
        """(start, end) of the element with this id, from its '<' to the end of its closing tag."""
        m = re.search(r'<([a-z0-9]+)\b[^<>]*\bid="' + re.escape(id_) + r'"', self.s)
        assert m, f'no element with id {id_}'
        tag = m.group(1); i = m.start(); depth = 0
        for t in re.finditer(r'<(/?)' + tag + r'\b[^<>]*?(/?)>', self.s[i:]):
            if t.group(1): depth -= 1
            elif not t.group(2): depth += 1
            if depth == 0: return i, i + t.end()
        raise AssertionError(f'element {id_} never closes')
    def get(self, id_):
        a, b = self.span(id_); return self.s[a:b]
    def take(self, id_):
        a, b = self.span(id_); el = self.s[a:b]; self.s = self.s[:a] + self.s[b:]; self.n += 1; return el
    def put(self, id_, new):
        a, b = self.span(id_); self.s = self.s[:a] + new + self.s[b:]; self.n += 1
    def after(self, marker, text): self.one(marker, marker + text)
    def before(self, marker, text): self.one(marker, text + marker)
    def save(self):
        open(self.p, 'w', encoding='utf-8').write(self.s); print('saved', self.p.split('/')[-1], '·', self.n, 'edits ·', len(self.s), 'bytes')
