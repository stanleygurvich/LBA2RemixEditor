/* --- Editing scenes: actors, Twinsen's start and track points ---
   A scene is written back field for field in LoadScene's order (this reproduces all 222 shipped
   scenes byte for byte). Its patch list (T_PATCH: size, offset) names the script bytes a saved game
   stores, such as spent IFs, timers and loop counters; every one lies inside a script, so each moves with
   its script, and a duplicated actor gets copies for its copied scripts. The checksum is what a saved game
   is matched against (SAVEGAME.CPP): when they match, the save's actors, zones, timers and spent script bytes
   are loaded into the scene; when they differ, the scene starts afresh at Twinsen's start. So a scene that
   differs from the file is written with a checksum of its own (sceneSum), and a save made in it as it was
   starts it afresh instead of loading old actors into new ones. SCENE.HQR entry 0 is the size of the largest
   scene, which the game sizes its scene buffer by. */
const sceneEdit = { sel: null, undo: [], redo: [], changed: new Set(), drag: null, unsaved: false };
const ACTOR_FLAG_NAMES = [[0, 'collides with actors'], [1, 'collides with walls'], [2, 'uses scenario zones'], [3, 'door (fixed clip)'], [4, 'pushable'],
  [5, 'low collisions only'], [6, 'ground codes (drowns, lava…)'], [7, 'collides with the floor only'], [9, 'invisible'], [10, 'sprite, not 3D'], [11, 'can fall'], [12, 'no shadow'],
  [13, 'drawn into the background'], [14, 'carries others'], [15, 'small square box'], [16, 'not a spot to stand on'], [17, 'no hit animation'], [18, '3D-sprite animation'],
  [19, 'never culled (big)'], [20, 'z-buffered (outdoors)'], [21, 'z-buffered in water (outdoors)']];   // COMMON.H; bit 8 is unused
const ACTOR_GIVES = [[4, 'money'], [5, 'life'], [6, 'magic'], [7, 'key'], [8, 'clover']];   // OptionFlags EXTRA_GIVE_* (EXTRA.CPP)
function writeScene(sc) {
  const buf = new Uint8Array(1 << 17), dv = new DataView(buf.buffer); let p = 0;
  const u8 = v => { buf[p++] = v & 255; }, s16 = v => { dv.setInt16(p, v, true); p += 2; }, u32 = v => { dv.setUint32(p, v >>> 0, true); p += 4; }, i32 = v => { dv.setInt32(p, v, true); p += 4; };
  const bytes = b => { buf.set(b, p); p += b.length; }, regions = [];
  const script = x => { s16(x.size); regions.push({ src: x.at, size: Math.max(x.size, 0), dst: p, own: x.at < 0 ? (x.patches || []) : null }); bytes(x.bytes); };
  bytes(sc.head || sc.raw.subarray(0, 56));   // island, cube, shadow, maze, mode, light, ambience, jingle (sc.head: set here, scene-head.js)
  s16(sc.hero.x); s16(sc.hero.y); s16(sc.hero.z); script(sc.hero.track); script(sc.hero.life);
  s16(sc.actors.length + 1);
  for (const o of sc.actors) {
    u32(o.flags); s16(o.file3d); u8(o.body); s16(o.anim); s16(o.sprite); s16(o.x); s16(o.y); s16(o.z);
    u8(o.hit); s16(o.options); s16(o.beta); s16(o.rotSpeed); u8(o.move); o.info.forEach(s16); s16(o.bonus); u8(o.colour);
    if (o.flags & ANIM_3DS) { u32(o.anim3ds || 0); s16(o.fps || 0); }
    u8(o.armour); u8(o.life); script(o.trackScript); script(o.lifeScript);
  }
  const sumAt = p; u32(sc.checksum);
  s16(sc.zones.length); for (const z of sc.zones) { z.box.forEach(i32); z.info.forEach(i32); s16(z.type); s16(z.num); }
  s16(sc.tracks.length); for (const t of sc.tracks) t.forEach(i32);
  const pl = [];
  for (const [size, off] of sc.patches) {
    const hits = regions.filter(r => off >= r.src && off < r.src + r.size);
    if (hits.length) for (const r of hits) pl.push([size, r.dst + off - r.src]);
    else if (off < 62) pl.push([size, off]);   // in the fixed header: does not move
  }
  for (const r of regions) if (r.own) for (const [size, rel] of r.own) pl.push([size, r.dst + rel]);
  pl.sort((a, b) => a[1] - b[1]);   // every shipped scene lists them in offset order
  u32(pl.length); for (const [size, off] of pl) { s16(size); s16(off); }
  bytes(sc.tail);
  const out = buf.slice(0, p); out.sumAt = sumAt; return out;
}
// a changed scene's checksum: FNV-1a of its bytes without the checksum itself, never the file's own value
function sceneSum(data, fileSum) {
  let h = 0x811c9dc5;
  for (let i = 0; i < data.length; i++) if (i < data.sumAt || i >= data.sumAt + 4) h = Math.imul(h ^ data[i], 16777619) >>> 0;
  return h === fileSum >>> 0 ? (h ^ 1) >>> 0 : h;
}
// the scene's scripts become its own copies the first time it is edited (they start as views of the file)
function ownScene(sc) {
  if (sc.owned) return;
  for (const x of [sc.hero.track, sc.hero.life, ...sc.actors.flatMap(o => [o.trackScript, o.lifeScript])]) x.bytes = x.bytes.slice();
  sc.owned = true;
}
const cloneScript = x => ({ ...x, bytes: x.bytes.slice() });
const cloneActor = o => ({ ...o, info: o.info.slice(), trackScript: cloneScript(o.trackScript), lifeScript: cloneScript(o.lifeScript), door: undefined });
function snapScene(sc) {
  return { hero: { ...sc.hero, track: cloneScript(sc.hero.track), life: cloneScript(sc.hero.life) }, actors: sc.actors.map(cloneActor),
    tracks: sc.tracks.map(t => t.slice()), patches: sc.patches.map(q => q.slice()), zones: sc.zones.map(z => ({ ...z, box: z.box.slice(), info: z.info.slice() })), head: sc.head ? sc.head.slice() : null };
}
function restoreScene(sc, v) {
  sc.hero = { ...v.hero, track: cloneScript(v.hero.track), life: cloneScript(v.hero.life) };
  sc.actors = v.actors.map(cloneActor); sc.tracks = v.tracks.map(t => t.slice()); sc.patches = v.patches.map(q => q.slice()); sc._scripts = null; sc.head = v.head ? v.head.slice() : null;
  if (v.zones) { sc.zones = v.zones.map(z => ({ ...z, box: z.box.slice(), info: z.info.slice() })); if (typeof isoView !== 'undefined') isoView.grmScene = null; }
}
// every place a Life script names an actor by number (Track scripts never do)
const ACTOR_VALUE_FUNCS = new Set([0, 1, 13, 28, 35, 38]);   // COL, COL_OBJ, HIT_BY, CARRY_BY, CARRY_OBJ_BY, HIT_OBJ_BY answer with an actor
function actorRefs(sc) {
  const out = [];
  for (const a of sceneScripts(sc)) {
    let swf = null;
    for (const i of a.readLife.ins) for (const g of i.args) {
      const at = { owner: a.index, at: i.at, name: i.name };
      if (g.k === 'o') out.push({ ...at, pos: g.pos, v: g.v });
      else if (g.k === 'C' || g.k === 'F') {
        const fd = LIFE_FUNCS[g.f];
        if (fd.param === 'o') out.push({ ...at, name: `${i.name} ${fd.name}`, pos: g.ppos, v: g.param });
        if (g.k === 'F') swf = g.f;
        else if (ACTOR_VALUE_FUNCS.has(g.f)) out.push({ ...at, name: `${i.name} ${fd.name} value`, pos: g.vpos, v: g.value, value: true });
      } else if (g.k === 'K' && ACTOR_VALUE_FUNCS.has(swf)) out.push({ ...at, name: `${i.name} value`, pos: g.vpos, v: g.value, value: true });
      else if (g.k === 'M' && g.extra !== null && MOVE_EXTRA.get(g.v) === 'o') out.push({ ...at, name: `${i.name} follows`, pos: g.xpos, v: g.extra });
    }
  }
  return out;
}
const lifeOf = (sc, n) => n === 0 ? sc.hero.life : sc.actors[n - 1].lifeScript;
// remove actor idx; refuses (returns why) when another script names it. Later actors move down one,
// and every script that names them is renumbered to match.
function removeActorFrom(sc, idx) {
  const refs = actorRefs(sc).filter(r => r.owner !== idx), using = refs.filter(r => r.v === idx);
  if (using.length) return `actor ${idx} is named by ${using.slice(0, 4).map(r => `${r.owner ? `actor ${r.owner}` : 'Twinsen'}'s ${r.name} (life byte ${r.at})`).join(', ')}${using.length > 4 ? ` and ${using.length - 4} more` : ''}`;
  ownScene(sc);
  const n = sc.actors.length;
  for (const r of refs) if (r.v > idx && r.v <= n) lifeOf(sc, r.owner).bytes[r.pos] = r.v - 1;
  sc.actors.splice(idx - 1, 1); sc.actors.forEach((o, k) => { o.index = k + 1; }); sc._scripts = null;
  return null;
}
// a copy of an actor at the end of the list; where its scripts name the actor itself, they name the copy
function duplicateActorIn(sc, idx) {
  ownScene(sc);
  const refs = actorRefs(sc).filter(r => r.owner === idx && r.v === idx && !r.value);
  const c = cloneActor(sc.actors[idx - 1]); c.index = sc.actors.length + 1;
  for (const r of refs) c.lifeScript.bytes[r.pos] = c.index;
  sc.actors.push(c); sc._scripts = null;
  return c;
}
const selActor = sel => sel && sel.kind === 'actor' ? sel.sc.actors[sel.index - 1] : null;
function selPos(sel) { const sc = sel.sc; return sel.kind === 'hero' ? [sc.hero.x, sc.hero.y, sc.hero.z] : sel.kind === 'point' ? sc.tracks[sel.index].slice() : (o => [o.x, o.y, o.z])(selActor(sel)); }
function setSelPos(sel, [x, y, z]) {
  const c16 = v => Math.max(-32768, Math.min(32767, Math.round(v))), sc = sel.sc;
  if (sel.kind === 'hero') Object.assign(sc.hero, { x: c16(x), y: c16(y), z: c16(z) });
  else if (sel.kind === 'point') sc.tracks[sel.index] = [Math.round(x), Math.round(y), Math.round(z)];
  else Object.assign(selActor(sel), { x: c16(x), y: c16(y), z: c16(z) });
}
const selName = sel => !sel ? '' : sel.kind === 'hero' ? "Twinsen's start" : sel.kind === 'point' ? `track point ${sel.index}` : `actor ${sel.index}`;
function sceneCommit(sc, label, before) {
  sceneEdit.undo.push({ label, sc, before, after: snapScene(sc) }); sceneEdit.redo.length = 0; markDirty(true);
  sceneEdit.changed.add(sc.num); sceneEdit.unsaved = true;
  refreshSceneViews(sc); status(`Scene ${sc.num}: ${label}`);
}
function sceneChange(sc, label, fn) {
  ownScene(sc); const before = snapScene(sc);
  const why = fn(); if (typeof why === 'string') { restoreScene(sc, before); status(`Can't: ${why}.`, true); return false; }
  sc._scripts = null; sceneCommit(sc, label, before); return true;
}
function sceneUndo(redo) {
  const e = (redo ? sceneEdit.redo : sceneEdit.undo).pop(); if (!e) return; markDirty(true);
  restoreScene(e.sc, redo ? e.after : e.before); (redo ? sceneEdit.undo : sceneEdit.redo).push(e);
  if (sceneEdit.sel && sceneEdit.sel.sc === e.sc && sceneEdit.sel.kind === 'actor' && !selActor(sceneEdit.sel)) sceneEdit.sel = null;
  if (zoneEdit.sel && zoneEdit.sel.sc === e.sc && !selZone()) zoneEdit.sel = null;
  sceneEdit.changed.add(e.sc.num); sceneEdit.unsaved = true;
  refreshSceneViews(e.sc); status(`${redo ? 'Redid' : 'Undid'}: ${e.label}`);
}
function refreshSceneViews(sc) {
  if (state.mode === 'room' && isoView.scene === sc) { isoView.pick = null; drawRoom(false); }
  if (state.mode === 'isle' && state.isleShown) { redoIslandActors(); updateActorHelper(); }
  if (scriptView.open && scriptView.scene === sc) renderScripts();
  updateActorPanel(); updateZonePanel(); if (state.mode === 'isle') updateZoneHelper();
}
const actorToolActive = () => (state.mode === 'room' && roomEdit.tool === 'actors') || (state.mode === 'isle' && isleEdit.tool === 'actors');
function selectSceneThing(sel) { sceneEdit.sel = sel; if (scriptView.open && sel && sel.kind !== 'point') { scriptView.scene = sel.sc; scriptView.actor = sel.kind === 'hero' ? 0 : sel.index; renderScripts(); } updateActorPanel(); if (state.mode === 'room') paintIso(); else updateActorHelper(); }
// one actor followed everywhere: picked in the Actors panel and the view (when it is in the place you are in), and in the
// scripts panel (actor 0 of the scripts is Twinsen)
function focusActor(sc, actor) {
  if (!sc) return;
  const here = state.mode === 'isle' ? !!(isleLayers.actors && isleLayers.actors.children.some(g => g.userData && g.userData.scene === sc)) : state.mode === 'room' && isoView.scene === sc;
  if (here) { selectSceneThing(actor === 0 ? { kind: 'hero', sc } : { kind: 'actor', sc, index: actor }); if (state.mode === 'room') paintIso(); return; }
  if (scriptView.open) { scriptView.scene = sc; scriptView.actor = actor; renderScripts(); }
}
// what the pointer is on in a room: a track point (when shown), or an actor or Twinsen
function scenePickRoom(e) {
  const sc = isoView.scene, R = isoView.render; if (!sc || !R) return null;
  const r = isoCanvas.getBoundingClientRect(), fx = (e.clientX - r.left - isoView.tx) / isoView.scale + R.box[0], fy = (e.clientY - r.top - isoView.ty) / isoView.scale + R.box[1];
  if (opt('optTracks').checked) for (let i = 0; i < sc.tracks.length; i++) { const [a, b] = isoProject(...sc.tracks[i]); if (Math.hypot(a - fx, b - fy) < 6 / Math.min(isoView.scale, 1)) return { sc, kind: 'point', index: i, fx, fy }; }
  const px = Math.floor(fx), py = Math.floor(fy), cell = px >= 0 && px < ISO_W && py >= 0 && py < ISO_H ? R.who[py * ISO_W + px] : -1;
  let o = cell < -1 && isoView.actors ? isoView.actors.list[-cell - 2] : null;
  if (!o && isoView.actors) for (const m of isoView.actors.markers) { const [a, b] = isoProject(m.o.x, m.o.y, m.o.z); if (Math.hypot(a - fx, b - 6 - fy) < 8 / Math.min(isoView.scale, 1)) o = m.o; }
  return o ? (o.hero ? { sc, kind: 'hero', fx, fy } : { sc, kind: 'actor', index: o.index, fx, fy }) : { sc, kind: null, fx, fy };
}
function sceneRoomDown(e) {
  if (!state.scenes || !isoView.scene || e.button !== 0) return false;
  const hit = scenePickRoom(e); if (!hit) return false;
  if (!hit.kind) { selectSceneThing(null); return false; }   // empty: deselect, and let the drag pan
  const sel = { sc: hit.sc, kind: hit.kind, index: hit.index }; selectSceneThing(sel);
  ownScene(hit.sc);
  sceneEdit.drag = { room: true, sel, fx: hit.fx, fy: hit.fy, orig: selPos(sel), before: snapScene(hit.sc), moved: false, x0: e.clientX, y0: e.clientY };
  try { isoCanvas.setPointerCapture(e.pointerId); } catch { }
  return true;
}
function sceneRoomMove(e) {
  const d = sceneEdit.drag; if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return;
  d.moved = true;
  const r = isoCanvas.getBoundingClientRect(), R = isoView.render;
  const dpx = (e.clientX - r.left - isoView.tx) / isoView.scale + R.box[0] - d.fx, dpy = (e.clientY - r.top - isoView.ty) / isoView.scale + R.box[1] - d.fy;
  // on the picture: x = 24 (X − Z) / 512, y = 12 (X + Z) / 512 at a fixed height
  const dX = dpx * 512 / 48 + dpy * 512 / 24, dZ = dpy * 512 / 24 - dpx * 512 / 48, snap = e.shiftKey ? 1 : 16;
  setSelPos(d.sel, [Math.round((d.orig[0] + dX) / snap) * snap, d.orig[1], Math.round((d.orig[2] + dZ) / snap) * snap]);
  if (!d.pending) { d.pending = true; requestAnimationFrame(() => { d.pending = false; isoView.pick = null; drawRoom(false); updateActorPanel(); }); }
}
function sceneDragEnd() {
  const d = sceneEdit.drag; sceneEdit.drag = null;
  if (d && d.moved) sceneCommit(d.sel.sc, `moved ${selName(d.sel)}`, d.before);
}
// islands: the actors layer, dragged over the ground
function updateActorHelper() {
  if (sceneEdit.helper) { islandRoot.remove(sceneEdit.helper); sceneEdit.helper = null; }
  const sel = sceneEdit.sel; if (!sel || state.mode !== 'isle' || !isleLayers.actors || sel.kind === 'point') return;
  const g = isleLayers.actors.children.find(c => c.userData.scene === sel.sc && (sel.kind === 'hero' ? c.userData.actor.hero : c.userData.actor.index === sel.index && !c.userData.actor.hero));
  if (g) { sceneEdit.helper = new THREE.BoxHelper(g, 0xffd060); sceneEdit.helper.material.depthTest = false; sceneEdit.helper.renderOrder = 20; islandRoot.add(sceneEdit.helper); sceneEdit.group = g; }
}
renderer.domElement.addEventListener('pointerdown', e => {
  if (state.mode !== 'isle' || isleEdit.tool !== 'actors' || e.button !== 0 || !state.isleShown) return;
  isleRay(e);
  const hit = isleLayers.actors && isleLayers.actors.visible ? raycaster.intersectObject(isleLayers.actors, true)[0] : null;
  let o = hit && hit.object; while (o && !o.userData.actor) o = o.parent;
  if (!o) { selectSceneThing(null); return; }
  const sc = o.userData.scene, a = o.userData.actor, sel = a.hero ? { sc, kind: 'hero' } : { sc, kind: 'actor', index: a.index };
  selectSceneThing(sel); ownScene(sc);
  const P = state.isleShown.parsed, pos = selPos(sel), wx = sc.cubeX * SECTION + pos[0], wz = sc.cubeY * SECTION + pos[2], gy = groundHeight(P, wx, wz), g = groundHit();
  sceneEdit.drag = { isle: true, sel, start: g ? g.point.clone() : null, orig: pos, above: gy === null ? 0 : pos[1] - gy, before: snapScene(sc), moved: false, x0: e.clientX, y0: e.clientY };
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener('pointermove', e => {
  const d = sceneEdit.drag; if (!d || !d.isle) return;
  if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return;
  d.moved = true; isleRay(e); const g = groundHit(); if (!g || !d.start) return;
  const sc = d.sel.sc, P = state.isleShown.parsed, ox = sc.cubeX * SECTION, oz = sc.cubeY * SECTION;
  const x = d.orig[0] + g.point.x - d.start.x, z = d.orig[2] + g.point.z - d.start.z, gy = groundHeight(P, ox + x, oz + z);
  setSelPos(d.sel, [x, gy === null ? d.orig[1] : gy + d.above, z]);
  const p2 = selPos(d.sel); if (sceneEdit.group) { sceneEdit.group.position.set(ox + p2[0], p2[1], oz + p2[2]); sceneEdit.helper && sceneEdit.helper.update(); }
  updateActorPanel();
});
renderer.domElement.addEventListener('pointerup', () => { if (sceneEdit.drag && sceneEdit.drag.isle) sceneDragEnd(); });
// the panel
function updateActorPanel() {
  const panel = opt('actorPanel'), show = actorToolActive() && !!state.scenes; panel.hidden = !show;
  if (show) updateSceneHead();
  const n = sceneEdit.changed.size, sv = opt('sceneSave'); sv.disabled = !n; sv.textContent = n ? `Save SCENE.HQR · ${n} scene${n > 1 ? 's' : ''} touched` : 'Save SCENE.HQR';
  if (!show) return;
  actorListSync();
  opt('apUndo').disabled = !sceneEdit.undo.length; opt('apRedo').disabled = !sceneEdit.redo.length;
  opt('apUndo').title = sceneEdit.undo.length ? `Undo: ${sceneEdit.undo[sceneEdit.undo.length - 1].label} (Ctrl+Z)` : 'Undo (Ctrl+Z)';
  const sel = sceneEdit.sel, o = selActor(sel);
  opt('apTitle').textContent = sel ? `${selName(sel)[0].toUpperCase()}${selName(sel).slice(1)} · scene ${sel.sc.num}` : 'Actors';
  opt('apFields').hidden = !sel; opt('apMore').hidden = !o; opt('apButtons').hidden = !o;
  if (!sel) { opt('apInfo').textContent = state.mode === 'room' ? 'Click an actor or Twinsen to select them; drag to move them on their level. Show Track points to drag those too.' : 'Click an actor or Twinsen to select them; drag them over the ground.'; return; }
  const set = (id, v) => { const el = opt(id); if (document.activeElement !== el) el.value = v; };
  const [x, y, z] = selPos(sel); set('apX', x); set('apY', y); set('apZ', z);
  opt('apTurnRow').hidden = !o;
  if (!o) { opt('apInfo').textContent = sel.kind === 'hero' ? 'Where Twinsen starts when the scene is entered without a door or zone placing him.' : 'A point the scripts walk actors to or put them at (GOTO_POINT, POS_POINT).'; return; }
  const m = o.flags & SPRITE_3D ? null : actorModel(o);
  const a3 = o.flags & ANIM_3DS ? anim3dsOf(o) : null;
  opt('apInfo').innerHTML = `${a3 ? `3D-sprite animation ${esc(a3.name)}: frame ${o.sprite} to ${a3.last}${a3.fps ? `, ${a3.fps} a second` : ', still'}` : o.flags & ANIM_3DS ? `3D-sprite frame ${o.sprite} (open ANIM3DS.HQR)` : o.flags & SPRITE_3D ? `sprite ${o.sprite}` : `model type ${o.file3d}${m ? ` · BODY.HQR #${m.bodyNum}` : ''}`} · life ${o.lifeScript.size} bytes, track ${o.trackScript.size} bytes`;
  set('apBeta', o.beta); set('apFile3d', o.file3d); set('apBody', o.body); set('apAnim', o.anim); set('apSprite', o.sprite);
  set('apLife', o.life); set('apArmour', o.armour); set('apHit', o.hit); set('apMove', o.move); set('apSpeed', o.rotSpeed); set('apFlags', '0x' + (o.flags >>> 0).toString(16));
  opt('apSpriteRow').hidden = !(o.flags & SPRITE_3D); opt('apModelRows').hidden = !!(o.flags & SPRITE_3D);
  for (const cb of document.querySelectorAll('#apChecks input')) cb.checked = !!(o.flags & (1 << +cb.dataset.bit));
  for (const cb of document.querySelectorAll('#apGiveChecks input')) cb.checked = !!(o.options & (1 << +cb.dataset.bit));
  set('apBonus', o.bonus); set('apColour', o.colour);
}
function editSel(label, fn) { const sel = sceneEdit.sel; if (!sel) return; sceneChange(sel.sc, `${label} (${selName(sel)})`, () => fn(sel)); }
function nudgeSceneSel(dx, dy, dz, dbeta) {
  const sel = sceneEdit.sel; if (!sel) return;
  if (dbeta) { const o = selActor(sel); if (o) editSel('turned', () => { o.beta = (((o.beta + dbeta) % 4096) + 4096) % 4096; }); return; }
  editSel('moved', s => { const q = selPos(s); setSelPos(s, [q[0] + dx, q[1] + dy, q[2] + dz]); });
}
function deleteSceneSel() {
  const sel = sceneEdit.sel; if (!sel) return;
  if (sel.kind === 'actor' && sel.index === 1) { status("Actor 1 stays: it is the Meca-Penguin's place in every scene, and the game takes it over when Twinsen uses the penguin.", true); return; }
  if (sel.kind === 'actor') { if (sceneChange(sel.sc, `deleted actor ${sel.index}`, () => removeActorFrom(sel.sc, sel.index))) selectSceneThing(null); }
  else status(sel.kind === 'hero' ? "Twinsen's start can't be deleted." : 'Track points are numbered by the scripts, so they can be moved but not deleted.', true);
}
function duplicateSceneSel() {
  const sel = sceneEdit.sel; if (!sel || sel.kind !== 'actor') return;
  let c = null; if (sceneChange(sel.sc, `duplicated actor ${sel.index}`, () => { if (sel.sc.actors.length >= GAME_MAX.actors) return `the scene has ${sel.sc.actors.length} actors besides Twinsen, the most the game holds`; c = duplicateActorIn(sel.sc, sel.index); c.x = Math.max(-32768, Math.min(32767, c.x + 512)); })) selectSceneThing({ sc: sel.sc, kind: 'actor', index: c.index });
}
for (const [id, field, label] of [['apX', 0, 'x'], ['apY', 1, 'y'], ['apZ', 2, 'z']]) opt(id).addEventListener('change', e => {
  const v = Math.round(+e.target.value); if (!Number.isFinite(v)) return;
  editSel(`set ${label}`, s => { const q = selPos(s); q[field] = v; setSelPos(s, q); });
});
for (const [id, key, lo, hi] of [['apBeta', 'beta', 0, 4095], ['apFile3d', 'file3d', -1, 32767], ['apBody', 'body', 0, 255], ['apAnim', 'anim', 0, 32767], ['apSprite', 'sprite', 0, 32767],
  ['apLife', 'life', 0, 255], ['apArmour', 'armour', 0, 255], ['apHit', 'hit', 0, 255], ['apMove', 'move', 0, 255], ['apSpeed', 'rotSpeed', -32768, 32767]]) opt(id).addEventListener('change', e => {
  const o = selActor(sceneEdit.sel), v = Math.round(+e.target.value); if (!o || !Number.isFinite(v)) return;
  editSel(`set ${key}`, () => { o[key] = key === 'beta' ? ((v % 4096) + 4096) % 4096 : Math.max(lo, Math.min(hi, v)); });
});
opt('apFlags').addEventListener('change', e => { const o = selActor(sceneEdit.sel), v = parseInt(e.target.value, 16); if (!o || !Number.isFinite(v)) return; editSel('set flags', () => { o.flags = v >>> 0; }); });
opt('apChecks').innerHTML = ACTOR_FLAG_NAMES.map(([b, n]) => `<label><input type="checkbox" data-bit="${b}"> ${esc(n)}</label>`).join('');
opt('apChecks').addEventListener('change', e => { const b = +e.target.dataset.bit, o = selActor(sceneEdit.sel); if (!o) return; editSel(`${e.target.checked ? 'set' : 'cleared'} "${ACTOR_FLAG_NAMES.find(x => x[0] === b)[1]}"`, () => { o.flags = e.target.checked ? (o.flags | (1 << b)) >>> 0 : (o.flags & ~(1 << b)) >>> 0; }); });
opt('apGiveChecks').innerHTML = ACTOR_GIVES.map(([b, n]) => `<label><input type="checkbox" data-bit="${b}"> ${esc(n)}</label>`).join('');
opt('apGiveChecks').addEventListener('change', e => { const b = +e.target.dataset.bit, o = selActor(sceneEdit.sel); if (!o) return; editSel(`${e.target.checked ? 'gives' : 'no longer gives'} ${ACTOR_GIVES.find(x => x[0] === b)[1]}`, () => { o.options = e.target.checked ? (o.options | (1 << b)) : (o.options & ~(1 << b)); }); });
for (const [id, key, lo, hi, label] of [['apBonus', 'bonus', 0, 255, 'how many it gives'], ['apColour', 'colour', 0, 255, 'speech colour']]) opt(id).addEventListener('change', e => {
  const o = selActor(sceneEdit.sel), v = Math.round(+e.target.value); if (!o || !Number.isFinite(v)) return;
  editSel(`set ${label}`, () => { o[key] = Math.max(lo, Math.min(hi, v)); });
});
opt('apMove').innerHTML = MOVE_NAMES.map((n, i) => `<option value="${i}">${i} · ${n}</option>`).join('');
opt('apAnim').innerHTML = ANIM_SLOTS.map((n, i) => `<option value="${i}">${i} · ${esc(n)}</option>`).join('');
opt('apDup').addEventListener('click', duplicateSceneSel);
opt('apModel').addEventListener('click', () => editActorModel(sceneEdit.sel));
opt('apDel').addEventListener('click', deleteSceneSel);
opt('apClear').addEventListener('click', () => { const o = selActor(sceneEdit.sel); if (!o) return;
  editSel('cleared scripts', () => { o.trackScript = { at: -1, size: 1, bytes: new Uint8Array([0]) }; o.lifeScript = { at: -1, size: 1, bytes: new Uint8Array([0]) }; }); });
opt('apScripts').addEventListener('click', () => { const sel = sceneEdit.sel; if (!sel || sel.kind === 'point') return; const sc = sel.sc, i = sel.kind === 'hero' ? 0 : sel.index;
  if (scriptView.open && scriptView.scene === sc && scriptView.actor === i) setScriptsOpen(false); else showScripts(sc, i);   // (beside the actor: the tool stays)
  actorListSync(); });
opt('apUndo').addEventListener('click', () => sceneUndo(false));
opt('apRedo').addEventListener('click', () => sceneUndo(true));
// saving
function buildEditedScenes() {
  const E = state.sceneHqr; if (!E) throw new Error('SCENE.HQR is not open');
  const replace = new Map(), changed = [], d0 = hqrEntryData(E[0]), max0 = new DataView(d0.buffer, d0.byteOffset, d0.byteLength).getUint32(0, true);
  let max = max0;
  for (const n of [...sceneEdit.changed].sort((a, b) => a - b)) {
    const sc = state.scenes[n], data = writeScene(sc), orig = hqrEntryData(E[n + 1]), fileSum = parseScene(orig, n).checksum;
    new DataView(data.buffer).setUint32(data.sumAt, fileSum, true);   // (compared with the file as the file has it)
    if (data.length === orig.length && data.every((v, i) => v === orig[i])) continue;
    new DataView(data.buffer).setUint32(data.sumAt, sceneSum(data, fileSum), true);
    { const why = sceneOverLimits(sc, data); if (why) throw new Error(`scene ${n}: ${why}`); }
    const back = parseScene(data, n);   // read it back as the viewer reads the game's file
    if (!back.exact || String(writeScene({ ...back, raw: data })) !== String(data) || back.actors.length !== sc.actors.length) throw new Error(`scene ${n} did not read back`);
    replace.set(n + 1, packEntry(data)); changed.push(n); max = Math.max(max, data.length);
  }
  if (max > max0) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, max, true); replace.set(0, { size: 4, packed: b, method: 0 }); }
  return { out: rebuildHqr(E, replace), changed, max, max0 };
}
function saveScenes() {
  let res; try { res = buildEditedScenes(); } catch (err) { status(`Could not save: ${err.message}`, true); return; }
  if (!res.changed.length) { status('No scene differs from the file you opened.'); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([res.out], { type: 'application/octet-stream' }));
  a.download = (state.sceneName || 'SCENE.HQR').split(/[\\/]/).pop(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  sceneEdit.unsaved = false;
  status(`Saved ${a.download} with scene${res.changed.length > 1 ? 's' : ''} ${res.changed.join(', ')} changed${res.max > res.max0 ? ` · largest scene ${res.max0} → ${res.max} bytes (entry 0 raised)` : ''}. Saved games made inside a changed scene put Twinsen back at its start. Keep a copy of your original first.`);
}
opt('sceneSave').addEventListener('click', saveScenes);

