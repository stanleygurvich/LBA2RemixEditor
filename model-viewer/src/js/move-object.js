/* --- moving an object --- */
// the object at a cell: its block, and the furniture-like blocks stacked on it or under it (not floors or walls)
function roomObjectCells(g, cell) {
  const lib = roomLibrary(state.bkg, g.style), forbidden = state.bkg.H.forbidden + 1, C = g.cells;
  const thingAt = c => { const b = C[c * 2]; if (!b) return false; const blk = lib.blocks[b - 1], e = blk && blk.bricks[C[c * 2 + 1]]; return !!(e && e.brick && e.brick !== forbidden && brickIsThing(state.bkg, e.brick, e.shape)); };
  const out = new Set(blockInstance(g, lib, cell)), todo = [...out];
  while (todo.length && out.size < 64) {
    const c = todo.pop(), { x, y, z } = cellXYZ(c);
    for (const dy of [-1, 1]) {
      const yy = y + dy; if (yy < 0 || yy >= CUBE_Y) continue;
      const n = cellIndex(x, yy, z); if (out.has(n) || !C[n * 2]) continue;
      if (!thingAt(n) && !(thingAt(c) && C[n * 2] === C[c * 2])) continue;   // furniture stacked on furniture (a floor under it stays)
      for (const m of blockInstance(g, lib, n)) if (!out.has(m)) { out.add(m); todo.push(m); }
    }
  }
  return [...out];
}
let roomMove = null;
function roomMoveStart(g, cell) {
  const cells = roomObjectCells(g, cell), C = g.cells;
  roomMove = { g, cells: cells.map(c => ({ c, ...cellXYZ(c), b: C[c * 2], p: C[c * 2 + 1] })), off: [0, 0, 0], touched: new Map() };
  for (const q of roomMove.cells) roomMove.touched.set(q.c, [q.b, q.p]);
  const blocks = new Set(roomMove.cells.map(q => q.b - 1));
  roomMovePanel(true);
  status(`Moving ${blocks.size > 1 ? `${blocks.size} blocks` : `block ${[...blocks][0]}`} (${cells.length} cell${cells.length > 1 ? 's' : ''}): arrow keys across the floor, Page Up/Down up and down, Enter to place it, Esc to leave it where it was.`);
  paintIso();
}
// the grid as it was, then the object at its offset; false when something is in the way
function roomMoveTo(off) {
  const m = roomMove; if (!m) return false; const C = m.g.cells, own = new Set(m.cells.map(q => q.c)), dest = [];
  for (const q of m.cells) {
    const x = q.x + off[0], y = q.y + off[1], z = q.z + off[2];
    if (x < 0 || z < 0 || x >= 64 || z >= 64 || y < 0 || y >= CUBE_Y) return false;
    const c = cellIndex(x, y, z), orig = m.touched.has(c) ? m.touched.get(c) : [C[c * 2], C[c * 2 + 1]];
    if (!own.has(c) && (orig[0] || orig[1])) return false;   // something is there
    dest.push([c, q.b, q.p]);
  }
  for (const [c, [b, p]] of m.touched) { C[c * 2] = b; C[c * 2 + 1] = p; }   // back as it was
  for (const q of m.cells) { C[q.c * 2] = 0; C[q.c * 2 + 1] = 0; }
  for (const [c, b, p] of dest) { if (!m.touched.has(c)) m.touched.set(c, [C[c * 2], C[c * 2 + 1]]); C[c * 2] = b; C[c * 2 + 1] = p; }
  m.off = off.slice(); drawRoom(false); return true;
}
// a moved lamp's own settings: to its new place (or back)
function roomLampsRekey(pairs, back) {
  if (!pairs || !pairs.length) return;
  const moves = pairs.map(([a, b]) => back ? [b, a] : [a, b]).filter(([a]) => roomLamps.has(a)), vals = moves.map(([a]) => roomLamps.get(a));
  for (const [a] of moves) roomLamps.delete(a);
  moves.forEach(([, b], i) => roomLamps.set(b, vals[i]));
  for (const [a, b] of moves) if (roomLampSel === a) roomLampSel = b;
  saveRoomLamps();
}
function roomMoveStep(dx, dy, dz) {
  const m = roomMove; if (!m) return;
  const off = [m.off[0] + dx, m.off[1] + dy, m.off[2] + dz];
  if (!roomMoveTo(off)) status('Something is in the way there (or it would leave the room).');
  else status(`Moved ${off[0]}, ${off[1]}, ${off[2]} cells (x, up, z). Enter places it, Esc leaves it where it was.`);
}
function roomMoveEnd(keep) {
  const m = roomMove; if (!m) return; roomMove = null; roomMovePanel(false);
  const C = m.g.cells, final = [...m.touched.keys()].map(c => [c, C[c * 2], C[c * 2 + 1]]);
  for (const [c, [b, p]] of m.touched) { C[c * 2] = b; C[c * 2 + 1] = p; }   // as it was, so the move is one step Undo takes back
  const [dx, dy, dz] = m.off;
  if (!keep || (!dx && !dy && !dz)) { drawRoom(false); status('The object stays where it was.'); return; }
  // a lamp's own settings (and a lamp's light spot) go with it
  const n = m.g.n, rekey = [];
  for (const q of m.cells) { const k = `${n}:${q.x},${q.y},${q.z}`; if (roomLamps.has(k)) rekey.push([k, `${n}:${q.x + dx},${q.y + dy},${q.z + dz}`]); }
  roomLampsRekey(rekey, false);
  if (applyEdit(final, `object moved ${dx}, ${dy}, ${dz} cells (${m.cells.length} cells)`) && rekey.length) { const h = roomHistory(n); h.undo[h.undo.length - 1].rekey = rekey; }
}
// its cells, outlined where they are going
function paintRoomMove() {
  const m = roomMove; if (!m || !isoView.render) return;
  const [x0, y0] = isoView.render.box, s = isoView.scale;
  const P = (gx, gy, gz) => [isoView.tx + (24 * (gx - gz) + ISO_OX - x0 + 24) * s, isoView.ty + (12 * (gz + gx) - 15 * gy + ISO_OY - y0) * s];
  isoCtx.save(); isoCtx.strokeStyle = '#3fc6b4'; isoCtx.lineWidth = 1.5; isoCtx.setLineDash([4, 3]);
  for (const q of m.cells) {
    const x = q.x + m.off[0], y = q.y + m.off[1], z = q.z + m.off[2];
    isoCtx.beginPath();
    for (const gy of [y + 1, y]) { const v = [P(x, gy, z), P(x + 1, gy, z), P(x + 1, gy, z + 1), P(x, gy, z + 1)]; v.forEach((p2, i) => (i ? isoCtx.lineTo(...p2) : isoCtx.moveTo(...p2))); isoCtx.closePath(); }
    isoCtx.stroke();
  }
  isoCtx.restore();
}
function roomMovePanel(on) {
  let el = opt('movePanel');
  if (!el && on) {
    el = document.createElement('div'); el.id = 'movePanel';
    el.style.cssText = 'position:fixed;z-index:31;right:16px;top:70px;background:rgba(28,31,37,.98);border:1px solid var(--line);border-top:3px solid var(--acc-obj);border-radius:8px;padding:8px 10px;font-size:12px;display:flex;flex-direction:column;gap:6px;box-shadow:0 8px 24px rgba(0,0,0,.45)';
    el.innerHTML = '<b>Move object<span class="scope-chip">this one</span></b>'
      + '<div style="display:grid;grid-template-columns:repeat(3,34px);gap:4px;justify-content:center">'
      + '<span></span><button data-mv="0,0,-1" title="Away to the right (z −1): ↑">↗</button><span></span>'
      + '<button data-mv="-1,0,0" title="Away to the left (x −1): ←">↖</button><span></span><button data-mv="1,0,0" title="Toward you on the right (x +1): →">↘</button>'
      + '<span></span><button data-mv="0,0,1" title="Toward you on the left (z +1): ↓">↙</button><span></span></div>'
      + '<div style="display:flex;gap:4px;justify-content:center"><button data-mv="0,1,0" title="Up a level: Page Up">Up</button><button data-mv="0,-1,0" title="Down a level: Page Down">Down</button></div>'
      + '<div style="display:flex;gap:4px"><button id="mvCancel" title="Leave it where it was (Esc)">Cancel</button><span style="flex:1"></span><button id="mvDone" title="Place it here (Enter): one step Undo takes back">Place</button></div>';
    document.body.appendChild(el);
    el.addEventListener('click', e => { const b = e.target.closest('[data-mv]'); if (b) { const [dx, dy, dz] = b.dataset.mv.split(',').map(Number); roomMoveStep(dx, dy, dz); } });
    opt('mvCancel').addEventListener('click', () => roomMoveEnd(false)); opt('mvDone').addEventListener('click', () => roomMoveEnd(true));
    el.addEventListener('pointerdown', e => e.stopPropagation());
  }
  if (el) el.style.display = on ? 'flex' : 'none';
}
window.addEventListener('keydown', e => {
  if (!roomMove || state.mode !== 'room' || /INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName)) return;
  const k = e.key, mv = { ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], ArrowUp: [0, 0, -1], ArrowDown: [0, 0, 1], PageUp: [0, 1, 0], PageDown: [0, -1, 0] }[k];
  if (mv) roomMoveStep(...mv); else if (k === 'Enter') roomMoveEnd(true); else if (k === 'Escape') roomMoveEnd(false); else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);
let roomFlickLast = 0;
const FLK_STEPS = [0.5, 0.625, 0.75, 0.875, 1.125, 1.25, 1.375, 1.5];   // the lamps' share, from half to one and a half
const BAYER16 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
// the pixels a lamp reaches (not under an actor), each with its lamp and its nine colours
function roomFlickBuild(r, img, ctx, pal, pre) {
  const { V, VE, F, w, h } = roomLight.flkRaw, [x0, y0] = r.box, D = img.data, E = roomLight.lit ? roomLight.lit.E : null, pos = [], vals = [], evals = [];
  const LT = roomLight.lit, IN = roomLight.inTex.image.data, TN = roomLight.tone.image.data, lamp = [], tints = [], pids = [], RPD = roomLight.recolPid;
  let bx0 = w, by0 = h, bx1 = -1, by1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y + y0) * ISO_W + x + x0; if (r.who[k] < 0 || (r.ghost && r.ghost[k])) continue;
    const i = y * w + x, o = i * 4; if (F[o + 2] < 1 || F[o] + F[o + 1] < 1) continue;   // no lamp light here
    if (pre && (D[o] !== pre[o] || D[o + 1] !== pre[o + 1] || D[o + 2] !== pre[o + 2])) continue;   // an actor drawn over it
    let moves = false; const N = r.idx[k], E0 = E ? E[i] : 0;
    for (let q = 0; q < 8 && !moves; q++) moves = V[i * 8 + q] !== N || VE[i * 8 + q] !== E0;
    if (!moves && LT) {   // the same colour at every step: only its tint can move; leave it when that's too faint to see
      const t0 = TN[IN[o]] / 255, share = (F[o] + F[o + 1] / 255) / 255 * 4; if (LT.k * (0.35 + 2.6 * t0 * (1 - t0)) * share / 12 * LT.tint * 0.5 < 0.012) continue;
    }
    pos.push(i); lamp.push(F[o + 2] - 1); pids.push(RPD ? RPD[i] : 0);
    { const t0 = TN[IN[o]] / 255, share = (F[o] + F[o + 1] / 255) / 255 * 4; tints.push(LT ? Math.min(1, LT.k * (0.35 + 2.6 * t0 * (1 - t0)) * share / 12) * LT.tint : 0); }
    for (let q = 0; q < 4; q++) { vals.push(V[i * 8 + q]); evals.push(VE[i * 8 + q]); }
    vals.push(r.idx[k]); evals.push(E ? E[i] : 0);
    for (let q = 4; q < 8; q++) { vals.push(V[i * 8 + q]); evals.push(VE[i * 8 + q]); }
    if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
  }
  if (pos.length) roomLight.flk = { pos: Int32Array.from(pos), lamp: Uint8Array.from(lamp), tint: Float32Array.from(tints), v: Uint8Array.from(vals), e: Uint8Array.from(evals), pid: Uint8Array.from(pids), luts: roomLight.recolLuts, img, ctx, pal, w, box: [bx0, by0, bx1 + 1, by1 + 1] };
}
// a pixel in a lamp's light: the palette's colour, tinted toward the lamp's colour by the lamp's share of its light, and
// brightened past the drawn colour (what the palette can't do evenly) in the lamp's colour. s: the lamp's share, scaled (flicker)
function lampLitRGB(D, o, pal, c3, i, s, eB) {
  const lt = roomLight.lit, F = lt && lt.F; let R = pal[c3], G = pal[c3 + 1], B = pal[c3 + 2];
  const li = F ? F[i * 4 + 2] - 1 : -1, col = li >= 0 ? lt.cols[li] : null;
  if (col) {
    const IN = roomLight.inTex.image.data, TN = roomLight.tone.image.data, t0 = TN[IN[i * 4]] / 255, wt = 0.35 + 2.6 * t0 * (1 - t0);
    const share = (F[i * 4] + F[i * 4 + 1] / 255) / 255 * 4 * s, t = Math.min(1, lt.k * wt * share / 12) * lt.tint, over = eB / 382.5;
    R *= (1 - t + t * col[0]) * (1 + over * col[0]); G *= (1 - t + t * col[1]) * (1 + over * col[1]); B *= (1 - t + t * col[2]) * (1 + over * col[2]);
  } else if (eB) { const f = 1 + eB / 382.5; R *= f; G *= f; B *= f; }
  D[o] = R > 255 ? 255 : R; D[o + 1] = G > 255 ? 255 : G; D[o + 2] = B > 255 ? 255 : B;
}
// this moment's flicker: each lamp's step (-4 ... 4), and the pixels it reaches in that step's colours
function roomFlickPaint(t) {
  if (!roomLight.lamps) return;
  const lv = roomLight.lamps.map(q => { const fk = lampFlick(q); return fk > 0 ? Math.max(-4, Math.min(4, flickAt(flickSeed(q[3]), t) * fk * 8)) : 0; });
  const A = roomLight.actorFlk;
  if (A) {   // the actors: their lamps' share of their light, scaled as the lamp flickers
    const D = A.img.data;
    for (let n = 0, N = A.q.length; n < N; n++) { const k = 1 + A.frac[n] * 0.125 * (lv[A.lamp[n]] || 0), q = A.q[n], r = A.rgb[n * 3] * k, g = A.rgb[n * 3 + 1] * k, b = A.rgb[n * 3 + 2] * k; D[q] = r > 255 ? 255 : r; D[q + 1] = g > 255 ? 255 : g; D[q + 2] = b > 255 ? 255 : b; }
    A.ctx.putImageData(A.img, 0, 0, A.box[0], A.box[1], A.box[2] - A.box[0], A.box[3] - A.box[1]);
  }
  const F = roomLight.flk; if (!F || !roomLight.lit) return;
  const D = F.img.data, cols = roomLight.lit.cols, W = F.w, dith = !!enhU.uDither.value, pat = enhU.uDitherPat.value, dpx = enhU.uDitherPx.value || 1, cap = F.cap, CL = F.clut, tintK = roomLight.lit.tint, HI = F.hi;
  const POS = F.pos, LA = F.lamp, C0 = F.c0, LB = F.Lb, DL = F.dL, TR = F.tr, PID = F.pid, T0 = performance.now();
  const step = F.step || 1; F.phase = ((F.phase || 0) + 1) % step;   // a big room: a share of its pixels each frame, in turn
  for (let n = F.phase, N = POS.length; n < N; n += step) {
    const i = POS[n], li = LA[n], s = 1 + 0.125 * (lv[li] || 0), Ls = LB[n] + DL[n] * (s - 1), Lc = Ls < 0 ? 0 : Ls > cap ? cap : Ls;
    let thr = 0.5;
    if (dith) thr = pat === 1 ? ((Lc - Math.floor(Lc)) * F.dx[n] + F.dro[n]) % 1 : F.db[n];
    let line = Math.floor(Lc + thr); if (line > 15) line = 15;
    const c3 = CL[line * 256 + C0[n]] * 3, P = F.luts && PID[n] ? F.luts[PID[n]] : F.pal, col = cols[li], tt = TR[n] * s, t = (tt < 1 ? tt : 1) * tintK, over = Ls > cap ? (Ls - cap) / 12 : 0, o = i * 4;
    let R = P[c3] * (1 - t + t * col[0]) * (1 + over * col[0]), G = P[c3 + 1] * (1 - t + t * col[1]) * (1 + over * col[1]), B = P[c3 + 2] * (1 - t + t * col[2]) * (1 + over * col[2]);
    if (HI) { R += HI[i * 3]; G += HI[i * 3 + 1]; B += HI[i * 3 + 2]; }
    D[o] = R > 255 ? 255 : R; D[o + 1] = G > 255 ? 255 : G; D[o + 2] = B > 255 ? 255 : B;
  }
  const took = performance.now() - T0; if (took > 6 && step < 4) F.step = step + 1; else if (took < 2 && step > 1) F.step = step - 1;
  F.ctx.putImageData(F.img, 0, 0, F.box[0], F.box[1], F.box[2] - F.box[0], F.box[3] - F.box[1]);
}
// flicker turned on where it was off everywhere: the room's steps are worked out
function roomFlickNeed() { if (state.mode === 'room' && !roomLight.flk) relightRoomSoon(); }
(function roomFlickTick(now) {
  requestAnimationFrame(roomFlickTick);
  if (state.mode !== 'room' || !lightCfg.on || !roomLight.active || roomView.see || !roomLight.lamps || !roomLight.lamps.length || lampPow() <= 0.001 || now - roomFlickLast < 33) return;
  if (!roomLight.lamps.some(q => lampFlick(q) > 0)) return;
  roomFlickLast = now; roomFlickPaint(now / 1000); paintIso();
})(0);

let roomRelightQueued = false;
function relightRoomSoon() {
  if (state.mode !== 'room' || !isoView.base || roomRelightQueued) return;
  roomRelightQueued = true;
  requestAnimationFrame(() => { roomRelightQueued = false; if (state.mode === 'room') drawRoom(false); });
}
