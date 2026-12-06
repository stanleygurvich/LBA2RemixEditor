/* --- Grass ambient shade, baked per tuft (Grass tab: Ambient shade): the island drawn from above into a height
   picture (the top of whatever stands there: ground, objects, kitbash), 24 units a pixel, in tiles; for each tuft, how
   much of its sky is cut: something right over it (a bench seat, a canopy: the higher, the less), and the horizon in 8
   ways out to 600 units (walls, rises, the ground's own hollows). Worked out a tile a frame when the grass grows, and
   again a little after objects move. The shader cuts the sky's soft light by it, most at the root. --- */
const grassAO = { token: 0, timer: 0, mat: null, rt: null, buf: null, ms: 0 };
// region: [x0, z0, x1, z1] where things changed (null: the whole island); regions asked for meanwhile are joined
function grassAOSchedule(ms, region) {
  clearTimeout(grassAO.timer);
  if (!region) grassAO.whole = true;
  else if (!grassAO.whole) grassAO.region = grassAO.region ? [Math.min(grassAO.region[0], region[0]), Math.min(grassAO.region[1], region[1]), Math.max(grassAO.region[2], region[2]), Math.max(grassAO.region[3], region[3])] : region.slice();
  grassAO.timer = setTimeout(() => { const r = grassAO.whole ? null : grassAO.region; grassAO.whole = false; grassAO.region = null; grassBakeAO(r).catch(e => console.warn('grass shade', e)); }, ms);
}
async function grassBakeAO(region = null) {
  const isle = state.isleShown; if (!grass.root || !isle || !isle.parsed || state.mode !== 'isle') return;
  const token = ++grassAO.token, t0 = performance.now(), N = 2048, PX = 24, TS = N * PX, D = 640, LO = -2000, SPAN = 22000;
  const meshes = grass.root.children.filter(m => m.geometry && m.geometry.attributes.aRoot);
  if (!meshes.length) return;
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const m of meshes) { const R = m.geometry.attributes.aRoot.array; for (let i = 0; i < R.length; i += 3) { if (R[i] < x0) x0 = R[i]; if (R[i] > x1) x1 = R[i]; if (R[i + 2] < z0) z0 = R[i + 2]; if (R[i + 2] > z1) z1 = R[i + 2]; } }
  // only where things changed (the tufts whose horizon reaches the change), the rest kept as baked
  const part = region && meshes.every(m => m.geometry.attributes.aGAO), ax0 = part ? region[0] - D : -1e9, az0 = part ? region[1] - D : -1e9, ax1 = part ? region[2] + D : 1e9, az1 = part ? region[3] + D : 1e9;
  if (part) { x0 = Math.max(x0, ax0); z0 = Math.max(z0, az0); x1 = Math.min(x1, ax1); z1 = Math.min(z1, az1); if (x0 > x1 || z0 > z1) return; }
  if (!grassAO.mat) grassAO.mat = new THREE.ShaderMaterial({ uniforms: { uRect: { value: new THREE.Vector4() } }, side: THREE.DoubleSide,
    vertexShader: `uniform vec4 uRect; varying float vH; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vH = w.y; gl_Position = vec4((w.xz - uRect.xy) / uRect.zw * 2.0 - 1.0, 1.0 - 2.0 * clamp((w.y - (${LO.toFixed(1)})) / ${SPAN.toFixed(1)}, 0.0, 1.0), 1.0); }`,
    fragmentShader: `varying float vH; void main() { float h = clamp((vH - (${LO.toFixed(1)})) / ${SPAN.toFixed(1)}, 0.0, 1.0) * 255.0; gl_FragColor = vec4(floor(h) / 255.0, fract(h), 0.0, 1.0); }` });
  if (!grassAO.rt) { grassAO.rt = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true }); grassAO.buf = new Uint8Array(N * N * 4); }
  const M = shadeMats(), cam = M.cam, buf = grassAO.buf, inner = TS - 2 * D, out = meshes.map(m => part ? m.geometry.attributes.aGAO.array.slice() : new Float32Array(m.geometry.attributes.aRoot.count));
  const dirs = []; for (let k = 0; k < 8; k++) dirs.push([Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)]);
  const steps = [40, 90, 160, 260, 400, 600];
  for (let tz = z0 - 1; tz <= z1; tz += inner) for (let tx = x0 - 1; tx <= x1; tx += inner) {
    if (token !== grassAO.token || grass.root !== meshes[0].parent) return;   // grown again meanwhile: that bake takes over
    const rx = tx - D, rz = tz - D;
    // which tufts lie in this tile's inner part
    let any = false; for (const m of meshes) { const R = m.geometry.attributes.aRoot.array; for (let i = 0; i < R.length && !any; i += 3) if (R[i] >= tx && R[i] < tx + inner && R[i + 2] >= tz && R[i + 2] < tz + inner) any = true; if (any) break; }
    if (!any) continue;
    for (const g of [isleLayers.terrain, isleLayers.objects, isleLayers.kits]) if (g) g.traverse(o => { if (o.isMesh) o.layers.enable(8); });
    grassAO.mat.uniforms.uRect.value.set(rx, rz, TS, TS);
    const cx = rx + TS / 2, cz = rz + TS / 2, h = TS * 0.6;
    cam.left = -h; cam.right = h; cam.top = h; cam.bottom = -h; cam.position.set(cx, 200000, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const prevMask = cam.layers.mask, prev = scene.overrideMaterial, bg = scene.background, rt = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    try {
      cam.layers.set(8); scene.overrideMaterial = grassAO.mat; scene.background = null; renderer.setClearColor(0x000000, 1);
      renderer.setRenderTarget(grassAO.rt); renderer.clear(true, true, false); renderer.render(scene, cam);
      renderer.readRenderTargetPixels(grassAO.rt, 0, 0, N, N, buf);
    } finally { cam.layers.mask = prevMask; scene.overrideMaterial = prev; scene.background = bg; renderer.setRenderTarget(rt); renderer.setClearColor(cc, ca); }
    const H = (x, z) => { const i = Math.floor((x - rx) / PX), j = Math.floor((z - rz) / PX); if (i < 0 || j < 0 || i >= N || j >= N) return -1e9; const o = (j * N + i) * 4; return (buf[o] + buf[o + 1] / 255) / 255 * SPAN + LO; };
    meshes.forEach((m, mi) => {
      const R = m.geometry.attributes.aRoot.array, O = out[mi];
      for (let i = 0, t = 0; i < R.length; i += 3, t++) {
        const x = R[i], y = R[i + 1] + 30, z = R[i + 2];
        if (x < tx || x >= tx + inner || z < tz || z >= tz + inner) continue;
        if (part && (x < ax0 || x > ax1 || z < az0 || z > az1)) continue;
        let occ = 0;
        const over = H(x, z) - y; if (over > 120) occ += 0.6 * (1 - Math.min(Math.max((over - 400) / 2100, 0), 1));   // something over it
        let hor = 0;
        for (const [dx, dz] of dirs) { let mx = 0; for (const st of steps) { const hh = H(x + dx * st, z + dz * st) - y; if (hh > 0) { const k = hh / st; if (k > mx) mx = k; } } hor += mx / Math.sqrt(1 + mx * mx); }
        occ += 0.75 * hor / 8;
        O[t] = Math.min(occ, 1);
      }
    });
    await new Promise(r => requestAnimationFrame(() => r()));   // a tile a frame
  }
  if (token !== grassAO.token) return;
  meshes.forEach((m, mi) => { const a = m.geometry.attributes.aGAO; if (a) { a.array.set(out[mi]); a.needsUpdate = true; } });
  grassAO.ms = performance.now() - t0;
}

const trample = { size: 512, span: 16384, rt: null, i: 0, x0: 0, z0: 0, at: 0, mat: null, scene: null, cam: null };
function trampleStep(now, list) {
  if (!trample.rt) {
    const mk = () => new THREE.WebGLRenderTarget(trample.size, trample.size, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    trample.rt = [mk(), mk()];
    trample.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { uPrev: { value: null }, uShift: { value: new THREE.Vector2() }, uDecay: { value: 0 }, uRect: { value: new THREE.Vector4() }, uN: { value: 0 }, uP: { value: grassU.uGrassPush.value }, uHMap: skyU.uHMap, uHGrid: skyU.uHGrid },
      vertexShader: 'out vec2 vT; void main() { vT = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `precision highp float; ${GROUND_AT_GLSL}
        uniform sampler2D uPrev; uniform vec2 uShift; uniform float uDecay; uniform vec4 uRect; uniform int uN; uniform vec4 uP[32];
        in vec2 vT; out vec4 o;
        void main() {
          vec2 q = vT + uShift;
          float v = q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0 ? texture(uPrev, q).r : 0.0;
          v = max(v - uDecay, 0.0);
          vec2 w = uRect.xy + vT * uRect.z; float gy = groundAt(w);
          for (int i = 0; i < 32; i++) {
            if (i >= uN) break;
            vec4 c = uP[i]; if (abs(c.y - gy) > 600.0) continue;   // not someone up on a balcony
            float k = 1.0 - length(w - c.xz) / (c.w * 1.05);
            if (k > 0.0) v = max(v, k * k * (3.0 - 2.0 * k));
          }
          o = vec4(v, 0.0, 0.0, 1.0);
        }` });
    trample.scene = new THREE.Scene(); trample.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), trample.mat)); trample.cam = new THREE.Camera();
    for (const rt of trample.rt) { renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false); }
    renderer.setRenderTarget(null); trample.at = now;
  }
  const T = trample, px = T.span / T.size, t = controls.target;
  const x0 = Math.round((t.x - T.span / 2) / px) * px, z0 = Math.round((t.z - T.span / 2) / px) * px;   // follows the view, a whole texel at a time
  const dt = Math.min(Math.max((now - T.at) / 1000, 0), 0.25); T.at = now;
  const U = T.mat.uniforms, src = T.rt[T.i], dst = T.rt[1 - T.i];
  U.uPrev.value = src.texture; U.uShift.value.set((x0 - T.x0) / T.span, (z0 - T.z0) / T.span); U.uDecay.value = dt / Math.max(grassCfg.spring, 0.05);
  U.uRect.value.set(x0, z0, T.span, 0); U.uN.value = list;
  const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), ac = renderer.autoClear;
  renderer.autoClear = false; renderer.setRenderTarget(dst); renderer.render(T.scene, T.cam); renderer.setRenderTarget(null);
  renderer.autoClear = ac; renderer.setClearColor(cc, ca);
  T.i = 1 - T.i; T.x0 = x0; T.z0 = z0;
  grassU.uTrample.value = dst.texture; grassU.uTrampleRect.value.set(x0, z0, T.span, 1 / T.size);
}
// which models are plants, and how each of their vertices sways: a triangle is a leaf when its colour is green (a gouraud
// ramp's middle, or the texels inside a textured face, the see-through texel 0 left out); a model a quarter leaves or
// more is a plant (palms, trees, bushes). Done once per model shape
const sway = { key: '' };
function swayPrep() {
  const mesh0 = (() => { for (const g of isleEdit.groupOf.values()) for (const m of g.children) if (m.isMesh && m.material && m.material.uniforms && m.material.uniforms.uPal) return m; return null; })();
  if (!mesh0) return;
  const U = mesh0.material.uniforms, pd = U.uPal.value && U.uPal.value.image && U.uPal.value.image.data, pg = U.uPage.value && U.uPage.value.image && U.uPage.value.image.data;
  if (!pd) return; const st = pd.length / 256;
  const isGreen = i => { const r = pd[i * st], g = pd[i * st + 1], b = pd[i * st + 2]; return g > r + 8 && g > b + 4; };
  for (const grp of isleEdit.groupOf.values()) for (const m of grp.children) {
    const geo = m.isMesh && m.geometry; if (!geo || geo.userData.swayDone || !geo.getAttribute('aKind')) continue;
    geo.userData.swayDone = true;
    const P = geo.getAttribute('position'), K = geo.getAttribute('aKind'), C = geo.getAttribute('aColor'), T = geo.getAttribute('aTex'), UV = geo.getAttribute('aUV');
    const idx = geo.index ? geo.index.array : null, nTri = (idx ? idx.length : P.count) / 3, vi = (t, j) => idx ? idx[t * 3 + j] : t * 3 + j;
    const leafV = new Uint8Array(P.count); let leafT = 0;
    for (let t = 0; t < nTri; t++) {
      const a = vi(t, 0), k = Math.round(K.getX(a)); let leaf = false;
      if (k === 1 || k === 5) { const b = Math.round(C.getX(a)); leaf = isGreen(Math.min(b + 8, b | 15)); }
      else if (k === 0 || k === 2) leaf = isGreen(Math.round(C.getX(a)));
      else if (pg && T && UV) {   // textured: its texels at a few points inside the face
        const off = Math.round(T.getX(a)), mu = Math.round(T.getY(a)), mv = Math.round(T.getZ(a)); let gr = 0, seen = 0;
        for (const [w0, w1, w2] of [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6], [0.45, 0.45, 0.1], [0.1, 0.45, 0.45], [0.45, 0.1, 0.45]]) {
          const u = Math.floor(UV.getX(a) * w0 + UV.getX(vi(t, 1)) * w1 + UV.getX(vi(t, 2)) * w2), v = Math.floor(UV.getY(a) * w0 + UV.getY(vi(t, 1)) * w1 + UV.getY(vi(t, 2)) * w2);
          const ti = pg[(off + (((v & mv) << 8) | (u & mu))) & 65535]; if (!ti) continue; seen++; if (isGreen(ti)) gr++;
        }
        leaf = seen > 0 && gr * 2 >= seen;
      }
      if (leaf) { leafT++; for (let j = 0; j < 3; j++) leafV[vi(t, j)] = 1; }
    }
    if (!nTri || leafT / nTri < 0.25) continue;
    geo.computeBoundingBox(); const bb = geo.boundingBox, H = bb.max.y - bb.min.y, W = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z, 1);
    if (H < 200) continue;
    const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2, A = new Float32Array(P.count * 2), bendable = leafT / nTri >= 0.5;
    // a leaf flutters from where it grows: each leaf point by its distance to the nearest point of the stem (trunk, stalks),
    // none where it joins it, most at its tip; with no stem (a bush), from the middle of its foot
    const stem = []; for (let i = 0; i < P.count; i++) if (!leafV[i]) stem.push(P.getX(i), P.getY(i), P.getZ(i));
    const att = new Float32Array(P.count); let dmax = 0, dmin = Infinity;
    for (let i = 0; i < P.count; i++) {
      if (!leafV[i]) continue;
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let d;
      if (stem.length) { d = Infinity; for (let j = 0; j < stem.length; j += 3) { const q = (x - stem[j]) ** 2 + (y - stem[j + 1]) ** 2 + (z - stem[j + 2]) ** 2; if (q < d) d = q; } d = Math.sqrt(d); }
      else d = Math.hypot(x - cx, y - bb.min.y, z - cz);
      att[i] = d; if (d > dmax) dmax = d; if (d < dmin) dmin = d;
    }
    // where the leaves join: as near the stem as the nearest leaf comes (a frond starts in the middle of the trunk's top,
    // some way from its corners), with a margin; from there each leaf moves more toward its tip
    const joint = Math.min(dmin * 1.3, dmax * 0.6);
    for (let i = 0; i < P.count; i++) {
      const h = Math.min(Math.max((P.getY(i) - bb.min.y) / H, 0), 1);
      A[i * 2] = bendable ? H * 0.022 * h * h : 0;                    // the whole plant bends, more toward the top (not a vine on its trellis)
      A[i * 2 + 1] = leafV[i] && dmax > joint ? Math.pow(Math.max(att[i] - joint, 0) / (dmax - joint), 1.5) * Math.min(H * 0.05, 80) : 0;   // its leaves flutter, more toward their tips
    }
    geo.setAttribute('aSway', new THREE.BufferAttribute(A, 2));
  }
}
function swayFrame(now) {
  isleObjUniforms.uSwayTime.value = now / 1000;
  isleObjUniforms.uSwayAmp.value = state.mode === 'isle' && enhU.uEnh.value === 1 ? grassCfg.sway : 0;
  const k = isleLayers.objects ? isleLayers.objects.uuid + ':' + isleLayers.objects.children.length : '';
  if (k && k !== sway.key) { sway.key = k; try { swayPrep(); } catch (e) { console.warn('sway', e); } }
}
function grassKey() {
  const isle = state.isleShown; if (!isle) return '';
  return `${isle.name}:${isleShade.terrainVer || 0}:${isleLayers.objects ? isleLayers.objects.uuid + ':' + isleLayers.objects.children.length : '-'}:${isle.colours ? 1 : 0}`;
}
function grassFrame(now) {
  swayFrame(now);
  const isle = state.isleShown, on = grassCfg.on && state.mode === 'isle' && !!isle && enhU.uEnh.value === 1;
  if (!on) { if (grass.root) grass.root.visible = false; return; }
  const key = grassKey();
  if (key !== grass.key) {   // the island, its ground or its objects changed: built again once things settle
    if (key !== grass.want) { grass.want = key; grass.wantAt = now; }
    else if (now - grass.wantAt > 350) { grass.key = key; try { buildGrass(isle); } catch (e) { console.warn('grass', e); } updateGrassUi(); }
  }
  if (!grass.root) return;
  grass.root.visible = true;
  const U = grassU; U.uGrassTime.value = now / 1000; U.uGrassH.value = 150 * grassCfg.height; U.uGrassW.value = 80 * Math.sqrt(grassCfg.height);
  U.uGrassFar.value = grassCfg.far; U.uGrassDens.value = grassCfg.density; U.uGrassWind.value = grassCfg.wind; U.uGrassShade.value = 5 * grassCfg.shade; U.uGrassBlade.value = grassCfg.blade; U.uGrassPatch.value = grassCfg.patch; U.uGrassWVar.value = grassCfg.wvar; U.uGrassLC.value = grassCfg.lc; U.uGrassAO.value = grassCfg.ao;
  { // the characters standing in it: the scene's actors shown and Twinsen in Play, nearest the view first
    const t = controls.target, list = [], v = grass.v || (grass.v = new THREE.Vector3());
    const groups = [...(isleLayers.actors && isleLayers.actors.visible ? isleLayers.actors.children : []), ...(heroShown() ? [heroShown()] : [])];
    for (const g of groups) {
      if (!g.userData || !g.userData.actor || !g.visible) continue;
      if (g.userData.grassR === undefined) { const b = new THREE.Box3().setFromObject(g), sz = b.getSize(new THREE.Vector3()); g.userData.grassR = isFinite(sz.x) ? Math.min(Math.max(Math.max(sz.x, sz.z) * 0.5, 150), 900) : 0; }
      if (!g.userData.grassR) continue;
      g.getWorldPosition(v); const d = (v.x - t.x) ** 2 + (v.z - t.z) ** 2; if (d > (grassCfg.far + 4000) ** 2) continue;
      list.push([v.x, v.y, v.z, g.userData.grassR, d]);
    }
    list.sort((a, b) => a[4] - b[4]);
    const n = Math.min(list.length, 32); for (let i = 0; i < n; i++) grassU.uGrassPush.value[i].set(list[i][0], list[i][1], list[i][2], list[i][3]);
    grassU.uGrassPushN.value = n;
    try { trampleStep(now, n); } catch (e) { console.warn('trample', e); grassU.uTrample.value = null; }
  }
  const cp = camera.position, reach = grassCfg.far + 8 * SQUARE * 0.75; let shown = 0;
  for (const m of grass.root.children) { const v = m.userData.grassAt.distanceTo(cp) < reach; m.visible = v; if (v) shown += m.userData.grassN; }
  if (shown !== grass.shown) { grass.shown = shown; updateGrassUi(); }
}
function updateGrassUi() {
  const i = opt('lpGrassInfo'); if (!i) return;
  i.textContent = !grassCfg.on ? 'Off.' : enhU.uEnh.value !== 1 ? 'Shows with Enhanced lighting.' : !grass.root ? 'No grass here yet.' :
    `${grass.total.toLocaleString()} tufts on the green of the ground · ${Math.round(grass.shown * grassCfg.density).toLocaleString()} near you drawn`;
}
{ // the Grass tab
  const sync = () => {
    opt('lpGrassOn').checked = grassCfg.on;
    for (const [id, k, f] of [['lpGrassDens', 'density', 100], ['lpGrassH', 'height', 100], ['lpGrassWind', 'wind', 100], ['lpGrassFar', 'far', 1], ['lpGrassShade', 'shade', 100], ['lpGrassBlade', 'blade', 100], ['lpGrassSpring', 'spring', 10], ['lpGrassSway', 'sway', 100], ['lpGrassPatch', 'patch', 100], ['lpGrassWVar', 'wvar', 100], ['lpGrassLC', 'lc', 100], ['lpGrassAO', 'ao', 100]]) {
      opt(id).value = Math.round(grassCfg[k] * f); opt(id + 'Val').textContent = k === 'far' ? `${(grassCfg.far / 1000).toFixed(1)}k` : k === 'spring' ? `${grassCfg.spring.toFixed(1)} s` : Math.round(grassCfg[k] * 100) + '%';
    }
  };
  opt('lpGrassOn').addEventListener('change', e => { grassCfg.on = e.target.checked; saveGrass(); updateGrassUi(); });
  for (const [id, k, f] of [['lpGrassDens', 'density', 100], ['lpGrassH', 'height', 100], ['lpGrassWind', 'wind', 100], ['lpGrassFar', 'far', 1], ['lpGrassShade', 'shade', 100], ['lpGrassBlade', 'blade', 100], ['lpGrassSpring', 'spring', 10], ['lpGrassSway', 'sway', 100], ['lpGrassPatch', 'patch', 100], ['lpGrassWVar', 'wvar', 100], ['lpGrassLC', 'lc', 100], ['lpGrassAO', 'ao', 100]])
    opt(id).addEventListener('input', e => { grassCfg[k] = +e.target.value / f; saveGrass(); sync(); updateGrassUi(); });
  sync(); document.querySelectorAll('[data-tab="grass"] .knob-g input[type=range]').forEach(makeKnob);
}

opt('optTexHD').checked = uniforms.uHD.value > 1;
opt('optTexHD').addEventListener('change', e => { uniforms.uHD.value = e.target.checked ? 2 : 1; try { localStorage.setItem('lba2.texHD', e.target.checked ? '1' : '0'); } catch { } });
