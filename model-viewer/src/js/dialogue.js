/* --- Dialogue (TEXT.HQR) ---
   Per language (6) and file (15: 0 system, 1 credits, 2 game, 3 + island) two entries: the text
   numbers (U16 each; the game's buffer holds 512), then the texts: (count + 1) U16 offsets, and per text
   a flag byte (MESSAGE.CPP: DIAL_DEF 1 normal, BIG 2 big box, FUL 4 full screen, SAY 8 speech bubble, RAD 32
   radio, EXP 64 an item's explanation, DEM 128 a demo caption on a picture; bit 4 is unused, and COMMON.H's
   echo bits INT/EXT/CAV are commented out), the text in code page 850 and a 0. The game's text buffer is 40000 bytes. A voice is found by the text's place in
   the number list (Speak: FindText), and places past the last voice are silent, so new texts go at the
   end, in every language, and texts are never removed. "@" in a text starts a new line. */
const DIAL_FLAGS = [[0, 'normal'], [1, 'big box'], [2, 'full screen'], [3, 'speech bubble'], [5, 'radio'], [6, 'item explanation'], [7, 'demo caption']];
const DIAL_SHOWN = DIAL_FLAGS.reduce((m, [b]) => m | (1 << b), 0);   // (other bits of a text's flag are kept as they are)
const ISLE_NAMES = Object.entries(ISLE_INDEX).filter(([n]) => !['celebra2'].includes(n)).sort((a, b) => a[1] - b[1]).map(([n]) => n[0].toUpperCase() + n.slice(1));
const TEXT_FILES = ['system', 'credits', 'game', ...ISLE_NAMES.map(n => `island: ${n}`)];
const CP850_BACK = new Map([...CP850_HI].map((ch, i) => [ch, 128 + i]));
function encodeCp850(str) {
  const out = []; let bad = 0;
  for (const ch of str) { const c = ch.charCodeAt(0); if (c < 128) out.push(c); else if (CP850_BACK.has(ch)) out.push(CP850_BACK.get(ch)); else { out.push(63); bad++; } }
  return { bytes: out, bad };
}
const decodeCp850 = bytes => { let s = ''; for (const b of bytes) s += b < 128 ? String.fromCharCode(b) : CP850_HI[b - 128]; return s; };
state.textFiles = new Map();
function textFile(lang, file) {
  const key = `${lang}/${file}`; if (state.textFiles.has(key)) return state.textFiles.get(key);
  const T = state.text, oe = T && T[lang * 30 + file * 2], te = T && T[lang * 30 + file * 2 + 1];
  const order = oe && !oe.empty ? hqrEntryData(oe) : null, txt = te && !te.empty ? hqrEntryData(te) : null;
  if (!order || !txt) return null;
  const n = order.length >> 1, tf = { lang, file, order: [], texts: [] };
  for (let i = 0; i < n; i++) {
    tf.order.push(order[i * 2] | (order[i * 2 + 1] << 8));
    const o0 = txt[i * 2] | (txt[i * 2 + 1] << 8), o1 = txt[i * 2 + 2] | (txt[i * 2 + 3] << 8);
    let e = o1; if (e > o0 + 1 && txt[e - 1] === 0) e--;
    tf.texts.push({ flag: txt[o0], str: decodeCp850(txt.subarray(o0 + 1, e)) });
  }
  state.textFiles.set(key, tf); return tf;
}
function encodeTextFile(tf) {
  const order = new Uint8Array(tf.order.length * 2); tf.order.forEach((v, i) => { order[i * 2] = v & 255; order[i * 2 + 1] = v >> 8; });
  const parts = [], head = (tf.texts.length + 1) * 2; let size = head, bad = 0;
  for (const t of tf.texts) { const e = encodeCp850(t.str); bad += e.bad; parts.push([t.flag, ...e.bytes, 0]); size += e.bytes.length + 2; }
  const texts = new Uint8Array(size); let off = head;
  parts.forEach((q, i) => { texts[i * 2] = off & 255; texts[i * 2 + 1] = off >> 8; texts.set(q, off); off += q.length; });
  texts[tf.texts.length * 2] = off & 255; texts[tf.texts.length * 2 + 1] = off >> 8;
  return { order, texts, bad };
}
const dialEdit = { lang: 0, file: 3, editing: -1, undo: [], redo: [], changed: new Set(), unsaved: false, focus: null };
function dialChange(label, steps) {   // steps (already made): [{ key, i, before, after }] (before/after: a text, or null for "not there")
  for (const st of steps) { dialEdit.changed.add(st.key); state.textCache.delete(st.key); }
  dialEdit.undo.push({ label, steps }); dialEdit.redo.length = 0; dialEdit.unsaved = true; markDirty(true);
  renderDialogue(); if (scriptView.open) renderScripts(); status(label);
}
function dialUndo(redo) {
  const e = (redo ? dialEdit.redo : dialEdit.undo).pop(); if (!e) return; markDirty(true);
  for (const st of (redo ? e.steps : [...e.steps].reverse())) {
    const tf = state.textFiles.get(st.key), v = redo ? st.after : st.before;
    if (v && st.added && redo) { tf.order.splice(st.i, 0, st.num); tf.texts.splice(st.i, 0, { ...v }); }
    else if (v) tf.texts[st.i] = { ...v };
    else { tf.texts.splice(st.i, 1); tf.order.splice(st.i, 1); }
    dialEdit.changed.add(st.key); state.textCache.delete(st.key);
  }
  (redo ? dialEdit.undo : dialEdit.redo).push(e); dialEdit.unsaved = true;
  renderDialogue(); if (scriptView.open) renderScripts(); status(`${redo ? 'Redid' : 'Undid'}: ${e.label}`);
}
function setDialText(i, str, flag) {
  const tf = textFile(dialEdit.lang, dialEdit.file), before = { ...tf.texts[i] }, after = { flag, str };
  if (before.str === str && before.flag === flag) return;
  const key = `${dialEdit.lang}/${dialEdit.file}`; tf.texts[i] = { ...after };
  dialChange(`changed ${TEXT_FILES[dialEdit.file]} text ${tf.order[i]} (${['EN', 'FR', 'DE', 'ES', 'IT', 'PT'][dialEdit.lang]})`, [{ key, i, before, after }]);
}
function addDialText() {
  const files = [0, 1, 2, 3, 4, 5].map(l => textFile(l, dialEdit.file)).filter(Boolean); if (!files.length) return;
  if (files.some(f => f.order.length >= 512)) { status('This file already has 512 texts, the most the game can load.', true); return; }
  const num = Math.max(...files.flatMap(f => f.order)) + 1, steps = [];
  for (const tf of files) {
    const t = { flag: 1, str: 'New text' };
    tf.order.push(num); tf.texts.push(t);
    steps.push({ key: `${tf.lang}/${tf.file}`, i: tf.texts.length - 1, before: null, after: { ...t }, added: true, num });
  }
  dialEdit.focus = num;
  dialChange(`added text ${num} to ${TEXT_FILES[dialEdit.file]} (every language; it has no recorded voice)`, steps);
  const k = textFile(dialEdit.lang, dialEdit.file).order.indexOf(num); dialEdit.editing = k; renderDialogue();
}
// the dialogue file as a new TEXT.HQR (unchanged entries copied as they were); read back before it is offered
function buildEditedText() {
  const T = state.text, replace = new Map(), touched = [];
  for (const key of dialEdit.changed) {
    const tf = state.textFiles.get(key), { order, texts, bad } = encodeTextFile(tf), base = tf.lang * 30 + tf.file * 2;
    const o0 = hqrEntryData(T[base]), t0 = hqrEntryData(T[base + 1]), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
    if (same(order, o0) && same(texts, t0)) continue;
    if (texts.length > 40000) throw new Error(`${TEXT_FILES[tf.file]} (${['EN', 'FR', 'DE', 'ES', 'IT', 'PT'][tf.lang]}) would be ${texts.length} bytes; the game's text buffer holds 40000`);
    if (bad) throw new Error(`${TEXT_FILES[tf.file]} has ${bad} character${bad > 1 ? 's' : ''} the game's font has no code for`);
    replace.set(base, { size: order.length, packed: order, method: 0 });
    replace.set(base + 1, packEntry(texts, 2));
    touched.push(key);
  }
  const out = rebuildHqr(T, replace), back = parseHqr(out.buffer);
  for (const key of touched) {
    const tf = state.textFiles.get(key), b = tf.lang * 30 + tf.file * 2, { order, texts } = encodeTextFile(tf);
    const o = hqrEntryData(back[b]), t = hqrEntryData(back[b + 1]);
    if (o.length !== order.length || !o.every((v, i) => v === order[i]) || t.length !== texts.length || !t.every((v, i) => v === texts[i])) throw new Error(`${key} did not read back`);
  }
  return { out, touched };
}
function saveText() {
  let res; try { res = buildEditedText(); } catch (err) { status(`Could not save: ${err.message}`, true); return; }
  if (!res.touched.length) { status('No dialogue differs from the file you opened.'); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([res.out], { type: 'application/octet-stream' }));
  a.download = (state.textName || 'TEXT.HQR').split(/[\\/]/).pop(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  dialEdit.unsaved = false;
  status(`Saved ${a.download} with ${res.touched.length} file${res.touched.length > 1 ? 's' : ''} changed. Changed texts still play their old recorded voice; new ones play none. Keep a copy of your original first.`);
}
function openDialogue(file, num) {
  if (!state.text) { status('Open TEXT.HQR to edit the dialogue.', true); return; }
  if (file !== undefined) dialEdit.file = file;
  dialEdit.focus = num ?? null; dialEdit.editing = -1; opt('dialPanel').hidden = false; renderDialogue();
}
function renderDialogue() {
  const panel = opt('dialPanel'); if (panel.hidden) return;
  opt('dlFile').value = dialEdit.file; opt('dlLang').value = dialEdit.lang;
  opt('dlUndo').disabled = !dialEdit.undo.length; opt('dlRedo').disabled = !dialEdit.redo.length;
  const n = dialEdit.changed.size; opt('dlSave').disabled = !n;
  const tf = textFile(dialEdit.lang, dialEdit.file), list = opt('dlList');
  if (!tf) { list.innerHTML = '<div class="muted">This file has no texts.</div>'; opt('dlInfo').textContent = ''; return; }
  const q = opt('dlFilter').value.trim().toLowerCase(), size = encodeTextFile(tf).texts.length;
  opt('dlInfo').textContent = `${tf.order.length} texts · ${size.toLocaleString()} of 40,000 bytes · ${tf.order.length} of 512 numbers${n ? ` · ${n} file${n > 1 ? 's' : ''} touched` : ''}`;
  const flagTag = f => DIAL_FLAGS.filter(([b]) => b && (f & (1 << b))).map(([, n]) => n).join(', ');
  const voiced = hasVoices(dialEdit.file); opt('dlVoice').hidden = !state.vox;
  list.innerHTML = tf.texts.map((t, i) => {
    const num = tf.order[i];
    if (q && !String(num).startsWith(q) && !t.str.toLowerCase().includes(q)) return '';
    if (i === dialEdit.editing) return `<div class="dl-row editing" data-i="${i}"><span class="dl-num">${num}</span><div class="dl-edit">
      <textarea id="dlText" rows="${Math.min(10, Math.max(2, Math.ceil(t.str.length / 70)))}">${esc(t.str)}</textarea>
      <div class="dl-flags">${DIAL_FLAGS.map(([b, nm]) => `<label><input type="checkbox" data-bit="${b}" ${t.flag & (1 << b) ? 'checked' : ''}> ${nm}</label>`).join('')}</div>
      <div class="row"><button id="dlApply">Apply</button><button id="dlCancel">Cancel</button><span class="hint">Ctrl+Enter applies · @ starts a new line</span></div></div></div>`;
    return `<div class="dl-row${num === dialEdit.focus ? ' focus' : ''}" data-i="${i}"><span class="dl-num">${voiced ? `<button class="dl-say" data-num="${num}" title="Hear its voice">▶</button>` : ''}${num}</span><span class="dl-text">${esc(t.str) || '<span class="muted">(empty)</span>'}${flagTag(t.flag) ? ` <span class="dl-tag">${flagTag(t.flag)}</span>` : ''}</span></div>`;
  }).join('');
  const ed = opt('dlText');
  if (ed) { ed.focus(); ed.setSelectionRange(ed.value.length, ed.value.length); ed.closest('.dl-row').scrollIntoView({ block: 'nearest' }); }
  else if (dialEdit.focus !== null) { const el = list.querySelector('.dl-row.focus'); if (el) el.scrollIntoView({ block: 'center' }); }
}
function applyDialEdit() {
  const i = dialEdit.editing, ed = opt('dlText'); if (i < 0 || !ed) return;
  const tf0 = textFile(dialEdit.lang, dialEdit.file); let flag = tf0 && tf0.texts[i] ? tf0.texts[i].flag & ~DIAL_SHOWN & 255 : 0;
  document.querySelectorAll('#dlList .dl-flags input').forEach(c => { if (c.checked) flag |= 1 << +c.dataset.bit; });
  dialEdit.editing = -1; setDialText(i, ed.value.replace(/\r?\n/g, ' '), flag); renderDialogue();
}
opt('dlFile').innerHTML = TEXT_FILES.map((n, i) => `<option value="${i}">${i} · ${esc(n)}</option>`).join('');
opt('dlFile').addEventListener('change', e => { dialEdit.file = +e.target.value; dialEdit.editing = -1; dialEdit.focus = null; renderDialogue(); });
opt('dlLang').addEventListener('change', e => { dialEdit.lang = +e.target.value; dialEdit.editing = -1; renderDialogue(); });
opt('dlVoice').addEventListener('change', e => { voice.lang = e.target.value === '' ? null : +e.target.value; renderDialogue(); });
opt('dlFilter').addEventListener('input', () => { dialEdit.editing = -1; renderDialogue(); });
opt('dlNew').addEventListener('click', addDialText);
opt('dlUndo').addEventListener('click', () => dialUndo(false));
opt('dlRedo').addEventListener('click', () => dialUndo(true));
opt('dlSave').addEventListener('click', saveText);
opt('dlClose').addEventListener('click', () => { opt('dialPanel').hidden = true; });
opt('dialBtn').addEventListener('click', () => { const p = opt('dialPanel'); if (p.hidden) openDialogue(); else p.hidden = true; });
opt('dlList').addEventListener('click', e => {
  const say = e.target.closest('.dl-say');
  if (say) { const n = +say.dataset.num; voicePlay(dialEdit.file, n, dialEdit.lang).then(ok => { if (!ok) status(`Text ${n} has no voice in ${['English', 'French', 'German'][voiceLang(dialEdit.lang)]}.`); }); return; }
  if (e.target.id === 'dlApply') { applyDialEdit(); return; }
  if (e.target.id === 'dlCancel') { dialEdit.editing = -1; renderDialogue(); return; }
  const row = e.target.closest('.dl-row'); if (!row || row.classList.contains('editing')) return;
  dialEdit.editing = +row.dataset.i; renderDialogue();
});
opt('dlList').addEventListener('keydown', e => {
  if (e.target.id !== 'dlText') return;
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); applyDialEdit(); }
  if (e.key === 'Escape') { dialEdit.editing = -1; renderDialogue(); }
  e.stopPropagation();
});
window.addEventListener('beforeunload', e => { if (dialEdit.unsaved && !projectHolds()) { e.preventDefault(); e.returnValue = ''; } });

