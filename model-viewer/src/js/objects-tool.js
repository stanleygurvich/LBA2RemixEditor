/* --- One panel for objects and lights (the Objects tool). Add things from its bar; find anything on the island in its
   list (nearest the view first: objects, lights, kits), and change whatever is picked in one place underneath: where it
   stands, its model, its light and its look. A click on an object, a light (or its icon) or an actor picks it; the
   gizmo moves the object, or its light when the light is what you picked. What you see is what the game time shows:
   lamps shine at dusk and night (the panel says so, and offers to show the night). --- */
lightEdit.focus = 'object';
const omCfg = { f: 'all', q: '' };
try { const j = JSON.parse(localStorage.getItem('lba2.om') || 'null'); if (j && typeof j === 'object') { if (['all', 'obj', 'light', 'kit', 'grp'].includes(j.f)) omCfg.f = j.f; } } catch { }
const saveOm = () => { try { localStorage.setItem('lba2.om', JSON.stringify({ f: omCfg.f })); } catch { } };
const editorHidden = new WeakSet();   // objects hidden while you work (the editor only)
const actorTwin = new WeakMap(), twinChecked = new WeakSet();   // decor → 'scene S actor A' it doubles
function hideActorTwins() {
  const O = isleLayers.objects, A = isleLayers.actors; if (!O || !A) return;
  const acts = [], v = new THREE.Vector3(), box = new THREE.Box3(), sz = new THREE.Vector3();
  for (const g of A.children) {
    const a = g.userData.actor; if (!a || a.hero || !g.children.some(c => c.isMesh && actorMat.includes(c.material))) continue;
    g.getWorldPosition(v); box.setFromObject(g); box.getSize(sz);
    acts.push({ p: v.clone(), r: Math.max(sz.x, sz.z), name: `scene ${g.userData.scene ? g.userData.scene.num : '?'} actor ${a.index}` });
  }
  if (!acts.length) return;
  for (const g of O.children) {
    const d = g.userData.decor; if (!d || !(d.numvar < 0) || twinChecked.has(d)) continue;
    twinChecked.add(d);
    g.getWorldPosition(v); box.setFromObject(g); box.getSize(sz); const r = Math.max(sz.x, sz.z);
    const t = acts.find(q => Math.hypot(q.p.x - v.x, q.p.z - v.z) < 300 && Math.abs(q.p.y - v.y) < 600 && r > q.r * 0.6 && r < q.r * 1.6);
    if (t) { actorTwin.set(d, t.name); editorHidden.add(d); }
  }
}
function applyHidden() { hideActorTwins(); const L = isleLayers.objects; if (!L) return; for (const g of L.children) { const d = g.userData.decor; if (d) g.visible = !editorHidden.has(d); } }
// the light is what the gizmo and the keys move: a light you put down, a glowing face, or an object's light picked by its icon
function lightFocused() {
  const s = lightEdit.sel;
  return state.mode === 'isle' && isleEdit.tool === 'objects' && !!s && (!(objEdit && objEdit.on) || (selOfEdited(s) && lightEdit.focus === 'light')) && !(kitEdit && (kitEdit.open || kitEdit.sel))
    && (s.kind === 'free' || s.kind === 'emit' || lightEdit.focus === 'light' || !isleEdit.sel) && !!lightBase(s);
}
// the light picked: a light put down or a glowing face stands alone (no object picked with it)
function pickLightSel(sel, focus) {
  if (sel && msel && (msel.objs.size || msel.lights.size || msel.group)) mselClear(true);
  if (kitEdit && kitEdit.sel && !kitEdit.open) { kitEdit.sel = null; kitHelper(); }
  isleEdit.sel = sel && sel.kind === 'decor' ? sel.d : null; updateSelHelper();
  lightEdit.sel = sel; lightEdit.focus = focus || 'light';
  updateIsleUi(); updateLightSel();
}
// a light put down, near the pointer (within 24 pixels), or -1
function freeLightNear(cx, cy) {
  const isle = state.isleShown; if (!isle) return -1;
  const r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3(); let best = -1, bd = 24;
  (lampCfg.free.get(isle.name) || []).forEach((f, i) => {
    const q = f.ofs || [0, 0, 0]; v.set(f.p[0] + q[0], f.p[1] + q[1], f.p[2] + q[2]).project(camera); if (v.z > 1) return;
    const d = Math.hypot((v.x + 1) / 2 * r.width + r.left - cx, (1 - v.y) / 2 * r.height + r.top - cy);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}
// a click with the Objects tool (the raycaster already set): an object, an actor, a light you put down, or nothing
function scenePick(e) {
  const isle = state.isleShown; if (!isle) return;
  if (mselClick(e)) return;   // Ctrl+click: one more (or one less) picked; a grouped thing: its group
  const fi = freeLightNear(e.clientX, e.clientY);
  if (fi >= 0) { pickLightSel({ kind: 'free', i: fi }); status(`${lightName({ kind: 'free', i: fi })}. The arrows move it; Delete removes it.`); return; }
  const targets = [isleLayers.objects, isleLayers.actors].filter(x => x && x.visible);
  const hit = raycaster.intersectObjects(targets, true).find(h => { let o = h.object; while (o && !o.userData.decor && !o.userData.actor) o = o.parent; return o && o.visible; });
  let o = hit && hit.object; while (o && !o.userData.decor && !o.userData.actor) o = o.parent;
  if (!o) { selectDecor(null); lightEdit.sel = null; updateLightSel(); updateIsleUi(); return; }
  if (o.userData.decor) {
    const d = o.userData.decor, cp = clickedPart({ key: decorKey(isle, o.userData.section, d), g: o }, hit);
    if (cp) lastClick = cp;
    selectDecor(d);   // moving is the gizmo's (or the keys'): a click only picks
    return;
  }
  const th = { key: actorKey(isle, o), g: o, actor: true }, cp = clickedPart(th, hit); if (cp) lastClick = cp;
  pickLightSel({ kind: 'actor', key: th.key }, 'light');
  status(`${thingName(th)}${thingLight(isle, th) ? ' (a light)' : ''}. Move actors with the Actors tool; its light and look are here.`);
}
// a click while adding a light: where it goes (the ground, a wall, an object), or the face that glows
function lightAddClick(e) {
  const targets = [isleLayers.objects, isleLayers.actors, isleLayers.terrain].filter(x => x && x.visible !== false);
  const hit = raycaster.intersectObjects(targets, true)[0] || null;
  editLightClick(hit, e);
  const s = lightEdit.sel;
  if (s && (s.kind === 'free' || s.kind === 'emit')) pickLightSel(s, 'light');
}
// adding lights: Enhanced lighting and the lights come on (lights only show with them)
const setLightAdding0 = setLightAdding;
setLightAdding = function (m) {
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  if (isleEdit.adding) { isleEdit.adding = false; removeGhost(); }
  if (lightEdit.adding !== m) {
    if (!lightCfg.on) { opt('optEnh').checked = true; opt('optEnh').dispatchEvent(new Event('change')); }
    if (!lampCfg.on) { opt('optLights').checked = true; opt('optLights').dispatchEvent(new Event('change')); }
  }
  setLightAdding0(m); updateIsleUi();
};

/* the list: everything on the island, nearest what you look at first */
const omState = { items: new Map(), at: 0, sig: '', thumbsFor: null };
const EYE = '<svg viewBox="0 0 16 16" width="13" height="13"><path d="M1 8s2.6-5 7-5 7 5 7 5-2.6 5-7 5-7-5-7-5z" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="2.2" fill="currentColor"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 16 16" width="13" height="13"><path d="M1 8s2.6-5 7-5 7 5 7 5-2.6 5-7 5-7-5-7-5z" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".5"/><path d="M2 14L14 2" stroke="currentColor" stroke-width="1.6"/></svg>';
function rgbCss(c) { return `rgb(${c.map(v => Math.round(Math.min(1, v) * 255)).join(',')})`; }
function omItems() {
  const isle = state.isleShown; if (!isle || !isle.parsed || !isleEdit.groupOf) return [];
  const t = controls.target, out = [], f = omCfg.f, dist = (x, z) => (x - t.x) ** 2 + (z - t.z) ** 2;
  const lights = f === 'kit' ? [] : collectLights(isle, t, 0), lit = new Map(lights.map(q => [q[8], q]));
  const word = { free: 'light', mood: 'mood light', face: 'glowing face', thing: 'lamp', actor: 'actor light' };
  if (f === 'all' || f === 'obj') for (const sec of isle.parsed.sections) for (const d of sec.decors) {
    const key = decorKey(isle, sec, d), un = uniqObjs.has(key), RK = un ? key : modelLookKey(isle, d.body), x = sec.cx * SECTION + d.x, z = sec.cz * SECTION + d.z, L = lit.get(key);
    const mk = [isle.obl && isle.obl[d.body] && (isle.obl[d.body].added || (isle.oblDirty && isle.oblDirty.has(d.body))) ? '✎' : '', objLook.has(RK) ? '◐' : '', (lampCfg.inst.get(RK) || {}).emits?.length ? '✦' : ''].join('');
    out.push({ k: 'o:' + key, type: 'obj', d, sec, key, x, y: d.y, z, dd: dist(x, z), name: `${modelName(state.isleShown, d.body)}${mk ? ' ' + mk : ''}`, sub: `section ${sec.cx},${sec.cz}${un ? ' · unique' : ''}${actorTwin.has(d) ? ` · later state of ${actorTwin.get(d)}` : ''}${grpTag(isle, groupOfDecor(d))}`, col: L ? L[5] : null, hidden: editorHidden.has(d), uniq: un });
  }
  if (f === 'all' || f === 'light') for (const q of lights) {
    const kind = q[9].kind; if (kind === 'thing' && f === 'all') continue;
    if (String(q[8]).startsWith('kit:')) continue;   // an object that is a light: its own row has the bulb
    const s = lightSelOf(isle, q[8]);
    out.push({ k: 'l:' + q[8], type: 'light', key: q[8], x: q[0], y: q[1], z: q[2], dd: q[3], name: s ? lightName(s) : q[8], sub: (word[kind] || 'light') + (s && s.kind === 'free' ? grpTag(isle, groupOfLight(freeListOf(isle)[s.i])) : ''), col: q[5], mood: !!q[9].mood });
  }
  if (f === 'all' || f === 'obj' || f === 'grp') for (const g of isleGroups(isle)) {
    const L = grpLive.get(g.id), c = L && groupCenter(L); if (!c) continue;
    out.push({ k: 'g:' + g.id, type: 'group', g, x: c[0], y: c[1], z: c[2], dd: dist(c[0], c[2]), name: g.name, sub: `group · ${groupWords(L)}` });
  }
  if ((f === 'all' || f === 'kit') && kitEdit) for (const pl of kitPlaced(isle)) {
    const kit = kitById(pl.kit); if (!kit) continue;
    out.push({ k: 'k:' + pl.id, type: 'kit', pl, x: pl.x, y: pl.y, z: pl.z, dd: dist(pl.x, pl.z), name: kit.name, sub: `kit · ${kit.parts.length} part${kit.parts.length === 1 ? '' : 's'}` });
  }
  const q = omCfg.q.trim().toLowerCase();
  const keep = !q ? out : out.filter(it => /^\d+$/.test(q) ? (it.d ? String(it.d.body) === q : it.name.toLowerCase().includes(q))
    : (it.name + ' ' + it.sub + (it.col ? ' light lamp' : '')).toLowerCase().includes(q));
  return keep.sort((a, b) => a.dd - b.dd);
}
function omSelKey() {
  if (kitEdit && kitEdit.sel && !kitEdit.open) return 'k:' + kitEdit.sel.id;
  const isle = state.isleShown, s = lightEdit.sel;
  if (s && (s.kind === 'free' || s.kind === 'emit' || s.kind === 'actor' || (lightEdit.focus === 'light' && omCfg.f === 'light'))) return 'l:' + selKey(s);
  if (isleEdit.sel && isle) { const sec = secOfDecor(isle.parsed, isleEdit.sel); if (sec) return (omCfg.f === 'light' ? 'l:' : 'o:') + decorKey(isle, sec, isleEdit.sel); }
  return '';
}
const OM_MAX = 120;
function omRender(force) {
  const list = opt('omList'), isle = state.isleShown; if (!list || !isle) return;
  const items = omItems(), sk = omSelKey();
  if (isle.obl && omState.thumbsFor !== isle) { omState.thumbsFor = isle; const ns = [...new Set(isle.parsed.sections.flatMap(s => s.decors.map(d => d.body)))]; modelThumbs(isle, ns); }
  const shown = items.slice(0, OM_MAX);
  const sig = omCfg.f + '|' + omCfg.q + '|' + sk + '|' + msel.ver + '|' + items.length + '|' + shown.map(it => it.k + (it.hidden ? 'h' : '') + (it.uniq ? 'u' : '') + (it.col ? it.col.join() : '')).join(',');
  if (!force && sig === omState.sig) return; omState.sig = sig;
  omState.items = new Map(items.map(it => [it.k, it]));
  const icon = it => it.type === 'obj' ? `<span class="om-ic"><img src="${mThumbs.url.get(it.d.body) || ''}" alt="">${it.col ? `<i class="om-bulb" style="background:${rgbCss(it.col)}"></i>` : ''}</span>`
    : it.type === 'light' ? `<span class="om-ic"><i class="om-dot${it.mood ? ' mood' : ''}" style="background:${rgbCss(it.col)};color:${rgbCss(it.col)}"></i></span>`
    : it.type === 'group' ? '<span class="om-ic om-kit om-grp">⧉</span>' : '<span class="om-ic om-kit">▣</span>';
  const count = { all: 'things', obj: 'objects', light: 'lights', kit: 'kits', grp: 'groups' }[omCfg.f];
  list.innerHTML = (items.length ? '' : `<div class="om-none">${omCfg.q ? 'Nothing matches.' : omCfg.f === 'light' ? 'No lights here yet: + Light, + Mood or + Glow.' : omCfg.f === 'kit' ? 'No kits placed on this island.' : omCfg.f === 'grp' ? 'No groups yet: Ctrl+click two or more things (an object and a light, say), then Group.' : 'Nothing here yet.'}</div>`)
    + shown.map(it => `<div class="om-row${it.k === sk || mselHas(it) ? ' on' : ''}${it.hidden ? ' off' : ''}${it.uniq ? ' om-uniq' : ''}" data-k="${esc(it.k)}" title="Click: pick it · Ctrl+click: pick it too (Shift+click: a range) · double-click: go to it">${icon(it)}<span class="om-name">${esc(it.name)}</span><span class="om-sub">${esc(it.sub)}</span>`
      + (it.type === 'obj' ? `<button class="om-eye" data-act="eye" title="${it.hidden ? 'Show it again' : 'Hide it while you work (in the editor only)'}">${it.hidden ? EYE_OFF : EYE}</button>` : '') + '</div>').join('')
    + (items.length > OM_MAX ? `<div class="om-none">${items.length - OM_MAX} more ${count} further away: look elsewhere or type to find them.</div>` : '');
  opt('omCount').textContent = items.length ? `${items.length} ${count === 'things' ? (items.length === 1 ? 'thing' : 'things') : count}` : '';
  const on = list.querySelector('.om-row.on'); if (on && force !== 'keep') on.scrollIntoView({ block: 'nearest' });
}
function omFrame() {
  const now = performance.now();
  if (state.mode !== 'isle' || isleEdit.tool !== 'objects' || opt('islePanel').hidden || opt('islePanel').classList.contains('folded') || now - omState.at < 350) return;
  omState.at = now; omRender(false);
}
function omPick(it) {
  if (!it) return;
  msel.last = it.k;
  if (it.type === 'group') { pickGroup(it.g.id); omRender('keep'); return; }
  if (msel.objs.size || msel.lights.size || msel.group) mselClear(true);
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  if (kitEdit && kitEdit.open) closeKit();
  if (it.type === 'obj') { lightEdit.focus = 'object'; selectDecor(it.d); }
  else if (it.type === 'light') grabLight(it.key);
  else if (it.type === 'kit') { lightEdit.sel = null; selectDecor(null); selectKit(it.pl); updateLightSel(); }
  omRender('keep');
}
function goTo(x, y, z) { const d = controls.target.clone().sub(camera.position); controls.target.set(x, y, z); camera.position.copy(controls.target).sub(d); controls.update(); }
opt('omList').addEventListener('click', e => {
  const row = e.target.closest('.om-row'); if (!row) return;
  const it = omState.items.get(row.dataset.k); if (!it) return;
  if (e.target.closest('[data-act="eye"]')) {
    if (editorHidden.has(it.d)) editorHidden.delete(it.d); else editorHidden.add(it.d);
    applyHidden(); omRender(true); status(editorHidden.has(it.d) ? `Model ${it.d.body} hidden while you work (only in the editor; the eye shows it again).` : `Model ${it.d.body} shown again.${actorTwin.has(it.d) ? ` It stands where ${actorTwin.get(it.d)} stands (the game shows it only once game variable ${-it.d.numvar} is set), so the two overlap.` : ''}`);
    return;
  }
  if ((e.ctrlKey || e.metaKey || e.shiftKey) && (it.type === 'obj' || it.type === 'light')) { mselListClick(it, e.shiftKey && !(e.ctrlKey || e.metaKey)); return; }
  omPick(it);
});
opt('omList').addEventListener('dblclick', e => { const row = e.target.closest('.om-row'), it = row && omState.items.get(row.dataset.k); if (it && !e.target.closest('[data-act]')) goTo(it.x, it.y, it.z); });
document.querySelectorAll('#omChips button').forEach(b => b.addEventListener('click', () => { omCfg.f = b.dataset.f; saveOm(); omChips(); omRender(true); }));
function omChips() { document.querySelectorAll('#omChips button').forEach(b => b.classList.toggle('on', b.dataset.f === omCfg.f)); opt('omBox').classList.toggle('f-kit', omCfg.f === 'kit'); }
opt('omFind').addEventListener('input', e => { omCfg.q = e.target.value; omRender(true); });
opt('omFind').addEventListener('keydown', e => {
  if (e.key === 'Enter') { const r = opt('omList').querySelector('.om-row'); if (r) { const it = omState.items.get(r.dataset.k); omPick(it); if (it) goTo(it.x, it.y, it.z); } }
  if (e.key === 'Escape') { e.target.value = ''; omCfg.q = ''; omRender(true); e.target.blur(); }
  e.stopPropagation();
});
omChips();

