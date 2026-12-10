import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
# --- Play indoors (js/play-room.js, new): the Play button in rooms; the room draws the playing Twinsen in his pose (the hero
#     entry of drawRoomActors and roomCasters), redrawn as for a drag (only where he was and is lit again); the frame, the
#     stop, the keys (no island-only ones: the RC plane, aim, camera, the Sendell light, the hand light, magic), talking and
#     the floor's footsteps go the room's way; the island's Play goes indoors through a door zone. Room animations keep their
#     time across redraws (each frame of Play is one) and show their frame as soon as the room is drawn ---
o = open('G:/LBA2RT GIT/tools/model-viewer/src/order.txt', encoding='utf-8', newline='').read()
if 'js/play-room.js' not in o:
    nl = '\r\n' if '\r\n' in o else '\n'
    assert 'js/room-anim.js' + nl in o
    o = o.replace('js/room-anim.js' + nl, 'js/room-anim.js' + nl + 'js/play-room.js' + nl)
    open('G:/LBA2RT GIT/tools/model-viewer/src/order.txt', 'w', encoding='utf-8', newline='').write(o)
P = Patch()
# the Play button: rooms too
P.one(r"""<button class="tog only-isle" id="playBtn" hidden title="Play: walk Twinsen around this island from where you look (Esc comes back)">▶ Play</button>""",
      r"""<button class="tog only-place" id="playBtn" hidden title="Play: walk Twinsen around this island from where you look, or through this room from where its scene starts him (Esc comes back)">▶ Play</button>""")
P.one(r"""opt('playBtn').addEventListener('click', e => { if (play.on) playStop(); else playStart(e.shiftKey); });""",
      r"""opt('playBtn').addEventListener('click', e => { if (play.on) playStop(); else if (state.mode === 'room') roomPlayStart(); else playStart(e.shiftKey); });""")
# the frame and the stop
P.one(r"""function playFrame(now) {
  if (!play.on) return;""", r"""function playFrame(now) {
  if (!play.on) return;
  if (play.room) { roomPlayFrame(now); return; }   // (indoors: play-room.js)""")
P.one(r"""function playStop() {
  voiceStop();
  if (!play.on) return;""", r"""function playStop() {
  voiceStop();
  if (!play.on) return;
  if (play.room) { roomPlayStop(); return; }   // (indoors)""")
# the keys: island-only ones do nothing indoors; E talks the room's way
P.one(r"""  if (k === 'r' && !play.dialog) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { if (rc.on) rcStop(); else rcStart(); } return; }""",
      r"""  if (play.room && ['r', 'q', 'c', 'enter', 'backspace', 'g', 't', 'alt', '[', ']'].includes(k)) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // (island-only keys)
  if (k === 'r' && !play.dialog) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { if (rc.on) rcStop(); else rcStart(); } return; }""")
P.one(r"""  if (k === 'e' || k === 'f') { if (!e.repeat) playTalk(); return; }""", r"""  if (k === 'e' || k === 'f') { if (!e.repeat) { if (play.room) roomPlayTalk(); else playTalk(); } return; }""")
# his steps indoors (the brick's code + 60 / + 75), and no Magic Ball thrown in a room
P.one(r"""    if (c.t === 9) { magicThrow(c); continue; }""", r"""    if (c.t === 9) { if (!play.room) magicThrow(c); continue; }""")
P.one(r"""    if (c.t === 15 || c.t === 16) { const s = footSound(); if (s) sfxPlay(s + (c.t === 15 ? 30 : 45), { rate: sfxRate(0x1000, 1000), vol: 100 }); }""",
      r"""    if (c.t === 15 || c.t === 16) { const s = play.room ? roomFootSound() : footSound(); if (s) sfxPlay(s + (c.t === 15 ? (play.room ? 60 : 30) : (play.room ? 75 : 45)), { rate: sfxRate(0x1000, 1000), vol: 100 }); }""")
# the room draws him where he is, in his pose
P.one(r"""  try { list = tlRoomList(sc, list); } catch { }   // a story timeline step: who's there, and where""",
      r"""  try { list = tlRoomList(sc, list); } catch { }   // a story timeline step: who's there, and where
  if (play.on && play.room && rp.model && list[0] && list[0].hero) list[0] = { ...list[0], x: Math.round(play.x), y: Math.round(play.y), z: Math.round(play.z), beta: Math.round(play.beta) & 4095, play: true };   // (playing: where he is)""")
P.one(r"""    const m = actorModel(o);
    if (!m || (o.body === 255 && !o.hero)) { placed.push({ k, o, px, py, marker: true, hidden: !!m }); markers++; continue; }   // (no body: drawn as nothing)""",
      r"""    const m = o.play ? rp.model : actorModel(o);   // (playing: his pose this frame)
    if (!m || (o.body === 255 && !o.hero)) { placed.push({ k, o, px, py, marker: true, hidden: !!m }); markers++; continue; }   // (no body: drawn as nothing)""")
P.one(r"""  for (const o of [{ ...HERO, x: sc.hero.x, y: sc.hero.y, z: sc.hero.z, flags: 0 }, ...sc.actors]) {
    if ((o.flags & (SPRITE_3D | OBJ_INVISIBLE | (1 << 12))) || o.body === 255) continue;
    const m = actorModel(o); if (!m) continue;""", r"""  const hero = play.on && play.room && rp.model ? { ...HERO, x: play.x, y: play.y, z: play.z, flags: 0, play: true } : { ...HERO, x: sc.hero.x, y: sc.hero.y, z: sc.hero.z, flags: 0 };
  for (const o of [hero, ...sc.actors]) {
    if ((o.flags & (SPRITE_3D | OBJ_INVISIBLE | (1 << 12))) || o.body === 255) continue;
    const m = o.play ? rp.model : actorModel(o); if (!m) continue;""")
# lit again only where he was and is, as for a drag
P.one(r"""  const drag = !!(sceneEdit.drag && sceneEdit.drag.room && sceneEdit.drag.moved), lkey""", r"""  const drag = !!(sceneEdit.drag && sceneEdit.drag.room && sceneEdit.drag.moved) || !!(play.on && play.room), lkey""")
# no status line and info panel each frame of Play; the room's clicks don't edit while playing (dragging the view still moves it)
P.one(r"""  showRoomInfo();
  const scenes = bkg.scenesOf.get(grid.n) || [];""", r"""  if (play.on && play.room) return;   // (playing: no status each frame)
  showRoomInfo();
  const scenes = bkg.scenesOf.get(grid.n) || [];""")
P.one(r"""isoCanvas.addEventListener('pointerdown', e => { if (roomEdit.tool === 'actors' && sceneRoomDown(e)) return; if (roomEdit.tool === 'zones' && zoneRoomDown(e)) return;""",
      r"""isoCanvas.addEventListener('pointerdown', e => { if (!(play.on && play.room) && roomEdit.tool === 'actors' && sceneRoomDown(e)) return; if (!(play.on && play.room) && roomEdit.tool === 'zones' && zoneRoomDown(e)) return;""")
P.one(r"""  const d = isoDrag; isoDrag = null; if (!d || d.moved || !isoView.render) return;""", r"""  const d = isoDrag; isoDrag = null; if (!d || d.moved || !isoView.render || (play.on && play.room)) return;""")
# the island's Play: a door zone into a house takes him in (only while he walks into it when it tests the brick)
P.one(r"""  play.x = x; play.y = y; play.z = z;
  heroPlace(); { const pose = poseBody(play.H.body, heroMotionGroups(dt / 1000)); heroPose(play.H, pose); play.poseP = pose.P; }""",
      r"""  play.pushing = !!(up && (v.x || v.z) && Math.hypot(x - play.x, z - play.z) < Math.hypot(v.x, v.z) * 0.5);   // (walking into what is in front)
  play.x = x; play.y = y; play.z = z;
  if (state.bkg && isleZoneChange()) return;   // (a door into a house: indoors)
  heroPlace(); { const pose = poseBody(play.H.body, heroMotionGroups(dt / 1000)); heroPose(play.H, pose); play.poseP = pose.P; }""")
# room animations: their time kept across redraws, and their frame shown when the room is drawn (not a frame later)
P.one(r"""const roomAnim = { list: [], last: 0, on: true, timer: 0 };""", r"""const roomAnim = { list: [], last: 0, on: true, timer: 0, t0: new Map() };   // t0: when each one started (room:actor), kept across redraws""")
P.one(r"""    A.R = R; A.pal = pal; A.out = new ImageData(bw, bh); A.cur = 0; A.t0 = performance.now(); A.ranks = isoView.actors.rank; A.img = keep.img;
    roomAnim.list.push(A);""", r"""    const tk = `${isoView.room.n}:${A.o.index}`; if (!roomAnim.t0.has(tk)) roomAnim.t0.set(tk, performance.now());
    A.R = R; A.pal = pal; A.out = new ImageData(bw, bh); A.cur = 0; A.t0 = roomAnim.t0.get(tk); A.ranks = isoView.actors.rank; A.img = keep.img;
    roomAnim.list.push(A);
    const n = Math.floor((performance.now() - A.t0) * A.an.fps / 1000) % A.an.frames.length; if (n) roomAnimPut(A, n);   // (its frame now)""")
P.one(r"""  paintIso(); profMark('paint');
  roomAnimAfterDraw();""", r"""  roomAnimAfterDraw();   // (the animations' frames now, before it is shown)
  paintIso(); profMark('paint');""")
# the island's frame stops there once he has gone indoors (the rest of it is the island's)
P.one(r"""  playStep(dt); if (rc.on) rcFrame(dt / 1000); magicFrame(dt, now);""", r"""  playStep(dt); if (!play.on || play.room) return;   // (gone indoors: the room's Play from the next frame)
  if (rc.on) rcFrame(dt / 1000); magicFrame(dt, now);""")
P.save()
