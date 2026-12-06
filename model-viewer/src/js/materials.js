/* --- What a part is made of (the model editor's "Make it"): glass and see-through are looks on the part's colour, for
   every copy of the model (or this object only); glow is a glowing face of the picked faces. --- */
function meMatTarget() {
  if (kitEdit && ((objEdit && objEdit.on && objEdit.src && objEdit.src.kind === 'kit') || (!(objEdit && objEdit.on) && kitEdit.open && kitEdit.part !== null))) return kitMatTarget();
  const isle = state.isleShown, d = objEdit.d, lay = objEdit.layer;
  if (!objEdit.on || !isle || !d || !objEdit.src || objEdit.src.kind !== 'obl') return null;
  const g = isleEdit.groupOf.get(d), sec = secOfDecor(isle.parsed, d); if (!g || !sec) return null;
  const items = lay && lay.items || [], cols = new Set(items.map(x => x.col).filter(c => c !== null && c !== undefined).map(c => c & 255));   // the drawn colour (the model keeps flags above it)
  // what you picked is what it acts on: nothing or the whole model → the whole model; a colour (Alt+click) → every face of
  // that colour; pieces, single faces (Ctrl+click) or groups → exactly those faces
  const col = !items.length || items.some(x => x.kind === 'all') ? null : items.every(x => x.kind === 'colour') && cols.size === 1 ? [...cols][0] : lay.polys && lay.polys.length ? faceKeyOf(lay.polys) : null;
  let k = 0; if (col !== null && !partInfo(g, 0, col)) k = partInfo(g, 1, col) ? 1 : -1;
  return { isle, d, g, sec, lay, col, k, key: recKey(isle, sec, d) };
}
function updateMeMat() {
  placeMatBox(); { const pb = opt('meMat').querySelector('[data-clip="paste"]'); if (pb) { pb.disabled = !matClip; pb.title = matClip ? `Paste: ${matWord(matClip)}` : 'Copy a material first'; } }
  const t = meMatTarget(); opt('meMat').hidden = !t; if (!t) { opt('meLookHint').hidden = true; opt('meMatK').hidden = true; opt('kitGlowBox').hidden = true; return; }
  opt('meLookHint').hidden = true;
  if (t.kit) { kitMatUi(t); return; }
  opt('kitGlowBox').hidden = true;
  const lk = objLook.get(t.key), mine = lk && lookMatches(lk, t) ? lk : null, cur = mine ? (mine.glass > 0 ? 'glass' : mine.op < 1 ? 'see' : 'solid') : 'solid';
  for (const b of opt('meMat').querySelectorAll('button[data-mat]')) b.classList.toggle('on', b.dataset.mat === cur);
  opt('meMatK').hidden = !mine;
  { const has = lk && (lk.op < 1 || lk.glass > 0), same = mine && (mine.part ?? null) === t.col;   // where this model's look is, and picking it again
    opt('meLookHint').hidden = !has || same; if (has && !same) { opt('meLookHintT').textContent = `${mine ? 'Its' : 'This model\'s'} ${lk.glass > 0 ? 'glass' : 'see-through'} is on ${lookWhat(lk.part)}${mine ? ' (some of what you picked)' : ''}.`; opt('mePickLook').hidden = lk.part === null || lk.part === undefined; } }
  if (mine) { opt('meGlass').value = Math.round((mine.glass || 0) * 100); opt('meSee').value = Math.round((1 - mine.op) * 100); opt('meBlend').value = String(mine.blend || 0); opt('meHL').value = Math.round((mine.hl ?? 0.7) * 100); }
}
function glowPolys(t) {
  const polys = t.lay && t.lay.polys && t.lay.polys.slice().sort((a, b) => a - b); if (!polys || !polys.length) { status('Pick the faces that glow first.', true); return; }
  const bm = isleBody(t.isle, t.d.body); if (!bm) return;
  const W = bm.body.world, V = i => new THREE.Vector3(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]), at = new THREE.Vector3(), nn = new THREE.Vector3(); let A = 0;
  for (const j of polys) { const p = bm.body.polys[j]; if (!p) continue; const vs = p.verts; for (let q = 1; q + 1 < vs.length; q++) { const a = V(vs[0]), b = V(vs[q]), c = V(vs[q + 1]), cr = b.clone().sub(a).cross(c.clone().sub(a)), area = cr.length() / 2; nn.add(cr); A += area; at.addScaledVector(a.add(b).add(c).divideScalar(3), area); } }
  if (A <= 0) return;
  at.divideScalar(A); if (nn.lengthSq() < 1e-9) nn.set(0, 1, 0); nn.normalize();
  const wAt = t.g.localToWorld(at.clone()), nw = nn.clone().transformDirection(t.g.matrixWorld); if (nw.dot(camera.position.clone().sub(wAt)) < 0) nn.negate();   // toward the side you look from
  const key = decorKey(t.isle, t.sec, t.d), RK = recKey(t.isle, t.sec, t.d), rec0 = lampCfg.inst.get(RK), same = rec0 && rec0.emits ? rec0.emits.findIndex(em => em.polys.length === polys.length && em.polys.every((v, k) => v === polys[k])) : -1;
  if (same >= 0) { editPickLight({ kind: 'emit', key, i: same, d: t.d, sec: t.sec }); status('Those faces glow already: their light is picked (under the model).'); return; }
  let i = 0;
  lookEdit('made it glow', () => {
    const rec = lampCfg.inst.get(RK) || {};
    rec.emits = (rec.emits || []).concat([{ polys, at: [at.x, at.y, at.z].map(Math.round), n: [nn.x, nn.y, nn.z].map(v => +v.toFixed(4)), col: [1, 0.78, 0.45], pow: 1, reach: 0.6 }]);
    lampCfg.inst.set(RK, rec); saveLights(); i = rec.emits.length - 1;
  });
  editPickLight({ kind: 'emit', key, i, d: t.d, sec: t.sec });
  status('From the evening on, the faces glow and light what is in front of them (tick \"by day too\" for any hour). Its colour, strength and reach are under the model (Light); "Shine by day too" lights by day as well.');
}
opt('meMat').addEventListener('click', e => {
  const b = e.target.closest('button[data-mat]'); if (!b) return;
  const t = meMatTarget(); if (!t) return; const m = b.dataset.mat; editPreview();
  if (t.kit) { kitPartMaterial(t, m); return; }
  if (m === 'glow') { glowPolys(t); return; }
  if (t.col !== null && t.k < 0) { status('That part is not one colour of the model: pick a piece or a colour.', true); return; }
  lookEdit(m === 'glass' ? 'made it glass' : m === 'see' ? 'made it see-through' : 'made it solid', () => {
    const lk = objLook.get(t.key);
    if (m === 'solid') { if (lk && lookMatches(lk, t)) objLook.delete(t.key); }
    else objLook.set(t.key, { op: m === 'glass' ? 0.72 : 0.4, part: t.col, k: Math.max(t.k, 0), glass: m === 'glass' ? 0.6 : 0, blend: m === 'glass' ? 1 : 0 });
    saveLooks();
  });
  updateMeMat();
  const what = lookWhat(t.col), who = isUniq(t.isle, t.sec, t.d) ? 'this object (it is unique)' : `every copy of model ${t.d.body}`;
  status(m === 'solid' ? `Solid again: ${what} of ${who}.` : `${m === 'glass' ? 'Glass' : 'See-through'}: ${what} of ${who}. The sliders under it set how much it mirrors and how much shows through.`);
});
opt('mePickLook').addEventListener('click', () => {
  const t = meMatTarget(); const lk = t && objLook.get(t.key); if (!lk || lk.part === null || lk.part === undefined || !objEdit.on) return;
  if (isFaceKey(lk.part)) setPicked([facesKey([...faceSetOf(lk.part)])]); else setPicked(['colour:' + [...objEdit.layers.colours].find(c => (c.id & 255) === (lk.part & 255))?.id].filter(k => !k.endsWith('undefined')));
  updateMeMat(); status(`Picked what its ${lk.glass > 0 ? 'glass' : 'see-through'} is on: ${lookWhat(lk.part)}. Its sliders are under Make it.`);
});
opt('meBlend').addEventListener('change', e => {
  editPreview();
  const t = meMatTarget(); if (!t) return; if (t.kit) { kitMatSet(t, 'blend', +e.target.value); return; }
  const lk = objLook.get(t.key); if (!lk || !lookMatches(lk, t)) return;
  if (!(lk.glass > 0)) { lk.glass = 0.6; opt('meGlass').value = 60; }   // a blend needs some mirror
  lookEdit('how the glass blends', () => { lk.blend = +e.target.value; objLook.set(t.key, lk); saveLooks(); });
  status(['Mirror: the reflection lies over the model.', 'Overlay: the model keeps its colours and texture; what it mirrors lights and darkens them.', 'Soft light: like overlay, gentler.', 'Screen: the reflection only brightens, a sheen over the model.'][lk.blend]);
});
for (const [id, f] of [['meGlass', (lk, v) => { lk.glass = v; }], ['meSee', (lk, v) => { lk.op = 1 - v; }], ['meHL', (lk, v) => { lk.hl = v; }]]) opt(id).addEventListener('input', e => {
  editPreview();
  const t = meMatTarget(); if (!t) return; if (t.kit) { kitMatSet(t, id === 'meGlass' ? 'glass' : id === 'meHL' ? 'hl' : 'see', +e.target.value / 100); return; }
  const lk = objLook.get(t.key); if (!lk || !lookMatches(lk, t)) return;
  lookEdit(id === 'meGlass' ? 'how much it mirrors' : id === 'meHL' ? 'how much of its highlights stay' : 'how much shows through', () => { f(lk, +e.target.value / 100); objLook.set(t.key, lk); saveLooks(); });
});

