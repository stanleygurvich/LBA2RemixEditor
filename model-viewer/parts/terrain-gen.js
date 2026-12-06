// A terrain generator for the island editor: a whole piece of land made from a seed and a few settings, as heights on the
// game's grid (a vertex every 512 units) and a ground kind for every square. It knows nothing of the editor: it fills
// plain arrays, and the editor lays them into its sections (heights on every copy of a shared edge, the kinds painted as
// the game lays its ground).
//
// What it makes, in order:
//   1. a coastline: an island blob, its edge warped by noise into coves and points, a beach round it
//   2. hills: a main massif and smaller hills, rolling noise over them
//   3. a lagoon inside, with a channel out to the sea (below the water: the sea shows there)
//   4. terraces: the hills cut along their contour lines into flat treads and short steep risers (rice terraces that
//      follow the land, so they curve as it does)
//   5. pillars: tall karst needles with sheer sides and green tops, some standing out in the sea as stacks
//   6. a path from the beach up to the high ground, winding along the treads and cutting ramps where it climbs
//   7. kinds: sand on the beach, rock on the risers and cliffs, dirt on the path and some fields, grass elsewhere
//
// window.TerrainGen.generate(opts) → { nx, nz, h: Float32Array((nx+1)*(nz+1)) heights, kind: Uint8Array(nx*nz),
//   KINDS, path: [[x, z]...], spots: [{ x, z, r, y }...] (flat ground for buildings, in squares), stats }
(() => {
  const KINDS = ['none', 'sand', 'grass', 'dirt', 'rock', 'shallow'];
  const K = Object.fromEntries(KINDS.map((k, i) => [k, i]));
  const DEF = {
    seed: 7, nx: 192, nz: 192,            // squares (64 to a section)
    radius: 0.42, aspect: 1.15, turn: 0.6, // the island's size (a share of the area's width), its stretch and its heading
    warp: 0.55, coves: 3,                  // how ragged the coast is; how many deep bays bite into it
    peak: 7200, hills: 4, roll: 380,       // the massif's height; smaller hills; rolling noise on the land
    step: 720, riser: 0.13, wobble: 0.3,    // terraces: tread to tread height, the riser's share of each step, edges' wander
    pillars: 5, stacks: 5, pillarH: 7500,  // karst needles on the land, stacks in the sea, how tall
    cliffs: 0.8, cliffH: 1900,             // one side of the island a sheer cliff into the sea (how much of it; how high)
    lagoon: true, lagoonR: 13,             // an inner lagoon (radius in squares) with a channel to the sea
    beach: 5, path: true, fields: 0.12,    // beach width (squares); a path up; the share of treads tilled (dirt)
    plants: 0.6,                           // how thickly trees and bushes grow (0: none)
    plateau: 0.8,                          // the massif's top cut off flat at this share of its height
    sea: -300,                             // the sea floor
  };
  // ---- noise: seeded gradient noise, fractal sums, a ridged form
  function makeNoise(seed) {
    const p = new Uint8Array(512); let s = (seed * 2654435761) >>> 0 || 1;
    const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    const perm = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
    const G = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
    const grad = (h, x, y) => { const g = G[h & 7]; return g[0] * x + g[1] * y; };
    const n2 = (x, y) => {
      const X = Math.floor(x), Y = Math.floor(y), xf = x - X, yf = y - Y, xi = X & 255, yi = Y & 255, u = fade(xf), v = fade(yf);
      const a = p[p[xi] + yi], b = p[p[xi + 1] + yi], c = p[p[xi] + yi + 1], d = p[p[xi + 1] + yi + 1];
      const x1 = grad(a, xf, yf) + u * (grad(b, xf - 1, yf) - grad(a, xf, yf)), x2 = grad(c, xf, yf - 1) + u * (grad(d, xf - 1, yf - 1) - grad(c, xf, yf - 1));
      return (x1 + v * (x2 - x1)) * 0.7071;   // about -1..1
    };
    const fbm = (x, y, oct = 5, lac = 2, gain = 0.5) => { let a = 1, f = 1, s2 = 0, n = 0; for (let i = 0; i < oct; i++) { s2 += a * n2(x * f + i * 17.3, y * f - i * 9.1); n += a; a *= gain; f *= lac; } return s2 / n; };
    const ridged = (x, y, oct = 4) => { let a = 1, f = 1, s2 = 0, n = 0; for (let i = 0; i < oct; i++) { const r = 1 - Math.abs(n2(x * f + i * 31.7, y * f + i * 11.3)); s2 += a * r * r; n += a; a *= 0.5; f *= 2; } return s2 / n; };
    return { n2, fbm, ridged, rnd };
  }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  function generate(o0 = {}) {
    const o = { ...DEF, ...o0 }, N = makeNoise(o.seed | 0), R = N.rnd;
    const nx = o.nx, nz = o.nz, W = nx + 1, H = nz + 1, at = (x, z) => z * W + x;
    const h = new Float32Array(W * H), land = new Float32Array(W * H), cx = nx / 2, cz = nz / 2, Rad = o.radius * Math.min(nx, nz);
    const ca = Math.cos(o.turn), sa = Math.sin(o.turn);
    // 1. the coastline: an ellipse turned, its edge pushed in and out by warped noise; bays bitten out of it
    const coves = Array.from({ length: o.coves }, () => { const a = R() * Math.PI * 2; return { a, w: 0.25 + R() * 0.25, d: 0.25 + R() * 0.25 }; });
    const shape = (x, z) => {
      const dx = x - cx, dz = z - cz, u = (dx * ca + dz * sa) / o.aspect, v = -dx * sa + dz * ca;
      const wx = N.fbm(x / 70, z / 70, 4) * o.warp * Rad, wz = N.fbm(x / 70 + 40, z / 70 - 40, 4) * o.warp * Rad;
      let d = Math.hypot(u + wx * 0.6, v + wz * 0.6) / Rad;
      const ang = Math.atan2(v, u);
      for (const c of coves) { let da = Math.abs(((ang - c.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI); d += c.d * Math.exp(-((da / c.w) ** 2)) * sstep(0.35, 0.95, d); }
      return d;   // < 1 inside
    };
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) land[at(x, z)] = shape(x, z);
    // 2. hills: the massif (off centre), smaller hills about it, the land rolling under them
    const cliffA = R() * Math.PI * 2;
    const massif = { x: cx + (R() - 0.5) * Rad * 0.5, z: cz + (R() - 0.5) * Rad * 0.5, r: Rad * 0.85 };
    const hills = Array.from({ length: o.hills }, () => { const a = R() * Math.PI * 2, d = Rad * (0.35 + R() * 0.3); return { x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, r: Rad * (0.3 + R() * 0.2), k: 0.45 + R() * 0.35 }; });
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const d = land[at(x, z)], inland = sstep(1.0, 0.55, d);   // 0 at the coast, 1 well inside
      let e = Math.max(0, 1 - Math.hypot(x - massif.x, z - massif.z) / massif.r) ** 1.35;
      for (const q of hills) e = Math.max(e, q.k * Math.max(0, 1 - Math.hypot(x - q.x, z - q.z) / q.r) ** 1.6);
      e = Math.min(e, o.plateau) + 0.15 * N.ridged(x / 45, z / 45) * inland * (e < o.plateau ? 1 : 0.2);   // (the top cut flat: a plateau)
      const yl = o.peak * e * inland + o.roll * N.fbm(x / 28, z / 28, 4) * inland, b = o.beach / Rad;
      let y;   // the coast: the land eased down onto a beach (110 at its top, the water's edge at the coastline), then the sea floor;
      // on the cliff side the land runs on high to the edge and drops sheer into deep water
      const dx = x - cx, dz = z - cz, da = Math.abs(((Math.atan2(dz, dx) - cliffA + Math.PI * 3) % (Math.PI * 2)) - Math.PI), c = o.cliffs * Math.exp(-((da / 0.75) ** 2));
      if (d >= 1) { const t = sstep(1, 1 + 8 / Rad, d); y = -20 * (1 - t) + o.sea * t; if (c > 0.3) y = o.sea; }
      else { const low = -20 + 130 * sstep(1, 1 - b, d) + Math.max(0, yl) * sstep(1 - b, 1 - 2.5 * b, d), high = Math.max(0, yl) + o.cliffH * sstep(0.995, 0.93, d) * (0.8 + 0.4 * N.fbm(x / 12, z / 12, 2));
        y = low + (high - low) * sstep(0.15, 0.6, c); }
      h[at(x, z)] = y;
    }
    // 3. the lagoon: a bowl below the water in the lowland, a winding channel from it out to the sea
    let lag = null;
    if (o.lagoon) {
      let best = null;   // a low place well inside, away from the massif
      for (let i = 0; i < 600; i++) { const x = Math.floor(R() * nx), z = Math.floor(R() * nz), d = land[at(x, z)]; if (d > 0.62 || d < 0.3) continue;
        const sc = -Math.abs(d - 0.45) * 3000 - h[at(x, z)] * 0.3 + Math.hypot(x - massif.x, z - massif.z) * 6; if (!best || sc > best.sc) best = { x, z, sc }; }
      if (best) {
        lag = { x: best.x, z: best.z, r: o.lagoonR };
        // the channel: from the lagoon, out along the way the land is lowest, bending
        let px = lag.x, pz = lag.z, ang = Math.atan2(pz - cz, px - cx); const ch = [[px, pz]];
        for (let i = 0; i < 400 && land[at(clamp(Math.round(px), 0, nx), clamp(Math.round(pz), 0, nz))] < 1.12; i++) {
          let bestA = ang, bestY = 1e9; for (const da of [-0.5, -0.25, 0, 0.25, 0.5]) { const a = ang + da, qx = px + Math.cos(a) * 6, qz = pz + Math.sin(a) * 6; if (qx < 0 || qz < 0 || qx > nx || qz > nz) continue; const y = h[at(Math.round(qx), Math.round(qz))] + Math.abs(da) * 300; if (y < bestY) { bestY = y; bestA = a; } }
          ang = ang * 0.5 + bestA * 0.5 + N.n2(i * 0.3, 5) * 0.15; px += Math.cos(ang) * 2; pz += Math.sin(ang) * 2; ch.push([px, pz]);
          if (px < 1 || pz < 1 || px > nx - 1 || pz > nz - 1) break;
        }
        lag.channel = ch;
        const chW = 3.2;
        for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
          let dd = Math.hypot(x - lag.x, z - lag.z) / lag.r + N.fbm(x / 9, z / 9, 3) * 0.25;   // the bowl, ragged
          let dc = 1e9; for (let i = 0; i < ch.length; i += 1) { const q = ch[i]; const t = Math.hypot(x - q[0], z - q[1]); if (t < dc) dc = t; }
          dc /= chW;
          const k = Math.min(dd, dc);   // 0 deep .. 1 at the bank
          if (k < 2.2) { const i = at(x, z), bank = 110 + Math.max(0, h[i] - 110) * sstep(1.0, 2.2, k); const deep = -260; h[i] = k < 1 ? deep + (110 - deep) * sstep(0.55, 1.0, k) : Math.min(h[i], bank); }
        }
      }
    }
    // 4. terraces: above the beach, the height cut into treads and risers along its contours; their edges wander a little
    const terr = new Int16Array(W * H).fill(-1);
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const i = at(x, z), y = h[i]; if (y <= 160) continue;
      const t = (y - 160) / o.step + o.wobble * N.fbm(x / 14, z / 14, 3), f = Math.floor(t), fr = t - f;
      h[i] = 160 + (f + sstep(1 - o.riser, 1, fr)) * o.step; terr[i] = f;
    }
    // 5. karst pillars: sheer needles, green on top; stacks out in the sea
    const pillars = [];
    // a needle: a green top, a sheer face all round (its outline wavering), a scree foot spreading out below
    const needle = (px, pz, r, ht, base) => { pillars.push({ x: px, z: pz, r, ht }); const R2 = r * 2.2;
      for (let z = Math.max(0, Math.floor(pz - R2)); z <= Math.min(nz, Math.ceil(pz + R2)); z++) for (let x = Math.max(0, Math.floor(px - R2)); x <= Math.min(nx, Math.ceil(px + R2)); x++) {
        const ang = Math.atan2(z - pz, x - px), wob = 1 + 0.28 * N.n2(Math.cos(ang) * 1.7 + px * 0.37, Math.sin(ang) * 1.7 + pz * 0.37) + 0.1 * N.n2(x / 2 + px, z / 2 + pz);
        const d = Math.hypot(x - px, z - pz) / (r * wob); let y;
        if (d < 1) y = base + ht * (1 - 0.06 * d * d) + 160 * N.fbm(x / 3, z / 3, 2);
        else if (d < 1.3) y = base + ht * (0.97 - 0.6 * sstep(1, 1.3, d));
        else if (d < 1.95) y = base + ht * 0.37 * Math.pow(1 - (d - 1.3) / 0.65, 1.8);
        else continue;
        const i = at(x, z); if (y > h[i]) { h[i] = y; terr[i] = -2; }
      } };
    for (let k = 0, tries = 0; k < o.pillars && tries < 300; tries++) { const x = R() * nx, z = R() * nz, d = land[at(Math.round(x), Math.round(z))]; if (d > 0.85 || d < 0.2) continue;
      if (lag && Math.hypot(x - lag.x, z - lag.z) < lag.r * 1.8) continue; if (pillars.some(p => Math.hypot(p.x - x, p.z - z) < 18)) continue;
      needle(x, z, 1.8 + R() * 1.0, o.pillarH * (0.75 + R() * 0.5), h[at(Math.round(x), Math.round(z))]); k++; }
    for (let k = 0, tries = 0; k < o.stacks && tries < 300; tries++) { const x = R() * nx, z = R() * nz, d = land[at(Math.round(x), Math.round(z))]; if (d < 1.08 || d > 1.35 || x < 6 || z < 6 || x > nx - 6 || z > nz - 6) continue;
      if (pillars.some(p => Math.hypot(p.x - x, p.z - z) < 10)) continue; needle(x, z, 1.7 + R() * 1.0, o.pillarH * (0.5 + R() * 0.45), o.sea); k++; }
    // 6. a path from the beach to the high ground: the cheapest way over the grid (climbing costs, risers cost more), then
    // its heights smoothed along it into ramps, two squares wide
    let path = [];
    if (o.path) {
      let top = null; for (let z = 4; z < nz - 4; z++) for (let x = 4; x < nx - 4; x++) { const i = at(x, z); if (terr[i] < 0) continue; if (!top || h[i] > h[top.i]) top = { i, x, z }; }
      let start = null; for (let z = 2; z < nz - 2; z++) for (let x = 2; x < nx - 2; x++) { const y = h[at(x, z)]; if (y < 60 || y > 170 || land[at(x, z)] > 0.98) continue;
        const sc = Math.hypot(x - top.x, z - top.z) - (lag ? Math.hypot(x - lag.x, z - lag.z) * 0.2 : 0); if (!start || sc < start.sc) start = { x, z, sc }; }
      if (top && start) {
        const dist = new Float64Array(W * H).fill(Infinity), prev = new Int32Array(W * H).fill(-1), heap = [];
        const push = (i, d) => { heap.push([d, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
        const pop = () => { const r = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = k * 2 + 1, rr = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (rr < heap.length && heap[rr][0] < heap[m][0]) m = rr; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return r; };
        const s0 = at(start.x, start.z), goal = top.i; dist[s0] = 0; push(s0, 0);
        const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
        for (let guard = 0; heap.length && guard < 4e6; guard++) { const [d, i] = pop(); if (d > dist[i]) continue; if (i === goal) break; const x = i % W, z = (i - x) / W;
          for (const [ax, az, l] of nb) { const X = x + ax, Z = z + az; if (X < 1 || Z < 1 || X > nx - 1 || Z > nz - 1) continue; const j = at(X, Z); if (terr[j] === -2 || h[j] < 40) continue;
            const dh = Math.abs(h[j] - h[i]), c = l * (1 + (dh > o.step * 0.5 ? 14 : 0)) + dh / 60; if (d + c < dist[j]) { dist[j] = d + c; prev[j] = i; push(j, d + c); } } }
        if (prev[goal] >= 0) { for (let i = goal; i >= 0; i = prev[i]) path.push([i % W, Math.floor(i / W)]); path.reverse(); }
        // the ramps: heights along the path eased (a running mean over 9 points), laid onto a band two squares wide
        const ys = path.map(([x, z]) => h[at(x, z)]), sm = ys.map((_, k) => { let s = 0, n = 0; for (let j = -4; j <= 4; j++) { const v = ys[clamp(k + j, 0, ys.length - 1)]; s += v; n++; } return s / n; });
        const want = new Map();
        path.forEach(([x, z], k) => { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X > nx || Z > nz) continue; const j = at(X, Z), w = dx || dz ? 0.6 : 1; const o2 = want.get(j); if (!o2 || o2.w < w) want.set(j, { y: sm[k], w }); } });
        for (const [j, { y, w }] of want) h[j] = h[j] * (1 - w) + y * w;
      }
    }
    // 7. kinds, square by square: under the water nothing (the sea shows); the beach sand; steep rock; the path dirt;
    // treads grass, some tilled
    const kind = new Uint8Array(nx * nz), onPath = new Uint8Array(nx * nz);
    for (const [x, z] of path) for (let dz = -1; dz <= 0; dz++) for (let dx = -1; dx <= 0; dx++) { const X = x + dx, Z = z + dz; if (X >= 0 && Z >= 0 && X < nx && Z < nz) onPath[Z * nx + X] = 1; }
    const tilled = new Set(); for (let f = 0; f < 40; f++) if (R() < o.fields) tilled.add(f);
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      const ys = [h[at(x, z)], h[at(x + 1, z)], h[at(x, z + 1)], h[at(x + 1, z + 1)]], mn = Math.min(...ys), mx = Math.max(...ys), rg = mx - mn;
      let k;
      if (mx <= -12) k = K.none;
      else if (mn < -25) k = mx <= 20 ? K.shallow : rg > 400 ? K.rock : K.sand;
      else if (rg > 330) k = K.rock;
      else if (onPath[z * nx + x]) k = K.dirt;
      else if (mx < 70) k = K.sand;
      else { const t = terr[at(x, z)]; k = t >= 0 && tilled.has(t) ? K.dirt : K.grass; }
      kind[z * nx + x] = k;
    }
    // spots: wide flat treads, for buildings (the flattest places, apart from each other)
    const spots = [];
    for (let z = 6; z < nz - 6; z += 3) for (let x = 6; x < nx - 6; x += 3) { const y = h[at(x, z)]; if (y < 150) continue; let flat = true;
      for (let dz = -3; dz <= 3 && flat; dz++) for (let dx = -3; dx <= 3; dx++) if (Math.abs(h[at(x + dx, z + dz)] - y) > 20 || onPath[(z + dz) * nx + x + dx]) { flat = false; break; }
      if (flat && !spots.some(s => Math.hypot(s.x - x, s.z - z) < 12)) spots.push({ x, z, r: 3, y }); }
    // plants: trees lining the terrace lips, groves in the lowland and round the lagoon, trees on the needles' tops, bushes
    // here and there; never on the path or the building spots, never crowded
    const plants = [], near = (x, z, r) => plants.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r), pathNear = (x, z) => { for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Z = z + dz; if (X >= 0 && Z >= 0 && X < nx && Z < nz && onPath[Z * nx + X]) return true; } return false; };
    if (o.plants > 0) for (let z = 1; z < nz - 1; z++) for (let x = 1; x < nx - 1; x++) {
      const kq = kind[z * nx + x], ld = land[at(x, z)];
      if ((kq === K.sand || kq === K.grass) && ld > 0.86 && ld < 0.99 && h[at(x, z)] > 40 && h[at(x, z)] < 400 && !pathNear(x, z)) {   // palms along the beach
        if (R() < 0.05 * o.plants) { const jx = x + 0.2 + R() * 0.6, jz = z + 0.2 + R() * 0.6; if (!near(jx, jz, 3)) plants.push({ x: jx, z: jz, k: 'palm' }); } continue; }
      if (kq !== K.grass) continue;
      const i = at(x, z), y = h[i], t = terr[i]; if (pathNear(x, z) || spots.some(s => Math.hypot(s.x - x, s.z - z) < 4)) continue;
      let lip = false; for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) if (y - h[at(clamp(x + dx, 0, nx), clamp(z + dz, 0, nz))] > o.step * 0.5) lip = true;
      const grove = N.fbm(x / 16 + 50, z / 16 - 20, 3), byLag = lag && Math.hypot(x - lag.x, z - lag.z) < lag.r * 2;
      let pt = t === -2 ? 0.3 : lip ? 0.09 : (y < 160 + o.step * 1.2 && grove > 0.12) ? 0.16 : byLag ? 0.12 : grove > 0.3 ? 0.06 : 0.008;
      pt *= o.plants; const pb = 0.035 * o.plants, r = R();
      const jx = x + 0.2 + R() * 0.6, jz = z + 0.2 + R() * 0.6;
      if (r < pt) { if (!near(jx, jz, 2.4)) plants.push({ x: jx, z: jz, k: 'tree' }); }
      else if (r < pt + pb) { if (!near(jx, jz, 1.6)) plants.push({ x: jx, z: jz, k: 'bush' }); }
    }
    let landSq = 0; for (const k of kind) if (k !== K.none) landSq++;
    return { nx, nz, h, kind, KINDS, path, spots, plants, pillars, lagoon: lag, stats: { plants: plants.length, landSquares: landSq, peak: Math.max(...h), terraces: Math.max(0, ...terr) + 1 } };
  }
  window.TerrainGen = { generate, DEF, KINDS };
})();
