/* --- The island plans (HOLOMAP.HQR), with every scene marked where it is ---
   Entry 18 + 2k is island k's painting (640×480, RESS.HQR's main palette), 19 + 2k its camera (9 × S32: the point looked
   at, as section ox, oz plus offx, offz; alpha, beta; the distance; the light's alpha, beta). k is the island number,
   but 12 is Citadel after the storm (CITABAU) and 13 Celebration's second plan (CELEBRA2); 1 (Sendell) is empty.
   InitHoloPlan (HOLOPLAN.CPP) draws it with SetProjection(320, 240, 1024, 700, 700) and SetFollowCamera: a point P of
   the island lands at 320 + (x − cx)·s, 240 − (y − cy)·s with s = 700 / (cz − z), [x, y, z] = M·P, M the rotation by
   alpha and beta, and [cx, cy, cz] = M·(the point looked at) pushed back by the distance (checked: the island's land
   falls on the painting's land). Each scene with a holomap place (ARROW.BIN record 50 + n) is marked there: gold for
   rooms, blue for outdoor sections; a click opens it (several at one spot: a list to pick from). */
const holoPlan = { k: -1, island: -1, base: null, pts: [], spots: [], hover: null, pin: null };
const planOfIsle = name => { const n = String(name || '').toUpperCase(); return n === 'CITABAU' ? 12 : n === 'CELEBRA2' ? 13 : ISLE_INDEX[n.toLowerCase()]; };
function planProjector(cam) {
  const [ox, oz, offx, offz, al, be, dist] = cam, A = Math.PI * 2 / 4096;
  const sa = Math.sin(al * A), ca = Math.cos(al * A), sb = Math.sin(be * A), cb = Math.cos(be * A);
  const M = [cb, 0, sb, sb * sa, ca, -sa * cb, -ca * sb, sa, ca * cb];   // the game's matrix of alpha, beta (gamma 0)
  const rot = (x, y, z) => [x * M[0] + y * M[1] + z * M[2], x * M[3] + y * M[4] + z * M[5], x * M[6] + y * M[7] + z * M[8]];
  const c = rot(ox * 32768 + offx, 0, oz * 32768 + offz); c[2] += dist;
  return (x, y, z) => { const r = rot(x, y, z); if (r[2] > c[2] - 1024) return null; const s = 700 / (c[2] - r[2]); return [320 + (r[0] - c[0]) * s, 240 - (r[1] - c[1]) * s]; };
}
function openHoloPlan(isleName) {
  const H = state.holomap; if (!H || !state.arrows) { status('Open HOLOMAP.HQR (with the game folder) to see the island plans.', true); return; }
  const name = isleName || (state.isleShown && state.isleShown.name), k = planOfIsle(name);
  const pe = k >= 0 ? H[18 + 2 * k] : null, ce = k >= 0 ? H[19 + 2 * k] : null;
  if (!pe || pe.empty || !ce || ce.empty) { status(`HOLOMAP.HQR has no plan for ${name || 'this place'}: open an island first.`, true); return; }
  const px = hqrEntryData(pe), cd = hqrEntryData(ce), dv = new DataView(cd.buffer, cd.byteOffset, cd.byteLength), cam = Array.from({ length: 9 }, (_, i) => dv.getInt32(i * 4, true));
  const P = planProjector(cam), island = k === 12 ? 0 : k === 13 ? 5 : k, A = state.arrows, pal = state.palette;
  const base = document.createElement('canvas'); base.width = 640; base.height = 480;
  const g = base.getContext('2d'), im = g.createImageData(640, 480);
  for (let i = 0; i < 640 * 480; i++) { const c = px[i] * 3; im.data[i * 4] = pal ? pal[c] : px[i]; im.data[i * 4 + 1] = pal ? pal[c + 1] : px[i]; im.data[i * 4 + 2] = pal ? pal[c + 2] : px[i]; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  const pts = [];
  (state.scenes || []).forEach((sc, n) => {
    const r = A[50 + n]; if (!sc || !r || sc.island !== island || !(r.x || r.z)) return;
    const p = P(r.x, r.y, r.z); if (!p || p[0] < 0 || p[0] >= 640 || p[1] < 0 || p[1] >= 480) return;
    pts.push({ n, x: p[0], y: p[1], out: sc.mode === 1 });
  });
  // scenes at one spot (the rooms of one building) share a marker
  const spots = [];
  for (const q of pts) { const s = spots.find(s => Math.hypot(s.x - q.x, s.y - q.y) < 5 && s.out === q.out); if (s) s.list.push(q.n); else spots.push({ x: q.x, y: q.y, out: q.out, list: [q.n] }); }
  Object.assign(holoPlan, { k, island, base, pts, spots, hover: null, pin: null, name });
  opt('holoView').hidden = false; drawHoloPlan(); holoCaption(null);
  status(`${islandName(island)}: the holomap's plan, ${pts.length} scenes marked.`);
}
function drawHoloPlan() {
  const cv = opt('hvCanvas'), g = cv.getContext('2d'); g.drawImage(holoPlan.base, 0, 0);
  for (const s of holoPlan.spots) {
    const on = s === holoPlan.hover || s === holoPlan.pin, r = s.list.length > 1 ? 6 : 4.5;
    g.beginPath(); g.arc(s.x, s.y, r + (on ? 2 : 0), 0, Math.PI * 2);
    g.fillStyle = s.out ? 'rgba(90,190,255,.9)' : 'rgba(255,200,70,.95)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = on ? '#fff' : 'rgba(0,0,0,.8)'; g.stroke();
    if (s.list.length > 1) { g.fillStyle = '#000'; g.font = 'bold 8px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(s.list.length), s.x, s.y + .5); }
  }
}
const holoLabel = n => { const sc = state.scenes[n], p = scenePlace(n), room = roomOfScene(n); return `scene ${n}${p ? ` · ${p}` : ''}${sc && sc.mode === 1 ? ` (section ${sc.cubeX},${sc.cubeY})` : room >= 0 ? ` (room ${room})` : ''}`; };
function holoCaption(s) {
  const cap = opt('hvCap');
  if (!s) { cap.innerHTML = `${esc(islandName(holoPlan.island))} · HOLOMAP.HQR entry ${18 + 2 * holoPlan.k} · <span style="color:#ffc846">●</span> rooms <span style="color:#5abeff">●</span> outdoor sections · click a mark to go there · Esc closes`; return; }
  cap.innerHTML = s.list.map(n => `<a class="ref" data-go-scene="${n}">${esc(holoLabel(n))}</a>`).join(' · ');
}
function holoSpotAt(e) {
  const cv = opt('hvCanvas'), r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * 640 / r.width, y = (e.clientY - r.top) * 480 / r.height;
  let best = null, bd = 12; for (const s of holoPlan.spots) { const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = s; } }
  return best;
}
opt('hvCanvas').addEventListener('mousemove', e => { const s = holoSpotAt(e); if (s === holoPlan.hover) return; holoPlan.hover = s; drawHoloPlan(); if (!holoPlan.pin) holoCaption(s); opt('hvCanvas').style.cursor = s ? 'pointer' : 'default'; });
opt('hvCanvas').addEventListener('click', e => {
  const s = holoSpotAt(e); if (!s) { holoPlan.pin = null; holoCaption(null); drawHoloPlan(); return; }
  if (s.list.length === 1) { opt('holoView').hidden = true; goToScene(s.list[0]); return; }
  holoPlan.pin = s; holoCaption(s); drawHoloPlan();
});
opt('hvCap').addEventListener('click', e => { const a = e.target.closest('[data-go-scene]'); if (a) { opt('holoView').hidden = true; goToScene(+a.dataset.goScene); } });
opt('hvClose').addEventListener('click', () => { opt('holoView').hidden = true; });
opt('holoBtn').addEventListener('click', () => { const m = opt('viewMenu'); if (m) m.open = false; openHoloPlan(); });
window.addEventListener('keydown', e => { if (!opt('holoView').hidden && e.key === 'Escape') { opt('holoView').hidden = true; e.preventDefault(); e.stopPropagation(); } }, true);
