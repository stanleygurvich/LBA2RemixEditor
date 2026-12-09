import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the model Save button and the top bar's list of changed files name the file the changed models are in (an item model
#     is saved into OBJFIX.HQR, as saveModels already did; both said BODY.HQR). (First written through a bash heredoc, which
#     halved the regex's backslashes; this is the step as it went in.) ---
P.one(r"""function changedModels() {""", r"""function changedModelFiles() {   // (the files the changed models are in: BODY.HQR, OBJFIX.HQR)
  const names = new Set(); for (const key of changedModels()) { const it = state.list.find(x => x.isBody && modelKey(x) === key); if (it) names.add(it.archive.name.split(/[\\/]/).pop()); }
  return [...names];
}
function changedModels() {""")
P.one(r"""  const ch = changedModels(); opt('mpSave').disabled = !ch.length; opt('mpSave').textContent = ch.length ? `Save BODY.HQR · ${ch.length} model${ch.length > 1 ? 's' : ''} changed` : 'Save BODY.HQR';""",
      r"""  const ch = changedModels(), fn = ch.length ? changedModelFiles().join(' + ') : (state.list[state.selected] ? state.list[state.selected].archive.name.split(/[\\/]/).pop() : 'BODY.HQR'); opt('mpSave').disabled = !ch.length; opt('mpSave').textContent = ch.length ? `Save ${fn} · ${ch.length} model${ch.length > 1 ? 's' : ''} changed` : `Save ${fn}`;""")
P.one(r"""  if (state.mode === 'body' && typeof changedModels === 'function' && changedModels().length) out.push({ name: 'BODY.HQR', run: () => opt('mpSave').click() });""",
      r"""  if (state.mode === 'body' && typeof changedModels === 'function' && changedModels().length) out.push({ name: changedModelFiles().join(' + ') || 'BODY.HQR', run: () => opt('mpSave').click() });""")
P.save()
