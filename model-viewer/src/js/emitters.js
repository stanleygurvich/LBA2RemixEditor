/* --- Emitters: living particle fields placed on an island. An emitter is a field (a disc of radius r on the ground, its
   particles from lo to lo + h above the ground under them) of one kind; the kind says how its particles look and behave
   and which settings it has (EMITTER_KINDS: defaults, params for the panel, init and step per particle). The first kind:
   fireflies, wandering slowly, blinking, drifting away from Twinsen when he passes and back into their field after.
   Kept per island in lba2.emitters (so in the project). Right-click the ground: Add → Fireflies; right-click an
   emitter's marker (while editing): settings, move, duplicate, delete. --- */
const EMITTER_KINDS = {
  fireflies: {
    name: 'Fireflies', icon: '✦',
    defaults: { r: 1400, lo: 120, h: 900, count: 40, speed: 1, wander: 1, shy: 1, size: 1, bright: 1, blink: 1, day: 0.12, col: [1, 0.86, 0.4] },
    // [key, label, min, max, step, kind of value ('u' units, '%' percent, 'n' a number), tip]
    params: [
      ['r', 'Size', 200, 8000, 50, 'u', 'How wide the field is (its radius): they wander inside it'],
      ['lo', 'Lowest', 0, 2000, 10, 'u', 'How low they fly over the ground'],
      ['h', 'Height', 50, 4000, 50, 'u', 'How far up from there they spread'],
      ['count', 'Fireflies', 1, 300, 1, 'n', 'How many'],
      ['speed', 'Speed', 0.1, 4, 0.05, '%', 'How fast they drift'],
      ['wander', 'Wander', 0, 4, 0.05, '%', 'How often they turn a new way (0: straight lines)'],
      ['shy', 'Shy of Twinsen', 0, 3, 0.05, '%', 'How far and how fast they drift away when Twinsen comes by (0: they don\'t mind him)'],
      ['size', 'Glow size', 0.2, 4, 0.05, '%', 'How big each glow is'],
      ['bright', 'Brightness', 0, 3, 0.05, '%', 'How bright they glow'],
      ['blink', 'Blink', 0, 4, 0.05, '%', 'How often they flash (0: a steady glow)'],
      ['day', 'By day', 0, 1, 0.01, '%', 'How much they show in daylight (they glow fully at night)'],
    ],
    init(E, F, i, rnd, at) {   // a fly somewhere in the field
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * E.r * 0.9, x = E.x + Math.cos(a) * d, z = E.z + Math.sin(a) * d, g = at(x, z);
      F.P.set([x, g + E.lo + rnd() * E.h, z], i * 3); F.V.set([0, 0, 0], i * 3);
      F.A[i] = rnd() * 6.283; F.W[i] = 0; F.S[i] = rnd(); F.F[i] = 0.35 + rnd() * 0.6; F.H[i] = rnd() * 6.283; F.G[i] = g; F.Gt[i] = rnd() * 0.3;
    },
    step(E, F, i, dt, t, hero, at, rnd) {
      const o = i * 3, P = F.P, V = F.V; let x = P[o], y = P[o + 1], z = P[o + 2];
      // wander: the heading turns, its turning drifting
      F.W[i] = Math.max(-1.4, Math.min(1.4, F.W[i] + (rnd() - 0.5) * E.wander * 7 * dt)) * Math.exp(-0.4 * dt);
      F.A[i] += F.W[i] * Math.max(E.wander, 0.05) * dt;
      const s = 85 * E.speed * (0.55 + 0.9 * F.S[i]);
      let dx = Math.cos(F.A[i]) * s, dz = Math.sin(F.A[i]) * s;
      // home: back into the field, turning toward its middle
      const cx = x - E.x, cz = z - E.z, d = Math.hypot(cx, cz) || 1, edge = E.r * 0.8;
      if (d > edge) {
        const k = Math.min((d - edge) / (E.r * 0.2), 3), home = Math.atan2(-cz, -cx);
        let da = home - F.A[i]; da = Math.atan2(Math.sin(da), Math.cos(da)); F.A[i] += da * Math.min(1, dt * (0.6 + k));
        dx -= cx / d * s * k; dz -= cz / d * s * k;
      }
      // height: over the ground under it (looked up a few times a second), rising and sinking slowly
      F.Gt[i] -= dt; if (F.Gt[i] <= 0) { F.Gt[i] = 0.25 + rnd() * 0.1; F.G[i] = at(x, z); }
      const ty = F.G[i] + E.lo + E.h * (0.5 + 0.5 * Math.sin(t * (0.12 + 0.2 * F.S[i]) + F.H[i]));
      let dy = (ty - y) * 0.7;
      // Twinsen close by: away from him, slowly (more the closer he is), and up a little
      if (hero && E.shy > 0) {
        const ex = x - hero.x, ez = z - hero.z, hd = Math.hypot(ex, ez) || 1, R = 500 + 900 * E.shy;
        if (hd < R && y < hero.y + 2400) {
          const f = 1 - hd / R, push = f * f * 320 * E.shy * (0.6 + 0.4 * E.speed);
          dx += ex / hd * push; dz += ez / hd * push; dy += 90 * f * E.shy;
          const away = Math.atan2(ez, ex); let da = away - F.A[i]; da = Math.atan2(Math.sin(da), Math.cos(da)); F.A[i] += da * Math.min(1, dt * 2 * f);   // and they keep going that way a while
        }
      }
      // a little inertia: they ease into their new way
      const k = 1 - Math.exp(-dt * 1.8);
      V[o] += (dx - V[o]) * k; V[o + 1] += (dy - V[o + 1]) * k; V[o + 2] += (dz - V[o + 2]) * k;
      P[o] = x + V[o] * dt; P[o + 1] = y + V[o + 1] * dt; P[o + 2] = z + V[o + 2] * dt;
      // the glow: a soft one with a brighter flash now and then (each its own rhythm)
      const ph = t * F.F[i] * E.blink * 6.283 + F.H[i] * 3, flash = E.blink > 0 ? Math.pow(Math.max(0, Math.sin(ph)), 6) : 0.75;
      return E.blink > 0 ? 0.14 + 0.86 * flash : flash;
    },
  },
  embers: {
    name: 'Embers', icon: '♨',
    defaults: { r: 300, lo: 20, h: 1400, count: 60, speed: 1, sway: 1, size: 0.6, bright: 1.2, day: 0.5, col: [1, 0.48, 0.14] },
    params: [
      ['r', 'Size', 50, 3000, 10, 'u', 'How wide the spot they rise from is'], ['lo', 'Lowest', 0, 1000, 10, 'u', 'Where they start over the ground'],
      ['h', 'Height', 100, 5000, 50, 'u', 'How high they rise before they go out'], ['count', 'Embers', 1, 300, 1, 'n', 'How many'],
      ['speed', 'Rise', 0.1, 4, 0.05, '%', 'How fast they rise'], ['sway', 'Sway', 0, 4, 0.05, '%', 'How much the air pushes them about'],
      ['size', 'Glow size', 0.2, 4, 0.05, '%', 'How big each glow is'], ['bright', 'Brightness', 0, 3, 0.05, '%', 'How bright they glow'],
      ['day', 'By day', 0, 1, 0.01, '%', 'How much they show in daylight'],
    ],
    init(E, F, i, rnd, at) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * E.r, x = E.x + Math.cos(a) * d, z = E.z + Math.sin(a) * d, g = at(x, z);
      F.P.set([x, g + E.lo + rnd() * E.h, z], i * 3); F.S[i] = rnd(); F.H[i] = rnd() * 6.283; F.G[i] = g; },
    step(E, F, i, dt, t, hero, at, rnd) {
      const o = i * 3, P = F.P, s = F.S[i], h = F.H[i];
      P[o] += Math.sin(t * (0.8 + s) + h) * 45 * E.sway * dt; P[o + 2] += Math.cos(t * (0.7 + s) + h * 1.3) * 45 * E.sway * dt; P[o + 1] += (70 + 120 * s) * E.speed * dt;
      let p = (P[o + 1] - F.G[i] - E.lo) / E.h;
      if (p > 1) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * E.r, x = E.x + Math.cos(a) * d, z = E.z + Math.sin(a) * d, g = at(x, z); P.set([x, g + E.lo, z], o); F.G[i] = g; F.S[i] = rnd(); p = 0; }
      return Math.pow(1 - p, 1.3) * (0.65 + 0.35 * Math.sin(t * (9 + 8 * s) + h)) * Math.min(1, p * 12);
    },
  },
  snow: {
    name: 'Snowfall', icon: '❄',
    defaults: { r: 3000, lo: 0, h: 3500, count: 250, speed: 1, sway: 1, wind: 0.2, size: 0.45, bright: 0.7, day: 1, col: [0.92, 0.96, 1] },
    params: [
      ['r', 'Size', 200, 9000, 50, 'u', 'How wide the snowfall is'], ['h', 'Height', 200, 8000, 50, 'u', 'How high up it falls from'],
      ['count', 'Flakes', 1, 600, 1, 'n', 'How many'], ['speed', 'Fall', 0.1, 4, 0.05, '%', 'How fast they fall'],
      ['sway', 'Sway', 0, 4, 0.05, '%', 'How much they flutter side to side'], ['wind', 'Wind', -2, 2, 0.05, '%', 'A steady drift one way (minus: the other)'],
      ['size', 'Flake size', 0.1, 3, 0.05, '%', 'How big each flake is'], ['bright', 'Brightness', 0, 3, 0.05, '%', 'How bright they are'],
      ['day', 'By day', 0, 1, 0.01, '%', 'How much they show in daylight'],
    ],
    init(E, F, i, rnd, at) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * E.r, x = E.x + Math.cos(a) * d, z = E.z + Math.sin(a) * d, g = at(x, z);
      F.P.set([x, g + E.lo + rnd() * E.h, z], i * 3); F.S[i] = rnd(); F.H[i] = rnd() * 6.283; F.G[i] = g; F.Gt[i] = rnd() * 0.3; },
    step(E, F, i, dt, t, hero, at, rnd) {
      const o = i * 3, P = F.P, s = F.S[i], h = F.H[i];
      P[o] += (Math.sin(t * (0.6 + 0.5 * s) + h) * 55 * E.sway + E.wind * 120) * dt; P[o + 2] += Math.cos(t * (0.5 + 0.4 * s) + h * 1.7) * 40 * E.sway * dt;
      P[o + 1] -= (60 + 70 * s) * E.speed * dt;
      const cx = P[o] - E.x, cz = P[o + 2] - E.z, d = Math.hypot(cx, cz); if (d > E.r) { P[o] = E.x - cx / d * E.r * 0.98; P[o + 2] = E.z - cz / d * E.r * 0.98; }   // (out one side: in the other)
      F.Gt[i] -= dt; if (F.Gt[i] <= 0) { F.Gt[i] = 0.3; F.G[i] = at(P[o], P[o + 2]); }
      if (P[o + 1] < F.G[i] + 4) { const a = rnd() * 6.283, dd = Math.sqrt(rnd()) * E.r, x = E.x + Math.cos(a) * dd, z = E.z + Math.sin(a) * dd, g = at(x, z); P.set([x, g + E.lo + E.h, z], o); F.G[i] = g; }
      return 0.75 + 0.25 * s;
    },
  },
  dust: {
    name: 'Dust motes', icon: '·',
    defaults: { r: 900, lo: 100, h: 1400, count: 120, speed: 1, size: 0.35, bright: 0.5, day: 1, col: [1, 0.95, 0.82] },
    params: [
      ['r', 'Size', 100, 6000, 50, 'u', 'How wide the field is'], ['lo', 'Lowest', 0, 2000, 10, 'u', 'How low they float'],
      ['h', 'Height', 50, 4000, 50, 'u', 'How far up from there they spread'], ['count', 'Motes', 1, 600, 1, 'n', 'How many'],
      ['speed', 'Drift', 0.1, 4, 0.05, '%', 'How fast they drift'], ['size', 'Mote size', 0.1, 3, 0.05, '%', 'How big each mote is'],
      ['bright', 'Brightness', 0, 3, 0.05, '%', 'How bright they catch the light'], ['day', 'By day', 0, 1, 0.01, '%', 'How much they show in daylight'],
    ],
    init(E, F, i, rnd, at) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * E.r, x = E.x + Math.cos(a) * d, z = E.z + Math.sin(a) * d, g = at(x, z);
      F.P.set([x, g + E.lo + rnd() * E.h, z], i * 3); F.V.set([0, 0, 0], i * 3); F.S[i] = rnd(); F.H[i] = rnd() * 6.283; F.G[i] = g; F.F[i] = 0.3 + rnd() * 0.8; },
    step(E, F, i, dt, t, hero, at, rnd) {
      const o = i * 3, P = F.P, V = F.V, k = 18 * E.speed;
      V[o] += (rnd() - 0.5) * k * dt * 6; V[o + 1] += (rnd() - 0.5) * k * dt * 4; V[o + 2] += (rnd() - 0.5) * k * dt * 6;
      const cx = P[o] - E.x, cz = P[o + 2] - E.z, d = Math.hypot(cx, cz) || 1; if (d > E.r * 0.85) { V[o] -= cx / d * k * dt; V[o + 2] -= cz / d * k * dt; }
      const top = F.G[i] + E.lo + E.h, bot = F.G[i] + E.lo; if (P[o + 1] > top) V[o + 1] -= k * dt; if (P[o + 1] < bot) V[o + 1] += k * dt;
      const damp = Math.exp(-0.8 * dt); for (let a = 0; a < 3; a++) { V[o + a] = Math.max(-k, Math.min(k, V[o + a] * damp)); P[o + a] += V[o + a] * dt; }
      return 0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(t * F.F[i] + F.H[i]), 2);
    },
  },
  pollen: {
    name: 'Pollen', icon: '✿',
    defaults: { r: 1600, lo: 80, h: 1200, count: 100, speed: 1, wind: 0.6, size: 0.4, bright: 0.65, day: 1, col: [1, 0.92, 0.45] },
    params: [
      ['r', 'Size', 100, 8000, 50, 'u', 'How wide the field is'], ['lo', 'Lowest', 0, 2000, 10, 'u', 'How low they float'],
      ['h', 'Height', 50, 4000, 50, 'u', 'How far up from there they spread'], ['count', 'Grains', 1, 600, 1, 'n', 'How many'],
      ['speed', 'Drift', 0.1, 4, 0.05, '%', 'How fast they bob about'], ['wind', 'Breeze', -2, 2, 0.05, '%', 'How they drift on the breeze, one way (minus: the other)'],
      ['size', 'Grain size', 0.1, 3, 0.05, '%', 'How big each grain is'], ['bright', 'Brightness', 0, 3, 0.05, '%', 'How bright they are'],
      ['day', 'By day', 0, 1, 0.01, '%', 'How much they show in daylight'],
    ],
    init(E, F, i, rnd, at) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * E.r, x = E.x + Math.cos(a) * d, z = E.z + Math.sin(a) * d, g = at(x, z);
      F.P.set([x, g + E.lo + rnd() * E.h, z], i * 3); F.S[i] = rnd(); F.H[i] = rnd() * 6.283; F.G[i] = g; F.Gt[i] = rnd() * 0.3; },
    step(E, F, i, dt, t, hero, at, rnd) {
      const o = i * 3, P = F.P, s = F.S[i], h = F.H[i];
      P[o] += (E.wind * 90 * (0.6 + 0.8 * s) + Math.sin(t * (0.4 + s) + h) * 25 * E.speed) * dt; P[o + 2] += Math.cos(t * (0.35 + 0.6 * s) + h * 2.1) * 30 * E.speed * dt;
      F.Gt[i] -= dt; if (F.Gt[i] <= 0) { F.Gt[i] = 0.3; F.G[i] = at(P[o], P[o + 2]); }
      const ty = F.G[i] + E.lo + E.h * (0.5 + 0.45 * Math.sin(t * (0.1 + 0.15 * s) + h)); P[o + 1] += (ty - P[o + 1]) * Math.min(1, dt * 0.5);
      const cx = P[o] - E.x, cz = P[o + 2] - E.z, d = Math.hypot(cx, cz); if (d > E.r) { P[o] = E.x - cx / d * E.r * 0.98; P[o + 2] = E.z - cz / d * E.r * 0.98; }
      return 0.6 + 0.4 * Math.sin(t * (1.1 + s) + h * 3);
    },
  },
  wisps: {
    name: 'Wisps', icon: '◌',
    defaults: { r: 1800, lo: 250, h: 900, count: 6, speed: 1, curious: 1, size: 2.2, bright: 1, day: 0.05, col: [0.5, 0.85, 1] },
    params: [
      ['r', 'Size', 200, 8000, 50, 'u', 'How wide they roam'], ['lo', 'Lowest', 0, 2000, 10, 'u', 'How low they float'],
      ['h', 'Height', 50, 4000, 50, 'u', 'How far up they bob'], ['count', 'Wisps', 1, 40, 1, 'n', 'How many'],
      ['speed', 'Speed', 0.1, 4, 0.05, '%', 'How fast they drift round'], ['curious', 'Curious', 0, 3, 0.05, '%', 'How much they come to Twinsen (they keep a little way off)'],
      ['size', 'Glow size', 0.2, 6, 0.05, '%', 'How big each glow is'], ['bright', 'Brightness', 0, 3, 0.05, '%', 'How bright they glow'],
      ['day', 'By day', 0, 1, 0.01, '%', 'How much they show in daylight'],
    ],
    init(E, F, i, rnd, at) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * E.r * 0.7, x = E.x + Math.cos(a) * d, z = E.z + Math.sin(a) * d, g = at(x, z);
      F.P.set([x, g + E.lo + rnd() * E.h, z], i * 3); F.V.set([0, 0, 0], i * 3); F.A[i] = a; F.S[i] = rnd(); F.H[i] = rnd() * 6.283; F.G[i] = g; F.Gt[i] = rnd() * 0.3; },
    step(E, F, i, dt, t, hero, at, rnd) {
      const o = i * 3, P = F.P, V = F.V, s = F.S[i], h = F.H[i];
      F.A[i] += 0.12 * E.speed * (0.6 + 0.8 * s) * dt * (s > 0.5 ? 1 : -1);
      const rad = E.r * (0.3 + 0.55 * s);
      let tx = E.x + Math.cos(F.A[i]) * rad, tz = E.z + Math.sin(F.A[i]) * rad;
      if (hero && E.curious > 0) { const ex = hero.x - P[o], ez = hero.z - P[o + 2], hd = Math.hypot(ex, ez) || 1, R = 1200 + 1400 * E.curious;
        if (hd < R) { const keep = 450 + 250 * s, f = Math.min(1, E.curious) * (1 - hd / R) * 1.6; tx += (hero.x - ex / hd * keep - tx) * Math.min(1, f); tz += (hero.z - ez / hd * keep - tz) * Math.min(1, f); } }
      F.Gt[i] -= dt; if (F.Gt[i] <= 0) { F.Gt[i] = 0.3; F.G[i] = at(P[o], P[o + 2]); }
      const ty = F.G[i] + E.lo + E.h * (0.5 + 0.45 * Math.sin(t * (0.5 + 0.3 * s) + h));
      const k = 1 - Math.exp(-dt * 0.9), sp = 220 * E.speed;
      const dx = Math.max(-sp, Math.min(sp, (tx - P[o]) * 0.8)), dy = (ty - P[o + 1]) * 0.8, dz = Math.max(-sp, Math.min(sp, (tz - P[o + 2]) * 0.8));
      V[o] += (dx - V[o]) * k; V[o + 1] += (dy - V[o + 1]) * k; V[o + 2] += (dz - V[o + 2]) * k;
      P[o] += V[o] * dt; P[o + 1] += V[o + 1] * dt; P[o + 2] += V[o + 2] * dt;
      return 0.7 + 0.3 * Math.sin(t * (1.3 + s) + h);
    },
  },
};
var emitters = { map: {}, live: new Map(), root: null, sel: null, moving: null, last: 0, panelFor: null };
try { emitters.map = JSON.parse(localStorage.getItem('lba2.emitters') || '{}') || {}; } catch { }
function emittersSave() { try { localStorage.setItem('lba2.emitters', JSON.stringify(emitters.map)); } catch { } }
function emittersOf(isle) { return (isle && emitters.map[isle.name]) || []; }
function emitterById(id) { for (const l of Object.values(emitters.map)) { const e = l.find(q => q.id === id); if (e) return e; } return null; }
function emitterAdd(kind, x, y, z) {
  const isle = state.isleShown; if (!isle) return null;
  const K = EMITTER_KINDS[kind], E = { id: 'em' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), kind, x: Math.round(x), y: Math.round(y), z: Math.round(z), ...JSON.parse(JSON.stringify(K.defaults)) };
  (emitters.map[isle.name] = emitters.map[isle.name] || []).push(E); emittersSave(); return E;
}
function emitterDelete(id) {
  for (const [k, l] of Object.entries(emitters.map)) { const i = l.findIndex(q => q.id === id); if (i >= 0) { l.splice(i, 1); if (!l.length) delete emitters.map[k]; } }
  if (emitters.sel === id) emitterSelect(null); emittersSave();
}
// its particles and its marker (a ring on the ground as wide as the field, a little gem at its middle you right-click)
function emitterBuild(E) {
  const K = EMITTER_KINDS[E.kind]; if (!K) return null;
  const n = Math.max(1, Math.min(600, Math.round(E.count))), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aA', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: new THREE.Color() }, uScale: { value: 1000 }, uSize: { value: 30 } },
    vertexShader: 'attribute float aA; uniform float uScale, uSize; varying float vA; void main() { vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aA > 0.003 ? clamp(uSize * uScale / max(-mv.z, 1.0), 1.5, 96.0) : 0.0; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0 || vA <= 0.003) discard; gl_FragColor = vec4((uCol * (exp(-r * 4.0) + 0.35 * exp(-r * 1.4)) + vec3(0.9, 0.95, 0.8) * exp(-r * 18.0) * 0.8) * vA, 1.0); }' }));
  pts.frustumCulled = false; pts.renderOrder = 22;
  const F = { n, P: new Float32Array(n * 3), V: new Float32Array(n * 3), A: new Float32Array(n), W: new Float32Array(n), S: new Float32Array(n), F: new Float32Array(n), H: new Float32Array(n), G: new Float32Array(n), Gt: new Float32Array(n) };
  let seed = 1 + (parseInt(E.id.slice(2, 8), 36) % 100000); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const at = emitterGround(E);
  for (let i = 0; i < n; i++) K.init(E, F, i, rnd, at);
  const ringPts = []; for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; ringPts.push(Math.cos(a), 0, Math.sin(a)); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(ringPts, 3));
  const ring = new THREE.LineLoop(rg, new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.5, depthTest: false }));
  ring.renderOrder = 23; ring.frustumCulled = false;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(90, 0), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.85, depthTest: false }));
  gem.renderOrder = 24; gem.userData.emitter = E.id;
  const marker = new THREE.Group(); marker.add(ring, gem);
  return { E, pts, F, rnd, at, marker, ring, gem, sig: `${E.kind}:${n}` };
}
// the ground under a point of the field (its own height where there's none: the sea, off the island)
function emitterGround(E) {
  return (x, z) => { const isle = state.isleShown, g = isle && isle.parsed ? groundHeight(isle.parsed, x, z) : null; return g === null || g === undefined || Math.abs(g - E.y) > 1500 ? E.y : g; };
}
function emitterDispose(L) {
  for (const o of [L.pts, L.ring, L.gem]) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }
  if (L.pts.parent) L.pts.parent.remove(L.pts); if (L.marker.parent) L.marker.parent.remove(L.marker);
}
// every frame: the shown island's emitters built (again when their kind or count changes), stepped and drawn
function emittersFrame(now) {
  if (!emitters) return;
  const isle = state.mode === 'isle' ? state.isleShown : null, list = emittersOf(isle);
  if (!emitters.root || emitters.root.parent !== islandRoot) {
    if (emitters.root && emitters.root.parent) emitters.root.parent.remove(emitters.root);
    emitters.root = new THREE.Group(); emitters.root.name = 'emitters'; islandRoot.add(emitters.root);
    for (const L of emitters.live.values()) emitterDispose(L); emitters.live.clear();
  }
  const want = new Set(list.map(E => E.id));
  for (const [id, L] of emitters.live) if (!want.has(id) || L.isle !== isle || L.sig !== `${L.E.kind}:${Math.max(1, Math.min(600, Math.round(L.E.count)))}`) { emitterDispose(L); emitters.live.delete(id); }
  for (const E of list) if (!emitters.live.has(E.id)) { const L = emitterBuild(E); if (L) { L.isle = isle; emitters.live.set(E.id, L); emitters.root.add(L.pts, L.marker); } }
  if (!emitters.live.size) { emitterPanelSync(); return; }
  const dt = Math.min(Math.max((now - (emitters.last || now)) / 1000, 0), 0.05), t = now / 1000; emitters.last = now;
  const hg = typeof heroShown === 'function' ? heroShown() : null, hero = hg ? hg.position : null;
  const dark = enhU.uEnh.value === 1 ? Math.min(Math.max(1 - enhU.uSunScale.value * Math.min(Math.max(enhU.uSunW.value.y * 2.5 + 0.15, 0), 1), 0), 1) : 0.6;
  const scale = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  const editing = !(typeof play === 'object' && play && play.on) && !document.body.classList.contains('photo');
  for (const L of emitters.live.values()) {
    const E = L.E, K = EMITTER_KINDS[E.kind], F = L.F, pos = L.pts.geometry.attributes.position, aA = L.pts.geometry.attributes.aA, vis = (E.day + (1 - E.day) * dark) * E.bright;
    for (let i = 0; i < F.n; i++) aA.array[i] = K.step(E, F, i, dt, t, hero, L.at, L.rnd) * vis;
    pos.array.set(F.P); pos.needsUpdate = aA.needsUpdate = true;
    const u = L.pts.material.uniforms; u.uCol.value.setRGB(E.col[0], E.col[1], E.col[2]); u.uScale.value = scale; u.uSize.value = 46 * E.size;
    L.marker.visible = editing; L.marker.position.set(E.x, E.y + 25, E.z); L.ring.scale.set(E.r, 1, E.r); L.gem.position.set(0, 140, 0);
    const on = emitters.sel === E.id; L.ring.material.opacity = on ? 0.95 : 0.45; L.gem.material.color.setRGB(E.col[0], E.col[1], E.col[2]); L.gem.scale.setScalar(on ? 1.35 : 1);
    L.gem.rotation.y = t * 0.8;
  }
  emitterPanelSync();
}
// the settings: a panel built from the kind's params
function emitterSelect(id) { emitters.sel = id; emitters.panelFor = null; emitterPanelSync(); }
function emitterPanelSync() {
  const el = opt('emitPanel'); if (!el) return;
  const E = emitters.sel ? emitterById(emitters.sel) : null, playing = typeof play === 'object' && play && play.on;
  const off = !E || playing || state.mode !== 'isle'; if (el.hidden !== off) el.hidden = off;   // (only a change: it runs every frame, and the dock watches)
  if (!E || emitters.panelFor === E.id) return;
  emitters.panelFor = E.id;
  const K = EMITTER_KINDS[E.kind], show = (v, u) => u === '%' ? Math.round(v * 100) + '%' : u === 'u' ? String(Math.round(v)) : String(Math.round(v));
  const hex = '#' + E.col.map(v => Math.round(Math.min(Math.max(v, 0), 1) * 255).toString(16).padStart(2, '0')).join('');
  el.innerHTML = `<div class="ep-head"><h2>${K.icon} ${esc(K.name)}</h2><span class="muted">emitter</span><button data-ep="close" title="Back to the tool (it stays where it is)">✕</button></div>
    <div class="ep-grid">${K.params.map(([k, label, mn, mx, st, u, tip]) => `<span title="${esc(tip)}">${esc(label)}</span><input type="range" data-k="${k}" data-u="${u}" min="${mn}" max="${mx}" step="${st}" value="${E[k]}" title="${esc(tip)}"><span class="ep-val" id="epv-${k}">${show(E[k], u)}</span>`).join('')}
      <span title="Their glow's colour">Colour</span><input type="color" data-col="1" value="${hex}"><span></span></div>
    <div class="ep-btns"><button data-ep="move" title="Then click where the field goes">Move…</button><button data-ep="dup" title="Another like it, beside it">Duplicate</button><button data-ep="del" class="del" title="Take it away">Delete</button></div>
    <div class="ep-note hint dock-tip">The ring shows the field (hidden in Play). Click its gem for this again; drag the arrows to move it.</div>`;
}
opt('emitPanel').addEventListener('input', e => {
  const E = emitters.sel ? emitterById(emitters.sel) : null; if (!E) return;
  const r = e.target.closest('input[data-k]');
  if (r) { const k = r.dataset.k; E[k] = +r.value; const v = opt('epv-' + k); if (v) v.textContent = r.dataset.u === '%' ? Math.round(E[k] * 100) + '%' : String(Math.round(E[k])); return; }
  if (e.target.dataset.col) { const h = e.target.value; E.col = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); }
});
opt('emitPanel').addEventListener('change', () => emittersSave());
opt('emitPanel').addEventListener('click', e => {
  const b = e.target.closest('button[data-ep]'); if (!b) return; const E = emitters.sel ? emitterById(emitters.sel) : null;
  if (b.dataset.ep === 'close') emitterSelect(null);
  else if (E) emitterAct('emit' + b.dataset.ep, E);
});
function emitterAct(a, E, c) {
  if (a === 'emitmove') { emitters.moving = E.id; status('Click where the field goes (Esc: leave it).'); }
  else if (a === 'emitdup') { const isle = state.isleShown, D = { ...JSON.parse(JSON.stringify(E)), id: 'em' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), x: E.x + Math.round(E.r * 1.2) }; (emitters.map[isle.name] = emitters.map[isle.name] || []).push(D); emittersSave(); emitterSelect(D.id); }
  else if (a === 'emitdel') { emitterDelete(E.id); status('Emitter deleted.'); }
  else if (a === 'emitedit') emitterSelect(E.id);
}
function ctxEmitterOpen(x, y, id) {
  const E = emitterById(id); if (!E) return; const K = EMITTER_KINDS[E.kind];
  ctxm.hit = { emitterHit: id };
  ctxShow(x, y, { title: `${K.icon} ${K.name}`, sub: `emitter · ${Math.round(E.count)} · ${Math.round(E.r * 2)} across`, groups: [
    [CM('emitedit', 'Settings', { icon: '✎', tip: 'Its settings, in the panel' }), CM('emitmove', 'Move…', { icon: '✥', tip: 'Then click where it goes' }), CM('emitdup', 'Duplicate', { icon: '❐' })],
    [CM('emitdel', 'Delete', { icon: '✕', danger: true })]] });
}
function emitterMenuAct(a, c) {
  if (c.emitterHit) { const E = emitterById(c.emitterHit); if (E) emitterAct(a, E, c); return; }
  const m = /^emitadd:(\w+)$/.exec(a); if (!m) return;
  const p = c.ground ? { x: c.ground.x, y: c.ground.y, z: c.ground.z } : c.hit && c.hit.point ? c.hit.point : null; if (!p) return;
  const E = emitterAdd(m[1], p.x, p.y, p.z); if (E) { emitterSelect(E.id); status(`${EMITTER_KINDS[m[1]].name} here: their settings are in the panel (right-click the gem for it again).`); }
}
// moving one: the next click on the ground or an object
window.addEventListener('pointerdown', e => {   // (on the window, so the editor's own tools don't take the click first)
  if (!emitters || !emitters.moving || e.button !== 0 || state.mode !== 'isle' || e.target !== renderer.domElement) return;
  const E = emitterById(emitters.moving); emitters.moving = null; if (!E) return;
  isleRay(e); const s = surfacePoint(); if (!s) { status('No ground there: it stays where it was.', true); return; }
  e.preventDefault(); e.stopImmediatePropagation();
  E.x = Math.round(s.p.x); E.y = Math.round(s.p.y); E.z = Math.round(s.p.z); emittersSave();
  const L = emitters.live.get(E.id); if (L) { emitterDispose(L); emitters.live.delete(E.id); }   // its flies start again in the new place
  status('Moved.');
}, true);
window.addEventListener('keydown', e => { if (e.key === 'Escape' && emitters && emitters.moving) { emitters.moving = null; status('Left where it was.'); } });
// a click on a field's gem: picked, as any object (its settings open, the arrows move it); Esc lets it go
window.addEventListener('pointerdown', e => {
  if (!emitters || emitters.moving || e.button !== 0 || state.mode !== 'isle' || e.target !== renderer.domElement || (typeof play === 'object' && play && play.on)) return;
  if (gzAxis() !== null) return;   // (on the arrows)
  const r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3(); let best = null, bd = 18;
  for (const L of emitters.live.values()) { if (!L.marker.visible) continue; L.gem.getWorldPosition(v); v.project(camera); if (v.z > 1 || v.z < -1) continue;
    const d = Math.hypot((v.x + 1) / 2 * r.width + r.left - e.clientX, (1 - v.y) / 2 * r.height + r.top - e.clientY); if (d < bd) { bd = d; best = L.E.id; } }
  if (!best) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (isleEdit.sel) selectDecor(null); if (typeof kitLight === 'object' && kitLight) kitLight.sel = null;
  emitterSelect(best); const E = emitterById(best);
  status(`${EMITTER_KINDS[E.kind].name}: its settings are in the panel; drag the arrows to move the field. Esc lets it go.`);
}, true);
window.addEventListener('keydown', e => { if (e.key === 'Escape' && emitters && emitters.sel && !emitters.moving && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) emitterSelect(null); });

// the button: the placed Twinsen charges the ball and throws it (again while it flies: it comes back)
function heroThrowDemo() {
  if (typeof play === 'object' && play && play.on) { status('Playing: hold Alt to charge and throw.'); return; }
  if (!heroSpot || !heroSpot.g || !heroSpot.H) { status('Place Twinsen first: right-click the ground, Twinsen here.', true); return; }
  if (play.mball) { magicBack(); status('The ball comes back.'); return; }
  if (heroSpot.anim && heroSpot.anim.demo) return;
  const a = heroAnim(0, GEN.throw); if (!a) { status('His throw animation is missing (open the game folder: ANIM.HQR, RESS.HQR).', true); return; }
  const F = file3dActions(), rec = heroAnimRec(0, GEN.throw), acts = F && F[rec] && F[rec].get(GEN.throw), c0 = acts && acts.find(x => x.t === 9);
  const c = c0 && c0.speed ? c0 : { speed: 100, alpha: 120, poids: 16 }, fr = c0 ? c0.fr : 6;
  play.boxes = playBoxes(state.isleShown);
  heroSpot.anim = { a, last: 0, next: Math.min(1, a.nbFrames - 1), t: 0, demo: { t0: performance.now(), hold: 1500, fr, c, thrown: false } };
  play.throw = { hold: true, fr }; heroLight.charging = true; heroLight.t0 = performance.now();
  status('Twinsen charges the ball and throws it. Press again while it flies to call it back.');
}

function ctxSeaOpen(x, y, cx, cz, sp) {
  ctxm.hit = { sea: { cx, cz }, ground: sp ? { x: sp.x, y: Y_SEA, z: sp.z } : null };
  ctxShow(x, y, { title: 'Open water', sub: `section ${cx},${cz} of the island's map`, groups: [
    [CM('newsec', 'New section here', { icon: '◭', tip: 'A new section of ground for the island here: open water to start, and the land brush on to paint its land (wheel: size, Alt: back to water, Esc: done)' }),
     CM('gen', 'Generate land here…', { icon: '⛰', tip: 'A whole island piece made from a seed, centred here: terraces, needles, a lagoon, a path' }),
     state.isleShown && state.isleShown.parsed.sections.some(s => s.added && !s.decors.length && !s.grd.some(w => w) && s.y.every(v => v <= -12)) ? CM('dropsecs', 'Drop the empty sections', { icon: '✕', tip: 'Sections made here that hold only open water and no objects: taken off the island (they count toward its 127; Ctrl+Z puts them back)' }) : null],
    sp ? ctxPasteItems(true) : null] });
}
// pasting ground: the copied ground and your stamps (as items; inline: no family around them)
function ctxPasteItems(inline) {
  const clip = GCLIP.cur, stamps = stampsLoad(); if (!clip && !stamps.length) return null;
  const items = [clip ? CM('sc:paste', 'Paste here', { icon: '⎘', key: 'Ctrl+V', tip: `Put the copied ground down here (${clip.pts.length} points)` }) : null, clip ? CM('sc:pasteR', 'Paste turned ↻', { icon: '⟳', tip: 'Paste it here a quarter turned' }) : null,
    clip ? CM('sc:pastefollow', 'Carry it with the pointer…', { icon: '✥', tip: 'Carry it under the pointer, click to put it down (R turns it)' }) : null,
    ...stamps.slice(0, 8).map((st, i) => CM('sc:stamp:' + i, st.name, { icon: '▤', tip: `Paste the stamp "${st.name}" here (${st.clip.sq.length} squares)` })),
    stamps.length ? CM('sc:stamps', 'All stamps…', { icon: '★' }) : null].filter(Boolean);
  return inline ? items : [{ label: 'Paste', icon: '⎘', sub: items }];
}
// a new section from the menu: open water to start with, and the land brush on to paint its land mass
function newSectionAt(cx, cz) {
  const isle = state.isleShown, P = isle.parsed; if (!P || sectionAt(P, cx, cz)) return;
  let like = null, bd = 1e9; for (const s of P.sections) { const d = Math.abs(s.cx - cx) + Math.abs(s.cz - cz); if (d < bd) { bd = d; like = s; } }
  const sec = isleAddSection(isle, cx, cz, like), touch = new Map(); snapSection(touch, sec, 'y'); landWater(sec);
  commitIsleEdit(touch, `made a new section at ${cx},${cz}`);
  if (isleEdit.tool !== 'sculpt') setIsleTool('sculpt'); isleEdit.sculpt.mode = 'land'; updateIsleUi(); sculptModeSync();
}
