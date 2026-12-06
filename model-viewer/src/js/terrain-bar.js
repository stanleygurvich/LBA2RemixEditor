/* --- The terrain bar (as a city builder's): every ground tool in one row under the view while you sculpt or paint;
   1-8 pick the shape tools; the wheel sets the size, Shift+wheel the strength (Area: its slope, Land: the ground up or
   down); Alt does the opposite (raise/lower, land/water, Level: Alt+click picks its height). */
const TB_HINT = {
  raise: 'Paint to raise · Alt: lower', lower: 'Paint to lower (down into the sea too) · Alt: raise', flatten: 'Paint to level to where you start · Alt+click: pick a height',
  smooth: 'Paint over bumps and steps', ramp: 'Drag from one spot to another: a ramp between their heights, as wide as the brush',
  area: 'Select ground: paint (Shift adds, Alt takes away) · Ctrl+drag: a rectangle · double-click: a whole landmass or stretch of water',
  land: 'Paint land out of the sea · Alt: back to water · Shift+wheel: brush size', water: 'Paint to dig it away to water · Alt: fill back up',
  auto: 'Paint the look by itself (by height and slope) · the tint shows where and what · Size 0: one triangle', grass: 'Paint grass · the tint shows where · Size 0 (Shift+wheel down): one triangle', dirt: 'Paint dirt · Size 0: one triangle', sand: 'Paint sand · Size 0: one triangle', rock: 'Paint rock · Size 0: one triangle' };
function terrainMode() { return isleEdit.tool === 'paint' ? (isleEdit.paint.what === 'kind' ? isleEdit.paint.kind : null) : isleEdit.tool === 'sculpt' ? isleEdit.sculpt.mode : null; }
function setTerrainMode(m) {
  if (AREA.on && AREA.sel.size && ['raise', 'lower', 'flatten', 'smooth', 'land', 'water', 'auto', 'grass', 'dirt', 'sand', 'rock'].includes(m)) { areaDo(m); return; }   // a selection: the button acts on it
  if (['auto', 'grass', 'dirt', 'sand', 'rock', 'shallow'].includes(m)) { if (isleEdit.tool !== 'paint') setIsleTool('paint'); isleEdit.paint.what = 'kind'; isleEdit.paint.kind = m; }
  else { if (isleEdit.tool !== 'sculpt') setIsleTool('sculpt'); isleEdit.sculpt.mode = m; }
  updateIsleUi(); sculptModeSync(); terrainBarSync();
}
function terrainBarSync() {
  const bar = opt('terrainBar'); if (!bar) return;
  const on = state.mode === 'isle' && !!state.isleShown && (isleEdit.tool === 'sculpt' || isleEdit.tool === 'paint') && !(typeof play === 'object' && play && play.on);
  bar.hidden = !on; if (!on) return;
  const m = terrainMode(), paint = isleEdit.tool === 'paint', S = isleEdit.sculpt, size = paint ? isleEdit.paint.radius : S.radius;
  bar.querySelectorAll('[data-tm]').forEach(b => b.classList.toggle('on', b.dataset.tm === m));
  const sz = opt('tbSize'), st = opt('tbStr'); if (document.activeElement !== sz) sz.value = size; if (document.activeElement !== st) st.value = S.strength;
  opt('tbSizeV').textContent = paint && size === 0 ? '1 tri' : size; opt('tbStrV').textContent = S.strength; st.disabled = paint;
  { let slots = ''; if (AREA.on && AREA.sel.size) { const k0 = AREA.sel.keys().next().value, gx = Math.floor(k0 / 8192), s0 = sectionAt(state.isleShown.parsed, Math.floor(gx / 64), Math.floor((k0 - gx * 8192) / 64)); if (s0) slots = ` · section ${s0.cx},${s0.cz} textures ${Math.ceil(s0.txd.length / 6)}/${TXD_MAX}`; }
    opt('tbSel').textContent = AREA.on && AREA.sel.size ? `Selected: ${AREA.tris.size} triangles${slots} · Esc clears` : ''; }
  if (typeof knobsSync === 'function') knobsSync();
  if (typeof groundClipSync === 'function') groundClipSync();
  opt('tbHint').textContent = (AREA.on && AREA.sel.size ? 'Every button acts on the selection · drag ▲ to lift · drag the orange ring: slope · arrows move · Shift+←/→ turn · + / - grow, shrink · Ctrl+C copy, Ctrl+V paste' : TB_HINT[m] || 'Pick a tool') + (m === 'flatten' && S.levelH !== undefined && S.levelH !== null ? ` · height ${S.levelH}` : '');
}
opt('terrainBar').addEventListener('click', e => { const b = e.target.closest('[data-tm]'); if (b) setTerrainMode(b.dataset.tm); });
opt('tbSize').addEventListener('input', e => { let v = +e.target.value; if (isleEdit.tool === 'paint') { isleEdit.paint.radius = v; opt('ipPaintRadius').value = v; opt('ipPaintRadiusVal').textContent = v; } else { v = Math.max(1, v); e.target.value = v; isleEdit.sculpt.radius = v; opt('ipRadius').value = v; opt('ipRadiusVal').textContent = v; } terrainBarSync(); });
opt('tbStr').addEventListener('input', e => { isleEdit.sculpt.strength = +e.target.value; opt('ipStrength').value = e.target.value; opt('ipStrengthVal').textContent = e.target.value; terrainBarSync(); });
// keys 1-8 (sculpting or painting), Esc forgets a picked level height
window.addEventListener('keydown', e => {
  if (state.mode !== 'isle' || !(isleEdit.tool === 'sculpt' || isleEdit.tool === 'paint') || e.ctrlKey || e.metaKey || e.altKey || (typeof play === 'object' && play && play.on)) return;
  if (/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '') && document.activeElement.type !== 'range') return;
  const m = { 1: 'area', 2: 'raise', 3: 'lower', 4: 'flatten', 5: 'smooth', 6: 'ramp', 7: 'land', 8: 'water' }[e.key];
  if (AREA.on && AREA.sel.size && (e.key === '+' || e.key === '=' || e.key === '-')) { e.preventDefault(); e.stopImmediatePropagation(); areaGrow(e.key === '-' ? -1 : 1); return; }
  if (m) { e.preventDefault(); e.stopImmediatePropagation(); setTerrainMode(m); return; }
  if (e.key === 'Escape' && isleEdit.sculpt.mode === 'flatten' && isleEdit.sculpt.levelH != null) { isleEdit.sculpt.levelH = null; terrainBarSync(); status('Level: back to the height where you start.'); }
}, true);
// the wheel over the view: the size (Shift: the strength) — Land and Area keep their own Shift+wheel
window.addEventListener('wheel', e => {
  if (state.mode !== 'isle' || e.target !== renderer.domElement || !(isleEdit.tool === 'sculpt' || isleEdit.tool === 'paint')) return;
  if (!e.shiftKey) return;   // the wheel zooms the view; Shift+wheel: the brush's size
  e.preventDefault(); e.stopImmediatePropagation(); const up = (e.deltaY || e.deltaX) < 0, S = isleEdit.sculpt;
  if (isleEdit.tool === 'paint') isleEdit.paint.radius = Math.max(0, Math.min(24, isleEdit.paint.radius + (up ? 1 : -1)));
  else { S.radius = Math.max(1, Math.min(24, S.radius + (up ? 1 : -1))); opt('ipRadius').value = S.radius; opt('ipRadiusVal').textContent = S.radius; }
  LAND.r = S.radius; terrainBarSync(); if (LAND.ring && LAND.ring.visible) LAND.ring.scale.set(S.radius * SQUARE, 1, S.radius * SQUARE);
}, { capture: true, passive: false });
/* Water: digs the ground away toward the sea floor (any section), squares under the sea becoming water; Alt fills back up
   to just above the sea. Ramp: drag from A to B, a straight ramp between their heights, the brush's width, eased at its
   sides. One undo step a stroke. */
const TB = { down: false, touch: null, alt: false, a: null, line: null, last: 0 };
function terrainRing(p) { if (!LAND.ring) landBrushOn(true), landBrushOn(false); LAND.ring.visible = true; LAND.ring.position.set(p.x, p.y + 20, p.z); LAND.ring.scale.set(isleEdit.sculpt.radius * SQUARE, 1, isleEdit.sculpt.radius * SQUARE); }
function waterDab(p, fill) {
  const P = state.isleShown.parsed, R = isleEdit.sculpt.radius, gx0 = p.x / SQUARE, gz0 = p.z / SQUARE, touched = new Set(), kk = Math.min(1, isleEdit.sculpt.strength / 160);
  for (let gz = Math.floor(gz0 - R); gz <= Math.ceil(gz0 + R); gz++) for (let gx = Math.floor(gx0 - R); gx <= Math.ceil(gx0 + R); gx++) {
    const d = Math.hypot(gx - gx0, gz - gz0); if (d > R) continue;
    const t = Math.min(1, (R - d) / (R * 0.5)), k = t * t * (3 - 2 * t) * kk, want = fill ? 60 : LAND.deep;
    for (const [s, i] of vertexSections(P, gx, gz)) { const y = Math.round(s.y[i] + (want - s.y[i]) * k); if (y === s.y[i] || (fill && s.y[i] >= want)) continue; snapSection(TB.touch, s, 'y'); s.y[i] = y; touched.add(s); }
  }
  if (!touched.size) return;
  for (const s of touched) snapSection(TB.touch, s, 'lum');
  for (const s of [...touched]) for (let gz = Math.floor(gz0 - R) - 1; gz <= Math.ceil(gz0 + R) + 1; gz++) for (let gx = Math.floor(gx0 - R) - 1; gx <= Math.ceil(gx0 + R) + 1; gx++) {
    const x = gx - s.cx * 64, z = gz - s.cz * 64; if (x < 0 || x > 64 || z < 0 || z > 64) continue; s.lum[z * 65 + x] = (s.lum[z * 65 + x] & 0xf0) | slopeLight(P, s, gx, gz);
  }
  groundLooksAt(P, p.x, p.z, (R + 1) * SQUARE, TB.touch, touched);
  if (fill) for (let gz = Math.floor(gz0 - R); gz <= Math.ceil(gz0 + R); gz++) for (let gx = Math.floor(gx0 - R); gx <= Math.ceil(gx0 + R); gx++) {   // filled back: a drawn square (the auto look) where it was water
    const s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s) continue; const x = gx - s.cx * 64, z = gz - s.cz * 64, wi = (z * 64 + x) * 2;
    if (!s.grd[wi] && !s.grd[wi + 1] && paintKindSquare(s, x, z, 'auto', TB.touch)) touched.add(s);
  }
  for (const s of touched) rebuildSectionMesh(s);
}
function rampApply(A, B) {
  const P = state.isleShown.parsed, R = isleEdit.sculpt.radius, ax = A.x / SQUARE, az = A.z / SQUARE, bx = B.x / SQUARE, bz = B.z / SQUARE, hA = A.h, hB = B.h, touch = new Map(), touched = new Set();
  const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1, sh = Math.max(1.5, R * 0.7);
  for (let gz = Math.floor(Math.min(az, bz) - R - sh); gz <= Math.ceil(Math.max(az, bz) + R + sh); gz++) for (let gx = Math.floor(Math.min(ax, bx) - R - sh); gx <= Math.ceil(Math.max(ax, bx) + R + sh); gx++) {
    const t = Math.max(0, Math.min(1, ((gx - ax) * vx + (gz - az) * vz) / L2)), d = Math.hypot(gx - ax - vx * t, gz - az - vz * t);
    if (d > R + sh) continue; const w = d <= R ? 1 : (u => u * u * (3 - 2 * u))(1 - (d - R) / sh), want = hA + (hB - hA) * t;
    for (const [s, i] of vertexSections(P, gx, gz)) { const y = Math.round(s.y[i] + (want - s.y[i]) * w); if (y === s.y[i]) continue; snapSection(touch, s, 'y'); s.y[i] = y; touched.add(s); }
  }
  if (!touched.size) return;
  const cx = (A.x + B.x) / 2, cz = (A.z + B.z) / 2, rr = Math.hypot(A.x - B.x, A.z - B.z) / 2 + (R + sh + 2) * SQUARE;
  for (const s of touched) snapSection(touch, s, 'lum');
  for (const s of [...touched]) for (let z = 0; z <= 64; z++) for (let x = 0; x <= 64; x++) { const gx = s.cx * 64 + x, gz = s.cz * 64 + z; if (Math.hypot(gx * SQUARE - cx, gz * SQUARE - cz) > rr) continue; s.lum[z * 65 + x] = (s.lum[z * 65 + x] & 0xf0) | slopeLight(P, s, gx, gz); }
  groundLooksAt(P, cx, cz, rr, touch, touched);
  for (const s of touched) rebuildSectionMesh(s);
  commitIsleEdit(touch, 'made a ramp'); status(`Ramp: from ${Math.round(hA)} to ${Math.round(hB)} high, ${R * 2} squares wide.`);
}
function rampLine(A, B) {
  if (!TB.line) { TB.line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd25a, depthTest: false, transparent: true })); TB.line.renderOrder = 47; TB.line.frustumCulled = false; scene.add(TB.line); }
  if (!A || !B) { TB.line.visible = false; return; }
  const R = isleEdit.sculpt.radius * SQUARE, dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * R, nz = dx / l * R;
  TB.line.geometry.setFromPoints([new THREE.Vector3(A.x + nx, A.h + 30, A.z + nz), new THREE.Vector3(B.x + nx, B.h + 30, B.z + nz), new THREE.Vector3(B.x - nx, B.h + 30, B.z - nz), new THREE.Vector3(A.x - nx, A.h + 30, A.z - nz), new THREE.Vector3(A.x + nx, A.h + 30, A.z + nz)]);
  TB.line.visible = true;
}
const tbOn = () => state.mode === 'isle' && isleEdit.tool === 'sculpt' && (isleEdit.sculpt.mode === 'water' || isleEdit.sculpt.mode === 'ramp');
window.addEventListener('pointerdown', e => {
  if (!tbOn() || e.button !== 0 || e.target !== renderer.domElement) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const p = landPoint(e); if (!p) return; const P = state.isleShown.parsed;
  TB.down = true; TB.touch = new Map(); TB.alt = e.altKey;
  if (isleEdit.sculpt.mode === 'water') { waterDab(p, TB.alt); TB.last = performance.now(); }
  else { const h = groundHeight(P, p.x, p.z); TB.a = { x: p.x, z: p.z, h: h ?? 0 }; rampLine(TB.a, TB.a); }
}, true);
window.addEventListener('pointermove', e => {
  if (!tbOn() || (e.target !== renderer.domElement && !TB.down)) return;
  const p = landPoint(e); if (!p) return; terrainRing(p);
  if (!TB.down) return; e.stopImmediatePropagation();
  if (isleEdit.sculpt.mode === 'water') { const now = performance.now(); if (now - TB.last > 45) { TB.last = now; waterDab(p, TB.alt || e.altKey); } }
  else if (TB.a) { const h = groundHeight(state.isleShown.parsed, p.x, p.z); rampLine(TB.a, { x: p.x, z: p.z, h: h ?? 0 }); }
}, true);
window.addEventListener('pointerup', e => {
  if (!TB.down) return; TB.down = false;
  if (isleEdit.sculpt.mode === 'water') { if (TB.touch && TB.touch.size) commitIsleEdit(TB.touch, TB.alt ? 'filled ground back' : 'dug ground away to water'); }
  else if (TB.a) { const p = landPoint(e); rampLine(null); if (p && Math.hypot(p.x - TB.a.x, p.z - TB.a.z) > SQUARE) { const h = groundHeight(state.isleShown.parsed, p.x, p.z); rampApply(TB.a, { x: p.x, z: p.z, h: h ?? 0 }); } TB.a = null; }
  TB.touch = null;
}, true);
