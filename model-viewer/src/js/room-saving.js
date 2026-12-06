/* --- Saving: the edited rooms go back into LBA_BKG.HQR ---
   Each grid is packed as the game's own files are (this reproduces all 148 shipped rooms byte for byte):
   header (My_Bll, My_Grm, UsedBlock[32]), 64 × 64 U16 column offsets from byte 34, then columns. A column
   is a run count and runs: 00 + n−1 empty (only (0, 0) cells), 10 + n−1 one pair repeated (two or more
   alike), 01 + n−1 pairs as they are. Identical columns share one copy. */
function encodeColumn(C, o) {
  const runs = [], same = (a, b) => C[o + a * 2] === C[o + b * 2] && C[o + a * 2 + 1] === C[o + b * 2 + 1];
  const empty = a => !C[o + a * 2] && !C[o + a * 2 + 1];
  let nRuns = 0;
  for (let y = 0; y < CUBE_Y;) {
    let e = y + 1;
    if (empty(y)) { while (e < CUBE_Y && empty(e)) e++; runs.push(e - y - 1); }
    else {
      while (e < CUBE_Y && same(e, y)) e++;
      if (e - y >= 2) runs.push(0x80 | (e - y - 1), C[o + y * 2], C[o + y * 2 + 1]);
      else {
        const lit = [];
        for (e = y; e < CUBE_Y && !empty(e); e++) { let r = e + 1; while (r < CUBE_Y && same(r, e)) r++; if (r - e >= 2) break; lit.push(C[o + e * 2], C[o + e * 2 + 1]); }
        runs.push(0x40 | (lit.length / 2 - 1), ...lit);
      }
    }
    nRuns++; y = e;
  }
  return [nRuns, ...runs];
}
// orig: the room's entry as loaded (its header is kept). UsedBlock tells LoadUsedBrick which blocks'
// bricks to load (bit 7 − (i & 7) of byte i >> 3 for block number i); it keeps its old bits, which
// also cover blocks only the room-change layers use, and gains every block the grid now uses.
function encodeRoomGrid(orig, cells) {
  const head = orig.slice(0, 34);
  for (let i = 0; i < cells.length; i += 2) { const b = cells[i]; if (b) head[2 + (b >> 3)] |= 1 << (7 - (b & 7)); }
  const seen = new Map(), tab = new Uint16Array(4096), parts = [];
  let size = 8192;
  for (let k = 0; k < 4096; k++) {   // column x + 64 z
    const col = encodeColumn(cells, ((k >> 6) * 64 + (k & 63)) * CUBE_Y * 2), key = col.join();
    if (seen.has(key)) { tab[k] = seen.get(key); continue; }
    if (size > 65535) throw new Error('this room has too many different columns for the file format (column offsets are 16-bit)');
    seen.set(key, size); tab[k] = size; parts.push(col); size += col.length;
  }
  const out = new Uint8Array(34 + size); out.set(head);
  for (let k = 0; k < 4096; k++) { out[34 + k * 2] = tab[k] & 255; out[35 + k * 2] = tab[k] >> 8; }
  let w = 34 + 8192; for (const c of parts) { out.set(c, w); w += c.length; }
  return out;
}
// CalcGraphMsk's output size for one brick (the mask buffer InitGrille builds next to the bricks)
function brickMaskSize(d) {
  let s = 4, size = 4;
  for (let y = 0; y < d[1]; y++) {
    let nb = d[s++], blocks = 1, fill = 0;
    while (nb-- > 0) {
      const op = d[s++], c = (op & 63) + 1, f = op & 0xc0 ? 1 : 0;
      if (op & 0x80) s++; else if (op & 0x40) s += c;
      if (f !== fill) { blocks++; fill = f; }
    }
    size += 1 + blocks;
  }
  return size;
}
// What LoadUsedBrick and CreateMaskGph will need for a room: the bricks of every flagged block, with
// an offset table each. The header's Max_Size_Brick_Cube and Max_Size_Mask_Brick_Cube must cover it.
function roomBrickNeeds(bkg, style, used) {
  const lib = roomLibrary(bkg, style), bricks = new Set();
  for (let i = 1; i < 256; i++) if (used[i >> 3] & (1 << (7 - (i & 7)))) { const blk = lib.blocks[i - 1]; if (blk) for (const e of blk.bricks) if (e.brick) bricks.add(e.brick - 1); }
  let buf = (bricks.size + 1) * 4, mask = buf;
  for (const b of bricks) { const e = bkg.entries[bkg.H.brk + b]; buf += e.size; mask += brickMaskSize(hqrEntryData(e)); }
  return { buf, mask };
}
// Load_HQR reads packed data so it ends RECOVER_AREA (512) bytes past the unpacked size, then unpacks
// forwards over it: the output must never catch up with packed bytes not yet read.
function lzInPlaceSafe(packed, size, method) {
  const lead = size - packed.length + 512, min = method + 1;
  let s = 0, d = 0;
  while (d < size) {
    if (lead + s < d) return false;
    let flag = packed[s++];
    for (let i = 0; i < 8 && d < size; i++, flag >>= 1) {
      if (lead + s < d) return false;
      if (flag & 1) { s++; d++; } else { d += (packed[s] & 15) + min; s += 2; }
    }
  }
  return true;
}
// A new HQR with the same entries in the same order; untouched entries keep their packed bytes as they are
function rebuildHqr(entries, replace) {
  const n = entries.length + 1, table = new Uint32Array(n), parts = [];
  let pos = n * 4;
  entries.forEach((e, i) => {
    const r = replace.get(i);
    if (r ? r.empty : (e.empty || e.error)) return;
    const size = r ? r.size : e.size, packed = r ? r.packed : e.raw, method = r ? r.method : e.method;
    const head = new DataView(new ArrayBuffer(10));
    head.setUint32(0, size, true); head.setUint32(4, packed.length, true); head.setInt16(8, method, true);
    table[i] = pos; parts.push(new Uint8Array(head.buffer), packed); pos += 10 + packed.length;
  });
  table[n - 1] = pos;
  const out = new Uint8Array(pos); out.set(new Uint8Array(table.buffer));
  let w = n * 4; for (const p of parts) { out.set(p, w); w += p.length; }
  return out;
}
function packEntry(data, method = 1) {
  const lz = lzEncode(data, method);
  return lz.length < data.length && lzInPlaceSafe(lz, data.length, method) ? { size: data.length, packed: lz, method } : { size: data.length, packed: data, method: 0 };
}
// Build the new LBA_BKG.HQR from the loaded one plus every changed room; check it reads back right
function buildEditedBkg() {
  const bkg = state.bkg, rooms = changedRooms(), replace = new Map(), notes = [];
  const hd = hqrEntryData(bkg.entries[0]).slice(), hv = new DataView(hd.buffer, hd.byteOffset, hd.byteLength);
  const lim = { gri: hv.getUint32(12, true), buf: hv.getUint32(20, true), mask: hv.getUint32(24, true) }, was = { ...lim };
  for (const n of rooms) {
    const data = encodeRoomGrid(hqrEntryData(bkg.entries[bkg.H.gri + n]), state.roomEdits.get(n));
    const need = roomBrickNeeds(bkg, data[0], data.subarray(2, 34));
    lim.gri = Math.max(lim.gri, data.length); lim.buf = Math.max(lim.buf, need.buf); lim.mask = Math.max(lim.mask, need.mask);
    replace.set(bkg.H.gri + n, packEntry(data));
  }
  if (lim.gri !== was.gri || lim.buf !== was.buf || lim.mask !== was.mask) {
    // InitBufferCube sizes its buffers from these; raise them so the bigger rooms fit
    hv.setUint32(12, lim.gri, true); hv.setUint32(20, lim.buf, true); hv.setUint32(24, lim.mask, true);
    replace.set(0, { size: hd.length, packed: hd, method: 0 });
    if (lim.gri !== was.gri) notes.push(`largest room grid ${was.gri} → ${lim.gri} bytes`);
    if (lim.buf !== was.buf) notes.push(`brick buffer ${was.buf} → ${lim.buf} bytes`);
    if (lim.mask !== was.mask) notes.push(`brick mask buffer ${was.mask} → ${lim.mask} bytes`);
  }
  const out = rebuildHqr(bkg.entries, replace);
  // read it back as the viewer reads the game's file
  const back = parseBkg(parseHqr(out.buffer));
  for (const n of rooms) {
    const c = parseRoomGrid(back, n).cells, want = state.roomEdits.get(n);
    for (let i = 0; i < c.length; i++) if (c[i] !== want[i]) throw new Error(`room ${n} did not read back the same (cell ${i >> 1})`);
  }
  return { out, rooms, notes, packed: [...replace.entries()].filter(([i]) => i).map(([, r]) => r.method) };
}
function saveBkg() {
  if (!state.bkg) return;
  let res;
  try { res = buildEditedBkg(); } catch (err) { status(`Could not save: ${err.message}`, true); return; }
  if (!res.rooms.length) { status('No room differs from the file you opened.'); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([res.out], { type: 'application/octet-stream' }));
  a.download = (state.bkgName || 'LBA_BKG.HQR').split(/[\\/]/).pop(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  state.unsaved = false;
  status(`Saved ${a.download} (${(res.out.length / 1048576).toFixed(2)} MB) with room${res.rooms.length > 1 ? 's' : ''} ${res.rooms.join(', ')} changed${res.notes.length ? ` · header raised: ${res.notes.join(', ')}` : ''}. Keep a copy of your original before you put it in the game folder.`);
}
window.addEventListener('beforeunload', e => { if (projectHolds()) return; if (state.unsaved || [...state.isles.values()].some(i => i.unsaved) || (typeof sceneEdit !== 'undefined' && sceneEdit.unsaved)) { e.preventDefault(); e.returnValue = ''; } });
document.querySelectorAll('#toolSeg button').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
opt('undoBtn').addEventListener('click', () => undoOrder(false));
opt('redoBtn').addEventListener('click', () => undoOrder(true));
opt('saveBkgBtn').addEventListener('click', saveBkg);
opt('optInvisible').addEventListener('change', () => { if (state.mode === 'room') { isoView.pick = null; drawRoom(false); } });
opt('bpFilter').addEventListener('input', buildBlockPanel);
opt('bpLevel').addEventListener('change', e => setLevel(+e.target.value || 0));
opt('bpWhole').addEventListener('change', e => { roomEdit.wholeBlock = e.target.checked; });
isoCanvas.addEventListener('pointerleave', () => { if (roomEdit.hover) { roomEdit.hover = null; paintIso(); } });
// the block panel hangs under the toolbar, which wraps to more rows in a narrow window

