/* --- Editing a model piece by piece. Its pieces (faces of one colour that touch), its colours and its bone groups are
   listed in the sidebar; the piece under the mouse is outlined, a click picks it (Shift+click: more of them, Alt+click:
   every face of its colour), and the gizmo, the arrow keys and Z/X move or turn what is picked. An island model lives in
   the island's .OBL, so every copy of it on the island changes ("Save .OBL" writes it). Done keeps the changes; Discard
   puts the model back as it was when you started. Both are steps Ctrl+Z takes back. What is edited comes from a source
   ({ title, bytes(), original(), instance(), copies(), commit() }), so other things (kits) can be edited the same way. --- */
// A model's sections as plain arrays, and back to bytes, laid out as the game's files have them: the 0x60-byte header,
// then groups, points, normals, face normals, polygon blocks (U16 type, U16 count, U32 the block's size, then records
// of U16), lines, spheres and textures. Each face keeps the block it came from, so a model read and written comes back
// byte for byte.
const MAX_BODY_POINTS = 550, MAX_BODY_POLYS = 550;   // what the game's renderer holds per model (AFF_OBJ.INC MAX_NB_POINTS, MAX_NB_POLYS)
const polyRecSize = t => (t & 0x4000) ? 16 : ((t & 0xff) <= 7 ? 12 : ((t & 0x8000) ? 32 : 24));
function bodyParts(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), h = parseBody(bytes).header;
  const i16 = (off, n) => { const a = new Int16Array(n); for (let i = 0; i < n; i++) a[i] = dv.getInt16(off + i * 2, true); return a; };
  const u16 = (off, n) => { const a = new Uint16Array(n); for (let i = 0; i < n; i++) a[i] = dv.getUint16(off + i * 2, true); return a; };
  const polys = []; let off = h.off_polys, blk = 0;
  while (off + 8 <= h.off_lines && polys.length < h.nb_polys) {
    const t = dv.getUint16(off, true), nb = dv.getUint16(off + 2, true), rs = polyRecSize(t); off += 8;
    for (let r = 0; r < nb; r++, off += rs) polys.push({ type: t, words: u16(off, rs / 2), blk });
    blk++;
  }
  const tex = new Uint32Array(h.nb_textures); for (let i = 0; i < h.nb_textures; i++) tex[i] = dv.getUint32(h.off_textures + i * 4, true);
  return { info: dv.getInt32(0, true), bbox: [...h.bbox], groups: u16(h.off_groups, h.nb_groups * 4), points: i16(h.off_points, h.nb_points * 4),
    normals: i16(h.off_normals, h.nb_normals * 4), normFaces: i16(h.off_normFaces, h.nb_normFaces * 4), polys,
    lines: u16(h.off_lines, h.nb_lines * 4), spheres: u16(h.off_spheres, h.nb_spheres * 4), textures: tex };
}
function encodeBody(B) {
  const blocks = [];
  for (const p of B.polys) {
    const last = blocks[blocks.length - 1];
    if (last && last.type === p.type && last.blk === p.blk && last.recs.length < 65535) last.recs.push(p.words); else blocks.push({ type: p.type, blk: p.blk, recs: [p.words] });
  }
  const polyBytes = blocks.reduce((s, b) => s + 8 + b.recs.length * polyRecSize(b.type), 0);
  const secs = [['groups', B.groups.length / 4, B.groups.length * 2], ['points', B.points.length / 4, B.points.length * 2], ['normals', B.normals.length / 4, B.normals.length * 2],
    ['normFaces', B.normFaces.length / 4, B.normFaces.length * 2], ['polys', B.polys.length, polyBytes], ['lines', B.lines.length / 4, B.lines.length * 2],
    ['spheres', B.spheres.length / 4, B.spheres.length * 2], ['textures', B.textures.length, B.textures.length * 4]];
  const total = 0x60 + secs.reduce((s, x) => s + x[2], 0), out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setInt32(0, B.info, true); dv.setInt16(4, 0x60, true); dv.setInt16(6, 0, true);
  for (let j = 0; j < 6; j++) dv.setInt32(8 + j * 4, B.bbox[j], true);
  let at = 0x60; const offs = {};
  secs.forEach(([nm, nb, size], k) => { dv.setInt32(32 + k * 8, nb, true); dv.setInt32(36 + k * 8, at, true); offs[nm] = at; at += size; });
  const w16 = (off, a) => { for (let i = 0; i < a.length; i++) dv.setUint16(off + i * 2, a[i] & 0xffff, true); };
  w16(offs.groups, B.groups); w16(offs.points, B.points); w16(offs.normals, B.normals); w16(offs.normFaces, B.normFaces);
  let o = offs.polys;
  for (const b of blocks) {
    const rs = polyRecSize(b.type); dv.setUint16(o, b.type, true); dv.setUint16(o + 2, b.recs.length, true); dv.setUint32(o + 4, 8 + b.recs.length * rs, true); o += 8;
    for (const r of b.recs) { w16(o, r); o += rs; }
  }
  w16(offs.lines, B.lines); w16(offs.spheres, B.spheres);
  for (let i = 0; i < B.textures.length; i++) dv.setUint32(offs.textures + i * 4, B.textures[i], true);
  return out;
}
// the faces (and lines and spheres) picked, made free of the rest: every point they share with something not picked is
// doubled, so they can move without pulling the faces around them. Returns the new model and the points that move.
function detachParts(bytes, sel) {
  const B = bodyParts(bytes), N = B.points.length / 4, nvOf = t => (t & 0x8000) ? 4 : 3;
  const inUse = new Uint8Array(N), outUse = new Uint8Array(N);
  B.polys.forEach((p, i) => { const u = sel.polys.has(i) ? inUse : outUse; for (let k = 0; k < nvOf(p.type); k++) u[p.words[k]] = 1; });
  for (let i = 0; i < B.lines.length / 4; i++) { const u = sel.lines.has(i) ? inUse : outUse; u[B.lines[i * 4 + 2]] = 1; u[B.lines[i * 4 + 3]] = 1; }
  for (let i = 0; i < B.spheres.length / 4; i++) (sel.spheres.has(i) ? inUse : outUse)[B.spheres[i * 4 + 2]] = 1;
  const moving = []; for (let p = 0; p < N; p++) if (inUse[p]) moving.push(p);
  const shared = moving.filter(p => outUse[p]);
  if (!shared.length) return { bytes, moving };
  if (N + shared.length > MAX_BODY_POINTS) return { bytes, moving, full: true };   // past what the game draws: it stays joined
  // each group's points stay together: its own first, then its doubles
  const G = B.groups.length ? Array.from({ length: B.groups.length / 4 }, (_, g) => ({ parent: B.groups[g * 4], org: B.groups[g * 4 + 1], nb: B.groups[g * 4 + 2], nbN: B.groups[g * 4 + 3] })) : [{ parent: 0, org: 0, nb: N, nbN: N }];
  const groupOf = new Int32Array(N); { let p = 0; G.forEach((g, gi) => { for (let k = 0; k < g.nb && p < N; k++, p++) groupOf[p] = gi; }); }
  const byGroup = G.map(() => []); for (const p of shared) byGroup[groupOf[p]].push(p);
  const oldToNew = new Int32Array(N), dup = new Map(), order = [];
  { let p = 0, at = 0; G.forEach((g, gi) => { for (let k = 0; k < g.nb && p < N; k++, p++) { oldToNew[p] = at++; order.push(p); } for (const q of byGroup[gi]) { dup.set(q, at++); order.push(q); } }); }
  const M = order.length, pts = new Int16Array(M * 4), nrm = new Int16Array(M * 4), hasN = B.normals.length / 4 >= N;
  order.forEach((p, i) => { pts.set(B.points.subarray(p * 4, p * 4 + 4), i * 4); if (hasN) nrm.set(B.normals.subarray(p * 4, p * 4 + 4), i * 4); });
  if (B.groups.length) G.forEach((g, gi) => { B.groups[gi * 4 + 1] = gi ? oldToNew[g.org] : g.org; B.groups[gi * 4 + 2] = g.nb + byGroup[gi].length; B.groups[gi * 4 + 3] = g.nbN + (g.nbN === g.nb ? byGroup[gi].length : 0); });
  const mapIn = v => dup.has(v) ? dup.get(v) : oldToNew[v];
  B.polys.forEach((p, i) => {
    const f = sel.polys.has(i) ? mapIn : v => oldToNew[v], w = p.words = p.words.slice();
    for (let k = 0; k < nvOf(p.type); k++) w[k] = f(w[k]);
    w[5] = w[5] < N ? f(w[5]) : w[5] - N + M;   // its normal: a point's, or past the points a face normal
  });
  for (let i = 0; i < B.lines.length / 4; i++) { const f = sel.lines.has(i) ? mapIn : v => oldToNew[v]; B.lines[i * 4 + 2] = f(B.lines[i * 4 + 2]); B.lines[i * 4 + 3] = f(B.lines[i * 4 + 3]); }
  for (let i = 0; i < B.spheres.length / 4; i++) { const f = sel.spheres.has(i) ? mapIn : v => oldToNew[v]; B.spheres[i * 4 + 2] = f(B.spheres[i * 4 + 2]); }
  B.points = pts; if (hasN) B.normals = nrm;
  const out = encodeBody(B), both = [...shared.map(p => oldToNew[p]), ...shared.map(p => dup.get(p))];
  return { bytes: moveBodyPoints(out, both, [0, 0, 0]), moving: moving.map(mapIn) };
}
var objEdit = { on: false, src: null, d: null, n: -1, layers: null, body: null, picked: new Set(), layer: null, hover: null, hidden: new Set(),
  mesh: null, hoverMesh: null, shownIdx: null, entry: null, start: null, startBody: null, c0: null, cur: null };
const oblBytes = (isle, n) => hqrEntryData(isle.obl[n]);
const editInstance = () => objEdit.src ? objEdit.src.instance() : null;
const editBytes = () => objEdit.cur || objEdit.src.bytes();
const sameBytes = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => v === b[i]);
// a model as the .OBL file has it (before any change made here)
function oblOriginal(isle, n) {
  const e = isle.obl && isle.obl[n]; if (!e || e.empty || e.error || e.added) return null;   // one added here has no file version
  if (!e.orig) e.orig = e.method === 0 ? e.raw.slice(0, e.size) : lzDecode(e.raw, e.size, e.method);
  return e.orig;
}
// new bytes for an island model: every copy redrawn; the .OBL counts as changed unless the model is back as the file has it
function setOblModel(isle, n, bytes) {
  isle.obl[n].data = bytes; const dirty = isle.oblDirty || (isle.oblDirty = new Set());
  if (sameBytes(bytes, oblOriginal(isle, n))) dirty.delete(n); else dirty.add(n);
  refreshIsleModel(isle, n);
}
// a character's model (BODY.HQR) edited where it stands on the island, on one of the actors wearing it: the island
// editor's own tools (its pieces, colours and bones as layers, the gizmo, scale, delete); a change goes to BODY.HQR, so
// every actor wearing that model changes (one step of the model history, in the one Ctrl+Z order)
function actorModelSrc(isle, sc, index) {
  const o = sc && sc.actors && sc.actors[index], m = o && !(o.flags & SPRITE_3D) ? actorModel(o) : null; if (!m) return null;
  const it = state.list.find(x => x.isBody && x.archive && /^BODY/i.test(x.archive.name) && x.entry.index === m.bodyNum); if (!it) return null;
  const key = modelKey(it), grp = () => isleLayers.actors && isleLayers.actors.children.find(g => g.userData && g.userData.scene === sc && g.userData.actor && g.userData.actor.index === index) || null;
  return { kind: 'body', n: -1, bodyNum: m.bodyNum, title: `Character model ${m.bodyNum}`, file: `BODY.HQR #${m.bodyNum} (worn by actor ${index} of scene ${sc.num})`,
    note: 'A character model: every actor wearing it changes (BODY.HQR). Edited here at its rest pose.',
    bytes: () => hqrEntryData(it.entry), original: () => entryOriginal(it.entry),
    instance: () => (state.isleShown === isle ? grp() : null),
    copies: () => (isleLayers.actors ? isleLayers.actors.children.filter(g => { const a = g.userData && g.userData.actor, s2 = g.userData && g.userData.scene, o2 = a && s2 && !a.hero && s2.actors[a.index]; return o2 && !(o2.flags & SPRITE_3D) && (actorModel(o2) || {}).bodyNum === m.bodyNum; }).length : 1),
    commit: (before, after, label) => {
      if (!modelEdit.orig.has(key)) modelEdit.orig.set(key, before.slice());
      it.entry.data = after; modelEdit.undo.push({ label, it, before, after }); modelEdit.redo.length = 0; modelEdit.unsaved = true; markDirty(true);
      refreshCharacters(); setTimeout(objEditRefresh, 0);
    } };
}
function islandModelSrc(isle, d) {
  const n = d.body;
  return { kind: 'obl', n, title: `Model ${n}`, file: `model ${n} of ${isle.name}.OBL (models)`,
    bytes: () => oblBytes(isle, n), original: () => oblOriginal(isle, n),
    instance: () => (state.isleShown === isle && isleEdit.groupOf && isleEdit.groupOf.get(d)) || null,
    copies: () => { let c = 0; for (const s of isle.parsed.sections) for (const x of s.decors) if (x.body === n) c++; return c; },
    commit: (before, after, label) => { commitModelEdit(n, before, after, label); forkIfUnique(isle, d, n); } };
}
// points moved to new rest-pose places (model space); every other point follows its group's pivot; normals redone; the
// model's box (which the game and the objects' ZV boxes use) grows or shrinks with its points, keeping its margins
function placeBodyPoints(bytes, targets, keepNormals) {
  const out = bytes.slice(), dv = new DataView(out.buffer, out.byteOffset, out.byteLength), b = parseBody(out), h = b.header, G = b.groups.length ? b.groups : [{ nbPoints: h.nb_points, orgPoint: 0 }];
  const W0 = b.world, W = Float32Array.from(W0);
  let p = 0;
  G.forEach((g, gi) => {
    const org = gi > 0 ? g.orgPoint : -1;
    for (let k = 0; k < g.nbPoints && p < h.nb_points; k++, p++) {
      const t = targets.get(p);
      if (t) { W[p * 3] = t[0]; W[p * 3 + 1] = t[1]; W[p * 3 + 2] = t[2]; }
      else if (org >= 0) for (let a = 0; a < 3; a++) W[p * 3 + a] = W0[p * 3 + a] + (W[org * 3 + a] - W0[org * 3 + a]);
    }
  });
  // back to how the file keeps them: the first group as they are, the rest as offsets from their pivot point
  const c16 = v => Math.max(-32768, Math.min(32767, Math.round(v))), changed = new Set();
  p = 0;
  G.forEach((g, gi) => {
    const org = gi > 0 ? g.orgPoint : -1;
    for (let k = 0; k < g.nbPoints && p < h.nb_points; k++, p++)
      for (let a = 0; a < 3; a++) {
        const o = h.off_points + p * 8 + a * 2, v = c16(W[p * 3 + a] - (org >= 0 ? W[org * 3 + a] : 0));
        if (dv.getInt16(o, true) !== v) { dv.setInt16(o, v, true); changed.add(p); }
      }
  });
  if (!changed.size) return out;
  const ext = A => { const e = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]; for (let i = 0; i < h.nb_points; i++) for (let a = 0; a < 3; a++) { const v = A[i * 3 + a]; if (v < e[a * 2]) e[a * 2] = v; if (v > e[a * 2 + 1]) e[a * 2 + 1] = v; } return e; };
  const e0 = ext(W0), e1 = ext(W);
  for (let j = 0; j < 6; j++) dv.setInt32(8 + j * 4, h.bbox[j] + Math.round(e1[j] - e0[j]), true);   // XMin XMax YMin YMax ZMin ZMax
  return keepNormals ? out : moveBodyPoints(out, [...changed], [0, 0, 0]);
}
// a model's pieces: faces of one colour that touch (share a point, or a place: some models repeat a point for each face);
// a line or sphere goes with the piece its point is on. The game's models are welded, so a piece usually shares points
// with its neighbours; moving it pulls it free of them (detachParts).
function objPieces(body) {
  const n = body.polys.length, W = body.world, par = new Int32Array(n);
  for (let i = 0; i < n; i++) par[i] = i;
  const find = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; }, join = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
  const at = v => `${Math.round(W[v * 3])},${Math.round(W[v * 3 + 1])},${Math.round(W[v * 3 + 2])}`, first = new Map();
  body.polys.forEach((p, i) => { for (const v of p.verts) { const k = p.color + '|' + at(v); if (first.has(k)) join(i, first.get(k)); else first.set(k, i); } });
  const pieces = new Map(), get = r => { let P = pieces.get(r); if (!P) pieces.set(r, P = { polys: [], lines: [], spheres: [], pts: new Set(), cols: new Map() }); return P; };
  body.polys.forEach((p, i) => { const P = get('f' + find(i)); P.polys.push(i); for (const v of p.verts) P.pts.add(v); P.cols.set(p.color, (P.cols.get(p.color) || 0) + 1); });
  const onPiece = new Map(); for (const [r, P] of pieces) for (const v of P.pts) if (!onPiece.has(at(v))) onPiece.set(at(v), r);
  body.lines.forEach((l, i) => { const P = get(onPiece.get(at(l.p1)) || onPiece.get(at(l.p2)) || 'l' + i); P.lines.push(i); P.pts.add(l.p1); P.pts.add(l.p2); if (!P.cols.has(l.color)) P.cols.set(l.color, 0); });
  body.spheres.forEach((s, i) => { const P = get(onPiece.get(at(s.p)) || 's' + i); P.spheres.push(i); P.pts.add(s.p); if (!P.cols.has(s.color)) P.cols.set(s.color, 0); });
  return [...pieces.values()].sort((a, b) => b.polys.length - a.polys.length || b.pts.size - a.pts.size);
}
// what can be picked: the whole model, its pieces, its colours and (when it has more than one) its bone groups
function objLayers(body) {
  const N = body.header.nb_points, pg = body.pointGroup || new Uint16Array(N), byKey = new Map(), add = x => { byKey.set(x.key, x); return x; };
  const all = add({ key: 'all', kind: 'all', label: 'The whole model', col: null, faces: body.polys.length, points: [...Array(N).keys()], polys: body.polys.map((_, i) => i), lines: [], spheres: [] });
  const pieceKeyOfPoly = new Array(body.polys.length);
  const pieces = objPieces(body).map((P, i) => {
    const main = [...P.cols].sort((a, b) => b[1] - a[1])[0], pts = [...P.pts];
    const x = add({ key: 'piece:' + (P.polys.length ? 'f' + P.polys[0] : P.lines.length ? 'l' + P.lines[0] : 's' + P.spheres[0]), kind: 'piece', label: `Piece ${i + 1}`, col: main ? main[0] : null,
      faces: P.polys.length, points: pts, polys: P.polys, lines: P.lines, spheres: P.spheres, detach: true });
    for (const pi of P.polys) pieceKeyOfPoly[pi] = x.key;
    return x;
  });
  const cols = new Map(), col = c => { let L = cols.get(c); if (!L) cols.set(c, L = { key: 'colour:' + c, kind: 'colour', id: c, col: c, label: `Colour ${c & 255}`, faces: 0, pts: new Set(), polys: [], lines: [], spheres: [], detach: true }); return L; };   // the palette colour is the low byte
  body.polys.forEach((p, i) => { const L = col(p.color); L.faces++; L.polys.push(i); for (const v of p.verts) L.pts.add(v); });
  body.lines.forEach((l, i) => { const L = col(l.color); L.lines.push(i); L.pts.add(l.p1); L.pts.add(l.p2); });
  body.spheres.forEach((s, i) => { const L = col(s.color); L.spheres.push(i); L.pts.add(s.p); });
  const colours = [...cols.values()].sort((a, b) => b.faces - a.faces).map(L => { const { pts, ...rest } = L; return add({ ...rest, points: [...pts] }); });
  const same = new Map(); for (const L of colours) same.set(L.id & 255, (same.get(L.id & 255) || 0) + 1);
  for (const L of colours) if (same.get(L.id & 255) > 1) L.label += ` (${L.id >> 8})`;   // the same colour drawn two ways
  const groups = [];
  if (body.groups.length > 1) {
    body.groups.forEach((g, gi) => groups.push({ key: 'group:' + gi, kind: 'group', id: gi, parent: gi ? g.parent : -1, label: gi ? `Group ${gi}` : 'Root group', col: null, points: [], polys: [], lines: [], spheres: [] }));
    for (let p = 0; p < N; p++) (groups[pg[p]] || groups[0]).points.push(p);
    body.polys.forEach((p, i) => (groups[pg[p.verts[0]]] || groups[0]).polys.push(i));
    const depth = gi => { let d = 0, g = groups[gi]; while (g && g.parent >= 0 && d < 32) { d++; g = groups[g.parent]; } return d; };
    groups.forEach((g, gi) => { g.depth = depth(gi); g.faces = g.polys.length; add(g); });
  }
  return { all, pieces, colours, groups, byKey, pieceKeyOfPoly };
}
// what is picked, as one layer: its points (what moves) and faces (what is outlined)
function pickedLayer() {
  const L = objEdit.layers; if (!L || !objEdit.picked.size) return null;
  const items = [...objEdit.picked].map(k => L.byKey.get(k)).filter(Boolean); if (!items.length) return null;
  const pts = new Set(), polys = new Set(), lines = new Set(), spheres = new Set();
  for (const x of items) { for (const p of x.points) pts.add(p); for (const i of x.polys) polys.add(i); for (const i of x.lines || []) lines.add(i); for (const i of x.spheres || []) spheres.add(i); }
  return { key: items.map(x => x.key).join('|'), label: items.length === 1 ? items[0].label : `${items.length} parts`, points: [...pts], polys: [...polys],
    sel: { polys, lines, spheres }, detach: items.every(x => x.detach), items };
}
// what a move starts from: the model with what is picked pulled free of the rest (unless "keep it joined"), and the
// points that move
function moveStart() {
  const before = objEdit.src.bytes().slice(), L = objEdit.layer;
  if (!L.detach || opt('meJoined').checked) return { before, start: before, points: L.points };
  const r = detachParts(before, L.sel);
  if (r.full) status(`It stays joined to the faces around it: pulling it free would take the model past ${MAX_BODY_POINTS} points, the most the game draws.`);
  return { before, start: r.bytes, points: r.moving };
}
function setPicked(keys) {
  objEdit.preview = false;   // a pick: its outline and arrows again
  kitLight.sel = null;   // (a piece picked: not a light)
  if (lightEdit && lightEdit.focus === 'light' && selOfEdited(lightEdit.sel)) lightEdit.focus = 'object';
  const L = objEdit.layers; objEdit.picked = new Set(keys.filter(k => L && L.byKey.has(k))); objEdit.layer = pickedLayer();
  objEditMesh(); renderLayers(); updateEditPanel();
}
function togglePicked(key) { const s = new Set(objEdit.picked); if (s.has(key)) s.delete(key); else s.add(key); setPicked([...s]); }
function selectLayer(key) { setPicked(key ? [key] : []); }
// the outline of the picked faces (lit, and faintly through whatever is in front) and of the one under the mouse
const editHL = {
  fill: new THREE.MeshBasicMaterial({ color: 0xffb030, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
  edge: new THREE.LineBasicMaterial({ color: 0xffd060 }),
  through: new THREE.LineBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.3, depthTest: false }),
  hover: new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false }),
};
function disposeGroup(m) { if (!m) return; if (m.parent) m.parent.remove(m); m.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
function highlightOf(body, idx, picked) {
  const grp = new THREE.Group(); if (!idx.length) return grp;
  const sub = { ...body, polys: idx.map(i => body.polys[i]), lines: [], spheres: [] };
  for (let k = 0; k < 2; k++) {
    const geo = buildGeometry(sub, k === 1); if (!geo) continue;
    if (picked) { const f = new THREE.Mesh(geo, editHL.fill); f.renderOrder = 21; grp.add(f); }
    const eg = new THREE.EdgesGeometry(geo, 1);
    const a = new THREE.LineSegments(eg, picked ? editHL.edge : editHL.hover); a.renderOrder = 22; grp.add(a);
    if (picked) { const b = new THREE.LineSegments(eg.clone(), editHL.through); b.renderOrder = 23; grp.add(b); }
    if (!picked) geo.dispose();
  }
  return grp;
}
function placeLike(m, g) { m.position.copy(g.position); m.quaternion.copy(g.quaternion); m.scale.copy(g.scale); g.parent.add(m); }
// the model as you edit it, in the object's place (the object itself hidden meanwhile), without the parts you hid,
// with what is picked outlined
function objEditMesh() {
  const g = editInstance(); if (!g) return;
  disposeGroup(objEdit.mesh); objEdit.mesh = null; setHover(null, true);
  const body = parseBody(editBytes()), L = objEdit.layers, hid = new Set(), hidPts = new Set();
  for (const k of objEdit.hidden) { const x = L && L.byKey.get(k); if (x) { for (const i of x.polys) hid.add(i); if (x.kind !== 'piece' || !x.polys.length) for (const p of x.points) hidPts.add(p); } }
  const shownIdx = [], polys = [];
  body.polys.forEach((p, i) => { if (!hid.has(i)) { polys.push(p); shownIdx.push(i); } });
  const shown = { ...body, polys, lines: body.lines.filter(l => !hidPts.has(l.p1)), spheres: body.spheres.filter(s => !hidPts.has(s.p)) };
  const m = new THREE.Group();
  for (let k = 0; k < 2; k++) { const geo = buildGeometry(shown, k === 1); if (geo) { const mesh = new THREE.Mesh(geo, isleObjMat[k]); mesh.userData.editMesh = true; mesh.layers.enable(1); m.add(mesh); } }
  if (objEdit.layer) { const hl = highlightOf(body, objEdit.layer.polys.filter(i => !hid.has(i)), true); hl.userData.editHighlight = true; hl.visible = !objEdit.preview; m.add(hl); }
  placeLike(m, g); g.visible = false;
  objEdit.mesh = m; objEdit.shownIdx = shownIdx;
}
function setHover(key, force) {
  if (!force && key === objEdit.hover) return;
  disposeGroup(objEdit.hoverMesh); objEdit.hoverMesh = null; objEdit.hover = key;
  const g = editInstance(), x = key && objEdit.layers ? objEdit.layers.byKey.get(key) : null;
  document.querySelectorAll('#layersList .ly-row.hov').forEach(r => r.classList.remove('hov'));
  if (!g || !x || !objEdit.body) return;
  const row = document.querySelector(`#layersList .ly-row[data-k="${key}"]`); if (row) row.classList.add('hov');
  if (objEdit.picked.has(key) && objEdit.picked.size === 1) return;
  const hm = highlightOf(objEdit.body, x.polys.filter(i => !objEdit.hidden.size || objEdit.shownIdx.includes(i)), false);
  placeLike(hm, g); objEdit.hoverMesh = hm;
}
// the face of the model under the mouse (its index in the model), or null
function editHit(e) {
  if (!objEdit.mesh) return null;
  isleRay(e);
  const hit = raycaster.intersectObject(objEdit.mesh, true).find(h => h.object.userData.editMesh); if (!hit) return null;
  const pf = hit.object.geometry.userData.polyOf, pi = pf ? objEdit.shownIdx[pf[hit.faceIndex]] : undefined;
  return pi === undefined ? null : pi;
}
const editKeyOf = (pi, alt, ctrl) => ctrl ? facesKey([pi]) : alt ? 'colour:' + objEdit.body.polys[pi].color : objEdit.layers.pieceKeyOfPoly[pi];
// some faces as one pickable item (made when first wanted): a single face (Ctrl+click), or a look's faces (Pick them)
function facesKey(list) {
  const L = objEdit.layers, body = objEdit.body, polys = [...new Set(list)].filter(i => body.polys[i]).sort((a, b) => a - b), key = 'faces:' + faceKeyOf(polys).slice(2);
  if (!L.byKey.has(key)) { const pts = new Set(); for (const i of polys) for (const v of body.polys[i].verts) pts.add(v);
    L.byKey.set(key, { key, kind: 'faces', label: polys.length === 1 ? `Face ${polys[0]}` : `${polys.length} faces`, col: polys.length ? body.polys[polys[0]].color : null, faces: polys.length, points: [...pts], polys, lines: [], spheres: [], detach: true }); }
  return key;
}
// clicking the model: the piece there (Alt: its colour; Shift: added to what is picked, or taken out); nothing there: nothing picked
function objEditClick(e) {
  const pi = editHit(e);
  if (pi === null) {
    const hit = isleLayers.objects && raycaster.intersectObject(isleLayers.objects, true).find(h => { let g = h.object; while (g && !(g.userData && g.userData.decor)) g = g.parent; return g && g.visible; });
    if (hit) {   // another object: this model is done (its changes stay), that one picked
      let g = hit.object; while (g && !(g.userData && g.userData.decor)) g = g.parent;
      const was = objEdit.src ? objEdit.src.title.toLowerCase() : 'the model'; exitObjEdit(); lightEdit.focus = 'object'; selectDecor(g.userData.decor);
      status(`Done editing ${was} (your changes stay; Ctrl+Z still takes them back). Picked model ${g.userData.decor.body}.`); return;
    }
    if (!e.shiftKey) setPicked([]); return;
  }
  const key = editKeyOf(pi, e.altKey, e.ctrlKey || e.metaKey);
  if (e.shiftKey) togglePicked(key); else setPicked([key]);
}
renderer.domElement.addEventListener('pointermove', e => {
  if (!objEdit.on || e.buttons || gzDragging()) return;
  if (objEdit.preview) { setHover(null); return; }
  if (gzAxis() !== null) { setHover(null); return; }
  const pi = editHit(e); setHover(pi === null ? null : editKeyOf(pi, e.altKey));
});
// the sidebar: the model's parts instead of the file's entries
function renderLayers() {
  const on = objEdit.on;
  opt('layersList').hidden = !on;
  if (!on) { opt('layersList').innerHTML = ''; return; }
  const L = objEdit.layers; if (!L) return;
  const pal = (enhU.uPalOrig.value && enhU.uPalOrig.value.image && enhU.uPalOrig.value.image.data) || (isleTex.pal.image && isleTex.pal.image.data);
  const sw = c => { c &= 255; const i = Math.min(c + 8, c | 15) * 4; return pal ? `rgb(${pal[i]},${pal[i + 1]},${pal[i + 2]})` : '#888'; };
  const row = x => `<div class="ly-row${objEdit.picked.has(x.key) ? ' on' : ''}" data-k="${x.key}" style="padding-left:${4 + (x.depth || 0) * 12}px">`
    + (x.kind === 'all' ? '<span class="ly-sw" style="visibility:hidden"></span>' : `<input type="checkbox" data-vis="${x.key}"${objEdit.hidden.has(x.key) ? '' : ' checked'} title="Show or hide it while you edit">`)
    + (x.col !== null && x.col !== undefined ? `<span class="ly-sw" style="background:${sw(x.col)}"></span>` : '')
    + `<span class="ly-name">${x.label}</span><span class="ly-n">${x.faces} face${x.faces === 1 ? '' : 's'}</span></div>`;
  opt('layersList').innerHTML = row(L.all)
    + `<div class="ly-h">Pieces · ${L.pieces.length}</div>` + L.pieces.map(row).join('') + kitLightRows()
    + `<div class="ly-h">Colours · ${L.colours.length}</div>` + L.colours.map(row).join('')
    + (L.groups.length ? `<div class="ly-h">Bone groups · ${L.groups.length}</div>` + L.groups.map(row).join('') : '');
  updateOblSave();
}
function updateOblSave() {
  const isle = state.isleShown, n = isle && isle.oblDirty ? isle.oblDirty.size : 0, name = isle ? (isle.oblName || isle.name + '.OBL').split(/[\\/]/).pop() : '.OBL';
  for (const id of ['ipOblSave', 'meSave']) { const b = opt(id); if (!b) continue; b.disabled = !n; b.textContent = n ? `Save ${name} · ${n} model${n > 1 ? 's' : ''}` : `Save ${name}`; }
  opt('ipOblSave').hidden = !n;
}
// the Objects panel while editing: what you edit, what is picked, how to work, and the ways out
function updateEditPanel() {
  const on = objEdit.on && !!objEdit.src;
  opt('ipObjects').classList.toggle('editing', on); opt('ipModelEdit').hidden = !on;
  if (typeof updateKitPanel === 'function') updateKitPanel();
  if (!on) return;
  const src = objEdit.src, lay = objEdit.layer, c = src.copies ? src.copies() : 1, now = src.bytes(), orig = src.original ? src.original() : null;
  opt('meTitle').textContent = `Editing ${src.title.toLowerCase()}`;
  opt('meFile').textContent = src.file || '';
  const pk = opt('mePicked'); pk.classList.toggle('on', !!lay);
  pk.textContent = lay ? `Picked: ${lay.label} · ${lay.polys.length} face${lay.polys.length === 1 ? '' : 's'}` : 'Nothing picked yet: click a piece of the model.';
  const unq = src.kind === 'obl' && objEdit.d && state.isleShown && (s0 => !!s0 && uniqObjs.has(decorKey(state.isleShown, s0, objEdit.d)))(secOfDecor(state.isleShown.parsed, objEdit.d));
  opt('meCopies').textContent = src.note || (c > 1 ? (unq ? `Its shape is still shared with ${c - 1} other cop${c === 2 ? 'y' : 'ies'}: your first change to its parts gives it a model of its own.` : `Its shape: all ${c} copies on the island change together.`) : src.kind === 'obl' ? 'Only this object uses its shape.' : '');
  const changed = !sameBytes(now, objEdit.entry);
  opt('meDiscard').disabled = !changed;
  opt('meOriginal').hidden = !orig || sameBytes(now, orig) || sameBytes(objEdit.entry, orig);
  updateMeMat(); updateMeLights(); updateBadges(); placeLightBox();
  opt('meState').textContent = changed ? 'Changed since you started editing.' : orig && !sameBytes(now, orig) ? 'Already changed before (not as the file has it).' : 'Unchanged.';
  updateOblSave();
}
function selectLayerRow(e) {
  const lr = e.target.closest('[data-light]'); if (lr) { const t = kitEditPart(); if (t) kitLightPick(t.pl, t.p, +lr.dataset.light, true); return; }
  const vis = e.target.closest('input[data-vis]');
  if (vis) { const k = vis.dataset.vis; if (vis.checked) objEdit.hidden.delete(k); else objEdit.hidden.add(k); objEditMesh(); return; }
  const row = e.target.closest('.ly-row'); if (!row) return;
  const k = row.dataset.k;
  if (e.shiftKey) togglePicked(k); else setPicked(objEdit.picked.size === 1 && objEdit.picked.has(k) ? [] : [k]);
}
function objEditRefresh() {
  if (!objEdit.on) return;
  if (state.mode !== 'isle' || !state.isleShown || !editInstance()) { exitObjEdit(); return; }
  objEdit.body = parseBody(editBytes()); objEdit.layers = objLayers(objEdit.body);
  objEdit.picked = new Set([...objEdit.picked].filter(k => objEdit.layers.byKey.has(k))); objEdit.layer = pickedLayer();
  objEditMesh(); renderLayers(); updateEditPanel();
}
function startObjEdit(src, d) {
  objEdit.preview = false;
  if (objEdit.on) exitObjEdit();
  if (isleLayers.pick) { islandRoot.remove(isleLayers.pick); isleLayers.pick = null; }
  Object.assign(objEdit, { on: true, src, d: d || null, n: src.n ?? -1, picked: new Set(), layer: null, hover: null, cur: null, start: null, entry: src.bytes().slice() });
  objEdit.hidden.clear();
  updateSelHelper(); objEditRefresh();
  status(`Editing ${src.title.toLowerCase()}: point at it to see its pieces, click one to pick it. Done keeps your changes; Discard drops them.`);
}
function enterObjEdit() {
  const isle = state.isleShown, d = isleEdit.sel;
  if (!isle || !d || !isle.obl || !isleBody(isle, d.body)) { status('Pick an object (Objects tool) whose model is in the .OBL.', true); return; }
  startObjEdit(islandModelSrc(isle, d), d);
}
function exitObjEdit() {
  setTimeout(() => { if (typeof updateInspector === 'function') updateInspector(); }, 0);   // the light section back to its place
  const g = objEdit.src ? editInstance() : null;
  disposeGroup(objEdit.mesh); objEdit.mesh = null; disposeGroup(objEdit.hoverMesh); objEdit.hoverMesh = null; objEdit.hover = null;
  if (g) g.visible = true;
  objEdit.on = false; objEdit.layer = null; objEdit.picked = new Set(); objEdit.cur = null; objEdit.start = null; objEdit.src = null; objEdit.layers = null;
  renderLayers(); updateEditPanel(); updateSelHelper();
}
// Discard: the model as it was when you started editing it (one step: Ctrl+Z brings your changes back)
function discardObjEdit() {
  const src = objEdit.src; if (!objEdit.on || !src) return;
  const now = src.bytes(), title = src.title.toLowerCase();
  if (!sameBytes(now, objEdit.entry)) src.commit(now.slice(), objEdit.entry.slice(), `discarded the changes to ${title}`);
  exitObjEdit(); status(`Discarded your changes to ${title} (Ctrl+Z brings them back).`);
}
// Make this one unique: the object gets its own copy of the model (a new model at the end of the .OBL) and the editing
// goes on there. Changes already made while editing go with it; the other copies go back to how they were. One undo step.
function makeModelUnique() {
  const isle = state.isleShown, src = objEdit.src, d = objEdit.d;
  if (!objEdit.on || !src || src.kind !== 'obl' || !d || !isle || !isle.obl) return;
  const n = src.n, nn = isle.obl.length, sec = secOfDecor(isle.parsed, d); if (!sec) return;
  if (nn > 65535) { status('The .OBL is full (65,536 models).', true); return; }
  const cur = src.bytes().slice(), was = objEdit.entry.slice(), shared = !sameBytes(cur, was);
  const entry = { index: nn, added: true, data: cur, size: cur.length, method: isle.obl[n].method || 2 };
  const touch = new Map(); snapSection(touch, sec, 'decors');
  exitObjEdit();
  isle.obl.push(entry); (isle.oblDirty || (isle.oblDirty = new Set())).add(nn);
  if (shared) setOblModel(isle, n, was);
  d.body = nn; rebox(isle, d); buildIsleObjects(isle);
  const h = isleHist(isle);
  h.undo.push({ label: `made model ${n} unique for one object (model ${nn})`, list: [{ sec, before: touch.get(sec), after: { decors: sec.decors.map(cloneDecor) } }],
    oblAdd: { n: nn, entry }, model: shared ? { n, before: cur, after: was } : undefined });
  h.redo.length = 0; h.dirty.add(sec); isle.unsaved = true;
  isleEdit.sel = d; startObjEdit(islandModelSrc(isle, d), d); objEdit.entry = was; updateEditPanel(); updateIsleUi();
  status(`This object now has its own model ${nn} (a copy of model ${n}); your edits change only it${shared ? ', and the other copies are back as they were' : ''}. It is kept in the project.`);
}
function revertObjEdit() {
  const src = objEdit.src, orig = src && src.original ? src.original() : null; if (!orig) return;
  src.commit(src.bytes().slice(), orig.slice(), `put ${src.title.toLowerCase()} back as the file has it`);
}
// a model changed: every copy on the island takes it (their looks and glows set up again, their ZV boxes follow its box)
function refreshIsleModel(isle, n) {
  if (mThumbs) mThumbs.url.delete(n);
  if (isle.bodies) isle.bodies.delete(n);
  if (isle.lampSpots) for (const k of [...isle.lampSpots.keys()]) if (k.startsWith(n + ':')) isle.lampSpots.delete(k);
  const bm = isleBody(isle, n);
  for (const [d, g] of isleEdit.groupOf) {
    if (d.body !== n) continue;
    setLook(g, null); styled.delete(g); glowNow.delete(g); delete g.userData.wholeInfo;
    for (const m of g.children.filter(c => c.isMesh)) g.remove(m);
    if (bm) for (let k = 0; k < 2; k++) if (bm.g[k]) g.add(new THREE.Mesh(bm.g[k], isleObjMat[k]));
  }
  const h = isleHist(isle); let boxed = false;
  if (bm) for (const sec of isle.parsed.sections) for (const d of sec.decors) {
    if (d.body !== n) continue;
    const was = String(d.box); rebox(isle, d);
    if (String(d.box) !== was) { h.dirty.add(sec); isle.unsaved = true; boxed = true; }
  }
  if (boxed) rebuildIsleBoxes(isle);
  looksVer++; lookCache = null; updateSelHelper();
}
function commitModelEdit(n, before, after, label) {
  const isle = state.isleShown, h = isleHist(isle); markDirty(true);
  h.undo.push({ label, model: { n, before, after } }); h.redo.length = 0;
  setOblModel(isle, n, after); objEditRefresh(); updateIsleUi(); status(`${label[0].toUpperCase()}${label.slice(1)} (every copy of it; Ctrl+Z takes it back)`);
}
// where the picked points go: moved by dm (model space), or turned by yaw about their middle
function partCentroid(body, L) {
  const c = [0, 0, 0]; if (!L || !L.points.length) return c;
  for (const p of L.points) for (let a = 0; a < 3; a++) c[a] += body.world[p * 3 + a];
  return c.map(v => v / L.points.length);
}
function partTargets(body, L, dm, yaw, c) {
  const W = body.world, out = new Map(), cs = Math.cos(yaw || 0), sn = Math.sin(yaw || 0);
  for (const p of L.points) {
    if (yaw) { const x = W[p * 3] - c[0], z = W[p * 3 + 2] - c[2]; out.set(p, [c[0] + x * cs + z * sn, W[p * 3 + 1], c[2] - x * sn + z * cs]); }
    else out.set(p, [W[p * 3] + dm.x, W[p * 3 + 1] + dm.y, W[p * 3 + 2] + dm.z]);
  }
  return out;
}
