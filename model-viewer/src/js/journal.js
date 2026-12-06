/* --- The journal: your game edits written down as you go (every couple of seconds, when something changed) into this
   browser's IndexedDB, and with the project file (projects/<name>.lba2.json, written by serve.py) the home of every
   edit: the game's own files are only ever read, the edits sit on top of them. When the game files open, the newest of
   the project file and the journal is put back by itself. Covered: island objects, models, terrain (heights, ground,
   textures, light), character models, room bricks, scenes and dialogue. --- */
const journal = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), sig: '', saw: false, db: null, busy: false };
function journalDb() {
  if (journal.db) return journal.db;
  journal.db = new Promise((res, rej) => { const q = indexedDB.open('lba2-journal', 1); q.onupgradeneeded = () => q.result.createObjectStore('j', { keyPath: 'id' }); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  return journal.db;
}
async function journalOp(mode, fn) { const db = await journalDb(); return new Promise((res, rej) => { const tx = db.transaction('j', mode), st = tx.objectStore('j'); const q = fn(st); tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error); }); }
const jB64 = b => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
const jUn64 = s => { const bin = atob(s), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; };
const jArr = a => jB64(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)), jUnArr = (s, T) => { const b = jUn64(s); return new T(b.buffer, 0, b.byteLength / T.BYTES_PER_ELEMENT); };
function journalSnap() {
  const isles = [...state.isles.values()].filter(i => i.unsaved || (i.oblDirty && i.oblDirty.size) || (i.edit && i.edit.dirty && i.edit.dirty.size) || (i.heldModels && i.heldModels.size)).map(isle => ({ isle: isle.name,
    secs: [...(isle.edit ? isle.edit.dirty : [])].map(sec => ({ id: sec.id, ...(sec.added ? { added: true, cx: sec.cx, cz: sec.cz, info: sec.info } : {}), decors: sec.decors.map(d => ({ body: d.body, x: d.x, y: d.y, z: d.z, codeJeu: d.codeJeu, beta: d.beta, numvar: d.numvar, box: Array.from(d.box), raw: d.raw ? Array.from(d.raw) : null })),
      y: jArr(sec.y), grd: jArr(sec.grd), txd: jArr(Uint16Array.from(sec.txd)), lum: jArr(sec.lum) })),   // its ground too (sculpted, painted)
    models: [...(isle.oblDirty || [])].filter(n => isle.obl && isle.obl[n] && !isle.obl[n].added).map(n => ({ n, data: jB64(hqrEntryData(isle.obl[n])) }))
      .concat([...(isle.heldModels || [])].filter(([n]) => !(isle.oblDirty && isle.oblDirty.has(n))).map(([n, data]) => ({ n, data }))),   // (and any not put back yet: never dropped)
    added: (isle.obl || []).filter(e => e && e.added).map(e => ({ n: e.index, data: jB64(hqrEntryData(e)) })) }));
  const bodies = changedModels().map(k => { const it = state.list.find(x => x.isBody && modelKey(x) === k); return it && it.archive ? { arch: it.archive.name, index: it.entry.index, label: it.label || '', data: jB64(hqrEntryData(it.entry)) } : null; }).filter(Boolean);
  const rooms = state.roomEdits ? [...state.roomEdits].map(([n, C]) => ({ n, data: jB64(C) })) : [];
  const scenes = [];
  if (sceneEdit.changed.size && state.scenes) for (const n of sceneEdit.changed) { const sc = state.scenes[n]; if (!sc) continue; try { scenes.push({ n, data: jB64(writeScene(sc)) }); } catch { } }
  const anims = typeof animEdit === 'object' ? [...animEdit.changed].map(([index, b]) => ({ index, data: jB64(b) })) : [];
  const texts = state.textFiles ? [...dialEdit.changed].map(key => { const tf = state.textFiles.get(key); return tf ? { key, order: tf.order.slice(), texts: tf.texts.map(t => ({ flag: t.flag, str: t.str })) } : null; }).filter(Boolean) : [];
  return { isles, bodies, rooms, scenes, texts, anims };
}
function journalSig() {
  let s = `g${work.game}|`;
  for (const i of state.isles.values()) s += `${i.name}${i.unsaved ? '*' : ''}${i.oblDirty ? i.oblDirty.size : 0}h${i.heldModels ? i.heldModels.size : 0}.${i.edit ? i.edit.undo.length + '/' + i.edit.redo.length + '/' + i.edit.dirty.size : 0};`;
  s += `m${modelEdit.undo.length}/${modelEdit.redo.length}s${sceneEdit.undo.length}/${sceneEdit.redo.length}/${sceneEdit.changed.size}t${dialEdit.undo.length}/${dialEdit.redo.length}/${dialEdit.changed.size}`;
  if (state.roomEdits) for (const [n, C] of state.roomEdits) { let h = 2166136261; for (let i = 0; i < C.length; i += 7) { h ^= C[i]; h = Math.imul(h, 16777619); } s += `r${n}:${h >>> 0}`; }
  return s;
}
const journalEmpty = j => !j.isles.length && !j.bodies.length && !j.rooms.length && !(j.scenes && j.scenes.length) && !(j.texts && j.texts.length) && !(j.anims && j.anims.length);
async function journalTick() {
  if (journal.busy || !state.isles.size || !window.indexedDB) return;
  const sig = journalSig(); if (sig === journal.sig) return;
  journal.busy = true;
  try {
    const snap = journalSnap();
    if (journalEmpty(snap)) { if (journal.saw) await journalOp('readwrite', st => st.delete(journal.id)); }   // all saved or undone
    else { journal.saw = true; await journalOp('readwrite', st => st.put({ id: journal.id, t: Date.now(), snap })); }
    journal.sig = sig;
  } catch (e) { console.warn('journal', e); }
  journal.busy = false;
}
setInterval(journalTick, 2000);
function journalWords(snap) {
  const w = [];
  for (const i of snap.isles) { const m = i.models.length + i.added.length, sc = i.secs.length; w.push(`${i.isle}${m ? ` (${m} model${m > 1 ? 's' : ''}` : ' ('}${m && sc ? ', ' : ''}${sc ? `${sc} section${sc > 1 ? 's' : ''}` : ''})`); }
  for (const b of snap.bodies) w.push(`${b.arch} #${b.index}`);
  if (snap.rooms.length) w.push(`room${snap.rooms.length > 1 ? 's' : ''} ${snap.rooms.map(r => r.n).join(', ')}`);
  if (snap.scenes && snap.scenes.length) w.push(`scene${snap.scenes.length > 1 ? 's' : ''} ${snap.scenes.map(r => r.n).join(', ')}`);
  if (snap.texts && snap.texts.length) w.push(`dialogue (${snap.texts.length} file${snap.texts.length > 1 ? 's' : ''})`);
  if (snap.anims && snap.anims.length) w.push(`animation${snap.anims.length > 1 ? 's' : ''} ${snap.anims.map(a => a.index).join(', ')}`);
  return w.join(' · ');
}
async function journalOffer() {
  let all = [];
  if (window.indexedDB) try { all = (await journalOp('readonly', st => st.getAll())) || []; } catch { }
  const cand = diskBoot.test ? [] : all.filter(e => e.id !== journal.id && e.snap && !journalEmpty(e.snap));
  if (diskBoot.file && diskBoot.file.game) { const g = { scenes: [], texts: [], ...diskBoot.file.game }; if (!journalEmpty(g)) cand.push({ id: null, t: Date.parse(diskBoot.file.saved) || 0, file: true, name: diskBoot.name, snap: g }); }
  cand.sort((a, b) => b.t - a.t);
  const e = cand[0];
  if (e) {
    try { await journalRestore(e.snap); }
    catch (err) { console.warn('putting the edits back', err); try { diskProj.err = `could not put your edits back (${err.message}); nothing is written until the page is reloaded`; } catch { } status(`Could not put all your edits back: ${err.message}. The project file is left as it was.`, true); return; }
    status(`Your edits are back${e.file ? ` from projects/${e.name}` : ''}: ${journalWords(e.snap)}. They live in the project; the game's files are only read.`);
  }
  if (diskBoot.on && !diskBoot.test && diskProj.writer !== false) for (const x of all) if (x.id !== journal.id) { try { await journalOp('readwrite', st => st.delete(x.id)); } catch { } }   // done with: the project and this page's entry hold it all now
  try { diskProj.pending = false; } catch { }
}
const nextTask = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
async function journalRestore(snap) {
  const back = state.isleShown ? state.isleShown.name : null, backMode = state.mode;
  const until = async (ok, ms) => { const t0 = performance.now(); while (!ok() && performance.now() - t0 < ms) await nextTask(); };
  for (const r of snap.texts || []) {   // dialogue
    const [l, f] = r.key.split('/').map(Number), tf = state.text ? textFile(l, f) : null; if (!tf) continue;
    tf.order = r.order.slice(); tf.texts = r.texts.map(t => ({ flag: t.flag, str: t.str })); dialEdit.changed.add(r.key); if (state.textCache) state.textCache.delete(r.key);
  }
  for (const b of snap.bodies) {
    const i = state.list.findIndex(it => it.isBody && it.archive && it.archive.name === b.arch && it.entry.index === b.index);
    if (i >= 0) { select(i); await nextTask(); commitModel('as you had it (from the project)', jUn64(b.data)); }
  }
  for (const r of snap.rooms) { state.roomEdits.set(r.n, jUn64(r.data)); state.unsaved = true; }
  for (const a of snap.anims || []) { try { animSet(a.index, jUn64(a.data)); } catch (e) { console.warn('animation from the journal', a.index, e); } }
  for (const r of snap.scenes || []) { if (!state.scenes) break; try { const sc = parseScene(jUn64(r.data), r.n); if (sc) { state.scenes[r.n] = sc; sceneEdit.changed.add(r.n); sceneEdit.unsaved = true; } } catch (e) { console.warn('scene from the journal', r.n, e); } }
  for (const data of snap.isles) {
    if (!state.isles.has(data.isle)) continue;
    if (!state.isleShown || state.isleShown.name !== data.isle) { selectIsland(data.isle); await nextTask(); }
    await until(() => state.isleShown && state.isleShown.name === data.isle && (!data.models.length || (state.isleShown.obl && state.isleShown.obl.length)), 15000);   // its .OBL (models) may still be loading
    const isle = state.isleShown;
    const h = isleHist(isle);
    for (const m of data.models) { if (!isle.obl || !isle.obl[m.n]) { (isle.heldModels = isle.heldModels || new Map()).set(m.n, m.data); console.warn(`model ${m.n} of ${data.isle}: kept for later (its models aren't loaded)`); continue; } const before = hqrEntryData(isle.obl[m.n]).slice(); h.redo.push({ label: `model ${m.n} as you had it (from the project)`, model: { n: m.n, before, after: jUn64(m.data) } }); isleUndo(true); }
    const oblAdds = data.added.sort((a, b) => a.n - b.n).map(a => { const d = jUn64(a.data); return { n: a.n, entry: { index: a.n, added: true, data: d, size: d.length, method: 2 } }; });
    const lst = data.secs.map(s => {
      let sec = isle.parsed.sections.find(x => x.id === s.id);
      if (!sec && s.added) { sec = isleAddSection(isle, s.cx, s.cz, null); if (s.info) Object.assign(sec.info, s.info); }   // a section made here
      if (!sec) return null;
      const before = { decors: sec.decors.map(d => ({ ...d, box: d.box.slice(), raw: d.raw ? d.raw.slice() : null })) }, after = { decors: s.decors.map((d, k) => ({ index: k, ...d, raw: d.raw ? Int32Array.from(d.raw) : null })) };
      for (const [k, T] of [['y', Int16Array], ['grd', Uint32Array], ['txd', Uint16Array], ['lum', Uint8Array]]) if (s[k]) {   // the ground as you left it
        const v = jUnArr(s[k], T); if (k !== 'txd' && v.length !== sec[k].length) continue;
        before[k] = sec[k].slice(); after[k] = v;
      }
      return { sec, before, after };
    }).filter(Boolean);
    if (lst.length || oblAdds.length) { h.redo.push({ label: 'your object edits (from the project)', list: lst, oblAdds }); isleUndoStep(true); for (const s of lst) h.dirty.add(s.sec); isle.unsaved = true; }
    h.undo.length = 0; h.redo.length = 0; isle.newSecs = [];   // (the project is where this page starts: Ctrl+Z can't take it away, only what you do here)
  }
  if (back && (!state.isleShown || state.isleShown.name !== back || (backMode === 'isle' && state.mode !== 'isle'))) selectIsland(back);
  status(`Your edits are back: ${journalWords(snap)}.`);
}
