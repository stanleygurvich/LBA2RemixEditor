// Light fixtures for inside a lamp's glass globe (made for model 26 of the Citadel, the street lamp with the globe held by
// four claws), built as the game's own objects are: faces in colour ramps shaded by their normals, the glowing parts in one
// flat colour (not shaded, so they read as lit). addFixture(L, bytes, pal, kind) gives the model's bytes with the fixture
// added; kinds: 'bulb', 'candle', 'crystal', 'mantle'. base: the height the globe's collar ends at (model units, y up).
window.FIXTURES = { bulb: 'Bulb', candle: 'Candle', crystal: 'Crystal', mantle: 'Gas mantle', lavagem: 'Lava gem', shard: 'Crystal shard', cluster: 'Crystal cluster', held: 'Gem in claws',
  'sis-heart': 'Shard with a glowing heart', 'sis-layered': 'Glass in glass', 'sis-slim': 'Slim shard, three claws', 'sis-cage': 'Caged shard' };
window.addFixture = (L, bytes, pal, kind, o = {}) => {
  const base = o.base ?? 2313, B = L.bodyParts(bytes);
  const P = Array.from(B.points), N = Array.from(B.normals), polys = B.polys.slice();
  let nl = 0, nc = 0; for (let i = 0; i < N.length; i += 4) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]); if (l > 0) { nl += l; nc++; } }
  const NL = nc ? nl / nc : 16384;   // the model's own normal length, so the game shades the new faces as it shades the rest
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const ramp = (r, g, b, len) => ((len & 255) << 8) | (near(r, g, b) & 0xf0);   // a shaded ramp: its dark end, how many steps
  const BRASS = ramp(196, 150, 74, 12), IRON = ramp(70, 66, 74, 8), WAX = ramp(236, 226, 200, 10);
  const WARM = near(255, 226, 150), WHITE = near(255, 250, 232), CYAN = near(130, 232, 255), CYAN2 = near(80, 190, 230), FLAME = near(255, 150, 50), FLAMEY = near(255, 230, 130);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  // a point, shared by the faces that meet there (the game holds 550 points per model): a flat-coloured face's corners by
  // where they are, a shaded face's by where and which way they face
  const seen = new Map();
  const pt = (p, n, solid) => {
    const q = p.map(Math.round), l = Math.hypot(n[0], n[1], n[2]) || 1, m = n.map(v => Math.round(v / l * NL)), key = solid ? 's' + q : 'g' + q + '|' + m;
    if (seen.has(key)) return seen.get(key);
    P.push(q[0], q[1], q[2], 0); N.push(m[0], m[1], m[2], 0); const i = P.length / 4 - 1; seen.set(key, i); return i;
  };
  // a face turned toward `out` (island objects are drawn one-sided); each corner [x, y, z] or [x, y, z, nx, ny, nz].
  // kind: true one flat colour (type 0), false shaded in its ramp (4), 'trans' the game's see-through colour (2: glass)
  const face = (vs, out, col, kind) => {
    if (dot(cross(sub(vs[1], vs[0]), sub(vs[2], vs[0])), out) < 0) vs = vs.slice().reverse();
    const ty = kind === 'trans' ? 2 : kind ? 0 : 4, id = vs.map(q => pt(q, q.length > 3 ? q.slice(3) : out, ty !== 4)), quad = id.length === 4;
    polys.push({ type: (quad ? 0x8000 : 0) | ty, words: Uint16Array.from([id[0], id[1], id[2], quad ? id[3] : 0, col, id[0]]), blk: 'fx' + (quad ? 'q' : 't') + ty });
  };
  // a part's point turned about x (tx) then z (tz), then moved to `at`
  const place = (p, at, tx = 0, tz = 0) => {
    let [x, y, z] = p; const cx = Math.cos(tx), sx = Math.sin(tx), cz = Math.cos(tz), sz = Math.sin(tz);
    [y, z] = [y * cx - z * sx, y * sx + z * cx]; [x, y] = [x * cz - y * sz, x * sz + y * cz]; return [x + at[0], y + at[1], z + at[2]];
  };
  // a gem turned on a lathe: rings at heights (fractions of H) of radii (fractions of R), `sides` round; colour col(band, side)
  // and kind kd(band) ('trans' unless said); it stands on its lowest point at `at`, leaning by tx / tz
  const lathe = (prof, sides, H, R, at, o) => {
    const tx = o.tx || 0, tz = o.tz || 0, rot = o.rot || 0, ring = (j, i) => { const a = 2 * Math.PI * i / sides + rot, r = R * prof[j][1]; return [r * Math.cos(a), H * prof[j][0], r * Math.sin(a)]; };
    for (let j = 0; j + 1 < prof.length; j++) for (let i = 0; i < sides; i++) {
      let vs = [ring(j, i), ring(j, i + 1), ring(j + 1, i + 1), ring(j + 1, i)];
      if (prof[j][1] === 0) vs = [vs[0], vs[2], vs[3]]; else if (prof[j + 1][1] === 0) vs = [vs[0], vs[1], vs[2]];
      const m = vs.reduce((s, q) => [s[0] + q[0] / vs.length, s[1] + q[1] / vs.length, s[2] + q[2] / vs.length], [0, 0, 0]);
      face(vs.map(q => place(q, at, tx, tz)), place(sub(m, [0, H / 2, 0]), [0, 0, 0], tx, tz), o.col(j, i), o.kd ? o.kd(j) : 'trans');
    }
  };
  // a thin square rod from p0 to p1 (a claw, a prong), shaded round (each corner's normal points out of the corner, so
  // the four sides share their corners: 8 points a rod)
  const rod = (p0, p1, r, col) => {
    const d = sub(p1, p0), l = Math.hypot(...d), k = d.map(v => v / l), up = Math.abs(k[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u = cross(k, up); const ul = Math.hypot(...u); u = u.map(v => v / ul); const v = cross(k, u);
    const dir = (a, b) => [u[0] * a + v[0] * b, u[1] * a + v[1] * b, u[2] * a + v[2] * b];
    const c = (p, a, b) => { const n = dir(a, b); return [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, ...n]; };
    for (const [a0, b0, a1, b1] of [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]])
      face([c(p0, a0, b0), c(p0, a1, b1), c(p1, a1, b1), c(p1, a0, b0)], dir(a0 + a1, b0 + b1), col, false);
  };
  // a claw: rods through the points in turn, thinning toward its tip
  const claw = (pts, r, col) => { for (let i = 0; i + 1 < pts.length; i++) rod(pts[i], pts[i + 1], r * (1 - 0.18 * i), col); };
  // a round post (r0 at the bottom, r1 at the top), smooth sides, a top and a bottom
  const cyl = (r0, r1, y0, y1, seg, col, solid, caps = 'both') => {
    const ny = (r0 - r1) / Math.max(1, y1 - y0), at = (i, r, y) => { const a = 2 * Math.PI * i / seg, c = Math.cos(a), s = Math.sin(a); return [r * c, y, r * s, c, ny, s]; };
    for (let i = 0; i < seg; i++) { const a = at(i, r0, y0), b = at(i + 1, r0, y0), c = at(i + 1, r1, y1), d = at(i, r1, y1), m = 2 * Math.PI * (i + 0.5) / seg; face([a, b, c, d], [Math.cos(m), ny, Math.sin(m)], col, solid); }
    for (const [y, r, up] of [[y1, r1, 1], [y0, r0, -1]]) {
      if (caps !== 'both' && caps !== (up > 0 ? 'top' : 'bottom')) continue;
      for (let i = 0; i < seg; i++) face([[0, y, 0], at(i, r, y).slice(0, 3), at(i + 1, r, y).slice(0, 3)], [0, up, 0], col, solid);
    }
  };
  // a low sphere of flat-coloured faces (a bulb, a flame, a mantle); sy stretches it up
  const gem = (cy, r, colour, seg = 8, rings = 4, sy = 1) => {
    const at = (j, i) => { const ph = Math.PI * j / rings, th = 2 * Math.PI * i / seg; return [r * Math.sin(ph) * Math.cos(th), cy + r * sy * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)]; };
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const a = at(j, i), b = at(j, i + 1), c = at(j + 1, i + 1), d = at(j + 1, i), m = at(j + 0.5, i + 0.5), out = [m[0], m[1] - cy, m[2]];
      if (j === 0) face([a, c, d], out, colour, true); else if (j === rings - 1) face([a, b, c], out, colour, true); else face([a, b, c, d], out, colour, true);
    }
  };
  // a long crystal: six sides meeting in a point above and below, its facets in two tones
  const crystal = (cy, r, h) => {
    const ring = i => { const a = 2 * Math.PI * i / 6 + Math.PI / 6; return [r * Math.cos(a), cy, r * Math.sin(a)]; }, top = [0, cy + h, 0], bot = [0, cy - h * 0.7, 0];
    for (let i = 0; i < 6; i++) { const a = ring(i), b = ring(i + 1), m = 2 * Math.PI * (i + 0.5) / 6 + Math.PI / 6, side = [Math.cos(m), 0, Math.sin(m)];
      face([a, b, top], [side[0], 0.45, side[2]], i % 2 ? CYAN : CYAN2, true); face([a, b, bot], [side[0], -0.6, side[2]], i % 2 ? CYAN2 : CYAN, true); }
  };
  const y = base;
  // a plate over the hole at the bottom of the globe (model 26's globe is open below, where it meets the collar, so from
  // above you see the ground through it): n sides on the globe's own ring, shaded as a face looking up, in colour col
  if (o.cap) {
    const { r = 195, n = 16, col } = o.cap, at = i => { const a = 2 * Math.PI * i / n; return [r * Math.cos(a), y, r * Math.sin(a), 0, 1, 0]; }, c = [0, y, 0, 0, 1, 0];
    for (let i = 0; i < n; i += 2) face(i + 2 <= n ? [c, at(i), at(i + 1), at(i + 2)] : [c, at(i), at(i + 1)], [0, 1, 0], col, false);
  }
  if (!kind) { /* only the plate */ }
  else if (kind === 'bulb') {   // a brass screw socket and a warm pear-shaped bulb
    cyl(52, 48, y, y + 60, 8, BRASS, false); cyl(40, 40, y + 60, y + 95, 8, BRASS, false, 'top');
    cyl(34, 44, y + 95, y + 125, 8, WARM, true, 'none'); gem(y + 200, 86, WARM, 10, 5, 1.1);
  } else if (kind === 'candle') {   // a brass dish, a wax candle, a small flame
    cyl(100, 108, y, y + 16, 10, BRASS, false); cyl(30, 30, y + 16, y + 40, 8, BRASS, false, 'none');
    cyl(42, 40, y + 40, y + 220, 8, WAX, false, 'top'); cyl(5, 5, y + 220, y + 238, 4, IRON, false, 'none');
    gem(y + 268, 26, FLAMEY, 7, 4, 1.65); gem(y + 318, 11, FLAME, 6, 3, 1.5);
  } else if (kind === 'crystal') {   // a brass cup holding a glowing crystal
    cyl(26, 70, y, y + 55, 8, BRASS, false); crystal(y + 175, 60, 150);
  } else if (kind.startsWith('sis-')) {
    // a shard inside a shard, floating in the middle of the globe, held by brass claws: the outer one the game's
    // see-through faces in ambers, the inner one turned a twelfth of a turn against it
    const SHARD = [[0, 0], [0.16, 1], [0.84, 1], [1, 0]];
    const OR = near(160, 104, 12), AMB = near(172, 132, 24), RUST = near(128, 64, 40), CORE = near(236, 204, 128), GOLD = near(200, 172, 108);
    const outerCol = (j, i) => j === 1 ? (i % 2 ? OR : AMB) : RUST, solid = () => true;
    const v = kind.slice(4), slim = v === 'slim', H = slim ? 380 : v === 'cage' ? 300 : 330, R = slim ? 62 : 78, y0 = y + (slim ? 50 : 70);
    const claws = o.claws !== false;   // o.claws false: the shards alone, floating in the globe
    if (claws) cyl(34, 44, y, y + 26, 8, BRASS, false);   // the claws' foot on the collar
    lathe(SHARD, 6, H, R, [0, y0, 0], { col: outerCol });
    if (v === 'heart') lathe(SHARD, 6, H * 0.62, R * 0.4, [0, y0 + H * 0.19, 0], { col: (j, i) => j === 1 ? (i % 2 ? CORE : GOLD) : CORE, kd: solid, rot: Math.PI / 6 });
    else if (v === 'layered') {   // a second glass shard inside, darker, and a bright spark in its heart
      lathe(SHARD, 6, H * 0.72, R * 0.58, [0, y0 + H * 0.14, 0], { col: (j, i) => j === 1 ? (i % 2 ? RUST : OR) : AMB, rot: Math.PI / 6 });
      lathe(SHARD, 6, H * 0.3, R * 0.2, [0, y0 + H * 0.35, 0], { col: () => CORE, kd: solid });
    } else lathe(SHARD, 6, H * 0.66, R * 0.36, [0, y0 + H * 0.17, 0], { col: (j, i) => j === 1 ? (i % 2 ? CORE : GOLD) : CORE, kd: solid, rot: Math.PI / 6 });
    const n = slim ? 3 : 4, lo = y0 + H * 0.16, hi = y0 + H * 0.84, r = R * 1.06;
    for (let k = 0; k < (claws ? n : 0); k++) {
      const a = (k + 0.5) * 2 * Math.PI / n + Math.PI / 6, c = Math.cos(a), s = Math.sin(a), at = (rr, yy) => [rr * c, yy, rr * s];
      if (v === 'cage')   // long claws up the shard, meeting above its point in a little brass finial
        claw([at(30, y + 22), at(r + 30, lo - 30), at(r + 6, lo + 40), at(r + 4, hi - 10), at(r * 0.55, y0 + H * 0.97), at(14, y0 + H + 34)], 9, BRASS);
      else claw([at(30, y + 22), at(r + 34, lo - 20), at(r + 10, lo + 50), at(r - 2, lo + 120)], 10, BRASS);
    }
    if (v === 'cage' && claws) { cyl(18, 6, y0 + H + 24, y0 + H + 52, 6, BRASS, false); gem(y0 + H + 60, 11, GOLD, 6, 3, 1); }
  } else if (kind === 'lavagem' || kind === 'shard' || kind === 'cluster' || kind === 'held') {
    // orange glass crystals after the lava world's gem (ASCENCE.OBL 2 and 3: eight sides, a short point below, a girdle,
    // a crown and a point above), the game's see-through faces in oranges, a glowing core inside
    const GEM = [[0, 0], [0.1, 0.72], [0.5, 1], [0.8, 0.72], [1, 0]], SHARD = [[0, 0], [0.16, 1], [0.84, 1], [1, 0]];
    // the Citadel's palette has no bright orange: its two amber slots (243, 244) and the rust of the 80s ramp are the nearest
    const OR = near(160, 104, 12), AMB = near(172, 132, 24), RUST = near(128, 64, 40), CORE = near(236, 204, 128), STONE = ramp(120, 96, 80, 10);
    const gemCol = (j, i) => j <= 1 ? (i % 2 ? OR : AMB) : (i % 2 ? RUST : OR), shardCol = (j, i) => j === 1 ? (i % 2 ? OR : AMB) : RUST;
    if (kind === 'lavagem') {   // the lava gem itself, resting in a brass cup
      cyl(30, 76, y, y + 50, 8, BRASS, false); lathe(GEM, 8, 300, 150, [0, y + 30, 0], { col: gemCol, rot: Math.PI / 8 }); gem(y + 180, 52, CORE, 6, 3, 1.1);
    } else if (kind === 'shard') {   // one tall crystal, six sided, standing in the cup
      cyl(30, 70, y, y + 46, 8, BRASS, false); lathe(SHARD, 6, 360, 72, [0, y + 26, 0], { col: shardCol }); gem(y + 206, 30, CORE, 6, 3, 3.1);
    } else if (kind === 'cluster') {   // a tall crystal and three smaller ones leaning out of a dark stone
      cyl(96, 80, y, y + 40, 8, STONE, false);
      lathe(SHARD, 6, 330, 62, [0, y + 20, 0], { col: shardCol }); gem(y + 185, 26, CORE, 6, 3, 3.2);
      lathe(SHARD, 6, 210, 42, [62, y + 26, 22], { col: shardCol, tz: -0.45, rot: 0.3 });
      lathe(SHARD, 6, 180, 38, [-58, y + 26, -30], { col: shardCol, tz: 0.42, tx: 0.2, rot: 0.8 });
      lathe(SHARD, 6, 150, 34, [8, y + 26, -66], { col: shardCol, tx: -0.5, rot: 0.1 });
    } else {   // the lava gem held up in the middle of the globe by four brass claws
      cyl(34, 44, y, y + 30, 8, BRASS, false);
      lathe(GEM, 8, 250, 132, [0, y + 110, 0], { col: gemCol, rot: Math.PI / 8 }); gem(y + 235, 48, CORE, 6, 3, 1.1);
      for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
        rod([30 * c, y + 26, 30 * s], [120 * c, y + 200, 120 * s], 9, BRASS); rod([120 * c, y + 200, 120 * s], [128 * c, y + 262, 128 * s], 8, BRASS); rod([128 * c, y + 262, 128 * s], [106 * c, y + 298, 106 * s], 7, BRASS); }
    }
  } else if (kind === 'mantle') {   // a gas pipe, a burner, a glowing mantle, a little cap above it
    cyl(16, 16, y, y + 120, 6, BRASS, false, 'none'); cyl(40, 36, y + 120, y + 150, 8, BRASS, false);
    gem(y + 218, 58, WHITE, 8, 4, 1.22); cyl(10, 10, y + 285, y + 300, 4, IRON, false, 'none'); cyl(30, 26, y + 300, y + 314, 6, IRON, false);
  } else throw new Error('no fixture called ' + kind);
  const n0 = B.points.length / 4, f0 = B.polys.length, n = P.length / 4;
  B.points = Int16Array.from(P); B.normals = Int16Array.from(N); B.polys = polys;
  B.groups = Uint16Array.from(B.groups); B.groups[B.groups.length - 2] += n - n0;   // the new points belong to the last bone (an island object has one)
  const bb = B.bbox.slice(); for (let i = n0; i < n; i++) { const xx = P[i * 4], yy = P[i * 4 + 1], zz = P[i * 4 + 2]; bb[0] = Math.min(bb[0], xx); bb[1] = Math.max(bb[1], xx); bb[2] = Math.min(bb[2], yy); bb[3] = Math.max(bb[3], yy); bb[4] = Math.min(bb[4], zz); bb[5] = Math.max(bb[5], zz); }
  B.bbox = bb;
  return { bytes: L.encodeBody(B), points: n - n0, faces: polys.length - f0 };
};
'ok';
