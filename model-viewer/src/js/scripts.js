/* ==========================================================================
   Scripts. Every actor has a Life script (its brain: conditions and commands, in behaviours that
   end with END_COMPORTEMENT) and a Track script (its legs: animations, walks, waits, labels).
   Read as SOURCES/GERELIFE.CPP DoLife / DoFuncLife / DoTest and GERETRAK.CPP DoTrack step through
   them: an opcode byte, then its operands, little-endian; jumps are offsets from the start of the
   actor's own script. A condition is a function byte, its parameter byte if it has one, a test byte
   and a value of 1 or 2 bytes (TypeAnswer). SWITCH keeps one state per actor, not a stack, so a CASE
   compares at the width of the latest SWITCH. Messages come from TEXT.HQR, file 3 + the scene's island
   (InitDial: entry Language × 30 + file × 2 lists the text numbers, the next entry holds the texts).
   ========================================================================== */
// operand letters: b u8, c s8, w s16, u u16, d u32 timer, r u8 counter, R s16 state (the last three
// are live state the game writes, not data), o actor, z zone, p track point, v cube variable, g game
// variable, i inventory item, h hero behaviour, n scene, x text, s name, l/t offset into this actor's
// Life/Track, L/T offset into the Life/Track of the actor named just before, C condition, F function
// (SWITCH), K test at the switch's width, M move (+ followed actor or point)
const LIFE_OPS = {}, TRACK_OPS = {}, LIFE_FUNCS = {};
[[0, 'END'], [2, 'SNIF', 'Cl'], [3, 'OFFSET', 'l'], [4, 'NEVERIF', 'Cl'], [10, 'PALETTE', 'b'], [11, 'RETURN'], [12, 'IF', 'Cl'], [13, 'SWIF', 'Cl'],
 [14, 'ONEIF', 'Cl'], [15, 'ELSE', 'l'], [17, 'BODY', 'b'], [18, 'BODY_OBJ', 'ob'], [19, 'ANIM', 'u'], [20, 'ANIM_OBJ', 'ou'], [21, 'SET_CAMERA', 'zb', 1],
 [22, 'CAMERA_CENTER', 'b'], [23, 'SET_TRACK', 't'], [24, 'SET_TRACK_OBJ', 'oT'], [25, 'MESSAGE', 'x'], [26, 'FALLABLE', 'b'], [27, 'SET_DIR', 'M'],
 [28, 'SET_DIR_OBJ', 'oM'], [29, 'CAM_FOLLOW', 'o'], [30, 'COMPORTEMENT_HERO', 'h'], [31, 'SET_VAR_CUBE', 'vb'], [32, 'COMPORTEMENT', 'b'],
 [33, 'SET_COMPORTEMENT', 'l'], [34, 'SET_COMPORTEMENT_OBJ', 'oL'], [35, 'END_COMPORTEMENT'], [36, 'SET_VAR_GAME', 'gw'], [37, 'KILL_OBJ', 'o'],
 [38, 'SUICIDE'], [39, 'USE_ONE_LITTLE_KEY'], [40, 'GIVE_GOLD_PIECES', 'w'], [41, 'END_LIFE'], [42, 'STOP_L_TRACK'], [43, 'RESTORE_L_TRACK'],
 [44, 'MESSAGE_OBJ', 'ox'], [45, 'INC_CHAPTER'], [46, 'FOUND_OBJECT', 'i'], [47, 'SET_DOOR_LEFT', 'w'], [48, 'SET_DOOR_RIGHT', 'w'], [49, 'SET_DOOR_UP', 'w'],
 [50, 'SET_DOOR_DOWN', 'w'], [51, 'GIVE_BONUS', 'b'], [52, 'CHANGE_CUBE', 'n'], [53, 'OBJ_COL', 'b'], [54, 'BRICK_COL', 'b'], [55, 'OR_IF', 'Cl'],
 [56, 'INVISIBLE', 'b'], [57, 'SHADOW_OBJ', 'ob'], [58, 'POS_POINT', 'p'], [59, 'SET_MAGIC_LEVEL', 'b'], [60, 'SUB_MAGIC_POINT', 'b'],
 [61, 'SET_LIFE_POINT_OBJ', 'ob'], [62, 'SUB_LIFE_POINT_OBJ', 'ob'], [63, 'HIT_OBJ', 'ob'], [64, 'PLAY_ACF', 's'], [65, 'ECLAIR', 'b'], [66, 'INC_CLOVER_BOX'],
 [67, 'SET_USED_INVENTORY', 'i'], [68, 'ADD_CHOICE', 'x'], [69, 'ASK_CHOICE', 'x'], [70, 'INIT_BUGGY', 'b'], [71, 'MEMO_ARDOISE', 'Q'], [72, 'SET_HOLO_POS', 'n'],
 [73, 'CLR_HOLO_POS', 'n'], [74, 'ADD_FUEL', 'b'], [75, 'SUB_FUEL', 'b'], [76, 'SET_GRM', 'zb', 3], [77, 'SET_CHANGE_CUBE', 'zb', 0], [78, 'MESSAGE_ZOE', 'x'],
 [79, 'FULL_POINT'], [80, 'BETA', 'w'], [81, 'FADE_TO_PAL', 'b'], [82, 'ACTION'], [83, 'SET_FRAME', 'b'], [84, 'SET_SPRITE', 'w'], [85, 'SET_FRAME_3DS', 'b'],
 [86, 'IMPACT_OBJ', 'ouw'], [87, 'IMPACT_POINT', 'pu'], [88, 'ADD_MESSAGE', 'x'], [89, 'BULLE', 'b'], [90, 'NO_CHOC', 'b'], [91, 'ASK_CHOICE_OBJ', 'ox'],
 [92, 'CINEMA_MODE', 'b'], [93, 'SAVE_HERO'], [94, 'RESTORE_HERO'], [95, 'ANIM_SET', 'u'], [96, 'PLUIE', 'b'], [97, 'GAME_OVER'], [98, 'THE_END'],
 [99, 'ESCALATOR', 'zb', 7], [100, 'PLAY_MUSIC', 'b'], [101, 'TRACK_TO_VAR_GAME', 'g'], [102, 'VAR_GAME_TO_TRACK', 'g'], [103, 'ANIM_TEXTURE', 'b'],
 [104, 'ADD_MESSAGE_OBJ', 'ox'], [105, 'BRUTAL_EXIT'], [107, 'ECHELLE', 'zb', 6], [108, 'SET_ARMURE', 'c'], [109, 'SET_ARMURE_OBJ', 'oc'],
 [110, 'ADD_LIFE_POINT_OBJ', 'ob'], [111, 'STATE_INVENTORY', 'ib'], [112, 'AND_IF', 'Cl'], [113, 'SWITCH', 'F'], [114, 'OR_CASE', 'lK'], [115, 'CASE', 'lK'],
 [116, 'DEFAULT'], [117, 'BREAK', 'l'], [118, 'END_SWITCH'], [119, 'SET_HIT_ZONE', 'zb', 8], [120, 'SAVE_COMPORTEMENT'], [121, 'RESTORE_COMPORTEMENT'],
 [122, 'SAMPLE', 'w'], [123, 'SAMPLE_RND', 'w'], [124, 'SAMPLE_ALWAYS', 'w'], [125, 'SAMPLE_STOP', 'w'], [126, 'REPEAT_SAMPLE', 'wb'], [127, 'BACKGROUND', 'b'],
 [128, 'ADD_VAR_GAME', 'gw'], [129, 'SUB_VAR_GAME', 'gw'], [130, 'ADD_VAR_CUBE', 'vb'], [131, 'SUB_VAR_CUBE', 'vb'], [133, 'SET_RAIL', 'zb', 9],
 [134, 'INVERSE_BETA'], [135, 'NO_BODY'], [136, 'ADD_GOLD_PIECES', 'w'], [137, 'STOP_L_TRACK_OBJ', 'o'], [138, 'RESTORE_L_TRACK_OBJ', 'o'],
 [139, 'SAVE_COMPORTEMENT_OBJ', 'o'], [140, 'RESTORE_COMPORTEMENT_OBJ', 'o'], [144, 'POPCORN'], [145, 'FLOW_POINT', 'pb'], [146, 'FLOW_OBJ', 'ob'],
 [147, 'SET_ANIM_DIAL', 'u'], [148, 'PCX', 'qb'], [149, 'END_MESSAGE'], [150, 'END_MESSAGE_OBJ', 'o'], [151, 'PARM_SAMPLE', 'wbw'], [152, 'NEW_SAMPLE', 'wwbw'],
 [153, 'POS_OBJ_AROUND', 'ob'], [154, 'PCX_MESS_OBJ', 'qbox']].forEach(([c, name, args = '', zone]) => { LIFE_OPS[c] = { name, args, zone }; });
[[0, 'END'], [1, 'NOP'], [2, 'BODY', 'b'], [3, 'ANIM', 'u'], [4, 'GOTO_POINT', 'p'], [5, 'WAIT_ANIM'], [6, 'LOOP', 'brt'], [7, 'ANGLE', 'w'], [8, 'POS_POINT', 'p'],
 [9, 'LABEL', 'b'], [10, 'GOTO', 't'], [11, 'STOP'], [12, 'GOTO_SYM_POINT', 'p'], [13, 'WAIT_NB_ANIM', 'br'], [14, 'SAMPLE', 'w'], [15, 'GOTO_POINT_3D', 'p'],
 [16, 'SPEED', 'w'], [17, 'BACKGROUND', 'b'], [18, 'WAIT_NB_SECOND', 'bd'], [19, 'NO_BODY'], [20, 'BETA', 'w'], [21, 'OPEN_LEFT', 'w'], [22, 'OPEN_RIGHT', 'w'],
 [23, 'OPEN_UP', 'w'], [24, 'OPEN_DOWN', 'w'], [25, 'CLOSE'], [26, 'WAIT_DOOR'], [27, 'SAMPLE_RND', 'w'], [28, 'SAMPLE_ALWAYS', 'w'], [29, 'SAMPLE_STOP', 'w'],
 [30, 'PLAY_ACF', 's'], [31, 'REPEAT_SAMPLE', 'w'], [32, 'SIMPLE_SAMPLE', 'w'], [33, 'FACE_TWINSEN', 'R'], [34, 'ANGLE_RND', 'wR'], [35, 'REM'],
 [36, 'WAIT_NB_DIZIEME', 'bd'], [37, 'DO'], [38, 'SPRITE', 'w'], [39, 'WAIT_NB_SECOND_RND', 'bd'], [40, 'AFF_TIMER'], [41, 'SET_FRAME', 'b'],
 [42, 'SET_FRAME_3DS', 'b'], [43, 'SET_START_3DS', 'b'], [44, 'SET_END_3DS', 'b'], [45, 'START_ANIM_3DS', 'b'], [46, 'STOP_ANIM_3DS'], [47, 'WAIT_ANIM_3DS'],
 [48, 'WAIT_FRAME_3DS', 'b'], [49, 'WAIT_NB_DIZIEME_RND', 'bd'], [50, 'DECALAGE', 'w'], [51, 'FREQUENCE', 'w'], [52, 'VOLUME', 'b']]
  .forEach(([c, name, args = '']) => { TRACK_OPS[c] = { name, args }; });
// answer type: 0 s8, 1 s16, 4 u8 (RET_S8, RET_S16, RET_U8); zone: which kind of zone a zone number names
[[0, 'COL', '', 0], [1, 'COL_OBJ', 'o', 0], [2, 'DISTANCE', 'o', 1], [3, 'ZONE', '', 0, 2], [4, 'ZONE_OBJ', 'o', 0, 2], [5, 'BODY', '', 0], [6, 'BODY_OBJ', 'o', 0],
 [7, 'ANIM', '', 1], [8, 'ANIM_OBJ', 'o', 1], [9, 'L_TRACK', '', 4], [10, 'L_TRACK_OBJ', 'o', 4], [11, 'VAR_CUBE', 'v', 4], [12, 'CONE_VIEW', 'o', 1],
 [13, 'HIT_BY', '', 0], [14, 'ACTION', '', 0], [15, 'VAR_GAME', 'g', 1], [16, 'LIFE_POINT', '', 1], [17, 'LIFE_POINT_OBJ', 'o', 1], [18, 'NB_LITTLE_KEYS', '', 0],
 [19, 'NB_GOLD_PIECES', '', 1], [20, 'COMPORTEMENT_HERO', '', 0], [21, 'CHAPTER', '', 0], [22, 'DISTANCE_3D', 'o', 1], [23, 'MAGIC_LEVEL', '', 0],
 [24, 'MAGIC_POINT', '', 0], [25, 'USE_INVENTORY', 'i', 0], [26, 'CHOICE', '', 1], [27, 'FUEL', '', 1], [28, 'CARRY_BY', '', 0], [29, 'CDROM', '', 0],
 [30, 'ECHELLE', 'z', 0, 6], [31, 'RND', 'b', 4], [32, 'RAIL', 'z', 0, 9], [33, 'BETA', '', 1], [34, 'BETA_OBJ', 'o', 1], [35, 'CARRY_OBJ_BY', 'o', 0],
 [36, 'ANGLE', 'o', 1], [37, 'DISTANCE_MESSAGE', 'o', 1], [38, 'HIT_OBJ_BY', 'o', 0], [39, 'REAL_ANGLE', 'o', 1], [40, 'DEMO', '', 0], [41, 'COL_DECORS', '', 4],
 [42, 'COL_DECORS_OBJ', 'o', 0], [43, 'PROCESSOR', '', 0], [44, 'OBJECT_DISPLAYED', 'o', 0], [45, 'ANGLE_OBJ', 'o', 1]]
  .forEach(([c, name, param, type, zone]) => { LIFE_FUNCS[c] = { name, param, type, zone }; });
const LT_NAMES = ['==', '>', '<', '>=', '<=', '!='];
const MOVE_NAMES = ['NO_MOVE', 'MANUAL', 'FOLLOW', 'TRACK', 'FOLLOW_2', 'TRACK_ATTACK', 'SAME_XZ', 'PINGOUIN', 'WAGON', 'CIRCLE', 'CIRCLE2', 'SAME_XZ_BETA', 'BUGGY', 'BUGGY_MANUAL'];
const MOVE_EXTRA = new Map([[2, 'o'], [6, 'o'], [11, 'o'], [9, 'p'], [10, 'p']]);   // AdjustDirObject reads one more byte: the followed actor, or the circled point
const HERO_MODES = ['NORMAL', 'SPORTIF', 'AGRESSIF', 'DISCRET', 'PROTOPACK', 'DOUBLE', 'CONQUE', 'SCAPH_INT_NORM', 'JETPACK', 'SCAPH_INT_SPOR', 'SCAPH_EXT_NORM', 'SCAPH_EXT_SPOR', 'BUGGY', 'SKELETON'];
// game variables 0–39 are the inventory (COMMON.H FLAG_*; the game's own names come from TEXT.HQR, names.js); a few others
// have names there too: 40 is the diving suit, a script flag outside the inventory
const ITEM_NAMES = ['holomap', 'magic ball', 'darts', "Sendell's ball", 'tunic', 'pearl', 'pyramid key', 'car part', 'money', 'laser pistol', 'sword', 'glove',
  'protopack', 'ferry ticket', 'meca-penguin', 'gazogem', 'half medallion', 'gallic acid', 'song', 'lightning ring', 'umbrella', 'gem', 'conch', 'blowgun',
  'route disc / film viewer', "Lucy's tart", 'radio', 'flower', 'slate', 'translator', 'diploma', 'Knarta key', 'Sup key', 'Mosquibee key', 'Blafard key',
  "queen's key", 'pickaxe', "burgomaster's key", "burgomaster's note", 'protection spell', 'diving suit'];
const VAR_NAMES = { 40: 'diving suit', 160: 'flood (game over plays DELUGE)', 79: 'celebration', 94: 'dino journey', 235: 'film', 236: 'film 2', 237: 'film 3', 249: 'escape', 251: 'clover leaves', 252: 'vehicle taken', 253: 'chapter', 254: 'on planet Esmer' };
// the game's text: code page 850, the font's (Portuguese uses its ã, õ, Ã, Ú, Á, Ô; 437 would show box lines)
const CP850_HI = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0';

function readScript(bytes, kind) {
  const T = kind === 'life' ? LIFE_OPS : TRACK_OPS, ins = [];
  let p = 0, swType = 0, err = null;
  const u8 = () => bytes[p++], s8 = () => (bytes[p++] << 24) >> 24, u16 = () => { const v = bytes[p] | (bytes[p + 1] << 8); p += 2; return v; }, s16 = () => (u16() << 16) >> 16;
  const value = t => t === 1 ? s16() : t === 4 ? u8() : s8();
  while (!err && p < bytes.length) {
    const at = p, op = bytes[p++], def = T[op];
    if (!def) { err = `unknown opcode ${op} at byte ${at}`; break; }
    const args = [];
    for (const k of def.args) {
      const pos = p, before = args.length;
      if (k === 'C' || k === 'F') {
        const f = u8(), fd = LIFE_FUNCS[f]; if (!fd) { err = `unknown condition ${f} at byte ${p - 1}`; break; }
        const param = fd.param ? u8() : null;
        if (k === 'F') { swType = fd.type; args.push({ k, f, param }); } else { const test = u8(); args.push({ k, f, param, test, value: value(fd.type) }); }
      } else if (k === 'K') { const test = u8(); args.push({ k, test, value: value(swType) }); }
      else if (k === 'M') { const m = u8(); args.push({ k, v: m, extra: MOVE_EXTRA.has(m) ? u8() : null }); }
      else if (k === 's') { let e = p; while (e < bytes.length && bytes[e]) e++; args.push({ k, v: String.fromCharCode(...bytes.subarray(p, e)) }); p = e + 1; }
      else if (k === 'c') args.push({ k, v: s8() });
      else if ('wxRltLT'.includes(k)) args.push({ k, v: s16() });
      else if (k === 'u') args.push({ k, v: u16() });
      else if (k === 'd') { const lo = u16(); args.push({ k, v: (lo | (u16() << 16)) >>> 0 }); }
      else args.push({ k, v: u8() });
      if (!err && args.length > before) {   // byte positions of the operand (and a condition's parameter and value)
        const g = args[args.length - 1]; g.pos = pos;
        if (k === 'C' || k === 'F') { g.ppos = pos + 1; g.vpos = pos + (g.param !== null ? 3 : 2); }
        else if (k === 'K') g.vpos = pos + 1;
        else if (k === 'M') g.xpos = pos + 1;
      }
    }
    if (err) break;
    if (p > bytes.length) { err = `${def.name} at byte ${at} runs past the end`; break; }
    ins.push({ at, op, name: def.name, def, args, len: p - at });
    if (op === 0) { if (p !== bytes.length) err = `END at byte ${at}, but the script is ${bytes.length} bytes`; break; }
  }
  if (!err && (!ins.length || ins[ins.length - 1].op !== 0)) err = 'it never reaches END';
  return { ins, ok: !err, err, starts: new Set(ins.map(i => i.at)), size: bytes.length };
}
// the scene's actors (hero first) with both scripts read, kept on the scene
function sceneScripts(sc) {
  if (sc._scripts) return sc._scripts;
  const list = [{ index: 0, hero: true, track: sc.hero.track, life: sc.hero.life }, ...sc.actors.map(o => ({ index: o.index, o, track: o.trackScript, life: o.lifeScript }))];
  for (const a of list) {
    a.readLife = readScript(a.life.bytes || new Uint8Array(0), 'life'); a.readTrack = readScript(a.track.bytes || new Uint8Array(0), 'track');
    a.labels = new Map(a.readTrack.ins.filter(i => i.op === 9).map(i => [i.at, i.args[0].v]));
    a.labelAt = new Map(a.readTrack.ins.filter(i => i.op === 9).map(i => [i.args[0].v, i.at]));
    const b = [0]; a.readLife.ins.forEach((i, k) => { const nx = a.readLife.ins[k + 1]; if (i.op === 35 && nx && nx.op !== 0) b.push(nx.at); });
    a.behaviours = new Map(b.map((at, n) => [at, n]));
  }
  return (sc._scripts = list);
}
// every script in every scene: read to its exact end, jumps on instruction starts, track and behaviour
// changes on instruction starts in the script they name (as scene_disasm.py --check does)
function checkAllScripts() {
  const r = { scenes: 0, scripts: 0, instructions: 0, jumps: 0, cross: 0, bad: [] };
  for (const sc of state.scenes || []) {
    if (!sc) continue; r.scenes++;
    const A = sceneScripts(sc);
    A.forEach(a => {
      for (const kind of ['life', 'track']) {
        const S = kind === 'life' ? a.readLife : a.readTrack; r.scripts++; r.instructions += S.ins.length;
        if (!S.ok) r.bad.push(`scene ${sc.num} actor ${a.index} ${kind}: ${S.err}`);
        for (const i of S.ins) {
          let obj = null;
          for (const g of i.args) {
            if (g.k === 'o') obj = g.v;
            const where = `scene ${sc.num} actor ${a.index} ${kind} ${i.name} at ${i.at}`;
            if (g.k === 'l' || (kind === 'track' && g.k === 't')) { r.jumps++; if (!S.starts.has(g.v)) r.bad.push(`${where} jumps to ${g.v}`); }
            else if (kind === 'life' && g.k === 't') { r.cross++; if (!a.readTrack.starts.has(g.v)) r.bad.push(`${where}: track offset ${g.v}`); }
            else if (g.k === 'T' || g.k === 'L') { r.cross++; const b = A[obj], S2 = b && (g.k === 'T' ? b.readTrack : b.readLife); if (!S2 || !S2.starts.has(g.v)) r.bad.push(`${where}: offset ${g.v} in actor ${obj}`); }
          }
        }
      }
    });
  }
  return r;
}
// TEXT.HQR, one file of one language: text number → text (code page 850; the first byte of each is a flag)
function gameText(file, num) {
  const T = state.text; if (!T) return null;
  const ed = state.textFiles && state.textFiles.get(`${scriptView.lang}/${file}`);
  if (ed) { const i = ed.order.indexOf(num); return i < 0 ? null : ed.texts[i].str; }
  const key = `${scriptView.lang}/${file}`;
  let m = state.textCache.get(key);
  if (!m) {
    m = new Map(); state.textCache.set(key, m);
    const oe = T[scriptView.lang * 30 + file * 2], te = T[scriptView.lang * 30 + file * 2 + 1];
    const order = oe && !oe.empty ? hqrEntryData(oe) : null, txt = te && !te.empty ? hqrEntryData(te) : null;
    if (order && txt) for (let i = 0; i < order.length >> 1; i++) {
      const o0 = txt[i * 2] | (txt[i * 2 + 1] << 8), o1 = txt[i * 2 + 2] | (txt[i * 2 + 3] << 8);
      let str = ''; for (let q = o0 + 1; q < o1 && txt[q]; q++) str += txt[q] < 128 ? String.fromCharCode(txt[q]) : CP850_HI[txt[q] - 128];
      m.set(order[i * 2] | (order[i * 2 + 1] << 8), str);
    }
  }
  return m.has(num) ? m.get(num) : null;
}

const scriptView = { open: false, tab: 'life', actor: 0, scene: null, lang: 0, hover: null };
function actorLabel(a) {
  if (a.hero) return '0 · Twinsen';
  const o = a.o;
  return `${a.index} · ${o.flags & SPRITE_3D ? `sprite ${o.sprite}${trackDoor(o) ? ' (door)' : ''}` : `model type ${o.file3d}`}${a.readLife.size <= 1 && a.readTrack.size <= 1 ? ' · no scripts' : ''}`;
}
// one script as lines {at, d (indent), html, cls}; references carry data-* for hover and click
function scriptLines(sc, ai, kind) {
  const A = sceneScripts(sc), a = A[ai], lines = [];
  const S = kind === 'life' ? a.readLife : a.readTrack;
  const num = v => `<span class="num">${v}</span>`;
  const actorRef = v => v === 255 || v === -1 ? '<span class="cmt">nobody</span>' : `<a class="ref" data-actor="${v}">${v === 0 ? 'Twinsen' : `actor ${v}`}</a>`;
  const zoneRef = (type, v) => `<a class="ref" data-zone="${type ?? ''}:${v}">${type !== undefined ? ZONE_TYPES[type] : ''} zone ${v}</a>`;
  const textRef = v => { const t = gameText(3 + sc.island, v); return `<a class="ref" data-text="${v}">text ${v}</a>${t !== null ? ` <span class="txt">“${esc(t)}”</span>` : ''}`; };
  const labelRef = (b, at, who) => { const n = b && labelName(b.readTrack, at); return n !== null && n !== undefined && n !== false ? `<a class="ref" data-goto="track:${at}:${who}">label ${n}</a>` : `<span class="cmt">track byte ${at}</span>`; };
  const behRef = (b, at, who) => b && b.behaviours.has(at) ? `<a class="ref" data-goto="life:${at}:${who}">behaviour ${b.behaviours.get(at)}</a>` : `<span class="cmt">life byte ${at}</span>`;
  let swFunc = null;
  const value = (f, v) => {   // a compared value, read as what the function returns
    const n = LIFE_FUNCS[f] ? LIFE_FUNCS[f].name : '';
    if (n === 'ZONE' || n === 'ZONE_OBJ') return zoneRef(2, v);
    if (n === 'CHOICE') return textRef(v);
    if (n === 'L_TRACK') return a.labelAt.has(v) ? `<a class="ref" data-goto="track:${a.labelAt.get(v)}:${ai}">label ${v}</a>` : `label ${v}`;
    if (n === 'COMPORTEMENT_HERO') return `${HERO_MODES[v] || num(v)} <span class="cmt">(${esc(behaviourName(v))})</span>`;
    if (['COL', 'COL_OBJ', 'HIT_BY', 'HIT_OBJ_BY', 'CARRY_BY', 'CARRY_OBJ_BY'].includes(n)) return actorRef(v);
    return num(v);
  };
  const cond = c => {
    const fd = LIFE_FUNCS[c.f]; let h = `<span class="fn">${fd.name}</span>`;
    if (fd.param === 'o') h += ` ${actorRef(c.param)}`;
    else if (fd.param === 'z') h += ` ${zoneRef(fd.zone, c.param)}`;
    else if (fd.param === 'g') h += ` ${num(c.param)}${varName(c.param) ? ` <span class="cmt">(${esc(varName(c.param))})</span>` : ''}`;
    else if (fd.param === 'i') h += ` ${num(c.param)} <span class="cmt">(${esc(itemName(c.param))})</span>`;
    else if (fd.param) h += ` ${num(c.param)}`;
    if (c.test !== undefined) h += ` <span class="op">${LT_NAMES[c.test] || '?'}</span> ${value(c.f, c.value)}`;
    return h;
  };
  const args = (i, zone) => {
    let obj = null; const out = [];
    for (const g of i.args) {
      switch (g.k) {
        case 'o': obj = g.v; out.push(actorRef(g.v)); break;
        case 'z': out.push(zoneRef(zone, g.v)); break;
        case 'p': out.push(`<a class="ref" data-point="${g.v}">point ${g.v}</a>`); break;
        case 'v': out.push(`cube var ${num(g.v)}`); break;
        case 'g': out.push(`game var ${num(g.v)}${varName(g.v) ? ` <span class="cmt">(${esc(varName(g.v))})</span>` : ''}`); break;
        case 'i': out.push(`${num(g.v)} <span class="cmt">(${esc(itemName(g.v))})</span>`); break;
        case 'h': out.push(`${HERO_MODES[g.v] || num(g.v)} <span class="cmt">(${esc(behaviourName(g.v))})</span>`); break;
        case 'n': out.push(`<a class="ref" data-scene="${g.v}">scene ${g.v}</a>${scenePlaceTag(g.v)}`); break;
        case 'q': out.push(`<a class="ref" data-pcx="${g.v}" title="Show it">picture ${g.v}</a>`); break;
        case 'Q': out.push(`<a class="ref" data-pcx="${g.v}" data-slate="1" title="Show it on the slate">slate picture ${g.v}</a>`); break;
        case 'x': out.push(textRef(g.v)); break;
        case 's': out.push(`<span class="txt">"${esc(g.v)}"</span>`); break;
        case 'M': out.push(`${MOVE_NAMES[g.v] || num(g.v)}${g.extra === null ? '' : ' ' + (MOVE_EXTRA.get(g.v) === 'o' ? actorRef(g.extra) : `<a class="ref" data-point="${g.extra}">point ${g.extra}</a>`)}`); break;
        case 't': out.push(kind === 'life' ? labelRef(a, g.v, ai) : labelRef(a, g.v, ai)); break;
        case 'T': out.push(labelRef(A[obj], g.v, obj)); break;
        case 'L': out.push(behRef(A[obj], g.v, obj)); break;
        case 'l': out.push(behRef(a, g.v, ai)); break;
        case 'u': out.push(i.name.startsWith('ANIM') && ANIM_SLOTS[g.v] ? `${num(g.v)} <span class="cmt">(${ANIM_SLOTS[g.v]})</span>`
          : i.name === 'IMPACT_OBJ' || i.name === 'IMPACT_POINT' ? `<a class="ref" data-impact="${i.at}" title="${esc(fxImpactText(g.v) || `impact ${g.v}`)}. Click: play it where it happens">impact ${g.v} ▶</a>` : num(g.v)); break;
        case 'd': case 'r': case 'R': break;   // live state the game keeps in the script
        default: out.push(num(g.v));
      }
    }
    return out.length ? ' ' + out.join(' ') : '';
  };
  const line = (i, d, html, cls) => lines.push({ at: i ? i.at : null, d, html, cls });
  const kw = i => `<span class="kw">${i.name}</span>`;
  if (kind === 'track') {
    for (const i of S.ins) {
      if (i.op === 9) line(i, 0, `<span class="hd">LABEL ${i.args[0].v}</span>`, 'hd');
      else line(i, 1, kw(i) + args(i));
    }
  } else {
    const stack = []; let d = 1;
    for (const i of S.ins) {
      while (stack.length && stack[stack.length - 1].kind === 'if' && i.at >= stack[stack.length - 1].end) { const b = stack.pop(); d = b.d; line(null, d, '<span class="kw">ENDIF</span>', 'virt'); }
      if (a.behaviours.has(i.at)) { stack.length = 0; d = 1; line(i, 0, `<span class="hd">COMPORTEMENT ${a.behaviours.get(i.at)}${i.at === 0 ? ' · start' : ''}</span>`, 'hd'); }
      switch (i.op) {
        case 12: case 13: case 14: case 2: case 4:   // IF, SWIF, ONEIF (and their spent forms): jump past the body when false
          line(i, d, `${kw(i)} ${cond(i.args[0])}`); stack.push({ kind: 'if', end: i.args[1].v, d }); d++; break;
        case 55: case 112:                          // OR_IF jumps into the body when true, AND_IF past it when false
          line(i, d, `${kw(i)} ${cond(i.args[0])}`); break;
        case 15: {
          const t = stack[stack.length - 1];
          if (t && t.kind === 'if' && t.end === i.at + i.len) { line(i, t.d, kw(i)); t.end = i.args[0].v; }
          else line(i, d, `${kw(i)} <span class="cmt">→ byte ${i.args[0].v}</span>`);
          break;
        }
        case 113: swFunc = i.args[0].f; line(i, d, `${kw(i)} ${cond(i.args[0])}`); stack.push({ kind: 'switch', d }); d += 2; break;
        case 114: case 115: case 116: {
          const sw = [...stack].reverse().find(b => b.kind === 'switch'), cd = sw ? sw.d + 1 : d;
          while (stack.length && stack[stack.length - 1] !== sw) stack.pop();
          line(i, cd, i.op === 116 ? kw(i) : `${kw(i)} <span class="op">${LT_NAMES[i.args[1].test] || '?'}</span> ${value(swFunc, i.args[1].value)}`); d = cd + 1; break;
        }
        case 118: { while (stack.length && stack[stack.length - 1].kind !== 'switch') stack.pop(); const sw = stack.pop(); if (sw) d = sw.d; line(i, d, kw(i)); break; }
        case 117: line(i, d, kw(i)); break;
        case 35: case 0:
          while (stack.length) { const b = stack.pop(); if (b.kind === 'if') line(null, b.d, '<span class="kw">ENDIF</span>', 'virt'); }
          line(i, 0, kw(i)); d = 1; break;
        default: line(i, d, kw(i) + args(i, i.def.zone));
      }
    }
  }
  return lines;
}
function renderScripts() {
  const panel = document.getElementById('scriptPanel');
  syncScriptPanel(); if (panel.hidden) return;
  if (typeof scriptEdit !== 'undefined') { opt('spUndo').disabled = !sceneEdit.undo.length; opt('spEdit').disabled = !scriptView.scene; if (scriptEdit.on) return; }
  const sc = scriptView.scene, body = opt('spBody'), sel = opt('spActor'), info = opt('spInfo');
  document.querySelectorAll('#spTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === scriptView.tab));
  if (!sc) { sel.innerHTML = ''; info.textContent = 'Click an actor (Inspect) to read its scripts.'; body.innerHTML = ''; return; }
  const A = sceneScripts(sc); if (!A[scriptView.actor]) scriptView.actor = 0;
  sel.innerHTML = A.map(a => `<option value="${a.index}">${esc(actorLabel(a))}</option>`).join(''); sel.value = scriptView.actor;
  const a = A[scriptView.actor], S = scriptView.tab === 'life' ? a.readLife : a.readTrack;
  const lines = scriptLines(sc, scriptView.actor, scriptView.tab);
  const extra = scriptView.tab === 'life' ? `${a.behaviours.size} behaviour${a.behaviours.size === 1 ? '' : 's'}` : `${a.labels.size} label${a.labels.size === 1 ? '' : 's'}`;
  info.innerHTML = `Scene ${sc.num} · ${scriptView.tab === 'life' ? 'Life' : 'Track'} · ${S.size} bytes · ${S.ins.length} instructions · ${extra} · ${S.ok ? 'reads to its exact end' : `<span class="bad">stops: ${esc(S.err)}</span>`}${!state.text && scriptView.tab === 'life' ? ' · open TEXT.HQR to see the messages' : ''}`;
  body.innerHTML = lines.map(l => `<div class="ln${l.cls ? ' ' + l.cls : ''}"${l.at !== null ? ` data-at="${l.at}"` : ''} style="padding-left:${48 + l.d * 16}px">${l.at !== null ? `<span class="at">${l.at}</span>` : ''}${l.html}</div>`).join('');
}
function syncScriptPanel() {
  const panel = document.getElementById('scriptPanel');
  panel.hidden = !scriptView.open || !(state.mode === 'room' || state.mode === 'isle') || !state.scenes;
  if (typeof apScriptsSync === 'function') apScriptsSync();
}
function setScriptsOpen(on) {
  const was = scriptView.open;
  scriptView.open = on; opt('optScripts').checked = on;
  if (on && (roomEdit.tool === 'place' || roomEdit.tool === 'pick')) setTool('inspect');
  if (on && !scriptView.scene && state.mode === 'room') scriptView.scene = isoView.scene;
  if (!on) scriptView.hover = null;
  renderScripts();
  if (state.mode === 'room' && was !== on) { fitRoom(); paintIso(); }   // the room moves out from under the panel, and back
}
function showScripts(sc, actor) { scriptView.scene = sc; scriptView.actor = actor; setScriptsOpen(true); }
function flashLine(at) {
  const el = opt('spBody').querySelector(`.ln[data-at="${at}"]`); if (!el) return;
  el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1400);
}
function roomOfScene(n) { if (state.bkg) for (const [room, scs] of state.bkg.scenesOf) if (scs.includes(n)) return room; return -1; }
// the selected actor, Twinsen's start or track point, ringed in the room
function paintSceneSel() {
  const sel = sceneEdit.sel, R = isoView.render;
  if (!sel || !R || sel.sc !== isoView.scene || roomEdit.tool !== 'actors') return;
  const S = isoView.scale, [x, y, z] = selPos(sel), [a, b] = isoProject(x, y, z), sx = isoView.tx + (a - R.box[0]) * S, sy = isoView.ty + (b - R.box[1]) * S;
  isoCtx.save(); isoCtx.strokeStyle = '#ffd060'; isoCtx.lineWidth = 2.5; isoCtx.shadowColor = '#000'; isoCtx.shadowBlur = 4;
  isoCtx.beginPath(); isoCtx.ellipse(sx, sy, 14, 7, 0, 0, Math.PI * 2); isoCtx.stroke();
  isoCtx.beginPath(); isoCtx.moveTo(sx, sy); isoCtx.lineTo(sx, sy - 70 * Math.max(S, 0.4)); isoCtx.stroke();
  isoCtx.restore();
}
// what a hovered reference points at, outlined over the room
function paintScriptHover() {
  const h = scriptView.hover, sc = isoView.scene, R = isoView.render;
  if (!h || !sc || !R || scriptView.scene !== sc) return;
  const S = isoView.scale, W2S = (X, Y, Z) => { const [x, y] = isoProject(X, Y, Z); return [isoView.tx + (x - R.box[0]) * S, isoView.ty + (y - R.box[1]) * S]; };
  isoCtx.save(); isoCtx.strokeStyle = '#ffe14d'; isoCtx.lineWidth = 3; isoCtx.shadowColor = '#000'; isoCtx.shadowBlur = 4;
  const ring = (x, y) => { isoCtx.beginPath(); isoCtx.arc(x, y, 9, 0, Math.PI * 2); isoCtx.stroke(); };
  if (h.point !== undefined && sc.tracks[h.point]) ring(...W2S(...sc.tracks[h.point]));
  if (h.actor !== undefined) { const o = h.actor === 0 ? sc.hero : sc.actors.find(x => x.index === h.actor); if (o) { const [x, y] = W2S(o.x, o.y, o.z); ring(x, y); isoCtx.beginPath(); isoCtx.moveTo(x, y - 9); isoCtx.lineTo(x, y - 60 * Math.max(S, 0.4)); isoCtx.stroke(); } }
  if (h.zone) for (const z of sc.zones.filter(z => (h.zone[0] === '' || z.type === +h.zone[0]) && (z.type === 0 ? z.info[4] : z.num) === +h.zone[1])) {
    const [x0, y0, z0, x1, y1, z1] = z.box, v = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]].map(q => W2S(...q));
    isoCtx.beginPath();
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) { isoCtx.moveTo(...v[i]); isoCtx.lineTo(...v[j]); }
    isoCtx.stroke();
  }
  isoCtx.restore();
}
opt('optScripts').addEventListener('change', e => setScriptsOpen(e.target.checked));
opt('spActor').addEventListener('change', e => { if (scriptEdit.on && !setScriptEdit(false)) { e.target.value = scriptView.actor; return; } scriptView.actor = +e.target.value; focusActor(scriptView.scene, scriptView.actor); renderScripts(); opt('spBody').scrollTop = 0; });
opt('spLang').addEventListener('change', e => { scriptView.lang = +e.target.value; state.placeNames = null; renderScripts(); });
document.querySelectorAll('#spTabs button').forEach(b => b.addEventListener('click', () => { if (scriptEdit.on && !setScriptEdit(false)) return; scriptView.tab = b.dataset.tab; renderScripts(); opt('spBody').scrollTop = 0; }));
// double-click a line: the script opens to edit, the cursor on that line
opt('spBody').addEventListener('dblclick', e => {
  const ln = e.target.closest('.ln'); if (!ln || !scriptView.scene || scriptEdit.on) return;
  const all = [...opt('spBody').querySelectorAll('.ln')], k = all.indexOf(ln);   // (the text has a line for every line shown, in order)
  if (!setScriptEdit(true)) return;
  const ta = opt('spText'), lines = ta.value.split(String.fromCharCode(10));
  const hit = lines.length === all.length ? k : Math.round(k / Math.max(1, all.length - 1) * (lines.length - 1));
  let pos = 0; for (let i = 0; i < hit; i++) pos += lines[i].length + 1;
  ta.focus(); ta.setSelectionRange(pos + (lines[hit] || '').search(/\S|$/), pos + (lines[hit] || '').length);
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || 16; ta.scrollTop = Math.max(0, hit * lh - ta.clientHeight / 3);
});
opt('spBody').addEventListener('click', e => {
  const r = e.target.closest('.ref'); if (!r) return;
  const d = r.dataset;
  if (d.goto) { const [tab, at, who] = d.goto.split(':'); scriptView.tab = tab; if (who !== undefined && who !== '') { scriptView.actor = +who; focusActor(scriptView.scene, +who); } renderScripts(); flashLine(+at); }
  else if (d.actor !== undefined) { scriptView.actor = +d.actor; focusActor(scriptView.scene, +d.actor); renderScripts(); opt('spBody').scrollTop = 0; }
  else if (d.scene !== undefined) { const n = +d.scene; if (goToScene(n)) showScripts(state.scenes[n], 0); }
  else if (d.pcx !== undefined) showPicture(+d.pcx, !!d.slate);
  else if (d.impact !== undefined) { const sc = scriptView.scene, a = sc && sceneScripts(sc)[scriptView.actor], ins = a && a.readLife && a.readLife.ins.find(x => x.at === +d.impact); if (ins) fxPreview(sc, scriptView.actor, ins); }
  else if (d.text !== undefined) openDialogue(3 + scriptView.scene.island, +d.text);
  else if (d.point !== undefined && state.mode === 'room') { opt('optTracks').checked = true; paintIso(); }
  else if (d.zone && state.mode === 'room') { opt('optZones').checked = true; paintIso(); }
});
opt('spBody').addEventListener('mouseover', e => {
  const r = e.target.closest('.ref'); const d = r ? r.dataset : null;
  const h = !d ? null : d.point !== undefined ? { point: +d.point } : d.actor !== undefined ? { actor: +d.actor } : d.zone ? { zone: d.zone.split(':') } : null;
  if (JSON.stringify(h) === JSON.stringify(scriptView.hover)) return;
  scriptView.hover = h; if (state.mode === 'room') paintIso();
});
document.addEventListener('click', e => {
  const a = e.target.closest('[data-scripts]'); if (!a) return;
  e.preventDefault(); const [n, i] = a.dataset.scripts.split(':').map(Number);
  if (state.scenes && state.scenes[n]) showScripts(state.scenes[n], i);
});


