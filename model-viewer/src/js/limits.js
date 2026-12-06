/* --- What the game can hold ---
   The engine's tables have fixed sizes and it fills them without checking, so a file past one of them corrupts the
   game's memory instead of failing cleanly. Export (File > Export changed game files) leaves such a file out and says
   why; Find in the game > "Past the game's limits" lists every such place, and a click opens it. From the source:
   - objects in one section: 200. Each section drawn adds every object in view to ListTriExt (DECORS.CPP), which holds
     MAX_OBJ_DECORS = 200 (EXTFUNC.CPP). The shipped game's fullest section has 160.
   - actors in a scene: 100 with Twinsen (ListObjet[MAX_OBJETS], GLOBAL.CPP; LoadScene reads the count unchecked).
   - actor 1 of every scene is the Meca-Penguin's slot (NUM_PINGOUIN, OBJECT.CPP): the game takes it over when Twinsen
     uses the penguin. All 222 shipped scenes keep it as model type 14 with empty scripts, so it is never deleted here.
   - zones and track points: 255 each (MAX_ZONES, MAX_TRACKS; a script names a track point with one byte).
   - a scene: 32767 bytes (its patch offsets are 16-bit).
   Models (550 points and faces) and a section's texture list are held to theirs where they are edited. */
const GAME_MAX = { decors: 200, actors: 99, zones: 255, tracks: 255, sceneBytes: 32767 };
const PENGUIN_FILE3D = 14;
// what in a scene is past what the game holds (stop: the game would break) or only odd (a note)
function sceneLimits(sc) {
  const out = [];
  if (sc.actors.length > GAME_MAX.actors) out.push({ stop: true, tool: 'actors', what: `${sc.actors.length} actors besides Twinsen: the game holds ${GAME_MAX.actors}` });
  if (sc.zones.length > GAME_MAX.zones) out.push({ stop: true, tool: 'zones', what: `${sc.zones.length} zones: the game holds ${GAME_MAX.zones}` });
  if (sc.tracks.length > GAME_MAX.tracks) out.push({ stop: true, tool: 'actors', what: `${sc.tracks.length} track points: the game holds ${GAME_MAX.tracks}` });
  const p = sc.actors[0];
  if (!p || p.file3d !== PENGUIN_FILE3D || (p.flags & SPRITE_3D)) out.push({ tool: 'actors', actor: p ? 1 : null, what: "actor 1 is not the Meca-Penguin's slot (model type 14): the game turns actor 1 into the penguin when Twinsen uses it" });
  else if (p.lifeScript.size > 1 || p.trackScript.size > 1) out.push({ tool: 'actors', actor: 1, what: "actor 1 (the Meca-Penguin's slot) has scripts: they run when Twinsen uses the penguin" });
  let refs = []; try { refs = actorRefs(sc); } catch { }
  const past = refs.filter(r => !r.value && r.v > sc.actors.length);
  if (past.length) out.push({ actor: past[0].owner, kind: 'life', at: past[0].at, what: `${past.length} script place${past.length > 1 ? 's name actors' : ' names an actor'} past the last (${sc.actors.length}), such as ${past[0].owner ? `actor ${past[0].owner}` : 'Twinsen'}'s ${past[0].name} ${past[0].v}` });
  return out;
}
function sceneOverLimits(sc, bytes) {   // why the game could not take this scene, or null
  const stop = sceneLimits(sc).filter(p => p.stop).map(p => p.what);
  if (bytes && bytes.length > GAME_MAX.sceneBytes) stop.push(`${bytes.length} bytes: its patch offsets are 16-bit, so ${GAME_MAX.sceneBytes} is the most`);
  return stop.length ? stop.join('; ') : null;
}
function isleLimits(isle) {
  const P = isle.parsed; if (!P) return [];
  return P.sections.filter(s => s.decors.length > GAME_MAX.decors).map(s => ({ stop: true, sec: s, what: `${s.decors.length} objects in section ${s.cx},${s.cz}: the game draws at most ${GAME_MAX.decors} per section` }));
}
function overDecorsNote(secs) {   // (said when an edit takes a section past the game's limit)
  const s = [...secs].find(x => x && x.decors && x.decors.length > GAME_MAX.decors);
  return s ? ` Section ${s.cx},${s.cz} now has ${s.decors.length} objects: the game draws at most ${GAME_MAX.decors} per section, so this island is left out of the export until it has ${GAME_MAX.decors} or fewer.` : '';
}
// every place past the game's limits, for Find in the game (a click opens it)
function gameLimitList() {
  const out = [];
  for (const isle of state.isles.values()) for (const p of isleLimits(isle)) out.push({ ...p, where: `${isle.name} · section ${p.sec.cx},${p.sec.cz}`, what: `${p.stop ? 'Breaks the game: ' : ''}${p.what}`,
    go: () => { if (state.isleShown !== isle) selectIsland(isle.name); if (state.isleShown === isle) { setIsleTool('objects'); const g = groundHeight(isle.parsed, (p.sec.cx + 0.5) * SECTION, (p.sec.cz + 0.5) * SECTION); goTo((p.sec.cx + 0.5) * SECTION, g ?? 0, (p.sec.cz + 0.5) * SECTION); } } });
  for (const sc of state.scenes || []) if (sc) {
    const room = roomOfScene(sc.num), place = room >= 0 ? `room ${room}` : `${ISLE_NAMES[sc.island] || `island ${sc.island}`} ${sc.cubeX},${sc.cubeY}`;
    for (const p of sceneLimits(sc)) out.push({ ...p, sc, where: `scene ${sc.num} (${place})${sceneEdit.changed.has(sc.num) ? ' · changed' : ''}`, what: `${p.stop ? 'Breaks the game: ' : ''}${p.what}`,
      go: () => { const shown = openScenePlace(sc); if (!shown) { status(`Scene ${sc.num} is ${room >= 0 ? 'indoors: open LBA_BKG.HQR' : `on ${ISLE_NAMES[sc.island] || `island ${sc.island}`}: open its .ILE and .OBL`} to see it.`); return; }
        if (p.at !== undefined) { showScripts(sc, p.actor); scriptView.tab = p.kind; renderScripts(); flashLine(p.at); return; }
        if (state.mode === 'room') setTool(p.tool || 'actors'); else setIsleTool(p.tool || 'actors');
        if (p.actor) focusActor(sc, p.actor); } });
  }
  return out.sort((a, b) => (b.stop ? 1 : 0) - (a.stop ? 1 : 0));
}
