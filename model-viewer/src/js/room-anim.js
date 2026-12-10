/* --- 3D-sprite animations playing in rooms (ANIM_3DS actors: fans, wheels, lava, screens), as the game plays them ---
   OBJECT.CPP (Gestion des Animations 3DS): from the actor's start frame (its sprite) to the last frame of its animation
   (ANIM3DS list), at its fps, then from the start frame again (backwards when the last frame comes before the start).
   The room is drawn with the start frame, as before; the frames are put over that picture, nothing drawn again:
   - over the box all its frames cover: the picture as drawn (N) and who is on top at each pixel (an actor, or a brick cell);
     the bricks' cells there before any actor was drawn (roomGeo.who0) say what may stand in front of a frame;
   - where the start frame showed and a frame doesn't (a lava bubble gone, a smaller screen picture: most frames cover the
     start frame's outline whole), the picture beside it on the same row (or column) fills in;
   - a frame's pixels go where no brick in front covers them (the actor's cover rule, spriteCover) and no actor drawn in
     front of it is, each lit as the start frame was lit there (the drawn colour over the palette colour, read where the
     start frame is bright enough to say; by row, then the whole actor, elsewhere).
   Any redraw of the room puts N back first and starts it again. */
const roomAnim = { list: [], last: 0, on: true, timer: 0, t0: new Map() };   // t0: when each one started (room:actor), kept across redraws
try { roomAnim.on = localStorage.getItem('lba2.anim3dsPlay') !== '0'; } catch { }
// an animation's frames, from the start frame to the animation's last (OBJECT.CPP)
function anim3dsFrames(o) {
  const a = anim3dsOf(o); if (!a || !(a.fps > 0)) return null;
  const out = [], d = a.last >= a.from ? 1 : -1;
  for (let f = a.from; out.length < 200; f += d) { out.push(f); if (f === a.last) break; }
  return out.length > 1 ? { frames: out, fps: a.fps } : null;
}
// the picture as drawn again (before the room is drawn again: the next draw may keep parts of it)
function roomAnimRestore() {
  clearTimeout(roomAnim.timer);
  const keep = isoView.keep;
  for (const A of roomAnim.list) if (keep && keep.img === A.img) {
    const D = keep.img.data, W = keep.img.width;
    for (let y = 0; y < A.bh; y++) D.set(A.N.subarray(y * A.bw * 4, (y + 1) * A.bw * 4), ((A.by + y) * W + A.bx) * 4);
  }
  roomAnim.list = [];
}
// after the room was drawn: its animations, from the picture as drawn
function roomAnimAfterDraw() {
  roomAnim.list = []; clearTimeout(roomAnim.timer);
  const acts = isoView.actors && isoView.actors.anims;
  if (!roomAnim.on || !acts || !acts.length || roomView.see || state.mode !== 'room') return;
  if (sceneEdit.drag) { roomAnim.timer = setTimeout(roomAnimBuild, 300); return; }   // (when the dragging stops)
  roomAnimBuild();
}
function roomAnimBuild() {
  roomAnimRestore();
  if (state.mode !== 'room' || !isoView.render || !isoView.keep || !isoView.actors || roomView.see || !roomGeo) return;
  if (sceneEdit.drag) { roomAnim.timer = setTimeout(roomAnimBuild, 300); return; }
  const r = isoView.render, [x0, y0, x1, y1] = r.box, w = x1 - x0, h = y1 - y0, keep = isoView.keep, D = keep.img.data, who = r.who, W0 = roomGeo.who0, { pal } = interiorPalette();
  if (keep.img.width !== w || !W0 || W0.length !== w * h) return;
  for (const a of isoView.actors.anims || []) {
    const A = { ...a, an: anim3dsFrames(a.o) }; if (!A.an) continue;
    let bx0 = w, by0 = h, bx1 = 0, by1 = 0; A.fr = [];
    for (const f of A.an.frames) {   // each frame's place: its own offset and hot spot, as drawn
      const spr = anim3dsFrame(f); if (!spr) { A.fr.push(null); continue; }
      const sx = A.qx + spr.dx + spr.hx - x0, sy = A.qy + spr.dy + spr.hy - y0;
      A.fr.push({ spr, sx, sy, cover: spriteCover(A.o, spr, A.clipped), bare: 0 });
      bx0 = Math.min(bx0, sx); by0 = Math.min(by0, sy); bx1 = Math.max(bx1, sx + spr.w); by1 = Math.max(by1, sy + spr.h);
    }
    A.bx = Math.max(0, bx0); A.by = Math.max(0, by0); const bw = A.bw = Math.min(w, bx1) - A.bx, bh = A.bh = Math.min(h, by1) - A.by;
    if (!(bw > 0 && bh > 0) || !A.fr[0]) continue;
    const N = A.N = new Uint8ClampedArray(bw * bh * 4), Nw = A.Nwho = new Int32Array(bw * bh), Bw = A.Bwho = new Int32Array(bw * bh);
    for (let y = 0; y < bh; y++) {
      N.set(D.subarray(((A.by + y) * w + A.bx) * 4, ((A.by + y) * w + A.bx + bw) * 4), y * bw * 4);
      const g0 = (A.by + y + y0) * ISO_W + A.bx + x0; Nw.set(who.subarray(g0, g0 + bw), y * bw);
      Bw.set(W0.subarray((A.by + y) * w + A.bx, (A.by + y) * w + A.bx + bw), y * bw);
    }
    const me = -2 - A.k, B = A.B = new Uint8ClampedArray(N), mine = p => Nw[p] === me;
    { let n0 = 0; for (let p = 0; p < bw * bh; p++) if (mine(p)) n0++;   // how much of the start frame each frame leaves bare
      for (const F of A.fr) if (F && n0) { let cov = 0; for (let j = 0; j < F.spr.h; j++) for (let i = 0; i < F.spr.w; i++) { if (!F.spr.mask[j * F.spr.w + i]) continue; const lx = F.sx + i - A.bx, ly = F.sy + j - A.by; if (lx >= 0 && ly >= 0 && lx < bw && ly < bh && mine(ly * bw + lx)) cov++; } F.bare = 1 - cov / n0; } }
    // behind the start frame: filled from beside it (on its row, else its column)
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const p = y * bw + x; if (!mine(p)) continue;
      let l = x - 1; while (l >= 0 && mine(y * bw + l)) l--; let rr = x + 1; while (rr < bw && mine(y * bw + rr)) rr++;
      let pa = l >= 0 ? y * bw + l : -1, pb = rr < bw ? y * bw + rr : -1, t = pa >= 0 && pb >= 0 ? (x - l) / (rr - l) : 0;
      if (pa < 0 && pb < 0) { let u = y - 1; while (u >= 0 && mine(u * bw + x)) u--; let d = y + 1; while (d < bh && mine(d * bw + x)) d++; pa = u >= 0 ? u * bw + x : -1; pb = d < bh ? d * bw + x : -1; t = pa >= 0 && pb >= 0 ? (y - u) / (d - u) : 0; }
      if (pa < 0) { pa = pb; t = 0; } if (pa < 0) continue;
      if (pb < 0) pb = pa;
      for (let c = 0; c < 3; c++) B[p * 4 + c] = N[pa * 4 + c] * (1 - t) + N[pb * 4 + c] * t;
      B[p * 4 + 3] = 255;
    }
    // its light, as the start frame was lit: by pixel where it showed (bright enough to say), else by row, else as a whole
    const R = new Float32Array(bw * bh * 3), has = new Uint8Array(bw * bh), f0 = A.fr[0];
    let tr = 0, tg = 0, tb = 0, tn = 0;
    for (let j = 0; j < f0.spr.h; j++) for (let i = 0; i < f0.spr.w; i++) {
      const t = j * f0.spr.w + i; if (!f0.spr.mask[t]) continue;
      const lx = f0.sx + i - A.bx, ly = f0.sy + j - A.by; if (lx < 0 || ly < 0 || lx >= bw || ly >= bh) continue;
      const p = ly * bw + lx; if (!mine(p)) continue;
      const c = f0.spr.px[t] * 3, q = p * 4; if (0.299 * pal[c] + 0.587 * pal[c + 1] + 0.114 * pal[c + 2] < 48) continue;   // (too dark to read its light from)
      for (let ch = 0; ch < 3; ch++) R[p * 3 + ch] = Math.max(0.15, Math.min(2.5, N[q + ch] / Math.max(pal[c + ch], 24)));
      has[p] = 1; tr += R[p * 3]; tg += R[p * 3 + 1]; tb += R[p * 3 + 2]; tn++;
    }
    if (!tn) continue;   // (the start frame not seen at all: left as it is)
    const all = [tr / tn, tg / tn, tb / tn], idx = r.idx;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {   // elsewhere: as the bricks there are lit
      const p = y * bw + x; if (has[p] || mine(p) || !(Nw[p] >= 0)) continue;
      const c = idx[(A.by + y + y0) * ISO_W + A.bx + x + x0] * 3; if (0.299 * pal[c] + 0.587 * pal[c + 1] + 0.114 * pal[c + 2] < 48) continue;
      for (let ch = 0; ch < 3; ch++) R[p * 3 + ch] = Math.max(0.15, Math.min(2.5, N[p * 4 + ch] / Math.max(pal[c + ch], 24)));
      has[p] = 1;
    }
    for (let y = 0; y < bh; y++) {
      let sr = 0, sg = 0, sb = 0, n = 0; for (let x = 0; x < bw; x++) { const p = y * bw + x; if (has[p]) { sr += R[p * 3]; sg += R[p * 3 + 1]; sb += R[p * 3 + 2]; n++; } }
      const row = n ? [sr / n, sg / n, sb / n] : all;
      for (let x = 0; x < bw; x++) { const p = y * bw + x; if (!has[p]) { R[p * 3] = row[0]; R[p * 3 + 1] = row[1]; R[p * 3 + 2] = row[2]; } }
    }
    const tk = `${isoView.room.n}:${A.o.index}`; if (!roomAnim.t0.has(tk)) roomAnim.t0.set(tk, performance.now());
    A.R = R; A.pal = pal; A.out = new ImageData(bw, bh); A.cur = 0; A.t0 = roomAnim.t0.get(tk); A.ranks = isoView.actors.rank; A.img = keep.img;
    roomAnim.list.push(A);
    const n = Math.floor((performance.now() - A.t0) * A.an.fps / 1000) % A.an.frames.length; if (n) roomAnimPut(A, n);   // (its frame now)
  }
  if (roomAnim.list.length) requestAnimationFrame(roomAnimTick);
}
// one frame of an actor, over the picture as drawn
function roomAnimPut(A, n) {
  let F = A.fr[n]; if (!F) return;
  if (F.bare > 0.95) F = A.fr[0];   // (drawn wholly away from where it starts: its place in RESS 43 is not its own)
  const bw = A.bw, bh = A.bh, O = A.out.data, me = -2 - A.k, rk = A.ranks, myRank = rk ? rk[A.k] : 0, G = isoView.render.ghost, [x0, y0] = isoView.render.box;
  O.set(A.N);
  if (F !== A.fr[0]) {
  if (F.bare < 0.4) for (let p = 0; p < bw * bh; p++) if (A.Nwho[p] === me) { const q = p * 4; O[q] = A.B[q]; O[q + 1] = A.B[q + 1]; O[q + 2] = A.B[q + 2]; O[q + 3] = 255; }   // (the start frame gone)
  const S = F.spr, pal = A.pal, R = A.R;
  for (let j = 0; j < S.h; j++) for (let i = 0; i < S.w; i++) {
    const t = j * S.w + i; if (!S.mask[t]) continue;
    const lx = F.sx + i - A.bx, ly = F.sy + j - A.by; if (lx < 0 || ly < 0 || lx >= bw || ly >= bh) continue;
    const p = ly * bw + lx, nw = A.Nwho[p];
    if (nw <= -2 && nw !== me && rk && rk[-2 - nw] > myRank) continue;   // an actor in front of it
    const bc = A.Bwho[p];
    if (bc >= 0 && !(G && G[(ly + A.by + y0) * ISO_W + lx + A.bx + x0]) && F.cover(bc)) continue;   // a brick in front
    const c = S.px[t] * 3, q = p * 4;
    O[q] = Math.min(255, pal[c] * R[p * 3]); O[q + 1] = Math.min(255, pal[c + 1] * R[p * 3 + 1]); O[q + 2] = Math.min(255, pal[c + 2] * R[p * 3 + 2]); O[q + 3] = 255;
  }
  }   // (the start frame: as drawn)
  const keep = isoView.keep; if (!keep || keep.img !== A.img) return;
  const D = keep.img.data, W = keep.img.width;   // (in the picture's pixels too: what else puts parts of it back shows the frame)
  for (let y = 0; y < bh; y++) D.set(O.subarray(y * bw * 4, (y + 1) * bw * 4), ((A.by + y) * W + A.bx) * 4);
  keep.ctx.putImageData(A.out, A.bx, A.by);
  A.cur = n;
}
function roomAnimTick(now) {
  if (!roomAnim.list.length || !roomAnim.on || state.mode !== 'room' || roomView.see) return;   // (stops: started again after the next draw)
  requestAnimationFrame(roomAnimTick);
  if (document.hidden || sceneEdit.drag || now - roomAnim.last < 30) return;
  let any = false;
  for (const A of roomAnim.list) {
    const n = Math.floor((now - A.t0) * A.an.fps / 1000) % A.an.frames.length;
    if (n !== A.cur) { roomAnimPut(A, n); any = true; }
  }
  if (any) { roomAnim.last = now; paintIso(); }
}
opt('optAnim3ds').checked = roomAnim.on;
opt('optAnim3ds').addEventListener('change', e => {
  roomAnim.on = e.target.checked; try { localStorage.setItem('lba2.anim3dsPlay', roomAnim.on ? '1' : '0'); } catch { }
  if (state.mode === 'room' && isoView.base) drawRoom(false);
});
