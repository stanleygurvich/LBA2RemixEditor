/* --- Sculpt > Land and > Area: which is on (the tool and mode), the brush ring, the area's arrow */
function sculptModeSync() {
  terrainBarSync(); if (!tbOn() && LAND.ring && !LAND.on && !(AREA && AREA.on)) LAND.ring.visible = false;
  const on = state.mode === 'isle' && isleEdit.tool === 'sculpt', m = isleEdit.sculpt.mode;
  const land = on && m === 'land'; if (land !== LAND.on) landBrushOn(land);
  if (land) LAND.r = isleEdit.sculpt.radius;
  AREA.on = on && m === 'area'; areaShow();
}
/* The area: a selection painted on the ground (its vertices), lifted as one by an up arrow (a gizmo of its own), its
   edge eased into the ground round it over the slope's width (the orange handle beside the arrow, or the slider). The
   heights it starts from are kept, so the slope can change after a lift; a step of undo per drag. Delete: the terrain
   under it goes (down to the sea floor, its squares water). Works on every section, its shared vertices kept together. */
// a square's two triangles (the game's halves): their corners as [gx, gz], by the square's diagonal (Sens)
function squareTris(P, gx, gz) {
  const s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)), sens = s ? (s.grd[((gz - s.cz * 64) * 64 + gx - s.cx * 64) * 2] >>> 16) & 1 : 0;
  const p0 = [gx, gz], p1 = [gx, gz + 1], p2 = [gx + 1, gz + 1], p3 = [gx + 1, gz];
  return sens ? [[p3, p0, p1], [p1, p2, p3]] : [[p0, p1, p2], [p2, p3, p0]];
}
const triKey = (gx, gz, h) => (gz * 8192 + gx) * 2 + h;
function triOf(k) { const h = k & 1, q = (k - h) / 2, gz = Math.floor(q / 8192); return [q - gz * 8192, gz, h]; }
const AREA = { on: false, sel: new Map(), tris: new Set(), dy: 0, base: null, stamp: -1, down: false, sub: false, dots: null, gizmo: null, pivot: null, t: 0 };
const AH = { el: false, loop: 0 };   // the selection's handles on screen (areaHandlesPlace)
function areaKey(gx, gz) { return gx * 8192 + gz; }
function areaShow() {
  if (!AREA.dots) {
    // the selection shown: a lit patch over its squares, its edge outlined (over the ground, seen through it a little)
    AREA.dots = new THREE.Group(); AREA.dots.frustumCulled = false; scene.add(AREA.dots);
    AREA.patch = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }));
    AREA.edge = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.95, depthTest: false }));
    // the points: the selected ones (solid), the ones under the brush as you point (half see-through)
    AREA.selPts = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffffff, vertexColors: true, size: 5, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true, opacity: 0.85 }));
    AREA.hovPts = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffe9a8, size: 5, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true, opacity: 0.3 }));
    for (const o of [AREA.patch, AREA.edge, AREA.selPts]) { o.frustumCulled = false; o.renderOrder = 46; AREA.dots.add(o); }
    AREA.hovPts.frustumCulled = false; AREA.hovPts.renderOrder = 47; AREA.hovPts.visible = false; scene.add(AREA.hovPts);
    AREA.pivot = new THREE.Object3D(); scene.add(AREA.pivot);
    AREA.gizmo = new TransformControls(camera, renderer.domElement); AREA.gizmo.setSize(0.8); AREA.gizmo.setSpace('world'); AREA.gizmo.showZ = false; AREA.gizmo.showX = false; scene.add(AREA.gizmo);
    for (const o of [...AREA.gizmo._gizmo.gizmo.translate.children]) if (['XY', 'YZ', 'XZ', 'XYZ'].includes(o.name)) AREA.gizmo._gizmo.gizmo.translate.remove(o);
    for (const o of [...AREA.gizmo._gizmo.picker.translate.children]) if (['XY', 'YZ', 'XZ', 'XYZ'].includes(o.name)) AREA.gizmo._gizmo.picker.translate.remove(o);
    if (typeof recolorGizmo === 'function') recolorGizmo(AREA.gizmo);
    AREA.gizmo.addEventListener('dragging-changed', e => { controls.enabled = !e.value; if (e.value) areaDragStart(); else areaDragEnd(); });
    AREA.gizmo.addEventListener('objectChange', areaDragMove);
  }
  const P = state.isleShown && state.isleShown.parsed, n = AREA.sel.size, show = AREA.on && n && P;
  AREA.dots.visible = !!show; if (!AREA.on && AREA.hovPts) { AREA.hovPts.visible = false; if (AREA.hovTri) AREA.hovTri.visible = false; }
  if (!show) { if (AREA.gizmo.object) AREA.gizmo.detach(); return; }
  let cx = 0, cz = 0, cy = -1e9; const Hy = (gx, gz) => { const vs = vertexSections(P, gx, gz); return vs.length ? Math.max(vs[0][0].y[vs[0][1]], Y_SEA) : 0; }, inS = (gx, gz) => AREA.sel.has(areaKey(gx, gz));
  for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192), gz = k - gx * 8192; cx += gx; cz += gz; cy = Math.max(cy, Hy(gx, gz)); }
  // its squares (three of their corners in) as a patch, and the edges between them and the rest as lines
  const tri = [], lin = [], V3 = (gx, gz) => [gx * SQUARE, Hy(gx, gz) + 14, gz * SQUARE], edges = new Map();
  for (const k of AREA.tris) { const [gx, gz, h] = triOf(k), t = squareTris(P, gx, gz)[h]; tri.push(...V3(...t[0]), ...V3(...t[1]), ...V3(...t[2]));
    for (let e2 = 0; e2 < 3; e2++) { const a2 = t[e2], b2 = t[(e2 + 1) % 3], ek = [areaKey(...a2), areaKey(...b2)].sort((x, y) => x - y).join(','); edges.set(ek, edges.has(ek) ? null : [a2, b2]); } }
  for (const v of edges.values()) if (v) lin.push(...V3(...v[0]), ...V3(...v[1]));   // (an edge of one selected triangle only: the outline)
  AREA.patch.geometry.dispose(); AREA.patch.geometry = new THREE.BufferGeometry(); AREA.patch.geometry.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
  AREA.edge.geometry.dispose(); AREA.edge.geometry = new THREE.BufferGeometry(); AREA.edge.geometry.setAttribute('position', new THREE.Float32BufferAttribute(lin, 3));
  const pts = [], pc = []; let ylo = 1e9, yhi = -1e9; for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192), y = Hy(gx, k - gx * 8192); ylo = Math.min(ylo, y); yhi = Math.max(yhi, y); }
  for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192), gz = k - gx * 8192, y = Hy(gx, gz), w = yhi - ylo >= 10 ? (y - ylo) / (yhi - ylo) : 0.5;
    pts.push(gx * SQUARE, y + 16, gz * SQUARE); pc.push(1.0 + (0.66 - 1.0) * w, 0.82 + (0.3 - 0.82) * w, 0.35 + (1.0 - 0.35) * w); }   // (yellow at the bottom … violet at the top)
  AREA.selPts.geometry.dispose(); AREA.selPts.geometry = new THREE.BufferGeometry(); AREA.selPts.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); AREA.selPts.geometry.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3));
  if (!AREA.gizmo.dragging) { AREA.pivot.position.set(cx / n * SQUARE, cy + 400, cz / n * SQUARE); AREA.pivot.updateMatrixWorld(); }
  if (AREA.gizmo.object) AREA.gizmo.detach();   // (no arrow: the top and bottom circles lift it)
  areaSlopeViz(P, cx / n, cz / n);
}
/* The slope shown: the ground round the selection it eases into (the slope's width), tinted fading out, its outer edge
   outlined; and the slope ring round it all (orange): drag it out or in to widen or narrow the slope. */
function areaSlopeViz(P, cgx, cgz) {
  if (!AREA.zone) {
    AREA.zone = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, vertexColors: true, transparent: true, depthTest: false, depthWrite: false }));   // the slope: dots fading out across it
    AREA.zoneEdge = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xf29a4a, transparent: true, opacity: 0.8, depthTest: false }));
    AREA.ring = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xf29a4a, transparent: true, opacity: 0.95, depthTest: false, dashSize: 200, gapSize: 140 }));   // (dashed)
    for (const o of [AREA.zone, AREA.zoneEdge, AREA.ring]) { o.frustumCulled = false; o.renderOrder = 45; AREA.dots.add(o); }
    AREA.topRing = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x5ad2c8, transparent: true, opacity: 0.95, depthTest: false }));   // the height handles: top, bottom
    AREA.botRing = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.95, depthTest: false }));
    for (const o of [AREA.topRing, AREA.botRing]) { o.frustumCulled = false; o.renderOrder = 48; AREA.dots.add(o); }
  }
  const Wd = isleEdit.sculpt.slope, sig = `${AREA.sel.size}:${[...AREA.sel.keys()].slice(0, 3).join(',')}:${Wd}:${isleHist(state.isleShown).undo.length}`;
  const Hy = (gx, gz) => { const vs = vertexSections(P, gx, gz); return vs.length ? Math.max(vs[0][0].y[vs[0][1]], Y_SEA) : null; };
  // the ring: round the selection's farthest point, out by the slope
  let r0 = 0; for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192), gz = k - gx * 8192; r0 = Math.max(r0, Math.hypot(gx - cgx, gz - cgz)); }
  let lo = 1e9, hi = -1e9; for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192), y = Hy(gx, k - gx * 8192); if (y !== null) { lo = Math.min(lo, y); hi = Math.max(hi, y); } }
  if (lo > hi) lo = hi = Hy(Math.round(cgx), Math.round(cgz)) ?? 0;
  const ry = lo + 40, rr = (r0 + Wd) * SQUARE, rp = [];   // (round its bottom)
  for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2; rp.push(cgx * SQUARE + Math.cos(a) * rr, ry, cgz * SQUARE + Math.sin(a) * rr); }
  AREA.ring.geometry.dispose(); AREA.ring.geometry = new THREE.BufferGeometry(); AREA.ring.geometry.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); AREA.ring.computeLineDistances();
  AREA.ring.material.dashSize = Math.max(80, rr * Math.PI * 2 / 56); AREA.ring.material.gapSize = AREA.ring.material.dashSize * 0.7;   // (some 30 dashes round it)
  AREA.ringAt = { cx: cgx * SQUARE, cz: cgz * SQUARE, y: ry, r: rr, r0 };
  if (!AREA.hDrag) areaHandles(cgx * SQUARE, cgz * SQUARE, hi + 40, lo + 40, r0);
  if (AREA.zoneSig === sig) return; AREA.zoneSig = sig;
  // the zone: squares whose corners lie within the slope of the selection (not in it), their corners' tint by the ease
  const pos = [], col = [], lin = [];
  if (Wd > 0 && AREA.sel.size < 80000) {
    const F = areaField(), d = (gx, gz) => { const i = gx - F.x0, j = gz - F.z0; return i < 0 || j < 0 || i >= F.W || j >= F.Hh ? 1e9 : F.D[j * F.W + i]; };
    const ease = v => v <= 0 ? 1 : v >= Wd ? 0 : (t => t * t * (3 - 2 * t))(1 - v / Wd), inZone = (gx, gz) => { const ds = [d(gx, gz), d(gx + 1, gz), d(gx, gz + 1), d(gx + 1, gz + 1)]; return Math.min(...ds) < Wd && Math.max(...ds) > 0; };
    for (let gz = F.z0; gz < F.z0 + F.Hh; gz++) for (let gx = F.x0; gx < F.x0 + F.W; gx++) {   // a dot on each point of the slope, as solid as the slope is strong there
      const dv = d(gx, gz); if (!(dv > 0 && dv < Wd)) continue; const y = Hy(gx, gz); if (y === null) continue;
      pos.push(gx * SQUARE, y + 16, gz * SQUARE); col.push(1, 0.82, 0.35, Math.max(0.04, ease(dv) * 0.5));
    }
  }
  AREA.zone.geometry.dispose(); AREA.zone.geometry = new THREE.BufferGeometry(); AREA.zone.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); AREA.zone.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  AREA.zoneEdge.geometry.dispose(); AREA.zoneEdge.geometry = new THREE.BufferGeometry(); AREA.zoneEdge.geometry.setAttribute('position', new THREE.Float32BufferAttribute(lin, 3));
}
// the two height handles: circles at the selection's top and bottom (the top one smaller)
function areaHandles(cx, cz, yT, yB, r0) {
  const rT = Math.max(1.2, r0 * 0.35) * SQUARE, rB = Math.max(1.5, r0 * 0.8) * SQUARE, ring = (o, y, r) => { const p = []; for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; p.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r); } o.geometry.dispose(); o.geometry = new THREE.BufferGeometry(); o.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); };
  if (!AREA.topRing) return; ring(AREA.topRing, yT, rT); ring(AREA.botRing, yB, rB); AREA.topRing.visible = false; AREA.botRing.visible = true;   // (the top: a handle on screen; the bottom: its ring too)
  AREA.hAt = { T: { cx, cz, y: yT, r: rT }, B: { cx, cz, y: yB, r: rB } };
  if (!AH.loop) AH.loop = requestAnimationFrame(areaHandlesPlace);
}
function areaHandlesUi() {
  const st = document.createElement('style'); st.textContent = `
    .ah-box { position: fixed; z-index: 4; overflow: hidden; pointer-events: none; }
    .ah-h { position: absolute; pointer-events: auto; width: 18px; height: 18px; margin: -11px 0 0 -11px; border-radius: 50%; border: 2px solid #ffd25a; background: rgba(14, 26, 30, 0.6); box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.55); cursor: ns-resize; touch-action: none; box-sizing: content-box; }
    .ah-h:hover, .ah-h.on { background: #ffd25a; border-color: #fff1c4; }
    .ah-t { border-color: #b57cff; } .ah-t:hover, .ah-t.on { background: #b57cff; border-color: #ead9ff; }
    .ah-m { border-color: #8aa8e6; } .ah-m:hover, .ah-m.on { background: #8aa8e6; border-color: #e2ecff; }
    .ah-m { width: 20px; height: 30px; margin: -17px 0 0 -12px; border-radius: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; color: #c9fff8; font: 9px/8px system-ui, sans-serif; user-select: none; }
    .ah-m:hover, .ah-m.on { color: #0e1a1e; }
    .ah-line { position: absolute; height: 0; border-top: 1px dashed rgba(90, 210, 200, 0.75); transform-origin: 0 0; pointer-events: none; }`;
  document.head.appendChild(st);
  const mk = (cls, h, title, html) => { const d = document.createElement('div'); d.className = 'ah-h' + (cls ? ' ' + cls : ''); d.dataset.h = h; d.title = title; if (html) d.innerHTML = html; d.style.display = 'none'; AH.box.appendChild(d); return d; };
  AH.box = document.createElement('div'); AH.box.className = 'ah-box'; document.body.appendChild(AH.box);
  AH.line = document.createElement('div'); AH.line.className = 'ah-line'; AH.line.style.display = 'none'; AH.box.appendChild(AH.line);
  AH.T = mk('ah-t', 'T', 'Drag up or down: the top of the selection (its bottom stays)');
  AH.B = mk('', 'B', 'Drag up or down: the bottom of the selection (its top stays)');
  AH.M = mk('ah-m', 'M', 'Drag up or down: the whole selection', '<span>▲</span><span>▼</span>');
  for (const d of [AH.T, AH.B, AH.M]) {
    d.addEventListener('pointerdown', e => { if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); d.setPointerCapture(e.pointerId); d.classList.add('on'); areaHandleStart(d.dataset.h, e); });
    d.addEventListener('pointermove', e => { if (AREA.hDrag && d.hasPointerCapture(e.pointerId)) areaHandleMove(e); });
    const up = e => { if (d.hasPointerCapture(e.pointerId)) d.releasePointerCapture(e.pointerId); d.classList.remove('on'); if (AREA.hDrag) areaHandleEnd(); };
    d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up);
    d.addEventListener('wheel', e => { e.preventDefault(); renderer.domElement.dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });   // (the view still zooms over them)
  }
  AH.el = true;
}
function areaHandlesPlace() {   // each frame while a selection shows: the handles where its top, middle and bottom are on screen
  AH.loop = 0;
  const on = !!(AREA.on && AREA.hAt && AREA.dots && AREA.dots.visible && AREA.sel.size && state.mode === 'isle');
  if (!AH.el) { if (!on) return; areaHandlesUi(); }
  const rect = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3();
  const at = (x, y, z) => { v.set(x, y, z).project(camera); return v.z > 1 ? null : [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height]; };   // (in the box over the view)
  Object.assign(AH.box.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px', display: on ? '' : 'none' });
  let pT = null, pB = null, pM = null;
  if (on) { const A = AREA.hAt; pT = at(A.T.cx, A.T.y, A.T.cz); pB = at(A.B.cx, A.B.y, A.B.cz); pM = at(A.T.cx, (A.T.y + A.B.y) / 2, A.T.cz);
    if (pT && pB) { const dx = pT[0] - pB[0], dy = pT[1] - pB[1], l = Math.hypot(dx, dy); if (l < 64) {   // crowded (flat, or seen from above): spread along the up direction on screen
      const m = [(pT[0] + pB[0]) / 2, (pT[1] + pB[1]) / 2], ux = l > 4 ? dx / l : 0, uy = l > 4 ? dy / l : -1; pT = [m[0] + ux * 32, m[1] + uy * 32]; pB = [m[0] - ux * 32, m[1] - uy * 32]; pM = m; } } }
  const put = (d, p) => { d.style.display = p ? '' : 'none'; if (p) { d.style.left = p[0] + 'px'; d.style.top = p[1] + 'px'; } };
  put(AH.T, pT); put(AH.B, pB); put(AH.M, pM);
  if (pT && pB) { const dx = pB[0] - pT[0], dy = pB[1] - pT[1]; AH.line.style.display = ''; AH.line.style.left = pT[0] + 'px'; AH.line.style.top = pT[1] + 'px'; AH.line.style.width = Math.hypot(dx, dy) + 'px'; AH.line.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`; }
  else AH.line.style.display = 'none';
  if (on) AH.loop = requestAnimationFrame(areaHandlesPlace);
}
function areaHandleStart(h, e) {
  if (!AREA.base || AREA.stamp !== isleHist(state.isleShown).undo.length) areaRebase();
  const A = AREA.hAt, y = h === 'T' ? A.T.y : h === 'B' ? A.B.y : (A.T.y + A.B.y) / 2, d = camera.position.distanceTo(new THREE.Vector3(A.T.cx, y, A.T.cz)), rect = renderer.domElement.getBoundingClientRect();
  AREA.hDrag = { h, y0: e.clientY, upp: d * 2 * Math.tan(camera.fov * Math.PI / 360) / rect.height, dyT0: AREA.dyT || 0, dyB0: AREA.dyB || 0, yT: A.T.y, yB: A.B.y, both: h === 'M' || e.shiftKey, touch: new Map(), last: 0 };
  controls.enabled = false;
}
function areaHandleMove(e) {
  const D = AREA.hDrag, dv = (D.y0 - e.clientY) * D.upp, both = D.both || e.shiftKey;
  AREA.dyT = D.dyT0 + (D.h === 'T' || both ? dv : 0); AREA.dyB = D.dyB0 + (D.h === 'B' || both ? dv : 0);
  const A = AREA.hAt; areaHandles(A.T.cx, A.T.cz, D.yT + (AREA.dyT - D.dyT0), D.yB + (AREA.dyB - D.dyB0), AREA.ringAt ? AREA.ringAt.r0 : 2);
  const now = performance.now(); if (now - D.last < 40) return; D.last = now;
  for (const s of areaApply(D.touch)) rebuildSectionMesh(s);
  status(both ? `Area: ${AREA.dyT >= 0 ? '+' : ''}${Math.round(AREA.dyT)} high` : `Area: top ${AREA.dyT >= 0 ? '+' : ''}${Math.round(AREA.dyT)} · bottom ${AREA.dyB >= 0 ? '+' : ''}${Math.round(AREA.dyB)}`);
}
function areaHandleEnd() {
  const D = AREA.hDrag; for (const s of areaApply(D.touch)) rebuildSectionMesh(s);
  if (D.touch.size) commitIsleEdit(D.touch, D.both ? `${AREA.dyT >= 0 ? 'raised' : 'lowered'} an area` : D.h === 'T' ? 'moved an area\'s top' : 'moved an area\'s bottom');
  AREA.stamp = isleHist(state.isleShown).undo.length; AREA.hDrag = null; controls.enabled = true; areaShow();
}
function ringScreenDist(R, e) {   // how far the pointer is from a flat circle on screen
  const rect = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3(); let best = 1e9;
  for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; v.set(R.cx + Math.cos(a) * R.r, R.y, R.cz + Math.sin(a) * R.r).project(camera); if (v.z > 1) continue; best = Math.min(best, Math.hypot((v.x + 1) / 2 * rect.width + rect.left - e.clientX, (1 - v.y) / 2 * rect.height + rect.top - e.clientY)); }
  return best;
}
function areaHandleHit(e) {   // (the rings aren't picked any more: the handles on screen)
  return null;
  if (!AREA.hAt || !AREA.dots || !AREA.dots.visible || !AREA.sel.size) return null;
  const t = ringScreenDist(AREA.hAt.T, e), b = ringScreenDist(AREA.hAt.B, e);
  if (Math.min(t, b) >= 9) return null;
  if (AREA.ringAt && ringScreenDist(AREA.ringAt, e) < Math.min(t, b) - 1) return null;   // (the slope ring nearer)
  return t <= b ? 'T' : 'B';
}
// the ring under the pointer? (screen distance to it)
function areaRingHit(e) {
  const R = AREA.ringAt; if (!R || !AREA.dots || !AREA.dots.visible) return false;
  const rect = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3(); let best = 1e9;
  for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; v.set(R.cx + Math.cos(a) * R.r, R.y, R.cz + Math.sin(a) * R.r).project(camera); if (v.z > 1) continue; best = Math.min(best, Math.hypot((v.x + 1) / 2 * rect.width + rect.left - e.clientX, (1 - v.y) / 2 * rect.height + rect.top - e.clientY)); }
  return best < 10;
}
function areaRingPoint(e) { isleRay(e); return raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -AREA.ringAt.y), new THREE.Vector3()); }
function areaClear() { AREA.sel.clear(); AREA.tris.clear(); AREA.base = null; AREA.dy = 0; areaShow(); status('Selection cleared.'); }
// the selection is triangles; its points (the vertices the ops move) follow from them
function areaPointsFromTris() { const P = state.isleShown.parsed; AREA.sel = new Map(); for (const k of AREA.tris) { const [gx, gz, h] = triOf(k); for (const [vx, vz] of squareTris(P, gx, gz)[h]) AREA.sel.set(areaKey(vx, vz), 1); } }
function areaTrisFromPoints() { const P = state.isleShown.parsed; AREA.tris = new Set(); const seen = new Set();
  for (const k of AREA.sel.keys()) { const gx0 = Math.floor(k / 8192), gz0 = k - gx0 * 8192; for (const [gx, gz] of [[gx0, gz0], [gx0 - 1, gz0], [gx0, gz0 - 1], [gx0 - 1, gz0 - 1]]) { const q = gz * 8192 + gx; if (seen.has(q)) continue; seen.add(q);
    squareTris(P, gx, gz).forEach((t, h) => { if (t.every(([vx, vz]) => AREA.sel.has(areaKey(vx, vz)))) AREA.tris.add(triKey(gx, gz, h)); }); } }
  areaPointsFromTris(); }
// the triangles whose middles fall in a circle (squares, in square units)
function trisInCircle(gx0, gz0, R) {
  const P = state.isleShown.parsed, out = [];
  for (let gz = Math.floor(gz0 - R - 1); gz <= Math.ceil(gz0 + R); gz++) for (let gx = Math.floor(gx0 - R - 1); gx <= Math.ceil(gx0 + R); gx++) {
    if (!sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64))) continue;
    squareTris(P, gx, gz).forEach((t, h) => { const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cz = (t[0][1] + t[1][1] + t[2][1]) / 3; if (Math.hypot(cx - gx0, cz - gz0) <= Math.max(R, 0.5)) out.push(triKey(gx, gz, h)); });
  }
  return out;
}
function areaPaint(p, sub) { if (AREA.knob) AREA.knob = { smooth: 0, noise: 0 };
  for (const k of trisInCircle(p.x / SQUARE, p.z / SQUARE, isleEdit.sculpt.radius)) { if (sub) AREA.tris.delete(k); else AREA.tris.add(k); }
  areaPointsFromTris(); AREA.base = null; areaShow();
}
// the vertices round the selection and their nearness to it (0 inside, in squares outside, up to the widest slope)
function areaField() {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192), gz = k - gx * 8192; x0 = Math.min(x0, gx); x1 = Math.max(x1, gx); z0 = Math.min(z0, gz); z1 = Math.max(z1, gz); }
  const M = 25; x0 -= M; z0 -= M; x1 += M; z1 += M; const W = x1 - x0 + 1, Hh = z1 - z0 + 1, D = new Float32Array(W * Hh).fill(1e9);
  for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192), gz = k - gx * 8192; D[(gz - z0) * W + gx - x0] = 0; }
  const s2 = Math.SQRT2;
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const k = j * W + i; let d = D[k]; if (i) d = Math.min(d, D[k - 1] + 1); if (j) { d = Math.min(d, D[k - W] + 1); if (i) d = Math.min(d, D[k - W - 1] + s2); if (i < W - 1) d = Math.min(d, D[k - W + 1] + s2); } D[k] = d; }
  for (let j = Hh - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; let d = D[k]; if (i < W - 1) d = Math.min(d, D[k + 1] + 1); if (j < Hh - 1) { d = Math.min(d, D[k + W] + 1); if (i < W - 1) d = Math.min(d, D[k + W + 1] + s2); if (i) d = Math.min(d, D[k + W - 1] + s2); } D[k] = d; }
  return { x0, z0, W, Hh, D };
}
// the shape kept when an area is taken up: the heights round it (as they were), its ground level (the average round its
// edge), its middle; then lift (dy), move (tx, tz in squares) and turn (ang) are all measured from that
function areaRebase() {
  const P = state.isleShown.parsed, F = areaField(), base = new Map();
  for (let j = 0; j < F.Hh; j++) for (let i = 0; i < F.W; i++) { const gx = F.x0 + i, gz = F.z0 + j, vs = vertexSections(P, gx, gz); if (vs.length) base.set(areaKey(gx, gz), vs[0][0].y[vs[0][1]]); }
  let ls = 0, ln = 0, cx = 0, cz = 0;
  for (let j = 0; j < F.Hh; j++) for (let i = 0; i < F.W; i++) { const d = F.D[j * F.W + i]; if (d > 0 && d <= 1.5) { const y = base.get(areaKey(F.x0 + i, F.z0 + j)); if (y !== undefined) { ls += y; ln++; } } }
  for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192); cx += gx; cz += k - gx * 8192; }
  AREA.base = { F, base, L: ln ? ls / ln : 0, c: [cx / AREA.sel.size, cz / AREA.sel.size], sel0: new Map(AREA.sel) };
  { // each point's weight: where its height lies in the selection (1 at its top, 0 at its bottom); round it, its nearest point's
    let lo = 1e9, hi = -1e9; for (const k of AREA.sel.keys()) { const y = base.get(k); if (y !== undefined) { lo = Math.min(lo, y); hi = Math.max(hi, y); } }
    const N = F.W * F.Hh, Wt = new Float32Array(N), D = new Float32Array(N).fill(1e9), flat = !(hi - lo >= 10), s2 = Math.SQRT2;
    for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192), gz = k - gx * 8192, i = (gz - F.z0) * F.W + gx - F.x0, y = base.get(k); D[i] = 0; Wt[i] = flat || y === undefined ? 1 : (y - lo) / (hi - lo); }
    const take = (k, n, c) => { if (D[n] + c < D[k]) { D[k] = D[n] + c; Wt[k] = Wt[n]; } };
    for (let j = 0; j < F.Hh; j++) for (let i = 0; i < F.W; i++) { const k = j * F.W + i; if (i) take(k, k - 1, 1); if (j) { take(k, k - F.W, 1); if (i) take(k, k - F.W - 1, s2); if (i < F.W - 1) take(k, k - F.W + 1, s2); } }
    for (let j = F.Hh - 1; j >= 0; j--) for (let i = F.W - 1; i >= 0; i--) { const k = j * F.W + i; if (i < F.W - 1) take(k, k + 1, 1); if (j < F.Hh - 1) { take(k, k + F.W, 1); if (i < F.W - 1) take(k, k + F.W + 1, s2); if (i) take(k, k + F.W - 1, s2); } }
    Object.assign(AREA.base, { Wt, lo, hi, flat });
  }
  AREA.dyT = 0; AREA.dyB = 0;
  AREA.dy = 0; AREA.tx = 0; AREA.tz = 0; AREA.ang = 0; AREA.knob = { smooth: 0, noise: 0 }; AREA.stamp = isleHist(state.isleShown).undo.length;
  if (typeof knobsSync === 'function') knobsSync();
}
// the heights now: the shape taken up where it was (down to its ground level there) and put down moved and turned,
// lifted by dy; its edge eased over the slope
function areaApply(touch) {
  const P = state.isleShown.parsed, B = AREA.base, { F, base, L, c } = B, Wd = isleEdit.sculpt.slope, touched = new Set();
  const ease = d => d <= 0 ? 1 : Wd <= 0 || d >= Wd ? 0 : (t => t * t * (3 - 2 * t))(1 - d / Wd);
  const getBase = k => { let y = base.get(k); if (y === undefined) { const gx = Math.floor(k / 8192), vs = vertexSections(P, gx, k - gx * 8192); y = vs.length ? vs[0][0].y[vs[0][1]] : null; if (y !== null) base.set(k, y); } return y; };
  const dAt = (i, j) => i < 0 || j < 0 || i >= F.W || j >= F.Hh ? 1e9 : F.D[j * F.W + i];
  const rel = (i, j) => { const d = dAt(i, j); if (d >= Wd && d > 0) return 0; const y = base.get(areaKey(F.x0 + i, F.z0 + j)); return y === undefined ? 0 : (y - L) * ease(d); };
  const relAt = (x, z) => { const i = x - F.x0, j = z - F.z0, i0 = Math.floor(i), j0 = Math.floor(j), fi = i - i0, fj = j - j0;
    return rel(i0, j0) * (1 - fi) * (1 - fj) + rel(i0 + 1, j0) * fi * (1 - fj) + rel(i0, j0 + 1) * (1 - fi) * fj + rel(i0 + 1, j0 + 1) * fi * fj; };
  const cs = Math.cos(AREA.ang), sn = Math.sin(AREA.ang), moved = AREA.tx || AREA.tz || AREA.ang;
  const back = (gx, gz) => { const x = gx - c[0] - AREA.tx, z = gz - c[1] - AREA.tz; return [c[0] + x * cs + z * sn, c[1] - x * sn + z * cs]; };   // a vertex's spot in the shape as taken up
  // where to look: the shape as it was and where it is now
  let x0 = F.x0, x1 = F.x0 + F.W - 1, z0 = F.z0, z1 = F.z0 + F.Hh - 1;
  if (moved) for (const [px, pz] of [[F.x0, F.z0], [F.x0 + F.W - 1, F.z0], [F.x0, F.z0 + F.Hh - 1], [F.x0 + F.W - 1, F.z0 + F.Hh - 1]]) {
    const x = px - c[0], z = pz - c[1], nx = c[0] + AREA.tx + x * cs - z * sn, nz = c[1] + AREA.tz + x * sn + z * cs;
    x0 = Math.min(x0, Math.floor(nx)); x1 = Math.max(x1, Math.ceil(nx)); z0 = Math.min(z0, Math.floor(nz)); z1 = Math.max(z1, Math.ceil(nz)); }
  for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
    const k = areaKey(gx, gz), y0 = getBase(k); if (y0 === null) continue;
    const relOld = moved ? rel(gx - F.x0, gz - F.z0) : 0;
    const [bx, bz] = moved ? back(gx, gz) : [gx, gz], dn = dAt(Math.round(bx - F.x0), Math.round(bz - F.z0)), fNew = ease(dn);
    const relNew = moved ? relAt(bx, bz) : 0;
    if (!moved && dn > Wd && dn > 0) continue;
    const kd = knobDelta(B, Math.round(bx), Math.round(bz));
    let hw = 0; if (AREA.dyT || AREA.dyB) { const wi = Math.round(bx - F.x0), wj = Math.round(bz - F.z0), w = B.Wt && wi >= 0 && wj >= 0 && wi < F.W && wj < F.Hh ? B.Wt[wj * F.W + wi] : 0; hw = B.flat ? (AREA.dyT || 0) + (AREA.dyB || 0) : (AREA.dyT || 0) * w + (AREA.dyB || 0) * (1 - w); }   // (the top and bottom handles, by its height in the selection)
    const y = Math.max(-2000, Math.min(30000, Math.round(y0 - relOld + relNew + (AREA.dy + kd + hw) * fNew)));
    for (const [s2, i2] of vertexSections(P, gx, gz)) { if (s2.y[i2] === y) continue; snapSection(touch, s2, 'y'); s2.y[i2] = y; touched.add(s2); }
  }
  if (moved) {   // the selection goes with it
    AREA.sel = new Map(); for (const k of B.sel0.keys()) { const gx = Math.floor(k / 8192), gz = k - gx * 8192, x = gx - c[0], z = gz - c[1]; AREA.sel.set(areaKey(Math.round(c[0] + AREA.tx + x * cs - z * sn), Math.round(c[1] + AREA.tz + x * sn + z * cs)), 1); }
    areaTrisFromPoints();
  }
  B.look = [x0 - 1, z0 - 1, x1 + 1, z1 + 1];
  areaLooks(touched, touch); return touched;
}
/* A selection's ops (one click each, one undo step): every height in it changed toward a target, eased into the ground
   round it over the slope; paint: every square in it. */
function areaOp(label, target) {
  if (!AREA.sel.size) return;
  areaRebase(); AREA.base.look = null; const P = state.isleShown.parsed, { F, base } = AREA.base, Wd = isleEdit.sculpt.slope, touch = new Map(), touched = new Set();
  for (const [k, y0] of base) {
    const gx = Math.floor(k / 8192), gz = k - gx * 8192, d = F.D[(gz - F.z0) * F.W + gx - F.x0], f = d <= 0 ? 1 : Wd <= 0 || d >= Wd ? 0 : (t => t * t * (3 - 2 * t))(1 - d / Wd);
    if (f <= 0) continue; const tg = target(gx, gz, y0, d); if (tg === null) continue;
    const y = Math.max(-2000, Math.min(30000, Math.round(y0 + (tg - y0) * f)));
    for (const [s, i] of vertexSections(P, gx, gz)) { if (s.y[i] === y) continue; snapSection(touch, s, 'y'); s.y[i] = y; touched.add(s); }
  }
  areaLooks(touched, touch);
  // squares wholly under the sea: water
  const lk = [F.x0, F.z0, F.x0 + F.W - 1, F.z0 + F.Hh - 1];
  for (let gz = lk[1]; gz < lk[3]; gz++) for (let gx = lk[0]; gx < lk[2]; gx++) { const s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s) continue; const x = gx - s.cx * 64, z = gz - s.cz * 64, q = z * 65 + x, wi = (z * 64 + x) * 2;
    if (Math.max(s.y[q], s.y[q + 1], s.y[q + 65], s.y[q + 66]) <= -12 && (s.grd[wi] || s.grd[wi + 1])) { snapSection(touch, s, 'grd'); s.grd[wi] = 0; s.grd[wi + 1] = 0; touched.add(s); } }
  for (const s of touched) rebuildSectionMesh(s);
  if (touch.size) commitIsleEdit(touch, label); AREA.stamp = isleHist(state.isleShown).undo.length; AREA.base = null; areaShow();
  return touched.size;
}
function areaDo(m) {
  const S = isleEdit.sculpt, P = state.isleShown.parsed;
  if (['auto', 'grass', 'dirt', 'sand', 'rock'].includes(m)) {   // paint: the squares in it (three of their corners in)
    const touch = new Map(), touched = new Set();
    for (const k of AREA.tris) { const [gx, gz, h] = triOf(k), s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s) continue;
      const x = gx - s.cx * 64, z = gz - s.cz * 64, q = z * 65 + x; if (Math.max(s.y[q], s.y[q + 1], s.y[q + 65], s.y[q + 66]) <= -12) continue;   // (water stays water)
      const both = AREA.tris.has(triKey(gx, gz, 1 - h)); if (both && h === 1) continue;   // (a whole square: painted once, both halves)
      if (paintKindSquare(s, x, z, m, touch, both ? undefined : h)) touched.add(s); }
    { let b = null; for (const k of AREA.tris) { const [gx, gz] = triOf(k); b = b ? [Math.min(b[0], gx), Math.min(b[1], gz), Math.max(b[2], gx), Math.max(b[3], gz)] : [gx, gz, gx, gz]; } if (b) grassEdgesAround(P, b[0], b[1], b[2], b[3], touch, touched); }
    for (const s of touched) rebuildSectionMesh(s); if (touch.size) commitIsleEdit(touch, `painted the selection ${m}`); AREA.stamp = isleHist(state.isleShown).undo.length;
    status(touched.size ? `Painted the selection: ${m}.` : 'Nothing to paint there (water stays water).'); return;
  }
  if (m === 'water') { areaRemoveKeep(); return; }
  const step = S.strength * 4;
  if (m === 'raise' || m === 'lower') { areaOp(m === 'raise' ? 'raised the selection' : 'lowered the selection', (gx, gz, y) => y + (m === 'raise' ? step : -step)); status(`${m === 'raise' ? 'Raised' : 'Lowered'} the selection ${step} (Strength sets the step).`); return; }
  if (m === 'flatten') {
    let sum = 0, n = 0; for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192), vs = vertexSections(P, gx, k - gx * 8192); if (vs.length) { sum += vs[0][0].y[vs[0][1]]; n++; } }
    const h = S.levelH !== undefined && S.levelH !== null ? S.levelH : Math.round(sum / Math.max(1, n));
    areaOp(`levelled the selection to ${h}`, () => h); status(`Levelled the selection to ${h}${S.levelH != null ? ' (the picked height)' : ' (its average)'}.`); return;
  }
  if (m === 'smooth') {
    areaRebase(); const { base } = AREA.base, cur = new Map(base);
    for (let it = 0; it < 6; it++) { const nx = new Map(); for (const [k, y] of cur) { const gx = Math.floor(k / 8192), gz = k - gx * 8192; let s = y * 2, n = 2; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = cur.get(areaKey(gx + dx, gz + dz)); if (v !== undefined) { s += v; n++; } } nx.set(k, s / n); } for (const [k, v] of nx) cur.set(k, v); }
    areaOp('smoothed the selection', (gx, gz, y) => { const v = cur.get(areaKey(gx, gz)); return v === undefined ? null : v; }); status('Smoothed the selection.'); return;
  }
  if (m === 'land') { areaOp('made the selection land', (gx, gz, y) => y > 60 ? y : 140 + 40 * Math.sin(gx * 0.5) * Math.cos(gz * 0.45)); status('The selection is land now (Raise lifts it more).'); return; }
}
// Water on a selection: the terrain goes, the selection stays (to fill it again, Land)
function areaRemoveKeep() { const keep = new Map(AREA.sel), kt = new Set(AREA.tris); areaRemove(); AREA.sel = keep; AREA.tris = kt; areaShow(); }
// selecting a whole landmass (or stretch of water) from a point: every vertex joined to it, land to land, water to water
function areaWand(p) {
  const P = state.isleShown.parsed, gx0 = Math.round(p.x / SQUARE), gz0 = Math.round(p.z / SQUARE), H = (gx, gz) => { const vs = vertexSections(P, gx, gz); return vs.length ? vs[0][0].y[vs[0][1]] : null; };
  const h0 = H(gx0, gz0); if (h0 === null) return; const land = h0 > -12, out = new Map(), q = [[gx0, gz0]]; out.set(areaKey(gx0, gz0), 1);
  while (q.length && out.size < 60000) { const [gx, gz] = q.pop(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = gx + dx, nz = gz + dz, k = areaKey(nx, nz); if (out.has(k)) continue; const h = H(nx, nz); if (h === null || (h > -12) !== land) continue; out.set(k, 1); q.push([nx, nz]); } }
  AREA.sel = out; areaTrisFromPoints(); AREA.base = null; areaShow(); terrainBarSync(); status(`Selected ${land ? 'the landmass' : 'the water'}: ${out.size} points${out.size >= 60000 ? ' (as far as 60,000)' : ''}.`);
}
function areaGrow(n) {
  const out = new Map(AREA.sel);
  if (n > 0) for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192), gz = k - gx * 8192; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) out.set(areaKey(gx + dx, gz + dz), 1); }
  else for (const k of AREA.sel.keys()) { const gx = Math.floor(k / 8192), gz = k - gx * 8192; if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => !AREA.sel.has(areaKey(gx + dx, gz + dz)))) out.delete(k); }
  AREA.sel = out; areaTrisFromPoints(); AREA.base = null; areaShow(); terrainBarSync();
}
/* The knobs: Smooth (+: the selection's heights toward their smoothed selves, -: their slopes made steeper) and Noise
   (lumps and hollows, a few octaves, as big as the strength allows). Measured from the heights as taken up. */
function knobNoise(gx, gz) {
  const hash = (x, z) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, s = t => t * t * (3 - 2 * t), a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1); return a + (b - a) * s(fx) + (c - a) * s(fz) + (a - b - c + d) * s(fx) * s(fz); };
  return (vn(gx / 9, gz / 9) - 0.5) * 1.2 + (vn(gx / 4 + 31, gz / 4 + 17) - 0.5) * 0.6 + (vn(gx / 2 + 7, gz / 2 + 53) - 0.5) * 0.3;
}
function knobDelta(B, gx, gz) {
  const K = AREA.knob; if (!K || (!K.smooth && !K.noise)) return 0;
  const k = areaKey(gx, gz), y0 = B.base.get(k); if (y0 === undefined) return 0;
  if (!B.sm) {   // its smoothed heights (once)
    let cur = new Map(B.base); for (let it = 0; it < 8; it++) { const nx = new Map(); for (const [q, y] of cur) { const x = Math.floor(q / 8192), z = q - x * 8192; let s = y * 2, n = 2; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = cur.get(areaKey(x + dx, z + dz)); if (v !== undefined) { s += v; n++; } } nx.set(q, s / n); } cur = nx; }
    B.sm = cur;
  }
  const sm = B.sm.get(k) ?? y0, s = K.smooth / 100;
  let d = s >= 0 ? (sm - y0) * s : (y0 - sm) * -s * 1.6;
  if (K.noise) d += knobNoise(gx, gz) * K.noise / 100 * (200 + isleEdit.sculpt.strength * 6);
  return d;
}
function knobsSync() {
  const K = AREA.knob || { smooth: 0, noise: 0 }, on = AREA.on && AREA.sel.size > 0;
  document.querySelectorAll('#tbKnobs .knob').forEach(el => { const k = el.dataset.knob, v = K[k] || 0, a = k === 'smooth' ? v / 100 * 135 : -135 + v / 100 * 270;
    el.querySelector('i').style.transform = `rotate(${a}deg)`; el.querySelector('b').textContent = (k === 'smooth' && v > 0 ? '+' : '') + Math.round(v); el.classList.toggle('dim', !on); });
  const box = opt('tbKnobs'); if (box) box.hidden = !AREA.on;
}
function knobSet(k, v) {
  if (!AREA.on || !AREA.sel.size) { status('Select some ground first: the knobs act on the selection.', true); return; }
  if (!AREA.base || AREA.stamp !== isleHist(state.isleShown).undo.length) areaRebase();
  AREA.knob[k] = Math.max(k === 'smooth' ? -100 : 0, Math.min(100, Math.round(v))); knobsSync();
  const touch = new Map(); for (const s of areaApply(touch)) rebuildSectionMesh(s);
  clearTimeout(AREA.t); AREA.pend = AREA.pend || new Map(); for (const [s, v2] of touch) if (!AREA.pend.has(s)) AREA.pend.set(s, v2);
  const fl = () => { pendingCommits.delete('area'); clearTimeout(AREA.t); if (AREA.pend && AREA.pend.size) commitIsleEdit(AREA.pend, `selection ${k} ${AREA.knob[k]}`); AREA.pend = null; AREA.stamp = isleHist(state.isleShown).undo.length; areaShow(); };
  AREA.t = setTimeout(fl, 450); pendingCommits.set('area', fl);
}
{ let drag = null;
  opt('tbKnobs').addEventListener('pointerdown', e => { const el = e.target.closest('.knob'); if (!el) return; e.preventDefault(); el.setPointerCapture(e.pointerId); const k = el.dataset.knob; drag = { k, y: e.clientY, v0: (AREA.knob || {})[k] || 0, el }; });
  opt('tbKnobs').addEventListener('pointermove', e => { if (!drag) return; const v = drag.v0 + (drag.y - e.clientY) * (e.shiftKey ? 0.25 : 1); if (Math.round(v) !== Math.round((AREA.knob || {})[drag.k] || 0)) knobSet(drag.k, v); });
  opt('tbKnobs').addEventListener('pointerup', () => { drag = null; });
  opt('tbKnobs').addEventListener('dblclick', e => { const el = e.target.closest('.knob'); if (el) knobSet(el.dataset.knob, 0); });
  opt('tbKnobs').addEventListener('wheel', e => { const el = e.target.closest('.knob'); if (!el) return; e.preventDefault(); e.stopPropagation(); knobSet(el.dataset.knob, ((AREA.knob || {})[el.dataset.knob] || 0) + ((e.deltaY || e.deltaX) < 0 ? 5 : -5)); }, { passive: false });
}
// a key: the area moved a square (as the view faces) or turned 15 degrees, one undo step each
function areaNudge(dx, dz, dang) {
  if (!AREA.on || !AREA.sel.size) return;
  if (!AREA.base || AREA.stamp !== isleHist(state.isleShown).undo.length) areaRebase();
  AREA.tx += dx; AREA.tz += dz; AREA.ang += dang;
  const touch = new Map(); for (const s2 of areaApply(touch)) rebuildSectionMesh(s2);
  if (touch.size) commitIsleEdit(touch, dang ? 'turned an area' : 'moved an area');
  AREA.stamp = isleHist(state.isleShown).undo.length; areaShow();
  status(`Area: moved ${AREA.tx}, ${AREA.tz} squares · turned ${Math.round(AREA.ang * 180 / Math.PI)}° · ${AREA.dy >= 0 ? '+' : ''}${Math.round(AREA.dy)} high`);
}
// after the heights: the made-here sections' look follows (water, shallows, sand, grass, rock), every section relit
function areaLooks(touched, touch) {
  if (!touched.size || !AREA.base) return;
  const P = state.isleShown.parsed, F = AREA.base.F, lk = AREA.base.look || [F.x0, F.z0, F.x0 + F.W - 1, F.z0 + F.Hh - 1];
  for (const s of touched) { snapSection(touch, s, 'lum'); if (s.added) snapSection(touch, s, 'grd'); }
  for (let gz = lk[1]; gz <= lk[3]; gz++) for (let gx = lk[0]; gx <= lk[2]; gx++) {
    for (const [s, k] of vertexSections(P, gx, gz)) if (touched.has(s)) s.lum[k] = (s.lum[k] & 0xf0) | slopeLight(P, s, gx, gz);
    const s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s || !s.added || !touched.has(s)) continue;
    const x = gx - s.cx * 64, z = gz - s.cz * 64; if (x > 63 || z > 63) continue; const q = z * 65 + x, mx = Math.max(s.y[q], s.y[q + 1], s.y[q + 65], s.y[q + 66]);
    if (mx <= -12) { s.grd[(z * 64 + x) * 2] = 0; s.grd[(z * 64 + x) * 2 + 1] = 0; } else paintKindSquare(s, x, z, 'auto', touch);
  }
  grassEdgesAround(P, lk[0], lk[1], lk[2], lk[3], touch, touched, true);   // (the edges and blends, as the game's)
}
