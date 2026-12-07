import sys, subprocess; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
SRC = 'G:/LBA2RT GIT/tools/model-viewer/src/'
# the new piece (js/gem-glow.js) after the room's kept light, in Windows line ends like the others
order = open(SRC + 'order.txt', encoding='utf-8', newline='').read()
if 'js/gem-glow.js' not in order:
    nl = '\r\n' if '\r\n' in order else '\n'
    order = order.replace('js/room-keep-light.js' + nl, 'js/room-keep-light.js' + nl + 'js/gem-glow.js' + nl, 1)
    assert 'js/gem-glow.js' in order
    open(SRC + 'order.txt', 'w', encoding='utf-8', newline='').write(order)
g = open(SRC + 'js/gem-glow.js', encoding='utf-8', newline='').read()
if '\r\n' not in g: open(SRC + 'js/gem-glow.js', 'w', encoding='utf-8', newline='').write(g.replace('\n', '\r\n'))
from patch import Patch
P = Patch()
# --- with the room's own light: each gem a small steady lamp of its colour at its middle (not one you pick or move: it goes
#     with the gem; its own glow is the gem's, drawn by paintGemGlow) ---
P.one("""    const key = `${grid.n}:f${f.id}`; lamps.push([f.p[0], f.p[1], f.p[2], key, roomLamps.get(key) || {}, [Math.floor(f.p[0] / 512), Math.floor(f.p[1] / 256), Math.floor(f.p[2] / 512)], -1, f]);
  }""", """    const key = `${grid.n}:f${f.id}`; lamps.push([f.p[0], f.p[1], f.p[2], key, roomLamps.get(key) || {}, [Math.floor(f.p[0] / 512), Math.floor(f.p[1] / 256), Math.floor(f.p[2] / 512)], -1, f]);
  }
  roomLight.gemN = 0;
  for (const gm of roomGems(sc)) if (lamps.length < 64) {   // gems: each a small steady light of its colour at its middle
    const key = `${grid.n}:g${gm.o.index}`, rc = { kind: 'ambient', col: gm.col, reach: 1.2, pow: 0.5, flick: 0, glow: false, ...(roomLamps.get(key) || {}) };
    lamps.push([gm.x, gm.y, gm.z, key, rc, null, -1, null, null, null, { gem: gm.o.index }]); roomLight.gemN++;
  }""")
P.one("""    const [cx, cy, cz] = q[5]; if (cx < 0 || cz < 0 || cx >= 64 || cz >= 64 || cy < 0 || cy >= CUBE_Y) return -1;""",
      """    if (!q[5]) return -1;   // (a gem's light: no fixture)
    const [cx, cy, cz] = q[5]; if (cx < 0 || cz < 0 || cx >= 64 || cz >= 64 || cy < 0 || cy >= CUBE_Y) return -1;""")
P.one("""  opt('lpLampInfo').textContent = lamps.length ? `${lamps.length} lamp${lamps.length > 1 ? 's' : ''} lit here` : 'no lamps marked here';""",
      """  { const nl = lamps.length - roomLight.gemN, ng = roomLight.gemN; opt('lpLampInfo').textContent = (nl ? `${nl} lamp${nl > 1 ? 's' : ''} lit here` : 'no lamps marked here') + (ng ? ` · ${ng} gem${ng > 1 ? 's' : ''} glowing` : ''); }""")
P.one("""  for (const q of roomLight.lamps) { const [a, b] = isoProject(q[0], q[1], q[2]); isoCtx.beginPath();""",
      """  for (const q of roomLight.lamps) { if (q[10]) continue; const [a, b] = isoProject(q[0], q[1], q[2]); isoCtx.beginPath();""")
# lamps picked with the mouse or by their cell: not a gem's light
P.one("""  for (const q of roomLight.lamps) { const [a, b] = isoProject(q[0], q[1], q[2]), d = Math.hypot(""",
      """  for (const q of roomLight.lamps) { if (q[10]) continue; const [a, b] = isoProject(q[0], q[1], q[2]), d = Math.hypot(""")
P.one("""(roomLight.lamps || []).find(q => q[5][0] === t.x && q[5][2] === t.z && Math.abs(q[5][1] - t.y) <= 1)""",
      """(roomLight.lamps || []).find(q => q[5] && q[5][0] === t.x && q[5][2] === t.z && Math.abs(q[5][1] - t.y) <= 1)""")
# right-click an actor: it glows (every copy of its model) or not
P.one("""  const rc = q ? q[4] || {} : null, fk = q ? lampFlick(q) : 0, items = [];
  if (q) {
    const spotKey""", """  const rc = q ? q[4] || {} : null, fk = q ? lampFlick(q) : 0, items = [], act = roomActorAt(e);
  if (act) items.push(['h', `Actor ${act.index} · model ${act.file3d}`], ['r-glow', actorGlows(act) ? 'No glow (every copy of its model)' : 'Glow (every copy of its model)'], ['-']);
  if (q) {
    const spotKey""")
P.one("""  ctxm.hit = { room: true, t, q, x: e.clientX, y: e.clientY, idx:""", """  ctxm.hit = { room: true, t, q, act, x: e.clientX, y: e.clientY, idx:""")
P.one("""  const q = c.q, g = isoView.room, t = c.t; if (!g) return;
  if (q) roomLampSel = q[3];""", """  const q = c.q, g = isoView.room, t = c.t; if (!g) return;
  if (a === 'r-glow' && c.act) {
    const o = c.act, on = !actorGlows(o), n = (isoView.scene ? isoView.scene.actors : []).filter(x => x.file3d === o.file3d).length;
    glowModels.set(o.file3d, on); saveGlowModels();
    if (on && !gemCfg.on) { gemCfg.on = true; opt('optGemGlow').checked = true; try { localStorage.setItem('lba2.gemGlow', '1'); } catch { } }
    drawRoom(false);
    status(on ? `Model ${o.file3d} glows now: every copy of it (${n} in this scene), in every room.` : `Model ${o.file3d} no longer glows.`); return;
  }
  if (q) roomLampSel = q[3];""")
P.one("""function roomLampsTab() {""", """function roomActorAt(e) {   // the 3D actor drawn under the mouse in a room (not Twinsen, not a sprite)
  if (!isoView.render || !isoView.actors) return null;
  const [fx, fy] = isoPt(e), px = Math.floor(fx), py = Math.floor(fy); if (!(px >= 0 && py >= 0 && px < ISO_W && py < ISO_H)) return null;
  const c = isoView.render.who[py * ISO_W + px]; if (c >= -1) return null;
  const o = isoView.actors.list[-c - 2]; return o && !o.hero && !(o.flags & SPRITE_3D) ? o : null;
}
function roomLampsTab() {""")
# --- the picture: which gems show (after the actors), and their glow over the room each time it is painted ---
P.one("""  if (sc && opt('optActors').checked) isoView.actors = drawRoomActors(sc, r, img.data, w, h, pal, clut);
  profMark('actors');""", """  if (sc && opt('optActors').checked) isoView.actors = drawRoomActors(sc, r, img.data, w, h, pal, clut);
  isoView.gems = roomGems(sc); roomGemsSeen(r);
  profMark('actors');""")
P.one("""function paintIso() {
  const dpr""", """function paintIso() {
  isoView.paintAt = performance.now();
  const dpr""")
P.one("""  if (typeof paintLampGlow === 'function') paintLampGlow();""", """  if (typeof paintLampGlow === 'function') paintLampGlow();
  if (typeof paintGemGlow === 'function') paintGemGlow();""")
P.one("""<label class="tog only-room" hidden title="Show the invisible bricks the game uses for walls and floors you can't see (they collide but are never drawn)"><input type="checkbox" id="optInvisible"> Invisible bricks</label>""",
      """<label class="tog only-room" hidden title="Show the invisible bricks the game uses for walls and floors you can't see (they collide but are never drawn)"><input type="checkbox" id="optInvisible"> Invisible bricks</label>
        <label class="tog only-room" hidden title="Gems glow: the red crystals (and any model you right-click ▸ Glow) get a soft light of their colour round them, with a glint now and then. With Enhanced lighting they also light what is round them. The game itself draws none of this."><input type="checkbox" id="optGemGlow" checked> Gems glow</label>""")
P.save()
