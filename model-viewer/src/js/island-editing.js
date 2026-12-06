/* --- Island editing ---
   Objects (T_DECORS, 48 bytes: Body, X, Y, Z, CodeJeu, Beta | game variable << 16, then the ZV box
   XMin YMin ZMin XMax YMax ZMax) can be moved, turned, added and removed, and the ground's heights
   (Y, 65 × 65 per section) sculpted. The ZV is absolute and precomputed by Adeline's tools: the
   object's position plus its model's bounding box turned by Beta in 14-bit fixed point (all 2,493
   shipped objects match that exactly). Neighbouring sections each keep a copy of their shared edge,
   so the brush writes every copy. */
const isleEdit = { tool: 'look', sel: null, adding: false, addModel: 0, drag: null, stroke: null, ghost: null, ring: null, helper: null, groupOf: new Map(),
  sculpt: { mode: 'area', radius: 4, strength: 64, follow: true, slope: 6 } };
const LOOK_BUTTONS = { ...controls.mouseButtons }, EDIT_BUTTONS = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
function decorBox(d, bbox) {
  const a = d.beta * Math.PI * 2 / 4096, sn = Math.round(Math.sin(a) * 16384), cs = Math.round(Math.cos(a) * 16384), xs = [], zs = [];
  for (const x of [bbox[0], bbox[1]]) for (const z of [bbox[4], bbox[5]]) { xs.push((x * cs + z * sn) >> 14); zs.push((z * cs - x * sn) >> 14); }
  return [d.x + Math.min(...xs), d.y + bbox[2], d.z + Math.min(...zs), d.x + Math.max(...xs), d.y + bbox[3], d.z + Math.max(...zs)];
}
function sectionAt(P, cx, cz) {
  if (!P.byCell) P.byCell = new Map(P.sections.map(x => [x.cz * 16 + x.cx, x]));
  return cx >= 0 && cx < 16 && cz >= 0 && cz < 16 ? P.byCell.get(cz * 16 + cx) || null : null;
}
/* A new section of ground: the island's map holds 16 x 16, the game reads each section from six entries after the others.
   It starts as open water (nothing drawn: the sea under it), its sun, sky and fog as the section `like`'s; kept with
   your edits (the project) and written into the .ILE as the next section (Save .ILE). */
function isleAddSection(isle, cx, cz, like) {
  const P = isle.parsed; if (sectionAt(P, cx, cz)) return sectionAt(P, cx, cz);
  const id = Math.max(0, ...P.sections.map(s => s.id)) + 1; if (id > 127) throw new Error('the island has no room for another section');
  const src = like || P.sections.find(s => !s.added) || P.sections[0];
  const sec = { id, cx, cz, info: { ...src.info, nbDecors: 0 }, decors: [], grd: new Uint32Array(8192), txd: new Uint16Array(6), y: new Int16Array(4225), lum: new Uint8Array(4225), added: true };
  sec.lightFit = { ...lightFitOf(P, src) };   // (its light curve: the neighbour's, as it has no baked light to learn from)
  P.sections.push(sec); P.map = P.map.slice(); P.map[cz * 16 + cx] = id; P.byCell = null;
  isleHist(isle).dirty.add(sec); isle.unsaved = true; (isle.newSecs || (isle.newSecs = [])).push(sec);   // (the next step it is committed with owns it)
  rebuildSectionMesh(sec); return sec;
}
// a section taken off the island (undoing the step that made it, or dropping an empty one), and put back
function secRemove(isle, sec) {
  const P = isle.parsed, i = P.sections.indexOf(sec); if (i < 0) return;
  P.sections.splice(i, 1); P.map = P.map.slice(); if ((P.map[sec.cz * 16 + sec.cx] & 127) === sec.id) P.map[sec.cz * 16 + sec.cx] = 0; P.byCell = null;
  isleHist(isle).dirty.delete(sec); isle.unsaved = true;
  const m = isleLayers.terrain && isleLayers.terrain.children.find(c => c.userData.section === sec);
  if (m) { isleLayers.terrain.remove(m); if (m.userData.wire && isleLayers.wire) isleLayers.wire.remove(m.userData.wire); m.geometry.dispose(); }
  if (typeof seaRebuildSoon === 'function') seaRebuildSoon();
}
function secRestore(isle, sec) {
  const P = isle.parsed; if (P.sections.includes(sec) || sectionAt(P, sec.cx, sec.cz)) return;
  P.sections.push(sec); P.map = P.map.slice(); P.map[sec.cz * 16 + sec.cx] = sec.id; P.byCell = null;
  isleHist(isle).dirty.add(sec); isle.unsaved = true; rebuildSectionMesh(sec); if (typeof seaRebuildSoon === 'function') seaRebuildSoon();
}
// sections made here that hold nothing (open water, no objects): taken off, as one undo step (they count toward the 127)
function dropEmptySections(isle = state.isleShown) {
  if (!isle || !isle.parsed) return 0;
  const P = isle.parsed, empty = P.sections.filter(s => s.added && !s.decors.length && !s.grd.some(w => w) && s.y.every(v => v <= -12));
  if (!empty.length) return 0;
  for (const s of empty) secRemove(isle, s);
  const h = isleHist(isle); h.undo.push({ label: `dropped ${empty.length} empty section${empty.length > 1 ? 's' : ''}`, list: [], removedSecs: empty }); h.redo.length = 0; markDirty(true); updateIsleUi();
  return empty.length;
}
// the ground's height at a world point, on the same two triangles per square the game draws
function groundHeight(P, wx, wz) {
  const cx = Math.floor(wx / SECTION), cz = Math.floor(wz / SECTION), sec = sectionAt(P, cx, cz); if (!sec) return null;
  const lx = (wx - cx * SECTION) / SQUARE, lz = (wz - cz * SECTION) / SQUARE;
  const x = Math.min(Math.floor(lx), 63), z = Math.min(Math.floor(lz), 63), fx = lx - x, fz = lz - z;
  const k0 = z * 65 + x, y0 = sec.y[k0], y1 = sec.y[k0 + 65], y2 = sec.y[k0 + 66], y3 = sec.y[k0 + 1];
  if ((sec.grd[(z * 64 + x) * 2] >>> 16) & 1)   // Sens 1: (p3 p0 p1) and (p1 p2 p3)
    return fx + fz <= 1 ? y0 + (y3 - y0) * fx + (y1 - y0) * fz : y2 + (y2 - y1) * (fx - 1) + (y2 - y3) * (fz - 1);
  return fz >= fx ? y0 + (y2 - y1) * fx + (y1 - y0) * fz : y0 + (y3 - y0) * fx + (y2 - y3) * fz;   // Sens 0: (p0 p1 p2) and (p2 p3 p0)
}
// every section that keeps island vertex gx, gz (up to four on a corner), with its index there
function vertexSections(P, gx, gz) {
  const out = [], bx = Math.floor(gx / 64), bz = Math.floor(gz / 64);
  for (const sx of [bx, bx - 1]) for (const sz of [bz, bz - 1]) {
    const i = gx - sx * 64, j = gz - sz * 64; if (i < 0 || i > 64 || j < 0 || j > 64) continue;
    const sec = sectionAt(P, sx, sz); if (sec) out.push([sec, j * 65 + i]);
  }
  return out;
}
const cloneDecor = d => ({ ...d, box: d.box.slice(), raw: d.raw ? d.raw.slice() : null });
const renumber = sec => sec.decors.forEach((d, k) => { d.index = k; });
const secOfDecor = (P, d) => P.sections.find(x => x.decors.includes(d)) || null;
function rebox(isle, d) { const bm = isleBody(isle, d.body); if (bm) d.box = decorBox(d, bm.body.header.bbox); }
// undo steps hold the touched sections' objects and heights as they were before and after
// your names for an island's models ("round tree" for model 0 of Citadel): kept with your settings (and the project)
const modelNames = (() => { try { return JSON.parse(localStorage.getItem('lba2.modelNames') || '{}') || {}; } catch { return {}; } })();
function modelName(isle, n) { const m = isle && modelNames[isle.name]; return (m && m[n]) ? `${m[n]} (${n})` : `Model ${n}`; }
function nameModel(isle, n) {
  if (!isle) return; const m0 = modelNames[isle.name] || {}, v = prompt(`A name for model ${n} of ${isle.name} (empty: none)`, m0[n] || ''); if (v === null) return;
  const m = modelNames[isle.name] || (modelNames[isle.name] = {}); if (v.trim()) m[n] = v.trim().slice(0, 40); else delete m[n];
  try { localStorage.setItem('lba2.modelNames', JSON.stringify(modelNames)); } catch { }
  if (typeof bld === 'object' && bld.open) bbMenuRender(); if (typeof omRender === 'function') omRender(true); updateIsleUi(); renderEntries();
  status(v.trim() ? `Model ${n} is "${m[n]}" now (in every list).` : `Model ${n} has no name now.`);
}
function isleHist(isle) { return isle.edit || trackUndo(isle.edit = { undo: [], redo: [], dirty: new Set() }, 'isle', isle); }
function snapSection(touch, sec, what) {
  let t = touch.get(sec); if (!t) touch.set(sec, t = {});
  if (what === 'decors' && !t.decors) t.decors = sec.decors.map(cloneDecor);
  if (what === 'y' && !t.y) { if (typeof lightFitOf === 'function') lightFitOf(state.isleShown.parsed, sec); t.y = sec.y.slice(); }
  if (what === 'grd' && !t.grd) t.grd = sec.grd.slice();
  if (what === 'txd' && !t.txd) t.txd = sec.txd.slice();
  if (what === 'lum' && !t.lum) { lightFitOf(state.isleShown.parsed, sec); t.lum = sec.lum.slice(); }
}
function commitIsleEdit(touch, label) {
  if (!touch.size) return;
  const isle = state.isleShown, h = isleHist(isle), list = [], kitsMoved = keepOnGround(isle, touch);
  for (const [sec, b] of touch) {
    const a = {}; if (b.decors) a.decors = sec.decors.map(cloneDecor);
    for (const k of ['y', 'grd', 'txd', 'lum']) if (b[k]) a[k] = sec[k].slice();
    list.push({ sec, before: b, after: a }); h.dirty.add(sec);
  }
  const gb = groupsState(isle); groupsSync(isle); const ga = groupsState(isle);   // groups follow their objects (other sections, new numbers)
  const lk0 = lookState(), lkMoved = keysFollow(isle);   // and so do their lights and looks
  const entry = ga !== gb ? { label, list, groups: { before: gb, after: ga } } : { label, list }; if (lkMoved) entry.lk = { before: lk0, after: lookState() };
  if (isle.newSecs && isle.newSecs.length) { entry.addedSecs = isle.newSecs.filter(s => isle.parsed.sections.includes(s)); isle.newSecs = []; }   // sections this step made
  if (kitsMoved) entry.kits = kitsMoved;
  h.undo.push(entry); h.redo.length = 0; isle.unsaved = true; markDirty(true);
  updateIsleUi(); status(`${label[0].toUpperCase()}${label.slice(1)}`);
}
function isleUndo(redo) { return undoOrder(redo); }   // (the toolbar's Undo: the newest step, whichever history holds it)
function isleUndoStep(redo) {   // this island's own newest step
  markDirty(true);
  const isle = state.isleShown; if (!isle) return;
  const h = isleHist(isle), e = (redo ? h.redo : h.undo).pop(); if (!e) return;
  if (e.lk) restoreLookState(redo ? e.lk.after : e.lk.before);   // lights moved with objects (several picked, a group)
  if ((e.groups || e.lk) && !(e.list && e.list.length) && !e.model && !e.kits && !e.looks) {   // groups (or lights) alone
    if (e.groups) restoreGroups(isle, redo ? e.groups.after : e.groups.before); else groupsResolve(isle);
    keysSnapshot(isle); (redo ? h.undo : h.redo).push(e); if (msel) mselClear(true); updateIsleUi(); omRender(true); status(`${redo ? 'Redid' : 'Undid'}: ${e.label}`); return;
  }
  if (e.looks) { restoreLookState(redo ? e.after : e.before); (redo ? h.undo : h.redo).push(e); updateIsleUi(); status(`${redo ? 'Redid' : 'Undid'}: ${e.label}`); return; }
  if (e.tray) {   // a part taken out of the parts tray
    const T = kitStore.tray || (kitStore.tray = []);
    if (redo) { const i = T.findIndex(t => t.id === e.tray.item.id); if (i >= 0) T.splice(i, 1); } else if (!T.some(t => t.id === e.tray.item.id)) T.splice(Math.min(e.tray.at, T.length), 0, e.tray.item);
    kitSave(); if (typeof renderTray === 'function') renderTray(); if (bld.open) bbMenuRender(); (redo ? h.undo : h.redo).push(e); updateIsleUi(); status(`${redo ? 'Redid' : 'Undid'}: ${e.label}`); return;
  }
  const adds = e.oblAdds || (e.oblAdd ? [e.oblAdd] : []);   // models added to the .OBL (made unique, or kits written in)
  if (redo) for (const a of adds) if (isle.obl.length === a.n) { isle.obl.push(a.entry); (isle.oblDirty || (isle.oblDirty = new Set())).add(a.n); }
  if (e.model) setOblModel(isle, e.model.n, redo ? e.model.after : e.model.before);   // a model of the .OBL (every copy of it)
  if (e.kits) restoreKitState(redo ? e.kits.after : e.kits.before);   // kits (kept in the editor)
  if (e.addedSecs) for (const s of e.addedSecs) if (redo) secRestore(isle, s);   // sections the step made: back before their ground is
  if (e.removedSecs) for (const s of e.removedSecs) if (!redo) secRestore(isle, s);
  if ((e.model || e.kits) && !e.list) { (redo ? h.undo : h.redo).push(e); objEditRefresh(); updateIsleUi(); status(`${redo ? 'Redid' : 'Undid'}: ${e.label}`); return; }
  let objs = false;
  for (const { sec, before, after } of e.list) {
    const v = redo ? after : before;
    if (v.decors) { sec.decors = v.decors.map(cloneDecor); renumber(sec); objs = true; }
    if (v.y) sec.y.set(v.y);
    if (v.grd) sec.grd.set(v.grd);
    if (v.txd) sec.txd = v.txd.slice();
    if (v.lum) sec.lum.set(v.lum);
    if (v.grd || v.txd || v.lum) rebuildSectionMesh(sec); else if (v.y) refreshTerrainHeights(sec);
  }
  if (e.addedSecs && !redo) for (const s of e.addedSecs) secRemove(isle, s);   // (and gone again once their ground is undone)
  if (e.removedSecs && redo) for (const s of e.removedSecs) secRemove(isle, s);
  (redo ? h.undo : h.redo).push(e); isle.unsaved = true; isleEdit.sel = null;
  if (!redo) for (const a of [...adds].reverse()) if (isle.obl.length - 1 === a.n) { isle.obl.pop(); if (isle.oblDirty) isle.oblDirty.delete(a.n); if (isle.bodies) isle.bodies.delete(a.n); }
  if (objs) buildIsleObjects(isle);
  if (e.groups) restoreGroups(isle, redo ? e.groups.after : e.groups.before); else if (objs) groupsResolve(isle);
  keysSnapshot(isle);
  if (msel) mselClear(true);
  updateIsleUi(); status(`${redo ? 'Redid' : 'Undid'}: ${e.label}`);
}
function placeDecorGroup(grp, sec, d) {
  if (!grp) return;
  grp.position.set(sec.cx * SECTION + d.x, d.y, sec.cz * SECTION + d.z);
  grp.quaternion.setFromRotationMatrix(betaMatrix(d.beta)); grp.userData.section = sec; grp.updateMatrixWorld(true);
}
// the island's objects and their ZV boxes as meshes (rebuilt after edits that add, remove or change a model)
function buildIsleObjects(isle) {
  setTimeout(() => { if (msel && (msel.objs.size || msel.lights.size)) mselHelpers(); }, 0);   // the boxes on the new objects
  scheduleGroundShade();
  for (const k of ['objects', 'boxes']) if (isleLayers[k]) { islandRoot.remove(isleLayers[k]); if (k === 'boxes') isleLayers[k].geometry.dispose(); isleLayers[k] = null; }
  const P = isle.parsed, objects = new THREE.Group();
  let placed = 0, missing = 0; isleEdit.groupOf = new Map();
  for (const sec of P.sections) for (const d of sec.decors) {
    const bm = isleBody(isle, d.body); if (!bm) { missing++; continue; }
    const grp = new THREE.Group();
    for (let k = 0; k < 2; k++) if (bm.g[k]) grp.add(new THREE.Mesh(bm.g[k], isleObjMat[k]));
    for (const x of extraMeshes(bm, isle.colours && isle.colours.pal)) grp.add(x);   // its lines (as the sign bars) and spheres
    grp.userData = { decor: d, section: sec }; placeDecorGroup(grp, sec, d);
    objects.add(grp); isleEdit.groupOf.set(d, grp); placed++;
  }
  isleLayers.objects = objects; islandRoot.add(objects);
  if (typeof buildKitLayer === 'function') buildKitLayer();
  rebuildIsleBoxes(isle); applyToggles(); updateSelHelper();
  if (typeof applyHidden === 'function') applyHidden();
  return { placed, missing };
}
function rebuildIsleBoxes(isle) {
  if (isleLayers.boxes) { islandRoot.remove(isleLayers.boxes); isleLayers.boxes.geometry.dispose(); isleLayers.boxes.material.dispose(); }   // (its material too: one was left behind on every nudge)
  const pts = [];
  for (const sec of isle.parsed.sections) for (const d of sec.decors) {
    const ox = sec.cx * SECTION, oz = sec.cz * SECTION, b = d.box;   // ZV: precomputed bounds, in section coordinates
    const c = [[b[0], b[1], b[2]], [b[3], b[1], b[2]], [b[3], b[1], b[5]], [b[0], b[1], b[5]], [b[0], b[4], b[2]], [b[3], b[4], b[2]], [b[3], b[4], b[5]], [b[0], b[4], b[5]]];
    for (const [p, q] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]])
      pts.push(ox + c[p][0], c[p][1], oz + c[p][2], ox + c[q][0], c[q][1], oz + c[q][2]);
  }
  isleLayers.boxes = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)),
    new THREE.LineBasicMaterial({ color: 0x7fd6ff, transparent: true, opacity: 0.6 }));
  isleLayers.boxes.visible = opt('optBox').checked; islandRoot.add(isleLayers.boxes);
}
function refreshTerrainHeights(sec) {
  if (!isleLayers.terrain) return;
  const m = isleLayers.terrain.children.find(c => c.userData.section === sec); if (!m) return;
  const g = m.geometry, pos = g.attributes.position, ks = g.userData.ks;
  for (let i = 0; i < ks.length; i++) pos.array[i * 3 + 1] = sec.y[ks[i]];
  const N = terrainNormals(sec, state.isleShown && state.isleShown.parsed), nor = g.attributes.normal;
  if (nor) { for (let i = 0; i < ks.length; i++) nor.array.set(N.subarray(ks[i] * 3, ks[i] * 3 + 3), i * 3); nor.needsUpdate = true; }
  pos.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox();
}
function updateSelHelper() {
  if (isleEdit.helper) { islandRoot.remove(isleEdit.helper); isleEdit.helper.geometry.dispose(); isleEdit.helper = null; }
  const g = isleEdit.sel && isleEdit.groupOf.get(isleEdit.sel);
  if (g && !(objEdit && objEdit.on)) { isleEdit.helper = new THREE.BoxHelper(g, 0xffd060); isleEdit.helper.renderOrder = 20; isleEdit.helper.material.depthTest = false; islandRoot.add(isleEdit.helper); }
}
function selectDecor(d) {
  if (d && msel && (msel.objs.size || msel.lights.size || msel.group)) mselClear(true);
  isleEdit.sel = d; if (d && kitEdit && kitEdit.sel && !kitEdit.open) { kitEdit.sel = null; kitHelper(); }
  if (lightEdit.on) {   // the Objects tool: the object picked is the thing whose light and look the panel shows
    const isle = state.isleShown, sec = d && isle && secOfDecor(isle.parsed, d);
    if (d && sec) { lightEdit.sel = { kind: 'decor', key: decorKey(isle, sec, d), d, sec }; lightEdit.focus = 'object'; }
    else if (!d && lightEdit.sel && lightEdit.sel.kind === 'decor') lightEdit.sel = null;
  }
  updateSelHelper(); updateIsleUi(); if (lightEdit.on) updateLightSel();
}
// move an object to a world point, into the neighbouring section if it crossed an edge
function placeDecor(isle, d, wx, wy, wz, touch) {
  const P = isle.parsed, from = secOfDecor(P, d);
  const to = sectionAt(P, Math.floor(wx / SECTION), Math.floor(wz / SECTION)) || from;
  snapSection(touch, from, 'decors');
  if (to !== from) { snapSection(touch, to, 'decors'); from.decors.splice(from.decors.indexOf(d), 1); to.decors.push(d); renumber(from); renumber(to); }
  d.x = Math.round(wx - to.cx * SECTION); d.y = Math.round(wy); d.z = Math.round(wz - to.cz * SECTION);
  rebox(isle, d); placeDecorGroup(isleEdit.groupOf.get(d), to, d);
  return to;
}
function decorWorld(P, d) { const sec = secOfDecor(P, d); return [sec.cx * SECTION + d.x, d.y, sec.cz * SECTION + d.z]; }
// one change to the selected object, as one undo step
function editSelected(label, fn, rebuild) {
  const isle = state.isleShown, d = isleEdit.sel; if (!isle || !d) return;
  const touch = new Map(); fn(d, touch);
  if (rebuild) buildIsleObjects(isle); else { rebuildIsleBoxes(isle); updateSelHelper(); }
  commitIsleEdit(touch, label);
}
function nudgeSelected(dx, dy, dz, dbeta) {
  const isle = state.isleShown, P = isle.parsed;
  editSelected(dbeta ? `turned object` : `moved object`, (d, touch) => {
    const [wx, wy, wz] = decorWorld(P, d);
    if (dbeta) { snapSection(touch, secOfDecor(P, d), 'decors'); d.beta = (((d.beta + dbeta) % 4096) + 4096) % 4096; rebox(isle, d); placeDecorGroup(isleEdit.groupOf.get(d), secOfDecor(P, d), d); }
    else placeDecor(isle, d, wx + dx, wy + dy, wz + dz, touch);
  });
}
function groundSelected() {
  const P = state.isleShown.parsed;
  editSelected('put object on the ground', (d, touch) => { const [wx, , wz] = decorWorld(P, d), g = groundHeight(P, wx, wz); if (g !== null) placeDecor(state.isleShown, d, wx, g, wz, touch); });
}
function deleteSelected() {
  const P = state.isleShown.parsed, d = isleEdit.sel; if (!d) return;
  editSelected(`deleted object (model ${d.body})`, (d2, touch) => { const sec = secOfDecor(P, d2); snapSection(touch, sec, 'decors'); sec.decors.splice(sec.decors.indexOf(d2), 1); renumber(sec); }, true);
  selectDecor(null);
}
function duplicateSelected() {
  const isle = state.isleShown, P = isle.parsed, d = isleEdit.sel; if (!d) return;
  let copy = null;
  editSelected(`duplicated object (model ${d.body})`, (d0, touch) => {
    const sec = secOfDecor(P, d0); snapSection(touch, sec, 'decors');
    copy = cloneDecor(d0); sec.decors.push(copy); renumber(sec);
    const [wx, wy, wz] = decorWorld(P, copy), g0 = groundHeight(P, wx, wz), g1 = groundHeight(P, wx + 1024, wz);
    placeDecor(isle, copy, wx + 1024, g0 !== null && g1 !== null ? wy - g0 + g1 : wy, wz, touch);
  }, true);
  selectDecor(copy);
  const s0 = copy && secOfDecor(P, d), s1 = copy && secOfDecor(P, copy);   // a unique one's copy keeps its light and look too
  if (s0 && s1 && uniqObjs.has(decorKey(isle, s0, d))) { const k0 = decorKey(isle, s0, d), k1 = decorKey(isle, s1, copy);
    lookEdit('the copy keeps its own light and look', () => { uniqObjs.add(k1); const r = lampCfg.inst.get(k0), lk = objLook.get(k0); if (r) lampCfg.inst.set(k1, JSON.parse(JSON.stringify(r))); if (lk) objLook.set(k1, { ...lk }); saveUniq(); saveLights(); saveLooks(); });
    scopeChanged(); }
}
function addDecorAt(isle, point, keep) {
  const P = isle.parsed, sec = sectionAt(P, Math.floor(point.x / SECTION), Math.floor(point.z / SECTION));
  const bm = isleBody(isle, isleEdit.addModel);
  if (!sec) { status('There is no ground section there: objects belong to a section.', true); return; }
  if (!bm) { status(`${isle.name}.OBL has no model ${isleEdit.addModel}.`, true); return; }
  const touch = new Map(); snapSection(touch, sec, 'decors');
  const d = { index: sec.decors.length, body: isleEdit.addModel, x: 0, y: 0, z: 0, codeJeu: 0, beta: placeBeta(), numvar: 0, box: [0, 0, 0, 0, 0, 0], raw: null };
  sec.decors.push(d);
  const g = groundHeight(P, point.x, point.z);
  d.x = Math.round(point.x - sec.cx * SECTION); d.y = Math.round(seaTop(g ?? point.y)); d.z = Math.round(point.z - sec.cz * SECTION); rebox(isle, d);
  buildIsleObjects(isle); commitIsleEdit(touch, `added object (model ${d.body}) in section ${sec.cx},${sec.cz}`);
  if (!keep) { isleEdit.adding = false; removeGhost(); }
  selectDecor(d);
  if (sec.decors.length > 160) status(`Section ${sec.cx},${sec.cz} now has ${sec.decors.length} objects; the most in the shipped game is 160, so very old setups with little memory may struggle.`);
}
function removeGhost() { if (isleEdit.ghost) { islandRoot.remove(isleEdit.ghost); isleEdit.ghost = null; } }
function showGhost(point) {
  const isle = state.isleShown, bm = isleBody(isle, isleEdit.addModel);
  if (!bm) { removeGhost(); return; }
  if (!isleEdit.ghost || isleEdit.ghost.userData.model !== isleEdit.addModel) {
    removeGhost();
    const g = new THREE.Group(); for (let k = 0; k < 2; k++) if (bm.g[k]) g.add(new THREE.Mesh(bm.g[k], isleObjMat[k]));
    g.userData.model = isleEdit.addModel; isleEdit.ghost = g; islandRoot.add(g);
  }
  const y = groundHeight(isle.parsed, point.x, point.z);
  isleEdit.ghost.position.set(point.x, seaTop(y ?? point.y), point.z); isleEdit.ghost.quaternion.setFromRotationMatrix(betaMatrix(placeBeta()));
}
// sculpting: one dab of the brush at a world point; vertices inside the radius move by a smooth falloff
// the ground's look after its heights changed: squares wholly under the sea are water; in the sections made here the rest
// follows the auto look (the island's own sections keep their look; Paint changes it)
function groundLooksAt(P, wx, wz, r, touch, touched) {
  const gx0 = Math.floor((wx - r) / SQUARE), gx1 = Math.ceil((wx + r) / SQUARE), gz0 = Math.floor((wz - r) / SQUARE), gz1 = Math.ceil((wz + r) / SQUARE);
  for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
    const s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s) continue;
    const x = gx - s.cx * 64, z = gz - s.cz * 64, q = z * 65 + x, mx = Math.max(s.y[q], s.y[q + 1], s.y[q + 65], s.y[q + 66]), wi = (z * 64 + x) * 2;
    if (mx <= -12) { if (s.grd[wi] || s.grd[wi + 1]) { snapSection(touch, s, 'grd'); s.grd[wi] = 0; s.grd[wi + 1] = 0; touched.add(s); } }
    else if (s.added) { if (paintKindSquare(s, x, z, s.grd[wi] ? 'keep' : 'auto', touch)) touched.add(s); }
  }
  grassEdgesAround(P, gx0, gz0, gx1, gz1, touch, touched, true);   // (the edges and blends, as the game's)
}
function sculptDab(wx, wz) {
  const isle = state.isleShown, P = isle.parsed, S = isleEdit.sculpt, st = isleEdit.stroke, r = S.radius * SQUARE;
  const near = [];   // objects that ride the ground, with the ground's height under them before the dab
  if (S.follow) for (const sec of P.sections) for (const d of sec.decors) {
    const dwx = sec.cx * SECTION + d.x, dwz = sec.cz * SECTION + d.z;
    if (Math.hypot(dwx - wx, dwz - wz) <= r + SQUARE) { const g = groundHeight(P, dwx, dwz); if (g !== null) near.push([sec, d, dwx, dwz, g]); }
  }
  const cur = new Map(), H = (gx, gz) => {
    const key = gx * 2048 + gz;
    if (!cur.has(key)) { const vs = vertexSections(P, gx, gz); cur.set(key, vs.length ? vs[0][0].y[vs[0][1]] : null); }
    return cur.get(key);
  };
  const changes = [], k = Math.min(1, S.strength / 128), M = st.alt ? ({ raise: 'lower', lower: 'raise' }[S.mode] || S.mode) : S.mode;   // (Alt: the other way)
  for (let gz = Math.floor((wz - r) / SQUARE); gz <= Math.ceil((wz + r) / SQUARE); gz++) for (let gx = Math.floor((wx - r) / SQUARE); gx <= Math.ceil((wx + r) / SQUARE); gx++) {
    const dist = Math.hypot(gx * SQUARE - wx, gz * SQUARE - wz); if (dist > r) continue;
    const h = H(gx, gz); if (h === null) continue;
    const w = (1 - (dist / r) ** 2) ** 2;
    let nh = h;
    if (M === 'raise') nh = h + S.strength * w;
    else if (M === 'lower') nh = h - S.strength * w;
    else if (M === 'flatten') nh = h + (st.target - h) * Math.min(1, w * k);
    else { const n = [H(gx - 1, gz), H(gx + 1, gz), H(gx, gz - 1), H(gx, gz + 1)].map(v => v ?? h); nh = h + ((n[0] + n[1] + n[2] + n[3]) / 4 - h) * Math.min(1, w * k); }
    nh = Math.max(-2000, Math.min(30000, Math.round(nh)));
    if (nh !== h) changes.push([gx, gz, nh]);
  }
  const touched = new Set();
  for (const [gx, gz, nh] of changes) for (const [sec, i] of vertexSections(P, gx, gz)) { snapSection(st.touch, sec, 'y'); sec.y[i] = nh; touched.add(sec); }
  if (isleEdit.paint.relightSculpt && changes.length) for (const sec of relightArea(P, wx, wz, r + SQUARE, st.touch)) touched.add(sec);
  if (changes.length) groundLooksAt(P, wx, wz, r + SQUARE, st.touch, touched);   // (the sections made here: their look follows)
  for (const sec of touched) { if (isleEdit.paint.relightSculpt) rebuildSectionMesh(sec); else refreshTerrainHeights(sec); }
  let moved = false;
  for (const [sec, d, dwx, dwz, g0] of near) {
    const g1 = groundHeight(P, dwx, dwz); if (g1 === null || Math.round(g1) === Math.round(g0)) continue;
    snapSection(st.touch, sec, 'decors'); d.y = Math.round(d.y + g1 - g0); rebox(isle, d); placeDecorGroup(isleEdit.groupOf.get(d), sec, d); moved = true;
  }
  if (moved) { rebuildIsleBoxes(isle); updateSelHelper(); }
  st.changed = (st.changed || 0) + changes.length;
}
function updateRing(wx, wz, squares) {
  const P = state.isleShown.parsed, r = (squares ?? isleEdit.sculpt.radius) * SQUARE;
  if (!isleEdit.ring) {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(73 * 3), 3));
    isleEdit.ring = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x7dff8a, depthTest: false, transparent: true }));
    isleEdit.ring.renderOrder = 30; isleEdit.ring.frustumCulled = false;
  }
  if (!isleEdit.ring.parent) islandRoot.add(isleEdit.ring);
  const a = isleEdit.ring.geometry.attributes.position;
  for (let i = 0; i <= 72; i++) { const t = i / 72 * Math.PI * 2, x = wx + Math.cos(t) * r, z = wz + Math.sin(t) * r; a.setXYZ(i, x, (groundHeight(P, x, z) ?? 0) + 30, z); }
  a.needsUpdate = true; isleEdit.ring.visible = true;
}
function setIsleTool(t) {
  if (t === 'lights') t = 'objects';
  if (t === 'sculpt' || t === 'paint') isleEdit.groundLast = t;   // lights are picked and changed in the Objects panel
  if (t === 'objects') { lightEdit.on = true; lampCfg.picking = false; }   // objects and lights, picked alike
  else if (lightEdit.on) { lightEdit.on = false; lightEdit.sel = null; lightEdit.adding = null; }
  if (objEdit && objEdit.on && t !== 'objects') exitObjEdit();
  if (t !== 'objects' && typeof kitLeaveTool === 'function') kitLeaveTool();
  isleEdit.tool = t; isleEdit.adding = false; removeGhost(); isleEdit.drag = null; isleEdit.stroke = null; setTimeout(() => { if (typeof sculptModeSync === 'function') sculptModeSync(); }, 0);
  if (isleEdit.ring) isleEdit.ring.visible = false;
  Object.assign(controls.mouseButtons, t === 'look' ? LOOK_BUTTONS : EDIT_BUTTONS);
  if (t !== 'objects' && msel) mselClear(true);
  if (t !== 'objects') selectDecor(null); else updateIsleUi();
  updatePaintUi();
  if (t !== 'look' && t !== 'actors' && scriptView.open) setScriptsOpen(false);
  if (t !== 'actors' && sceneEdit.helper) { islandRoot.remove(sceneEdit.helper); sceneEdit.helper = null; }
  if (t === 'actors') updateActorHelper();
  if (t !== 'zones' && zoneEdit.helper) { islandRoot.remove(zoneEdit.helper); zoneEdit.helper = null; }
  if (t === 'zones') { opt('optZones').checked = true; applyToggles(); updateZoneHelper(); }
  const isle = state.isleShown;
  if (t === 'objects' && isle && !isle.obl) status(`Open ${isle.name}.OBL (models) too: objects need their models to be moved and boxed.`, true);
  updateLightPanel(); updateLightSel();
}
function updateIsleUi() {
  if (typeof syncObjSpin === 'function') try { syncObjSpin(); } catch { }
  updateLookBlock();
  if (objEdit) updateOblSave();
  if (typeof updateKitPanel === 'function') updateKitPanel();
  const isle = state.mode === 'isle' ? state.isleShown : null;
  document.querySelectorAll('#isleToolSeg button').forEach(b => b.classList.toggle('on', b.dataset.tool === isleEdit.tool || (b.dataset.tool === 'ground' && (isleEdit.tool === 'sculpt' || isleEdit.tool === 'paint'))));
  const h = isle ? isleHist(isle) : null;
  const un = undoNext(false), rn = undoNext(true), lab = n => (n && n[1].e && n[1].e.label) || 'the last step';   // (the newest step, whichever history holds it)
  opt('isleUndo').disabled = !un; opt('isleRedo').disabled = !rn;
  opt('isleUndo').title = un ? `Undo: ${lab(un)} (Ctrl+Z)` : 'Undo (Ctrl+Z)'; opt('isleRedo').title = rn ? `Redo: ${lab(rn)} (Ctrl+Y)` : 'Redo (Ctrl+Y)';
  const sv = opt('isleSave'); sv.disabled = !h || !h.dirty.size;
  sv.textContent = isle ? `Save ${(isle.ileName || isle.name + '.ILE').split(/[\\/]/).pop()}${h && h.dirty.size ? ` · ${h.dirty.size} section${h.dirty.size > 1 ? 's' : ''} touched` : ''}` : 'Save .ILE';
  const panel = opt('islePanel'); panel.hidden = !isle || isleEdit.tool === 'look' || isleEdit.tool === 'actors' || isleEdit.tool === 'zones';
  if (typeof sceneEdit !== 'undefined') { updateActorPanel(); updateZonePanel(); }
  if (panel.hidden) return;
  opt('ipObjects').hidden = isleEdit.tool !== 'objects'; opt('ipSculpt').hidden = isleEdit.tool !== 'sculpt'; opt('ipPaint').hidden = isleEdit.tool !== 'paint';
  opt('ipTitle').textContent = { objects: 'Objects & lights', sculpt: 'Sculpt', paint: 'Paint' }[isleEdit.tool] || 'Island';
  updatePaintUi();
  document.querySelectorAll('#ipModes button').forEach(b => b.classList.toggle('on', b.dataset.mode === isleEdit.sculpt.mode));
  opt('ipAreaRow').hidden = isleEdit.sculpt.mode !== 'area';
  if (typeof terrainBarSync === 'function') terrainBarSync();
  const P = isle.parsed; if (isleEdit.sel && !secOfDecor(P, isleEdit.sel)) isleEdit.sel = null;
  const d = isleEdit.sel;
  opt('ipFields').hidden = !d;
  if (d) {
    const sec = secOfDecor(P, d), bm = isleBody(isle, d.body);
    opt('ipSel').innerHTML = `Object ${d.index} in section ${sec.cx},${sec.cz}${bm ? ` · model ${d.body}: ${bm.body.header.nb_points} points, ${bm.body.polys.length} faces` : ''}`;
    const set = (id, v) => { const el = opt(id); if (document.activeElement !== el) el.value = v; };
    set('ipModel', d.body); set('ipX', d.x); set('ipY', d.y); set('ipZ', d.z); set('ipBeta', d.beta); set('ipCode', d.codeJeu); set('ipVar', d.numvar);
  } else opt('ipSel').textContent = 'Click an object to pick it.';
  opt('ipAdd').classList.toggle('on', isleEdit.adding);
  opt('ipAdd').querySelector('.lb').textContent = isleEdit.adding ? 'Stop' : 'Object'; opt('ipAdd').classList.toggle('on', !!isleEdit.adding);
  opt('ipAddNote').hidden = !isleEdit.adding; if (isleEdit.adding) opt('ipAddNote').textContent = kitEdit && kitEdit.open ? `Click where model ${isleEdit.addModel} goes in the kit. Shift+click keeps adding; Esc stops.` : `Click the ground where model ${isleEdit.addModel} goes. Shift+click keeps adding; Esc stops.`;
  opt('ipModelSec').hidden = !d && !(objEdit && objEdit.on);
  if (d) opt('ipModelH').textContent = modelName(state.isleShown, d.body);
  if (typeof updateInspector === 'function') updateInspector();
}
// the edited island as a new .ILE: changed INF (object count), DOB and Y entries; everything else as it was
function encodeDecors(decors) {
  const out = new Uint8Array(decors.length * 48), dv = new DataView(out.buffer);
  decors.forEach((d, k) => {
    const r = d.raw ? Int32Array.from(d.raw) : new Int32Array(12);
    r[0] = (r[0] & ~0xffff) | (d.body & 0xffff); r[1] = d.x; r[2] = d.y; r[3] = d.z; r[4] = d.codeJeu; r[5] = (d.numvar << 16) | (d.beta & 0xffff);
    for (let j = 0; j < 6; j++) r[6 + j] = d.box[j];
    for (let j = 0; j < 12; j++) dv.setInt32(k * 48 + j * 4, r[j], true);
  });
  return out;
}
/* Things stay on the ground: when an edit changes heights, every object and placed kit that stood on the ground there
   (within a little of its old height: not one on a roof, a pier or a ship) moves up or down with it. Called by
   commitIsleEdit for every ground tool, from the heights each touched section kept for undo; the objects' move is part of
   the same step (their section's objects are kept too), the kits' as its kit state. Returns { before, after } of the
   kits when any moved. */
const GROUND_HOLD = 48;   // how far above or below its ground a thing may sit and still count as standing on it
function keepOnGround(isle, touch) {
  const P = isle && isle.parsed; if (!P) return null;
  const ys = [...touch].filter(([s, b]) => b.y && P.sections.includes(s)); if (!ys.length) return null;
  const swap = () => { for (const [s, b] of ys) { const t = s.y; s.y = b.y; b.y = t; } };
  const near = new Set(ys.map(([s]) => s)), cands = [];
  for (const s of near) for (const d of s.decors) cands.push({ d, s, x: s.cx * SECTION + d.x, z: s.cz * SECTION + d.z, y: d.y });
  const inTouched = (x, z) => near.has(sectionAt(P, Math.floor(x / SECTION), Math.floor(z / SECTION)));
  for (const p of kitPlaced(isle)) if (inTouched(p.x, p.z)) cands.push({ p, x: p.x, z: p.z, y: p.y });
  for (const c of cands) c.gNew = groundHeight(P, c.x, c.z);
  swap(); for (const c of cands) c.gOld = groundHeight(P, c.x, c.z); swap();
  let kit0 = null, objs = false;
  for (const c of cands) {
    if (c.gOld === null || c.gNew === null) continue;
    const above = c.y >= -12, eOld = above ? Math.max(c.gOld, 0) : c.gOld, eNew = above ? Math.max(c.gNew, 0) : c.gNew;   // (above the water: on the ground, or on the water's top over it)
    const dy = Math.round(eNew - eOld); if (!dy) continue;
    if (Math.abs(c.y - eNew) <= 2) continue;   // already where it belongs (the sculpt brush carries things as it goes)
    if (Math.abs(c.y - eOld) > GROUND_HOLD) continue;   // not standing on it (a roof, a pier, a ship's deck)
    if (c.d) { snapSection(touch, c.s, 'decors'); c.d.y += dy; rebox(isle, c.d); objs = true; }
    else { if (!kit0) kit0 = kitState(isle); c.p.y += dy; }
  }
  if (objs) buildIsleObjects(isle);
  if (!kit0) return null;
  kitSave(); buildKitLayer(); return { before: kit0, after: kitState(isle) };
}
function buildEditedIle(isle) {
  const P = isle.parsed, E = isle.ile, replace = new Map(), touched = [], warn = [];
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  let EE = E;   // (longer, when sections were made here)
  { const m0 = hqrEntryData(E[0]); if (!same(P.map, m0)) replace.set(0, packEntry(P.map.slice())); }
  for (const sec of P.sections) {
    const base = 3 + 6 * (sec.id - 1); if (replace.has(base)) continue;
    if (base >= EE.length) {   // a section made here: its six entries, after the others (its info laid out as a neighbour's)
      if (EE === E) EE = E.slice(); while (EE.length < base + 6) EE.push({ empty: true });
      const like = P.sections.find(s => !s.added), inf = hqrEntryData(E[3 + 6 * (like.id - 1)]).slice(), iv = new DataView(inf.buffer);
      iv.setInt32(0, ((sec.info.alphaLight & 0xffff) | ((sec.info.seaBits & 0xffff) << 16)) | 0, true); iv.setInt32(4, sec.info.betaLight, true); iv.setInt32(8, sec.decors.length, true);
      iv.setInt32(12, sec.info.skyY, true); iv.setInt32(16, sec.info.startFog, true); iv.setInt32(20, sec.info.clipFar, true);
      replace.set(base, { size: inf.length, packed: inf, method: 0 });
      const dob = encodeDecors(sec.decors); replace.set(base + 1, dob.length ? packEntry(dob) : { empty: true });
      const grd = new Uint8Array(32768), gv = new DataView(grd.buffer); sec.grd.forEach((v, i) => gv.setUint32(i * 4, v, true)); replace.set(base + 2, packEntry(grd));
      const txd = new Uint8Array(sec.txd.length * 2), tv = new DataView(txd.buffer); sec.txd.forEach((v, i) => tv.setUint16(i * 2, v, true)); replace.set(base + 3, packEntry(txd));
      if (txd.length > 5052) warn.push(`section ${sec.cx},${sec.cz}'s texture list is ${txd.length} bytes, past the game's largest (5052)`);
      const y = new Uint8Array(sec.y.length * 2), yv = new DataView(y.buffer); sec.y.forEach((v, i) => yv.setInt16(i * 2, v, true)); replace.set(base + 4, packEntry(y));
      replace.set(base + 5, packEntry(sec.lum.slice())); touched.push(sec); continue;
    }
    let n = 0;
    const inf0 = hqrEntryData(E[base]), inf = inf0.slice(); new DataView(inf.buffer).setInt32(8, sec.decors.length, true);
    if (!same(inf, inf0)) { replace.set(base, { size: inf.length, packed: inf, method: 0 }); n++; }
    const e1 = E[base + 1], dob0 = e1 && !e1.empty && !e1.error ? hqrEntryData(e1) : new Uint8Array(0), dob = encodeDecors(sec.decors);
    if (!same(dob, dob0)) { replace.set(base + 1, dob.length ? packEntry(dob) : { empty: true }); n++; }
    const y = new Uint8Array(sec.y.length * 2), yv = new DataView(y.buffer); sec.y.forEach((v, i) => yv.setInt16(i * 2, v, true));
    if (!same(y, hqrEntryData(E[base + 4]))) { replace.set(base + 4, packEntry(y)); n++; }
    const grd = new Uint8Array(32768), gv = new DataView(grd.buffer); sec.grd.forEach((v, i) => gv.setUint32(i * 4, v, true));
    if (!same(grd, hqrEntryData(E[base + 2]))) { replace.set(base + 2, packEntry(grd)); n++; }
    const txd0 = hqrEntryData(E[base + 3]), txd = new Uint8Array(sec.txd.length * 2 + (txd0.length & 1)), tv = new DataView(txd.buffer);
    sec.txd.forEach((v, i) => tv.setUint16(i * 2, v, true)); if (txd0.length & 1 && txd.length === txd0.length) txd[txd.length - 1] = txd0[txd0.length - 1];
    if (!same(txd, txd0)) { replace.set(base + 3, packEntry(txd)); n++; if (txd.length > 5052) warn.push(`section ${sec.cx},${sec.cz}'s texture list is ${txd.length} bytes, past the game's largest (5052)`); }
    if (!same(sec.lum, hqrEntryData(E[base + 5]))) { replace.set(base + 5, packEntry(sec.lum.slice())); n++; }
    if (n) touched.push(sec);
  }
  // the object page, with the textures the builder copied in
  const pg = typeof pageNow === 'function' ? pageNow(isle.name) : null, pg0 = E[2] && hqrEntryData(E[2]);
  if (pg && pg0 && !same(pg, pg0)) replace.set(2, packEntry(pg));
  const out = rebuildHqr(EE, replace), back = parseIsland(parseHqr(out.buffer));
  if (replace.has(2) && !same(back.objTex, pg)) throw new Error('the object page did not read back');
  for (const sec of P.sections) {   // read it back as the game would
    const b = back.sections.find(x => x.id === sec.id);
    if (!b || !b.y.every((v, i) => v === sec.y[i])) throw new Error(`section ${sec.cx},${sec.cz} heights did not read back`);
    if (!b.grd.every((v, i) => v === sec.grd[i]) || !b.lum.every((v, i) => v === sec.lum[i]) || b.txd.length !== sec.txd.length || !b.txd.every((v, i) => v === sec.txd[i]))
      throw new Error(`section ${sec.cx},${sec.cz} ground did not read back`);
    if (b.decors.length !== sec.decors.length || b.decors.some((x, k) => { const d = sec.decors[k]; return x.body !== d.body || x.x !== d.x || x.y !== d.y || x.z !== d.z || x.beta !== d.beta || x.numvar !== d.numvar || x.codeJeu !== d.codeJeu || String(x.box) !== String(d.box); }))
      throw new Error(`section ${sec.cx},${sec.cz} objects did not read back`);
  }
  return { out, touched, entries: replace.size, warn };
}
function saveIle() {
  const isle = state.isleShown; if (!isle) return;
  let res; try { res = buildEditedIle(isle); } catch (err) { status(`Could not save: ${err.message}`, true); return; }
  if (!res.entries) { status(`${isle.name} is the same as the file you opened.`); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([res.out], { type: 'application/octet-stream' }));
  a.download = (isle.ileName || isle.name + '.ILE').split(/[\\/]/).pop(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  isle.unsaved = false;
  status(`Saved ${a.download} with ${res.touched.length} section${res.touched.length === 1 ? '' : 's'} changed (${res.entries} entries rewritten, the rest copied as they were). Keep a copy of your original before you put it in the game folder.${res.warn.length ? ' Note: ' + res.warn.join('; ') + '.' : ''}${kitNote(isle)}`);
}
// pointer handling for the edit tools (left button edits; right-drag turns the view, middle pans)
function isleRay(e) { const r = renderer.domElement.getBoundingClientRect(); pickNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); raycaster.setFromCamera(pickNdc, camera); }
const groundHit = () => (isleLayers.terrain && raycaster.intersectObject(isleLayers.terrain, true)[0]) || null;
// where a piece in hand goes: the ground, or out at sea the water's surface; never under the water (y 0: the sea's top)
const placeHit = () => { const g = groundHit(); if (g) return g; const p = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); return p ? { point: p, sea: true } : null; };
const seaTop = y => Math.max(y, 0);
renderer.domElement.addEventListener('pointerdown', e => {
  if (state.mode !== 'isle' || isleEdit.tool === 'look' || e.button !== 0 || !state.isleShown) return;
  if (isleEdit.tool === 'objects' && gzAxisRecent(e) !== null) return;   // the move gizmo's handle
  if (isleEdit.tool === 'objects' && objEdit && objEdit.on) { objEditClick(e); return; }   // editing a model: a click picks its layer
  const isle = state.isleShown, P = isle.parsed; isleRay(e);
  if (isleEdit.tool === 'objects') {
    if (lightEdit.adding) { lightAddClick(e); return; }   // putting down a light, or making a face glow
    if (isleEdit.adding) { if (kitEdit && kitEdit.open) { kitAddAt(e); return; } const g = placeHit(); if (g) addDecorAt(isle, g.point, e.shiftKey); return; }
    if (kitClick(e)) return;   // kits: placing one, the open one's parts, or one placed on the island
    scenePick(e);   // an object, a light or an actor (its light and look in the same panel)
  } else if (isleEdit.tool === 'sculpt' && !['land', 'area', 'ramp', 'water'].includes(isleEdit.sculpt.mode)) {
    const g = groundHit(); if (!g) return;
    const S0 = isleEdit.sculpt;
    if (S0.mode === 'flatten' && e.altKey) { S0.levelH = Math.round(groundHeight(P, g.point.x, g.point.z)); terrainBarSync(); status(`Level height picked: ${S0.levelH}. Paint to level to it (Alt+click picks another; Esc forgets it).`); return; }
    isleEdit.stroke = { touch: new Map(), target: S0.mode === 'flatten' && S0.levelH !== undefined && S0.levelH !== null ? S0.levelH : groundHeight(P, g.point.x, g.point.z), last: performance.now(), alt: e.altKey };
    sculptDab(g.point.x, g.point.z); renderer.domElement.setPointerCapture(e.pointerId);
  } else if (isleEdit.tool === 'paint') {
    const g = groundHit(); if (!g) return;
    if (e.altKey) { pickLook(g); return; }
    isleEdit.stroke = { touch: new Map(), last: performance.now(), paint: true };
    paintDab(g); renderer.domElement.setPointerCapture(e.pointerId);
  }
});
renderer.domElement.addEventListener('pointerleave', () => paintPreviewHide());
renderer.domElement.addEventListener('pointermove', e => {
  if (isleEdit.tool !== 'paint' || state.mode !== 'isle') paintPreviewHide();
  if (state.mode !== 'isle' || isleEdit.tool === 'look' || !state.isleShown) return;
  const isle = state.isleShown, P = isle.parsed; isleRay(e);
  if (isleEdit.tool === 'objects') {
    const dr = isleEdit.drag;
    if (dr) {
      if (!dr.moved && Math.hypot(e.clientX - dr.x0, e.clientY - dr.y0) < 4) return;
      dr.moved = true; const g = groundHit(); if (!g || !dr.start) return;
      const wx = dr.origin[0] + g.point.x - dr.start.x, wz = dr.origin[2] + g.point.z - dr.start.z, gy = groundHeight(P, wx, wz);
      placeDecor(isle, dr.d, wx, gy === null ? dr.origin[1] : gy + dr.above, wz, dr.touch);
      rebuildIsleBoxes(isle); updateSelHelper(); updateIsleUi();
    } else if (isleEdit.adding) { const g = placeHit(); if (g) showGhost(g.point); }
  } else if (isleEdit.tool === 'sculpt' && !['land', 'area', 'ramp', 'water'].includes(isleEdit.sculpt.mode)) {
    const g = groundHit(); if (!g) { if (isleEdit.ring) isleEdit.ring.visible = false; return; }
    updateRing(g.point.x, g.point.z);
    const st = isleEdit.stroke, now = performance.now();
    if (st && now - st.last >= 40) { st.last = now; sculptDab(g.point.x, g.point.z); }
  } else if (isleEdit.tool === 'paint') {
    const g = groundHit(); if (!g) { if (isleEdit.ring) isleEdit.ring.visible = false; paintPreviewHide(); return; }
    updateRing(g.point.x, g.point.z, Math.max(isleEdit.paint.radius, 0.5)); if (isleEdit.ring) isleEdit.ring.visible = isleEdit.paint.radius > 0;
    if (isleEdit.paint.what !== 'light') paintPreview(g); else paintPreviewHide();
    const hs = sectionAt(P, Math.floor(g.point.x / SECTION), Math.floor(g.point.z / SECTION));
    if (hs !== isleEdit.paint.hoverSec) { isleEdit.paint.hoverSec = hs; updatePaintUi(); }
    const st = isleEdit.stroke, now = performance.now();
    if (st && now - st.last >= 50) { st.last = now; paintDab(g); }
  }
});
renderer.domElement.addEventListener('pointerup', () => {
  const dr = isleEdit.drag, st = isleEdit.stroke; isleEdit.drag = null; isleEdit.stroke = null;
  if (dr && dr.moved) commitIsleEdit(dr.touch, `moved object (model ${dr.d.body})`);
  if (st && st.paint) { const Pn = isleEdit.paint; commitIsleEdit(st.touch, `painted ${Pn.what === 'kind' ? (Pn.kind === 'auto' ? 'the ground (auto)' : Pn.kind) : Pn.what === 'look' ? 'the look' : Pn.what === 'code' ? `ground code ${Pn.code}` : Pn.what === 'step' ? `footstep sound ${Pn.step}` : Pn.what === 'blocked' ? (Pn.blocked ? 'blocked ground' : 'free ground') : `light (${Pn.light})`}`); updatePaintUi(); }
  else if (st) commitIsleEdit(st.touch, `sculpted (${isleEdit.sculpt.mode}, radius ${isleEdit.sculpt.radius})`);
});
document.querySelectorAll('#isleToolSeg button').forEach(b => b.addEventListener('click', () => setIsleTool(b.dataset.tool === 'ground' ? (isleEdit.groundLast || 'sculpt') : b.dataset.tool)));   // (Ground: sculpting or painting, whichever you did last)
document.querySelectorAll('#ipModes button').forEach(b => b.addEventListener('click', () => { isleEdit.sculpt.mode = b.dataset.mode; updateIsleUi(); sculptModeSync(); }));
opt('ipSlope').addEventListener('input', e => { isleEdit.sculpt.slope = +e.target.value; opt('ipSlopeVal').textContent = e.target.value; areaReapply(); areaShow(); });
opt('ipAreaClear').addEventListener('click', () => areaClear());
opt('ipAreaDel').addEventListener('click', () => areaRemove());
opt('isleUndo').addEventListener('click', () => isleUndo(false));
opt('isleRedo').addEventListener('click', () => isleUndo(true));
opt('isleSave').addEventListener('click', saveIle);
opt('ipRadius').addEventListener('input', e => { isleEdit.sculpt.radius = +e.target.value; opt('ipRadiusVal').textContent = e.target.value; });
opt('ipStrength').addEventListener('input', e => { isleEdit.sculpt.strength = +e.target.value; opt('ipStrengthVal').textContent = e.target.value; });
opt('ipFollow').addEventListener('change', e => { isleEdit.sculpt.follow = e.target.checked; });
opt('ipAdd').addEventListener('click', () => { if (isleEdit.adding) { isleEdit.adding = false; removeGhost(); updateIsleUi(); return; } openModelPick(false); });
opt('ipGround').addEventListener('click', groundSelected);
// double-click an object to edit its parts; while editing, double-click off the model to leave (as Done); double-click
// the gizmo's arrows to put the object on the ground under it
renderer.domElement.addEventListener('dblclick', e => {
  if (state.mode !== 'isle' || isleEdit.tool !== 'objects' || !state.isleShown) return;
  if (objEdit && objEdit.on) {
    if (gzAxisRecent() !== null || !objEdit.mesh) return;
    isleRay(e); if (raycaster.intersectObject(objEdit.mesh, true).length) return;
    opt('meDone').click(); return;
  }
  if (typeof kitDblClick === 'function' && kitDblClick(e)) return;
  const d = isleEdit.sel, g = d && isleEdit.groupOf.get(d);
  if (!g || gzAxisRecent() === null) {
    isleRay(e);
    const hit = raycaster.intersectObject(isleLayers.objects, true).find(h => { let o = h.object; while (o && !(o.userData && o.userData.decor)) o = o.parent; return o && o.visible; });
    if (!hit) return;
    let o = hit.object; while (o && !(o.userData && o.userData.decor)) o = o.parent;
    if (isleEdit.sel !== o.userData.decor) { lightEdit.focus = 'object'; selectDecor(o.userData.decor); }
    enterObjEdit(); return;
  }
  const P = state.isleShown.parsed, [wx, wy, wz] = decorWorld(P, d), gy = groundHeight(P, wx, wz);
  if (gy === null) { status('There is no ground under it.', true); return; }
  if (Math.round(gy) === wy) { status('It is already on the ground.'); return; }
  groundSelected(); status(`Put on the ground (it moved ${Math.round(Math.abs(wy - gy))} ${wy > gy ? 'down' : 'up'}). Ctrl+Z takes it back.`);
});
opt('ipDup').addEventListener('click', duplicateSelected);
opt('ipDel').addEventListener('click', deleteSelected);
opt('ipCode').innerHTML = `<option value="0">none</option>` + Object.entries(GROUND_CODES).map(([k, v]) => `<option value="${k}">${k} · ${esc(v)}</option>`).join('');
for (const [id, field] of [['ipModel', 'body'], ['ipX', 'x'], ['ipY', 'y'], ['ipZ', 'z'], ['ipBeta', 'beta'], ['ipCode', 'codeJeu'], ['ipVar', 'numvar']]) opt(id).addEventListener('change', e => {
  const isle = state.isleShown, P = isle && isle.parsed, d = isleEdit.sel, v = Math.round(+e.target.value);
  if (!d || !Number.isFinite(v)) return;
  if (field === 'body' && !isleBody(isle, v)) { status(`${isle.name}.OBL has no model ${v}.`, true); updateIsleUi(); return; }
  editSelected(`changed object ${field === 'body' ? 'model' : field === 'beta' ? 'turn' : field === 'codeJeu' ? 'ground code' : field === 'numvar' ? 'visibility' : field}`, (d0, touch) => {
    const sec = secOfDecor(P, d0);
    if (field === 'x' || field === 'y' || field === 'z') { const w = decorWorld(P, d0); placeDecor(isle, d0, field === 'x' ? sec.cx * SECTION + v : w[0], field === 'y' ? v : w[1], field === 'z' ? sec.cz * SECTION + v : w[2], touch); return; }
    snapSection(touch, sec, 'decors');
    d0[field] = field === 'beta' ? ((v % 4096) + 4096) % 4096 : field === 'numvar' ? Math.max(-32768, Math.min(32767, v)) : v;
    if (field === 'body' || field === 'beta') rebox(isle, d0);
    placeDecorGroup(isleEdit.groupOf.get(d0), sec, d0);
  }, field === 'body');
  updateIsleUi();
});

