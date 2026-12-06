# Step 14: the hotbar keeps your numbers. A piece goes on the number you choose: right-click it in the build menu and pick
# a number, or drag it onto one (dragging one number onto another swaps them). Picking from the menu fills the first free
# number only; nothing shuffles. Right-click a number to clear it.
#   python s14_hotslots.py [file]      (default work.html copy in next.html)
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch(sys.argv[1] if len(sys.argv) > 1 else 'next.html')

P.one("""  if (fromMenu) {   // onto the hotbar: at the front, once
    const H = (uiCfg.hot[isle.name] = (uiCfg.hot[isle.name] || []).filter(h => !(h.c === it.c && String(h.id) === String(it.id))));
    H.unshift({ c: it.c, id: it.id }); H.length = Math.min(H.length, 9); saveUi();
    bbMenu(false);
  }""", """  if (fromMenu) {   // onto the hotbar, the first free number, if it is not on it yet (right-click or drag: the number you choose)
    const H = bbHot(isle); if (!H.some(h => bbSame(h, it))) { const i = H.findIndex(h => !h); if (i >= 0) { H[i] = { c: it.c, id: it.id }; saveUi(); } }
    bbMenu(false);
  }""")
P.one("""// ---- the hotbar
function bbHotRender() {
  const el = opt('bbHot'); if (!el) return;
  const isle = bbIsle(), H = isle ? (uiCfg.hot[isle.name] || []).map(h => bbFind(h.c, h.id)) : [];""", """// ---- the hotbar: nine numbers, each a piece or empty (kept per island)
const bbSame = (h, it) => !!h && !!it && h.c === it.c && String(h.id) === String(it.id);
function bbHot(isle) {
  const H = (uiCfg.hot[isle.name] || []).slice(0, 9); while (H.length < 9) H.push(null);
  for (let i = 0; i < 9; i++) if (H[i] && !H[i].c) H[i] = null;
  return (uiCfg.hot[isle.name] = H);
}
function bbAssign(it, slot) {   // a piece onto a number (off any other number it was on)
  const isle = bbIsle(); if (!isle || !it || slot < 0 || slot > 8) return;
  const H = bbHot(isle); for (let i = 0; i < 9; i++) if (bbSame(H[i], it)) H[i] = null;
  H[slot] = { c: it.c, id: it.id }; saveUi(); bbHotRender(); status(`${it.name} is on ${slot + 1} now.`);
}
function bbHotRender() {
  const el = opt('bbHot'); if (!el) return;
  const isle = bbIsle(), H = isle ? bbHot(isle).map(h => h ? bbFind(h.c, h.id) : null) : [];""")
P.one("""    html += it ? `<button class="bb-slot${bbInHand(it) ? ' on' : ''}" data-slot="${i}" title="${esc(it.name)}${it.sub ? ' · ' + esc(it.sub) : ''} (${i + 1})">${it.pic}<i>${i + 1}</i></button>`
      : `<span class="bb-slot empty" title="Pick pieces in the build menu (B): the last nine are kept here"><i>${i + 1}</i></span>`; }""",
"""    html += it ? `<button class="bb-slot${bbInHand(it) ? ' on' : ''}" data-slot="${i}" draggable="true" title="${esc(it.name)}${it.sub ? ' · ' + esc(it.sub) : ''} (${i + 1}) · drag it onto another number to swap · right-click to clear">${it.pic}<i>${i + 1}</i></button>`
      : `<span class="bb-slot empty" data-drop="${i}" title="Number ${i + 1}: drag a piece here from the build menu (B), or right-click one there"><i>${i + 1}</i></span>`; }""")
P.one("""    html += its.map(it => `<div class="bb-cell${bbInHand(it) ? ' on' : ''}" data-c="${it.c}" data-id="${esc(String(it.id))}" title="${esc(it.tip || it.name)}${it.del ? ' · × takes it out' : ''}">""",
      """    html += its.map(it => `<div class="bb-cell${bbInHand(it) ? ' on' : ''}" draggable="true" data-c="${it.c}" data-id="${esc(String(it.id))}" title="${esc(it.tip || it.name)} · drag it onto a number, or right-click${it.del ? ' · × takes it out' : ''}">""")
# the menu stays open while you pick a number in a right-click menu
P.one("document.addEventListener('pointerdown', e => { if (bld.open && !opt('buildMenu').contains(e.target) && !opt('bbOpen').contains(e.target)) bbMenu(false); }, true);",
      "document.addEventListener('pointerdown', e => { if (bld.open && !opt('buildMenu').contains(e.target) && !opt('bbOpen').contains(e.target) && !opt('ctxMenu').contains(e.target) && !opt('bbHot').contains(e.target)) bbMenu(false); }, true);")
# Shift+A's recent pieces: the numbers that hold one
P.one("isle = bbIsle(), H = (uiCfg.hot[isle.name] || []).map(h => bbFind(h.c, h.id)).filter(Boolean);", "isle = bbIsle(), H = bbHot(isle).filter(Boolean).map(h => bbFind(h.c, h.id)).filter(Boolean);")
# the right-click menu's actions: a number, clear a number, in hand
P.one("""  const [, c, ...rest] = b.dataset.a.split(':'), id = rest.join(':');""", """  const [, c, ...rest] = b.dataset.a.split(':'), id = rest.join(':');
  if (c === 'slot') { const [n, cc, ...ri] = rest, rid = ri.join(':'); bbAssign(bbFind(cc, cc === 'models' ? +rid : rid), +n); return; }
  if (c === 'clear') { const isle = bbIsle(); if (isle) { bbHot(isle)[+id] = null; saveUi(); bbHotRender(); } return; }
  if (c === 'take') { const [cc, ...ri] = rest, rid = ri.join(':'); bbTake(bbFind(cc, cc === 'models' ? +rid : rid), false); return; }""")
i = P.s.rindex("</script>")
P.s = P.s[:i] + r"""
// a piece onto a number: right-click it in the build menu, or drag it there; numbers swap by dragging; right-click a number
function bbSlotMenu(x, y, it) {
  const isle = bbIsle(); if (!isle || !it) return; const H = bbHot(isle).map(h => h ? bbFind(h.c, h.id) : null);
  ctxm.hit = { build: true };
  ctxShow(x, y, { title: it.name, sub: 'put it on a number of the hotbar', groups: [
    H.map((h, i) => CM(`bb:slot:${i}:${it.c}:${it.id}`, `${i + 1}  ·  ${h ? h.name : 'empty'}`, { on: bbSame(h, it), icon: h ? '' : '·', tip: h && !bbSame(h, it) ? `Instead of ${h.name}` : '' })),
    [CM(`bb:take:${it.c}:${it.id}`, 'Take it in hand', { icon: '✋' })]] });
}
opt('bbGrid').addEventListener('contextmenu', e => {
  const c = e.target.closest('.bb-cell'); if (!c) return; e.preventDefault();
  bbSlotMenu(e.clientX, e.clientY, bbFind(c.dataset.c, c.dataset.c === 'models' ? +c.dataset.id : c.dataset.id));
});
opt('bbHot').addEventListener('contextmenu', e => {
  const b = e.target.closest('[data-slot]'); if (!b) { e.preventDefault(); return; } e.preventDefault();
  const isle = bbIsle(), h = isle && bbHot(isle)[+b.dataset.slot], it = h && bbFind(h.c, h.id); if (!it) return;
  ctxm.hit = { build: true };
  ctxShow(e.clientX, e.clientY, { title: `${+b.dataset.slot + 1}  ·  ${it.name}`, sub: 'on the hotbar', groups: [
    [CM(`bb:take:${it.c}:${it.id}`, 'Take it in hand', { icon: '✋', key: String(+b.dataset.slot + 1) })],
    [CM(`bb:clear:${b.dataset.slot}`, 'Clear this number', { icon: '✕', danger: true })]] });
});
const bbDrag = { it: null, from: -1 };
opt('bbGrid').addEventListener('dragstart', e => {
  const c = e.target.closest('.bb-cell'); if (!c) return;
  bbDrag.it = bbFind(c.dataset.c, c.dataset.c === 'models' ? +c.dataset.id : c.dataset.id); bbDrag.from = -1;
  e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', 'lba2-piece'); const img = c.querySelector('img'); if (img) e.dataTransfer.setDragImage(img, 32, 32);
  opt('bbHot').classList.add('dropping');
});
opt('bbHot').addEventListener('dragstart', e => {
  const b = e.target.closest('[data-slot]'); if (!b) return; const isle = bbIsle(), h = isle && bbHot(isle)[+b.dataset.slot];
  bbDrag.it = h ? bbFind(h.c, h.id) : null; bbDrag.from = +b.dataset.slot; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'lba2-piece');
  opt('bbHot').classList.add('dropping');
});
document.addEventListener('dragend', () => { bbDrag.it = null; bbDrag.from = -1; opt('bbHot').classList.remove('dropping'); for (const s of opt('bbHot').querySelectorAll('.drop-on')) s.classList.remove('drop-on'); });
const bbDropSlot = e => { const s = e.target.closest('[data-slot], [data-drop]'); return s ? { el: s, n: +(s.dataset.slot ?? s.dataset.drop) } : null; };
opt('bbHot').addEventListener('dragover', e => { const s = bbDropSlot(e); if (!s || !bbDrag.it) return; e.preventDefault(); e.dataTransfer.dropEffect = bbDrag.from >= 0 ? 'move' : 'copy';
  for (const x of opt('bbHot').querySelectorAll('.drop-on')) if (x !== s.el) x.classList.remove('drop-on'); s.el.classList.add('drop-on'); });
opt('bbHot').addEventListener('dragleave', e => { const s = bbDropSlot(e); if (s && !s.el.contains(e.relatedTarget)) s.el.classList.remove('drop-on'); });
opt('bbHot').addEventListener('drop', e => {
  const s = bbDropSlot(e); if (!s || !bbDrag.it) return; e.preventDefault();
  const isle = bbIsle(); if (!isle) return;
  if (bbDrag.from >= 0) {   // number onto number: they swap
    const H = bbHot(isle), a = H[bbDrag.from]; H[bbDrag.from] = H[s.n]; H[s.n] = a; saveUi(); bbHotRender(); status(`Swapped ${bbDrag.from + 1} and ${s.n + 1}.`);
  } else bbAssign(bbDrag.it, s.n);
});
""" + P.s[i:]; P.n += 1
# the page's "drop files here" only for files (not a piece dragged onto a number)
P.one("""window.addEventListener('dragenter', e => { e.preventDefault(); dragDepth++; drop.classList.add('on'); });
window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; drop.classList.remove('on'); } });
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => { e.preventDefault(); dragDepth = 0; drop.classList.remove('on'); openFiles([...e.dataTransfer.files]); });""",
"""const dragFiles = e => !!e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');   // (files from outside, not a piece of the build menu)
window.addEventListener('dragenter', e => { if (!dragFiles(e)) return; e.preventDefault(); dragDepth++; drop.classList.add('on'); });
window.addEventListener('dragleave', e => { if (!dragFiles(e)) return; if (--dragDepth <= 0) { dragDepth = 0; drop.classList.remove('on'); } });
window.addEventListener('dragover', e => { if (dragFiles(e)) e.preventDefault(); });
window.addEventListener('drop', e => { if (!dragFiles(e)) return; e.preventDefault(); dragDepth = 0; drop.classList.remove('on'); openFiles([...e.dataTransfer.files]); });""")
P.one("</style>", """
  /* ---- step 14: numbers you choose (drag or right-click) */
  .bb-cell[draggable="true"] { -webkit-user-drag: element; }
  .bb-cell img, .bb-slot img { -webkit-user-drag: none; pointer-events: none; }
  #bbHot.dropping .bb-slot { border-style: dashed; border-color: var(--muted); opacity: 1; }
  #bbHot .bb-slot.drop-on { border-style: solid; border-color: var(--accent); background: var(--on-bg); box-shadow: 0 0 0 1px var(--accent) inset; }
</style>""")
P.save()
