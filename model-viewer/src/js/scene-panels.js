/* --- The Actors and Zones panels: everyone and every zone of the place in a list (as the Objects panel lists objects),
   found by name, picked with a click (a double-click on an island goes there); the scripts beside the actor in hand --- */
function placeScenes() {   // the scenes whose actors and zones are in the picture
  if (state.mode === 'room') return isoView.scene ? [isoView.scene] : [];
  return state.mode === 'isle' && state.isleShown ? isleScenesShown(state.isleShown) : [];
}
var plList = { ap: { sig: '', sel: '' }, zp: { sig: '', sel: '' } };
const plHead = sc => `<div class="ly-h">Scene ${sc.num}${state.mode === 'isle' ? ` · section ${sc.cubeX},${sc.cubeY}` : ''}</div>`;
function plShowSel(box, st, key) { if (key === st.sel) return; st.sel = key; const on = box.querySelector('.om-row.on'); if (on) on.scrollIntoView({ block: 'nearest' }); }
function actorListSync() {
  const box = opt('apList'); if (!box || !plList) return;
  const scenes = placeScenes(), q = opt('apFind').value.trim().toLowerCase(), sel = sceneEdit.sel;
  const sig = state.mode + '|' + q + '|' + scenes.map(sc => sc.num + ':' + sc.actors.map(o => (o.flags & SPRITE_3D ? 's' + o.sprite : 'm' + o.file3d)).join('.')).join(',');
  if (sig !== plList.ap.sig) {
    plList.ap.sig = sig; let n = 0, html = '';
    for (const sc of scenes) {
      const rows = [], row = (kind, i, name, sub, ic) => { if (q && !(name + ' ' + sub).toLowerCase().includes(q)) return; n++;
        rows.push(`<div class="om-row" data-sc="${sc.num}" data-kind="${kind}" data-i="${i}"><span class="om-ic">${ic}</span><span class="om-name">${esc(name)}</span><span class="om-sub">${esc(sub)}</span></div>`); };
      row('hero', 0, "Twinsen's start", '', '&#9733;');
      for (const o of sc.actors) { const spr = o.flags & SPRITE_3D; row('actor', o.index, `Actor ${o.index}`, spr ? `sprite ${o.sprite}` : `model ${o.file3d}`, spr ? '&#9635;' : '&#9787;'); }
      if (rows.length) html += plHead(sc) + rows.join('');
    }
    box.innerHTML = html || `<div class="om-none">${q ? 'Nobody by that name here.' : 'No scene here: open SCENE.HQR, or pick the scenes in View.'}</div>`;
    opt('apCount').textContent = `${n} in ${scenes.length} scene${scenes.length === 1 ? '' : 's'}`;
  }
  for (const r of box.querySelectorAll('.om-row')) r.classList.toggle('on', !!sel && sel.sc.num === +r.dataset.sc && sel.kind === r.dataset.kind && (sel.kind !== 'actor' || sel.index === +r.dataset.i));
  plShowSel(box, plList.ap, sel ? `${sel.sc.num}/${sel.kind}/${sel.index || 0}` : '');
  apScriptsSync();
}
function apScriptsSync() {   // the scripts' button: whether they are open on the actor in hand
  const b = opt('apScripts'), sel = sceneEdit.sel; if (!b) return;
  const sv = scriptView.open && sel && sel.kind !== 'point' && scriptView.scene === sel.sc && scriptView.actor === (sel.kind === 'hero' ? 0 : sel.index);
  b.classList.toggle('on', !!sv); b.textContent = sv ? 'Close scripts' : 'Read scripts';
}
function zoneListSync() {
  const box = opt('zpList'); if (!box || !plList) return;
  const scenes = placeScenes(), q = opt('zpFind').value.trim().toLowerCase(), sel = zoneEdit.sel;
  const sig = state.mode + '|' + q + '|' + scenes.map(sc => sc.num + ':' + sc.zones.map(z => z.type + '.' + z.num).join(',')).join(';');
  if (sig !== plList.zp.sig) {
    plList.zp.sig = sig; let n = 0, html = '';
    for (const sc of scenes) {
      const rows = [];
      sc.zones.forEach((z, i) => {
        const t = z.type === 5 ? gameText(3 + sc.island, z.num) : null, type = ZONE_TYPES[z.type] || `type ${z.type}`;
        const sub = z.type === 0 ? `to scene ${z.num}${scenePlace(z.num) ? ` · ${scenePlace(z.num)}` : ''}` : t ? `“${String(t).slice(0, 30)}${String(t).length > 30 ? '…' : ''}”` : `${z.num}`, name = `Zone ${i} · ${type}`;
        if (q && !(name + ' ' + sub).toLowerCase().includes(q)) return; n++;
        rows.push(`<div class="om-row" data-sc="${sc.num}" data-i="${i}" title="${esc(name + ' · ' + sub)}"><span class="om-ic"><span class="om-dot" style="color:${ZONE_COLOURS[z.type] || '#b0b0b0'}; background:currentColor"></span></span><span class="om-name">${esc(name)}</span><span class="om-sub">${esc(sub)}</span></div>`);
      });
      if (rows.length) html += plHead(sc) + rows.join('');
    }
    box.innerHTML = html || `<div class="om-none">${q ? 'No zone by that name here.' : 'No zones here.'}</div>`;
    opt('zpCount').textContent = `${n} zone${n === 1 ? '' : 's'}`;
  }
  for (const r of box.querySelectorAll('.om-row')) r.classList.toggle('on', !!sel && sel.sc.num === +r.dataset.sc && sel.index === +r.dataset.i);
  plShowSel(box, plList.zp, sel ? `${sel.sc.num}/${sel.index}` : '');
}
const plScene = n => placeScenes().find(sc => sc.num === n);
const plGo = (sc, x, y, z) => { if (state.mode === 'isle') goTo(sc.cubeX * SECTION + x, y, sc.cubeY * SECTION + z); };
opt('apFind').addEventListener('input', actorListSync);
opt('zpFind').addEventListener('input', zoneListSync);
for (const ev of ['click', 'dblclick']) {
  opt('apList').addEventListener(ev, e => {
    const r = e.target.closest('.om-row'), sc = r && plScene(+r.dataset.sc); if (!sc) return;
    const sel = r.dataset.kind === 'hero' ? { sc, kind: 'hero' } : { sc, kind: 'actor', index: +r.dataset.i };
    if (ev === 'click') selectSceneThing(sel); else { const p = selPos(sel); plGo(sc, p[0], p[1], p[2]); }
  });
  opt('zpList').addEventListener(ev, e => {
    const r = e.target.closest('.om-row'), sc = r && plScene(+r.dataset.sc); if (!sc) return;
    if (ev === 'click') selectZone({ sc, index: +r.dataset.i }); else { const b = sc.zones[+r.dataset.i].box; plGo(sc, (b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2); }
  });
}
// their sections fold as the Objects inspector's do (and are remembered with them)
document.querySelectorAll('#actorPanel .ip-sec, #zonePanel .ip-sec').forEach(s => {
  s.classList.toggle('closed', ipSecs[s.dataset.sec] === false);
  s.querySelector('.ip-sec-h').addEventListener('click', e => {
    if (e.target.closest('button, select, input')) return;
    const shut = s.classList.toggle('closed'); ipSecs[s.dataset.sec] = !shut; try { localStorage.setItem('lba2.ipSecs', JSON.stringify(ipSecs)); } catch { }
  });
});
// the scripts: closed with their own button; as wide as you drag them
opt('spClose').addEventListener('click', () => setScriptsOpen(false));
function applySpW() { if (uiCfg.spW) opt('scriptPanel').style.setProperty('--sp-w', Math.max(320, Math.min(1200, Math.round(uiCfg.spW))) + 'px'); }
opt('spGrip').addEventListener('pointerdown', e => {
  if (e.button !== 0) return; const g = opt('spGrip'), x0 = e.clientX, w0 = opt('scriptPanel').offsetWidth; e.preventDefault(); g.setPointerCapture(e.pointerId); g.classList.add('drag');
  const move = ev => { uiCfg.spW = w0 + (x0 - ev.clientX); applySpW(); }, up = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.classList.remove('drag'); saveUi(); if (state.mode === 'room') { fitRoom(); paintIso(); } };
  g.addEventListener('pointermove', move); g.addEventListener('pointerup', up);
});
applySpW();

