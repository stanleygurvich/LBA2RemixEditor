import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- no browser menu over the editor's own: the room's right-click menu opens where the mouse is let go, and the browser's
#     right-click (which comes after) then fell on that menu and showed its Copy / Select All over it. Blocked on the editor's
#     menus and views; fields you type in keep the browser's menu (copy, paste) ---
P.one("""function ctxShow(x, y, spec) {""", """document.addEventListener('contextmenu', e => {
  const t = e.target; if (!(t instanceof Element) || t.closest('input, textarea, select, [contenteditable="true"]')) return;
  if (t.closest('#ctxMenu, .cmx, #isoView')) e.preventDefault();
}, true);
function ctxShow(x, y, spec) {""")
P.save()
