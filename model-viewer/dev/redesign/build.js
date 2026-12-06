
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
uiCfg.view = 'scene';   // (the Library's kits and parts are in the build menu now)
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
    return ns.map(n => ({ c, id: n, name: `Model ${n}`, sub: counts.get(n) ? `×${counts.get(n)}` : isle.obl[n].added ? 'new' : '', pic: `<img src="${mThumbs.url.get(n) || ''}" alt="">` }));
  }
  if (c === 'kits') return kitStore.kits.filter(k => k.isle === isle.name).map(k => {
    const own = k.parts.length === 1 && k.parts[0].own, t = own ? (kitStore.tray || []).find(x => x.own === own) : null;
    return { c, id: k.id, name: k.name, sub: `${k.parts.length} part${k.parts.length === 1 ? '' : 's'}`, pic: t ? `<img src="${trayThumb(t)}" alt="">` : '<span class="bb-ic">❖</span>', del: true };
  });
  if (c === 'parts') return (kitStore.tray || []).map(t => ({ c, id: t.id, name: t.name, sub: `${t.faces} faces`, pic: `<img src="${trayThumb(t)}" alt="">`, del: true }));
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
  if (fromMenu) {   // onto the hotbar: at the front, once
    const H = (uiCfg.hot[isle.name] = (uiCfg.hot[isle.name] || []).filter(h => !(h.c === it.c && String(h.id) === String(it.id))));
    H.unshift({ c: it.c, id: it.id }); H.length = Math.min(H.length, 9); saveUi();
    bbMenu(false);
  }
  bbHotRender(); bbTurnNote();
}
// ---- the hotbar
function bbHotRender() {
  const el = opt('bbHot'); if (!el) return;
  const isle = bbIsle(), H = isle ? (uiCfg.hot[isle.name] || []).map(h => bbFind(h.c, h.id)) : [];
  let html = '';
  for (let i = 0; i < 9; i++) { const it = H[i];
    html += it ? `<button class="bb-slot${bbInHand(it) ? ' on' : ''}" data-slot="${i}" title="${esc(it.name)}${it.sub ? ' · ' + esc(it.sub) : ''} (${i + 1})">${it.pic}<i>${i + 1}</i></button>`
      : `<span class="bb-slot empty" title="Pick pieces in the build menu (B): the last nine are kept here"><i>${i + 1}</i></span>`; }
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
  if (bld.open) { bbMenuRender(); setTimeout(() => opt('bbFind').focus(), 0); }
}
function bbMenuRender() {
  const q = opt('bbFind').value.trim().toLowerCase(); bld.q = q;
  opt('bbCats').innerHTML = BB_CATS.map(([c, n, ic]) => `<button data-cat="${c}" class="${bld.cat === c && !q ? 'on' : ''}"><span class="bb-ic">${ic}</span>${n}</button>`).join('');
  const cats = q ? BB_CATS.map(x => x[0]) : [bld.cat];
  let html = '';
  for (const c of cats) {
    const its = bbItems(c).filter(it => !q || (it.name + ' ' + it.sub + ' ' + c).toLowerCase().includes(q));
    if (q && !its.length) continue;
    if (q) html += `<div class="bb-h">${BB_CATS.find(x => x[0] === c)[1]}</div>`;
    html += its.map(it => `<div class="bb-cell${bbInHand(it) ? ' on' : ''}" data-c="${it.c}" data-id="${esc(String(it.id))}" title="${esc(it.tip || it.name)}${it.del ? ' · × takes it out' : ''}">${it.pic}<span class="bb-n">${esc(it.name)}</span>${it.sub ? `<span class="bb-s">${esc(it.sub)}</span>` : ''}${it.del ? '<span class="bb-x" data-del="1" title="Take it out">×</span>' : ''}</div>`).join('');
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
  if (e.key === 'Enter') { const c = opt('bbGrid').querySelector('.bb-cell'); if (c) bbTake(bbFind(c.dataset.c, c.dataset.id), true); e.preventDefault(); }
  if (e.key === 'Escape') { bbMenu(false); e.preventDefault(); e.stopPropagation(); }
});
opt('bbGrid').addEventListener('click', e => {
  const c = e.target.closest('.bb-cell'); if (!c) return;
  if (e.target.closest('[data-del]')) {   // take a kit (from every island) or a part out
    if (c.dataset.c === 'kits') deleteKit(c.dataset.id); else { kitStore.tray = kitStore.tray.filter(t => t.id !== c.dataset.id); kitSave(); renderTray(); }
    bbMenuRender(); bbHotRender(); return;
  }
  bbTake(bbFind(c.dataset.c, c.dataset.id), true);
});
for (const [b, id] of [['bbKitNew', 'kitNew'], ['bbKitExport', 'kitExport']]) opt(b).addEventListener('click', () => { opt(id).click(); setTimeout(bbMenuRender, 100); });
opt('bbKitImport').addEventListener('change', e => { const f = e.target.files[0]; if (f) importKits(f).then(() => { bbMenuRender(); bbHotRender(); }); e.target.value = ''; });
document.addEventListener('pointerdown', e => { if (bld.open && !opt('buildMenu').contains(e.target) && !opt('bbOpen').contains(e.target)) bbMenu(false); }, true);
// ---- effects: put down where you click
renderer.domElement.addEventListener('pointerdown', e => {
  if (!bld.emit || e.button !== 0 || state.mode !== 'isle') return;
  e.preventDefault(); e.stopImmediatePropagation(); isleRay(e); const g = groundHit(); if (!g) return;
  const E = emitterAdd(bld.emit, g.point.x, g.point.y, g.point.z); if (E) emitterSelect(E.id);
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
  if (k === 'n') { setDockOff(!uiCfg.dockOff); done(); return; }
  // 1 to 9: a piece from the hotbar (in Look too: it takes up the Objects tool)
  if (k === 'b') { if (isleEdit.tool !== 'objects') setIsleTool('objects'); bbMenu(); done(); return; }
  if (k === 'home') { frameIsland(); done(); return; }
  if (e.code === 'NumpadDecimal') { const P = isle.parsed, d = isleEdit.sel, pl = kitEdit.sel;
    if (d) { const [x, y, z] = decorWorld(P, d); goTo(x, y, z); } else if (pl) goTo(pl.x, pl.y, pl.z); done(); return; }
  if (/^[1-9]$/.test(k) && (isleEdit.tool === 'objects' || isleEdit.tool === 'look') && !(objEdit && objEdit.on)) { const h = (uiCfg.hot[isle.name] || [])[+k - 1]; if (h) { bbTake(bbFind(h.c, h.id), false); done(); } return; }
}, true);
// Shift+A: what to add, at the pointer (it comes in hand)
function bbQuickAdd() {
  const p = bld.mouse || { x: innerWidth / 2, y: innerHeight / 2 }, isle = bbIsle(), H = (uiCfg.hot[isle.name] || []).map(h => bbFind(h.c, h.id)).filter(Boolean);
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
function keySheet(open) {
  const el = opt('keySheet'), on = open === undefined ? el.hidden : !!open; el.hidden = !on; if (!on) return;
  const K = (keys, what) => `<div class="ks-r"><span class="ks-k">${keys.split(' ').map(x => `<kbd>${esc(x).replace(/_/g, ' ')}</kbd>`).join('')}</span><span>${esc(what)}</span></div>`;
  el.innerHTML = `<div class="ks-head"><b>Keys</b><button data-ks="x" title="Esc">✕</button></div><div class="ks-cols">
    <div><div class="ks-h">The view</div>${K('Right-drag', 'turn it (in Look: left-drag)')}${K('Middle-drag', 'pan')}${K('Wheel', 'zoom')}${K('Home', 'the whole island')}${K('Num_.', 'go to what is picked')}${K('N', 'show or hide the panel')}${K('P', 'photo mode')}
      <div class="ks-h">Building</div>${K('B', 'build menu')}${K('1 … 9', 'a piece from the hotbar')}${K('Shift+A', 'add at the pointer')}${K('Z X', 'turn what is in hand (Shift: finer)')}${K('Click', 'put it down')}${K('Shift+Click', 'put down more')}${K('Esc', 'put it away')}</div>
    <div><div class="ks-h">What is picked</div>${K('Arrows', 'move it, as the view faces (Shift: further)')}${K('PgUp PgDn', 'raise, lower')}${K('Z X', 'turn it')}${K('T', 'gizmo: move or turn')}${K('+ −', 'scale its model')}${K('G', 'put it on the ground')}${K('Shift+D Ctrl+D', 'duplicate')}${K('Ctrl+C Ctrl+V', 'copy, paste at the pointer')}${K('H', 'hide while you work')}${K('Alt+H', 'show everything again')}${K('Tab', 'edit its model (and back)')}${K('Del', 'delete')}${K('Ctrl+Z Ctrl+Y', 'undo, redo')}</div></div>`;
}
opt('keySheet').addEventListener('click', e => { if (e.target.closest('[data-ks]') || e.target === opt('keySheet')) keySheet(false); });
window.addEventListener('keydown', e => { if (e.key === 'Escape' && !opt('keySheet').hidden) { keySheet(false); e.preventDefault(); e.stopImmediatePropagation(); } }, true);
opt('keysBtn').addEventListener('click', () => keySheet());
bbHotRender();
