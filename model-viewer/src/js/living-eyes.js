/* --- Living eyes: a character whose model has eyes made here (its bytes are a rig's "out") looks about and blinks. Its eyes'
   points are known by part (buildEyes' frames: eye, iris, light); each time it is posed, before its points go to the
   meshes, the iris points move by its gaze (inside the eye: as far as the white leaves room) and, blinking, every point
   of the eye is squashed toward the eye's middle line, all in the head bone's own turn. Gaze: quick darts (saccades)
   to a new spot every second or few, often back to ahead; blinks every few seconds, sometimes two. --- */
const eyeAnimCfg = { look: true, blink: true, mouse: true, things: true };
try { const j = JSON.parse(localStorage.getItem('lba2.eyeAnim') || 'null'); if (j) { eyeAnimCfg.look = j.look !== false; eyeAnimCfg.blink = j.blink !== false; eyeAnimCfg.mouse = j.mouse !== false; eyeAnimCfg.things = j.things !== false; } } catch { }
// the mouse pointer over the 3D view (for a glance at it now and then): where, and when it last moved
const eyeMouse = { on: false, x: 0, y: 0, moved: -1e9 };
{ const el = renderer.domElement;   // (on the window: in Play the playing layer lies over the view, and the view never heard the mouse)
  window.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(), inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    eyeMouse.on = inside; if (!inside) return; eyeMouse.x = ((e.clientX - r.left) / r.width) * 2 - 1; eyeMouse.y = 1 - ((e.clientY - r.top) / r.height) * 2; eyeMouse.moved = performance.now(); }, { passive: true });
  document.addEventListener('pointerleave', () => { eyeMouse.on = false; }); }
// where a character's eyes must look to see the pointer: { tx, ty } (−1…1, as a saccade's), or null when it is behind him
const _emE = new THREE.Vector3(), _emU = new THREE.Vector3(), _emV = new THREE.Vector3(), _emN = new THREE.Vector3(), _emR = new THREE.Raycaster(), _emD = new THREE.Vector3(), _emT = new THREE.Vector3();
// the eyes' middle and frame, out of the head bone and the character into the world (_emE, _emU, _emV, _emN): false when
// they can't be had
function eyeFrameW(H, pose) {
  if (!H.group) return false;
  const F = H.eyes[0], M = pose.mats[F.bone], T = pose.pivots[F.bone]; if (!M || !T) return false;
  const m = (v, out) => out.set(M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]);
  _emE.set(0, 0, 0); let k = 0; for (const G of H.eyes) { const Mg = pose.mats[G.bone], Tg = pose.pivots[G.bone]; if (!Mg || !Tg) continue; const c = G.cL; _emE.x += Mg[0] * c[0] + Mg[1] * c[1] + Mg[2] * c[2] + Tg[0]; _emE.y += Mg[3] * c[0] + Mg[4] * c[1] + Mg[5] * c[2] + Tg[1]; _emE.z += Mg[6] * c[0] + Mg[7] * c[1] + Mg[8] * c[2] + Tg[2]; k++; }
  if (!k) return false; _emE.multiplyScalar(1 / k);
  const W = H.group.matrixWorld; _emE.applyMatrix4(W);
  m(F.u, _emU).transformDirection(W); m(F.up, _emV).transformDirection(W); m(F.n, _emN).transformDirection(W);
  return true;
}
// a direction from his eyes (the world) as a gaze { tx, ty } (-1...1), or null when too far round for his eyes to turn
function eyeDirAim(d) {
  const dn = d.dot(_emN), du = d.dot(_emU), dv = d.dot(_emV);
  if (dn < 0.25 * Math.hypot(du, dv)) return null;
  // as angles: about 35 degrees to the side, 28 up or down is as far as the eye goes
  return { tx: Math.max(-1, Math.min(1, Math.atan2(du, dn) / 0.6)), ty: Math.max(-1, Math.min(1, Math.atan2(dv, Math.hypot(dn, du)) / 0.5)) };
}
function eyeMouseAim(H, pose) {
  if (!eyeMouse.on || !eyeFrameW(H, pose)) return null;
  // the pointer, as a spot halfway from his eyes to the viewer (the pointer is the viewer's: he looks out at it)
  _emR.setFromCamera({ x: eyeMouse.x, y: eyeMouse.y }, camera); const O = _emR.ray.origin, R = _emR.ray.direction;
  camera.getWorldDirection(_emD); const den = R.dot(_emD); if (den < 1e-4) return null;
  _emT.copy(_emE).sub(O); const t = _emT.dot(_emD) / den * 0.5; _emT.copy(O).addScaledVector(R, t).sub(_emE);
  return eyeDirAim(_emT);
}
// things to look at: someone of the island near him and in front of him (their head, about), or you (the camera); a
// thing is { obj, h } (followed as it moves) or { cam: true }
const _etP = new THREE.Vector3();
function eyeThingAt(t, out) {
  if (t.cam) return out.copy(camera.position);
  if (!t.obj.parent) return null; t.obj.getWorldPosition(out); out.y += t.h; return out;
}
function eyeThingAim(H, pose, t) {
  if (!eyeFrameW(H, pose) || !eyeThingAt(t, _etP)) return null;
  const d = _etP.sub(_emE), l = d.length(); if (l > (t.cam ? 6000 : 3500) || l < 80) return null;
  return eyeDirAim(d);
}
function eyePickThing(H, pose) {
  if (!eyeFrameW(H, pose)) return null;
  const c = [], A = isleLayers.actors;
  if (A && A.visible && state.mode === 'isle') for (const g of A.children) {
    const a = g.userData && g.userData.actor; if (!a || a.hero || !g.visible) continue;
    const bb = a.flags & SPRITE_3D ? 300 : 650, t = { obj: g, h: bb };
    g.getWorldPosition(_etP); _etP.y += bb; const d = _etP.sub(_emE), l = d.length();
    if (l < 120 || l > 3000 || !eyeDirAim(d)) continue;
    c.push({ t, w: 1 / (0.3 + l / 1000) });
  }
  { const t = { cam: true }; _etP.copy(camera.position).sub(_emE); const l = _etP.length(); if (l < 6000 && eyeDirAim(_etP)) c.push({ t, w: 0.35 }); }
  if (!c.length) return null;
  let r = Math.random() * c.reduce((s, x) => s + x.w, 0); for (const x of c) if ((r -= x.w) <= 0) return x.t; return c[c.length - 1].t;
}
const saveEyeAnim = () => { try { localStorage.setItem('lba2.eyeAnim', JSON.stringify(eyeAnimCfg)); } catch { } };
const eyeDataCache = new Map();
function eyeDataFor(bytes, key) {
  if (!bytes) return null; const h = eyeHash(bytes); if (eyeDataCache.has(h)) return eyeDataCache.get(h);
  const R = eyeRigs(); let out = null;
  for (const r of Object.values(R)) if (r && r.out === h) { try { out = buildEyes(b64u8(r.base), r, state.palette).frames; } catch (e) { console.warn('eyes', e); } break; }
  // the model changed after its eyes were made (a medallion, a cord…): its eye points found again where they are now — the
  // same bone, the same spot — so they still look about and blink
  if (!out && key && R[key] && R[key].layers) try { out = eyeFramesMoved(buildEyes(b64u8(R[key].base), R[key], state.palette), bytes); } catch (e) { console.warn('eyes', e); }
  eyeDataCache.set(h, out); return out;
}
function eyeFramesMoved(e, bytes) {
  if (!e || !e.frames || !e.frames.length) return null;
  // (each: the nearest point of its bone now, within a few units — eyes rebuilt since can sit a unit or two off; one not
  // taken yet first, as several can share a spot)
  const a = parseBody(e.bytes), b = parseBody(bytes), map = new Map(), taken = new Set();
  for (const F of e.frames) for (const [i] of F.pts) if (!map.has(i)) {
    let best = -1, bd = 4.5, any = -1, ad = 4.5;
    for (let j = 0; j < b.pointGroup.length; j++) if (b.pointGroup[j] === a.pointGroup[i]) {
      const d = Math.hypot(b.local[j * 3] - a.local[i * 3], b.local[j * 3 + 1] - a.local[i * 3 + 1], b.local[j * 3 + 2] - a.local[i * 3 + 2]);
      if (d < ad) { ad = d; any = j; } if (d < bd && !taken.has(j)) { bd = d; best = j; } }
    const j = best >= 0 ? best : any; if (j < 0) return null; taken.add(j); map.set(i, j);
  }
  return e.frames.map(F => ({ ...F, pts: F.pts.map(([i, role]) => [map.get(i), role]) }));
}
// the gaze and the blink, moved on in time: { gx, gy } (−1…1 of the room the eye leaves), b (1 open … 0.1 shut)
function eyeTick(st, now, aim, things) {
  const dt = Math.min(Math.max(now - (st.last || now), 0), 100) / 1000; st.last = now;
  if (eyeAnimCfg.look) {
    if (!(now < st.next)) {
      st.mouse = false; st.thing = null;
      // now and then a look at the mouse pointer (more likely just after it has moved), held a second or two
      const fresh = now - eyeMouse.moved < 1500, pm = !aim || !eyeAnimCfg.mouse || !eyeMouse.on ? 0 : fresh ? 0.45 : 0.18;
      if (Math.random() < pm && aim()) { st.mouse = true; st.next = now + 1200 + Math.random() * 1800; }
      // now and then someone near (or you), held a second or three, followed as they move
      else if (things && eyeAnimCfg.things && Math.random() < 0.4 && (st.thing = things.pick())) st.next = now + 1400 + Math.random() * 2200;
      else { const r = Math.random(); if (r < 0.35) { st.tx = 0; st.ty = 0; } else { const a = Math.random() * Math.PI * 2, m = 0.45 + 0.55 * Math.random(); st.tx = Math.cos(a) * m; st.ty = Math.sin(a) * m * 0.55; } st.next = now + 600 + Math.random() * 2600; }
    }
    if (st.mouse) { const g = aim && aim(); if (g) { st.tx = g.tx; st.ty = g.ty; } else { st.mouse = false; st.next = now; } }
    else if (st.thing) { const g = things && things.aim(st.thing); if (g) { st.tx = g.tx; st.ty = g.ty; } else { st.thing = null; st.next = now; } }
  }
  else { st.tx = 0; st.ty = 0; }
  const k = 1 - Math.exp(-dt * 24); st.gx = (st.gx || 0) + ((st.tx || 0) - (st.gx || 0)) * k; st.gy = (st.gy || 0) + ((st.ty || 0) - (st.gy || 0)) * k;
  st.b = 1;
  if (eyeAnimCfg.blink) { if (st.blinkAt === undefined) st.blinkAt = now + 1200 + Math.random() * 3000; const t = now - st.blinkAt;
    if (t > 0) { if (t < 160) st.b = 1 - 0.92 * Math.sin(t / 160 * Math.PI); else st.blinkAt = now + (Math.random() < 0.18 ? 120 : 2200 + Math.random() * 4200); } }
  return st;
}
function eyesPose(H, pose) {
  if (!eyeAnimCfg.look && !eyeAnimCfg.blink) return;
  const st = eyeTick(H.eyeSt || (H.eyeSt = {}), performance.now(), () => eyeMouseAim(H, pose), { pick: () => eyePickThing(H, pose), aim: t => eyeThingAim(H, pose, t) }), P = pose.P, Lc = H.body.local;
  if (Math.abs(st.gx) < 1e-3 && Math.abs(st.gy) < 1e-3 && st.b >= 1) return;
  for (const F of H.eyes) {
    const M = pose.mats[F.bone]; if (!M) continue;
    const gx = st.gx * F.lim[0] * F.rx, gy = st.gy * F.lim[1] * F.ry, mid = F.oy0 * F.ry, sq = 1 - st.b;
    for (const [i, role] of F.pts) {
      let ox = role === 1 ? gx : 0, oy = role === 1 ? gy : 0;
      if (sq > 0) { const dy = (Lc[i * 3] - F.cL[0]) * F.up[0] + (Lc[i * 3 + 1] - F.cL[1]) * F.up[1] + (Lc[i * 3 + 2] - F.cL[2]) * F.up[2] - mid; oy -= (dy + oy) * sq; }
      const lx = F.u[0] * ox + F.up[0] * oy, ly = F.u[1] * ox + F.up[1] * oy, lz = F.u[2] * ox + F.up[2] * oy, o = i * 3;
      P[o] += M[0] * lx + M[1] * ly + M[2] * lz; P[o + 1] += M[3] * lx + M[4] * ly + M[5] * lz; P[o + 2] += M[6] * lx + M[7] * ly + M[8] * lz;
    }
  }
}
// a pose onto the meshes (as the model view's applyPose)
