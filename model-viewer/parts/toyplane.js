// A toy WW2-style biplane (a trainer), made as the game's island objects are: one rigid bone, chunky low-poly faces in
// the island's colour ramps shaded by their normals (gouraud), and the struts and bracing wires as the game's 1-pixel
// lines (as Twinsen's medallion cord). Red body, cream wings, a wooden propeller, black wheels. Nose toward +z, wings
// along x, wheels on the ground (y = 0). Units: Twinsen about 1240 tall; this one is ~3000 across the wings.
// window.makeToyPlane(L, pal, { span }) → { name, bytes, faces, points, lines }
window.makeToyPlane = (L, pal, o = {}) => {
  const S = (o.span ?? 3000) / 3000;
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  // a ramp (16 shades from its start) whose middle shades look most like the colour: the game's faces are shaded along it
  const ramp = (r, g, b, len) => { let best = 0, bd = 1e18; for (let s = 16; s < 256; s += 16) { let d = 0; for (let k = 5; k <= 11; k++) { const i = (s + k) * 3; d += (pal[i] - r) ** 2 + (pal[i + 1] - g) ** 2 * 1.3 + (pal[i + 2] - b) ** 2; } if (d < bd) { bd = d; best = s; } } return ((len & 255) << 8) | best; };
  const RED = ramp(180, 45, 36, 10), CREAM = ramp(225, 200, 135, 10), METAL = ramp(120, 120, 120, 9), DARK = ramp(55, 52, 50, 8), WOOD = ramp(120, 80, 45, 9), GLASS = ramp(150, 190, 212, 8);
  const LINE = near(48, 40, 34);
  const P = [], N = [], polys = [], lines = [], seen = new Map();
  const pt = (q, n) => {
    const x = Math.round(q[0] * S), y = Math.round(q[1] * S), z = Math.round(q[2] * S), l = Math.hypot(...n) || 1, nx = Math.round(n[0] / l * 16384), ny = Math.round(n[1] / l * 16384), nz = Math.round(n[2] / l * 16384);
    const k = `${x},${y},${z},${nx},${ny},${nz}`; if (seen.has(k)) return seen.get(k);
    P.push(x, y, z, 0); N.push(nx, ny, nz, 0); const i = P.length / 4 - 1; seen.set(k, i); return i;
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // a face, wound to look away from `c` (the part's middle), lit by its own normal
  const face = (vs, col, c) => {
    let n = cross(sub(vs[1], vs[0]), sub(vs[2], vs[0])); const m = vs.reduce((s, q) => [s[0] + q[0] / vs.length, s[1] + q[1] / vs.length, s[2] + q[2] / vs.length], [0, 0, 0]);
    if (dot(n, sub(m, c)) < 0) { vs = vs.slice().reverse(); n = n.map(v => -v); }
    const ix = vs.map(q => pt(q, n));
    polys.push(ix.length === 4 ? { type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], col, ix[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, col, ix[0]]), blk: 1 });
  };
  // rings of corners (each the same count, round its axis), joined side by side; the end rings capped
  const loft = (rings, col, capA = col, capB = col) => {
    const c = rings.flat().reduce((s, q, _, a) => [s[0] + q[0] / a.length, s[1] + q[1] / a.length, s[2] + q[2] / a.length], [0, 0, 0]), n = rings[0].length;
    for (let r = 0; r + 1 < rings.length; r++) for (let k = 0; k < n; k++) face([rings[r][k], rings[r][(k + 1) % n], rings[r + 1][(k + 1) % n], rings[r + 1][k]], col, c);
    const cap = (ring, cc) => { if (cc === null) return; if (ring.length === 4) face(ring, cc, c); else { const m = ring.reduce((s, q) => [s[0] + q[0] / ring.length, s[1] + q[1] / ring.length, s[2] + q[2] / ring.length], [0, 0, 0]); for (let k = 0; k < ring.length; k++) face([m, ring[k], ring[(k + 1) % ring.length]], cc, c); } };
    cap(rings[0], capA); cap(rings[rings.length - 1], capB);
  };
  const rect = (z, cx, cy, w, h) => [[cx - w / 2, cy - h / 2, z], [cx + w / 2, cy - h / 2, z], [cx + w / 2, cy + h / 2, z], [cx - w / 2, cy + h / 2, z]];
  const box = (x0, x1, y0, y1, z0, z1, col) => loft([[[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], col);
  const ngon = (z, cx, cy, r, n, rot = Math.PI / n) => Array.from({ length: n }, (_, k) => { const a = rot + k / n * Math.PI * 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]; });
  const line = (a, b) => { const i = pt(a, [0, 1, 0]), j = pt(b, [0, 1, 0]); lines.push(0, LINE, i, j); };
  // the body: tapering from the engine back to the tail
  loft([rect(700, 0, 590, 360, 400), rect(120, 0, 600, 340, 380), rect(-700, 0, 650, 210, 250), rect(-1320, 0, 705, 70, 110)], RED, RED, RED);
  // the engine: an eight-sided cowl, its front dark, a spinner, the propeller
  loft([ngon(700, 0, 590, 235, 8), ngon(950, 0, 590, 225, 8)], METAL, null, DARK);
  loft([ngon(950, 0, 590, 70, 6), ngon(1060, 0, 590, 10, 6)], CREAM, null, CREAM);
  box(-35, 35, 70, 1110, 995, 1015, WOOD);   // the blade, straight up and down
  // the cockpit: a dark hole and a little windscreen
  box(-130, 130, 785, 802, -420, -90, DARK);
  face([[-120, 800, -70], [120, 800, -70], [100, 900, -110], [-100, 900, -110]], GLASS, [0, 700, -300]);
  // the wings: the lower under the body, the upper over it, a little ahead
  box(-1450, 1450, 385, 425, 100, 640, CREAM); box(-1500, 1500, 1150, 1192, 200, 760, CREAM);
  // the tail: the flat tailplane and the fin, the fin's rudder red
  box(-620, 620, 690, 708, -1330, -1020, CREAM);
  loft([[[-14, 755, -1330], [14, 755, -1330], [14, 1170, -1300], [-14, 1170, -1300]], [[-14, 755, -960], [14, 755, -960], [14, 1000, -1170], [-14, 1000, -1170]]], RED);
  // the wheels (eight-sided, black, grey hubs) and their axle
  for (const sx of [-1, 1]) { const x = sx * 470; loft([ngon(0, 0, 0, 160, 8).map(q => [x - 36, q[1] + 160, q[0] + 520]), ngon(0, 0, 0, 160, 8).map(q => [x + 36, q[1] + 160, q[0] + 520])], DARK, METAL, METAL); }
  // the lines: the landing legs, the axle, the struts between the wings, their crossed bracing wires, the cabane struts
  // up from the body, the tail skid
  for (const sx of [-1, 1]) {
    line([sx * 150, 395, 380], [sx * 434, 160, 520]); line([sx * 150, 395, 640], [sx * 434, 160, 520]);
    for (const x of [sx * 1000]) {
      const lf = [x, 425, 180], lr = [x, 425, 600], uf = [x, 1150, 280], ur = [x, 1150, 700];
      line(lf, uf); line(lr, ur);   // the struts
      line(lf, ur); line(lr, uf);   // crossed between them
      line([sx * 190, 425, 380], [x, 1150, 490]); line([sx * 190, 1150, 490], [x, 425, 390]);   // flying and landing wires, out to the struts
    }
    line([sx * 160, 790, 330], [sx * 190, 1150, 420]); line([sx * 160, 790, 560], [sx * 190, 1150, 640]);   // the cabane struts
  }
  line([-434, 160, 520], [434, 160, 520]);   // the axle
  line([0, 655, -1250], [0, 30, -1330]);   // the tail skid
  line([-620, 708, -1180], [-14, 1000, -1180]); line([620, 708, -1180], [14, 1000, -1180]);   // the tail's bracing
  const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
  polys.sort((a, b) => a.blk - b.blk);
  const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
    polys, lines: Uint16Array.from(lines), spheres: new Uint16Array(0), textures: new Uint32Array(0) });
  const B = L.parseBody(bytes);
  return { name: 'Toy plane: biplane trainer', bytes, faces: B.polys.length, points: np, lines: B.lines.length, bbox: bb };
};
'ok';
