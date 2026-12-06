import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, SRC
order = open(SRC + 'order.txt', encoding='utf-8', newline='').read()
if 'js/names.js' not in order:
    nl = '\r\n' if '\r\n' in order else '\n'
    assert ('js/scripts.js' + nl) in order
    order = order.replace('js/scripts.js' + nl, 'js/scripts.js' + nl + 'js/names.js' + nl, 1)
    open(SRC + 'order.txt', 'w', encoding='utf-8', newline='').write(order)
P = Patch()

# variables: 40 is the diving suit (a script flag, COMMON.H FLAG_SCAPHANDRE: not in the inventory); 160 floods the game over
P.one("""// game variables 0–40 are the inventory (COMMON.H FLAG_*); a few others have names there too""",
      """// game variables 0–39 are the inventory (COMMON.H FLAG_*; the game's own names come from TEXT.HQR, names.js); a few others
// have names there too: 40 is the diving suit, a script flag outside the inventory""")
P.one("""const VAR_NAMES = { 79: 'celebration',""", """const VAR_NAMES = { 40: 'diving suit', 160: 'flood (game over plays DELUGE)', 79: 'celebration',""")
# scripts panel
P.one("""  const varName = v => v <= 40 ? ITEM_NAMES[v] : VAR_NAMES[v];
  let swFunc = null;""", """  let swFunc = null;""")
P.one("""    if (n === 'COMPORTEMENT_HERO') return HERO_MODES[v] || num(v);""",
      """    if (n === 'COMPORTEMENT_HERO') return `${HERO_MODES[v] || num(v)} <span class="cmt">(${esc(behaviourName(v))})</span>`;""")
P.one("""    else if (fd.param === 'i') h += ` ${num(c.param)} <span class="cmt">(${ITEM_NAMES[c.param] || 'item'})</span>`;""",
      """    else if (fd.param === 'i') h += ` ${num(c.param)} <span class="cmt">(${esc(itemName(c.param))})</span>`;""")
P.one("""    else if (fd.param === 'g') h += ` ${num(c.param)}${varName(c.param) ? ` <span class="cmt">(${varName(c.param)})</span>` : ''}`;""",
      """    else if (fd.param === 'g') h += ` ${num(c.param)}${varName(c.param) ? ` <span class="cmt">(${esc(varName(c.param))})</span>` : ''}`;""")
P.one("""        case 'g': out.push(`game var ${num(g.v)}${varName(g.v) ? ` <span class="cmt">(${varName(g.v)})</span>` : ''}`); break;
        case 'i': out.push(`${num(g.v)} <span class="cmt">(${ITEM_NAMES[g.v] || 'item'})</span>`); break;
        case 'h': out.push(HERO_MODES[g.v] || num(g.v)); break;
        case 'n': out.push(`<a class="ref" data-scene="${g.v}">scene ${g.v}</a>`); break;""",
      """        case 'g': out.push(`game var ${num(g.v)}${varName(g.v) ? ` <span class="cmt">(${esc(varName(g.v))})</span>` : ''}`); break;
        case 'i': out.push(`${num(g.v)} <span class="cmt">(${esc(itemName(g.v))})</span>`); break;
        case 'h': out.push(`${HERO_MODES[g.v] || num(g.v)} <span class="cmt">(${esc(behaviourName(g.v))})</span>`); break;
        case 'n': out.push(`<a class="ref" data-scene="${g.v}">scene ${g.v}</a>${scenePlaceTag(g.v)}`); break;""")
P.one("""opt('spLang').addEventListener('change', e => { scriptView.lang = +e.target.value; renderScripts(); });""",
      """opt('spLang').addEventListener('change', e => { scriptView.lang = +e.target.value; state.placeNames = null; renderScripts(); });""")
# scripts as text
P.one("""  const varName = v => v <= 40 ? ITEM_NAMES[v] : VAR_NAMES[v];
  const cond = (c, withTest) =>""", """  const cond = (c, withTest) =>""")
P.one("""        case 'i': p.push(String(g.v)); if (ITEM_NAMES[g.v]) notes.push(ITEM_NAMES[g.v]); break;""",
      """        case 'i': p.push(String(g.v)); notes.push(itemName(g.v)); break;""")
# the timeline's inventory
P.one("""(b.inventory || []).map(n => typeof n === 'number' ? (ITEM_NAMES[n] || '#' + n) : n)""", """(b.inventory || []).map(n => typeof n === 'number' ? itemName(n) : n)""")
# rooms: the scene list names its places
P.one("""  opt('sceneSel').innerHTML = scs.length ? scs.map(s => `<option value="${s}">${s}</option>`).join('') : '<option value="">none</option>';""",
      """  opt('sceneSel').innerHTML = scs.length ? scs.map(s => { const p = scenePlace(s); return `<option value="${s}">${s}${p ? ` · ${esc(p)}` : ''}</option>`; }).join('') : '<option value="">none</option>';""")
# find: a scene's place by name
P.one("""    const A = sceneScripts(sc), room = roomOfScene(sc.num), place = room >= 0 ? `room ${room}` : sc.mode === 0 ? 'indoors' : `${ISLE_NAMES[sc.island]""",
      """    const A = sceneScripts(sc), room = roomOfScene(sc.num), place = scenePlace(sc.num) || (room >= 0 ? `room ${room}` : sc.mode === 0 ? 'indoors' : `${ISLE_NAMES[sc.island]""")
src = P.files['js/find.js']
i = src.index("place = scenePlace(sc.num) || (room >= 0")
j = src.index(';', i)
line = src[i:j]
assert line.count('`') % 2 == 0
P.files['js/find.js'] = src[:j] + ')' + src[j:]
# HOLOMAP.HQR: opened with the game folder, for the places' names
P.one("""/^LBA_BKG\\.HQR$/, /\\.OBL$/, /\\.ILE$/];""", """/^LBA_BKG\\.HQR$/, /^HOLOMAP\\.HQR$/, /\\.OBL$/, /\\.ILE$/];""")
P.one("""  if (/^SAMPLES/.test(upper)) { state.samples = parseHqr(buf);""",
      """  if (/^HOLOMAP/.test(upper)) { const H = parseHqr(buf); state.holomap = H; state.holomapName = name; state.arrows = H[12] && !H[12].empty ? parseArrows(hqrEntryData(H[12])) : null; state.placeNames = null;
    renderFileList(); status(`${name}: ${state.arrows ? `${state.arrows.length} holomap places (scenes are named by them)` : 'no place list (entry 12)'}.`); if (scriptView.open) renderScripts(); return; }
  if (/^SAMPLES/.test(upper)) { state.samples = parseHqr(buf);""")
P.one("""    state.text = parseHqr(buf); state.textName = name; state.textCache = new Map(); state.textFiles = new Map();""",
      """    state.text = parseHqr(buf); state.textName = name; state.textCache = new Map(); state.textFiles = new Map(); state.placeNames = null;""")
P.one("""      state.scenes = loadScenes(entries); state.sceneName = name;""", """      state.scenes = loadScenes(entries); state.placeNames = null; state.sceneName = name;""")
P.one("""  if (state.text) lines.push(`<div>💬 ${esc(state.textName)} <span class="muted">· dialogue</span></div>`);""",
      """  if (state.text) lines.push(`<div>💬 ${esc(state.textName)} <span class="muted">· dialogue</span></div>`);
  if (state.arrows) lines.push(`<div>🗺 ${esc(state.holomapName)} <span class="muted">· ${state.arrows.length} places</span></div>`);""")
P.save()
