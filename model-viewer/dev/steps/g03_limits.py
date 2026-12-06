import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, SRC
# the new piece goes after find.js
order = open(SRC + 'order.txt', encoding='utf-8', newline='').read()
if 'js/limits.js' not in order:
    nl = '\r\n' if '\r\n' in order else '\n'
    assert ('js/find.js' + nl) in order
    order = order.replace('js/find.js' + nl, 'js/find.js' + nl + 'js/limits.js' + nl, 1)
    open(SRC + 'order.txt', 'w', encoding='utf-8', newline='').write(order)
P = Patch()

# scenes: export refuses a scene past the game's limits
P.one("""    if (data.length > 32767) throw new Error(`scene ${n} would be ${data.length} bytes; its patch offsets are 16-bit, so 32767 is the most`);""",
      """    { const why = sceneOverLimits(sc, data); if (why) throw new Error(`scene ${n}: ${why}`); }""")
# islands: export refuses an island with a section past 200 objects
P.one("""function buildEditedIle(isle) {
  const P = isle.parsed, E = isle.ile, replace = new Map(), touched = [], warn = [];""",
      """function buildEditedIle(isle) {
  { const over = isleLimits(isle); if (over.length) throw new Error(over.map(p => p.what).join('; ')); }
  const P = isle.parsed, E = isle.ile, replace = new Map(), touched = [], warn = [];""")
P.one("""  updateIsleUi(); status(`${label[0].toUpperCase()}${label.slice(1)}`);
}""", """  updateIsleUi(); const over = overDecorsNote(touch.keys()); status(`${label[0].toUpperCase()}${label.slice(1)}${over}`, !!over);
}""")
P.one("""  if (sec.decors.length > 160) status(`Section ${sec.cx},${sec.cz} now has ${sec.decors.length} objects; the most in the shipped game is 160, so very old setups with little memory may struggle.`);
""", "")

# actors: actor 1 stays; at most 99 besides Twinsen
P.one("""  if (sel.kind === 'actor') { if (sceneChange(sel.sc, `deleted actor ${sel.index}`, () => removeActorFrom(sel.sc, sel.index))) selectSceneThing(null); }""",
      """  if (sel.kind === 'actor' && sel.index === 1) { status("Actor 1 stays: it is the Meca-Penguin's place in every scene, and the game takes it over when Twinsen uses the penguin.", true); return; }
  if (sel.kind === 'actor') { if (sceneChange(sel.sc, `deleted actor ${sel.index}`, () => removeActorFrom(sel.sc, sel.index))) selectSceneThing(null); }""")
P.one("""  let c = null; if (sceneChange(sel.sc, `duplicated actor ${sel.index}`, () => { c = duplicateActorIn(sel.sc, sel.index);""",
      """  let c = null; if (sceneChange(sel.sc, `duplicated actor ${sel.index}`, () => { if (sel.sc.actors.length >= GAME_MAX.actors) return `the scene has ${sel.sc.actors.length} actors besides Twinsen, the most the game holds`; c = duplicateActorIn(sel.sc, sel.index);""")

# zones: at most 255
P.one("""  if (sceneChange(sc, `added a ${ZONE_TYPES[type]} zone`, () => {
    const info = [0, 0, 0, 0, 0, 0, 0, 0];""", """  if (sceneChange(sc, `added a ${ZONE_TYPES[type]} zone`, () => {
    if (sc.zones.length >= GAME_MAX.zones) return `the scene has ${sc.zones.length} zones, the most the game holds`;
    const info = [0, 0, 0, 0, 0, 0, 0, 0];""")
P.one("""  if (sceneChange(sel.sc, `duplicated zone ${sel.index}`, () => { const z = selZone(),""",
      """  if (sceneChange(sel.sc, `duplicated zone ${sel.index}`, () => { if (sel.sc.zones.length >= GAME_MAX.zones) return `the scene has ${sel.sc.zones.length} zones, the most the game holds`; const z = selZone(),""")

# Find in the game: "Past the game's limits"
P.one("""['sample', 'Sound sample'], ['op', 'Instruction name']];""", """['sample', 'Sound sample'], ['op', 'Instruction name'], ['limits', "Past the game's limits"]];""")
P.one("""  const out = [], n = Number(q), isNum = q !== '' && Number.isInteger(n), word = String(q).toLowerCase();""",
      """  if (kind === 'limits') return gameLimitList();
  const out = [], n = Number(q), isNum = q !== '' && Number.isInteger(n), word = String(q).toLowerCase();""")
P.one("""  if (!q) { box.innerHTML = ''; return; }""", """  opt('fdQuery').disabled = kind === 'limits';
  if (!q && kind !== 'limits') { box.innerHTML = ''; return; }""")
P.one("""    : `<div class="muted">${kind === 'words' && !state.text ?""", """    : kind === 'limits' ? `<div class="muted">Nothing is past what the game holds.</div>` : `<div class="muted">${kind === 'words' && !state.text ?""")
P.one("""  if (r.dial) { openDialogue(r.dial.file, r.dial.num); return; }""", """  if (r.go) { r.go(); return; }
  if (r.dial) { openDialogue(r.dial.file, r.dial.num); return; }""")
P.save()
