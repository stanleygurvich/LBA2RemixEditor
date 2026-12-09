import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- a frame drawn wholly away from the start frame holds the start frame instead: the lava's frames 101-102 (no row of their
#     own in RESS 43: the game reads DESI's) put a lava patch over the rock beside the lake; the bubble now rises, bursts and
#     rests ---
P.one("""function roomAnimPut(A, n) {
  const F = A.fr[n]; if (!F) return;""", """function roomAnimPut(A, n) {
  let F = A.fr[n]; if (!F) return;
  if (F.bare > 0.95) F = A.fr[0];   // (drawn wholly away from where it starts: its place in RESS 43 is not its own)""")
P.save()
# (the ticker too, for testing from a page: the pane may be hidden, where no frame is ever drawn)
P = Patch()
P.one("""roomFlickPaint, roomAnim, roomAnimPut, brickBake""", """roomFlickPaint, roomAnim, roomAnimPut, roomAnimTick, brickBake""")
P.save()
