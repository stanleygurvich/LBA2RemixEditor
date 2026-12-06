import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# the paint moved onto a bigger sea map is the same lagoon: no rebuild for that (it was built twice after every load)
P.one("""    M = lagoon.mask = lagRegrid(M, t.image.width, t.image.height, g.x, g.y); if (grew) lagMaskSave(M); lagoon.ver++;   // (kept only when it holds all it had: a smaller map for a moment loses nothing)""",
      """    M = lagoon.mask = lagRegrid(M, t.image.width, t.image.height, g.x, g.y); if (grew) lagMaskSave(M);   // (kept only when it holds all it had: a smaller map for a moment loses nothing; the same lagoon, so not built again)""")
# the lagoon's materials, and whatever the opened game brought, built in the background too
P.one("""  lagoon.group = group; lagoon.C = C; (typeof islandRoot !== 'undefined' ? islandRoot : scene).add(group);
}""", """  lagoon.group = group; lagoon.C = C; (typeof islandRoot !== 'undefined' ? islandRoot : scene).add(group);
  if (typeof warmShaders === 'function') warmShaders();
}""")
P.one("""  try { await openGameFolderNow(files); } finally { state.loading = false; }""",
      """  try { await openGameFolderNow(files); } finally { state.loading = false; if (state.isleShown) warmShaders(); }""")
# LBA_BKG.HQR opened with the game folder: no room drawn on the way (an island is shown at the end)
P.one("""    const used = [...state.bkg.scenesOf.keys()].sort((a, b) => a - b);
    showRoom(used.length ? used[0] : 0);
    return;""", """    const used = [...state.bkg.scenesOf.keys()].sort((a, b) => a - b);
    if (!state.batch) showRoom(used.length ? used[0] : 0);   // (opened with the game folder: Citadel comes up at the end)
    return;""")
P.one("""  if (state.entriesPending) { state.entriesPending = false; renderEntries(); }
  if (state.pendingIsle) selectIsland(state.pendingIsle);""", """  if (state.entriesPending) { state.entriesPending = false; renderEntries(); }
  if (!state.pendingIsle && state.bkg && state.mode !== 'room' && state.mode !== 'isle') { const used = [...state.bkg.scenesOf.keys()].sort((a, b) => a - b); showRoom(used.length ? used[0] : 0); }   // (rooms without an island: the first one)
  if (state.pendingIsle) selectIsland(state.pendingIsle);""")
P.save()
