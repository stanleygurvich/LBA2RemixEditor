# Patching work.html (and index.html) and recording the GLSL pairs for the page's hot swap (parts/hot.js).
# Use:  from hot import Patch;  P = Patch();  P.one(old, new, glsl=True); ...; P.save()
# glsl=True pairs are written to parts/hot-pairs.json (the page reads them with lbaHot); glsl=False ones need a reload.
import json, shutil, sys
MV = 'G:/LBA2RT GIT/tools/model-viewer/'
class Patch:
    def __init__(self):
        self.p = MV + 'work.html'; self.s = open(self.p, encoding='utf-8').read(); self.pairs = []; self.needReload = False
    def one(self, a, b, n=1, glsl=True):
        assert self.s.count(a) == n, (a[:100], self.s.count(a))
        self.s = self.s.replace(a, b)
        if glsl: self.pairs.append({'a': a, 'b': b})
        else: self.needReload = True
    def save(self):
        open(self.p, 'w', encoding='utf-8').write(self.s); shutil.copyfile(self.p, MV + 'index.html')
        json.dump(self.pairs, open(MV + 'parts/hot-pairs.json', 'w', encoding='utf-8'))
        print('saved', len(self.pairs), 'hot pairs', '(needs reload too)' if self.needReload else '(hot only)')
