# Step 16: pieces go on the sea (out past the ground they float at the water's surface; over the sea floor they sit on the
# water, not under it), and a right-click puts away what is in hand (a right-drag still turns the view).
#   python s16_sea.py [file]      (default next.html)
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch(sys.argv[1] if len(sys.argv) > 1 else 'next.html')
P.one("const groundHit = () => (isleLayers.terrain && raycaster.intersectObject(isleLayers.terrain, true)[0]) || null;",
      """const groundHit = () => (isleLayers.terrain && raycaster.intersectObject(isleLayers.terrain, true)[0]) || null;
// where a piece in hand goes: the ground, or out at sea the water's surface; never under the water (y 0: the sea's top)
const placeHit = () => { const g = groundHit(); if (g) return g; const p = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); return p ? { point: p, sea: true } : null; };
const seaTop = y => Math.max(y, 0);""")
P.one("    if (isleEdit.adding) { if (kitEdit && kitEdit.open) { kitAddAt(e); return; } const g = groundHit(); if (g) addDecorAt(isle, g.point, e.shiftKey); return; }",
      "    if (isleEdit.adding) { if (kitEdit && kitEdit.open) { kitAddAt(e); return; } const g = placeHit(); if (g) addDecorAt(isle, g.point, e.shiftKey); return; }")
P.one("    } else if (isleEdit.adding) { const g = groundHit(); if (g) showGhost(g.point); }", "    } else if (isleEdit.adding) { const g = placeHit(); if (g) showGhost(g.point); }")
P.one("d.y = Math.round(g ?? point.y);", "d.y = Math.round(seaTop(g ?? point.y));")
P.one("isleEdit.ghost.position.set(point.x, y ?? point.y, point.z);", "isleEdit.ghost.position.set(point.x, seaTop(y ?? point.y), point.z);")
P.one("""  if (!kitEdit.placing || !kitEdit.ghost || state.mode !== 'isle') return;
  isleRay(e); const g = groundHit();""", """  if (!kitEdit.placing || !kitEdit.ghost || state.mode !== 'isle') return;
  isleRay(e); const g = placeHit();""")
P.one("""  if (kitEdit.placing) {
    const g = groundHit(); if (!g) return true;""", """  if (kitEdit.placing) {
    const g = placeHit(); if (!g) return true;""")
P.one("const gy = groundHeight(isle.parsed, p.x, p.z); if (gy !== null) p.y = gy; return p;", "const gy = groundHeight(isle.parsed, p.x, p.z); p.y = seaTop(gy ?? p.y); return p;")
P.one("""  const hit = raycaster.intersectObjects([isleLayers.kits, isleLayers.objects, isleLayers.terrain].filter(Boolean), true)[0]; if (!hit) return null;
  const p = hit.point.clone(); if (moveCfg.grid)""", """  const hit = raycaster.intersectObjects([isleLayers.kits, isleLayers.objects, isleLayers.terrain].filter(Boolean), true)[0], sea = hit ? null : placeHit(); if (!hit && !sea) return null;
  const p = (hit || sea).point.clone(); p.y = seaTop(p.y); if (moveCfg.grid)""")
P.one("e.preventDefault(); e.stopImmediatePropagation(); isleRay(e); const g = groundHit(); if (!g) return;\n  const E = emitterAdd(bld.emit, g.point.x, g.point.y, g.point.z);",
      "e.preventDefault(); e.stopImmediatePropagation(); isleRay(e); const g = placeHit(); if (!g) return;\n  const E = emitterAdd(bld.emit, g.point.x, seaTop(g.point.y), g.point.z);")
i = P.s.rindex("</script>")
P.s = P.s[:i] + r"""
// a right-click (not a right-drag: that turns the view) puts away what is in hand
renderer.domElement.addEventListener('contextmenu', e => {
  const holding = isleEdit.adding || kitEdit.placing || kitEdit.placingPart || lightEdit.adding || bld.emit || emitters.moving;
  if (!holding || state.mode !== 'isle') return;
  const dn = ctxm.down; if (!dn || Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 5 || performance.now() - dn.t > 600) return;
  e.preventDefault(); e.stopImmediatePropagation(); ctxm.down = null;
  bbPutAway(); emitters.moving = null; updateIsleUi(); bbHotRender(); bbTurnNote(); status('Put it away (right-click).');
}, true);
""" + P.s[i:]; P.n += 1
P.save()
