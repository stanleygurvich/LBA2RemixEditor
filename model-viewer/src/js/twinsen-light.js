/* --- Twinsen's light, while playing: his magic in his hand (the Ancestral Tunic's magic, in its level's colour: yellow,
   green, red, fire; or Sendell's blue), or a flashlight (a cone from his hand, a little down ahead of him, with a faint beam
   in the dark). T cycles them in play; the Lamps tab sets them. --- */
const MAGIC_COLS = [[1, 0.8, 0.46], [0.52, 1, 0.56], [1, 0.42, 0.4], [1, 0.62, 0.14], [0.42, 0.66, 1]];   // the Magic Ball's own (SPRIRAW 8–11), lifted for light
const MAGIC_NAMES = ['yellow (first level)', 'green (the Diploma)', 'red (Sendell\'s Ball)', 'fire (the Dark Monk\'s key)', 'Sendell\'s blue'];
const heroLight = { preview: false, mode: 'off', magic: 0, ball: 1, plasma: 0, pow: 1, reach: 1, charge: 0, charging: false, last: 0 }; var heroSpotI = -1;
try { const j = JSON.parse(localStorage.getItem('lba2.heroLight') || 'null'); if (j) { if (['off', 'hand', 'flash'].includes(j.mode)) heroLight.mode = j.mode; heroLight.preview = !!j.preview; if (j.magic >= 0 && j.magic < 5) heroLight.magic = j.magic | 0; if (j.ball >= 0 && j.ball < 4) heroLight.ball = j.ball | 0; if (j.plasma >= 0 && j.plasma < 4) heroLight.plasma = j.plasma | 0; if (typeof j.pow === 'number') heroLight.pow = j.pow; if (typeof j.reach === 'number') heroLight.reach = j.reach; } } catch { }
const saveHeroLight = () => { try { const { mode, magic, ball, plasma, pow, reach, preview } = heroLight; localStorage.setItem('lba2.heroLight', JSON.stringify({ mode, magic, ball, plasma, pow, reach, preview })); } catch { } };
// his right hand: of the model's end groups, the one at hand height furthest to his right (the model faces +z, his right is -x)
function heroHand(H) {
  if (H.hand !== undefined) return H.hand;
  const B = H.body, W = B.world, kids = new Set(B.groups.map((g, gi) => gi ? g.parent : -1)), h = Math.max(1, B.header.bbox[3]);
  let p = 0, best = null;
  B.groups.forEach((g, gi) => {
    const a = p, b = p + g.nbPoints; p = b; if (kids.has(gi) || b <= a) return;
    let x = 0, y = 0; for (let i = a; i < b; i++) { x += W[i * 3]; y += W[i * 3 + 1]; } x /= b - a; y /= b - a;
    if (y > h * 0.25 && y < h * 0.75 && (!best || x < best.x)) best = { a, b, x, org: g.orgPoint };
  });
  return (H.hand = best);
}
// where the light sits now (world), from the pose last put on him: past his fingertips (from the wrist through the hand, on
// by 70) and a little out from his body, so it is in his hand and not inside his sleeve
function heroWho() {
  if (typeof play === 'object' && play && play.on && play.group) return { H: play.H, P: play.poseP, group: play.group, beta: play.beta, x: play.x, z: play.z, playing: true };
  if (typeof heroSpot === 'object' && heroSpot && heroSpot.g && heroSpot.g.parent && heroSpot.H && heroSpot.P && state.mode === 'isle') {
    const s = heroSpotOf(state.isleShown); if (s) return { H: heroSpot.H, P: heroSpot.P, group: heroSpot.g, beta: s.beta, x: s.x, z: s.z, playing: false };
  }
  return null;
}
const heroFwd = () => { const W = heroWho(); return new THREE.Vector3(0, 0, 1).applyMatrix4(betaMatrix(Math.round(W ? W.beta : play.beta))); };
function heroHandAt() {
  const W = heroWho(), H = W ? W.H : play.H, P = W ? W.P : play.poseP, hd = H && heroHand(H), v = new THREE.Vector3();
  if (hd && P) {
    for (let i = hd.a; i < hd.b; i++) v.x += P[i * 3], v.y += P[i * 3 + 1], v.z += P[i * 3 + 2]; v.divideScalar(hd.b - hd.a);
    const o = hd.org * 3, d = new THREE.Vector3(v.x - P[o], v.y - P[o + 1], v.z - P[o + 2]);
    if (d.lengthSq() > 1) v.addScaledVector(d.normalize(), 70);
    const out = new THREE.Vector3(v.x, 0, v.z); if (out.lengthSq() > 1) v.addScaledVector(out.normalize(), 45);
  } else v.set(-300, 470, 60);
  return (W ? W.group : play.group).localToWorld(v);
}
// the ball while he holds it back to throw: in his palm (the hand's middle, a little on toward the fingers), not out past
// his fingertips and off to the side as the hand light sits (the user: it showed a bit right of his hand)
function heroBallHoldAt() {
  const W = heroWho(), H = W ? W.H : play.H, P = W ? W.P : play.poseP, hd = H && heroHand(H), v = new THREE.Vector3();
  if (hd && P) {
    for (let i = hd.a; i < hd.b; i++) v.x += P[i * 3], v.y += P[i * 3 + 1], v.z += P[i * 3 + 2]; v.divideScalar(hd.b - hd.a);
    const o = hd.org * 3, d = new THREE.Vector3(v.x - P[o], v.y - P[o + 1], v.z - P[o + 2]);
    if (d.lengthSq() > 1) v.addScaledVector(d.normalize(), heroBallHoldAt.on);
  } else v.set(-300, 470, 60);
  return (W ? W.group : play.group).localToWorld(v);
}
heroBallHoldAt.on = 30;
const heroSpotDir = () => heroFwd().multiplyScalar(Math.cos(0.3)).add(new THREE.Vector3(0, -Math.sin(0.3), 0)).normalize();
function heroMode() { const W = heroWho(); return W && !W.playing ? (heroLight.preview ? 'hand' : 'off') : heroLight.mode; }
const heroBallOn = () => heroMode() === 'hand' || heroLight.charge > 0.02 || !!(play && (play.mball || (play.throw && play.throw.hold)));
