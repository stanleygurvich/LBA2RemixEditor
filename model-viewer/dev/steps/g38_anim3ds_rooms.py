import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the rooms' 3D-sprite animations play (fans, wheels, lava, screens: 42 actors in 17 rooms), as the game plays them:
#     js/room-anim.js (new). Hooks: drawRoomActors records each ANIM_3DS actor it draws (with the actors' draw order) and leaves
#     out the ones being kept off for the backdrop, as the lit sprite layer does; drawRoom puts the picture back as drawn
#     before it draws, then starts the player; nothing is painted while the backdrop is drawn. "Animations" in View ---
P.one("""  const placed = [];
  const flk = new Map(), amask = new Uint8Array(w * h);""", """  const placed = [], anims = [];   // (anims: the ANIM_3DS actors drawn, for room-anim.js)
  const flk = new Map(), amask = new Uint8Array(w * h);""")
P.one("""  for (const k of order) {
    const o = list[k];
    const [px, py] = isoProject(o.x, o.y, o.z);""", """  for (const k of order) {
    const o = list[k];
    if (roomAnimHide && !o.hero && roomAnimHide.has(o.index)) continue;   // (left out: the backdrop of its animation)
    const [px, py] = isoProject(o.x, o.y, o.z);""")
P.one("""        } }, spriteCover(o, spr, clipped), AL ? null : roomActorLightFn(o, o.y, spr.h * 256 / 15, spr.h), !!AL);
        drawn++; continue;""", """        } }, spriteCover(o, spr, clipped), AL ? null : roomActorLightFn(o, o.y, spr.h * 256 / 15, spr.h), !!AL);
        if ((o.flags & ANIM_3DS) && o.fps > 0 && !clipped) anims.push({ k, o, qx: Math.round(qx), qy: Math.round(qy), clipped });
        drawn++; continue;""")
P.one("""  return { list, drawn, markers: placed, flk, amask };""", """  return { list, drawn, markers: placed, flk, amask, anims, rank };""")
P.one("""    const o = list[k]; if (!(o.flags & SPRITE_3D) || (o.flags & OBJ_INVISIBLE)) continue;""",
      """    const o = list[k]; if (!(o.flags & SPRITE_3D) || (o.flags & OBJ_INVISIBLE) || (roomAnimHide && roomAnimHide.has(o.index))) continue;""")
P.one("""function drawRoom(refit) {
  const bkg = state.bkg, base = isoView.base; if (!base) return;""", """function drawRoom(refit) {
  const bkg = state.bkg, base = isoView.base; if (!base) return;
  roomAnimRestore();   // (the picture as drawn: an animation's frame put back to the one drawn)""")
P.one("""  paintIso(); profMark('paint');
  showRoomInfo();""", """  if (!roomAnimSilent) paintIso(); profMark('paint');
  roomAnimAfterDraw();
  showRoomInfo();""")
P.one("""        <label class="tog only-room" hidden title="Gems glow:""", """        <label class="tog only-room" hidden title="Fans turn, wheels roll, lava and screens move: the 3D-sprite animations play as in the game, each at its own speed"><input type="checkbox" id="optAnim3ds" checked> Animations</label>
        <label class="tog only-room" hidden title="Gems glow:""")
# the new piece goes into the build order after gem-glow.js
o = open('G:/LBA2RT GIT/tools/model-viewer/src/order.txt', encoding='utf-8', newline='').read()
if 'js/room-anim.js' not in o:
    nl = '\r\n' if '\r\n' in o else '\n'
    o = o.replace('js/gem-glow.js' + nl, 'js/gem-glow.js' + nl + 'js/room-anim.js' + nl)
    open('G:/LBA2RT GIT/tools/model-viewer/src/order.txt', 'w', encoding='utf-8', newline='').write(o)
P.save()
# (for testing from a page: the player's state and one frame put by hand)
P = Patch()
P.one("""roomFlickPaint, brickBake, brickInfo""", """roomFlickPaint, roomAnim, roomAnimPut, roomAnimBuild, brickBake, brickInfo""")
P.save()
