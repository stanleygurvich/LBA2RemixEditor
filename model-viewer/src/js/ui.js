/* ==========================================================================
   UI: files, entry list, info panel
   ========================================================================== */
const statusEl = document.getElementById('status');
let statusFade = 0;
function status(msg, bad = false) { statusEl.textContent = msg; statusEl.className = bad ? 'bad' : ''; clearTimeout(statusFade); statusFade = setTimeout(() => statusEl.classList.add('faded'), bad ? 25000 : 8000); }

async function openFiles(files, ordered) {
  // islands are drawn once the whole batch is in, so .ILE + .OBL + RESS.HQR dropped together draw once
  state.batch = true; state.pendingIsle = null;
  // RESS first (colours), then islands' .ILE before .OBL
  const rank = f => /^RESS/i.test(f.name) ? 0 : /\.ILE$/i.test(f.name) ? 1 : 2;
  if (!ordered) files = [...files].sort((a, b) => rank(a) - rank(b));
  for (const f of files) {
    try {
      const buf = await f.arrayBuffer();
      addArchive(f.name, buf);
    } catch (err) { status(`${f.name}: ${err.message}`, true); }
  }
  state.batch = false;
  if (state.entriesPending) { state.entriesPending = false; renderEntries(); }
  if (!state.pendingIsle && state.bkg && state.mode !== 'room' && state.mode !== 'isle') { const used = [...state.bkg.scenesOf.keys()].sort((a, b) => a - b); showRoom(used.length ? used[0] : 0); }   // (rooms without an island: the first one)
  if (state.pendingIsle) selectIsland(state.pendingIsle);
}

function addArchive(name, buf) {
  const upper = name.toUpperCase();
  if (/\.LBA$/.test(upper)) { openSave(name.split(/[\\/]/).pop(), buf); return; }
  const isleExt = upper.match(/^(.*)\.(ILE|OBL)$/);
  if (isleExt) {
    const base = isleExt[1].replace(/^.*[\\/]/, '');
    const entries = parseHqr(buf);
    const isle = state.isles.get(base) || { name: base };
    if (isleExt[2] === 'ILE' && isle.unsaved && !confirm(`Opening ${name} again drops your unsaved changes to ${base}. Open it anyway?`)) return;
    state.isles.set(base, isle);
    if (isleExt[2] === 'ILE') {
      isle.edit = null; isle.unsaved = false;
      const parsed = parseIsland(entries);   // throws if it is not an island
      Object.assign(isle, { ile: entries, ileName: name, parsed });
    } else {
      Object.assign(isle, { obl: entries, oblName: name, bodies: null });
    }
    renderFileList(); renderEntries();
    if (isle.ile) { if (state.batch) state.pendingIsle = base; else selectIsland(base); }
    else status(`${name}: ${entries.length} object models. Open ${base}.ILE too to see the island.`);
    return;
  }
  if (/^HOLOMAP/.test(upper)) { const H = parseHqr(buf); state.holomap = H; state.holomapName = name; state.arrows = H[12] && !H[12].empty ? parseArrows(hqrEntryData(H[12])) : null; state.placeNames = null;
    renderFileList(); status(`${name}: ${state.arrows ? `${state.arrows.length} holomap places (scenes are named by them)` : 'no place list (entry 12)'}.`); if (scriptView.open) renderScripts(); return; }
  if (/^SAMPLES/.test(upper)) { state.samples = parseHqr(buf); state.samplesName = name; renderFileList(); status(`${name}: ${state.samples.length} sounds (heard in Play).`); return; }
  if (/^TEXT/.test(upper)) {
    if (dialEdit.unsaved && dialEdit.changed.size && !confirm('Opening TEXT.HQR again drops your unsaved dialogue changes. Open it anyway?')) return;
    state.text = parseHqr(buf); state.textName = name; state.textCache = new Map(); state.textFiles = new Map(); state.placeNames = null;
    dialEdit.undo.length = 0; dialEdit.redo.length = 0; dialEdit.changed.clear(); dialEdit.unsaved = false; opt('dialBtn').hidden = false; renderDialogue();
    renderFileList(); status(`${name}: dialogue in ${Math.floor(state.text.length / 30)} languages.`);
    if (scriptView.open) renderScripts();
    return;
  }
  if (/^SCENE/.test(upper) || /^SPRITES/.test(upper) || /^SPRIRAW/.test(upper)) {
    const entries = parseHqr(buf);
    state.spriteCache.clear();
    if (/^SPRIRAW/.test(upper)) { state.spriraw = entries; state.sprirawName = name; status(`${entries.length} raw sprites read from ${name}.`); }
    else if (/^SCENE/.test(upper)) {
      if (sceneEdit.unsaved && sceneEdit.changed.size && !confirm('Opening SCENE.HQR again drops your unsaved scene changes. Open it anyway?')) return;
      state.scenes = loadScenes(entries); state.placeNames = null; state.sceneName = name; state.sceneHqr = entries; scriptView.scene = null; opt('findSec').hidden = false;
      sceneEdit.sel = null; sceneEdit.undo.length = 0; sceneEdit.redo.length = 0; sceneEdit.changed.clear(); sceneEdit.unsaved = false; zoneEdit.sel = null;
      const ok = state.scenes.filter(Boolean).length;
      status(`${ok} scenes read from ${name}.`);
    } else { state.sprites = entries; state.spriteName = name; status(`${entries.length} sprites read from ${name}.`); }
    renderFileList(); refreshPlace();
    return;
  }
  if (/(^|[\\/])LBA_BKG/.test(upper)) {
    if (state.unsaved && changedRooms().length && !confirm('Opening another LBA_BKG.HQR drops your unsaved room changes. Open it anyway?')) return;
    state.bkg = parseBkg(parseHqr(buf));
    state.roomEdits.clear(); state.roomOrig.clear(); state.roomHistory.clear(); blockPics.clear(); state.unsaved = false;
    document.getElementById('bpGrid').dataset.key = '';
    state.bkgName = name;
    renderFileList(); renderEntries();
    const used = [...state.bkg.scenesOf.keys()].sort((a, b) => a - b);
    if (!state.batch) showRoom(used.length ? used[0] : 0);   // (opened with the game folder: Citadel comes up at the end)
    return;
  }
  let entries;
  try { entries = parseHqr(buf); }
  catch (err) {
    // Not an HQR: maybe a single extracted body
    const data = new Uint8Array(buf);
    parseBody(data);  // throws if not a body either
    entries = [{ index: 0, size: data.length, csize: data.length, method: 0, raw: data, data }];
  }
  if (upper.startsWith('RESS')) {
    try {
      const pal = hqrEntryData(entries[0]);
      if (pal && pal.length >= 768) { state.palette = pal.slice(0, 768); state.paletteSource = `${name} entry 0`; uploadPalette(); }
      const page = entries[6] && hqrEntryData(entries[6]);
      if (page && page.length >= 65536) { state.page = page; state.pageSource = `${name} entry 6`; initTexAnim(); uploadPage(); uniforms.uHasPage.value = 1; }
      try { state.file3d = entries[44] ? parseFile3d(hqrEntryData(entries[44])) : null; } catch { state.file3d = null; }
      state.ress = entries; state.actorBodies.clear(); state.spriteCache.clear(); state.anim3dsCache.clear();
      if (state.mode === 'room') drawRoom(false);   // the interior palette lives in RESS
      if (state.isleShown) {   // island colours live in RESS too
        if (state.batch) state.pendingIsle = state.pendingIsle || state.isleShown.name; else showIsland(state.isleShown);
      }
      if (state.anims.length) { renderAnimList(); if (state.body && opt('animSel').options.length > 1) setAnim(+opt('animSel').options[1].value); }
      status(`Palette and textures loaded from ${name}.`);
    } catch (err) { status(`${name}: could not read palette/textures (${err.message})`, true); }
    renderFileList();
    if (state.body) showInfo();
    drawPageView();
    return;
  }
  if (upper.startsWith('ANIM') && !upper.startsWith('ANIM3DS')) {
    state.anims = [];
    let bad = 0;
    for (const e of entries) {
      if (e.empty || e.error) continue;
      try { state.anims.push({ index: e.index, anim: parseAnim(hqrEntryData(e)) }); } catch { bad++; }
    }
    state.animSource = `${name} · ${state.anims.length} animations`; state.animArch = { name, entries };
    state.actorBodies.clear(); refreshPlace();
    player.index = -1;
    renderFileList(); renderAnimList();
    if (state.body && opt('animSel').options.length > 1) setAnim(+opt('animSel').options[1].value);   // start playing the first match
    status(`${state.anims.length} animations loaded from ${name}${bad ? ` (${bad} entries skipped)` : ''}. Pick one under Animation.`);
    return;
  }
  if (upper.startsWith('SCREEN')) {
    state.screen = entries; state.screenName = name; renderFileList(); status(`${name}: ${screenCount()} story pictures.`); if (scriptView.open) renderScripts();
    return;
  }
  if (upper.startsWith('ANIM3DS')) {
    state.anim3ds = entries; state.anim3dsName = name; state.anim3dsList = readAnim3dsList(entries); state.anim3dsCache.clear();
    renderFileList(); refreshPlace(); status(`${name}: ${entries.length - 1} frames, ${state.anim3dsList.length} 3D-sprite animations.`);
    return;
  }
  state.archives = state.archives.filter(a => a.name !== name);
  state.archives.push({ name, entries });
  rebuildList();
  renderFileList();
  if (/^BODY/.test(upper) && state.mode !== 'body' && state.scenes) { state.actorBodies.clear(); refreshPlace(); return; }
  if (/^OBJFIX/.test(upper)) { objfixThumbs.clear(); status(`${name}: ${entries.filter(e => !e.empty).length} item models (side bar ▸ Items).`); return; }   // (the items: listed, not shown at once)
  // auto-select the first model of the new archive
  const first = state.list.findIndex(it => it.archive.name === name && it.isBody);
  if (first >= 0) select(first);
  else status(`${name}: no 3D models found in its ${entries.length} entries.`, true);
}

function rebuildList() {
  state.list = [];
  for (const a of state.archives) for (const e of a.entries) {
    let isBody = false, note = '', bones = 0;
    if (e.empty) note = 'empty';
    else if (e.error) note = e.error;
    else {
      try { const d = hqrEntryData(e), b = parseBody(d); isBody = true; bones = b.groups ? b.groups.length : 0; note = `${bones > 1 ? bones + ' bones · ' : ''}${(e.size / 1024).toFixed(1)} KB`; }
      catch (err) { note = 'not a model'; }
    }
    state.list.push({ archive: a, entry: e, isBody, bones, note, label: `${a.name} #${e.index}` });
  }
  renderEntries();
}

function renderFileList() {
  const el = document.getElementById('fileList');
  const lines = state.archives.map(a => `<div>📦 ${esc(a.name)} <span class="muted">· ${a.entries.length} entries</span></div>`);
  if (state.scenes) lines.push(`<div>🎬 ${esc(state.sceneName)} <span class="muted">· ${state.scenes.filter(Boolean).length} scenes</span></div>`);
  if (state.sprites) lines.push(`<div>✨ ${esc(state.spriteName)} <span class="muted">· ${state.sprites.length} sprites</span></div>`);
  if (state.text) lines.push(`<div>💬 ${esc(state.textName)} <span class="muted">· dialogue</span></div>`);
  if (state.arrows) lines.push(`<div>🗺 ${esc(state.holomapName)} <span class="muted">· ${state.arrows.length} places</span></div>`);
  if (state.spriraw) lines.push(`<div>✨ ${esc(state.sprirawName)} <span class="muted">· ${state.spriraw.length} raw sprites</span></div>`);
  if (state.screen) lines.push(`<div>🖼 ${esc(state.screenName)} <span class="muted">· ${screenCount()} story pictures</span></div>`);
  if (state.anim3ds) lines.push(`<div>✨ ${esc(state.anim3dsName)} <span class="muted">· ${state.anim3dsList.length} 3D-sprite animations</span></div>`);
  if (state.bkg) lines.push(`<div>🏠 ${esc(state.bkgName)} <span class="muted">· ${state.bkg.rooms} rooms · ${state.bkg.H.maxBrk.toLocaleString()} bricks</span></div>`);
  for (const isle of state.isles.values())
    lines.push(`<div>🏝 ${esc(isle.name)} <span class="muted">· ${isle.ile ? `${isle.parsed.sections.length} sections` : 'no .ILE (level)'}${isle.obl ? ` · ${isle.obl.length} models` : ' · no .OBL (models)'}</span></div>`);
  if (state.samples) lines.push(`<div>🔊 ${esc(state.samplesName)} <span class="muted">· ${state.samples.length} sounds</span></div>`);
  if (state.music && state.music.size) lines.push(`<div>🎵 Music <span class="muted">· ${state.music.size} tracks</span></div>`);
  if (state.vox && state.vox.size) lines.push(`<div>🗣 Voices <span class="muted">· ${[...new Set([...state.vox.keys()].map(k => k.slice(0, 2)))].join(', ')} · ${state.vox.size} files</span></div>`);
  lines.push(`<div class="muted">Palette: ${esc(state.paletteSource)}</div>`);
  lines.push(`<div class="muted">Textures: ${state.pageSource ? esc(state.pageSource) : 'none (open RESS.HQR)'}</div>`);
  lines.push(`<div class="muted">Animations: ${state.animSource ? esc(state.animSource) : 'none (open ANIM.HQR)'}</div>`);
  el.innerHTML = lines.join('');
  sideFiles(lines.length - 3 + (state.ress ? 1 : 0) + (state.anims.length ? 1 : 0));
}

const entriesEl = document.getElementById('entries');
var listCfg = (() => { try { return JSON.parse(localStorage.getItem('lba2.sideList') || '{}') || {}; } catch { return {}; } })();
function saveListCfg() { try { localStorage.setItem('lba2.sideList', JSON.stringify(listCfg)); } catch {} }
var sideHadFiles = false;
function sideFiles(n) {
  if (typeof listCfg === 'undefined' || !listCfg) return;
  const any = n > 0;
  opt('openRow').hidden = any;
  opt('filesSum').textContent = any ? `Files · ${n} open` : 'Files';
  if (any && !sideHadFiles) opt('filesBox').open = !!listCfg.files;   // folded once files are in, unless you opened it
  if (!any) opt('filesBox').open = true;
  sideHadFiles = any;
}
opt('filesBox').addEventListener('toggle', () => { if (sideHadFiles) { listCfg.files = opt('filesBox').open; saveListCfg(); } });
// the island whose objects the Objects pick shows: the one on screen, else the last one shown
function sideIsle() {
  if (state.isleShown) { if (listCfg.isle !== state.isleShown.name) { listCfg.isle = state.isleShown.name; saveListCfg(); } return state.isleShown; }
  const last = listCfg.isle && state.isles.get(listCfg.isle);
  return last && last.ile && last.obl ? last : [...state.isles.values()].find(x => x.ile && x.obl) || null;
}
function sideCounts() {
  const isle = sideIsle(); let char = 0, prop = 0;
  let item = 0; for (const it of state.list) if (it.isBody) { if (isObjfixItem(it)) item++; else if (it.bones > 1) char++; else prop++; }
  return { isle: [...state.isles.values()].filter(x => x.ile).length, room: state.bkg ? state.bkg.rooms : 0, char, obj: prop + (isle && isle.obl ? isle.obl.length : 0), item, isleObj: isle };
}
function sideCat(C) {
  let c = listCfg.cat;
  if (!c || !C[c]) {
    const it = state.list[state.selected];
    const pref = state.mode === 'room' ? 'room' : state.mode === 'body' ? (isObjfixItem(it) ? 'item' : it && it.isBody && !(it.bones > 1) ? 'obj' : 'char') : 'isle';
    c = C[pref] ? pref : ['isle', 'room', 'char', 'obj', 'item'].find(k => C[k]) || 'isle';
  }
  return c;
}
const SIDE_PH = { isle: n => `Find among ${n} island${n === 1 ? '' : 's'}…`, room: n => `Find a room or scene number (${n} rooms)…`, char: n => `Find a model number (${n} characters)…`, obj: n => `Find a model number (${n} objects)…`, item: n => `Find an item by name or number (${n} models)…` };
// the actor types (FILE3D) that use a model of BODY.HQR: what a character model is for
function bodyActorTypes(idx) {
  if (!state.file3d) return [];
  if (!state.bodyTypes || state.bodyTypes.src !== state.file3d) { const m = new Map(); state.file3d.forEach((a, ai) => (a.bodies || []).forEach(b => { if (!m.has(b.body)) m.set(b.body, []); if (!m.get(b.body).includes(ai)) m.get(b.body).push(ai); })); state.bodyTypes = { src: state.file3d, m }; }
  return state.bodyTypes.m.get(idx) || [];
}
function renderEntries() {
  if (state.batch) { state.entriesPending = true; return; }   // (opening a batch of files: once, at the end)
  const C = sideCounts(), cat = sideCat(C), q = document.getElementById('filter').value.trim(), ql = q.toLowerCase();
  const multi = state.archives.length > 1;
  document.querySelectorAll('#sideCats button').forEach(b => { const c = b.dataset.c; b.classList.toggle('on', c === cat); b.disabled = !C[c]; b.title = b.title.replace(/ · \d+$/, '') + (C[c] ? ` · ${C[c]}` : ''); });
  opt('filter').placeholder = C[cat] ? SIDE_PH[cat](C[cat]) : 'Find…';
  entriesEl.innerHTML = '';
  const head = t => { const h = document.createElement('div'); h.className = 'entry-head'; h.textContent = t; entriesEl.appendChild(h); };
  const none = t => { const d = document.createElement('div'); d.className = 'muted'; d.style.cssText = 'padding:6px 8px; font-size:11px'; d.textContent = t; entriesEl.appendChild(d); };
  if (!C[cat]) { none('Open the game folder (File ▾) to list islands, rooms, characters and objects.'); return; }
  if (cat === 'isle') {
    const isles = [...state.isles.values()].filter(x => x.ile && (!q || x.name.toLowerCase().includes(ql)));
    for (const x of isles) {
      const d = document.createElement('div');
      d.className = 'entry' + (state.isleShown === x ? ' sel' : '');
      const objs = x.parsed.sections.reduce((n, y) => n + y.decors.length, 0);
      d.innerHTML = `<span>🏝 ${esc(x.name)}${x.unsaved ? ' <span class="edited" title="Changed, not in the file yet">●</span>' : ''}</span><span class="sub">${x.parsed.sections.length} sections · ${objs} objects</span>`;
      d.onclick = () => selectIsland(x.name);
      entriesEl.appendChild(d);
    }
    if (!isles.length) none('No island by that name.');
  }
  if (cat === 'room') {
    let shown = 0;
    for (let n = 0; n < state.bkg.rooms; n++) {
      const sc = state.bkg.scenesOf.get(n) || [];
      if (q && !String(n).startsWith(q) && !`room ${n}`.includes(ql) && !sc.some(x => String(x) === q) && !(ql === 'unused' && !sc.length) && !(ql === 'changed' && roomChanged(n))) continue;
      const d = document.createElement('div');
      d.className = 'entry' + (state.mode === 'room' && state.roomShown === n ? ' sel' : '');
      d.innerHTML = `<span>🏠 Room ${n}${roomChanged(n) ? ' <span class="edited" title="Changed, not in the file yet">●</span>' : ''}${roomLooks.has(String(n)) ? ` <span class="muted" title="Its own look: ${esc(roomLookName(roomLooks.get(String(n))))}">◐</span>` : ''}</span><span class="sub">${sc.length ? `scene${sc.length > 1 ? 's' : ''} ${sc.slice(0, 4).join(', ')}${sc.length > 4 ? '…' : ''}` : 'unused'}</span>`;
      d.onclick = () => showRoom(n);
      entriesEl.appendChild(d); shown++;
    }
    if (!shown) none('No room or scene with that number.');
  }
  const bodyRows = want => {
    let shown = 0;
    state.list.forEach((it, i) => {
      if (!it.isBody || (it.bones > 1) !== want || isObjfixItem(it)) return;   // (the items have their own list)
      if (q && !String(it.entry.index).startsWith(q) && !it.archive.name.toLowerCase().includes(ql)) return;
      const d = document.createElement('div');
      d.className = 'entry' + (state.mode === 'body' && i === state.selected ? ' sel' : '');
      const ty = /^BODY/i.test(it.archive.name) ? bodyActorTypes(it.entry.index) : [];
      d.innerHTML = `<span>${multi ? esc(it.archive.name) + ' ' : ''}#${it.entry.index}</span><span class="sub">${esc(it.note)}${ty.length ? ` · actor type${ty.length > 1 ? 's' : ''} ${ty.slice(0, 4).join(', ')}${ty.length > 4 ? '…' : ''}` : ''}<span class="tr-add" data-tray="${i}" title="Copy to the builder's tray (to build with in kits)">+</span></span>`;
      d.onclick = e => { if (e.target.closest('[data-tray]')) { e.stopPropagation(); copyBodyToTray(i, false); return; } select(i); };
      entriesEl.appendChild(d); shown++;
    });
    return shown;
  };
  if (cat === 'char') { if (!bodyRows(true)) none('No character with that number.'); }
  if (cat === 'obj') {
    const isle = C.isleObj;
    if (isle && isle.obl) {
      const counts = new Map(); for (const sec of isle.parsed.sections) for (const d of sec.decors) counts.set(d.body, (counts.get(d.body) || 0) + 1);
      const ns = []; for (let n = 0; n < isle.obl.length; n++) if ((!q || String(n).startsWith(q)) && isleBody(isle, n)) ns.push(n);
      ns.sort((x, y) => (counts.get(y) ? 1 : 0) - (counts.get(x) ? 1 : 0) || x - y);   // the ones on the island first
      head(`${isle.name} objects · click to go to one`);
      try { modelThumbs(isle, ns); } catch {}
      const g = document.createElement('div'); g.id = 'sideGrid';
      const selN = state.mode === 'isle' && state.isleShown === isle && isleEdit.sel ? isleEdit.sel.body : -1;
      g.innerHTML = ns.map(n => { const c = counts.get(n) || 0; return `<div class="sg-cell${n === selN ? ' sel' : ''}${c ? '' : ' none'}" data-n="${n}" title="Model ${n} · ${c ? `${c} on the island: click to go to the nearest, again for the next` : 'not on the island: click to add it'}"><img src="${mThumbs.url.get(n) || ''}" alt=""><span class="sg-n">#${n}</span>${c ? `<span class="sg-c">×${c}</span>` : ''}</div>`; }).join('');
      g.onclick = e => { const c = e.target.closest('.sg-cell'); if (c) sidePickObl(isle, +c.dataset.n); };
      entriesEl.appendChild(g);
      if (!ns.length) none('No object model with that number.');
    }
    if (state.list.some(it => it.isBody && !(it.bones > 1) && !isObjfixItem(it))) { head('Props in BODY.HQR (no skeleton)'); bodyRows(false); }
  }
  if (cat === 'item') itemEntries(q, ql, head, none);
}
// an island object: go to where it stands (nearest first, the next on each click), or add it if it isn't anywhere
const sideObl = { isle: null, n: -1, list: [], i: 0 };
function sidePickObl(isle, n) {
  if (state.isleShown !== isle || state.mode !== 'isle') selectIsland(isle.name);
  if (state.isleShown !== isle || !isle.parsed) return;
  const P = isle.parsed;
  if (sideObl.isle !== isle || sideObl.n !== n || sideObl.list.some(it => !secOfDecor(P, it.d))) {
    const t = controls.target, L = [];
    for (const sec of P.sections) for (const d of sec.decors) if (d.body === n) { const w = decorWorld(P, d); L.push({ d, w, r: Math.hypot(w[0] - t.x, w[2] - t.z) }); }
    L.sort((x, y) => x.r - y.r); Object.assign(sideObl, { isle, n, list: L, i: 0 });
  } else sideObl.i = (sideObl.i + 1) % sideObl.list.length;
  const L = sideObl.list;
  if (!L.length) { startAdding(n); renderEntries(); return; }
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  if (kitEdit && kitEdit.open) closeKit();
  const it = L[sideObl.i];
  lightEdit.focus = 'object'; selectDecor(it.d); goTo(...it.w);
  status(`Model ${n}: ${sideObl.i + 1} of ${L.length} on the island${L.length > 1 ? ' (click it again for the next)' : ''}.`);
  renderEntries();
}
document.querySelectorAll('#sideCats button').forEach(b => b.addEventListener('click', () => { listCfg.cat = b.dataset.c; saveListCfg(); opt('filter').value = ''; renderEntries(); entriesEl.scrollTop = 0; }));
document.getElementById('filter').addEventListener('input', renderEntries);

function select(i) {
  const it = state.list[i]; if (!it || !it.isBody) return;
  state.selected = i; state.highlight = -1; uniforms.uHighlight.value = -1;
  if (state.mode !== 'body') { clearIsland(); setMode('body'); }
  document.getElementById('exportBtn').disabled = false;
  try {
    state.body = parseBody(hqrEntryData(it.entry));
    modelEdit.sel = new Set(); modelEdit.sphere = -1; modelEdit.hover = null;
    showBody(state.body);
    renderAnimList(); updateModelOverlay(); updateModelPanel();
    showInfo();
    const w = state.body.warnings.length ? ` · ⚠ ${state.body.warnings.join('; ')}` : '';
    status(`${it.label} · ${state.body.header.nb_points} points · ${state.body.polys.length} polygons${w}`);
  } catch (err) { status(`${it.label}: ${err.message}`, true); }
  renderEntries();
  const sel = entriesEl.querySelector('.sel'); if (sel) sel.scrollIntoView({ block: 'nearest' });
}

function showInfo() {
  const b = state.body, h = b.header, it = state.list[state.selected];
  const flags = [];
  if (h.info & 0x100) flags.push('animated'); if (h.info & 0x200) flags.push('no sort'); if (h.info & 0x400) flags.push('transparent');
  const comp = ['stored', 'LZSS', 'LZMIT'][it.entry.method] || it.entry.method;
  const rows = [
    ...objfixInfoRows(it),   // (an item: its name, description, items, found line)
    ['Entry', `${esc(it.label)}`],
    ['Size', `${it.entry.size} bytes (${comp}, ${it.entry.csize} stored)`],
    ['Version', `${h.info & 0xff}${flags.length ? ' · ' + flags.join(', ') : ''}`],
    ['Bounds', `X ${h.bbox[0]}…${h.bbox[1]}<br>Y ${h.bbox[2]}…${h.bbox[3]}<br>Z ${h.bbox[4]}…${h.bbox[5]}`],
    ['Counts', `${h.nb_points} points · ${h.nb_polys} polys · ${h.nb_lines} lines · ${h.nb_spheres} spheres · ${h.nb_textures} textures`],
    ['Polygons', Object.entries(b.typeCounts).map(([k, v]) => `${v} × ${esc(k)}`).join('<br>') || '—'],
  ];
  const groups = b.groups.map((g, gi) =>
    `<div class="grp" data-g="${gi}">${gi}: ${g.nbPoints} pts${gi ? ` · parent ${g.parent} · pivot pt ${g.orgPoint}` : ' · root'}</div>`).join('');
  document.getElementById('info').innerHTML =
    `<h2>Model</h2><table>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>` +
    (b.groups.length > 1 ? `<h2 style="margin-top:8px">Bone groups <span class="muted" style="text-transform:none;letter-spacing:0">(hover to highlight)</span></h2>${groups}` : '');
  document.querySelectorAll('#info .grp').forEach(el => {
    el.onmouseenter = () => { uniforms.uHighlight.value = +el.dataset.g; };
    el.onmouseleave = () => { uniforms.uHighlight.value = -1; };
  });
}

function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

document.getElementById('fileInput').addEventListener('change', e => { openFiles([...e.target.files]); e.target.value = ''; });
// Open game folder: every file the editor reads, from the game's folder (Common in the GOG release), in an order
// that works: the palettes (RESS) first, the islands last, then Citadel on screen
const GAME_FILES = [/^RESS\.HQR$/, /^SAMPLES\.HQR$/, /^TEXT\.HQR$/, /^SCENE\.HQR$/, /^SPRITES\.HQR$/, /^SPRIRAW\.HQR$/, /^ANIM\.HQR$/, /^BODY\.HQR$/, /^LBA_BKG\.HQR$/, /^HOLOMAP\.HQR$/, /^ANIM3DS\.HQR$/, /^SCREEN\.HQR$/, /^OBJFIX\.HQR$/, /\.OBL$/, /\.ILE$/];
