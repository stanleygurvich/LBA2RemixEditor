# Step 3: the panels tidied. The bar of the Objects tool fits one row; the Sculpt panel keeps only what the ground bar has
# not; long how-to texts show with the dock's "?"; kits get a picture; the model editor's switch reads as a tool.
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch('next.html')

# the list's how-to, and the Sculpt panel's, are help (the dock's "?")
P.one('<span class="muted">nearest first · double-click goes there · Ctrl+click picks more</span>', '<span class="muted dock-tip">nearest first · double-click goes there · Ctrl+click picks more</span>')
P.one('<div class="hint">Radius in squares (512 units); [ and ] change it.', '<div class="hint dock-tip">Radius in squares (512 units); [ and ] change it.')
P.one('<div class="hint">Alt+click picks up a square\'s look, sound, code and blocking.', '<div class="hint dock-tip">Alt+click picks up a square\'s look, sound, code and blocking.')
P.one('<div class="hint">Drag to move (in rooms it keeps its height;', '<div class="hint dock-tip">Drag to move (in rooms it keeps its height;')
P.one('<div class="hint">Until then it lives only in the editor.', '<div class="hint dock-tip">Until then it lives only in the editor.')
P.one('<div class="hint">Ctrl+Z undoes each step, a discard too. Changes are kept in the project.</div>', '<div class="hint dock-tip">Ctrl+Z undoes each step, a discard too. Changes are kept in the project.</div>')

# a kit's picture in the Library (its part's, when the part came from the tray)
P.one("""    return `<div class="kit-row${on ? ' on' : ''}${kitEdit.placing === k.id ? ' placing' : ''}" data-id="${k.id}"><span class="kit-name" title="${esc(k.name)}">${esc(k.name)}</span>`""",
"""    const own = k.parts.length === 1 && k.parts[0].own, pic = own ? (kitStore.tray || []).find(t => t.own === own) : null;
    return `<div class="kit-row${on ? ' on' : ''}${kitEdit.placing === k.id ? ' placing' : ''}" data-id="${k.id}">${pic ? `<img class="kit-pic" src="${trayThumb(pic)}" alt="">` : '<span class="kit-pic">&#10070;</span>'}<span class="kit-name" title="${esc(k.name)}">${esc(k.name)}</span>`""")

P.one("</style>", """
  /* ---- step 3: the panels tidied */
  .tool-bar .tb-btn { min-width: 44px; padding: 3px 4px; }
  #ipSculpt > #ipModes, #ipSculpt > .grid2 { display: none; }   /* the ground bar has these */
  #dock #ipSculpt > h2, #dock #ipPaint > h2, #dock #actorPanel > h2, #dock #zonePanel > h2, #dock #blockPanel > h2 { display: none; }   /* the dock's tab names the panel */
  #kitList .kit-row { padding: 2px 4px; gap: 7px; }
  #kitList .kit-pic { width: 26px; height: 26px; flex: none; border-radius: 3px; background: var(--field); display: flex; align-items: center; justify-content: center; color: var(--accent); font-size: 13px; }
  #omFoot { justify-content: flex-start; }
  #toolbar label.tog:has(> #optModelEdit) { border: 1px solid var(--line); }
  #toolbar label.tog:has(> #optModelEdit:checked) { background: var(--on-bg); color: var(--on-fg); border-color: var(--accent); }
  #toolbar label.tog > #optModelEdit { display: none; }
  #toolbar label.tog:has(> #optModelEdit)::before { content: '\270E'; }
  #browser { font-size: 12px; }
  #browser #topSec h1 { text-transform: uppercase; letter-spacing: .08em; font-size: 11px; }
  .ip-acts button { flex: 1 1 auto; }
  #ipFields .grid4 input { width: 100%; }
</style>""")
P.save()
