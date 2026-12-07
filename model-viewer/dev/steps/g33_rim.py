import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- objects catch a lamp's light cleanly: a one-pixel line along the edge of a thing, a piece or a sprite object where that
#     edge faces the lamp (a chair's back and seat beside a candle), its own setting (Lamp rims, 100%), apart from the highlights.
#   - where: the object's outermost pixel, or the one just inside its dark outline, wherever the room past it is open: nothing
#     drawn there, something well behind (a cell), or a plain wall or floor just behind. Never the same object, never the cell
#     under or over it (a lamp on a table, a cut wall's end cap on its thin wall: their pictures' depths needn't agree), and
#     never another object's piece just behind (the cap and the moulding it meets drew a stray line across a wall's top)
#   - which way it faces: read over 4 px around in 8 directions, so it brightens and fades evenly along a curve or a slant
#   - how bright: the lamp seen from the edge (its shadows), the edge's facing toward it, and a reach twice the lamp's pool
#     (a glint on an edge carries further: the chair beside the candle sat at 0.9 of its reach), easing off close by
#   - how: each pixel of the line taken toward a bright cream of the lamp's colour (by the art's own colour there), not the
#     same light added to all, which followed the art's pixel-to-pixel contrast and came out dotted; a lamp's own fixture
#     takes none (its art is drawn lit) ---
P.one("""  int gC0 = -1;   // the colour of the pixel whose relief is read""", """  int gC0 = -1;   // the colour of the pixel whose relief is read
  uniform float uRim;   // how strongly the edges of objects catch the lamps' light (pass 4)""")
P.one("""  // lamps: a pool of light around each, fading to nothing at its reach, brighter on what faces it
  float lampLight(vec3 P, vec3 n) {""", """  // an object's edge for its rim light: open past it (nothing drawn, or another object lying behind; never the same object)
  bool rimOpen(ivec2 q, float d0, float b0, int xz0) {
    float dq = depthAtPx(q); if (dq < 0.0) return true;
    if (abs(texelFetch(uBlk, q, 0).r - b0) < 0.5 / 255.0 || d0 - dq <= 0.35) return false;
    vec4 tq = texelFetch(uIn, q, 0); int cq = int(tq.g * 255.0 + 0.5) + (int(tq.b * 255.0 + 0.5) << 8) + (int(tq.a * 255.0 + 0.5) << 16) - 1;
    if (cq >= 0 && cq / 25 == xz0) return false;   // the cell under or over it: where it stands (a lamp on a table, a wall's cap on the wall: their pictures' depths needn't agree)
    if (d0 - dq > 1.0) return true;
    // just behind, only a plain wall or floor: another object's piece there is part of the same build (a cut wall's end
    // and the moulding it meets)
    return texelFetch(uDepth, q, 0).a < 0.5 && (bakeFlags(q) & 8) == 0;
  }
  bool rimOutline(ivec2 q) {
    if (q.x < 0 || q.y < 0 || q.x >= int(uSize.x) || q.y >= int(uSize.y)) return false;
    if (uUseBake != 1 && texelFetch(uBlk, q, 0).r * 255.0 <= 231.5) return false;   // (bricks' flags only with their shape)
    return (int(texelFetch(uBake, q, 0).a * 255.0 + 0.5) & 4) != 0;
  }
  // the screen direction an object's edge faces at its outermost pixel (or the one just inside its outline): none inside it
  vec2 rimDir(ivec2 px, int xz0) {
    float d0 = depthAtPx(px), b0 = texelFetch(uBlk, px, 0).r; bool edge = false;
    for (int k = 0; k < 4; k++) {
      ivec2 dir = k == 0 ? ivec2(1, 0) : k == 1 ? ivec2(-1, 0) : k == 2 ? ivec2(0, 1) : ivec2(0, -1);
      if (rimOpen(px + dir, d0, b0, xz0) || (rimOutline(px + dir) && rimOpen(px + dir * 2, d0, b0, xz0))) { edge = true; break; }
    }
    if (!edge) return vec2(0.0);
    vec2 o = vec2(0.0);   // (read over a few pixels around, so it turns evenly along a curve or a slanted edge)
    for (int k = 0; k < 8; k++) {
      ivec2 dir = k == 0 ? ivec2(1, 0) : k == 1 ? ivec2(-1, 0) : k == 2 ? ivec2(0, 1) : k == 3 ? ivec2(0, -1) : k == 4 ? ivec2(1, 1) : k == 5 ? ivec2(-1, 1) : k == 6 ? ivec2(1, -1) : ivec2(-1, -1);
      for (int st = 1; st <= 4; st++) if (rimOpen(px + dir * st, d0, b0, xz0)) { o += normalize(vec2(dir)) * (1.0 - float(st - 1) / 4.0); break; }
    }
    return dot(o, o) > 0.01 ? normalize(o) : vec2(0.0);
  }
  // lamps: a pool of light around each, fading to nothing at its reach, brighter on what faces it
  float lampLight(vec3 P, vec3 n) {""")
P.one("""    if (uPass == 4) {   // the highlights, all at once: the main light's and every lamp's shine on the art's bumps and edges (more than its flat surface gets), each in its colour
      vec3 nB = n, hc = vec3(0.0), W = vec3(512.0, 256.0, 512.0); float m = smoothstep(0.1, 0.45, tone0);   // dark crevices don't shine
      float hk = outline ? 0.0 : m * uHiK;   // (an outline takes none)
      if (hk <= 0.004) { fragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      float lim = 0.002 / max(hk, 1e-3);   // less than this would not show
      if (uMain > 0.02) {""", """    if (uPass == 4) {   // the highlights, all at once: the main light's and every lamp's shine on the art's bumps and edges (more than its flat surface gets), each in its colour
      vec3 nB = n, hc = vec3(0.0), rc = vec3(0.0), W = vec3(512.0, 256.0, 512.0); float m = smoothstep(0.1, 0.45, tone0);   // dark crevices don't shine
      float hk = outline ? 0.0 : m * uHiK;   // (an outline takes none)
      if (uRim > 0.0 && !outline && uLampN > 0 && uLampPow > 0.0 && (thing || isAct || (bfl & 8) != 0)) {   // the lamps' rim light, along an object's edge facing each
        vec2 o = rimDir(px, xz);
        if (dot(o, o) > 0.0) {
          vec3 eN = normalize(o.x * SCR_R - o.y * SCR_U); float rA = 0.0; vec3 rT = vec3(0.0);
          for (int i = 0; i < 64; i++) {
            if (i >= uLampN) break;
            vec4 Lm = uLamp[i]; vec3 dv = Lm.xyz - P; float dist = length(dv), f = 1.0 - dist / (2.0 * Lm.w);   // (a glint on an edge carries further than the lamp's pool)
            if (f <= 0.0 || abs(gBlk - uLampBlk[i]) < 0.5 / 255.0) continue;   // (nor on the lamp's own fixture: its art is drawn lit)
            float g = smoothstep(0.15, 0.7, dot(eN, dv / max(dist, 1.0))) * 0.6 * (1.0 - exp(-2.2 * f * sqrt(f))) * uLampK[i] * uLampPow;   // (easing off close by: no white lines beside a lamp)
            if (g * uRim < 0.004) continue;
            if (uShadows == 1) g *= lampSeen(P / W + eN * vec3(0.04, 0.08, 0.04), Lm.xyz / W, uLampBlk[i]);
            rA += g; rT += (0.55 + 0.45 * uLampCol[i]) * g;   // (toward a bright cream of the lamp's colour)
          }
          if (rA > 0.0) {   // each pixel of the line taken the same way toward that colour, whatever its own, so it reads as one clean line
            float bk4 = gBlk * 255.0; int lut4 = bk4 > 231.5 ? 0 : int(texelFetch(uLutOf, ivec2(int(bk4 + 0.5), 0), 0).r * 255.0 + 0.5);
            vec3 base = texelFetch(uPalTex, ivec2(c, lut4), 0).rgb;
            rc = max(rT / rA - base, 0.0) * min(rA * uRim * 1.2, 0.85);
          }
        }
      }
      if (hk <= 0.004) { fragColor = vec4(clamp(rc, 0.0, 1.0), 1.0); return; }
      float lim = 0.002 / max(hk, 1e-3);   // less than this would not show
      if (uMain > 0.02) {""")
P.one("""        hc += uLampCol[i] * hl * uLampK[i] * uLampPow * 2.2;
      }
      fragColor = vec4(clamp(hc * hk, 0.0, 1.0), 1.0); return;""", """        hc += uLampCol[i] * hl * uLampK[i] * uLampPow * 2.2;
      }
      fragColor = vec4(clamp(hc * hk + rc, 0.0, 1.0), 1.0); return;""")
P.one(""" uHiK: { value: 0.6 },""", """ uHiK: { value: 0.6 }, uRim: { value: 1 },""")
P.one("""U.uHiK.value = roomFx.hiK;""", """U.uHiK.value = roomFx.hiK; U.uRim.value = roomFx.rim ?? 1;""")
P.one("""    if (roomFx.hiK > 0 && roomLight.lit && (lampCfg.main > 0.02 || (lamps.length && lampPow() > 0.001))) {""",
      """    if (roomLight.lit && ((roomFx.hiK > 0 && lampCfg.main > 0.02) || ((roomFx.hiK > 0 || (roomFx.rim ?? 1) > 0) && lamps.length && lampPow() > 0.001))) {""")
P.one("""      const hc = roomFx.hiCol || [1, 0.94, 0.82]; U.uHiCol.value.set(hc[0], hc[1], hc[2]); U.uPass.value = 4;""",
      """      const hc = roomFx.hiCol || [1, 0.94, 0.82]; U.uHiCol.value.set(hc[0], hc[1], hc[2]); U.uPass.value = 4; U.uPalTex.value = roomLight.palTex; U.uLutOf.value = roomLight.lutOf;   // (the rims read the art's colours)""")
P.one(""", hiCol: [1, 0.94, 0.82], lampTint: 0.5 };""", """, hiCol: [1, 0.94, 0.82], lampTint: 0.5, rim: 1 };""")
P.one("""  opt('lpShine').value = roomFx.shine; opt('lpShineVal').textContent = roomFx.shine;""",
      """  opt('lpShine').value = roomFx.shine; opt('lpShineVal').textContent = roomFx.shine;
  opt('lpLampRim').value = Math.round((roomFx.rim ?? 1) * 100); opt('lpLampRimVal').textContent = Math.round((roomFx.rim ?? 1) * 100) + '%';""")
P.one("""['lpShine', 'shine', 1], ['lpLampTint', 'lampTint', 100]]""", """['lpShine', 'shine', 1], ['lpLampRim', 'rim', 100], ['lpLampTint', 'lampTint', 100]]""")
P.one("""<span class="row" style="flex-wrap:nowrap"><input type="range" id="lpShine" min="1" max="16" step="0.5"><span id="lpShineVal"></span></span>""",
      """<span class="row" style="flex-wrap:nowrap"><input type="range" id="lpShine" min="1" max="16" step="0.5"><span id="lpShineVal"></span></span><span title="Objects catch a lamp's light: a clean line in the lamp's colour along the edge of a thing or a sprite object that faces it (a chair's back beside a candle), where the lamp can see that edge">Lamp rims</span><span class="row" style="flex-wrap:nowrap"><input type="range" id="lpLampRim" min="0" max="200"><span id="lpLampRimVal"></span></span>""")
P.one("""lampTint: roomFx.lampTint ?? 0.5, hiCol:""", """lampTint: roomFx.lampTint ?? 0.5, rim: roomFx.rim ?? 1, hiCol:""")
P.one("""for (const key of ['relief', 'edge', 'hiK', 'shine', 'hiCol', 'lampTint'])""", """for (const key of ['relief', 'edge', 'hiK', 'shine', 'hiCol', 'lampTint', 'rim'])""")
P.save()
