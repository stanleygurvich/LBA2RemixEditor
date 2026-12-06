import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
P.one("""  if (sig !== lagoon.sig && !lagBrush.down && !state.loading) {""",
      """  const seaStale = isle && isle.parsed && seaMap.key !== `${isle.name}:${isle.parsed.__sk}:${isleShade.terrainVer || 0}`;   // (the sea map is made later this frame: built on it once it is)
  if (sig !== lagoon.sig && !lagBrush.down && !state.loading && !seaStale) {""")
P.save()
