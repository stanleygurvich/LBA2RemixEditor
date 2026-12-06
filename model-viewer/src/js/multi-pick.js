/* --- Picking several things (Ctrl+click in the list or the view; Shift+click a range in the list), and groups: objects
   and the lights you put down, kept together. A group is picked with one click (on it in the list, or on any of its
   objects in the view; a second click there picks just that object), and moved, turned, copied, pasted and deleted as
   one. Groups are the editor's own (kept in this browser): the objects stay the island's, the lights stay lights. --- */
var msel = { objs: new Set(), lights: new Set(), group: null, helpers: null, last: null, ver: 0 };
var grpCfg = { all: {} };   // island name → [{ id, name, objs: [object key], lights: [light id] }]
try { const j = JSON.parse(localStorage.getItem('lba2.groups') || 'null'); if (j && typeof j === 'object') grpCfg.all = j; } catch { }
var grpLive = new Map();   // group id → { objs: [object], lights: [light record] }: its members as they are now
var multiClip = null;
var keySnap = new Map();   // object → its key when last kept (the island shown, after each change or undo)
function keysSnapshot(isle) { keySnap = new Map(); if (!isle || !isle.parsed) return; for (const sec of isle.parsed.sections) for (const d of sec.decors) keySnap.set(d, decorKey(isle, sec, d)); }
// after a change: what is kept by an object's key (its light, glows, look) follows it to its new key; an object deleted
// takes its own along. Returns whether anything moved.
function keysFollow(isle) {
  if (!isle || !isle.parsed) return false;
  if (!keySnap.size) { keysSnapshot(isle); return false; }
  const moves = new Map(), alive = new Set();
  for (const sec of isle.parsed.sections) for (const d of sec.decors) { const k = decorKey(isle, sec, d), o = keySnap.get(d); alive.add(d); if (o && o !== k) moves.set(o, k); }
  const gone = new Set(); for (const [d, k] of keySnap) if (!alive.has(d)) gone.add(k);
  keysSnapshot(isle);
  if (!moves.size && !gone.size) return false;
  const into = new Set(moves.values()), mine = k => typeof k === 'string' && k.startsWith(isle.name + ':') && /^[^:]+:\d+:\d+$/.test(k);
  const remap = m => { const out = new Map(); for (const [k, v] of m) { if (!mine(k)) { out.set(k, v); continue; } const nk = moves.has(k) ? moves.get(k) : (gone.has(k) || into.has(k)) ? null : k; if (nk) out.set(nk, v); } return out; };
  lampCfg.inst = remap(lampCfg.inst); const lk = remap(objLook); objLook.clear(); for (const [k, v] of lk) objLook.set(k, v);
  const un = remap(new Map([...uniqObjs].map(k => [k, 1]))); uniqObjs.clear(); for (const k of un.keys()) uniqObjs.add(k);
  saveLights(); saveLooks(); saveUniq(); return true;
}
function saveGroups() { try { localStorage.setItem('lba2.groups', JSON.stringify(grpCfg.all)); } catch { } }
function isleGroups(isle) { return grpCfg.all[isle.name] || (grpCfg.all[isle.name] = []); }
const freeListOf = isle => lampCfg.free.get(isle.name) || [];
const freeId = f => f.gid || (f.gid = kitUid());
const freePos = f => { const q = f.ofs || [0, 0, 0]; return [f.p[0] + q[0], f.p[1] + q[1], f.p[2] + q[2]]; };
function decorByKey(isle, key) { const [, sid, di] = String(key).split(':'); const sec = isle.parsed.sections.find(x => String(x.id) === sid); return sec ? sec.decors[+di] || null : null; }
// the members from what is kept (the island shown, an undo): objects by their keys, lights by their ids
function groupsResolve(isle) {
  grpLive.clear(); if (!isle || !isle.parsed) return;
  const fl = freeListOf(isle);
  for (const g of isleGroups(isle)) grpLive.set(g.id, { objs: g.objs.map(k => decorByKey(isle, k)).filter(Boolean), lights: g.lights.map(id => fl.find(f => f.gid === id)).filter(Boolean) });
}
// after a change: the keys again from the members themselves (an object moved to another section, renumbered); what is
// gone drops out, and a group of nothing goes
function groupsSync(isle) {
  if (!isle || !isle.parsed) return;
  const P = isle.parsed, fl = freeListOf(isle);
  for (const g of isleGroups(isle)) {
    const L = grpLive.get(g.id); if (!L) continue;
    L.objs = L.objs.filter(d => secOfDecor(P, d)); L.lights = L.lights.filter(f => fl.includes(f));
    g.objs = L.objs.map(d => decorKey(isle, secOfDecor(P, d), d)); g.lights = L.lights.map(freeId);
  }
  grpCfg.all[isle.name] = isleGroups(isle).filter(g => g.objs.length + g.lights.length > 0);
  saveGroups();
}
const groupsState = isle => JSON.stringify(isleGroups(isle));
function restoreGroups(isle, st) { grpCfg.all[isle.name] = JSON.parse(st); saveGroups(); groupsResolve(isle); }
function groupOfDecor(d) { for (const [id, L] of grpLive) if (L.objs.includes(d)) return id; return null; }
function groupOfLight(f) { if (!f) return null; for (const [id, L] of grpLive) if (L.lights.includes(f)) return id; return null; }
const groupById = (isle, id) => isleGroups(isle).find(g => g.id === id) || null;
const grpTag = (isle, id) => { const g = id && groupById(isle, id); return g ? ` · ⧉ ${g.name}` : ''; };
const groupWords = L => [L.objs.length ? `${L.objs.length} object${L.objs.length === 1 ? '' : 's'}` : '', L.lights.length ? `${L.lights.length} light${L.lights.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ') || 'empty';
function groupCenter(L) {
  const P = state.isleShown.parsed, pts = [...L.objs.filter(d => secOfDecor(P, d)).map(d => decorWorld(P, d)), ...L.lights.map(freePos)];
  return pts.length ? [0, 1, 2].map(k => pts.reduce((a, q) => a + q[k], 0) / pts.length) : null;
}
const mselSize = () => msel.objs.size + msel.lights.size;
const mselMulti = () => state.mode === 'isle' && isleEdit.tool === 'objects' && !(objEdit && objEdit.on) && (mselSize() >= 2 || (!!msel.group && mselSize() >= 1));
const mselCenter = () => mselSize() ? groupCenter({ objs: [...msel.objs], lights: [...msel.lights] }) : null;
function lightRecOf(it) { const isle = state.isleShown, sl = isle && lightSelOf(isle, it.key); return sl && sl.kind === 'free' ? freeListOf(isle)[sl.i] || null : null; }
function mselHas(it) {
  if (it.type === 'obj') return msel.objs.has(it.d);
  if (it.type === 'group') return msel.group === it.g.id;
  if (it.type === 'light' && msel.lights.size) { const f = lightRecOf(it); return !!f && msel.lights.has(f); }
  return false;
}
function mselClear(quiet) {
  if (!msel.objs.size && !msel.lights.size && !msel.group) return;
  msel.objs.clear(); msel.lights.clear(); msel.group = null; mselHelpers(); mselBar(); if (!quiet) omRender(true);
}
// what is picked now, as objects and lights (one ordinary pick counts too)
function mselCurrent() {
  const isle = state.isleShown, objs = new Set(msel.objs), lights = new Set(msel.lights);
  if (!mselSize() && isle) {
    if (isleEdit.sel) objs.add(isleEdit.sel);
    const sl = lightEdit.sel; if (sl && sl.kind === 'free') { const f = freeListOf(isle)[sl.i]; if (f) lights.add(f); }
  }
  return { objs, lights };
}
// pick these (and say which group they are, if one); a single thing is an ordinary pick
function mselSet(objs, lights, group) {
  msel.objs = new Set(objs); msel.lights = new Set(lights); msel.group = group || null;
  if (mselSize() === 1 && !msel.group) {
    const d = [...msel.objs][0], f = [...msel.lights][0]; msel.objs.clear(); msel.lights.clear(); mselHelpers(); mselBar();
    if (d) selectDecor(d); else if (f) { const i = freeListOf(state.isleShown).indexOf(f); if (i >= 0) pickLightSel({ kind: 'free', i }, 'light'); }
    omRender(true); return;
  }
  isleEdit.sel = null; updateSelHelper(); lightEdit.sel = null; if (kitEdit && kitEdit.sel && !kitEdit.open) { kitEdit.sel = null; kitHelper(); }
  if (typeof updateLightSel === 'function') updateLightSel();
  mselHelpers(); mselBar(); updateIsleUi(); if (typeof updateInspector === 'function') updateInspector(); omRender(true);
}
function mselToggle(d, f) {
  const { objs, lights } = mselCurrent();
  if (d) { if (objs.has(d)) objs.delete(d); else objs.add(d); }
  if (f) { if (lights.has(f)) lights.delete(f); else lights.add(f); }
  mselSet(objs, lights, null);
  if (mselSize() >= 2) status(`${mselSize()} picked: the arrows move them all, Ctrl+G makes them a group, Ctrl+C copies, Delete removes them.`);
}
function pickGroup(id) {
  const isle = state.isleShown, L = grpLive.get(id); if (!isle || !L) return;
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  if (kitEdit && kitEdit.open) closeKit();
  mselSet(L.objs, L.lights, id);
  const g = groupById(isle, id);
  status(`Group "${g ? g.name : ''}" (${groupWords(L)}): the arrows move it (T turns it), Ctrl+C copies, Delete removes it all. Click one of its objects again to pick just that one.`);
}
// the boxes of the picked objects and a mark at each picked light
function mselHelpers() {
  if (msel.helpers) { islandRoot.remove(msel.helpers); msel.helpers.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); msel.helpers = null; }
  if (!mselSize() || !state.isleShown || state.mode !== 'isle') return;
  const g = new THREE.Group(), col = msel.group ? 0x7fd6ff : 0xffd060;
  for (const d of msel.objs) { const og = isleEdit.groupOf.get(d); if (!og) continue; const h = new THREE.BoxHelper(og, col); h.renderOrder = 20; h.material.depthTest = false; g.add(h); }
  for (const f of msel.lights) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(170), new THREE.MeshBasicMaterial({ color: col, wireframe: true, depthTest: false })); m.position.set(...freePos(f)); m.renderOrder = 20; g.add(m); }
  islandRoot.add(g); msel.helpers = g;
}
// the bar under the list: what is picked, and what can be done with it
function mselBar() {
  msel.ver++;
  const bar = opt('omSelBar'); if (!bar) return;
  const isle = state.isleShown, n = mselSize();
  if (!isle || (!n && !msel.group)) { bar.hidden = true; bar.innerHTML = ''; return; }
  const g = msel.group && groupById(isle, msel.group), L = { objs: [...msel.objs], lights: [...msel.lights] };
  bar.hidden = false;
  bar.innerHTML = g
    ? `<span class="sb-t">⧉ <input id="sbName" value="${esc(g.name)}" title="The group's name"></span><span class="sb-n">${groupWords(L)}</span><span class="sb-b"><button data-sb="ungroup" title="Ungroup (Ctrl+Shift+G): the things stay where they are">Ungroup</button><button data-sb="copy" title="Copy the group (Ctrl+C); Ctrl+V pastes a copy (a group of its own) under the mouse">Copy</button><button data-sb="del" title="Delete the group and everything in it (Delete)">Delete</button></span>`
    : `<span class="sb-n">${n} picked · ${groupWords(L)}</span><span class="sb-b"><button data-sb="group" title="Make them a group (Ctrl+G): picked, moved and copied together">Group</button><button data-sb="copy" title="Copy them (Ctrl+C); Ctrl+V pastes them under the mouse">Copy</button><button data-sb="del" title="Delete them (Delete)">Delete</button><button data-sb="clear" title="Pick nothing (Esc)">Clear</button></span>`;
}
// one change of the picked things: their objects (sections), lights and groups, as one undo step
function mselCommit(touch, lkBefore, label, gbBefore) {
  const isle = state.isleShown, h = isleHist(isle), list = [];
  for (const [sec, b] of touch || []) { const a = {}; if (b.decors) a.decors = sec.decors.map(cloneDecor); list.push({ sec, before: b, after: a }); h.dirty.add(sec); }
  const gb = gbBefore ?? groupsState(isle); groupsSync(isle); const ga = groupsState(isle);
  keysFollow(isle); saveLights(); const lkAfter = lookState();
  const e = { label, list }; if (lkBefore && lkAfter !== lkBefore) e.lk = { before: lkBefore, after: lkAfter }; if (ga !== gb) e.groups = { before: gb, after: ga };
  if (!list.length && !e.lk && !e.groups) return;
  h.undo.push(e); h.redo.length = 0; if (list.length) isle.unsaved = true;
  rebuildIsleBoxes(isle); mselHelpers(); mselBar(); updateIsleUi(); omRender(true);
  status(`${label[0].toUpperCase()}${label.slice(1)} (Ctrl+Z takes it back).`);
}
// a change to the groups alone (make, ungroup, rename), as one undo step
function groupStep(label, fn) {
  const isle = state.isleShown; if (!isle) return;
  const before = groupsState(isle); fn(isle); groupsSync(isle); const after = groupsState(isle); if (before === after) return;
  const h = isleHist(isle); h.undo.push({ label, groups: { before, after } }); h.redo.length = 0;
  updateIsleUi(); omRender(true); mselBar();
  status(`${label[0].toUpperCase()}${label.slice(1)} (Ctrl+Z takes it back).`);
}
function mselGroup() {
  const isle = state.isleShown; if (!isle) return;
  const { objs, lights } = mselCurrent();
  if (objs.size + lights.size < 2) { status('Pick two or more things first: Ctrl+click them in the list or the view (an object and a light you put down, say).', true); return; }
  const names = new Set(isleGroups(isle).map(g => g.name)); let i = 1; while (names.has(`Group ${i}`)) i++;
  let id = null;
  groupStep(`grouped ${objs.size + lights.size} things as "Group ${i}"`, () => {
    for (const L of grpLive.values()) { L.objs = L.objs.filter(d => !objs.has(d)); L.lights = L.lights.filter(f => !lights.has(f)); }   // out of any group they were in
    id = kitUid(); isleGroups(isle).push({ id, name: `Group ${i}`, objs: [], lights: [] }); grpLive.set(id, { objs: [...objs], lights: [...lights] });
  });
  saveLights();   // the lights keep their ids
  mselSet(objs, lights, id);
}
function mselUngroup() {
  const isle = state.isleShown, id = msel.group; if (!isle || !id) { status('Pick a group first (click it in the list, or one of its objects).', true); return; }
  const g = groupById(isle, id), objs = [...msel.objs], lights = [...msel.lights];
  groupStep(`ungrouped "${g ? g.name : ''}"`, () => { grpCfg.all[isle.name] = isleGroups(isle).filter(x => x.id !== id); grpLive.delete(id); });
  mselSet(objs, lights, null);
}
function mselRename(v) {
  const isle = state.isleShown, id = msel.group, name = String(v || '').trim(); if (!isle || !id || !name) return;
  groupStep(`renamed a group to "${name}"`, () => { const g = groupById(isle, id); if (g) g.name = name; });
}
// moving and turning: from a picture of where everything was (the gizmo's drag, the arrows)
function mselSnap() {
  const P = state.isleShown.parsed, c = mselCenter();
  return { c: new THREE.Vector3(...c), objs: [...msel.objs].filter(d => secOfDecor(P, d)).map(d => ({ d, w: decorWorld(P, d), beta: d.beta })), lights: [...msel.lights].map(f => ({ f, p: f.p.slice(), q: (f.ofs || [0, 0, 0]).slice() })) };
}
function mselApply(m, dx, dy, dz, yaw, touch) {
  const isle = state.isleShown, P = isle.parsed, Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), db = yaw ? turnBeta(Math.round(yaw / (2 * Math.PI) * 4096)) : 0;
  for (const o of m.objs) {
    v.set(o.w[0] - m.c.x, 0, o.w[2] - m.c.z); if (yaw) v.applyAxisAngle(Y, yaw);
    placeDecor(isle, o.d, m.c.x + v.x + dx, o.w[1] + dy, m.c.z + v.z + dz, touch);
    if (yaw) { o.d.beta = (((o.beta + db) % 4096) + 4096) % 4096; rebox(isle, o.d); placeDecorGroup(isleEdit.groupOf.get(o.d), secOfDecor(P, o.d), o.d); }
  }
  for (const l of m.lights) {
    v.set(l.p[0] + l.q[0] - m.c.x, 0, l.p[2] + l.q[2] - m.c.z); if (yaw) v.applyAxisAngle(Y, yaw);
    l.f.p = [Math.round(m.c.x + v.x + dx - l.q[0]), Math.round(l.p[1] + dy), Math.round(m.c.z + v.z + dz - l.q[2])];
  }
}
function mselDragStart() { gz.start = gizmoPivot.position.clone(); gz.turning = isleGizmo.mode === 'rotate' || turnGizmo.dragging; gz.touch = new Map(); gz.d = null; gz.m0 = mselSnap(); gz.lk0 = lookState(); }
function mselDragMove(p, grid, s) {
  const m = gz.m0; if (!m) return;
  if (gz.turning) {
    const q = gizmoPivot.quaternion; let yaw = 2 * Math.atan2(q.y, q.w); if (grid) yaw = Math.round(yaw / (Math.PI / 4)) * (Math.PI / 4);
    mselApply(m, 0, 0, 0, yaw, gz.touch);
  } else {
    if (gz.shift && gz.start) p.lerpVectors(gz.start, p.clone(), 0.1);   // Shift: ten times finer
    let dx = p.x - m.c.x, dy = p.y - m.c.y, dz = p.z - m.c.z;
    if (grid) { dx = Math.round(dx / s) * s; dy = Math.round(dy / s) * s; dz = Math.round(dz / s) * s; p.set(m.c.x + dx, m.c.y + dy, m.c.z + dz); }
    mselApply(m, dx, dy, dz, 0, gz.touch);
  }
  mselHelpers();
}
function mselDragEnd() {
  const m = gz.m0; gz.m0 = null; if (!m) return;
  const n = m.objs.length + m.lights.length, g = msel.group && groupById(state.isleShown, msel.group);
  mselCommit(gz.touch, gz.lk0, `${gz.turning ? 'turned' : 'moved'} ${g ? `group "${g.name}"` : `${n} things`}`);
  gz.touch = null; gz.lk0 = null;
}
function mselNudge(dx, dy, dz, yaw) {
  if (!mselSize()) return;
  const m = mselSnap(), touch = new Map(), lk = lookState(), g = msel.group && groupById(state.isleShown, msel.group);
  mselApply(m, dx, dy, dz, yaw, touch);
  mselCommit(touch, lk, `${yaw ? 'turned' : 'moved'} ${g ? `group "${g.name}"` : `${m.objs.length + m.lights.length} things`}`);
}
function mselDelete() {
  const isle = state.isleShown, P = isle.parsed, { objs, lights } = mselCurrent(), n = objs.size + lights.size; if (!n) return;
  const touch = new Map(), lk = lookState(), g = msel.group && groupById(isle, msel.group);
  for (const d of objs) { const sec = secOfDecor(P, d); if (!sec) continue; snapSection(touch, sec, 'decors'); sec.decors.splice(sec.decors.indexOf(d), 1); }
  for (const sec of touch.keys()) renumber(sec);
  if (lights.size) lampCfg.free.set(isle.name, freeListOf(isle).filter(f => !lights.has(f)));
  msel.objs.clear(); msel.lights.clear(); msel.group = null;
  buildIsleObjects(isle);
  mselCommit(touch, lk, `deleted ${g ? `group "${g.name}" (${n} thing${n === 1 ? '' : 's'})` : `${n} thing${n === 1 ? '' : 's'}`}`);
}
// copy: each thing as where it stands from the middle of them all, how high over its ground, with its light and look
function mselCopy() {
  const isle = state.isleShown, P = isle.parsed, { objs, lights } = mselCurrent(), c = groupCenter({ objs: [...objs], lights: [...lights] }); if (!c) return;
  const g = msel.group && groupById(isle, msel.group);
  multiClip = { group: g ? g.name : null,
    objs: [...objs].filter(d => secOfDecor(P, d)).map(d => {
      const sec = secOfDecor(P, d), [wx, wy, wz] = decorWorld(P, d), gy = groundHeight(P, wx, wz), key = decorKey(isle, sec, d);
      return { d: cloneDecor(d), dx: wx - c[0], dz: wz - c[2], above: gy === null ? 0 : wy - gy, uniq: uniqObjs.has(key), light: uniqObjs.has(key) && lampCfg.inst.has(key) ? JSON.parse(JSON.stringify(lampCfg.inst.get(key))) : null, look: uniqObjs.has(key) && objLook.has(key) ? { ...objLook.get(key) } : null };
    }),
    lights: [...lights].map(f => { const p = freePos(f), gy = groundHeight(P, p[0], p[2]), r = JSON.parse(JSON.stringify(f)); delete r.gid; delete r.ofs; return { r, dx: p[0] - c[0], dz: p[2] - c[2], above: gy === null ? p[1] : p[1] - gy }; }) };
  objClip = null;
  status(`Copied ${g ? `group "${g.name}"` : `${multiClip.objs.length + multiClip.lights.length} things`} (${groupWords(multiClip)}). Ctrl+V pastes ${g ? 'a copy of the group' : 'them'} under the mouse.`);
}
function mselPaste() {
  const isle = state.isleShown, clip = multiClip; if (!isle || !clip) return;
  let hit = null; if (mouseAt.x !== null) { isleRay({ clientX: mouseAt.x, clientY: mouseAt.y }); hit = groundHit(); }
  if (!hit) { status('Point at the ground where it should go, then Ctrl+V.', true); return; }
  const P = isle.parsed; let ax = hit.point.x, az = hit.point.z;
  if (moveCfg.grid) { ax = Math.round(ax / moveCfg.size) * moveCfg.size; az = Math.round(az / moveCfg.size) * moveCfg.size; }
  const touch = new Map(), lk = lookState(), gb = groupsState(isle), made = [], lightsMade = []; let skipped = 0;
  for (const o of clip.objs) {
    const x = ax + o.dx, z = az + o.dz, sec = sectionAt(P, Math.floor(x / SECTION), Math.floor(z / SECTION)); if (!sec) { skipped++; continue; }
    snapSection(touch, sec, 'decors'); const d = cloneDecor(o.d); sec.decors.push(d); renumber(sec);
    const gy = groundHeight(P, x, z); d.x = Math.round(x - sec.cx * SECTION); d.y = Math.round((gy ?? hit.point.y) + o.above); d.z = Math.round(z - sec.cz * SECTION); rebox(isle, d);
    made.push([d, o]);
  }
  for (const [d, o] of made) { const key = decorKey(isle, secOfDecor(P, d), d); if (o.uniq) uniqObjs.add(key); if (o.light) lampCfg.inst.set(key, JSON.parse(JSON.stringify(o.light))); if (o.look) objLook.set(key, { ...o.look }); }
  if (made.some(m => m[1].uniq)) { saveUniq(); saveLights(); }
  if (clip.lights.length) {
    const list = lampCfg.free.get(isle.name) || [];
    for (const l of clip.lights) { const x = ax + l.dx, z = az + l.dz, gy = groundHeight(P, x, z), r = JSON.parse(JSON.stringify(l.r)); r.p = [Math.round(x), Math.round((gy ?? hit.point.y) + l.above), Math.round(z)]; list.push(r); lightsMade.push(r); }
    lampCfg.free.set(isle.name, list);
  }
  saveLooks(); buildIsleObjects(isle);
  let gid = null;
  if (clip.group && made.length + lightsMade.length) {   // a copy of a group is a group of its own
    const names = new Set(isleGroups(isle).map(g => g.name)); let name = `${clip.group} copy`, i = 2; while (names.has(name)) name = `${clip.group} copy ${i++}`;
    gid = kitUid(); isleGroups(isle).push({ id: gid, name, objs: [], lights: [] }); grpLive.set(gid, { objs: made.map(m => m[0]), lights: lightsMade });
  }
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  mselCommit(touch, lk, `pasted ${clip.group ? `group "${clip.group}"` : `${made.length + lightsMade.length} things`}`, gb);
  mselSet(made.map(m => m[0]), lightsMade, gid);
  if (skipped) status(`${skipped} object${skipped === 1 ? '' : 's'} fell where there is no ground section and ${skipped === 1 ? 'was' : 'were'} left out.`, true);
}
// a click in the view (Objects tool): Ctrl+click adds or takes away; a click on a grouped thing picks its group
function mselClick(e) {
  const isle = state.isleShown; if (!isle) return false;
  const fi = freeLightNear(e.clientX, e.clientY), f = fi >= 0 ? freeListOf(isle)[fi] : null;
  let d = null;
  if (!f) {
    const targets = [isleLayers.objects].filter(x => x && x.visible);
    const hit = raycaster.intersectObjects(targets, true).find(h => { let o = h.object; while (o && !o.userData.decor) o = o.parent; return o && o.visible; });
    let o = hit && hit.object; while (o && !o.userData.decor) o = o.parent; d = o ? o.userData.decor : null;
  }
  if (e.ctrlKey || e.metaKey) { if (d || f) { mselToggle(d, f); return true; } return false; }
  const gid = d ? groupOfDecor(d) : groupOfLight(f);
  if (gid && msel.group !== gid) { pickGroup(gid); return true; }   // a second click picks the thing alone
  if (mselSize() || msel.group) mselClear(true);
  return false;
}
// a click in the list with Ctrl (add or take away) or Shift (everything from the last row clicked to this one)
function mselListClick(it, range) {
  const rows = [...omState.items.values()];
  if (range && msel.last) {
    const a = rows.findIndex(r => r.k === msel.last), b = rows.findIndex(r => r.k === it.k);
    if (a >= 0 && b >= 0) {
      const { objs, lights } = mselCurrent();
      for (const r of rows.slice(Math.min(a, b), Math.max(a, b) + 1)) { if (r.type === 'obj') objs.add(r.d); else if (r.type === 'light') { const f = lightRecOf(r); if (f) lights.add(f); } }
      mselSet(objs, lights, null); return;
    }
  }
  msel.last = it.k;
  const f = it.type === 'light' ? lightRecOf(it) : null;
  if (it.type === 'light' && !f) { status('Only lights you put down can be picked with others (a lamp or a glow is part of its object, and goes with it).', true); return; }
  mselToggle(it.type === 'obj' ? it.d : null, f);
}
function mselKey(e) {
  if (isleEdit.tool !== 'objects' || (objEdit && objEdit.on)) return false;
  const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, multi = mselMulti();
  if (ctrl && k === 'g') { e.preventDefault(); if (e.shiftKey) mselUngroup(); else mselGroup(); return true; }
  if (ctrl && k === 'c') { if (multi) { e.preventDefault(); mselCopy(); return true; } multiClip = null; return false; }   // one thing: the ordinary copy
  if (ctrl && k === 'v' && multiClip) { e.preventDefault(); mselPaste(); return true; }
  if (!multi || ctrl || e.altKey) return false;
  if (k === 'escape') { e.preventDefault(); mselClear(); updateIsleUi(); return true; }
  if (k === 'delete' || k === 'backspace') { e.preventDefault(); mselDelete(); return true; }
  if (k === 't') { e.preventDefault(); setGizmoMode(moveCfg.mode === 'turn' ? 'move' : 'turn'); status(moveCfg.turn ? 'The gizmo turns them (T: move them again).' : 'The gizmo moves them (T: turn them).'); return true; }
  const sh = e.shiftKey, step = sh ? 512 : 64, a = (sh ? 1024 : 128) / 4096 * 2 * Math.PI, { F, R } = viewAxes();
  const act = { arrowleft: [-R[0] * step, 0, -R[1] * step, 0], arrowright: [R[0] * step, 0, R[1] * step, 0], arrowup: [F[0] * step, 0, F[1] * step, 0], arrowdown: [-F[0] * step, 0, -F[1] * step, 0],
    pageup: [0, sh ? 256 : 32, 0, 0], pagedown: [0, sh ? -256 : -32, 0, 0], z: [0, 0, 0, a], x: [0, 0, 0, -a], q: [0, 0, 0, -a * turnBeta(1)], e: [0, 0, 0, a * turnBeta(1)] }[k];
  if (act) { e.preventDefault(); mselNudge(...act); return true; }
  return false;
}
opt('omSelBar').addEventListener('click', e => {
  const b = e.target.closest('button[data-sb]'); if (!b) return;
  const a = b.dataset.sb;
  if (a === 'group') mselGroup(); else if (a === 'ungroup') mselUngroup(); else if (a === 'copy') mselCopy(); else if (a === 'del') mselDelete();
  else if (a === 'clear') { mselClear(); updateIsleUi(); }
});
opt('omSelBar').addEventListener('change', e => { if (e.target.id === 'sbName') mselRename(e.target.value); });
opt('omSelBar').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });

/* the inspector: what is picked, and its sections (each folds; the panel remembers which) */
const ipSecs = { obj: true, light: true, look: true };
try { Object.assign(ipSecs, JSON.parse(localStorage.getItem('lba2.ipSecs') || '{}')); } catch { }
document.querySelectorAll('#ipInsp .ip-sec').forEach(s => {
  s.classList.toggle('closed', ipSecs[s.dataset.sec] === false);
  s.querySelector('.ip-sec-h').addEventListener('click', e => {
    if (e.target.closest('button, select, input')) return;
    const open = s.classList.toggle('closed'); ipSecs[s.dataset.sec] = !open; try { localStorage.setItem('lba2.ipSecs', JSON.stringify(ipSecs)); } catch { }
  });
});
// whether the picked light shines now, and if not, why (with the way to see it)
function lightNow(rec, sel) {
  if (!lightCfg.on) return { why: 'Lights show with Enhanced lighting.', act: 'enh', label: 'Turn it on' };
  if (!lampCfg.on) return { why: 'Lights are switched off (World ▾).', act: 'lights', label: 'Switch on' };
  const P = atmo.preset !== 'original' && enhU.uAtmo.value ? currentPreset() : null, night = (P ? P.lamps || 0 : 0) * lampPow();
  const mood = sel && sel.kind === 'free' && !!rec.mood, day = rec.day !== undefined ? !!rec.day : mood;
  if (!day && night < 0.001) return { why: 'Daylight: it comes on at dusk and night.', act: 'night', label: 'Show the night', act2: 'day', label2: 'Shine by day too' };
  return null;
}
function updateInspector() {
  const ins = opt('ipInsp'); if (!ins) return;
  const isle = state.isleShown, d = isleEdit.sel, s = lightEdit.sel, kitOn = !!(kitEdit && (kitEdit.sel || kitEdit.open));
  opt('ipObjects').classList.toggle('kitopen', !!(kitEdit && kitEdit.open));
  ins.hidden = kitOn && !(objEdit && objEdit.on && objEdit.src && objEdit.src.kind === 'kit');   // editing a kitbash part: its model editor shows here
  const th = s ? thingOf(s) : null, rec = s ? selRecord(false) : null, isLight = !!s && (s.kind === 'free' || s.kind === 'emit' || !!(th && thingLight(isle, th)));
  let title = 'Nothing picked', sub = 'Click an object or a light (or its icon), pick one in the list, or add one with the bar above.', img = '';
  if (msel && (msel.objs.size + msel.lights.size >= 2 || msel.group) && isle) {
    const g = msel.group && groupById(isle, msel.group), L = { objs: [...msel.objs], lights: [...msel.lights] };
    title = g ? `Group "${g.name}"` : `${msel.objs.size + msel.lights.size} things picked`;
    sub = `${groupWords(L)} · the arrows or the gizmo move ${g ? 'it' : 'them'} (T turns), Ctrl+C copies, Delete removes${g ? '; click one of its objects again to pick just that one' : '; Ctrl+G groups them'}.`;
  }
  if (d && isle) {
    const sec = secOfDecor(isle.parsed, d), n = isle.parsed.sections.reduce((a, x) => a + x.decors.filter(y => y.body === d.body).length, 0);
    title = modelName(state.isleShown, d.body); sub = `Object ${d.index} in section ${sec ? sec.cx + ',' + sec.cz : '?'} · ${n} cop${n === 1 ? 'y' : 'ies'} of this model here${isLight ? ' · a light' : ''}`;
    img = mThumbs.url.get(d.body) || '';
    if (!img && isle.obl) { modelThumbs(isle, [d.body]); img = mThumbs.url.get(d.body) || ''; }
  } else if (s && isle) {
    title = lightName(s);
    sub = s.kind === 'free' ? (rec && rec.mood ? 'A mood light: unseen, it lights the place around it.' : 'A light you put down.')
      : s.kind === 'emit' ? `Faces of model ${s.d ? s.d.body : '?'} that glow and light what is in front of them. <a href="#" class="ref" data-pickobj="1">Pick the object</a>`
      : s.kind === 'actor' ? 'A scene actor (the Actors tool moves it).' : sub;
  }
  opt('ipObjH').textContent = title; opt('ipSel').innerHTML = sub;
  const pic = opt('ipPic'); pic.hidden = !img; if (img && pic.getAttribute('src') !== img) pic.src = img;
  opt('ipObjSec').hidden = !d;
  opt('ipLightSecBox').hidden = !s || state.mode !== 'isle';
  opt('ipLightSecBox').classList.toggle('edit-keep', !!(objEdit && objEdit.on && selOfEdited(s)));   // the light of the model you edit: under the model editor
  placeLightBox();
  const focusSeg = opt('ipFocus'); focusSeg.hidden = !(d && isLight && s && s.kind === 'decor');
  focusSeg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.focus === (lightFocused() ? 'light' : 'object')));
  const dot = opt('ipLightDot'); dot.hidden = !isLight;
  if (isLight) { const c = (rec && rec.col) || (s.kind === 'emit' ? [1, 0.78, 0.45] : art('lamp')); dot.style.background = rgbCss(c); }
  const now = isLight && rec ? lightNow(rec, s) : null, nw = opt('lsNow');
  nw.hidden = !now;
  if (now) nw.innerHTML = `<span>${now.why}</span><button data-now="${now.act}">${now.label}</button>${now.act2 ? `<button data-now="${now.act2}">${now.label2}</button>` : ''}`;
  opt('lsMakeFace').hidden = !(s && s.kind === 'decor');
  opt('ipLookSec').hidden = opt('lookBlock').hidden;
  updateBadges();
  opt('liNone').hidden = true;
}
opt('ipFocus').addEventListener('click', e => {
  const b = e.target.closest('button[data-focus]'); if (!b) return;
  lightEdit.focus = b.dataset.focus; updateInspector();
  status(lightEdit.focus === 'light' ? 'The gizmo and the arrow keys move the light (the object stays).' : 'The gizmo and the arrow keys move the object (its light goes with it).');
});
opt('ipSel').addEventListener('click', e => {
  if (!e.target.closest('[data-pickobj]')) return; e.preventDefault();
  const s = lightEdit.sel; if (s && s.d) { lightEdit.focus = 'object'; selectDecor(s.d); }
});
opt('lsNow').addEventListener('click', e => {
  const b = e.target.closest('button[data-now]'); if (!b) return;
  const a = b.dataset.now;
  if (a === 'enh') { opt('optEnh').checked = true; opt('optEnh').dispatchEvent(new Event('change')); }
  else if (a === 'lights') { opt('optLights').checked = true; opt('optLights').dispatchEvent(new Event('change')); }
  else if (a === 'night') worldApplyId('night');
  else if (a === 'day') { opt('lsDay').checked = true; opt('lsDay').dispatchEvent(new Event('change')); }
  updateInspector();
});
opt('lsMakeFace').addEventListener('click', () => { setLightAdding('face'); status('Click the face of it that should glow (a window, a sign).'); });
opt('ipAddKit').addEventListener('click', () => opt('kitNew').click());
// the picker can also swap the picked object's model
const startAdding0 = startAdding;
startAdding = function (n) {
  if (mpState.swap) {
    mpState.swap = false; opt('modelPick').hidden = true;
    if (isleEdit.sel) { opt('ipModel').value = n; opt('ipModel').dispatchEvent(new Event('change')); }
    return;
  }
  if (lightEdit.adding) { lightEdit.adding = null; updateLightsUi(); }
  startAdding0(n);
};
opt('ipSwap').addEventListener('click', () => { if (!isleEdit.sel) return; const d = isleEdit.sel; bbPick(`Change model ${d.body} to…`, ['models'], it => { if (isleEdit.sel !== d) return; opt('ipModel').value = it.id; opt('ipModel').dispatchEvent(new Event('change')); }); });
opt('ipAdd').addEventListener('click', () => { mpState.swap = false; if (lightEdit.adding) { lightEdit.adding = null; updateLightsUi(); } }, true);
opt('ipPic').addEventListener('click', () => opt('ipSwap').click());

