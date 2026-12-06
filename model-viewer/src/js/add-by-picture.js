/* --- Adding by picture: every model of the island's .OBL drawn small (in the game's own shading, as the file has it),
   with how many are already on the island. Pick one, then click where it goes (on the island, or in the open kit). --- */
var mThumbs = { isle: null, url: new Map(), rt: null };
function modelThumbs(isle, ns) {
  if (mThumbs.isle !== isle) { mThumbs.isle = isle; mThumbs.url.clear(); }
  const todo = ns.filter(n => !mThumbs.url.has(n)); if (!todo.length) return;
  const S = 80, rt = mThumbs.rt || (mThumbs.rt = new THREE.WebGLRenderTarget(S, S)), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 1, 400000);
  const keep = { enh: enhU.uEnh.value, atmo: enhU.uAtmo.value, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), rt: renderer.getRenderTarget() };
  enhU.uEnh.value = 0; enhU.uAtmo.value = 0; renderer.setClearColor(new THREE.Color().setRGB(35 / 255, 39 / 255, 47 / 255, THREE.LinearSRGBColorSpace), 1);   // stored as is: the panel's colour
  const buf = new Uint8Array(S * S * 4), cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d'), img = cx.createImageData(S, S), dir = new THREE.Vector3(1, 0.8, 1.2).normalize();
  try {
    for (const n of todo) {
      const bm = isleBody(isle, n); if (!bm) continue;
      const g = new THREE.Group(); for (let k = 0; k < 2; k++) if (bm.g[k]) g.add(new THREE.Mesh(bm.g[k], isleObjMat[k]));
      const b = bm.body.header.bbox, c = new THREE.Vector3((b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2);
      const r = Math.max(Math.hypot(b[1] - b[0], b[3] - b[2], b[5] - b[4]) / 2, 50), dist = r / Math.sin(THREE.MathUtils.degToRad(15));
      cam.position.copy(c).addScaledVector(dir, dist); cam.near = Math.max(1, dist - r * 2); cam.far = dist + r * 2; cam.lookAt(c); cam.updateProjectionMatrix();
      sc.add(g); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf); sc.remove(g);
      for (let y = 0; y < S; y++) img.data.set(buf.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
      for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
      cx.putImageData(img, 0, 0); mThumbs.url.set(n, cv.toDataURL());
    }
  } finally { renderer.setRenderTarget(keep.rt); renderer.setClearColor(keep.cc, keep.ca); enhU.uEnh.value = keep.enh; enhU.uAtmo.value = keep.atmo; }
}
const mpState = { forKit: false };
function openModelPick(forKit) {   // (the build menu is the one picker now)
  const isle = state.isleShown; if (!isle) return;
  if (!isle.obl) { status(`Open ${isle.name}.OBL (models) too: its models are what you add.`, true); return; }
  mpState.forKit = !!forKit; mpState.swap = false;
  bbPick(forKit && kitEdit.open ? 'Pick a model: it goes into the kit where you click' : 'Pick a model: then click where it goes', ['models'], it => startAdding(it.id));
}
function placeModelPick() {   // above the Objects bar (its button is there), or in the middle of the view
  const m = opt('modelPick'), b = opt('objBar').getBoundingClientRect(), v = view.getBoundingClientRect(), w = m.offsetWidth || 430, h = m.offsetHeight || 400;
  const left = (b.width ? b.left + b.width / 2 : v.left + v.width / 2) - w / 2, top = b.width ? b.top - h - 8 : v.top + 60;
  m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, left)) + 'px'; m.style.top = Math.max(8, Math.min(window.innerHeight - h - 8, top)) + 'px';
}
function renderModelPick() {
  const isle = state.isleShown; if (!isle || !isle.obl) return;
  const f = opt('mpFilter').value.trim(), counts = new Map();
  for (const s of isle.parsed.sections) for (const d of s.decors) counts.set(d.body, (counts.get(d.body) || 0) + 1);
  const ns = []; for (let n = 0; n < isle.obl.length; n++) if ((!f || String(n).startsWith(f)) && isleBody(isle, n)) ns.push(n);
  modelThumbs(isle, ns);
  opt('mpTitle').textContent = mpState.forKit ? 'Add a part to the kit' : `Add an object · ${ns.length} model${ns.length === 1 ? '' : 's'}`;
  opt('mpGrid').innerHTML = ns.map(n => {
    const bm = isleBody(isle, n), c = counts.get(n) || 0, added = isle.obl[n].added;
    return `<div class="mp-cell${isleEdit.adding && n === isleEdit.addModel ? ' on' : ''}" data-n="${n}" title="Model ${n}${added ? ' (added here)' : ''} · ${bm.body.header.nb_points} points · ${bm.body.polys.length} faces · ${c ? c + ' on the island' : 'not on the island'}">`
      + `<img src="${mThumbs.url.get(n) || ''}" alt=""><div>#${n}${c ? ` <span class="mp-n">×${c}</span>` : ''}${added ? ' <span class="mp-n">new</span>' : ''}</div></div>`;
  }).join('') || '<div class="muted" style="padding:8px">No model starts with that number.</div>';
}
function startAdding(n) {
  opt('modelPick').hidden = true;
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  isleEdit.addModel = n; isleEdit.adding = true; removeGhost(); updateIsleUi();
  status(kitEdit && kitEdit.open ? `Click where model ${n} goes in the kit (Shift+click keeps adding; Esc stops).` : `Click the ground where model ${n} goes (Shift+click keeps adding; Esc stops).`);
}
// adding into the open kit: where you click (on the ground, an object or the kit itself)
function kitAddAt(e) {
  const hit = raycaster.intersectObjects([isleLayers.kits, isleLayers.objects, isleLayers.terrain].filter(Boolean), true)[0]; if (!hit) return;
  const p = hit.point.clone(); if (moveCfg.grid) { p.x = Math.round(p.x / moveCfg.size) * moveCfg.size; p.z = Math.round(p.z / moveCfg.size) * moveCfg.size; }
  addKitPart(p, isleEdit.addModel, null, placeBeta(), null);
  if (!e.shiftKey) { isleEdit.adding = false; removeGhost(); updateIsleUi(); }
}
opt('mpGrid').addEventListener('click', e => { const c = e.target.closest('.mp-cell'); if (c) startAdding(+c.dataset.n); });
opt('mpFilter').addEventListener('input', renderModelPick);
opt('mpFilter').addEventListener('keydown', e => { if (e.key === 'Enter') { const c = opt('mpGrid').querySelector('.mp-cell'); if (c) startAdding(+c.dataset.n); } });
opt('mpClose').addEventListener('click', () => { opt('modelPick').hidden = true; });
opt('modelPick').addEventListener('keydown', e => { if (e.key === 'Escape') { opt('modelPick').hidden = true; e.stopPropagation(); } });
document.addEventListener('pointerdown', e => { const m = opt('modelPick'); if (!m.hidden && !m.contains(e.target) && !e.target.closest('#ipAdd, #kpAdd')) m.hidden = true; });
window.addEventListener('keydown', e => { if (e.key === 'Escape' && !opt('modelPick').hidden) opt('modelPick').hidden = true; });
opt('kpAdd').addEventListener('click', () => openModelPick(true));

