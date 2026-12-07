import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the art's relief no longer reads its banding as bumps. "Bright reads as raised" made each band of a smooth gradient drawn
#     in steps of one ramp (a bench's cloth: 190, 189, 188 ... 185, bands 2-7 px wide) a terrace, and every terrace edge got a
#     light or dark line, and a highlight, once the faces were shaded by the sun. A neighbour that is the next step of the same
#     ramp now counts as level with the pixel (banding, and the art's own dither, are no bumps); bigger steps, the texture's
#     real grain, keep their relief ---
P.one("""  float toneAtPx(ivec2 q, float t0) {
    if (q.x < 0 || q.y < 0 || q.x >= int(uSize.x) || q.y >= int(uSize.y)) return t0;
    vec4 a = texelFetch(uIn, q, 0); if (a.g + a.b + a.a <= 0.0) return t0;   // the air: as flat as here
    if ((bakeFlags(q) & 4) != 0) return t0;   // an outline pixel: as the air, for the relief
    return texelFetch(uTone, ivec2(int(a.r * 255.0 + 0.5), 0), 0).r;
  }""", """  int gC0 = -1;   // the colour of the pixel whose relief is read
  float toneAtPx(ivec2 q, float t0) {
    if (q.x < 0 || q.y < 0 || q.x >= int(uSize.x) || q.y >= int(uSize.y)) return t0;
    vec4 a = texelFetch(uIn, q, 0); if (a.g + a.b + a.a <= 0.0) return t0;   // the air: as flat as here
    if ((bakeFlags(q) & 4) != 0) return t0;   // an outline pixel: as the air, for the relief
    int c1 = int(a.r * 255.0 + 0.5);
    if (gC0 >= 0 && (c1 >> 4) == (gC0 >> 4) && abs(c1 - gC0) <= 1) return t0;   // the next step of the same ramp: banding, not a bump
    return texelFetch(uTone, ivec2(c1, 0), 0).r;
  }""")
P.one("""    float tone0 = texelFetch(uTone, ivec2(c, 0), 0).r;
    vec3 nL = """, """    float tone0 = texelFetch(uTone, ivec2(c, 0), 0).r; gC0 = c;
    vec3 nL = """)
P.save()
