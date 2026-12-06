/* --- Textures from another island (or the characters' page) copied into this island's object page. Each piece of
   texture a part's faces read goes where the same texels already are, or into room the island's models leave free; its
   colours are matched to this island's palette and the part's texture records (and UVs) point there. The copies are kept
   with the kits (in this browser) and go into the .ILE's object page when you save it. Faces that find no room are flat. --- */
kitStore.pages = kitStore.pages || {};   // island name → [{ x, y, w, h, data }]: blocks of its object page the builder filled
// an island's object page as the builder has it: the file's, with the blocks copied in
function pageNow(name) {
  const I = state.isles.get(name), e = I && I.ile && I.ile[2]; if (!e) return null;
  const d = hqrEntryData(e); if (!d || d.length < 65536) return null;
  const pg = d.slice();
  for (const b of kitStore.pages[name] || []) for (let y = 0; y < b.h; y++) pg.set(b.data.subarray(y * b.w, (y + 1) * b.w), (b.y + y) * 256 + b.x);
  return pg;
}
function applyPagePatches(isle) {
  const L = kitStore.pages && kitStore.pages[isle.name]; if (!L || !L.length) return;
  const d = isleTex.obj.image.data;
  for (const b of L) for (let y = 0; y < b.h; y++) d.set(b.data.subarray(y * b.w, (y + 1) * b.w), (b.y + y) * 256 + b.x);
  isleTex.obj.needsUpdate = true;
}
// an island's palette, read from RESS.HQR without showing the island
function isleXplPal(name) {
  const R = state.ress, k = isleRessSlots(name).xpl, x = R && R[k] && hqrEntryData(R[k]); if (!x || x.length < 812) return null;
  const off = new DataView(x.buffer, x.byteOffset, x.byteLength).getInt32(4, true);
  return off > 0 && off + 768 <= x.length ? x.slice(off, off + 768) : null;
}
// where a tray part's texels are: another island's object page, or the characters' page (BODY.HQR models)
function pageSource(name) {
  if (name === 'BODY') return state.page && state.page.length >= 65536 ? { page: state.page, pal: state.palette, word: "the characters' page" } : null;
  const page = pageNow(name); if (!page) return null;
  return { page, pal: isleXplPal(name) || state.palette, word: `${name}'s page` };
}
// one palette's colours as the nearest of another's (an index keeps itself when that is about as close: it keeps its
// shading ramp); 0 stays 0, the see-through texel of the "inc" faces, and nothing else becomes 0
const palMaps = new Map();
function palMap(src, dst) {
  const key = kitHash(src) + kitHash(dst); if (palMaps.has(key)) return palMaps.get(key);
  const m = new Uint8Array(256);
  for (let i = 1; i < 256; i++) {
    const r = src[i * 3], g = src[i * 3 + 1], b = src[i * 3 + 2];
    const d = j => { const dr = r - dst[j * 3], dg = g - dst[j * 3 + 1], db = b - dst[j * 3 + 2]; return 2 * dr * dr + 4 * dg * dg + 3 * db * db; };
    let best = i, bd = Infinity; for (let j = 1; j < 256; j++) { const x = d(j); if (x < bd) { bd = x; best = j; } }
    m[i] = d(i) <= bd + 300 ? i : best;
  }
  palMaps.set(key, m); return m;
}
// a model's textured faces: which record, and the texels each reads in its record's own space [u0, u1, v0, v1]
const isMask = m => (m & (m + 1)) === 0;
function texFaces(B) {
  const out = [];
  B.polys.forEach((q, i) => {
    const tw = TEX_WORD(q.type); if (tw < 0) return;
    const w = q.words, ti = w[tw], v = B.textures[ti]; if (v === undefined) return;
    const t = { off: v & 0xffff, mu: (v >>> 16) & 255, mv: v >>> 24 }, su = t.mu + 1, sv = t.mv + 1;
    const f = { i, ti, t, r: [0, t.mu, 0, t.mv], tu: 0, tv: 0, fullU: true, fullV: true };
    if (!(q.type & 0x4000)) {   // env faces make their UVs from the normals: the whole tile
      const n = (q.type & 0x8000) ? 4 : 3; let a = 255, b = 0, c = 255, d = 0;
      for (let k = 0; k < n; k++) { const u = w[6 + k * 2] >> 8, vv = w[7 + k * 2] >> 8; a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, vv); d = Math.max(d, vv); }
      if (isMask(t.mu) && Math.floor(a / su) === Math.floor(b / su)) { f.r[0] = a & t.mu; f.r[1] = b & t.mu; f.tu = Math.floor(a / su) * su; f.fullU = false; }
      if (isMask(t.mv) && Math.floor(c / sv) === Math.floor(d / sv)) { f.r[2] = c & t.mv; f.r[3] = d & t.mv; f.tv = Math.floor(c / sv) * sv; f.fullV = false; }
    }
    out.push(f);
  });
  return out;
}
// the texels of this island's object page something uses: its models, the kits' and the tray's models from here, and
// the blocks copied in before (those stay taken)
function pageUsed(isle) {
  const U = new Uint8Array(65536);
  const mark = bytes => { let B; try { B = bodyParts(bytes); } catch { return; } for (const f of texFaces(B)) for (let v = f.r[2]; v <= f.r[3]; v++) for (let u = f.r[0]; u <= f.r[1]; u++) U[(f.t.off + ((v << 8) | u)) & 65535] = 1; };
  if (isle.obl) for (let n = 0; n < isle.obl.length; n++) { const e = isle.obl[n]; if (e && !e.empty && !e.error) { try { mark(oblBytes(isle, n)); } catch { } } }
  const placed = new Set(kitPlaced(isle).map(p => p.kit));
  for (const k of kitStore.kits) if (k.isle === isle.name || placed.has(k.id)) for (const p of k.parts) if (p.own && kitStore.models.has(p.own)) mark(kitStore.models.get(p.own));
  for (const t of kitStore.tray || []) if (t.isle === isle.name && kitStore.models.has(t.own)) mark(kitStore.models.get(t.own));
  for (const b of kitStore.pages[isle.name] || []) for (let y = 0; y < b.h; y++) U.fill(1, (b.y + y) * 256 + b.x, (b.y + y) * 256 + b.x + b.w);
  return U;
}
function freeRect(U, w, h) {
  if (w > 256 || h > 256) return null;
  const S = new Int32Array(257 * 257);
  for (let y = 0; y < 256; y++) { let row = 0; for (let x = 0; x < 256; x++) { row += U[y * 256 + x]; S[(y + 1) * 257 + x + 1] = S[y * 257 + x + 1] + row; } }
  for (let y = 0; y + h <= 256; y++) for (let x = 0; x + w <= 256; x++)
    if (!(S[(y + h) * 257 + x + w] - S[y * 257 + x + w] - S[(y + h) * 257 + x] + S[y * 257 + x])) return [x, y];
  return null;
}
// a model from another page, made to read this island's page. commit: the blocks it takes are kept (placing it for
// real); otherwise they are only shown (the part following the mouse). Returns the new model and what it took.
function copyTextures(bytes, from, isle, commit) {
  const src = pageSource(from), dst = isle && isle.parsed ? pageNow(isle.name) : null; if (!src || !dst) return null;
  const B = bodyParts(bytes), F = texFaces(B);
  if (!F.length) return { bytes, texels: 0, reused: 0, flat: 0, blocks: 0, src: src.word };
  const map = palMap(src.pal, isle.colours && isle.colours.pal ? isle.colours.pal : state.palette), U = pageUsed(isle), shown = isleTex.obj.image.data;
  // each record's faces, gathered into blocks: two faces' texels share a block when that takes no more room than two
  const byRec = new Map(); for (const f of F) { let a = byRec.get(f.ti); if (!a) byRec.set(f.ti, a = []); a.push({ r: f.r.slice(), faces: [f] }); }
  const area = r => (r[1] - r[0] + 1) * (r[3] - r[2] + 1);
  const blocks = [];
  for (const [, cl] of byRec) {
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < cl.length && !changed; i++) for (let j = i + 1; j < cl.length; j++) {
        const a = cl[i].r, b = cl[j].r, u = [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3])];
        if (area(u) > area(a) + area(b)) continue;
        cl[i].r = u; cl[i].faces.push(...cl[j].faces); cl.splice(j, 1); changed = true; break;
      }
    }
    for (const c of cl) blocks.push({ t: c.faces[0].t, r: c.r, faces: c.faces, env: c.faces.some(f => B.polys[f.i].type & 0x4000) });
  }
  blocks.sort((a, b) => area(b.r) - area(a.r));
  const words = new Map(), tex = [], wordIdx = w => { w >>>= 0; if (!words.has(w)) { words.set(w, tex.length); tex.push(w); } return words.get(w); };
  const polys = B.polys.map(q => ({ type: q.type, words: q.words.slice(), blk: q.blk })), took = [];
  let texels = 0, reused = 0, flat = 0, smaller = 0;
  const allUsed = (X, Y, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!U[(Y + y) * 256 + X + x]) return false; return true; };
  for (const b of blocks) {
    const [u0, u1, v0, v1] = b.r, w0 = u1 - u0 + 1, h0 = v1 - v0 + 1, full = [u0 === 0 && u1 === b.t.mu, v0 === 0 && v1 === b.t.mv], base = new Uint8Array(w0 * h0);
    for (let y = 0; y < h0; y++) for (let x = 0; x < w0; x++) base[y * w0 + x] = map[src.page[(b.t.off + (((v0 + y) << 8) | (u0 + x))) & 65535]];
    // at its size, or (no room) at half or a quarter: every 2×2 or 4×4 texels as the one most of them are
    let X = -1, Y = -1, same = false, found = false, sc = 0, w = w0, h = h0, data = base, mu = b.t.mu, mv = b.t.mv;
    for (sc = 0; sc <= 2 && X < 0; sc++) {
      const f = 1 << sc;
      if (sc && (b.env || (full[0] && (b.t.mu + 1) % f) || (full[1] && (b.t.mv + 1) % f))) break;   // env faces make their UVs from the normals
      w = Math.ceil(w0 / f); h = Math.ceil(h0 / f); mu = full[0] ? ((b.t.mu + 1) >> sc) - 1 : b.t.mu; mv = full[1] ? ((b.t.mv + 1) >> sc) - 1 : b.t.mv;
      if (sc) {
        data = new Uint8Array(w * h); const cnt = new Uint16Array(256);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          let best = base[(y * f) * w0 + x * f], bn = 0; const seen = [];
          for (let yy = y * f; yy < Math.min(h0, y * f + f); yy++) for (let xx = x * f; xx < Math.min(w0, x * f + f); xx++) { const c = base[yy * w0 + xx]; if (!cnt[c]) seen.push(c); if (++cnt[c] > bn) { bn = cnt[c]; best = c; } }
          for (const c of seen) cnt[c] = 0; data[y * w + x] = best;
        }
      }
      const at = (X, Y) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (dst[(Y + y) * 256 + X + x] !== data[y * w + x]) return false; return true; };
      const o0 = (b.t.off + ((v0 << 8) | u0)) & 65535, ox = o0 & 255, oy = o0 >> 8;
      if (!sc && ox + w <= 256 && oy + h <= 256 && at(ox, oy)) { X = ox; Y = oy; same = true; }   // where it was: islands share much of their page
      if (X < 0) for (let i = 0; i < 65536 && X < 0; i++) { if (dst[i] !== data[0]) continue; const x = i & 255, y = i >> 8; if (x + w <= 256 && y + h <= 256 && at(x, y)) { X = x; Y = y; } }
      found = X >= 0;
      if (!found) { const p = freeRect(U, w, h); if (p) [X, Y] = p; }
      if (X >= 0) break;
    }
    if (X < 0) { for (const f of b.faces) { polys[f.i].flat = true; flat++; } continue; }
    if (sc) smaller += b.faces.length;
    if (!found) {   // new room: its texels written in
      for (let y = 0; y < h; y++) { dst.set(data.subarray(y * w, (y + 1) * w), (Y + y) * 256 + X); shown.set(data.subarray(y * w, (y + 1) * w), (Y + y) * 256 + X); }
      texels += w * h; took.push({ x: X, y: Y, w, h, data });
    } else { reused++; if (!allUsed(X, Y, w, h)) took.push({ x: X, y: Y, w, h, data }); }   // texels already there, in room nothing used: taken too
    for (let y = 0; y < h; y++) U.fill(1, (Y + y) * 256 + X, (Y + y) * 256 + X + w);
    const f = 1 << sc;
    for (const fc of b.faces) {
      const q = polys[fc.i], tw = TEX_WORD(q.type);
      if (same) { q.words[tw] = wordIdx((b.t.mv << 24) | (b.t.mu << 16) | b.t.off); continue; }
      // the block starts at its record's (0, 0): the face's UVs move back by where it started (and shrink with it), the record points at it
      if (!(q.type & 0x4000)) {
        const n = (q.type & 0x8000) ? 4 : 3, du = full[0] ? 0 : (fc.tu + u0) * 256, dv = full[1] ? 0 : (fc.tv + v0) * 256;
        for (let k = 0; k < n; k++) { q.words[6 + k * 2] = Math.floor((q.words[6 + k * 2] - du) / f); q.words[7 + k * 2] = Math.floor((q.words[7 + k * 2] - dv) / f); }
      }
      q.words[tw] = wordIdx((mv << 24) | (mu << 16) | ((Y << 8) | X));
    }
  }
  const out = polys.map(q => {
    if (!q.flat) return { type: q.type, words: q.words, blk: q.blk };
    const w = q.words, quad = !!(q.type & 0x8000);   // no room: a flat face of its own colour
    return { type: (quad ? 0x8000 : 0) | 1, words: quad ? [w[0], w[1], w[2], w[3], w[4], w[5]] : [w[0], w[1], w[2], 0, w[4], w[5]], blk: 'flat' + q.blk };
  });
  const res = encodeBody({ ...B, polys: out, textures: Uint32Array.from(tex) }); parseBody(res);
  if (took.length) isleTex.obj.needsUpdate = true;
  if (commit && took.length) { const L = kitStore.pages[isle.name] || (kitStore.pages[isle.name] = []); L.push(...took); kitSave(); }
  return { bytes: res, texels, reused, flat, smaller, blocks: blocks.length, src: src.word };
}

// a bar: two points and one line between them (the game's line piece, as the sign bars)
function barBody(d, colour, like) {
  const pts = Int16Array.from([0, 0, 0, 0, Math.round(d.x), Math.round(d.y), Math.round(d.z), 0]);
  const bb = [Math.min(0, d.x), Math.max(0, d.x), Math.min(0, d.y), Math.max(0, d.y), Math.min(0, d.z), Math.max(0, d.z)].map(Math.round);
  const out = encodeBody({ info: 16, bbox: bb, groups: Uint16Array.from([like, 0, 2, 2]), points: pts, normals: new Int16Array(8), normFaces: new Int16Array(0),
    polys: [], lines: Uint16Array.from([0, colour, 0, 1]), spheres: new Uint16Array(0), textures: new Uint32Array(0) });
  parseBody(out); return out;
}
// lines and spheres of a model, drawn as faces lit like the model's (the sun, shade, lamps, the night's grading): lines as
// thin six-sided rods (their round sides give the light-to-dark gradient), spheres as balls. Each takes its colour's own
// 16-shade ramp and is brightest, in full light, at the line's own colour (the normal's length caps it, as for the game's
// faces). The game draws them flat; we don't have to.
function extraMeshes(bm, pal) {
  if (bm.extras === undefined) bm.extras = buildExtras(bm.body);
  const ex = bm.extras; if (!ex) return [];
  if (bm.extraGeo === undefined) bm.extraGeo = extraGeometry(ex);
  if (!bm.extraGeo) return [];
  const m = new THREE.Mesh(bm.extraGeo, isleObjMat[0]); m.userData.extra = true; void pal; return [m];
}
function extraGeometry(ex) {
  const pos = [], nor = [], col = [];
  const add = (p, n, c) => { const top = Math.max(c & 15, 2) / 15 * 16384; pos.push(p.x, p.y, p.z); nor.push(n.x * top, n.y * top, n.z * top); col.push(c & 0xf0); };
  const SEG = 6, R = 14;
  for (const l of ex.lines) {
    const a = new THREE.Vector3(...l.a), b = new THREE.Vector3(...l.b), d = b.clone().sub(a); if (d.length() < 1) continue;
    const z = d.normalize(), x = (Math.abs(z.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).cross(z).normalize(), y = z.clone().cross(x);
    for (let i = 0; i < SEG; i++) {
      const t0 = i / SEG * Math.PI * 2, t1 = (i + 1) / SEG * Math.PI * 2;
      const n0 = x.clone().multiplyScalar(Math.cos(t0)).addScaledVector(y, Math.sin(t0)), n1 = x.clone().multiplyScalar(Math.cos(t1)).addScaledVector(y, Math.sin(t1));
      const p00 = a.clone().addScaledVector(n0, R), p01 = b.clone().addScaledVector(n0, R), p10 = a.clone().addScaledVector(n1, R), p11 = b.clone().addScaledVector(n1, R);
      add(p00, n0, l.color); add(p10, n1, l.color); add(p11, n1, l.color);
      add(p00, n0, l.color); add(p11, n1, l.color); add(p01, n0, l.color);
    }
  }
  if (ex.spheres.length) {
    const sg = new THREE.SphereGeometry(1, 12, 8).toNonIndexed(), sp = sg.attributes.position.array;
    for (const q of ex.spheres) {
      const c = new THREE.Vector3(...q.at), r = Math.max(q.r, 1);
      for (let i = 0; i < sp.length; i += 3) { const n = new THREE.Vector3(sp[i], sp[i + 1], sp[i + 2]); add(c.clone().addScaledVector(n, r), n, q.color); }
    }
    sg.dispose();
  }
  if (!pos.length) return null;
  const N = pos.length / 3, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aUV', new THREE.Float32BufferAttribute(new Float32Array(N * 2), 2));
  g.setAttribute('aTex', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 1));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(new Float32Array(N).fill(1), 1));   // lit in its colour's ramp
  g.setAttribute('aGroup', new THREE.Float32BufferAttribute(new Float32Array(N), 1));
  g.setAttribute('aFlags', new THREE.Float32BufferAttribute(new Float32Array(N), 1));
  g.setAttribute('aEnvN', new THREE.Float32BufferAttribute(nor, 3));
  g.userData = { extra: true };
  return g;
}
// a part's turn: its own (any axis) or its Y turn
function partQuat(p) { return p.q ? new THREE.Quaternion(p.q[0], p.q[1], p.q[2], p.q[3]) : new THREE.Quaternion().setFromRotationMatrix(betaMatrix(p.beta || 0)); }
const partMat = p => new THREE.Matrix4().makeRotationFromQuaternion(partQuat(p));
const tilted = p => { if (!p.q) return false; const e = new THREE.Euler().setFromQuaternion(partQuat(p), 'YXZ'); return Math.abs(e.x) > 1e-3 || Math.abs(e.z) > 1e-3; };

/* the tray */
function trayAdd(bytes, name, isleName, info) {
  const own = kitKeepModel(bytes), t = { id: kitUid(), name, own, isle: isleName, faces: info.faces, lines: info.lines, textured: !!info.textured, ...(info.emits && info.emits.length ? { emits: info.emits } : {}), ...(info.boxes && info.boxes.length ? { boxes: info.boxes } : {}) };
  kitStore.tray.unshift(t); if (kitStore.tray.length > 120) kitStore.tray.length = 120;
  kitSave(); renderTray(); return t;
}
function copyToTray(bytes, sel, name, isleName, pose) {
  let r; try { r = extractBody(bytes, sel, true, pose); } catch (err) { status(`Couldn't copy it: ${err.message}.`, true); return null; }
  const t = trayAdd(r.bytes, name, isleName, r);
  status(`Copied to the builder's tray: ${name} (${r.faces} face${r.faces === 1 ? '' : 's'}${r.lines ? `, ${r.lines} line${r.lines === 1 ? '' : 's'}` : ''}). Click it in the tray (Objects panel, Kitbash tab, under Your kitbash), then click where it goes.`);
  return t;
}
const trayThumbs = new Map();
// a part's picture now if it is made, else a blank one, and it is made soon: one at a time, when its picture is on screen
// (the tray, the build menu, the kits list), so a load or a hidden tray never waits for them
const TRAY_BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const trayQ = { want: new Map(), t: 0 };
function trayThumb(t) {
  if (!state.isleShown || state.mode !== 'isle') return '';
  const u = trayThumbs.get(t.own); if (u !== undefined) return u;
  trayQ.want.set(t.own, t); trayQPump(30); return TRAY_BLANK;
}
function trayQPump(ms) { if (!trayQ.t && trayQ.want.size) trayQ.t = setTimeout(trayQStep, ms); }
function trayQStep() {
  trayQ.t = 0; if (!state.isleShown || state.mode !== 'isle') { trayQPump(800); return; }
  const imgs = [...document.querySelectorAll('img[data-thumb]')];
  let made = false, waiting = false;
  for (const [own, t] of trayQ.want) {
    const mine = imgs.filter(i => i.dataset.thumb === own);
    if (!mine.length) { trayQ.want.delete(own); continue; }   // nothing shows it any more
    if (!mine.some(i => i.offsetParent !== null)) { waiting = true; continue; }   // on no open panel: later
    trayQ.want.delete(own); const url = trayThumbMake(t); for (const i of mine) i.src = url || TRAY_BLANK; made = true; break;
  }
  if (trayQ.want.size) trayQPump(made ? 16 : waiting ? 700 : 30);
}
function trayThumbMake(t) {
  if (trayThumbs.has(t.own)) return trayThumbs.get(t.own);
  let url = '';
  try {
    const b = kitStore.models.get(t.own), body = parseBody(b), S = 72, rt = mThumbs.rt || (mThumbs.rt = new THREE.WebGLRenderTarget(80, 80)), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 1, 400000);
    const foreign = state.isleShown && t.isle !== state.isleShown.name, from = foreign && t.textured ? pageSource(t.isle) : null;
    const shown = foreign && !from ? parseBody(flattenBody(b).bytes) : body;
    const g = new THREE.Group(); for (let k = 0; k < 2; k++) { const geo = buildGeometry(shown, k === 1); if (geo) g.add(new THREE.Mesh(geo, isleObjMat[k])); }
    for (const x of extraMeshes({ body: shown }, state.isleShown && state.isleShown.colours ? state.isleShown.colours.pal : state.palette)) g.add(x);
    const bx = shown.header.bbox, c = new THREE.Vector3((bx[0] + bx[1]) / 2, (bx[2] + bx[3]) / 2, (bx[4] + bx[5]) / 2), r = Math.max(Math.hypot(bx[1] - bx[0], bx[3] - bx[2], bx[5] - bx[4]) / 2, 50), dist = r / Math.sin(THREE.MathUtils.degToRad(15));
    cam.position.copy(c).addScaledVector(new THREE.Vector3(1, 0.8, 1.2).normalize(), dist); cam.near = Math.max(1, dist - r * 2); cam.far = dist + r * 2; cam.lookAt(c); cam.updateProjectionMatrix();
    const keep = { enh: enhU.uEnh.value, atmo: enhU.uAtmo.value, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), rt: renderer.getRenderTarget() };
    enhU.uEnh.value = 0; enhU.uAtmo.value = 0; renderer.setClearColor(new THREE.Color().setRGB(35 / 255, 39 / 255, 47 / 255, THREE.LinearSRGBColorSpace), 1);
    const W = 80, buf = new Uint8Array(W * W * 4), cv = document.createElement('canvas'); cv.width = cv.height = W; const cx = cv.getContext('2d'), img = cx.createImageData(W, W);
    const U = isleObjUniforms, kp = { page: U.uPage.value, pal: U.uPal.value, clut: U.uHasClut.value }; let tp = null, tl = null;
    if (from) {
      tp = new THREE.DataTexture(from.page.slice(0, 65536), 256, 256, THREE.RedFormat); tp.magFilter = tp.minFilter = THREE.NearestFilter; tp.unpackAlignment = 1; tp.needsUpdate = true;
      const pd = new Uint8Array(1024); for (let i = 0; i < 256; i++) { pd[i * 4] = from.pal[i * 3]; pd[i * 4 + 1] = from.pal[i * 3 + 1]; pd[i * 4 + 2] = from.pal[i * 3 + 2]; pd[i * 4 + 3] = 255; }
      tl = new THREE.DataTexture(pd, 256, 1, THREE.RGBAFormat); tl.magFilter = tl.minFilter = THREE.NearestFilter; tl.needsUpdate = true;
      U.uPage.value = tp; U.uPal.value = tl; U.uHasClut.value = 0;
    }
    try { sc.add(g); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, W, buf); }
    finally { renderer.setRenderTarget(keep.rt); renderer.setClearColor(keep.cc, keep.ca); enhU.uEnh.value = keep.enh; enhU.uAtmo.value = keep.atmo; U.uPage.value = kp.page; U.uPal.value = kp.pal; U.uHasClut.value = kp.clut; if (tp) tp.dispose(); if (tl) tl.dispose(); }
    for (let y = 0; y < W; y++) img.data.set(buf.subarray((W - 1 - y) * W * 4, (W - y) * W * 4), y * W * 4);
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    cx.putImageData(img, 0, 0); url = cv.toDataURL(); void S;
    g.traverse(o => { if (o.geometry && o.geometry !== unitSphere && !(o.geometry.userData && o.geometry.userData.extra)) o.geometry.dispose(); });
  } catch { url = ''; }
  trayThumbs.set(t.own, url); return url;
}
function renderTray() {
  const el = opt('trayGrid'); if (!el) return;
  const T = kitStore.tray; opt('trayCount').textContent = T.length ? `${T.length}` : '';
  el.innerHTML = T.map(t => `<div class="tr-cell${kitEdit.placingPart === t.id ? ' on' : ''}" data-id="${t.id}" title="${esc(t.name)} · ${t.faces} face${t.faces === 1 ? '' : 's'}${t.lines ? ` · ${t.lines} line${t.lines === 1 ? '' : 's'}` : ''} · from ${esc(t.isle)}${state.isleShown && t.isle !== state.isleShown.name && t.textured ? ` (its textures are copied into ${esc(state.isleShown.name)}'s page when you place it)` : ''}. Click, then click where it goes.">`
    + `<img src="${trayThumb(t)}" data-thumb="${esc(t.own)}" alt=""><span class="tr-n">${esc(t.name)}</span><span class="tr-x" data-del="${t.id}" title="Take it out of the tray">×</span></div>`).join('')
    || '<div class="muted" style="font-size:11px; padding:2px 0">Empty. Edit any model (right-click → Edit the model), pick pieces, then "Copy to builder".</div>';
}
opt('trayGrid').addEventListener('click', e => {
  const del = e.target.closest('[data-del]');
  if (del) { kitStore.tray = kitStore.tray.filter(t => t.id !== del.dataset.del); kitSave(); renderTray(); e.stopPropagation(); return; }
  const c = e.target.closest('.tr-cell'); if (!c) return;
  if (kitEdit.placingPart === c.dataset.id) { trayStopPlacing(); return; }
  trayStartPlacing(c.dataset.id);
});
// placing a tray part: it follows the mouse over the ground, objects and kits; a click puts it in the open kit (or a new
// kit made there); Shift keeps placing
function trayPartBytes(t, commit) {
  const b = kitStore.models.get(t.own); if (!b) return null;
  const isle = state.isleShown; trayPartBytes.last = null;
  if (!isle || t.isle === isle.name) return b;
  let r = null; try { r = copyTextures(b, t.isle, isle, !!commit); } catch (err) { console.warn('texture copy', err); r = null; }
  trayPartBytes.last = r;
  return r ? r.bytes : flattenBody(b).bytes;
}
function trayStartPlacing(id) {
  const isle = state.isleShown, t = kitStore.tray.find(x => x.id === id); if (!isle || !t) return;
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  if (objEdit && objEdit.on) exitObjEdit();
  trayStopPlacing(); kitStopPlacing(); isleEdit.adding = false; kitEdit.bar = null;
  const b = trayPartBytes(t); if (!b) return;
  const body = parseBody(b), g = new THREE.Group();
  for (let k = 0; k < 2; k++) { const geo = buildGeometry(body, k === 1); if (geo) g.add(new THREE.Mesh(geo, isleObjMat[k])); }
  for (const x of extraMeshes({ body }, isle.colours.pal)) g.add(x);
  g.visible = false; islandRoot.add(g); kitEdit.placingPart = id; kitEdit.partGhost = g;
  status(`Click where "${t.name}" goes${kitEdit.open ? ' in the open kit' : ' (a new kit starts there)'}. Shift+click keeps placing; Esc stops.`);
  renderTray();
}
function trayStopPlacing() {
  const g = kitEdit.partGhost; if (g) { if (g.parent) g.parent.remove(g); g.traverse(o => { if (o.geometry && o.geometry !== unitSphere && !(o.geometry.userData && o.geometry.userData.extra)) o.geometry.dispose(); }); }
  kitEdit.partGhost = null; kitEdit.placingCopy = null; if (kitEdit.placingPart) { kitEdit.placingPart = null; renderTray(); }
}
function surfacePoint() {
  const hit = raycaster.intersectObjects([isleLayers.kits, isleLayers.objects, isleLayers.terrain].filter(Boolean), true)[0], sea = hit ? null : placeHit(); if (!hit && !sea) return null;
  const p = (hit || sea).point.clone(); p.y = seaTop(p.y); if (moveCfg.grid) { p.x = Math.round(p.x / moveCfg.size) * moveCfg.size; p.z = Math.round(p.z / moveCfg.size) * moveCfg.size; }
  return { p, hit };
}
renderer.domElement.addEventListener('pointermove', e => {
  if (state.mode !== 'isle' || (!kitEdit.placingPart && !(kitEdit.bar && kitEdit.bar.a))) return;
  isleRay(e); const s = surfacePoint();
  if (kitEdit.placingPart && kitEdit.partGhost) { if (!s) { kitEdit.partGhost.visible = false; return; } kitEdit.partGhost.position.copy(s.p); if (kitEdit.placingPart !== 'copy') kitEdit.partGhost.quaternion.setFromRotationMatrix(betaMatrix(placeBeta())); kitEdit.partGhost.visible = true; }
  if (kitEdit.bar && kitEdit.bar.a && kitEdit.bar.line && s) { const arr = kitEdit.bar.line.geometry.attributes.position.array; arr[3] = s.p.x; arr[4] = s.p.y; arr[5] = s.p.z; kitEdit.bar.line.geometry.attributes.position.needsUpdate = true; }
});
function trayPlaceClick(e) {
  if (kitEdit.placingCopy) { copyPlaceClick(e); return; }   // a copy of an island object
  const isle = state.isleShown, t = kitStore.tray.find(x => x.id === kitEdit.placingPart); if (!t) { trayStopPlacing(); return; }
  const s = surfacePoint(); if (!s) return;
  if (!kitEdit.open) {   // no kit open: a new one, here
    let pl = null;
    kitStep('made a new kit', () => { const kit = newKit(isle); pl = { id: kitUid(), kit: kit.id, x: Math.round(s.p.x), y: Math.round(s.p.y), z: Math.round(s.p.z), beta: placeBeta() }; kitPlaced(isle).push(pl); });
    if (!pl) return; openKit(kitPlaced(isle).find(x => x.id === pl.id));
  }
  const b = trayPartBytes(t, true), tc = trayPartBytes.last, own = kitKeepModel(b), pl = kitEdit.open, v = kitToLocal(pl, s.p); let id = null;
  kitStep(`added "${t.name}" to the kit`, () => { const kit = kitById(pl.kit); id = kit.next++; kit.parts.push({ id, from: -1, own, name: t.name, x: Math.round(v.x), y: Math.round(v.y), z: Math.round(v.z), beta: mod4096(placeBeta() - (pl.beta || 0)), keep: null, ...(t.emits ? { emits: JSON.parse(JSON.stringify(t.emits)) } : {}), ...(t.boxes ? { boxes: JSON.parse(JSON.stringify(t.boxes)) } : {}) }); });   // (its boxes too: what you bump into)
  kitEdit.part = id; kitHelper(); updateIsleUi();
  if (t.isle !== isle.name && t.textured) {
    if (!tc) status(`Added "${t.name}". Its textures couldn't be read (${t.isle === 'BODY' ? 'open RESS.HQR' : `open ${t.isle}.ILE`}), so here its faces are flat colours.`, true);
    else if (tc.blocks) status(`Added "${t.name}" with its textures, copied from ${tc.src} into ${isle.name}'s object page (${tc.texels ? `${tc.texels} new texels` : 'nothing new'}${tc.reused ? `; ${tc.reused} piece${tc.reused === 1 ? ' was' : 's were'} already there` : ''}). They go into ${isle.name}.ILE when you save it.${tc.smaller ? ` ${tc.smaller} face${tc.smaller === 1 ? '' : 's'} got a smaller copy (the page is nearly full).` : ''}${tc.flat ? ` ${tc.flat} face${tc.flat === 1 ? '' : 's'} found no room in the page and ${tc.flat === 1 ? 'is a flat colour' : 'are flat colours'}.` : ''}`);
  }
  if (!e.shiftKey) trayStopPlacing();
}
// a bar: click where it starts, then where it ends (it takes the colour of what you start it on)
function barStart() {
  if (!kitEdit.open) { status('Open a kit first (or place a part from the tray: a kit starts there).', true); return; }
  trayStopPlacing(); kitEdit.bar = { a: null }; renderBarBtn();
  status('Bar: click where it starts (it takes the colour you click on), then where it ends. Esc stops.');
}
function barStop() { const b = kitEdit.bar; if (b && b.line) { if (b.line.parent) b.line.parent.remove(b.line); b.line.geometry.dispose(); } kitEdit.bar = null; renderBarBtn(); }
function renderBarBtn() { const b = opt('kpBar'); if (b) b.classList.toggle('on', !!kitEdit.bar); }
function barClick(e) {
  const isle = state.isleShown, s = surfacePoint(); if (!s) return;
  const B = kitEdit.bar;
  if (!B.a) {
    let col = 98; let o = s.hit.object; while (o && !(o.userData && (o.userData.decor || o.userData.part))) o = o.parent;
    const ac = s.hit.object.geometry && s.hit.object.geometry.attributes.aColor; if (ac && s.hit.faceIndex !== undefined && s.hit.faceIndex !== null) col = Math.round(ac.array[s.hit.faceIndex * 3]) & 255;
    B.a = s.p.clone(); B.col = col;
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([s.p.x, s.p.y, s.p.z, s.p.x, s.p.y, s.p.z], 3));
    B.line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffd060, depthTest: false })); B.line.renderOrder = 30; islandRoot.add(B.line);
    status(`Bar from here (colour ${col}): click where it ends.`); return;
  }
  const pl = kitEdit.open, a = kitToLocal(pl, B.a), b = kitToLocal(pl, s.p), d = b.clone().sub(a);
  if (d.length() < 16) { status('Click a little further away for the other end.', true); return; }
  let like = 0; const n0 = isle.obl && isle.obl.findIndex(x => x && !x.empty && !x.error); try { if (n0 >= 0) like = bodyParts(oblBytes(isle, n0)).groups[0]; } catch { }
  let bytes; try { bytes = barBody(d, B.col, like); } catch (err) { status(`Couldn't make the bar: ${err.message}`, true); barStop(); return; }
  const own = kitKeepModel(bytes); let id = null;
  kitStep('added a bar to the kit', () => { const kit = kitById(pl.kit); id = kit.next++; kit.parts.push({ id, from: -1, own, name: 'Bar', x: Math.round(a.x), y: Math.round(a.y), z: Math.round(a.z), beta: 0, keep: null }); });
  kitEdit.part = id; kitHelper(); updateIsleUi();
  const keepOn = e.shiftKey; barStop(); if (keepOn) { kitEdit.bar = { a: null }; renderBarBtn(); }
  status(`Added a bar, ${Math.round(d.length())} long, colour ${B.col}. In the game it is a line, a pixel wide.${keepOn ? ' Shift: the next bar.' : ''}`);
}

// the model editor: the picked pieces (or the whole model) to the tray
opt('meToTray').addEventListener('click', () => {
  const isle = state.isleShown, src = objEdit.src; if (!objEdit.on || !src || !isle) return;
  const lay = objEdit.layer, whole = !lay || (lay.items || []).some(x => x.kind === 'all');
  const name = `${src.kind === 'obl' ? `${isle.name.slice(0, 4)} ${src.n}` : src.title}${whole ? '' : ` ${lay.label.replace(/^Piece /, 'p').replace(/^Colour /, 'c')}`}`;
  copyToTray(src.bytes(), whole ? null : lay.sel, name, isle.name);
});
opt('kpBar').addEventListener('click', () => { if (kitEdit.bar) barStop(); else barStart(); });

