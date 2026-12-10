/* --- Actors in rooms, drawn into the isometric picture as the game does ---
   LongProjectPointIso with the camera on the room's grid origin: a world point lands 23 px
   right of and 15 px below its cell's brick position (Map2Screen). Each actor is rendered
   with a matching orthographic projection, then bricks in front are put back over it with
   DrawOverBrick's rule. Sprites (≥ 100, SPRITES.HQR) are blitted at the projected point plus
   the offsets in RESS.HQR entry 5 (PtrProjectSprite). */
const isoGL = new THREE.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true, antialias: false });
isoGL.setPixelRatio(1); isoGL.setClearColor(0x000000, 0);
const isoScene = new THREE.Scene(), isoCam = new THREE.Camera(); isoCam.matrixAutoUpdate = false;
const roomActorUniforms = { ...uniforms, uPal: { value: new THREE.DataTexture(new Uint8Array(1024), 256, 1, THREE.RGBAFormat) },
  uClut: { value: new THREE.DataTexture(new Uint8Array(65536), 256, 256, THREE.RedFormat) }, uHasClut: { value: 0 },
  uLight: { value: new THREE.Vector3(0, 1, 0) }, uHighlight: { value: -1 }, uFogOn: { value: 0 }, uRankCount: { value: 0 }, uEnh: { value: 0 }, uShadowOn: { value: 0 }, uSunScale: { value: 1 }, uLampAdd: { value: 0 }, uAtmo: { value: 0 }, uIsleLampN: { value: 0 }, uLampShadowN: { value: 0 } };
for (const k of ['uPal', 'uClut']) { const t = roomActorUniforms[k].value; t.magFilter = t.minFilter = THREE.NearestFilter; t.unpackAlignment = 1; }
const roomActorMat = [false, true].map(tr => new THREE.ShaderMaterial({ uniforms: roomActorUniforms, vertexShader: vert, fragmentShader: frag,
  glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: tr, depthWrite: !tr }));
const roomDiscMat = [false, true].map(tr => new THREE.ShaderMaterial({ uniforms: { uPal: roomActorUniforms.uPal, uRankCount: roomActorUniforms.uRankCount, uAlpha: { value: tr ? 0.5 : 1 } },
  glslVersion: THREE.GLSL3, transparent: tr, depthWrite: !tr,
  vertexShader: /* glsl */`
    attribute float aColor; attribute float aRadius; attribute float aRank; attribute float aTop; uniform float uRankCount; flat varying float vColor; flat varying float vR; flat varying float vTop;
    void main() {
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      if (uRankCount > 0.0) gl_Position.z = 1.0 - 2.0 * (aRank + 0.5) / uRankCount;
      vR = floor(aRadius * 34.0 / 512.0);   // radius += radius + (radius << 5); radius >>= 9
      gl_PointSize = 2.0 * vR + 1.0; vColor = aColor; vTop = aTop;
    }`,
  fragmentShader: /* glsl */`
    precision highp float; uniform sampler2D uPal; uniform float uAlpha;
    flat varying float vColor; flat varying float vR; flat varying float vTop; out vec4 fragColor;
    void main() {
      vec2 d = (gl_PointCoord - 0.5) * (2.0 * vR + 1.0);
      if (dot(d, d) > vR * vR + vR) discard;
      int c = int(vColor + 0.5);
      if (vR >= 2.0 && uAlpha > 0.99) {
        vec2 q = vec2(d.x, -d.y) / (vR + 0.5); vec3 n = vec3(q, sqrt(max(1.0 - dot(q, q), 0.0)));
        float l = max(dot(n, normalize(vec3(-0.45, 0.6, 0.66))), 0.0);
        c = (c & 240) | clamp(int(floor(max(float(c & 15), vTop) * (0.5 + 0.62 * l) + 3.5 * pow(l, 14.0) + 0.5)), 0, 15);
      } else if (uAlpha > 0.99) c = (c & 240) | clamp(int(max(float(c & 15), floor(vTop * 0.8 + 0.5))), 0, 15);   // a small ball: as bright as a lit one on average
      fragColor = vec4(texelFetch(uPal, ivec2(c, 0), 0).rgb * uAlpha, uAlpha);
    }` }));
roomDiscMat[1].blending = THREE.CustomBlending; roomDiscMat[1].blendSrc = THREE.OneFactor; roomDiscMat[1].blendDst = THREE.OneMinusSrcAlphaFactor;
const roomLineMat = new THREE.ShaderMaterial({ uniforms: { uPal: roomActorUniforms.uPal, uRankCount: roomActorUniforms.uRankCount }, glslVersion: THREE.GLSL3,
  vertexShader: /* glsl */`attribute float aColor; attribute float aRank; uniform float uRankCount; flat varying float vColor;
    void main() { vColor = aColor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      if (uRankCount > 0.0) gl_Position.z = 1.0 - 2.0 * (aRank + 0.5) / uRankCount; }`,
  fragmentShader: /* glsl */`precision highp float; uniform sampler2D uPal; flat varying float vColor; out vec4 fragColor;
    void main() { fragColor = vec4(texelFetch(uPal, ivec2(int(vColor + 0.5), 0), 0).rgb, 1.0); }` });
function roomExtras(m) {
  if (m.roomExtras) return m.roomExtras;
  const ex = m.extras, out = [];
  if (ex) {
    for (const tr of [false, true]) {
      const q = ex.spheres.filter(x => x.transp === tr); if (!q.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(q.flatMap(x => x.at), 3));
      g.setAttribute('aColor', new THREE.Float32BufferAttribute(q.map(x => x.color), 1));
      g.setAttribute('aRadius', new THREE.Float32BufferAttribute(q.map(x => x.r), 1));
      g.setAttribute('aTop', new THREE.Float32BufferAttribute(q.map(x => x.top ?? (x.color & 15)), 1));
      g.setAttribute('aRank', new THREE.Float32BufferAttribute(q.length, 1));
      g.userData.spheres = q.map(x => ex.spheres.indexOf(x));
      out.push(new THREE.Points(g, roomDiscMat[tr ? 1 : 0]));
    }
    if (ex.lines.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(ex.lines.flatMap(l => [...l.a, ...l.b]), 3));
      g.setAttribute('aColor', new THREE.Float32BufferAttribute(ex.lines.flatMap(l => [l.color, l.color]), 1));
      g.setAttribute('aRank', new THREE.Float32BufferAttribute(ex.lines.length * 2, 1));
      g.userData.lines = true;
      out.push(new THREE.LineSegments(g, roomLineMat));
    }
    for (const o of out) o.frustumCulled = false;
  }
  return (m.roomExtras = out);
}
// The engine's draw order for one actor (AFF_OBJ.CPP EntityCreation). Indoors ProjectListIso
// writes (x + z) >> 1 of each turned point over its Z, so that is the sort key: a face sorts by
// its farthest corner (TestZFar), a line by its farther end, a sphere by its centre. Faces turned
// away (TestVisible, on the integer screen points) are skipped. Keys tie-break in file order:
// faces, then lines, then spheres. Returns how many things are drawn; each gets its place in aRank.
function rankActor(m, rot, o) {
  const P = m.posed.world, e = rot.elements, n = P.length / 3;
  const key = new Int32Array(n), sx = new Int32Array(n), sy = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const X = Math.trunc(e[0] * x + e[4] * y + e[8] * z), Y = Math.trunc(e[1] * x + e[5] * y + e[9] * z), Z = Math.trunc(e[2] * x + e[6] * y + e[10] * z);
    key[i] = (X + Z) >> 1;
    const ax = X + o.x, ay = Y + o.y, az = Z + o.z;
    sx[i] = ((ax - az) * 3) >> 6; sy[i] = ((ax + az) * 6 - ay * 15) >> 8;
  }
  const items = [], at = [0, 0];
  let ord = 0;
  for (const p of m.body.polys) {
    const t = polyKind(p) === 2 ? 1 : 0, nv = p.quad ? 6 : 3, start = at[t]; at[t] += nv;
    const [a, b, c] = p.verts;
    if ((sx[b] - sx[a]) * (sy[a] - sy[c]) - (sy[b] - sy[a]) * (sx[a] - sx[c]) < 0) continue;
    let k = key[p.verts[0]]; for (const v of p.verts) k = Math.min(k, key[v]);
    items.push({ k, ord: ord++, poly: t, start, nv });
  }
  const ex = m.extras;
  if (ex) {
    ex.lines.forEach((l, i) => items.push({ k: Math.min(key[l.p1], key[l.p2]), ord: ord++, line: i }));
    ex.spheres.forEach((q, i) => items.push({ k: key[q.p], ord: ord++, sphere: i }));
  }
  items.sort((u, v) => u.k - v.k || u.ord - v.ord);
  const rank = (g, len) => {
    let a = g.attributes.aRank;
    if (!a || a.count !== len) { a = new THREE.Float32BufferAttribute(new Float32Array(len), 1); g.setAttribute('aRank', a); }
    a.array.fill(-1); a.needsUpdate = true; return a.array;
  };
  const polyRank = m.g.map(g => g ? rank(g, g.attributes.position.count) : null);
  const extraGeo = roomExtras(m).map(x => x.geometry);
  const lineRank = extraGeo.find(g => g.userData.lines), sphereRank = new Float32Array(ex ? ex.spheres.length : 0);
  const lr = lineRank ? rank(lineRank, lineRank.attributes.position.count) : null;
  items.forEach((it, r) => {
    if (it.poly !== undefined) polyRank[it.poly].fill(r, it.start, it.start + it.nv);
    else if (it.line !== undefined) { lr[it.line * 2] = r; lr[it.line * 2 + 1] = r; }
    else sphereRank[it.sphere] = r;
  });
  for (const g of extraGeo) if (g.userData.spheres) { const a = rank(g, g.userData.spheres.length); g.userData.spheres.forEach((si, j) => { a[j] = sphereRank[si]; }); }
  return items.length;
}
// a posed model's extent: its faces, and its spheres at their radius
function modelBox(m) {
  if (m.box) return m.box;
  const bb = new THREE.Box3();
  for (const g of m.g) if (g) bb.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position));
  if (m.extras) {
    for (const q of m.extras.spheres) { bb.expandByPoint(new THREE.Vector3(...q.at).addScalar(q.r)); bb.expandByPoint(new THREE.Vector3(...q.at).addScalar(-q.r)); }
    for (const l of m.extras.lines) { bb.expandByPoint(new THREE.Vector3(...l.a)); bb.expandByPoint(new THREE.Vector3(...l.b)); }
  }
  return (m.box = bb);
}
const isoProject = (X, Y, Z) => [24 * (X - Z) / 512 + ISO_OX + 23, 12 * (X + Z) / 512 - 15 * Y / 256 + ISO_OY + 15];
function decodeGraph(d, n = 0) {   // AffGraph from a sprite bank (offset table first)
  const o = d[n * 4] | (d[n * 4 + 1] << 8) | (d[n * 4 + 2] << 16) | (d[n * 4 + 3] << 24);
  const w = d[o], h = d[o + 1], hx = (d[o + 2] << 24) >> 24, hy = (d[o + 3] << 24) >> 24, px = new Uint8Array(w * h), mask = new Uint8Array(w * h);
  let s = o + 4;
  for (let y = 0; y < h; y++) {
    let x = 0, nb = d[s++];
    while (nb-- > 0) {
      const c = d[s], op = c >> 6, k = (c & 0x3f) + 1;
      if (op === 0) { s++; x += k; }
      else if (op === 1) { s++; for (let i = 0; i < k; i++, x++) { if (x < w) { px[y * w + x] = d[s]; mask[y * w + x] = 1; } s++; } }
      else { const col = d[s + 1]; s += 2; for (let i = 0; i < k; i++, x++) if (x < w) { px[y * w + x] = col; mask[y * w + x] = 1; } }
    }
  }
  return { w, h, hx, hy, px, mask };
}
// SPRIRAW.HQR (ScaleSprite, SCALESPI.CPP): offset table, then Delta_X, Delta_Y, Hot_X, Hot_Y (signed)
// and Delta_X × Delta_Y palette bytes, uncompressed; colour 0 is see-through.
function decodeRawSprite(d, n = 0) {
  const o = d[n * 4] | (d[n * 4 + 1] << 8) | (d[n * 4 + 2] << 16) | (d[n * 4 + 3] << 24);
  const w = d[o], h = d[o + 1], hx = (d[o + 2] << 24) >> 24, hy = (d[o + 3] << 24) >> 24;
  if (o + 4 + w * h > d.length) throw new Error('raw sprite runs past its entry');
  const px = d.slice(o + 4, o + 4 + w * h), mask = px.map(c => (c ? 1 : 0));
  return { w, h, hx, hy, px, mask };
}
// A sprite actor's picture and its placement offset (PtrProjectSprite): sprites from 100 up are
// SPRITES.HQR with offsets in RESS.HQR entry 5, the rest SPRIRAW.HQR with offsets in entry 8.
state.spriteCache = new Map();
function actorSprite(num) {
  if (state.spriteCache.has(num)) return state.spriteCache.get(num);
  let v = null;
  try {
    const raw = num < 100, bank = raw ? state.spriraw : state.sprites;
    const e = bank && bank[num];
    if (e && !e.empty) {
      const d = hqrEntryData(e), img = raw ? decodeRawSprite(d) : decodeGraph(d);
      const zv = state.ress && state.ress[raw ? 8 : 5] && hqrEntryData(state.ress[raw ? 8 : 5]);
      const zd = zv && zv.length >= (num + 1) * 16 ? new DataView(zv.buffer, zv.byteOffset, zv.byteLength) : null;
      // the table row: screen offset dx, dy, then the sprite's box XMin XMax YMin YMax ZMin ZMax (InitSprite)
      const Z = k => (zd ? zd.getInt16(num * 16 + k * 2, true) : 0);
      v = { ...img, raw, dx: Z(0), dy: Z(1), box: [Z(2), Z(3), Z(4), Z(5), Z(6), Z(7)] };
    }
  } catch { v = null; }
  state.spriteCache.set(num, v); return v;
}
// IncrustGrm (GRILLE.CPP): an active GRM zone copies LBA_BKG.HQR entry Grm_Start + My_Grm + Info0
// (dx, dy, dz, then dx × dz columns of dy cells) into the grid at the zone's corner cell.
function roomCells(bkg, base, sc, grmOn = isoView.grmOn) {
  const on = sc.zones.filter(z => z.type === 3 && grmOn && grmOn.get(z.index));
  if (!on.length) return base.cells;
  const cells = base.cells.slice();
  for (const z of on) {
    const e = bkg.entries[bkg.H.grm + base.grm + z.info[0]];
    const d = e && !e.empty ? hqrEntryData(e) : null; if (!d) continue;
    const dx = d[0], dy = d[1], dz = d[2], xo = Math.floor(z.box[0] / 512), yo = Math.floor(z.box[1] / 256), zo = Math.floor(z.box[2] / 512);
    let s = 3;
    for (let cz = zo; cz < zo + dz; cz++) for (let cx = xo; cx < xo + dx; cx++) {
      for (let k = 0; k < dy; k++, s += 2) {
        const y = yo + k; if (cx < 0 || cx >= 64 || cz < 0 || cz >= 64 || y < 0 || y >= CUBE_Y) continue;
        const o = ((cz * 64 + cx) * CUBE_Y + y) * 2; cells[o] = d[s]; cells[o + 1] = d[s + 1];
      }
    }
  }
  return cells;
}
// The door command in an actor's track script (GERETRAK.CPP), walking commands by their
// argument sizes as SearchOffsetTrack does: OPEN_LEFT/RIGHT/UP/DOWN (21–24) carry the width.
const TRACK_ARGS = (() => {
  const a = new Uint8Array(256);
  for (const op of [9, 2, 4, 15, 12, 8, 17, 41, 42, 43, 44, 45, 48, 52]) a[op] = 1;
  for (const op of [3, 14, 27, 28, 29, 31, 32, 13, 7, 33, 21, 22, 23, 24, 20, 10, 16, 38, 50, 51]) a[op] = 2;
  for (const op of [34, 6]) a[op] = 4;
  for (const op of [18, 39, 36, 49]) a[op] = 5;
  return a;
})();
const SPRITE_CLIP = 1 << 3;
function trackDoor(o) {
  if (o.door !== undefined) return o.door;
  const t = o.trackScript && o.trackScript.bytes; o.door = null;
  if (!t) return null;
  for (let p = 0; p < t.length;) {
    const op = t[p++];
    if (op === 0) break;
    if (op === 30) { while (p < t.length && t[p]) p++; p++; continue; }   // PLAY_ACF: a name
    if (op >= 21 && op <= 24 && p + 1 < t.length) {
      const width = (t[p] | (t[p + 1] << 8)) << 16 >> 16;
      const dir = ['left', 'right', 'up', 'down'][op - 21];
      o.door = { dir, width, dx: op === 21 ? -width : op === 22 ? width : 0, dz: op === 23 ? -width : op === 24 ? width : 0 };
      break;
    }
    p += TRACK_ARGS[op];
  }
  return o.door;
}
function roomScenesOf(n) { return (state.bkg && state.bkg.scenesOf.get(n)) || []; }
// WorldColBrick for DrawOverBrick: the collision shape at a cell (0 when empty)
function cellShape(g, lib, x, y, z) {
  if (x < 0 || x >= 64 || z < 0 || z >= 64 || y < 0 || y >= CUBE_Y) return 0;
  const ci = ((z * 64 + x) * CUBE_Y + y) * 2, b = g.cells[ci]; if (!b) return g.cells[ci + 1];   // invisible brick: its shape
  const blk = lib.blocks[b - 1], e = blk && blk.bricks[g.cells[ci + 1]]; return e ? e.shape : 0;
}
function bricksCover(g, lib, cell, xm, ym, zm) {
  const Y = cell % CUBE_Y, xz = (cell - Y) / CUBE_Y, X = xz % 64, Z = (xz - X) / 64;
  const shape = cellShape(g, lib, X, Y, Z);
  if (shape > 1 ? Y < ym + 1 : Y < ym) return false;
  return (X >= xm && Z >= zm)
    || (X > xm && cellShape(g, lib, X - 1, Y, Z) !== 1 && cellShape(g, lib, X, Y, Z + 1) >= 1)
    || (Z > zm && cellShape(g, lib, X, Y, Z - 1) !== 1 && cellShape(g, lib, X + 1, Y, Z) >= 1);
}
// DrawOverBrick3, used for sprites through DrawRecover3(X + XMax, Y, Z + ZMax, YMax)
function spriteCover(o, spr, clipped) {
  const b = spr.box, ym = Math.floor(o.y / 256), ymax = Math.floor((o.y + b[3]) / 256);
  const xm = Math.floor((o.x + (clipped ? 0 : b[1])) / 512), zm = Math.floor((o.z + (clipped ? 0 : b[5])) / 512);
  return cell => {
    const Y = cell % CUBE_Y, xz = (cell - Y) / CUBE_Y, X = xz % 64, Z = (xz - X) / 64;
    if (Y > ymax) return Z >= zm || X >= xm;
    if (Y >= ym) return (Z === zm && X === xm) || Z > zm || X > xm;
    return false;
  };
}
const roomActorPics = { sc: null, map: new Map(), ids: new WeakMap(), n: 0 };
const roomCoverMemo = { g: new Int32Array(CUBE_X * CUBE_Y * CUBE_Z), v: new Uint8Array(CUBE_X * CUBE_Y * CUBE_Z), gen: 0 };   // a brick's cover over the actor being drawn, by cell   // actor → { sig, x0, y0, ww, hh, buf }
const picId = o => { if (!o) return 0; let v = roomActorPics.ids.get(o); if (!v) roomActorPics.ids.set(o, v = ++roomActorPics.n); return v; };
// the shared uniforms' values, as a number: the same number while they are the same (those set here per actor or per room,
// and the ones ticking every frame, left out)
const ROOM_ACTOR_OWN = new Set(['uLight', 'uPal', 'uClut', 'uHasClut', 'uEnh', 'uSunScale', 'uLampAdd', 'uRankCount', 'uRainTime', 'uReflMat']);
const roomLookIds = new Map(); let roomLookN = 0;
function roomActorLook() {
  let s = '';
  for (const k in roomActorUniforms) {
    if (ROOM_ACTOR_OWN.has(k)) continue;
    const v = roomActorUniforms[k].value;
    if (typeof v === 'number' || typeof v === 'boolean') s += v + ',';
    else if (!v) s += '-,';
    else if (v.isColor) s += v.r + ' ' + v.g + ' ' + v.b + ',';
    else if (v.isVector4) s += v.x + ' ' + v.y + ' ' + v.z + ' ' + v.w + ',';
    else if (v.isVector3) s += v.x + ' ' + v.y + ' ' + v.z + ',';
    else if (v.isVector2) s += v.x + ' ' + v.y + ',';
    else if (v.isTexture) s += 't' + picId(v) + '.' + v.version + ',';   // (which one, and how often its pixels were changed)
    else if (Array.isArray(v)) s += 'a' + v.length + ',';
    else s += '?,';
  }
  let id = roomLookIds.get(s);
  if (id === undefined) { if (roomLookIds.size > 64) roomLookIds.clear(); roomLookIds.set(s, id = ++roomLookN); }
  return id;
}
function drawRoomActors(sc, r, rgba, w, h, pal, clut) {
  if (roomActorPics.sc !== sc) { roomActorPics.sc = sc; roomActorPics.map.clear(); }
  const g = isoView.room, lib = roomLibrary(state.bkg, g.style), [bx, by] = r.box;
  // light: SetLightVector(alpha, beta) with the iso camera unturned → the third row of InitMatrixStd
  const L = matStd(sc.alphaLight, sc.betaLight, 0);
  roomActorUniforms.uLight.value.set(L[6], L[7], L[8]).normalize();
  const pd = roomActorUniforms.uPal.value.image.data;
  for (let i = 0; i < 256; i++) { pd[i * 4] = pal[i * 3]; pd[i * 4 + 1] = pal[i * 3 + 1]; pd[i * 4 + 2] = pal[i * 3 + 2]; pd[i * 4 + 3] = 255; }
  roomActorUniforms.uPal.value.needsUpdate = true;
  if (clut) { roomActorUniforms.uClut.value.image.data.set(clut); roomActorUniforms.uClut.value.needsUpdate = true; }
  roomActorUniforms.uHasClut.value = clut ? 1 : 0;
  roomActorUniforms.uEnh.value = lightCfg.on && roomLight.active ? 1 : 0; roomActorUniforms.uSunScale.value = 1;
  let list = [{ hero: true, ...HERO, x: sc.hero.x, y: sc.hero.y, z: sc.hero.z, beta: 0, flags: 0, index: 0 }, ...sc.actors];
  try { list = tlRoomList(sc, list); } catch { }   // a story timeline step: who's there, and where
  if (play.on && play.room && rp.model && list[0] && list[0].hero) list[0] = { ...list[0], x: Math.round(play.x), y: Math.round(play.y), z: Math.round(play.z), beta: Math.round(play.beta) & 4095, play: true };   // (playing: where he is)
  // back to front, as the engine sorts its objects
  const order = list.map((o, k) => k).sort((a, b) => (list[a].x + list[a].z) - (list[b].x + list[b].z) || list[a].y - list[b].y);
  const placed = [], anims = [];   // (anims: the ANIM_3DS actors drawn, for room-anim.js)
  const flk = new Map(), amask = new Uint8Array(w * h);   // actor pixels lit by lamps: [lamp, its share]; every pixel an actor covers
  const AL = roomLight.active && roomLight.act && roomLight.act.w === w ? roomLight.act : null, rank = new Int32Array(list.length); order.forEach((k, n) => { rank[k] = n; });
  const CM = roomCoverMemo;
  const put = (k, o, sx, sy, getRGBA, cover, lightFn, preLit) => {   // one actor's pixels onto the picture, under bricks in front (lit by the room's light)
    const xm = Math.floor(o.x / 512), ym = Math.floor(o.y / 256), zm = Math.floor(o.z / 512);
    const cov0 = cover || (cell => bricksCover(g, lib, cell, xm, ym, zm)), gen = CM.gen = (CM.gen + 1) | 0 || 1, CG = CM.g, CV = CM.v;   // (asked once per cell: an actor's pixels share a few cells)
    cover = cell => { if (CG[cell] !== gen) { CG[cell] = gen; CV[cell] = cov0(cell) ? 1 : 0; } return CV[cell] === 1; };
    let ax0 = w, ay0 = h, ax1 = -1, ay1 = -1;
    getRGBA((X, Y, cr, cg, cb, a) => {
      const ix = sx + X - bx, iy = sy + Y - by; if (ix < 0 || iy < 0 || ix >= w || iy >= h) return;
      if (ix < ax0) ax0 = ix; if (ix > ax1) ax1 = ix; if (iy < ay0) ay0 = iy; if (iy > ay1) ay1 = iy;
      const gk = (iy + by) * ISO_W + ix + bx, cell = r.who[gk], ii = iy * w + ix;
      if (preLit) { if (AL.k[ii] === k) { amask[ii] = 1; r.who[gk] = -2 - k; } return; }   // a sprite object: drawn and lit with the room already
      if (AL && AL.m[ii] && AL.k[ii] !== k && rank[AL.k[ii]] > rank[k]) return;   // a sprite object stands in front
      if (cell >= 0 && !(r.ghost && r.ghost[gk]) && cover(cell)) return;
      const q = (iy * w + ix) * 4, inv = 1 - a / 255;
      if (lightFn) { const m = lightFn(X, Y); cr = Math.min(a, cr * m[0]); cg = Math.min(a, cg * m[1]); cb = Math.min(a, cb * m[2]); }
      amask[iy * w + ix] = 1;
      if (lightFn && lightFn.lamp >= 0 && a >= 250) flk.set(q, [lightFn.lamp, lightFn.frac(Y)]); else flk.delete(q);
      rgba[q] = cr + rgba[q] * inv; rgba[q + 1] = cg + rgba[q + 1] * inv; rgba[q + 2] = cb + rgba[q + 2] * inv; rgba[q + 3] = 255;
      if (a > 128) r.who[gk] = -2 - k;
    });
    if (ax1 >= 0) roomTouched.push([ax0, ay0, ax1 + 1, ay1 + 1]);
  };
  // a 3D actor's picture (as read back: rows bottom up), the same as put with its pixels one by one
  const putPic = (k, o, sx, sy, buf, ww, hh, lightFn) => {
    const xm = Math.floor(o.x / 512), ym = Math.floor(o.y / 256), zm = Math.floor(o.z / 512), gen = CM.gen = (CM.gen + 1) | 0 || 1, CG = CM.g, CV = CM.v, W = r.who, GH = r.ghost;
    const lm = lightFn ? new Float32Array(hh * 3) : null, fr = lightFn && lightFn.lamp >= 0 ? new Array(hh) : null;   // its light by row (it changes only up the body)
    if (lm) for (let j = 0; j < hh; j++) { const m = lightFn(0, j); lm[j * 3] = m[0]; lm[j * 3 + 1] = m[1]; lm[j * 3 + 2] = m[2]; if (fr) fr[j] = [lightFn.lamp, lightFn.frac(j)]; }
    const i0 = Math.max(0, bx - sx), i1 = Math.min(ww, bx + w - sx), j0 = Math.max(0, by - sy), j1 = Math.min(hh, by + h - sy);
    let ax0 = w, ay0 = h, ax1 = -1, ay1 = -1;
    for (let j = j0; j < j1; j++) {
      const iy = sy + j - by, row = (hh - 1 - j) * ww;
      for (let i = i0; i < i1; i++) {
        const s = (row + i) * 4, a = buf[s + 3]; if (!a) continue;
        const ix = sx + i - bx;
        if (ix < ax0) ax0 = ix; if (ix > ax1) ax1 = ix; if (iy < ay0) ay0 = iy; if (iy > ay1) ay1 = iy;
        const gk = (iy + by) * ISO_W + ix + bx, cell = W[gk], ii = iy * w + ix;
        if (AL && AL.m[ii] && AL.k[ii] !== k && rank[AL.k[ii]] > rank[k]) continue;   // a sprite object stands in front
        if (cell >= 0 && !(GH && GH[gk])) { if (CG[cell] !== gen) { CG[cell] = gen; CV[cell] = bricksCover(g, lib, cell, xm, ym, zm) ? 1 : 0; } if (CV[cell] === 1) continue; }
        let cr = buf[s], cg = buf[s + 1], cb = buf[s + 2];
        const q = ii * 4, inv = 1 - a / 255;
        if (lm) { const t = j * 3; cr = Math.min(a, cr * lm[t]); cg = Math.min(a, cg * lm[t + 1]); cb = Math.min(a, cb * lm[t + 2]); }
        amask[ii] = 1;
        if (fr && a >= 250) flk.set(q, fr[j]); else if (flk.size) flk.delete(q);
        rgba[q] = cr + rgba[q] * inv; rgba[q + 1] = cg + rgba[q + 1] * inv; rgba[q + 2] = cb + rgba[q + 2] * inv; rgba[q + 3] = 255;
        if (a > 128) W[gk] = -2 - k;
      }
    }
    if (ax1 >= 0) roomTouched.push([ax0, ay0, ax1 + 1, ay1 + 1]);
  };
  let drawn = 0, markers = 0;
  const dragged = sceneEdit.drag && sceneEdit.drag.room && sceneEdit.drag.moved ? sceneEdit.drag.sel : null;   // (an actor being dragged)
  const look = roomActorLook();
  for (const k of order) {
    const o = list[k];
    const [px, py] = isoProject(o.x, o.y, o.z);
    if (piGoneActor(sc, o)) continue;   // (playing: an item he took)
    if ((o.flags & OBJ_INVISIBLE) && !o.hero) { placed.push({ k, o, px, py, marker: true, hidden: true }); markers++; continue; }   // (not there at the start)
    if (o.flags & SPRITE_3D) {
      const spr = actorPicture(o);   // indoors both kinds are drawn 1:1 (DEF_SCALE_FACTOR)
      if (spr) {
        // doors (SPRITE_CLIP): an open door has slid its width along its track's OPEN direction,
        // and is always clipped to the fixed box in Info..Info3 (screen, from world 0,0,0)
        const clipped = (o.flags & SPRITE_CLIP) !== 0, door = clipped ? trackDoor(o) : null;
        const open = door && isoView.doorsOpen && isoView.doorsOpen.has(o.index);
        const [qx, qy] = open ? isoProject(o.x + door.dx, o.y, o.z + door.dz) : [px, py];
        const sx = Math.round(qx) + spr.dx + spr.hx, sy = Math.round(qy) + spr.dy + spr.hy;
        const [ox0, oy0] = isoProject(0, 0, 0);
        const clip = clipped ? [o.info[0] + ox0, o.info[1] + oy0, o.info[2] + ox0, o.info[3] + oy0] : null;
        put(k, o, sx, sy, f => { for (let j = 0; j < spr.h; j++) for (let i = 0; i < spr.w; i++) {
          const t = j * spr.w + i; if (!spr.mask[t]) continue;
          if (clip && (sx + i < clip[0] || sx + i > clip[2] || sy + j < clip[1] || sy + j > clip[3])) continue;
          const c = spr.px[t] * 3; f(i, j, pal[c], pal[c + 1], pal[c + 2], 255);
        } }, spriteCover(o, spr, clipped), AL ? null : roomActorLightFn(o, o.y, spr.h * 256 / 15, spr.h), !!AL);
        if ((o.flags & ANIM_3DS) && o.fps > 0 && !clipped) anims.push({ k, o, qx: Math.round(qx), qy: Math.round(qy), clipped });
        drawn++; continue;
      }
      placed.push({ k, o, px, py, marker: true }); markers++; continue;
    }
    const m = o.play ? rp.model : actorModel(o);   // (playing: his pose this frame)
    if (!m || (o.body === 255 && !o.hero)) { placed.push({ k, o, px, py, marker: true, hidden: !!m }); markers++; continue; }   // (no body: drawn as nothing)
    // screen box of the posed model, turned and placed
    const bb = modelBox(m);
    const rot = betaMatrix(o.beta), corners = [];
    for (const cx of [bb.min.x, bb.max.x]) for (const cy of [bb.min.y, bb.max.y]) for (const cz of [bb.min.z, bb.max.z]) {
      const v = new THREE.Vector3(cx, cy, cz).applyMatrix4(rot); corners.push(isoProject(o.x + v.x, o.y + v.y, o.z + v.z));
    }
    const x0 = Math.floor(Math.min(...corners.map(c => c[0]))) - 2, y0 = Math.floor(Math.min(...corners.map(c => c[1]))) - 2;
    const ww = Math.min(Math.ceil(Math.max(...corners.map(c => c[0]))) + 2 - x0, 1024), hh = Math.min(Math.ceil(Math.max(...corners.map(c => c[1]))) + 2 - y0, 1024);
    if (ww <= 0 || hh <= 0) continue;
    // the main light and the sun's shadows in the model's own shading; the lamps (their light, walls, colour) on its pixels below
    let sunScale = 1;
    if (roomActorUniforms.uEnh.value && lightCfg.shadows) {
      const H = bb.max.y - bb.min.y; let seen = 0;
      for (const f of [0.2, 0.5, 0.85]) seen += roomSunSeen(roomLight.vox.image.data, [o.x, o.y + bb.min.y + H * f, o.z], enhU.uSunW.value) ? 1 : 0;
      sunScale = seen / 3;
    }
    if (roomActorUniforms.uEnh.value) sunScale *= lampCfg.main;
    const lightFn = roomActorLightFn(o, o.y + bb.min.y, bb.max.y - bb.min.y, hh, true);
    const pkey = o.hero ? 'hero' : 'a' + o.index, psig0 = `${picId(m)}|${picId(m.g[0])}|${picId(pal)}|${picId(clut)}|${o.beta}|${sc.alphaLight},${sc.betaLight}|${roomActorUniforms.uEnh.value}|${look}`, psig = `${psig0}|${o.x},${o.y},${o.z}|${sunScale}|${x0},${y0},${ww},${hh}`;
    const kept = roomActorPics.map.get(pkey);
    if (kept && kept.sig === psig) {   // as last drawn
      putPic(k, o, x0, y0, kept.buf, ww, hh, lightFn);
      drawn++; continue;
    }
    if (kept && kept.sig0 === psig0 && dragged && (o.hero ? dragged.kind === 'hero' : dragged.kind === 'actor' && dragged.index === o.index)) {   // being dragged
      putPic(k, o, kept.x0 + Math.round(px - kept.px), kept.y0 + Math.round(py - kept.py), kept.buf, kept.ww, kept.hh, lightFn);
      drawn++; continue;
    }
    const rtA = roomLight.rtA || (roomLight.rtA = new THREE.WebGLRenderTarget(1024, 1024, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    rtA.viewport.set(0, 0, ww, hh); rtA.scissor.set(0, 0, ww, hh); rtA.scissorTest = true;
    // world → this box's clip space: x by (X − Z), y by (X + Z) and Y, depth along the view (1, 0.8, 1)
    const a = 24 / 512, b = 12 / 512, e = 15 / 256, R = 60000, dc = o.x + 0.8 * o.y + o.z;
    const cx0 = ISO_OX + 23 - x0, cy0 = ISO_OY + 15 - y0;
    isoCam.projectionMatrix.set(2 * a / ww, 0, -2 * a / ww, 2 * cx0 / ww - 1,
      -2 * b / hh, 2 * e / hh, -2 * b / hh, 1 - 2 * cy0 / hh,
      -1 / R, -0.8 / R, -1 / R, dc / R, 0, 0, 0, 1);
    isoCam.projectionMatrixInverse.copy(isoCam.projectionMatrix).invert();
    isoScene.clear();
    const grp = new THREE.Group();
    for (let t = 0; t < 2; t++) if (m.g[t]) { const mesh = new THREE.Mesh(m.g[t], roomActorMat[t]); mesh.frustumCulled = false; grp.add(mesh); }
    for (const x of roomExtras(m)) grp.add(x);
    roomActorUniforms.uRankCount.value = rankActor(m, rot, o);
    grp.position.set(o.x, o.y, o.z); grp.quaternion.setFromRotationMatrix(rot); grp.updateMatrixWorld(true);
    isoScene.add(grp);
    roomActorUniforms.uSunScale.value = sunScale; roomActorUniforms.uLampAdd.value = 0;
    isoGL.setRenderTarget(rtA); isoGL.clear(); isoGL.render(isoScene, isoCam);
    const buf = new Uint8Array(ww * hh * 4); isoGL.readRenderTargetPixels(rtA, 0, 0, ww, hh, buf); isoGL.setRenderTarget(null);
    roomActorPics.map.set(pkey, { sig: psig, sig0: psig0, buf, ww, hh, x0, y0, px, py });
    putPic(k, o, x0, y0, buf, ww, hh, lightFn);
    drawn++;
  }
  isoScene.clear(); roomActorUniforms.uRankCount.value = 0;
  return { list, drawn, markers: placed, flk, amask, anims, rank };
}

