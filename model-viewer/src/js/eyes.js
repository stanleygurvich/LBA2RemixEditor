/* --- Eyes: flat cartoon eyes, for any character. Pick the faces of its old eyes; each joined patch of them is one eye.
   The old eye is pressed flat (inside the first layer), and over it go flat layers, each a disc a unit further out: a
   white, an iris, a pupil, lights... A layer: { rx, ry (half width / height, in the old eye's half width / height), dx,
   dy (its offset, the same units), col ('white' | 'black' | 'iris' | [r, g, b] | a palette index), lit (gouraud: it takes
   the light), mir (dx flips on the eye on the other side), seg }. The new points go into the eye's own bone, after its
   points; everything pointing past them (faces, lines, balls, bones' pivots, flat faces' normals) moves on. A model's
   eyes are kept with the model as it was before them (lba2.eyeRigs), so they can be changed or taken off again. --- */
const EYE_STYLES = {
  'Cute oval': { size: 1, layers: [{ rx: 0.78, ry: 1.15, col: 'white', lit: true }, { rx: 0.62, ry: 0.92, dy: -0.1, col: 'iris' }] },
  'Cute oval, a light': { size: 1, layers: [{ rx: 0.78, ry: 1.15, col: 'white', lit: true }, { rx: 0.62, ry: 0.92, dy: -0.1, col: 'iris' }, { rx: 0.17, ry: 0.2, dx: -0.18, dy: 0.3, col: 'white', seg: 10 }] },
  'Thin ring': { size: 1, layers: [{ rx: 0.78, ry: 1.15, col: 'white', lit: true }, { rx: 0.7, ry: 1.04, dy: -0.06, col: 'iris' }] },
  'Thick ring': { size: 1, layers: [{ rx: 0.84, ry: 1.15, col: 'white', lit: true }, { rx: 0.5, ry: 0.76, dy: -0.14, col: 'iris' }] },
  'Wide oval': { size: 1, layers: [{ rx: 0.95, ry: 1.1, col: 'white', lit: true }, { rx: 0.78, ry: 0.9, dy: -0.08, col: 'iris' }] },
  'Two-tone': { size: 1, layers: [{ rx: 0.78, ry: 1.15, col: 'white', lit: true }, { rx: 0.62, ry: 0.92, dy: -0.1, col: 'iris' }, { rx: 0.48, ry: 0.42, dy: -0.42, col: [70, 150, 215] }] },
  'Iris and pupil': { size: 1, layers: [{ rx: 1.0, ry: 1.05, col: 'white', lit: true }, { rx: 0.58, ry: 0.72, dy: -0.08, col: 'iris' }, { rx: 0.3, ry: 0.38, dy: -0.08, col: 'black' }, { rx: 0.14, ry: 0.15, dx: -0.2, dy: 0.22, col: 'white', seg: 10 }] },
  'Big iris, two lights': { size: 1, layers: [{ rx: 0.92, ry: 1.12, col: 'white', lit: true }, { rx: 0.72, ry: 0.88, col: 'iris' }, { rx: 0.36, ry: 0.44, col: 'black' }, { rx: 0.18, ry: 0.18, dx: -0.24, dy: 0.32, col: 'white', seg: 10 }, { rx: 0.08, ry: 0.08, dx: 0.22, dy: -0.28, col: 'white', seg: 8 }] },
  'Bean': { size: 1, layers: [{ rx: 0.62, ry: 1.0, col: 'black' }, { rx: 0.2, ry: 0.22, dx: -0.15, dy: 0.42, col: 'white', seg: 10 }, { rx: 0.09, ry: 0.1, dx: 0.18, dy: -0.35, col: 'white', seg: 8 }] },
};
// a layer's part in the eye: the eye itself (the white: the first layer), the iris (iris, pupil: they look about together,
// inside the eye), or a light (a catch-light: it stays where it is while the iris moves)
const eyeRole = (Ly, li) => Ly.role || (li === 0 ? 'eye' : 'iris');
function eyeColour(c, pal) {
  if (typeof c === 'number') return c & 255;
  const near = (r, g, bl) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - bl) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  return c === 'white' ? near(252, 252, 250) : c === 'black' ? near(12, 12, 22) : c === 'iris' ? 197 : Array.isArray(c) ? near(...c) : 15;
}
// faces in joined patches (sharing points)
function eyeClusters(b, faces) {
  const list = [...new Set(faces)].filter(i => b.polys[i]), up = list.map((_, k) => k), find = k => { while (up[k] !== k) k = up[k] = up[up[k]]; return k; };
  const byV = new Map(); list.forEach((i, k) => b.polys[i].verts.forEach(v => { if (byV.has(v)) up[find(k)] = find(byV.get(v)); else byV.set(v, k); }));
  const out = new Map(); list.forEach((i, k) => { const r = find(k); if (!out.has(r)) out.set(r, []); out.get(r).push(i); });
  return [...out.values()];
}
// the model with eyes: { bytes, map (each face → the base face it is, -1 for a new one), eyes }
function buildEyes(base, rig, pal) {
  const b = parseBody(base), ident = { bytes: base, map: b.polys.map((_, i) => i), eyes: 0, lay: b.polys.map(() => null), frames: [] };
  const faces = (rig.faces || []).filter(i => b.polys[i]), layers = rig.layers || [], S = rig.size ?? 1;
  if (!faces.length || !layers.length) return ident;
  const B = bodyParts(base), G = B.groups, ng = G.length / 4, NP = b.header.nb_points, W = b.world, pg = b.pointGroup;
  const sub = (a, c) => a.map((v, i) => v - c[i]), add = (a, c) => a.map((v, i) => v + c[i]), mul = (a, k) => a.map(v => v * k);
  const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
  const nrm = a => { const l = Math.hypot(...a) || 1; return mul(a, 1 / l); }, wp = v => [W[v * 3], W[v * 3 + 1], W[v * 3 + 2]];
  const start = []; { let s0 = 0; for (let g = 0; g < ng; g++) { start.push(s0); s0 += G[g * 4 + 2]; } }
  const org = g => { const v = start[g]; return v < NP ? [W[v * 3] - b.local[v * 3], W[v * 3 + 1] - b.local[v * 3 + 1], W[v * 3 + 2] - b.local[v * 3 + 2]] : [0, 0, 0]; };
  let x0 = 1e9, x1 = -1e9; for (let v = 0; v < NP; v++) { x0 = Math.min(x0, W[v * 3]); x1 = Math.max(x1, W[v * 3]); }
  const mid = (x0 + x1) / 2, ex = Math.max(...layers.map(L => Math.abs(L.dx || 0) + L.rx)) * S * 1.15, ey = Math.max(...layers.map(L => Math.abs(L.dy || 0) + L.ry)) * S * 1.15;
  const adds = new Map(), pend = [], frames = [];
  B.polys.forEach((p, i) => { p._i = i; });
  for (const cl of eyeClusters(b, faces)) {
    const inCl = new Set(cl), own = new Set(); cl.forEach(i => b.polys[i].verts.forEach(v => own.add(v)));
    const shared = new Set(); b.polys.forEach((p, i) => { if (!inCl.has(i)) for (const v of p.verts) if (own.has(v)) shared.add(v); });
    const cnt = new Map(); own.forEach(v => cnt.set(pg[v], (cnt.get(pg[v]) || 0) + 1));
    const bone = [...cnt].sort((x, y) => y[1] - x[1])[0][0], pts = [...own], c0 = mul(pts.reduce((a, v) => add(a, wp(v)), [0, 0, 0]), 1 / pts.length);
    let bc = [0, 0, 0], bn = 0; for (let v = start[bone]; v < start[bone] + G[bone * 4 + 2]; v++) { bc = add(bc, wp(v)); bn++; } bc = mul(bc, 1 / Math.max(1, bn));
    // which way it faces: its faces' normals (each turned out of its bone), by area
    const outv = sub(c0, bc); let n = [0, 0, 0];
    for (const i of cl) { const vs = b.polys[i].verts.map(wp); for (let k = 1; k + 1 < vs.length; k++) { const f = cross(sub(vs[k], vs[0]), sub(vs[k + 1], vs[0])); n = add(n, dot(f, outv) < 0 ? mul(f, -1) : f); } }
    if (Math.hypot(...n) < 1e-6) n = outv; n = nrm(n);
    let u = cross([0, 1, 0], n); if (Math.hypot(...u) < 0.3) u = [1, 0, 0]; u = nrm(u); const up = nrm(cross(n, u)); u = nrm(cross(up, n));
    const du = pts.map(v => dot(sub(wp(v), c0), u)), dv = pts.map(v => dot(sub(wp(v), c0), up));
    const cx = (Math.max(...du) + Math.min(...du)) / 2, cy = (Math.max(...dv) + Math.min(...dv)) / 2;
    const rx = Math.max(1, (Math.max(...du) - Math.min(...du)) / 2), ry = Math.max(1, (Math.max(...dv) - Math.min(...dv)) / 2);
    const rim = pts.filter(v => shared.has(v)), rr = rim.length ? rim : pts, depth = rr.reduce((a, v) => a + dot(sub(wp(v), c0), n), 0) / rr.length;
    const c = add(add(c0, add(mul(u, cx), mul(up, cy))), mul(n, depth));
    // the layers float just above the skin round the eye (a face isn't flat: it would clip their rims)
    // (only the skin the eye touches counts: faces sharing its points. A nose further off, inside a big eye's outline on a
    // narrow face, would push the eye out in front of the face)
    const near = new Set(); b.polys.forEach((q, i) => { if (!inCl.has(i) && q.verts.some(v => own.has(v))) q.verts.forEach(v => { if (!own.has(v) && pg[v] === bone) near.add(v); }); });
    let lift = 0; for (const v of near) { const d = sub(wp(v), c); if (Math.hypot(dot(d, u) / (rx * ex), dot(d, up) / (ry * ey)) < 1) lift = Math.max(lift, dot(d, n)); }
    const side = c[0] < mid ? -1 : 1, L0 = layers[0], kx = L0.rx * S * 0.9, ky = L0.ry * S * 0.9, ox0 = (L0.dx || 0) * (L0.mir ? side : 1) * S, oy0 = (L0.dy || 0) * S;
    // the old eye, pressed flat inside the first layer (the skin round it closes in)
    pts.forEach((v, j) => { const x = du[j] - cx, y = dv[j] - cy, ang = Math.atan2(y / ry, x / rx), r = Math.min(1, Math.hypot(x / rx, y / ry)), k = shared.has(v) ? 1 : Math.min(r, 0.9);
      const P = add(c, add(mul(u, rx * (ox0 + kx * k * Math.cos(ang))), mul(up, ry * (oy0 + ky * k * Math.sin(ang))))), o = org(pg[v]);
      for (let a = 0; a < 3; a++) B.points[v * 4 + a] = Math.round(P[a] - o[a]); });
    const q0 = B.polys[cl[0]], col0 = eyeColour(L0.col, pal), hi = q0.words[4] & 0xff00;
    for (const i of cl) { const q = B.polys[i]; q.words[4] = (q.words[4] & 0xff00) | col0; }
    const v0 = pts[0], nl = (v0 < b.header.nb_normals && Math.hypot(b.normalsRaw[v0 * 3], b.normalsRaw[v0 * 3 + 1], b.normalsRaw[v0 * 3 + 2])) || 16384, nw = v0 < b.header.nb_normals ? B.normals[v0 * 4 + 3] : 0;
    const N = [...mul(n, nl).map(Math.round), nw], A = adds.get(bone) || []; adds.set(bone, A); const list = [];
    // this eye, for the runtime (gaze, blinks) and for dragging its layers: its frame, how far its iris may look, its points
    const irs = layers.filter((Ly, li) => eyeRole(Ly, li) === 'iris'), irx = irs.length ? Math.max(...irs.map(Ly => Ly.rx)) : 0, iry = irs.length ? Math.max(...irs.map(Ly => Ly.ry)) : 0;
    const lim = [Math.max(0.06, (L0.rx - irx) * S * 0.9), Math.max(0.06, (L0.ry - iry) * S * 0.9)], eyeI = frames.length;
    frames.push({ bone, c, cL: sub(c, org(bone)), u, up, n, rx, ry, S, side, ox0, oy0, lim, pts: [] });
    layers.forEach((Ly, li) => {
      // in the eye's own units (its half width and height): the layer's middle and rim; a layer above the first stays inside
      // the first unless told not to ("inside": an iris never spills onto the skin), each point pulled in to the first's edge
      // (a preview of the gaze and a blink: rig.look moves the iris layers, rig.blink squashes the eye toward its middle line)
      const role = eyeRole(Ly, li), lk = role === 'iris' && rig.look ? rig.look : null, bl = rig.blink ?? 1, rc = role === 'eye' ? 0 : role === 'iris' ? 1 : 2;
      const seg = Ly.seg || 16, m = Ly.mir ? side : 1, mx = (Ly.dx || 0) * m * S + (lk ? lk[0] * lim[0] : 0), my = (Ly.dy || 0) * S + (lk ? lk[1] * lim[1] : 0), lz = lift + 1 + li;
      const keep = li > 0 && Ly.inside !== false, R0x = L0.rx * S * 0.97, R0y = L0.ry * S * 0.97;
      const at2 = (x, y) => { if (keep) { const ex = (x - ox0) / R0x, ey = (y - oy0) / R0y, r = Math.hypot(ex, ey); if (r > 1) { x = ox0 + ex / r * R0x; y = oy0 + ey / r * R0y; } } if (bl < 1) y = oy0 + (y - oy0) * bl; return add(add(c, add(mul(u, x * rx), mul(up, y * ry))), mul(n, lz)); };
      const ci = A.length; A.push({ p: at2(mx, my), N, e: eyeI, r: rc }); const ring = [];
      for (let i = 0; i < seg; i++) { const t = i / seg * Math.PI * 2; ring.push(A.length); A.push({ p: at2(mx + Ly.rx * S * Math.cos(t), my + Ly.ry * S * Math.sin(t)), N, e: eyeI, r: rc }); }
      const word = hi | eyeColour(Ly.col, pal), type = Ly.lit ? 4 : 0;
      for (let i = 0; i < seg; i++) { const pa = A[ci].p, pb = A[ring[i]].p, pc = A[ring[(i + 1) % seg]].p;
        const w = dot(cross(sub(pb, pa), sub(pc, pa)), n) >= 0 ? [ci, ring[i], ring[(i + 1) % seg]] : [ci, ring[(i + 1) % seg], ring[i]];
        list.push({ type, blk: q0.blk, words: Uint16Array.from([0, 0, 0, 0, word, 0]), _i: -1, _e: eyeI, _l: li, g: bone, refs: w }); }
    });
    pend.push({ at: Math.max(...cl), polys: list });
  }
  // the new points, bone by bone from the last (so earlier bones' numbers hold until their turn)
  const placed = [];   // (each new point's final number, kept as later insertions move it on)
  for (const g of [...adds.keys()].sort((x, y) => y - x)) {
    const A = adds.get(g), k = A.length; let E = 0; for (let x = 0; x <= g; x++) E += G[x * 4 + 2];
    const s0 = E - G[g * 4 + 2], sh = v => v >= E ? v + k : v, o = org(g), w4 = B.points[s0 * 4 + 3] || 0;
    for (const a of placed) a.fin = sh(a.fin); A.forEach((a, i) => { a.fin = E + i; }); placed.push(...A);
    const P2 = new Int16Array(B.points.length + k * 4); P2.set(B.points.subarray(0, E * 4));
    A.forEach((a, i) => P2.set([Math.round(a.p[0] - o[0]), Math.round(a.p[1] - o[1]), Math.round(a.p[2] - o[2]), w4], (E + i) * 4)); P2.set(B.points.subarray(E * 4), (E + k) * 4); B.points = P2;
    if (E * 4 <= B.normals.length) {   // a normal for each (each bone turns its own run of normals: the run holding E takes them)
      const N2 = new Int16Array(B.normals.length + k * 4); N2.set(B.normals.subarray(0, E * 4)); A.forEach((a, i) => N2.set(a.N, (E + i) * 4)); N2.set(B.normals.subarray(E * 4), (E + k) * 4); B.normals = N2;
      let acc = 0; for (let x = 0; x < ng; x++) { const nn = G[x * 4 + 3]; if (E <= acc + nn || x === ng - 1) { G[x * 4 + 3] = nn + k; break; } acc += nn; }
    }
    G[g * 4 + 2] += k; for (let x = 1; x < ng; x++) G[x * 4 + 1] = sh(G[x * 4 + 1]);
    const done = pend.flatMap(e => e.polys.filter(p => !p.refs));
    for (const p of [...B.polys, ...done]) { const nv = (p.type & 0x8000) ? 4 : 3; for (let i = 0; i < nv; i++) p.words[i] = sh(p.words[i]); if (FLAT_TYPES.has(p.type & 0xff) && p.words.length > 5) p.words[5] = sh(p.words[5]); }
    for (let i = 0; i < B.lines.length; i += 4) { B.lines[i + 2] = sh(B.lines[i + 2]); B.lines[i + 3] = sh(B.lines[i + 3]); }
    for (let i = 0; i < B.spheres.length; i += 4) B.spheres[i + 2] = sh(B.spheres[i + 2]);
    for (const e of pend) for (const p of e.polys) if (p.refs && p.g === g) { p.refs.forEach((r, i) => { p.words[i] = E + r; }); delete p.refs; }
  }
  for (const e of pend.slice().sort((x, y) => y.at - x.at)) B.polys.splice(e.at + 1, 0, ...e.polys);   // each eye's layers drawn right after its faces
  const map = B.polys.map(p => p._i), lay = B.polys.map(p => p._i >= 0 ? null : [p._e, p._l]); for (const p of B.polys) { delete p._i; delete p._e; delete p._l; delete p.g; }
  for (const a of placed) frames[a.e].pts.push([a.fin, a.r]);
  return { bytes: encodeBody(B), map, eyes: pend.length, lay, frames };
}
// a guess at its eyes: a pair of small patches of one colour, mirrored left and right; patches touching them that pair up
// too join in (the white round an iris); the highest such group
function findEyeFaces(b) {
  const W = b.world, np = b.header.nb_points; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let v = 0; v < np; v++) { x0 = Math.min(x0, W[v * 3]); x1 = Math.max(x1, W[v * 3]); y0 = Math.min(y0, W[v * 3 + 1]); y1 = Math.max(y1, W[v * 3 + 1]); }
  const mid = (x0 + x1) / 2, H = Math.max(1, y1 - y0), tol = Math.max(4, H * 0.012);
  const byCol = new Map(); b.polys.forEach((p, i) => { const c = p.color & 255; if (!byCol.has(c)) byCol.set(c, []); byCol.get(c).push(i); });
  const patches = [];
  for (const [col, list] of byCol) for (const cl of eyeClusters(b, list)) {
    if (cl.length > 16) continue; const vs = new Set(); cl.forEach(i => b.polys[i].verts.forEach(v => vs.add(v)));
    const c = [0, 1, 2].map(a => [...vs].reduce((t, v) => t + W[v * 3 + a], 0) / vs.size), ext = Math.max(...[...vs].map(v => Math.hypot(W[v * 3] - c[0], W[v * 3 + 1] - c[1])));
    if (ext <= H * 0.08) patches.push({ col, cl, vs, c });
  }
  const pairs = [];
  for (let i = 0; i < patches.length; i++) for (let j = i + 1; j < patches.length; j++) { const p = patches[i], q = patches[j];
    if (p.col === q.col && Math.abs(p.c[0] - mid) > tol * 2 && Math.abs(p.c[0] - mid + q.c[0] - mid) < tol && Math.abs(p.c[1] - q.c[1]) < tol && Math.abs(p.c[2] - q.c[2]) < tol) pairs.push([p, q]); }
  const touch = (A, C) => { for (const v of A.vs) if (C.vs.has(v)) return true; return false; }, groups = [];
  for (const pr of pairs) { const g = groups.find(gr => gr.some(([a, c]) => touch(a, pr[0]) || touch(a, pr[1]) || touch(c, pr[0]) || touch(c, pr[1]))); if (g) g.push(pr); else groups.push([pr]); }
  if (!groups.length) return [];
  groups.sort((a, c) => Math.max(...c.map(([p]) => p.c[1])) - Math.max(...a.map(([p]) => p.c[1])));
  return groups[0].flatMap(([p, q]) => [...p.cl, ...q.cl]);
}
// the same faces on the other side
function mirrorEyeFaces(b, faces) {
  const W = b.world, np = b.header.nb_points; let x0 = 1e9, x1 = -1e9; for (let v = 0; v < np; v++) { x0 = Math.min(x0, W[v * 3]); x1 = Math.max(x1, W[v * 3]); }
  const mid = (x0 + x1) / 2, cen = p => [0, 1, 2].map(a => p.verts.reduce((t, v) => t + W[v * 3 + a], 0) / p.verts.length), out = new Set(faces);
  for (const i of faces) { const p = b.polys[i], c = cen(p), want = [2 * mid - c[0], c[1], c[2]]; let best = -1, bd = 3;
    b.polys.forEach((q, j) => { if (q.verts.length !== p.verts.length) return; const d = Math.hypot(...cen(q).map((x, a) => x - want[a])); if (d < bd) { bd = d; best = j; } });
    if (best >= 0) out.add(best); }
  return [...out];
}
// keeping them: each model's eyes, and the styles you saved
const eyeEd = { key: null, seen: null, base: null, bb: null, faces: new Set(), layers: [], size: 1, style: '', from: '', act: 0, show: true, view: null, inv: null, applied: false, stale: false, raf: 0, last: null, look: null, blink: 1, live: false };
function eyeHash(u8) { let h = 0x811c9dc5; for (let i = 0; i < u8.length; i++) { h ^= u8[i]; h = Math.imul(h, 0x01000193); } return u8.length + ':' + (h >>> 0).toString(16); }
function u8b64(u8) { let s2 = ''; for (let i = 0; i < u8.length; i += 0x8000) s2 += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s2); }
function b64u8(t) { const s2 = atob(t), u = new Uint8Array(s2.length); for (let i = 0; i < s2.length; i++) u[i] = s2.charCodeAt(i); return u; }
function eyeRigs() { try { return JSON.parse(localStorage.getItem('lba2.eyeRigs') || '{}') || {}; } catch { return {}; } }
function saveEyeRigs(R) { try { localStorage.setItem('lba2.eyeRigs', JSON.stringify(R)); } catch { status('Could not keep the eyes (storage is full?)', true); } }
function eyeSaved() { try { return JSON.parse(localStorage.getItem('lba2.eyeStyles') || '{}') || {}; } catch { return {}; } }
function eyeStyleList() { const sv = eyeSaved(); return [...Object.keys(EYE_STYLES).map(n => [n, EYE_STYLES[n], false]), ...Object.keys(sv).map(n => [n, sv[n], true])]; }
const eyeRig = () => ({ faces: [...eyeEd.faces], layers: eyeEd.layers, size: eyeEd.size, look: eyeEd.look, blink: eyeEd.blink });
const eyeClone = L => JSON.parse(JSON.stringify(L));
// the Eyes tool on the shown model: its eyes as they were made (to change them), or its old eyes to pick
function eyeOpen() {
  const it = editedItem(); if (!it || !it.isBody) return;
  const key = modelKey(it), cur = hqrEntryData(it.entry), h = eyeHash(cur), r = eyeRigs()[key];
  Object.assign(eyeEd, { key, seen: h, stale: false, applied: false, act: 0 });
  const st = r ? { layers: r.layers, size: r.size, style: r.style } : eyeEd.last || { ...EYE_STYLES['Cute oval'], style: 'Cute oval' };
  if (r && r.out === h) { eyeEd.base = b64u8(r.base); eyeEd.faces = new Set(r.faces); eyeEd.applied = true; }
  else if (r && eyeHash(b64u8(r.base)) === h) { eyeEd.base = cur; eyeEd.faces = new Set(r.faces); }   // its eyes were undone
  else { eyeEd.base = cur; eyeEd.faces = new Set(); eyeEd.stale = !!r; }
  eyeEd.bb = parseBody(eyeEd.base); eyeEd.layers = eyeClone(st.layers); eyeEd.size = st.size ?? 1; eyeEd.style = st.style || ''; eyeEd.from = (r && r.from) || st.from || eyeEd.style;
  eyePreview(); eyeUi(true);
}
function eyePreview() {
  if (!modelEdit.on || modelEdit.tool !== 'eyes' || state.mode !== 'body' || !eyeEd.base) return;
  let r; try { r = buildEyes(eyeEd.base, eyeEd.show ? eyeRig() : { faces: [], layers: [] }, state.palette); } catch (e) { status('Eyes: ' + e.message, true); r = buildEyes(eyeEd.base, { faces: [], layers: [] }, state.palette); }
  eyeEd.view = r; eyeEd.inv = new Map(); r.map.forEach((bi, vi) => { if (bi >= 0) eyeEd.inv.set(bi, vi); });
  state.body = parseBody(r.bytes); showBody(state.body, true); showInfo();
  modelEdit.hover = null; updateModelOverlay();
}
function eyeQueue() { if (eyeEd.raf) return; eyeEd.raf = requestAnimationFrame(() => { eyeEd.raf = 0; eyePreview(); }); }
function eyeChanged() { const sel = opt('mpEyeStyle'); if (sel.value) { if (!sel.querySelector('option[value=""]')) sel.insertAdjacentHTML('afterbegin', `<option value="">${eyeEd.from ? `(changed from ${eyeEd.from.replace(/</g, '&lt;')})` : '(your own)'}</option>`); sel.value = ''; opt('mpEyeDel').disabled = true; }
  eyeEd.style = ''; eyeEd.last = { layers: eyeClone(eyeEd.layers), size: eyeEd.size, style: '', from: eyeEd.from }; eyeQueue(); }
function eyeClick(hit, e) {
  if (hit.poly === undefined || !eyeEd.bb) return;
  const bi = eyeEd.view ? eyeEd.view.map[hit.poly] : hit.poly;
  if (bi === undefined || bi < 0) { status('That is one of the new eyes. Untick Preview to see and pick the faces under them.'); return; }
  const b = eyeEd.bb; let set = [bi];
  if (e.altKey) { const col = b.polys[bi].color & 255; set = eyeClusters(b, b.polys.map((_, i) => i).filter(i => (b.polys[i].color & 255) === col)).find(cl => cl.includes(bi)) || [bi]; }
  const allIn = set.every(i => eyeEd.faces.has(i)); for (const i of set) { if (allIn) eyeEd.faces.delete(i); else eyeEd.faces.add(i); }
  eyePreview(); eyeUi();
}
function eyeApply() {
  const it = editedItem(); if (!it || !eyeEd.base) return;
  if (!eyeEd.faces.size) { status('Pick the faces of its old eyes first: click them, or Find eyes.', true); return; }
  let r; try { r = buildEyes(eyeEd.base, { faces: [...eyeEd.faces], layers: eyeEd.layers, size: eyeEd.size }, state.palette); } catch (e) { status('Eyes: ' + e.message, true); return; }   // (as they rest: no gaze, open)
  const R = eyeRigs(), h = eyeHash(r.bytes);
  R[modelKey(it)] = { base: u8b64(eyeEd.base), faces: [...eyeEd.faces], layers: eyeClone(eyeEd.layers), size: eyeEd.size, style: eyeEd.style, from: eyeEd.from || '', out: h }; saveEyeRigs(R);
  Object.assign(eyeEd, { seen: h, applied: true, stale: false });
  commitModel(`eyes: ${r.eyes} made${eyeEd.style ? ` (${eyeEd.style})` : ''}`, r.bytes);
}
function eyeRemove() {
  const it = editedItem(), R = eyeRigs(), key = it && modelKey(it), r = key && R[key]; if (!r || !eyeEd.applied) return;
  const base = b64u8(r.base); delete R[key]; saveEyeRigs(R);
  Object.assign(eyeEd, { seen: eyeHash(base), applied: false, base, bb: parseBody(base) });
  commitModel('took its eyes off', base);
}
function eyeUi(full) {
  if (!opt('mpEyes') || !eyeEd.bb) return;
  const n = eyeEd.faces.size, cl = n ? eyeClusters(eyeEd.bb, [...eyeEd.faces]).length : 0;
  opt('mpEyeInfo').textContent = n ? `${cl} eye${cl === 1 ? '' : 's'} from ${n} face${n === 1 ? '' : 's'}${eyeEd.applied ? ' · applied' : ' · not applied yet'}` : 'Pick the faces of its old eyes: click them on the model, or Find eyes.';
  opt('mpEyeStale').hidden = !eyeEd.stale; opt('mpEyeRemove').disabled = !eyeEd.applied; opt('mpEyeShow').checked = eyeEd.show;
  opt('mpEyeSize').value = Math.round(eyeEd.size * 100); opt('mpEyeSizeV').textContent = Math.round(eyeEd.size * 100) + '%';
  const pal = state.palette, rgb = c => { const i = eyeColour(c, pal); return `rgb(${pal[i * 3]},${pal[i * 3 + 1]},${pal[i * 3 + 2]})`; };
  if (full) {
    const sel = opt('mpEyeStyle'), list = eyeStyleList();
    sel.innerHTML = (eyeEd.style ? '' : `<option value="">${eyeEd.from ? `(changed from ${eyeEd.from.replace(/</g, '&lt;')})` : '(your own)'}</option>`) + list.map(([nm, , mine]) => `<option value="${nm.replace(/"/g, '&quot;')}">${nm.replace(/</g, '&lt;')}${mine ? ' (saved)' : ''}</option>`).join('');
    sel.value = eyeEd.style; opt('mpEyeDel').disabled = !eyeSaved()[eyeEd.style || eyeEd.from]; opt('mpEyeSave').textContent = eyeSaved()[eyeEd.from] ? `Save to ${eyeEd.from.length > 12 ? eyeEd.from.slice(0, 11) + '…' : eyeEd.from}` : 'Save';
    opt('mpEyeAnimLook').checked = eyeAnimCfg.look; opt('mpEyeAnimBlink').checked = eyeAnimCfg.blink; opt('mpEyeAnimMouse').checked = eyeAnimCfg.mouse; opt('mpEyeAnimThings').checked = eyeAnimCfg.things; eyeLookDot();
    const nm = c => c === 'white' || c === 'black' || c === 'iris' ? c : Array.isArray(c) ? 'colour ' + eyeColour(c, pal) : 'colour ' + (c & 255);
    opt('mpEyeLayers').innerHTML = eyeEd.layers.map((L, i) => `<div class="ey${i === eyeEd.act ? ' on' : ''}" data-i="${i}">
      <div class="row" style="flex-wrap:nowrap"><span class="sw" style="background:${rgb(L.col)}"></span><b style="font-size:11px">${i + 1}</b><span class="hint" style="flex:1; white-space:nowrap; overflow:hidden">${nm(L.col)}</span><select data-k="role" title="Its part: the eye (the white), the iris (moves as they look), a light (stays put)" style="padding:0 2px">${['eye', 'iris', 'light'].map(r => `<option${eyeRole(L, i) === r ? ' selected' : ''}>${r}</option>`).join('')}</select><button data-a="up" title="Further back"${i ? '' : ' disabled'}>↓</button><button data-a="down" title="Further front"${i < eyeEd.layers.length - 1 ? '' : ' disabled'}>↑</button><button data-a="del" title="Take this layer off">✕</button></div>
      <div class="row" style="gap:8px"><label title="It takes the light (gouraud)"><input type="checkbox" data-k="lit"${L.lit ? ' checked' : ''}>shaded</label><label title="Its sideways offset flips on the other eye"><input type="checkbox" data-k="mir"${L.mir ? ' checked' : ''}>mirror</label>${i ? `<label title="It stays inside the first layer (an iris never spills over the white onto the skin)"><input type="checkbox" data-k="inside"${L.inside !== false ? ' checked' : ''}>inside</label>` : ''}</div>
      <div class="sl"><span>w</span><input type="range" data-k="rx" min="3" max="160" value="${Math.round(L.rx * 100)}"><span>h</span><input type="range" data-k="ry" min="3" max="160" value="${Math.round(L.ry * 100)}"><span>x</span><input type="range" data-k="dx" min="-100" max="100" value="${Math.round((L.dx || 0) * 100)}"><span>y</span><input type="range" data-k="dy" min="-100" max="100" value="${Math.round((L.dy || 0) * 100)}"></div></div>`).join('');
  }
  const grid = opt('mpEyePal');
  if (grid.dataset.src !== state.paletteSource) { grid.dataset.src = state.paletteSource; grid.innerHTML = Array.from({ length: 256 }, (_, i) => `<span data-c="${i}" title="${i}" style="background:rgb(${pal[i * 3]},${pal[i * 3 + 1]},${pal[i * 3 + 2]})"></span>`).join(''); }
  const L = eyeEd.layers[eyeEd.act], ci = L ? eyeColour(L.col, pal) : -1;
  grid.querySelectorAll('span').forEach(el => el.classList.toggle('on', +el.dataset.c === ci));
  opt('mpEyePalHint').textContent = L ? `Colour of layer ${eyeEd.act + 1} (click a layer to choose it):` : 'Add a layer to colour it.';
}
opt('mpEyeLayers').addEventListener('input', e => { const k = e.target.dataset.k, row = e.target.closest('.ey'); if (!k || !row || e.target.type !== 'range') return; eyeEd.layers[+row.dataset.i][k] = +e.target.value / 100; eyeChanged(); });
opt('mpEyeLayers').addEventListener('change', e => { const k = e.target.dataset.k, row = e.target.closest('.ey'); if (k === 'role' && row) { eyeEd.layers[+row.dataset.i].role = e.target.value; eyeChanged(); return; } if (!k || !row || e.target.type !== 'checkbox') return; eyeEd.layers[+row.dataset.i][k] = e.target.checked; eyeChanged(); });
opt('mpEyeLayers').addEventListener('click', e => {
  const row = e.target.closest('.ey'); if (!row) return; const i = +row.dataset.i, a = e.target.dataset && e.target.dataset.a, Ls = eyeEd.layers;
  if (a === 'del') { Ls.splice(i, 1); eyeEd.act = Math.min(eyeEd.act, Ls.length - 1); eyeChanged(); }
  else if (a === 'up' && i > 0) { [Ls[i - 1], Ls[i]] = [Ls[i], Ls[i - 1]]; eyeEd.act = i - 1; eyeChanged(); }
  else if (a === 'down' && i < Ls.length - 1) { [Ls[i + 1], Ls[i]] = [Ls[i], Ls[i + 1]]; eyeEd.act = i + 1; eyeChanged(); }
  else if (!a && !/^(INPUT|SELECT|OPTION|LABEL)$/.test(e.target.tagName)) { if (eyeEd.act === i) return; eyeEd.act = i; }
  else return;
  eyeUi(true);
});
opt('mpEyePal').addEventListener('click', e => { const c = e.target.dataset.c, L = eyeEd.layers[eyeEd.act]; if (c === undefined || !L) return; L.col = +c; eyeChanged(); eyeUi(true); });
opt('mpEyeSize').addEventListener('input', e => { eyeEd.size = +e.target.value / 100; opt('mpEyeSizeV').textContent = e.target.value + '%'; eyeChanged(); });
opt('mpEyeStyle').addEventListener('change', e => { const st = eyeStyleList().find(([n]) => n === e.target.value); if (!st) return; eyeEd.layers = eyeClone(st[1].layers); eyeEd.size = st[1].size ?? 1; eyeEd.style = st[0]; eyeEd.from = st[0]; eyeEd.act = 0; eyeEd.last = { layers: eyeClone(eyeEd.layers), size: eyeEd.size, style: eyeEd.style }; eyePreview(); eyeUi(true); });
opt('mpEyeAdd').addEventListener('click', () => { eyeEd.layers.push({ rx: 0.16, ry: 0.18, dx: -0.2, dy: 0.3, col: 'white', seg: 10 }); eyeEd.act = eyeEd.layers.length - 1; eyeChanged(); eyeUi(true); });
function eyeSavePreset(nm) {
  const sv = eyeSaved(); if (!nm) { let k = 1; while (sv['My eyes ' + k]) k++; nm = 'My eyes ' + k; }
  if (EYE_STYLES[nm]) { status(`"${nm}" is one of the built-in presets: give yours another name.`, true); return; }
  const had = !!sv[nm]; sv[nm] = { layers: eyeClone(eyeEd.layers), size: eyeEd.size }; try { localStorage.setItem('lba2.eyeStyles', JSON.stringify(sv)); } catch { }
  eyeEd.style = eyeEd.from = nm; opt('mpEyeName').value = ''; eyeUi(true); status(`${had ? 'Updated' : 'Saved'} the eye preset "${nm}": pick it from the list on any character.`);
}
opt('mpEyeSave').addEventListener('click', () => eyeSavePreset(eyeSaved()[eyeEd.from] ? eyeEd.from : opt('mpEyeName').value.trim()));
opt('mpEyeSaveAs').addEventListener('click', () => { const nm = opt('mpEyeName').value.trim(); if (nm && eyeSaved()[nm]) { status(`There is a preset "${nm}" already: Save (with it picked) updates it, or give another name.`, true); return; } eyeSavePreset(nm); });
opt('mpEyeDel').addEventListener('click', () => { const sv = eyeSaved(), nm = sv[eyeEd.style] ? eyeEd.style : eyeEd.from; if (!sv[nm]) return; if (eyeEd.from === nm) eyeEd.from = ''; delete sv[nm]; try { localStorage.setItem('lba2.eyeStyles', JSON.stringify(sv)); } catch { } eyeEd.style = ''; eyeUi(true); status(`Forgot the eye preset "${nm}".`); });
opt('mpEyeFind').addEventListener('click', () => { if (!eyeEd.bb) return; const f = findEyeFaces(eyeEd.bb); if (!f.length) { status('Found no pair of eyes: click the faces of its eyes instead.', true); return; } eyeEd.faces = new Set(f); eyePreview(); eyeUi(); status(`Found ${eyeClusters(eyeEd.bb, f).length} eyes (${f.length} faces). Untick Preview to check the faces.`); });
opt('mpEyeMirror').addEventListener('click', () => { if (!eyeEd.bb || !eyeEd.faces.size) return; eyeEd.faces = new Set(mirrorEyeFaces(eyeEd.bb, [...eyeEd.faces])); eyePreview(); eyeUi(); });
opt('mpEyeClear').addEventListener('click', () => { eyeEd.faces = new Set(); eyePreview(); eyeUi(); });
opt('mpEyeShow').addEventListener('change', e => { eyeEd.show = e.target.checked; eyePreview(); });

// the layer of the new eyes under the pointer (Eyes tool, Preview on): which eye, which layer
function eyeLayerAt(e) {
  if (state.mode !== 'body' || !modelEdit.on || modelEdit.tool !== 'eyes' || !eyeEd.show || !eyeEd.view || !eyeEd.view.lay || !layers.mesh) return null;
  const hit = modelHit(e); if (!hit || hit.poly === undefined) return null;
  const L = eyeEd.view.lay[hit.poly]; return L ? { eye: L[0], layer: L[1] } : null;
}
// where the pointer's ray meets an eye's face, in that eye's units (its half width, half height)
function eyePlanePoint(e, F) {
  const r = renderer.domElement.getBoundingClientRect(); pickNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  modelPick.setFromCamera(pickNdc, camera); const ray = modelPick.ray.clone().applyMatrix4(new THREE.Matrix4().copy(layers.mesh.matrixWorld).invert());
  const n = new THREE.Vector3(...F.n), c = new THREE.Vector3(...F.c), den = ray.direction.dot(n); if (Math.abs(den) < 1e-6) return null;
  const p = ray.origin.clone().addScaledVector(ray.direction, c.clone().sub(ray.origin).dot(n) / den).sub(c);
  return [p.dot(new THREE.Vector3(...F.u)) / F.rx, p.dot(new THREE.Vector3(...F.up)) / F.ry];
}
let eyeDrag = null;
renderer.domElement.addEventListener('pointerdown', e => {
  if (e.button !== 0) return; const at = eyeLayerAt(e); if (!at) return;
  const F = eyeEd.view.frames[at.eye], g = F && eyePlanePoint(e, F); if (!g) return;
  const Ly = eyeEd.layers[at.layer], role = eyeRole(Ly, at.layer), group = role === 'iris' && !e.altKey ? eyeEd.layers.map((x, i) => i).filter(i => eyeRole(eyeEd.layers[i], i) === 'iris') : [at.layer];
  eyeDrag = { F, g, S: F.S, side: F.side, start: group.map(i => [i, eyeEd.layers[i].dx || 0, eyeEd.layers[i].dy || 0]) };
  eyeEd.act = at.layer; modelDown = null; controls.enabled = false; renderer.domElement.setPointerCapture(e.pointerId); renderer.domElement.style.cursor = 'grabbing'; eyeUi(true);
});
renderer.domElement.addEventListener('pointermove', e => {
  if (!eyeDrag) { if (modelEdit.on && modelEdit.tool === 'eyes' && state.mode === 'body') renderer.domElement.style.cursor = eyeLayerAt(e) ? 'grab' : ''; return; }
  const q = eyePlanePoint(e, eyeDrag.F); if (!q) return; const D = eyeDrag;
  for (const [i, dx0, dy0] of D.start) { const Ly = eyeEd.layers[i], m = Ly.mir ? D.side : 1;
    Ly.dx = Math.round(Math.max(-1.6, Math.min(1.6, dx0 + (q[0] - D.g[0]) / (D.S * m))) * 100) / 100; Ly.dy = Math.round(Math.max(-1.6, Math.min(1.6, dy0 + (q[1] - D.g[1]) / D.S)) * 100) / 100;
    const row = opt('mpEyeLayers').querySelector(`.ey[data-i="${i}"]`); if (row) { row.querySelector('input[data-k="dx"]').value = Math.round(Ly.dx * 100); row.querySelector('input[data-k="dy"]').value = Math.round(Ly.dy * 100); } }
  eyeChanged();
});
const eyeDragEnd = () => { if (!eyeDrag) return; eyeDrag = null; controls.enabled = true; renderer.domElement.style.cursor = ''; eyeUi(true); };
renderer.domElement.addEventListener('pointerup', eyeDragEnd); renderer.domElement.addEventListener('pointercancel', eyeDragEnd);
renderer.domElement.addEventListener('wheel', e => {
  const at = eyeLayerAt(e); if (!at) return; e.preventDefault(); e.stopImmediatePropagation();
  const Ly = eyeEd.layers[at.layer], k = e.deltaY < 0 ? 1.06 : 1 / 1.06;
  if (!e.altKey) Ly.ry = Math.round(Math.max(0.03, Math.min(1.8, Ly.ry * k)) * 1000) / 1000;
  if (!e.shiftKey) Ly.rx = Math.round(Math.max(0.03, Math.min(1.8, Ly.rx * k)) * 1000) / 1000;
  eyeEd.act = at.layer; eyeChanged(); eyeUi(true);
}, { capture: true, passive: false });
// the look pad, a blink, and "live": the preview looking about and blinking as the game will
function eyeLookDot() { const d = opt('mpEyeLookDot'), L = eyeEd.look || [0, 0]; if (d) { d.style.left = (50 + L[0] * 50) + '%'; d.style.top = (50 - L[1] * 50) + '%'; } }
{ const pad = opt('mpEyeLook'); let down = false;
  const set = e => { const r = pad.getBoundingClientRect(); eyeEd.look = [Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)), Math.max(-1, Math.min(1, 1 - ((e.clientY - r.top) / r.height) * 2))]; eyeLookDot(); eyeQueue(); };
  pad.addEventListener('pointerdown', e => { down = true; pad.setPointerCapture(e.pointerId); set(e); });
  pad.addEventListener('pointermove', e => { if (down) set(e); });
  pad.addEventListener('pointerup', () => { down = false; });
  pad.addEventListener('dblclick', () => { eyeEd.look = null; eyeLookDot(); eyeQueue(); }); }
opt('mpEyeBlink').addEventListener('click', () => { const t0 = performance.now(); const f = () => { const t = performance.now() - t0; eyeEd.blink = t < 160 ? 1 - 0.92 * Math.sin(t / 160 * Math.PI) : 1; eyePreview(); if (t < 160) requestAnimationFrame(f); }; f(); });
opt('mpEyeLive').addEventListener('change', e => {
  eyeEd.live = e.target.checked; if (!eyeEd.live) { eyeEd.look = null; eyeEd.blink = 1; eyeLookDot(); eyePreview(); return; }
  const st = {}; let last = 0; const f = now => { if (!eyeEd.live || modelEdit.tool !== 'eyes' || !modelEdit.on) { eyeEd.live = false; opt('mpEyeLive').checked = false; return; }
    if (now - last > 33) { last = now; eyeTick(st, now); eyeEd.look = [st.gx, st.gy]; eyeEd.blink = st.b; eyeLookDot(); eyePreview(); } requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
opt('mpEyeAnimLook').addEventListener('change', e => { eyeAnimCfg.look = e.target.checked; saveEyeAnim(); });
opt('mpEyeAnimBlink').addEventListener('change', e => { eyeAnimCfg.blink = e.target.checked; saveEyeAnim(); });
opt('mpEyeAnimMouse').addEventListener('change', e => { eyeAnimCfg.mouse = e.target.checked; saveEyeAnim(); });
opt('mpEyeAnimThings').addEventListener('change', e => { eyeAnimCfg.things = e.target.checked; saveEyeAnim(); });
opt('mpEyeApply').addEventListener('click', eyeApply);
opt('mpEyeRemove').addEventListener('click', eyeRemove);
opt('mpEyeBack').addEventListener('click', () => { const it = editedItem(), r = it && eyeRigs()[modelKey(it)]; if (!r) return; eyeEd.base = b64u8(r.base); eyeEd.bb = parseBody(eyeEd.base); eyeEd.faces = new Set(r.faces); eyeEd.layers = eyeClone(r.layers); eyeEd.size = r.size ?? 1; eyeEd.style = r.style || ''; eyeEd.stale = false; eyePreview(); eyeUi(true); status('Back to the model as it was before its eyes: Apply makes them again (the later changes are lost).'); });

// the footstep sounds the island's ground uses (with how many triangles), and which is sand: 12, the beaches' sound
const SAND_SOUND = 12;
function sandSoundsOf(isle) {
  const P = isle.parsed; let used = 0; const n = new Array(16).fill(0), acc = Array.from({ length: 16 }, () => [0, 0, 0]);
  const pal = isle.colours && isle.colours.pal, gt = P.ground;
  for (const sec of P.sections) { const g = sec.grd, txd = sec.txd; for (let i = 0; i < g.length; i++) { const w = g[i]; if (!((w >>> 4) & 3) && !((w >>> 6) & 3)) continue; const sp = (w >>> 8) & 15; used |= 1 << sp; n[sp]++;
    if (!pal) continue; let c = (w & 15) * 16 + 14;
    if (((w >>> 4) & 3) && gt && txd) { const t = (w >>> 19) * 6; let u = 0, v = 0; for (let j = 0; j < 3; j++) { u += (txd[t + j * 2] || 0) / 768; v += (txd[t + j * 2 + 1] || 0) / 768; } const ci = gt[(Math.floor(v) & 255) * 256 + (Math.floor(u) & 255)]; if (ci) c = ci; }
    acc[sp][0] += pal[c * 3]; acc[sp][1] += pal[c * 3 + 1]; acc[sp][2] += pal[c * 3 + 2]; } }
  const look = acc.map((a, k) => n[k] ? a.map(v => Math.round(v / n[k])) : null);
  return { used, auto: used & (1 << SAND_SOUND), n, look };
}
const dirtMask = () => { const isle = state.isleShown, m = isle && sandCfg.dirtSounds[isle.name]; return (typeof m === 'number' ? m : 1 << DIRT_SOUND) & trail.used; };
// a guess at what a sound's ground is, from its colour
const soundName = c => { if (!c) return ''; const [r, g, b] = c, sum = r + g + b;
  if (g > r + 6 && g > b) return 'grass'; if (r >= g && g > b + 25 && sum > 420) return 'sand'; if (r > g + 15 && g >= b - 5) return 'earth';
  if (Math.abs(r - g) < 18 && Math.abs(g - b) < 22) return b > r + 6 ? 'wet stone' : 'rock / stone'; return 'mixed'; };
const soundBtn = (k, on, what, extra = '') => { const c = trail.look && trail.look[k], nm = soundName(c), N = trail.count || [];
  return `<button data-bank="${k}" title="Footstep sound ${k}${nm ? ` — looks like ${nm}` : ''}${extra}: ${N[k] || 0} triangles${on ? ' · ' + what : ''}. Hover to see it lit up on the island; click to switch it" style="min-width:24px;padding:0 4px;${c ? `border-bottom:3px solid rgb(${c.join(',')});` : ''}${on ? 'border-color:var(--accent);color:#ffd98a' : 'opacity:0.6'}">${k}</button>`; };
const sandMask = () => { const isle = state.isleShown, m = isle && sandCfg.sounds[isle.name]; return (typeof m === 'number' ? m : trail.auto) & trail.used; };
function trailClear() { trail.data.fill(0); trail.any = false; trail.walk.clear(); trail.tex.needsUpdate = true; }
// the map follows him: moved by whole pixels so he stays in its middle half
function trailFollow(x, z) {
  const T = trail, N = T.N, res = T.span / N, cx = x - T.ox - T.span / 2, cz = z - T.oz - T.span / 2;
  if (Math.abs(cx) < T.span / 4 && Math.abs(cz) < T.span / 4 && T.placed) return;
  const nx = Math.floor((x - T.span / 2) / res) * res, nz = Math.floor((z - T.span / 2) / res) * res;
  if (T.placed && T.any) {
    const dx = Math.round((nx - T.ox) / res), dz = Math.round((nz - T.oz) / res), old = T.data.slice(); T.data.fill(0);
    if (Math.abs(dx) < N && Math.abs(dz) < N) for (let j = 0; j < N; j++) { const sj = j + dz; if (sj < 0 || sj >= N) continue; for (let i = 0; i < N; i++) { const si = i + dx; if (si >= 0 && si < N) T.data[j * N + i] = old[sj * N + si]; } }
    T.dirty = true;
  }
  T.ox = nx; T.oz = nz; T.placed = true; sandU.uTrailRect.value.set(T.ox, T.oz, T.span, res);
}
// a footprint at x, z, heading ang (radians, 0 = +z), of someone h tall; side ±1 (left or right foot)
function trailStamp(x, z, ang, h) {
  const T = trail, N = T.N, res = T.span / N, px = (x - T.ox) / res, pz = (z - T.oz) / res;
  const L = h * 0.085 / res, W = h * 0.034 / res, fx = Math.sin(ang), fz = Math.cos(ang), R = Math.ceil(L) + 2;
  for (let j = Math.floor(pz) - R; j <= Math.ceil(pz) + R; j++) { if (j < 0 || j >= N) continue;
    for (let i = Math.floor(px) - R; i <= Math.ceil(px) + R; i++) { if (i < 0 || i >= N) continue;
      const dx = i + 0.5 - px, dz = j + 0.5 - pz, u = (dx * fx + dz * fz) / L, v = (dx * fz - dz * fx) / (W * (0.78 + 0.22 * Math.max(-1, Math.min(1, u))));
      const q = 1 - (u * u + v * v); if (q <= 0) continue;
      const t = Math.min(1, q / 0.6), val = Math.round(255 * t * t * (3 - 2 * t)), k = j * N + i; if (val > T.data[k]) T.data[k] = val; } }
  T.any = true; T.dirty = true;
}
// in Play: Twinsen and everyone walking leave prints on the sand, a step at a time (left, right), where their feet are on it
function sandFrame(now) {
  const isle = state.isleShown, U = sandU;
  if (state.mode !== 'isle' || !isle || !isle.parsed || enhU.uEnh.value !== 1) { U.uSandOn.value = 0; U.uDirtMask.value = 0; return; }
  if (trail.isle !== isle) { trail.isle = isle; const k = sandSoundsOf(isle); trail.used = k.used; trail.auto = k.auto; trail.count = k.n; trail.look = k.look; trail.placed = false; trailClear(); sandSyncUi(); }
  U.uSandMask.value = sandCfg.on ? sandMask() : 0; U.uSandOn.value = U.uSandMask.value ? 1 : 0;
  U.uDirtMask.value = sandCfg.dirtOn ? dirtMask() : 0; U.uDirt.value = sandCfg.dirt; U.uDirtPeb.value = sandCfg.pebbles; U.uDirtSize.value = sandCfg.clod || 55;
  U.uSandGrain.value = sandCfg.grain; U.uSandRipSize.value = sandCfg.ripSize || 1; U.uSandGrainSize.value = sandCfg.grainSize || 10; U.uSandSpeck.value = sandCfg.speck ?? 0.6; U.uSandRipPix.value = sandCfg.ripPix ? 1 : 0; U.uSandRipple.value = sandCfg.ripple; U.uSandSpark.value = sandCfg.sparkle; U.uSandPrint.value = sandCfg.print;
  if (!U.uSandOn.value && !U.uDirtMask.value) return;
  const P = isle.parsed, mask = U.uSandMask.value | U.uDirtMask.value, playing = typeof play === 'object' && play && play.on && play.H;
  if (playing) {
    trailFollow(play.x, play.z);
    const who = [['hero', play.x, play.y, play.z, play.H.h]];
    for (const A of play.actors || []) if (A.grp.visible && !A.dead && A.h) who.push([A, A.grp.position.x, A.grp.position.y, A.grp.position.z, A.h]);
    for (const [key, x, y, z, h] of who) {
      let w = trail.walk.get(key); if (!w) { trail.walk.set(key, w = { x, z, acc: 0, side: 1, ang: 0 }); continue; }
      const dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz); w.x = x; w.z = z;
      if (d > h * 0.6) { w.acc = 0; continue; }   // a jump across the map (a teleport, a new scene)
      if (d > 0.5) { const a = Math.atan2(dx, dz); let da = a - w.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); w.ang += da * Math.min(1, d / (h * 0.05)); }
      w.acc += d; const stride = h * 0.3;
      if (w.acc < stride) continue; w.acc -= stride; w.side = -w.side;
      const sx = x + Math.cos(w.ang) * w.side * h * 0.045, sz = z - Math.sin(w.ang) * w.side * h * 0.045, gw = groundWord(P, sx, sz), gy = groundHeight(P, sx, sz);
      if (gw === null || gy === null || Math.abs(y - gy) > h * 0.08) continue;   // in the air, or not on the ground there
      if ((!((gw >>> 4) & 3) && !((gw >>> 6) & 3)) || !((mask >> ((gw >>> 8) & 15)) & 1)) continue;   // not sand (or dirt)
      trailStamp(sx, sz, w.ang, h);
    }
  }
  // smoothing over: one level in 255 at a time, so Fade seconds take a print away
  if (trail.any && sandCfg.fade < 600 && now - trail.fadeAt > sandCfg.fade * 1000 / 255) {
    trail.fadeAt = now; const D = trail.data; let any = false; for (let i = 0; i < D.length; i++) if (D[i]) { D[i]--; any = true; } trail.any = any; trail.dirty = true;
  }
  if (trail.dirty && now - trail.upAt > 60) { trail.dirty = false; trail.upAt = now; trail.tex.needsUpdate = true; }
}
function sandSyncUi() {
  if (!opt('lpSandOn')) return;
  opt('lpSandOn').checked = sandCfg.on;
  for (const [id, k] of [['lpSandGrain', 'grain'], ['lpSandRipple', 'ripple'], ['lpSandPrint', 'print']]) { opt(id).value = Math.round(sandCfg[k] * 100); opt(id + 'Val').textContent = Math.round(sandCfg[k] * 100) + '%'; }
  opt('lpSandGrainSize').value = sandCfg.grainSize || 10; opt('lpSandGrainSizeVal').textContent = String(sandCfg.grainSize || 10);
  opt('lpSandRipSize').value = Math.round((sandCfg.ripSize || 1) * 100); opt('lpSandRipSizeVal').textContent = Math.round((sandCfg.ripSize || 1) * 100) + '%';
  opt('lpSandFade').value = sandCfg.fade; opt('lpSandFadeVal').textContent = sandCfg.fade >= 600 ? 'never' : sandCfg.fade >= 60 ? `${(sandCfg.fade / 60).toFixed(sandCfg.fade % 60 ? 1 : 0)} min` : `${sandCfg.fade} s`;
  dirtSyncUi();
  const box = opt('lpSandBanks'), m = sandMask(), N = trail.count || [];
  box.innerHTML = !trail.used ? '<span class="muted">(open an island)</span>' : Array.from({ length: 16 }, (_, k) => k).filter(k => (trail.used >> k) & 1).map(k =>
    soundBtn(k, (m >> k) & 1, 'sand', k === SAND_SOUND ? ' (the beaches’ sound)' : '')).join('');
}
// the grass's hue and saturation: their faders (kept in this browser)
const gTintCfg = { hue: 0, sat: 1, hueVar: 0 };
try { const j = JSON.parse(localStorage.getItem('lba2.grassHue') || 'null'); if (j) { if (isFinite(j.hue)) gTintCfg.hue = +j.hue; if (isFinite(j.sat)) gTintCfg.sat = +j.sat; if (isFinite(j.hueVar)) gTintCfg.hueVar = +j.hueVar; } } catch { }
const gTintApply = () => {
  sandU.uGHue.value = gTintCfg.hue * Math.PI / 180; sandU.uGSat.value = gTintCfg.sat; sandU.uGHueVar.value = gTintCfg.hueVar;
  opt('lpGHueVar').value = Math.round(gTintCfg.hueVar * 100); opt('lpGHueVarVal').textContent = '±' + Math.round(gTintCfg.hueVar * 40) + '°';
  opt('lpGHue').value = Math.round(gTintCfg.hue); opt('lpGHueVal').textContent = (gTintCfg.hue > 0 ? '+' : '') + Math.round(gTintCfg.hue) + '°';
  opt('lpGSat').value = Math.round(gTintCfg.sat * 100); opt('lpGSatVal').textContent = Math.round(gTintCfg.sat * 100) + '%';
};
gTintApply();
for (const [id, key, k] of [['lpGHue', 'hue', 1], ['lpGSat', 'sat', 0.01], ['lpGHueVar', 'hueVar', 0.01]])
  opt(id).addEventListener('input', e => { gTintCfg[key] = +e.target.value * k; gTintApply(); try { localStorage.setItem('lba2.grassHue', JSON.stringify(gTintCfg)); } catch { } });
function dirtSyncUi() {
  if (!opt('lpDirtOn')) return;
  opt('lpDirtOn').checked = sandCfg.dirtOn;
  for (const [id, k] of [['lpDirtAmt', 'dirt'], ['lpDirtPeb', 'pebbles']]) { opt(id).value = Math.round(sandCfg[k] * 100); opt(id + 'Val').textContent = Math.round(sandCfg[k] * 100) + '%'; }
  opt('lpDirtSize').value = sandCfg.clod || 55; opt('lpDirtSizeVal').textContent = String(sandCfg.clod || 55);
  const m = dirtMask(), N = trail.count || [];
  opt('lpDirtBanks').innerHTML = !trail.used ? '<span class="muted">(open an island)</span>' : Array.from({ length: 16 }, (_, k) => k).filter(k => (trail.used >> k) & 1).map(k =>
    soundBtn(k, (m >> k) & 1, 'dirt')).join('');
}
opt('lpDirtOn').addEventListener('change', e => { sandCfg.dirtOn = e.target.checked; saveSand(); dirtSyncUi(); });
for (const [id, k] of [['lpDirtAmt', 'dirt'], ['lpDirtPeb', 'pebbles']]) opt(id).addEventListener('input', e => { sandCfg[k] = +e.target.value / 100; saveSand(); dirtSyncUi(); });
opt('lpDirtSize').addEventListener('input', e => { sandCfg.clod = +e.target.value; saveSand(); dirtSyncUi(); });
for (const id of ['lpSandBanks', 'lpDirtBanks']) {
  opt(id).addEventListener('mouseover', e => { const b = e.target.dataset && e.target.dataset.bank; sandU.uHiSound.value = b === undefined ? -1 : +b; });
  opt(id).addEventListener('mouseleave', () => { sandU.uHiSound.value = -1; });
}
opt('lpDirtBanks').addEventListener('click', e => { const b = e.target.dataset && e.target.dataset.bank, isle = state.isleShown; if (b === undefined || !isle) return; sandCfg.dirtSounds[isle.name] = dirtMask() ^ (1 << +b); saveSand(); dirtSyncUi(); });
opt('lpDirtAuto').addEventListener('click', () => { const isle = state.isleShown; if (!isle) return; delete sandCfg.dirtSounds[isle.name]; saveSand(); dirtSyncUi(); status('Dirt: the ground with footstep sound 4 again.'); });
opt('lpSandOn').addEventListener('change', e => { sandCfg.on = e.target.checked; saveSand(); sandSyncUi(); });
for (const [id, k] of [['lpSandGrain', 'grain'], ['lpSandRipple', 'ripple'], ['lpSandPrint', 'print']]) opt(id).addEventListener('input', e => { sandCfg[k] = +e.target.value / 100; saveSand(); sandSyncUi(); });
opt('lpSandGrainSize').addEventListener('input', e => { sandCfg.grainSize = +e.target.value; saveSand(); sandSyncUi(); });
opt('lpSandRipSize').addEventListener('input', e => { sandCfg.ripSize = +e.target.value / 100; saveSand(); sandSyncUi(); });
opt('lpSandFade').addEventListener('input', e => { sandCfg.fade = +e.target.value; saveSand(); sandSyncUi(); });
opt('lpSandBanks').addEventListener('click', e => { const b = e.target.dataset && e.target.dataset.bank, isle = state.isleShown; if (b === undefined || !isle) return; sandCfg.sounds[isle.name] = sandMask() ^ (1 << +b); saveSand(); sandSyncUi(); });
opt('lpSandAuto').addEventListener('click', () => { const isle = state.isleShown; if (!isle) return; delete sandCfg.sounds[isle.name]; saveSand(); sandSyncUi(); status('Sand: the ground with the beaches’ footstep sound again.'); });
opt('lpSandClear').addEventListener('click', () => { trailClear(); status('Footprints smoothed over.'); });
sandSyncUi();

function buildEditedModels() {   // [{ name, out, items }] per archive (BODY.HQR…); throws if a model does not read back the same
  const byArchive = new Map(), res = [];
  for (const key of changedModels()) { const it = state.list.find(x => x.isBody && modelKey(x) === key); if (!it) continue; if (!byArchive.has(it.archive)) byArchive.set(it.archive, []); byArchive.get(it.archive).push(it); }
  for (const [arch, items] of byArchive) {
    const replace = new Map(items.map(it => [it.entry.index, packEntry(hqrEntryData(it.entry), it.entry.method || 2)]));
    const out = rebuildHqr(arch.entries, replace), back = parseHqr(out.buffer);
    for (const it of items) { const d = hqrEntryData(back[it.entry.index]), want = hqrEntryData(it.entry); if (d.length !== want.length || d.some((v, i) => v !== want[i])) throw new Error(`${arch.name}: model ${it.entry.index} did not read back`); }
    res.push({ name: arch.name.split(/[\\/]/).pop(), out, items });
  }
  return res;
}
function saveModels() {
  const byArchive = new Map();
  for (const key of changedModels()) { const it = state.list.find(x => x.isBody && modelKey(x) === key); if (!byArchive.has(it.archive)) byArchive.set(it.archive, []); byArchive.get(it.archive).push(it); }
  if (!byArchive.size) { status('No model differs from the file you opened.'); return; }
  for (const [arch, items] of byArchive) {
    const replace = new Map(items.map(it => [it.entry.index, packEntry(hqrEntryData(it.entry), it.entry.method || 2)]));
    const out = rebuildHqr(arch.entries, replace), back = parseHqr(out.buffer);
    for (const it of items) { const d = hqrEntryData(back[it.entry.index]), want = hqrEntryData(it.entry); if (d.length !== want.length || d.some((v, i) => v !== want[i])) { status(`Could not save ${arch.name}: model ${it.entry.index} did not read back`, true); return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out], { type: 'application/octet-stream' }));
    a.download = arch.name.split(/[\\/]/).pop(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    status(`Saved ${a.download} with model${items.length > 1 ? 's' : ''} ${items.map(it => it.entry.index).join(', ')} changed. Keep a copy of your original first.`);
  }
  modelEdit.unsaved = false;
}
opt('optModelEdit').addEventListener('change', e => setModelEdit(e.target.checked));
document.querySelectorAll('#mpTools button').forEach(b => b.addEventListener('click', () => { const was = modelEdit.tool; modelEdit.tool = b.dataset.tool; modelEdit.hover = null; if (was === 'head' && modelEdit.tool !== 'head') { headEd.key = null; headDotsClear(); refreshModel(); } if (was === 'eyes' && modelEdit.tool !== 'eyes') { eyeEd.key = null; refreshModel(); } else if (modelEdit.tool === 'eyes' && was !== 'eyes') { eyeEd.key = null; } updateModelOverlay(); updateModelPanel(); }));
opt('mpPalette').addEventListener('click', e => { const c = e.target.dataset.c; if (c === undefined) return; modelEdit.colour = +c; updateModelPanel(); });
opt('mpReplace').addEventListener('click', replaceColour);
for (const id of ['mpRamp', 'mpBone']) opt(id).addEventListener('change', updateModelPanel);
opt('mpUndo').addEventListener('click', () => modelUndo(false));
opt('mpRedo').addEventListener('click', () => modelUndo(true));
opt('mpSave').addEventListener('click', saveModels);
opt('mpHeadSwap').addEventListener('click', () => headSwapFrom(+opt('mpHeadFrom').value));
opt('mpGroup').addEventListener('click', () => { const b = state.body, v = [...modelEdit.sel][0]; if (v === undefined) return; const g = b.pointGroup[v]; modelEdit.sel = new Set(Array.from({ length: b.header.nb_points }, (_, i) => i).filter(i => b.pointGroup[i] === g)); updateModelOverlay(); updateModelPanel(); });
opt('mpRadius').addEventListener('change', e => { const b = state.body, k = modelEdit.sphere; if (k < 0) return; const out = hqrEntryData(editedItem().entry).slice(); new DataView(out.buffer).setUint16(b.header.off_spheres + k * 8 + 6, Math.max(1, Math.min(65535, Math.round(+e.target.value) || 1)), true); commitModel(`sphere ${k} radius ${e.target.value}`, out); });
opt('mpSphereType').addEventListener('change', e => { const b = state.body, k = modelEdit.sphere; if (k < 0) return; const out = hqrEntryData(editedItem().entry).slice(); new DataView(out.buffer).setUint16(b.header.off_spheres + k * 8, +e.target.value, true); commitModel(`sphere ${k} ${+e.target.value ? 'see-through' : 'solid'}`, out); });
window.addEventListener('beforeunload', e => { if (modelEdit.unsaved && changedModels().length && !projectHolds()) { e.preventDefault(); e.returnValue = ''; } });

