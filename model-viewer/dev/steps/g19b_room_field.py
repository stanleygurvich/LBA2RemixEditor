import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- a room with its own light, redrawn: the cells as the light sees them and the walls' field from them made again only
#     when the room's shape changed (it was ~25 ms of every redraw: a lamp tuned, an actor dragged) ---
P.one("""  const lib = roomLibrary(state.bkg, grid.style), forbidden = state.bkg.H.forbidden + 1, C = grid.cells, V = roomLight.vox.image.data, lamps = [];
  V.fill(0);
  for (let z = 0; z < CUBE_Z; z++) for (let x = 0; x < CUBE_X; x++) for (let y = 0; y <= isoView.maxY; y++) {
    const ci = ((z * 64 + x) * CUBE_Y + y) * 2, b = C[ci]; if (!b) continue;   // drawn bricks only: invisible ones cast no shadow
    const blk = lib.blocks[b - 1], e = blk && blk.bricks[C[ci + 1]]; if (!e || !e.brick || e.brick === forbidden) continue;
    V[x + 64 * (y + CUBE_Y * z)] = (e.shape & 127) | (!(e.shape >= 2 && e.shape <= 13) && (roomFx.bake === false ? brickIsThing(state.bkg, e.brick, e.shape) : blockIsThing(state.bkg, lib, grid.style, b - 1)) ? 128 : 0);
    if (lampCfg.defs.get(`${grid.style}:${b - 1}`) === C[ci + 1] && lamps.length < 64) {""",
      """  const lib = roomLibrary(state.bkg, grid.style), forbidden = state.bkg.H.forbidden + 1, C = grid.cells, V = roomLight.vox.image.data, lamps = [];
  // the cells as the light sees them (and the walls' field from them, below): the same while the room's shape is
  const vKey = `${roomLight.geoKey}|${roomFx.bake === false ? 0 : 1}|${picId(state.bkg)}`, newV = roomLight.vKey !== vKey;
  const lampOf = new Int16Array(256).fill(-1);   // which blocks are lamps here, lit from which of their bricks
  for (let b = 1; b < 256; b++) { const v = lampCfg.defs.get(`${grid.style}:${b - 1}`); if (Number.isInteger(v) && v >= 0 && v < 256) lampOf[b] = v; }
  if (newV) V.fill(0);
  for (let z = 0; z < CUBE_Z; z++) for (let x = 0; x < CUBE_X; x++) for (let y = 0; y <= isoView.maxY; y++) {
    const ci = ((z * 64 + x) * CUBE_Y + y) * 2, b = C[ci]; if (!b) continue;   // drawn bricks only: invisible ones cast no shadow
    const blk = lib.blocks[b - 1], e = blk && blk.bricks[C[ci + 1]]; if (!e || !e.brick || e.brick === forbidden) continue;
    if (newV) V[x + 64 * (y + CUBE_Y * z)] = (e.shape & 127) | (!(e.shape >= 2 && e.shape <= 13) && (roomFx.bake === false ? brickIsThing(state.bkg, e.brick, e.shape) : blockIsThing(state.bkg, lib, grid.style, b - 1)) ? 128 : 0);
    if (lampOf[b] === C[ci + 1] && lamps.length < 64) {""")
P.one("""  roomLight.vox.needsUpdate = true; profMark('relight: cells');
  roomField(V);""", """  if (newV) { roomLight.vox.needsUpdate = true; roomField(V); roomLight.vKey = vKey; }
  profMark('relight: cells');""")
# the field itself: the same sums in the same order, without a call per sample or new buffers each time (~25 → ~5 ms)
P.one("""function roomField(V) {
  const X = 64, Y = CUBE_Y, Z = 64, N = X * Y * Z, at = (x, y, z) => x + X * (y + Y * z);
  let A = new Float32Array(N), B = new Float32Array(N);
  for (let i = 0; i < N; i++) A[i] = V[i] && V[i] < 128 ? 1 : 0;
  const K = [1, 4, 6, 4, 1].map(v => v / 16);
  const blur = (dx, dy, dz) => {
    B.fill(0);
    for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
      let s0 = 0;
      for (let k = -2; k <= 2; k++) { const xx = x + dx * k, yy = y + dy * k, zz = z + dz * k; const inside = xx >= 0 && yy >= 0 && zz >= 0 && xx < X && yy < Y && zz < Z; s0 += K[k + 2] * (inside ? A[at(xx, yy, zz)] : yy < 0 ? 1 : 0); }   // under the room: solid
      B[at(x, y, z)] = s0;
    }
    const t = A; A = B; B = t;
  };
  blur(1, 0, 0); blur(0, 0, 1); blur(0, 1, 0);
  if (!roomLight.field) { roomLight.field = new THREE.DataTexture(new Uint8Array(N * 4), X, Y * Z, THREE.RGBAFormat); roomLight.field.magFilter = roomLight.field.minFilter = THREE.NearestFilter; }
  const F = roomLight.field.image.data, g = (x, y, z) => x < 0 || z < 0 || x >= X || z >= Z ? 0 : y < 0 ? 1 : y >= Y ? 0 : A[at(x, y, z)];
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
    // a level is half a cell high: its step counts twice
    const gx = g(x - 1, y, z) - g(x + 1, y, z), gy = 2 * (g(x, y - 1, z) - g(x, y + 1, z)), gz = g(x, y, z - 1) - g(x, y, z + 1), l = Math.hypot(gx, gy, gz), o = at(x, y, z) * 4;""",
      """function roomField(V) {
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
    const gx = xm - xp, gy = 2 * (ym - yp), gz = zm - zp, l = Math.hypot(gx, gy, gz), o = i * 4;""")
P.save()
