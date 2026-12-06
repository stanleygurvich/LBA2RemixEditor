/* --- One undo, in the order you did things. The editor keeps an undo history per kind of work (the island you are on,
   a room's bricks, scenes and their scripts, dialogue, models, the World look's settings). Each history logs here what
   is pushed onto it, so Ctrl+Z takes back the newest step you can reach from where you are, whichever history holds it
   (an island's steps only while that island is shown, a room's only in that room), and Ctrl+Y redoes in the same order.
   An edit still waiting to be committed (a knob or slider let go a moment ago) is committed first. --- */
var undoLog = [], redoLog = [];   // (var: other pieces may ask before this one has run)
function trackUndo(h, kind, ctx) {
  if (!h || h._tracked) return h; h._tracked = true;
  const hook = (arr, redo) => { arr.push = function (...xs) { const log = redo ? redoLog : undoLog; if (log) { for (const e of xs) log.push({ kind, h, ctx, e }); if (log.length > 800) log.splice(0, log.length - 600); } return Array.prototype.push.apply(this, xs); }; };
  hook(h.undo, false); hook(h.redo, true);
  return h;
}
const undoReach = {
  isle: it => state.mode === 'isle' && state.isleShown === it.ctx,
  set: () => state.mode === 'isle',
  room: it => state.mode === 'room' && isoView.base && isoView.base.n === it.ctx,
  scene: () => true, dial: () => true, model: () => true,
};
const undoDo = {
  isle: (it, redo) => isleUndoStep(redo), set: (it, redo) => setUndoStep(redo), room: (it, redo) => undoRedo(redo),
  scene: (it, redo) => sceneUndo(redo), dial: (it, redo) => dialUndo(redo), model: (it, redo) => modelUndo(redo),
};
// the newest step reachable from here: [log index, entry], or null
function undoNext(redo) {
  const log = redo ? redoLog : undoLog; if (!log) return null;
  for (let i = log.length - 1; i >= 0; i--) {
    const it = log[i], st = redo ? it.h.redo : it.h.undo;
    if (st[st.length - 1] !== it.e) { if (!st.includes(it.e)) log.splice(i, 1); continue; }   // (gone: undone, redone or cleared)
    if (undoReach[it.kind](it)) return [i, it];
  }
  return null;
}
function undoOrder(redo) {
  flushPendingEdits();
  const n = undoNext(redo);
  if (!n) { status(redo ? 'Nothing to redo here.' : 'Nothing to undo here.'); return false; }
  (redo ? redoLog : undoLog).splice(n[0], 1);   // (its own undo puts it on the other log)
  undoDo[n[1].kind](n[1], redo); if (typeof updateIsleUi === 'function' && state.mode === 'isle') updateIsleUi();
  return true;
}
trackUndo(sceneEdit, 'scene'); trackUndo(dialEdit, 'dial'); trackUndo(modelEdit, 'model'); trackUndo(setUndo, 'set');
for (const isle of state.isles.values()) if (isle.edit) trackUndo(isle.edit, 'isle', isle);
