import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the lamp rims fade inward: the edge's own pixel as before, then 3 more pixels in, each weaker (0.55 of the one before),
#     so the line reads as light falling off across the edge rather than a drawn line. How far in a pixel lies is counted
#     along the screen's rows and columns (a dark outline between doesn't count); the diagonals only help say which way
#     the edge faces ---
P.one("""  // the screen direction an object's edge faces at its outermost pixel (or the one just inside its outline): none inside it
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
  }""", """  // the screen direction an object's edge faces near a pixel (xy), and how far in from it the pixel lies (z: 1 its outermost
  // pixel, or the one just inside its outline; up to 4; 0: no edge that near)
  vec3 rimDir(ivec2 px, int xz0) {
    float d0 = depthAtPx(px), b0 = texelFetch(uBlk, px, 0).r, dm = 99.0; vec2 o = vec2(0.0);
    for (int k = 0; k < 8; k++) {
      ivec2 dir = k == 0 ? ivec2(1, 0) : k == 1 ? ivec2(-1, 0) : k == 2 ? ivec2(0, 1) : k == 3 ? ivec2(0, -1) : k == 4 ? ivec2(1, 1) : k == 5 ? ivec2(-1, 1) : k == 6 ? ivec2(1, -1) : ivec2(-1, -1);
      bool ol = k < 4 && rimOutline(px + dir);   // (a dark outline between: counted from inside it)
      for (int st = 1; st <= 5; st++) if (rimOpen(px + dir * st, d0, b0, xz0)) {
        if (k < 4) dm = min(dm, float(ol && st > 1 ? st - 1 : st));
        o += normalize(vec2(dir)) * (1.0 - float(st - 1) / 5.0); break;   // (read over a few pixels around, so it turns evenly along a curve or a slant)
      }
    }
    return dm <= 4.0 && dot(o, o) > 0.01 ? vec3(normalize(o), dm) : vec3(0.0);
  }""")
P.one("""        vec2 o = rimDir(px, xz);
        if (dot(o, o) > 0.0) {
          vec3 eN = normalize(o.x * SCR_R - o.y * SCR_U); float rA = 0.0; vec3 rT = vec3(0.0);""", """        vec3 rd = rimDir(px, xz);
        if (rd.z > 0.0) {
          vec2 o = rd.xy; float wf = pow(0.55, rd.z - 1.0);   // (fading inward from the edge)
          vec3 eN = normalize(o.x * SCR_R - o.y * SCR_U); float rA = 0.0; vec3 rT = vec3(0.0);""")
P.one("""            if (g * uRim < 0.004) continue;""", """            if (g * uRim * wf < 0.004) continue;""")
P.one("""            rc = max(rT / rA - base, 0.0) * min(rA * uRim * 1.2, 0.85);""", """            rc = max(rT / rA - base, 0.0) * min(rA * uRim * 1.2, 0.85) * wf;""")
P.save()
# --- the pixels inside the edge take the lamp's light in their own colour (brighter and warmer, as light on the material):
#     taken toward the cream there too, a teal cushion went hazy and dusty. The edge's own pixel keeps the clean cream line ---
P = Patch()
P.one("""float rA = 0.0; vec3 rT = vec3(0.0);""", """float rA = 0.0; vec3 rT = vec3(0.0), rL = vec3(0.0);""")
P.one("""            rA += g; rT += (0.55 + 0.45 * uLampCol[i]) * g;   // (toward a bright cream of the lamp's colour)""",
      """            rA += g; rT += (0.55 + 0.45 * uLampCol[i]) * g; rL += uLampCol[i] * g;   // (toward a bright cream of the lamp's colour)""")
P.one("""            rc = max(rT / rA - base, 0.0) * min(rA * uRim * 1.2, 0.85) * wf;""",
      """            float ra = min(rA * uRim * 1.2, 0.85);
            rc = rd.z < 1.5 ? max(rT / rA - base, 0.0) * ra : base * (rL / rA) * ra * wf * 1.6;   // (inside: lit in its own colour, fading)""")
P.save()
