/* --- Twinsen's medallion as a proper model: the game draws it as a flat octagon of eight unlit textured triangles (bone 18
   of BODY.HQR #1, hanging from point 179). This gives it a body: the face lit (textured gouraud, so it catches the sun,
   lamps and gloss), a rim with thickness behind it, a raised bevel round the front edge stepping down onto the face, and a
   back; in the medallion's own colour ramp (96), smooth per-corner light. All in bone 18, so it swings as before. --- */
function medallionModel(bytes, opt = {}) {
  const B = bodyParts(bytes), b = parseBody(bytes);
  const onBone = p => p.words.slice(0, 3).some(v => b.pointGroup[v] === 18);
  if (B.polys.some(p => (p.type & 0x7fff) === 10 && onBone(p))) return bytes;   // already made
  const med = B.polys.filter(p => (p.type & 0x7fff) === 8 && onBone(p));
  if (med.length < 6) throw new Error('no medallion here (bone 18, textured faces)');
  const g = 18, G = B.groups, nb0 = B.points.length / 4;
  if (G.length / 4 - 1 !== g) throw new Error('the medallion bone is not the last one');
  if (nb0 - G[g * 4 + 2] !== 180) throw new Error('this old rebuild works only on the unedited body (points 179-187): use parts/medallion.js (medallionModel2)');
  // its rim (in the bone's own frame; the hanging point 179 is the bone's origin), clockwise seen from the front
  const P = k => k === 179 ? [0, 0, 0] : [B.points[k * 4], B.points[k * 4 + 1], B.points[k * 4 + 2]];
  const rimK = [179, 183, 185, 186, 181, 187, 184, 182], rim = rimK.map(P);
  const sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]], add = (a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
  const norm = a => { const l = Math.hypot(...a) || 1; return mul(a, 1 / l); };
  const c = mul(rim.reduce((s, v) => add(s, v), [0, 0, 0]), 1 / rim.length);
  let n = norm(cross(sub(rim[2], rim[6]), sub(rim[4], rim[0]))); if (n[2] < 0) n = mul(n, -1);   // the front: out of his chest (+z)
  const T = opt.thick ?? 12, bev = opt.bevel ?? 6;
  const back = rim.map(v => sub(v, mul(n, T)));
  const ring = rim.map(v => add(add(v, mul(sub(c, v), 0.14)), mul(n, bev)));
  const inner = rim.map(v => add(add(v, mul(sub(c, v), 0.2)), mul(n, 1.5)));
  const bc = sub(c, mul(n, T));
  // the new points (with their normals), after the last
  const pts = [], nrm = [], idx = {};
  const put = (name, v, nv) => { idx[name] = nb0 + pts.length; pts.push(v); nrm.push(norm(nv)); };
  rim.forEach((v, i) => { const r = norm(sub(v, c)); put('r' + i, v, add(mul(r, 0.8), mul(n, 0.6))); });
  back.forEach((v, i) => { const r = norm(sub(rim[i], c)); put('b' + i, v, add(mul(r, 0.8), mul(n, -0.6))); });
  ring.forEach((v, i) => { const r = norm(sub(rim[i], c)); put('g' + i, v, add(mul(n, 0.85), mul(r, 0.5))); });
  inner.forEach((v, i) => { const r = norm(sub(rim[i], c)); put('i' + i, v, add(mul(n, 0.8), mul(r, -0.4))); });
  put('bc', bc, mul(n, -1));
  const allP = new Int16Array((nb0 + pts.length) * 4); allP.set(B.points);
  pts.forEach((v, i) => { allP.set([Math.round(v[0]), Math.round(v[1]), Math.round(v[2]), g], (nb0 + i) * 4); });
  const allN = new Int16Array((nb0 + pts.length) * 4); allN.set(B.normals);
  nrm.forEach((v, i) => { allN.set([Math.round(v[0] * 16384), Math.round(v[1] * 16384), Math.round(v[2] * 16384), g], (nb0 + i) * 4); });
  B.points = allP; B.normals = allN; G[g * 4 + 2] += pts.length;
  // faces: each turned to face out (the game's and ours: counter-clockwise seen from outside)
  const at = k => k < nb0 ? (k === 179 ? [0, 0, 0] : P(k)) : pts[k - nb0];
  const colour = ((opt.colour ?? 96) & 0xff) | 0x0600, polys = [];
  const face = (vs, out) => {
    const A = at(vs[0]), Bq = at(vs[1]), C = at(vs[2]); let w = vs;
    if (dot(cross(sub(Bq, A), sub(C, A)), out) < 0) w = [...vs].reverse();
    const words = vs.length === 4 ? [w[0], w[1], w[2], w[3], colour, w[0]] : [w[0], w[1], w[2], 0, colour, w[0]];
    polys.push({ type: (vs.length === 4 ? 0x8000 : 0) | 4, words: Uint16Array.from(words), blk: 1000, tag: 'med' });
  };
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8, r = norm(sub(add(rim[i], rim[j]), mul(c, 2)));
    face([idx['r' + i], idx['r' + j], idx['b' + j], idx['b' + i]], r);                                   // the rim's thickness
    face([idx['r' + i], idx['r' + j], idx['g' + j], idx['g' + i]], add(mul(n, 0.6), mul(r, 0.8)));    // the bevel, out
    face([idx['g' + i], idx['g' + j], idx['i' + j], idx['i' + i]], add(mul(n, 0.6), mul(r, -0.8)));   // and its inner step
    face([idx.bc, idx['b' + i], idx['b' + j]], mul(n, -1));                                                 // the back
  }
  // the face itself, lit: textured gouraud (10) instead of the unlit textured type (8)
  for (const p of med) p.type = (p.type & 0x8000) | 10;
  B.polys = B.polys.concat(polys.filter(p => (p.type & 0x8000) === 0x8000), polys.filter(p => !(p.type & 0x8000)));
  return encodeBody(B);
}

