# Step 10: quieter. Our own thin rounded scrollbars and dark form controls; the emitter's settings move from a box floating
# over the browser into the dock; shared/unique says itself in one line; the browser's edges stay put.
#   python s10_tidy.py [file]      (default next.html)
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, MV
P = Patch(sys.argv[1] if len(sys.argv) > 1 else 'next.html')
R = MV + 'dev/redesign/'

# ---- the emitter's panel: into the dock, first among the panels (shown in front while an emitter is picked)
em = P.take('emitPanel')
P.one('''    <div class="dock-pane" data-pane="edit">
''', '''    <div class="dock-pane" data-pane="edit">
    ''' + em + '\n')
P.one("const DOCK_NAMES = { bodyPanel: 'Model',", "const DOCK_NAMES = { emitPanel: 'Emitter', bodyPanel: 'Model',")
P.one("""  el.hidden = !E || playing || state.mode !== 'isle';
  if (!E || emitters.panelFor === E.id) return;""", """  const off = !E || playing || state.mode !== 'isle'; if (el.hidden !== off) el.hidden = off;   // (only a change: it runs every frame, and the dock watches)
  if (!E || emitters.panelFor === E.id) return;""")
P.one("""  el.innerHTML = `<div class="ep-head"><b>${K.icon} ${esc(K.name)}</b><span class="muted">emitter</span><button data-ep="close" title="Close (it stays where it is)">✕</button></div>""",
      """  el.innerHTML = `<div class="ep-head"><h2>${K.icon} ${esc(K.name)}</h2><span class="muted">emitter</span><button data-ep="close" title="Back to the tool (it stays where it is)">✕</button></div>""")
P.one("""    <div class="ep-note">The ring shows the field (hidden in Play). Click its gem for this again; drag the arrows to move it.</div>`;""",
      """    <div class="ep-note hint dock-tip">The ring shows the field (hidden in Play). Click its gem for this again; drag the arrows to move it.</div>`;""")
# the Objects bar stays while the emitter's settings are in front (its arrows move it)
P.one("setHid(opt('objBar'), !(shown === ip && !opt('ipObjects').hidden));", "setHid(opt('objBar'), !(!ip.hidden && !opt('ipObjects').hidden));")
# the dock's tab: a short name
P.one("const name = !shown ? 'Edit' : shown === ip ? opt('ipTitle').textContent : DOCK_NAMES[shown.id] || 'Edit';",
      "const name = !shown ? 'Edit' : shown === ip ? ({ 'Objects & lights': 'Objects' }[opt('ipTitle').textContent] || opt('ipTitle').textContent) : DOCK_NAMES[shown.id] || 'Edit';")

# ---- shared or unique, in one line (the long explanation in the buttons' tips)
P.one("""  if (uniqObjs.has(decorKey(isle, sec, d))) return '<b>Unique</b><span class="muted">only this object changes: its light, glows and look are its own</span>'
    + `<button data-sc="all" title="Its light, glows and look become model ${d.body}'s, so every copy has them; it shares again">Use on every copy</button>`
    + `<button data-sc="share" title="Drop its own light, glows and look: it takes model ${d.body}'s again">Share again</button>`;
  return `<b>Shared</b><span class="muted">${n > 1 ? `what you change changes all ${n} copies of model ${d.body}` : `the only copy of model ${d.body} here`}</span>`
    + '<button data-sc="uniq" title="It keeps a copy of the light, glows and look it has now, and from then on changes on its own">Make this one unique</button>';""",
"""  if (uniqObjs.has(decorKey(isle, sec, d))) return '<b>Unique</b><span class="muted" title="Only this object changes: its light, glows and look are its own">changes on its own</span>'
    + `<button data-sc="all" title="Its light, glows and look become model ${d.body}'s, so every copy has them; it shares again">To every copy</button>`
    + `<button data-sc="share" title="Drop its own light, glows and look: it takes model ${d.body}'s again">Share</button>`;
  return `<b>Shared</b><span class="muted" title="${n > 1 ? `What you change changes all ${n} copies of model ${d.body}` : `The only copy of model ${d.body} here`}">${n > 1 ? `with ${n - 1} other cop${n === 2 ? 'y' : 'ies'}` : 'the only copy'}</span>`
    + '<button data-sc="uniq" title="It keeps a copy of the light, glows and look it has now, and from then on changes on its own">Make unique</button>';""")

# ---- styles: the emitter's old floating frame goes; the step's sheet comes in last
P.one("  #emitPanel { position: fixed; left: 12px; top: 56px; width: 280px; z-index: 25;", "  #emitPanel { width: 280px;")
P.one("</style>", open(R + 'tidy.css', encoding='utf-8').read() + "</style>")
P.save()
