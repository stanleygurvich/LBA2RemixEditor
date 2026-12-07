import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- what takes a sheen, by object: a block used six times or fewer in the room (a bench, chairs, pots, pillars, a machine),
#     things and sprite objects; floors and walls are blocks laid all over the room. The bricks' kinds couldn't tell: a bench's
#     six bricks were plain faces, pieces and a floor-like tile, and only some of them shone. Kept beside each block's recolour
#     table (a second byte: lutOf is now red-green) ---
P.one("""  if (!roomLight.lutOf) { const L = roomLight.lutOf = new THREE.DataTexture(new Uint8Array(256), 256, 1, THREE.RedFormat); L.magFilter = L.minFilter = THREE.NearestFilter; L.unpackAlignment = 1; }
  roomLight.lutOf.image.data.fill(0); if (rc) roomLight.lutOf.image.data.set(rc.of); roomLight.lutOf.needsUpdate = true;""",
      """  if (!roomLight.lutOf) { const L = roomLight.lutOf = new THREE.DataTexture(new Uint8Array(512), 256, 1, THREE.RGFormat); L.magFilter = L.minFilter = THREE.NearestFilter; L.unpackAlignment = 2; }
  { const LD = roomLight.lutOf.image.data; for (let b = 0; b < 256; b++) LD[b * 2] = rc ? rc.of[b] : 0; } roomLight.lutOf.needsUpdate = true;   // (red: the recolour table; green: an object, roomObjFlags)""")
P.one("""function roomPalTex(pal, rc) {""", """function roomObjFlags(grid, lib) {   // each block: an object (six copies or fewer here) or not
  if (roomLight.objKey === roomLight.vKey || !roomLight.lutOf) return;
  const n = new Int32Array(256); for (const ci of roomLight.drawnCi || []) n[grid.cells[ci]]++;
  const LD = roomLight.lutOf.image.data;
  for (let b = 1; b < 256; b++) { const blk = lib.blocks[b - 1], vol = blk ? Math.max(1, blk.dx * blk.dy * blk.dz) : 1; LD[b * 2 + 1] = n[b] > 0 && n[b] / vol <= 6.5 ? 255 : 0; }
  roomLight.lutOf.needsUpdate = true; roomLight.objKey = roomLight.vKey;
}
function roomPalTex(pal, rc) {""")
P.one("""  if ((roomFx.sheen ?? 0.6) > 0) { mkRT('rtSh'); if (roomLight.sheenGeo !== geo) {""",
      """  roomPalTex(pal, roomRecolorFor(grid, pal)); roomObjFlags(grid, lib); U.uLutOf.value = roomLight.lutOf;
  if ((roomFx.sheen ?? 0.6) > 0) { mkRT('rtSh'); if (roomLight.sheenGeo !== geo || roomLight.sheenObj !== roomLight.objKey) { roomLight.sheenObj = roomLight.objKey;""")
P.one("""      if (!act7 && !thing7 && (bakeFlags(px) & 8) == 0) return;   // (floors, walls, cubes: flat)""",
      """      if (!act7 && !thing7 && texelFetch(uLutOf, ivec2(int(ob * 255.0 + 0.5), 0), 0).g < 0.5) return;   // (floors and walls: blocks laid all over the room)""")
P.save()
