/* --- Ground clipboard. Copy (Ctrl+C): the selection's heights as they stand above the level round its edge, its squares'
   looks (both triangles, their textures) and its light. Paste (Ctrl+V): a ghost of dots under the pointer, sitting on the
   ground there; R or Shift+left/right turns it a quarter; click puts it down (one undo step), eased into the ground round
   it over the slope, and selects it — so the arrow lifts it, the arrows move it, the knobs work on it. Store: kept as a
   stamp in this browser, to paste again any time, on any island. */
const GCLIP = { cur: null, paste: null, ghost: null };
function groundCopy() {
  if (!AREA.sel.size) return null;
  const P = state.isleShown.parsed; areaRebase(); const L0 = AREA.base.L;
  let cx = 0, cz = 0; for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192); cx += gx; cz += k - gx * 8192; }
  cx = Math.round(cx / AREA.sel.size); cz = Math.round(cz / AREA.sel.size);
  const pts = []; for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192), gz = k - gx * 8192, vs = vertexSections(P, gx, gz); if (!vs.length) continue; const [s, i] = vs[0]; pts.push([gx - cx, gz - cz, Math.round(s.y[i] - L0), s.lum[i]]); }
  const sqs = new Map(); for (const k of AREA.tris) { const [gx, gz, h] = triOf(k), q = gx * 8192 + gz; sqs.set(q, (sqs.get(q) || 0) | (1 << h)); }
  const sq = []; for (const [q, mask] of sqs) { const gx = Math.floor(q / 8192), gz = q - gx * 8192, s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s) continue;
    const x = gx - s.cx * 64, z = gz - s.cz * 64, w0 = s.grd[(z * 64 + x) * 2] >>> 0, w1 = s.grd[(z * 64 + x) * 2 + 1] >>> 0, uv = h => { const i = (((h ? w1 : w0) >>> 19)) * 6; return Array.from(s.txd.slice(i, i + 6)); };
    sq.push([gx - cx, gz - cz, mask, w0, w1, uv(0), uv(1)]); }
  return { v: 1, L0: Math.round(L0), pts, sq, from: state.isleShown.name };
}
const rotQ = (x, z, r) => { for (let i = 0; i < (r & 3); i++) [x, z] = [-z, x]; return [x, z]; };
const SQ_TRIS = [[[[0, 0], [0, 1], [1, 1]], [[1, 1], [1, 0], [0, 0]]], [[[1, 0], [0, 0], [0, 1]], [[0, 1], [1, 1], [1, 0]]]];   // [sens][half] corners (dx, dz)
// the clip put down with its middle at vertex (tx, tz), its edge's level at base, turned r quarters
function groundPasteAt(clip, tx, tz, base, r) {
  const isle = state.isleShown, P = isle.parsed, touch = new Map(), touched = new Set(), Wd = isleEdit.sculpt.slope;
  const fp = new Map(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const [dx, dz, dy, lum] of clip.pts) { const [rx, rz] = rotQ(dx, dz, r), gx = tx + rx, gz = tz + rz; fp.set(areaKey(gx, gz), [Math.max(-2000, Math.min(30000, Math.round(base + dy))), lum]); x0 = Math.min(x0, gx); x1 = Math.max(x1, gx); z0 = Math.min(z0, gz); z1 = Math.max(z1, gz); }
  if (!fp.size) return 0;
  const R0 = Math.ceil(Wd) + 1, bx0 = x0 - R0, bx1 = x1 + R0, bz0 = z0 - R0, bz1 = z1 + R0;
  // sections where it lands in open water: made, as the land brush makes them
  for (let cz = Math.floor(bz0 / 64); cz <= Math.floor(bz1 / 64); cz++) for (let cx = Math.floor(bx0 / 64); cx <= Math.floor(bx1 / 64); cx++) {
    if (cx < 0 || cx > 15 || cz < 0 || cz > 15 || sectionAt(P, cx, cz)) continue;
    let near = false; for (const k of fp.keys()) { const gx = Math.floor(k / 8192), gz = k - gx * 8192; if (Math.floor(gx / 64) === cx && Math.floor(gz / 64) === cz) { near = true; break; } } if (!near) continue;
    let like = null, bd = 1e9; for (const s of P.sections) { const d = Math.abs(s.cx - cx) + Math.abs(s.cz - cz); if (d < bd) { bd = d; like = s; } }
    const ns = isleAddSection(isle, cx, cz, like); for (const k of ['y', 'grd', 'txd', 'lum']) snapSection(touch, ns, k); landWater(ns); touched.add(ns);
  }
  const yAt = (gx, gz) => { const vs = vertexSections(P, gx, gz); return vs.length ? vs[0][0].y[vs[0][1]] : null; };
  const old = new Map(); for (let gz = bz0; gz <= bz1; gz++) for (let gx = bx0; gx <= bx1; gx++) { const y = yAt(gx, gz); if (y !== null) old.set(areaKey(gx, gz), y); }
  const setV = (gx, gz, y, lum) => { for (const [s, i] of vertexSections(P, gx, gz)) { snapSection(touch, s, 'y'); snapSection(touch, s, 'lum'); s.y[i] = y; if (lum !== undefined) s.lum[i] = lum; touched.add(s); } };
  // its heights and light
  for (const [k, [y, lum]] of fp) { const gx = Math.floor(k / 8192); setV(gx, k - gx * 8192, y, lum); }
  // round it: eased from its edge into the ground over the slope
  const edge = []; for (const [k, [y]] of fp) { const gx = Math.floor(k / 8192), gz = k - gx * 8192; let out = false; for (let a = -1; a <= 1 && !out; a++) for (let b = -1; b <= 1; b++) if (!fp.has(areaKey(gx + a, gz + b))) { out = true; break; } const o = old.get(k); if (out && o !== undefined) edge.push([gx, gz, y - o]); }
  const ring = [];
  if (Wd > 0 && edge.length) for (let gz = bz0; gz <= bz1; gz++) for (let gx = bx0; gx <= bx1; gx++) {
    const k = areaKey(gx, gz); if (fp.has(k)) continue; const o = old.get(k); if (o === undefined) continue;
    let bd = 1e9, del = 0; for (const [ex, ez, dd] of edge) { const d = (ex - gx) * (ex - gx) + (ez - gz) * (ez - gz); if (d < bd) { bd = d; del = dd; } }
    const d = Math.sqrt(bd); if (d >= Wd) continue; const t = 1 - d / Wd, f = t * t * (3 - 2 * t);
    setV(gx, gz, Math.max(-2000, Math.min(30000, Math.round(o + del * f)))); ring.push([gx, gz]);
  }
  for (const [gx, gz] of ring) for (const [s, i] of vertexSections(P, gx, gz)) s.lum[i] = (s.lum[i] & 0xf0) | slopeLight(P, s, gx, gz);
  // its squares' looks: each triangle's texture, turned with it (a quarter turn swaps the square's diagonal)
  for (const [dx, dz, mask, w0, w1, uv0, uv1] of clip.sq) {
    const cs = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => rotQ(dx + a, dz + b, r)), ox = Math.min(...cs.map(c => c[0])), oz = Math.min(...cs.map(c => c[1]));
    const gx = tx + ox, gz = tz + oz, s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s) continue;
    const x = gx - s.cx * 64, z = gz - s.cz * 64, wi = (z * 64 + x) * 2;
    snapSection(touch, s, 'grd'); touched.add(s);
    if (!w0 && !w1) { if (mask & 1) s.grd[wi] = 0; if (mask & 2) s.grd[wi + 1] = 0; continue; }
    if (Math.ceil(s.txd.length / 6) >= TXD_MAX - 4) { paintKindSquare(s, x, z, 'auto', touch); continue; }
    const inv = new Map(); [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([a, b], i) => inv.set((cs[i][0] - ox) + ',' + (cs[i][1] - oz), [a, b]));
    const ss = (w0 >>> 16) & 1, ns = ss ^ (r & 1), W = [w0, w1], UV = [uv0, uv1];
    for (let h = 0; h < 2; h++) {
      const src = SQ_TRIS[ns][h].map(([p, q]) => inv.get(p + ',' + q)), key = c => c.map(([a, b]) => a + ',' + b).sort().join(';'), want = key(src);
      const hs = key(SQ_TRIS[ss][0]) === want ? 0 : 1; if (!(mask & (1 << hs))) continue;
      const uv = []; for (const [a, b] of src) { const j = SQ_TRIS[ss][hs].findIndex(([p, q]) => p === a && q === b); uv.push(UV[hs][j * 2], UV[hs][j * 2 + 1]); }
      let w = W[hs] >>> 0;
      if (r & 3) { w = (w & ~(1 << 16)) >>> 0; if (h === 0) w = (w | (ns << 16)) >>> 0; }
      if ((w >>> 4) & 3) { snapSection(touch, s, 'txd'); const idx = txdIndex(s, uv); w = ((w & ~(0x1fff << 19)) | ((idx & 0x1fff) << 19)) >>> 0; }
      s.grd[wi + h] = w;
    }
  }
  // round it, in the made-here sections: the look follows where it must (under the sea: water; steep: rock)
  for (const [gx, gz] of ring) for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
    const qx = gx + a, qz = gz + b, s = sectionAt(P, Math.floor(qx / 64), Math.floor(qz / 64)); if (!s || !s.added) continue;
    const x = qx - s.cx * 64, z = qz - s.cz * 64, q = z * 65 + x, mx = Math.max(s.y[q], s.y[q + 1], s.y[q + 65], s.y[q + 66]);
    snapSection(touch, s, 'grd'); if (mx <= -12) { s.grd[(z * 64 + x) * 2] = 0; s.grd[(z * 64 + x) * 2 + 1] = 0; } else paintKindSquare(s, x, z, 'keep', touch); touched.add(s);
  }
  grassEdgesAround(P, bx0, bz0, bx1, bz1, touch, touched);
  for (const s of touched) rebuildSectionMesh(s);
  if (touch.size) commitIsleEdit(touch, `pasted ground (${clip.pts.length} points)`);
  // it, selected
  AREA.sel = new Map(); for (const k of fp.keys()) AREA.sel.set(k, 1); areaTrisFromPoints(); AREA.base = null; AREA.stamp = isleHist(isle).undo.length; areaShow();
  return touched.size;
}
function groundPasteStart(clip) {
  clip = clip || GCLIP.cur; if (!clip) { status('Nothing copied yet: select some ground and press Ctrl+C (or pick a stored stamp).', true); return; }
  if (!AREA.on) setTerrainMode('area');
  GCLIP.paste = { clip, r: 0, at: null }; opt('tbStamps').hidden = true;
  status(`Pasting ground (${clip.pts.length} points): click to put it down · R or Shift+←/→ turns it · Shift+click: put down and keep pasting · Esc: cancel`);
}
function groundPasteEnd() { GCLIP.paste = null; if (GCLIP.ghost) GCLIP.ghost.visible = false; }
function groundGhost(e) {
  const G = GCLIP.paste; if (!G) return; isleRay(e);
  const g = groundHit(), p = g ? g.point : raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -Y_SEA), new THREE.Vector3()); if (!p) return;
  const P = state.isleShown.parsed, tx = Math.round(p.x / SQUARE), tz = Math.round(p.z / SQUARE), vs = vertexSections(P, tx, tz), gh = vs.length ? vs[0][0].y[vs[0][1]] : null;
  const base = gh !== null && gh > Y_SEA ? gh : G.clip.L0;
  G.at = { tx, tz, base };
  if (!GCLIP.ghost) { GCLIP.ghost = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0x7fe0ff, size: 4, sizeAttenuation: false, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false })); GCLIP.ghost.frustumCulled = false; GCLIP.ghost.renderOrder = 46; }
  if (!GCLIP.ghost.parent) islandRoot.add(GCLIP.ghost);
  const pos = []; for (const [dx, dz, dy] of G.clip.pts) { const [rx, rz] = rotQ(dx, dz, G.r); pos.push((tx + rx) * SQUARE, base + dy + 12, (tz + rz) * SQUARE); }
  GCLIP.ghost.geometry.dispose(); GCLIP.ghost.geometry = new THREE.BufferGeometry(); GCLIP.ghost.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); GCLIP.ghost.visible = true;
}
// the stamps, kept in this browser
function stampsLoad() { try { return JSON.parse(localStorage.getItem('lba2.groundStamps') || '[]'); } catch { return []; } }
function stampsSave(a) { try { localStorage.setItem('lba2.groundStamps', JSON.stringify(a)); return true; } catch { status('Could not keep it: this browser\'s storage is full (delete a stamp or two).', true); return false; } }
function stampsShow() {
  const box = opt('tbStamps'), a = stampsLoad();
  box.innerHTML = a.length ? a.map((s, i) => `<div class="st-row" data-i="${i}" title="Click: paste it · double-click: rename"><span>${esc(s.name)}</span><small>${s.clip.sq.length} squares${s.clip.from ? ' · ' + esc(s.clip.from) : ''}</small><b data-del="${i}" title="Delete this stamp">✕</b></div>`).join('') : '<div class="st-empty">No stamps yet: select some ground and press ★ Store.</div>';
  box.hidden = false;
}
function groundClipSync() {
  const box = opt('tbClip'); if (!box) return; box.hidden = isleEdit.tool !== 'sculpt';
  box.querySelector('[data-clip="copy"]').disabled = !(AREA.on && AREA.sel.size); box.querySelector('[data-clip="store"]').disabled = !(AREA.on && AREA.sel.size);
  box.querySelector('[data-clip="paste"]').disabled = !GCLIP.cur; box.querySelector('[data-clip="remove"]').disabled = !(AREA.on && AREA.sel.size);
}
function groundCopyNow() { const c = groundCopy(); if (!c) { status('Select some ground first.', true); return; } GCLIP.cur = c; groundClipSync(); status(`Copied: ${c.pts.length} points, ${c.sq.length} squares. Ctrl+V pastes it (or ★ Store keeps it).`); }
opt('tbClip').addEventListener('click', e => { const b = e.target.closest('[data-clip]'); if (!b) return; const k = b.dataset.clip;
  if (k === 'remove') { areaRemove(); return; }
  if (k === 'copy') groundCopyNow();
  else if (k === 'paste') groundPasteStart();
  else if (k === 'store') { const c = groundCopy(); if (!c) { status('Select some ground first.', true); return; } GCLIP.cur = c; const a = stampsLoad(); a.push({ name: `Ground ${a.length + 1}`, clip: c, t: Date.now() }); if (stampsSave(a)) { status(`Stored as "Ground ${a.length}" (${c.sq.length} squares): ▤ Stamps to paste it again.`); stampsShow(); } groundClipSync(); }
  else if (k === 'list') { if (opt('tbStamps').hidden) stampsShow(); else opt('tbStamps').hidden = true; }
});
opt('tbStamps').addEventListener('click', e => { const d = e.target.closest('[data-del]'); const a = stampsLoad();
  if (d) { e.stopPropagation(); const i = +d.dataset.del; if (a[i] && confirm(`Delete the stamp "${a[i].name}"?`)) { a.splice(i, 1); stampsSave(a); stampsShow(); } return; }
  const row = e.target.closest('.st-row'); if (row && a[+row.dataset.i]) { GCLIP.cur = a[+row.dataset.i].clip; groundClipSync(); groundPasteStart(GCLIP.cur); } });
opt('tbStamps').addEventListener('dblclick', e => { const row = e.target.closest('.st-row'); if (!row) return; const a = stampsLoad(), s = a[+row.dataset.i]; if (!s) return; const n = prompt('Name this stamp:', s.name); if (n && n.trim()) { s.name = n.trim().slice(0, 60); stampsSave(a); stampsShow(); } });
window.addEventListener('keydown', e => {
  if (state.mode !== 'isle' || !state.isleShown || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
  const G = GCLIP.paste;
  if (G) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); groundPasteEnd(); status('Paste cancelled.'); return; }
    if (e.key === 'r' || e.key === 'R' || (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) { e.preventDefault(); e.stopImmediatePropagation(); G.r = (G.r + (e.key === 'ArrowLeft' ? 3 : 1)) & 3; if (G.lastE) groundGhost(G.lastE); status(`Turned ${G.r * 90}°`); return; }
  }
  if (isleEdit.tool !== 'sculpt' || !(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k === 'c' && AREA.on && AREA.sel.size) { e.preventDefault(); e.stopImmediatePropagation(); groundCopyNow(); }
  else if (k === 'v' && GCLIP.cur) { e.preventDefault(); e.stopImmediatePropagation(); groundPasteStart(); }
}, true);
window.addEventListener('pointermove', e => { if (GCLIP.paste && e.target === renderer.domElement) { GCLIP.paste.lastE = { clientX: e.clientX, clientY: e.clientY }; groundGhost(e); } }, true);
window.addEventListener('pointerdown', e => { if (GCLIP.paste && e.target === renderer.domElement && e.button === 0) GCLIP.paste.down = { x: e.clientX, y: e.clientY }; }, true);
window.addEventListener('pointerup', e => {
  const G = GCLIP.paste; if (!G || !G.down || e.button !== 0) return; const moved = Math.hypot(e.clientX - G.down.x, e.clientY - G.down.y) > 5; G.down = null; if (moved) return;   // (a drag: the view turned)
  groundGhost(e); if (!G.at) return; const n = groundPasteAt(G.clip, G.at.tx, G.at.tz, G.at.base, G.r);
  status(n ? `Pasted. It's selected: drag ▲ to lift it, arrows move it, the knobs work on it${e.shiftKey ? ' · still pasting (Esc: done)' : ''}.` : 'Nothing pasted there.');
  if (!e.shiftKey) groundPasteEnd();
}, true);
let areaDrag = null;
function areaDragStart() {
  if (!AREA.base || AREA.stamp !== isleHist(state.isleShown).undo.length) areaRebase();
  areaDrag = { p0: AREA.pivot.position.clone(), dy0: AREA.dy, slope0: isleEdit.sculpt.slope, axis: AREA.gizmo.axis, touch: new Map(), last: 0 };
}
function areaDragMove() {
  if (!areaDrag) return;
  const p = AREA.pivot.position, now = performance.now();
  if (areaDrag.axis === 'X') {   // the orange handle: the slope's width (in squares), the arrow staying where it was
    const v = Math.max(0, Math.min(24, Math.round(areaDrag.slope0 + (p.x - areaDrag.p0.x) / SQUARE)));
    isleEdit.sculpt.slope = v; opt('ipSlope').value = v; opt('ipSlopeVal').textContent = v;
  } else AREA.dy = areaDrag.dy0 + (p.y - areaDrag.p0.y);
  if (now - areaDrag.last < 40) return; areaDrag.last = now;
  for (const s of areaApply(areaDrag.touch)) rebuildSectionMesh(s);
  status(`Area: ${AREA.dy >= 0 ? '+' : ''}${Math.round(AREA.dy)} high · slope ${isleEdit.sculpt.slope} squares wide`);
}
function areaDragEnd() {
  if (!areaDrag) return;
  for (const s of areaApply(areaDrag.touch)) rebuildSectionMesh(s);
  if (areaDrag.touch.size) commitIsleEdit(areaDrag.touch, areaDrag.axis === 'X' ? `area slope ${isleEdit.sculpt.slope}` : `${AREA.dy >= 0 ? 'raised' : 'lowered'} an area`);
  AREA.stamp = isleHist(state.isleShown).undo.length; areaDrag = null; areaShow();
}
function areaReapply() {   // the slider moved: the slope again on the same lift
  if (!AREA.on || !AREA.sel.size) return;
  if (!AREA.base || AREA.stamp !== isleHist(state.isleShown).undo.length) { areaRebase(); return; }
  if (!AREA.dy && !AREA.dyT && !AREA.dyB && !AREA.tx && !AREA.tz && !AREA.ang) return;
  const touch = new Map(); for (const s of areaApply(touch)) rebuildSectionMesh(s);
  clearTimeout(AREA.t); AREA.pend = AREA.pend || new Map(); for (const [s, v] of touch) if (!AREA.pend.has(s)) AREA.pend.set(s, v);
  const fl = () => { pendingCommits.delete('area'); clearTimeout(AREA.t); if (AREA.pend && AREA.pend.size) commitIsleEdit(AREA.pend, `area slope ${isleEdit.sculpt.slope}`); AREA.pend = null; AREA.stamp = isleHist(state.isleShown).undo.length; areaShow(); };
  AREA.t = setTimeout(fl, 500); pendingCommits.set('area', fl);
}
// the terrain under the selection goes: down to the sea floor (its edge eased over the slope), its squares water
function areaRemove() {
  if (!AREA.on || !AREA.sel.size) { status('Select an area first (Sculpt > Area).', true); return; }
  areaRebase(); AREA.base.look = null; const P = state.isleShown.parsed, { F, base } = AREA.base, Wd = isleEdit.sculpt.slope, touch = new Map(), touched = new Set();
  for (const [k, y0] of base) {
    const gx = Math.floor(k / 8192), gz = k - gx * 8192, d = F.D[(gz - F.z0) * F.W + gx - F.x0], f = d <= 0 ? 1 : Wd <= 0 || d >= Wd ? 0 : (t => t * t * (3 - 2 * t))(1 - d / Wd);
    const y = Math.round(y0 + (LAND.deep - y0) * f); for (const [s, i] of vertexSections(P, gx, gz)) { if (s.y[i] === y) continue; snapSection(touch, s, 'y'); s.y[i] = y; touched.add(s); }
  }
  for (const s of touched) { snapSection(touch, s, 'grd'); snapSection(touch, s, 'lum'); }
  for (const s of touched) for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {   // squares wholly under the sea: water (not drawn)
    const q = z * 65 + x; if (Math.max(s.y[q], s.y[q + 1], s.y[q + 65], s.y[q + 66]) <= -12) { s.grd[(z * 64 + x) * 2] = 0; s.grd[(z * 64 + x) * 2 + 1] = 0; }
  }
  // what stood on it goes too: objects and kits on ground that was dry before and is under the water now, inside what was
  // removed (boats, buoys and piers out over water that always was water stay where they are)
  let goneObj = 0, goneKit = 0; const isle = state.isleShown, kit0 = kitState();
  const sunk = (x, z) => { const y0 = base.get(Math.round(x / SQUARE) * 8192 + Math.round(z / SQUARE)); if (y0 === undefined || y0 <= -12) return false; const g = groundHeight(P, x, z); return g !== null && g <= -12; };
  for (const s of touched) { const keep = s.decors.filter(d => !sunk(s.cx * SECTION + d.x, s.cz * SECTION + d.z));
    if (keep.length !== s.decors.length) { snapSection(touch, s, 'decors'); goneObj += s.decors.length - keep.length; s.decors = keep; renumber(s); } }
  const kl = kitPlaced(isle);
  for (let i = kl.length - 1; i >= 0; i--) if (sunk(kl[i].x, kl[i].z)) { kl.splice(i, 1); goneKit++; }
  areaLooks(touched, touch); for (const s of touched) rebuildSectionMesh(s);
  if (goneObj) buildIsleObjects(isle); if (goneKit) { kitSave(); buildKitLayer(); }
  if (touch.size) { commitIsleEdit(touch, 'removed terrain'); if (goneKit) { const h = isleHist(isle); h.undo[h.undo.length - 1].kits = { before: kit0, after: kitState() }; } }
  AREA.sel.clear(); AREA.base = null; areaShow();
  status(`Removed: that ground is sea now${goneObj || goneKit ? `, and the ${[goneObj ? goneObj + ' object' + (goneObj > 1 ? 's' : '') : '', goneKit ? goneKit + ' kit' + (goneKit > 1 ? 's' : '') : ''].filter(Boolean).join(' and ')} on it` : ''} (Ctrl+Z brings it back).`);
}
// painting the selection (the brush ring shows where)
window.addEventListener('pointerdown', e => {
  if (!AREA.on || e.button !== 0 || e.target !== renderer.domElement || state.mode !== 'isle') return;
  if (GCLIP.paste) return;   // (pasting: a click puts it down, a drag turns the view)
  if (AREA.gizmo && AREA.gizmo.object && AREA.gizmo.axis !== null) return;   // (on its arrow)
  e.preventDefault(); e.stopImmediatePropagation();
  { const h = AREA.sel.size ? areaHandleHit(e) : null;
    if (h) {   // a height handle: dragged up or down
      if (!AREA.base || AREA.stamp !== isleHist(state.isleShown).undo.length) areaRebase();
      const R = AREA.hAt[h], d = camera.position.distanceTo(new THREE.Vector3(R.cx, R.y, R.cz)), rect = renderer.domElement.getBoundingClientRect();
      AREA.hDrag = { h, y0: e.clientY, upp: d * 2 * Math.tan(camera.fov * Math.PI / 360) / rect.height, dyT0: AREA.dyT || 0, dyB0: AREA.dyB || 0, yT: AREA.hAt.T.y, yB: AREA.hAt.B.y, both: e.shiftKey, touch: new Map(), last: 0 };
      controls.enabled = false; return;
    } }
  if (AREA.sel.size && areaRingHit(e)) {   // the slope ring: dragged out or in
    const q = areaRingPoint(e); if (q) { AREA.ringDrag = { w0: isleEdit.sculpt.slope, d0: Math.hypot(q.x - AREA.ringAt.cx, q.z - AREA.ringAt.cz) }; controls.enabled = false; } return;
  }
  const p = landPoint(e); if (!p) return;
  if (e.ctrlKey || e.metaKey) { AREA.rect = { a: p, keep: e.shiftKey || e.altKey ? new Set(AREA.tris) : new Set(), sub: e.altKey }; AREA.down = true; return; }   // a rectangle
  if (!e.shiftKey && !e.altKey) { AREA.sel.clear(); AREA.tris.clear(); }
  AREA.down = true; AREA.rect = null; AREA.sub = e.altKey; areaPaint(p, AREA.sub);
}, true);
window.addEventListener('pointermove', e => {
  if (!AREA.on || state.mode !== 'isle' || e.target !== renderer.domElement) return;
  const p = landPoint(e); if (!p) return;
  if (LAND.ring) { LAND.ring.visible = !(AREA.gizmo && AREA.gizmo.dragging); LAND.ring.position.set(p.x, p.y + 20, p.z); LAND.ring.scale.set(isleEdit.sculpt.radius * SQUARE, 1, isleEdit.sculpt.radius * SQUARE); }
  if (GCLIP.paste) { if (AREA.hovPts) AREA.hovPts.visible = false; if (AREA.hovTri) AREA.hovTri.visible = false; return; }
  if (AREA.hDrag) {   // a height handle being dragged
    e.stopImmediatePropagation(); const D = AREA.hDrag, dv = (D.y0 - e.clientY) * D.upp, both = D.both || e.shiftKey;
    AREA.dyT = D.dyT0 + (D.h === 'T' || both ? dv : 0); AREA.dyB = D.dyB0 + (D.h === 'B' || both ? dv : 0);
    const A = AREA.hAt; areaHandles(A.T.cx, A.T.cz, D.yT + (AREA.dyT - D.dyT0), D.yB + (AREA.dyB - D.dyB0), AREA.ringAt ? AREA.ringAt.r0 : 2);
    if (AREA.hovPts) AREA.hovPts.visible = false; if (AREA.hovTri) AREA.hovTri.visible = false; if (LAND.ring) LAND.ring.visible = false;
    const now = performance.now(); if (now - D.last < 40) return; D.last = now;
    for (const s of areaApply(D.touch)) rebuildSectionMesh(s);
    status(`Area: top ${AREA.dyT >= 0 ? '+' : ''}${Math.round(AREA.dyT)} · bottom ${AREA.dyB >= 0 ? '+' : ''}${Math.round(AREA.dyB)}`); return;
  }
  if (AREA.ringDrag) {   // the slope ring being dragged: the slope's width by how far out it is
    e.stopImmediatePropagation(); const q = areaRingPoint(e); if (!q) return;
    const v = Math.max(0, Math.min(24, Math.round(AREA.ringDrag.w0 + (Math.hypot(q.x - AREA.ringAt.cx, q.z - AREA.ringAt.cz) - AREA.ringDrag.d0) / SQUARE)));
    if (v !== isleEdit.sculpt.slope) { isleEdit.sculpt.slope = v; opt('ipSlope').value = v; opt('ipSlopeVal').textContent = v; areaReapply(); areaShow(); status(`Slope: ${v} squares wide`); }
    if (AREA.hovPts) AREA.hovPts.visible = false; if (AREA.hovTri) AREA.hovTri.visible = false; if (LAND.ring) LAND.ring.visible = false; return;
  }
  { const hh = AREA.sel.size > 0 && !AREA.down ? areaHandleHit(e) : null; if (AREA.topRing) { AREA.topRing.material.color.setHex(hh === 'T' ? 0xb8fff6 : 0x5ad2c8); AREA.botRing.material.color.setHex(hh === 'B' ? 0xfff1c4 : 0xffd25a); }
    if (hh) { renderer.domElement.style.cursor = 'ns-resize'; if (AREA.hovPts) AREA.hovPts.visible = false; if (AREA.hovTri) AREA.hovTri.visible = false; if (LAND.ring) LAND.ring.visible = false; return; } }
  { const onRing = AREA.sel.size > 0 && !AREA.down && areaRingHit(e); if (AREA.ring) { AREA.ring.material.color.setHex(onRing ? 0xffd25a : 0xf29a4a); AREA.ring.material.opacity = onRing ? 1 : 0.95; } renderer.domElement.style.cursor = onRing ? 'ew-resize' : '';
    if (onRing) { if (AREA.hovPts) AREA.hovPts.visible = false; if (AREA.hovTri) AREA.hovTri.visible = false; if (LAND.ring) LAND.ring.visible = false; return; } }
  if (AREA.hovPts) {   // the points the brush would take (half see-through)
    const Pp = state.isleShown.parsed, R = (e.ctrlKey || e.metaKey) && !AREA.down ? 0.5 : isleEdit.sculpt.radius, gx0 = p.x / SQUARE, gz0 = p.z / SQUARE, hp = [];
    const ht = [], Hv = (gx, gz) => { const vs = vertexSections(Pp, gx, gz); return vs.length ? Math.max(vs[0][0].y[vs[0][1]], Y_SEA) : 0; }, seenV = new Set();
    if (!(AREA.gizmo && (AREA.gizmo.dragging || AREA.gizmo.axis !== null)) && !(AREA.down && AREA.rect))
      for (const k of trisInCircle(gx0, gz0, R)) { const [gx, gz, h] = triOf(k), t = squareTris(Pp, gx, gz)[h];
        for (const [vx, vz] of t) { ht.push(vx * SQUARE, Hv(vx, vz) + 16, vz * SQUARE); const vk = areaKey(vx, vz); if (!seenV.has(vk)) { seenV.add(vk); hp.push(vx * SQUARE, Hv(vx, vz) + 18, vz * SQUARE); } } }
    if (!AREA.hovTri) { AREA.hovTri = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 })); AREA.hovTri.frustumCulled = false; AREA.hovTri.renderOrder = 45; scene.add(AREA.hovTri); }
    AREA.hovTri.geometry.dispose(); AREA.hovTri.geometry = new THREE.BufferGeometry(); AREA.hovTri.geometry.setAttribute('position', new THREE.Float32BufferAttribute(ht, 3)); AREA.hovTri.visible = ht.length > 0;
    AREA.hovTri.material.color.setHex(e.altKey ? 0xff8a6a : 0xffe9a8);
    AREA.hovPts.geometry.dispose(); AREA.hovPts.geometry = new THREE.BufferGeometry(); AREA.hovPts.geometry.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); AREA.hovPts.visible = hp.length > 0;
    AREA.hovPts.material.color.setHex(e.altKey ? 0xff8a6a : 0xffe9a8);   // (Alt: these would be taken away)
  }
  if (AREA.down && AREA.rect) {   // the rectangle so far
    e.stopImmediatePropagation(); const R0 = AREA.rect, Pp = state.isleShown.parsed, x0 = Math.round(Math.min(R0.a.x, p.x) / SQUARE), x1 = Math.round(Math.max(R0.a.x, p.x) / SQUARE), z0 = Math.round(Math.min(R0.a.z, p.z) / SQUARE), z1 = Math.round(Math.max(R0.a.z, p.z) / SQUARE);
    const xa = Math.min(R0.a.x, p.x) / SQUARE, xb = Math.max(R0.a.x, p.x) / SQUARE, za = Math.min(R0.a.z, p.z) / SQUARE, zb = Math.max(R0.a.z, p.z) / SQUARE;
    AREA.tris = new Set(R0.keep);
    for (let gz = Math.floor(za) - 1; gz <= Math.ceil(zb); gz++) for (let gx = Math.floor(xa) - 1; gx <= Math.ceil(xb); gx++) { if (!sectionAt(Pp, Math.floor(gx / 64), Math.floor(gz / 64))) continue;
      squareTris(Pp, gx, gz).forEach((t, h) => { const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cz = (t[0][1] + t[1][1] + t[2][1]) / 3; if (cx < xa || cx > xb || cz < za || cz > zb) return; if (R0.sub) AREA.tris.delete(triKey(gx, gz, h)); else AREA.tris.add(triKey(gx, gz, h)); }); }
    areaPointsFromTris(); AREA.base = null; areaShow(); terrainBarSync(); return;
  }
  if (AREA.down) { e.stopImmediatePropagation(); areaPaint(p, AREA.sub || e.altKey); terrainBarSync(); }
}, true);
window.addEventListener('pointerup', () => {
  if (AREA.hDrag) { const D = AREA.hDrag; for (const s of areaApply(D.touch)) rebuildSectionMesh(s);
    if (D.touch.size) commitIsleEdit(D.touch, D.both ? `${AREA.dyT >= 0 ? 'raised' : 'lowered'} an area` : D.h === 'T' ? 'moved an area\'s top' : 'moved an area\'s bottom');
    AREA.stamp = isleHist(state.isleShown).undo.length; AREA.hDrag = null; controls.enabled = true; areaShow(); }
  if (AREA.ringDrag) { AREA.ringDrag = null; controls.enabled = true; areaShow(); } if (AREA.down) { AREA.down = false; AREA.rect = null; if (typeof terrainBarSync === 'function') terrainBarSync(); } }, true);
renderer.domElement.addEventListener('dblclick', e => { if (!AREA.on || state.mode !== 'isle') return; const p = landPoint(e); if (p) { e.preventDefault(); e.stopImmediatePropagation(); areaWand(p); } }, true);
function ctxGroundOpen(x, y, pt) {
  const s = heroSpotOf(state.isleShown);
  ctxm.hit = { ground: { x: pt.x, y: pt.y, z: pt.z } };
  if (isleEdit.tool === 'sculpt' || isleEdit.tool === 'paint') { ctxSculptOpen(x, y, pt, s); return; }
  ctxShow(x, y, { title: 'Ground', sub: `${Math.round(pt.x)}, ${Math.round(pt.z)} · height ${Math.round(pt.y)}`, groups: [
    [CM('hero', s ? 'Move Twinsen here' : 'Twinsen here', { icon: '☺', tip: 'Put Twinsen here, facing away from you: Play starts from here' }), CM('heroplay', 'Play from here', { icon: '▶', tip: 'Put him here and play' })],
    [{ label: 'Add an emitter', icon: '✦', sub: Object.entries(EMITTER_KINDS).map(([k, K]) => CM('emitadd:' + k, K.name, { icon: K.icon, tip: `A field of ${K.name.toLowerCase()} here (its settings open)` })) }]] });
}
/* Right-click on the ground while sculpting or painting: what you can do there and with the selection */
function ctxSculptOpen(x, y, pt, s) {
  const P = state.isleShown.parsed, gx = Math.floor(pt.x / SQUARE), gz = Math.floor(pt.z / SQUARE), sec = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64));
  const kind = sqClass(P, gx, gz), has = AREA.on && AREA.sel.size > 0, h = Math.round(pt.y), painting = isleEdit.tool === 'paint';
  const KN = { grass: 'grass', rock: 'rock', sand: 'sand', dirt: 'dirt', mixed: 'two looks', other: 'ground' };
  const kinds = [['auto', 'Auto', '◩'], ['grass', 'Grass', '▦'], ['dirt', 'Dirt', '▦'], ['sand', 'Sand', '▦'], ['rock', 'Rock', '▦']].map(([k, t, ic]) => CM('sc:paint:' + k, t, { icon: ic, tip: has ? `Paint the selection ${t.toLowerCase()} (edges as the game's)` : `Paint this square ${t.toLowerCase()}` }));
  const paint = painting ? [has ? 'Paint the selection' : 'Paint this square', ...kinds] : [{ label: has ? 'Paint the selection' : 'Paint this square', icon: '◩', sub: kinds }];
  const shape = has ? [CM('sc:raise', 'Raise', { icon: '▲', tip: 'The selection a step up (Strength: the step)' }), CM('sc:lower', 'Lower', { icon: '▼', tip: 'The selection a step down' }), CM('sc:flatten', 'Level', { icon: '▬', tip: 'The selection to its average height' }),
      CM('sc:levelto', `Level to ${h}`, { icon: '⊥', tip: 'The selection to the height you clicked' }), CM('sc:smooth', 'Smooth', { icon: '≈', tip: 'Soften its bumps and steps' }), CM('sc:water', 'Dig to water', { icon: '≋' })]
    : [CM('sc:levelhere', `Level brush to ${h}`, { icon: '▬', tip: 'The Level brush, set to this height: paint to level ground to it' }), CM('sc:tool:smooth', 'Smooth brush', { icon: '≈' }), CM('sc:tool:ramp', 'Ramp from here…', { icon: '⟋', tip: 'The Ramp tool: drag from here to where it goes' }), CM('sc:tool:water', 'Dig to water', { icon: '≋' })];
  const select = has ? [CM('sc:grow', 'Grow', { icon: '+', key: '+', tip: 'A square more all round' }), CM('sc:shrink', 'Shrink', { icon: '−', key: '−', tip: 'A square less all round' }), CM('sc:copy', 'Copy', { icon: '⧉', key: 'Ctrl+C' }), CM('sc:store', 'Store as a stamp', { icon: '★', tip: 'Keep it, to paste any time' }), ...(ctxPasteItems(false) || [])]
    : [CM('sc:selhere', 'Select here', { icon: '◌', tip: `A brush ${isleEdit.sculpt.radius} squares across (Shift adds)` }), CM('sc:wand', 'Select the landmass', { icon: '✦', tip: 'The whole landmass (or stretch of water) here' }), CM('sc:selsq', 'Select this square', { icon: '▫' }), ...(ctxPasteItems(false) || [])];
  const groups = painting ? [paint, select, shape] : has ? [shape, paint, select] : [shape, select, paint];
  ctxShow(x, y, { title: has ? `Ground · ${AREA.tris.size} triangles selected` : 'Ground', sub: `${KN[kind] || 'water'} · height ${h}${sec ? ` · section ${sec.cx},${sec.cz}${sec.added ? ' (yours)' : ''}` : ''}`, groups: [
    ...groups,
    has ? [CM('sc:clear', 'Clear the selection', { icon: '✕', key: 'Esc' })] : null,
    [CM('hero', s ? 'Move Twinsen here' : 'Twinsen here', { icon: '☺' }), CM('heroplay', 'Play from here', { icon: '▶' }), { label: 'Add an emitter', icon: '✦', sub: Object.entries(EMITTER_KINDS).map(([k, K]) => CM('emitadd:' + k, K.name, { icon: K.icon, tip: `A field of ${K.name.toLowerCase()} here (its settings open)` })) }]] });
}
function sculptMenuAct(a, p) {
  const isle = state.isleShown, P = isle.parsed, toArea = () => { if (!AREA.on) setTerrainMode('area'); };
  const pasteHere = (clip, r) => { toArea(); const tx = Math.round(p.x / SQUARE), tz = Math.round(p.z / SQUARE), vs = vertexSections(P, tx, tz), gh = vs.length ? vs[0][0].y[vs[0][1]] : null;
    const n = groundPasteAt(clip, tx, tz, gh !== null && gh > Y_SEA ? gh : clip.L0, r); status(n ? 'Pasted here. It\'s selected: drag ▲ to lift it, arrows move it.' : 'Nothing pasted there.'); terrainBarSync(); };
  if (a === 'sc:selhere') { toArea(); areaPaint(p, false); terrainBarSync(); }
  else if (a === 'sc:selsq') { toArea(); const gx = Math.floor(p.x / SQUARE), gz = Math.floor(p.z / SQUARE); AREA.tris.add(triKey(gx, gz, 0)); AREA.tris.add(triKey(gx, gz, 1)); areaPointsFromTris(); AREA.base = null; areaShow(); terrainBarSync(); }
  else if (a === 'sc:wand') { toArea(); areaWand(p); }
  else if (a === 'sc:copy') groundCopyNow();
  else if (a === 'sc:store') opt('tbClip').querySelector('[data-clip="store"]').click();
  else if (a === 'sc:clear') areaClear();
  else if (a === 'sc:grow' || a === 'sc:shrink') areaGrow(a === 'sc:grow' ? 1 : -1);
  else if (['sc:raise', 'sc:lower', 'sc:flatten', 'sc:smooth', 'sc:water'].includes(a)) areaDo(a.slice(3));
  else if (a === 'sc:levelto') { const h = Math.round(p.y); areaOp(`levelled the selection to ${h}`, () => h); status(`Levelled the selection to ${h}.`); }
  else if (a === 'sc:levelhere') { setTerrainMode('flatten'); isleEdit.sculpt.levelH = Math.round(p.y); terrainBarSync(); status(`Level brush: paint to level the ground to ${Math.round(p.y)} (Alt+click picks another height; Esc forgets it).`); }
  else if (a.startsWith('sc:tool:')) setTerrainMode(a.slice(8));
  else if (a === 'sc:paste' && GCLIP.cur) pasteHere(GCLIP.cur, 0);
  else if (a === 'sc:pasteR' && GCLIP.cur) pasteHere(GCLIP.cur, 1);
  else if (a === 'sc:pastefollow') groundPasteStart();
  else if (a.startsWith('sc:stamp:')) { const st = stampsLoad()[+a.slice(9)]; if (st) { GCLIP.cur = st.clip; pasteHere(st.clip, 0); } }
  else if (a === 'sc:stamps') { if (isleEdit.tool !== 'sculpt') setIsleTool('sculpt'); toArea(); stampsShow(); }
  else if (a.startsWith('sc:paint:')) {
    const k = a.slice(9);
    if (AREA.on && AREA.sel.size) { areaDo(k); return; }
    const gx = Math.floor(p.x / SQUARE), gz = Math.floor(p.z / SQUARE), s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s) return;
    const touch = new Map(), touched = new Set(); if (paintKindSquare(s, gx - s.cx * 64, gz - s.cz * 64, k, touch)) touched.add(s);
    grassEdgesAround(P, gx, gz, gx, gz, touch, touched); for (const t of touched) rebuildSectionMesh(t);
    if (touch.size) commitIsleEdit(touch, `painted a square ${k}`); status(touch.size ? `Painted the square ${k}.` : 'It looks that way already.');
  }
}
function ctxHeroSpotOpen(x, y) {
  ctxm.hit = { heroSpotHit: true };
  ctxShow(x, y, { title: 'Twinsen', sub: 'Play starts here', groups: [
    [CM('heroplay', 'Play from here', { icon: '▶', tip: 'Play, starting where he stands' })],
    [CM('heroturn', 'Turn him ↻', { icon: '⟳', tip: 'An eighth of a turn' }), CM('heroface', 'Face away from me', { icon: '⇡' })],
    [CM('herodel', 'Take him away', { icon: '✕', danger: true, tip: 'Play starts from where you look again' })]] });
}
function heroMenuAct(a, c) {
  const isle = state.isleShown; if (!isle || !isle.parsed) return;
  const s = heroSpotOf(isle);
  if (a === 'hero' || a === 'heroplay') {
    const p = c.ground || (c.hit && c.hit.point) || null;
    if (p) {
      if (!standable(isle.parsed, p.x, p.z)) { status('He can\'t stand there (water, or too steep).', true); return; }
      heroSpot.map[isle.name] = { x: Math.round(p.x), z: Math.round(p.z), beta: heroFaceAway() }; heroSpotSave();
    }
    if (a === 'heroplay') playStart();
    else status(state.file3d ? 'Twinsen is here. Play starts from here (right-click him to turn him or take him away).' : 'His spot is set; open the game folder (BODY, ANIM, RESS) to see him.');
  } else if (a === 'heroturn' && s) { s.beta = (s.beta + 512) & 4095; heroSpotSave(); }
  else if (a === 'heroface' && s) { s.beta = heroFaceAway(); heroSpotSave(); }
  else if (a === 'herodel' && s) { delete heroSpot.map[isle.name]; heroSpotSave(); status('Twinsen taken away: Play starts from where you look.'); }
  heroSpotSync(performance.now());
}
const BEH_NAMES = ['Normal', 'Sporty', 'Aggressive', 'Discreet'], BEH_ACTION = ['search', 'jump', 'fight', 'hide'];
function playHud() {
  opt('playBeh').textContent = BEH_NAMES[play.beh] + (play.run && play.behWant !== 1 ? ' (running)' : '');
  opt('playAct').textContent = BEH_ACTION[play.beh];
  opt('playCam').textContent = play.camFollow ? (play.camGentle ? 'follows gently' : 'follows') : 'the game\'s';
  opt('playCtl').textContent = play.aimMode ? 'face the mouse' : 'tank';
  opt('playSnd').textContent = sfx.muted ? 'off' : 'on';
  opt('playLook').textContent = lightCfg.on ? 'Enhanced' : 'Normal';
  opt('playWorld').textContent = opt('worldLbl') ? opt('worldLbl').textContent : ''; opt('playSendell').textContent = typeof sendellCfg === 'object' && sendellCfg && sendellCfg.on ? 'on' : 'off';
  opt('playDeath').textContent = deathCfg.classic ? 'classic' : 'ragdoll';
  opt('playLight').textContent = { off: 'off', hand: 'magic', flash: 'flashlight' }[heroLight.mode];
  musicLevelUi();
}
// the world looks, one after another while playing: the presets, then your own
function playCycleWorld(dir) {
  const ids = [...WORLD_PRESETS.map(p => p.id), ...worldUi.mine.filter(m => presetKind(m) === 'isle').map(m => 'mine:' + m.name)];
  const i = ids.indexOf(worldUi.cur), id = ids[((i < 0 ? (dir > 0 ? -1 : 0) : i) + dir + ids.length) % ids.length];
  worldApplyId(id); playHud();
}
opt('playWorld').addEventListener('click', () => playCycleWorld(1));
opt('playSendell').addEventListener('click', () => sendellToggle());
function playToggleLook() { const el = opt('optEnh'); el.checked = !el.checked; el.dispatchEvent(new Event('change', { bubbles: true })); playHud(); }
opt('playLook').addEventListener('click', playToggleLook);
opt('playDeath').addEventListener('click', () => { deathCfg.classic = !deathCfg.classic; try { localStorage.setItem('lba2.deaths', deathCfg.classic ? 'classic' : 'ragdoll'); } catch { } playHud(); });
// one frame of play
