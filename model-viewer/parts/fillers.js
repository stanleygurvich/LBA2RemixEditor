// Filler props to dress buildings, made as the game's island objects are and in its spirit: plain boxes and prisms, crisp
// faces shaded along the island's colour ramps (gouraud, a normal per face), and a little janky: nothing quite square,
// pieces turned or leaning a few degrees, corners nudged by a few units, lengths uneven. Straight, but quirky.
// Units: a storey is about 1500, Twinsen about 1240 tall; y up from the ground. Wall pieces stand on the wall z = 0 and
// reach out along +z.
// window.makeFillers(L, pal, { wood, dark, iron, cloth, stone, roof }) → [{ name, bytes, faces, points, wall, boxes }]
window.makeFillers = (L, pal, o = {}) => {
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const ramp = (r, g, b, len = 16) => ((len & 255) << 8) | (near(r, g, b) & 0xf0);
  const WOOD = o.wood ?? ramp(110, 70, 40), DARK = o.dark ?? ramp(60, 40, 25), IRON = o.iron ?? ramp(60, 60, 60), CLOTH = o.cloth ?? ramp(176, 132, 100), STONE = o.stone ?? ramp(108, 108, 92), ROOF = o.roof ?? ramp(100, 52, 36), GLASS1 = o.glass1 ?? ramp(12, 44, 20, 10), GLASS2 = o.glass2 ?? ramp(112, 64, 44, 10);
  const PLANKS = o.planks ?? [96, 0.5, 23], LIGHTWOOD = o.lightwood ?? [32.5, 0.5, 22], PARCH = o.parch ?? [128.5, 64.5, 31], STONETEX = o.stonetex ?? [128.5, 128.5, 31], FLOWER = o.flower ?? [161, 161, 29];   // the object page's vertical boards (its jetties' and posts' wood; inside its black edge)
  let seed = 97; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const jit = (k = 1) => (rnd() - 0.5) * 2 * k;
  const build = (name, wall, fn) => {
    const P = [], N = [], polys = [];
    const pt = (q, n) => { P.push(Math.round(q[0]), Math.round(q[1]), Math.round(q[2]), 0); const l = Math.hypot(...n) || 1; N.push(Math.round(n[0] / l * 16384), Math.round(n[1] / l * 16384), Math.round(n[2] / l * 16384), 0); return P.length / 4 - 1; };
    const face = (vs, col) => {   // a flat face (its own points, its own normal), shaded along its ramp
      const [a, b, c] = vs, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const ix = vs.map(q => pt(q, n));
      polys.push(ix.length === 4 ? { type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], col, ix[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, ix[0]]), blk: 2 });
    };
    let textured = false;
    const tface = (vs, uv, col) => {   // a face wearing a piece of the island's object page (type 10: opaque, lit at each corner), as two triangles
      const [a, b, c] = vs, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const ix = vs.map(q => pt(q, n)), U = q => [Math.round(q[0] * 256), Math.round(q[1] * 256)];
      for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) polys.push({ type: 10, words: Uint16Array.from([ix[i], ix[j], ix[k], 0, col, 0, ...U(uv[i]), ...U(uv[j]), ...U(uv[k])]), blk: 2 });
      textured = true;
    };
    const ttri = (vs, uv, col, keyed = false) => {   // one textured triangle (keyed: the page's black see-through, type 14; else 10)
      const [a, b, c] = vs, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const ix = vs.map(q => pt(q, n)), U = q => [Math.round(q[0] * 256), Math.round(q[1] * 256)];
      polys.push({ type: keyed ? 14 : 10, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, 0, ...U(uv[0]), ...U(uv[1]), ...U(uv[2])]), blk: 2 }); textured = true;
    };
    const faceOut = (vs, from, col) => { const m = vs.reduce((q, v) => [q[0] + v[0] / vs.length, q[1] + v[1] / vs.length, q[2] + v[2] / vs.length], [0, 0, 0]), d = [m[0] - from[0], m[1] - from[1], m[2] - from[2]];   // a face wound to look away from `from`
      const [p0, p1, p2] = vs, u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], v = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      face(n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0 ? vs.slice().reverse() : vs, col); };
    // a box, a little off: turned by `turn` (radians) about its middle, leaned by `lean` along x, its corners nudged by `j`
    const box = (cx, cy, cz, w, h, d, col, turn = 0, lean = 0, j = 4, faces = 'all', tex = null) => {   // tex: [u, v, size] on the object page, each face wearing it
      const c = Math.cos(turn), s = Math.sin(turn), corner = (sx, sy, sz) => { const x = sx * w / 2 + jit(j), y = sy * h / 2 + jit(j * 0.5), z = sz * d / 2 + jit(j); const xl = x + y * lean; return [cx + xl * c - z * s, cy + y, cz + xl * s + z * c]; };
      const C = {}; for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) C[`${sx}${sy}${sz}`] = corner(sx, sy, sz);
      const g = k => C[k];
      // the six faces, wound outward
      const sides = [['-1 1-1', '-1 1 1', '1 1 1', '1 1-1'], ['-1-1-1', '1-1-1', '1-1 1', '-1-1 1'], ['-1-1 1', '1-1 1', '1 1 1', '-1 1 1'], ['1-1-1', '-1-1-1', '-1 1-1', '1 1-1'], ['1-1 1', '1-1-1', '1 1-1', '1 1 1'], ['-1-1-1', '-1-1 1', '-1 1 1', '-1 1-1']];
      const names = ['top', 'bottom', 'front', 'back', 'right', 'left'];
      sides.forEach((q, i) => { if (faces !== 'all' && !faces.includes(names[i])) return; const vs = q.map(k => g(k.replace(/ /g, '')));
        if (tex) { const [tu, tv, ts] = tex; tface(vs, [[tu, tv + ts], [tu + ts, tv + ts], [tu + ts, tv], [tu, tv]], col); } else face(vs, col); });
    };
    // a straight square beam from a to b (w across), its four sides and its ends
    const beam = (a, b, w, col, spin = 0) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), t = d.map(v => v / l), up = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const u0 = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], ul = Math.hypot(...u0), u1 = u0.map(v => v / ul), v1 = [t[1] * u1[2] - t[2] * u1[1], t[2] * u1[0] - t[0] * u1[2], t[0] * u1[1] - t[1] * u1[0]];
      const cs = Math.cos(spin), sn = Math.sin(spin), u = u1.map((q, i) => q * cs + v1[i] * sn), v = v1.map((q, i) => q * cs - u1[i] * sn), h = w / 2;
      const c = (p, su, sv) => [p[0] + (u[0] * su + v[0] * sv) * h, p[1] + (u[1] * su + v[1] * sv) * h, p[2] + (u[2] * su + v[2] * sv) * h], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      const sq = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
      for (let k = 0; k < 4; k++) { const [s1, t1] = sq[k], [s2, t2] = sq[(k + 1) % 4]; faceOut([c(a, s1, t1), c(b, s1, t1), c(b, s2, t2), c(a, s2, t2)], mid, col); }
      faceOut(sq.map(([s1, t1]) => c(b, s1, t1)), mid, col); faceOut(sq.map(([s1, t1]) => c(a, s1, t1)), mid, col);
    };
    // a prism of n sides along y (a barrel's staves), its radius ring by ring: rings [[y, r], …]; caps on its ends
    const prism = (cx, cz, rings, n, col, turn = 0, lean = 0, caps = true, capCol = col) => {
      const at = (y, r, k) => { const a = turn + k / n * Math.PI * 2; return [cx + Math.cos(a) * r + y * lean, y, cz + Math.sin(a) * r]; };
      for (let i = 0; i < rings.length - 1; i++) { const ym = (rings[i][0] + rings[i + 1][0]) / 2;
        for (let k = 0; k < n; k++) faceOut([at(rings[i][0], rings[i][1], k), at(rings[i][0], rings[i][1], k + 1), at(rings[i + 1][0], rings[i + 1][1], k + 1), at(rings[i + 1][0], rings[i + 1][1], k)], [cx + ym * lean, ym, cz], col); }
      if (caps) for (const [ry, rr, sgn] of [[rings[rings.length - 1][0], rings[rings.length - 1][1], 1], [rings[0][0], rings[0][1], -1]])
        for (let k = 1; k < n - 1; k++) faceOut([at(ry, rr, 0), at(ry, rr, k), at(ry, rr, k + 1)], [cx + ry * lean, ry - sgn * 100, cz], capCol);
    };
    // the same prism shaded as the game shades its creatures (the dinofly's skin): points shared round each ring with a
    // smooth normal (out from the axis, tipped by the profile's slope), so the light rolls round it; caps flat, own points
    const sprism = (cx, cz, rings, n, col, turn = 0, caps = true, capCol = col) => {
      const ids = rings.map(([y, r], i) => { const p = rings[Math.max(0, i - 1)], q = rings[Math.min(rings.length - 1, i + 1)], dr = q[1] - p[1], dy = q[0] - p[0] || 1, ny = -dr / dy;
        return Array.from({ length: n }, (_, k) => { const a = turn + k / n * Math.PI * 2; return pt([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r], [Math.cos(a), ny, Math.sin(a)]); }); });
      const at = id => [P[id * 4], P[id * 4 + 1], P[id * 4 + 2]], quad = (ix, from) => { const [p0, p1, p2] = ix.map(at), u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], v = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]], nn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = ix.map(at).reduce((q, w) => [q[0] + w[0] / ix.length, q[1] + w[1] / ix.length, q[2] + w[2] / ix.length], [0, 0, 0]);
        const o = nn[0] * (m[0] - from[0]) + nn[1] * (m[1] - from[1]) + nn[2] * (m[2] - from[2]) < 0 ? ix.slice().reverse() : ix;
        polys.push(o.length === 4 ? { type: 0x8004, words: Uint16Array.from([o[0], o[1], o[2], o[3], col, o[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([o[0], o[1], o[2], 0, col, o[0]]), blk: 2 }); };
      for (let i = 0; i < rings.length - 1; i++) { const ym = (rings[i][0] + rings[i + 1][0]) / 2; for (let k = 0; k < n; k++) quad([ids[i][k], ids[i][(k + 1) % n], ids[i + 1][(k + 1) % n], ids[i + 1][k]], [cx, ym, cz]); }
      if (caps) for (const [[ry, rr], sgn] of [[rings[rings.length - 1], 1], [rings[0], -1]]) { const c = pt([cx, ry, cz], [0, sgn, 0]), ring = Array.from({ length: n }, (_, k) => { const a = turn + k / n * Math.PI * 2; return pt([cx + Math.cos(a) * rr, ry, cz + Math.sin(a) * rr], [0, sgn, 0]); });
        for (let k = 0; k < n; k++) { const save = col; col = capCol; quad([c, ring[k], ring[(k + 1) % n]], [cx, ry - sgn * 100, cz]); col = save; } }
    };
    // a log lying along z, from z0 to z1 at (x, y): an n-sided prism, its ends capped (the cut ends, lighter)
    const log = (x, y, z0, z1, r, n, col, capCol, roll = 0, backCap = false) => {   // (its back end, against the wall, uncapped)
      const at = (z, k) => { const a = roll + k / n * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r, z]; }, mid = [x, y, (z0 + z1) / 2];
      for (let k = 0; k < n; k++) faceOut([at(z0, k), at(z0, k + 1), at(z1, k + 1), at(z1, k)], [x, y, (z0 + z1) / 2], col);
      for (let k = 1; k < n - 1; k++) { faceOut([at(z1, 0), at(z1, k), at(z1, k + 1)], mid, capCol); if (backCap) faceOut([at(z0, 0), at(z0, k), at(z0, k + 1)], mid, capCol); }
    };
    const boxes = fn({ box, prism, sprism, log, face, beam, faceOut, ttri, tface, pt, P, polys, tex: () => { textured = true; } }) || null;
    const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
    if (np > 550 || polys.length > 550) throw new Error(`${name}: ${np} points, ${polys.length} faces (the game draws at most 550 of each)`);
    const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
      polys, lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: textured ? Uint32Array.from([0xffff0000]) : new Uint32Array(0) });
    return { name, bytes, faces: polys.length, points: np, wall, boxes, textured };
  };
  return [
    // three crates, each its own size, stacked off true; plank bands on their faces (thin darker boxes standing proud)
    build('Crate stack', false, ({ box }) => {
      const crate = (x, y, z, s, turn) => { box(x, y + s / 2, z, s, s * 0.92, s, WOOD, turn, 0, 6, ['top', 'front', 'back', 'right', 'left'], PLANKS);   // (the island's own boards, from its object page)
        for (const f of [-0.28, 0.28]) box(x, y + s / 2 + f * s * 0.92, z, s * 1.02, s * 0.1, s * 1.02, DARK, turn, 0, 3, ['front', 'back', 'right', 'left', 'top']); };
      crate(0, 0, 0, 560, 0.05); crate(520, 0, 60, 470, -0.12); crate(140, 515, 40, 440, 0.22);
      return [[-300, 0, -300, 790, 1000, 340]];
    }),
    // a barrel, its staves bellied (eight sides), two iron bands, leaning the least bit
    build('Barrel', false, ({ prism }) => {
      const rings = [[0, 230], [180, 268], [370, 282], [560, 268], [740, 232]];
      prism(0, 0, rings, 8, WOOD, 0.2, 0.025, true, DARK);
      prism(0, 0, [[150, 272], [205, 274]], 8, IRON, 0.2, 0.025, false); prism(0, 0, [[535, 274], [590, 272]], 8, IRON, 0.2, 0.025, false);
      return [[-290, 0, -290, 290, 740, 290]];
    }),
    // a ladder leaning on the wall: two rails out at the foot, in at the top; rungs not quite level, one a little loose
    build('Ladder (leaning)', true, ({ box, beam }) => {
      const H = 2300, foot = 620, zAt = y => foot * (1 - y / H) + 40, rungs = 8;
      for (const x of [-230, 230]) beam([x, 0, zAt(0)], [x, H, zAt(H)], 64, WOOD, 0);   // the rails: straight, leaning back to the wall
      for (let k = 1; k < rungs; k++) { const y = k / rungs * H; box(0, y, zAt(y), 470, 40, 44, DARK, jit(0.03), 0, 2); }   // the rungs, level (a touch off square)
      return [[-280, 0, 0, 280, H, foot + 80]];
    }),
    // a pair of plank shutters for a window (each about a metre tall), one hanging a little askew; hinges in iron
    build('Window shutters', true, ({ box }) => {
      const sh = (x, turn) => { for (let k = 0; k < 4; k++) box(x - 150 + k * 100 + jit(5), 1500, 25, 96, 1050 + jit(30), 34, WOOD, turn, 0, 4); box(x, 1250, 45, 400, 60, 18, DARK, turn, 0, 2); box(x, 1750, 45, 400, 60, 18, DARK, turn, 0, 2);
        for (const y of [1250, 1750]) box(x + (x < 0 ? -190 : 190), y, 30, 40, 40, 40, IRON, 0, 0, 2); };
      sh(-480, 0); sh(480, 0.035);
    }),
    // a drainpipe from the eaves down the wall: square, in iron, clamped to the wall, its foot kicked out over a little drain
    build('Drainpipe', true, ({ box }) => {
      const r = 60, top = 3000, z = 90;
      box(0, top, z - 10, 260, 90, 240, IRON, 0, 0, 3);   // its head under the eaves
      for (let k = 0; k < 5; k++) { const y0 = 380 + k * 520, y1 = Math.min(top - 40, y0 + 530); box(jit(5), (y0 + y1) / 2, z, r * 2, y1 - y0, r * 2, IRON, 0, 0, 2); }
      for (const y of [700, 1400, 2100, 2750]) box(0, y, z - 40, 170, 50, 60, IRON, 0, 0, 2);   // clamps
      box(0, 300, z + 60, r * 2, 200, r * 2, IRON, 0, 0.6, 3); box(0, 170, z + 190, r * 2, r * 1.6, 260, IRON, 0, 0, 3);   // the foot, kicked out
      box(0, 15, z + 240, 300, 30, 300, STONE, 0.1, 0, 6);   // the drain under it
    }),
    // a stack of firewood against the wall under a little lean-to roof on two posts
    build('Firewood store', true, ({ box, log }) => {
      const W = 1500, D = 520;
      for (const x of [-W / 2 + 40, W / 2 - 40]) box(x, 750, D - 40, 70, 1500, 70, WOOD, 0, 0, 4);   // posts
      box(0, 1560, D / 2, W + 220, 50, D + 180, ROOF, 0, 0, 8);   // the roof, a slab, sloping a little:
      box(0, 1530, D / 2 + 60, W + 200, 30, 60, DARK, 0, 0, 4);
      box(0, 20, D / 2, W + 60, 40, D, DARK, 0, 0, 6);   // a board under the logs
      for (let row = 0; row < 3; row++) for (let i = 0; i < (row % 2 ? 4 : 5); i++) {   // three rows of chunky logs lying front to back, cut ends toward you, a little higgledy
        const r = 140 + jit(18), y = 185 + row * 255 + jit(12), x = -W / 2 + 170 + i * 290 + (row % 2) * 145 + jit(22), z0 = 40, z1 = D - 30 + jit(45);
        log(x, y, z0, z1, r, 5, WOOD, CLOTH, rnd());
      }
    }),
    // a bar's bottle rack against the wall: a grid of cubbies (four across, three up, on short legs), empty bottles lying in
    // it necks out, a few taken out (their cubbies empty), one lying on the floor in front
    build('Bottle rack', true, ({ box, pt, P, polys }) => {   // (its bottles smooth: they write their own shared points)
      const C = 4, Rw = 3, cw = 230, ch = 230, D = 430, x0 = -C * cw / 2, yB = 160, t = 34;
      // a bottle shaded as the game shades its creatures: eight round, its points shared ring to ring with smooth normals
      // (out from its axis, tipped where it narrows), so the glass rolls light round it: body, shoulder, neck (lying along
      // `dir` from `a`); its mouth a flat cap, its base hidden at the back of the rack
      const bottle = (a, dir, len, r, col, spin = 0) => {
        const l = Math.hypot(...dir), d = dir.map(v => v / l), up = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u0 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]], ul = Math.hypot(...u0), u = u0.map(v => v / ul), v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
        const prof = [[0, r], [0.56, r], [0.7, r * 0.4], [1, r * 0.34]], n = 8;
        const ids = prof.map(([f, rr], i) => { const p0 = prof[Math.max(0, i - 1)], p1 = prof[Math.min(prof.length - 1, i + 1)], tip = -(p1[1] - p0[1]) / (((p1[0] - p0[0]) * len) || 1);
          return Array.from({ length: n }, (_, k) => { const an = spin + k / n * Math.PI * 2, rad = [0, 1, 2].map(i => u[i] * Math.cos(an) + v[i] * Math.sin(an));
            return pt([0, 1, 2].map(i => a[i] + d[i] * len * f + rad[i] * rr), [0, 1, 2].map(i => rad[i] + d[i] * tip)); }); });
        const at = id => [P[id * 4], P[id * 4 + 1], P[id * 4 + 2]], poly = (ix, from) => { const q = ix.map(at), e1 = [0, 1, 2].map(i => q[1][i] - q[0][i]), e2 = [0, 1, 2].map(i => q[2][i] - q[0][i]), nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], m = [0, 1, 2].map(i => q.reduce((s2, w) => s2 + w[i], 0) / q.length);
          const o = nn[0] * (m[0] - from[0]) + nn[1] * (m[1] - from[1]) + nn[2] * (m[2] - from[2]) < 0 ? ix.slice().reverse() : ix;
          polys.push(o.length === 4 ? { type: 0x8004, words: Uint16Array.from([o[0], o[1], o[2], o[3], col, o[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([o[0], o[1], o[2], 0, col, o[0]]), blk: 2 }); };
        for (let i = 0; i < prof.length - 1; i++) { const c = [0, 1, 2].map(j => a[j] + d[j] * len * (prof[i][0] + prof[i + 1][0]) / 2); for (let k = 0; k < n; k++) poly([ids[i][k], ids[i][(k + 1) % n], ids[i + 1][(k + 1) % n], ids[i + 1][k]], c); }
        const tipC = [0, 1, 2].map(i => a[i] + d[i] * len), mouthC = pt(tipC, d), mouth = Array.from({ length: n }, (_, k) => { const an = spin + k / n * Math.PI * 2; return pt([0, 1, 2].map(i => tipC[i] + (u[i] * Math.cos(an) + v[i] * Math.sin(an)) * r * 0.34), d); }), back = [0, 1, 2].map(i => tipC[i] - d[i] * 100);
        for (let k = 0; k < n; k++) poly([mouthC, mouth[k], mouth[(k + 1) % n]], back);
      };
      // the frame: uprights and shelves (only the faces you see), on four short legs
      for (let i = 0; i <= C; i++) box(x0 + i * cw + jit(4), yB + Rw * ch / 2, D / 2, t, Rw * ch + t, D, WOOD, 0, 0, 3, ['front', 'left', 'right']);
      for (let j = 0; j <= Rw; j++) box(0, yB + j * ch + jit(3), D / 2, C * cw + t, t, D, WOOD, 0, 0, 3, ['front', 'top']);
      box(0, yB / 2, D / 2, C * cw + 50, yB, D - 20, DARK, 0, 0, 3, ['front', 'top']);   // a plinth under it
      box(0, yB + Rw * ch / 2, 12, C * cw, Rw * ch, 16, DARK, 0, 0, 0, ['front']);   // its back boards (the dark behind the bottles)
      // the bottles: in some cubbies, not all (a few taken), each a little turned and not quite level
      const full = [[0, 0, 1], [1, 0, 2], [3, 0, 1], [0, 1, 2], [2, 1, 1], [1, 2, 1], [2, 2, 2]];
      for (const [i, j, c] of full) { const cx = x0 + (i + 0.5) * cw + jit(10), cy = yB + j * ch + t / 2 + 62 + jit(6);
        bottle([cx, cy, 30], [jit(0.04), jit(0.03), 1], D + 60 + jit(20), 60, c === 1 ? GLASS1 : GLASS2, rnd()); }
      // one on the floor in front, rolled to one side
      bottle([-260, 62, D + 230], [1, 0, 0.45], 470, 60, GLASS1, 0.6);
      return [[x0 - 30, 0, 0, -x0 + 30, yB + Rw * ch + 40, D + 40]];
    }),
    // a notice board on the wall: a frame of dark wood round a panel of the island's boards, two parchment notices pinned on
    // it a little askew, iron pins
    build('Notice board', true, ({ box }) => {
      box(0, 1350, 40, 900, 700, 40, WOOD, 0, 0, 4, ['front', 'top', 'left', 'right'], PLANKS);   // the panel
      for (const y of [990, 1710]) box(0, y, 55, 1000, 60, 70, DARK, 0, 0, 4, ['front', 'top', 'bottom', 'left', 'right']);   // rails
      for (const x of [-480, 480]) box(x, 1300, 55, 60, 1000, 70, DARK, 0, 0, 4, ['front', 'left', 'right', 'top']);   // posts
      box(-180, 1400, 66, 330, 420, 6, CLOTH, 0, 0.06, 3, ['front'], PARCH); box(210, 1300, 66, 300, 380, 6, CLOTH, 0, -0.08, 3, ['front'], PARCH);   // the notices, askew
      for (const [x, y] of [[-190, 1600], [215, 1480], [-170, 1200]]) box(x, y, 72, 22, 22, 12, IRON, 0, 0, 1, ['front']);
    }),
    // a flower box under a window: the island's boards, soil, a row of the page's flowers (its sprite on low pyramids)
    build('Window flower box', true, ({ box, ttri }) => {
      box(0, 900, 160, 1000, 260, 300, WOOD, 0.01, 0, 5, ['front', 'left', 'right', 'bottom'], PLANKS);
      box(0, 1035, 160, 960, 12, 270, DARK, 0, 0, 3, ['top']);   // its soil
      for (let k = 0; k < 5; k++) { const x0 = -380 + k * 190 + jit(25), z0 = 160 + jit(30), r = 120 + jit(20), h = 45 + jit(15), th = rnd() * 6.28, [fu, fv, fs] = FLOWER;
        const top = [x0, 1040 + h, z0], sq = [0, 1, 2, 3].map(i => [x0 + Math.cos(th + i * Math.PI / 2) * r * 1.4, 1040, z0 + Math.sin(th + i * Math.PI / 2) * r * 1.4]), uv = [[fu, fv], [fu + fs, fv], [fu + fs, fv + fs], [fu, fv + fs]];
        for (let i = 0; i < 4; i++) ttri([top, sq[(i + 1) % 4], sq[i]], [[fu + fs / 2, fv + fs / 2], uv[(i + 1) % 4], uv[i]], 0x1020, true); }
    }),
    // a bench: a seat and a back of the island's light boards on chunky legs, not quite square
    build('Bench', false, ({ box }) => {
      box(0, 430, 0, 1300, 60, 380, WOOD, 0.02, 0, 6, ['top', 'front', 'back', 'left', 'right'], LIGHTWOOD);
      box(0, 750, -170, 1300, 300, 50, WOOD, 0.02, 0.03, 6, ['front', 'back', 'top'], LIGHTWOOD);
      for (const x of [-560, 560]) { box(x, 210, 120, 70, 420, 70, DARK, jit(0.05), 0, 4, ['front', 'left', 'right', 'back']); box(x, 480, -150, 70, 960, 70, DARK, jit(0.05), 0.02, 4, ['front', 'left', 'right', 'back']); }
      return [[-680, 0, -230, 680, 900, 230]];
    }),
    // stone steps at a door: two of the page's stones, the lower one wide, worn a little uneven
    build('Stone steps', true, ({ box }) => {
      box(0, 90, 360, 1300, 180, 720, STONE, 0.01, 0, 14, ['top', 'front', 'left', 'right'], STONETEX);
      box(0, 260, 200, 1100, 170, 400, STONE, -0.015, 0, 12, ['top', 'front', 'left', 'right'], STONETEX);
      return [[-650, 0, 0, 650, 180, 720], [-550, 0, 0, 550, 345, 400]];
    }),
    // a wheelbarrow: a tray of the island's boards, its wheel in front (eight sides, plain), iron handles back to two legs
    build('Wheelbarrow', false, ({ box, beam, faceOut }) => {
      box(0, 470, 0, 700, 300, 560, WOOD, 0, 0, 8, ['front', 'back', 'left', 'right', 'bottom'], PLANKS); box(0, 330, 0, 640, 30, 500, DARK, 0, 0, 4, ['top']);   // the tray, its floor
      const wx = 520, wy = 210, wr = 210, at = (z, k) => { const a = k / 8 * Math.PI * 2; return [wx + Math.cos(a) * wr, wy + Math.sin(a) * wr, z]; }, mid = [wx, wy, 0];
      for (let k = 0; k < 8; k++) faceOut([at(-45, k), at(-45, k + 1), at(45, k + 1), at(45, k)], mid, DARK);
      for (let k = 1; k < 7; k++) { faceOut([at(45, 0), at(45, k), at(45, k + 1)], mid, WOOD); faceOut([at(-45, 0), at(-45, k), at(-45, k + 1)], mid, WOOD); }
      for (const z of [-230, 230]) { beam([wx, wy, z * 0.4], [-760, 640, z], 40, IRON, 0); box(-300, 160, z * 0.9, 40, 320, 40, IRON, 0, 0, 2); }   // the handles, the legs
      return [[-800, 0, -300, 740, 700, 300]];
    }),
    // a pair of rough jars (the slumped shapes read as ceramic: kept for a desert island), their necks tied off
    build('Ceramic jars', false, ({ box }) => {
      box(0, 230, 0, 420, 460, 330, CLOTH, 0.15, 0.08, 30); box(0, 490, 0, 300, 90, 240, CLOTH, 0.2, 0, 20);
      box(360, 200, 120, 400, 400, 320, CLOTH, -0.3, -0.1, 30); box(380, 425, 120, 260, 80, 220, CLOTH, -0.25, 0, 20);
      return [[-260, 0, -260, 620, 560, 340]];
    }),
    // ---- the beach
    // a deck chair: a wooden frame, its seat a sling of striped cloth sagging between the rails (the stripes face by face)
    build('Deck chair', false, ({ beam, faceOut }) => {
      const RED = o.red ?? 0x0a43, CREAM = o.cream ?? 0x1020, ROPE = o.rope ?? 0x1060, back = [0, 1150, -420], seat = [0, 380, 120], foot = [0, 120, 560];
      for (const x of [-290, 290]) { beam([x, 0, -560], [x + jit(8), back[1], back[2]], 40, WOOD, 0); beam([x, 0, 520], [x, 560, -120], 40, WOOD, 0); beam([x, 400, 600], [x, 430, -60], 36, WOOD, 0); }   // the back legs, the front legs, the arms
      beam([-300, back[1], back[2]], [300, back[1], back[2]], 44, WOOD, 0.1); beam([-300, 140, foot[2]], [300, 140, foot[2]], 44, WOOD, 0);
      const sl = t => [0, back[1] + (foot[1] - back[1]) * t - Math.sin(t * Math.PI) * 330, back[2] + (foot[2] - back[2]) * t], N = 6, ab = [0, 2000, 900];
      for (let i = 0; i < N; i++) { const a = sl(i / N), b = sl((i + 1) / N);
        for (const [x0, x1, c] of [[-270, -90, RED], [-90, 90, CREAM], [90, 270, RED]]) { const q = [[x0, a[1], a[2]], [x1, a[1], a[2]], [x1, b[1], b[2]], [x0, b[1], b[2]]]; faceOut(q, [0, a[1] + 900, a[2] + 600], c); faceOut(q, [0, a[1] - 900, a[2] - 600], c); } }   // (both sides)
      return [[-320, 0, -580, 320, 1180, 620]];
    }),
    // a beach parasol: a pole stuck in the sand a little off true, eight panels of red and cloth, seen from above and below
    build('Beach parasol', false, ({ beam, faceOut }) => {
      const RED = o.red ?? 0x0a43, CREAM = o.cream ?? 0x1020, ROPE = o.rope ?? 0x1060, top = [60, 2350, 30], R = 1250, n = 8, rim = k => { const a = k / n * Math.PI * 2 + 0.2; return [top[0] + Math.cos(a) * R, top[1] - 420 + jit(40), top[2] + Math.sin(a) * R]; };
      beam([0, 0, 0], [top[0], top[1] + 80, top[2]], 50, WOOD, 0.2);
      const rims = Array.from({ length: n }, (_, k) => rim(k));
      for (let k = 0; k < n; k++) { const q = [top, rims[(k + 1) % n], rims[k]], c = k % 2 ? RED : CREAM; faceOut(q, [top[0], top[1] - 2000, top[2]], c); faceOut(q, [top[0], top[1] + 2000, top[2]], c); }
      return [[-60, 0, -60, 120, 2300, 120]];
    }),
    // a rowboat turned over on the sand: a hull of the island's boards (stations along it, keel up), a dark keel strip
    build('Upturned rowboat', false, ({ tface, faceOut, beam }) => {
      const L2 = 1050, W = 380, H = 360, st = [], NS = 9, [tu, tv, ts] = PLANKS;
      for (let i = 0; i <= NS; i++) { const x = -L2 + 2 * L2 * i / NS, f = Math.max(0, 1 - (x / L2) ** 2), w = W * Math.sqrt(f) + 8, h = H * (0.75 + 0.25 * f) + (x > 0 ? x / L2 * 80 : 0), dip = jit(10);
        st.push([[x, 0, -w], [x, h * 0.62 + dip, -w * 0.82], [x, h + dip, 0], [x, h * 0.62 + dip, w * 0.82], [x, 0, w]]); }
      for (let i = 0; i < NS; i++) for (let k = 0; k < 4; k++) { const q = [st[i][k], st[i + 1][k], st[i + 1][k + 1], st[i][k + 1]], m = q.reduce((a, v) => [a[0] + v[0] / 4, 0, 0], [0, 0, 0]);
        const d = [0, 0, 0]; const n0 = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], n1 = [q[3][0] - q[0][0], q[3][1] - q[0][1], q[3][2] - q[0][2]], nn = [n0[1] * n1[2] - n0[2] * n1[1], n0[2] * n1[0] - n0[0] * n1[2], n0[0] * n1[1] - n0[1] * n1[0]];
        const cy = (q[0][1] + q[2][1]) / 2, cz = (q[0][2] + q[2][2]) / 2, out = nn[1] * cy + nn[2] * cz > 0;
        tface(out ? q : [q[3], q[2], q[1], q[0]], out ? [[tu, tv], [tu + ts, tv], [tu + ts, tv + 40], [tu, tv + 40]] : [[tu, tv + 40], [tu + ts, tv + 40], [tu + ts, tv], [tu, tv]], WOOD); }
      beam([-L2 - 20, H * 0.75 + 10, 0], [L2 + 30, H + 95, 0], 46, DARK, 0);   // the keel
      return [[-L2, 0, -W, L2, H + 60, W]];
    }),
    // driftwood: a bleached branch, crooked in three pieces, and a stub beside it
    build('Driftwood', false, ({ faceOut }) => {
      const BLEACH = o.bleach ?? 0x1020, tube = (a, b, r0, r1, n = 6) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), t = d.map(v => v / l), u = [-t[2], 0, t[0]].map(v => v / (Math.hypot(t[0], t[2]) || 1)), v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
        const ring = (p, r, k) => { const an = k / n * Math.PI * 2; return [p[0] + (u[0] * Math.cos(an) + v[0] * Math.sin(an)) * r, p[1] + (u[1] * Math.cos(an) + v[1] * Math.sin(an)) * r, p[2] + (u[2] * Math.cos(an) + v[2] * Math.sin(an)) * r]; }, mid = a.map((q, i) => (q + b[i]) / 2);
        for (let k = 0; k < n; k++) faceOut([ring(a, r0, k), ring(b, r1, k), ring(b, r1, k + 1), ring(a, r0, k + 1)], mid, BLEACH);
        for (let k = 1; k < n - 1; k++) { faceOut([ring(a, r0, 0), ring(a, r0, k), ring(a, r0, k + 1)], b, 0x0c53); faceOut([ring(b, r1, 0), ring(b, r1, k), ring(b, r1, k + 1)], a, BLEACH); } };
      const p = [[-950, 70, -120], [-300, 95, 60], [380, 80, -40], [900, 140, 230]];
      tube(p[0], p[1], 85, 75); tube(p[1], p[2], 75, 60); tube(p[2], p[3], 60, 30, 5); tube(p[1], [-120, 330, 350], 40, 18, 5);   // the branch, a crooked arm
      tube([300, 50, 500], [620, 65, 640], 55, 45);
      return [[-1000, 0, -200, 950, 200, 300]];
    }),
    // buoys and rope by the boats: two floats (red and cloth, eight sides), a coil of rope flat on the sand, a stake
    build('Buoys and rope', false, ({ prism, beam }) => {
      const RED = o.red ?? 0x0a43, CREAM = o.cream ?? 0x1020, ROPE = o.rope ?? 0x1060;
      prism(0, 0, [[0, 70], [120, 205], [300, 190], [420, 50]], 6, RED, 0.1, 0.0, true, CLOTH);
      prism(380, 260, [[0, 60], [110, 175], [260, 150], [340, 40]], 6, CREAM, 0.4, 0.0, true, RED);
      prism(-420, 220, [[0, 235], [80, 225]], 8, ROPE, 0, 0, true, DARK);   // the coil (a low drum, its top dark)
        beam([150, 0, -330], [180, 650, -350], 60, WOOD, 0.3); beam([0, 400, 0], [165, 560, -340], 18, ROPE, 0);   // the stake, a line to it
      return [[-660, 0, -400, 580, 650, 470]];
    }),
    // ---- the docks
    // a mooring bollard: an iron post with a lip at its head (eight sides), a turn of rope round its neck and off along the quay
    build('Mooring bollard', false, ({ prism, beam }) => {
      const ROPE = o.rope ?? 0x1060;
      prism(0, 0, [[0, 210], [60, 190], [330, 165], [380, 200], [440, 215], [470, 180]], 8, IRON, 0.1, 0.01, true, IRON);
      prism(0, 0, [[250, 185], [300, 182]], 8, ROPE, 0.5, 0.01, false);   // the turn of rope
      beam([150, 270, 60], [900, 40, 260], 36, ROPE, 0.4); beam([900, 40, 260], [1500, 20, 180], 36, ROPE, 0.1);   // and off along the quay
      return [[-220, 0, -220, 220, 470, 220]];
    }),
    // a crate of the day's catch: the island's boards, a few fish (silver, four sides) laid across the top, one fallen out
    build('Fish crate', false, ({ box, beam }) => {
      const FISH = o.fish ?? 0x10d0;
      box(0, 170, 0, 700, 340, 460, WOOD, 0.04, 0, 6, ['front', 'back', 'left', 'right'], PLANKS); box(0, 300, 0, 650, 20, 410, DARK, 0.04, 0, 3, ['top']);
      const fish = (x, y, z, ang, l = 360) => { const c = Math.cos(ang) * l / 2, s = Math.sin(ang) * l / 2; beam([x - c, y, z - s], [x + c * 0.6, y + 8, z + s * 0.6], 90, FISH, 0.78); beam([x + c * 0.6, y + 8, z + s * 0.6], [x + c, y + 10, z + s], 40, FISH, 0.78); };   // a body, then its tail
      fish(-150, 335, -80, 0.3); fish(90, 340, 60, -0.2); fish(-60, 345, 130, 2.9); fish(180, 340, -120, 3.3, 320);
      fish(560, 40, 260, 1.1, 340);   // the one on the boards
      return [[-370, 0, -250, 370, 360, 250]];
    }),
    // a capstan to haul on: a wooden drum, waisted, on an iron foot, two bars through its head (one pushed further than the other)
    build('Capstan', false, ({ prism, beam }) => {
      prism(0, 0, [[0, 330], [90, 300]], 8, IRON, 0.2, 0, true, IRON);
      prism(0, 0, [[90, 230], [300, 190], [520, 215], [640, 250], [700, 240]], 8, WOOD, 0.15, 0.01, true, DARK);
      beam([-820, 610, 30], [700, 625, -40], 50, WOOD, 0.1); beam([20, 600, -560], [-30, 590, 950], 50, WOOD, 0.6);
      return [[-330, 0, -330, 330, 700, 330]];
    }),
    // a life ring on its post: red and cream in quarters (ten segments round, square in section), a peg to hang it on
    build('Life ring post', false, ({ box, faceOut }) => {
      const RED = o.red ?? 0x0a43, CREAM = o.cream ?? 0x1020;
      box(0, 750, 0, 120, 1500, 120, WOOD, 0, 0.01, 6, ['front', 'back', 'left', 'right', 'top']); box(0, 1150, 90, 50, 50, 140, DARK, 0, 0, 2);
      const cy = 980, cz = 150, R = 300, r = 70, n = 12, m = 4, at = (i, j) => { const a = i / n * Math.PI * 2, b = j / m * Math.PI * 2 + Math.PI / 4, rr = R + Math.cos(b) * r; return [Math.cos(a) * rr, cy + Math.sin(a) * rr, cz + Math.sin(b) * r]; };
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = (i + 0.5) / n * Math.PI * 2; faceOut([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], [Math.cos(a) * R, cy + Math.sin(a) * R, cz], Math.floor(i / 3) % 2 ? CREAM : RED); }
      return [[-100, 0, -100, 100, 1500, 100]];
    }),
    // oil drums as the game draws them: steel, blue-green, two ribs round each, a red bung on the lid; one stood on the other,
    // a little off centre and turned
    // a harbour boat after the game's own: a long hull, pale above a red waterline, a peach deck; a tall cabin aft with the
    // wheelhouse on it (its glass in front), a red funnel, a thin mast; forward, a green awning on two posts over a bench,
    // a hatch at the bow and a rail each side. Its origin is the waterline (place it at the sea's height, y 0). Twinsen
    // (about 1240 tall) comes to the cabin's door height; the deck stands about at a quay's height.
    build('Harbour boat', false, ({ box, prism, beam, faceOut }) => {
      const HULL = o.hull ?? 0x0bd4, DECK = o.deck ?? 0x0a56, RED = o.red ?? 0x0c43, DRED = o.dred ?? 0x0c41, GREEN = o.awning ?? 0x0b84, GLASS = o.glassBoat ?? 0x0aa6, MAST = o.mast ?? 0x0d63, POST = o.post ?? 0x0ce2, FRAME = DARK;
      // the hull by stations from the stern to the bow: [x, half its width at the deck, the deck's height, x of its bottom]
      const ST = [[-3400, 1250, 900, -3350], [-1900, 1400, 880, -1900], [1400, 1400, 900, 1400], [2700, 1150, 970, 2550], [3650, 650, 1060, 3250], [4150, 60, 1140, 3500]];
      const deckE = (st, sd) => [st[0], st[2], sd * st[1]];
      const band = (st, sd) => { const t = (st[2] - 330) / (st[2] + 450); return [st[0] + (st[3] - st[0]) * t, 330, sd * st[1] * 0.96]; };   // (the red band's top)
      const bot = (st, sd) => [st[3], -450, sd * st[1] * 0.78];
      for (let i = 0; i < ST.length - 1; i++) {
        const a = ST[i], b = ST[i + 1], mid = [(a[0] + b[0]) / 2, 300, 0];
        for (const sd of [-1, 1]) { faceOut([deckE(a, sd), deckE(b, sd), band(b, sd), band(a, sd)], mid, HULL); faceOut([band(a, sd), band(b, sd), bot(b, sd), bot(a, sd)], mid, RED); }
        faceOut([deckE(a, -1), deckE(b, -1), deckE(b, 1), deckE(a, 1)], [mid[0], -3000, 0], DECK);
      }
      const s0 = ST[0];   // the transom, flat across the stern
      faceOut([deckE(s0, -1), deckE(s0, 1), band(s0, 1), band(s0, -1)], [0, 300, 0], HULL); faceOut([band(s0, -1), band(s0, 1), bot(s0, 1), bot(s0, -1)], [0, 300, 0], RED);
      // the cabin aft, the wheelhouse on it, its glass in front
      box(-1200, 1625, 0, 3800, 1450, 2300, HULL, 0, 0, 6, ['top', 'front', 'back', 'left', 'right']);
      box(-2250, 2800, 0, 1700, 900, 1900, HULL, 0, 0, 6, ['top', 'front', 'back', 'left', 'right']);
      box(-1395, 2930, 0, 14, 340, 1600, GLASS, 0, 0, 0, ['right']);
      for (const z of [1, -1]) for (const x of [250, -250]) box(x, 1750, z * 1152, 300, 420, 6, FRAME, 0, 0, 0, [z > 0 ? 'front' : 'back']);   // its windows
      box(698, 1500, 0, 6, 900, 600, FRAME, 0, 0, 0, ['right']);   // a door forward
      // the funnel (red, its top dark red) and the mast
      prism(-600, 0, [[2350, 440], [2700, 440]], 6, RED, 0.26, 0, false);
      prism(-600, 0, [[2700, 430], [3450, 400]], 6, DRED, 0.26, 0, true, FRAME);
      beam([-2600, 3250, 400], [-2560, 4750, 400], 32, MAST, 0.3);
      // forward: the awning on two posts over a bench, the hatch at the bow, a rail each side
      box(1800, 2060, 0, 1850, 60, 2300, GREEN, 0, 0, 4, ['top', 'front', 'back', 'right', 'bottom']);
      for (const z of [1, -1]) box(2650, 1490, z * 1060, 60, 1100, 60, POST, 0, 0, 2, ['front', 'back', 'left', 'right']);
      box(1700, 1080, 0, 1200, 360, 1100, DECK, 0, 0, 6, ['top', 'front', 'back', 'right', 'left']);
      box(3200, 1160, 0, 700, 260, 760, DECK, 0, 0, 5, ['top', 'front', 'back', 'right', 'left']);
      for (const z of [1, -1]) box(1700, 1320, z * 1160, 1900, 34, 34, POST, 0, 0, 0, ['top', z > 0 ? 'front' : 'back']);
      return [[-3400, -450, -1400, 4150, 4750, 1400]];
    }),
    // ---- the ferry: the harbour boat twice the size, built to be boarded (doors and stairs Twinsen fits, rails at his
    // waist, benches, a gangway to the quay). Too many points for one of the game's models (550), so four, kept as one
    // kit, all with their origin at the waterline amidships: the hull, the cabin, the rails and stairs, the deck's fittings.
    ...(() => {
      const HULL = o.hull ?? 0x0bd4, DECK = o.deck ?? 0x0a56, RED = o.red ?? 0x0c43, DRED = o.dred ?? 0x0c41, GREEN = o.awning ?? 0x0b84, GLASS = o.glassBoat ?? 0x0aa6, MAST = o.mast ?? 0x0d63, POST = o.post ?? 0x0ce2, FRAME = DARK, CREAM = o.cream ?? 0x1020;
      // the hull by stations from the stern to the bow: [x, half its width at the deck, the deck's height, x of its bottom]
      const ST = [[-6800, 2500, 1400, -6700], [-3800, 2800, 1380, -3800], [2800, 2800, 1400, 2800], [5400, 2300, 1480, 5100], [7300, 1300, 1600, 6500], [8300, 120, 1720, 7000]];
      const BAND = 500, KEEL = -900, CAB = { x0: -6000, x1: 1400, y0: 1400, y1: 4000, hw: 2100 }, WH = { x0: -6000, x1: -2600, y1: 5800, hw: 1900 };
      const deckE = (st, sd, ins = 0) => [st[0], st[2], sd * (st[1] - ins)];
      const band = (st, sd) => { const t = (st[2] - BAND) / (st[2] - KEEL); return [st[0] + (st[3] - st[0]) * t, BAND, sd * st[1] * 0.96]; };
      const bot = (st, sd) => [st[3], KEEL, sd * st[1] * 0.78];
      const deckAt = x => { for (let i = 0; i < ST.length - 1; i++) if (x <= ST[i + 1][0]) { const a = ST[i], b = ST[i + 1], t = (x - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; } return [ST[5][1], ST[5][2]]; };   // [half width, height]
      // the game's shading on a curved surface: quads sharing their corners, each corner's normal the average of the faces
      // round it (so the light rolls along the hull and round its bilge), each quad wound to face away from its `from`
      const smooth = (pt, polys, Q) => {
        const V = new Map(), key = q => q.map(Math.round).join(','), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        for (const f of Q) { let v = f.v; const n = cr(sub(v[2], v[0]), sub(v[3], v[1])), m = v.reduce((a, q) => [a[0] + q[0] / 4, a[1] + q[1] / 4, a[2] + q[2] / 4], [0, 0, 0]);
          if (n[0] * (m[0] - f.from[0]) + n[1] * (m[1] - f.from[1]) + n[2] * (m[2] - f.from[2]) < 0) { v = v.slice().reverse(); n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; } f.w = v;
          for (const q of v) { const k = key(q); const e = V.get(k) || V.set(k, { q, n: [0, 0, 0] }).get(k); e.n[0] += n[0]; e.n[1] += n[1]; e.n[2] += n[2]; } }
        for (const e of V.values()) e.i = pt(e.q, e.n);
        for (const f of Q) { const ix = f.w.map(q => V.get(key(q)).i); polys.push({ type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], f.col, ix[0]]), blk: 0 }); }
      };
      const PL = PLANKS, deckCell = (tface, x0, x1, z0, z1) => {   // a piece of deck in the island's boards (they run along the boat)
        const y0 = deckAt(x0)[1], y1 = deckAt(x1)[1], [tu, tv, ts] = PL;
        tface([[x0, y0, z0[0]], [x0, y0, z1[0]], [x1, y1, z1[1]], [x1, y1, z0[1]]], [[tu, tv], [tu + ts, tv], [tu + ts, tv + ts], [tu, tv + ts]], WOOD);
      };
      const seg = (box, p, q, h, w, col, faces) => { const dx = q[0] - p[0], dz = q[2] - p[2]; box((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, Math.hypot(dx, dz), h, w, col, Math.atan2(dz, dx), 0, 0, faces); };   // a straight piece from p to q (level)
      return [
        build('Ferry hull', false, ({ box, faceOut, tface, pt, polys }) => {
          const Q = [];
          for (let i = 0; i < ST.length - 1; i++) {
            const a = ST[i], b = ST[i + 1], mid = [(a[0] + b[0]) / 2, 400, 0];
            for (const sd of [-1, 1]) Q.push({ v: [deckE(a, sd), deckE(b, sd), band(b, sd), band(a, sd)], col: HULL, from: mid }, { v: [band(a, sd), band(b, sd), bot(b, sd), bot(a, sd)], col: RED, from: mid });
          }
          smooth(pt, polys, Q);
          // the deck in boards (the middle under the cabin left out: it is never seen)
          const xs = [-6800, -6000, -4800, -3600, -2400, -1200, 0, 1400, 2600, 3800, 5000, 6200, 7300, 8300];
          for (let i = 0; i < xs.length - 1; i++) { const x0 = xs[i], x1 = xs[i + 1], h0 = deckAt(x0)[0], h1 = deckAt(x1)[0], under = x0 >= CAB.x0 && x1 <= CAB.x1;
            const zs = [[-h0, -h1], [-h0 / 3, -h1 / 3], [h0 / 3, h1 / 3], [h0, h1]];
            for (let j = 0; j < 3; j++) if (!(under && j === 1)) deckCell(tface, x0, x1, zs[j], zs[j + 1]); }
          const s0 = ST[0];
          faceOut([deckE(s0, -1), deckE(s0, 1), band(s0, 1), band(s0, -1)], [0, 400, 0], HULL); faceOut([band(s0, -1), band(s0, 1), bot(s0, 1), bot(s0, -1)], [0, 400, 0], RED);
          for (const sd of [1, -1]) {   // a peach rub strip along the deck edge, and portholes
            for (let i = 0; i < ST.length - 1; i++) { const a = deckE(ST[i], sd), b = deckE(ST[i + 1], sd), lo = p => [p[0], p[1] - 140, p[2] * 1.004]; faceOut([[a[0], a[1], a[2] * 1.004], [b[0], b[1], b[2] * 1.004], lo(b), lo(a)], [(a[0] + b[0]) / 2, 400, 0], DECK); }
            for (const x of [-3300, -2100, -900, 300, 1500, 2500]) box(x, 880, sd * 2752, 300, 300, 6, FRAME, 0, 0, 0, [sd > 0 ? 'front' : 'back']);
          }
          return [[-6800, KEEL, -2800, 8300, 1720, 2800]];
        }),
        build('Ferry cabin', false, ({ box, sprism, beam }) => {
          const cx = (CAB.x0 + CAB.x1) / 2, cw = CAB.x1 - CAB.x0, ch = CAB.y1 - CAB.y0;
          box(cx, (CAB.y0 + CAB.y1) / 2, 0, cw, ch, CAB.hw * 2, HULL, 0, 0, 8, ['top', 'front', 'back', 'left', 'right']);
          const wx = (WH.x0 + WH.x1) / 2, ww = WH.x1 - WH.x0;
          box(wx, (CAB.y1 + WH.y1) / 2, 0, ww, WH.y1 - CAB.y1, WH.hw * 2, HULL, 0, 0, 8, ['top', 'front', 'back', 'left', 'right']);
          box(wx + 100, WH.y1 + 50, 0, ww + 500, 100, WH.hw * 2 + 300, CREAM, 0, 0, 4, ['top', 'front', 'back', 'right', 'bottom']);   // its roof, overhanging
          box(WH.x1 + 4, 5050, 0, 12, 850, WH.hw * 2 - 400, GLASS, 0, 0, 0, ['right']);   // the wheelhouse's glass in front
          for (const sd of [1, -1]) {
            const f = sd > 0 ? 'front' : 'back';
            for (const x of [-5200, -3900]) box(x, 5050, sd * (WH.hw + 4), 900, 700, 6, GLASS, 0, 0, 0, [f]);   // and its side windows
            for (const x of [-5200, -4100, -3000, -1800, 700]) box(x, 2950, sd * (CAB.hw + 4), 950, 800, 6, GLASS, 0, 0, 0, [f]);   // the cabin's windows
            box(-300, 2250, sd * (CAB.hw + 4), 1000, 1700, 6, FRAME, 0, 0, 0, [f]);   // a door each side
          }
          box(CAB.x1 + 4, 2250, 0, 12, 1700, 1000, FRAME, 0, 0, 0, ['right']);   // the front door
          for (const z of [-1350, 1350]) box(CAB.x1 + 4, 2950, z, 12, 800, 1000, GLASS, 0, 0, 0, ['right']);
          sprism(-1200, 0, [[CAB.y1, 880], [CAB.y1 + 700, 880]], 8, RED, 0.2, false);   // the funnel, round (the game's smooth shading)
          sprism(-1200, 0, [[CAB.y1 + 700, 860], [CAB.y1 + 2900, 820]], 8, DRED, 0.2, true, FRAME);
          beam([-5200, WH.y1 + 100, 0], [-5150, WH.y1 + 3300, 0], 70, MAST, 0.3);   // the mast, a yard across it
          beam([-5170, WH.y1 + 2400, -800], [-5170, WH.y1 + 2400, 800], 50, MAST, 0);
          return [[CAB.x0, CAB.y0, -CAB.hw, CAB.x1, WH.y1 + 3300, CAB.hw]];
        }),
        build('Ferry rails', false, ({ box, beam }) => {
          // the main deck's rail, forward of the cabin, round the bow (a top rail at Twinsen's waist, a mid rail, posts)
          const ins = 160, P = (x, sd) => { const [hw, y] = deckAt(x); return [x, y, sd * (hw - ins)]; };
          const xs = [CAB.x1, 2800, 4100, 5400, 6350, 7300], tip = (() => { const [hw, y] = deckAt(8100); return [8100, y, 0]; })();
          for (const sd of [1, -1]) {
            const pts = xs.map(x => P(x, sd)).concat([tip]);
            for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1];
              for (const [h, w] of [[1000, 50], [520, 36]]) seg(box, [p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]], w, w, POST, ['top', sd > 0 ? 'front' : 'back']);
              box(p[0], p[1] + 500, p[2], 60, 1000, 60, POST, 0, 0, 0, [sd > 0 ? 'front' : 'back', 'right']); }
          }
          box(tip[0], tip[1] + 500, 0, 60, 1000, 60, POST, 0, 0, 0, ['front', 'right', 'back']);
          // the upper deck's rail: round the cabin's roof forward of the wheelhouse
          const yU = CAB.y1, r = CAB.hw - 80, xA = WH.x1, xB = CAB.x1 - 80;
          for (const [p, q, f] of [[[xA, yU, r], [xB, yU, r], 'front'], [[xA, yU, -r], [xB, yU, -r], 'back'], [[xB, yU, -r], [xB, yU, r], 'right']]) seg(box, [p[0], p[1] + 950, p[2]], [q[0], q[1] + 950, q[2]], 45, 45, POST, ['top', f]);
          for (const [x, z] of [[xB, r], [xB, -r], [xB, 0], [(xA + xB) / 2, r], [(xA + xB) / 2, -r], [xA + 60, r], [xA + 60, -r]]) box(x, yU + 475, z, 55, 950, 55, POST, 0, 0, 0, ['right', z >= 0 ? 'front' : 'back']);
          // stairs up the starboard side, from the main deck forward to the cabin's roof, Twinsen's width
          const n = 8, sx0 = 1250, sx1 = -650, z = CAB.hw + 275;
          for (let i = 0; i < n; i++) { const x = sx0 + (sx1 - sx0) * (i + 0.5) / n, y = CAB.y0 + (CAB.y1 - CAB.y0) * (i + 1) / n; box(x, y - 30, z, Math.abs(sx1 - sx0) / n + 20, 60, 520, WOOD, 0, 0, 0, ['top', 'right', 'front'], PLANKS); }
          beam([sx0 + 60, CAB.y0, z + 280], [sx1, CAB.y1, z + 280], 50, POST, 0); beam([sx0 + 60, CAB.y0 + 900, z + 280], [sx1, CAB.y1 + 900, z + 280], 40, POST, 0);   // its stringer, its handrail
          return [[CAB.x0, CAB.y0, -2800, 8300, CAB.y1 + 1000, 2800]];
        }),
        build('Ferry deck', false, ({ box, sprism, faceOut, tface }) => {
          // the green awning on two posts forward of the cabin, benches under it, a hatch and bollards at the bow
          const ax0 = CAB.x1, ax1 = 4600, ay = 3700;
          box((ax0 + ax1) / 2, ay, 0, ax1 - ax0, 80, 4100, GREEN, 0, 0, 6, ['top', 'front', 'back', 'right', 'bottom']);
          for (const sd of [1, -1]) box(ax1 - 60, (1440 + ay) / 2, sd * 1950, 80, ay - 1440, 80, POST, 0, 0, 0, ['front', 'back', 'right', 'left']);
          for (const sd of [1, -1]) {   // benches facing in
            box(3000, 1400 + 230, sd * 1500, 2000, 60, 520, WOOD, 0, 0, 4, ['top', 'front', 'back', 'right'], LIGHTWOOD);
            box(3000, 1400 + 600, sd * 1780, 2000, 520, 60, WOOD, 0, 0, 4, ['top', sd > 0 ? 'back' : 'front', 'right'], LIGHTWOOD);
            for (const x of [2150, 3850]) box(x, 1400 + 110, sd * 1500, 70, 220, 400, FRAME, 0, 0, 0, ['right', sd > 0 ? 'back' : 'front']);
          }
          box(6400, 1680, 0, 1100, 260, 1100, WOOD, 0, 0, 6, ['top', 'front', 'back', 'right', 'left'], PLANKS);
          for (const sd of [1, -1]) sprism(5600, sd * 1500, [[1470, 170], [1800, 150], [1860, 200]], 8, POST, 0.3, true, POST);
          // a life ring each side of the cabin, red and cream
          for (const sd of [1, -1]) { const cx = 900, cy = 2700, z = sd * (CAB.hw + 10), R0 = 230, R1 = 380, n = 8;
            for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, b = (k + 1) / n * Math.PI * 2, P = (r, t) => [cx + Math.cos(t) * r, cy + Math.sin(t) * r, z];
              faceOut([P(R0, a), P(R1, a), P(R1, b), P(R0, b)], [cx, cy, z - sd * 100], Math.floor(k / 2) % 2 ? CREAM : RED); } }
          // the gangway down to the quay, port side (the quay about 650 below the deck)
          const gx0 = 1900, gx1 = 3000, gz0 = -2700, gz1 = -4600, gy0 = 1420, gy1 = 760;
          { const [tu, tv, ts] = PLANKS; tface([[gx0, gy0, gz0], [gx1, gy0, gz0], [gx1, gy1, gz1], [gx0, gy1, gz1]], [[tu, tv], [tu + ts, tv], [tu + ts, tv + ts], [tu, tv + ts]], WOOD); }   // its boards
          faceOut([[gx0, gy0, gz0], [gx1, gy0, gz0], [gx1, gy1, gz1], [gx0, gy1, gz1]], [(gx0 + gx1) / 2, 4000, (gz0 + gz1) / 2], FRAME);
          return [[gx0, 1400, gz1, 7000, ay + 40, 2100]];
        }),
        // ---- my take on the game's ferry (its model 70: about 4000 long, 2400 high), half as big again, after its side, three-
        // quarter and top views: a long pod with a blunt pointed bow and a square stern, yellow, a thick dark red stripe at
        // the deck, a thin red stripe and a grey band of windows above it, a red roof raked down to a cyan windscreen at the
        // bow; a door and a pale panel forward on each side, a white hexagon aft; two thruster pods at the stern; dark davits
        // at the stern holding the lifeboat out behind it. Smooth shading, as the game's. Two models in one kit.
        ...(() => {
          const YEL = o.ferryYellow ?? 0x0b64, ROOF = o.ferryRoof ?? 0x0a44, STRIPE = 0x0c41, THIN = 0x0c43, BAND = o.ferryBand ?? 0x0bd4, GL = o.glassBoat ?? 0x0aa6, WIN = 0x0ac6, PANEL = 0x0a66, HEX = 0x0ae6, DAV = 0x0bb2, BOATW = o.lifeboat ?? 0x0a52, NOZ = FRAME;
          const HL = 3000, HW = 1950;   // half its length and width
          // the plan, half of it from the bow tip to the stern's middle (x along the length, z across, in halves)
          const H = [[1, 0], [0.93, 0.33], [0.76, 0.76], [0.56, 0.96], [0.2, 1], [-0.3, 1], [-0.72, 1], [-0.93, 0.97], [-1, 0.83], [-1, 0.38], [-1, 0]];
          const PLAN = H.concat(H.slice(1, -1).reverse().map(([x, z]) => [x, -z]));
          // rings bottom to top: [y, bow scale, stern scale, width scale, the colour above it]
          // (below the stripe the hull tucks in, and underneath it is hollow: a tunnel up into it, as the game's ferry)
          const RG = [[-600, 0.8, 0.84, 0.78, YEL], [0, 0.93, 0.94, 0.9, YEL], [500, 0.99, 0.99, 0.97, YEL], [1100, 1, 1, 1, STRIPE], [1500, 0.985, 0.985, 0.98, YEL],
            [2100, 0.965, 0.97, 0.965, THIN], [2250, 0.96, 0.965, 0.96, BAND], [2700, 0.93, 0.95, 0.94, YEL], [2850, 0.9, 0.94, 0.925, ROOF], [3350, 0.66, 0.88, 0.84, ROOF], [3600, 0.5, 0.78, 0.68, ROOF]];
          const ringPts = ([y, bs, ss, ws]) => PLAN.map(([x, z]) => [x * HL * (x > 0 ? bs : ss), y, z * HW * ws]);
          const bowQuad = k => { const x = (PLAN[k][0] + PLAN[(k + 1) % PLAN.length][0]) / 2; return x > 0.5; };   // (the roof's front: the windscreen)
          return [
            build('Round ferry', false, ({ box, beam, faceOut, pt, polys }) => {
              const R = RG.map(ringPts), N = PLAN.length, Q = [];
              for (let i = 0; i < R.length - 1; i++) { const ym = (RG[i][0] + RG[i + 1][0]) / 2; for (let k = 0; k < N; k++) Q.push({ v: [R[i][k], R[i][(k + 1) % N], R[i + 1][(k + 1) % N], R[i + 1][k]], col: i >= 7 && i <= 8 && bowQuad(k) ? GL : RG[i][4], from: [0, ym, 0] }); }
              const top = R[R.length - 1], c = [-300, 3660, 0];
              for (let k = 0; k < N; k++) Q.push({ v: [c, top[k], top[(k + 1) % N], c], col: ROOF, from: [0, 0, 0] });
              smooth(pt, polys, Q);
              { const b = R[0], inner = ringPts([300, 0.72, 0.76, 0.5]), ci = [0, 380, 0], Q2 = [];   // the hollow underneath: in from the bottom edge and up, then its roof
                for (let k = 0; k < N; k++) { Q2.push({ v: [b[k], b[(k + 1) % N], inner[(k + 1) % N], inner[k]], col: YEL, from: [0, 2500, 0] }); Q2.push({ v: [ci, inner[(k + 1) % N], inner[k], ci], col: STRIPE, from: [0, 2500, 0] }); }
                smooth(pt, polys, Q2); }

              for (const sd of [1, -1]) {   // the straight sides: windows in the grey band, the door and its pale panel forward, a white hexagon aft
                const zb = sd * 1872, f = sd > 0 ? 'front' : 'back', zs = sd * 1910;
                box(-1100, 2330, sd * 1885, 620, 640, 6, GL, 0, 0, 0, [f]); box(250, 2330, sd * 1885, 900, 640, 6, GL, 0, 0, 0, [f]);   // cyan windows across the stripes
                box(-2400, 2050, sd * 1915, 520, 1000, 6, FRAME, 0, 0, 0, [f]);   // the door, aft
                   // the panel, its window
                const hx = -2100, hy = 1830, r0 = 190, r1 = 250, zh = sd * 1915;   // the hexagon
                for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + Math.PI / 6, b = (k + 1) / 6 * Math.PI * 2 + Math.PI / 6, P = (r, t) => [hx + Math.cos(t) * r, hy + Math.sin(t) * r, zh];
                  faceOut([P(r0, a), P(r1, a), P(r1, b), P(r0, b)], [hx, hy, zh - sd * 100], HEX); }
              }
              for (const sd of [1, -1]) {   // the thruster pods at the stern, their nozzles dark
                // the stern's two hexagonal thruster pods, side by side, low (as the game's: flat six-sided cans, dark at the end)
                { const zc = sd * 620, yc = 950, r = 430, x0 = -2600, x1 = -3380, P = (x, k) => { const a = k / 6 * Math.PI * 2 + Math.PI / 6; return [x, yc + Math.cos(a) * r, zc + Math.sin(a) * r]; };
                  for (let k = 0; k < 6; k++) faceOut([P(x0, k), P(x1, k), P(x1, k + 1), P(x0, k + 1)], [(x0 + x1) / 2, yc, zc], YEL);
                  for (let k = 1; k < 5; k++) faceOut([P(x1, 0), P(x1, k), P(x1, k + 1)], [x0, yc, zc], NOZ); }
                const b0 = [2300, 650, sd * 700], b1 = [2850, 700, sd * 1000]; beam(b0, b1, 200, 0x0a63, 0.4); box(b1[0] + 18, b1[1], b1[2], 36, 180, 180, 0x0ac4, 0, 0, 0, ['right', sd > 0 ? 'front' : 'back']);   // a small light each side of the bow
              }
              return [[-3350, -600, -HW, HL, 3660, HW]];
            }),
            build('Round ferry davits', false, ({ box, beam, pt, polys }) => {
              box(-2150, 3480, 0, 700, 300, 900, BAND, 0, 0, 4, ['top', 'front', 'back', 'left', 'right']);   // a hatch on the roof aft
              for (const sd of [1, -1]) box(-2250, 3500, sd * 1560, 900, 700, 50, DAV, 0, 0.55, 2, ['top', sd > 0 ? 'front' : 'back', 'back', 'front', 'left', 'right']);   // the two fins on its top sides, swept back
              // two dark davits from the stern, up and back, the lifeboat hanging out behind the stern on two lines
              for (const sd of [1, -1]) { const z = sd * 1150, P0 = [-2700, 2700, z], P1 = [-2750, 4350, z], P2 = [-2950, 4650, z];
                beam(P0, P1, 230, DAV, 0.4); beam(P1, P2, 220, DAV, 0.4); beam([-2950, 4600, z], [-2950, 4150, sd * 900], 22, FRAME, 0); }
              const RB = [[3820, 200, 700], [4000, 360, 1000], [4120, 420, 1100]], NB = 10, bx = -2950;
              const R = RB.map(([y, rx, rz]) => Array.from({ length: NB }, (_, k) => { const a = k / NB * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [bx + c * rx, y, Math.sign(s) * Math.abs(s) ** 0.8 * rz]; }));
              const Q = []; for (let i = 0; i < R.length - 1; i++) { const ym = (RB[i][0] + RB[i + 1][0]) / 2; for (let k = 0; k < NB; k++) Q.push({ v: [R[i][k], R[i][(k + 1) % NB], R[i + 1][(k + 1) % NB], R[i + 1][k]], col: BOATW, from: [bx, ym, 0] }); }
              const c0 = [bx, 3770, 0], c1 = [bx, 4100, 0]; for (let k = 0; k < NB; k++) { Q.push({ v: [c0, R[0][(k + 1) % NB], R[0][k], c0], col: BOATW, from: [bx, 4500, 0] }); Q.push({ v: [c1, R[2][k], R[2][(k + 1) % NB], c1], col: 0x0a54, from: [bx, 3000, 0] }); }
              smooth(pt, polys, Q);
              return [[-4400, 2900, -1300, -1800, 4720, 1300]];
            }),
          ];
        })(),
      ];
    })(),
    // ---- the farm: a terraced hill's farmstead, made as Citadel's own houses are: walls of the island's cobbles and bricks
    // laid tile by tile (each wall a grid, every cell wearing the page's piece, so the stones keep their size), roofs of its
    // brown boards running down the slope, stone trims, its arched door and windows; smooth domes for the hay. Doors face +z.
    ...(() => {
      const STRAW = o.straw ?? 0x0c62, BAMBOO = o.bamboo ?? 0x1070, WATER = o.glassBoat ?? 0x0aa6, CREAMW = 0x0c23, POT = o.pot ?? ramp(150, 80, 50);
      // pieces of the object page, [u, v, w, h] (half a texel in from each edge)
      const COBBLE = [0.5, 0.5, 31, 31], BRICK = [64.5, 224.5, 31, 31], TRIM = [128.5, 96.5, 31, 31], BAND = [128.5, 128.5, 31, 31], SLATE = [0.5, 64.5, 31, 31];
      const STRAWT = [32.5, 0.5, 15, 31], STRIPES = [32.5, 96.5, 15, 31], BOARDS = [88.5, 0.5, 39, 63], ARCHDOOR = [208, 25, 47.5, 102], ARCHWIN = [198.5, 129, 57, 66], FLOWERS = [160.5, 160.5, 31, 31], LEAVES = [160.5, 128.5, 31, 31];
      // textured helpers on shared points: a grid's cells share their corners, each cell wears the whole piece
      const TX = ({ pt, polys, faceOut, tex: mark }) => {
        const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        // a quad seen from the front: p00 bottom left, p10 bottom right, p11 top right, p01 top left; nx × ny cells; v runs up
        // (p00 → p01). from: a point inside, to turn it outward. keyed: the page's black is see-through (type 14)
        const tquad = (p00, p10, p11, p01, nx, ny, t, col, from = null, keyed = false) => {
          mark();
          let n = cross(sub(p10, p00), sub(p01, p00));
          if (from && dot(n, sub(lerp(lerp(p00, p10, 0.5), lerp(p01, p11, 0.5), 0.5), from)) < 0) { [p00, p10, p11, p01] = [p10, p00, p01, p11]; n = n.map(v => -v); }
          const id = [];
          for (let j = 0; j <= ny; j++) { id.push([]); for (let i = 0; i <= nx; i++) id[j].push(pt(lerp(lerp(p00, p10, i / nx), lerp(p01, p11, i / nx), j / ny), n)); }
          const [tu, tv, tw, th] = t, U = (x, y) => [Math.round(x * 256), Math.round(y * 256)], a0 = U(tu, tv + th), a1 = U(tu + tw, tv + th), a2 = U(tu + tw, tv), a3 = U(tu, tv), ty = keyed ? 14 : 10;
          for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
            const a = id[j][i], b = id[j][i + 1], c = id[j + 1][i + 1], d = id[j + 1][i];
            if (c !== b) polys.push({ type: ty, words: Uint16Array.from([a, b, c, 0, col, 0, ...a0, ...a1, ...a2]), blk: 2 });
            polys.push({ type: ty, words: Uint16Array.from([a, c, d, 0, col, 0, ...a0, ...a2, ...a3]), blk: 2 });
          }
        };
        // an upright box's sides (f +z, b -z, r +x, l -x, t top), laid in cells of about `cell`
        const tbox = (x0, x1, y0, y1, z0, z1, t, cell, col, sides = 'fblr') => {
          const N = l => Math.max(1, Math.round(l / cell)), W = x1 - x0, D = z1 - z0, H = y1 - y0;
          if (sides.includes('f')) tquad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], N(W), N(H), t, col);
          if (sides.includes('b')) tquad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], N(W), N(H), t, col);
          if (sides.includes('r')) tquad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], N(D), N(H), t, col);
          if (sides.includes('l')) tquad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], N(D), N(H), t, col);
          if (sides.includes('t')) tquad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], N(W), N(D), t, col);
        };
        // a square beam from a to b wearing the boards along its length (the grain), its far end capped
        const tbeam = (a, b, w, t, col, step = 1e9, capCol = col, capA = false) => {
          const d = sub(b, a), l = Math.hypot(...d), tt = d.map(v => v / l), up = Math.abs(tt[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
          let u = cross(tt, up); const ul = Math.hypot(...u); u = u.map(v => v / ul); const v = cross(tt, u);
          const c = (p, su, sv) => p.map((q, i) => q + (u[i] * su + v[i] * sv) * w / 2), sq = [[1, 1], [1, -1], [-1, -1], [-1, 1]], mid = lerp(a, b, 0.5), ny = Math.max(1, Math.round(l / step));
          for (let k = 0; k < 4; k++) { const [s1, t1] = sq[k], [s2, t2] = sq[(k + 1) % 4]; tquad(c(a, s1, t1), c(a, s2, t2), c(b, s2, t2), c(b, s1, t1), 1, ny, t, col, mid); }
          if (capCol !== null) faceOut(sq.map(([s1, t1]) => c(b, s1, t1)), mid, capCol); if (capA) faceOut(sq.map(([s1, t1]) => c(a, s1, t1)), mid, capCol);
        };
        // a ring of n textured sides round the y axis (a well's curb): rings [[y, r], …]
        const tring = (cx, cz, y0, y1, r, n, t, col, ny = 1) => {
          const at = (y, k) => { const a = k / n * Math.PI * 2; return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]; };
          for (let k = 0; k < n; k++) tquad(at(y0, k), at(y0, k + 1), at(y1, k + 1), at(y1, k), 1, ny, t, col, [cx, (y0 + y1) / 2, cz]);
        };
        // a hipped roof of boards: eaves (x0..x1, z0..z1) at y, the ridge along x at y + rise; corners lifted a touch;
        // a dark fascia under the eaves and a ridge beam on top
        const hip = (box, x0, x1, z0, z1, y, rise, t, col, edgeCol, lift = 120, cellX = 650, cellY = 600) => {
          const mz = (z0 + z1) / 2, half = (z1 - z0) / 2, rx0 = Math.min(-60, x0 + half), rx1 = Math.max(60, x1 - half), top = y + rise, c = [(x0 + x1) / 2, y - 300, mz];
          const E = (x, z) => [x, y + lift, z], R0 = [(x0 + x1) / 2 + rx0, top, mz], R1 = [(x0 + x1) / 2 + rx1, top, mz], N = l => Math.max(1, Math.round(l / cellX)), sl = Math.hypot(half, rise), ny = Math.max(1, Math.round(sl / cellY));
          tquad(E(x0, z1), E(x1, z1), R1, R0, N(x1 - x0), ny, t, col, c); tquad(E(x1, z0), E(x0, z0), R0, R1, N(x1 - x0), ny, t, col, c);   // the long slopes
          tquad(E(x1, z1), E(x1, z0), R1, R1, N(z1 - z0), ny, t, col, c); tquad(E(x0, z0), E(x0, z1), R0, R0, N(z1 - z0), ny, t, col, c);   // the hips
          const F = (p, q) => faceOut([[p[0], p[1] - 110, p[2]], [q[0], q[1] - 110, q[2]], q, p], c, edgeCol);   // the fascia
          F(E(x0, z1), E(x1, z1)); F(E(x1, z1), E(x1, z0)); F(E(x1, z0), E(x0, z0)); F(E(x0, z0), E(x0, z1));
          box((R0[0] + R1[0]) / 2, top + 30, mz, R1[0] - R0[0] + 120, 80, 120, edgeCol, 0, 0, 0, ['top', 'front', 'back', 'left', 'right']);   // the ridge
        };
        // a smooth dome wearing a piece of the page: points shared round each ring with normals out from the axis (the
        // dinofly's shading, as sprism), every cell the whole piece; ends drawn in to a point at y top / y bottom (or open)
        const tdome = (cx, cz, rings, n, t, col, turn = 0, top = null, bot = null) => {
          mark();
          const ring = ([y, r], i) => { const p = rings[Math.max(0, i - 1)], q = rings[Math.min(rings.length - 1, i + 1)], ny = -(q[1] - p[1]) / ((q[0] - p[0]) || 1);
            return Array.from({ length: n }, (_, k) => { const a = turn + k / n * Math.PI * 2; return pt([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r], [Math.cos(a), ny, Math.sin(a)]); }); };
          const ids = rings.map(ring), [tu, tv, tw, th] = t, U = (x, y) => [Math.round(x * 256), Math.round(y * 256)], a0 = U(tu, tv + th), a1 = U(tu + tw, tv + th), a2 = U(tu + tw, tv), a3 = U(tu, tv), am = U(tu + tw / 2, tv), bm = U(tu + tw / 2, tv + th);
          const tri = (i, j, k, u1, u2, u3) => polys.push({ type: 10, words: Uint16Array.from([i, j, k, 0, col, 0, ...u1, ...u2, ...u3]), blk: 2 });
          for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) { const k1 = (k + 1) % n, a = ids[i][k1], b = ids[i][k], c = ids[i + 1][k], d = ids[i + 1][k1]; tri(a, b, c, a0, a1, a2); tri(a, c, d, a0, a2, a3); }
          if (top !== null) { const ap = pt([cx, top, cz], [0, 1, 0]), L = ids[ids.length - 1]; for (let k = 0; k < n; k++) tri(L[(k + 1) % n], L[k], ap, a0, a1, am); }
          if (bot !== null) { const ap = pt([cx, bot, cz], [0, -1, 0]), F = ids[0]; for (let k = 0; k < n; k++) tri(F[k], F[(k + 1) % n], ap, a3, a2, bm); }
        };
        return { tquad, tbox, tbeam, tring, hip, tdome };
      };
      return [
        // the farmhouse: a stone plinth, cobble walls under a band of rough stone, the island's arched door and arched
        // windows, flower boxes, a brick chimney, a hipped roof of brown boards
        build('Farmhouse', false, h => {
          const { box, faceOut } = h, { tquad, tbox, hip } = TX(h);
          tbox(-1800, 1800, 0, 320, -1350, 1350, BAND, 600, STONE); box(0, 320, 0, 3600, 2, 2700, IRON, 0, 0, 0, ['top']);   // the plinth of rough stone
          tbox(-1600, 1600, 320, 2260, -1150, 1150, COBBLE, 480, STONE);   // the walls
          tquad([-420, 300, 1158], [420, 300, 1158], [420, 2000, 1158], [-420, 2000, 1158], 1, 1, ARCHDOOR, WOOD);   // the door
          box(0, 340, 1350, 1000, 80, 400, STONE, 0, 0, 2, ['top', 'front', 'left', 'right']);   // its step
          for (const x of [-1100, 1100]) {
            tquad([x - 330, 1000, 1158], [x + 330, 1000, 1158], [x + 330, 1780, 1158], [x - 330, 1780, 1158], 1, 1, ARCHWIN, WOOD);   // arched windows
            box(x, 930, 1250, 720, 160, 200, WOOD, 0, 0, 2, ['top', 'front', 'left', 'right'], PLANKS);   // a flower box under each
            tquad([x - 360, 1000, 1352], [x + 360, 1000, 1352], [x + 360, 1260, 1352], [x - 360, 1260, 1352], 2, 1, FLOWERS, WOOD, null, true);
          }
          for (const sd of [-1, 1]) tquad([sd * 1608, 1000, sd * 330], [sd * 1608, 1000, -sd * 330], [sd * 1608, 1780, -sd * 330], [sd * 1608, 1780, sd * 330], 1, 1, ARCHWIN, WOOD);   // and one at each end
          tbox(700, 1150, 2900, 3900, -650, -200, BRICK, 450, STONE); box(925, 3940, -425, 560, 80, 560, STONE, 0, 0, 2, ['top', 'front', 'back', 'left', 'right']);   // the chimney
          hip(box, -2000, 2000, -1550, 1550, 2260, 1150, BOARDS, WOOD, DARK, 120, 270, 1e9);   // (narrow boards, each one long piece down the slope)
          return [[-1800, 0, -1350, 1800, 2200, 1550]];
        }),
        // a granary on stilts, out of the damp: a box of boards on four posts, a slate roof, a ladder to its door
        build('Granary', false, h => {
          const { box, beam, faceOut } = h, { tbox, tbeam, hip } = TX(h);
          for (const x of [-700, 700]) for (const z of [-600, 600]) tbeam([x, 0, z], [x, 900, z], 140, BOARDS, WOOD);
          box(0, 940, 0, 1700, 80, 1500, WOOD, 0, 0, 3, ['top', 'front', 'back', 'left', 'right', 'bottom'], PLANKS);   // its floor
          tbox(-750, 750, 980, 2180, -650, 650, BOARDS, 520, WOOD);
          box(0, 1500, 658, 500, 900, 8, DARK, 0, 0, 0, ['front']);
          for (const x of [-750, 750]) for (const z of [-650, 650]) box(x, 1580, z, 110, 1200, 110, DARK, 0, 0, 2, ['front', 'back', 'left', 'right']);   // corner posts
          hip(box, -1000, 1000, -900, 900, 2180, 1000, SLATE, IRON, DARK, 80, 520, 480);
          beam([-150, 0, 1250], [-150, 980, 700], 60, WOOD, 0); beam([150, 0, 1250], [150, 980, 700], 60, WOOD, 0);   // the ladder's rails
          for (let i = 1; i <= 4; i++) { const t = i / 5; box(0, 980 * t, 1250 - 550 * t, 300, 40, 60, WOOD, 0, 0, 0, ['top', 'front']); }   // its rungs
          return [[-850, 0, -750, 850, 2200, 1300]];
        }),
        // a pen for animals: posts and two rails of the island's boards round a yard, its gate open on the front
        build('Animal pen', false, h => {
          const { tbeam } = TX(h), W = 4000, D = 3000, hw = W / 2, hd = D / 2;
          const post = (x, z) => { const j = jit(15); tbeam([x, 0, z], [x + j, 1050, z], 130, BOARDS, WOOD, 1e9, DARK); };
          for (let x = -hw; x <= hw + 1; x += 1000) { post(x, -hd); if (Math.abs(x) > 400) post(x, hd); }
          for (let z = -hd + 1000; z < hd; z += 1000) { post(-hw, z); post(hw, z); }
          post(-450, hd); post(450, hd);   // the gate's posts
          const rail = (a, b) => tbeam(a, b, 70, BOARDS, WOOD, 1e9, null);   // (their ends run into the posts)
          for (const y of [450, 850]) {
            rail([-hw, y + jit(15), -hd - 70], [hw, y + jit(15), -hd - 70]);
            for (const sd of [-1, 1]) rail([sd * (hw + 70), y + jit(15), -hd], [sd * (hw + 70), y + jit(15), hd]);
            for (const sd of [-1, 1]) rail([sd * hw, y + jit(15), hd + 70], [sd * 450, y + jit(15), hd + 70]);
          }
          for (const y of [550, 950]) rail([-450, y, hd + 70], [-1050, y, hd + 640]);   // the gate, swung open
          return [[-hw - 60, 0, -hd - 60, hw + 60, 1000, -hd + 60], [-hw - 60, 0, hd - 60, -450, 1000, hd + 60], [450, 0, hd - 60, hw + 60, 1000, hd + 60], [-hw - 60, 0, -hd, -hw + 60, 1000, hd], [hw - 60, 0, -hd, hw + 60, 1000, hd]];
        }),
        // a stretch of fence to build more pens with: three posts, two rails
        build('Fence', false, h => {
          const { tbeam } = TX(h);
          for (const x of [-1000, 0, 1000]) tbeam([x + jit(20), 0, 0], [x + jit(20), 1050, 0], 130, BOARDS, WOOD, 1e9, DARK);
          for (const y of [450, 850]) tbeam([-1060, y + jit(20), 70], [1060, y + jit(20), 70], 70, BOARDS, WOOD, 1e9, DARK, true);
          return [[-1060, 0, -60, 1060, 1000, 110]];
        }),
        // a haystack: a smooth dome wearing the page's straw (its bands round the stack), a pole out of its top
        build('Haystack', false, h => {
          const { tdome, tbeam } = TX(h);
          tdome(0, 0, [[0, 820], [450, 860], [900, 760], [1300, 520], [1600, 220]], 10, STRAWT, STRAW, 0.2, 1720);
          tbeam([0, 1500, 0], [30, 2300, 20], 60, BOARDS, WOOD, 1e9, DARK);
          return [[-860, 0, -860, 860, 1700, 860]];
        }),
        // a water trough: a long box of the island's boards on stone feet, water in it
        build('Water trough', false, h => {
          const { box } = h, { tbox } = TX(h);
          tbox(-800, 800, 240, 600, -300, 300, BOARDS, 500, WOOD);
          box(0, 560, 0, 1520, 20, 520, WATER, 0, 0, 0, ['top']);
          for (const x of [-600, 600]) tbox(x - 150, x + 150, 0, 240, -250, 250, TRIM, 400, STONE);
          return [[-800, 0, -300, 800, 600, 300]];
        }),
        // a well: a round curb of the island's cobbles, a stone rim, a little board roof on two posts, a rope and a bucket
        build('Well', false, h => {
          const { box, beam, sprism } = h, { tring, tbeam, hip } = TX(h);
          tring(0, 0, 0, 650, 620, 10, COBBLE, STONE);
          sprism(0, 0, [[650, 660], [720, 660]], 10, STONE, 0, false); sprism(0, 0, [[640, 470], [720, 470]], 10, DARK, 0, true, WATER);
          for (const x of [-560, 560]) tbeam([x, 650, 0], [x, 2000, 0], 120, BOARDS, WOOD, 1e9, DARK);
          beam([-620, 1700, 0], [620, 1700, 0], 90, WOOD, 0.4);   // the winch's beam
          hip(box, -760, 760, -520, 520, 2000, 520, BOARDS, WOOD, DARK, 60, 260, 1e9);
          beam([0, 1650, 0], [0, 1000, 0], 20, DARK, 0); box(0, 900, 0, 220, 220, 220, WOOD, 0.3, 0, 2, ['front', 'back', 'left', 'right', 'top'], PLANKS);
          return [[-680, 0, -680, 680, 1000, 680]];
        }),
        // a hay cart: a bed and sides of the island's boards on two spoked wheels, its shafts down to the ground, a load of
        // straw heaped on it
        build('Hay cart', false, h => {
          const { box, faceOut } = h, { tbox, tbeam, tdome } = TX(h);
          tbox(-1000, 1000, 760, 840, -600, 600, BOARDS, 500, WOOD, 'fblrt');   // the bed
          for (const sd of [-1, 1]) tbox(-1000, 1000, 840, 1160, sd * 600 - 25, sd * 600 + 25, BOARDS, 500, WOOD, sd > 0 ? 'ft' : 'bt');   // its sides
          tbox(975, 1025, 840, 1160, -575, 575, BOARDS, 500, WOOD, 'r');   // its tail board
          for (const sd of [-1, 1]) { const z = sd * 690, P = (t, zz) => [200 + Math.cos(t) * 520, 520 + Math.sin(t) * 520, zz];
            for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, b = (k + 1) / 8 * Math.PI * 2; faceOut([P(a, z - 50), P(b, z - 50), P(b, z + 50), P(a, z + 50)], [200, 520, z], DARK); }   // the rim
            for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI; tbeam([200 - Math.cos(a) * 480, 520 - Math.sin(a) * 480, z], [200 + Math.cos(a) * 480, 520 + Math.sin(a) * 480, z], 50, BOARDS, WOOD, 1e9, DARK, true); }   // spokes
            box(200, 520, z, 160, 160, 160, IRON, 0, 0, 2, ['front', 'back', 'left', 'right', 'top', 'bottom']); }   // the hub
          for (const sd of [-1, 1]) tbeam([-900, 820, sd * 450], [-2400, 120, sd * 380], 70, BOARDS, WOOD, 1e9, DARK);   // the shafts
          tdome(150, 0, [[1100, 640], [1450, 600], [1700, 360]], 8, STRAWT, STRAW, 0.3, 1830);   // its load
          return [[-1000, 0, -720, 1000, 1800, 720]];
        }),
        // a rack to dry the rice sheaves on: two crossed pairs of poles, a pole along them, sheaves of the page's straw
        // bound at the top and hung along it
        build('Drying rack', false, h => {
          const { tbeam, tdome } = TX(h);
          for (const x of [-1400, 1400]) { tbeam([x - 300, 0, 0], [x + 120, 1700, 0], 60, BOARDS, WOOD, 1e9, DARK); tbeam([x + 300, 0, 0], [x - 120, 1700, 0], 60, BOARDS, WOOD, 1e9, DARK); }
          tbeam([-1700, 1600, 0], [1700, 1600, 0], 60, BOARDS, WOOD, 1e9, DARK, true);
          for (let i = 0; i < 7; i++) { const x = -1050 + i * 350; tdome(x, 0, [[760, 120], [1050, 170], [1350, 120]], 6, STRAWT, STRAW, i * 0.4, 1580, 700); }
          return [[-1800, 0, -200, 1800, 1700, 200]];
        }),
        // a scarecrow in the paddies: a cross of poles, an old striped shirt, a round head and a wide conical straw hat
        build('Scarecrow', false, h => {
          const { sprism } = h, { tbeam, tbox, tdome } = TX(h);
          tbeam([0, 0, 0], [0, 1900, 0], 70, BOARDS, WOOD, 1e9, DARK); tbeam([-700, 1450, 0], [700, 1450, 0], 60, BOARDS, WOOD, 1e9, DARK, true);
          tbox(-300, 300, 880, 1520, -130, 130, STRIPES, 320, CLOTH, 'fblrt');   // its shirt
          for (const sd of [-1, 1]) tbox(sd > 0 ? 300 : -620, sd > 0 ? 620 : -300, 1360, 1540, -100, 100, STRIPES, 320, CLOTH, 'fblr');   // its sleeves, out along the arms
          sprism(0, 0, [[1700, 150], [1790, 230], [1900, 210], [1980, 120]], 8, CREAMW, 0, true, CREAMW);   // its head
          tdome(0, 0, [[1940, 580], [2020, 420]], 10, STRAWT, STRAW, 0, 2280, 1930);   // the hat
          return [[-150, 0, -150, 150, 1900, 150]];
        }),
        // a flower pot as Citadel's: a smooth eight-sided pot, a bush of the page's leaves and flowers in it (crossed, see-through)
        build('Flower pot', false, h => {
          const { sprism } = h, { tquad } = TX(h);
          sprism(0, 0, [[0, 260], [60, 300], [380, 360], [420, 330]], 8, POT, 0.2, true, DARK);
          for (const [a, t] of [[0, LEAVES], [Math.PI / 2, LEAVES], [Math.PI / 4, FLOWERS], [-Math.PI / 4, FLOWERS]]) {
            const c = Math.cos(a) * 380, s = Math.sin(a) * 380;
            tquad([-c, 300, -s], [c, 300, s], [c, 1000, s], [-c, 1000, -s], 1, 1, t, WOOD, null, true);
            tquad([c, 300, s], [-c, 300, -s], [-c, 1000, -s], [c, 1000, s], 1, 1, t, WOOD, null, true);   // its back, for the other side
          }
          return [[-360, 0, -360, 360, 420, 360]];
        }),
      ];
    })(),
    build('Oil drums', false, ({ sprism }) => {
      const DRUM = o.drum ?? 0x0aa3, RED = o.red ?? 0x0a43, prof = [[0, 236], [30, 248], [510, 248], [540, 236]];
      for (const [x, y, z, t] of [[0, 0, 0, 0.1], [30, 545, -20, 0.45]]) {
        sprism(x, z, prof.map(([h, r]) => [y + h, r]), 10, DRUM, t, true, DRUM);
        for (const h of [180, 360]) sprism(x, z, [[y + h - 22, 247], [y + h, 262], [y + h + 22, 247]], 10, DRUM, t, false);   // the ribs, standing proud (their own points: a crisp edge)
        sprism(x + 80, z - 60, [[y + 538, 66], [y + 560, 60]], 6, RED, t, true, RED);   // the bung
      }
      return [[-260, 0, -260, 290, 1110, 260]];
    }),
    // a broom to lean on a wall: a straight handle, a stiff head of bristles bound at the top
    build('Broom', true, ({ box, beam }) => {
      const foot = 330, H = 1450;
      beam([0, 180, foot], [0, H, 40], 32, WOOD, 0.3);   // the handle, leaning back to the wall
      box(0, 95, foot + 25, 300, 190, 80, CLOTH, 0, -0.12, 10); box(0, 205, foot + 5, 180, 40, 70, DARK, 0, 0, 4);   // the bristles, the binding
      return [[-160, 0, 0, 160, 300, foot + 80]];
    }),
  ];
};
'ok';
