/* --- Deleting the picked pieces of a model you edit (Delete, the button, or right-click) --- */
function deletePicked() {
  if (!objEdit.on || !objEdit.src) return false;
  const lay = objEdit.layer; if (!lay) { status('Pick the pieces to delete first.', true); return true; }
  if ((lay.items || []).some(x => x.kind === 'all')) { status('That is the whole model: delete the object (or remove the kit part) instead.', true); return true; }
  const before = objEdit.src.bytes(), B = bodyParts(before), sel = lay.sel, keep = { polys: new Set(), lines: new Set(), spheres: new Set() };
  B.polys.forEach((_, i) => { if (!sel.polys.has(i)) keep.polys.add(i); });
  for (let i = 0; i < B.lines.length / 4; i++) if (!sel.lines.has(i)) keep.lines.add(i);
  for (let i = 0; i < B.spheres.length / 4; i++) if (!sel.spheres.has(i)) keep.spheres.add(i);
  if (!keep.polys.size && !keep.lines.size && !keep.spheres.size) { status('Nothing would be left: delete the object (or remove the kit part) instead.', true); return true; }
  let after; try { after = extractBody(before, keep, false).bytes; } catch (err) { status(`Couldn't delete it: ${err.message}.`, true); return true; }
  const what = lay.label.toLowerCase(), n = objEdit.src.copies ? objEdit.src.copies() : 1;
  setPicked([]);
  objEdit.src.commit(before, after, `deleted ${what} of ${objEdit.src.title.toLowerCase()}`);
  status(`Deleted ${what}${objEdit.src.kind === 'obl' && n > 1 ? ` from all ${n} copies of the model` : ''}. Ctrl+Z takes it back.`);
  return true;
}
opt('meDelPicked').addEventListener('click', deletePicked);
window.addEventListener('keydown', e => {
  if (!(objEdit && objEdit.on) || state.mode !== 'isle' || (e.key !== 'Delete' && e.key !== 'Backspace')) return;
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  if (lightFocused() || !objEdit.layer) return;   // a light picked: Delete is for it
  e.preventDefault(); e.stopImmediatePropagation(); deletePicked();
}, true);

