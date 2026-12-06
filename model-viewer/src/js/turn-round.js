/* --- Turning round what is picked (View: Turn round what's picked): picking an object, a kitbash or an actor glides the
   point the view turns round onto its middle (the camera stays where it is: the view turns to it, in a third of a
   second), so right-drag turns round it and the wheel zooms to it. Nothing picked: the view behaves as before. --- */
var orbitSel = { on: false, key: null, glide: null };   // (off unless ticked: the user found the snap jarring)
try { orbitSel.on = localStorage.getItem('lba2.orbitSel') === '1'; } catch { }
function orbitPick() {
  if (state.mode !== 'isle' || (typeof play === 'object' && play && play.on)) return null;
  if (typeof kitEdit === 'object' && kitEdit && kitEdit.sel && kitEdit.groupOf) { const g = kitEdit.groupOf.get(kitEdit.sel.id); if (g) return ['kit:' + kitEdit.sel.id, g]; }
  if (isleEdit.sel && isleEdit.groupOf) { const g = isleEdit.groupOf.get(isleEdit.sel); if (g) return ['obj', g, isleEdit.sel]; }
  const ss = typeof sceneEdit === 'object' && sceneEdit && sceneEdit.sel;
  if (ss && (ss.kind === 'actor' || ss.kind === 'hero') && isleLayers.actors) {
    const g = isleLayers.actors.children.find(c => c.userData && c.userData.actor && c.userData.scene === ss.sc && (ss.kind === 'hero' ? c.userData.actor.hero : c.userData.actor.index === ss.index && !c.userData.actor.hero));
    if (g) return ['actor:' + ss.sc.num + ':' + (ss.kind === 'hero' ? 'h' : ss.index), g];
  }
  return null;
}
function orbitSelFrame(now) {
  if (!orbitSel) return;
  const pk = orbitSel.on ? orbitPick() : null, key = pk ? (pk[2] ? pk[2] : pk[0]) : null;   // (an object: itself, so picking another copy glides again)
  if (key !== orbitSel.key) {
    orbitSel.key = key; orbitSel.glide = null;
    if (pk) { const box = new THREE.Box3().setFromObject(pk[1]); if (!box.isEmpty()) orbitSel.glide = { from: controls.target.clone(), to: box.getCenter(new THREE.Vector3()), t0: now }; }
  }
  const G = orbitSel.glide; if (!G) return;
  const u = Math.min((now - G.t0) / 330, 1), f = u * u * (3 - 2 * u);
  controls.target.copy(G.from).lerp(G.to, f);
  if (u >= 1) orbitSel.glide = null;
}
opt('optOrbitSel').checked = orbitSel.on;
opt('optOrbitSel').addEventListener('change', e => { orbitSel.on = e.target.checked; orbitSel.key = null; try { localStorage.setItem('lba2.orbitSel', orbitSel.on ? '1' : '0'); } catch { } });

function isleNearFrame() {
  if (state.mode !== 'isle' || !state.isleShown || !state.isleShown.parsed) return;
  const c = camera.position, g = groundHeight(state.isleShown.parsed, c.x, c.z), h = c.y - Math.max(g ?? -1e9, Y_SEA);
  const n = Math.max(20, Math.min(800, h * 0.12));
  if (Math.abs(n - camera.near) > camera.near * 0.08) { camera.near = n; camera.updateProjectionMatrix(); }
}
function frameIsland() {
  const box = new THREE.Box3();
  if (isleLayers.terrain) for (const m of isleLayers.terrain.children) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); }
  if (box.isEmpty()) return;
  const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() * 0.5;
  controls.target.copy(c);
  camera.position.copy(c).add(new THREE.Vector3(0.0, 0.75, 1).normalize().multiplyScalar(r * 1.5));
  camera.near = 20; camera.far = r * 20; camera.updateProjectionMatrix();
  controls.update();
}

function showIsleInfo() {
  const isle = state.isleShown; if (!isle) return;
  const P = isle.parsed, st = isle.stats, conditional = P.sections.reduce((n, s) => n + s.decors.filter(d => d.numvar).length, 0);
  const ids = P.sections.map(s => `${s.cx},${s.cz}`).join(' · ');
  const bodies = new Set(P.sections.flatMap(s => s.decors.map(d => d.body)));
  const rows = [
    ['Island', esc(isle.name)],
    ['Files', `${esc(isle.ileName)} <span class="muted">(level)</span>${isle.oblName ? ' + ' + esc(isle.oblName) + ' <span class="muted">(models)</span>' : ' <span class="muted">(no .OBL: models)</span>'}`],
    ['Colours', esc(isle.colours.src)],
    ['Sections', `${P.sections.length} of 16×16 <span class="muted">(${ids})</span>`],
    ['Ground', `${st.tris.toLocaleString()} triangles`],
    ['Objects', `${st.decors} placed, ${bodies.size} different models${conditional ? ` · ${conditional} appear or vanish with game progress` : ''}`],
    ...(isle.actorStats ? [['Actors', `${isle.actorStats.models + isle.actorStats.sprites + isle.actorStats.spriteCount} from ${isle.actorStats.scenes} scene${isle.actorStats.scenes === 1 ? '' : 's'} <span class="muted">(pick scenes in View ▾)</span>`]] : []),
  ];
  const pick = state.isPick ? `<h2 style="margin-top:8px">Picked</h2><table>${state.isPick.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`
    : '<div class="muted" style="margin-top:8px">Click the ground or an object to inspect it.</div>';
  document.getElementById('info').innerHTML = `<h2>Island</h2><table>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>${pick}`;
}

// Click to inspect: the nearest object or ground triangle under the cursor
const raycaster = new THREE.Raycaster(), pickNdc = new THREE.Vector2(); raycaster.layers.enable(9);   // (9: things not drawn but still picked: a turning light's own self)
let pickDown = null;
renderer.domElement.addEventListener('pointerdown', e => { pickDown = gzAxisRecent(e) !== null ? null : [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!pickDown || state.mode !== 'isle' || e.button !== 0 || (play && play.on) || (isleEdit.tool !== 'look' && isleEdit.tool !== 'lights')) return;
  if (Math.hypot(e.clientX - pickDown[0], e.clientY - pickDown[1]) > 4) return;
  const r = renderer.domElement.getBoundingClientRect();
  pickNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pickNdc, camera);
  const targets = [];
  if (isleLayers.objects && isleLayers.objects.visible) targets.push(isleLayers.objects);
  if (isleLayers.actors && isleLayers.actors.visible) targets.push(isleLayers.actors);
  if (isleLayers.terrain) targets.push(isleLayers.terrain);
  const hit = raycaster.intersectObjects(targets, true)[0];
  if (isleLayers.pick) { islandRoot.remove(isleLayers.pick); isleLayers.pick = null; }
  if (lightEdit.on) { editLightClick(hit, e); return; }
  if (lampCfg.picking) { pickIsleLamp(hit); return; }
  state.isPick = hit ? describePick(hit) : null;
  showIsleInfo();
});
function describePick(hit) {
  let o = hit.object; while (o && !o.userData.decor && !o.userData.section && !o.userData.actor) o = o.parent;
  if (!o) return null;
  if (o.userData.actor) {
    const helper = new THREE.BoxHelper(o, 0xffd060); isleLayers.pick = helper; islandRoot.add(helper);
    if (scriptView.open) { scriptView.scene = o.userData.scene; scriptView.actor = o.userData.actor.hero ? 0 : o.userData.actor.index; renderScripts(); }
    return actorRows(o.userData.scene, o.userData.actor).concat([['Section', `${o.userData.scene.cubeX},${o.userData.scene.cubeY}`]]);
  }
  const sec = o.userData.section;
  if (o.userData.decor) {
    const d = o.userData.decor, bm = state.isleShown.bodies.get(d.body);
    const helper = new THREE.BoxHelper(o, 0xffd060); isleLayers.pick = helper; islandRoot.add(helper);
    const vis = d.numvar ? (d.numvar < 0 ? `hidden until game variable ${-d.numvar} is set` : `removed once game variable ${d.numvar} is set`) : 'always';
    return [['What', `Object ${d.index} in section ${sec.cx},${sec.cz}`],
      ['Model', `${d.body} of ${esc(state.isleShown.name)}.OBL <span class="muted">(models)</span>${bm ? ` · ${bm.body.header.nb_points} points · ${bm.body.polys.length} polys` : ''}`],
      ['Position', `${d.x}, ${d.y}, ${d.z} <span class="muted">(in section)</span>`],
      ['Turn', `${d.beta} <span class="muted">(${Math.round(d.beta * 360 / 4096)}°)</span>`],
      ['Shown', vis],
      ['Ground code', d.codeJeu ? `${d.codeJeu}${GROUND_CODES[d.codeJeu] ? ' · ' + GROUND_CODES[d.codeJeu] : ''}` : 'none']];
  }
  const g = hit.object.geometry, ti = hit.faceIndex;
  if (!g.userData.words || ti === undefined) return null;
  const w = g.userData.words[ti], sq = g.userData.squares[ti] >> 1, half = g.userData.squares[ti] & 1;
  const x = sq % 64, z = Math.floor(sq / 64), cj = (w >>> 12) & 15;
  const helper = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(g.attributes.position.array.slice(ti * 9, ti * 9 + 9), 3)),
    new THREE.MeshBasicMaterial({ color: 0xffd060, wireframe: true, depthTest: false }));
  helper.renderOrder = 20; isleLayers.pick = helper; islandRoot.add(helper);
  const tex = (w >>> 4) & 3, col = (w >>> 6) & 3;
  return [['What', `Ground in section ${sec.cx},${sec.cz} · square ${x},${z} · half ${half}`],
    ['Height', `${Math.round(hit.point.y)}`],
    ['Texture', `${TEX_MODES[tex]}${tex ? ` · UV set ${w >>> 19}` : ''}`],
    ['Colour', `${COL_MODES[col]}${col ? ` · bank ${w & 15}` : ''}`],
    ['Ground code', cj ? `${cj}${GROUND_CODES[cj] ? ' · ' + GROUND_CODES[cj] : ''}` : 'none'],
    ['Footsteps', `sound ${(w >>> 8) & 15}`], ['Blocked', (w >>> 17) & 1 ? 'yes: no walking on this triangle' : 'no'],
    ['Diagonal', (w >>> 16) & 1 ? 'Sens 1' : 'Sens 0']];
}

// the shaders an island needs, built in the background (KHR_parallel_shader_compile): the page stays free meanwhile, and the
// view is drawn once they are ready (at most 10 s later, whatever happens)
const warm = { busy: false, t0: 0, n: 0, again: false };
function warmShaders() {
  if (typeof renderer.compile !== 'function') return;
  if (warm.busy) { warm.again = true; return; }   // (what was added meanwhile: built next)
  warm.busy = true; warm.again = false; warm.t0 = performance.now(); const my = ++warm.n;
  let mats = null; try { mats = renderer.compile(scene, camera); } catch { }
  if (!(mats instanceof Set)) { warm.busy = false; return; }
  const props = renderer.properties;
  const check = () => {
    if (warm.n !== my || !warm.busy) return;
    for (const m of mats) { const p = props.get(m).currentProgram; if (!p || typeof p.isReady !== 'function' || p.isReady()) mats.delete(m); }   // (ready, or thrown away)
    if (!mats.size || performance.now() - warm.t0 > 10000) { warm.busy = false; if (warm.again) warmShaders(); return; }
    setTimeout(check, 10);
  };
  check();
}
function selectIsland(name) {
  const isle = state.isles.get(name); if (!isle || !isle.ile) return;
  try { showIsland(isle); warmShaders(); } catch (err) { status(`${name}: ${err.message}`, true); }
  if (typeof renderEntries === 'function') renderEntries();
}

