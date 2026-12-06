import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# a room's 3D actors: each one's picture (drawn by WebGL and read back) kept while nothing that shapes it changed, so a
# redraw (dragging one actor in a room of 44) draws only what moved
P.one("""function drawRoomActors(sc, r, rgba, w, h, pal, clut) {""", """const roomActorPics = { sc: null, map: new Map(), ids: new WeakMap(), n: 0 };   // actor → { sig, x0, y0, ww, hh, buf }
const picId = o => { if (!o) return 0; let v = roomActorPics.ids.get(o); if (!v) roomActorPics.ids.set(o, v = ++roomActorPics.n); return v; };
function drawRoomActors(sc, r, rgba, w, h, pal, clut) {
  if (roomActorPics.sc !== sc) { roomActorPics.sc = sc; roomActorPics.map.clear(); }""")
P.one("""    if (ww <= 0 || hh <= 0) continue;
    const rtA = roomLight.rtA || (roomLight.rtA = new THREE.WebGLRenderTarget(1024, 1024, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));""",
      """    if (ww <= 0 || hh <= 0) continue;
    // the main light and the sun's shadows in the model's own shading; the lamps (their light, walls, colour) on its pixels below
    let sunScale = 1;
    if (roomActorUniforms.uEnh.value && lightCfg.shadows) {
      const H = bb.max.y - bb.min.y; let seen = 0;
      for (const f of [0.2, 0.5, 0.85]) seen += roomSunSeen(roomLight.vox.image.data, [o.x, o.y + bb.min.y + H * f, o.z], enhU.uSunW.value) ? 1 : 0;
      sunScale = seen / 3;
    }
    if (roomActorUniforms.uEnh.value) sunScale *= lampCfg.main;
    const lightFn = roomActorLightFn(o, o.y + bb.min.y, bb.max.y - bb.min.y, hh, true);
    const pkey = o.hero ? 'hero' : 'a' + o.index, psig = `${picId(m)}|${picId(m.g[0])}|${picId(pal)}|${picId(clut)}|${o.beta}|${o.x},${o.y},${o.z}|${sc.alphaLight},${sc.betaLight}|${roomActorUniforms.uEnh.value}|${sunScale}|${x0},${y0},${ww},${hh}`;
    const kept = roomActorPics.map.get(pkey);
    if (kept && kept.sig === psig) {   // as last drawn
      const buf = kept.buf;
      put(k, o, x0, y0, f => { for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) { const q = ((hh - 1 - j) * ww + i) * 4; if (buf[q + 3]) f(i, j, buf[q], buf[q + 1], buf[q + 2], buf[q + 3]); } }, undefined, lightFn);
      drawn++; continue;
    }
    const rtA = roomLight.rtA || (roomLight.rtA = new THREE.WebGLRenderTarget(1024, 1024, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));""")
P.one("""    isoScene.add(grp);
    // the main light and the sun's shadows in the model's own shading; the lamps (their light, walls, colour) on its pixels below
    if (roomActorUniforms.uEnh.value && lightCfg.shadows) {
      const H = bb.max.y - bb.min.y; let seen = 0;
      for (const f of [0.2, 0.5, 0.85]) seen += roomSunSeen(roomLight.vox.image.data, [o.x, o.y + bb.min.y + H * f, o.z], enhU.uSunW.value) ? 1 : 0;
      roomActorUniforms.uSunScale.value = seen / 3;
    } else roomActorUniforms.uSunScale.value = 1;
    if (roomActorUniforms.uEnh.value) roomActorUniforms.uSunScale.value *= lampCfg.main;
    roomActorUniforms.uLampAdd.value = 0;
    const lightFn = roomActorLightFn(o, o.y + bb.min.y, bb.max.y - bb.min.y, hh, true);
    isoGL.setRenderTarget(rtA); isoGL.clear(); isoGL.render(isoScene, isoCam);
    const buf = new Uint8Array(ww * hh * 4); isoGL.readRenderTargetPixels(rtA, 0, 0, ww, hh, buf); isoGL.setRenderTarget(null);""",
      """    isoScene.add(grp);
    roomActorUniforms.uSunScale.value = sunScale; roomActorUniforms.uLampAdd.value = 0;
    isoGL.setRenderTarget(rtA); isoGL.clear(); isoGL.render(isoScene, isoCam);
    const buf = new Uint8Array(ww * hh * 4); isoGL.readRenderTargetPixels(rtA, 0, 0, ww, hh, buf); isoGL.setRenderTarget(null);
    roomActorPics.map.set(pkey, { sig: psig, buf });""")
P.save()
