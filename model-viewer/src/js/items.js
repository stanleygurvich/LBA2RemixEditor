/* --- The game's item models (OBJFIX.HQR): the inventory's items in 3D, the clover leaf, the dart, the protect spell and the
   pieces thrown by impacts ---
   OBJFIX entries are body models (BODY.HQR's format), drawn with the main palette and the one texture page (RESS 6).
   - 0-53: inventory models. Item i with look k shows model m (names.js itemModel: m = i, but 9 → 49, 24 → 45, and the
     other looks); m also numbers its texts in TEXT.HQR bank 2: its name (100 + m), its description (200 + m) and the
     line said on finding it (m) (INVENT.CPP:1013, 1231, 1496). The inventory draws it turning, the camera 60 × MUL_ANGLE
     (21°) above, 15000 away (DrawObjInventory, INVENT.CPP:557).
   - 60 the clover leaf (COMMON.H BODY_3D_CLOVER), 61 the dart (DART.H BODY_3D_DART), 62 the protect spell (DEFINES.H
     BODY_3D_PROTECT), 54-59 empty; 63-104 small pieces: impacts (RESS 47) throw 62, 64, 67, 69, 73, 74, 78-91 and 94-102.
   Some headers' boxes are wrong (model 8 says ±2, its points reach ±941): pictures are framed by the points.
   Listed under Items in the side bar (a click shows one in the model view) and as pictures in a saved game's inventory. */
const OBJFIX_IMPACT = new Set([62, 64, 67, 69, 73, 74, ...Array.from({ length: 14 }, (_, k) => 78 + k), ...Array.from({ length: 9 }, (_, k) => 94 + k)]);
const objfixArchive = () => state.archives.find(a => /^OBJFIX/i.test(a.name)) || null;
const isObjfixItem = it => !!it && /^OBJFIX/i.test(it.archive.name);
// the inventory items (and looks) that show model m
function objfixUsers(m) {
  const out = [];
  for (let i = 0; i < 40; i++) { const L = ITEM_LOOKS[i]; if (L) L.forEach((mm, k) => { if (mm === m) out.push([i, k]); }); else if (i === m) out.push([i, 0]); }
  return out;
}
// what model m is called: the game's name for it (TEXT.HQR), or what the game uses it for
function objfixName(m) {
  if (m === 60) return 'Clover leaf (a bonus)';
  if (m === 61) return 'Dart (thrown)';
  if (m === 62) return 'Protect spell';
  if (m >= 63) return `Piece ${m}${OBJFIX_IMPACT.has(m) ? ' (thrown by impacts)' : ''}`;
  const t = state.text && plainName(gameText(2, 100 + m));
  if (t) return t;
  const u = objfixUsers(m); return u.length ? itemName(u[0][0], u[0][1]) : `Model ${m}`;
}
function objfixBody(m) {
  const a = objfixArchive(), e = a && a.entries[m]; if (!e || e.empty) return null;
  try { return parseBody(hqrEntryData(e)); } catch { return null; }
}
// its picture: made now if it is ready, else soon (a few at a time, where an <img data-objfix> shows it)
const objfixThumbs = new Map(), objfixQ = { want: new Set(), t: 0 };
function objfixThumb(m) {
  const u = objfixThumbs.get(m); if (u !== undefined) return u || TRAY_BLANK;
  objfixQ.want.add(m); if (!objfixQ.t) objfixQ.t = setTimeout(objfixStep, 30); return TRAY_BLANK;
}
function objfixStep() {
  objfixQ.t = 0; let n = 0;
  for (const m of objfixQ.want) {
    objfixQ.want.delete(m); const url = objfixThumbMake(m);
    for (const im of document.querySelectorAll(`img[data-objfix="${m}"]`)) im.src = url || TRAY_BLANK;
    if (++n >= 4) break;
  }
  if (objfixQ.want.size) objfixQ.t = setTimeout(objfixStep, 16);
}
function objfixThumbMake(m) {
  if (objfixThumbs.has(m)) return objfixThumbs.get(m);
  const cv = objfixDraw(m, 80, 28, 21), url = cv ? cv.toDataURL() : '';
  objfixThumbs.set(m, url); return url;
}
// an item model drawn W x W, seen from azimuth az and elevation el (degrees), on the panel's colour: a canvas, or null
const objfixRT = { rt: null, w: 0 };
function objfixDraw(m, W, azDeg, elDeg, o = {}) {   // (o.spin: turned that many degrees about its x axis; o.clear: no background)
  const body = objfixBody(m); let out = null;
  if (body && state.page && state.palette) {
    if (!objfixRT.rt || objfixRT.w !== W) { if (objfixRT.rt) objfixRT.rt.dispose(); objfixRT.rt = new THREE.WebGLRenderTarget(W, W); objfixRT.w = W; }
    const rt = objfixRT.rt, sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 1, 400000);
    const U = isleObjUniforms, kp = { page: U.uPage.value, pal: U.uPal.value, clut: U.uHasClut.value };
    const keep = { enh: enhU.uEnh.value, atmo: enhU.uAtmo.value, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), rt: renderer.getRenderTarget() };
    let tp = null, tl = null; const g = new THREE.Group();
    try {
      for (let k = 0; k < 2; k++) { const geo = buildGeometry(body, k === 1); if (geo) g.add(new THREE.Mesh(geo, isleObjMat[k])); }
      for (const x of extraMeshes({ body }, state.palette)) g.add(x);
      // framed by its points (some headers' boxes are wrong), seen as the inventory sees it: from 21° above, a little turned
      const P = body.world || body.points || [], n = Array.isArray(P[0]) ? P.length : P.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let k = 0; k < n; k++) { const v = Array.isArray(P[0]) ? P[k] : [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]]; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], v[a]); hi[a] = Math.max(hi[a], v[a]); } }
      if (!(hi[0] >= lo[0])) { const b = body.header.bbox; lo[0] = b[0]; hi[0] = b[1]; lo[1] = b[2]; hi[1] = b[3]; lo[2] = b[4]; hi[2] = b[5]; }
      const c = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2), r = Math.max(Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, 20), dist = r / Math.sin(THREE.MathUtils.degToRad(15));
      const el = THREE.MathUtils.degToRad(elDeg), az = THREE.MathUtils.degToRad(azDeg);
      cam.position.copy(c).add(new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist)); cam.near = Math.max(1, dist - r * 2); cam.far = dist + r * 2; cam.lookAt(c); cam.updateProjectionMatrix();
      tp = new THREE.DataTexture(state.page.slice(0, 65536), 256, 256, THREE.RedFormat); tp.magFilter = tp.minFilter = THREE.NearestFilter; tp.unpackAlignment = 1; tp.needsUpdate = true;
      const pd = new Uint8Array(1024); for (let i = 0; i < 256; i++) { pd[i * 4] = state.palette[i * 3]; pd[i * 4 + 1] = state.palette[i * 3 + 1]; pd[i * 4 + 2] = state.palette[i * 3 + 2]; pd[i * 4 + 3] = 255; }
      tl = new THREE.DataTexture(pd, 256, 1, THREE.RGBAFormat); tl.magFilter = tl.minFilter = THREE.NearestFilter; tl.needsUpdate = true;
      U.uPage.value = tp; U.uPal.value = tl; U.uHasClut.value = 0;
      enhU.uEnh.value = 0; enhU.uAtmo.value = 0; renderer.setClearColor(new THREE.Color().setRGB(35 / 255, 39 / 255, 47 / 255, THREE.LinearSRGBColorSpace), o.clear ? 0 : 1);
      const piv = new THREE.Group(); piv.position.copy(c); piv.rotation.x = THREE.MathUtils.degToRad(o.spin || 0); g.position.set(-c.x, -c.y, -c.z); piv.add(g);
      const buf = new Uint8Array(W * W * 4); sc.add(piv); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, W, buf);
      const cv = document.createElement('canvas'); cv.width = cv.height = W; const cx = cv.getContext('2d'), img = cx.createImageData(W, W);
      for (let y = 0; y < W; y++) img.data.set(buf.subarray((W - 1 - y) * W * 4, (W - y) * W * 4), y * W * 4);
      if (!o.clear) for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
      cx.putImageData(img, 0, 0); out = cv; cv.r = r; cv.c = c;
    } catch { out = null; }
    finally {
      renderer.setRenderTarget(keep.rt); renderer.setClearColor(keep.cc, keep.ca); enhU.uEnh.value = keep.enh; enhU.uAtmo.value = keep.atmo;
      U.uPage.value = kp.page; U.uPal.value = kp.pal; U.uHasClut.value = kp.clut; if (tp) tp.dispose(); if (tl) tl.dispose();
      g.traverse(o => { if (o.geometry && o.geometry !== unitSphere && !(o.geometry.userData && o.geometry.userData.extra)) o.geometry.dispose(); });
    }
  }
  return out;
}
// the side bar's Items: the inventory's models, then the rest; a click shows one in the model view
function itemEntries(q, ql, head, none) {
  const a = objfixArchive(); if (!a) { none('Open the game folder: its OBJFIX.HQR holds the items.'); return; }
  const idx = new Map(); state.list.forEach((it, i) => { if (it.archive === a && it.isBody) idx.set(it.entry.index, i); });
  const sel = state.mode === 'body' ? state.selected : -1;
  const cell = m => { const i = idx.get(m), u = objfixUsers(m); return `<div class="sg-cell${i === sel ? ' sel' : ''}" data-i="${i}" title="${esc(objfixName(m))} · OBJFIX model ${m}${u.length ? ` · item ${u.map(([ii, k]) => k ? `${ii} (look ${k + 1})` : ii).join(', ')}` : ''}"><img src="${objfixThumb(m)}" data-objfix="${m}" alt=""><span class="sg-n">${esc(objfixName(m))}</span></div>`; };
  const match = m => !q || String(m).startsWith(q) || objfixName(m).toLowerCase().includes(ql);
  const grid = (title, ms) => {
    ms = ms.filter(m => idx.has(m) && match(m)); if (!ms.length) return 0;
    head(title); const g = document.createElement('div'); g.className = 'item-grid'; g.innerHTML = ms.map(cell).join('');
    g.onclick = e => { const c = e.target.closest('.sg-cell'); if (c && c.dataset.i !== 'undefined') select(+c.dataset.i); };
    entriesEl.appendChild(g); return ms.length;
  };
  const all = [...idx.keys()].sort((x, y) => x - y);
  const n = grid('Inventory items · click to see one turn', all.filter(m => m < 54)) + grid('Bonuses, the dart, effect pieces', all.filter(m => m >= 54));
  if (!n) none('No item by that name or number.');
}
// the model panel's rows for an OBJFIX model: its name, description, the items that show it, its "found" line
function objfixInfoRows(it) {
  if (!isObjfixItem(it)) return [];
  const m = it.entry.index, u = objfixUsers(m), t = id => state.text ? plainName(gameText(2, id)) : '';
  const rows = [['Item', esc(objfixName(m))]];
  if (m < 54 && t(200 + m)) rows.push(['Description', esc(t(200 + m))]);
  if (u.length) rows.push(['Shown for', u.map(([i, k]) => `item ${i}${ITEM_LOOKS[i] && ITEM_LOOKS[i].length > 1 ? ` (look ${k + 1} of ${ITEM_LOOKS[i].length})` : ''}`).join('<br>')]);
  if (m < 54 && t(m) && !/^empty$/i.test(t(m).trim())) rows.push(['Found', esc(t(m))]);   // (the Kashes' is a placeholder)
  if (m >= 60) rows.push(['Used', m === 60 ? 'the clover leaf bonus (COMMON.H BODY_3D_CLOVER)' : m === 61 ? 'thrown darts (DART.CPP)' : m === 62 ? 'the protect spell, and thrown by impacts' : OBJFIX_IMPACT.has(m) ? 'thrown by impacts (RESS 47)' : 'an effect piece']);
  return rows;
}
