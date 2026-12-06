import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()

# 1) the tray's pictures: made one at a time in the background, and only for pictures on screen (73 parts took 7 s,
#    all at once, at every load, though the tray was not open)
P.one("""function trayThumb(t) {
  if (!state.isleShown || state.mode !== 'isle') return '';
  if (trayThumbs.has(t.own)) return trayThumbs.get(t.own);""", """// a part's picture now if it is made, else a blank one, and it is made soon: one at a time, when its picture is on screen
// (the tray, the build menu, the kits list), so a load or a hidden tray never waits for them
const TRAY_BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const trayQ = { want: new Map(), t: 0 };
function trayThumb(t) {
  if (!state.isleShown || state.mode !== 'isle') return '';
  const u = trayThumbs.get(t.own); if (u !== undefined) return u;
  trayQ.want.set(t.own, t); trayQPump(30); return TRAY_BLANK;
}
function trayQPump(ms) { if (!trayQ.t && trayQ.want.size) trayQ.t = setTimeout(trayQStep, ms); }
function trayQStep() {
  trayQ.t = 0; if (!state.isleShown || state.mode !== 'isle') { trayQPump(800); return; }
  const imgs = [...document.querySelectorAll('img[data-thumb]')];
  let made = false, waiting = false;
  for (const [own, t] of trayQ.want) {
    const mine = imgs.filter(i => i.dataset.thumb === own);
    if (!mine.length) { trayQ.want.delete(own); continue; }   // nothing shows it any more
    if (!mine.some(i => i.offsetParent !== null)) { waiting = true; continue; }   // on no open panel: later
    trayQ.want.delete(own); const url = trayThumbMake(t); for (const i of mine) i.src = url || TRAY_BLANK; made = true; break;
  }
  if (trayQ.want.size) trayQPump(made ? 16 : waiting ? 700 : 30);
}
function trayThumbMake(t) {
  if (trayThumbs.has(t.own)) return trayThumbs.get(t.own);""")
P.one("""    + `<img src="${trayThumb(t)}" alt=""><span class="tr-n">""", """    + `<img src="${trayThumb(t)}" data-thumb="${esc(t.own)}" alt=""><span class="tr-n">""")
P.one("""pic: t ? `<img src="${trayThumb(t)}" alt="">` : '<span class="bb-ic">❖</span>'""", """pic: t ? `<img src="${trayThumb(t)}" data-thumb="${esc(t.own)}" alt="">` : '<span class="bb-ic">❖</span>'""")
P.one("""pic: `<img src="${trayThumb(t)}" alt="">`, del: true }));""", """pic: `<img src="${trayThumb(t)}" data-thumb="${esc(t.own)}" alt="">`, del: true }));""")
P.one("""`<img class="kit-pic" src="${trayThumb(pic)}" alt="">`""", """`<img class="kit-pic" src="${trayThumb(pic)}" data-thumb="${esc(pic.own)}" alt="">`""")

# 2) shaders built off the main thread: the first picture of an island waited ~5 s for every program at once, the page
#    frozen. compileAsync (KHR_parallel_shader_compile) builds them while the page stays free; frames wait meanwhile.
P.one("""function selectIsland(name) {
  const isle = state.isles.get(name); if (!isle || !isle.ile) return;
  try { showIsland(isle); } catch (err) { status(`${name}: ${err.message}`, true); }""", """// the shaders an island needs, built in the background (KHR_parallel_shader_compile): the page stays free meanwhile, and the
// view is drawn once they are ready (at most 10 s later, whatever happens)
const warm = { busy: false, t0: 0 };
function warmShaders() {
  if (warm.busy || typeof renderer.compileAsync !== 'function') return;
  warm.busy = true; warm.t0 = performance.now();
  const done = () => { warm.busy = false; };
  try { renderer.compileAsync(scene, camera).then(done, done); } catch { done(); }
  setTimeout(done, 10000);
}
function selectIsland(name) {
  const isle = state.isles.get(name); if (!isle || !isle.ile) return;
  try { showIsland(isle); warmShaders(); } catch (err) { status(`${name}: ${err.message}`, true); }""")
P.one("""  profT('sun shadow map', () => {""", """  if (warm.busy && performance.now() - warm.t0 < 10000) { profFrameEnd(); return; }   // (its shaders are still being built)
  profT('sun shadow map', () => {""")
# a still view: the picture 20 times a second rather than 30 (every third frame), the game's own animations look the same
P.one("""  if (still.n > 240 && (still.frame & 1) && !(prof && prof.on)) { profFrameEnd(); return; }   // still for 4 s: the picture every other frame (any move: every frame again)""",
      """  if (still.n > 240 && still.frame % 3 && !(prof && prof.on)) { profFrameEnd(); return; }   // still for 4 s: the picture every third frame (any move: every frame again)""")

# 3) putting your edits back: no fixed waits (showing an island is done when selectIsland returns), only yields to the page,
#    which a hidden tab does not hold back as it holds back timers (there each wait could take a minute)
P.one("""async function journalRestore(snap) {
  const back = state.isleShown ? state.isleShown.name : null, backMode = state.mode, wait = ms => new Promise(r => setTimeout(r, ms));""",
      """const nextTask = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
async function journalRestore(snap) {
  const back = state.isleShown ? state.isleShown.name : null, backMode = state.mode;
  const until = async (ok, ms) => { const t0 = performance.now(); while (!ok() && performance.now() - t0 < ms) await nextTask(); };""")
P.one("""    if (i >= 0) { select(i); await wait(200); commitModel('as you had it (from the project)', jUn64(b.data)); }""",
      """    if (i >= 0) { select(i); await nextTask(); commitModel('as you had it (from the project)', jUn64(b.data)); }""")
P.one("""    if (!state.isleShown || state.isleShown.name !== data.isle) { selectIsland(data.isle); await wait(1200); }
    let isle = state.isleShown;
    for (let k = 0; k < 60 && data.models.length && !(isle && isle.obl && isle.obl.length); k++) { await wait(250); isle = state.isleShown; }   // its .OBL (models) may still be loading""",
      """    if (!state.isleShown || state.isleShown.name !== data.isle) { selectIsland(data.isle); await nextTask(); }
    await until(() => state.isleShown && state.isleShown.name === data.isle && (!data.models.length || (state.isleShown.obl && state.isleShown.obl.length)), 15000);   // its .OBL (models) may still be loading
    const isle = state.isleShown;""")

# 4) a batch of files (Open game folder): the file and entry lists drawn once at the end, not after each of 40 files
P.one("""  state.batch = false;
  if (state.pendingIsle) selectIsland(state.pendingIsle);""", """  state.batch = false;
  if (state.entriesPending) { state.entriesPending = false; renderEntries(); }
  if (state.pendingIsle) selectIsland(state.pendingIsle);""")
P.one("""function renderEntries() {""", """function renderEntries() {
  if (state.batch) { state.entriesPending = true; return; }   // (opening a batch of files: once, at the end)""")

# 5) a lit ball: the unit sphere is made once (it was made anew for each of ~700 balls)
P.one("""  const sg = new THREE.SphereGeometry(1, 18, 14).toNonIndexed(), sp = sg.attributes.position.array, N = sp.length / 3, top = Math.max(c & 15, t || 0, 2) / 15 * 16384;""",
      """  const sp = litSphereGeo.unit || (litSphereGeo.unit = new THREE.SphereGeometry(1, 18, 14).toNonIndexed().attributes.position.array), N = sp.length / 3, top = Math.max(c & 15, t || 0, 2) / 15 * 16384;""")
P.one("""  for (let i = 0; i < N * 3; i++) { pos[i] = sp[i] * r; nor[i] = sp[i] * top; }
  sg.dispose();""", """  for (let i = 0; i < N * 3; i++) { pos[i] = sp[i] * r; nor[i] = sp[i] * top; }""")
P.save()
