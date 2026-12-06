import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch, SRC
order = open(SRC + 'order.txt', encoding='utf-8', newline='').read()
if 'js/anim3ds.js' not in order:
    nl = '\r\n' if '\r\n' in order else '\n'
    assert ('js/actors-rooms.js' + nl) in order
    order = order.replace('js/actors-rooms.js' + nl, 'js/actors-rooms.js' + nl + 'js/anim3ds.js' + nl, 1)
    open(SRC + 'order.txt', 'w', encoding='utf-8', newline='').write(order)
P = Patch()
# opened with the game folder; its own handler (it is not a model archive)
P.one("""/^HOLOMAP\\.HQR$/, /\\.OBL$/, /\\.ILE$/];""", """/^HOLOMAP\\.HQR$/, /^ANIM3DS\\.HQR$/, /\\.OBL$/, /\\.ILE$/];""")
P.one("""  state.archives = state.archives.filter(a => a.name !== name);
  state.archives.push({ name, entries });""", """  if (upper.startsWith('ANIM3DS')) {
    state.anim3ds = entries; state.anim3dsName = name; state.anim3dsList = readAnim3dsList(entries); state.anim3dsCache.clear();
    renderFileList(); refreshPlace(); status(`${name}: ${entries.length - 1} frames, ${state.anim3dsList.length} 3D-sprite animations.`);
    return;
  }
  state.archives = state.archives.filter(a => a.name !== name);
  state.archives.push({ name, entries });""")
P.one("""      state.ress = entries; state.actorBodies.clear(); state.spriteCache.clear();""",
      """      state.ress = entries; state.actorBodies.clear(); state.spriteCache.clear(); state.anim3dsCache.clear();""")
P.one("""  if (state.spriraw) lines.push(`<div>✨ ${esc(state.sprirawName)} <span class="muted">· ${state.spriraw.length} raw sprites</span></div>`);""",
      """  if (state.spriraw) lines.push(`<div>✨ ${esc(state.sprirawName)} <span class="muted">· ${state.spriraw.length} raw sprites</span></div>`);
  if (state.anim3ds) lines.push(`<div>✨ ${esc(state.anim3dsName)} <span class="muted">· ${state.anim3dsList.length} 3D-sprite animations</span></div>`);""")
# where actors are drawn: rooms, islands, the room's baked shapes
P.one("""      const spr = actorSprite(o.sprite);   // indoors both kinds are drawn 1:1 (DEF_SCALE_FACTOR)""",
      """      const spr = actorPicture(o);   // indoors both kinds are drawn 1:1 (DEF_SCALE_FACTOR)""")
P.one("""      const spr = o.flags & SPRITE_3D ? actorSprite(o.sprite) : null;""", """      const spr = actorPicture(o);""")
P.one("""    const spr = actorSprite(o.sprite); if (!spr) continue;""", """    const spr = actorPicture(o); if (!spr) continue;""")
# the actor panel says what it runs
P.one("""  opt('apInfo').innerHTML = `${o.flags & SPRITE_3D ? `sprite ${o.sprite}` :""",
      """  const a3 = o.flags & ANIM_3DS ? anim3dsOf(o) : null;
  opt('apInfo').innerHTML = `${a3 ? `3D-sprite animation ${esc(a3.name)}: frame ${o.sprite} to ${a3.last}${a3.fps ? `, ${a3.fps} a second` : ', still'}` : o.flags & ANIM_3DS ? `3D-sprite frame ${o.sprite} (open ANIM3DS.HQR)` : o.flags & SPRITE_3D ? `sprite ${o.sprite}` :""")
P.save()
