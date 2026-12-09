import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- lamps in every room style, not only style 0: lamp blocks found by their art (bright warm or glowing glass pixels),
#     then checked by eye in each style's block library (lit candles and lamps only: unlit candles, empty candlesticks,
#     machines' indicator lights and yellow walls left out). Each is lit from the brick with most of its glow. Glass lamps
#     get their glass's colour (green globes, a cyan oil lamp, white globes). 140 of the 148 rooms had no lamp before.
#   - the table the user changes is kept as changes from these defaults (`_v: 2`, -1 for a default taken out), so defaults
#     added later still reach a saved table; an older saved table (the whole set) keeps the old defaults it dropped dropped ---
P.one("""const DEFAULT_LAMPS = { '0:29': 5, '0:89': 1, '0:86': 1 };""", """const DEFAULT_LAMPS = {
  '0:29': 5, '0:89': 1, '0:86': 1, '0:90': 1,   // a standing lamp, wall lamps, a candle
  '4:19': 13, '4:20': 12, '17:19': 13, '17:20': 12,   // caged bulkhead lamps in a wall
  '5:26': 2, '5:27': 2,   // hanging lanterns
  '8:73': 2, '8:82': 2, '13:60': 2, '13:61': 2, '13:203': 5, '15:8': 29,   // white globes: wall lamps, table lamps, a lamp on a stand
  '9:28': 0, '9:29': 0, '11:9': 2, '11:10': 2,   // green glass: wall lamps, crystal torches
  '15:53': 1, '16:30': 2,   // a cyan oil lamp
};
const OLD_DEFAULT_LAMPS = ['0:29', '0:89', '0:86'];   // (what a table saved before 2026-12-10 was built on)""")
P.one("""try { const saved = JSON.parse(localStorage.getItem('lba2.lamps') || 'null'); if (saved && typeof saved === 'object') lampCfg.defs = new Map(Object.entries(saved).filter(([, v]) => Number.isInteger(v))); } catch { }
function saveLampDefs() { try { localStorage.setItem('lba2.lamps', JSON.stringify(Object.fromEntries(lampCfg.defs))); } catch { } }""",
      """// the lamp table: the defaults, then the changes made to them (a block made a lamp, lit from another brick, or -1: no lamp)
function lampDefsFrom(saved) {
  const m = new Map(Object.entries(DEFAULT_LAMPS));
  if (!saved || typeof saved !== 'object') return m;
  if (saved._v === 2) { for (const [k, v] of Object.entries(saved)) if (k !== '_v' && Number.isInteger(v)) { if (v < 0) m.delete(k); else m.set(k, v); } return m; }
  for (const k of OLD_DEFAULT_LAMPS) if (!(k in saved)) m.delete(k);   // (an older table: the whole set, so an old default missing from it was taken out)
  for (const [k, v] of Object.entries(saved)) if (Number.isInteger(v) && v >= 0) m.set(k, v);
  return m;
}
try { lampCfg.defs = lampDefsFrom(JSON.parse(localStorage.getItem('lba2.lamps') || 'null')); } catch { }
function saveLampDefs() {
  const out = { _v: 2 };
  for (const [k, v] of Object.entries(DEFAULT_LAMPS)) if (!lampCfg.defs.has(k)) out[k] = -1;
  for (const [k, v] of lampCfg.defs) if (DEFAULT_LAMPS[k] !== v) out[k] = v;
  try { localStorage.setItem('lba2.lamps', JSON.stringify(out)); } catch { }
}""")
P.one("""var lampSpots = new Map(), roomFree = new Map(), roomLampClip = null, lampDefaults = new Map();
try { const j = JSON.parse(localStorage.getItem('lba2.lampDefaults') || 'null'); if (j && typeof j === 'object') lampDefaults = new Map(Object.entries(j)); } catch { }""",
      """// the colour of glass lamps (by style and block; what is set by hand for a block wins)
const LAMP_COLOURS = { '9:28': [0.8, 1, 0.7], '9:29': [0.8, 1, 0.7], '11:9': [0.85, 1, 0.78], '11:10': [0.85, 1, 0.78], '15:53': [0.7, 1, 0.95], '16:30': [0.7, 1, 0.95],
  '8:73': [1, 0.97, 0.9], '8:82': [1, 0.97, 0.9], '13:60': [1, 0.97, 0.9], '13:61': [1, 0.97, 0.9], '13:203': [1, 0.97, 0.9], '15:8': [1, 0.97, 0.9] };
var lampSpots = new Map(), roomFree = new Map(), roomLampClip = null, lampDefaults = new Map(Object.entries(LAMP_COLOURS).map(([k, col]) => [k, { col }]));
try { const j = JSON.parse(localStorage.getItem('lba2.lampDefaults') || 'null'); if (j && typeof j === 'object') for (const [k, v] of Object.entries(j)) lampDefaults.set(k, v); } catch { }""")
P.save()
