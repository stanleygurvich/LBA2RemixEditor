/* --- Flicker: a flame's unsteady light (candles, torches, lamps), for each light on its own or by default for all. In rooms
   it is drawn over the room's light (its glow and its pool waver); on islands the light itself wavers. --- */
lampCfg.flick = 0.25;
try { const v = parseFloat(localStorage.getItem('lba2.flick')); if (v >= 0 && v <= 1) lampCfg.flick = v; } catch { }
const flickSeeds = new Map();
function flickSeed(key) { let v = flickSeeds.get(key); if (v === undefined) { let h = 2166136261; for (const ch of String(key)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } v = (h >>> 0) / 4294967295 * 100; flickSeeds.set(key, v); } return v; }
// −1 … 1: a slow sway, quicker wavers, now and then a dip
function flickAt(seed, t) {
  const v = 0.5 * Math.sin(t * 2.3 + seed) + 0.3 * Math.sin(t * 6.1 + seed * 1.7) + 0.2 * Math.sin(t * 13.7 + seed * 2.9);
  const dip = Math.pow(Math.max(0, Math.sin(t * 0.83 + seed * 3.1)), 14);
  return Math.max(-1, Math.min(1, v * 0.85 - dip * 0.7));
}
// room lamps, each its own (by room and cell): { pow, reach, flick, glow, col }
var roomLamps = new Map(), roomLampSel = null;
try { const j = JSON.parse(localStorage.getItem('lba2.roomLamps') || 'null'); if (j && typeof j === 'object') roomLamps = new Map(Object.entries(j)); } catch { }
function saveRoomLamps() { try { localStorage.setItem('lba2.roomLamps', JSON.stringify(Object.fromEntries(roomLamps))); } catch { } }
function roomLampPick(x, y, z) {
  let best = null, bd = 99;
  for (const q of roomLight.lamps || []) { const c = q[5]; if (!c) continue; const d = Math.max(Math.abs(c[0] - x), Math.abs(c[2] - z), Math.abs(c[1] - y) / 2); if (d <= 1 && d < bd) { bd = d; best = q; } }
  roomLampSel = best ? best[3] : null; updateRoomLampUi();
  if (best) status(`A lamp: its own intensity, reach, flicker and glow are in the Lamps tab of the World panel.`);
}
function updateRoomLampUi() {
  const box = opt('lpRoomLamp'); if (!box) return;
  const q = state.mode === 'room' && roomLampSel && (roomLight.lamps || []).find(l => l[3] === roomLampSel);
  box.hidden = !q; opt('rlHint').hidden = state.mode !== 'room' || !!q;
  if (!q) return;
  const rc = q[4] || {}, pow = rc.pow ?? 1, reach = rc.reach ?? lampCfg.reach, fk = lampFlick(q);
  opt('rlName').innerHTML = `${q[7] ? 'Added light' : 'Lamp'} at ${q[5].join(', ')}<span class="scope-chip">this lamp</span><span class="muted" style="font-weight:400">${roomLamps.has(roomLampSel) ? ' · its own settings' : q[9] ? ' · as its sprite' : ' · as all lamps'}</span>`;
  opt('rlDef').hidden = !!q[7]; opt('rlDefClear').hidden = !q[9];
  opt('rlFlame').hidden = opt('rlSpotAll').hidden = !!q[7];
  opt('rlPow').value = Math.round(pow * 100); opt('rlPowVal').textContent = Math.round(pow * 100) + '%';
  opt('rlReach').value = reach; opt('rlReachVal').textContent = reach + (reach === 1 ? ' cell' : ' cells');
  opt('rlFlick').value = Math.round(fk * 100); opt('rlFlickVal').textContent = Math.round(fk * 100) + '%';
  opt('rlGlow').checked = rc.glow !== false; opt('rlCol').value = toHex(rc.col || [1, 0.84, 0.6]);
  opt('rlKind').value = rc.kind || ''; opt('rlKind').options[0].textContent = `Auto (${q[7] ? 'ambient' : q[8] && q[8].candle ? 'candle' : 'ambient'})`;
  opt('rlGlowK').value = Math.round((rc.glowK ?? 1) * 100); opt('rlGlowKVal').textContent = Math.round((rc.glowK ?? 1) * 100) + '%';
  opt('rlGlowRec').value = Math.round((rc.glowRec ?? 0) * 100); opt('rlGlowRecVal').textContent = Math.round((rc.glowRec ?? 0) * 100) + '%';
  opt('rlGlowR').value = Math.round((rc.glowR ?? 1) * 100); opt('rlGlowRVal').textContent = Math.round((rc.glowR ?? 1) * 100) + '%';
}
function roomLampEdit(fn, relight) {
  if (!roomLampSel) return;
  const rc = { ...(roomLamps.get(roomLampSel) || {}) }; fn(rc); roomLamps.set(roomLampSel, rc); saveRoomLamps();
  const q = (roomLight.lamps || []).find(l => l[3] === roomLampSel); if (q) q[4] = q[9] ? { ...q[9], ...rc } : rc;
  updateRoomLampUi(); if (relight) relightRoomSoon(); else { if (isoView.render) roomGlowBuild(isoView.render); paintIso(); }
}
opt('rlPow').addEventListener('input', e => roomLampEdit(rc => { rc.pow = +e.target.value / 100; }, true));
opt('rlReach').addEventListener('input', e => roomLampEdit(rc => { rc.reach = +e.target.value; }, true));
opt('rlFlick').addEventListener('input', e => { roomLampEdit(rc => { rc.flick = +e.target.value / 100; }); roomFlickNeed(); });
opt('rlGlow').addEventListener('change', e => roomLampEdit(rc => { rc.glow = e.target.checked; }));
opt('rlCol').addEventListener('input', e => roomLampEdit(rc => { rc.col = fromHex(e.target.value); }));
opt('rlKind').addEventListener('change', e => roomLampEdit(rc => { if (e.target.value) rc.kind = e.target.value; else delete rc.kind; }, true));
opt('rlGlowK').addEventListener('input', e => roomLampEdit(rc => { rc.glowK = +e.target.value / 100; if (rc.glowK > 0) rc.glow = true; }));
opt('rlGlowRec').addEventListener('input', e => roomLampEdit(rc => { rc.glowRec = +e.target.value / 100; }));
opt('rlGlowR').addEventListener('input', e => roomLampEdit(rc => { rc.glowR = +e.target.value / 100; }));
opt('rlColPick').addEventListener('click', () => { const q = (roomLight.lamps || []).find(l => l[3] === roomLampSel); if (q) roomMenuAct('rl-gcol', { q }); });
opt('rlReset').addEventListener('click', () => { if (!roomLampSel) return; roomLamps.delete(roomLampSel); saveRoomLamps(); const q = (roomLight.lamps || []).find(l => l[3] === roomLampSel); if (q) q[4] = q[9] ? { ...q[9] } : {}; updateRoomLampUi(); relightRoomSoon(); });
opt('lpFlick').addEventListener('input', e => { lampCfg.flick = +e.target.value / 100; opt('lpFlickVal').textContent = e.target.value + '%'; try { localStorage.setItem('lba2.flick', String(lampCfg.flick)); } catch { } updateRoomLampUi(); if (state.mode === 'room') { paintIso(); roomFlickNeed(); } });
opt('lpFlick').value = Math.round(lampCfg.flick * 100); opt('lpFlickVal').textContent = Math.round(lampCfg.flick * 100) + '%';
// rooms: the picture is still, only the flicker moves: drawn again some 30 times a second while a lamp flickers
// a lamp's light spot for every copy of it (by style and block), and lights added to rooms (by room)
// the colour of glass lamps (by style and block; what is set by hand for a block wins)
const CYAN_LAMP = [0.62, 0.98, 1];
const LAMP_COLOURS = { '9:28': [0.8, 1, 0.7], '9:29': [0.8, 1, 0.7], '11:9': [0.85, 1, 0.78], '11:10': [0.85, 1, 0.78], '15:53': [0.7, 1, 0.95], '16:30': [0.7, 1, 0.95], '15:54': [0.7, 1, 0.95],
  '1:7': CYAN_LAMP, '3:130': CYAN_LAMP, '7:20': CYAN_LAMP, '16:20': CYAN_LAMP, '14:165': CYAN_LAMP, '14:167': CYAN_LAMP, '14:168': CYAN_LAMP, '4:144': [1, 0.98, 0.95], '17:144': [1, 0.98, 0.95],
  '8:73': [1, 0.97, 0.9], '8:82': [1, 0.97, 0.9], '13:60': [1, 0.97, 0.9], '13:61': [1, 0.97, 0.9], '13:203': [1, 0.97, 0.9], '15:8': [1, 0.97, 0.9] };
var lampSpots = new Map(), roomFree = new Map(), roomLampClip = null, lampDefaults = new Map(Object.entries(LAMP_COLOURS).map(([k, col]) => [k, { col }]));
try { const j = JSON.parse(localStorage.getItem('lba2.lampDefaults') || 'null'); if (j && typeof j === 'object') for (const [k, v] of Object.entries(j)) lampDefaults.set(k, v); } catch { }
function saveLampDefaults() { try { localStorage.setItem('lba2.lampDefaults', JSON.stringify(Object.fromEntries(lampDefaults))); } catch { } }
try { const j = JSON.parse(localStorage.getItem('lba2.lampSpots') || 'null'); if (j && typeof j === 'object') lampSpots = new Map(Object.entries(j)); } catch { }
try { const j = JSON.parse(localStorage.getItem('lba2.roomFree') || 'null'); if (j && typeof j === 'object') roomFree = new Map(Object.entries(j)); } catch { }
function saveLampSpots() { try { localStorage.setItem('lba2.lampSpots', JSON.stringify(Object.fromEntries(lampSpots))); } catch { } }
function saveRoomFree() { try { localStorage.setItem('lba2.roomFree', JSON.stringify(Object.fromEntries(roomFree))); } catch { } }
// the flame: the brightest, warmest part of the lamp's picture (its cell and the cells of the same block above), taken as
// standing at the middle of the cell's depth; the spot is from the cell's middle, in cells
function lampSpotFind(g, x, y, z, block) {
  let cw = 0, ch = 0;
  const lib = roomLibrary(state.bkg, g.style), { pal } = interiorPalette(), C = g.cells, forbidden = state.bkg.H.forbidden + 1, cand = [];
  for (let dy = 0; dy < 3 && y + dy < CUBE_Y; dy++) {
    const ci = ((z * 64 + x) * CUBE_Y + y + dy) * 2, b = C[ci]; if (!b || (dy && b - 1 !== block)) continue;
    const e = lib.blocks[b - 1] && lib.blocks[b - 1].bricks[C[ci + 1]]; if (!e || !e.brick || e.brick === forbidden) continue;
    const spr = roomBrick(state.bkg, e.brick); if (!spr) continue;
    if (!dy) { cw = spr.w; ch = spr.h; }
    for (let j = 0; j < spr.h; j++) for (let i = 0; i < spr.w; i++) {
      const k = j * spr.w + i; if (!spr.mask[k]) continue;
      const c = spr.px[k] * 3, R = pal[c], G = pal[c + 1], B = pal[c + 2], sx = spr.hx + i + 0.5, sy = spr.hy + j + 0.5 - 15 * dy;
      cand.push([sx, sy, (0.299 * R + 0.587 * G + 0.114 * B) / 255, Math.max(0, R - B) / 255]);
    }
  }
  if (!cand.length) return null;
  // a flame: bright pixels in the picture's upper part; none (an unlit candle, a lamp drawn dark): just above its tip
  let tip = 1e9, foot = -1e9; for (const c of cand) { tip = Math.min(tip, c[1]); foot = Math.max(foot, c[1]); }
  const upper = cand.filter(c => c[1] <= tip + 0.35 * (foot - tip) && c[2] >= 0.85);   // near white: a flame, a lit globe's shine
  let n = 0, sx = 0, sy = 0;
  if (upper.length) {
    let top = -1; for (const c of upper) top = Math.max(top, c[2] + 0.25 * c[3]);
    for (const c of upper) if (c[2] + 0.25 * c[3] >= top - 0.06) { n++; sx += c[0]; sy += c[1]; }
    sx /= n; sy /= n;
  } else {
    for (const c of cand) if (c[1] <= tip + 2) { n++; sx += c[0]; }
    sx /= n; sy = tip - 1.5;
  }
  const r3 = v => Math.round(v * 1000) / 1000, d = (sx - 23) / 48;
  return { spot: [r3(d), r3((27 - sy) / 15 - 0.5), r3(-d)], flame: upper.length > 0, w: cw, h: ch };
}
function lampFlameSpot(q) { const g = isoView.room; if (!g || !q || q[7]) return null; const f = lampSpotFind(g, q[5][0], q[5][1], q[5][2], q[6]); return f && f.spot; }
// what a lamp's picture says (by style and block): a candle (narrow and tall), whether a flame is drawn, where its top is
const lampAutoCache = new Map();
function lampAuto(g, x, y, z, block) {
  const key = `${g.style}:${block}`; let v = lampAutoCache.get(key);
  if (v === undefined) { const f = lampSpotFind(g, x, y, z, block); v = f ? { candle: f.w > 0 && f.w <= 14 && f.h >= 16, flame: f.flame, spot: f.spot } : { candle: false, flame: false, spot: null }; lampAutoCache.set(key, v); }
  return v;
}
const roomLampKind = q => (q[4] && q[4].kind) || (q[8] && q[8].candle ? 'candle' : 'ambient');
// a room lamp's flicker: its own, else a candle's the Lamps tab's Flicker, an ambient or specular glow's a faint 5%
const lampFlick = q => (q[4] && q[4].flick) ?? (roomLampKind(q) === 'candle' ? lampCfg.flick : 0.05);
// moving a light: dragged by its ring, or following the mouse after the menu's Move (a click places it)
const lampMove = { q: null, drag: false, follow: false, prev: null, last: 0, swallow: false };
function isoPt(e) { const r = isoCanvas.getBoundingClientRect(), R = isoView.render; return [(e.clientX - r.left - isoView.tx) / isoView.scale + R.box[0], (e.clientY - r.top - isoView.ty) / isoView.scale + R.box[1]]; }
function roomLampAt(e, px) {
  if (!roomLight.lamps || !isoView.render) return null;
  const r = isoCanvas.getBoundingClientRect(), [bx0, by0] = isoView.render.box, S = isoView.scale; let best = null, bd = px;
  for (const q of roomLight.lamps) { if (q[10]) continue; const [a, b] = isoProject(q[0], q[1], q[2]), d = Math.hypot(isoView.tx + (a - bx0) * S - (e.clientX - r.left), isoView.ty + (b - by0) * S - (e.clientY - r.top)); if (d < bd) { bd = d; best = q; } }
  return best;
}
function lampPlace(q, X, Y, Z, save) {
  const cl = (v, a, b) => Math.min(Math.max(v, a), b), r3 = v => Math.round(v * 1000) / 1000;
  if (q[7]) {
    X = cl(X, 0, 64 * 512 - 1); Y = cl(Y, 0, CUBE_Y * 256 - 1); Z = cl(Z, 0, 64 * 512 - 1);
    q[7].p = [Math.round(X), Math.round(Y), Math.round(Z)]; q[5] = [Math.floor(X / 512), Math.floor(Y / 256), Math.floor(Z / 512)];
    if (save) saveRoomFree();
  } else {
    const [cx, cy, cz] = q[5], off = [r3(cl(X / 512 - cx - 0.5, -2, 2)), r3(cl(Y / 256 - cy - 0.5, -1, 4)), r3(cl(Z / 512 - cz - 0.5, -2, 2))];
    X = (cx + 0.5 + off[0]) * 512; Y = (cy + 0.5 + off[1]) * 256; Z = (cz + 0.5 + off[2]) * 512;
    const rc = { ...(roomLamps.get(q[3]) || {}), off }; roomLamps.set(q[3], rc); q[4] = q[9] ? { ...q[9], ...rc } : rc;
    if (save) saveRoomLamps();
  }
  q[0] = X; q[1] = Y; q[2] = Z;
}
function lampMoveTo(e) {
  const q = lampMove.q; if (!q || !isoView.render) return;
  const [fx, fy] = isoPt(e), D = (fx - ISO_OX - 23) * 512 / 24;
  let S = q[0] + q[2], Y = q[1];
  if (e.shiftKey) S = (fy - ISO_OY - 15 + 15 * Y / 256) * 512 / 12;   // along the floor: the height kept, nearer or further
  else Y = (12 * S / 512 + ISO_OY + 15 - fy) * 256 / 15;             // up and down, left and right: the depth kept
  lampPlace(q, (S + D) / 2, Y, (S - D) / 2, false);
}
function lampMoveStart(q, follow) {
  lampMove.q = q; lampMove.drag = !follow; lampMove.follow = !!follow; lampMove.last = 0;
  lampMove.prev = q[7] ? { p: q[7].p.slice() } : { rc: roomLamps.has(q[3]) ? { ...roomLamps.get(q[3]) } : null };
  roomLampSel = q[3]; updateRoomLampUi();
}
function lampMoveEnd(keep) {
  const q = lampMove.q, prev = lampMove.prev; lampMove.q = null; lampMove.drag = lampMove.follow = false; if (!q) return;
  if (!keep && prev) { if (q[7]) q[7].p = prev.p; else if (prev.rc) roomLamps.set(q[3], prev.rc); else roomLamps.delete(q[3]); }
  if (q[7]) saveRoomFree(); else saveRoomLamps();
  updateRoomLampUi(); relightRoomSoon();
  status(keep ? 'The light is here now. Right-click it for more (on the flame, this spot for every copy, back to the middle).' : 'The light stays where it was.');
}
isoCanvas.addEventListener('pointerdown', e => {
  if (state.mode !== 'room' || !isoView.render) return;
  if (lampMove.follow) { e.stopImmediatePropagation(); if (e.button === 0) { lampMoveTo(e); lampMoveEnd(true); } else lampMoveEnd(false); lampMove.swallow = true; return; }
  if (e.button !== 0 || !roomLampSel || lampCfg.picking) return;
  const q = roomLampAt(e, 13); if (!q || q[3] !== roomLampSel) return;
  e.stopImmediatePropagation(); lampMoveStart(q, false); try { isoCanvas.setPointerCapture(e.pointerId); } catch { }
}, true);
isoCanvas.addEventListener('pointermove', e => {
  if (!lampMove.q) return;
  e.stopImmediatePropagation(); lampMoveTo(e); paintIso();
  const now = performance.now(); if (now - lampMove.last > 220) { lampMove.last = now; relightRoomSoon(); }   // the light follows as you go
}, true);
isoCanvas.addEventListener('pointerup', e => {
  if (lampMove.swallow) { lampMove.swallow = false; e.stopImmediatePropagation(); isoDrag = null; return; }
  if (lampMove.drag) { e.stopImmediatePropagation(); lampMoveTo(e); lampMoveEnd(true); return; }
  if (e.button === 2 && state.mode === 'room') { e.stopImmediatePropagation(); const d = isoDrag; isoDrag = null; if (d && !d.moved && isoView.render) roomCtxOpen(e); }
}, true);
isoCanvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => { if (e.key === 'Escape' && lampMove.q) { lampMoveEnd(false); e.stopPropagation(); } }, true);
// right-click in a room: a lamp (or an added light) and what to do with it, or the brick under the mouse
function roomLampOfCell(t) { return t && t.cell >= 0 ? (roomLight.lamps || []).find(q => q[5] && q[5][0] === t.x && q[5][2] === t.z && Math.abs(q[5][1] - t.y) <= 1) || null : null; }
function roomCtxOpen(e) {
  const t = roomTarget(e), q = roomLampAt(e, 16) || roomLampOfCell(t), g = isoView.room; if (!g) return;
  const rc = q ? q[4] || {} : null, fk = q ? lampFlick(q) : 0, items = [], act = roomActorAt(e);
  if (act) items.push(['h', `Actor ${act.index} · model ${act.file3d}`], ['r-glow', actorGlows(act) ? 'No glow (every copy of its model)' : 'Glow (every copy of its model)'], ['-']);
  if (q) {
    const spotKey = `${g.style}:${q[6]}`;
    const kd = roomLampKind(q), mark = k => (kd === k ? '● ' : '○ ');
    items.push(['h', q[7] ? 'Added light' : `Lamp · block ${q[6]}`], ['rl-k-candle', mark('candle') + 'Candle (a flame)'], ['rl-k-ambient', mark('ambient') + 'Ambient glow'], ['rl-k-specular', mark('specular') + 'Specular glow'], ['-'], ['rl-move', 'Move the light (click to place)']);
    if (!q[7]) items.push(['rl-flame', 'Put the light on the flame'], ['rl-recol', 'Recolour this lamp…'], ['rl-moveobj', 'Move the lamp itself (all its blocks)…']);
    if (!q[7] && rc.off) items.push(['rl-all', 'This light spot for every copy']);
    if (!q[7] && (rc.off || lampSpots.has(spotKey))) items.push(['rl-mid', 'Light back to the middle']);
    items.push(['-'], ['rl-flick', fk > 0 ? 'Steady (no flicker)' : 'Flicker like a flame'], ['rl-glow', rc.glow === false ? 'Glow around it' : 'No glow'], ['rl-gcol', 'Glow colour from the picture'],
      ['rl-copy', 'Copy lamp settings']);
    if (roomLampClip) items.push(['rl-paste', 'Paste lamp settings']);
    if (!q[7]) { items.push(['-'], ['rl-def', q[9] ? 'Make these the sprite\'s default (every copy)' : 'Default for this sprite (every copy)']); if (q[9] && roomLamps.has(q[3])) items.push(['rl-follow', 'Back to the sprite\'s default']); if (q[9]) items.push(['rl-defclear', 'Clear the sprite\'s default']); }
    items.push(['rl-set', 'Lamp settings…'], ['-'], q[7] ? ['rl-del', 'Delete this light'] : ['rl-unlamp', 'Not a lamp (every copy)']);
  } else if (t.cell >= 0) {
    const b = g.cells[t.cell * 2];
    { const n = new Set(roomObjectCells(isoView.base, t.cell).map(c => isoView.base.cells[c * 2])).size; items.push(['r-move', n > 1 ? `Move this object (${n} blocks)…` : 'Move this object…']); }
    items.push(['h', `Block ${b - 1} · style ${g.style}`], ['r-recol', roomRecolor.has(`${g.style}:${b - 1}`) ? 'Recolour this object… (changed)' : 'Recolour this object…'], ['r-lamp', 'Make it a lamp (every copy)'], ['r-add', 'Add a light here'], ['r-glowonly', 'Add a glow here (no light)'], ['r-inspect', 'Inspect this brick']);
  } else if (t.place) items.push(['h', 'The room'], ['r-add', 'Add a light here'], ['r-glowonly', 'Add a glow here (no light)']);
  items.push(['-'], ['r-see', roomView.see === 1 ? 'See the room' : 'See the light only'], ['r-lamps', 'Lamps and light…']);
  ctxm.hit = { room: true, t, q, act, x: e.clientX, y: e.clientY, idx: (() => { const [fx, fy] = isoPt(e), px = Math.floor(fx), py = Math.floor(fy), R = isoView.render, T = roomLight.inTex && roomLight.inTex.image; if (!(px >= 0 && py >= 0 && px < ISO_W && py < ISO_H) || R.who[py * ISO_W + px] < 0) return null; return T && roomLight.active ? T.data[((py - R.box[1]) * T.width + px - R.box[0]) * 4] : R.idx[py * ISO_W + px]; })() };
  { const sp = ctxFromList(items); if (!sp.title) sp.title = 'The room'; ctxShow(e.clientX, e.clientY, sp); }
}
function roomLightsOn() { if (!lightCfg.on) setBox('optEnh', true); if (!lampCfg.on) setBox('optLights', true); }
function roomActorAt(e) {   // the 3D actor drawn under the mouse in a room (not Twinsen, not a sprite)
  if (!isoView.render || !isoView.actors) return null;
  const [fx, fy] = isoPt(e), px = Math.floor(fx), py = Math.floor(fy); if (!(px >= 0 && py >= 0 && px < ISO_W && py < ISO_H)) return null;
  const c = isoView.render.who[py * ISO_W + px]; if (c >= -1) return null;
  const o = isoView.actors.list[-c - 2]; return o && !o.hero && !(o.flags & SPRITE_3D) ? o : null;
}
function roomLampsTab() { lpTabWant = 'lamps'; showLpTab(); setWorldOpen(true); }
function roomMenuAct(a, c) {
  const q = c.q, g = isoView.room, t = c.t; if (!g) return;
  if (a === 'r-glow' && c.act) {
    const o = c.act, on = !actorGlows(o), n = (isoView.scene ? isoView.scene.actors : []).filter(x => x.file3d === o.file3d).length;
    glowModels.set(o.file3d, on); saveGlowModels();
    if (on && !gemCfg.on) { gemCfg.on = true; opt('optGemGlow').checked = true; try { localStorage.setItem('lba2.gemGlow', '1'); } catch { } }
    drawRoom(false);
    status(on ? `Model ${o.file3d} glows now: every copy of it (${n} in this scene), in every room.` : `Model ${o.file3d} no longer glows.`); return;
  }
  if (q) roomLampSel = q[3];
  const rc = q ? q[4] || {} : {}, fk = q ? lampFlick(q) : 0;
  if (a.startsWith('rl-k-')) { const kd = a.slice(5); roomLampEdit(r => { r.kind = kd; }, true); status(kd === 'candle' ? 'A candle: a small flame at its top (drag the blue ring if it sits wrong) and a warm glow.' : kd === 'ambient' ? 'An ambient glow: the mid tones and bright parts around the light glow in its colour.' : 'A specular glow: only the brightest highlights around the light shine.'); }
  else if (a === 'rl-move') { lampMoveStart(q, true); status('Move the mouse: the light follows (Shift: along the floor). Click to place it, Esc leaves it where it was.'); }
  else if (a === 'rl-flame') {
    const sp = lampFlameSpot(q);
    if (!sp) status('No picture found for this lamp.');
    else { roomLampEdit(r => { r.off = sp; }, true); status(`The light is on the flame now (${sp[1] > 0 ? 'raised' : 'lowered'} ${Math.abs(sp[1]).toFixed(2)} level). Right-click ▸ This light spot for every copy gives every copy the same.`); }
  }
  else if (a === 'rl-all') {
    if (rc.off) { lampSpots.set(`${g.style}:${q[6]}`, rc.off); saveLampSpots(); roomLampEdit(r => { delete r.off; }, true); }
    status('Every copy of this lamp (in rooms of this style) has its light there now.');
  }
  else if (a === 'rl-mid') roomLampEdit(r => { if (lampSpots.has(`${g.style}:${q[6]}`)) r.off = [0, 0, 0]; else delete r.off; }, true);
  else if (a === 'rl-flick') { roomLampEdit(r => { r.flick = fk > 0 ? 0 : roomLampKind(q) === 'candle' ? 0.35 : 0.05; }); roomFlickNeed(); }
  else if (a === 'rl-glow') { const on = rc.glow !== false; roomLampEdit(r => { r.glow = !on; }); }
  else if (a === 'rl-def' && !q[7]) {
    const key = `${g.style}:${q[6]}`, v = { ...rc }; for (const k of Object.keys(v)) if (v[k] === undefined) delete v[k];
    lampDefaults.set(key, v); saveLampDefaults(); roomLamps.delete(q[3]); saveRoomLamps(); relightRoomSoon();
    status(`Every copy of this lamp's sprite (block ${q[6]}, rooms of style ${g.style}) starts from these settings now. A copy you change keeps its own; Reset puts it back on the default.`);
  }
  else if (a === 'rl-follow') { roomLamps.delete(q[3]); saveRoomLamps(); relightRoomSoon(); status('This lamp follows its sprite\'s default again.'); }
  else if (a === 'rl-defclear' && !q[7]) { lampDefaults.delete(`${g.style}:${q[6]}`); saveLampDefaults(); relightRoomSoon(); status('The sprite\'s default is gone: its copies use the settings all lamps have (or their own).'); }
  else if (a === 'rl-gcol') { const c2 = roomGlowColour(q); if (c2) { roomLampEdit(r => { r.col = c2; r.glow = true; }); status('The glow takes the colour of the bright part of the picture now.'); } else status('Nothing bright around this light to take a colour from.'); }
  else if (a === 'rl-copy') { roomLampClip = { pow: rc.pow, reach: rc.reach, flick: rc.flick, glow: rc.glow, col: rc.col ? rc.col.slice() : undefined }; status('Lamp settings copied: right-click another lamp ▸ Paste lamp settings.'); }
  else if (a === 'rl-paste' && roomLampClip) { roomLampEdit(r => { for (const [k, v] of Object.entries(roomLampClip)) if (v === undefined) delete r[k]; else r[k] = Array.isArray(v) ? v.slice() : v; }, true); roomFlickNeed(); }
  else if (a === 'rl-set' || a === 'r-lamps') roomLampsTab();
  else if (a === 'rl-del') {
    const n = String(g.n), list = (roomFree.get(n) || []).filter(f => f !== q[7]);
    if (list.length) roomFree.set(n, list); else roomFree.delete(n);
    saveRoomFree(); roomLamps.delete(q[3]); saveRoomLamps(); roomLampSel = null; relightRoomSoon(); status('Light deleted.');
  }
  else if (a === 'rl-unlamp') { lampCfg.defs.delete(`${g.style}:${q[6]}`); saveLampDefs(); roomLampSel = null; drawRoom(false); status(`Block ${q[6]} is no longer a lamp (in every room of style ${g.style}).`); }
  else if (a === 'r-lamp' && t.cell >= 0) {
    const b = g.cells[t.cell * 2], k = g.cells[t.cell * 2 + 1];
    lampCfg.defs.set(`${g.style}:${b - 1}`, k); saveLampDefs(); roomLightsOn(); drawRoom(false); roomLampPick(t.x, t.y, t.z);
    status(`Block ${b - 1} is a lamp now, in every room of style ${g.style}. Right-click it ▸ Put the light on the flame to move its light up.`);
  }
  else if (a === 'r-add' || a === 'r-glowonly') {
    const p = t.place || (t.cell >= 0 ? { x: t.x, y: t.y + 1, z: t.z } : null); if (!p) return;
    const n = String(g.n), list = roomFree.get(n) || [], id = Date.now().toString(36);
    if ((roomLight.lamps || []).length >= 64) { status('This room has 64 lights already.'); return; }
    list.push({ id, p: [Math.round((p.x + 0.5) * 512), Math.round((p.y + 0.4) * 256), Math.round((p.z + 0.5) * 512)] }); roomFree.set(n, list); saveRoomFree();
    roomLampSel = `${g.n}:f${id}`;
    if (a === 'r-glowonly') { const k2 = roomLampSel; roomLamps.set(k2, { pow: 0, flick: 0 }); saveRoomLamps(); }
    roomLightsOn(); drawRoom(false);
    if (a === 'r-glowonly') { const q2 = roomLampNow(), c2 = q2 && roomGlowColour(q2); if (c2) roomLampEdit(r => { r.col = c2; }); status('A glow added here (it lights nothing else): drag its blue ring onto what should glow; its colour, strength and size are in the Lamps tab.'); return; }
    status('A light added here. Drag its blue ring to move it; its colour, intensity, reach and flicker are in the Lamps tab.');
  }
  else if (a === 'r-move' && t.cell >= 0) roomMoveStart(isoView.base, t.cell);
  else if (a === 'rl-moveobj' && q && !q[7]) roomMoveStart(isoView.base, cellIndex(...q[5]));
  else if (a === 'r-inspect' && t.cell >= 0) {
    const block = g.cells[t.cell * 2] - 1, brickIdx = g.cells[t.cell * 2 + 1], blk = roomLibrary(state.bkg, g.style).blocks[block];
    isoView.pick = { x: t.x, y: t.y, z: t.z, block, brickIdx, blk, e: blk && blk.bricks[brickIdx] }; showRoomInfo();
  }
  else if (a === 'r-recol' && t.cell >= 0) recolorOpen(g, g.cells[t.cell * 2] - 1, c.idx, c.x, c.y);
  else if (a === 'rl-recol' && q && !q[7]) recolorOpen(g, q[6], c.idx, c.x, c.y);
  else if (a === 'r-see') { const sel = opt('lpRoomView'); sel.value = roomView.see === 1 ? '0' : '1'; sel.dispatchEvent(new Event('change')); }
  updateRoomLampUi(); paintIso();
}
const roomLampNow = () => (roomLight.lamps || []).find(l => l[3] === roomLampSel);
opt('rlDef').addEventListener('click', () => { const q = roomLampNow(); if (q) roomMenuAct('rl-def', { q }); });
opt('rlDefClear').addEventListener('click', () => { const q = roomLampNow(); if (q) roomMenuAct('rl-defclear', { q }); });
opt('rlFlame').addEventListener('click', () => { const q = roomLampNow(); if (q) roomMenuAct('rl-flame', { q }); });
opt('rlSpotAll').addEventListener('click', () => { const q = roomLampNow(); if (q) roomMenuAct('rl-all', { q }); });
opt('rlSpotMid').addEventListener('click', () => { const q = roomLampNow(); if (q) roomMenuAct(q[7] ? 'rl-move' : 'rl-mid', { q }); });
const GLOW_R = 34;   // a glow's reach, in the room's pixels
// the highlights as pictures (the main light's over the room, each lamp's over what it reaches), none over the actors
function roomHiBuild(r, img, pal, pre) {
  roomLight.hi = new Map(); const raw = roomLight.hiRaw; if (!raw || !roomLight.active || roomView.see) return;
  const [x0, y0] = r.box, W = img.width, D = img.data;
  for (const e of raw) {
    const cv = document.createElement('canvas'); cv.width = e.w; cv.height = e.h;
    const gc = cv.getContext('2d'), gi = gc.createImageData(e.w, e.h), G = gi.data, B = e.buf; let any = false;
    for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) {
      const s = (j * e.w + i) * 4; if (!(B[s] | B[s + 1] | B[s + 2])) continue;
      const px = e.x + i, py = e.y + j, o = (py * W + px) * 4;
      if (pre && (D[o] !== pre[o] || D[o + 1] !== pre[o + 1] || D[o + 2] !== pre[o + 2])) continue;   // an actor drawn over it
      G[s] = B[s]; G[s + 1] = B[s + 1]; G[s + 2] = B[s + 2]; G[s + 3] = 255; any = true;
    }
    if (!any) continue;
    gc.putImageData(gi, 0, 0); roomLight.hi.set(e.key, { cv, x: e.x, y: e.y });
  }
}
// drawn over the room: the main light's highlights, and each lamp's (flickering with it)
function paintRoomHighlights() {
  if (!lightCfg.on || !roomLight.active || !roomLight.hi || !roomLight.hi.size || !isoView.render || roomView.see) return;
  const S = isoView.scale, t = performance.now() / 1000; if (!(S > 0)) return;
  isoCtx.save(); isoCtx.globalCompositeOperation = 'lighter';
  const draw = (h, al) => { while (al > 0.01) { isoCtx.globalAlpha = Math.min(1, al); isoCtx.drawImage(h.cv, isoView.tx + h.x * S, isoView.ty + h.y * S, h.cv.width * S, h.cv.height * S); al -= 1; } };
  const sun = roomLight.hi.get('sun'); if (sun) draw(sun, 1);
  for (const q of roomLight.lamps || []) {
    const h = roomLight.hi.get(q[3]); if (!h) continue;
    const fk = lampFlick(q); draw(h, 1 + (fk > 0 ? 0.45 * flickAt(flickSeed(q[3]), t) * fk : 0));
  }
  isoCtx.restore();
}
const CANDLE_COL = [1, 0.7, 0.36];
// a candle's flame, in the game's way: a few pixels, orange round yellow round a white core, taller and shorter as it flickers
const FLAME_ROWS = { 5: ['.o.', 'oyo', 'oyo', 'ywy', '.y.'], 6: ['.o.', '.o.', 'oyo', 'oyo', 'ywy', '.y.'], 7: ['.o.', '.o.', '.o.', 'oyo', 'oyo', 'ywy', '.y.'] };
const FLAME_COL = { o: '#ff8f2a', y: '#ffd166', w: '#fff7dc' };
function drawCandleFlame(a, b, f, t, seed) {
  const [bx0, by0] = isoView.render.box, S = isoView.scale, ia = Math.round(a), ib = Math.round(b);
  const rows = FLAME_ROWS[f < -0.35 ? 5 : f > 0.4 ? 7 : 6], sway = Math.round(Math.sin(t * 5.3 + seed) * 0.6 + 0.4 * f);
  const X = n => isoView.tx + (n - bx0) * S, Y = n => isoView.ty + (n - by0) * S;
  isoCtx.globalCompositeOperation = 'source-over'; isoCtx.globalAlpha = 1;
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j], yy = ib - (rows.length - 1 - j), sx = j < rows.length - 3 ? sway : 0;
    for (let i = 0; i < 3; i++) { const ch = row[i]; if (ch === '.') continue; isoCtx.fillStyle = FLAME_COL[ch]; isoCtx.fillRect(X(ia + i - 1 + sx), Y(yy), S + 0.5, S + 0.5); }
  }
  isoCtx.globalCompositeOperation = 'lighter';   // a little light in the air round it
  const cx = X(ia + 0.5), cy = Y(ib - 2.5), R = 7 * S, g = isoCtx.createRadialGradient(cx, cy, 0, cx, cy, R);
  g.addColorStop(0, `rgba(255,190,90,${0.32 + 0.12 * f})`); g.addColorStop(1, 'rgba(255,150,60,0)');
  isoCtx.fillStyle = g; isoCtx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
}
// the art's own colour under a pixel of the room (before the light changed it)
// a light's glow: the bright parts of the picture around it light up. Read from the picture as drawn, actors in it (a desk
// and its lamp drawn as one sprite): read from the bricks alone, the glow followed the wall hidden behind the desk and
// stopped in a straight line where that wall met the floor, as if the desk cut it
function roomGlowBuild(r, rgba) {
  const cache = roomLight.glowCache || (roomLight.glowCache = new Map()); if (cache.size > 300) cache.clear();
  roomLight.glows = new Map();
  if (!roomLight.active || !roomLight.inTex || !roomLight.lamps || roomView.see) return;
  const [x0, y0] = r.box, T = roomLight.inTex.image, w = T.width, h = T.height, D = T.data, { pal } = interiorPalette();
  if (!rgba && isoView.img && isoView.img.width === w && isoView.img.height === h) rgba = isoView.img.getContext('2d').getImageData(0, 0, w, h).data;
  const acts = isoView.actors && isoView.actors.list ? isoView.actors.list : [];
  let asig = 0; for (const o of acts) asig = (asig * 31 + (o.x | 0) * 7 + (o.y | 0) * 13 + (o.z | 0) * 17 + (o.sprite | 0) + (o.body | 0)) | 0;
  const actorAt = (px, py) => { if (!rgba) return -1; const gk = (py + y0) * ISO_W + px + x0; if (r.who[gk] > -2) return -1; const o = (py * w + px) * 4; return (0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2]) / 255; };
  for (const q of roomLight.lamps) {
    const rc = q[4] || {}; if (rc.glow === false || (rc.glowK ?? 1) <= 0) continue;
    const kind = roomLampKind(q), spec = kind === 'specular', rec = rc.glowRec ?? 0;
    const gkey = `${q[3]}|${q[0] | 0},${q[1] | 0},${q[2] | 0}|${rc.glowR}|${rec}|${(rc.col || []).join()}|${kind}|${r.box[0]},${r.box[1]}|${roomLight.geoKey}|${isoView.sceneNum}:${asig}:${rgba ? 1 : 0}`;
    if (cache.has(gkey)) { const c = cache.get(gkey); if (c) roomLight.glows.set(q[3], c); continue; }
    const R = GLOW_R * (rc.glowR ?? 1) * (spec ? 0.75 : 1), [a, b] = isoProject(q[0], q[1], q[2]), cx = a - x0, cy = b - y0;
    const gx0 = Math.max(0, Math.floor(cx - R)), gy0 = Math.max(0, Math.floor(cy - R)), gx1 = Math.min(w, Math.ceil(cx + R)), gy1 = Math.min(h, Math.ceil(cy + R));
    if (gx1 <= gx0 || gy1 <= gy0) continue;
    const gw = gx1 - gx0, gh = gy1 - gy0, cv = document.createElement('canvas'); cv.width = gw; cv.height = gh;
    const gc = cv.getContext('2d'), gi = gc.createImageData(gw, gh), G = gi.data, col = rc.col || (kind === 'candle' ? CANDLE_COL : [1, 0.84, 0.6]);
    let any = false;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const px = gx0 + x, py = gy0 + y, o = (py * w + px) * 4;
      const al = actorAt(px, py);   // an actor drawn here: its own colours glow, not the bricks behind it
      if (al < 0 && !(D[o + 1] | D[o + 2] | D[o + 3])) continue;   // the air: no glow
      const d = Math.hypot(px + 0.5 - cx, py + 0.5 - cy) / R; if (d >= 1) continue;
      const c = D[o] * 3, lum = al >= 0 ? al : (0.299 * pal[c] + 0.587 * pal[c + 1] + 0.114 * pal[c + 2]) / 255;
      const m = spec ? Math.min(1, Math.max(0, (lum - 0.5) / 0.3)) : Math.min(1, Math.max(0, (lum - 0.16) / 0.4));   // mid tones some, bright parts all (specular: the brightest only)
      const f = (spec ? 1.4 * (1 - d) : (1 - d) * (1 - d)) * m * m * (3 - 2 * m) * (1 - rec * smoothStep(0.45, 0.9, lum));   // the brightest parts keep their detail
      if (f < 0.01) continue;
      const g = (y * gw + x) * 4; G[g] = col[0] * 255 * f; G[g + 1] = col[1] * 255 * f; G[g + 2] = col[2] * 255 * f; G[g + 3] = 255; any = true;
    }
    if (!any) continue;
    gc.putImageData(gi, 0, 0); const ent = { cv, x: gx0, y: gy0 }; roomLight.glows.set(q[3], ent); cache.set(gkey, ent);
  }
}
// the colour of the bright part of the picture around a light (for its glow)
function roomGlowColour(q) {
  if (!roomLight.inTex || !isoView.render) return null;
  const [x0, y0] = isoView.render.box, T = roomLight.inTex.image, w = T.width, h = T.height, D = T.data, { pal } = interiorPalette();
  const [a, b] = isoProject(q[0], q[1], q[2]), cx = a - x0, cy = b - y0, R = GLOW_R * ((q[4] && q[4].glowR) ?? 1), acc = [0, 0, 0];
  let wsum = 0;
  for (let py = Math.max(0, Math.floor(cy - R)); py < Math.min(h, cy + R); py++) for (let px = Math.max(0, Math.floor(cx - R)); px < Math.min(w, cx + R); px++) {
    const o = (py * w + px) * 4; if (!(D[o + 1] | D[o + 2] | D[o + 3])) continue;
    const d = Math.hypot(px - cx, py - cy) / R; if (d >= 1) continue;
    const c = D[o] * 3, mx = Math.max(pal[c], pal[c + 1], pal[c + 2]), mn = Math.min(pal[c], pal[c + 1], pal[c + 2]), lum = (0.299 * pal[c] + 0.587 * pal[c + 1] + 0.114 * pal[c + 2]) / 255;
    const wt = Math.max(0, lum - 0.35) * (0.3 + (mx - mn) / 255) * (1 - d); if (wt <= 0) continue;   // bright and coloured counts most
    acc[0] += pal[c] * wt; acc[1] += pal[c + 1] * wt; acc[2] += pal[c + 2] * wt; wsum += wt;
  }
  if (!wsum) return null;
  const m = Math.max(...acc) || 1; return acc.map(v => Math.round(v / m * 100) / 100);
}
