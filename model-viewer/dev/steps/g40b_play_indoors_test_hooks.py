import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- (for testing from a page: Play's state and frames by hand; a hidden pane draws no frames of its own) ---
P.one(r"""roomFlickPaint, roomAnim, roomAnimPut, roomAnimTick, brickBake""", r"""roomFlickPaint, roomAnim, roomAnimPut, roomAnimTick, play, playKeys, rp, roomPlayStart, roomPlayFrame, roomPlayStop, rpFloor, playFrame, isleZoneChange, brickBake""")
P.save()
