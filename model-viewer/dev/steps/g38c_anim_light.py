import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- a frame's light: read only where the start frame's colour is bright enough to say (a near-black blade edge gave ratios
#     up to 4 that turned the next frame's gold into orange flecks), and kept within 0.15-2.5; the rest by row ---
P.one("""        const c = f0.spr.px[t] * 3, q = p * 4;
        for (let ch = 0; ch < 3; ch++) R[p * 3 + ch] = Math.min(4, A.N[q + ch] / Math.max(pal[c + ch], 12));""",
      """        const c = f0.spr.px[t] * 3, q = p * 4; if (0.299 * pal[c] + 0.587 * pal[c + 1] + 0.114 * pal[c + 2] < 48) continue;   // (too dark to read its light from)
        for (let ch = 0; ch < 3; ch++) R[p * 3 + ch] = Math.max(0.15, Math.min(2.5, A.N[q + ch] / Math.max(pal[c + ch], 24)));""")
P.save()
