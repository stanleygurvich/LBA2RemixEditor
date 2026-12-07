import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the lit room's colours made on the graphics card: one more pass (5) turns the light into the picture (the shaded
#     colour, the recoloured blocks' colours, a lamp's colour by its share of the light and the light past the drawn colour,
#     the highlights), read back once. It was a loop over every pixel in JavaScript (millions in a big room: 90-190 ms) after
#     reading back both the light and the highlights. Pixels a flickering lamp reaches are marked (alpha 254) with their
#     light kept instead, and lit on the CPU as before (now and each frame after); invisible bricks are tinted on the CPU ---
P.one("""  uniform sampler2D uLightTex; uniform int uRelight; uniform float uBlurR; uniform int uDebug;""",
      """  uniform sampler2D uHiTex, uPalTex, uLutOf; uniform int uHasHi, uSee; uniform float uCapL, uKL, uTintK, uSwing[64]; uniform vec3 uLampColN[64];   // pass 5: the colours
  uniform sampler2D uLightTex; uniform int uRelight; uniform float uBlurR; uniform int uDebug;""")
P.one("""    int c = int(tin.r * 255.0 + 0.5);
    if (uPass == 3) {""", """    int c = int(tin.r * 255.0 + 0.5);
    if (uPass == 5) {   // the picture's colours from the light pass (uLightTex: the shaded colour, light level, lamps' share, lamp)
      if (tin.g + tin.b + tin.a <= 0.0) { fragColor = vec4(0.0); return; }   // (no brick, no sprite object: clear)
      vec4 lo = texelFetch(uLightTex, px, 0);
      if (uSee > 0) { fragColor = uSee == 4 ? vec4(lo.rgb, 1.0) : vec4(lo.rrr, 1.0); return; }   // seeing the light: grey (the faces: their facing)
      int li = int(lo.a * 255.0 + 0.5) - 1;
      float t0 = texelFetch(uTone, ivec2(c, 0), 0).r, dL = uKL * (0.35 + 2.6 * t0 * (1.0 - t0)) * float(int(lo.b * 255.0 + 0.5)) * (4.0 / 255.0);
      if (li >= 0 && dL * uSwing[li] > 0.12) { fragColor = vec4(lo.g, lo.b, lo.a, 254.0 / 255.0); return; }   // a flickering lamp's: its light, lit on the CPU
      float bk = texelFetch(uBlk, px, 0).r * 255.0; int lut = bk > 231.5 ? 0 : int(texelFetch(uLutOf, ivec2(int(bk + 0.5), 0), 0).r * 255.0 + 0.5);
      vec3 col = texelFetch(uPalTex, ivec2(int(lo.r * 255.0 + 0.5), lut), 0).rgb * 255.0;
      float Lf = float(int(lo.g * 255.0 + 0.5)) * (24.0 / 255.0), over = Lf > uCapL ? (Lf - uCapL) / 12.0 : 0.0;
      if (li >= 0) { vec3 lc = uLampColN[li]; float t = min(dL / 12.0, 1.0) * uTintK; col *= (vec3(1.0 - t) + t * lc) * (vec3(1.0) + over * lc); }
      else if (over > 0.0) col *= 1.0 + over;
      if (uHasHi == 1) col += floor(texelFetch(uHiTex, px, 0).rgb * 255.0 + 0.5);
      fragColor = vec4(min(col, vec3(255.0)) / 255.0, 1.0); return;
    }
    if (uPass == 3) {""")
P.one("""uLampBlk: { value: new Float32Array(64).fill(-1) } };""",
      """uLampBlk: { value: new Float32Array(64).fill(-1) },
    uHiTex: { value: null }, uPalTex: { value: null }, uLutOf: { value: null }, uHasHi: { value: 0 }, uSee: { value: 0 }, uCapL: { value: 12 }, uKL: { value: 0 }, uTintK: { value: 0.5 }, uSwing: { value: new Float32Array(64) }, uLampColN: { value: Array.from({ length: 64 }, () => new THREE.Vector3(1, 1, 1)) } };""")
P.one("""  const out = new Uint8Array(N * 4); isoGL.readRenderTargetPixels(roomLight.rt, 0, 0, w, h, out);
  profMark('relight: light passes + read');
  // each pixel: its colour (into the picture), its light level, the lamps' share and the lamp giving most of it
  roomLight.flkRaw = null; roomLight.out = out; roomLight.outW = w;
  roomLight.lit = U.uDebug.value !== 0 || roomView.see ? null : { out, w, h, cap: U.uNeutral.value, k: 15 * (1 - enhU.uBaked.value), tint: roomFx.lampTint ?? 0.5,
    cols: lamps.map(q => { const c = q[4].col || (roomLampKind(q) === 'candle' ? CANDLE_COL : [1, 0.84, 0.6]), m = Math.max(c[0], c[1], c[2], 0.01); return [c[0] / m, c[1] / m, c[2] / m]; }) };
  profMark('relight: unpack');""", """  profMark('relight: light passes');
  roomLight.flkRaw = null; roomLight.out = null; roomLight.outW = w;
  roomLight.lit = U.uDebug.value !== 0 || roomView.see ? null : { w, h, cap: U.uNeutral.value, k: 15 * (1 - enhU.uBaked.value), tint: roomFx.lampTint ?? 0.5,
    cols: lamps.map(q => { const c = q[4].col || (roomLampKind(q) === 'candle' ? CANDLE_COL : [1, 0.84, 0.6]), m = Math.max(c[0], c[1], c[2], 0.01); return [c[0] / m, c[1] / m, c[2] / m]; }) };""")
P.one("""  roomLight.hiRGB = null; roomLight.hiRaw = null; roomLight.hi = null;
  if (roomFx.hiK > 0 && roomLight.lit && (lampCfg.main > 0.02 || (lamps.length && lampPow() > 0.001))) {""", """  roomLight.hiRGB = null; roomLight.hiRaw = null; roomLight.hi = null; roomLight.hiOn = false;
  if (roomFx.hiK > 0 && roomLight.lit && (lampCfg.main > 0.02 || (lamps.length && lampPow() > 0.001))) {""")
P.one("""    isoGL.setRenderTarget(roomLight.rtH); isoGL.render(roomLight.sc, roomLight.cam); isoGL.setRenderTarget(null); U.uPass.value = 1;
    const buf = new Uint8Array(N * 4); isoGL.readRenderTargetPixels(roomLight.rtH, 0, 0, w, h, buf);
    const u = new Uint32Array(buf.buffer); let any = false; for (let i = 0; i < N; i++) if (u[i] & 0xffffff) { any = true; break; }   // (any light at all: red, green or blue)
    roomLight.hiRGB = any ? buf : null;   // (as read: red, green, blue and an unused fourth byte a pixel)
  }
  profMark('relight: highlight passes');
  roomLight.active = true;""", """    isoGL.setRenderTarget(roomLight.rtH); isoGL.render(roomLight.sc, roomLight.cam); isoGL.setRenderTarget(null); U.uPass.value = 1;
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
  roomLight.active = true;""")
# the palettes the colours come from (row 0 the room's, then each recoloured block's) and which row each block takes
P.one("""// a brick drawn lower or thinner than its cube""", """function roomPalTex(pal, rc) {
  const key = `${picId(pal)}|${rc ? rc.luts.map(picId).join() + ':' + rc.of.join() : ''}`; if (roomLight.palKey === key && roomLight.palTex) return;
  const rows = rc ? rc.luts.length : 1, D = new Uint8Array(256 * rows * 4);
  for (let q = 0; q < rows; q++) { const Pq = q === 0 ? pal : rc.luts[q]; for (let c = 0; c < 256; c++) { const o = (q * 256 + c) * 4; D[o] = Pq[c * 3]; D[o + 1] = Pq[c * 3 + 1]; D[o + 2] = Pq[c * 3 + 2]; D[o + 3] = 255; } }
  if (roomLight.palTex) roomLight.palTex.dispose();
  const t = roomLight.palTex = new THREE.DataTexture(D, 256, rows, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
  if (!roomLight.lutOf) { const L = roomLight.lutOf = new THREE.DataTexture(new Uint8Array(256), 256, 1, THREE.RedFormat); L.magFilter = L.minFilter = THREE.NearestFilter; L.unpackAlignment = 1; }
  roomLight.lutOf.image.data.fill(0); if (rc) roomLight.lutOf.image.data.set(rc.of); roomLight.lutOf.needsUpdate = true;
  roomLight.palKey = key;
}
// a brick drawn lower or thinner than its cube""")

# --- the picture, in drawRoom: the GPU's colours when lit; the CPU's loop only as the game draws it ---
P.one("""  const Dd = img.data, HI = lit && roomLight.hiRGB, IN = lit ? roomLight.inTex.image.data : null, TN = roomLight.tone.image.data, OUT = roomLight.active && roomLight.outW === w ? roomLight.out : null;""",
      """  const Dd = img.data, IN = lit ? roomLight.inTex.image.data : null, TN = roomLight.tone.image.data;
  const PIX = roomLight.active && roomLight.pixW === w && roomLight.pix && roomLight.pix.length === w * h * 4 ? roomLight.pix : null;   // (lit: the GPU's colours, relightRoom's pass 5)""")
P.one("""  const baseKey = OUT ? null : `${geoKey}""", """  const baseKey = PIX ? null : `${geoKey}""")
P.one("""  const RP = rc ? (rects && keep.rp && keep.rp.length === w * h ? keep.rp : new Uint8Array(w * h)) : null;""",
      """  const RP = rc && !PIX ? (rects && keep.rp && keep.rp.length === w * h ? keep.rp : new Uint8Array(w * h)) : null;""")
P.one("""  const cap = lit ? lit.cap : 12, K = lit ? lit.k : 0, tintK = lit ? lit.tint : 0, cols = lit ? lit.cols : null, ACT = roomLight.active && roomLight.act && roomLight.act.w === w ? roomLight.act : null;
  const swing = lit ? roomLight.lamps.map(q => 0.125 * Math.min(4, lampFlick(q) * 8)) : [];   // how far each lamp's light wavers (its share × this)
  let FP = swing.some(v => v > 0) ? new Int32Array(65536) : null, fn = 0;
  const colour = (xa, ya, xb, yb) => { for (let y = ya; y < yb; y++) { Dd.fill(0, (y * w + xa) * 4, (y * w + xb) * 4); if (RP) RP.fill(0, y * w + xa, y * w + xb); for (let x = xa; x < xb; x++) {
    const k = (y + y0) * ISO_W + x + x0, i = y * w + x, o = i * 4;
    if (r.ghost && r.ghost[k]) {   // an invisible brick: tinted over whatever is behind it
      const c = r.idx[k] * 3, t = r.ghost[k] === 2 ? [255, 130, 235] : [190, 70, 175], under = r.solid[k] ? [pal[c], pal[c + 1], pal[c + 2]] : [20, 22, 26];
      for (let q = 0; q < 3; q++) Dd[o + q] = under[q] * 0.45 + t[q] * 0.55;
      Dd[o + 3] = 255; continue;
    }
    const isA = OUT && ACT && ACT.m[i];   // a sprite object, lit with the room
    if (r.who[k] < 0 && !isA) continue;
    if (roomView.see && OUT) { const v = OUT[o]; if (roomView.see === 4) { Dd[o] = v; Dd[o + 1] = OUT[o + 1]; Dd[o + 2] = OUT[o + 2]; } else Dd[o] = Dd[o + 1] = Dd[o + 2] = v; Dd[o + 3] = 255; continue; }   // seeing the light: grey (the faces: their facing as colour)
    const c = (OUT ? OUT[o] : r.idx[k]) * 3; let P = pal;
    if (rc && !isA) { const li = rc.of[grid.cells[r.who[k] * 2]] || 0; if (li) { P = rc.luts[li]; RP[i] = li; } }
    let R = P[c], G = P[c + 1], B = P[c + 2];
    if (lit) {   // the lamp's colour by its share of the light, and the light past the drawn colour in that colour
      const Lf = OUT[o + 1] * (24 / 255), over = Lf > cap ? (Lf - cap) / 12 : 0, li = OUT[o + 3] - 1;
      if (li >= 0) {
        const col = cols[li], t0 = TN[IN[o]] / 255, dL = K * (0.35 + 2.6 * t0 * (1 - t0)) * OUT[o + 2] * (4 / 255), tr = dL / 12, t = (tr < 1 ? tr : 1) * tintK;
        R *= (1 - t + t * col[0]) * (1 + over * col[0]); G *= (1 - t + t * col[1]) * (1 + over * col[1]); B *= (1 - t + t * col[2]) * (1 + over * col[2]);
        if (FP && dL * swing[li] > 0.12) { if (fn === FP.length) { const g = new Int32Array(fn * 2); g.set(FP); FP = g; } FP[fn++] = i; }
      } else if (over > 0) { R *= 1 + over; G *= 1 + over; B *= 1 + over; }
      if (HI) { R += HI[i * 4]; G += HI[i * 4 + 1]; B += HI[i * 4 + 2]; }
    }
    Dd[o] = R > 255 ? 255 : R; Dd[o + 1] = G > 255 ? 255 : G; Dd[o + 2] = B > 255 ? 255 : B; Dd[o + 3] = 255;
  } } };
  if (rects) for (const q of rects) colour(q[0], q[1], q[2], q[3]); else colour(0, 0, w, h);
  keep.key = baseKey; keep.rp = RP;
  profMark('colours');""", """  const cap = lit ? lit.cap : 12, K = lit ? lit.k : 0;
  const ghostAt = (k, o) => {   // an invisible brick: tinted over whatever is behind it
    const c = r.idx[k] * 3, t = r.ghost[k] === 2 ? [255, 130, 235] : [190, 70, 175], under = r.solid[k] ? [pal[c], pal[c + 1], pal[c + 2]] : [20, 22, 26];
    for (let q = 0; q < 3; q++) Dd[o + q] = under[q] * 0.45 + t[q] * 0.55;
    Dd[o + 3] = 255;
  };
  const colour = (xa, ya, xb, yb) => { for (let y = ya; y < yb; y++) { Dd.fill(0, (y * w + xa) * 4, (y * w + xb) * 4); if (RP) RP.fill(0, y * w + xa, y * w + xb); for (let x = xa; x < xb; x++) {
    const k = (y + y0) * ISO_W + x + x0, i = y * w + x, o = i * 4;
    if (r.ghost && r.ghost[k]) { ghostAt(k, o); continue; }
    if (r.who[k] < 0) continue;
    const c = r.idx[k] * 3; let P = pal;
    if (rc) { const li = rc.of[grid.cells[r.who[k] * 2]] || 0; if (li) { P = rc.luts[li]; RP[i] = li; } }
    Dd[o] = P[c]; Dd[o + 1] = P[c + 1]; Dd[o + 2] = P[c + 2]; Dd[o + 3] = 255;
  } } };
  let FP = null, fn = 0, FPB = null;   // (lit: the pixels a flickering lamp reaches, and their light as the GPU left it)
  if (PIX) {
    Dd.set(PIX);
    if (r.ghost) for (let y = 0; y < h; y++) { const kb = (y + y0) * ISO_W + x0; for (let x = 0; x < w; x++) if (r.ghost[kb + x]) ghostAt(kb + x, (y * w + x) * 4); }
    if (lit && roomLight.lamps.some(q => lampFlick(q) > 0)) {
      const U32 = new Uint32Array(Dd.buffer, Dd.byteOffset, w * h); FP = new Int32Array(65536); FPB = new Uint8Array(65536 * 3);
      for (let i = 0, N = w * h; i < N; i++) if ((U32[i] >>> 24) === 254) {
        if (fn === FP.length) { const g = new Int32Array(fn * 2); g.set(FP); FP = g; const gb = new Uint8Array(fn * 6); gb.set(FPB); FPB = gb; }
        const o = i * 4; FP[fn] = i; FPB[fn * 3] = Dd[o]; FPB[fn * 3 + 1] = Dd[o + 1]; FPB[fn * 3 + 2] = Dd[o + 2]; Dd[o + 3] = 255; fn++;
      }
    }
  } else if (rects) for (const q of rects) colour(q[0], q[1], q[2], q[3]); else colour(0, 0, w, h);
  keep.key = baseKey; keep.rp = RP;
  // the lamps' flickering pixels: their light, lamp and colour, lit now at the lamps' rest (and each frame after, move-object.js)
  let FLK = null;
  if (fn) {
    const m = fn, pos = FP.slice(0, m), lamp = new Uint8Array(m), c0 = new Uint8Array(m), Lb = new Float32Array(m), dL = new Float32Array(m), tr = new Float32Array(m), pid = new Uint8Array(m), Bk = roomLight.blkTex.image.data;
    let bx0 = w, by0 = h, bx1 = -1, by1 = -1;
    for (let j = 0; j < m; j++) {
      const i = pos[j], t0 = TN[IN[i * 4]] / 255, d = K * (0.35 + 2.6 * t0 * (1 - t0)) * FPB[j * 3 + 1] * (4 / 255);
      lamp[j] = FPB[j * 3 + 2] - 1; c0[j] = IN[i * 4]; Lb[j] = FPB[j * 3] * (24 / 255); dL[j] = d; tr[j] = d / 12; pid[j] = rc && Bk[i] <= 231 ? rc.of[Bk[i]] : 0;
      const px = i % w, py = (i / w) | 0; if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (py < by0) by0 = py; if (py > by1) by1 = py;
    }
    const dpx = enhU.uDitherPx.value || 1, dx = new Uint16Array(m), dro = new Float32Array(m), db = new Float32Array(m);
    for (let j = 0; j < m; j++) { const i = pos[j], xx = Math.floor((i % w) / dpx), yy = Math.floor(((i / w) | 0) / dpx); dx[j] = xx; dro[j] = (yy * 0.61803 + Math.floor(yy * 0.5) * 0.25) % 1; db[j] = BAYER16[((yy & 3) << 2) | (xx & 3)]; }
    let hv = null;
    if (roomLight.hiOn && roomLight.rtH) {   // their highlights (only their rows read back)
      const nh = by1 - by0 + 1, hb = new Uint8Array(w * nh * 4); isoGL.readRenderTargetPixels(roomLight.rtH, 0, by0, w, nh, hb); hv = new Uint8Array(m * 3);
      for (let j = 0; j < m; j++) { const i = pos[j], q = (((i / w) | 0) - by0) * w * 4 + (i % w) * 4; hv[j * 3] = hb[q]; hv[j * 3 + 1] = hb[q + 1]; hv[j * 3 + 2] = hb[q + 2]; }
    }
    FLK = { dx, dro, db, pos, lamp, c0, Lb, dL, tr, pid, hv, luts: roomLight.recolLuts, img, ctx, pal, clut, cap, w, box: [bx0, by0, bx1 + 1, by1 + 1] };
    roomFlickPixels(FLK, null, 1, 0);
  }
  profMark('colours');""")
P.one("""  // the lamps' flickering pixels (not where an actor stands), recoloured each frame from their light level
  roomLight.flk = null;
  if (FP && fn) {
    const AM = isoView.actors && isoView.actors.amask; let m = 0;
    for (let j = 0; j < fn; j++) if (!(AM && AM[FP[j]])) FP[m++] = FP[j];
    if (m) {
      const pos = FP.slice(0, m), lamp = new Uint8Array(m), c0 = new Uint8Array(m), Lb = new Float32Array(m), dL = new Float32Array(m), tr = new Float32Array(m), pid = new Uint8Array(m);
      let bx0 = w, by0 = h, bx1 = -1, by1 = -1;
      for (let j = 0; j < m; j++) {
        const i = pos[j], o = i * 4, t0 = TN[IN[o]] / 255, d = K * (0.35 + 2.6 * t0 * (1 - t0)) * OUT[o + 2] * (4 / 255);
        lamp[j] = OUT[o + 3] - 1; c0[j] = IN[o]; Lb[j] = OUT[o + 1] * (24 / 255); dL[j] = d; tr[j] = d / 12; pid[j] = RP ? RP[i] : 0;
        const px = i % w, py = (i / w) | 0; if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (py < by0) by0 = py; if (py > by1) by1 = py;
      }
      const dpx = enhU.uDitherPx.value || 1, dx = new Uint16Array(m), dro = new Float32Array(m), db = new Float32Array(m);
      for (let j = 0; j < m; j++) { const i = pos[j], xx = Math.floor((i % w) / dpx), yy = Math.floor(((i / w) | 0) / dpx); dx[j] = xx; dro[j] = (yy * 0.61803 + Math.floor(yy * 0.5) * 0.25) % 1; db[j] = BAYER16[((yy & 3) << 2) | (xx & 3)]; }
      roomLight.flk = { dx, dro, db, pos, lamp, c0, Lb, dL, tr, pid, hi: HI, luts: roomLight.recolLuts, img, ctx, pal, clut, cap, w, box: [bx0, by0, bx1 + 1, by1 + 1] };
    }
  }""", """  // the lamps' flickering pixels, recoloured each frame (not where an actor stands)
  roomLight.flk = null;
  if (FLK) {
    const AM = isoView.actors && isoView.actors.amask, F = FLK;
    if (AM) {
      const keepJ = []; for (let j = 0; j < F.pos.length; j++) if (!AM[F.pos[j]]) keepJ.push(j);
      if (keepJ.length < F.pos.length) for (const k of ['pos', 'lamp', 'c0', 'Lb', 'dL', 'tr', 'pid', 'dx', 'dro', 'db']) { const A = F[k], B = new A.constructor(keepJ.length); keepJ.forEach((j, n) => { B[n] = A[j]; }); F[k] = B; }
      if (F.hv && keepJ.length < F.hv.length / 3) { const B = new Uint8Array(keepJ.length * 3); keepJ.forEach((j, n) => { B[n * 3] = F.hv[j * 3]; B[n * 3 + 1] = F.hv[j * 3 + 1]; B[n * 3 + 2] = F.hv[j * 3 + 2]; }); F.hv = B; }
    }
    if (F.pos.length) roomLight.flk = F;
  }""")
# the flicker's pixels lit for given lamp steps (the frame's, or all at rest), one loop for both
P.one("""  const F = roomLight.flk; if (!F || !roomLight.lit) return;
  const D = F.img.data, cols = roomLight.lit.cols, W = F.w, dith = !!enhU.uDither.value, pat = enhU.uDitherPat.value, dpx = enhU.uDitherPx.value || 1, cap = F.cap, CL = F.clut, tintK = roomLight.lit.tint, HI = F.hi;
  const POS = F.pos, LA = F.lamp, C0 = F.c0, LB = F.Lb, DL = F.dL, TR = F.tr, PID = F.pid, T0 = performance.now();
  const step = F.step || 1; F.phase = ((F.phase || 0) + 1) % step;   // a big room: a share of its pixels each frame, in turn
  for (let n = F.phase, N = POS.length; n < N; n += step) {
    const i = POS[n], li = LA[n], s = 1 + 0.125 * (lv[li] || 0), Ls = LB[n] + DL[n] * (s - 1), Lc = Ls < 0 ? 0 : Ls > cap ? cap : Ls;
    let thr = 0.5;
    if (dith) thr = pat === 1 ? ((Lc - Math.floor(Lc)) * F.dx[n] + F.dro[n]) % 1 : F.db[n];
    let line = Math.floor(Lc + thr); if (line > 15) line = 15;
    const c3 = CL[line * 256 + C0[n]] * 3, P = F.luts && PID[n] ? F.luts[PID[n]] : F.pal, col = cols[li], tt = TR[n] * s, t = (tt < 1 ? tt : 1) * tintK, over = Ls > cap ? (Ls - cap) / 12 : 0, o = i * 4;
    let R = P[c3] * (1 - t + t * col[0]) * (1 + over * col[0]), G = P[c3 + 1] * (1 - t + t * col[1]) * (1 + over * col[1]), B = P[c3 + 2] * (1 - t + t * col[2]) * (1 + over * col[2]);
    if (HI) { R += HI[i * 4]; G += HI[i * 4 + 1]; B += HI[i * 4 + 2]; }
    D[o] = R > 255 ? 255 : R; D[o + 1] = G > 255 ? 255 : G; D[o + 2] = B > 255 ? 255 : B;
  }
  const took = performance.now() - T0; if (took > 6 && step < 4) F.step = step + 1; else if (took < 2 && step > 1) F.step = step - 1;""",
      """  const F = roomLight.flk; if (!F || !roomLight.lit) return;
  const T0 = performance.now(), step = F.step || 1; F.phase = ((F.phase || 0) + 1) % step;   // a big room: a share of its pixels each frame, in turn
  roomFlickPixels(F, lv, step, F.phase);
  const took = performance.now() - T0; if (took > 6 && step < 4) F.step = step + 1; else if (took < 2 && step > 1) F.step = step - 1;""")
P.one("""// flicker turned on where it was off everywhere: the room's steps are worked out""", """// the flickering pixels lit with each lamp's step (lv; none: all at rest), every step-th from phase
function roomFlickPixels(F, lv, step, phase) {
  if (!roomLight.lit) return;
  const D = F.img.data, cols = roomLight.lit.cols, dith = !!enhU.uDither.value, pat = enhU.uDitherPat.value, cap = F.cap, CL = F.clut, tintK = roomLight.lit.tint, HV = F.hv;
  const POS = F.pos, LA = F.lamp, C0 = F.c0, LB = F.Lb, DL = F.dL, TR = F.tr, PID = F.pid;
  for (let n = phase, N = POS.length; n < N; n += step) {
    const i = POS[n], li = LA[n], s = 1 + 0.125 * (lv ? lv[li] || 0 : 0), Ls = LB[n] + DL[n] * (s - 1), Lc = Ls < 0 ? 0 : Ls > cap ? cap : Ls;
    let thr = 0.5;
    if (dith) thr = pat === 1 ? ((Lc - Math.floor(Lc)) * F.dx[n] + F.dro[n]) % 1 : F.db[n];
    let line = Math.floor(Lc + thr); if (line > 15) line = 15;
    const c3 = CL[line * 256 + C0[n]] * 3, P = F.luts && PID[n] ? F.luts[PID[n]] : F.pal, col = cols[li] || [1, 1, 1], tt = TR[n] * s, t = (tt < 1 ? tt : 1) * tintK, over = Ls > cap ? (Ls - cap) / 12 : 0, o = i * 4;
    let R = P[c3] * (1 - t + t * col[0]) * (1 + over * col[0]), G = P[c3 + 1] * (1 - t + t * col[1]) * (1 + over * col[1]), B = P[c3 + 2] * (1 - t + t * col[2]) * (1 + over * col[2]);
    if (HV) { R += HV[n * 3]; G += HV[n * 3 + 1]; B += HV[n * 3 + 2]; }
    D[o] = R > 255 ? 255 : R; D[o + 1] = G > 255 ? 255 : G; D[o + 2] = B > 255 ? 255 : B;
  }
}
// flicker turned on where it was off everywhere: the room's steps are worked out""")
# the room light's own renderer, for measuring
P.one("""roomActorLayer, isoProject, brickBake""", """roomActorLayer, isoProject, isoGL, brickBake""")
P.save()
