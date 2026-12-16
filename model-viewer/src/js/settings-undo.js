/* --- Undo for settings: every fader, switch, colour, sound button and world pick in the Light panel and the World menu is
   a step Ctrl+Z (and Undo) takes back, in turn with the island's own edits (whichever came last). A step is taken on
   release (a fader's whole drag is one), from what everything was when you took hold of it. The running clock of the
   day and night never counts as a change. --- */
var setUndo = { undo: [], redo: [], pending: null };
function settingsSnap() {
  return { w: worldSnap(), sand: JSON.parse(JSON.stringify(sandCfg)), lag: JSON.parse(JSON.stringify(lagoonCfg)), lt: lightning.amt, dither: enhU.uDither.value, cur: worldUi.cur, keep: worldUi.keepTime };
}
const settingsKey = S => { const c = JSON.parse(JSON.stringify(S)); if (c.w.playing) delete c.w.time; return JSON.stringify(c); };   // (a running clock isn't a change)
function settingsPut(S) {
  const keep = worldUi.keepTime; worldUi.keepTime = false;
  const W = JSON.parse(JSON.stringify(S.w)); if (W.playing && atmo.playing) W.time = atmo.time;   // a running clock runs on
  try { worldApply(W); } finally { worldUi.keepTime = S.keep ?? keep; }
  for (const k of Object.keys(sandCfg)) if (S.sand[k] !== undefined) sandCfg[k] = JSON.parse(JSON.stringify(S.sand[k])); saveSand(); sandSyncUi();
  for (const k of Object.keys(lagoonCfg)) if (!(k in S.lag)) delete lagoonCfg[k]; for (const k of Object.keys(S.lag)) lagoonCfg[k] = JSON.parse(JSON.stringify(S.lag[k])); saveLagoon(); if (typeof lagoonUi === 'function') lagoonUi();
  lightning.amt = S.lt; opt('lpLightning').value = Math.round(S.lt * 100); opt('lpLightningVal').textContent = Math.round(S.lt * 100) + '%'; try { localStorage.setItem('lba2.lightning', String(S.lt)); } catch { }
  if (enhU.uDither.value !== S.dither) { opt('lpDither').checked = !!S.dither; opt('lpDither').dispatchEvent(new Event('change')); }
  opt('optKeepTime').checked = worldUi.keepTime; worldUi.cur = S.cur; saveWorld(); renderWorldMenu(); updateArtPanel(); updateLightPanel();
}
const setIsleLen = () => { const isle = state.isleShown; return isle && state.mode === 'isle' ? isleHist(isle).undo.length : 0; };
function settingsGrab() { if (state.mode === 'isle') setUndo.pending = { snap: settingsSnap(), at: performance.now() }; }
function settingsCommit(label) {
  const P = setUndo.pending; if (!P || state.mode !== 'isle') return;
  const now = settingsSnap(); if (settingsKey(now) === settingsKey(P.snap)) return;
  setUndo.undo.push({ before: P.snap, after: now, isleLen: setIsleLen(), label: label || 'a setting' }); if (setUndo.undo.length > 200) setUndo.undo.shift();
  setUndo.redo.length = 0; setUndo.pending = { snap: now, at: performance.now() }; updateIsleUi();
}
// Ctrl+Z / Undo: the settings' step if it came after the island's last edit (the island's undo is where it was then)
function setUndoStep(redo) {
  const st = redo ? setUndo.redo : setUndo.undo, e = st[st.length - 1]; if (!e || state.mode !== 'isle') return false;
  st.pop(); settingsPut(redo ? e.after : e.before); (redo ? setUndo.undo : setUndo.redo).push(e); setUndo.pending = null;
  updateIsleUi(); status(`${redo ? 'Redid' : 'Undid'}: ${e.label}`); return true;
}
{ const labelOf = el => { if (!el) return ''; if (el.tagName === 'BUTTON' && el.textContent.trim()) return el.textContent.trim().replace(/\s*×\s*$/, '').slice(0, 40); const lab = el.closest('label'); if (lab && lab.textContent.trim()) return lab.textContent.trim();
    const row = el.closest('.row'), prev = row && row.previousElementSibling; if (prev && prev.textContent.trim()) return prev.textContent.trim();
    return (el.title || el.textContent || el.id || '').trim().slice(0, 40); };
  for (const id of ['lightPanel', 'worldMenu']) { const root = opt(id); if (!root) continue;
    root.addEventListener('pointerdown', settingsGrab, true);
    root.addEventListener('keydown', e => { if (e.target.matches && e.target.matches('input, select')) settingsGrab(); }, true);
    root.addEventListener('change', e => setTimeout(() => settingsCommit(labelOf(e.target)), 0));
    root.addEventListener('click', e => { const b = e.target.closest('button, .wp-item, [data-world]'); if (b) setTimeout(() => settingsCommit(labelOf(b)), 0); });
  }
}
function worldDone() {
  if (state.mode === 'room' && typeof roomLightCfg === 'object' && roomLightCfg) { roomLightCfg = { ...lightVals(), cur: worldUi.cur }; saveRoomLight(); } updateLightPanel(); worldUi.dirty = false; saveWorld(); renderWorldMenu(); if (typeof updateInspector === 'function') updateInspector(); }
// a browser with no look of its own: RC4, all of it (its clock too), on the first island shown
function worldDefault() {
  worldUi.fresh = false; const k = worldUi.keepTime; worldUi.keepTime = false;
  if (localStorage.getItem('lba2.ambLock') === null) { ambLock.on = true; ambLock.v = 0.23; saveAmbLock(); syncWorldHead(); }   // (RC4 keeps its ambient at 23% through the day)
  try { worldApplyId('rc4'); } finally { worldUi.keepTime = k; saveWorld(); }
}
function worldApplyId(id) {
  if (state.mode === 'room' && typeof roomLook === 'object' && !roomLook.active && !(roomLook.beforePick && roomLook.beforePick.room === state.roomShown)) roomLook.beforePick = { room: state.roomShown, snap: roomLookSnap() };
  const kind = state.mode === 'room' ? 'room' : 'isle', p = WORLD_PRESETS.find(x => x.id === id) || worldUi.mine.find(x => 'mine:' + x.name === id && presetKind(x) === kind) || worldUi.mine.find(x => 'mine:' + x.name === id);
  if (!p) return;
  worldUi.cur = id; worldApply(p.snap || p);
  status(`World: ${p.name}.${ambLock && ambLock.on ? ` Ambient stays at ${Math.round(ambLock.v * 100)}% (locked).` : ''}`);
}
function renderWorldMenu() {
  const isle = state.mode === 'isle', room = state.mode === 'room', g = opt('wpGrid'), cur = worldUi.cur, mine = worldUi.mine.filter(m => presetKind(m) === (room ? 'room' : 'isle'));
  const list = isle ? WORLD_PRESETS : WORLD_PRESETS.filter(p => p.id === 'game' || p.id === 'own');
  const card = (id, name, bg, title, del) => `<button class="wp-card${id === cur ? ' on' : ''}" data-wp="${esc(id)}" title="${esc(title || name)}"><span class="wp-sw" style="background:${bg}"></span><span class="wp-n">${esc(name)}</span>${del ? `<span class="wp-del" data-del="${esc(id)}" title="Forget this look">×</span>` : ''}</button>`;
  g.innerHTML = list.map(p => card(p.id, p.id === 'own' && !isle ? 'Enhanced' : p.name, presetSwatch(p), p.note)).join('')
    + ((isle || room) && mine.length ? `<div class="wp-h">Your ${room ? 'room ' : ''}presets</div>` + mine.map(m => card('mine:' + m.name, m.name, room ? 'linear-gradient(180deg, #2a1e14 0%, #a8743c 62%, #3a2a1c 100%)' : presetSwatch({ sky: m.snap.sky === 'original' || m.snap.sky === 'dayCycle' ? 'springMorning' : m.snap.sky, rain: m.snap.rain }), 'Your preset (× forgets it)', true)).join('') : '');
  opt('wpSave').hidden = !(isle || room);
  const p = WORLD_PRESETS.find(x => x.id === cur) || mine.find(x => 'mine:' + x.name === cur);   // a preset of the other kind isn't this one's look
  opt('worldLbl').textContent = !lightCfg.on ? 'As the game' : p && !(isle === false && p.sky && p.sky !== 'original') ? p.name + (worldUi.dirty ? ' *' : '') : 'Enhanced';
  opt('wpAdjust').classList.toggle('on', worldUi.panel);
  { const own = room && typeof roomLook === 'object' && !!roomLook.active; opt('lightPanel').classList.toggle('lp-roomown', own); opt('lpScopeRoom').hidden = !own; }
  const rl = opt('wpRoomLook'), rn = state.roomShown, has = room && rn !== null && rn !== undefined && roomLooks.get(String(rn));
  rl.hidden = !room || rn === null || rn === undefined || (!has && !cur);
  if (!rl.hidden) { rl.textContent = has ? `Room ${rn} keeps "${roomLookName(has)}" ✓` : `Keep this look for room ${rn}`; rl.classList.toggle('on', !!has); }
  syncWorldHead();
}
opt('wpRoomLook').addEventListener('click', () => {
  const rn = state.roomShown; if (rn === null || rn === undefined) return; const key = String(rn), had = roomLooks.get(key);
  if (had && (!worldUi.cur || had === worldUi.cur)) { roomLooks.delete(key); saveRoomLooks(); status(`Room ${rn} has no look of its own now: it takes your general room look from the next time you go into it.`); }
  else if (worldUi.cur) {
    if (!roomLook.active) roomLook.general = roomLook.beforePick && roomLook.beforePick.room === rn ? roomLook.beforePick.snap : roomLookSnap();   // the look you had before picking this one
    roomLooks.set(key, worldUi.cur); roomLook.active = worldUi.cur; saveRoomLooks();
    status(`Room ${rn} keeps "${roomLookName(worldUi.cur)}" from now on.${worldUi.dirty ? ' Your changes since picking it aren\'t in the preset: Update writes them in.' : ''}`);
  }
  renderWorldMenu(); if (typeof renderList === 'function') try { renderList(); } catch { }
});
opt('wpGrid').addEventListener('click', e => {
  const del = e.target.closest('[data-del]');
  if (del) { const nm = del.dataset.del.slice(5); worldUi.mine = worldUi.mine.filter(m => m.name !== nm); if (worldUi.cur === del.dataset.del) worldUi.cur = null; saveWorld(); renderWorldMenu(); e.stopPropagation(); return; }
  const b = e.target.closest('[data-wp]'); if (b) worldApplyId(b.dataset.wp);
});
// your own presets: the look as it is now, under your name (the same name writes over it)
function saveMyLook(name) {
  name = String(name || '').trim().slice(0, 40); if (!name) { status('Give the preset a name first.', true); return false; }
  const had = worldUi.mine.some(m => m.name === name && presetKind(m) === (state.mode === 'room' ? 'room' : 'isle'));
  const kind = state.mode === 'room' ? 'room' : 'isle';
  worldUi.mine = worldUi.mine.filter(m => !(m.name === name && presetKind(m) === kind)).concat([{ name, kind, snap: worldSnap() }]); worldUi.cur = 'mine:' + name; worldUi.dirty = false;
  if (kind === 'room') { roomLightCfg = { ...lightVals(), cur: worldUi.cur }; saveRoomLight(); }
  saveWorld(); renderWorldMenu(); updateLightPanel();
  status(had ? `Updated your preset "${name}".` : `Saved your preset "${name}". It's in World ▾ under Your presets.`); return true;
}
const myCur = () => worldUi.cur && worldUi.cur.startsWith('mine:') && worldUi.mine.some(m => 'mine:' + m.name === worldUi.cur) ? worldUi.cur.slice(5) : null;
function suggestName() { const p = WORLD_PRESETS.find(x => x.id === worldUi.cur), base = p && p.id !== 'game' ? `My ${p.name.toLowerCase()}` : 'My look'; let n = base, i = 2; while (worldUi.mine.some(m => m.name === n)) n = `${base} ${i++}`; return n; }
opt('wpSave').addEventListener('click', () => { const f = opt('wpSaveForm'); f.hidden = !f.hidden; if (!f.hidden) { opt('wpName').value = suggestName(); opt('wpName').focus(); opt('wpName').select(); } });
opt('wpSaveOk').addEventListener('click', () => { if (saveMyLook(opt('wpName').value)) opt('wpSaveForm').hidden = true; });
opt('wpUpd').addEventListener('click', () => { const n = myCur(); if (n) saveMyLook(n); });
opt('lpSaveBtn').addEventListener('click', () => { if (saveMyLook(opt('lpName').value || suggestName())) opt('lpName').value = ''; });
opt('lpUpdBtn').addEventListener('click', () => { const n = myCur(); if (n) saveMyLook(n); });
for (const [id, go] of [['wpName', 'wpSaveOk'], ['lpName', 'lpSaveBtn']]) opt(id).addEventListener('keydown', e => {
  e.stopPropagation();   // typing a name is not editor keys
  if (e.key === 'Enter') opt(go).click();
  if (e.key === 'Escape') { if (id === 'wpName') opt('wpSaveForm').hidden = true; else e.target.blur(); }
});
// the panel: always in its corner, folded to one bar unless you open it
function setWorldOpen(v) { worldUi.panel = !!v; if (v && uiCfg.dockOff) { uiCfg.dockOff = false; saveUi(); } saveWorld(); updateLightPanel(); renderWorldMenu(); uiSyncSoon(); }
opt('wpAdjust').addEventListener('click', () => { setWorldOpen(!worldUi.panel); opt('worldMenu').open = false; });
opt('lpClose').addEventListener('click', () => setWorldOpen(!worldUi.panel));
opt('lpHead').addEventListener('click', e => { if (e.target.closest('button, input, .lp-amb')) return; setWorldOpen(!worldUi.panel); });
opt('lpOnBtn').addEventListener('click', () => setBox('optEnh', true));
opt('lpMode').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setBox('optEnh', b.dataset.m === '1'); });
// the ambient lock
var ambLock = { on: false, v: 0.3 };
try { const j = JSON.parse(localStorage.getItem('lba2.ambLock') || 'null'); if (j) { ambLock.on = !!j.on; ambLock.v = Math.min(0.8, Math.max(0, +j.v || 0)); } } catch { }
function saveAmbLock() { try { localStorage.setItem('lba2.ambLock', JSON.stringify(ambLock)); } catch { } }
function ambLocked(v) { return typeof ambLock === 'object' && ambLock && ambLock.on ? ambLock.v : v; }
opt('lpTimeMini').addEventListener('input', e => {   // straight to that hour: the day and night clock, stopped there
  const t = +e.target.value;
  if (!lightCfg.on) setBox('optEnh', true);
  if (atmo.preset !== 'dayCycle') { opt('lpSky').value = 'dayCycle'; setSkyPreset('dayCycle'); worldUi.cur = 'cycle'; }
  atmo.time = t; atmo.playing = false; worldUi.dirty = true;
  opt('lpTime').value = t; applyCycle(); updateLightPanel(); renderWorldMenu();
});
opt('lpRoomLightMini').addEventListener('input', e => {   // the room's main light
  if (!lightCfg.on) setBox('optEnh', true);
  lampCfg.main = +e.target.value / 100; opt('lpMain').value = e.target.value; worldUi.dirty = true;
  updateLightPanel(); renderWorldMenu();
});
function hhmm(t) { return `${String(Math.floor(t) % 24).padStart(2, '0')}:${String(Math.floor(t % 1 * 60)).padStart(2, '0')}`; }
opt('lpAmbLock').addEventListener('click', () => {
  ambLock.on = !ambLock.on; ambLock.v = enhU.uAmbient.value; saveAmbLock(); syncWorldHead();
  status(ambLock.on ? `Ambient locked at ${Math.round(ambLock.v * 100)}%: looks and the time of day leave it there (you can still move it).` : 'Ambient unlocked: looks set it again.');
});
if (ambLock.on) { enhU.uAmbient.value = ambLock.v; opt('lpAmb').value = Math.round(ambLock.v * 100); }
function syncWorldHead() {
  if (typeof ambLock !== 'object' || !ambLock || typeof worldUi !== 'object' || !worldUi) return;
  const cyc = atmo.preset === 'dayCycle' && lightCfg.on;
  opt('lpTimeBox').hidden = state.mode !== 'isle'; opt('lpTimeBox').classList.toggle('off', !cyc);
  opt('lpRoomLightBox').hidden = state.mode !== 'room'; opt('lpRoomLightMini').value = Math.round(lampCfg.main * 100); opt('lpRoomLightMiniVal').textContent = Math.round(lampCfg.main * 100) + '%';
  opt('lpTimeMini').value = atmo.time; opt('lpTimeMiniVal').textContent = cyc ? hhmm(atmo.time) : '—';
  for (const id of ['lpAmbLock']) { const b = opt(id); b.classList.toggle('on', ambLock.on); b.textContent = ambLock.on ? '🔒' : '🔓'; b.title = ambLock.on ? `Ambient is locked at ${Math.round(ambLock.v * 100)}%: click to unlock` : 'Lock the ambient light: looks and the time of day leave it where it is'; }
  opt('lpAmbLbl').textContent = ambLock.on ? 'Ambient 🔒' : 'Ambient';
  opt('lpHeadName').textContent = lightCfg.on ? opt('worldLbl').textContent : '';
  for (const b of opt('lpMode').children) b.classList.toggle('on', (b.dataset.m === '1') === !!lightCfg.on);
  const open = !!worldUi.panel; opt('lpClose').textContent = open ? '▾' : '▴'; opt('lpClose').title = open ? 'Fold it down' : 'Open the fine controls';
  const mine = myCur(), upd = !!(mine && worldUi.dirty);
  for (const id of ['wpUpd', 'lpUpdBtn']) { opt(id).hidden = !upd; opt(id).textContent = upd ? `Update "${mine}"` : 'Update'; }
}
opt('worldMenu').addEventListener('toggle', () => {   // it opens leftward from the right end, but never past the left edge
  if (!opt('worldMenu').open) return; renderWorldMenu();
  const pop = opt('worldMenu').querySelector('.wp-pop'); pop.style.left = pop.style.right = '';
  if (pop.getBoundingClientRect().left < 4) { pop.style.left = '-1px'; pop.style.right = 'auto'; }
});
// a change by hand in the fine controls: the look is yours now (marked until you save it or pick another)
for (const ev of ['input', 'change']) opt('lightPanel').addEventListener(ev, e => { if (e.target.closest('#lpTabs, #lpSaveRow, #lpFindRow')) return; if (!worldUi.dirty) { worldUi.dirty = true; renderWorldMenu(); } });
for (const id of ['optEnh', 'optRain', 'optLights']) opt(id).addEventListener('change', () => renderWorldMenu());

