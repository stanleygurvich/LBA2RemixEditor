/* --- Enhanced lighting ---
   The game's look comes from its palette: every lit pixel is a palette colour picked from a 16-colour
   ramp (models) or through the island's shading table (16 lines × 256 colours). This mode keeps that
   last step exactly, and changes what decides the line: the sun per pixel instead of per vertex or baked,
   an ambient floor, and real-time shadows from a depth map rendered from the sun, cast by the ground,
   the objects and the actors. An ordered 4×4 dither picks between neighbouring lines, so gradients stay
   smooth while every pixel is still a palette colour. The sun is the island's own (each section stores
   it as AlphaLight, BetaLight) or one you set. */
// lamps: a kind of block (room style : block) → the brick of it the light sits in. Kept in this browser.
// built in: the lamps of block library 0 (Twinsen's house and the other Citadel homes): floor lamps (block 29, lit
// from their shade, brick 5), wall lamps (89) and candles (86). Picking lamps replaces these with your own list.
const DEFAULT_LAMPS = {
  '0:29': 5, '0:89': 1, '0:86': 1, '0:90': 1,   // a standing lamp, wall lamps, a candle
  '4:19': 13, '4:20': 12, '17:19': 13, '17:20': 12,   // caged bulkhead lamps in a wall
  '5:26': 2, '5:27': 2,   // hanging lanterns
  '8:73': 2, '8:82': 2, '13:60': 2, '13:61': 2, '13:203': 5, '15:8': 29,   // white globes: wall lamps, table lamps, a lamp on a stand
  '9:28': 0, '9:29': 0, '11:9': 2, '11:10': 2,   // green glass: wall lamps, crystal torches
  '15:53': 1, '16:30': 2, '15:54': 1,   // cyan oil lamps
  '1:7': 6, '3:130': 1, '7:20': 1, '16:20': 1, '14:165': 3, '14:167': 2, '14:168': 2,   // cyan: globes on pillars, glass "mushroom" lamps, lamp posts, caged wall lamps
  '4:144': 5, '17:144': 5,   // hanging white dome lamps
};
const OLD_DEFAULT_LAMPS = ['0:29', '0:89', '0:86'];
// windows: a kind of block (room style : block) whose glass lets daylight in (the room light's "Daylight through windows")
const DEFAULT_WINDOWS = new Set([
  '0:87', '0:88',   // Citadel homes: windows with curtains (left wall, right wall)
  '2:71', '2:101', '2:102',   // a window with its blind half down; four-pane windows with a sill
  '7:156', '7:157',   // light blue glass in riveted frames (7:211, 212, 214 are an escalator's glass sides: not windows)
  '8:45',   // a wooden two-pane window
  '9:56', '9:57',   // the palace's tall windows
  '13:16',   // a wooden four-pane window
  '16:156', '16:157',   // light blue glass in riveted frames
]);
function roomWindowBlocks(style) { const s = new Set(); for (const k of DEFAULT_WINDOWS) { const [st, b] = k.split(':').map(Number); if (st === style) s.add(b); } return s; }   // (what a table saved before 2026-12-10 was built on)
// art direction (rain haze, wetness, colour tints, lamp colour): the defaults, and what this browser kept
const ART_DEFAULTS = { wetline: 0.25, wetlineH: 0.26, dusk: 0.5, duskCol: [1, 0.55, 0.42], objBright: 1, charBright: 1, moon: 0.25, moonCurve: 0.5, moonMid: 0.55, on: {}, origDark: 0.5, origLight: 0.3, rim: 0.12, rimWidth: 0.35, rimCol: [1, 0.92, 0.78], cshade: 0.3, cshadeCol: [0.45, 0.5, 0.78], gloss: 0.5, glossSize: 0.7, contact: 0.12, sky: 0.6, shape: 0.5, cgrad: 0.5, cgradH: 0.25, cgradChar: 0.5, cgradHChar: 0.25, actorWet: 0, heroSelf: 0.4, gao: 0.5, gaoR: 0.3, objAO: 1, objAOSize: 1, selfAO: 0.7, ssao: 0.8, ssaoR: 1, rockAO: 1, treeAO: 1, topShine: 0.6, topShineChar: 0.6, lmist: 0, lmistH: 0.2, lmistGlow: 0, lmistCol: [0.75, 0.8, 0.85], rainHaze: 0, lampRefl: 0.5, lampChar: 0.5, lampObj: 0.5, lampGround: 0.5, lampSelf: 0.25, lampGloss: 0.5, wetDark: 0.5, wetShine: 0.35, puddles: 0.6, bumps: 0.35, light: [1, 1, 1], shade: [1, 1, 1], zenith: [1, 1, 1], horizon: [1, 1, 1], lamp: [1, 0.74, 0.4] };
const artCfg = JSON.parse(JSON.stringify(ART_DEFAULTS));
// an effect's value as it takes effect: its own, or none while its box is off (colour tints: white; lamps: the default)
const artOn = k => !(artCfg.on && artCfg.on[k] === false);
function art(k) {
  if (k === 'light' || k === 'shade' || k === 'zenith' || k === 'horizon') return artOn('tints') ? artCfg[k] : [1, 1, 1];
  if (k === 'lamp') return artOn('lamp') ? artCfg.lamp : ART_DEFAULTS.lamp;
  if (k === 'puddles') return artOn('puddles') ? artCfg.puddles : -1;   // -1: no puddles at all
  if (k === 'objBright' || k === 'charBright') return artOn(k) ? artCfg[k] : 1;
  if (k === 'wetlineH' || k === 'moonCurve' || k === 'moonMid' || k === 'rimWidth' || k === 'rimCol' || k === 'cshadeCol' || k === 'glossSize' || k === 'cgradH' || k === 'gaoR' || k === 'rockAO' || k === 'treeAO' || k === 'objAOSize' || k === 'ssaoR' || k === 'lmistH' || k === 'lmistGlow' || k === 'lmistCol') return artCfg[k];
  if (k === 'origDark' || k === 'origLight') return artOn('orig') ? artCfg[k] : 0;
  return artOn(k) ? artCfg[k] : 0;
}
try { const a = JSON.parse(localStorage.getItem('lba2.art') || 'null'); if (a && typeof a === 'object') for (const k of Object.keys(ART_DEFAULTS)) if (typeof a[k] === typeof ART_DEFAULTS[k]) artCfg[k] = a[k]; } catch { }
try { const a = JSON.parse(localStorage.getItem('lba2.art') || 'null'); if (a && a.cgradChar === undefined && typeof a.cgrad === 'number') { artCfg.cgradChar = a.cgrad; if (typeof a.cgradH === 'number') artCfg.cgradHChar = a.cgradH; if (a.on && a.on.cgrad === false) { artCfg.on = artCfg.on || {}; artCfg.on.cgradChar = false; } }
  if (a && a.topShineChar === undefined && typeof a.topShine === 'number') { artCfg.topShineChar = a.topShine; if (a.on && a.on.topShine === false) { artCfg.on = artCfg.on || {}; artCfg.on.topShineChar = false; } } } catch { }
// time of day for the islands (the sky block further on fills it in)
const atmo = { preset: 'original', saved: null, dome: null, graded: false, live: null, time: 7, playing: false, speed: 1, last: 0 };
const lampCfg = { on: true, picking: false, pow: 1, reach: 4, main: 1, defs: new Map(Object.entries(DEFAULT_LAMPS)), isle: new Map(), inst: new Map(), free: new Map() };   // inst: per light; free: lights put down
const lampPow = () => lampCfg.on ? lampCfg.pow : 0;   // the Lights switch (World menu)
const lightEdit = { on: false, sel: null, marker: null };   // editing lights one by one (island)
// the lamp table: the defaults, then the changes made to them (a block made a lamp, lit from another brick, or -1: no lamp)
function lampDefsFrom(saved) {
  const m = new Map(Object.entries(DEFAULT_LAMPS));
  if (!saved || typeof saved !== 'object') return m;
  if (saved._v === 2) { for (const [k, v] of Object.entries(saved)) if (k !== '_v' && Number.isInteger(v)) { if (v < 0) m.delete(k); else m.set(k, v); } return m; }
  for (const k of OLD_DEFAULT_LAMPS) if (!(k in saved)) m.delete(k);   // (an older table: the whole set, so an old default missing from it was taken out)
  for (const [k, v] of Object.entries(saved)) if (Number.isInteger(v) && v >= 0) m.set(k, v);
  return m;
}
try { lampCfg.defs = lampDefsFrom(JSON.parse(localStorage.getItem('lba2.lamps') || 'null')); } catch { }
function saveLampDefs() {
  const out = { _v: 2 };
  for (const [k, v] of Object.entries(DEFAULT_LAMPS)) if (!lampCfg.defs.has(k)) out[k] = -1;
  for (const [k, v] of lampCfg.defs) if (DEFAULT_LAMPS[k] !== v) out[k] = v;
  try { localStorage.setItem('lba2.lamps', JSON.stringify(out)); } catch { }
}
const lightCfg = { on: false, shadows: true, sun: 'island', bodySun: 'island', elev: 45, azim: 135, size: quality.shadow, ao: 0.6, shadowReach: 1, shadowFade: 0.35, shadowFadeA: 0.35 };
try { const j = JSON.parse(localStorage.getItem('lba2.shadow') || 'null'); if (j) { if (j.reach > 0) lightCfg.shadowReach = +j.reach; if (j.fade >= 0) lightCfg.shadowFade = +j.fade; lightCfg.shadowFadeA = j.afade >= 0 ? +j.afade : lightCfg.shadowFade; } } catch { }   // bodySun: models lit from the camera ('island') or as set
const shadowPass = { rt: null, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200000),
  // depth packed into the four bytes of a colour (as three.js packs its own shadow maps): reliable everywhere
  mat: new THREE.ShaderMaterial({ uniforms: { uSwayTime: isleObjUniforms.uSwayTime, uSwayAmp: isleObjUniforms.uSwayAmp, uAct: { value: 0 } }, defaultAttributeValues: { ...SWAY_DEFAULTS },
    vertexShader: SWAY_GLSL + 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(swayed((modelMatrix * vec4(position, 1.0)).xyz, position), 1.0); }',
    fragmentShader: `uniform float uAct; void main() {   // depth in three bytes; the fourth: 1 where an actor cast it (their shadows fade on their own)
      vec3 r = fract(vec3(1.0, 255.0, 65025.0) * gl_FragCoord.z);
      gl_FragColor = vec4(r - r.yzz * vec3(1.0 / 255.0, 1.0 / 255.0, 0.0), uAct);
    }`, side: THREE.DoubleSide }) };
shadowPass.cam.layers.set(1);
// SetLightVector(AlphaLight, BetaLight) of an interior scene (without one: scene 0's 414, 136)
function sceneLight(sc) { const M = matStd(sc ? sc.alphaLight : 414, sc ? sc.betaLight : 136, 0); return new THREE.Vector3(M[6], M[7], M[8]).normalize(); }
function sunVector(sc = typeof isoView !== 'undefined' ? isoView.scene : null) {
  // models: from the camera's side, as the game lights its characters (the original shading's light, turned with the view),
  // so the faces you look at stay lit as you turn the model
  if (state.mode === 'body' && lightCfg.bodySun !== 'custom') return uniforms.uLight.value.clone().transformDirection(camera.matrixWorld);
  if (lightCfg.sun === 'island' && state.mode === 'isle' && state.isleShown) { const L = sunOf(state.isleShown.parsed.sections[0]); return new THREE.Vector3(...L).normalize(); }
  // indoors: SetLightVector(AlphaLight, BetaLight) of the scene, as its actors are lit (the iso camera is unturned)
  if (lightCfg.sun === 'island' && state.mode === 'room' && sc) return sceneLight(sc);
  const e = lightCfg.elev * Math.PI / 180, a = lightCfg.azim * Math.PI / 180;
  return new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
}
function renderShadowMap() {
  const casters = state.mode === 'isle' ? [isleLayers.terrain, isleLayers.objects, isleLayers.kits, isleLayers.actors, heroShown()] : state.mode === 'body' ? [layers.mesh] : [];
  enhU.uSunW.value.copy(sunVector());
  if (!lightCfg.shadows || !casters.some(Boolean)) { enhU.uShadowOn.value = 0; return; }
  const S = Math.min(lightCfg.size, renderer.capabilities.maxTextureSize);
  if (!shadowPass.rt || shadowPass.rt.width !== S) {
    if (shadowPass.rt) shadowPass.rt.dispose();
    shadowPass.rt = new THREE.WebGLRenderTarget(S, S, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    enhU.uShadowMap.value = shadowPass.rt.texture;
  }
  for (const g of casters) if (g && g.visible) g.traverse(o => { if (o.isMesh && !o.userData.noShadow) o.layers.enable(1); });
  // a box around what the camera looks at, square to the sun, its centre kept on the texel grid so shadows don't crawl
  const L = enhU.uSunW.value, cam = shadowPass.cam, t = controls.target.clone();
  let half;
  if (state.mode === 'body' && state.body) { const b = state.body.header.bbox; half = Math.max(b[1] - b[0], b[3] - b[2], b[5] - b[4], 200) * 0.9; }
  else half = Math.min(2 ** Math.ceil(Math.log2(Math.max(camera.position.distanceTo(t) * 1.2 * lightCfg.shadowReach, 3000))), 131072);   // in doubling steps: zooming doesn't reshape every shadow
  if (state.mode === 'isle') {   // more of a tilted view lies beyond what it looks at: the box reaches ahead
    const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0;
    if (f.lengthSq() > 1e-6) t.addScaledVector(f.normalize(), half * 0.3);
  }
  enhU.uShadowFade.value = state.mode === 'isle' ? lightCfg.shadowFade : 0; enhU.uShadowFadeA.value = state.mode === 'isle' ? lightCfg.shadowFadeA : 0;
  const up = Math.abs(L.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(up, L).normalize(), upv = new THREE.Vector3().crossVectors(L, right).normalize(), texel = 2 * half / S;
  const sx = t.dot(right), sy = t.dot(upv);
  t.addScaledVector(right, Math.round(sx / texel) * texel - sx).addScaledVector(upv, Math.round(sy / texel) * texel - sy);
  const far = state.mode === 'body' ? half * 4 : 120000;
  cam.position.copy(t).addScaledVector(L, far / 2); cam.up.copy(up); cam.lookAt(t);
  cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.near = 1; cam.far = far; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  // cleared to white (= farthest); the background colour would read as a depth, so it is off for this pass
  const prev = scene.overrideMaterial, bg = scene.background, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  scene.overrideMaterial = shadowPass.mat; scene.background = null; renderer.setClearColor(0xffffff, 1);
  // first everything but the actors, then the actors over it marked as theirs (layer 3: those of theirs that cast)
  const acts = state.mode === 'isle' ? [isleLayers.actors, heroShown()].filter(g => g && g.visible) : [];
  acts.forEach(g => g.visible = false); shadowPass.mat.uniforms.uAct.value = 0;
  renderer.setRenderTarget(shadowPass.rt); renderer.render(scene, cam); acts.forEach(g => g.visible = true);
  if (acts.length) {
    for (const g of acts) g.traverse(o => { if (o.isMesh) { if (o.layers.isEnabled(1)) o.layers.enable(3); else o.layers.disable(3); } });
    const ac = renderer.autoClear; renderer.autoClear = false; shadowPass.mat.uniforms.uAct.value = 1; cam.layers.set(3);
    renderer.render(scene, cam); cam.layers.set(1); renderer.autoClear = ac;
  }
  renderer.setRenderTarget(null);
  scene.overrideMaterial = prev; scene.background = bg; renderer.setClearColor(cc, ca);
  enhU.uShadowMatrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  enhU.uShadowTexel.value = 1 / S; enhU.uShadowNormal.value = 2 * half / S * 1.5; enhU.uShadowBias.value = (state.mode === 'body' ? 6 : 40) / far; enhU.uShadowOn.value = 1;   // the normal offset: a texel and a half, in world units
}
function updateLightPanel() {
  const m = state.mode, place = m === 'isle' || m === 'room', show = lightCfg.on && (place || m === 'body');
  opt('lightPanel').hidden = !(place || m === 'body'); opt('lightPanel').classList.toggle('min', !(typeof worldUi === 'object' && worldUi && worldUi.panel)); opt('lpOffNote').hidden = lightCfg.on; opt('optEnh').checked = lightCfg.on;
  enhU.uEnh.value = show ? 1 : 0;
  const sunSel = m === 'body' ? lightCfg.bodySun : lightCfg.sun;
  opt('lpSun').options[0].textContent = m === 'room' ? "the scene's own" : m === 'body' ? 'from the camera, as the game' : "the island's own";
  opt('lpSunCustom').hidden = sunSel === 'island';
  opt('lpSun').disabled = false; opt('lpSun').value = sunSel;
  opt('lpBakedRow').hidden = !place; opt('lpAORow').hidden = m !== 'room'; if (typeof updateRoomLampUi === 'function') updateRoomLampUi(); opt('lightPanel').classList.toggle('lp-room', m === 'room'); if (opt('lpRoomFxRows')) { opt('lpRoomFxRows').hidden = m !== 'room'; syncRoomFx(); }
  if (opt('lpGroundShade')) opt('lpGroundShade').hidden = opt('lpIsleViewRow').hidden = m !== 'isle';   // the ground, rocks, trees and top sheen are the islands'
  opt('lpAOVal').textContent = Math.round(lightCfg.ao * 100) + '%';
  opt('lpLampRows').hidden = opt('lpLampPick').hidden = !place; opt('lpArt').hidden = false; opt('lpLightEditRow').hidden = true;
  if (typeof updateLightSel === 'function') updateLightSel();
  opt('lpMain').parentElement.hidden = opt('lpMain').parentElement.previousElementSibling.hidden = m !== 'room';
  const sky = atmo.preset !== 'original' && m === 'isle' && lightCfg.on;
  opt('lpSkyRows').hidden = m !== 'isle'; opt('lpMist').parentElement.previousElementSibling.hidden = opt('lpMist').parentElement.hidden = !sky;
  opt('optLights').checked = lampCfg.on;
  if (typeof rainCfg !== 'undefined') { opt('optRain').checked = rainCfg.rain > 0; opt('lpRainVal').textContent = Math.round(rainCfg.rain * 100) + '%'; opt('lpWetVal').textContent = Math.round(rainCfg.wet * 100) + '%'; }
  opt('lpMistVal').textContent = Math.round(enhU.uMist.value * 100) + '%';
  enhU.uAtmo.value = sky ? 1 : 0;
  enhU.uSunScale.value = sky ? (currentPreset().sunPower ?? 1) : 1;
  opt('lpCycleRows').hidden = !(sky && atmo.preset === 'dayCycle');
  opt('lpTimeVal').textContent = `${String(Math.floor(atmo.time)).padStart(2, '0')}:${String(Math.floor(atmo.time % 1 * 60)).padStart(2, '0')}`;
  opt('lpPlay').textContent = atmo.playing ? 'Pause' : 'Play';
  if (atmo.dome) atmo.dome.visible = sky;
  if ((atmo.graded !== sky || atmo.gradedFor !== (state.isleShown && state.isleShown.colours)) && typeof gradeIslePalette === 'function') gradeIslePalette(sky);
  if (isleLayers.sky) isleLayers.sky.visible = opt('optSea').checked && !sky;
  if (!show || !place) lampCfg.picking = false;
  opt('lpPick').classList.toggle('on', lampCfg.picking); opt('lpPick').textContent = lampCfg.picking ? 'Done picking' : 'Pick lamps';
  opt('lpMainVal').textContent = Math.round(lampCfg.main * 100) + '%'; opt('lpLampVal').textContent = Math.round(lampCfg.pow * 100) + '%'; opt('lpReachVal').textContent = lampCfg.reach;
  opt('lpBakedLbl').title = m === 'room' ? "How much of the bricks' drawn light to keep (100% leaves the room as drawn)" : "How much of the ground's baked light (the artists' shading) to keep";
  opt('lpElevVal').textContent = `${lightCfg.elev}°`; opt('lpAzimVal').textContent = `${lightCfg.azim}°`;
  opt('lpShadowRows').hidden = m !== 'isle';
  opt('lpShReach').value = Math.round(lightCfg.shadowReach * 100); opt('lpShReachVal').textContent = Math.round(lightCfg.shadowReach * 100) + '%';
  opt('lpShFade').value = Math.round(lightCfg.shadowFade * 100); opt('lpShFadeVal').textContent = Math.round(lightCfg.shadowFade * 100) + '%';
  opt('lpShFadeA').value = Math.round(lightCfg.shadowFadeA * 100); opt('lpShFadeAVal').textContent = Math.round(lightCfg.shadowFadeA * 100) + '%';
  showLpTab();
  opt('lpAmbVal').textContent = Math.round(enhU.uAmbient.value * 100) + '%'; syncWorldHead(); opt('lpBakedVal').textContent = Math.round(enhU.uBaked.value * 100) + '%';
}
opt('optEnh').addEventListener('change', e => { lightCfg.on = e.target.checked; updateLightPanel(); });
// the lighting panel's tabs (the one you chose is remembered; one that doesn't apply here falls back to Light)
var lpTabWant = 'light';
const lpFind = { q: '' };   // the World look's search (see The shell)
try { lpTabWant = localStorage.getItem('lba2.lpTab') || 'light'; } catch { }
function showLpTab() {
  const m = state.mode, ok = { light: true, art: true, shade: m === 'isle', sky: m === 'isle', lamps: m === 'isle' || m === 'room', sea: m === 'isle', grass: m === 'isle', actors: true };
  const t = ok[lpTabWant] ? lpTabWant : 'light';
  document.querySelectorAll('#lpTabs button').forEach(b => { b.hidden = !ok[b.dataset.tab]; b.classList.toggle('on', b.dataset.tab === t); });
  document.querySelectorAll('#lightPanel .lp-tab').forEach(x => { x.hidden = lpFind.q ? !ok[x.dataset.tab] : x.dataset.tab !== t; });   // (finding a setting: every tab that applies here)
}
document.querySelectorAll('#lpTabs button').forEach(b => b.addEventListener('click', () => {
  lpTabWant = b.dataset.tab; try { localStorage.setItem('lba2.lpTab', lpTabWant); } catch { }
  showLpTab();
}));
// the View menu closes when you click elsewhere
document.addEventListener('pointerdown', e => { const m = opt('viewMenu'); if (m.open && !m.contains(e.target)) m.open = false; });
opt('lpShadows').addEventListener('change', e => { lightCfg.shadows = e.target.checked; });
const saveShadowCfg = () => { try { localStorage.setItem('lba2.shadow', JSON.stringify({ reach: lightCfg.shadowReach, fade: lightCfg.shadowFade, afade: lightCfg.shadowFadeA })); } catch { } };
opt('lpShReach').addEventListener('input', e => { lightCfg.shadowReach = +e.target.value / 100; saveShadowCfg(); updateLightPanel(); });
opt('lpShFade').addEventListener('input', e => { lightCfg.shadowFade = +e.target.value / 100; saveShadowCfg(); updateLightPanel(); });
opt('lpShFadeA').addEventListener('input', e => { lightCfg.shadowFadeA = +e.target.value / 100; saveShadowCfg(); updateLightPanel(); });
opt('lpSun').addEventListener('change', e => { if (state.mode === 'body') lightCfg.bodySun = e.target.value; else lightCfg.sun = e.target.value; updateLightPanel(); });
opt('lpElev').addEventListener('input', e => { lightCfg.elev = +e.target.value; updateLightPanel(); });
opt('lpAzim').addEventListener('input', e => { lightCfg.azim = +e.target.value; updateLightPanel(); });
opt('lpAmb').addEventListener('input', e => { enhU.uAmbient.value = +e.target.value / 100; if (state.mode !== 'room' && typeof ambLock === 'object' && ambLock && ambLock.on) { ambLock.v = enhU.uAmbient.value; saveAmbLock(); } updateLightPanel(); });
opt('lpBaked').addEventListener('input', e => { enhU.uBaked.value = +e.target.value / 100; updateLightPanel(); });
opt('lpDither').addEventListener('change', e => { enhU.uDither.value = e.target.checked ? 1 : 0; if (state.mode !== 'room') try { localStorage.setItem('lba2.dither', e.target.checked ? '1' : '0'); } catch { } });
try { enhU.uDither.value = localStorage.getItem('lba2.dither') === '1' ? 1 : 0; } catch { enhU.uDither.value = 0; }
try { enhU.uLampDither.value = localStorage.getItem('lba2.lampDither') === '1' ? 1 : 0; } catch { }
opt('lpLampDither').checked = enhU.uLampDither.value === 1;
opt('lpLampDither').addEventListener('change', e => { enhU.uLampDither.value = e.target.checked ? 1 : 0; try { localStorage.setItem('lba2.lampDither', e.target.checked ? '1' : '0'); } catch { } });
opt('lpDither').checked = !!enhU.uDither.value;
opt('lpDitherPx').addEventListener('change', e => { enhU.uDitherPx.value = +e.target.value; relightRoomSoon(); });
try { const v = +localStorage.getItem('lba2.ditherPat'); if (v === 1) enhU.uDitherPat.value = 1; } catch { }
opt('lpDitherPat').value = String(enhU.uDitherPat.value);
opt('lpDitherPat').addEventListener('change', e => { enhU.uDitherPat.value = +e.target.value; try { localStorage.setItem('lba2.ditherPat', e.target.value); } catch { } relightRoomSoon(); });

