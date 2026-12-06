/* --- Turning lights (the light's Rotate, Speed and Pivot): the thing itself stays where it is, drawn as a faint ghost
   with its box, so it is easy to pick and move; a copy of it is drawn turning round the pivot (its middle, moved by the
   Pivot sliders: a lighthouse's ray round the tower), Speed turns a minute (less than 0: the other way), and its lights
   go round with the copy (a light set off its middle circles the pivot). The saved facing stays as it is. --- */
const spinNow = new Map(), _spinY = new THREE.Vector3(0, 1, 0), _spinM = new THREE.Matrix4(), _spinT = new THREE.Matrix4();
const spinGhostMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.14, depthWrite: false });
// how fast a thing turns: its own Rotate (object panel), else its light's Rotate when that light isn't a ray (a ray turns alone)
const spinSpeed = r => (r.turn && r.turn.spd) || (r.spin && !r.ray ? r.spin : 0);
const spinPivot = r => (r.turn && r.turn.spd ? r.turn.pivot : r.pivot) || [0, 0];
function spinTargets(isle) {
  const out = new Map(); let any = false;
  for (const r of lampCfg.inst.values()) if (r && spinSpeed(r)) { any = true; break; }
  if (!any || state.mode !== 'isle' || !isle || !isle.parsed || !isleEdit.groupOf) return out;
  for (const sec of isle.parsed.sections) for (const d of sec.decors) { const rec = lampCfg.inst.get(recKey(isle, sec, d)); if (rec && spinSpeed(rec)) { const g = isleEdit.groupOf.get(d); if (g && g.visible) out.set(g, rec); } }
  if (isleLayers.actors && isleLayers.actors.visible) for (const [key, g] of actorGroups()) { const rec = lampCfg.inst.get(tk({ key })); if (rec && spinSpeed(rec) && g.visible) out.set(g, rec); }
  return out;
}
// the thing itself is left as it is (its materials, looks, glows untouched) but not drawn: it moves to layer 9, which
// the view doesn't draw and picking still sees (the raycaster looks at 9 too); a ghost copy at rest shows where it is
function spinUnghost(S) {
  for (const o of S.orig) { if (o.userData.spinHidden) { o.layers.enable(0); o.layers.disable(9); delete o.userData.spinHidden; } if (o.userData.spinNoSh) { delete o.userData.noShadow; delete o.userData.spinNoSh; } }
  for (const x of [S.clone, S.ghost, S.pv]) if (x && x.parent) x.parent.remove(x);
}
function spinCopy(g, inv, mat) {
  const grp = new THREE.Group(), orig = [];
  grp.matrixAutoUpdate = false;
  g.traverse(o => {
    if (!o.isMesh) return;
    const c = new THREE.Mesh(o.geometry, mat || o.material); c.matrixAutoUpdate = false; c.matrix.multiplyMatrices(inv, o.matrixWorld);
    c.raycast = () => { }; c.frustumCulled = false; c.renderOrder = o.renderOrder; if (mat || (o.userData.noShadow && !o.userData.spinNoSh)) c.userData.noShadow = true;
    grp.add(c); orig.push(o);
  });
  return { grp, orig };
}
function spinClone(g) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const a = spinCopy(g, inv, null), b = spinCopy(g, inv, spinGhostMat);
  a.grp.name = 'spinning'; b.grp.name = 'spin ghost';
  const pv = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 1600, 6), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.6, depthTest: false }));   // the pivot, while editing
  pv.renderOrder = 25; pv.raycast = () => { }; pv.userData.noShadow = true;
  return { clone: a.grp, ghost: b.grp, orig: a.orig, pv, n: a.orig.length };
}
function spinFrame(now) {
  const isle = state.isleShown, T = spinTargets(isle), editing = !(typeof play === 'object' && play && play.on) && !document.body.classList.contains('photo');
  for (const [g, S] of spinNow) if (!T.has(g) || !g.parent) { spinUnghost(S); spinNow.delete(g); }   // stopped: itself again
  for (const [g, rec] of T) {
    let S = spinNow.get(g), n = 0; g.traverse(o => { if (o.isMesh) n++; });
    if (!S || S.n !== n || S.clone.parent !== g.parent) { if (S) spinUnghost(S); S = spinClone(g); g.parent.add(S.clone, S.ghost, S.pv); spinNow.set(g, S); }
    for (const o of S.orig) {   // itself: not drawn, casts nothing, still picked
      if (!o.userData.spinHidden) { o.userData.spinHidden = true; o.layers.disable(0); o.layers.enable(9); }
      if (!o.userData.noShadow) { o.userData.noShadow = true; o.userData.spinNoSh = true; }
      o.layers.disable(1); o.layers.disable(7);
    }
    // the turn, round the pivot (its middle, or moved by the Pivot sliders, in the island's axes)
    g.updateMatrixWorld(true);
    const P = new THREE.Vector3().setFromMatrixPosition(g.matrixWorld), pv = spinPivot(rec); P.x += pv[0]; P.z += pv[1];
    const ang = -(now / 60000) * spinSpeed(rec) * Math.PI * 2;
    _spinM.makeTranslation(P.x, P.y, P.z).multiply(_spinT.makeRotationY(ang)).multiply(_spinT.makeTranslation(-P.x, -P.y, -P.z));
    S.spinM = (S.spinM || new THREE.Matrix4()).copy(_spinM); S.spinQ = (S.spinQ || new THREE.Quaternion()).setFromAxisAngle(_spinY, ang);
    const parentInv = new THREE.Matrix4().copy(g.parent.matrixWorld).invert();
    S.clone.matrix.multiplyMatrices(parentInv, _spinM).multiply(g.matrixWorld); S.clone.matrixWorldNeedsUpdate = true; S.clone.updateMatrixWorld(true);
    S.ghost.matrix.multiplyMatrices(parentInv, g.matrixWorld); S.ghost.matrixWorldNeedsUpdate = true; S.ghost.updateMatrixWorld(true); S.ghost.visible = editing;
    S.pv.visible = editing; S.pv.position.copy(P).applyMatrix4(parentInv); S.pv.position.y += 800; S.pv.updateMatrixWorld(true);
  }
}
// the object panel's Rotate: the picked object's own turn (kept with its light records: shared by the model's copies unless unique)
function objSpinKey() { const isle = state.isleShown, d = isleEdit.sel; if (!isle || !d || !isle.parsed) return null; const sec = secOfDecor(isle.parsed, d); return sec ? recKey(isle, sec, d) : null; }
function syncObjSpin() {
  const k = objSpinKey(), row = opt('ipSpinRow'); if (!row) return; row.hidden = !k; opt('ipPivRow').hidden = true; if (!k) return;
  const T = (lampCfg.inst.get(k) || {}).turn || {}, sp = T.spd || T.was || 6, pv = T.pivot || [0, 0];
  opt('ipSpin').checked = !!T.spd; opt('ipSpinSpd').value = sp; opt('ipSpinSpd').disabled = !T.spd; opt('ipSpinVal').textContent = `${Math.abs(sp)}/min ${sp < 0 ? '↺' : '↻'}`;
  opt('ipPivRow').hidden = !T.spd; opt('ipPivX').value = pv[0]; opt('ipPivZ').value = pv[1]; opt('ipPivVal').textContent = `${pv[0]}, ${pv[1]}`;
}
function objSpinEdit(fn) { const k = objSpinKey(); if (!k) return; const rec = lampCfg.inst.get(k) || {}; rec.turn = { ...(rec.turn || {}) }; fn(rec.turn); if (!rec.turn.spd && !rec.turn.was && !rec.turn.pivot) delete rec.turn; lampCfg.inst.set(k, rec); saveLights(); syncObjSpin(); }
opt('ipSpin').addEventListener('change', e => objSpinEdit(T => { if (e.target.checked) T.spd = T.was || 6; else { if (T.spd) T.was = T.spd; delete T.spd; } }));
opt('ipSpinSpd').addEventListener('input', e => objSpinEdit(T => { const v = +e.target.value; T.spd = v === 0 ? 0.5 : v; T.was = T.spd; }));
for (const [id, i] of [['ipPivX', 0], ['ipPivZ', 1]]) opt(id).addEventListener('input', e => objSpinEdit(T => { T.pivot = (T.pivot || [0, 0]).slice(); T.pivot[i] = +e.target.value; }));

// a light of a turning thing: where it is now (its place, and an offset's direction)
function spinPt(g, v) { const S = g && spinNow.get(g); if (S && S.spinM) v.applyMatrix4(S.spinM); return v; }
function spinDir(g, v) { const S = g && spinNow.get(g); if (S && S.spinQ) v.applyQuaternion(S.spinQ); return v; }

function isleLampFrame() {
  // the palettes this island's light uses (the lamp-lit one too): built for this island's colours. They were built only
  // when the sky look changed, so with the game's own sky (graded stays false) the lamp-lit palette stayed black: a
  // black pool round every light (Twinsen's ball after Play) until some light setting was touched
  if (state.isleShown && state.isleShown.colours && atmo.gradedFor !== state.isleShown.colours) gradeIslePalette(atmo.graded);
  spinFrame(performance.now());
  glowNow.clear();
  const P = atmo.preset !== 'original' && enhU.uAtmo.value ? currentPreset() : null, lp = lampPow(), isle = state.isleShown;
  const night = (P ? P.lamps || 0 : 0) * lp;   // the lamps at this hour (what you see is what the time of day has)
  skyU.uWetLine.value = state.mode === 'isle' && enhU.uEnh.value ? art('wetline') : 0; skyU.uWetLineH.value = Math.max(30, (artCfg.wetlineH ?? 0.26) * 1000);
  { // the sunset glow: strongest as the sun nears the horizon (sun height 0–8°), gone below −5° and above 24°
    const el = P && typeof P.elev === 'number' ? P.elev : lightCfg.elev, ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const dk = !artOn('duskAuto') ? 1 : typeof el === 'number' ? ss(-5, 1, el) * (1 - ss(8, 24, el)) : 0,   // (the override: off, it's on whatever the hour)
      sw = enhU.uSunW.value, c = artCfg.duskCol || ART_DEFAULTS.duskCol;
    skyU.uDusk.value = state.mode === 'isle' && enhU.uEnh.value ? art('dusk') * dk * 0.8 : 0;
    skyU.uDuskDir.value.set(sw.x, Math.max(sw.y, 0) + 0.25, sw.z).normalize(); skyU.uDuskCol.value.set(c[0], c[1], c[2]);
  }
  skyU.uMoonFill.value = state.mode === 'isle' && enhU.uEnh.value ? art('moon') * (artOn('moonNight') ? Math.min(1, P ? P.lamps || 0 : 0) : 1) * 0.6 : 0; skyU.uMoonCurve.value = artCfg.moonCurve ?? 0.5; skyU.uMoonMid.value = artCfg.moonMid ?? 0.55;
  let n = 0, G = 0; lightsAll = []; heroSpotI = -1; enhU.uHeroLampA.value = -1; enhU.uHeroLampB.value = -1;
  if (state.mode === 'isle' && enhU.uEnh.value && lp > 0.001 && isle && isle.parsed && isleEdit.groupOf) {
    const every = collectLights(isle, controls.target, night); lampsSeen = every; lightsAll = every; atmo.lampTotal = every.length;
    const pw = q => q[9].day ? Math.max(lp, night) : night;   // one that shines by day: at full strength whatever the hour
    const live = every.filter(q => pw(q) * q[6] > 0.001);
    const sh = [], rest = []; for (const q of live) (q[9].shadow && sh.length < 4 ? sh : rest).push(q);   // the four nearest that cast shadows go first
    const all = sh.concat(rest); n = Math.min(all.length, 48); heroSpotI = all.findIndex(q => q[8] === 'hero-flash');   // the order the shader has them in
    enhU.uHeroLampA.value = all.findIndex(q => q[8] === 'hero-ball'); enhU.uHeroLampB.value = heroSpotI;
    for (let i = 0; i < n; i++) G = Math.max(G, pw(all[i]));
    for (let i = 0; i < n; i++) {   // a street lamp stands 2,500 high: reach well past that
      const q = all[i]; { const r = q[9].ray; if (r) enhU.uIsleLampDir.value[i].set(r.dir[0], r.dir[1], r.dir[2], r.cos); else enhU.uIsleLampDir.value[i].set(0, 0, 0, -2); }
      enhU.uIsleLamp.value[i].set(q[0], q[1], q[2], lampCfg.reach * 1280 * q[7]); enhU.uIsleLampCol.value[i].set(...q[5]); enhU.uIsleLampSrc.value[i] = q[9].mood ? 0 : 1; enhU.uIsleLampK.value[i] = q[6] * pw(q) / G * (q[9].flick > 0 ? 1 + 0.28 * q[9].flick * flickAt(flickSeed(q[8]), performance.now() / 1000) : 1);
    }
    rayBeamsFrame(all.slice(0, n), all.slice(0, n).map((q, i) => enhU.uIsleLampK.value[i] * Math.min(enhU.uIsleLampPow.value, 2)));   // the rays' beams
    // a glow around each light you can see (not mood lights), when lamps are lit
    const halos = night > 0.001 ? all.filter(q => q[9].halo) : [], m = new THREE.Matrix4(), col = new THREE.Color(); lampGlow.count = Math.min(halos.length, 256);
    for (let i = 0; i < lampGlow.count; i++) { lampGlow.setMatrixAt(i, m.makeTranslation(halos[i][0], halos[i][1], halos[i][2])); lampGlow.setColorAt(i, col.setRGB(...halos[i][5]).multiplyScalar(Math.min(halos[i][6], 2) * (halos[i][9].vis ?? 1) * (halos[i][9].flick > 0 ? 1 + 0.35 * halos[i][9].flick * flickAt(flickSeed(halos[i][8]), performance.now() / 1000) : 1))); }
    lampGlow.instanceMatrix.needsUpdate = true; if (lampGlow.instanceColor) lampGlow.instanceColor.needsUpdate = true;
    // the light being edited, ringed
    const sk = lightEdit.on ? selKey(lightEdit.sel) : null, cur = sk && every.find(q => q[8] === sk);
    lightEdit.marker.visible = !!cur; if (cur) lightEdit.marker.position.set(cur[0], cur[1], cur[2]);
    lampShadowMax = night > 0.2 ? sh.length : 0; renderLampShadows(all, n);   // by day the sun drowns a lamp's shadow out: no shadow maps (each is the scene drawn once more)
  }
  if (!n) { enhU.uLampShadowN.value = 0; lampGlow.count = 0; if (lightEdit.marker) lightEdit.marker.visible = lightEdit.marker.visible && lightsAll.length > 0; }
  lookFrame(); emitFrame(night, lp); lightListFrame();
  enhU.uIsleLampN.value = n; enhU.uIsleLampPow.value = G;
  lampGlow.visible = lampGlow.count > 0; lampGlow.material.uniforms.uGlow.value = Math.min(night, 1.5);
  heroLightFrame(n, night);
  if (state.mode === 'isle') {
    const txt = !lightCfg.on ? '' : night > 0.001 ? `${atmo.lampTotal || 0} lights on this island, lit` : 'lamps light up at sunset and night';
    if (opt('lpLampInfo').textContent !== txt) opt('lpLampInfo').textContent = txt;
  }
}
// picking on an island: a click on an object makes its model a lamp, or stops it being one
function pickIsleLamp(hit) {
  const isle = state.isleShown; let o = hit && hit.object; while (o && !o.userData.decor) o = o.parent;
  if (!isle || !o) { status('Click an object (a lamp post, a lantern, a lit window) to make it a light.'); return; }
  const n = o.userData.decor.body, key = `${isle.name}:${n}`, was = !!lampSpot(isle, n);
  lookEdit(was ? 'stopped a lamp model' : 'made a lamp model', () => { lampCfg.isle.set(key, !was); saveIsleLamps(); });
  let copies = 0; for (const sec of isle.parsed.sections) for (const d of sec.decors) if (d.body === n) copies++;
  status(`${was ? 'No longer a lamp' : 'Now a lamp'}: model ${n} of ${isle.name} · ${copies} cop${copies === 1 ? 'y' : 'ies'} on this island${was ? '' : ' (they light up at sunset and night)'}`);
}

