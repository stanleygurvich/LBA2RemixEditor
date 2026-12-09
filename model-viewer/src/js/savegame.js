/* --- Saved games (.LBA), read only ---
   SAVEGAME.CPP SaveGame / SaveContexte: a version byte (36; + 0x80 when the rest is packed: U32 its size, then LZSS as
   HQR method 1), the scene (S32), the player's name (code page 850, 0-ended), then a 160×120 picture of the screen
   remapped to the game's main palette (RemapPicture), then the context: 256 game variables (S16; 0–39 the inventory,
   251 clover leaves, 253 the chapter), 80 cube variables (U8), the behaviour, money (U32: Kashes low, Zlitos high), magic
   level, magic points, keys (U8 each), clover boxes (U16), Twinsen's start in the scene (3 × S32) and its cell (3 × S32),
   the weapon (an item), the timer (S32), the actor the camera follows, the saved behaviour and body, the holomap's 305
   flags (50 places, then scene n at 50 + n: bit 0 shown, bit 1 asked), the inventory (40 × S32 magic, S32 flags, S16
   look) and the scene's checksum. A loaded save restores the rest (input, darts, the scene's actors from 1478: their
   count, then a record each, Twinsen's life at + 50) only into a scene with that same checksum; otherwise the scene
   starts afresh at Twinsen's start (see scene-editing.js). */
const SAVE_PIC = 160 * 120;
function parseSave(buf) {
  const d = new Uint8Array(buf); if (d.length < 8) throw new Error('too small to be a saved game');
  const ver = d[0], scene = new DataView(d.buffer, d.byteOffset).getInt32(1, true);
  if ((ver & 0x7f) < 30 || (ver & 0x7f) > 40) throw new Error('not a saved game (version byte ' + ver + ')');
  let p = 5, end = p; while (end < d.length && d[end] && end - p < 120) end++;
  if (d[end] !== 0) throw new Error('not a saved game (no name)');
  const name = decodeCp850(d.subarray(p, end)); p = end + 1;
  let body = d.subarray(p);
  if (ver & 0x80) { const size = new DataView(body.buffer, body.byteOffset).getUint32(0, true); if (size > (1 << 22)) throw new Error('unpacked size out of range'); body = lzDecode(body.subarray(4), size, 1); }
  if (body.length < SAVE_PIC + 1343) throw new Error('saved game cut short');
  const pic = body.slice(0, SAVE_PIC), c = body.subarray(SAVE_PIC), dv = new DataView(c.buffer, c.byteOffset, c.byteLength);
  const vars = Array.from({ length: 256 }, (_, i) => dv.getInt16(i * 2, true)), money = dv.getUint32(593, true);
  const s = { ver: ver & 0x7f, packed: !!(ver & 0x80), scene, name, pic, vars, cube: Array.from(c.subarray(512, 592)), behaviour: c[592], kashes: money & 0xffff, zlitos: money >>> 16,
    magicLevel: c[597], magicPoints: c[598], keys: c[599], cloverBoxes: dv.getUint16(600, true), start: [602, 606, 610].map(o => dv.getInt32(o, true)), cell: [614, 618, 622].map(o => dv.getInt32(o, true)),
    weapon: c[626], timer: dv.getInt32(627, true), holo: Array.from(c.subarray(634, 939)),
    inv: Array.from({ length: 40 }, (_, i) => ({ magic: dv.getInt32(939 + i * 10, true), flags: dv.getInt32(943 + i * 10, true), look: dv.getInt16(947 + i * 10, true) })),
    checksum: dv.getUint32(1339, true), life: null };
  if (c.length >= 1534) { const n = dv.getInt32(1478, true), life = dv.getInt16(1532, true); if (n > 0 && n <= 100 && life >= 0 && life <= 255) s.life = life; }
  return s;
}
const saveView = { s: null, file: '' };
function openSave(name, buf) {
  let s; try { s = parseSave(buf); } catch (e) { status(`${name}: ${e.message}.`, true); return; }
  saveView.s = s; saveView.file = name; opt('savePanel').hidden = false; renderSave();
  status(`${name}: saved game "${s.name}", scene ${s.scene}.`);
}
function renderSave() {
  const s = saveView.s, box = opt('svBody'); if (!s) { box.innerHTML = ''; return; }
  const sc = state.scenes && state.scenes[s.scene], place = scenePlace(s.scene), room = sc ? roomOfScene(s.scene) : -1;
  const where = sc ? (place || (room >= 0 ? `room ${room}` : `${islandName(sc.island)}, section ${sc.cubeX},${sc.cubeY}`)) : '';
  const same = sc ? (sc.checksum >>> 0) === s.checksum : null, edited = sceneEdit.changed.has(s.scene);
  const row = (k, v) => `<span class="muted">${k}</span><span>${v}</span>`;
  const owned = []; for (let i = 0; i < 40; i++) if (s.vars[i] > 0) owned.push(`<span class="sv-item" title="item ${i}, look ${s.inv[i].look}">${objfixArchive() && itemModel(i, s.inv[i].look) < 54 ? `<img src="${objfixThumb(itemModel(i, s.inv[i].look))}" data-objfix="${itemModel(i, s.inv[i].look)}" alt="">` : ''}${esc(itemName(i, s.inv[i].look))}${s.vars[i] > 1 ? ` <b>${s.vars[i]}</b>` : ''}</span>`);
  const shown = []; for (let n = 0; n < 255; n++) if (s.holo[50 + n] & 1) shown.push(n);
  const others = []; for (let v = 40; v < 256; v++) if (s.vars[v] && v !== 251 && v !== 253) others.push(`${VAR_NAMES[v] ? `${esc(VAR_NAMES[v])} (${v})` : v} = ${s.vars[v]}`);
  const cube = s.cube.map((v, i) => v ? `${i} = ${v}` : null).filter(Boolean);
  box.innerHTML = `<div class="sv-top"><canvas id="svPic" width="160" height="120"></canvas><div class="grid2 sv-facts">
      ${row('Name', esc(s.name))}${row('Scene', `<a class="ref" data-go-scene="${s.scene}">${s.scene}${where ? ` · ${esc(where)}` : ''}</a>`)}
      ${row('Chapter', s.vars[253])}${row('Behaviour', esc(behaviourName(s.behaviour)))}${s.life !== null ? row('Life', s.life) : ''}
      ${row('Magic', `level ${s.magicLevel}, ${s.magicPoints} points`)}${row('Weapon', esc(itemName(s.weapon)))}
      ${row('Money', `${s.kashes} Kashes${s.zlitos ? `, ${s.zlitos} Zlitos` : ''}`)}${row('Keys', s.keys)}${row('Clovers', `${s.vars[251]} leaves, ${s.cloverBoxes} boxes`)}
      ${row('Start', s.start.join(', '))}</div></div>
    <div class="hint">${same === null ? 'Open SCENE.HQR to match it with its scene.' : same ? `Made in scene ${s.scene} as the game's files have it: loading it brings its actors back as they were${edited ? ' (your changes give that scene a new checksum when exported, so it would start afresh)' : ''}.` : `Scene ${s.scene}'s checksum differs (${s.checksum.toString(16)} here, ${(sc.checksum >>> 0).toString(16)} in SCENE.HQR): loading it starts that scene afresh at Twinsen's start.`}</div>
    <div class="ip-sec-h">Inventory · ${owned.length}</div><div class="sv-items">${owned.join('') || '<span class="muted">nothing</span>'}</div>
    <div class="ip-sec-h">Holomap · ${shown.length} places shown</div><div class="sv-list">${shown.map(n => `<a class="ref" data-go-scene="${n}">${n}${scenePlace(n) ? ` ${esc(scenePlace(n))}` : ''}</a>`).join(' · ') || '<span class="muted">none</span>'}</div>
    <div class="ip-sec-h">Story variables · ${others.length}</div><div class="sv-list">${others.join(' · ') || '<span class="muted">none set</span>'}</div>
    <div class="ip-sec-h">Cube variables · ${cube.length}</div><div class="sv-list">${cube.join(' · ') || '<span class="muted">none set</span>'}</div>
    <div class="hint">Version ${s.ver}${s.packed ? ', packed' : ''} · ${esc(saveView.file)}. Read only: the editor never writes saved games.</div>`;
  const cv = opt('svPic'), g = cv.getContext('2d'), im = g.createImageData(160, 120), pal = state.palette;
  for (let i = 0; i < SAVE_PIC; i++) { const c = s.pic[i]; if (pal) { im.data[i * 4] = pal[c * 3]; im.data[i * 4 + 1] = pal[c * 3 + 1]; im.data[i * 4 + 2] = pal[c * 3 + 2]; } else im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = c; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  opt('svPlay').disabled = !(sc && sc.mode === 1);
  opt('svPlay').title = sc && sc.mode === 1 ? "Play on the island from where the save stands him (the game's own state is not loaded: Play runs no scripts)" : 'Play runs on islands: this save is indoors';
}
function playFromSave() {
  const s = saveView.s, sc = s && state.scenes && state.scenes[s.scene]; if (!sc || sc.mode !== 1) return;
  if (!goToScene(s.scene)) return;
  opt('savePanel').hidden = true;
  playStart(false, { x: sc.cubeX * SECTION + s.start[0], z: sc.cubeY * SECTION + s.start[2], beta: 0, beh: s.behaviour < 4 ? s.behaviour : 0 });
}
opt('saveInput').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (f) openSave(f.name, await f.arrayBuffer()); });
opt('svClose').addEventListener('click', () => { opt('savePanel').hidden = true; });
opt('picBtn').addEventListener('click', () => { const m = opt('fileMenu'); if (m) m.open = false; showPicture(Math.max(0, picView.n), false); });
opt('svPlay').addEventListener('click', playFromSave);
opt('svBody').addEventListener('click', e => { const a = e.target.closest('[data-go-scene]'); if (a) goToScene(+a.dataset.goScene); });
