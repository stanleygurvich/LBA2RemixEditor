/* --- Lagoons, painted: a brush paints lagoon onto an island's sea (one value per 128-unit spot of the sea map, the
   shallows' own grid; Alt rubs it out). Where it's painted the sea opens (thinning out through a dither as the paint
   thins) onto a floor of sand below: as deep as the lagoon is set where the paint is full, deepening into the open sea's
   depth as it fades, rising to the shores and to coral heads, a reef rim near the edge if wanted; sea grass, rubble and
   coral (brain coral, branching, fans, tube sponges, rocks) and schools of fish, light rippling over it all. On top, clear
   water: turquoise shallow, deep blue deep, see-through down to "clear to" (deeper you can't see the bottom), the sky
   mirrored at a glance, the sun's glint, ripples, surf on the rim and the shores. Lit by the island's sun, sky and mist.
   Settings in lba2.lagoon, the paint in lba2.lagoonMask.<island> (run-length bytes), in this browser. --- */
const LAG_DEF = { on: true, depth: 650, coral: 1, rim: 0.3, vis: 1100, brush: 3000, surf: 0.5, col: '#4ddbcc', tint: 0.75, flow: 0.3, glow: 0, fish: 1, diff: 0 };
const lagoonCfg = { CITADEL: { ...LAG_DEF, x: 248974, z: 352200, rx: 11500, rz: 7000, rot: 0 } };
try { const j = JSON.parse(localStorage.getItem('lba2.lagoon') || 'null'); if (j && typeof j === 'object') Object.assign(lagoonCfg, j); } catch { }
for (const k of Object.keys(lagoonCfg)) lagoonCfg[k] = { ...LAG_DEF, ...lagoonCfg[k] };
const saveLagoon = () => { try { localStorage.setItem('lba2.lagoon', JSON.stringify(lagoonCfg)); } catch { } };
const lagoonCfgOf = isle => lagoonCfg[isle.name] || (lagoonCfg[isle.name] = { ...LAG_DEF, on: false });
const LAG_FISH_R = 7000;   // how far round Twinsen the lagoon's fish swim
const lagoon = { group: null, isle: null, sig: '', fish: null, schools: [], last: 0, mask: null, ver: 0, dirty: false, upAt: 0 };
// the old oval lagoon (its shape), for the paint it starts from
function lagoonQ(C, x, z) {
  const c = Math.cos(C.rot || 0), s2 = Math.sin(C.rot || 0), dx = x - C.x, dz = z - C.z, u = (dx * c + dz * s2) / C.rx, v = (-dx * s2 + dz * c) / C.rz, a = Math.atan2(v, u);
  return Math.hypot(u, v) * (1 + 0.07 * Math.sin(3 * a + 1.3) + 0.04 * Math.sin(7 * a + 0.4));
}
// a seeded random and value noise (the same lagoon each time)
function lagRand(seed) { let t = seed >>> 0; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296; }; }
const lagHash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
function lagNoise(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (lagHash(i, j) * (1 - u) + lagHash(i + 1, j) * u) * (1 - v) + (lagHash(i, j + 1) * (1 - u) + lagHash(i + 1, j + 1) * u) * v; }
const lagFbm = (x, y) => lagNoise(x, y) * 0.6 + lagNoise(x * 2.1 + 5.3, y * 2.1 + 1.7) * 0.28 + lagNoise(x * 4.3 + 9.1, y * 4.3 + 3.3) * 0.12;
// the paint's grid: the sea map's (buildSeaMap)
function lagGrid(P) { const xs = P.sections.map(q => q.cx), zs = P.sections.map(q => q.cz), sx0 = Math.min(...xs) - 1, sz0 = Math.min(...zs) - 1;
  return { W: (Math.max(...xs) + 2 - sx0) * 256, H: (Math.max(...zs) + 2 - sz0) * 256, x0: sx0 * SECTION + 64, z0: sz0 * SECTION + 64, st: 128 }; }
function lagMaskOf(isle) {
  if (!isle || !isle.parsed) return null; if (lagoon.mask && lagoon.mask.isle === isle.name) return lagoon.mask;
  const g = lagGrid(isle.parsed), m = new Float32Array(g.W * g.H); let got = false;
  try { const sv = localStorage.getItem('lba2.lagoonMask.' + isle.name); if (sv) { const j = JSON.parse(sv), m0 = new Float32Array(j.W * j.H); let i = 0; for (let k = 0; k < j.r.length; k += 2) { const v = j.r[k] / 255, n = j.r[k + 1]; if (v) m0.fill(v, i, i + n); i += n; }
    if (j.x0 !== undefined && (j.W !== g.W || j.H !== g.H || j.x0 !== g.x0 || j.z0 !== g.z0)) { lagoon.mask = { isle: isle.name, W: j.W, H: j.H, x0: j.x0, z0: j.z0, st: g.st, m: m0 }; return lagoon.mask; }   // (on its own grid as kept: laid onto the sea map's when that is made)
    if (j.W === g.W && j.H === g.H) m.set(m0); else m.set(lagRegrid({ isle: isle.name, W: j.W, H: j.H, x0: g.x0, z0: g.z0, st: g.st, m: m0 }, g.W, g.H, g.x0, g.z0).m);
    got = true; } } catch { }
  if (!got) { const C = lagoonCfg[isle.name]; if (C && C.rx) for (let j = 0; j < g.H; j++) for (let i = 0; i < g.W; i++) { const x = g.x0 + i * g.st, z = g.z0 + j * g.st; if (Math.abs(x - C.x) > C.rx * 1.3 || Math.abs(z - C.z) > C.rz * 1.3) continue; const q = lagoonQ(C, x, z); if (q < 1.05) m[j * g.W + i] = Math.min(1, (1.05 - q) / 0.25); } }   // (the oval it was)
  lagoon.mask = { isle: isle.name, ...g, m }; return lagoon.mask;
}
function lagMaskSave(M) {
  const r = []; let pv = -1, n = 0; for (let i = 0; i < M.m.length; i++) { const v = Math.round(M.m[i] * 255); if (v === pv) n++; else { if (n) r.push(pv, n); pv = v; n = 1; } } if (n) r.push(pv, n);
  try { localStorage.setItem('lba2.lagoonMask.' + M.isle, JSON.stringify({ W: M.W, H: M.H, x0: M.x0, z0: M.z0, r })); } catch { status('This lagoon is too big to keep in this browser.', true); }
}
function lagMaskAt(M, x, z) {
  const g0x = (x - M.x0) / M.st, g0z = (z - M.z0) / M.st, gx = Math.max(0, Math.min(M.W - 1.001, g0x)), gz = Math.max(0, Math.min(M.H - 1.001, g0z)), i = Math.floor(gx), j = Math.floor(gz), f = gx - i, h = gz - j, W = M.W, m = M.m;
  const e = Math.max(0, Math.min(1, Math.min(g0x, g0z, M.W - 1 - g0x, M.H - 1 - g0z) / 6)), edge = e * e * (3 - 2 * e);   // (as the shader: fading out over the map's last cells)
  return edge * ((m[j * W + i] * (1 - f) + m[j * W + i + 1] * f) * (1 - h) + (m[(j + 1) * W + i] * (1 - f) + m[(j + 1) * W + i + 1] * f) * h);
}
// how far from dry land (the sea map: its first channel)
function lagShore(x, z) {
  const t = seaU.uSeaMap.value, g = seaU.uSeaGrid && seaU.uSeaGrid.value; if (!t || !g || !t.image || t.image.width < 3) return 1e9;
  const W = t.image.width, H = t.image.height, d = t.image.data, gx = Math.max(0, Math.min(W - 1.001, (x - g.x) / g.z)), gz = Math.max(0, Math.min(H - 1.001, (z - g.y) / g.z));
  const i = Math.floor(gx), j = Math.floor(gz), f = gx - i, h = gz - j, a = d[(j * W + i) * 4], b = d[(j * W + i + 1) * 4], c = d[((j + 1) * W + i) * 4], e = d[((j + 1) * W + i + 1) * 4];
  return (a * (1 - f) + b * f) * (1 - h) + (c * (1 - f) + e * f) * h;
}
const lagSm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function lagoonBed(C, x, z, bommies, M) {
  const m = lagMaskAt(M, x, z), D = C.depth, n = lagFbm(x / 2200, z / 2200), n2 = lagNoise(x / 500 + 3.1, z / 500 + 7.7);
  let h = -D * (0.55 + 0.45 * n);
  for (const b of bommies) { const r = Math.hypot(x - b[0], z - b[1]) / b[2]; if (r < 2) h = Math.max(h, -D * (1 - b[3] * Math.exp(-r * r * 1.6))); }   // coral heads
  h = h + (-Math.max(D * 3, (C.vis ?? 1100) * 1.3, 1800) - h) * (1 - lagSm(0.02, 0.85, m));   // deepening into the open sea as the paint fades
  const crest = (C.rim ?? 0.3) * Math.exp(-(((m - 0.4) / 0.12) ** 2)); h = h + (-35 - 25 * n2 - h) * crest;   // a reef rim near the edge
  const sd = lagShore(x, z); h = Math.max(h, -sd * 0.3 - 12);   // up to the shores
  return Y_SEA + h;
}
// what everything under and on the water shares: the sun, sky, mist, ripples of light
const LAG_GLSL = /* glsl */`
  uniform vec3 uSunW, uSunCol, uZenith, uHorizon; uniform vec2 uFogRange; uniform float uAmbient, uSunScale, uMist, uRainTime, uRainFx; uniform int uAtmo, uEnh;
  float lgH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float lgN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(lgH(i), lgH(i + vec2(1, 0)), f.x), mix(lgH(i + vec2(0, 1)), lgH(i + vec2(1, 1)), f.x), f.y); }
  vec3 lgSky(vec3 d) { vec3 c = mix(uHorizon, uZenith, pow(clamp(d.y, 0.0, 1.0), 0.5)); return uEnh == 1 && uAtmo == 1 ? c : mix(vec3(0.62, 0.7, 0.76), vec3(0.42, 0.56, 0.72), clamp(d.y, 0.0, 1.0)); }   // (no time of day: a plain sky)
  vec3 lgSun() { return uEnh == 1 ? normalize(uSunW) : normalize(vec3(0.4, 0.8, 0.3)); }
  float lgSunK() { return uEnh == 1 ? uSunScale : 1.0; }
  uniform float uLagDiff;
  uniform vec4 uGlowFP[4]; uniform vec3 uGlowFC[4];
  // the light the glowing fish give: soft, falling off over a few hundred units, most on what faces them
  vec3 glowFishLight(vec3 p, vec3 n) {
    vec3 s = vec3(0.0);
    for (int i = 0; i < 4; i++) { if (uGlowFP[i].w <= 0.0) continue; vec3 d = uGlowFP[i].xyz - p; float r2 = dot(d, d);
      s += uGlowFC[i] * uGlowFP[i].w * 250000.0 / (r2 + 250000.0) * (0.35 + 0.65 * max(dot(n, d * inversesqrt(r2 + 1.0)), 0.0)); }
    return s;
  }
  // under the water: the light scattered, coming from all round more than from the sun (the sun wrapped round the sides,
  // the sky's share lifted), so what faces away isn't black as in air
  vec3 lgLightUW(vec3 n) {
    vec3 sky = uEnh == 1 && uAtmo == 1 ? mix(uHorizon, uZenith, 0.6) * 1.4 : vec3(0.9);
    float amb = mix(uEnh == 1 ? uAmbient : 0.45, 0.8, uLagDiff * 0.75), d = dot(n, lgSun());
    float nl = mix(max(d, 0.0), clamp(d * 0.5 + 0.5, 0.0, 1.0), uLagDiff);
    return amb * clamp(sky, 0.15, 1.3) + (1.0 - amb) * nl * lgSunK() * (uEnh == 1 && uAtmo == 1 ? clamp(uSunCol + 0.55, 0.0, 1.3) : vec3(1.0));
  }
  vec3 lgLight(vec3 n) {   // the sky all round, the sun on it
    vec3 sky = uEnh == 1 && uAtmo == 1 ? mix(uHorizon, uZenith, 0.6) * 1.4 : vec3(0.9);
    float amb = uEnh == 1 ? uAmbient : 0.45;
    return amb * clamp(sky, 0.15, 1.3) + (1.0 - amb) * max(dot(n, lgSun()), 0.0) * lgSunK() * (uEnh == 1 && uAtmo == 1 ? clamp(uSunCol + 0.55, 0.0, 1.3) : vec3(1.0));
  }
  float lgCaustic(vec2 xz, float t) {   // light rippling on the floor, two drifting layers
    vec2 p = xz / 420.0; float c = 0.0;
    for (int k = 0; k < 2; k++) {
      vec2 q = p * (1.0 + float(k) * 0.7) + vec2(t * 0.11 * (1.0 + float(k)), -t * 0.07); vec2 w = vec2(lgN(q * 1.3 + t * 0.2), lgN(q * 1.3 + 7.0 - t * 0.2));
      q += w * 1.6; vec2 f = fract(q) - 0.5; float e = 1.0 - smoothstep(0.0, 0.5, abs(abs(f.x) - abs(f.y)) + 0.12 * lgN(q * 3.0));
      c += pow(e, 5.0);
    }
    return c * 0.5;
  }
  vec3 lgFog(vec3 col, vec3 wp) {
    if (uAtmo == 0) return col;
    float dist = distance(wp, cameraPosition), fog = smoothstep(uFogRange.x, uFogRange.y, dist) * 0.9;
    float mist = uMist * smoothstep(0.0, uFogRange.y * 0.6, dist);
    vec3 d = normalize(wp - cameraPosition); return mix(col, lgSky(normalize(vec3(d.x, max(d.y, 0.0) * 0.25, d.z))), clamp(fog + mist, 0.0, 0.93));
  }
`;
const lagDiffU = { value: 0 };   // underwater, how diffused the light is (0: as in air)
// the glowing fish's light: up to 4 schools, each a faint light where it swims (xyz, strength) in its colour
const lagGlowU = { p: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) }, c: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(1, 1, 1)) } };
const lagShare = () => ({ uGlowFP: lagGlowU.p, uGlowFC: lagGlowU.c, uLagDiff: lagDiffU, uSunW: enhU.uSunW, uSunCol: enhU.uSunCol, uZenith: enhU.uZenith, uHorizon: enhU.uHorizon, uFogRange: enhU.uFogRange, uAmbient: enhU.uAmbient, uSunScale: enhU.uSunScale,
  uMist: enhU.uMist, uRainTime: enhU.uRainTime, uRainFx: enhU.uRainFx, uAtmo: enhU.uAtmo, uEnh: enhU.uEnh, uSeaY: { value: Y_SEA } });
// the floor and what grows on it: lit, the light rippling on it (strongest shallow), a little bluer the deeper it is
function lagSolidMat(kind) {
  return new THREE.ShaderMaterial({ side: kind === 'fan' ? THREE.DoubleSide : THREE.FrontSide, vertexColors: kind === 'bed', polygonOffset: kind === 'bed', polygonOffsetFactor: 2, polygonOffsetUnits: 8,
    uniforms: { ...lagShare(), uSway: { value: kind === 'fan' ? 1 : kind === 'fish' ? 2 : 0 } },
    vertexShader: `uniform float uRainTime, uSway; varying vec3 vN, vW, vC;
      void main() {
        vec3 p = position; mat4 M = modelMatrix;
        #ifdef USE_INSTANCING
          M = modelMatrix * instanceMatrix;
        #endif
        vec3 o = (M * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        if (uSway == 1.0) p.x += sin(uRainTime * 1.4 + o.x * 0.01 + o.z * 0.013) * 0.12 * p.y;   // fans swaying in the swell
        if (uSway == 2.0) p.x += sin(uRainTime * 12.0 + o.x * 0.05) * 0.18 * max(-p.z - 0.2, 0.0);   // fish: the tail beats
        vec4 w = M * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(M) * normal);
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #elif defined(USE_COLOR)
          vC = color;
        #else
          vC = vec3(1.0);
        #endif
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: LAG_GLSL + `uniform float uSeaY; varying vec3 vN, vW, vC;
      void main() {
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        float depth = max(uSeaY - vW.y, 0.0);
        vec3 col = vC * (lgLightUW(n) + glowFishLight(vW, n));   // (and the glowing fish's light)   // (the light diffused under the water)
        float cst = lgCaustic(vW.xz, uRainTime) * exp(-depth / 600.0) * smoothstep(15.0, 90.0, depth) * max(dot(n, vec3(0.0, 1.0, 0.0)) * 0.7 + 0.3, 0.0) * max(lgSun().y, 0.0) * lgSunK();
        col += vC * cst * 0.9 + vec3(0.9, 1.0, 1.0) * cst * 0.18;
        col = mix(col, col * vec3(0.6, 0.88, 0.96), 1.0 - exp(-depth / 1500.0));   // the water takes the reds first
        gl_FragColor = vec4(lgFog(col, vW), 1.0);
      }` });
}
// the water: its floor's depth in a small map; the paint (the sea map's second channel) says where it is
function lagWaterMat(tex, box, C, seaAvg) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { ...lagShare(), uDepth: { value: tex }, uBox: { value: new THREE.Vector4(...box) }, uSeaMap: seaU.uSeaMap, uSeaGrid: seaU.uSeaGrid, uVis: { value: C.vis ?? 1100 }, uSeaAvg: { value: new THREE.Vector3(...seaAvg) } },
    vertexShader: `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: LAG_GLSL + `uniform sampler2D uDepth, uSeaMap; uniform vec4 uBox; uniform vec3 uSeaGrid, uSeaAvg; uniform float uSeaY, uVis; varying vec3 vW;
      float lagM(vec2 p) { ivec2 sz = textureSize(uSeaMap, 0); vec2 g0 = (p - uSeaGrid.xy) / uSeaGrid.z, g = clamp(g0, vec2(0.0), vec2(sz - 1) - 0.001); ivec2 i = ivec2(floor(g)); vec2 f = g - vec2(i);
    float edge = smoothstep(0.0, 6.0, min(min(g0.x, g0.y), min(float(sz.x - 1) - g0.x, float(sz.y - 1) - g0.y)));   // (fading out over the map's last cells, none past it: else its edge row ran on to the horizon)
        return edge * mix(mix(texelFetch(uSeaMap, i, 0).g, texelFetch(uSeaMap, i + ivec2(1, 0), 0).g, f.x), mix(texelFetch(uSeaMap, i + ivec2(0, 1), 0).g, texelFetch(uSeaMap, i + ivec2(1, 1), 0).g, f.x), f.y); }
      void main() {
        float m = lagM(vW.xz); if (m < 0.02) discard;
        float t = uRainTime, depth = max(texture(uDepth, (vW.xz - uBox.xy) / uBox.zw).r, 0.0);
        // ripples: three drifting swells and a fine chop
        vec2 p = vW.xz; float e = 6.0;
        float h0 = lgN(p / 300.0 + vec2(t * 0.25, t * 0.1)) + 0.5 * lgN(p / 110.0 - vec2(t * 0.4, -t * 0.3)) + 0.25 * lgN(p / 45.0 + t * 0.6);
        float hx = lgN((p + vec2(e, 0.0)) / 300.0 + vec2(t * 0.25, t * 0.1)) + 0.5 * lgN((p + vec2(e, 0.0)) / 110.0 - vec2(t * 0.4, -t * 0.3)) + 0.25 * lgN((p + vec2(e, 0.0)) / 45.0 + t * 0.6);
        float hz = lgN((p + vec2(0.0, e)) / 300.0 + vec2(t * 0.25, t * 0.1)) + 0.5 * lgN((p + vec2(0.0, e)) / 110.0 - vec2(t * 0.4, -t * 0.3)) + 0.25 * lgN((p + vec2(0.0, e)) / 45.0 + t * 0.6);
        vec3 N = normalize(vec3((h0 - hx) * 2.2, 1.0, (h0 - hz) * 2.2)), V = normalize(cameraPosition - vW), L = lgSun();
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 refl = lgSky(reflect(-V, N)) * (uEnh == 1 ? 1.0 : 0.9), lit = lgLight(vec3(0.0, 1.0, 0.0));
        // seen into: turquoise shallow, deep blue deeper; past "clear to" no bottom shows (opaque, the open sea's own colour)
        float vis = smoothstep(0.0, uVis, depth), k = 1.0 - exp(-depth / (uVis * 0.4));
        vec3 shallow = vec3(0.32, 0.86, 0.78), deep = vec3(0.03, 0.24, 0.40);
        vec3 wc = mix(mix(shallow, deep, k) * lit, uSeaAvg, smoothstep(0.35, 1.0, vis) * smoothstep(0.45, 0.1, m));
        float a = mix(0.12, 1.0, pow(vis, 0.8));
        vec3 col = mix(wc, refl, fres * 0.85);
        float spec = pow(max(dot(reflect(-L, N), V), 0.0), 220.0) * max(L.y, 0.0) * lgSunK();
        col += (uEnh == 1 && uAtmo == 1 ? uSunCol + 0.3 : vec3(1.0)) * spec * 1.6 * (1.0 - uRainFx); a = max(a, min(spec * 2.0, 1.0));
        // surf: waves breaking where the floor comes up near the surface (the rim, the shores), in bands that roll in
        float shoal = smoothstep(90.0, 15.0, depth), band = 0.5 + 0.5 * sin(t * 1.7 - m * 30.0 + lgN(p / 700.0) * 6.0);
        float foam = max(shoal * smoothstep(0.75, 0.3, m), smoothstep(30.0, 4.0, depth)) * smoothstep(0.35, 0.9, band * 0.7 + lgN(p / 90.0 + t * 0.3) * 0.5);
        col = mix(col, vec3(0.95, 0.98, 1.0) * lit, foam * 0.85); a = max(a, foam * 0.9);
        gl_FragColor = vec4(lgFog(col, vW), a);
      }` });
}
// shapes, each from 0 up (unit size): brain coral, branching coral, a fan, tube sponges, a rock, a fish
function lagMerge(list) {
  const pos = [], nor = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; g.computeVertexNormals(); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
function lagShapes() {
  const brain = new THREE.IcosahedronGeometry(1, 2), bp = brain.attributes.position;
  for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), g = 1 + 0.07 * Math.sin(x * 9 + z * 7) * Math.sin(y * 8 - z * 5); bp.setXYZ(i, x * g, Math.max(y, -0.2) * 0.6 * g + 0.12, z * g); }
  const R = lagRand(7), branchParts = [], twig = (x, y, z, dx, dy, dz, len, r, depth) => {
    const c = new THREE.CylinderGeometry(depth ? r * 0.3 : r * 0.75, r, len, 5, 1, false); c.translate(0, len / 2, 0);   // (a branch tapers to a blunt point)
    const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(dx, dy, dz).normalize(); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d)); c.translate(x, y, z); branchParts.push(c);
    if (depth < 1) { const n = 3, a0 = R() * 6.28; for (let k = 0; k < n; k++) { const a = a0 + k * 2.09 + (R() - 0.5) * 0.6; twig(x + d.x * len * 0.85, y + d.y * len * 0.85, z + d.z * len * 0.85, Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55, len * (0.75 + R() * 0.35), r * 0.7, depth + 1); } }
  };
  twig(0, 0, 0, 0, 1, 0, 0.55, 0.15, 0);
  const fan = new THREE.CircleGeometry(1, 14, 0.15, Math.PI - 0.3); fan.translate(0, 0.1, 0); const stalk = new THREE.CylinderGeometry(0.04, 0.06, 0.3, 5, 1, true); stalk.translate(0, 0.1, 0);
  const tubes = []; [[0, 0, 1], [0.32, 0.1, 0.75], [-0.28, 0.2, 0.6], [0.05, -0.3, 0.85]].forEach(([x, z, h]) => { const c = new THREE.CylinderGeometry(0.15, 0.12, h, 5, 1, true); c.translate(x, h / 2, z); tubes.push(c); });
  const rock = new THREE.DodecahedronGeometry(1, 1), rp = rock.attributes.position;
  for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), g = 0.8 + 0.35 * lagNoise(x * 2 + 3, z * 2 + y * 1.7); rp.setXYZ(i, x * g, Math.max(y * g * 0.55, -0.15) + 0.1, z * g); }
  // a fish, nose along +z: a diamond body and a tail fin
  const fish = new THREE.BufferGeometry(), fv = [0, 0, 1, 0.18, 0, 0, 0, 0.3, 0, 0, 0, 1, 0, 0.3, 0, -0.18, 0, 0, 0, 0, 1, 0, -0.25, 0, 0.18, 0, 0, 0, 0, 1, -0.18, 0, 0, 0, -0.25, 0,
    0.18, 0, 0, 0, 0.3, 0, 0, 0, -0.7, 0, 0.3, 0, -0.18, 0, 0, 0, 0, -0.7, 0.18, 0, 0, 0, 0, -0.7, 0, -0.25, 0, -0.18, 0, 0, 0, -0.25, 0, 0, 0, -0.7,
    0, 0, -0.6, 0, 0.35, -1.05, 0, -0.35, -1.05];
  fish.setAttribute('position', new THREE.Float32BufferAttribute(fv, 3)); fish.computeVertexNormals();
  return { brain, branch: lagMerge(branchParts), fan: lagMerge([fan, stalk]), tubes: lagMerge(tubes), rock, fish };
}
function lagoonClear() {
  if (!lagoon.group) return; lagoon.group.parent && lagoon.group.parent.remove(lagoon.group);
  lagoon.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.uniforms && o.material.uniforms.uDepth) o.material.uniforms.uDepth.value.dispose(); o.material.dispose(); } });
  lagoon.group = null; lagoon.fish = null; lagoon.glow = null; lagoon.schools = []; seaU.uLagoonOn.value = 0;
}
function lagoonBuild(isle) {
  lagoonClear(); lagoon.isle = isle; const C = isle && lagoonCfg[isle.name]; if (!C || !C.on) return;
  const M = lagMaskOf(isle); if (!M) return;
  // what's painted: its box (and a margin for the floor to fall away)
  let i0 = 1e9, i1 = -1, j0 = 1e9, j1 = -1; for (let j = 0; j < M.H; j++) for (let i = 0; i < M.W; i++) if (M.m[j * M.W + i] > 0.01) { if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
  if (i1 < 0) return;
  seaU.uLagoonOn.value = 1;
  { const mg = 6 + Math.ceil(3400 / M.st); i0 = Math.max(0, i0 - mg); j0 = Math.max(0, j0 - mg); i1 = Math.min(M.W - 1, i1 + mg); j1 = Math.min(M.H - 1, j1 + mg); }   // (room for the floor's slope down into the deep)
  const x0 = M.x0 + i0 * M.st, z0 = M.z0 + j0 * M.st, spanX = (i1 - i0) * M.st, spanZ = (j1 - j0) * M.st, st = Math.max(spanX, spanZ) < 40000 ? 256 : 384;   // (fine enough that its edges and slopes don't show in steps; only the painted parts are built)
  const NX = Math.max(2, Math.ceil(spanX / st)), NZ = Math.max(2, Math.ceil(spanZ / st)), R = lagRand(Math.round(x0 * 7 + z0 * 3));
  const painted = []; for (let j = j0; j <= j1; j += 2) for (let i = i0; i <= i1; i += 2) { const v = M.m[j * M.W + i]; if (v > 0.6) painted.push([M.x0 + i * M.st, M.z0 + j * M.st, v]); }
  const pick = () => painted[Math.floor(R() * painted.length)];
  // coral heads rising from the floor
  const bommies = []; if (painted.length) for (let k = 0; k < Math.round((3 + painted.length / 900) * (C.coral ?? 1)); k++) { const q = pick(); bommies.push([q[0] + (R() - 0.5) * 400, q[1] + (R() - 0.5) * 400, 500 + R() * 900, 0.45 + R() * 0.4]); }
  const H = new Float32Array((NX + 1) * (NZ + 1)), Mv = new Float32Array((NX + 1) * (NZ + 1));
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) Mv[j * (NX + 1) + i] = lagMaskAt(M, x0 + i * st, z0 + j * st);
  const need = new Uint8Array((NX + 1) * (NZ + 1));   // a square is built where any corner is painted, and one round it
  const KM = Math.ceil(3000 / st);   // the floor built this far past the paint: sloping on down to the deep floor, so from under the water it doesn't end in a cliff
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * (NX + 1) + i; if (Math.max(Mv[k], Mv[k + 1], Mv[k + NX + 1], Mv[k + NX + 2]) >= 0.005) for (let b = -KM; b <= KM + 1; b++) for (let a = -KM; a <= KM + 1; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii <= NX && jj <= NZ) need[jj * (NX + 1) + ii] = 1; } }
  for (let k = 0; k < need.length; k++) if (need[k]) H[k] = lagoonBed(C, x0 + (k % (NX + 1)) * st, z0 + Math.floor(k / (NX + 1)) * st, bommies, M);
  // the floor: sand, sea grass in patches, rubble on the rim, darker down the drop
  const pos = [], col = [], at = (i, j) => [x0 + i * st, H[j * (NX + 1) + i], z0 + j * st];
  const colAt = (x, y, z) => {
    const d = Y_SEA - y, m = lagMaskAt(M, x, z), n = lagNoise(x / 380, z / 380), g = lagFbm(x / 1500 + 11, z / 1500 + 4);
    let c = [0.86, 0.8, 0.62].map(v => v * (0.88 + 0.22 * n));
    if (g > 0.6 && m > 0.5 && d > 120) c = c.map((v, k) => v + ([0.26, 0.42, 0.2][k] - v) * Math.min(1, (g - 0.6) * 6));
    const rb = (C.rim ?? 0.3) * Math.exp(-(((m - 0.4) / 0.14) ** 2)); c = c.map((v, k) => v + ([0.66, 0.55, 0.5][k] - v) * rb);
    return c.map(v => v * (0.6 + 0.4 * lagSm(0.05, 0.5, m)));
  };
  const vix = new Int32Array((NX + 1) * (NZ + 1)).fill(-1), idx = [], vtx = k => { if (vix[k] < 0) { const P = at(k % (NX + 1), Math.floor(k / (NX + 1))); vix[k] = pos.length / 3; pos.push(...P); col.push(...colAt(P[0], P[1], P[2])); } return vix[k]; };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * (NX + 1) + i; if (!(need[k] && need[k + 1] && need[k + NX + 1] && need[k + NX + 2])) continue;
    const a = vtx(k), b = vtx(k + 1), c = vtx(k + NX + 2), d = vtx(k + NX + 1); idx.push(a, d, c, a, c, b);
  }
  const bedG = new THREE.BufferGeometry(); bedG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bedG.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); bedG.setIndex(idx); bedG.computeVertexNormals();
  const group = new THREE.Group(); group.name = 'lagoon';
  const bed = new THREE.Mesh(bedG, lagSolidMat('bed')); bed.frustumCulled = false; group.add(bed);
  lagoon.bedInfo = { x0, z0, st, NX, NZ, H, vix, mesh: bed, colAt, bommies, C, M };   // (kept: the floor follows the ground as it's sculpted, lagoonBedRefresh)
  { // the deep floor: the open sea's bottom under it all (where the lagoon's floor slopes down to), one plain sheet
    const deepY = Y_SEA - Math.max(C.depth * 3, (C.vis ?? 1100) * 1.3, 1800) - 25, xs = isle.parsed.sections.map(s => s.cx), zs = isle.parsed.sections.map(s => s.cz);
    const X0 = (Math.min(...xs) - 2) * SECTION, Z0 = (Math.min(...zs) - 2) * SECTION, X1 = (Math.max(...xs) + 3) * SECTION, Z1 = (Math.max(...zs) + 3) * SECTION, c = [0.5, 0.46, 0.36];   // (as far as the sea is drawn: none of it showing past the sea's edge)
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute([X0, deepY, Z0, X1, deepY, Z0, X1, deepY, Z1, X0, deepY, Z1], 3)); dg.setAttribute('color', new THREE.Float32BufferAttribute([...c, ...c, ...c, ...c], 3)); dg.setIndex([0, 3, 2, 0, 2, 1]); dg.computeVertexNormals();
    const deep = new THREE.Mesh(dg, lagSolidMat('bed')); deep.frustumCulled = false; group.add(deep);
  }
  // coral and rocks: where it's painted full, more on the rim, round the coral heads and by the shores; none too shallow
  const S = lagShapes(), area = painted.length * 256 * 256 / (11500 * 7000 * 3.14), kinds = [
    ['brain', S.brain, 1, [[0.9, 0.7, 0.38], [0.6, 0.78, 0.34], [0.86, 0.48, 0.72], [0.95, 0.78, 0.5]], 80, 190, 1],
    ['branch', S.branch, 1, [[1, 0.5, 0.3], [1, 0.42, 0.66], [0.7, 0.45, 1], [1, 0.88, 0.38]], 130, 260, 1.4],
    ['fan', S.fan, 1, [[0.86, 0.26, 0.8], [1, 0.3, 0.36], [1, 0.62, 0.26]], 55, 240, 1.1],
    ['tubes', S.tubes, 1, [[1, 0.82, 0.22], [1, 0.48, 0.2], [0.62, 0.36, 0.95]], 65, 170, 1],
    ['rock', S.rock, 1, [[0.5, 0.47, 0.43], [0.56, 0.52, 0.46], [0.44, 0.43, 0.44]], 28, 160, 0.7],
  ];
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), cl = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  for (const [nm, geo, , cols, count, size, tall] of kinds) {
    const n = Math.min(2000, Math.round(count * (C.coral ?? 1) * Math.max(0.2, area))); if (!n || !painted.length) { geo.dispose(); continue; }
    const mat = lagSolidMat(nm === 'fan' ? 'fan' : 'solid'), tiles = new Map(); let placed = 0;   // (in tiles of 8192: each drawn only when in view and near)
    for (let tries = 0; placed < n && tries < n * 40; tries++) {
      const q0 = pick(), x = q0[0] + (R() - 0.5) * 512, z = q0[1] + (R() - 0.5) * 512, m = lagMaskAt(M, x, z); if (m < 0.3) continue;
      let w = 0.25 + 1.6 * (C.rim ?? 0.3) * Math.exp(-(((m - 0.45) / 0.15) ** 2)); for (const b of bommies) w += 1.2 * Math.exp(-((Math.hypot(x - b[0], z - b[1]) / b[2]) ** 2));
      if (lagShore(x, z) < 1500) w += 0.6; if (R() * 2.2 > w) continue;
      const y = lagoonBed(C, x, z, bommies, M), d = Y_SEA - y; if (d < 70 || d > (C.vis ?? 1100) * 1.2) continue;
      const s = Math.min(size * (0.55 + R() * 0.9), (d - 30) / tall); if (s < 18) continue;
      qt.setFromAxisAngle(up, R() * 6.28); sc.set(s * (0.8 + R() * 0.4), s, s * (0.8 + R() * 0.4)); ps.set(x, y - s * 0.08, z);
      const c0 = cols[Math.floor(R() * cols.length)], tk = Math.floor(x / 8192) + ',' + Math.floor(z / 8192); let T = tiles.get(tk); if (!T) tiles.set(tk, T = []);
      T.push([m4.compose(ps, qt, sc).clone(), new THREE.Color(c0[0] * (0.85 + R() * 0.3), c0[1] * (0.85 + R() * 0.3), c0[2] * (0.85 + R() * 0.3))]); placed++;
    }
    for (const T of tiles.values()) {
      const im = new THREE.InstancedMesh(geo, mat, T.length); T.forEach(([mm, cc], i) => { im.setMatrixAt(i, mm); im.setColorAt(i, cc); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.frustumCulled = true; im.userData.lagTile = im.boundingSphere.center.clone(); group.add(im);
    }
    if (!tiles.size) geo.dispose();
  }
  // fish: a few small schools only round Twinsen (in Play, or where he stands in the editor; else round what the camera looks
  // at): a school that falls behind, out of LAG_FISH_R, swims in again somewhere else near him (lagoonFrame)
  const nS = painted.length ? Math.round(6 * (C.fish ?? 1)) : 0, per = 6; lagoon.per = per; lagoon.glow = null;
  if (nS) {
    const fish = new THREE.InstancedMesh(S.fish, lagSolidMat('fish'), nS * per), fc = [[1, 0.86, 0.22], [0.26, 0.58, 1], [1, 0.52, 0.22], [0.9, 0.95, 1], [0.95, 0.35, 0.6]];
    for (let k = 0; k < nS; k++) {
      const sc0 = { cx: NaN, cz: NaN, a: R() * 6.28, sp: (0.08 + R() * 0.08) * (R() < 0.5 ? 1 : -1), r: 600 + R() * 1100, ph: R() * 6.28, size: 80 + R() * 60, fish: [] };
      for (let f = 0; f < per; f++) { sc0.fish.push([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1, R() * 6.28]); const c0 = fc[k % fc.length]; fish.setColorAt(k * per + f, cl.setRGB(c0[0], c0[1], c0[2])); }
      lagoon.schools.push(sc0);
    }
    if (fish.instanceColor) fish.instanceColor.needsUpdate = true; fish.frustumCulled = false; group.add(fish); lagoon.fish = fish;
    // glowing fish: a few small schools among them, lit from within (unlit colour past white, and a soft halo round each),
    // each fish its own brightness, pulsing slowly at its own pace (lagoonFrame)
    const nG = Math.max(1, Math.round(2 * (C.fish ?? 1))), gp = 5, gcs = [[0.3, 1, 0.85], [0.45, 0.75, 1], [0.75, 0.5, 1], [0.6, 1, 0.4]];
    const gMat = new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide, transparent: true }), hMat = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const G = { per: gp, schools: [], base: [], amp: [], sp: [], fish: new THREE.InstancedMesh(S.fish, gMat, nG * gp), halo: new THREE.InstancedMesh(S.fish, hMat, nG * gp) };
    for (let k = 0; k < nG; k++) {
      const c0 = gcs[Math.floor(R() * gcs.length)], s0 = { cx: NaN, cz: NaN, a: R() * 6.28, sp: (0.06 + R() * 0.06) * (R() < 0.5 ? 1 : -1), r: 500, ph: R() * 6.28, size: 60 + R() * 30, fish: [] };
      for (let f = 0; f < gp; f++) { s0.fish.push([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1, R() * 6.28]); G.base.push(c0); G.amp.push(0.7 + R() * 0.5); G.sp.push(0.4 + R() * 1.2); G.fish.setColorAt(k * gp + f, cl.setRGB(c0[0], c0[1], c0[2])); G.halo.setColorAt(k * gp + f, cl.setRGB(c0[0], c0[1], c0[2])); }
      G.schools.push(s0);
    }
    G.fish.frustumCulled = G.halo.frustumCulled = false; G.fish.renderOrder = G.halo.renderOrder = 19; group.add(G.fish, G.halo); lagoon.glow = G;   // (drawn after the lagoon's top: their light shows through the water)
  } else S.fish.dispose();
  lagoon.bommies = bommies; lagoon.M = M;
  // the water, and the open sea's own colour to fade into (its texture's colours, averaged)
  const dm = new Float32Array((NX + 1) * (NZ + 1)); for (let k = 0; k < dm.length; k++) dm[k] = Y_SEA - H[k];
  const tex = new THREE.DataTexture(dm, NX + 1, NZ + 1, THREE.RedFormat, THREE.FloatType); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  let seaAvg = [0.18, 0.3, 0.38]; try { const pal = isle.colours.pal, d = isleTex.skysea.image.data, a = [0, 0, 0]; let n = 0; for (let y = 0; y < 128; y += 2) for (let x = 0; x < 128; x += 2) { const c = d[y * 256 + x]; a[0] += pal[c * 3]; a[1] += pal[c * 3 + 1]; a[2] += pal[c * 3 + 2]; n++; } if (n) seaAvg = a.map(v => v / n / 255 * 0.85); } catch { }
  tex.dispose();
  // its top: the sea, drawn again over the lagoon see-through (the sea's own quads' layout: its texture repeats every 8192)
  // (fine: its look is worked out per corner and blended, so big triangles showed their seams)
  const psx = isle.parsed.sections.map(s => s.cx), psz = isle.parsed.sections.map(s => s.cz), WX0 = (Math.min(...psx) - 2) * SECTION, WX1 = (Math.max(...psx) + 3) * SECTION, WZ0 = (Math.min(...psz) - 2) * SECTION, WZ1 = (Math.max(...psz) + 3) * SECTION;   // (all the sea: as far as its quads reach)
  const wg = new THREE.PlaneGeometry(WX1 - WX0, WZ1 - WZ0, Math.min(256, Math.ceil((WX1 - WX0) / 1024)), Math.min(256, Math.ceil((WZ1 - WZ0) / 1024))); wg.rotateX(-Math.PI / 2); wg.translate((WX0 + WX1) / 2, SEA_DRAW, (WZ0 + WZ1) / 2);   // (the sea's own surface: one level for all the water)
  { const pa = wg.attributes.position, n = pa.count, uv = new Float32Array(n * 2), info = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { uv[i * 2] = pa.getX(i) / 64; uv[i * 2 + 1] = pa.getZ(i) / 64; info[i * 4 + 1] = 4; }
    wg.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 2)); wg.setAttribute('aLight', new THREE.Float32BufferAttribute(new Float32Array(n), 1)); wg.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4)); }
  const water = new THREE.Mesh(wg, lagTopMat); water.renderOrder = 18; water.frustumCulled = false; group.add(water);
  lagDiffU.value = C.diff ?? 0; seaU.uLagoonD.value = C.depth; seaU.uLagoonVis.value = C.vis ?? 1100; seaU.uLagoonRim.value = C.rim ?? 0.3; seaU.uLagoonSurf.value = C.surf ?? 0.5; { const hx = C.col || '#4ddbcc'; seaU.uLagoonCol.value.set(...[1, 3, 5].map(i => parseInt(hx.slice(i, i + 2), 16) / 255)); } seaU.uLagoonTint.value = C.tint ?? 0.75; seaU.uLagoonGlow.value = C.glow ?? 0;
  lagoon.group = group; lagoon.C = C; (typeof islandRoot !== 'undefined' ? islandRoot : scene).add(group);
}
// the paint onto the sea map (its second channel): every so often while painting
// the floor again over these sections (the ground there changed): its heights and colours, in place
function lagoonBedRefresh(secs) {
  const B = lagoon.bedInfo; if (!B || !B.mesh.parent) return;
  const pa = B.mesh.geometry.attributes.position, ca = B.mesh.geometry.attributes.color, W = B.NX + 1; let n = 0;
  for (const s of secs) {
    const X0 = s.cx * SECTION - 1024, X1 = (s.cx + 1) * SECTION + 1024, Z0 = s.cz * SECTION - 1024, Z1 = (s.cz + 1) * SECTION + 1024;
    const i0 = Math.max(0, Math.floor((X0 - B.x0) / B.st)), i1 = Math.min(B.NX, Math.ceil((X1 - B.x0) / B.st)), j0 = Math.max(0, Math.floor((Z0 - B.z0) / B.st)), j1 = Math.min(B.NZ, Math.ceil((Z1 - B.z0) / B.st));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * W + i, v = B.vix[k]; if (v < 0) continue;
      const x = B.x0 + i * B.st, z = B.z0 + j * B.st, y = lagoonBed(B.C, x, z, B.bommies, B.M); B.H[k] = y; pa.setY(v, y); const c = B.colAt(x, y, z); ca.setXYZ(v, c[0], c[1], c[2]); n++; }
  }
  if (!n) return; pa.needsUpdate = true; ca.needsUpdate = true; B.mesh.geometry.computeVertexNormals();
}
function lagRegrid(M, W, H, x0, z0) {
  const m = new Float32Array(W * H), di = Math.round((M.x0 - x0) / M.st), dj = Math.round((M.z0 - z0) / M.st);
  for (let j = 0; j < M.H; j++) { const nj = j + dj; if (nj < 0 || nj >= H) continue; for (let i = 0; i < M.W; i++) { const ni = i + di; if (ni >= 0 && ni < W) m[nj * W + ni] = M.m[j * M.W + i]; } }
  return { isle: M.isle, W, H, x0, z0, st: M.st, m };
}
function lagUpload() {
  let M = lagoon.mask; const t = seaU.uSeaMap.value; if (!M || !t || !t.image) return;
  if (t.image.width !== M.W || t.image.height !== M.H) {   // the island's sections reach further now (or less far): the paint moved onto the sea map's grid, kept
    const g = seaU.uSeaGrid.value, grew = g.x <= M.x0 && g.y <= M.z0 && g.x + t.image.width * M.st >= M.x0 + M.W * M.st && g.y + t.image.height * M.st >= M.z0 + M.H * M.st;
    M = lagoon.mask = lagRegrid(M, t.image.width, t.image.height, g.x, g.y); if (grew) lagMaskSave(M); lagoon.ver++;   // (kept only when it holds all it had: a smaller map for a moment loses nothing)
  }
  const d = t.image.data; for (let i = 0; i < M.m.length; i++) d[i * 4 + 1] = M.m[i]; t.needsUpdate = true;
  let any = false; for (let i = 0; i < M.m.length && !any; i += 7) if (M.m[i] > 0.01) any = true; seaU.uLagoonOn.value = any && lagoon.C && lagoon.C.on ? 1 : seaU.uLagoonOn.value;
}
const LAG_CULL = 16000;   // how near coral and rocks are drawn (past this the water hides them anyway)
function lagoonFrame(now) {
  const isle = state.mode === 'isle' ? state.isleShown : null, C = isle && lagoonCfg[isle.name];
  if (isle && lagoon.mask && lagoon.mask.isle !== isle.name) lagoon.mask = null;
  if (lagoon.dirty && now - lagoon.upAt > 120) { lagoon.dirty = false; lagoon.upAt = now; lagUpload(); }
  if (lagoon.bedDirty && lagoon.bedDirty.size && now - (lagoon.bedDirtyAt || 0) > 250) { const ss = lagoon.bedDirty; lagoon.bedDirty = new Set(); lagoonBedRefresh(ss); }   // (the floor follows the ground: over what changed)
  const sig = isle ? isle.name + JSON.stringify(C || null) + ':' + lagoon.ver + ':' + (seaU.uSeaMap.value.image ? seaU.uSeaMap.value.image.width : 0) : '';
  if (lagoon.group && !lagoon.group.parent) lagoon.sig = '';   // (the island was built again: its root emptied)
  if (sig !== lagoon.sig && !lagBrush.down) { lagoon.sig = sig; if (isle) lagoonBuild(isle); else lagoonClear(); lagoonUi(); }
  lagBrushRing();
  if (!lagoon.group) return;
  lagoon.group.visible = !isleLayers.sea || isleLayers.sea.visible;
  { const cp = camera.position, v = lagoon.cv || (lagoon.cv = new THREE.Vector3());   // coral and rocks: a tile drawn only near (and three culls it out of view)
    for (const o of lagoon.group.children) if (o.userData.lagTile) { v.copy(o.userData.lagTile).applyMatrix4(o.matrixWorld); o.visible = v.distanceTo(cp) < LAG_CULL + (o.boundingSphere ? o.boundingSphere.radius : 0); } }
  const dt = Math.min(0.1, Math.max(0, (now - (lagoon.last || now)) / 1000)); lagoon.last = now;
  const F = lagoon.fish; if (!F || !lagoon.group.visible) return;
  // round Twinsen: where he is (in Play, or his spot in the editor), else what the camera looks at
  const W0 = typeof heroWho === 'function' ? heroWho() : null, W = W0 && W0.playing ? W0 : null, M = lagoon.M;   // (in Play round Twinsen; editing, round where you look)
  let fx0, fz0; if (W) { fx0 = W.x; fz0 = W.z; } else {   // where the middle of the view meets the sea, at most 5000 out (looking level: 2500 ahead)
    const cp = camera.position, dv = lagoon.dv || (lagoon.dv = new THREE.Vector3()); camera.getWorldDirection(dv);
    let dd = dv.y < -0.02 ? (Y_SEA - cp.y) / dv.y : -1; const hl = Math.hypot(dv.x, dv.z) || 1; if (dd < 0) dd = 2500 / hl; dd = Math.min(dd, 5000 / hl);
    fx0 = cp.x + dv.x * dd; fz0 = cp.z + dv.z * dd; }
  const wet = (x, z) => { if (!M) return false; const i = Math.round((x - M.x0) / M.st), j = Math.round((z - M.z0) / M.st); if (i < 0 || j < 0 || i >= M.W || j >= M.H || M.m[j * M.W + i] < 0.6) return false; return lagoonBed(lagoon.C, x, z, lagoon.bommies, M) < Y_SEA - 160; };
  [...lagoon.schools, ...(lagoon.glow ? lagoon.glow.schools : [])].forEach(S0 => {
    if (isFinite(S0.cx) && Math.hypot(S0.cx - fx0, S0.cz - fz0) < LAG_FISH_R) return;
    S0.cx = NaN; if ((S0.retry = (S0.retry || 0) - dt) > 0) return; S0.retry = 0.5;   // (no water near him: look again in a while)
    for (let n = 0; n < 16; n++) { const a = Math.random() * 6.283, d = 900 + Math.random() * (LAG_FISH_R * 0.7), x = fx0 + Math.cos(a) * d, z = fz0 + Math.sin(a) * d;
      if (wet(x, z)) { S0.cx = x; S0.cz = z; S0.r = 400 + Math.random() * 700; break; } }
  });
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), Cg = lagoon.C, t = now / 1000, yAxis = new THREE.Vector3(0, 1, 0);
  const swim = (list, per, put) => list.forEach((S0, k) => {
    if (!isFinite(S0.cx)) { sc.setScalar(0); for (let f = 0; f < S0.fish.length; f++) put(k * per + f, m4.compose(ps.set(0, -1e5, 0), qt, sc), 0); return; }   // (none near him: hidden)
    S0.a += S0.sp * dt;
    const r = S0.r * (1 + 0.2 * Math.sin(t * 0.13 + S0.ph)), cx = S0.cx + Math.cos(S0.a) * r, cz = S0.cz + Math.sin(S0.a * 1.3 + S0.ph) * r * 0.7;
    const bed = lagoonBed(Cg, cx, cz, lagoon.bommies, lagoon.M), top = Y_SEA - 40, cy = Math.min(top, Math.max(bed + 70, Y_SEA - 130 - 45 * Math.sin(t * 0.2 + k)));   // just under the surface, where they're seen
    S0.at = [cx, cy, cz];
    const heading = Math.atan2(-Math.sin(S0.a) * S0.sp, Math.cos(S0.a * 1.3 + S0.ph) * 1.3 * S0.sp * 0.7);
    S0.fish.forEach(([fx, fy, fz, ph], f) => {
      const ox = fx * 260 + Math.sin(t * 0.9 + ph) * 40, oz = fz * 260 + Math.cos(t * 0.7 + ph) * 40, oy = fy * 35;
      ps.set(cx + ox, Math.min(top, cy + oy), cz + oz); qt.setFromAxisAngle(yAxis, heading + Math.sin(t * 1.5 + ph) * 0.25); sc.setScalar(S0.size * (0.8 + 0.3 * Math.abs(fx)));
      put(k * per + f, m4.compose(ps, qt, sc), ph);
    });
  });
  swim(lagoon.schools, lagoon.per || 14, (i, m) => F.setMatrixAt(i, m));
  F.instanceMatrix.needsUpdate = true;
  const G = lagoon.glow; if (G) {
    const hm = new THREE.Matrix4(), hs = new THREE.Matrix4().makeScale(1.9, 1.9, 1.9), c = new THREE.Color();
    for (const P of lagGlowU.p.value) P.w = 0;
    swim(G.schools, G.per, (i, m, ph) => {
      G.fish.setMatrixAt(i, m); G.halo.setMatrixAt(i, hm.multiplyMatrices(m, hs));
      const b = G.base[i], k = G.amp[i] * (0.78 + 0.22 * Math.sin(t * G.sp[i] + ph * 3.0));   // its own brightness, pulsing gently
      G.fish.setColorAt(i, c.setRGB(b[0] * k * 1.7, b[1] * k * 1.7, b[2] * k * 1.7)); G.halo.setColorAt(i, c.setRGB(b[0] * k, b[1] * k, b[2] * k));
    });
    G.fish.instanceMatrix.needsUpdate = G.halo.instanceMatrix.needsUpdate = true;
    // each school a faint light, as bright as its fish are just now
    for (let k = 0; k < 4; k++) { const S0 = G.schools[k], P = lagGlowU.p.value[k];
      if (!S0 || !isFinite(S0.cx) || !S0.at) { P.w = 0; continue; }
      let a = 0; for (let f = 0; f < G.per; f++) { const i = k * G.per + f; a += G.amp[i] * (0.78 + 0.22 * Math.sin(t * G.sp[i] + S0.fish[f][3] * 3.0)); }
      const b = G.base[k * G.per]; P.set(S0.at[0], S0.at[1], S0.at[2], 0.55 * a / G.per); lagGlowU.c.value[k].set(b[0], b[1], b[2]); } G.fish.instanceColor.needsUpdate = G.halo.instanceColor.needsUpdate = true;
  }
}
// the brush: drag on the sea to paint lagoon (Alt: rub out); a ring shows where and how big
var lagBrush = { on: false, mode: 'add', down: false, erase: false, last: null, ring: null, ray: new THREE.Raycaster() };
function lagSeaPoint(e) {
  const r = renderer.domElement.getBoundingClientRect(); lagBrush.ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 }, camera);
  const O = lagBrush.ray.ray.origin, D = lagBrush.ray.ray.direction; if (Math.abs(D.y) < 1e-5) return null; const t = (Y_SEA - O.y) / D.y; if (t <= 0) return null;
  return new THREE.Vector3(O.x + D.x * t, Y_SEA, O.z + D.z * t);
}
function lagDab(p, erase) {
  const isle = state.isleShown, M = lagMaskOf(isle), C = lagoonCfgOf(isle); if (!M || !p) return;
  const r = C.brush || 3000, ci = (p.x - M.x0) / M.st, cj = (p.z - M.z0) / M.st, rr = r / M.st;
  for (let j = Math.max(0, Math.floor(cj - rr)); j <= Math.min(M.H - 1, Math.ceil(cj + rr)); j++) for (let i = Math.max(0, Math.floor(ci - rr)); i <= Math.min(M.W - 1, Math.ceil(ci + rr)); i++) {
    const d = Math.hypot(i - ci, j - cj) / rr; if (d >= 1) continue; const w = (1 - d * d) ** 2 * (C.flow ?? 0.3), k = j * M.W + i;
    M.m[k] = erase ? Math.max(0, M.m[k] - w) : Math.min(1, M.m[k] + w);
  }
  lagoon.dirty = true; if (!erase) seaU.uLagoonOn.value = 1;
}
function lagBrushRing() {
  const want = lagBrush.on && state.mode === 'isle' && lagBrush.at;
  if (!want) { if (lagBrush.ring) lagBrush.ring.visible = false; return; }
  if (!lagBrush.ring) { const pts = []; for (let k = 0; k <= 64; k++) { const a = k / 64 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a))); }
    lagBrush.ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x7fe8ff, depthTest: false, transparent: true })); lagBrush.ring.renderOrder = 998; lagBrush.ring.frustumCulled = false; scene.add(lagBrush.ring); }
  const C = lagoonCfgOf(state.isleShown); lagBrush.ring.visible = true; lagBrush.ring.position.set(lagBrush.at.x, Y_SEA + 8, lagBrush.at.z); lagBrush.ring.scale.setScalar(C.brush || 3000);
  lagBrush.ring.material.color.set(lagBrush.erase ? 0xff8080 : 0x7fe8ff);
}
renderer.domElement.addEventListener('pointerdown', e => {
  if (!lagBrush.on || e.button !== 0 || state.mode !== 'isle' || !state.isleShown) return;
  const p = lagSeaPoint(e); if (!p) return; const C = lagoonCfgOf(state.isleShown); if (!C.on) { C.on = true; saveLagoon(); }
  const er = (lagBrush.mode === 'erase') !== e.altKey; lagBrush.down = true; lagBrush.erase = er; lagBrush.last = p; lagDab(p, er); controls.enabled = false; e.stopImmediatePropagation(); e.preventDefault();
}, true);
window.addEventListener('pointermove', e => {
  if (!lagBrush.on) return; const p = lagSeaPoint(e); lagBrush.at = p; if (!lagBrush.down) lagBrush.erase = (lagBrush.mode === 'erase') !== e.altKey; if (!lagBrush.down || !p) return;
  const C = lagoonCfgOf(state.isleShown), step = (C.brush || 3000) * 0.2, d = lagBrush.last ? p.distanceTo(lagBrush.last) : step;
  for (let k = 1, n = Math.floor(d / step); k <= n; k++) lagDab(lagBrush.last.clone().lerp(p, k / n), lagBrush.erase);
  if (d >= step) lagBrush.last = p;
});
window.addEventListener('pointerup', () => { if (!lagBrush.down) return; lagBrush.down = false; controls.enabled = true; lagUpload(); if (lagoon.mask) lagMaskSave(lagoon.mask); lagoon.ver++; });
function lagoonUi() {
  const isle = state.isleShown, C = isle && lagoonCfg[isle.name] ? lagoonCfg[isle.name] : LAG_DEF;
  if (!opt('lpLagoon')) return; opt('lpLagoon').checked = !!(isle && lagoonCfg[isle.name] && lagoonCfg[isle.name].on);
  opt('lpLagoonCol').value = C.col || '#4ddbcc';
  opt('lpLagoonPaint').classList.toggle('on', lagBrush.on && lagBrush.mode === 'add'); opt('lpLagoonErase').classList.toggle('on', lagBrush.on && lagBrush.mode === 'erase'); opt('lpLagoonView').checked = !!seaU.uLagoonView.value;
  for (const [id, k, f] of [['lpLagoonBrush', 'brush', v => Math.round(v)], ['lpLagoonDepth', 'depth', v => v], ['lpLagoonVis', 'vis', v => v], ['lpLagoonRim', 'rim', v => (+v).toFixed(2)], ['lpLagoonSurf', 'surf', v => (+v).toFixed(2)], ['lpLagoonTint', 'tint', v => (+v).toFixed(2)], ['lpLagoonFlow', 'flow', v => (+v).toFixed(2)], ['lpLagoonGlow', 'glow', v => (+v).toFixed(2)], ['lpLagoonCoral', 'coral', v => (+v).toFixed(1)], ['lpLagoonFish', 'fish', v => (+v).toFixed(1)], ['lpLagoonDiff', 'diff', v => (+v).toFixed(2)]]) { opt(id).value = C[k] ?? LAG_DEF[k]; opt(id + 'V').textContent = f(C[k] ?? LAG_DEF[k]); }
}
{ const ch = f => { const isle = state.isleShown; if (!isle) return; f(lagoonCfgOf(isle)); saveLagoon(); lagoonUi(); };
  opt('lpLagoon').addEventListener('change', e => ch(C => { C.on = e.target.checked; }));
  const brushMode = mode => { lagBrush.on = !(lagBrush.on && lagBrush.mode === mode); lagBrush.mode = mode; if (!lagBrush.on) lagBrush.at = null; lagoonUi();
    status(!lagBrush.on ? 'Stopped painting.' : mode === 'add' ? 'Painting lagoon: drag on the sea (Alt+drag rubs out). Click Paint again to stop.' : 'Rubbing out lagoon: drag on the sea (Alt+drag paints). Click Rub out again to stop.'); };
  opt('lpLagoonPaint').addEventListener('click', () => brushMode('add'));
  opt('lpLagoonErase').addEventListener('click', () => brushMode('erase'));
  opt('lpLagoonView').addEventListener('change', e => { seaU.uLagoonView.value = e.target.checked ? 1 : 0; });
  // the shores' shallows at once: lagoon along every shore, tapering out to sea as far as the brush's size
  opt('lpLagoonShore').addEventListener('click', () => {
    const isle = state.isleShown, M = isle && lagMaskOf(isle), t = seaU.uSeaMap.value; if (!M) return;
    if (!t.image || t.image.width !== M.W || t.image.height !== M.H) { status('Switch on Enhanced (or the lagoon) first: the shore map isn\'t built yet.', true); return; }
    const C = lagoonCfgOf(isle), Wd = Math.max(300, C.brush || 3000), d = t.image.data; let n = 0;
    for (let i = 0; i < M.m.length; i++) { const sd = d[i * 4]; if (sd < -60 || sd > Wd) continue; const v = Math.pow(1 - Math.max(0, sd) / Wd, 1.5); if (v > M.m[i]) { M.m[i] = v; n++; } }
    C.on = true; saveLagoon(); lagMaskSave(M); lagUpload(); seaU.uLagoonOn.value = 1; lagoon.ver++; lagoonUi(); status(`Lagoon along the shores, ${Math.round(Wd)} out (the brush's size): ${n} spots. Paint and rub out on top.`);
  });
  opt('lpLagoonCol').addEventListener('input', e => { const h = e.target.value; seaU.uLagoonCol.value.set(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)); });
  opt('lpLagoonCol').addEventListener('change', e => ch(C => { C.col = e.target.value; }));
  opt('lpLagoonClear').addEventListener('click', () => { const isle = state.isleShown, M = isle && lagMaskOf(isle); if (!M) return; M.m.fill(0); lagMaskSave(M); lagUpload(); seaU.uLagoonOn.value = 0; lagoon.ver++; status('Lagoon rubbed out on this island.'); });
  for (const [id, k] of [['lpLagoonBrush', 'brush'], ['lpLagoonDepth', 'depth'], ['lpLagoonVis', 'vis'], ['lpLagoonRim', 'rim'], ['lpLagoonSurf', 'surf'], ['lpLagoonTint', 'tint'], ['lpLagoonFlow', 'flow'], ['lpLagoonGlow', 'glow'], ['lpLagoonCoral', 'coral'], ['lpLagoonFish', 'fish'], ['lpLagoonDiff', 'diff']]) {
    opt(id).addEventListener('change', e => ch(C => { C[k] = +e.target.value; }));
    opt(id).addEventListener('input', e => { opt(id + 'V').textContent = k === 'rim' || k === 'surf' || k === 'tint' || k === 'flow' || k === 'glow' || k === 'diff' ? (+e.target.value).toFixed(2) : k === 'coral' || k === 'fish' ? (+e.target.value).toFixed(1) : e.target.value; if (k === 'brush') { const isle = state.isleShown; if (isle) lagoonCfgOf(isle).brush = +e.target.value; } if (k === 'tint') seaU.uLagoonTint.value = +e.target.value; if (k === 'diff') lagDiffU.value = +e.target.value; if (k === 'glow') seaU.uLagoonGlow.value = +e.target.value; if (k === 'flow') { const isle = state.isleShown; if (isle) lagoonCfgOf(isle).flow = +e.target.value; } if (k === 'surf') seaU.uLagoonSurf.value = +e.target.value; if (k === 'vis') seaU.uLagoonVis.value = +e.target.value; });
  }
}
window.lba2 = { animEdit, encodeAnim, animSet, work, markDirty, undoOrder, undoNext, flushPendingEdits, dropEmptySections, secRemove, secRestore, keepOnGround, settingsAll, exportGameFiles, shoreDiagonalsAround, groundCopy, groundPasteAt, GCLIP, stampsLoad, grassEdgesAround, grassEdgeSquare, sqClass, paintKindSquare, groundKinds, newSectionAt, landBrushOn, isleAddSection, squareLook, snapSection, rebox, isleBody, renumber, cloneDecor, isleHist, sectionAt, buildIsleObjects, refreshCharacters, setUndo, settingsSnap, isleUndo, lightning, bodyFix, kitKeepModel, kitSave, trayAdd, skyU, artCfg, applyArt, lagMaskOf, lagBrush, lagDab, lagUpload, sendell, sendellCfg, sendellToggle, sendellFrame, sendellAim, playCycleWorld, lagoon, lagoonCfg, lagoonBuild, lagoonQ, lagoonBed, lagoonUi, headEd, headOpen, headBuild, entryOriginal, headSwap, encodeBody, headBone, headSwapFrom, commitModel, eyeMouse, eyeMouseAim, eyeDataFor, eyeTick, eyeRole, measureFrames, prof, sandFrame, sandCfg, sandU, trail, trailStamp, trailFollow, trailClear, sandSoundsOf, sandSyncUi, buildEyes, findEyeFaces, eyeEd, eyeOpen, eyeApply, eyeRigs, saveEyeRigs, u8b64, b64u8, eyeHash, EYE_STYLES, setModelEdit, modelEdit, ovalEyes, heroThrowDemo, saveLooks, rayOf, rayBeams, motion, motionCfg, heroMotionGroups, saveLights, spinFrame, grassAO, grassBakeAO, commitModelEdit, ssao, ssaoPass, shadeWatch: () => shadeWatch, bakeGroundShade, bakeSelfAO, selfAOFrame, emitters: () => emitters, EMITTER_KINDS, emitterAdd, emitterSelect, fineAO: () => fineAO, bakeFineAO, heroSpot: () => heroSpot, medallionModel, pageHD, sway, swayPrep, isleObjUniforms, trample, grassCfg, grass, grassU, buildGrass, photo, setPhoto, photoOverlays, projectHolds, actorTwin, hideActorTwins, ctxShow, ctxActorOpen, actorMenuAct, diskBoot, diskProj, diskSave, seaU, project, projectGather, projectWrite, projectOpenText, journal, journalTick, journalOffer, journalSnap, journalRestore, journalOp, beaconSetFor, toggleBeacons, beaconMeshes, RAG, roomActorLayer, isoProject, brickBake, brickInfo, blockBakeCtx, roomField, bakeSmooth, roomBrick, boxFace, magicShock, actorHit, actorTestHit, playActorAtRay, actorDie, deathCfg, ragFrame, starsLive: () => stars, magicWispBurst, magicWisps, parseHqr, hqrEntryData, parseBody, lzDecode, lzEncode, buildHqr, selfTest, state, addArchive, select, texAnim, parseAnim, poseBody, animGroupsAt, player, setAnim, tickAnim,
  parseIsland, buildTerrainGeometry, selectIsland, isleLayers, betaMatrix, camera, controls,
  parseBkg, parseRoomGrid, roomLibrary, roomBrick, renderRoom, showRoom, isoView, parseScene, loadScenes, actorModel, drawRoom, decodeRawSprite, actorSprite,
  roomEdit, applyEdit, undoRedo, setTool, roomTarget, editClick, blockCells, blockInstance, encodeRoomGrid, encodeColumn, rebuildHqr, buildEditedBkg,
  roomBrickNeeds, brickMaskSize, lzInPlaceSafe, changedRooms, cellIndex, blockPicture,
  readScript, sceneScripts, checkAllScripts, scriptLines, gameText, showScripts, scriptView, renderScripts,
  isleEdit, setIsleTool, decorBox, groundHeight, vertexSections, encodeDecors, buildEditedIle, sculptDab, addDecorAt, isleUndo, nudgeSelected, selectDecor, placeDecor, commitIsleEdit,
  paintDab, pickLook, paintWord, lookWord, txdIndex, lightFitOf, slopeLight, relightSection, relightArea, rebuildSectionMesh,
  sceneEdit, writeScene, actorRefs, removeActorFrom, duplicateActorIn, sceneChange, sceneUndo, selectSceneThing, buildEditedScenes, nudgeSceneSel,
  zoneEdit, zoneRefs, removeZoneFrom, selectZone, newZone, nudgeZone, deleteZone, duplicateZone,
  scriptToText, assembleScript, editableText, applyScriptText, scriptPatches, relinkInto, setScriptEdit,
  textFile, encodeTextFile, buildEditedText, openDialogue, setDialText, addDialText, dialEdit, dialUndo, findInGame, openScenePlace,
  modelEdit, moveBodyPoints, commitModel, modelUndo, setModelEdit, refreshModel, changedModels, saveModels,
  uniqObjs, recKey, makeUnique, shareToAll, shareAgain, decorKey, secOfDecor, scopeObj, selRK,
  lightCfg, lampCfg, lampPow, isleGizmo, gizmoPivot, isleGizmoFrame, lightBase, keepOrbitAhead, setLook, lightIcons, lightIconAt, grabLight, lightSelOf, objEdit, enterObjEdit, exitObjEdit, selectLayer, setPicked, togglePicked, objLayers, objPieces, makeModelUnique, discardObjEdit, revertObjEdit, updateEditPanel, editHit, setHover, oblOriginal, islandModelSrc, startObjEdit, bodyParts, encodeBody, detachParts, flickAt, flickSeed, roomLamps, get roomLampSel() { return roomLampSel; }, roomLampPick, updateRoomLampUi, paintLampGlow, roomView, roomFx, syncRoomFx, roomLightSwap, roomFlickPaint, roomCtxOpen, roomMenuAct, lampFlameSpot, get roomProf() { return roomProf; }, roomObjectCells, roomMoveStart, roomMoveStep, roomMoveEnd, roomLightAt, roomActorLightFn, roomRecolor, recolorLut, recolorOpen, recolorSource, toOklab, roomLooks, roomLook, roomLookEnter, lampDefaults, roomHiBuild, paintRoomHighlights, roomGlowBuild, roomGlowColour, lampSpots, roomFree, lampMove, get roomLightCfg() { return roomLightCfg; }, lightVals, brickIsThing, litSphereGeo, msel, grpCfg, grpLive, isleGroups, groupsResolve, mselSet, mselToggle, mselGroup, mselUngroup, mselCopy, mselPaste, mselDelete, mselNudge, mselApply, mselSnap, pickGroup, mselMulti, mselCenter, freeListOf, mselClick, mselClear, mselBar, keysFollow, keysSnapshot, get keySnapSize() { return keySnap.size; }, get multiClip() { return multiClip; }, skyU, isleShade, bakeGroundShade, scheduleGroundShade, buildHeightMap, copyTextures, pageNow, pageUsed, pageSource, palMap, texFaces, freeRect, trayPartBytes, applyPagePatches, magnetStart, magnetAdjust, magnetEnd, magnetGuide, deletePicked, gz, matCopy, matPaste, matCopyObject, matPasteObject, get matClip() { return matClip; }, kitMatTarget, kitPartMaterial, kitGlow, kitMatSet, kitCarryLooks, placeMatBox, editPreview, objBadges, updateBadges, copyBodyToTray, currentPose, editKey, selOfEdited, editPickLight, updateMeLights, ctxEditOpen, editMenuAct, emitFrame, lookFrame, setPicked, editHit, extractBody, flattenBody, barBody, extraMeshes, partQuat, tilted, trayAdd, copyToTray, renderTray, trayStartPlacing, trayStopPlacing, trayPlaceClick, barStart, barClick, barStop, surfacePoint, addKitPart, kitById, kitPlaced, kitDragStart, kitDragMove, kitDragEnd, kitTarget, modelLookKey, meMatTarget, updateMeMat, glowPolys, ctxOpen, ctxClose, ctxm, play, playStart, playStop, playStep, playKeys, heroAnim, heroBodyNum, groundWord, standable, supportAt, heroTryMove, sfx, sfxPlay, file3dActions, heroAnimRec, sfxBuf, imaWav, playTalk, dialogNext, playActorsFrame, playSceneOf, musicName, gameCamCut, footSound, actorLines, zoneLines, omItems, omRender, omPick, scenePick, lightFocused, pickLightSel, updateInspector, worldApply, worldApplyId, worldSnap, WORLD_PRESETS, worldUi, renderWorldMenu, dirtyFiles, editorHidden, applyHidden, emitFrame, emitView, addGlowFace, addFreeLight, setLightAdding, lightName, selKey, collectLights, lightsAll: () => lightsAll, selRecord, setIsleTool, scaleBodyPoints, scaleStep, setGizmoMode, openModelPick, modelThumbs, mThumbs, startAdding, placeIslePanel, ipPos, kitAddAt, kitEdit, kitStore, putInKit, openKit, closeKit, writeKit, mergeKitModel, kitStartPlacing, kitClick, kitPaste, kitCopy, kitGround, kitNudge, editKitPart, addKitPart, restoreKitState, kitState, buildKitLayer, renderKitLib, deleteKit, exportKits, importKits, kitTarget, kitPartGroup, kitToWorld, kitKey, updateKitPanel, kitHash, rebuildHqr, packEntry, placeBodyPoints, partNudge, saveObl, objEditClick, refreshIsleModel, partPivot, objLook, lookEdit, lookState, copySelected, pasteAtMouse, moveCfg, wasd, wasdFrame, actorGroups, actorKey, thingLight, thingOf, showLpTab, updateLookBlock, lookFrame, glowNow, removeSelLight, updateLightSel, saveLampDefs, artCfg, applyArt, rimU, contactFrame, openGameFolder, lightEdit, editLightClick, decorLight, atmo, lampGlow, lampShadow, puddle, renderPuddleReflection, rainCfg, rainMesh, rainFrame, paintIso, glowSpot, lampSpot, isleLampFrame, isleEdit, setSkyPreset, atmoFrame, cyclePreset, clockLight, applyCycle, gradeColour, skyDome, enhU, renderShadowMap, updateLightPanel, terrainNormals, sunVector, renderer, scene, roomLight, relightRoom, roomShapeH, drawRoom, isoView, showRoom };
setMode('body');
renderFileList();

