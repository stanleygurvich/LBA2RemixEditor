import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the animations without drawing the room again: the backdrop render (the room once more without them, then once more
#     as it is) cost 0.4-1.1 s after every redraw in the big lit rooms (their sprites' sun shadows worked out again). Most
#     frames cover the start frame's outline whole (fans, wheels: 0-1.8% left bare; a lava bubble and the screens of room 129
#     more): what is behind it now comes from the picture beside it, and the bricks' cells there from before the actors were
#     drawn (roomGeo.who0). js/room-anim.js written again; the hooks for leaving actors out and not painting go ---
P.one("""    if (roomAnimHide && !o.hero && roomAnimHide.has(o.index)) continue;   // (left out: the backdrop of its animation)
""", "")
P.one("""    const o = list[k]; if (!(o.flags & SPRITE_3D) || (o.flags & OBJ_INVISIBLE) || (roomAnimHide && roomAnimHide.has(o.index))) continue;""",
      """    const o = list[k]; if (!(o.flags & SPRITE_3D) || (o.flags & OBJ_INVISIBLE)) continue;""")
P.one("""  if (!roomAnimSilent) paintIso(); profMark('paint');""", """  paintIso(); profMark('paint');""")
P.one("""roomFlickPaint, roomAnim, roomAnimPut, roomAnimBuild, brickBake, brickInfo""", """roomFlickPaint, roomAnim, roomAnimPut, brickBake, brickInfo""")
P.save()
