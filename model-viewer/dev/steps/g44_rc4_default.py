import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
# --- RC4 (the user's look) built in as a world preset, and the look a browser starts with when it has none of its own
#     saved: the first island shown takes all of it (its sky, the day-and-night clock at 10:18, sun, light, art, sea and
#     grass), the clock not kept from before. A browser that has saved looks keeps its own choice ---
RC4 = r'''{"room":{"ao":0.6,"main":1,"dither":false,"soft":0.21,"wallGrad":0.76,"wallShadows":true,"smooth":false,"relight":true,"relief":0.59,"edge":0.59,"hiK":0.18,"shine":11.5,"lampTint":0.61,"hiCol":[1,0.94,0.82]},"enh":true,"lights":true,"sky":"dayCycle","time":10.3,"playing":false,"sun":"custom","elev":56,"azim":149,"amb":0.23,"baked":0.31556967930029145,"mist":0.16394915451895065,"shadows":true,"shReach":1.6,"shFade":0.5,"shFadeA":0.5,"rain":0.26,"wet":0.26,"lampPow":1,"lampReach":4,"art":{"wetline":0.29,"wetlineH":0.33,"dusk":0.32,"duskCol":[1,0.55,0.42],"objBright":1.01,"charBright":1.09,"moon":0.26,"moonCurve":0.77,"moonMid":0.15,"on":{"gloss":true,"orig":true,"rainHaze":false,"tints":false,"lampChar":true,"rim":true,"topShineChar":true,"gao":true,"sky":true,"cgradChar":true,"cgrad":true,"wetDark":true,"wetShine":true,"topShine":true,"cshade":true,"contact":true,"shape":false,"lampGloss":true,"lampGround":true,"lamp":true,"ssao":true,"selfAO":false,"duskAuto":true,"actorWet":true,"moonNight":true,"dusk":true,"wetline":true,"moon":true,"charBright":true,"objBright":true},"origDark":0.15,"origLight":0,"rim":0.1,"rimWidth":0.41,"rimCol":[1,0.92,0.78],"cshade":0.36,"cshadeCol":[0.33725490196078434,0.4745098039215686,0.5411764705882353],"gloss":0.3,"glossSize":0.54,"contact":0.43,"sky":0.74,"shape":0.57,"cgrad":0.4,"cgradH":0.11,"cgradChar":0.23,"cgradHChar":0.09,"actorWet":0.35,"heroSelf":0.4,"gao":0.85,"gaoR":0,"objAO":0.81,"objAOSize":0.74,"selfAO":0.13,"ssao":0.94,"ssaoR":0.66,"rockAO":0.83,"treeAO":0.38,"topShine":0.47,"topShineChar":0.54,"lmist":0,"lmistH":0,"lmistGlow":0.13,"lmistCol":[0.75,0.8,0.85],"rainHaze":0.6,"lampRefl":0.54,"lampChar":0.47,"lampObj":0.23,"lampGround":0.59,"lampSelf":0.28,"lampGloss":0.5,"wetDark":0.18,"wetShine":0.35,"puddles":0.6,"bumps":0.35,"light":[1,1,1],"shade":[1,1,1],"zenith":[1,1,1],"horizon":[1,1,1],"lamp":[1,0.74,0.4]},"sea":{"refl":0.23,"sun":0.7,"sunStyle":10,"glintSize":1,"sunDither":0,"scale":0.5,"vary":0.74,"foamPx":20,"fx":31,"seaCol":[0.2,0.45,0.5],"seaTint":0.62,"bright":0.79,"dither":0,"soft":0.89,"surfDither":true,"foamCol":[0.96,0.94,0.86],"foamTint":0,"surfCol":[0.96,0.94,0.86],"surfTint":0,"shCol":[0.36,0.78,0.74],"shTint":0.15,"shLight":0.9,"shReach":2450,"shSmooth":false},"grassCol":{"hue":0,"sat":1.4000000000000001,"hueVar":0.15}}'''
P = Patch()
P.one(r"""const WORLD_PRESETS = [
  { id: 'game', name: 'As the game',""", r"""const WORLD_PRESETS = [
  { id: 'rc4', name: 'RC4', sw: ['#4f7fc4', '#9fb8c8', '#e8d8a8'], note: 'The editor\'s own look: enhanced, a little rain, the day-and-night sky at 10:18', snap: """ + RC4 + r""" },
  { id: 'game', name: 'As the game',""")
P.one(r"""try { const j = JSON.parse(localStorage.getItem('lba2.world') || 'null'); if (j) {""", r"""worldUi.fresh = (() => { try { return localStorage.getItem('lba2.world') === null; } catch { return false; } })();   // (no look saved yet: the first island takes RC4)
try { const j = JSON.parse(localStorage.getItem('lba2.world') || 'null'); if (j) {""")
P.one(r"""function worldApplyId(id) {""", r"""// a browser with no look of its own: RC4, all of it (its clock too), on the first island shown
function worldDefault() {
  worldUi.fresh = false; const k = worldUi.keepTime; worldUi.keepTime = false;
  try { worldApplyId('rc4'); } finally { worldUi.keepTime = k; saveWorld(); }
}
function worldApplyId(id) {""")
P.one(r"""  status(`${isle.name} · ${P.sections.length} sections · ${tris.toLocaleString()} ground triangles · ${placed} objects${actNote}${objNote}`);
}""", r"""  status(`${isle.name} · ${P.sections.length} sections · ${tris.toLocaleString()} ground triangles · ${placed} objects${actNote}${objNote}`);
  if (worldUi.fresh && typeof worldDefault === 'function') worldDefault();   // (a first visit: the editor's own look)
}""")
P.save()
