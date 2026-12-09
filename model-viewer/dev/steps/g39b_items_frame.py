import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the model view frames a model by its header's box and what is drawn: some headers are wrong (OBJFIX 8, the Kashes coin,
#     says ±2 where its points reach ±941: the camera opened inside it). And an item's "found" line that is only the
#     placeholder "Empty" (the Kashes: money has its own message) isn't shown ---
P.one("""  if (box.isEmpty() || box.getSize(new THREE.Vector3()).length() < 1) box = new THREE.Box3().setFromObject(layers.mesh);""",
      """  if (box.isEmpty() || box.getSize(new THREE.Vector3()).length() < 1) box = new THREE.Box3().setFromObject(layers.mesh);
  else if (layers.mesh) { const mb = new THREE.Box3().setFromObject(layers.mesh); if (!mb.isEmpty()) box.union(mb); }   // (a wrong header: its points reach further)""")
P.one("""  if (m < 54 && t(m)) rows.push(['Found', esc(t(m))]);""", """  if (m < 54 && t(m) && !/^empty$/i.test(t(m).trim())) rows.push(['Found', esc(t(m))]);   // (the Kashes' is a placeholder)""")
P.save()
