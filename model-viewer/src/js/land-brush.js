/* --- The land brush: paints land into the sections made here (raising the ground to a low plateau, or with Alt sinking
   it back to water); the ground's look follows by itself (shallows, sand at the rim, grass inland, rock on the steep) and
   its light from its slopes. The wheel sets the size (the ring shows it); Esc ends it. Edges shared with the island's
   own sections keep their heights (no seams). One undo step per stroke. --- */
function landWater(sec) {   // a section made here: open water, its edges at its neighbours' heights
  const P = state.isleShown.parsed, cx = sec.cx, cz = sec.cz;
  const edge = (i, j) => { for (const [s, k] of vertexSections(P, cx * 64 + i, cz * 64 + j)) if (s !== sec) return s.y[k]; return null; };
  for (let j = 0; j <= 64; j++) for (let i = 0; i <= 64; i++) { const e = i === 0 || j === 0 || i === 64 || j === 64 ? edge(i, j) : null; sec.y[j * 65 + i] = e ?? LAND.deep; }
}
const LAND = { on: false, r: 8, deep: -300, top: 140, down: false, touch: null, ring: null, last: null };
function landBrushOn(on) {
  LAND.on = on; LAND.down = false;
  if (on) {
    if (!LAND.ring) { const pts = []; for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; pts.push(Math.cos(a), 0, Math.sin(a)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      LAND.ring = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9, depthTest: false })); LAND.ring.renderOrder = 50; LAND.ring.frustumCulled = false; scene.add(LAND.ring); }
    LAND.ring.visible = false;
    status('Land brush: paint land (Alt: back to water) · Shift+wheel: brush size · Esc: done.');
  } else { if (LAND.ring) LAND.ring.visible = false; status('Land brush off.'); }
}
function landPoint(e) {
  isleRay(e); const gh = groundHit(); if (gh) return gh.point;
  return raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
}
function landDab(p, sink) {
  const isle = state.isleShown, P = isle.parsed, R = (LAND.r = isleEdit.sculpt.radius), touched = new Set();
  const gx0 = p.x / SQUARE, gz0 = p.z / SQUARE;
  if (!sink) for (let cz = Math.floor((gz0 - R) / 64); cz <= Math.floor((gz0 + R) / 64); cz++) for (let cx = Math.floor((gx0 - R) / 64); cx <= Math.floor((gx0 + R) / 64); cx++) {   // into open water: its section made as the brush gets there
    if (cx < 0 || cx > 15 || cz < 0 || cz > 15 || sectionAt(P, cx, cz)) continue;
    let like = null, bd = 1e9; for (const s of P.sections) { const d = Math.abs(s.cx - cx) + Math.abs(s.cz - cz); if (d < bd) { bd = d; like = s; } }
    const ns = isleAddSection(isle, cx, cz, like); for (const k of ['y', 'grd', 'txd', 'lum']) snapSection(LAND.touch, ns, k); landWater(ns);
  }
  const SW = Math.max(2, (LAND.top - LAND.deep) / 110), RR = R + SW;   // the shore: this many squares out past the ring
  for (let gz = Math.floor(gz0 - RR) - 1; gz <= Math.ceil(gz0 + RR) + 1; gz++) for (let gx = Math.floor(gx0 - RR) - 1; gx <= Math.ceil(gx0 + RR) + 1; gx++) {
    const d = Math.hypot(gx - gx0, gz - gz0); if (d > RR) continue;
    const vs = vertexSections(P, gx, gz); if (!vs.length || vs.some(([s]) => !s.added)) continue;   // (the island's own: kept)
    const top = LAND.top + 30 * Math.sin(gx * 0.7) * Math.cos(gz * 0.6), u = d <= R ? 1 : 1 - (d - R) / SW, e = u * u * (3 - 2 * u);   // (eased at both ends of the slope)
    const want = sink ? top + (LAND.deep - top) * e : LAND.deep + (top - LAND.deep) * e;
    for (const [s, i] of vs) { const y0 = s.y[i], goal = sink ? Math.min(y0, want) : Math.max(y0, want); if (goal === y0) continue;
      snapSection(LAND.touch, s, 'y'); s.y[i] = Math.round(y0 + (goal - y0) * 0.65); touched.add(s); }
  }
  landRefresh(gx0, gz0, RR, touched);
}
// the look and the light round a spot, after its heights changed
function landRefresh(gx0, gz0, R, touched) {
  const P = state.isleShown.parsed;
  for (const s of touched) { snapSection(LAND.touch, s, 'grd'); snapSection(LAND.touch, s, 'lum'); }
  for (let gz = Math.floor(gz0 - R) - 2; gz <= Math.ceil(gz0 + R) + 1; gz++) for (let gx = Math.floor(gx0 - R) - 2; gx <= Math.ceil(gx0 + R) + 1; gx++) {
    const s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s || !s.added) continue;
    const x = gx - s.cx * 64, z = gz - s.cz * 64, k = z * 65 + x, mx = Math.max(s.y[k], s.y[k + 1], s.y[k + 65], s.y[k + 66]);
    snapSection(LAND.touch, s, 'grd'); snapSection(LAND.touch, s, 'lum');
    if (mx <= -12) { s.grd[(z * 64 + x) * 2] = 0; s.grd[(z * 64 + x) * 2 + 1] = 0; } else paintKindSquare(s, x, z, 'auto', LAND.touch);
    touched.add(s);
  }
  grassEdgesAround(P, Math.floor(gx0 - R) - 2, Math.floor(gz0 - R) - 2, Math.ceil(gx0 + R) + 1, Math.ceil(gz0 + R) + 1, LAND.touch, touched, true);   // (the edges and blends)
  for (const s of touched) snapSection(LAND.touch, s, 'lum');
  for (const s of touched) for (let gz = Math.floor(gz0 - R) - 2; gz <= Math.ceil(gz0 + R) + 2; gz++) for (let gx = Math.floor(gx0 - R) - 2; gx <= Math.ceil(gx0 + R) + 2; gx++) {
    const x = gx - s.cx * 64, z = gz - s.cz * 64; if (x < 0 || x > 64 || z < 0 || z > 64) continue; const i = z * 65 + x;
    s.lum[i] = (s.lum[i] & 0xf0) | slopeLight(P, s, gx, gz);
  }
  for (const s of touched) rebuildSectionMesh(s);
}
window.addEventListener('pointerdown', e => {
  if (!LAND.on || e.button !== 0 || e.target !== renderer.domElement || state.mode !== 'isle') return;
  e.preventDefault(); e.stopImmediatePropagation();
  const p = landPoint(e); if (!p) return;
  LAND.down = true; LAND.touch = new Map(); LAND.sink = e.altKey; landDab(p, LAND.sink); LAND.last = performance.now();
}, true);
window.addEventListener('pointermove', e => {
  if (!LAND.on || state.mode !== 'isle') return;
  if (e.target !== renderer.domElement && !LAND.down) { if (LAND.ring) LAND.ring.visible = false; return; }
  const p = landPoint(e); if (!p) return;
  LAND.ring.visible = true; LAND.ring.position.set(p.x, p.y + 20, p.z); LAND.r = isleEdit.sculpt.radius; LAND.ring.scale.set(LAND.r * SQUARE, 1, LAND.r * SQUARE);
  if (LAND.down) { e.stopImmediatePropagation(); const now = performance.now(); if (now - LAND.last > 40) { LAND.last = now; landDab(p, LAND.sink || e.altKey); } }
}, true);
window.addEventListener('pointerup', e => {
  if (!LAND.on || !LAND.down) return; LAND.down = false;
  if (LAND.touch && LAND.touch.size) commitIsleEdit(LAND.touch, LAND.sink ? 'sank land (land brush)' : 'painted land (land brush)'); LAND.touch = null;
}, true);
function landLift(p, dir) {
  const isle = state.isleShown, P = isle.parsed, R = (LAND.r = isleEdit.sculpt.radius), gx0 = p.x / SQUARE, gz0 = p.z / SQUARE, touched = new Set();
  if (!LAND.touch) LAND.touch = new Map();
  for (let gz = Math.floor(gz0 - R) - 1; gz <= Math.ceil(gz0 + R) + 1; gz++) for (let gx = Math.floor(gx0 - R) - 1; gx <= Math.ceil(gx0 + R) + 1; gx++) {
    const d = Math.hypot(gx - gx0, gz - gz0); if (d > R) continue;
    const vs = vertexSections(P, gx, gz); if (!vs.length || vs.some(([s]) => !s.added)) continue;
    const t = 1 - d / R, k = t * t * (3 - 2 * t);
    for (const [s, i] of vs) { snapSection(LAND.touch, s, 'y'); s.y[i] = Math.max(-2000, Math.min(12000, Math.round(s.y[i] + dir * 70 * k))); touched.add(s); }
  }
  if (!touched.size) return;
  landRefresh(gx0, gz0, R, touched);
  const fl = () => { pendingCommits.delete('land'); clearTimeout(LAND.liftT); if (LAND.touch && LAND.touch.size && !LAND.down) { commitIsleEdit(LAND.touch, dir > 0 ? 'raised ground (land brush)' : 'lowered ground (land brush)'); LAND.touch = null; } };
  clearTimeout(LAND.liftT); LAND.liftT = setTimeout(fl, 500); pendingCommits.set('land', fl);
}
// (the wheel: the terrain bar's own handler below — the wheel zooms, Shift+wheel sizes the brush)
window.addEventListener('keydown', e => {
  if (LAND.on && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); isleEdit.sculpt.mode = 'raise'; updateIsleUi(); sculptModeSync(); return; }
  if (AREA.on && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) {
    if (GCLIP.paste) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); areaClear(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); areaRemove(); }
    else if (AREA.sel.size && /^Arrow/.test(e.key)) {   // arrows: move a square as the view faces; Shift+left/right: turn 15 degrees
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { areaNudge(0, 0, (e.key === 'ArrowLeft' ? 1 : -1) * Math.PI / 12); return; }
      const { F, R } = viewAxes(), v = { ArrowLeft: [-R[0], -R[1]], ArrowRight: [R[0], R[1]], ArrowUp: [F[0], F[1]], ArrowDown: [-F[0], -F[1]] }[e.key]; if (!v) return;
      const ax = Math.abs(v[0]) >= Math.abs(v[1]) ? [Math.sign(v[0]), 0] : [0, Math.sign(v[1])];
      areaNudge(ax[0], ax[1], 0);
    }
  }
}, true);
