/* --- The top bar: File, View and World menus close when you click elsewhere (and File after a pick); Save writes every
   file you changed; ☰ folds the side bar away for more room --- */
window.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const open = ['fileMenu', 'viewMenu', 'worldMenu'].map(opt).filter(m => m && m.open);
  if (open.length) { for (const m of open) m.open = false; e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (!opt('ctxMenu').hidden) { ctxClose(); e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
for (const id of ['fileMenu', 'worldMenu']) document.addEventListener('pointerdown', e => { const m = opt(id); if (m.open && !m.contains(e.target)) m.open = false; });
opt('fileMenu').addEventListener('click', e => { if (e.target.closest('button, label.mi')) setTimeout(() => { opt('fileMenu').open = false; }, 0); });
opt('demoBtn2').addEventListener('click', () => opt('demoBtn').click());
function dirtyFiles() {
  const out = [], isle = state.isleShown;
  if (state.mode === 'isle' && isle) {
    if (!opt('isleSave').disabled) out.push({ name: (isle.ileName || isle.name + '.ILE').split(/[\\/]/).pop(), run: saveIle });
    if (isle.oblDirty && isle.oblDirty.size) out.push({ name: (isle.oblName || isle.name + '.OBL').split(/[\\/]/).pop(), run: saveObl });
  }
  if (state.mode !== 'body' && !opt('sceneSave').hidden && !opt('sceneSave').disabled) out.push({ name: 'SCENE.HQR', run: () => opt('sceneSave').click() });
  if (state.mode === 'room' && !opt('saveBkgBtn').disabled) out.push({ name: 'LBA_BKG.HQR', run: () => opt('saveBkgBtn').click() });
  if (state.mode === 'body' && typeof changedModels === 'function' && changedModels().length) out.push({ name: changedModelFiles().join(' + ') || 'BODY.HQR', run: () => opt('mpSave').click() });
  return out;
}
let saveSig = '';
function updateSaveAll() {
  const b = opt('saveAll');
  opt('oblSaveMi').hidden = !(state.mode === 'isle' && state.isleShown && state.isleShown.oblDirty && state.isleShown.oblDirty.size);
  let P = null; try { P = diskBoot.on ? diskProj : null; } catch { }
  if (P) {
    const open = state.isles.size > 0, word = P.err ? 'Not saved' : !open ? 'Project' : P.pending ? 'Loading edits…' : P.behind || P.busy || !P.at ? 'Saving…' : 'Saved';
    const ps = `p|${word}|${P.err}|${P.at}`; if (ps === saveSig) return; saveSig = ps;
    b.disabled = false; b.classList.toggle('dirty', !!P.err); b.textContent = word;
    b.title = P.err ? `Could not write projects/${diskBoot.name}: ${P.err}` : `Everything you do is kept in projects/${diskBoot.name}.lba2.json, written by itself a few seconds after each change${P.at ? ` (last ${new Date(P.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })})` : ''}. The game's files are only read: your edits sit on top of them. Click to write it now.`;
    return;
  }
  if (saveSig !== 'off') { saveSig = 'off'; b.disabled = true; b.classList.remove('dirty'); b.textContent = 'No project'; b.title = 'Your edits are kept only in this browser (its journal): start the editor with serve.py to keep them in projects/.'; }
  return;
  const f = dirtyFiles(), sig = f.map(x => x.name).join('|');
  if (sig === saveSig) return; saveSig = sig;
  b.disabled = !f.length; b.classList.toggle('dirty', f.length > 0);
  b.textContent = f.length > 1 ? `Save ${f.length} files` : 'Save';
  b.title = f.length ? `Write ${f.map(x => x.name).join(', ')} with your changes (each is downloaded; keep a copy of your originals)` : 'Nothing changed yet';
}
opt('saveAll').addEventListener('click', async () => {
  let on = false; try { on = diskBoot.on; } catch { }
  if (on) { if (diskProj.pending) { status('Your edits are still being put back; the project is written once they are.'); return; } await diskSave(true); saveSig = ''; status(diskProj.err ? `Could not write the project: ${diskProj.err}` : `Saved to projects/${diskBoot.name}.`, !!diskProj.err); return; }
});
opt('oblSaveMi').addEventListener('click', () => saveObl());
opt('projSave').addEventListener('click', () => projectSaveAs());
opt('projOpen').addEventListener('click', () => projectOpen());
opt('projKeep').addEventListener('click', async () => { if (!project.handle) return; try { if ((await project.handle.requestPermission({ mode: 'readwrite' })) === 'granted') { project.need = false; await projectWrite(false); } } catch (e) { status(`Could not write the project file: ${e.message}`, true); } updateProjectMenu(); });
const sideCfg = { off: false };
try { sideCfg.off = localStorage.getItem('lba2.side') === '1'; } catch { }
function applySide() {
  opt('app').classList.toggle('side-off', sideCfg.off); opt('sideBtn').classList.toggle('on', !sideCfg.off);
  const e = opt('sideEdge'); if (e) { e.textContent = sideCfg.off ? '›' : '‹'; e.title = sideCfg.off ? 'Show the side bar' : 'Fold the side bar away (more room for the view)'; }
  resize(); placeIslePanel();
}
opt('sideEdge').addEventListener('click', () => opt('sideBtn').click());
// the info box at the foot of the side bar folds to its title (and stays folded, whatever it shows next)
const infoFold = { off: false }; try { infoFold.off = localStorage.getItem('lba2.infoFold') === '1'; } catch { }
opt('info').classList.toggle('fold', infoFold.off);
opt('info').addEventListener('click', e => {
  const h = opt('info').firstElementChild; if (!h || !(e.target === h || h.contains(e.target)) || e.target.closest('a, button, input, select, label')) return;
  infoFold.off = !infoFold.off; opt('info').classList.toggle('fold', infoFold.off); try { localStorage.setItem('lba2.infoFold', infoFold.off ? '1' : '0'); } catch { }
});
opt('sideBtn').addEventListener('click', () => { sideCfg.off = !sideCfg.off; try { localStorage.setItem('lba2.side', sideCfg.off ? '1' : '0'); } catch { } applySide(); });
applySide();
// every frame: the list and the Save button (both throttled)
let ui3At = 0, ui3Mode = null;
function ui3Frame(now) {
  if (typeof playFrame === 'function') playFrame(now);
  if (typeof fxTick === 'function') fxTick(now);   // (the game's effects)
  if (typeof heroSpotSync === 'function') heroSpotSync(now);
  if (typeof orbitSelFrame === 'function') orbitSelFrame(now);
  if (typeof shadeWatchFrame === 'function') shadeWatchFrame(now);
  if (typeof fineAOFrame === 'function') fineAOFrame(now);
  if (typeof emittersFrame === 'function') emittersFrame(now);
  if (typeof sandFrame === 'function') sandFrame(now);
  if (typeof lagoonFrame === 'function') lagoonFrame(now);
  if (typeof sendellFrame === 'function') sendellFrame(now);
  if (typeof selfAOFrame === 'function') selfAOFrame();
  omFrame();
  if (now - ui3At < 300) return; ui3At = now;
  updateSaveAll();
  if (state.mode !== ui3Mode) { ui3Mode = state.mode; renderWorldMenu(); }
  opt('moveSeg').classList.toggle('dim', !(state.mode === 'isle' && isleEdit.tool === 'objects'));
}
renderWorldMenu();

// --- Export changed game files: every game file your edits touch, built anew (the rest of each copied as it was), into
// one dated folder the server keeps (exports/<date>-<time>/ beside your projects); where there is no server, each is
// downloaded. The game's own folder is never written: copy them in yourself, keeping your originals.
async function exportGameFiles() {
  flushPendingEdits();
  const files = [], errs = [], add = (name, out, what) => { if (out && out.length) files.push({ name, out, what }); };
  for (const isle of state.isles.values()) {
    if (isle.parsed && isle.edit && isle.edit.dirty && isle.edit.dirty.size) { try { const r = buildEditedIle(isle); if (r.entries) add((isle.ileName || isle.name + '.ILE').split(/[\\/]/).pop(), r.out, `${r.touched.length} section${r.touched.length === 1 ? '' : 's'}`); } catch (e) { errs.push(`${isle.name}.ILE: ${e.message}`); } }
    try { const r = buildEditedObl(isle); if (r) add(r.name, r.out, `model${r.ns.length > 1 ? 's' : ''} ${r.ns.join(', ')}`); } catch (e) { errs.push(e.message); }
  }
  if (sceneEdit.changed.size) { try { const r = buildEditedScenes(); if (r.changed.length) add((state.sceneName || 'SCENE.HQR').split(/[\\/]/).pop(), r.out, `scene${r.changed.length > 1 ? 's' : ''} ${r.changed.join(', ')}`); } catch (e) { errs.push(`SCENE.HQR: ${e.message}`); } }
  if (state.bkg && state.roomEdits && state.roomEdits.size) { try { const r = buildEditedBkg(); if (r.rooms.length) add((state.bkgName || 'LBA_BKG.HQR').split(/[\\/]/).pop(), r.out, `room${r.rooms.length > 1 ? 's' : ''} ${r.rooms.join(', ')}`); } catch (e) { errs.push(`LBA_BKG.HQR: ${e.message}`); } }
  try { for (const r of buildEditedModels()) add(r.name, r.out, `model${r.items.length > 1 ? 's' : ''} ${r.items.map(it => it.entry.index).join(', ')}`); } catch (e) { errs.push(e.message); }
  if (animEdit.changed.size && state.animArch) { try { const replace = new Map([...animEdit.changed].map(([i, b]) => { const e = state.animArch.entries.find(x => x.index === i); return [i, packEntry(b, (e && e.method) || 2)]; })); add(state.animArch.name.split('/').pop().split(String.fromCharCode(92)).pop(), rebuildHqr(state.animArch.entries, replace), `animation${animEdit.changed.size > 1 ? 's' : ''} ${[...animEdit.changed.keys()].join(', ')}`); } catch (e) { errs.push(`ANIM.HQR: ${e.message}`); } }
  if (state.text && dialEdit.changed.size) { try { const r = buildEditedText(); if (r.touched.length) add((state.textName || 'TEXT.HQR').split(/[\\/]/).pop(), r.out, `${r.touched.length} text file${r.touched.length > 1 ? 's' : ''}`); } catch (e) { errs.push(`TEXT.HQR: ${e.message}`); } }
  if (!files.length) { status(errs.length ? `Nothing exported: ${errs.join('; ')}.` : 'No game file differs from the ones you opened: nothing to export.', !!errs.length); return; }
  let onServer = false; try { onServer = diskBoot.on; } catch { }
  if (onServer) {
    const d = new Date(), p2 = n => String(n).padStart(2, '0'), stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
    try {
      for (const f of files) { const r = await fetch(`/api/export/${stamp}/${encodeURIComponent(f.name)}`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: f.out }); if (!r.ok) throw new Error(`${f.name}: HTTP ${r.status}`); }
      status(`Exported ${files.length} changed game file${files.length > 1 ? 's' : ''} to exports/${stamp}/: ${files.map(f => `${f.name} (${f.what})`).join(', ')}.${errs.length ? ` Not exported: ${errs.join('; ')}.` : ''} Copy them into the game folder yourself, keeping your originals.`, !!errs.length);
      return;
    } catch (e) { status(`Could not write to exports/ (${e.message}); downloading them instead.`, true); }
  }
  for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([f.out], { type: 'application/octet-stream' })); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
  status(`Downloaded ${files.length} changed game file${files.length > 1 ? 's' : ''}: ${files.map(f => f.name).join(', ')}.${errs.length ? ` Not exported: ${errs.join('; ')}.` : ''}`, !!errs.length);
}
opt('exportGame').addEventListener('click', () => exportGameFiles());
// Ctrl+S: write the project now (it is written by itself anyway); Ctrl+Shift+S: export the changed game files
window.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 's') return;
  e.preventDefault(); e.stopPropagation();
  if (e.shiftKey) { exportGameFiles(); return; }
  opt('saveAll').click();
}, true);
