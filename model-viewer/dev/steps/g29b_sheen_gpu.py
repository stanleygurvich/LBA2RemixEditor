import sys, re; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the sheen worked out on the graphics card over the room's whole picture (pass 7, kept with its shape): per brick, each of
#     an object's bricks had its own range of the colour and its own edges, and the sheen came out in patches brick by brick.
#     Now round each pixel, over the same object's pixels of the same material (9 x 9, and a ring 8 px out for its range),
#     across brick edges; only pieces and things and sprite objects (floors, walls and cubes are flat) ---
src = P.files['js/shape-bake.js']
a = src.index('function sheenFrom(C, W, H) {'); b = src.index('// a brick drawn lower or thinner than its cube')
P.files['js/shape-bake.js'] = src[:a] + src[b:]; P.changed.add('js/shape-bake.js')
P.one("""
    if (!roomLight.sheenTex || roomLight.sheenTex.image.width !== w || roomLight.sheenTex.image.height !== h) {
      if (roomLight.sheenTex) roomLight.sheenTex.dispose();
      roomLight.sheenTex = new THREE.DataTexture(new Uint8Array(N), w, h, THREE.RedFormat); roomLight.sheenTex.magFilter = roomLight.sheenTex.minFilter = THREE.NearestFilter; roomLight.sheenTex.unpackAlignment = 1;
    }
    const SV = roomLight.sheenTex.image.data; SV.fill(0); const shOf = new Map();""", "")
P.one(""" if (AL.sv) SV[i] = AL.sv[i]; continue;""", """ continue;""")
P.one("""
          let sh = shOf.get(cell); if (sh === undefined) { const bl2 = lib.blocks[C[cell * 2] - 1], e2 = bl2 && bl2.bricks[C[cell * 2 + 1]]; sh = e2 && e2.brick && e2.brick !== forbidden ? brickSheen(state.bkg, e2.brick) : null; shOf.set(cell, sh); }
          if (sh) SV[i] = sh[Y * 48 + X];""", "")
P.one(""" roomLight.sheenTex.needsUpdate = true;""", "")
P.one(""", sv: new Uint8Array(w * h), touched: [] };""", """, touched: [] };""")
P.one(""" A.sv[q] = 0;""", "")
P.one(""" A.sv[q] = spSh ? spSh[t0] : 0;""", "")
P.one(""", b = spr.box, spSh = spriteSheen(spr);""", """, b = spr.box;""")
P.one("""    int c = int(tin.r * 255.0 + 0.5);
    if (uPass == 5) {""", """    int c = int(tin.r * 255.0 + 0.5);
    if (uPass == 7) {   // a curve's soft sheen: the same object's same material round it runs smoothly along its ramp (a plane fitted to the steps: its slope, how far they stray), and this is its bright part
      fragColor = vec4(0.0);
      if (tin.g + tin.b + tin.a <= 0.0) return;
      float ob = texelFetch(uBlk, px, 0).r; bool act7 = ob * 255.0 > 231.5;
      if (!act7 && (bakeFlags(px) & 8) == 0) return;   // (floors, walls, cubes: flat)
      int r0 = c >> 4; if (r0 == 0 || r0 == 15) return;   // (the special colours)
      float sA = 0.0, sB = 0.0, sC = 0.0, sD = 0.0, sE = 0.0, sF = 0.0, q0 = 0.0, q1 = 0.0, q2 = 0.0, qq = 0.0, all = 0.0, lo = 16.0, hi = -1.0;
      for (int dy = -4; dy <= 4; dy++) for (int dx = -4; dx <= 4; dx++) {
        ivec2 q = px + ivec2(dx, dy); if (q.x < 0 || q.y < 0 || q.x >= int(uSize.x) || q.y >= int(uSize.y)) continue;
        vec4 tq = texelFetch(uIn, q, 0); if (tq.g + tq.b + tq.a <= 0.0 || abs(texelFetch(uBlk, q, 0).r - ob) > 0.5 / 255.0) continue;   // (the air, another object)
        float wq = exp(-float(dx * dx + dy * dy) / 8.0); all += wq;
        int cq = int(tq.r * 255.0 + 0.5); if ((cq >> 4) != r0) continue;
        float p = float(cq & 15), fx = float(dx), fy = float(dy); lo = min(lo, p); hi = max(hi, p);
        sA += wq; sB += wq * fx; sC += wq * fy; sD += wq * fx * fx; sE += wq * fx * fy; sF += wq * fy * fy; q0 += wq * p; q1 += wq * fx * p; q2 += wq * fy * p; qq += wq * p * p;
      }
      for (int k = 0; k < 16; k++) {   // (its range, a little further out)
        float an = float(k) * 0.3927; ivec2 q = px + ivec2(round(8.0 * cos(an)), round(8.0 * sin(an)));
        if (q.x < 0 || q.y < 0 || q.x >= int(uSize.x) || q.y >= int(uSize.y)) continue;
        vec4 tq = texelFetch(uIn, q, 0); if (tq.g + tq.b + tq.a <= 0.0 || abs(texelFetch(uBlk, q, 0).r - ob) > 0.5 / 255.0) continue;
        int cq = int(tq.r * 255.0 + 0.5); if ((cq >> 4) != r0) continue;
        lo = min(lo, float(cq & 15)); hi = max(hi, float(cq & 15));
      }
      if (all <= 0.0 || sA / all < 0.45 || hi - lo < 2.0) return;
      float det = sA * (sD * sF - sE * sE) - sB * (sB * sF - sE * sC) + sC * (sB * sE - sD * sC); if (abs(det) < 1e-5) return;
      float i00 = (sD * sF - sE * sE) / det, i01 = (sC * sE - sB * sF) / det, i02 = (sB * sE - sC * sD) / det, i11 = (sA * sF - sC * sC) / det, i12 = (sB * sC - sA * sE) / det, i22 = (sA * sD - sB * sB) / det;
      float a0 = i00 * q0 + i01 * q1 + i02 * q2, gx = i01 * q0 + i11 * q1 + i12 * q2, gy = i02 * q0 + i12 * q1 + i22 * q2;
      float rss = qq - 2.0 * (a0 * q0 + gx * q1 + gy * q2) + a0 * a0 * sA + gx * gx * sD + gy * gy * sF + 2.0 * (a0 * gx * sB + a0 * gy * sC + gx * gy * sE);
      float fm = sA / all, wC = fm * fm * smoothstep(0.06, 0.25, length(vec2(gx, gy))) * (1.0 - smoothstep(0.4, 1.0, sqrt(max(rss, 0.0) / sA)));
      fragColor = vec4(wC * pow(clamp((a0 - lo) / max(hi - lo, 1.0), 0.0, 1.0), 2.5), 0.0, 0.0, 1.0); return;
    }
    if (uPass == 5) {""")
P.one("""  profMark('relight: depth pass');
  U.uDepth.value = roomLight.rtD.texture;""", """  profMark('relight: depth pass');
  U.uDepth.value = roomLight.rtD.texture;
  // pass 7: where curves take their sheen, kept while the room's shape is
  U.uSheenTex.value = null;   // (a texture being drawn into can't be read in the same pass)
  if ((roomFx.sheen ?? 0.6) > 0) { mkRT('rtSh'); if (roomLight.sheenGeo !== geo) { U.uPass.value = 7; isoGL.setRenderTarget(roomLight.rtSh); isoGL.render(roomLight.sc, roomLight.cam); isoGL.setRenderTarget(null); roomLight.sheenGeo = geo; } U.uSheenTex.value = roomLight.rtSh.texture; }""")
P.one("""    else if (roomLight[k].width !== w || roomLight[k].height !== h) { roomLight[k].setSize(w, h); if (k === 'rtS') roomLight.shKey = null; }""",
      """    else if (roomLight[k].width !== w || roomLight[k].height !== h) { roomLight[k].setSize(w, h); if (k === 'rtS') roomLight.shKey = null; if (k === 'rtSh') roomLight.sheenGeo = null; }""")
P.one("""  U.uSheen.value = roomFx.sheen ?? 0.6; U.uSheenTex.value = roomLight.sheenTex || null;""", """  U.uSheen.value = roomFx.sheen ?? 0.6;""")
P.one("""(roomFx.hiK > 0 || (roomFx.sheen ?? 0.6) > 0) && roomLight.sheenTex && roomLight.lit""", """(roomFx.hiK > 0 || ((roomFx.sheen ?? 0.6) > 0 && U.uSheenTex.value)) && roomLight.lit""")
P.save()
