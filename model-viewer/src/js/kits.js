/* --- Kits: containers of objects kept in the editor, not in the game's files. A kit is a named set of parts (a model
   and its place and turn in the kit); a model a part changes is the kit's own copy, so the island's .OBL is never
   touched. Kits are placed on an island (in the editor only) and picked, moved, turned, copied and grounded like
   objects; "Open the kit" moves and edits its parts. "Write into the island" turns a placed kit into real objects, or
   into one new model of the .OBL (kitbashing). Kits live in this browser (IndexedDB) and survive reloads; Export
   saves them to a file. Every change is a step of the island's undo. --- */
var kitEdit = { sel: null, open: null, part: null, placing: null, ghost: null, helper: null, groupOf: new Map(), geo: new Map(), clip: null, lastClip: null };
const kitStore = { kits: [], placed: new Map(), models: new Map(), db: null, ready: false };
const kitById = id => kitStore.kits.find(k => k.id === id) || null;
const kitPlaced = isle => { let a = kitStore.placed.get(isle.name); if (!a) kitStore.placed.set(isle.name, a = []); return a; };
const kitUid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const mod4096 = b => ((Math.round(b) % 4096) + 4096) % 4096;
function kitHash(b) { let h = 0x811c9dc5; for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193); } return 'm' + (h >>> 0).toString(16) + '_' + b.length; }
function kitKeepModel(bytes) { const h = kitHash(bytes); if (!kitStore.models.has(h)) kitStore.models.set(h, bytes.slice()); return h; }
// a part's model: the kit's own copy, or the island model it came from
// a model the kit can count on is one the .OBL file has as it is; of anything else (added here, or changed and not saved)
// the kit keeps its own copy, so it never depends on unsaved work
function kitOwnFor(isle, n) { const e = isle.obl && isle.obl[n]; if (!e || e.empty || e.error) return null; const b = oblBytes(isle, n); return e.added || !sameBytes(b, oblOriginal(isle, n)) ? kitKeepModel(b) : null; }
const partBytes = (isle, p) => p.own ? kitStore.models.get(p.own) || null : (isle.obl && isle.obl[p.from] ? oblBytes(isle, p.from) : null);
// the kits as they are now, for undo (models are kept by their hash and never change, so a step holds only this)
// (one island's: its kits and where they stand; a kit made before kits knew their island counts for every island)
const kitState = (isle = state.isleShown) => {
  if (!isle) return JSON.stringify({ kits: kitStore.kits, placed: Object.fromEntries(kitStore.placed) });
  return JSON.stringify({ isle: isle.name, kits: kitStore.kits.filter(k => !k.isle || k.isle === isle.name), placed: kitStore.placed.get(isle.name) || [] });
};
function restoreKitState(s) {
  const j = JSON.parse(s);
  if (j.isle) {   // one island's kits back, the others' left as they are (each kept in its place in the list)
    const mine = k => !k.isle || k.isle === j.isle, back = new Map(j.kits.map(k => [k.id, k])), out = [];
    for (const k of kitStore.kits) { if (!mine(k)) out.push(k); else if (back.has(k.id)) { out.push(back.get(k.id)); back.delete(k.id); } }
    kitStore.kits = out.concat([...back.values()]); kitStore.placed.set(j.isle, j.placed);
  } else { kitStore.kits = j.kits; kitStore.placed = new Map(Object.entries(j.placed)); }
  const isle = state.isleShown, list = isle ? kitPlaced(isle) : [];
  if (kitEdit.sel) kitEdit.sel = list.find(p => p.id === kitEdit.sel.id) || null;
  if (kitEdit.open) kitEdit.open = list.find(p => p.id === kitEdit.open.id) || null;
  if (kitEdit.open && kitEdit.part !== null && !kitPartOf(kitEdit.open, kitEdit.part)) kitEdit.part = null;
  kitSave(); buildKitLayer(); renderKitLib();
}
// one change to the kits, as one undo step
function kitStep(label, fn) {
  const isle = state.isleShown; if (!isle) return;
  const before = kitState(); fn(); const after = kitState(); if (before === after) return;
  const h = isleHist(isle); h.undo.push({ label, kits: { before, after } }); h.redo.length = 0;
  kitSave(); buildKitLayer(); renderKitLib(); updateIsleUi(); status(`${label[0].toUpperCase()}${label.slice(1)} (in the editor only; Ctrl+Z takes it back)`);
}
// kept in this browser: the kits, where they are placed, and their own models
function kitDb() {
  return new Promise((res, rej) => { const r = indexedDB.open('lba2-editor', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function kitLoad() {
  try {
    kitStore.db = await kitDb();
    const v = await new Promise(res => { const q = kitStore.db.transaction('kv').objectStore('kv').get('kits'); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); });
    if (v && Array.isArray(v.kits)) { kitStore.kits = v.kits; kitStore.placed = new Map(Object.entries(v.placed || {})); for (const [h, b] of Object.entries(v.models || {})) kitStore.models.set(h, b); if (Array.isArray(v.tray)) kitStore.tray = v.tray; if (v.pages && typeof v.pages === 'object') kitStore.pages = v.pages; }
    if (diskBoot.apply && diskBoot.file && diskBoot.file.kits) {   // the project on disk is newer: its kitbash and tray
      const K = diskBoot.file.kits, un = b => { const bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
      kitStore.kits = K.kits || []; kitStore.placed = new Map(Object.entries(K.placed || {})); kitStore.models = new Map(Object.entries(K.models || {}).map(([h, b]) => [h, un(b)])); kitStore.tray = K.tray || []; kitStore.pages = K.pages || {};
      kitSave();
    }
  } catch (err) { kitStore.db = null; status('Kits can\'t be kept in this browser (no IndexedDB): use Export to keep them.', true); }
  kitStore.ready = true; if (state.isleShown && kitStore.pages) applyPagePatches(state.isleShown); buildKitLayer(); renderKitLib();
}
let kitSaveTimer = 0;
function kitSave() {
  markDirty(); clearTimeout(kitSaveTimer);
  kitSaveTimer = setTimeout(() => {
    if (!kitStore.db) return;
    const used = {}; for (const k of kitStore.kits) for (const p of k.parts) if (p.own && kitStore.models.has(p.own)) used[p.own] = kitStore.models.get(p.own);
    for (const t of kitStore.tray || []) if (kitStore.models.has(t.own)) used[t.own] = kitStore.models.get(t.own);
    try { kitStore.db.transaction('kv', 'readwrite').objectStore('kv').put({ v: 1, kits: kitStore.kits, placed: Object.fromEntries(kitStore.placed), models: used, tray: (kitStore.tray || []).map(({ id, name, own, isle, faces, lines, textured, emits }) => ({ id, name, own, isle, faces, lines, textured, ...(emits ? { emits } : {}) })), pages: kitStore.pages || {} }, 'kits'); } catch { }
  }, 250);
}
// drawing: each placed kit a group, each part a group in it, as objects are drawn
// where a kit part's glow shines from: the middle of its glowing faces as the part is now (so the light goes with them
// when they are moved in its editor), out along their facing; its own offset (ofs) on top. Kept per model and faces.
const kitEmitCache = new WeakMap();
function kitEmitSpot(body, em) {
  const o = em.ofs || [0, 0, 0], fb = () => [em.at[0] + em.n[0] * EMIT_OUT + o[0], em.at[1] + em.n[1] * EMIT_OUT + o[1], em.at[2] + em.n[2] * EMIT_OUT + o[2]];
  if (!body || !body.polys || !body.world) return fb();
  let M = kitEmitCache.get(body); if (!M) kitEmitCache.set(body, M = new Map());
  const sig = em.polys.join(','); let c = M.get(sig);
  if (!c) {
    const W = body.world; let ax = 0, ay = 0, az = 0, nx = 0, ny = 0, nz = 0, A = 0;
    for (const j of em.polys) { const vs = body.polys[j] && body.polys[j].verts; if (!vs) continue;
      for (let q = 1; q + 1 < vs.length; q++) { const a = vs[0] * 3, b = vs[q] * 3, d = vs[q + 1] * 3;
        const ux = W[b] - W[a], uy = W[b + 1] - W[a + 1], uz = W[b + 2] - W[a + 2], wx = W[d] - W[a], wy = W[d + 1] - W[a + 1], wz = W[d + 2] - W[a + 2];
        const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx, ar = Math.hypot(cx, cy, cz) / 2;
        ax += (W[a] + W[b] + W[d]) / 3 * ar; ay += (W[a + 1] + W[b + 1] + W[d + 1]) / 3 * ar; az += (W[a + 2] + W[b + 2] + W[d + 2]) / 3 * ar; nx += cx; ny += cy; nz += cz; A += ar; } }
    if (A <= 0) c = null;
    else { let l = Math.hypot(nx, ny, nz); if (l < 1e-6) { nx = em.n[0]; ny = em.n[1]; nz = em.n[2]; l = Math.hypot(nx, ny, nz) || 1; }
      let n = [nx / l, ny / l, nz / l]; if (n[0] * em.n[0] + n[1] * em.n[1] + n[2] * em.n[2] < 0) n = n.map(x => -x);   // (the side it was made to shine from)
      c = [ax / A + n[0] * EMIT_OUT, ay / A + n[1] * EMIT_OUT, az / A + n[2] * EMIT_OUT]; }
    M.set(sig, c);
  }
  return c ? [c[0] + o[0], c[1] + o[1], c[2] + o[2]] : fb();
}
function kitPartGeo(isle, p) {
  if (!p.own) return isleBody(isle, p.from);
  if (!kitEdit.geo.has(p.own)) {
    let v = null; try { const b = kitStore.models.get(p.own), body = parseBody(b); v = { body, g: [buildGeometry(body, false), buildGeometry(body, true)] }; } catch { v = null; }
    kitEdit.geo.set(p.own, v);
  }
  return kitEdit.geo.get(p.own);
}
function kitGroup(isle, kit) {
  const g = new THREE.Group();
  for (const p of kit.parts) {
    const bm = kitPartGeo(isle, p); if (!bm) continue;
    const pg = new THREE.Group(); pg.userData.part = p; pg.position.set(p.x, p.y, p.z); pg.quaternion.copy(partQuat(p));
    for (let k = 0; k < 2; k++) if (bm.g[k]) { const m = new THREE.Mesh(bm.g[k], isleObjMat[k]); m.layers.enable(1); pg.add(m); }
    for (const x of extraMeshes(bm, isle.colours && isle.colours.pal)) pg.add(x);
    g.add(pg);
  }
  return g;
}
function buildKitLayer() {
  scheduleGroundShade();
  if (!kitEdit) return;
  if (isleLayers.kits) { islandRoot.remove(isleLayers.kits); isleLayers.kits = null; }
  kitEdit.groupOf = new Map();
  const isle = state.isleShown; renderKitLib(); if (!isle || state.mode !== 'isle' || !isle.parsed) { kitHelper(); return; }
  const root = new THREE.Group();
  for (const pl of kitPlaced(isle)) {
    const kit = kitById(pl.kit); if (!kit) continue;
    const g = kitGroup(isle, kit); g.userData.placement = pl;
    g.position.set(pl.x, pl.y, pl.z); g.quaternion.setFromRotationMatrix(betaMatrix(pl.beta)); g.updateMatrixWorld(true);
    root.add(g); kitEdit.groupOf.set(pl.id, g);
  }
  isleLayers.kits = root; islandRoot.add(root); root.visible = opt('optObjs').checked;
  kitHelper();
  if (objEdit.on && objEdit.src && objEdit.src.kind === 'kit') objEditRefresh();
}
const kitPartOf = (pl, id) => { const kit = pl && kitById(pl.kit); return kit ? kit.parts.find(p => p.id === id) || null : null; };
function kitPartGroup(pl = kitEdit.open, id = kitEdit.part) {
  const g = pl && kitEdit.groupOf.get(pl.id); if (!g || id === null) return null;
  return g.children.find(c => c.userData.part && c.userData.part.id === id) || null;
}
// the boxes: the kit picked; while one is open, the kit (blue) and the part picked (yellow)
function kitHelper() {
  if (kitEdit.helper) { for (const h of kitEdit.helper) { if (h.parent) h.parent.remove(h); h.geometry.dispose(); } }
  kitEdit.helper = [];
  if (!kitEdit || state.mode !== 'isle' || (objEdit && objEdit.on)) return;
  const box = (o, col) => { const h = new THREE.BoxHelper(o, col); h.renderOrder = 20; h.material.depthTest = false; h.material.transparent = true; islandRoot.add(h); kitEdit.helper.push(h); };
  if (kitEdit.open) { const g = kitEdit.groupOf.get(kitEdit.open.id); if (g && g.children.length) box(g, 0x7fd6ff); const pg = kitPartGroup(); if (pg) box(pg, 0xffd060); }
  else if (kitEdit.sel) { const g = kitEdit.groupOf.get(kitEdit.sel.id); if (g && g.children.length) box(g, 0xffd060); }
}
function selectKit(pl) {
  if (pl && msel && (msel.objs.size || msel.lights.size || msel.group)) mselClear(true);
  kitEdit.sel = pl; if (pl) { isleEdit.sel = null; updateSelHelper(); if (lightEdit.on) lightEdit.sel = null; }
  kitHelper(); updateIsleUi();
}
// the parts' places in world space, and back
const kitMat = pl => new THREE.Matrix4().makeTranslation(pl.x, pl.y, pl.z).multiply(betaMatrix(pl.beta));
const kitToLocal = (pl, w) => w.clone().applyMatrix4(kitMat(pl).invert());
const kitToWorld = (pl, v) => v.clone().applyMatrix4(kitMat(pl));
function newKit(isle, name) {
  const used = new Set(kitStore.kits.map(k => k.name)); let i = 1; while (used.has(`Kit ${i}`)) i++;
  const kit = { id: kitUid(), name: name || `Kit ${i}`, isle: isle.name, parts: [], next: 1 }; kitStore.kits.push(kit); return kit;
}
// the object picked goes into a kit (a new one, placed where the object stood, or one already placed: the nearest)
// a copy of the picked island object into a kitbash (the chosen one, or a new one): the kitbash is for making new things
// out of old ones, so the original stays in the island as it was. The copy comes on the mouse, as the builder's tray parts
// do: click where it goes (Shift+click: another, and another), Esc stops
function putInKit(target) {
  const isle = state.isleShown, P = isle && isle.parsed, d = isleEdit.sel; if (!d) return;
  const bm = isleBody(isle, d.body); if (!bm || !bm.body) return;
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  if (objEdit && objEdit.on) exitObjEdit();
  trayStopPlacing(); kitStopPlacing(); isleEdit.adding = false; kitEdit.bar = null;
  const g = new THREE.Group();
  for (let k = 0; k < 2; k++) { const geo = buildGeometry(bm.body, k === 1); if (geo) g.add(new THREE.Mesh(geo, isleObjMat[k])); }
  for (const x of extraMeshes({ body: bm.body }, isle.colours.pal)) g.add(x);
  g.quaternion.setFromRotationMatrix(betaMatrix(d.beta)); g.visible = false; islandRoot.add(g);
  kitEdit.placingPart = 'copy'; kitEdit.partGhost = g;
  kitEdit.placingCopy = { body: d.body, beta: d.beta, own: kitOwnFor(isle, d.body), keep: { codeJeu: d.codeJeu, numvar: d.numvar, raw: d.raw ? Array.from(d.raw) : null }, target };
  status(`Click where the copy of model ${d.body} goes (the original stays). Shift+click places another; Esc stops.`);
}
// the click: into the open kitbash, else the chosen one (its nearest placement), else a new one there
function copyPlaceClick(e) {
  const isle = state.isleShown, c = kitEdit.placingCopy; if (!isle || !c) { trayStopPlacing(); return; }
  const s = surfacePoint(); if (!s) return;
  const p = { x: Math.round(s.p.x), y: Math.round(s.p.y), z: Math.round(s.p.z) };
  let pl = kitEdit.open || null, kit = pl ? kitById(pl.kit) : (c.target && c.target !== 'new' ? kitById(c.target) : null);
  kitStep(`copied model ${c.body} into a kitbash`, () => {
    if (!kit) { kit = newKit(isle); c.target = kit.id; }   // (Shift+click: the next ones go in the same kitbash)
    if (!pl) pl = kitPlaced(isle).filter(x => x.kit === kit.id).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0] || null;
    if (!pl) { pl = { id: kitUid(), kit: kit.id, x: p.x, y: p.y, z: p.z, beta: 0 }; kitPlaced(isle).push(pl); }
    const v = kitToLocal(pl, new THREE.Vector3(p.x, p.y, p.z));
    kit.parts.push({ id: kit.next++, from: c.body, own: c.own, x: Math.round(v.x), y: Math.round(v.y), z: Math.round(v.z), beta: mod4096(c.beta - pl.beta), keep: JSON.parse(JSON.stringify(c.keep)) });
  });
  if (!e.shiftKey) { trayStopPlacing(); if (!kitEdit.open) selectKit(pl); }
  status(`A copy of model ${c.body} is in kitbash "${kit.name}" (${kit.parts.length} part${kit.parts.length === 1 ? '' : 's'}); the original stays in the island.${e.shiftKey ? ' Click for another; Esc stops.' : ' Ctrl+Z takes it back.'}`);
}
// moving a placed kit, or a part of the open one: the gizmo, the keys, the ground
function kitTarget() {
  if (kitEdit.open) { const p = kitPartOf(kitEdit.open, kitEdit.part); return p ? { kind: 'part', o: p, pl: kitEdit.open } : null; }
  return kitEdit.sel ? { kind: 'kit', o: kitEdit.sel, pl: kitEdit.sel } : null;
}
function kitRefreshPlaces() {   // after a move: the groups take their new places (no rebuild)
  for (const [id, g] of kitEdit.groupOf) {
    const pl = g.userData.placement; g.position.set(pl.x, pl.y, pl.z); g.quaternion.setFromRotationMatrix(betaMatrix(pl.beta));
    for (const pg of g.children) { const p = pg.userData.part; if (p) { pg.position.set(p.x, p.y, p.z); pg.quaternion.setFromRotationMatrix(betaMatrix(p.beta)); } }
    g.updateMatrixWorld(true);
  }
  kitHelper();
}
function kitNudge(dw, dbeta) {
  const t = kitTarget(); if (!t) return;
  kitStep(dbeta ? (t.kind === 'kit' ? 'turned a kit' : 'turned a part of the kit') : (t.kind === 'kit' ? 'moved a kit' : 'moved a part of the kit'), () => {
    if (dbeta && t.kind === 'part' && t.o.q) { t.o.q = new THREE.Quaternion().setFromRotationMatrix(betaMatrix(dbeta)).multiply(partQuat(t.o)).toArray(); return; }
    if (dbeta) { t.o.beta = mod4096(t.o.beta + dbeta); return; }
    const d = t.kind === 'kit' ? dw : dw.clone().applyMatrix4(betaMatrix(t.pl.beta).invert());
    t.o.x = Math.round(t.o.x + d.x); t.o.y = Math.round(t.o.y + d.y); t.o.z = Math.round(t.o.z + d.z);
  });
}
function kitGround() {
  const t = kitTarget(), isle = state.isleShown; if (!t || !isle) return false;
  const w = t.kind === 'kit' ? new THREE.Vector3(t.o.x, t.o.y, t.o.z) : kitToWorld(t.pl, new THREE.Vector3(t.o.x, t.o.y, t.o.z));
  const gy = groundHeight(isle.parsed, w.x, w.z); if (gy === null) { status('There is no ground under it.', true); return true; }
  if (Math.round(gy) === Math.round(w.y)) { status('It is already on the ground.'); return true; }
  kitStep(t.kind === 'kit' ? 'put a kit on the ground' : 'put a part on the ground', () => { t.o.y = Math.round(t.kind === 'kit' ? gy : gy - t.pl.y); });
  return true;
}
function kitDragStart() { const t = kitTarget(); gz.kitT = t; gz.kitBefore = kitState(); gz.kit0 = t ? { x: t.o.x, y: t.o.y, z: t.o.z, beta: t.o.beta, q: t.kind === 'part' ? partQuat(t.o) : null } : null; }
function kitDragMove(grid, s) {
  const t = gz.kitT; if (!t || !gz.kit0) return;
  const p = gizmoPivot.position;
  if (gz.turning && t.kind === 'part') {   // any axis: the gizmo's turn (world) brought into the kit's space, on top of where it was
    const Qk = new THREE.Quaternion().setFromRotationMatrix(betaMatrix(t.pl.beta)), D = gizmoPivot.quaternion.clone();
    const q = Qk.clone().invert().multiply(D).multiply(Qk).multiply(gz.kit0.q);
    if (grid) { const e = new THREE.Euler().setFromQuaternion(q, 'YXZ'), st = Math.PI / 8; e.set(Math.round(e.x / st) * st, Math.round(e.y / st) * st, Math.round(e.z / st) * st, 'YXZ'); q.setFromEuler(e); }
    t.o.q = q.toArray().map(v => +v.toFixed(6));
  } else if (gz.turning) {
    const q = gizmoPivot.quaternion, yaw = 2 * Math.atan2(q.y, q.w);
    let db = turnBeta(Math.round(yaw / (2 * Math.PI) * 4096)); if (grid) db = Math.round(db / 512) * 512;
    t.o.beta = mod4096(gz.kit0.beta + db);
  } else {
    if (gz.shift && gz.start && !gz.fined) p.lerpVectors(gz.start, p.clone(), 0.1);
    gz.fined = false;
    if (t.kind === 'kit') {
      if (grid) p.set(Math.round(p.x / s) * s, Math.round(p.y / s) * s, Math.round(p.z / s) * s);
      t.o.x = Math.round(p.x); t.o.y = Math.round(p.y); t.o.z = Math.round(p.z);
    } else {
      const v = kitToLocal(t.pl, p); if (grid) v.set(Math.round(v.x / s) * s, Math.round(v.y / s) * s, Math.round(v.z / s) * s);
      t.o.x = Math.round(v.x); t.o.y = Math.round(v.y); t.o.z = Math.round(v.z);
    }
  }
  kitRefreshPlaces();
}
function kitDragEnd() {
  const before = gz.kitBefore, t = gz.kitT; gz.kitBefore = null; gz.kitT = null;
  if (!before || !t) return;
  const after = kitState(); if (after === before) return;
  const isle = state.isleShown, h = isleHist(isle), label = `${gz.turning ? 'turned' : 'moved'} ${t.kind === 'kit' ? 'a kit' : 'a part of the kit'}`;
  h.undo.push({ label, kits: { before, after } }); h.redo.length = 0; kitSave(); renderKitLib(); updateIsleUi(); status(`${label[0].toUpperCase()}${label.slice(1)} (Ctrl+Z takes it back)`);
}
// opening a kit: its parts are picked, moved, turned, added, removed, and their models edited (the kit's own copies)
function openKit(pl) {
  if (!pl) return;
  if (objEdit.on) exitObjEdit();
  kitEdit.open = pl; kitEdit.sel = pl; kitEdit.part = null; isleEdit.sel = null; updateSelHelper();
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  kitHelper(); updateIsleUi(); renderKitLib();
  const kit = kitById(pl.kit);
  status(`Kitbash "${kit.name}" is open: click a part to pick it; Ctrl+V adds an object you copied (under the mouse). Done or Esc closes it.`);
}
function closeKit() {
  if (kitEdit.bar) barStop();
  if (objEdit.on && objEdit.src && objEdit.src.kind === 'kit') exitObjEdit();
  kitEdit.open = null; kitEdit.part = null; kitHelper(); updateIsleUi(); renderKitLib();
}
function kitLeaveTool() { if (!kitEdit) return; if (kitEdit.open) closeKit(); kitEdit.sel = null; kitStopPlacing(); kitHelper(); }
// a part's model edited: the kit's own copy (the island's .OBL is left alone)
function kitPartSrc(isle, plId, id) {
  const pl = () => kitPlaced(isle).find(x => x.id === plId) || null, part = () => kitPartOf(pl(), id);
  const p0 = part(), kit = kitById(pl().kit);
  return { kind: 'kit', plId, partId: id, n: -1, title: `Part ${id}`, file: p0.from < 0 ? `Kit "${kit.name}" · ${p0.name || 'a part from the tray'} (the kit's own model)` : `Kit "${kit.name}" · from ${isle.name}.OBL #${p0.from}${p0.own ? ' (its own copy)' : ''}`,
    note: 'Only this part changes: the kit keeps its own copy of the model; the island\'s .OBL stays as it is.',
    bytes: () => { const p = part(); return p ? partBytes(isle, p) : new Uint8Array(0); },
    original: () => { const p = part(); return p && p.from >= 0 ? oblOriginal(isle, p.from) : null; },
    instance: () => (state.isleShown === isle && kitEdit.open && kitEdit.open.id === plId) ? kitPartGroup(kitEdit.open, id) : null,
    copies: () => 1,
    commit: (before, after, label) => { kitStep(label, () => { const p = part(); if (p) p.own = sameBytes(after, isle.obl && isle.obl[p.from] ? oblBytes(isle, p.from) : null) ? null : kitKeepModel(after); }); objEditRefresh(); } };
}
function editKitPart() {
  const isle = state.isleShown, pl = kitEdit.open, p = kitPartOf(pl, kitEdit.part); if (!isle || !p) return;
  if (!partBytes(isle, p)) { status(`Model ${p.from} isn't in ${isle.name}.OBL.`, true); return; }
  startObjEdit(kitPartSrc(isle, pl.id, p.id), null);
  updateIsleUi();   // its model editor in the panel (it stayed blank)
}
function removeKitPart() {
  const pl = kitEdit.open, id = kitEdit.part; if (!pl || id === null) return;
  kitStep('removed a part from the kit', () => { const kit = kitById(pl.kit); kit.parts = kit.parts.filter(p => p.id !== id); });
  kitEdit.part = null; kitHelper(); updateIsleUi();
}
// a part added to the open kit at a world point (a model by number, an object you copied, or a part you copied)
function addKitPart(w, from, own, beta, keep, qw, name) {
  const pl = kitEdit.open; if (!pl) return;
  const v = kitToLocal(pl, w); let id = null;
  kitStep(name ? `added "${name}" to the kit` : `added model ${from} to the kit`, () => {
    const kit = kitById(pl.kit); id = kit.next++;
    kit.parts.push({ id, from, own: own || kitOwnFor(state.isleShown, from), x: Math.round(v.x), y: Math.round(v.y), z: Math.round(v.z), beta: mod4096((beta || 0) - pl.beta), keep: keep || null,
      ...(name ? { name } : {}), ...(qw ? { q: new THREE.Quaternion().setFromRotationMatrix(betaMatrix(pl.beta)).invert().multiply(new THREE.Quaternion(...qw)).toArray() } : {}) });
  });
  kitEdit.part = id; kitHelper(); updateIsleUi();
}
function kitMousePoint() {
  if (mouseAt.x === null) return null;
  isleRay({ clientX: mouseAt.x, clientY: mouseAt.y });
  const hit = raycaster.intersectObjects([isleLayers.kits, isleLayers.objects, isleLayers.terrain].filter(Boolean), true)[0];
  if (!hit) return null;
  const p = hit.point.clone(); if (moveCfg.grid) { p.x = Math.round(p.x / moveCfg.size) * moveCfg.size; p.z = Math.round(p.z / moveCfg.size) * moveCfg.size; }
  return p;
}
function kitPaste() {
  const w = kitMousePoint(); if (!w) { status('Point at where it should go, then Ctrl+V.', true); return; }
  const isle = state.isleShown;
  if (kitEdit.open) {
    if (kitEdit.lastClip === 'part' && kitEdit.clip && kitEdit.clip.part) { const c = kitEdit.clip.part; addKitPart(w, c.from, c.own, c.beta, c.keep, c.qw, c.name); return; }
    if (objClip) { const d = objClip.d; addKitPart(w, d.body, null, d.beta, { codeJeu: d.codeJeu, numvar: d.numvar, raw: d.raw ? Array.from(d.raw) : null }); return; }
    return;
  }
  const c = kitEdit.clip; if (!c || !c.kit || !kitById(c.kit)) return;
  const gy = groundHeight(isle.parsed, w.x, w.z); let pl = null;
  kitStep(`pasted kit "${kitById(c.kit).name}"`, () => { pl = { id: kitUid(), kit: c.kit, x: Math.round(w.x), y: Math.round((gy ?? w.y) + c.above), z: Math.round(w.z), beta: c.beta }; kitPlaced(isle).push(pl); });
  if (pl) selectKit(kitPlaced(isle).find(x => x.id === pl.id));
}
function kitCopy() {
  const isle = state.isleShown;
  if (kitEdit.open) {
    const p = kitPartOf(kitEdit.open, kitEdit.part); if (!p) return false;
    kitEdit.clip = { part: { from: p.from, own: p.own, beta: mod4096(p.beta + kitEdit.open.beta), keep: p.keep, name: p.name, qw: p.q ? new THREE.Quaternion().setFromRotationMatrix(betaMatrix(kitEdit.open.beta)).multiply(partQuat(p)).toArray() : null } }; kitEdit.lastClip = 'part';
    status('Copied the part. Ctrl+V adds it to the open kit under the mouse.'); return true;
  }
  const pl = kitEdit.sel; if (!pl) return false;
  const gy = groundHeight(isle.parsed, pl.x, pl.z);
  kitEdit.clip = { kit: pl.kit, above: gy === null ? 0 : pl.y - gy, beta: pl.beta }; kitEdit.lastClip = 'kit';
  status(`Copied kit "${kitById(pl.kit).name}". Ctrl+V places another under the mouse.`); return true;
}
// placing a kit from the library: it follows the mouse; a click puts it down
function kitStartPlacing(id) {
  const isle = state.isleShown, kit = kitById(id); if (!isle || !kit) return;
  if (kit.isle !== isle.name) { status(`"${kit.name}" was made on ${kit.isle}: its models are that island's.`, true); return; }
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  if (kitEdit.open) closeKit();
  kitStopPlacing(); kitEdit.placing = id;
  const g = kitGroup(isle, kit); g.traverse(o => { if (o.isMesh) o.layers.disable(1); }); g.visible = false; islandRoot.add(g); kitEdit.ghost = g;
  status(`Click where kit "${kit.name}" goes (Esc stops).`); renderKitLib();
}
function kitStopPlacing() { if (kitEdit.ghost) { if (kitEdit.ghost.parent) kitEdit.ghost.parent.remove(kitEdit.ghost); kitEdit.ghost = null; } if (kitEdit.placing) { kitEdit.placing = null; renderKitLib(); } }
function kitPlacePoint(point) {
  const isle = state.isleShown, p = point.clone(); if (moveCfg.grid) { p.x = Math.round(p.x / moveCfg.size) * moveCfg.size; p.z = Math.round(p.z / moveCfg.size) * moveCfg.size; }
  const gy = groundHeight(isle.parsed, p.x, p.z); p.y = seaTop(gy ?? p.y); return p;
}
renderer.domElement.addEventListener('pointermove', e => {
  if (!kitEdit.placing || !kitEdit.ghost || state.mode !== 'isle') return;
  isleRay(e); const g = placeHit(); if (!g) { kitEdit.ghost.visible = false; return; }
  kitEdit.ghost.position.copy(kitPlacePoint(g.point)); kitEdit.ghost.quaternion.setFromRotationMatrix(betaMatrix(placeBeta())); kitEdit.ghost.visible = true;
});
// clicks with the Objects tool: placing, the open kit's parts, or a kit placed on the island (the nearest thing wins)
function kitClick(e) {
  const isle = state.isleShown;
  if (kitEdit.placingPart) { trayPlaceClick(e); return true; }
  if (kitEdit.bar && kitEdit.open) { barClick(e); return true; }
  if (kitEdit.placing) {
    const g = placeHit(); if (!g) return true;
    const id = kitEdit.placing, p = kitPlacePoint(g.point); let pl = null;
    kitStep(`placed kit "${kitById(id).name}"`, () => { pl = { id: kitUid(), kit: id, x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), beta: placeBeta() }; kitPlaced(isle).push(pl); });
    if (!e.shiftKey) kitStopPlacing();
    if (pl) selectKit(kitPlaced(isle).find(x => x.id === pl.id));
    return true;
  }
  if (kitEdit.open) {
    const g = kitEdit.groupOf.get(kitEdit.open.id); if (!g) { closeKit(); return false; }
    const hit = raycaster.intersectObject(g, true)[0]; let o = hit && hit.object; while (o && !o.userData.part) o = o.parent;
    kitEdit.part = o ? o.userData.part.id : null; kitHelper(); updateIsleUi(); return true;
  }
  const kh = isleLayers.kits && isleLayers.kits.visible ? raycaster.intersectObject(isleLayers.kits, true)[0] : null;
  if (!kh) { if (kitEdit.sel) selectKit(null); return false; }
  const oh = isleLayers.objects && isleLayers.objects.visible ? raycaster.intersectObject(isleLayers.objects, true)[0] : null;
  if (oh && oh.distance < kh.distance) { if (kitEdit.sel) selectKit(null); return false; }
  let o = kh.object; while (o && !o.userData.placement) o = o.parent;
  if (!o) return false;
  selectKit(o.userData.placement); return true;
}
// the kitbash part under the ray, when nothing of the island stands nearer: its placement, the part, the hit
function kitRayHit() {
  const kh = isleLayers.kits && isleLayers.kits.visible ? raycaster.intersectObject(isleLayers.kits, true)[0] : null; if (!kh) return null;
  const oh = isleLayers.objects && isleLayers.objects.visible ? raycaster.intersectObject(isleLayers.objects, true).find(h => { let o = h.object; while (o && !(o.userData && o.userData.decor)) o = o.parent; return o && o.visible; }) : null;
  if (oh && oh.distance < kh.distance) return null;
  let o = kh.object, part = null; while (o && !o.userData.placement) { if (!part && o.userData.part) part = o.userData.part; o = o.parent; }
  return o ? { pl: o.userData.placement, part, hit: kh } : null;
}
// open the kitbash and edit that part's model there: its looks, glass, glows (a glow lights the place)
function kitEditPartAt(k) {
  if (!kitEdit.open || kitEdit.open.id !== k.pl.id) openKit(k.pl);
  kitEdit.part = k.part.id; kitHelper(); updateIsleUi(); editKitPart();
}
function kitDblClick(e) {
  if (gzAxisRecent() !== null && (kitEdit.sel || kitEdit.open)) return kitGround();   // on its arrows: down to the ground, as objects
  isleRay(e); const k = kitRayHit(); if (k && k.part) { kitEditPartAt(k); return true; }   // on a part: edit it, as an object opens
  if (!kitEdit.sel && !kitEdit.open) return false;
  const t = kitTarget(); if (!t) return false;
  let on = gzAxis() !== null;
  if (!on) { isleRay(e); const g = t.kind === 'kit' ? kitEdit.groupOf.get(t.o.id) : kitPartGroup(); on = !!g && raycaster.intersectObject(g, true).length > 0; }
  return on ? kitGround() : false;
}
// keys: as for objects (arrows as the view faces, PageUp/PageDown, Z/X turn, G ground, Delete), Enter opens, Esc closes
function kitKey(e) {
  if (!kitEdit || state.mode !== 'isle' || isleEdit.tool !== 'objects' || (objEdit && objEdit.on)) return false;
  const k = e.key.toLowerCase(), sh = e.shiftKey, ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && k === 'c') { if (kitCopy()) { e.preventDefault(); return true; } if (isleEdit.sel) kitEdit.lastClip = 'obj'; return false; }
  if (ctrl && k === 'v') {
    if (kitEdit.open || (kitEdit.lastClip === 'kit' && kitEdit.clip && kitEdit.clip.kit)) { e.preventDefault(); kitPaste(); return true; }
    return false;
  }
  if (ctrl || e.altKey) return false;
  if (k === 'escape') {
    if (kitEdit.placingPart) { trayStopPlacing(); status('Stopped placing.'); e.preventDefault(); return true; }
    if (kitEdit.bar) { barStop(); status('No bar.'); e.preventDefault(); return true; }
    if (kitEdit.placing) { kitStopPlacing(); status('Stopped placing.'); e.preventDefault(); return true; }
    if (isleEdit.adding) { isleEdit.adding = false; removeGhost(); updateIsleUi(); e.preventDefault(); return true; }
    if (kitEdit.open) { e.preventDefault(); if (kitEdit.part !== null) { kitEdit.part = null; kitHelper(); updateIsleUi(); } else closeKit(); return true; }
    if (kitEdit.sel) { e.preventDefault(); selectKit(null); return true; }
    return false;
  }
  if (!kitEdit.open && !kitEdit.sel) return false;
  if (k === 'enter' && kitEdit.sel && !kitEdit.open) { e.preventDefault(); openKit(kitEdit.sel); return true; }
  const t = kitTarget(); if (!t) return false;
  if (k === 't') { e.preventDefault(); setGizmoMode(moveCfg.mode === 'turn' ? 'move' : 'turn'); return true; }
  if (k === 'g') { e.preventDefault(); kitGround(); return true; }
  if (k === 'delete' || k === 'backspace') {
    e.preventDefault();
    if (t.kind === 'part') removeKitPart(); else { const pl = t.o; kitStep('took a kit off the island (it stays in the kits list)', () => { const a = kitPlaced(state.isleShown); a.splice(a.findIndex(x => x.id === pl.id), 1); }); selectKit(null); }
    return true;
  }
  const step = sh ? 512 : 64, turn = sh ? 1024 : 128, { F, R } = viewAxes();
  const mv = { arrowleft: [-R[0] * step, 0, -R[1] * step], arrowright: [R[0] * step, 0, R[1] * step], arrowup: [F[0] * step, 0, F[1] * step], arrowdown: [-F[0] * step, 0, -F[1] * step], pageup: [0, sh ? 256 : 32, 0], pagedown: [0, sh ? -256 : -32, 0] }[k];
  if (mv) { e.preventDefault(); kitNudge(new THREE.Vector3(...mv), 0); return true; }
  if (k === 'z' || k === 'x' || ((k === 'q' || k === 'e') && !wasd.on)) { e.preventDefault(); kitNudge(null, k === 'z' || k === 'q' ? turnBeta(turn) : -turnBeta(turn)); return true; }
  return false;
}
// writing a placed kit into the island: its parts as objects, or all of it as one new model
function oblForKitModel(isle, bytes, adds) {
  const h = kitHash(bytes); isle.kitObl = isle.kitObl || new Map();
  const n0 = isle.kitObl.get(h); if (n0 !== undefined && isle.obl[n0] && sameBytes(hqrEntryData(isle.obl[n0]), bytes)) return n0;
  const same = isle.obl.findIndex(e => e && !e.empty && !e.error && (e.data ? e.data.length : e.size) === bytes.length && sameBytes(hqrEntryData(e), bytes));   // the .OBL has it already
  if (same >= 0) { isle.kitObl.set(h, same); return same; }
  const nn = isle.obl.length, entry = { index: nn, added: true, data: bytes.slice(), size: bytes.length, method: 2 };
  isle.obl.push(entry); (isle.oblDirty || (isle.oblDirty = new Set())).add(nn); adds.push({ n: nn, entry }); isle.kitObl.set(h, nn);
  return nn;
}
function writeKit(pl, asOne) {
  const isle = state.isleShown, P = isle.parsed, kit = kitById(pl.kit); if (!kit || !kit.parts.length) { status('The kit is empty.', true); return; }
  if (!isle.obl) { status(`Open ${isle.name}.OBL (models) too.`, true); return; }
  const before = kitState(), touch = new Map(), adds = [], made = [];
  const madeBy = new Map();
  const put = (w, body, beta, keep, part) => {
    const sec = sectionAt(P, Math.floor(w.x / SECTION), Math.floor(w.z / SECTION)); if (!sec) return false;
    snapSection(touch, sec, 'decors');
    const d = { index: sec.decors.length, body, x: Math.round(w.x - sec.cx * SECTION), y: Math.round(w.y), z: Math.round(w.z - sec.cz * SECTION),
      codeJeu: keep ? keep.codeJeu || 0 : 0, beta: mod4096(beta), numvar: keep ? keep.numvar || 0 : 0, box: [0, 0, 0, 0, 0, 0], raw: keep && keep.raw ? keep.raw.slice() : null };
    sec.decors.push(d); rebox(isle, d); made.push(d); if (part) madeBy.set(d, part); return true;
  };
  let skipped = 0, label;
  if (asOne) {
    let merged;
    try { merged = mergeKitModel(isle, kit); } catch (err) { status(`Can't make it one model: ${err.message}. "As objects" still works.`, true); return; }
    const n = oblForKitModel(isle, merged, adds);
    if (!put(new THREE.Vector3(pl.x, pl.y, pl.z), n, pl.beta, null)) { status('There is no ground section there: objects belong to a section.', true); return; }
    label = `wrote kit "${kit.name}" into the island as one model (${n})`;
  } else {
    for (const p of kit.parts) {
      const b = partBytes(isle, p); if (!b) { skipped++; continue; }
      if (tilted(p)) {   // turned on X or Z: the turn goes into a model of its own (objects turn only around Y)
        let tb; try { tb = mergeKitModel(isle, { parts: [{ ...p, x: 0, y: 0, z: 0 }] }); } catch { skipped++; continue; }
        if (!put(kitToWorld(pl, new THREE.Vector3(p.x, p.y, p.z)), oblForKitModel(isle, tb, adds), pl.beta, p.keep, p)) skipped++;
        continue;
      }
      const yaw = p.q ? Math.round(new THREE.Euler().setFromQuaternion(partQuat(p), 'YXZ').y / (2 * Math.PI) * 4096) : p.beta;
      const n = p.own ? oblForKitModel(isle, b, adds) : p.from;
      if (!put(kitToWorld(pl, new THREE.Vector3(p.x, p.y, p.z)), n, pl.beta + (p.q ? turnBeta(yaw) : yaw), p.keep, p)) skipped++;
    }
    label = `wrote kit "${kit.name}" into the island as ${made.length} object${made.length === 1 ? '' : 's'}`;
  }
  const list = kitPlaced(isle); list.splice(list.findIndex(x => x.id === pl.id), 1);
  kitEdit.sel = null; if (kitEdit.open && kitEdit.open.id === pl.id) closeKit();
  const h = isleHist(isle), steps = [];
  for (const [sec, b] of touch) { steps.push({ sec, before: b, after: { decors: sec.decors.map(cloneDecor) } }); h.dirty.add(sec); }
  h.undo.push({ label, list: steps, kits: { before, after: kitState() }, oblAdds: adds }); h.redo.length = 0; isle.unsaved = true;
  kitCarryLooks(isle, kit, asOne, made, madeBy);
  buildIsleObjects(isle); kitSave(); buildKitLayer(); renderKitLib();
  if (made.length === 1) selectDecor(made[0]); else updateIsleUi();
  status(`${label[0].toUpperCase()}${label.slice(1)}${skipped ? ` (${skipped} part${skipped === 1 ? '' : 's'} had no ground section under ${skipped === 1 ? 'it' : 'them'})` : ''}${adds.length ? `; ${adds.length} new model${adds.length === 1 ? '' : 's'} in the .OBL` : ''}. Save the .ILE${adds.length ? ' and the .OBL' : ''} to keep it; the kit stays in the list. Ctrl+Z takes it back.`);
}
// every part as one model: points turned and moved into the kit's space, one group, faces, lines and spheres renumbered
function mergeKitModel(isle, kit) {
  const parts = kit.parts.map(p => ({ p, bytes: partBytes(isle, p) })).filter(x => x.bytes);
  if (!parts.length) throw new Error('no part has a model');
  const X = parts.map(({ p, bytes }) => ({ p, B: bodyParts(bytes), body: parseBody(bytes) }));
  const totalN = X.reduce((s, x) => s + x.B.points.length / 4, 0), totalF = X.reduce((s, x) => s + x.B.polys.length + x.B.lines.length / 4 + x.B.spheres.length / 4, 0);
  if (totalN > MAX_BODY_POINTS) throw new Error(`it would have ${totalN} points; the game draws at most ${MAX_BODY_POINTS} per model`);
  if (totalF > MAX_BODY_POLYS) throw new Error(`it would have ${totalF} faces, lines and spheres; the game draws at most ${MAX_BODY_POLYS} per model`);
  const pts = new Int16Array(totalN * 4), nrm = new Int16Array(totalN * 4), nfs = [], polys = [], lines = [], spheres = [], tex = [];
  const bb = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity], v = new THREE.Vector3();
  const c16 = (x, what) => { const r = Math.round(x); if (r < -32768 || r > 32767) throw new Error(`a part is too far from the kit's middle (${what})`); return r; };
  let pOff = 0, nfOff = 0, tOff = 0, info = 16, totalNF = X.reduce((s, x) => s + x.B.normFaces.length / 4, 0);
  const texWord = t => (t & 0x4000) ? ((t & 0x8000) ? 7 : 3) : ((t & 0xff) <= 7 ? -1 : ((t & 0x8000) ? 14 : 3));
  X.forEach(({ p, B, body }, pi) => {
    const M = partMat(p), R = new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(M), N = B.points.length / 4;
    info |= B.info & (1024 | 512);   // transparent, no-sort
    for (let i = 0; i < N; i++) {
      v.set(body.world[i * 3], body.world[i * 3 + 1], body.world[i * 3 + 2]).applyMatrix4(R);
      pts[(pOff + i) * 4] = c16(v.x, 'x'); pts[(pOff + i) * 4 + 1] = c16(v.y, 'y'); pts[(pOff + i) * 4 + 2] = c16(v.z, 'z');
      if (i < B.normals.length / 4) {
        v.set(B.normals[i * 4], B.normals[i * 4 + 1], B.normals[i * 4 + 2]).applyMatrix4(M);
        nrm.set([Math.round(v.x), Math.round(v.y), Math.round(v.z), B.normals[i * 4 + 3]], (pOff + i) * 4);
      }
    }
    // its box, turned and moved (the artists' margins kept)
    const b = body.header.bbox;
    for (const x of [b[0], b[1]]) for (const y of [b[2], b[3]]) for (const z of [b[4], b[5]]) {
      v.set(x, y, z).applyMatrix4(R); bb[0] = Math.min(bb[0], v.x); bb[1] = Math.max(bb[1], v.x); bb[2] = Math.min(bb[2], v.y); bb[3] = Math.max(bb[3], v.y); bb[4] = Math.min(bb[4], v.z); bb[5] = Math.max(bb[5], v.z);
    }
    for (let i = 0; i < B.normFaces.length / 4; i++) { v.set(B.normFaces[i * 4], B.normFaces[i * 4 + 1], B.normFaces[i * 4 + 2]).applyMatrix4(M); nfs.push(Math.round(v.x), Math.round(v.y), Math.round(v.z), B.normFaces[i * 4 + 3]); }
    for (const q of B.polys) {
      const w = q.words.slice(), nv = (q.type & 0x8000) ? 4 : 3;
      for (let k = 0; k < nv; k++) w[k] += pOff;
      w[5] = w[5] < N ? w[5] + pOff : w[5] - N + totalN + nfOff;
      const tw = texWord(q.type); if (tw >= 0) w[tw] += tOff;
      polys.push({ type: q.type, words: w, blk: pi + ':' + q.blk });
    }
    for (let i = 0; i < B.lines.length / 4; i++) lines.push(B.lines[i * 4], B.lines[i * 4 + 1], B.lines[i * 4 + 2] + pOff, B.lines[i * 4 + 3] + pOff);
    for (let i = 0; i < B.spheres.length / 4; i++) spheres.push(B.spheres[i * 4], B.spheres[i * 4 + 1], B.spheres[i * 4 + 2] + pOff, B.spheres[i * 4 + 3]);
    for (const t of B.textures) tex.push(t);
    pOff += N; nfOff += B.normFaces.length / 4; tOff += B.textures.length;
  });
  const parent = X[0].B.groups.length ? X[0].B.groups[0] : 0;
  const out = encodeBody({ info, bbox: bb.map(Math.round), groups: Uint16Array.from([parent, 0, totalN, totalN]), points: pts, normals: nrm,
    normFaces: Int16Array.from(nfs), polys, lines: Uint16Array.from(lines), spheres: Uint16Array.from(spheres), textures: Uint32Array.from(tex) });
  parseBody(out);   // it reads back, or this throws
  void totalNF;
  return out;
}
// the sidebar's kits list (this island's; the others' are listed but can't be placed here)
function renderKitLib() {
  const sec = opt('kitSec'); if (!sec || !kitEdit) return;
  if (typeof renderTray === 'function' && kitStore.tray) renderTray();
  const isle = state.isleShown; sec.hidden = state.mode !== 'isle' || !isle;
  if (sec.hidden) return;
  const here = kitStore.kits.filter(k => k.isle === isle.name), other = kitStore.kits.filter(k => k.isle !== isle.name), placed = kitPlaced(isle);
  const row = k => {
    const n = placed.filter(p => p.kit === k.id).length, on = kitEdit.sel && kitEdit.sel.kit === k.id;
    const own = k.parts.length === 1 && k.parts[0].own, pic = own ? (kitStore.tray || []).find(t => t.own === own) : null;
    return `<div class="kit-row${on ? ' on' : ''}${kitEdit.placing === k.id ? ' placing' : ''}" data-id="${k.id}">${pic ? `<img class="kit-pic" src="${trayThumb(pic)}" data-thumb="${esc(pic.own)}" alt="">` : '<span class="kit-pic">&#10070;</span>'}<span class="kit-name" title="${esc(k.name)}">${esc(k.name)}</span>`
      + `<span class="ly-n">${k.parts.length} part${k.parts.length === 1 ? '' : 's'}${n ? ` · ${n} here` : ''}</span>`
      + (k.isle === isle.name ? `<button data-act="place" title="Put one on the island (click where)">Place</button>` : '')
      + `<button data-act="del" title="Delete this kit (and take it off every island)">×</button></div>`;
  };
  opt('kitList').innerHTML = (here.length ? here.map(row).join('') : '<div class="muted" style="font-size:11px; padding:2px 4px">No kitbash for this island yet. Pick an object and choose "Copy into kitbash" (the original stays), or New.</div>')
    + (other.length ? `<div class="ly-h">Other islands</div>` + other.map(k => row(k).replace('class="kit-row', 'class="kit-row other')).join('') : '');
  opt('kitHint').textContent = kitStore.db ? 'Kept in this browser. Export saves them to a file.' : 'Not kept in this browser: Export them to keep them.';
}
function deleteKit(id) {
  const kit = kitById(id); if (!kit) return;
  kitStep(`deleted kit "${kit.name}"`, () => { kitStore.kits = kitStore.kits.filter(k => k.id !== id); for (const [nm, a] of kitStore.placed) kitStore.placed.set(nm, a.filter(p => p.kit !== id)); });
  if (kitEdit.sel && kitEdit.sel.kit === id) { kitEdit.sel = null; if (kitEdit.open) closeKit(); }
  kitHelper(); updateIsleUi();
}
function exportKits() {
  const b64 = b => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  const models = {}; for (const k of kitStore.kits) for (const p of k.parts) if (p.own && kitStore.models.has(p.own)) models[p.own] = b64(kitStore.models.get(p.own));
  const pages = {}; for (const [nm, L] of Object.entries(kitStore.pages || {})) pages[nm] = L.map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h, data: b64(b.data) }));
  const json = JSON.stringify({ lba2Kits: 1, kits: kitStore.kits, placed: Object.fromEntries(kitStore.placed), models, pages }, null, 1);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = 'lba2-kits.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  status(`Saved ${kitStore.kits.length} kit${kitStore.kits.length === 1 ? '' : 's'} to lba2-kits.json.`);
}
async function importKits(file) {
  let j; try { j = JSON.parse(await file.text()); } catch { status('That file is not a kits file.', true); return; }
  if (!j || !j.lba2Kits || !Array.isArray(j.kits)) { status('That file is not a kits file.', true); return; }
  const unb = s => { const bin = atob(s), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; };
  for (const [h, s] of Object.entries(j.models || {})) kitStore.models.set(h, unb(s));
  for (const [nm, L] of Object.entries(j.pages || {})) {   // the textures its kits copied in: blocks you don't have yet
    const mine = kitStore.pages[nm] || (kitStore.pages[nm] = []), key = b => `${b.x},${b.y},${b.w},${b.h},${kitHash(b.data)}`, have = new Set(mine.map(key));
    for (const b of L) { const x = { x: b.x, y: b.y, w: b.w, h: b.h, data: unb(b.data) }; if (!have.has(key(x))) mine.push(x); }
  }
  if (state.isleShown) applyPagePatches(state.isleShown);
  let added = 0;
  kitStep('imported kits', () => {
    const ids = new Set(kitStore.kits.map(k => k.id));
    for (const k of j.kits) { if (ids.has(k.id)) continue; kitStore.kits.push(k); added++; }
    for (const [nm, a] of Object.entries(j.placed || {})) { const mine = kitStore.placed.get(nm) || [], have = new Set(mine.map(p => p.id)); for (const p of a) if (!have.has(p.id) && kitById(p.kit)) mine.push(p); kitStore.placed.set(nm, mine); }
  });
  status(`Imported ${added} kit${added === 1 ? '' : 's'}${added < j.kits.length ? ` (${j.kits.length - added} you already had)` : ''}.`);
}
// the Objects panel: a placed kit picked, or a kit open
function updateKitPanel() {
  if (!kitEdit || !opt('ipKitBlock')) return;
  const isle = state.isleShown, editing = objEdit && objEdit.on, on = !editing && !!isle && state.mode === 'isle' && !!(kitEdit.sel || kitEdit.open);
  opt('ipObjects').classList.toggle('kitmode', on); opt('ipKitBlock').hidden = !on;
  // "Put in kit" for an object picked
  const to = opt('ipKitTo');
  if (to && isle) {
    const want = ['new', ...kitStore.kits.filter(k => k.isle === isle.name).map(k => k.id)].join('|');
    if (to.dataset.want !== want) { to.dataset.want = want; to.innerHTML = '<option value="new">a new kitbash</option>' + kitStore.kits.filter(k => k.isle === isle.name).map(k => `<option value="${k.id}">${esc(k.name)}</option>`).join(''); }
  }
  if (!on) return;
  const pl = kitEdit.open || kitEdit.sel, kit = kitById(pl.kit); if (!kit) return;
  opt('kpPlaced').hidden = !!kitEdit.open; opt('kpOpenBlock').hidden = !kitEdit.open;
  if (!kitEdit.open) {
    const nm = opt('kpName'); if (document.activeElement !== nm) nm.value = kit.name;
    const n = kitPlaced(isle).filter(p => p.kit === kit.id).length;
    opt('kpInfo').textContent = `${kit.parts.length} part${kit.parts.length === 1 ? '' : 's'}${n > 1 ? ` · placed ${n} times here (they all change with it)` : ''} · a kit: its parts stay grouped until you write it in as island objects.`;
  } else {
    opt('kpOpenTitle').textContent = `Editing kitbash "${kit.name}"`;
    const p = kitPartOf(pl, kitEdit.part), pk = opt('kpPart'); pk.classList.toggle('on', !!p);
    const tl = p && p.q ? (() => { const e = new THREE.Euler().setFromQuaternion(partQuat(p), 'YXZ'), d = v => Math.round(v * 180 / Math.PI); return ` · turned X ${d(e.x)}° Y ${d(e.y)}° Z ${d(e.z)}°`; })() : '';
    pk.textContent = p ? `Picked: part ${p.id} · ${p.name ? p.name : `model ${p.from}`}${p.own && !p.name ? ' (the kit\'s own copy)' : ''}${tl}` : `${kit.parts.length} part${kit.parts.length === 1 ? '' : 's'}. Click one to pick it.`;
    opt('kpPartModel').disabled = opt('kpPartDel').disabled = !p;
    if (typeof updateMeMat === 'function') updateMeMat();
  }
}
opt('ipKitPut').addEventListener('click', () => putInKit(opt('ipKitTo').value));
opt('kpName').addEventListener('change', e => { const pl = kitEdit.sel, kit = pl && kitById(pl.kit), v = e.target.value.trim(); if (kit && v && v !== kit.name) kitStep(`renamed a kit to "${v}"`, () => { kitById(pl.kit).name = v; }); });
opt('kpOpen').addEventListener('click', () => openKit(kitEdit.sel));
opt('kpGround').addEventListener('click', () => kitGround());
opt('kpDel').addEventListener('click', () => kitKey({ key: 'Delete', preventDefault() { } }));
opt('kpWriteObjs').addEventListener('click', () => { if (kitEdit.sel) writeKit(kitEdit.sel, false); });
opt('kpWriteOne').addEventListener('click', () => { if (kitEdit.sel) writeKit(kitEdit.sel, true); });
opt('kpDone').addEventListener('click', closeKit);
opt('kpPartModel').addEventListener('click', editKitPart);
opt('kpPartDel').addEventListener('click', removeKitPart);
function kitNewHere() {   // a new empty kit, placed and opened where you look
  const isle = state.isleShown; if (!isle) return;
  const t = controls.target, gy = groundHeight(isle.parsed, t.x, t.z); let pl = null;
  kitStep('made a new kit', () => { const kit = newKit(isle); pl = { id: kitUid(), kit: kit.id, x: Math.round(t.x), y: Math.round(gy ?? t.y), z: Math.round(t.z), beta: 0 }; kitPlaced(isle).push(pl); });
  if (pl) openKit(kitPlaced(isle).find(x => x.id === pl.id));
  status('A new empty kit, open where you look: add models with "Add model", or Ctrl+V an object you copied.');
}
opt('kitNew').addEventListener('click', kitNewHere);
opt('kitExport').addEventListener('click', exportKits);
opt('kitImport').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importKits(f); });
opt('kitList').addEventListener('click', e => {
  const row = e.target.closest('.kit-row'); if (!row) return;
  const id = row.dataset.id, act = e.target.dataset && e.target.dataset.act;
  if (act === 'place') { kitStartPlacing(id); return; }
  if (act === 'del') { deleteKit(id); return; }
  const isle = state.isleShown, pl = isle && kitPlaced(isle).find(p => p.kit === id);   // the kit's first placement here: picked and looked at
  if (!pl) { status('Not placed on this island: click Place.'); return; }
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  if (kitEdit.open) closeKit();
  selectKit(pl); const d = controls.target.clone().sub(camera.position); controls.target.set(pl.x, pl.y, pl.z); camera.position.copy(controls.target).sub(d); controls.update();
});
// a note for saving the .ILE: kits placed here are not in it
function kitNote(isle) { const n = kitStore.placed.get(isle.name) ? kitStore.placed.get(isle.name).length : 0; return n ? ` ${n} kit${n === 1 ? '' : 's'} placed here live${n === 1 ? 's' : ''} only in the editor and ${n === 1 ? 'is' : 'are'} not in it (write ${n === 1 ? 'it' : 'them'} in from the Objects panel).` : ''; }
kitLoad();

