import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, SRC
order = open(SRC + 'order.txt', encoding='utf-8', newline='').read()
if 'js/holo-plan.js' not in order:
    nl = '\r\n' if '\r\n' in order else '\n'
    assert ('js/screens.js' + nl) in order
    order = order.replace('js/screens.js' + nl, 'js/screens.js' + nl + 'js/holo-plan.js' + nl, 1)
    open(SRC + 'order.txt', 'w', encoding='utf-8', newline='').write(order)
P = Patch()
P.one("""        <button class="mi" id="resetBtn">Reset view</button>""", """        <button class="mi" id="holoBtn" title="The island's plan from the holomap (HOLOMAP.HQR), every scene marked where it is: click one to go there">Island plan (holomap)…</button>
        <button class="mi" id="resetBtn">Reset view</button>""")
P.one("""    <div id="picView" hidden>""", """    <div id="holoView" hidden><div class="hv-box"><canvas id="hvCanvas" width="640" height="480"></canvas><div class="pv-bar"><span id="hvCap"></span><button id="hvClose">Close</button></div></div></div>
    <div id="picView" hidden>""")
P.after("""  #picView .pv-nav { cursor: pointer; font-size: 18px; line-height: 18px; padding: 2px 10px; }""", """
  #holoView { position: fixed; inset: 0; z-index: 50; background: rgba(6,7,9,.88); display: flex; align-items: center; justify-content: center; }
  #holoView[hidden] { display: none; }
  #holoView .hv-box { display: flex; flex-direction: column; align-items: center; gap: 8px; max-width: 96vw; }
  #hvCanvas { display: block; width: min(92vw, calc((100vh - 90px) * 4 / 3)); height: auto; aspect-ratio: 4 / 3; image-rendering: pixelated; box-shadow: 0 6px 30px #000; border-radius: 3px; }
  #holoView .pv-bar { color: #cfd6e0; font-size: 12px; flex-wrap: wrap; justify-content: center; max-width: 92vw; }""")
P.save()
