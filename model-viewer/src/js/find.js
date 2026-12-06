/* --- Find across the game ---
   Every scene's scripts, actors and zones, searched for a game or cube variable, a text, a model, a sprite,
   a way into a scene, an inventory item, music, a sound, an instruction, or words in the dialogue. */
const FIND_KINDS = [['var', 'Game variable'], ['cubevar', 'Cube variable'], ['text', 'Text number'], ['words', 'Words in the dialogue'], ['scene', 'Ways into scene'],
  ['model', 'Actor model type'], ['sprite', 'Sprite'], ['item', 'Inventory item'], ['music', 'Music'], ['sample', 'Sound sample'], ['op', 'Instruction name'], ['picture', 'Story picture'], ['limits', "Past the game's limits"]];
const TEXT_OPS = new Set([25, 44, 78, 88, 104, 68, 69, 91, 154]), SAMPLE_OPS = { life: new Set([122, 123, 124, 125, 126, 152]), track: new Set([14, 27, 28, 29, 32]) };
const ITEM_OPS = new Set([46, 67, 111]);
function insSummary(i) {
  const p = [];
  for (const g of i.args) {
    if (g.k === 'C' || g.k === 'F') { const fd = LIFE_FUNCS[g.f]; p.push(`${fd.name}${fd.param ? ' ' + g.param : ''}${g.k === 'C' ? ` ${LT_NAMES[g.test]} ${g.value}` : ''}`); }
    else if (g.k === 'K') p.push(`${LT_NAMES[g.test]} ${g.value}`);
    else if (g.k === 'M') p.push(`${MOVE_NAMES[g.v] || g.v}${g.extra === null ? '' : ' ' + g.extra}`);
    else if (g.k === 's') p.push(`"${g.v}"`);
    else if (!'drRl'.includes(g.k)) p.push(String(g.v));
  }
  return `${i.name}${p.length ? ' ' + p.join(' ') : ''}`;
}
function findInGame(kind, q) {
  if (kind === 'limits') return gameLimitList();
  const out = [], n = Number(q), isNum = q !== '' && Number.isInteger(n), word = String(q).toLowerCase();
  if (kind === 'words') {
    if (!state.text || word.length < 2) return out;
    for (let f = 0; f < 15; f++) { const tf = textFile(dialEdit.lang, f); if (!tf) continue;
      tf.texts.forEach((t, i) => { if (t.str.toLowerCase().includes(word)) out.push({ dial: { file: f, num: tf.order[i] }, where: `${TEXT_FILES[f]} · text ${tf.order[i]}`, what: t.str }); }); }
    return out;
  }
  if (kind !== 'op' && !isNum) return out;
  const opName = String(q).toUpperCase().replace(/^(LM_|TM_|LF_)/, '');
  for (const sc of state.scenes || []) {
    if (!sc) continue;
    const A = sceneScripts(sc), room = roomOfScene(sc.num), place = scenePlace(sc.num) || (room >= 0 ? `room ${room}` : sc.mode === 0 ? 'indoors' : `${ISLE_NAMES[sc.island] || `island ${sc.island}`} ${sc.cubeX},${sc.cubeY}`);
    const hit = (a, k, i, what) => out.push({ sc, actor: a.index, kind: k, at: i ? i.at : null, where: `scene ${sc.num} (${place}) · ${a.index ? `actor ${a.index}` : 'Twinsen'}${i ? ` · ${k} byte ${i.at}` : ''}`, what });
    if (kind === 'model' || kind === 'sprite') { for (const o of sc.actors) { const sp = !!(o.flags & SPRITE_3D); if (kind === 'model' ? !sp && o.file3d === n : sp && o.sprite === n) hit(A[o.index], 'life', null, `${kind === 'model' ? `model type ${n}` : `sprite ${n}`} · at ${o.x}, ${o.y}, ${o.z}`); } continue; }
    if (kind === 'scene') for (const z of sc.zones) if (z.type === 0 && z.num === n) out.push({ sc, zone: z.index, where: `scene ${sc.num} (${place}) · zone ${z.index}`, what: `scene change zone to scene ${n}` });
    if (kind === 'text') for (const z of sc.zones) if (z.type === 5 && z.num === n) out.push({ sc, zone: z.index, where: `scene ${sc.num} (${place}) · zone ${z.index}`, what: `message zone shows text ${n}` });
    for (const a of A) for (const [k, R] of [['life', a.readLife], ['track', a.readTrack]]) {
      let swf = null;
      for (const i of R.ins) {
        let m = false;
        if (kind === 'op') m = i.name === opName || i.args.some(g => (g.k === 'C' || g.k === 'F') && LIFE_FUNCS[g.f].name === opName);
        else if (k === 'life') for (const g of i.args) {
          const fd = g.k === 'C' || g.k === 'F' ? LIFE_FUNCS[g.f] : null; if (g.k === 'F') swf = fd;
          if (kind === 'var' && ((g.k === 'g' && g.v === n) || (fd && fd.param === 'g' && g.param === n))) m = true;
          if (kind === 'cubevar' && ((g.k === 'v' && g.v === n) || (fd && fd.param === 'v' && g.param === n))) m = true;
          if (kind === 'text' && ((g.k === 'x' && g.v === n) || (fd && fd.name === 'CHOICE' && g.k === 'C' && g.value === n) || (g.k === 'K' && swf && swf.name === 'CHOICE' && g.value === n))) m = true;
          if (kind === 'scene' && i.op === 52 && g.v === n) m = true;
          if (kind === 'item' && ((ITEM_OPS.has(i.op) && g.k === 'i' && g.v === n) || (fd && fd.param === 'i' && g.param === n) || (g.k === 'g' && g.v === n) || (fd && fd.param === 'g' && g.param === n))) m = true;
          if (kind === 'music' && i.op === 100 && g.v === n) m = true;
          if (kind === 'picture' && (g.k === 'q' || g.k === 'Q') && g.v === n) m = true;
          if (kind === 'sample' && SAMPLE_OPS.life.has(i.op) && g === i.args[0] && g.v === n) m = true;
        }
        else if (kind === 'sample' && SAMPLE_OPS.track.has(i.op) && i.args[0] && i.args[0].v === n) m = true;
        if (m) hit(a, k, i, insSummary(i));
      }
    }
  }
  return out;
}
function openScenePlace(sc) {
  const room = roomOfScene(sc.num);
  if (room >= 0 && state.bkg) { if (state.mode !== 'room' || state.roomShown !== room) showRoom(room); isoView.sceneNum = sc.num; opt('sceneSel').value = sc.num; drawRoom(false); return true; }
  const isle = [...state.isles.values()].find(x => x.ile && ISLE_INDEX[x.name.toLowerCase()] === sc.island);
  if (isle) { if (state.isleShown !== isle) selectIsland(isle.name); if (state.isleShown === isle) { isle.sceneChoice = String(sc.num); redoIslandActors(); return true; } }
  return false;
}
// scene n where it is: its room, or its island with that scene's actors shown and the view on Twinsen's start there
function goToScene(n) {
  const sc = state.scenes && state.scenes[n]; if (!sc) { status(`Scene ${n} is not in this SCENE.HQR.`, true); return false; }
  const p = scenePlace(n), room = roomOfScene(n), label = `Scene ${n}${p ? ` (${p})` : ''}`;
  if (!openScenePlace(sc)) { status(`${label} is ${room >= 0 ? 'indoors: open LBA_BKG.HQR' : `on ${islandName(sc.island)}: open its .ILE and .OBL`} to see it.`); return false; }
  if (state.mode === 'isle') goTo(sc.cubeX * SECTION + sc.hero.x, sc.hero.y, sc.cubeY * SECTION + sc.hero.z);
  status(`${label} · ${room >= 0 ? `room ${room}` : `${islandName(sc.island)}, section ${sc.cubeX},${sc.cubeY}`}`);
  return true;
}
function runFind() {
  const kind = opt('fdKind').value, q = opt('fdQuery').value.trim(), box = opt('fdResults');
  opt('fdQuery').disabled = kind === 'limits';
  if (!q && kind !== 'limits') { box.innerHTML = ''; return; }
  const res = findInGame(kind, q); findState.results = res;
  box.innerHTML = res.length ? `<div class="muted" style="margin-bottom:4px">${res.length.toLocaleString()} found${res.length > 400 ? ' · showing 400' : ''}</div>` + res.slice(0, 400).map((r, k) =>
    `<div class="fd-row" data-k="${k}"><div class="fd-where">${esc(r.where)}</div><div class="fd-what">${esc(r.what.length > 120 ? r.what.slice(0, 117) + '…' : r.what)}</div></div>`).join('')
    : kind === 'limits' ? `<div class="muted">Nothing is past what the game holds.</div>` : `<div class="muted">${kind === 'words' && !state.text ? 'Open TEXT.HQR to search the dialogue.' : kind !== 'op' && kind !== 'words' && !Number.isInteger(Number(q)) ? 'Type a number.' : 'Nothing found.'}</div>`;
}
