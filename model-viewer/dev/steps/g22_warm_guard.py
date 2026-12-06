import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the shaders built in the background, waited for here: three's own wait (compileAsync) stopped for good, with an error,
#     when a material it waited on was thrown away meanwhile (a lagoon built again while its shaders were still being
#     made), and the view then stood still until the 10 s were up. A material thrown away is no longer waited for ---
P.one("""const warm = { busy: false, t0: 0 };
function warmShaders() {
  if (warm.busy || typeof renderer.compileAsync !== 'function') return;
  warm.busy = true; warm.t0 = performance.now();
  const done = () => { warm.busy = false; };
  try { renderer.compileAsync(scene, camera).then(done, done); } catch { done(); }
  setTimeout(done, 10000);
}""", """const warm = { busy: false, t0: 0, n: 0, again: false };
function warmShaders() {
  if (typeof renderer.compile !== 'function') return;
  if (warm.busy) { warm.again = true; return; }   // (what was added meanwhile: built next)
  warm.busy = true; warm.again = false; warm.t0 = performance.now(); const my = ++warm.n;
  let mats = null; try { mats = renderer.compile(scene, camera); } catch { }
  if (!(mats instanceof Set)) { warm.busy = false; return; }
  const props = renderer.properties;
  const check = () => {
    if (warm.n !== my || !warm.busy) return;
    for (const m of mats) { const p = props.get(m).currentProgram; if (!p || typeof p.isReady !== 'function' || p.isReady()) mats.delete(m); }   // (ready, or thrown away)
    if (!mats.size || performance.now() - warm.t0 > 10000) { warm.busy = false; if (warm.again) warmShaders(); return; }
    setTimeout(check, 10);
  };
  check();
}""")
P.save()
