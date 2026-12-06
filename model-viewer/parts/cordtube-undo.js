// Takes cordTube's tube back out: its points and faces gone, the game's 7 cord lines back (in their order, so the model is
// as it was before, byte for byte — checked by building the tube again and comparing).
// window.cordTubeUndo(L, bytes, loop, faces) → bytes   (loop: the cord's points in order, as cordTube reported them)
window.cordTubeUndo = (L, bytes, pairs, nFaces) => {
  const B = L.bodyParts(bytes), N = B.points.length / 4, nvOf = t => (t & 0x8000) ? 4 : 3;
  const tube = B.polys.slice(B.polys.length - nFaces);
  if (!tube.every(p => p.type === 0x8004 && p.words[4] === (96 | 0x0600))) throw new Error('the last faces are not the tube');
  const T = new Set(); for (const p of tube) for (let k = 0; k < 4; k++) T.add(p.words[k]);
  const rest = B.polys.slice(0, B.polys.length - nFaces);
  for (const p of rest) for (let k = 0; k < nvOf(p.type); k++) if (T.has(p.words[k])) throw new Error('a tube point is used elsewhere');
  const oldToNew = new Int32Array(N).fill(-1); let at = 0; for (let i = 0; i < N; i++) if (!T.has(i)) oldToNew[i] = at++;
  const M = at, G = B.groups.length / 4, pts = new Int16Array(M * 4), nrm = new Int16Array(M * 4), hasN = B.normals.length / 4 >= N;
  for (let i = 0; i < N; i++) if (oldToNew[i] >= 0) { pts.set(B.points.subarray(i * 4, i * 4 + 4), oldToNew[i] * 4); if (hasN) nrm.set(B.normals.subarray(i * 4, i * 4 + 4), oldToNew[i] * 4); }
  { let p = 0; for (let g = 0; g < G; g++) { const nb = B.groups[g * 4 + 2], nbN = B.groups[g * 4 + 3]; let gone = 0; for (let k = 0; k < nb; k++, p++) if (T.has(p)) gone++;
    B.groups[g * 4 + 1] = g ? oldToNew[B.groups[g * 4 + 1]] : B.groups[g * 4 + 1]; B.groups[g * 4 + 2] = nb - gone; B.groups[g * 4 + 3] = nbN === nb ? nbN - gone : nbN; } }
  rest.forEach(p => { const w = p.words = p.words.slice(); for (let k = 0; k < nvOf(p.type); k++) w[k] = oldToNew[w[k]]; w[5] = w[5] < N ? oldToNew[w[5]] : w[5] - N + M; });
  for (let i = 0; i < B.spheres.length / 4; i++) B.spheres[i * 4 + 2] = oldToNew[B.spheres[i * 4 + 2]];
  B.lines = Uint16Array.from(pairs.flatMap(([a, c]) => [0, 107, a, c]));
  B.points = pts; if (hasN) B.normals = nrm; B.polys = rest;
  const out = L.encodeBody(B); L.parseBody(out); return out;
};
'ok';
