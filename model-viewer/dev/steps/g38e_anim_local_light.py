import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- a frame's light outside the start frame's outline: read from the bricks there (the drawn colour over the brick's own
#     palette colour), not the start frame's row average: the lava's last frames, drawn off to the side (frames 101-102 have
#     no row of their own in RESS 43, so the game draws them where DESI's first frames sit), came out as a lighter rectangle.
#     And a frame that leaves most of the start frame bare (those two) keeps the start frame where it isn't: filled from
#     beside it, a whole lava patch came out in streaks ---
P.one("""    if (!tn) continue;   // (the start frame not seen at all: left as it is)
    const all = [tr / tn, tg / tn, tb / tn];""", """    if (!tn) continue;   // (the start frame not seen at all: left as it is)
    const all = [tr / tn, tg / tn, tb / tn], idx = r.idx;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {   // elsewhere: as the bricks there are lit
      const p = y * bw + x; if (has[p] || mine(p) || !(Nw[p] >= 0)) continue;
      const c = idx[(A.by + y + y0) * ISO_W + A.bx + x + x0] * 3; if (0.299 * pal[c] + 0.587 * pal[c + 1] + 0.114 * pal[c + 2] < 48) continue;
      for (let ch = 0; ch < 3; ch++) R[p * 3 + ch] = Math.max(0.15, Math.min(2.5, N[p * 4 + ch] / Math.max(pal[c + ch], 24)));
      has[p] = 1;
    }""")
P.one("""      A.fr.push({ spr, sx, sy, cover: spriteCover(A.o, spr, A.clipped) });""", """      A.fr.push({ spr, sx, sy, cover: spriteCover(A.o, spr, A.clipped), bare: 0 });""")
P.one("""    const me = -2 - A.k, B = A.B = new Uint8ClampedArray(N), mine = p => Nw[p] === me;""", """    const me = -2 - A.k, B = A.B = new Uint8ClampedArray(N), mine = p => Nw[p] === me;
    { let n0 = 0; for (let p = 0; p < bw * bh; p++) if (mine(p)) n0++;   // how much of the start frame each frame leaves bare
      for (const F of A.fr) if (F && n0) { let cov = 0; for (let j = 0; j < F.spr.h; j++) for (let i = 0; i < F.spr.w; i++) { if (!F.spr.mask[j * F.spr.w + i]) continue; const lx = F.sx + i - A.bx, ly = F.sy + j - A.by; if (lx >= 0 && ly >= 0 && lx < bw && ly < bh && mine(ly * bw + lx)) cov++; } F.bare = 1 - cov / n0; } }""")
P.one("""  O.set(A.N);
  for (let p = 0; p < bw * bh; p++) if (A.Nwho[p] === me) {""", """  O.set(A.N);
  if (F.bare < 0.4) for (let p = 0; p < bw * bh; p++) if (A.Nwho[p] === me) {""")
P.save()
