/* --- The shape bake (research_notes/Sprite edges study.md, R1–R4): each brick once, in its 48×38 cell box, four bytes per
   pixel: its normal (octahedral), its depth along the view in the cell (S 0–2: the cube model's x + z + S) and flags (the
   distance to its own silhouette 1/2/3+, an outline pixel, a piece or thing, its sides open to the air). Plain face sprites
   (floors, wall bodies, cubes: two thirds of what rooms draw) take the face their place in the box gives; a floor set lower in
   its cell stays a floor; partial pieces (arches, curved walls, mouldings) the face they cover (or mostly cover) with the
   depth of the plane they mostly cover, so a moulding's pieces join without false edges; small things face the viewer. Pieces
   and things are rounded toward the air near their own silhouette (inside their box: at its edge the next cell takes over)
   and turned by their own drawn shading, smoothed within each material (the art's light, l_art ≈ (0, 0.68, 0.74), about 2.1
   ramp steps). Outline pixels: within 2 px of the silhouette, at the bottom of their ramp, clearly darker than 2 px in. --- */
const BAKE_FACE = [[0, 1, 0], [0, 0, 1], [1, 0, 0]], BAKE_VIEW = [0.6155, 0.4924, 0.6155], BAKE_R = [0.7071, 0, -0.7071], BAKE_U = [-0.3482, 0.8704, -0.3482];
const BAKE_L = [0, 0.68 / Math.hypot(0.68, 0.74), 0.74 / Math.hypot(0.68, 0.74)], BAKE_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const v3n = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
function octEnc(n) {
  const sm = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) || 1; let x = n[0] / sm, z = n[2] / sm;
  if (n[1] < 0) { const ox = (1 - Math.abs(z)) * (x >= 0 ? 1 : -1), oz = (1 - Math.abs(x)) * (z >= 0 ? 1 : -1); x = ox; z = oz; }
  return [Math.round((x * 0.5 + 0.5) * 255), Math.round((z * 0.5 + 0.5) * 255)];
}
// which face of the cell's box a box pixel shows: 0 the top diamond, 1 the left side (+z), 2 the right side (+x); -1 outside.
// The art's own masks (1,274 floor tiles, 4,108 half walls): the diamond's row j spans x = 22-2j ... 25+2j (j <= 11, mirrored
// below: rows 0-22), each side face the 15 rows under it
function boxFace(X, Y) {
  if (X < 0 || X > 47) return -1;
  const f = (X < 24 ? X : 47 - X) >> 1;
  if (Y >= 11 - f && Y <= 11 + f) return 0;
  return Y >= 12 + f && Y <= 26 + f ? (X < 24 ? 1 : 2) : -1;
}
// the box as first measured (its diamond half a pixel low): what sorts the bricks into kinds, which were tuned on it
function boxFaceKind(X, Y) {
  const x = X + 0.5, y = Y + 0.5;
  if (Math.abs(x - 24) / 24 + Math.abs(y - 12) / 12 <= 1) return 0;
  return x < 24 ? (y > 12 + x / 2 && y < 26 + x / 2 ? 1 : -1) : (y > 36 - x / 2 && y < 50 - x / 2 ? 2 : -1);
}
const bakeTiles = new WeakMap();
// what a brick's picture is, from its outline alone (kept per library): which faces of its cell it covers, and so its kind
const bakeInfos = new WeakMap();
function brickInfo(bkg, brick) {
  let m = bakeInfos.get(bkg); if (!m) bakeInfos.set(bkg, m = new Map());
  let I = m.get(brick); if (I !== undefined) return I;
  const W = 48, H = 38, spr = roomBrick(bkg, brick); if (!spr) { m.set(brick, null); return null; }
  const C = new Int16Array(W * H).fill(-1);
  for (let j = 0; j < spr.h; j++) for (let i = 0; i < spr.w; i++) { if (!spr.mask[j * spr.w + i]) continue; const X = i + spr.hx, Y = j + spr.hy; if (X >= 0 && Y >= 0 && X < W && Y < H) C[Y * W + X] = spr.px[j * spr.w + i]; }
  const nF = [0, 0, 0], kF = [0, 0, 0];
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const f = boxFaceKind(X, Y); if (f < 0) continue; nF[f]++; if (C[Y * W + X] >= 0) kF[f]++; }
  const cov = kF.map((k, f) => k / Math.max(nF[f], 1)), most = Math.max(...cov), domF = cov.indexOf(most);
  let npx = 0; for (let t = 0; t < spr.mask.length; t++) npx += spr.mask[t];
  const fill = npx / Math.max(spr.w * spr.h, 1), flat = spr.w >= 44 && spr.h <= 25 && fill >= 0.4;
  // a top set lower in its cell (a wall's cap, a step, a sunken floor): the cube that fits it best, moved down dy rows
  let capDy = 0, capCov = 0;
  for (let dy = 1; dy <= 15; dy++) { let nn = 0, kk = 0; for (let Y = dy; Y < H; Y++) for (let X = 0; X < W; X++) { if (boxFaceKind(X, Y - dy) !== 0) continue; nn++; if (C[Y * W + X] >= 0) kk++; } const cv = kk / Math.max(nn, 1); if (cv > capCov) { capCov = cv; capDy = dy; } }
  const cap = !flat && capCov >= 0.85 && capCov > cov[0] + 0.15;
  const pure = !flat && !cap && most >= 0.5 && cov.every(v => v < 0.08 || v >= 0.6), small = !flat && !cap && !pure && most < 0.5;
  I = { spr, C, cov, domF, npx, flat, cap, capDy, pure, small, piece: !flat && !cap && !pure && !small };
  m.set(brick, I); return I;
}
// an object's pieces (an arch, a curved wall, a moulding) are one surface: one facing blended from all its pieces' faces and
// one plane to lie in (taken per brick, every cell of an arch turned its own way and sat on its own plane: facets, and
// shadow wedges between them). How it curves comes from the room's cells around it (roomField), not from its picture
const bakeBlocks = new WeakMap();
function blockBakeCtx(bkg, lib, style, b, forbidden) {
  let m = bakeBlocks.get(bkg); if (!m) bakeBlocks.set(bkg, m = new Map());
  const key = style + ':' + b; let v = m.get(key); if (v !== undefined) return v;
  const blk = lib.blocks[b], acc = [0, 0, 0], cw = [0, 0, 0]; let n = 0;
  if (blk) for (const e of blk.bricks) {
    if (!e || !e.brick || e.brick === forbidden || (e.shape >= 2 && e.shape <= 13)) continue;
    const I = brickInfo(bkg, e.brick); if (!I || !I.piece) continue;
    n++;
    for (let f = 0; f < 3; f++) { const w = I.cov[f] * I.cov[f] * I.npx; acc[0] += BAKE_FACE[f][0] * w; acc[1] += BAKE_FACE[f][1] * w; acc[2] += BAKE_FACE[f][2] * w; cw[f] += I.cov[f] * I.npx; }
  }
  v = n ? { id: key, pieceN: v3n(acc), domF: cw.indexOf(Math.max(...cw)) } : null;
  m.set(key, v); return v;
}
function brickBake(bkg, brick, pal, ctx = null) {
  let m = bakeTiles.get(bkg); if (!m) bakeTiles.set(bkg, m = new Map());
  const tkey = ctx ? brick + '|' + ctx.id : brick;
  let T = m.get(tkey); if (T) return T;
  const W = 48, H = 38; T = new Uint8Array(W * H * 4); m.set(tkey, T);
  const I = brickInfo(bkg, brick); if (!I) return T;
  const { spr, C, cov, flat, cap, capDy, pure, small } = I;
  if (!I.piece) ctx = null;
  const domF = ctx ? ctx.domF : I.domF;
  const lum = c => 0.299 * pal[c * 3] + 0.587 * pal[c * 3 + 1] + 0.114 * pal[c * 3 + 2];
  const air = (X, Y) => X < 0 || Y < 0 || X >= W || Y >= H || C[Y * W + X] < 0;
  const pieceN = ctx ? ctx.pieceN : v3n([0, 1, 2].reduce((acc, f) => { const w = cov[f] * cov[f]; return [acc[0] + BAKE_FACE[f][0] * w, acc[1] + BAKE_FACE[f][1] * w, acc[2] + BAKE_FACE[f][2] * w]; }, [0, 0, 0]));
  // the distance to the air, 4-connected, up to 3
  const D = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) D[i] = C[i] >= 0 ? 9 : 0;
  const dv = (X, Y) => X < 0 || Y < 0 || X >= W || Y >= H ? 0 : D[Y * W + X];
  for (let p = 1; p <= 3; p++) for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const i = Y * W + X; if (D[i] === 9 && (dv(X - 1, Y) === p - 1 || dv(X + 1, Y) === p - 1 || dv(X, Y - 1) === p - 1 || dv(X, Y + 1) === p - 1)) D[i] = p; }
  for (let i = 0; i < W * H; i++) if (D[i] === 9) D[i] = 3;
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const i = Y * W + X, c = C[i]; if (c < 0) continue;
    const f0 = boxFace(X, Y), f = f0 >= 0 ? f0 : (Y + 0.5 < 12 ? 0 : X < 24 ? 1 : 2), a = (X + 0.5 - 24) / 24, Stop = (Y + 0.5) / 12, Splane = [Stop, a + 2, 2 - a];   // each face's plane, continued past the middle
    let n, S;
    if (flat) { n = [0, 1, 0]; S = (Y - Math.max(spr.hy, 0) + 0.5) / 12; }   // a floor, wherever it sits in its cell
    else if (pure) { n = BAKE_FACE[f]; S = Splane[f]; }
    else if (cap) { const g0 = boxFace(X, Y - capDy), g = g0 >= 0 ? g0 : (Y - capDy + 0.5 < 12 ? 0 : X < 24 ? 1 : 2); n = BAKE_FACE[g]; S = g === 0 ? (Y - capDy + 0.5) / 12 : Splane[g]; }   // its faces as the lowered cube's
    else {
      // one direction for the whole piece: its faces blended by how much of each it covers (a pixel-by-pixel face switched
      // from top to side inside every moulding piece, cell after cell: the scallops); things face the viewer
      n = small ? BAKE_VIEW.slice() : pieceN;
      S = small ? 1 : Splane[domF];   // the whole object on the plane it mostly lies in: its cells carry on from each other
      // (rounded near its open silhouette in the light pass, pillowAt: only there is it known whether the next cell carries on)
    }
    // an outline pixel: the art's dark rim (not just a dark surface)
    let outline = 0;
    if (D[i] <= 2 && lum(c) < 32 && ((c & 15) <= 2 || c === 0 || c === 240)) {
      let ax = 0, ay = 0;
      for (const [dx, dy] of BAKE_DIRS) for (let st = 1; st <= 2; st++) { if (!air(X + dx * st, Y + dy * st)) continue; const l = Math.hypot(dx, dy) * st; ax += dx / l; ay += dy / l; break; }
      const al = Math.hypot(ax, ay);
      if (al > 0) { const xi = Math.round(X - ax / al * 2), yi = Math.round(Y - ay / al * 2); if (!air(xi, yi) && lum(C[yi * W + xi]) >= 1.6 * Math.max(lum(c), 8)) outline = 1; }
    }
    const open = D[i] === 1 ? (air(X + 1, Y) ? 1 : 0) | (air(X - 1, Y) ? 2 : 0) | (air(X, Y + 1) ? 4 : 0) | (air(X, Y - 1) ? 8 : 0) : 0;
    const o = i * 4, e = octEnc(n);
    T[o] = e[0]; T[o + 1] = e[1]; T[o + 2] = Math.round(Math.max(0, Math.min(4, S)) / 4 * 255);   // S 0–4
    T[o + 3] = Math.min(D[i], 3) | (outline << 2) | ((pure || flat || cap ? 0 : 1) << 3) | (open << 4);
  }
  return T;
}
// a block (one object: an arch, a lamp, a cupboard) is a thing or not as a whole: most of its bricks' pixels decide (the
// study: 31,390 neighbouring cells of one object were lit half as a picture and half as cube faces)
// arcs, curved walls, mouldings as one surface: each piece's pixel (bake bit 3) takes the mean facing of the piece pixels of
// the same object around it (±R in x, then in y), where their depth is close; so a rounded wall or an arch turns
// smoothly from cell to cell instead of in facets, and a moulding reads as one beam. Plain faces keep their crisp faces
function bakeSmooth(BK, Bk, DP, w, h, R = 10) {
  const N = w * h, A = [new Float32Array(N), new Float32Array(N), new Float32Array(N)], B = [new Float32Array(N), new Float32Array(N), new Float32Array(N)], pc = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const fl = BK[i * 4 + 3]; if (!(fl & 3) || !(fl & 8)) continue; pc[i] = 1;
    let x = BK[i * 4] / 255 * 2 - 1, z = BK[i * 4 + 1] / 255 * 2 - 1, y = 1 - Math.abs(x) - Math.abs(z);
    if (y < 0) { const ox = (1 - Math.abs(z)) * (x >= 0 ? 1 : -1), oz = (1 - Math.abs(x)) * (z >= 0 ? 1 : -1); x = ox; z = oz; }
    const l = Math.hypot(x, y, z) || 1; A[0][i] = x / l; A[1][i] = y / l; A[2][i] = z / l;
  }
  const pass = (S, D, step, len, lines, lineStep) => {
    for (let L0 = 0; L0 < lines; L0++) for (let t = 0; t < len; t++) {
      const i = L0 * lineStep + t * step; if (!pc[i]) continue;
      let sx = 0, sy = 0, sz = 0;
      for (let k = -R; k <= R; k++) { const tt = t + k; if (tt < 0 || tt >= len) continue; const j = L0 * lineStep + tt * step; if (!pc[j] || Bk[j] !== Bk[i] || Math.abs(DP[j] - DP[i]) > 0.6) continue; sx += S[0][j]; sy += S[1][j]; sz += S[2][j]; }
      D[0][i] = sx; D[1][i] = sy; D[2][i] = sz;
    }
  };
  pass(A, B, 1, w, h, w);   // along the rows
  pass(B, A, w, h, w, 1);   // then down the columns
  for (let i = 0; i < N; i++) {
    if (!pc[i]) continue;
    const l = Math.hypot(A[0][i], A[1][i], A[2][i]); if (l < 1e-6) continue;
    const e = octEnc([A[0][i] / l, A[1][i] / l, A[2][i] / l]); BK[i * 4] = e[0]; BK[i * 4 + 1] = e[1];
  }
}
const blockThings = new WeakMap();
function blockIsThing(bkg, lib, style, b) {
  let m = blockThings.get(bkg); if (!m) blockThings.set(bkg, m = new Map());
  const key = style + ':' + b; let v = m.get(key); if (v !== undefined) return v;
  const blk = lib.blocks[b]; let t = 0, all = 0;
  if (blk) for (const e of blk.bricks) {
    if (!e || !e.brick || (e.shape >= 2 && e.shape <= 13)) continue;
    const spr = roomBrick(bkg, e.brick); if (!spr) continue;
    let px = 0; for (let k = 0; k < spr.mask.length; k++) px += spr.mask[k];
    all += px; if (brickIsThing(bkg, e.brick, e.shape)) t += px;
  }
  v = all > 0 && t / all > 0.5; m.set(key, v); return v;
}
// the room's walls as one shape: each cell solid or not (things don't count: a chair doesn't bend the wall behind it),
// blurred over about a cell each way, and its slope: the way out of the walls, smooth from cell to cell. An arch, a
// rounded corner, a curved wall turns with it, where the bricks' cubes would only give stair steps
function roomField(V) {
  const X = 64, Y = CUBE_Y, Z = 64, N = X * Y * Z, SY = X, SZ = X * Y;
  let A = roomField.A || (roomField.A = new Float32Array(N)), B = roomField.B || (roomField.B = new Float32Array(N));
  for (let i = 0; i < N; i++) A[i] = V[i] && V[i] < 128 ? 1 : 0;
  const K = [1, 4, 6, 4, 1].map(v => v / 16);
  // blurred along x, then z, then y (outside the room: nothing, but under it: solid)
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) { const row = SY * y + SZ * z; for (let x = 0; x < X; x++) { let s0 = 0; for (let k = -2; k <= 2; k++) { const xx = x + k; if (xx >= 0 && xx < X) s0 += K[k + 2] * A[row + xx]; } B[row + x] = s0; } }
  let t = A; A = B; B = t;
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) { const row = SY * y; for (let x = 0; x < X; x++) { let s0 = 0; for (let k = -2; k <= 2; k++) { const zz = z + k; if (zz >= 0 && zz < Z) s0 += K[k + 2] * A[row + x + SZ * zz]; } B[row + x + SZ * z] = s0; } }
  t = A; A = B; B = t;
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) { const row = SZ * z; for (let x = 0; x < X; x++) { let s0 = 0; for (let k = -2; k <= 2; k++) { const yy = y + k; if (yy < 0) s0 += K[k + 2]; else if (yy < Y) s0 += K[k + 2] * A[row + x + SY * yy]; } B[row + x + SY * y] = s0; } }
  t = A; A = B; B = t;
  roomField.A = A; roomField.B = B;
  if (!roomLight.field) { roomLight.field = new THREE.DataTexture(new Uint8Array(N * 4), X, Y * Z, THREE.RGBAFormat); roomLight.field.magFilter = roomLight.field.minFilter = THREE.NearestFilter; }
  const F = roomLight.field.image.data;
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
    // a level is half a cell high: its step counts twice
    const i = x + SY * y + SZ * z, xm = x > 0 ? A[i - 1] : 0, xp = x < X - 1 ? A[i + 1] : 0, ym = y > 0 ? A[i - SY] : 1, yp = y < Y - 1 ? A[i + SY] : 0, zm = z > 0 ? A[i - SZ] : 0, zp = z < Z - 1 ? A[i + SZ] : 0;
    const gx = xm - xp, gy = 2 * (ym - yp), gz = zm - zp, l = Math.hypot(gx, gy, gz), o = i * 4;
    F[o] = Math.round((l > 1e-4 ? gx / l : 0) * 127.5 + 127.5); F[o + 1] = Math.round((l > 1e-4 ? gy / l : 1) * 127.5 + 127.5); F[o + 2] = Math.round((l > 1e-4 ? gz / l : 0) * 127.5 + 127.5); F[o + 3] = Math.round(Math.min(1, l) * 255);
  }
  roomLight.field.needsUpdate = true;
  if (roomLight.U) roomLight.U.uField.value = roomLight.field;
}
// sprite objects (a desk, a bed, a door: one picture standing for a 3D thing) in the room's light. The engine places each
// on its box (the sprite's ZV box, XMin..ZMax around the actor) and hides it under the bricks in front (DrawOverBrick3);
// here every pixel it shows also lies on that box: the view's ray through the pixel meets the box's front, which gives the
// pixel its place (cell and depth) and its face (top, or one of the two sides). So the object is lit where it really is
// (a lamp on a desk lights its top, not the wall behind), casts shadows and, above all, masks the lamps behind it
function spriteDist(spr) {
  if (spr._dist) return spr._dist;
  const W = spr.w, H = spr.h, D = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) D[i] = spr.mask[i] ? 9 : 0;
  const dv = (X, Y) => X < 0 || Y < 0 || X >= W || Y >= H ? 0 : D[Y * W + X];
  for (let p = 1; p <= 3; p++) for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const i = Y * W + X; if (D[i] === 9 && (dv(X - 1, Y) === p - 1 || dv(X + 1, Y) === p - 1 || dv(X, Y - 1) === p - 1 || dv(X, Y + 1) === p - 1)) D[i] = p; }
  for (let i = 0; i < W * H; i++) if (D[i] === 9) D[i] = 3;
  return (spr._dist = D);
}
function spriteOutline(spr, pal) {   // a sprite's dark rim (the bake's rule for bricks): within 2 px of its edge, at the bottom of its ramp, clearly darker 2 px in
  const key = picId(pal); if (spr._outl && spr._outl.key === key) return spr._outl.m;
  const W = spr.w, H = spr.h, D = spriteDist(spr), M = new Uint8Array(W * H), lum = c => 0.299 * pal[c * 3] + 0.587 * pal[c * 3 + 1] + 0.114 * pal[c * 3 + 2];
  const air = (X, Y) => X < 0 || Y < 0 || X >= W || Y >= H || !spr.mask[Y * W + X];
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const i = Y * W + X; if (!spr.mask[i] || D[i] > 2) continue;
    const c = spr.px[i]; if (!(lum(c) < 32 && ((c & 15) <= 2 || c === 0 || c === 240))) continue;
    let ax = 0, ay = 0;
    for (const [dx, dy] of BAKE_DIRS) for (let st = 1; st <= 2; st++) { if (!air(X + dx * st, Y + dy * st)) continue; const l = Math.hypot(dx, dy) * st; ax += dx / l; ay += dy / l; break; }
    const al = Math.hypot(ax, ay); if (!(al > 0)) continue;
    const xi = Math.round(X - ax / al * 2), yi = Math.round(Y - ay / al * 2);
    if (!air(xi, yi) && lum(spr.px[yi * W + xi]) >= 1.6 * Math.max(lum(c), 8)) M[i] = 1;
  }
  spr._outl = { key, m: M }; return M;
}
function roomActorLayer(r, sc) {
  roomLight.act = null;
  if (!sc || !opt('optActors').checked) return null;
  const g = isoView.room, [x0, y0, x1, y1] = r.box, w = x1 - x0, h = y1 - y0;
  const list = [{ hero: true, ...HERO, x: sc.hero.x, y: sc.hero.y, z: sc.hero.z, beta: 0, flags: 0, index: 0 }, ...sc.actors];
  const order = list.map((o, k) => k).sort((a, b) => (list[a].x + list[a].z) - (list[b].x + list[b].z) || list[a].y - list[b].y);
  const VN = [0.6155, 0.4924, 0.6155];
  let A = null, n = 0, sig = 17;
  for (const k of order) {
    const o = list[k]; if (!(o.flags & SPRITE_3D) || (o.flags & OBJ_INVISIBLE) || piGoneActor(sc, o)) continue;
    const spr = actorPicture(o); if (!spr) continue;
    const clipped = (o.flags & SPRITE_CLIP) !== 0, door = clipped ? trackDoor(o) : null, open = door && isoView.doorsOpen && isoView.doorsOpen.has(o.index);
    const ox = o.x + (open ? door.dx : 0), oz = o.z + (open ? door.dz : 0), [qx, qy] = isoProject(ox, o.y, oz);
    const sx = Math.round(qx) + spr.dx + spr.hx, sy = Math.round(qy) + spr.dy + spr.hy;
    const [ox0, oy0] = isoProject(0, 0, 0), clip = clipped ? [o.info[0] + ox0, o.info[1] + oy0, o.info[2] + ox0, o.info[3] + oy0] : null;
    const cover = spriteCover(o, spr, clipped), Dm = spriteDist(spr), b = spr.box, OL = spriteOutline(spr, interiorPalette().pal);
    // its box in cells (a level 256 high, a cell 512 wide); along the view a step of t cells in x and z rises 1.6 levels
    const bx0 = (ox + Math.min(b[0], b[1])) / 512, bx1 = (ox + Math.max(b[0], b[1])) / 512, by0 = (o.y + Math.min(b[2], b[3])) / 256, by1 = (o.y + Math.max(b[2], b[3])) / 256, bz0 = (oz + Math.min(b[4], b[5])) / 512, bz1 = (oz + Math.max(b[4], b[5])) / 512;
    if (!(bx1 > bx0 && bz1 > bz0 && by1 > by0)) continue;
    if (!A) {
      A = roomActorLayer.bufs;
      if (!A || A.bw !== w || A.bh !== h) A = roomActorLayer.bufs = { bw: w, bh: h, m: new Uint8Array(w * h), idx: new Uint8Array(w * h), cell: new Int32Array(w * h), bk: new Uint8Array(w * h * 4), blk: new Uint8Array(w * h), k: new Int16Array(w * h).fill(-1), touched: [] };
      else { for (const q of A.touched) { A.m[q] = 0; A.idx[q] = 0; A.cell[q] = 0; A.blk[q] = 0; A.k[q] = -1; A.bk.fill(0, q * 4, q * 4 + 4); } A.touched.length = 0; }
    }
    const blkId = 255 - (n % 24); n++;
    sig = (sig * 31 + k * 7 + (ox | 0) + (o.y | 0) * 3 + (oz | 0) * 5 + o.sprite * 11) | 0;
    for (let j = 0; j < spr.h; j++) for (let i = 0; i < spr.w; i++) {
      const t0 = j * spr.w + i; if (!spr.mask[t0]) continue;
      const gx = sx + i, gy = sy + j; if (clip && (gx < clip[0] || gx > clip[2] || gy < clip[1] || gy > clip[3])) continue;
      const ix = gx - x0, iy = gy - y0; if (ix < 0 || iy < 0 || ix >= w || iy >= h) continue;
      const gk = gy * ISO_W + gx, bc = r.who[gk]; if (bc >= 0 && !(r.ghost && r.ghost[gk]) && cover(bc)) continue;   // under a brick in front
      // the view's ray through this pixel (at level 0: x − z and x + z from the screen), onto the box's front
      const Ac = (gx + 0.5 - ISO_OX - 24) / 24, Sw0 = (gy + 0.5 - ISO_OY - 15) / 12, X0 = (Sw0 + Ac) / 2, Z0 = (Sw0 - Ac) / 2;
      const lo = Math.max(bx0 - X0, bz0 - Z0, by0 / 1.6), hx = bx1 - X0, hz = bz1 - Z0, hy = by1 / 1.6, hi = Math.min(hx, hz, hy);
      let tt, f;
      if (lo <= hi) {
        tt = hi; f = hi === hy ? [0, 1, 0] : hi === hx ? [1, 0, 0] : [0, 0, 1];
        if (hi !== hy) {   // (a side: turned toward the other side near their upright corner)
          const rw = 0.35 * Math.min(bx1 - bx0, bz1 - bz0), d = hi === hx ? bz1 - (Z0 + tt) : bx1 - (X0 + tt);
          if (d < rw) { const t = 0.5 * (1 - Math.max(0, d) / rw); f = hi === hx ? [1 - t, 0, t] : [t, 0, 1 - t]; }
        }
      }
      else { tt = Math.min(hi, Math.max(lo, (lo + hi) / 2)); f = VN; }   // drawn past its box (an overhang): facing you, about its front
      const X = X0 + tt, Z = Z0 + tt, Yc = 1.6 * tt;
      const cx = Math.max(0, Math.min(63, Math.floor(X - 1e-3))), cz = Math.max(0, Math.min(63, Math.floor(Z - 1e-3))), cy = Math.max(0, Math.min(CUBE_Y - 1, Math.floor(Yc - 1e-3)));
      const S = Math.max(0, Math.min(4, (X - cx) + (Z - cz)));
      const nn = v3n([f[0] + VN[0] * 0.35, f[1] + VN[1] * 0.35, f[2] + VN[2] * 0.35]), e = octEnc(nn), q = iy * w + ix, o4 = q * 4;
      if (!A.m[q]) A.touched.push(q);
      A.m[q] = 1; A.idx[q] = spr.px[t0]; A.cell[q] = (cz * 64 + cx) * CUBE_Y + cy; A.blk[q] = blkId; A.k[q] = k;
      A.bk[o4] = e[0]; A.bk[o4 + 1] = e[1]; A.bk[o4 + 2] = Math.round(S / 4 * 255); A.bk[o4 + 3] = Math.max(1, Dm[t0]) | (OL[t0] << 2);
    }
  }
  if (A) { A.sig = sig; A.w = w; roomLight.act = A; }
  return A;
}
function wallTops(r, x0, y0, w, h, BK, D0, AL) {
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
const ROOM_LIGHT_SKIP = new Set(['uAct', 'uActH', 'uActN', 'uPass', 'uLightTex', 'uHiTex', 'uDepth', 'uShadowTex', 'uShTex', 'uFlk', 'uFlkS', 'uFlkE', 'uFlkTex', 'uDeltaOut', 'uSwing', 'uLampColN', 'uPalTex', 'uLutOf', 'uWinOf']);
function roomLightKey(U) {
  let s = JSON.stringify(roomFx) + '|' + (roomView.see || 0) + '|' + (lampCfg.flick ?? '');
  const val = v => typeof v === 'number' || typeof v === 'boolean' ? String(v) : !v ? '-' : v.isVector2 ? v.x + ' ' + v.y : v.isVector3 ? v.x + ' ' + v.y + ' ' + v.z : v.isVector4 ? v.x + ' ' + v.y + ' ' + v.z + ' ' + v.w : v.isColor ? v.r + ' ' + v.g + ' ' + v.b : v.isTexture ? 't' + picId(v) + '.' + v.version : '?';
  for (const k in U) {
    if (ROOM_LIGHT_SKIP.has(k)) continue;
    const v = U[k].value; s += ',' + k + ':';
    if (Array.isArray(v) || ArrayBuffer.isView(v)) { for (let i = 0; i < v.length; i++) s += val(v[i]) + ';'; } else s += val(v);
  }
  return s;
}
// what the actors' light changes between two lists of them (each one's shadow, swept away from the sun down to the floor, and
// the shade at its feet), as a box in the picture: 'same' when none moved, null when too much of the picture
function castRegion(A, B, x0, y0, w, h, R) {
  if (A.length !== B.length) return null;
  const S = enhU.uSunW.value, L = Math.hypot(S.x, S.y, S.z) || 1, sx = S.x / L, sy = S.y / L, sz = S.z / L, soft = roomFx.soft || 0;
  const DD = roomFx.day > 0 && roomLight.U && roomLight.U.uDayDir ? roomLight.U.uDayDir.value : null, DL = DD ? Math.hypot(DD.x, DD.y, DD.z) || 1 : 1, dx = DD ? DD.x / DL : 0, dy = DD ? DD.y / DL : 1, dz = DD ? DD.z / DL : 0;   // (the daylight's way, when it's on)
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity, any = false;
  const corner = (X, Y, Z) => { const [a, b] = isoProject(X, Y, Z); if (a < bx0) bx0 = a; if (a > bx1) bx1 = a; if (b < by0) by0 = b; if (b > by1) by1 = b; };
  const add = c => {
    const [x, y, z, r, hh] = c, t = sy > 0.05 ? Math.min((y + hh) / sy, 24576) : 24576, g = r * 1.3 + t * 0.32 * soft;
    for (let k = 0; k < 8; k++) corner(x + (k & 1 ? 1.8 : -1.8) * r, y - hh + (k & 2 ? hh * 2 : -1.3 * r), z + (k & 4 ? 1.8 : -1.8) * r);   // (the shade at its feet, and itself)
    for (let k = 0; k < 8; k++) corner(x - sx * t + (k & 1 ? g : -g), y - sy * t + (k & 2 ? hh + g : -hh - g), z - sz * t + (k & 4 ? g : -g));   // (where its shadow ends)
    if (DD) { const td = dy > 0.05 ? Math.min((y + hh) / dy, 24576) : 24576, g2 = r * 1.3 + td * 0.12; for (let k = 0; k < 8; k++) corner(x - dx * td + (k & 1 ? g2 : -g2), y - dy * td + (k & 2 ? hh + g2 : -hh - g2), z - dz * td + (k & 4 ? g2 : -g2)); }   // (its shade in the daylight)
  };
  for (let i = 0; i < A.length; i++) { const a = A[i], b = B[i]; if (a.some((v, k) => v !== b[k])) { add(a); add(b); any = true; } }
  if (!any) return 'same';
  const m = 12 + R, rx0 = Math.max(0, Math.floor(bx0 - x0 - m)), ry0 = Math.max(0, Math.floor(by0 - y0 - m)), rx1 = Math.min(w, Math.ceil(bx1 - x0 + m)), ry1 = Math.min(h, Math.ceil(by1 - y0 + m));
  if (rx1 <= rx0 || ry1 <= ry0) return 'same';
  return (rx1 - rx0) * (ry1 - ry0) > 0.5 * w * h ? null : [rx0, ry0, rx1, ry1];
}
function roomPalTex(pal, rc) {
  const key = `${picId(pal)}|${rc ? rc.luts.map(picId).join() + ':' + rc.of.join() : ''}`; if (roomLight.palKey === key && roomLight.palTex) return;
  const rows = rc ? rc.luts.length : 1, D = new Uint8Array(256 * rows * 4);
  for (let q = 0; q < rows; q++) { const Pq = q === 0 ? pal : rc.luts[q]; for (let c = 0; c < 256; c++) { const o = (q * 256 + c) * 4; D[o] = Pq[c * 3]; D[o + 1] = Pq[c * 3 + 1]; D[o + 2] = Pq[c * 3 + 2]; D[o + 3] = 255; } }
  if (roomLight.palTex) roomLight.palTex.dispose();
  const t = roomLight.palTex = new THREE.DataTexture(D, 256, rows, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
  if (!roomLight.lutOf) { const L = roomLight.lutOf = new THREE.DataTexture(new Uint8Array(512), 256, 1, THREE.RGFormat); L.magFilter = L.minFilter = THREE.NearestFilter; L.unpackAlignment = 2; }
  { const LD = roomLight.lutOf.image.data; for (let b = 0; b < 256; b++) LD[b * 2] = rc ? rc.of[b] : 0; } roomLight.lutOf.needsUpdate = true;
  roomLight.palKey = key;
}
// a brick drawn lower or thinner than its cube: a wall's cap, a piece of an arc or a moulding, a small part, a floor set low
// in its cell (its cube is solid to walk on, but what is drawn of it doesn't fill it: it closes in no corner)
function brickPartial(bkg, brick) { const I = brickInfo(bkg, brick); return !!I && (I.cap || I.piece || I.small || (I.flat && I.spr.hy > 3)); }
// lava blocks, by style (their light: LAVA_COL)
const LAVA_BLOCKS = { 10: new Set([26, 27, 28, 87, 109]), 11: new Set([12, 81, 82, 93, 94, 95, 96, 99, 101, 102, 103]) }, LAVA_COL = [1, 0.38, 0.1];
function relightRoom(r, grid, sc, clut, pal) {
  const lib = roomLibrary(state.bkg, grid.style), forbidden = state.bkg.H.forbidden + 1, C = grid.cells, V = roomLight.vox.image.data, lamps = [];
  // the cells as the light sees them (and the walls' field from them, below): the same while the room's shape is
  const vKey = `${roomLight.geoKey}|${roomFx.bake === false ? 0 : 1}|${picId(state.bkg)}`, newV = roomLight.vKey !== vKey;
  const lampOf = new Int16Array(256).fill(-1);   // which blocks are lamps here, lit from which of their bricks
  for (let b = 1; b < 256; b++) { const v = lampCfg.defs.get(`${grid.style}:${b - 1}`); if (Number.isInteger(v) && v >= 0 && v < 256) lampOf[b] = v; }
  if (newV) {
    V.fill(0); const drawn = [];
    for (let z = 0; z < CUBE_Z; z++) for (let x = 0; x < CUBE_X; x++) for (let y = 0; y <= isoView.maxY; y++) {
      const ci = ((z * 64 + x) * CUBE_Y + y) * 2, b = C[ci]; if (!b) continue;   // drawn bricks only: invisible ones cast no shadow
      const blk = lib.blocks[b - 1], e = blk && blk.bricks[C[ci + 1]]; if (!e || !e.brick || e.brick === forbidden) continue;
      const th = !(e.shape >= 2 && e.shape <= 13) && (roomFx.bake === false ? brickIsThing(state.bkg, e.brick, e.shape) : blockIsThing(state.bkg, lib, grid.style, b - 1)); V[x + 64 * (y + CUBE_Y * z)] = (e.shape & 63) | (th ? 128 : !th && e.shape === 1 && brickPartial(state.bkg, e.brick) ? 64 : 0);
      drawn.push(ci);
    }
    roomLight.drawnCi = Int32Array.from(drawn);
  }
  for (const ci of roomLight.drawnCi || []) {
    const b = C[ci], cell = ci >> 1, y = cell % CUBE_Y, xz = (cell / CUBE_Y) | 0, x = xz % 64, z = (xz / 64) | 0;
    if (lampOf[b] === C[ci + 1] && lamps.length < 64) { const key = `${grid.n}:${x},${y},${z}`, def = lampDefaults.get(`${grid.style}:${b - 1}`) || null, rc = def ? { ...def, ...(roomLamps.get(key) || {}) } : roomLamps.get(key) || {}, au = lampAuto(grid, x, y, z, b - 1), kind = rc.kind || (au.candle ? 'candle' : 'ambient'); const sp = rc.off || lampSpots.get(`${grid.style}:${b - 1}`) || ((kind === 'candle' || au.flame) && au.spot) || [0, 0, 0]; lamps.push([(x + 0.5 + sp[0]) * 512, (y + 0.5 + sp[1]) * 256, (z + 0.5 + sp[2]) * 512, key, rc, [x, y, z], b - 1, null, au, def]); }
  }
  if (newV) { roomLight.vox.needsUpdate = true; roomField(V); roomLight.vKey = vKey; }
  profMark('relight: cells');
  for (const f of roomFree.get(String(grid.n)) || []) if (lamps.length < 64) {   // lights added to this room
    const key = `${grid.n}:f${f.id}`; lamps.push([f.p[0], f.p[1], f.p[2], key, roomLamps.get(key) || {}, [Math.floor(f.p[0] / 512), Math.floor(f.p[1] / 256), Math.floor(f.p[2] / 512)], -1, f]);
  }
  roomLight.lavaN = 0;
  const LV = LAVA_BLOCKS[grid.style];
  if (LV && lightCfg.on && lamps.length < 64) {   // lava: a red light over each stretch of it
    const open = (X, Y, Z) => X < 0 || Z < 0 || X >= 64 || Z >= 64 || Y >= CUBE_Y || !C[((Z * 64 + X) * CUBE_Y + Y) * 2], bk = new Map();
    for (const ci of roomLight.drawnCi || []) {
      if (!LV.has(C[ci] - 1)) continue;
      const cell = ci >> 1, y = cell % CUBE_Y, xz = (cell / CUBE_Y) | 0, x = xz % 64, z = (xz / 64) | 0;
      if (!open(x, y + 1, z) && !open(x + 1, y, z) && !open(x, y, z + 1) && !open(x - 1, y, z) && !open(x, y, z - 1)) continue;   // (inside the lava)
      const k = `${x >> 2},${y >> 2},${z >> 2}`; let e = bk.get(k); if (!e) bk.set(k, e = [0, 0, 0, 0, k]);
      e[0] += x; e[1] += y; e[2] += z; e[3]++;
    }
    for (const e of [...bk.values()].sort((a, b) => b[3] - a[3]).slice(0, Math.min(24, 64 - lamps.length))) {
      const n = e[3], key = `${grid.n}:lava${e[4]}`, rc = { kind: 'ambient', col: LAVA_COL, reach: 3, pow: 0.3 + 0.5 * Math.min(1, n / 10), flick: 0, glow: false, ...(roomLamps.get(key) || {}) };
      lamps.push([(e[0] / n + 0.5) * 512, (e[1] / n + 1.2) * 256, (e[2] / n + 0.5) * 512, key, rc, null, -1, null, null, null, { lava: true }]); roomLight.lavaN++;
    }
  }
  roomLight.gemN = 0;
  for (const gm of roomGems(sc)) if (lamps.length < 64) {   // gems: each a small steady light of its colour at its middle
    const key = `${grid.n}:g${gm.o.index}`, rc = { kind: 'ambient', col: gm.col, reach: 1.25, pow: 0.42, flick: 0, glow: false, ...(roomLamps.get(key) || {}) };
    lamps.push([gm.x, gm.y, gm.z, key, rc, null, -1, null, null, null, { gem: gm.o.index }]); roomLight.gemN++;
  }
  if (roomLight.toneOf !== pal) {   // each colour's brightness, for the overlay-like weighting
    const T = roomLight.tone.image.data;
    for (let c = 0; c < 256; c++) T[c] = Math.round(0.299 * pal[c * 3] + 0.587 * pal[c * 3 + 1] + 0.114 * pal[c * 3 + 2]);
    roomLight.tone.needsUpdate = true; roomLight.toneOf = pal;
  }
  if (roomLight.clutOf !== clut) { roomLight.clut.image.data.set(clut); roomLight.clut.needsUpdate = true; roomLight.U.uNeutral.value = neutralLine(clut); roomLight.clutOf = clut; roomLight.lineGain = null; }
  if (!roomLight.lineGain) {   // how bright each step of the colour table really is, against the drawn step (for the actors' light)
    const nl = roomLight.U.uNeutral.value, lum = i => 0.299 * pal[i * 3] + 0.587 * pal[i * 3 + 1] + 0.114 * pal[i * 3 + 2], G = new Float32Array(16); let base = 0;
    for (let c = 0; c < 256; c++) { const v = lum(clut[nl * 256 + c]); if (v > 30 && v < 220) base += v; }
    for (let l = 0; l < 16; l++) { let sum = 0; for (let c = 0; c < 256; c++) { const v0 = lum(clut[nl * 256 + c]); if (v0 > 30 && v0 < 220) sum += lum(clut[l * 256 + c]); } G[l] = base ? sum / base : l / nl; }
    roomLight.lineGain = G;
  }
  const [x0, y0, x1, y1] = r.box, w = x1 - x0, h = y1 - y0, N = w * h;
  const geo = `${roomLight.geoKey}|${w}x${h}|${x0},${y0}|${roomLight.act ? roomLight.act.sig : 0}`, sameGeo = roomLight.texGeo === geo && !!roomLight.inTex && !!roomLight.blkTex && !!roomLight.bakeTex;
  if (!sameGeo) {   // the room's shape on the GPU (its picture, each pixel's cell and block): only when the room changed
    if (!roomLight.inTex || roomLight.inTex.image.width !== w || roomLight.inTex.image.height !== h) {
      if (roomLight.inTex) roomLight.inTex.dispose();
      roomLight.inTex = new THREE.DataTexture(new Uint8Array(N * 4), w, h, THREE.RGBAFormat);
      roomLight.inTex.magFilter = roomLight.inTex.minFilter = THREE.NearestFilter;
    }
    const D0 = roomLight.inTex.image.data; D0.fill(0);
    if (!roomLight.blkTex || roomLight.blkTex.image.width !== w || roomLight.blkTex.image.height !== h) {
      if (roomLight.blkTex) roomLight.blkTex.dispose();
      roomLight.blkTex = new THREE.DataTexture(new Uint8Array(N), w, h, THREE.RedFormat); roomLight.blkTex.magFilter = roomLight.blkTex.minFilter = THREE.NearestFilter; roomLight.blkTex.unpackAlignment = 1;
    }
    const Bk = roomLight.blkTex.image.data; Bk.fill(0);
    if (!roomLight.bakeTex || roomLight.bakeTex.image.width !== w || roomLight.bakeTex.image.height !== h) {   // each pixel's baked shape, from its brick's tile
      if (roomLight.bakeTex) roomLight.bakeTex.dispose();
      roomLight.bakeTex = new THREE.DataTexture(new Uint8Array(N * 4), w, h, THREE.RGBAFormat); roomLight.bakeTex.magFilter = roomLight.bakeTex.minFilter = THREE.NearestFilter;
    }
    const BK = roomLight.bakeTex.image.data; BK.fill(0); const tileOf = new Map(), DP = new Float32Array(N);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (y + y0) * ISO_W + x + x0, i = y * w + x, o = i * 4, cell = r.who[k], AL = roomLight.act;
      D0[o] = r.idx[k];
      if (AL && AL.w === w && AL.m[i] && !(r.ghost && r.ghost[k])) {   // a sprite object in front: its colour, place, shape and its own "block"
        const c1 = AL.cell[i] + 1; D0[o] = AL.idx[i]; D0[o + 1] = c1 & 255; D0[o + 2] = (c1 >> 8) & 255; D0[o + 3] = c1 >> 16; Bk[i] = AL.blk[i];
        BK[o] = AL.bk[o]; BK[o + 1] = AL.bk[o + 1]; BK[o + 2] = AL.bk[o + 2]; BK[o + 3] = AL.bk[o + 3]; continue;
      }
      if (cell < 0 || (r.ghost && r.ghost[k])) continue;
      const c1 = cell + 1; D0[o + 1] = c1 & 255; D0[o + 2] = (c1 >> 8) & 255; D0[o + 3] = c1 >> 16; Bk[i] = C[cell * 2] & 255;
      let tl = tileOf.get(cell);
      if (tl === undefined) { const blk = lib.blocks[C[cell * 2] - 1], e = blk && blk.bricks[C[cell * 2 + 1]]; tl = e && e.brick && e.brick !== forbidden ? brickBake(state.bkg, e.brick, pal, blockBakeCtx(state.bkg, lib, grid.style, C[cell * 2] - 1, forbidden)) : null; tileOf.set(cell, tl); }
      if (tl) { const cy = cell % CUBE_Y, xz = (cell / CUBE_Y) | 0, cx = xz % 64, cz = (xz / 64) | 0, X = x + x0 - (24 * (cx - cz) + ISO_OX), Y = y + y0 - (12 * (cx + cz) - 15 * cy + ISO_OY);
        if (X >= 0 && Y >= 0 && X < 48 && Y < 38) {
          const q = (Y * 48 + X) * 4; BK[o] = tl[q]; BK[o + 1] = tl[q + 1]; BK[o + 2] = tl[q + 2]; BK[o + 3] = tl[q + 3]; DP[i] = cx + cz + tl[q + 2] / 255 * 4;
        } }
    }
    if (roomFx.bake !== false) roomLight.wallTopPx = wallTops(r, x0, y0, w, h, BK, D0, roomLight.act && roomLight.act.w === w ? roomLight.act : null);
    roomLight.inTex.needsUpdate = true; roomLight.blkTex.needsUpdate = true; roomLight.bakeTex.needsUpdate = true; roomLight.texGeo = geo; roomLight.depthGeo = null;
  }
  const D = roomLight.inTex.image.data; roomLight.U.uBlk.value = roomLight.blkTex; roomLight.U.uBake.value = roomLight.bakeTex; roomLight.U.uUseBake.value = roomFx.bake === false ? 0 : 1; roomLight.U.uField.value = roomLight.field || null; roomLight.U.uCurve.value = roomFx.curve ?? 1;
  const U = roomLight.U, cast = roomCasters(sc);   // for shadows (when on) and contact shadows
  U.uIn.value = roomLight.inTex; U.uBox.value.set(x0, y0); U.uSunRef.value.copy(sceneLight(sc)); U.uShadows.value = lightCfg.shadows ? 1 : 0; U.uAO.value = lightCfg.ao; U.uSoft.value = roomFx.soft; U.uWallGrad.value = roomFx.wallGrad; U.uWallShadows.value = roomFx.wallShadows ? 1 : 0; U.uRelight.value = roomFx.relight ? 1 : 0; U.uRelief.value = roomFx.relief; U.uEdge.value = roomFx.edge; U.uHiK.value = roomFx.hiK; U.uRim.value = roomFx.rim ?? 1; U.uShine.value = roomFx.shine; enhU.uSeeLight.value = roomView.see === 1 ? 1 : 0; enhU.uSeeGradeOn.value = 0; U.uDebug.value = roomView.see; U.uBlurR.value = roomFx.smooth ? Math.round(2 + 4 * roomFx.soft) : 0;
  roomLight.lamps = lamps; U.uLampN.value = lamps.length;
  const lampBlk = q => {   // the block a lamp sits in (its fixture), as the block texture holds it
    if (q[10] && q[10].lava) return -2;   // (lava's light: not on the lava)
    if (!q[5]) return -1;   // (a gem's light: no fixture)
    const [cx, cy, cz] = q[5]; if (cx < 0 || cz < 0 || cx >= 64 || cz >= 64 || cy < 0 || cy >= CUBE_Y) return -1;
    const b = C[((cz * 64 + cx) * CUBE_Y + cy) * 2]; return b ? (b & 255) / 255 : -1;
  };
  U.uLampBlk.value.fill(-1);
  lamps.forEach((q, i) => { U.uLampBlk.value[i] = lampBlk(q); U.uLamp.value[i].set(q[0], q[1], q[2], (q[4].reach ?? lampCfg.reach) * 512); U.uLampK.value[i] = q[4].pow ?? 1; const lc = q[4].col || (roomLampKind(q) === 'candle' ? CANDLE_COL : [1, 0.84, 0.6]); U.uLampCol.value[i].set(lc[0], lc[1], lc[2]); });
  U.uLampPow.value = lampPow(); U.uMain.value = lampCfg.main;
  { const nl = lamps.length - roomLight.gemN - roomLight.lavaN, ng = roomLight.gemN, nv = roomLight.lavaN; opt('lpLampInfo').textContent = (nl ? `${nl} lamp${nl > 1 ? 's' : ''} lit here` : 'no lamps marked here') + (ng ? ` · ${ng} gem${ng > 1 ? 's' : ''} glowing` : '') + (nv ? ` · lava glowing (${nv} light${nv > 1 ? 's' : ''})` : ''); }
  U.uActN.value = cast.length; cast.forEach((a, i) => { U.uAct.value[i].set(a[0], a[1], a[2], a[3]); U.uActH.value[i] = a[4]; });
  for (const k of ['rt', 'rtD', 'rtL']) {
    if (!roomLight[k]) roomLight[k] = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    else if (roomLight[k].width !== w || roomLight[k].height !== h) { roomLight[k].setSize(w, h); if (k === 'rtD') roomLight.depthGeo = null; }
  }
  profMark('relight: textures');
  const mkRT = k => {
    if (!roomLight[k]) roomLight[k] = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    else if (roomLight[k].width !== w || roomLight[k].height !== h) { roomLight[k].setSize(w, h); if (k === 'rtS') roomLight.shKey = null; }
  };
  U.uSize.value.set(w, h); U.uDepth.value = null; U.uLightTex.value = null;   // a texture being drawn into can't be read in the same pass
  // pass 0: the picture's depth from the bricks' shapes (only when the room changed); pass 1: the light, with shadows from that picture
  if (roomLight.depthGeo !== geo) { U.uPass.value = 0; isoGL.setRenderTarget(roomLight.rtD); isoGL.render(roomLight.sc, roomLight.cam); roomLight.depthGeo = geo; }
  profMark('relight: depth pass');
  U.uDepth.value = roomLight.rtD.texture;
  // pass 6: the sun's shadows, kept while what they come from is the same
  const SN = enhU.uSunW.value, shKey = `${geo}|${SN.x},${SN.y},${SN.z}|${U.uSoft.value}|${U.uWallShadows.value}|${U.uUseBake.value}|${U.uCurve.value}`;
  U.uShTex.value = 0; U.uShadowTex.value = null;
  if (lightCfg.shadows) {
    mkRT('rtS');
    if (roomLight.shKey !== shKey) { U.uPass.value = 6; isoGL.setRenderTarget(roomLight.rtS); isoGL.render(roomLight.sc, roomLight.cam); isoGL.setRenderTarget(null); roomLight.shKey = shKey; }
    U.uShadowTex.value = roomLight.rtS.texture; U.uShTex.value = 1;
  }
  profMark('relight: sun shadows');
  roomLight.flkRaw = null; roomLight.out = null; roomLight.outW = w;
  roomLight.lit = U.uDebug.value !== 0 || roomView.see ? null : { w, h, cap: U.uNeutral.value, k: 15 * (1 - enhU.uBaked.value), tint: roomFx.lampTint ?? 0.5,
    cols: lamps.map(q => { const c = q[4].col || (roomLampKind(q) === 'candle' ? CANDLE_COL : [1, 0.84, 0.6]), m = Math.max(c[0], c[1], c[2], 0.01); return [c[0] / m, c[1] / m, c[2] / m]; }) };
  const rc = roomRecolorFor(grid, pal); roomPalTex(pal, rc);
  { const LD = roomLight.lutOf.image.data, LVs = LAVA_BLOCKS[grid.style]; let ch = false;   // (green: the lava blocks, which lava's own light leaves out)
    for (let b = 0; b < 256; b++) { const v = LVs && LVs.has(b - 1) ? 255 : 0; if (LD[b * 2 + 1] !== v) { LD[b * 2 + 1] = v; ch = true; } }
    if (ch) roomLight.lutOf.needsUpdate = true; U.uLutOf.value = roomLight.lutOf; }
  { if (!roomLight.winOf) { const T = roomLight.winOf = new THREE.DataTexture(new Uint8Array(256), 256, 1, THREE.RedFormat); T.magFilter = T.minFilter = THREE.NearestFilter; T.unpackAlignment = 1; T.needsUpdate = true; }
    const WD = roomLight.winOf.image.data, WS = roomWindowBlocks(grid.style); let ch = false;   // (the windows: daylight comes in through them)
    for (let b = 0; b < 256; b++) { const v = WS.has(b - 1) ? 255 : 0; if (WD[b] !== v) { WD[b] = v; ch = true; } }
    if (ch) roomLight.winOf.needsUpdate = true; U.uWinOf.value = roomLight.winOf; U.uDay.value = WS.size ? Math.max(0, roomFx.day || 0) : 0; }
  // an actor dragged: only where its shadow and the shade at its feet were and are, when nothing else changed since
  const drag = !!(sceneEdit.drag && sceneEdit.drag.room && sceneEdit.drag.moved) || !!(play.on && play.room), lkey = drag ? roomLightKey(U) + '|' + roomLight.palKey : null;
  let part = null;
  if (drag && roomLight.lkey === lkey && roomLight.pixW === w && roomLight.pix && roomLight.pix.length === N * 4 && roomLight.castLast) part = castRegion(roomLight.castLast, cast, x0, y0, w, h, U.uBlurR.value);
  roomLight.lkey = lkey; roomLight.castLast = cast.map(a => a.slice()); roomLight.dirty = null;
  if (part === 'same') { roomLight.dirty = [0, 0, 0, 0]; roomLight.active = true; return; }   // (nothing that casts moved: the picture as it was)
  const go = (rt, grow) => {   // a pass into rt: all of it, or only the part (grown by what the pass after it reads around each pixel)
    if (part) { const gx0 = Math.max(0, part[0] - grow), gy0 = Math.max(0, part[1] - grow), gx1 = Math.min(w, part[2] + grow), gy1 = Math.min(h, part[3] + grow); rt.scissor.set(gx0, gy0, gx1 - gx0, gy1 - gy0); rt.scissorTest = true; }
    isoGL.setRenderTarget(rt); isoGL.render(roomLight.sc, roomLight.cam); isoGL.setRenderTarget(null); rt.scissorTest = false;
  };
  U.uPass.value = 1;
  if (U.uBlurR.value >= 1 && U.uDebug.value < 2) {   // pass 1: the change of light; pass 2: smoothed over each surface, then the colours
    go(roomLight.rtL, U.uBlurR.value + 1);
    U.uPass.value = 2; U.uLightTex.value = roomLight.rtL.texture;
  }
  go(roomLight.rt, 0); U.uPass.value = 1; U.uLightTex.value = null;
  profMark('relight: light passes');
  // the highlights: the main light's and every lamp's in one pass, put into the picture's colours (not drawn over it each frame)
  if (!part) {
    roomLight.hiRGB = null; roomLight.hiRaw = null; roomLight.hi = null; roomLight.hiOn = false;
    if (roomLight.lit && ((roomFx.hiK > 0 && lampCfg.main > 0.02) || ((roomFx.hiK > 0 || (roomFx.rim ?? 1) > 0) && lamps.length && lampPow() > 0.001))) {
      mkRT('rtH');
      const hc = roomFx.hiCol || [1, 0.94, 0.82]; U.uHiCol.value.set(hc[0], hc[1], hc[2]); U.uPass.value = 4; U.uPalTex.value = roomLight.palTex; U.uLutOf.value = roomLight.lutOf;   // (the rims read the art's colours)
      isoGL.setRenderTarget(roomLight.rtH); isoGL.render(roomLight.sc, roomLight.cam); isoGL.setRenderTarget(null); U.uPass.value = 1;
      roomLight.hiOn = true;   // (read by pass 5; the flicker reads its pixels' share where it needs them)
    }
  }
  profMark('relight: highlight pass');
  // pass 5: the colours, read back once into the picture (or the part of it)
  U.uPalTex.value = roomLight.palTex; U.uLutOf.value = roomLight.lutOf; U.uSee.value = roomView.see || 0; U.uCapL.value = U.uNeutral.value; U.uKL.value = 15 * (1 - enhU.uBaked.value); U.uTintK.value = roomFx.lampTint ?? 0.5;
  U.uSwing.value.fill(0); U.uHasHi.value = roomLight.hiOn ? 1 : 0; U.uHiTex.value = roomLight.hiOn ? roomLight.rtH.texture : null;
  if (roomLight.lit) lamps.forEach((q, i) => { if (!part) U.uSwing.value[i] = 0.125 * Math.min(4, lampFlick(q) * 8); const c = roomLight.lit.cols[i]; U.uLampColN.value[i].set(c[0], c[1], c[2]); });
  mkRT('rtC');
  U.uPass.value = 5; U.uLightTex.value = roomLight.rt.texture;
  go(roomLight.rtC, 0);
  U.uPass.value = 1; U.uLightTex.value = null; U.uHiTex.value = null;
  if (part) {
    const pw = part[2] - part[0], ph = part[3] - part[1], buf = new Uint8Array(pw * ph * 4); isoGL.readRenderTargetPixels(roomLight.rtC, part[0], part[1], pw, ph, buf);
    for (let j = 0; j < ph; j++) roomLight.pix.set(buf.subarray(j * pw * 4, (j + 1) * pw * 4), ((part[1] + j) * w + part[0]) * 4);
    roomLight.dirty = part;
  } else {
    if (!roomLight.pix || roomLight.pix.length !== N * 4) roomLight.pix = new Uint8Array(N * 4);
    isoGL.readRenderTargetPixels(roomLight.rtC, 0, 0, w, h, roomLight.pix); roomLight.pixW = w;
  }
  profMark('relight: colours + read');
  roomLight.active = true;
}
function pickLamp(e) {
  const t = roomTarget(e); if (!(t.cell >= 0)) return;
  const g = isoView.room, b = g.cells[t.cell * 2], k = g.cells[t.cell * 2 + 1]; if (!b) return;
  const key = `${g.style}:${b - 1}`, had = lampCfg.defs.has(key);
  if (had) lampCfg.defs.delete(key); else lampCfg.defs.set(key, k);
  saveLampDefs(); drawRoom(false);
  status(`${had ? 'No longer a lamp' : 'Now a lamp'}: block ${b - 1} of style ${g.style}${had ? '' : `, lit from its brick ${k}`} · every copy in rooms of this style`);
}
// room lamps glow: an added warm halo over each, faint by day, strong as the main light goes down
function paintLampGlow() {
  if (!lightCfg.on || !roomLight.active || !roomLight.lamps || !roomLight.lamps.length || !isoView.render || roomView.see) return;
  const k = Math.min(1, lampPow() * (1.15 - lampCfg.main) * 0.9), lp = lampPow();
  const [bx0, by0] = isoView.render.box, S = isoView.scale; if (!(S > 0) || lp <= 0.001) return;   // the view not laid out yet
  const t = performance.now() / 1000;
  isoCtx.save();
  for (const q of roomLight.lamps) {
    const rc = q[4] || {}, pow = rc.pow ?? 1, fk = lampFlick(q), f = fk > 0 ? flickAt(flickSeed(q[3]), t) * fk : 0;
    const col = rc.col || [1, 0.84, 0.6], [a, b] = isoProject(q[0], q[1], q[2]), x = isoView.tx + (a - bx0) * S, y = isoView.ty + (b - by0) * S;
    const c255 = (m, al) => `rgba(${Math.round(col[0] * 255 * m)},${Math.round(col[1] * 255 * m)},${Math.round(col[2] * 255 * m)},${al})`;
    if (f !== 0 && !roomLight.flk) {   // (when the room's own light can't flicker) the flame's light on what is around it: a little more, a little less
      const R = (rc.reach ?? lampCfg.reach) * 30 * S, amp = Math.min(0.3, 0.16 * Math.abs(f) * pow * lp * (1.15 - 0.55 * lampCfg.main));
      const g = isoCtx.createRadialGradient(x, y, 0, x, y, R);
      if (f > 0) { isoCtx.globalCompositeOperation = 'lighter'; g.addColorStop(0, c255(1, amp)); g.addColorStop(0.5, c255(0.9, amp * 0.35)); g.addColorStop(1, c255(0.8, 0)); }
      else { isoCtx.globalCompositeOperation = 'multiply'; const v = Math.round(255 * (1 - amp)); g.addColorStop(0, `rgb(${v},${v},${v})`); g.addColorStop(0.55, `rgb(${Math.round(255 - (255 - v) * 0.35)},${Math.round(255 - (255 - v) * 0.35)},${Math.round(255 - (255 - v) * 0.35)})`); g.addColorStop(1, 'rgb(255,255,255)'); }
      isoCtx.fillStyle = g; isoCtx.fillRect(x - R, y - R, 2 * R, 2 * R);
    }
    if (roomLampKind(q) === 'candle' && !(q[8] && q[8].flame)) { drawCandleFlame(a, b, f, t, flickSeed(q[3])); }
    if (rc.glow === false || k <= 0.02) continue;
    const gl = roomLight.glows && roomLight.glows.get(q[3]);
    if (gl) {
      let al = k * (rc.glowK ?? 1) * (1 + 0.45 * f) * 0.9;
      isoCtx.globalCompositeOperation = 'lighter';
      while (al > 0.01) { isoCtx.globalAlpha = Math.min(1, al); isoCtx.drawImage(gl.cv, isoView.tx + gl.x * S, isoView.ty + gl.y * S, gl.cv.width * S, gl.cv.height * S); al -= 1; }
      isoCtx.globalAlpha = 1; continue;
    }
    if (roomLight.glows) continue;   // no art to glow on near it
    const kk = Math.min(1.3, k * pow * (1 + 0.45 * f)), R = 44 * S;
    isoCtx.globalCompositeOperation = 'lighter';
    const g = isoCtx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, c255(1, 0.6 * kk)); g.addColorStop(0.18, c255(0.85, 0.3 * kk)); g.addColorStop(0.55, c255(0.7, 0.08 * kk)); g.addColorStop(1, c255(0.6, 0));
    isoCtx.fillStyle = g; isoCtx.fillRect(x - R, y - R, 2 * R, 2 * R);
  }
  isoCtx.restore();
}
// the room's picked lamp, ringed
function paintRoomLampSel() {
  const q = roomLampSel && roomLight.lamps && roomLight.lamps.find(l => l[3] === roomLampSel); if (!q || !isoView.render) return;
  const [bx0, by0] = isoView.render.box, S = isoView.scale, [a, b] = isoProject(q[0], q[1], q[2]);
  isoCtx.save(); isoCtx.strokeStyle = '#7fd6ff'; isoCtx.lineWidth = 2; isoCtx.setLineDash([4, 3]); isoCtx.beginPath(); isoCtx.arc(isoView.tx + (a - bx0) * S, isoView.ty + (b - by0) * S, 12, 0, Math.PI * 2); isoCtx.stroke(); isoCtx.restore();
}
function paintLamps() {
  if (!lampCfg.picking || !roomLight.lamps || !isoView.render) return;
  const [bx0, by0] = isoView.render.box, S = isoView.scale;
  isoCtx.save(); isoCtx.strokeStyle = '#ffe14d'; isoCtx.lineWidth = 2; isoCtx.shadowColor = '#000'; isoCtx.shadowBlur = 3;
  for (const q of roomLight.lamps) { if (q[10]) continue; const [a, b] = isoProject(q[0], q[1], q[2]); isoCtx.beginPath(); isoCtx.arc(isoView.tx + (a - bx0) * S, isoView.ty + (b - by0) * S, 7, 0, Math.PI * 2); isoCtx.stroke(); }
  isoCtx.restore();
}
opt('lpMain').addEventListener('input', e => { lampCfg.main = +e.target.value / 100; updateLightPanel(); });
opt('lpLamp').addEventListener('input', e => { lampCfg.pow = +e.target.value / 100; updateLightPanel(); });
opt('lpReach').addEventListener('input', e => { lampCfg.reach = +e.target.value; updateLightPanel(); });
opt('lpPick').addEventListener('click', () => {
  lampCfg.picking = !lampCfg.picking; updateLightPanel(); paintIso();
  if (lampCfg.picking && state.mode === 'isle' && isleEdit.tool !== 'look') setIsleTool('look');   // lamps are picked with clicks of the look tool
  if (lampCfg.picking) status(state.mode === 'isle' ? 'Click an object to make it a lamp, or a lamp to stop it being one. Every copy of it on the island follows; lamps shine at sunset and night.'
    : 'Click a lamp to make it a light; click it again to remove it. Every copy of it in rooms of this style lights up.');
});
roomLight.lamps = [];
