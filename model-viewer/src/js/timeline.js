/* --- Story timeline: the game's story in steps (research_notes' game-timeline.json, read from the game's scripts: 59 steps,
   chapters 0-10, each with its scenes, island, where Twinsen arrives, the game's variables, inventory, magic, music and a
   look). Picking a step opens its place (its island, or its room), puts on its look and goes to where he starts. --- */
const tl = { beats: null, i: -1, loading: false, applied: false };
/* Who's there at a step: the game decides at the top of each actor's life script — most begin with a test of the story's
   variables (IF VAR_GAME n / CHAPTER …) and then SUICIDE (gone), KILL_OBJ (another gone), INVISIBLE, POS_POINT (moved to
   a point of its track). Here: the story's variables at that step (every earlier step's, its inventory, magic and mode),
   and each actor's first pass through its script followed, both ways where a test can't be decided here (the hero's
   zone, distances, chance, a variable no step names: taken as 0 but marked "likely"). */
function tlState(i) {
  const v = new Map(), known = new Set();
  for (let k = 0; k <= i; k++) for (const [g, x] of Object.entries(tl.beats[k].vars || {})) { v.set(+g, x); known.add(+g); }
  const b = tl.beats[i];
  for (let n = 0; n < 40; n++) { if (!known.has(n)) v.set(n, 0); known.add(n); }   // the inventory: what he has is listed
  for (const it of b.inventory || []) v.set(typeof it === 'number' ? it : it.item, 1);
  return { v, known, magic: b.magicLevel ?? 0, beh: b.behaviour ?? 0 };
}
const TL_TEST = [(a, b) => a === b, (a, b) => a > b, (a, b) => a < b, (a, b) => a >= b, (a, b) => a <= b, (a, b) => a !== b];
// one actor's first pass: { res: 'there' | 'gone' | 'depends', likely, why, pos, inv, kills: Set }
function tlGate(a, S) {
  const R = a.readLife; if (!R || !R.ok || !R.ins.length) return { res: 'there', why: 'no script', kills: new Set() };
  const ins = R.ins, at = new Map(ins.map((x, k) => [x.at, k])), outs = [], unknown = new Set();
  const val = (f, param, st) => {   // a condition's value, or undefined when it can't be told here
    if (f === 15 || f === 21) { const g = f === 21 ? 253 : param; if (st.v.has(g)) { if (!S.known.has(g) && !st.set.has(g)) st.guess.add(g); return st.v.get(g); } st.guess.add(g); return 0; }
    if (f === 23) return S.magic; if (f === 20) return S.beh; if (f === 11) return st.cube.get(param) || 0; if (f === 29) return 1; if (f === 40) return 0;
    return undefined;
  };
  const fname = f => (LIFE_FUNCS[f] || {}).name || 'test ' + f;
  const run = (st, depth) => {
    for (let steps = 0; steps < 300; steps++) {
      if (outs.length > 48) return;
      const x = ins[st.k]; if (!x) { outs.push({ ...st, res: 'there' }); return; }
      const op = x.op, A = x.args, jump = off => { const k = at.get(off); if (k === undefined) { outs.push({ ...st, res: 'there' }); return false; } st.k = k; return true; };
      const branch = (c, ifTrue, ifFalse) => {   // c: true / false / undefined (both ways)
        if (c === undefined) { const s2 = { ...st, v: new Map(st.v), cube: new Map(st.cube), guess: new Set(st.guess), set: new Set(st.set), kills: new Set(st.kills), unk: true };
          if (ifFalse(s2) !== false) run(s2, depth + 1); return ifTrue(st); }
        return c ? ifTrue(st) : ifFalse(st);
      };
      const test = C => { const v = val(C.f, C.param, st); if (v === undefined) { unknown.add(fname(C.f)); return undefined; } return TL_TEST[C.test] ? TL_TEST[C.test](v, C.value) : undefined; };
      const next = s => { s.k++; return true; }, to = off => s => { s.k = at.has(off) ? at.get(off) : -1; if (s.k < 0) { outs.push({ ...s, res: 'there' }); return false; } return true; };
      let go = true;
      if (op === 12 || op === 13 || op === 14 || op === 2) go = branch(op === 2 ? undefined : test(A[0]), next, to(A[1].v));
      else if (op === 4) go = jump(A[1].v);
      else if (op === 55) go = branch(test(A[0]), to(A[1].v), next);
      else if (op === 112) go = branch(test(A[0]), next, to(A[1].v));
      else if (op === 15 || op === 3 || op === 117) go = jump(A[0].v);
      else if (op === 113) { const F = A[0]; st.sw = val(F.f, F.param, st); if (st.sw === undefined) unknown.add(fname(F.f)); st.k++; }
      else if (op === 115 || op === 114) { const K = A[1], c = st.sw === undefined ? undefined : TL_TEST[K.test] && TL_TEST[K.test](st.sw, K.value);
        go = op === 115 ? branch(c, next, to(A[0].v)) : branch(c, to(A[0].v), next); }
      else if (op === 38) { outs.push({ ...st, res: 'gone', why: 'SUICIDE' }); return; }
      else if (op === 37) { if (A[0].v === a.index) { outs.push({ ...st, res: 'gone', why: 'KILL_OBJ itself' }); return; } st.kills.add(A[0].v); st.k++; }
      else if (op === 56) { st.inv = A[0].v; st.k++; }
      else if (op === 58) { st.pos = A[0].v; st.k++; }
      else if (op === 36 || op === 128 || op === 129) { const g = A[0].v, cur = st.v.get(g) || 0; st.v.set(g, op === 36 ? A[1].v : op === 128 ? cur + A[1].v : cur - A[1].v); st.set.add(g); st.k++; }
      else if (op === 31 || op === 130 || op === 131) { const g = A[0].v, cur = st.cube.get(g) || 0; st.cube.set(g, op === 31 ? A[1].v : op === 130 ? cur + A[1].v : cur - A[1].v); st.k++; }
      else if (op === 0 || op === 35 || op === 41 || op === 11 || op === 33 || op === 52 || op === 105) { outs.push({ ...st, res: 'there' }); return; }
      else st.k++;
      if (go === false) return;
    }
    outs.push({ ...st, res: 'there' });
  };
  run({ k: 0, v: new Map(S.v), cube: new Map(), guess: new Set(), set: new Set(), kills: new Set(), inv: null, pos: null, sw: undefined, unk: false }, 0);
  const res = outs.every(o => o.res === 'gone') ? 'gone' : outs.every(o => o.res === 'there') ? 'there' : 'depends';
  const same = k => outs.every(o => o[k] === outs[0][k]) ? outs[0][k] : null, kills = new Set(); if (res !== 'depends') for (const o of outs) for (const q of o.kills) if (outs.every(p => p.kills.has(q))) kills.add(q);
  const guess = new Set(); for (const o of outs) for (const g of o.guess) guess.add(g);
  return { res, likely: guess.size > 0, guess: [...guess], why: res === 'depends' ? [...unknown].join(', ') || 'its path' : res === 'gone' ? outs[0].why : '', pos: res === 'there' ? same('pos') : null, inv: res === 'there' ? same('inv') : null, kills };
}
// every actor of a scene at a step
function tlWho(sc, i) {
  const S = tlState(i), L = sceneScripts(sc), out = new Map();
  for (const a of L) out.set(a.hero ? 0 : a.index, { a, ...tlGate(a, S) });
  for (const [, r] of out) for (const q of r.kills) { const t = out.get(q); if (t && t.res !== 'gone') { t.res = 'gone'; t.why = 'KILL_OBJ by ' + (r.a.hero ? 'Twinsen' : 'actor ' + r.a.index); } }
  return out;
}
async function tlLoad() {
  if (tl.beats || tl.loading) return; tl.loading = true;
  try { tl.beats = await (await fetch('parts/game-timeline.json')).json(); } catch (e) { opt('tlCard').textContent = 'No timeline: ' + e.message; tl.loading = false; return; }
  opt('tlSlider').max = tl.beats.length - 1;
  let h = '', ch = null;
  tl.beats.forEach((b, i) => { if (b.chapter !== ch) { ch = b.chapter; h += `<div class="tl-ch">Chapter ${ch}</div>`; }
    h += `<div class="tl-row${b.optional ? ' opt' : ''}" data-i="${i}" title="${esc(b.island || '')}${b.optional ? ' - optional' : ''}">${esc(b.title)}</div>`; });
  opt('tlList').innerHTML = h; tl.loading = false;
  let last = 0; try { last = +sessionStorage.getItem('lba2.tlStep') || 0; } catch { }
  tlShow(Math.min(last, tl.beats.length - 1), false);
}
function tlCard(b) {
  const sc = (b.scenes || []).map(s => `${s.scene} ${esc(s.name || '')}`).join(', ');
  const vars = Object.entries(b.vars || {}).map(([k, v]) => `${k === '253' ? 'chapter' : (VAR_NAMES && VAR_NAMES[k]) || 'var ' + k} = ${v}`).join(' \u00b7 ');
  const inv = (b.inventory || []).map(n => typeof n === 'number' ? (ITEM_NAMES[n] || '#' + n) : n).join(', ');
  return `<div style="font-weight:600">${esc(b.title)}</div><div class="hint">Chapter ${b.chapter}${b.optional ? ' \u00b7 optional' : ''} \u00b7 ${esc(b.island || '')}${b.islandFile ? ' (' + esc(b.islandFile) + ')' : ''}${b.interior ? ' \u00b7 inside' : ''}</div>
    <div style="margin:3px 0">${esc(b.summary || '')}</div>
    <div><span class="tl-k">Scenes</span> ${sc}</div>
    ${vars ? `<div><span class="tl-k">Variables</span> ${esc(vars)}</div>` : ''}
    ${inv ? `<div><span class="tl-k">He has</span> ${esc(inv)}</div>` : ''}
    <div><span class="tl-k">Magic</span> ${esc(b.magicLevelName || String(b.magicLevel ?? ''))} \u00b7 <span class="tl-k">mode</span> ${esc(b.behaviourName || '')}${b.music ? ` \u00b7 <span class="tl-k">music</span> ${esc(b.music)}` : ''}${b.video && b.video.length ? ` \u00b7 <span class="tl-k">video</span> ${esc(b.video.join(', '))}` : ''}</div>
    ${b.preset ? `<div><span class="tl-k">Look</span> ${esc(b.preset)}${b.presetWhy ? ' \u2014 ' + esc(b.presetWhy) : ''}</div>` : ''}`;
}
function tlShow(i, go = true) {
  if (!tl.beats) return; i = Math.max(0, Math.min(tl.beats.length - 1, i)); tl.i = i; const b = tl.beats[i];
  try { sessionStorage.setItem('lba2.tlStep', String(i)); } catch { }
  opt('tlSlider').value = i; opt('tlPos').textContent = `${i + 1} / ${tl.beats.length}`; opt('tlCard').innerHTML = tlCard(b);
  for (const r of opt('tlList').querySelectorAll('.tl-row')) r.classList.toggle('on', +r.dataset.i === i);
  const row = opt('tlList').querySelector(`.tl-row[data-i="${i}"]`); if (row) row.scrollIntoView({ block: 'nearest' });
  if (go) tlGo(b);
}
function tlGo(b) {
  const n = b.arrive && b.arrive.loadScene != null ? b.arrive.loadScene : b.scenes && b.scenes[0] && b.scenes[0].scene;
  const sc = state.scenes && state.scenes.find(s => s.num === n);
  if (!sc || !opt('tlGo').checked) { if (opt('tlLook').checked && b.preset) try { worldApplyId(b.preset); } catch { } return; }
  // the island file the game loads at this point (Citadel after the storm, the celebration's second island)
  const alt = b.islandFile && !b.interior && state.isles.get(b.islandFile.replace(/\.ILE$/i, '').toUpperCase());
  if (alt && alt.ile) { if (state.isleShown !== alt) selectIsland(alt.name); if (state.isleShown === alt) { alt.sceneChoice = String(sc.num); redoIslandActors(); } }
  else openScenePlace(sc);
  if (opt('tlLook').checked && b.preset) try { worldApplyId(b.preset); } catch (e) { console.warn('timeline look', e); }
  try { tlApplyWho(b, sc); } catch (e) { console.warn('timeline who', e); }
  try { selectSceneThing({ sc, kind: 'hero' }); } catch { }
  // the view onto where he starts (on an island: the same angle and distance as now)
  if (state.mode === 'isle' && sc.hero) {
    const T = new THREE.Vector3(sc.cubeX * SECTION + sc.hero.x, sc.hero.y, sc.cubeY * SECTION + sc.hero.z), off = camera.position.clone().sub(controls.target);
    if (off.length() > 20000 || off.length() < 500) off.setLength(5000); controls.target.copy(T); camera.position.copy(T).add(off); controls.update();
  }
}
// in a room: the step's gone (and invisible) actors left out, the moved ones at their point
function tlRoomList(sc, list) {
  const R = tl.room; if (!R || R.num !== sc.num) return list;
  const out = [];
  for (const o of list) { const r = R.W.get(o.hero ? 0 : o.index); if (!r) { out.push(o); continue; }
    if (r.res === 'gone' || (r.res === 'there' && r.inv === 1)) continue;
    const p = r.pos !== null && r.pos !== undefined && sc.tracks[r.pos]; out.push(p ? { ...o, x: p[0], y: p[1], z: p[2] } : o); }
  return out;
}
// who's there: the gone ones hidden on the island (or left out of the room), the moved ones at their point, a list in the card
function tlApplyWho(b, sc) {
  const W = tlWho(sc, tl.i), A = isleLayers.actors, ox = sc.cubeX * SECTION, oz = sc.cubeY * SECTION;
  if (state.mode === 'room') { tl.room = { num: sc.num, W }; tl.applied = true; drawRoom(false); } else tl.room = null;
  if (state.mode === 'isle' && A) for (const g of A.children) {
    const u = g.userData; if (!u || !u.actor || u.scene !== sc) continue; const r = W.get(u.actor.hero ? 0 : u.actor.index); if (!r) continue;
    if (r.res === 'gone' || (r.res === 'there' && r.inv === 1)) g.visible = false;
    else if (r.pos !== null && r.pos !== undefined && sc.tracks[r.pos]) { const p = sc.tracks[r.pos]; g.position.set(ox + p[0], p[1], oz + p[2]); }
    tl.applied = true;
  }
  const list = [...W.values()], nm = r => r.a.hero ? 'Twinsen' : actorLabel(r.a).replace(/^\d+ · /, '#' + r.a.index + ' '), rows = (rs, f) => rs.map(r => `<div>${esc(nm(r))}${f ? ' <span class="hint">' + esc(f(r)) + '</span>' : ''}</div>`).join('');
  const there = list.filter(r => r.res === 'there' && r.inv !== 1), gone = list.filter(r => r.res === 'gone'), hid = list.filter(r => r.res === 'there' && r.inv === 1), dep = list.filter(r => r.res === 'depends');
  const likely = list.filter(r => r.likely && r.res !== 'depends').length;
  opt('tlCard').insertAdjacentHTML('beforeend', `<details style="margin-top:4px"${tl.whoOpen ? ' open' : ''} id="tlWho"><summary class="hint" style="cursor:pointer">Who's there in scene ${sc.num}: ${there.length} there · ${gone.length} gone${hid.length ? ' · ' + hid.length + ' hidden' : ''}${dep.length ? ' · ' + dep.length + ' depends' : ''}${likely ? ` (${likely} likely: a variable no step names, taken as 0)` : ''}</summary>
    ${there.length ? `<div class="tl-k" style="margin-top:3px">There</div>${rows(there, r => [r.pos !== null && r.pos !== undefined ? 'at point ' + r.pos : '', r.likely ? 'likely' : ''].filter(Boolean).join(' · '))}` : ''}
    ${gone.length ? `<div class="tl-k" style="margin-top:3px">Gone (hidden on the island)</div>${rows(gone, r => r.why + (r.likely ? ' · likely' : ''))}` : ''}
    ${hid.length ? `<div class="tl-k" style="margin-top:3px">Invisible</div>${rows(hid)}` : ''}
    ${dep.length ? `<div class="tl-k" style="margin-top:3px">Depends (shown)</div>${rows(dep, r => 'on ' + r.why)}` : ''}</details>`);
  opt('tlWho').addEventListener('toggle', e => { tl.whoOpen = e.target.open; });
}
opt('tlBox').addEventListener('toggle', () => {
  if (opt('tlBox').open) { tlLoad(); return; }
  if (!tl.applied) return; tl.applied = false; const wasRoom = !!tl.room; tl.room = null;   // everyone back
  if (state.mode === 'isle' && state.isleShown) redoIslandActors(); else if (state.mode === 'room' && wasRoom) drawRoom(false);
});
opt('tlSlider').addEventListener('input', e => { clearTimeout(tl.t); const i = +e.target.value; tlShow(i, false); tl.t = setTimeout(() => tlShow(i), 350); });
opt('tlPrev').addEventListener('click', () => tlShow(tl.i - 1));
opt('tlNext').addEventListener('click', () => tlShow(tl.i + 1));
opt('tlList').addEventListener('click', e => { const r = e.target.closest('.tl-row'); if (r) tlShow(+r.dataset.i); });
window.addEventListener('keydown', e => { const a = document.activeElement; if (!opt('tlBox').open || !tl.beats || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'range')) return;
  if (e.key === ',' || e.key === '.') { e.preventDefault(); tlShow(tl.i + (e.key === '.' ? 1 : -1)); } });
const findState = { results: [] };
opt('fdKind').innerHTML = FIND_KINDS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
opt('fdKind').addEventListener('change', runFind);
opt('fdQuery').addEventListener('input', () => { clearTimeout(findState.t); findState.t = setTimeout(runFind, 200); });
opt('fdResults').addEventListener('click', e => {
  const row = e.target.closest('.fd-row'); if (!row) return; const r = findState.results[+row.dataset.k]; if (!r) return;
  if (r.go) { r.go(); return; }
  if (r.dial) { openDialogue(r.dial.file, r.dial.num); return; }
  const shown = openScenePlace(r.sc);
  if (r.zone !== undefined) { if (shown && state.mode === 'room') { setTool('zones'); selectZone({ sc: r.sc, index: r.zone }); } else if (shown) { setIsleTool('zones'); selectZone({ sc: r.sc, index: r.zone }); } }
  else if (shown || state.mode === 'room' || state.mode === 'isle') { showScripts(r.sc, r.actor); scriptView.tab = r.kind; renderScripts(); if (r.at !== null) flashLine(r.at); }
  if (!shown) status(`Scene ${r.sc.num} is ${roomOfScene(r.sc.num) >= 0 ? 'indoors: open LBA_BKG.HQR' : `on ${ISLE_NAMES[r.sc.island] || `island ${r.sc.island}`}: open its .ILE and .OBL`} to see it.`);
});

