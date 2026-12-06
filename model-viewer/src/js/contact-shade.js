/* --- Contact shade under objects (Art: Under objects): the island's ground shade is one picture for the whole island
   (~130 units a pixel, blurred wide), so a bench or a cart left almost nothing under it and the ground's painted shadow
   was all there was. This is a second, sharp picture (20 units a pixel, 30 000 across) of the objects round where you
   look, from above: what stands 15–500 up counts fully (a bench's seat, a cart), higher less, nothing past 2600 (roofs,
   canopies: the broad shade and the trees' discs do those); blurred ~70 units, so the ground goes dark right under and
   beside them. Made again when you move a quarter of the way out, and when objects change. --- */
var fineAO = { rtA: null, rtB: null, cx: NaN, cz: NaN, dirty: true, mat: null, isle: null, N: 1536, px: 20, at: 0 };
function fineAOMat() {
  if (fineAO.mat) return fineAO.mat;
  // each object drawn from above round its own origin: shrunk by Size (under 100%) and, lifted off the ground, smaller
  // still and fainter, gone by about a storey up
  fineAO.mat = new THREE.ShaderMaterial({ uniforms: { uHMap: skyU.uHMap, uHGrid: skyU.uHGrid, uRect: { value: new THREE.Vector4() }, uShrink: { value: 1 } },
    vertexShader: `${GROUND_AT_GLSL}
      uniform vec4 uRect; uniform float uShrink; varying vec3 vW; varying float vLift;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0); vec3 o = modelMatrix[3].xyz; float lift = max(o.y - groundAt(o.xz), 0.0);
        vW = w.xyz; vLift = lift;
        vec2 xz = o.xz + (w.xz - o.xz) * uShrink * (1.0 - 0.5 * smoothstep(0.0, 1200.0, lift));
        gl_Position = vec4((xz - uRect.xy) / uRect.zw * 2.0 - 1.0, 0.5, 1.0);
      }`,
    fragmentShader: `precision highp float; ${GROUND_AT_GLSL}
      varying vec3 vW; varying float vLift; out vec4 fragColor;
      void main() { float h = vW.y - groundAt(vW.xz), v = smoothstep(15.0, 90.0, h) * (1.0 - smoothstep(500.0, 2600.0, h)) * (1.0 - smoothstep(0.0, 1300.0, vLift)); fragColor = vec4(v, v, v, 1.0); }`,
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  return fineAO.mat;
}
function bakeFineAO() {
  const isle = state.isleShown; if (!isle || !isleShade.occReady || isleShade.isle !== isle) return;   // the heights come with the island's shade
  const N = fineAO.N, span = N * fineAO.px, M = shadeMats(), mat = fineAOMat(), size = artCfg.objAOSize ?? 1;
  mat.uniforms.uShrink.value = Math.min(1, 0.45 + 0.55 * size); fineAO.size = size;
  for (const k of ['rtA', 'rtB']) if (!fineAO[k]) fineAO[k] = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const t = controls.target, cx = Math.round(t.x / 512) * 512, cz = Math.round(t.z / 512) * 512, ox = cx - span / 2, oz = cz - span / 2;
  mat.uniforms.uRect.value.set(ox, oz, span, span);
  for (const g of [isleLayers.objects, isleLayers.kits]) if (g) g.traverse(o => { if (o.isMesh) o.layers.enable(4); });
  const cam = M.cam, h = span * 0.6;
  cam.left = -h; cam.right = h; cam.top = h; cam.bottom = -h; cam.position.set(cx, 200000, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const prev = scene.overrideMaterial, bg = scene.background, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), rt = renderer.getRenderTarget();
  try {
    scene.overrideMaterial = mat; scene.background = null; renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(fineAO.rtA); renderer.clear(); renderer.render(scene, cam);
    scene.overrideMaterial = prev; scene.background = bg;
    M.quad.material = M.blur; M.blur.uniforms.uSigma.value = Math.max(0.8, 3.5 * size);   // Size: softer and wider past 100%, tighter under
    M.blur.uniforms.uSrc.value = fineAO.rtA.texture; M.blur.uniforms.uDir.value.set(1 / N, 0); renderer.setRenderTarget(fineAO.rtB); renderer.render(M.qs, M.qcam);
    M.blur.uniforms.uSrc.value = fineAO.rtB.texture; M.blur.uniforms.uDir.value.set(0, 1 / N); renderer.setRenderTarget(fineAO.rtA); renderer.render(M.qs, M.qcam);
  } finally { scene.overrideMaterial = prev; scene.background = bg; renderer.setRenderTarget(rt); renderer.setClearColor(cc, ca); }
  skyU.uFineMap.value = fineAO.rtA.texture; skyU.uFineRect.value.set(ox, oz, span, span);
  Object.assign(fineAO, { cx, cz, isle, dirty: false });
}
function fineAOFrame(now) {
  if (!fineAO) return;
  const on = state.mode === 'isle' && skyU.uObjAO.value > 0 && isleShade.occReady && isleShade.isle === state.isleShown;
  if (!on || fineAO.isle !== state.isleShown) skyU.uFineOn.value = 0;   // (while it is made again after a change, the last one shows)
  if (!on) return;
  if (fineAO.rtA && fineAO.isle === state.isleShown) skyU.uFineOn.value = 1;   // on again (after 0%): the picture it has still holds
  const t = controls.target, q = fineAO.N * fineAO.px * 0.25;
  if (fineAO.dirty || fineAO.isle !== state.isleShown || Math.abs(t.x - fineAO.cx) > q || Math.abs(t.z - fineAO.cz) > q) {
    if (now - fineAO.at < 120) return; fineAO.at = now;
    bakeFineAO(); skyU.uFineOn.value = fineAO.isle === state.isleShown ? 1 : 0;
  }
}

