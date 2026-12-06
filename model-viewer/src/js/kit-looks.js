/* --- Glass, see-through and glow on a kit's part: kept on the part (p.look, p.emits), so every placement of the kit has
   them. The "Make it" row: in the kit panel for the whole part picked, in "Edit its model…" for the faces picked. --- */
function placeMatBox() {
  const box = opt('matBox'), home = objEdit && objEdit.on ? null : opt('kpMatHome');
  if (home) { if (box.parentElement !== home) home.appendChild(box); }
  else { const anchor = opt('meMatInfo'); if (box.nextElementSibling !== anchor) anchor.before(box); }
}
function kitMatTarget() {
  const isle = state.isleShown; if (!isle || !kitEdit) return null;
  let pl = null, p = null, lay = null;
  if (objEdit && objEdit.on && objEdit.src && objEdit.src.kind === 'kit') { pl = kitPlaced(isle).find(x => x.id === objEdit.src.plId) || null; p = pl && kitPartOf(pl, objEdit.src.partId); lay = objEdit.layer; }
  else if (kitEdit.open && kitEdit.part !== null) { pl = kitEdit.open; p = kitPartOf(pl, kitEdit.part); }
  if (!pl || !p) return null;
  const g = kitPartGroup(pl, p.id), items = lay && lay.items || [], cols = new Set(items.map(x => x.col).filter(c => c !== null && c !== undefined).map(c => c & 255));
  const col = items.length && !items.some(x => x.kind === 'all') && cols.size === 1 ? [...cols][0] : null;
  let k = 0; if (col !== null && g) { if (!partInfo(g, 0, col)) k = partInfo(g, 1, col) ? 1 : -1; }
  return { kit: true, isle, pl, p, g, lay, col, k };
}
// one undo step; a slider's drag (the same thing changing within a second) is one step
function kitLookStep(label, fn) {
  const isle = state.isleShown; if (!isle) return;
  const before = kitState(); fn(); const after = kitState(); if (before === after) return;
  const h = isleHist(isle), top = h.undo[h.undo.length - 1], now = performance.now();
  if (top && top.kits && top.label === label && top.kits.after === before && now - (top.t || 0) < 1200) { top.kits.after = after; top.t = now; }
  else h.undo.push({ label, kits: { before, after }, t: now });
  h.redo.length = 0; kitSave(); updateIsleUi();
}
const kitPartNow = t => kitPartOf(t.pl, t.p.id);
function kitMatUi(t) {
  const lk = t.p.look, mine = lk && (lk.part ?? null) === t.col ? lk : null, cur = mine ? (mine.glass > 0 ? 'glass' : mine.op < 1 ? 'see' : 'solid') : 'solid';
  for (const b of opt('meMat').querySelectorAll('button[data-mat]')) b.classList.toggle('on', b.dataset.mat === cur || (b.dataset.mat === 'glow' && !!(t.p.emits && t.p.emits.length)));
  opt('meMatK').hidden = !mine;
  if (mine) { opt('meGlass').value = Math.round((mine.glass || 0) * 100); opt('meSee').value = Math.round((1 - mine.op) * 100); opt('meBlend').value = String(mine.blend || 0); opt('meHL').value = Math.round((mine.hl ?? 0.7) * 100); }
  kitGlowUi(t);
}
function kitPartMaterial(t, m) {
  if (m === 'glow') { kitGlow(t); return; }
  if (t.col !== null && t.k < 0) { status('That part is not one colour of the model: pick a piece or a colour.', true); return; }
  kitLookStep(m === 'glass' ? 'made a kit part glass' : m === 'see' ? 'made a kit part see-through' : 'made a kit part solid', () => {
    const p = kitPartNow(t); if (!p) return;
    if (m === 'solid') { if (p.look && (p.look.part ?? null) === t.col) delete p.look; if (t.col === null && p.emits) delete p.emits; }
    else p.look = { op: m === 'glass' ? 0.72 : 0.4, part: t.col, k: Math.max(t.k, 0), glass: m === 'glass' ? 0.6 : 0, blend: m === 'glass' ? 1 : 0 };
  });
  updateMeMat();
  const what = t.col === null ? (t.lay ? 'the model' : 'the whole part') : `colour ${t.col}`;
  status(m === 'solid' ? `Solid again: ${what} of part ${t.p.id}${t.col === null ? ' (its glows too)' : ''}.` : `${m === 'glass' ? 'Glass' : 'See-through'}: ${what} of part ${t.p.id}, in every placement of the kit. The sliders set how much it mirrors and shows through.`);
}
function kitMatSet(t, what, v) {
  kitLookStep(what === 'glass' ? 'kit part: how much it mirrors' : what === 'see' ? 'kit part: how much shows through' : 'kit part: how the glass blends', () => {
    const p = kitPartNow(t), lk = p && p.look; if (!lk || (lk.part ?? null) !== t.col) return;
    if (what === 'glass') lk.glass = v; else if (what === 'see') lk.op = 1 - v; else if (what === 'hl') lk.hl = v; else { lk.blend = v; if (!(lk.glass > 0)) lk.glass = 0.6; }
  });
  if (what === 'blend') updateMeMat();
}
// glow: the faces picked (in "Edit its model…"), or the whole part
function kitGlow(t) {
  const isle = t.isle, editing = objEdit && objEdit.on && objEdit.src && objEdit.src.kind === 'kit';
  const bm = editing ? { body: objEdit.body } : kitPartGeo(isle, t.p); if (!bm) return;
  const body = bm.body, polys = (t.lay && t.lay.polys && t.lay.polys.length ? t.lay.polys.slice() : body.polys.map((_, i) => i)).sort((a, b) => a - b);
  if (!polys.length) { status('This part has no faces to glow (a bar is a line).', true); return; }
  const same = (t.p.emits || []).findIndex(em => em.polys.length === polys.length && em.polys.every((v, i) => v === polys[i]));
  if (same >= 0) { kitEdit.glowIdx = same; updateMeMat(); status('Those faces glow already: their glow is picked (colour, strength and reach below).'); return; }
  const W = body.world, V = i => new THREE.Vector3(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]), at = new THREE.Vector3(), nn = new THREE.Vector3(); let A = 0;
  for (const j of polys) { const pq = body.polys[j]; if (!pq) continue; const vs = pq.verts; for (let q = 1; q + 1 < vs.length; q++) { const a = V(vs[0]), b = V(vs[q]), c = V(vs[q + 1]), cr = b.clone().sub(a).cross(c.clone().sub(a)), area = cr.length() / 2; nn.add(cr); A += area; at.addScaledVector(a.add(b).add(c).divideScalar(3), area); } }
  if (A <= 0) return;
  at.divideScalar(A); if (nn.lengthSq() < 1e-6 * A * A) nn.set(0, 1, 0); nn.normalize();
  if (t.g) { const wAt = t.g.localToWorld(at.clone()), nw = nn.clone().transformDirection(t.g.matrixWorld); if (nw.dot(camera.position.clone().sub(wAt)) < 0) nn.negate(); }
  let i = 0;
  kitLookStep('made a kit part glow', () => { const p = kitPartNow(t); if (!p) return; p.emits = (p.emits || []).concat([{ polys, at: [at.x, at.y, at.z].map(Math.round), n: [nn.x, nn.y, nn.z].map(v => +v.toFixed(4)), col: [1, 0.78, 0.45], pow: 1, reach: 0.6 }]); i = p.emits.length - 1; });
  kitEdit.glowIdx = i; updateMeMat();
  status(`Part ${t.p.id} glows${t.lay && t.lay.polys && t.lay.polys.length ? ' (the faces picked)' : ''}, in every placement of the kit. Colour, strength, reach and "by day too" are just below.`);
}
function kitGlowUi(t) {
  const box = opt('kitGlowBox'), E = t.p.emits || []; box.hidden = !E.length; if (!E.length) return;
  const gi = Math.min(kitEdit.glowIdx || 0, E.length - 1), em = E[gi], hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
  box.innerHTML = `<div class="kg-chips"><span class="muted">Glows</span>${E.map((_, i) => `<button data-gi="${i}" class="${i === gi ? 'on' : ''}">Glow ${i + 1}</button>`).join('')}<button data-gdel="${gi}" title="This glow off the part">Remove</button></div>`
    + `<span class="muted">colour</span><input type="color" data-gk="col" value="${hex(em.col || [1, 0.78, 0.45])}">`
    + `<span class="muted">strength</span><input type="range" data-gk="pow" min="0" max="300" value="${Math.round((em.pow ?? 1) * 100)}">`
    + `<span class="muted">reach</span><input type="range" data-gk="reach" min="10" max="300" value="${Math.round((em.reach ?? 0.6) * 100)}">`
    + `<span class="muted" title="How bright the glow looks on the part (and its halo), apart from the light it gives">glow</span><input type="range" data-gk="vis" min="0" max="150" value="${Math.round((em.vis ?? 1) * 100)}">`
    + `<span></span><label title="Its light shines by day too (the faces glow at any hour)"><input type="checkbox" data-gk="day"${em.day ? ' checked' : ''}> its light by day too</label>`;
  kitEdit.glowIdx = gi;
}
opt('kitGlowBox').addEventListener('click', e => {
  const t = meMatTarget(); if (!t || !t.kit) return;
  const c = e.target.closest('[data-gi]'); if (c) { kitEdit.glowIdx = +c.dataset.gi; updateMeMat(); return; }
  const d = e.target.closest('[data-gdel]'); if (d) { const i = +d.dataset.gdel; kitLookStep('took a glow off a kit part', () => { const p = kitPartNow(t); if (p && p.emits) { p.emits.splice(i, 1); if (!p.emits.length) delete p.emits; } }); kitEdit.glowIdx = 0; updateMeMat(); }
});
for (const ev of ['input', 'change']) opt('kitGlowBox').addEventListener(ev, e => {
  const k = e.target.dataset && e.target.dataset.gk; if (!k) return;
  const t = meMatTarget(); if (!t || !t.kit) return; const i = kitEdit.glowIdx || 0;
  kitLookStep(`kit glow ${k === 'col' ? 'colour' : k === 'pow' ? 'strength' : k === 'reach' ? 'reach' : k === 'vis' ? 'look' : 'by day'}`, () => {
    const p = kitPartNow(t), em = p && p.emits && p.emits[i]; if (!em) return;
    if (k === 'col') { const h = e.target.value; em.col = [1, 3, 5].map(j => +(parseInt(h.slice(j, j + 2), 16) / 255).toFixed(3)); }
    else if (k === 'pow') em.pow = +e.target.value / 100; else if (k === 'reach') em.reach = +e.target.value / 100; else if (k === 'vis') em.vis = +e.target.value / 100; else em.day = e.target.checked;
  });
});
// writing a kit in: its parts' looks and glows go to the objects it becomes (one undo step after the writing): to the
// model when no other object uses it, else to the object, made unique
function kitCarryKey(isle, sec, d) { if (copiesOf(isle, d.body) > 1) { const k = decorKey(isle, sec, d); uniqObjs.add(k); saveUniq(); return k; } return modelLookKey(isle, d.body); }
function kitCarryLooks(isle, kit, asOne, made, madeBy) {
  const before = lookState(); let n = 0, skipped = 0;
  const putLook = (key, lk) => { objLook.set(key, JSON.parse(JSON.stringify(lk))); n++; };
  const putEmits = (key, emits) => { const rec = lampCfg.inst.get(key) || {}; rec.emits = (rec.emits || []).concat(JSON.parse(JSON.stringify(emits))); lampCfg.inst.set(key, rec); n++; };
  if (!asOne) {
    for (const [d, p] of madeBy) { const sec = secOfDecor(isle.parsed, d); if (!sec) continue; const key = kitCarryKey(isle, sec, d); if (p.look) putLook(key, p.look); if (p.emits && p.emits.length) putEmits(key, p.emits); }
  } else if (made.length === 1) {
    const d = made[0], sec = secOfDecor(isle.parsed, d), key = sec && kitCarryKey(isle, sec, d); if (!key) return;
    let off = 0; const emits = [], looks = [];
    for (const p of kit.parts) {
      const b = partBytes(isle, p); if (!b) continue; const np = bodyParts(b).polys.length;
      if (p.emits) for (const em of p.emits) emits.push({ ...JSON.parse(JSON.stringify(em)), polys: em.polys.map(j => j + off) });
      if (p.look) looks.push(p.look);
      off += np;
    }
    if (emits.length) putEmits(key, emits);
    const colourLooks = looks.filter(l => l.part !== null && l.part !== undefined);
    if (colourLooks.length) putLook(key, colourLooks[0]);
    skipped = looks.length - (colourLooks.length ? 1 : 0);
  }
  if (!n) return;
  saveLooks(); saveLights(); pushLookUndo("the kit's glass and glows", before);
  if (skipped) status(`Written in. As one model it can keep one glass look (by colour): ${skipped} other look${skipped === 1 ? ' was' : 's were'} left out ("as objects" keeps every part's).`);
}

