/* --- A head made from scratch, in the game's way (its people's heads: a faceted egg, a nose ridge, small features;
   Twinsen's rounder and more detailed): rings of points from the chin up round an egg (its muzzle, chin, jaw, cheeks,
   crown and back from the sliders), a nose on the front's middle line; then face points, each pulling the head round it
   softly (mirrored left and right), as a game's face editor does; the eyes (two small patches, for the Eyes tool's
   layers) and the lips (a bow on top, a fuller lower lip, a smile at the corners) sit on that surface wherever they're put.
   Design units: the head 1 high (the fit scales it to the head it replaces). Returns { bytes, eyeFaces, anchors }. --- */
// face points: name, where on the head (height v, turn θ round from the front), how far it pulls, mirrored
const HEAD_HANDLES = [['crown', 0.95, 0, 0.22], ['forehead', 0.77, 0, 0.16], ['brow', 0.64, 0.5, 0.1, 1], ['temple', 0.66, 1.4, 0.15, 1], ['cheek', 0.4, 0.8, 0.14, 1],
  ['nose', -1, 0, 0.08], ['jaw', 0.17, 0.95, 0.14, 1], ['chin', 0.05, 0, 0.12], ['back', 0.6, Math.PI, 0.22]];
function headShapeFns(p) {
  const mz = p.muzzle ?? 0.3, jw = p.jaw ?? 0.45, ck = p.cheeks ?? 0.4, cr = p.crown ?? 0.4, bk = p.back ?? 0.5, chn = p.chin ?? 0.3, ns = p.nose ?? 0.4;
  const ey = p.eyeY ?? 0.56, noseY = ey - 0.1;
  const g = (v, c, w) => Math.exp(-(((v - c) / w) ** 2)), sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const A = v => { const t = Math.sqrt(Math.max(0, 1 - ((v - 0.5) / 0.52) ** 2)); return 0.4 * t * (1 - 0.12 * (0.5 - v)) * (1 + ck * 0.14 * g(v, 0.38, 0.13) + (jw - 0.5) * 0.3 * sm(0.4, 0.05, v)) * (1 + cr * 0.08 * sm(0.55, 0.9, v)); };
  const F = v => { const t = Math.sqrt(Math.max(0, 1 - ((v - 0.5) / 0.52) ** 2)); return 0.4 * t * (1 + mz * 0.35 * g(v, 0.3, 0.13) + chn * 0.3 * g(v, 0.08, 0.06)); };
  const B = v => { const t = Math.sqrt(Math.max(0, 1 - ((v - 0.5) / 0.52) ** 2)); return 0.43 * t * (1 + (bk - 0.5) * 0.3 * g(v, 0.62, 0.22) + cr * 0.08 * sm(0.55, 0.9, v)); };
  const S = (v, th) => { const c = Math.cos(th); let z = c >= 0 ? F(v) * c : B(v) * c; z += ns * 0.09 * Math.exp(-((th / 0.22) ** 2)) * g(v, noseY, 0.06); return [A(v) * Math.sin(th), v, z]; };
  const N = (v, th) => { const e = 0.004, a = S(v, th), b = S(v, th + e), c = S(v + e, th), u = b.map((x, i) => x - a[i]), w = c.map((x, i) => x - a[i]);
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l);
    if (n[0] * a[0] + n[2] * a[2] < 0) n = n.map(x => -x); return n; };
  const thOf = (x, v) => Math.asin(Math.max(-0.97, Math.min(0.97, x / Math.max(A(v), 1e-3))));
  // the face points, pulling
  const H = p.h || {}, pulls = [];
  for (const [nm, v0, th0, r, mir] of HEAD_HANDLES) { const o = H[nm]; if (!o || !(o[0] || o[1] || o[2])) continue; const a = S(v0 < 0 ? noseY : v0, th0);
    pulls.push([a, o, r]); if (mir) pulls.push([[-a[0], a[1], a[2]], [-o[0], o[1], o[2]], r]); }
  const D = P => { let x = P[0], y = P[1], z = P[2]; for (const [a, o, r] of pulls) { const w = Math.exp(-((P[0] - a[0]) ** 2 + (P[1] - a[1]) ** 2 + (P[2] - a[2]) ** 2) / (r * r)); x += o[0] * w; y += o[1] * w; z += o[2] * w; } return [x, y, z]; };
  return { S, N, A, D, thOf, noseY };
}
function headMesh(p = {}) {
  const Nn = Math.max(6, Math.round(p.segs || 10) & ~1), R = Math.max(5, Math.round(p.rings || 8)), fn = headShapeFns(p), { S, N, D, thOf } = fn;
  const pts = [], polys = [], ring = [], at = (k, j) => ring[k][(j % Nn + Nn) % Nn];
  pts.push(D([0, 0.0, 0.04 + 0.05 * (p.chin ?? 0.3)]));   // the chin's bottom
  for (let k = 0; k < R; k++) { const v = 0.035 + k * 0.92 / (R - 1); ring[k] = []; for (let j = 0; j < Nn; j++) { ring[k].push(pts.length); pts.push(D(S(v, j / Nn * Math.PI * 2))); } }
  pts.push(D([0, 1, -0.02]));   // the top
  const skin = 0x1020, lipUp = 0x1043, lipLo = 0x1045, eyeCol = 0x100f, eyeFaces = [];
  const quad = (a, b, c, d, col, type) => polys.push({ type, words: [a, b, c, d, col, a] }), tri = (a, b, c, col, type) => polys.push({ type, words: [a, b, c, 0, col, a] });
  for (let j = 0; j < Nn; j++) tri(0, at(0, j + 1), at(0, j), skin, 4);
  for (let k = 0; k + 1 < R; k++) for (let j = 0; j < Nn; j++) quad(at(k, j), at(k, j + 1), at(k + 1, j + 1), at(k + 1, j), skin, 0x8004);
  const top = pts.length - 1; for (let j = 0; j < Nn; j++) tri(top, at(R - 1, j), at(R - 1, j + 1), skin, 4);
  const onSkin = (v, x, lift) => { const th = thOf(x, v), P = S(v, th), n = N(v, th); return D(P.map((c, i) => c + n[i] * lift)); };
  // the eyes: a small patch each side
  const eX = p.eyeX ?? 0.15, eY = p.eyeY ?? 0.56, ew = 0.05, eh = 0.035;
  for (const sd of [1, -1]) { const b = pts.length; for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push(onSkin(eY + dy * eh, sd * eX + dx * ew, 0.006)); eyeFaces.push(polys.length); quad(b, b + 1, b + 2, b + 3, eyeCol, 0x8000); }
  // the lips: the top's bow, the line they meet on, the lower lip; the corners shared, smiling up
  const mY = p.mouthY ?? 0.3, mW = p.mouthW ?? 0.1, mH = p.mouthH ?? 0.034, full = p.lipFull ?? 0.5, smile = p.smile ?? 0.15, U = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1];
  const wTop = u => Math.sqrt(Math.max(0, 1 - u * u)) * (0.65 - 0.25 * Math.exp(-((u / 0.2) ** 2))), wLine = u => -0.05 * Math.sin(Math.PI * Math.abs(u)), wBot = u => -0.8 * (1 - u * u) ** 0.6;
  const lipPt = (u, w, lift) => onSkin(mY + (w + smile * 0.45 * u * u) * mH, u * mW, lift);
  const cL = pts.length; pts.push(lipPt(-1, 0, 0.004)); const cR = pts.length; pts.push(lipPt(1, 0, 0.004));
  const row = (wf, liftf) => U.map((u, i) => i === 0 ? cL : i === U.length - 1 ? cR : (pts.push(lipPt(u, wf(u), liftf(u))), pts.length - 1));
  const T = row(wTop, () => 0.006), Lm = row(wLine, u => 0.007 + full * 0.022 * (1 - u * u)), Bt = row(wBot, () => 0.006);
  for (let i = 0; i + 1 < U.length; i++) {
    if (i === 0) { tri(T[1], Lm[1], cL, lipUp, 4); tri(Bt[1], cL, Lm[1], lipLo, 4); continue; }
    if (i === U.length - 2) { tri(T[i], cR, Lm[i], lipUp, 4); tri(Bt[i], Lm[i], cR, lipLo, 4); continue; }
    quad(T[i], T[i + 1], Lm[i + 1], Lm[i], lipUp, 0x8004); quad(Lm[i], Lm[i + 1], Bt[i + 1], Bt[i], lipLo, 0x8004);
  }
  // where the face points are now (for dragging them), and the features' own
  const anchors = {};
  for (const [nm, v0, th0, , mir] of HEAD_HANDLES) { const a = D(S(v0 < 0 ? fn.noseY : v0, th0)); anchors[nm] = a; if (mir) { const s0 = S(v0, th0); anchors[nm + ':L'] = D([-s0[0], s0[1], s0[2]]); } }
  anchors['eye'] = onSkin(eY, eX, 0.01); anchors['eye:L'] = onSkin(eY, -eX, 0.01); anchors['mouth'] = lipPt(0, 0, 0.02); anchors['lips'] = lipPt(1, 0, 0.01); anchors['lips:L'] = lipPt(-1, 0, 0.01);
  const c0 = [0, 0.5, 0];
  for (const q of polys) { const nv = (q.type & 0x8000) ? 4 : 3, P = q.words.slice(0, nv).map(i => pts[i]), u = P[1].map((x, i) => x - P[0][i]), w = P[2].map((x, i) => x - P[0][i]);
    const cr3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = [0, 1, 2].map(a => P.reduce((s2, q2) => s2 + q2[a], 0) / nv);
    if (cr3[0] * (m[0] - c0[0]) + cr3[1] * (m[1] - c0[1]) + cr3[2] * (m[2] - c0[2]) < 0) { const v = q.words.slice(0, nv).reverse(); for (let i = 0; i < nv; i++) q.words[i] = v[i]; q.words[5] = q.words[0]; } }
  const Sc = 300, M = pts.length, P16 = new Int16Array(M * 4), N16 = new Int16Array(M * 4), bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
  pts.forEach(([x, y, z], i) => { const q = [x * Sc, y * Sc, z * Sc].map(Math.round); P16.set([...q, 0], i * 4); for (let a = 0; a < 3; a++) { bb[a * 2] = Math.min(bb[a * 2], q[a]); bb[a * 2 + 1] = Math.max(bb[a * 2 + 1], q[a]); }
    const d = [x - c0[0], (y - c0[1]) * 0.8, z - c0[2]], l = Math.hypot(...d) || 1; N16.set([...d.map(t => Math.round(t / l * 16384)), 14], i * 4); });
  const bytes = encodeBody({ info: 0x110, bbox: bb, groups: Uint16Array.from([65535, 0, M, M]), points: P16, normals: N16, normFaces: new Int16Array(0),
    polys: polys.map(q => ({ type: q.type, words: Uint16Array.from(q.words), blk: q.type })), lines: new Uint16Array(0), spheres: new Uint16Array(0), textures: new Uint32Array(0) });
  return { bytes: moveBodyPoints(bytes, [...Array(M).keys()], [0, 0, 0]), eyeFaces, anchors };
}
