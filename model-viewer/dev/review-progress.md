# Review 2026-12-06: the 22 items, one by one

The user asked: "do every one, one by one" (the review's 22 items, in tiers). Source is now `src/` (built by `python make.py`);
scripted edits through `dev/patch.py` (handles CRLF pieces); git in `tools/` (commit per step, attribution line).
Test page: `http://127.0.0.1:8765/index.html?nodisk` (own storage), game from 8766 (`dev/cors_serve.py`), renders to 8767
(`dev/shot_recv.py`). The user's tab is `seed` (localhost:8765). Reload recipe in `dev/reload.md`.

## Done
- #4 git in tools/, 48 old copies → `G:/LBA2RT GIT/backups/2026-12-06-editor-copies/`, tiered server backups (serve.py)
- #22 split into src/ (121 pieces + store.js + undo-order.js), make.py, patch.py/hot.py on pieces, work.html retired
- #1 change counter `work.gen/work.game` + markDirty(true) at every commit/undo; diskSave on gen; projectHolds live
- #3 store.js: big settings in IndexedDB behind localStorage calls; failed writes warn; settingsAll(); .backup key dropped
- #2 Web Locks single writer; X-Base-Saved → 409; temp files per save; one write at a time; Export/Import project
- #5 undo-order.js: one Ctrl+Z order across isle/room/scene/dial/model/settings; pendingCommits flushed; land brush snaps
- #6 File > Export changed game files (exports/<stamp>/), Ctrl+S save now, Ctrl+Shift+S export

## To do (in order)
- #7 keep objects/kits on the ground for every ground edit (in commitIsleEdit, from the y snapshots)
- #8 new sections undoable; empty ones cleaned
- #9 kit undo per island
- #10 one picker (build menu), retire #modelPick / tray grid
- #11 Sculpt + Paint → one Ground tool; `[` `]` fix
- #12 throttle mirror + lamp shadows when still; idle cap
- #13 grass shade bake scoped to the change; no whole-island rebake on a move
- #14 collectLights cache, day-cycle UI throttle, preserveDrawingBuffer off, Quality preset
- #15 "Edit its model" from an actor; model names in lists
- #16 focusActor sync; double-click script line → edit there
- #17 recolour a whole ramp; only picked part
- #18 merge model editors (L), animation editor (L), Play from scene start
- #19 delete dead Library/add-bar/floating code, medallionModel/ovalEyes, unused fns; fix stale help text
- #20 key sheet from one table per mode; Escape double action; top bar wrap
- #21 Generate panel into the dock; status fades
