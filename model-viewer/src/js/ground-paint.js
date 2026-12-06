/* --- Ground painting and light ---
   A ground triangle's word (T_HALF_POLY): Bank 0–3, TexFlag 4–5, PolyFlag 6–7, SampleStep (footstep
   sound) 8–11, CodeJeu 12–15, Sens 16 (the first half's picks the diagonal), Col 17 (can't walk there),
   IndexTex 19–31 into the section's TXD list of UV triples (6 × U16). A painted "look" copies both
   halves of a square: colour bank and modes, the diagonal, and the UVs, reusing an identical TXD entry
   or adding one after the list. Light: LUM's low 4 bits are what the game shades with (the high 4 are
   only read by commented-out code and are kept). Adeline's tool that baked them did not ship; relighting
   uses each section's sun (the third row of InitMatrixStd(AlphaLight, BetaLight)) on the slope and a
   per-section brightness curve fitted to that section's own baked light, which gets 67% of the shipped
   vertices exactly and 82% within one step. The rest is shadows and hand work it cannot redo. */
isleEdit.paint = { kind: 'auto', what: 'kind', look: null, code: 0, step: 0, blocked: 1, light: 'brighten', radius: 1, relightSculpt: true, hoverSec: null };
const LOOK_MASK = (0xff | (1 << 16) | (0x1fff << 19)) >>> 0;
// one field of a triangle's word
function paintWord(w, what, v) {
  if (what === 'code') return ((w & ~0xf000) | ((v & 15) << 12)) >>> 0;
  if (what === 'step') return ((w & ~0xf00) | ((v & 15) << 8)) >>> 0;
  if (what === 'blocked') return ((w & ~(1 << 17)) | ((v & 1) << 17)) >>> 0;
  return w >>> 0;
}
function lookWord(w, L, idx) { return ((w & ~LOOK_MASK) | (L.bank & 15) | ((L.tf & 3) << 4) | ((L.pf & 3) << 6) | ((L.sens & 1) << 16) | ((idx & 0x1fff) << 19)) >>> 0; }
// a UV triple's index in a section's TXD: the same one if it is there, else a new one after the list
function txdIndex(sec, uv) {
  const T = sec.txd, n = Math.floor(T.length / 6);
  for (let i = 0; i < n; i++) { let ok = true; for (let j = 0; j < 6; j++) if (T[i * 6 + j] !== uv[j]) { ok = false; break; } if (ok) return i; }
  const at = Math.ceil(T.length / 6);   // after any partial entry at the end
  if (at > 0x1fff) throw new Error(`section ${sec.cx},${sec.cz} has no room for another texture`);
  const nt = new Uint16Array((at + 1) * 6); nt.set(T); nt.set(uv.slice(0, 6), at * 6); sec.txd = nt; return at;
}
function squareLook(sec, x, z) {
  return [0, 1].map(h => {
    const w = sec.grd[(z * 64 + x) * 2 + h], t = (w >>> 19) * 6;
    return { bank: w & 15, tf: (w >>> 4) & 3, pf: (w >>> 6) & 3, sens: (w >>> 16) & 1, uv: Array.from({ length: 6 }, (_, j) => sec.txd[t + j] || 0),
      step: (w >>> 8) & 15, code: (w >>> 12) & 15, col: (w >>> 17) & 1 };
  });
}
function hitSquare(P, hit) {
  const wx = hit.point.x, wz = hit.point.z, sec = sectionAt(P, Math.floor(wx / SECTION), Math.floor(wz / SECTION)); if (!sec) return null;
  const x = Math.max(0, Math.min(63, Math.floor((wx - sec.cx * SECTION) / SQUARE))), z = Math.max(0, Math.min(63, Math.floor((wz - sec.cz * SECTION) / SQUARE)));
  const g = hit.object && hit.object.geometry, half = g && g.userData.squares && g.userData.sec === sec && hit.faceIndex !== undefined ? g.userData.squares[hit.faceIndex] & 1 : null;
  return { sec, x, z, half };
}
function pickLook(hit) {
  const Pn = isleEdit.paint, q = hitSquare(state.isleShown.parsed, hit); if (!q) return;
  const halves = squareLook(q.sec, q.x, q.z), h = halves[q.half ?? 0];
  Pn.look = { halves, from: `section ${q.sec.cx},${q.sec.cz} square ${q.x},${q.z}` };
  Pn.code = h.code; Pn.step = h.step; Pn.blocked = h.col;
  drawLookPreview(); updateIsleUi(); status(`Picked up the ground at ${Pn.look.from}`);
}
function drawLookPreview() {
  const cv = opt('ipLookCv'), ctx = cv.getContext('2d'), L = isleEdit.paint.look, isle = state.isleShown;
  ctx.fillStyle = '#14161a'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!L || !isle || !isle.colours) return;
  const pal = isle.colours.pal, page = isle.parsed.ground, h = L.halves[0];
  if (!h.tf) { const c = (h.bank * 16 + 11) * 3; ctx.fillStyle = `rgb(${pal[c]},${pal[c + 1]},${pal[c + 2]})`; ctx.fillRect(0, 0, cv.width, cv.height); return; }
  const us = L.halves.flatMap(x => [x.uv[0], x.uv[2], x.uv[4]]).map(v => v >> 8), vs = L.halves.flatMap(x => [x.uv[1], x.uv[3], x.uv[5]]).map(v => v >> 8);
  const u0 = Math.min(...us), v0 = Math.min(...vs), w = Math.max(Math.max(...us) - u0, 1), hh = Math.max(Math.max(...vs) - v0, 1);
  const img = ctx.createImageData(cv.width, cv.height);
  for (let j = 0; j < cv.height; j++) for (let i = 0; i < cv.width; i++) {
    const c = page[((v0 + Math.floor(j * hh / cv.height)) & 255) * 256 + ((u0 + Math.floor(i * w / cv.width)) & 255)] * 3, o = (j * cv.width + i) * 4;
    img.data[o] = pal[c]; img.data[o + 1] = pal[c + 1]; img.data[o + 2] = pal[c + 2]; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
// the section's sea blocks: a block (16×16 squares) with a hole, or with ground below the sea, has the sea drawn in it (as
// the game draws it, opaque over the ground under it); kept in its header (seaBits), as the game reads it. Never taken
// away: the sea under ground above it is hidden anyway
function seaBitsOf(sec) {
  let bits = sec.info.seaBits | 0;
  for (let b = 0; b < 16; b++) { if (bits & (1 << b)) continue; const x0 = (b & 3) * 16, z0 = (b >> 2) * 16; let wet = false;
    for (let z = z0; z < z0 + 16 && !wet; z++) for (let x = x0; x < x0 + 16; x++) { const wi = (z * 64 + x) * 2, q = z * 65 + x;
      if ((!sec.grd[wi] && !sec.grd[wi + 1]) || Math.min(sec.y[q], sec.y[q + 1], sec.y[q + 65], sec.y[q + 66]) < SEA_DRAW - 10) { wet = true; break; } }
    if (wet) bits |= 1 << b; }
  if (bits === (sec.info.seaBits | 0)) return false; sec.info.seaBits = bits & 0xffff; return true;
}
function seaRebuildSoon() {   // the sea's quads again (once, next frame)
  if (seaRebuildSoon.t) return;
  seaRebuildSoon.t = requestAnimationFrame(() => { seaRebuildSoon.t = 0; const m = isleLayers.sea, P = state.isleShown && state.isleShown.parsed; if (!m || !P) return; const old = m.geometry; m.geometry = buildSeaSkyGeometry(P, false); old.dispose(); });
}
function rebuildSectionMesh(sec) {
  if (!isleLayers.terrain) return;
  if (sec.grd && sec.y && seaBitsOf(sec)) seaRebuildSoon();
  if (typeof lagoon !== 'undefined' && lagoon.bedInfo) { (lagoon.bedDirty || (lagoon.bedDirty = new Set())).add(sec); lagoon.bedDirtyAt = performance.now(); }   // (the lagoon's floor follows: lagoonFrame)
  const m = isleLayers.terrain.children.find(c => c.userData.section === sec);
  if (!m) {   // a section made here: its mesh, once it has ground
    const g0 = buildTerrainGeometry(sec); if (!g0) return;
    const nm = new THREE.Mesh(g0, groundMat), w0 = isleLayers.wire && isleLayers.wire.children[0], wm = new THREE.Mesh(g0, w0 ? w0.material : new THREE.MeshBasicMaterial({ color: 0xffd98a, wireframe: true, transparent: true, opacity: 0.35 }));
    nm.userData.section = sec; nm.userData.wire = wm; isleLayers.terrain.add(nm); if (isleLayers.wire) isleLayers.wire.add(wm);
    isleShade.terrainVer = (isleShade.terrainVer || 0) + 1; scheduleGroundShade(); return;
  }
  const g = buildTerrainGeometry(sec); if (!g) return;
  const old = m.geometry; m.geometry = g; if (m.userData.wire) m.userData.wire.geometry = g; old.dispose();
  isleShade.terrainVer = (isleShade.terrainVer || 0) + 1; scheduleGroundShade();
}
// the light model: each section's sun and its own brightness curve, fitted once from its baked light
const ANGLE_LBA = Math.PI * 2 / 4096;
function sunOf(sec) { const a = sec.info.alphaLight * ANGLE_LBA, b = sec.info.betaLight * ANGLE_LBA; return [-Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)]; }
function slopeDot(P, sec, gx, gz) {   // max(0, n · sun) with the normal from the heights around the vertex, across section edges
  const H = (x, z) => { const v = vertexSections(P, x, z); return v.length ? v[0][0].y[v[0][1]] : null; };
  const h = H(gx, gz), l = H(gx - 1, gz) ?? h, r = H(gx + 1, gz) ?? h, u = H(gx, gz - 1) ?? h, d = H(gx, gz + 1) ?? h, L = sunOf(sec);
  const n = [l - r, 1024, u - d], len = Math.hypot(...n);
  return Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / len);
}
function lightFitOf(P, sec) {
  if (sec.lightFit) return sec.lightFit;
  const ds = new Float32Array(4225), ls = new Uint8Array(4225);
  for (let k = 0; k < 4225; k++) { ds[k] = slopeDot(P, sec, sec.cx * 64 + k % 65, sec.cz * 64 + Math.floor(k / 65)); ls[k] = sec.lum[k] & 15; }
  let best = { e: -1, a: -0.5, b: 16 };
  for (let b = 6; b <= 20; b += 0.5) for (let a = -3; a <= 6; a += 0.25) {
    let e = 0; for (let k = 0; k < 4225; k++) if (Math.max(0, Math.min(15, Math.round(a + b * ds[k]))) === ls[k]) e++;
    if (e > best.e) best = { e, a, b };
  }
  return (sec.lightFit = { a: best.a, b: best.b, exact: best.e / 4225 });
}
const slopeLight = (P, sec, gx, gz) => { const f = lightFitOf(P, sec); return Math.max(0, Math.min(15, Math.round(f.a + f.b * slopeDot(P, sec, gx, gz)))); };
// relight vertices inside a radius (each copy of a shared vertex by its own section's sun)
function relightArea(P, wx, wz, r, touch) {
  const touched = new Set();
  for (let gz = Math.floor((wz - r) / SQUARE); gz <= Math.ceil((wz + r) / SQUARE); gz++) for (let gx = Math.floor((wx - r) / SQUARE); gx <= Math.ceil((wx + r) / SQUARE); gx++) {
    if (Math.hypot(gx * SQUARE - wx, gz * SQUARE - wz) > r) continue;
    for (const [sec, i] of vertexSections(P, gx, gz)) {
      lightFitOf(P, sec); const v = slopeLight(P, sec, gx, gz);
      if ((sec.lum[i] & 15) === v) continue;
      snapSection(touch, sec, 'lum'); sec.lum[i] = (sec.lum[i] & 0xf0) | v; touched.add(sec);
    }
  }
  return touched;
}
function relightSection(sec) {
  const isle = state.isleShown, P = isle.parsed, touch = new Map(); lightFitOf(P, sec);
  for (let k = 0; k < 4225; k++) {
    const v = slopeLight(P, sec, sec.cx * 64 + k % 65, sec.cz * 64 + Math.floor(k / 65));
    if ((sec.lum[k] & 15) !== v) { snapSection(touch, sec, 'lum'); sec.lum[k] = (sec.lum[k] & 0xf0) | v; }
  }
  rebuildSectionMesh(sec); commitIsleEdit(touch, `relit section ${sec.cx},${sec.cz} from its slopes`);
}
function lightDab(wx, wz) {
  const P = state.isleShown.parsed, Pn = isleEdit.paint, st = isleEdit.stroke, r = Math.max(Pn.radius, 0.75) * SQUARE;
  if (Pn.light === 'relight') { for (const sec of relightArea(P, wx, wz, r, st.touch)) rebuildSectionMesh(sec); return; }
  st.acc = st.acc || new Map();
  const L = (gx, gz) => { const v = vertexSections(P, gx, gz); return v.length ? v[0][0].lum[v[0][1]] & 15 : null; };
  const changes = [];
  for (let gz = Math.floor((wz - r) / SQUARE); gz <= Math.ceil((wz + r) / SQUARE); gz++) for (let gx = Math.floor((wx - r) / SQUARE); gx <= Math.ceil((wx + r) / SQUARE); gx++) {
    const dist = Math.hypot(gx * SQUARE - wx, gz * SQUARE - wz); if (dist > r) continue;
    const l = L(gx, gz); if (l === null) continue;
    const w = (1 - (dist / r) ** 2) ** 2, key = gx * 2048 + gz;
    let v = st.acc.has(key) ? st.acc.get(key) : l;
    if (Pn.light === 'brighten') v += 0.5 * w; else if (Pn.light === 'darken') v -= 0.5 * w;
    else { const n = [L(gx - 1, gz), L(gx + 1, gz), L(gx, gz - 1), L(gx, gz + 1)].map(x => x ?? l); v += ((n[0] + n[1] + n[2] + n[3]) / 4 - v) * w * 0.5; }
    v = Math.max(0, Math.min(15, v)); st.acc.set(key, v);
    if (Math.round(v) !== l) changes.push([gx, gz, Math.round(v)]);
  }
  const touched = new Set();
  for (const [gx, gz, v] of changes) for (const [sec, i] of vertexSections(P, gx, gz)) { snapSection(st.touch, sec, 'lum'); sec.lum[i] = (sec.lum[i] & 0xf0) | v; touched.add(sec); }
  for (const sec of touched) rebuildSectionMesh(sec);
}
// the ground's kinds on an island: its own squares, sorted by their footstep sound (and slope, and colour), a few of each
function groundKinds(isle) {
  const P = isle.parsed; if (P.kinds) return P.kinds;
  const K = { grass: [], dirt: [], rock: [], sand: [], shallow: [] }, pal = isle.colours && isle.colours.pal;
  for (const s of P.sections) { if (s.added) continue; for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {
    const w0 = s.grd[(z * 64 + x) * 2], w1 = s.grd[(z * 64 + x) * 2 + 1], tf = (w0 >>> 4) & 3, pf = (w0 >>> 6) & 3; if (!tf && !pf) continue;
    const k = z * 65 + x, hs = [s.y[k], s.y[k + 1], s.y[k + 65], s.y[k + 66]], sl = Math.max(...hs) - Math.min(...hs), step = (w0 >>> 8) & 15, code = (w0 >>> 12) & 15;
    const bc = ((w0 & 15) * 16 + 11) * 3, brown = !pal || (pal[bc] > pal[bc + 1] + 12 && pal[bc + 1] >= pal[bc + 2]);
    const same = ((w1 >>> 8) & 15) === step && ((w1 >>> 12) & 15) === code && ((w1 >>> 4) & 15) === ((w0 >>> 4) & 15) && (((w1 >>> 4) & 3) || ((w1 >>> 6) & 3));   // (both halves alike and drawn)
    if (!same) continue;
    const c = step === 2 && tf && sl < 160 ? 'grass' : step === 4 && !tf && pf && sl < 160 && brown ? 'dirt' : step === 5 && tf && sl > 350 ? 'rock' : step === 12 && !tf ? 'sand' : step === 11 && code === 12 ? 'shallow' : null;
    if (!c || K[c].length >= 8) continue;   // (a few of each: the fewer texture slots a section uses, the better — the game holds 842)
    const halves = squareLook(s, x, z), sig = halves.map(h => h.uv.join(',') + '|' + h.bank + h.tf + h.pf + h.sens).join('/');
    if (!K[c].some(v => v.sig === sig)) K[c].push({ sig, halves, w: [w0, w1] });
  } }
  // the game's way: a ground's texture runs on across neighbouring squares (a 30x30, 14x14 or 7x7 texel piece of its tile
  // each square, the next square the next piece). So per kind: a block of the island where that ground lies unbroken,
  // to be tiled — a square takes the block's square at the same place (mod its size), as the game laid it
  const clsOf = (s, x, z) => {
    const w0 = s.grd[(z * 64 + x) * 2], w1 = s.grd[(z * 64 + x) * 2 + 1], tf = (w0 >>> 4) & 3, pf = (w0 >>> 6) & 3; if (!tf && !pf) return null;
    const step = (w0 >>> 8) & 15, code = (w0 >>> 12) & 15, k = z * 65 + x, hs = [s.y[k], s.y[k + 1], s.y[k + 65], s.y[k + 66]], sl = Math.max(...hs) - Math.min(...hs);
    if (((w1 >>> 8) & 15) !== step || ((w1 >>> 12) & 15) !== code || ((w1 >>> 4) & 15) !== ((w0 >>> 4) & 15) || !(((w1 >>> 4) & 3) || ((w1 >>> 6) & 3))) return null;
    const bc = ((w0 & 15) * 16 + 11) * 3, brown = !pal || (pal[bc] > pal[bc + 1] + 12 && pal[bc + 1] >= pal[bc + 2]);
    return step === 2 && tf ? 'grass' : step === 4 && !tf && pf && brown ? 'dirt' : step === 5 && tf && sl > 300 ? 'rock' : step === 12 && !tf ? 'sand' : step === 11 && code === 12 ? 'shallow' : null;   // (rock: the steep, natural kind — not the town's stone paving)
  };
  K.blocks = {};
  for (const kind of Object.keys(K).filter(k => k !== 'blocks')) for (const M of [8, 4, 2]) {
    if (K.blocks[kind]) break; let best = null;
    for (const s of P.sections) { if (s.added) continue; for (let z0 = 0; z0 + M <= 64; z0 += 2) for (let x0 = 0; x0 + M <= 64; x0 += 2) {
      let ok = true, tiles = new Set();
      for (let z = z0; z < z0 + M && ok; z++) for (let x = x0; x < x0 + M; x++) { if (clsOf(s, x, z) !== kind) { ok = false; break; } tiles.add((s.grd[(z * 64 + x) * 2] >>> 19)); }
      if (!ok) continue; const score = -tiles.size;   // (the fewest texture pieces: the most even ground)
      if (!best || score > best.score) best = { s, x0, z0, M, score };
    } }
    if (best) K.blocks[kind] = best;
  }
  // rock is laid otherwise: the game puts a WHOLE 32x32 rock tile on each steep square (not a piece of one running on), the
  // tile picked square by square from a set of four — the set it uses most on its slopes (the rock by the water)
  { const orig = new Map(), sq = [];
    for (const s of P.sections) { if (s.added) continue; for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {
      if (clsOf(s, x, z) !== 'rock') continue; const o = [];
      for (let hh = 0; hh < 2; hh++) { const i = s.grd[(z * 64 + x) * 2 + hh] >>> 19, t = s.txd, us = [t[i * 6], t[i * 6 + 2], t[i * 6 + 4]].map(v => v >> 8), vs = [t[i * 6 + 1], t[i * 6 + 3], t[i * 6 + 5]].map(v => v >> 8);
        const u0 = Math.min(...us), v0 = Math.min(...vs); if (Math.max(...us) - u0 < 28 || Math.max(...vs) - v0 < 28) { o.length = 0; break; } o.push([u0, v0]); }
      if (o.length !== 2 || o[0][0] !== o[1][0] || o[0][1] !== o[1][1]) continue;   // (both halves one whole tile)
      const k = o[0].join(','); orig.set(k, (orig.get(k) || 0) + 1); sq.push({ s, x, z, u0: o[0][0], v0: o[0][1] });
    } }
    const top = [...orig].sort((a, b) => b[1] - a[1])[0];
    if (top && K.blocks.rock) { const [tu, tv] = top[0].split(',').map(Number), inSet = q => Math.abs(q.u0 - tu) <= 32 && Math.abs(q.v0 - tv) <= 32;
      const samples = [[], []]; for (const q of sq) if (inSet(q)) samples[(q.s.grd[(q.z * 64 + q.x) * 2] >>> 16) & 1].push(q);
      // one sample per tile and per split (enough: the same look, fewer texture slots)
      for (const sn of [0, 1]) { const seen = new Map(); for (const q of samples[sn]) { const k = q.u0 + ',' + q.v0; if (!seen.has(k)) seen.set(k, q); } samples[sn] = [...seen.values()]; }
      if (samples[0].length || samples[1].length) K.blocks.rock.samples = samples;
    }
    // the rock by the water is another: the game's low rock at its shores (a rubble look, not its cliffs'), its squares'
    // own looks taken whole — used on a rock square that reaches down to the water and stays low
    if (K.blocks.rock) { const shore = [[], []], seen = new Set();
      for (const s of P.sections) { if (s.added) continue; for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {
        if (clsOf(s, x, z) !== 'rock') continue; const q = z * 65 + x, hs = [s.y[q], s.y[q + 1], s.y[q + 65], s.y[q + 66]]; if (Math.min(...hs) > 10 || Math.max(...hs) >= 800) continue;
        const w0 = s.grd[(z * 64 + x) * 2], i = w0 >>> 19, k = ((w0 >>> 16) & 1) + ':' + [0, 1, 2, 3, 4, 5].map(j => s.txd[i * 6 + j] >> 8).join(','); if (seen.has(k)) continue; seen.add(k);
        shore[(w0 >>> 16) & 1].push({ s, x, z });
      } }
      if (shore[0].length + shore[1].length >= 4) K.blocks.rock.shore = shore;
    } }
  return (P.kinds = K);
}
const TXD_MAX = 842;   // UV triples in a section's texture list (5052 bytes: the game's largest)
function autoKindOf(sec, x, z) {
  const k = z * 65 + x, hs = [sec.y[k], sec.y[k + 1], sec.y[k + 65], sec.y[k + 66]], mn = Math.min(...hs), mx = Math.max(...hs), rg = mx - mn;
  const P = state.isleShown && state.isleShown.parsed, gx = sec.cx * 64 + x, gz = sec.cz * 64 + z;
  const rangeAt = (a, b) => { const s = P && sectionAt(P, Math.floor(a / 64), Math.floor(b / 64)); if (!s) return 0; const xx = a - s.cx * 64, zz = b - s.cz * 64, q = zz * 65 + xx; const v = [s.y[q], s.y[q + 1], s.y[q + 65], s.y[q + 66]]; return Math.max(...v) - Math.min(...v); };
  const steep = rg > 400 || (rg > 240 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => rangeAt(gx + a, gz + b) > 240));   // (a lone steep square: not rock)
  if (mn < -25) return mx <= 20 ? 'shallow' : steep ? 'rock' : 'sand';   // (shallows: only a square lying at the water)
  return mx < 90 ? 'sand' : steep ? 'rock' : 'grass';
}
// one square painted with a kind (auto: by its heights and slope), a look of that kind picked by where it is; `half`: only
// that triangle (a look with the square's own diagonal); a section whose texture list is full reuses looks it has already
function paintKindSquare(sec, x, z, kind, touch, half) {
  const K = groundKinds(state.isleShown), k = z * 65 + x, hs = [sec.y[k], sec.y[k + 1], sec.y[k + 65], sec.y[k + 66]], mn = Math.min(...hs), mx = Math.max(...hs);
  let c = kind; if (c === 'keep') { const st0 = (sec.grd[(z * 64 + x) * 2] >>> 8) & 15; if (!(mn < -25 || mx < 90 || mx - mn > 240) && st0 !== 12 && st0 !== 11) return false; c = 'auto'; }
  if (c === 'auto') c = autoKindOf(sec, x, z);   // (by its heights and its neighbours' slope)
  const L0 = K[c]; if (!L0 || !L0.length) return false;
  const B = K.blocks && K.blocks[c];
  if (B) {   // as the game lays it: the block's square at this square's place (rock: a whole rock tile, picked square by square)
    const gx = sec.cx * 64 + x, gz = sec.cz * 64 + z, sens0 = (sec.grd[(z * 64 + x) * 2] >>> 16) & 1;
    let Bs = B.s, bx = B.x0 + ((gx % B.M) + B.M) % B.M, bz = B.z0 + ((gz % B.M) + B.M) % B.M;
    const S0 = B.samples;
    const pool = S0 && (S0[sens0].length ? S0[sens0] : S0[sens0 ^ 1]);
    if (pool && pool.length) { let h = (Math.imul(gx, 374761393) + Math.imul(gz, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); const q = pool[((h ^ (h >>> 16)) >>> 0) % pool.length]; Bs = q.s; bx = q.x; bz = q.z; }
    const halves = squareLook(Bs, bx, bz), ws = [Bs.grd[(bz * 64 + bx) * 2], Bs.grd[(bz * 64 + bx) * 2 + 1]];
    const sensB = (ws[0] >>> 16) & 1;
    const fits = half === undefined || sensB === sens0, room = Math.ceil(sec.txd.length / 6) < TXD_MAX - 4;
    if (fits && room) {
      let changed = false;
      for (let hh = 0; hh < 2; hh++) {
        if (half !== undefined && hh !== half) continue;
        const Lh = halves[hh], wi = (z * 64 + x) * 2 + hh; let w = ws[hh] >>> 0;
        if (Lh.tf) { snapSection(touch, sec, 'txd'); const idx = txdIndex(sec, Lh.uv); w = ((w & ~(0x1fff << 19)) | ((idx & 0x1fff) << 19)) >>> 0; }
        if (sec.grd[wi] !== w) { snapSection(touch, sec, 'grd'); sec.grd[wi] = w; changed = true; }
      }
      return changed;
    }
  }
  const sens = (sec.grd[(z * 64 + x) * 2] >>> 16) & 1, cand0 = half === undefined ? L0 : L0.filter(v => ((v.w[0] >>> 16) & 1) === sens), cand1 = cand0.length ? cand0 : L0;
  const has = uv => { const T = sec.txd, n = Math.floor(T.length / 6); for (let i = 0; i < n; i++) { let ok = true; for (let j = 0; j < 6; j++) if (T[i * 6 + j] !== uv[j]) { ok = false; break; } if (ok) return true; } return false; };
  const full = Math.ceil(sec.txd.length / 6) >= TXD_MAX - 2, cand = full ? cand1.filter(v => v.halves.every((Lh, hh) => (half !== undefined && hh !== half) || !Lh.tf || has(Lh.uv))) : cand1;
  if (!cand.length) return false;
  let h = (Math.imul(sec.cx * 64 + x, 374761393) + Math.imul(sec.cz * 64 + z, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); const V = cand[((h ^ (h >>> 16)) >>> 0) % cand.length];
  let changed = false;
  for (let hh = 0; hh < 2; hh++) {
    if (half !== undefined && hh !== half) continue;
    const Lh = V.halves[hh], wi = (z * 64 + x) * 2 + hh; let w = V.w[hh] >>> 0;
    if (half === 1) w = (w & ~(1 << 16)) >>> 0;   // (the diagonal is the first half's to say)
    if (half === 0) w = ((w & ~(1 << 16)) | (sens << 16)) >>> 0;
    if (Lh.tf) { snapSection(touch, sec, 'txd'); const idx = txdIndex(sec, Lh.uv); w = ((w & ~(0x1fff << 19)) | ((idx & 0x1fff) << 19)) >>> 0; }
    if (sec.grd[wi] !== w) { snapSection(touch, sec, 'grd'); sec.grd[wi] = w; changed = true; }
  }
  return changed;
}
/* What the paint brush takes, triangle by triangle (as the game draws a square: two triangles on its diagonal).
   Size 0: the one triangle under the pointer. Bigger: every triangle whose middle is inside the brush.
   Returns [sec, x, z, half] - half null when both triangles of the square are in. */
function paintTargets(P, hit) {
  const Pn = isleEdit.paint, out = [];
  if (Pn.radius === 0) { const q = hitSquare(P, hit); if (q) out.push([q.sec, q.x, q.z, q.half === null || q.half === undefined ? null : q.half]); return out; }
  const r = Pn.radius * SQUARE, wx = hit.point.x, wz = hit.point.z;
  for (let gz = Math.floor((wz - r) / SQUARE) - 1; gz <= Math.ceil((wz + r) / SQUARE); gz++) for (let gx = Math.floor((wx - r) / SQUARE) - 1; gx <= Math.ceil((wx + r) / SQUARE); gx++) {
    if (Math.hypot((gx + 0.5) * SQUARE - wx, (gz + 0.5) * SQUARE - wz) > r + SQUARE) continue;
    const sec = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!sec) continue;
    const ins = squareTris(P, gx, gz).map(t => Math.hypot((t[0][0] + t[1][0] + t[2][0]) / 3 * SQUARE - wx, (t[0][1] + t[1][1] + t[2][1]) / 3 * SQUARE - wz) <= r);
    if (ins[0] && ins[1]) out.push([sec, gx - sec.cx * 64, gz - sec.cz * 64, null]); else if (ins[0] || ins[1]) out.push([sec, gx - sec.cx * 64, gz - sec.cz * 64, ins[0] ? 0 : 1]);
  }
  return out;
}
// the kind Auto would lay on a square (as paintKindSquare decides)
function autoKindAt(sec, x, z) { return autoKindOf(sec, x, z); }
/* The preview: the triangles the brush will paint, tinted with what goes there (Auto: square by square, what it picks),
   their edges outlined - so the split of each square shows */
const PPV = { mesh: null, line: null, sig: '' };
const PAINT_TINT = { grass: [0.36, 0.78, 0.3], dirt: [0.72, 0.45, 0.25], sand: [0.98, 0.84, 0.48], rock: [0.78, 0.78, 0.8], shallow: [0.42, 0.72, 0.95] };
function paintPreviewHide() { if (PPV.mesh) { PPV.mesh.visible = false; PPV.line.visible = false; } PPV.sig = ''; }
function paintPreview(hit) {
  const P = state.isleShown.parsed, Pn = isleEdit.paint;
  if (!PPV.mesh) {
    PPV.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    PPV.line = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }));
    for (const o of [PPV.mesh, PPV.line]) { o.frustumCulled = false; o.renderOrder = 31; }
  }
  for (const o of [PPV.mesh, PPV.line]) if (!o.parent) islandRoot.add(o);
  const T = paintTargets(P, hit), sig = T.map(t => `${t[0].cx},${t[0].cz},${t[1]},${t[2]},${t[3]}`).join(';') + '|' + Pn.what + Pn.kind + isleHist(state.isleShown).undo.length;
  PPV.mesh.visible = PPV.line.visible = T.length > 0; if (sig === PPV.sig) return; PPV.sig = sig;
  const Hy = (gx, gz) => { const vs = vertexSections(P, gx, gz); return vs.length ? vs[0][0].y[vs[0][1]] : 0; };
  const pos = [], col = [], lin = [];
  for (const [sec, x, z, half] of T) {
    const gx = sec.cx * 64 + x, gz = sec.cz * 64 + z, tris = squareTris(P, gx, gz);
    const kind = Pn.what !== 'kind' ? null : Pn.kind === 'auto' ? autoKindAt(sec, x, z) : Pn.kind, c = PAINT_TINT[kind] || [1, 0.85, 0.4];
    for (let h = 0; h < 2; h++) { if (half !== null && h !== half) continue;
      const v = tris[h].map(([px, pz]) => [px * SQUARE, Hy(px, pz) + 10, pz * SQUARE]);
      for (const p of v) { pos.push(...p); col.push(...c); }
      for (let i = 0; i < 3; i++) { const a = v[i], b = v[(i + 1) % 3]; lin.push(a[0], a[1] + 6, a[2], b[0], b[1] + 6, b[2]); }
    }
  }
  PPV.mesh.geometry.dispose(); PPV.mesh.geometry = new THREE.BufferGeometry(); PPV.mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); PPV.mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  PPV.line.geometry.dispose(); PPV.line.geometry = new THREE.BufferGeometry(); PPV.line.geometry.setAttribute('position', new THREE.Float32BufferAttribute(lin, 3));
}
/* Grass edges, as the game softens them. A grass square beside dirt takes the grass-edge tile (texture page 2,0, its top
   half: grass with a ragged see-through side, the dirt's colour showing through it), the ragged side toward the dirt, the
   two 15/16-texel pieces running on along the edge. Dirt on two sides meeting: the corner tile (page 7,1, its top-left
   piece). As Citadel has them: bank of the dirt, texture + colour on, footsteps of grass. */
function sqClass(P, gx, gz) {
  const s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s) return null;
  const x = gx - s.cx * 64, z = gz - s.cz * 64, w0 = s.grd[(z * 64 + x) * 2], w1 = s.grd[(z * 64 + x) * 2 + 1], st = (w0 >>> 8) & 15;
  if (((w1 >>> 8) & 15) !== st) return 'mixed';
  const code = (w0 >>> 12) & 15;
  if (st === 11 && code === 12 && ((w0 >>> 4) & 3) && ((w1 >>> 4) & 3)) return 'shallow';   // (shallow water: its code, not only its footsteps)
  if (code && code !== 12 && code !== 7) return 'other';   // (water, lava, gas, electrified, conveyors...: not blended, as their own ground)
  if (st === 2 && ((w0 >>> 4) & 3) && ((w1 >>> 4) & 3)) return 'grass';
  if (st === 5 && ((w0 >>> 4) & 3) && ((w1 >>> 4) & 3)) return 'rock';
  if (st === 4 && !((w0 >>> 4) & 3) && !((w1 >>> 4) & 3) && ((w0 >>> 6) & 3)) return 'dirt';
  if (st === 12 && !((w0 >>> 4) & 3) && !((w1 >>> 4) & 3) && ((w0 >>> 6) & 3)) return 'sand';
  return 'other';
}
function isEdgeLook(s, x, z) {
  const w = s.grd[(z * 64 + x) * 2]; if (!((w >>> 4) & 3)) return false;
  const i = (w >>> 19) * 6, t = s.txd, u0 = Math.min(t[i], t[i + 2], t[i + 4]) >> 8, v0 = Math.min(t[i + 1], t[i + 3], t[i + 5]) >> 8, v1 = Math.max(t[i + 1], t[i + 3], t[i + 5]) >> 8;
  return (u0 >= 64 && u0 < 96 && v0 === 0 && v1 <= 15) || (u0 === 224 && v0 === 32 && v1 <= 47) || ROCK_EDGE.all.has(`${u0 >> 5},${v0 >> 5}`) || ((u0 >> 5) === 4 && (v0 >> 5) === 3);
}
/* Rock's edges, as Citadel has them: a whole rock tile with a see-through side (page 2,1 and 2,2) or corner (6,3, 7,3, 2,3)
   over the dirt's or sand's colour. Each tile's see-through part is found from its texels, and the tile turned (or mirrored)
   so that part faces the dirt or sand. */
const ROCK_EDGE = { edge: [[64, 32], [64, 64], [192, 96]], corner: [[224, 96], [64, 96]], all: new Set(['2,1', '2,2', '6,3', '7,3', '2,3']), see: new Map() };
function tileSeeThrough(G, tu, tv) {   // where in the tile its see-through texels lie (-0.5..0.5 each way)
  const k = tu + ',' + tv; if (ROCK_EDGE.see.has(k)) return ROCK_EDGE.see.get(k);
  let n = 0, cu = 0, cv = 0; for (let v = 0; v < 31; v++) for (let u = 0; u < 31; u++) if (G[(tv + v) * 256 + tu + u] === 0) { n++; cu += u / 30 - 0.5; cv += v / 30 - 0.5; }
  const r = n ? [cu / n, cv / n] : [0, 0]; ROCK_EDGE.see.set(k, r); return r;
}
// the turn of a tile (one of the square's 8) whose see-through part lies most toward (tx, tz); returns (dx, dz) -> (a, b) in the tile
function tileTurnToward(c, tx, tz, seed) {
  let best = null, bs = -1e9;
  for (let k = 0; k < 8; k++) { const sw = k & 4, sx = k & 1, sz = k & 2;
    const po = sx ? -c[0] : c[0], qo = sz ? -c[1] : c[1], ox = sw ? qo : po, oz = sw ? po : qo, sc = ox * tx + oz * tz + ((k + seed) % 8) * 1e-4;
    if (sc > bs) { bs = sc; best = { sw, sx, sz }; } }
  const { sw, sx, sz } = best;
  return (dx, dz) => { const p = sw ? dz : dx, q = sw ? dx : dz; return [sx ? 1 - p : p, sz ? 1 - q : q]; };
}
const EDGE_SOFT = c => c === 'dirt' || c === 'sand';
function grassEdgeSquare(P, gx, gz, touch) {
  const s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s) return false;
  const me = sqClass(P, gx, gz); if (me !== 'grass' && me !== 'rock') return false;
  const x = gx - s.cx * 64, z = gz - s.cz * 64, D = (ax, az) => EDGE_SOFT(sqClass(P, ax, az));
  const mx = D(gx - 1, gz), px = D(gx + 1, gz), mz = D(gx, gz - 1), pz = D(gx, gz + 1);
  const bankAt = (ax, az) => { const q = sectionAt(P, Math.floor(ax / 64), Math.floor(az / 64)); return q ? q.grd[((az - q.cz * 64) * 64 + ax - q.cx * 64) * 2] & 15 : 1; };
  const corner = (mx || px) && (mz || pz), any = mx || px || mz || pz;
  let f, bank, step, pfv = 3;
  if (!any) {
    const RK = (ax, az) => sqClass(P, ax, az) === 'rock', rmx = RK(gx - 1, gz), rpx = RK(gx + 1, gz), rmz = RK(gx, gz - 1), rpz = RK(gx, gz + 1);
    if (me !== 'grass' || !(rmx || rpx || rmz || rpz)) return isEdgeLook(s, x, z) ? paintKindSquare(s, x, z, me, touch) : false;   // (nothing by it to blend into any more: plain again)
    // grass beside rock: the blend tile, whole, its rock side toward the rock (as Citadel's grass meets its rocks)
    const w0b = s.grd[(z * 64 + x) * 2], h = ((Math.imul(gx, 374761393) + Math.imul(gz, 668265263)) >>> 0) % 997;
    const turn = tileTurnToward([0, 0.3], rmx ? -1 : rpx ? 1 : 0, rmz ? -1 : rpz ? 1 : 0, h);
    f = (dx, dz) => { const [aa, bb] = turn(dx, dz); return [128 + 31 * aa, 96 + 31 * bb]; };
    bank = w0b & 15; pfv = (w0b >>> 6) & 3; step = 2;
  }
  if (!f) {
  const bx = gx + (mx ? -1 : px ? 1 : 0), bz = gz + (mx || px ? 0 : mz ? -1 : 1); bank = bankAt(bx, bz);
  if (me === 'grass') {
    step = 2;
    if (corner) {   // the corner tile, its see-through corner toward both
      const xs = mx ? 0 : 1, zs = mz ? 0 : 1;
      f = (dx, dz) => { const bx2 = xs ? 1 - dx : dx, bz2 = zs ? 1 - dz : dz; return [239 - 15 * bz2, 32 + 15 * bx2]; };
    } else if (mx || px) {   // the ragged side that way, the pieces running on along z
      const xs = mx ? 0 : 1, pc = (gz & 1) ? [64, 79] : [79, 95];
      f = (dx, dz) => [pc[1] - (pc[1] - pc[0]) * dz, 15 * (xs ? 1 - dx : dx)];
    } else {
      const zs = mz ? 0 : 1, pc = (gx & 1) ? [64, 79] : [79, 95];
      f = (dx, dz) => [pc[1] - (pc[1] - pc[0]) * dx, 15 * (zs ? 1 - dz : dz)];
    }
  } else {   // rock: a whole edge or corner tile, turned to face the soft ground
    step = 5;
    const h = ((Math.imul(gx, 374761393) + Math.imul(gz, 668265263)) >>> 0) % 997, set = corner ? ROCK_EDGE.corner : ROCK_EDGE.edge, [tu, tv] = set[h % set.length];
    const tx = mx ? -1 : px ? 1 : 0, tz = corner || !(mx || px) ? (mz ? -1 : pz ? 1 : 0) : 0, turn = tileTurnToward(tileSeeThrough(P.ground, tu, tv), tx, tz, h);
    f = (dx, dz) => { const [aa, bb] = turn(dx, dz); return [tu + 31 * aa, tv + 31 * bb]; };
  }
  }
  if (Math.ceil(s.txd.length / 6) >= TXD_MAX - 4) return false;
  const cs = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dz]) => f(dx, dz)), um = (Math.min(...cs.map(c => c[0])) + Math.max(...cs.map(c => c[0]))) / 2, vm = (Math.min(...cs.map(c => c[1])) + Math.max(...cs.map(c => c[1]))) / 2;
  const raw = (t, m) => t * 256 + (t < m ? 8 : -8);   // (half a texel in, as the game's)
  const w0 = s.grd[(z * 64 + x) * 2], sens = (w0 >>> 16) & 1, tris = sens ? [[[1, 0], [0, 0], [0, 1]], [[0, 1], [1, 1], [1, 0]]] : [[[0, 0], [0, 1], [1, 1]], [[1, 1], [1, 0], [0, 0]]];
  let changed = false;
  for (let hh = 0; hh < 2; hh++) {
    const uv = []; for (const [dx, dz] of tris[hh]) { const [u, v] = f(dx, dz); uv.push(raw(u, um), raw(v, vm)); }
    const wi = (z * 64 + x) * 2 + hh, old = s.grd[wi] >>> 0, i0 = (old >>> 19) * 6;
    if (((old >>> 4) & 3) && uv.every((v, j) => s.txd[i0 + j] === v) && (old & 15) === bank && ((old >>> 8) & 15) === step && ((old >>> 6) & 3) === pfv) continue;
    snapSection(touch, s, 'txd'); const idx = txdIndex(s, uv);
    const w = ((bank & 15) | (3 << 4) | (pfv << 6) | (step << 8) | (((hh ? (old >>> 16) & 1 : sens)) << 16) | (old & (3 << 17)) | ((idx & 0x1fff) << 19)) >>> 0;
    if (old !== w) { snapSection(touch, s, 'grd'); s.grd[wi] = w; changed = true; }
  }
  return changed;
}
/* Shores, as the game draws them: where shallows and sand meet at a corner, the square there is cut on its diagonal, the
   corner's triangle the other kind (sand into the water's corner, water into the sand's), so the shore runs in 45-degree
   lines instead of steps. Decided for the whole stretch first (as the ground was), then laid. */
const SQ_T = [[[[0, 0], [0, 1], [1, 1]], [[1, 1], [1, 0], [0, 0]]], [[[1, 0], [0, 0], [0, 1]], [[0, 1], [1, 1], [1, 0]]]];   // [sens][half] corners
const CORNER_TRI = { '00': [1, 0], '11': [1, 1], '01': [0, 0], '10': [0, 1] };   // the corner between the -x/+x side (0/1) and -z/+z side: [sens, half]
const STEP_CLS = { 11: 'shallow', 12: 'sand', 2: 'grass', 5: 'rock', 4: 'dirt' };
// the kind along one side of a square (a cut square: the triangle that side belongs to)
function sideClass(P, ax, az, corners) {
  const c = sqClass(P, ax, az); if (c !== 'mixed') return c;
  const s = sectionAt(P, Math.floor(ax / 64), Math.floor(az / 64)), x = ax - s.cx * 64, z = az - s.cz * 64, wi = (z * 64 + x) * 2, sens = (s.grd[wi] >>> 16) & 1;
  for (let h = 0; h < 2; h++) if (corners.every(([a, b]) => SQ_T[sens][h].some(([p, q]) => p === a && q === b))) return STEP_CLS[(s.grd[wi + h] >>> 8) & 15] || 'other';
  return 'other';
}
function cornerMap(s, x, z) {
  const M = new Map(), wi = (z * 64 + x) * 2, sens = (s.grd[wi] >>> 16) & 1;
  for (let h = 0; h < 2; h++) { const i = (s.grd[wi + h] >>> 19) * 6; SQ_T[sens][h].forEach(([a, b], j) => M.set(a + ',' + b, [s.txd[i + j * 2], s.txd[i + j * 2 + 1]])); }
  return M;
}
function shoreDiagonalsAround(P, gx0, gz0, gx1, gz1, touch, touched, addedOnly) {
  const todo = [];
  for (let gz = gz0 - 1; gz <= gz1 + 1; gz++) for (let gx = gx0 - 1; gx <= gx1 + 1; gx++) {
    const s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s) continue;
    if (!s.added && (addedOnly || gx < gx0 || gx > gx1 || gz < gz0 || gz > gz1)) continue;
    const me = sqClass(P, gx, gz); if (me !== 'shallow' && me !== 'sand') continue;
    const ot = me === 'shallow' ? 'sand' : 'shallow';
    const mx = sideClass(P, gx - 1, gz, [[1, 0], [1, 1]]) === ot, px = sideClass(P, gx + 1, gz, [[0, 0], [0, 1]]) === ot, mz = sideClass(P, gx, gz - 1, [[0, 1], [1, 1]]) === ot, pz = sideClass(P, gx, gz + 1, [[0, 0], [1, 0]]) === ot;
    if ((mx && px) || (mz && pz) || !((mx || px) && (mz || pz))) continue;   // (just a corner: two sides meeting)
    const nx = gx + (mx ? -1 : 1), sn = sectionAt(P, Math.floor(nx / 64), Math.floor(gz / 64)); if (!sn || sqClass(P, nx, gz) !== ot) continue;   // (the other kind's look: from its square beside)
    todo.push([s, gx, gz, CORNER_TRI[(mx ? '0' : '1') + (mz ? '0' : '1')], sn, nx, me, mx ? -1 : 1, mz ? -1 : 1]);
  }
  // a diagonal shore (a staircase): only the water's corners are cut, so it runs in one clean line; sand's own corners
  // (sticking out into the water) only where the water beside them isn't cut already
  const cutW = new Set(todo.filter(t => t[6] === 'shallow').map(t => t[1] + ',' + t[2]));
  for (let i = todo.length - 1; i >= 0; i--) { const [, gx, gz, , , , me, dx, dz] = todo[i]; if (me === 'sand' && (cutW.has((gx + dx) + ',' + gz) || cutW.has(gx + ',' + (gz + dz)))) todo.splice(i, 1); }
  for (const [s, gx, gz, [ns, ch], sn, nx] of todo) {
    const x = gx - s.cx * 64, z = gz - s.cz * 64, wi = (z * 64 + x) * 2, nxl = nx - sn.cx * 64, nzl = gz - sn.cz * 64;
    if (Math.ceil(s.txd.length / 6) >= TXD_MAX - 4) continue;
    const meW = s.grd[wi] >>> 0, otW = sn.grd[(nzl * 64 + nxl) * 2] >>> 0, meM = cornerMap(s, x, z), otM = cornerMap(sn, nxl, nzl), was = [s.grd[wi], s.grd[wi + 1]];
    snapSection(touch, s, 'grd');
    for (let h = 0; h < 2; h++) {
      const isC = h === ch, base = isC ? otW : meW, M = isC ? otM : meM; let w = (base & ~(1 << 16)) >>> 0; if (h === 0) w = (w | (ns << 16)) >>> 0;
      if ((base >>> 4) & 3) { const uv = []; for (const [a, b] of SQ_T[ns][h]) { const q = M.get(a + ',' + b) || [0, 0]; uv.push(q[0], q[1]); } snapSection(touch, s, 'txd'); const idx = txdIndex(s, uv); w = ((w & ~(0x1fff << 19)) | ((idx & 0x1fff) << 19)) >>> 0; }
      s.grd[wi + h] = w;
    }
    if (s.grd[wi] !== was[0] || s.grd[wi + 1] !== was[1]) touched.add(s);
  }
}
// the edges round a painted stretch (its squares and one round it; in the game's own sections only inside what was painted)
function grassEdgesAround(P, gx0, gz0, gx1, gz1, touch, touched, addedOnly) {
  shoreDiagonalsAround(P, gx0, gz0, gx1, gz1, touch, touched, addedOnly);   // (the shores' corners cut first)
  for (let gz = gz0 - 1; gz <= gz1 + 1; gz++) for (let gx = gx0 - 1; gx <= gx1 + 1; gx++) {
    const s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s) continue;
    if (!s.added && (addedOnly || gx < gx0 || gx > gx1 || gz < gz0 || gz > gz1)) continue;
    if (grassEdgeSquare(P, gx, gz, touch)) touched.add(s);
  }
}
function paintDab(hit) {
  const P = state.isleShown.parsed, Pn = isleEdit.paint, st = isleEdit.stroke;
  if (Pn.what === 'light') { lightDab(hit.point.x, hit.point.z); return; }
  if (Pn.what === 'look' && !Pn.look) { status('Alt+click a square first to pick up the look to paint with.', true); return; }
  if (Pn.what === 'kind') {   // the ground's kinds: the brush's triangles (a whole square when both of its are in)
    const touched = new Set(), T = paintTargets(P, hit); let b = null;
    for (const [sec, x, z, half] of T) { if (paintKindSquare(sec, x, z, Pn.kind, st.touch, half === null ? undefined : half)) touched.add(sec); const gx = sec.cx * 64 + x, gz = sec.cz * 64 + z; b = b ? [Math.min(b[0], gx), Math.min(b[1], gz), Math.max(b[2], gx), Math.max(b[3], gz)] : [gx, gz, gx, gz]; }
    if (b) grassEdgesAround(P, b[0], b[1], b[2], b[3], st.touch, touched);
    for (const sec of touched) rebuildSectionMesh(sec); return;
  }
  const targets = paintTargets(P, hit);
  const touched = new Set();
  for (const [sec, x, z, half] of targets) {
    for (const h of half === null ? [0, 1] : [half]) {
      const wi = (z * 64 + x) * 2 + h, w = sec.grd[wi];
      let nw;
      if (Pn.what === 'look') { const L = Pn.look.halves[h]; if (L.tf) snapSection(st.touch, sec, 'txd'); nw = lookWord(w, L, L.tf ? txdIndex(sec, L.uv) : (w >>> 19)); }
      else nw = paintWord(w, Pn.what, Pn.what === 'code' ? Pn.code : Pn.what === 'step' ? Pn.step : Pn.blocked);
      if (nw === w) continue;
      snapSection(st.touch, sec, 'grd'); sec.grd[wi] = nw; touched.add(sec);
    }
  }
  for (const sec of touched) rebuildSectionMesh(sec);
}
function updatePaintUi() {
  const Pn = isleEdit.paint;
  document.querySelectorAll('#ipWhat button').forEach(b => b.classList.toggle('on', b.dataset.what === Pn.what));
  document.querySelectorAll('#ipLightModes button').forEach(b => b.classList.toggle('on', b.dataset.light === Pn.light));
  opt('ipLook').hidden = Pn.what !== 'look'; opt('ipKindRow').hidden = Pn.what !== 'kind';
  document.querySelectorAll('#ipKindRow button').forEach(b => b.classList.toggle('on', b.dataset.kind === Pn.kind)); opt('ipCodeRow').hidden = Pn.what !== 'code'; opt('ipStepRow').hidden = Pn.what !== 'step';
  opt('ipBlockRow').hidden = Pn.what !== 'blocked'; opt('ipLightRow').hidden = Pn.what !== 'light';
  const set = (id, v) => { const el = opt(id); if (document.activeElement !== el) el.value = v; };
  set('ipPaintCode', Pn.code); set('ipPaintStep', Pn.step); set('ipPaintBlocked', Pn.blocked);
  const L = Pn.look;
  opt('ipLookInfo').innerHTML = !L ? 'Alt+click a square to pick up its look.' : (() => { const h = L.halves[0];
    return `${esc(L.from)}<br>texture ${TEX_MODES[h.tf]} · colour ${COL_MODES[h.pf]}${h.pf ? ` (bank ${h.bank})` : ''} · diagonal ${h.sens ? '1' : '0'}`; })();
  const hs = Pn.hoverSec; opt('ipRelightSec').disabled = !hs; opt('ipRelightSec').textContent = hs ? `Relight all of section ${hs.cx},${hs.cz}` : 'Relight a whole section (point at it)';
  const fit = hs && hs.lightFit;
  opt('ipFitInfo').textContent = fit ? `This section's curve: ${fit.a} + ${fit.b} × slope light, ${Math.round(fit.exact * 100)}% of its baked vertices exactly.` : '';
  groundUniforms.uOverlay.value = state.mode === 'isle' && isleEdit.tool === 'paint' ? ({ code: 1, step: 2, blocked: 3 }[Pn.what] || 0) : 0;
}
document.querySelectorAll('#ipWhat button').forEach(b => b.addEventListener('click', () => { isleEdit.paint.what = b.dataset.what; updatePaintUi(); }));
document.querySelectorAll('#ipKindRow button').forEach(b => b.addEventListener('click', () => { isleEdit.paint.kind = b.dataset.kind; isleEdit.paint.what = 'kind'; updatePaintUi(); }));
document.querySelectorAll('#ipLightModes button').forEach(b => b.addEventListener('click', () => { isleEdit.paint.light = b.dataset.light; updatePaintUi(); }));
opt('ipPaintCode').innerHTML = `<option value="0">0 · none</option>` + Object.entries(GROUND_CODES).map(([k, v]) => `<option value="${k}">${k} · ${esc(v)}</option>`).join('') + '<option value="10">10 · (unnamed)</option><option value="15">15 · (unnamed)</option>';
opt('ipPaintCode').addEventListener('change', e => { isleEdit.paint.code = +e.target.value; });
opt('ipPaintStep').addEventListener('change', e => { isleEdit.paint.step = Math.max(0, Math.min(15, +e.target.value || 0)); updatePaintUi(); });
opt('ipPaintBlocked').addEventListener('change', e => { isleEdit.paint.blocked = +e.target.value; });
opt('ipPaintRadius').addEventListener('input', e => { isleEdit.paint.radius = +e.target.value; opt('ipPaintRadiusVal').textContent = e.target.value; });
opt('ipRelight').addEventListener('change', e => { isleEdit.paint.relightSculpt = e.target.checked; });
opt('ipRelightSec').addEventListener('click', () => { if (isleEdit.paint.hoverSec) relightSection(isleEdit.paint.hoverSec); updatePaintUi(); });

