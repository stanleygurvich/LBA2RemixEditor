/* --- Editing an animation (ANIM.HQR), keyframe by keyframe. The keyframe the player's slider is on; a part of the model
   (a bone group); its three angles (a turning part: in 4096ths of a turn, shown as degrees) or its offset (a moving part).
   The keyframe's time, the key it loops back to, a key duplicated or deleted. Every change is an undo step (Ctrl+Z, in
   the one order), kept in the project, and written with File > Export changed game files (ANIM.HQR).
   Layout as parseAnim reads it: u16 keys, u16 groups, u16 loop key, u16 (kept as it was); then per key (groups + 1) × 8
   bytes: u16 time, s16 step x y z, u16 master, s16 turn a b c, then one record per group from group 1: u16 type, s16 a b c.
   Anything after the keys is kept as it was. --- */
const animEdit = { undo: [], redo: [], changed: new Map(), grab: null, part: 1 };   // changed: ANIM.HQR index → its bytes now
function encodeAnim(A, orig) {
  const fsize = (A.nbGroups + 1) * 8, oldLen = orig ? 8 + orig[0] * 0 : 0;
  let tail = new Uint8Array(0);
  if (orig && orig.length >= 8) { const dv0 = new DataView(orig.buffer, orig.byteOffset, orig.byteLength), n0 = dv0.getUint16(0, true), g0 = dv0.getUint16(2, true), end0 = 8 + n0 * (g0 + 1) * 8; if (orig.length > end0) tail = orig.slice(end0); }
  const out = new Uint8Array(8 + A.frames.length * fsize + tail.length), dv = new DataView(out.buffer);
  dv.setUint16(0, A.frames.length, true); dv.setUint16(2, A.nbGroups, true); dv.setUint16(4, Math.min(A.loop, A.frames.length - 1), true);
  if (orig && orig.length >= 8) dv.setUint16(6, new DataView(orig.buffer, orig.byteOffset).getUint16(6, true), true);
  A.frames.forEach((f, i) => {
    const o = 8 + i * fsize; dv.setUint16(o, Math.max(0, Math.min(65535, Math.round(f.time))), true);
    for (let k = 0; k < 3; k++) dv.setInt16(o + 2 + k * 2, f.step[k], true);
    dv.setUint16(o + 8, f.master, true); for (let k = 0; k < 3; k++) dv.setInt16(o + 10 + k * 2, f.turn[k], true);
    f.groups.forEach((g, gi) => { const r = o + 16 + gi * 8; dv.setUint16(r, g.type, true); dv.setInt16(r + 2, Math.round(g.a), true); dv.setInt16(r + 4, Math.round(g.b), true); dv.setInt16(r + 6, Math.round(g.c), true); });
  });
  out.set(tail, out.length - tail.length); void oldLen;
  return out;
}
const animOrig = idx => { const A = state.animArch && state.animArch.entries.find(e => e.index === idx); return A ? hqrEntryData(A) : null; };
const animBytes = idx => animEdit.changed.get(idx) || animOrig(idx);
function animCur() { const e = state.anims[player.index]; return e ? { e, A: e.anim, idx: e.index } : null; }
// a change: kept as its bytes, the anim read again from them (so what plays is what is written), one undo step
function animCommit(label, before) {
  const c = animCur(); if (!c) return;
  const after = encodeAnim(c.A, animOrig(c.idx)); if (before && before.length === after.length && before.every((v, i) => v === after[i])) return;
  animEdit.undo.push({ label, idx: c.idx, before, after }); animEdit.redo.length = 0;
  animSet(c.idx, after); markDirty(true); status(`ANIM.HQR #${c.idx}: ${label} (Ctrl+Z takes it back).`);
}
function animSet(idx, bytes) {   // the anim of ANIM.HQR #idx from these bytes, everywhere it is used
  const li = state.anims.findIndex(e => e.index === idx); if (li < 0) return;
  const orig = animOrig(idx), same = orig && orig.length === bytes.length && orig.every((v, i) => v === bytes[i]);
  if (same) animEdit.changed.delete(idx); else animEdit.changed.set(idx, bytes);
  const A = parseAnim(bytes); state.anims[li].anim = A;
  if (player.index === li) { const k = Math.min(player.last, A.nbFrames - 1); player.anim = A; opt('animFrame').max = A.nbFrames - 1; playerSeek(k); opt('animFrame').value = k; if (state.body) applyPose(currentPose()); updateAnimInfo(); }
  if (state.actorBodies) state.actorBodies.clear();
  animEdUi();
}
function animUndo(redo) {
  const e = (redo ? animEdit.redo : animEdit.undo).pop(); if (!e) return; markDirty(true);
  (redo ? animEdit.undo : animEdit.redo).push(e); animSet(e.idx, redo ? e.after : e.before); status(`${redo ? 'Redid' : 'Undid'}: ${e.label}`);
}
trackUndo(animEdit, 'anim');
undoReach.anim = () => true; undoDo.anim = (it, redo) => animUndo(redo);
// the panel
function animEdUi() {
  const box = opt('animEditBox'); if (!box) return; const c = animCur(); box.hidden = !c; if (!c || !box.open) return;
  const A = c.A, k = Math.min(player.last, A.nbFrames - 1), f = A.frames[k];
  opt('aeKey').textContent = `${k + 1} of ${A.nbFrames}`;
  const set = (id, v) => { const el = opt(id); if (document.activeElement !== el) el.value = v; };
  set('aeTime', f.time); set('aeLoop', A.loop + 1); opt('aeLoop').max = A.nbFrames;
  const ps = opt('aePart'), want = A.nbGroups - 1;
  if (ps.options.length !== want || ps.dataset.anim !== String(c.idx)) { ps.dataset.anim = String(c.idx); ps.innerHTML = f.groups.map((g, i) => `<option value="${i + 1}">part ${i + 1}${g.type & 1 ? ' (moves)' : ''}</option>`).join(''); }
  animEdit.part = Math.min(Math.max(animEdit.part, 1), want); ps.value = String(animEdit.part);
  const g = f.groups[animEdit.part - 1], mv = !!(g.type & 1);
  opt('aeKind').textContent = mv ? 'an offset (units)' : 'turns (degrees)';
  ['a', 'b', 'c'].forEach((ax, i) => {
    const r = opt('aeR' + i), n = opt('aeN' + i), v = g[ax];
    r.min = mv ? -1500 : -2048; r.max = mv ? 1500 : 2048; r.step = mv ? 4 : 8;
    const shown = mv ? v : ((v + 2048) & 4095) - 2048;
    if (document.activeElement !== r) r.value = shown;
    if (document.activeElement !== n) n.value = mv ? Math.round(v) : Math.round(shown * 360 / 4096);
    opt('aeL' + i).textContent = mv ? 'xyz'[i] : ['tilt', 'turn', 'roll'][i];
  });
  opt('aeDel').disabled = A.nbFrames < 2;
}
function animGrab() { const c = animCur(); if (c && !animEdit.grab) animEdit.grab = encodeAnim(c.A, animOrig(c.idx)); }
function animLet(label) { const b = animEdit.grab; animEdit.grab = null; animCommit(label, b); }
function animLive() { if (state.body) { player.playing = false; opt('animPlay').textContent = 'Play'; applyPose(currentPose()); } }
{
  const box = opt('animEditBox');
  box.addEventListener('toggle', () => { if (box.open) { player.playing = false; opt('animPlay').textContent = 'Play'; } animEdUi(); });
  opt('animFrame').addEventListener('input', () => animEdUi());
  opt('aePart').addEventListener('change', e => { animEdit.part = +e.target.value; animEdUi(); });
  for (let i = 0; i < 3; i++) {
    const r = opt('aeR' + i), n = opt('aeN' + i), ax = 'abc'[i];
    const put = v => { const c = animCur(); if (!c) return; const g = c.A.frames[Math.min(player.last, c.A.nbFrames - 1)].groups[animEdit.part - 1]; g[ax] = g.type & 1 ? v : ((Math.round(v) % 4096) + 4096) % 4096; animLive(); animEdUi(); };
    r.addEventListener('pointerdown', animGrab); r.addEventListener('input', () => { animGrab(); put(+r.value); });
    r.addEventListener('change', () => animLet(`part ${animEdit.part} ${opt('aeL' + i).textContent} at key ${player.last + 1}`));
    n.addEventListener('change', () => { animGrab(); const c = animCur(); if (!c) return; const g = c.A.frames[player.last].groups[animEdit.part - 1]; put(g.type & 1 ? +n.value : +n.value * 4096 / 360); animLet(`part ${animEdit.part} ${opt('aeL' + i).textContent} at key ${player.last + 1}`); });
  }
  opt('aeTime').addEventListener('change', e => { const c = animCur(); if (!c) return; animGrab(); c.A.frames[player.last].time = Math.max(0, Math.min(65535, Math.round(+e.target.value || 0))); animLet(`key ${player.last + 1} lasts ${c.A.frames[player.last].time} ms`); });
  opt('aeLoop').addEventListener('change', e => { const c = animCur(); if (!c) return; animGrab(); c.A.loop = Math.max(0, Math.min(c.A.nbFrames - 1, Math.round(+e.target.value || 1) - 1)); animLet(`loops from key ${c.A.loop + 1}`); });
  opt('aeDup').addEventListener('click', () => { const c = animCur(); if (!c) return; animGrab(); const k = player.last, f = c.A.frames[k];
    c.A.frames.splice(k + 1, 0, { ...f, step: f.step.slice(), turn: f.turn.slice(), groups: f.groups.map(g => ({ ...g })) }); if (c.A.loop > k) c.A.loop++; c.A.nbFrames = c.A.frames.length; animLet(`key ${k + 1} duplicated`); playerSeek(k + 1); opt('animFrame').value = k + 1; animLive(); animEdUi(); });
  opt('aeDel').addEventListener('click', () => { const c = animCur(); if (!c || c.A.nbFrames < 2) return; animGrab(); const k = player.last;
    c.A.frames.splice(k, 1); c.A.nbFrames = c.A.frames.length; if (c.A.loop > k || c.A.loop >= c.A.nbFrames) c.A.loop = Math.max(0, c.A.loop - 1); animLet(`key ${k + 1} deleted`); animLive(); animEdUi(); });
}
