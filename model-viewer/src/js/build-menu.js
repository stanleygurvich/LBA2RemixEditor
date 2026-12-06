/* ==========================================================================================================
   BUILDING, AS A SURVIVAL GAME'S BUILD MENU, WITH BLENDER'S KEYS.
   The Objects bar holds a hotbar: nine pieces you used last, keys 1–9 take one in hand. B opens the build menu:
   every piece by kind (the island's models, your kits, the parts tray, lights, effects), with a search; pick one and it
   is in hand, on the hotbar too. A piece in hand follows the pointer: Z and X turn it (Shift: finer), a click puts it
   down (Shift+click: more), Esc puts it away.
   Blender's keys: Shift+A adds at the pointer, Shift+D duplicates, H hides what is picked (Alt+H shows all again),
   Tab edits the picked model (and back), N shows or hides the panel, Numpad . goes to what is picked, Home the island.
   ? shows every key.
   ========================================================================================================== */
const bld = { cat: 'models', open: false, emit: null, beta: 0, mouse: null, q: '' };
uiCfg.hot = uiCfg.hot && typeof uiCfg.hot === 'object' && !Array.isArray(uiCfg.hot) ? uiCfg.hot : {};
uiCfg.view = 'scene';   // (kits and parts are in the build menu)
const BB_CATS = [['models', 'Models', '⬢'], ['kits', 'Kits', '❖'], ['parts', 'Parts', '⧉'], ['lights', 'Lights', '✦'], ['effects', 'Effects', '✺']];
const BB_LIGHTS = [['light', 'Light', '✦', 'A light: on the ground it stands above it, on a wall just in front'], ['mood', 'Mood light', '◌', 'Unseen: no glow, no bulb; it only lights the place around it, by day too'], ['face', 'Glowing face', '▣', 'Click a face of an object (a window, a sign): it glows and lights what is in front of it']];
const placeBeta = () => ((Math.round(bld.beta) % 4096) + 4096) % 4096;
function bbIsle() { return state.mode === 'isle' && state.isleShown && state.isleShown.obl ? state.isleShown : null; }
// the pieces of a kind: { c, id, name, sub, pic (html) }
function bbItems(c) {
  const isle = bbIsle(); if (!isle) return [];
  if (c === 'models') {
    const counts = new Map(); for (const s of isle.parsed.sections) for (const d of s.decors) counts.set(d.body, (counts.get(d.body) || 0) + 1);
    const ns = []; for (let n = 0; n < isle.obl.length; n++) if (isleBody(isle, n)) ns.push(n);
    modelThumbs(isle, ns);
    return ns.map(n => ({ c, id: n, name: modelName(isle, n), sub: counts.get(n) ? `×${counts.get(n)}` : isle.obl[n].added ? 'new' : '', pic: `<img src="${mThumbs.url.get(n) || ''}" alt="">` }));
  }
  if (c === 'kits') return kitStore.kits.filter(k => k.isle === isle.name).map(k => {
    const own = k.parts.length === 1 && k.parts[0].own, t = own ? (kitStore.tray || []).find(x => x.own === own) : null;
    return { c, id: k.id, name: k.name, sub: `${k.parts.length} part${k.parts.length === 1 ? '' : 's'}`, pic: t ? `<img src="${trayThumb(t)}" data-thumb="${esc(t.own)}" alt="">` : '<span class="bb-ic">❖</span>', del: true };
  });
  if (c === 'parts') return (kitStore.tray || []).map(t => ({ c, id: t.id, name: t.name, sub: `${t.faces} faces`, pic: `<img src="${trayThumb(t)}" data-thumb="${esc(t.own)}" alt="">`, del: true }));
  if (c === 'lights') return BB_LIGHTS.map(([m, n, ic, tip]) => ({ c, id: m, name: n, sub: '', tip, pic: `<span class="bb-ic">${ic}</span>` }));
  if (c === 'effects') return Object.entries(EMITTER_KINDS).map(([k, K]) => ({ c, id: k, name: K.name, sub: 'emitter', pic: `<span class="bb-ic">${K.icon}</span>` }));
  return [];
}
function bbFind(c, id) { return bbItems(c).find(it => String(it.id) === String(id)) || null; }
// in hand now?
function bbInHand(it) {
  if (!it) return false;
  if (it.c === 'models') return !!isleEdit.adding && isleEdit.addModel === it.id;
  if (it.c === 'kits') return kitEdit.placing === it.id;
  if (it.c === 'parts') return kitEdit.placingPart === it.id;
  if (it.c === 'lights') return lightEdit.adding === it.id;
  if (it.c === 'effects') return bld.emit === it.id;
  return false;
}
function bbPutAway() {
  if (isleEdit.adding) { isleEdit.adding = false; removeGhost(); }
  if (kitEdit.placing) kitStopPlacing(); if (kitEdit.placingPart) trayStopPlacing();
  if (lightEdit.adding) { lightEdit.adding = null; updateLightsUi(); }
  bld.emit = null;
}
// take a piece in hand
function bbTake(it, fromMenu) {
  const isle = bbIsle(); if (!isle || !it) return;
  if (bbInHand(it)) { bbPutAway(); updateIsleUi(); bbHotRender(); return; }   // (again: put it away)
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  if (objEdit && objEdit.on) exitObjEdit();
  bbPutAway();
  if (it.c === 'models') startAdding(it.id);
  else if (it.c === 'kits') kitStartPlacing(it.id);
  else if (it.c === 'parts') trayStartPlacing(it.id);
  else if (it.c === 'lights') setLightAdding(it.id);
  else if (it.c === 'effects') { bld.emit = it.id; status(`Click where the ${it.name.toLowerCase()} go (Shift+click: more; Esc stops).`); }
  if (fromMenu) {   // onto the hotbar, the first free number, if it is not on it yet (right-click or drag: the number you choose)
    const H = bbHot(isle); if (!H.some(h => bbSame(h, it))) { const i = H.findIndex(h => !h); if (i >= 0) { H[i] = { c: it.c, id: it.id }; saveUi(); } }
    bbMenu(false);
  }
  bbHotRender(); bbTurnNote();
}
// ---- the hotbar: nine numbers, each a piece or empty (kept per island)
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
  const isle = bbIsle(), H = isle ? bbHot(isle).map(h => h ? bbFind(h.c, h.id) : null) : [];
  let html = '';
  for (let i = 0; i < 9; i++) { const it = H[i];
    html += it ? `<button class="bb-slot${bbInHand(it) ? ' on' : ''}" data-slot="${i}" draggable="true" title="${esc(it.name)}${it.sub ? ' · ' + esc(it.sub) : ''} (${i + 1}) · drag it onto another number to swap · right-click to clear">${it.pic}<i>${i + 1}</i></button>`
      : `<span class="bb-slot empty" data-drop="${i}" title="Number ${i + 1}: drag a piece here from the build menu (B), or right-click one there"><i>${i + 1}</i></span>`; }
  el.innerHTML = html;
}
opt('bbHot').addEventListener('click', e => { const b = e.target.closest('[data-slot]'); if (!b) return; const isle = bbIsle(), h = isle && (uiCfg.hot[isle.name] || [])[+b.dataset.slot]; if (h) bbTake(bbFind(h.c, h.id), false); });
setInterval(() => { const el = opt('bbHot'); if (!el || opt('objBar').hidden) return; const isle = bbIsle(), H = isle ? uiCfg.hot[isle.name] || [] : [];
  if (bld.isle !== isle || bld.hotN !== kitStore.kits.length + '/' + (kitStore.tray || []).length) { bld.isle = isle; bld.hotN = kitStore.kits.length + '/' + (kitStore.tray || []).length; bbHotRender(); }
  for (const b of el.querySelectorAll('[data-slot]')) { const h = H[+b.dataset.slot]; b.classList.toggle('on', !!h && bbInHand({ c: h.c, id: h.id })); }
  opt('bbOpen').classList.toggle('on', bld.open); }, 250);
// ---- the build menu
function bbMenu(open) {
  bld.open = open === undefined ? !bld.open : !!open; opt('buildMenu').hidden = !bld.open;
  if (!bld.open) bld.pick = null;   // (a pick ends with the menu)
  opt('bbPickNote').hidden = !bld.pick; if (bld.pick) opt('bbPickNote').textContent = bld.pick.title;
  if (bld.open) { bbMenuRender(); setTimeout(() => opt('bbFind').focus(), 0); }
}
// the menu as a picker: only `cats`, and a pick goes to fn(item) instead of into your hand ("Change model…", a kit's part)
function bbPick(title, cats, fn) {
  if (!bbIsle()) { status('Open an island (and its models) first.', true); return; }
  bld.pick = { title, cats, fn }; if (!cats.includes(bld.cat)) bld.cat = cats[0]; opt('bbFind').value = ''; bbMenu(true);
}
function bbChoose(it) {   // a cell clicked (or Enter on the first): picked for someone, or taken in hand
  if (!it) return;
  if (bld.pick) { const p = bld.pick; bbMenu(false); p.fn(it); return; }
  bbTake(it, true);
}
function bbMenuRender() {
  const q = opt('bbFind').value.trim().toLowerCase(); bld.q = q;
  const offer = bld.pick ? BB_CATS.filter(x => bld.pick.cats.includes(x[0])) : BB_CATS;
  opt('bbCats').innerHTML = offer.map(([c, n, ic]) => `<button data-cat="${c}" class="${bld.cat === c && !q ? 'on' : ''}"><span class="bb-ic">${ic}</span>${n}</button>`).join('');
  const cats = q ? offer.map(x => x[0]) : [bld.cat];
  let html = '';
  for (const c of cats) {
    const its = bbItems(c).filter(it => !q || (it.name + ' ' + it.sub + ' ' + c).toLowerCase().includes(q));
    if (q && !its.length) continue;
    if (q) html += `<div class="bb-h">${BB_CATS.find(x => x[0] === c)[1]}</div>`;
    html += its.map(it => `<div class="bb-cell${bbInHand(it) ? ' on' : ''}" draggable="true" data-c="${it.c}" data-id="${esc(String(it.id))}" title="${esc(it.tip || it.name)} · drag it onto a number, or right-click${it.del ? ' · × takes it out' : ''}">${it.pic}<span class="bb-n">${esc(it.name)}</span>${it.sub ? `<span class="bb-s">${esc(it.sub)}</span>` : ''}${it.del ? '<span class="bb-x" data-del="1" title="Take it out">×</span>' : ''}</div>`).join('');
    if (!q && !its.length) html += `<div class="bb-none">${c === 'kits' ? 'No kits on this island yet: New makes one, or place a part from Parts.' : c === 'parts' ? 'Empty. Edit any model, pick pieces, then "Copy to builder".' : 'Nothing here.'}</div>`;
  }
  opt('bbGrid').innerHTML = html || '<div class="bb-none">Nothing by that name.</div>';
  opt('bbKitActs').hidden = !!q || bld.cat !== 'kits';
}
opt('bbOpen').addEventListener('click', () => bbMenu());
opt('bbClose').addEventListener('click', () => bbMenu(false));
opt('bbCats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; bld.cat = b.dataset.cat; opt('bbFind').value = ''; bbMenuRender(); });
opt('bbFind').addEventListener('input', bbMenuRender);
opt('bbFind').addEventListener('keydown', e => {
  if (e.key === 'Enter') { const c = opt('bbGrid').querySelector('.bb-cell'); if (c) bbChoose(bbFind(c.dataset.c, c.dataset.id)); e.preventDefault(); }
  if (e.key === 'Escape') { bbMenu(false); e.preventDefault(); e.stopPropagation(); }
});
opt('bbGrid').addEventListener('click', e => {
  const c = e.target.closest('.bb-cell'); if (!c) return;
  if (e.target.closest('[data-del]')) {   // take a kit (from every island) or a part out
    if (c.dataset.c === 'kits') deleteKit(c.dataset.id); else trayRemove(c.dataset.id);
    bbMenuRender(); bbHotRender(); return;
  }
  bbChoose(bbFind(c.dataset.c, c.dataset.id));
});
// a part out of the tray: one step of the island's undo (Ctrl+Z puts it back where it was)
function trayRemove(id) {
  const T = kitStore.tray || [], at = T.findIndex(t => t.id === id); if (at < 0) return;
  const item = T[at]; T.splice(at, 1); kitSave(); if (typeof renderTray === 'function') renderTray();
  const isle = state.isleShown; if (isle) { const h = isleHist(isle); h.undo.push({ label: `took part "${item.name}" out of the parts`, tray: { item, at } }); h.redo.length = 0; markDirty(); updateIsleUi(); }
  status(`Took "${item.name}" out of the parts (Ctrl+Z puts it back).`);
}
opt('bbKitNew').addEventListener('click', () => { kitNewHere(); setTimeout(bbMenuRender, 100); });
opt('bbKitExport').addEventListener('click', () => exportKits());
opt('bbKitImport').addEventListener('change', e => { const f = e.target.files[0]; if (f) importKits(f).then(() => { bbMenuRender(); bbHotRender(); }); e.target.value = ''; });
document.addEventListener('pointerdown', e => { if (bld.open && !opt('buildMenu').contains(e.target) && !opt('bbOpen').contains(e.target) && !opt('ctxMenu').contains(e.target) && !opt('bbHot').contains(e.target)) bbMenu(false); }, true);
// ---- effects: put down where you click
renderer.domElement.addEventListener('pointerdown', e => {
  if (!bld.emit || e.button !== 0 || state.mode !== 'isle') return;
  e.preventDefault(); e.stopImmediatePropagation(); isleRay(e); const g = placeHit(); if (!g) return;
  const E = emitterAdd(bld.emit, g.point.x, seaTop(g.point.y), g.point.z); if (E) emitterSelect(E.id);
  if (!e.shiftKey) bld.emit = null; bbHotRender();
}, true);
// ---- turning what is in hand: its ghost turned as it will be put down
function bbTurnNote() { if (isleEdit.adding || kitEdit.placing || (kitEdit.placingPart && kitEdit.placingPart !== 'copy')) opt('sbInfo').textContent = `turn ${Math.round(placeBeta() / 4096 * 360)}° · Z X`; else if (/^turn /.test(opt('sbInfo').textContent)) opt('sbInfo').textContent = ''; }
function bbTurnGhosts() {
  const q = new THREE.Quaternion().setFromRotationMatrix(betaMatrix(placeBeta()));
  if (isleEdit.ghost) isleEdit.ghost.quaternion.copy(q);
  if (kitEdit.ghost && kitEdit.placing) kitEdit.ghost.quaternion.copy(q);
  if (kitEdit.partGhost && kitEdit.placingPart && kitEdit.placingPart !== 'copy') kitEdit.partGhost.quaternion.copy(q);
}
setInterval(bbTurnNote, 300);
// ---- the keys
renderer.domElement.addEventListener('pointermove', e => { bld.mouse = { x: e.clientX, y: e.clientY }; });
window.addEventListener('keydown', e => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !(e.target.type === 'checkbox' || e.target.type === 'range')) return;
  if (e.key === '?' && !e.ctrlKey && !e.metaKey) { keySheet(); e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !(typeof play === 'object' && play && play.on) && opt('ctxMenu').hidden) {   // anywhere: the panel, the whole place
    if (e.key.toLowerCase() === 'n') { setDockOff(!uiCfg.dockOff); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (e.key === 'Home' && !bbIsle()) { opt('resetBtn').click(); e.preventDefault(); e.stopImmediatePropagation(); return; }
  }
  const isle = bbIsle(); if (!isle || (typeof play === 'object' && play && play.on) || !opt('ctxMenu').hidden) return;
  const k = e.key.toLowerCase(), ctl = e.ctrlKey || e.metaKey, sh = e.shiftKey, alt = e.altKey, done = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  const holding = !!(isleEdit.adding || kitEdit.placing || (kitEdit.placingPart && kitEdit.placingPart !== 'copy'));
  if (holding && !ctl && !alt && (k === 'z' || k === 'x')) { bld.beta += (k === 'z' ? 1 : -1) * (sh ? 128 : 512); bbTurnGhosts(); bbTurnNote(); done(); return; }
  if (bld.emit && k === 'escape') { bld.emit = null; bbHotRender(); status('Stopped placing.'); done(); return; }
  if (bld.open && k === 'escape') { bbMenu(false); done(); return; }
  if (ctl) return;
  if (sh && !alt && k === 'a') { bbQuickAdd(); done(); return; }
  if (sh && !alt && k === 'd' && isleEdit.sel && isleEdit.tool === 'objects') { duplicateSelected(); done(); return; }
  if (sh) return;
  if (alt && k === 'h') { let n = 0; for (const s of isle.parsed.sections) for (const d of s.decors) if (editorHidden.delete(d)) n++; applyHidden(); omRender(true); status(n ? `Showing ${n} hidden object${n === 1 ? '' : 's'} again.` : 'Nothing was hidden.'); done(); return; }
  if (alt) return;
  if (k === 'h' && isleEdit.sel && isleEdit.tool === 'objects') { const d = isleEdit.sel; editorHidden.add(d); applyHidden(); selectDecor(null); omRender(true); status(`Model ${d.body} hidden while you work (Alt+H shows everything again).`); done(); return; }
  // 1 to 9: a piece from the hotbar (in Look too: it takes up the Objects tool)
  if (k === 'b') { if (isleEdit.tool !== 'objects') setIsleTool('objects'); bbMenu(); done(); return; }
  if (k === 'home') { frameIsland(); done(); return; }
  if (e.code === 'NumpadDecimal') { const P = isle.parsed, d = isleEdit.sel, pl = kitEdit.sel;
    if (d) { const [x, y, z] = decorWorld(P, d); goTo(x, y, z); } else if (pl) goTo(pl.x, pl.y, pl.z); done(); return; }
  if (/^[1-9]$/.test(k) && (isleEdit.tool === 'objects' || isleEdit.tool === 'look') && !(objEdit && objEdit.on)) { const h = (uiCfg.hot[isle.name] || [])[+k - 1]; if (h) { bbTake(bbFind(h.c, h.id), false); done(); } return; }
}, true);
// Shift+A: what to add, at the pointer (it comes in hand)
function bbQuickAdd() {
  const p = bld.mouse || { x: innerWidth / 2, y: innerHeight / 2 }, isle = bbIsle(), H = bbHot(isle).filter(Boolean).map(h => bbFind(h.c, h.id)).filter(Boolean);
  const it = x => CM(`bb:${x.c}:${x.id}`, x.name, { icon: x.c === 'models' || x.c === 'parts' ? '' : (x.pic.match(/bb-ic">([^<]*)/) || [])[1] || '', tip: x.tip || x.sub });
  const fam = (c, label, icon, n = 24) => { const its = bbItems(c); return its.length ? { label, icon, sub: [...its.slice(0, n).map(it), its.length > n ? CM('bb:menu:' + c, `All ${its.length}…`, { icon: '▤' }) : null] } : null; };
  ctxm.hit = { build: true };
  ctxShow(p.x, p.y, { title: 'Add', sub: 'it comes in hand: click where it goes', groups: [
    H.length ? ['Recent', ...H.slice(0, 5).map(it)] : null,
    [{ label: 'Model', icon: '⬢', sub: [...H.filter(x => x.c === 'models').slice(0, 6).map(it), CM('bb:menu:models', 'Pick from pictures…', { icon: '▤' })] },
      fam('kits', 'Kit', '❖'), fam('parts', 'Part', '⧉'), fam('lights', 'Light', '✦'), fam('effects', 'Effect', '✺')],
    [CM('bb:menu:' + bld.cat, 'Build menu…', { icon: '▤', key: 'B' })]] });
}
opt('ctxMenu').addEventListener('click', e => {
  const b = e.target.closest('button[data-a^="bb:"]'); if (!b) return;
  e.stopImmediatePropagation(); ctxClose();
  const [, c, ...rest] = b.dataset.a.split(':'), id = rest.join(':');
  if (c === 'slot') { const [n, cc, ...ri] = rest, rid = ri.join(':'); bbAssign(bbFind(cc, cc === 'models' ? +rid : rid), +n); return; }
  if (c === 'name') { nameModel(bbIsle(), +id); return; }
  if (c === 'clear') { const isle = bbIsle(); if (isle) { bbHot(isle)[+id] = null; saveUi(); bbHotRender(); } return; }
  if (c === 'take') { const [cc, ...ri] = rest, rid = ri.join(':'); bbTake(bbFind(cc, cc === 'models' ? +rid : rid), false); return; }
  if (c === 'menu') { if (isleEdit.tool !== 'objects') setIsleTool('objects'); bld.cat = id; opt('bbFind').value = ''; bbMenu(true); return; }
  const item = bbFind(c, c === 'models' ? +id : id); if (item) bbTake(item, true);
}, true);
// Tab: the picked model's editor and back (Blender's edit mode); a kit opens and closes
function bbTab() {
  if (state.mode !== 'isle' || !state.isleShown) return false;
  if (objEdit && objEdit.on) { exitObjEdit(); return true; }
  if (kitEdit.open) { closeKit(); return true; }
  if (isleEdit.tool === 'objects' && isleEdit.sel) { enterObjEdit(); dockShow(); return true; }
  if (isleEdit.tool === 'objects' && kitEdit.sel) { openKit(kitEdit.sel); dockShow(); return true; }
  return true;
}
// ? : every key, in one sheet
// every key, by where it works: [where, section, keys (space between, _ for a space in one), what]
const KEYS = [
  ['any', 'Everywhere', 'Ctrl+Z Ctrl+Y', 'undo, redo (the newest step you can reach from here)'], ['any', 'Everywhere', 'Ctrl+S', 'write the project now'], ['any', 'Everywhere', 'Ctrl+Shift+S', 'export the changed game files'],
  ['any', 'Everywhere', 'N', 'show or hide the panel'], ['any', 'Everywhere', 'P', 'photo mode (P or Esc back)'], ['any', 'Everywhere', '?', 'this sheet'], ['any', 'Everywhere', 'Esc', 'close a menu; else let go of what is picked'],
  ['isle', 'The view', 'Right-drag', 'turn it (in Look: left-drag)'], ['isle', 'The view', 'Middle-drag', 'pan'], ['isle', 'The view', 'Wheel', 'zoom'], ['isle', 'The view', 'Home', 'the whole island'], ['isle', 'The view', 'Num_.', 'go to what is picked'],
  ['isle', 'The view', 'W A S D', 'fly (when switched on in View; R/E up, F/Q down, Shift faster)'],
  ['isle', 'Building', 'B', 'build menu'], ['isle', 'Building', '1 … 9', 'a piece from the hotbar'], ['isle', 'Building', 'Shift+A', 'add at the pointer'], ['isle', 'Building', 'Z X', 'turn what is in hand (Shift: finer)'],
  ['isle', 'Building', 'Click', 'put it down'], ['isle', 'Building', 'Shift+Click', 'put down more'], ['isle', 'Building', 'Right-click Esc', 'put it away'],
  ['isle', 'What is picked', 'Arrows', 'move it, as the view faces (Shift: further)'], ['isle', 'What is picked', 'PgUp PgDn', 'raise, lower'], ['isle', 'What is picked', 'Z X Q E', 'turn it'], ['isle', 'What is picked', 'T', 'gizmo: move or turn'],
  ['isle', 'What is picked', '+ −', 'scale its model'], ['isle', 'What is picked', 'G', 'put it on the ground'], ['isle', 'What is picked', 'Shift+D Ctrl+D', 'duplicate'], ['isle', 'What is picked', 'Ctrl+C Ctrl+V', 'copy, paste at the pointer'],
  ['isle', 'What is picked', 'H Alt+H', 'hide while you work; show everything again'], ['isle', 'What is picked', 'Tab', 'edit its model (and back)'], ['isle', 'What is picked', 'Del', 'delete'],
  ['ground', 'Ground', '1 … 8', 'select, raise, lower, level, smooth, ramp, land, water'], ['ground', 'Ground', '[ ]', 'brush size'], ['ground', 'Ground', 'Shift Alt', 'add to / take from the selection; Alt: the other way'],
  ['ground', 'Ground', 'Ctrl+C Ctrl+V', 'copy the selected ground, paste it (R turns it)'], ['ground', 'Ground', 'Del', 'remove the selected ground (and what stood on it)'], ['ground', 'Ground', 'Arrows', 'move the selection; Shift+← → turns it'],
  ['room', 'Rooms', 'V B E I A Z', 'inspect, place, erase, pick, actors, zones'], ['room', 'Rooms', 'PgUp PgDn', 'the level up, down'], ['room', 'Rooms', '↑ ↓', 'the next room, the one before'],
  ['body', 'Models', '↑ ↓', 'the next model, the one before'], ['body', 'Models', '← →', 'the next animation, the one before'], ['body', 'Models', 'Space', 'play or pause the animation'],
  ['body', 'Models', 'Alt+Click', 'pick up a colour (Paint)'], ['body', 'Models', 'Arrows PgUp PgDn', 'move the picked points (Points; Shift: further)'],
  ['play', 'Playing', '↑ ↓ ← →', 'walk, turn'], ['play', 'Playing', 'E', 'talk, or search'], ['play', 'Playing', 'Esc', 'stop playing'],
];
function keySheet(open) {
  const el = opt('keySheet'), on = open === undefined ? el.hidden : !!open; el.hidden = !on; if (!on) return;
  const K = (keys, what) => `<div class="ks-r"><span class="ks-k">${keys.split(' ').map(x => `<kbd>${esc(x).replace(/_/g, ' ')}</kbd>`).join('')}</span><span>${esc(what)}</span></div>`;
  const where = typeof play === 'object' && play && play.on ? ['play'] : state.mode === 'isle' ? ['isle'].concat(isleEdit.tool === 'sculpt' || isleEdit.tool === 'paint' ? ['ground'] : []) : state.mode === 'room' ? ['room'] : ['body'];
  const secs = []; for (const [w, s, k, t] of KEYS) { if (w !== 'any' && !where.includes(w)) continue; let x = secs.find(q => q.s === s); if (!x) secs.push(x = { s, rows: [] }); x.rows.push(K(k, t)); }
  const half = Math.ceil(secs.reduce((a, s) => a + s.rows.length + 1, 0) / 2); let n = 0; const cols = [[], []];
  for (const s of secs) { cols[n < half ? 0 : 1].push(`<div class="ks-h">${esc(s.s)}</div>${s.rows.join('')}`); n += s.rows.length + 1; }
  el.innerHTML = `<div class="ks-head"><b>Keys</b><span class="muted" style="margin-left:8px">here, and everywhere</span><button data-ks="x" title="Esc">✕</button></div><div class="ks-cols"><div>${cols[0].join('')}</div><div>${cols[1].join('')}</div></div>`;
}
opt('keySheet').addEventListener('click', e => { if (e.target.closest('[data-ks]') || e.target === opt('keySheet')) keySheet(false); });
window.addEventListener('keydown', e => { if (e.key === 'Escape' && !opt('keySheet').hidden) { keySheet(false); e.preventDefault(); e.stopImmediatePropagation(); } }, true);
opt('keysBtn').addEventListener('click', () => keySheet());
bbHotRender();

// the see-through top bar's height, for what sits under it (the scripts, the dialogue)
new ResizeObserver(() => { opt('view').style.setProperty('--tbh', (opt('toolbar').offsetHeight + 4) + 'px'); }).observe(opt('toolbar'));

// a piece onto a number: right-click it in the build menu, or drag it there; numbers swap by dragging; right-click a number
function bbSlotMenu(x, y, it) {
  const isle = bbIsle(); if (!isle || !it) return; const H = bbHot(isle).map(h => h ? bbFind(h.c, h.id) : null);
  ctxm.hit = { build: true };
  ctxShow(x, y, { title: it.name, sub: 'put it on a number of the hotbar', groups: [
    H.map((h, i) => CM(`bb:slot:${i}:${it.c}:${it.id}`, `${i + 1}  ·  ${h ? h.name : 'empty'}`, { on: bbSame(h, it), icon: h ? '' : '·', tip: h && !bbSame(h, it) ? `Instead of ${h.name}` : '' })),
    [CM(`bb:take:${it.c}:${it.id}`, 'Take it in hand', { icon: '✋' }), it.c === 'models' ? CM(`bb:name:${it.id}`, 'Name it…', { icon: '✎' }) : null]] });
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

// a right-click (not a right-drag: that turns the view) puts away what is in hand
renderer.domElement.addEventListener('contextmenu', e => {
  const holding = isleEdit.adding || kitEdit.placing || kitEdit.placingPart || lightEdit.adding || bld.emit || emitters.moving;
  if (!holding || state.mode !== 'isle') return;
  const dn = ctxm.down; if (!dn || Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 5 || performance.now() - dn.t > 600) return;
  e.preventDefault(); e.stopImmediatePropagation(); ctxm.down = null;
  bbPutAway(); emitters.moving = null; updateIsleUi(); bbHotRender(); bbTurnNote(); status('Put it away (right-click).');
}, true);

