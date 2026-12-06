import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- a room actor's kept picture also keyed on what it is shaded with besides itself: every shared setting of the
#     characters' look (the art panel's brightness, rim, gloss, the light's ambient and so on, the look chosen), as the
#     uniforms hold them. Kept on its own, a change of these (or coming in from an island, whose art is put back a moment
#     after the room is first drawn) left actors drawn the old way until they were moved ---
P.one("""const picId = o => { if (!o) return 0; let v = roomActorPics.ids.get(o); if (!v) roomActorPics.ids.set(o, v = ++roomActorPics.n); return v; };""",
      """const picId = o => { if (!o) return 0; let v = roomActorPics.ids.get(o); if (!v) roomActorPics.ids.set(o, v = ++roomActorPics.n); return v; };
// the shared uniforms' values, as a number: the same number while they are the same (those set here per actor or per room,
// and the ones ticking every frame, left out)
const ROOM_ACTOR_OWN = new Set(['uLight', 'uPal', 'uClut', 'uHasClut', 'uEnh', 'uSunScale', 'uLampAdd', 'uRankCount', 'uRainTime', 'uReflMat']);
const roomLookIds = new Map(); let roomLookN = 0;
function roomActorLook() {
  let s = '';
  for (const k in roomActorUniforms) {
    if (ROOM_ACTOR_OWN.has(k)) continue;
    const v = roomActorUniforms[k].value;
    if (typeof v === 'number' || typeof v === 'boolean') s += v + ',';
    else if (!v) s += '-,';
    else if (v.isColor) s += v.r + ' ' + v.g + ' ' + v.b + ',';
    else if (v.isVector4) s += v.x + ' ' + v.y + ' ' + v.z + ' ' + v.w + ',';
    else if (v.isVector3) s += v.x + ' ' + v.y + ' ' + v.z + ',';
    else if (v.isVector2) s += v.x + ' ' + v.y + ',';
    else if (v.isTexture) s += 't' + picId(v) + '.' + v.version + ',';   // (which one, and how often its pixels were changed)
    else if (Array.isArray(v)) s += 'a' + v.length + ',';
    else s += '?,';
  }
  let id = roomLookIds.get(s);
  if (id === undefined) { if (roomLookIds.size > 64) roomLookIds.clear(); roomLookIds.set(s, id = ++roomLookN); }
  return id;
}""")
P.one("""  const dragged = sceneEdit.drag && sceneEdit.drag.room && sceneEdit.drag.moved ? sceneEdit.drag.sel : null;   // (an actor being dragged)""",
      """  const dragged = sceneEdit.drag && sceneEdit.drag.room && sceneEdit.drag.moved ? sceneEdit.drag.sel : null;   // (an actor being dragged)
  const look = roomActorLook();""")
P.one("""psig0 = `${picId(m)}|${picId(m.g[0])}|${picId(pal)}|${picId(clut)}|${o.beta}|${sc.alphaLight},${sc.betaLight}|${roomActorUniforms.uEnh.value}`""",
      """psig0 = `${picId(m)}|${picId(m.g[0])}|${picId(pal)}|${picId(clut)}|${o.beta}|${sc.alphaLight},${sc.betaLight}|${roomActorUniforms.uEnh.value}|${look}`""")
P.save()
