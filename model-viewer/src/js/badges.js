/* --- Badges: what an object carries that you can't see from its own panel: its model edited (every copy), looks set
   for every copy of its model or for it alone, glowing faces, a light --- */
const LOOK_WORD = lk => (lk.glass > 0 ? `glass${lk.blend ? ' (' + ['mirror', 'overlay', 'soft light', 'screen'][lk.blend] + ')' : ''}` : lk.op < 1 ? `see-through ${Math.round((1 - lk.op) * 100)}%` : 'look') + (lk.part !== null && lk.part !== undefined ? ` · colour ${lk.part}` : ' · whole');
function objBadges(isle, d) {
  const sec = secOfDecor(isle.parsed, d); if (!sec) return [];
  const key = decorKey(isle, sec, d), out = [], copies = isle.parsed.sections.reduce((a, x) => a + x.decors.filter(y => y.body === d.body).length, 0);
  const e = isle.obl && isle.obl[d.body];
  if (e && e.added) out.push({ c: 'chg', t: 'new model', tip: `Model ${d.body} was made here (kept in the project)` });
  else if (isle.oblDirty && isle.oblDirty.has(d.body)) out.push({ c: 'chg', t: `model edited${copies > 1 ? ` · all ${copies}` : ''}`, tip: `Model ${d.body} is edited, so every copy of it changes (kept in the project)` });
  const un = uniqObjs.has(key), RK = un ? key : modelLookKey(isle, d.body), c = un ? 'one' : 'all', who = un ? 'this object only (it is unique)' : `every copy of model ${d.body}${copies > 1 ? ` (${copies} here)` : ''}`;
  const lk = objLook.get(RK); if (lk) out.push({ c, t: LOOK_WORD(lk), tip: `A look on ${who}: click to pick its colour`, go: 'look' });
  const rec = lampCfg.inst.get(RK), th = thingOfKey(isle, key);
  if (th && thingLight(isle, th)) out.push({ c, t: 'light', tip: `It gives light (${who})` });
  if (rec && rec.emits && rec.emits.length) out.push({ c, t: `glow ×${rec.emits.length}`, tip: `Glowing faces (${who})` });
  return out;
}
const badgeHtml = list => list.map(b => `<span class="${b.c}" title="${esc(b.tip)}"${b.go ? ` data-go="${b.go}"` : ''}>${esc(b.t)}</span>`).join('');
function updateBadges() {
  const isle = state.isleShown, d = isleEdit.sel, el = opt('ipBadges'); if (!el) return;
  updateScope();
  const list = isle && d && state.mode === 'isle' ? objBadges(isle, d) : [];
  el.hidden = !list.length; el.innerHTML = badgeHtml(list);
  const mi = opt('meMatInfo'); if (!mi) return;
  const ed = objEdit && objEdit.on && objEdit.d && isle ? objBadges(isle, objEdit.d) : [];
  mi.hidden = !ed.length; mi.innerHTML = ed.length ? '<span class="muted" style="border:0;background:none;padding-left:0">On it:</span>' + badgeHtml(ed) : '';
}
// a look's badge in the model editor: switch "all copies" to it, and pick its colour
opt('meMatInfo').addEventListener('click', e => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  const t = meMatTarget(); if (!t) return;
  const lk = objLook.get(t.key);
  if (lk && lk.part !== null && lk.part !== undefined && objEdit.layers) { const k = [...objEdit.layers.byKey.keys()].find(x => x.startsWith('colour:') && (+x.slice(7) & 255) === lk.part); if (k) setPicked([k]); }
  updateMeMat(); updateBadges();
});

function editPreview() {
  if (!objEdit || !objEdit.on || objEdit.preview) return;
  objEdit.preview = true; setHover(null);
  status('Showing the result: no outline or arrows. Click a piece to see them again.');
}

