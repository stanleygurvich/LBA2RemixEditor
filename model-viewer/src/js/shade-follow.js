/* --- The ground's shade follows objects as they move: a cheap fingerprint of where every island object and kitbash
   part is (and whether it shows), each frame; when it changes (a drag, a nudge, a turn, undo, a hide), the sharp picture
   under objects is made again at once and the island's broad one about twelve times a second (each ~3 ms), and once more after. --- */
var shadeWatch = { isle: null, sig: 0, pending: false, last: 0, pos: new Map() };
// where objects and kits stand now (each by itself): the box round those that moved, came or went since the last look
function objectsMoved(isle) {
  const now = new Map(), P = isle.parsed;
  for (const sec of P.sections) for (const d of sec.decors) now.set(d, [sec.cx * SECTION + d.x, sec.cz * SECTION + d.z, d.y, d.beta, d.body]);
  for (const pl of kitPlaced(isle)) now.set(pl, [pl.x, pl.z, pl.y, pl.beta, pl.kit]);
  let box = null; const grow = (x, z, r) => { box = box ? [Math.min(box[0], x - r), Math.min(box[1], z - r), Math.max(box[2], x + r), Math.max(box[3], z + r)] : [x - r, z - r, x + r, z + r]; };
  const R = 2500;   // (an object's reach: the size of a house)
  for (const [k, v] of now) { const o = shadeWatch.pos.get(k); if (!o || o.some((x, i) => x !== v[i])) { grow(v[0], v[1], R); if (o) grow(o[0], o[1], R); } }
  for (const [k, o] of shadeWatch.pos) if (!now.has(k)) grow(o[0], o[1], R);
  shadeWatch.pos = now; return box;
}
function objectsSig(isle) {
  let h = 0; const P = isle.parsed;
  for (const sec of P.sections) { h = (h * 31 + sec.decors.length) | 0; for (const d of sec.decors) { const g = isleEdit.groupOf.get(d); h = (h * 31 + d.x * 3 + d.y * 7 + d.z * 11 + d.beta * 13 + d.body + (g && !g.visible ? 7919 : 0)) | 0; } }
  for (const pl of kitPlaced(isle)) {
    h = (h * 31 + pl.x * 3 + pl.y * 7 + pl.z * 11 + pl.beta) | 0;
    const kit = kitById(pl.kit); if (kit) for (const p of kit.parts) h = (h * 31 + p.x * 3 + p.y * 7 + p.z * 11 + p.beta + (p.q ? Math.round(p.q[0] * 1000 + p.q[1] * 3000) : 0)) | 0;
  }
  return h;
}
function shadeWatchFrame(now) {
  if (!shadeWatch || state.mode !== 'isle' || !state.isleShown || !state.isleShown.parsed || !isleShade.occReady) return;
  const isle = state.isleShown; let sig; try { sig = objectsSig(isle); } catch { return; }
  if (shadeWatch.isle !== isle) { shadeWatch.isle = isle; shadeWatch.sig = sig; shadeWatch.pending = false; objectsMoved(isle); return; }
  if (sig !== shadeWatch.sig) { shadeWatch.sig = sig; shadeWatch.pending = true; if (fineAO) { fineAO.dirty = true; fineAO.at = 0; } const box = objectsMoved(isle); if (typeof grassAOSchedule === 'function' && grass.root && box) grassAOSchedule(700, box); }
  if (shadeWatch.pending && now - shadeWatch.last > 80) {   // the broad picture: about twelve times a second while it moves (~3 ms each)
    shadeWatch.last = now; shadeWatch.pending = false; clearTimeout(isleShade.timer);
    try { bakeGroundShade(); } catch (err) { console.warn('ground shade', err); }
    if (fineAO) fineAO.at = 0;
  }
}

