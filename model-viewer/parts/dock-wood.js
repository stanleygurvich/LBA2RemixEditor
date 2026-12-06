// The wooden dock again, in the island's own wood: its planks, beams and posts textured from Citadel's object texture
// page (the plank strip its wooden models use: models 42, 55 and 84, texels u 90–120, v 0–62; the pale weathered
// boards at u 32–48, v 0–31). Made as the game's island objects are: one rigid bone, faces drawn one-sided
// (counter-clockwise seen from outside), flat textured faces (type 17: lit by one normal, a point's) as the game's own.
// Each plank is its own face, its texture a different board of the strip, its normal tipped a little, so it reads as
// planks laid by hand. Units: Twinsen about 1240 tall; y up from the water's edge. Under 550 points and faces.
// Dock: the shore end at z = 0, reaching out along +z, its deck 380 up, its posts going 900 down into the water.
// which: 'dock' (the dock, as it was) or 'railing' (its rope railing alone: its own object, placed where the dock is)
window.makeWoodDock = (L, pal, which = 'dock') => {
  const DOCK = which !== 'railing';
  const near = (r, g, b) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const DARK = (5 << 8) | (near(70, 48, 30) & 0xf0), TEXCOL = 0x1020;   // the gap under the planks (a plain ramp); textured faces' colour word, as the game's
  // the texture's regions (texels): the plank strip, its boards ~6 wide; the post textures; the pale boards
  const STRIP = [91, 0, 119, 62], POSTS = [[97, 1, 107, 62], [109, 1, 119, 62]], PALE = [96, 0, 106.9, 62];   // (in place of the pale boards: the strip's own lighter board, between its seams)
  let s = 23; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const board = (R, w) => { const u0 = R[0] + Math.floor(rnd() * Math.max(1, R[2] - R[0] - w)); return [u0, R[1], Math.min(R[2], u0 + w), R[3]]; };
  const P = [], N = [], polys = [], seen = new Map();
  const pt = (q, n) => {
    const x = Math.round(q[0]), y = Math.round(q[1]), z = Math.round(q[2]), l = Math.hypot(...n) || 1, nx = Math.round(n[0] / l * 16384), ny = Math.round(n[1] / l * 16384), nz = Math.round(n[2] / l * 16384);
    const k = `${x},${y},${z},${nx},${ny},${nz}`; if (seen.has(k)) return seen.get(k);
    P.push(x, y, z, 0); N.push(nx, ny, nz, 0); const i = P.length / 4 - 1; seen.set(k, i); return i;
  };
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  // a face, turned to look along n; R: a texture region [u0, v0, u1, v1] laid on it with its v along the face's longer
  // side (the wood's grain along the plank); nn: the normal it's lit by. No R: a plain dark face
  const face = (vs, n, R, nn = n) => {
    const u = vs[1].map((x, i) => x - vs[0][i]), v = vs[2].map((x, i) => x - vs[0][i]), cr = cross(u, v);
    const w = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0 ? vs : vs.slice().reverse(), ix = w.map(q => pt(q, nn));
    if (!R) { polys.push(w.length === 4 ? { type: 0x8004, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], DARK, ix[0]]), blk: 0 } : { type: 4, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, DARK, ix[0]]), blk: 2 }); return; }
    // the face's own two directions: along its first edge and across; the longer one takes the texture's v
    const e1 = w[1].map((x, i) => x - w[0][i]), e3 = w[w.length - 1].map((x, i) => x - w[0][i]), l1 = Math.hypot(...e1), l3 = Math.hypot(...e3);
    const A = l1 >= l3 ? e1 : e3, B = l1 >= l3 ? e3 : e1, la = Math.max(Math.hypot(...A), 1), lb = Math.max(Math.hypot(...B), 1);
    const uv = w.map(q => { const d = q.map((x, i) => x - w[0][i]), ta = (d[0] * A[0] + d[1] * A[1] + d[2] * A[2]) / (la * la), tb = (d[0] * B[0] + d[1] * B[1] + d[2] * B[2]) / (lb * lb);
      return [Math.round((R[0] + (R[2] - R[0]) * Math.max(0, Math.min(1, tb))) * 256), Math.round((R[1] + (R[3] - R[1]) * Math.max(0, Math.min(1, ta))) * 256)]; });
    if (w.length === 4) polys.push({ type: 0x8011, words: Uint16Array.from([ix[0], ix[1], ix[2], ix[3], TEXCOL, ix[0], ...uv.flat(), 0, 0]), blk: 4 });
    else polys.push({ type: 0x11, words: Uint16Array.from([ix[0], ix[1], ix[2], 0, TEXCOL, ix[0], ...uv.flat()]), blk: 5 });
  };
  const tip = (n, k = 0.09) => [n[0] + (rnd() - 0.5) * k * 2, n[1] + (rnd() - 0.5) * k * 2, n[2] + (rnd() - 0.5) * k * 2];
  // a box from its corners; which faces: t b x X z Z; R: its texture region for every face (or a function of the face)
  const box = (x0, x1, y0, y1, z0, z1, R, which = 'tbxXzZ', k = 0.06) => {
    const r = f => typeof R === 'function' ? R(f) : R;
    if (which.includes('t')) face([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [0, 1, 0], r('t'), tip([0, 1, 0], k));
    if (which.includes('b')) face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], r('b'), tip([0, -1, 0], k));
    if (which.includes('x')) face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], r('x'), tip([-1, 0, 0], k));
    if (which.includes('X')) face([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], r('X'), tip([1, 0, 0], k));
    if (which.includes('z')) face([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], r('z'), tip([0, 0, -1], k));
    if (which.includes('Z')) face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], r('Z'), tip([0, 0, 1], k));
  };
  // the deck: planks across it, each a board of the strip (now and then a pale weathered one), ragged ends
  const Y = 380, T = 50, LEN = 4200, PITCH = 200, HW = 600, n = Math.round(LEN / PITCH);
  if (DOCK) for (let i = 0; i < n; i++) {
    const z0 = i * PITCH + 9, z1 = z0 + PITCH - 18, xa = -HW + (rnd() - 0.5) * 70, xb = HW + (rnd() - 0.5) * 70, y1 = Y + Math.round(rnd() * 10), R = rnd() < 0.22 ? board(PALE, 5) : board(STRIP, 6);
    box(xa, xb, y1 - T, y1, z0, z1, f => f === 't' ? R : [R[0], R[1], R[2], R[1] + 6], 'txX' + (i === 0 ? 'z' : '') + (i === n - 1 ? 'Z' : ''), 0.16);
  }
  if (DOCK) face([[-HW + 40, Y - T - 8, 0], [HW - 40, Y - T - 8, 0], [HW - 40, Y - T - 8, LEN], [-HW + 40, Y - T - 8, LEN]], [0, 1, 0], null);   // the dark between the planks
  if (DOCK) face([[-HW + 40, Y - T - 10, 0], [HW - 40, Y - T - 10, 0], [HW - 40, Y - T - 10, LEN], [-HW + 40, Y - T - 10, LEN]], [0, -1, 0], null);
  if (DOCK) for (const x of [-430, 430]) box(x - 60, x + 60, Y - T - 170, Y - T, 0, LEN, board(STRIP, 8), 'bxXZ');   // the beams along it
  const posts = [260, 1680, 3100, LEN - 120], RAIL = 560;   // RAIL: the top rope's height over the deck (Twinsen's hip)
  posts.forEach((z, k) => {
    if (DOCK) {
      box(-HW - 20, HW + 20, Y - T - 290, Y - T - 170, z - 55, z + 55, board(STRIP, 8), 'bzZxX');   // a cross beam
      const tall = k === posts.length - 1 || k === 1;
      for (const x of [-HW - 75, HW + 75]) { const R = POSTS[Math.floor(rnd() * 2)]; box(x - 70, x + 70, -900, tall ? Y + 330 : Y - 20, z - 70, z + 70, f => f === 't' ? [R[0], R[1], R[2], R[1] + 10] : R, 'txXzZ', 0.1); }
    } else   // the railing's posts: over the dock's own (a little wider, so they sleeve them), up to the rope's height
      for (const x of [-HW - 75, HW + 75]) { const R = POSTS[Math.floor(rnd() * 2)]; box(x - 76, x + 76, Y - T - 170, Y + RAIL + 60, z - 76, z + 76, f => f === 't' ? [R[0], R[1], R[2], R[1] + 10] : R, 'txXzZ', 0.1); }
  });
  // the rope railing, as the game's own (Otringal's rope rails): line primitives, type 0, colour word 4203 (the rope's tan),
  // two ropes a side from post to post, sagging between them
  const LN = [], ROPE = 4203;
  if (!DOCK) for (const x of [-HW - 75, HW + 75]) for (const [h, sag] of [[RAIL, 90], [RAIL * 0.55, 60]]) for (let k = 0; k + 1 < posts.length; k++) {
    const za = posts[k], zb = posts[k + 1], SEG = 8; let prev = null;
    for (let j = 0; j <= SEG; j++) { const t = j / SEG, q = pt([x, Y + h - sag * 4 * t * (1 - t), za + (zb - za) * t], [x < 0 ? -1 : 1, 0, 0]); if (prev !== null) LN.push(0, ROPE, prev, q); prev = q; }
  }
  const np = P.length / 4; let bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < np; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; bb = [Math.min(bb[0], x), Math.max(bb[1], x), Math.min(bb[2], y), Math.max(bb[3], y), Math.min(bb[4], z), Math.max(bb[5], z)]; }
  const bytes = L.encodeBody({ info: 16, bbox: bb.map(Math.round), groups: Uint16Array.from([65535, 0, np, 0]), points: Int16Array.from(P), normals: Int16Array.from(N), normFaces: new Int16Array(0),
    polys, lines: Uint16Array.from(LN), spheres: new Uint16Array(0), textures: Uint32Array.from([0xFFFF0000]) });   // (the one texture entry the game's island objects carry)
  L.parseBody(bytes);   // reads back, or this throws
  // what Twinsen collides with in Play (model units): the deck to walk on and the tall posts; the railing, a low wall each side
  const boxes = DOCK ? [[-HW - 40, Y - T - 170, 0, HW + 40, Y + 6, LEN], ...[posts[1], posts[posts.length - 1]].flatMap(z => [-HW - 75, HW + 75].map(x => [x - 70, Y + 6, z - 70, x + 70, Y + 330, z + 70]))]
    : [-HW - 75, HW + 75].map(x => [x - 76, Y + 6, posts[0] - 76, x + 76, Y + RAIL + 60, posts[posts.length - 1] + 76]);
  return { boxes, name: DOCK ? 'Wooden dock (Citadel wood)' : 'Rope railing (Citadel wood)', bytes, points: np, faces: polys.length };
};
'ok';
