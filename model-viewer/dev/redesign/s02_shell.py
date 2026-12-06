# Step 2: the shell's styles and behaviour, and the Objects panel in two views (the scene and what is picked; the Library).
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, MV
P = Patch('next.html')
R = MV + 'dev/redesign/'

# ---- styles: the old page grid goes (two columns, the panels floating); the shell's sheet comes in at the end
P.one("  #app { display: grid; grid-template-columns: 264px 1fr; height: 100%; }\n", "")
P.one("  #app.side-off { grid-template-columns: 1fr; }\n", "")
P.one("  #app.playing { grid-template-columns: 1fr; }\n", "")
P.one("  #app.playing > aside { display: none; }\n", "")
P.one("  #app.side-off > aside { display: none; }\n", "")
P.one("""  @media (max-width: 720px) {
    #app { grid-template-columns: 1fr; grid-template-rows: 45% 55%; }
    aside { border-right: 0; border-bottom: 1px solid var(--line); }
  }
""", "")
P.one("  #islePanel.folded { width: auto !important; min-width: 160px; }\n  #islePanel.folded #ipBody { display: none; }\n", "")
P.one("  #islePanel:has(#ipObjects.editing) { width: 310px; }\n", "")
P.one("  #omBox:not(.f-kit) #kitSec { display: none !important; }\n  #omBox #kitSec { padding: 4px 2px 0; border-top: 1px solid var(--line); margin-top: 4px; }\n", "")
P.one("</style>", open(R + 'shell.css', encoding='utf-8').read() + "</style>")

# ---- the Objects panel: Scene | Library on top; your kits and the parts tray in the Library with a search
kit = P.take('kitSec')
P.one('''      <div id="ipObjects">
''', '''      <div id="ipObjects">
        <div id="ipView" class="seg"><button data-view="scene" title="Everything on the island, and what is picked">Scene</button><button data-view="lib" title="Your kitbash and the parts tray: things to place">Library</button></div>
''')
P.one('''        <div id="ipKitBlock" hidden>''', '''        <div id="libBox">
          <input id="libFind" type="search" placeholder="Find a kit or a part…" autocomplete="off">
          ''' + kit + '''
        </div>
        <div id="libSel" hidden><span>Picked: <b id="libSelName"></b></span><button id="libSelGo" title="Back to the scene's list and what is picked">Inspect</button></div>
        <div id="ipKitBlock" hidden>''')

# ---- behaviour
# the Objects panel no longer floats: nothing to place or fold (its help is the dock's)
a = P.s.index("function placeIslePanel() {"); b = P.s.index("const saveIp = ", a)
P.s = P.s[:a] + """function placeIslePanel() { const p = opt('islePanel'); p.style.left = p.style.top = p.style.right = p.style.maxHeight = ''; }   // (it lives in the dock: see The shell)
""" + P.s[b:]; P.n += 1
# each floating panel kept itself under the tool bar: the dock does that now
for pid in ("opt('islePanel')", "document.getElementById('blockPanel')", "document.getElementById('scriptPanel')", "opt('actorPanel')", "opt('zonePanel')", "opt('dialPanel')", "opt('modelPanel')"):
    P.one("new ResizeObserver(() => { const tb = document.getElementById('toolbar'); " + pid + ".style.top = `${tb.offsetTop + tb.offsetHeight + 8}px`; }).observe(document.getElementById('toolbar'));\n", "")
P.one("opt('ipAdd').textContent = isleEdit.adding ? 'Stop' : '+ Object';", "opt('ipAdd').querySelector('.lb').textContent = isleEdit.adding ? 'Stop' : 'Object'; opt('ipAdd').classList.toggle('on', !!isleEdit.adding);")
# the world's look opens in the dock (and unfolds it)
P.one("function setWorldOpen(v) { worldUi.panel = !!v; saveWorld(); updateLightPanel(); renderWorldMenu(); }",
      "function setWorldOpen(v) { worldUi.panel = !!v; if (v && uiCfg.dockOff) { uiCfg.dockOff = false; saveUi(); } saveWorld(); updateLightPanel(); renderWorldMenu(); uiSyncSoon(); }")
# the shell itself, last in the page's script
i = P.s.rindex("</script>")
P.s = P.s[:i] + open(R + 'shell.js', encoding='utf-8').read() + P.s[i:]; P.n += 1
P.save()
