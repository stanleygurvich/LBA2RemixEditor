/* --- A head from another model: the faces of this model's head bone (those with every point on it) come off and the
   other model's head faces go on in their place, fitted to this head's box (its width, height and depth: its
   proportions). New points join the head bone, so the head still turns with it; spheres and lines on the head (hair,
   earrings) and the faces joining the neck stay. A colour on the other's skin ramp takes this one's skin ramp. If the other
   model has eyes made here, its head is taken as it was before them (its old eye faces come along, ready for eyes). --- */
function headBone(b) {
  const pg = b.pointGroup, n = b.header.nb_points, W = b.world, s = b.groups.map(() => [0, 0]);
  for (let v = 0; v < n; v++) { s[pg[v]][0]++; s[pg[v]][1] += W[v * 3 + 1]; }
  const own = b.groups.map(() => 0); for (const p of b.polys) { const g = pg[p.verts[0]]; if (p.verts.every(v => pg[v] === g)) own[g]++; }
  let best = -1, by = -1e9; s.forEach(([c, y], g) => { if (c >= 8 && own[g] >= 8 && y / c > by) { by = y / c; best = g; } });
  return best;
}
// o.keep: faces of this head to keep (a mouth): they're seated on the new face as high above it as they were above the old one.
// o.shape: { muzzle (0…1: the face below the eyes drawn back), jaw (0…1: narrower toward the chin), crown (0…: a rounder,
// taller top of the head), lips (their size, 1 as they were) }
function headSwap(dst, src, o = {}) {
  const bd = parseBody(dst), bs = parseBody(src), hd = headBone(bd), hs = headBone(bs);
  if (hd < 0 || hs < 0) throw new Error('no head found (a bone at the top with faces of its own)');
  const B = bodyParts(dst), S = bodyParts(src), G = B.groups, ng = G.length / 4, ND = bd.header.nb_points, NS = bs.header.nb_points;
  const pgD = bd.pointGroup, pgS = bs.pointGroup, WD = bd.world, WS = bs.world;
  const sIdx = [], drop = new Set();
  bs.polys.forEach((q, i) => { if (q.verts.every(v => pgS[v] === hs)) sIdx.push(i); });
  const keepF = new Set(o.keep || []);
  bd.polys.forEach((q, i) => { if (!keepF.has(i) && q.verts.every(v => pgD[v] === hd)) drop.add(i); });
  if (!sIdx.length || !drop.size) throw new Error('a head with no faces of its own');
  const box = (W, list) => { const e = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; for (const v of list) for (let a = 0; a < 3; a++) { e[a * 2] = Math.min(e[a * 2], W[v * 3 + a]); e[a * 2 + 1] = Math.max(e[a * 2 + 1], W[v * 3 + a]); } return e; };
  const used = [...new Set(sIdx.flatMap(i => bs.polys[i].verts))], lm = new Map(used.map((v, k) => [v, k]));
  const eS = box(WS, used), eD = box(WD, [...new Set([...drop].flatMap(i => bd.polys[i].verts))]);
  // fitted to this head's box, each way (its proportions), or (o.fit 'uniform': a head made to its own proportions) the same
  // scale every way, to this head's height, standing where this one stood, its middle on this one's
  const su = (eD[3] - eD[2]) / Math.max(1, eS[3] - eS[2]);
  const fit = o.fit === 'uniform' ? (v, a) => a === 1 ? eD[2] + (v - eS[2]) * su : (eD[a * 2] + eD[a * 2 + 1]) / 2 + (v - (eS[a * 2] + eS[a * 2 + 1]) / 2) * su
    : (v, a) => eD[a * 2] + (v - eS[a * 2]) * (eD[a * 2 + 1] - eD[a * 2]) / Math.max(1, eS[a * 2 + 1] - eS[a * 2]);
  // its shape, in this head's box: eyes at about 0.62 of the height (as Twinsen's and Zoe's are)
  const sp = o.shape || {}, cx = (eD[0] + eD[1]) / 2, zc = (eD[4] + eD[5]) / 2, y0 = eD[2], y1 = eD[3], Hh = Math.max(1, y1 - y0), yEye = y0 + Hh * 0.62;
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const shape = P => {
    let [x, y, z] = P;
    if (sp.muzzle && z > zc) z = zc + (z - zc) * (1 - sp.muzzle * sm(yEye + Hh * 0.04, yEye - Hh * 0.12, y));
    if (sp.jaw) { const t = Math.max(0, Math.min(1, (y0 + Hh * 0.55 - y) / (Hh * 0.55))); x = cx + (x - cx) * (1 - sp.jaw * t * t); }
    if (sp.crown && y > yEye) { const t = (y - yEye) / Math.max(1, y1 - yEye); y = yEye + (y - yEye) * (1 + sp.crown); x = cx + (x - cx) * (1 + sp.crown * t * 0.5); z = zc + (z - zc) * (1 + sp.crown * t * 0.5); }
    return [x, y, z];
  };
  const posS = new Map(); for (const v of new Set(sIdx.flatMap(i => bs.polys[i].verts))) posS.set(v, shape([0, 1, 2].map(a => fit(WS[v * 3 + a], a))));
  if (ND + used.length > MAX_BODY_POINTS) throw new Error(`${ND + used.length} points: the game draws at most ${MAX_BODY_POINTS}`);
  // colours: the other's skin ramp (its head's commonest colour) becomes this one's
  const common = (b, list) => { const c = new Map(); for (const i of list) { const k = b.polys[i].color & 255; c.set(k, (c.get(k) || 0) + 1); } return [...c].sort((x, y) => y[1] - x[1])[0][0]; };
  const skS = common(bs, sIdx) >> 4, skD = common(bd, [...drop]) >> 4, col = c => (c >> 4) === skS ? (skD << 4) | (c & 15) : c;
  // the new points go at the end of the head bone's run
  let E = 0; for (let x = 0; x <= hd; x++) E += G[x * 4 + 2];
  const k = used.length, sh = v => v >= E ? v + k : v, st = E - G[hd * 4 + 2];
  const org = [WD[st * 3] - bd.local[st * 3], WD[st * 3 + 1] - bd.local[st * 3 + 1], WD[st * 3 + 2] - bd.local[st * 3 + 2]], w4 = B.points[st * 4 + 3] || 0;
  const P2 = new Int16Array(B.points.length + k * 4); P2.set(B.points.subarray(0, E * 4));
  used.forEach((v, i) => P2.set([0, 1, 2].map(a => Math.round(posS.get(v)[a] - org[a])).concat(w4), (E + i) * 4)); P2.set(B.points.subarray(E * 4), (E + k) * 4); B.points = P2;
  if (E * 4 <= B.normals.length) {
    const N2 = new Int16Array(B.normals.length + k * 4); N2.set(B.normals.subarray(0, E * 4));
    used.forEach((v, i) => N2.set(v < S.normals.length / 4 ? S.normals.subarray(v * 4, v * 4 + 4) : [0, 16384, 0, 0], (E + i) * 4)); N2.set(B.normals.subarray(E * 4), (E + k) * 4); B.normals = N2;
    let acc = 0; for (let x = 0; x < ng; x++) { const nn = G[x * 4 + 3]; if (E <= acc + nn || x === ng - 1) { G[x * 4 + 3] = nn + k; break; } acc += nn; }
  }
  G[hd * 4 + 2] += k; for (let x = 1; x < ng; x++) G[x * 4 + 1] = sh(G[x * 4 + 1]);
  for (const q of B.polys) { const nv = (q.type & 0x8000) ? 4 : 3; q.words = q.words.slice(); for (let i = 0; i < nv; i++) q.words[i] = sh(q.words[i]); if (FLAT_TYPES.has(q.type & 0xff) && q.words.length > 5) q.words[5] = sh(q.words[5]); }
  for (let i = 0; i < B.lines.length; i += 4) { B.lines[i + 2] = sh(B.lines[i + 2]); B.lines[i + 3] = sh(B.lines[i + 3]); }
  for (let i = 0; i < B.spheres.length; i += 4) B.spheres[i + 2] = sh(B.spheres[i + 2]);
  // the other's head faces, on the new points (a face normal of its own comes along at the end of the list)
  const NN = ND + k, nf = [...B.normFaces], blk = Math.max(0, ...B.polys.map(q => q.blk)) + 1;
  const add = sIdx.map(i => {
    const q = S.polys[i], w = q.words.slice(), nv = (q.type & 0x8000) ? 4 : 3;
    for (let j = 0; j < nv; j++) w[j] = E + lm.get(w[j]);
    if ((q.type & 0x4000) === 0 && (q.type & 0xff) <= 7) w[4] = (w[4] & 0xff00) | col(w[4] & 255);
    if (w.length > 5 && FLAT_TYPES.has(q.type & 0xff)) {
      if (w[5] < NS) w[5] = lm.has(w[5]) ? E + lm.get(w[5]) : w[0];
      else { const f = w[5] - NS; w[5] = NN + nf.length / 4; nf.push(...(f * 4 + 4 <= S.normFaces.length ? S.normFaces.subarray(f * 4, f * 4 + 4) : [0, 0, 16384, 0])); }
    } else if (w.length > 5 && w[5] < NS && lm.has(w[5])) w[5] = E + lm.get(w[5]);
    return { type: q.type, words: w, blk };
  });
  const at = Math.min(...drop), keep = B.polys.filter((_, i) => !drop.has(i)), before = [...drop].filter(i => i < at).length;
  keep.splice(at - before, 0, ...add); B.polys = keep; B.normFaces = Int16Array.from(nf);
  for (const P of posS.values()) for (let a = 0; a < 3; a++) { B.bbox[a * 2] = Math.min(B.bbox[a * 2], Math.floor(P[a])); B.bbox[a * 2 + 1] = Math.max(B.bbox[a * 2 + 1], Math.ceil(P[a])); }
  if (B.polys.length > MAX_BODY_POLYS) throw new Error(`${B.polys.length} faces: the game draws at most ${MAX_BODY_POLYS}`);
  let out = moveBodyPoints(encodeBody(B), Array.from({ length: k }, (_, i) => E + i), [0, 0, 0]);   // their normals, worked out where they now are
  // the neck's top (this head's old points the neck's faces still use) tucked a little into the new head: no gap where
  // the new head's underside doesn't reach down as far as the old one did
  const ring = new Set(), kp = new Set(); bd.polys.forEach((q, i) => { if (keepF.has(i)) q.verts.forEach(v => kp.add(v)); else if (!drop.has(i) && q.verts.some(v => pgD[v] === hd)) q.verts.forEach(v => { if (pgD[v] === hd) ring.add(v); }); });
  for (const g of bd.groups) { ring.delete(g.orgPoint); kp.delete(g.orgPoint); }   // (a pivot stays: the bones on it would move with it)
  for (const v of kp) ring.delete(v);
  const t = new Map(), c3 = [0, 1, 2].map(a => (eD[a * 2] + eD[a * 2 + 1]) / 2);
  for (const v of ring) t.set(v, [0, 1, 2].map(a => WD[v * 3 + a] + (c3[a] - WD[v * 3 + a]) * 0.3));
  if (kp.size) {
    // the kept faces (a mouth), seated: each point as far in front of the new face as it was in front of the old one
    const tris = (polys, P) => { const T = []; for (const q of polys) for (let j = 1; j + 1 < q.verts.length; j++) T.push([P(q.verts[0]), P(q.verts[j]), P(q.verts[j + 1])]); return T; };
    const front = (T, x, y) => { let best = null; for (const [a, b, c] of T) { const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-6) continue;
      const l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-3 || l2 < -1e-3 || l3 < -1e-3) continue; const z = l1 * a[2] + l2 * b[2] + l3 * c[2]; if (best === null || z > best) best = z; } return best; };
    const oldT = tris([...drop].map(i => bd.polys[i]), v => [WD[v * 3], WD[v * 3 + 1], WD[v * 3 + 2]]), newT = tris(sIdx.map(i => bs.polys[i]), v => posS.get(v));
    // (how far each stands out: from the part's own back, its corners on the skin; a fifth of it (pout): the old face was flat
    // round its mouth and the lips stood well out of it, the new one already comes forward there)
    const ks = [...kp], m = [0, 1].map(a => ks.reduce((s, v) => s + WD[v * 3 + a], 0) / ks.length), ls = sp.lips ?? 1, up = (sp.lipsUp ?? 0.05) * Hh;
    const zb = Math.min(...ks.map(v => WD[v * 3 + 2])), seat = ks.map(v => {
      const [x, y] = shape([m[0] + (WD[v * 3] - m[0]) * ls, m[1] + up + (WD[v * 3 + 1] - m[1]) * ls, zc]);
      return [v, x, y, (WD[v * 3 + 2] - zb) * ls * (sp.pout ?? 0.2) + 3, front(newT, x, y)]; });
    const hit = seat.filter(r => r[4] !== null), near = (x, y) => hit.reduce((b, r) => (r[1] - x) ** 2 + (r[2] - y) ** 2 < (b[1] - x) ** 2 + (b[2] - y) ** 2 ? r : b, hit[0]);
    for (const [v, x, y, off, nz] of seat) t.set(v, [x, y, (nz !== null ? nz : hit.length ? near(x, y)[4] : zc) + off]);
  }
  if (t.size) out = placeBodyPoints(out, t);
  parseBody(out);
  const faceMap = new Map(sIdx.map((i, j) => [i, at - before + j]));   // the other's face number → its number here
  return { bytes: out, faces: add.length, dropped: drop.size, srcBone: hs, dstBone: hd, faceMap, su, fitPoint: P => [fit(P[0], 0), fit(P[1], 1), fit(P[2], 2)] };
}
