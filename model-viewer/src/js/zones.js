/* --- Editing zones ---
   T_ZONE: X0 Y0 Z0 X1 Y1 Z1 (inside means X0 <= x < X1, Y0 <= y <= Y1, Z0 <= z < Z1), Info0–7, Type, Num.
   Scripts find a zone by its type and Num (SET_GRM, SET_CAMERA, ECHELLE, ESCALATOR, SET_HIT_ZONE,
   SET_RAIL, the ZONE condition), except scene changes, which SET_CHANGE_CUBE finds by Info4. What the
   Info fields mean, per type, is read off OBJECT.CPP CheckZoneSce, GereZoneChangeCube, SetZoneCamera,
   GereZoneMessage, EXTRA.CPP ZoneGiveExtraBonus and LoadScene. */
const zoneEdit = { sel: null, drag: null, handles: [], cycle: null };
const zoneKey = z => z.type === 0 ? z.info[4] : z.num;
const DIRS = [[1, 'north'], [2, 'south'], [4, 'east'], [8, 'west']];
// label, field ('num' or an Info index), kind: number (default), bit (bit 0), bitN, bool (non-zero), dir
const ARRIVE_TIP = 'Where he lands in the other scene: this plus how far into the zone he was from its low corner (turned by the quarter turns). Outdoors, Z 31744 / 512 or X 31744 / 512 mark an edge: he lands on that edge of the next section, carried over along it';
const EDGE_OF = z => z.type !== 0 ? null : z.info[2] === 31744 ? 'north' : z.info[2] === 512 ? 'south' : z.info[0] === 31744 ? 'west' : z.info[0] === 512 ? 'east' : null;
const ZONE_FIELDS = {
  0: [['Goes to scene', 'num'], ['Arrives at X', 0, null, ARRIVE_TIP], ['Arrives at Y', 1, null, 'His height there: this plus how high above the zone\'s floor he was'], ['Arrives at Z', 2, null, ARRIVE_TIP],
      ['Turn (quarters)', 3, null, 'His place in the zone and his facing are turned by this many quarter turns on the way'], ['Switch number', 4, 'num', 'SET_CHANGE_CUBE finds it by this'],
      ['Only against a wall', 5, 'bit', 'Outdoors: it takes him only once he walks into the wall (a door) in front of him'], ['Keep exact position', 6, 'bit', 'He is not nudged to a free spot when he lands'], ['On at start', 7, 'bit']],
  1: [['Number', 'num'], ['Camera cell X', 0], ['Camera cell Y', 1], ['Camera cell Z', 2], ['Alpha (outside)', 3], ['Beta (outside)', 4], ['Gamma (outside)', 5], ['Distance (outside)', 6],
      ['On at start', 7, 'bit'], ['Always (outside)', 7, 'bit3']],
  2: [['Number', 'num', null, 'what the scripts\' ZONE condition sees']],
  3: [['Number', 'num'], ['Layer', 0, null, 'LBA_BKG.HQR room-change layer, from the room\'s first'], ['On at start', 2, 'bool']],
  4: [['Number', 'num'], ['Money', 0, 'bit4'], ['Life', 0, 'bit5'], ['Magic', 0, 'bit6'], ['Key', 0, 'bit7'], ['Clover', 0, 'bit8'], ['How many', 1]],
  5: [['Text', 'num', null, 'shown when Twinsen faces it and presses action'], ['Camera zone', 1, null, '0: none'], ['Facing', 2, 'dir']],
  6: [['Number', 'num'], ['On at start', 0, 'bool']],
  7: [['Number', 'num'], ['Running', 1, 'bool'], ['Pushes', 2, 'dir']],
  8: [['Number', 'num'], ['Damage', 1], ['Again after (×0.1 s)', 2]],
  9: [['Number', 'num'], ['On at start', 0, 'bool']],
};
// every place a script (or a message zone) names a zone: { type, key, where }
function zoneRefs(sc) {
  const out = [];
  for (const a of sceneScripts(sc)) {
    let swf = null;
    const who = `${a.index ? `actor ${a.index}` : 'Twinsen'}'s`;
    for (const i of a.readLife.ins) for (const g of i.args) {
      if (g.k === 'z' && i.def.zone !== undefined) out.push({ type: i.def.zone, key: g.v, where: `${who} ${i.name} (life byte ${i.at})` });
      else if (g.k === 'C' || g.k === 'F') {
        const fd = LIFE_FUNCS[g.f];
        if (g.k === 'F') swf = fd;
        if (fd.param === 'z') out.push({ type: fd.zone, key: g.param, where: `${who} ${i.name} ${fd.name} (life byte ${i.at})` });
        if (g.k === 'C' && fd.zone === 2 && !fd.param) out.push({ type: 2, key: g.value, where: `${who} ${i.name} ${fd.name} (life byte ${i.at})` });
        if (g.k === 'C' && fd.name === 'ZONE_OBJ') out.push({ type: 2, key: g.value, where: `${who} ${i.name} ZONE_OBJ (life byte ${i.at})` });
      } else if (g.k === 'K' && swf && swf.zone === 2) out.push({ type: 2, key: g.value, where: `${who} CASE (life byte ${i.at})` });
    }
  }
  for (const z of sc.zones) if (z.type === 5 && z.info[1]) out.push({ type: 1, key: z.info[1], where: `message zone ${z.index}'s camera` });
  return out;
}
function zoneVolume(z) { const b = z.box; return Math.abs((b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2])); }
const selZone = () => zoneEdit.sel ? zoneEdit.sel.sc.zones[zoneEdit.sel.index] || null : null;
function normaliseZone(z) { const b = z.box; for (const [i, j] of [[0, 3], [1, 4], [2, 5]]) if (b[i] > b[j]) [b[i], b[j]] = [b[j], b[i]]; }
function removeZoneFrom(sc, idx) {
  const z = sc.zones[idx], key = zoneKey(z);
  const twin = sc.zones.some((x, k) => k !== idx && x.type === z.type && zoneKey(x) === key);
  const used = twin ? [] : zoneRefs(sc).filter(r => r.type === z.type && r.key === key && !(r.where.startsWith(`message zone ${idx}'`)));
  if (used.length) return `${ZONE_TYPES[z.type]} zone ${key} is the only one named by ${used.slice(0, 4).map(r => r.where).join(', ')}${used.length > 4 ? ` and ${used.length - 4} more` : ''}`;
  sc.zones.splice(idx, 1); sc.zones.forEach((x, k) => { x.index = k; });
  return null;
}
function zoneChange(label, fn) {
  const sel = zoneEdit.sel; if (!sel) return false;
  return sceneChange(sel.sc, `${label} (zone ${sel.index})`, () => { const r = fn(selZone()); const z = selZone(); if (z) normaliseZone(z); return r; });
}
function selectZone(sel) { zoneEdit.sel = sel; updateZonePanel(); if (state.mode === 'room') paintIso(); else updateZoneHelper(); }
const zoneToolActive = () => (state.mode === 'room' && roomEdit.tool === 'zones') || (state.mode === 'isle' && isleEdit.tool === 'zones');
// rooms: zones are picked inside their drawn outline (smallest first; clicking again on the same spot steps to the next)
function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function inPoly(x, y, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
const boxCorners = b => [[b[0], b[1], b[2]], [b[3], b[1], b[2]], [b[3], b[1], b[5]], [b[0], b[1], b[5]], [b[0], b[4], b[2]], [b[3], b[4], b[2]], [b[3], b[4], b[5]], [b[0], b[4], b[5]]];
function roomPic(e) { const r = isoCanvas.getBoundingClientRect(), R = isoView.render; return [(e.clientX - r.left - isoView.tx) / isoView.scale + R.box[0], (e.clientY - r.top - isoView.ty) / isoView.scale + R.box[1]]; }
function zoneRoomDown(e) {
  const sc = isoView.scene; if (!sc || !isoView.render || e.button !== 0) return false;
  const [fx, fy] = roomPic(e), S = Math.min(isoView.scale, 1);
  const z0 = selZone();
  if (z0 && zoneEdit.sel.sc === sc) for (const h of zoneEdit.handles) if (Math.hypot(h.x - fx, h.y - fy) < 7 / S) return startZoneDrag(e, h.mode, fx, fy);
  const hits = sc.zones.filter(z => inPoly(fx, fy, hull(boxCorners(z.box).map(c => isoProject(...c))))).sort((a, b) => zoneVolume(a) - zoneVolume(b));
  if (!hits.length) { selectZone(null); return false; }
  let pick = hits[0];   // keep the selected zone when it is under the pointer, so it can be dragged; Alt+click reaches the next one behind
  if (z0 && hits.includes(z0)) pick = e.altKey ? hits[(hits.indexOf(z0) + 1) % hits.length] : z0;
  selectZone({ sc, index: pick.index });
  return startZoneDrag(e, 'move', fx, fy);
}
function startZoneDrag(e, mode, fx, fy) {
  const z = selZone(); ownScene(zoneEdit.sel.sc);
  zoneEdit.drag = { room: true, mode, fx, fy, orig: z.box.slice(), before: snapScene(zoneEdit.sel.sc), moved: false, x0: e.clientX, y0: e.clientY };
  try { isoCanvas.setPointerCapture(e.pointerId); } catch { }
  return true;
}
function zoneRoomMove(e) {
  const d = zoneEdit.drag; if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return;
  d.moved = true;
  const [fx, fy] = roomPic(e), dpx = fx - d.fx, dpy = fy - d.fy, snap = e.shiftKey ? 1 : 64, sn = v => Math.round(v / snap) * snap;
  const dX = dpx * 512 / 48 + dpy * 512 / 24, dZ = dpy * 512 / 24 - dpx * 512 / 48, o = d.orig, b = selZone().box;
  if (d.mode === 'move') { const nx = sn(o[0] + dX), nz = sn(o[2] + dZ); b[0] = nx; b[3] = nx + o[3] - o[0]; b[2] = nz; b[5] = nz + o[5] - o[2]; }
  else if (d.mode === 'c0') { b[0] = Math.min(sn(o[0] + dX), o[3] - 16); b[2] = Math.min(sn(o[2] + dZ), o[5] - 16); }
  else if (d.mode === 'c1') { b[3] = Math.max(sn(o[3] + dX), o[0] + 16); b[5] = Math.max(sn(o[5] + dZ), o[2] + 16); }
  else if (d.mode === 'top') b[4] = Math.max(sn(o[4] - dpy * 256 / 15), o[1] + 16);
  else if (d.mode === 'bottom') b[1] = Math.min(sn(o[1] - dpy * 256 / 15), o[4] - 16);
  paintIso(); updateZonePanel();
}
function zoneDragEnd() {
  const d = zoneEdit.drag; zoneEdit.drag = null;
  if (d && d.moved) { isoView.grmScene = null; sceneCommit(zoneEdit.sel.sc, `${d.mode === 'move' ? 'moved' : 'resized'} zone ${zoneEdit.sel.index}`, d.before); }
}
// the selected zone, thick, with handles: two corners (floor), its top and its bottom
function paintZoneSel() {
  zoneEdit.handles = [];
  const z = selZone(), R = isoView.render;
  if (!z || !R || zoneEdit.sel.sc !== isoView.scene || roomEdit.tool !== 'zones') return;
  const S = isoView.scale, W = (X, Y, Z) => { const [a, b] = isoProject(X, Y, Z); return [isoView.tx + (a - R.box[0]) * S, isoView.ty + (b - R.box[1]) * S]; };
  const b = z.box, v = boxCorners(b).map(c => W(...c));
  isoCtx.save(); isoCtx.strokeStyle = '#ffd060'; isoCtx.lineWidth = 3; isoCtx.shadowColor = '#000'; isoCtx.shadowBlur = 3; isoCtx.beginPath();
  for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) { isoCtx.moveTo(...v[i]); isoCtx.lineTo(...v[j]); }
  isoCtx.stroke();
  const cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2;
  for (const [mode, X, Y, Z, col] of [['c0', b[0], b[1], b[2], '#7dff8a'], ['c1', b[3], b[1], b[5], '#7dff8a'], ['top', cx, b[4], cz, '#6fd3ff'], ['bottom', cx, b[1], cz, '#ff9a6f']]) {
    const [sx, sy] = W(X, Y, Z), [px, py] = isoProject(X, Y, Z);
    isoCtx.fillStyle = col; isoCtx.strokeStyle = '#000'; isoCtx.lineWidth = 1.5; isoCtx.beginPath(); isoCtx.rect(sx - 5, sy - 5, 10, 10); isoCtx.fill(); isoCtx.stroke();
    zoneEdit.handles.push({ mode, x: px, y: py });
  }
  isoCtx.restore();
}
// islands: boxes picked with a ray, dragged over the ground
function updateZoneHelper() {
  if (zoneEdit.helper) { islandRoot.remove(zoneEdit.helper); zoneEdit.helper = null; }
  const z = selZone(); if (!z || state.mode !== 'isle') return;
  const sc = zoneEdit.sel.sc, ox = sc.cubeX * SECTION, oz = sc.cubeY * SECTION, b = z.box;
  zoneEdit.helper = new THREE.Box3Helper(new THREE.Box3(new THREE.Vector3(ox + b[0], b[1], oz + b[2]), new THREE.Vector3(ox + b[3], b[4], oz + b[5])), 0xffd060);
  zoneEdit.helper.material.depthTest = false; zoneEdit.helper.renderOrder = 25; islandRoot.add(zoneEdit.helper);
}
renderer.domElement.addEventListener('pointerdown', e => {
  if (state.mode !== 'isle' || isleEdit.tool !== 'zones' || e.button !== 0 || !state.isleShown) return;
  isleRay(e);
  const hits = [];
  for (const sc of state.isleShown.shownScenes || []) for (const z of sc.zones) {
    const ox = sc.cubeX * SECTION, oz = sc.cubeY * SECTION, b = z.box;
    const box = new THREE.Box3(new THREE.Vector3(ox + Math.min(b[0], b[3]), Math.min(b[1], b[4]), oz + Math.min(b[2], b[5])), new THREE.Vector3(ox + Math.max(b[0], b[3]), Math.max(b[1], b[4]), oz + Math.max(b[2], b[5])));
    if (raycaster.ray.intersectsBox(box)) hits.push({ sc, z });
  }
  hits.sort((a, b) => zoneVolume(a.z) - zoneVolume(b.z));
  if (!hits.length) { selectZone(null); return; }
  const cur = selZone(), k = hits.findIndex(h => h.z === cur), pick = k >= 0 ? (e.altKey ? hits[(k + 1) % hits.length] : hits[k]) : hits[0];
  selectZone({ sc: pick.sc, index: pick.z.index }); ownScene(pick.sc);
  const g = groundHit();
  zoneEdit.drag = { isle: true, start: g ? g.point.clone() : null, orig: pick.z.box.slice(), before: snapScene(pick.sc), moved: false, x0: e.clientX, y0: e.clientY };
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener('pointermove', e => {
  const d = zoneEdit.drag; if (!d || !d.isle) return;
  if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return;
  d.moved = true; isleRay(e); const g = groundHit(); if (!g || !d.start) return;
  const snap = e.shiftKey ? 1 : 64, dx = Math.round((g.point.x - d.start.x) / snap) * snap, dz = Math.round((g.point.z - d.start.z) / snap) * snap, b = selZone().box, o = d.orig;
  b[0] = o[0] + dx; b[3] = o[3] + dx; b[2] = o[2] + dz; b[5] = o[5] + dz;
  updateZoneHelper(); updateZonePanel();
});
renderer.domElement.addEventListener('pointerup', () => {
  const d = zoneEdit.drag; if (!d || !d.isle) return; zoneEdit.drag = null;
  if (d.moved) sceneCommit(zoneEdit.sel.sc, `moved zone ${zoneEdit.sel.index}`, d.before);
});
// the panel
function updateZonePanel() {
  const panel = opt('zonePanel'), show = zoneToolActive() && !!state.scenes; panel.hidden = !show;
  if (!show) return;
  zoneListSync();
  opt('zpUndo').disabled = !sceneEdit.undo.length; opt('zpRedo').disabled = !sceneEdit.redo.length;
  const z = selZone();
  opt('zpTitle').textContent = z ? `Zone ${z.index} · scene ${zoneEdit.sel.sc.num}` : 'Zones';
  opt('zpBody').hidden = !z; opt('zpSelButtons').hidden = !z;
  if (!z) { opt('zpInfo').textContent = state.mode === 'room' ? 'Click inside a zone to select it (Alt+click reaches the ones behind it). Drag it to move it; drag its handles to resize: green corners, blue top, orange bottom.' : 'Click a zone to select it (Alt+click: the next one along the ray) and drag it over the ground; set its size in the fields.'; return; }
  const sc = zoneEdit.sel.sc, key = zoneKey(z), uses = zoneRefs(sc).filter(r => r.type === z.type && r.key === key);
  const txt = z.type === 5 ? gameText(3 + sc.island, z.num) : null;
  const edge = EDGE_OF(z), to = z.type === 0 ? `<br>Leads to <a class="ref" data-go-scene="${z.num}" title="Go there">scene ${z.num}${scenePlace(z.num) ? ` · ${esc(scenePlace(z.num))}` : ''}</a>${edge ? ` (the ${edge} edge: he walks on into the next section)` : ''}` : '';
  opt('zpInfo').innerHTML = `${esc(ZONE_TYPES[z.type] || `type ${z.type}`)}${uses.length ? ` · named by ${uses.length} script place${uses.length > 1 ? 's' : ''}` : ''}${to}${txt !== null && txt !== undefined ? `<br><span style="color:#a6dba9; font-style:italic">“${esc(txt)}”</span>` : ''}`;
  const set = (id, v) => { const el = opt(id); if (document.activeElement !== el) el.value = v; };
  set('zpType', z.type); ['zpX0', 'zpY0', 'zpZ0', 'zpX1', 'zpY1', 'zpZ1'].forEach((id, i) => set(id, z.box[i]));
  for (let i = 0; i < 8; i++) set(`zpI${i}`, z.info[i]);
  const host = opt('zpNamed'), sig = `${zoneEdit.sel.sc.num}/${z.index}/${z.type}`;
  if (host.dataset.sig !== sig) {
    host.dataset.sig = sig;
    host.innerHTML = (ZONE_FIELDS[z.type] || [['Number', 'num']]).map(([label, f, kind, tip], k) => {
      const id = `zpF${k}`, t = tip ? ` title="${esc(tip)}"` : '';
      if (kind === 'dir') return `<span${t}>${esc(label)}</span><select id="${id}">${DIRS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}<option value="0">none</option></select>`;
      if (kind && kind !== 'num') return `<span${t}>${esc(label)}</span><input type="checkbox" id="${id}" style="justify-self:start">`;
      return `<span${t}>${esc(label)}</span><input type="number" id="${id}">`;
    }).join('');
    (ZONE_FIELDS[z.type] || [['Number', 'num']]).forEach(([label, f, kind], k) => opt(`zpF${k}`).addEventListener('change', e => {
      const el = e.target, bit = kind === 'bit' ? 0 : kind && kind.startsWith('bit') ? +kind.slice(3) : null;
      zoneChange(`set ${label.toLowerCase()}`, zz => {
        if (f === 'num') { zz.num = Math.max(-32768, Math.min(32767, Math.round(+el.value) || 0)); return; }
        if (bit !== null) zz.info[f] = el.checked ? (zz.info[f] | (1 << bit)) : (zz.info[f] & ~(1 << bit));
        else if (kind === 'bool') zz.info[f] = el.checked ? 1 : 0;
        else zz.info[f] = Math.round(+el.value) || 0;
      });
    }));
  }
  (ZONE_FIELDS[z.type] || [['Number', 'num']]).forEach(([, f, kind], k) => {
    const el = opt(`zpF${k}`); if (!el || document.activeElement === el) return;
    const v = f === 'num' ? z.num : z.info[f];
    if (kind === 'bit') el.checked = !!(v & 1); else if (kind && kind.startsWith('bit')) el.checked = !!(v & (1 << +kind.slice(3)));
    else if (kind === 'bool') el.checked = !!v; else el.value = v;
  });
}
function zoneSceneHere() {
  if (zoneEdit.sel) return zoneEdit.sel.sc;
  if (state.mode === 'room') return isoView.scene || null;
  const list = (state.isleShown && state.isleShown.shownScenes) || [], t = controls.target, cx = Math.floor(t.x / SECTION), cz = Math.floor(t.z / SECTION);
  return list.find(s => s.mode === 1 && s.cubeX === cx && s.cubeY === cz) || list[0] || null;
}
// the outdoor scene of the section next to this one (dx, dz: -1, 0 or 1), on the same island
const neighbourScene = (sc, dx, dz) => (state.scenes || []).find(s => s && s !== sc && s.mode === 1 && s.island === sc.island && s.cubeX === sc.cubeX + dx && s.cubeY === sc.cubeY + dz) || null;
function newZone() {
  const sc = zoneSceneHere();
  if (!sc) { status('Open a scene first.', true); return; }
  let cx = sc.hero.x, cy = sc.hero.y, cz = sc.hero.z;
  if (state.mode === 'isle') { const t = controls.target; cx = Math.round(t.x - sc.cubeX * SECTION); cz = Math.round(t.z - sc.cubeY * SECTION); const g = groundHeight(state.isleShown.parsed, t.x, t.z); cy = Math.round(g ?? t.y); }
  // a scene change leads, outdoors, to the scene of the section beyond the nearest edge (else to this one, to be set)
  const toNext = () => { if (sc.mode !== 1) return sc.num; for (const [, dx, dz] of [[cz, 0, -1], [SECTION - cz, 0, 1], [cx, -1, 0], [SECTION - cx, 1, 0]].sort((a, b) => a[0] - b[0])) { const s = neighbourScene(sc, dx, dz); if (s) return s.num; } return sc.num; };
  const type = +opt('zpNewType').value, same = sc.zones.filter(z => z.type === type), num = type === 0 ? toNext() : same.length ? Math.max(...same.map(z => z.num)) + 1 : 0;
  const sn = v => Math.round(v / 512) * 512;
  if (sceneChange(sc, `added a ${ZONE_TYPES[type]} zone`, () => {
    if (sc.zones.length >= GAME_MAX.zones) return `the scene has ${sc.zones.length} zones, the most the game holds`;
    const info = [0, 0, 0, 0, 0, 0, 0, 0];
    if (type === 0 || type === 1) info[7] = 1;   // on at start
    if (type === 6 || type === 9) info[0] = 1;
    sc.zones.push({ index: sc.zones.length, box: [sn(cx) - 512, Math.round(cy / 256) * 256, sn(cz) - 512, sn(cx) + 512, Math.round(cy / 256) * 256 + 1024, sn(cz) + 512], info, type, num });
  })) selectZone({ sc, index: sc.zones.length - 1 });
}
const EDGES = [['north', 0, -1, [0, 0, 0, 32767, 15000, 512], [0, 0, 31744]], ['south', 0, 1, [0, 0, 32256, 32767, 15000, 32767], [0, 0, 512]],
  ['west', -1, 0, [0, 0, 0, 512, 15000, 32767], [31744, 0, 0]], ['east', 1, 0, [32256, 0, 0, 32767, 15000, 32767], [512, 0, 0]]];
function addEdgeZones() {
  const sc = zoneSceneHere(); if (!sc) { status('Open a scene first.', true); return; }
  if (sc.mode !== 1) { status(`Scene ${sc.num} is indoors: edge zones are for outdoor sections.`, true); return; }
  const have = new Set(sc.zones.map(EDGE_OF).filter(Boolean)), add = [], none = [];
  for (const [name, dx, dz, box, at] of EDGES) { if (have.has(name)) continue; const to = neighbourScene(sc, dx, dz); if (to) add.push({ name, box, at, to }); else none.push(name); }
  if (!add.length) { status(`Scene ${sc.num}: ${have.size ? `it has ${[...have].join(', ')} edge zones` : 'no edge zone'}${none.length ? `; no scene beyond the ${none.join(', ')} edge${none.length > 1 ? 's' : ''}` : ''}. Nothing to add.`); return; }
  if (sceneChange(sc, `added the ${add.map(a => a.name).join(', ')} edge zone${add.length > 1 ? 's' : ''}`, () => {
    if (sc.zones.length + add.length > GAME_MAX.zones) return `the scene would have more than ${GAME_MAX.zones} zones`;
    for (const a of add) sc.zones.push({ index: sc.zones.length, box: a.box.slice(), info: [a.at[0], a.at[1], a.at[2], 0, 0, 0, 0, 1], type: 0, num: a.to.num });
  })) { selectZone({ sc, index: sc.zones.length - 1 }); status(`Scene ${sc.num}: added ${add.map(a => `the ${a.name} edge (to scene ${a.to.num})`).join(', ')}${none.length ? `; no scene beyond the ${none.join(', ')}` : ''}.`); }
}
function duplicateZone() {
  const sel = zoneEdit.sel; if (!sel) return;
  if (sceneChange(sel.sc, `duplicated zone ${sel.index}`, () => { if (sel.sc.zones.length >= GAME_MAX.zones) return `the scene has ${sel.sc.zones.length} zones, the most the game holds`; const z = selZone(), c = { ...z, box: z.box.slice(), info: z.info.slice(), index: sel.sc.zones.length }; c.box[0] += 512; c.box[3] += 512; sel.sc.zones.push(c); }))
    selectZone({ sc: sel.sc, index: sel.sc.zones.length - 1 });
}
opt('zpEdges').addEventListener('click', addEdgeZones);
opt('zpInfo').addEventListener('click', e => { const a = e.target.closest('[data-go-scene]'); if (a) goToScene(+a.dataset.goScene); });
function deleteZone() {
  const sel = zoneEdit.sel; if (!sel) return;
  if (sceneChange(sel.sc, `deleted zone ${sel.index}`, () => removeZoneFrom(sel.sc, sel.index))) { isoView.grmScene = null; selectZone(null); }
}
function nudgeZone(dx, dy, dz, grow) {
  zoneChange(grow ? 'resized' : 'moved', z => { const b = z.box;
    if (grow) { b[3] += dx; b[4] += dy; b[5] += dz; if (b[3] <= b[0]) b[3] = b[0] + 16; if (b[4] <= b[1]) b[4] = b[1] + 16; if (b[5] <= b[2]) b[5] = b[2] + 16; }
    else { b[0] += dx; b[3] += dx; b[1] += dy; b[4] += dy; b[2] += dz; b[5] += dz; } });
}
opt('zpType').innerHTML = ZONE_TYPES.map((n, i) => `<option value="${i}">${i} · ${esc(n)}</option>`).join('');
opt('zpNewType').innerHTML = opt('zpType').innerHTML; opt('zpNewType').value = 2;
opt('zpType').addEventListener('change', e => zoneChange('changed type', z => { z.type = +e.target.value; }));
['zpX0', 'zpY0', 'zpZ0', 'zpX1', 'zpY1', 'zpZ1'].forEach((id, i) => opt(id).addEventListener('change', e => zoneChange('set size', z => { z.box[i] = Math.round(+e.target.value) || 0; })));
for (let i = 0; i < 8; i++) opt(`zpI${i}`).addEventListener('change', e => zoneChange(`set Info${i}`, z => { z.info[i] = Math.round(+e.target.value) || 0; }));
opt('zpNew').addEventListener('click', newZone);
opt('zpDup').addEventListener('click', duplicateZone);
opt('zpDel').addEventListener('click', deleteZone);
opt('zpUndo').addEventListener('click', () => sceneUndo(false));
opt('zpRedo').addEventListener('click', () => sceneUndo(true));

