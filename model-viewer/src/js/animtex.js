/* ==========================================================================
   Animated textures (SOURCES/ANIMTEX.CPP, PLASMA.CPP, FIRE.CPP). The page on
   disk marks each effect box with texel 1 plus parameters; the game clears the
   box and redraws it every 20 ms. Plasma here is a bilinear stand-in for
   Do_Plasma (random control points, so no two runs match anyway); fire is a
   straight port of Do_Fire.
   ========================================================================== */
const texAnim = { effects: [], acc: 0, last: 0 };
function initTexAnim() {
  texAnim.effects = [];
  if (!state.page) { state.livePage = null; return; }
  const pg = state.livePage = state.page.slice(0, 65536);
  const at = i => (i >= 0 && i < 65536 ? pg[i] : 0);
  for (let x = 0; x < 65536 && texAnim.effects.length < 12; x++) {
    if (pg[x] !== 1) continue;
    const type = at(x + 1 + 512);
    let p = x + 1 + 256, x1 = x & 255, x2 = x1;
    while (at(p++) === 0) { x2++; if (x2 === 256) break; }
    const width = 2 + x2 - x1;
    if (width & (width - 1)) break;                       // engine stops scanning on a bad size
    if (type === 0) {
      const cols = []; for (let c = x + 1 + 768; at(c) !== 1 && cols.length < 256; c++) cols.push(at(c));
      const n = at(x + 2 + 512) || 4, speed = at(x + 3 + 512) || 5;
      const pts = [];
      for (let k = 0; k < n * n; k++) {
        const s = speed * 512 + Math.floor(Math.random() * speed * 512);
        pts.push({ v: Math.floor(Math.random() * Math.max(cols.length - 1, 1) * 256), s: Math.random() < 0.5 ? -s : s, acc: 500 });
      }
      texAnim.effects.push({ type, at: x, width, n, cols, pts });
    } else if (type === 1) {
      const cols = new Uint8Array(32); for (let c = 0; c < 16; c++) cols[16 + c] = at(x + 1 + 768 + c);
      texAnim.effects.push({ type, at: x, width, w1: new Uint8Array(32 * 36), w2: new Uint8Array(32 * 36), cols });
    }
    for (let r = 0; r < width; r++) for (let c = 0; c < width; c++) if (x + r * 256 + c < 65536) pg[x + r * 256 + c] = 0;
  }
  stepTexAnim(20);
}
function stepTexAnim(dt) {
  const pg = state.livePage;
  for (const e of texAnim.effects) {
    if (e.type === 0) {
      const nc = Math.max(e.cols.length, 1) << 8;
      for (const p of e.pts) {
        p.acc += p.s * dt; const q = Math.trunc(p.acc / 1000); p.acc -= q * 1000;
        if (!q) continue;
        let v = p.v + q;
        if (v <= 0) { v = 0; p.s = -p.s; } else if (v >= nc) { v = nc - 1; p.s = -p.s; }
        p.v = v;
      }
      const n = e.n, cell = e.width / n;
      for (let y = 0; y < e.width; y++) for (let x = 0; x < e.width; x++) {
        const gx = x / cell, gy = y / cell, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
        const P = (i, j) => e.pts[(j % n) * n + (i % n)].v;
        const v = (P(ix, iy) * (1 - fx) + P(ix + 1, iy) * fx) * (1 - fy) + (P(ix, iy + 1) * (1 - fx) + P(ix + 1, iy + 1) * fx) * fy;
        const o = e.at + y * 256 + x; if (o < 65536) pg[o] = e.cols[Math.min(v >> 8, e.cols.length - 1)] || 0;
      }
    } else doFire(e, pg);
  }
}
let fireSeed = 1876351;
function doFire(e, pg) {
  const w1 = e.w1, w2 = e.w2;
  for (let weight = 64, r = 32 * 34; weight > 0; --weight) {
    const sh = (fireSeed >>> 8) & 31;
    const value = sh ? ((fireSeed << sh) | (fireSeed >>> (32 - sh))) >>> 0 : fireSeed;
    const low = Math.imul(value & 0xffff, weight) & 0xffff;
    fireSeed = (fireSeed + 5137827) >>> 0;
    w1[r++] = low & 0x80;
  }
  let src = 32, dst = 32;
  for (let y = 34; y > 0; --y) {
    let col = 0;
    for (let x = 32; x > 0; --x) {
      let sum = 0;
      col -= 32; sum += w1[src + col] | 0; col += 64; sum += w1[src + col] | 0;
      col = (col - 1) & 31; sum += w1[src + col];
      col -= 32; sum += w1[src + col] | 0; col += 64; sum += w1[src + col] | 0;
      col = (col + 2) & 31; sum += w1[src + col];
      col -= 32; sum += w1[src + col] | 0; col += 64; sum += w1[src + col] | 0;
      let avg = ((sum >>> 3) | (sum << 13)) & 0xffff;
      if ((avg & 0x6000) === 0 && (avg & 0xff) !== 0) avg--;
      w2[dst++] = avg & 0xff;
      col &= 31;
    }
    src += 32;
  }
  w1.set(w2.subarray(32, 32 + 32 * 34));
  for (let y = 0, s = 0; y < 32; y++) for (let x = 0; x < 32; x++, s++) {
    const o = e.at + y * 256 + x; if (o < 65536) pg[o] = e.cols[Math.min(w1[s] >> 1, 31)];
  }
}
function tickTexAnim(now) {
  if (!texAnim.effects.length) return;
  const dt = now - (texAnim.last || now); texAnim.last = now;
  texAnim.acc += dt;
  if (texAnim.acc < 20) return;
  stepTexAnim(Math.min(texAnim.acc, 200)); texAnim.acc = 0;
  uploadPage();
  if (typeof drawPageView === 'function') drawPageView();
}

