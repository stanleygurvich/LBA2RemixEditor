/* --- Twinsen's eyes, oval: his body draws each eye as a small flat square (two dark quads of colour 197 on the head
   bone, ringed by skin triangles). Each becomes a smooth oval (a 12-sided fan, a little taller than wide, in the same
   colour, a unit in front of where the square was), and the square takes the skin's colour under it. The new points go
   into the head bone itself (so the head carries them; the bones after it, and every face, line and ball pointing past
   them, are renumbered); the face normals stay as they were. Done once: a body that has its ovals is left alone. --- */
function ovalEyes(bytes, opt = {}) {
  const B = bodyParts(bytes), b = parseBody(bytes), pg = b.pointGroup, G = B.groups, ng = G.length / 4;
  const isEye = p => (p.type & 0x7fff) === 0 && (p.type & 0x8000) && (p.words[4] & 0xff) === 197;
  const eyes = B.polys.map((p, i) => [p, i]).filter(([p]) => isEye(p) && [0, 1, 2, 3].every(k => pg[p.words[k]] === 14));
  if (B.polys.some(p => p.tag === 'oval' || ((p.type & 0x7fff) === 0 && !(p.type & 0x8000) && (p.words[4] & 0xff) === 197))) return bytes;   // has them already
  if (eyes.length !== 2) throw new Error(`his eyes are not where they were expected (found ${eyes.length})`);
  // where the head bone's points end: the new ones go there
  let start = 0; for (let g = 0; g < 14; g++) start += G[g * 4 + 2];
  const E = start + G[14 * 4 + 2], seg = opt.seg || 12, wide = opt.wide ?? 0.85, tall = opt.tall ?? 1.15;
  const L = k => [B.points[k * 4], B.points[k * 4 + 1], B.points[k * 4 + 2]];
  const sub = (a, c) => a.map((v, i) => v - c[i]), add = (a, c) => a.map((v, i) => v + c[i]), mul = (a, k) => a.map(v => v * k);
  const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
  const norm = a => { const l = Math.hypot(...a) || 1; return mul(a, 1 / l); };
  const newPts = [], newPolys = [], skinLow = 218;
  for (const [p] of eyes) {
    const V = [0, 1, 2, 3].map(k => L(p.words[k])), c = mul(V.reduce((s2, v) => add(s2, v), [0, 0, 0]), 0.25);
    // its own across (the edge nearest the x axis) and up (nearest y), and its face (out of his head: toward +z)
    const edges = [sub(V[1], V[0]), sub(V[2], V[1]), sub(V[3], V[2]), sub(V[0], V[3])];
    const across = norm(edges.reduce((best, e) => Math.abs(e[0]) > Math.abs(best[0]) ? e : best)), upE = edges.reduce((best, e) => Math.abs(e[1]) > Math.abs(best[1]) ? e : best);
    let n = norm(cross(across, upE)); if (n[2] < 0) n = mul(n, -1);
    const up = norm(cross(n, across)), u = norm(cross(up, n));
    const hw = Math.max(...V.map(v => Math.abs(dot(sub(v, c), u)))), hh = Math.max(...V.map(v => Math.abs(dot(sub(v, c), up))));
    const a = hw * wide, h = hh * tall, front = add(c, n);
    const ci = E + newPts.length; newPts.push(front);
    const rim = []; for (let i = 0; i < seg; i++) { const t = i / seg * Math.PI * 2; rim.push(E + newPts.length); newPts.push(add(front, add(mul(u, a * Math.cos(t)), mul(up, h * Math.sin(t))))); }
    for (let i = 0; i < seg; i++) {
      const A = ci, B2 = rim[i], C = rim[(i + 1) % seg], pa = newPts[A - E], pb = newPts[B2 - E], pc = newPts[C - E];
      const w = dot(cross(sub(pb, pa), sub(pc, pa)), n) >= 0 ? [A, B2, C] : [A, C, B2];   // facing out
      newPolys.push({ type: p.type & 0x7fff, words: Uint16Array.from([w[0], w[1], w[2], 0, p.words[4], p.words[5]]), blk: p.blk, tag: 'oval' });
    }
    // the square under it: drawn as the white round it (the whites' own type and colour), hidden under the oval
    const wp = B.polys.find(q => (q.words[4] & 0xff) === skinLow && (q.type & 0x7fff) >= 1 && (q.type & 0x7fff) <= 7);
    if (wp) { p.type = (p.type & 0x8000) | (wp.type & 0x7fff); p.words[4] = wp.words[4]; } else p.words[4] = (p.words[4] & 0xff00) | skinLow;
    // the white of the eye: its rim points (shared with the skin round it) put on an oval round the eye, each keeping
    // its angle round the middle and its depth, so the eye's outline is a smooth oval instead of an angular one
    const own = new Set(), shared = new Set();
    B.polys.forEach(q => { const nvx = (q.type & 0x8000) ? 4 : 3, vs = [...q.words.subarray(0, nvx)]; const white = (q.words[4] & 0xff) === skinLow || (q.words[4] & 0xff) === 197;
      const near = vs.every(v => pg[v] === 14 && Math.hypot(...sub(L(v), c).slice(0, 2)) < 45); for (const v of vs) ((white && near) ? own : shared).add(v); });
    const rimPts = [...own].filter(v => shared.has(v));
    if (rimPts.length >= 5) {
      const du = rimPts.map(v => dot(sub(L(v), c), u)), dv = rimPts.map(v => dot(sub(L(v), c), up));
      const rx = Math.max(...du.map(Math.abs)) * (opt.whiteW ?? 0.92), ry = Math.max(...dv.map(Math.abs)) * (opt.whiteH ?? 0.95);
      rimPts.forEach((v, j) => { const ang = Math.atan2(dv[j] / ry, du[j] / rx), depth = dot(sub(L(v), c), n);
        const q = add(c, add(add(mul(u, rx * Math.cos(ang)), mul(up, ry * Math.sin(ang))), mul(n, depth)));
        B.points[v * 4] = Math.round(q[0]); B.points[v * 4 + 1] = Math.round(q[1]); B.points[v * 4 + 2] = Math.round(q[2]); });
    }
  }
  const k = newPts.length;
  // the points: into the head bone, after its own; everything pointing past them moves on by k
  const shift = v => v >= E ? v + k : v;
  const P2 = new Int16Array(B.points.length + k * 4); P2.set(B.points.subarray(0, E * 4));
  newPts.forEach((v, i) => P2.set([Math.round(v[0]), Math.round(v[1]), Math.round(v[2]), B.points[start * 4 + 3]], (E + i) * 4));
  P2.set(B.points.subarray(E * 4), (E + k) * 4);
  const N2 = new Int16Array(B.normals.length + k * 4); N2.set(B.normals.subarray(0, E * 4));
  const nv = eyes[0][0].words[0]; for (let i = 0; i < k; i++) N2.set(B.normals.subarray(nv * 4, nv * 4 + 4), (E + i) * 4);
  N2.set(B.normals.subarray(E * 4), (E + k) * 4);
  // the normals' own grouping (each bone turns a run of them): the run that holds index E takes the k new ones
  let acc = 0; for (let g = 0; g < ng; g++) { const nn = G[g * 4 + 3]; if (E <= acc + nn || g === ng - 1) { G[g * 4 + 3] = nn + k; break; } acc += nn; }
  G[14 * 4 + 2] += k;
  for (let g = 1; g < ng; g++) G[g * 4 + 1] = shift(G[g * 4 + 1]);
  for (const q of B.polys) { const nvx = (q.type & 0x8000) ? 4 : 3; for (let i = 0; i < nvx; i++) q.words[i] = shift(q.words[i]); }
  for (const q of newPolys) for (let i = 0; i < 3; i++) if (q.words[i] >= E + k) q.words[i] = shift(q.words[i]);
  for (let i = 0; i < B.lines.length; i += 4) { B.lines[i + 2] = shift(B.lines[i + 2]); B.lines[i + 3] = shift(B.lines[i + 3]); }
  for (let i = 0; i < B.spheres.length; i += 4) B.spheres[i + 2] = shift(B.spheres[i + 2]);
  B.points = P2; B.normals = N2;
  // the ovals drawn right after the squares they cover
  const at = Math.max(...eyes.map(([, i]) => i)) + 1; B.polys.splice(at, 0, ...newPolys);
  return encodeBody(B);
}

// the frame cost readout times these on their own (inside the frame's logic)
renderLampShadows = profWrap('lamp shadows (4 maps)', renderLampShadows); bakeGroundShade = profWrap('shade bake: broad', bakeGroundShade); bakeFineAO = profWrap('shade bake: sharp', bakeFineAO);
selfAOFrame = profWrap('self shade bake', selfAOFrame); grassFrame = profWrap('grass (placing, wind)', grassFrame); playFrame = profWrap('play (Twinsen, actors)', playFrame);
emittersFrame = profWrap('emitters', emittersFrame); atmoFrame = profWrap('sky and time of day', atmoFrame); rainFrame = profWrap('rain', rainFrame); sandFrame = profWrap('sand (footprints)', sandFrame);
heroSpotSync = profWrap('placed Twinsen', heroSpotSync); isleLampFrame = profWrap('lamps (choosing, lights)', isleLampFrame);
opt('profGo').addEventListener('click', async () => { if (prof.running) return; opt('profGo').disabled = true; profShow(null); try { profShow(await measureFrames()); } finally { opt('profGo').disabled = false; } });
opt('profBtn').addEventListener('click', () => { const p = opt('profPanel'); p.hidden = !p.hidden; const vm = opt('viewMenu'); if (vm) vm.open = false; });
opt('profClose').addEventListener('click', () => { opt('profPanel').hidden = true; });

