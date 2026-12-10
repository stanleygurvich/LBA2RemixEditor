import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
# --- the game's effects (js/effects.js, new): flows (RESS 45), pofs (46) and impacts (47) played in Play and from the
#     script panel. Play: the Magic Ball's burst (flow 0) where it strikes, ends or is called back (with the explosion
#     sound where the game plays it); animations' F_FLOW_3D / F_IMPACT_3D for him (heroActions) and for the place's
#     characters and unseen emitters (their own clocks). The script panel: IMPACT_OBJ / IMPACT_POINT lines get a link that
#     plays the impact where it happens. Rooms draw them over the picture (paintIso), islands in the scene. items.js:
#     objfixDraw can turn the model and leave the background clear (a room's flying pieces). sfxPlay plays outside Play
#     when asked (any: the script panel's impacts) ---
o = open('G:/LBA2RT GIT/tools/model-viewer/src/order.txt', encoding='utf-8', newline='').read()
if 'js/effects.js' not in o:
    nl = '\r\n' if '\r\n' in o else '\n'
    assert 'js/play-items.js' + nl in o
    o = o.replace('js/play-items.js' + nl, 'js/play-items.js' + nl + 'js/effects.js' + nl)
    open('G:/LBA2RT GIT/tools/model-viewer/src/order.txt', 'w', encoding='utf-8', newline='').write(o)
P = Patch()
# items.js: a model turned about its x axis, on a clear background (its size and middle kept on the canvas)
P.one(r"""function objfixDraw(m, W, azDeg, elDeg) {""", r"""function objfixDraw(m, W, azDeg, elDeg, o = {}) {   // (o.spin: turned that many degrees about its x axis; o.clear: no background)""")
P.one(r"""      enhU.uEnh.value = 0; enhU.uAtmo.value = 0; renderer.setClearColor(new THREE.Color().setRGB(35 / 255, 39 / 255, 47 / 255, THREE.LinearSRGBColorSpace), 1);
      const buf = new Uint8Array(W * W * 4); sc.add(g); renderer.setRenderTarget(rt);""", r"""      enhU.uEnh.value = 0; enhU.uAtmo.value = 0; renderer.setClearColor(new THREE.Color().setRGB(35 / 255, 39 / 255, 47 / 255, THREE.LinearSRGBColorSpace), o.clear ? 0 : 1);
      const piv = new THREE.Group(); piv.position.copy(c); piv.rotation.x = THREE.MathUtils.degToRad(o.spin || 0); g.position.set(-c.x, -c.y, -c.z); piv.add(g);
      const buf = new Uint8Array(W * W * 4); sc.add(piv); renderer.setRenderTarget(rt);""")
P.one(r"""      for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
      cx.putImageData(img, 0, 0); out = cv;""", r"""      if (!o.clear) for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
      cx.putImageData(img, 0, 0); out = cv; cv.r = r; cv.c = c;""")
# motion.js: sounds outside Play when asked; the animations' flows and impacts read and fired
P.one(r"""  if (!play.on || sfx.muted || n < 0 || !state.samples || !sfxInit()) return null;
  const b = await sfxBuf(n); if (!b || !play.on) return null;""", r"""  if ((!play.on && !o.any) || sfx.muted || n < 0 || !state.samples || !sfxInit()) return null;
  const b = await sfxBuf(n); if (!b || (!play.on && !o.any)) return null;""")
P.one(r"""            else if (t === 39) acts.push({ t, fr, s: dv.getInt16(v, true), decal: dv.getInt16(v + 2, true), vol: data[v + 4], freq: dv.getInt16(v + 5, true) });""",
      r"""            else if (t === 39) acts.push({ t, fr, s: dv.getInt16(v, true), decal: dv.getInt16(v + 2, true), vol: data[v + 4], freq: dv.getInt16(v + 5, true) });
            else if (t === 26) acts.push({ t, fr, x: dv.getInt16(v, true), y: dv.getInt16(v + 2, true), z: dv.getInt16(v + 4, true), flow: data[v + 6] });   // F_FLOW_3D: a flow from a point
            else if (t === 40) acts.push({ t, fr, x: dv.getInt16(v, true), y: dv.getInt16(v + 2, true), z: dv.getInt16(v + 4, true), imp: dv.getInt16(v + 6, true) });   // F_IMPACT_3D: an impact there""")
P.one(r"""    if (!state.samples) continue;
    if (c.t === 29) {""", r"""    if (c.t === 26 || c.t === 40) { fxAnimAct(c, play.x, play.y, play.z, play.beta); continue; }   // (effects.js)
    if (!state.samples) continue;
    if (c.t === 29) {""")
# magic-ball.js: the burst where it strikes someone, where its last bounce ends, when called back or lost
P.one(r"""  if (play.mball) { if (play.mball.state === 'fly') magicBack(); return; }   // out: it comes back""",
      r"""  if (play.mball) { if (play.mball.state === 'fly') { fxBallBurst(play.mball.p, play.mball.v, true); magicBack(); } return; }   // out: it comes back (MAGIC_BALL_RAPPELEE: BACK_EXPLO, BACK_SOUND)""")
P.one(r"""magicWispBurst(m.p.clone(), 1, false); actorHit(""", r"""magicWispBurst(m.p.clone(), 1, false); fxBallBurst(m.p, m.v, false); actorHit(""")
P.one(r"""      else if (m.count-- <= 0) magicBack();   // the fifth contact""", r"""      else if (m.count-- <= 0) { fxBallBurst(m.p, m.v, true); magicBack(); }   // the fifth contact (BACK_SOUND, BACK_EXPLO)""")
P.one(r"""      if (now - m.t0 > 6000 || p.distanceTo(hero) > 40000) magicBack();""", r"""      if (now - m.t0 > 6000 || p.distanceTo(hero) > 40000) { fxBallBurst(m.p, m.v, true); magicBack(); }""")
# every frame: the effects' clock and drawing; rooms draw them over the picture
P.one(r"""  if (typeof playFrame === 'function') playFrame(now);""", r"""  if (typeof playFrame === 'function') playFrame(now);
  if (typeof fxTick === 'function') fxTick(now);   // (the game's effects)""")
P.one(r"""  if (typeof piPaintRoom === 'function') piPaintRoom();   // (playing: the bonuses)""", r"""  if (typeof piPaintRoom === 'function') piPaintRoom();   // (playing: the bonuses)
  if (typeof fxPaintRoom === 'function') fxPaintRoom();   // (the game's effects)""")
# Play: the place's emitters at the start (an island's; a room's on entering its scene), none after
P.one(r"""  sfxInit();   // the click on Play lets the page make sound
  piStats(); piHud();""", r"""  sfxInit();   // the click on Play lets the page make sound
  piStats(); piHud(); fxPlayStart();""")
P.one(r"""  soundsStop(); playActorsStop(); starsClear();""", r"""  soundsStop(); playActorsStop(); starsClear(); fxClear();""")
P.one(r"""function rpEnterScene(sc) { if (play.scene !== sc) { play.scene = sc; ambienceStart(sc); musicFor(sc); } }""",
      r"""function rpEnterScene(sc) { if (play.scene !== sc) { play.scene = sc; ambienceStart(sc); musicFor(sc); fxPlayStart(); } }""")
P.one(r"""  if (quiet) piLeavePlace(); else piReset();   // (out of doors: his counters go with him)""", r"""  if (quiet) piLeavePlace(); else piReset();   // (out of doors: his counters go with him)
  fxClear();""")
# the script panel: an impact line's link plays it
P.one(r"""        case 'u': out.push(i.name.startsWith('ANIM') && ANIM_SLOTS[g.v] ? `${num(g.v)} <span class="cmt">(${ANIM_SLOTS[g.v]})</span>` : num(g.v)); break;""",
      r"""        case 'u': out.push(i.name.startsWith('ANIM') && ANIM_SLOTS[g.v] ? `${num(g.v)} <span class="cmt">(${ANIM_SLOTS[g.v]})</span>`
          : i.name === 'IMPACT_OBJ' || i.name === 'IMPACT_POINT' ? `<a class="ref" data-impact="${i.at}" title="${esc(fxImpactText(g.v) || `impact ${g.v}`)}. Click: play it where it happens">impact ${g.v} ▶</a>` : num(g.v)); break;""")
P.one(r"""  else if (d.pcx !== undefined) showPicture(+d.pcx, !!d.slate);""", r"""  else if (d.pcx !== undefined) showPicture(+d.pcx, !!d.slate);
  else if (d.impact !== undefined) { const sc = scriptView.scene, a = sc && sceneScripts(sc)[scriptView.actor], ins = a && a.readLife && a.readLife.ins.find(x => x.at === +d.impact); if (ins) fxPreview(sc, scriptView.actor, ins); }""")
P.one(r"""piSearch, piFrame, piThrow, piMomentKey, objfixDraw, brickBake""", r"""piSearch, piFrame, piThrow, piMomentKey, objfixDraw, fx, fxData, fxImpact, fxFlow, fxTick, fxPreview, fxBallBurst, fxPlayStart, fxImpactText, fxClear, fxAnimAct, fxPaintRoom, brickBake""")
P.save()
