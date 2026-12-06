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

- #7 keepOnGround in commitIsleEdit (objects + kits ride the ground; water top for floating things)
- #8 sections made by a step: undo removes / redo restores (secRemove/secRestore); open water menu: Drop the empty sections
- #9 kitState(isle) per island
- #10 build menu pick mode (bbPick) for Add object / Add part / Change model; tray removal undoable
- #11 one Ground button; [ ] size the brush; Remove on the bar
- #12 mirror every 3rd frame when still; lamp shadows every 6th when still; idle: every other frame after 4 s
- #13 grass shade re-baked only round moved objects (objectsMoved); boxes' material disposed
- #14 lightCarriers cache in collectLights; day cycle applyCycle 12 Hz; preserveDrawingBuffer off; View > Quality
- #15 Edit its model (actor panel + menu) with ← Back; model names (Name this model…); actor types in characters list
- #16 focusActor; scripts follow the pick in any tool; double-click a script line → editor at that line
- #17 recolour a whole ramp (default) / only that part (bone)
- #18 Play from the scene's start (right-click Play / Shift+click); animation editor (anim-edit.js, encodeAnim, ANIM.HQR export, journal); characters in objEdit ('body' source, actor menu > Edit its model > Here)
- #19 dead code out (medallionModel, ovalEyes, 6 unused fns, old picker, add bar, Library switch, floating panel); stale help fixed
- #20 KEYS table → key sheet by mode; Esc closes only a menu; N/Home anywhere; P not in Play; compact top bar (container query)
- #21 Generate panel in the dock (tab Generate); status fades

## To do (in order)
(all 22 done 2026-12-06; self-test 60/60; user's tab reloaded on the new code)
