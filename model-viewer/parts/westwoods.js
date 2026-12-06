// The Western Woods: a new section for Citadel (cell 7,8, the empty water west of the town), made of the island's own
// things — its ground (looks copied from its own squares, found by their footstep sound: grass, dirt, rock, sand,
// shallows) and its own models (its houses, trees, lamps, benches, flower beds). New land joins the town's west quay
// and climbs to a wooded plateau with a rocky hill to the north-west; a dirt lane comes in from the town to a little
// green ringed by houses, the shop with the striped awnings as the village store. One undo step.
// window.makeWestWoods(L, isle) → summary
// takes a section made here away again (its map cell back to water, its mesh, its undo steps)
window.dropAddedSection = (L, isle, cx, cz) => {
  const P = isle.parsed, sec = L.sectionAt(P, cx, cz); if (!sec || !sec.added) return false;
  P.sections.splice(P.sections.indexOf(sec), 1); P.map = P.map.slice(); P.map[cz * 16 + cx] = 0; P.byCell = null;
  const h = L.isleHist(isle); h.dirty.delete(sec); h.undo = h.undo.filter(u => !(u.list || []).some(x => x.sec === sec)); h.redo = h.redo.filter(u => !(u.list || []).some(x => x.sec === sec));
  const T = L.isleLayers.terrain, m = T && T.children.find(c => c.userData.section === sec); if (m) { T.remove(m); if (m.userData.wire && m.userData.wire.parent) m.userData.wire.parent.remove(m.userData.wire); m.geometry.dispose(); }
  L.buildIsleObjects(isle); return true;
};
window.makeWestWoods = (L, isle, o = {}) => {
  const P = isle.parsed, CX = o.cx ?? 9, CZ = o.cz ?? 8, S = 512, MIR = CX > 8;   // MIR: east of the town (its layout mirrored, the town on its west edge)
  const X = x => MIR ? 64 - x : x, conn = MIR ? [1, 0] : [0, 63];   // (east of the town its edge is a cliff top: nothing carried across)   // (where the town's edge is land)
  if (L.sectionAt(P, CX, CZ) && !L.sectionAt(P, CX, CZ).added) throw new Error('there is a section there already');
  const town = L.sectionAt(P, 8, 8), tx = MIR ? 63 : 0;   // the town's edge squares next to it
  const sec = L.isleAddSection(isle, CX, CZ, town);
  const touch = new Map(); for (const k of ['decors', 'y', 'grd', 'txd', 'lum']) L.snapSection(touch, sec, k);
  let seed = 1234567; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const hash = (x, z) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, s = t => t * t * (3 - 2 * t);
    const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1); return a + (b - a) * s(fx) + (c - a) * s(fz) + (a - b - c + d) * s(fx) * s(fz); };
  const sst = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  // --- the land: a blob joined to the town's edge (east), its coast wobbling; a plateau, a hill to the north-west
  const field = (x, z) => Math.max(1 - Math.hypot((x - X(31)) / 23, (z - 32) / 24.5) + 0.3 * (vn(x / 7, z / 7) - 0.5) + 0.14 * (vn(x / 3.4 + 9, z / 3.4) - 0.5), (MIR ? (17 - x) / 12 - (z > 29 ? 9 : 0) : (x - 57) / 7));   // (east of the town: a beach right to the foot of its cliff)
  const H = new Float32Array(4225);
  for (let j = 0; j <= 64; j++) for (let i = 0; i <= 64; i++) {
    const f = field(i, j); let h;
    if (f <= 0) h = Math.max(-420, f * 1400);
    else {
      const east = sst(0, 11, MIR ? i : 64 - i);   // down to the quay's level by the town
      h = 25 * sst(0, 0.12, f) + east * (600 * sst(0.07, 0.42, f) + 560 * Math.exp(-((i - X(22)) ** 2 + (j - 18) ** 2) / 60) + 80 * (vn(i / 5, j / 5) - 0.5) * sst(0.1, 0.3, f));
    }
    H[j * 65 + i] = h;
  }
  // --- the village: its green, the lane in from the town, the houses round the green (each turned to face it)
  const green = [X(33), 33];
  const lane = MIR ? [[0, 13], [7, 14], [13, 19], [21, 27], [27, 31.5], green] : [[64, 30], [57, 30.5], [50, 31.5], [43, 31], green];
  // (doors: the hipped cottage's and the shop's on their +z side, the barrel house's on -z)
  const houses = [
    { src: [35], at: [X(24.5), 22], door: 'z' },
    { src: [49], at: [X(40), 21], door: '-z' },
    { src: [35], at: [X(23), 42], door: 'z' },
    { src: [49], at: [X(37.5), 45.5], door: '-z' },
    { src: [57, 58], at: [X(46), 41], door: 'z' },
  ];
  // a source copy of each model (its own flags kept), and its box
  const srcOf = b => { for (const s of P.sections) if (!s.added) for (const d of s.decors) if (d.body === b) return d; return null; };
  const bboxOf = b => L.isleBody(isle, b).body.header.bbox;
  const toWorldDir = (lx, lz, beta) => { const a = beta * Math.PI * 2 / 4096, cs = Math.cos(a), sn = Math.sin(a); return [lx * cs + lz * sn, lz * cs - lx * sn]; };
  for (const h of houses) {   // turned so the door faces the green, on the game's quarter turns
    const want = [green[0] - h.at[0], green[1] - h.at[1]], dl = h.door === 'x' ? [1, 0] : h.door === 'z' ? [0, 1] : [0, -1];
    let best = 0, bd = -2; for (const beta of [0, 1024, 2048, 3072]) { const w = toWorldDir(dl[0], dl[1], beta), d = (w[0] * want[0] + w[1] * want[1]) / Math.hypot(...want); if (d > bd) { bd = d; best = beta; } }
    h.beta = best; const bb = h.src.map(bboxOf).reduce((a, b) => [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.min(a[4], b[4]), Math.max(a[5], b[5])]);
    h.box = L.decorBox({ x: h.at[0] * S, y: 0, z: h.at[1] * S, beta: best }, bb).map((v, k) => k === 1 || k === 4 ? v : v / S);   // its footprint, in squares
    const dw = toWorldDir(dl[0], dl[1], best), half = Math.abs(dw[0]) > 0.5 ? (h.box[3] - h.box[0]) / 2 : (h.box[5] - h.box[2]) / 2;
    h.front = [h.at[0] + dw[0] * (half + 1.6), h.at[1] + dw[1] * (half + 1.6)];
  }
  // flatten under each house (a pad a square wider) at its middle's height, easing out over three squares
  for (const h of houses) {
    const [x0, , z0, x1, , z1] = h.box, pad = H[Math.round(h.at[1]) * 65 + Math.round(h.at[0])];
    h.y = Math.round(pad);
    for (let j = 0; j <= 64; j++) for (let i = 0; i <= 64; i++) {
      const dx = Math.max(x0 - 1 - i, 0, i - x1 - 1), dz = Math.max(z0 - 1 - j, 0, j - z1 - 1), d = Math.hypot(dx, dz);
      if (d < 3.5) { const k = j * 65 + i, t = sst(3.5, 0, d); H[k] = H[k] + (pad - H[k]) * t; }
    }
  }
  // the green: level, at the lane's end
  { const gy = H[Math.round(green[1]) * 65 + Math.round(green[0])]; for (let j = 0; j <= 64; j++) for (let i = 0; i <= 64; i++) { const d = Math.hypot(i - green[0], j - green[1]); if (d < 6) { const k = j * 65 + i; H[k] += (gy - H[k]) * sst(6, 3, d); } } }
  // the lane's and paths' squares (the lane from the town, a path from the green to each door)
  const paths = [lane, ...houses.map(h => [green, [(green[0] + h.front[0]) / 2, (green[1] + h.front[1]) / 2 + 0.6], h.front])];
  const segDist = (px, pz, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (pz - a[1]) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(px - a[0] - vx * t, pz - a[1] - vz * t); };
  const pathDist = (px, pz) => { let m = 1e9; for (const p of paths) for (let k = 0; k + 1 < p.length; k++) m = Math.min(m, segDist(px, pz, p[k], p[k + 1])); return m; };
  // smooth the lane a little (no sharp steps under it)
  for (let pass = 0; pass < 2; pass++) for (let j = 1; j < 64; j++) for (let i = 1; i < 64; i++) if (pathDist(i, j) < 2) { const k = j * 65 + i; H[k] = (H[k] * 2 + H[k - 1] + H[k + 1] + H[k - 65] + H[k + 65]) / 6; }
  // the edges: as the neighbours have them (level 0 all round)
  for (let j = 0; j <= 64; j++) for (let i = 0; i <= 64; i++) { const k = j * 65 + i; sec.y[k] = i === 0 || j === 0 || i === 64 || j === 64 ? 0 : Math.round(H[k]); }
  // --- the ground's looks, from the island's own squares (by their footstep sound), a few of each for variety
  const looks = { grass: [], dirt: [], rock: [], sand: [], shallow: [] };
  for (const s of P.sections) { if (s.added) continue; for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {
    const w0 = s.grd[(z * 64 + x) * 2], w1 = s.grd[(z * 64 + x) * 2 + 1], tf = (w0 >>> 4) & 3, pf = (w0 >>> 6) & 3; if (!tf && !pf) continue;
    const k = z * 65 + x, hs = [s.y[k], s.y[k + 1], s.y[k + 65], s.y[k + 66]], sl = Math.max(...hs) - Math.min(...hs), step = (w0 >>> 8) & 15, code = (w0 >>> 12) & 15;
    const bc = ((w0 & 15) * 16 + 11) * 3, pal = isle.colours.pal, brown = pal[bc] > pal[bc + 1] + 12 && pal[bc + 1] >= pal[bc + 2];
    const cls = step === 2 && tf && sl < 160 ? 'grass' : step === 4 && !tf && pf && sl < 160 && brown ? 'dirt' : step === 5 && tf && sl > 350 ? 'rock' : step === 12 && !tf ? 'sand' : step === 11 && code === 12 ? 'shallow' : null;
    if (!cls) continue; const L0 = looks[cls]; if (L0.length >= 14) continue;
    const halves = L.squareLook(s, x, z), sig = halves.map(h => h.uv.join(',') + '|' + h.bank + h.tf + h.pf + h.sens).join('/');
    if (!L0.some(v => v.sig === sig)) L0.push({ sig, halves, w: [w0, w1] });
  } }
  for (const [k, v] of Object.entries(looks)) if (!v.length) throw new Error('no ' + k + ' squares found on the island');
  const put = (x, z, V) => { for (let hh = 0; hh < 2; hh++) { const Lh = V.halves[hh]; let w = V.w[hh] >>> 0; if (Lh.tf) { const idx = L.txdIndex(sec, Lh.uv); w = ((w & ~(0x1fff << 19)) | ((idx & 0x1fff) << 19)) >>> 0; } sec.grd[(z * 64 + x) * 2 + hh] = w; } };
  const pick = (arr, x, z) => arr[Math.floor(hash(x * 3 + 11, z * 7 + 5) * arr.length)];
  const counts = { water: 0, grass: 0, dirt: 0, rock: 0, sand: 0, shallow: 0, quay: 0 };
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {
    const k = z * 65 + x, hs = [sec.y[k], sec.y[k + 1], sec.y[k + 65], sec.y[k + 66]], mn = Math.min(...hs), mx = Math.max(...hs), sl = mx - mn;
    if (x === (MIR ? 0 : 63) && z >= conn[0] && z <= conn[1]) { const T = L.squareLook(town, tx, z); put(x, z, { halves: T, w: [town.grd[(z * 64 + tx) * 2], town.grd[(z * 64 + tx) * 2 + 1]] }); counts.quay++; continue; }   // the town's own edge, carried on a square
    if (mx <= -12) { sec.grd[(z * 64 + x) * 2] = 0; sec.grd[(z * 64 + x) * 2 + 1] = 0; counts.water++; continue; }
    let cls;
    if (mn < -25) cls = 'shallow';
    else if (mx < 90) cls = 'sand';
    else if (sl > 240) cls = 'rock';
    else if (pathDist(x + 0.5, z + 0.5) < 1.25) cls = 'dirt';
    else if (Math.hypot(x + 0.5 - green[0], z + 0.5 - green[1]) < 2.2) cls = 'dirt';
    else cls = vn(x / 7 + 3, z / 7 + 7) > 0.74 ? 'dirt' : 'grass';
    put(x, z, pick(looks[cls], x, z)); counts[cls]++;
  }
  // --- its light, from its slopes (by the town's light curve)
  for (let k = 0; k < 4225; k++) sec.lum[k] = (sec.lum[k] & 0xf0) | L.slopeLight(P, sec, CX * 64 + k % 65, CZ * 64 + Math.floor(k / 65));
  // --- the objects
  const made = [];
  const add = (body, xs, zs, beta, y) => {
    const src = srcOf(body), d = { index: sec.decors.length, body, x: Math.round(xs * S), y: 0, z: Math.round(zs * S), codeJeu: src ? src.codeJeu : 0, beta: ((beta % 4096) + 4096) % 4096, numvar: 0, box: [0, 0, 0, 0, 0, 0], raw: src && src.raw ? src.raw.slice() : null };
    const g = L.groundHeight(P, CX * 32768 + d.x, CZ * 32768 + d.z); d.y = Math.round(y ?? (g ?? 0)); sec.decors.push(d); L.rebox(isle, d); made.push(d); return d;
  };
  for (const h of houses) for (const b of h.src) add(b, h.at[0], h.at[1], h.beta, h.y);
  const near = (x, z, r) => houses.some(h => x > h.box[0] - r && x < h.box[3] + r && z > h.box[2] - r && z < h.box[5] + r);
  const groundAt = (x, z) => sec.y[Math.round(z) * 65 + Math.round(x)];
  const slopeAt = (x, z) => { const i = Math.max(0, Math.min(63, Math.floor(x))), j = Math.max(0, Math.min(63, Math.floor(z))), k = j * 65 + i, hs = [sec.y[k], sec.y[k + 1], sec.y[k + 65], sec.y[k + 66]]; return Math.max(...hs) - Math.min(...hs); };
  // lamps along the lane, a signpost where it comes off the quay
  for (const [x, z] of MIR ? [[6, 15.6], [12, 21], [19, 28.6], [26, 33.6]] : [[58, 32.4], [50.5, 33.4], [43.5, 32.9], [37.5, 28.8]]) add(26, x, z, 0);
  add(7, MIR ? 3.5 : 60.5, MIR ? 10.8 : 28.2, 1024);
  // the green: benches facing its middle, flower beds, a planter by each door
  for (const [x, z, b] of [[green[0] - 3, green[1], 1024], [green[0] + 3, green[1], 3072]]) add(50, x, z, b);
  for (const [x, z] of [[green[0], green[1] - 3.4], [green[0], green[1] + 3.4], [green[0] - 3.2, green[1] + 3]]) add(25, x, z, 0);
  for (const h of houses.slice(0, 4)) { const off = [h.front[0] - h.at[0], h.front[1] - h.at[1]], l = Math.hypot(...off); add(41, h.front[0] - off[1] / l * 1.6, h.front[1] + off[0] / l * 1.6, 0); }
  add(39, X(45.5), 37, 2048);
  // the woods: trees in clumps over the land (not on the lane, the green, by the houses, or on rock), ferns and boulders
  let trees = 0;
  for (let z = 3; z < 62; z += 2.6) for (let x = 3; x < 60; x += 2.6) {
    const px = x + (hash(x * 13, z * 17) - 0.5) * 2, pz = z + (hash(x * 19, z * 23) - 0.5) * 2;
    const g = groundAt(px, pz); if (!(g > 110) || slopeAt(px, pz) > 200 || pathDist(px, pz) < 2.6 || Math.hypot(px - green[0], pz - green[1]) < 7.5 || near(px, pz, 2.2)) continue;
    const dens = vn(px / 6 + 40, pz / 6 + 2) + ((MIR ? px > 34 : px < 30) ? 0.18 : 0) + (pz < 26 ? 0.1 : 0);
    if (dens < 0.62 || trees >= 34) continue;
    add(hash(px * 7, pz * 3) < 0.68 ? 0 : 1, px, pz, Math.floor(hash(px, pz) * 4096)); trees++;
  }
  let ferns = 0, rocks = 0;
  for (let n = 0; n < 200 && (ferns < 6 || rocks < 5); n++) {
    const px = 6 + rnd() * 50, pz = 6 + rnd() * 52, g = groundAt(px, pz), sl = slopeAt(px, pz);
    if (!(g > 100) || pathDist(px, pz) < 2 || near(px, pz, 1.5) || Math.hypot(px - green[0], pz - green[1]) < 6) continue;
    if (rocks < 5 && Math.hypot(px - X(22), pz - 18) < 9 && sl < 300) { add(28, px, pz, Math.floor(rnd() * 4096)); rocks++; }
    else if (ferns < 6 && sl < 160) { add(6, px, pz, Math.floor(rnd() * 4096)); ferns++; }
  }
  L.renumber(sec);
  L.rebuildSectionMesh(sec); L.buildIsleObjects(isle); L.commitIsleEdit(touch, `made the woods hamlet (section ${CX},${CZ})`);
  return { id: sec.id, decors: sec.decors.length, trees, counts, txd: sec.txd.length, houses: houses.map(h => ({ src: h.src, at: h.at, beta: h.beta, y: h.y })) };
};
'ok';
