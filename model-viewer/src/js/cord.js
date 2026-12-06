/* --- Twinsen's cord, with physics: the game draws his medallion's cord as a loop of 1-pixel lines (round his neck, through
   the medallion's hanging point). Here it's a soft cord a few units wide, always facing you, that hangs and swings: the loop
   cut into ~20 points, the two at the back of his neck and the hanging point pinned to the body, the rest moving freely
   (gravity, inertia) but held to their place on the loop by distance links and a soft pull back to the cord's rest shape
   — so it sways and settles as he runs and turns, and never cuts through his neck. The model's lines stay as they are
   (the game draws them); "physics cord" (Light > Actors) turns it off. --- */
const cordCfg = { on: true, width: 5, sway: 1, physics: false };   // physics: the swinging cord (off: it lies on him, simple)
try { const j = JSON.parse(localStorage.getItem('lba2.cord') || 'null'); if (j) Object.assign(cordCfg, j, { physics: false }); } catch { }
const saveCord = () => { try { localStorage.setItem('lba2.cord', JSON.stringify(cordCfg)); } catch { } };
opt('lpCord').checked = cordCfg.on;
opt('lpCord').addEventListener('change', e => { cordCfg.on = e.target.checked; saveCord(); });
function cordBuild(H) {
  const b = H.body, ls = b.lines || []; if (ls.length < 3) return null;
  const adj = new Map(), link = (a, c) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(c); };
  for (const l of ls) { link(l.p1, l.p2); link(l.p2, l.p1); }
  if ([...adj.values()].some(a => a.length !== 2)) return null;   // only a simple loop
  const start = ls[0].p1, order = [start]; let prev = -1, cur = start;
  for (let guard = 0; guard < 64; guard++) { const nx = adj.get(cur).find(v => v !== prev); if (nx === start) break; order.push(nx); prev = cur; cur = nx; }
  if (order.length !== adj.size) return null;
  const W = b.world, V = k => new THREE.Vector3(W[k * 3], W[k * 3 + 1], W[k * 3 + 2]), G = b.groups, last = G.length / 4 - 1, hang = G[last * 4 + 1];
  const pins = new Set([...order].sort((a, c) => W[c * 3 + 1] - W[a * 3 + 1]).slice(0, 2)); pins.add(order.includes(hang) ? hang : order.reduce((m, v) => W[v * 3 + 1] < W[m * 3 + 1] ? v : m, order[0]));
  // the cord's own path (the game's points), smoothed: a closed curve through them, sampled; each sample kept as a point
  // on its edge of the path (which goes with the body's bones) plus its small smoothing offset
  const curve = new THREE.CatmullRomCurve3(order.map(V), true, 'centripetal'), SUB = 5, n = order.length * SUB, nodes = [];
  // his body's middle line (round which the cord lies): the middle of the cord's own points, across
  const mid = order.reduce((m, v) => m.add(V(v)), new THREE.Vector3()).multiplyScalar(1 / order.length);
  for (let i = 0; i < n; i++) {
    const e = Math.floor(i / SUB), t = (i % SUB) / SUB, a = order[e], c = order[(e + 1) % order.length];
    const p = curve.getPoint(i / n), base = V(a).lerp(V(c), t), off = p.clone().sub(base);
    const nr = p.clone().sub(mid).setY(0); if (nr.lengthSq() < 1) nr.set(0, 0, 1); nr.normalize();   // out from his middle, level
    nodes.push({ a, c, t, off, nr, pin: t === 0 && pins.has(a), x: new THREE.Vector3(), o: new THREE.Vector3(), r: new THREE.Vector3(), nw: new THREE.Vector3() });
  }
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 2 * 3), idx = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x6b4426, side: THREE.DoubleSide })); mesh.frustumCulled = false; mesh.userData.noShadow = true;
  H.group.add(mesh);
  return { nodes, mesh, len: [], last: 0, fresh: true };
}
function cordFrame(H, P) {
  if (H.cord === undefined) H.cord = cordBuild(H);
  const C = H.cord; if (!C) return;
  C.mesh.visible = cordCfg.on; if (!cordCfg.on) return;
  const now = performance.now(), dt = Math.min(0.05, Math.max(0.001, (now - (C.last || now)) / 1000)); C.last = now;
  H.group.updateMatrixWorld(true);
  const M = H.group.matrixWorld, inv = new THREE.Matrix4().copy(M).invert(), N = C.nodes, n = N.length, tmp = new THREE.Vector3();
  for (const q of N) {   // where it rests now: on its edge of the posed path, smoothed, 3 off the cloth
    q.r.set(P[q.a * 3] + (P[q.c * 3] - P[q.a * 3]) * q.t, P[q.a * 3 + 1] + (P[q.c * 3 + 1] - P[q.a * 3 + 1]) * q.t, P[q.a * 3 + 2] + (P[q.c * 3 + 2] - P[q.a * 3 + 2]) * q.t).add(q.off).addScaledVector(q.nr, 3).applyMatrix4(M);
    q.nw.copy(q.nr).transformDirection(M);
  }
  if (!cordCfg.physics) for (const q of N) { q.x.copy(q.r); q.o.copy(q.r); }   // simple: the cord lies where his body puts it, as the game's lines do (no jitter, never through him)
  else {
  if (C.fresh || N.some(q => q.x.distanceToSquared(q.r) > 400 * 400)) { for (const q of N) { q.x.copy(q.r); q.o.copy(q.r); } C.fresh = false; }   // (a jump: placed again)
  for (let i = 0; i < n; i++) C.len[i] = N[i].r.distanceTo(N[(i + 1) % n].r);
  const g = 7000 * dt * dt, damp = 0.86, k = 0.12 + 0.25 / Math.max(cordCfg.sway, 0.2);
  for (const q of N) {
    if (q.pin) { q.o.copy(q.r); q.x.copy(q.r); continue; }
    tmp.copy(q.x).sub(q.o).multiplyScalar(damp); q.o.copy(q.x); q.x.add(tmp); q.x.y -= g;   // inertia, gravity
    q.x.lerp(q.r, k);   // held toward its place on the cord
  }
  for (let it = 0; it < 4; it++) {
    for (let i = 0; i < n; i++) {   // the links
      const A = N[i], B = N[(i + 1) % n]; tmp.copy(B.x).sub(A.x); const d = tmp.length() || 1, e = (d - C.len[i]) / d;
      if (A.pin && B.pin) continue; const wa = A.pin ? 0 : B.pin ? 1 : 0.5, wb = 1 - wa;
      A.x.addScaledVector(tmp, e * wa); B.x.addScaledVector(tmp, -e * wb);
    }
    // never into him: no point goes in from its resting place, toward his middle (front, sides, the back of the neck)
    for (const q of N) if (!q.pin) { const d = tmp.copy(q.x).sub(q.r).dot(q.nw); if (d < 0) q.x.addScaledVector(q.nw, -d); }
  }
  }
  const pos = C.mesh.geometry.attributes.position.array, cam = camera.position, w = cordCfg.width / 2, a = new THREE.Vector3(), sv = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    a.copy(N[(i + 1) % n].x).sub(N[(i - 1 + n) % n].x); if (a.lengthSq() < 1e-6) a.set(1, 0, 0); a.normalize(); v.copy(cam).sub(N[i].x).normalize(); sv.crossVectors(a, v); if (sv.lengthSq() < 1e-8) sv.set(0, 1, 0); sv.normalize().multiplyScalar(w);
    tmp.copy(N[i].x).add(sv).applyMatrix4(inv); pos.set([tmp.x, tmp.y, tmp.z], i * 6);
    tmp.copy(N[i].x).sub(sv).applyMatrix4(inv); pos.set([tmp.x, tmp.y, tmp.z], i * 6 + 3);
  }
  C.mesh.geometry.attributes.position.needsUpdate = true;
  const lit = enhU.uEnh.value ? Math.min(1.1, Math.max(0.22, enhU.uAmbient.value * 1.4 + Math.max(enhU.uSunW.value.y, 0) * enhU.uSunScale.value * 0.8)) : 0.85;
  C.mesh.material.color.setRGB(0.42 * lit, 0.27 * lit, 0.15 * lit);
}
function heroPose(H, pose) {
  if (pose.abs && !H.noCull) { H.noCull = true; H.group.traverse(o => { o.frustumCulled = false; }); }   // a ragdoll: its parts go anywhere
  if (H.eyes && H.eyes.length) { H.lastPose = pose; eyesPose(H, pose); }   // living eyes: the gaze and blinks
  const { P, NR, NF } = pose, body = H.body, tmp = [0, 0, 0];
  for (const m of H.meshes) {
    const g = m.geometry, { pidx, nsrc } = g.userData, pos = g.attributes.position.array, nor = g.attributes.normal.array, en = g.attributes.aEnvN.array;
    for (let i = 0; i < pidx.length; i++) { const v = pidx[i] * 3, o = i * 3; pos[o] = P[v]; pos[o + 1] = P[v + 1]; pos[o + 2] = P[v + 2]; en[o] = NR[v]; en[o + 1] = NR[v + 1]; en[o + 2] = NR[v + 2]; }
    for (let t = 0; t < pidx.length; t += 3) {
      const a = t * 3, ux = pos[a + 3] - pos[a], uy = pos[a + 4] - pos[a + 1], uz = pos[a + 5] - pos[a + 2], vx = pos[a + 6] - pos[a], vy = pos[a + 7] - pos[a + 1], vz = pos[a + 8] - pos[a + 2];
      let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx; const l = (Math.hypot(fx, fy, fz) || 1) / 16384; fx /= l; fy /= l; fz /= l;
      for (let k = 0; k < 3; k++) { const o = (t + k) * 3, li = nsrc[t + k];
        if (li >= 0) { lightNormal(body, li, NR, NF, tmp); nor[o] = tmp[0]; nor[o + 1] = tmp[1]; nor[o + 2] = tmp[2]; } else if (li === -2) { nor[o] = fx; nor[o + 1] = fy; nor[o + 2] = fz; } else nor[o] = nor[o + 1] = nor[o + 2] = 0; }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.aEnvN.needsUpdate = true;
  }
  for (const s of H.spheres) { const v = s.userData.p * 3; s.position.set(P[v], P[v + 1], P[v + 2]); }
  if (!pose.abs) cordFrame(H, P);   // his cord (not on a ragdoll)
}
// the animation player: keyframes, the root step and turn spread over the time into each keyframe
function heroSetAnim(gen, once, force) {
  const A = play.anim;
  if (!force && A && A.gen === gen && !A.done) return;
  let g2 = gen, a = heroAnim(play.beh, gen); if (!a) { g2 = GEN.idle; a = heroAnim(play.beh, g2); } if (!a) return;
  if (motionCfg.classic) {   // classic: as before, eased into the first keyframe from the pose he had, held there for its time
    const from = A && A.a ? heroGroups() : null; motion.blend = null;
    play.anim = { a, gen, rec: heroAnimRec(play.beh, g2), slot: g2, once: !!once, last: from ? -1 : 0, next: from ? 0 : Math.min(1, a.nbFrames - 1), t: 0, step: [0, 0, 0], rot: 0, from, done: false };
    return;
  }
  const prev = A && A.a ? motion.base : null;
  play.anim = { a, gen, rec: heroAnimRec(play.beh, g2), slot: g2, once: !!once, last: 0, next: Math.min(1, a.nbFrames - 1), t: 0, step: [0, 0, 0], rot: 0, from: null, done: false, fire0: true };
  motion.blend = prev && motionCfg.blend > 0 ? { from: prev.map(g => ({ ...g })), t: 0, dur: motionBlendDur(g2) } : null;   // (crossfaded from the pose he had: Actors tab, Blend)
}
function heroGroups() {
  const A = play.anim, a = A.a, fr = a.frames[A.next], f = Math.min(A.t / Math.max(fr.time, 1), 1);
  if (A.last >= 0) return animGroupsAt(a, A.last, A.next, f);
  const ang = (x, y) => { let d = (y - x) & 4095; if (d >= 2048) d -= 4096; return x + d * f; };
  return fr.groups.map((n, i) => { const l = A.from[i] || n; return (n.type & 1) ? { type: 1, a: l.a + (n.a - l.a) * f, b: l.b + (n.b - l.b) * f, c: l.c + (n.c - l.c) * f } : { type: 0, a: ang(l.a, n.a), b: ang(l.b, n.b), c: ang(l.c, n.c) }; });
}
