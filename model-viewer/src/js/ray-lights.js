/* --- Ray lights (the light's Ray): a light can shine one way, in a cone: Direction (round), Tilt (up and down), Width
   (the cone), Length (how far its visible beam reaches) and Beam (how much the beam shows). What it lights is only what
   its cone takes in (the lamp shaders), and a soft beam is drawn from it (later: volumetric fog). Rotate turns the ray
   round the light itself (no model, no pivot to set). --- */
function rayOf(r) {
  if (!r || !r.ray) return null;
  const R = r.ray, yaw = ((R.yaw ?? 0) + (r.spin ? (performance.now() / 60000) * r.spin * 360 : 0)) * Math.PI / 180, pit = (R.pitch ?? 0) * Math.PI / 180;
  const cone = Math.min(Math.max(R.cone ?? 12, 1), 85) * Math.PI / 180;
  return { dir: [Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)], cos: Math.cos(cone), tan: Math.tan(cone), len: R.len ?? 8000, vis: R.vis ?? 1 };
}
const rayBeams = { pool: [], mat: null, geo: null, group: null };
function rayBeamMat() {
  if (rayBeams.mat) return rayBeams.mat;
  // a cone from its tip along +z (length 1, radius 1 at the far end): bright at the light, fading along it and toward
  // its rim (seen side-on, a beam is thickest down its middle)
  rayBeams.geo = new THREE.CylinderGeometry(1, 0, 1, 32, 8, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
  rayBeams.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: {}, vertexShader: `varying vec3 vCol; varying float vZ; varying vec3 vN, vV;
      void main() { vCol = instanceColor; vZ = position.z; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vCol; varying float vZ; varying vec3 vN, vV;
      void main() { float along = pow(1.0 - clamp(vZ, 0.0, 1.0), 1.6) * smoothstep(0.0, 0.04, vZ), side = pow(abs(dot(normalize(vN), normalize(vV))), 1.4);
        gl_FragColor = vec4(vCol * along * side, 1.0); }` });
  return rayBeams.mat;
}
// every frame: a beam for each ray light lit now (q: the shader's lights, k: how strong each is)
function rayBeamsFrame(list, k) {
  const rays = []; for (let i = 0; i < list.length; i++) { const r = list[i][9].ray; if (r && r.vis > 0 && k[i] > 0.002) rays.push([list[i], r, k[i]]); }
  if (!rays.length) { if (rayBeams.mesh) rayBeams.mesh.visible = false; return; }
  if (!rayBeams.mesh || rayBeams.cap < rays.length) {
    if (rayBeams.mesh) { rayBeams.mesh.parent && rayBeams.mesh.parent.remove(rayBeams.mesh); rayBeams.mesh.dispose(); }
    const cap = Math.max(8, rays.length * 2); rayBeams.cap = cap;
    rayBeams.mesh = (rayBeamMat(), new THREE.InstancedMesh(rayBeams.geo, rayBeams.mat, cap)); rayBeams.mesh.frustumCulled = false; rayBeams.mesh.renderOrder = 19;
    rayBeams.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); rayBeams.mesh.raycast = () => { };
    scene.add(rayBeams.mesh);
  }
  const M = rayBeams.mesh, m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), d = new THREE.Vector3(), c = new THREE.Color();
  rays.forEach(([L, r, kk], i) => {
    d.set(...r.dir).normalize(); q.setFromUnitVectors(z, d);
    const w = Math.max(r.tan * r.len, 10);
    m.compose(new THREE.Vector3(L[0], L[1], L[2]), q, new THREE.Vector3(w, w, r.len)); M.setMatrixAt(i, m);
    c.setRGB(...L[5]).multiplyScalar(Math.min(kk, 2) * r.vis * 0.22); M.setColorAt(i, c);
  });
  M.count = rays.length; M.visible = true; M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true;
}

const lightCarriers = { key: '', isle: null, n: 0, list: [] };
function collectLights(isle, t, pow) {   // [x, y, z, distance², group, colour, intensity, reach, key, { day, halo, shadow, mood, kind }]
  if (isle.parsed && isleEdit.groupOf && !isle.shareDone) shareMigrate(isle);
  const all = [], v = new THREE.Vector3();
  const fl = (r, mood) => ({ ray: rayOf(r), day: r && r.day !== undefined ? !!r.day : !!mood, halo: r && r.halo !== undefined ? !!r.halo : !mood, shadow: !(r && r.shadow === false), mood: !!mood, flick: r && r.flick !== undefined ? r.flick : mood ? 0 : lampCfg.flick, vis: r && typeof r.vis === 'number' ? r.vis : 1 });   // vis: how bright its glow looks (not its light)
  const take = (th, L) => {
    spinPt(th.g, th.g.localToWorld(v.set(...L.spot)));
    if (L.beam && pow > 0.05) glowNow.set(th.g, { whole: !!L.beam.whole, part: L.part, k: L.partK, keep: L.beamShadow, col: L.col, origin: v.clone(), len: L.beam.len, pow: L.k * pow });
    if (L.ofs) v.add(spinDir(th.g, ofsWorld(th, L.ofs)));   // moved by hand, the model left as it is (a glowing part stays lit where it is)
    const rr = lampCfg.inst.get(tk(th)), F = fl(rr, false);
    if (F.ray && spinNow.has(th.g)) { const dv = spinDir(th.g, new THREE.Vector3(...F.ray.dir)); F.ray = { ...F.ray, dir: [dv.x, dv.y, dv.z] }; }   // pinned to a turning object: it turns with it
    all.push([v.x, v.y, v.z, (v.x - t.x) ** 2 + (v.z - t.z) ** 2, th.g, L.col, L.k * beaconBlink(rr, performance.now() / 1000), L.reach, L.key, { ...F, kind: th.actor ? 'actor' : 'thing' }]);
  };
  const faces = th => {   // its glowing faces: each a light just in front of it
    const r = lampCfg.inst.get(tk(th)); if (!r || !r.emits) return;
    r.emits.forEach((em, i) => {
      if (em.off) return;
      spinPt(th.g, th.g.localToWorld(v.set(em.at[0] + em.n[0] * EMIT_OUT, em.at[1] + em.n[1] * EMIT_OUT, em.at[2] + em.n[2] * EMIT_OUT)));
      if (em.ofs) v.add(spinDir(th.g, ofsWorld(th, em.ofs)));
      const FE = fl(em, false); if (FE.ray && spinNow.has(th.g)) { const dv = spinDir(th.g, new THREE.Vector3(...FE.ray.dir)); FE.ray = { ...FE.ray, dir: [dv.x, dv.y, dv.z] }; }
      all.push([v.x, v.y, v.z, (v.x - t.x) ** 2 + (v.z - t.z) ** 2, null, em.col || [1, 0.78, 0.45], (em.pow ?? 1) * beaconBlink(em, performance.now() / 1000), em.reach ?? 0.6, th.key + '|e' + i, { ...FE, kind: 'face' }]);
    });
  };
  const now = performance.now() / 1000;
  const beacons = th => {   // its beacons: blinking lights on it (they go where it goes), and their bulbs
    const r = lampCfg.inst.get(tk(th)); if (!r || !r.beacons) return;
    r.beacons.forEach((b, i) => {
      const k = b.off ? 0 : beaconBlink(b, now), key = th.key + '|b' + i;
      spinPt(th.g, th.g.localToWorld(v.set(...b.at))); if (b.ofs) v.add(spinDir(th.g, ofsWorld(th, b.ofs)));
      beaconBulb(key, th.g, b, k, v);
      if (b.off) return;
      all.push([v.x, v.y, v.z, (v.x - t.x) ** 2 + (v.z - t.z) ** 2, null, b.col, (b.pow ?? 1) * k, b.reach ?? 0.5, key, { day: b.day ?? true, halo: (b.halo ?? true) && k > 0.02, shadow: b.shadow === true, mood: false, flick: b.flick ?? 0, vis: b.vis ?? 1, kind: 'beacon' }]);
    });
  };
  beaconSeen.clear();
  // the objects that carry a light, glowing faces or beacons: found again when your work changes (or every half second),
  // and only those looked at each frame (their light read fresh, so a fader shows at once)
  const ck = `${isle.name}|${work.gen}|${isleEdit.groupOf.size}`;
  if (ck !== lightCarriers.key || lightCarriers.isle !== isle || ++lightCarriers.n > 30) {
    lightCarriers.key = ck; lightCarriers.isle = isle; lightCarriers.n = 0; lightCarriers.list = [];
    for (const sec of isle.parsed.sections) for (const d of sec.decors) {
      const g = isleEdit.groupOf.get(d); if (!g) continue;
      const th = { key: decorKey(isle, sec, d), rk: recKey(isle, sec, d), g, d, sec }, r = lampCfg.inst.get(tk(th));
      if (thingLight(isle, th) || (r && ((r.emits && r.emits.length) || (r.beacons && r.beacons.length)))) lightCarriers.list.push(th);
    }
  }
  for (const th0 of lightCarriers.list) {
    const g = isleEdit.groupOf.get(th0.d); if (!g) continue;
    const th = g === th0.g ? th0 : { ...th0, g }, L = thingLight(isle, th); if (L) take(th, L);
    faces(th); beacons(th);
  }
  const pre = isle.name + ':a', acts = actorGroups();
  for (const key of lampCfg.inst.keys()) if (key.startsWith(pre)) { const g = acts.get(key); if (!g) continue; const th = { key, g, actor: true }, L = thingLight(isle, th); if (L) take(th, L); beacons(th); }
  beaconSweep();
  if (typeof kitEdit === 'object' && kitEdit && kitEdit.groupOf && isleLayers.kits && isleLayers.kits.visible) for (const [plId, kg] of kitEdit.groupOf) for (const pg of kg.children) {   // kits' glowing parts light the place
    const pp = pg.userData.part; if (!pp || !pp.emits) continue;
    const editing = objEdit && objEdit.on && objEdit.src && objEdit.src.kind === 'kit' && objEdit.src.plId === plId && objEdit.src.partId === pp.id && objEdit.body;
    const bm = editing ? { body: objEdit.body } : kitPartGeo(isle, pp), host = editing && objEdit.mesh ? objEdit.mesh : pg;
    pp.emits.forEach((em, i) => { if (em.off) return; const S = kitEmitSpot(bm && bm.body, em); host.localToWorld(v.set(S[0], S[1], S[2]));
      all.push([v.x, v.y, v.z, (v.x - t.x) ** 2 + (v.z - t.z) ** 2, null, em.col || [1, 0.78, 0.45], em.pow ?? 1, em.reach ?? 0.6, `kit:${plId}:${pp.id}|e${i}`, { ...fl(em, false), kind: 'face' }]); });
  }
  if (heroWho() && (heroMode() === 'flash' || heroBallOn())) all.push(...heroLightQs(t));
  if (typeof sendell === 'object' && sendell && sendell.at && sendellCfg.on) { const a = sendell.at, k = sendellCfg.pow * (0.85 + 0.15 * Math.sin(performance.now() / 1000 * 2.3));
    all.push([a.x, a.y, a.z, (a.x - t.x) ** 2 + (a.z - t.z) ** 2, null, [0.55, 0.86, 1], k, sendellCfg.reach, 'sendell', { day: true, halo: false, shadow: false, mood: false, flick: 0.04, kind: 'hero' }]); }   // (playing, or standing at his spot while you edit: his light to try)   // Twinsen's own (his light, his Magic Ball)
  (lampCfg.free.get(isle.name) || []).forEach((f, i) => {
    if (f.off) return;
    const o = f.ofs || [0, 0, 0], x = f.p[0] + o[0], y = f.p[1] + o[1], z = f.p[2] + o[2];
    all.push([x, y, z, (x - t.x) ** 2 + (z - t.z) ** 2, null, f.col || art('lamp'), (f.pow ?? 1) * beaconBlink(f, performance.now() / 1000), f.reach ?? 1, 'free:' + i, { ...fl(f, f.mood), kind: f.mood ? 'mood' : 'free' }]);
  });
  return all.sort((a, b) => a[3] - b[3]);
}
// the colour you last clicked on a thing (for Glowing beam and for a part's look): { key, col, k }
let lastClick = null;
function clickedPart(th, hit) {
  const mesh = hit && hit.object, ac = mesh && mesh.geometry && mesh.geometry.attributes.aColor;
  if (!ac || hit.faceIndex === undefined || hit.faceIndex === null) return null;
  return { key: th.key, col: Math.round(ac.array[hit.faceIndex * 3]), k: meshK(th.g, mesh) };
}
const thingName = th => th.actor ? `Actor ${th.g.userData.actor.index ?? '(Twinsen)'} of scene ${th.g.userData.scene ? th.g.userData.scene.num : '?'}` : `Model ${th.d.body} in section ${th.sec.cx},${th.sec.cz}`;
// clicks while editing lights: an object or actor is picked (a light, or one that could be made one; a click never
// makes one), remembering which colour of it you clicked; Alt+click on the ground puts a light there
function editLightClick(hit, e) {
  const isle = state.isleShown; if (!isle) return;
  let o = hit && hit.object; while (o && !o.userData.decor && !o.userData.section && !o.userData.actor) o = o.parent;
  if (lightEdit.adding === 'face') { if (!o || !o.userData.decor) { status('Click a face of an object: a window, a sign.', true); return; } addGlowFace(isle, o, hit, e.shiftKey); return; }
  if (lightEdit.adding === 'light' || lightEdit.adding === 'mood') { if (!hit) { status('Click where it goes: the ground, a wall, an object.', true); return; } addFreeLight(isle, hit, lightEdit.adding === 'mood', e.shiftKey); return; }
  if (!e.altKey) {   // a light you put down: picked by clicking near where it shines from
    const r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3(); let best = -1, bd = 28;
    (lampCfg.free.get(isle.name) || []).forEach((f, i) => {
      const q = f.ofs || [0, 0, 0]; v.set(f.p[0] + q[0], f.p[1] + q[1], f.p[2] + q[2]).project(camera); if (v.z > 1) return;
      const dd = Math.hypot((v.x + 1) / 2 * r.width + r.left - e.clientX, (1 - v.y) / 2 * r.height + r.top - e.clientY);
      if (dd < bd) { bd = dd; best = i; }
    });
    if (best >= 0) { lightEdit.sel = { kind: 'free', i: best }; status('Your light. Delete removes it.'); updateLightSel(); return; }
  }
  const th = o && o.userData.decor ? { key: decorKey(isle, o.userData.section, o.userData.decor), g: o, d: o.userData.decor, sec: o.userData.section }
    : o && o.userData.actor ? { key: actorKey(isle, o), g: o, actor: true } : null;
  if (th && !e.altKey) {
    const cp = clickedPart(th, hit); if (cp) lastClick = cp;
    lightEdit.sel = th.actor ? { kind: 'actor', key: th.key } : { kind: 'decor', key: th.key, d: th.d, sec: th.sec };
    const said = cp ? ` (you clicked its colour ${cp.col})` : '';
    status(thingLight(isle, th) ? `Light: ${thingName(th)}${said}. Delete removes it.` : `${thingName(th)} isn't a light${said}. "Make it a light" turns it into one; its opacity is below.`);
  } else if (hit && e.altKey) {
    lookEdit('put down a light', () => {
      const list = lampCfg.free.get(isle.name) || [];
      list.push({ p: [Math.round(hit.point.x), Math.round(hit.point.y + 700), Math.round(hit.point.z)], col: art('lamp').slice(), pow: 1, reach: 1 });
      lampCfg.free.set(isle.name, list); saveLights();
      lightEdit.sel = { kind: 'free', i: list.length - 1 };
    });
    status('A new light, 700 above the ground there. Set its colour, intensity and reach in the panel.');
  } else { lightEdit.sel = null; status('Click a light, an object or an actor; Alt+click the ground to put a new light there.'); }
  updateLightSel();
}
function selRecord(create) {
  const sel = lightEdit.sel, isle = state.isleShown; if (!sel || !isle) return null;
  if (sel.kind === 'free') return (lampCfg.free.get(isle.name) || [])[sel.i] || null;
  if (sel.kind === 'emit') { const r = lampCfg.inst.get(selRK(sel)); return r && r.emits ? r.emits[sel.i] || null : null; }
  if (sel.kind === 'beacon') { const r = lampCfg.inst.get(selRK(sel)); return r && r.beacons ? r.beacons[sel.i] || null : null; }
  let rec = lampCfg.inst.get(selRK(sel));
  if (!rec && create) { rec = {}; lampCfg.inst.set(selRK(sel), rec); }
  return rec || {};
}
function updateLightSel() {
  const rec = selRecord(false), show = lightEdit.on && !!rec && state.mode === 'isle';
  opt('lpLightSel').hidden = !show;
  opt('lpLightEdit').classList.toggle('on', lightEdit.on); opt('lpLightEdit').textContent = lightEdit.on ? 'Done editing lights' : 'Edit lights';
  opt('lpLightHint').textContent = lightEdit.on ? 'in the Lights panel' : '';
  if (show) {
    const sel = lightEdit.sel, free = sel.kind === 'free', beacon = sel.kind === 'beacon', emit = sel.kind === 'emit' || beacon, mood = free && !!rec.mood;
    opt('lsName').textContent = lightName(sel);
    const col = rec.col || (emit ? [1, 0.78, 0.45] : art('lamp')), pow = rec.pow ?? 1, reach = rec.reach ?? (emit ? 0.6 : 1), ofs = rec.ofs || [0, 0, 0];
    ['X', 'Y', 'Z'].forEach((a, i) => { opt('lsOfs' + a).value = ofs[i]; const nb = opt('lsOfs' + a + 'Num'); if (document.activeElement !== nb) nb.value = ofs[i]; });
    opt('lsCol').value = toHex(col); opt('lsPow').value = Math.round(pow * 100); opt('lsReach').value = Math.round(reach * 100);
    opt('lsPowVal').textContent = Math.round(pow * 100) + '%'; opt('lsReachVal').textContent = Math.round(reach * 100) + '%';
    { const vv = rec.vis ?? 1; opt('lsVis').value = Math.round(vv * 100); opt('lsVisVal').textContent = Math.round(vv * 100) + '%'; }
    { const fk = rec.flick ?? (mood ? 0 : lampCfg.flick); opt('lsFlick').value = Math.round(fk * 100); opt('lsFlickVal').textContent = Math.round(fk * 100) + '%' + (rec.flick === undefined ? ' (all)' : ''); }
    opt('lsBeam').checked = !!rec.beam; opt('lsBeam').parentElement.hidden = free || emit;
    opt('lsBeamShadow').checked = !!rec.beamShadow; opt('lsBeamOpts').hidden = free || emit || !rec.beam;
    opt('lsShadow').checked = rec.shadow !== false; opt('lsHalo').checked = rec.halo !== undefined ? !!rec.halo : !mood; opt('lsDay').checked = rec.day !== undefined ? !!rec.day : mood;
    opt('lsMood').parentElement.hidden = !free; opt('lsMood').checked = mood;
    opt('lsBlink').value = rec.pat || 'steady'; opt('lsSpeedRow').hidden = !rec.pat || rec.pat === 'steady';
    { const can = ((!!sel.d || sel.kind === 'actor') && !free && !emit) || !!rec.ray, sp = rec.spin || rec.spinWas || 6; opt('lsSpinRow').hidden = !can; opt('lsSpin').checked = !!rec.spin; opt('lsSpinSpd').value = sp; opt('lsSpinSpd').disabled = !rec.spin; opt('lsSpinVal').textContent = `${Math.abs(sp)}/min ${sp < 0 ? '↺' : '↻'}`;
      const pv = rec.pivot || [0, 0]; opt('lsPivX').value = pv[0]; opt('lsPivZ').value = pv[1]; opt('lsPivXVal').textContent = pv[0]; opt('lsPivZVal').textContent = pv[1];
      for (const id of ['lsPivL1', 'lsPivR1', 'lsPivL2', 'lsPivR2']) opt(id).hidden = !rec.spin || !!rec.ray; }
    { const R = rec.ray, box = opt('lsRayBox'); box.hidden = beacon; opt('lsRay').checked = !!R; for (const el of box.querySelectorAll('.art-sub, .row')) el.hidden = !R;
      const v = { Yaw: R ? R.yaw ?? 0 : 0, Pitch: R ? R.pitch ?? 0 : 0, Cone: R ? R.cone ?? 12 : 12, Len: R ? R.len ?? 8000 : 8000, Vis: Math.round((R ? R.vis ?? 1 : 1) * 100) };
      for (const [k, x] of Object.entries(v)) { opt('lsRay' + k).value = x; opt('lsRay' + k + 'Val').textContent = k === 'Vis' ? x + '%' : k === 'Len' ? String(x) : x + '°'; }
      if (R) opt('lsSpinRow').hidden = false; }
    { const per = rec.period || 1.2; opt('lsSpeed').value = Math.round(per * 100); opt('lsSpeedVal').textContent = per.toFixed(2) + ' s'; }
    opt('lsOn').checked = !rec.off;
    if (beacon) { opt('lsShadow').checked = rec.shadow === true; opt('lsHalo').checked = rec.halo ?? true; opt('lsDay').checked = rec.day ?? true; opt('lsFlick').value = Math.round((rec.flick ?? 0) * 100); opt('lsFlickVal').textContent = Math.round((rec.flick ?? 0) * 100) + '%'; }
    const th = thingOf(sel), lit = free || emit || !!(th && thingLight(state.isleShown, th));
    opt('lsOnRow').hidden = !(free || emit);   // a lamp of the game, or an object made a light, is taken off with Remove
    opt('lsMakeRow').hidden = lit; opt('lsControls').hidden = !lit;
  }
  updateLookBlock(); if (typeof updateLightsUi === 'function') updateLightsUi();
}
const lightSelEdit = (fn, label = 'changed a light') => () => lookEdit(label, () => { const rec = selRecord(true); if (!rec) return; fn(rec); saveLights(); updateLightSel(); });
opt('lsCol').addEventListener('input', e => lightSelEdit(r => { r.col = fromHex(e.target.value); }, 'light colour')());
opt('lsPow').addEventListener('input', e => lightSelEdit(r => { r.pow = +e.target.value / 100; }, 'light intensity')());
opt('lsReach').addEventListener('input', e => lightSelEdit(r => { r.reach = +e.target.value / 100; }, 'light reach')());
opt('lsVis').addEventListener('input', e => { lightSelEdit(r => { r.vis = +e.target.value / 100; }, 'how bright its glow looks')(); opt('lsVisVal').textContent = e.target.value + '%'; });
opt('lsFlick').addEventListener('input', e => lightSelEdit(r => { r.flick = +e.target.value / 100; }, 'light flicker')());
opt('lsBlink').addEventListener('change', e => lightSelEdit(r => { if (e.target.value === 'steady') delete r.pat; else { r.pat = e.target.value; if (!r.period) r.period = e.target.value === 'strobe' ? 1.6 : e.target.value === 'blink' ? 1 : 1.3; } }, 'how a light shines over time')());
opt('lsSpeed').addEventListener('input', e => lightSelEdit(r => { r.period = +e.target.value / 100; }, 'how fast a light blinks')());
opt('lsOn').addEventListener('change', e => lightSelEdit(r => { if (e.target.checked) delete r.off; else r.off = true; }, e.target.checked ? 'switched a light on' : 'switched a light off')());
['X', 'Y', 'Z'].forEach((a, i) => opt('lsOfs' + a).addEventListener('input', e => lightSelEdit(r => { r.ofs = (r.ofs || [0, 0, 0]).slice(); r.ofs[i] = +e.target.value; }, 'moved a light')()));
['X', 'Y', 'Z'].forEach((a, i) => opt('lsOfs' + a + 'Num').addEventListener('input', e => { const v = parseFloat(e.target.value); if (isFinite(v)) lightSelEdit(r => { r.ofs = (r.ofs || [0, 0, 0]).slice(); r.ofs[i] = Math.round(v); }, 'moved a light')(); }));
opt('lsSpin').addEventListener('change', e => lightSelEdit(r => { if (e.target.checked) r.spin = r.spinWas || 6; else { if (r.spin) r.spinWas = r.spin; delete r.spin; } }, e.target.checked ? 'set a light turning' : 'stopped a light turning')());
['X', 'Z'].forEach((a, i) => opt('lsPiv' + a).addEventListener('input', e => lightSelEdit(r => { r.pivot = (r.pivot || [0, 0]).slice(); r.pivot[i] = +e.target.value; }, 'moved where a light turns')()));
opt('lsRay').addEventListener('change', e => lightSelEdit(r => { if (e.target.checked) r.ray = r.rayWas || { yaw: 0, pitch: -10, cone: 12, len: 8000, vis: 1 }; else { r.rayWas = r.ray; delete r.ray; } }, e.target.checked ? 'made a light a ray' : 'made a light shine all round')());
for (const [id, k, f] of [['lsRayYaw', 'yaw', 1], ['lsRayPitch', 'pitch', 1], ['lsRayCone', 'cone', 1], ['lsRayLen', 'len', 1], ['lsRayVis', 'vis', 0.01]]) opt(id).addEventListener('input', e => lightSelEdit(r => { if (!r.ray) return; r.ray = { ...r.ray, [k]: +e.target.value * f }; }, 'shaped a ray')());
opt('lsSpinSpd').addEventListener('input', e => lightSelEdit(r => { const v = +e.target.value; r.spin = v === 0 ? 0.5 : v; r.spinWas = r.spin; }, 'how fast a light turns')());
opt('lsBeamShadow').addEventListener('change', e => lightSelEdit(r => { r.beamShadow = e.target.checked; }, 'glow shadow')());
opt('lsOfsReset').addEventListener('click', lightSelEdit(r => { delete r.ofs; }, 'recentred a light'));
opt('lsBeam').addEventListener('change', e => lightSelEdit(r => {
  r.beam = e.target.checked;
  if (r.beam && r.beamShadow === undefined) r.beamShadow = true;   // a glowing part keeps its shadow unless you untick it
  if (r.beam) {
    const cp = lastClick && lastClick.key === lightEdit.sel.key ? lastClick : null;
    r.beamCol = cp ? cp.col : (r.lastCol ?? null); r.beamGeo = cp ? cp.k : (r.lastGeo ?? 0);
    if (!objLook.has(selRK(lightEdit.sel))) { objLook.set(selRK(lightEdit.sel), { op: 0, part: r.beamCol, k: r.beamGeo }); saveLooks(); }   // a new glow shows only its light; raise its opacity to see the part
  }
}, 'glowing beam')());
// remove the light picked: a lamp the game has stays dark; one you made, or put down, is forgotten
function removeSelLight() {
  const sel = lightEdit.sel, isle = state.isleShown; if (!sel || !isle) return;
  lookEdit('removed a light', () => {
    if (sel.kind === 'free') { const list = lampCfg.free.get(isle.name) || []; list.splice(sel.i, 1); lampCfg.free.set(isle.name, list); }
    else if (sel.kind === 'emit') { const r = lampCfg.inst.get(selRK(sel)); if (r && r.emits) { r.emits.splice(sel.i, 1); if (!r.emits.length) delete r.emits; } }
    else if (sel.kind === 'beacon') { const r = lampCfg.inst.get(selRK(sel)); if (r && r.beacons) { r.beacons.splice(sel.i, 1); if (!r.beacons.length) delete r.beacons; } }
    else if (sel.kind === 'decor' && lampSpot(isle, sel.d.body)) { const rec = lampCfg.inst.get(selRK(sel)) || {}; rec.off = true; rec.force = false; lampCfg.inst.set(selRK(sel), rec); }
    else { const r = lampCfg.inst.get(selRK(sel)); if (r && r.emits) lampCfg.inst.set(selRK(sel), { emits: r.emits }); else lampCfg.inst.delete(selRK(sel)); }   // its glowing faces stay
    saveLights();
  });
  lightEdit.sel = null; if (lightEdit.on && isleEdit.sel) selectDecor(isleEdit.sel); updateLightSel(); status('Light removed (Ctrl+Z brings it back).');
}
opt('lsOff').addEventListener('click', removeSelLight);
opt('lsMake').addEventListener('click', lightSelEdit(r => { r.force = true; r.off = false; }, 'made a light'));
opt('lsReset').addEventListener('click', () => {
  const sel = lightEdit.sel, isle = state.isleShown; if (!sel || !isle) return;
  lookEdit('reset a light', () => {
    if (sel.kind === 'free') { const f = (lampCfg.free.get(isle.name) || [])[sel.i]; if (f) { const mood = !!f.mood; for (const k of Object.keys(f)) if (k !== 'p') delete f[k]; Object.assign(f, mood ? { col: [0.55, 0.62, 1], pow: 0.8, reach: 2, mood: true } : { col: art('lamp').slice(), pow: 1, reach: 1 }); } }
    else if (sel.kind === 'beacon') { const b = selRecord(false); if (b) { const keep = { at: b.at, size: b.size, phase: b.phase, pat: b.pat === 'steady' ? 'steady' : b.pat || 'beacon' }; for (const k of Object.keys(b)) delete b[k]; Object.assign(b, keep, keep.pat === 'strobe' ? { col: [1, 1, 1], period: 1.6, pow: 3.2, reach: 1.1 } : keep.pat === 'steady' ? { col: [1, 0.12, 0.08], pow: 0.3, reach: 0.2, vis: 0.65 } : { col: [1, 0.12, 0.08], period: 1.3, pow: 1.6, reach: 0.5 }); } }
    else if (sel.kind === 'emit') { const r = lampCfg.inst.get(selRK(sel)), em = r && r.emits && r.emits[sel.i]; if (em) { for (const k of Object.keys(em)) if (k !== 'polys' && k !== 'at' && k !== 'n') delete em[k]; Object.assign(em, { col: [1, 0.78, 0.45], pow: 1, reach: 0.6 }); } }
    else { const rec = lampCfg.inst.get(selRK(sel)); if (rec) { const keep = {}; if (rec.force) keep.force = true; if (rec.emits) keep.emits = rec.emits; lampCfg.inst.set(selRK(sel), keep); } }
    saveLights();
  });
  updateLightSel();
});
opt('lpLightEdit').addEventListener('click', () => { if (state.mode === 'isle') setIsleTool(isleEdit.tool === 'lights' ? 'look' : 'lights'); });
// the light being edited, ringed
lightEdit.marker = new THREE.Mesh(new THREE.SphereGeometry(220, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd060, wireframe: true, transparent: true, opacity: 0.8, depthTest: false }));
lightEdit.marker.renderOrder = 30; lightEdit.marker.visible = false; scene.add(lightEdit.marker);

