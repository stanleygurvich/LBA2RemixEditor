// More lanterns for the builder's tray, made as the game's island objects are (one rigid bone, faces in colour ramps shaded
// by their normals, glowing glass in one flat colour). Side lanterns hang off a wall at z = 0 and reach out along +z.
// Each comes with its glass already glowing (emits: its faces, a point in front of them, a direction), so placed in a
// kitbash it lights the place at once. Units: a storey is about 1500, Twinsen about 1240 tall; y up from the ground.
window.makeLanterns = (L, pal) => {
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const ramp = (r, g, b, len) => ((len & 255) << 8) | (near(r, g, b) & 0xf0);
  const IRON = ramp(70, 66, 74, 8), BRASS = ramp(196, 150, 74, 12), WOOD = ramp(110, 70, 40, 10), STONE = ramp(150, 146, 138, 10), RED = ramp(150, 40, 30, 10);
  const WARM = near(255, 226, 150), FLAME = near(255, 150, 50), PAPER = near(255, 180, 100), GLOWS = [WARM, FLAME, PAPER];
  const build = (name, n, fn) => {
    const P = [], N = [], polys = [];
    const pt = (x, y, z, nx, ny, nz) => { P.push(Math.round(x), Math.round(y), Math.round(z), 0); const l = Math.hypot(nx, ny, nz) || 1; N.push(Math.round(nx / l * 16384), Math.round(ny / l * 16384), Math.round(nz / l * 16384), 0); return P.length / 4 - 1; };
    const quad = (a, b, c, d, nn, col, solid) => { const v = [a, b, c, d].map(q => pt(...q, ...nn)); polys.push({ type: solid ? 0x8000 : 0x8004, words: Uint16Array.from([v[0], v[1], v[2], v[3], col, v[0]]), blk: solid ? 1 : 0 }); };
    const tri = (a, b, c, nn, col, solid) => { const v = [a, b, c].map(q => pt(...q, ...nn)); polys.push({ type: solid ? 0 : 4, words: Uint16Array.from([v[0], v[1], v[2], 0, col, v[0]]), blk: solid ? 3 : 2 }); };
    const box = (cx, cz, w, d, y0, y1, col, solid) => {
      const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
      quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], col, solid);
      quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, solid);
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, solid);
      quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, solid);
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, solid);
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, solid);
    };
    const roof = (cx, cz, w, d, y0, y1, col) => {
      const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, top = [cx, y1, cz], h = y1 - y0;
      tri([x0, y0, z1], [x1, y0, z1], top, [0, w / 2, h], col); tri([x1, y0, z0], [x0, y0, z0], top, [0, w / 2, -h], col);
      tri([x1, y0, z1], [x1, y0, z0], top, [h, w / 2, 0], col); tri([x0, y0, z0], [x0, y0, z1], top, [-h, w / 2, 0], col);
      quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col);
    };
    const gem = (cx, cy, cz, r, colour, seg = 8, rings = 4, sy = 1) => {
      const at = (j, i) => { const ph = Math.PI * j / rings, th = 2 * Math.PI * i / seg; return [cx + r * Math.sin(ph) * Math.cos(th), cy + r * sy * Math.cos(ph), cz + r * Math.sin(ph) * Math.sin(th)]; };
      const out = vs => { const [a, b, c] = vs, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], nn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const m = vs.reduce((s2, q) => [s2[0] + q[0] / vs.length, s2[1] + q[1] / vs.length, s2[2] + q[2] / vs.length], [0, 0, 0]);
        return nn[0] * (m[0] - cx) + nn[1] * (m[1] - cy) + nn[2] * (m[2] - cz) >= 0 ? vs : vs.slice().reverse(); };
      for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
        const a = at(j, i), b = at(j, i + 1), c = at(j + 1, i + 1), d = at(j + 1, i), nrm = at(j + 0.5, i + 0.5).map((q, k) => q - [cx, cy, cz][k]);
        if (j === 0) { const v = out([a, c, d]); tri(v[0], v[1], v[2], nrm, colour, true); }
        else if (j === rings - 1) { const v = out([a, b, c]); tri(v[0], v[1], v[2], nrm, colour, true); }
        else { const v = out([a, b, c, d]); quad(v[0], v[1], v[2], v[3], nrm, colour, true); }
      }
    };
    // a lantern's glass with a post at each corner (a frame), its base and its top
    const glass = (cx, cz, w, y0, y1, frame, col = WARM) => {
      box(cx, cz, w, w, y0, y1, col, true);
      const o = w / 2 + 2; for (const [dx, dz] of [[-o, -o], [o, -o], [-o, o], [o, o]]) box(cx + dx, cz + dz, 18, 18, y0, y1, frame);
      box(cx, cz, w + 30, w + 30, y0 - 25, y0, frame); box(cx, cz, w + 30, w + 30, y1, y1 + 25, frame);
    };
    const chain = (cx, cz, y0, y1) => { for (let y = y0, k = 0; y < y1; y += 34, k++) box(cx, cz, k % 2 ? 10 : 22, k % 2 ? 22 : 10, y, Math.min(y + 30, y1), IRON); };
    fn({ box, roof, gem, glass, chain });
    const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
    const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
      polys, lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: new Uint32Array(0) });
    // its glow: the glass's faces as the file holds them, a point among them, the way the light goes
    const B = L.parseBody(bytes), W = B.world, gi = [], at = [0, 0, 0]; let k = 0;
    B.polys.forEach((p, i) => { if (!GLOWS.includes(p.color & 255)) return; gi.push(i); for (const v of p.verts) { at[0] += W[v * 3]; at[1] += W[v * 3 + 1]; at[2] += W[v * 3 + 2]; k++; } });
    const emits = gi.length ? [{ polys: gi, at: at.map(v => Math.round(v / k)), n, col: [1, 0.78, 0.45], pow: 1, reach: 0.8 }] : [];
    return { name, bytes, emits, faces: B.polys.length };
  };
  return [
    // a lantern sitting on a short arm off the wall, the arm held by a brace
    build('Side lantern', [0, 0, 1], ({ box, roof, glass }) => {
      box(0, 25, 90, 50, 1150, 1470, IRON); box(0, 140, 40, 230, 1190, 1225, IRON);
      for (let k = 0; k < 4; k++) box(0, 50 + k * 30, 24, 30, 1100 + k * 30, 1135 + k * 30, IRON);   // the brace, stepping up and out
      glass(0, 250, 120, 1250, 1430, IRON); roof(0, 250, 190, 190, 1455, 1540, IRON); box(0, 250, 34, 34, 1540, 1570, IRON);
    }),
    // a lantern hanging from a long scroll arm on a short chain
    build('Side lantern, hanging', [0, 0, 1], ({ box, roof, glass, chain }) => {
      box(0, 25, 90, 50, 1380, 1700, IRON); box(0, 200, 40, 350, 1640, 1680, IRON);
      for (let k = 0; k < 5; k++) box(0, 55 + k * 26, 22, 26, 1450 + k * 38, 1490 + k * 38, IRON);
      box(0, 360, 30, 30, 1600, 1640, IRON); chain(0, 360, 1480, 1600);
      roof(0, 360, 190, 190, 1400, 1480, BRASS); glass(0, 360, 120, 1200, 1375, BRASS); box(0, 360, 40, 40, 1140, 1175, BRASS);
    }),
    // two small lanterns, one each side of a plate (beside a door)
    build('Twin side lanterns', [0, 0, 1], ({ box, roof, glass }) => {
      box(0, 25, 360, 50, 1250, 1450, IRON);
      for (const x of [-140, 140]) { box(x, 110, 34, 170, 1280, 1310, IRON); glass(x, 200, 90, 1335, 1470, IRON); roof(x, 200, 150, 150, 1495, 1560, IRON); }
    }),
    // a lantern hanging on a chain from a beam above
    build('Hanging lantern', [0, -0.3, 1], ({ box, roof, glass, chain }) => {
      box(0, 0, 60, 60, 2370, 2400, IRON); chain(0, 0, 2110, 2370); box(0, 0, 30, 30, 2080, 2110, IRON);
      roof(0, 0, 230, 230, 2000, 2080, IRON); glass(0, 0, 150, 1780, 1975, IRON); box(0, 0, 50, 50, 1715, 1755, IRON);
    }),
    // a lantern on a wooden post, for gardens and paths
    build('Post lantern', [0, 0, 1], ({ box, roof, glass }) => {
      box(0, 0, 170, 170, 0, 90, STONE); box(0, 0, 80, 80, 90, 1250, WOOD); box(0, 0, 150, 150, 1250, 1280, IRON);
      glass(0, 0, 130, 1305, 1490, IRON); roof(0, 0, 200, 200, 1515, 1610, IRON);
    }),
    // a round paper lantern on a string, glowing warm through its paper
    build('Paper lantern', [0, -0.3, 1], ({ box, gem }) => {
      box(0, 0, 8, 8, 2050, 2400, IRON); box(0, 0, 90, 90, 2030, 2060, RED); gem(0, 1880, 0, 150, PAPER, 10, 6, 1.1); box(0, 0, 90, 90, 1700, 1730, RED); box(0, 0, 20, 20, 1620, 1700, RED);
    }),
    // a round ship's lantern to stand on a table or the ground: brass bands round a glass globe, a handle
    build('Ship lantern', [0, 0, 1], ({ box, gem }) => {
      box(0, 0, 200, 200, 0, 40, BRASS); box(0, 0, 150, 150, 40, 70, BRASS); gem(0, 210, 0, 110, WARM, 10, 6, 1.25);
      box(0, 0, 230, 14, 200, 222, BRASS); box(0, 0, 14, 230, 200, 222, BRASS);
      box(0, 0, 150, 150, 340, 370, BRASS); box(-60, 0, 14, 14, 370, 460, BRASS); box(60, 0, 14, 14, 370, 460, BRASS); box(0, 0, 134, 14, 460, 474, BRASS);
    }),
    // a small candle lantern to set down anywhere: a candle flame behind glass, a ring to carry it by
    build('Candle lantern', [0, 0, 1], ({ box, roof, glass, gem }) => {
      glass(0, 0, 110, 25, 230, IRON, FLAME); roof(0, 0, 170, 170, 255, 330, IRON); box(0, 0, 60, 14, 330, 380, IRON);
    }),
  ];
};
'ok';
