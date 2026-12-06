# Step 12: building as a survival game's build menu, with Blender's keys (see build.js). The Objects bar gets a hotbar and
# a Build button; the build menu (B) has every piece by kind; Shift+A, Shift+D, H / Alt+H, Tab, N, Numpad ., Home and ?
# work as in Blender; what is in hand turns with Z and X before it is put down.
#   python s12_build.py [file]      (default next.html)
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, MV
P = Patch(sys.argv[1] if len(sys.argv) > 1 else 'next.html')
R = MV + 'dev/redesign/'

# ---- markup: the hotbar and the Build button lead the Objects bar; the build menu sits above it; the key sheet; a key button
P.one('''    <div id="objBar" class="tool-bar" hidden>
''', '''    <div id="buildMenu" hidden>
      <div id="bbTop"><b>Build</b><input id="bbFind" type="search" placeholder="Find any piece: a model number, a kit, a part…" autocomplete="off">
        <span id="bbKitActs" hidden><button id="bbKitNew" title="A new empty kit, placed and opened where you look">New kit</button><button id="bbKitExport" title="Save every kit to a file">Export</button><label class="btn" title="Load kits from a file you exported">Import<input id="bbKitImport" type="file" accept=".json,application/json"></label></span>
        <button id="bbClose" title="Close (B, Esc)">&#10005;</button></div>
      <div id="bbCats"></div>
      <div id="bbGrid"></div>
    </div>
    <div id="objBar" class="tool-bar" hidden>
      <span class="tb-group"><button class="tb-btn" id="bbOpen" title="The build menu: every piece by kind (B)"><span class="ic">&#9638;</span>Build<span class="k">B</span></button><span id="bbHot" title="The last nine pieces you used: keys 1 to 9"></span><span class="tb-sep"></span></span>
''')
# the gizmo's tools (Move, Turn, Scale, the grid, the magnet) as Blender's tool shelf down the left of the view
shelf = P.take('moveSeg').replace('class="only-isle tb-group" id="moveSeg"', 'class="only-isle tb-group" id="moveSeg"').replace('<span class="tb-sep"></span>', '<span class="sh-sep"></span>')
P.one('''<div id="toolDock">''', '''<div id="toolShelf">''' + shelf + '''</div>
    <div id="toolDock">''')
P.one('''    <div id="playHud" hidden>''', '''    <div id="keySheet" hidden></div>
    <div id="playHud" hidden>''')
P.one('''      <button class="tog" id="dockBtn" title="Show or hide the editing panel on the right (Tab)">&#9707;</button>''',
      '''      <button class="tog" id="keysBtn" title="Every key (?)">?</button>
      <button class="tog" id="dockBtn" title="Show or hide the editing panel on the right (N)">&#9707;</button>''')
P.one('''<button id="dockFold" title="Fold the panel away (Tab)">''', '''<button id="dockFold" title="Fold the panel away (N)">''')

# ---- Tab: Blender's edit mode (the picked model's editor, and back); N has the panel now
P.one("""window.addEventListener('keydown', e => {   // Tab: the dock away and back (not while typing, not while playing)
  if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || (typeof play === 'object' && play && play.on) || opt('dockBtn').disabled) return;
  e.preventDefault(); setDockOff(!uiCfg.dockOff);
});""", """window.addEventListener('keydown', e => {   // Tab: the picked model's editor and back, as Blender's edit mode (N: the panel)
  if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || (typeof play === 'object' && play && play.on)) return;
  if (bbTab()) e.preventDefault();
});""")

# ---- what is in hand turns before it is put down (Z, X): its ghost, and what is put down
P.one("""  const y = groundHeight(isle.parsed, point.x, point.z);
  isleEdit.ghost.position.set(point.x, y ?? point.y, point.z);""", """  const y = groundHeight(isle.parsed, point.x, point.z);
  isleEdit.ghost.position.set(point.x, y ?? point.y, point.z); isleEdit.ghost.quaternion.setFromRotationMatrix(betaMatrix(placeBeta()));""")
P.one("""  const d = { index: sec.decors.length, body: isleEdit.addModel, x: 0, y: 0, z: 0, codeJeu: 0, beta: 0, numvar: 0, box: [0, 0, 0, 0, 0, 0], raw: null };""",
      """  const d = { index: sec.decors.length, body: isleEdit.addModel, x: 0, y: 0, z: 0, codeJeu: 0, beta: placeBeta(), numvar: 0, box: [0, 0, 0, 0, 0, 0], raw: null };""")
P.one("""  addKitPart(p, isleEdit.addModel, null, 0, null);""", """  addKitPart(p, isleEdit.addModel, null, placeBeta(), null);""")
P.one("""  kitEdit.ghost.position.copy(kitPlacePoint(g.point)); kitEdit.ghost.visible = true;""", """  kitEdit.ghost.position.copy(kitPlacePoint(g.point)); kitEdit.ghost.quaternion.setFromRotationMatrix(betaMatrix(placeBeta())); kitEdit.ghost.visible = true;""")
P.one("""pl = { id: kitUid(), kit: id, x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), beta: 0 }; kitPlaced(isle).push(pl); });
    if (!e.shiftKey) kitStopPlacing();""", """pl = { id: kitUid(), kit: id, x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), beta: placeBeta() }; kitPlaced(isle).push(pl); });
    if (!e.shiftKey) kitStopPlacing();""")
P.one("""  if (kitEdit.placingPart && kitEdit.partGhost) { if (!s) { kitEdit.partGhost.visible = false; return; } kitEdit.partGhost.position.copy(s.p); kitEdit.partGhost.visible = true; }""",
      """  if (kitEdit.placingPart && kitEdit.partGhost) { if (!s) { kitEdit.partGhost.visible = false; return; } kitEdit.partGhost.position.copy(s.p); if (kitEdit.placingPart !== 'copy') kitEdit.partGhost.quaternion.setFromRotationMatrix(betaMatrix(placeBeta())); kitEdit.partGhost.visible = true; }""")
P.one("""    kitStep('made a new kit', () => { const kit = newKit(isle); pl = { id: kitUid(), kit: kit.id, x: Math.round(s.p.x), y: Math.round(s.p.y), z: Math.round(s.p.z), beta: 0 }; kitPlaced(isle).push(pl); });""",
      """    kitStep('made a new kit', () => { const kit = newKit(isle); pl = { id: kitUid(), kit: kit.id, x: Math.round(s.p.x), y: Math.round(s.p.y), z: Math.round(s.p.z), beta: placeBeta() }; kitPlaced(isle).push(pl); });""")
P.one("""id = kit.next++; kit.parts.push({ id, from: -1, own, name: t.name, x: Math.round(v.x), y: Math.round(v.y), z: Math.round(v.z), beta: 0, keep: null,""",
      """id = kit.next++; kit.parts.push({ id, from: -1, own, name: t.name, x: Math.round(v.x), y: Math.round(v.y), z: Math.round(v.z), beta: mod4096(placeBeta() - (pl.beta || 0)), keep: null,""")

P.one("</style>", open(R + 'build.css', encoding='utf-8').read() + "</style>")
i = P.s.rindex("</script>")
P.s = P.s[:i] + open(R + 'build.js', encoding='utf-8').read() + P.s[i:]; P.n += 1
P.save()
