# Step 7: the World look panel regrouped. Its controls keep their ids (the page finds them as before); they are lifted out
# of the old tabs row by row and laid out again by what they change: Light, Shade, Sky, Colour, Lamps, Characters, Water,
# Ground, each in sections that fold. A search box finds a setting by name across every tab.
#   python s07_world.py [file]      (default next.html)
import sys, re; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch(sys.argv[1] if len(sys.argv) > 1 else 'next.html')
a0, b0 = P.span('lightPanel'); SRC = P.s[a0:b0]

# ---- a small reader of the panel's markup: the top-level children of a piece of HTML, quotes respected
VOID = {'input', 'br', 'img', 'hr'}
def tags(s):
    i = 0
    while True:
        i = s.find('<', i)
        if i < 0: return
        m = re.match(r'<(/?)([a-zA-Z][a-zA-Z0-9]*)', s[i:])
        if not m: i += 1; continue
        j = i + m.end(); q = None
        while j < len(s):
            c = s[j]
            if q: q = None if c == q else q
            elif c in '"\'': q = c
            elif c == '>': break
            j += 1
        yield i, j + 1, bool(m.group(1)), m.group(2).lower(), s[i:j + 1]
        i = j + 1
def children(inner):
    out = []; depth = 0; start = None
    for a, b, close, tag, text in tags(inner):
        if tag in VOID:
            if depth == 0: out.append(inner[a:b])
            continue
        if close:
            depth -= 1
            if depth == 0: out.append(inner[start:b])
        else:
            if depth == 0: start = a
            depth += 1
    assert depth == 0, 'unbalanced'
    return out
def inner_of(el):
    for s, e, close, tag, text in tags(el):   # (the opening tag may hold '>' inside quotes: the tag reader finds its end)
        return el[e:el.rindex('</')]
def open_tag(el):
    for s, e, close, tag, text in tags(el): return text
def is_container(el):
    t = open_tag(el)
    return ('lp-grid' in t) or ('display:contents' in t.replace(' ', '')) or ('class="lp-tab"' in t) or ('id="lpArt"' in t)

# every container (a tab, a grid, a display:contents wrapper) with its children, anywhere in the panel
CONT = []
def walk(el):
    tag = re.match(r'<([a-zA-Z0-9]+)', el).group(1).lower()
    if tag in VOID or '</' not in el: return
    ch = children(inner_of(el))
    if is_container(el): CONT.append((el, ch))
    for c in ch: walk(c)
for c in children(inner_of(SRC)): walk(c)

used = []
def has(el, key): return (f'id="{key}"' in el) or (f'data-art="{key}"' in el)
def find(key):
    """The deepest container with a direct child holding this id (or data-art name): (children, index)."""
    best = None
    for el, ch in CONT:
        for i, c in enumerate(ch):
            if has(c, key) and (best is None or len(c) < len(best[0][best[1]])): best = (ch, i)
    assert best, f'not found: {key}'
    return best
def R(key):      # a row: the label before it and the control holding the id
    ch, i = find(key); assert i > 0, key; used.append(ch[i - 1]); used.append(ch[i]); return ch[i - 1] + ch[i]
def A(key):      # a row named by its checkbox (data-art): the label and what follows it
    ch, i = find(key); used.append(ch[i]); used.append(ch[i + 1]); return ch[i] + ch[i + 1]
def L(key):      # a label that takes the whole width
    ch, i = find(key); used.append(ch[i]); return ch[i]
def W(key):      # the smallest display:contents wrapper holding the id, whole
    best = None
    for el, ch in CONT:
        if has(el, key) and 'display:contents' in open_tag(el).replace(' ', '') and (best is None or len(el) < len(best)): best = el
    assert best, key; used.append(best); return best
def T(key):      # a block of a tab (a direct child of the tab) holding the id
    for el, ch in CONT:
        if 'class="lp-tab"' in open_tag(el):
            for c in ch:
                if has(c, key): used.append(c); return c
    raise AssertionError(key)
def EL(key):     # the element with this id, whole
    m = re.search(r'<([a-z0-9]+)\b[^<>]*\bid="' + re.escape(key) + '"', SRC); assert m, key
    for el, ch in CONT:
        for c in ch:
            if c.startswith(m.group(0)): used.append(c); return c
    raise AssertionError(key)

def sec(sid, title, items, cls='', note=''):
    """A folding section: runs of rows go into a grid; blocks (tuples ('block', html)) stand on their own."""
    body = ''; run = ''
    for it in items:
        if isinstance(it, tuple):
            if run: body += f'<div class="lp-grid">{run}</div>'; run = ''
            body += it[1]
        else: run += it
    if run: body += f'<div class="lp-grid">{run}</div>'
    return f'''<details class="lp-sec{' ' + cls if cls else ''}" data-sec="{sid}" open><summary>{title}</summary><div class="lp-body">{body}</div></details>
'''
def blk(html): return ('block', html)

# ---- the Light tab's copy of the ground shade (the same sliders as the Shade tab's): kept for the page, not shown
see0 = R('lpIsleView'); see = '<span id="lpIsleViewRow" style="display:contents">' + see0 + '</span>'   # (its own wrapper: islands only, as the block it came from)
ground = EL('lpGroundShade').replace(see0, '').replace('class="lp-grid" id="lpGroundShade"', 'class="lp-grid gone" id="lpGroundShade"')
assert 'gone' in ground and 'lpIsleView' not in ground

TABS = []
TABS.append(('light', 'Light', '',
    sec('light.sun', 'Sun and ambient', [R('lpSun'), EL('lpSunCustom'), R('lpAmb'), EL('lpBakedRow'), R('lpMain')])
  + sec('light.shadow', 'Shadows', [blk(T('lpShadows')), blk(EL('lpShadowRows'))])
  + sec('light.room', "The room's own light", [EL('lpRoomFxRows'), EL('lpAORow')], 'room-only')
  + sec('light.picture', 'Picture', [see, blk(T('lpDither'))])
  + ground))
TABS.append(('shade', 'Shade', '',
    sec('shade.ground', 'On the ground', [R('lpGao'), R('lpGaoR'), R('lpRockAO'), R('lpTreeAO'), R('lpObjAO'), R('lpObjAOSize')])
  + sec('shade.obj', 'On objects', [R('lpSkyLt'), R('lpTopShine'), R('lpShape'), R('lpCGrad'), R('lpCGradH'), R('lpSelfAO')])
  + sec('shade.ssao', 'In the corners', [R('lpSSAO'), R('lpSSAOR')])))
TABS.append(('sky', 'Sky', '<span id="lpSkyRows" hidden></span>',
    sec('sky.time', 'Sky and time', [R('lpSky'), EL('lpCycleRows')])
  + sec('sky.mist', 'Mist', [R('lpMist'), R('lpLMist'), R('lpLMistH'), R('lpLMistGlow'), R('lpColLMist')])
  + sec('sky.rain', 'Rain and wet', [R('lpRain'), R('lpLightning'), R('lpWet'), R('lpWetDark'), R('lpWetShine'), R('lpPuddles'), R('lpBumps')])
  + sec('sky.moon', 'Moon and sunset', [R('lpMoon'), R('lpMoonCurve'), R('lpMoonMid'), A('moonNight'), R('lpDusk'), R('lpColDusk'), A('duskAuto')])))
TABS.append(('art', 'Colour', '',
    '<div id="lpArt">'
  + sec('art.bright', 'Brightness', [R('lpObjBright'), R('lpCharBright')])
  + sec('art.tints', 'Tints', [L('tints'), R('lpColLight'), R('lpColShade'), R('lpColSky'), R('lpColHorizon'), R('lpColLamp')], 'isle-only')
  + sec('art.orig', "The game's own shading", [L('orig'), R('lpOrigDark'), R('lpOrigLight')])
  + L('lpArtReset')
  + '</div>'))
lamps = next(el for el, ch in CONT if 'class="lp-tab"' in open_tag(el) and 'data-tab="lamps"' in open_tag(el))
used.append(lamps)
lamp_ch = children(inner_of(lamps)); assert 'lpLampRows' in lamp_ch[0] and 'lp-grid' in open_tag(lamp_ch[0])
TABS.append(('lamps', 'Lamps', '', sec('lamps.all', 'Every lamp', [blk(lamp_ch[0])]) + ''.join(lamp_ch[1:])))
TABS.append(('actors', 'Characters', '',
    sec('act.look', 'Their look', [R('lpRim'), R('lpRimWidth'), R('lpColRim'), R('lpCShade'), R('lpColCShade'), R('lpGloss'), R('lpGlossSize'), R('lpContact'), R('lpTopShineChar'), R('lpCGradChar'), R('lpCGradHChar'), R('lpActorWet')])
  + sec('act.lamps', 'Lamps on them', [R('lpLampChar'), R('lpLampGloss')], 'isle-only')
  + sec('act.motion', "Twinsen's motion", [R('lpMoStyle'), R('lpMoBlend'), R('lpMoMuscle'), R('lpCord'), R('lpMoHair')], 'isle-only')
  + sec('act.hero', "Twinsen's light", [W('lpHeroMode')], 'isle-only')))
TABS.append(('sea', 'Water', T('lpSeaPre'),
    sec('sea.water', 'Water', [R('lpSeaFx'), R('lpSeaWCol'), R('lpSeaWTint'), R('lpSeaBright'), R('lpSeaRefl'), R('lpSeaSun'), R('lpSeaSunStyle'), R('lpSeaScale'), R('lpSeaVary')])
  + sec('sea.shallow', 'Shallows', [R('lpSeaShStyle'), R('lpSeaShTint'), R('lpSeaShLight'), R('lpSeaShReach')])
  + sec('sea.foam', 'Foam and surf', [R('lpFoamDither'), R('lpFoamCol'), R('lpFoamTint'), R('lpSurfStyle'), R('lpSurfCol'), R('lpSurfTint')])
  + sec('sea.lagoon', 'Lagoon', [R('lpLagoon'), R('lpLagoonView'), R('lpLagoonFlow'), R('lpLagoonGlow'), R('lpLagoonBrush'), R('lpLagoonDepth'), R('lpLagoonVis'), R('lpLagoonCol'), R('lpLagoonSurf'), R('lpLagoonRim'), R('lpLagoonFish'), R('lpLagoonDiff'), R('lpLagoonCoral')])
  + sec('sea.shore', 'Shore', [R('lpWetLine'), R('lpWetLineH')])))
TABS.append(('grass', 'Ground', '',
    sec('gr.grass', 'Grass', [R('lpGrassOn'), R('lpGHue'), R('lpGSat'), R('lpGHueVar'), R('lpGrassDens'), R('lpGrassPatch'), R('lpGrassH'), R('lpGrassWind'), R('lpGrassSway'), R('lpGrassLC'), R('lpGrassAO'), blk(T('lpGrassInfo'))])
  + sec('gr.sand', 'Sand', [R('lpSandOn'), R('lpSandGrain'), R('lpSandGrainSize'), R('lpSandRipSize'), R('lpSandRipple'), R('lpSandPrint'), R('lpSandFade'), R('lpSandBanks'), R('lpSandAuto')])
  + sec('gr.dirt', 'Dirt', [R('lpDirtOn'), R('lpDirtAmt'), R('lpDirtSize'), R('lpDirtPeb'), R('lpDirtBanks'), R('lpDirtAuto')])))

head = ''.join(c for c in children(inner_of(SRC)) if any(k in c for k in ('id="lpSaveRow"', 'id="lpOffNote"')))
scope = next(c for c in children(inner_of(SRC)) if 'id="lpScopeKey"' in c)
new = '''<div id="lightPanel" hidden>
      ''' + head + '''
      <div id="lpFindRow"><input id="lpFind" type="search" placeholder="Find a setting…" autocomplete="off" title="Find a setting by its name, in every tab"></div>
      <div id="lpTabs">''' + ''.join(f'<button data-tab="{t}">{n}</button>' for t, n, _, _ in TABS) + '''</div>
      <div id="lpNone" class="hint" hidden>No setting by that name.</div>
      ''' + scope + '''
''' + ''.join(f'      <div class="lp-tab" data-tab="{t}" data-name="{n}">{pre}\n{body}      </div>\n' for t, n, pre, body in TABS) + '''    </div>'''

# ---- nothing lost, nothing twice: every id and every named checkbox of the old panel is in the new one exactly once
def keys(s): return sorted(re.findall(r'\bid="([^"]+)"', s) + ['art:' + x for x in re.findall(r'data-art="([^"]+)"', s)] + ['sea:' + x for x in re.findall(r'data-sea="([^"]+)"', s)])
old_k, new_k = keys(SRC), keys(new)
missing = [k for k in set(old_k) if old_k.count(k) != new_k.count(k)]; extra = [k for k in set(new_k) if k not in old_k]
assert not missing, ('lost or doubled', missing)
assert sorted(extra) == ['lpFind', 'lpFindRow', 'lpIsleViewRow', 'lpNone'], extra
P.s = P.s[:a0] + new + P.s[b0:]; P.n += 1

# ---- the page's side: the new tab, the search box not counted as a change to the look
P.one("const m = state.mode, ok = { light: true, art: true, sky: m === 'isle', lamps: m === 'isle' || m === 'room', sea: m === 'isle', grass: m === 'isle', actors: true };",
      "const m = state.mode, ok = { light: true, art: true, shade: m === 'isle', sky: m === 'isle', lamps: m === 'isle' || m === 'room', sea: m === 'isle', grass: m === 'isle', actors: true };")
P.one("document.querySelectorAll('#lightPanel .lp-tab').forEach(x => { x.hidden = x.dataset.tab !== t; });",
      "document.querySelectorAll('#lightPanel .lp-tab').forEach(x => { x.hidden = lpFind.q ? !ok[x.dataset.tab] : x.dataset.tab !== t; });   // (finding a setting: every tab that applies here)")
P.one("if (opt('lpGroundShade')) opt('lpGroundShade').hidden = m !== 'isle';", "if (opt('lpGroundShade')) opt('lpGroundShade').hidden = opt('lpIsleViewRow').hidden = m !== 'isle';")
P.one("var lpTabWant = 'light';", "var lpTabWant = 'light';\nconst lpFind = { q: '' };   // the World look's search (see The shell)")
P.one("if (e.target.closest('#lpTabs, #lpSaveRow')) return; if (!worldUi.dirty)", "if (e.target.closest('#lpTabs, #lpSaveRow, #lpFindRow')) return; if (!worldUi.dirty)")
P.save()
