# Step 6: what still measured the old floating panels. A room fits the whole view (the panels are beside it now); the
# model picker opens above the Objects bar, where its button is.
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch('next.html')
P.one("""  // fit the room between the toolbar and the status line, and beside the block panel when it is open
  const tb = document.getElementById('toolbar'), side = Math.max(0, ...['blockPanel', 'scriptPanel', 'actorPanel', 'zonePanel'].map(id => document.getElementById(id)).filter(p => !p.hidden).map(p => p.offsetWidth + 20));
  const top = tb.offsetTop + tb.offsetHeight + 10, W = isoCanvas.clientWidth - side, H = isoCanvas.clientHeight - top - 40;""",
"""  // fit the room in the view (the panels are beside it, in the dock), beside the scripts when they are open
  const sp = document.getElementById('scriptPanel'), side = sp.hidden ? 0 : sp.offsetWidth + 20;
  const top = 10, W = isoCanvas.clientWidth - side, H = isoCanvas.clientHeight - top - 14;""")
a = P.s.index("function placeModelPick() {"); b = P.s.index("function renderModelPick() {", a)
P.s = P.s[:a] + """function placeModelPick() {   // above the Objects bar (its button is there), or in the middle of the view
  const m = opt('modelPick'), b = opt('objBar').getBoundingClientRect(), v = view.getBoundingClientRect(), w = m.offsetWidth || 430, h = m.offsetHeight || 400;
  const left = (b.width ? b.left + b.width / 2 : v.left + v.width / 2) - w / 2, top = b.width ? b.top - h - 8 : v.top + 60;
  m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, left)) + 'px'; m.style.top = Math.max(8, Math.min(window.innerHeight - h - 8, top)) + 'px';
}
""" + P.s[b:]; P.n += 1
P.save()
