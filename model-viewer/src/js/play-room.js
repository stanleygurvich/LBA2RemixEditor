/* --- Play indoors: Twinsen walks through a room, as the game plays it ---
   He is the island Play's Twinsen (FILE3D record = behaviour, his animations and the root steps they carry, the same
   keys), drawn into the room's picture as the editor draws a character there (the room's palette and shading, its light,
   lamps and shadows), the room drawn again only where he was and is, each frame (as when an actor is dragged).
   - The room holds him, from its cells (the game's brick collision as near as the cells say): a cell's shape (full, a
     ramp, a ramp split along a diagonal: ReajustPos) is solid up to its height there; he walks up ramps, steps up to 160,
     a higher one stops him; with nothing under him he falls (2560/s). Invisible bricks hold him too (they are in the grid).
   - The people there stop him (a cylinder each, from their model's box), and the sprites by their own box (RESS ZV).
   - Doors (sprite actors clipped to their frame, SPRITE_CLIP, opened by their track's OPEN): open when he comes near, shut
     when he is away (the game opens them from its scripts: Play runs none).
   - Scene-change zones that are on when the scene starts (Info7) take him on (GereZoneChangeCube, OBJECT.CPP:6941):
     new X = Info0 + LongRotate(x - X0, z - Z0, -Info3 quarter turns) (X' = X cos + Z sin, Z' = Z cos - X sin), Z from
     Info2 likewise, Y = y - Y0 + Info1, his facing turned as much. A zone with Info5's test-brick bit waits until he walks
     into what is in front. Into another room: it opens and he walks on; out of doors: the island opens and Play goes on
     there (and the island's door zones bring him in again).
   - His steps: the brick under his feet, its code's low four bits, + 60 (left foot) or + 75 (right) (FICHE.CPP).
   - E talks to whoever is in front of him (the texts their life script names) or reads the sign zone he stands at.
   - The view follows him, still while he stays near its middle.
   Esc comes back to editing, as you left it. */
const RP_STEP = 160;
const rp = { model: null, lib: null, obstacles: [], doors: [], keep: null, pushing: false, lastDraw: 0, drawMs: 0, at: null, zoneLock: false };   // zoneLock: arrived in a change zone: none counts till he is out of them
const rpShape = (X, Y, Z) => cellShape(isoView.room, rp.lib, X, Y, Z);
const rpTop = (s, Y, u, w) => (Y + (s >= 2 && s <= 13 ? roomShapeH(s, u, w) : 1)) * 256;
// what holds him up at x, z with his feet at y: the highest top at or below a step over his feet (the room's floor: 0)
function rpFloor(x, y, z) {
  const X = Math.floor(x / 512), Z = Math.floor(z / 512); if (X < 0 || Z < 0 || X >= 64 || Z >= 64) return -1e9;
  const u = x / 512 - X, w = z / 512 - Z;
  for (let Y = Math.min(CUBE_Y - 1, Math.floor((y + RP_STEP) / 256)); Y >= 0; Y--) {
    const s = rpShape(X, Y, Z); if (!s) continue;
    const t = rpTop(s, Y, u, w); if (t <= y + RP_STEP + 0.5) return t;
  }
  return 0;
}
// something solid at a point from a step over his feet up to his head (out of the room counts)
function rpSolidAt(x, y, z, h) {
  const X = Math.floor(x / 512), Z = Math.floor(z / 512); if (X < 0 || Z < 0 || X >= 64 || Z >= 64) return true;
  const u = x / 512 - X, w = z / 512 - Z;
  for (let Y = Math.max(0, Math.floor((y + RP_STEP) / 256)); Y <= Math.min(CUBE_Y - 1, Math.floor((y + h) / 256)); Y++) {
    const s = rpShape(X, Y, Z); if (s && rpTop(s, Y, u, w) > y + RP_STEP + 0.5) return true;
  }
  return false;
}
const rpR = () => Math.min(play.H.r, 220);
function rpBlocked(nx, y, nz) {
  const r = rpR(), h = play.H.h;
  if (rpSolidAt(nx, y, nz, h)) return true;
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (rpSolidAt(nx + Math.cos(a) * r, y, nz + Math.sin(a) * r, h)) return true; }
  return false;
}
// a move by (dx, dz): people and sprites (walking away from one is always fine), then the room
function rpTryMove(x, y, z, dx, dz) {
  const nx = x + dx, nz = z + dz, r = rpR(), h = play.H.h;
  for (const A of rp.obstacles) {
    if (A.door && isoView.doorsOpen.has(A.door)) continue;   // (an open door)
    if (y + h <= A.y0 || y >= A.y1) continue;
    if (A.r) { const rr = (r + A.r) ** 2, d1 = (nx - A.x) ** 2 + (nz - A.z) ** 2; if (d1 < rr && d1 < (x - A.x) ** 2 + (z - A.z) ** 2) return null; continue; }
    const B = A.b, inNew = nx + r > B[0] && nx - r < B[1] && nz + r > B[2] && nz - r < B[3], inOld = x + r > B[0] && x - r < B[1] && z + r > B[2] && z - r < B[3];
    if (inNew && !inOld) return null;
  }
  return rpBlocked(nx, y, nz) ? null : { x: nx, z: nz };
}
// the room's people and sprites as he bumps into them, and its doors
function rpObstacles(sc) {
  rp.obstacles = []; rp.doors = [];
  for (const o of sc ? sc.actors : []) {
    if ((o.flags & OBJ_INVISIBLE) || o.body === 255 && !(o.flags & SPRITE_3D)) continue;
    if (o.flags & SPRITE_3D) {
      const spr = actorPicture(o), b = spr && spr.box; if (!b) continue;
      const door = (o.flags & SPRITE_CLIP) && trackDoor(o) ? o.index : 0;
      rp.obstacles.push({ b: [o.x + b[0], o.x + b[1], o.z + b[4], o.z + b[5]], y0: o.y + b[2], y1: o.y + Math.max(b[3], 1), door });
      if (door) rp.doors.push({ o, cx: o.x + (b[0] + b[1]) / 2, cz: o.z + (b[4] + b[5]) / 2 });
      continue;
    }
    const m = actorModel(o); if (!m) continue;
    const bb = modelBox(m);
    rp.obstacles.push({ x: o.x, z: o.z, r: Math.max(80, Math.min(450, ((bb.max.x - bb.min.x) + (bb.max.z - bb.min.z)) / 4)), y0: o.y + bb.min.y, y1: o.y + Math.max(bb.max.y, 300) });
  }
}
// doors: open while he is near (1200), shut again once he is well away (1800)
function rpDoors() {
  let ch = false;
  for (const D of rp.doors) {
    const d = Math.hypot(play.x - D.cx, play.z - D.cz), open = isoView.doorsOpen.has(D.o.index);
    if (!open && d < 1200 && Math.abs(play.y - D.o.y) < 1500) { isoView.doorsOpen.add(D.o.index); ch = true; }
    else if (open && d > 1800) { isoView.doorsOpen.delete(D.o.index); ch = true; }
  }
  return ch;
}
// where a scene-change zone puts him in its scene (OBJECT.CPP GereZoneChangeCube)
function zoneArrival(z, x, y, zz, beta) {
  const k = ((-z.info[3]) % 4 + 4) % 4, dx = x - z.box[0], dz = zz - z.box[2];
  const [rx, rz] = k === 0 ? [dx, dz] : k === 1 ? [dz, -dx] : k === 2 ? [-dx, -dz] : [-dz, dx];
  return { x: z.info[0] + rx, y: y - z.box[1] + z.info[1], z: z.info[2] + rz, beta: ((Math.round(beta) + k * 1024) % 4096 + 4096) % 4096 };
}
const inZone = (z, x, y, zz) => x >= Math.min(z.box[0], z.box[3]) && x <= Math.max(z.box[0], z.box[3]) && y >= Math.min(z.box[1], z.box[4]) && y <= Math.max(z.box[1], z.box[4]) && zz >= Math.min(z.box[2], z.box[5]) && zz <= Math.max(z.box[2], z.box[5]);
// the scene-change zone he is in (on when the scene starts; one that tests the brick only while he walks into what is in front)
function changeZoneAt(sc, x, y, z, pushing) {
  for (const q of sc ? sc.zones : []) if (q.type === 0 && (q.info[7] & 1) && inZone(q, x, y + 1, z) && (!(q.info[5] & 1) || pushing) && state.scenes && state.scenes[q.num]) return q;
  return null;
}
// the room's scene he plays in
const rpScene = () => state.scenes && isoView.sceneNum !== undefined ? state.scenes[isoView.sceneNum] : null;
function roomPlayStart(at) {
  if (state.mode !== 'room' || !isoView.room || !isoView.base) return;
  const sc = rpScene(); if (!sc) { status('Open SCENE.HQR (the game folder) to play: Twinsen starts where the scene starts him.', true); return; }
  if (!state.file3d) { status('Open RESS.HQR, BODY.HQR and ANIM.HQR too (File ▾ → Open game folder): Twinsen comes from them.', true); return; }
  const bn = heroBodyNum(0), H = bn !== null ? heroMeshes(bn) : null;
  if (!H || !heroAnim(0, GEN.idle)) { status('Twinsen\'s model or animations are missing: open the game folder (BODY.HQR, ANIM.HQR, RESS.HQR).', true); return; }
  rp.lib = roomLibrary(state.bkg, isoView.room.style);
  const x = at ? at.x : sc.hero.x, z = at ? at.z : sc.hero.z, y0 = at ? at.y : sc.hero.y, beta = at ? at.beta : sc.hero.beta || 0;
  const keep = rp.keep || { tx: isoView.tx, ty: isoView.ty, scale: isoView.scale, room: state.roomShown, scene: isoView.sceneNum, doors: new Set(isoView.doorsOpen || []) };
  rp.keep = keep; rp.pushing = false; rp.at = null; rp.zoneLock = true;
  Object.assign(play, { on: true, room: true, keep: null, H, x, y: y0, z, beta, beh: 0, behWant: at && at.beh ? at.beh : 0, run: false, wasGrav: false, onBox: false, anim: null, throw: null, mball: null, falling: false, fallFrom: 0,
    last: 0, dialog: null, sup: null, scene: null, actors: [], hidden: [], aimMode: false, animCache: null });
  play.y = Math.max(rpFloor(x, y0 + 64, z), 0);
  motionReset(H.body); heroSetAnim(GEN.idle, false, true);
  rpObstacles(sc); rpEnterScene(sc);
  opt('app').classList.add('playing'); opt('playHud').hidden = false; opt('playBtn').textContent = '■ Stop';
  for (const id of ['viewMenu', 'fileMenu', 'worldMenu']) opt(id).open = false;
  sfxInit(); piStats(); piHud();
  rpFrameModel(0); drawRoom(false); rpCenter(true);
  status(state.samples ? 'Playing indoors. Esc comes back to editing.' : 'Playing indoors (open the game folder for sounds and music). Esc comes back to editing.');
}
function rpEnterScene(sc) { if (play.scene !== sc) { play.scene = sc; ambienceStart(sc); musicFor(sc); fxPlayStart(); } }
function roomPlayStop(quiet) {
  if (!play.on || !play.room) return;
  play.on = false; play.room = false; playKeys.clear(); play.dialog = null; dialogShow(); soundsStop();
  if (quiet) piLeavePlace(); else piReset();   // (out of doors: his counters go with him)
  fxClear();
  rpModelFree(); rp.obstacles = []; rp.doors = [];
  if (play.H && play.H.group) play.H.group.traverse(o => { if (o.geometry && o.geometry !== unitSphere) o.geometry.dispose(); });
  opt('app').classList.remove('playing'); opt('playHud').hidden = true; opt('playBtn').textContent = '▶ Play';
  const k = rp.keep; rp.keep = null;
  if (quiet || !k) return;
  if (state.mode === 'room' && k.room === state.roomShown) {   // back where you were: the doors as they were, the view as you had it
    isoView.doorsOpen = new Set(k.doors); drawRoom(false); Object.assign(isoView, { tx: k.tx, ty: k.ty, scale: k.scale }); paintIso();
  } else if (state.mode === 'room') drawRoom(false);
  status('Back to editing.');
}
function rpModelFree() {
  const m = rp.model; rp.model = null; if (!m) return;
  for (const g of m.g) if (g) g.dispose();
  for (const x of m.roomExtras || []) if (x.geometry) x.geometry.dispose();
}
// his model in this frame's pose, as the room draws a character (drawRoomActors, roomCasters)
function rpFrameModel(dt) {
  const pose = poseBody(play.H.body, heroMotionGroups(dt / 1000)), posed = { ...play.H.body, world: pose.P, normalsRaw: pose.NR, faceNormalsRaw: pose.NF };
  rpModelFree();
  rp.model = { body: play.H.body, posed, bodyNum: heroBodyNum(play.beh), g: [buildGeometry(posed, false), buildGeometry(posed, true)], extras: buildExtras(posed) };
}
// the view: still while he is near its middle, eased toward him as he nears an edge (a jump: there at once)
function rpCenter(now) {
  if (!isoView.render) return;
  const [a, b] = isoProject(play.x, play.y + 450, play.z), [bx0, by0] = isoView.render.box, S = isoView.scale, W = isoCanvas.clientWidth, H = isoCanvas.clientHeight;
  const px = isoView.tx + (a - bx0) * S, py = isoView.ty + (b - by0) * S, mx = W * 0.3, my = H * 0.28;
  let dx = 0, dy = 0;
  if (now) { dx = W / 2 - px; dy = H / 2 - py; }
  else { if (px < mx) dx = mx - px; else if (px > W - mx) dx = W - mx - px; if (py < my) dy = my - py; else if (py > H - my) dy = H - my - py; }
  if (!dx && !dy) return false;
  const k = now ? 1 : 0.18; isoView.tx += dx * k; isoView.ty += dy * k; return true;
}
// a scene change from a room: into another room (he walks on there), or out of doors (the island's Play takes over)
function rpChangeScene(q) {
  const sc2 = state.scenes[q.num], a = zoneArrival(q, play.x, play.y, play.z, play.beta), beh = play.behWant;
  if (roomOfScene(sc2.num) >= 0) {
    const keepRun = play.run;
    if (!openScenePlace(sc2)) return false;
    rp.lib = roomLibrary(state.bkg, isoView.room.style);
    Object.assign(play, { x: a.x, z: a.z, beta: a.beta, falling: false, run: keepRun }); rp.zoneLock = true;
    play.y = Math.max(rpFloor(a.x, a.y + 64, a.z), 0);
    piLeavePlace(); rpObstacles(sc2); rpEnterScene(sc2); fitRoom(); rpFrameModel(0); drawRoom(false); rpCenter(true); paintIso();
    status(`Scene ${sc2.num}${scenePlace(sc2.num) ? ` (${scenePlace(sc2.num)})` : ''} · room ${state.roomShown}`);
    return true;
  }
  const isle = [...state.isles.values()].find(x => x.ile && ISLE_INDEX[x.name.toLowerCase()] === sc2.island);
  if (!isle) { status(`Scene ${sc2.num} is on ${islandName(sc2.island)}: open its .ILE and .OBL to go on out there.`, true); return false; }
  roomPlayStop(true);
  if (!openScenePlace(sc2) || state.mode !== 'isle') return false;
  playStart(false, { x: sc2.cubeX * SECTION + a.x, z: sc2.cubeY * SECTION + a.z, beta: a.beta, beh }); play.zoneLock = true;
  return true;
}
// from the island: a door zone into a house takes him indoors (called by the island's Play each step)
function isleZoneChange() {
  const sc = playSceneOf(play.x, play.z); if (!sc) return false;
  const lx = play.x - sc.cubeX * SECTION, lz = play.z - sc.cubeY * SECTION, q = changeZoneAt(sc, lx, play.y, lz, play.pushing);
  if (play.zoneLock) { if (!q) play.zoneLock = false; return false; }   // (arrived in one: out of it first)
  if (!q || roomOfScene(q.num) < 0 || !state.bkg) return false;   // (out of doors to out of doors: he walks on, the island is one)
  const sc2 = state.scenes[q.num], a = zoneArrival(q, lx, play.y, lz, play.beta), beh = play.behWant;
  pi.keepOnStop = true; const stats = play.stats; playStop(); play.stats = stats;
  if (!openScenePlace(sc2) || state.mode !== 'room') return false;
  roomPlayStart({ x: a.x, y: a.y, z: a.z, beta: a.beta, beh });
  return true;
}
// the floor's footstep sound: the brick under his feet (its code's low four bits)
function roomFootSound() {
  const g = isoView.room, X = Math.floor(play.x / 512), Y = Math.floor((play.y - 1) / 256), Z = Math.floor(play.z / 512);
  if (!g || X < 0 || Z < 0 || X >= 64 || Z >= 64 || Y < 0 || Y >= CUBE_Y) return 0;
  const ci = ((Z * 64 + X) * CUBE_Y + Y) * 2, b = g.cells[ci]; if (!b) return 0;
  const e = rp.lib.blocks[b - 1] && rp.lib.blocks[b - 1].bricks[g.cells[ci + 1]]; return e ? e.code & 15 : 0;
}
// E: who is in front of him says what their script says, or the sign zone he stands at
function roomPlayTalk() {
  const sc = rpScene(); if (!sc) return;
  const f = new THREE.Vector3(0, 0, 1).applyMatrix4(betaMatrix(Math.round(play.beta)));
  let best = null, bd = 1e9;
  for (const o of sc.actors) {
    if (o.flags & OBJ_INVISIBLE) continue; const dx = o.x - play.x, dz = o.z - play.z, d = Math.hypot(dx, dz);
    if (d > 1500 || d < 1 || Math.abs(o.y - play.y) > 1500 || (dx * f.x + dz * f.z) / d < 0.3) continue;
    if (d < bd) { bd = d; best = o; }
  }
  let lines = best ? actorLines({ o: best, sc }) : [];
  if (!lines.length) for (const z of sc.zones) {
    if (z.type !== 5) continue; const b = z.box, lo = (i, j) => Math.min(b[i], b[j]) - 300, hi = (i, j) => Math.max(b[i], b[j]) + 300;
    if (play.x >= lo(0, 3) && play.x <= hi(0, 3) && play.z >= lo(2, 5) && play.z <= hi(2, 5) && play.y >= lo(1, 4) && play.y <= hi(1, 4)) { const t = gameText(3 + sc.island, z.num); if (t) lines.push({ str: t, file: 3 + sc.island, num: z.num }); }
  }
  if (!lines.length) { if (heroAnim(play.beh, GEN.action)) heroSetAnim(GEN.action, true, true); return; }   // nobody: he searches
  play.dialog = { lines: lines.map(l => l.str), voices: lines, i: 0, shown: 0, t0: performance.now() }; dialogShow();
}
function roomPlayFrame(now) {
  if (!play.on || !play.room) return;
  if (state.mode !== 'room' || !isoView.room) { roomPlayStop(true); return; }
  const dt = Math.min(Math.max(now - (play.last || now), 0), 50); play.last = now;
  const talking = !!play.dialog, I = playInput(talking), up = I.up, down = I.down, left = I.left, right = I.right;
  const beh = play.run ? 1 : play.behWant;
  if (beh !== play.beh) { play.beh = beh; play.animCache = null; const g = play.anim && play.anim.gen; if (g !== undefined) heroSetAnim(g, play.anim.once, true); playHud(); }
  const A = play.anim, busy = A && A.once && !A.done;
  if (play.falling) heroSetAnim(GEN.fall, false);
  else if (!busy) {
    if (play.wantAct && !talking) { if (play.beh === 0) piSearch(); const g = play.beh === 1 ? GEN.jump : play.beh === 2 ? GEN.punch + Math.floor(Math.random() * 3) : play.beh === 3 ? GEN.hide : GEN.action; if (heroAnim(play.beh, g)) heroSetAnim(g, true, true); }
    else if (up) heroSetAnim(GEN.walk, false);
    else if (down) heroSetAnim(GEN.back, false);
    else if (left) heroSetAnim(GEN.left, false);
    else if (right) heroSetAnim(GEN.right, false);
    else heroSetAnim(GEN.idle, false);
  }
  play.wantAct = false;
  const st = heroAdvance(dt); heroActions(st.reached);
  const g = play.anim.gen;
  if (st.master) play.beta += st.turn;
  else if ((left || right) && !play.falling && (g === GEN.walk || g === GEN.back || g === GEN.left || g === GEN.right)) play.beta += turnBeta((left ? 1 : -1) * 1024 * dt / 1000);
  play.beta = ((play.beta % 4096) + 4096) % 4096;
  const v = new THREE.Vector3(...st.d).applyMatrix4(betaMatrix(Math.round(play.beta)));
  let { x, y, z } = play; const x0 = x, z0 = z;
  if (!play.falling && (v.x || v.z)) { const m = rpTryMove(x, y, z, v.x, v.z) || rpTryMove(x, y, z, v.x, 0) || rpTryMove(x, y, z, 0, v.z); if (m) { x = m.x; z = m.z; } }
  rp.pushing = up && !talking && (v.x || v.z) && Math.hypot(x - x0, z - z0) < Math.hypot(v.x, v.z) * 0.5;   // walking into what is in front
  const jumping = (g === GEN.jump || g === 25 || g === 26) && !play.anim.done, grav = st.grav || jumping;
  if (grav) y += v.y;
  const s = rpFloor(x, y, z);
  if (play.falling) { y -= 2560 * dt / 1000; if (y <= s) { const drop = play.fallFrom - s; y = s; play.falling = false; heroSetAnim(drop >= 2048 ? GEN.land2 : GEN.land, true, true); motionLand(drop); } }
  else if (!grav) { if (s >= y - 1) y = s; else if (y - s > 128) { play.falling = true; play.fallFrom = y; } else y = s; }
  else if (y < s) y = s;
  if (play.wasGrav && !grav && !play.falling) motionLand(400);
  play.wasGrav = grav;
  play.x = x; play.y = y; play.z = z;
  // a scene change: where he stands now
  const q = changeZoneAt(play.scene, x, y, z, rp.pushing);
  if (rp.zoneLock) { if (!q) rp.zoneLock = false; }   // (arrived in one: out of it first)
  else if (q && rpChangeScene(q)) return;
  rpDoors(); piFrame(dt);
  ambienceFrame(now); dialogFrame(now);
  // drawn again: his pose now, the room where he was and is (at most 30 times a second where a redraw is slow)
  if (now - rp.lastDraw < (rp.drawMs > 16 ? 33 : 0)) return;
  rpFrameModel(dt); rpCenter(false);
  const t0 = performance.now(); drawRoom(false); rp.drawMs = performance.now() - t0; rp.lastDraw = now;
}
