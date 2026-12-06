/* --- The look panel: the opacity of the thing picked (Edit lights, or the Objects tool), of all of it or of the
   part you clicked. It sits in whichever panel is in use. --- */
function lookTarget() {
  const isle = state.isleShown; if (state.mode !== 'isle' || !isle) return null;
  if (lightEdit.on) return lightEdit.sel && lightEdit.sel.kind !== 'free' ? thingOf(lightEdit.sel) : null;
  if (isleEdit.tool === 'objects' && isleEdit.sel && isleEdit.groupOf) {
    const d = isleEdit.sel, sec = secOfDecor(isle.parsed, d), g = isleEdit.groupOf.get(d);
    return g && sec ? { key: decorKey(isle, sec, d), rk: recKey(isle, sec, d), g, d, sec } : null;
  }
  return null;
}
function updateLookBlock() {
  if (!looksReady) return;
  const t = lookTarget(), blk = opt('lookBlock');
  blk.hidden = !t; if (!t) return;
  const home = opt('ipLookHome');
  if (blk.parentElement !== home) home.appendChild(blk);
  const lk = objLook.get(tk(t)), op = Math.round((lk ? lk.op : 1) * 100), part = !!lk && lk.part !== null && lk.part !== undefined;
  opt('lkOp').value = op; opt('lkOpVal').textContent = op + '%';
  opt('lkPart').value = part ? 'part' : 'whole';
  const cp = lastClick && lastClick.key === t.key ? lastClick : null;
  opt('lkHint').textContent = part ? `the faces of colour ${lk.part}${cp && cp.col !== lk.part ? ` · you last clicked colour ${cp.col}: pick "the part you clicked" again to switch` : ''}`
    : cp ? `you clicked its colour ${cp.col}` : 'click it on a colour to pick a part';
}
opt('lkOp').addEventListener('input', e => {
  const t = lookTarget(); if (!t) return;
  lookEdit('opacity', () => {
    const lk = objLook.get(tk(t)) || { op: 1, part: null, k: 0 }; lk.op = +e.target.value / 100; objLook.set(tk(t), lk);
    if (lk.op >= 1 && (lk.part === null || lk.part === undefined)) objLook.delete(tk(t));
    saveLooks();
  });
  updateLookBlock();
});
opt('lkPart').addEventListener('change', e => {
  const t = lookTarget(); if (!t) return;
  const cp = lastClick && lastClick.key === t.key ? lastClick : null, rec = lampCfg.inst.get(tk(t));
  if (e.target.value === 'part' && !cp && !(rec && rec.beam && rec.beamCol !== null && rec.beamCol !== undefined)) { status('Click the object on the part (the colour) first.', true); updateLookBlock(); return; }
  lookEdit('what the opacity covers', () => {
    const lk = objLook.get(tk(t)) || { op: 1, part: null, k: 0 };
    if (e.target.value === 'part') { lk.part = cp ? cp.col : rec.beamCol; lk.k = cp ? cp.k : (rec.beamGeo ?? 0); } else { lk.part = null; lk.k = 0; }
    objLook.set(tk(t), lk); saveLooks();
  });
  updateLookBlock();
});

