import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- more lamps, the cool ones (a second pass over every style for bright cyan, blue and green glows, checked by eye):
#     cyan globes on pillars (style 1), cyan glass "mushroom" lamps (3, 7, 16), cyan lamp posts and caged wall lamps (14),
#     hanging white dome lamps (4, 17), a second cyan oil lamp (15) ---
P.one("""  '15:53': 1, '16:30': 2,   // a cyan oil lamp
};""", """  '15:53': 1, '16:30': 2, '15:54': 1,   // cyan oil lamps
  '1:7': 6, '3:130': 1, '7:20': 1, '16:20': 1, '14:165': 3, '14:167': 2, '14:168': 2,   // cyan: globes on pillars, glass "mushroom" lamps, lamp posts, caged wall lamps
  '4:144': 5, '17:144': 5,   // hanging white dome lamps
};""")
P.one("""const LAMP_COLOURS = { '9:28': [0.8, 1, 0.7], '9:29': [0.8, 1, 0.7], '11:9': [0.85, 1, 0.78], '11:10': [0.85, 1, 0.78], '15:53': [0.7, 1, 0.95], '16:30': [0.7, 1, 0.95],""",
      """const CYAN_LAMP = [0.62, 0.98, 1];
const LAMP_COLOURS = { '9:28': [0.8, 1, 0.7], '9:29': [0.8, 1, 0.7], '11:9': [0.85, 1, 0.78], '11:10': [0.85, 1, 0.78], '15:53': [0.7, 1, 0.95], '16:30': [0.7, 1, 0.95], '15:54': [0.7, 1, 0.95],
  '1:7': CYAN_LAMP, '3:130': CYAN_LAMP, '7:20': CYAN_LAMP, '16:20': CYAN_LAMP, '14:165': CYAN_LAMP, '14:167': CYAN_LAMP, '14:168': CYAN_LAMP, '4:144': [1, 0.98, 0.95], '17:144': [1, 0.98, 0.95],""")
# --- lava lights the room: the lava blocks (styles 10 and 11: lakes, edges, two lava falls; checked by eye, red carpets and
#     curtains left out) give a steady red light just over them, one per stretch of 4 x 4 x 4 cells where the lava is open to
#     the air, the biggest stretches first (up to 24, inside the room's 64 lights), stronger the more lava it stands for.
#     No halo, no flicker, no marker or menu (as the gems' lights), but they light the characters too ---
P.one("""  roomLight.gemN = 0;
  for (const gm of roomGems(sc)) if (lamps.length < 64) {""", """  roomLight.lavaN = 0;
  const LV = LAVA_BLOCKS[grid.style];
  if (LV && lightCfg.on && lamps.length < 64) {   // lava: a red light over each stretch of it
    const open = (X, Y, Z) => X < 0 || Z < 0 || X >= 64 || Z >= 64 || Y >= CUBE_Y || !C[((Z * 64 + X) * CUBE_Y + Y) * 2], bk = new Map();
    for (const ci of roomLight.drawnCi || []) {
      if (!LV.has(C[ci] - 1)) continue;
      const cell = ci >> 1, y = cell % CUBE_Y, xz = (cell / CUBE_Y) | 0, x = xz % 64, z = (xz / 64) | 0;
      if (!open(x, y + 1, z) && !open(x + 1, y, z) && !open(x, y, z + 1) && !open(x - 1, y, z) && !open(x, y, z - 1)) continue;   // (inside the lava)
      const k = `${x >> 2},${y >> 2},${z >> 2}`; let e = bk.get(k); if (!e) bk.set(k, e = [0, 0, 0, 0, k]);
      e[0] += x; e[1] += y; e[2] += z; e[3]++;
    }
    for (const e of [...bk.values()].sort((a, b) => b[3] - a[3]).slice(0, Math.min(24, 64 - lamps.length))) {
      const n = e[3], key = `${grid.n}:lava${e[4]}`, rc = { kind: 'ambient', col: LAVA_COL, reach: 3, pow: 0.3 + 0.5 * Math.min(1, n / 10), flick: 0, glow: false, ...(roomLamps.get(key) || {}) };
      lamps.push([(e[0] / n + 0.5) * 512, (e[1] / n + 1.2) * 256, (e[2] / n + 0.5) * 512, key, rc, null, -1, null, null, null, { lava: true }]); roomLight.lavaN++;
    }
  }
  roomLight.gemN = 0;
  for (const gm of roomGems(sc)) if (lamps.length < 64) {""")
P.one("""function relightRoom(r, grid, sc, clut, pal) {""", """// lava blocks, by style (their light: LAVA_COL)
const LAVA_BLOCKS = { 10: new Set([26, 27, 28, 87, 109]), 11: new Set([12, 81, 82, 93, 94, 95, 96, 99, 101, 102, 103]) }, LAVA_COL = [1, 0.38, 0.1];
function relightRoom(r, grid, sc, clut, pal) {""")
P.one("""  { const nl = lamps.length - roomLight.gemN, ng = roomLight.gemN; opt('lpLampInfo').textContent = (nl ? `${nl} lamp${nl > 1 ? 's' : ''} lit here` : 'no lamps marked here') + (ng ? ` · ${ng} gem${ng > 1 ? 's' : ''} glowing` : ''); }""",
      """  { const nl = lamps.length - roomLight.gemN - roomLight.lavaN, ng = roomLight.gemN, nv = roomLight.lavaN; opt('lpLampInfo').textContent = (nl ? `${nl} lamp${nl > 1 ? 's' : ''} lit here` : 'no lamps marked here') + (ng ? ` · ${ng} gem${ng > 1 ? 's' : ''} glowing` : '') + (nv ? ` · lava glowing (${nv} light${nv > 1 ? 's' : ''})` : ''); }""")
P.one("""    if (q[10]) return;   // (a gem's light: the bricks only)""", """    if (q[10] && q[10].gem !== undefined) return;   // (a gem's light: the bricks only; lava lights the characters too)""")
P.save()
