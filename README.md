# LBA2 Remix Editor

An editor for *Little Big Adventure 2* (Twinsen's Odyssey) in one web page: islands and their ground, rooms brick by
brick, scenes, actors, zones, life and track scripts, dialogue, models and animations, the game's own lighting, and a
Play mode where Twinsen walks the islands and rooms, picks up bonuses, finds items and throws the Magic Ball.

**Open the editor:** https://stanleygurvich.github.io/LBA2RemixEditor/

Then *File ▸ Open game folder…* and pick your own copy of the game: the folder with its `.HQR`, `.ILE` and `.OBL`
files (in the GOG release, `Common`). No game file is included here, and the page sends none anywhere: it reads your
files in your browser. Use Chrome or Edge.

Your edits are kept in your browser, and *File* can copy all of your work into one project file and take it back in.
*Write every game file you changed* downloads the changed game files; keep a copy of the originals.

## Running it on your own computer

```
python model-viewer/serve.py
```

then open http://localhost:8765/. Run this way, your work is also written to `projects/main.lba2.json` by itself (with
backups in `projects/backups/`), and changed game files go to `exports/`.

## The source

- `model-viewer/src/`: the editor, in pieces (see `model-viewer/src/README.md`). `python model-viewer/make.py` joins
  them into `model-viewer/index.html`; never edit that file by hand.
- `model-viewer/serve.py`: the local server (projects, backups, exports).
- `model-viewer/dev/`: test helpers, and the step scripts the source was changed with.
- `model-viewer/parts/`: tools and studies made along the way (terrain generator, props, story timeline).
- `game-hop/`: a helper that starts the real game (the Classic edition, on Windows) on a sandboxed copy with your edited
  files, so you can try them in the game itself.
- `publish.py`: publishes this repository here, without the pictures (they are design studies and renders of the
  game's art, kept only locally), and the editor to the page above.

The file formats and the game's rules (lighting, extras, impacts, zones, scripts) follow the engine's own source code.
*Little Big Adventure* belongs to its owners; this is a fan project.
