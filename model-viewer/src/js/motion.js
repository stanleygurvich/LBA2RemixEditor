/* --- Twinsen's motion: the game's keyframes, with two layers over them.
   Crossfades: a new animation starts moving at once and is blended in from the pose he had, over 0.09–0.22 s (quick for
   jumps, punches and landings, slow into idle; Actors tab: Blend). Before, the first keyframe held him still while he
   eased into it.
   Muscles: springs driven by how he really moves (his speed and acceleration, his turning, his landing, his own bobbing
   head and chest): he leans into speeding up and back when he stops, banks into turns, his head steadies and looks into
   the turn, his arms lag a little, his ponytail and medallion swing and settle as pendulums, a landing sinks him at the
   knees and springs him back, and at rest he breathes. All offsets on top of the animation (Actors tab: Muscles, Hair
   and medallion); his 19-bone body only (others get the crossfade alone). --- */
const motionCfg = { blend: 1, muscle: 1, hair: 1, classic: 0 };   // classic 1: the game's own way (no crossfades, no muscles)
try { const j = JSON.parse(localStorage.getItem('lba2.motion') || 'null'); if (j) for (const k of Object.keys(motionCfg)) if (typeof j[k] === 'number') motionCfg[k] = j[k]; } catch { }
const saveMotion = () => { try { localStorage.setItem('lba2.motion', JSON.stringify(motionCfg)); } catch { } };
const motion = { ch: {}, blend: null, base: null, k: null, rig: null, t: 0 };
const M_R2U = 4096 / (2 * Math.PI), mClamp = (v, a) => Math.max(-a, Math.min(a, v));
function motionReset(body) { motion.ch = {}; motion.blend = null; motion.base = null; motion.k = null; motion.t = 0; motion.rig = body ? motionRig(body) : null; }
function mSpring(name, target, f, z, dt) {   // a damped spring (semi-implicit, small steps): its value
  const s = motion.ch[name] || (motion.ch[name] = { x: target, v: 0 }), w = 2 * Math.PI * f, n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (w * w * (target - s.x) - 2 * z * w * s.v) * h; s.x += s.v * h; }
  return s.x;
}
function mKick(name, dv) { const s = motion.ch[name] || (motion.ch[name] = { x: 0, v: 0 }); s.v += dv; }
function motionLand(drop) { mKick('dip', 700 + Math.min(Math.max(drop, 0), 6000) * 0.22); }   // a landing: down at the knees (harder from higher)
function motionBlendDur(gen) {
  const quick = gen === GEN.jump || gen === GEN.land || gen === GEN.land2 || gen === GEN.throw || gen === GEN.fall || (gen >= GEN.punch && gen <= GEN.punch + 2);
  return (quick ? 90 : gen === GEN.idle ? 220 : 160) * motionCfg.blend;
}
// his body's bones, by the records that drive them (record i turns group i + 1)
function motionRig(body) {
  const G = body.groups; if (!G || G.length < 19) return null;
  const ok = G[2].parent === 1 && G[3].parent === 2 && G[8].parent === 2 && G[11].parent === 2 && G[14].parent === 3 && G[15].parent === 14 && G[16].parent === 15 && G[17].parent === 3 && G[18].parent === 17;
  return ok ? { hips: 0, pelvis: 1, chest: 2, armA: 3, armB: 5, thighA: 7, shinA: 8, footA: 9, thighB: 10, shinB: 11, footB: 12, head: 13, hair1: 14, hair2: 15, chain: 16, hairPt: G[15].orgPoint, chestPt: G[17].orgPoint } : null;
}
// this frame's bones: the animation, crossfaded, with the muscles over it (dt in seconds)
function heroMotionGroups(dt) {
  if (motionCfg.classic) { const g = heroGroups(); motion.base = g.map(x => ({ ...x })); motion.blend = null; return g; }   // classic: the keyframes alone
  const base = heroGroups().map(g => ({ type: g.type, a: g.a, b: g.b, c: g.c }));
  const B = motion.blend;
  if (B && B.from && B.dur > 0) {
    B.t += dt * 1000; const u = Math.min(B.t / B.dur, 1), f = u * u * (3 - 2 * u);
    const ang = (x, y) => { let d = (y - x) % 4096; if (d >= 2048) d -= 4096; else if (d < -2048) d += 4096; return x + d * f; };
    for (let i = 0; i < base.length; i++) {
      const p = B.from[i], g = base[i]; if (!p || p.type !== g.type) continue;
      if (g.type & 1) { g.a = p.a + (g.a - p.a) * f; g.b = p.b + (g.b - p.b) * f; g.c = p.c + (g.c - p.c) * f; }
      else { g.a = ang(p.a, g.a); g.b = ang(p.b, g.b); g.c = ang(p.c, g.c); }
    }
    if (u >= 1) motion.blend = null;
  } else motion.blend = null;
  motion.base = base.map(g => ({ ...g }));   // (the next crossfade starts here: without the muscles, they keep going on their own)
  const R = motion.rig, mu = motionCfg.muscle, hr = motionCfg.hair;
  if (!R || (mu <= 0 && hr <= 0) || !(dt > 0)) return base;
  const sdt = Math.min(dt, 0.05), now = performance.now() / 1000;
  // how he moves: velocity and acceleration (smoothed: the keyframes step), turning rate, in his own frame
  const K = motion.k || (motion.k = { px: play.x, py: play.y, pz: play.z, vx: 0, vz: 0, ax: 0, az: 0, pb: play.beta, tr: 0, pts: {} });
  let vx = (play.x - K.px) / sdt, vz = (play.z - K.pz) / sdt; K.px = play.x; K.pz = play.z;
  if (Math.hypot(vx, vz) > 20000) { vx = K.vx; vz = K.vz; }   // a jump in place (a teleport): not a speed
  const sv = 1 - Math.exp(-sdt * 14), nvx = K.vx + (vx - K.vx) * sv, nvz = K.vz + (vz - K.vz) * sv, sa = 1 - Math.exp(-sdt * 10);
  K.ax += ((nvx - K.vx) / sdt - K.ax) * sa; K.az += ((nvz - K.vz) / sdt - K.az) * sa; K.vx = nvx; K.vz = nvz;
  let db = play.beta - K.pb; db = ((db + 2048) % 4096 + 4096) % 4096 - 2048; K.pb = play.beta; K.tr += (db / sdt - K.tr) * sa;
  const e = betaMatrix(Math.round(play.beta)).elements, fx = e[8], fz = e[10], rx = e[0], rz = e[2];   // his forward (+z) and his +x, in the world
  const accF = K.ax * fx + K.az * fz, accS = K.ax * rx + K.az * rz;
  // a point of his body (last frame's pose, in the world): its acceleration in his frame (forward, side, up)
  const pointAcc = (name, pi) => {
    const P = play.poseP, g = play.group; if (!P || !g || pi * 3 + 2 >= P.length) return [0, 0, 0];
    const w = new THREE.Vector3(P[pi * 3], P[pi * 3 + 1], P[pi * 3 + 2]).applyMatrix4(g.matrixWorld);
    const s = K.pts[name] || (K.pts[name] = { p: w.clone(), v: new THREE.Vector3(), a: new THREE.Vector3() });
    const v = w.clone().sub(s.p).divideScalar(sdt); s.p.copy(w);
    if (v.length() > 20000) v.copy(s.v);
    const nv = s.v.clone().lerp(v, 1 - Math.exp(-sdt * 16)); s.a.lerp(nv.clone().sub(s.v).divideScalar(sdt), 1 - Math.exp(-sdt * 12)); s.v.copy(nv);
    return [s.a.x * fx + s.a.z * fz, s.a.x * rx + s.a.z * rz, s.a.y];
  };
  const add = (i, k, v) => { const g = base[i] || (base[i] = { type: 0, a: 0, b: 0, c: 0 }); if (!(g.type & 1)) g[k] += v; };
  if (mu > 0) {
    const idle = play.anim && play.anim.gen === GEN.idle;
    const lean = mSpring('lean', mClamp(accF * 0.018, 110) * mu, 2.4, 0.55, sdt);    // into speeding up, back when stopping
    const bank = mSpring('bank', mClamp(-accS * 0.02, 90) * mu, 2.2, 0.6, sdt);      // into the turn (toward where it pulls him)
    const look = mSpring('look', mClamp(K.tr * 0.12, 230) * mu, 3.2, 0.75, sdt);     // his head into the turn
    const arm = mSpring('arm', mClamp(accF * 0.014, 80) * mu, 2.8, 0.4, sdt);        // his arms a little behind
    const breath = Math.sin(now * 2 * Math.PI * 0.28) * 7 * mu * (idle ? 1 : 0.3);
    add(R.pelvis, 'a', lean * 0.35); add(R.chest, 'a', lean * 0.65 + breath); add(R.pelvis, 'c', bank * 0.4); add(R.chest, 'c', bank * 0.6);
    add(R.head, 'a', -lean * 0.55 - breath * 0.5); add(R.head, 'b', look); add(R.head, 'c', -bank * 0.5);
    add(R.armA, 'a', arm); add(R.armB, 'a', arm);
    // a landing: down at the knees and up again (the hips sink, the legs bend to keep the feet where they are)
    const dip = Math.min(Math.max(mSpring('dip', 0, 3.2, 0.42, sdt), 0), 220) * mu;
    if (dip > 0.5) {
      const th = Math.sqrt(2 * dip / 386) * M_R2U, h = base[R.hips];
      if (h && (h.type & 1)) h.b -= dip;
      add(R.thighA, 'a', -th); add(R.thighB, 'a', -th); add(R.shinA, 'a', 2 * th); add(R.shinB, 'a', 2 * th); add(R.footA, 'a', -th); add(R.footB, 'a', -th);
      add(R.chest, 'a', dip * 0.5);
    }
  }
  if (hr > 0) {
    // the ponytail: a two-link pendulum hung from the back of his head, lagging behind what his head does
    const [hF, hS, hY] = pointAcc('hair', R.hairPt);
    const h1 = mSpring('hair1', mClamp((hF - hY * 0.5) * 0.03, 380) * hr, 1.7, 0.22, sdt), s1 = mSpring('hairS', mClamp(hS * 0.03, 300) * hr, 1.6, 0.22, sdt);
    const h2 = mSpring('hair2', h1 * 0.75, 2.3, 0.28, sdt), s2 = mSpring('hairS2', s1 * 0.75, 2.2, 0.28, sdt);
    add(R.hair1, 'a', h1); add(R.hair1, 'b', s1); add(R.hair2, 'a', h2 * 0.6); add(R.hair2, 'b', s2 * 0.6);
    // the medallion on its chain, from his chest
    const [cF, cS] = pointAcc('chest', R.chestPt);
    add(R.chain, 'a', mSpring('med', mClamp(cF * 0.03, 300) * hr, 1.9, 0.18, sdt)); add(R.chain, 'c', mSpring('medS', mClamp(-cS * 0.03, 300) * hr, 1.9, 0.18, sdt));
  }
  return base;
}

{ const el = opt('lpMoStyle'); el.value = String(motionCfg.classic ? 1 : 0); el.addEventListener('change', () => { motionCfg.classic = +el.value; motion.blend = null; motion.ch = {}; saveMotion(); for (const id of ['lpMoBlend', 'lpMoMuscle', 'lpMoHair']) opt(id).disabled = !!motionCfg.classic; }); for (const id of ['lpMoBlend', 'lpMoMuscle', 'lpMoHair']) opt(id).disabled = !!motionCfg.classic; }
for (const [id, k] of [['lpMoBlend', 'blend'], ['lpMoMuscle', 'muscle'], ['lpMoHair', 'hair']]) {
  const el = opt(id), val = opt(id + 'Val'), show = () => { el.value = Math.round(motionCfg[k] * 100); val.textContent = Math.round(motionCfg[k] * 100) + '%'; };
  show(); el.addEventListener('input', () => { motionCfg[k] = +el.value / 100; show(); saveMotion(); });
}

// advance by dt ms; returns the root step made (model space) and the turn, whether a gravity keyframe is playing, and
// the keyframes reached (their actions: steps, sounds)
function heroAdvance(dt) {
  const A = play.anim, out = { d: [0, 0, 0], turn: 0, grav: false, master: false, reached: [] }; if (!A) return out;
  const a = A.a; let rem = dt;
  if (A.fire0) { A.fire0 = false; out.reached.push(0); }   // its first keyframe's actions (a sound, a step) as it starts
  for (let guard = 0; guard < 64 && rem > 0 && !A.done; guard++) {
    if (play.throw && play.throw.hold && A.gen === GEN.throw && A.next === play.throw.fr) {   // winding up: held just short of the release
      const cap = Math.max(a.frames[A.next].time, 1) * 0.85; if (A.t >= cap) break; rem = Math.min(rem, cap - A.t);
    }
    const fr = a.frames[A.next], dur = Math.max(fr.time, 1), room = dur - A.t, take = Math.min(rem, room), f = (A.t + take) / dur;
    out.grav = out.grav || !!(fr.master & 2); out.master = out.master || !!(fr.master & 1);
    for (let k = 0; k < 3; k++) { const v = fr.step[k] * f; out.d[k] += v - A.step[k]; A.step[k] = v; }
    if (fr.master & 1) { const v = sext12(fr.turn[1]) * f; out.turn += v - A.rot; A.rot = v; }
    A.t += take; rem -= take;
    if (A.t >= dur - 1e-6) {   // the keyframe reached
      A.t = 0; A.step = [0, 0, 0]; A.rot = 0; A.last = A.next; A.from = null; out.reached.push(A.next);
      if (A.next + 1 >= a.nbFrames) { if (A.once) { A.done = true; A.t = Math.max(a.frames[A.next].time, 1); } else A.next = a.loop; }
      else A.next++;
    }
  }
  return out;
}
// the ground triangle's word under a point (the game's left/right test), or null
function groundWord(P, wx, wz) {
  const cx = Math.floor(wx / SECTION), cz = Math.floor(wz / SECTION), sec = sectionAt(P, cx, cz); if (!sec) return null;
  const lx = (wx - cx * SECTION) / SQUARE, lz = (wz - cz * SECTION) / SQUARE, x = Math.min(Math.floor(lx), 63), z = Math.min(Math.floor(lz), 63), fx = lx - x, fz = lz - z;
  const i = (z * 64 + x) * 2, sens = (sec.grd[i] >>> 16) & 1;
  return sec.grd[i + (sens ? (fx + fz <= 1 ? 0 : 1) : (fz >= fx ? 0 : 1))];
}
// can he stand there: ground under it, not blocked, not water
function standable(P, x, z) {
  const w = groundWord(P, x, z); if (w === null) return false;
  if ((w >>> 17) & 1) return false;
  const cj = (w >>> 12) & 15; return cj !== 1 && cj !== 15 && cj !== 9 && cj !== 13;
}
// the objects' ZV boxes in world space (as the game collides with them), once per play; [7] is the object
function playBoxes(isle) {
  const out = [];
  for (const sec of isle.parsed.sections) for (const d of sec.decors) {
    if (editorHidden.has(d)) continue;
    const b = d.box, ox = sec.cx * SECTION, oz = sec.cz * SECTION;
    out.push([ox + b[0], b[1], oz + b[2], ox + b[3], b[4], oz + b[5], 0, d]);
  }
  // the kits' parts (the editor's own objects): the boxes a part carries (a dock: its deck to walk on, its posts and railing
  // to bump into), else its whole box, as the game's objects have
  if (typeof kitEdit === 'object' && kitEdit && kitEdit.groupOf && isleLayers.kits && isleLayers.kits.visible !== false) {
    islandRoot.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(islandRoot.matrixWorld).invert(), M = new THREE.Matrix4(), v = new THREE.Vector3(), bb = new THREE.Box3();
    for (const g of kitEdit.groupOf.values()) for (const c of g.children) {
      const part = c.userData.part; if (!part) continue;
      M.multiplyMatrices(inv, c.matrixWorld);
      if (Array.isArray(part.boxes) && part.boxes.length) for (const q of part.boxes) {
        bb.makeEmpty(); for (let k = 0; k < 8; k++) bb.expandByPoint(v.set(k & 1 ? q[3] : q[0], k & 2 ? q[4] : q[1], k & 4 ? q[5] : q[2]).applyMatrix4(M));
        out.push([bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z, 0, null]);
      } else { bb.setFromObject(c); if (bb.isEmpty()) continue; bb.applyMatrix4(inv); out.push([bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z, 0, null]); }
    }
  }
  return out;
}
// a move from (x, y, z) by (dx, dz): people and objects first (step onto objects up to 128, or be stopped), then the ground
function heroTryMove(x, y, z, dx, dz) {
  const P = state.isleShown.parsed, r = play.H.r, h = play.H.h, nx = x + dx, nz = z + dz;
  for (const A of play.actors || []) {   // people: a cylinder each; walking away from one is always fine
    if (!A.r || !A.grp.visible || A.dead) continue;
    if (y + h <= A.y || y >= A.y + A.h) continue;
    const rr = (r + A.r) ** 2, d1 = (nx - A.x) ** 2 + (nz - A.z) ** 2;
    if (d1 < rr && d1 < (x - A.x) ** 2 + (z - A.z) ** 2) return null;
  }
  let top = null;
  for (const b of play.boxes) {
    if (nx + r <= b[0] || nx - r >= b[3] || nz + r <= b[2] || nz - r >= b[5]) continue;
    if (y + h <= b[1]) continue;   // under it
    if (y > b[4] + 1) { if (y - b[4] < 400) top = Math.max(top ?? -1e9, b[4] + 1); continue; }   // above it: a step down onto it holds him (a dock below the cliff's edge)
    if (y >= b[4] - 128) { top = Math.max(top ?? -1e9, b[4] + 1); continue; }   // steps onto it
    return null;   // stopped by it
  }
  if (!standable(P, nx, nz)) {
    if (top === null) return null;   // over blocked ground or water: only on an object
  }
  return { x: nx, z: nz, top };
}
// what holds him up at a point: the ground or the top of an object he stands over (not above his feet + 128)
function supportAt(x, y, z) {
  const P = state.isleShown.parsed, r = play.H.r; let s = groundHeight(P, x, z) ?? -1e9, on = null;
  for (const b of play.boxes) if (x + r > b[0] && x - r < b[3] && z + r > b[2] && z - r < b[5] && b[4] <= y + 128 && b[4] + 1 > s) { s = b[4] + 1; on = b; }
  return { s, on };
}

/* the game's sounds: SAMPLES.HQR entries are WAV files; played through Web Audio, decoded once */
const sfx = { ctx: null, out: null, bufs: new Map(), muted: false };
function sfxInit() {
  if (!sfx.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; sfx.ctx = new C(); sfx.out = sfx.ctx.createGain(); sfx.out.gain.value = 0.8; sfx.out.connect(sfx.ctx.destination); }
  if (sfx.ctx.state === 'suspended') sfx.ctx.resume();
  return sfx.ctx;
}
function sfxBuf(n) {
  let p = sfx.bufs.get(n);
  if (!p) {
    const e = state.samples && state.samples[n];
    if (!e || e.empty || e.error) p = Promise.resolve(null);
    else { const d = hqrEntryData(e); p = d ? sfx.ctx.decodeAudioData(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)).catch(() => imaWav(d)) : Promise.resolve(null); }
    sfx.bufs.set(n, p);
  }
  return p;
}
// WAV in IMA ADPCM (format 17), which browsers don't decode: a few of the game's sounds
const IMA_STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const IMA_IDX = [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8];
function imaWav(d) {
  try {
    const dv = new DataView(d.buffer, d.byteOffset, d.byteLength); let p = 12, fmt = null, data = null;
    while (p + 8 <= d.length) { const id = String.fromCharCode(d[p], d[p + 1], d[p + 2], d[p + 3]), len = dv.getUint32(p + 4, true); if (id === 'fmt ') fmt = p + 8; else if (id === 'data') { data = [p + 8, Math.min(len, d.length - p - 8)]; break; } p += 8 + len + (len & 1); }
    if (!fmt || !data || dv.getUint16(fmt, true) !== 17) return null;
    const ch = dv.getUint16(fmt + 2, true), rate = dv.getUint32(fmt + 4, true), align = dv.getUint16(fmt + 12, true); if (ch < 1 || ch > 2 || !align) return null;
    const per = (align - 4 * ch) * 2 / ch + 1, blocks = Math.ceil(data[1] / align), end = data[0] + data[1], out = [...Array(ch)].map(() => new Float32Array(blocks * per));
    let total = 0;   // (the last block is usually partial: decoded as far as it goes)
    for (let b = 0; b < blocks; b++) {
      const q = data[0] + b * align, pred = [], idx = []; if (q + 4 * ch > end) break;
      for (let c = 0; c < ch; c++) { pred[c] = dv.getInt16(q + 4 * c, true); idx[c] = Math.min(88, d[q + 4 * c + 2]); out[c][b * per] = pred[c] / 32768; }
      const n = [...Array(ch)].fill(1);
      for (let k = q + 4 * ch; k + 4 * ch <= Math.min(q + align, end); k += 4 * ch) for (let c = 0; c < ch; c++) for (let j = 0; j < 4; j++) {
        const byte = d[k + 4 * c + j];
        for (const nib of [byte & 15, byte >> 4]) {
          const st = IMA_STEP[idx[c]]; let dd = st >> 3; if (nib & 4) dd += st; if (nib & 2) dd += st >> 1; if (nib & 1) dd += st >> 2;
          pred[c] = Math.max(-32768, Math.min(32767, pred[c] + (nib & 8 ? -dd : dd))); idx[c] = Math.max(0, Math.min(88, idx[c] + IMA_IDX[nib]));
          if (n[c] < per) out[c][b * per + n[c]++] = pred[c] / 32768;
        }
      }
      total = b * per + n[0];
    }
    if (!total) return null;
    const buf = sfx.ctx.createBuffer(ch, total, rate); out.forEach((a, c) => buf.copyToChannel(a.subarray(0, total), c)); return buf;
  } catch { return null; }
}
const sfxRate = (freq, decal) => { let f = freq || 0x1000; if (decal) f = f - decal / 2 + Math.random() * decal; return Math.max(0.25, Math.min(4, f / 0x1000)); };
// play sample n (vol 0–127, as the game's); resolves to a handle, or null
async function sfxPlay(n, o = {}) {
  if ((!play.on && !o.any) || sfx.muted || n < 0 || !state.samples || !sfxInit()) return null;
  const b = await sfxBuf(n); if (!b || (!play.on && !o.any)) return null;
  const src = sfx.ctx.createBufferSource(); src.buffer = b; src.loop = !!o.loop; src.playbackRate.value = o.rate || 1;
  const g = sfx.ctx.createGain(); g.gain.value = Math.max(0, Math.min(1, (o.vol ?? 127) / 127)); src.connect(g);
  let node = g; if (o.pan && sfx.ctx.createStereoPanner) { const pn = sfx.ctx.createStereoPanner(); pn.pan.value = o.pan; g.connect(pn); node = pn; }
  node.connect(sfx.out); src.start();
  const h = { src, g }; src.onended = () => { h.ended = true; }; return h;
}
const sfxStop = h => { if (h && !h.ended) try { h.src.stop(); } catch { } };
// FILE3D with each animation's actions (FICHE.CPP: after the slot, the block's size, the ANIM.HQR number, the number of
// actions, then the actions: a type, the keyframe it fires on, and its values)
const F_SIZE = { 5: 2, 6: 3, 7: 5, 8: 12, 9: 8, 10: 10, 11: 8, 12: 12, 13: 3, 14: 13, 15: 1, 16: 1, 17: 1, 18: 16, 19: 16, 20: 12, 21: 12, 22: 10, 23: 17,
  26: 8, 27: 9, 28: 2, 29: 1, 30: 8, 31: 1, 32: 2, 33: 1, 34: 1, 35: 0, 36: 4, 37: 1, 38: 1, 39: 8, 40: 9, 41: 9, 42: 1 };   // bytes after the type (FICHE.CPP GereAnimAction)
function file3dActions() {
  if (play.f3act !== undefined) return play.f3act;
  play.f3act = null;
  try {
    const data = hqrEntryData(state.ress[44]), dv = new DataView(data.buffer, data.byteOffset, data.byteLength), n = dv.getUint32(0, true) / 4, out = [];
    for (let i = 0; i < n; i++) {
      let p = dv.getUint32(i * 4, true); const slots = new Map();
      for (let guard = 0; p < data.byteLength && guard < 1000; guard++) {
        const cmd = data[p++]; if (cmd === 255) break;
        if (cmd === 3) {
          const slot = dv.getUint16(p, true); p += 2; const size = data[p] || 1, end = p + size, acts = [];
          let q = p + 3, nb = data[q++] || 0;
          for (let k = 0; k < nb && q < end; k++) {
            const t = data[q], len = F_SIZE[t]; if (len === undefined) break;
            const fr = data[q + 1], v = q + 2;
            if (t === 15 || t === 16 || t === 17 || t === 29) acts.push({ t, fr });
            else if (t === 5) acts.push({ t, fr, force: (data[v] << 24) >> 24 });   // F_HIT: the blow's force
            else if (t === 9) acts.push({ t, fr, yOff: dv.getInt16(v, true), alpha: dv.getInt16(v + 2, true), speed: dv.getInt16(v + 4, true), poids: data[v + 6] });   // F_THROW_MAGIC
            else if (t === 6) acts.push({ t, fr, s: dv.getInt16(v, true) });
            else if (t === 7) acts.push({ t, fr, s: dv.getInt16(v, true), decal: dv.getInt16(v + 2, true) });
            else if (t === 39) acts.push({ t, fr, s: dv.getInt16(v, true), decal: dv.getInt16(v + 2, true), vol: data[v + 4], freq: dv.getInt16(v + 5, true) });
            else if (t === 26) acts.push({ t, fr, x: dv.getInt16(v, true), y: dv.getInt16(v + 2, true), z: dv.getInt16(v + 4, true), flow: data[v + 6] });   // F_FLOW_3D: a flow from a point
            else if (t === 40) acts.push({ t, fr, x: dv.getInt16(v, true), y: dv.getInt16(v + 2, true), z: dv.getInt16(v + 4, true), imp: dv.getInt16(v + 6, true) });   // F_IMPACT_3D: an impact there
            q += 1 + len;
          }
          if (!slots.has(slot)) slots.set(slot, acts);
          p = end;
        } else { p++; p += data[p] || 1; }
      }
      out.push(slots);
    }
    play.f3act = out;
  } catch { play.f3act = null; }
  return play.f3act;
}
// the sound under his feet: the object he stands on (its CodeJeu's low four bits), or the ground triangle's footstep sound
function footSound() {
  const sup = play.sup; if (sup && sup.on && sup.on[7]) return sup.on[7].codeJeu & 15;
  const w = groundWord(state.isleShown.parsed, play.x, play.z); return w === null ? 0 : (w >>> 8) & 15;
}
function heroActions(reached) {
  if (!reached.length) return;
  const A = play.anim, F = file3dActions(); if (!F || !A) return;
  const acts = F[A.rec] && F[A.rec].get(A.slot); if (!acts) return;
  for (const k of reached) for (const c of acts) {
    if (c.fr !== k) continue;
    if (c.t === 9) { if (!play.room) magicThrow(c); continue; }
    if (c.t === 5 || c.t === 17) { play.melee = { force: c.t === 5 ? Math.max(0, c.force) : HAND_FORCE[heroLight.magic] ?? 5, anim: play.anim }; continue; }   // the blow is live from this frame (OK_HIT)   // the Magic Ball leaves his hand
    if (c.t === 26 || c.t === 40) { fxAnimAct(c, play.x, play.y, play.z, play.beta); continue; }   // (effects.js)
    if (!state.samples) continue;
    if (c.t === 29) { sfxPlay(heroLight.magic === 3 ? 1 : 0, {}); continue; }   // its sound (fire at the fourth level)
    if (c.t === 15 || c.t === 16) { const s = play.room ? roomFootSound() : footSound(); if (s) sfxPlay(s + (c.t === 15 ? (play.room ? 60 : 30) : (play.room ? 75 : 45)), { rate: sfxRate(0x1000, 1000), vol: 100 }); }
    else if (c.t === 6) sfxPlay(c.s, {});
    else if (c.t === 7) sfxPlay(c.s, { rate: sfxRate(0x1000, c.decal) });
    else if (c.t === 39) sfxPlay(c.s, { rate: sfxRate(c.freq, c.decal), vol: c.vol || 127 });
  }
}
/* the scene he is in (the section under him): its ambience and music */
function playSceneOf(x, z) {
  const isle = state.isleShown, cx = Math.floor(x / SECTION), cz = Math.floor(z / SECTION);
  const all = islandScenes(isle.name).filter(sc => sc.cubeX === cx && sc.cubeY === cz);
  return (isle.sceneChoice && all.find(q => String(q.num) === String(isle.sceneChoice))) || all[0] || null;
}
function sceneHead(sc) {
  try { return sceneHeadView(sc); } catch { return null; }
}
function ambienceStop() { const a = play.amb; play.amb = null; if (a) for (const h of a.loops) sfxStop(h); }
function ambienceStart(sc) {
  ambienceStop(); if (!sc || !state.samples || !state.sceneHqr) return;
  const dv = sceneHead(sc); if (!dv || dv.byteLength < 56) return;
  const amb = { list: [], min: dv.getInt16(51, true), ecart: dv.getInt16(53, true), next: performance.now() + 1500 + Math.random() * 2000, played: 0, loops: [] };
  for (let n = 0; n < 4; n++) { const o = 11 + n * 10; amb.list.push({ s: dv.getInt16(o, true), repeat: dv.getInt16(o + 2, true), rnd: dv.getInt16(o + 4, true), freq: dv.getInt16(o + 6, true), vol: dv.getInt16(o + 8, true) }); }
  play.amb = amb;
  for (const a of amb.list) if (a.s >= 0 && a.repeat === 0)   // a repeat of 0: it loops all the time
    sfxPlay(a.s, { loop: true, vol: a.vol || 127, rate: sfxRate(a.freq, 0) }).then(h => { if (h) { if (play.amb === amb) amb.loops.push(h); else sfxStop(h); } });
}
function ambienceFrame(now) {
  const amb = play.amb; if (!amb || amb.min < 0 || now < amb.next) return;
  let k = Math.floor(Math.random() * 4);
  for (let n = 0; n < 4; n++, k = (k + 1) & 3) {
    if (amb.played & (1 << k)) continue;
    amb.played |= 1 << k; if (amb.played === 15) amb.played = 0;
    const a = amb.list[k]; if (a.s >= 0 && a.repeat !== 0) { sfxPlay(a.s, { vol: a.vol || 127, rate: sfxRate(a.freq, a.rnd), pan: Math.random() * 1.6 - 0.8 }); break; }
  }
  amb.next = now + (Math.random() * Math.max(amb.ecart, 0) + Math.max(amb.min, 1)) * 1000;
}
// the scene's jingle number → the Music folder (MUSIC.CPP TrackCD and ListJingle; GOG: trackN.ogg, jadpcmNN.ogg)
function musicName(n) {
  if (n < 0 || n >= 25) return null;
  if (n <= 4) return `TRACK${n + 1}.OGG`; if (n === 5) return 'JADPCM01.OGG'; if (n === 6) return 'TRACK6.OGG';
  if (n <= 23) return `JADPCM${String(n - 5).padStart(2, '0')}.OGG`; return 'LOGADPCM.OGG';
}
async function musicFor(sc) {
  const dv = sc && sceneHead(sc); if (!dv || dv.byteLength < 56) return;
  const name = musicName(dv.getUint8(55)); if (!name || name === play.musicName) return;   // 255: the music goes on
  const f = state.music && state.music.get(name); if (!f) return;
  play.musicName = name;
  try {
    const blob = f instanceof Blob ? f : new Blob([await f.arrayBuffer()], { type: 'audio/ogg' });
    if (!play.on || play.musicName !== name) return;
    musicStop(true);
    const el = new Audio(URL.createObjectURL(blob)); el.loop = true; el.volume = 0; el.muted = sfx.muted; play.music = el;
    el.play().catch(() => { });
    const t0 = performance.now(), fade = () => { if (play.music !== el) return; el.fade = Math.min(1, (performance.now() - t0) / 3000); el.volume = el.fade * musicVol(); if (el.fade < 1) requestAnimationFrame(fade); };
    fade();
  } catch { }
}
function musicStop(keepName) { const el = play.music; play.music = null; if (!keepName) play.musicName = null; if (el) { el.pause(); URL.revokeObjectURL(el.src); } }
// the music's level while playing (the HUD's slider, 0–100%, remembered; 50% is how loud it always was)
let musicLevel = 50;
try { const j = localStorage.getItem('lba2.musicVol'); if (j !== null && +j >= 0 && +j <= 100) musicLevel = +j; } catch { }
const musicVol = () => musicLevel / 100;
function musicLevelUi() { opt('playMusic').value = musicLevel; opt('playMusicVal').textContent = musicLevel + '%'; }
function setMusicLevel(v) {
  musicLevel = Math.max(0, Math.min(100, Math.round(v))); try { localStorage.setItem('lba2.musicVol', String(musicLevel)); } catch { }
  const el = play.music; if (el) el.volume = (el.fade ?? 1) * musicVol();   // mid fade-in: the fade goes on to the new level
  musicLevelUi();
}
opt('playMusic').addEventListener('input', e => setMusicLevel(+e.target.value));
for (const ev of ['change', 'pointerup']) opt('playMusic').addEventListener(ev, e => e.target.blur());   // the keys go back to Twinsen
musicLevelUi();
function playSounds(now) {
  const sc = playSceneOf(play.x, play.z);
  if (sc !== play.scene) { play.scene = sc; ambienceStart(sc); musicFor(sc); }
  ambienceFrame(now);
  // rain: its own sample (SAMPLE_RAIN 13 at VOLUME_RAIN 70) while it rains
  const raining = rainCfg && rainCfg.rain > 0.05 && lightCfg.on;
  if (raining && !play.rainSnd && !play.rainWait) { play.rainWait = true; sfxPlay(13, { loop: true, vol: 70 * Math.min(1, rainCfg.rain * 1.5), rate: sfxRate(0x1000, 300) }).then(h => { play.rainWait = false; if (play.on && h) play.rainSnd = h; else sfxStop(h); }); }
  else if (!raining && play.rainSnd) { sfxStop(play.rainSnd); play.rainSnd = null; }
}
function soundsStop() { ambienceStop(); musicStop(); sfxStop(play.rainSnd); play.rainSnd = null; play.scene = null; }

/* people near him come alive: their own copy of their model, playing their animation where they stand */
const LIVE_MAX = 14, LIVE_NEAR = 16000;
function actorPlayAnim(o, f3) {
  const pick = slot => { const a = f3 && f3.anims.find(x => x.slot === slot), e = a && state.anims.find(x => x.index === a.anim); return e ? e.anim : null; };
  let a = pick(o.anim);
  if (a) { let s = 0; for (const fr of a.frames) s += Math.abs(fr.step[0]) + Math.abs(fr.step[2]); if (s > 150) a = pick(0) || null; }   // a walk where they stand: their idle instead
  return a && a.nbFrames > 1 ? a : null;
}
function playActorsInit() {
  play.actors = []; play.hidden = [];
  const layer = isleLayers.actors; if (!layer) return;
  for (const grp of layer.children) {
    const o = grp.userData && grp.userData.actor; if (!o || o.hero) continue;
    if (o.flags & OBJ_INVISIBLE) { if (grp.visible) { grp.visible = false; play.hidden.push(grp); } continue; }   // not there when the scene starts
    const A = { grp, o, sc: grp.userData.scene, x: grp.position.x, y: grp.position.y, z: grp.position.z, r: 0, h: 0, bodyNum: null, anim: null, live: null,
      life: o.life, life0: o.life, armour: o.armour, noHit: !!(o.flags & NO_CHOC), dead: false, rag: null, f3: null };
    if (o.flags & SPRITE_3D) { A.r = 150; A.h = 600; }
    else {
      const f3 = state.file3d && state.file3d[o.file3d], b = f3 && (f3.bodies.find(x => x.slot === o.body) || f3.bodies[0]), m = actorModel(o);
      if (b && m) {
        const bb = m.body.header.bbox; A.bodyNum = b.body; A.anim = actorPlayAnim(o, f3); A.f3 = f3;
        A.r = Math.max(80, Math.min(450, ((bb[1] - bb[0]) + (bb[5] - bb[4])) / 4)); A.h = Math.max(300, bb[3] - bb[2]);
      }
    }
    play.actors.push(A);
  }
}
function liveOn(A) {
  const H = heroMeshes(A.bodyNum); if (!H) { A.anim = null; return; }
  const keep = A.grp.children.filter(c => c.visible); keep.forEach(c => { c.visible = false; });
  A.grp.add(H.group);
  A.live = { H, keep, P: { a: A.anim, last: 0, next: Math.min(1, A.anim.nbFrames - 1), t: Math.random() * Math.max(A.anim.frames[1 % A.anim.nbFrames].time, 1) } };
}
function liveOff(A) {
  const L = A.live; if (!L) return; A.live = null;
  A.grp.remove(L.H.group); L.H.group.traverse(c => { if (c.geometry && c.geometry !== unitSphere) c.geometry.dispose(); });
  L.keep.forEach(c => { c.visible = true; });
}
const _paFr = new THREE.Frustum(), _paM = new THREE.Matrix4(), _paS = new THREE.Sphere();
function playActorsFrame(dt) {
  camera.updateMatrixWorld(); _paFr.setFromProjectionMatrix(_paM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  play.posed = 0;
  const near = play.actors.filter(A => A.anim && A.grp.visible && !A.rag).map(A => [A, (A.x - play.x) ** 2 + (A.z - play.z) ** 2]).filter(q => q[1] < LIVE_NEAR ** 2).sort((p, q) => p[1] - q[1]).slice(0, LIVE_MAX).map(q => q[0]);
  const want = new Set(near);
  for (const A of play.actors) if (A.live && !want.has(A) && !A.rag) liveOff(A);
  for (const A of near) {
    if (!A.live) liveOn(A); const L = A.live; if (!L) continue;
    const P = L.P, a = P.a; let rem = dt;
    for (let g = 0; g < 32 && rem > 0; g++) {
      const dur = Math.max(a.frames[P.next].time, 1), take = Math.min(rem, dur - P.t); P.t += take; rem -= take;
      if (P.t >= dur - 1e-6) {
        P.t = 0; P.last = P.next;
        if (P.once && P.next + 1 >= a.nbFrames) { L.P = { a: A.anim, last: 0, next: Math.min(1, A.anim.nbFrames - 1), t: 0 }; break; }   // a flinch played out: back to what they were doing
        P.next = P.next + 1 >= a.nbFrames ? a.loop : P.next + 1;
      }
    }
    // in view (or near it: their shadow may reach in), else left as they were till they come back
    const hh = Math.max(A.h, 300); _paS.center.set(A.x, A.y + hh / 2, A.z); _paS.radius = hh * 2.5 + 300;
    if (L.pose && !_paFr.intersectsSphere(_paS)) continue;
    L.pose = poseBody(L.H.body, animGroupsAt(a, P.last, P.next, Math.min(P.t / Math.max(a.frames[P.next].time, 1), 1))); heroPose(L.H, L.pose); play.posed++;
  }
}
function playActorsStop() {
  for (const A of play.actors || []) { if (A.rag) ragEnd(A); liveOff(A); }
  for (const g of play.hidden || []) g.visible = true;
  play.actors = []; play.hidden = [];
}

