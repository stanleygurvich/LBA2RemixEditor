/* --- Animation player: keyframe stepping as in ObjectSetInterDep (in place: the
   root step and turn that move the actor through the scene are not applied) --- */
const player = { anim: null, index: -1, last: 0, next: 0, t: 0, playing: true, speed: 1 };
state.anims = [];   // {index, anim} from ANIM.HQR
function playerSeek(frame) {
  const a = player.anim; if (!a) return;
  player.last = Math.min(Math.max(frame, 0), a.nbFrames - 1);
  player.next = player.last + 1 >= a.nbFrames ? a.loop : player.last + 1;
  player.t = 0;
}
function playerAdvance(ms) {
  const a = player.anim; if (!a || a.nbFrames < 2) return;
  player.t += ms;
  for (let guard = 0; guard < 10000; guard++) {
    const dur = a.frames[player.next].time;
    if (dur > 0 && player.t < dur) break;
    player.t = Math.max(player.t - dur, 0);
    player.last = player.next;
    player.next = player.next + 1 >= a.nbFrames ? a.loop : player.next + 1;
    if (a.duration === 0) break;
  }
}
function currentPose() {
  const a = player.anim, b = state.body;
  if (!a || !b) return poseBody(b, null);
  const dur = a.frames[player.next].time;
  return poseBody(b, animGroupsAt(a, player.last, player.next, dur > 0 ? Math.min(Math.max(player.t / dur, 0), 1) : 0));
}
let lastAnimTick = 0;
function tickAnim(now) {
  const dt = lastAnimTick ? Math.min(Math.max(now - lastAnimTick, 0), 250) : 0; lastAnimTick = now;
  if (!player.anim || !state.body || !player.playing || modelEdit.on) return;
  playerAdvance(dt * player.speed);
  applyPose(currentPose());
  updateAnimInfo();
}
function updateAnimInfo() {
  const a = player.anim;
  opt('animFrame').value = a ? player.last : 0;
  opt('animInfo').textContent = a ? `${player.last + 1}/${a.nbFrames}` : '';
}
function setAnim(listIndex) {
  const e = state.anims[listIndex];
  player.anim = e ? e.anim : null; player.index = e ? listIndex : -1;
  opt('animSel').value = String(player.index);
  opt('animFrame').max = player.anim ? player.anim.nbFrames - 1 : 0;
  playerSeek(0);
  if (state.body) applyPose(currentPose());
  updateAnimInfo(); try { animEdUi(); } catch { }
}
function renderAnimList() {
  const ui = opt('animUi'); ui.hidden = !state.anims.length; opt('animHint').hidden = !!state.anims.length;
  if (!state.anims.length) return;
  const all = opt('animAll').checked, want = state.body ? state.body.groups.length : 0;
  const byHqr = new Map(state.anims.map((e, i) => [e.index, i]));
  // the animations the game pairs with this body: every actor type that uses it (FILE3D)
  const it = state.list[state.selected];
  const bodyIdx = it && /^BODY/i.test(it.archive.name) ? it.entry.index : -1;
  const slots = new Map();   // list index -> slot names
  let actors = [];
  if (state.file3d && bodyIdx >= 0) {
    state.file3d.forEach((a, ai) => { if (a.bodies.some(b => b.body === bodyIdx)) actors.push(ai); });
    for (const ai of actors) for (const { slot, anim } of state.file3d[ai].anims) {
      const li = byHqr.get(anim); if (li === undefined) continue;
      if (!slots.has(li)) slots.set(li, new Set());
      slots.get(li).add(ANIM_SLOTS[slot] || `slot ${slot}`);
    }
  }
  const label = (i, names) => {
    const e = state.anims[i], secs = (e.anim.duration / 1000).toFixed(e.anim.duration < 10000 ? 2 : 1);
    return `${names ? [...names].join(' / ') + ' · ' : ''}ANIM #${e.index} · ${e.anim.nbFrames} keys · ${secs}s`;
  };
  const opts = ['<option value="-1">Rest pose</option>'], listed = new Set();
  if (slots.size) {
    opts.push(`<optgroup label="Used with this model (actor type${actors.length > 1 ? 's' : ''} ${actors.slice(0, 6).join(', ')}${actors.length > 6 ? '…' : ''})">`);
    [...slots.keys()].sort((x, y) => state.anims[x].index - state.anims[y].index)
      .forEach(i => { opts.push(`<option value="${i}">${esc(label(i, slots.get(i)))}</option>`); listed.add(i); });
    opts.push('</optgroup>');
  }
  if (all || !slots.size) {
    // without a pairing, fall back to animations with this body's bone count
    const rest = state.anims.map((_, i) => i).filter(i => !listed.has(i) && (all || state.anims[i].anim.nbGroups === want));
    if (rest.length) {
      opts.push(`<optgroup label="${all ? 'All other animations' : 'Same bone count (no pairing found)'}">`);
      rest.forEach(i => { opts.push(`<option value="${i}">${esc(label(i))}</option>`); listed.add(i); });
      opts.push('</optgroup>');
    }
  }
  opt('animSel').innerHTML = opts.join('');
  opt('animSel').title = `${listed.size} of ${state.anims.length} animations listed · ← → to step through them`;
  let pick = -1;
  if (player.index >= 0) pick = listed.has(player.index) ? player.index : (listed.size ? +opt('animSel').options[1].value : -1);
  setAnim(pick);
}
function stepAnim(dir) {
  const vals = [...opt('animSel').options].map(o => +o.value);
  const k = vals.indexOf(player.index);
  const nk = Math.min(Math.max(k + dir, 0), vals.length - 1);
  if (nk !== k) setAnim(vals[nk]);
}

const opt = id => document.getElementById(id);
opt('animSel').addEventListener('change', e => setAnim(+e.target.value));
opt('animAll').addEventListener('change', renderAnimList);
opt('animSpeed').addEventListener('change', e => { player.speed = +e.target.value; });
opt('animPlay').addEventListener('click', () => { player.playing = !player.playing; opt('animPlay').textContent = player.playing ? 'Pause' : 'Play'; });
opt('animFrame').addEventListener('input', e => {
  player.playing = false; opt('animPlay').textContent = 'Play';
  playerSeek(+e.target.value); if (state.body) applyPose(currentPose()); updateAnimInfo();
});
function applyToggles() {
  uniforms.uAuthentic.value = opt('optAuth').checked ? 1 : 0;
  if (layers.wire) layers.wire.visible = opt('optWire').checked;
  if (layers.bones) layers.bones.visible = opt('optBones').checked;
  if (layers.box) layers.box.visible = opt('optBox').checked;
  if (layers.extras) layers.extras.visible = opt('optExtras').checked;
  controls.autoRotate = opt('optSpin').checked && state.mode !== 'isle';
  if (isleLayers.wire) isleLayers.wire.visible = opt('optWire').checked;
  if (isleLayers.boxes) isleLayers.boxes.visible = opt('optBox').checked;
  if (isleLayers.objects) isleLayers.objects.visible = opt('optObjs').checked;
  if (isleLayers.kits) isleLayers.kits.visible = opt('optObjs').checked;
  if (isleLayers.sea) { isleLayers.sea.visible = opt('optSea').checked; isleLayers.sky.visible = opt('optSea').checked && !enhU.uAtmo.value; }
  groundUniforms.uFogOn.value = opt('optFog').checked ? 1 : 0;
  if (isleLayers.actors) isleLayers.actors.visible = opt('optActors').checked;
  if (isleLayers.zones) isleLayers.zones.visible = opt('optZones').checked;
  if (isleLayers.tracks) isleLayers.tracks.visible = opt('optTracks').checked;
  if (state.isleShown) {
    const s = state.isleShown.parsed.sections;   // the game sets fog per section; use the widest
    groundUniforms.uFog.value.set(Math.min(...s.map(x => x.info.startFog)), Math.max(...s.map(x => x.info.clipFar)));
  }
  opt('pageView').hidden = !opt('optPage').checked;
  drawPageView();
}
// Texture page at 2x with the current model's UV outlines (yellow = colour-keyed "inc" faces)
const pageCtx = opt('pageView').getContext('2d'), pageImg = pageCtx.createImageData(256, 256);
const pageTmp = document.createElement('canvas'); pageTmp.width = pageTmp.height = 256;
function drawPageView() {
  if (opt('pageView').hidden) return;
  const isle = state.mode === 'isle' && state.isleShown;
  const pg = isle ? isle.parsed.ground : state.livePage || state.page, P = isle ? isle.colours.pal : state.palette;
  pageCtx.fillStyle = '#000'; pageCtx.fillRect(0, 0, 512, 512);
  if (pg) {
    for (let i = 0; i < 65536; i++) { const c = pg[i] * 3; pageImg.data[i * 4] = P[c]; pageImg.data[i * 4 + 1] = P[c + 1]; pageImg.data[i * 4 + 2] = P[c + 2]; pageImg.data[i * 4 + 3] = 255; }
    pageTmp.getContext('2d').putImageData(pageImg, 0, 0);
    pageCtx.imageSmoothingEnabled = false; pageCtx.drawImage(pageTmp, 0, 0, 512, 512);
  }
  const b = state.body; if (!b || isle) return;
  pageCtx.lineWidth = 1;
  for (const p of b.polys) {
    if (!p.uv) continue;
    const t = b.textures[p.tex]; if (!t) continue;
    const ox = t.offset & 255, oy = t.offset >> 8, n = p.quad ? 4 : 3;
    // the face's UVs wrapped into its tile, as the repeat mask does
    const us = [], vs = []; for (let k = 0; k < n; k++) { us.push(p.uv[k * 2] / 256); vs.push(p.uv[k * 2 + 1] / 256); }
    const du = Math.floor(Math.min(...us) / (t.maskU + 1)) * (t.maskU + 1), dv = Math.floor(Math.min(...vs) / (t.maskV + 1)) * (t.maskV + 1);
    pageCtx.strokeStyle = (p.rtype >= 12 && p.rtype <= 15) || p.rtype >= 20 ? 'rgba(255,220,0,.9)' : 'rgba(0,255,120,.9)';
    pageCtx.beginPath();
    for (let k = 0; k <= n; k++) { const kk = k % n; const x = (ox + us[kk] - du) * 2, y = (oy + vs[kk] - dv) * 2; k ? pageCtx.lineTo(x, y) : pageCtx.moveTo(x, y); }
    pageCtx.stroke();
  }
  const used = new Set(b.polys.filter(p => p.tex !== undefined).map(p => p.tex));
  pageCtx.strokeStyle = 'rgba(255,80,200,.9)';
  for (const i of used) { const t = b.textures[i]; if (t) pageCtx.strokeRect((t.offset & 255) * 2 + .5, (t.offset >> 8) * 2 + .5, (t.maskU + 1) * 2 - 1, (t.maskV + 1) * 2 - 1); }
}
['optAuth', 'optWire', 'optBones', 'optBox', 'optExtras', 'optSpin', 'optPage', 'optObjs', 'optSea', 'optFog'].forEach(id => opt(id).addEventListener('change', applyToggles));
opt('optActors').addEventListener('change', () => { if (state.mode === 'room') { isoView.pick = null; drawRoom(false); } else applyToggles(); });
['optZones', 'optTracks'].forEach(id => opt(id).addEventListener('change', () => { if (state.mode === 'room') paintIso(); else applyToggles(); }));
opt('isleSceneSel').addEventListener('change', e => { const isle = state.isleShown; if (!isle) return; isle.sceneChoice = e.target.value; redoIslandActors(); });
function redoIslandActors() {
  const isle = state.isleShown;
  for (const k of ['actors', 'zones', 'tracks']) if (isleLayers[k]) { islandRoot.remove(isleLayers[k]); if (k !== 'actors') isleLayers[k].geometry.dispose(); isleLayers[k] = null; }
  if (isleLayers.pick) { islandRoot.remove(isleLayers.pick); isleLayers.pick = null; }
  state.isPick = null;
  isle.actorStats = addIslandActors(isle); applyToggles(); if (typeof applyHidden === 'function') applyHidden(); showIsleInfo();
  const A = isle.actorStats; status(`${isle.name} · ${A.scenes} scene${A.scenes === 1 ? '' : 's'} · ${A.models} actor models${A.sprites ? `, ${A.sprites} markers` : ''}`);
}
opt('sceneSel').addEventListener('change', e => { if (e.target.value === '') return; isoView.sceneNum = +e.target.value; isoView.pick = null; drawRoom(false); });
opt('resetBtn').addEventListener('click', () => { if (state.mode === 'room') { fitRoom(); paintIso(); } else if (state.mode === 'isle') frameIsland(); else if (state.body) frameModel(state.body); });

function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
  camera.aspect = w / Math.max(h, 1); camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(view); resize();
{ const sel = document.getElementById('optPx'); sel.value = quality.name;
  sel.addEventListener('change', () => {
    const q = QUALITY[sel.value] ? sel.value : 'high'; Object.assign(quality, QUALITY[q], { name: q }); try { localStorage.setItem('lba2.quality', q); } catch { }
    pxCfg.cap = quality.px; lightCfg.size = quality.shadow; renderer.setPixelRatio(Math.min(devicePixelRatio, pxCfg.cap)); resize();
    status(`Quality: ${sel.options[sel.selectedIndex].text}.`);
  }); }
// Photo mode: the editor's own drawings are left out of the picture (only while it is drawn; they stay as they were)
const photo = { on: false, t: 0 };
function photoOverlays() {
  const L = [];
  const add = o => { if (o && o.isObject3D && o.visible) L.push(o); };
  for (const f of [() => isleLayers.pick, () => isleLayers.boxes, () => isleLayers.zones, () => isleLayers.tracks, () => isleEdit.helper, () => isleEdit.ghost, () => isleEdit.ring,
    () => sceneEdit.helper, () => zoneEdit.helper, () => gizmo, () => isleGizmo, () => lightEdit.marker, () => lightIcons.points, () => msel.helpers, () => kitEdit.ghost,
    () => kitEdit.partGhost, () => magnetGuide, () => grid, () => vertexLayer]) { try { add(f()); } catch { } }
  try { (kitEdit.helper || []).forEach(add); } catch { }
  for (const o of islandRoot.children) if (o.type === 'BoxHelper' || (o.isLine && o.material && o.material.depthTest === false)) add(o);
  for (const o of L) o.visible = false;
  return L;
}
function setPhoto(on) {
  photo.on = on; document.body.classList.toggle('photo', on);
  let h = document.getElementById('photoHint'); if (!h) { h = document.createElement('div'); h.id = 'photoHint'; document.body.appendChild(h); }
  if (on) { h.textContent = 'Photo mode · P or Esc to come back'; h.classList.add('on'); clearTimeout(photo.t); photo.t = setTimeout(() => h.classList.remove('on'), 1800); }
  else { h.classList.remove('on'); clearTimeout(photo.t); }
  const vm = document.getElementById('viewMenu'); if (vm) vm.open = false;
}
window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName) || (document.activeElement && document.activeElement.isContentEditable)) return;
  if ((e.key === 'p' || e.key === 'P') && !e.repeat && !(typeof play === 'object' && play && play.on)) { setPhoto(!photo.on); e.preventDefault(); e.stopImmediatePropagation(); }
  else if (e.key === 'Escape' && photo.on) { setPhoto(false); e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
document.getElementById('photoBtn').addEventListener('click', () => setPhoto(true));
