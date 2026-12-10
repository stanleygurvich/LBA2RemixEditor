/* --- Hits and deaths (OBJECT.CPP HitObj / InitHitExtraPof, FICHE.CPP F_HIT, PERSO.CPP: at 0 life a person is gone) ---
   A blow (his punch's F_HIT / F_HIT_TWINSEN frame: his box pushed 200 ahead; or the Magic Ball) hurts someone whose armour
   is at most its force and under 51 (NO_CHOC: never): force − armour off their life, a star for every 5 of it (at most 5)
   from the top of their head, and a flinch (their hit animation, GEN 6 or 22). At 0 they die: the death sample, and in the
   game they are simply gone. Here, unless Classic is chosen, they go limp and fall: a ragdoll of their own body parts
   (each part's pivot and middle a point, the points of a part held at their distances, a little muscle left between a
   part and its parent), falling, landing on the ground and objects, sliding to a stop, while they fade through a screen
   door and stars rise out of them. --- */
const HAND_FORCE = [8, 18, 28, 38, 38], BALL_FORCE = [10, 20, 30, 40, 40];   // DEGATS_HAND_LVL_1–4 / DEGATS_BALLE: by his magic's level (Sendell's blue as the fourth)
const NO_CHOC = 1 << 17;
const deathCfg = { classic: false };
try { deathCfg.classic = localStorage.getItem('lba2.deaths') === 'classic'; } catch { }
function actorHit(A, force, dir) {
  if (!A || A.dead || A.noHit || !(A.life > 0) || !A.grp.visible) return false;
  if (!(A.armour <= force && A.armour < 51)) { actorFlinch(A, [5]); return false; }   // too well armoured: they just take it (ENCAISSE)
  const dmg = force - A.armour;
  for (let f = dmg, k = 0; f >= 1 && k < 5; f -= 5, k++) starSpawn(A.x, A.y + A.h + 1, A.z);   // InitHitExtraPof
  A.life = Math.max(0, A.life - dmg);
  if (A.life <= 0) actorDie(A, dir || new THREE.Vector3(A.x - play.x, 0, A.z - play.z)); else actorFlinch(A);
  return true;
}
// his blow: his box pushed 200 ahead (OBJECT.CPP: Rotate(0, 200, Beta)) against each person's; the first it meets is hit
function meleeFrame() {
  const B = play.melee; if (!B) return;
  const f = playFwd(), cx = play.x + f.x * 200, cz = play.z + f.z * 200, r = play.H.r;
  for (const A of play.actors || []) {
    if (A.dead || !A.grp.visible || !A.r) continue;
    if (Math.abs(A.x - cx) >= r + A.r || Math.abs(A.z - cz) >= r + A.r || play.y + play.H.h <= A.y || play.y >= A.y + A.h) continue;
    play.melee = null; actorHit(A, B.force, new THREE.Vector3(A.x - play.x, 0, A.z - play.z));   // everyone it meets on this frame
  }
  if (play.melee && (play.anim !== B.anim || !play.anim || play.anim.done)) play.melee = null;   // tested on its own frame first (often the punch's last): then, met no one, it ends with the punch
}
function actorFlinch(A, slots) {   // GEN_ANIM_CHOC or CHOC2 (or the slots given), once, then back to what they were doing
  if (!A.f3 || !A.live || !A.live.P || !A.anim) return;
  const pick = slot => { const a = A.f3.anims.find(x => x.slot === slot), e = a && state.anims.find(x => x.index === a.anim); return e ? e.anim : null; };
  const a = slots ? slots.map(pick).find(Boolean) : pick(Math.random() < 0.5 ? 6 : 22) || pick(6) || pick(22); if (!a || a.nbFrames < 2) return;
  A.live.P = { a, last: 0, next: 1, t: 0, once: true };
}
// testing in Play: a click or a tap on someone hits them with a blow that gets through any armour (even the game's
// unhittable ones): a third of the life they started with, so three take anyone down; Shift-click: down at once. Stars,
// a flinch and the death as a real hit has them
function actorTestHit(A, dir, kill) {
  if (!A || A.dead || !A.grp.visible) return false;
  const full = Math.max(1, A.life0 || 0, A.life || 0), left = A.life > 0 ? A.life : full, dmg = kill ? left : Math.min(left, Math.max(1, Math.ceil(full / 3)));
  for (let f = dmg, k = 0; f >= 1 && k < 5; f -= 5, k++) starSpawn(A.x, A.y + A.h + 1, A.z);
  A.life = left - dmg;
  if (A.life <= 0) actorDie(A, dir); else actorFlinch(A);
  return true;
}
// the person a ray meets first: each a standing cylinder (their radius a little grown, their height), nearest along the ray
function playActorAtRay(ray) {
  const o = ray.origin, v = ray.direction; let best = null, bt = Infinity;
  for (const A of play.actors || []) {
    if (!A.grp.visible || A.dead || !A.r) continue;
    const r = A.r * 1.15, ox = o.x - A.x, oz = o.z - A.z, a = v.x * v.x + v.z * v.z, b = 2 * (ox * v.x + oz * v.z), c = ox * ox + oz * oz - r * r;
    let t0, t1;
    if (a > 1e-9) { const disc = b * b - 4 * a * c; if (disc < 0) continue; const q = Math.sqrt(disc); t0 = (-b - q) / (2 * a); t1 = (-b + q) / (2 * a); }
    else if (c <= 0) { t0 = 0; t1 = Infinity; } else continue;   // looking straight down onto them
    if (Math.abs(v.y) > 1e-9) { let ta = (A.y - o.y) / v.y, tb = (A.y + A.h - o.y) / v.y; if (ta > tb) [ta, tb] = [tb, ta]; t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); }
    else if (o.y < A.y || o.y > A.y + A.h) continue;
    t0 = Math.max(t0, 0);
    if (t0 <= t1 && t0 < bt) { bt = t0; best = A; }
  }
  return best;
}
let playPick = null;
renderer.domElement.addEventListener('pointerdown', e => { playPick = play && play.on && e.button === 0 ? [e.clientX, e.clientY, performance.now()] : null; });
renderer.domElement.addEventListener('pointerup', e => {
  const d = playPick; playPick = null;
  if (!d || !play.on || e.button !== 0) return;
  if (Math.hypot(e.clientX - d[0], e.clientY - d[1]) > (e.pointerType === 'touch' ? 14 : 7) || performance.now() - d[2] > 700) return;   // a drag turns the view
  const r = renderer.domElement.getBoundingClientRect();
  pickNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pickNdc, camera);
  const A = playActorAtRay(raycaster.ray); if (!A) return;
  actorTestHit(A, raycaster.ray.direction.clone().setY(0), e.shiftKey);   // knocked away from you
});
function actorDie(A, dir) {
  A.dead = true; A.life = 0; piActorDied(A);   // (its bonuses)
  if (state.samples) sfxPlay(14, { rate: sfxRate(0x1000, 2000) });   // SAMPLE_DEAD
  if (deathCfg.classic || !ragInit(A, dir || new THREE.Vector3(0, 0, 1))) actorGone(A);
}
function actorGone(A) { if (A.rag) ragEnd(A); A.grp.visible = false; play.hidden.push(A.grp); }

// a pose from each group's own matrix and pivot (model space), as poseBody makes from the animation
function poseBodyAbs(body, mats, pivots) {
  const n = body.header.nb_points, L = body.local, NN = body.normals, NR = body.normalsRaw, FR = body.faceNormalsRaw;
  const P = new Float32Array(L), N = new Float32Array(NN), R = new Float32Array(NR), F = new Float32Array(FR.length);
  let p = 0, f = 0;
  body.groups.forEach((g, gi) => {
    const M = mats[gi], T = pivots[gi];
    for (let k = 0; k < g.nbPoints && p < n; k++, p++) {
      const i = p * 3, x = L[i], y = L[i + 1], z = L[i + 2];
      P[i] = M[0] * x + M[1] * y + M[2] * z + T[0]; P[i + 1] = M[3] * x + M[4] * y + M[5] * z + T[1]; P[i + 2] = M[6] * x + M[7] * y + M[8] * z + T[2];
      for (const [src, dst] of [[NN, N], [NR, R]]) { const a = src[i], b = src[i + 1], c = src[i + 2]; dst[i] = M[0] * a + M[1] * b + M[2] * c; dst[i + 1] = M[3] * a + M[4] * b + M[5] * c; dst[i + 2] = M[6] * a + M[7] * b + M[8] * c; }
    }
    for (let k = 0; k < g.nbNorm && f * 3 < FR.length; k++, f++) { const i = f * 3, a = FR[i], b = FR[i + 1], c = FR[i + 2]; F[i] = M[0] * a + M[1] * b + M[2] * c; F[i + 1] = M[3] * a + M[4] * b + M[5] * c; F[i + 2] = M[6] * a + M[7] * b + M[8] * c; }
  });
  return { P, N, NR: R, NF: F, pivots, mats, abs: true };
}
// row-major 3×3 helpers for the ragdoll
const m3T = M => [M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]];
const m3v = (M, v) => new THREE.Vector3(M[0] * v.x + M[1] * v.y + M[2] * v.z, M[3] * v.x + M[4] * v.y + M[5] * v.z, M[6] * v.x + M[7] * v.y + M[8] * v.z);
function m3Axis(k, a) {   // a turn by a about the unit axis k (Rodrigues)
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c, { x, y, z } = k;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}
function m3Arc(u, v) {   // the smallest turn taking direction u onto v (both unit)
  const c = Math.max(-1, Math.min(1, u.dot(v))), ax = new THREE.Vector3().crossVectors(u, v), sn = ax.length();
  if (sn < 1e-6) return c > 0 ? IDENT.slice() : m3Axis(new THREE.Vector3(Math.abs(u.x) < 0.9 ? 1 : 0, Math.abs(u.x) < 0.9 ? 0 : 1, 0).cross(u).normalize(), Math.PI);
  return m3Axis(ax.divideScalar(sn), Math.atan2(sn, c));
}
function m3Frame(a, b) { const e1 = a.clone().normalize(), e3 = new THREE.Vector3().crossVectors(a, b).normalize(), e2 = new THREE.Vector3().crossVectors(e3, e1); return [e1, e2, e3]; }
function m3FromFrames(F, F0) {   // the turn taking frame F0 onto F: Σ f_k f0_kᵀ
  const o = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let k = 0; k < 3; k++) { const a = F[k].toArray(), b = F0[k].toArray(); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] += a[r] * b[c]; }
  return o;
}
const RAG = { g: 7200, h: 1 / 120, iters: 6, rad: 24, stiff: 0.1, limp: 0.005, letGo: 45, muscle: 0.13, muscleLimp: 0.03, spineLimp: 0.08, hipAt: 0.45, hipMass: 7, slump: 450, knee: 500, fadeA: 750, fadeB: 1350, end: 1500 };   // gravity, its step, the passes, a joint's size; its form held hard at the blow (stiff), let go over letGo ms down to limp (it crumples instead of falling as a statue); the muscles between parts; the fade   // gravity (heavier than real: they have weight), its step, the passes, a joint's size, how hard they keep their form; fade 0.65–1.25 s   // gravity (a metre ≈ 512), its step, the passes, a joint's size; fade 0.45–1 s
function ragInit(A, dir) {
  if (A.bodyNum == null) return false;
  let L = A.live;
  if (!L) {   // standing still (no animation near him): its own copy of its model now
    const H = heroMeshes(A.bodyNum); if (!H) return false;
    const keep = A.grp.children.filter(c => c.visible); keep.forEach(c => { c.visible = false; });
    A.grp.add(H.group);
    const pose = poseBody(H.body, A.anim ? animGroupsAt(A.anim, 0, 0, 0) : null); heroPose(H, pose);
    L = A.live = { H, keep, P: null, pose };
  }
  const H = L.H, body = H.body, pose = L.pose || poseBody(body, null), G = body.groups, n = G.length, P = pose.P;
  if (!pose.mats || n < 1) return false;
  A.grp.updateMatrixWorld(true);
  const W = A.grp.matrixWorld.clone(), Wi = W.clone().invert(), e = W.elements, sc = Math.hypot(e[0], e[1], e[2]) || 1;
  const Rw = [e[0] / sc, e[4] / sc, e[8] / sc, e[1] / sc, e[5] / sc, e[9] / sc, e[2] / sc, e[6] / sc, e[10] / sc];
  const V = (x, y, z) => new THREE.Vector3(x, y, z), toW = v => v.clone().applyMatrix4(W);
  const parts = [], add = v => (parts.push({ x: v.clone(), o: v.clone(), g: 0 }), parts.length - 1);
  const J = new Array(n).fill(-1), C = new Array(n).fill(-1);
  let p = 0; const ranges = G.map(g => { const r = [p, p + g.nbPoints]; p += g.nbPoints; return r; });
  for (let gi = 1; gi < n; gi++) J[gi] = add(toW(V(...pose.pivots[gi])));   // each joint: a part's pivot, held by its parent too
  for (let gi = 0; gi < n; gi++) {   // each part's middle (or, if that is at its pivot, its furthest point)
    const [a, b] = ranges[gi]; if (b <= a) continue;
    const c = V(0, 0, 0); for (let i = a; i < b; i++) c.add(V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); c.divideScalar(b - a);
    if (gi > 0) {
      const t = V(...pose.pivots[gi]);
      if (c.distanceTo(t) < 30) { let bd = -1; for (let i = a; i < b; i++) { const q = V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), d = q.distanceTo(t); if (d > bd) { bd = d; c.copy(q); } } if (bd < 12) continue; }
    }
    C[gi] = add(toW(c));
  }
  const kids = G.map(() => []); for (let gi = 1; gi < n; gi++) if (G[gi].parent >= 0 && G[gi].parent < n) kids[G[gi].parent].push(gi);
  const clusters = G.map((g, gi) => { const q = []; if (gi > 0) q.push(J[gi]); if (C[gi] >= 0) q.push(C[gi]); for (const k of kids[gi]) q.push(J[k]); return q.filter(k => k >= 0); });
  const cons = [], seen = new Set(), pair = (a, b, k) => { const key = Math.min(a, b) + ':' + Math.max(a, b); if (a === b || seen.has(key)) return; seen.add(key); cons.push([a, b, parts[a].x.distanceTo(parts[b].x), k]); };
  for (const q of clusters) for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) pair(q[i], q[j], 1);   // a part keeps its shape
  for (let gi = 1; gi < n; gi++) { const pc = C[G[gi].parent], cc = C[gi]; if (pc >= 0 && cc >= 0) pair(pc, cc, RAG.muscle); }   // a little muscle: limbs don't fold right back
  const bodies = clusters.map((q, gi) => {
    const anchor = gi > 0 ? J[gi] : (C[gi] >= 0 ? C[gi] : (q[0] ?? -1)); if (anchor < 0) return null;
    const others = q.filter(k => k !== anchor), am = parts[anchor].x.clone().applyMatrix4(Wi);
    return { anchor, others, v0: others.map(k => parts[k].x.clone().sub(parts[anchor].x)), local: m3v(m3T(pose.mats[gi]), am.sub(V(...pose.pivots[gi]))) };
  });
  // knocked along the blow, the top more than the feet, a little up
  let y0 = Infinity, y1 = -Infinity; for (const q of parts) { y0 = Math.min(y0, q.x.y); y1 = Math.max(y1, q.x.y); }
  const hh = Math.max(1, y1 - y0), d = dir.clone().setY(0); if (d.lengthSq() < 1e-6) d.set(0, 0, 1); d.normalize();
  // knocked along the blow: the hips take it with the rest (not the head swung like a plank's top), barely up
  for (const q of parts) { const u = (q.x.y - y0) / hh, v = d.clone().multiplyScalar(300 + 260 * u).add(V(0, 30 + 40 * u, 0)); q.o.copy(q.x).addScaledVector(v, -RAG.h); }
  // their form at death, for keeping it: each point's place about the body's middle (the trunk heavier)
  // the weight low in the middle: the hips (the root part) heaviest, falling off away from them; hands, feet and head light
  // (the root part sits at the feet in these bodies: the hips are the point nearest the middle of the body, a little under half its height)
  const mid = parts.reduce((a, q) => a.add(q.x), V(0, 0, 0)).divideScalar(parts.length); mid.y = y0 + hh * RAG.hipAt;
  let hipI = 0; parts.forEach((q, i) => { if (q.x.distanceTo(mid) < parts[hipI].x.distanceTo(mid)) hipI = i; });
  const hip = parts[hipI].x, hs = hh * 0.2;
  const mass = parts.map((q, i) => i === hipI ? RAG.hipMass : 0.5 + (RAG.hipMass * 0.5) * Math.exp(-((q.x.distanceTo(hip) / hs) ** 2))), Msum = mass.reduce((a, b) => a + b, 0);
  // the legs give: the weight around the hips starts down at once (the knees buckle), so it sinks and folds as it goes over
  if (RAG.slump) for (const q of parts) q.o.y += RAG.slump * Math.exp(-((q.x.distanceTo(hip) / (hs * 1.6)) ** 2)) * RAG.h;
  // the legs: a knee (a joint low on the body) between its hip above and its ankle below, and the way its foot points (forward:
  // a knee only ever bends that way)
  const legs = [];
  for (let gi = 1; gi < n; gi++) {
    const par = G[gi].parent; if (!(par >= 1) || J[par] < 0 || J[gi] < 0) continue;
    const Hp = parts[J[par]].x, K = parts[J[gi]].x; let ai = -1, foot = -1;
    for (const k of kids[gi]) if (J[k] >= 0 && parts[J[k]].x.y < K.y && (ai < 0 || parts[J[k]].x.y < parts[ai].x.y)) { ai = J[k]; foot = k; }
    if (ai < 0 && C[gi] >= 0 && parts[C[gi]].x.y < K.y) ai = C[gi];
    if (ai < 0) continue;
    const Ap = parts[ai].x, u = (K.y - y0) / hh;
    if (!(Hp.y > K.y && u > 0.1 && u < 0.45 && Hp.distanceTo(K) > 0.08 * hh && K.distanceTo(Ap) > 0.08 * hh && Hp.y - Ap.y > 0.6 * Hp.distanceTo(Ap))) continue;
    let f = null;
    if (foot >= 0 && C[foot] >= 0) { f = parts[C[foot]].x.clone().sub(parts[J[foot]].x).setY(0); if (f.lengthSq() < 25) f = null; else f.normalize(); }
    legs.push({ h: J[par], k: J[gi], a: ai, f });
  }
  { const known = legs.filter(l => l.f); const fAvg = known.length ? known.reduce((a, l) => a.add(l.f), V(0, 0, 0)).normalize() : null;
    for (const l of legs) if (!l.f) l.f = fAvg ? fAvg.clone() : null; }
  const legsOk = legs.filter(l => l.f);
  // the head stays on its shoulders as one piece (limp, it folded onto the chest: the face caved in); the spine (links up
  // the body's middle) keeps some firmness and bends; arms and legs go limp
  let hg = -1; for (let gi = 0; gi < n; gi++) if (C[gi] >= 0 && (hg < 0 || parts[C[gi]].x.y > parts[C[hg]].x.y)) hg = gi;
  for (let gi = 1; gi < n; gi++) {   // every part up in the head (the head, a hat, the hair) fixed to the parts it sits on, two deep
    if (C[gi] < 0 || (parts[C[gi]].x.y - y0) / hh < 0.78) continue;
    const pts = [C[gi], ...clusters[gi]];
    for (let pg = G[gi].parent, depth = 0; pg >= 0 && pg < n && depth < 2; pg = pg > 0 ? G[pg].parent : -1, depth++) for (const q of clusters[pg]) for (const a of pts) pair(a, q, 1);
  }
  const core = i => { const x = parts[i].x; return Math.hypot(x.x - hip.x, x.z - hip.z) < 0.2 * hh && x.y > hip.y - 0.05 * hh; };
  for (const c of cons) if (c[3] === RAG.muscle && core(c[0]) && core(c[1])) c[3] = 2;
  // and the knees give forward at once (a straight leg under a straight load would just stand there)
  if (RAG.knee) {
    if (legsOk.length) for (const l of legsOk) parts[l.k].o.addScaledVector(l.f, -RAG.knee * RAG.h);
    else for (const q of parts) { const u = (q.x.y - y0) / hh; q.o.addScaledVector(d, RAG.knee * Math.exp(-(((u - 0.27) / 0.09) ** 2)) * RAG.h); }
  }
  const c0 = parts.reduce((acc, q, i) => acc.addScaledVector(q.x, mass[i]), V(0, 0, 0)).divideScalar(Msum), rest = parts.map(q => q.x.clone().sub(c0));
  // its own see-through materials, for the fade
  const mats = [];
  for (const m of [...H.meshes, ...H.spheres]) if (m.material && m.material.isShaderMaterial) { m.userData.mat0 = m.material; m.material = doorMaterial(m.material); m.material.uniforms.uSeeThrough.value = 0; mats.push(m); }
  const near = (play.boxes || []).filter(b => b[3] > A.x - 4000 && b[0] < A.x + 4000 && b[5] > A.z - 4000 && b[2] < A.z + 4000);
  A.rag = { t0: performance.now(), acc: 0, parts, cons, bodies, Rw, RwT: m3T(Rw), Wi, M0: pose.mats, T0: pose.pivots, mats, boxes: near, floor: A.y, starsAt: [650, 760, 870, 980, 1090],
    mass, M: Msum, hipI, rest, rq: new THREE.Quaternion(), legs: legsOk, head: hg > 0 && G[hg].parent >= 0 ? [C[hg], J[hg], C[G[hg].parent]] : null };
  return true;
}
// keeping their form (shape matching, Müller et al. 2005): the best turn of the death pose onto where the points are now
// (the rotation of Σ m (x − c) r0ᵀ, found as Müller et al. 2016 do: turned by the columns' torque until it settles,
// starting from last step's), then every point pulled part of the way to its place in that turned pose. The middle and
// the momentum are kept; the body topples and tumbles as one figure, its limbs giving only a little
function ragShape(R, k) {
  const P = R.parts, n = P.length, c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < n; i++) c.addScaledVector(P[i].x, R.mass[i]); c.divideScalar(R.M);
  const a0 = new THREE.Vector3(), a1 = new THREE.Vector3(), a2 = new THREE.Vector3();
  for (let i = 0; i < n; i++) { d.copy(P[i].x).sub(c).multiplyScalar(R.mass[i]); const r = R.rest[i]; a0.addScaledVector(d, r.x); a1.addScaledVector(d, r.y); a2.addScaledVector(d, r.z); }
  const q = R.rq, m = new THREE.Matrix4(), e = m.elements, w = new THREE.Vector3(), t = new THREE.Vector3(), r0 = new THREE.Vector3(), r1 = new THREE.Vector3(), r2 = new THREE.Vector3(), dq = new THREE.Quaternion();
  for (let it = 0; it < 6; it++) {
    m.makeRotationFromQuaternion(q); r0.set(e[0], e[1], e[2]); r1.set(e[4], e[5], e[6]); r2.set(e[8], e[9], e[10]);
    w.copy(t.crossVectors(r0, a0)).add(t.crossVectors(r1, a1)).add(t.crossVectors(r2, a2)).divideScalar(Math.abs(r0.dot(a0) + r1.dot(a1) + r2.dot(a2)) + 1e-9);
    const ang = w.length(); if (ang < 1e-9) break;
    dq.setFromAxisAngle(w.divideScalar(ang), ang); q.premultiply(dq).normalize();
  }
  for (let i = 0; i < n; i++) P[i].x.lerp(d.copy(R.rest[i]).applyQuaternion(q).add(c), k);
}
function ragStep(R, t) {
  const h = RAG.h, gdy = RAG.g * h * h, Pz = state.isleShown && state.isleShown.parsed, rad = RAG.rad;
  for (const q of R.parts) {   // Verlet: on as it was going, a touch of air drag, gravity; the ground under it
    const vx = (q.x.x - q.o.x) * 0.998, vy = (q.x.y - q.o.y) * 0.998, vz = (q.x.z - q.o.z) * 0.998;
    q.o.copy(q.x); q.x.x += vx; q.x.y += vy - gdy; q.x.z += vz;
    const g = Pz ? groundHeight(Pz, q.x.x, q.x.z) : null; q.g = g === null ? R.floor : g; q.hit = false;
  }
  const go = Math.exp(-(t || 0) / RAG.letGo), kMus = RAG.muscleLimp + (RAG.muscle - RAG.muscleLimp) * go, kSpine = RAG.spineLimp + (RAG.muscle - RAG.spineLimp) * go;   // the muscles let go too: the knees fold (the spine less)
  ragShape(R, RAG.limp + (RAG.stiff - RAG.limp) * go);   // their form (held at the blow, then let go), then the joints, the ground and objects
  for (let it = 0; it < RAG.iters; it++) {
    for (const [a, b, L, k0] of R.cons) {
      const k = k0 === 1 ? 1 : k0 === 2 ? kSpine : kMus;
      const P = R.parts[a].x, Q = R.parts[b].x, dx = Q.x - P.x, dy = Q.y - P.y, dz = Q.z - P.z, len = Math.hypot(dx, dy, dz) || 1e-6, f = (len - L) / len * 0.5 * k;
      P.x += dx * f; P.y += dy * f; P.z += dz * f; Q.x -= dx * f; Q.y -= dy * f; Q.z -= dz * f;
    }
    for (const l of R.legs) {   // a knee never bends backward: pushed behind its hip–ankle line, it is put back on it
      const H = R.parts[l.h].x, K = R.parts[l.k].x, Ak = R.parts[l.a].x, ux = Ak.x - H.x, uy = Ak.y - H.y, uz = Ak.z - H.z, ul = Math.hypot(ux, uy, uz) || 1;
      const F = l.f.clone().applyQuaternion(R.rq), fu = (F.x * ux + F.y * uy + F.z * uz) / ul;
      let px = F.x - fu * ux / ul, py = F.y - fu * uy / ul, pz = F.z - fu * uz / ul; const pl = Math.hypot(px, py, pz); if (pl < 1e-4) continue; px /= pl; py /= pl; pz /= pl;
      const tt = ((K.x - H.x) * ux + (K.y - H.y) * uy + (K.z - H.z) * uz) / (ul * ul), off = (K.x - H.x - tt * ux) * px + (K.y - H.y - tt * uy) * py + (K.z - H.z - tt * uz) * pz;
      if (off >= 0) continue;
      const c = -off; K.x += px * c * 0.67; K.y += py * c * 0.67; K.z += pz * c * 0.67;
      H.x -= px * c * 0.165; H.y -= py * c * 0.165; H.z -= pz * c * 0.165; Ak.x -= px * c * 0.165; Ak.y -= py * c * 0.165; Ak.z -= pz * c * 0.165;
    }
    for (const q of R.parts) {
      const x = q.x;
      if (x.y < q.g + rad) { x.y = q.g + rad; q.hit = true; }
      for (const b of R.boxes) {   // out of objects, the shortest way
        if (x.x <= b[0] - rad || x.x >= b[3] + rad || x.y <= b[1] - rad || x.y >= b[4] + rad || x.z <= b[2] - rad || x.z >= b[5] + rad) continue;
        const pen = [[x.x - (b[0] - rad), 0, -1], [(b[3] + rad) - x.x, 0, 1], [(b[4] + rad) - x.y, 1, 1], [x.z - (b[2] - rad), 2, -1], [(b[5] + rad) - x.z, 2, 1]];
        let m = pen[0]; for (const c of pen) if (c[0] < m[0]) m = c;
        if (m[1] === 0) x.x += m[2] * m[0]; else if (m[1] === 1) x.y += m[0]; else x.z += m[2] * m[0];
        q.hit = true;
      }
    }
  }
  for (const q of R.parts) if (q.hit) { q.o.x = q.x.x - (q.x.x - q.o.x) * 0.62; q.o.z = q.x.z - (q.x.z - q.o.z) * 0.62; }   // friction where it touches (a body drags, it doesn't skate)
}
// the parts' turns from where their points are now: a part with two or more other points takes the frame they make; one
// with a single other point (a limb's end) the least turn onto it from its parent's (so it keeps its parent's twist)
function ragPose(A) {
  const R = A.rag, L = A.live; if (!L) return;
  const body = L.H.body, G = body.groups, n = G.length, D = new Array(n), mats = new Array(n), piv = new Array(n);
  for (let gi = 0; gi < n; gi++) {
    const B = R.bodies[gi], par = gi > 0 ? (D[G[gi].parent] || IDENT) : IDENT;
    let d = par;
    if (B && B.others.length) {
      const a = R.parts[B.anchor].x, vs = B.others.map(k => R.parts[k].x.clone().sub(a));
      let i1 = 0; for (let i = 1; i < vs.length; i++) if (B.v0[i].lengthSq() > B.v0[i1].lengthSq()) i1 = i;
      const u1 = B.v0[i1].clone().normalize(); let i2 = -1, best = 0.2;
      for (let i = 0; i < vs.length; i++) if (i !== i1) { const sn = u1.clone().cross(B.v0[i].clone().normalize()).length(); if (sn > best) { best = sn; i2 = i; } }
      if (i2 >= 0) d = m3FromFrames(m3Frame(vs[i1], vs[i2]), m3Frame(B.v0[i1], B.v0[i2]));
      else d = matMul(m3Arc(m3v(par, B.v0[i1]).normalize(), vs[i1].clone().normalize()), par);
    }
    D[gi] = d;
    const M = matMul(R.RwT, matMul(d, matMul(R.Rw, R.M0[gi]))); mats[gi] = M;
    if (B) { const am = R.parts[B.anchor].x.clone().applyMatrix4(R.Wi), ml = m3v(M, B.local); piv[gi] = [am.x - ml.x, am.y - ml.y, am.z - ml.z]; }
    else piv[gi] = R.T0[gi];
  }
  L.pose = poseBodyAbs(body, mats, piv); heroPose(L.H, L.pose);
}
function ragFrame(dt, now) {
  for (const A of play.actors || []) {
    const R = A.rag; if (!R) continue;
    const t = now - R.t0;
    if (t >= RAG.end) { actorGone(A); continue; }
    R.acc = Math.min(R.acc + dt / 1000, 0.1);
    while (R.acc >= RAG.h) { ragStep(R, now - R.t0); R.acc -= RAG.h; }
    ragPose(A);
    const fade = Math.min(1, Math.max(0, (t - RAG.fadeA) / (RAG.fadeB - RAG.fadeA)));   // into the screen door
    for (const m of R.mats) m.material.uniforms.uSeeThrough.value = fade;
    while (R.starsAt.length && t >= R.starsAt[0]) { R.starsAt.shift(); const q = R.parts[Math.floor(Math.random() * R.parts.length)]; starSpawn(q.x.x, q.x.y, q.x.z); }   // stars out of the fading body
  }
}
function ragEnd(A) { const R = A.rag; if (!R) return; A.rag = null; for (const m of R.mats) { const dm = m.material; m.material = m.userData.mat0; dm.dispose(); } }

// the hit stars: RESS.HQR 46, POF 0 (a five-pointed outline, ten lines in colour 63, POF_CHOC_SCALE), flung up from where
// the blow landed (InitExtraPof: alpha 45–135°, any beta, speed 50, weight 20, in 20 ms ticks; POF_CHOC_DUREE 2 s),
// turning once a second. Here they settle on the ground and fade out over their last 0.4 s
const STAR_PTS = [[174, -57], [120, 141], [-2, -185], [-114, 139], [-167, -57], [-69, 10], [3, 59], [-46, -57], [45, -57], [71, 13]];
const STAR_LINES = [[7, 2], [1, 6], [5, 4], [7, 4], [0, 8], [3, 5], [3, 6], [9, 0], [2, 8], [9, 1]];
let starGeo = null;
const stars = [];
function starGeometry() {   // each line a flat ribbon in the star's plane, so it reads at any size
  if (starGeo) return starGeo;
  const k = 0.4, w = 9, pos = [];
  for (const [a, b] of STAR_LINES) {
    const ax = STAR_PTS[a][0] * k, ay = -STAR_PTS[a][1] * k, bx = STAR_PTS[b][0] * k, by = -STAR_PTS[b][1] * k, l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l * w, ny = (bx - ax) / l * w;
    pos.push(ax + nx, ay + ny, 0, ax - nx, ay - ny, 0, bx + nx, by + ny, 0, bx + nx, by + ny, 0, ax - nx, ay - ny, 0, bx - nx, by - ny, 0);
  }
  starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return starGeo;
}
function starSpawn(x, y, z) {
  if (!play.on) return;
  const isle = state.isleShown, pal = isle && isle.colours ? isle.colours.pal : state.palette;
  const c = new THREE.Color().setRGB(pal[63 * 3] / 255, pal[63 * 3 + 1] / 255, pal[63 * 3 + 2] / 255, THREE.SRGBColorSpace);
  const m = new THREE.Mesh(starGeometry(), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
  const al = (Math.random() * 1024 + 512) * ANGLE, be = Math.random() * 4096 * ANGLE, v = 50;
  m.position.set(x, y, z); m.rotation.y = Math.random() * Math.PI * 2; m.renderOrder = 23; m.frustumCulled = false; scene.add(m);
  stars.push({ m, o: new THREE.Vector3(x, y, z), v: [v * Math.cos(al) * Math.sin(be), v * Math.sin(al), v * Math.cos(al) * Math.cos(be)], t0: performance.now(), rest: false });
}
function starsFrame(now, dt) {
  const Pz = state.isleShown && state.isleShown.parsed;
  for (let i = stars.length - 1; i >= 0; i--) {
    const S = stars[i], age = now - S.t0;
    if (age >= 2000) { scene.remove(S.m); S.m.material.dispose(); stars.splice(i, 1); continue; }
    if (!S.rest) {
      const t = age / 20, x = S.o.x + S.v[0] * t, y = S.o.y + S.v[1] * t - 20 * t * t / 16, z = S.o.z + S.v[2] * t, g = Pz ? groundHeight(Pz, x, z) : null;
      if (g !== null && y < g + 30 && t > 2) { S.m.position.set(x, g + 30, z); S.rest = true; } else S.m.position.set(x, y, z);
    }
    S.m.rotation.y += Math.PI * 2 * dt / 1000;
    S.m.material.opacity = age > 1600 ? 1 - (age - 1600) / 400 : 1;
  }
}
function starsClear() { for (const S of stars) { scene.remove(S.m); S.m.material.dispose(); } stars.length = 0; }

/* talking: E to the one in front of him (the texts their life script says, TEXT.HQR), or the sign he stands at
   (a message zone); the box is the game's, typed out; E, Space or Enter go on */
function actorLines(A) {
  const S = sceneScripts(A.sc).find(s => s.index === A.o.index); if (!S || !S.readLife) return [];
  const nums = []; for (const i of S.readLife.ins) for (const g of i.args) if (g.k === 'x' && !nums.includes(g.v)) nums.push(g.v);
  return nums.slice(0, 3).map(n => ({ str: gameText(3 + A.sc.island, n), file: 3 + A.sc.island, num: n })).filter(l => l.str);
}
function zoneLines() {
  const sc = playSceneOf(play.x, play.z); if (!sc) return [];
  const lx = play.x - sc.cubeX * SECTION, lz = play.z - sc.cubeY * SECTION, out = [];
  for (const z of sc.zones) {
    if (z.type !== 5) continue; const b = z.box;
    if (lx >= b[0] - 300 && lx <= b[3] + 300 && lz >= b[2] - 300 && lz <= b[5] + 300 && play.y >= b[1] - 300 && play.y <= b[4] + 300) { const t = gameText(3 + sc.island, z.num); if (t) out.push({ str: t, file: 3 + sc.island, num: z.num }); }
  }
  return out;
}
function playTalk() {
  const f = new THREE.Vector3(0, 0, 1).applyMatrix4(betaMatrix(Math.round(play.beta)));
  let best = null, bd = 1e9;
  for (const A of play.actors) {
    if (!A.grp.visible || A.dead) continue; const dx = A.x - play.x, dz = A.z - play.z, d = Math.hypot(dx, dz);
    if (d > 1500 + A.r || d < 1 || Math.abs(A.y - play.y) > 1500 || (dx * f.x + dz * f.z) / d < 0.3) continue;
    if (d < bd) { bd = d; best = A; }
  }
  const lines = (best ? actorLines(best) : []).concat(best ? [] : zoneLines());
  if (!lines.length) { if (heroAnim(play.beh, GEN.action)) heroSetAnim(GEN.action, true, true); return; }   // nobody: he searches
  if (best && !play.talkNoted) { play.talkNoted = true; status("A preview of what they say: the first texts their script names. The game picks by the script's conditions (Play does not run scripts)."); }
  play.dialog = { lines: lines.map(l => l.str), voices: lines, i: 0, shown: 0, t0: performance.now() }; dialogShow();
}
function dialogShow() {
  const D = play.dialog, box = opt('playDialog');
  if (!D) { box.hidden = true; voiceStop(); return; }
  box.hidden = false; D.t0 = performance.now(); D.shown = 0;
  const v = D.voices && D.voices[D.i]; if (v && !sfx.muted) voicePlay(v.file, v.num, scriptView.lang); else voiceStop();
  opt('playDialogText').textContent = ''; opt('playDialog').classList.remove('done');
}
function dialogFrame(now) {
  const D = play.dialog; if (!D || D.found) return;   // (the found moment draws its own box)
  const txt = D.lines[D.i], n = Math.min(txt.length, Math.floor((now - D.t0) / 1000 * 45));   // typed out, about as the game does
  if (n !== D.shown) { D.shown = n; opt('playDialogText').textContent = txt.slice(0, n); opt('playDialog').classList.toggle('done', n >= txt.length); }
}
function dialogNext() {
  const D = play.dialog; if (!D) return;
  const txt = D.lines[D.i];
  if (D.shown < txt.length) { D.t0 = -1e9; return; }   // the whole text first
  D.i++; if (D.i >= D.lines.length) { play.dialog = null; dialogShow(); return; }
  dialogShow();
}

/* the game's camera outdoors: 300/4096 of a turn down, 10,500 away in the game's projection (12,500 in this view's
   40° one), looking 2,500 ahead of him; it holds still and cuts to him again as he nears the edge of the screen */
const GAMECAM = { dist: 12500, pitch: 300 / 4096 * Math.PI * 2, ahead: 2500 };
const playFwd = () => new THREE.Vector3(0, 0, 1).applyMatrix4(betaMatrix(Math.round(play.beta)));
function yawBehind() { const f = playFwd(); return Math.atan2(-f.x, -f.z); }
function camPlace(yaw, tx, ty, tz) {
  const d = play.camDist, p = play.camPitch;
  controls.target.set(tx, ty, tz);
  camera.position.set(tx + Math.sin(yaw) * Math.cos(p) * d, ty + Math.sin(p) * d, tz + Math.cos(yaw) * Math.cos(p) * d);
  controls.update();
}
function gameCamCut(behind) {
  if (behind) play.camYaw = yawBehind();
  const f = playFwd(); camPlace(play.camYaw, play.x + f.x * GAMECAM.ahead, play.y + 500, play.z + f.z * GAMECAM.ahead);
}

const playKeys = new Set();
let playAimSaved = (() => { try { return localStorage.getItem('lba2.playAim') === '1'; } catch { return false; } })();   // (face-the-mouse controls, remembered)
// the player's input, whichever the device: keys (and in the aim mode the mouse turns him to face it); a game pad the same
// way: its left stick walks (up: on, down: back; sideways turns, or not in the aim mode), its right stick aims, round the view
function playInput(talking) {
  const K = playKeys, I = { up: false, down: false, left: false, right: false, aim: null };
  if (talking) return I;
  I.up = K.has('arrowup') || K.has('w'); I.down = K.has('arrowdown') || K.has('s'); I.left = K.has('arrowleft') || K.has('a'); I.right = K.has('arrowright') || K.has('d');
  let gp = null; try { gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(p => p && p.connected) || null; } catch { }
  if (gp) { const dz = v => Math.abs(v || 0) < 0.25 ? 0 : v, lx = dz(gp.axes[0]), ly = dz(gp.axes[1]), rx = dz(gp.axes[2]), ry = dz(gp.axes[3]);
    if (ly < 0) I.up = true; if (ly > 0) I.down = true; if (lx < 0) I.left = true; if (lx > 0) I.right = true;
    if (rx || ry) { const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize(); I.aim = { x: f.x * -ry - f.z * rx, z: f.z * -ry + f.x * rx }; } }
  if (play.aimMode) { I.sl = I.left; I.sr = I.right; I.left = I.right = false; if (!I.aim) I.aim = playMouseAim(); } else if (!gp) I.aim = null;   // (the aim mode: left and right step sideways)
  return I;
}
// where the mouse points on the ground round him (at his height): the way to face, or null (too near him to say)
function playMouseAim() {
  const m = play.mouse; if (!m) return null; const r = renderer.domElement.getBoundingClientRect();
  raycaster.setFromCamera(new THREE.Vector2((m.x - r.left) / r.width * 2 - 1, -((m.y - r.top) / r.height) * 2 + 1), camera);
  const p = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -(play.y + 200)), new THREE.Vector3()); if (!p) return null;
  const dx = p.x - play.x, dz = p.z - play.z; return Math.hypot(dx, dz) < 220 ? null : { x: dx, z: dz };
}
renderer.domElement.addEventListener('pointermove', e => { if (typeof play !== 'undefined' && play.on) play.mouse = { x: e.clientX, y: e.clientY }; });
function playStart(fromScene, at) {   // at: { x, z, beta, beh } to start there (a saved game's start)   // fromScene: where the scene itself starts him (the scene of the section you look at)
  const isle = state.isleShown;
  if (typeof gen === 'object' && gen.open) genClose();
  if (state.mode !== 'isle' || !isle || !isle.parsed) return;
  if (!state.file3d) { status('Open RESS.HQR, BODY.HQR and ANIM.HQR too (File ▾ → Open game folder): Twinsen comes from them.', true); return; }
  const bn = heroBodyNum(0), H = bn !== null ? heroMeshes(bn) : null;
  if (!H || !heroAnim(0, GEN.idle)) { status('Twinsen\'s model or animations are missing: open the game folder (BODY.HQR, ANIM.HQR, RESS.HQR).', true); return; }
  const P = isle.parsed;
  // where: his spot (right-click the ground: Twinsen here), else the ground you look at, else the nearest scene's start
  let spot = at || heroSpotOf(isle);
  if (fromScene && !at) {   // the scene's own start (Twinsen's start in SCENE.HQR), of the scene where you look
    const scs = isle.shownScenes || islandScenes(isle.name), cx = Math.floor(controls.target.x / SECTION), cz = Math.floor(controls.target.z / SECTION);
    const sc = scs.find(s => s.cubeX === cx && s.cubeY === cz) || scs[0];
    if (!sc) { status('No scene on this island to start from.', true); return; }
    spot = { x: sc.cubeX * SECTION + sc.hero.x, z: sc.cubeY * SECTION + sc.hero.z, beta: sc.hero.beta || 0 };
    status(`Playing from scene ${sc.num}'s own start.`);
  }
  let x = spot ? spot.x : controls.target.x, z = spot ? spot.z : controls.target.z;
  if (!standable(P, x, z)) {
    const sc = (isle.shownScenes || islandScenes(isle.name))[0];
    if (sc) { x = sc.cubeX * SECTION + sc.hero.x; z = sc.cubeY * SECTION + sc.hero.z; }
    if (!standable(P, x, z)) { status('Look at some ground he can stand on (not water or a cliff), then Play.', true); return; }
  }
  play.boxes = playBoxes(isle);
  const y0 = heroStandY(P, x, z, H, play.boxes);
  const keep = { pos: camera.position.clone(), target: controls.target.clone(), tool: isleEdit.tool, buttons: { ...controls.mouseButtons }, side: opt('app').classList.contains('side-off'),
    zones: isleLayers.zones ? isleLayers.zones.visible : null, tracks: isleLayers.tracks ? isleLayers.tracks.visible : null };
  // facing away from the camera
  const beta = spot && x === spot.x && z === spot.z ? spot.beta : heroFaceAway();   // his spot: as he stands there
  Object.assign(play, { on: true, keep, H, x, y: y0, z, beta, beh: 0, behWant: 0, run: false, wasGrav: false, onBox: false, anim: null, throw: null, mball: null, falling: false, fallFrom: 0, camFollow: play.camFollow || false, camGentle: play.camGentle || false, gc: null, aimMode: play.aimMode ?? playAimSaved,
    camDist: GAMECAM.dist, camPitch: GAMECAM.pitch, camYaw: 0, last: 0, dialog: null, sup: null, scene: null });
  if (at && at.beh) play.behWant = at.beh;
  play.group = H.group; islandRoot.add(H.group); motionReset(H.body);
  H.group.userData = { actor: { hero: true, play: true }, scene: null };
  heroSetAnim(GEN.idle, false, true);
  if (isleEdit.tool !== 'look') setIsleTool('look');
  Object.assign(controls.mouseButtons, LOOK_BUTTONS);
  if (isleLayers.zones) isleLayers.zones.visible = false;   // the editor's own lines: not in the game
  if (isleLayers.tracks) isleLayers.tracks.visible = false;
  playActorsInit();
  opt('app').classList.add('playing'); opt('playHud').hidden = false; opt('playBtn').textContent = '■ Stop';
  for (const id of ['viewMenu', 'fileMenu', 'worldMenu']) opt(id).open = false;
  resize();
  heroPlace(); playHud(); heroSpotSync();   // (the one standing there steps aside: this is him)
  if (play.camFollow) { const back = playFwd().negate(), dist = 6500, pitch = 0.42; controls.target.set(x, y0 + 900, z); camera.position.copy(controls.target).addScaledVector(back, dist * Math.cos(pitch)).add(new THREE.Vector3(0, dist * Math.sin(pitch), 0)); controls.update(); }
  else gameCamCut(true);
  sfxInit();   // the click on Play lets the page make sound
  piStats(); piHud(); fxPlayStart();
  status(state.samples ? 'Playing. Esc comes back to editing.' : 'Playing (open the game folder for sounds and music). Esc comes back to editing.');
}
function playStop() {
  voiceStop();
  if (!play.on) return;
  if (play.room) { roomPlayStop(); return; }   // (indoors)
  if (renderer.domElement.style.cursor === 'crosshair') renderer.domElement.style.cursor = '';   // (the aim's crosshair: off with Play)
  if (rc.on) rcStop(true);
  play.on = false; playKeys.clear(); heroLight.charging = false; play.throw = null; play.mball = null; magicTrail.visible = false; magicWisps.wisps.length = 0; magicWisps.flies.length = 0; magicWisps.flyI = 0; magicWisps.pts.visible = false; play.dialog = null; dialogShow();
  soundsStop(); playActorsStop(); starsClear(); fxClear();
  if (pi.keepOnStop) { pi.keepOnStop = false; piLeavePlace(); } else { piReset(); }   // (to a room: his counters go with him)
  if (play.group) { islandRoot.remove(play.group); play.group.traverse(o => { if (o.geometry && o.geometry !== unitSphere) o.geometry.dispose(); }); play.group = null; }
  opt('app').classList.remove('playing'); opt('playHud').hidden = true; opt('playBtn').textContent = '▶ Play';
  const k = play.keep; camera.position.copy(k.pos); controls.target.copy(k.target); controls.update();
  if (isleLayers.zones && k.zones !== null) isleLayers.zones.visible = k.zones;
  if (isleLayers.tracks && k.tracks !== null) isleLayers.tracks.visible = k.tracks;
  if (k.tool && k.tool !== 'look') setIsleTool(k.tool);
  resize(); status('Back to editing, where you were.'); heroSpotSync();
}
function heroPlace() {
  const g = play.group; g.position.set(play.x, play.y, play.z); g.quaternion.setFromRotationMatrix(betaMatrix(play.beta)); g.updateMatrixWorld(true);
}

