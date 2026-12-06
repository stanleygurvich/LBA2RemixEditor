# Step 5: characters and items. With a model open, the dock holds its panel: the switch into editing, the animation it is
# shown in (out of the browser on the left), and under them the editing tools. A picked light's settings come first.
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch('next.html')

P.one('''      <label class="tog only-body" title="Paint colours, move points, change spheres (the model stays in its rest pose)"><input type="checkbox" id="optModelEdit"> Edit model</label>\n''', '')
anim = P.take('animSec')
P.one('''    <div class="dock-pane" data-pane="edit">
''', '''    <div class="dock-pane" data-pane="edit">
    <div id="bodyPanel" class="only-body" hidden>
      <label class="edit-tog" title="Paint colours, move points, change spheres, shape the head and the eyes (the model stays in its rest pose while you edit)"><input type="checkbox" id="optModelEdit"><span>&#9998; Edit this model</span></label>
      ''' + anim + '''
    </div>
''')
P.one("const DOCK_NAMES = { actorPanel: 'Actors',", "const DOCK_NAMES = { bodyPanel: 'Model', actorPanel: 'Actors',")
P.one("  // the bar of the Objects tool: what you add, how the gizmo moves it", "  opt('ipInsp').classList.toggle('lit', !!(typeof lightEdit !== 'undefined' && lightEdit && lightEdit.sel));   // a light is picked: its settings first\n  // the bar of the Objects tool: what you add, how the gizmo moves it")
P.one("</style>", """
  /* ---- step 5: a model's panel (characters, items); a picked light's settings first */
  #dock #bodyPanel { padding: 10px 10px 0; display: flex; flex-direction: column; gap: 8px; }
  #bodyPanel #animSec { padding: 0 0 10px; border: 0; border-bottom: 1px solid var(--line); }
  #bodyPanel .edit-tog { display: flex; }
  #bodyPanel .edit-tog input { display: none; }
  #bodyPanel .edit-tog span { flex: 1; text-align: center; padding: 6px 10px; border: 1px solid var(--accent); border-radius: var(--r); color: var(--on-fg); cursor: pointer; font-weight: 600; }
  #bodyPanel .edit-tog span:hover { background: rgba(255,200,90,.08); }
  #bodyPanel .edit-tog input:checked + span { background: var(--on-bg); }
  #bodyPanel .edit-tog input:checked + span::after { content: ' (on)'; font-weight: 400; color: var(--muted); }
  #dock #modelPanel { padding-top: 8px; }
  #ipInsp > .ip-who, #ipInsp > #ipBadges, #ipInsp > #ipScope, #ipInsp > #liNone { order: -3; }
  #ipInsp.lit > #ipLightSecBox { order: -2; }
  .om-tools { flex-wrap: wrap; }
  #omFind { flex: 1 1 80px; }
</style>""")
P.save()
