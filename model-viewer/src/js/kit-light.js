/* --- A kit part's light (its glow) picked and moved like any light: click its bulb (or its row under the pieces while you
   edit the part), drag the arrows or use the arrow keys / PageUp / PageDown (Shift: further). What moves is an offset
   from the middle of its glowing faces, so it still follows them when they move. One undo step per move. --- */
var kitLight = { sel: null };   // { plId, partId, i, key }
function kitEditPart() { return objEdit && objEdit.on && objEdit.src && objEdit.src.kind === 'kit' ? kitMatTarget() : null; }
function kitLightRows() {
  const t = kitEditPart(), E = t && t.p && t.p.emits || []; if (!E.length) return '';
  const s = kitLight.sel, on = i => s && String(s.plId) === String(t.pl.id) && String(s.partId) === String(t.p.id) && s.i === i;
  return `<div class="ly-h">Lights · ${E.length}</div>` + E.map((em, i) => { const c = (em.col || [1, 0.78, 0.45]).map(v => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(','), moved = em.ofs && em.ofs.some(v => v);
    return `<div class="ly-row${on(i) ? ' on' : ''}" data-light="${i}" title="Pick it to move its light with the arrows (or the arrow keys, PageUp/PageDown), as any light" style="padding-left:4px"><span class="ly-sw" style="background:rgb(${c}); border-radius:50%"></span><span class="ly-name">Glow ${i + 1} · its light</span><span class="ly-n">${moved ? 'moved' : 'at its faces'}</span></div>`; }).join('');
}
function kitLightPick(pl, p, i, toggle) {
  const s = kitLight.sel, same = s && String(s.plId) === String(pl.id) && String(s.partId) === String(p.id) && s.i === i;
  kitLight.sel = toggle && same ? null : { plId: pl.id, partId: p.id, i, key: `kit:${pl.id}:${p.id}|e${i}` };
  if (kitLight.sel) { if (lightEdit) { lightEdit.sel = null; lightEdit.focus = 'object'; } if (kitEdit) kitEdit.glowIdx = i;
    if (objEdit && objEdit.on) { objEdit.picked = new Set(); objEdit.layer = null; setHover(null); } }
  if (objEdit && objEdit.on) { objEditMesh(); renderLayers(); updateEditPanel(); }
  if (typeof updateMeMat === 'function') updateMeMat();
  if (kitLight.sel) status(`Glow ${i + 1}'s light (kit part ${p.id}). Drag the arrows to move it (Shift finer), or the arrow keys and PageUp/PageDown; it stays with its glowing faces.`);
}
// a bulb's key → that light picked
function kitLightGrab(key) {
  const m = /^kit:(.+):([^:|]+)\|e(\d+)$/.exec(String(key)), isle = state.isleShown; if (!m || !isle || !kitEdit) return false;
  const pl = kitPlaced(isle).find(x => String(x.id) === m[1]), kit = pl && kitById(pl.kit), p0 = kit && kit.parts.find(q => String(q.id) === m[2]); if (!p0) return false;
  const p = kitPartOf(pl, p0.id); if (!p) return false;
  const ed = kitEditPart(); if (objEdit && objEdit.on && !(ed && ed.pl === pl && ed.p.id === p.id)) exitObjEdit();   // another model's: done editing that one
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  kitLightPick(pl, p, +m[3], false); return true;
}
function kitLightEm() {
  const s = kitLight.sel, isle = state.isleShown; if (!s || !isle || !kitEdit) return null;
  const pl = kitPlaced(isle).find(x => String(x.id) === String(s.plId)), p = pl && kitPartOf(pl, s.partId), em = p && p.emits && p.emits[s.i]; if (!em) return null;
  const ed = objEdit && objEdit.on && objEdit.src && objEdit.src.kind === 'kit' && String(objEdit.src.plId) === String(pl.id) && String(objEdit.src.partId) === String(p.id);
  const host = ed ? (objEdit.mesh || editInstance()) : kitPartGroup(pl, p.id), gb = ed ? null : kitPartGeo(isle, p);
  return host ? { t: { pl, p }, i: s.i, em, host, body: ed ? objEdit.body : gb && gb.body } : null;
}
function kitLightAt() { const k = kitLightEm(); if (!k) return null; k.host.updateMatrixWorld(); return k.host.localToWorld(new THREE.Vector3(...kitEmitSpot(k.body, k.em))); }
// a move: from the offset it had (o0) by a step in the world, brought into the part's space
function kitLightOfs(k, o0, dw) {
  k.host.updateMatrixWorld(); const a = k.host.worldToLocal(new THREE.Vector3(0, 0, 0)), b = k.host.worldToLocal(dw.clone()); b.sub(a);
  return [Math.round(o0[0] + b.x), Math.round(o0[1] + b.y), Math.round(o0[2] + b.z)];
}
function kitLightSet(label, ofs) {
  const k = kitLightEm(); if (!k) return;
  kitLookStep(label, () => { const p = kitPartNow(k.t), em = p && p.emits && p.emits[k.i]; if (em) { if (ofs.some(v => v)) em.ofs = ofs; else delete em.ofs; } });
  if (objEdit && objEdit.on) renderLayers();
}
function kitLightNudge(dw) { const k = kitLightEm(); if (!k) return; kitLightSet('moved a kit light', kitLightOfs(k, k.em.ofs || [0, 0, 0], dw)); }
function partPivot() {
  const g = editInstance(); if (!g || !objEdit.layer || !objEdit.body) return null;
  return g.localToWorld(new THREE.Vector3(...partCentroid(objEdit.body, objEdit.layer)));
}
function partDragStart() {
  if (!objEdit.layer) return;
  const m = moveStart(); objEdit.before = m.before; objEdit.start = m.start; objEdit.move = { points: m.points }; objEdit.startBody = parseBody(objEdit.start);
  objEdit.c0 = partCentroid(objEdit.startBody, objEdit.move); objEdit.cur = null; setHover(null);
}
function partDragMove(grid, s) {
  const g = editInstance(); if (!g || !objEdit.start || !objEdit.layer) return;
  let dm = new THREE.Vector3(), yaw = 0;
  if (gz.turning) {
    const q = gizmoPivot.quaternion; yaw = 2 * Math.atan2(q.y, q.w); if (grid) yaw = Math.round(yaw / (Math.PI / 4)) * (Math.PI / 4);
  } else {
    const dw = gizmoPivot.position.clone().sub(gz.start); if (grid) dw.set(Math.round(dw.x / s) * s, Math.round(dw.y / s) * s, Math.round(dw.z / s) * s);
    gizmoPivot.position.copy(gz.start).add(dw);
    dm = dw.applyQuaternion(g.getWorldQuaternion(new THREE.Quaternion()).invert());
  }
  objEdit.cur = placeBodyPoints(objEdit.start, partTargets(objEdit.startBody, objEdit.move, dm, yaw, objEdit.c0));
  objEditMesh();
}
const partWord = () => objEdit.layer.label.replace(/ \(.*\)$/, '').toLowerCase();
function partDragEnd() {
  if (objEdit.cur && objEdit.start) { const cur = objEdit.cur; objEdit.cur = null; objEdit.src.commit(objEdit.before, cur, `${gz.turning ? 'turned' : 'moved'} ${partWord()} of ${objEdit.src.title.toLowerCase()}`); }
  objEdit.start = null; objEdit.before = null;
}
// a step of the arrow keys or Z/X: world move dw (or a turn), as one undo step
function partNudge(dw, yaw) {
  const g = editInstance(); if (!g || !objEdit.layer) return;
  const m = moveStart(), body = parseBody(m.start), mv = { points: m.points }, c = partCentroid(body, mv);
  const dm = dw ? dw.clone().applyQuaternion(g.getWorldQuaternion(new THREE.Quaternion()).invert()) : new THREE.Vector3();
  const after = placeBodyPoints(m.start, partTargets(body, mv, dm, yaw, c));
  objEdit.src.commit(m.before, after, `${yaw ? 'turned' : 'moved'} ${partWord()} of ${objEdit.src.title.toLowerCase()}`);
}
function buildEditedObl(isle) {   // { name, out, ns } or null (nothing changed); throws if a model does not read back the same
  if (!isle || !isle.obl || !isle.oblDirty || !isle.oblDirty.size) return null;
  const name = (isle.oblName || isle.name + '.OBL').split(/[\\/]/).pop(), ns = [...isle.oblDirty].sort((a, b) => a - b);
  const replace = new Map(ns.map(n => [n, packEntry(hqrEntryData(isle.obl[n]), isle.obl[n].method || 2)]));
  const out = rebuildHqr(isle.obl, replace), back = parseHqr(out.buffer);
  for (const n of ns) { const a = hqrEntryData(back[n]), b = hqrEntryData(isle.obl[n]); if (!a || a.length !== b.length || a.some((v, i) => v !== b[i])) throw new Error(`${name}: model ${n} did not come back the same`); }
  return { name, out, ns };
}
function saveObl() {
  const isle = state.isleShown; let r; try { r = buildEditedObl(isle); } catch (e) { status(`Could not save ${e.message}.`, true); return; }
  if (!r) { status('No model of this island has changed.'); return; }
  const { name, out, ns } = r;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out], { type: 'application/octet-stream' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  status(`Saved ${name} with model${ns.length > 1 ? 's' : ''} ${ns.join(', ')} changed. Keep a copy of your original first.`);
}
opt('layersList').addEventListener('click', selectLayerRow);
opt('layersList').addEventListener('mouseover', e => { const row = e.target.closest('.ly-row'); if (row) setHover(row.dataset.k); });
opt('layersList').addEventListener('mouseleave', () => setHover(null));
opt('ipOblSave').addEventListener('click', saveObl);
opt('meSave').addEventListener('click', saveObl);
opt('meDone').addEventListener('click', () => { exitObjEdit(); status('Done editing the model (your changes stay; Ctrl+Z still takes them back).'); });
opt('meDiscard').addEventListener('click', discardObjEdit);
opt('meOriginal').addEventListener('click', revertObjEdit);
for (const id of ['ipScope', 'meScope']) opt(id).addEventListener('click', e => {
  const b = e.target.closest('button[data-sc]'), isle = state.isleShown, d = scopeObj(); if (!b || !isle || !d) return;
  const sec = secOfDecor(isle.parsed, d); if (!sec) return;
  if (b.dataset.sc === 'uniq') makeUnique(isle, sec, d); else if (b.dataset.sc === 'all') shareToAll(isle, sec, d); else shareAgain(isle, sec, d);
});
opt('ipEditModel').addEventListener('click', enterObjEdit);

