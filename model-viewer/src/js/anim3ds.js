/* --- 3D-sprite animations (ANIM3DS.HQR), for actors flagged ANIM_3DS (1 << 18, always with SPRITE_3D) ---
   Entries 0–126 are frames, each a one-sprite graph bank drawn like SPRITES.HQR (AffGraph, 1:1); the last entry lists
   the 13 animations: { char name[4]; s16 first, last } (COMMON.H T_ANIM_3DS, PERSO.CPP). Such an actor's sprite field is
   its start frame; the U32 after its colour picks the animation it runs to the end of, at the S16 after it in frames a
   second (0: a still frame; DISKFUNC.CPP, OBJECT.CPP StartInitObj). RESS.HQR entry 43 (RESS_ANIM3DS_GPC) holds a row of
   8 S16 per frame, read by frame number (OBJECT.CPP): the screen offset dx, dy, then the box XMin XMax YMin YMax ZMin
   ZMax. It has 125 rows for 127 frames, so the last two frames (DESI 125–126) take the last row here (the game reads
   past the table). Before this, these 42 actors (all indoors) were drawn with the unrelated SPRIRAW/SPRITES picture of
   the same number. */
state.anim3ds = null; state.anim3dsList = null; state.anim3dsCache = new Map();
function readAnim3dsList(entries) {
  const e = entries[entries.length - 1]; if (!e || e.empty) return [];
  const d = hqrEntryData(e), out = [], s16 = o => ((d[o] | (d[o + 1] << 8)) << 16) >> 16;
  for (let o = 0; o + 8 <= d.length; o += 8) out.push({ name: String.fromCharCode(...d.subarray(o, o + 4)).replace(/\0[\s\S]*$/, ''), first: s16(o + 4), last: s16(o + 6) });
  return out;
}
function anim3dsFrame(num) {
  if (state.anim3dsCache.has(num)) return state.anim3dsCache.get(num);
  let v = null;
  try {
    const E = state.anim3ds, e = E && num >= 0 && num < E.length - 1 ? E[num] : null;
    if (e && !e.empty) {
      const img = decodeGraph(hqrEntryData(e), 0);
      const zv = state.ress && state.ress[43] && hqrEntryData(state.ress[43]), rows = zv ? zv.length >> 4 : 0;
      const zd = rows ? new DataView(zv.buffer, zv.byteOffset, zv.byteLength) : null, row = Math.min(num, rows - 1);
      const Z = k => (zd ? zd.getInt16(row * 16 + k * 2, true) : 0);
      v = { ...img, raw: false, dx: Z(0), dy: Z(1), box: [Z(2), Z(3), Z(4), Z(5), Z(6), Z(7)] };
    }
  } catch { v = null; }
  state.anim3dsCache.set(num, v); return v;
}
// an actor's picture: its 3D-sprite animation's frame, or its sprite (null for a model, or what is not open)
const actorPicture = o => !(o.flags & SPRITE_3D) ? null : o.flags & ANIM_3DS ? anim3dsFrame(o.sprite) : actorSprite(o.sprite);
function anim3dsOf(o) {   // what an ANIM_3DS actor runs: { name, first, last } of its animation, from its start frame
  const a = state.anim3dsList && state.anim3dsList[o.anim3ds];
  return a ? { ...a, from: o.sprite, fps: o.fps || 0 } : null;
}
