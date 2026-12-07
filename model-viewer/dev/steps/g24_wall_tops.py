import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the tops of thin walls as one surface each, read from the art: a wall one cell thick (the rooms' walls, the rounded
#     cutaways) is the slab between its two faces, under a top line H along it. H comes from the picture itself: at each
#     screen column the wall's topmost pixel is its top's back edge (or, where the top rises steeply away from you, its
#     front edge), which gives the height there exactly. Then every pixel of the wall's top cells is where its view ray
#     meets that slab: on the front face (as before), or on the top, which faces up and turns as H climbs or falls (an
#     arc's moulding follows its curve instead of being lit in facets cell by cell), rounded a little across the wall and
#     over its front edge. Its depth goes into the bake, so shadows, corners and lamps take the same surface ---
P.one("""// a brick drawn lower or thinner than its cube""", """function wallTops(r, x0, y0, w, h, BK, D0, AL) {
  const V = roomLight.vox.image.data, NX = 64, NY = CUBE_Y, NZ = 64, who = r.who;
  const solid = (x, y, z) => { const v = V[x + NX * (y + NY * z)]; return v !== 0 && !(v & 128); };
  const top = new Int16Array(NX * NZ).fill(-1);   // each column's highest drawn cell that isn't a thing
  for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) for (let y = NY - 1; y >= 0; y--) if (solid(x, y, z)) { top[x + NX * z] = y; break; }
  const T = (x, z) => x < 0 || z < 0 || x >= NX || z >= NZ ? -1 : top[x + NX * z];
  // a thin wall: standing 2 levels or more over what is on both sides across it, not on both sides along it
  const thin = new Uint8Array(NX * NZ);   // 1: along x (its face toward +z), 2: along z (its face toward +x)
  for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) {
    const t = T(x, z); if (t < 2) continue;
    const lowZ = T(x, z - 1) <= t - 2 && T(x, z + 1) <= t - 2, lowX = T(x - 1, z) <= t - 2 && T(x + 1, z) <= t - 2;
    if (lowZ && !lowX) thin[x + NX * z] = 1; else if (lowX && !lowZ) thin[x + NX * z] = 2;
  }
  // its runs: cells side by side along the wall (2 or more)
  const runOf = new Int16Array(NX * NZ).fill(-1), runs = [];
  for (const ax of [1, 2]) for (let a = 0; a < 64; a++) {
    let s = -1;
    for (let b = 0; b <= 64; b++) {
      const on = b < 64 && thin[ax === 1 ? b + NX * a : a + NX * b] === ax;
      if (on && s < 0) s = b;
      if (!on && s >= 0) { if (b - s >= 2) { for (let q = s; q < b; q++) runOf[ax === 1 ? q + NX * a : a + NX * q] = runs.length; runs.push({ ax, row: a, b0: s, b1: b - 1, px: [] }); } s = -1; }
    }
  }
  if (!runs.length) return 0;
  // each run's pixels: its columns' cells in their top 6 levels, not things, not under a sprite object
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (AL && AL.m[i]) continue;
    const k = (y + y0) * ISO_W + x + x0, cell = who[k]; if (cell < 0 || (r.ghost && r.ghost[k])) continue;
    const cy = cell % NY, xz = (cell / NY) | 0, cx = xz % 64, cz = (xz / 64) | 0, col = cx + NX * cz, ri = runOf[col];
    if (ri < 0 || cy < top[col] - 5 || (V[cx + NX * (cy + NY * cz)] & 128)) continue;
    runs[ri].px.push(i);
  }
  const iso0 = ISO_OX + 24, J0 = ISO_OY + 15, n3 = (a, b, c) => { const l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
  let done = 0;
  for (const R of runs) {
    if (R.px.length < 40) continue;
    const AX = R.ax === 1, a0 = R.row;
    // along the wall: u (x for a wall along x, z for one along z); a screen column I is u = k + a0 at its back edge (k = (I − iso0) / 24,
    // negated for z) and u + 1 at its front edge
    let I0 = 1e9, I1 = -1e9; for (const i of R.px) { const I = (i % w) + x0; if (I < I0) I0 = I; if (I > I1) I1 = I; }
    const nI = I1 - I0 + 1, Jt = new Float32Array(nI).fill(1e9);
    for (const i of R.px) { const I = (i % w) + x0, J = ((i / w) | 0) + y0; if (J < Jt[I - I0]) Jt[I - I0] = J; }
    const uB = I => AX ? a0 + (I + 0.5 - iso0) / 24 : a0 - (I + 0.5 - iso0) / 24;
    // H at the back edge, from the topmost pixel (where it is not hidden behind something in front of the wall)
    const Hs = new Float32Array(nI).fill(NaN);
    for (let q = 0; q < nI; q++) {
      const J = Jt[q]; if (J > 1e8) continue;
      const I = q + I0, u = uB(I), ab = J - 1 - y0, ib = I - x0;
      if (ab >= 0) { const c2 = who[(J - 1) * ISO_W + I]; if (c2 >= 0) { const xz = (c2 / NY) | 0, d2 = xz % 64 + ((xz / 64) | 0); if (d2 > u + a0 - 0.5) continue; } }   // (an object in front, or on top: not the wall's line)
      Hs[q] = (12 * (u + a0) + J0 - (J + 0.5)) / 15;
    }
    const fill = A => {   // gaps filled from either side
      let last = -1;
      for (let q = 0; q < A.length; q++) if (!isNaN(A[q])) { if (last < 0) for (let t = 0; t < q; t++) A[t] = A[q]; else for (let t = last + 1; t < q; t++) A[t] = A[last] + (A[q] - A[last]) * (t - last) / (q - last); last = q; }
      if (last < 0) return false; for (let t = last + 1; t < A.length; t++) A[t] = A[last]; return true;
    };
    const smooth = (A, s) => { const out = new Float32Array(A.length), R2 = Math.ceil(s * 2.5); for (let q = 0; q < A.length; q++) { let a = 0, ws = 0; for (let t = -R2; t <= R2; t++) { const p = q + t; if (p < 0 || p >= A.length) continue; const g = Math.exp(-t * t / (2 * s * s)); a += A[p] * g; ws += g; } out[q] = a / ws; } return out; };
    if (!fill(Hs)) continue;
    // where the top rises away from you faster than the view climbs (1.6 levels a cell), the topmost pixel is its front edge
    const S1 = smooth(Hs, 4), sgn = AX ? 1 : -1;   // (screen columns run along u for a wall along x, against it along z)
    const uMin = Math.min(uB(I0), uB(I1)) - 1, nU = nI + 48, Hu = new Float32Array(nU).fill(NaN), cnt = new Uint8Array(nU);
    for (let q = 0; q < nI; q++) {
      const J = Jt[q]; if (J > 1e8) continue;
      const dq = Math.min(nI - 1, q + 3) - Math.max(0, q - 3), slope = dq > 0 ? sgn * (S1[Math.min(nI - 1, q + 3)] - S1[Math.max(0, q - 3)]) * 24 / dq : 0;
      let u = uB(q + I0), Hq = Hs[q]; if (isNaN(Hq)) continue;
      if (slope > 1.6) { u += 1; Hq = (12 * (u + a0 + 1) + J0 - (J + 0.5)) / 15; }
      const b = Math.round((u - uMin) * 24); if (b < 0 || b >= nU) continue;
      Hu[b] = cnt[b] ? (Hu[b] * cnt[b] + Hq) / (cnt[b] + 1) : Hq; cnt[b]++;
    }
    if (!fill(Hu)) continue;
    const H = smooth(Hu, 4), Hd = new Float32Array(nU);
    for (let b = 0; b < nU; b++) { const b0 = Math.max(0, b - 3), b1 = Math.min(nU - 1, b + 3); Hd[b] = b1 > b0 ? (H[b1] - H[b0]) * 24 / (b1 - b0) : 0; }
    const Hat = u => { const f = (u - uMin) * 24, b = Math.max(0, Math.min(nU - 1.001, f)), q = Math.floor(b), t = b - q; return H[q] + (H[q + 1] - H[q]) * t; };
    const Dat = u => { const f = (u - uMin) * 24, b = Math.max(0, Math.min(nU - 1.001, f)), q = Math.floor(b), t = b - q; return Hd[q] + (Hd[q + 1] - Hd[q]) * t; };
    // each pixel: on the front face, or on the top
    for (const i of R.px) {
      const I = (i % w) + x0, J = ((i / w) | 0) + y0, o = i * 4, k = (J) * ISO_W + I, cell = who[k];
      const kk = AX ? (I + 0.5 - iso0) / 24 : -(I + 0.5 - iso0) / 24;   // along the ray: u = c + kk at the wall's cross position c
      const yAt = c => (12 * (2 * c + (AX ? kk : kk)) + J0 - (J + 0.5)) / 15;   // (the ray's height where it crosses the wall at c)
      const cF = a0 + 1, uF = cF + kk, yF = yAt(cF), hF = Hat(uF);
      let P, n;
      const across = AX ? [0, 0, 1] : [1, 0, 0];
      if (yF <= hF) {   // the front face (an arc's stone under its moulding too), rounded over its top edge
        const d = hF - yF, sl = Dat(uF), tn = AX ? n3(-0.5 * sl, 1, 0.3) : n3(0.3, 1, -0.5 * sl), m = Math.min(1, d / 0.45), e = m * m * (3 - 2 * m);
        n = n3(tn[0] * (1 - e) + across[0] * e, tn[1] * (1 - e), tn[2] * (1 - e) + across[2] * e);
        P = AX ? [uF, yF, cF] : [cF, yF, uF];
      } else {
        let lo = a0, hi = cF;
        if (yAt(lo) - Hat(lo + kk) > 0) hi = lo;   // (over its back edge: taken there)
        else for (let it = 0; it < 18; it++) { const m = (lo + hi) / 2; if (yAt(m) - Hat(m + kk) > 0) hi = m; else lo = m; }
        const c = hi, u = c + kk, sl = Dat(u), t = c - a0, rnd = (t - 0.5) * 0.6;
        n = AX ? n3(-0.5 * sl, 1, rnd) : n3(rnd, 1, -0.5 * sl);
        P = AX ? [u, yAt(c), c] : [c, yAt(c), u];
      }
      // its depth along the view in its cell (or in the cell it really lies in, when that is another one)
      let cy = cell % NY, xz = (cell / NY) | 0, cx = xz % 64, cz = (xz / 64) | 0, S = (P[0] - cx) + (P[2] - cz);
      if (S < 0.02 || S > 3.98) {
        const nx = Math.max(0, Math.min(63, Math.floor(P[0]))), ny = Math.max(0, Math.min(NY - 1, Math.floor(P[1]))), nz = Math.max(0, Math.min(63, Math.floor(P[2])));
        cx = nx; cy = ny; cz = nz; S = (P[0] - cx) + (P[2] - cz); if (S < 0 || S > 4) continue;
        const c1 = (cz * 64 + cx) * NY + cy + 1; D0[o + 1] = c1 & 255; D0[o + 2] = (c1 >> 8) & 255; D0[o + 3] = c1 >> 16;
      }
      const e = octEnc(n); BK[o] = e[0]; BK[o + 1] = e[1]; BK[o + 2] = Math.round(S / 4 * 255); BK[o + 3] = (BK[o + 3] & ~11) | 3;   // (inside its surface: no rim of its own, no field)
      done++;
    }
  }
  return done;
}
// a brick drawn lower or thinner than its cube""")
P.one("""    roomLight.inTex.needsUpdate = true; roomLight.blkTex.needsUpdate = true; roomLight.bakeTex.needsUpdate = true; roomLight.texGeo = geo; roomLight.depthGeo = null;""",
      """    if (roomFx.bake !== false) roomLight.wallTopPx = wallTops(r, x0, y0, w, h, BK, D0, roomLight.act && roomLight.act.w === w ? roomLight.act : null);
    roomLight.inTex.needsUpdate = true; roomLight.blkTex.needsUpdate = true; roomLight.bakeTex.needsUpdate = true; roomLight.texGeo = geo; roomLight.depthGeo = null;""")
P.save()
