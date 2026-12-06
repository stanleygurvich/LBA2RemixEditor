/* --- A move gizmo on islands (X red, Y green, Z blue, as in Blender), drawn 60% see-through: it moves the light being
   edited (its offset) or the object picked with the Objects tool. Free or on a grid (the top bar; Ctrl while dragging
   does the other); Shift while dragging: ten times finer. --- */
const isleGizmo = new TransformControls(camera, renderer.domElement); isleGizmo.setSize(0.65); scene.add(isleGizmo);
const gizmoPivot = new THREE.Object3D(); scene.add(gizmoPivot);
// Move shows the turning rings too, round the arrows (a second gizmo on the same pivot, a little bigger so its rings lie
// outside the arrows; the arrows win where they meet). Its drags go through the same handlers as the arrows'.
const turnGizmo = new TransformControls(camera, renderer.domElement); turnGizmo.setSize(1.05); turnGizmo.setMode('rotate'); turnGizmo.setSpace('world'); scene.add(turnGizmo);
function gzAxis() { return isleGizmo.axis !== null && isleGizmo.axis !== undefined ? isleGizmo.axis : turnGizmo.object && turnGizmo.enabled ? turnGizmo.axis : null; }
function gzDragging() { return isleGizmo.dragging || turnGizmo.dragging; }
const gzDown = { axis: null, t: 0 };
renderer.domElement.addEventListener('pointerdown', e => { const a = gzAxis(); if (a !== null) { gzDown.axis = a; gzDown.t = performance.now(); gzDown.x = e.clientX; gzDown.y = e.clientY; } });
// the arrow under the pointer, or the one just pressed on there (a double-click's second press finds none: three.js let
// it go at the first release, and no move came between)
function gzAxisRecent(e) { const a = gzAxis(); if (a !== null) return a; if (performance.now() - gzDown.t > 700) return null; return !e || Math.hypot(e.clientX - gzDown.x, e.clientY - gzDown.y) < 8 ? gzDown.axis : null; }
renderer.domElement.addEventListener('pointermove', () => { const on = isleGizmo.axis === null || isleGizmo.axis === undefined; if (!on && !turnGizmo.dragging) turnGizmo.axis = null; if (!turnGizmo.dragging) turnGizmo.enabled = on; });
turnGizmo.addEventListener('dragging-changed', e => isleGizmo.dispatchEvent({ type: 'dragging-changed', value: e.value, fromTurn: true }));
turnGizmo.addEventListener('objectChange', () => isleGizmo.dispatchEvent({ type: 'objectChange' }));
/* While turning: a pie on the ring's plane from where it was (a line at the starting angle) round to where it is now,
   and the angle in the status line. */
const turnPie = (() => {
  const g = new THREE.Group(); g.visible = false; g.renderOrder = 45;
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
  const lm = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false });
  const lm2 = new THREE.LineBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
  const fan = new THREE.Mesh(new THREE.BufferGeometry(), mat), l0 = new THREE.Line(new THREE.BufferGeometry(), lm), l1 = new THREE.Line(new THREE.BufferGeometry(), lm2);
  for (const o of [fan, l0, l1]) { o.renderOrder = 45; o.frustumCulled = false; g.add(o); }
  scene.add(g); return { g, fan, l0, l1 };
})();
function turnPieFrame() {
  const C = turnGizmo.dragging ? turnGizmo : isleGizmo.dragging && isleGizmo.mode === 'rotate' ? isleGizmo : null;
  if (!C || !C.rotationAxis) { turnPie.g.visible = false; return; }
  const ax = C.rotationAxis.clone().normalize(), ang = C.rotationAngle || 0, c = C.worldPositionStart ? C.worldPositionStart.clone() : gizmoPivot.position.clone();
  let u = (C.pointStart ? C.pointStart.clone() : new THREE.Vector3(1, 0, 0)); u.addScaledVector(ax, -u.dot(ax));
  if (u.lengthSq() < 1e-6) { u.set(1, 0, 0).addScaledVector(ax, -ax.x); if (u.lengthSq() < 1e-6) u.set(0, 0, 1); }
  u.normalize(); const v = new THREE.Vector3().crossVectors(ax, u);
  // as big as the ring looks (TransformControls' own scale)
  const f = c.distanceTo(camera.position) * Math.min(1.9 * Math.tan(Math.PI * camera.fov / 360) / camera.zoom, 7), R = 0.5 * f * C.size / 4;
  const seg = Math.max(2, Math.ceil(Math.abs(ang) / (Math.PI / 48))), pos = [c.x, c.y, c.z], at = t => { const a = ang * t; return c.clone().addScaledVector(u, Math.cos(a) * R).addScaledVector(v, Math.sin(a) * R); };
  for (let i = 0; i <= seg; i++) { const p = at(i / seg); pos.push(p.x, p.y, p.z); }
  const idx = []; for (let i = 1; i <= seg; i++) idx.push(0, i, i + 1);
  const gf = turnPie.fan.geometry; gf.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gf.setIndex(idx); gf.computeBoundingSphere();
  const e0 = at(0), e1 = at(1);
  turnPie.l0.geometry.setFromPoints([c, c.clone().lerp(e0, 1.12)]); turnPie.l1.geometry.setFromPoints([c, e1]);
  turnPie.g.visible = true;
  const deg = Math.round(ang * 180 / Math.PI * 10) / 10; status(`Turning: ${deg > 0 ? '+' : ''}${deg}° from where it was (the white line). Grid snaps it; Esc or Ctrl+Z puts it back.`);
}
isleGizmo.addEventListener('objectChange', turnPieFrame);
isleGizmo.addEventListener('dragging-changed', e => { if (!e.value) turnPie.g.visible = false; });
function fadeGizmo(tc, k) {   // the handle under the pointer still lights up fully
  const seen = new Set();
  tc.traverse(o => { const m = o.material; if (!m || seen.has(m)) return; seen.add(m); if (m.opacity > 0) { m._opacity = m.opacity * k; m.opacity = m._opacity; m.transparent = true; } });
}
/* Slim gizmos: the arrows keep one small head each (no backward heads, no plane squares), a small middle handle, and
   narrower grab zones; the turn gizmo keeps only its axis rings (no screen ring, no ball), small, just outside the middle. */
function slimGizmo(tc) {
  const G = tc._gizmo; if (!G) return;
  const geoAt = (m, f) => { const g = m.geometry.clone(); g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); f(g, c); g.translate(c.x, c.y, c.z); m.geometry = g; };
  const drop = (grp, names) => { for (const o of [...grp.children]) if (names.includes(o.name)) grp.remove(o); };
  const T = G.gizmo.translate, TP = G.picker.translate;
  drop(T, ['XY', 'YZ', 'XZ']); drop(TP, ['XY', 'YZ', 'XZ']);
  const axisOf = n => n === 'X' ? 0 : n === 'Y' ? 1 : 2;
  for (const grp of [T, TP]) for (const o of [...grp.children]) {
    if (!['X', 'Y', 'Z', 'XYZ'].includes(o.name) || !o.geometry) continue;
    o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    if (o.name === 'XYZ') { o.geometry = o.geometry.clone(); o.geometry.scale(grp === T ? 0.55 : 0.6, grp === T ? 0.55 : 0.6, grp === T ? 0.55 : 0.6); continue; }
    const a = axisOf(o.name), along = c.getComponent(a);
    if (along < -0.05) { grp.remove(o); continue; }   // the backward head (and its grab zone)
    if (grp === T && sz.getComponent(a) < 0.2) geoAt(o, g => g.scale(0.62, 0.62, 0.62));   // the head: smaller
    if (grp === TP) { const s = [0.45, 0.45, 0.45]; s[a] = 1; geoAt(o, g => g.scale(...s)); }   // the grab zone: narrower
  }
  drop(G.gizmo.rotate, ['E', 'XYZE']); drop(G.picker.rotate, ['E', 'XYZE']);
}
// the gizmos' colours: X orange, Y teal, Z violet (a plane handle in the colour of the axis it faces along)
const GIZMO_COL = { X: 0xf29a4a, Y: 0x2bb8a8, Z: 0x9b7bea, YZ: 0xf29a4a, XZ: 0x2bb8a8, XY: 0x9b7bea };
function recolorGizmo(tc) {
  const G = tc && tc._gizmo; if (!G) return;
  const seen = new Set();
  for (const grp of [G.gizmo.translate, G.gizmo.rotate, G.gizmo.scale]) for (const o of grp.children) {
    const c = GIZMO_COL[o.name]; if (c === undefined || !o.material || seen.has(o)) continue; seen.add(o);
    o.material = o.material.clone(); o.material.color.setHex(c); if (o.material._color) o.material._color.setHex(c);
  }
}
recolorGizmo(isleGizmo); recolorGizmo(turnGizmo); recolorGizmo(gizmo);
// no ring facing the camera and no free-turning ball: only the axis rings (turning on them is all the game's objects can do)
for (const tc of [isleGizmo, turnGizmo]) { const G = tc._gizmo; if (!G) continue;
  for (const grp of [G.gizmo && G.gizmo.rotate, G.picker && G.picker.rotate, G.helper && G.helper.rotate]) if (grp) for (const o of [...grp.children]) if (o.name === 'E' || o.name === 'XYZE') grp.remove(o); }
fadeGizmo(isleGizmo, 0.4); fadeGizmo(turnGizmo, 0.4); fadeGizmo(gizmo, 0.4);
const gz = { kind: null, start: null, base: null, touch: null, d: null, shift: false, ctrl: false, before: null };
const moveCfg = { grid: false, size: 64, mode: 'move', magnet: true, get turn() { return this.mode === 'turn'; } };   // mode: move, turn or scale
try { const j = JSON.parse(localStorage.getItem('lba2.move') || 'null'); if (j) { moveCfg.grid = !!j.grid; moveCfg.mode = ['move', 'turn', 'scale'].includes(j.mode) ? j.mode : j.turn ? 'turn' : 'move'; if (j.size > 0) moveCfg.size = +j.size; } } catch { }
function saveMove() { try { localStorage.setItem('lba2.move', JSON.stringify({ grid: moveCfg.grid, size: moveCfg.size, mode: moveCfg.mode, magnet: moveCfg.magnet })); } catch { } updateMoveSeg(); }
try { const j = JSON.parse(localStorage.getItem('lba2.move') || 'null'); if (j && j.magnet === false) moveCfg.magnet = false; } catch { }
function setGizmoMode(m) { moveCfg.mode = m; saveMove(); }
function updateMoveSeg() {
  document.querySelectorAll('#moveSeg button[data-snap]').forEach(b => b.classList.toggle('on', (b.dataset.snap === '1') === moveCfg.grid));
  document.querySelectorAll('#moveSeg button[data-gm]').forEach(b => b.classList.toggle('on', b.dataset.gm === moveCfg.mode));
  opt('moveGrid').value = String(moveCfg.size); opt('moveGrid').disabled = !moveCfg.grid;
  const mg = opt('moveMagnet'); if (mg) mg.classList.toggle('on', !!moveCfg.magnet);
}
document.querySelectorAll('#moveSeg button[data-gm]').forEach(b => b.addEventListener('click', () => setGizmoMode(b.dataset.gm)));
// the view's own directions, along the island's axes: F away from the camera, R to its right (for the arrow keys)
function viewAxes() {
  const f = new THREE.Vector3(); camera.getWorldDirection(f);
  const F = Math.abs(f.x) > Math.abs(f.z) ? [Math.sign(f.x), 0] : [0, Math.sign(f.z) || -1];
  return { F, R: [-F[1], F[0]] };
}
// a turn of the given size that looks anticlockwise from above, in the game's beta (4096 a full turn)
let betaSign = 0;
function turnBeta(n) {
  if (!betaSign) { const v = new THREE.Vector3(1, 0, 0).applyMatrix4(betaMatrix(1024)); betaSign = v.z < 0 ? 1 : -1; }   // anticlockwise from above takes +x toward -z
  return n * betaSign;
}
document.querySelectorAll('#moveSeg button[data-snap]').forEach(b => b.addEventListener('click', () => { moveCfg.grid = b.dataset.snap === '1'; saveMove(); }));
opt('moveGrid').addEventListener('change', e => { moveCfg.size = +e.target.value; saveMove(); });
updateMoveSeg();
// where a light shines from before your offset, in island space
function lightBase(sel) {
  const isle = state.isleShown; if (!sel || !isle) return null;
  if (sel.kind === 'free') { const f = (lampCfg.free.get(isle.name) || [])[sel.i]; return f ? new THREE.Vector3(...f.p) : null; }
  if (sel.kind === 'beacon') { const b = selRecord(false), th = thingOf(sel); return b && th ? th.g.localToWorld(new THREE.Vector3(...b.at)) : null; }
  if (sel.kind === 'emit') {
    const r = lampCfg.inst.get(selRK(sel)), em = r && r.emits && r.emits[sel.i], th = thingOf(sel);
    return em && th ? th.g.localToWorld(new THREE.Vector3(em.at[0] + em.n[0] * EMIT_OUT, em.at[1] + em.n[1] * EMIT_OUT, em.at[2] + em.n[2] * EMIT_OUT)) : null;
  }
  const th = thingOf(sel), L = th && thingLight(isle, th);
  return L ? th.g.localToWorld(new THREE.Vector3(...L.spot)) : null;
}
function isleGizmoFrame() {
  for (const h of [isleLayers.pick, isleEdit.helper]) if (h && h.object && h.parent) h.update();   // the boxes follow what they box
  if (play && play.on) { if (isleGizmo.object) isleGizmo.detach(); if (turnGizmo.object) turnGizmo.detach(); return; }
  if (objEdit && objEdit.mesh) for (const c of objEdit.mesh.children) if (c.userData.editHighlight) c.visible = !objEdit.preview;
  if (gzDragging()) return;
  if (objEdit && objEdit.on && objEdit.mesh) { const g = editInstance(); if (g && (!objEdit.mesh.position.equals(g.position) || !objEdit.mesh.quaternion.equals(g.quaternion))) { objEdit.mesh.position.copy(g.position); objEdit.mesh.quaternion.copy(g.quaternion); } }   // the object moved meanwhile
  let kind = null, at = null;
  if (objEdit && objEdit.on && (state.mode !== 'isle' || !editInstance())) exitObjEdit();
  if (state.mode === 'isle' && state.isleShown) {
    if (objEdit && objEdit.on && lightFocused()) { const b = lightBase(lightEdit.sel), r = selRecord(false); if (b) { kind = 'light'; at = b.add(selOfsWorld(lightEdit.sel, r && r.ofs)); } }   // a light of the model you edit
    else if (kitLight.sel && kitLightAt()) { kind = 'kitlight'; at = kitLightAt(); }   // a kit part's light (its glow), picked
    else if (objEdit && objEdit.on) { const pv = objEdit.preview ? null : partPivot(); if (pv) { kind = 'part'; at = pv; } }   // previewing: no arrows at all
    else if (mselMulti() && mselCenter()) { kind = 'multi'; at = new THREE.Vector3(...mselCenter()); }   // several picked, or a group
    else if (isleEdit.tool === 'objects' && kitEdit && kitTarget()) {   // a placed kit, or a part of the open one
      const t = kitTarget(), v = new THREE.Vector3(t.o.x, t.o.y, t.o.z); kind = t.kind === 'kit' ? 'kit' : 'kitpart'; at = t.kind === 'kit' ? v : kitToWorld(t.pl, v);
    } else if (lightFocused()) {
      const b = lightBase(lightEdit.sel), r = selRecord(false);
      if (b) { kind = 'light'; at = b.add(selOfsWorld(lightEdit.sel, r && r.ofs)); }
    } else if (isleEdit.tool === 'objects' && isleEdit.sel && isleEdit.groupOf && isleEdit.groupOf.get(isleEdit.sel)) {
      kind = 'object'; at = new THREE.Vector3(...decorWorld(state.isleShown.parsed, isleEdit.sel));
    } else if (typeof emitters === 'object' && emitters && emitters.sel && emitterById(emitters.sel)) {   // an emitter's field, picked by its gem
      const E = emitterById(emitters.sel); kind = 'emitter'; at = new THREE.Vector3(E.x, E.y + 165, E.z);
    }
  }
  gz.kind = kind;
  if (!kind) { if (isleGizmo.object) isleGizmo.detach(); if (turnGizmo.object) turnGizmo.detach(); return; }
  const turns = kind === 'multi' || kind === 'object' || kind === 'part' || kind === 'kit' || kind === 'kitpart', scales = kind === 'object' || kind === 'part' || kind === 'kitpart' || kind === 'kit';   // (a placed kit too: all its parts)
  const gm = moveCfg.mode === 'scale' && scales ? 'scale' : moveCfg.mode === 'turn' && turns ? 'rotate' : 'translate';
  if (isleGizmo.mode !== gm) isleGizmo.setMode(gm);
  isleGizmo.showX = isleGizmo.showZ = gm !== 'rotate' || kind === 'kitpart';
  const space = gm === 'scale' ? 'local' : 'world'; if (isleGizmo.space !== space) isleGizmo.setSpace(space);
  gizmoPivot.quaternion.identity(); gizmoPivot.scale.set(1, 1, 1);
  if (gm === 'scale') { const inst = scaleInstance(kind); if (inst) inst.getWorldQuaternion(gizmoPivot.quaternion); }
  gizmoPivot.position.copy(at); gizmoPivot.updateMatrixWorld();
  if (isleGizmo.object !== gizmoPivot) isleGizmo.attach(gizmoPivot);
  const both = gm === 'translate' && moveCfg.mode === 'move' && turns;   // Move: the rings too, for what can turn
  if (both) { turnGizmo.showX = turnGizmo.showZ = false; if (turnGizmo.object !== gizmoPivot) turnGizmo.attach(gizmoPivot); }   // (Move: only the bottom ring; Turn has them all)
  else if (turnGizmo.object) turnGizmo.detach();
}
renderer.domElement.addEventListener('pointermove', e => { gz.shift = e.shiftKey; gz.ctrl = e.ctrlKey || e.metaKey; gz.alt = e.altKey; }, true);
isleGizmo.addEventListener('dragging-changed', e => {
  controls.enabled = !e.value;
  if (gz.kind === 'multi') { if (e.value) mselDragStart(); else mselDragEnd(); return; }
  if (gz.kind === 'emitter') { const E = emitterById(emitters.sel); if (!E) return; if (e.value) { gz.start = gizmoPivot.position.clone(); gz.em0 = [E.x, E.y, E.z]; } else { gz.em0 = null; emittersSave(); status('Moved the field.'); } return; }
  if (gz.kind === 'kitlight') {   // a kit part's light: live while dragging, one undo step at the end
    const k = kitLightEm(); if (!k) return;
    if (e.value) { gz.start = gizmoPivot.position.clone(); gz.kl0 = (k.em.ofs || [0, 0, 0]).slice(); }
    else if (gz.kl0) { const fin = (k.em.ofs || [0, 0, 0]).slice(); if (gz.kl0.some(v => v)) k.em.ofs = gz.kl0; else delete k.em.ofs; kitLightSet('moved a kit light', fin); gz.kl0 = null; }
    return;
  }
  if (e.value) { gz.start = gizmoPivot.position.clone(); gz.touch = new Map(); gz.d = isleEdit.sel; gz.beta0 = gz.d ? gz.d.beta : 0; gz.turning = isleGizmo.mode === 'rotate' || !!e.fromTurn; gz.base = gz.kind === 'light' ? lightBase(lightEdit.sel) : null; gz.before = gz.kind === 'light' ? lookState() : null; gz.scaling = isleGizmo.mode === 'scale'; if (gz.scaling) { scaleDragStart(); return; } if (gz.kind === 'part') partDragStart(); if (gz.kind === 'kit' || gz.kind === 'kitpart') kitDragStart(); magnetStart(); return; }
  magnetEnd();
  if (gz.scaling) { gz.scaling = false; scaleDragEnd(); gz.touch = null; gz.before = null; return; }
  if (gz.kind === 'part') partDragEnd();
  if (gz.kind === 'kit' || gz.kind === 'kitpart') kitDragEnd();
  if (gz.kind === 'object' && gz.touch && gz.touch.size) { rebuildIsleBoxes(state.isleShown); updateSelHelper(); commitIsleEdit(gz.touch, `${gz.turning ? 'turned' : 'moved'} object (model ${gz.d.body})`); }
  if (gz.kind === 'light') { saveLights(); pushLookUndo('moved a light', gz.before); }
  gz.touch = null; gz.before = null;
});
isleGizmo.addEventListener('objectChange', () => {
  const p = gizmoPivot.position, grid = moveCfg.grid !== gz.ctrl, s = moveCfg.size;
  if (gz.kind === 'multi') { mselDragMove(p, grid, s); return; }
  if (gz.kind === 'emitter') { const E = emitterById(emitters.sel); if (!E || !gz.start || !gz.em0) return; const dw = p.clone().sub(gz.start); if (gz.shift) dw.multiplyScalar(0.1);
    else if (grid) dw.set(Math.round(dw.x / s) * s, Math.round(dw.y / s) * s, Math.round(dw.z / s) * s);
    E.x = Math.round(gz.em0[0] + dw.x); E.y = Math.round(gz.em0[1] + dw.y); E.z = Math.round(gz.em0[2] + dw.z); return; }
  if (gz.kind === 'kitlight') { const k = kitLightEm(); if (!k || !gz.start || !gz.kl0) return; const dw = p.clone().sub(gz.start); if (gz.shift) dw.multiplyScalar(0.1);
    else if (grid) dw.set(Math.round(dw.x / s) * s, Math.round(dw.y / s) * s, Math.round(dw.z / s) * s);
    const o = kitLightOfs(k, gz.kl0, dw); if (o.some(v => v)) k.em.ofs = o; else delete k.em.ofs; return; }
  if (gz.scaling) { scaleDragMove(grid); return; }
  if (!grid && !gz.turning) { if (gz.shift && gz.start && gz.mag) { p.lerpVectors(gz.start, p.clone(), 0.1); gz.fined = true; } magnetAdjust(); }   // the magnet (the grid is its own snapping)
  if (gz.kind === 'part') { if (!gz.turning && gz.shift && gz.start && !gz.fined) p.lerpVectors(gz.start, p.clone(), 0.1); gz.fined = false; partDragMove(grid, s); return; }
  if (gz.kind === 'kit' || gz.kind === 'kitpart') { kitDragMove(grid, s); return; }
  if (gz.turning && gz.kind === 'object' && gz.d) {   // the ring: how far it turned, in the game's beta (on the grid: eighths)
    const q = gizmoPivot.quaternion, yaw = 2 * Math.atan2(q.y, q.w);
    let db = turnBeta(Math.round(yaw / (2 * Math.PI) * 4096)); if (grid) db = Math.round(db / 512) * 512;
    const isle = state.isleShown, sec = secOfDecor(isle.parsed, gz.d); if (!sec) return;
    snapSection(gz.touch, sec, 'decors');
    gz.d.beta = (((gz.beta0 + db) % 4096) + 4096) % 4096; rebox(isle, gz.d); placeDecorGroup(isleEdit.groupOf.get(gz.d), sec, gz.d);
    updateSelHelper(); updateIsleUi(); return;
  }
  if (gz.shift && gz.start && !gz.fined) p.lerpVectors(gz.start, p.clone(), 0.1);   // Shift: ten times finer
  gz.fined = false;
  if (gz.kind === 'light' && gz.base) {
    const rec = selRecord(true); if (!rec) return;
    const lo = selOfsLocal(lightEdit.sel, new THREE.Vector3(p.x - gz.base.x, p.y - gz.base.y, p.z - gz.base.z));   // in the object's own axes
    rec.ofs = [lo.x, lo.y, lo.z].map(v => grid ? Math.round(v / s) * s : Math.round(v));
    p.copy(gz.base).add(selOfsWorld(lightEdit.sel, rec.ofs));
    updateLightSel();
  } else if (gz.kind === 'object' && gz.d) {
    if (grid) p.set(Math.round(p.x / s) * s, Math.round(p.y / s) * s, Math.round(p.z / s) * s);
    placeDecor(state.isleShown, gz.d, p.x, p.y, p.z, gz.touch); updateSelHelper(); updateIsleUi();
  }
});

