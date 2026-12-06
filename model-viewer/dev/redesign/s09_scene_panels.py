# Step 9: the Actors, Zones and Scripts panels. Actors and zones get what the Objects panel has: a list of everyone (or
# every zone) of the place with a search, and under it what is picked, in sections. The scripts stay open beside the
# actor in hand (they used to send you back to the Look tool), close with their own button, and are as wide as you drag.
#   python s09_scene_panels.py [file]      (default next.html)
import sys, re; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, MV
P = Patch(sys.argv[1] if len(sys.argv) > 1 else 'next.html')
R = MV + 'dev/redesign/'
def ids(s): return sorted(re.findall(r'\bid="([^"]+)"', s))
def inp(src, i): m = re.search(r'<input\b[^<>]*\bid="%s"[^<>]*>' % i, src); assert m, i; return m.group(0)
def el(src, i):   # a whole element of src by its id (not an input)
    m = re.search(r'<([a-z0-9]+)\b[^<>]*\bid="' + re.escape(i) + r'"', src); assert m, i
    tag = m.group(1); a = m.start(); depth = 0
    for t in re.finditer(r'<(/?)' + tag + r'\b[^<>]*?(/?)>', src[a:]):
        depth += -1 if t.group(1) else (0 if t.group(2) else 1)
        if depth == 0: return src[a:a + t.end()]
    raise AssertionError(i)

# ---- Actors
ap = P.get('actorPanel'); I = lambda i: inp(ap, i); E = lambda i: el(ap, i)
tip = re.search(r'<div class="hint dock-tip">.*?</div>', ap, re.S).group(0)
new_ap = f'''<div id="actorPanel" hidden>
      <div class="pl-box">
        <input id="apFind" type="search" placeholder="Find an actor: its number, model or sprite…" autocomplete="off">
        <div id="apList" class="pl-list"></div>
        <div class="pl-foot"><span id="apCount"></span><span class="dock-tip">click picks · double-click goes there</span></div>
      </div>
      <div class="pl-insp">
        <h2 id="apTitle">Actors</h2>
        <div id="apInfo" class="hint"></div>
        <div id="apFields" class="grid4">
          <span>X</span>{I('apX')}<span>Y</span>{I('apY')}
          <span>Z</span>{I('apZ')}<span id="apTurnRow" style="display:contents"><span title="4096 = a full turn">Turn</span>{I('apBeta')}</span>
        </div>
        <div id="apMore">
          <div class="ip-sec" data-sec="apBody"><div class="ip-sec-h">Body</div>
            <div class="grid2">
              <span id="apModelRows" style="display:contents"><span>Model type</span>{I('apFile3d')}<span>Body slot</span>{I('apBody')}<span>Anim</span>{E('apAnim')}</span>
              <span id="apSpriteRow" style="display:contents"><span>Sprite</span>{I('apSprite')}</span>
            </div></div>
          <div class="ip-sec" data-sec="apFight"><div class="ip-sec-h">Life and fight</div>
            <div class="grid4"><span>Life</span>{I('apLife')}<span>Armour</span>{I('apArmour')}<span>Hit force</span>{I('apHit')}</div></div>
          <div class="ip-sec" data-sec="apMove"><div class="ip-sec-h">Movement</div>
            <div class="grid2"><span>Moves</span>{E('apMove')}<span title="How fast it turns">Speed</span>{I('apSpeed')}</div></div>
          <div class="ip-sec" data-sec="apFlags"><div class="ip-sec-h">Flags</div>
            <div class="grid2"><span title="All of its flags as one number (hex); the boxes below set the common ones">As a number</span>{I('apFlags')}</div>
            {E('apChecks')}</div>
        </div>
        <div id="apButtons" class="row ip-acts">{E('apDup')}{E('apDel')}{E('apClear')}{E('apScripts')}</div>
        <div class="row">{E('apUndo')}{E('apRedo')}</div>
        {tip}
      </div>
    </div>'''
old, new = ids(ap), ids(new_ap)
assert [k for k in set(old) if old.count(k) != new.count(k)] == [] and sorted(set(new) - set(old)) == ['apCount', 'apFind', 'apList'], (set(old) ^ set(new))
P.put('actorPanel', new_ap)

# ---- Zones
zp = P.get('zonePanel'); I = lambda i: inp(zp, i); E = lambda i: el(zp, i)
grid3 = re.search(r'<div class="grid3"[^>]*>.*?</div>', zp, re.S).group(0).replace(' style="margin-top:6px"', '')
raw = re.search(r'<details[^>]*>.*?</details>', zp, re.S).group(0).replace(' style="margin-top:6px"', '')
tip = re.findall(r'<div class="hint">(.*?)</div>', zp, re.S)[-1]
new_zp = f'''<div id="zonePanel" hidden>
      <div class="pl-box">
        <input id="zpFind" type="search" placeholder="Find a zone: its number, kind or words…" autocomplete="off">
        <div id="zpList" class="pl-list"></div>
        <div class="pl-foot"><span id="zpCount"></span><span class="dock-tip">click picks · double-click goes there</span></div>
      </div>
      <div class="row pl-new">{E('zpNew')}{E('zpNewType').replace(' style="flex:1; min-width:0"', '')}</div>
      <div class="pl-insp">
        <h2 id="zpTitle">Zones</h2>
        <div id="zpInfo" class="hint"></div>
        <div id="zpBody">
          <div class="ip-sec" data-sec="zpWhat"><div class="ip-sec-h">What it does</div>
            <div class="grid2"><span>Type</span>{E('zpType')}</div>
            <div id="zpNamed" class="grid2"></div>
            {raw}</div>
          <div class="ip-sec" data-sec="zpBox"><div class="ip-sec-h">Its box</div>
            {grid3}</div>
        </div>
        <div id="zpSelButtons" class="row ip-acts">{E('zpDup')}{E('zpDel')}</div>
        <div class="row">{E('zpUndo')}{E('zpRedo')}</div>
        <div class="hint dock-tip">{tip}</div>
      </div>
    </div>'''
old, new = ids(zp), ids(new_zp)
assert [k for k in set(old) if old.count(k) != new.count(k)] == [] and sorted(set(new) - set(old)) == ['zpCount', 'zpFind', 'zpList'], (set(old) ^ set(new))
P.put('zonePanel', new_zp)

# ---- Scripts: a grip to drag its width, a head with its own close button
sp = P.get('scriptPanel')
a = sp.index('<div class="row" style="gap:4px; flex-wrap:nowrap">'); b = sp.index('<div id="spInfo"')
head = sp[a:b].rstrip(); assert head.endswith('</div>')
head = '<div id="spGrip" title="Drag to make the scripts wider or narrower"></div>\n      <div id="spHead">' + head[len('<div class="row" style="gap:4px; flex-wrap:nowrap">'):-len('</div>')].replace(' style="flex:1; min-width:0"', '').replace(' style="display:flex"', '') + '  <button class="mini" id="spClose" title="Close the scripts (they stay with the actor you pick while they are open)">&#10005;</button>\n      </div>\n      '
P.put('scriptPanel', sp[:a] + head + sp[b:])

# ---- the page's side
P.one("""  const seen = new Set();
  const scenes = want === 'all' ? all : want === 'first' ? all.filter(sc => { const k = sc.cubeX + ',' + sc.cubeY; if (seen.has(k)) return false; seen.add(k); return true; })
    : all.filter(sc => String(sc.num) === want);""", """  const scenes = isleScenesShown(isle);""")
P.one("function addIslandActors(isle) {", """// the island's scenes in the picture: the first of each section, all of them, or the one chosen (View: Scenes)
function isleScenesShown(isle) {
  const all = islandScenes(isle.name), want = isle.sceneChoice || 'first', seen = new Set();
  return want === 'all' ? all : want === 'first' ? all.filter(sc => { const k = sc.cubeX + ',' + sc.cubeY; if (seen.has(k)) return false; seen.add(k); return true; })
    : all.filter(sc => String(sc.num) === want);
}
function addIslandActors(isle) {""")
P.one("  if (!show) return;\n  opt('apUndo').disabled", "  if (!show) return;\n  actorListSync();\n  opt('apUndo').disabled")
P.one("  if (!show) return;\n  opt('zpUndo').disabled", "  if (!show) return;\n  zoneListSync();\n  opt('zpUndo').disabled")
# the scripts stay open in the Actors tool, and follow the actor picked there
P.one("  if (t !== 'look' && scriptView.open) setScriptsOpen(false);", "  if (t !== 'look' && t !== 'actors' && scriptView.open) setScriptsOpen(false);")
P.one("  if ((t === 'place' || t === 'pick' || t === 'actors' || t === 'zones') && scriptView.open) setScriptsOpen(false);", "  if ((t === 'place' || t === 'pick' || t === 'zones') && scriptView.open) setScriptsOpen(false);")
P.one("function selectSceneThing(sel) { sceneEdit.sel = sel; updateActorPanel();", "function selectSceneThing(sel) { sceneEdit.sel = sel; if (scriptView.open && sel && sel.kind !== 'point' && actorToolActive()) { scriptView.scene = sel.sc; scriptView.actor = sel.kind === 'hero' ? 0 : sel.index; renderScripts(); } updateActorPanel();")
P.one("""opt('apScripts').addEventListener('click', () => { const sel = sceneEdit.sel; if (!sel || sel.kind === 'point') return; const sc = sel.sc, i = sel.kind === 'hero' ? 0 : sel.index;
  if (state.mode === 'room') setTool('inspect'); else setIsleTool('look'); showScripts(sc, i); });""",
"""opt('apScripts').addEventListener('click', () => { const sel = sceneEdit.sel; if (!sel || sel.kind === 'point') return; const sc = sel.sc, i = sel.kind === 'hero' ? 0 : sel.index;
  if (scriptView.open && scriptView.scene === sc && scriptView.actor === i) setScriptsOpen(false); else showScripts(sc, i);   // (beside the actor: the tool stays)
  actorListSync(); });""")
P.one("""  panel.hidden = !scriptView.open || !(state.mode === 'room' || state.mode === 'isle') || !state.scenes;
}""", """  panel.hidden = !scriptView.open || !(state.mode === 'room' || state.mode === 'isle') || !state.scenes;
  if (typeof apScriptsSync === 'function') apScriptsSync();
}""")
P.one("</style>", open(R + 'scene.css', encoding='utf-8').read() + "</style>")
i = P.s.rindex("</script>")
P.s = P.s[:i] + open(R + 'scene.js', encoding='utf-8').read() + P.s[i:]; P.n += 1
P.save()
