/* ==========================================================================
   Palette and texture page (RESS.HQR entry 0 = palette, entry 6 = textures,
   per SOURCES/COMMON.H). Without them we fall back to a readable fake palette.
   ========================================================================== */
function fakePalette() {
  const p = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const ramp = i >> 4, shade = (i & 15) / 15;
    const c = new THREE.Color();
    if (ramp === 0) c.setRGB(shade * .9 + .05, shade * .9 + .05, shade * .9 + .05);
    else c.setHSL((ramp * 0.137) % 1, 0.55, 0.12 + shade * 0.6);
    p[i * 3] = c.r * 255; p[i * 3 + 1] = c.g * 255; p[i * 3 + 2] = c.b * 255;
  }
  return p;
}

const state = {
  archives: [],          // {name, entries}
  list: [],              // flat list of {archive, entry, label}
  selected: -1,
  palette: fakePalette(), paletteSource: 'built-in stand-in',
  page: null, pageSource: null,
  body: null, highlight: -1,
};

const palTex = new THREE.DataTexture(new Uint8Array(256 * 4), 256, 1, THREE.RGBAFormat);
palTex.magFilter = palTex.minFilter = THREE.NearestFilter;
const pageTex = new THREE.DataTexture(new Uint8Array(256 * 256), 256, 256, THREE.RedFormat);
pageTex.magFilter = pageTex.minFilter = THREE.NearestFilter; pageTex.unpackAlignment = 1;
function uploadPalette() {
  const d = palTex.image.data;
  for (let i = 0; i < 256; i++) { d[i * 4] = state.palette[i * 3]; d[i * 4 + 1] = state.palette[i * 3 + 1]; d[i * 4 + 2] = state.palette[i * 3 + 2]; d[i * 4 + 3] = 255; }
  palTex.needsUpdate = true;
}
const pageHD = { tex: new THREE.DataTexture(new Uint8Array(512 * 512), 512, 512, THREE.RedFormat), prev: null };
pageHD.tex.magFilter = pageHD.tex.minFilter = THREE.NearestFilter; pageHD.tex.unpackAlignment = 1;
function pageHDRows(src, y0, y1) {   // Scale2x of rows y0..y1 of the 256 × 256 page into the 512 × 512 one
  const D = pageHD.tex.image.data;
  for (let y = y0; y <= y1; y++) for (let x = 0; x < 256; x++) {
    const P = src[y * 256 + x], A = y > 0 ? src[(y - 1) * 256 + x] : P, Dn = y < 255 ? src[(y + 1) * 256 + x] : P;
    const C = x > 0 ? src[y * 256 + x - 1] : P, B = x < 255 ? src[y * 256 + x + 1] : P;
    const o = y * 2 * 512 + x * 2;
    D[o] = C === A && C !== Dn && A !== B ? A : P;
    D[o + 1] = A === B && A !== C && B !== Dn ? B : P;
    D[o + 512] = Dn === C && Dn !== B && C !== A ? C : P;
    D[o + 513] = B === Dn && B !== A && Dn !== C ? Dn : P;
  }
}
function pageHDUpdate(pg) {
  const src = pg.subarray(0, 65536), prev = pageHD.prev;
  let y0 = 0, y1 = 255;
  if (prev) {   // only the rows that changed (and their neighbours)
    y0 = 256; y1 = -1;
    for (let y = 0; y < 256; y++) { const o = y * 256; for (let x = 0; x < 256; x++) if (src[o + x] !== prev[o + x]) { if (y < y0) y0 = y; y1 = y; break; } }
    if (y1 < 0) return;
    y0 = Math.max(y0 - 1, 0); y1 = Math.min(y1 + 1, 255);
  }
  pageHDRows(src, y0, y1);
  pageHD.prev = (pageHD.prev || new Uint8Array(65536)); pageHD.prev.set(src);
  pageHD.tex.needsUpdate = true;
}
function uploadPage() { const pg = state.livePage || state.page; if (pg) { pageTex.image.data.set(pg.subarray(0, 65536)); pageTex.needsUpdate = true; pageHDUpdate(pg); } }
uploadPalette();

