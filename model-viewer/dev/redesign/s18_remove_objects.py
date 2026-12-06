# Step 18: removing terrain takes what stood on it. Sculpt > Area > Remove used to leave the island's objects and the
# placed kits standing in the air over the new sea; now the objects and kits on ground that went under the water go with
# it, in the same undo step: only what stood on ground that was dry and inside the selection (boats and piers over the
# water stay; so do objects put under the water on purpose).
#   python s18_remove_objects.py [file]      (default next.html)
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch(sys.argv[1] if len(sys.argv) > 1 else 'next.html')
P.one("""  areaLooks(touched, touch); for (const s of touched) rebuildSectionMesh(s);
  if (touch.size) commitIsleEdit(touch, 'removed terrain'); AREA.sel.clear(); AREA.base = null; areaShow(); status('Removed: that ground is sea now (Ctrl+Z brings it back).');""",
"""  // what stood on it goes too: objects and kits on ground that was dry before and is under the water now, inside what was
  // removed (boats, buoys and piers out over water that always was water stay where they are)
  let goneObj = 0, goneKit = 0; const isle = state.isleShown, kit0 = kitState();
  const sunk = (x, z) => { const y0 = base.get(Math.round(x / SQUARE) * 8192 + Math.round(z / SQUARE)); if (y0 === undefined || y0 <= -12) return false; const g = groundHeight(P, x, z); return g !== null && g <= -12; };
  for (const s of touched) { const keep = s.decors.filter(d => !sunk(s.cx * SECTION + d.x, s.cz * SECTION + d.z));
    if (keep.length !== s.decors.length) { snapSection(touch, s, 'decors'); goneObj += s.decors.length - keep.length; s.decors = keep; renumber(s); } }
  const kl = kitPlaced(isle);
  for (let i = kl.length - 1; i >= 0; i--) if (sunk(kl[i].x, kl[i].z)) { kl.splice(i, 1); goneKit++; }
  areaLooks(touched, touch); for (const s of touched) rebuildSectionMesh(s);
  if (goneObj) buildIsleObjects(isle); if (goneKit) { kitSave(); buildKitLayer(); }
  if (touch.size) { commitIsleEdit(touch, 'removed terrain'); if (goneKit) { const h = isleHist(isle); h.undo[h.undo.length - 1].kits = { before: kit0, after: kitState() }; } }
  AREA.sel.clear(); AREA.base = null; areaShow();
  status(`Removed: that ground is sea now${goneObj || goneKit ? `, and the ${[goneObj ? goneObj + ' object' + (goneObj > 1 ? 's' : '') : '', goneKit ? goneKit + ' kit' + (goneKit > 1 ? 's' : '') : ''].filter(Boolean).join(' and ')} on it` : ''} (Ctrl+Z brings it back).`);""")
P.save()
