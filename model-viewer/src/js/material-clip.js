/* --- Copy and paste a material: one made once goes on other parts and objects --- */
var matClip = null;   // { look: { op, glass, blend } | null, glow: { col, pow, reach, day } | null }
const matLook = lk => lk && (lk.op < 1 || lk.glass > 0) ? { op: lk.op, glass: lk.glass || 0, blend: lk.blend || 0, ...(lk.hl !== undefined ? { hl: lk.hl } : {}) } : null;
const matGlow = em => em ? { col: (em.col || [1, 0.78, 0.45]).slice(), pow: em.pow ?? 1, reach: em.reach ?? 0.6, day: !!em.day } : null;
const matWord = c => [c.look ? (c.look.glass > 0 ? `glass ${['mirror', 'overlay', 'soft light', 'screen'][c.look.blend || 0]}` : `see-through ${Math.round((1 - c.look.op) * 100)}%`) : '', c.glow ? 'glow' : ''].filter(Boolean).join(' + ');
function matSet(look, glow, from) {
  if (!look && !glow) { status(`Nothing to copy: ${from} has no glass, see-through or glow.`, true); return; }
  matClip = { look, glow }; updateMeMat();
  status(`Copied the material (${matWord(matClip)}). Pick another part and click Paste (Make it row), or right-click an object → Paste material.`);
}
function matCopy() {
  const t = meMatTarget(); if (!t) { status('Pick a part first.', true); return; }
  if (t.kit) { const E = t.p.emits || []; matSet(matLook(t.p.look), matGlow(E[Math.min(kitEdit.glowIdx || 0, E.length - 1)]), 'this part'); return; }
  const isle = state.isleShown, key = editKey(), lk = objLook.get(t.key), rec = key && lampCfg.inst.get(rk(key));
  const s = lightEdit.sel, E = rec && rec.emits || [], em = s && s.kind === 'emit' && s.key === key ? E[s.i] : E[0];
  matSet(matLook(lk), matGlow(em), 'it');
}
function matPaste() {
  const t = meMatTarget(), c = matClip; if (!t || !c) return;
  if (c.look && !(t.col !== null && t.k < 0)) {
    if (t.kit) kitLookStep('pasted a material', () => { const p = kitPartNow(t); if (p) p.look = { ...c.look, part: t.col, k: Math.max(t.k, 0) }; });
    else lookEdit('pasted a material', () => { objLook.set(t.key, { ...c.look, part: t.col, k: Math.max(t.k, 0) }); saveLooks(); });
  }
  let glowNote = '';
  if (c.glow) {
    if (t.kit) { kitGlow(t); const i = kitEdit.glowIdx || 0; kitLookStep('pasted a glow', () => { const p = kitPartNow(t), em = p && p.emits && p.emits[i]; if (em) Object.assign(em, JSON.parse(JSON.stringify(c.glow))); }); }
    else if (t.lay && t.lay.polys && t.lay.polys.length) {
      glowPolys(t); const s = lightEdit.sel;
      if (s && s.kind === 'emit') lookEdit('pasted a glow', () => { const rec = lampCfg.inst.get(selRK(s)), em = rec && rec.emits && rec.emits[s.i]; if (em) Object.assign(em, JSON.parse(JSON.stringify(c.glow))); saveLights(); });
    } else glowNote = ' (the glow needs faces picked: click a piece, then Paste again)';
  }
  updateMeMat(); if (typeof updateLightSel === 'function') updateLightSel();
  status(`Pasted the material (${matWord(c)})${t.col !== null ? ` on colour ${t.col}` : ''}${glowNote}.`);
}
// from the right-click menu, without editing: the object's material, and pasting on the colour clicked (all copies)
function matCopyObject(isle, d, key) {
  const lk = objLook.get(rk(key)), rec = lampCfg.inst.get(rk(key));
  matSet(matLook(lk), matGlow(rec && rec.emits && rec.emits[0]), `model ${d.body}`);
}
function matPasteObject(isle, c) {
  const m = matClip, col = c.cp ? c.cp.col : null; if (!m || col === null) return;
  const mkey = recKey(isle, c.sec, c.d);
  if (m.look) lookEdit('pasted a material', () => { objLook.set(mkey, { ...m.look, part: col, k: c.cp.k }); saveLooks(); });
  if (m.glow) {
    addGlowFace(isle, c.g, c.hit, false); const s = lightEdit.sel;
    if (s && s.kind === 'emit') lookEdit('pasted a glow', () => { const rec = lampCfg.inst.get(selRK(s)), em = rec && rec.emits && rec.emits[s.i]; if (em) Object.assign(em, JSON.parse(JSON.stringify(m.glow))); saveLights(); });
    if (typeof updateLightSel === 'function') updateLightSel();
  }
  status(`Pasted the material (${matWord(m)}) on colour ${col} of model ${c.d.body}${m.look ? (uniqObjs.has(c.key) ? ' (this one: it is unique)' : ' (every copy)') : ''}${m.glow ? '; the glow on the piece you clicked' : ''}.`);
}
opt('meMat').addEventListener('click', e => {
  const b = e.target.closest('button[data-clip]'); if (!b) return;
  editPreview();
  if (b.dataset.clip === 'copy') matCopy(); else matPaste();
});

// the light section sits in the model editor (under "Copy to builder") while you edit its model; between Object and Look otherwise
function placeLightBox() {
  const box = opt('ipLightSecBox'), home = opt('meLightHome'); if (!box || !home) return;
  if (objEdit && objEdit.on && box.classList.contains('edit-keep')) { if (box.parentElement !== home) home.appendChild(box); }
  else if (box.parentElement === home) opt('ipLookSec').before(box);
}

