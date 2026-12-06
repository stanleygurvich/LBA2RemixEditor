/* --- Rain ---
   Streaks of rain around the camera: 8,000 short lines in one draw, each falling from its own point in a box
   that stays put in the world (the box wraps around the camera), slanting with the wind, catching the light of
   lamps they pass. Rain greys the sky, fills in the clouds, thickens the haze and weakens the sun; the ground
   gets wet (see the ground shader). */
const rainCfg = { rain: 0, wet: 0 };
// lightning while it rains: now and then a faint double flicker over the whole picture (the canvas brightened and cooled
// for half a second), as often and as bright as the Lightning slider says
const lightning = { amt: 0.4, next: 0, at: -1, k: 1 };
try { const v = parseFloat(localStorage.getItem('lba2.lightning')); if (isFinite(v)) lightning.amt = Math.max(0, Math.min(1, v)); } catch { }
function lightningFrame(now, on) {
  const cv = renderer.domElement, L = lightning;
  if (!on || L.amt <= 0) { if (cv.style.filter) cv.style.filter = ''; L.at = -1; L.next = 0; return; }
  if (!L.next) L.next = now + (2 + Math.random() * 10) * 1000;
  if (L.at < 0 && now >= L.next) { L.at = now; L.k = 0.6 + Math.random() * 0.4; L.next = now + (-Math.log(1 - Math.random()) * (40 - 32 * L.amt) + 3) * 1000; }   // the next one: random, more often with the slider
  if (L.at < 0) { if (cv.style.filter) cv.style.filter = ''; return; }
  const t = (now - L.at) / 1000; if (t > 0.6) { L.at = -1; cv.style.filter = ''; return; }
  const f = 0.6 * Math.exp(-(((t - 0.04) / 0.035) ** 2)) + Math.exp(-(((t - 0.2) / 0.07) ** 2)), a = f * L.k * (0.12 + 0.28 * L.amt) * Math.min(1, 0.4 + rainCfg.rain);
  cv.style.filter = a > 0.005 ? `brightness(${(1 + a).toFixed(3)}) saturate(${(1 - a * 0.6).toFixed(3)})` : '';
}
const rainMesh = (() => {
  const N = 8000, seed = new Float32Array(N * 2 * 3), tip = new Float32Array(N * 2), pos = new Float32Array(N * 2 * 3);
  for (let i = 0; i < N; i++) {
    const a = Math.random(), b = Math.random(), c = Math.random();
    for (let e = 0; e < 2; e++) { seed.set([a, b, c], (i * 2 + e) * 3); tip[i * 2 + e] = e; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 3)); g.setAttribute('tip', new THREE.BufferAttribute(tip, 1));
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uRainTime: enhU.uRainTime, uRain: enhU.uRain, uLampCol: enhU.uLampCol, uIsleLampCol: enhU.uIsleLampCol, uIsleLampK: enhU.uIsleLampK, uCenter: { value: new THREE.Vector3() }, uHorizon: enhU.uHorizon, uAtmo: enhU.uAtmo,
      uIsleLampN: enhU.uIsleLampN, uIsleLamp: enhU.uIsleLamp, uIsleLampPow: enhU.uIsleLampPow },
    vertexShader: `attribute vec3 seed; attribute float tip;
      uniform float uRainTime, uRain; uniform vec3 uCenter, uHorizon, uLampCol; uniform int uAtmo, uIsleLampN; uniform vec4 uIsleLamp[48]; uniform float uIsleLampPow; uniform vec3 uIsleLampCol[48]; uniform float uIsleLampK[48];
      varying float vA; varying vec3 vC;
      const vec3 BOX = vec3(9000.0, 7000.0, 9000.0), FALL = vec3(900.0, -9000.0, 450.0);
      void main() {
        vec3 w = mod(seed * BOX + FALL * uRainTime * (0.85 + 0.3 * seed.y) - uCenter + BOX * 0.5, BOX) + uCenter - BOX * 0.5;
        w -= normalize(FALL) * tip * 260.0;
        vec3 c = uAtmo == 1 ? uHorizon * 1.25 + 0.12 : vec3(0.7, 0.74, 0.82);
        for (int i = 0; i < 48; i++) { if (i >= uIsleLampN) break; float d = length(uIsleLamp[i].xyz - w); c += uIsleLampCol[i] * uIsleLampK[i] * uIsleLampPow * 1.6 / (1.0 + d * d / 2.5e6); }
        vC = min(c, vec3(1.0));
        float far = length(w - uCenter) / 4500.0;
        vA = (0.42 - 0.3 * tip) * uRain * clamp(1.2 - far, 0.0, 1.0) * step(seed.z, 0.25 + 0.75 * uRain);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying float vA; varying vec3 vC; void main() { if (vA <= 0.002) discard; gl_FragColor = vec4(vC, vA); }`,
  }));
  m.frustumCulled = false; m.visible = false; m.renderOrder = 15; scene.add(m);
  return m;
})();
// how far each spot lies from dry land, in units, every 128 units over the island's sections and one section round them:
// dry is where the ground is drawn and isn't painted as water (the terrain never dips under the sea; water inside the island
// is ground left undrawn, the sea plane showing through, or ground marked water or shallow water), each square's two triangles told apart. A two-pass chamfer (128 straight, 181
// diagonal), less half a step so the coast falls between a dry spot and a wet one.
new THREE.TextureLoader().load('parts/sea-glint.png', tx => { tx.magFilter = tx.minFilter = THREE.NearestFilter; tx.generateMipmaps = false; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; seaU.uGlint.value = tx; });   // the sun's glints on the sea (edit the PNG, or parts/sea_glint.py)
const seaCfg = { refl: 0.3, sun: 0.7, sunStyle: 10, glintSize: 1, sunDither: 0, scale: 1, vary: 1, foamPx: 32, fx: 31, seaCol: [0.2, 0.45, 0.5], seaTint: 0, bright: 1, dither: 1, soft: 0.5, surfDither: true, foamCol: [0.96, 0.94, 0.86], foamTint: 0, surfCol: [0.96, 0.94, 0.86], surfTint: 0, shCol: [0.36, 0.78, 0.74], shTint: 0, shLight: 2.2, shReach: 1900, shSmooth: false }, seaMap = { key: '' };   // fx: 1 moving, 4 shallows, 8 glints, 16 rain rings (2, foam, follows the opacities)
try { const j = JSON.parse(localStorage.getItem('lba2.sea') || 'null'); if (j && Number.isInteger(j.fx)) { seaCfg.fx = j.fx; seaCfg.dither = typeof j.dither === 'number' ? j.dither : j.fx & 2 ? 1 : 0; if (typeof j.soft === 'number') seaCfg.soft = j.soft; seaPut(j); } } catch { }
// the shallows' settings from a stored or saved-look sea, each checked
function seaPut(j) {
  if (Array.isArray(j.shCol) && j.shCol.length === 3 && j.shCol.every(v => typeof v === 'number')) seaCfg.shCol = j.shCol.slice();
  for (const k of ['shTint', 'shLight', 'shReach']) if (typeof j[k] === 'number') seaCfg[k] = j[k];
  if (typeof j.shSmooth === 'boolean') seaCfg.shSmooth = j.shSmooth;
  if (typeof j.surfDither === 'boolean') seaCfg.surfDither = j.surfDither;
  for (const k of ['foamCol', 'surfCol', 'seaCol']) if (Array.isArray(j[k]) && j[k].length === 3 && j[k].every(v => typeof v === 'number')) seaCfg[k] = j[k].slice();
  if (typeof j.surfTint === 'number') seaCfg.surfTint = j.surfTint;
  if (typeof j.foamTint === 'number') seaCfg.foamTint = j.foamTint;
  for (const k of ['seaTint', 'bright', 'refl', 'sun', 'sunStyle', 'scale', 'vary', 'foamPx', 'sunDither', 'glintSize']) if (typeof j[k] === 'number') seaCfg[k] = j[k];
}
const foamPxWord = v => v >= 64 ? (v > 64 ? `×${(v / 64).toFixed(1)}` : '1 px') : `1/${Math.round(64 / v * 10) / 10}`;   // of a sea pixel
function makeKnob(inp) {
  if (inp.__knob) return; const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 30 30'); svg.classList.add('knob');
  svg.innerHTML = '<circle cx="15" cy="15" r="11" fill="var(--panel2)" stroke="var(--line)" stroke-width="1.5"/><path class="kt" fill="none" stroke="#3a3f4a" stroke-width="3" stroke-linecap="round"/><path class="ka" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/><line class="kn" x1="15" y1="15" x2="15" y2="6" stroke="var(--text)" stroke-width="2" stroke-linecap="round"/>';
  inp.after(svg); inp.__knob = svg;
  const lo = +inp.min, hi = +inp.max, step = +inp.step || 1, A0 = -135, A1 = 135;
  const arc = (a0, a1) => { const P = a => [15 + 13 * Math.sin(a * Math.PI / 180), 15 - 13 * Math.cos(a * Math.PI / 180)], [x0, y0] = P(a0), [x1, y1] = P(a1); return `M${x0.toFixed(2)} ${y0.toFixed(2)} A13 13 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
  svg.querySelector('.kt').setAttribute('d', arc(A0, A1));
  let shown = null;
  const draw = () => { const v = +inp.value; if (v === shown) return; shown = v; const f = (v - lo) / (hi - lo || 1), a = A0 + (A1 - A0) * f; svg.querySelector('.ka').setAttribute('d', f > 0.004 ? arc(A0, a) : ''); const r = a * Math.PI / 180; const ln = svg.querySelector('.kn'); ln.setAttribute('x2', (15 + 8 * Math.sin(r)).toFixed(2)); ln.setAttribute('y2', (15 - 8 * Math.cos(r)).toFixed(2)); };
  const set = v => { v = Math.min(hi, Math.max(lo, Math.round((v - lo) / step) * step + lo)); if (+inp.value === v) return; inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); draw(); };
  svg.addEventListener('pointerdown', e => { e.preventDefault(); svg.setPointerCapture(e.pointerId); const y0 = e.clientY, v0 = +inp.value; svg.onpointermove = m => set(v0 + (y0 - m.clientY) * (hi - lo) / 160); svg.onpointerup = () => { svg.onpointermove = null; }; });
  svg.addEventListener('wheel', e => { e.preventDefault(); set(+inp.value + (e.deltaY < 0 ? step : -step) * (e.shiftKey ? 5 : 1)); }, { passive: false });
  svg.addEventListener('dblclick', () => { if (inp.dataset.def !== undefined) set(+inp.dataset.def); });
  inp.addEventListener('input', draw); draw();
  setInterval(draw, 400);   // when the code sets the value (a preset, a look)
}
function saveSea() { try { localStorage.setItem('lba2.sea', JSON.stringify(seaCfg)); } catch { } }
// sea presets: this tab's settings kept under a name (localStorage lba2.seaPresets, and so in the project file)
let seaPresets = {};
try { const j = JSON.parse(localStorage.getItem('lba2.seaPresets') || '{}'); if (j && typeof j === 'object') seaPresets = j; } catch { }
function saveSeaPresets() { try { localStorage.setItem('lba2.seaPresets', JSON.stringify(seaPresets)); } catch { } }
function renderSeaPresets(pick) {
  const s = opt('lpSeaPre'); if (!s) return;
  s.innerHTML = '<option value="">Sea presets…</option>' + Object.keys(seaPresets).sort((a, b) => a.localeCompare(b)).map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  s.value = pick && seaPresets[pick] ? pick : '';
}
function applySeaPreset(name) {
  const P = seaPresets[name]; if (!P) return;
  Object.assign(seaCfg, { fx: Number.isInteger(P.fx) ? P.fx : seaCfg.fx, dither: P.dither ?? seaCfg.dither, soft: P.soft ?? seaCfg.soft }); seaPut(P); saveSea();
  if (typeof syncSeaUi === 'function') syncSeaUi();
  opt('lpSeaPreName').value = name; status(`Sea preset "${name}".`);
}
function buildSeaMap(P) {
  const xs = P.sections.map(q => q.cx), zs = P.sections.map(q => q.cz), sx0 = Math.min(...xs) - 1, sz0 = Math.min(...zs) - 1;
  const C = 256, W = (Math.max(...xs) + 2 - sx0) * C, H = (Math.max(...zs) + 2 - sz0) * C, BIG = 1e9, D = new Float32Array(W * H).fill(BIG);
  for (const sec of P.sections) {
    const gx = (sec.cx - sx0) * C, gz = (sec.cz - sz0) * C;
    for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {
      const w0 = sec.grd[(z * 64 + x) * 2], w1 = sec.grd[(z * 64 + x) * 2 + 1], wet = w => { const g = (w >>> 12) & 15; return g === 1 || g === 12; };
      const drawn = w => (((w >>> 4) & 3) || ((w >>> 6) & 3)) && !wet(w), d0 = drawn(w0), d1 = drawn(w1);   // ground painted as water is wet
      if (!d0 && !d1) continue;
      const sens = (w0 >>> 16) & 1;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const fx = i * 0.25 + 0.125, fz = j * 0.25 + 0.125;
        const first = sens ? fx + fz <= 1 : fz >= fx;   // which half the spot is in: (p3 p0 p1) or (p0 p1 p2)
        if (first ? d0 : d1) D[(gz + z * 4 + j) * W + gx + x * 4 + i] = 0;
      }
    }
  }
  const A = 128, B = 181;
  const Lw = new Float32Array(W * H); for (let i = 0; i < D.length; i++) Lw[i] = D[i] ? 0 : BIG;   // (and on land: how far to the water, for the wet shoreline)
  for (const X of [Lw]) {
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const i = z * W + x; let v = X[i]; if (!v) continue; if (x > 0) v = Math.min(v, X[i - 1] + A); if (z > 0) { v = Math.min(v, X[i - W] + A); if (x > 0) v = Math.min(v, X[i - W - 1] + B); if (x < W - 1) v = Math.min(v, X[i - W + 1] + B); } X[i] = v; }
    for (let z = H - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) { const i = z * W + x; let v = X[i]; if (!v) continue; if (x < W - 1) v = Math.min(v, X[i + 1] + A); if (z < H - 1) { v = Math.min(v, X[i + W] + A); if (x < W - 1) v = Math.min(v, X[i + W + 1] + B); if (x > 0) v = Math.min(v, X[i + W - 1] + B); } X[i] = v; }
    for (let i = 0; i < X.length; i++) X[i] = Math.min(Math.max(X[i] - 64, 0), 8192);
  }
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const i = z * W + x; let v = D[i]; if (!v) continue;
    if (x > 0) v = Math.min(v, D[i - 1] + A);
    if (z > 0) { v = Math.min(v, D[i - W] + A); if (x > 0) v = Math.min(v, D[i - W - 1] + B); if (x < W - 1) v = Math.min(v, D[i - W + 1] + B); }
    D[i] = v;
  }
  for (let z = H - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) {
    const i = z * W + x; let v = D[i]; if (!v) continue;
    if (x < W - 1) v = Math.min(v, D[i + 1] + A);
    if (z < H - 1) { v = Math.min(v, D[i + W] + A); if (x < W - 1) v = Math.min(v, D[i + W + 1] + B); if (x > 0) v = Math.min(v, D[i + W - 1] + B); }
    D[i] = v;
  }
  for (let i = 0; i < D.length; i++) D[i] = Math.min(D[i] ? D[i] - 64 : -64, 8192);
  // the channels: how far from land, how much lagoon is painted there, and (on land) how far to the water
  let LM = typeof lagMaskOf === 'function' && state.isleShown && state.isleShown.parsed === P ? lagMaskOf(state.isleShown) : null; const D2 = new Float32Array(W * H * 4);
  if (LM && (LM.W !== W || LM.H !== H || LM.x0 !== sx0 * SECTION + 64 || LM.z0 !== sz0 * SECTION + 64)) {   // the island reaches further (or less far) than when the lagoon was painted: its paint laid onto this grid, kept
    const nx0 = sx0 * SECTION + 64, nz0 = sz0 * SECTION + 64, grew = nx0 <= LM.x0 && nz0 <= LM.z0 && nx0 + W * LM.st >= LM.x0 + LM.W * LM.st && nz0 + H * LM.st >= LM.z0 + LM.H * LM.st;
    LM = lagoon.mask = lagRegrid(LM, W, H, nx0, nz0); if (grew) lagMaskSave(LM); lagoon.ver++;
  }
  for (let i = 0; i < D.length; i++) { D2[i * 4] = D[i]; D2[i * 4 + 1] = LM && LM.W === W && LM.H === H ? LM.m[i] : 0; D2[i * 4 + 2] = Lw[i]; }
  let t = seaU.uSeaMap.value;
  if (t.image.width !== W || t.image.height !== H || t.format !== THREE.RGBAFormat) { t.dispose(); t = seaU.uSeaMap.value = new THREE.DataTexture(D2, W, H, THREE.RGBAFormat, THREE.FloatType); }
  else t.image.data.set(D2);
  t.needsUpdate = true; seaU.uSeaGrid.value.set(sx0 * SECTION + 64, sz0 * SECTION + 64, 128);   // each spot sits in the middle of its 128
}
function seaFrame() {
  const isle = state.isleShown, on = state.mode === 'isle' && !!isle && !!isle.parsed && lightCfg.on;
  if (on || (state.mode === 'isle' && isle && isle.parsed && typeof lagoonCfg === 'object' && lagoonCfg[isle.name] && lagoonCfg[isle.name].on)) { const k = `${isle.name}:${isle.parsed.__sk || (isle.parsed.__sk = Math.random())}:${isleShade.terrainVer || 0}`; if (k !== seaMap.key) { seaMap.key = k; buildSeaMap(isle.parsed); } }   // (a lagoon needs it in the game's look too)
  seaU.uSeaFx.value = on ? (seaCfg.fx & ~2) | (seaCfg.dither > 0 || seaCfg.soft > 0 ? 2 : 0) : 0; seaU.uFoamDither.value = seaCfg.dither; seaU.uFoamSoft.value = seaCfg.soft;
  seaU.uShallowSmooth.value = seaCfg.shSmooth ? 1 : 0; seaU.uSurfDither.value = seaCfg.surfDither ? 1 : 0; seaU.uFoamCol.value.set(...seaCfg.foamCol); seaU.uFoamTint.value = seaCfg.foamTint; seaU.uSurfCol.value.set(...seaCfg.surfCol); seaU.uSurfTint.value = seaCfg.surfTint; seaU.uSeaCol.value.set(...seaCfg.seaCol); seaU.uSeaTint.value = seaCfg.seaTint; seaU.uSeaBright.value = seaCfg.bright; seaU.uSeaRefl.value = seaCfg.refl; seaU.uSeaSun.value = seaCfg.sun; seaU.uSeaSunMode.value = seaCfg.sunStyle ?? 10; seaU.uSeaScale.value = seaCfg.scale ?? 1; seaU.uSeaVary.value = seaCfg.vary ?? 1; seaU.uFoamPx.value = seaCfg.foamPx ?? 32; seaU.uGlintSize.value = seaCfg.glintSize ?? 1; seaU.uSunDither.value = seaCfg.sunDither ?? 0; seaU.uShallowTint.value = seaCfg.shTint; seaU.uShallowLight.value = seaCfg.shLight; seaU.uShallowReach.value = seaCfg.shReach; seaU.uShallowCol.value.set(...seaCfg.shCol);
}
function rainFrame() {
  seaFrame();
  const on = state.mode === 'isle' && lightCfg.on && rainCfg.rain > 0;
  rainMesh.visible = on; enhU.uRain.value = on ? rainCfg.rain : 0; enhU.uRainFx.value = 0;   // no rain haze: rain leaves the sky and the fog as they are
  enhU.uWet.value = state.mode === 'isle' && lightCfg.on ? rainCfg.wet : 0;
  enhU.uRainTime.value = performance.now() / 1000;
  if (on) rainMesh.material.uniforms.uCenter.value.copy(camera.position);
  lightningFrame(performance.now(), on && !!enhU.uEnh.value);
}
opt('lpRain').addEventListener('input', e => {
  const v = +e.target.value / 100;
  if (rainCfg.wet < v) { rainCfg.wet = v; opt('lpWet').value = Math.round(v * 100); }   // rain wets the ground
  rainCfg.rain = v; updateLightPanel();
});
opt('lpWet').addEventListener('input', e => { rainCfg.wet = +e.target.value / 100; updateLightPanel(); });
opt('lpLightning').value = Math.round(lightning.amt * 100); opt('lpLightningVal').textContent = Math.round(lightning.amt * 100) + '%';
opt('lpLightning').addEventListener('input', e => { lightning.amt = +e.target.value / 100; opt('lpLightningVal').textContent = e.target.value + '%'; lightning.next = 0; try { localStorage.setItem('lba2.lightning', String(lightning.amt)); } catch { } });
function syncSeaUi() {
  for (const b of opt('lpSeaFx').querySelectorAll('input[data-sea]')) b.checked = !!(seaCfg.fx & +b.dataset.sea);
  for (const [id, k] of [['lpFoamDither', 'dither'], ['lpFoamSoft', 'soft']]) { opt(id).value = Math.round(seaCfg[k] * 100); opt(id + 'Val').textContent = Math.round(seaCfg[k] * 100) + '%'; }
  opt('lpSurfStyle').value = seaCfg.surfDither ? '1' : '0';
  opt('lpSeaBright').value = Math.round(seaCfg.bright * 100); opt('lpSeaBrightVal').textContent = Math.round(seaCfg.bright * 100) + '%';
  opt('lpSeaRefl').value = Math.round(seaCfg.refl * 100); opt('lpSeaReflVal').textContent = Math.round(seaCfg.refl * 100) + '%';
  opt('lpSeaSun').value = Math.round(seaCfg.sun * 100); opt('lpSeaSunVal').textContent = Math.round(seaCfg.sun * 100) + '%'; opt('lpSeaSunStyle').value = String(seaCfg.sunStyle ?? 10); opt('lpSunDither').checked = (seaCfg.sunDither ?? 0) === 1; opt('lpSeaScale').value = Math.round((seaCfg.scale ?? 1) * 100); opt('lpSeaScaleVal').textContent = Math.round((seaCfg.scale ?? 1) * 100) + '%'; opt('lpGlintSize').value = Math.round((seaCfg.glintSize ?? 1) * 100); opt('lpGlintSizeVal').textContent = Math.round((seaCfg.glintSize ?? 1) * 100) + '%'; opt('lpFoamPx').value = seaCfg.foamPx ?? 32; opt('lpFoamPxVal').textContent = foamPxWord(seaCfg.foamPx ?? 32); opt('lpSeaVary').value = Math.round((seaCfg.vary ?? 1) * 100); opt('lpSeaVaryVal').textContent = Math.round((seaCfg.vary ?? 1) * 100) + '%';
  for (const [w, k, t] of [['Foam', 'foamCol', 'foamTint'], ['Surf', 'surfCol', 'surfTint'], ['SeaW', 'seaCol', 'seaTint']]) {
    opt('lp' + w + 'Col').value = '#' + seaCfg[k].map(v => Math.round(Math.min(Math.max(v, 0), 1) * 255).toString(16).padStart(2, '0')).join('');
    opt('lp' + w + 'Tint').value = Math.round(seaCfg[t] * 100); opt('lp' + w + 'TintVal').textContent = Math.round(seaCfg[t] * 100) + '%';
  }
  opt('lpSeaShCol').value = '#' + seaCfg.shCol.map(v => Math.round(Math.min(Math.max(v, 0), 1) * 255).toString(16).padStart(2, '0')).join('');   // (toHex is defined further on)
  opt('lpSeaShStyle').value = seaCfg.shSmooth ? '1' : '0';
  opt('lpSeaShTint').value = Math.round(seaCfg.shTint * 100); opt('lpSeaShTintVal').textContent = Math.round(seaCfg.shTint * 100) + '%';
  opt('lpSeaShLight').value = seaCfg.shLight; opt('lpSeaShLightVal').textContent = '+' + seaCfg.shLight.toFixed(1);
  opt('lpSeaShReach').value = seaCfg.shReach; opt('lpSeaShReachVal').textContent = seaCfg.shReach;
}
opt('lpSeaShCol').addEventListener('input', e => { seaCfg.shCol = fromHex(e.target.value); if (!seaCfg.shTint) { seaCfg.shTint = 0.5; } syncSeaUi(); saveSea(); });
for (const [w, k, t] of [['Foam', 'foamCol', 'foamTint'], ['Surf', 'surfCol', 'surfTint'], ['SeaW', 'seaCol', 'seaTint']]) {
  opt('lp' + w + 'Col').addEventListener('input', e => { seaCfg[k] = fromHex(e.target.value); if (!seaCfg[t]) seaCfg[t] = 1; syncSeaUi(); saveSea(); });
  opt('lp' + w + 'Tint').addEventListener('input', e => { seaCfg[t] = +e.target.value / 100; opt('lp' + w + 'TintVal').textContent = e.target.value + '%'; saveSea(); });
}
opt('lpSeaBright').addEventListener('input', e => { seaCfg.bright = +e.target.value / 100; syncSeaUi(); saveSea(); });
opt('lpSeaRefl').addEventListener('input', e => { seaCfg.refl = +e.target.value / 100; opt('lpSeaReflVal').textContent = e.target.value + '%'; saveSea(); });
opt('lpGlintSize').addEventListener('input', e => { seaCfg.glintSize = +e.target.value / 100; seaU.uGlintSize.value = seaCfg.glintSize; opt('lpGlintSizeVal').textContent = e.target.value + '%'; saveSea(); });
opt('lpFoamPx').addEventListener('input', e => { seaCfg.foamPx = +e.target.value; seaU.uFoamPx.value = seaCfg.foamPx; opt('lpFoamPxVal').textContent = foamPxWord(seaCfg.foamPx); saveSea(); });
opt('lpSeaVary').addEventListener('input', e => { seaCfg.vary = +e.target.value / 100; seaU.uSeaVary.value = seaCfg.vary; opt('lpSeaVaryVal').textContent = e.target.value + '%'; saveSea(); });
opt('lpSeaPre').addEventListener('change', e => { if (e.target.value) applySeaPreset(e.target.value); });
opt('lpSeaPreSave').addEventListener('click', () => {
  const n = (opt('lpSeaPreName').value || '').trim() || opt('lpSeaPre').value; if (!n) { status('Give the sea a name first.', true); return; }
  seaPresets[n] = JSON.parse(JSON.stringify(seaCfg)); saveSeaPresets(); renderSeaPresets(n); opt('lpSeaPreName').value = n; status(`Sea preset "${n}" saved.`);
});
opt('lpSeaPreDel').addEventListener('click', () => { const n = opt('lpSeaPre').value; if (!n) return; delete seaPresets[n]; saveSeaPresets(); renderSeaPresets(); status(`Sea preset "${n}" forgotten.`); });
renderSeaPresets();
document.querySelectorAll('.knob-g input[type=range]').forEach(makeKnob);
opt('lpSeaScale').addEventListener('input', e => { seaCfg.scale = +e.target.value / 100; seaU.uSeaScale.value = seaCfg.scale; opt('lpSeaScaleVal').textContent = e.target.value + '%'; saveSea(); });
opt('lpSunDither').addEventListener('change', e => { seaCfg.sunDither = e.target.checked ? 1 : 0; seaU.uSunDither.value = seaCfg.sunDither; saveSea(); });
opt('lpSeaSunStyle').addEventListener('change', e => { seaCfg.sunStyle = +e.target.value; seaU.uSeaSunMode.value = seaCfg.sunStyle; saveSea(); });
opt('lpSeaSun').addEventListener('input', e => { seaCfg.sun = +e.target.value / 100; opt('lpSeaSunVal').textContent = e.target.value + '%'; seaU.uSeaSun.value = seaCfg.sun; saveSea(); });
opt('lpSurfStyle').addEventListener('change', e => { seaCfg.surfDither = e.target.value === '1'; saveSea(); });
opt('lpSeaShStyle').addEventListener('change', e => { seaCfg.shSmooth = e.target.value === '1'; saveSea(); });
opt('lpSeaShTint').addEventListener('input', e => { seaCfg.shTint = +e.target.value / 100; opt('lpSeaShTintVal').textContent = e.target.value + '%'; saveSea(); });
opt('lpSeaShLight').addEventListener('input', e => { seaCfg.shLight = +e.target.value; opt('lpSeaShLightVal').textContent = '+' + seaCfg.shLight.toFixed(1); saveSea(); });
opt('lpSeaShReach').addEventListener('input', e => { seaCfg.shReach = +e.target.value; opt('lpSeaShReachVal').textContent = e.target.value; saveSea(); });
for (const [id, k] of [['lpFoamDither', 'dither'], ['lpFoamSoft', 'soft']]) opt(id).addEventListener('input', e => { seaCfg[k] = +e.target.value / 100; opt(id + 'Val').textContent = e.target.value + '%'; saveSea(); });
opt('lpSeaFx').addEventListener('change', e => {
  const b = e.target.closest('input[data-sea]'); if (!b) return;
  seaCfg.fx = b.checked ? seaCfg.fx | +b.dataset.sea : seaCfg.fx & ~+b.dataset.sea; saveSea();
  if (b.checked && !lightCfg.on) status('The sea\'s effects show with Enhanced lighting on.');
});
syncSeaUi();
// the toolbar's Rain toggle: on at the last amount (or a good shower), with the ground wet; off dries everything
opt('optRain').addEventListener('change', e => {
  if (e.target.checked) {
    if (!lightCfg.on) { opt('optEnh').checked = true; opt('optEnh').dispatchEvent(new Event('change')); }
    rainCfg.rain = rainCfg.lastRain || 0.65; rainCfg.wet = Math.max(rainCfg.wet, 0.85);
  } else { if (rainCfg.rain > 0) rainCfg.lastRain = rainCfg.rain; rainCfg.rain = 0; rainCfg.wet = 0; }
  opt('lpRain').value = Math.round(rainCfg.rain * 100); opt('lpWet').value = Math.round(rainCfg.wet * 100);
  updateLightPanel();
});

