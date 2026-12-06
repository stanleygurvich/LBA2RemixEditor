/* --- Lights while editing a model: its own light and glowing faces are listed under the model editor; picking one shows
   its controls there and puts the gizmo on it; picking a piece puts the gizmo back on the pieces --- */
function editKey() { const isle = state.isleShown, d = objEdit && objEdit.on ? objEdit.d : null; if (!isle || !d) return null; const sec = secOfDecor(isle.parsed, d); return sec ? decorKey(isle, sec, d) : null; }
function selOfEdited(s) { const k = editKey(); return !!(k && s && (s.kind === 'decor' || s.kind === 'emit') && s.key === k); }
function editPickLight(sel) {
  lightEdit.adding = null; lightEdit.sel = sel; lightEdit.focus = 'light'; lightEdit.on = true;
  updateLightSel(); updateInspector(); updateMeLights();
  status(`${lightName(sel)}: its controls are under the model. Drag the arrows to move the light; click a piece to move pieces again.`);
}
function updateMeLights() {
  const el = opt('meLights'), isle = state.isleShown, key = editKey(); if (!el) return;
  if (!key || !objEdit.src || objEdit.src.kind !== 'obl') { el.hidden = true; return; }
  const d = objEdit.d, sec = secOfDecor(isle.parsed, d), rec = lampCfg.inst.get(rk(key)), th = thingOfKey(isle, key), isL = !!(th && thingLight(isle, th)), s = lightEdit.sel;
  const btn = (k, label, on, title) => `<button data-li="${k}" class="${on ? 'on' : ''}" title="${esc(title)}">${esc(label)}</button>`;
  const items = [btn('obj', isL ? 'Its light' : 'Make it a light…', s && s.kind === 'decor' && s.key === key && lightEdit.focus === 'light', isL ? 'The light of this object: colour, strength, reach, where it shines from' : 'Light comes out of this object (you pick its colour and where)')];
  (rec && rec.emits || []).forEach((em, i) => items.push(btn('e' + i, `Glow ${i + 1}`, s && s.kind === 'emit' && s.key === key && s.i === i, `Glowing faces ${i + 1}: their colour, strength and reach`)));
  el.innerHTML = '<span class="muted">Lights</span>' + items.join('');
  el.hidden = false; void sec;
}
opt('meLights').addEventListener('click', e => {
  const b = e.target.closest('button[data-li]'); if (!b) return;
  const isle = state.isleShown, key = editKey(); if (!key) return;
  const d = objEdit.d, sec = secOfDecor(isle.parsed, d), k = b.dataset.li;
  editPickLight(k === 'obj' ? { kind: 'decor', key, d, sec } : { kind: 'emit', key, i: +k.slice(1), d, sec });
});
// right-click while editing: what to do with the piece under the mouse
function ctxEditOpen(x, y, pi) {
  const key = editKeyOf(pi, false); setPicked([key]);
  const lay = objEdit.layer, lbl = lay ? lay.label : 'this piece';
  ctxm.hit = { edit: true };
  ctxShow(x, y, { title: lbl, sub: `of ${objEdit.src.title.toLowerCase()}`, groups: [
    ['Make it', CM('e-glass', 'Glass', { icon: '◇' }), CM('e-see', 'See-through', { icon: '◌' }), CM('e-glow', 'Glow', { icon: '✺' }), CM('e-solid', 'Solid again', { icon: '■' })],
    [CM('e-copy', 'Copy material', { icon: '⧉' }), matClip ? CM('e-paste', `Paste material (${matWord(matClip)})`, { icon: '⎘' }) : null, CM('e-tray', 'Copy to builder', { icon: '⇲' }), CM('e-light', 'Lights of this object…', { icon: '✺' })],
    [CM('e-del', 'Delete this piece', { icon: '✕', key: 'Del', danger: true })],
    [CM('e-done', 'Done editing', { icon: '✓', key: 'Esc' })]] });
}
function editMenuAct(a) {
  if (a === 'e-tray') { opt('meToTray').click(); return; }
  if (a === 'e-del') { deletePicked(); return; }
  if (a === 'e-copy') { matCopy(); return; }
  if (a === 'e-paste') { matPaste(); return; }
  if (a === 'e-done') { opt('meDone').click(); return; }
  if (a === 'e-light') { const isle = state.isleShown, key = editKey(); if (key) editPickLight({ kind: 'decor', key, d: objEdit.d, sec: secOfDecor(isle.parsed, objEdit.d) }); return; }
  const m = { 'e-glass': 'glass', 'e-see': 'see', 'e-glow': 'glow', 'e-solid': 'solid' }[a]; const b = m && opt('meMat').querySelector(`[data-mat="${m}"]`); if (b) b.click();
}

// a BODY.HQR model (a character or a prop) to the tray: as shown in the model view (its pose), or at rest from the list
function copyBodyToTray(i, posed) {
  const it = state.list[i]; if (!it || !it.isBody) return;
  const bytes = hqrEntryData(it.entry), pose = posed && state.mode === 'body' && state.selected === i && state.body ? currentPose() : null;
  const name = `${it.archive.name.replace(/\.HQR$/i, '').slice(0, 4)} ${it.entry.index}${pose && player.anim ? ' pose' : ''}`;
  const t = copyToTray(bytes, null, name, 'BODY', pose);
  if (t) status(`Copied ${it.archive.name} #${it.entry.index}${pose && player.anim ? ' in the pose shown' : ''} to the builder's tray (${t.faces} faces). On an island: Objects tool → Parts tray, click it, then click where it goes. Its textures (the characters' page) are copied into the island's page when you place it.`);
}
opt('bodyToTray').addEventListener('click', () => { if (state.mode === 'body' && state.selected >= 0) copyBodyToTray(state.selected, true); else status('Show a model first (Characters or Objects in the side bar).', true); });

