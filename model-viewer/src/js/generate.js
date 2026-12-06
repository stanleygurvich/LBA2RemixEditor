/* --- Generate land: a whole piece of island from a seed and a few knobs. parts/terrain-gen.js makes it (heights and a
   ground kind for every square), parts/terrain-apply.js lays it in (every copy of each height, the ground painted as the
   game lays it, edges softened, light from the slopes). A live map of it as you turn the knobs, its outline on the sea
   where it will land: centred where you opened it (a right-click on open water, or the middle of the view). It never
   touches the island's own sections. One undo step; Again rolls a new seed in its place. --- */
const gen = { open: false, at: null, o: null, g: null, t: 0, last: null, box: null, loaded: null };
const GEN_GROUPS = [
  ['Shape', [['radius', 'Land', 0.25, 0.48, 0.01, 'How much of the area is land'], ['aspect', 'Stretch', 0.7, 1.6, 0.05, 'Round, or drawn out long'], ['turn', 'Heading', 0, 3.14, 0.05, 'Which way it lies'],
    ['warp', 'Ragged coast', 0, 1, 0.05, 'A smooth shore, or coves and points'], ['coves', 'Bays', 0, 6, 1, 'Deep bays biting into it']]],
  ['Height', [['peak', 'Height', 1500, 10000, 100, 'The main hill\'s height (Twinsen is 1240)'], ['hills', 'Hills', 0, 8, 1, 'Smaller hills about the main one'], ['plateau', 'Plateau', 0.4, 1, 0.02, 'The main hill\'s top cut flat this far up (1: a peak)'], ['roll', 'Roll', 0, 1200, 20, 'Rolling bumps over the land']]],
  ['Terraces', [['step', 'Terrace height', 300, 1200, 10, 'From one tread to the next'], ['riser', 'Riser', 0.05, 0.4, 0.01, 'How much of each step is the steep wall (less: sheerer walls, wider treads)'], ['wobble', 'Edge wander', 0, 0.8, 0.05, 'How much the terrace edges wander off the contour'], ['fields', 'Fields', 0, 0.6, 0.02, 'Treads tilled to dirt']]],
  ['Rocks', [['pillars', 'Needles', 0, 12, 1, 'Karst needles standing on the land'], ['stacks', 'Sea stacks', 0, 12, 1, 'Needles standing out in the sea'], ['pillarH', 'Needle height', 2000, 10000, 100, ''], ['cliffs', 'Cliffs', 0, 1, 0.05, 'One side of the island a sheer cliff into the sea'], ['cliffH', 'Cliff height', 500, 4000, 50, '']]],
  ['Water, paths, plants', [['beach', 'Beach', 2, 12, 1, 'Beach width, in squares'], ['lagoon', 'Lagoon', 0, 1, 1, 'An inner lagoon, a channel out to the sea'], ['lagoonR', 'Lagoon size', 6, 22, 1, ''], ['path', 'Path', 0, 1, 1, 'A path from the beach up to the high ground'],
    ['plants', 'Plants', 0, 2, 0.1, 'How thickly trees and bushes grow: lining the terrace lips, in groves, round the lagoon, on the needles (0: none)']]],
];
const GEN_PLANTS = { CITADEL: { trees: '0, 1', bushes: '6', palms: '4' } };   // each island's own trees and bushes, to start with
const GEN_COL = { none: [34, 58, 92], sand: [214, 192, 130], grass: [78, 140, 58], dirt: [134, 92, 56], rock: [146, 144, 140], shallow: [84, 140, 176] };
function genLoad() {
  if (window.TerrainGen && window.terrainApply) return Promise.resolve();
  return gen.loaded || (gen.loaded = Promise.all(['parts/terrain-gen.js', 'parts/terrain-apply.js'].map(src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src + '?' + Date.now(); s.onload = ok; s.onerror = () => no(new Error('could not load ' + src)); document.head.appendChild(s); }))));
}
function genSettings() {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('lba2.gen') || '{}'); } catch (e) { saved = {}; }
  const isle = state.isleShown && state.isleShown.name, own = GEN_PLANTS[isle] || { trees: '', bushes: '', palms: '' };
  return { ...TerrainGen.DEF, treeModels: own.trees, bushModels: own.bushes, palmModels: own.palms, ...saved };
}
function genKeep() { try { localStorage.setItem('lba2.gen', JSON.stringify(gen.o)); } catch (e) { /* (a private window: not kept) */ } }
function genBuild() {
  const el = document.createElement('div'); el.id = 'genPanel'; el.hidden = true;
  el.innerHTML = `<div class="gn-head"><b>Generate land</b><span id="gnWhere" class="muted"></span><button id="gnClose" title="Close (Esc)">&#10005;</button></div>
    <canvas id="gnMap" width="192" height="192" title="The land it will make: sand, grass, fields, rock, water"></canvas>
    <div class="gn-row"><span>Seed</span><input type="number" id="gnSeed" min="0" max="999999" step="1"><button id="gnDice" title="A new seed">&#9861;</button>
      <select id="gnSize" title="How big an area, in sections (a section is 64 squares a side; Citadel is about 3 by 3)"><option value="2">2 × 2</option><option value="3">3 × 3</option><option value="4">4 × 4</option></select></div>
    <div id="gnKnobs"></div>
    <div class="gn-row" title="The island's own models planted as trees and as bushes (numbers in its .OBL, comma between)"><span>Trees</span><input type="text" id="gnTrees" placeholder="models"><span>Bushes</span><input type="text" id="gnBushes" placeholder="models"><span>Palms</span><input type="text" id="gnPalms" placeholder="models"></div>
    <div id="gnStats" class="muted"></div>
    <div class="gn-btns"><button id="gnApply" class="primary" title="Lay it into the island (one undo step)">Generate</button><button id="gnAgain" title="Undo the last one and lay a new seed in its place">Again</button><button id="gnReset" title="Every knob back to its default">Defaults</button></div>`;
  const pane = document.querySelector('.dock-pane[data-pane="edit"]');
  if (pane) { pane.prepend(el); if (typeof uiShell === 'object') uiShell.panels = null; } else document.body.appendChild(el);   // (the dock finds its panels again)
  const K = el.querySelector('#gnKnobs');
  K.innerHTML = GEN_GROUPS.map(([g, ks], gi) => `<details class="gn-sec"${gi < 3 ? ' open' : ''}><summary>${g}</summary>${ks.map(([k, label, mn, mx, st, tip]) =>
    mx === 1 && st === 1 ? `<label class="gn-k" title="${tip}"><span>${label}</span><input type="checkbox" data-k="${k}"></label>`
      : `<label class="gn-k" title="${tip}"><span>${label}</span><input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${st}"><b data-v="${k}"></b></label>`).join('')}</details>`).join('');
  K.addEventListener('input', e => { const i = e.target.closest('input[data-k]'); if (!i) return; const k = i.dataset.k; gen.o[k] = i.type === 'checkbox' ? i.checked : +i.value; genShowVals(); genKeep(); genPreviewSoon(); });
  for (const [id, k] of [['#gnTrees', 'treeModels'], ['#gnBushes', 'bushModels'], ['#gnPalms', 'palmModels']]) el.querySelector(id).addEventListener('input', e => { gen.o[k] = e.target.value; genKeep(); });
  el.querySelector('#gnSeed').addEventListener('input', e => { gen.o.seed = Math.max(0, Math.round(+e.target.value || 0)); genKeep(); genPreviewSoon(); });
  el.querySelector('#gnDice').onclick = () => { gen.o.seed = Math.floor(Math.random() * 99999); genSync(); genKeep(); genPreviewSoon(); };
  el.querySelector('#gnSize').onchange = e => { gen.o.nx = gen.o.nz = 64 * +e.target.value; genKeep(); genPreviewSoon(); };
  el.querySelector('#gnClose').onclick = () => genClose();
  el.querySelector('#gnApply').onclick = () => genApply(false);
  el.querySelector('#gnAgain').onclick = () => genApply(true);
  el.querySelector('#gnReset').onclick = () => { const seed = gen.o.seed; gen.o = { ...TerrainGen.DEF, seed }; genSync(); genKeep(); genPreviewSoon(); };
  el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); genClose(); } });
  return el;
}
function genShowVals() { for (const b of document.querySelectorAll('#genPanel b[data-v]')) { const v = gen.o[b.dataset.v]; b.textContent = Math.abs(v) >= 100 || Number.isInteger(v) ? Math.round(v) : (+v).toFixed(2); } }
function genSync() {
  const el = opt('genPanel'); if (!el) return;
  for (const i of el.querySelectorAll('input[data-k]')) { const v = gen.o[i.dataset.k]; if (i.type === 'checkbox') i.checked = !!v; else i.value = +v; }
  el.querySelector('#gnTrees').value = gen.o.treeModels ?? ''; el.querySelector('#gnBushes').value = gen.o.bushModels ?? ''; el.querySelector('#gnPalms').value = gen.o.palmModels ?? '';
  el.querySelector('#gnSeed').value = gen.o.seed; el.querySelector('#gnSize').value = String(Math.round(gen.o.nx / 64)); genShowVals();
}
async function genOpen(at) {
  if (!state.isleShown || !state.isleShown.parsed) { status('Open an island first.', true); return; }
  try { await genLoad(); } catch (e) { status(e.message, true); return; }
  if (!opt('genPanel')) genBuild();
  gen.o = genSettings(); gen.at = { x: at.x, z: at.z }; gen.open = true; opt('genPanel').hidden = false; genSync(); genPreview();
  if (typeof dockShow === 'function') dockShow(); if (typeof worldUi === 'object' && worldUi.panel && typeof setWorldOpen === 'function') setWorldOpen(false);
}
function genClose() { gen.open = false; const el = opt('genPanel'); if (el) el.hidden = true; if (gen.box) gen.box.visible = false; }
function genPreviewSoon() { clearTimeout(gen.t); gen.t = setTimeout(genPreview, 120); }
// where it lands: its corner, in island squares, so that its middle is where it was opened
function genCorner() { const n = gen.o.nx; return { gx0: Math.round(gen.at.x / SQUARE - n / 2), gz0: Math.round(gen.at.z / SQUARE - gen.o.nz / 2) }; }
function genPreview() {
  if (!gen.open) return;
  const t0 = performance.now(), g = gen.g = TerrainGen.generate(gen.o), ms = performance.now() - t0;
  const cv = opt('gnMap'), nx = g.nx, nz = g.nz; cv.width = nx; cv.height = nz;
  const c = cv.getContext('2d'), img = c.createImageData(nx, nz), W = nx + 1;
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const col = GEN_COL[g.KINDS[g.kind[z * nx + x]]], hh = g.h[z * W + x], sh = 0.7 + 0.3 * Math.max(-1, Math.min(1, (2 * hh - g.h[z * W + x + 1] - g.h[(z + 1) * W + x]) / 500)) + Math.max(0, hh) / 40000, o = (z * nx + x) * 4;
    img.data[o] = col[0] * sh; img.data[o + 1] = col[1] * sh; img.data[o + 2] = col[2] * sh; img.data[o + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  c.fillStyle = 'rgba(20,60,20,.95)'; for (const p of g.plants || []) if (p.k === 'tree') c.fillRect(Math.floor(p.x), Math.floor(p.z), 1, 1);
  if (g.path.length) { c.strokeStyle = 'rgba(255,220,140,.75)'; c.lineWidth = 1; c.beginPath(); g.path.forEach(([x, z], i) => i ? c.lineTo(x, z) : c.moveTo(x, z)); c.stroke(); }
  // what it will cover: the island's own sections stay as they are
  const { gx0, gz0 } = genCorner(), P = state.isleShown.parsed; let own = 0;
  for (let cz = Math.floor(gz0 / 64); cz <= Math.floor((gz0 + nz - 1) / 64); cz++) for (let cx = Math.floor(gx0 / 64); cx <= Math.floor((gx0 + nx - 1) / 64); cx++) { const s = sectionAt(P, cx, cz); if (s && !s.added) own++; }
  let earlier = 0;   // land made here before, under the frame: it will be replaced whole
  for (let gz = gz0; gz < gz0 + nz; gz += 2) for (let gx = gx0; gx < gx0 + nx; gx += 2) { const s = sectionAt(P, Math.floor(gx / 64), Math.floor(gz / 64)); if (!s || !s.added) continue; const k = (gz - s.cz * 64) * 65 + gx - s.cx * 64; if (s.y[k] > -12) earlier++; }
  const off = gx0 < 0 || gz0 < 0 || gx0 + nx > 1024 || gz0 + nz > 1024;
  opt('gnWhere').textContent = `at section ${Math.floor((gx0 + nx / 2) / 64)},${Math.floor((gz0 + nz / 2) / 64)}`;
  opt('gnStats').textContent = off ? 'Part of it falls off the island\'s map (16 × 16 sections): move it in.'
    : `${g.stats.landSquares.toLocaleString()} squares of land, ${g.stats.terraces} terrace levels, top ${Math.round(g.stats.peak)}${own ? ` · ${own} of the island's own sections in the way: they stay as they are` : ''}${earlier ? ' · ⚠ the frame covers land made here before: that whole landmass will be replaced (Ctrl+Z brings it back)' : ''} · ${Math.round(ms)} ms`;
  opt('gnApply').disabled = off; genOutline(gx0, gz0, nx, nz);
}
function genOutline(gx0, gz0, nx, nz) {   // the area on the sea, a yellow frame
  if (!gen.box) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(15), 3));
    gen.box = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.9, depthTest: false })); gen.box.renderOrder = 60; gen.box.frustumCulled = false; }
  if (!gen.box.parent) scene.add(gen.box);
  const x0 = gx0 * SQUARE, z0 = gz0 * SQUARE, x1 = (gx0 + nx) * SQUARE, z1 = (gz0 + nz) * SQUARE, a = gen.box.geometry.attributes.position;
  [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]].forEach(([x, z], i) => a.setXYZ(i, x, 60, z)); a.needsUpdate = true; gen.box.visible = true;
}
function genApply(again) {
  if (!gen.g) genPreview();
  const isle = state.isleShown, h = isleHist(isle);
  if (again) { const top = h.undo[h.undo.length - 1]; if (gen.last && top && top.label === gen.last) isleUndoStep(false); gen.o.seed = Math.floor(Math.random() * 99999); genSync(); genKeep(); genPreview(); }
  const { gx0, gz0 } = genCorner(), label = `generated land (seed ${gen.o.seed})`;
  try {
    const nums = s => String(s || '').split(/[\s,]+/).filter(Boolean).map(Number).filter(n => Number.isInteger(n) && isleBody(isle, n));
    const plantBodies = { tree: nums(gen.o.treeModels), bush: nums(gen.o.bushModels), palm: nums(gen.o.palmModels) };
    const r = terrainApply(window.lba2, gen.g, { gx0, gz0, label, seed: gen.o.seed, plantBodies });
    gen.last = label; status(`Generated land: ${r.painted.toLocaleString()} squares in ${r.sections} sections, ${r.planted} plants${r.replaced ? `, replacing the ${r.replaced.toLocaleString()} squares of earlier land it ran into` : ''} (Ctrl+Z takes it back).`);
  } catch (e) { status('Could not generate: ' + e.message, true); }
}
// opening it: the ground tools' Generate button (the middle of the view), or a right-click on open water (there)
document.addEventListener('click', e => { const b = e.target.closest('#terrainBar [data-gen]'); if (!b) return; e.stopPropagation(); genOpen({ x: controls.target.x, z: controls.target.z }); }, true);
