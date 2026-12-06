import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
P.one("""  #savePanel .sv-facts { flex: 1; min-width: 0; row-gap: 2px; }""",
      """  #savePanel .sv-facts { flex: 1; min-width: 0; display: grid; grid-template-columns: auto 1fr; column-gap: 10px; row-gap: 2px; align-content: start; }""")
P.save()
