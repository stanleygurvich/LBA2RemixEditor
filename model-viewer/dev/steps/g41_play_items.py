import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
# --- items and bonuses in Play (js/play-items.js, new): his counters shown top left; Space in normal behaviour searches
#     (an item's actor beside him: the found moment; a bonus zone he stands in: its bonus); bonuses fly, land, flash and are
#     taken, on islands as sprites in the scene and in rooms drawn over the picture; island actors with bonuses drop them
#     when they die; a found item's actor is gone from the room (not drawn, no shadow); his counters go with him room to
#     island and back. items.js draws an item model at any angle (objfixDraw) for the found moment's turning model ---
o = open('G:/LBA2RT GIT/tools/model-viewer/src/order.txt', encoding='utf-8', newline='').read()
if 'js/play-items.js' not in o:
    nl = '\r\n' if '\r\n' in o else '\n'
    assert 'js/play-room.js' + nl in o
    o = o.replace('js/play-room.js' + nl, 'js/play-room.js' + nl + 'js/play-items.js' + nl)
    open('G:/LBA2RT GIT/tools/model-viewer/src/order.txt', 'w', encoding='utf-8', newline='').write(o)
P = Patch()
# items.js: a model drawn at any angle (the found moment turns it)
P.one(r"""function objfixThumbMake(m) {
  if (objfixThumbs.has(m)) return objfixThumbs.get(m);
  const body = objfixBody(m); let url = '';
  if (body && state.page && state.palette) {
    const W = 80, rt = mThumbs.rt || (mThumbs.rt = new THREE.WebGLRenderTarget(W, W)), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 1, 400000);""",
      r"""function objfixThumbMake(m) {
  if (objfixThumbs.has(m)) return objfixThumbs.get(m);
  const cv = objfixDraw(m, 80, 28, 21), url = cv ? cv.toDataURL() : '';
  objfixThumbs.set(m, url); return url;
}
// an item model drawn W x W, seen from azimuth az and elevation el (degrees), on the panel's colour: a canvas, or null
const objfixRT = { rt: null, w: 0 };
function objfixDraw(m, W, azDeg, elDeg) {
  const body = objfixBody(m); let out = null;
  if (body && state.page && state.palette) {
    if (!objfixRT.rt || objfixRT.w !== W) { if (objfixRT.rt) objfixRT.rt.dispose(); objfixRT.rt = new THREE.WebGLRenderTarget(W, W); objfixRT.w = W; }
    const rt = objfixRT.rt, sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 1, 400000);""")
P.one(r"""      const el = THREE.MathUtils.degToRad(21), az = THREE.MathUtils.degToRad(28);""", r"""      const el = THREE.MathUtils.degToRad(elDeg), az = THREE.MathUtils.degToRad(azDeg);""")
P.one(r"""      cx.putImageData(img, 0, 0); url = cv.toDataURL();
    } catch { url = ''; }""", r"""      cx.putImageData(img, 0, 0); out = cv;
    } catch { out = null; }""")
P.one(r"""      g.traverse(o => { if (o.geometry && o.geometry !== unitSphere && !(o.geometry.userData && o.geometry.userData.extra)) o.geometry.dispose(); });
    }
  }
  objfixThumbs.set(m, url); return url;
}""", r"""      g.traverse(o => { if (o.geometry && o.geometry !== unitSphere && !(o.geometry.userData && o.geometry.userData.extra)) o.geometry.dispose(); });
    }
  }
  return out;
}""")
# the counters and the found box
P.one(r"""<div id="playDialog" hidden>""", r"""<div id="playStats" hidden></div><div id="playFound" hidden><canvas id="pfModel" width="150" height="150"></canvas><div class="pf-txt"><div id="pfName"></div><div id="pfText"></div></div><span class="pd-more">▼</span></div><div id="playDialog" hidden>""")
P.one(r"""  #playDialog[hidden] { display: none; }""", r"""  #playDialog[hidden] { display: none; }
  #playStats { position: absolute; left: 14px; top: 56px; z-index: 6; background: rgba(14,16,20,.72); border: 1px solid #3a3018; border-radius: 8px; padding: 6px 8px; min-width: 170px; pointer-events: none; }
  #playStats[hidden] { display: none; }
  #playStats .ps-bar { height: 8px; background: #2a1414; border: 1px solid #000; border-radius: 3px; margin-bottom: 4px; overflow: hidden; }
  #playStats .ps-bar i { display: block; height: 100%; background: linear-gradient(180deg, #ff6a5a, #b41e16); }
  #playStats .ps-magic { background: #141a2a; } #playStats .ps-magic i { background: linear-gradient(180deg, #7ab8ff, #1e4fb4); }
  #playStats .ps-row { display: flex; align-items: center; gap: 4px; font: 600 13px/1 Georgia, serif; color: #fff6dc; text-shadow: 0 1px 2px #000; }
  #playStats .ps-row img { width: 18px; height: 18px; image-rendering: pixelated; object-fit: contain; }
  #playStats .ps-row b { margin-right: 6px; }
  #playFound { position: absolute; left: 50%; bottom: 28px; transform: translateX(-50%); width: min(720px, calc(100% - 40px)); z-index: 7; display: flex; gap: 14px; align-items: center;
    background: linear-gradient(180deg, rgba(14,24,52,.94), rgba(6,12,30,.96)); border: 2px solid #c9b47a; border-radius: 10px; box-shadow: 0 0 0 1px #3a3018, 0 8px 24px rgba(0,0,0,.5); padding: 10px 18px 12px 10px; pointer-events: none; }
  #playFound[hidden] { display: none; }
  #playFound canvas { width: 120px; height: 120px; flex: none; border-radius: 6px; }
  #playFound .pf-txt { color: #fff6dc; font: 17px/1.45 Georgia, 'Times New Roman', serif; text-shadow: 0 1px 2px #000; white-space: pre-wrap; }
  #playFound #pfName { font-weight: bold; color: #ffd98a; margin-bottom: 4px; }
  #playFound .pd-more { position: absolute; right: 12px; bottom: 6px; font-size: 12px; color: #c9b47a; opacity: 0; }
  #playFound.done .pd-more { opacity: 1; animation: pdBlink 1s steps(2) infinite; }""")
# keys: the found moment takes Space, E and Enter; Esc closes it
P.one(r"""  if (k === 'escape') { e.preventDefault(); e.stopImmediatePropagation(); if (rc.on) rcStop(); else if (play.dialog) { play.dialog = null; dialogShow(); } else playStop(); return; }""",
      r"""  if (k === 'escape') { e.preventDefault(); e.stopImmediatePropagation(); if (rc.on) rcStop(); else if (pi.moment) { while (piMomentKey() && pi.moment) { } } else if (play.dialog) { play.dialog = null; dialogShow(); } else playStop(); return; }""")
P.one(r"""  if (play.dialog && (k === ' ' || k === 'e' || k === 'enter' || k === 'f')) { if (!e.repeat) dialogNext(); return; }""",
      r"""  if (pi.moment && (k === ' ' || k === 'e' || k === 'enter' || k === 'f')) { if (!e.repeat) piMomentKey(); return; }   // (the found moment)
  if (play.dialog && (k === ' ' || k === 'e' || k === 'enter' || k === 'f')) { if (!e.repeat) dialogNext(); return; }""")
P.one(r"""function dialogFrame(now) {
  const D = play.dialog; if (!D) return;""", r"""function dialogFrame(now) {
  const D = play.dialog; if (!D || D.found) return;   // (the found moment draws its own box)""")
# Space in normal behaviour searches: an item beside him, a bonus zone he stands in (the island's and the room's Play)
P.one(r"""    if (play.wantAct && !talking) {   // Space: the behaviour's action (FICHE: normal searches, sporty jumps, aggressive fights, discreet hides)""",
      r"""    if (play.wantAct && !talking) {   // Space: the behaviour's action (FICHE: normal searches, sporty jumps, aggressive fights, discreet hides)
      if (play.beh === 0) piSearch();   // (searching: an item, a bonus zone)""")
P.one(r"""    if (play.wantAct && !talking) { const g = play.beh === 1 ? GEN.jump""", r"""    if (play.wantAct && !talking) { if (play.beh === 0) piSearch(); const g = play.beh === 1 ? GEN.jump""")
# each frame: the bonuses
P.one(r"""  playStep(dt); if (!play.on || play.room) return;   // (gone indoors: the room's Play from the next frame)""",
      r"""  playStep(dt); if (!play.on || play.room) return;   // (gone indoors: the room's Play from the next frame)
  piFrame(dt); piIsleMeshes();   // (the bonuses, the found moment)""")
P.one(r"""  rpDoors();
  ambienceFrame(now); dialogFrame(now);""", r"""  rpDoors(); piFrame(dt);
  ambienceFrame(now); dialogFrame(now);""")
P.one(r"""  if (typeof paintGemGlow === 'function') paintGemGlow();
  const [bx0, by0] = isoView.render.box, S = isoView.scale;""", r"""  if (typeof paintGemGlow === 'function') paintGemGlow();
  if (typeof piPaintRoom === 'function') piPaintRoom();   // (playing: the bonuses)
  const [bx0, by0] = isoView.render.box, S = isoView.scale;""")
# his counters: shown when Play starts, gone when it stops (kept from place to place)
P.one(r"""  sfxInit();   // the click on Play lets the page make sound""", r"""  sfxInit();   // the click on Play lets the page make sound
  piStats(); piHud();""")
P.one(r"""  sfxInit();
  rpFrameModel(0); drawRoom(false); rpCenter(true);""", r"""  sfxInit(); piStats(); piHud();
  rpFrameModel(0); drawRoom(false); rpCenter(true);""")
P.one(r"""  soundsStop(); playActorsStop(); starsClear();""", r"""  soundsStop(); playActorsStop(); starsClear();
  if (pi.keepOnStop) { pi.keepOnStop = false; piLeavePlace(); } else { piReset(); }   // (to a room: his counters go with him)""")
P.one(r"""  play.on = false; play.room = false; playKeys.clear(); play.dialog = null; dialogShow(); soundsStop();""",
      r"""  play.on = false; play.room = false; playKeys.clear(); play.dialog = null; dialogShow(); soundsStop();
  if (quiet) piLeavePlace(); else piReset();   // (out of doors: his counters go with him)""")
P.one(r"""  const sc2 = state.scenes[q.num], a = zoneArrival(q, lx, play.y, lz, play.beta), beh = play.behWant;
  playStop();""", r"""  const sc2 = state.scenes[q.num], a = zoneArrival(q, lx, play.y, lz, play.beta), beh = play.behWant;
  pi.keepOnStop = true; const stats = play.stats; playStop(); play.stats = stats;""")
P.one(r"""    rpObstacles(sc2); rpEnterScene(sc2); fitRoom(); rpFrameModel(0); drawRoom(false); rpCenter(true); paintIso();""",
      r"""    piLeavePlace(); rpObstacles(sc2); rpEnterScene(sc2); fitRoom(); rpFrameModel(0); drawRoom(false); rpCenter(true); paintIso();""")
# an island actor with bonuses drops them when it dies
P.one(r"""function actorDie(A, dir) {
  A.dead = true; A.life = 0;""", r"""function actorDie(A, dir) {
  A.dead = true; A.life = 0; piActorDied(A);   // (its bonuses)""")
# a found item's actor is gone from the room: not drawn (models and sprites), no shadow
P.one(r"""    if ((o.flags & OBJ_INVISIBLE) && !o.hero) { placed.push({ k, o, px, py, marker: true, hidden: true }); markers++; continue; }   // (not there at the start)""",
      r"""    if (piGoneActor(sc, o)) continue;   // (playing: an item he took)
    if ((o.flags & OBJ_INVISIBLE) && !o.hero) { placed.push({ k, o, px, py, marker: true, hidden: true }); markers++; continue; }   // (not there at the start)""")
P.one(r"""    const o = list[k]; if (!(o.flags & SPRITE_3D) || (o.flags & OBJ_INVISIBLE)) continue;""", r"""    const o = list[k]; if (!(o.flags & SPRITE_3D) || (o.flags & OBJ_INVISIBLE) || piGoneActor(sc, o)) continue;""")
P.one(r"""    if ((o.flags & (SPRITE_3D | OBJ_INVISIBLE | (1 << 12))) || o.body === 255) continue;
    const m = o.play ? rp.model : actorModel(o); if (!m) continue;""", r"""    if ((o.flags & (SPRITE_3D | OBJ_INVISIBLE | (1 << 12))) || o.body === 255 || piGoneActor(sc, o)) continue;
    const m = o.play ? rp.model : actorModel(o); if (!m) continue;""")
P.one(r"""roomPlayStop, rpFloor, playFrame, isleZoneChange, brickBake""", r"""roomPlayStop, rpFloor, playFrame, isleZoneChange, pi, piSearch, piFrame, piThrow, piMomentKey, objfixDraw, brickBake""")
P.save()
