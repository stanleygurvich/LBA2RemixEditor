/* --- Contact shadows on islands: the characters nearest the view, their feet and their size, for the ground shader --- */
/* --- Sky light and contact: the island's heights (for the objects' contact gradient) and a blurred picture of its
   objects from above (for the ground around them), made when the island shows and again when objects or ground change --- */
function scheduleGroundShade() { clearTimeout(isleShade.timer); isleShade.timer = setTimeout(() => { if (state.loading) scheduleGroundShade(); else bakeGroundShade(); }, 250); }   // (once the game is open)
function groundShadeReach() { return 300 + 2200 * artCfg.gaoR; }
function shadeMats() {
  if (isleShade.mats) return isleShade.mats;
  // what an object is from above: how much it stands up from the ground there (low slabs little, high canopies less)
  const occ = new THREE.ShaderMaterial({ uniforms: { uHMap: skyU.uHMap, uHGrid: skyU.uHGrid, uRect: { value: new THREE.Vector4() } },
    vertexShader: `uniform vec4 uRect; varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = vec4((w.xz - uRect.xy) / uRect.zw * 2.0 - 1.0, 0.5, 1.0); }`,
    fragmentShader: `precision highp float; ${GROUND_AT_GLSL}
      varying vec3 vW; out vec4 fragColor;
      void main() { float h = vW.y - groundAt(vW.xz), v = smoothstep(60.0, 700.0, h) * (1.0 - 0.7 * smoothstep(1500.0, 6000.0, h)); fragColor = vec4(v, v, v, 1.0); }`,
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const blur = new THREE.ShaderMaterial({ uniforms: { uSrc: { value: null }, uDir: { value: new THREE.Vector2() }, uSigma: { value: 4 }, uRock: { value: null }, uWithRock: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `precision highp float; uniform sampler2D uSrc, uRock; uniform int uWithRock; uniform vec2 uDir; uniform float uSigma; varying vec2 vUv; out vec4 fragColor;
      void main() {
        float s = 0.0, w = 0.0; int R = int(min(ceil(uSigma * 2.5), 40.0));
        for (int i = -40; i <= 40; i++) { if (i < -R || i > R) continue; float k = exp(-float(i * i) / (2.0 * uSigma * uSigma)); s += texture(uSrc, vUv + uDir * float(i)).r * k; w += k; }
        fragColor = vec4(s / w, uWithRock == 1 ? texture(uRock, vUv).r : s / w, s / w, 1.0);   // the last pass of the island's shade: the rocks in green
      }`, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad);
  const rock = new THREE.ShaderMaterial({ uniforms: { uHMap: skyU.uHMap, uHGrid: skyU.uHGrid, uRect: { value: new THREE.Vector4() }, uReach: { value: 1500 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `precision highp float; ${GROUND_AT_GLSL}
      uniform vec4 uRect; uniform float uReach; varying vec2 vUv; out vec4 fragColor;
      void main() {
        vec2 P = uRect.xy + vUv * uRect.zw; float h0 = groundAt(P), e = 256.0;
        vec2 grad = vec2(groundAt(P + vec2(e, 0.0)) - groundAt(P - vec2(e, 0.0)), groundAt(P + vec2(0.0, e)) - groundAt(P - vec2(0.0, e))) / (2.0 * e);
        float occ = 0.0;
        for (int i = 0; i < 12; i++) {
          float a = float(i) * 0.5235988; vec2 d = vec2(cos(a), sin(a)); float m = 0.0;
          for (int j = 1; j <= 5; j++) { float r = uReach * float(j) / 5.0; m = max(m, (groundAt(P + d * r) - h0 - dot(grad, d) * r) / r); }
          occ += m / sqrt(1.0 + m * m);   // how high the ground around stands over this spot's slope, as the sine of its angle
        }
        float v = clamp(occ / 12.0 * 1.8, 0.0, 1.0);
        fragColor = vec4(v, v, v, 1.0);
      }`, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false });
  const blob = new THREE.ShaderMaterial({ uniforms: { uRect: occ.uniforms.uRect, uK: { value: 0.6 } },
    vertexShader: `uniform vec4 uRect; attribute float aV; varying float vV; void main() { vV = aV; gl_Position = vec4((position.xz - uRect.xy) / uRect.zw * 2.0 - 1.0, 0.5, 1.0); }`,
    fragmentShader: `precision highp float; uniform float uK; varying float vV; out vec4 fragColor; void main() { float v = uK * pow(vV, 0.8); fragColor = vec4(v, v, v, 1.0); }`,
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const bmesh = new THREE.Mesh(new THREE.BufferGeometry(), blob); bmesh.frustumCulled = false;
  const bs = new THREE.Scene(); bs.add(bmesh);
  isleShade.mats = { occ, blur, rock, blob, bmesh, bs, qs, quad, qcam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400000) };
  isleShade.mats.cam.layers.set(4);
  return isleShade.mats;
}
// the heights of every island vertex (1025 × 1025; the sea where there is no section)
function buildHeightMap(isle) {
  const key = `${isle.name}:${isle.parsed.__hk || (isle.parsed.__hk = (isleShade.hSeq = (isleShade.hSeq || 0) + 1))}:${isleShade.terrainVer || 0}`; if (isleShade.hKey === key) return; isleShade.hKey = key;
  const N = 1025, H = new Float32Array(N * N).fill(Y_SEA), has = new Uint8Array(N * N);
  for (const sec of isle.parsed.sections) for (let j = 0; j <= 64; j++) { const o = (sec.cz * 64 + j) * N + sec.cx * 64; H.set(sec.y.subarray(j * 65, j * 65 + 65), o); has.fill(1, o, o + 65); }
  for (let pass = 0; pass < 8; pass++) {   // eight vertices out (4096 units): each empty one next to the ground takes its neighbours' mean
    const add = [];
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const i = z * N + x; if (has[i]) continue;
      let sum = 0, n = 0;
      if (x > 0 && has[i - 1]) { sum += H[i - 1]; n++; } if (x < N - 1 && has[i + 1]) { sum += H[i + 1]; n++; }
      if (z > 0 && has[i - N]) { sum += H[i - N]; n++; } if (z < N - 1 && has[i + N]) { sum += H[i + N]; n++; }
      if (n) add.push(i, sum / n);
    }
    if (!add.length) break;
    for (let k = 0; k < add.length; k += 2) { H[add[k]] = add[k + 1]; has[add[k]] = 1; }
  }
  let t = skyU.uHMap.value;
  if (t.image.width !== N) { t.dispose(); t = skyU.uHMap.value = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.FloatType); }
  else t.image.data.set(H);
  t.needsUpdate = true; skyU.uHGrid.value.set(0, 0, SQUARE);
}
// a disc at every object's (and kit part's) foot: 1 in the middle to 0 at its rim, its radius most of the object's spread;
// none for what stands high over the ground (on a bridge, a roof)
function footDiscs(isle) {
  const P = isle.parsed, pos = [], val = [], SEG = 18;
  const add = (x, y, z, w) => {
    const g = groundHeight(P, x, z), lift = g === null ? 0 : Math.max(y - g, 0); if (lift > 1500) return;
    const t = Math.min(lift / 1200, 1), up = t * t * (3 - 2 * t), k = 1 - up;   // lifted: smaller and fainter
    const r = Math.min(Math.max(w * 0.45, 160), 2200) * (1 - 0.5 * up);
    for (let i = 0; i < SEG; i++) {
      const a0 = i / SEG * Math.PI * 2, a1 = (i + 1) / SEG * Math.PI * 2;
      pos.push(x, 0, z, x + Math.cos(a0) * r, 0, z + Math.sin(a0) * r, x + Math.cos(a1) * r, 0, z + Math.sin(a1) * r); val.push(k, 0, 0);
    }
  };
  for (const sec of P.sections) for (const d of sec.decors) {
    const g = isleEdit.groupOf.get(d); if (!g || !g.visible) continue;
    const bm = isleBody(isle, d.body); if (!bm || !bm.body) continue; const b = bm.body.header.bbox, [x, y, z] = decorWorld(P, d);
    add(x, y + b[2], z, Math.max(b[1] - b[0], b[5] - b[4]));
  }
  for (const pl of kitPlaced(isle)) { const kit = kitById(pl.kit); if (!kit) continue;
    for (const p of kit.parts) { const bm = kitPartGeo(isle, p); if (!bm || !bm.body) continue; const b = bm.body.header.bbox, w = kitToWorld(pl, new THREE.Vector3(p.x, p.y, p.z)); add(w.x, w.y + b[2], w.z, Math.max(b[1] - b[0], b[5] - b[4])); } }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aV', new THREE.Float32BufferAttribute(val, 1));
  return geo;
}
function bakeGroundShade() {
  const isle = state.isleShown; if (!isle || !isle.parsed || state.mode !== 'isle' || !isle.parsed.sections.length) return;
  buildHeightMap(isle); isleShade.isle = isle;
  const P = isle.parsed; let x0 = 99, x1 = -1, z0 = 99, z1 = -1;
  for (const sec of P.sections) { x0 = Math.min(x0, sec.cx); x1 = Math.max(x1, sec.cx); z0 = Math.min(z0, sec.cz); z1 = Math.max(z1, sec.cz); }
  const pad = 4000, ox = x0 * SECTION - pad, oz = z0 * SECTION - pad, ex = (x1 + 1 - x0) * SECTION + 2 * pad, ez = (z1 + 1 - z0) * SECTION + 2 * pad;
  const step = Math.max(128, Math.max(ex, ez) / 2048), W = Math.ceil(ex / step), H = Math.ceil(ez / step), M = shadeMats();
  for (const k of ['rtA', 'rtB']) if (!isleShade[k] || isleShade[k].width !== W || isleShade[k].height !== H) {
    if (isleShade[k]) isleShade[k].dispose();
    isleShade[k] = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  }
  M.occ.uniforms.uRect.value.set(ox, oz, W * step, H * step);
  for (const g of [isleLayers.objects, isleLayers.kits]) if (g) g.traverse(o => { if (o.isMesh) o.layers.enable(4); });
  const cam = M.cam, cx = ox + W * step / 2, cz = oz + H * step / 2, hx = W * step * 0.6, hz = H * step * 0.6;
  cam.left = -hx; cam.right = hx; cam.top = hz; cam.bottom = -hz; cam.position.set(cx, 200000, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const prev = scene.overrideMaterial, bg = scene.background, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), rt = renderer.getRenderTarget();
  try {
    scene.overrideMaterial = M.occ; scene.background = null; renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(isleShade.rtA); renderer.clear(); renderer.render(scene, cam);
    scene.overrideMaterial = prev; scene.background = bg;
    if (artCfg.treeAO > 0) {   // the discs at the objects' feet, over the picture (no clearing in between)
      M.bmesh.geometry.dispose(); M.bmesh.geometry = footDiscs(isle); M.blob.uniforms.uK.value = Math.min(artCfg.treeAO * 0.6, 1);
      const ac = renderer.autoClear; renderer.autoClear = false; try { renderer.render(M.bs, M.qcam); } finally { renderer.autoClear = ac; }
    }
    isleShade.treeK = artCfg.treeAO;
    const reach = groundShadeReach(), sig = Math.max(reach / 2 / step, 1);
    // the rocks' map: made again only when the ground, the island, the reach or the size change
    const rkey = `${isleShade.hKey}:${Math.round(reach)}:${W}x${H}`;
    if (isleShade.rockKey !== rkey) {
      if (!isleShade.rtR || isleShade.rtR.width !== W || isleShade.rtR.height !== H) { if (isleShade.rtR) isleShade.rtR.dispose(); isleShade.rtR = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); }
      M.rock.uniforms.uRect.value.set(ox, oz, W * step, H * step); M.rock.uniforms.uReach.value = Math.max(reach * 1.5, 900);
      M.quad.material = M.rock; renderer.setRenderTarget(isleShade.rtR); renderer.render(M.qs, M.qcam); M.quad.material = M.blur;
      isleShade.rockKey = rkey;
    }
    M.blur.uniforms.uSigma.value = sig;
    M.blur.uniforms.uSrc.value = isleShade.rtA.texture; M.blur.uniforms.uDir.value.set(1 / W, 0); renderer.setRenderTarget(isleShade.rtB); renderer.render(M.qs, M.qcam);
    M.blur.uniforms.uRock.value = isleShade.rtR.texture; M.blur.uniforms.uWithRock.value = 1;   // the rocks ride in green
    M.blur.uniforms.uSrc.value = isleShade.rtB.texture; M.blur.uniforms.uDir.value.set(0, 1 / H); renderer.setRenderTarget(isleShade.rtA); renderer.render(M.qs, M.qcam);
    M.blur.uniforms.uWithRock.value = 0; M.blur.uniforms.uRock.value = null;
    isleShade.reach = reach;
  } finally { scene.overrideMaterial = prev; scene.background = bg; renderer.setRenderTarget(rt); renderer.setClearColor(cc, ca); }
  skyU.uOccMap.value = isleShade.rtA.texture; skyU.uOccRect.value.set(ox, oz, W * step, H * step); isleShade.occReady = true;
  if (typeof fineAO === 'object' && fineAO) fineAO.dirty = true;   // and the sharp one under objects
  if (isleShade.rtR) skyU.uRockOn.value = 1;   // (in the occ map's green)
}

