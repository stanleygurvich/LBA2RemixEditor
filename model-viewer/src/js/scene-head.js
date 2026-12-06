/* --- A scene's own settings: its music and ambience (the header's AMBIANCE part, DISKFUNC.CPP LoadScene) ---
   Bytes 11 + 10n (n 0–3): an ambient sound: sample (SAMPLES.HQR, -1 none), repeat (0: it loops all the time; else it is
   one of the sounds played at random), the pitch's random spread, its frequency (0x1000 = as recorded) and volume; 51:
   the shortest wait between random sounds, 53: how much longer it may be (seconds, AMBIANCE.CPP); 55: the music
   (MUSIC.CPP: 0–4 the themes, TRACK1–5; 5, 7–23 the jingles; 6 the menu's theme; 24 the logo's; 255: what plays goes
   on). A scene keeps its header as the file has it until one of these is set (sc.head, written by writeScene). */
const sceneHeadBytes = sc => sc.head || sc.raw.subarray(0, 56);
function sceneHeadView(sc) { const h = sceneHeadBytes(sc); return new DataView(h.buffer, h.byteOffset, 56); }
function sceneAmbience(sc) {
  const dv = sceneHeadView(sc), list = [];
  for (let n = 0; n < 4; n++) { const o = 11 + n * 10; list.push({ s: dv.getInt16(o, true), repeat: dv.getInt16(o + 2, true), rnd: dv.getInt16(o + 4, true), freq: dv.getInt16(o + 6, true), vol: dv.getInt16(o + 8, true) }); }
  return { list, min: dv.getInt16(51, true), ecart: dv.getInt16(53, true), music: dv.getUint8(55) };
}
function setSceneHead(sc, label, fn) {   // fn(DataView of the scene's own copy of its header)
  sceneChange(sc, label, () => { if (!sc.head) sc.head = sc.raw.slice(0, 56); fn(new DataView(sc.head.buffer, sc.head.byteOffset, 56)); });
}
// the scene the panel speaks of: the picked actor's, the room's, or the one whose section the view is on
const headScene = () => sceneEdit.sel ? sceneEdit.sel.sc : state.mode === 'room' ? isoView.scene || null : typeof zoneSceneHere === 'function' ? zoneSceneHere() : null;
const MUSIC_LABEL = n => n === 255 ? 'keeps what plays' : `${musicName(n) || '?'}${n <= 4 ? ' (a theme)' : n === 6 ? ' (the menu theme)' : n === 24 ? ' (the logo)' : ' (a jingle)'}`;
function updateSceneHead() {
  const box = opt('apScene'); if (!box) return;
  const sc = headScene(); box.hidden = !sc || !actorToolActive(); if (box.hidden) return;
  const A = sceneAmbience(sc), sig = `${sc.num}|${Array.from(sceneHeadBytes(sc).subarray(11, 56)).join(',')}`;
  opt('shTitle').textContent = `Scene ${sc.num}${scenePlace(sc.num) ? ` · ${scenePlace(sc.num)}` : ''}`;
  if (box.dataset.sig === sig) return; box.dataset.sig = sig;
  const sel = opt('shMusic'); if (!sel.options.length) sel.innerHTML = [...Array(25).keys(), 255].map(n => `<option value="${n}">${n} · ${esc(MUSIC_LABEL(n))}</option>`).join('');
  sel.value = String(A.music);
  opt('shRows').innerHTML = A.list.map((a, n) => `<span>${n + 1}</span><input type="number" data-n="${n}" data-f="s" value="${a.s}" min="-1" max="894" title="SAMPLES.HQR entry (-1: none)">
    <label title="On: it loops all the time; off: one of the sounds played at random"><input type="checkbox" data-n="${n}" data-f="loop" ${a.repeat === 0 && a.s >= 0 ? 'checked' : ''}> loops</label>
    <input type="number" data-n="${n}" data-f="vol" value="${a.vol}" min="0" max="127" title="Volume (0–127)"><button data-n="${n}" class="sh-say" title="Hear it" ${a.s < 0 ? 'disabled' : ''}>▶</button>`).join('');
  opt('shMin').value = A.min; opt('shEcart').value = A.ecart;
}
let shAudio = null;
async function shHearMusic() {
  if (shAudio) { shAudio.pause(); URL.revokeObjectURL(shAudio.src); shAudio = null; opt('shPlay').textContent = '▶'; return; }
  const sc = headScene(); if (!sc) return; const n = sceneAmbience(sc).music, name = musicName(n), f = name && state.music && state.music.get(name);
  if (!f) { status(n === 255 ? 'This scene keeps the music that plays.' : `${name || 'That music'} is not open (the game folder's Music).`, true); return; }
  const blob = f instanceof Blob ? f : new Blob([await f.arrayBuffer()], { type: 'audio/ogg' });
  shAudio = new Audio(URL.createObjectURL(blob)); shAudio.volume = musicVol(); shAudio.play().catch(() => { }); opt('shPlay').textContent = '■';
  shAudio.onended = () => { opt('shPlay').textContent = '▶'; shAudio = null; };
}
async function sfxPreview(n, vol = 127, freq = 0) {
  if (!state.samples || !sfxInit()) { status('Open SAMPLES.HQR (with the game folder) to hear the sounds.', true); return; }
  const b = await sfxBuf(n); if (!b) { status(`Sample ${n} is empty.`, true); return; }
  const s = sfx.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = sfxRate(freq, 0);
  const g = sfx.ctx.createGain(); g.gain.value = Math.max(0, Math.min(1, vol / 127)); s.connect(g); g.connect(sfx.out); s.start();
}
opt('shMusic').addEventListener('change', e => { const sc = headScene(), v = +e.target.value; if (sc) setSceneHead(sc, `music ${v}`, dv => dv.setUint8(55, v)); });
opt('shPlay').addEventListener('click', shHearMusic);
opt('shRows').addEventListener('change', e => {
  const t = e.target, n = +t.dataset.n, f = t.dataset.f, sc = headScene(); if (!sc || !f) return; const o = 11 + n * 10;
  if (f === 's') setSceneHead(sc, `ambient sound ${n + 1}: sample ${t.value}`, dv => dv.setInt16(o, Math.max(-1, Math.min(32767, Math.round(+t.value) || 0)), true));
  else if (f === 'vol') setSceneHead(sc, `ambient sound ${n + 1}: volume ${t.value}`, dv => dv.setInt16(o + 8, Math.max(0, Math.min(127, Math.round(+t.value) || 0)), true));
  else if (f === 'loop') setSceneHead(sc, `ambient sound ${n + 1} ${t.checked ? 'loops' : 'plays at random'}`, dv => dv.setInt16(o + 2, t.checked ? 0 : Math.max(1, dv.getInt16(o + 2, true)), true));
});
opt('shRows').addEventListener('click', e => { const b = e.target.closest('.sh-say'); if (!b) return; const sc = headScene(); if (!sc) return; const a = sceneAmbience(sc).list[+b.dataset.n]; if (a.s >= 0) sfxPreview(a.s, a.vol || 127, a.freq); });
for (const [id, off, label] of [['shMin', 51, 'random sounds at least every'], ['shEcart', 53, 'random sounds up to']]) opt(id).addEventListener('change', e => {
  const sc = headScene(), v = Math.max(-1, Math.min(32767, Math.round(+e.target.value) || 0)); if (sc) setSceneHead(sc, `${label} ${v} s`, dv => dv.setInt16(off, v, true));
});
