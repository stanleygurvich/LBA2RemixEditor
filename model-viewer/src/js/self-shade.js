/* --- Self shade (Art): each island object's own creases darker, baked once per model. Its faces are put into a coarse
   3D grid of filled cells; from every corner (its place and its normal) 32 rays go out over the half-sphere it faces,
   marched through the grid up to about a third of the model's size; the more of them run into the model itself (the
   nearer, the more), the more shut in it is: aOcc, 0–1, a vertex attribute (models without it: 0, as before). The sky's
   light is cut by it most, the sun's and lamps' a little. Baked a few models a frame; it rides with the model, so a
   model that moves or turns keeps it. See-through faces don't shut anything in. --- */
const selfAO = { dirs: null, budget: 8 };
function selfAODirs() {   // 32 directions over the half-sphere round +z, denser toward its top (cosine-weighted)
  if (selfAO.dirs) return selfAO.dirs;
  const d = [], n = 32, ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, r = Math.sqrt(u), a = i * ga; d.push(r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)); }
  return selfAO.dirs = Float32Array.from(d);
}
function bakeSelfAO(bm) {
  const geos = (bm && bm.g || []).filter(Boolean); if (!geos.length) return;
  // the grid: its cells about 1/80 of the model (not under 16 units)
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const g of geos) { const P = g.attributes.position.array; for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { if (P[i + k] < mn[k]) mn[k] = P[i + k]; if (P[i + k] > mx[k]) mx[k] = P[i + k]; } }
  const ext = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2], 1), cell = Math.max(ext / 80, 16), pad = 2;
  const nx = Math.ceil((mx[0] - mn[0]) / cell) + 2 * pad + 1, ny = Math.ceil((mx[1] - mn[1]) / cell) + 2 * pad + 1, nz = Math.ceil((mx[2] - mn[2]) / cell) + 2 * pad + 1;
  const G = new Uint8Array(nx * ny * nz), ox = mn[0] - pad * cell, oy = mn[1] - pad * cell, oz = mn[2] - pad * cell;
  const mark = (x, y, z) => { const i = Math.floor((x - ox) / cell), j = Math.floor((y - oy) / cell), k = Math.floor((z - oz) / cell); if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) G[(k * ny + j) * nx + i] = 1; };
  const solid = geos[0];   // (geos[1]: the see-through faces: they shut nothing in)
  { const P = solid.attributes.position.array;
    for (let t = 0; t < P.length; t += 9) {   // each face sampled finer than a cell
      const ax = P[t], ay = P[t + 1], az = P[t + 2], bx = P[t + 3] - ax, by = P[t + 4] - ay, bz = P[t + 5] - az, cx = P[t + 6] - ax, cy = P[t + 7] - ay, cz = P[t + 8] - az;
      const L = Math.max(Math.hypot(bx, by, bz), Math.hypot(cx, cy, cz), Math.hypot(cx - bx, cy - by, cz - bz)), n = Math.min(Math.ceil(L / (cell * 0.5)), 400);
      for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) { const u = a / n, v = b / n; mark(ax + bx * u + cx * v, ay + by * u + cy * v, az + bz * u + cz * v); }
    } }
  const D = Math.min(Math.max(ext * 0.33, 150), 1400), step = cell * 0.7, start = cell * 1.6, dirs = selfAODirs(), nd = dirs.length / 3;
  const occAt = (px, py, pz, nX, nY, nZ, seed) => {
    // a frame round the normal, turned by a little per corner (no banding between neighbours)
    let tx = Math.abs(nX) < 0.9 ? 1 : 0, ty = tx ? 0 : 1, tz = 0; const d0 = tx * nX + ty * nY; tx -= nX * d0; ty -= nY * d0; tz -= nZ * d0;
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const bx = nY * tz - nZ * ty, by = nZ * tx - nX * tz, bz = nX * ty - nY * tx, rot = seed * 2.399, cr = Math.cos(rot), sr = Math.sin(rot);
    let occ = 0;
    for (let r = 0; r < nd; r++) {
      const lx = dirs[r * 3] * cr - dirs[r * 3 + 1] * sr, ly = dirs[r * 3] * sr + dirs[r * 3 + 1] * cr, lz = dirs[r * 3 + 2];
      const dx = tx * lx + bx * ly + nX * lz, dy = ty * lx + by * ly + nY * lz, dz = tz * lx + bz * ly + nZ * lz;
      for (let s = start; s < D; s += step) {
        const x = px + nX * cell * 0.6 + dx * s, y = py + nY * cell * 0.6 + dy * s, z = pz + nZ * cell * 0.6 + dz * s;
        const i = Math.floor((x - ox) / cell), j = Math.floor((y - oy) / cell), k = Math.floor((z - oz) / cell);
        if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) break;
        if (G[(k * ny + j) * nx + i]) { const f = s / D; occ += 1 - f * f; break; }
      }
    }
    return occ / nd;
  };
  for (const g of geos) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, n = P.length / 3, out = new Float32Array(n), memo = new Map();
    if (g !== solid) { g.setAttribute('aOcc', new THREE.Float32BufferAttribute(out, 1)); continue; }
    for (let v = 0; v < n; v++) {
      let nX = N[v * 3], nY = N[v * 3 + 1], nZ = N[v * 3 + 2]; const l = Math.hypot(nX, nY, nZ); if (l < 1e-6) continue;   // unlit faces: nothing
      nX /= l; nY /= l; nZ /= l;
      const key = `${Math.round(P[v * 3])},${Math.round(P[v * 3 + 1])},${Math.round(P[v * 3 + 2])},${Math.round(nX * 50)},${Math.round(nY * 50)},${Math.round(nZ * 50)}`;
      let o = memo.get(key); if (o === undefined) { o = occAt(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], nX, nY, nZ, memo.size); memo.set(key, o); }
      out[v] = Math.min(1, o * 1.6);   // a corner half shut in reads as quite dark
    }
    g.setAttribute('aOcc', new THREE.Float32BufferAttribute(out, 1));
  }
}
// every frame: a few models more, the island's own and the kitbash parts', ~8 ms at most
function selfAOFrame() {
  if (state.mode !== 'isle' || !state.isleShown || skyU.uSelfAO.value <= 0) return;
  const t0 = performance.now(), isle = state.isleShown;
  for (const map of [isle.bodies, kitEdit && kitEdit.geo]) {
    if (!map) continue;
    for (const bm of map.values()) {
      if (!bm || !bm.g || bm.aoDone === bm.g[0]) continue;
      try { bakeSelfAO(bm); } catch (err) { console.warn('self shade', err); }
      bm.aoDone = bm.g[0];
      if (performance.now() - t0 > selfAO.budget) return;
    }
  }
}

