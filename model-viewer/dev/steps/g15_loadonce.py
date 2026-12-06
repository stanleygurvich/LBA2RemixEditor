import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# opening the game folder (and putting your edits back): what is rebuilt whenever the island changes waits until it is
# all in, so it is built once (the lagoon was built three times on the way, 1.3 s each)
P.one("""async function openGameFolder(files) {""", """async function openGameFolder(files) {
  state.loading = true;
  try { await openGameFolderNow(files); } finally { state.loading = false; }
}
async function openGameFolderNow(files) {""")
P.one("""  if (sig !== lagoon.sig && !lagBrush.down) { lagoon.sig = sig; if (isle) lagoonBuild(isle); else lagoonClear(); lagoonUi(); }""",
      """  if (sig !== lagoon.sig && !lagBrush.down && !state.loading) { lagoon.sig = sig; if (isle) lagoonBuild(isle); else lagoonClear(); lagoonUi(); }   // (not while the game is being opened: once, after)""")
P.one("""function scheduleGroundShade() { clearTimeout(isleShade.timer); isleShade.timer = setTimeout(bakeGroundShade, 250); }""",
      """function scheduleGroundShade() { clearTimeout(isleShade.timer); isleShade.timer = setTimeout(() => { if (state.loading) scheduleGroundShade(); else bakeGroundShade(); }, 250); }   // (once the game is open)""")
P.save()
