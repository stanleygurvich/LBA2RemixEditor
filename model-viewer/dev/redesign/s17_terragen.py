# Step 17: Generate land (see gen.js): a terrain generator for the island. The ground tools get a Generate button, the
# open water's right-click menu a "Generate land here…"; the generator itself is parts/terrain-gen.js, the laying in
# parts/terrain-apply.js (both loaded when it first opens).
#   python s17_terragen.py [file]      (default next.html)
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
R = 'G:/LBA2RT GIT/tools/model-viewer/dev/redesign/'
P = Patch(sys.argv[1] if len(sys.argv) > 1 else 'next.html')
P.one("""      <button class="tb-btn" data-tm="water" """, """      <button class="tb-btn" data-gen="1" title="Generate land: a whole island piece from a seed (terraces, needles, a lagoon, a path), its map live as you turn the knobs"><span class="ic">⛰</span>Generate</button>
      <button class="tb-btn" data-tm="water" """)
P.one("""    [CM('newsec', 'New section here', { icon: '◭', tip: 'A new section of ground for the island here: open water to start, and the land brush on to paint its land (wheel: size, Alt: back to water, Esc: done)' })],""",
      """    [CM('newsec', 'New section here', { icon: '◭', tip: 'A new section of ground for the island here: open water to start, and the land brush on to paint its land (wheel: size, Alt: back to water, Esc: done)' }),
     CM('gen', 'Generate land here…', { icon: '⛰', tip: 'A whole island piece made from a seed, centred here: terraces, needles, a lagoon, a path' })],""")
P.one("  if (b.dataset.a === 'newsec' && c.sea) { ctxClose(); newSectionAt(c.sea.cx, c.sea.cz); return; }   // a new section of ground",
      "  if (b.dataset.a === 'newsec' && c.sea) { ctxClose(); newSectionAt(c.sea.cx, c.sea.cz); return; }   // a new section of ground\n"
      "  if (b.dataset.a === 'gen' && c.sea) { ctxClose(); genOpen(c.ground || { x: (c.sea.cx + 0.5) * SECTION, z: (c.sea.cz + 0.5) * SECTION }); return; }   // generate land there")
P.one("</style>", open(R + 'gen.css', encoding='utf-8').read() + "</style>")
i = P.s.rindex("</script>")
P.s = P.s[:i] + open(R + 'gen.js', encoding='utf-8').read() + P.s[i:]; P.n += 1
P.save()
