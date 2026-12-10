/* --- The Magic Ball, as the game throws it (OBJECT.CPP I_THROW, FICHE.CPP F_THROW_MAGIC, EXTRA.CPP InitFly / GereExtras /
   BounceExtra / InitBackMagicBall): Alt held starts the throw (anim 15) and he can still turn; the ball leaves on the anim's
   F_THROW_MAGIC frame with that behaviour's angle, speed and weight (RESS.HQR 44: normal 120 / 100 / 16, sporty 80 / 105 /
   14, aggressive 40 / 110 / 12, discreet 572 / 100 / 35), in 20 ms ticks: pos = org + V·t, y − weight·t²/16. Walls, the
   ground and objects bounce it, the launch arc starting again (no damping); the fifth contact, or someone hit, sends it
   back; it comes home at 10000 a second through everything; Alt again calls it back. Here holding Alt also charges it (a
   a little brighter, faster ball), its energy breaks out of the glass only when it strikes, and it leaves an energy trail. --- */
function magicReleaseFrame() {
  const F = file3dActions(), A = play.anim, acts = F && A && F[A.rec] && F[A.rec].get(GEN.throw), c = acts && acts.find(x => x.t === 9);
  return c ? c.fr : 6;
}
function magicAltDown() {
  if (play.mball) { if (play.mball.state === 'fly') { fxBallBurst(play.mball.p, play.mball.v, true); magicBack(); } return; }   // out: it comes back (MAGIC_BALL_RAPPELEE: BACK_EXPLO, BACK_SOUND)
  if (play.throw || play.falling || play.dialog || !heroAnim(play.beh, GEN.throw)) return;
  heroSetAnim(GEN.throw, true, true);
  play.throw = { hold: true, fr: magicReleaseFrame() }; heroLight.charging = true; heroLight.t0 = performance.now();
}
function magicAltUp() { if (play.throw) play.throw.hold = false; heroLight.charging = false; }
function magicThrow(c) {
  const at = heroBallHoldAt(), ch = heroLight.charge, s = c.speed * (1 + 0.25 * ch), al = c.alpha / 4096 * Math.PI * 2, f = heroFwd();
  play.mball = { state: 'fly', t0: performance.now(), org: at.clone(), p: at.clone(), last: at.clone(), v: [f.x * s * Math.cos(al), s * Math.sin(al), f.z * s * Math.cos(al)], vy0: s * Math.sin(al),
    poids: c.poids, count: 4, charge: ch, trail: [] };
  play.throw = null; heroLight.charging = false;
}
function magicBack() { const m = play.mball; if (m) { m.state = 'back'; m.p0 = m.p.clone(); } }
// the ball's box against an object box (b: x0 y0 z0 x1 y1 z1), grown by its size
const mbIn = (b, x, y, z, r = 40) => x > b[0] - r && x < b[3] + r && y > b[1] - r && y < b[4] + r && z > b[2] - r && z < b[5] + r;
function magicFrame(dt, now) {
  const m = play.mball; if (!m) return;
  const W = heroWho(), P = state.isleShown.parsed, hero = W && !W.playing ? new THREE.Vector3(W.group.position.x, W.group.position.y + W.H.h * 0.55, W.group.position.z) : new THREE.Vector3(play.x, play.y + play.H.h * 0.55, play.z);
  if (m.state === 'fly') {
    const t = (now - m.t0) / 20, p = new THREE.Vector3(m.org.x + m.v[0] * t, m.org.y + m.v[1] * t - m.poids * t * t / 16, m.org.z + m.v[2] * t);
    let bounce = false, ceil = false;
    const g = groundHeight(P, p.x, p.z);
    if (g === null ? p.y < Y_SEA : p.y < g + 30) bounce = true;   // the ground (off the island: the sea)
    const floorHit = bounce;
    if (!bounce) for (const b of play.boxes || []) if (mbIn(b, p.x, p.y, p.z)) {   // an object: which way it meets it
      if (mbIn(b, m.last.x, p.y, m.last.z)) { bounce = true; ceil = m.last.y < b[1]; }
      if (mbIn(b, p.x, m.last.y, m.last.z)) { m.v[0] = -m.v[0]; bounce = true; }
      if (mbIn(b, m.last.x, m.last.y, p.z)) { m.v[2] = -m.v[2]; bounce = true; }
      if (!bounce) { m.v[0] = -m.v[0]; m.v[2] = -m.v[2]; bounce = true; }
      break;
    }
    let hit = null;
    for (const A of (play.on ? play.actors : null) || []) { if (!A.grp.visible || A.dead) continue; const q = A.grp.position;   // someone: the ball goes back (the editing preview hits no one)
      if (Math.hypot(p.x - q.x, p.z - q.z) < A.r + 40 && p.y > q.y - 40 && p.y < q.y + A.h + 40) { hit = A; break; } }
    if (hit) { if (state.samples) sfxPlay(8, { rate: sfxRate(0x1000, 300) }); m.hit = hit; m.imp = { t: now, k: 1 }; magicWispBurst(m.p.clone(), 1, false); fxBallBurst(m.p, m.v, false); actorHit(hit, BALL_FORCE[heroLight.magic] ?? 10, new THREE.Vector3(m.v[0], 0, m.v[2])); magicBack(); }
    else if (bounce) {
      if (!(g === null && p.y < Y_SEA)) { m.imp = { t: now, k: 0.75 }; const at = m.p.clone(); if (floorHit && g !== null) { at.y = g + 15; magicShock(at.x, at.z, 3 + 2 * m.charge); } magicWispBurst(at, 0.75, floorHit); }
      if (g === null && p.y < Y_SEA) magicBack();   // into the sea: back
      else if (m.count-- <= 0) { fxBallBurst(m.p, m.v, true); magicBack(); }   // the fifth contact (BACK_SOUND, BACK_EXPLO)
      else {
        if (state.samples) sfxPlay(7, { rate: sfxRate(0x1000, 300) });
        m.org.copy(m.last); m.t0 = now; m.v[1] = ceil ? -Math.abs(m.vy0) : Math.abs(m.vy0); m.p.copy(m.last);   // the launch arc again from where it was free
      }
    } else {
      m.last.copy(m.p); m.p.copy(p);
      if (now - m.t0 > 6000 || p.distanceTo(hero) > 40000) { fxBallBurst(m.p, m.v, true); magicBack(); }
    }
  }
  if (m.state === 'back') {   // home to him, through everything
    const d = hero.clone().sub(m.p), L = d.length(), step = 10000 * dt / 1000;
    if (L <= Math.max(step, 140)) { play.mball = null; return; }
    m.p.addScaledVector(d, step / L);
  }
  m.charge = Math.max(0, m.charge - dt / 4000);   // a charged ball keeps most of it while it flies
  m.trail.push({ p: m.p.clone(), t: now }); while (m.trail.length && now - m.trail[0].t > 380) m.trail.shift();
}
// the energy trail: soft motes along where it flew, fading and shrinking, a little crackle
const magicTrail = (() => {
  const N = 64, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('aAge', new THREE.Float32BufferAttribute(new Float32Array(N), 1));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: new THREE.Color(1, 0.8, 0.46) }, uSize: { value: 150 }, uK: { value: 1 } },
    vertexShader: 'attribute float aAge; uniform float uSize; varying float vA; void main() { vA = aAge; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = uSize * (1.0 - 0.6 * aAge) * 600.0 / max(-mv.z, 1.0); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uCol; uniform float uK; varying float vA; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float a = exp(-r * 4.0) * (1.0 - vA) * (1.0 - vA); gl_FragColor = vec4((uCol + vec3(0.6) * exp(-r * 18.0)) * a * uK, 1.0); }' }));
  pts.frustumCulled = false; pts.renderOrder = 20; pts.visible = false; scene.add(pts); return pts;
})();
// energy wisps: a burst of them wherever the ball strikes, flung out, curling and rising as they slow, each with a short
// streak behind it, gone in half a second to a second; and at full charge, fireflies drifting round the ball, blinking
// softly, each on its own slow orbit and sprung to the ball, so they lag and string out behind when it moves
const magicWisps = (() => {
  const N = 8 * 12 + 640, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3));
  g.setAttribute('aA', new THREE.Float32BufferAttribute(new Float32Array(N), 1));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(new Float32Array(N), 1));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: new THREE.Color(1, 0.8, 0.46) }, uScale: { value: 1000 } },
    vertexShader: 'attribute float aA, aS; uniform float uScale; varying float vA; void main() { vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aA > 0.0 ? max(aS * uScale / max(-mv.z, 1.0), 2.0) : 0.0; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0 || vA <= 0.0) discard; gl_FragColor = vec4((uCol * exp(-r * 3.5) + vec3(0.8) * exp(-r * 14.0)) * vA, 1.0); }' }));
  pts.frustumCulled = false; pts.renderOrder = 22; pts.visible = false; scene.add(pts);
  return { pts, N, flies: [], flyI: 0, wisps: [] };
})();
// a strike at `at` with strength k (a bounce 0.75, someone hit 1); off the ground they fly up and out, off a wall or a
// person every way, a little upward
function magicWispBurst(at, k, ground) {
  const W = magicWisps.wisps, n = Math.round(8 + 12 * k), now = performance.now();
  for (let i = 0; i < n; i++) {
    const d = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1); if (d.lengthSq() < 0.01) d.set(0, 1, 0); d.normalize();
    d.y = ground ? Math.abs(d.y) * 0.8 + 0.3 : d.y + 0.35; d.normalize();
    W.push({ p: at.clone(), v: d.multiplyScalar((300 + Math.random() * 700) * (0.8 + 0.4 * k)), t0: now, life: 600 + Math.random() * 600,
      swirl: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 6), s: 24 + Math.random() * 16, hist: [], jit: Math.random() < 0.4, tJ: 0 });
  }
  while (W.length > 80) W.shift();
}
// one soft wisp drifting up and away from his light (while it is on), now and then; some of them dart about a little
function magicWispDrift(at) {
  const W = magicWisps.wisps, d = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 0.8 + 0.25, Math.random() * 2 - 1).normalize();
  W.push({ p: at.clone(), v: d.multiplyScalar(110 + Math.random() * 230), t0: performance.now(), life: 750 + Math.random() * 650,
    swirl: (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 5), s: 16 + Math.random() * 12, hist: [], jit: Math.random() < 0.35, jk: 150, tJ: 0 });
  while (W.length > 80) W.shift();
}
// each frame: ball = where the ball is (or null), full = how fully charged (0–1) for the fireflies
function magicWispsFrame(now, dt, ball, full) {
  const M = magicWisps, G = M.pts.geometry, pos = G.attributes.position, aA = G.attributes.aA, aS = G.attributes.aS, t = now / 1000;
  let j = 0;
  M.flyI += ((ball ? full : 0) - M.flyI) * Math.min(1, dt * 3);   // they gather and leave over about a third of a second
  if (M.flyI > 0.01 && ball) {
    if (!M.flies.length) for (let i = 0; i < 8; i++) M.flies.push({ th: Math.random() * 6.283, w: (0.5 + Math.random() * 0.9) * (i % 2 ? 1 : -1), r: 85 + Math.random() * 95,
      h: -50 + Math.random() * 120, f: 1.4 + Math.random() * 2.4, ph: Math.random() * 6.283, o: null, v: new THREE.Vector3(), trail: i % 3 === 0 || i === 4 ? [] : null, tH: 0,
      lag: i === 1 || i === 4 || i === 7 ? { k: 22 + Math.random() * 26, d: 2.5 + Math.random() * 2 } : null });   // three lazy ones, on purpose
    const h = Math.min(dt, 0.04), steps = dt > 0 ? Math.ceil(dt / h - 1e-6) : 0;
    for (const F of M.flies) {
      F.th += F.w * dt;
      const r = F.r * (1 + 0.18 * Math.sin(t * 1.3 + F.ph)), tg = new THREE.Vector3(ball.x + Math.cos(F.th) * r, ball.y + F.h + Math.sin(t * 0.9 + F.ph) * 35, ball.z + Math.sin(F.th) * r);
      if (!F.o) F.o = tg.clone();
      if (F.lag) for (let k = 0; k < steps; k++) { F.v.addScaledVector(tg.clone().sub(F.o), F.lag.k * h).multiplyScalar(Math.exp(-F.lag.d * h)); F.o.addScaledVector(F.v, h); }   // a lazy one: sprung, swinging a little past
      else F.o.lerp(tg, 1 - Math.exp(-dt * 45));   // the rest keep right up with the ball (the user: snappy)
      const blink = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * F.f + F.ph), 3);
      pos.setXYZ(j, F.o.x, F.o.y, F.o.z); aA.setX(j, M.flyI * blink * 0.95); aS.setX(j, 32); j++;
      if (F.trail) {   // its trail: fading and thinning behind it, glowing on even when it blinks dim
        if (now - F.tH >= 35) { F.tH = now; F.trail.unshift(F.o.clone()); if (F.trail.length > 11) F.trail.pop(); }
        for (let k = 0; k < F.trail.length; k++, j++) { const q = F.trail[k]; pos.setXYZ(j, q.x, q.y, q.z); aA.setX(j, M.flyI * (0.35 + 0.4 * blink) * (1 - (k + 1) / 12) * 0.7); aS.setX(j, 32 * (1 - k * 0.06)); }
      }
    }
  } else if (M.flyI <= 0.01) M.flies.length = 0;
  M.wisps = M.wisps.filter(w => now - w.t0 < w.life);
  for (const w of M.wisps) {
    w.v.add(new THREE.Vector3(-w.v.z, 0, w.v.x).multiplyScalar(w.swirl * dt));   // curling round
    w.v.multiplyScalar(Math.exp(-2.6 * dt)); w.v.y += 220 * dt;   // slowing, rising a little
    if (w.jit && now - w.tJ > 25 + Math.random() * 35) {   // the jittery ones: darting a new way every few frames
      w.tJ = now; const kick = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).multiplyScalar((w.jk || 420) * (1 - Math.min(1, (now - w.t0) / w.life) * 0.5));
      w.v.add(kick);
    }
    w.p.addScaledVector(w.v, dt);
    w.hist.unshift(w.p.clone()); if (w.hist.length > 8) w.hist.pop();   // its tail: where it was the last 8 frames
    const age = Math.max(0, (now - w.t0) / w.life), a = Math.min(1, age * 8) * (1 - age) * (1 - age);
    for (let k = 0; k < w.hist.length && j < M.N; k++, j++) { const q = w.hist[k]; pos.setXYZ(j, q.x, q.y, q.z); aA.setX(j, a * (1 - k / 8) * 0.85); aS.setX(j, w.s * (1 - k * 0.09)); }
  }
  M.pts.visible = j > 0; if (!j) return;
  for (let i = j; i < M.N; i++) aA.setX(i, 0);
  pos.needsUpdate = aA.needsUpdate = aS.needsUpdate = true;
  const c = MAGIC_COLS[heroLight.magic]; M.pts.material.uniforms.uCol.value.setRGB(c[0], c[1], c[2]);
  M.pts.material.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
}
function magicTrailFrame(now) {
  const m = play && play.mball, T = magicTrail; T.visible = !!m && m.trail.length > 1; if (!T.visible) return;
  const pos = T.geometry.attributes.position, age = T.geometry.attributes.aAge, N = age.count, tr = m.trail;
  for (let i = 0; i < N; i++) {   // spread along the path, the newest at the ball
    const u = i / (N - 1), k = Math.max(0, Math.min(tr.length - 1, (tr.length - 1) * (1 - u))), k0 = Math.floor(k), k1 = Math.min(tr.length - 1, k0 + 1), f = k - k0;
    const a = tr[k0].p, b = tr[k1].p, j = 18 * Math.sin(now / 37 + i * 2.3);
    pos.setXYZ(i, a.x + (b.x - a.x) * f + j, a.y + (b.y - a.y) * f + j * 0.6, a.z + (b.z - a.z) * f - j); age.setX(i, u);
  }
  pos.needsUpdate = age.needsUpdate = true;
  const c = MAGIC_COLS[heroLight.magic]; T.material.uniforms.uCol.value.setRGB(c[0], c[1], c[2]); T.material.uniforms.uK.value = (m.state === 'back' ? 0.55 : 1) * (0.8 + 0.3 * heroChargeLook(m.charge));
  T.material.uniforms.uSize.value = 150 * (0.85 + 0.3 * heroLight.pow);
}
const heroChargeLook = c => (Math.max(0.6, c) * (1 + c) - 0.6) / 1.4;   // 0 → 1, as the ball's light grows
function heroLightQs(t) {
  const hand = heroLightQs.at = heroHandAt(), out = [], c = heroLight.charge;
  const who = heroWho(), q = (at, col, k, reach, key, flick) => [at.x, at.y, at.z, (at.x - t.x) ** 2 + (at.z - t.z) ** 2, who ? who.group : play.group, col, k, reach, key, { day: true, halo: false, shadow: true, mood: false, flick, kind: 'hero' }];
  if (heroMode() === 'flash') out.push(q(hand.clone().addScaledVector(heroSpotDir(), 60), [1, 0.95, 0.84], heroLight.pow * 1.6, heroLight.reach * 1.3, 'hero-flash', 0));
  if (heroBallOn()) {   // charging: brighter and further, wavering more; flying, it lights where it goes
    const mb = play.mball, cc = mb ? Math.max(c, mb.charge) : c, k = (heroMode() === 'hand' || mb || play.throw ? Math.max(0.6, cc) : cc) * heroLight.pow * (1 + 1.0 * cc) * (1 + 1.2 * magicImpact(performance.now()).k);
    out.push(q(mb ? mb.p.clone() : play.throw ? heroBallHoldAt() : hand.clone().add(new THREE.Vector3(0, 30, 0)), MAGIC_COLS[heroLight.magic], k, heroLight.reach * 0.45 * (1 + 0.4 * cc), 'hero-ball', 0.1 + 0.08 * cc));
  }
  return out;
}
// the ball in his palm: a white-hot core, energy swirling in the magic's colour, a bright rim, a soft halo; charging, it
// grows, swirls faster and throws sparks. A square that always faces you, added on, hidden behind what stands before it
const heroBall = (() => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uCol: { value: new THREE.Color(1, 0.8, 0.46) }, uSize: { value: 120 }, uTime: { value: 0 }, uCharge: { value: 0 }, uK: { value: 1 }, uStyle: { value: 0 }, uVar: { value: 0 }, uDrag: { value: new THREE.Vector2() },
      uImpact: { value: 0 }, uWave: { value: 0 }, uGlass: { value: 0 }, uBlue: { value: 0 }, uSunW: enhU.uSunW, uSunCol: enhU.uSunCol, uZenith: enhU.uZenith, uHorizon: enhU.uHorizon,
      uSprite: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) }, uHasSprite: { value: 0 } },
    vertexShader: `uniform float uSize; uniform vec3 uSunW; varying vec2 vUv; varying vec3 vSunV, vUpV;
      void main() { vUv = position.xy; vSunV = (viewMatrix * vec4(normalize(uSunW), 0.0)).xyz; vUpV = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
        vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xyz += normalize(-c.xyz) * 60.0; c.xy += position.xy * uSize; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform vec3 uCol, uSunW, uSunCol, uZenith, uHorizon; uniform float uTime, uCharge, uK, uImpact, uWave, uGlass, uBlue; uniform int uStyle, uVar, uHasSprite; uniform sampler2D uSprite; uniform vec2 uDrag;
      varying vec2 vUv; varying vec3 vSunV, vUpV;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float r = length(vUv), a = atan(vUv.y, vUv.x), t = uTime * (1.0 + 0.6 * uCharge), R = 0.34;
        if (r > 1.0) discard;
        // inertia: the energy is drawn from a point pushed toward where the ball goes (more the further out), so it trails
        // behind; the glass, rim and core stay put. edge fades what streams out to the square's border
        vec2 pw = vUv + uDrag * 0.5 * r * r; float rw = length(pw), aw = atan(pw.y, pw.x), edge = smoothstep(1.0, 0.8, r);
        float ball = 1.0 - smoothstep(R - 0.04, R + 0.02, r);
        float sw = n2(vec2(aw * 2.0 + t * 1.7 + rw * 6.0, rw * 9.0 - t * 2.2)) * 0.6 + n2(vec2(aw * 4.0 - t * 2.6, rw * 15.0 + t)) * 0.4;   // energy swirling inside
        float swirl = smoothstep(0.45, 0.85, sw) * ball;
        float rim = exp(-pow((r - R) * 22.0, 2.0)) * (0.7 + 0.3 * sin(a * 6.0 + t * 4.0));
        float core = exp(-r * r * 70.0) * (0.85 + 0.3 * uCharge);
        float halo = exp(-rw * rw * 9.0) * (0.24 + 0.12 * uCharge + 0.2 * uImpact) * edge;
        float rays = pow(max(cos(aw * 7.0 + t * 3.0 + n2(vec2(aw * 3.0, t)) * 2.0), 0.0), 30.0) * smoothstep(1.0, R, rw) * smoothstep(R * 0.8, R * 1.2, rw) * uImpact * 0.9 * edge;   // sparks out of it when it strikes
        vec3 W = vec3(1.0, 0.97, 0.9), col;
        vec3 Ci = mix(uCol, vec3(0.32, 0.86, 0.95), uBlue), Wi = mix(W, vec3(0.62, 0.95, 1.0), uBlue), Ch = mix(uCol, Ci, ball);   // the inside: Sendell's teal at first
        if (uStyle == 1) {   // plasma: arcs from the core wandering out to the glass, a thin bright shell
          float brk = uImpact, reach = mix(R, 0.92, brk);   // only when it strikes something do the arcs break out of the glass
          float arcs = 0.0, inner = uVar == 1 ? R * 0.42 : R * 0.2;
          for (int k = 0; k < 6; k++) {
            float th = float(k) * 1.047 + t * (0.6 + 0.15 * float(k)) + sin(t * 1.3 + float(k) * 2.1) * 0.8;
            float wob = (n2(vec2(rw * 7.0 + float(k) * 3.1, t * 3.0)) - 0.5) * 1.2 * rw;
            float da = abs(mod(aw - th - wob + 3.14159, 6.28318) - 3.14159);
            float w = uVar == 2 ? 500.0 + 1200.0 * rw : 900.0 + 2500.0 * rw;   // retro: fatter arcs, drawn in steps
            float fork = brk > 0.0 ? brk * exp(-pow(abs(mod(aw - th - wob * 2.0 - 0.35 * sin(t * 5.0 + float(k)) + 3.14159, 6.28318) - 3.14159), 2.0) * w) * step(R, rw) * 0.7 : 0.0;
            arcs += (exp(-da * da * w) + fork) * smoothstep(reach + 0.01, inner, rw) * (0.7 + 0.3 * uCharge) * (brk > 0.0 && rw > R ? (0.5 + 0.5 * step(0.4, n2(vec2(float(k) * 9.0, t * 9.0)))) : 1.0);
          }
          arcs *= edge;
          float shell = exp(-pow((r - R) * 30.0, 2.0)) * (uVar == 2 ? 0.8 : 0.35 - 0.15 * uGlass) + ball * 0.08;
          if (uVar != 2) halo *= mix(1.0, mix(0.85, 0.45, smoothstep(R * 0.9, R * 1.3, r)), uGlass) + 0.3 * uImpact;   // the glow outside the glass, held in   // the glass's own edge glow, quieter: the glass below does the rest
          float wave = exp(-pow((r - mix(R, 0.95, uWave)) * 20.0, 2.0)) * uImpact * edge;   // the strike's wave, ringing out
          if (uVar == 2) {   // retro: the arcs in four hard steps of the colour, the shell a checkerboard as the game's ball trail
            arcs = floor(min(arcs, 1.0) * 4.0) / 4.0;
            float chk = mod(floor(gl_FragCoord.x * 0.5) + floor(gl_FragCoord.y * 0.5), 2.0);
            shell = chk * (smoothstep(R * 0.86, R * 0.95, r) - smoothstep(R * 1.02, R * 1.12, r)) * 0.9 + ball * 0.1;
            halo *= 0.6;
          }
          if (uVar == 3) shell *= 0.75 + 0.25 * step(0.3, n2(vec2(t * 13.0, 1.0)));   // storm: the glass flickers
          col = uCol * (shell + rays + wave * 0.8) + Ch * halo * 0.8 + Ci * arcs * 0.52 + Wi * (core * 0.9 + arcs * 0.36) + W * wave * 0.3;
          if (uVar == 1 && uHasSprite == 1) {   // the game's ball at the heart of it
            vec2 su = vUv / (R * 0.84) + 0.5; vec4 sp = su.x >= 0.0 && su.x <= 1.0 && su.y >= 0.0 && su.y <= 1.0 ? texture(uSprite, vec2(su.x, 1.0 - su.y)) : vec4(0.0);
            col = mix(col, sp.rgb * 1.15 + uCol * 0.15, sp.a * 0.9);
          }
        } else if (uStyle == 2) {   // the game's own: its ball sprite, big pixels, glowing, its checkerboard trail as a halo
          vec2 su = vUv / (R * 2.0) + 0.5; vec4 sp = uHasSprite == 1 && su.x >= 0.0 && su.x <= 1.0 && su.y >= 0.0 && su.y <= 1.0 ? texture(uSprite, vec2(su.x, 1.0 - su.y)) : vec4(0.0);
          float chk = mod(floor(gl_FragCoord.x * 0.5) + floor(gl_FragCoord.y * 0.5), 2.0);
          float trail = chk * smoothstep(R * 1.9, R * 1.2, r) * step(R * 0.95, r) * (0.35 + 0.5 * uCharge);
          col = sp.rgb * sp.a * 1.25 + uCol * (halo * 0.9 + trail + rays) + W * core * 0.25 * (1.0 - sp.a);
        } else if (uStyle == 3) {   // fire: flames licking up off it (the screen's up), a hot core
          vec2 q = vUv; float up = q.y;
          float fl = n2(vec2(q.x * 7.0, q.y * 5.0 - t * 4.5)) * 0.65 + n2(vec2(q.x * 15.0, q.y * 11.0 - t * 7.0)) * 0.35;
          float shape = 1.0 - smoothstep(R * 0.9, R * 1.9 + 0.5 * uCharge, length(vec2(q.x * (1.0 + max(up, 0.0) * 1.4), max(-up, 0.0) * 1.6 + max(up, 0.0) * 0.55)));
          float flame = smoothstep(0.35, 0.75, fl * shape + shape * 0.35) * step(-R * 1.1, up);
          vec3 hot = mix(uCol, W, smoothstep(0.55, 1.0, fl * shape + core));
          col = hot * (flame * 1.1 + ball * 0.5) + uCol * (halo * 0.7 + rays) + W * core;
        } else col = uCol * (rim * 0.9 + rays) + Ch * halo + Ci * (ball * 0.45 + swirl * 0.9) + Wi * (core + swirl * ball * 0.25);
        vec3 glass = vec3(0.0); float glassA = 0.0;
        if (uStyle == 1 && uVar != 2 && uGlass > 0.0 && r < R) {
          vec2 sq = vUv / R; float s2 = dot(sq, sq);
          vec3 n = vec3(sq, sqrt(max(1.0 - s2, 0.0))), rf = reflect(vec3(0.0, 0.0, -1.0), n);
          float fres = pow(1.0 - n.z, 3.0), up = dot(rf, normalize(vUpV)), sunUp = smoothstep(-0.05, 0.12, normalize(uSunW).y);
          vec3 env = mix(uHorizon * 0.3, mix(uHorizon, uZenith, smoothstep(0.0, 0.7, up)), smoothstep(-0.25, 0.05, up));   // below the horizon it mirrors the darker ground
          float spec = pow(max(dot(rf, normalize(vSunV)), 0.0), 90.0) * sunUp;
          float bright = pow(max(dot(rf, normalize(vec3(-0.5, 0.75, 0.45))), 0.0), 60.0) * 0.5;   // a soft window of the sky, up and to the left
          float aa = smoothstep(1.0, 0.92, s2);
          glass = (env * (0.08 + 0.85 * fres) + uSunCol * spec * 1.8 + (uZenith + 0.2) * bright + uCol * 0.04) * aa * uGlass;
          glassA = (0.22 + 0.55 * fres) * aa * uGlass;
        }
        // charging: motes of energy drifting in from round about, few and faint
        if (uCharge > 0.01) for (int k = 0; k < 7; k++) {
          float hk = h(vec2(float(k), 7.0)), ph = fract(uTime * (0.55 + 0.35 * hk) + hk), rad = mix(0.98, R * 0.9, ph), an = hk * 6.2831 + ph * 2.6;
          vec2 mp = rad * vec2(cos(an), sin(an)); float dm = length(vUv - mp);
          col += (uCol * 0.8 + W * 0.3) * exp(-dm * dm * 3000.0) * smoothstep(0.0, 0.25, ph) * uCharge * 0.6;
        }
        gl_FragColor = vec4(col * uK + glass, glassA);   // premultiplied: the energy adds on, the glass dims a little behind it
      }` }));
  m.visible = false; m.renderOrder = 21; m.frustumCulled = false; scene.add(m); return m;
})();
const heroBeam = (() => {   // the flashlight's beam: a cone, faint, fading along its length
  const L = 2600, geo = new THREE.ConeGeometry(Math.tan(0.4) * L, L, 20, 1, true); geo.translate(0, -L / 2, 0); geo.rotateX(-Math.PI / 2);   // tip at 0, opening along +z
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uK: { value: 0 }, uCol: { value: new THREE.Color(1, 0.95, 0.84) } },
    vertexShader: 'varying float vZ; void main() { vZ = position.z / 2600.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK; uniform vec3 uCol; varying float vZ; void main() { gl_FragColor = vec4(uCol * uK * (1.0 - vZ) * (1.0 - vZ) * smoothstep(0.0, 0.08, vZ), 1.0); }' }));
  m.visible = false; m.renderOrder = 19; m.frustumCulled = false; scene.add(m); return m;
})();
function heroBallSprite() {
  const lvl = Math.min(heroLight.magic, 3), isle = state.isleShown, pal = isle && isle.colours ? isle.colours.pal : state.palette, key = lvl + ':' + (isle ? isle.name : '');
  const U = heroBall.material.uniforms; if (heroBallSprite.key === key) return; heroBallSprite.key = key; U.uHasSprite.value = 0;
  const e = state.spriraw && state.spriraw[8 + lvl]; if (!e || !pal) return;
  try {
    const sp = decodeRawSprite(hqrEntryData(e)), d = new Uint8Array(sp.w * sp.h * 4);
    for (let i = 0; i < sp.w * sp.h; i++) { const c = sp.px[i]; d[i * 4] = pal[c * 3]; d[i * 4 + 1] = pal[c * 3 + 1]; d[i * 4 + 2] = pal[c * 3 + 2]; d[i * 4 + 3] = sp.mask[i] ? 255 : 0; }
    const t = new THREE.DataTexture(d, sp.w, sp.h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
    if (U.uSprite.value) U.uSprite.value.dispose(); U.uSprite.value = t; U.uHasSprite.value = 1;
  } catch { }
}
// the ball's energy lags behind it: its speed across the screen (3500 a second is full; a throw goes ~5000, partly away from you), through a spring a little
// under critical damping, so the plasma swings back as it sets off and sloshes over when it bounces or he turns
// the strike: when the ball hits the ground, a wall or someone, its energy bursts out for 0.45 s (k, fading) as a wave rings
// out (x, 0 → 1); someone hit, a bigger burst
function magicImpact(now) {
  const m = typeof play === 'object' && play && play.mball, h = m && m.imp; if (!h) return { k: 0, x: 0 };
  const x = (now - h.t) / 450; return x >= 1 || x < 0 ? { k: 0, x: 0 } : { k: h.k * (1 - x) * (1 - x * 0.5), x };
}
// the Magic Ball's shockwaves on the ground (at most four at once, 1.1 s each)
const shocks = [];
function magicShock(x, z, k) { shocks.push({ x, z, t0: performance.now(), k }); while (shocks.length > 4) shocks.shift(); }
function shockFrame(now) {
  for (let i = shocks.length - 1; i >= 0; i--) if (now - shocks[i].t0 > 1100) shocks.splice(i, 1);
  seaU.uShockN.value = shocks.length; shocks.forEach((q, i) => seaU.uShock.value[i].set(q.x, q.z, (now - q.t0) / 1000, q.k));
}
function heroBallDrag(dt) {
  const V = heroBall.userData, U = heroBall.material.uniforms.uDrag.value, p = heroBall.position, v = new THREE.Vector3();
  if (V.last && dt > 0) { v.subVectors(p, V.last).divideScalar(dt); if (v.length() > 20000) v.set(0, 0, 0); }   // caught or thrown from elsewhere: no jump
  if (!V.last) { V.last = new THREE.Vector3(); V.dx = V.dy = V.vx = V.vy = 0; }
  V.last.copy(p);
  v.applyMatrix3(new THREE.Matrix3().setFromMatrix4(camera.matrixWorldInverse));
  const tx = v.x / 3500, ty = v.y / 3500, h = Math.min(dt, 0.05);
  for (let k = 0; k < Math.ceil(dt / h - 1e-6) && h > 0; k++) {
    V.vx += ((tx - V.dx) * 60 - V.vx * 9) * h; V.dx += V.vx * h;
    V.vy += ((ty - V.dy) * 60 - V.vy * 9) * h; V.dy += V.vy * h;
  }
  const L = Math.hypot(V.dx, V.dy); U.set(V.dx, V.dy); if (L > 1) U.multiplyScalar(1 / L);
}
function heroLightFrame(n, night) {
  const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - (heroLight.last || now)) / 1000)); heroLight.last = now;
  const playing = typeof play === 'object' && play && play.on && play.group && state.mode === 'isle';
  heroLight.charge = heroLight.charging ? Math.min(1, heroLight.charge + dt / 1.4) : Math.max(0, heroLight.charge - dt / 0.7);   // R held: it charges up in 1.4 s
  const who = state.mode === 'isle' && heroWho(), on = !!who && enhU.uEnh.value === 1 && (heroMode() !== 'off' || heroLight.charge > 0.02), flash = on && heroMode() === 'flash';
  const i = flash ? heroSpotI : -1;
  enhU.uSpotLamp.value = i >= 0 && i < n ? i : -1;
  if (flash) { enhU.uSpotDir.value.copy(heroSpotDir()); enhU.uSpotCos.value = Math.cos(0.4); }
  const at = on && heroLightQs.at, c = heroChargeLook(Math.max(heroLight.charge, play && play.mball ? play.mball.charge : 0));   // as its light shows it
  // Sendell's blue: as he starts to charge, the inside of the ball is light teal blue, warming to the magic's colour by
  // 0.9 s; let go early and it fades out fast
  const bt = heroLight.charging && heroLight.t0 ? (now - heroLight.t0) / 1000 : 9, bw = heroLight.charging ? 1 - Math.min(1, Math.max(0, (bt - 0.3) / 0.6)) : 0;
  heroLight.blue = bw > (heroLight.blue || 0) ? bw : (heroLight.blue || 0) + (bw - (heroLight.blue || 0)) * Math.min(1, dt * 8);
  const ballAt = who && heroBallOn() ? (play.mball ? play.mball.p : play.throw ? heroBallHoldAt() : heroHandAt()) : null;
  heroBall.visible = !!ballAt; magicTrailFrame(now); shockFrame(now); if (!ballAt) heroBall.userData.last = null;
  // fireflies and wisps: round the ball at full charge; and whenever his light is on (the magic in his hand or the
  // flashlight) a little softer, always, with wisps drifting off it now and then (the user's ask)
  const ballPos = ballAt ? ballAt.clone().add(new THREE.Vector3(0, !play.mball && !play.throw ? 30 : 0, 0)) : null;
  let flyAt = ballPos, flyFull = ballAt ? Math.max(0, Math.min(1, (c - 0.9) / 0.1)) : 0;
  if (who && heroMode() !== 'off') {
    const lightAt = ballPos || (heroMode() === 'flash' ? heroHandAt().addScaledVector(heroSpotDir(), 60) : null);
    if (lightAt) {
      flyAt = lightAt; flyFull = Math.max(flyFull, 0.75);
      if (now >= (heroLight.wispT || 0)) { heroLight.wispT = now + 200 + Math.random() * 320; magicWispDrift(lightAt); }
    }
  }
  magicWispsFrame(now, dt, flyAt, flyFull);
  if (heroBall.visible && (heroLight.ball === 2 || (heroLight.ball === 1 && heroLight.plasma === 1))) heroBallSprite();
  if (heroBall.visible) {
    const U = heroBall.material.uniforms, col = MAGIC_COLS[heroLight.magic], show = heroMode() === 'hand' || play.mball || play.throw ? 1 : Math.min(1, c * 3);
    heroBall.position.copy(ballAt); if (!play.mball && !play.throw) heroBall.position.y += 30;
    U.uCol.value.setRGB(col[0], col[1], col[2]); U.uTime.value = now / 1000; U.uCharge.value = c; U.uBlue.value = heroLight.blue; U.uStyle.value = heroLight.ball; U.uVar.value = heroLight.plasma;
    heroBallDrag(dt);
    const im = magicImpact(now); U.uImpact.value = im.k; U.uWave.value = im.x; U.uGlass.value = show;
    U.uSize.value = 120 * (0.85 + 0.3 * heroLight.pow) * (1 + 0.2 * c) * (0.4 + 0.6 * show);
    U.uK.value = show * (playing && enhU.uEnh.value === 1 ? 1 : 1.1) * (0.75 + 0.35 * Math.min(1, night)) * (1 + 0.25 * c);
  }
  heroBeam.visible = !!at && flash && night > 0.05;
  if (heroBeam.visible) { heroBeam.position.copy(at); heroBeam.lookAt(at.clone().add(heroSpotDir())); heroBeam.material.uniforms.uK.value = 0.075 * Math.min(1, night) * heroLight.pow; }
}
opt('lpHeroMagic').innerHTML = MAGIC_NAMES.map((t, i) => `<option value="${i}">${t}</option>`).join('');
opt('lpHeroThrow').addEventListener('click', () => heroThrowDemo());
opt('lpHeroPreview').addEventListener('change', e => { heroLight.preview = e.target.checked; saveHeroLight(); if (e.target.checked && !heroSpotOf(state.isleShown)) status('Place Twinsen first: right-click the ground, Twinsen here.'); });
opt('lpHeroMode').addEventListener('change', e => { heroLight.mode = e.target.value; saveHeroLight(); if (play.on) playHud(); });
opt('lpHeroMagic').addEventListener('change', e => { heroLight.magic = +e.target.value; saveHeroLight(); });
opt('lpHeroBall').addEventListener('change', e => { const [b, v] = e.target.value.split(':').map(Number); heroLight.ball = b; heroLight.plasma = v || 0; saveHeroLight(); });
opt('lpHeroPow').addEventListener('input', e => { heroLight.pow = +e.target.value / 100; syncHeroLightUi(); saveHeroLight(); });
opt('lpHeroReach').addEventListener('input', e => { heroLight.reach = +e.target.value / 100; syncHeroLightUi(); saveHeroLight(); });
setTimeout(syncHeroLightUi, 0);
function heroLightCycle() {
  heroLight.mode = { off: 'hand', hand: 'flash', flash: 'off' }[heroLight.mode]; saveHeroLight(); syncHeroLightUi();
  if (heroLight.mode !== 'off' && !(lightCfg.on && lampCfg.on)) status('Twinsen\'s light shows with Enhanced lighting and the Lights toggle on.');
  if (typeof playHud === 'function' && play.on) playHud();
}
function syncHeroLightUi() {
  opt('lpHeroPreview').checked = !!heroLight.preview; opt('lpHeroMode').value = heroLight.mode; opt('lpHeroMagic').value = String(heroLight.magic); opt('lpHeroBall').value = heroLight.ball + ':' + (heroLight.ball === 1 ? heroLight.plasma : 0);
  opt('lpHeroPow').value = Math.round(heroLight.pow * 100); opt('lpHeroPowVal').textContent = Math.round(heroLight.pow * 100) + '%';
  opt('lpHeroReach').value = Math.round(heroLight.reach * 100); opt('lpHeroReachVal').textContent = Math.round(heroLight.reach * 100) + '%';
}
