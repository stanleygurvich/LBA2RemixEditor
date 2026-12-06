/* --- Grass (Enhanced, islands): tufts of a few blades on the green of the ground's texture. One tuft shape drawn many
   times (instanced), in patches of 8 × 8 squares; only the patches near the view are drawn, and the tufts thin out and
   shrink toward the far edge. Each blade is lit by the ground's own shader with the ground's texel, light and slope at
   its root (sun, shadows, lamps, fog, the palette), darker at the root and lighter at the tip; the wind sways the tips.
   Grass casts no shadow, makes no puddle and stays out of the mirrors. Settings: the Look panel's Grass tab
   (localStorage lba2.grass). --- */
const grassCfg = { on: true, density: 0.6, height: 1, wind: 0.6, far: 24000, shade: 0.5, spring: 2.5, blade: 1, sway: 1, patch: 0.4, wvar: 0.4, lc: 1, ao: 0.8 };
try { const j = JSON.parse(localStorage.getItem('lba2.grass') || 'null'); if (j && typeof j === 'object') for (const k of Object.keys(grassCfg)) if (typeof j[k] === typeof grassCfg[k]) grassCfg[k] = j[k]; } catch { }
const saveGrass = () => { try { localStorage.setItem('lba2.grass', JSON.stringify(grassCfg)); } catch { } };
const GRASS_PER_TRI = 9;   // tufts per ground triangle at full density (the density setting thins them in the shader)
const grassU = { uGrassAO: { value: 0.8 }, uGrassTime: { value: 0 }, uGrassH: { value: 150 }, uGrassW: { value: 80 }, uGrassFar: { value: 24000 }, uGrassDens: { value: 0.6 }, uGrassWind: { value: 0.6 }, uGrassShade: { value: 2.5 }, uGrassPushN: { value: 0 }, uGrassPush: { value: Array.from({ length: 32 }, () => new THREE.Vector4()) }, uGrassBlade: { value: 1 }, uGrassPatch: { value: 0.4 }, uGrassWVar: { value: 0.4 }, uGrassLC: { value: 1 }, uTrample: { value: null }, uTrampleRect: { value: new THREE.Vector4(0, 0, 1, 1 / 512) } };
const grass = { key: '', want: '', wantAt: 0, root: null, mat: null, tuft: null, total: 0, shown: 0, patches: 0 };
const grassVert = /* glsl */`
  attribute float aH; attribute vec2 aC; attribute float aB; attribute vec3 aBN; attribute float aTall; attribute vec3 aRoot; attribute vec2 aUV; attribute float aLight; attribute vec4 aInfo; attribute vec3 aN; attribute float aSeed;
  uniform float uGrassTime, uGrassH, uGrassW, uGrassFar, uGrassDens, uGrassWind, uGrassShade, uGrassBlade, uGrassPatch, uGrassWVar, uGrassLC;
  attribute float aGAO; varying float vGAO;   // the tuft's own spot, how shut in (baked: walls, benches, trees, hollows round it)
  float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  uniform sampler2D uTrample; uniform vec4 uTrampleRect;   // how trodden the grass is round the view: x, z of its corner, its size, 1 / texels
  varying vec2 vUV; varying float vLight; varying float vDist; flat varying vec4 vInfo; flat varying vec3 vMark; varying vec3 vWorldPos; varying vec3 vWorldN; varying float vGrassShade;
  void main() {
    float s = aSeed, a = s * 6.2831853, c = cos(a), sn = sin(a);
    float d = distance(cameraPosition, aRoot);
    float keep = uGrassDens * (1.0 - smoothstep(uGrassFar * 0.55, uGrassFar, d));   // fewer toward the far edge
    float grow = step(fract(s * 37.17), keep) * (1.0 - smoothstep(uGrassFar * 0.8, uGrassFar, d));
    float hr = fract(s * 7.31), hs = uGrassH * aTall * (hr < 0.5 ? 0.35 + hr * 0.5 : 0.75 + (hr - 0.5) * 1.1) * grow;   // half the tufts short, half medium to tall
    float pn = gNoise(aRoot.xz / 1000.0) * 0.65 + gNoise(aRoot.xz / 380.0 + 13.1) * 0.35;   // patches: some areas grow taller (none shorter)
    hs *= 1.0 + uGrassPatch * 1.6 * smoothstep(0.4, 0.85, pn);
    float wb = fract(sin((aB + 1.0) * 91.17 + s * 47.31) * 43758.5453);   // each blade its own width round the setting
    vec3 bp = position; bp.xz = aC + (position.xz - aC) * uGrassBlade * max(1.0 + uGrassWVar * (wb - 0.5) * 1.8, 0.15);   // the blade's root wider or narrower round its middle
    vec3 lp = vec3(bp.x * c - bp.z * sn, bp.y, bp.x * sn + bp.z * c) * vec3(uGrassW * grow, hs, uGrassW * grow);
    // the wind: a slow swell across the island and a quicker flutter, bending the tips
    float w = sin(uGrassTime * 1.3 + dot(aRoot.xz, vec2(0.00085, 0.0006)) + s * 2.0) * 0.7 + sin(uGrassTime * 3.7 + aRoot.x * 0.004 + s * 9.0) * 0.3;
    lp.xz += vec2(0.8, 0.6) * w * uGrassWind * hs * 0.45 * aH * aH;
    // trodden: pressed down as much as the trample map says, bowed down its slope (away from where the feet are or were);
    // the map fades, so a trail stands up again slowly
    vec2 tuv = (aRoot.xz - uTrampleRect.xy) / uTrampleRect.z;
    if (tuv.x > 0.0 && tuv.y > 0.0 && tuv.x < 1.0 && tuv.y < 1.0) {
      float t0 = texture(uTrample, tuv).r;
      if (t0 > 0.004) {
        float e = uTrampleRect.w * 1.5;
        vec2 g = vec2(texture(uTrample, tuv + vec2(e, 0.0)).r - texture(uTrample, tuv - vec2(e, 0.0)).r, texture(uTrample, tuv + vec2(0.0, e)).r - texture(uTrample, tuv - vec2(0.0, e)).r);
        // each blade gives its own way: some hardly at all, most some, a few right down; each falls partly its own way,
        // not all straight out from the feet
        float bs = fract(sin((aB + 1.0) * 12.9898 + s * 78.233) * 43758.5453);
        float give = bs < 0.3 ? 0.1 + bs * 0.6 : 0.45 + 0.55 * fract(bs * 7.13);
        float gl = length(g), press = smoothstep(0.0, 1.0, t0) * give;
        float ra = bs * 40.0 + s * 6.2831853; vec2 own = vec2(cos(ra), sin(ra));
        vec2 dir = gl > 1e-4 ? -g / gl : own; dir = normalize(dir * 0.6 + own * 0.4 + vec2(1e-4));
        lp.xz += dir * hs * 0.8 * aH * min(press * 1.5, 1.0);
        lp.y *= 1.0 - 0.55 * press;
      }
    }
    vec3 wp = (modelMatrix * vec4(aRoot + lp, 1.0)).xyz;
    vec4 mv = viewMatrix * vec4(wp, 1.0);
    // lit partly by the blade's own facing (turned toward the view, as a thin blade shows its lit side), more toward its tip:
    // blades turned to a light brighten, the rest stay darker, so a lit patch of grass is not one flat colour
    vec3 bn = normalize(vec3(aBN.x * c - aBN.z * sn, aBN.y, aBN.x * sn + aBN.z * c));
    if (dot(bn.xz, (cameraPosition - wp).xz) < 0.0) bn.xz = -bn.xz;
    vWorldPos = wp; vWorldN = normalize(mix(aN, bn, clamp((0.2 + 0.35 * aH) * uGrassLC, 0.0, 0.95))); vUV = aUV; vLight = aLight; vInfo = aInfo; vMark = vec3(0.0); vDist = -mv.z;
    vGAO = aGAO * (1.0 - 0.6 * clamp(aH, 0.0, 1.0));   // most at the root, less up the blade
    vGrassShade = (aH - 0.45) * uGrassShade + (fract(s * 3.31) - 0.5) * uGrassShade * 0.5;   // darker at the root, lighter at the tip
    gl_Position = projectionMatrix * mv;
  }`;
function grassFragment() {
  let f = groundFrag; const swap = (a, b) => { if (f.split(a).length !== 2) throw new Error('grass shader: ' + a); f = f.replace(a, b); };
  swap('  void main() {', '  varying float vGrassShade; varying float vGAO; uniform float uGrassAO;\n  void main() {');
  swap('float ssA = ssaoAt();', 'float ssA = ssaoAt() * (1.0 - uGrassAO * clamp(vGAO, 0.0, 1.0));');
  swap('fl = ditherLine(L); lt = float(fl);', 'L += vGrassShade; fl = ditherLine(L); lt = float(fl);');
  swap('float puddle = smoothstep(0.93, 0.995, n.y)', 'float puddle = 0.0 * smoothstep(0.93, 0.995, n.y)');   // no puddles on a blade
  if (f.split('texelFetch(uGlint, ').length < 2) throw new Error('grass shader: glint');
  f = f.split('texelFetch(uGlint, ').join('noGlint(');   // no sea glints on a blade either (one texture unit fewer: room for the AO)
  f = f.split('texture(uTrail, ').join('noTrail(');   // nor the sand's trail map (declared before the sand's code uses it)
  swap('  // sand: grain, ripples,', '  vec4 noTrail(vec2 b) { return vec4(0.0); }\n  // sand: grain, ripples,');
  swap('  void main() {', '  vec4 noGlint(ivec2 a, int b) { return vec4(0.0); }\n  void main() {');
  return f;
}
function grassTuft() {   // five blades of one triangle each, in a tuft one unit wide and one high (scaled in the shader)
  let r = 12345; const rnd = () => ((r = Math.imul(r ^ (r >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const pos = [], h = [], cen = [], bi = [], bn = [];
  for (let b = 0; b < 5; b++) {
    const ra = Math.sqrt(rnd()) * 0.5, ta = rnd() * Math.PI * 2, bx = Math.cos(ta) * ra, bz = Math.sin(ta) * ra;
    const fa = rnd() * Math.PI, px = Math.cos(fa), pz = Math.sin(fa), w = 0.06 + rnd() * 0.05, hf = 0.6 + rnd() * 0.4, fnx = -pz, fnz = px;   // the blade faces across its root line
    // one bend: a lower part, then the upper part leaning further over (the lean grows with the square of the height)
    const la = rnd() * Math.PI * 2, lean = 0.25 + rnd() * 0.35, lx = Math.cos(la), lz = Math.sin(la), hm = hf * 0.5, wm = w * 0.7;
    const mx = bx + lx * lean * 0.25, mz = bz + lz * lean * 0.25, tx = bx + lx * lean, tz = bz + lz * lean;
    const B0 = [bx - px * w, 0, bz - pz * w], B1 = [bx + px * w, 0, bz + pz * w], M0 = [mx - px * wm, hm, mz - pz * wm], M1 = [mx + px * wm, hm, mz + pz * wm], Tp = [tx, hf * 0.92, tz];
    for (const [v, hh, c] of [[B0, 0, [bx, bz]], [B1, 0, [bx, bz]], [M1, hm, [mx, mz]], [B0, 0, [bx, bz]], [M1, hm, [mx, mz]], [M0, hm, [mx, mz]], [M0, hm, [mx, mz]], [M1, hm, [mx, mz]], [Tp, hf * 0.92, [tx, tz]]]) { pos.push(...v); h.push(hh); cen.push(...c); bi.push(b); bn.push(fnx, 0.25, fnz); }
  }
  return { pos: new THREE.Float32BufferAttribute(pos, 3), h: new THREE.Float32BufferAttribute(h, 1), c: new THREE.Float32BufferAttribute(cen, 2), b: new THREE.Float32BufferAttribute(bi, 1), n: new THREE.Float32BufferAttribute(bn, 3) };
}
function grassDrop() { if (grass.root) { grass.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); if (grass.root.parent) grass.root.parent.remove(grass.root); grass.root = null; } grass.total = 0; grass.patches = 0; }
function buildGrass(isle) {
  grassDrop();
  const P = isle.parsed, pal = isle.colours && isle.colours.pal, tex = isleTex.ground.image && isleTex.ground.image.data;
  if (!P || !pal || !tex || tex.length < 65536) return;
  if (!grass.mat) {
    grass.mat = new THREE.ShaderMaterial({ uniforms: { ...groundUniforms, ...grassU }, vertexShader: grassVert, fragmentShader: grassFragment(), glslVersion: THREE.GLSL3, side: THREE.DoubleSide });
    grass.tuft = grassTuft();
  }
  // green: a palette colour clearly greener than red and blue (the grass painted into the ground's texture)
  const green = new Uint8Array(256);
  for (let i = 0; i < 256; i++) { const r = pal[i * 3], g = pal[i * 3 + 1], b = pal[i * 3 + 2]; green[i] = g > r + 6 && g > b + 4 && g > 20 ? 1 : 0; }
  // no grass inside what stands on the ground (its box, a little wider)
  const cell = 4096, boxes = new Map(), bx = new THREE.Box3();
  if (isleEdit.groupOf) for (const g of isleEdit.groupOf.values()) {
    if (!g.visible) continue; bx.setFromObject(g); if (!isFinite(bx.min.x)) continue;
    const b = [bx.min.x - 40, bx.min.z - 40, bx.max.x + 40, bx.max.z + 40, bx.min.y, bx.max.y];
    for (let cz = Math.floor(b[1] / cell); cz <= Math.floor(b[3] / cell); cz++) for (let cx = Math.floor(b[0] / cell); cx <= Math.floor(b[2] / cell); cx++) { const k = cz * 4096 + cx; if (!boxes.has(k)) boxes.set(k, []); boxes.get(k).push(b); }
  }
  const covered = (x, y, z) => { const L = boxes.get(Math.floor(z / cell) * 4096 + Math.floor(x / cell)); if (L) for (const b of L) if (x > b[0] && x < b[2] && z > b[1] && z < b[3] && y > b[4] - 300 && y < b[5]) return true; return false; };
  let r = 0; for (const ch of isle.name) r = Math.imul(r ^ ch.charCodeAt(0), 16777619) | 0;
  const rnd = () => ((r = Math.imul(r ^ (r >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const patches = new Map(), cells = new Map(), CELL = 256;
  const count = (x, z, green, n) => { const k = Math.floor(z / CELL) * 65536 + Math.floor(x / CELL); let c = cells.get(k); if (!c) cells.set(k, c = [0, 0]); c[0] += green; c[1] += n; };
  for (const sec of P.sections) {
    const { grd, txd, y, lum } = sec, ox = sec.cx * SECTION, oz = sec.cz * SECTION, N = terrainNormals(sec, P);
    const lit = k => Math.max((lum[k] & 15) * 256 - 255, 0) / 256;
    for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {
      const k0 = z * 65 + x, k1 = k0 + 65, k2 = k0 + 66, k3 = k0 + 1, w0 = grd[(z * 64 + x) * 2], w1 = grd[(z * 64 + x) * 2 + 1];
      const halves = (w0 >>> 16) & 1 ? [[w0, [k3, k0, k1]], [w1, [k1, k2, k3]]] : [[w0, [k0, k1, k2]], [w1, [k2, k3, k0]]];
      const pk = Math.floor((sec.cz * 64 + z) / 8) * 1024 + Math.floor((sec.cx * 64 + x) / 8);
      for (const [w, ks] of halves) {
        const bare = () => count(ox + ((ks[0] % 65) + (ks[1] % 65) + (ks[2] % 65)) / 3 * SQUARE, oz + (Math.floor(ks[0] / 65) + Math.floor(ks[1] / 65) + Math.floor(ks[2] / 65)) / 3 * SQUARE, 0, GRASS_PER_TRI);
        const tm = (w >>> 4) & 3; if (!tm || ((w >>> 12) & 15)) { bare(); continue; }   // textured, plain ground (no water, lava…)
        const ny = (N[ks[0] * 3 + 1] + N[ks[1] * 3 + 1] + N[ks[2] * 3 + 1]) / 3; if (ny < 0.8) { bare(); continue; }   // not on steep slopes
        const t = (w >>> 19) * 6, V = ks.map((k, j) => [ox + (k % 65) * SQUARE, y[k], oz + Math.floor(k / 65) * SQUARE, (txd[t + j * 2] || 0) / 256, (txd[t + j * 2 + 1] || 0) / 256, lit(k), N[k * 3], N[k * 3 + 1], N[k * 3 + 2]]);
        const L = ks.map(k => Math.max((lum[k] & 15) * 256 - 255, 0)), flat = ((L[0] + L[1] + L[2]) * 21845) >>> 24;
        for (let n = 0; n < GRASS_PER_TRI; n++) {
          let a = rnd(), b = rnd(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const c = 1 - a - b;
          const at = i => V[0][i] * c + V[1][i] * a + V[2][i] * b;
          const u = Math.floor(at(3)) & 255, v = Math.floor(at(4)) & 255, px = at(0), py = at(1), pz = at(2);
          const ok = !!green[tex[v * 256 + u]] && !covered(px, py, pz); count(px, pz, ok ? 1 : 0, 1); if (!ok) continue;
          let A = patches.get(pk); if (!A) patches.set(pk, A = { root: [], uv: [], light: [], info: [], n: [], seed: [] });
          A.root.push(px, py, pz); A.uv.push(at(3), at(4)); A.light.push(at(5)); A.info.push(w & 15, tm, (w >>> 6) & 3, flat); A.n.push(at(6), at(7), at(8)); A.seed.push(rnd());
        }
      }
    }
  }
  const root = new THREE.Group(); root.name = 'grass';
  for (const [pk, A] of patches) {
    const n = A.seed.length; if (!n) continue;
    // shorter toward the edge of the green (bare ground, a path, the water, a wall): the share of grass round it
    const tall = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(A.root[i * 3] / CELL), cz = Math.floor(A.root[i * 3 + 2] / CELL); let gr = 0, all = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const c = cells.get((cz + dz) * 65536 + cx + dx); if (c) { gr += c[0]; all += c[1]; } }
      const r = all ? gr / all : 0, e = Math.min(Math.max((r - 0.3) / 0.6, 0), 1);
      tall[i] = 0.3 + 0.7 * e * e * (3 - 2 * e);
    }
    const g = new THREE.InstancedBufferGeometry(); g.instanceCount = n;
    g.setAttribute('aTall', new THREE.InstancedBufferAttribute(tall, 1)); g.setAttribute('aGAO', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    g.setAttribute('position', grass.tuft.pos); g.setAttribute('aH', grass.tuft.h); g.setAttribute('aC', grass.tuft.c); g.setAttribute('aB', grass.tuft.b); g.setAttribute('aBN', grass.tuft.n);
    g.setAttribute('aRoot', new THREE.InstancedBufferAttribute(new Float32Array(A.root), 3)); g.setAttribute('aUV', new THREE.InstancedBufferAttribute(new Float32Array(A.uv), 2));
    g.setAttribute('aLight', new THREE.InstancedBufferAttribute(new Float32Array(A.light), 1)); g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(A.info), 4));
    g.setAttribute('aN', new THREE.InstancedBufferAttribute(new Float32Array(A.n), 3)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(A.seed), 1));
    let ys = 0; for (let i = 1; i < A.root.length; i += 3) ys += A.root[i];
    const ctr = new THREE.Vector3(((pk % 1024) * 8 + 4) * SQUARE, ys / n, (Math.floor(pk / 1024) * 8 + 4) * SQUARE);
    g.boundingSphere = new THREE.Sphere(ctr, 8 * SQUARE * 0.75 + 1500);
    const m = new THREE.Mesh(g, grass.mat); m.userData.grassAt = ctr; m.userData.grassN = n; root.add(m);
    grass.total += n; grass.patches++;
  }
  islandRoot.add(root); grass.root = root;
  grassAOSchedule(50);
}
