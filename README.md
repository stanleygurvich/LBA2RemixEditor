# LBA2 Remix Editor

### [▶ Open the editor](https://stanleygurvich.github.io/LBA2RemixEditor/)

An editor for *Little Big Adventure 2* (Twinsen's Odyssey) in one web page: islands and their ground, rooms brick by
brick, scenes, actors, zones, life and track scripts, dialogue, models and animations, the game's own lighting, and a
Play mode where Twinsen walks the islands and rooms, picks up bonuses, finds items and throws the Magic Ball.

## Before and after

Twinsen's house as the game draws it, and with the editor's per-pixel light: lamps and candles that light the walls
around them, shadows from the room's own bricks, every pixel still one of the game's palette colours.

| Before (as the game) | After (per-pixel light) |
|---|---|
| ![Twinsen's house as the game draws it](docs/room0-before.webp) | ![Twinsen's house with the editor's light](docs/room0-after.webp) |

## Terrain editor

Shape an island's ground in place. Select an area of the ground's triangles (the yellow outline), then drag its handle
to lift it into a plateau or sink it; the orange ring sets how the slope runs out around it. Raise, Lower, Level,
Smooth and Ramp brushes, Land and Water, a terrain Generator, and painting with the island's own textures (Grass, Dirt,
Sand, Rock, or Auto by slope). Copy and paste an area, or store it as a stamp to reuse. Everything is undoable and is
written back into the island's own files.

| An area selected on the beach | Lifted into a plateau |
|---|---|
| ![Selecting an area of an island's ground](docs/terrain-select.webp) | ![The selected area lifted into a plateau](docs/terrain-raised.webp) |

## New objects

Build new things into an island: a kit of props (wheelbarrows, bottle racks, crate stacks, brooms, plants and flower
pots, and more) placed, turned and scaled on a grid, grouped and kitbashed into new objects, with lights of their own.
They sit in the island's own lighting and shadows next to the game's models.

![New props outside Chez Zoé, in the rain](docs/new-objects.webp)

## Lagoons

Clear shallow water you can see into: a seabed of stones and weed, fish, ripples and the sun's glints, with new
structures such as this jetty standing in it.

![A lagoon by a wooden jetty](docs/lagoon.webp)

## Time of day

A time slider runs the island from morning to night, with weather and saved looks ("World" presets). At night the
street lamps come on, the lighthouse sweeps its beam and the moon lies on the sea.

![Citadel at night: the lighthouse beam, lit lamps and the moon on the water](docs/night.webp)

## Gallery

| | |
|---|---|
| ![The lighthouse at night, from the grass, in the rain](docs/gallery-lighthouse-grass.webp) | ![Playing at sunset: Twinsen on a rock over a lagoon](docs/gallery-play-sunset.webp) |
| The lighthouse at night, in the rain | Play at sunset, above a lagoon |
| ![Twinsen by the jetty before dawn, in the rain](docs/gallery-jetty-dawn.webp) | ![The lighthouse from the sea at night, the ferry by the quay](docs/gallery-lighthouse-sea.webp) |
| Before dawn by the jetty | The lighthouse from the sea |
| ![Playing at night by the street lamps, the wet ground shining](docs/gallery-play-night-lamps.webp) | ![Citadel's square at dusk, its lamps lit](docs/gallery-square-lamps.webp) |
| Play at night: street lamps on wet ground | Citadel's square at dusk |
| ![A moonlit night in the rain outside Chez Zoé](docs/gallery-moonlit-rain.webp) | ![A rainy sunset over the square](docs/gallery-sunset-rain.webp) |
| A moonlit night in the rain | A rainy sunset |

## Using it

[Open the editor](https://stanleygurvich.github.io/LBA2RemixEditor/), then *File ▸ Open game folder…* and pick your own
copy of the game: the folder with its `.HQR`, `.ILE` and `.OBL` files (in the GOG release, `Common`). No game file is
included here, and the page sends none anywhere: it reads your files in your browser. Use Chrome or Edge.

Your edits are kept in your browser, and *File* can copy all of your work into one project file and take it back in.
*Write every game file you changed* downloads the changed game files; keep a copy of the originals.

### Your game files never leave your computer

Nothing is uploaded: the whole editor runs inside your browser tab.

1. **Opening the page** downloads the editor itself from GitHub Pages (one HTML file, a small texture and a story
   timeline), and the 3D library (three.js) from the jsDelivr code CDN. GitHub Pages only serves files; it can't
   receive any.
2. **Open game folder…** asks your browser to let the page read that folder. The page reads the files from your disk,
   decodes them (islands, rooms, models, text, sounds) and draws them, all inside the tab.
3. **Your edits** are saved in the browser's own storage for this site, on your computer. They stay between visits
   unless you clear the site's data, so keep a copy with *File ▸ A copy of all your work in one file*.
4. **Write every game file you changed** builds the new game files in the tab and downloads them to your computer, like
   any download. You copy them into your game folder yourself.

The page makes one other request: it asks whether a local `serve.py` is running (see below), which on GitHub always
fails, as it should. The browser doesn't remember folder access, so you pick the game folder again on each visit.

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
- `docs/`: the pictures shown in this README.
- `publish.py`: publishes this repository here, without the other pictures (design studies and renders kept only
  locally), and the editor to the page above.

The file formats and the game's rules (lighting, extras, impacts, zones, scripts) follow the engine's own source code.
*Little Big Adventure* belongs to its owners; this is a fan project.
