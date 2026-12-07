import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- parts of the room's picture onto its canvas each as a small copy: putImageData with a part of a big picture took about
#     0.4 ms however small the part (a drag puts back 60 of them: 21-28 ms, more than the whole picture at 9 ms); a small copy
#     each, 2 ms for all 60. The whole picture when the parts are most of it ---
P.one("""function fitRoom() {""", """function putParts(ctx, img, rects) {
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
function fitRoom() {""")
P.one("""  if (putR) { for (const q of putR.concat(roomTouched)) if (q[2] > q[0] && q[3] > q[1]) ctx.putImageData(img, 0, 0, q[0], q[1], q[2] - q[0], q[3] - q[1]); }   // (where actors were and are, and the light worked out again)""",
      """  if (putR) putParts(ctx, img, putR.concat(roomTouched));   // (where actors were and are, and the light worked out again)""")
P.one("""    A.ctx.putImageData(A.img, 0, 0, A.box[0], A.box[1], A.box[2] - A.box[0], A.box[3] - A.box[1]);""", """    putParts(A.ctx, A.img, [A.box]);""")
P.one("""  F.ctx.putImageData(F.img, 0, 0, F.box[0], F.box[1], F.box[2] - F.box[0], F.box[3] - F.box[1]);""", """  putParts(F.ctx, F.img, [F.box]);""")

# --- the sprite objects' layer kept from one redraw to the next (the same size: only what was drawn last time cleared): six
#     picture-sized arrays, some 70 MB in a big room, were made anew at every redraw ---
P.one("""    if (!A) A = { m: new Uint8Array(w * h), idx: new Uint8Array(w * h), cell: new Int32Array(w * h), bk: new Uint8Array(w * h * 4), blk: new Uint8Array(w * h), k: new Int16Array(w * h).fill(-1) };""",
      """    if (!A) {
      A = roomActorLayer.bufs;
      if (!A || A.bw !== w || A.bh !== h) A = roomActorLayer.bufs = { bw: w, bh: h, m: new Uint8Array(w * h), idx: new Uint8Array(w * h), cell: new Int32Array(w * h), bk: new Uint8Array(w * h * 4), blk: new Uint8Array(w * h), k: new Int16Array(w * h).fill(-1), touched: [] };
      else { for (const q of A.touched) { A.m[q] = 0; A.idx[q] = 0; A.cell[q] = 0; A.blk[q] = 0; A.k[q] = -1; A.bk.fill(0, q * 4, q * 4 + 4); } A.touched.length = 0; }
    }""")
P.one("""      A.m[q] = 1; A.idx[q] = spr.px[t0]; A.cell[q] = (cz * 64 + cx) * CUBE_Y + cy; A.blk[q] = blkId; A.k[q] = k;""",
      """      if (!A.m[q]) A.touched.push(q);
      A.m[q] = 1; A.idx[q] = spr.px[t0]; A.cell[q] = (cz * 64 + cx) * CUBE_Y + cy; A.blk[q] = blkId; A.k[q] = k;""")
P.save()
