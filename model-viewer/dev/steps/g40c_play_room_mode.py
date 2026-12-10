import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- a room's Play goes on into the next room (setMode stopped any Play outside the islands, and a scene change opens rooms) ---
P.one(r"""  if (typeof play === 'object' && play && play.on && m !== 'isle') playStop();""", r"""  if (typeof play === 'object' && play && play.on && m !== 'isle' && !(play.room && m === 'room')) playStop();   // (indoors: room to room it goes on)""")
P.save()
