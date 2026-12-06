// Twinsen's medallion, designs (2026-12-01). Like medallion.js (v2): finds the game's flat octagon by its faces on the last
// bone (18), first strips any earlier rebuild back to it, then builds anew — but every part new, so it can be sized and
// shaped (the octagon's own corner points left unused; its top corner, the bone's origin, stays the hanging point):
//   sides: corners round the face (multiple of 8: 16, 24, 32)       scale: size against the game's
//   thick: depth of the body behind the face                         dome: how far the face's middle bulges forward
//   rimW, rimH: a raised frame round the face (its width as a part of the radius, its height)
//   bail: a little loop at the top, where the cord goes through
// The face keeps the game's picture (its texture coordinates spread out from the middle), lit (textured gouraud, type 10);
// frame, edge, back and loop in the medallion's own gold ramp (96), gouraud.
// window.medallionModel3(L, bytes, opt) → new bytes
window.medallionModel3 = (L, bytes, opt = {}) => {
  const N = opt.sides ?? 24, T = opt.thick ?? 16, S = opt.scale ?? 1, D = opt.dome ?? 0, RW = opt.rimW ?? 0, RH = opt.rimH ?? 0, BAIL = !!opt.bail, C0 = 8;
  let B = L.bodyParts(bytes);
  const g = B.groups.length / 4 - 1; if (g !== 18) throw new Error('the medallion bone is not the last one (bone ' + g + ')');
  { // back to the game's medallion
    const np = B.points.length / 4, cnt = B.groups[g * 4 + 2], start = np - cnt, keep = start + C0;
    if (cnt > C0) {
      B.polys = B.polys.filter(p => { const n = (p.type & 0x8000) ? 4 : 3; for (let k = 0; k < n; k++) if (p.words[k] >= keep) return false; return true; });
      B.points = B.points.slice(0, keep * 4); B.normals = B.normals.slice(0, keep * 4); B.groups[g * 4 + 2] = C0;
    }
    const inBone = v => v >= start && v < keep;
    for (const p of B.polys) if ((p.type & 0x7fff) === 10 && [0, 1, 2].every(k => inBone(p.words[k]) || p.words[k] === B.groups[g * 4 + 1])) p.type = (p.type & 0x8000) | 8;
  }
  const np0 = B.points.length / 4, start = np0 - C0, org = B.groups[g * 4 + 1];
  const own = v => (v >= start && v < np0) || v === org;
  let med = B.polys.filter(p => (p.type & 0x7fff) === 8 && !(p.type & 0x8000) && [0, 1, 2].every(k => own(p.words[k])));
  if (med.length < 6 && opt.orig) {   // a rebuild took the game's 8 face triangles away: theirs again, from the game's own model (opt.orig)
    const O = L.bodyParts(opt.orig), onp = O.points.length / 4, og = O.groups.length / 4 - 1, os = onp - O.groups[og * 4 + 2], oorg = O.groups[og * 4 + 1];
    const map = v => v === oorg ? org : start + (v - os);
    const back = O.polys.filter(p => (p.type & 0x7fff) === 8 && !(p.type & 0x8000) && [0, 1, 2].every(k => (p.words[k] >= os && p.words[k] < onp) || p.words[k] === oorg))
      .map(p => { const w = Uint16Array.from(p.words); for (const k of [0, 1, 2]) w[k] = map(w[k]); if (w[5] >= os && w[5] < onp) w[5] = map(w[5]); return { ...p, words: w }; });
    // and its 8 points where the game has them
    for (let k = 0; k < C0; k++) for (let a = 0; a < 3; a++) { B.points[(start + k) * 4 + a] = O.points[(os + k) * 4 + a]; B.normals[(start + k) * 4 + a] = O.normals[(os + k) * 4 + a]; }
    B.polys = B.polys.concat(back); med = back;
  }
  if (med.length < 6) throw new Error('no medallion found (' + med.length + ' faces)');
  const P = k => k === org ? [0, 0, 0] : [B.points[k * 4], B.points[k * 4 + 1], B.points[k * 4 + 2]];
  const sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]], add = (a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
  const norm = a => { const l = Math.hypot(...a) || 1; return mul(a, 1 / l); }, len = a => Math.hypot(...a);
  const cntV = new Map(); for (const p of med) for (let k = 0; k < 3; k++) cntV.set(p.words[k], (cntV.get(p.words[k]) || 0) + 1);
  const ctr = [...cntV.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const uvOf = new Map(); for (const p of med) for (let k = 0; k < 3; k++) uvOf.set(p.words[k], [p.words[6 + k * 2], p.words[7 + k * 2]]);
  const tmpl = med[0].words, c0 = P(ctr), cuv = uvOf.get(ctr);
  const fA = med[0].words, n = norm(cross(sub(P(fA[1]), P(fA[0])), sub(P(fA[2]), P(fA[0]))));
  const rimV = [...cntV.keys()].filter(v => v !== ctr), e1 = norm(sub(P(rimV[0]), c0)), e2 = cross(n, e1);
  const ang = v => { const d = sub(P(v), c0); return Math.atan2(dot(d, e2), dot(d, e1)); };
  rimV.sort((a, b) => ang(a) - ang(b));
  const R0 = rimV.reduce((s, v) => s + len(sub(P(v), c0)), 0) / rimV.length, R = R0 * S;
  // scaled round its top (the hanging point), so a bigger medallion grows downward, still hanging from the cord
  const up = norm(sub(P(org), c0)), c = add(P(org), mul(sub(c0, P(org)), S));
  // the face's ring: N corners spread evenly round the octagon's outline, out on the circle (any N: 12 is low and chunky,
  // as the game's own models are); texture coordinates the same way
  const ringP = [], ringUV = [];
  for (let k = 0; k < N; k++) { const tt = k * 8 / N, i = Math.floor(tt), t = tt - i, a = rimV[i % 8], b = rimV[(i + 1) % 8];
    { const q = add(mul(P(a), 1 - t), mul(P(b), t)), d = sub(q, c0), l = len(d) || 1, dir = mul(d, 1 / l);
      ringP.push(add(c, mul(dir, R)));
      const ua = uvOf.get(a), ub = uvOf.get(b), um = [ua[0] * (1 - t) + ub[0] * t, ua[1] * (1 - t) + ub[1] * t], s = R0 / l;
      ringUV.push([Math.round(cuv[0] + (um[0] - cuv[0]) * s), Math.round(cuv[1] + (um[1] - cuv[1]) * s)]); } }
  const pts = [], nrm = [], put = (v, nv) => { pts.push(v); nrm.push(norm(nv)); return np0 + pts.length - 1; };
  const at = k => k < np0 ? P(k) : pts[k - np0];
  const radial = i => norm(sub(ringP[i], c));
  // the face: the middle (domed forward by D), a middle ring at half the radius (D·0.75 forward), the edge ring
  const midC = put(add(c, mul(n, D)), n);
  const halfR = ringP.map((p, i) => put(add(add(c, mul(sub(p, c), 0.5)), mul(n, D * 0.75)), add(n, mul(radial(i), D > 0 ? 0.35 : 0))));
  const edge = ringP.map((p, i) => put(p, add(n, mul(radial(i), D > 0 ? 0.6 : 0))));
  const halfUV = ringUV.map(u => [Math.round(cuv[0] + (u[0] - cuv[0]) * 0.5), Math.round(cuv[1] + (u[1] - cuv[1]) * 0.5)]);
  const front = [], tri = (v, uv) => { if (dot(cross(sub(at(v[1]), at(v[0])), sub(at(v[2]), at(v[0]))), n) < 0) { v = [v[0], v[2], v[1]]; uv = [uv[0], uv[2], uv[1]]; }
    front.push({ type: 10, words: Uint16Array.from([v[0], v[1], v[2], tmpl[3], tmpl[4], tmpl[5], uv[0][0], uv[0][1], uv[1][0], uv[1][1], uv[2][0], uv[2][1]]), blk: med[0].blk }); };
  for (let i = 0; i < N; i++) { const j = (i + 1) % N;
    tri([midC, halfR[i], halfR[j]], [cuv, halfUV[i], halfUV[j]]);
    tri([halfR[i], edge[i], edge[j]], [halfUV[i], ringUV[i], ringUV[j]]);
    tri([halfR[i], edge[j], halfR[j]], [halfUV[i], ringUV[j], halfUV[j]]); }
  // the gold: frame (raised round the face), edge down to the back, the back, the loop
  const colour = 96 | 0x0600, solid = [];
  const face = (vs, out) => { let w = vs; if (dot(cross(sub(at(vs[1]), at(vs[0])), sub(at(vs[2]), at(vs[0]))), out) < 0) w = [...vs].reverse();
    solid.push(w.length === 4 ? { type: 0x8004, words: Uint16Array.from([w[0], w[1], w[2], w[3], colour, w[0]]), blk: 1000 } : { type: 4, words: Uint16Array.from([w[0], w[1], w[2], 0, colour, w[0]]), blk: 1000 }); };
  const Ro = R * (1 + RW);   // the outside of the frame
  const ringAt = (rr, h, nf) => ringP.map((p, i) => put(add(add(c, mul(radial(i), rr)), mul(n, h)), nf(i)));
  let outerTop;
  if (RW > 0 || RH > 0) {
    const fIn = ringAt(R, 0, i => add(mul(radial(i), -0.7), mul(n, 0.7)));            // the frame's inner foot (at the face)
    const fInT = ringAt(R, RH, i => add(mul(radial(i), -0.5), mul(n, 0.85)));          // its inner top
    const fOutT = ringAt(Ro, RH, i => add(mul(radial(i), 0.5), mul(n, 0.85)));         // its outer top
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, r = norm(add(radial(i), radial(j)));
      face([fIn[i], fIn[j], fInT[j], fInT[i]], add(mul(r, -1), mul(n, 0.3)));
      face([fInT[i], fInT[j], fOutT[j], fOutT[i]], n); }
    outerTop = ringAt(Ro, RH, i => radial(i));
  } else outerTop = ringAt(R, 0, i => radial(i));
  const backR = ringAt(Ro, -T, i => radial(i)), backF = ringAt(Ro, -T, () => mul(n, -1)), bc = put(sub(c, mul(n, T)), mul(n, -1));
  for (let i = 0; i < N; i++) { const j = (i + 1) % N, r = norm(add(radial(i), radial(j)));
    face([outerTop[i], outerTop[j], backR[j], backR[i]], r);
    face([bc, backF[i], backF[j]], mul(n, -1)); }
  if (BAIL) {   // a small loop above the top, through it the cord: a ring of 10 round its own axis (the face's sideways)
    const side = norm(cross(up, n)), rb = R * 0.22, tb = Math.max(4, R * 0.07), bcn = add(c, mul(up, Ro + rb * 0.75));
    const M = opt.bailSeg ?? 10, K = opt.bailSides ?? 6, ring = [];
    for (let a = 0; a < M; a++) { const th = a / M * Math.PI * 2, cdir = add(mul(up, Math.cos(th)), mul(n, Math.sin(th))), cp = add(bcn, mul(cdir, rb)), row = [];
      for (let b = 0; b < K; b++) { const ph = b / K * Math.PI * 2, nd = add(mul(cdir, Math.cos(ph)), mul(side, Math.sin(ph))); row.push(put(add(cp, mul(nd, tb)), nd)); }
      ring.push(row); }
    for (let a = 0; a < M; a++) for (let b = 0; b < K; b++) { const a2 = (a + 1) % M, b2 = (b + 1) % K, q = [ring[a][b], ring[a2][b], ring[a2][b2], ring[a][b2]];
      const mid = mul(q.map(at).reduce(add, [0, 0, 0]), 0.25), th = (a + 0.5) / M * Math.PI * 2, cp = add(bcn, mul(add(mul(up, Math.cos(th)), mul(n, Math.sin(th))), rb));
      face(q, sub(mid, cp)); }
  }
  const allP = new Int16Array((np0 + pts.length) * 4); allP.set(B.points);
  pts.forEach((v, i) => allP.set([Math.round(v[0]), Math.round(v[1]), Math.round(v[2]), g], (np0 + i) * 4));
  const allN = new Int16Array((np0 + pts.length) * 4); allN.set(B.normals);
  nrm.forEach((v, i) => allN.set([Math.round(v[0] * 16384), Math.round(v[1] * 16384), Math.round(v[2] * 16384), g], (np0 + i) * 4));
  B.points = allP; B.normals = allN; B.groups[g * 4 + 2] = C0 + pts.length;
  B.polys = B.polys.filter(p => !med.includes(p)).concat(front, solid.filter(p => p.type & 0x8000), solid.filter(p => !(p.type & 0x8000)));
  const out = L.encodeBody(B); L.parseBody(out); return out;
};
'ok';
