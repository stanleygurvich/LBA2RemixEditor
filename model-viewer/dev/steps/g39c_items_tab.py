import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the side bar's five categories on one row (Items wrapped onto a row of its own) ---
P.one("""  #sideCats { display: grid; grid-template-columns: repeat(4, auto); justify-content: stretch; padding: 0; gap: 2px; margin-bottom: 4px; }
  #sideCats button { padding: 2px 4px; font-size: 11px; white-space: nowrap; }""", """  #sideCats { display: grid; grid-template-columns: repeat(5, auto); justify-content: stretch; padding: 0; gap: 2px; margin-bottom: 4px; }
  #sideCats button { padding: 2px 3px; font-size: 10.5px; white-space: nowrap; }""")
P.save()
