# Step 13: the top bar floats over the picture again, see-through, as in the first editor: each group a small translucent
# pill, the view running under them, the side panels the whole height of the window.
#   python s13_toptrans.py [file]      (default next.html)
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch(sys.argv[1] if len(sys.argv) > 1 else 'next.html')
P.one("</style>", """
  /* ---- step 13: the top bar over the picture, see-through (the view runs under it; the side panels take the whole height) */
  #app { grid-template-rows: minmax(0, 1fr) auto; }
  #browser, #view, #dock { grid-row: 1; }
  #statusbar { grid-row: 2; }
  #toolbar { grid-column: 2; grid-row: 1; align-self: start; z-index: 9; min-height: 0; padding: 8px 10px; gap: 4px; background: transparent; border: 0; pointer-events: none; }
  #toolbar > * { pointer-events: auto; }
  #toolbar > .tb-fill { pointer-events: none; }
  #toolbar > :not(.tb-fill) { background: rgba(22,25,30,.78); border: 1px solid rgba(255,255,255,.07); border-radius: 7px; backdrop-filter: blur(6px); box-shadow: 0 2px 10px rgba(0,0,0,.25); }
  #toolbar > .tog:hover, #toolbar > .menu:hover { background: rgba(36,40,48,.9); }
  #toolbar > .seg { margin: 0; }
  #toolbar > #worldMenu > summary { border: 0; }
  #toolbar > #playBtn { border-color: #3d8a4f !important; margin: 0; }
  #toolbar > [hidden] { display: none !important; }
  #scriptPanel { top: var(--tbh, 46px) !important; }
  #dialPanel { inset: var(--tbh, 46px) 10px 10px 10px !important; }
  #app.playing #toolbar { position: absolute; top: 6px; left: 6px; right: auto; padding: 0; }
</style>""")
# the bar's height for what sits under it (the scripts, the dialogue, a room fitted in the view)
P.one("  const top = 10, W = isoCanvas.clientWidth - side, H = isoCanvas.clientHeight - top - 14;",
      "  const top = 10 + (document.getElementById('toolbar').offsetHeight || 0), W = isoCanvas.clientWidth - side, H = isoCanvas.clientHeight - top - 14;   // (under the see-through top bar)")
i = P.s.rindex("</script>")
P.s = P.s[:i] + """
// the see-through top bar's height, for what sits under it (the scripts, the dialogue)
new ResizeObserver(() => { opt('view').style.setProperty('--tbh', (opt('toolbar').offsetHeight + 4) + 'px'); }).observe(opt('toolbar'));
""" + P.s[i:]; P.n += 1
P.save()
