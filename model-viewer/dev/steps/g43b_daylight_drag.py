import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
# --- daylight and a moving actor (room Play, dragging): the part of the picture lit again also covers where its shade in
#     the daylight falls (swept away from the windows down to the floor), so the quick partial relight stays right ---
P = Patch()
P.one(r"""  const S = enhU.uSunW.value, L = Math.hypot(S.x, S.y, S.z) || 1, sx = S.x / L, sy = S.y / L, sz = S.z / L, soft = roomFx.soft || 0;""",
      r"""  const S = enhU.uSunW.value, L = Math.hypot(S.x, S.y, S.z) || 1, sx = S.x / L, sy = S.y / L, sz = S.z / L, soft = roomFx.soft || 0;
  const DD = roomFx.day > 0 && roomLight.U && roomLight.U.uDayDir ? roomLight.U.uDayDir.value : null, DL = DD ? Math.hypot(DD.x, DD.y, DD.z) || 1 : 1, dx = DD ? DD.x / DL : 0, dy = DD ? DD.y / DL : 1, dz = DD ? DD.z / DL : 0;   // (the daylight's way, when it's on)""")
P.one(r"""    for (let k = 0; k < 8; k++) corner(x - sx * t + (k & 1 ? g : -g), y - sy * t + (k & 2 ? hh + g : -hh - g), z - sz * t + (k & 4 ? g : -g));   // (where its shadow ends)""",
      r"""    for (let k = 0; k < 8; k++) corner(x - sx * t + (k & 1 ? g : -g), y - sy * t + (k & 2 ? hh + g : -hh - g), z - sz * t + (k & 4 ? g : -g));   // (where its shadow ends)
    if (DD) { const td = dy > 0.05 ? Math.min((y + hh) / dy, 24576) : 24576, g2 = r * 1.3 + td * 0.12; for (let k = 0; k < 8; k++) corner(x - dx * td + (k & 1 ? g2 : -g2), y - dy * td + (k & 2 ? hh + g2 : -hh - g2), z - dz * td + (k & 4 ? g2 : -g2)); }   // (its shade in the daylight)""")
P.one(r"""  if (drag && !(roomFx.day > 0) && roomLight.lkey === lkey && roomLight.pixW === w""", r"""  if (drag && roomLight.lkey === lkey && roomLight.pixW === w""")
P.save()
