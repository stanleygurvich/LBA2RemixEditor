import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
P.one("""    cover = cover || (cell => bricksCover(g, lib, cell, xm, ym, zm));""",
      """    const cov0 = cover || (cell => bricksCover(g, lib, cell, xm, ym, zm)), seen = new Map();   // (asked once per cell: an actor's pixels share a few cells)
    cover = cell => { let v = seen.get(cell); if (v === undefined) { v = cov0(cell); seen.set(cell, v); } return v; };""")
P.save()
