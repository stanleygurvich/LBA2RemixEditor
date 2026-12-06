// Twinsen's cord as a real tube in his model (2026-12-01). The game draws the cord as a loop of 1-pixel lines round his
// neck and through the medallion's hanging point. Here: the same path, segment by segment (the game's own points, each
// segment cut in `sub`), as a thick, low-poly 4-sided tube of gouraud quads in the medallion's ramp. Every ring's points
// belong to the bone of the game's cord point they stand for, so it moves with him exactly as the lines did. Each ring is
// pushed straight out (level, away from his middle) until it clears his body (torso, neck, head; not the arms or the
// swinging ponytail and medallion) by more than its own radius plus a gap, so it can't sink into him. The lines go.
// window.cordTube(L, bytes, { radius, gap, sub, colour }) → { bytes, info }
window.cordTube = (L, bytes, opt = {}) => {
  const R = opt.radius ?? 3.5, GAP = opt.gap ?? 2.5, SUB = opt.sub ?? 2, COL = opt.colour ?? (96 | 0x0600), SIDES = 4;
  const B = L.bodyParts(bytes), b = L.parseBody(bytes), N = B.points.length / 4, W = b.world, PG = b.pointGroup;
  const G = Array.from({ length: B.groups.length / 4 }, (_, g) => ({ parent: B.groups[g * 4], org: B.groups[g * 4 + 1], nb: B.groups[g * 4 + 2], nbN: B.groups[g * 4 + 3] }));
  const nvOf = t => (t & 0x8000) ? 4 : 3;
  // the cord: the lines, as one loop
  const NL = B.lines.length / 4, adj = new Map(), link = (a, c) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(c); };
  for (let i = 0; i < NL; i++) { link(B.lines[i * 4 + 2], B.lines[i * 4 + 3]); link(B.lines[i * 4 + 3], B.lines[i * 4 + 2]); }
  if (NL < 3 || [...adj.values()].some(a => a.length !== 2)) throw new Error('no cord loop in its lines (' + NL + ' lines)');
  const start = B.lines[2], order = [start]; { let prev = -1, cur = start; for (let g = 0; g < 64; g++) { const nx = adj.get(cur).find(v => v !== prev); if (nx === start) break; order.push(nx); prev = cur; cur = nx; } }
  if (order.length !== adj.size) throw new Error('the cord lines are not one loop');
  const V = k => [W[k * 3], W[k * 3 + 1], W[k * 3 + 2]];
  const sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]], add = (a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return mul(a, 1 / l); };
  // what it must clear: faces of his torso chain (the cord's bones and their parents) and his head (the first child of the
  // cord's top bone with many points); not the arms, legs, ponytail or medallion
  const cordBones = new Set(order.map(v => PG[v])), keepB = new Set();
  for (const g of cordBones) { let q = g; while (q >= 0 && q < G.length && !keepB.has(q)) { keepB.add(q); q = G[q].parent === 0xffff ? -1 : G[q].parent; } }
  const last = G.length - 1; keepB.delete(last);   // (the medallion)
  { const top = [...cordBones].sort((x, y) => G[y].nb - G[x].nb)[0]; let best = -1; G.forEach((g, i) => { if (g.parent === top && !cordBones.has(i) && (best < 0 || g.nb > G[best].nb)) best = i; }); if (best >= 0) keepB.add(best); }
  const tris = [];
  for (const p of B.polys) { const n = nvOf(p.type), w = p.words; if (![...Array(n).keys()].every(k => keepB.has(PG[w[k]]))) continue;
    tris.push([V(w[0]), V(w[1]), V(w[2])]); if (n === 4) tris.push([V(w[0]), V(w[2]), V(w[3])]); }
  const sph = []; for (let i = 0; i < B.spheres.length / 4; i++) { const p = B.spheres[i * 4 + 2]; if (keepB.has(PG[p])) sph.push([V(p), B.spheres[i * 4 + 3]]); }
  // the nearest distance from a point to a triangle
  const triDist = (p, t) => {
    const [a, bb, c] = t, ab = sub(bb, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return Math.hypot(...ap);
    const bp = sub(p, bb), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return Math.hypot(...bp);
    const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return Math.hypot(...sub(p, add(a, mul(ab, v)))); }
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return Math.hypot(...cp);
    const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return Math.hypot(...sub(p, add(a, mul(ac, w)))); }
    const va = d3 * d6 - d5 * d4; if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return Math.hypot(...sub(p, add(bb, mul(sub(c, bb), w)))); }
    const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; return Math.hypot(...sub(p, add(a, add(mul(ab, v), mul(ac, w)))));
  };
  const clearance = p => { let m = 1e9; for (const t of tris) m = Math.min(m, triDist(p, t)); for (const [c, r] of sph) m = Math.min(m, Math.hypot(...sub(p, c)) - r); return m; };
  // the samples along the loop: each segment cut in SUB, each sample in the bone of its nearer game point
  const mid = mul(order.map(V).reduce(add, [0, 0, 0]), 1 / order.length);
  const S = [];
  for (let e = 0; e < order.length; e++) { const a = order[e], c = order[(e + 1) % order.length];
    for (let k = 0; k < SUB; k++) { const t = k / SUB; S.push({ p: add(mul(V(a), 1 - t), mul(V(c), t)), bone: PG[t <= 0.5 ? a : c] }); } }
  // pushed out: level, away from his middle, until clear
  let pushed = 0;
  for (const s of S) { let d = sub(s.p, mid); d[1] = 0; d = norm(d); s.out = d;
    for (let it = 0; it < 80 && clearance(s.p) < R + GAP; it++) { s.p = add(s.p, d); pushed++; } }
  // each ring: square round the cord, flat side outward
  const n = S.length, rings = [];
  for (let i = 0; i < n; i++) {
    const T = norm(sub(S[(i + 1) % n].p, S[(i - 1 + n) % n].p)), O = norm(sub(S[i].out, mul(T, dot(S[i].out, T)))), Sd = cross(T, O);
    const ring = []; for (let k = 0; k < SIDES; k++) { const a = (k + 0.5) / SIDES * Math.PI * 2, rd = add(mul(O, Math.cos(a)), mul(Sd, Math.sin(a))); ring.push({ w: add(S[i].p, mul(rd, R * Math.SQRT2)), n: rd }); }
    rings.push({ bone: S[i].bone, pts: ring, c: S[i].p });
  }
  // the new points into their bones: each group's own first, then its new ones
  const byGroup = G.map(() => []); rings.forEach((r, ri) => r.pts.forEach((q, k) => byGroup[r.bone].push({ ri, k, q })));
  const oldToNew = new Int32Array(N), newIdx = rings.map(() => new Array(SIDES)), order2 = [];
  { let p = 0, at = 0; G.forEach((g, gi) => { for (let k = 0; k < g.nb && p < N; k++, p++) { oldToNew[p] = at++; order2.push({ old: p }); } for (const e of byGroup[gi]) { newIdx[e.ri][e.k] = at++; order2.push({ add: e, gi }); } }); }
  const M = order2.length; if (M > 550) throw new Error('too many points: ' + M);
  const hasN = B.normals.length / 4 >= N, pts = new Int16Array(M * 4), nrm = new Int16Array(M * 4);
  // a new normal as long as his own (its length caps how bright the face gets), its fourth word as theirs
  let nl = 0, nc = 0, n4 = 0; if (hasN) for (let p = 0; p < N; p++) { const x = B.normals[p * 4], y = B.normals[p * 4 + 1], z = B.normals[p * 4 + 2], l = Math.hypot(x, y, z); if (l > 0) { nl += l; nc++; n4 = B.normals[p * 4 + 3]; } }
  nl = nc ? nl / nc : 16384;
  const orgW = gi => gi === 0 ? [0, 0, 0] : V(G[gi].org);
  order2.forEach((o, i) => {
    if (o.old !== undefined) { pts.set(B.points.subarray(o.old * 4, o.old * 4 + 4), i * 4); if (hasN) nrm.set(B.normals.subarray(o.old * 4, o.old * 4 + 4), i * 4); return; }
    const L0 = sub(o.add.q.w, orgW(o.gi)), nv = o.add.q.n;
    pts.set([Math.round(L0[0]), Math.round(L0[1]), Math.round(L0[2]), o.gi], i * 4);
    nrm.set([Math.round(nv[0] * nl), Math.round(nv[1] * nl), Math.round(nv[2] * nl), n4], i * 4);
  });
  G.forEach((g, gi) => { B.groups[gi * 4 + 1] = gi ? oldToNew[g.org] : g.org; B.groups[gi * 4 + 2] = g.nb + byGroup[gi].length; B.groups[gi * 4 + 3] = g.nbN + (g.nbN === g.nb ? byGroup[gi].length : 0); });
  B.polys.forEach(p => { const w = p.words = p.words.slice(); for (let k = 0; k < nvOf(p.type); k++) w[k] = oldToNew[w[k]]; w[5] = w[5] < N ? oldToNew[w[5]] : w[5] - N + M; });
  for (let i = 0; i < B.spheres.length / 4; i++) B.spheres[i * 4 + 2] = oldToNew[B.spheres[i * 4 + 2]];
  B.lines = new Uint16Array(0);   // the game's 1-pixel cord: the tube is it now
  // the tube's faces: a quad per side per segment, turned outward
  const quads = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n;
    for (let k = 0; k < SIDES; k++) { const k2 = (k + 1) % SIDES;
      let v = [newIdx[i][k], newIdx[i][k2], newIdx[j][k2], newIdx[j][k]];
      const P = [rings[i].pts[k].w, rings[i].pts[k2].w, rings[j].pts[k2].w], fc = mul(add(add(P[0], P[1]), add(P[2], rings[j].pts[k].w)), 0.25);
      const out = sub(fc, mul(add(rings[i].c, rings[j].c), 0.5));
      if (dot(cross(sub(P[1], P[0]), sub(P[2], P[0])), out) < 0) v = v.reverse();
      quads.push({ type: 0x8004, words: Uint16Array.from([v[0], v[1], v[2], v[3], COL, v[0]]), blk: 1001 }); } }
  B.points = pts; if (hasN) B.normals = nrm;
  B.polys = B.polys.concat(quads); if (B.polys.length > 550) throw new Error('too many faces: ' + B.polys.length);
  const out = L.encodeBody(B); L.parseBody(out);
  return { bytes: out, info: { loop: order, rings: n, points: M, faces: B.polys.length, pushed, clearOf: tris.length, bones: [...keepB] } };
};
'ok';
