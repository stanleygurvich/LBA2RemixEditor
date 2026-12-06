# Patching the source pieces (src/, through dev/patch.py) and recording the GLSL pairs for the page's hot swap (parts/hot.js).
# Use:  from hot import Patch;  P = Patch();  P.one(old, new, glsl=True); ...; P.save()
# glsl=True pairs are written to parts/hot-pairs.json (the page reads them with lbaHot); glsl=False ones need a reload.
import json, shutil, sys
MV = 'G:/LBA2RT GIT/tools/model-viewer/'
sys.path.insert(0, MV + 'dev'); import patch as _patch
class Patch:
    def __init__(self):
        self.P = _patch.Patch(); self.pairs = []; self.needReload = False
    def one(self, a, b, n=1, glsl=True):
        self.P.one(a, b, n)
        if glsl: self.pairs.append({'a': a, 'b': b})
        else: self.needReload = True
    def save(self):
        self.P.save()
        json.dump(self.pairs, open(MV + 'parts/hot-pairs.json', 'w', encoding='utf-8'))
        print('saved', len(self.pairs), 'hot pairs', '(needs reload too)' if self.needReload else '(hot only)')
