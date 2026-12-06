"""Builds the editor's page from its source pieces.

    python make.py            join src/ (in the order of src/order.txt) into index.html, check the script parses
    python make.py --no-check skip the parse check (it needs node)

The editor is one page (one <style>, one module script, so every piece shares one scope), but it is kept as pieces under
src/: page/ (the head, the markup, the tail), css/ (the styles, by layer), js/ (the script, by subsystem). Edit a piece,
run this, reload the page. index.html is what the server shows; never edit it by hand (it is overwritten).
"""
import os, sys, subprocess, tempfile, re
MV = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(MV, 'src')


def build():
    order = [l.strip() for l in open(os.path.join(SRC, 'order.txt'), encoding='utf-8') if l.strip() and not l.startswith('#')]
    parts = []
    for n in order:
        p = os.path.join(SRC, n)
        if not os.path.exists(p):
            sys.exit(f'make: {n} is listed in src/order.txt but missing')
        parts.append(open(p, 'rb').read())
    page = b''.join(parts)
    on_disk = set()
    for d, _, fs in os.walk(SRC):
        for f in fs:
            r = os.path.relpath(os.path.join(d, f), SRC).replace('\\', '/')
            if r != 'order.txt' and not r.endswith('.md'):
                on_disk.add(r)
    stray = sorted(on_disk - set(order))
    if stray:
        print('make: not in src/order.txt (left out):', ', '.join(stray))
    return page, order


def check(page):
    """The module script must parse (node --check: syntax only, imports are not resolved)."""
    s = page.decode('utf-8')
    m = re.search(r'<script type="module">\r?\n(.*)</script>', s, re.S)
    if not m:
        sys.exit('make: no module script found')
    with tempfile.NamedTemporaryFile('w', suffix='.mjs', delete=False, encoding='utf-8', newline='') as t:
        t.write(m.group(1)); tmp = t.name
    try:
        r = subprocess.run(['node', '--check', tmp], capture_output=True, text=True)
    except FileNotFoundError:
        print('make: node not found, parse check skipped'); return True
    finally:
        pass
    os.unlink(tmp)
    if r.returncode:
        # map the temp file's line back to the piece it came from
        err = r.stderr; mm = re.search(r':(\d+)\n', err)
        print(err.strip()[:1500])
        if mm:
            line = int(mm.group(1)) + s[:m.start(1)].count('\n')
            print('make: that is line', line, 'of the page:', where(line))
        return False
    return True


def where(line):
    order = [l.strip() for l in open(os.path.join(SRC, 'order.txt'), encoding='utf-8') if l.strip() and not l.startswith('#')]
    n = 0
    for name in order:
        k = open(os.path.join(SRC, name), 'rb').read().count(b'\n')
        if line <= n + k:
            return f'src/{name}:{line - n}'
        n += k
    return '?'


if __name__ == '__main__':
    page, order = build()
    if '--no-check' not in sys.argv and not check(page):
        sys.exit('make: not written (the script does not parse)')
    out = os.path.join(MV, 'index.html')
    old = open(out, 'rb').read() if os.path.exists(out) else b''
    if old != page:
        open(out, 'wb').write(page)
        print(f'make: index.html written ({len(page):,} bytes, {len(order)} pieces)')
    else:
        print('make: index.html already up to date')
