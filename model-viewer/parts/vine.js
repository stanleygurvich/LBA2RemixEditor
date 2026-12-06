// A climbing vine (ivy) for a wall, made as the game's island objects are: one rigid bone, faces in the island's colour
// ramps shaded by their normals (gouraud), low-poly and chunky. Woody stems climb from the ground in a wander, branch
// off sideways, and carry broad leaves: each leaf two triangles folded along its midrib (so it catches the light on one
// half and not the other, as the game's plants do), tips lifted off the wall, hanging down and out as ivy leaves do.
// The wall is the plane z = 0; the vine lies on its `out` side (out = 1: +z, -1: -z). y up from the ground, x across
// centred on 0. Units: a storey about 1500, Twinsen about 1240. Under the game's 550 points and faces.
// window.makeVine(L, pal, { width, height, out, seed, leaves }) → { name, bytes, faces, points }
window.makeVine = (L, pal, o = {}) => {
  // o.path: the wall as a line of [x, z] corners (round a corner: two or more legs); the vine is laid out unrolled along it
  // from o.sMin to o.sMax (distance along the path), on the side the path's turn puts out (left of the way it runs, seen
  // from above with y up), and bent onto each leg at the end
  const PATH = o.path || null, Wd = o.width ?? 1700, H = o.height ?? 3800, ZS = PATH ? 1 : o.out ?? 1, MAXP = 540;
  const LO = PATH ? o.sMin ?? 0 : -Wd / 2, HI = PATH ? o.sMax ?? Wd : Wd / 2, Y0 = o.y0 ?? 0;   // y0: where the ground is (the stems start there)
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const ramp = (r, g, b, len) => ((len & 255) << 8) | (near(r, g, b) & 0xf0);
  const LEAF = [ramp(52, 110, 36, 10), ramp(70, 130, 40, 10), ramp(40, 92, 40, 10), ramp(96, 136, 44, 10)], STEM = ramp(96, 70, 44, 9);
  let s = o.seed ?? 7; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), rr = (a, b) => a + (b - a) * rnd();
  const P = [], N = [], polys = [], seen = new Map();
  const pt = (q, n) => {
    const x = Math.round(q[0]), y = Math.round(q[1]), z = Math.round(q[2]), l = Math.hypot(...n) || 1, nx = Math.round(n[0] / l * 16384), ny = Math.round(n[1] / l * 16384), nz = Math.round(n[2] / l * 16384);
    const k = `${x},${y},${z},${nx},${ny},${nz}`; if (seen.has(k)) return seen.get(k);
    P.push(x, y, z, 0); N.push(nx, ny, nz, 0); const i = P.length / 4 - 1; seen.set(k, i); return i;
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  // a face (3 or 4 points, each with its own normal), wound to face out from the wall
  const face = (vs, ns, col) => {
    const c = cross(sub(vs[1], vs[0]), sub(vs[2], vs[0])); let order = [...vs.keys()]; if (c[2] * ZS < 0) order.reverse();
    const ix = order.map(i => pt(vs[i], ns[i]));
    polys.push(ix.length === 4 ? { type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], col, ix[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, ix[0]]), blk: 1 });
  };
  const out = (x, y, k = 1) => [x, y, ZS * k];
  // a stem: a strip along its nodes, rounded by its edge normals (tipped out to either side)
  const stem = (nodes, w0, w1) => {
    let prev = null;
    nodes.forEach((q, i) => {
      const a = nodes[Math.max(0, i - 1)], b = nodes[Math.min(nodes.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, px = -dy / l, py = dx / l;
      const w = (w0 + (w1 - w0) * i / Math.max(1, nodes.length - 1)) / 2, z = ZS * (w * 0.6 + 4);
      const L0 = [q[0] - px * w, q[1] - py * w, z * 0.4], R0 = [q[0] + px * w, q[1] + py * w, z * 0.4], nL = [-px * 0.7, -py * 0.7 + 0.2, ZS], nR = [px * 0.7, py * 0.7 + 0.2, ZS];
      if (prev && P.length / 4 < MAXP - 4) face([prev[0], prev[1], R0, L0], [prev[2], prev[3], nR, nL], STEM);
      prev = [L0, R0, nL, nR];
    });
  };
  // a leaf at a point of a stem: two triangles folded along the midrib, hanging (its direction mostly down and out)
  const leaf = (q, ang, len) => {
    if (P.length / 4 > MAXP - 4 || polys.length > 540) return;
    const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx, wd = len * rr(0.55, 0.75), lift = rr(20, 60);
    const b = [q[0], q[1], ZS * 10], t = [q[0] + dx * len, q[1] + dy * len, ZS * (10 + lift)], m = [q[0] + dx * len * 0.42, q[1] + dy * len * 0.42, ZS * (10 + lift * 0.5)];
    const l = [m[0] + px * wd / 2, m[1] + py * wd / 2, ZS * (6 + lift * 0.3)], r = [m[0] - px * wd / 2, m[1] - py * wd / 2, ZS * (6 + lift * 0.3)];
    const col = LEAF[Math.floor(rnd() * LEAF.length)], up = 0.35;
    const nMid = [0, up, ZS], nl = [px * 0.75, py * 0.75 + up, ZS], nr = [-px * 0.75, -py * 0.75 + up, ZS];
    face([b, l, t], [nMid, nl, nMid], col); face([b, t, r], [nMid, nMid, nr], col);
  };
  // the stems: a few from the ground, wandering up; branches off them, sideways and up
  const stems = [], mains = o.mains ?? 2;
  for (let m = 0; m < mains; m++) {
    const x0 = (PATH ? LO + (m + 0.5) * (HI - LO) / mains : (m - (mains - 1) / 2) * Wd / mains * 0.9) + rr(-80, 80), top = Y0 + H * rr(0.7, 1), nodes = [[x0, Y0]]; let x = x0, vx = 0;
    for (let y = Y0; y < top;) { y += rr(240, 320); vx = vx * 0.6 + rr(-70, 70); x = Math.max(LO, Math.min(HI, x + vx)); nodes.push([x, Math.min(y, top)]); }
    stems.push({ nodes, w0: 64, w1: 26, main: true });
  }
  for (const m of stems.slice()) for (let i = 1; i < m.nodes.length - 1; i++) {
    if (rnd() < 0.4) continue;
    const side = rnd() < 0.5 ? -1 : 1, nodes = [m.nodes[i].slice()]; let [x, y] = m.nodes[i];
    const n = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) { x += side * rr(170, 280); y += rr(40, 200); x = Math.max(LO - 100, Math.min(HI + 100, x)); nodes.push([x, Math.min(y, Y0 + H)]); }
    stems.push({ nodes, w0: 32, w1: 14 });
  }
  for (const st of stems) stem(st.nodes, st.w0, st.w1);
  // leaves along every stem: at its nodes and between, a little to either side, fewer at the very bottom
  const spots = [];
  for (const st of stems) for (let i = 0; i < st.nodes.length - 1; i++) for (const f of [0.1, 0.45, 0.8]) {
    const a = st.nodes[i], b = st.nodes[i + 1]; if (a[1] - Y0 < 160 && rnd() < 0.7) continue;
    spots.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
  for (const q of spots) { const ang = -Math.PI / 2 + rr(-1.3, 1.3), len = rr(160, 250); leaf(q, ang, len); if (rnd() < 0.5) leaf(q, -Math.PI / 2 + rr(-1.5, 1.5), rr(130, 200)); }
  if (PATH) {   // bent onto the wall: each point and normal from (along, up, out) onto its leg
    const legs = []; let s0 = 0;
    for (let i = 0; i + 1 < PATH.length; i++) { const a = PATH[i], b = PATH[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; legs.push({ a, d, n: [-d[1], d[0]], s0, len }); s0 += len; }
    const legAt = x => { for (const g of legs) if (x < g.s0 + g.len) return g; return legs[legs.length - 1]; };
    for (let i = 0; i < P.length / 4; i++) {
      const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2], g = legAt(x), t = x - g.s0, nx = N[i * 4], ny = N[i * 4 + 1], nz = N[i * 4 + 2];
      P[i * 4] = Math.round(g.a[0] + g.d[0] * t + g.n[0] * z); P[i * 4 + 2] = Math.round(g.a[1] + g.d[1] * t + g.n[1] * z);
      N[i * 4] = Math.round(nx * g.d[0] + nz * g.n[0]); N[i * 4 + 2] = Math.round(nx * g.d[1] + nz * g.n[1]); N[i * 4 + 1] = ny;
    }
  }
  const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
  // faces by kind, as the game keeps them: quads then triangles
  polys.sort((a, b) => a.blk - b.blk);
  const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
    polys, lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: new Uint32Array(0) });
  const B = L.parseBody(bytes);
  return { name: 'Vine: climbing ivy', bytes, faces: B.polys.length, points: np, bbox: bb };
};
'ok';
