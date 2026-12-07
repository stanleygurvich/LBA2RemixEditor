import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# a lamp's share of the sheen a little lower (right by a candle, a cupboard's top went orange)
P.one("""float hl = 0.0, sl = shv > 0.004 ? f * f * uLampK[i] * uLampPow * 1.2 : 0.0;""", """float hl = 0.0, sl = shv > 0.004 ? f * f * uLampK[i] * uLampPow * 0.8 : 0.0;""")
P.save()
