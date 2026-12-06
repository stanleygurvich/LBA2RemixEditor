"""Builds probe.html: index.html with every top-level function of the editor wrapped to count its calls and time (self and
inclusive), to find where the time goes. Never committed or used for work: open http://127.0.0.1:8765/probe.html?nodisk,
do the slow thing, then read window.__perf.top(40) (by 'self', 'incl' or 'max'). Delete probe.html when done.
    python dev/perf_probe.py [name ...]      (names: functions left unwrapped, the tiny ones called millions of times)
"""
import re, sys
MV ='G:/LBA2RT GIT/tools/model-viewer/'
order = [l.strip() for l in open(MV + 'src/order.txt', encoding='utf-8') if l.strip() and not l.startswith('#')]
names = []
for n in order:
    if not n.endswith('.js'): continue
    s = open(MV + 'src/' + n, encoding='utf-8').read()
    names += re.findall(r'^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(', s, re.M)
skip = {'perfWrap', *sys.argv[1:]}
lines = ["""
// ---- perf probe (dev/perf_probe.py): not part of the editor ----
const __perfStats = new Map(), __perfStack = [];
function __perfWrap(name, fn) {
  if (typeof fn !== 'function') return fn;
  const w = function (...a) {
    if (new.target) return Reflect.construct(fn, a, new.target);
    const t0 = performance.now(); __perfStack.push(0);
    try { return fn.apply(this, a); }
    finally {
      const d = performance.now() - t0, child = __perfStack.pop(); if (__perfStack.length) __perfStack[__perfStack.length - 1] += d;
      let s = __perfStats.get(name); if (!s) __perfStats.set(name, s = { n: 0, incl: 0, self: 0, max: 0 });
      s.n++; s.incl += d; s.self += d - child; if (d > s.max) s.max = d;
    }
  };
  return w;
}"""]
for n in names:
    if n in skip: continue
    lines.append(f"try {{ {n} = __perfWrap('{n}', {n}); }} catch (e) {{ }}")
lines.append("""window.__perf = { stats: __perfStats, reset() { __perfStats.clear(); },
  top(k = 30, by = 'self') { return [...__perfStats].sort((a, b) => b[1][by] - a[1][by]).slice(0, k).map(([n, s]) => `${n}: ${s.n}x self ${s.self.toFixed(0)} incl ${s.incl.toFixed(0)} max ${s.max.toFixed(1)}`); } };
// a user's project in the test page's own storage (never on a page with a project on disk: check __perf.diskBoot.on is
// false first): await __perf.projectOpenText(await (await fetch(<a copy served elsewhere>)).text(), 'name') reloads it
window.__perf.journalRestore = typeof journalRestore === 'function' ? journalRestore : null;
window.__perf.projectOpenText = projectOpenText; window.__perf.diskBoot = diskBoot; window.__perf.projectGather = projectGather;
// ---- end of the perf probe ----
""")
html = open(MV + 'index.html', encoding='utf-8', newline='').read()
i = html.rindex('</script>')
open(MV + 'probe.html', 'w', encoding='utf-8', newline='').write(html[:i] + '\n'.join(lines) + '\n' + html[i:])
print('probe.html:', len(names), 'functions wrapped')
