/* --- recolour --- */
const srgbLin = v => (v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
const linSrgb = v => v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
function toOklab(r, g, b) {
  r = srgbLin(r); g = srgbLin(g); b = srgbLin(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), q = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * q, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * q, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * q];
}
function oklabToSrgb(L, a, b) {   // 0-255, the colourfulness lowered until it fits
  for (let k = 0; k < 14; k++) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, q = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * q, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * q, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * q];
    if (k === 13 || rgb.every(v => v >= -0.001 && v <= 1.001)) return rgb.map(v => Math.round(255 * linSrgb(Math.min(1, Math.max(0, v)))));
    a *= 0.85; b *= 0.85;
  }
}
const smoothStep = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
// a rule ({ src: the family's hue (radians), range: degrees caught, shift: degrees turned, sat, light: -1…1, tint: 0…1 }) made
// into the 256 colours it gives
function recolorLut(pal, R) {
  const out = new Uint8Array(768), half = R.range * Math.PI / 360, edge = 0.3, turn = R.shift * Math.PI / 180, tgt = R.src + turn;
  for (let i = 0; i < 256; i++) {
    const [L, a, b] = toOklab(pal[i * 3], pal[i * 3 + 1], pal[i * 3 + 2]), C = Math.hypot(a, b), h = Math.atan2(b, a);
    const d = Math.abs(((h - R.src) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
    const wc = smoothStep(0.012, 0.045, C), w = (1 - smoothStep(half, half + edge, d)) * wc;   // its family, and colourful enough
    let L2 = L, a2 = a, b2 = b;
    if (w > 0) {
      const C2 = C * R.sat, h2 = h + turn, Lt = Math.min(1, Math.max(0, L + R.light * 0.18 * (R.light > 0 ? 1 - L : L)));
      L2 = L + (Lt - L) * w; a2 = a + (C2 * Math.cos(h2) - a) * w; b2 = b + (C2 * Math.sin(h2) - b) * w;
    }
    if (R.tint > 0) {   // greys: the new colour in their mid tones (whites and blacks stay)
      const g = (1 - wc) * R.tint * Math.min(1, 4 * L * (1 - L) * 1.2), Ct = 0.09 * g;
      a2 += Math.cos(tgt) * Ct; b2 += Math.sin(tgt) * Ct;
    }
    const rgb = oklabToSrgb(L2, a2, b2); out[i * 3] = rgb[0]; out[i * 3 + 1] = rgb[1]; out[i * 3 + 2] = rgb[2];
  }
  return out;
}
var roomRecolor = new Map(); const recolorLuts = new Map();
try { const j = JSON.parse(localStorage.getItem('lba2.recolor') || 'null'); if (j && typeof j === 'object') roomRecolor = new Map(Object.entries(j)); } catch { }
function saveRecolor() { try { localStorage.setItem('lba2.recolor', JSON.stringify(Object.fromEntries(roomRecolor))); } catch { } }
// this room's recoloured blocks: for each block id (as the cells hold it, block + 1) which colours to use
function roomRecolorFor(grid, pal) {
  if (!roomRecolor.size || !grid) return null;
  const of = new Uint8Array(256), luts = [pal]; let any = false;
  for (const [key, R] of roomRecolor) {
    const [st, blk] = key.split(':').map(Number); if (st !== grid.style || blk + 1 > 255 || luts.length > 250) continue;
    const ck = key + '|' + JSON.stringify(R); let lut = recolorLuts.get(ck);
    if (!lut) { lut = recolorLut(pal, R); recolorLuts.set(ck, lut); }
    of[blk + 1] = luts.length; luts.push(lut); any = true;
  }
  return any ? { of, luts } : null;
}
// the family to change: the clicked colour if it is colourful, else the block's most colourful hue
function recolorSource(g, block, idx) {
  const { pal } = interiorPalette();
  if (idx !== undefined && idx !== null) { const [, a, b] = toOklab(pal[idx * 3], pal[idx * 3 + 1], pal[idx * 3 + 2]); if (Math.hypot(a, b) >= 0.03) return Math.atan2(b, a); }
  const blk = roomLibrary(state.bkg, g.style).blocks[block]; let sx = 0, sy = 0;
  if (blk) for (const e of blk.bricks) { const spr = e && e.brick ? roomBrick(state.bkg, e.brick) : null; if (!spr) continue;
    for (let k = 0; k < spr.px.length; k++) if (spr.mask[k]) { const c = spr.px[k], [, a, b] = toOklab(pal[c * 3], pal[c * 3 + 1], pal[c * 3 + 2]); sx += a; sy += b; } }
  return Math.atan2(sy, sx);
}
const RECOLOR_DEFAULT = { range: 60, shift: 0, sat: 1, light: 0, tint: 0 };
let recolorUi = null;
function recolorOpen(g, block, idx, x, y) {
  const key = `${g.style}:${block}`, had = roomRecolor.get(key);
  const R = had ? { ...had } : { ...RECOLOR_DEFAULT, src: recolorSource(g, block, idx) };
  let el = opt('recolPanel');
  if (!el) {
    el = document.createElement('div'); el.id = 'recolPanel';
    el.style.cssText = 'position:fixed;z-index:31;width:270px;background:rgba(28,31,37,.98);border:1px solid var(--line);border-radius:8px;padding:8px 10px;box-shadow:0 8px 24px rgba(0,0,0,.45);font-size:12px;display:flex;flex-direction:column;gap:6px';
    el.innerHTML = '<div style="display:flex;align-items:center;gap:6px"><b id="rcTitle" style="flex:1"></b><button id="rcClose" title="Close">✕</button></div>'
      + '<div style="display:flex;align-items:center;gap:6px"><span id="rcFrom" style="width:34px;height:16px;border-radius:3px;border:1px solid #0006"></span>→<span id="rcTo" style="width:34px;height:16px;border-radius:3px;border:1px solid #0006"></span><span class="muted" id="rcNote" style="flex:1"></span></div>'
      + ['rcShift:Colour:-180:180:1:Turns the picked colour family to another colour; lightness, shading and highlights stay',
         'rcSat:Colourfulness:0:200:1:How colourful the new colour is',
         'rcLight:Brightness:-100:100:1:Lighter or darker (the shading keeps its steps)',
         'rcRange:Catch:15:180:1:How wide a range of colours changes (narrow: only the picked colour; wide: everything colourful)',
         'rcTint:Tint greys:0:100:1:Gives grey parts (paper, metal, stone) the new colour in their mid tones; whites and blacks stay']
        .map(t => { const [id, lbl, mn, mx, st, tip] = t.split(':'); return `<label title="${tip}" style="display:grid;grid-template-columns:78px 1fr 38px;align-items:center;gap:6px"><span>${lbl}</span><input type="range" id="${id}" min="${mn}" max="${mx}" step="${st}"><span id="${id}V" style="text-align:right"></span></label>`; }).join('')
      + '<div style="display:flex;gap:6px"><button id="rcPick" title="Click a colour in the room to change that family instead">Pick colour…</button><button id="rcReset" title="This object back to its own colours">Reset</button><span style="flex:1"></span><button id="rcDone">Done</button></div>';
    document.body.appendChild(el);
    const upd = () => { const u = recolorUi; if (!u) return; u.R.shift = +opt('rcShift').value; u.R.sat = +opt('rcSat').value / 100; u.R.light = +opt('rcLight').value / 100; u.R.range = +opt('rcRange').value; u.R.tint = +opt('rcTint').value / 100; recolorApply(); };
    for (const id of ['rcShift', 'rcSat', 'rcLight', 'rcRange', 'rcTint']) opt(id).addEventListener('input', upd);
    opt('rcClose').addEventListener('click', recolorClose); opt('rcDone').addEventListener('click', recolorClose);
    opt('rcReset').addEventListener('click', () => { const u = recolorUi; if (!u) return; roomRecolor.delete(u.key); saveRecolor(); u.R = { ...RECOLOR_DEFAULT, src: u.R.src }; recolorSync(); relightRoomSoon(); status('This object has its own colours again.'); });
    opt('rcPick').addEventListener('click', () => { if (recolorUi) { recolorUi.picking = true; status('Click the colour to change, on this object in the room.'); } });
    el.addEventListener('pointerdown', e => e.stopPropagation());
  }
  recolorUi = { key, g, block, R, picking: false };
  el.hidden = false; el.style.display = 'flex';
  el.style.left = Math.min(x, innerWidth - 290) + 'px'; el.style.top = Math.min(y, innerHeight - 260) + 'px';
  opt('rcTitle').innerHTML = `Recolour block ${block}<span class="scope-chip">every copy</span>`;
  recolorSync();
}
function recolorSync() {
  const u = recolorUi; if (!u) return; const R = u.R;
  opt('rcShift').value = R.shift; opt('rcShiftV').textContent = (R.shift > 0 ? '+' : '') + R.shift + '°';
  opt('rcSat').value = Math.round(R.sat * 100); opt('rcSatV').textContent = Math.round(R.sat * 100) + '%';
  opt('rcLight').value = Math.round(R.light * 100); opt('rcLightV').textContent = Math.round(R.light * 100);
  opt('rcRange').value = R.range; opt('rcRangeV').textContent = R.range + '°';
  opt('rcTint').value = Math.round(R.tint * 100); opt('rcTintV').textContent = Math.round(R.tint * 100) + '%';
  const sw = h => { const rgb = oklabToSrgb(0.62, 0.11 * Math.cos(h), 0.11 * Math.sin(h)); return `rgb(${rgb.join(',')})`; };
  opt('rcFrom').style.background = sw(R.src); opt('rcTo').style.background = sw(R.src + R.shift * Math.PI / 180);
  const bar = []; for (let d = -180; d <= 180; d += 30) bar.push(sw(R.src + d * Math.PI / 180));
  opt('rcShift').style.background = `linear-gradient(90deg, ${bar.join(',')})`; opt('rcShift').style.borderRadius = '4px';
  opt('rcNote').textContent = roomRecolor.has(u.key) ? 'changed' : 'as drawn';
}
let recolorQueued = false;
function recolorApply() {
  const u = recolorUi; if (!u) return;
  const plain = u.R.shift === 0 && u.R.sat === 1 && u.R.light === 0 && u.R.tint === 0;
  if (plain) roomRecolor.delete(u.key); else roomRecolor.set(u.key, { ...u.R });
  saveRecolor(); recolorSync();
  if (!recolorQueued) { recolorQueued = true; requestAnimationFrame(() => { recolorQueued = false; if (state.mode === 'room') drawRoom(false); }); }
}
function recolorClose() { const el = opt('recolPanel'); if (el) { el.hidden = true; el.style.display = 'none'; } recolorUi = null; }
// a click in the room while picking: that colour's family
isoCanvas.addEventListener('pointerdown', e => {
  if (!recolorUi || !recolorUi.picking || e.button !== 0 || !isoView.render) return;
  e.stopImmediatePropagation(); recolorUi.picking = false;
  const [fx, fy] = isoPt(e), px = Math.floor(fx), py = Math.floor(fy), R = isoView.render, T = roomLight.inTex && roomLight.inTex.image;
  let idx = null; if (px >= 0 && py >= 0 && px < ISO_W && py < ISO_H && R.who[py * ISO_W + px] >= 0) idx = T && roomLight.active ? T.data[((py - R.box[1]) * T.width + px - R.box[0]) * 4] : R.idx[py * ISO_W + px];
  if (idx === null) { status('That is not part of a room brick.'); return; }
  recolorUi.R.src = recolorSource(recolorUi.g, recolorUi.block, idx); recolorApply(); status('That colour\'s family turns now.');
}, true);
