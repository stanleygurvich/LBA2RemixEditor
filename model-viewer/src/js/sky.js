/* --- Sky & time of day ---
   Time of day by palette swap, as the games of the time did it: each of the island's 256 colours is graded
   (greens turned toward autumn gold, the light warmed, the shade cooled) and the shading tables go on picking
   from that graded palette exactly as before, so the banding is still the game's. The flat sky becomes a dome
   (a dawn gradient, the sun and its glow, the island's own clouds overhead) and far things fade into it, with
   a mist lying low over the sea. Sky and mist are dithered back to the nearest palette colours (a 32³ table),
   so every pixel is still one of the 256. */
// times of day. sun: height and direction (degrees); sunPower: how strong the direct light is (the rest is ambient);
// disc: the sun's (or moon's) disc and glow in the sky; stars; clouds: how much of the island's cloud picture shows,
// fill: an even cloud cover on top; grade: foliage (toward hue), sat, warm light / cool shade tints, exposure; glow
// keeps the brightest warm colours (lamps, lit windows) as they are, so they shine at night
const LAMPLIGHT = { warm: [1.1, 1.05, 1.0], cool: [1.04, 0.99, 0.94], exposure: 1.04 };   // lit by a lamp: the island's own colours, brighter (each light tints them its colour)
const SKY_PRESETS = {
  autumnDawn: { label: 'autumn dawn', elev: 8, azim: 70, ambient: 0.36, baked: 0.2, mist: 0.5, fog: [7000, 80000],
    zenith: [0.2, 0.25, 0.47], horizon: [0.9, 0.64, 0.5], sun: [1.0, 0.8, 0.55], cloudCol: [0.95, 0.82, 0.74],
    foliage: 0.7, hue: 38, warm: [1.1, 0.93, 0.76], cool: [0.78, 0.83, 1.04], exposure: 0.97 },
  springMorning: { label: 'spring morning', elev: 24, azim: 95, ambient: 0.4, baked: 0.3, mist: 0.22, fog: [14000, 120000],
    zenith: 'island', horizon: [0.84, 0.87, 0.9], sun: [1.0, 0.95, 0.82], cloudCol: [1.0, 0.98, 0.95],
    foliage: 0.25, hue: 100, sat: 1.12, warm: [1.04, 1.01, 0.93], cool: [0.9, 0.95, 1.05], exposure: 1.03 },
  midday: { label: 'summer noon', elev: 68, azim: 160, ambient: 0.42, baked: 0.35, mist: 0.04, fog: [30000, 170000],
    zenith: 'island', horizon: [0.74, 0.84, 0.94], sun: [1.0, 1.0, 0.94], cloudCol: [1.0, 1.0, 1.0],
    sat: 1.1, warm: [1.04, 1.02, 0.96], cool: [0.93, 0.97, 1.04], exposure: 1.05 },
  goldenHour: { label: 'golden hour', elev: 13, azim: 250, ambient: 0.34, baked: 0.2, mist: 0.18, fog: [10000, 100000],
    zenith: [0.28, 0.38, 0.7], horizon: [1.0, 0.74, 0.45], sun: [1.0, 0.8, 0.45], cloudCol: [1.0, 0.85, 0.62],
    foliage: 0.18, hue: 50, sat: 1.14, warm: [1.16, 0.98, 0.74], cool: [0.84, 0.85, 1.0], exposure: 1.0 },
  sunset: { label: 'sunset', elev: 3, azim: 265, ambient: 0.3, baked: 0.15, mist: 0.3, fog: [8000, 80000], sunPower: 0.85,
    zenith: [0.24, 0.2, 0.44], horizon: [1.0, 0.46, 0.3], sun: [1.0, 0.55, 0.3], cloudCol: [1.0, 0.55, 0.45],
    foliage: 0.2, hue: 40, sat: 1.12, warm: [1.22, 0.86, 0.66], cool: [0.74, 0.7, 0.95], exposure: 0.9, lamps: 0.35 },
  blueHour: { label: 'dusk', elev: 4, azim: 275, ambient: 0.5, baked: 0.2, mist: 0.35, fog: [8000, 80000], sunPower: 0.22, disc: 0.35, stars: 0.35,
    zenith: [0.1, 0.13, 0.32], horizon: [0.48, 0.4, 0.58], sun: [0.95, 0.5, 0.42], cloudCol: [0.45, 0.38, 0.55],
    sat: 0.8, warm: [0.86, 0.84, 1.0], cool: [0.58, 0.66, 0.95], exposure: 0.74, glow: true, lamps: 0.8 },
  moonlitNight: { label: 'moonlit night', elev: 38, azim: 205, ambient: 0.36, baked: 0.1, mist: 0.3, fog: [6000, 60000], sunPower: 0.5, disc: 0.5, stars: 1, clouds: 0.3,
    zenith: [0.02, 0.04, 0.11], horizon: [0.09, 0.12, 0.22], sun: [0.75, 0.82, 1.0], cloudCol: [0.2, 0.22, 0.32],
    sat: 0.55, warm: [0.7, 0.78, 1.0], cool: [0.38, 0.46, 0.76], exposure: 0.74, glow: true, lamps: 1 },
  overcast: { label: 'overcast', elev: 50, azim: 150, ambient: 0.62, baked: 0.45, mist: 0.3, fog: [8000, 70000], sunPower: 0.15, disc: 0, clouds: 0.9, fill: 0.7,
    zenith: [0.55, 0.58, 0.63], horizon: [0.7, 0.72, 0.74], sun: [0.4, 0.4, 0.4], cloudCol: [0.62, 0.64, 0.67],
    sat: 0.7, warm: [0.98, 0.99, 1.0], cool: [0.86, 0.9, 0.98], exposure: 0.92 },
};
const smooth01 = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
function rgbToHsl(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function hslToRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h * 6) % 2 - 1)), m = l - c / 2, k = Math.floor(h * 6) % 6;
  const [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][k];
  return [r + m, g + m, b + m];
}
function gradeColour(r, g, b, P) {
  let [h, s, l] = rgbToHsl(r / 255, g / 255, b / 255);
  const deg = h * 360;
  if (P.glow && l > 0.62 && s > 0.35 && deg > 25 && deg < 70) return [r, g, b];   // lamps and lit windows keep shining
  if (P.foliage && s > 0.08 && deg > 60 && deg < 175) { const w = Math.sin(Math.PI * (deg - 60) / 115); h += ((P.hue ?? 38) / 360 - h) * P.foliage * w; s = Math.min(1, s * 1.12); }   // leaves and grass
  s = Math.min(1, s * (P.sat ?? 1));
  let [R, G, B] = hslToRgb(h, s, l);
  const t = smooth01(0.12, 0.65, 0.299 * R + 0.587 * G + 0.114 * B);   // warm light, cool shade
  const k = [0, 1, 2].map(i => (P.cool[i] + (P.warm[i] - P.cool[i]) * t) * P.exposure);
  return [R * k[0], G * k[1], B * k[2]].map(v => Math.round(Math.min(Math.max(v, 0), 1) * 255));
}
// the nearest palette colour for every point of a 32³ grid of colours, worked out on the GPU (fast enough to redo
// every frame while the day cycle plays): x = r + 32 b, y = g
const quantPass = (() => {
  const rt = new THREE.WebGLRenderTarget(1024, 32, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: { uPal: { value: isleTex.pal } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `precision highp float; uniform sampler2D uPal; out vec4 o;
      void main() {
        ivec2 q = ivec2(gl_FragCoord.xy); vec3 c = vec3(float(q.x & 31), float(q.y), float(q.x >> 5)) * (255.0 / 31.0);
        int best = 0; float bd = 1e20;
        for (int i = 0; i < 256; i++) {
          vec3 d = texelFetch(uPal, ivec2(i, 0), 0).rgb * 255.0 - c; float e = 2.0 * d.r * d.r + 4.0 * d.g * d.g + 3.0 * d.b * d.b;
          if (e < bd) { bd = e; best = i; }
        }
        o = vec4(float(best) / 255.0, 0.0, 0.0, 1.0);
      }` }));
  mesh.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(mesh);
  enhU.uQuant.value = rt.texture;
  return { rt, sc, cam: new THREE.Camera() };
})();
function buildQuant() {
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(quantPass.rt); renderer.render(quantPass.sc, quantPass.cam); renderer.setRenderTarget(prev);
}
// --- the day cycle: the clock moves the sun (and the moon by night); the look blends between times of day ---
// keyframes (hour, preset), seasons left out: the foliage stays as it is through the day
const DAY_KEYS = [[0, 'moonlitNight'], [4.6, 'moonlitNight'], [5.5, 'blueHour'], [6.6, 'autumnDawn'], [9, 'springMorning'],
  [12.5, 'midday'], [16.6, 'goldenHour'], [18.3, 'sunset'], [19.3, 'blueHour'], [20.6, 'moonlitNight'], [24, 'moonlitNight']];
// the sun rises in the east (direction 70°) at 6, is highest (62°) at noon and sets at 18; the moon keeps the night
// sky from 19 to 5:30. Around the hand-over the light fades out, so the change of direction doesn't show.
const SUN_UP = 5.5, SUN_DOWN = 19;
function clockLight(t) {
  const day = t >= SUN_UP && t <= SUN_DOWN, f = day ? (t - 6) / 12 : ((t - 18 + 24) % 24) / 12;
  const elev = Math.max(2, (day ? 62 : 42) * Math.sin(Math.PI * f)), azim = ((70 + 220 * f) % 360 + 360) % 360;
  const gap = Math.min(Math.abs(t - SUN_UP), Math.abs(t - SUN_DOWN));
  return { elev, azim, fade: smooth01(0, 0.45, gap) };
}
// the island's own sky colour, from its sky picture in its own palette (for keyframes whose zenith is 'island')
function islandSkyColour() {
  const isle = state.isleShown; if (!isle || !isle.colours) return [0.4, 0.5, 0.7];
  if (isle.skyAvg) return isle.skyAvg;
  const t = isleTex.skysea.image.data, pal = isle.colours.pal, sum = [0, 0, 0]; let n = 0;
  for (let y = 0; y < 128; y += 2) for (let x = 128; x < 256; x += 2) { const i = t[y * 256 + x]; for (let k = 0; k < 3; k++) sum[k] += pal[i * 3 + k]; n++; }
  return (isle.skyAvg = sum.map(v => Math.min(1, v / n / 255 * 1.05)));
}
function cyclePreset(t) {
  t = ((t % 24) + 24) % 24;
  let k = 0; while (k < DAY_KEYS.length - 2 && DAY_KEYS[k + 1][0] <= t) k++;
  const [t0, a] = DAY_KEYS[k], [t1, b] = DAY_KEYS[k + 1], f = smooth01(0, 1, (t - t0) / (t1 - t0));
  const A = { ...SKY_PRESETS[a], foliage: 0 }, B = { ...SKY_PRESETS[b], foliage: 0 }, P = {};
  const val = (X, key) => X[key] === 'island' ? islandSkyColour() : X[key];
  const dflt = { sunPower: 1, disc: 1, stars: 0, clouds: 0.55, fill: 0, sat: 1, hue: 38 };
  for (const key of new Set([...Object.keys(A), ...Object.keys(B), ...Object.keys(dflt)])) {
    const x = val(A, key) ?? dflt[key], y = val(B, key) ?? dflt[key];
    P[key] = typeof x === 'number' && typeof y === 'number' ? x + (y - x) * f
      : Array.isArray(x) && Array.isArray(y) ? x.map((v, i) => v + (y[i] - v) * f) : f < 0.5 ? x : y;
  }
  const L = clockLight(t);
  P.elev = L.elev; P.azim = L.azim; P.sunPower *= L.fade;
  return P;
}
const currentPreset = () => atmo.preset === 'dayCycle' ? atmo.live : SKY_PRESETS[atmo.preset];
// the day cycle's time moved: everything follows (the palette graded again, its lookup rebuilt on the GPU)
function applyCycle() {
  const P = atmo.live = cyclePreset(atmo.time);
  lightCfg.sun = 'custom'; lightCfg.elev = Math.round(P.elev * 10) / 10; lightCfg.azim = Math.round(P.azim);
  enhU.uAmbient.value = ambLocked(P.ambient); enhU.uBaked.value = P.baked; enhU.uMist.value = P.mist;
  opt('lpSun').value = 'custom'; opt('lpElev').value = lightCfg.elev; opt('lpAzim').value = lightCfg.azim;
  opt('lpAmb').value = Math.round(enhU.uAmbient.value * 100); opt('lpBaked').value = Math.round(P.baked * 100); opt('lpMist').value = Math.round(P.mist * 100);
  opt('lpTime').value = atmo.time;
  if (typeof hhmm === 'function') { opt('lpTimeMini').value = atmo.time; opt('lpTimeMiniVal').textContent = hhmm(atmo.time); }
  applyAtmo();
}
// the island's palette as it is, or graded for the time of day (only while the sky is showing)
function gradeIslePalette(on) {
  atmo.graded = on;
  const isle = state.isleShown, P = on && currentPreset(), d = isleTex.pal.image.data;
  if (!isle || !isle.colours) return;
  const pal = isle.colours.pal, PT = P && tintPreset(P); atmo.gradedFor = isle.colours;
  for (let i = 0; i < 256; i++) {
    const c = P ? gradeColour(pal[i * 3], pal[i * 3 + 1], pal[i * 3 + 2], PT) : [pal[i * 3], pal[i * 3 + 1], pal[i * 3 + 2]];
    d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
  }
  isleTex.pal.needsUpdate = true;
  { const q = enhU.uPalOrig.value.image.data;   // the light view's grade: greys through the same curve (row 1 of uPalOrig)
    for (let v = 0; v < 256; v++) { const c = P ? gradeColour(v, v, v, PT) : [v, v, v], o = 1024 + v * 4; q[o] = c[0]; q[o + 1] = c[1]; q[o + 2] = c[2]; q[o + 3] = 255; }
    enhU.uPalOrig.value.needsUpdate = true; }
  if (P) buildQuant();
  { const q = enhU.uPalLamp.value.image.data;   // the lamp-lit palette, for the pixels in a lamp's light
    if (P && P.lamps) { const LG = lampGrade();   // at dusk and night: the island's own colours, warmed
      for (let i = 0; i < 256; i++) { const c = gradeColour(pal[i * 3], pal[i * 3 + 1], pal[i * 3 + 2], LG); q[i * 4] = c[0]; q[i * 4 + 1] = c[1]; q[i * 4 + 2] = c[2]; q[i * 4 + 3] = 255; }
    } else {   // by day (lights that shine at any hour, his ball): the day's own colours, a little brighter and warmer. It
      // used to be built only by the night looks, so a session begun by day left it black: a dark dithered pool round each light
      const W = LAMPLIGHT.warm;
      for (let i = 0; i < 256; i++) { for (let k = 0; k < 3; k++) q[i * 4 + k] = Math.min(255, Math.round(d[i * 4 + k] * W[k] * 1.08 + 4)); q[i * 4 + 3] = 255; }
    }
    enhU.uPalLamp.value.needsUpdate = true;
  }
  if (P && P.zenith === 'island') {   // the island's own sky blue: the average of its sky picture, in the graded colours
    const t = isleTex.skysea.image.data, sum = [0, 0, 0]; let n = 0;
    for (let y = 0; y < 128; y += 2) for (let x = 128; x < 256; x += 2) { const i = t[y * 256 + x]; for (let k = 0; k < 3; k++) sum[k] += d[i * 4 + k]; n++; }
    enhU.uZenith.value.set(...sum.map((v, k) => Math.min(1, v / n / 255 * 1.05) * art('zenith')[k]));
  }
}
function applyAtmo() {
  const P = currentPreset();
  if (P) {
    if (P.zenith !== 'island') enhU.uZenith.value.set(...P.zenith.map((v, i) => v * art('zenith')[i])); enhU.uHorizon.value.set(...P.horizon.map((v, i) => v * art('horizon')[i])); enhU.uSunCol.value.set(...P.sun);
    enhU.uFogRange.value.set(...P.fog);
    enhU.uSunDisc.value = P.disc ?? 1; enhU.uStars.value = P.stars ?? 0; enhU.uCloudCover.value = P.clouds ?? 0.55; enhU.uCloudFill.value = P.fill ?? 0;
    enhU.uCloudCol.value.set(...(P.cloudCol || [1, 0.9, 0.82]));
  }
  atmo.graded = null;   // the panel update below grades (or restores) the palette
  updateLightPanel();
}
// every frame: the dome on the camera, and the fog starting around what the camera looks at, so the place
// being worked on stays clear and only what lies beyond it fades
function atmoFrame() {
  if (atmo.playing && atmo.preset === 'dayCycle' && enhU.uAtmo.value) {   // the day cycle playing: hours per second
    const now = performance.now(), dt = atmo.last ? Math.min((now - atmo.last) / 1000, 0.1) : 0;
    atmo.last = now; atmo.time = (atmo.time + dt * atmo.speed) % 24;
    if (now - (atmo.cycleAt || 0) > 80) { atmo.cycleAt = now; applyCycle(); }   // (the sun, sky and panel a dozen times a second: each pass regrades the palette and redraws the panel)
  } else atmo.last = 0;
  const P = currentPreset(); if (!P || !enhU.uAtmo.value || !atmo.dome) return;
  atmo.dome.position.copy(camera.position);
  enhU.uSunScale.value = P.sunPower ?? 1;   // (rain no longer dims the sun: no rain haze)
  const d = camera.position.distanceTo(controls.target) * 0.85;
  enhU.uFogRange.value.set(Math.max(P.fog[0], d), Math.max(P.fog[1], d + P.fog[1] - P.fog[0]));
}
function setSkyPreset(name) {
  const P = name === 'dayCycle' ? cyclePreset(atmo.time) : SKY_PRESETS[name];
  atmo.live = name === 'dayCycle' ? P : null; if (!P) atmo.playing = false;
  if (P && !atmo.saved) atmo.saved = { sun: lightCfg.sun, elev: lightCfg.elev, azim: lightCfg.azim, ambient: enhU.uAmbient.value, baked: enhU.uBaked.value };
  atmo.preset = P ? name : 'original';
  const v = P ? { sun: 'custom', elev: P.elev, azim: P.azim, ambient: P.ambient, baked: P.baked } : atmo.saved;
  if (v) {
    lightCfg.sun = v.sun; lightCfg.elev = v.elev; lightCfg.azim = v.azim; enhU.uAmbient.value = ambLocked(v.ambient); enhU.uBaked.value = v.baked;
    opt('lpSun').value = v.sun; opt('lpElev').value = v.elev; opt('lpAzim').value = v.azim; opt('lpAmb').value = Math.round(enhU.uAmbient.value * 100); opt('lpBaked').value = Math.round(v.baked * 100);
  }
  if (P) { enhU.uMist.value = P.mist; opt('lpMist').value = Math.round(P.mist * 100); }
  if (!P) atmo.saved = null;
  applyAtmo();
}
// the dome: drawn first, behind everything, centred on the camera
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, side: THREE.BackSide, depthTest: false, depthWrite: false,
  uniforms: { ...enhU, uPal: { value: isleTex.pal }, uClouds: { value: isleTex.skysea }, uHasSky: groundUniforms.uHasSky },
  vertexShader: 'out vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    precision highp float; precision highp int;
    uniform sampler2D uPal, uClouds; uniform int uHasSky, uDither; uniform float uDitherPx, uStars, uCloudCover, uCloudFill; uniform vec3 uSunW, uCloudCol;
    in vec3 vDir; out vec4 fragColor;
    float bayer4() {
      ivec2 q = ivec2(mod(floor(gl_FragCoord.xy / uDitherPx), 4.0));
      float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
      return (m[q.x + q.y * 4] + 0.5) / 16.0;
    }
    float gLamp = 0.0; uniform sampler2D uPalLamp; uniform int uLampDither;   // how lamp-lit this pixel is: that share of pixels, dithered, take the lamp-lit palette (or, not dithered, that much of it blended in)
  vec3 pal(int i) { vec3 p0 = texelFetch(uPal, ivec2(i & 255, 0), 0).rgb; if (gLamp <= 0.0) return p0; vec3 p1 = texelFetch(uPalLamp, ivec2(i & 255, 0), 0).rgb; return uLampDither == 1 ? (gLamp > bayer4() ? p1 : p0) : mix(p0, p1, gLamp); }
    
  // sky & mist (a time-of-day preset): the sky's colour toward a direction, and distant things faded into it,
  // dithered back to the nearest of the 256 colours so the picture stays in the palette
  uniform int uAtmo; uniform sampler2D uQuant; uniform vec3 uZenith, uHorizon, uSunCol; uniform vec2 uFogRange; uniform float uMist, uSeaY, uSunDisc, uRain, uWet, uRainTime, uRainFx, uWetDark, uWetShine, uPuddles, uBumps;
  vec3 skyColour(vec3 d) {
    vec3 c = mix(uHorizon, uZenith, pow(clamp(d.y, 0.0, 1.0), 0.5));
    c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * 0.8, uRainFx * 0.55);   // rain: a greyer, darker sky
    float s = max(dot(d, normalize(uSunW)), 0.0);
    return c + uSunDisc * (1.0 - uRainFx) * (uSunCol * (pow(s, 14.0) * 0.22 + pow(s, 160.0) * 0.5) + (s > 0.9995 ? vec3(0.55) : vec3(0.0)));
  }
  int nearestPal(vec3 c) { ivec3 q = ivec3(clamp(c, 0.0, 1.0) * 31.0 + 0.5); return int(texelFetch(uQuant, ivec2(q.r + 32 * q.b, q.g), 0).r * 255.0 + 0.5); }
  vec3 toPalette(vec3 c) { return pal(nearestPal(c + (bayer4() - 0.5) / 10.0)); }
  ${LMIST_GLSL}
  vec3 atmosphere(vec3 col, vec3 wp, float dist) {
    if (uSeeLight == 1) return col;   // the light alone: no fog, no mist, not back to the palette
    col = lowMist(col, wp);
    if (uAtmo == 0) return col;
    vec3 d = normalize(wp - cameraPosition);
    float fog = smoothstep(uFogRange.x, uFogRange.y, dist) * 0.9;
    float mist = uMist * exp(-max(wp.y - uSeaY, 0.0) / 1600.0) * smoothstep(0.0, uFogRange.y * 0.6, dist);   // lies low, over the sea
    float k = clamp(fog + mist + uRainFx * 0.3 * smoothstep(0.0, uFogRange.y * 0.5, dist), 0.0, 0.93);
    if (k < 0.004) return col;   // near and clear: the colour as it is
    float snapK = smoothstep(0.004, 0.16, k);   // (into the palette gradually, through a dither: a hard switch at one distance drew a straight line across the sea)
    vec3 fogged = mix(col, skyColour(normalize(vec3(d.x, max(d.y, 0.0) * 0.25, d.z))), k);
    if (gLamp > 0.0 && gLamp > bayer4()) return fogged;   // a lamp-lit pixel keeps its warm colour through the mist
    gLamp = 0.0; return bayer4() < snapK ? toPalette(fogged) : fogged;   // the rest: back to the nearest palette colour
  }

    void main() {
      vec3 d = normalize(vDir), c = skyColour(d);
      if (uStars > 0.0 && d.y > 0.0) {   // a star in about one of every few hundred tiny patches of sky
        vec2 g = floor(vec2(atan(d.z, d.x), d.y) * 900.0);
        uvec2 v = uvec2(ivec2(g) + 8192) * 1664525u + 1013904223u;   // an integer hash: no float patterns
        v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v ^= v >> 16u;
        if (float(v.x) / 4294967295.0 > 1.0 - 0.004 * uStars) c += vec3(0.85) * smoothstep(0.02, 0.3, d.y);
      }
      if (uHasSky == 1 && d.y > 0.03) {   // the island's own sky picture as clouds, high overhead, thinning toward the horizon
        vec2 uv = d.xz / d.y * 48.0;
        int i = int(texelFetch(uClouds, ivec2((int(floor(uv.x)) & 127) + 128, int(floor(uv.y)) & 127), 0).r * 255.0 + 0.5);
        vec3 t = pal(i); float lum = dot(t, vec3(0.299, 0.587, 0.114));
        float k = max(smoothstep(0.3, 0.75, lum) * uCloudCover, max(uCloudFill, uRainFx * 0.85)) * smoothstep(0.03, 0.35, d.y);
        c = mix(c, uCloudCol * (0.55 + 0.7 * lum), k);
      }
      fragColor = vec4(toPalette(lowMistSky(c, d)), 1.0);
    }`,
}));
skyDome.renderOrder = -10; skyDome.frustumCulled = false; skyDome.visible = false; scene.add(skyDome); atmo.dome = skyDome;
opt('lpSky').add(new Option('day cycle', 'dayCycle'));
for (const [k, P] of Object.entries(SKY_PRESETS)) opt('lpSky').add(new Option(P.label, k));
opt('lpTime').addEventListener('input', e => { atmo.time = +e.target.value; applyCycle(); });
opt('lpPlay').addEventListener('click', () => { atmo.playing = !atmo.playing; atmo.last = 0; updateLightPanel(); });
opt('lpSpeed').addEventListener('change', e => { atmo.speed = +e.target.value; });
opt('lpSky').addEventListener('change', e => setSkyPreset(e.target.value));
opt('lpMist').addEventListener('input', e => { enhU.uMist.value = +e.target.value / 100; updateLightPanel(); });

