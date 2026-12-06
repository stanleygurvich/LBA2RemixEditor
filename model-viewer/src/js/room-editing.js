/* --- Room editing ---
   A cell is two bytes: (block + 1, brick inside the block) draws a brick of the room's block library;
   (0, shape) is an invisible brick that only collides (WorldColBrick returns the second byte as the
   shape when the block byte is 0); (0, 0) is empty. A block's bricks run x fastest, then y, then z,
   from its low corner (every intact block in the game's 148 rooms reads that way). */
const roomEdit = { tool: 'inspect', block: 0, invisible: 1, level: 0, wholeBlock: true, hover: null };
state.roomEdits = new Map();     // room → its edited cells (the base grid, under any room changes)
state.roomOrig = new Map();      // room → its cells as loaded, for "changed?" and revert
state.roomHistory = new Map();   // room → { undo: [], redo: [] }
state.unsaved = false;
const cellIndex = (x, y, z) => (z * 64 + x) * CUBE_Y + y;
const cellXYZ = c => { const y = c % CUBE_Y, xz = (c - y) / CUBE_Y, x = xz % 64; return { x, y, z: (xz - x) / 64 }; };
const inRoom = (x, y, z) => x >= 0 && x < 64 && y >= 0 && y < CUBE_Y && z >= 0 && z < 64;
const SHAPE_NAMES = { 0: 'none', 1: 'solid' };
const shapeName = s => SHAPE_NAMES[s] || `shape ${s} (slope or step)`;
// [cell, brick index] for each cell of a block whose low corner is at x, y, z (cells outside the room are dropped)
function blockCells(blk, x, y, z) {
  const out = [];
  for (let k = 0; k < blk.dz; k++) for (let j = 0; j < blk.dy; j++) for (let i = 0; i < blk.dx; i++)
    if (inRoom(x + i, y + j, z + k)) out.push([cellIndex(x + i, y + j, z + k), i + blk.dx * (j + blk.dy * k)]);
  return out;
}
// the cells of the placed block a cell belongs to: back to the block's corner from the brick's index,
// then every cell of the block that still holds its own brick
function blockInstance(g, lib, cell) {
  const b = g.cells[cell * 2], p = g.cells[cell * 2 + 1], blk = b && lib.blocks[b - 1];
  if (!blk) return [cell];
  const { x, y, z } = cellXYZ(cell), i = p % blk.dx, j = Math.floor(p / blk.dx) % blk.dy, k = Math.floor(p / (blk.dx * blk.dy));
  const own = blockCells(blk, x - i, y - j, z - k).filter(([c, idx]) => g.cells[c * 2] === b && g.cells[c * 2 + 1] === idx).map(([c]) => c);
  return own.length ? own : [cell];
}
function roomHistory(n) { if (!state.roomHistory.has(n)) state.roomHistory.set(n, trackUndo({ undo: [], redo: [] }, 'room', n)); return state.roomHistory.get(n); }
function roomChanged(n) {
  const a = state.roomEdits.get(n), b = state.roomOrig.get(n); if (!a || !b) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true;
  return false;
}
const changedRooms = () => [...state.roomEdits.keys()].filter(roomChanged).sort((a, b) => a - b);
// changes: [cell, block byte, brick byte]; one undo step
function applyEdit(changes, label) {
  const g = isoView.base; if (!g) return false;
  const C = g.cells, list = [];
  if (!state.roomOrig.has(g.n)) state.roomOrig.set(g.n, C.slice());
  for (const [c, b, p] of changes) { const ob = C[c * 2], op = C[c * 2 + 1]; if (ob === b && op === p) continue; list.push([c, ob, op, b, p]); C[c * 2] = b; C[c * 2 + 1] = p; }
  if (!list.length) return false;
  const h = roomHistory(g.n); h.undo.push({ label, list }); h.redo.length = 0;
  state.roomEdits.set(g.n, C); state.unsaved = true; markDirty(true);
  afterEdit(); status(`${label[0].toUpperCase()}${label.slice(1)} · ${list.length} cell${list.length > 1 ? 's' : ''} changed`);
  return true;
}
function undoRedo(redo) {
  const g = isoView.base; if (!g) return; markDirty(true);
  const h = roomHistory(g.n), e = (redo ? h.redo : h.undo).pop(); if (!e) return;
  for (const [c, ob, op, b, p] of (redo ? e.list : [...e.list].reverse())) { g.cells[c * 2] = redo ? b : ob; g.cells[c * 2 + 1] = redo ? p : op; }
  if (e.rekey && typeof roomLampsRekey === 'function') roomLampsRekey(e.rekey, !redo);   // a moved lamp's settings go with it
  (redo ? h.undo : h.redo).push(e); state.unsaved = true;
  afterEdit(); status(`${redo ? 'Redid' : 'Undid'}: ${e.label}`);
}
function revertRoom() {
  const g = isoView.base, o = state.roomOrig.get(g && g.n); if (!o) return;
  const ch = [];
  for (let c = 0; c < o.length / 2; c++) if (g.cells[c * 2] !== o[c * 2] || g.cells[c * 2 + 1] !== o[c * 2 + 1]) ch.push([c, o[c * 2], o[c * 2 + 1]]);
  applyEdit(ch, `revert room ${g.n} to the file`);
}
function afterEdit() { isoView.pick = null; drawRoom(false); renderEntries(); updateEditUi(); }

// Where the mouse points: the drawn cell under it and the empty cell next to the face it is on
// (top, or the side towards +z on the left / +x on the right); over nothing, the floor of `level`.
function roomTarget(e) {
  const r = isoCanvas.getBoundingClientRect(), R = isoView.render;
  const fx = (e.clientX - r.left - isoView.tx) / isoView.scale + R.box[0], fy = (e.clientY - r.top - isoView.ty) / isoView.scale + R.box[1];
  const px = Math.floor(fx), py = Math.floor(fy);
  const cell = px >= 0 && px < ISO_W && py >= 0 && py < ISO_H ? R.who[py * ISO_W + px] : -1;
  if (cell >= 0) {
    const { x, y, z } = cellXYZ(cell);
    const dx = fx - (24 * (x - z) + ISO_OX + 24), dy = fy - (12 * (x + z) - 15 * y + ISO_OY + 12);   // from the top face's centre
    const place = Math.abs(dx) / 24 + Math.abs(dy) / 12 <= 1 || dy < 0 ? { x, y: y + 1, z } : dx < 0 ? { x, y, z: z + 1 } : { x: x + 1, y, z };
    return { cell, x, y, z, place: inRoom(place.x, place.y, place.z) ? place : null };
  }
  const L = roomEdit.level, u = (fx - ISO_OX - 24) / 24, v = (fy - ISO_OY + 15 * (L - 1)) / 12;   // a cell's floor is one level (15 px) under its top
  const x = Math.floor((u + v) / 2), z = Math.floor((v - u) / 2);
  return { place: inRoom(x, L, z) ? { x, y: L, z } : null };
}
function editClick(t, e) {
  const g = isoView.base, lib = roomLibrary(state.bkg, g.style);
  const tool = roomEdit.tool === 'place' && e.altKey ? 'pick' : roomEdit.tool;
  if (tool === 'place') {
    if (!t.place) return;
    const { x, y, z } = t.place;
    if (roomEdit.block < 0) applyEdit([[cellIndex(x, y, z), 0, roomEdit.invisible]], `invisible brick at ${x}, ${y}, ${z}`);
    else {
      const blk = lib.blocks[roomEdit.block]; if (!blk) return;
      applyEdit(blockCells(blk, x, y, z).map(([c, i]) => [c, roomEdit.block + 1, i]), `block ${roomEdit.block} placed at ${x}, ${y}, ${z}`);
    }
  } else if (tool === 'erase') {
    if (t.cell === undefined) return;
    const whole = roomEdit.wholeBlock && !e.shiftKey, cells = whole ? blockInstance(g, lib, t.cell) : [t.cell];
    const b = g.cells[t.cell * 2];
    applyEdit(cells.map(c => [c, 0, 0]), b ? `${whole ? `block ${b - 1}` : 'one brick'} erased at ${t.x}, ${t.y}, ${t.z}` : `invisible brick erased at ${t.x}, ${t.y}, ${t.z}`);
  } else if (tool === 'pick') {
    if (t.cell === undefined) return;
    const b = g.cells[t.cell * 2], p = g.cells[t.cell * 2 + 1];
    if (b) roomEdit.block = b - 1; else if (p) { roomEdit.block = -1; roomEdit.invisible = p; } else return;
    setTool('place');
    const sel = document.querySelector('#bpGrid .on'); if (sel) sel.scrollIntoView({ block: 'nearest' });
  }
}
function setTool(t) {
  roomEdit.tool = t; roomEdit.hover = null;
  const wasSide = !document.getElementById('actorPanel').hidden || !document.getElementById('zonePanel').hidden;
  if ((t === 'place' || t === 'pick' || t === 'zones') && scriptView.open) setScriptsOpen(false);
  updateEditUi(); updateActorPanel(); updateZonePanel();
  if (state.mode === 'room') { if (wasSide !== (t === 'actors' || t === 'zones')) fitRoom(); paintIso(); }   // the room moves out from under the actor panel, and back
}
function setLevel(v) { roomEdit.level = Math.max(0, Math.min(CUBE_Y - 1, v)); opt('bpLevel').value = roomEdit.level; status(`Clicks on empty space place at level ${roomEdit.level}`); }

// A block drawn on its own (the room's z, x, y order) with where its corner cell's brick origin falls
const blockPics = new Map();
function blockPicture(b) {
  const bkg = state.bkg, g = isoView.base, { pal, src } = interiorPalette(), key = `${g.style}/${b}/${src}`;
  if (blockPics.has(key)) return blockPics.get(key);
  const blk = roomLibrary(bkg, g.style).blocks[b], forbidden = bkg.H.forbidden + 1, items = [];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  if (blk) for (let k = 0; k < blk.dz; k++) for (let i = 0; i < blk.dx; i++) for (let j = 0; j < blk.dy; j++) {
    const e = blk.bricks[i + blk.dx * (j + blk.dy * k)]; if (!e || !e.brick || e.brick === forbidden) continue;
    const spr = roomBrick(bkg, e.brick); if (!spr) continue;
    const X = 24 * (i - k) + spr.hx, Y = 12 * (i + k) - 15 * j + spr.hy;
    items.push([spr, X, Y]); x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X + spr.w); y1 = Math.max(y1, Y + spr.h);
  }
  let v = { cv: null, ax: 0, ay: 0 };
  if (items.length) {
    const cv = document.createElement('canvas'); cv.width = x1 - x0; cv.height = y1 - y0;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(cv.width, cv.height);
    for (const [spr, X, Y] of items) for (let j = 0; j < spr.h; j++) for (let i = 0; i < spr.w; i++) {
      const t = j * spr.w + i; if (!spr.mask[t]) continue;
      const o = ((Y - y0 + j) * cv.width + X - x0 + i) * 4, c = spr.px[t] * 3;
      img.data[o] = pal[c]; img.data[o + 1] = pal[c + 1]; img.data[o + 2] = pal[c + 2]; img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0); v = { cv, ax: -x0, ay: -y0 };
  }
  blockPics.set(key, v); return v;
}
function ghostPicture() {
  const cv = document.createElement('canvas'); cv.width = 48; cv.height = 38;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(48, 38);
  for (let i = 0; i < 48 * 38; i++) if (GHOST[i]) img.data.set(GHOST[i] === 2 ? [255, 130, 235, 255] : [190, 70, 175, 255], i * 4);
  ctx.putImageData(img, 0, 0); return cv;
}
function buildBlockPanel() {
  const bkg = state.bkg, g = isoView.base; if (!bkg || !g) return;
  const lib = roomLibrary(bkg, g.style), grid = document.getElementById('bpGrid'), key = `${g.style}/${interiorPalette().src}/${bkg.H.brk}`;
  if (grid.dataset.key !== key) {
    grid.dataset.key = key; grid.innerHTML = '';
    const add = (b, label, title, cv) => {
      const d = document.createElement('div'); d.className = 'bp-item'; d.dataset.b = b; d.title = title;
      if (cv) { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); if (cv.width <= 36 && cv.height <= 30) c.classList.add('px'); d.appendChild(c); }
      else d.insertAdjacentHTML('beforeend', '<div class="bp-none">no picture</div>');
      d.insertAdjacentHTML('beforeend', `<span>${label}</span>`);
      d.onclick = () => { if (b < 0) { roomEdit.block = -1; roomEdit.invisible = roomEdit.invisible || 1; } else roomEdit.block = b; if (roomEdit.tool !== 'place') setTool('place'); else updateEditUi(); };
      grid.appendChild(d);
    };
    add(-1, 'invisible', 'Invisible brick: it collides but is not drawn. The game uses these for walls and floors you cannot see.', ghostPicture());
    lib.blocks.forEach((blk, b) => { if (blk) add(b, String(b), `Block ${b} · ${blk.dx}×${blk.dy}×${blk.dz}`, blockPicture(b).cv); });
  }
  const q = opt('bpFilter').value.trim().toLowerCase().replace(/\s+/g, '');
  for (const d of grid.children) {
    const b = +d.dataset.b, blk = lib.blocks[b];
    d.hidden = !!q && (b < 0 ? !'invisible'.startsWith(q) : !(String(b) === q || String(b).startsWith(q) || (blk && `${blk.dx}x${blk.dy}x${blk.dz}` === q)));
    d.classList.toggle('on', b === roomEdit.block);
  }
  const blk = roomEdit.block >= 0 ? lib.blocks[roomEdit.block] : null;
  let info;
  if (roomEdit.block < 0) info = `Invisible brick · collision ${shapeName(roomEdit.invisible)}`;
  else if (blk) {
    const shapes = {}; for (const e of blk.bricks) shapes[e.shape] = (shapes[e.shape] || 0) + 1;
    info = `Block ${roomEdit.block} · ${blk.dx}×${blk.dy}×${blk.dz} · ${Object.entries(shapes).map(([k, n]) => `${n} ${k === '0' ? 'no collision' : shapeName(+k)}`).join(', ')}`;
  } else info = 'Pick a block';
  opt('bpInfo').textContent = info;
}
function updateEditUi() {
  const room = state.mode === 'room' && isoView.base;
  document.querySelectorAll('#toolSeg button').forEach(b => b.classList.toggle('on', b.dataset.tool === roomEdit.tool));
  const h = room ? roomHistory(isoView.base.n) : null;
  const u = opt('undoBtn'), r = opt('redoBtn');
  u.disabled = !h || !h.undo.length; r.disabled = !h || !h.redo.length;
  u.title = h && h.undo.length ? `Undo: ${h.undo[h.undo.length - 1].label} (Ctrl+Z)` : 'Undo (Ctrl+Z)';
  r.title = h && h.redo.length ? `Redo: ${h.redo[h.redo.length - 1].label} (Ctrl+Y)` : 'Redo (Ctrl+Y)';
  const n = changedRooms().length, sv = opt('saveBkgBtn');
  sv.disabled = !n; sv.textContent = n ? `Save LBA_BKG.HQR · ${n} room${n > 1 ? 's' : ''} changed` : 'Save LBA_BKG.HQR';
  const panel = document.getElementById('blockPanel');
  panel.hidden = !room || (roomEdit.tool !== 'place' && roomEdit.tool !== 'pick');
  if (!panel.hidden) buildBlockPanel();
  isoCanvas.style.cursor = roomEdit.tool === 'inspect' ? '' : roomEdit.tool === 'actors' || roomEdit.tool === 'zones' ? 'pointer' : 'crosshair';
  if (typeof sceneEdit !== 'undefined') { updateActorPanel(); updateZonePanel(); }
}
// what the active tool would do, drawn over the room: a ghost of the block, or the cells to erase or pick
function paintEditOverlay() {
  const h = roomEdit.hover, R = isoView.render; if (!h || roomEdit.tool === 'inspect' || !R || !isoView.base) return;
  const [x0, y0] = R.box, s = isoView.scale;
  const P = (gx, L, gz) => [isoView.tx + (24 * (gx - gz) + ISO_OX - x0 + 24) * s, isoView.ty + (12 * (gz + gx) - 15 * L + ISO_OY - y0) * s];
  const box = (ax, ay, az, bx, by, bz, colour) => {   // cells [ax, bx) × [ay, by) × [az, bz): top face at level by − 1, floor at ay − 1
    const t = by - 1, f = ay - 1;
    const v = [P(ax, t, az), P(bx, t, az), P(bx, t, bz), P(ax, t, bz), P(ax, f, az), P(bx, f, az), P(bx, f, bz), P(ax, f, bz)];
    isoCtx.strokeStyle = colour; isoCtx.lineWidth = 1.5; isoCtx.beginPath();
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) { isoCtx.moveTo(...v[i]); isoCtx.lineTo(...v[j]); }
    isoCtx.stroke();
  };
  const g = isoView.base, lib = roomLibrary(state.bkg, g.style);
  const tool = roomEdit.tool === 'place' && h.alt ? 'pick' : roomEdit.tool;
  if (tool === 'place' && h.place) {
    const { x, y, z } = h.place, blk = roomEdit.block >= 0 ? lib.blocks[roomEdit.block] : null;
    const pic = blk ? blockPicture(roomEdit.block) : { cv: ghostCanvas, ax: 0, ay: 0 };
    if (pic.cv) {
      isoCtx.globalAlpha = 0.75; isoCtx.imageSmoothingEnabled = s < 1;
      isoCtx.drawImage(pic.cv, isoView.tx + (24 * (x - z) + ISO_OX - x0 - pic.ax) * s, isoView.ty + (12 * (x + z) - 15 * y + ISO_OY - y0 - pic.ay) * s, pic.cv.width * s, pic.cv.height * s);
      isoCtx.globalAlpha = 1;
    }
    box(x, y, z, x + (blk ? blk.dx : 1), y + (blk ? blk.dy : 1), z + (blk ? blk.dz : 1), '#7dff8a');
  } else if (h.cell !== undefined && (tool === 'erase' || tool === 'pick')) {
    const cells = tool === 'erase' && roomEdit.wholeBlock && !h.shift ? blockInstance(g, lib, h.cell) : [h.cell];
    let a = [64, 64, 64], b = [-1, -1, -1];
    for (const c of cells) { const q = cellXYZ(c); a = [Math.min(a[0], q.x), Math.min(a[1], q.y), Math.min(a[2], q.z)]; b = [Math.max(b[0], q.x), Math.max(b[1], q.y), Math.max(b[2], q.z)]; }
    box(a[0], a[1], a[2], b[0] + 1, b[1] + 1, b[2] + 1, tool === 'erase' ? '#ff6a6a' : '#6fd3ff');
  }
}
const ghostCanvas = ghostPicture();

