/* --- Editing models (BODY.HQR) ---
   Every field edited here has a fixed place in the body, so a model is changed in place and its size
   never moves: a face's colour (the low byte of its colour word; the engine masks the high byte away,
   Fill_Poly), a sphere's colour, type and radius, a line's colour, and point positions. Points are moved
   in the rest pose, where a group only adds its pivot's position, so a world move is the same local move.
   The normals of the faces around moved points are worked out again from the new shape, each kept at the
   length it was stored with (the length caps how bright a face gets) and on the side it faced. */
const modelEdit = { on: false, tool: 'paint', colour: 0, from: null, sel: new Set(), undo: [], redo: [], orig: new Map(), sphere: -1, drag: null };
const modelKey = it => `${it.archive.name}#${it.entry.index}`;
const editedItem = () => state.list[state.selected];
function polyFaceNormal(W, verts) {
  const [a, b, c] = verts.map(v => [W[v * 3], W[v * 3 + 1], W[v * 3 + 2]]);
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
  return l ? n.map(x => x / l) : null;
}
// move points by d (rest pose), then redo the normals that depend on them; returns a new copy of the bytes
function moveBodyPoints(bytes, idx, d) {
  const out = bytes.slice(), dv = new DataView(out.buffer), b0 = parseBody(out), h = b0.header;
  const c16 = v => Math.max(-32768, Math.min(32767, Math.round(v)));
  for (const p of idx) for (let k = 0; k < 3; k++) { const o = h.off_points + p * 8 + k * 2; dv.setInt16(o, c16(dv.getInt16(o, true) + d[k]), true); }
  const b = parseBody(out), W = b.world, moved = new Set(idx);
  const touched = b.polys.filter(p => p.verts.some(v => moved.has(v)));
  const verts = new Set(touched.flatMap(p => p.verts)), around = new Map();
  for (const p of b.polys) for (const v of p.verts) if (verts.has(v)) { if (!around.has(v)) around.set(v, []); around.get(v).push(p); }
  const write = (off, old, n) => { const len = Math.hypot(...old); if (!len || !n) return; const dot = n[0] * old[0] + n[1] * old[1] + n[2] * old[2], s = dot < 0 ? -len : len; for (let k = 0; k < 3; k++) dv.setInt16(off + k * 2, c16(n[k] * s), true); };
  for (const v of verts) {
    if (v >= h.nb_normals) continue;
    const old = [b.normalsRaw[v * 3], b.normalsRaw[v * 3 + 1], b.normalsRaw[v * 3 + 2]], sum = [0, 0, 0];
    for (const p of around.get(v)) { const n = polyFaceNormal(W, p.verts); if (!n) continue; const sg = n[0] * old[0] + n[1] * old[1] + n[2] * old[2] < 0 ? -1 : 1; for (let k = 0; k < 3; k++) sum[k] += n[k] * sg; }
    const l = Math.hypot(...sum); write(h.off_normals + v * 8, old, l ? sum.map(x => x / l) : null);
  }
  for (const p of touched) {
    if (!FLAT_TYPES.has(p.rtype) || p.normal < h.nb_points) continue;
    const k = p.normal - h.nb_points; if (k >= h.nb_normFaces) continue;
    write(h.off_normFaces + k * 8, [b.faceNormalsRaw[k * 3], b.faceNormalsRaw[k * 3 + 1], b.faceNormalsRaw[k * 3 + 2]], polyFaceNormal(W, p.verts));
  }
  return out;
}
