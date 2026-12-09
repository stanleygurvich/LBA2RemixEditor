import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- lava's light falls on what is around it, not on the lava: the lava is drawn glowing already, and each light's pool on it
#     made a pattern of bright spots across a lava lake (room 134). Lava blocks are marked in the green channel of the blocks'
#     table (uLutOf: red is the recolour), lava lights by -2 for their fixture, and those skip lava pixels (light, highlights) ---
P.one("""  const rc = roomRecolorFor(grid, pal); roomPalTex(pal, rc);""", """  const rc = roomRecolorFor(grid, pal); roomPalTex(pal, rc);
  { const LD = roomLight.lutOf.image.data, LVs = LAVA_BLOCKS[grid.style]; let ch = false;   // (green: the lava blocks, which lava's own light leaves out)
    for (let b = 0; b < 256; b++) { const v = LVs && LVs.has(b - 1) ? 255 : 0; if (LD[b * 2 + 1] !== v) { LD[b * 2 + 1] = v; ch = true; } }
    if (ch) roomLight.lutOf.needsUpdate = true; U.uLutOf.value = roomLight.lutOf; }""")
P.one("""    if (!q[5]) return -1;   // (a gem's light: no fixture)""", """    if (q[10] && q[10].lava) return -2;   // (lava's light: not on the lava)
    if (!q[5]) return -1;   // (a gem's light: no fixture)""")
P.one("""  int gLampBest = -1; float gLampBestG = 0.0;   // the lamp giving most of a pixel's lamp light""",
      """  int gLampBest = -1; float gLampBestG = 0.0;   // the lamp giving most of a pixel's lamp light
  bool gLavaPx = false;   // a lava pixel: lava's own light (lamps marked -2) leaves it out""")
P.one("""      vec3 d = uLamp[i].xyz - P; float dist = length(d), f = 1.0 - dist / uLamp[i].w;
      if (f <= 0.0) continue;
      float g = f * f * clamp(dot(n, d / max(dist, 1.0)) * 0.75 + 0.25, 0.0, 1.0);""", """      vec3 d = uLamp[i].xyz - P; float dist = length(d), f = 1.0 - dist / uLamp[i].w;
      if (f <= 0.0 || (gLavaPx && uLampBlk[i] < -1.5)) continue;
      float g = f * f * clamp(dot(n, d / max(dist, 1.0)) * 0.75 + 0.25, 0.0, 1.0);""")
P.one("""    gBlk = texelFetch(uBlk, px, 0).r;""", """    gBlk = texelFetch(uBlk, px, 0).r;
    gLavaPx = gBlk * 255.0 < 231.5 && texelFetch(uLutOf, ivec2(int(gBlk * 255.0 + 0.5), 0), 0).g > 0.5;""")
P.one("""        vec4 Lm = uLamp[i]; vec3 dv = Lm.xyz - P; float dist = length(dv), f = 1.0 - dist / Lm.w;
        if (f <= 0.0) continue;
        vec3 Ld = dv / max(dist, 1.0); float d = max(dot(nL, Ld), 0.0), d0 = max(dot(nB, Ld), 0.0);""", """        vec4 Lm = uLamp[i]; vec3 dv = Lm.xyz - P; float dist = length(dv), f = 1.0 - dist / Lm.w;
        if (f <= 0.0 || (gLavaPx && uLampBlk[i] < -1.5)) continue;
        vec3 Ld = dv / max(dist, 1.0); float d = max(dot(nL, Ld), 0.0), d0 = max(dot(nB, Ld), 0.0);""")
P.save()
