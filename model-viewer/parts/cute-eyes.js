// Cute eyes for Twinsen (BODY.HQR #1): flat discs on his face instead of the game's little pyramids. Each eye's old
// white (gouraud triangles round a square iris) is pressed flat onto the plane of the eye, its rim on an oval; over it,
// layers of flat fans, each a little further out: a white disc, an iris, a pupil, catch-lights. A style is a list of
// layers: { rx, ry (half sizes, in units of the old white's half width / half height), dx, dy (offset, same units),
// col: 'white' | 'black' | 'iris' | 'skin' | a palette index, lit (gouraud, so it takes light) , seg }.
// The new points go into the head bone (bone 14) after its own; later point references are renumbered.
window.cuteEyes = (L, bytes, layers, pal) => {
  const B = L.bodyParts(bytes), b = L.parseBody(bytes), pg = b.pointGroup, G = B.groups, ng = G.length / 4;
  const near = (r, g, bl) => { let best = 1, bd = 1e9; for (let i = 1; i < 256; i++) { const d = (pal[i * 3] - r) ** 2 + (pal[i * 3 + 1] - g) ** 2 + (pal[i * 3 + 2] - bl) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const isIris = p => (p.type & 0x7fff) === 0 && (p.type & 0x8000) && (p.words[4] & 0xff) === 197;
  const irises = B.polys.filter(p => isIris(p) && [0, 1, 2, 3].every(k => pg[p.words[k]] === 14));
  if (irises.length !== 2) throw new Error('eyes not found');
  const whiteWord = (B.polys.find(q => (q.words[4] & 0xff) === 218 && (q.type & 0x7fff) >= 1 && (q.type & 0x7fff) <= 7) || {}).words;
  const whiteType = (B.polys.find(q => (q.words[4] & 0xff) === 218 && (q.type & 0x7fff) >= 1 && (q.type & 0x7fff) <= 7) || {}).type & 0x7fff;
  let start = 0; for (let g = 0; g < 14; g++) start += G[g * 4 + 2];
  const E = start + G[14 * 4 + 2];
  const P = k => [B.points[k * 4], B.points[k * 4 + 1], B.points[k * 4 + 2]];
  const sub = (a, c) => a.map((v, i) => v - c[i]), add = (a, c) => a.map((v, i) => v + c[i]), mul = (a, k) => a.map(v => v * k);
  const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
  const nrm = a => { const l = Math.hypot(...a) || 1; return mul(a, 1 / l); };
  const colOf = c => c === 'white' ? near(252, 252, 250) : c === 'black' ? near(12, 12, 22) : c === 'iris' ? 197 : c === 'skin' ? near(222, 172, 140) : Array.isArray(c) ? near(...c) : c;
  const newPts = [], newPolys = [];
  for (const q of irises) {
    const V = [0, 1, 2, 3].map(k => P(q.words[k])), c0 = mul(V.reduce((s, v) => add(s, v), [0, 0, 0]), 0.25);
    const edges = [sub(V[1], V[0]), sub(V[2], V[1]), sub(V[3], V[2]), sub(V[0], V[3])];
    const across = nrm(edges.reduce((best, e) => Math.abs(e[0]) > Math.abs(best[0]) ? e : best)), upE = edges.reduce((best, e) => Math.abs(e[1]) > Math.abs(best[1]) ? e : best);
    let n = nrm(cross(across, upE)); if (n[2] < 0) n = mul(n, -1);
    const up = nrm(cross(n, across)), u = nrm(cross(up, n));
    // the old white: its points (the iris square's and the white triangles'), and which of them the skin shares
    const own = new Set(), shared = new Set();
    const eyeP = []; B.polys.forEach(p => { const nv = (p.type & 0x8000) ? 4 : 3, vs = [...p.words.subarray(0, nv)], cc = p.words[4] & 0xff, isEye = cc === 218 || cc === 197;
      const m = mul(vs.reduce((s2, v) => add(s2, P(v)), [0, 0, 0]), 1 / nv), close = vs.every(v => pg[v] === 14) && Math.hypot(m[0] - c0[0], m[1] - c0[1]) < 40;
      if (isEye && close) { eyeP.push(p); for (const v of vs) own.add(v); } });
    B.polys.forEach(p => { const nv = (p.type & 0x8000) ? 4 : 3, vs = [...p.words.subarray(0, nv)]; if (!eyeP.includes(p)) for (const v of vs) shared.add(v); });
    const pts = [...own], du = pts.map(v => dot(sub(P(v), c0), u)), dv = pts.map(v => dot(sub(P(v), c0), up));
    const rx = Math.max(...du.map(Math.abs)), ry = Math.max(...dv.map(Math.abs));
    // the eye's middle: the old white's middle; its plane: through the rim
    const cx = (Math.max(...du) + Math.min(...du)) / 2, cy = (Math.max(...dv) + Math.min(...dv)) / 2, depth = pts.filter(v => shared.has(v)).reduce((s, v) => s + dot(sub(P(v), c0), n), 0) / Math.max(1, pts.filter(v => shared.has(v)).length);
    const c = add(add(c0, add(mul(u, cx), mul(up, cy))), mul(n, depth));
    // the layers float just above the skin round the eye (the face isn't flat: it would clip their rims)
    let lift = 0; for (let v = start; v < E; v++) { if (own.has(v)) continue; const d = sub(P(v), c), x = dot(d, u) / rx, y = dot(d, up) / ry; if (Math.hypot(x, y) < 1.35) lift = Math.max(lift, dot(d, n)); }
    // press the old white flat onto that plane, its rim on an oval (inside the first layer, which covers it)
    const L0 = layers[0] || { rx: 1, ry: 1 }, kx = L0.rx * 0.9, ky = L0.ry * 0.9;
    pts.forEach((v, j) => { const x = du[j] - cx, y = dv[j] - cy, ang = Math.atan2(y / ry, x / rx), r = Math.min(1, Math.hypot(x / rx, y / ry));
      const k = shared.has(v) ? 1 : Math.min(r, 0.9), pp = add(c, add(mul(u, rx * kx * k * Math.cos(ang)), mul(up, ry * ky * k * Math.sin(ang))));
      B.points[v * 4] = Math.round(pp[0]); B.points[v * 4 + 1] = Math.round(pp[1]); B.points[v * 4 + 2] = Math.round(pp[2]); });
    // the old iris square: the white's colour, flat under the discs
    if (whiteWord) { q.type = (q.type & 0x8000) | whiteType; q.words[4] = whiteWord[4]; }
    // the layers, each 1 unit further out
    layers.forEach((Ly, li) => {
      const seg = Ly.seg || 16, o = add(add(c, add(mul(u, (Ly.dx || 0) * rx), mul(up, (Ly.dy || 0) * ry))), mul(n, lift + 1 + li));
      const ci = E + newPts.length; newPts.push(o); const rim = [];
      for (let i = 0; i < seg; i++) { const t = i / seg * Math.PI * 2; rim.push(E + newPts.length); newPts.push(add(o, add(mul(u, Ly.rx * rx * Math.cos(t)), mul(up, Ly.ry * ry * Math.sin(t))))); }
      const col = colOf(Ly.col), lit = Ly.lit && whiteWord, type = lit ? whiteType : 0, word = lit ? ((whiteWord[4] & 0xff00) | (col & 0xff)) : ((q.words[4] & 0xff00) | (col & 0xff));
      for (let i = 0; i < seg; i++) {
        const a = ci, b2 = rim[i], c2 = rim[(i + 1) % seg], pa = newPts[a - E], pb = newPts[b2 - E], pc = newPts[c2 - E];
        const w = dot(cross(sub(pb, pa), sub(pc, pa)), n) >= 0 ? [a, b2, c2] : [a, c2, b2];
        newPolys.push({ type, words: Uint16Array.from([w[0], w[1], w[2], 0, word, q.words[5]]), blk: q.blk });
      }
    });
  }
  const k = newPts.length, shift = v => v >= E ? v + k : v;
  const P2 = new Int16Array(B.points.length + k * 4); P2.set(B.points.subarray(0, E * 4));
  newPts.forEach((v, i) => P2.set([Math.round(v[0]), Math.round(v[1]), Math.round(v[2]), B.points[start * 4 + 3]], (E + i) * 4)); P2.set(B.points.subarray(E * 4), (E + k) * 4);
  const N2 = new Int16Array(B.normals.length + k * 4); N2.set(B.normals.subarray(0, E * 4));
  const nv0 = irises[0].words[0]; for (let i = 0; i < k; i++) N2.set(B.normals.subarray(nv0 * 4, nv0 * 4 + 4), (E + i) * 4); N2.set(B.normals.subarray(E * 4), (E + k) * 4);
  let acc = 0; for (let g = 0; g < ng; g++) { const nn = G[g * 4 + 3]; if (E <= acc + nn || g === ng - 1) { G[g * 4 + 3] = nn + k; break; } acc += nn; }
  G[14 * 4 + 2] += k; for (let g = 1; g < ng; g++) G[g * 4 + 1] = shift(G[g * 4 + 1]);
  for (const p of B.polys) { const nv = (p.type & 0x8000) ? 4 : 3; for (let i = 0; i < nv; i++) p.words[i] = shift(p.words[i]); }
  for (let i = 0; i < B.lines.length; i += 4) { B.lines[i + 2] = shift(B.lines[i + 2]); B.lines[i + 3] = shift(B.lines[i + 3]); }
  for (let i = 0; i < B.spheres.length; i += 4) B.spheres[i + 2] = shift(B.spheres[i + 2]);
  B.points = P2; B.normals = N2;
  const at = Math.max(...irises.map(q => B.polys.indexOf(q))) + 1; B.polys.splice(at, 0, ...newPolys);
  return L.encodeBody(B);
};
// the styles to choose from
window.CUTE_EYE_STYLES = {
  'A · white oval, big blue iris, black pupil': [{ rx: 1.0, ry: 1.05, col: 'white', lit: true }, { rx: 0.58, ry: 0.72, dy: -0.08, col: 'iris' }, { rx: 0.3, ry: 0.38, dy: -0.08, col: 'black' }, { rx: 0.14, ry: 0.15, dx: -0.2, dy: 0.22, col: 'white', seg: 10 }],
  'B · dark bean eyes, two lights': [{ rx: 0.62, ry: 1.0, col: 'black' }, { rx: 0.2, ry: 0.22, dx: -0.15, dy: 0.42, col: 'white', seg: 10 }, { rx: 0.09, ry: 0.1, dx: 0.18, dy: -0.35, col: 'white', seg: 8 }],
  'C · round white, huge blue iris': [{ rx: 0.92, ry: 1.12, col: 'white', lit: true }, { rx: 0.72, ry: 0.88, col: 'iris' }, { rx: 0.56, ry: 0.5, dy: -0.32, col: [70, 150, 215] }, { rx: 0.36, ry: 0.44, col: 'black' }, { rx: 0.18, ry: 0.18, dx: -0.24, dy: 0.32, col: 'white', seg: 10 }, { rx: 0.08, ry: 0.08, dx: 0.22, dy: -0.28, col: 'white', seg: 8 }],
  'D · tall oval, blue pupil fills it': [{ rx: 0.78, ry: 1.15, col: 'white', lit: true }, { rx: 0.62, ry: 0.92, dy: -0.1, col: 'iris' }, { rx: 0.17, ry: 0.2, dx: -0.18, dy: 0.3, col: 'white', seg: 10 }],
};
// D, with no highlight, and variations on it
window.CUTE_EYE_D = {
  'D1 · as D, no highlight': [{ rx: 0.78, ry: 1.15, col: 'white', lit: true }, { rx: 0.62, ry: 0.92, dy: -0.1, col: 'iris' }],
  'D2 · thin ring, blue fills': [{ rx: 0.78, ry: 1.15, col: 'white', lit: true }, { rx: 0.7, ry: 1.04, dy: -0.06, col: 'iris' }],
  'D3 · thick ring, smaller blue': [{ rx: 0.84, ry: 1.15, col: 'white', lit: true }, { rx: 0.5, ry: 0.76, dy: -0.14, col: 'iris' }],
  'D4 · brighter blue': [{ rx: 0.78, ry: 1.15, col: 'white', lit: true }, { rx: 0.62, ry: 0.92, dy: -0.1, col: [55, 135, 205] }],
  'D5 · rounder, wider': [{ rx: 0.95, ry: 1.1, col: 'white', lit: true }, { rx: 0.78, ry: 0.9, dy: -0.08, col: 'iris' }],
  'D6 · two-tone blue': [{ rx: 0.78, ry: 1.15, col: 'white', lit: true }, { rx: 0.62, ry: 0.92, dy: -0.1, col: 'iris' }, { rx: 0.48, ry: 0.42, dy: -0.42, col: [70, 150, 215] }],
};
'ok';
