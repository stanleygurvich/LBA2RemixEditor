/* --- Lights as a tool of their own (the top bar's Lights): the game's lamps, objects and actors made lights, lights you
   put down, mood lights (unseen: no glow, no bulb; they only light the place around them) and glowing faces (a window
   or a sign that glows and lights what is in front of it). Each light has a colour, intensity, reach and place, and
   whether it casts shadows, has a glow around it and shines by day too. The panel lists the lights nearest the view. --- */
const EMIT_OUT = 120;   // a glowing face shines from just in front of it
var lampShadowMax = 4;   // how many of the lights sent this frame cast shadows (they go first)
var lightsAll = [];      // every light on the island, nearest the view first (this frame)
const selKey = sel => !sel ? null : sel.kind === 'free' ? 'free:' + sel.i : sel.kind === 'emit' ? sel.key + '|e' + sel.i : sel.kind === 'beacon' ? sel.key + '|b' + sel.i : sel.key;
function thingOfKey(isle, key) {
  const s = lightSelOf(isle, key); if (!s || s.kind !== 'decor') return null;
  const g = isleEdit.groupOf && isleEdit.groupOf.get(s.d); return g ? { key, g, d: s.d, sec: s.sec } : null;
}
function lightName(sel) {
  const isle = state.isleShown; if (!sel || !isle) return '';
  if (sel.kind === 'free') {
    const list = lampCfg.free.get(isle.name) || [], f = list[sel.i]; if (!f) return 'Light';
    const k = list.slice(0, sel.i + 1).filter(x => !!x.mood === !!f.mood).length;
    return f.mood ? `Mood light ${k}` : `Your light ${k}`;
  }
  if (sel.kind === 'emit') return `Glowing face ${sel.i + 1} · model ${sel.d.body}`;
  if (sel.kind === 'beacon') { const b = selRecord(false), th = thingOf(sel); return `Beacon ${sel.i + 1}${b ? ` (${(BLINK_WORDS[b.pat || 'steady'] || '').split(' (')[0].toLowerCase()})` : ''} · ${th ? thingName(th) : ''}`; }
  const th = thingOf(sel); return th ? thingName(th) : 'Light';
}
// glowing faces drawn: each face lit in its light's colour, as strong as that light is now (over the object, not in it)
const emitView = new Map(); let emitLayer = null;
function emitMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: { uCol: { value: new THREE.Color() } },
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uCol; void main() { gl_FragColor = vec4(uCol, 1.0); }' });
}
// a model's glowing faces built once and shared by every copy showing them (counted, freed with the last)
const emitGeoCache = new WeakMap();
function emitGeos(bm, em) {
  const sig = em.polys.join(','); let m = emitGeoCache.get(bm); if (!m) emitGeoCache.set(bm, m = new Map());
  let e = m.get(sig);
  if (!e) { const sub = { ...bm.body, polys: em.polys.map(j => bm.body.polys[j]).filter(Boolean), lines: [], spheres: [] }; e = { geos: [false, true].map(t => buildGeometry(sub, t)).filter(Boolean), n: 0, bm, sig }; m.set(sig, e); }
  e.n++; return e;
}
// the objects with glowing faces: [own key, record, section, object] for each copy of a model with them (a unique one: its own)
function emitThings(isle) {
  const out = [], withE = new Set();
  for (const [k, r] of lampCfg.inst) if (r && r.emits && r.emits.length && k.startsWith(isle.name + ':')) withE.add(k);
  if (withE.size) for (const sec of isle.parsed.sections) for (const d of sec.decors) { const R = recKey(isle, sec, d); if (withE.has(R)) out.push([decorKey(isle, sec, d), lampCfg.inst.get(R), sec, d]); }
  return out;
}
function dropEmit(k) {
  const v = emitView.get(k); if (!v) return; if (v.mesh.parent) v.mesh.parent.remove(v.mesh);
  if (v.ge) { if (--v.ge.n <= 0) { for (const g of v.ge.geos) g.dispose(); const m = emitGeoCache.get(v.ge.bm); if (m) m.delete(v.ge.sig); } }
  else v.mesh.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  v.mat.dispose(); emitView.delete(k);
}
function emitFrame(night, lp) {
  const isle = state.isleShown, on = state.mode === 'isle' && !!isle && !!isle.parsed && !!isleEdit.groupOf && enhU.uEnh.value === 1;
  if (!emitLayer || emitLayer.parent !== islandRoot) { for (const k of [...emitView.keys()]) dropEmit(k); emitLayer = new THREE.Group(); islandRoot.add(emitLayer); }
  const want = new Set(), inv = new THREE.Matrix4().copy(islandRoot.matrixWorld).invert();
  if (on) for (const [key, rec, sec, d] of emitThings(isle)) {
    const g = isleEdit.groupOf.get(d), th = g ? { key, g, d, sec } : null; if (!th) continue;
    const editing = objEdit && objEdit.on && objEdit.d === th.d && objEdit.mesh && objEdit.body;
    const bm = editing ? (objEdit.bmView && objEdit.bmView.body === objEdit.body ? objEdit.bmView : (objEdit.bmView = { body: objEdit.body })) : isleBody(isle, th.d.body); if (!bm) continue;
    const host = editing ? objEdit.mesh : th.g;
    rec.emits.forEach((em, i) => {
      const k = key + '|e' + i, p = em.off ? 0 : (em.day ? Math.max(lp, night) : night) * (em.pow ?? 1); want.add(k);   // the faces glow with the evening ("by day too": at any hour)
      let v = emitView.get(k); const sig = em.polys.join(',');
      if (!v || v.bm !== bm || v.sig !== sig) {
        dropEmit(k);
        const ge = emitGeos(bm, em), mesh = new THREE.Group(), mat = emitMaterial();
        for (const geo of ge.geos) { const m = new THREE.Mesh(geo, mat); m.renderOrder = 18; mesh.add(m); }
        mesh.matrixAutoUpdate = false; emitLayer.add(mesh); v = { mesh, mat, bm, sig, ge }; emitView.set(k, v);
      }
      host.updateMatrixWorld(); v.mesh.matrix.multiplyMatrices(inv, host.matrixWorld); v.mesh.matrixWorldNeedsUpdate = true;
      v.mat.uniforms.uCol.value.setRGB(...(em.col || [1, 0.78, 0.45])).multiplyScalar(Math.min(p, 2) * 0.85 * (em.vis ?? 1));   // its look, apart from its light
      v.mesh.visible = p > 0.001 && (editing ? objEdit.mesh.visible : th.g.visible);
    });
  }
  if (on && kitEdit && kitEdit.groupOf) for (const [plId, kg] of kitEdit.groupOf) for (const pg of kg.children) {   // kits' parts that glow
    const pp = pg.userData.part; if (!pp || !pp.emits || !pp.emits.length) continue;
    const editing = objEdit && objEdit.on && objEdit.src && objEdit.src.kind === 'kit' && objEdit.src.plId === plId && objEdit.src.partId === pp.id && objEdit.mesh && objEdit.body;
    const bm = editing ? (objEdit.bmView && objEdit.bmView.body === objEdit.body ? objEdit.bmView : (objEdit.bmView = { body: objEdit.body })) : kitPartGeo(isle, pp); if (!bm) continue;
    const host = editing ? objEdit.mesh : pg;
    pp.emits.forEach((em, i) => {
      const k = `kit:${plId}:${pp.id}|e${i}`, pw = em.off ? 0 : (em.day ? Math.max(lp, night) : night) * (em.pow ?? 1); want.add(k);
      let v = emitView.get(k); const sig = em.polys.join(',');
      if (!v || v.bm !== bm || v.sig !== sig) {
        dropEmit(k);
        const ge = emitGeos(bm, em), mesh = new THREE.Group(), mat = emitMaterial();
        for (const geo of ge.geos) { const m = new THREE.Mesh(geo, mat); m.renderOrder = 18; mesh.add(m); }
        mesh.matrixAutoUpdate = false; emitLayer.add(mesh); v = { mesh, mat, bm, sig, ge }; emitView.set(k, v);
      }
      host.updateMatrixWorld(); v.mesh.matrix.multiplyMatrices(inv, host.matrixWorld); v.mesh.matrixWorldNeedsUpdate = true;
      v.mat.uniforms.uCol.value.setRGB(...(em.col || [1, 0.78, 0.45])).multiplyScalar(Math.min(pw, 2) * 0.85 * (em.vis ?? 1));
      v.mesh.visible = pw > 0.001 && (editing ? objEdit.mesh.visible : pg.visible && kg.visible && (!isleLayers.kits || isleLayers.kits.visible));
    });
  }
  for (const k of [...emitView.keys()]) if (!want.has(k)) dropEmit(k);
}
// a glowing face: the piece of the object you clicked (faces of one colour that touch), shining out of the side you see
function addGlowFace(isle, g, hit, keep) {
  const d = g.userData.decor, sec = g.userData.section, key = decorKey(isle, sec, d), RK = recKey(isle, sec, d), bm = isleBody(isle, d.body);
  const pf = hit.object.geometry && hit.object.geometry.userData.polyOf, pi = pf ? pf[hit.faceIndex] : undefined;
  if (!bm || pi === undefined) { status('Click a face of the object.', true); return; }
  const P = objPieces(bm.body).find(x => x.polys.includes(pi)); if (!P || !P.polys.length) return;
  const polys = P.polys.slice().sort((a, b) => a - b), W = bm.body.world, V = i => new THREE.Vector3(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]);
  const at = new THREE.Vector3(), nn = new THREE.Vector3(); let A = 0;
  for (const j of polys) {
    const vs = bm.body.polys[j].verts;
    for (let t = 1; t + 1 < vs.length; t++) {
      const a = V(vs[0]), b = V(vs[t]), c = V(vs[t + 1]), cr = b.clone().sub(a).cross(c.clone().sub(a)), area = cr.length() / 2;
      nn.add(cr); A += area; at.addScaledVector(a.add(b).add(c).divideScalar(3), area);
    }
  }
  if (A <= 0) return;
  at.divideScalar(A); if (nn.lengthSq() < 1e-9) nn.set(0, 1, 0); nn.normalize();
  const toCam = camera.position.clone().sub(hit.point), nw = nn.clone().transformDirection(g.matrixWorld);
  if (nw.dot(toCam) < 0) nn.negate();   // it shines toward the side you clicked on
  const rec0 = lampCfg.inst.get(RK), same = rec0 && rec0.emits ? rec0.emits.findIndex(em => em.polys.length === polys.length && em.polys.every((v, i) => v === polys[i])) : -1;
  if (same >= 0) { lightEdit.sel = { kind: 'emit', key, i: same, d, sec }; updateLightSel(); status('That face glows already: picked it.'); return; }
  let i = 0;
  lookEdit('made a face glow', () => {
    const rec = lampCfg.inst.get(RK) || {};
    rec.emits = (rec.emits || []).concat([{ polys, at: [at.x, at.y, at.z].map(Math.round), n: [nn.x, nn.y, nn.z].map(v => +v.toFixed(4)), col: [1, 0.78, 0.45], pow: 1, reach: 0.6 }]);
    lampCfg.inst.set(RK, rec); saveLights(); i = rec.emits.length - 1;
  });
  lightEdit.sel = { kind: 'emit', key, i, d, sec }; if (!keep) lightEdit.adding = null;
  updateLightSel();
  status(`It glows now (${polys.length} face${polys.length === 1 ? '' : 's'}) and lights what is in front of it, at sunset and night. Its colour, intensity and reach are in the panel; Delete takes it away.`);
}
// a light put down where you click: above the ground, or just in front of a wall
function addFreeLight(isle, hit, mood, keep) {
  const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
  if (n.dot(camera.position.clone().sub(hit.point)) < 0) n.negate();
  const floor = n.y > 0.5, p = hit.point.clone().addScaledVector(floor ? new THREE.Vector3(0, 1, 0) : n, floor ? (mood ? 900 : 450) : 250);
  let i = 0;
  lookEdit(mood ? 'put down a mood light' : 'put down a light', () => {
    const list = lampCfg.free.get(isle.name) || [];
    list.push(Object.assign({ p: [Math.round(p.x), Math.round(p.y), Math.round(p.z)] }, mood ? { col: [0.55, 0.62, 1], pow: 0.8, reach: 2, mood: true } : { col: art('lamp').slice(), pow: 1, reach: 1 }));
    lampCfg.free.set(isle.name, list); saveLights(); i = list.length - 1;
  });
  lightEdit.sel = { kind: 'free', i }; if (!keep) lightEdit.adding = null;
  updateLightSel();
  status(mood ? 'A mood light: unseen, it lights the place around it, by day too. Colour, intensity and reach are in the panel; the arrows move it.' : 'A new light, lit at sunset and night. Colour, intensity and reach are in the panel; the arrows move it.');
}
// the Lights panel
function setLightAdding(m) {
  lightEdit.adding = lightEdit.adding === m ? null : m; updateLightsUi();
  if (lightEdit.adding) status({ light: 'Click where the light goes.', mood: 'Click where the mood light goes.', face: 'Click a face of an object: a window, a sign.' }[m]);
}
function updateLightsUi() {
  if (!opt('ipLights')) return;
  for (const [id, m] of [['liAddLight', 'light'], ['liAddMood', 'mood'], ['liAddFace', 'face']]) opt(id).classList.toggle('on', lightEdit.adding === m);
  const a = opt('liAdding'); a.hidden = !lightEdit.adding;
  a.textContent = { light: 'Click where the light goes: on the ground it stands above it, on a wall just in front. Shift+click puts more; Esc stops.',
    mood: 'Click where the mood light goes: unseen, it lights the place around it. Shift+click puts more; Esc stops.',
    face: 'Click a face of an object (a window, a sign): it glows and lights what is in front of it. Shift+click makes more glow; Esc stops.' }[lightEdit.adding] || '';
  opt('liNone').hidden = !!(lightEdit.sel && selRecord(false)) || !!lightEdit.adding;
  liSig = '';
  if (typeof updateInspector === 'function') updateInspector();
}
var liSig = '', liAt = 0;
function lightListFrame() {
  const now = performance.now(); if (isleEdit.tool !== 'lights' || state.mode !== 'isle' || now - liAt < 400) return; liAt = now;
  const isle = state.isleShown, sk = selKey(lightEdit.sel), rows = lightsAll.slice(0, 14);
  const sig = rows.map(q => q[8] + q[5].join()).join('|') + '#' + sk + '#' + lightsAll.length + '#' + lampPow();
  if (sig === liSig) return; liSig = sig;
  const kindWord = { free: 'light', mood: 'mood', face: 'face', thing: 'lamp', actor: 'actor', beacon: 'beacon' }, rgb = c => `rgb(${c.map(v => Math.round(Math.min(1, v) * 255)).join(',')})`;
  opt('liList').innerHTML = (!lampPow() ? '<div class="muted" style="font-size:11px">Lights are off (the top bar\'s Lights).</div>'
    : lightsAll.length ? `<div class="ly-h">Nearest · ${lightsAll.length} on this island</div>` : '<div class="muted" style="font-size:11px">No lights here yet.</div>')
    + rows.map(q => { const s = lightSelOf(isle, q[8]); return `<div class="li-row${q[8] === sk ? ' on' : ''}" data-k="${esc(q[8])}"><span class="li-dot${q[9].mood ? ' mood' : ''}" style="background:${rgb(q[5])}"></span><span class="li-name">${esc(s ? lightName(s) : q[8])}</span><span class="ly-n">${kindWord[q[9].kind] || ''}</span></div>`; }).join('');
}
opt('liList').addEventListener('click', e => {
  const r = e.target.closest('.li-row'); if (!r) return;
  const q = lightsAll.find(x => x[8] === r.dataset.k); grabLight(r.dataset.k);
  if (q) { const d = controls.target.clone().sub(camera.position); controls.target.set(q[0], q[1], q[2]); camera.position.copy(controls.target).sub(d); controls.update(); }
});
opt('liAddLight').addEventListener('click', () => setLightAdding('light'));
opt('liAddMood').addEventListener('click', () => setLightAdding('mood'));
opt('liAddFace').addEventListener('click', () => setLightAdding('face'));
{ // colours to pick from at a click
  const chips = [['Warm', [1, 0.74, 0.4]], ['Candle', [1, 0.55, 0.22]], ['Fire', [1, 0.38, 0.12]], ['White', [1, 0.96, 0.9]], ['Cold', [0.7, 0.85, 1]],
    ['Moon', [0.5, 0.6, 1]], ['Teal', [0.3, 1, 0.85]], ['Green', [0.45, 1, 0.4]], ['Pink', [1, 0.4, 0.8]], ['Violet', [0.65, 0.4, 1]]];
  opt('lsChips').innerHTML = chips.map(([n, c], i) => `<button data-i="${i}" title="${n}" style="background:rgb(${c.map(v => Math.round(v * 255)).join(',')})"></button>`).join('');
  opt('lsChips').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) lightSelEdit(r => { r.col = chips[+b.dataset.i][1].slice(); }, 'light colour')(); });
}
opt('lsShadow').addEventListener('change', e => lightSelEdit(r => { if (lightEdit.sel && lightEdit.sel.kind === 'beacon') r.shadow = e.target.checked; else if (e.target.checked) delete r.shadow; else r.shadow = false; }, 'light shadows')());   // a beacon casts none unless asked
opt('lsHalo').addEventListener('change', e => lightSelEdit(r => { r.halo = e.target.checked; }, 'light glow')());
opt('lsDay').addEventListener('change', e => lightSelEdit(r => { r.day = e.target.checked; }, 'light by day')());
opt('lsMood').addEventListener('change', e => lightSelEdit(r => { r.mood = e.target.checked; delete r.halo; delete r.day; }, 'mood light')());
window.addEventListener('keydown', e => {   // Esc stops adding lights (before the other keys)
  if (e.key !== 'Escape' || !lightEdit.adding || state.mode !== 'isle') return;
  lightEdit.adding = null; updateLightsUi(); status('Stopped adding lights.'); e.preventDefault(); e.stopImmediatePropagation();
}, true);
opt('ipLightSel').appendChild(opt('lpLightSel'));   // the light picked is edited in the Lights panel
updateLightsUi();

