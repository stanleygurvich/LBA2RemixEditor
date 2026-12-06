/* --- Where the editor keeps its settings, and how it knows your work changed.
   The browser's localStorage holds about 5 MB per site, and a few settings grow big (a lagoon's painted mask, your
   ground stamps): those live in IndexedDB instead, which has no such limit, behind the same calls — localStorage.getItem,
   setItem and removeItem find a setting wherever it is kept, so nothing else has to know. A write that still cannot be
   kept says so (once in a while) instead of being lost quietly.
   Every change to your work bumps `work.gen` (game edits bump `work.game` too): the project file is written when it moved
   on since the last write, the journal when `work.game` did. Settings changes are counted here, as they are written;
   game edits where they are committed or undone (markDirty(true)). --- */
const work = { gen: 1, game: 1 };
function markDirty(game) { work.gen++; if (game) work.game++; }
// edits committed a moment after you let go (a knob, a slider): name → commit now. Undo commits them first
const pendingCommits = new Map();
function flushPendingEdits() { for (const [k, f] of [...pendingCommits]) { pendingCommits.delete(k); try { f(); } catch (e) { console.warn('pending edit', k, e); } } }
const BIG_SETTING = 100000;   // characters: a setting bigger than this is kept in IndexedDB
const bigStore = await (async () => {
  const S = { map: new Map(), db: null, failed: !window.indexedDB };
  if (S.failed) return S;
  try {
    S.db = await new Promise((res, rej) => { const q = indexedDB.open('lba2-settings', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    await new Promise(res => { const q = S.db.transaction('kv').objectStore('kv').openCursor(); q.onsuccess = () => { const c = q.result; if (c) { S.map.set(c.key, c.value); c.continue(); } else res(); }; q.onerror = () => res(); });
  } catch (e) { console.warn('the settings store', e); S.failed = true; }
  return S;
})();
function bigPut(k, v) { bigStore.map.set(k, v); try { bigStore.db.transaction('kv', 'readwrite').objectStore('kv').put(v, k); } catch (e) { console.warn('the settings store', e); } }
function bigDel(k) { if (!bigStore.map.has(k)) return; bigStore.map.delete(k); try { bigStore.db.transaction('kv', 'readwrite').objectStore('kv').delete(k); } catch { } }
const lsRaw = { get: Storage.prototype.getItem, set: Storage.prototype.setItem, del: Storage.prototype.removeItem };
// conveniences (panel layout, folds, tabs, the last generator knobs…): kept, and carried in the project, but changing one
// alone is not "your work changed"
const QUIET_KEYS = /^lba2\.(projectAt|projectName|projectOpened|carryBackup|ui|side|sideList|panel|lpTab|infoFold|om|ipSecs|px|quality|wasd|wasdSpeed|tlStep|lightIcons|orbitSel|musicVol|playAim|gen)$/;
let storeWarned = 0;
Storage.prototype.getItem = function (k) { if (this === localStorage && bigStore.map.has(k)) return bigStore.map.get(k); return lsRaw.get.call(this, k); };
Storage.prototype.setItem = function (k, v) {
  if (this !== localStorage) return lsRaw.set.call(this, k, v);
  k = String(k); v = String(v);
  const was = bigStore.map.has(k) ? bigStore.map.get(k) : lsRaw.get.call(this, k);
  if (v.length > BIG_SETTING && !bigStore.failed) { bigPut(k, v); lsRaw.del.call(this, k); }
  else {
    try { lsRaw.set.call(this, k, v); bigDel(k); }
    catch (e) {
      if (!bigStore.failed) bigPut(k, v);   // localStorage is full: kept in IndexedDB instead
      else { if (Date.now() - storeWarned > 15000) { storeWarned = Date.now(); setTimeout(() => status(`Could not keep a setting (${k}): this browser's storage is full.`, true), 0); } throw e; }
    }
  }
  if (was !== v && k.startsWith('lba2.') && !QUIET_KEYS.test(k)) markDirty();
};
Storage.prototype.removeItem = function (k) {
  if (this !== localStorage) return lsRaw.del.call(this, k);
  const had = bigStore.map.has(k) || lsRaw.get.call(this, k) !== null;
  bigDel(k); lsRaw.del.call(this, k);
  if (had && String(k).startsWith('lba2.') && !QUIET_KEYS.test(k)) markDirty();
};
// settings that grew big in localStorage before: moved over (localStorage frees up)
if (!bigStore.failed) try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i), v = lsRaw.get.call(localStorage, k); if (k && v && v.length > BIG_SETTING) { bigPut(k, v); lsRaw.del.call(localStorage, k); } } } catch (e) { console.warn('the settings store', e); }
// every setting of this editor, wherever it is kept, as [key, value] pairs
function settingsAll() {
  const out = new Map();
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('lba2.')) out.set(k, lsRaw.get.call(localStorage, k)); }
  for (const [k, v] of bigStore.map) if (k.startsWith('lba2.')) out.set(k, v);
  return out;
}
