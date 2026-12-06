import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, SRC
order = open(SRC + 'order.txt', encoding='utf-8', newline='').read()
if 'js/voices.js' not in order:
    nl = '\r\n' if '\r\n' in order else '\n'
    assert ('js/hits.js' + nl) in order
    order = order.replace('js/hits.js' + nl, 'js/hits.js' + nl + 'js/voices.js' + nl, 1)
    open(SRC + 'order.txt', 'w', encoding='utf-8', newline='').write(order)
P = Patch()

# the game folder's VOX files are kept (read a line at a time when one is played)
P.one("""  if (music.length) state.music = new Map(music.map(f => [f.name.toUpperCase(), f]));
  const rank = f => GAME_FILES.findIndex(re => re.test(f.name.toUpperCase()));""",
      """  if (music.length) state.music = new Map(music.map(f => [f.name.toUpperCase(), f]));
  const vox = [...files].filter(f => /(^|\\/)vox\\/[^/]+\\.vox$/i.test(f.webkitRelativePath || f.name));   // voices, read a line at a time
  if (vox.length) { state.vox = new Map(vox.map(f => [f.name.toUpperCase(), f])); voice.tables.clear(); voice.lines.clear(); }
  const rank = f => GAME_FILES.findIndex(re => re.test(f.name.toUpperCase()));""")
P.one("""  if (state.music && state.music.size) lines.push(`<div>🎵 Music <span class="muted">· ${state.music.size} tracks</span></div>`);""",
      """  if (state.music && state.music.size) lines.push(`<div>🎵 Music <span class="muted">· ${state.music.size} tracks</span></div>`);
  if (state.vox && state.vox.size) lines.push(`<div>🗣 Voices <span class="muted">· ${[...new Set([...state.vox.keys()].map(k => k.slice(0, 2)))].join(', ')} · ${state.vox.size} files</span></div>`);""")

# IMA ADPCM: the last block is usually partial; it is decoded too (it was dropped)
P.one("""    const per = (align - 4 * ch) * 2 / ch + 1, blocks = Math.floor(data[1] / align), out = [...Array(ch)].map(() => new Float32Array(blocks * per));
    for (let b = 0; b < blocks; b++) {
      const q = data[0] + b * align, pred = [], idx = [];""",
      """    const per = (align - 4 * ch) * 2 / ch + 1, blocks = Math.ceil(data[1] / align), end = data[0] + data[1], out = [...Array(ch)].map(() => new Float32Array(blocks * per));
    let total = 0;   // (the last block is usually partial: decoded as far as it goes)
    for (let b = 0; b < blocks; b++) {
      const q = data[0] + b * align, pred = [], idx = []; if (q + 4 * ch > end) break;""")
P.one("""      for (let k = q + 4 * ch; k < q + align; k += 4 * ch) for (let c = 0; c < ch; c++) for (let j = 0; j < 4; j++) {""",
      """      for (let k = q + 4 * ch; k + 4 * ch <= Math.min(q + align, end); k += 4 * ch) for (let c = 0; c < ch; c++) for (let j = 0; j < 4; j++) {""")
P.one("""          if (n[c] < per) out[c][b * per + n[c]++] = pred[c] / 32768;
        }
      }
    }
    const buf = sfx.ctx.createBuffer(ch, blocks * per, rate); out.forEach((a, c) => buf.copyToChannel(a, c)); return buf;""",
      """          if (n[c] < per) out[c][b * per + n[c]++] = pred[c] / 32768;
        }
      }
      total = b * per + n[0];
    }
    if (!total) return null;
    const buf = sfx.ctx.createBuffer(ch, total, rate); out.forEach((a, c) => buf.copyToChannel(a.subarray(0, total), c)); return buf;""")

# the dialogue editor: hear a line (its voice in the language picked beside the text's)
P.one("""        <input type="search" id="dlFilter" placeholder="Find words or a number" style="flex:1; min-width:120px">""",
      """        <select id="dlVoice" title="The voices' language (VOX folder: English, French, German), set apart from the text's as in the game"><option value="">Voice: as the text</option><option value="0">Voice: English</option><option value="1">Voice: French</option><option value="2">Voice: German</option></select>
        <input type="search" id="dlFilter" placeholder="Find words or a number" style="flex:1; min-width:120px">""")
P.one("""    return `<div class="dl-row${num === dialEdit.focus ? ' focus' : ''}" data-i="${i}"><span class="dl-num">${num}</span>""",
      """    return `<div class="dl-row${num === dialEdit.focus ? ' focus' : ''}" data-i="${i}"><span class="dl-num">${voiced ? `<button class="dl-say" data-num="${num}" title="Hear its voice">▶</button>` : ''}${num}</span>""")
P.one("""  const flagTag = f => DIAL_FLAGS.filter(([b]) => b && (f & (1 << b))).map(([, n]) => n).join(', ');""",
      """  const flagTag = f => DIAL_FLAGS.filter(([b]) => b && (f & (1 << b))).map(([, n]) => n).join(', ');
  const voiced = hasVoices(dialEdit.file); opt('dlVoice').hidden = !state.vox;""")
P.one("""opt('dlList').addEventListener('click', e => {
  if (e.target.id === 'dlApply') { applyDialEdit(); return; }""",
      """opt('dlList').addEventListener('click', e => {
  const say = e.target.closest('.dl-say');
  if (say) { const n = +say.dataset.num; voicePlay(dialEdit.file, n, dialEdit.lang).then(ok => { if (!ok) status(`Text ${n} has no voice in ${['English', 'French', 'German'][voiceLang(dialEdit.lang)]}.`); }); return; }
  if (e.target.id === 'dlApply') { applyDialEdit(); return; }""")
P.one("""opt('dlLang').addEventListener('change', e => { dialEdit.lang = +e.target.value; dialEdit.editing = -1; renderDialogue(); });""",
      """opt('dlLang').addEventListener('change', e => { dialEdit.lang = +e.target.value; dialEdit.editing = -1; renderDialogue(); });
opt('dlVoice').addEventListener('change', e => { voice.lang = e.target.value === '' ? null : +e.target.value; renderDialogue(); });""")

# Play: what people say is spoken (their voice), and stops when you go on
P.one("""  return nums.slice(0, 3).map(n => gameText(3 + A.sc.island, n)).filter(Boolean);""",
      """  return nums.slice(0, 3).map(n => ({ str: gameText(3 + A.sc.island, n), file: 3 + A.sc.island, num: n })).filter(l => l.str);""")
P.one("""    if (lx >= b[0] - 300 && lx <= b[3] + 300 && lz >= b[2] - 300 && lz <= b[5] + 300 && play.y >= b[1] - 300 && play.y <= b[4] + 300) { const t = gameText(3 + sc.island, z.num); if (t) out.push(t); }""",
      """    if (lx >= b[0] - 300 && lx <= b[3] + 300 && lz >= b[2] - 300 && lz <= b[5] + 300 && play.y >= b[1] - 300 && play.y <= b[4] + 300) { const t = gameText(3 + sc.island, z.num); if (t) out.push({ str: t, file: 3 + sc.island, num: z.num }); }""")
P.one("""  play.dialog = { lines, i: 0, shown: 0, t0: performance.now() }; dialogShow();""",
      """  play.dialog = { lines: lines.map(l => l.str), voices: lines, i: 0, shown: 0, t0: performance.now() }; dialogShow();""")
P.one("""  if (!D) { box.hidden = true; return; }
  box.hidden = false; D.t0 = performance.now(); D.shown = 0;""",
      """  if (!D) { box.hidden = true; voiceStop(); return; }
  box.hidden = false; D.t0 = performance.now(); D.shown = 0;
  const v = D.voices && D.voices[D.i]; if (v && !sfx.muted) voicePlay(v.file, v.num, scriptView.lang); else voiceStop();""")
P.one("""function playStop() {""", """function playStop() {
  voiceStop();""")
P.save()
