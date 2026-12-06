# Step 8: the World look's sections and its search (styles and behaviour for what step 7 laid out).
#   python s08_world_ui.py [file]      (default next.html)
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, MV
P = Patch(sys.argv[1] if len(sys.argv) > 1 else 'next.html')
R = MV + 'dev/redesign/'
P.one("  #lpTabs { position: sticky; top: 0; z-index: 2; background: var(--panel); margin: -10px -10px 0; padding: 8px 10px 6px; }\n  #lpTabs button { flex: 1 0 auto; }\n", "")
P.one("</style>", open(R + 'world.css', encoding='utf-8').read() + "</style>")
i = P.s.rindex("</script>")
P.s = P.s[:i] + open(R + 'world.js', encoding='utf-8').read() + P.s[i:]; P.n += 1
P.save()
