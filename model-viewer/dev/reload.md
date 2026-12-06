# Reloading the editor in the pane (with the game opened from the local file server)

The pane cannot use the folder picker by itself, so after a reload the game is opened from the small file server
(`dev/cors_serve.py <game folder>` on 127.0.0.1:8766). Renders from the page go to `dev/shot_recv.py <folder>`
(POST a PNG data URL to 127.0.0.1:8767/NAME). Rendering stalls while the Browser pane is hidden; it finishes once shown.

1. Before leaving the page, in the page (stops if a model is being edited or Play is on):
   keep the view in `sessionStorage` (`lba2.userview`, `lba2.view`, `lba2.wzTool`), then `await lba2.journalTick()`,
   `await lba2.diskSave(true)`, `lba2.kitSave()`, and go to `index.html?v=<name>`.
2. On the new page: list the server's `.ILE`/`.OBL` files and `Music/*.ogg`, add `RESS, SAMPLES, TEXT, SCENE, SPRITES,
   SPRIRAW, ANIM, BODY, LBA_BKG .HQR`, and hand them to `lba2.openGameFolder([...])` as
   `{ name, webkitRelativePath: 'Common/' + name, arrayBuffer: () => fetch(...) }`.
3. Wait for `state.isleShown.name === 'CITADEL'`, turn Enhanced on if it was, and after about 6 seconds put the camera
   and the tool back from `sessionStorage`.

A test page never touches the real work: open it on the other origin and without the project on disk,
`http://127.0.0.1:8765/next.html?nodisk`.

## Careful
- Save the view first, synchronously, and only from a page that has the island open (the camera a real position, not 0,0,0).
- Start the save-and-navigate as one detached async step and return at once; never run the save a second time. If the
  first run's navigation fires while a second is pending, the second writes an empty view from the fresh page.
- Loading every island and the music takes a while: the page is busy for a minute or more. Poll with short calls.
- Never reload while Play is on or a model is being edited without asking.
