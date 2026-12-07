import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# the glow's colour more saturated than the gem's mean (its white highlights greyed it to salmon), and a little stronger
P.one("""      const m = Math.max(sr, sg, sb) || 1, c = [sr / m, sg / m, sb / m].map(v => Math.round(v * 100) / 100);""",
      """      const c = gemSat([sr, sg, sb]);""")
P.one("""function gemColour(m, pal) {""", """function gemSat(v) {   // a glow's colour: twice as far from grey as v, brightest channel 1
  const g = (v[0] + v[1] + v[2]) / 3, s = v.map(x => Math.max(0, g + (x - g) * 2)), m = Math.max(s[0], s[1], s[2]) || 1;
  return s.map(x => Math.round(x / m * 100) / 100);
}
function gemColour(m, pal) {""")
P.one("""  c = best ? best.map(v => Math.round(v / mx * 100) / 100) : [1, 0.55, 0.55];""", """  c = best ? gemSat(best) : [1, 0.35, 0.3];""")
P.one("""  const k = lightCfg.on && roomLight.active ? 0.5 + 0.6 * (1 - lampCfg.main) : 0.62;""", """  const k = lightCfg.on && roomLight.active ? 0.6 + 0.6 * (1 - lampCfg.main) : 0.85;""")
P.save()
