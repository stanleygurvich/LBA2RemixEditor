// Lays a generated piece of land (TerrainGen.generate's result) into the island: its heights on every copy of each vertex
// (sections share their edges), each square painted with its kind as the game lays its ground (paintKindSquare), the
// edges between kinds softened (grass edges, shore corners), the light baked from the new slopes, all as one undo step.
// Sections it needs and the island lacks are added (as open water first).
//
// window.terrainApply(L, g, { gx0, gz0, clearAdded, label }) → { sections, painted, cleared }
//   gx0, gz0: where the piece's corner lands, in island squares (a section is 64)
//   clearAdded: also turn every other added section back to open sea (keeping the vertices it shares with the island's own)
//   replaceOverlap (default on): land made here before (in added sections) that runs into the piece goes whole, its part
//     outside the piece too, and what stood on it (no cut-off halves of an old island left at the piece's edge)
//   keepOriginal (default on): the island's own sections (the game's ground) are never touched, nor the edges they share
//   plantBodies: { tree: [models], bush: [models] } — the island's own models to plant where the generator put trees and
//     bushes (the objects already standing in the piece's added sections go first: a new piece replaces an old one)
window.terrainApply = (L, g, o) => {
  const isle = L.state.isleShown, P = isle.parsed, touch = new Map(), touched = new Set();
  const { nx, nz } = g, W = nx + 1, gx0 = o.gx0, gz0 = o.gz0, gx1 = gx0 + nx, gz1 = gz0 + nz;
  const inPiece = (gx, gz) => gx >= gx0 && gx <= gx1 && gz >= gz0 && gz <= gz1;
  const SEA0 = o.sea ?? -300;
  for (let cz = Math.floor(gz0 / 64); cz <= Math.floor((gz1 - 1) / 64); cz++) for (let cx = Math.floor(gx0 / 64); cx <= Math.floor((gx1 - 1) / 64); cx++)
    if (!L.sectionAt(P, cx, cz)) {   // a section it needs: open water first (the sea floor; its edges at its neighbours' heights)
      const ns = L.isleAddSection(isle, cx, cz);
      for (let k = 0; k < 4225; k++) { const vs = L.vertexSections(P, cx * 64 + k % 65, cz * 64 + Math.floor(k / 65)), other = vs.find(([s2]) => s2 !== ns); ns.y[k] = other ? other[0].y[other[1]] : SEA0; }
    }
  const keep = o.keepOriginal !== false;
  const setY = (gx, gz, y) => { const vs = L.vertexSections(P, gx, gz); if (keep && vs.some(([s]) => !s.added)) return; for (const [sec, i] of vs) { if (sec.y[i] === y) continue; L.snapSection(touch, sec, 'y'); sec.y[i] = y; touched.add(sec); } };
  let cleared = 0; const SEA = o.sea ?? -300;
  // what was there before: every other added section back to the sea (its objects too)
  if (o.clearAdded) for (const sec of P.sections) {
    if (!sec.added) continue;
    if (sec.decors.length) { L.snapSection(touch, sec, 'decors'); sec.decors = []; touched.add(sec); }
    for (let k = 0; k < 4225; k++) { const gx = sec.cx * 64 + k % 65, gz = sec.cz * 64 + Math.floor(k / 65); if (inPiece(gx, gz)) continue;
      if (L.vertexSections(P, gx, gz).some(([s]) => !s.added)) continue;   // (an edge it shares with the island's own ground stays)
      if (sec.y[k] !== SEA) { setY(gx, gz, SEA); cleared++; } }
  }
  // land it runs into: an earlier piece's land (added sections only) touching the piece goes whole, its objects with it
  const outSq = new Set();
  if (o.replaceOverlap !== false) {
    const landAt = (gx, gz) => { const s = L.sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s || !s.added) return false; const x = gx - s.cx * 64, z = gz - s.cz * 64, k = z * 65 + x; return Math.max(s.y[k], s.y[k + 1], s.y[k + 65], s.y[k + 66]) > -12; };
    const st = [];
    for (let gz = gz0; gz < gz1; gz++) for (let gx = gx0; gx < gx1; gx++) if (landAt(gx, gz)) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = gx + dx, Z = gz + dz; if ((X < gx0 || X >= gx1 || Z < gz0 || Z >= gz1) && landAt(X, Z) && !outSq.has(X * 8192 + Z)) { outSq.add(X * 8192 + Z); st.push([X, Z]); } }
    while (st.length) { const [gx, gz] = st.pop(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = gx + dx, Z = gz + dz, k = X * 8192 + Z; if ((X < gx0 || X >= gx1 || Z < gz0 || Z >= gz1) && !outSq.has(k) && landAt(X, Z)) { outSq.add(k); st.push([X, Z]); } } }
    for (const k of outSq) { const gx = Math.floor(k / 8192), gz = k - gx * 8192; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (!inPiece(gx + a, gz + b)) setY(gx + a, gz + b, SEA); }
    for (const sec of P.sections) { if (!sec.added || !sec.decors.length) continue;
      const kd = sec.decors.filter(d => !outSq.has(Math.floor((sec.cx * 32768 + d.x) / 512) * 8192 + Math.floor((sec.cz * 32768 + d.z) / 512)));
      if (kd.length !== sec.decors.length) { L.snapSection(touch, sec, 'decors'); sec.decors = kd; L.renumber(sec); touched.add(sec); } }
  }
  // the heights
  for (let z = 0; z <= nz; z++) for (let x = 0; x <= nx; x++) setY(gx0 + x, gz0 + z, Math.max(-32000, Math.min(32000, Math.round(g.h[z * W + x]))));
  // the cleared sections' squares: under the water nothing, any land left at their edges laid by its slope
  if (o.clearAdded) for (const sec of P.sections) { if (!sec.added) continue;
    for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) { const gx = sec.cx * 64 + x, gz = sec.cz * 64 + z; if (inPiece(gx, gz) && inPiece(gx + 1, gz + 1)) continue;
      const k = z * 65 + x, mx = Math.max(sec.y[k], sec.y[k + 1], sec.y[k + 65], sec.y[k + 66]), wi = (z * 64 + x) * 2;
      if (mx <= -12) { if (sec.grd[wi] || sec.grd[wi + 1]) { L.snapSection(touch, sec, 'grd'); sec.grd[wi] = 0; sec.grd[wi + 1] = 0; touched.add(sec); } }
      else if (L.paintKindSquare(sec, x, z, 'auto', touch)) touched.add(sec); } }
  for (const k of outSq) { const gx = Math.floor(k / 8192), gz = k - gx * 8192, sec = L.sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!sec) continue;   // the old land's squares: water now
    const x = gx - sec.cx * 64, z = gz - sec.cz * 64, q = z * 65 + x, wi = (z * 64 + x) * 2, mx = Math.max(sec.y[q], sec.y[q + 1], sec.y[q + 65], sec.y[q + 66]);
    if (mx <= -12) { if (sec.grd[wi] || sec.grd[wi + 1]) { L.snapSection(touch, sec, 'grd'); sec.grd[wi] = 0; sec.grd[wi + 1] = 0; touched.add(sec); } } else if (L.paintKindSquare(sec, x, z, 'auto', touch)) touched.add(sec); }
  // the kinds
  let painted = 0;
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const gx = gx0 + x, gz = gz0 + z, sec = L.sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!sec || (keep && !sec.added)) continue;
    const lx = gx - sec.cx * 64, lz = gz - sec.cz * 64, wi = (lz * 64 + lx) * 2, kind = g.KINDS[g.kind[z * nx + x]];
    if (kind === 'none') { if (sec.grd[wi] || sec.grd[wi + 1]) { L.snapSection(touch, sec, 'grd'); sec.grd[wi] = 0; sec.grd[wi + 1] = 0; touched.add(sec); } continue; }
    if (L.paintKindSquare(sec, lx, lz, kind, touch)) { touched.add(sec); painted++; }
  }
  L.grassEdgesAround(P, gx0, gz0, gx1 - 1, gz1 - 1, touch, touched, keep);
  // the light, from the slopes (each section by its own sun)
  for (const sec of touched) { L.lightFitOf(P, sec);
    for (let k = 0; k < 4225; k++) { const v = L.slopeLight(P, sec, sec.cx * 64 + k % 65, sec.cz * 64 + Math.floor(k / 65)); if ((sec.lum[k] & 15) !== v) { L.snapSection(touch, sec, 'lum'); sec.lum[k] = (sec.lum[k] & 0xf0) | v; } } }
  // plants: the island's own trees and bushes, each on the ground where the generator put it, turned any way
  let planted = 0;
  if (o.plantBodies && g.plants) {
    for (const sec of P.sections) { if (!sec.added) continue; const keepD = sec.decors.filter(d => !inPiece(Math.floor((sec.cx * 64 * 512 + d.x) / 512), Math.floor((sec.cz * 64 * 512 + d.z) / 512)));
      if (keepD.length !== sec.decors.length) { L.snapSection(touch, sec, 'decors'); sec.decors = keepD; L.renumber(sec); touched.add(sec); } }
    let h = (o.seed ?? 1) * 7919;
    const rnd = () => { h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9) | 0; return (h >>> 0) / 4294967296; };
    for (const pl of g.plants) {
      const bodies = o.plantBodies[pl.k]; if (!bodies || !bodies.length) continue;
      const wx = (gx0 + pl.x) * 512, wz = (gz0 + pl.z) * 512, sec = L.sectionAt(P, Math.floor(wx / 32768), Math.floor(wz / 32768));
      if (!sec || (keep && !sec.added) || sec.decors.length >= 150) continue;
      const y = L.groundHeight(P, wx, wz); if (y === null || y < 20) continue;
      L.snapSection(touch, sec, 'decors');
      const d = { index: sec.decors.length, body: bodies[Math.floor(rnd() * bodies.length)], x: Math.round(wx - sec.cx * 32768), y: Math.round(y) - 20, z: Math.round(wz - sec.cz * 32768), codeJeu: 0, beta: Math.floor(rnd() * 4096), numvar: 0, box: [0, 0, 0, 0, 0, 0], raw: null };
      sec.decors.push(d); L.rebox(isle, d); touched.add(sec); planted++;
    }
  }
  for (const sec of touched) L.rebuildSectionMesh(sec);
  if (o.clearAdded || planted || o.plantBodies || outSq.size) L.buildIsleObjects(isle);
  L.commitIsleEdit(touch, o.label || 'generated land');
  return { sections: touched.size, painted, cleared, planted, replaced: outSq.size };
};
