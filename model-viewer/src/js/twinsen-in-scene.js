/* --- Twinsen in the scene while editing: right-click the ground → Twinsen here. He stands there in his idle (breathing),
   facing away from where you looked, and Play starts from there. One spot per island, kept in the project (lba2.heroSpot).
   Right-click him: play from here, turn him, take him away. --- */
var heroSpot = { map: {}, g: null, H: null, sig: '', anim: null, last: 0 };
try { heroSpot.map = JSON.parse(localStorage.getItem('lba2.heroSpot') || '{}') || {}; } catch { }
function heroSpotSave() { try { localStorage.setItem('lba2.heroSpot', JSON.stringify(heroSpot.map)); } catch { } }
function heroSpotOf(isle) { return (isle && heroSpot && heroSpot.map[isle.name]) || null; }
// the Twinsen in the scene now: the one playing, or the one standing at his spot
function heroShown() {
  if (typeof play === 'object' && play && play.on && play.group) return play.group;
  return heroSpot && heroSpot.g && heroSpot.g.parent && heroSpot.g.visible ? heroSpot.g : null;
}
// standing at x, z: on the ground, or on top of an object there
function heroStandY(P, x, z, H, boxes) {
  let y0 = groundHeight(P, x, z) ?? 0;
  for (let pass = 0; pass < 3; pass++) for (const b of boxes) if (x + H.r > b[0] && x - H.r < b[3] && z + H.r > b[2] && z - H.r < b[5] && y0 < b[4] && y0 + H.h > b[1]) y0 = b[4] + 1;
  return y0;
}
// facing away from the camera
function heroFaceAway() {
  const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
  let beta = 0, best = -2; for (let b = 0; b < 4096; b += 16) { const v = new THREE.Vector3(0, 0, 1).applyMatrix4(betaMatrix(b)); const d = v.dot(f); if (d > best) { best = d; beta = b; } }
  return beta;
}
function heroSpotClear() {
  const g = heroSpot.g; heroSpot.g = heroSpot.H = heroSpot.anim = null;
  if (!g) return; if (g.parent) g.parent.remove(g);
  g.traverse(o => { if (o.geometry && o.geometry !== unitSphere) o.geometry.dispose(); });
}
// every frame: him there (built again when the island, his spot or the game files change), his idle playing
function heroSpotSync(now) {
  if (!heroSpot) return;
  const isle = state.isleShown, on = state.mode === 'isle' && isle && isle.parsed && state.isleShown && !(typeof play === 'object' && play && play.on) && state.file3d;
  const s = on ? heroSpotOf(isle) : null, sig = s ? `${isle.name}|${s.x}|${s.z}|${s.beta}|${state.archives.length}` : '';
  if (sig !== heroSpot.sig || (heroSpot.g && heroSpot.g.parent !== islandRoot)) {
    heroSpotClear(); heroSpot.sig = sig;
    if (!s) return;
    const bn = heroBodyNum(0), H = bn !== null ? heroMeshes(bn) : null; if (!H) return;
    const a = heroAnim(0, GEN.idle);
    { const ps = poseBody(H.body, a ? animGroupsAt(a, 0, 0, 0) : null); heroPose(H, ps); heroSpot.P = ps.P; }
    for (const m of H.meshes) m.geometry.computeBoundingSphere();
    H.group.position.set(s.x, heroStandY(isle.parsed, s.x, s.z, H, playBoxes(isle)), s.z);
    H.group.quaternion.setFromRotationMatrix(betaMatrix(s.beta));
    H.group.userData = { actor: { hero: true, spot: true }, scene: null, heroSpot: true };
    islandRoot.add(H.group); H.group.updateMatrixWorld(true);
    heroSpot.g = H.group; heroSpot.H = H; heroSpot.anim = a && a.nbFrames > 1 ? { a, last: 0, next: 1, t: 0 } : null; heroSpot.last = now || 0;
    return;
  }
  const A = heroSpot.anim; if (!A || !heroSpot.g || !now) return;
  const dt = Math.min(Math.max(now - (heroSpot.last || now), 0), 50); heroSpot.last = now;
  if (!(typeof play === 'object' && play && play.on) && play.mball) magicFrame(dt, now);   // his ball in the air (Charge and throw)
  const a = A.a, len = i => Math.max(a.frames[i].time, 1), T = A.demo; let done = false;
  if (T && T.hold && now - T.t0 >= T.hold) { T.hold = 0; if (play.throw) play.throw.hold = false; heroLight.charging = false; }   // charged: he lets go
  A.t += dt;
  if (T && T.hold && A.next === T.fr) A.t = Math.min(A.t, len(A.next) * 0.85);   // winding up: held just short of the release while it charges
  for (let k = 0; k < 40 && A.t >= len(A.next); k++) {
    A.t -= len(A.next); A.last = A.next;
    if (T && A.last === T.fr && !T.thrown) { T.thrown = true; magicThrow(T.c); }   // the release
    if (A.next + 1 >= a.nbFrames) { if (T) { done = true; A.t = 0; break; } A.next = a.loop; } else A.next++;
  }
  if (done) { const ia = heroAnim(0, GEN.idle); heroSpot.anim = ia && ia.nbFrames > 1 ? { a: ia, last: 0, next: 1, t: 0 } : null; if (play.throw) { play.throw = null; heroLight.charging = false; } }
  { const ps = poseBody(heroSpot.H.body, animGroupsAt(a, A.last, A.next, Math.min(A.t / len(A.next), 1))); heroPose(heroSpot.H, ps); heroSpot.P = ps.P; }
}
