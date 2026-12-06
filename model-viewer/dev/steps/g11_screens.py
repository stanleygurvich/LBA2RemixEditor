import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, SRC
order = open(SRC + 'order.txt', encoding='utf-8', newline='').read()
if 'js/screens.js' not in order:
    nl = '\r\n' if '\r\n' in order else '\n'
    assert ('js/savegame.js' + nl) in order
    order = order.replace('js/savegame.js' + nl, 'js/savegame.js' + nl + 'js/screens.js' + nl, 1)
    open(SRC + 'order.txt', 'w', encoding='utf-8', newline='').write(order)
P = Patch()
# opened with the game folder
P.one("""/^HOLOMAP\\.HQR$/, /^ANIM3DS\\.HQR$/,""", """/^HOLOMAP\\.HQR$/, /^ANIM3DS\\.HQR$/, /^SCREEN\\.HQR$/,""")
P.one("""  if (upper.startsWith('ANIM3DS')) {""", """  if (upper.startsWith('SCREEN')) {
    state.screen = entries; state.screenName = name; renderFileList(); status(`${name}: ${screenCount()} story pictures.`); if (scriptView.open) renderScripts();
    return;
  }
  if (upper.startsWith('ANIM3DS')) {""")
P.one("""  if (state.anim3ds) lines.push(""", """  if (state.screen) lines.push(`<div>🖼 ${esc(state.screenName)} <span class="muted">· ${screenCount()} story pictures</span></div>`);
  if (state.anim3ds) lines.push(""")
# script operands: the picture of PCX / PCX_MESS_OBJ (q), the slate's (Q); SET_HOLO_POS / CLR_HOLO_POS name a scene (n)
P.one("""[71, 'MEMO_ARDOISE', 'b'], [72, 'SET_HOLO_POS', 'b'],""", """[71, 'MEMO_ARDOISE', 'Q'], [72, 'SET_HOLO_POS', 'n'],""")
P.one("""[73, 'CLR_HOLO_POS', 'b'],""", """[73, 'CLR_HOLO_POS', 'n'],""")
P.one("""[148, 'PCX', 'bb'],""", """[148, 'PCX', 'qb'],""")
P.one("""[154, 'PCX_MESS_OBJ', 'bbox']]""", """[154, 'PCX_MESS_OBJ', 'qbox']]""")
P.one("""        case 'n': out.push(`<a class="ref" data-scene="${g.v}">scene ${g.v}</a>${scenePlaceTag(g.v)}`); break;""",
      """        case 'n': out.push(`<a class="ref" data-scene="${g.v}">scene ${g.v}</a>${scenePlaceTag(g.v)}`); break;
        case 'q': out.push(`<a class="ref" data-pcx="${g.v}" title="Show it">picture ${g.v}</a>`); break;
        case 'Q': out.push(`<a class="ref" data-pcx="${g.v}" data-slate="1" title="Show it on the slate">slate picture ${g.v}</a>`); break;""")
P.one("""  else if (d.text !== undefined) openDialogue(3 + scriptView.scene.island, +d.text);""",
      """  else if (d.pcx !== undefined) showPicture(+d.pcx, !!d.slate);
  else if (d.text !== undefined) openDialogue(3 + scriptView.scene.island, +d.text);""")
# Find: where a story picture is shown
P.one("""['op', 'Instruction name'], ['limits', "Past the game's limits"]];""", """['op', 'Instruction name'], ['picture', 'Story picture'], ['limits', "Past the game's limits"]];""")
P.one("""          if (kind === 'music' && i.op === 100 && g.v === n) m = true;""", """          if (kind === 'music' && i.op === 100 && g.v === n) m = true;
          if (kind === 'picture' && (g.k === 'q' || g.k === 'Q') && g.v === n) m = true;""")
# the viewer
P.one("""    <input type="file" id="saveInput" accept=".lba,.LBA" hidden>""", """    <input type="file" id="saveInput" accept=".lba,.LBA" hidden>
    <div id="picView" hidden><div id="pvPic"></div><div class="pv-bar"><button class="pv-nav" id="pvPrev" title="The one before (←)">‹</button><span id="pvCap"></span><button class="pv-nav" id="pvNext" title="The next one (→)">›</button></div></div>""")
P.one("""        <label class="mi" for="saveInput" """, """        <button class="mi" id="picBtn" title="The story pictures of SCREEN.HQR, full screen (← → go through them)">Story pictures…</button>
        <label class="mi" for="saveInput" """)
P.after("""  #savePanel .hint { font-size: 11px; color: var(--muted); }""", """
  #picView { position: fixed; inset: 0; z-index: 50; background: rgba(6,7,9,.9); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; cursor: zoom-out; }
  #picView[hidden] { display: none; }
  #pvPic canvas { display: block; max-width: 92vw; max-height: calc(100vh - 90px); width: auto; height: auto; image-rendering: pixelated; box-shadow: 0 6px 30px #000; }
  #picView .pv-bar { display: flex; align-items: center; gap: 10px; color: #cfd6e0; font-size: 12px; }
  #picView .pv-nav { cursor: pointer; font-size: 18px; line-height: 18px; padding: 2px 10px; }""")
P.one("""opt('svClose').addEventListener('click', () => { opt('savePanel').hidden = true; });""",
      """opt('svClose').addEventListener('click', () => { opt('savePanel').hidden = true; });
opt('picBtn').addEventListener('click', () => { const m = opt('fileMenu'); if (m) m.open = false; showPicture(Math.max(0, picView.n), false); });""")
P.save()
