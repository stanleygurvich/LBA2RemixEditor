# The editor's source

The editor is one page — one `<style>` and one module script, so every piece shares one scope — kept here as pieces:

- `page/` — the head, the markup (`body.html`), the tail
- `css/` — the styles, by layer (base, then the shell and later layers)
- `js/` — the script, by subsystem (formats, rendering, islands, rooms, scenes, scripts, lights, kits, ground tools, …)

`order.txt` is the order they are joined in. `python make.py` (one folder up) joins them into `index.html` and checks the
script parses; then reload the page. Never edit `index.html` by hand. A new piece goes into `order.txt` where it belongs.
