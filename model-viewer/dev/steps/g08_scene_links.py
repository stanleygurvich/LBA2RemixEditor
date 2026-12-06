import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()

# going to a scene, wherever it is: its room, or its island with the view on it
P.after("""function openScenePlace(sc) {
  const room = roomOfScene(sc.num);
  if (room >= 0 && state.bkg) { if (state.mode !== 'room' || state.roomShown !== room) showRoom(room); isoView.sceneNum = sc.num; opt('sceneSel').value = sc.num; drawRoom(false); return true; }
  const isle = [...state.isles.values()].find(x => x.ile && ISLE_INDEX[x.name.toLowerCase()] === sc.island);
  if (isle) { if (state.isleShown !== isle) selectIsland(isle.name); if (state.isleShown === isle) { isle.sceneChoice = String(sc.num); redoIslandActors(); return true; } }
  return false;
}""", """
// scene n where it is: its room, or its island with that scene's actors shown and the view on Twinsen's start there
function goToScene(n) {
  const sc = state.scenes && state.scenes[n]; if (!sc) { status(`Scene ${n} is not in this SCENE.HQR.`, true); return false; }
  const p = scenePlace(n), room = roomOfScene(n), label = `Scene ${n}${p ? ` (${p})` : ''}`;
  if (!openScenePlace(sc)) { status(`${label} is ${room >= 0 ? 'indoors: open LBA_BKG.HQR' : `on ${islandName(sc.island)}: open its .ILE and .OBL`} to see it.`); return false; }
  if (state.mode === 'isle') goTo(sc.cubeX * SECTION + sc.hero.x, sc.hero.y, sc.cubeY * SECTION + sc.hero.z);
  status(`${label} · ${room >= 0 ? `room ${room}` : `${islandName(sc.island)}, section ${sc.cubeX},${sc.cubeY}`}`);
  return true;
}""")
P.one("""  else if (d.scene !== undefined) {
    const n = +d.scene, sc2 = state.scenes && state.scenes[n], room = roomOfScene(n);
    if (sc2 && room >= 0) { showRoom(room); isoView.sceneNum = n; opt('sceneSel').value = n; drawRoom(false); showScripts(sc2, 0); }
    else status(sc2 ? `Scene ${n} is outdoors, on island ${sc2.island} section ${sc2.cubeX},${sc2.cubeY}.` : `Scene ${n} is not in this SCENE.HQR.`);
  }""", """  else if (d.scene !== undefined) { const n = +d.scene; if (goToScene(n)) showScripts(state.scenes[n], 0); }""")

# scene changes: what the arrival fields do (GereZoneChangeCube), and where the zone leads
P.one("""  0: [['Goes to scene', 'num'], ['Arrives at X', 0], ['Arrives at Y', 1], ['Arrives at Z', 2], ['Turn (quarters)', 3], ['Switch number', 4, 'num', 'SET_CHANGE_CUBE finds it by this'],
      ['Only against a wall', 5, 'bit'], ['Keep exact position', 6, 'bit'], ['On at start', 7, 'bit']],""",
      """  0: [['Goes to scene', 'num'], ['Arrives at X', 0, null, ARRIVE_TIP], ['Arrives at Y', 1, null, 'His height there: this plus how high above the zone\\'s floor he was'], ['Arrives at Z', 2, null, ARRIVE_TIP],
      ['Turn (quarters)', 3, null, 'His place in the zone and his facing are turned by this many quarter turns on the way'], ['Switch number', 4, 'num', 'SET_CHANGE_CUBE finds it by this'],
      ['Only against a wall', 5, 'bit', 'Outdoors: it takes him only once he walks into the wall (a door) in front of him'], ['Keep exact position', 6, 'bit', 'He is not nudged to a free spot when he lands'], ['On at start', 7, 'bit']],""")
P.before("""const ZONE_FIELDS = {""", """const ARRIVE_TIP = 'Where he lands in the other scene: this plus how far into the zone he was from its low corner (turned by the quarter turns). Outdoors, Z 31744 / 512 or X 31744 / 512 mark an edge: he lands on that edge of the next section, carried over along it';
const EDGE_OF = z => z.type !== 0 ? null : z.info[2] === 31744 ? 'north' : z.info[2] === 512 ? 'south' : z.info[0] === 31744 ? 'west' : z.info[0] === 512 ? 'east' : null;
""")
P.one("""  opt('zpInfo').innerHTML = `${esc(ZONE_TYPES[z.type] || `type ${z.type}`)}${uses.length ? ` · named by ${uses.length} script place${uses.length > 1 ? 's' : ''}` : ''}${txt !== null && txt !== undefined ? `<br><span style="color:#a6dba9; font-style:italic">“${esc(txt)}”</span>` : ''}`;""",
      """  const edge = EDGE_OF(z), to = z.type === 0 ? `<br>Leads to <a class="ref" data-go-scene="${z.num}" title="Go there">scene ${z.num}${scenePlace(z.num) ? ` · ${esc(scenePlace(z.num))}` : ''}</a>${edge ? ` (the ${edge} edge: he walks on into the next section)` : ''}` : '';
  opt('zpInfo').innerHTML = `${esc(ZONE_TYPES[z.type] || `type ${z.type}`)}${uses.length ? ` · named by ${uses.length} script place${uses.length > 1 ? 's' : ''}` : ''}${to}${txt !== null && txt !== undefined ? `<br><span style="color:#a6dba9; font-style:italic">“${esc(txt)}”</span>` : ''}`;""")

# the scene new zones go into: the one picked, the room's, or on an island the one whose section the view is on
P.one("""function newZone() {
  let sc = zoneEdit.sel ? zoneEdit.sel.sc : state.mode === 'room' ? isoView.scene : (state.isleShown && (state.isleShown.shownScenes || [])[0]);
  if (!sc) { status('Open a scene first.', true); return; }
  const type = +opt('zpNewType').value, same = sc.zones.filter(z => z.type === type), num = same.length ? Math.max(...same.map(z => z.num)) + 1 : (type === 0 ? sc.num : 0);
  let cx = sc.hero.x, cy = sc.hero.y, cz = sc.hero.z;
  if (state.mode === 'isle') { const t = controls.target; cx = Math.round(t.x - sc.cubeX * SECTION); cz = Math.round(t.z - sc.cubeY * SECTION); const g = groundHeight(state.isleShown.parsed, t.x, t.z); cy = Math.round(g ?? t.y); }""",
      """function zoneSceneHere() {
  if (zoneEdit.sel) return zoneEdit.sel.sc;
  if (state.mode === 'room') return isoView.scene || null;
  const list = (state.isleShown && state.isleShown.shownScenes) || [], t = controls.target, cx = Math.floor(t.x / SECTION), cz = Math.floor(t.z / SECTION);
  return list.find(s => s.mode === 1 && s.cubeX === cx && s.cubeY === cz) || list[0] || null;
}
// the outdoor scene of the section next to this one (dx, dz: -1, 0 or 1), on the same island
const neighbourScene = (sc, dx, dz) => (state.scenes || []).find(s => s && s !== sc && s.mode === 1 && s.island === sc.island && s.cubeX === sc.cubeX + dx && s.cubeY === sc.cubeY + dz) || null;
function newZone() {
  const sc = zoneSceneHere();
  if (!sc) { status('Open a scene first.', true); return; }
  let cx = sc.hero.x, cy = sc.hero.y, cz = sc.hero.z;
  if (state.mode === 'isle') { const t = controls.target; cx = Math.round(t.x - sc.cubeX * SECTION); cz = Math.round(t.z - sc.cubeY * SECTION); const g = groundHeight(state.isleShown.parsed, t.x, t.z); cy = Math.round(g ?? t.y); }
  // a scene change leads, outdoors, to the scene of the section beyond the nearest edge (else to this one, to be set)
  const toNext = () => { if (sc.mode !== 1) return sc.num; for (const [, dx, dz] of [[cz, 0, -1], [SECTION - cz, 0, 1], [cx, -1, 0], [SECTION - cx, 1, 0]].sort((a, b) => a[0] - b[0])) { const s = neighbourScene(sc, dx, dz); if (s) return s.num; } return sc.num; };
  const type = +opt('zpNewType').value, same = sc.zones.filter(z => z.type === type), num = type === 0 ? toNext() : same.length ? Math.max(...same.map(z => z.num)) + 1 : 0;""")
# the four edges of an outdoor scene, as the original editor made them (EXTFUNC.CPP CreateExtZones; all 168 shipped
# edge zones are these): a strip 512 wide and 15,000 high along the edge, to the next section's scene, on at start
P.before("""function duplicateZone() {""", """const EDGES = [['north', 0, -1, [0, 0, 0, 32767, 15000, 512], [0, 0, 31744]], ['south', 0, 1, [0, 0, 32256, 32767, 15000, 32767], [0, 0, 512]],
  ['west', -1, 0, [0, 0, 0, 512, 15000, 32767], [31744, 0, 0]], ['east', 1, 0, [32256, 0, 0, 32767, 15000, 32767], [512, 0, 0]]];
function addEdgeZones() {
  const sc = zoneSceneHere(); if (!sc) { status('Open a scene first.', true); return; }
  if (sc.mode !== 1) { status(`Scene ${sc.num} is indoors: edge zones are for outdoor sections.`, true); return; }
  const have = new Set(sc.zones.map(EDGE_OF).filter(Boolean)), add = [], none = [];
  for (const [name, dx, dz, box, at] of EDGES) { if (have.has(name)) continue; const to = neighbourScene(sc, dx, dz); if (to) add.push({ name, box, at, to }); else none.push(name); }
  if (!add.length) { status(`Scene ${sc.num}: ${have.size ? `it has ${[...have].join(', ')} edge zones` : 'no edge zone'}${none.length ? `; no scene beyond the ${none.join(', ')} edge${none.length > 1 ? 's' : ''}` : ''}. Nothing to add.`); return; }
  if (sceneChange(sc, `added the ${add.map(a => a.name).join(', ')} edge zone${add.length > 1 ? 's' : ''}`, () => {
    if (sc.zones.length + add.length > GAME_MAX.zones) return `the scene would have more than ${GAME_MAX.zones} zones`;
    for (const a of add) sc.zones.push({ index: sc.zones.length, box: a.box.slice(), info: [a.at[0], a.at[1], a.at[2], 0, 0, 0, 0, 1], type: 0, num: a.to.num });
  })) { selectZone({ sc, index: sc.zones.length - 1 }); status(`Scene ${sc.num}: added ${add.map(a => `the ${a.name} edge (to scene ${a.to.num})`).join(', ')}${none.length ? `; no scene beyond the ${none.join(', ')}` : ''}.`); }
}
""")
P.one("""      <div class="row pl-new"><button id="zpNew">New zone</button><select id="zpNewType"></select></div>""",
      """      <div class="row pl-new"><button id="zpNew">New zone</button><select id="zpNewType"></select><button id="zpEdges" title="Outdoors: scene-change zones along this section's edges, to the scenes of the sections beyond, as the original editor made them (512 wide, 15,000 high). Edges that have one, or nothing beyond, are left">Edge zones</button></div>""")
P.one("""function deleteZone() {""", """opt('zpEdges').addEventListener('click', addEdgeZones);
opt('zpInfo').addEventListener('click', e => { const a = e.target.closest('[data-go-scene]'); if (a) goToScene(+a.dataset.goScene); });
function deleteZone() {""")

# the places list: where a scene change leads, by name
P.one("""        const sub = z.type === 0 ? `to scene ${z.num}` :""", """        const sub = z.type === 0 ? `to scene ${z.num}${scenePlace(z.num) ? ` · ${scenePlace(z.num)}` : ''}` :""")
P.save()
