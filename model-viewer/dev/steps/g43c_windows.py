import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
# --- the windows daylight comes in through, in every room style that has light glass in its walls (found on block sheets
#     of each style, checked in the rooms that use them); dark glass (night, space, the deep: styles 4, 6, 15, 16:33-34)
#     lets none in ---
P = Patch()
P.one(r"""const DEFAULT_WINDOWS = new Set([
  '9:56',   // the palace's tall windows
]);""", r"""const DEFAULT_WINDOWS = new Set([
  '0:87', '0:88',   // Citadel homes: windows with curtains (left wall, right wall)
  '2:71', '2:101', '2:102',   // a window with its blind half down; four-pane windows with a sill
  '7:156', '7:157', '7:211', '7:212', '7:214',   // light blue glass in riveted frames; slanted glass panels
  '8:45',   // a wooden two-pane window
  '9:56', '9:57',   // the palace's tall windows
  '11:6',   // a grid of panes
  '13:16',   // a wooden four-pane window
  '16:156', '16:157',   // light blue glass in riveted frames
]);""")
P.one(r"""fxPreview, fxBallBurst, fxPlayStart, fxImpactText, fxClear, fxAnimAct, fxPaintRoom, brickBake""", r"""fxPreview, fxBallBurst, fxPlayStart, fxImpactText, fxClear, fxAnimAct, fxPaintRoom, DEFAULT_WINDOWS, brickBake""")
P.save()
