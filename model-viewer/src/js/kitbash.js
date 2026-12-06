/* --- Kitbash: a tray of parts cut from any model (any island's .OBL, picked in the model editor), placed into a kit
   where you click, turned on any axis, bars between two points, and written into the island as models of its own.
   A cut part is a model of its own (a body with only the picked faces, lines and spheres, its points recentred so its
   bottom middle is its origin). The game turns objects only around Y: a part turned on X or Z gets the turn built
   into its points when the kit is written in. Parts from another island lose their textures (each island's objects
   share that island's one texture page): their faces become flat faces of their own colour. --- */
const TEX_WORD = t => (t & 0x4000) ? ((t & 0x8000) ? 7 : 3) : ((t & 0xff) <= 7 ? -1 : ((t & 0x8000) ? 14 : 3));   // which word holds the texture
kitStore.tray = kitStore.tray || [];
// a model of only the picked faces, lines and spheres (sel: { polys, lines, spheres } Sets, or null for all of it)
function extractBody(bytes, sel, recentre, pose) {
  const B = bodyParts(bytes), body = parseBody(bytes), N = B.points.length / 4, W = pose ? pose.P : body.world;
  const map = new Map(), order = [], use = i => { if (!map.has(i)) { map.set(i, order.length); order.push(i); } return map.get(i); };
  const nfMap = new Map(), nfOrder = [], txMap = new Map(), txOrder = [], polys = [];
  B.polys.forEach((q, i) => {
    if (sel && !sel.polys.has(i)) return;
    const w = Array.from(q.words), nv = (q.type & 0x8000) ? 4 : 3;
    for (let k = 0; k < nv; k++) w[k] = use(w[k]);
    polys.push({ type: q.type, words: w, blk: q.blk, n5: q.words[5] });
  });
  const lines = [], spheres = [];
  for (let i = 0; i < B.lines.length / 4; i++) if (!sel || (sel.lines && sel.lines.has(i))) lines.push(B.lines[i * 4], B.lines[i * 4 + 1], use(B.lines[i * 4 + 2]), use(B.lines[i * 4 + 3]));
  for (let i = 0; i < B.spheres.length / 4; i++) if (!sel || (sel.spheres && sel.spheres.has(i))) spheres.push(B.spheres[i * 4], B.spheres[i * 4 + 1], use(B.spheres[i * 4 + 2]), B.spheres[i * 4 + 3]);
  if (!polys.length && !lines.length && !spheres.length) throw new Error('nothing picked');
  for (const p of polys) {   // a point's own normal (its number), or a face normal
    if (p.n5 < N) p.words[5] = use(p.n5);
    else { const f = p.n5 - N; if (!nfMap.has(f)) { nfMap.set(f, nfOrder.length); nfOrder.push(f); } p.fn = nfMap.get(f); }
    const tw = TEX_WORD(p.type); if (tw >= 0) { const t = p.words[tw]; if (!txMap.has(t)) { txMap.set(t, txOrder.length); txOrder.push(t); } p.words[tw] = txMap.get(t); }
  }
  const M = order.length; if (M > MAX_BODY_POINTS) throw new Error(`${M} points: the game draws at most ${MAX_BODY_POINTS}`);
  for (const p of polys) if (p.fn !== undefined) p.words[5] = M + p.fn;
  const pts = new Int16Array(M * 4), nrm = new Int16Array(M * 4), bb = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  order.forEach((i, j) => { const x = W[i * 3], y = W[i * 3 + 1], z = W[i * 3 + 2]; bb[0] = Math.min(bb[0], x); bb[1] = Math.max(bb[1], x); bb[2] = Math.min(bb[2], y); bb[3] = Math.max(bb[3], y); bb[4] = Math.min(bb[4], z); bb[5] = Math.max(bb[5], z); });
  const o = recentre ? [Math.round((bb[0] + bb[1]) / 2), Math.round(bb[2]), Math.round((bb[4] + bb[5]) / 2)] : [0, 0, 0];
  order.forEach((i, j) => {
    pts[j * 4] = Math.round(W[i * 3] - o[0]); pts[j * 4 + 1] = Math.round(W[i * 3 + 1] - o[1]); pts[j * 4 + 2] = Math.round(W[i * 3 + 2] - o[2]);
    if (i < B.normals.length / 4) for (let k = 0; k < 4; k++) nrm[j * 4 + k] = pose && k < 3 && pose.NR ? Math.round(pose.NR[i * 3 + k]) : B.normals[i * 4 + k];
  });
  const nfs = []; for (const f of nfOrder) for (let k = 0; k < 4; k++) nfs.push(pose && k < 3 && pose.F ? Math.round(pose.F[f * 3 + k]) : B.normFaces[f * 4 + k]);
  const out = encodeBody({ info: 16 | (B.info & (1024 | 512)), bbox: [bb[0] - o[0], bb[1] - o[0], bb[2] - o[1], bb[3] - o[1], bb[4] - o[2], bb[5] - o[2]].map(Math.round),
    groups: Uint16Array.from([B.groups.length ? B.groups[0] : 0, 0, M, M]), points: pts, normals: nrm, normFaces: Int16Array.from(nfs),
    polys: polys.map(p => ({ type: p.type, words: p.words, blk: p.blk })), lines: Uint16Array.from(lines), spheres: Uint16Array.from(spheres),
    textures: Uint32Array.from(txOrder.map(t => B.textures[t])) });
  parseBody(out);   // reads back, or this throws
  return { bytes: out, faces: polys.length, lines: lines.length / 4, spheres: spheres.length / 4, textured: txOrder.length > 0, offset: o };
}
// textured faces as flat faces of their own colour (for another island's texture page); returns the bytes and how many
function flattenBody(bytes) {
  const B = bodyParts(bytes); let n = 0;
  const polys = B.polys.map(q => {
    if (TEX_WORD(q.type) < 0) return q;
    n++; const w = q.words, quad = !!(q.type & 0x8000);   // every textured layout keeps the colour in word 4 and the normal in word 5
    return { type: (quad ? 0x8000 : 0) | 1, words: quad ? [w[0], w[1], w[2], w[3], w[4], w[5]] : [w[0], w[1], w[2], 0, w[4], w[5]], blk: 'flat' + q.blk };
  });
  if (!n) return { bytes, n: 0 };
  const out = encodeBody({ ...B, polys, textures: new Uint32Array(0) }); parseBody(out);
  return { bytes: out, n };
}
