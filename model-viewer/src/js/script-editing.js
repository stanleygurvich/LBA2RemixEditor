/* --- Editing scripts ---
   A script is shown as text and assembled back to bytecode. Life text is structured: behaviours
   (COMPORTEMENT n), IF/SWIF/ONEIF … [ELSE] … ENDIF with OR_IF/AND_IF lines before the IF they belong to,
   SWITCH … CASE/OR_CASE/DEFAULT … BREAK … END_SWITCH, laid out the way Adeline's compiler laid them out:
   an IF jumps past its body (to after its ELSE), ELSE and BREAK to the ENDIF / END_SWITCH, OR_IF into the
   IF's body, AND_IF to the IF's else, CASE to the next case, OR_CASE into its group's body. Any jump can
   also be written explicitly, "-> @name" with "@name:" on the line it goes to. SET_TRACK and GOTO name
   labels by number, SET_COMPORTEMENT behaviours by number, the _OBJ forms those of the actor named.
   Live state the game keeps in a script (timers, counters, the turn words) is written as the files have
   it (0, 0, −1) and gets its save-game patch, as the compiler gave them: the opcode of SWIF and ONEIF,
   the timer of the WAIT_NB_* waits, ANGLE's and FACE_TWINSEN's word, ANGLE_RND's state, WAIT_NB_ANIM's count. */
const LIFE_BY_NAME = new Map(Object.entries(LIFE_OPS).map(([c, d]) => [d.name, +c]));
const TRACK_BY_NAME = new Map(Object.entries(TRACK_OPS).map(([c, d]) => [d.name, +c]));
const FUNC_BY_NAME = new Map(Object.entries(LIFE_FUNCS).map(([c, d]) => [d.name, +c]));
const IF_OPENERS = new Set([12, 13, 14, 2, 4]), IF_CHAIN = new Set([55, 112]);
const LIFE_JUMPS = new Set([12, 13, 14, 2, 4, 55, 112, 15, 114, 115, 117, 3]);
const SCRIPT_PATCHES = { life: { 13: [[0, 1]], 14: [[0, 1]], 2: [[0, 1]], 4: [[0, 1]] },
  track: { 7: [[1, 2]], 33: [[1, 2]], 34: [[3, 2]], 18: [[2, 4]], 36: [[2, 4]], 39: [[2, 4]], 49: [[2, 4]], 13: [[2, 1]], 6: [[2, 1]] } };
// a track's labels in order; the same number can appear twice (some shipped tracks do that), so a
// reference names its occurrence: "103" is the first LABEL 103, "103#2" the second
const trackLabels = R => R.ins.filter(i => i.op === 9).map(i => ({ n: i.args[0].v, at: i.at }));
function labelName(R, at) {
  const labs = trackLabels(R), i = labs.findIndex(x => x.at === at); if (i < 0) return null;
  const k = labs.slice(0, i + 1).filter(x => x.n === labs[i].n).length; return k === 1 ? String(labs[i].n) : `${labs[i].n}#${k}`;
}
function labelLookup(labs, ref) {
  const m = /^(\d+)(?:#(\d+))?$/.exec(String(ref)); if (!m) return undefined;
  const hits = labs.filter(x => x.n === +m[1]); const h = hits[(+m[2] || 1) - 1]; return h ? h.at : undefined;
}
function scriptPatches(R, kind) { const out = []; for (const i of R.ins) for (const [d, size] of SCRIPT_PATCHES[kind][i.op] || []) out.push([size, i.at + d]); return out; }
// one script as text. structured = false writes every jump with an explicit "-> @a" anchor.
function scriptToText(sc, ai, kind, structured = true) {
  const A = sceneScripts(sc), a = A[ai], S = kind === 'life' ? a.readLife : a.readTrack, out = [];
  const anchors = new Map(); let na = 0;
  const anchor = at => { if (!anchors.has(at)) anchors.set(at, `@a${++na}`); return anchors.get(at); };
  const varName = v => v <= 40 ? ITEM_NAMES[v] : VAR_NAMES[v];
  const cond = (c, withTest) => { const fd = LIFE_FUNCS[c.f]; return `${fd.name}${fd.param ? ` ${c.param}` : ''}${withTest ? ` ${LT_NAMES[c.test]} ${c.value}` : ''}`; };
  const ops = (i, skipJump) => {
    const p = [], notes = []; let obj = null;
    for (const g of i.args) {
      switch (g.k) {
        case 'C': p.push(cond(g, true)); if (LIFE_FUNCS[g.f].param === 'g' && varName(g.param)) notes.push(varName(g.param)); break;
        case 'F': p.push(cond(g, false)); break;
        case 'K': p.push(`${LT_NAMES[g.test]} ${g.value}`); break;
        case 'M': p.push(`${MOVE_NAMES[g.v] || g.v}${g.extra === null ? '' : ' ' + g.extra}`); break;
        case 's': p.push(`"${g.v}"`); break;
        case 'd': case 'r': case 'R': break;
        case 'o': obj = g.v; p.push(String(g.v)); break;
        case 'l':
          if (i.op === 33) p.push(a.behaviours.has(g.v) ? String(a.behaviours.get(g.v)) : `#${g.v}`);
          else if (!skipJump) p.push(`-> ${anchor(g.v)}`);
          break;
        case 't':
          if (kind === 'life') p.push(labelName(a.readTrack, g.v) ?? `#${g.v}`);
          else p.push(labelName(a.readTrack, g.v) ?? anchor(g.v));
          break;
        case 'T': { const b = A[obj]; p.push((b && labelName(b.readTrack, g.v)) ?? `#${g.v}`); break; }
        case 'L': { const b = A[obj]; p.push(b && b.behaviours.has(g.v) ? String(b.behaviours.get(g.v)) : `#${g.v}`); break; }
        case 'x': p.push(String(g.v)); { const t = gameText(3 + sc.island, g.v); if (t) notes.push(`"${t.length > 70 ? t.slice(0, 67) + '…' : t}"`); } break;
        case 'g': p.push(String(g.v)); if (varName(g.v)) notes.push(varName(g.v)); break;
        case 'i': p.push(String(g.v)); if (ITEM_NAMES[g.v]) notes.push(ITEM_NAMES[g.v]); break;
        default: p.push(String(g.v));
      }
    }
    return `${i.name}${p.length ? ' ' + p.join(' ') : ''}${notes.length ? `    ; ${notes.join(', ')}` : ''}`;
  };
  const lines = [];   // [at | null, depth, text]
  if (kind === 'track') { for (const i of S.ins) lines.push([i.at, i.op === 9 ? 0 : 1, ops(i)]); }
  else if (!structured) { for (const i of S.ins) { if (a.behaviours.has(i.at)) lines.push([null, 0, `COMPORTEMENT ${a.behaviours.get(i.at)}`]); lines.push([i.at, 1, ops(i)]); } }
  else {
    const stack = []; let d = 1;
    for (const i of S.ins) {
      while (stack.length && stack[stack.length - 1].kind === 'if' && i.at >= stack[stack.length - 1].end) { const b = stack.pop(); d = b.d; lines.push([null, d, 'ENDIF']); }
      if (a.behaviours.has(i.at)) { if (stack.length) return null; d = 1; lines.push([null, 0, `COMPORTEMENT ${a.behaviours.get(i.at)}`]); }
      if (IF_OPENERS.has(i.op)) { lines.push([i.at, d, ops(i, true)]); stack.push({ kind: 'if', end: i.args[1].v, d }); d++; }
      else if (IF_CHAIN.has(i.op)) lines.push([i.at, d, ops(i, true)]);
      else if (i.op === 15) { const t = stack[stack.length - 1]; if (!t || t.kind !== 'if' || t.end !== i.at + i.len) return null; lines.push([i.at, t.d, 'ELSE']); t.end = i.args[0].v; }
      else if (i.op === 113) { lines.push([i.at, d, ops(i)]); stack.push({ kind: 'switch', d }); d += 2; }
      else if (i.op === 114 || i.op === 115 || i.op === 116) {
        const sw = [...stack].reverse().find(b => b.kind === 'switch'); if (!sw || stack[stack.length - 1] !== sw) return null;
        lines.push([i.at, sw.d + 1, ops(i, true)]); d = sw.d + 2;
      }
      else if (i.op === 118) { const sw = stack[stack.length - 1]; if (!sw || sw.kind !== 'switch') return null; stack.pop(); d = sw.d; lines.push([i.at, d, 'END_SWITCH']); }
      else if (i.op === 117) lines.push([i.at, d, 'BREAK']);
      else if (i.op === 35 || i.op === 0) { if (stack.length) return null; lines.push([i.at, 0, i.name]); d = 1; }
      else lines.push([i.at, d, ops(i)]);
    }
  }
  for (const [at, depth, text] of lines) {
    if (at !== null && anchors.has(at)) out.push(`${anchors.get(at)}:`);
    out.push('  '.repeat(depth) + text);
  }
  return out.join('\n') + '\n';
}
// text → bytes. ctx: { self (actor index), A (sceneScripts), ownLabels (for SET_TRACK from a life script) }
function assembleScript(text, kind, ctx) {
  const OPS = kind === 'life' ? LIFE_OPS : TRACK_OPS, BYNAME = kind === 'life' ? LIFE_BY_NAME : TRACK_BY_NAME, errors = [], items = [];
  const num = (t, line, what) => { if (t === undefined) { errors.push(`line ${line}: ${what} is missing`); return 0; } const v = Number(t); if (!Number.isInteger(v)) errors.push(`line ${line}: "${t}" is not a whole number (${what})`); return v | 0; };
  text.split(/\r?\n/).forEach((raw, k) => {
    const line = k + 1;
    let src = raw; { let q = false; for (let j = 0; j < src.length; j++) { if (src[j] === '"') q = !q; else if (src[j] === ';' && !q) { src = src.slice(0, j); break; } } }
    const toks = src.match(/"[^"]*"|\S+/g); if (!toks) return;
    let m = toks[0].toUpperCase().replace(/^(LM_|TM_)/, '');
    if (/^@\w+:$/.test(toks[0])) { items.push({ anchor: toks[0].slice(0, -1), line }); if (toks.length > 1) errors.push(`line ${line}: put the instruction after an anchor on its own line`); return; }
    if (m === 'COMPORTEMENT' && kind === 'life') { items.push({ beh: toks[1] === undefined ? String(items.filter(x => x.beh !== undefined).length) : toks[1], line }); return; }
    if (m === 'ENDIF' && kind === 'life') { items.push({ endif: true, line }); return; }
    let arrow = null; const ai = toks.indexOf('->'); if (ai >= 0) { arrow = toks[ai + 1]; toks.splice(ai, 2); if (!arrow || !arrow.startsWith('@')) errors.push(`line ${line}: "->" needs an @anchor after it`); }
    const op = BYNAME.get(m); if (op === undefined) { errors.push(`line ${line}: unknown ${kind} instruction "${toks[0]}"`); return; }
    items.push({ op, def: OPS[op], toks: toks.slice(1), arrow, line });
  });
  // operands, sizes, positions
  let pos = 0, swType = 0;
  const behs = new Map(), anchors = new Map(), labels = [];
  for (const it of items) {
    if (it.anchor !== undefined) { if (anchors.has(it.anchor)) errors.push(`line ${it.line}: anchor ${it.anchor} is used twice`); anchors.set(it.anchor, pos); continue; }
    if (it.beh !== undefined) { if (behs.has(it.beh)) errors.push(`line ${it.line}: COMPORTEMENT ${it.beh} is there twice`); behs.set(it.beh, pos); continue; }
    if (it.endif) { it.at = pos; continue; }
    const t = it.toks, a = []; let k = 0, size = 1, obj = null;
    const take = what => t[k++] ?? (errors.push(`line ${it.line}: ${what} is missing`), undefined);
    for (const g of it.def.args) {
      if (g === 'C' || g === 'F') {
        const fn = take('a condition'); if (fn === undefined) break;
        const f = FUNC_BY_NAME.has(fn.toUpperCase()) ? FUNC_BY_NAME.get(fn.toUpperCase()) : Number(fn), fd = LIFE_FUNCS[f];
        if (!fd) { errors.push(`line ${it.line}: unknown condition "${fn}"`); break; }
        const param = fd.param ? num(take('its parameter'), it.line, `${fd.name}'s parameter`) : null;
        if (g === 'F') { swType = fd.type; a.push({ k: g, f, param }); size += fd.param ? 2 : 1; }
        else { const tt = take('a test'), test = LT_NAMES.indexOf(tt); if (test < 0 && tt !== undefined) errors.push(`line ${it.line}: "${tt}" is not a test (== > < >= <= !=)`);
          a.push({ k: g, f, param, test: Math.max(test, 0), value: num(take('a value'), it.line, 'the value'), type: fd.type }); size += (fd.param ? 2 : 1) + 1 + (fd.type === 1 ? 2 : 1); }
      } else if (g === 'K') { const tt = take('a test'), test = LT_NAMES.indexOf(tt); if (test < 0 && tt !== undefined) errors.push(`line ${it.line}: "${tt}" is not a test`); a.push({ k: g, test: Math.max(test, 0), value: num(take('a value'), it.line, 'the value'), type: swType }); size += 1 + (swType === 1 ? 2 : 1); }
      else if (g === 'M') { const mt = take('a move'); const mv = mt === undefined ? 0 : MOVE_NAMES.indexOf(mt.toUpperCase()) >= 0 ? MOVE_NAMES.indexOf(mt.toUpperCase()) : num(mt, it.line, 'the move'); const ex = MOVE_EXTRA.has(mv) ? num(take('who or which point it follows'), it.line, 'the followed actor or point') : null; a.push({ k: g, v: mv, extra: ex }); size += ex === null ? 1 : 2; }
      else if (g === 's') { const st = take('a name'); const v = st && st.startsWith('"') ? st.slice(1, -1) : (st || ''); a.push({ k: g, v }); size += v.length + 1; }
      else if (g === 'd' || g === 'r' || g === 'R') { a.push({ k: g, v: g === 'R' ? -1 : 0 }); size += g === 'd' ? 4 : g === 'R' ? 2 : 1; }
      else if (g === 'l' && LIFE_JUMPS.has(it.op)) { a.push({ k: g, jump: it.arrow }); size += 2; }
      else if (g === 'l' || g === 't' || g === 'T' || g === 'L') {
        const tt = kind === 'track' && g === 't' && it.arrow ? it.arrow : take(g === 'l' ? 'a behaviour' : 'a label');
        a.push({ k: g, ref: tt, obj }); size += 2;
      }
      else { const v = num(take('an operand'), it.line, 'the operand'); if (g === 'o') obj = v; a.push({ k: g, v }); size += g === 'w' || g === 'x' || g === 'u' ? 2 : 1; }
    }
    if (k < t.length) errors.push(`line ${it.line}: ${it.def.name} takes fewer operands ("${t.slice(k).join(' ')}" is left over)`);
    if (it.arrow && !(LIFE_JUMPS.has(it.op) || (kind === 'track' && it.def.args.includes('t')))) errors.push(`line ${it.line}: ${it.def.name} does not jump`);
    if (it.op === 9 && kind === 'track') labels.push({ n: a[0] ? a[0].v : 0, at: pos });
    Object.assign(it, { a, at: pos, size }); pos += size;
  }
  // structure: where each jump goes
  const ins = items.filter(x => x.op !== undefined), next = it => { const k = items.indexOf(it); for (let j = k + 1; j < items.length; j++) if (items[j].op !== undefined || items[j].endif) return items[j].at; return pos; };
  const target = (it, at) => { it.target = at; };
  if (kind === 'life') {
    const stack = [];
    for (let k = 0; k < items.length; k++) {
      const it = items[k];
      if (it.endif) { const b = stack.pop(); if (!b || b.kind !== 'if') { errors.push(`line ${it.line}: ENDIF without an IF`); continue; } if (b.els) target(b.els, it.at); else target(b.it, it.at); b.chain.forEach(c => target(c, c.op === 55 ? b.it.at + b.it.size : (b.els ? b.els.at + b.els.size : it.at))); continue; }
      if (it.op === undefined || it.arrow) { if (it.arrow) it.target = it.arrow; continue; }
      if (IF_CHAIN.has(it.op)) { (stack.pending = stack.pending || []).push(it); continue; }
      if (IF_OPENERS.has(it.op)) { stack.push({ kind: 'if', it, chain: stack.pending || [], line: it.line }); stack.pending = null; continue; }
      if (stack.pending && stack.pending.length) { errors.push(`line ${stack.pending[0].line}: ${stack.pending[0].def.name} must come just before the IF it belongs to (or give it "-> @anchor")`); stack.pending = null; }
      if (it.op === 15) { const b = stack[stack.length - 1]; if (!b || b.kind !== 'if' || b.els) { errors.push(`line ${it.line}: ELSE without an IF`); continue; } b.els = it; target(b.it, it.at + it.size); }
      else if (it.op === 113) stack.push({ kind: 'switch', cases: [], breaks: [], line: it.line });
      else if (it.op === 114 || it.op === 115 || it.op === 116) { const b = stack[stack.length - 1]; if (!b || b.kind !== 'switch') { errors.push(`line ${it.line}: ${it.def.name} outside a SWITCH`); continue; } b.cases.push(it); }
      else if (it.op === 117) { const b = [...stack].reverse().find(x => x.kind === 'switch'); if (!b) { errors.push(`line ${it.line}: BREAK outside a SWITCH`); continue; } b.breaks.push(it); }
      else if (it.op === 118) {
        const top = stack[stack.length - 1]; if (!top || top.kind !== 'switch') continue;   // a stray END_SWITCH (one shipped script has one) is just an instruction
        const b = stack.pop();
        b.cases.forEach((c, j) => {
          if (c.op === 115) target(c, j + 1 < b.cases.length ? b.cases[j + 1].at : it.at);
          else if (c.op === 114) { let e = j; while (e + 1 < b.cases.length && b.cases[e + 1].at === b.cases[e].at + b.cases[e].size && b.cases[e + 1].op !== 116) e++; target(c, b.cases[e].at + b.cases[e].size); }
        });
        b.breaks.forEach(x => target(x, it.at));
      }
    }
    // a SWITCH may run to the end of its behaviour (a few shipped scripts do) when nothing in it needs its END_SWITCH
    for (const b of stack) if (b.kind === 'if' || (b.kind === 'switch' && (b.breaks.length || b.cases.some(c => c.op !== 116))))
      errors.push(`line ${b.line}: ${b.kind === 'if' ? 'IF without its ENDIF' : 'SWITCH without its END_SWITCH (or give its CASEs and BREAKs "-> @anchor")'}`);
  } else for (const it of ins) if (it.arrow) it.target = it.arrow;
  // write
  const out = new Uint8Array(pos), dv = new DataView(out.buffer);
  const refTo = (it, g) => {
    const r = g.ref;
    if (typeof r === 'string' && r.startsWith('#')) return Number(r.slice(1)) | 0;
    if (typeof r === 'string' && r.startsWith('@')) { if (!anchors.has(r)) errors.push(`line ${it.line}: no anchor ${r}`); return anchors.get(r) ?? 0; }
    if (g.k === 't' || g.k === 'T') {
      const labs = g.k === 't' && kind === 'track' ? labels : g.k === 't' ? (ctx.ownTrack ? trackLabels(ctx.ownTrack) : []) : (ctx.A[g.obj] ? trackLabels(ctx.A[g.obj].readTrack) : null);
      if (!labs) { errors.push(`line ${it.line}: there is no actor ${g.obj}`); return 0; }
      const at = labelLookup(labs, r);
      if (at === undefined) errors.push(`line ${it.line}: ${g.k === 'T' ? `actor ${g.obj}'s track` : kind === 'track' ? 'this track' : "this actor's track"} has no LABEL ${r}`);
      return at ?? 0;
    }
    const n = Number(r); if (!Number.isInteger(n)) { errors.push(`line ${it.line}: "${r}" is not a number`); return 0; }
    if (g.k === 'l') { if (!behs.has(String(n))) errors.push(`line ${it.line}: there is no COMPORTEMENT ${n}`); return behs.get(String(n)) ?? 0; }
    const b = g.obj === ctx.self && g.k === 'L' ? null : ctx.A[g.obj];
    if (g.k === 'L' && g.obj === ctx.self) { if (!behs.has(String(n))) errors.push(`line ${it.line}: there is no COMPORTEMENT ${n}`); return behs.get(String(n)) ?? 0; }
    if (!b) { errors.push(`line ${it.line}: there is no actor ${g.obj}`); return 0; }
    const tab = new Map([...b.behaviours].map(([at, k]) => [k, at]));
    if (!tab.has(n)) errors.push(`line ${it.line}: actor ${g.obj} has no COMPORTEMENT ${n}`);
    return tab.get(n) ?? 0;
  };
  for (const it of ins) {
    let p = it.at; out[p++] = it.op;
    for (const g of it.a) {
      if (g.k === 'C' || g.k === 'F') { out[p++] = g.f; if (g.param !== null) out[p++] = g.param; if (g.k === 'C') { out[p++] = g.test; if (g.type === 1) { dv.setInt16(p, g.value, true); p += 2; } else out[p++] = g.value & 255; } }
      else if (g.k === 'K') { out[p++] = g.test; if (g.type === 1) { dv.setInt16(p, g.value, true); p += 2; } else out[p++] = g.value & 255; }
      else if (g.k === 'M') { out[p++] = g.v; if (g.extra !== null) out[p++] = g.extra; }
      else if (g.k === 's') { for (const ch of g.v) out[p++] = ch.charCodeAt(0) & 255; out[p++] = 0; }
      else if (g.k === 'd') { dv.setUint32(p, g.v, true); p += 4; }
      else if (g.k === 'R') { dv.setInt16(p, g.v, true); p += 2; }
      else if (g.k === 'l' && 'jump' in g) {
        let at = it.target;
        if (typeof at === 'string') { if (!anchors.has(at)) errors.push(`line ${it.line}: no anchor ${at}`); at = anchors.get(at) ?? 0; }
        if (at === undefined) { errors.push(`line ${it.line}: ${it.def.name} has nowhere to go (is its block closed?)`); at = 0; }
        dv.setInt16(p, at, true); p += 2;
      }
      else if (g.k === 'l' || g.k === 't' || g.k === 'T' || g.k === 'L') { dv.setInt16(p, refTo(it, g), true); p += 2; }
      else if (g.k === 'w' || g.k === 'x' || g.k === 'u') { dv.setInt16(p, g.v, true); p += 2; }
      else out[p++] = g.v & 255;
    }
  }
  if (!ins.length || ins[ins.length - 1].op !== 0) errors.push(`the script must end with END`);
  const R = errors.length ? null : readScript(out, kind);
  if (R && !R.ok) errors.push(`it does not read back: ${R.err}`);
  return { bytes: out, errors, patches: R ? scriptPatches(R, kind) : [] };
}
function scriptCtx(sc, ai) { const A = sceneScripts(sc); return { self: ai, A, ownTrack: A[ai].readTrack }; }
// a script's text that assembles back to exactly its bytes: structured when it can be, explicit otherwise
function editableText(sc, ai, kind) {
  const a = sceneScripts(sc)[ai], orig = (kind === 'life' ? a.life : a.track).bytes, same = r => !r.errors.length && r.bytes.length === orig.length && r.bytes.every((v, i) => v === orig[i]);
  const t1 = scriptToText(sc, ai, kind, true);
  if (t1 !== null && same(assembleScript(t1, kind, scriptCtx(sc, ai)))) return { text: t1, structured: true };
  const t2 = scriptToText(sc, ai, kind, false);
  return { text: t2, structured: false, exact: same(assembleScript(t2, kind, scriptCtx(sc, ai))) };
}
// after one script changes, the offsets other scripts keep into it (SET_TRACK, SET_TRACK_OBJ, SET_COMPORTEMENT_OBJ) follow its labels and behaviours
function relinkInto(sc, ai, kind, newBytes) {
  const A = sceneScripts(sc), old = A[ai], nr = readScript(newBytes, kind), newLabs = trackLabels(nr);
  const nb = [0]; nr.ins.forEach((i, k) => { const nx = nr.ins[k + 1]; if (kind === 'life' && i.op === 35 && nx && nx.op !== 0) nb.push(nx.at); });
  const fixes = [];
  for (const b of A) {
    if (kind === 'life' && b.index === ai) continue;   // the edited script itself was assembled against its new behaviours
    let obj = null;
    for (const i of b.readLife.ins) for (const g of i.args) {
      if (g.k === 'o') obj = g.v;
      const intoTrack = kind === 'track' && ((g.k === 't' && b.index === ai) || (g.k === 'T' && obj === ai));
      const intoLife = kind === 'life' && g.k === 'L' && obj === ai;
      if (!intoTrack && !intoLife) continue;
      let to;
      if (intoTrack) { const lab = labelName(old.readTrack, g.v); to = lab === null ? undefined : labelLookup(newLabs, lab); if (to === undefined) return `${b.index ? `actor ${b.index}` : 'Twinsen'}'s ${i.name} (life byte ${i.at}) goes to ${lab === null ? `byte ${g.v}` : `LABEL ${lab}`}, which the new track no longer has`; }
      else { const k = old.behaviours.get(g.v); if (k === undefined || k >= nb.length) return `${b.index ? `actor ${b.index}` : 'Twinsen'}'s ${i.name} (life byte ${i.at}) starts ${k === undefined ? `byte ${g.v}` : `COMPORTEMENT ${k}`}, which the new life script no longer has`; to = nb[k]; }
      if (to !== g.v) fixes.push([lifeOf(sc, b.index), g.pos, to]);
    }
  }
  for (const [x, p, v] of fixes) { x.bytes[p] = v & 255; x.bytes[p + 1] = (v >> 8) & 255; }
  return null;
}
function applyScriptText(sc, ai, kind, text) {
  const res = assembleScript(text, kind, scriptCtx(sc, ai));
  if (res.errors.length) return res;
  const who = ai ? `actor ${ai}` : 'Twinsen';
  const ok = sceneChange(sc, `edited ${who}'s ${kind} script`, () => {
    const why = relinkInto(sc, ai, kind, res.bytes); if (why) return why;
    const x = { at: -1, size: res.bytes.length, bytes: res.bytes, patches: res.patches };
    if (ai === 0) sc.hero[kind] = x; else sc.actors[ai - 1][kind === 'life' ? 'lifeScript' : 'trackScript'] = x;
    if (ai) sc.actors[ai - 1].door = undefined;
  });
  if (!ok) res.errors.push('the change was not made (see the status line)');
  return res;
}
// the editor in the scripts panel
const scriptEdit = { on: false, base: '' };
function setScriptEdit(on) {
  const sc = scriptView.scene; if (on && !sc) return;
  if (!on && scriptEdit.on && opt('spText').value !== scriptEdit.base && !confirm('Drop your unapplied changes to this script?')) return false;
  scriptEdit.on = on; opt('spBody').hidden = on; opt('spEditor').hidden = !on;
  opt('spEdit').textContent = on ? 'Cancel' : 'Edit';
  if (on) {
    const r = editableText(sc, scriptView.actor, scriptView.tab);
    opt('spText').value = scriptEdit.base = r.text;
    opt('spErr').innerHTML = r.structured ? '' : `<span class="muted">This script is shown with explicit jumps (-> @a…), because its jumps don't follow the usual IF/ELSE/ENDIF layout.</span>`;
    opt('spText').focus();
  }
  return true;
}
function applyScriptEdit() {
  const sc = scriptView.scene, res = applyScriptText(sc, scriptView.actor, scriptView.tab, opt('spText').value);
  if (res.errors.length) { opt('spErr').innerHTML = res.errors.slice(0, 12).map(e => `<div class="bad" data-line="${(e.match(/^line (\d+)/) || [])[1] || ''}">${esc(e)}</div>`).join(''); return; }
  scriptEdit.base = opt('spText').value; setScriptEdit(false); renderScripts();
  status(`Applied: ${scriptView.actor ? `actor ${scriptView.actor}` : 'Twinsen'}'s ${scriptView.tab} script is now ${res.bytes.length} bytes. It is kept in the project.`);
}
opt('spEdit').addEventListener('click', () => setScriptEdit(!scriptEdit.on));
opt('spApply').addEventListener('click', applyScriptEdit);
opt('spUndo').addEventListener('click', () => { if (scriptEdit.on && !setScriptEdit(false)) return; sceneUndo(false); renderScripts(); });
opt('spText').addEventListener('keydown', e => {
  if (e.key === 'Tab') { e.preventDefault(); const t = e.target, a = t.selectionStart; t.setRangeText('  ', a, t.selectionEnd, 'end'); }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); applyScriptEdit(); }
  e.stopPropagation();
});
opt('spErr').addEventListener('click', e => {
  const n = +(e.target.closest('[data-line]') || {}).dataset?.line; if (!n) return;
  const t = opt('spText'), lines = t.value.split('\n'), at = lines.slice(0, n - 1).reduce((s, l) => s + l.length + 1, 0);
  t.focus(); t.setSelectionRange(at, at + (lines[n - 1] || '').length);
  t.scrollTop = Math.max(0, (n - 5) * parseFloat(getComputedStyle(t).lineHeight));
});

