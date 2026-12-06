/* --- Ambient occlusion from the screen (Art: Ambient occlusion): each frame the island's solid things (ground, sea,
   objects, kitbash, characters, Twinsen) are drawn once more, depth only, at half size; for every pixel 12 points round
   it (in the half-sphere its surface faces, Radius wide) are checked against that depth: the more of them lie inside
   something, the more shut in it is. Blurred 4×4 without crossing edges, then read by the ground's, objects' and
   characters' shaders, where it cuts only the sky's soft light (and the game's baked light): sun and lamps keep their
   own shadows. Everything that moves gets it with nothing to bake. --- */
const ssao = { on: false, w: 0, h: 0, depthRT: null, aoRT: null, outRT: null, mats: null, ms: 0, layer: 7, pad: 0.05 };   // pad: how far past each screen edge it looks (so the corners have what's beside them)
function ssaoMats() {
  if (ssao.mats) return ssao.mats;
  const kern = []; let sd = 7;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 12; i++) {   // points in the half-sphere round +z, more of them near the middle
    let v; do { v = [rnd() * 2 - 1, rnd() * 2 - 1, rnd()]; } while (Math.hypot(...v) > 1 || Math.hypot(...v) < 0.1);
    const l = Math.hypot(...v), sc = 0.25 + 0.75 * ((i + 1) / 12) ** 2; kern.push(new THREE.Vector3(v[0] / l, v[1] / l, v[2] / l).multiplyScalar(sc));
  }
  const quadV = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const ao = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: { tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uRadius: { value: 300 }, uKern: { value: kern } },
    vertexShader: quadV,
    fragmentShader: `precision highp float; uniform sampler2D tDepth; uniform mat4 uProj, uProjInv; uniform vec2 uRes; uniform float uRadius; uniform vec3 uKern[12];
      varying vec2 vUv; out vec4 fragColor;
      vec3 viewAt(vec2 uv) { float d = texture(tDepth, uv).x; vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
      void main() {
        float d = texture(tDepth, vUv).x; if (d >= 0.99999) { fragColor = vec4(1.0); return; }
        vec3 P = viewAt(vUv); vec2 px = 1.0 / uRes;
        vec3 l = P - viewAt(vUv - vec2(px.x, 0.0)), r = viewAt(vUv + vec2(px.x, 0.0)) - P, dn = P - viewAt(vUv - vec2(0.0, px.y)), up = viewAt(vUv + vec2(0.0, px.y)) - P;
        vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(dn.z) < abs(up.z) ? dn : up));   // (the nearer neighbour each way: no smearing over edges)
        if (dot(N, P) > 0.0) N = -N;
        float a = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));   // a turn per pixel (blurred away)
        vec3 T = normalize(abs(N.y) < 0.99 ? cross(N, vec3(0.0, 1.0, 0.0)) : cross(N, vec3(1.0, 0.0, 0.0))), B = cross(N, T);
        T = T * cos(a) + B * sin(a); B = cross(N, T);
        float R = uRadius, occ = 0.0;
        for (int i = 0; i < 12; i++) {
          vec3 S = P + (T * uKern[i].x + B * uKern[i].y + N * uKern[i].z) * R;
          vec4 c = uProj * vec4(S, 1.0); vec2 su = c.xy / c.w * 0.5 + 0.5;
          if (su.x <= 0.0 || su.y <= 0.0 || su.x >= 1.0 || su.y >= 1.0) continue;
          float sz = viewAt(su).z;
          occ += (sz >= S.z + R * 0.04 ? 1.0 : 0.0) * smoothstep(0.0, 1.0, R / max(abs(P.z - sz), 1.0));   // in front of the point: shut in (not when far in front: a range check)
        }
        float v = 1.0 - occ / 12.0; fragColor = vec4(v, v, v, 1.0);
      }` });
  const blur = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: { tAO: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uProjInv: { value: new THREE.Matrix4() } },
    vertexShader: quadV,
    fragmentShader: `precision highp float; uniform sampler2D tAO, tDepth; uniform vec2 uRes; uniform mat4 uProjInv; varying vec2 vUv; out vec4 fragColor;
      float zAt(vec2 uv) { float d = texture(tDepth, uv).x; vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.z / v.w; }
      void main() {
        float z0 = zAt(vUv), s = 0.0, w = 0.0;
        for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
          vec2 uv = vUv + (vec2(x, y) + 0.5) / uRes; float k = exp(-abs(zAt(uv) - z0) / max(abs(z0) * 0.03, 8.0));
          s += texture(tAO, uv).r * k; w += k;
        }
        float v = w > 0.0 ? s / w : 1.0; fragColor = vec4(v, v, v, 1.0);
      }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ao); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad);
  const depth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  return ssao.mats = { ao, blur, quad, qs, qcam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), depth };
}
function ssaoTargets(w, h) {
  if (ssao.w === w && ssao.h === h && ssao.depthRT) return;
  for (const k of ['depthRT', 'aoRT', 'outRT']) if (ssao[k]) { ssao[k].dispose(); if (ssao[k].depthTexture) ssao[k].depthTexture.dispose(); }
  const opt = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
  ssao.depthRT = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
  ssao.depthRT.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  ssao.aoRT = new THREE.WebGLRenderTarget(w, h, opt); ssao.outRT = new THREE.WebGLRenderTarget(w, h, opt);
  ssao.w = w; ssao.h = h;
}
// before the main view: the depth, the occlusion, the blur; returns whether it's on for this frame
function ssaoPass() {
  skyU.uSSAOOn.value = 0;
  const k = art('ssao');
  if (k <= 0 || state.mode !== 'isle' || !state.isleShown || enhU.uEnh.value !== 1) return false;
  const t0 = performance.now(), M = ssaoMats(), size = renderer.getDrawingBufferSize(new THREE.Vector2()), over = 1 + 2 * ssao.pad, w = Math.max(1, Math.floor(size.x / 2 * over)), h = Math.max(1, Math.floor(size.y / 2 * over));
  // a wider view than the screen's: the same camera, its picture shrunk by `over` into the middle
  const proj0 = camera.projectionMatrix.clone(), projInv0 = camera.projectionMatrixInverse.clone();
  const projW = new THREE.Matrix4().makeScale(1 / over, 1 / over, 1).multiply(proj0), projWInv = projW.clone().invert();
  ssaoTargets(w, h);
  const L = ssao.layer, hero = typeof heroShown === 'function' ? heroShown() : null;
  for (const g of [isleLayers.terrain, isleLayers.sea, isleLayers.objects, isleLayers.kits, isleLayers.actors, hero]) if (g) g.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.userData.spinHidden) o.layers.enable(L); });
  const prevMask = camera.layers.mask, prevOv = scene.overrideMaterial, bg = scene.background, rt = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  try {
    camera.layers.set(L); scene.overrideMaterial = M.depth; scene.background = null; renderer.setClearColor(0xffffff, 1);
    camera.projectionMatrix.copy(projW); camera.projectionMatrixInverse.copy(projWInv);
    renderer.setRenderTarget(ssao.depthRT); renderer.clear(true, true, false); renderer.render(scene, camera);
    camera.projectionMatrix.copy(proj0); camera.projectionMatrixInverse.copy(projInv0);
    camera.layers.mask = prevMask; scene.overrideMaterial = prevOv; scene.background = bg;
    const U = M.ao.uniforms; U.tDepth.value = ssao.depthRT.depthTexture; U.uProj.value.copy(projW); U.uProjInv.value.copy(projWInv); U.uRes.value.set(w, h); U.uRadius.value = 300 * (artCfg.ssaoR ?? 1);
    M.quad.material = M.ao; renderer.setRenderTarget(ssao.aoRT); renderer.render(M.qs, M.qcam);
    const B = M.blur.uniforms; B.tAO.value = ssao.aoRT.texture; B.tDepth.value = ssao.depthRT.depthTexture; B.uRes.value.set(w, h); B.uProjInv.value.copy(projWInv);
    M.quad.material = M.blur; renderer.setRenderTarget(ssao.outRT); renderer.render(M.qs, M.qcam);
  } finally { camera.projectionMatrix.copy(proj0); camera.projectionMatrixInverse.copy(projInv0); camera.layers.mask = prevMask; scene.overrideMaterial = prevOv; scene.background = bg; renderer.setRenderTarget(rt); renderer.setClearColor(cc, ca); }
  skyU.uSSAO.value = ssao.outRT.texture; skyU.uSSAOScreen.value.copy(size); skyU.uSSAOFit.value = 1 / over; skyU.uSSAOK.value = Math.min(k, 2); skyU.uSSAOOn.value = 1;
  ssao.ms = performance.now() - t0;
  return true;
}

function contactFrame() {
  enhU.uSeeLight.value = state.mode === 'room' ? (roomView.see === 1 ? 1 : 0) : roomView.isle;
  enhU.uSeeGradeOn.value = state.mode !== 'room' && atmo.graded ? 1 : 0;
  { const lm = art('lmist'), on = lm > 0 && lightCfg.on && state.mode === 'isle'; enhU.uLMist.value = on ? lm : 0;
    if (on) { const amb = enhU.uAmbient.value, sy = Math.min(Math.max(enhU.uSunW.value.y * 1.5 + 0.3, 0), 1), lvl = Math.min(Math.max(amb + (1 - amb) * enhU.uSunScale.value * sy, 0.12), 1), k = lvl + (1 - lvl) * artCfg.lmistGlow, c = artCfg.lmistCol; enhU.uLMistCol.value.set(c[0] * k, c[1] * k, c[2] * k); } }
  skyU.uHOn.value = state.mode === 'isle' && state.isleShown && isleShade.isle === state.isleShown ? 1 : 0; skyU.uOccOn.value = skyU.uHOn.value && isleShade.occReady ? 1 : 0;
  const on = state.mode === 'isle' && art('contact') > 0 && ((isleLayers.actors && isleLayers.actors.visible) || heroShown());
  let n = 0;
  if (on) {
    const t = controls.target, list = [], v = new THREE.Vector3();
    for (const g of [...(isleLayers.actors && isleLayers.actors.visible ? isleLayers.actors.children : []), ...(heroShown() ? [heroShown()] : [])]) {
      if (!g.userData || !g.userData.actor || !g.visible) continue;
      if (g.userData.contactR === undefined) {   // its footprint, once
        const b = new THREE.Box3().setFromObject(g), sz = b.getSize(new THREE.Vector3());
        g.userData.contactR = isFinite(sz.x) ? Math.min(Math.max(Math.max(sz.x, sz.z) * 0.42, 120), 700) : 0;
      }
      if (!g.userData.contactR) continue;
      g.getWorldPosition(v); list.push([v.x, v.y, v.z, g.userData.contactR, (v.x - t.x) ** 2 + (v.z - t.z) ** 2]);
    }
    list.sort((a, b) => a[4] - b[4]);
    n = Math.min(list.length, 48);
    for (let i = 0; i < n; i++) enhU.uContact.value[i].set(list[i][0], list[i][1], list[i][2], list[i][3]);
  }
  enhU.uContactN.value = n; enhU.uContactK.value = art('contact');
}
// redraw whatever place is on screen after new data arrives (scenes, models, animations)
function refreshPlace() {
  setMode(state.mode);
  if (state.mode === 'room' && isoView.room) { if (isoView.sceneNum === undefined) showRoom(isoView.room.n); else drawRoom(false); }
  else if (state.mode === 'isle' && state.isleShown && !state.batch) showIsland(state.isleShown);
  else if (state.mode === 'isle' && state.isleShown) state.pendingIsle = state.isleShown.name;
}

