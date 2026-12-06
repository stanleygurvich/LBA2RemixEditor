import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- an actor dragged in a room: its picture as last drawn, moved with it (whole pixels), while the bricks still cover it as
#     where it is now; drawn again exactly when it is let go. Drawing it again each move waited on the graphics card (~8 ms
#     of each ~22 ms move) ---
P.one("""    const pkey = o.hero ? 'hero' : 'a' + o.index, psig = `${picId(m)}|${picId(m.g[0])}|${picId(pal)}|${picId(clut)}|${o.beta}|${o.x},${o.y},${o.z}|${sc.alphaLight},${sc.betaLight}|${roomActorUniforms.uEnh.value}|${sunScale}|${x0},${y0},${ww},${hh}`;
    const kept = roomActorPics.map.get(pkey);
    if (kept && kept.sig === psig) {   // as last drawn
      putPic(k, o, x0, y0, kept.buf, ww, hh, lightFn);
      drawn++; continue;
    }""", """    const pkey = o.hero ? 'hero' : 'a' + o.index, psig0 = `${picId(m)}|${picId(m.g[0])}|${picId(pal)}|${picId(clut)}|${o.beta}|${sc.alphaLight},${sc.betaLight}|${roomActorUniforms.uEnh.value}`, psig = `${psig0}|${o.x},${o.y},${o.z}|${sunScale}|${x0},${y0},${ww},${hh}`;
    const kept = roomActorPics.map.get(pkey);
    if (kept && kept.sig === psig) {   // as last drawn
      putPic(k, o, x0, y0, kept.buf, ww, hh, lightFn);
      drawn++; continue;
    }
    if (kept && kept.sig0 === psig0 && dragged && (o.hero ? dragged.kind === 'hero' : dragged.kind === 'actor' && dragged.index === o.index)) {   // being dragged
      putPic(k, o, kept.x0 + Math.round(px - kept.px), kept.y0 + Math.round(py - kept.py), kept.buf, kept.ww, kept.hh, lightFn);
      drawn++; continue;
    }""")
P.one("""    roomActorPics.map.set(pkey, { sig: psig, buf });""", """    roomActorPics.map.set(pkey, { sig: psig, sig0: psig0, buf, ww, hh, x0, y0, px, py });""")
P.one("""  let drawn = 0, markers = 0;
  for (const k of order) {""", """  let drawn = 0, markers = 0;
  const dragged = sceneEdit.drag && sceneEdit.drag.room && sceneEdit.drag.moved ? sceneEdit.drag.sel : null;   // (an actor being dragged)
  for (const k of order) {""")
P.save()
