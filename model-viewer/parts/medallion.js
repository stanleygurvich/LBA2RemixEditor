// Twinsen's medallion, rebuilt (2026-11-30). The game draws it as a flat octagon: eight unlit textured triangles (type 8)
// fanned round a centre point, on the body's last bone (18), hanging from that bone's origin point (the octagon's top corner).
// This finds it by those faces (never by point numbers: other edits — the eyes — shift them), first takes away anything a
// previous rebuild added (points past the bone's first 8, faces on them; the lit face back to type 8), then builds it again:
// - the face: 16 sides (a new corner on the circle between each two of the game's, its texture spread to match), lit
//   (textured gouraud, type 10), every corner with the face's normal;
// - a body: an edge `thick` deep (radial normals, so it catches the light as a rim) and a back, in the medallion's own gold
//   ramp (colour 96).
// window.medallionModel2(L, bytes, { thick = 16, origCount = 8 }) → new bytes (L: window.lba2, for bodyParts/parseBody/encodeBody)
window.medallionModel2 = (L, bytes, opt = {}) => {
  const T = opt.thick ?? 16, C0 = opt.origCount ?? 8;
  let B = L.bodyParts(bytes);
  const g = B.groups.length / 4 - 1;
  if (g !== 18) throw new Error('the medallion bone is not the last one (bone ' + g + ')');
  // 1. back to the game's medallion
  {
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
  const med = B.polys.filter(p => (p.type & 0x7fff) === 8 && !(p.type & 0x8000) && [0, 1, 2].every(k => own(p.words[k])));
  if (med.length < 6) throw new Error('no medallion found (' + med.length + ' faces)');
  // the bone's own frame: its origin point is at 0
  const P = k => k === org ? [0, 0, 0] : [B.points[k * 4], B.points[k * 4 + 1], B.points[k * 4 + 2]];
  const sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]], add = (a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
  const norm = a => { const l = Math.hypot(...a) || 1; return mul(a, 1 / l); };
  // the centre: the point every face shares; each face's corners with their texture coordinates (words 6–11, 8.8)
  const cntV = new Map(); for (const p of med) for (let k = 0; k < 3; k++) cntV.set(p.words[k], (cntV.get(p.words[k]) || 0) + 1);
  const ctr = [...cntV.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const uvOf = new Map(); for (const p of med) for (let k = 0; k < 3; k++) uvOf.set(p.words[k], [p.words[6 + k * 2], p.words[7 + k * 2]]);
  const tmpl = med[0].words;   // words 3–5 as the game's
  const c = P(ctr), cuv = uvOf.get(ctr);
  // the face's normal, out of his chest (as the game's faces are wound)
  const fA = med[0].words, nFace = norm(cross(sub(P(fA[1]), P(fA[0])), sub(P(fA[2]), P(fA[0]))));
  // the rim, in order round the centre
  const rimV = [...cntV.keys()].filter(v => v !== ctr), e1 = norm(sub(P(rimV[0]), c)), e2 = cross(nFace, e1);
  rimV.sort((a, b) => { const da = sub(P(a), c), db = sub(P(b), c); return Math.atan2(dot(da, e2), dot(da, e1)) - Math.atan2(dot(db, e2), dot(db, e1)); });
  const R = rimV.reduce((s, v) => s + Math.hypot(...sub(P(v), c)), 0) / rimV.length;
  // new points: the 8 corners between, the edge's two rings, the back's ring and centre
  const pts = [], nrm = [], put = (v, nv) => { pts.push(v); nrm.push(norm(nv)); return np0 + pts.length - 1; };
  const N = rimV.length, ring = [], ringUV = [];
  for (let i = 0; i < N; i++) {
    const a = rimV[i], b = rimV[(i + 1) % N];
    ring.push({ k: a, p: P(a) }); ringUV.push(uvOf.get(a));
    const m = mul(add(P(a), P(b)), 0.5), d = sub(m, c), l = Math.hypot(...d) || 1, mp = add(c, mul(d, R / l));   // out onto the circle
    const ua = uvOf.get(a), ub = uvOf.get(b), um = [(ua[0] + ub[0]) / 2, (ua[1] + ub[1]) / 2], s = R / l;
    ring.push({ k: put(mp, nFace), p: mp }); ringUV.push([Math.round(cuv[0] + (um[0] - cuv[0]) * s), Math.round(cuv[1] + (um[1] - cuv[1]) * s)]);
  }
  const M = ring.length;   // 16
  const sideF = ring.map(r => put(r.p, sub(r.p, c)));
  const sideB = ring.map(r => { const q = sub(r.p, mul(nFace, T)); return put(q, sub(r.p, c)); });
  const backR = ring.map(r => put(sub(r.p, mul(nFace, T)), mul(nFace, -1)));
  const bc = put(sub(c, mul(nFace, T)), mul(nFace, -1));
  const allP = new Int16Array((np0 + pts.length) * 4); allP.set(B.points);
  pts.forEach((v, i) => allP.set([Math.round(v[0]), Math.round(v[1]), Math.round(v[2]), g], (np0 + i) * 4));
  const allN = new Int16Array((np0 + pts.length) * 4); allN.set(B.normals);
  nrm.forEach((v, i) => allN.set([Math.round(v[0] * 16384), Math.round(v[1] * 16384), Math.round(v[2] * 16384), g], (np0 + i) * 4));
  // the game's own rim and centre points (not the origin: it's the chest's) lit as the face
  for (const k of [ctr, ...rimV]) if (k !== org) { const q = mul(nFace, 16384); allN.set([Math.round(q[0]), Math.round(q[1]), Math.round(q[2]), g], k * 4); }
  B.points = allP; B.normals = allN; B.groups[g * 4 + 2] = C0 + pts.length;
  const at = k => k < np0 ? P(k) : pts[k - np0];
  // the face: 16 lit textured triangles round the centre, wound as the game's
  const front = [];
  for (let i = 0; i < M; i++) {
    let v = [ctr, ring[i].k, ring[(i + 1) % M].k], uv = [cuv, ringUV[i], ringUV[(i + 1) % M]];
    if (dot(cross(sub(at(v[1]), at(v[0])), sub(at(v[2]), at(v[0]))), nFace) < 0) { v = [v[0], v[2], v[1]]; uv = [uv[0], uv[2], uv[1]]; }
    front.push({ type: 10, words: Uint16Array.from([v[0], v[1], v[2], tmpl[3], tmpl[4], tmpl[5], uv[0][0], uv[0][1], uv[1][0], uv[1][1], uv[2][0], uv[2][1]]), blk: med[0].blk });
  }
  // the edge and the back, gouraud in its gold (colour word as the old rebuild: ramp 96)
  const colour = 96 | 0x0600, solid = [];
  const face = (vs, out) => { let w = vs; if (dot(cross(sub(at(vs[1]), at(vs[0])), sub(at(vs[2]), at(vs[0]))), out) < 0) w = [...vs].reverse();
    solid.push(w.length === 4 ? { type: 0x8004, words: Uint16Array.from([w[0], w[1], w[2], w[3], colour, w[0]]), blk: 1000 } : { type: 4, words: Uint16Array.from([w[0], w[1], w[2], 0, colour, w[0]]), blk: 1000 }); };
  for (let i = 0; i < M; i++) {
    const j = (i + 1) % M, out = norm(sub(add(ring[i].p, ring[j].p), mul(c, 2)));
    face([sideF[i], sideF[j], sideB[j], sideB[i]], out);
    face([bc, backR[i], backR[j]], mul(nFace, -1));
  }
  B.polys = B.polys.filter(p => !med.includes(p)).concat(front, solid.filter(p => p.type & 0x8000), solid.filter(p => !(p.type & 0x8000)));
  const out = L.encodeBody(B); L.parseBody(out); return out;
};
'ok';
