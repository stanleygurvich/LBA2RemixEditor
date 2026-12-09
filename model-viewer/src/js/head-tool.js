/* --- The Head tool: headMesh's sliders, live on the model, its eyes from a preset (or a character's), an iris colour,
   lined, lashes. Kept per model in this browser (lba2.heads); Apply also keeps its eyes as the Eyes tool's (so they look
   about and blink in the game). --- */
const HEAD_KEYS = [['muzzle', 'muzzle', 0, 1, 0.05, 'How far the face below the eyes comes forward'], ['nose', 'nose', 0, 1, 0.05, 'The nose on the middle line'],
  ['chin', 'chin', 0, 1, 0.05, 'How far the chin comes forward'], ['jaw', 'jaw', 0, 1, 0.05, 'Width toward the chin'], ['cheeks', 'cheeks', 0, 1, 0.05, 'Width at the cheeks'],
  ['crown', 'crown', 0, 1, 0.05, 'The top: rounder and wider'], ['back', 'back', 0, 1, 0.05, 'How far the back of the head goes'],
  ['eyeX', 'eye spacing', 0.07, 0.26, 0.005, 'How far apart the eyes are'], ['eyeY', 'eye height', 0.42, 0.7, 0.005, 'How high the eyes sit'],
  ['mouthY', 'mouth height', 0.1, 0.38, 0.005, 'How high the mouth sits'], ['mouthW', 'mouth width', 0.03, 0.17, 0.005, 'How wide the mouth is'], ['mouthH', 'lip height', 0.012, 0.06, 0.002, 'How tall the lips are'],
  ['lipFull', 'lips', 0, 1, 0.05, 'How full the lips are'], ['smile', 'smile', -1, 1, 0.05, 'The mouth\'s corners up (or down)'],
  ['segs', 'sides', 6, 14, 2, 'Points round the head: fewer, more faceted (the game\'s people have about 8 to 10)'], ['rings', 'rings', 5, 11, 1, 'Rings of points up the head']];
const HEAD_DEF = { muzzle: 0.3, nose: 0.4, chin: 0.3, jaw: 0.45, cheeks: 0.4, crown: 0.4, back: 0.5, eyeX: 0.15, eyeY: 0.55, mouthY: 0.3, mouthW: 0.1, mouthH: 0.034, lipFull: 0.5, smile: 0.15, segs: 10, rings: 8, h: {},
  eyes: 'rig:BODY.HQR#1', iris: '#3b8fb3', eyeSize: 1.4, lined: true, lashes: false };
const headSaved = () => { try { return JSON.parse(localStorage.getItem('lba2.heads') || '{}') || {}; } catch { return {}; } };
const headEd = { key: null, p: null, view: null, queued: false };
// a model as the game file has it (not as changed here)
function entryOriginal(e) { if (!e.raw) return hqrEntryData(e); return e.method === 0 ? e.raw.slice(0, e.size) : lzDecode(e.raw, e.size, e.method); }
function headEyeChoices() {
  const out = []; for (const [k, r] of Object.entries(eyeRigs())) if (r && r.layers) out.push([`rig:${k}`, `${k.replace('.HQR#', ' #')}’s eyes`]);
  for (const nm of Object.keys(eyeSaved())) out.push([`saved:${nm}`, nm]); for (const nm of Object.keys(EYE_STYLES)) out.push([`style:${nm}`, nm]); return out;
}
function headEyeLayers(p) {
  const [kind, ...rest] = (p.eyes || '').split(':'), nm = rest.join(':');
  const src = kind === 'rig' ? eyeRigs()[nm] : kind === 'saved' ? eyeSaved()[nm] : EYE_STYLES[nm] || EYE_STYLES['Cute oval, a light'];
  const L = eyeClone((src || EYE_STYLES['Cute oval, a light']).layers), size = (src && src.size) || 1;
  const hex = p.iris || '#3b8fb3', rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const ir = L.findIndex((Ly, li) => eyeRole(Ly, li) === 'iris' && Ly.col !== 'white' && Ly.col !== 'black'); if (ir >= 0) L[ir].col = rgb;
  const L0 = L[0]; L0.role = 'eye';
  if (p.lined) L.unshift({ rx: L0.rx + 0.1, ry: L0.ry + 0.1, dx: L0.dx || 0, dy: (L0.dy || 0) + 0.07, col: 'black', lit: false, role: 'eye', mir: L0.mir });
  if (p.lashes) L.push({ rx: 0.22, ry: 0.1, dx: L0.rx + 0.02, dy: L0.ry * 0.65, col: 'black', lit: false, mir: true, inside: false, role: 'light', seg: 10 });
  return { layers: L, size: size * (p.eyeSize || 1.4) };
}
function headBuild(it, p) {
  const orig = entryOriginal(it.entry), hm = headMesh(p), r = headSwap(orig, hm.bytes, { fit: 'uniform' }), faces = hm.eyeFaces.map(i => r.faceMap.get(i));
  const E = headEyeLayers(p), e = buildEyes(r.bytes, { faces, layers: E.layers, size: E.size }, state.palette), b = parseBody(e.bytes);
  return { base: r.bytes, bytes: e.bytes, faces, layers: E.layers, size: E.size, points: b.header.nb_points, polys: b.polys.length, anchors: hm.anchors, fitPoint: r.fitPoint, su: r.su };
}
function headOpen() {
  const it = editedItem(); if (!it || !it.isBody) return; const key = modelKey(it);
  const sv = headSaved()[key]; headEd.key = key; headEd.p = { ...HEAD_DEF, ...(sv && 'eyeX' in sv ? sv : {}) }; headEd.p.h = { ...(headEd.p.h || {}) }; headUi(); headPreview();
}
function headUi() {
  const p = headEd.p, box = opt('mpHeadSliders'); if (!p || !box) return;
  if (!box.childElementCount) box.innerHTML = HEAD_KEYS.map(([k, label, a, b, st, tip]) => `<span class="hint" title="${tip}">${label}</span><span class="row" style="flex-wrap:nowrap"><input type="range" data-hk="${k}" min="${a}" max="${b}" step="${st}" style="flex:1" title="${tip}"><span class="hint" data-hv="${k}" style="width:30px"></span></span>`).join('');
  for (const [k] of HEAD_KEYS) { box.querySelector(`[data-hk="${k}"]`).value = p[k]; box.querySelector(`[data-hv="${k}"]`).textContent = +(+p[k]).toFixed(2); }
  const sel = opt('mpHeadEyes'), ch = headEyeChoices(); sel.innerHTML = ch.map(([v, l]) => `<option value="${v}">${l}</option>`).join(''); sel.value = ch.some(c => c[0] === p.eyes) ? p.eyes : (ch[0] || [''])[0]; p.eyes = sel.value;
  opt('mpHeadIris').value = p.iris; opt('mpHeadEyeSize').value = p.eyeSize; opt('mpHeadEyeSizeV').textContent = (+p.eyeSize).toFixed(2); opt('mpHeadLined').checked = !!p.lined; opt('mpHeadLashes').checked = !!p.lashes;
}
function headPreview() {
  if (!modelEdit.on || modelEdit.tool !== 'head' || state.mode !== 'body') return;
  const it = editedItem(); if (!it || !headEd.p) return;
  let v; try { v = headBuild(it, headEd.p); } catch (e) { opt('mpHeadInfo').textContent = 'Head: ' + e.message; opt('mpHeadApply').disabled = true; return; }
  headEd.view = v; const over = v.points > MAX_BODY_POINTS || v.polys > MAX_BODY_POLYS;
  opt('mpHeadInfo').innerHTML = `${v.points} points · ${v.polys} faces${over ? ' <b style="color:#f77">— past what the game draws (550): less smoothness, or plainer eyes</b>' : ''}`; opt('mpHeadApply').disabled = over;
  state.body = parseBody(v.bytes); showBody(state.body, true); showInfo(); headDots();
}
// the face points in the view: dots on the preview, dragged in the plane facing you
var headDot = { group: null, list: [], drag: null };
function headDotsClear() { if (headDot.group) { headDot.group.parent && headDot.group.parent.remove(headDot.group); headDot.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); } headDot.group = null; headDot.list = []; }
function headDots() {
  headDotsClear(); const v = headEd.view; if (!v || !v.anchors || !layers.mesh || modelEdit.tool !== 'head') return;
  const g = new THREE.Group(); g.renderOrder = 999; const r = Math.max(4, v.su * 300 * 0.022), geo = new THREE.SphereGeometry(r, 10, 8), M = layers.mesh.matrixWorld;
  for (const [key, a] of Object.entries(v.anchors)) {
    const kind = key.startsWith('eye') ? 0x46b4ff : key === 'mouth' || key.startsWith('lips') ? 0xff6aa8 : 0xffd24a;
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: kind, depthTest: false, transparent: true, opacity: 0.9 })); m.renderOrder = 999;
    m.position.fromArray(v.fitPoint(a.map(x => x * 300))).applyMatrix4(M); g.add(m); headDot.list.push({ key, m });
  }
  scene.add(g); headDot.group = g;
}
function headDotAt(e) {
  const r = renderer.domElement.getBoundingClientRect(); let best = null, bd = 18;
  for (const d of headDot.list) { const q = d.m.position.clone().project(camera), x = (q.x * 0.5 + 0.5) * r.width + r.left, y = (-q.y * 0.5 + 0.5) * r.height + r.top, dd = Math.hypot(x - e.clientX, y - e.clientY); if (q.z < 1 && dd < bd) { bd = dd; best = d; } }
  return best;
}
function headRayPlane(e, P0) {
  const r = renderer.domElement.getBoundingClientRect(); pickNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); modelPick.setFromCamera(pickNdc, camera);
  const n = camera.getWorldDirection(new THREE.Vector3()), den = modelPick.ray.direction.dot(n); if (Math.abs(den) < 1e-6) return null;
  return modelPick.ray.origin.clone().addScaledVector(modelPick.ray.direction, P0.clone().sub(modelPick.ray.origin).dot(n) / den);
}
renderer.domElement.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !modelEdit.on || modelEdit.tool !== 'head' || state.mode !== 'body' || !headEd.p) return;
  const d = headDotAt(e); if (!d) return;
  const P0 = d.m.position.clone(), p = headEd.p, base = d.key.split(':')[0], side = d.key.endsWith(':L') ? -1 : 1;
  headDot.drag = { key: d.key, base, side, P0, w0: headRayPlane(e, P0), p0: JSON.parse(JSON.stringify(p)), inv: new THREE.Matrix4().copy(layers.mesh.matrixWorld).invert(), k: 1 / (headEd.view.su * 300) };
  controls.enabled = false; renderer.domElement.style.cursor = 'grabbing'; e.stopImmediatePropagation(); e.preventDefault();
}, true);
window.addEventListener('pointermove', e => {
  const D = headDot.drag;
  if (!D) { if (modelEdit.on && modelEdit.tool === 'head' && state.mode === 'body' && headDot.list.length) renderer.domElement.style.cursor = headDotAt(e) ? 'grab' : ''; return; }
  const w = headRayPlane(e, D.P0); if (!w || !D.w0) return;
  const a = w.clone().applyMatrix4(D.inv), b = D.w0.clone().applyMatrix4(D.inv), d = a.sub(b).multiplyScalar(D.k), p = headEd.p, q0 = D.p0, cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  if (D.base === 'eye') { p.eyeX = cl(q0.eyeX + d.x * D.side, 0.07, 0.26); p.eyeY = cl(q0.eyeY + d.y, 0.42, 0.7); }
  else if (D.base === 'mouth') { p.mouthY = cl(q0.mouthY + d.y, 0.1, 0.38); }
  else if (D.base === 'lips') { p.mouthW = cl(q0.mouthW + d.x * D.side, 0.03, 0.17); p.smile = cl(q0.smile + d.y / (q0.mouthH * 0.45), -1, 1); }
  else { const o = (q0.h && q0.h[D.base]) || [0, 0, 0]; p.h[D.base] = [cl(o[0] + d.x * D.side, -0.2, 0.2), cl(o[1] + d.y, -0.2, 0.2), cl(o[2] + d.z, -0.2, 0.2)]; }
  headKeep(); headUi(); headQueue();
});
window.addEventListener('pointerup', () => { if (!headDot.drag) return; headDot.drag = null; controls.enabled = true; renderer.domElement.style.cursor = ''; });
function headQueue() { if (headEd.queued) return; headEd.queued = true; requestAnimationFrame(() => { headEd.queued = false; headPreview(); }); }
function headKeep() { const H = headSaved(); H[headEd.key] = headEd.p; try { localStorage.setItem('lba2.heads', JSON.stringify(H)); } catch { } }
opt('mpHeadSliders').addEventListener('input', e => { const k = e.target.dataset.hk; if (!k || !headEd.p) return; headEd.p[k] = +e.target.value; opt('mpHeadSliders').querySelector(`[data-hv="${k}"]`).textContent = +(+e.target.value).toFixed(2); headKeep(); headQueue(); });
opt('mpHeadEyes').addEventListener('change', e => { headEd.p.eyes = e.target.value; headKeep(); headQueue(); });
opt('mpHeadIris').addEventListener('input', e => { headEd.p.iris = e.target.value; headKeep(); headQueue(); });
opt('mpHeadEyeSize').addEventListener('input', e => { headEd.p.eyeSize = +e.target.value; opt('mpHeadEyeSizeV').textContent = (+e.target.value).toFixed(2); headKeep(); headQueue(); });
opt('mpHeadLined').addEventListener('change', e => { headEd.p.lined = e.target.checked; headKeep(); headQueue(); });
opt('mpHeadLashes').addEventListener('change', e => { headEd.p.lashes = e.target.checked; headKeep(); headQueue(); });
opt('mpHeadReset').addEventListener('click', () => { headEd.p = { ...HEAD_DEF, h: {} }; headKeep(); headUi(); headQueue(); });
opt('mpHeadApply').addEventListener('click', () => {
  const it = editedItem(); if (!it || !headEd.p) return; let v; try { v = headBuild(it, headEd.p); } catch (e) { status('Head: ' + e.message, true); return; }
  const R = eyeRigs(); R[modelKey(it)] = { base: u8b64(v.base), faces: v.faces, layers: eyeClone(v.layers), size: v.size, style: '', from: '', out: eyeHash(v.bytes) }; saveEyeRigs(R); eyeDataCache.clear();
  headKeep(); commitModel('a new head', v.bytes); headPreview();
});
opt('mpHeadOwn').addEventListener('click', () => {
  const it = editedItem(); if (!it) return; const R = eyeRigs(); if (R[modelKey(it)]) { delete R[modelKey(it)]; saveEyeRigs(R); }
  commitModel('its own head back', entryOriginal(it.entry).slice()); headPreview();
});
function headSwapFrom(n) {
  const it = editedItem(), arch = it && it.archive; if (!it || !it.isBody) { status('Show a character model first.', true); return; }
  const e = arch.entries[n]; if (!e) { status(`${arch.name} has no model ${n}.`, true); return; }
  const rig = eyeRigs()[`${arch.name}#${n}`], cur = hqrEntryData(e), src = rig && rig.out === eyeHash(cur) ? b64u8(rig.base) : cur;
  let r; try { r = headSwap(hqrEntryData(it.entry), src); } catch (err) { status('Head: ' + err.message, true); return; }
  // its eyes come too: the same layers on the same faces (change them in the Eyes tool)
  const faces = rig && src !== cur ? rig.faces.filter(i => r.faceMap.has(i)).map(i => r.faceMap.get(i)) : [];
  if (faces.length) {
    try {
      const e = buildEyes(r.bytes, { faces, layers: rig.layers, size: rig.size }, state.palette), R = eyeRigs();
      R[modelKey(it)] = { base: u8b64(r.bytes), faces, layers: eyeClone(rig.layers), size: rig.size, style: rig.style || '', from: rig.from || '', out: eyeHash(e.bytes) }; saveEyeRigs(R);
      commitModel(`head from model ${n}, with its eyes (${r.faces} faces for its ${r.dropped})`, e.bytes); if (opt('mpEyes') && !opt('mpEyes').hidden) eyeOpen(); return;
    } catch (err) { console.warn('eyes', err); }
  }
  const R = eyeRigs(); if (R[modelKey(it)]) { delete R[modelKey(it)]; saveEyeRigs(R); }   // (its own eyes went with its old head)
  commitModel(`head from model ${n} (${r.faces} faces for its ${r.dropped})`, r.bytes);
}
// a change to one of the archive's models (BODY.HQR n) made from outside the model editor, kept as its own edits are
// (undo, the project): fn(bytes) → new bytes
function bodyFix(n, fn, label, archRe = /^BODY/i) {
  const it = state.list.find(x => x.isBody && x.archive && archRe.test(x.archive.name) && x.entry && x.entry.index === n); if (!it) return null;
  const key = modelKey(it), before = hqrEntryData(it.entry), after = fn(before); if (!after || after === before) return 0;
  if (!modelEdit.orig.has(key)) modelEdit.orig.set(key, before.slice());
  it.entry.data = after; modelEdit.undo.push({ label, it, before, after }); modelEdit.redo.length = 0; modelEdit.unsaved = true; markDirty(true);
  refreshCharacters();   // (seen at once, no reload)
  return after.length;
}
function commitModel(label, after) {
  const it = editedItem(); if (!it) return;
  const key = modelKey(it), before = hqrEntryData(it.entry);
  if (!modelEdit.orig.has(key)) modelEdit.orig.set(key, before.slice());
  it.entry.data = after; modelEdit.undo.push({ label, it, before, after }); modelEdit.redo.length = 0; modelEdit.unsaved = true; markDirty(true);
  refreshModel(); status(`${it.label}: ${label}`);
}
function modelUndo(redo) {
  const e = (redo ? modelEdit.redo : modelEdit.undo).pop(); if (!e) return; markDirty(true);
  e.it.entry.data = redo ? e.after : e.before; (redo ? modelEdit.undo : modelEdit.redo).push(e); modelEdit.unsaved = true;
  if (state.mode === 'isle') { refreshCharacters(); if (typeof objEdit === 'object' && objEdit.on) setTimeout(objEditRefresh, 0); }
  else if (state.list[state.selected] === e.it) refreshModel(); else select(state.list.indexOf(e.it));
  status(`${redo ? 'Redid' : 'Undid'}: ${e.label}`);
}
// characters drawn again from the models as they are now (after a model edit): Twinsen at his spot, and the island's actors.
// The island is shown again as it is (from what's loaded: nothing read again, the shaders already compiled), the view kept —
// so the actors' looks and turning (the lighthouse's ray) come back with them. In Play, his own model is taken at the next Play
function refreshCharacters() {
  state.actorBodies.clear();
  if (typeof heroSpot === 'object' && heroSpot) heroSpot.sig = '';   // (built again on the next frame)
  const isle = state.isleShown;
  if (state.mode === 'isle' && isle && isle.parsed && !(typeof play === 'object' && play && play.on)) {
    const cam = camera.position.clone(), tgt = controls.target.clone();
    try { showIsland(isle); } finally { camera.position.copy(cam); controls.target.copy(tgt); controls.update(); }
  }
}
function refreshModel() {
  const it = editedItem(); if (!it) return;
  state.actorBodies.clear();   // rooms and islands draw actors with these models
  state.body = parseBody(hqrEntryData(it.entry)); showBody(state.body, true); showInfo();
  modelEdit.sel = new Set([...modelEdit.sel].filter(v => v < state.body.header.nb_points));
  if (modelEdit.sphere >= state.body.spheres.length) modelEdit.sphere = -1;
  updateModelOverlay(); updateModelPanel();
}
function changedModelFiles() {   // (the files the changed models are in: BODY.HQR, OBJFIX.HQR)
  const names = new Set(); for (const key of changedModels()) { const it = state.list.find(x => x.isBody && modelKey(x) === key); if (it) names.add(it.archive.name.split(/[\\/]/).pop()); }
  return [...names];
}
function changedModels() { return [...modelEdit.orig].filter(([key, o]) => { const it = state.list.find(x => x.isBody && modelKey(x) === key), d = it && hqrEntryData(it.entry); return d && (d.length !== o.length || d.some((v, i) => v !== o[i])); }).map(([k]) => k); }
// the points layer (vertex tool) and the gizmo
const modelPick = new THREE.Raycaster(); modelPick.params.Line.threshold = 6;
const vertexLayer = new THREE.Group(); scene.add(vertexLayer);
const vertexPivot = new THREE.Object3D(); scene.add(vertexPivot);
const gizmo = new TransformControls(camera, renderer.domElement); gizmo.setSize(0.8); scene.add(gizmo);
gizmo.addEventListener('dragging-changed', e => { controls.enabled = !e.value; if (!e.value) endVertexDrag(); else startVertexDrag(); });
gizmo.addEventListener('objectChange', () => dragVerticesLive());
function updateModelOverlay() {
  vertexLayer.clear(); gizmo.detach();
  const b = state.body; if (!modelEdit.on || state.mode !== 'body' || !b) return;
  if (modelEdit.tool === 'vertices') {
    const W = state.posed ? state.posed.P : b.world, n = b.header.nb_points;
    const all = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(W.slice(0, n * 3), 3)), new THREE.PointsMaterial({ color: 0x6fd3ff, size: 5, sizeAttenuation: false, depthTest: false }));
    all.renderOrder = 30; vertexLayer.add(all);
    if (modelEdit.sel.size) {
      const sp = [...modelEdit.sel].flatMap(v => [W[v * 3], W[v * 3 + 1], W[v * 3 + 2]]);
      const s = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)), new THREE.PointsMaterial({ color: 0xffd060, size: 9, sizeAttenuation: false, depthTest: false }));
      s.renderOrder = 31; vertexLayer.add(s);
      const c = [0, 1, 2].map(k => sp.filter((_, i) => i % 3 === k).reduce((a, x) => a + x, 0) / modelEdit.sel.size);
      vertexPivot.position.set(...c); gizmo.attach(vertexPivot);
    }
  }
  if (modelEdit.tool === 'eyes' && eyeEd.faces.size && eyeEd.inv && !eyeEd.show) {   // the faces picked as its old eyes (under the new ones: shown with Preview off)
    const W = state.posed ? state.posed.P : b.world, pts = [];
    for (const bi of eyeEd.faces) { const vi = eyeEd.inv.get(bi), p = vi !== undefined && b.polys[vi]; if (!p) continue; for (let k = 0; k < p.verts.length; k++) { const a = p.verts[k], c = p.verts[(k + 1) % p.verts.length]; pts.push(W[a * 3], W[a * 3 + 1], W[a * 3 + 2], W[c * 3], W[c * 3 + 1], W[c * 3 + 2]); } }
    const ls = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color: 0x6fd3ff, depthTest: false, transparent: true, opacity: 0.9 }));
    ls.renderOrder = 31; vertexLayer.add(ls);
  }
  if (modelEdit.hover !== null && modelEdit.hover !== undefined && (modelEdit.tool === 'paint' || modelEdit.tool === 'eyes')) {
    const p = b.polys[modelEdit.hover], W = state.posed ? state.posed.P : b.world;
    if (p) { const pts = [...p.verts, p.verts[0]].flatMap(v => [W[v * 3], W[v * 3 + 1], W[v * 3 + 2]]);
      const ln = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color: 0xffd060, depthTest: false }));
      ln.renderOrder = 32; vertexLayer.add(ln); }
  }
  if (modelEdit.tool === 'spheres' && modelEdit.sphere >= 0 && layers.extras) {
    const m = layers.extras.children.find(o => o.userData.sphereIndex === modelEdit.sphere);
    if (m) { const h = new THREE.BoxHelper(m, 0xffd060); h.material.depthTest = false; h.renderOrder = 32; vertexLayer.add(h); }
  }
}
function startVertexDrag() { modelEdit.drag = { start: vertexPivot.position.clone(), base: state.body }; }
function dragVerticesLive() {
  const d = modelEdit.drag; if (!d) return;
  const dv = vertexPivot.position.clone().sub(d.start), b = d.base, loc = b.local.slice();
  for (const v of modelEdit.sel) { loc[v * 3] += Math.round(dv.x); loc[v * 3 + 1] += Math.round(dv.y); loc[v * 3 + 2] += Math.round(dv.z); }
  applyPose(poseBody({ ...b, local: loc }, null));
  const sel = vertexLayer.children[1]; if (sel) { const a = sel.geometry.attributes.position; [...modelEdit.sel].forEach((v, i) => a.setXYZ(i, state.posed.P[v * 3], state.posed.P[v * 3 + 1], state.posed.P[v * 3 + 2])); a.needsUpdate = true; }
}
function endVertexDrag() {
  const d = modelEdit.drag; modelEdit.drag = null; if (!d) return;
  const dv = vertexPivot.position.clone().sub(d.start).round();
  if (!dv.x && !dv.y && !dv.z) { refreshModel(); return; }
  commitModel(`moved ${modelEdit.sel.size} point${modelEdit.sel.size > 1 ? 's' : ''} by ${dv.x}, ${dv.y}, ${dv.z}`, moveBodyPoints(hqrEntryData(editedItem().entry), [...modelEdit.sel], [dv.x, dv.y, dv.z]));
}
function nudgePoints(d) { if (!modelEdit.sel.size) return; commitModel(`moved ${modelEdit.sel.size} point${modelEdit.sel.size > 1 ? 's' : ''}`, moveBodyPoints(hqrEntryData(editedItem().entry), [...modelEdit.sel], d)); }
// clicks on the model
let modelDown = null;
renderer.domElement.addEventListener('pointerdown', e => { modelDown = state.mode === 'body' && modelEdit.on && e.button === 0 && gizmo.axis === null ? [e.clientX, e.clientY] : null; });
renderer.domElement.addEventListener('pointermove', e => {
  if (state.mode !== 'body' || !modelEdit.on || (modelEdit.tool !== 'paint' && modelEdit.tool !== 'eyes') || !layers.mesh) return;
  const hit = modelHit(e), hv = hit && hit.poly !== undefined ? hit.poly : null;
  if (hv !== modelEdit.hover) { modelEdit.hover = hv; updateModelOverlay(); }
});
function modelHit(e) {
  const r = renderer.domElement.getBoundingClientRect(); pickNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  modelPick.setFromCamera(pickNdc, camera);
  const targets = [layers.mesh]; if (layers.extras && layers.extras.visible) targets.push(layers.extras);
  const hit = modelPick.intersectObjects(targets, true)[0]; if (!hit) return null;
  if (hit.object.userData.sphereIndex !== undefined) return { sphere: hit.object.userData.sphereIndex };
  if (hit.object.userData.lineIndex !== undefined) return { line: hit.object.userData.lineIndex };
  const po = hit.object.geometry.userData.polyOf; return po ? { poly: po[hit.faceIndex] } : null;
}
renderer.domElement.addEventListener('pointerup', e => {
  const d = modelDown; modelDown = null;
  if (!d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 4 || !state.body) return;
  const b = state.body, bytes = hqrEntryData(editedItem().entry);
  if (modelEdit.tool === 'vertices') {
    // the nearest point on screen within 10 px
    const r = renderer.domElement.getBoundingClientRect(), W = state.posed ? state.posed.P : b.world, v3 = new THREE.Vector3();
    let best = -1, bd = 10;
    for (let i = 0; i < b.header.nb_points; i++) { v3.set(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]).project(camera); const sx = (v3.x + 1) / 2 * r.width, sy = (1 - v3.y) / 2 * r.height, dd = Math.hypot(sx - (e.clientX - r.left), sy - (e.clientY - r.top)); if (dd < bd && v3.z < 1) { bd = dd; best = i; } }
    if (best < 0) { if (!e.shiftKey) modelEdit.sel.clear(); }
    else if (e.shiftKey) { if (modelEdit.sel.has(best)) modelEdit.sel.delete(best); else modelEdit.sel.add(best); }
    else modelEdit.sel = new Set([best]);
    updateModelOverlay(); updateModelPanel(); return;
  }
  const hit = modelHit(e); if (!hit) return;
  if (modelEdit.tool === 'spheres') { if (hit.sphere !== undefined) { modelEdit.sphere = hit.sphere; updateModelOverlay(); updateModelPanel(); } return; }
  if (modelEdit.tool === 'eyes') { eyeClick(hit, e); return; }
  const out = bytes.slice(), c = modelEdit.colour;
  if (e.altKey) {   // pick up a colour
    const v = hit.poly !== undefined ? b.polys[hit.poly].color : hit.sphere !== undefined ? b.spheres[hit.sphere].color : b.lines[hit.line].color;
    modelEdit.colour = modelEdit.from = v & 255;
    const pv = hit.poly !== undefined ? b.polys[hit.poly].verts[0] : hit.sphere !== undefined ? b.spheres[hit.sphere].p : b.lines[hit.line].p1;   // (its part: the bone of its first point)
    modelEdit.fromBone = b.pointGroup ? b.pointGroup[pv] : null; updateModelPanel(); status(`Picked colour ${v & 255}${modelEdit.fromBone !== null && modelEdit.fromBone !== undefined ? ` (on part ${modelEdit.fromBone})` : ''}`); return;
  }
  if (hit.poly !== undefined) { if ((b.polys[hit.poly].color & 255) === c) return; out[b.polys[hit.poly].off + 8] = c; commitModel(`painted face ${hit.poly} colour ${c}`, out); }
  else if (hit.sphere !== undefined) { out[b.header.off_spheres + hit.sphere * 8 + 2] = c; commitModel(`painted sphere ${hit.sphere} colour ${c}`, out); }
  else if (hit.line !== undefined) { out[b.header.off_lines + hit.line * 8 + 2] = c; commitModel(`painted line ${hit.line} colour ${c}`, out); }
});
// Recolour: every face, sphere and line of colour `from` to the colour picked; with Whole shade ramp, every shade of
// from's 16-colour ramp to the same shade of the new one (characters shade within a ramp: a tunic is several shades); with
// Only that part, only on the bone of what was Alt+clicked
function replaceColour() {
  const b = state.body, f = modelEdit.from, c = modelEdit.colour; if (!b || f === null || f === c) return;
  const ramp = opt('mpRamp') && opt('mpRamp').checked, bone = opt('mpBone') && opt('mpBone').checked && modelEdit.fromBone !== null && modelEdit.fromBone !== undefined ? modelEdit.fromBone : null;
  const to = col => { if (!ramp) return col === f ? c : null; if ((col & 0xf0) !== (f & 0xf0)) return null; return (c & 0xf0) | (col & 15); };
  const onBone = pts => bone === null || !b.pointGroup || pts.some(p => b.pointGroup[p] === bone);
  const out = hqrEntryData(editedItem().entry).slice(); let n = 0;
  b.polys.forEach(p => { const t = to(p.color & 255); if (t !== null && t !== (p.color & 255) && onBone(p.verts)) { out[p.off + 8] = t; n++; } });
  b.spheres.forEach((q, k) => { const t = to(q.color & 255); if (t !== null && t !== (q.color & 255) && onBone([q.p])) { out[b.header.off_spheres + k * 8 + 2] = t; n++; } });
  b.lines.forEach((q, k) => { const t = to(q.color & 255); if (t !== null && t !== (q.color & 255) && onBone([q.p1, q.p2])) { out[b.header.off_lines + k * 8 + 2] = t; n++; } });
  const what = ramp ? `ramp ${f >> 4} → ramp ${c >> 4}` : `${f} → ${c}`;
  if (n) commitModel(`recoloured ${n} part${n > 1 ? 's' : ''} (${what}${bone !== null ? `, part ${bone} only` : ''})`, out); else status('Nothing of that colour to recolour there.');
  modelEdit.from = c; updateModelPanel();
}
function updateModelPanel() {
  const panel = opt('modelPanel'); panel.hidden = !(modelEdit.on && state.mode === 'body' && state.body);
  opt('optModelEdit').checked = modelEdit.on;
  if (panel.hidden || modelEdit.tool !== 'head') headDotsClear();
  if (panel.hidden) return;
  document.querySelectorAll('#mpTools button').forEach(b => b.classList.toggle('on', b.dataset.tool === modelEdit.tool));
  opt('mpPaint').hidden = modelEdit.tool !== 'paint'; opt('mpVerts').hidden = modelEdit.tool !== 'vertices'; opt('mpSpheres').hidden = modelEdit.tool !== 'spheres'; opt('mpEyes').hidden = modelEdit.tool !== 'eyes'; opt('mpHead').hidden = modelEdit.tool !== 'head';
  if (modelEdit.tool === 'head') { const it = editedItem(); if (it && headEd.key !== modelKey(it)) headOpen(); }
  if (modelEdit.tool === 'eyes') { const it = editedItem(); if (it && (eyeEd.key !== modelKey(it) || eyeEd.seen !== eyeHash(hqrEntryData(it.entry)))) eyeOpen(); else eyeUi(); }
  opt('mpUndo').disabled = !modelEdit.undo.length; opt('mpRedo').disabled = !modelEdit.redo.length;
  const ch = changedModels(), fn = ch.length ? changedModelFiles().join(' + ') : (state.list[state.selected] ? state.list[state.selected].archive.name.split(/[\\/]/).pop() : 'BODY.HQR'); opt('mpSave').disabled = !ch.length; opt('mpSave').textContent = ch.length ? `Save ${fn} · ${ch.length} model${ch.length > 1 ? 's' : ''} changed` : `Save ${fn}`;
  const pal = state.palette, grid = opt('mpPalette');
  if (grid.dataset.src !== state.paletteSource) {
    grid.dataset.src = state.paletteSource;
    grid.innerHTML = Array.from({ length: 256 }, (_, i) => `<span data-c="${i}" title="${i} (ramp ${i >> 4})" style="background:rgb(${pal[i * 3]},${pal[i * 3 + 1]},${pal[i * 3 + 2]})"></span>`).join('');
  }
  grid.querySelectorAll('span').forEach(el => el.classList.toggle('on', +el.dataset.c === modelEdit.colour));
  opt('mpColour').textContent = `colour ${modelEdit.colour} (ramp ${modelEdit.colour >> 4}, shade ${modelEdit.colour & 15})`;
  opt('mpReplace').disabled = modelEdit.from === null || modelEdit.from === modelEdit.colour;
  opt('mpReplace').textContent = modelEdit.from === null ? 'Alt+click a part to choose a colour to replace' : opt('mpRamp') && opt('mpRamp').checked ? `Recolour ramp ${modelEdit.from >> 4} → ramp ${modelEdit.colour >> 4} (every shade)` : `Recolour everything ${modelEdit.from} → ${modelEdit.colour}`;
  const b = state.body, sel = [...modelEdit.sel];
  opt('mpVertInfo').textContent = sel.length ? `${sel.length} point${sel.length > 1 ? 's' : ''} selected${sel.length === 1 ? ` · point ${sel[0]}, group ${b.pointGroup[sel[0]]} · ${[0, 1, 2].map(k => b.world[sel[0] * 3 + k]).join(', ')}` : ''}` : 'Click a point (Shift+click adds); drag the arrows to move them.';
  const q = b.spheres[modelEdit.sphere];
  opt('mpSphereFields').hidden = !q;
  if (q) { opt('mpRadius').value = q.radius; opt('mpSphereType').value = q.type ? 1 : 0; opt('mpSphereInfo').textContent = `Sphere ${modelEdit.sphere} on point ${q.p} · colour ${q.color & 255}`; }
  else opt('mpSphereInfo').textContent = b.spheres.length ? `Click one of the ${b.spheres.length} spheres (hair, hands…).` : 'This model has no spheres.';
}
function setModelEdit(on) {
  if (!on && modelEdit.on && modelEdit.tool === 'eyes' && eyeEd.key) { eyeEd.key = null; modelEdit.on = on; refreshModel(); }
  if (on) eyeEd.key = null;
  modelEdit.on = on;
  if (on && player.anim) { player.playing = false; opt('animPlay').textContent = 'Play'; }
  if (state.body) applyPose(on || !player.anim ? poseBody(state.body, null) : currentPose());
  updateModelOverlay(); updateModelPanel();
}
