import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the lagoon built faster, the same lagoon: coral heads asked by squared distance (only the near ones need a root and an
#     exp), the floor's colours without arrays per channel, the floor's points and faces in typed arrays, the squares to
#     build found by a running sweep instead of stamping a 18 x 18 block round every painted one ---
P.one("""  for (const b of bommies) { const r = Math.hypot(x - b[0], z - b[1]) / b[2]; if (r < 2) h = Math.max(h, -D * (1 - b[3] * Math.exp(-r * r * 1.6))); }   // coral heads""",
      """  for (const b of bommies) { const dx = x - b[0], dz = z - b[1], t = (dx * dx + dz * dz) / (b[2] * b[2]); if (t < 4) h = Math.max(h, -D * (1 - b[3] * Math.exp(-t * 1.6))); }   // coral heads (within twice their size)""")
P.one("""  const need = new Uint8Array((NX + 1) * (NZ + 1));   // a square is built where any corner is painted, and one round it
  const KM = Math.ceil(3000 / st);   // the floor built this far past the paint: sloping on down to the deep floor, so from under the water it doesn't end in a cliff
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * (NX + 1) + i; if (Math.max(Mv[k], Mv[k + 1], Mv[k + NX + 1], Mv[k + NX + 2]) >= 0.005) for (let b = -KM; b <= KM + 1; b++) for (let a = -KM; a <= KM + 1; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii <= NX && jj <= NZ) need[jj * (NX + 1) + ii] = 1; } }""",
      """  const need = new Uint8Array((NX + 1) * (NZ + 1));   // a square is built where any corner is painted, and one round it
  const KM = Math.ceil(3000 / st);   // the floor built this far past the paint: sloping on down to the deep floor, so from under the water it doesn't end in a cliff
  { // every point within -KM…KM+1 (across and down) of a painted square: along the rows, then down the columns
    const W1 = NX + 1, rowNeed = new Uint8Array(W1 * (NZ + 1));
    for (let j = 0; j < NZ; j++) { let upto = -1; for (let i = 0; i < NX; i++) { const k = j * W1 + i; if (!(Math.max(Mv[k], Mv[k + 1], Mv[k + W1], Mv[k + W1 + 1]) >= 0.005)) continue;
      for (let a = Math.max(i - KM, upto + 1, 0), e = Math.min(i + KM + 1, NX); a <= e; a++) rowNeed[j * W1 + a] = 1; upto = Math.max(upto, Math.min(i + KM + 1, NX)); } }
    for (let i = 0; i <= NX; i++) { let upto = -1; for (let j = 0; j < NZ; j++) { if (!rowNeed[j * W1 + i]) continue;
      for (let b = Math.max(j - KM, upto + 1, 0), e = Math.min(j + KM + 1, NZ); b <= e; b++) need[b * W1 + i] = 1; upto = Math.max(upto, Math.min(j + KM + 1, NZ)); } }
  }""")
P.one("""  const pos = [], col = [], at = (i, j) => [x0 + i * st, H[j * (NX + 1) + i], z0 + j * st];
  const colAt = (x, y, z) => {
    const d = Y_SEA - y, m = lagMaskAt(M, x, z), n = lagNoise(x / 380, z / 380), g = lagFbm(x / 1500 + 11, z / 1500 + 4);
    let c = [0.86, 0.8, 0.62].map(v => v * (0.88 + 0.22 * n));
    if (g > 0.6 && m > 0.5 && d > 120) c = c.map((v, k) => v + ([0.26, 0.42, 0.2][k] - v) * Math.min(1, (g - 0.6) * 6));
    const rb = (C.rim ?? 0.3) * Math.exp(-(((m - 0.4) / 0.14) ** 2)); c = c.map((v, k) => v + ([0.66, 0.55, 0.5][k] - v) * rb);
    return c.map(v => v * (0.6 + 0.4 * lagSm(0.05, 0.5, m)));
  };
  const vix = new Int32Array((NX + 1) * (NZ + 1)).fill(-1), idx = [], vtx = k => { if (vix[k] < 0) { const P = at(k % (NX + 1), Math.floor(k / (NX + 1))); vix[k] = pos.length / 3; pos.push(...P); col.push(...colAt(P[0], P[1], P[2])); } return vix[k]; };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * (NX + 1) + i; if (!(need[k] && need[k + 1] && need[k + NX + 1] && need[k + NX + 2])) continue;
    const a = vtx(k), b = vtx(k + 1), c = vtx(k + NX + 2), d = vtx(k + NX + 1); idx.push(a, d, c, a, c, b);
  }
  const bedG = new THREE.BufferGeometry(); bedG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bedG.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); bedG.setIndex(idx); bedG.computeVertexNormals();""",
      """  const colAt = (x, y, z) => {
    const d = Y_SEA - y, m = lagMaskAt(M, x, z), n = lagNoise(x / 380, z / 380), g = lagFbm(x / 1500 + 11, z / 1500 + 4), f = 0.88 + 0.22 * n;
    let r = 0.86 * f, gg = 0.8 * f, b = 0.62 * f;
    if (g > 0.6 && m > 0.5 && d > 120) { const t = Math.min(1, (g - 0.6) * 6); r += (0.26 - r) * t; gg += (0.42 - gg) * t; b += (0.2 - b) * t; }
    const rb = (C.rim ?? 0.3) * Math.exp(-(((m - 0.4) / 0.14) ** 2)); r += (0.66 - r) * rb; gg += (0.55 - gg) * rb; b += (0.5 - b) * rb;
    const s = 0.6 + 0.4 * lagSm(0.05, 0.5, m); return [r * s, gg * s, b * s];
  };
  const NV = (NX + 1) * (NZ + 1), pos = new Float32Array(NV * 3), col = new Float32Array(NV * 3), idx = new Uint32Array(NX * NZ * 6); let nv = 0, ni = 0;
  const vix = new Int32Array(NV).fill(-1), vtx = k => { if (vix[k] < 0) { const x = x0 + (k % (NX + 1)) * st, y = H[k], z = z0 + Math.floor(k / (NX + 1)) * st, c = colAt(x, y, z), o = nv * 3; vix[k] = nv++; pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; col[o] = c[0]; col[o + 1] = c[1]; col[o + 2] = c[2]; } return vix[k]; };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * (NX + 1) + i; if (!(need[k] && need[k + 1] && need[k + NX + 1] && need[k + NX + 2])) continue;
    const a = vtx(k), b = vtx(k + 1), c = vtx(k + NX + 2), d = vtx(k + NX + 1); idx[ni++] = a; idx[ni++] = d; idx[ni++] = c; idx[ni++] = a; idx[ni++] = c; idx[ni++] = b;
  }
  const bedG = new THREE.BufferGeometry(); bedG.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, nv * 3), 3)); bedG.setAttribute('color', new THREE.BufferAttribute(col.slice(0, nv * 3), 3)); bedG.setIndex(new THREE.BufferAttribute(idx.slice(0, ni), 1)); bedG.computeVertexNormals();""")
P.one("""      let w = 0.25 + 1.6 * (C.rim ?? 0.3) * Math.exp(-(((m - 0.45) / 0.15) ** 2)); for (const b of bommies) w += 1.2 * Math.exp(-((Math.hypot(x - b[0], z - b[1]) / b[2]) ** 2));""",
      """      let w = 0.25 + 1.6 * (C.rim ?? 0.3) * Math.exp(-(((m - 0.45) / 0.15) ** 2)); for (const b of bommies) { const dx = x - b[0], dz = z - b[1], t = (dx * dx + dz * dz) / (b[2] * b[2]); if (t < 40) w += 1.2 * Math.exp(-t); }   // (farther: under w's last digit)""")
P.save()
