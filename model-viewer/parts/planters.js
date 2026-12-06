// (Faces shaded along their colour ramps by their normals, gouraud: types 0x8004 / 4; 0x8000 / 0 are flat, the ramp's darkest.)
// Hanging planters for the builder's tray: the island's own flower tub (Citadel's planter, model 41) hung on three chains
// from iron, made as the game's island objects are (one rigid bone, faces in the island's colour ramps shaded by their
// normals). This file makes the ironwork (and the post); the tub itself is the island's model, scaled down and joined to
// it in the page (mergeKitModel), so it keeps its own wood, leaves and flowers.
// Units: a storey is about 1500, Twinsen about 1240 tall; y up from the ground. Wall pieces stand on the wall z = 0 and
// reach out along +z.
// window.makePlanterHardware(L, pal, { bracketCol }) → [{ name, bytes, faces, tub: { at: [x, y, z], scale } }]
// bracketCol: the wall bracket's colour ramp (as the page passes it: the island's street lamp's own, so they match)
window.makePlanterHardware = (L, pal, o = {}) => {
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const ramp = (r, g, b, len) => ((len & 255) << 8) | (near(r, g, b) & 0xf0);
  const IRON = ramp(70, 66, 74, 8), WOOD = ramp(110, 70, 40, 10), STONE = ramp(150, 146, 138, 10), LAMP = o.bracketCol ?? ramp(4, 4, 4, 16);
  const S = 0.55, RIM = 372 * S, RAD = 404 * S - 12;   // the tub, scaled: its rim's height and the chains' hold just inside it
  const build = (name, fn) => {
    const P = [], N = [], polys = [];
    const pt = (x, y, z, nx, ny, nz) => { P.push(Math.round(x), Math.round(y), Math.round(z), 0); const l = Math.hypot(nx, ny, nz) || 1; N.push(Math.round(nx / l * 16384), Math.round(ny / l * 16384), Math.round(nz / l * 16384), 0); return P.length / 4 - 1; };
    const quad = (a, b, c, d, nn, col) => { const v = [a, b, c, d].map(q => pt(...q, ...nn)); polys.push({ type: 0x8004, words: Uint16Array.from([v[0], v[1], v[2], v[3], col, v[0]]), blk: 0 }); };
    const box = (cx, cz, w, d, y0, y1, col) => {
      const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
      quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], col);
      quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col);
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col);
      quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col);
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col);
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col);
    };
    // a thin square bar from a to b (a chain seen from afar: the game's low-poly way), its four sides
    const bar = (a, b, w, col) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), t = d.map(v => v / l);
      const up = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u0 = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], ul = Math.hypot(...u0), u = u0.map(v => v / ul);
      const v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], h = w / 2;
      const c = (p, su, sv) => [p[0] + (u[0] * su + v[0] * sv) * h, p[1] + (u[1] * su + v[1] * sv) * h, p[2] + (u[2] * su + v[2] * sv) * h];
      for (const [s1, t1, s2, t2, nn] of [[1, 1, 1, -1, u], [1, -1, -1, -1, v.map(q => -q)], [-1, -1, -1, 1, u.map(q => -q)], [-1, 1, 1, 1, v]])
        quad(c(a, s1, t1), c(b, s1, t1), c(b, s2, t2), c(a, s2, t2), nn, col);
    };
    const chain = (cx, cz, y0, y1) => { for (let y = y0, k = 0; y < y1; y += 34, k++) box(cx, cz, k % 2 ? 10 : 22, k % 2 ? 22 : 10, y, Math.min(y + 30, y1), IRON); };
    // the tub's hanger: a ring, and three chains from it down to the tub's rim; returns where the tub sits
    const hanger = (cx, cz, ringY, drop) => {
      box(cx, cz, 46, 46, ringY - 30, ringY, IRON);
      const baseY = ringY - 30 - drop - RIM;
      for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + k * 2 * Math.PI / 3; bar([cx, ringY - 30, cz], [cx + Math.cos(a) * RAD, baseY + RIM, cz + Math.sin(a) * RAD], 14, IRON); }
      return [cx, baseY, cz];
    };
    const tubAt = fn({ box, bar, chain, hanger });
    const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
    const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
      polys, lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: new Uint32Array(0) });
    return { name, bytes, faces: polys.length, points: np, tub: { at: tubAt.map(Math.round), scale: S } };
  };
  return [
    // a wooden post on a stone foot, an iron arm out from its top held by a stepped brace; the tub hangs from the arm's end
    build('Hanging planter on a post', ({ box, chain, hanger }) => {
      box(0, 0, 220, 220, 0, 100, STONE); box(0, 0, 100, 100, 100, 2350, WOOD); box(0, 0, 140, 140, 2350, 2400, WOOD);
      box(0, 330, 40, 560, 2180, 2220, IRON);
      for (let k = 0; k < 4; k++) box(0, 65 + k * 34, 24, 34, 2010 + k * 42, 2052 + k * 42, IRON);   // the brace, stepping up and out
      box(0, 580, 30, 30, 2120, 2180, IRON); chain(0, 580, 2000, 2120);
      return hanger(0, 580, 2000, 420);
    }),
    // an iron bracket off a wall: a plate, a scroll arm held by a stepped brace, a curl at its end; the tub hangs from it
    build('Hanging planter on a wall bracket', ({ box, chain, hanger }) => {
      box(0, 20, 120, 40, 1600, 1950, LAMP);   // (the bracket in the street lamp's colour; the chains stay iron)
      box(0, 260, 36, 480, 1900, 1936, LAMP);
      for (let k = 0; k < 5; k++) box(0, 52 + k * 28, 22, 28, 1620 + k * 52, 1665 + k * 52, LAMP);
      box(0, 490, 30, 30, 1850, 1936, LAMP); chain(0, 470, 1770, 1900);
      return hanger(0, 470, 1770, 380);
    }),
  ];
};
// More planters, standing on the ground (y = 0 the ground):
// - a long trough with rounded corners, in the island tub's wood with its bands; the island's flower tub, scaled down, is
//   sunk in it three times along its length by the page (tubs.at), so only its leaves and flowers show over the rim
// - a round wooden tub (eight-sided, the tub's wood and bands) with soil, for one of the island's own plants (plant.at)
// window.makeMorePlanters(L, pal, { wood, band }) → [{ name, bytes, faces, points, tubs?: { at: [[x, y, z], …], scale }, plant?: { at, model, scale } }]
window.makeMorePlanters = (L, pal, o = {}) => {
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const ramp = (r, g, b, len) => ((len & 255) << 8) | (near(r, g, b) & 0xf0);
  const WOOD = o.wood ?? ramp(110, 70, 40, 16), BAND = o.band ?? ramp(60, 45, 25, 16), SOIL = ramp(70, 45, 25, 8), CACTUS = ramp(70, 130, 60, 12), BLOOM = ramp(230, 110, 150, 8);
  const build = (name, fn) => {
    const P = [], N = [], polys = [];
    const pt = (x, y, z, nx, ny, nz) => { P.push(Math.round(x), Math.round(y), Math.round(z), 0); const l = Math.hypot(nx, ny, nz) || 1; N.push(Math.round(nx / l * 16384), Math.round(ny / l * 16384), Math.round(nz / l * 16384), 0); return P.length / 4 - 1; };
    const face = (vs, nn, col) => {   // a quad or a triangle, turned to face nn
      const [a, b, c] = vs, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (cr[0] * nn[0] + cr[1] * nn[1] + cr[2] * nn[2] < 0) vs = vs.slice().reverse();
      const ix = vs.map(q => pt(...q, ...nn));
      polys.push(ix.length === 4 ? { type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], col, ix[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, ix[0]]), blk: 2 });
    };
    // a wall round a closed outline (xz points), from y0 to y1, the top outline grown by `grow`; faces facing out from (cx, cz)
    const wall = (ring, y0, y1, col, cx = 0, cz = 0, grow = 0) => {
      for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], m = [(p[0] + q[0]) / 2 - cx, (p[1] + q[1]) / 2 - cz];
        const g = (r, k) => { const dx = r[0] - cx, dz = r[1] - cz, l = Math.hypot(dx, dz) || 1; return [r[0] + dx / l * k, r[1] + dz / l * k]; }, P1 = g(p, grow), Q1 = g(q, grow);
        face([[p[0], y0, p[1]], [q[0], y0, q[1]], [Q1[0], y1, Q1[1]], [P1[0], y1, P1[1]]], [m[0], 0, m[1]], col); }
    };
    // a flat ring between two outlines (same count) at y, facing up
    const lid = (outer, inner, y, col) => { for (let i = 0; i < outer.length; i++) { const j = (i + 1) % outer.length; face([[outer[i][0], y, outer[i][1]], [outer[j][0], y, outer[j][1]], [inner[j][0], y, inner[j][1]], [inner[i][0], y, inner[i][1]]], [0, 1, 0], col); } };
    // a ribbed tube from a to b (radius r, its ribs every other corner a little in), a dome at b's end
    const tube = (a, b, r, seg, col, dome) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), t = d.map(v => v / l), up = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const u0 = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], ul = Math.hypot(...u0), u = u0.map(v => v / ul), w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
      const at = (c, k, rr) => { const an = k / seg * Math.PI * 2, rk = rr * (k % 2 ? 0.8 : 1); return [c[0] + (u[0] * Math.cos(an) + w[0] * Math.sin(an)) * rk, c[1] + (u[1] * Math.cos(an) + w[1] * Math.sin(an)) * rk, c[2] + (u[2] * Math.cos(an) + w[2] * Math.sin(an)) * rk]; };
      for (let k = 0; k < seg; k++) { const A = at(a, k, r), B = at(a, k + 1, r), C = at(b, k + 1, r), D = at(b, k, r), mid = [(A[0] + C[0]) / 2 - (a[0] + b[0]) / 2, (A[1] + C[1]) / 2 - (a[1] + b[1]) / 2, (A[2] + C[2]) / 2 - (a[2] + b[2]) / 2]; face([A, B, C, D], mid, col); }
      if (dome) { const tip = [b[0] + t[0] * r * 0.75, b[1] + t[1] * r * 0.75, b[2] + t[2] * r * 0.75]; for (let k = 0; k < seg; k++) { const A = at(b, k, r), B = at(b, k + 1, r), mid = [(A[0] + B[0]) / 2 - b[0] + t[0] * r * 0.4, (A[1] + B[1]) / 2 - b[1] + t[1] * r * 0.4, (A[2] + B[2]) / 2 - b[2] + t[2] * r * 0.4]; face([A, B, tip], mid, col); } }
    };
    const extra = fn({ face, wall, lid, tube });
    const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
    const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
      polys, lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: new Uint32Array(0) });
    return { name, bytes, faces: polys.length, points: np, ...(extra || {}) };
  };
  // a rounded rectangle's outline: half sizes hx, hz, corner radius r, n steps per corner (two: with three tubs in it, under the game's 550 points)
  const rrect = (hx, hz, r, n = 2) => { const out = []; for (const [cx, cz, a0] of [[hx - r, hz - r, 0], [-(hx - r), hz - r, 90], [-(hx - r), -(hz - r), 180], [hx - r, -(hz - r), 270]]) for (let k = 0; k <= n; k++) { const a = (a0 + k * 90 / n) * Math.PI / 180; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } return out; };
  const circle = (r, n = 8) => Array.from({ length: n }, (_, k) => [Math.cos((k + 0.5) / n * Math.PI * 2) * r, Math.sin((k + 0.5) / n * Math.PI * 2) * r]);
  const TS = 0.6;   // the island's tub in the trough, scaled
  return [
    build('Long planter', ({ wall, lid, face }) => {
      const H = 430, out0 = rrect(830, 260, 110), out1 = rrect(850, 280, 120), inn = rrect(805, 235, 90);
      wall(out0, 0, 60, WOOD); wall(rrect(856, 286, 122), 60, 110, BAND);   // the foot, its band
      wall(out0, 110, H - 110, WOOD, 0, 0, 20); wall(rrect(862, 292, 126), H - 110, H - 60, BAND); wall(out1, H - 60, H, WOOD);
      lid(out1, inn, H, WOOD); face([[-805, H - 40, -235], [805, H - 40, -235], [805, H - 40, 235], [-805, H - 40, 235]], [0, 1, 0], SOIL);
      return { tubs: { at: [-560, 0, 560].map(x => [x, H - 25 - Math.round(372 * TS), 0]), scale: TS } };
    }),
    // a round wooden tub with soil, for one of the island's own plants (the page plants it: plant.at, scaled; the island's
    // round tree by default, small, as a clipped tree in a tub)
    build('Potted tree', ({ wall, lid, face }) => {
      const H = 360, base = circle(300), mid = circle(320), top = circle(340), inn = circle(290);
      wall(base, 0, 50, WOOD); wall(circle(326), 50, 95, BAND); wall(mid, 95, H - 95, WOOD, 0, 0, 14); wall(circle(346), H - 95, H - 50, BAND); wall(top, H - 50, H, WOOD);
      lid(top, inn, H, WOOD); for (let k = 0; k < 8; k++) { const a = inn[k], b = inn[(k + 1) % 8]; face([[a[0], H - 30, a[1]], [b[0], H - 30, b[1]], [0, H - 30, 0]], [0, 1, 0], SOIL); }
      return { plant: { at: [0, H - 40, 0], model: 0, scale: 0.38 } };
    }),
  ];
};
// Plants of our own, in the game's way (one rigid bone, faces in colour ramps shaded by their normals, low-poly):
// - a leafy plant in the round wooden tub: broad leaves fanning out and arching over, each two triangles folded along its
//   midrib per stretch (one half catching the light, the other not), both sides drawn (the game's faces are one-sided)
// - a sakura tree: a dark crooked trunk splitting into spreading limbs, clouds of blossom in two pinks (lumpy rounded
//   clusters, each a little different), a few petals fallen on the ground round it
// window.makeGardenPlants(L, pal, { wood, band, leaf1, leaf2, bark, pink1, pink2 }) → [{ name, bytes, faces, points }]  (colours: ramp words, len << 8 | first index)
window.makeGardenPlants = (L, pal, o = {}) => {
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const ramp = (r, g, b, len) => ((len & 255) << 8) | (near(r, g, b) & 0xf0);
  const WOOD = o.wood ?? ramp(110, 70, 40, 16), BAND = o.band ?? ramp(60, 45, 25, 16), SOIL = ramp(70, 45, 25, 8);
  // the colours: as the page passes them (the island's own ramps: its plants' greens, a stretch of a red ramp up to its pink), else the nearest
  const LEAF1 = o.leaf1 ?? ramp(90, 150, 60, 12), LEAF2 = o.leaf2 ?? ramp(50, 110, 45, 12), BARK = o.bark ?? ramp(70, 45, 40, 12), PINK1 = o.pink1 ?? ramp(245, 180, 205, 10), PINK2 = o.pink2 ?? ramp(225, 130, 175, 10);
  let seed = 7; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const build = (name, fn) => {
    const P = [], N = [], polys = [];
    const pt = (x, y, z, nx, ny, nz) => { P.push(Math.round(x), Math.round(y), Math.round(z), 0); const l = Math.hypot(nx, ny, nz) || 1; N.push(Math.round(nx / l * 16384), Math.round(ny / l * 16384), Math.round(nz / l * 16384), 0); return P.length / 4 - 1; };
    const face = (vs, nn, col) => {
      const [a, b, c] = vs, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (!nn) nn = cr; if (cr[0] * nn[0] + cr[1] * nn[1] + cr[2] * nn[2] < 0) vs = vs.slice().reverse();
      const ix = vs.map(q => pt(...q, ...nn));
      polys.push(ix.length === 4 ? { type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], col, ix[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, ix[0]]), blk: 2 });
    };
    const twoSided = (vs, nn, col) => { if (!nn) { const [p, q, r] = vs, u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]]; nn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (nn[1] < 0) nn = nn.map(x => -x); } face(vs, nn, col); face(vs, nn.map(v => -v), col); };   // (its normal: the face's own, the upper side)
    const wall = (ring, y0, y1, col, grow = 0) => {
      for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        const g = (r, k) => { const l = Math.hypot(r[0], r[1]) || 1; return [r[0] + r[0] / l * k, r[1] + r[1] / l * k]; }, P1 = g(p, grow), Q1 = g(q, grow);
        face([[p[0], y0, p[1]], [q[0], y0, q[1]], [Q1[0], y1, Q1[1]], [P1[0], y1, P1[1]]], [m[0], 0, m[1]], col); }
    };
    const lid = (outer, inner, y, col) => { for (let i = 0; i < outer.length; i++) { const j = (i + 1) % outer.length; face([[outer[i][0], y, outer[i][1]], [outer[j][0], y, outer[j][1]], [inner[j][0], y, inner[j][1]], [inner[i][0], y, inner[i][1]]], [0, 1, 0], col); } };
    // a limb from a to b, tapering r0 to r1, `seg` sides (no ends: the next limb or a blossom covers them)
    const limb = (a, b, r0, r1, seg, col) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), t = d.map(v => v / l), up = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const u0 = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], ul = Math.hypot(...u0), u = u0.map(v => v / ul), w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
      const at = (c, k, r) => { const an = k / seg * Math.PI * 2; return [0, 1, 2].map(i => c[i] + (u[i] * Math.cos(an) + w[i] * Math.sin(an)) * r); };
      for (let k = 0; k < seg; k++) { const A = at(a, k, r0), B = at(a, k + 1, r0), C = at(b, k + 1, r1), D = at(b, k, r1), an = (k + 0.5) / seg * Math.PI * 2; face([A, B, C, D], [0, 1, 2].map(i => u[i] * Math.cos(an) + w[i] * Math.sin(an)), col); }
    };
    // a lumpy rounded cluster (a blossom cloud): a flattened ball, its radius wobbling by direction (its own each time)
    const cloud = (cx, cy, cz, r, col, sy = 0.72, seg = 5, rings = 3) => {
      const ph0 = rnd() * 6.28, wob = Array.from({ length: (rings + 1) * (seg + 1) }, () => 0.8 + rnd() * 0.4);
      const at = (j, i) => { const ph = Math.PI * j / rings, th = 2 * Math.PI * i / seg + ph0, k = wob[j * (seg + 1) + (i % seg)] * (j === 0 || j === rings ? 1 : 1); return [cx + r * k * Math.sin(ph) * Math.cos(th), cy + r * sy * k * Math.cos(ph), cz + r * k * Math.sin(ph) * Math.sin(th)]; };
      for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
        const a = at(j, i), b = at(j, i + 1), c = at(j + 1, i + 1), d = at(j + 1, i), m = [(a[0] + c[0]) / 2 - cx, (a[1] + c[1]) / 2 - cy, (a[2] + c[2]) / 2 - cz];
        if (j === 0) face([a, c, d], m, col); else if (j === rings - 1) face([a, b, c], m, col); else face([a, b, c, d], m, col);
      }
    };
    fn({ face, twoSided, wall, lid, limb, cloud });
    const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
    if (np > 550 || polys.length > 550) throw new Error(`${name}: ${np} points, ${polys.length} faces (the game draws at most 550 of each)`);
    const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
      polys, lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: new Uint32Array(0) });
    return { name, bytes, faces: polys.length, points: np };
  };
  const circle = (r, n = 8) => Array.from({ length: n }, (_, k) => [Math.cos((k + 0.5) / n * Math.PI * 2) * r, Math.sin((k + 0.5) / n * Math.PI * 2) * r]);
  return [
    build('Leafy plant', ({ face, twoSided, wall, lid }) => {
      const H = 360, inn = circle(290);
      wall(circle(300), 0, 50, WOOD); wall(circle(326), 50, 95, BAND); wall(circle(320), 95, H - 95, WOOD, 14); wall(circle(346), H - 95, H - 50, BAND); wall(circle(340), H - 50, H, WOOD);
      lid(circle(340), inn, H, WOOD); for (let k = 0; k < 8; k++) { const a = inn[k], b = inn[(k + 1) % 8]; face([[a[0], H - 30, a[1]], [b[0], H - 30, b[1]], [0, H - 30, 0]], [0, 1, 0], SOIL); }
      // the leaves: nine, every other a little longer and darker, rising from the middle and arching out and over
      const y0 = H - 30, n = 9;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + (rnd() - 0.5) * 0.3, long = i % 2 === 0, Lf = (long ? 560 : 430) * (0.9 + rnd() * 0.2), w = long ? 95 : 80, col = long ? LEAF2 : LEAF1;
        const dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx, rise = long ? 0.62 : 0.5;
        const B = [dx * 25, y0, dz * 25], M = [dx * Lf * 0.45, y0 + Lf * rise, dz * Lf * 0.45], T = [dx * Lf * 0.95, y0 + Lf * (rise - 0.18), dz * Lf * 0.95];   // up, then over and down
        const Ml = [M[0] + sx * w, M[1] - 18, M[2] + sz * w], Mr = [M[0] - sx * w, M[1] - 18, M[2] - sz * w], Mc = [M[0], M[1] + 14, M[2]];   // the midrib a little raised: the leaf folded
        twoSided([B, Mc, Ml], null, col); twoSided([B, Mr, Mc], null, col); twoSided([Ml, Mc, T], null, col); twoSided([Mc, Mr, T], null, col);
      }
    }),
    build('Sakura tree', ({ face, limb, cloud }) => {
      // the trunk: up with a lean, then three limbs spreading out and up, each forking once
      const T0 = [0, 0, 0], T1 = [60, 900, 30], T2 = [-40, 1500, -20];
      limb(T0, T1, 150, 115, 5, BARK); limb(T1, T2, 115, 90, 5, BARK);
      const tips = [];
      for (const [ax, az, len, up] of [[1, 0.2, 950, 0.45], [-0.7, 0.75, 900, 0.5], [-0.4, -0.9, 850, 0.42]]) {
        const l = Math.hypot(ax, az), dx = ax / l, dz = az / l, A = [T2[0] + dx * len, T2[1] + len * up, T2[2] + dz * len];
        limb(T2, A, 85, 50, 5, BARK);
        const B1 = [A[0] + dx * 380 - dz * 200, A[1] + 260, A[2] + dz * 380 + dx * 200], B2 = [A[0] + dx * 300 + dz * 220, A[1] + 340, A[2] + dz * 300 - dx * 220];
        limb(A, B1, 45, 25, 3, BARK); limb(A, B2, 45, 25, 3, BARK); tips.push(B1, B2);
      }
      // the blossom: a big cloud over the middle and one on each fork's tip
      cloud(T2[0], T2[1] + 700, T2[2], 820, PINK1, 0.7);
      tips.forEach((p, i) => cloud(p[0], p[1] + 160, p[2], i % 2 ? 560 : 640, i % 2 ? PINK2 : PINK1, 0.68));   // (seven clouds: the game's 550 points)
      // petals fallen round its foot
      for (let k = 0; k < 6; k++) { const a = rnd() * 6.28, r = 600 + rnd() * 900, x = Math.cos(a) * r, z = Math.sin(a) * r; face([[x, 3, z], [x + 60, 3, z + 25], [x + 15, 3, z + 55]], [0, 1, 0], k % 2 ? PINK1 : PINK2); }
    }),
  ];
};
// A sakura made as the game makes its trees (the island's round tree, model 0): points shared between faces with one smooth
// normal each (so the light runs across it in a gradient, no facets, no cracks), rounded clusters of eight-sided rings
// stacked and turned half a step each, joined by triangles, the colour ramp used from its dark end underneath to its light
// end on top; the trunk the island tree's own wood
// window.makeSakuraGameStyle(L, pal, { blossom, trunk }) → { name, bytes, faces, points }
window.makeSakuraGameStyle = (L, pal, o = {}) => {
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const BLOSSOM = o.blossom ?? ((12 << 8) | (near(240, 160, 160) - 11)), TRUNK = o.trunk ?? ((16 << 8) | (near(110, 70, 40) & 0xf0));
  let seed = 11; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const P = [], N = [], polys = [];
  const vtx = (x, y, z, n) => { P.push(Math.round(x), Math.round(y), Math.round(z), 0); const l = Math.hypot(...n) || 1; N.push(Math.round(n[0] / l * 16384), Math.round(n[1] / l * 16384), Math.round(n[2] / l * 16384), 0); return P.length / 4 - 1; };
  const at = i => [P[i * 4], P[i * 4 + 1], P[i * 4 + 2]], nm = i => [N[i * 4], N[i * 4 + 1], N[i * 4 + 2]];
  // a triangle or quad of shared points, wound to face the way its points' normals say (gouraud)
  const poly = (ix, col) => {
    const [a, b, c] = ix.map(at), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const ns = ix.map(nm).reduce((s2, q) => [s2[0] + q[0], s2[1] + q[1], s2[2] + q[2]], [0, 0, 0]); if (cr[0] * ns[0] + cr[1] * ns[1] + cr[2] * ns[2] < 0) ix = ix.slice().reverse();
    polys.push(ix.length === 4 ? { type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], col, ix[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, ix[0]]), blk: 2 });
  };
  // a rounded cluster: a point under, rings of eight (each turned half a step from the last, a little uneven), a point on top
  const RINGS = [[-0.82, 0.58], [-0.25, 0.98], [0.38, 0.9], [0.82, 0.48]];
  const blob = (cx, cy, cz, r, sy, col) => {
    const ry = r * sy, en = (x, y, z) => [(x - cx) / (r * r), (y - cy) / (ry * ry), (z - cz) / (r * r)], th0 = rnd() * 6.28;
    const bot = vtx(cx, cy - ry, cz, [0, -1, 0]), top = vtx(cx, cy + ry * 1.02, cz, [0, 1, 0]);
    const rings = RINGS.map(([v, rf], j) => Array.from({ length: 8 }, (_, k) => { const th = th0 + (k + (j % 2) * 0.5) / 8 * Math.PI * 2, w = rf * r * (0.9 + rnd() * 0.2), x = cx + Math.cos(th) * w, y = cy + v * ry, z = cz + Math.sin(th) * w; return vtx(x, y, z, en(x, y, z)); }));
    for (let k = 0; k < 8; k++) poly([bot, rings[0][(k + 1) % 8], rings[0][k]], col);
    for (let j = 0; j < rings.length - 1; j++) { const A = rings[j], B = rings[j + 1], sh = j % 2 === 0;
      for (let k = 0; k < 8; k++) { const k1 = (k + 1) % 8; if (sh) { poly([A[k], A[k1], B[k]], col); poly([A[k1], B[k1], B[k]], col); } else { poly([B[k], B[k1], A[k]], col); poly([B[k1], A[k1], A[k]], col); } } }   // (the turned ring below: its point k sits between the next ring's k and k+1)
    const R3 = rings[rings.length - 1]; for (let k = 0; k < 8; k++) poly([top, R3[k], R3[(k + 1) % 8]], col);
  };
  // a limb of shared rings (smooth round): from a to b, tapering, `seg` sides
  const limb = (pts, rs, seg, col) => {
    const ringAt = (c, t, r) => { const up = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u0 = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], ul = Math.hypot(...u0), u = u0.map(v => v / ul), w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
      return Array.from({ length: seg }, (_, k) => { const an = k / seg * Math.PI * 2, d = [0, 1, 2].map(i => u[i] * Math.cos(an) + w[i] * Math.sin(an)); return vtx(c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r, d); }); };
    const dir = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return d.map(v => v / l); };
    const rings = pts.map((p, i) => ringAt(p, dir(pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]), rs[i]));   // (each ring square to the limb there)
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) poly([rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]], col);
  };
  // the trunk: up with a lean, a bend, the limbs out to the clusters' middles (hidden inside them)
  limb([[0, 0, 0], [60, 800, 30], [-30, 1450, 0]], [130, 100, 80], 6, TRUNK);
  const lobes = [0, 1, 2, 3].map(k => { const a = k * Math.PI / 2 + 0.4 + (rnd() - 0.5) * 0.5, d = 820 + rnd() * 160; return [Math.cos(a) * d, 1700 + rnd() * 200, Math.sin(a) * d]; });
  for (const c of lobes) limb([[-30, 1400, 0], [c[0] * 0.55, c[1] - 120, c[2] * 0.55], c], [70, 50, 32], 5, TRUNK);
  // the crown: a big middle, four lobes round it, one on top a little off
  blob(-30, 2050, 0, 920, 0.58, BLOSSOM);
  for (const c of lobes) blob(c[0], c[1], c[2], 600 + rnd() * 90, 0.62, BLOSSOM);
  blob(90, 2480, -70, 560, 0.6, BLOSSOM);
  const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
  if (np > 550 || polys.length > 550) throw new Error(`sakura: ${np} points, ${polys.length} faces (the game draws at most 550 of each)`);
  const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
    polys, lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: new Uint32Array(0) });
  return { name: 'Sakura tree (game style)', bytes, faces: polys.length, points: np };
};
// An autumn tree, made the same way (shared points, smooth normals, rings of eight turned half a step): a taller rounder
// crown than the sakura's, its clusters gold, rust and red, a straight trunk with limbs into them, leaves fallen round it
// window.makeAutumnTree(L, pal, { gold, rust, red, trunk }) → { name, bytes, faces, points }
window.makeAutumnTree = (L, pal, o = {}) => {
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const GOLD = o.gold ?? ((12 << 8) | (near(236, 204, 128) - 11)), RUST = o.rust ?? ((12 << 8) | (near(224, 192, 152) - 11)), RED = o.red ?? ((10 << 8) | (near(172, 84, 84) - 9)), TRUNK = o.trunk ?? ((16 << 8) | (near(110, 70, 40) & 0xf0));
  let seed = 23; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const P = [], N = [], polys = [];
  const vtx = (x, y, z, n) => { P.push(Math.round(x), Math.round(y), Math.round(z), 0); const l = Math.hypot(...n) || 1; N.push(Math.round(n[0] / l * 16384), Math.round(n[1] / l * 16384), Math.round(n[2] / l * 16384), 0); return P.length / 4 - 1; };
  const at = i => [P[i * 4], P[i * 4 + 1], P[i * 4 + 2]], nm = i => [N[i * 4], N[i * 4 + 1], N[i * 4 + 2]];
  // a triangle or quad of shared points, wound to face the way its points' normals say (gouraud)
  const poly = (ix, col) => {
    const [a, b, c] = ix.map(at), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const ns = ix.map(nm).reduce((s2, q) => [s2[0] + q[0], s2[1] + q[1], s2[2] + q[2]], [0, 0, 0]); if (cr[0] * ns[0] + cr[1] * ns[1] + cr[2] * ns[2] < 0) ix = ix.slice().reverse();
    polys.push(ix.length === 4 ? { type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], col, ix[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, ix[0]]), blk: 2 });
  };
  // a rounded cluster: a point under, rings of eight (each turned half a step from the last, a little uneven), a point on top
  const RINGS = [[-0.82, 0.58], [-0.25, 0.98], [0.38, 0.9], [0.82, 0.48]];
  const blob = (cx, cy, cz, r, sy, col) => {
    const ry = r * sy, en = (x, y, z) => [(x - cx) / (r * r), (y - cy) / (ry * ry), (z - cz) / (r * r)], th0 = rnd() * 6.28;
    const bot = vtx(cx, cy - ry, cz, [0, -1, 0]), top = vtx(cx, cy + ry * 1.02, cz, [0, 1, 0]);
    const rings = RINGS.map(([v, rf], j) => Array.from({ length: 8 }, (_, k) => { const th = th0 + (k + (j % 2) * 0.5) / 8 * Math.PI * 2, w = rf * r * (0.9 + rnd() * 0.2), x = cx + Math.cos(th) * w, y = cy + v * ry, z = cz + Math.sin(th) * w; return vtx(x, y, z, en(x, y, z)); }));
    for (let k = 0; k < 8; k++) poly([bot, rings[0][(k + 1) % 8], rings[0][k]], col);
    for (let j = 0; j < rings.length - 1; j++) { const A = rings[j], B = rings[j + 1], sh = j % 2 === 0;
      for (let k = 0; k < 8; k++) { const k1 = (k + 1) % 8; if (sh) { poly([A[k], A[k1], B[k]], col); poly([A[k1], B[k1], B[k]], col); } else { poly([B[k], B[k1], A[k]], col); poly([B[k1], A[k1], A[k]], col); } } }   // (the turned ring below: its point k sits between the next ring's k and k+1)
    const R3 = rings[rings.length - 1]; for (let k = 0; k < 8; k++) poly([top, R3[k], R3[(k + 1) % 8]], col);
  };
  // a limb of shared rings (smooth round): from a to b, tapering, `seg` sides
  const limb = (pts, rs, seg, col) => {
    const ringAt = (c, t, r) => { const up = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u0 = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], ul = Math.hypot(...u0), u = u0.map(v => v / ul), w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
      return Array.from({ length: seg }, (_, k) => { const an = k / seg * Math.PI * 2, d = [0, 1, 2].map(i => u[i] * Math.cos(an) + w[i] * Math.sin(an)); return vtx(c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r, d); }); };
    const dir = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return d.map(v => v / l); };
    const rings = pts.map((p, i) => ringAt(p, dir(pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]), rs[i]));   // (each ring square to the limb there)
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) poly([rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]], col);
  };
  // the trunk: nearly straight, a little bend; limbs out and up into the side clusters
  limb([[0, 0, 0], [-40, 900, 20], [20, 1700, -10]], [140, 110, 85], 6, TRUNK);
  const sides = [0, 1, 2, 3].map(k => { const a = k * Math.PI / 2 + 0.8 + (rnd() - 0.5) * 0.4, d = 620 + rnd() * 120; return [Math.cos(a) * d, 1750 + rnd() * 350, Math.sin(a) * d]; });
  for (const c of sides) limb([[0, 1350, 0], [c[0] * 0.5, c[1] - 200, c[2] * 0.5], c], [70, 50, 30], 5, TRUNK);
  // the crown: three up the middle (the widest low, smaller up top), four round its sides, the colours mixed
  blob(0, 1900, 0, 820, 0.62, RUST); blob(-40, 2450, 30, 700, 0.6, GOLD); blob(30, 2900, -20, 480, 0.62, RED);
  sides.forEach((c, i) => blob(c[0], c[1], c[2], 520 + rnd() * 90, 0.66, [GOLD, RED, GOLD, RUST][i]));
  // leaves fallen round its foot: small flat diamonds in the three colours
  for (let k = 0; k < 7; k++) { const a = rnd() * 6.28, r = 450 + rnd() * 900, x = Math.cos(a) * r, z = Math.sin(a) * r, t = rnd() * 3.14, dx = Math.cos(t) * 55, dz = Math.sin(t) * 55;
    const ix = [vtx(x - dx, 4, z - dz, [0, 1, 0]), vtx(x - dz * 0.5, 6, z + dx * 0.5, [0, 1, 0]), vtx(x + dx, 4, z + dz, [0, 1, 0]), vtx(x + dz * 0.5, 6, z - dx * 0.5, [0, 1, 0])]; poly(ix, [GOLD, RED, RUST][k % 3]); }
  const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
  if (np > 550 || polys.length > 550) throw new Error(`autumn tree: ${np} points, ${polys.length} faces (the game draws at most 550 of each)`);
  const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
    polys, lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: new Uint32Array(0) });
  return { name: 'Autumn tree', bytes, faces: polys.length, points: np };
};
// A pine, made the same way (shared points, smooth normals): a straight trunk and six cone tiers up it, each smaller, its
// lower edge sixteen points long and short by turns and drooping a little (the boughs), its underside darker
// window.makePineTree(L, pal, { needles, trunk }) → { name, bytes, faces, points }
window.makePineTree = (L, pal, o = {}) => {
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const NEEDLES = o.needles ?? ((16 << 8) | (near(68, 92, 60) & 0xf0)), TRUNK = o.trunk ?? ((16 << 8) | (near(110, 70, 40) & 0xf0));
  let seed = 31; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const P = [], N = [], polys = [];
  const vtx = (x, y, z, n) => { P.push(Math.round(x), Math.round(y), Math.round(z), 0); const l = Math.hypot(...n) || 1; N.push(Math.round(n[0] / l * 16384), Math.round(n[1] / l * 16384), Math.round(n[2] / l * 16384), 0); return P.length / 4 - 1; };
  const at = i => [P[i * 4], P[i * 4 + 1], P[i * 4 + 2]], nm = i => [N[i * 4], N[i * 4 + 1], N[i * 4 + 2]];
  // a triangle or quad of shared points, wound to face the way its points' normals say (gouraud)
  const poly = (ix, col) => {
    const [a, b, c] = ix.map(at), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const ns = ix.map(nm).reduce((s2, q) => [s2[0] + q[0], s2[1] + q[1], s2[2] + q[2]], [0, 0, 0]); if (cr[0] * ns[0] + cr[1] * ns[1] + cr[2] * ns[2] < 0) ix = ix.slice().reverse();
    polys.push(ix.length === 4 ? { type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], col, ix[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, ix[0]]), blk: 2 });
  };
  // a rounded cluster: a point under, rings of eight (each turned half a step from the last, a little uneven), a point on top
  const RINGS = [[-0.82, 0.58], [-0.25, 0.98], [0.38, 0.9], [0.82, 0.48]];
  const blob = (cx, cy, cz, r, sy, col) => {
    const ry = r * sy, en = (x, y, z) => [(x - cx) / (r * r), (y - cy) / (ry * ry), (z - cz) / (r * r)], th0 = rnd() * 6.28;
    const bot = vtx(cx, cy - ry, cz, [0, -1, 0]), top = vtx(cx, cy + ry * 1.02, cz, [0, 1, 0]);
    const rings = RINGS.map(([v, rf], j) => Array.from({ length: 8 }, (_, k) => { const th = th0 + (k + (j % 2) * 0.5) / 8 * Math.PI * 2, w = rf * r * (0.9 + rnd() * 0.2), x = cx + Math.cos(th) * w, y = cy + v * ry, z = cz + Math.sin(th) * w; return vtx(x, y, z, en(x, y, z)); }));
    for (let k = 0; k < 8; k++) poly([bot, rings[0][(k + 1) % 8], rings[0][k]], col);
    for (let j = 0; j < rings.length - 1; j++) { const A = rings[j], B = rings[j + 1], sh = j % 2 === 0;
      for (let k = 0; k < 8; k++) { const k1 = (k + 1) % 8; if (sh) { poly([A[k], A[k1], B[k]], col); poly([A[k1], B[k1], B[k]], col); } else { poly([B[k], B[k1], A[k]], col); poly([B[k1], A[k1], A[k]], col); } } }   // (the turned ring below: its point k sits between the next ring's k and k+1)
    const R3 = rings[rings.length - 1]; for (let k = 0; k < 8; k++) poly([top, R3[k], R3[(k + 1) % 8]], col);
  };
  // a limb of shared rings (smooth round): from a to b, tapering, `seg` sides
  const limb = (pts, rs, seg, col) => {
    const ringAt = (c, t, r) => { const up = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u0 = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], ul = Math.hypot(...u0), u = u0.map(v => v / ul), w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
      return Array.from({ length: seg }, (_, k) => { const an = k / seg * Math.PI * 2, d = [0, 1, 2].map(i => u[i] * Math.cos(an) + w[i] * Math.sin(an)); return vtx(c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r, d); }); };
    const dir = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return d.map(v => v / l); };
    const rings = pts.map((p, i) => ringAt(p, dir(pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]), rs[i]));   // (each ring square to the limb there)
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) poly([rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]], col);
  };
  limb([[0, 0, 0], [10, 1800, 0], [0, 3700, 0]], [130, 95, 40], 6, TRUNK);
  // a tier: a point under (on the trunk), the boughs' edge (16, long and short, the long ones lower), a ring half way up, a tip
  const tier = (y0, R, h, col) => {
    const th0 = rnd() * 6.28, slope = R / h;
    const under = vtx(0, y0 + 90, 0, [0, -1, 0]), tip = vtx(0, y0 + h, 0, [0, 1, 0]);
    const edge = Array.from({ length: 16 }, (_, k) => { const th = th0 + k / 16 * Math.PI * 2, long = k % 2 === 0, r = R * (long ? 1 : 0.74) * (0.94 + rnd() * 0.12), x = Math.cos(th) * r, z = Math.sin(th) * r; return vtx(x, y0 - (long ? 70 : 0), z, [Math.cos(th), slope * 0.9, Math.sin(th)]); });
    const mid = Array.from({ length: 16 }, (_, k) => { const th = th0 + k / 16 * Math.PI * 2, r = R * 0.5; return vtx(Math.cos(th) * r, y0 + h * 0.5, Math.sin(th) * r, [Math.cos(th), slope * 1.1, Math.sin(th)]); });
    const below = Array.from({ length: 16 }, (_, k) => { const p = [P[edge[k] * 4], P[edge[k] * 4 + 1], P[edge[k] * 4 + 2]]; return vtx(p[0], p[1] - 1, p[2], [p[0] * 0.0004, -1, p[2] * 0.0004]); });   // (its underside: the same edge, facing down)
    for (let k = 0; k < 16; k++) { const k1 = (k + 1) % 16; poly([edge[k], edge[k1], mid[k1], mid[k]], col); poly([mid[k], mid[k1], tip], col); poly([below[k1], below[k], under], col); }
  };
  for (let i = 0; i < 6; i++) tier(700 + i * 520, 1150 - i * 165, 950 - i * 70, NEEDLES);
  const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
  if (np > 550 || polys.length > 550) throw new Error(`pine: ${np} points, ${polys.length} faces (the game draws at most 550 of each)`);
  const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
    polys, lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: new Uint32Array(0) });
  return { name: 'Pine tree', bytes, faces: polys.length, points: np };
};
// A palm, made the same way (shared points, smooth normals): a trunk curving up in swelling rings, a crown of long fronds
// arching up and drooping over (each folded along its midrib, both sides drawn: they're seen from under), coconuts under it
// window.makePalmTree(L, pal, { frond1, frond2, trunk, nut }) → { name, bytes, faces, points }
window.makePalmTree = (L, pal, o = {}) => {
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const FROND1 = o.frond1 ?? ((16 << 8) | (near(56, 84, 72) & 0xf0)), FROND2 = o.frond2 ?? ((12 << 8) | (near(76, 104, 68) & 0xf0)), TRUNK = o.trunk ?? ((16 << 8) | (near(110, 70, 40) & 0xf0)), NUT = o.nut ?? ((10 << 8) | (near(112, 64, 44) & 0xf0));
  let seed = 41; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const P = [], N = [], polys = [];
  const vtx = (x, y, z, n) => { P.push(Math.round(x), Math.round(y), Math.round(z), 0); const l = Math.hypot(...n) || 1; N.push(Math.round(n[0] / l * 16384), Math.round(n[1] / l * 16384), Math.round(n[2] / l * 16384), 0); return P.length / 4 - 1; };
  const at = i => [P[i * 4], P[i * 4 + 1], P[i * 4 + 2]], nm = i => [N[i * 4], N[i * 4 + 1], N[i * 4 + 2]];
  // a triangle or quad of shared points, wound to face the way its points' normals say (gouraud)
  const poly = (ix, col) => {
    const [a, b, c] = ix.map(at), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const ns = ix.map(nm).reduce((s2, q) => [s2[0] + q[0], s2[1] + q[1], s2[2] + q[2]], [0, 0, 0]); if (cr[0] * ns[0] + cr[1] * ns[1] + cr[2] * ns[2] < 0) ix = ix.slice().reverse();
    polys.push(ix.length === 4 ? { type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], col, ix[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, ix[0]]), blk: 2 });
  };
  let spriteUsed = false;
  const tpoly = (ix, uv, col) => {   // textured, its black see-through, lit at each corner (type 14); wound as its points' normals say
    const [a, b, c] = ix.map(at), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const ns = ix.map(nm).reduce((s2, q) => [s2[0] + q[0], s2[1] + q[1], s2[2] + q[2]], [0, 0, 0]); if (cr[0] * ns[0] + cr[1] * ns[1] + cr[2] * ns[2] < 0) { ix = ix.slice().reverse(); uv = uv.slice().reverse(); }
    polys.push({ type: 14, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, 0, ...uv.flatMap(q => [Math.round(q[0] * 256), Math.round(q[1] * 256)])]), blk: 2 }); spriteUsed = true;
  };
  // a rounded cluster: a point under, rings of eight (each turned half a step from the last, a little uneven), a point on top
  const RINGS = [[-0.82, 0.58], [-0.25, 0.98], [0.38, 0.9], [0.82, 0.48]];
  const blob = (cx, cy, cz, r, sy, col) => {
    const ry = r * sy, en = (x, y, z) => [(x - cx) / (r * r), (y - cy) / (ry * ry), (z - cz) / (r * r)], th0 = rnd() * 6.28;
    const bot = vtx(cx, cy - ry, cz, [0, -1, 0]), top = vtx(cx, cy + ry * 1.02, cz, [0, 1, 0]);
    const rings = RINGS.map(([v, rf], j) => Array.from({ length: 8 }, (_, k) => { const th = th0 + (k + (j % 2) * 0.5) / 8 * Math.PI * 2, w = rf * r * (0.9 + rnd() * 0.2), x = cx + Math.cos(th) * w, y = cy + v * ry, z = cz + Math.sin(th) * w; return vtx(x, y, z, en(x, y, z)); }));
    for (let k = 0; k < 8; k++) poly([bot, rings[0][(k + 1) % 8], rings[0][k]], col);
    for (let j = 0; j < rings.length - 1; j++) { const A = rings[j], B = rings[j + 1], sh = j % 2 === 0;
      for (let k = 0; k < 8; k++) { const k1 = (k + 1) % 8; if (sh) { poly([A[k], A[k1], B[k]], col); poly([A[k1], B[k1], B[k]], col); } else { poly([B[k], B[k1], A[k]], col); poly([B[k1], A[k1], A[k]], col); } } }   // (the turned ring below: its point k sits between the next ring's k and k+1)
    const R3 = rings[rings.length - 1]; for (let k = 0; k < 8; k++) poly([top, R3[k], R3[(k + 1) % 8]], col);
  };
  // a limb of shared rings (smooth round): from a to b, tapering, `seg` sides
  const limb = (pts, rs, seg, col) => {
    const ringAt = (c, t, r) => { const up = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u0 = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], ul = Math.hypot(...u0), u = u0.map(v => v / ul), w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
      return Array.from({ length: seg }, (_, k) => { const an = k / seg * Math.PI * 2, d = [0, 1, 2].map(i => u[i] * Math.cos(an) + w[i] * Math.sin(an)); return vtx(c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r, d); }); };
    const dir = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return d.map(v => v / l); };
    const rings = pts.map((p, i) => ringAt(p, dir(pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]), rs[i]));   // (each ring square to the limb there)
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) poly([rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]], col);
  };
  // the trunk: a curve leaning over, its rings swelling and narrowing by turns (the bark's rings), thinning up
  const H = 3000, LEAN = 650, n = 9, tp = [], tr = [];
  for (let i = 0; i <= n; i++) { const t = i / n; tp.push([LEAN * t * t, H * t, LEAN * 0.15 * t * t]); tr.push((150 - 65 * t) * (i % 2 ? 0.88 : 1)); }
  limb(tp, tr, 6, TRUNK);
  const C = tp[n];
  // coconuts: small round eights (an octahedron each) under the crown
  for (let k = 0; k < 3; k++) { const a = k / 3 * 6.28 + 0.4, x = C[0] + Math.cos(a) * 110, y = C[1] - 90, z = C[2] + Math.sin(a) * 110, r = 75;
    const v = [[0, -1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0]].map(d => vtx(x + d[0] * r, y + d[1] * r, z + d[2] * r, d));
    for (let i = 0; i < 4; i++) { const a2 = v[1 + i], b2 = v[1 + (i + 1) % 4]; poly([v[0], b2, a2], NUT); poly([v[5], a2, b2], NUT); } }
  if (o.fronds === false) o.crown = C;   // (no fronds: the page puts the island palm's own on, at the crown)
  // the fronds: eight round the top, every other a little longer, rising and drooping; each a strip along its midrib, its
  // edges lower (a shallow V), narrow at both ends; a top side and an underside of their own points (one-sided faces)
  if (o.leafSprite) {   // [stem u, leaflet-tip u, base v, tip v] of the half-leaf sprite on the object page
    const [su, eu, bv, tv] = o.leafSprite, SPC = o.spriteCol ?? 0x1080;
    // the fronds, as the game's: no two alike — uneven spacing and length, some high, some hanging, each bent a little to a
    // side and tipped so one half rides higher, chunky (four stretches), corners nudged; two short young ones standing up
    const fr = []; let ang = rnd() * 6.28;
    for (let f = 0; f < 8; f++) { ang += (0.55 + rnd() * 0.5); fr.push({ a: ang, Lf: 1150 + rnd() * 800, W: 240 + rnd() * 140, lift: 0.12 + rnd() * 0.42, droop: 0.5 + rnd() * 0.5, bend: (rnd() - 0.5) * 0.8, tip: (rnd() - 0.5) * 0.8, kink: Array.from({ length: 5 }, () => (rnd() - 0.5) * 0.09) }); }
    for (let f = 0; f < 2; f++) fr.push({ a: rnd() * 6.28, Lf: 650 + rnd() * 250, W: 150, lift: 1.1 + rnd() * 0.4, droop: 0.55, bend: (rnd() - 0.5) * 0.5, tip: (rnd() - 0.5) * 0.4, kink: Array.from({ length: 5 }, () => (rnd() - 0.5) * 0.06) });
    const J = q => [q[0] + (rnd() - 0.5) * 60, q[1] + (rnd() - 0.5) * 60, q[2] + (rnd() - 0.5) * 60];
    for (const F of fr) {
      const a = F.a, Lf = F.Lf, W = F.W, lift = F.lift, S = 4;
      const d = [Math.cos(a), 0, Math.sin(a)], sd = [-d[2], 0, d[0]];
      const P3 = t => { const hgt = Lf * (lift * t - F.droop * t * t + F.kink[Math.round(t * 4)] * t), bs = Lf * F.bend * t * t;   // (kink: the midrib not quite smooth) return [C[0] + d[0] * Lf * t + sd[0] * bs, C[1] + 40 + hgt, C[2] + d[2] * Lf * t + sd[2] * bs]; };
      const jl = [], jr = [], jm = []; for (let i = 0; i <= S; i++) { jm.push(J([0, 0, 0])); jl.push(J([0, 0, 0])); jr.push(J([0, 0, 0])); }   // (the same nudges top and under)
      for (const side of [1, -1]) {   // its top, then its underside (the game's faces are one-sided)
        const mid = [], Lw = [], Rw = [];
        for (let i = 0; i <= S; i++) { const t = i / S, c = P3(t), w = W * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.1))), dip = w * 0.22, up = [0, side, 0], tl = w * F.tip;   // (tl: one half higher, the other lower)
          mid.push(vtx(c[0] + jm[i][0], c[1] + jm[i][1] + (side < 0 ? -2 : 0), c[2] + jm[i][2], up)); Lw.push(vtx(c[0] + sd[0] * w + jl[i][0], c[1] - dip + tl + jl[i][1], c[2] + sd[2] * w + jl[i][2], [sd[0] * 0.3 * side, side, sd[2] * 0.3 * side])); Rw.push(vtx(c[0] - sd[0] * w + jr[i][0], c[1] - dip - tl + jr[i][1], c[2] - sd[2] * w + jr[i][2], [-sd[0] * 0.3 * side, side, -sd[2] * 0.3 * side])); }
        const vAt = i => bv + (tv - bv) * i / S;
        for (let i = 0; i < S; i++) { const v0 = vAt(i), v1 = vAt(i + 1);
          tpoly([mid[i], mid[i + 1], Lw[i + 1]], [[su, v0], [su, v1], [eu, v1]], SPC); tpoly([mid[i], Lw[i + 1], Lw[i]], [[su, v0], [eu, v1], [eu, v0]], SPC);   // one half: the sprite
          tpoly([mid[i], Rw[i + 1], mid[i + 1]], [[su, v0], [eu, v1], [su, v1]], SPC); tpoly([mid[i], Rw[i], Rw[i + 1]], [[su, v0], [eu, v0], [eu, v1]], SPC); }   // the other: mirrored
      }
    }
  }
  for (let f = 0; f < (o.fronds === false || o.leafSprite ? 0 : 8); f++) {
    const a = f / 8 * Math.PI * 2 + (rnd() - 0.5) * 0.35, Lf = (f % 2 ? 1500 : 1750) * (0.92 + rnd() * 0.16), W = f % 2 ? 210 : 240, col = f % 2 ? FROND2 : FROND1, lift = 0.32 + rnd() * 0.12;
    const d = [Math.cos(a), 0, Math.sin(a)], sd = [-d[2], 0, d[0]], S = 6;
    const P3 = t => { const hgt = Lf * (lift * t - 0.62 * t * t); return [C[0] + d[0] * Lf * t, C[1] + 40 + hgt, C[2] + d[2] * Lf * t]; };
    for (const side of [1, -1]) {   // top side, then under
      const mid = [], L2 = [], R2 = [];
      for (let i = 0; i <= S; i++) { const t = i / S, c = P3(t), w = W * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.7) + (i === 0 ? 30 : 0), dip = w * 0.38;
        const up = [0, side, 0], nl = [sd[0] * 0.45 * side, side, sd[2] * 0.45 * side], nr = [-sd[0] * 0.45 * side, side, -sd[2] * 0.45 * side];
        mid.push(vtx(c[0], c[1] + (side < 0 ? -2 : 0), c[2], up)); L2.push(vtx(c[0] + sd[0] * w, c[1] - dip, c[2] + sd[2] * w, nl)); R2.push(vtx(c[0] - sd[0] * w, c[1] - dip, c[2] - sd[2] * w, nr)); }
      for (let i = 0; i < S; i++) { poly([mid[i], mid[i + 1], L2[i + 1], L2[i]], col); poly([mid[i], R2[i], R2[i + 1], mid[i + 1]], col); }
    }
  }
  const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
  if (np > 550 || polys.length > 550) throw new Error(`palm: ${np} points, ${polys.length} faces (the game draws at most 550 of each)`);
  const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
    polys, lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: spriteUsed ? Uint32Array.from([0xffff0000]) : new Uint32Array(0) });
  return { name: o.fronds === false ? 'Palm trunk' : 'Palm tree', bytes, faces: polys.length, points: np, crown: C };
};
// Planters made the game's way throughout (shared points with smooth normals: the island planter's soft shading), and with
// sprites (textured faces from the island's object page, as its planter's leaves are):
// - a leafy plant in a round wooden tub (the tub and its leaves shaded smooth)
// - succulents on the ground: a cluster of rosettes, each a low pyramid with the page's whole green rosette sprite on it
// window.makeSmoothPlanters(L, pal, { wood, band, soil, leaf1, leaf2, spriteCol, rosette: [u, v] }) → [{ name, bytes, faces, points }]
window.makeSmoothPlanters = (L, pal, o = {}) => {
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const WOOD = o.wood ?? ((16 << 8) | (near(110, 70, 40) & 0xf0)), BAND = o.band ?? ((16 << 8) | (near(60, 45, 25) & 0xf0)), SOIL = o.soil ?? ((8 << 8) | (near(70, 45, 25) & 0xf0)), LEAF1 = o.leaf1 ?? ((16 << 8) | (near(56, 84, 72) & 0xf0)), LEAF2 = o.leaf2 ?? ((12 << 8) | (near(76, 104, 68) & 0xf0)), SPRITE_COL = o.spriteCol ?? 0x1020;
  let seed = 53; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const P = [], N = [], polys = [];
  const vtx = (x, y, z, n) => { P.push(Math.round(x), Math.round(y), Math.round(z), 0); const l = Math.hypot(...n) || 1; N.push(Math.round(n[0] / l * 16384), Math.round(n[1] / l * 16384), Math.round(n[2] / l * 16384), 0); return P.length / 4 - 1; };
  const at = i => [P[i * 4], P[i * 4 + 1], P[i * 4 + 2]], nm = i => [N[i * 4], N[i * 4 + 1], N[i * 4 + 2]];
  // a triangle or quad of shared points, wound to face the way its points' normals say (gouraud)
  const poly = (ix, col) => {
    const [a, b, c] = ix.map(at), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const ns = ix.map(nm).reduce((s2, q) => [s2[0] + q[0], s2[1] + q[1], s2[2] + q[2]], [0, 0, 0]); if (cr[0] * ns[0] + cr[1] * ns[1] + cr[2] * ns[2] < 0) ix = ix.slice().reverse();
    polys.push(ix.length === 4 ? { type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], col, ix[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, ix[0]]), blk: 2 });
  };
  // a rounded cluster: a point under, rings of eight (each turned half a step from the last, a little uneven), a point on top
  const RINGS = [[-0.82, 0.58], [-0.25, 0.98], [0.38, 0.9], [0.82, 0.48]];
  const blob = (cx, cy, cz, r, sy, col) => {
    const ry = r * sy, en = (x, y, z) => [(x - cx) / (r * r), (y - cy) / (ry * ry), (z - cz) / (r * r)], th0 = rnd() * 6.28;
    const bot = vtx(cx, cy - ry, cz, [0, -1, 0]), top = vtx(cx, cy + ry * 1.02, cz, [0, 1, 0]);
    const rings = RINGS.map(([v, rf], j) => Array.from({ length: 8 }, (_, k) => { const th = th0 + (k + (j % 2) * 0.5) / 8 * Math.PI * 2, w = rf * r * (0.9 + rnd() * 0.2), x = cx + Math.cos(th) * w, y = cy + v * ry, z = cz + Math.sin(th) * w; return vtx(x, y, z, en(x, y, z)); }));
    for (let k = 0; k < 8; k++) poly([bot, rings[0][(k + 1) % 8], rings[0][k]], col);
    for (let j = 0; j < rings.length - 1; j++) { const A = rings[j], B = rings[j + 1], sh = j % 2 === 0;
      for (let k = 0; k < 8; k++) { const k1 = (k + 1) % 8; if (sh) { poly([A[k], A[k1], B[k]], col); poly([A[k1], B[k1], B[k]], col); } else { poly([B[k], B[k1], A[k]], col); poly([B[k1], A[k1], A[k]], col); } } }   // (the turned ring below: its point k sits between the next ring's k and k+1)
    const R3 = rings[rings.length - 1]; for (let k = 0; k < 8; k++) poly([top, R3[k], R3[(k + 1) % 8]], col);
  };
  // a limb of shared rings (smooth round): from a to b, tapering, `seg` sides
  const limb = (pts, rs, seg, col) => {
    const ringAt = (c, t, r) => { const up = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u0 = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], ul = Math.hypot(...u0), u = u0.map(v => v / ul), w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
      return Array.from({ length: seg }, (_, k) => { const an = k / seg * Math.PI * 2, d = [0, 1, 2].map(i => u[i] * Math.cos(an) + w[i] * Math.sin(an)); return vtx(c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r, d); }); };
    const dir = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return d.map(v => v / l); };
    const rings = pts.map((p, i) => ringAt(p, dir(pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]), rs[i]));   // (each ring square to the limb there)
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) poly([rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]], col);
  };
  const solid = (ix, idx) => { poly(ix, idx); const q = polys[polys.length - 1]; q.type = ix.length === 4 ? 0x8000 : 0; q.blk = ix.length === 4 ? 1 : 3; };   // (unlit: one colour whatever the light)
  const tex = [];   // textured faces: the sprite's corners on the object page (texels × 256), shaded by spriteCol
  const tpoly = (ix, uv, col) => {
    const [a, b, c] = ix.map(at), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const ns = ix.map(nm).reduce((s2, q) => [s2[0] + q[0], s2[1] + q[1], s2[2] + q[2]], [0, 0, 0]); if (cr[0] * ns[0] + cr[1] * ns[1] + cr[2] * ns[2] < 0) { ix = ix.slice().reverse(); uv = uv.slice().reverse(); }
    polys.push({ type: 14, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, 0, ...uv.flatMap(q => [Math.round(q[0] * 256), Math.round(q[1] * 256)])]), blk: 2 }); tex.length = 1;   // (14: textured, its black see-through, lit at each corner by its own normal; 13 is lit flat, by one normal for the whole face)
  };
  // a wall of rings round the middle: a profile of [radius, y] from the bottom up; its points its own (a crisp edge to the next)
  const turned = (prof, col, seg = 8, th0 = Math.PI / seg) => {
    const rings = prof.map(([r, y], i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], dr = b[0] - a[0], dy = b[1] - a[1];
      return Array.from({ length: seg }, (_, k) => { const th = th0 + k / seg * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th); return vtx(c * r, y, sn * r, [c * dy, -dr, sn * dy]); }); });
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) poly([rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]], col);
    return rings;
  };
  const flatRing = (r0, r1, y, col, seg = 8, th0 = Math.PI / seg) => { const A = [], B = []; for (let k = 0; k < seg; k++) { const th = th0 + k / seg * Math.PI * 2; A.push(vtx(Math.cos(th) * r0, y, Math.sin(th) * r0, [0, 1, 0])); B.push(vtx(Math.cos(th) * r1, y, Math.sin(th) * r1, [0, 1, 0])); }
    for (let k = 0; k < seg; k++) poly([A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]], col); };
  const disc = (r, y, col, seg = 8, th0 = Math.PI / seg) => { const c = vtx(0, y, 0, [0, 1, 0]), R = Array.from({ length: seg }, (_, k) => { const th = th0 + k / seg * Math.PI * 2; return vtx(Math.cos(th) * r, y, Math.sin(th) * r, [0, 1, 0]); }); for (let k = 0; k < seg; k++) poly([c, R[k], R[(k + 1) % seg]], col); };
  // the island tub's shape: a foot, a band, its body, a band, a rim; soil inside
  const tub = (R, H, seg = 8) => {
    turned([[R * 0.88, 0], [R * 0.9, H * 0.14]], WOOD, seg); turned([[R * 0.96, H * 0.14], [R * 0.97, H * 0.26]], BAND, seg); turned([[R * 0.94, H * 0.26], [R, H * 0.74]], WOOD, seg);
    turned([[R * 1.02, H * 0.74], [R * 1.03, H * 0.86]], BAND, seg); turned([[R * 1.0, H * 0.86], [R * 1.0, H]], WOOD, seg); flatRing(R, R * 0.86, H, WOOD, seg); disc(R * 0.86, H - 30, SOIL, seg);
  };
  const out = [];
  const finish = name => {
    const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
    if (np > 550 || polys.length > 550) throw new Error(`${name}: ${np} points, ${polys.length} faces (the game draws at most 550 of each)`);
    out.push({ name, bytes: L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
      polys: polys.slice(), lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: tex.length ? Uint32Array.from([0xffff0000]) : new Uint32Array(0) }), faces: polys.length, points: np });
    P.length = 0; N.length = 0; polys.length = 0; tex.length = 0;
  };
  // ---- the leafy plant, shaded smooth: its tub, then nine leaves, each a smooth folded strip (a top side and an underside)
  tub(330, 360);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + (rnd() - 0.5) * 0.3, long = i % 2 === 0, Lf = (long ? 560 : 430) * (0.9 + rnd() * 0.2), W = long ? 95 : 80, col = long ? LEAF1 : LEAF2, rise = long ? 0.62 : 0.5;
    const d = [Math.cos(a), 0, Math.sin(a)], sd = [-d[2], 0, d[0]], S = 3, y0 = 330;
    const at3 = t => [d[0] * (25 + Lf * 0.95 * t), y0 + Lf * (rise * 1.6 * t - (rise * 1.6 - rise + 0.18) * t * t), d[2] * (25 + Lf * 0.95 * t)];
    for (const side of [1, -1]) {
      const M = [], Lw = [], Rw = [];
      for (let k = 0; k <= S; k++) { const t = k / S, c = at3(t), w = W * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.02)), dip = w * 0.3;
        M.push(vtx(c[0], c[1] + (side < 0 ? -2 : 0), c[2], [0, side, 0])); Lw.push(vtx(c[0] + sd[0] * w, c[1] - dip, c[2] + sd[2] * w, [sd[0] * 0.5 * side, side, sd[2] * 0.5 * side])); Rw.push(vtx(c[0] - sd[0] * w, c[1] - dip, c[2] - sd[2] * w, [-sd[0] * 0.5 * side, side, -sd[2] * 0.5 * side])); }
      for (let k = 0; k < S; k++) { poly([M[k], M[k + 1], Lw[k + 1], Lw[k]], col); poly([M[k], Rw[k], Rw[k + 1], M[k + 1]], col); }
    }
  }
  finish('Leafy plant');
  // ---- succulents on the ground (no pot): a little cluster of rosettes, each one low four-sided pyramid with the whole
  // rosette sprite on it (as the island planter lays it), each turned its own way, sizes and heights their own
  const [ru, rv] = o.rosette || [160, 192], cu = ru + 16, cv = rv + 16, corner = [[ru, rv], [ru + 32, rv], [ru + 32, rv + 32], [ru, rv + 32]];
  const roses = [[0, 0, 300, 75], [380, 160, 230, 60], [-360, 190, 210, 55], [-200, -340, 250, 65], [300, -300, 190, 50], [80, 420, 170, 45]];
  for (const [x0, z0, r, ht] of roses) {
    const th0 = rnd() * 6.28, R = r * 1.414, top = vtx(x0, ht, z0, [0, 1, 0]);
    const sq = [0, 1, 2, 3].map(k => { const th = th0 + k * Math.PI / 2, c = Math.cos(th), sn = Math.sin(th); return vtx(x0 + c * R, 4, z0 + sn * R, [c * 0.3, 1, sn * 0.3]); });
    for (let k = 0; k < 4; k++) tpoly([top, sq[k], sq[(k + 1) % 4]], [[cu, cv], corner[k], corner[(k + 1) % 4]], SPRITE_COL);
  }
  finish('Succulents');
  // ---- a bush of the same sprite: rounded domes covered in whole rosettes (each cell of the dome the whole sprite, as the
  // island planter's leaves are laid), a dark green core just inside each (the gaps between the leaves show shade, not
  // nothing), points shared with smooth normals (each face its own corners on the page)
  const CORE = o.core ?? near(20, 44, 24);   // the core: one dark green, unlit (lit, a ramp climbs to its top in this light, brighter than the leaves)
  const bushDome = (x0, z0, r, h) => {
    const th0 = rnd() * 6.28, els = [0.08, 0.42, 0.78, 1.12], mk = (sc, out) => {
      const rings = els.map(e => Array.from({ length: 8 }, (_, k) => { const th = th0 + (k + (els.indexOf(e) % 2) * 0.5) / 8 * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th), rr2 = r * sc * Math.cos(e) * (0.92 + rnd() * 0.16), y = h * sc * Math.sin(e) * 0.95 + 6;
        return vtx(x0 + c * rr2, y, z0 + sn * rr2, [c * Math.cos(e), Math.sin(e) * 1.2, sn * Math.cos(e)]); }));
      const top = vtx(x0, h * sc + 6, z0, [0, 1, 0]); return { rings, top };
    };
    const outer = mk(1), inner = mk(0.9);
    for (let j = 0; j < els.length - 1; j++) for (let k = 0; k < 8; k++) {
      const k1 = (k + 1) % 8, sh = j % 2 === 0, A = outer.rings[j], B = outer.rings[j + 1];
      // (rings turned half a step by turns: the cell's upper edge is k-1/2 .. k+1/2 or k .. k+1)
      const a0 = A[k], a1 = A[k1], b0 = sh ? B[k] : B[(k + 7) % 8], b1 = sh ? B[k1] : B[k];
      tpoly([a0, a1, b1], [corner[3], corner[2], corner[1]], SPRITE_COL); tpoly([a0, b1, b0], [corner[3], corner[1], corner[0]], SPRITE_COL);
      const I = inner.rings[j], J = inner.rings[j + 1]; solid([I[k], I[k1], sh ? J[k1] : J[k], sh ? J[k] : J[(k + 7) % 8]], CORE);
    }
    const R3 = outer.rings[els.length - 1], I3 = inner.rings[els.length - 1];
    for (let k = 0; k < 8; k++) { tpoly([outer.top, R3[k], R3[(k + 1) % 8]], [[cu, rv], corner[3], corner[2]], SPRITE_COL); solid([inner.top, I3[k], I3[(k + 1) % 8]], CORE); }
  };
  bushDome(0, 0, 520, 620); bushDome(380, 170, 330, 420); bushDome(-330, -180, 300, 380);
  finish('Sprite bush');
  return out;
};
// A bush with no sprites, made as the game makes its round tree: lumpy clusters of shared points with smooth normals (eight
// to a ring, the rings turned half a step), shaded along the island's greens from dark under to light on top; low and wide
// window.makeBushGameStyle(L, pal, { green1, green2 }) → { name, bytes, faces, points }
window.makeBushGameStyle = (L, pal, o = {}) => {
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const G1 = o.green1 ?? ((16 << 8) | (near(56, 84, 72) & 0xf0)), G2 = o.green2 ?? ((12 << 8) | (near(76, 104, 68) & 0xf0));
  let seed = 67; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const P = [], N = [], polys = [];
  const vtx = (x, y, z, n) => { P.push(Math.round(x), Math.round(y), Math.round(z), 0); const l = Math.hypot(...n) || 1; N.push(Math.round(n[0] / l * 16384), Math.round(n[1] / l * 16384), Math.round(n[2] / l * 16384), 0); return P.length / 4 - 1; };
  const at = i => [P[i * 4], P[i * 4 + 1], P[i * 4 + 2]], nm = i => [N[i * 4], N[i * 4 + 1], N[i * 4 + 2]];
  // a triangle or quad of shared points, wound to face the way its points' normals say (gouraud)
  const poly = (ix, col) => {
    const [a, b, c] = ix.map(at), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const ns = ix.map(nm).reduce((s2, q) => [s2[0] + q[0], s2[1] + q[1], s2[2] + q[2]], [0, 0, 0]); if (cr[0] * ns[0] + cr[1] * ns[1] + cr[2] * ns[2] < 0) ix = ix.slice().reverse();
    polys.push(ix.length === 4 ? { type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], col, ix[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, ix[0]]), blk: 2 });
  };
  // a rounded cluster: a point under, rings of eight (each turned half a step from the last, a little uneven), a point on top
  const RINGS = [[-0.82, 0.58], [-0.25, 0.98], [0.38, 0.9], [0.82, 0.48]];
  const blob = (cx, cy, cz, r, sy, col) => {
    const ry = r * sy, en = (x, y, z) => [(x - cx) / (r * r), (y - cy) / (ry * ry), (z - cz) / (r * r)], th0 = rnd() * 6.28;
    const bot = vtx(cx, cy - ry, cz, [0, -1, 0]), top = vtx(cx, cy + ry * 1.02, cz, [0, 1, 0]);
    const rings = RINGS.map(([v, rf], j) => Array.from({ length: 8 }, (_, k) => { const th = th0 + (k + (j % 2) * 0.5) / 8 * Math.PI * 2, w = rf * r * (0.9 + rnd() * 0.2), x = cx + Math.cos(th) * w, y = cy + v * ry, z = cz + Math.sin(th) * w; return vtx(x, y, z, en(x, y, z)); }));
    for (let k = 0; k < 8; k++) poly([bot, rings[0][(k + 1) % 8], rings[0][k]], col);
    for (let j = 0; j < rings.length - 1; j++) { const A = rings[j], B = rings[j + 1], sh = j % 2 === 0;
      for (let k = 0; k < 8; k++) { const k1 = (k + 1) % 8; if (sh) { poly([A[k], A[k1], B[k]], col); poly([A[k1], B[k1], B[k]], col); } else { poly([B[k], B[k1], A[k]], col); poly([B[k1], A[k1], A[k]], col); } } }   // (the turned ring below: its point k sits between the next ring's k and k+1)
    const R3 = rings[rings.length - 1]; for (let k = 0; k < 8; k++) poly([top, R3[k], R3[(k + 1) % 8]], col);
  };
  blob(0, 330, 0, 560, 0.68, G1);   // the middle
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.5 + (rnd() - 0.5) * 0.5, d = 470 + rnd() * 90; blob(Math.cos(a) * d, 230 + rnd() * 60, Math.sin(a) * d, 360 + rnd() * 80, 0.72, k % 2 ? G2 : G1); }
  blob(60, 640, -40, 330, 0.7, G2);   // a top
  const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
  if (np > 550 || polys.length > 550) throw new Error(`bush: ${np} points, ${polys.length} faces (the game draws at most 550 of each)`);
  const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
    polys, lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: new Uint32Array(0) });
  return { name: 'Bush', bytes, faces: polys.length, points: np };
};
'ok';
