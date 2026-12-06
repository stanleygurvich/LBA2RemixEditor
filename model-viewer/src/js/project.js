/* --- The project: one file on your disk that holds all your work: the game edits (the game's own files are only read)
   (island objects and models, character models, room bricks, scenes), every setting this editor keeps in the browser
   (lights and beacons, looks, room lights, worlds, recolours, groups, lamps…) and the kitbash library with its tray.
   File > Save project… picks the file once; from then on it is written again by itself a few seconds after each change
   (while this browser lets the page write it; after a reload, File > Keep saving to … asks once more). File > Open
   project… puts it all back. Where the browser cannot write files, Save project downloads the file. --- */
const project = { handle: null, name: '', at: 0, sig: '', busy: false, need: false };
function projectDb() { return new Promise((res, rej) => { const q = indexedDB.open('lba2-project', 1); q.onupgradeneeded = () => q.result.createObjectStore('h'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
async function projectKeepHandle(h) { try { const db = await projectDb(); db.transaction('h', 'readwrite').objectStore('h').put(h, 'file'); } catch { } }
async function projectLoadHandle() { try { const db = await projectDb(); return await new Promise(res => { const q = db.transaction('h').objectStore('h').get('file'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch { return null; } }
function projectGather() {
  const settings = {};
  for (const [k, v] of settingsAll()) if (k !== 'lba2.carryBackup') settings[k] = v;
  const models = {}; for (const [h, b] of kitStore.models) models[h] = jB64(b);
  const kits = { kits: kitStore.kits, placed: Object.fromEntries(kitStore.placed), models, tray: kitStore.tray || [], pages: kitStore.pages || {} };
  return { app: 'lba2-editor project', v: 1, saved: new Date().toISOString(), name: project.name, game: state.isles.size ? journalSnap() : null, settings, kits };
}
async function projectWrite(silent) {
  if (!project.handle || project.busy || project.off) return false;
  project.busy = true;
  try {
    if ((await project.handle.queryPermission({ mode: 'readwrite' })) !== 'granted') { project.need = true; updateProjectMenu(); return false; }
    const w = await project.handle.createWritable(); await w.write(JSON.stringify(projectGather())); await w.close();
    project.at = Date.now(); project.need = false; updateProjectMenu();
    if (!silent) status(`Project saved: ${project.name}.`);
    return true;
  } catch (e) { status(`Could not write the project file: ${e.message}`, true); return false; }
  finally { project.busy = false; }
}
async function projectSaveAs() {
  if (diskBoot.on) {   // a copy out: the project on disk stays the one written by itself
    const name = `${diskBoot.name}-${new Date().toISOString().slice(0, 10)}.lba2.json`, text = JSON.stringify({ ...projectGather(), name: diskBoot.name });
    if (window.showSaveFilePicker) { try { const h = await showSaveFilePicker({ suggestedName: name, types: [{ description: 'LBA2 editor project', accept: { 'application/json': ['.json'] } }] }); const w = await h.createWritable(); await w.write(text); await w.close(); status(`Exported a copy of your work: ${h.name}.`); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    status(`Exported a copy of your work: ${name}.`); return;
  }
  if (window.showSaveFilePicker) {
    try {
      const h = await showSaveFilePicker({ suggestedName: (project.name || 'lba2-project') + '.lba2.json', types: [{ description: 'LBA2 editor project', accept: { 'application/json': ['.json'] } }] });
      project.handle = h; project.name = h.name.replace(/\.lba2\.json$|\.json$/i, ''); await projectKeepHandle(h); await projectWrite(false); return;
    } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(projectGather())], { type: 'application/json' }));
  a.download = (project.name || 'lba2-project') + '.lba2.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  status(`Project downloaded as ${a.download} (this browser cannot keep writing a file: save again to update it).`);
}
async function projectOpenText(text, name) {
  let j; try { j = JSON.parse(text); } catch { status('That file is not a project (not JSON).', true); return; }
  if (!j || j.app !== 'lba2-editor project') { status('That file is not an LBA2 editor project.', true); return; }
  if (diskBoot.on) {   // what you have now is kept first (projects/backups), then the page stops writing until it reloads
    try { const r = await fetch('/api/backup/' + encodeURIComponent(diskBoot.name), { method: 'POST' }); if (!r.ok && r.status !== 404) throw new Error('HTTP ' + r.status); }
    catch (e) { status(`Not imported: could not back up your current project first (${e.message}).`, true); return; }
    project.off = true;
  }
  for (const [k, v] of Object.entries(j.settings || {})) if (k.startsWith('lba2.')) { try { localStorage.setItem(k, v); } catch { } }
  if (j.kits && kitStore.db) {
    const models = {}; for (const [h, b] of Object.entries(j.kits.models || {})) models[h] = jUn64(b);
    try { kitStore.db.transaction('kv', 'readwrite').objectStore('kv').put({ v: 1, kits: j.kits.kits || [], placed: j.kits.placed || {}, models, tray: j.kits.tray || [], pages: j.kits.pages || {} }, 'kits'); } catch (e) { console.warn('kits', e); }
  }
  if (j.game && !journalEmpty({ scenes: [], ...j.game })) { try { await journalOp('readwrite', st => st.put({ id: 'project-' + Date.now(), t: Date.now(), auto: true, name: j.name || name, snap: { scenes: [], ...j.game } })); } catch (e) { console.warn('journal', e); } }
  try { sessionStorage.setItem('lba2.projectOpened', j.name || name || ''); } catch { }
  status('Opening the project: the page reloads with its settings; open the game folder and its game edits come back.');
  setTimeout(() => location.reload(), 400);
}
async function projectOpen() {
  if (window.showOpenFilePicker) {
    try { const [h] = await showOpenFilePicker({ types: [{ description: 'LBA2 editor project', accept: { 'application/json': ['.json'] } }] }); const f = await h.getFile(); await projectKeepHandle(h); return projectOpenText(await f.text(), f.name.replace(/\.lba2\.json$|\.json$/i, '')); }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => { const f = inp.files[0]; if (f) projectOpenText(await f.text(), f.name.replace(/\.lba2\.json$|\.json$/i, '')); };
  inp.click();
}
// written to disk by itself a few seconds after each change (only once the game is open and anything waiting to come
// back has: a page that has not opened the game yet would write a project with no game edits in it)
const diskProj = { busy: false, gen: 0, at: 0, pending: false, err: '', behind: false, writer: null, base: diskBoot.file ? diskBoot.file.saved || '' : '' };
diskProj.pending = diskBoot.on;   // until the game is open and your edits are back on it (journalOffer)
// one tab writes the project: the first one open on it holds the writer's lock; another tab or window on the same project
// only reads, and says so (two writers would each put their own older state over the other's)
if (diskBoot.on && !diskBoot.test && navigator.locks) navigator.locks.request('lba2-project-' + diskBoot.name, { ifAvailable: true }, lock => {
  if (!lock) { diskProj.writer = false; diskProj.err = 'another tab or window has this project open, so this one does not save'; updateProjectMenu(); setTimeout(() => status('Another tab or window has this project open: this one won\'t save your changes. Close the other one and reload this page.', true), 1500); return; }
  diskProj.writer = true; return new Promise(() => { });   // (held while this page lives)
}); else diskProj.writer = true;
const DISK_STOP = /^could not put|^the project file was written|^another tab/;
async function diskSave(force) {
  if (!diskBoot.on || diskProj.busy || project.off || diskProj.writer !== true) return;
  if (!state.isles.size || !kitStore.ready || diskProj.pending || DISK_STOP.test(diskProj.err)) return;
  const gen = work.gen; diskProj.behind = gen !== diskProj.gen; if (!force && !diskProj.behind) return;
  diskProj.busy = true;
  try {
    const j = projectGather(); j.name = diskBoot.name;
    const r = await fetch('/api/project/' + encodeURIComponent(diskBoot.name), { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Base-Saved': diskProj.base || '' }, body: JSON.stringify(j) });
    if (r.status === 409) { diskProj.err = 'the project file was written by another tab or window since this page opened it: reload to carry on from it'; status(`Not saving: ${diskProj.err}.`, true); }
    else if (!r.ok) throw new Error('HTTP ' + r.status);
    else {
      diskProj.gen = gen; diskProj.base = j.saved; diskProj.at = Date.now(); diskProj.err = ''; diskProj.behind = work.gen !== gen;
      try { localStorage.setItem('lba2.projectAt', String(Date.parse(j.saved))); } catch { }
    }
  } catch (e) { diskProj.err = e.message; }
  diskProj.busy = false; updateProjectMenu();
}
setInterval(() => diskSave(false), 3000);
function projectHolds() { try { return diskBoot.on && !diskProj.pending && work.gen === diskProj.gen && !diskProj.err && diskProj.at > 0; } catch { return false; } }   // all of it is in the file
function updateProjectMenu() {
  const k = opt('projKeep'), i = opt('projInfo'); if (!k || !i) return;
  k.hidden = !(project.handle && project.need); k.textContent = `Keep saving to ${project.name}`;
  if (diskBoot.on) { i.textContent = diskProj.err ? `Not saving to disk: ${diskProj.err}` : diskProj.at ? `Saved to projects/${diskBoot.name} · ${new Date(diskProj.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : diskProj.pending ? `projects/${diskBoot.name}: open the game folder to bring its edits back` : `Saving to projects/${diskBoot.name} (once the game is open)`; return; }
  i.textContent = project.handle && !project.need ? `Project: ${project.name}${project.at ? ` · saved ${new Date(project.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}` : project.handle ? `Project: ${project.name} (not writing)` : 'No project file yet';
}
// written again by itself, a few seconds after each change (the journal notices the changes; settings and kits by their own signature)
let projectSigAt = 0;
setInterval(async () => {
  if (diskBoot.on || !project.handle || project.need || project.busy) return;
  const now = Date.now(); if (now - projectSigAt < 4000) return; projectSigAt = now;
  let sig = journal.sig + '|' + kitState().length;
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('lba2.')) { const v = localStorage.getItem(k) || ''; sig += k + v.length + v.slice(-24); } }
  if (sig === project.sig) return;
  if (await projectWrite(true)) project.sig = sig;
}, 1000);
(async () => {   // the project you were working on: its file again (writing it may need your say-so once)
  if (diskBoot.on) return;   // (with the project server, the file on disk is the project)
  const h = await projectLoadHandle(); if (!h) return;
  project.handle = h; project.name = h.name.replace(/\.lba2\.json$|\.json$/i, '');
  try { project.need = (await h.queryPermission({ mode: 'readwrite' })) !== 'granted'; } catch { project.need = true; }
  updateProjectMenu();
})();
async function openGameFolder(files) {
  state.loading = true;
  try { await openGameFolderNow(files); } finally { state.loading = false; if (state.isleShown) warmShaders(); }
}
async function openGameFolderNow(files) {
  const top = [...files].filter(f => (f.webkitRelativePath || f.name).split('/').length <= 2);   // the folder itself, not VOX, Music, VIDEO
  const music = [...files].filter(f => /(^|\/)music\/[^/]+\.ogg$/i.test(f.webkitRelativePath || f.name));   // played in Play, read only then
  if (music.length) state.music = new Map(music.map(f => [f.name.toUpperCase(), f]));
  const vox = [...files].filter(f => /(^|\/)vox\/[^/]+\.vox$/i.test(f.webkitRelativePath || f.name));   // voices, read a line at a time
  if (vox.length) { state.vox = new Map(vox.map(f => [f.name.toUpperCase(), f])); voice.tables.clear(); voice.lines.clear(); }
  const rank = f => GAME_FILES.findIndex(re => re.test(f.name.toUpperCase()));
  const pick = top.filter(f => rank(f) >= 0).sort((a, b) => rank(a) - rank(b));
  if (!pick.some(f => /^RESS\.HQR$/i.test(f.name))) { status('That folder has no RESS.HQR: pick the game folder with the .HQR and .ILE files (Common in the GOG release).', true); return; }
  status(`Opening ${pick.length} game files…`);
  await openFiles(pick, true);
  if (state.isles.has('CITADEL')) selectIsland('CITADEL');
  status(`Opened the game: ${pick.length} files.${state.isles.has('CITADEL') ? ' Showing Citadel.' : ''}`);
  journal.sig = journalSig(); await journalOffer();   // your edits, back on the game's files
}
document.getElementById('folderInput').addEventListener('change', e => { openGameFolder([...e.target.files]); e.target.value = ''; });

const drop = document.getElementById('drop');
let dragDepth = 0;
const dragFiles = e => !!e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');   // (files from outside, not a piece of the build menu)
window.addEventListener('dragenter', e => { if (!dragFiles(e)) return; e.preventDefault(); dragDepth++; drop.classList.add('on'); });
window.addEventListener('dragleave', e => { if (!dragFiles(e)) return; if (--dragDepth <= 0) { dragDepth = 0; drop.classList.remove('on'); } });
window.addEventListener('dragover', e => { if (dragFiles(e)) e.preventDefault(); });
window.addEventListener('drop', e => { if (!dragFiles(e)) return; e.preventDefault(); dragDepth = 0; drop.classList.remove('on'); openFiles([...e.dataTransfer.files]); });
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox' && e.target.type !== 'range') return;
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return;
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y')) { e.preventDefault(); undoOrder(e.key.toLowerCase() === 'y' || e.shiftKey); return; }
  if (wasd.on && state.mode !== 'room' && !e.ctrlKey && !e.metaKey && !e.altKey) {   // moving the view
    const k = e.key.toLowerCase();
    if (k.length === 1 && 'wasdrfqe'.includes(k)) { wasd.keys.add(k); e.preventDefault(); return; }   // Q/E fly down and up (not turn objects) while WASD is on
    if (k === 'shift') wasd.keys.add('shift');
  }
  if (state.mode === 'body' && modelEdit.on) {
    const k = e.key.toLowerCase(), sh = e.shiftKey;
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); modelUndo(k === 'y' || sh); return; }
    if (modelEdit.tool === 'vertices' && modelEdit.sel.size && !e.ctrlKey && !e.metaKey) {
      const st = sh ? 64 : 8, act = { arrowleft: [-st, 0, 0], arrowright: [st, 0, 0], arrowup: [0, 0, -st], arrowdown: [0, 0, st], pageup: [0, st, 0], pagedown: [0, -st, 0] }[k];
      if (act) { e.preventDefault(); nudgePoints(act); return; }
      if (k === 'escape') { e.preventDefault(); modelEdit.sel.clear(); updateModelOverlay(); updateModelPanel(); return; }
    }
  }
  if (zoneToolActive()) {
    const k = e.key.toLowerCase(), sh = e.shiftKey;
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); sceneUndo(k === 'y' || sh); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); duplicateZone(); return; }
    if (!e.ctrlKey && !e.metaKey && zoneEdit.sel) {
      const step = sh ? 512 : 64, grow = e.altKey;
      const act = { arrowleft: [-step, 0, 0], arrowright: [step, 0, 0], arrowup: [0, 0, -step], arrowdown: [0, 0, step], pageup: [0, sh ? 256 : 64, 0], pagedown: [0, sh ? -256 : -64, 0] }[k];
      if (act) { e.preventDefault(); nudgeZone(...act, grow); return; }
      if (!e.altKey && (k === 'delete' || k === 'backspace')) { e.preventDefault(); deleteZone(); return; }
      if (k === 'escape') { e.preventDefault(); selectZone(null); return; }
    }
  }
  if (actorToolActive()) {
    const k = e.key.toLowerCase(), sh = e.shiftKey;
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); sceneUndo(k === 'y' || sh); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); duplicateSceneSel(); return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && sceneEdit.sel) {
      const step = sh ? 512 : 64, turn = sh ? 1024 : 256;
      const act = { arrowleft: [-step, 0, 0, 0], arrowright: [step, 0, 0, 0], arrowup: [0, 0, -step, 0], arrowdown: [0, 0, step, 0],
        pageup: [0, sh ? 256 : 64, 0, 0], pagedown: [0, sh ? -256 : -64, 0, 0], q: [0, 0, 0, -turn], e: [0, 0, 0, turn] }[k];
      if (act) { e.preventDefault(); nudgeSceneSel(...act); return; }
      if (k === 'delete' || k === 'backspace') { e.preventDefault(); deleteSceneSel(); return; }
      if (k === 'escape') { e.preventDefault(); selectSceneThing(null); return; }
    }
  }
  if (state.mode === 'isle' && state.isleShown && mselKey(e)) return;   // several picked, or a group: its keys
  if (state.mode === 'isle' && lightEdit.on && lightEdit.sel && !isleEdit.sel && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'Escape') { e.preventDefault(); lightEdit.sel = null; updateLightSel(); updateIsleUi(); return; }
  if (state.mode === 'isle' && lightFocused() && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === 'delete' || k === 'backspace') { e.preventDefault(); removeSelLight(); return; }
    if (k === 'escape') { e.preventDefault(); lightEdit.sel = null; selectDecor(null); updateLightSel(); return; }
    const st = e.shiftKey ? 100 : 10, { F, R } = viewAxes(), mv = { arrowleft: [-R[0] * st, 0, -R[1] * st], arrowright: [R[0] * st, 0, R[1] * st], arrowup: [F[0] * st, 0, F[1] * st], arrowdown: [-F[0] * st, 0, -F[1] * st], pageup: [0, st, 0], pagedown: [0, -st, 0] }[k];
    if (mv) { e.preventDefault(); lightSelEdit(r => { const o = selOfsLocal(lightEdit.sel, selOfsWorld(lightEdit.sel, r.ofs).add(new THREE.Vector3(...mv))); r.ofs = [o.x, o.y, o.z].map(Math.round); })(); return; }
  }
  if (state.mode === 'isle' && state.isleShown && typeof kitKey === 'function' && kitKey(e)) return;   // a placed kit, or the open one
  if (state.mode === 'isle' && state.isleShown) {
    const k = e.key.toLowerCase(), sh = e.shiftKey;
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); isleUndo(k === 'y' || sh); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'd' && isleEdit.sel) { e.preventDefault(); duplicateSelected(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'c' && (isleEdit.sel || (lightEdit.on && lightEdit.sel && lightEdit.sel.kind === 'decor'))) { e.preventDefault(); copySelected(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'v' && objClip) { e.preventDefault(); pasteAtMouse(); return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      if (kitLight.sel && kitLightEm()) {   // a kit part's light picked: the keys move it; Esc lets it go
        if (k === 'escape') { e.preventDefault(); kitLight.sel = null; if (objEdit && objEdit.on) renderLayers(); return; }
        const step = sh ? 64 : 8, { F, R } = viewAxes();
        const mv = { arrowleft: [-R[0], 0, -R[1]], arrowright: [R[0], 0, R[1]], arrowup: [F[0], 0, F[1]], arrowdown: [-F[0], 0, -F[1]], pageup: [0, 1, 0], pagedown: [0, -1, 0] }[k];
        if (mv) { e.preventDefault(); kitLightNudge(new THREE.Vector3(...mv).multiplyScalar(step)); return; }
      }
      if (objEdit && objEdit.on) {   // editing a model: Esc goes back; the keys move the picked layer, as the view faces
        if (k === 'escape') { e.preventDefault(); exitObjEdit(); return; }
        if (k === 'delete' || k === 'backspace') { e.preventDefault(); return; }
        if (objEdit.layer) {
          const step = sh ? 64 : 8, { F, R } = viewAxes();
          const mv = { arrowleft: [-R[0], 0, -R[1]], arrowright: [R[0], 0, R[1]], arrowup: [F[0], 0, F[1]], arrowdown: [-F[0], 0, -F[1]], pageup: [0, 1, 0], pagedown: [0, -1, 0] }[k];
          if (mv) { e.preventDefault(); partNudge(new THREE.Vector3(...mv).multiplyScalar(step), 0); return; }
          if (k === 'z' || k === 'x') { e.preventDefault(); partNudge(null, (k === 'z' ? 1 : -1) * (sh ? Math.PI / 4 : Math.PI / 32)); return; }
        }
        if (k.startsWith('arrow') || k === 'pageup' || k === 'pagedown' || k === 'z' || k === 'x' || k === 'q' || k === 'e' || k === 'g') { e.preventDefault(); return; }   // the object itself stays put
      }
      if (k === 'escape') { if (isleEdit.adding) { isleEdit.adding = false; removeGhost(); updateIsleUi(); } else if (isleEdit.sel) selectDecor(null); else setIsleTool('look'); e.preventDefault(); return; }
      if (isleEdit.tool === 'objects' && isleEdit.sel) {
        const step = sh ? 512 : 64, turn = sh ? 1024 : 128, { F, R } = viewAxes(), tb = turnBeta(turn);   // arrows follow the view
        const act = { arrowleft: [-R[0] * step, 0, -R[1] * step, 0], arrowright: [R[0] * step, 0, R[1] * step, 0], arrowup: [F[0] * step, 0, F[1] * step, 0], arrowdown: [-F[0] * step, 0, -F[1] * step, 0],
          pageup: [0, sh ? 256 : 32, 0, 0], pagedown: [0, sh ? -256 : -32, 0, 0], q: [0, 0, 0, -turn], e: [0, 0, 0, turn], z: [0, 0, 0, tb], x: [0, 0, 0, -tb] }[k];
        if (k === 't') { e.preventDefault(); setGizmoMode(moveCfg.mode === 'turn' ? 'move' : 'turn'); status(moveCfg.turn ? 'The gizmo turns the object (T: move it again).' : 'The gizmo moves the object (T: turn it).'); return; }
        if (act) { e.preventDefault(); nudgeSelected(...act); return; }
        if (k === 'delete' || k === 'backspace') { e.preventDefault(); deleteSelected(); return; }
        if (k === 'g') { e.preventDefault(); groundSelected(); return; }
      }
      if ((isleEdit.tool === 'sculpt' || isleEdit.tool === 'paint') && (k === '[' || k === ']')) { const sz = opt('tbSize'); sz.value = Math.max(+sz.min, Math.min(+sz.max, +sz.value + (k === ']' ? 1 : -1))); sz.dispatchEvent(new Event('input')); e.preventDefault(); return; }
    }
  }
  if (state.mode === 'room' && isoView.base) {
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); undoRedo(k === 'y' || e.shiftKey); return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const tool = { v: 'inspect', b: 'place', e: 'erase', i: 'pick', a: 'actors', z: 'zones', escape: 'inspect' }[k];
      if (tool) { e.preventDefault(); setTool(tool); return; }
      if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); setLevel(roomEdit.level + (e.key === 'PageUp' ? 1 : -1)); return; }
    }
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { if (state.anims.length) { e.preventDefault(); stepAnim(e.key === 'ArrowRight' ? 1 : -1); } return; }
  if (e.key === ' ' && player.anim) { e.preventDefault(); opt('animPlay').click(); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  if (state.mode === 'room' && state.bkg) {
    const n = state.roomShown + (e.key === 'ArrowDown' ? 1 : -1);
    if (n >= 0 && n < state.bkg.rooms) { showRoom(n); const sel = entriesEl.querySelector('.sel'); if (sel) sel.scrollIntoView({ block: 'nearest' }); }
    return;
  }
  const step = e.key === 'ArrowDown' ? 1 : -1;
  for (let i = state.selected + step; i >= 0 && i < state.list.length; i += step) if (state.list[i].isBody) { select(i); break; }
});

