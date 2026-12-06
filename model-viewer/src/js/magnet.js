/* --- The magnet: while you drag the arrows, what you drag snaps so its box sits flush against (or level with) the boxes of
   what is near it: the model's other pieces, objects, kit parts. Guide lines show the plane it snapped to. The grid is its
   own snapping; Alt drags freely; the Magnet button turns it off. --- */
const magnetGuide = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.95 }));
magnetGuide.renderOrder = 40; magnetGuide.frustumCulled = false; magnetGuide.visible = false; scene.add(magnetGuide);
const boxOf = o => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); return b.isEmpty() ? null : b; };
function magnetStart() {
  gz.mag = null; if (!moveCfg.magnet || gz.turning || gz.scaling || state.mode !== 'isle') return;
  const isle = state.isleShown; if (!isle) return;
  let box = null; const skip = new Set(), targets = [];
  if (gz.kind === 'part') {
    const g = editInstance(), B = objEdit.startBody, L = objEdit.move; if (!g || !B || !L || !L.points.length) return;
    const mine = new Set(L.points); box = new THREE.Box3(); const v = new THREE.Vector3();
    for (const i of mine) box.expandByPoint(v.set(B.world[i * 3], B.world[i * 3 + 1], B.world[i * 3 + 2]).applyMatrix4(g.matrixWorld));
    for (const x of objEdit.layers.byKey.values()) {   // the model's other pieces
      if (x.kind !== 'piece' || !x.points.length || x.points.some(i => mine.has(i))) continue;
      const b = new THREE.Box3(); for (const i of x.points) b.expandByPoint(v.set(B.world[i * 3], B.world[i * 3 + 1], B.world[i * 3 + 2]).applyMatrix4(g.matrixWorld)); targets.push(b);
    }
    skip.add(g); if (objEdit.mesh) skip.add(objEdit.mesh);
  } else if (gz.kind === 'object' && gz.d) { const g = isleEdit.groupOf.get(gz.d); if (!g) return; box = boxOf(g); skip.add(g); }
  else if (gz.kind === 'kitpart') {
    const pg = kitPartGroup(); if (!pg) return; box = boxOf(pg); skip.add(pg);
    for (const c of pg.parent.children) if (c !== pg && c.visible) { const b = boxOf(c); if (b) targets.push(b); }
  } else if (gz.kind === 'kit') { const t = kitTarget(), g = t && kitEdit.groupOf.get(t.o.id); if (!g) return; box = boxOf(g); skip.add(g); }
  else return;
  if (!box) return;
  // what is near: objects and kit parts within reach of it
  const c = box.getCenter(new THREE.Vector3()), reach = Math.max(6000, box.getSize(new THREE.Vector3()).length() * 2);
  const near = g => { const p = g.getWorldPosition(new THREE.Vector3()); return Math.abs(p.x - c.x) < reach && Math.abs(p.z - c.z) < reach; };
  if (isleLayers.objects) for (const g of isleLayers.objects.children) if (g.visible && !skip.has(g) && near(g)) { const b = boxOf(g); if (b) targets.push(b); }
  if (isleLayers.kits && gz.kind !== 'kitpart') for (const kg of isleLayers.kits.children) for (const pg of kg.children) if (pg.visible && !skip.has(pg) && !skip.has(kg) && near(pg)) { const b = boxOf(pg); if (b) targets.push(b); }
  gz.mag = { box0: box, p0: gizmoPivot.position.clone(), targets, hits: [], ground: gz.kind === 'object' || gz.kind === 'kit' };
}
function magnetAdjust() {
  const M = gz.mag; magnetGuide.visible = false; if (!M || gz.alt) return;
  const p = gizmoPivot.position, d = p.clone().sub(M.p0), box = M.box0.clone().translate(d);
  const axis = gzAxis() || 'XYZ', thr = Math.max(8, Math.min(400, camera.position.distanceTo(p) * 0.015)), off = new THREE.Vector3(); M.hits = [];
  ['X', 'Y', 'Z'].forEach((an, ai) => {
    if (!axis.includes(an)) return;
    const mf = [box.min.getComponent(ai), (box.min.getComponent(ai) + box.max.getComponent(ai)) / 2, box.max.getComponent(ai)];
    let best = null;
    for (const tb of M.targets) {
      let near = true;
      for (let bj = 0; bj < 3; bj++) if (bj !== ai && (box.min.getComponent(bj) > tb.max.getComponent(bj) + thr * 3 || box.max.getComponent(bj) < tb.min.getComponent(bj) - thr * 3)) { near = false; break; }
      if (!near) continue;
      const tf = [tb.min.getComponent(ai), (tb.min.getComponent(ai) + tb.max.getComponent(ai)) / 2, tb.max.getComponent(ai)];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const dist = tf[j] - mf[i]; if (Math.abs(dist) >= thr) continue;
        const w = Math.abs(dist) * ((i === 0 && j === 2) || (i === 2 && j === 0) ? 0.6 : i === 1 || j === 1 ? 1.2 : 1);   // flush against it first, then level with it, then middles
        if (!best || w < best.w) best = { w, dist, tb, v: tf[j] };
      }
    }
    if (an === 'Y' && M.ground) {   // the ground under its origin: as a target too (its origin onto it)
      const P0 = state.isleShown && state.isleShown.parsed, gy = P0 ? groundHeight(P0, p.x, p.z) : null, dist = gy === null || gy === undefined ? null : gy - p.y;
      if (dist !== null && Math.abs(dist) < thr * 1.5 && (!best || Math.abs(dist) < Math.abs(best.dist))) {
        const r = Math.max(200, (box.max.x - box.min.x) * 0.6), tb = new THREE.Box3(new THREE.Vector3(p.x - r, gy, p.z - r), new THREE.Vector3(p.x + r, gy, p.z + r));
        best = { w: 0, dist, tb, v: gy };
      }
    }
    if (best) { off.setComponent(ai, best.dist); M.hits.push({ ai, v: best.v, tb: best.tb }); }
  });
  if (!M.hits.length) return;
  p.add(off);
  // the guides: the plane it snapped to, over both boxes, in the axis' colour
  const pos = [], col = [], moved = box.clone().translate(off), C = [[1, 0.35, 0.35], [0.4, 1, 0.5], [0.4, 0.6, 1]];
  for (const h of M.hits) {
    const u = (h.ai + 1) % 3, w = (h.ai + 2) % 3, U0 = Math.min(moved.min.getComponent(u), h.tb.min.getComponent(u)), U1 = Math.max(moved.max.getComponent(u), h.tb.max.getComponent(u)),
      W0 = Math.min(moved.min.getComponent(w), h.tb.min.getComponent(w)), W1 = Math.max(moved.max.getComponent(w), h.tb.max.getComponent(w));
    const pt = (a, b) => { const v = [0, 0, 0]; v[h.ai] = h.v; v[u] = a; v[w] = b; return v; };
    const q = [pt(U0, W0), pt(U1, W0), pt(U1, W1), pt(U0, W1)];
    for (let k = 0; k < 4; k++) { pos.push(...q[k], ...q[(k + 1) % 4]); col.push(...C[h.ai], ...C[h.ai]); }
    const tb = h.tb, e = [[tb.min.x, tb.min.y, tb.min.z], [tb.max.x, tb.max.y, tb.max.z]];   // what it snapped to, outlined
    for (const [a, b] of [[[0, 0, 0], [1, 0, 0]], [[0, 0, 0], [0, 1, 0]], [[0, 0, 0], [0, 0, 1]], [[1, 1, 1], [0, 1, 1]], [[1, 1, 1], [1, 0, 1]], [[1, 1, 1], [1, 1, 0]], [[1, 0, 0], [1, 1, 0]], [[1, 0, 0], [1, 0, 1]], [[0, 1, 0], [1, 1, 0]], [[0, 1, 0], [0, 1, 1]], [[0, 0, 1], [1, 0, 1]], [[0, 0, 1], [0, 1, 1]]]) {
      pos.push(e[a[0]][0], e[a[1]][1], e[a[2]][2], e[b[0]][0], e[b[1]][1], e[b[2]][2]); col.push(...C[h.ai].map(x => x * 0.55), ...C[h.ai].map(x => x * 0.55));
    }
  }
  magnetGuide.geometry.dispose();
  magnetGuide.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  magnetGuide.visible = true;
}
function magnetEnd() { gz.mag = null; magnetGuide.visible = false; }
opt('moveMagnet').addEventListener('click', () => { moveCfg.magnet = !moveCfg.magnet; saveMove(); status(moveCfg.magnet ? 'Magnet on: what you drag snaps to what is near it (Alt while dragging: free).' : 'Magnet off.'); });
updateMoveSeg();

