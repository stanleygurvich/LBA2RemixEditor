# Step 11: the right-click menus, one look for all of them (see menus.js), each saying what fits where you clicked and
# what tool is in hand. Actions keep their names, so what each one does is as before; the mouse is as before (a menu only
# for a right-click that does not move; right-drag turns the view).
#   python s11_menus.py [file]      (default next.html)
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, MV
P = Patch(sys.argv[1] if len(sys.argv) > 1 else 'next.html')
R = MV + 'dev/redesign/'

def fn_span(name):
    i = P.s.index('function ' + name + '('); assert P.s.count('function ' + name + '(') == 1, name
    j = P.s.index('{', i); d = 0; k = j
    while True:
        c = P.s[k]
        if c == '{': d += 1
        elif c == '}':
            d -= 1
            if d == 0: break
        k += 1
    return i, k + 1
def replace_fn(name, new):
    a, b = fn_span(name); assert P.s[b] == '\n', (name, P.s[b:b + 30]); P.s = P.s[:a] + new.strip('\n') + P.s[b:]; P.n += 1

# the old menu maker goes (menus.js has the new one)
a, b = fn_span('ctxShow'); P.s = P.s[:a] + '// (ctxShow: see the right-click menus at the end of the page)' + P.s[b:]; P.n += 1

EMIT_SUB = "Object.entries(EMITTER_KINDS).map(([k, K]) => CM('emitadd:' + k, K.name, { icon: K.icon, tip: `A field of ${K.name.toLowerCase()} here (its settings open)` }))"

replace_fn('ctxEmitterOpen', r'''
function ctxEmitterOpen(x, y, id) {
  const E = emitterById(id); if (!E) return; const K = EMITTER_KINDS[E.kind];
  ctxm.hit = { emitterHit: id };
  ctxShow(x, y, { title: `${K.icon} ${K.name}`, sub: `emitter · ${Math.round(E.count)} · ${Math.round(E.r * 2)} across`, groups: [
    [CM('emitedit', 'Settings', { icon: '✎', tip: 'Its settings, in the panel' }), CM('emitmove', 'Move…', { icon: '✥', tip: 'Then click where it goes' }), CM('emitdup', 'Duplicate', { icon: '❐' })],
    [CM('emitdel', 'Delete', { icon: '✕', danger: true })]] });
}''')

replace_fn('ctxSeaOpen', r'''
function ctxSeaOpen(x, y, cx, cz, sp) {
  ctxm.hit = { sea: { cx, cz }, ground: sp ? { x: sp.x, y: Y_SEA, z: sp.z } : null };
  ctxShow(x, y, { title: 'Open water', sub: `section ${cx},${cz} of the island's map`, groups: [
    [CM('newsec', 'New section here', { icon: '◭', tip: 'A new section of ground for the island here: open water to start, and the land brush on to paint its land (wheel: size, Alt: back to water, Esc: done)' })],
    sp ? ctxPasteItems(true) : null] });
}
// pasting ground: the copied ground and your stamps (as items; inline: no family around them)
function ctxPasteItems(inline) {
  const clip = GCLIP.cur, stamps = stampsLoad(); if (!clip && !stamps.length) return null;
  const items = [clip ? CM('sc:paste', 'Paste here', { icon: '⎘', key: 'Ctrl+V', tip: `Put the copied ground down here (${clip.pts.length} points)` }) : null, clip ? CM('sc:pasteR', 'Paste turned ↻', { icon: '⟳', tip: 'Paste it here a quarter turned' }) : null,
    clip ? CM('sc:pastefollow', 'Carry it with the pointer…', { icon: '✥', tip: 'Carry it under the pointer, click to put it down (R turns it)' }) : null,
    ...stamps.slice(0, 8).map((st, i) => CM('sc:stamp:' + i, st.name, { icon: '▤', tip: `Paste the stamp "${st.name}" here (${st.clip.sq.length} squares)` })),
    stamps.length ? CM('sc:stamps', 'All stamps…', { icon: '★' }) : null].filter(Boolean);
  return inline ? items : [{ label: 'Paste', icon: '⎘', sub: items }];
}''')

replace_fn('ctxGroundOpen', r'''
function ctxGroundOpen(x, y, pt) {
  const s = heroSpotOf(state.isleShown);
  ctxm.hit = { ground: { x: pt.x, y: pt.y, z: pt.z } };
  if (isleEdit.tool === 'sculpt' || isleEdit.tool === 'paint') { ctxSculptOpen(x, y, pt, s); return; }
  ctxShow(x, y, { title: 'Ground', sub: `${Math.round(pt.x)}, ${Math.round(pt.z)} · height ${Math.round(pt.y)}`, groups: [
    [CM('hero', s ? 'Move Twinsen here' : 'Twinsen here', { icon: '☺', tip: 'Put Twinsen here, facing away from you: Play starts from here' }), CM('heroplay', 'Play from here', { icon: '▶', tip: 'Put him here and play' })],
    [{ label: 'Add an emitter', icon: '✦', sub: ''' + EMIT_SUB + ''' }]] });
}''')

replace_fn('ctxSculptOpen', r'''
function ctxSculptOpen(x, y, pt, s) {
  const P = state.isleShown.parsed, gx = Math.floor(pt.x / SQUARE), gz = Math.floor(pt.z / SQUARE), sec = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64));
  const kind = sqClass(P, gx, gz), has = AREA.on && AREA.sel.size > 0, h = Math.round(pt.y), painting = isleEdit.tool === 'paint';
  const KN = { grass: 'grass', rock: 'rock', sand: 'sand', dirt: 'dirt', mixed: 'two looks', other: 'ground' };
  const kinds = [['auto', 'Auto', '◩'], ['grass', 'Grass', '▦'], ['dirt', 'Dirt', '▦'], ['sand', 'Sand', '▦'], ['rock', 'Rock', '▦']].map(([k, t, ic]) => CM('sc:paint:' + k, t, { icon: ic, tip: has ? `Paint the selection ${t.toLowerCase()} (edges as the game's)` : `Paint this square ${t.toLowerCase()}` }));
  const paint = painting ? [has ? 'Paint the selection' : 'Paint this square', ...kinds] : [{ label: has ? 'Paint the selection' : 'Paint this square', icon: '◩', sub: kinds }];
  const shape = has ? [CM('sc:raise', 'Raise', { icon: '▲', tip: 'The selection a step up (Strength: the step)' }), CM('sc:lower', 'Lower', { icon: '▼', tip: 'The selection a step down' }), CM('sc:flatten', 'Level', { icon: '▬', tip: 'The selection to its average height' }),
      CM('sc:levelto', `Level to ${h}`, { icon: '⊥', tip: 'The selection to the height you clicked' }), CM('sc:smooth', 'Smooth', { icon: '≈', tip: 'Soften its bumps and steps' }), CM('sc:water', 'Dig to water', { icon: '≋' })]
    : [CM('sc:levelhere', `Level brush to ${h}`, { icon: '▬', tip: 'The Level brush, set to this height: paint to level ground to it' }), CM('sc:tool:smooth', 'Smooth brush', { icon: '≈' }), CM('sc:tool:ramp', 'Ramp from here…', { icon: '⟋', tip: 'The Ramp tool: drag from here to where it goes' }), CM('sc:tool:water', 'Dig to water', { icon: '≋' })];
  const select = has ? [CM('sc:grow', 'Grow', { icon: '+', key: '+', tip: 'A square more all round' }), CM('sc:shrink', 'Shrink', { icon: '−', key: '−', tip: 'A square less all round' }), CM('sc:copy', 'Copy', { icon: '⧉', key: 'Ctrl+C' }), CM('sc:store', 'Store as a stamp', { icon: '★', tip: 'Keep it, to paste any time' }), ...(ctxPasteItems(false) || [])]
    : [CM('sc:selhere', 'Select here', { icon: '◌', tip: `A brush ${isleEdit.sculpt.radius} squares across (Shift adds)` }), CM('sc:wand', 'Select the landmass', { icon: '✦', tip: 'The whole landmass (or stretch of water) here' }), CM('sc:selsq', 'Select this square', { icon: '▫' }), ...(ctxPasteItems(false) || [])];
  const groups = painting ? [paint, select, shape] : has ? [shape, paint, select] : [shape, select, paint];
  ctxShow(x, y, { title: has ? `Ground · ${AREA.tris.size} triangles selected` : 'Ground', sub: `${KN[kind] || 'water'} · height ${h}${sec ? ` · section ${sec.cx},${sec.cz}${sec.added ? ' (yours)' : ''}` : ''}`, groups: [
    ...groups,
    has ? [CM('sc:clear', 'Clear the selection', { icon: '✕', key: 'Esc' })] : null,
    [CM('hero', s ? 'Move Twinsen here' : 'Twinsen here', { icon: '☺' }), CM('heroplay', 'Play from here', { icon: '▶' }), { label: 'Add an emitter', icon: '✦', sub: ''' + EMIT_SUB + ''' }]] });
}''')

replace_fn('ctxHeroSpotOpen', r'''
function ctxHeroSpotOpen(x, y) {
  ctxm.hit = { heroSpotHit: true };
  ctxShow(x, y, { title: 'Twinsen', sub: 'Play starts here', groups: [
    [CM('heroplay', 'Play from here', { icon: '▶', tip: 'Play, starting where he stands' })],
    [CM('heroturn', 'Turn him ↻', { icon: '⟳', tip: 'An eighth of a turn' }), CM('heroface', 'Face away from me', { icon: '⇡' })],
    [CM('herodel', 'Take him away', { icon: '✕', danger: true, tip: 'Play starts from where you look again' })]] });
}''')

replace_fn('ctxActorOpen', r'''
function ctxActorOpen(x, y, g) {
  const isle = state.isleShown, key = actorKey(isle, g), a = g.userData.actor, sc = g.userData.scene, rec = lampCfg.inst.get(tk({ key })) || {}, has = !!rec.beacons, isLight = !!thingLight(isle, { key, g, actor: true });
  ctxm.hit = { actorHit: { key, g, actor: true, sc, index: a.index, hero: !!a.hero } };
  ctxShow(x, y, { title: a.hero ? "Twinsen's start" : `Actor ${a.index}`, sub: sc ? `scene ${sc.num}` : '', groups: [
    [CM('apick', 'Pick it', { icon: '⌖', tip: 'Its place, body and moves in the Actors panel' }), sc && state.scenes ? CM('ascripts', 'Read its scripts', { icon: '☰', tip: 'Its Life and Track scripts beside the Actors panel' }) : null],
    [CM('alight', isLight ? 'Light settings' : 'Make it a light', { icon: '✺', tip: isLight ? 'Its light, in the panel' : 'This actor gives light from now on' }), CM('beacons', 'Beacons', { on: has, tip: has ? 'Take its blinking beacon lights off' : 'Put blinking beacon lights on it' })]] });
}''')

P.one("""function actorMenuAct(a, h) {
  if (a === 'beacons') { toggleBeacons(h); return; }
  if (a === 'apick' && h.sc) { if (typeof selectSceneThing === 'function') selectSceneThing({ kind: 'actor', sc: h.sc, index: h.index }); return; }""",
"""function actorMenuAct(a, h) {
  if (a === 'beacons') { toggleBeacons(h); return; }
  if ((a === 'apick' || a === 'ascripts') && h.sc) {   // the Actors tool, it picked there (and its scripts beside it)
    const sel = h.hero ? { kind: 'hero', sc: h.sc } : { kind: 'actor', sc: h.sc, index: h.index };
    if (state.mode === 'isle' && isleEdit.tool !== 'actors') setIsleTool('actors'); selectSceneThing(sel); dockShow();
    if (a === 'ascripts') showScripts(h.sc, h.hero ? 0 : h.index);
    return;
  }""")
P.one("""  if (a === 'alight' || a === 'alights') {   // its light in Edit lights (made one first when asked)
    if (isleEdit.tool !== 'lights') setIsleTool('lights');""", """  if (a === 'alight' || a === 'alights') {   // its light in Edit lights (made one first when asked)
    if (isleEdit.tool !== 'lights') setIsleTool('lights'); dockShow();""")

replace_fn('ctxKitOpen', r'''
function ctxKitOpen(x, y, k) {
  const kit = kitById(k.pl.kit), p = k.part, nm = p ? (p.name || (p.from >= 0 ? `model ${p.from}` : `part ${p.id}`)) : '';
  ctxm.hit = { kitHit: k };
  ctxShow(x, y, { title: kit ? kit.name : 'Kitbash', sub: p ? `kitbash · ${nm}` : 'kitbash', groups: [
    [CM('kopen', 'Open the kitbash', { icon: '❖', key: 'Enter', tip: 'Move, turn, add and remove its parts' }), p ? CM('kedit', 'Edit this part…', { icon: '✎', tip: "The kit's own copy of its model" }) : null,
      p ? CM('klight', p.emits && p.emits.length ? 'Its glow…' : 'Make this part glow', { icon: '✺', tip: 'The part glows and lights the place' }) : null],
    [CM('kground', 'On the ground', { icon: '⤓', key: 'G' })],
    [CM('kdel', 'Take it off the island', { icon: '✕', key: 'Del', danger: true, tip: 'It stays in the Library' })]] });
}''')
P.one("""function kitMenuAct(a, k) {
  if (a === 'kedit') { kitEditPartAt(k); return; }""", """function kitMenuAct(a, k) {
  if (a === 'kedit' || a === 'klight' || a === 'kopen') dockShow();
  if (a === 'kedit') { kitEditPartAt(k); return; }""")

replace_fn('ctxOpen', r'''
function ctxOpen(x, y, g, hit) {
  const isle = state.isleShown, d = g.userData.decor, sec = g.userData.section, key = decorKey(isle, sec, d);
  const cp = clickedPart({ key, g }, hit), col = cp ? cp.col : null, copies = isle.parsed.sections.reduce((n, s) => n + s.decors.filter(q => q.body === d.body).length, 0);
  const un = uniqObjs.has(key), W = un ? ' (this one)' : copies > 1 ? ' (every copy)' : '', mk = objLook.get(recKey(isle, sec, d)), isGlass = mk && mk.part === col && mk.glass > 0, isSee = mk && mk.part === col && !(mk.glass > 0);
  ctxm.hit = { g, d, sec, key, hit, cp };
  const rec = lampCfg.inst.get(tk({ key, rk: recKey(isle, sec, d) })) || {}, isLight = !!decorLight(isle, sec, d), beacons = !!rec.beacons;
  const look = col !== null ? [CM('glass', 'Glass', { on: isGlass, tip: (isGlass ? `Make colour ${col} solid again` : `Make colour ${col} glass`) + W }), CM('see', 'See-through', { on: isSee, tip: `Colour ${col} see-through${W}` }),
      CM('mcopy', 'Copy its look', { icon: '⧉', tip: 'Copy its material' }), matClip ? CM('mpaste', 'Paste the look', { icon: '⎘', tip: `Paste the material on colour ${col}${W}` }) : null] : [CM('mcopy', 'Copy its look', { icon: '⧉', tip: 'Copy its material' })];
  ctxShow(x, y, { title: `Model ${d.body}`, sub: [copies > 1 ? `${copies} copies` : '', un ? 'unique' : '', col !== null ? `colour ${col}` : ''].filter(Boolean).join(' · '), groups: [
    [CM('edit', 'Edit the model', { icon: '✎', tip: 'Move, turn and scale its pieces' }), CM('swap', 'Change model…', { icon: '⇄' }), CM('dup', 'Duplicate', { icon: '❐', key: 'Ctrl+D' }), CM('ground', 'On the ground', { icon: '⤓', key: 'G' })],
    [CM('light', isLight ? 'Light settings' : 'Make it a light', { icon: '✺', tip: isLight ? 'Its light, in the panel' : 'This model gives light from now on' }), CM('glow', 'Glow this face', { icon: '▣', tip: 'The face you clicked glows (a window, a sign)' }),
      CM('beacons', 'Beacons', { on: beacons, tip: beacons ? 'Take its blinking beacon lights off' : 'Put blinking beacon lights on it' }), { label: col !== null ? `Look of colour ${col}` : 'Look', icon: '◐', sub: look }],
    [{ label: 'Copy to', icon: '⧉', sub: [CM('tray', "The builder's tray", { tip: 'To build with in kits' }), CM('kit', 'A kitbash', { tip: 'A copy into the kitbash: click where it goes' })] },
      un ? { label: 'Unique', icon: '◈', sub: [CM('useall', 'Its light and look on every copy'), CM('share', 'Share with its copies again')] } : copies > 1 ? CM('unique', 'Make this one unique', { icon: '◈', tip: 'It keeps its light, glows and look, and from then on changes on its own' }) : null,
      CM('hero', 'Twinsen here (on it)', { icon: '☺' })],
    [CM('hide', 'Hide while I work', { icon: '◌', tip: 'The eye in the list shows it again' }), CM('del', 'Delete', { icon: '✕', key: 'Del', danger: true })]] });
}''')
P.one("""  lightEdit.focus = 'object'; selectDecor(c.d);""", """  lightEdit.focus = 'object'; selectDecor(c.d);
  if (['light', 'swap', 'edit', 'unique', 'share', 'useall'].includes(a)) dockShow();""")

replace_fn('ctxEditOpen', r'''
function ctxEditOpen(x, y, pi) {
  const key = editKeyOf(pi, false); setPicked([key]);
  const lay = objEdit.layer, lbl = lay ? lay.label : 'this piece';
  ctxm.hit = { edit: true };
  ctxShow(x, y, { title: lbl, sub: `of ${objEdit.src.title.toLowerCase()}`, groups: [
    ['Make it', CM('e-glass', 'Glass', { icon: '◇' }), CM('e-see', 'See-through', { icon: '◌' }), CM('e-glow', 'Glow', { icon: '✺' }), CM('e-solid', 'Solid again', { icon: '■' })],
    [CM('e-copy', 'Copy material', { icon: '⧉' }), matClip ? CM('e-paste', `Paste material (${matWord(matClip)})`, { icon: '⎘' }) : null, CM('e-tray', 'Copy to builder', { icon: '⇲' }), CM('e-light', 'Lights of this object…', { icon: '✺' })],
    [CM('e-del', 'Delete this piece', { icon: '✕', key: 'Del', danger: true })],
    [CM('e-done', 'Done editing', { icon: '✓', key: 'Esc' })]] });
}''')

# rooms: the same look from their list
P.one("""  const m = opt('ctxMenu');
  m.innerHTML = items.map(([a, tx]) => a === '-' ? '<hr>' : a === 'h' ? `<div class="cm-h">${esc(tx)}</div>` : `<button data-a="${a}">${esc(tx)}</button>`).join('');
  m.hidden = false; const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.min(e.clientX, window.innerWidth - w - 6) + 'px'; m.style.top = Math.min(e.clientY, window.innerHeight - h - 6) + 'px';
}""", """  { const sp = ctxFromList(items); if (!sp.title) sp.title = 'The room'; ctxShow(e.clientX, e.clientY, sp); }
}""")

P.one("</style>", open(R + 'menus.css', encoding='utf-8').read() + "</style>")
i = P.s.rindex("</script>")
P.s = P.s[:i] + open(R + 'menus.js', encoding='utf-8').read() + P.s[i:]; P.n += 1
P.save()
