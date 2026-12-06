/* --- Voices: VOX/<language>_<bank>.VOX (EN, FR, DE; banks GAM and 000–011) ---
   GAM speaks TEXT file 2 (the "you found" lines and the Burgermaster's notes), 000–011 the island files (3 + the scene's
   island byte); the system and credits texts are never spoken (MESSAGE.CPP InitFileNar, Speak). The voice's language is
   set apart from the text's. A VOX is an HQR: its slot k is the voice of the text in place k of the bank's number list
   (the lists are the same in every language), and a slot of 0 has none. Each part: U32 size, U32 packed size, S16 method
   (stored), then a RIFF WAV, IMA ADPCM at 22,050 Hz. Its first byte is a flag rather than the R of RIFF: 1 means another
   part follows straight after this one (at its offset + 10 + packed size, with no slot of its own), 0 ends the line
   (PlaySpeakVoc, TestSpk; the game writes 'W' over it before playing). The files are big (up to 24 MB), so only the
   slot table and the parts a line needs are read (File.slice). */
const VOX_LANGS = ['EN', 'FR', 'DE'];
const voice = { lang: null, tables: new Map(), lines: new Map(), now: null };   // lang: null follows the text's (else EN)
const voiceLang = textLang => voice.lang ?? (textLang >= 0 && textLang <= 2 ? textLang : 0);
const voxBank = file => file === 2 ? 'GAM' : file >= 3 && file <= 14 ? String(file - 3).padStart(3, '0') : null;
function voxFile(file, lang) { const b = voxBank(file); return b && state.vox ? state.vox.get(`${VOX_LANGS[lang] || 'EN'}_${b}.VOX`) || null : null; }
function voxTable(f) {
  let p = voice.tables.get(f);
  if (!p) {
    p = (async () => {
      const first = new DataView(await f.slice(0, 4).arrayBuffer()).getUint32(0, true); if (first % 4 || first < 8) return null;
      const t = new DataView(await f.slice(0, first).arrayBuffer()), out = [];
      for (let i = 0; i < first / 4; i++) out.push(t.getUint32(i * 4, true));
      return out;
    })().catch(() => null);
    voice.tables.set(f, p);
  }
  return p;
}
function joinBuffers(parts) {
  if (!parts.length) return null; if (parts.length === 1) return parts[0];
  const n = parts.reduce((s, b) => s + b.length, 0), out = sfx.ctx.createBuffer(1, n, parts[0].sampleRate); let at = 0;
  for (const b of parts) { out.copyToChannel(b.getChannelData(0), 0, at); at += b.length; }
  return out;
}
// the voice of text `num` of TEXT file `file` in a voice language, its parts joined: an AudioBuffer, or null (no voice)
function voiceBuffer(file, num, lang) {
  const f = voxFile(file, lang); if (!f || !sfxInit()) return Promise.resolve(null);
  const tf = textFile(0, file), slot = tf ? tf.order.indexOf(num) : -1; if (slot < 0) return Promise.resolve(null);
  const key = `${lang}:${file}:${slot}`; if (voice.lines.has(key)) return voice.lines.get(key);
  const p = (async () => {
    const T = await voxTable(f); if (!T || slot >= T.length - 1) return null;
    let off = T[slot]; if (!off) return null;
    const parts = [];
    for (let k = 0; k < 32; k++) {
      const hd = new DataView(await f.slice(off, off + 10).arrayBuffer()), size = hd.getUint32(0, true), packed = hd.getUint32(4, true), method = hd.getInt16(8, true);
      let d = new Uint8Array(await f.slice(off + 10, off + 10 + packed).arrayBuffer());
      if (method) d = lzDecode(d, size, method);
      const more = d[0] === 1; d = d.slice(); d[0] = 0x52;   // the flag back to RIFF's R
      const b = imaWav(d) || await sfx.ctx.decodeAudioData(d.buffer.slice(0)).catch(() => null);
      if (b) parts.push(b);
      if (!more) break;
      off += 10 + packed;
    }
    return joinBuffers(parts);
  })().catch(() => null);
  voice.lines.set(key, p); return p;
}
function voiceStop() { const s = voice.now; voice.now = null; if (s) try { s.stop(); } catch { } }
async function voicePlay(file, num, textLang) {
  voiceStop(); const lang = voiceLang(textLang);
  const b = await voiceBuffer(file, num, lang); if (!b) return false;
  voiceStop(); const s = sfx.ctx.createBufferSource(); s.buffer = b; s.connect(sfx.out); s.start(); voice.now = s;
  s.onended = () => { if (voice.now === s) voice.now = null; };
  return true;
}
const hasVoices = file => !!voxFile(file, voiceLang(dialEdit.lang));
