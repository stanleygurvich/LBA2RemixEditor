import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, SRC
order = open(SRC + 'order.txt', encoding='utf-8', newline='').read()
if 'js/scene-head.js' not in order:
    nl = '\r\n' if '\r\n' in order else '\n'
    assert ('js/holo-plan.js' + nl) in order
    order = order.replace('js/holo-plan.js' + nl, 'js/holo-plan.js' + nl + 'js/scene-head.js' + nl, 1)
    open(SRC + 'order.txt', 'w', encoding='utf-8', newline='').write(order)
P = Patch()
# the header: the scene's own copy once set, kept in undo steps and written back
P.one("""  bytes(sc.raw.subarray(0, 56));   // island, cube, shadow, maze, mode, light, ambience, jingle""",
      """  bytes(sc.head || sc.raw.subarray(0, 56));   // island, cube, shadow, maze, mode, light, ambience, jingle (sc.head: set here, scene-head.js)""")
P.one("""    tracks: sc.tracks.map(t => t.slice()), patches: sc.patches.map(q => q.slice()), zones: sc.zones.map(z => ({ ...z, box: z.box.slice(), info: z.info.slice() })) };""",
      """    tracks: sc.tracks.map(t => t.slice()), patches: sc.patches.map(q => q.slice()), zones: sc.zones.map(z => ({ ...z, box: z.box.slice(), info: z.info.slice() })), head: sc.head ? sc.head.slice() : null };""")
P.one("""  sc.actors = v.actors.map(cloneActor); sc.tracks = v.tracks.map(t => t.slice()); sc.patches = v.patches.map(q => q.slice()); sc._scripts = null;""",
      """  sc.actors = v.actors.map(cloneActor); sc.tracks = v.tracks.map(t => t.slice()); sc.patches = v.patches.map(q => q.slice()); sc._scripts = null; sc.head = v.head ? v.head.slice() : null;""")
# Play hears the scene as it is now (its header edited or not)
P.one("""function sceneHead(sc) {
  try { const d = hqrEntryData(state.sceneHqr[sc.num + 1]); return new DataView(d.buffer, d.byteOffset, d.byteLength); } catch { return null; }
}""", """function sceneHead(sc) {
  try { return sceneHeadView(sc); } catch { return null; }
}""")
# the panel: under the actor fields
P.one("""        <div id="apButtons" class="row ip-acts">""", """        <div id="apScene" class="ip-sec" data-sec="apScene" hidden><div class="ip-sec-h" id="shTitle">This scene</div>
          <div class="grid2"><span>Music</span><span class="row" style="gap:4px; flex-wrap:nowrap"><select id="shMusic" style="flex:1; min-width:0"></select><button id="shPlay" title="Hear it (the game folder's Music)">▶</button></span></div>
          <div class="hint">Ambient sounds (SAMPLES.HQR): looping ones play all the time, the others at random</div>
          <div id="shRows" class="sh-rows"></div>
          <div class="grid4"><span title="SecondMin: the shortest wait between random sounds">Every (s)</span><input type="number" id="shMin" min="-1"><span title="SecondEcart: how much longer the wait may be">up to + (s)</span><input type="number" id="shEcart" min="0"></div>
        </div>
        <div id="apButtons" class="row ip-acts">""")
P.after("""  #savePanel .hint { font-size: 11px; color: var(--muted); }""", """
  .sh-rows { display: grid; grid-template-columns: 14px 1fr auto 52px auto; gap: 3px 6px; align-items: center; margin: 3px 0; }
  .sh-rows input[type=number] { width: 100%; min-width: 0; }
  .sh-rows label { white-space: nowrap; font-size: 11px; }
  .sh-rows .sh-say, #shPlay { padding: 0 6px; min-width: 0; }""")
P.one("""function updateActorPanel() {
  const panel = opt('actorPanel'), show = actorToolActive() && !!state.scenes; panel.hidden = !show;""",
      """function updateActorPanel() {
  const panel = opt('actorPanel'), show = actorToolActive() && !!state.scenes; panel.hidden = !show;
  if (show) updateSceneHead();""")
P.save()
