/* ==========================================================================
   Interiors (indoor rooms): LBA_BKG.HQR, read as SOURCES/GRILLE.CPP does
     entry 0            header: Gri_Start, Grm_Start, Bll_Start, Brk_Start, Max_Brk, ForbidenBrick
     Gri_Start + n      room grid n: My_Bll, My_Grm, UsedBlock[32], 64×64 U16 column offsets, columns
     Bll_Start + s      block library ("style"): U32 offsets; block = dx, dy, dz, then 4 bytes per brick
                        (collision shape, code, U16 brick number, 1-based)
     Brk_Start + b - 1  brick sprite (AffGraph format: dx, dy, hotX, hotY, run-length lines)
     Brk_Start+Max_Brk  TabAllCube: per scene {Type, Num}, Num = room grid
   A room is 64 × 25 × 64 cells of 512 × 256 × 512. Each cell names a block and one brick
   of it; the brick is a ready-drawn isometric sprite blitted on the 24/12/15 lattice
   (Map2Screen), in z, x, y order (AffGrille).
   ========================================================================== */
const CUBE_X = 64, CUBE_Y = 25, CUBE_Z = 64, BLOCK_HEADER = 3;
function parseBkg(entries) {
  const h0 = hqrEntryData(entries[0]);
  if (!h0 || h0.length < 28) throw new Error('not LBA_BKG.HQR');
  const dv = new DataView(h0.buffer, h0.byteOffset, h0.byteLength), u16 = o => dv.getUint16(o, true);
  const H = { gri: u16(0), grm: u16(2), bll: u16(4), brk: u16(6), maxBrk: u16(8), forbidden: u16(10) };
  if (!(H.gri < H.grm && H.grm <= H.bll && H.bll < H.brk && H.brk + H.maxBrk <= entries.length)) throw new Error('LBA_BKG.HQR header does not fit the file');
  const tab = entries[H.brk + H.maxBrk] ? hqrEntryData(entries[H.brk + H.maxBrk]) : new Uint8Array(0);
  const scenesOf = new Map();   // room grid → interior scenes that use it
  for (let s = 0; s * 2 + 1 < tab.length; s++) {
    if (tab[s * 2] !== 1) continue;   // Type 1 = interior (CUBE_INTERIEUR)
    const n = tab[s * 2 + 1]; if (!scenesOf.has(n)) scenesOf.set(n, []); scenesOf.get(n).push(s);
  }
  return { entries, H, scenesOf, rooms: H.grm - H.gri, bricks: new Map(), libs: new Map() };
}
// DecompColonne: per column, a count of runs; run byte 00xxxxxx = empty, 01/11 = one (block, brick) pair
// per cell, 10 = one pair repeated; xxxxxx + 1 cells. Cells are {block + 1, brick}, or {0, shape} for an
// invisible brick that only collides, or {0, 0} for nothing.
function parseRoomGrid(bkg, n) {
  const d = hqrEntryData(bkg.entries[bkg.H.gri + n]);
  if (!d || d.length < 34 + 8192) throw new Error(`room ${n} is missing or too short`);
  const cells = new Uint8Array(CUBE_X * CUBE_Y * CUBE_Z * 2);   // [(z*64 + x)*25 + y]*2: block+1, brick
  for (let z = 0; z < CUBE_Z; z++) for (let x = 0; x < CUBE_X; x++) {
    let s = 34 + (d[34 + (x + z * 64) * 2] | (d[35 + (x + z * 64) * 2] << 8));
    let o = ((z * 64 + x) * CUBE_Y) * 2, end = o + CUBE_Y * 2;
    let runs = d[s++];
    while (runs-- > 0 && s < d.length) {
      const op = d[s++], count = (op & 0x3f) + 1;
      if (!(op & 0xc0)) { o += count * 2; continue; }
      if (op & 0x40) { for (let k = 0; k < count; k++, s += 2) if (o < end) { cells[o++] = d[s]; cells[o++] = d[s + 1]; } }
      else { const b = d[s], p = d[s + 1]; s += 2; for (let k = 0; k < count; k++) if (o < end) { cells[o++] = b; cells[o++] = p; } }
    }
  }
  return { n, style: d[0], grm: d[1], cells };
}
function roomLibrary(bkg, style) {
  if (bkg.libs.has(style)) return bkg.libs.get(style);
  const d = hqrEntryData(bkg.entries[bkg.H.bll + style]);
  const dv = new DataView(d.buffer, d.byteOffset, d.byteLength), count = dv.getUint32(0, true) / 4;
  const blocks = [];
  for (let i = 0; i < count; i++) {
    const o = dv.getUint32(i * 4, true);
    if (o + 3 > d.length) { blocks.push(null); continue; }
    const dx = d[o], dy = d[o + 1], dz = d[o + 2], bricks = [];
    for (let k = 0; k < dx * dy * dz && o + BLOCK_HEADER + k * 4 + 3 < d.length; k++) {
      const q = o + BLOCK_HEADER + k * 4;
      bricks.push({ shape: d[q], code: d[q + 1], brick: d[q + 2] | (d[q + 3] << 8) });
    }
    blocks.push({ dx, dy, dz, bricks });
  }
  const lib = { style, blocks }; bkg.libs.set(style, lib); return lib;
}
// AffGraph: 00xxxxxx skip, 01xxxxxx copy, 10/11xxxxxx repeat one colour; xxxxxx + 1 pixels
function roomBrick(bkg, num) {
  if (bkg.bricks.has(num)) return bkg.bricks.get(num);
  let spr = null;
  try {
    const d = hqrEntryData(bkg.entries[bkg.H.brk + num - 1]);
    const w = d[0], h = d[1], hx = (d[2] << 24) >> 24, hy = (d[3] << 24) >> 24;
    const px = new Uint8Array(w * h), mask = new Uint8Array(w * h);
    let s = 4;
    for (let y = 0; y < h; y++) {
      let x = 0, nb = d[s++];
      while (nb-- > 0) {
        const c = d[s], op = c >> 6, n = (c & 0x3f) + 1;
        if (op === 0) { s++; x += n; }
        else if (op === 1) { s++; for (let k = 0; k < n; k++, x++) if (x < w) { px[y * w + x] = d[s++]; mask[y * w + x] = 1; } else s++; }
        else { const col = d[s + 1]; s += 2; for (let k = 0; k < n; k++, x++) if (x < w) { px[y * w + x] = col; mask[y * w + x] = 1; } }
      }
    }
    spr = { w, h, hx, hy, px, mask };
  } catch { spr = null; }
  bkg.bricks.set(num, spr); return spr;
}

// Draw a room into palette indices plus a per-pixel "which cell" map for picking
const ISO_W = 24 * 128 + 96, ISO_H = 12 * 128 + 15 * CUBE_Y + 80, ISO_OX = 24 * 64 + 24, ISO_OY = 15 * CUBE_Y + 30;
// a full cube the size of a solid brick (48 × 38, hot spot 0, 0) for showing invisible bricks: 2 top, 1 sides
const GHOST = (() => {
  const m = new Uint8Array(48 * 38);
  for (let j = 0; j < 38; j++) for (let i = 0; i < 48; i++) {
    const ax = Math.abs(i + 0.5 - 24) / 24;
    m[j * 48 + i] = ax + Math.abs(j + 0.5 - 12) / 12 <= 1 ? 2 : (j >= 12 && j < 26) || ax + Math.abs(j + 0.5 - 26) / 12 <= 1 ? 1 : 0;
  }
  return m;
})();
function renderRoom(bkg, grid, maxY = CUBE_Y - 1, opts = {}) {
  const lib = roomLibrary(bkg, grid.style);
  const idx = new Uint8Array(ISO_W * ISO_H), who = new Int32Array(ISO_W * ISO_H).fill(-1);
  const ghost = opts.invisible ? new Uint8Array(ISO_W * ISO_H) : null, solid = ghost ? new Uint8Array(ISO_W * ISO_H) : null;
  let ghosts = 0;
  const forbidden = bkg.H.forbidden + 1;
  let drawn = 0, minX = ISO_W, minY = ISO_H, maxX = 0, maxYp = 0;
  const C = grid.cells;
  for (let z = 0; z < CUBE_Z; z++) for (let x = 0; x < CUBE_X; x++) for (let y = 0; y <= maxY; y++) {
    const ci = ((z * 64 + x) * CUBE_Y + y) * 2, b = C[ci];
    if (!b) {
      if (!ghost || !C[ci + 1]) continue;
      const X = 24 * (x - z) + ISO_OX, Y = 12 * (z + x) - 15 * y + ISO_OY, cell = (z * 64 + x) * CUBE_Y + y;
      for (let j = 0; j < 38; j++) {
        const yy = Y + j; if (yy < 0 || yy >= ISO_H) continue;
        for (let i = 0; i < 48; i++) { const m = GHOST[j * 48 + i], xx = X + i; if (!m || xx < 0 || xx >= ISO_W) continue; ghost[yy * ISO_W + xx] = m; who[yy * ISO_W + xx] = cell; }
      }
      ghosts++;
      if (X < minX) minX = X; if (Y < minY) minY = Y; if (X + 48 > maxX) maxX = X + 48; if (Y + 38 > maxYp) maxYp = Y + 38;
      continue;
    }
    const blk = lib.blocks[b - 1]; if (!blk) continue;
    const e = blk.bricks[C[ci + 1]]; if (!e || !e.brick || e.brick === forbidden) continue;   // BrickInsideBlock, ForbidenBrick
    const spr = roomBrick(bkg, e.brick); if (!spr) continue;
    const X = 24 * (x - z) + ISO_OX + spr.hx, Y = 12 * (z + x) - 15 * y + ISO_OY + spr.hy;
    const cell = (z * 64 + x) * CUBE_Y + y;
    for (let j = 0; j < spr.h; j++) {
      const yy = Y + j; if (yy < 0 || yy >= ISO_H) continue;
      for (let i = 0; i < spr.w; i++) {
        const k = j * spr.w + i; if (!spr.mask[k]) continue;
        const xx = X + i; if (xx < 0 || xx >= ISO_W) continue;
        idx[yy * ISO_W + xx] = spr.px[k]; who[yy * ISO_W + xx] = cell;
        if (ghost) { ghost[yy * ISO_W + xx] = 0; solid[yy * ISO_W + xx] = 1; }
      }
    }
    drawn++;
    if (X < minX) minX = X; if (Y < minY) minY = Y; if (X + spr.w > maxX) maxX = X + spr.w; if (Y + spr.h > maxYp) maxYp = Y + spr.h;
  }
  return { idx, who, ghost, solid, ghosts, drawn, box: drawn || ghosts ? [Math.max(minX - 8, 0), Math.max(minY - 8, 0), Math.min(maxX + 8, ISO_W), Math.min(maxYp + 8, ISO_H)] : [0, 0, 1, 1] };
}

// interiors use the "citabau" palette (AMBIANCE.CPP ChoicePalette: CUBE_INTERIEUR → RESS_XPL00)
function interiorPalette() {
  try {
    const x = state.ress && state.ress[42] && hqrEntryData(state.ress[42]);
    if (x && x.length >= 812) {
      if (interiorPalette.memo && interiorPalette.memo.x === x) return interiorPalette.memo.res;   // (the same one while RESS is: what is drawn with it is kept by it)
      const off = new DataView(x.buffer, x.byteOffset, x.byteLength).getInt32(4, true);
      const fog = new DataView(x.buffer, x.byteOffset, x.byteLength).getInt32(12, true);
      const res = { pal: x.slice(off, off + 768), clut: fog + 65536 <= x.length ? x.subarray(fog, fog + 65536) : null, src: 'RESS.HQR entry 42 (interior palette)' };
      interiorPalette.memo = { x, res }; return res;
    }
  } catch { }
  return { pal: state.palette, src: 'main palette (open RESS.HQR for the interior palette)' };
}

const isoCanvas = document.getElementById('isoView'), isoCtx = isoCanvas.getContext('2d');
const isoView = { img: null, box: null, scale: 1, tx: 0, ty: 0, room: null, render: null, maxY: CUBE_Y - 1, pick: null };
function showRoom(n) {
  const bkg = state.bkg; if (!bkg) return;
  const grid = parseRoomGrid(bkg, n);
  if (state.roomEdits.has(n)) grid.cells = state.roomEdits.get(n);
  roomEdit.hover = null;
  clearModel(); clearIsland(); state.body = null; state.selected = -1;
  setMode('room');
  roomLookEnter(n);
  isoView.base = grid; isoView.room = grid; isoView.pick = null; isoView.box = null; isoView.grmScene = null;
  const scs = roomScenesOf(n);
  isoView.sceneNum = scs.length ? scs[0] : undefined;
  opt('sceneSel').innerHTML = scs.length ? scs.map(s => { const p = scenePlace(s); return `<option value="${s}">${s}${p ? ` · ${esc(p)}` : ''}</option>`; }).join('') : '<option value="">none</option>';
  state.roomShown = n;
  drawRoom(true);
  renderEntries(); updateEditUi();
  const sel = entriesEl.querySelector('.sel'); if (sel) sel.scrollIntoView({ block: 'nearest' });
}
var roomProf = {}; let roomProfT = 0;
// the room's shape, as a key: its cells (a quick hash), its height cut and the invisible bricks shown or not
let roomGeo = null;
function roomGeoKey(grid) {
  const C = grid.cells, n4 = C.length >> 2, u = (C.byteOffset & 3) ? new Uint32Array(C.slice(0, n4 * 4).buffer) : new Uint32Array(C.buffer, C.byteOffset, n4);
  let hsh = 2166136261; for (let i = 0; i < n4; i++) { hsh ^= u[i]; hsh = Math.imul(hsh, 16777619); }
  return `${grid.n}|${grid.style}|${hsh >>> 0}|${C.length}|${isoView.maxY}|${opt('optInvisible').checked ? 1 : 0}`;
}
const profMark = k => { const t = performance.now(); roomProf[k] = Math.round((roomProf[k] || 0) + t - roomProfT); roomProfT = t; };
// where the actors were drawn at the last redraw (boxes in the picture: x0, y0, x1, y1): their pixels and their marks in who
let roomTouched = [];
function drawRoom(refit) {
  const bkg = state.bkg, base = isoView.base; if (!base) return;
  roomAnimRestore();   // (the picture as drawn: an animation's frame put back to the one drawn)
  const t0 = performance.now(); roomProf = {}; roomProfT = t0;
  // the scene's room changes (GRM zones) and doors start as the scene file sets them
  const scene0 = state.scenes && isoView.sceneNum !== undefined ? state.scenes[isoView.sceneNum] : null;
  if (isoView.grmScene !== (scene0 ? scene0.num : -1)) {
    isoView.grmScene = scene0 ? scene0.num : -1;
    isoView.grmOn = new Map((scene0 ? scene0.zones : []).filter(z => z.type === 3).map(z => [z.index, !!z.info[2]]));
    isoView.doorsOpen = new Set();
  }
  const grid = isoView.room = scene0 ? { ...base, cells: roomCells(bkg, base, scene0) } : base;
  // the bricks' picture: drawn again only when the room's shape changed (a change of light reuses it, as it was drawn)
  const geoKey = roomGeoKey(grid), prev = roomTouched; let r; roomTouched = [];
  if (roomGeo && roomGeo.key === geoKey) {   // (the actors drawn last time marked their pixels in who: the bricks' cells back there)
    r = roomGeo.r; const [bx0, by0, bx1] = r.box, bw = bx1 - bx0, W0 = roomGeo.who0;
    for (const q of prev) for (let y = q[1]; y < q[3]; y++) { const b = y * bw; r.who.set(W0.subarray(b + q[0], b + q[2]), (y + by0) * ISO_W + bx0 + q[0]); }
  } else {
    r = renderRoom(bkg, grid, isoView.maxY, { invisible: opt('optInvisible').checked });
    const [bx0, by0, bx1, by1] = r.box, bw = bx1 - bx0, bh = by1 - by0, who0 = new Int32Array(bw * bh);
    for (let y = by0; y < by1; y++) { const a = y * ISO_W + bx0, b = (y - by0) * bw; who0.set(r.who.subarray(a, a + bw), b); }
    roomGeo = { key: geoKey, r, who0 };
  }
  roomLight.geoKey = geoKey; profMark('bricks');
  const { pal, src, clut } = interiorPalette();
  roomLight.active = false;
  roomLight.act = null;
  if (lightCfg.on && clut) { enhU.uSunW.value.copy(sunVector(scene0)); roomActorLayer(r, scene0 && opt('optActors').checked ? scene0 : null); relightRoom(r, grid, scene0, clut, pal); }
  const [x0, y0, x1, y1] = r.box, w = x1 - x0, h = y1 - y0;
  // the picture's canvas and pixels: kept from the last redraw when it is the same size (dragging redraws it many times a second)
  let keep = isoView.keep;
  if (!keep || keep.cv.width !== w || keep.cv.height !== h) { const c0 = document.createElement('canvas'); c0.width = w; c0.height = h; const x2 = c0.getContext('2d'); isoView.keep = keep = { cv: c0, ctx: x2, img: x2.createImageData(w, h), key: null, rp: null }; }
  const { cv, ctx, img } = keep;
  const lit = roomLight.active && roomLight.lit && roomLight.lit.w === w ? roomLight.lit : null;   // lamps: their colour, and their light past the drawn colour
  const rc = roomRecolorFor(grid, pal);   // recoloured blocks: their colours
  const Dd = img.data, IN = lit ? roomLight.inTex.image.data : null, TN = roomLight.tone.image.data;
  const PIX = roomLight.active && roomLight.pixW === w && roomLight.pix && roomLight.pix.length === w * h * 4 ? roomLight.pix : null;   // (lit: the GPU's colours, relightRoom's pass 5)
  // the room's own colours, without a light of its own (as the game draws it), are what they were while nothing they come
  // from changed: then only where actors were drawn last time are they coloured again (an actor dragged across a big room:
  // a few small patches, not millions of pixels)
  const baseKey = PIX ? null : `${geoKey}|${picId(pal)}|${rc ? rc.luts.map(picId).join() + ':' + rc.of.join() : ''}`, rects = baseKey && keep.key === baseKey ? prev : null;
  const RP = rc && !PIX ? (rects && keep.rp && keep.rp.length === w * h ? keep.rp : new Uint8Array(w * h)) : null;
  roomLight.recolPid = RP; roomLight.recolLuts = rc ? rc.luts : null;
  const cap = lit ? lit.cap : 12, K = lit ? lit.k : 0;
  const ghostAt = (k, o) => {   // an invisible brick: tinted over whatever is behind it
    const c = r.idx[k] * 3, t = r.ghost[k] === 2 ? [255, 130, 235] : [190, 70, 175], under = r.solid[k] ? [pal[c], pal[c + 1], pal[c + 2]] : [20, 22, 26];
    for (let q = 0; q < 3; q++) Dd[o + q] = under[q] * 0.45 + t[q] * 0.55;
    Dd[o + 3] = 255;
  };
  const colour = (xa, ya, xb, yb) => { for (let y = ya; y < yb; y++) { Dd.fill(0, (y * w + xa) * 4, (y * w + xb) * 4); if (RP) RP.fill(0, y * w + xa, y * w + xb); for (let x = xa; x < xb; x++) {
    const k = (y + y0) * ISO_W + x + x0, i = y * w + x, o = i * 4;
    if (r.ghost && r.ghost[k]) { ghostAt(k, o); continue; }
    if (r.who[k] < 0) continue;
    const c = r.idx[k] * 3; let P = pal;
    if (rc) { const li = rc.of[grid.cells[r.who[k] * 2]] || 0; if (li) { P = rc.luts[li]; RP[i] = li; } }
    Dd[o] = P[c]; Dd[o + 1] = P[c + 1]; Dd[o + 2] = P[c + 2]; Dd[o + 3] = 255;
  } } };
  let FP = null, fn = 0, FPB = null;   // (lit: the pixels a flickering lamp reaches, and their light as the GPU left it)
  const DT = PIX && roomLight.dirty && keep.litKey === geoKey ? roomLight.dirty : null, litRects = DT ? prev.concat(DT[2] > DT[0] ? [DT] : []) : null;
  if (DT) {   // (an actor dragged: the light worked out again there, and where the actors were last time)
    for (const q of litRects) for (let y = Math.max(0, q[1]); y < Math.min(h, q[3]); y++) {
      const a = (y * w + Math.max(0, q[0])) * 4, b = (y * w + Math.min(w, q[2])) * 4; if (b > a) Dd.set(PIX.subarray(a, b), a);
      if (r.ghost) { const kb = (y + y0) * ISO_W + x0; for (let x = Math.max(0, q[0]); x < Math.min(w, q[2]); x++) if (r.ghost[kb + x]) ghostAt(kb + x, (y * w + x) * 4); }
    }
  } else if (PIX) {
    Dd.set(PIX); keep.litKey = geoKey;
    if (r.ghost) for (let y = 0; y < h; y++) { const kb = (y + y0) * ISO_W + x0; for (let x = 0; x < w; x++) if (r.ghost[kb + x]) ghostAt(kb + x, (y * w + x) * 4); }
    if (lit && roomLight.lamps.some(q => lampFlick(q) > 0)) {
      const U32 = new Uint32Array(Dd.buffer, Dd.byteOffset, w * h); FP = new Int32Array(65536); FPB = new Uint8Array(65536 * 3);
      for (let i = 0, N = w * h; i < N; i++) if ((U32[i] >>> 24) === 254) {
        if (fn === FP.length) { const g = new Int32Array(fn * 2); g.set(FP); FP = g; const gb = new Uint8Array(fn * 6); gb.set(FPB); FPB = gb; }
        const o = i * 4; FP[fn] = i; FPB[fn * 3] = Dd[o]; FPB[fn * 3 + 1] = Dd[o + 1]; FPB[fn * 3 + 2] = Dd[o + 2]; Dd[o + 3] = 255; fn++;
      }
    }
  } else { if (rects) for (const q of rects) colour(q[0], q[1], q[2], q[3]); else colour(0, 0, w, h); keep.litKey = null; }
  keep.key = baseKey; keep.rp = RP;
  // the lamps' flickering pixels: their light, lamp and colour, lit now at the lamps' rest (and each frame after, move-object.js)
  let FLK = null;
  if (fn) {
    const m = fn, pos = FP.slice(0, m), lamp = new Uint8Array(m), c0 = new Uint8Array(m), Lb = new Float32Array(m), dL = new Float32Array(m), tr = new Float32Array(m), pid = new Uint8Array(m), Bk = roomLight.blkTex.image.data;
    let bx0 = w, by0 = h, bx1 = -1, by1 = -1;
    for (let j = 0; j < m; j++) {
      const i = pos[j], t0 = TN[IN[i * 4]] / 255, d = K * (0.35 + 2.6 * t0 * (1 - t0)) * FPB[j * 3 + 1] * (4 / 255);
      lamp[j] = FPB[j * 3 + 2] - 1; c0[j] = IN[i * 4]; Lb[j] = FPB[j * 3] * (24 / 255); dL[j] = d; tr[j] = d / 12; pid[j] = rc && Bk[i] <= 231 ? rc.of[Bk[i]] : 0;
      const px = i % w, py = (i / w) | 0; if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (py < by0) by0 = py; if (py > by1) by1 = py;
    }
    const dpx = enhU.uDitherPx.value || 1, dx = new Uint16Array(m), dro = new Float32Array(m), db = new Float32Array(m);
    for (let j = 0; j < m; j++) { const i = pos[j], xx = Math.floor((i % w) / dpx), yy = Math.floor(((i / w) | 0) / dpx); dx[j] = xx; dro[j] = (yy * 0.61803 + Math.floor(yy * 0.5) * 0.25) % 1; db[j] = BAYER16[((yy & 3) << 2) | (xx & 3)]; }
    let hv = null;
    if (roomLight.hiOn && roomLight.rtH) {   // their highlights (only their rows read back)
      const nh = by1 - by0 + 1, hb = new Uint8Array(w * nh * 4); isoGL.readRenderTargetPixels(roomLight.rtH, 0, by0, w, nh, hb); hv = new Uint8Array(m * 3);
      for (let j = 0; j < m; j++) { const i = pos[j], q = (((i / w) | 0) - by0) * w * 4 + (i % w) * 4; hv[j * 3] = hb[q]; hv[j * 3 + 1] = hb[q + 1]; hv[j * 3 + 2] = hb[q + 2]; }
    }
    FLK = { dx, dro, db, pos, lamp, c0, Lb, dL, tr, pid, hv, luts: roomLight.recolLuts, img, ctx, pal, clut, cap, w, box: [bx0, by0, bx1 + 1, by1 + 1] };
    roomFlickPixels(FLK, null, 1, 0);
    for (const i of pos) { const o = i * 4; PIX[o] = Dd[o]; PIX[o + 1] = Dd[o + 1]; PIX[o + 2] = Dd[o + 2]; PIX[o + 3] = 255; }   // (the GPU's picture: these at rest too)
  }
  profMark('colours');
  const sc = state.scenes && isoView.sceneNum !== undefined ? state.scenes[isoView.sceneNum] : null;
  isoView.scene = sc; isoView.actors = null;
  if (scriptView.open && scriptView.scene !== sc) { scriptView.scene = sc; scriptView.actor = 0; renderScripts(); }
  if (sc && opt('optActors').checked) isoView.actors = drawRoomActors(sc, r, img.data, w, h, pal, clut);
  isoView.gems = roomGems(sc); roomGemsSeen(r, img.data, w, h);
  profMark('actors');
  roomLight.actorFlk = null;
  if (isoView.actors && isoView.actors.flk && isoView.actors.flk.size && roomLight.active && !roomView.see) {   // the actors' pixels the lamps reach, for the flicker
    const E = [...isoView.actors.flk], n = E.length, Q = new Int32Array(n), LA = new Uint8Array(n), FR = new Float32Array(n), RGB = new Uint8Array(n * 3);
    let bx0 = w, by0 = h, bx1 = -1, by1 = -1;
    E.forEach(([q, [la, fr]], i) => { Q[i] = q; LA[i] = la; FR[i] = fr; RGB[i * 3] = img.data[q]; RGB[i * 3 + 1] = img.data[q + 1]; RGB[i * 3 + 2] = img.data[q + 2]; const px = (q / 4) % w, py = Math.floor(q / 4 / w); if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (py < by0) by0 = py; if (py > by1) by1 = py; });
    roomLight.actorFlk = { q: Q, lamp: LA, frac: FR, rgb: RGB, img, ctx, box: [bx0, by0, bx1 + 1, by1 + 1] };
  }
  // the lamps' flickering pixels, recoloured each frame (not where an actor stands)
  if (DT && roomLight.flk) {   // (an actor dragged: as they were, but where the light was worked out again)
    const F = roomLight.flk, AM = isoView.actors && isoView.actors.amask, keepJ = [];
    for (let j = 0; j < F.pos.length; j++) { const i = F.pos[j], px = i % w, py = (i / w) | 0; if (!(px >= DT[0] && px < DT[2] && py >= DT[1] && py < DT[3]) && !(AM && AM[i])) keepJ.push(j); }
    if (keepJ.length < F.pos.length) {
      for (const k of ['pos', 'lamp', 'c0', 'Lb', 'dL', 'tr', 'pid', 'dx', 'dro', 'db']) { const A = F[k], B = new A.constructor(keepJ.length); keepJ.forEach((j, n) => { B[n] = A[j]; }); F[k] = B; }
      if (F.hv) { const B = new Uint8Array(keepJ.length * 3); keepJ.forEach((j, n) => { B[n * 3] = F.hv[j * 3]; B[n * 3 + 1] = F.hv[j * 3 + 1]; B[n * 3 + 2] = F.hv[j * 3 + 2]; }); F.hv = B; }
    }
    if (!F.pos.length) roomLight.flk = null;
  } else roomLight.flk = null;
  if (FLK) {
    const AM = isoView.actors && isoView.actors.amask, F = FLK;
    if (AM) {
      const keepJ = []; for (let j = 0; j < F.pos.length; j++) if (!AM[F.pos[j]]) keepJ.push(j);
      if (keepJ.length < F.pos.length) for (const k of ['pos', 'lamp', 'c0', 'Lb', 'dL', 'tr', 'pid', 'dx', 'dro', 'db']) { const A = F[k], B = new A.constructor(keepJ.length); keepJ.forEach((j, n) => { B[n] = A[j]; }); F[k] = B; }
      if (F.hv && keepJ.length < F.hv.length / 3) { const B = new Uint8Array(keepJ.length * 3); keepJ.forEach((j, n) => { B[n * 3] = F.hv[j * 3]; B[n * 3 + 1] = F.hv[j * 3 + 1]; B[n * 3 + 2] = F.hv[j * 3 + 2]; }); F.hv = B; }
    }
    if (F.pos.length) roomLight.flk = F;
  }
  roomGlowBuild(r, img.data); profMark('overlays');
  const putR = rects || litRects;
  if (putR) putParts(ctx, img, putR.concat(roomTouched));   // (where actors were and are, and the light worked out again)
  else ctx.putImageData(img, 0, 0);
  // keep the room still on screen when the crop changes (height cut)
  if (!refit && isoView.box) { isoView.tx += (r.box[0] - isoView.box[0]) * isoView.scale; isoView.ty += (r.box[1] - isoView.box[1]) * isoView.scale; }
  isoView.img = cv; isoView.render = r; isoView.palSrc = src;
  if (refit || !isoView.box) fitRoom();
  isoView.box = r.box;
  roomAnimAfterDraw();   // (the animations' frames now, before it is shown)
  paintIso(); profMark('paint');
  if (play.on && play.room) return;   // (playing: no status each frame)
  showRoomInfo();
  const scenes = bkg.scenesOf.get(grid.n) || [];
  const act = isoView.actors ? ` · ${isoView.actors.drawn} actors drawn${isoView.actors.markers.length ? `, ${isoView.actors.markers.length} as markers` : ''}` : '';
  const need = !state.scenes ? ' · open SCENE.HQR for actors' : isoView.actors && isoView.actors.markers.length && !state.archives.some(a => /^BODY/i.test(a.name)) ? ' · open BODY.HQR to draw the 3D actors' : '';
  status(`Room ${grid.n}${roomChanged(grid.n) ? ' (changed)' : ''} · style ${grid.style} · ${r.drawn.toLocaleString()} bricks drawn${r.ghost ? ` · ${r.ghosts.toLocaleString()} invisible` : ''}${scenes.length ? ` · scene${scenes.length > 1 ? 's' : ''} ${scenes.join(', ')}` : ''}${act}${need} · ${Math.round(performance.now() - t0)} ms`);
}
function putParts(ctx, img, rects) {
  const W = img.width, H = img.height, D = img.data; let area = 0;
  for (const q of rects) area += Math.max(0, q[2] - q[0]) * Math.max(0, q[3] - q[1]);
  if (area > 0.4 * W * H) { ctx.putImageData(img, 0, 0); return; }
  for (const q of rects) {
    const x0 = Math.max(0, Math.floor(q[0])), y0 = Math.max(0, Math.floor(q[1])), x1 = Math.min(W, Math.ceil(q[2])), y1 = Math.min(H, Math.ceil(q[3])), w = x1 - x0, h = y1 - y0;
    if (w <= 0 || h <= 0) continue;
    const im = new ImageData(w, h); for (let y = 0; y < h; y++) im.data.set(D.subarray(((y0 + y) * W + x0) * 4, ((y0 + y) * W + x1) * 4), y * w * 4);
    ctx.putImageData(im, x0, y0);
  }
}
function fitRoom() {
  const img = isoView.img; if (!img) return;
  // fit the room in the view (the panels are beside it, in the dock), beside the scripts when they are open
  const sp = document.getElementById('scriptPanel'), side = sp.hidden ? 0 : sp.offsetWidth + 20;
  const top = 10 + (document.getElementById('toolbar').offsetHeight || 0), W = isoCanvas.clientWidth - side, H = isoCanvas.clientHeight - top - 14;   // (under the see-through top bar)
  isoView.scale = Math.min(W / img.width, H / img.height, 4);
  isoView.tx = (W - img.width * isoView.scale) / 2; isoView.ty = top + (H - img.height * isoView.scale) / 2;
}
function paintIso() {
  isoView.paintAt = performance.now();
  const dpr = Math.min(devicePixelRatio, 2), W = isoCanvas.clientWidth, H = isoCanvas.clientHeight;
  if (isoCanvas.width !== Math.round(W * dpr) || isoCanvas.height !== Math.round(H * dpr)) { isoCanvas.width = Math.round(W * dpr); isoCanvas.height = Math.round(H * dpr); }
  isoCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  isoCtx.fillStyle = '#14161a'; isoCtx.fillRect(0, 0, W, H);
  if (!isoView.img) return;
  isoCtx.imageSmoothingEnabled = isoView.scale < 1;
  isoCtx.drawImage(isoView.img, isoView.tx, isoView.ty, isoView.img.width * isoView.scale, isoView.img.height * isoView.scale);
  if (typeof paintRoomHighlights === 'function') paintRoomHighlights();
  if (typeof paintLampGlow === 'function') paintLampGlow();
  if (typeof paintGemGlow === 'function') paintGemGlow();
  if (typeof piPaintRoom === 'function') piPaintRoom();   // (playing: the bonuses)
  if (typeof fxPaintRoom === 'function') fxPaintRoom();   // (the game's effects)
  const [bx0, by0] = isoView.render.box, S = isoView.scale;
  const W2S = (X, Y, Z) => { const [a, b] = isoProject(X, Y, Z); return [isoView.tx + (a - bx0) * S, isoView.ty + (b - by0) * S]; };
  const sc = isoView.scene;
  if (sc && (opt('optZones').checked || roomEdit.tool === 'zones')) for (const z of sc.zones) {
    const [x0, y0, z0, x1, y1, z1] = z.box;
    isoCtx.strokeStyle = ZONE_COLOURS[z.type] || '#fff'; isoCtx.lineWidth = 1.5; isoCtx.beginPath();
    const v = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]].map(q => W2S(...q));
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) { isoCtx.moveTo(...v[a]); isoCtx.lineTo(...v[b]); }
    isoCtx.stroke();
  }
  if (sc && opt('optTracks').checked) {
    isoCtx.fillStyle = '#ffe080'; isoCtx.font = '11px system-ui';
    sc.tracks.forEach((t, i) => { const [a, b] = W2S(...t); isoCtx.fillRect(a - 2.5, b - 2.5, 5, 5); isoCtx.fillText(String(i), a + 4, b - 3); });
  }
  if (isoView.actors && !(play.on && play.room)) for (const m of isoView.actors.markers) {   // actors with no model to draw (and, dashed, ones the game doesn't draw at the start; not while playing)
    if (m.hidden) { const [a, b] = W2S(m.o.x, m.o.y, m.o.z); isoCtx.save(); isoCtx.setLineDash([3, 2]); isoCtx.strokeStyle = '#9ecbff'; isoCtx.lineWidth = 1.5; isoCtx.beginPath(); isoCtx.arc(a, b - 6 * Math.max(S, 0.5), 5, 0, Math.PI * 2); isoCtx.stroke(); isoCtx.restore(); continue; }
    const [a, b] = W2S(m.o.x, m.o.y, m.o.z);
    isoCtx.fillStyle = m.o.flags & SPRITE_3D ? '#7dff8a' : '#ff7d7d'; isoCtx.strokeStyle = '#000';
    isoCtx.beginPath(); isoCtx.arc(a, b - 6 * Math.max(S, 0.5), 5, 0, Math.PI * 2); isoCtx.fill(); isoCtx.stroke();
  }
  paintEditOverlay();
  paintScriptHover();
  paintSceneSel();
  paintZoneSel();
  paintLamps(); paintRoomLampSel(); if (typeof paintRoomMove === 'function') paintRoomMove();
  // outline the picked cell's diamond footprint and height
  const p = isoView.pick; if (!p || p.actor || (play.on && play.room)) return;
  const [x0, y0] = isoView.render.box, s = isoView.scale;
  const P = (gx, gy, gz) => [isoView.tx + (24 * (gx - gz) + ISO_OX - x0 + 24) * s, isoView.ty + (12 * (gz + gx) - 15 * gy + ISO_OY - y0) * s];
  isoCtx.strokeStyle = '#ffd060'; isoCtx.lineWidth = 2; isoCtx.beginPath();
  for (const gy of [p.y, p.y - 1]) {   // top face, and the bottom face one level (15 px) lower
    const q = [P(p.x, gy, p.z), P(p.x + 1, gy, p.z), P(p.x + 1, gy, p.z + 1), P(p.x, gy, p.z + 1)];
    q.forEach((v, i) => (i ? isoCtx.lineTo(...v) : isoCtx.moveTo(...v))); isoCtx.closePath();
  }
  isoCtx.stroke();
}
function showRoomInfo() {
  const bkg = state.bkg, g = isoView.room; if (!g) return;
  const lib = roomLibrary(bkg, g.style), scenes = bkg.scenesOf.get(g.n) || [];
  let filled = 0; for (let i = 0; i < g.cells.length; i += 2) if (g.cells[i]) filled++;
  const rows = [
    ['Room', `grid ${g.n} <span class="muted">(LBA_BKG.HQR entry ${bkg.H.gri + g.n})</span>`],
    ['Used by', scenes.length ? `scene${scenes.length > 1 ? 's' : ''} ${scenes.join(', ')}` : '<span class="muted">no interior scene</span>'],
    ['Style', `block library ${g.style} · ${lib.blocks.length} blocks`],
    ['Cells', `${filled.toLocaleString()} filled of 64 × 25 × 64`],
    ['Colours', esc(isoView.palSrc)],
    ...(isoView.scene ? [['Scene', `${isoView.scene.num} · ${isoView.scene.actors.length} actors · ${isoView.scene.zones.length} zones · ${isoView.scene.tracks.length} track points`]] : []),
  ];
  let pick = '<div class="muted" style="margin-top:8px">Click a brick to inspect it. Drag to pan, wheel to zoom.</div>';
  const sc = isoView.scene;
  let changes = '';
  if (sc) {
    const grms = sc.zones.filter(z => z.type === 3), doors = sc.actors.filter(o => (o.flags & SPRITE_CLIP) && trackDoor(o));
    if (grms.length) changes += `<h2 style="margin-top:8px">Room changes</h2>` + grms.map(z =>
      `<label class="chk"><input type="checkbox" data-grm="${z.index}" ${isoView.grmOn.get(z.index) ? 'checked' : ''}> zone ${z.index} · layer ${z.info[0]} <span class="muted">(${z.info[2] ? 'on' : 'off'} at start; scripts switch it with number ${z.num})</span></label>`).join('');
    if (doors.length) changes += `<h2 style="margin-top:8px">Doors <button class="mini" id="doorsAll">${doors.every(o => isoView.doorsOpen.has(o.index)) ? 'close all' : 'open all'}</button></h2>` + doors.map(o => {
      const dd = trackDoor(o);
      return `<label class="chk"><input type="checkbox" data-door="${o.index}" ${isoView.doorsOpen.has(o.index) ? 'checked' : ''}> actor ${o.index} · slides ${dd.dir} ${dd.width}</label>`;
    }).join('');
  }
  const p = isoView.pick;
  if (p && p.actor) {
    const pr = actorRows(isoView.scene, p.actor);
    pick = `<h2 style="margin-top:8px">Picked</h2><table>${pr.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`;
  } else if (p) {
    const pr = p.block < 0 ? [['Cell', `x ${p.x} · y ${p.y} · z ${p.z}`], ['World', `${p.x * 512}, ${p.y * 256}, ${p.z * 512}`],
      ['Invisible brick', `collides as ${shapeName(p.brickIdx)} but is never drawn`]] : [['Cell', `x ${p.x} · y ${p.y} · z ${p.z}`], ['World', `${p.x * 512}, ${p.y * 256}, ${p.z * 512}`],
      ['Block', `${p.block} of style ${g.style}${p.blk ? ` · ${p.blk.dx}×${p.blk.dy}×${p.blk.dz} bricks` : ''}`],
      ['Brick', `${p.brickIdx} in its block → sprite ${p.e ? p.e.brick : '—'}`],
      ['Collision', p.e ? `shape ${p.e.shape} <span class="muted">(0 = none, 1 = solid; others are slopes and steps)</span>` : '—'],
      ['Code', p.e ? String(p.e.code) : '—']];
    pick = `<h2 style="margin-top:8px">Picked</h2><table>${pr.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`;
  }
  const hist = roomHistory(g.n), edited = roomChanged(g.n);
  if (hist.undo.length || edited) rows.push(['Edits', `${edited ? 'changed from the file' : 'same as the file'} · ${hist.undo.length} step${hist.undo.length === 1 ? '' : 's'} to undo${edited ? ' <button class="mini" id="revertRoom">revert room</button>' : ''}`]);
  const info = document.getElementById('info');
  info.innerHTML = `<h2>Interior</h2><table>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>${pick}${changes}`;
  const rv = info.querySelector('#revertRoom'); if (rv) rv.onclick = revertRoom;
  info.querySelectorAll('[data-grm]').forEach(el => el.onchange = () => { isoView.grmOn.set(+el.dataset.grm, el.checked); isoView.pick = null; drawRoom(false); });
  info.querySelectorAll('[data-door]').forEach(el => el.onchange = () => { const k = +el.dataset.door; if (el.checked) isoView.doorsOpen.add(k); else isoView.doorsOpen.delete(k); drawRoom(false); });
  const all = info.querySelector('#doorsAll');
  if (all) all.onclick = e => {
    e.preventDefault();
    const doors = sc.actors.filter(o => (o.flags & SPRITE_CLIP) && trackDoor(o)), open = !doors.every(o => isoView.doorsOpen.has(o.index));
    for (const o of doors) { if (open) isoView.doorsOpen.add(o.index); else isoView.doorsOpen.delete(o.index); }
    drawRoom(false);
  };
}
// pan / zoom / pick
let isoDrag = null;
isoCanvas.addEventListener('pointerdown', e => { if (!(play.on && play.room) && roomEdit.tool === 'actors' && sceneRoomDown(e)) return; if (!(play.on && play.room) && roomEdit.tool === 'zones' && zoneRoomDown(e)) return; isoDrag = { x: e.clientX, y: e.clientY, tx: isoView.tx, ty: isoView.ty, moved: false }; try { isoCanvas.setPointerCapture(e.pointerId); } catch { } });
isoCanvas.addEventListener('pointermove', e => {
  if (sceneEdit.drag && sceneEdit.drag.room) { sceneRoomMove(e); return; }
  if (zoneEdit.drag && zoneEdit.drag.room) { zoneRoomMove(e); return; }
  if (!isoDrag) {
    if (roomEdit.tool !== 'inspect' && isoView.render && isoView.base) { roomEdit.hover = { ...roomTarget(e), shift: e.shiftKey, alt: e.altKey }; paintIso(); }
    return;
  }
  const dx = e.clientX - isoDrag.x, dy = e.clientY - isoDrag.y;
  if (Math.hypot(dx, dy) > 3) isoDrag.moved = true;
  if (isoDrag.moved) { isoView.tx = isoDrag.tx + dx; isoView.ty = isoDrag.ty + dy; paintIso(); }
});
isoCanvas.addEventListener('pointerup', e => {
  if (sceneEdit.drag && sceneEdit.drag.room) { sceneDragEnd(); return; }
  if (zoneEdit.drag && zoneEdit.drag.room) { zoneDragEnd(); return; }
  const d = isoDrag; isoDrag = null; if (!d || d.moved || !isoView.render || (play.on && play.room)) return;
  if (lampCfg.picking) { pickLamp(e); return; }
  if (roomEdit.tool === 'actors' || roomEdit.tool === 'zones') return;
  if (roomEdit.tool !== 'inspect' && isoView.base) {
    editClick(roomTarget(e), e);
    if (isoView.render) roomEdit.hover = { ...roomTarget(e), shift: e.shiftKey, alt: e.altKey };
    paintIso(); return;
  }
  const r = isoCanvas.getBoundingClientRect();
  const px = Math.floor((e.clientX - r.left - isoView.tx) / isoView.scale) + isoView.render.box[0];
  const py = Math.floor((e.clientY - r.top - isoView.ty) / isoView.scale) + isoView.render.box[1];
  const cell = px >= 0 && px < ISO_W && py >= 0 && py < ISO_H ? isoView.render.who[py * ISO_W + px] : -1;
  let marker = null;
  if (isoView.actors) for (const m of isoView.actors.markers) { const [a, b] = isoProject(m.o.x, m.o.y, m.o.z); if (Math.hypot(a - px, b - 6 - py) < 8 / Math.min(isoView.scale, 1)) marker = m.o; }
  if (marker) isoView.pick = { actor: marker };
  else if (cell < -1 && isoView.actors) isoView.pick = { actor: isoView.actors.list[-cell - 2] };
  else if (cell < 0) isoView.pick = null;
  else {
    const y = cell % CUBE_Y, xz = (cell - y) / CUBE_Y, x = xz % 64, z = (xz - x) / 64, g = isoView.room;
    const block = g.cells[cell * 2] - 1, brickIdx = g.cells[cell * 2 + 1], blk = roomLibrary(state.bkg, g.style).blocks[block];
    isoView.pick = { x, y, z, block, brickIdx, blk, e: blk && blk.bricks[brickIdx] };
    roomLampPick(x, y, z);   // a lamp (or a brick of it): its own settings in the Lamps tab
  }
  if (isoView.pick && isoView.pick.actor && scriptView.open) { scriptView.scene = isoView.scene; scriptView.actor = isoView.pick.actor.index || 0; renderScripts(); }
  paintIso(); showRoomInfo();
});
isoCanvas.addEventListener('wheel', e => {
  e.preventDefault();
  const r = isoCanvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  const k = Math.exp(-e.deltaY * 0.0015), s = Math.min(Math.max(isoView.scale * k, 0.1), 12);
  isoView.tx = mx - (mx - isoView.tx) * s / isoView.scale; isoView.ty = my - (my - isoView.ty) * s / isoView.scale; isoView.scale = s;
  paintIso();
}, { passive: false });
new ResizeObserver(() => { if (state.mode === 'room') paintIso(); }).observe(isoCanvas);
document.getElementById('roomCut').addEventListener('input', e => {
  isoView.maxY = +e.target.value; document.getElementById('roomCutVal').textContent = e.target.value;
  isoView.pick = null; drawRoom(false);
});

