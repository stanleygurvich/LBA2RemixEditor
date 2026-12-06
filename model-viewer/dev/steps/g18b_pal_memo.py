import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
P.one("""    if (x && x.length >= 812) {
      const off = new DataView(x.buffer, x.byteOffset, x.byteLength).getInt32(4, true);""", """    if (x && x.length >= 812) {
      if (interiorPalette.memo && interiorPalette.memo.x === x) return interiorPalette.memo.res;   // (the same one while RESS is: what is drawn with it is kept by it)
      const off = new DataView(x.buffer, x.byteOffset, x.byteLength).getInt32(4, true);""")
P.one("""      return { pal: x.slice(off, off + 768), clut: fog + 65536 <= x.length ? x.subarray(fog, fog + 65536) : null, src: 'RESS.HQR entry 42 (interior palette)' };""",
      """      const res = { pal: x.slice(off, off + 768), clut: fog + 65536 <= x.length ? x.subarray(fog, fog + 65536) : null, src: 'RESS.HQR entry 42 (interior palette)' };
      interiorPalette.memo = { x, res }; return res;""")
P.save()
