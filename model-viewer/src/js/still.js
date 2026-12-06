/* --- Work only when the picture changes. `still.n` counts the frames since the view last moved or anything was in hand
   (a pointer held down anywhere, playing, something turning by itself); past half a second of stillness the shadow map
   and the ambient occlusion are redrawn every sixth frame, on different frames, instead of every one --- */
const still = { n: 0, frame: 0, down: 0, key: new Float32Array(11), sun: new THREE.Vector3(), every: 6, wait: 30 };
window.addEventListener('pointerdown', () => { still.down++; still.n = 0; }, true);
window.addEventListener('pointerup', () => { still.down = Math.max(0, still.down - 1); still.n = 0; }, true);
window.addEventListener('pointercancel', () => { still.down = 0; }, true);
window.addEventListener('blur', () => { still.down = 0; });
window.addEventListener('keydown', () => { still.n = 0; }, true);
window.addEventListener('wheel', () => { still.n = 0; }, { capture: true, passive: true });
function stillFrame() {
  still.frame++;
  const p = camera.position, q = camera.quaternion, m = camera.projectionMatrix.elements, v = [p.x, p.y, p.z, q.x, q.y, q.z, q.w, m[0], m[5], m[10], m[14]], k = still.key; let same = true;
  for (let i = 0; i < 11; i++) if (k[i] !== v[i]) { k[i] = v[i]; same = false; }
  const busy = !same || still.down > 0 || state.mode !== 'isle' || (typeof play === 'object' && play && play.on) || (typeof spinNow !== 'undefined' && spinNow.size > 0);
  still.n = busy ? 0 : still.n + 1;
}
function shadowDue() {   // the sun's shadow map: every frame unless the view is still (then every sixth, or when the sun has moved)
  if (still.n < still.wait || still.frame % still.every === 0) return true;
  return sunVector().distanceToSquared(still.sun) > 1e-7;
}
function ssaoDue() { return still.n < still.wait || still.frame % still.every === 3 || !ssao.outRT; }
function ssaoKeep() {   // the last frame's ambient occlusion again (the view has not moved)
  const k = art('ssao');
  if (k <= 0 || state.mode !== 'isle' || !state.isleShown || enhU.uEnh.value !== 1 || !ssao.outRT) { skyU.uSSAOOn.value = 0; return false; }
  skyU.uSSAOK.value = Math.min(k, 2); skyU.uSSAOOn.value = 1; return true;
}
renderer.setAnimationLoop(now => {
  profFrameStart(now); stillFrame();
  profT('frame logic', () => { wasdFrame(now); if (typeof ui3Frame === 'function') ui3Frame(now); tickTexAnim(now); tickAnim(now); controls.update(); keepOrbitAhead(); atmoFrame(); isleLampFrame(); lightIconFrame(); rainFrame(); if (typeof grassFrame === 'function') grassFrame(now); contactFrame(); isleGizmoFrame(); });
  if (typeof isleNearFrame === 'function') isleNearFrame();   // (the near plane by the camera's height)
  if (still.n > 240 && still.frame % 3 && !(prof && prof.on)) { profFrameEnd(); return; }   // still for 4 s: the picture every third frame (any move: every frame again)
  if (warm.busy && performance.now() - warm.t0 < 10000) { profFrameEnd(); return; }   // (its shaders are still being built)
  profT('sun shadow map', () => { if (typeof lightCfg !== 'undefined' && enhU.uEnh.value && shadowDue()) { renderShadowMap(); still.sun.copy(enhU.uSunW.value); } });
  profT('puddle mirror', () => { if (typeof renderPuddleReflection === 'function') renderPuddleReflection(); });
  const hid = photo.on ? photoOverlays() : null;
  const ao = profT('SSAO pass', () => typeof ssaoPass === 'function' && (ssaoDue() ? ssaoPass() : ssaoKeep()));   // (the screen's ambient occlusion: read only by this draw)
  const undo = prof.force ? prof.force() : null;   // measuring: one feature off for this draw
  profT('scene draw', () => renderer.render(scene, camera));
  if (undo) undo();
  if (ao) skyU.uSSAOOn.value = 0;
  if (hid) for (const o of hid) o.visible = true;
  profFrameEnd();
});

