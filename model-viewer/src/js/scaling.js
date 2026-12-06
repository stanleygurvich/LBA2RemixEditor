/* --- Scaling and stretching models: the gizmo's Scale mode (an axis handle stretches along the model's own axis, the
   middle one scales evenly), or + and − (10% evenly). What scales is model geometry: a part of the model being edited
   (it pulls free of the rest, as a move does), a picked object's whole model (every copy, as any model edit), or a
   part of an open kit (the kit's own copy). A part scales about the middle of its bottom, a whole model about its own
   base, so it stays standing where it stands. --- */
const pct = f => Math.abs(f.x - f.y) < 1e-3 && Math.abs(f.y - f.z) < 1e-3 ? `${Math.round(f.x * 100)}%` : `${Math.round(f.x * 100)}% × ${Math.round(f.y * 100)}% × ${Math.round(f.z * 100)}%`;
const isUnit = f => Math.abs(f.x - 1) < 1e-4 && Math.abs(f.y - 1) < 1e-4 && Math.abs(f.z - 1) < 1e-4;
function scaleBodyPoints(bytes, pts, spheres, f, aboutBase) {
  const body = parseBody(bytes), W = body.world, idx = pts || Array.from({ length: body.header.nb_points }, (_, i) => i);
  let c = [0, 0, 0];
  if (!aboutBase && idx.length) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of idx) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], W[p * 3 + a]); hi[a] = Math.max(hi[a], W[p * 3 + a]); }
    c = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
  }
  const T = new Map(), k = [f.x, f.y, f.z];
  for (const p of idx) T.set(p, [0, 1, 2].map(a => c[a] + (W[p * 3 + a] - c[a]) * k[a]));
  const even = Math.abs(f.x - f.y) < 1e-4 && Math.abs(f.y - f.z) < 1e-4;
  const out = placeBodyPoints(bytes, T, even);   // scaled evenly, the artists' normals still hold; stretched, they are redone
  const h = parseBody(out).header, dv = new DataView(out.buffer, out.byteOffset, out.byteLength), r = (Math.abs(f.x) + Math.abs(f.y) + Math.abs(f.z)) / 3;
  for (let i = 0; i < h.nb_spheres; i++) {   // spheres grow with it
    if (spheres && !spheres.has(i)) continue;
    const o = h.off_spheres + i * 8 + 6; dv.setUint16(o, Math.max(1, Math.min(65535, Math.round(dv.getUint16(o, true) * r))), true);
  }
  return out;
}
const layerIsWhole = () => !!objEdit.layer && objEdit.layer.items.every(x => x.kind === 'all');
const layerSpheres = () => layerIsWhole() ? null : objEdit.layer.sel.spheres;
// what the gizmo scales along (its own axes): the edited model, the object, or the kit's part
function scaleInstance(kind) {
  if (kind === 'part') return editInstance();
  if (kind === 'object') return isleEdit.groupOf && isleEdit.groupOf.get(isleEdit.sel) || null;
  if (kind === 'kitpart') return kitPartGroup();
  if (kind === 'kit') return kitEdit.sel ? kitEdit.groupOf.get(kitEdit.sel.id) || null : null;
  return null;
}
// a whole kit scaled (every place it stands): each part's model scaled about the kit's own base, its place with it, its
// collision boxes and lights' spots too; a part turned by a quarter swaps x and z, any other turn scales evenly
function kitScaleParts(isle, kit, f) {
  for (const p of kit.parts) {
    const b = partBytes(isle, p); if (!b) continue;
    const q = ((p.beta || 0) % 2048 + 2048) % 2048, quarter = q === 1024, plain = !p.q && (q === 0 || quarter), g = Math.cbrt(f.x * f.y * f.z);
    const fl = plain ? (quarter ? new THREE.Vector3(f.z, f.y, f.x) : f.clone()) : new THREE.Vector3(g, g, g);
    p.own = kitKeepModel(scaleBodyPoints(b, null, null, fl, true)); p.from = -1;
    p.x = Math.round(p.x * f.x); p.y = Math.round(p.y * f.y); p.z = Math.round(p.z * f.z);
    if (Array.isArray(p.boxes)) p.boxes = p.boxes.map(bx => [bx[0] * fl.x, bx[1] * fl.y, bx[2] * fl.z, bx[3] * fl.x, bx[4] * fl.y, bx[5] * fl.z].map(Math.round));
    if (Array.isArray(p.emits)) for (const e of p.emits) { if (e.at) e.at = [e.at[0] * fl.x, e.at[1] * fl.y, e.at[2] * fl.z].map(Math.round); if (e.ofs) e.ofs = [e.ofs[0] * fl.x, e.ofs[1] * fl.y, e.ofs[2] * fl.z].map(Math.round); }
  }
}
function copiesNote(isle, n) { let c = 0; for (const s of isle.parsed.sections) for (const d of s.decors) if (d.body === n) c++; return c > 1 ? ` All ${c} copies of model ${n} changed; to change only this one, Edit parts → "Make this one unique" first.` : ''; }
function scaleDragStart() {
  const k = gz.kind, isle = state.isleShown; gz.sc = null; if (!isle) return;
  if (k === 'part') { partDragStart(); gz.sc = { kind: 'part' }; return; }
  if (k === 'object') { const d = isleEdit.sel, g = isleEdit.groupOf.get(d); if (g) gz.sc = { kind: 'object', d, g, n: d.body, before: oblBytes(isle, d.body).slice() }; return; }
  if (k === 'kitpart') { const pl = kitEdit.open, p = kitPartOf(pl, kitEdit.part), b = p && partBytes(isle, p); if (b) gz.sc = { kind: 'kitpart', pl: pl.id, id: p.id, pg: kitPartGroup(), before: b.slice() }; }
  if (k === 'kit' && kitEdit.sel) { const g = kitEdit.groupOf.get(kitEdit.sel.id); if (g) gz.sc = { kind: 'kit', g, kit: kitEdit.sel.kit }; }
}
function scaleFactor(grid) {
  const f = gizmoPivot.scale.clone();
  if (gz.shift) f.lerpVectors(new THREE.Vector3(1, 1, 1), f.clone(), 0.1);   // Shift: ten times finer
  if (grid) f.set(Math.round(f.x * 8) / 8, Math.round(f.y * 8) / 8, Math.round(f.z * 8) / 8);   // the grid: eighths
  return f.set(Math.max(0.05, f.x), Math.max(0.05, f.y), Math.max(0.05, f.z));
}
function scaleDragMove(grid) {
  const s = gz.sc; if (!s) return;
  const f = s.f = scaleFactor(grid);
  if (s.kind === 'part') { if (!objEdit.start || !objEdit.layer) return; objEdit.cur = scaleBodyPoints(objEdit.start, objEdit.move.points, layerSpheres(), f, layerIsWhole()); objEditMesh(); }
  else if (s.kind === 'object' || s.kind === 'kit') s.g.scale.copy(f);
  else if (s.pg) s.pg.scale.copy(f);
  status(`Scale ${pct(f)} (Shift: finer; the Grid: eighths)`);
}
function scaleDragEnd() {
  const s = gz.sc, isle = state.isleShown; gz.sc = null; if (!s || !isle) return;
  const f = s.f;
  if (s.kind === 'part') {
    if (objEdit.cur && objEdit.before) { const cur = objEdit.cur; objEdit.cur = null; objEdit.src.commit(objEdit.before, cur, `scaled ${partWord()} of ${objEdit.src.title.toLowerCase()} to ${pct(f)}`); }
    objEdit.start = null; objEdit.before = null; return;
  }
  if (s.kind === 'object') { s.g.scale.set(1, 1, 1); if (!f || isUnit(f)) return; commitModelEdit(s.n, s.before, scaleBodyPoints(s.before, null, null, f, true), `scaled model ${s.n} to ${pct(f)}`); status(`Scaled model ${s.n} to ${pct(f)} (Ctrl+Z takes it back).${copiesNote(isle, s.n)}`); return; }
  if (s.kind === 'kit') { s.g.scale.set(1, 1, 1); if (!f || isUnit(f)) return; const kit = kitById(s.kit); if (kit) kitStep(`scaled the kit "${kit.name}" to ${pct(f)}`, () => kitScaleParts(isle, kit, f)); return; }
  if (s.pg) s.pg.scale.set(1, 1, 1);
  if (!f || isUnit(f)) return;
  const after = scaleBodyPoints(s.before, null, null, f, true);
  kitStep(`scaled a part of the kit to ${pct(f)}`, () => { const p = kitPartOf(kitPlaced(isle).find(x => x.id === s.pl), s.id); if (p) p.own = kitKeepModel(after); });
}
// + and −: 10% at a time, evenly
function scaleStep(k) {
  const isle = state.isleShown, f = new THREE.Vector3(k, k, k); if (!isle) return false;
  if (objEdit.on) {
    if (!objEdit.layer || !editInstance()) return false;
    const m = moveStart(), after = scaleBodyPoints(m.start, m.points, layerSpheres(), f, layerIsWhole());
    objEdit.src.commit(m.before, after, `scaled ${partWord()} of ${objEdit.src.title.toLowerCase()} by ${pct(f)}`); return true;
  }
  if (kitEdit && kitEdit.open) {
    const p = kitPartOf(kitEdit.open, kitEdit.part), b = p && partBytes(isle, p); if (!b) return false;
    const plId = kitEdit.open.id, after = scaleBodyPoints(b, null, null, f, true);
    kitStep(`scaled a part of the kit by ${pct(f)}`, () => { const q = kitPartOf(kitPlaced(isle).find(x => x.id === plId), p.id); if (q) q.own = kitKeepModel(after); }); return true;
  }
  if (kitEdit && kitEdit.sel && isleEdit.tool === 'objects') { const kit = kitById(kitEdit.sel.kit); if (!kit) return false; kitStep(`scaled the kit "${kit.name}" by ${pct(f)}`, () => kitScaleParts(isle, kit, f)); return true; }   // a placed kit: all its parts
  const d = isleEdit.sel; if (!d || isleEdit.tool !== 'objects' || !isle.obl || !isle.obl[d.body]) return false;
  const before = oblBytes(isle, d.body).slice();
  commitModelEdit(d.body, before, scaleBodyPoints(before, null, null, f, true), `scaled model ${d.body} by ${pct(f)}`);
  status(`Scaled model ${d.body} by ${pct(f)} (Ctrl+Z takes it back).${copiesNote(isle, d.body)}`); return true;
}
window.addEventListener('keydown', e => {   // before the other keys: + / = grow, − / _ shrink
  if (state.mode !== 'isle' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox' && e.target.type !== 'range') return;
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
  const grow = e.key === '+' || e.key === '=', shrink = e.key === '-' || e.key === '_';
  if (!grow && !shrink) return;
  if (scaleStep(grow ? 1.1 : 1 / 1.1)) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

