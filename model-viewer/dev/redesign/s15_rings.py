# Step 15: the gizmo's turning rings only when turning. Move shows the arrows and the one ring at the bottom (a turn round
# the up axis, as the game turns objects); Turn shows the rings. Neither shows the big ring that faces the camera or the
# free-turning ball between the rings.
#   python s15_rings.py [file]      (default next.html)
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch(sys.argv[1] if len(sys.argv) > 1 else 'next.html')
P.one("  if (both) { turnGizmo.showX = turnGizmo.showZ = kind === 'kitpart'; if (turnGizmo.object !== gizmoPivot) turnGizmo.attach(gizmoPivot); }",
      "  if (both) { turnGizmo.showX = turnGizmo.showZ = false; if (turnGizmo.object !== gizmoPivot) turnGizmo.attach(gizmoPivot); }   // (Move: only the bottom ring; Turn has them all)")
P.one("recolorGizmo(isleGizmo); recolorGizmo(turnGizmo); recolorGizmo(gizmo);", """recolorGizmo(isleGizmo); recolorGizmo(turnGizmo); recolorGizmo(gizmo);
// no ring facing the camera and no free-turning ball: only the axis rings (turning on them is all the game's objects can do)
for (const tc of [isleGizmo, turnGizmo]) { const G = tc._gizmo; if (!G) continue;
  for (const grp of [G.gizmo && G.gizmo.rotate, G.picker && G.picker.rotate, G.helper && G.helper.rotate]) if (grp) for (const o of [...grp.children]) if (o.name === 'E' || o.name === 'XYZE') grp.remove(o); }""")
P.save()
