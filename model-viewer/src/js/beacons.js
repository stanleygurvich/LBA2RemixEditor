/* --- Beacons: blinking lights on an object or an actor (a ship's red beacons, its white strobes, its steady red and green
   side lights), kept with its light record (rec.beacons: { at (in its model), col, pat: beacon | strobe | steady, period s,
   phase, pow, reach, size }). Each lights the place like a lamp, wears a halo at night and a small bulb always, and
   follows the thing it is on. Put on from the right-click menu, placed from the model's own shape. --- */
const beaconMeshes = new Map(), beaconSeen = new Set();
let beaconGeo = null;
const BLINK_WORDS = { steady: 'Steady', beacon: 'Pulse (a beacon)', strobe: 'Strobe (double flash)', blink: 'Blink (on, off)' };
function beaconBlink(b, t) {
  if (!b || !b.pat || b.pat === 'steady') return 1;
  const p = ((t / (b.period || 1.2)) + (b.phase || 0)) % 1;
  if (b.pat === 'blink') return p < 0.5 ? 1 : 0;
  if (b.pat === 'strobe') { const fl = s0 => { const q = p - s0; return q < 0 || q >= 0.11 ? 0 : q < 0.04 ? 1 : 1 - (q - 0.04) / 0.07; }; return Math.max(fl(0), fl(0.14)); }   // a double flash, each a burst of light that dies quickly (long enough to light what is around it)
  return p < 0.07 ? p / 0.07 : Math.max(0, 1 - (p - 0.07) / 0.4) ** 2;   // a beacon: up at once, dying away
}
function beaconBulb(key, g, b, k, w) {
  beaconSeen.add(key);
  let m = beaconMeshes.get(key);
  if (!m) {
    if (!beaconGeo) beaconGeo = new THREE.SphereGeometry(1, 12, 8);
    m = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); m.userData.beacon = true; m.raycast = () => { };
    beaconMeshes.set(key, m);
  }
  if (m.parent !== g) g.add(m);
  if (w) m.position.copy(g.worldToLocal(w.clone())); else m.position.set(...b.at); m.scale.setScalar(b.size || 40);
  const lo = (b.off ? 0.12 : !b.pat || b.pat === 'steady' ? 1 : 0.18 + 0.82 * k) * (0.45 + 0.55 * Math.min(1, b.vis ?? 1));   // an unlit lens still shows its colour, dimly; Glow softens it
  m.material.color.setRGB(b.col[0] * lo, b.col[1] * lo, b.col[2] * lo); m.visible = true;
}
function beaconSweep() {   // bulbs of beacons gone (taken off, another island) go too
  for (const [key, m] of beaconMeshes) if (!beaconSeen.has(key)) { if (m.parent) m.parent.remove(m); m.material.dispose(); beaconMeshes.delete(key); }
}
// a set of beacons for a thing, from its shape (in its own space): a red beacon on its top and one under it, out of step;
// steady white lights at its two furthest tips (a ship's fins, a tower's arms; Behaviour can make them strobe); steady side lights, red on its left, green on its right
function beaconSetFor(g) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), v = new THREE.Vector3(), P = [];
  g.traverse(o => {
    if (!o.isMesh || o.userData.beacon || !o.geometry || !o.geometry.attributes.position) return;
    const a = o.geometry.attributes.position, M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), step = Math.max(1, Math.floor(a.count / 3000));
    for (let i = 0; i < a.count; i += step) { v.fromBufferAttribute(a, i).applyMatrix4(M); P.push([v.x, v.y, v.z]); }
  });
  if (P.length < 4) return null;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H = y1 - y0, rr = p => Math.hypot(p[0] - cx, p[2] - cz), Rm = Math.max(...P.map(rr)), size = Math.max(18, Math.min(70, Rm * 0.018));
  const RED = [1, 0.12, 0.08], GREEN = [0.15, 1, 0.35], WHITE = [1, 1, 1], out = (p, d) => { const r = rr(p) || 1; return [p[0] + (p[0] - cx) / r * d, p[1], p[2] + (p[2] - cz) / r * d]; };
  const list = [];
  // the top: its highest point near the middle
  const topP = P.filter(p => rr(p) < Rm * 0.35).reduce((a, p) => !a || p[1] > a[1] ? p : a, null) || [cx, y1, cz];
  list.push({ at: [topP[0], topP[1] + size * 0.8, topP[2]], col: RED, pat: 'beacon', period: 1.3, phase: 0, pow: 1.6, reach: 0.5, size });
  // under it: the lowest point near the middle that is well off the ground (not its feet)
  const bot = P.filter(p => rr(p) < Rm * 0.7 && p[1] > y0 + H * 0.3).reduce((a, p) => !a || p[1] < a[1] ? p : a, null);   // its belly (not its legs), under the middle
  if (bot && bot[1] < y1 - H * 0.3) list.push({ at: [cx, bot[1] - size * 0.8, cz], col: RED, pat: 'beacon', period: 1.3, phase: 0.5, pow: 1.4, reach: 0.45, size });
  // its two furthest tips, in different directions
  const far = [...P].sort((a, b) => rr(b) - rr(a)), ang = p => Math.atan2(p[2] - cz, p[0] - cx), t1 = far[0];
  const t2 = far.find(p => Math.abs(((ang(p) - ang(t1) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > Math.PI * 0.4 && rr(p) > rr(t1) * 0.75);   // well round from the first
  for (const [tp, ph] of [[t1, 0], [t2, 0.5]]) if (tp) list.push({ at: out(tp, size * 1.2), col: WHITE, pat: 'steady', phase: ph, pow: 0.55, reach: 0.5, vis: 0.4, size: size * 0.8 });
  // the side lights: its front is away from its tips (fins sit at the back), red on the left, green on the right
  let fx = 0, fz = 1;
  if (t1 && t2) { const mx = (t1[0] + t2[0]) / 2 - cx, mz = (t1[2] + t2[2]) / 2 - cz, ml = Math.hypot(mx, mz); if (ml > Rm * 0.2) { fx = -mx / ml; fz = -mz / ml; } }
  const side = (sx, sz) => P.filter(p => { const r = rr(p) || 1; return ((p[0] - cx) * sx + (p[2] - cz) * sz) / r > 0.9 && p[1] > y0 + H * 0.15; }).reduce((a, p) => !a || rr(p) > rr(a) ? p : a, null);
  const lx = fz * 0.87 + fx * 0.5, lz = -fx * 0.87 + fz * 0.5, rx = -fz * 0.87 + fx * 0.5, rz = fx * 0.87 + fz * 0.5;   // a little toward the front
  const left = side(lx, lz), right = side(rx, rz);
  if (left) list.push({ at: out(left, size), col: RED, pat: 'steady', pow: 0.3, reach: 0.2, vis: 0.65, size: size * 0.7 });
  if (right) list.push({ at: out(right, size), col: GREEN, pat: 'steady', pow: 0.3, reach: 0.2, vis: 0.65, size: size * 0.7 });
  return list;
}
function toggleBeacons(th) {
  const k = tk(th), had = !!(lampCfg.inst.get(k) || {}).beacons;
  const set = had ? null : beaconSetFor(th.g); if (!had && !set) { status('No shape to put beacons on.', true); return; }
  lookEdit(had ? 'took the beacon lights off' : 'put beacon lights on', () => {
    const r = { ...(lampCfg.inst.get(k) || {}) }; if (had) delete r.beacons; else r.beacons = set;
    if (Object.keys(r).length) lampCfg.inst.set(k, r); else lampCfg.inst.delete(k);
    saveLights();
  });
  status(had ? 'Beacon lights off.' : `${set.length} beacon lights on: red beacons top and bottom, white lights on its tips, red and green side lights. Each is a light you can edit (Edit lights).`);
}
