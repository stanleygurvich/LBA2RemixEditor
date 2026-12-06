import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- a room redrawn (an actor dragged): only what changed ---
# 1. the bricks' cells per pixel (who): actors mark their pixels as theirs (for picking); put back only where they were,
#    not the whole picture (the bricks' palette indices are never changed after they are drawn: no copy of them kept)
P.one("""const profMark = k => { const t = performance.now(); roomProf[k] = Math.round((roomProf[k] || 0) + t - roomProfT); roomProfT = t; };""",
      """const profMark = k => { const t = performance.now(); roomProf[k] = Math.round((roomProf[k] || 0) + t - roomProfT); roomProfT = t; };
// where the actors were drawn at the last redraw (boxes in the picture: x0, y0, x1, y1): their pixels and their marks in who
let roomTouched = [];""")
P.one("""  const grid = isoView.room = scene0 ? { ...base, cells: roomCells(bkg, base, scene0) } : base;
  // the bricks' picture: drawn again only when the room's shape changed (a change of light reuses it, as it was drawn)
  const geoKey = roomGeoKey(grid); let r;
  if (roomGeo && roomGeo.key === geoKey) {
    r = roomGeo.r; const [bx0, by0, bx1, by1] = r.box, bw = bx1 - bx0;
    for (let y = by0; y < by1; y++) { const a = y * ISO_W + bx0, b = (y - by0) * bw; r.idx.set(roomGeo.idx0.subarray(b, b + bw), a); r.who.set(roomGeo.who0.subarray(b, b + bw), a); }
  } else {
    r = renderRoom(bkg, grid, isoView.maxY, { invisible: opt('optInvisible').checked });
    const [bx0, by0, bx1, by1] = r.box, bw = bx1 - bx0, bh = by1 - by0, idx0 = new Uint8Array(bw * bh), who0 = new Int32Array(bw * bh);
    for (let y = by0; y < by1; y++) { const a = y * ISO_W + bx0, b = (y - by0) * bw; idx0.set(r.idx.subarray(a, a + bw), b); who0.set(r.who.subarray(a, a + bw), b); }
    roomGeo = { key: geoKey, r, idx0, who0 };
  }""", """  const grid = isoView.room = scene0 ? { ...base, cells: roomCells(bkg, base, scene0) } : base;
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
  }""")
# 2. the canvas and its pixels kept from redraw to redraw (same size); the room's own colours (no light of its own: as the
#    game draws it) coloured again only where actors were drawn last time, and only that put on the canvas
P.one("""  const [x0, y0, x1, y1] = r.box, w = x1 - x0, h = y1 - y0;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(w, h);
  const lit = roomLight.active && roomLight.lit && roomLight.lit.w === w ? roomLight.lit : null;   // lamps: their colour, and their light past the drawn colour
  const rc = roomRecolorFor(grid, pal), RP = rc ? new Uint8Array(w * h) : null;   // recoloured blocks: their colours
  roomLight.recolPid = RP; roomLight.recolLuts = rc ? rc.luts : null;
  const Dd = img.data, HI = lit && roomLight.hiRGB, IN = lit ? roomLight.inTex.image.data : null, TN = roomLight.tone.image.data, OUT = roomLight.active && roomLight.outW === w ? roomLight.out : null;
  const cap = lit ? lit.cap : 12, K = lit ? lit.k : 0, tintK = lit ? lit.tint : 0, cols = lit ? lit.cols : null, ACT = roomLight.active && roomLight.act && roomLight.act.w === w ? roomLight.act : null;
  const swing = lit ? roomLight.lamps.map(q => 0.125 * Math.min(4, lampFlick(q) * 8)) : [];   // how far each lamp's light wavers (its share × this)
  let FP = swing.some(v => v > 0) ? new Int32Array(65536) : null, fn = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y + y0) * ISO_W + x + x0, i = y * w + x, o = i * 4;""", """  const [x0, y0, x1, y1] = r.box, w = x1 - x0, h = y1 - y0;
  // the picture's canvas and pixels: kept from the last redraw when it is the same size (dragging redraws it many times a second)
  let keep = isoView.keep;
  if (!keep || keep.cv.width !== w || keep.cv.height !== h) { const c0 = document.createElement('canvas'); c0.width = w; c0.height = h; const x2 = c0.getContext('2d'); isoView.keep = keep = { cv: c0, ctx: x2, img: x2.createImageData(w, h), key: null, rp: null }; }
  const { cv, ctx, img } = keep;
  const lit = roomLight.active && roomLight.lit && roomLight.lit.w === w ? roomLight.lit : null;   // lamps: their colour, and their light past the drawn colour
  const rc = roomRecolorFor(grid, pal);   // recoloured blocks: their colours
  const Dd = img.data, HI = lit && roomLight.hiRGB, IN = lit ? roomLight.inTex.image.data : null, TN = roomLight.tone.image.data, OUT = roomLight.active && roomLight.outW === w ? roomLight.out : null;
  // the room's own colours, without a light of its own (as the game draws it), are what they were while nothing they come
  // from changed: then only where actors were drawn last time are they coloured again (an actor dragged across a big room:
  // a few small patches, not millions of pixels)
  const baseKey = OUT ? null : `${geoKey}|${picId(pal)}|${rc ? rc.luts.map(picId).join() + ':' + rc.of.join() : ''}`, rects = baseKey && keep.key === baseKey ? prev : null;
  const RP = rc ? (rects && keep.rp && keep.rp.length === w * h ? keep.rp : new Uint8Array(w * h)) : null;
  roomLight.recolPid = RP; roomLight.recolLuts = rc ? rc.luts : null;
  const cap = lit ? lit.cap : 12, K = lit ? lit.k : 0, tintK = lit ? lit.tint : 0, cols = lit ? lit.cols : null, ACT = roomLight.active && roomLight.act && roomLight.act.w === w ? roomLight.act : null;
  const swing = lit ? roomLight.lamps.map(q => 0.125 * Math.min(4, lampFlick(q) * 8)) : [];   // how far each lamp's light wavers (its share × this)
  let FP = swing.some(v => v > 0) ? new Int32Array(65536) : null, fn = 0;
  const colour = (xa, ya, xb, yb) => { for (let y = ya; y < yb; y++) { Dd.fill(0, (y * w + xa) * 4, (y * w + xb) * 4); if (RP) RP.fill(0, y * w + xa, y * w + xb); for (let x = xa; x < xb; x++) {
    const k = (y + y0) * ISO_W + x + x0, i = y * w + x, o = i * 4;""")
P.one("""    Dd[o] = R > 255 ? 255 : R; Dd[o + 1] = G > 255 ? 255 : G; Dd[o + 2] = B > 255 ? 255 : B; Dd[o + 3] = 255;
  }
  profMark('colours');""", """    Dd[o] = R > 255 ? 255 : R; Dd[o + 1] = G > 255 ? 255 : G; Dd[o + 2] = B > 255 ? 255 : B; Dd[o + 3] = 255;
  } } };
  if (rects) for (const q of rects) colour(q[0], q[1], q[2], q[3]); else colour(0, 0, w, h);
  keep.key = baseKey; keep.rp = RP;
  profMark('colours');""")
P.one("""  roomGlowBuild(r, img.data); profMark('overlays');
  ctx.putImageData(img, 0, 0);""", """  roomGlowBuild(r, img.data); profMark('overlays');
  if (rects) { for (const q of rects.concat(roomTouched)) if (q[2] > q[0] && q[3] > q[1]) ctx.putImageData(img, 0, 0, q[0], q[1], q[2] - q[0], q[3] - q[1]); }   // (where actors were and are)
  else ctx.putImageData(img, 0, 0);""")
# 3. each actor's pixels: the box it drew in kept (for the next redraw); its picture put down without a call per pixel, the
#    bricks' cover asked once per cell (a table, not a map), its light worked out once per row
P.one("""  const put = (k, o, sx, sy, getRGBA, cover, lightFn, preLit) => {   // one actor's pixels onto the picture, under bricks in front (lit by the room's light)
    const xm = Math.floor(o.x / 512), ym = Math.floor(o.y / 256), zm = Math.floor(o.z / 512);
    const cov0 = cover || (cell => bricksCover(g, lib, cell, xm, ym, zm)), seen = new Map();   // (asked once per cell: an actor's pixels share a few cells)
    cover = cell => { let v = seen.get(cell); if (v === undefined) { v = cov0(cell); seen.set(cell, v); } return v; };
    getRGBA((X, Y, cr, cg, cb, a) => {
      const ix = sx + X - bx, iy = sy + Y - by; if (ix < 0 || iy < 0 || ix >= w || iy >= h) return;
      const gk = (iy + by) * ISO_W + ix + bx, cell = r.who[gk], ii = iy * w + ix;""", """  const CM = roomCoverMemo;
  const put = (k, o, sx, sy, getRGBA, cover, lightFn, preLit) => {   // one actor's pixels onto the picture, under bricks in front (lit by the room's light)
    const xm = Math.floor(o.x / 512), ym = Math.floor(o.y / 256), zm = Math.floor(o.z / 512);
    const cov0 = cover || (cell => bricksCover(g, lib, cell, xm, ym, zm)), gen = CM.gen = (CM.gen + 1) | 0 || 1, CG = CM.g, CV = CM.v;   // (asked once per cell: an actor's pixels share a few cells)
    cover = cell => { if (CG[cell] !== gen) { CG[cell] = gen; CV[cell] = cov0(cell) ? 1 : 0; } return CV[cell] === 1; };
    let ax0 = w, ay0 = h, ax1 = -1, ay1 = -1;
    getRGBA((X, Y, cr, cg, cb, a) => {
      const ix = sx + X - bx, iy = sy + Y - by; if (ix < 0 || iy < 0 || ix >= w || iy >= h) return;
      if (ix < ax0) ax0 = ix; if (ix > ax1) ax1 = ix; if (iy < ay0) ay0 = iy; if (iy > ay1) ay1 = iy;
      const gk = (iy + by) * ISO_W + ix + bx, cell = r.who[gk], ii = iy * w + ix;""")
P.one("""      rgba[q] = cr + rgba[q] * inv; rgba[q + 1] = cg + rgba[q + 1] * inv; rgba[q + 2] = cb + rgba[q + 2] * inv; rgba[q + 3] = 255;
      if (a > 128) r.who[gk] = -2 - k;
    });
  };""", """      rgba[q] = cr + rgba[q] * inv; rgba[q + 1] = cg + rgba[q + 1] * inv; rgba[q + 2] = cb + rgba[q + 2] * inv; rgba[q + 3] = 255;
      if (a > 128) r.who[gk] = -2 - k;
    });
    if (ax1 >= 0) roomTouched.push([ax0, ay0, ax1 + 1, ay1 + 1]);
  };
  // a 3D actor's picture (as read back: rows bottom up), the same as put with its pixels one by one
  const putPic = (k, o, sx, sy, buf, ww, hh, lightFn) => {
    const xm = Math.floor(o.x / 512), ym = Math.floor(o.y / 256), zm = Math.floor(o.z / 512), gen = CM.gen = (CM.gen + 1) | 0 || 1, CG = CM.g, CV = CM.v, W = r.who, GH = r.ghost;
    const lm = lightFn ? new Float32Array(hh * 3) : null, fr = lightFn && lightFn.lamp >= 0 ? new Array(hh) : null;   // its light by row (it changes only up the body)
    if (lm) for (let j = 0; j < hh; j++) { const m = lightFn(0, j); lm[j * 3] = m[0]; lm[j * 3 + 1] = m[1]; lm[j * 3 + 2] = m[2]; if (fr) fr[j] = [lightFn.lamp, lightFn.frac(j)]; }
    const i0 = Math.max(0, bx - sx), i1 = Math.min(ww, bx + w - sx), j0 = Math.max(0, by - sy), j1 = Math.min(hh, by + h - sy);
    let ax0 = w, ay0 = h, ax1 = -1, ay1 = -1;
    for (let j = j0; j < j1; j++) {
      const iy = sy + j - by, row = (hh - 1 - j) * ww;
      for (let i = i0; i < i1; i++) {
        const s = (row + i) * 4, a = buf[s + 3]; if (!a) continue;
        const ix = sx + i - bx;
        if (ix < ax0) ax0 = ix; if (ix > ax1) ax1 = ix; if (iy < ay0) ay0 = iy; if (iy > ay1) ay1 = iy;
        const gk = (iy + by) * ISO_W + ix + bx, cell = W[gk], ii = iy * w + ix;
        if (AL && AL.m[ii] && AL.k[ii] !== k && rank[AL.k[ii]] > rank[k]) continue;   // a sprite object stands in front
        if (cell >= 0 && !(GH && GH[gk])) { if (CG[cell] !== gen) { CG[cell] = gen; CV[cell] = bricksCover(g, lib, cell, xm, ym, zm) ? 1 : 0; } if (CV[cell] === 1) continue; }
        let cr = buf[s], cg = buf[s + 1], cb = buf[s + 2];
        const q = ii * 4, inv = 1 - a / 255;
        if (lm) { const t = j * 3; cr = Math.min(a, cr * lm[t]); cg = Math.min(a, cg * lm[t + 1]); cb = Math.min(a, cb * lm[t + 2]); }
        amask[ii] = 1;
        if (fr && a >= 250) flk.set(q, fr[j]); else if (flk.size) flk.delete(q);
        rgba[q] = cr + rgba[q] * inv; rgba[q + 1] = cg + rgba[q + 1] * inv; rgba[q + 2] = cb + rgba[q + 2] * inv; rgba[q + 3] = 255;
        if (a > 128) W[gk] = -2 - k;
      }
    }
    if (ax1 >= 0) roomTouched.push([ax0, ay0, ax1 + 1, ay1 + 1]);
  };""")
P.one("""    if (kept && kept.sig === psig) {   // as last drawn
      const buf = kept.buf;
      put(k, o, x0, y0, f => { for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) { const q = ((hh - 1 - j) * ww + i) * 4; if (buf[q + 3]) f(i, j, buf[q], buf[q + 1], buf[q + 2], buf[q + 3]); } }, undefined, lightFn);
      drawn++; continue;
    }""", """    if (kept && kept.sig === psig) {   // as last drawn
      putPic(k, o, x0, y0, kept.buf, ww, hh, lightFn);
      drawn++; continue;
    }""")
P.one("""    roomActorPics.map.set(pkey, { sig: psig, buf });
    put(k, o, x0, y0, f => { for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) { const q = ((hh - 1 - j) * ww + i) * 4; if (buf[q + 3]) f(i, j, buf[q], buf[q + 1], buf[q + 2], buf[q + 3]); } }, undefined, lightFn);
    drawn++;""", """    roomActorPics.map.set(pkey, { sig: psig, buf });
    putPic(k, o, x0, y0, buf, ww, hh, lightFn);
    drawn++;""")
P.one("""const roomActorPics = { sc: null, map: new Map(), ids: new WeakMap(), n: 0 };""",
      """const roomActorPics = { sc: null, map: new Map(), ids: new WeakMap(), n: 0 };
const roomCoverMemo = { g: new Int32Array(CUBE_X * CUBE_Y * CUBE_Z), v: new Uint8Array(CUBE_X * CUBE_Y * CUBE_Z), gen: 0 };   // a brick's cover over the actor being drawn, by cell""")
P.save()
