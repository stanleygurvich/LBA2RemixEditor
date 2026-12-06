import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
P.one("""   its script, and a duplicated actor gets copies for its copied scripts. The checksum is only compared
   with saved games (a mismatch puts Twinsen back at the scene's start), so it is kept. SCENE.HQR entry
   0 is the size of the largest scene, which the game sizes its scene buffer by. */""",
"""   its script, and a duplicated actor gets copies for its copied scripts. The checksum is what a saved game
   is matched against (SAVEGAME.CPP): when they match, the save's actors, zones, timers and spent script bytes
   are loaded into the scene; when they differ, the scene starts afresh at Twinsen's start. So a scene that
   differs from the file is written with a checksum of its own (sceneSum), and a save made in it as it was
   starts it afresh instead of loading old actors into new ones. SCENE.HQR entry 0 is the size of the largest
   scene, which the game sizes its scene buffer by. */""")
P.one("""  u32(sc.checksum);
  s16(sc.zones.length);""", """  const sumAt = p; u32(sc.checksum);
  s16(sc.zones.length);""")
P.one("""  bytes(sc.tail);
  return buf.slice(0, p);
}""", """  bytes(sc.tail);
  const out = buf.slice(0, p); out.sumAt = sumAt; return out;
}
// a changed scene's checksum: FNV-1a of its bytes without the checksum itself, never the file's own value
function sceneSum(data, fileSum) {
  let h = 0x811c9dc5;
  for (let i = 0; i < data.length; i++) if (i < data.sumAt || i >= data.sumAt + 4) h = Math.imul(h ^ data[i], 16777619) >>> 0;
  return h === fileSum >>> 0 ? (h ^ 1) >>> 0 : h;
}""")
P.one("""    const sc = state.scenes[n], data = writeScene(sc), orig = hqrEntryData(E[n + 1]);
    if (data.length === orig.length && data.every((v, i) => v === orig[i])) continue;""",
"""    const sc = state.scenes[n], data = writeScene(sc), orig = hqrEntryData(E[n + 1]), fileSum = parseScene(orig, n).checksum;
    new DataView(data.buffer).setUint32(data.sumAt, fileSum, true);   // (compared with the file as the file has it)
    if (data.length === orig.length && data.every((v, i) => v === orig[i])) continue;
    new DataView(data.buffer).setUint32(data.sumAt, sceneSum(data, fileSum), true);""")
P.save()
