// A few simple lamps for the islands, as the game's own island objects are made: one rigid bone, faces in colour ramps
// (shaded by their normals), the glowing parts in one flat colour (not shaded, so they read as lit). Units: a storey is
// about 1500, Twinsen about 1240 tall; y up from the ground.
window.makeLamps = (L, pal) => {
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const ramp = (r, g, b, len) => ((len & 255) << 8) | (near(r, g, b) & 0xf0);   // a shaded ramp: its dark end, how many steps
  const IRON = ramp(70, 66, 74, 8), BRASS = ramp(196, 150, 74, 12), WOOD = ramp(110, 70, 40, 10), STONE = ramp(150, 146, 138, 10);
  const WARM = near(255, 226, 150), WHITE = near(255, 250, 232), CYAN = near(130, 232, 255), FLAME = near(255, 150, 50), FLAMEY = near(255, 220, 90);
  const build = (name, fn) => {
    const P = [], N = [], polys = [], spheres = [];
    const pt = (x, y, z, nx, ny, nz) => { P.push(Math.round(x), Math.round(y), Math.round(z), 0); const l = Math.hypot(nx, ny, nz) || 1; N.push(Math.round(nx / l * 16384), Math.round(ny / l * 16384), Math.round(nz / l * 16384), 0); return P.length / 4 - 1; };
    const quad = (a, b, c, d, n, col, solid) => { const v = [a, b, c, d].map(q => pt(...q, ...n)); polys.push({ type: solid ? 0x8000 : 0x8004, words: Uint16Array.from([v[0], v[1], v[2], v[3], col, v[0]]), blk: solid ? 1 : 0 }); };
    const tri = (a, b, c, n, col, solid) => { const v = [a, b, c].map(q => pt(...q, ...n)); polys.push({ type: solid ? 0 : 4, words: Uint16Array.from([v[0], v[1], v[2], 0, col, v[0]]), blk: solid ? 3 : 2 }); };
    // a box: x and z centred, from y0 to y1, its six faces each with its own corners (crisp edges)
    const box = (cx, cz, w, d, y0, y1, col, solid) => {
      const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
      quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], col, solid);          // top
      quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, solid);         // bottom
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, solid);          // +z
      quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, solid);         // -z
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, solid);          // +x
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, solid);         // -x
    };
    // a roof: a square pyramid from the base (w, d at y0) to a point at y1
    const roof = (cx, cz, w, d, y0, y1, col) => {
      const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, top = [cx, y1, cz], h = y1 - y0;
      tri([x0, y0, z1], [x1, y0, z1], top, [0, w / 2, h], col); tri([x1, y0, z0], [x0, y0, z0], top, [0, w / 2, -h], col);
      tri([x1, y0, z1], [x1, y0, z0], top, [h, w / 2, 0], col); tri([x0, y0, z0], [x0, y0, z1], top, [-h, w / 2, 0], col);
      quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col);
    };
    const ball = (x, y, z, r, colour) => { const p = pt(x, y, z, 0, 1, 0); spheres.push(0, colour, p, r); };
    // a glowing globe or flame, made of faces (island objects draw no balls): a low sphere in one flat colour, each face
    // turned outward (island objects are drawn one-sided); sy stretches it up (a flame)
    const gem = (cx, cy, cz, r, colour, seg = 8, rings = 4, sy = 1) => {
      const at = (j, i) => { const ph = Math.PI * j / rings, th = 2 * Math.PI * i / seg; return [cx + r * Math.sin(ph) * Math.cos(th), cy + r * sy * Math.cos(ph), cz + r * Math.sin(ph) * Math.sin(th)]; };
      const out = (vs) => {   // outward: (b − a) × (c − a) toward the face's side of the centre
        const [a, b, c] = vs, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const m = vs.reduce((s2, q) => [s2[0] + q[0] / vs.length, s2[1] + q[1] / vs.length, s2[2] + q[2] / vs.length], [0, 0, 0]);
        return n[0] * (m[0] - cx) + n[1] * (m[1] - cy) + n[2] * (m[2] - cz) >= 0 ? vs : vs.slice().reverse();
      };
      for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
        const a = at(j, i), b = at(j, i + 1), c = at(j + 1, i + 1), d = at(j + 1, i), nrm = at(j + 0.5, i + 0.5).map((q, k) => q - [cx, cy, cz][k]);
        if (j === 0) { const v = out([a, c, d]); tri(v[0], v[1], v[2], nrm, colour, true); }
        else if (j === rings - 1) { const v = out([a, b, c]); tri(v[0], v[1], v[2], nrm, colour, true); }
        else { const v = out([a, b, c, d]); quad(v[0], v[1], v[2], v[3], nrm, colour, true); }
      }
    };
    fn({ box, roof, ball, quad, gem });
    const n = P.length / 4;
    let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < n; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
    for (let k = 0; k < spheres.length / 4; k++) { const i = spheres[k * 4 + 2], r = spheres[k * 4 + 3], x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x - r), Math.max(bb[1], x + r), Math.min(bb[2], y - r), Math.max(bb[3], y + r), Math.min(bb[4], z - r), Math.max(bb[5], z + r)]; }
    const B = { info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, n, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
      polys, lines: new Uint16Array(0), spheres: Uint16Array.from(spheres), textures: new Uint32Array(0) };
    return { name, bytes: L.encodeBody(B) };
  };
  return [
    // a street lamp: a post with a base, an arm, a lantern with a glowing core under a little roof
    build('Street lamp', ({ box, roof, gem }) => {
      box(0, 0, 160, 160, 0, 120, STONE); box(0, 0, 70, 70, 120, 1900, IRON); box(140, 0, 320, 50, 1830, 1880, IRON);
      box(280, 0, 190, 190, 1500, 1530, IRON); box(280, 0, 150, 150, 1530, 1780, WARM, true); box(280, 0, 190, 190, 1780, 1810, IRON);
      roof(280, 0, 220, 220, 1810, 1900, IRON);
    }),
    // a globe on a post, like the cave's glowing lamps
    build('Globe post', ({ box, gem }) => {
      box(0, 0, 180, 180, 0, 90, STONE); box(0, 0, 90, 90, 90, 1050, IRON); box(0, 0, 150, 150, 1050, 1100, BRASS); gem(0, 1215, 0, 125, CYAN, 10, 5);
    }),
    // a lantern for a wall: a bracket out from the wall (the wall at z = 0), the lantern hanging from it
    build('Wall lantern', ({ box, roof, gem }) => {
      box(0, 30, 90, 60, 1250, 1450, IRON); box(0, 170, 40, 280, 1400, 1440, IRON); box(0, 300, 20, 20, 1300, 1400, IRON);
      box(0, 300, 150, 150, 1060, 1085, BRASS); box(0, 300, 120, 120, 1085, 1260, WARM, true); box(0, 300, 150, 150, 1260, 1285, BRASS); roof(0, 300, 170, 170, 1285, 1350, BRASS);
    }),
    // a low lamp for paths: a stone post with a glowing band near its top
    build('Path bollard', ({ box }) => {
      box(0, 0, 200, 200, 0, 380, STONE); box(0, 0, 170, 170, 380, 470, WARM, true); box(0, 0, 220, 220, 470, 530, STONE);
    }),
    // a torch: a wooden pole, an iron cup, a flame
    build('Torch', ({ box, gem }) => {
      box(0, 0, 70, 70, 0, 1100, WOOD); box(0, 0, 130, 130, 1100, 1180, IRON); gem(0, 1255, 0, 62, FLAME, 7, 4, 1.45); gem(0, 1362, 0, 24, FLAMEY, 6, 3, 1.4);
    }),
  ];
};
'ok';
