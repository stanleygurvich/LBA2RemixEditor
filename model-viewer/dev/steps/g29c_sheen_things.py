import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# the sheen on a whole thing (furniture), every brick of it: a bench's six bricks are some of them pieces, some plain faces, and
# only the pieces shone (in patches); and its strength from the smoothed shade itself (the step it sits at, of its ramp's 16),
# not from the nearest darkest and brightest steps, which jumped from pixel to pixel and striped it again
P.one("""      float ob = texelFetch(uBlk, px, 0).r; bool act7 = ob * 255.0 > 231.5;
      if (!act7 && (bakeFlags(px) & 8) == 0) return;   // (floors, walls, cubes: flat)""",
      """      float ob = texelFetch(uBlk, px, 0).r; bool act7 = ob * 255.0 > 231.5;
      int cl7 = int(tin.g * 255.0 + 0.5) + (int(tin.b * 255.0 + 0.5) << 8) + (int(tin.a * 255.0 + 0.5) << 16) - 1, xz7 = cl7 / 25;
      bool thing7 = rawAt(ivec3(xz7 % 64, cl7 % 25, xz7 / 64)) >= 128;
      if (!act7 && !thing7 && (bakeFlags(px) & 8) == 0) return;   // (floors, walls, cubes: flat)""")
P.one("""      fragColor = vec4(wC * pow(clamp((a0 - lo) / max(hi - lo, 1.0), 0.0, 1.0), 2.5), 0.0, 0.0, 1.0); return;""",
      """      fragColor = vec4(wC * pow(clamp(a0 / 13.0, 0.0, 1.0), 2.5), 0.0, 0.0, 1.0); return;""")
P.save()
