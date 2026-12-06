/* --- Right-click on an object (a click, not a drag: right-drag still turns the view): what you can do with it --- */
const ctxm = { down: null, hit: null };
renderer.domElement.addEventListener('pointerdown', e => { if (e.button === 2) ctxm.down = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
renderer.domElement.addEventListener('contextmenu', e => {
  e.preventDefault();
  const dn = ctxm.down; ctxm.down = null;
  if (!dn || Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 5 || performance.now() - dn.t > 600) return;   // it was a drag
  if (state.mode !== 'isle' || !state.isleShown || (play && play.on) || !isleLayers.objects) return;
  if (objEdit && objEdit.on && objEdit.mesh) { const pi = editHit(e); if (pi !== null) { ctxEditOpen(e.clientX, e.clientY, pi); return; } }   // editing: the piece under the mouse
  isleRay(e);
  { const k = kitRayHit(); if (k) { ctxKitOpen(e.clientX, e.clientY, k); return; } }   // a kitbash piece in front
  const hit = raycaster.intersectObject(isleLayers.objects, true).find(h => { let g = h.object; while (g && !(g.userData && g.userData.decor)) g = g.parent; return g && g.visible; });
  { const ah = isleLayers.actors && isleLayers.actors.visible ? raycaster.intersectObject(isleLayers.actors, true).find(h => { let g = h.object; while (g && !(g.userData && g.userData.actor)) g = g.parent; return g && g.visible; }) : null;
    if (ah && (!hit || ah.distance < hit.distance)) { let g = ah.object; while (g && !(g.userData && g.userData.actor)) g = g.parent; ctxActorOpen(e.clientX, e.clientY, g); return; } }   // an actor in front
  { const gems = emitters && emitters.root ? [...emitters.live.values()].filter(L => L.marker.visible).map(L => L.gem) : [];
    const eh = gems.length ? raycaster.intersectObjects(gems, false)[0] : null;
    if (eh) { ctxEmitterOpen(e.clientX, e.clientY, eh.object.userData.emitter); return; } }   // an emitter's gem (drawn over everything)
  { const hh = heroSpot && heroSpot.g && heroSpot.g.visible ? raycaster.intersectObject(heroSpot.g, true)[0] : null;
    if (hh && (!hit || hh.distance < hit.distance)) { ctxHeroSpotOpen(e.clientX, e.clientY); return; } }   // Twinsen standing there
  if (!hit) {   // bare ground, or open water (where a section can be made)
    const gh = groundHit(); if (gh) { ctxGroundOpen(e.clientX, e.clientY, gh.point); return; }
    const sp = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()), cx = sp && Math.floor(sp.x / SECTION), cz = sp && Math.floor(sp.z / SECTION);
    if (sp && cx >= 0 && cx < 16 && cz >= 0 && cz < 16 && !sectionAt(state.isleShown.parsed, cx, cz)) ctxSeaOpen(e.clientX, e.clientY, cx, cz, sp); else ctxClose(); return;
  }
  let g = hit.object; while (g && !(g.userData && g.userData.decor)) g = g.parent;
  ctxOpen(e.clientX, e.clientY, g, hit);
});
function ctxClose() { opt('ctxMenu').hidden = true; ctxm.hit = null; }
function ctxActorOpen(x, y, g) {
  const isle = state.isleShown, key = actorKey(isle, g), a = g.userData.actor, sc = g.userData.scene, rec = lampCfg.inst.get(tk({ key })) || {}, has = !!rec.beacons, isLight = !!thingLight(isle, { key, g, actor: true });
  ctxm.hit = { actorHit: { key, g, actor: true, sc, index: a.index, hero: !!a.hero } };
  ctxShow(x, y, { title: a.hero ? "Twinsen's start" : `Actor ${a.index}`, sub: sc ? `scene ${sc.num}` : '', groups: [
    [CM('apick', 'Pick it', { icon: '⌖', tip: 'Its place, body and moves in the Actors panel' }), sc && state.scenes ? CM('ascripts', 'Read its scripts', { icon: '☰', tip: 'Its Life and Track scripts beside the Actors panel' }) : null,
      sc && !a.hero ? { label: 'Edit its model', icon: '✎', sub: [CM('amodelhere', 'Here, on the island', { icon: '⌂', tip: "Where it stands, with the island editor's tools: its pieces, colours and bones, the gizmo, scale, delete" }), CM('amodel', 'In the model editor', { icon: '⬢', tip: 'Paint, points, spheres, eyes, head; ← Back returns here' })] } : null],
    [CM('alight', isLight ? 'Light settings' : 'Make it a light', { icon: '✺', tip: isLight ? 'Its light, in the panel' : 'This actor gives light from now on' }), CM('beacons', 'Beacons', { on: has, tip: has ? 'Take its blinking beacon lights off' : 'Put blinking beacon lights on it' })]] });
}
// an actor's model in the model editor (editing on), and the way back to the place, the tool and the actor
const modelBack = { at: null };
function editActorModel(sel) {
  const o = sel && sel.kind === 'actor' ? selActor(sel) : null, m = o && !(o.flags & SPRITE_3D) ? actorModel(o) : null;
  if (!m) { status(o ? 'This actor is a sprite: it has no 3D model.' : 'Pick an actor first.', true); return; }
  const i = state.list.findIndex(x => x.isBody && x.archive && /^BODY/i.test(x.archive.name) && x.entry.index === m.bodyNum);
  if (i < 0) { status(`BODY.HQR #${m.bodyNum} is not open.`, true); return; }
  modelBack.at = { mode: state.mode, isle: state.isleShown && state.isleShown.name, room: state.roomShown, tool: isleEdit.tool, sel, cam: [camera.position.clone(), controls.target.clone()] };
  select(i); setModelEdit(true); if (opt('optModelEdit')) opt('optModelEdit').checked = true;
  const b = opt('backToScene'); b.hidden = false; b.textContent = `← Back to ${selName(sel)}`;
  status(`BODY.HQR #${m.bodyNum}, ${selName(sel)}'s model, editing on: every character using it changes. ← Back (top bar) returns to the scene.`);
}
function backToScene() {
  const b = modelBack.at; modelBack.at = null; opt('backToScene').hidden = true; if (!b) return;
  if (modelEdit.on) { setModelEdit(false); if (opt('optModelEdit')) opt('optModelEdit').checked = false; }
  const after = () => { if (b.tool && state.mode === 'isle') setIsleTool(b.tool); if (b.sel) selectSceneThing(b.sel); if (b.cam) { camera.position.copy(b.cam[0]); controls.target.copy(b.cam[1]); controls.update(); } };
  if (b.mode === 'isle' && b.isle) { selectIsland(b.isle); setTimeout(after, 500); }
  else if (b.mode === 'room' && b.room !== undefined) { showRoom(b.room); setTimeout(after, 300); }
}
opt('backToScene').addEventListener('click', backToScene);
function actorMenuAct(a, h) {
  if (a === 'beacons') { toggleBeacons(h); return; }
  if (a === 'amodel' && h.sc && !h.hero) { editActorModel({ kind: 'actor', sc: h.sc, index: h.index }); return; }
  if (a === 'amodelhere' && h.sc && !h.hero) {   // its model edited where it stands, with the island editor's tools
    const src = actorModelSrc(state.isleShown, h.sc, h.index); if (!src) { status('This actor has no 3D model here (a sprite, or BODY.HQR is not open).', true); return; }
    if (isleEdit.tool !== 'objects') setIsleTool('objects'); startObjEdit(src, null); dockShow(); updateIsleUi(); return;
  }
  if ((a === 'apick' || a === 'ascripts') && h.sc) {   // the Actors tool, it picked there (and its scripts beside it)
    const sel = h.hero ? { kind: 'hero', sc: h.sc } : { kind: 'actor', sc: h.sc, index: h.index };
    if (state.mode === 'isle' && isleEdit.tool !== 'actors') setIsleTool('actors'); selectSceneThing(sel); dockShow();
    if (a === 'ascripts') showScripts(h.sc, h.hero ? 0 : h.index);
    return;
  }
  if (a === 'alight' || a === 'alights') {   // its light in Edit lights (made one first when asked)
    if (isleEdit.tool !== 'lights') setIsleTool('lights'); dockShow();
    lightEdit.sel = { kind: 'actor', key: h.key }; updateLightSel();
    if (a === 'alight' && opt('lsMakeRow') && !opt('lsMakeRow').hidden) opt('lsMake').click();
    else if (a === 'alights') { const b = (lampCfg.inst.get(tk({ key: h.key })) || {}).beacons; if (b && b.length) { lightEdit.sel = lightSelOf(state.isleShown, h.key + '|b0'); updateLightSel(); status('Its beacons are lights: pick each in the list or by its icon.'); } }
  }
}
function ctxKitOpen(x, y, k) {
  const kit = kitById(k.pl.kit), p = k.part, nm = p ? (p.name || (p.from >= 0 ? `model ${p.from}` : `part ${p.id}`)) : '';
  ctxm.hit = { kitHit: k };
  ctxShow(x, y, { title: kit ? kit.name : 'Kitbash', sub: p ? `kitbash · ${nm}` : 'kitbash', groups: [
    [CM('kopen', 'Open the kitbash', { icon: '❖', key: 'Enter', tip: 'Move, turn, add and remove its parts' }), p ? CM('kedit', 'Edit this part…', { icon: '✎', tip: "The kit's own copy of its model" }) : null,
      p ? CM('klight', p.emits && p.emits.length ? 'Its glow…' : 'Make this part glow', { icon: '✺', tip: 'The part glows and lights the place' }) : null],
    [CM('kground', 'On the ground', { icon: '⤓', key: 'G' })],
    [CM('kdel', 'Take it off the island', { icon: '✕', key: 'Del', danger: true, tip: 'The kit itself stays in the build menu (B > Kits)' })]] });
}
function kitMenuAct(a, k) {
  if (a === 'kedit' || a === 'klight' || a === 'kopen') dockShow();
  if (a === 'kedit') { kitEditPartAt(k); return; }
  if (a === 'klight') {   // the whole part glows (pick faces in its editor first for only those), lighting the place
    kitEditPartAt(k); const t = meMatTarget();
    if (t && t.kit) { if (k.part.emits && k.part.emits.length) { kitEdit.glowIdx = 0; updateMeMat(); status('Its light: colour, strength and reach are in the panel (Glow 1).'); } else kitGlow(t); }
    return;
  }
  if (a === 'kopen') { selectKit(k.pl); openKit(k.pl); return; }
  if (a === 'kground') { selectKit(k.pl); kitGround(); return; }
  if (a === 'kdel') { if (kitEdit.open) closeKit(); selectKit(k.pl); kitKey({ key: 'Delete', preventDefault() { } }); }
}
// a right-click menu, compact: a title, a row of small tool buttons, labelled rows of pill buttons, and the rest folded
// under More. spec = { title, sub, tools: [[act, icon, tip, cls]], rows: [[label, [[act, text, tip, on]]]], more: [[act, text, tip]] }
// (ctxShow: see the right-click menus at the end of the page)
function ctxOpen(x, y, g, hit) {
  const isle = state.isleShown, d = g.userData.decor, sec = g.userData.section, key = decorKey(isle, sec, d);
  const cp = clickedPart({ key, g }, hit), col = cp ? cp.col : null, copies = isle.parsed.sections.reduce((n, s) => n + s.decors.filter(q => q.body === d.body).length, 0);
  const un = uniqObjs.has(key), W = un ? ' (this one)' : copies > 1 ? ' (every copy)' : '', mk = objLook.get(recKey(isle, sec, d)), isGlass = mk && mk.part === col && mk.glass > 0, isSee = mk && mk.part === col && !(mk.glass > 0);
  ctxm.hit = { g, d, sec, key, hit, cp };
  const rec = lampCfg.inst.get(tk({ key, rk: recKey(isle, sec, d) })) || {}, isLight = !!decorLight(isle, sec, d), beacons = !!rec.beacons;
  const look = col !== null ? [CM('glass', 'Glass', { on: isGlass, tip: (isGlass ? `Make colour ${col} solid again` : `Make colour ${col} glass`) + W }), CM('see', 'See-through', { on: isSee, tip: `Colour ${col} see-through${W}` }),
      CM('mcopy', 'Copy its look', { icon: '⧉', tip: 'Copy its material' }), matClip ? CM('mpaste', 'Paste the look', { icon: '⎘', tip: `Paste the material on colour ${col}${W}` }) : null] : [CM('mcopy', 'Copy its look', { icon: '⧉', tip: 'Copy its material' })];
  ctxShow(x, y, { title: modelName(state.isleShown, d.body), sub: [copies > 1 ? `${copies} copies` : '', un ? 'unique' : '', col !== null ? `colour ${col}` : ''].filter(Boolean).join(' · '), groups: [
    [CM('edit', 'Edit the model', { icon: '✎', tip: 'Move, turn and scale its pieces' }), CM('swap', 'Change model…', { icon: '⇄' }), CM('mname', 'Name this model…', { icon: '✎', tip: 'A name for it in every list (round tree, market stall…)' }), CM('dup', 'Duplicate', { icon: '❐', key: 'Ctrl+D' }), CM('ground', 'On the ground', { icon: '⤓', key: 'G' })],
    [CM('light', isLight ? 'Light settings' : 'Make it a light', { icon: '✺', tip: isLight ? 'Its light, in the panel' : 'This model gives light from now on' }), CM('glow', 'Glow this face', { icon: '▣', tip: 'The face you clicked glows (a window, a sign)' }),
      CM('beacons', 'Beacons', { on: beacons, tip: beacons ? 'Take its blinking beacon lights off' : 'Put blinking beacon lights on it' }), { label: col !== null ? `Look of colour ${col}` : 'Look', icon: '◐', sub: look }],
    [{ label: 'Copy to', icon: '⧉', sub: [CM('tray', "The builder's tray", { tip: 'To build with in kits' }), CM('kit', 'A kitbash', { tip: 'A copy into the kitbash: click where it goes' })] },
      un ? { label: 'Unique', icon: '◈', sub: [CM('useall', 'Its light and look on every copy'), CM('share', 'Share with its copies again')] } : copies > 1 ? CM('unique', 'Make this one unique', { icon: '◈', tip: 'It keeps its light, glows and look, and from then on changes on its own' }) : null,
      CM('hero', 'Twinsen here (on it)', { icon: '☺' })],
    [CM('hide', 'Hide while I work', { icon: '◌', tip: 'The eye in the list shows it again' }), CM('del', 'Delete', { icon: '✕', key: 'Del', danger: true })]] });
}
opt('ctxMenu').addEventListener('click', e => {
  const b = e.target.closest('button[data-a]'), c = ctxm.hit; if (!b || !c) return;
  if (c.edit) { ctxClose(); editMenuAct(b.dataset.a); return; }
  if (c.room) { ctxClose(); roomMenuAct(b.dataset.a, c); return; }
  if (c.kitHit) { ctxClose(); kitMenuAct(b.dataset.a, c.kitHit); return; }
  if (c.actorHit) { ctxClose(); actorMenuAct(b.dataset.a, c.actorHit); return; }
  if (b.dataset.a === 'newsec' && c.sea) { ctxClose(); newSectionAt(c.sea.cx, c.sea.cz); return; }   // a new section of ground
  if (b.dataset.a === 'dropsecs') { ctxClose(); const n = dropEmptySections(); status(n ? `Dropped ${n} empty section${n > 1 ? 's' : ''} (Ctrl+Z puts them back).` : 'No empty sections to drop.'); return; }
  if (b.dataset.a === 'gen' && c.sea) { ctxClose(); genOpen(c.ground || { x: (c.sea.cx + 0.5) * SECTION, z: (c.sea.cz + 0.5) * SECTION }); return; }   // generate land there
  if (/^sc:/.test(b.dataset.a) && c.ground) { ctxClose(); sculptMenuAct(b.dataset.a, c.ground); return; }   // the ground tools
  if (/^hero/.test(b.dataset.a) && (c.ground || c.heroSpotHit || c.hit)) { ctxClose(); heroMenuAct(b.dataset.a, c); return; }   // Twinsen's spot
  if (/^emit/.test(b.dataset.a) && (c.ground || c.emitterHit || c.hit)) { ctxClose(); emitterMenuAct(b.dataset.a, c); return; }   // emitters
  const a = b.dataset.a, isle = state.isleShown; ctxClose();
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  if (kitEdit && kitEdit.open) closeKit();
  lightEdit.focus = 'object'; selectDecor(c.d);
  if (['light', 'swap', 'edit', 'unique', 'share', 'useall'].includes(a)) dockShow();
  const col = c.cp ? c.cp.col : null, mkey = recKey(isle, c.sec, c.d), W2 = uniqObjs.has(c.key) ? 'this object (it is unique)' : `every copy of model ${c.d.body}`;
  if (a === 'edit') enterObjEdit();
  else if (a === 'tray') copyToTray(oblBytes(isle, c.d.body), null, `${isle.name.slice(0, 4)} ${c.d.body}`, isle.name);
  else if (a === 'light') { if (opt('lsMake') && !opt('lsMake').hidden) opt('lsMake').click(); else status('It is a light already: its settings are in the Light section.'); }
  else if (a === 'swap') opt('ipSwap').click();
  else if (a === 'mname') nameModel(state.isleShown, c.d.body);
  else if (a === 'unique') makeUnique(isle, c.sec, c.d);
  else if (a === 'share') shareAgain(isle, c.sec, c.d);
  else if (a === 'useall') shareToAll(isle, c.sec, c.d);
  else if (a === 'glass' || a === 'see') {
    lookEdit(a === 'glass' ? 'made it glass' : 'made it see-through', () => {
      const lk = objLook.get(mkey);
      if (a === 'glass' && lk && lk.part === col && lk.glass > 0) objLook.delete(mkey);
      else objLook.set(mkey, { op: a === 'glass' ? 0.72 : 0.4, part: col, k: c.cp ? c.cp.k : 0, glass: a === 'glass' ? 0.6 : 0, blend: a === 'glass' ? 1 : 0 });
      saveLooks();
    });
    status(objLook.has(mkey) ? `${a === 'glass' ? 'Glass' : 'See-through'}: colour ${col} of ${W2}. Fine-tune it in Edit the model → Make it.` : `Colour ${col} of ${W2} is solid again.`);
  }
  else if (a === 'glow') addGlowFace(isle, c.g, c.hit, false);
  else if (a === 'mcopy') matCopyObject(isle, c.d, c.key);
  else if (a === 'mpaste') matPasteObject(isle, c);
  else if (a === 'dup') opt('ipDup').click();
  else if (a === 'ground') opt('ipGround').click();
  else if (a === 'kit') opt('ipKitPut').click();
  else if (a === 'beacons') toggleBeacons({ key: c.key, rk: mkey, g: c.g, d: c.d, sec: c.sec });
  else if (a === 'hide') { editorHidden.add(c.d); applyHidden(); if (typeof omRender === 'function') omRender(true); status(`Model ${c.d.body} hidden while you work (only in the editor; the eye in the list shows it again).`); }
  else if (a === 'del') opt('ipDel').click();
});
document.addEventListener('pointerdown', e => { if (!opt('ctxMenu').hidden && !opt('ctxMenu').contains(e.target)) ctxClose(); }, true);
window.addEventListener('keydown', e => { if (e.key === 'Escape' && !opt('ctxMenu').hidden) { ctxClose(); e.stopPropagation(); } }, true);

