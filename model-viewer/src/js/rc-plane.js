/* --- The RC plane (Play, R): the toy biplane (the builder's "Toy plane" model), a quarter of its size, launched from
   Twinsen's hands while he stands holding the remote. A little flight model, not an arcade one: it turns its own way
   (W/S nose down / up, A/D roll — all the way round if you hold it — Q/E rudder), and the air does the rest: its wings
   lift it as hard as it is fast (it needs speed to stay up), the lift pulls along its own up (bank it and pull to turn,
   roll it over and it falls the other way), its path swings round to where its nose points, gravity, drag, and its
   propeller pulls (Shift: more, Space: less). Too slow: it stalls, the nose drops. A gentle touch-down rolls along the
   ground; hitting it hard bumps it back upright. The camera chases it; R or Esc brings it home. --- */
var rc = { on: false, keys: new Set() };
const RC = { scale: 0.25, cruise: 1700, g: 1150, drag: 0.55, thrust: 1.0, roll: 3.4, pitch: 1.9, yaw: 0.9, align: 2.6, stall: 650 };
function rcModel(isle) {
  const K = kitStore, t = K.tray.find(q => /^Toy plane/.test(q.name || '')) || null;
  let own = t && t.own;
  if (!own) for (const kit of K.kits) for (const p of kit.parts) if (/^Toy plane/.test(p.name || '') && p.own) own = p.own;
  if (!own) return null;
  const bm = kitPartGeo(isle, { own, from: -1 }); if (!bm) return null;
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  for (let k = 0; k < 2; k++) if (bm.g[k]) body.add(new THREE.Mesh(bm.g[k], isleObjMat[k]));
  for (const x of extraMeshes(bm, isle.colours && isle.colours.pal)) body.add(x);
  // the propeller turning: a faint disc in front of the nose
  const disc = new THREE.Mesh(new THREE.CircleGeometry(520, 20), new THREE.MeshBasicMaterial({ color: 0x8a6a48, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
  disc.position.set(0, 590, 1010); body.add(disc);
  body.scale.setScalar(RC.scale); body.position.y = -590 * RC.scale;   // (turned round its middle, not its wheels)
  return { g, disc };
}
function rcStart() {
  const isle = state.isleShown; if (!play.on || !isle) return;
  const M = rcModel(isle); if (!M) { status('The RC plane needs the "Toy plane" model in the builder tray.', true); return; }
  const f = playFwd(), yaw = Math.atan2(f.x, f.z), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.15, yaw, 0, 'YXZ'));
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  Object.assign(rc, { on: true, M, q, vel: fwd.clone().multiplyScalar(RC.cruise), throttle: 1, pos: new THREE.Vector3(play.x + f.x * 260, play.y + 520, play.z + f.z * 260), bumpT: 0, keep: { pos: camera.position.clone(), target: controls.target.clone() } });
  rc.keys.clear(); islandRoot.add(M.g); rcPlace();
  status('RC plane: W/S nose down/up · A/D roll · Q/E rudder · Shift more power · Space less · R or Esc lands it. It needs speed to stay up.');
}
function rcStop(quiet) {
  if (!rc.on) return;
  rc.on = false; rc.keys.clear();
  if (rc.M && rc.M.g.parent) rc.M.g.parent.remove(rc.M.g);
  if (rc.M) rc.M.disc.geometry.dispose();
  rc.M = null;
  if (!quiet && play.on) { if (play.camFollow) { controls.target.set(play.x, play.y + 900, play.z); camera.position.copy(rc.keep.pos); controls.update(); } else gameCamCut(true); status('The RC plane is home.'); }
}
function rcPlace() { const g = rc.M.g; g.position.copy(rc.pos); g.quaternion.copy(rc.q); g.updateMatrixWorld(true); }
const _rcA = new THREE.Vector3(), _rcQ = new THREE.Quaternion();
function rcFrame(dt) {
  const K = rc.keys, P = state.isleShown && state.isleShown.parsed; if (!rc.M || !P) return;
  dt = Math.min(dt, 0.04);
  const pitchIn = (K.has('s') || K.has('arrowdown') ? 1 : 0) - (K.has('w') || K.has('arrowup') ? 1 : 0);
  const rollIn = (K.has('d') || K.has('arrowright') ? 1 : 0) - (K.has('a') || K.has('arrowleft') ? 1 : 0), yawIn = (K.has('q') ? 1 : 0) - (K.has('e') ? 1 : 0);
  rc.throttle += ((K.has('shift') ? 1.7 : K.has(' ') ? 0.25 : 1) - rc.throttle) * (1 - Math.exp(-dt * 2));
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(rc.q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(rc.q);
  const vf = Math.max(0, rc.vel.dot(fwd)), air = rc.vel.length(), auth = Math.max(0.25, Math.min(1.3, vf / RC.cruise));   // the controls bite as hard as the air flows over them
  // the plane turns its own way: pitch round its wings, roll round its body, yaw round its up
  if (pitchIn) rc.q.multiply(_rcQ.setFromAxisAngle(_rcA.set(1, 0, 0), -pitchIn * RC.pitch * auth * dt));
  if (rollIn) rc.q.multiply(_rcQ.setFromAxisAngle(_rcA.set(0, 0, 1), rollIn * RC.roll * auth * dt));
  if (yawIn) rc.q.multiply(_rcQ.setFromAxisAngle(_rcA.set(0, 1, 0), yawIn * RC.yaw * auth * dt));
  // too slow: the nose drops toward where it is falling
  if (vf < RC.stall && air > 1) { const look = rc.vel.clone().normalize(), cur = new THREE.Vector3(0, 0, 1).applyQuaternion(rc.q), ax = cur.clone().cross(look); const ang = Math.asin(Math.min(1, ax.length())); if (ang > 1e-3) rc.q.premultiply(_rcQ.setFromAxisAngle(ax.normalize(), Math.min(ang, (1 - vf / RC.stall) * 1.8 * dt))); }
  rc.q.normalize();
  // the air: thrust along the nose, lift along its up (as strong as it is fast), drag, gravity
  const f2 = new THREE.Vector3(0, 0, 1).applyQuaternion(rc.q), u2 = new THREE.Vector3(0, 1, 0).applyQuaternion(rc.q);
  const acc = f2.clone().multiplyScalar(RC.drag * RC.cruise * RC.thrust * rc.throttle);
  acc.addScaledVector(u2, RC.g * Math.min(2.6, (vf / RC.cruise) ** 2));
  acc.y -= RC.g;
  rc.vel.addScaledVector(acc, dt); rc.vel.multiplyScalar(Math.exp(-RC.drag * dt));
  // the path swings round to the nose (the wings and tail keep it flying where it points)
  const sp = rc.vel.length(); if (sp > 1) { const k = 1 - Math.exp(-dt * RC.align * Math.min(1.2, vf / RC.cruise)); const want = f2.clone().multiplyScalar(sp * Math.max(0, f2.dot(rc.vel) / sp)); rc.vel.lerp(want.lengthSq() > 1 ? want : rc.vel, k); }
  rc.pos.addScaledVector(rc.vel, dt);
  // the ground (or the sea)
  const gy0 = groundHeight(P, rc.pos.x, rc.pos.z), gy = (gy0 === null || gy0 === undefined ? Y_SEA : Math.max(gy0, Y_SEA)) + 150;
  rc.bumpT = Math.max(0, rc.bumpT - dt);
  if (rc.pos.y < gy) {
    rc.pos.y = gy; const hard = rc.vel.y < -650 || u2.y < 0.55 || f2.y < -0.45;
    if (hard && rc.bumpT <= 0) {   // a bump: back upright, heading on, slower
      const yaw = Math.atan2(f2.x, f2.z); rc.q.setFromEuler(new THREE.Euler(-0.2, yaw, 0, 'YXZ')); rc.vel.set(Math.sin(yaw), 0.25, Math.cos(yaw)).multiplyScalar(Math.max(500, sp * 0.4)); rc.bumpT = 0.6;
      status('Bump! It hit the ground (R or Esc lands it).');
    } else { if (rc.vel.y < 0) rc.vel.y = 0; rc.vel.multiplyScalar(Math.exp(-0.6 * dt)); }   // rolling along it
  }
  if (rc.pos.y > 26000) { rc.pos.y = 26000; if (rc.vel.y > 0) rc.vel.y = 0; }
  rcPlace();
  rc.M.disc.rotation.z += dt * 40; rc.M.disc.material.opacity = 0.12 + 0.18 * Math.min(1, rc.throttle);
  // the camera: behind where it is going, a little above, the world's up kept (it doesn't roll with the plane)
  const dir = sp > 50 ? rc.vel.clone().normalize() : f2.clone(), wantCam = rc.pos.clone().addScaledVector(dir, -1500).add(new THREE.Vector3(0, 480, 0));
  camera.position.lerp(wantCam, 1 - Math.exp(-dt * 3)); controls.target.lerp(rc.pos, 1 - Math.exp(-dt * 8));
  const cg = groundHeight(P, camera.position.x, camera.position.z); if (cg !== null && cg !== undefined && camera.position.y < cg + 150) camera.position.y = cg + 150;
  camera.lookAt(controls.target);
}
function playFrame(now) {
  if (!play.on) return;
  if (play.room) { roomPlayFrame(now); return; }   // (indoors: play-room.js)
  if (state.mode !== 'isle' || !state.isleShown || !play.group || !play.group.parent) { playStop(); return; }
  const dt = Math.min(Math.max(now - (play.last || now), 0), 50); play.last = now;
  playStep(dt); if (!play.on || play.room) return;   // (gone indoors: the room's Play from the next frame)
  piFrame(dt); piIsleMeshes();   // (the bonuses, the found moment)
  if (rc.on) rcFrame(dt / 1000); magicFrame(dt, now);
  playActorsFrame(dt); ragFrame(dt, now); starsFrame(now, dt); dialogFrame(now); playSounds(now);
}
const playAimBasis = [];   // (his facing at 0 and a quarter turn: to turn a direction into a facing)
function playStep(dt) {
  const K = playKeys, talking = !!play.dialog;
  const I = playInput(talking), up = I.up, down = I.down, left = I.left, right = I.right;   // (from whichever device: playInput)
  // behaviour: Shift runs (the sporty walk is a run)
  const beh = play.run ? 1 : play.behWant;
  if (beh !== play.beh) { play.beh = beh; play.animCache = null; const g = play.anim && play.anim.gen; if (g !== undefined) heroSetAnim(g, play.anim.once, true); playHud(); }
  const A = play.anim, busy = A && A.once && !A.done;   // a jump, a landing, a punch: played to its end
  if (play.falling) heroSetAnim(GEN.fall, false);
  else if (!busy) {
    if (play.wantAct && !talking) {   // Space: the behaviour's action (FICHE: normal searches, sporty jumps, aggressive fights, discreet hides)
      if (play.beh === 0) piSearch();   // (searching: an item, a bonus zone)
      const g = play.beh === 1 ? GEN.jump : play.beh === 2 ? GEN.punch + Math.floor(Math.random() * 3) : play.beh === 3 ? GEN.hide : GEN.action;
      if (heroAnim(play.beh, g)) heroSetAnim(g, true, true);
    }
    else if (up) heroSetAnim(GEN.walk, false);
    else if (down) heroSetAnim(GEN.back, false);
    else if (I.sl !== I.sr && (I.sl || I.sr)) heroSetAnim(GEN.walk, false);   // (a sidestep: his walk, carried sideways)
    else if (left) heroSetAnim(GEN.left, false);
    else if (right) heroSetAnim(GEN.right, false);
    else heroSetAnim(GEN.idle, false);
  }
  play.wantAct = false;
  const st = heroAdvance(dt);
  heroActions(st.reached); meleeFrame();
  // turning: his turn animation's own, or 1024 a second (while walking, or when the turn has none)
  const g = play.anim.gen;
  if (st.master) play.beta += st.turn;
  else if ((left || right) && !play.falling && (g === GEN.walk || g === GEN.back || g === GEN.left || g === GEN.right || (g === GEN.throw && play.throw && play.throw.hold))) play.beta += turnBeta((left ? 1 : -1) * 1024 * dt / 1000);
  if (I.aim && !play.falling && !st.master) {   // the aim: he turns to face it, quickly but eased (a quarter turn in about a fifth of a second)
    const F0 = playAimBasis[0] || (playAimBasis[0] = new THREE.Vector3(0, 0, 1).applyMatrix4(betaMatrix(0))), F1 = playAimBasis[1] || (playAimBasis[1] = new THREE.Vector3(0, 0, 1).applyMatrix4(betaMatrix(1024)));
    const want = Math.atan2(I.aim.x * F1.x + I.aim.z * F1.z, I.aim.x * F0.x + I.aim.z * F0.z) / (Math.PI / 2) * 1024, dd = (((want - play.beta) % 4096) + 6144) % 4096 - 2048;
    const step = dd * (1 - Math.exp(-dt / 1000 * 14)); play.beta += Math.sign(step) * Math.min(Math.abs(step), 5000 * dt / 1000);
  }
  if (renderer.domElement.style.cursor !== (play.aimMode ? 'crosshair' : '') && !renderer.domElement.style.cursor.includes('resize')) renderer.domElement.style.cursor = play.aimMode ? 'crosshair' : '';
  play.beta = ((play.beta % 4096) + 4096) % 4096;
  // the step, turned by his facing
  let side = 0; if (play.aimMode && I.sl !== I.sr && (I.sl || I.sr) && !play.falling) side = I.sl ? 1 : -1;   // the sidestep: his step turned aside (a quarter; with up or down, an eighth), facing as he was
  const sideOff = side ? turnBeta(side * (up ? 512 : down ? -512 : 1024)) : 0;
  const v = new THREE.Vector3(...st.d).multiplyScalar(side && !up && !down ? 0.8 : 1).applyMatrix4(betaMatrix(Math.round(play.beta + sideOff)));
  let { x, y, z } = play;
  if (!play.falling && (v.x || v.z)) {
    let m = heroTryMove(x, y, z, v.x, v.z) || heroTryMove(x, y, z, v.x, 0) || heroTryMove(x, y, z, 0, v.z);
    if (m) { x = m.x; z = m.z; }
  }
  const jumping = (g === GEN.jump || g === 25 || g === 26) && !play.anim.done, grav = st.grav || jumping;
  if (grav) y += v.y;   // a jump: its own arc (the keyframes' rise and fall)
  const sup = supportAt(x, y, z); play.sup = sup;
  if (play.falling) {
    y -= 2560 * dt / 1000;
    if (y <= sup.s) { const drop = play.fallFrom - sup.s; y = sup.s; play.falling = false; heroSetAnim(drop >= 2048 ? GEN.land2 : GEN.land, true, true); motionLand(drop); }
  } else if (!grav) {
    if (sup.s >= y - 1) y = sup.s;   // up a slope or onto something
    else if ((play.onBox || play.wasGrav) && y - sup.s > 128) { play.falling = true; play.fallFrom = y; }   // off an object's edge, or a jump that ended in the air: he falls
    else y = sup.s;   // downhill on the ground: he keeps to it
  } else if (y < sup.s) y = sup.s;
  if (play.wasGrav && !grav && !play.falling) motionLand(400);   // a jump's own arc touching down: a softer dip
  play.wasGrav = grav;
  play.onBox = !!sup.on && Math.abs(y - sup.s) < 2;
  play.pushing = !!(up && (v.x || v.z) && Math.hypot(x - play.x, z - play.z) < Math.hypot(v.x, v.z) * 0.5);   // (walking into what is in front)
  play.x = x; play.y = y; play.z = z;
  if (state.bkg && isleZoneChange()) return;   // (a door into a house: indoors)
  heroPlace(); { const pose = poseBody(play.H.body, heroMotionGroups(dt / 1000)); heroPose(play.H, pose); play.poseP = pose.P; }
  playCamera(dt, up || down);
}
// a critically damped spring toward a value (as a camera operator eases a move: no snap, no overshoot); v: its speed, kept
function smoothDamp(cur, tgt, st, v, dt) { const om = 2 / Math.max(st, 1e-3), x = om * dt, ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), ch = cur - tgt, tmp = (v[0] + om * ch) * dt; v[0] = (v[0] - om * tmp) * ex; return tgt + (ch + tmp) * ex; }
// following gently: what it looks at eases after him on springs (slower up and down, so steps don't jolt it), a little ahead of
// where he's going; it eases round behind him only while he keeps on moving (not while you've just turned it yourself), and
// drifts a very little, as a hand-held camera
function playCameraGentle(dt) {
  const s = Math.min(dt / 1000, 0.05); if (s <= 0) return;
  const G = play.gc || (play.gc = { px: play.x, pz: play.z, vx: 0, vz: 0, sx: [0], sz: [0], sy: [0], yawV: [0], t: 0, sw: new THREE.Vector3() });
  // his speed, smoothed (the lead follows how he's moving, not each step)
  const rvx = (play.x - G.px) / s, rvz = (play.z - G.pz) / s; G.px = play.x; G.pz = play.z;
  if (Math.hypot(rvx, rvz) < 20000) { const a = 1 - Math.exp(-s * 2.5); G.vx += (rvx - G.vx) * a; G.vz += (rvz - G.vz) * a; }   // (a teleport: not a speed)
  const sp = Math.hypot(G.vx, G.vz), lead = Math.min(sp * 0.18, 450), lx = sp > 1 ? G.vx / sp * lead : 0, lz = sp > 1 ? G.vz / sp * lead : 0;
  const T = controls.target, ox = T.x, oy = T.y, oz = T.z;
  camera.position.sub(G.sw); G.sw.set(0, 0, 0);   // (last frame's drift taken off first)
  if (T.distanceTo(new THREE.Vector3(play.x, play.y + 900, play.z)) > 30000) { G.sx[0] = G.sz[0] = G.sy[0] = 0; T.set(play.x, play.y + 900, play.z); }   // (far off: there at once)
  else { T.x = smoothDamp(T.x, play.x + lx, 0.32, G.sx, s); T.z = smoothDamp(T.z, play.z + lz, 0.32, G.sz, s); T.y = smoothDamp(T.y, play.y + 900, 0.55, G.sy, s); }
  camera.position.x += T.x - ox; camera.position.y += T.y - oy; camera.position.z += T.z - oz;
  // round behind him while he moves on (eased in by his speed); left alone while you turn it, and a while after
  const off = camera.position.clone().sub(T), userBusy = play.camDragging || performance.now() - (play.camUserAt || -1e9) < 3000;
  if (!userBusy && sp > 250 && !play.aimMode) {
    const yaw = Math.atan2(off.x, off.z), want = Math.atan2(-G.vx, -G.vz); let dd = want - yaw; dd = Math.atan2(Math.sin(dd), Math.cos(dd));
    const k = Math.min(1, (sp - 250) / 1500), ny = smoothDamp(yaw, yaw + dd * k, 1.1, G.yawV, s);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), ny - yaw);
  } else G.yawV[0] *= Math.exp(-s * 4);
  // the drift: slow, small, never quite the same (two slow waves on each axis)
  G.t += s; const t = G.t, amp = Math.min(30, off.length() * 0.005);
  G.sw.set((Math.sin(t * 0.31) * 0.6 + Math.sin(t * 0.73 + 1.3) * 0.4) * amp, (Math.sin(t * 0.43 + 2.1) * 0.6 + Math.sin(t * 0.97 + 0.4) * 0.4) * amp * 0.6, (Math.sin(t * 0.37 + 4.2) * 0.6 + Math.sin(t * 0.61 + 2.7) * 0.4) * amp);
  camera.position.copy(T).add(off).add(G.sw);
  camera.lookAt(T);
}
if (typeof controls !== 'undefined') { controls.addEventListener('start', () => { play.camDragging = true; play.camUserAt = performance.now(); }); controls.addEventListener('end', () => { play.camDragging = false; play.camUserAt = performance.now(); }); }   // (you turning the camera: the gentle follow leaves its turn to you a while)
function playCamera(dt, moving) {
  if (rc.on) return;   // the RC plane has the camera
  if (!play.camFollow) {   // the game's: still, cut to him near the edge (your mouse turns and zooms it; that stays)
    const off = camera.position.clone().sub(controls.target), len = off.length();
    if (len > 1) { play.camYaw = Math.atan2(off.x, off.z); play.camDist = len; play.camPitch = Math.asin(Math.max(-1, Math.min(1, off.y / len))); }
    if (play.snapBehind) { play.snapBehind = false; gameCamCut(true); return; }
    if (play.quarter) { play.quarter = false; play.camYaw += Math.PI / 2; gameCamCut(false); return; }
    const p = new THREE.Vector3(play.x, play.y + 500, play.z).project(camera);
    if (p.z > 1 || Math.abs(p.x) > 0.72 || p.y > 0.62 || p.y < -0.8) gameCamCut(false);
    return;
  }
  if (play.camGentle) { playCameraGentle(dt); return; }
  // following: what it looks at follows him; it swings round behind him while he walks
  const want = new THREE.Vector3(play.x, play.y + 900, play.z), k = 1 - Math.exp(-dt / 1000 * 7);
  const d = want.sub(controls.target).multiplyScalar(k); controls.target.add(d); camera.position.add(d);
  if ((moving && !play.aimMode) || play.snapBehind) {
    const off = camera.position.clone().sub(controls.target), yaw = Math.atan2(off.x, off.z), want2 = yawBehind();
    let dd = want2 - yaw; dd = Math.atan2(Math.sin(dd), Math.cos(dd));
    const step = play.snapBehind ? dd : Math.sign(dd) * Math.min(Math.abs(dd), dt / 1000 * 1.6 * Math.min(1, Math.abs(dd) * 2));
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), step); camera.position.copy(controls.target).add(off);
    play.snapBehind = false;
  }
  play.quarter = false;
}
window.addEventListener('keydown', e => {
  if (!play.on) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { e.preventDefault(); e.stopImmediatePropagation(); if (rc.on) rcStop(); else if (pi.moment) { while (piMomentKey() && pi.moment) { } } else if (play.dialog) { play.dialog = null; dialogShow(); } else playStop(); return; }
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  if (e.ctrlKey || e.metaKey) return;
  if (play.room && ['r', 'q', 'c', 'enter', 'backspace', 'g', 't', 'alt', '[', ']'].includes(k)) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // (island-only keys)
  if (k === 'r' && !play.dialog) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { if (rc.on) rcStop(); else rcStart(); } return; }
  if (rc.on) { e.preventDefault(); e.stopImmediatePropagation(); rc.keys.add(k); return; }   // the remote: the keys fly the plane
  e.preventDefault(); e.stopImmediatePropagation();
  if (pi.moment && (k === ' ' || k === 'e' || k === 'enter' || k === 'f')) { if (!e.repeat) piMomentKey(); return; }   // (the found moment)
  if (play.dialog && (k === ' ' || k === 'e' || k === 'enter' || k === 'f')) { if (!e.repeat) dialogNext(); return; }
  if (k === ' ') { if (!e.repeat) play.wantAct = true; return; }
  if (k === 'e' || k === 'f') { if (!e.repeat) { if (play.room) roomPlayTalk(); else playTalk(); } return; }
  if (k === 'shift') { play.run = true; playHud(); return; }
  const b = { 1: 0, 2: 1, 3: 2, 4: 3, f5: 0, f6: 1, f7: 2, f8: 3 }[k];
  if (b !== undefined) { play.behWant = b; play.run = false; playHud(); return; }
  if (k === 'q') { play.aimMode = !play.aimMode; playAimSaved = play.aimMode; try { localStorage.setItem('lba2.playAim', play.aimMode ? '1' : '0'); } catch { } if (!play.aimMode) renderer.domElement.style.cursor = ''; playHud(); return; }   // (the controls: tank, or face the mouse)
  if (k === 'c') { if (!play.camFollow) { play.camFollow = true; play.camGentle = true; } else if (play.camGentle) play.camGentle = false; else { play.camFollow = false; gameCamCut(true); } play.gc = null; playHud(); return; }   // (the game's, follows gently, follows)
  if (k === 'enter') { play.snapBehind = true; return; }
  if (k === 'backspace') { play.quarter = true; return; }
  if (k === 'l') { if (!e.repeat) playToggleLook(); return; }
  if (k === ']' || k === '[') { if (!e.repeat) playCycleWorld(k === ']' ? 1 : -1); return; }
  if (k === 'g') { if (!e.repeat) sendellToggle(); return; }
  if (k === 't') { if (!e.repeat) heroLightCycle(); return; }
  if (k === 'alt') { if (!e.repeat) magicAltDown(); return; }   // held: the throw winds up and the ball charges; again while it flies: it comes back
  if (k === 'm') { sfx.muted = !sfx.muted; if (play.music) play.music.muted = sfx.muted; if (sfx.out) sfx.out.gain.value = sfx.muted ? 0 : 0.8; playHud(); return; }
  playKeys.add(k);
}, true);
window.addEventListener('keyup', e => {
  if (!play.on) return; const k = e.key.toLowerCase();
  if (rc.on) rc.keys.delete(k);
  if (k === 'shift') { play.run = false; playHud(); }
  if (k === 'alt') { e.preventDefault(); magicAltUp(); }
  playKeys.delete(k);
}, true);
window.addEventListener('blur', () => { playKeys.clear(); if (typeof rc === 'object' && rc.keys) rc.keys.clear(); heroLight.charging = false; if (play.on) { play.run = false; } });
opt('playBtn').addEventListener('click', e => { if (play.on) playStop(); else if (state.mode === 'room') roomPlayStart(); else playStart(e.shiftKey); });
opt('playBtn').addEventListener('contextmenu', e => {   // where to start: his spot (or where you look), or the scene's own start
  if (play.on || state.mode !== 'isle') return; e.preventDefault(); e.stopPropagation();
  ctxm.hit = { play: true };
  ctxShow(e.clientX, e.clientY, { title: 'Play', sub: 'where Twinsen starts', groups: [[CM('play:here', 'From his spot', { icon: '▶', tip: 'Where you put him (right-click the ground: Twinsen here), else the ground you look at' }), CM('play:scene', "From the scene's start", { icon: '⚑', key: 'Shift+click', tip: "Where the scene itself starts him (its Twinsen's start), in the section you look at" })]] });
});
opt('ctxMenu').addEventListener('click', e => { const b = e.target.closest('button[data-a^="play:"]'); if (!b) return; e.stopImmediatePropagation(); ctxClose(); playStart(b.dataset.a === 'play:scene'); }, true);

