import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the start frame is the picture as drawn, exactly (composited again, its dark pixels took their row's light) ---
P.one("""  O.set(A.N);
  if (F.bare < 0.4) for (let p = 0; p < bw * bh; p++) if (A.Nwho[p] === me) {""", """  O.set(A.N);
  if (F !== A.fr[0]) {
  if (F.bare < 0.4) for (let p = 0; p < bw * bh; p++) if (A.Nwho[p] === me) {""")
P.one("""    O[q] = Math.min(255, pal[c] * R[p * 3]); O[q + 1] = Math.min(255, pal[c + 1] * R[p * 3 + 1]); O[q + 2] = Math.min(255, pal[c + 2] * R[p * 3 + 2]); O[q + 3] = 255;
  }""", """    O[q] = Math.min(255, pal[c] * R[p * 3]); O[q + 1] = Math.min(255, pal[c + 1] * R[p * 3 + 1]); O[q + 2] = Math.min(255, pal[c + 2] * R[p * 3 + 2]); O[q + 3] = 255;
  }
  }   // (the start frame: as drawn)""")
P.save()
