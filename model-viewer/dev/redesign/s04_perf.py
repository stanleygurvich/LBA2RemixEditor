# Step 4: the engine works only when the picture changes. The sun's shadow map and the screen's ambient occlusion were
# drawn again every frame; now they are drawn every frame while the view moves or anything is in hand, and a few times a
# second once it is still (an edit, the clock's sun, a nudge with the keys still show within a tenth of a second).
# And the picture's sharpness is a choice (View): full, or lighter on the graphics card.
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch('next.html')

P.one("""renderer.setAnimationLoop(now => {
  profFrameStart(now);""", """/* --- Work only when the picture changes. `still.n` counts the frames since the view last moved or anything was in hand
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
  profFrameStart(now); stillFrame();""")
P.one("""  profT('sun shadow map', () => { if (typeof lightCfg !== 'undefined' && enhU.uEnh.value) renderShadowMap(); });""",
      """  profT('sun shadow map', () => { if (typeof lightCfg !== 'undefined' && enhU.uEnh.value && shadowDue()) { renderShadowMap(); still.sun.copy(enhU.uSunW.value); } });""")
P.one("""  const ao = profT('SSAO pass', () => typeof ssaoPass === 'function' && ssaoPass());""",
      """  const ao = profT('SSAO pass', () => typeof ssaoPass === 'function' && (ssaoDue() ? ssaoPass() : ssaoKeep()));""")

# ---- the picture's sharpness (View): how many of the screen's own pixels it is drawn with
P.one("renderer.setPixelRatio(Math.min(devicePixelRatio, 2));", """const pxCfg = { cap: 2 };   // the most pixels drawn for each of the page's (2: full; less is lighter on the graphics card)
try { const v = +localStorage.getItem('lba2.px'); if (v >= 1 && v <= 2) pxCfg.cap = v; } catch { }
renderer.setPixelRatio(Math.min(devicePixelRatio, pxCfg.cap));""")
P.one("""        <button class="mi" id="photoBtn\"""", """        <label class="tog" title="How sharp the picture is drawn. Sharp: every pixel of the screen (as before). Balanced and Fast draw fewer and scale them up: lighter on the graphics card, a softer picture.">Picture <select id="optPx"><option value="2">Sharp</option><option value="1.5">Balanced</option><option value="1">Fast</option></select></label>
        <button class="mi" id="photoBtn\"""")
P.one("new ResizeObserver(resize).observe(view); resize();", """new ResizeObserver(resize).observe(view); resize();
{ const sel = document.getElementById('optPx'); sel.value = String(pxCfg.cap);
  sel.addEventListener('change', () => { pxCfg.cap = +sel.value || 2; try { localStorage.setItem('lba2.px', String(pxCfg.cap)); } catch { } renderer.setPixelRatio(Math.min(devicePixelRatio, pxCfg.cap)); resize(); }); }""")
P.save()
