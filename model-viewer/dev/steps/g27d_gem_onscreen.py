import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# the glow kept moving only while a gem is in the view (zoomed elsewhere in a big room: no painting for it)
P.one("""  if (state.mode !== 'room' || !gemCfg.on || document.hidden || !isoView.gems || !isoView.gems.some(g => g.seen)) return;""",
      """  if (state.mode !== 'room' || !gemCfg.on || document.hidden || !isoView.gems || !isoView.render) return;
  const [bx0, by0] = isoView.render.box, S = isoView.scale, W = isoCanvas.clientWidth, H = isoCanvas.clientHeight;
  if (!isoView.gems.some(g => { if (!g.seen) return false; const [a, b] = isoProject(g.x, g.y, g.z), x = isoView.tx + (a - bx0) * S, y = isoView.ty + (b - by0) * S; return x > -60 && y > -60 && x < W + 60 && y < H + 60; })) return;""")
P.save()
