/* --- Looks: how much of an object (or of the part of it you clicked) shows, glowing or not. Kept in this browser:
   key → { op (1 solid … 0 unseen), part (a colour, or null for the whole object), k }. --- */
const objLook = new Map(); let looksVer = 0;
/* Shared or unique: an object's light, glowing faces and look are its model's (key isle:mN), so every copy on the island
   has them alike; an object made unique keeps its own (under its own key), copied from the model's when it was made so. */
const uniqObjs = new Set();
try { const j = JSON.parse(localStorage.getItem('lba2.unique') || 'null'); if (Array.isArray(j)) for (const k of j) if (typeof k === 'string') uniqObjs.add(k); } catch { }
function saveUniq() { try { localStorage.setItem('lba2.unique', JSON.stringify([...uniqObjs])); } catch { } }
function saveLooks() { looksVer++; if (typeof updateBadges === 'function') setTimeout(updateBadges, 0); try { localStorage.setItem('lba2.looks', JSON.stringify(Object.fromEntries(objLook))); } catch { } }
try { const j = JSON.parse(localStorage.getItem('lba2.looks') || 'null'); if (j && typeof j === 'object') for (const [k, v] of Object.entries(j)) if (v && typeof v.op === 'number') objLook.set(k, v); } catch { }
{ // glowing parts set before looks existed keep how they looked: their surface's opacity becomes the part's look
  let moved = false;
  for (const [k, r] of lampCfg.inst) if (r && r.beam && !objLook.has(k)) { objLook.set(k, { op: r.beamOpacity ?? 0, part: r.beamCol ?? null, k: r.beamGeo ?? 0 }); delete r.beamOpacity; moved = true; }
  if (moved) { saveLooks(); saveLights(); }
}
// lights and looks are undone with the island's own undo (Ctrl+Z): each change keeps a before and after picture of them
const lookState = () => JSON.stringify({ inst: [...lampCfg.inst], free: [...lampCfg.free], isle: [...lampCfg.isle], look: [...objLook], uniq: [...uniqObjs] });
function restoreLookState(s) {
  const j = JSON.parse(s);
  lampCfg.inst = new Map(j.inst); lampCfg.free = new Map(j.free); lampCfg.isle = new Map(j.isle);
  objLook.clear(); for (const [k, v] of j.look) objLook.set(k, v);
  uniqObjs.clear(); for (const k of j.uniq || []) uniqObjs.add(k);
  saveLights(); saveIsleLamps(); saveLooks(); saveUniq();
  const sel = lightEdit.sel, isle = state.isleShown;
  if (sel && sel.kind === 'free' && !(isle && (lampCfg.free.get(isle.name) || [])[sel.i])) lightEdit.sel = null;
  if (sel && sel.kind === 'emit') { const r = lampCfg.inst.get(selRK(sel)); if (!r || !r.emits || !r.emits[sel.i]) lightEdit.sel = null; }
  if (sel && sel.kind === 'beacon') { const r = lampCfg.inst.get(selRK(sel)); if (!r || !r.beacons || !r.beacons[sel.i]) lightEdit.sel = null; }
  if (isle && grpCfg) { groupsResolve(isle); if (msel) mselClear(true); }   // the lights are new records: their groups again
  updateLightSel();
}
function pushLookUndo(label, before) {
  const isle = state.isleShown; if (!isle || before === null || before === undefined) return;
  const after = lookState(); if (after === before) return;
  const h = isleHist(isle), top = h.undo[h.undo.length - 1], now = performance.now();
  if (top && top.looks && top.label === label && top.after === before && now - top.t < 1200) { top.after = after; top.t = now; }   // one slider drag: one step
  else h.undo.push({ label, looks: true, before, after, t: now });
  h.redo.length = 0; updateIsleUi();
}
function lookEdit(label, fn) { const before = lookState(); fn(); pushLookUndo(label, before); }

// how a thing is drawn: its own surfaces, some seen through, and when it glows the glow over its glowing part.
// sp: { col (the part's colour, or null for the whole), k, opRest, opPart, glow { col, origin, len, pow } or null, keep }
const lookSig = sp => sp ? `${sp.col}|${sp.k}|${sp.opRest < 1}|${sp.opPart < 1}|${!!sp.glow}|${!!sp.keep}|${(sp.glass || 0) > 0}` : '';
const modelLookKey = (isle, n) => `${isle.name}:m${n}`;
const copiesOf = (isle, n) => isle.parsed.sections.reduce((a, x) => a + x.decors.filter(y => y.body === n).length, 0);
const isUniq = (isle, sec, d) => uniqObjs.has(decorKey(isle, sec, d));
// where an object's light, glows and look are kept: its own key when it is unique, else its model's
const recKey = (isle, sec, d) => { const k = decorKey(isle, sec, d); return uniqObjs.has(k) ? k : modelLookKey(isle, d.body); };
// a thing's own key (an object's, an actor's) → where its settings are kept (an actor's, a model's key: as they are)
function rk(key) {
  const isle = state.isleShown;
  if (!isle || !isle.parsed || typeof key !== 'string' || uniqObjs.has(key) || !key.startsWith(isle.name + ':') || !/^[^:|]+:\d+:\d+$/.test(key)) return key;
  const [, sid, di] = key.split(':'), sec = isle.parsed.sections.find(x => String(x.id) === sid), d = sec && sec.decors[+di];
  return d ? modelLookKey(isle, d.body) : key;
}
function selRK(sel) {
  const isle = state.isleShown; if (!sel) return null;
  if (sel.kind === 'beacon') return selRK(sel.owner);
  if (isle && isle.parsed && sel.d && (sel.kind === 'decor' || sel.kind === 'emit')) { const sec = sel.sec && sel.sec.decors.includes(sel.d) ? sel.sec : secOfDecor(isle.parsed, sel.d); if (sec) return recKey(isle, sec, sel.d); }
  return rk(sel.key);
}
const tk = t => t.rk || rk(t.key);
// a light moved by hand on an object is kept in the object's own axes (it turns with it), so every copy has it alike;
// an actor's and a light you put down: in the world's
const _ofsQ = new THREE.Quaternion();
function ofsWorld(th, o) { const v = new THREE.Vector3(...(o || [0, 0, 0])); return th && th.d && th.g ? v.applyQuaternion(th.g.getWorldQuaternion(_ofsQ)) : v; }
const selOfsWorld = (sel, o) => ofsWorld(sel && sel.kind !== 'free' ? thingOf(sel) : null, o);
function selOfsLocal(sel, w) { const th = sel && sel.kind !== 'free' ? thingOf(sel) : null; return th && th.d && th.g ? w.clone().applyQuaternion(th.g.getWorldQuaternion(_ofsQ).invert()) : w.clone(); }
// make an object unique: it keeps a copy of its model's light, glows and look, and from then on changes on its own
function makeUnique(isle, sec, d) {
  const k = decorKey(isle, sec, d), mk = modelLookKey(isle, d.body); if (uniqObjs.has(k)) return;
  lookEdit('made an object unique', () => {
    uniqObjs.add(k);
    const r = lampCfg.inst.get(mk), lk = objLook.get(mk);
    if (r) lampCfg.inst.set(k, JSON.parse(JSON.stringify(r))); else lampCfg.inst.delete(k);
    if (lk) objLook.set(k, { ...lk }); else objLook.delete(k);
    saveUniq(); saveLights(); saveLooks();
  });
  const shape = objEdit && objEdit.on && objEdit.d === d && copiesOf(isle, d.body) > 1;
  scopeChanged();
  status(`Unique: this object keeps its own light, glows and look now (copied from model ${d.body}); changing it leaves the other copies alone. "Use on every copy" gives them yours.${shape ? ' Its shape is still shared: your first change to its parts gives it a model of its own.' : ''}`);
}
// a unique object's light, glows and look become its model's (every copy takes them), and it shares again
function shareToAll(isle, sec, d) {
  const k = decorKey(isle, sec, d), mk = modelLookKey(isle, d.body); if (!uniqObjs.has(k)) return;
  lookEdit("gave every copy this object's light and look", () => {
    const r = lampCfg.inst.get(k), lk = objLook.get(k);
    if (r) lampCfg.inst.set(mk, r); else lampCfg.inst.delete(mk);
    if (lk) objLook.set(mk, lk); else objLook.delete(mk);
    uniqObjs.delete(k); lampCfg.inst.delete(k); objLook.delete(k);
    saveUniq(); saveLights(); saveLooks();
  });
  scopeChanged();
  const n = copiesOf(isle, d.body);
  status(`Every copy of model ${d.body} (${n} here) has this object's light, glows and look now, and it shares them again.`);
}
// a unique object drops its own and takes its model's again
function shareAgain(isle, sec, d) {
  const k = decorKey(isle, sec, d); if (!uniqObjs.has(k)) return;
  lookEdit('shared an object with its copies again', () => { uniqObjs.delete(k); lampCfg.inst.delete(k); objLook.delete(k); saveUniq(); saveLights(); saveLooks(); });
  scopeChanged();
  status(`Shared again: it has model ${d.body}'s light, glows and look (its own were dropped; Ctrl+Z brings them back).`);
}
function scopeChanged() {
  if (lightEdit.sel && (lightEdit.sel.kind === 'emit') && !selRecord(false)) lightEdit.sel = null;   // a glow that was only its own
  if (typeof updateIsleUi === 'function') updateIsleUi();
  updateBadges(); if (objEdit && objEdit.on) updateEditPanel();
  if (typeof updateLightSel === 'function') updateLightSel();
  if (typeof updateLookBlock === 'function') updateLookBlock();
  if (typeof omRender === 'function') omRender(true);
}
// the object the scope rows are about: the one you edit, else the one picked
function scopeObj() {
  const isle = state.isleShown; if (!isle || !isle.parsed || state.mode !== 'isle') return null;
  if (objEdit && objEdit.on) return objEdit.src && objEdit.src.kind === 'obl' && objEdit.d ? objEdit.d : null;
  return isleEdit.tool === 'objects' && isleEdit.sel && !(kitEdit && kitEdit.open) ? isleEdit.sel : null;
}
function scopeHtml(isle, d) {
  const sec = secOfDecor(isle.parsed, d); if (!sec) return '';
  const n = copiesOf(isle, d.body);
  if (uniqObjs.has(decorKey(isle, sec, d))) return '<b>Unique</b><span class="muted" title="Only this object changes: its light, glows and look are its own">changes on its own</span>'
    + `<button data-sc="all" title="Its light, glows and look become model ${d.body}'s, so every copy has them; it shares again">To every copy</button>`
    + `<button data-sc="share" title="Drop its own light, glows and look: it takes model ${d.body}'s again">Share</button>`;
  return `<b>Shared</b><span class="muted" title="${n > 1 ? `What you change changes all ${n} copies of model ${d.body}` : `The only copy of model ${d.body} here`}">${n > 1 ? `with ${n - 1} other cop${n === 2 ? 'y' : 'ies'}` : 'the only copy'}</span>`
    + '<button data-sc="uniq" title="It keeps a copy of the light, glows and look it has now, and from then on changes on its own">Make unique</button>';
}
function updateScope() {
  const isle = state.isleShown, d = scopeObj(), editing = !!(objEdit && objEdit.on);
  for (const id of ['ipScope', 'meScope']) {
    const el = opt(id); if (!el) continue;
    const html = d && (id === 'meScope') === editing ? scopeHtml(isle, d) : '';
    el.hidden = !html; if (!html) continue;
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    const sec = secOfDecor(isle.parsed, d); el.classList.toggle('uniq', !!sec && uniqObjs.has(decorKey(isle, sec, d)));
  }
}
// before lights and looks were shared, an object kept its own: once per island, the first object with a light gives its
// model that light (every copy takes it) and the model takes the first look found when it had none; an object that then
// looks or shines otherwise than its model becomes unique, keeping what it had
function shareMigrate(isle) {
  isle.shareDone = true;
  let done = []; try { done = JSON.parse(localStorage.getItem('lba2.shareDone') || '[]'); } catch { }
  if (!Array.isArray(done)) done = [];
  if (done.includes(isle.name)) return;
  const byModel = new Map(), q = new THREE.Quaternion();
  for (const sec of isle.parsed.sections) for (const d of sec.decors) {
    const k = decorKey(isle, sec, d); if (uniqObjs.has(k)) continue;
    const r = lampCfg.inst.get(k), lk = objLook.get(k); if (!r && !lk) continue;
    if (!byModel.has(d.body)) byModel.set(d.body, []);
    byModel.get(d.body).push({ k, d, r, lk });
  }
  for (const [n, list] of byModel) {
    const mk = modelLookKey(isle, n), ml0 = objLook.get(mk) || null;
    for (const o of list) if (o.r) {   // a light moved by hand: from the world's axes into the object's own
      const g = isleEdit.groupOf.get(o.d); if (!g) continue;
      g.getWorldQuaternion(q).invert();
      const loc = a => { const v = new THREE.Vector3(...a).applyQuaternion(q); return [v.x, v.y, v.z].map(Math.round); };
      if (o.r.ofs) o.r.ofs = loc(o.r.ofs);
      if (o.r.emits) for (const em of o.r.emits) if (em.ofs) em.ofs = loc(em.ofs);
    }
    const lead = list.find(o => o.r && !o.r.off) || list.find(o => o.r);
    if (lead && !lampCfg.inst.has(mk)) lampCfg.inst.set(mk, JSON.parse(JSON.stringify(lead.r)));
    if (!ml0) { const l = list.find(o => o.lk); if (l) objLook.set(mk, { ...l.lk }); }
    const mr = JSON.stringify(lampCfg.inst.get(mk) || null), ml = JSON.stringify(objLook.get(mk) || null);
    for (const o of list) {
      const look = o.lk || ml0;   // how it looked: its own look, else its model's
      if (JSON.stringify(o.r || null) === mr && JSON.stringify(look || null) === ml) { lampCfg.inst.delete(o.k); objLook.delete(o.k); }
      else { uniqObjs.add(o.k); if (!o.lk && ml0) objLook.set(o.k, { ...ml0 }); }
    }
  }
  done.push(isle.name); try { localStorage.setItem('lba2.shareDone', JSON.stringify(done)); } catch { }
  if (byModel.size) { saveUniq(); saveLights(); saveLooks(); }
}
// a unique object whose shape is still shared: the first change to its parts gives it a model of its own
function forkIfUnique(isle, d, n) {
  if (!objEdit.on || objEdit.d !== d || !objEdit.src || objEdit.src.kind !== 'obl' || objEdit.src.n !== n) return;
  const sec = secOfDecor(isle.parsed, d); if (!sec || !uniqObjs.has(decorKey(isle, sec, d)) || copiesOf(isle, n) < 2) return;
  setTimeout(() => { if (objEdit.on && objEdit.d === d && objEdit.src && objEdit.src.n === n && !sameBytes(objEdit.src.bytes(), objEdit.entry)) makeModelUnique(); }, 0);
}
function setLook(g, sp) {
  const sig = lookSig(sp);
  if ((g.userData.lookSig || '') !== sig) {
    const old = g.userData.lookParts;
    if (old) {
      for (const m of old.added) { g.remove(m); if (m.material !== g.userData.beamMat) m.material.dispose(); }
      for (const o of old.doors) { o.material.dispose(); o.material = o.userData.mat0; o.userData.mat0 = null; }
      for (const o of old.noShadow) o.userData.noShadow = false;
      if (old.rest) { old.rest.geometry = old.rest.userData.geo0; old.rest.userData.geo0 = null; }
      g.userData.lookParts = null;
    }
    g.userData.lookSig = sig;
    if (sp) {
      const P = { added: [], doors: [], noShadow: [], rest: null, restDoors: [], partDoors: [] };
      const door = (o, list) => { o.userData.mat0 = o.material; o.material = doorMaterial(o.material, list === P.partDoors ? sp.glass : 0); P.doors.push(o); list.push(o); };
      const noSh = o => { o.userData.noShadow = true; o.layers.disable(1); P.noShadow.push(o); };
      const add = m => { m.userData.lookAdded = true; m.userData.beamPart = true; m.userData.partK = sp.k; g.add(m); P.added.push(m); return m; };
      const glowOver = geo => { const m = add(new THREE.Mesh(geo, g.userData.beamMat || (g.userData.beamMat = beamMaterial()))); m.userData.noShadow = true; m.renderOrder = 18; };
      const own = ownMeshes(g), info = sp.col === null ? null : partInfo(g, sp.k, sp.col), m = info && !info.whole ? ownMesh(g, sp.k) : null;
      if (!m) {   // the whole model
        for (const o of own) { if (sp.opPart < 1 || sp.glow || sp.glass > 0) door(o, P.partDoors); if (sp.glow) { if (!sp.keep) noSh(o); glowOver(o.geometry); } }
      } else {
        const mat = m.material;
        m.userData.geo0 = m.geometry; m.geometry = info.rest; P.rest = m;
        if (sp.opRest < 1) for (const o of own) door(o, P.restDoors);
        const sf = add(new THREE.Mesh(info.geo, doorMaterial(mat, sp.glass))); P.partDoors.push(sf);
        if (objEdit && g === objEdit.mesh) sf.userData.editMesh = true;   // the copy you edit: its pieces stay pickable
        if (sp.glow) { if (!sp.keep) noSh(sf); glowOver(info.geo); }
      }
      g.userData.lookParts = P;
    }
  }
  const P = g.userData.lookParts; if (!P || !sp) return;
  const see = v => 1 - Math.max(0, Math.min(1, v));
  for (const o of P.partDoors) { o.material.uniforms.uSeeThrough.value = see(sp.opPart); o.material.uniforms.uGlass.value = sp.glass || 0; o.material.uniforms.uGlassMode.value = sp.blend || 0; o.material.uniforms.uGlassHL.value = sp.glass > 0 ? sp.hl ?? 0.7 : 0; }
  for (const o of P.restDoors) o.material.uniforms.uSeeThrough.value = see(sp.opRest);
  if (sp.glow) { const u = g.userData.beamMat.uniforms; u.uCol.value.setRGB(...sp.glow.col); u.uOrigin.value.copy(sp.glow.origin); u.uLen.value = sp.glow.len; u.uPow.value = sp.glow.pow; }
}
// every frame: things glowing now (from the lights) and things with a look get drawn so; the rest as themselves
const glowNow = new Map(), styled = new Set();
let lookCache = null;
function lookFrame() {
  const isle = state.isleShown, want = new Map();
  if (isle && isle.parsed && isleEdit.groupOf && !isle.shareDone) shareMigrate(isle);
  if (state.mode === 'isle' && isle && isle.parsed && isleEdit.groupOf) {
    const acts = actorGroups();
    if (!lookCache || lookCache.groupOf !== isleEdit.groupOf || lookCache.ver !== looksVer || lookCache.isle !== isle || lookCache.acts !== acts) {
      lookCache = { groupOf: isleEdit.groupOf, ver: looksVer, isle, acts, list: [] };
      if (objLook.size) {
        for (const sec of isle.parsed.sections) for (const d of sec.decors) { const lk = objLook.get(recKey(isle, sec, d)), g = lk && isleEdit.groupOf.get(d); if (g) lookCache.list.push([g, lk]); }
        for (const [k, g] of acts) { const lk = objLook.get(k); if (lk) lookCache.list.push([g, lk]); }
      }
    }
    for (const [g, lk] of lookCache.list) want.set(g, { lk, gl: null });
    for (const [g, gl] of glowNow) want.set(g, { lk: want.has(g) ? want.get(g).lk : null, gl });
    if (objEdit && objEdit.on && objEdit.d && objEdit.mesh) { const g0 = isleEdit.groupOf.get(objEdit.d); if (g0 && want.has(g0)) want.set(objEdit.mesh, want.get(g0)); }   // the copy you edit looks as the object does
    if (kitEdit && kitEdit.groupOf) for (const kg of kitEdit.groupOf.values()) for (const pg of kg.children) { const pp = pg.userData.part; if (pp && pp.look && (pp.look.op < 1 || pp.look.glass > 0)) want.set(pg, { lk: pp.look, gl: null }); }   // kits' parts
    if (objEdit && objEdit.on && objEdit.src && objEdit.src.kind === 'kit' && objEdit.mesh) { const kpl = kitPlaced(isle).find(x => x.id === objEdit.src.plId), pg = kpl && kitPartGroup(kpl, objEdit.src.partId); if (pg && want.has(pg)) want.set(objEdit.mesh, want.get(pg)); }
  }
  for (const [g, w] of want) {
    const { lk, gl } = w, op = lk ? lk.op : 1, whole = !lk || lk.part === null || lk.part === undefined; let sp = null;
    if (gl) sp = { col: gl.whole ? null : gl.part, k: gl.k, opPart: op, opRest: whole ? op : 1, glow: gl, keep: gl.keep, glass: lk && lk.part === gl.part ? lk.glass || 0 : 0, blend: lk ? lk.blend || 0 : 0, hl: lk ? lk.hl : undefined };
    else if (lk && (lk.op < 1 || lk.glass > 0)) sp = { col: whole ? null : lk.part, k: lk.k || 0, opPart: lk.op, opRest: 1, glow: null, keep: false, glass: lk.glass || 0, blend: lk.blend || 0, hl: lk.hl };
    setLook(g, sp); if (sp) styled.add(g); else styled.delete(g);
  }
  for (const g of styled) if (!want.has(g)) { setLook(g, null); styled.delete(g); }
}
// what the frame needs: every light (objects', actors' and your own), nearest to the view first
