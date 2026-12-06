// A wooden dock and a fisherman's shack for the builder's tray, made as the game's island objects are: one rigid bone,
// faces in colour ramps shaded by their normals, drawn one-sided (each face counter-clockwise seen from outside).
// Every plank and board is its own face with its normal tipped a little at random, so the wood reads as boards.
// Units: a storey is about 1500, Twinsen about 1240 tall; y up from the ground; under 550 points and faces each.
// Dock: the shore end at z = 0, reaching out along +z, its deck 380 up, its posts going 900 down into the water.
// Shack: centred on its floor, its door on the +z side, a window on the +x side.
window.makeDock = (L, pal) => {
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const ramp = (r, g, b, len) => ((len & 255) << 8) | (near(r, g, b) & 0xf0);
  const WOOD = ramp(120, 80, 46, 10), OLD = ramp(122, 108, 92, 10), DARK = ramp(70, 48, 30, 5), ROOF = ramp(96, 66, 50, 9), IRON = ramp(70, 66, 74, 8), GLASS = ramp(40, 52, 70, 4);
  const build = (name, seed, fn) => {
    let s = seed; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);   // the same boards every time
    const P = [], N = [], polys = [], seen = new Map();
    const pt = (q, n) => {
      const x = Math.round(q[0]), y = Math.round(q[1]), z = Math.round(q[2]), l = Math.hypot(...n) || 1, nx = Math.round(n[0] / l * 16384), ny = Math.round(n[1] / l * 16384), nz = Math.round(n[2] / l * 16384);
      const k = `${x},${y},${z},${nx},${ny},${nz}`; if (seen.has(k)) return seen.get(k);
      P.push(x, y, z, 0); N.push(nx, ny, nz, 0); const i = P.length / 4 - 1; seen.set(k, i); return i;
    };
    // a face, turned to look along n (counter-clockwise from that side); nn: the normal its corners shade with
    const face = (vs, n, col, nn = n) => {
      const [a, b, c] = vs, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const w = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0 ? vs : vs.slice().reverse(), ix = w.map(q => pt(q, nn));
      if (ix.length === 4) polys.push({ type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], col, ix[0]]), blk: 0 });
      else polys.push({ type: 4, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, ix[0]]), blk: 2 });
    };
    const tip = (n, k = 0.09) => [n[0] + (rnd() - 0.5) * k * 2, n[1] + (rnd() - 0.5) * k * 2, n[2] + (rnd() - 0.5) * k * 2];
    // a box from its corners; which faces: t b x X z Z (top, bottom, −x, +x, −z, +z)
    const box = (x0, x1, y0, y1, z0, z1, col, which = 'tbxXzZ', k = 0.06) => {
      if (which.includes('t')) face([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [0, 1, 0], col, tip([0, 1, 0], k));
      if (which.includes('b')) face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], col, tip([0, -1, 0], k));
      if (which.includes('x')) face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], col, tip([-1, 0, 0], k));
      if (which.includes('X')) face([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], col, tip([1, 0, 0], k));
      if (which.includes('z')) face([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], col, tip([0, 0, -1], k));
      if (which.includes('Z')) face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], col, tip([0, 0, 1], k));
    };
    fn({ face, box, tip, rnd });
    const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
    const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
      polys, lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: new Uint32Array(0) });
    return { name, bytes, points: np, faces: polys.length };
  };
  return [
    // the dock: 21 deck planks across it (ragged ends, a few of grey weathered wood), the dark under the gaps, two beams
    // along it under the plank ends, cross beams at the posts, four pairs of square posts down into the water, the ones at
    // the far end and the middle standing up past the deck to tie a boat to
    build('Wooden dock', 7, ({ face, box, tip, rnd }) => {
      const Y = 380, T = 50, LEN = 4200, PITCH = 200, HW = 600, n = Math.round(LEN / PITCH);
      for (let i = 0; i < n; i++) {
        const z0 = i * PITCH + 9, z1 = z0 + PITCH - 18, xa = -HW + (rnd() - 0.5) * 70, xb = HW + (rnd() - 0.5) * 70, y1 = Y + Math.round(rnd() * 10), col = rnd() < 0.3 ? OLD : WOOD;
        box(xa, xb, y1 - T, y1, z0, z1, col, 'txX' + (i === 0 ? 'z' : '') + (i === n - 1 ? 'Z' : ''), 0.16);
      }
      face([[-HW + 40, Y - T - 8, 0], [HW - 40, Y - T - 8, 0], [HW - 40, Y - T - 8, LEN], [-HW + 40, Y - T - 8, LEN]], [0, 1, 0], DARK);   // the shadow between the planks
      face([[-HW + 40, Y - T - 10, 0], [HW - 40, Y - T - 10, 0], [HW - 40, Y - T - 10, LEN], [-HW + 40, Y - T - 10, LEN]], [0, -1, 0], DARK);   // and seen from below (its reflection)
      for (const x of [-430, 430]) box(x - 60, x + 60, Y - T - 170, Y - T, 0, LEN, WOOD, 'bxXZ');   // the beams along it
      const posts = [260, 1680, 3100, LEN - 120];
      posts.forEach((z, k) => {
        box(-HW - 20, HW + 20, Y - T - 290, Y - T - 170, z - 55, z + 55, WOOD, 'bzZ' + 'xX');   // a cross beam
        const tall = k === posts.length - 1 || k === 1;
        for (const x of [-HW - 75, HW + 75]) box(x - 70, x + 70, -900, tall ? Y + 330 : Y - 20, z - 70, z + 70, rnd() < 0.5 ? OLD : WOOD, 'txXzZ', 0.1);
      });
    }),
    // the shack: walls of upright boards (front and back ones running up into the gables), corner posts, a sill, a plank
    // door with a step, a four-paned window with a sill, a roof of overlapping plank rows with a ridge, and a stovepipe
    build('Wooden shack', 11, ({ face, box, tip, rnd }) => {
      const W = 1800, D = 1500, H = 1300, R = 620, BW = 180, BS = 187.5, OV = 220, hw = W / 2, hd = D / 2, roofY = x => H + R * (1 - Math.abs(x) / hw);
      box(-hw - 30, hw + 30, 0, 90, -hd - 30, hd + 30, DARK, 'txXzZ');   // the sill it stands on
      // front (+z) and back (−z): boards up to the roof line
      for (const side of [1, -1]) for (let x = -hw; x < hw - 1; x += BW) {
        const xa = x, xb = Math.min(x + BW, hw), z = side * hd, col = rnd() < 0.25 ? OLD : WOOD, n = tip([0, 0, side], 0.08);
        face([[xa, 90, z], [xb, 90, z], [xb, roofY(xb), z], [xa, roofY(xa), z]], [0, 0, side], col, n);   // (boards meet at the ridge: x = 0 is a board edge)
      }
      // the sides (±x): boards up to the eaves
      for (const side of [1, -1]) for (let z = -hd; z < hd - 1; z += BS) {
        const za = z, zb = Math.min(z + BS, hd), x = side * hw, col = rnd() < 0.25 ? OLD : WOOD;
        face([[x, 90, za], [x, 90, zb], [x, H, zb], [x, H, za]], [side, 0, 0], col, tip([side, 0, 0], 0.08));
      }
      for (const x of [-hw, hw]) for (const z of [-hd, hd]) box(x - 50, x + 50, 90, H + 20, z - 50, z + 50, DARK, (x < 0 ? 'x' : 'X') + (z < 0 ? 'z' : 'Z'));   // the corner posts (their outer faces)
      // the door, its frame, its step and handle
      const dz = hd + 8;
      for (let k = 0; k < 3; k++) face([[-260 + k * 175, 100, dz], [-90 + k * 175, 100, dz], [-90 + k * 175, 1080, dz], [-260 + k * 175, 1080, dz]], [0, 0, 1], DARK, tip([0, 0, 1], 0.1));
      for (const y of [300, 800]) box(-250, 250, y, y + 70, dz, dz + 22, WOOD, 'tbxXZ');
      box(-320, -270, 90, 1140, hd, dz + 30, WOOD, 'xXZ'); box(270, 320, 90, 1140, hd, dz + 30, WOOD, 'xXZ'); box(-320, 320, 1100, 1160, hd, dz + 30, WOOD, 'tbxXZ');
      box(170, 205, 560, 595, dz + 22, dz + 52, IRON, 'txXZ');
      box(-380, 380, 0, 90, hd + 30, hd + 230, OLD, 'txXZ');
      // the window on the +x side
      const wx = hw + 8, wz = 0;
      face([[wx, 560, wz - 300], [wx, 560, wz + 300], [wx, 1040, wz + 300], [wx, 1040, wz - 300]], [1, 0, 0], GLASS);
      box(wx, wx + 30, 520, 560, wz - 350, wz + 350, WOOD, 'tbX'); box(wx, wx + 30, 1040, 1080, wz - 350, wz + 350, WOOD, 'tbX');
      box(wx, wx + 30, 560, 1040, wz - 350, wz - 300, WOOD, 'zZX'); box(wx, wx + 30, 560, 1040, wz + 300, wz + 350, WOOD, 'zZX');
      box(wx, wx + 20, 560, 1040, wz - 15, wz + 15, WOOD, 'X'); box(wx, wx + 20, 785, 815, wz - 300, wz + 300, WOOD, 'tX');
      box(wx, wx + 90, 480, 520, wz - 390, wz + 390, WOOD, 'tXzZ');
      // the roof: each side three rows of planks, each overlapping the one below, their lower edges showing
      const rows = 3, ex = hw + OV, zEx = hd + OV, slope = R / hw;
      for (const side of [1, -1]) {
        for (let r = 0; r < rows; r++) {
          const t0 = r / rows, t1 = (r + 1) / rows, xa = side * ex * (1 - t0), xb = side * ex * (1 - t1) - side * 60 * (r < rows - 1 ? 1 : 0);
          const ya = H + R - slope * Math.abs(xa) + 30 + r * 12, yb = H + R - slope * Math.abs(xb) + 30 + r * 12, n = tip([side * slope, 1, 0], 0.07), col = ROOF;   // each row up lies on the one below
          face([[xa, ya, -zEx], [xa, ya, zEx], [xb, yb, zEx], [xb, yb, -zEx]], [side * slope, 1, 0], col, n);
          face([[xa, ya - 40, -zEx], [xa, ya - 40, zEx], [xa, ya, zEx], [xa, ya, -zEx]], [side, 0, 0], DARK);   // its lower edge
        }
        face([[side * ex, H + R - slope * ex + 26, -zEx], [0, H + R + 20, -zEx], [0, H + R + 20, zEx], [side * ex, H + R - slope * ex + 26, zEx]], [side * slope * 0.3, -1, 0], DARK);   // the underside of the eaves
      }
      for (const z of [-zEx, zEx]) for (const side of [1, -1]) {   // the boards along the gable edges
        const x0 = 0, x1 = side * ex, y0 = H + R + 60, y1 = H + R - slope * ex + 30, zz = z + Math.sign(z) * 2;
        face([[x0, y0, zz], [x1, y1, zz], [x1, y1 - 90, zz], [x0, y0 - 90, zz]], [0, 0, Math.sign(z)], WOOD, tip([0, 0, Math.sign(z)], 0.05));
      }
      box(-70, 70, H + R + 20, H + R + 90, -zEx - 20, zEx + 20, DARK, 'txXzZ');   // the ridge
      box(-hw * 0.45 - 60, -hw * 0.45 + 60, H + R - slope * hw * 0.45 - 40, H + R + 420, -200, -80, IRON, 'txXzZ');   // the stovepipe
      box(-hw * 0.45 - 90, -hw * 0.45 + 90, H + R + 420, H + R + 450, -230, -50, IRON, 'txXzZ');
    }),
  ];
};
'ok';
