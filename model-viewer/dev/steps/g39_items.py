import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
# --- the game's item models (OBJFIX.HQR) in 3D: js/items.js (new). OBJFIX.HQR opens with the game folder (it was not read);
#     it is a model archive like BODY.HQR, but its models go under a new Items category of the side bar (pictures with the
#     game's names; a click shows one in the model view), not into Characters (model 75 has 21 bone groups) or Objects, and
#     opening it doesn't jump to its first model. The model panel names an item model, its description, the items that show
#     it and its "found" line. A saved game's inventory shows each item's picture ---
o = open('G:/LBA2RT GIT/tools/model-viewer/src/order.txt', encoding='utf-8', newline='').read()
if 'js/items.js' not in o:
    nl = '\r\n' if '\r\n' in o else '\n'
    assert 'js/savegame.js' + nl in o
    o = o.replace('js/savegame.js' + nl, 'js/savegame.js' + nl + 'js/items.js' + nl)
    open('G:/LBA2RT GIT/tools/model-viewer/src/order.txt', 'w', encoding='utf-8', newline='').write(o)
P = Patch()
P.one("""/^ANIM3DS\\.HQR$/, /^SCREEN\\.HQR$/,""", """/^ANIM3DS\\.HQR$/, /^SCREEN\\.HQR$/, /^OBJFIX\\.HQR$/,""")
P.one("""  if (/^BODY/.test(upper) && state.mode !== 'body' && state.scenes) { state.actorBodies.clear(); refreshPlace(); return; }""",
      """  if (/^BODY/.test(upper) && state.mode !== 'body' && state.scenes) { state.actorBodies.clear(); refreshPlace(); return; }
  if (/^OBJFIX/.test(upper)) { objfixThumbs.clear(); status(`${name}: ${entries.filter(e => !e.empty).length} item models (side bar ▸ Items).`); return; }   // (the items: listed, not shown at once)""")
P.one("""  for (const it of state.list) if (it.isBody) { if (it.bones > 1) char++; else prop++; }
  return { isle: [...state.isles.values()].filter(x => x.ile).length, room: state.bkg ? state.bkg.rooms : 0, char, obj: prop + (isle && isle.obl ? isle.obl.length : 0), isleObj: isle };""",
      """  let item = 0; for (const it of state.list) if (it.isBody) { if (isObjfixItem(it)) item++; else if (it.bones > 1) char++; else prop++; }
  return { isle: [...state.isles.values()].filter(x => x.ile).length, room: state.bkg ? state.bkg.rooms : 0, char, obj: prop + (isle && isle.obl ? isle.obl.length : 0), item, isleObj: isle };""")
P.one("""    const pref = state.mode === 'room' ? 'room' : state.mode === 'body' ? (it && it.isBody && !(it.bones > 1) ? 'obj' : 'char') : 'isle';
    c = C[pref] ? pref : ['isle', 'room', 'char', 'obj'].find(k => C[k]) || 'isle';""",
      """    const pref = state.mode === 'room' ? 'room' : state.mode === 'body' ? (isObjfixItem(it) ? 'item' : it && it.isBody && !(it.bones > 1) ? 'obj' : 'char') : 'isle';
    c = C[pref] ? pref : ['isle', 'room', 'char', 'obj', 'item'].find(k => C[k]) || 'isle';""")
P.one("""obj: n => `Find a model number (${n} objects)…`""", """obj: n => `Find a model number (${n} objects)…`, item: n => `Find an item by name or number (${n} models)…`""")
P.one("""      if (!it.isBody || (it.bones > 1) !== want) return;""", """      if (!it.isBody || (it.bones > 1) !== want || isObjfixItem(it)) return;   // (the items have their own list)""")
P.one("""    if (state.list.some(it => it.isBody && !(it.bones > 1))) { head('Props in BODY.HQR (no skeleton)'); bodyRows(false); }
  }""", """    if (state.list.some(it => it.isBody && !(it.bones > 1) && !isObjfixItem(it))) { head('Props in BODY.HQR (no skeleton)'); bodyRows(false); }
  }
  if (cat === 'item') itemEntries(q, ql, head, none);""")
P.one("""  const rows = [
    ['Entry', `${esc(it.label)}`],""", """  const rows = [
    ...objfixInfoRows(it),   // (an item: its name, description, items, found line)
    ['Entry', `${esc(it.label)}`],""")
P.one("""<button data-c="obj" title="Objects: the island's object models (click one to go to it), then BODY.HQR models without a skeleton">Objects</button>""",
      """<button data-c="obj" title="Objects: the island's object models (click one to go to it), then BODY.HQR models without a skeleton">Objects</button><button data-c="item" title="Items: the game's item models (OBJFIX.HQR): the inventory's items, the clover leaf, the dart, effect pieces">Items</button>""")
P.one("""for (let i = 0; i < 40; i++) if (s.vars[i] > 0) owned.push(`<span class="sv-item" title="item ${i}, look ${s.inv[i].look}">${esc(itemName(i, s.inv[i].look))}${s.vars[i] > 1 ? ` <b>${s.vars[i]}</b>` : ''}</span>`);""",
      """for (let i = 0; i < 40; i++) if (s.vars[i] > 0) owned.push(`<span class="sv-item" title="item ${i}, look ${s.inv[i].look}">${objfixArchive() && itemModel(i, s.inv[i].look) < 54 ? `<img src="${objfixThumb(itemModel(i, s.inv[i].look))}" data-objfix="${itemModel(i, s.inv[i].look)}" alt="">` : ''}${esc(itemName(i, s.inv[i].look))}${s.vars[i] > 1 ? ` <b>${s.vars[i]}</b>` : ''}</span>`);""")
P.one("""  #sideGrid .sg-c { position: absolute; right: 2px; top: 1px; font-size: 9.5px; color: #ffd98a; text-shadow: 0 0 3px #000, 0 0 2px #000; }""",
      """  #sideGrid .sg-c { position: absolute; right: 2px; top: 1px; font-size: 9.5px; color: #ffd98a; text-shadow: 0 0 3px #000, 0 0 2px #000; }
  .item-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 3px; padding: 2px 4px 4px; }
  .item-grid .sg-cell { border: 1px solid var(--line); border-radius: 4px; cursor: pointer; background: var(--panel2); overflow: hidden; }
  .item-grid .sg-cell:hover { border-color: var(--accent); }
  .item-grid .sg-cell.sel { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) inset; }
  .item-grid img { display: block; width: 100%; aspect-ratio: 1; }
  .item-grid .sg-n { display: block; font-size: 10px; line-height: 1.2; padding: 2px 3px 3px; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #savePanel .sv-item img { width: 26px; height: 26px; vertical-align: middle; margin: -2px 4px -2px -4px; border-radius: 2px; }""")
P.save()
