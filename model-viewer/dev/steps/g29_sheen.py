import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- a soft sheen on curved surfaces, read from how the art shades them: where one material's colour runs smoothly along its
#     ramp over a few pixels (a cloth, a pot, a pillar, a pipe; not a flat face, not a grainy texture: a plane fitted to the
#     ramp steps round each pixel, its slope and how far the steps stray from it) it is a curve, and its brightest part, the
#     most toward the light the art was drawn with, takes a broad, soft highlight from the sun (as far as the sun is where
#     that light was) and from each lamp that reaches it, in their colours, in the highlight pass ---
P.one("""// a brick drawn lower or thinner than its cube""", """function sheenFrom(C, W, H) {
  const S = new Uint8Array(W * H), lo = new Int8Array(16).fill(16), hi = new Int8Array(16).fill(-1);
  for (let i = 0; i < W * H; i++) { const c = C[i]; if (c < 0) continue; const r = c >> 4, p = c & 15; if (p < lo[r]) lo[r] = p; if (p > hi[r]) hi[r] = p; }
  const K = []; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) K.push(dx, dy, Math.exp(-(dx * dx + dy * dy) / 6.5));
  let any = false;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, c = C[i]; if (c < 0) continue;
    const r = c >> 4; if (r === 0 || r === 15 || hi[r] - lo[r] < 3) continue;   // (the special colours; two or three steps: no curve to read)
    let A = 0, B = 0, Cc = 0, D = 0, E = 0, F = 0, p0 = 0, p1 = 0, p2 = 0, pp = 0, all = 0;
    for (let t = 0; t < K.length; t += 3) {
      const xx = x + K[t], yy = y + K[t + 1]; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const cc = C[yy * W + xx]; if (cc < 0) continue; const w = K[t + 2]; all += w;
      if ((cc >> 4) !== r) continue;
      const dx = K[t], dy = K[t + 1], p = cc & 15;
      A += w; B += w * dx; Cc += w * dy; D += w * dx * dx; E += w * dx * dy; F += w * dy * dy; p0 += w * p; p1 += w * dx * p; p2 += w * dy * p; pp += w * p * p;
    }
    const f = all > 0 ? A / all : 0; if (f < 0.45) continue;   // (mostly this one material round it)
    const det = A * (D * F - E * E) - B * (B * F - E * Cc) + Cc * (B * E - D * Cc); if (Math.abs(det) < 1e-6) continue;
    const i00 = (D * F - E * E) / det, i01 = (Cc * E - B * F) / det, i02 = (B * E - Cc * D) / det, i11 = (A * F - Cc * Cc) / det, i12 = (B * Cc - A * E) / det, i22 = (A * D - B * B) / det;
    const a = i00 * p0 + i01 * p1 + i02 * p2, gx = i01 * p0 + i11 * p1 + i12 * p2, gy = i02 * p0 + i12 * p1 + i22 * p2;
    const rss = pp - 2 * (a * p0 + gx * p1 + gy * p2) + a * a * A + gx * gx * D + gy * gy * F + 2 * (a * gx * B + a * gy * Cc + gx * gy * E), rms = Math.sqrt(Math.max(0, rss) / A);
    const wC = f * f * smoothStep(0.06, 0.25, Math.hypot(gx, gy)) * (1 - smoothStep(0.4, 1.0, rms)); if (wC < 0.02) continue;   // a clean slope: a curve
    const b = Math.max(0, Math.min(1, (a - lo[r]) / (hi[r] - lo[r])));   // (where on the material's own range: its brightest part takes the sheen)
    const v = Math.round(255 * wC * Math.pow(b, 2.5)); if (v > 0) { S[i] = v; any = true; }
  }
  return any ? S : null;
}
const sheenTiles = new WeakMap();
function brickSheen(bkg, brick) {   // per brick (floors and wall caps are flat; cube faces are rarely round)
  let m = sheenTiles.get(bkg); if (!m) sheenTiles.set(bkg, m = new Map());
  let S = m.get(brick); if (S !== undefined) return S;
  const I = brickInfo(bkg, brick); S = I && !I.flat && !I.cap ? sheenFrom(I.C, 48, 38) : null;
  if (S && I.pure) for (let i = 0; i < S.length; i++) S[i] = Math.round(S[i] * 0.6);
  m.set(brick, S); return S;
}
function spriteSheen(spr) {   // per sprite object (a bed, a door, a lamp drawn as one picture)
  if (spr._sheen !== undefined) return spr._sheen;
  const C = new Int16Array(spr.w * spr.h); for (let i = 0; i < C.length; i++) C[i] = spr.mask[i] ? spr.px[i] : -1;
  return (spr._sheen = sheenFrom(C, spr.w, spr.h));
}
// a brick drawn lower or thinner than its cube""")
# the room's sheen, a byte a pixel, with its picture (bricks from their tiles, sprite objects from the layer)
P.one("""    const BK = roomLight.bakeTex.image.data; BK.fill(0); const tileOf = new Map(), DP = new Float32Array(N);""",
      """    const BK = roomLight.bakeTex.image.data; BK.fill(0); const tileOf = new Map(), DP = new Float32Array(N);
    if (!roomLight.sheenTex || roomLight.sheenTex.image.width !== w || roomLight.sheenTex.image.height !== h) {
      if (roomLight.sheenTex) roomLight.sheenTex.dispose();
      roomLight.sheenTex = new THREE.DataTexture(new Uint8Array(N), w, h, THREE.RedFormat); roomLight.sheenTex.magFilter = roomLight.sheenTex.minFilter = THREE.NearestFilter; roomLight.sheenTex.unpackAlignment = 1;
    }
    const SV = roomLight.sheenTex.image.data; SV.fill(0); const shOf = new Map();""")
P.one("""        BK[o] = AL.bk[o]; BK[o + 1] = AL.bk[o + 1]; BK[o + 2] = AL.bk[o + 2]; BK[o + 3] = AL.bk[o + 3]; continue;""",
      """        BK[o] = AL.bk[o]; BK[o + 1] = AL.bk[o + 1]; BK[o + 2] = AL.bk[o + 2]; BK[o + 3] = AL.bk[o + 3]; if (AL.sv) SV[i] = AL.sv[i]; continue;""")
P.one("""        if (X >= 0 && Y >= 0 && X < 48 && Y < 38) { const q = (Y * 48 + X) * 4; BK[o] = tl[q]; BK[o + 1] = tl[q + 1]; BK[o + 2] = tl[q + 2]; BK[o + 3] = tl[q + 3]; DP[i] = cx + cz + tl[q + 2] / 255 * 4; } }""",
      """        if (X >= 0 && Y >= 0 && X < 48 && Y < 38) {
          const q = (Y * 48 + X) * 4; BK[o] = tl[q]; BK[o + 1] = tl[q + 1]; BK[o + 2] = tl[q + 2]; BK[o + 3] = tl[q + 3]; DP[i] = cx + cz + tl[q + 2] / 255 * 4;
          let sh = shOf.get(cell); if (sh === undefined) { const bl2 = lib.blocks[C[cell * 2] - 1], e2 = bl2 && bl2.bricks[C[cell * 2 + 1]]; sh = e2 && e2.brick && e2.brick !== forbidden ? brickSheen(state.bkg, e2.brick) : null; shOf.set(cell, sh); }
          if (sh) SV[i] = sh[Y * 48 + X];
        } }""")
P.one("""    roomLight.inTex.needsUpdate = true; roomLight.blkTex.needsUpdate = true; roomLight.bakeTex.needsUpdate = true; roomLight.texGeo = geo; roomLight.depthGeo = null;""",
      """    roomLight.inTex.needsUpdate = true; roomLight.blkTex.needsUpdate = true; roomLight.bakeTex.needsUpdate = true; roomLight.sheenTex.needsUpdate = true; roomLight.texGeo = geo; roomLight.depthGeo = null;""")
# the sprite objects' layer: their sheen too
P.one("""      if (!A || A.bw !== w || A.bh !== h) A = roomActorLayer.bufs = { bw: w, bh: h, m: new Uint8Array(w * h), idx: new Uint8Array(w * h), cell: new Int32Array(w * h), bk: new Uint8Array(w * h * 4), blk: new Uint8Array(w * h), k: new Int16Array(w * h).fill(-1), touched: [] };
      else { for (const q of A.touched) { A.m[q] = 0; A.idx[q] = 0; A.cell[q] = 0; A.blk[q] = 0; A.k[q] = -1; A.bk.fill(0, q * 4, q * 4 + 4); } A.touched.length = 0; }""",
      """      if (!A || A.bw !== w || A.bh !== h) A = roomActorLayer.bufs = { bw: w, bh: h, m: new Uint8Array(w * h), idx: new Uint8Array(w * h), cell: new Int32Array(w * h), bk: new Uint8Array(w * h * 4), blk: new Uint8Array(w * h), k: new Int16Array(w * h).fill(-1), sv: new Uint8Array(w * h), touched: [] };
      else { for (const q of A.touched) { A.m[q] = 0; A.idx[q] = 0; A.cell[q] = 0; A.blk[q] = 0; A.k[q] = -1; A.sv[q] = 0; A.bk.fill(0, q * 4, q * 4 + 4); } A.touched.length = 0; }""")
P.one("""      if (!A.m[q]) A.touched.push(q);
      A.m[q] = 1; A.idx[q] = spr.px[t0]; A.cell[q] = (cz * 64 + cx) * CUBE_Y + cy; A.blk[q] = blkId; A.k[q] = k;""",
      """      if (!A.m[q]) A.touched.push(q);
      A.m[q] = 1; A.idx[q] = spr.px[t0]; A.cell[q] = (cz * 64 + cx) * CUBE_Y + cy; A.blk[q] = blkId; A.k[q] = k; A.sv[q] = spSh ? spSh[t0] : 0;""")
P.one("""    const cover = spriteCover(o, spr, clipped), Dm = spriteDist(spr), b = spr.box;""",
      """    const cover = spriteCover(o, spr, clipped), Dm = spriteDist(spr), b = spr.box, spSh = spriteSheen(spr);""")
# the shader: the sheen in the highlight pass, a "See" view of it
P.one("""  uniform sampler2D uShadowTex; uniform int uShTex;   // the sun's shadows as kept (pass 6)""",
      """  uniform sampler2D uShadowTex; uniform int uShTex;   // the sun's shadows as kept (pass 6)
  uniform sampler2D uSheenTex; uniform float uSheen;   // the curved surfaces' soft sheen (sheenFrom), and how strong
  const vec3 ART_L = vec3(0.0, 0.6768, 0.7362);   // the light the bricks were drawn with""")
P.one("""    if (uPass == 4 && outline) { fragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }   // an outline takes no highlight
    if (uPass == 4) {   // the highlights, all at once: the main light's and every lamp's shine on the art's bumps and edges (more than its flat surface gets), each in its colour
      vec3 nB = n, hc = vec3(0.0), W = vec3(512.0, 256.0, 512.0); float m = smoothstep(0.1, 0.45, tone0);   // dark crevices don't shine
      if (m * uHiK <= 0.004) { fragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      float lim = 0.002 / max(m * uHiK, 1e-3);   // less than this would not show
      if (uMain > 0.02) {
        float d = max(dot(nL, uSun), 0.0), d0 = max(dot(nB, uSun), 0.0);
        float hl = max(0.0, pow(d, uShine) - 0.9 * pow(d0, uShine));
        if (hl * uMain > lim && uShadows == 1) hl *= uShTex == 1 ? texelFetch(uShadowTex, px, 0).r : spriteShadow(P / W + n * vec3(0.03, 0.06, 0.03), normalize(uSun / W));
        hc = hl * uMain > lim ? uHiCol * hl * uMain : vec3(0.0);
      }
      for (int i = 0; i < 64; i++) {
        if (i >= uLampN) break;
        vec4 Lm = uLamp[i]; vec3 dv = Lm.xyz - P; float dist = length(dv), f = 1.0 - dist / Lm.w;
        if (f <= 0.0) continue;
        vec3 Ld = dv / max(dist, 1.0); float d = max(dot(nL, Ld), 0.0), d0 = max(dot(nB, Ld), 0.0);
        float hl = max(0.0, pow(d, uShine) - 0.9 * pow(d0, uShine)) * f * f;
        if (hl * uLampK[i] * uLampPow * 2.2 <= lim) continue;
        if (uShadows == 1) hl *= lampSeen(P / W + n * vec3(0.03, 0.06, 0.03), Lm.xyz / W, uLampBlk[i]);
        hc += uLampCol[i] * hl * uLampK[i] * uLampPow * 2.2;
      }
      fragColor = vec4(clamp(hc * m * uHiK, 0.0, 1.0), 1.0); return;
    }""", """    if (uPass == 4) {   // the highlights, all at once: the main light's and every lamp's shine on the art's bumps and edges (more than its flat surface gets), each in its colour; and the curved surfaces' soft sheen
      vec3 nB = n, hc = vec3(0.0), sc = vec3(0.0), W = vec3(512.0, 256.0, 512.0); float m = smoothstep(0.1, 0.45, tone0);   // dark crevices don't shine
      float hk = outline ? 0.0 : m * uHiK, shv = outline ? 0.0 : uSheen * texelFetch(uSheenTex, px, 0).r;   // (an outline takes neither)
      if (hk <= 0.004 && shv <= 0.004) { fragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      float lim = 0.002 / max(hk, 1e-3), shS = uShadows == 1 && uShTex == 1 ? texelFetch(uShadowTex, px, 0).r : 1.0;   // (less than lim would not show)
      if (uMain > 0.02) {
        if (hk > 0.004) {
          float d = max(dot(nL, uSun), 0.0), d0 = max(dot(nB, uSun), 0.0);
          float hl = max(0.0, pow(d, uShine) - 0.9 * pow(d0, uShine));
          if (hl * uMain > lim && uShadows == 1) hl *= uShTex == 1 ? shS : spriteShadow(P / W + n * vec3(0.03, 0.06, 0.03), normalize(uSun / W));
          if (hl * uMain > lim) hc = uHiCol * hl * uMain;
        }
        if (shv > 0.004) sc = uHiCol * uMain * smoothstep(0.3, 0.9, dot(normalize(uSun), ART_L)) * shS;   // (the art's brightest part faces the sun as far as the sun is where the art's light was)
      }
      for (int i = 0; i < 64; i++) {
        if (i >= uLampN) break;
        vec4 Lm = uLamp[i]; vec3 dv = Lm.xyz - P; float dist = length(dv), f = 1.0 - dist / Lm.w;
        if (f <= 0.0) continue;
        float hl = 0.0, sl = shv > 0.004 ? f * f * uLampK[i] * uLampPow * 1.2 : 0.0;
        if (hk > 0.004) { vec3 Ld = dv / max(dist, 1.0); float d = max(dot(nL, Ld), 0.0), d0 = max(dot(nB, Ld), 0.0); hl = max(0.0, pow(d, uShine) - 0.9 * pow(d0, uShine)) * f * f; if (hl * uLampK[i] * uLampPow * 2.2 <= lim) hl = 0.0; }
        if (hl <= 0.0 && sl * shv < 0.003) continue;
        float seen = uShadows == 1 ? lampSeen(P / W + n * vec3(0.03, 0.06, 0.03), Lm.xyz / W, uLampBlk[i]) : 1.0;
        hc += uLampCol[i] * hl * uLampK[i] * uLampPow * 2.2 * seen; sc += uLampCol[i] * sl * seen;
      }
      fragColor = vec4(clamp(hc * hk + sc * shv * 0.85, 0.0, 1.0), 1.0); return;
    }""")
P.one("""    if (uDebug == 4) { fragColor = vec4(n * 0.5 + 0.5, 1.0); return; }""",
      """    if (uDebug == 4) { fragColor = vec4(n * 0.5 + 0.5, 1.0); return; }
    if (uDebug == 6) { fragColor = vec4(vec3(texelFetch(uSheenTex, px, 0).r), 1.0); return; }   // where a curve's sheen goes, and how much""")
P.one("""uShadowTex: { value: null }, uShTex: { value: 0 },""", """uShadowTex: { value: null }, uShTex: { value: 0 }, uSheenTex: { value: null }, uSheen: { value: 0.6 },""")
# its strength each redraw, and the highlight pass run for it too
P.one("""  if (!part) {
    roomLight.hiRGB = null; roomLight.hiRaw = null; roomLight.hi = null; roomLight.hiOn = false;
    if (roomFx.hiK > 0 && roomLight.lit && (lampCfg.main > 0.02 || (lamps.length && lampPow() > 0.001))) {""",
      """  U.uSheen.value = roomFx.sheen ?? 0.6; U.uSheenTex.value = roomLight.sheenTex || null;
  if (!part) {
    roomLight.hiRGB = null; roomLight.hiRaw = null; roomLight.hi = null; roomLight.hiOn = false;
    if ((roomFx.hiK > 0 || (roomFx.sheen ?? 0.6) > 0) && roomLight.sheenTex && roomLight.lit && (lampCfg.main > 0.02 || (lamps.length && lampPow() > 0.001))) {""")
# the setting: "Sheen" in the room's light, 0-200 %
P.one("""var roomFx = { bake: true, soft: 0.5, wallGrad: 0.5, wallShadows: false, smooth: true, relight: false, relief: 0.6, edge: 0.8, hiK: 0.6, shine: 3, hiCol: [1, 0.94, 0.82], lampTint: 0.5 };""",
      """var roomFx = { bake: true, soft: 0.5, wallGrad: 0.5, wallShadows: false, smooth: true, relight: false, relief: 0.6, edge: 0.8, hiK: 0.6, shine: 3, hiCol: [1, 0.94, 0.82], lampTint: 0.5, sheen: 0.6 };""")
P.one("""  opt('lpShine').value = roomFx.shine; opt('lpShineVal').textContent = roomFx.shine;""",
      """  opt('lpShine').value = roomFx.shine; opt('lpShineVal').textContent = roomFx.shine;
  opt('lpSheen').value = Math.round((roomFx.sheen ?? 0.6) * 100); opt('lpSheenVal').textContent = Math.round((roomFx.sheen ?? 0.6) * 100) + '%';""")
P.one("""for (const [id, key, k] of [['lpRelief', 'relief', 100], ['lpEdge', 'edge', 100], ['lpHiK', 'hiK', 100], ['lpShine', 'shine', 1], ['lpLampTint', 'lampTint', 100]])""",
      """for (const [id, key, k] of [['lpRelief', 'relief', 100], ['lpEdge', 'edge', 100], ['lpHiK', 'hiK', 100], ['lpShine', 'shine', 1], ['lpLampTint', 'lampTint', 100], ['lpSheen', 'sheen', 100]])""")
P.one("""<span title="Broad (low) or tight, glossy (high) highlights">Shine</span><span class="row" style="flex-wrap:nowrap"><input type="range" id="lpShine" min="1" max="16" step="0.5"><span id="lpShineVal"></span></span>""",
      """<span title="Broad (low) or tight, glossy (high) highlights">Shine</span><span class="row" style="flex-wrap:nowrap"><input type="range" id="lpShine" min="1" max="16" step="0.5"><span id="lpShineVal"></span></span><span title="A soft sheen on curved surfaces (a cloth, a pot, a pillar, a pipe, a moulding), read from how the art shades them: their brightest part glows a little in the sun's and the lamps' colours">Sheen</span><span class="row" style="flex-wrap:nowrap"><input type="range" id="lpSheen" min="0" max="200"><span id="lpSheenVal"></span></span>""")
P.one("""<option value="5">the art's shape (relief and edges)</option>""", """<option value="5">the art's shape (relief and edges)</option><option value="6" title="Where curved surfaces take their soft sheen, and how much (white: most)">curved surfaces (sheen)</option>""")
P.save()
