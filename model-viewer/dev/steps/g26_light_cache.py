import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()

# --- 1. the room's lamps from a list of its drawn cells (kept with the cells as the light sees them), not a walk through all
#     64 x 25 x 64 cells and their blocks at every redraw (12-44 ms in a big room) ---
P.one("""  if (newV) V.fill(0);
  for (let z = 0; z < CUBE_Z; z++) for (let x = 0; x < CUBE_X; x++) for (let y = 0; y <= isoView.maxY; y++) {
    const ci = ((z * 64 + x) * CUBE_Y + y) * 2, b = C[ci]; if (!b) continue;   // drawn bricks only: invisible ones cast no shadow
    const blk = lib.blocks[b - 1], e = blk && blk.bricks[C[ci + 1]]; if (!e || !e.brick || e.brick === forbidden) continue;
    if (newV) { const th = !(e.shape >= 2 && e.shape <= 13) && (roomFx.bake === false ? brickIsThing(state.bkg, e.brick, e.shape) : blockIsThing(state.bkg, lib, grid.style, b - 1)); V[x + 64 * (y + CUBE_Y * z)] = (e.shape & 63) | (th ? 128 : !th && e.shape === 1 && brickPartial(state.bkg, e.brick) ? 64 : 0); }
    if (lampOf[b] === C[ci + 1] && lamps.length < 64) {""", """  if (newV) {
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
    if (lampOf[b] === C[ci + 1] && lamps.length < 64) {""")

# --- 2. the sun's shadows kept (pass 6): the same while the room, its sprite objects, the sun and the shadow settings are. A
#     slider, a lamp or an actor moved takes them as they were (the actors' own shadows are apart: actorShade) ---
P.one("""  uniform sampler2D uHiTex, uPalTex, uLutOf;""", """  uniform sampler2D uShadowTex; uniform int uShTex;   // the sun's shadows as kept (pass 6)
  uniform sampler2D uHiTex, uPalTex, uLutOf;""")
P.one("""    vec3 P = vec3((float(x) + u) * 512.0, (float(y) + v) * 256.0, (float(z) + w) * 512.0);
    float tone0 = texelFetch(uTone, ivec2(c, 0), 0).r;""", """    vec3 P = vec3((float(x) + u) * 512.0, (float(y) + v) * 256.0, (float(z) + w) * 512.0);
    if (uPass == 6) { float s6 = 1.0; if (uShadows == 1 && dot(n, uSun) > -0.1) s6 = softShadow(P / vec3(512.0, 256.0, 512.0) + n * vec3(0.03, 0.06, 0.03)); fragColor = vec4(s6, 0.0, 0.0, 1.0); return; }   // the sun's shadows, kept
    float tone0 = texelFetch(uTone, ivec2(c, 0), 0).r;""")
P.one("""sh = mix(1.0, softShadow(P / vec3(512.0, 256.0, 512.0) + n * vec3(0.03, 0.06, 0.03)) * actorShade(P), smoothstep(-0.1, 0.12, nG));""",
      """sh = mix(1.0, (uShTex == 1 ? texelFetch(uShadowTex, px, 0).r : softShadow(P / vec3(512.0, 256.0, 512.0) + n * vec3(0.03, 0.06, 0.03))) * actorShade(P), smoothstep(-0.1, 0.12, nG));""")
P.one("""        if (hl * uMain > lim && uShadows == 1) hl *= spriteShadow(P / W + n * vec3(0.03, 0.06, 0.03), normalize(uSun / W));""",
      """        if (hl * uMain > lim && uShadows == 1) hl *= uShTex == 1 ? texelFetch(uShadowTex, px, 0).r : spriteShadow(P / W + n * vec3(0.03, 0.06, 0.03), normalize(uSun / W));""")
P.one("""uSwing: { value: new Float32Array(64) },""", """uSwing: { value: new Float32Array(64) }, uShadowTex: { value: null }, uShTex: { value: 0 },""")

# --- 3. an actor dragged in a lit room: the light worked out again only around it (its shadow swept away from the sun down to
#     the floor, the shade at its feet), when nothing else changed; the rest of the picture stays as it was. The highlights
#     don't take the actors (kept); the flicker leaves that part alone until you let go, then the whole room is lit again ---
P.one("""  profMark('relight: textures');
  U.uSize.value.set(w, h); U.uDepth.value = null; U.uLightTex.value = null;   // a texture being drawn into can't be read in the same pass
  // pass 0: the picture's depth from the bricks' shapes (only when the room changed); pass 1: the light, with shadows from that picture
  if (roomLight.depthGeo !== geo) { U.uPass.value = 0; isoGL.setRenderTarget(roomLight.rtD); isoGL.render(roomLight.sc, roomLight.cam); roomLight.depthGeo = geo; }
  profMark('relight: depth pass');
  U.uPass.value = 1; U.uDepth.value = roomLight.rtD.texture;
  if (U.uBlurR.value >= 1 && U.uDebug.value < 2) {   // pass 1: the change of light; pass 2: smoothed over each surface, then the colours
    isoGL.setRenderTarget(roomLight.rtL); isoGL.render(roomLight.sc, roomLight.cam);
    U.uPass.value = 2; U.uLightTex.value = roomLight.rtL.texture;
  }
  isoGL.setRenderTarget(roomLight.rt); isoGL.render(roomLight.sc, roomLight.cam); isoGL.setRenderTarget(null); U.uPass.value = 1; U.uLightTex.value = null;
  profMark('relight: light passes');
  roomLight.flkRaw = null; roomLight.out = null; roomLight.outW = w;
  roomLight.lit = U.uDebug.value !== 0 || roomView.see ? null : { w, h, cap: U.uNeutral.value, k: 15 * (1 - enhU.uBaked.value), tint: roomFx.lampTint ?? 0.5,
    cols: lamps.map(q => { const c = q[4].col || (roomLampKind(q) === 'candle' ? CANDLE_COL : [1, 0.84, 0.6]), m = Math.max(c[0], c[1], c[2], 0.01); return [c[0] / m, c[1] / m, c[2] / m]; }) };
  // the highlights: the main light's and every lamp's in one pass, put into the picture's colours (not drawn over it each frame)
  roomLight.hiRGB = null; roomLight.hiRaw = null; roomLight.hi = null; roomLight.hiOn = false;
  if (roomFx.hiK > 0 && roomLight.lit && (lampCfg.main > 0.02 || (lamps.length && lampPow() > 0.001))) {
    if (!roomLight.rtH) roomLight.rtH = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    else if (roomLight.rtH.width !== w || roomLight.rtH.height !== h) roomLight.rtH.setSize(w, h);
    const hc = roomFx.hiCol || [1, 0.94, 0.82]; U.uHiCol.value.set(hc[0], hc[1], hc[2]); U.uPass.value = 4;
    isoGL.setRenderTarget(roomLight.rtH); isoGL.render(roomLight.sc, roomLight.cam); isoGL.setRenderTarget(null); U.uPass.value = 1;
    roomLight.hiOn = true;   // (read by pass 5; the flicker reads its pixels' share where it needs them)
  }
  profMark('relight: highlight pass');
  // pass 5: the colours, read back once into the picture
  roomPalTex(pal, roomRecolorFor(grid, pal));
  U.uPalTex.value = roomLight.palTex; U.uLutOf.value = roomLight.lutOf; U.uSee.value = roomView.see || 0; U.uCapL.value = U.uNeutral.value; U.uKL.value = 15 * (1 - enhU.uBaked.value); U.uTintK.value = roomFx.lampTint ?? 0.5;
  U.uSwing.value.fill(0); U.uHasHi.value = roomLight.hiOn ? 1 : 0; U.uHiTex.value = roomLight.hiOn ? roomLight.rtH.texture : null;
  if (roomLight.lit) lamps.forEach((q, i) => { U.uSwing.value[i] = 0.125 * Math.min(4, lampFlick(q) * 8); const c = roomLight.lit.cols[i]; U.uLampColN.value[i].set(c[0], c[1], c[2]); });
  if (!roomLight.rtC) roomLight.rtC = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  else if (roomLight.rtC.width !== w || roomLight.rtC.height !== h) roomLight.rtC.setSize(w, h);
  U.uPass.value = 5; U.uLightTex.value = roomLight.rt.texture;
  isoGL.setRenderTarget(roomLight.rtC); isoGL.render(roomLight.sc, roomLight.cam); isoGL.setRenderTarget(null);
  U.uPass.value = 1; U.uLightTex.value = null; U.uHiTex.value = null;
  if (!roomLight.pix || roomLight.pix.length !== N * 4) roomLight.pix = new Uint8Array(N * 4);
  isoGL.readRenderTargetPixels(roomLight.rtC, 0, 0, w, h, roomLight.pix); roomLight.pixW = w;
  profMark('relight: colours + read');
  roomLight.active = true;""", """  profMark('relight: textures');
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
  // an actor dragged: only where its shadow and the shade at its feet were and are, when nothing else changed since
  const drag = !!(sceneEdit.drag && sceneEdit.drag.room && sceneEdit.drag.moved), lkey = drag ? roomLightKey(U) + '|' + roomLight.palKey : null;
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
    if (roomFx.hiK > 0 && roomLight.lit && (lampCfg.main > 0.02 || (lamps.length && lampPow() > 0.001))) {
      mkRT('rtH');
      const hc = roomFx.hiCol || [1, 0.94, 0.82]; U.uHiCol.value.set(hc[0], hc[1], hc[2]); U.uPass.value = 4;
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
  roomLight.active = true;""")
# each colour's brightness worked out (and sent to the GPU) when the palette changes, not at every redraw
P.one("""  const T = roomLight.tone.image.data;   // each colour's brightness, for the overlay-like weighting
  for (let c = 0; c < 256; c++) T[c] = Math.round(0.299 * pal[c * 3] + 0.587 * pal[c * 3 + 1] + 0.114 * pal[c * 3 + 2]);
  roomLight.tone.needsUpdate = true;""", """  if (roomLight.toneOf !== pal) {   // each colour's brightness, for the overlay-like weighting
    const T = roomLight.tone.image.data;
    for (let c = 0; c < 256; c++) T[c] = Math.round(0.299 * pal[c * 3] + 0.587 * pal[c * 3 + 1] + 0.114 * pal[c * 3 + 2]);
    roomLight.tone.needsUpdate = true; roomLight.toneOf = pal;
  }""")
# every setting the light passes take but the actors, as one string (the same string: the same light but for them)
P.one("""function roomPalTex(pal, rc) {""", """const ROOM_LIGHT_SKIP = new Set(['uAct', 'uActH', 'uActN', 'uPass', 'uLightTex', 'uHiTex', 'uDepth', 'uShadowTex', 'uShTex', 'uFlk', 'uFlkS', 'uFlkE', 'uFlkTex', 'uDeltaOut', 'uSwing', 'uLampColN', 'uPalTex', 'uLutOf']);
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
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity, any = false;
  const corner = (X, Y, Z) => { const [a, b] = isoProject(X, Y, Z); if (a < bx0) bx0 = a; if (a > bx1) bx1 = a; if (b < by0) by0 = b; if (b > by1) by1 = b; };
  const add = c => {
    const [x, y, z, r, hh] = c, t = sy > 0.05 ? Math.min((y + hh) / sy, 24576) : 24576, g = r * 1.3 + t * 0.32 * soft;
    for (let k = 0; k < 8; k++) corner(x + (k & 1 ? 1.8 : -1.8) * r, y - hh + (k & 2 ? hh * 2 : -1.3 * r), z + (k & 4 ? 1.8 : -1.8) * r);   // (the shade at its feet, and itself)
    for (let k = 0; k < 8; k++) corner(x - sx * t + (k & 1 ? g : -g), y - sy * t + (k & 2 ? hh + g : -hh - g), z - sz * t + (k & 4 ? g : -g));   // (where its shadow ends)
  };
  for (let i = 0; i < A.length; i++) { const a = A[i], b = B[i]; if (a.some((v, k) => v !== b[k])) { add(a); add(b); any = true; } }
  if (!any) return 'same';
  const m = 12 + R, rx0 = Math.max(0, Math.floor(bx0 - x0 - m)), ry0 = Math.max(0, Math.floor(by0 - y0 - m)), rx1 = Math.min(w, Math.ceil(bx1 - x0 + m)), ry1 = Math.min(h, Math.ceil(by1 - y0 + m));
  if (rx1 <= rx0 || ry1 <= ry0) return 'same';
  return (rx1 - rx0) * (ry1 - ry0) > 0.5 * w * h ? null : [rx0, ry0, rx1, ry1];
}
function roomPalTex(pal, rc) {""")

# --- drawRoom: a part of the light worked out again (an actor dragged) puts back only that part, where the actors were, and
#     where they are; the flicker leaves that part until you let go. The GPU's picture keeps the flickering pixels' colours
#     at rest (so a part put back from it is the room's own colours) ---
P.one("""  let FP = null, fn = 0, FPB = null;   // (lit: the pixels a flickering lamp reaches, and their light as the GPU left it)
  if (PIX) {
    Dd.set(PIX);""", """  let FP = null, fn = 0, FPB = null;   // (lit: the pixels a flickering lamp reaches, and their light as the GPU left it)
  const DT = PIX && roomLight.dirty && keep.litKey === geoKey ? roomLight.dirty : null, litRects = DT ? prev.concat(DT[2] > DT[0] ? [DT] : []) : null;
  if (DT) {   // (an actor dragged: the light worked out again there, and where the actors were last time)
    for (const q of litRects) for (let y = Math.max(0, q[1]); y < Math.min(h, q[3]); y++) {
      const a = (y * w + Math.max(0, q[0])) * 4, b = (y * w + Math.min(w, q[2])) * 4; if (b > a) Dd.set(PIX.subarray(a, b), a);
      if (r.ghost) { const kb = (y + y0) * ISO_W + x0; for (let x = Math.max(0, q[0]); x < Math.min(w, q[2]); x++) if (r.ghost[kb + x]) ghostAt(kb + x, (y * w + x) * 4); }
    }
  } else if (PIX) {
    Dd.set(PIX); keep.litKey = geoKey;""")
P.one("""  } else if (rects) for (const q of rects) colour(q[0], q[1], q[2], q[3]); else colour(0, 0, w, h);
  keep.key = baseKey; keep.rp = RP;""", """  } else { if (rects) for (const q of rects) colour(q[0], q[1], q[2], q[3]); else colour(0, 0, w, h); keep.litKey = null; }
  keep.key = baseKey; keep.rp = RP;""")
P.one("""    roomFlickPixels(FLK, null, 1, 0);
  }""", """    roomFlickPixels(FLK, null, 1, 0);
    for (const i of pos) { const o = i * 4; PIX[o] = Dd[o]; PIX[o + 1] = Dd[o + 1]; PIX[o + 2] = Dd[o + 2]; PIX[o + 3] = 255; }   // (the GPU's picture: these at rest too)
  }""")
P.one("""  // the lamps' flickering pixels, recoloured each frame (not where an actor stands)
  roomLight.flk = null;
  if (FLK) {""", """  // the lamps' flickering pixels, recoloured each frame (not where an actor stands)
  if (DT && roomLight.flk) {   // (an actor dragged: as they were, but where the light was worked out again)
    const F = roomLight.flk, AM = isoView.actors && isoView.actors.amask, keepJ = [];
    for (let j = 0; j < F.pos.length; j++) { const i = F.pos[j], px = i % w, py = (i / w) | 0; if (!(px >= DT[0] && px < DT[2] && py >= DT[1] && py < DT[3]) && !(AM && AM[i])) keepJ.push(j); }
    if (keepJ.length < F.pos.length) {
      for (const k of ['pos', 'lamp', 'c0', 'Lb', 'dL', 'tr', 'pid', 'dx', 'dro', 'db']) { const A = F[k], B = new A.constructor(keepJ.length); keepJ.forEach((j, n) => { B[n] = A[j]; }); F[k] = B; }
      if (F.hv) { const B = new Uint8Array(keepJ.length * 3); keepJ.forEach((j, n) => { B[n * 3] = F.hv[j * 3]; B[n * 3 + 1] = F.hv[j * 3 + 1]; B[n * 3 + 2] = F.hv[j * 3 + 2]; }); F.hv = B; }
    }
    if (!F.pos.length) roomLight.flk = null;
  } else roomLight.flk = null;
  if (FLK) {""")
P.one("""  if (rects) { for (const q of rects.concat(roomTouched)) if (q[2] > q[0] && q[3] > q[1]) ctx.putImageData(img, 0, 0, q[0], q[1], q[2] - q[0], q[3] - q[1]); }   // (where actors were and are)""",
      """  const putR = rects || litRects;
  if (putR) { for (const q of putR.concat(roomTouched)) if (q[2] > q[0] && q[3] > q[1]) ctx.putImageData(img, 0, 0, q[0], q[1], q[2] - q[0], q[3] - q[1]); }   // (where actors were and are, and the light worked out again)""")
P.save()
