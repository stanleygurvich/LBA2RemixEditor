/* --- Rooms keep their own light: ambient, baked light, corners, main light, shadows and dither. Going from an island (or a
   model) to a room puts the room's in place, and coming back puts the island's back, so tuning one leaves the other. --- */
var roomView = { see: 0, isle: 0 };   // isle: islands (and models) as their light alone   // what the room shows: 0 the room, 1 its light only, 2 shadows, 3 corners and wall shade, 4 faces
var roomLooks = new Map(), roomLook = { active: null, general: null };
try { const j = JSON.parse(localStorage.getItem('lba2.roomLooks') || 'null'); if (j && typeof j === 'object') roomLooks = new Map(Object.entries(j)); } catch { }
function saveRoomLooks() { try { localStorage.setItem('lba2.roomLooks', JSON.stringify(Object.fromEntries(roomLooks))); } catch { } }
const roomLookSnap = () => ({ enh: lightCfg.on, lights: lampCfg.on, vals: lightVals(), fx: JSON.parse(JSON.stringify(roomFx)), cur: worldUi.cur, pow: lampCfg.pow, reach: lampCfg.reach, art: JSON.parse(JSON.stringify(artCfg)) });
const roomLookName = id => { const p = worldUi.mine.find(m => 'mine:' + m.name === id) || WORLD_PRESETS.find(x => x.id === id); return p ? p.name : id; };
function roomLookRestore() {
  const g = roomLook.general; roomLook.active = null; roomLook.general = null; if (!g) return;
  if (g.enh !== undefined) setBox('optEnh', !!g.enh); if (g.lights !== undefined) setBox('optLights', !!g.lights);
  lightPut(g.vals); Object.assign(roomFx, g.fx); lampCfg.pow = g.pow; lampCfg.reach = g.reach;
  opt('lpLamp').value = Math.round(lampCfg.pow * 100); opt('lpReach').value = lampCfg.reach;
  if (g.art) { for (const k of Object.keys(g.art)) artCfg[k] = g.art[k]; applyArt(false); }
  worldUi.cur = g.cur; worldUi.dirty = false;
  roomLightCfg = { ...lightVals(), cur: worldUi.cur }; saveRoomLight(); saveRoomFx(); syncRoomFx(); updateLightPanel(); renderWorldMenu();
}
// going into room n: its own look, or (leaving one that had its own) the general look back
function roomLookEnter(n) {
  const id = roomLooks.get(String(n));
  const known = id && (WORLD_PRESETS.some(x => x.id === id) || worldUi.mine.some(m => 'mine:' + m.name === id));
  if (roomLook.room !== n) roomLook.beforePick = null;
  if (known && roomLook.active === id && roomLook.room === n) return;   // the same room again (a scene change): your tweaks stay
  roomLook.room = n;
  if (known) {
    if (!roomLook.active) roomLook.general = roomLookSnap();
    roomLook.active = id;
    worldApplyId(id); status(`Room ${n} has its own look: ${roomLookName(id)}. Rooms without one keep your general room look.`);
  } else if (roomLook.active) roomLookRestore();
}
var roomFx = { bake: true, soft: 0.5, wallGrad: 0.5, wallShadows: false, smooth: true, relight: false, relief: 0.6, edge: 0.8, hiK: 0.6, shine: 3, hiCol: [1, 0.94, 0.82], lampTint: 0.5, rim: 1 };
try { const j = JSON.parse(localStorage.getItem('lba2.roomFx') || 'null'); if (j && typeof j === 'object') Object.assign(roomFx, j); } catch { }
delete roomFx.sheen;   // (a setting there was for a while)
function saveRoomFx() { try { localStorage.setItem('lba2.roomFx', JSON.stringify(roomFx)); } catch { } }
function syncRoomFx() {
  if (!opt('lpSoft')) return;
  opt('lpRoomView').value = String(roomView.see);
  opt('lpSoft').value = Math.round(roomFx.soft * 100); opt('lpSoftVal').textContent = Math.round(roomFx.soft * 100) + '%';
  opt('lpWallGrad').value = Math.round(roomFx.wallGrad * 100); opt('lpWallGradVal').textContent = Math.round(roomFx.wallGrad * 100) + '%';
  opt('lpWallSh').checked = !!roomFx.wallShadows; opt('lpSmooth').checked = roomFx.smooth !== false; opt('lpBake').checked = roomFx.bake !== false; opt('lpRelight').checked = !!roomFx.relight;
  opt('lpRelief').value = Math.round(roomFx.relief * 100); opt('lpReliefVal').textContent = Math.round(roomFx.relief * 100) + '%';
  opt('lpEdge').value = Math.round(roomFx.edge * 100); opt('lpEdgeVal').textContent = Math.round(roomFx.edge * 100) + '%';
  opt('lpHiK').value = Math.round(roomFx.hiK * 100); opt('lpHiKVal').textContent = Math.round(roomFx.hiK * 100) + '%'; opt('lpHiCol').value = toHex(roomFx.hiCol || [1, 0.94, 0.82]);
  opt('lpShine').value = roomFx.shine; opt('lpShineVal').textContent = roomFx.shine;
  opt('lpLampRim').value = Math.round((roomFx.rim ?? 1) * 100); opt('lpLampRimVal').textContent = Math.round((roomFx.rim ?? 1) * 100) + '%';
  opt('lpDay').value = Math.round((roomFx.day || 0) * 100); opt('lpDayVal').textContent = roomFx.day > 0 ? Math.round(roomFx.day * 100) + '%' : 'off';
  opt('lpLampTint').value = Math.round((roomFx.lampTint ?? 0.5) * 100); opt('lpLampTintVal').textContent = Math.round((roomFx.lampTint ?? 0.5) * 100) + '%';
}
const ROOM_LIGHT_DEFAULTS = { amb: 0.3, baked: 0.35, ao: 0.6, main: 1, shadows: true, dither: false };
var roomLightCfg = { ...ROOM_LIGHT_DEFAULTS };
try { const j = JSON.parse(localStorage.getItem('lba2.roomLight') || 'null'); if (j && typeof j === 'object') Object.assign(roomLightCfg, j); } catch { }
var placeLightSaved = null;   // the islands' settings while a room is shown
const lightVals = () => ({ amb: enhU.uAmbient.value, baked: enhU.uBaked.value, ao: lightCfg.ao, main: lampCfg.main, shadows: lightCfg.shadows, dither: !!enhU.uDither.value });
function lightPut(v) {
  enhU.uAmbient.value = v.amb; enhU.uBaked.value = v.baked; lightCfg.ao = v.ao; lampCfg.main = v.main; lightCfg.shadows = !!v.shadows; enhU.uDither.value = v.dither ? 1 : 0;
  opt('lpAmb').value = Math.round(v.amb * 100); opt('lpBaked').value = Math.round(v.baked * 100); opt('lpAO').value = Math.round(v.ao * 100); opt('lpMain').value = Math.round(v.main * 100);
  opt('lpShadows').checked = !!v.shadows; opt('lpDither').checked = !!v.dither;
}
function saveRoomLight() { try { localStorage.setItem('lba2.roomLight', JSON.stringify(roomLightCfg)); } catch { } }
function roomLightSwap(prev, next) {
  if (prev === next) return;
  if ((prev === 'room') !== (next === 'room')) setTimeout(() => applyArt(false), 0);   // the islands' art on or off for the room's characters
  if (next === 'room' && prev !== 'room') { placeLightSaved = { ...lightVals(), cur: worldUi.cur }; lightPut(roomLightCfg); worldUi.cur = roomLightCfg.cur || null; worldUi.dirty = false; }
  else if (prev === 'room' && next !== 'room') { if (roomLook.active) roomLookRestore(); roomLightCfg = { ...lightVals(), cur: worldUi.cur }; saveRoomLight(); if (placeLightSaved) { lightPut(placeLightSaved); worldUi.cur = placeLightSaved.cur ?? null; } placeLightSaved = null; worldUi.dirty = false; }
}
opt('lpSoft').addEventListener('input', e => { roomFx.soft = +e.target.value / 100; saveRoomFx(); syncRoomFx(); });
opt('lpWallGrad').addEventListener('input', e => { roomFx.wallGrad = +e.target.value / 100; saveRoomFx(); syncRoomFx(); });
opt('lpWallSh').addEventListener('change', e => { roomFx.wallShadows = e.target.checked; saveRoomFx(); });
opt('lpSmooth').addEventListener('change', e => { roomFx.smooth = e.target.checked; saveRoomFx(); });
opt('lpBake').addEventListener('change', e => { roomFx.bake = e.target.checked; saveRoomFx(); roomLight.depthGeo = null; roomLight.texGeo = null; relightRoomSoon(); });
opt('lpIsleView').addEventListener('change', e => { roomView.isle = +e.target.value; if (roomView.isle && !lightCfg.on) setBox('optEnh', true); status(roomView.isle ? 'The light alone: every surface grey, as bright as it is lit (lamps in their colours). See ▸ the island goes back.' : 'The island in its colours again.'); });
opt('lpRoomView').addEventListener('change', e => { roomView.see = +e.target.value; if (roomView.see && !lightCfg.on) setBox('optEnh', true); relightRoomSoon(); });
opt('lpRelight').addEventListener('change', e => { roomFx.relight = e.target.checked; saveRoomFx(); });
for (const [id, key, k] of [['lpRelief', 'relief', 100], ['lpEdge', 'edge', 100], ['lpHiK', 'hiK', 100], ['lpShine', 'shine', 1], ['lpLampRim', 'rim', 100], ['lpLampTint', 'lampTint', 100], ['lpDay', 'day', 100]]) opt(id).addEventListener('input', e => { roomFx[key] = +e.target.value / k; saveRoomFx(); syncRoomFx(); });
opt('lpHiCol').addEventListener('input', e => { roomFx.hiCol = fromHex(e.target.value); saveRoomFx(); });
for (const ev of ['input', 'change']) opt('lightPanel').addEventListener(ev, () => { if (state.mode === 'room') { roomLightCfg = { ...lightVals(), cur: worldUi.cur }; saveRoomLight(); } });

opt('lightPanel').addEventListener('input', relightRoomSoon);
opt('lightPanel').addEventListener('change', relightRoomSoon);
opt('optEnh').addEventListener('change', relightRoomSoon);
opt('optLights').addEventListener('change', e => {
  lampCfg.on = e.target.checked;
  if (lampCfg.on && !lightCfg.on) { opt('optEnh').checked = true; opt('optEnh').dispatchEvent(new Event('change')); }
  updateLightPanel(); relightRoomSoon();
});
opt('lpAO').addEventListener('input', e => { lightCfg.ao = +e.target.value / 100; updateLightPanel(); });

