import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the bricks' kinds (floor, wall's cap, plain faces, piece, small thing) stay sorted by the box as first measured: the
#     exact diamond tipped plain wall bodies (both sides, no top) over the "cap" line (a top one level down covered 86 %),
#     and every wall was read as a lowered top. The exact masks place each pixel on its face; the kinds keep their tuning ---
P.one("""  return Y >= 12 + f && Y <= 26 + f ? (X < 24 ? 1 : 2) : -1;
}""", """  return Y >= 12 + f && Y <= 26 + f ? (X < 24 ? 1 : 2) : -1;
}
// the box as first measured (its diamond half a pixel low): what sorts the bricks into kinds, which were tuned on it
function boxFaceKind(X, Y) {
  const x = X + 0.5, y = Y + 0.5;
  if (Math.abs(x - 24) / 24 + Math.abs(y - 12) / 12 <= 1) return 0;
  return x < 24 ? (y > 12 + x / 2 && y < 26 + x / 2 ? 1 : -1) : (y > 36 - x / 2 && y < 50 - x / 2 ? 2 : -1);
}""")
P.one("""{ const f = boxFace(X, Y); if (f < 0) continue; nF[f]++; if (C[Y * W + X] >= 0) kF[f]++; }""",
      """{ const f = boxFaceKind(X, Y); if (f < 0) continue; nF[f]++; if (C[Y * W + X] >= 0) kF[f]++; }""")
P.one("""{ if (boxFace(X, Y - dy) !== 0) continue; nn++; if (C[Y * W + X] >= 0) kk++; }""",
      """{ if (boxFaceKind(X, Y - dy) !== 0) continue; nn++; if (C[Y * W + X] >= 0) kk++; }""")
P.save()
