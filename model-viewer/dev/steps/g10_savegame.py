import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, SRC
order = open(SRC + 'order.txt', encoding='utf-8', newline='').read()
if 'js/savegame.js' not in order:
    nl = '\r\n' if '\r\n' in order else '\n'
    assert ('js/voices.js' + nl) in order
    order = order.replace('js/voices.js' + nl, 'js/voices.js' + nl + 'js/savegame.js' + nl, 1)
    open(SRC + 'order.txt', 'w', encoding='utf-8', newline='').write(order)
P = Patch()
# File menu: open a saved game; and the panel
P.one("""        <label class="mi" for="folderInput">Open game folder…</label>""",
      """        <label class="mi" for="folderInput">Open game folder…</label>
        <label class="mi" for="saveInput" title="A saved game (.LBA, the game's SAVE folder): its picture, scene, chapter, inventory, holomap and story variables. Read only">Open saved game…</label>""")
P.one("""    <div id="dialPanel" hidden>""", """    <input type="file" id="saveInput" accept=".lba,.LBA" hidden>
    <div id="savePanel" hidden>
      <div class="row" style="gap:6px"><b style="font-size:13px">Saved game</b><span style="flex:1"></span><button id="svPlay">Play from here</button><button id="svClose">Close</button></div>
      <div id="svBody"></div>
    </div>
    <div id="dialPanel" hidden>""")
P.after("""  #dialPanel[hidden] { display: none; }""", """
  #savePanel { position: absolute; top: 52px; right: 10px; bottom: 44px; width: min(460px, calc(100% - 20px)); z-index: 5; display: flex; flex-direction: column; gap: 6px; overflow: auto;
    background: rgba(22,24,29,.98); border: 1px solid var(--line); border-radius: 6px; padding: 10px; font-size: 12px; }
  #savePanel[hidden] { display: none; }
  #savePanel .sv-top { display: flex; gap: 10px; align-items: flex-start; }
  #svPic { width: 192px; height: 144px; image-rendering: pixelated; border: 1px solid var(--line); border-radius: 3px; flex: none; }
  #savePanel .sv-facts { flex: 1; min-width: 0; row-gap: 2px; }
  #savePanel .ip-sec-h { margin-top: 6px; }
  #savePanel .sv-items { display: flex; flex-wrap: wrap; gap: 4px; }
  #savePanel .sv-item { background: #20252d; border: 1px solid #333a45; border-radius: 3px; padding: 1px 6px; }
  #savePanel .sv-list { line-height: 1.6; color: var(--text); }
  #savePanel .hint { font-size: 11px; color: var(--muted); }""")
# a saved game opened like any file (Open files…, dropped)
P.one("""function addArchive(name, buf) {
  const upper = name.toUpperCase();""", """function addArchive(name, buf) {
  const upper = name.toUpperCase();
  if (/\\.LBA$/.test(upper)) { openSave(name.split(/[\\\\/]/).pop(), buf); return; }""")
# Play from a given spot (a saved game's), with its behaviour
P.one("""function playStart(fromScene) {""", """function playStart(fromScene, at) {   // at: { x, z, beta, beh } to start there (a saved game's start)""")
P.one("""  let spot = heroSpotOf(isle);
  if (fromScene) {""", """  let spot = at || heroSpotOf(isle);
  if (fromScene && !at) {""")
P.one("""  play.group = H.group; islandRoot.add(H.group); motionReset(H.body);""", """  if (at && at.beh) play.behWant = at.beh;
  play.group = H.group; islandRoot.add(H.group); motionReset(H.body);""")
P.save()
