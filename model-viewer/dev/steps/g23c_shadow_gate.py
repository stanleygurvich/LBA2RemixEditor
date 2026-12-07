import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- whether a surface faces the sun (and so is tested for shadows) by its own facing, not by the art's bumps: the relief
#     tilted every pixel of a wall its own way across that line, and a wall in shadow came out speckled light and dark ---
P.one("""    if (uShadows == 1 && nl > -0.1 && uFlk == 0) sh = mix(1.0, softShadow(P / vec3(512.0, 256.0, 512.0) + n * vec3(0.03, 0.06, 0.03)) * actorShade(P), smoothstep(-0.1, 0.12, nl));""",
      """    float nG = dot(n, uSun);   // (its own facing: the art's bumps don't decide where shadows fall)
    if (uShadows == 1 && nG > -0.1 && uFlk == 0) sh = mix(1.0, softShadow(P / vec3(512.0, 256.0, 512.0) + n * vec3(0.03, 0.06, 0.03)) * actorShade(P), smoothstep(-0.1, 0.12, nG));""")
P.save()
