/* ==========================================================================================================
   THE SHELL: the dock on the right (its two panes, its width, folding it away), the bar of the tool in hand,
   the Library view of the Objects panel. It reads the panels as the rest of the page leaves them (which are
   hidden, which is open) and lays the page out to match: nothing else needs to know the dock is there.
   ========================================================================================================== */
const uiCfg = { dockW: 324, dockOff: false, help: false, view: 'scene' };
try { Object.assign(uiCfg, JSON.parse(localStorage.getItem('lba2.ui') || '{}')); } catch { }
const saveUi = () => { try { localStorage.setItem('lba2.ui', JSON.stringify(uiCfg)); } catch { } };
const uiShell = { queued: false, picked: '', panels: null };
const setHid = (el, v) => { if (el.hidden !== v) el.hidden = v; };   // (only a change: a mutation observer sees every write)
const DOCK_NAMES = { emitPanel: 'Emitter', bodyPanel: 'Model', actorPanel: 'Actors', zonePanel: 'Zones', modelPanel: 'Model', blockPanel: 'Blocks' };
function uiSync() {
  uiShell.queued = false;
  const app = opt('app'), dock = opt('dock'), lp = opt('lightPanel'); if (!dock) return;
  const panels = uiShell.panels || (uiShell.panels = [...dock.querySelectorAll('.dock-pane[data-pane="edit"] > div:not(#dockEmpty)')]);
  const shown = panels.find(p => !p.hidden), worldOk = !lp.hidden, worldOpen = worldOk && !lp.classList.contains('min');
  // what is picked, by its name in the panel: a new pick while the world's look is open brings its panel forward
  const ip = opt('islePanel'), picked = shown === ip && !opt('ipObjects').hidden ? (!opt('ipKitBlock').hidden ? 'kit:' + opt('kpName').value : opt('ipObjH').textContent + '|' + opt('ipSel').textContent) : shown ? shown.id + ':' + (shown.querySelector('h2') || {}).textContent : '';
  if (picked !== uiShell.picked) { const was = uiShell.picked; uiShell.picked = picked; if (worldOpen && was && picked && !/^Nothing picked/.test(picked) && shown) { setWorldOpen(false); return; } }
  const pane = worldOpen ? 'world' : 'edit';
  if (dock.dataset.pane !== pane) dock.dataset.pane = pane;
  setHid(opt('dockTabWorld'), !worldOk); setHid(opt('dockTabEdit'), !shown && worldOk);
  opt('dockTabEdit').classList.toggle('on', pane === 'edit'); opt('dockTabWorld').classList.toggle('on', pane === 'world');
  const name = !shown ? 'Edit' : shown === ip ? ({ 'Objects & lights': 'Objects' }[opt('ipTitle').textContent] || opt('ipTitle').textContent) : DOCK_NAMES[shown.id] || 'Edit';
  if (opt('dockTabEdit').textContent !== name) opt('dockTabEdit').textContent = name;
  app.classList.toggle('dock-none', !shown && !worldOpen); app.classList.toggle('dock-off', !!uiCfg.dockOff);
  opt('dockBtn').classList.toggle('on', !uiCfg.dockOff && (!!shown || worldOpen)); opt('dockBtn').disabled = !shown && !worldOpen;
  dock.classList.toggle('help-on', !!uiCfg.help); opt('dockHelp').classList.toggle('on', !!uiCfg.help);
  opt('ipInsp').classList.toggle('lit', !!(typeof lightEdit !== 'undefined' && lightEdit && lightEdit.sel));   // a light is picked: its settings first
  // the bar of the Objects tool: what you add, how the gizmo moves it
  setHid(opt('objBar'), !(!ip.hidden && !opt('ipObjects').hidden));
  // the Objects panel: the scene, or the Library
  const io = opt('ipObjects'), view = uiCfg.view === 'lib' ? 'lib' : 'scene';
  if (io.dataset.view !== view) io.dataset.view = view;
  opt('ipView').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  if (view === 'lib') { const kit = !opt('ipKitBlock').hidden, any = kit || !/^Nothing picked/.test(opt('ipObjH').textContent); setHid(opt('libSel'), !any); if (any && opt('libSelName').textContent !== (kit ? (opt('kpName').value || 'A kitbash') : opt('ipObjH').textContent)) opt('libSelName').textContent = kit ? (opt('kpName').value || 'A kitbash') : opt('ipObjH').textContent; }
}
function uiSyncSoon() { if (uiShell.queued) return; uiShell.queued = true; queueMicrotask(uiSync); }
new MutationObserver(uiSyncSoon).observe(opt('dock'), { attributes: true, subtree: true, attributeFilter: ['hidden', 'class'] });
new MutationObserver(uiSyncSoon).observe(opt('ipObjH'), { childList: true, characterData: true, subtree: true });
new MutationObserver(uiSyncSoon).observe(opt('ipTitle'), { childList: true, characterData: true, subtree: true });
// the dock's tabs, its fold, its help
opt('dockTabEdit').addEventListener('click', () => { if (worldUi.panel) setWorldOpen(false); });
opt('dockTabWorld').addEventListener('click', () => { if (!worldUi.panel) setWorldOpen(true); });
function setDockOff(v) { uiCfg.dockOff = !!v; saveUi(); uiSync(); }
opt('dockFold').addEventListener('click', () => setDockOff(true));
opt('dockEdge').addEventListener('click', () => setDockOff(false));
opt('dockBtn').addEventListener('click', () => setDockOff(!uiCfg.dockOff));
opt('dockHelp').addEventListener('click', () => { uiCfg.help = !uiCfg.help; saveUi(); uiSync(); });
window.addEventListener('keydown', e => {   // Tab: the picked model's editor and back, as Blender's edit mode (N: the panel)
  if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || (typeof play === 'object' && play && play.on)) return;
  if (bbTab()) e.preventDefault();
});
// its width: drag its left edge (double-click: its own width again)
function applyDockW() { uiCfg.dockW = Math.max(264, Math.min(640, Math.round(uiCfg.dockW) || 324)); opt('app').style.setProperty('--dock-w', uiCfg.dockW + 'px'); }
opt('dockGrip').addEventListener('pointerdown', e => {
  if (e.button !== 0) return; const g = opt('dockGrip'), x0 = e.clientX, w0 = opt('dock').offsetWidth; e.preventDefault(); g.setPointerCapture(e.pointerId); g.classList.add('drag');
  const move = ev => { uiCfg.dockW = w0 + (x0 - ev.clientX); applyDockW(); }, up = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.classList.remove('drag'); saveUi(); };
  g.addEventListener('pointermove', move); g.addEventListener('pointerup', up);
});
opt('dockGrip').addEventListener('dblclick', () => { uiCfg.dockW = 324; applyDockW(); saveUi(); });
applyDockW();
// the Objects panel: Scene or Library; the Library's search (kits by name, parts by name)
opt('ipView').addEventListener('click', e => { const b = e.target.closest('button[data-view]'); if (!b) return; uiCfg.view = b.dataset.view; saveUi(); uiSync(); });
opt('libSelGo').addEventListener('click', () => { uiCfg.view = 'scene'; saveUi(); uiSync(); });
function libFilter() {
  const q = opt('libFind').value.trim().toLowerCase();
  for (const el of opt('kitList').children) el.classList.toggle('lib-hide', !!q && !el.classList.contains('ly-h') && !el.textContent.toLowerCase().includes(q));
  for (const el of opt('trayGrid').children) el.classList.toggle('lib-hide', !!q && !((el.textContent || '') + ' ' + (el.title || '')).toLowerCase().includes(q));
}
opt('libFind').addEventListener('input', libFilter);
new MutationObserver(() => { if (opt('libFind').value) libFilter(); }).observe(opt('kitList'), { childList: true });
new MutationObserver(() => { if (opt('libFind').value) libFilter(); }).observe(opt('trayGrid'), { childList: true });
// the status line's whole text on hover (the bar shows one line of it)
new MutationObserver(() => { statusEl.title = statusEl.textContent; }).observe(statusEl, { childList: true, characterData: true, subtree: true });
uiSync();

