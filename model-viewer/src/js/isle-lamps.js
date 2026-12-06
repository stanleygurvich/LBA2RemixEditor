/* --- Island lamps ---
   A lamp is found by what it shows: a model whose faces or spheres are drawn in the palette's glowing colours
   (bright, warm, saturated: lamp globes, lit windows), with that glow raised off the ground (yellow flowers stay
   flowers). The light sits in the middle of the glow. Pick lamps adds or removes any model by hand. The lamps
   near the view light the ground, the objects and the actors, as strongly as the time of day says: none by day,
   some at sunset, full at night. */
function glowColour(pal, c) {
  const [h, s, l] = rgbToHsl(pal[c * 3] / 255, pal[c * 3 + 1] / 255, pal[c * 3 + 2] / 255), deg = h * 360;
  return l > 0.62 && s > 0.35 && deg > 25 && deg < 70;
}
// where a model glows (model space), or null; with `anyHeight`, glow near the ground counts too
function glowSpot(isle, n, anyHeight) {
  const bm = isleBody(isle, n); if (!bm || !isle.colours) return null;
  const B = bm.body, W = B.world, pal = isle.colours.pal, sum = [0, 0, 0]; let k = 0;
  const pt = i => Array.isArray(W[0]) ? W[i] : [W[i * 3], W[i * 3 + 1], W[i * 3 + 2]];
  const lit = c => glowColour(pal, Math.min((c & 255) + 12, (c & 255) | 15));   // a ramp's lit end
  const add = (q, w) => { if (!q) return; for (let a = 0; a < 3; a++) sum[a] += q[a] * w; k += w; };
  for (const p of B.polys) if (p.rtype >= 1 && p.rtype <= 7 && lit(p.color)) for (const v of p.verts) add(pt(v), 1);
  for (const sp of B.spheres || []) if (lit(sp.color)) add(pt(sp.p), 4);
  if (!k) return null;
  const c = sum.map(v => v / k);
  return anyHeight || c[1] > 450 ? c : null;
}
// the light of a model (model space) when it is a lamp, else null: found, or picked by hand (then at its glow or near its top)
function lampSpot(isle, n) {
  isle.lampSpots = isle.lampSpots || new Map();
  const key = `${isle.name}:${n}`, forced = lampCfg.isle.get(key);
  const memo = `${n}:${forced}`;
  if (isle.lampSpots.has(memo)) return isle.lampSpots.get(memo);
  let v = null;
  if (forced === false) v = null;
  else if (forced === true) {
    v = glowSpot(isle, n, true);
    if (!v) { const bm = isleBody(isle, n), b = bm && bm.body.header.bbox; v = b ? [(b[0] + b[1]) / 2, b[2] + (b[3] - b[2]) * 0.85, (b[4] + b[5]) / 2] : null; }
  } else v = glowSpot(isle, n, false);
  isle.lampSpots.set(memo, v); return v;
}
function saveIsleLamps() { try { localStorage.setItem('lba2.isleLamps', JSON.stringify(Object.fromEntries(lampCfg.isle))); } catch { } }
try { const saved = JSON.parse(localStorage.getItem('lba2.isleLamps') || 'null'); if (saved && typeof saved === 'object') lampCfg.isle = new Map(Object.entries(saved).filter(([, v]) => typeof v === 'boolean')); } catch { }
// lamp glow on islands: a camera-facing halo per lamp (one draw for all), added on top: a bright core and a soft
// wide halo, nudged toward the camera so the lamp's own globe doesn't cut it
const lampGlow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uGlow: { value: 0 }, uGlowSize: { value: 1600 }, uGlowCol: { value: new THREE.Color(1.0, 0.72, 0.38) } },
  vertexShader: `uniform float uGlowSize; varying vec2 vUv; varying vec3 vCol;
    void main() {
      vUv = position.xy * 2.0;
      #ifdef USE_INSTANCING_COLOR
      vCol = instanceColor;
      #else
      vCol = vec3(1.0, 0.72, 0.38);
      #endif
      vec3 c = (modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
      c += normalize(-c) * 350.0;
      c.xy += position.xy * uGlowSize;
      gl_Position = projectionMatrix * vec4(c, 1.0);
    }`,
  fragmentShader: `uniform float uGlow; uniform vec3 uGlowCol; varying vec2 vUv; varying vec3 vCol;
    void main() {
      float r2 = dot(vUv, vUv); if (r2 >= 1.0) discard;
      float a = (exp(-r2 * 22.0) * 1.1 + exp(-r2 * 4.5) * 0.32) * (1.0 - r2) * uGlow;
      gl_FragColor = vec4(mix(vCol, vec3(1.0, 0.95, 0.85) * max(max(vCol.r, vCol.g), vCol.b), exp(-r2 * 30.0)) * a, 1.0);
    }`,
}), 256);
lampGlow.frustumCulled = false; lampGlow.renderOrder = 20; lampGlow.count = 0; lampGlow.visible = false; scene.add(lampGlow);
{ const c0 = new THREE.Color(1.0, 0.72, 0.38); for (let i = 0; i < 256; i++) lampGlow.setColorAt(i, c0); }   // per-halo colours
// lamp shadows: the four lamps nearest the view each look straight down (a 120° view) and keep, per texel, the
// distance to the nearest thing, in their tile of one 1024² map; near 300 so a lamp's own globe doesn't blind it
const lampShadow = {
  rt: new THREE.WebGLRenderTarget(2048, 2048, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),   // (1024² tiles: at 512 a light at hand height drew blocky, stepped shadows)
  cams: [0, 1, 2, 3].map(() => { const c = new THREE.PerspectiveCamera(120, 1, 300, 6000); c.layers.set(1); return c; }),
  mat: new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uLampPos: { value: new THREE.Vector3() }, uFar: { value: 6000 }, uSwayTime: isleObjUniforms.uSwayTime, uSwayAmp: isleObjUniforms.uSwayAmp }, defaultAttributeValues: { ...SWAY_DEFAULTS },
    vertexShader: SWAY_GLSL + 'uniform vec3 uLampPos; varying float vD; void main() { vec4 w = vec4(swayed((modelMatrix * vec4(position, 1.0)).xyz, position), 1.0); vD = length(w.xyz - uLampPos); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uFar; varying float vD;
      void main() { vec4 r = fract(vec4(1.0, 255.0, 65025.0, 16581375.0) * clamp(vD / uFar, 0.0, 0.9999)); gl_FragColor = r - r.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0); }` }),
};
enhU.uLampShadowMap.value = lampShadow.rt.texture;
// the lamps' shadow maps: while the view holds still and the lamps stay where they are, drawn every sixth frame (the maps
// keep what they held in between: each is the scene drawn once more)
function renderLampShadows(list, n) {
  const k = lightCfg.shadows ? Math.min(n, quality.lampSh, lampShadowMax) : 0;
  let key = k + '|' + lampCfg.reach; for (let i = 0; i < k; i++) key += `|${list[i][0]},${list[i][1]},${list[i][2]},${list[i][7] || 1},${list[i][8] || ''}`;
  if (k && still.n >= still.wait && key === lampShadow.key && still.frame % still.every !== 5) { enhU.uLampShadowN.value = lampShadow.lastN || 0; return; }
  lampShadow.key = key; renderLampShadowsNow(list, n, k); lampShadow.lastN = enhU.uLampShadowN.value;
}
function renderLampShadowsNow(list, n, k) {
  enhU.uLampShadowN.value = 0;
  if (!k) return;
  const far = lampCfg.reach * 1280, rt = lampShadow.rt, prev = scene.overrideMaterial, bg = scene.background, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  scene.overrideMaterial = lampShadow.mat; scene.background = null; renderer.setClearColor(0xffffff, 1);
  lampShadow.mat.uniforms.uFar.value = far; enhU.uLampShadowFar.value = far;
  const own = list.map(q => q[4]).filter(Boolean); for (const g of own) g.traverse(o => o.layers.disable(1));   // lamps don't shadow their own light
  for (let i = 0; i < k; i++) {
    const cam = lampShadow.cams[i], [x, y, z] = list[i];
    const fi = far * (list[i][7] || 1);   // as far as this light reaches (uIsleLamp.w), so the shadow never ends before the light does
    // street lamps look straight down; Twinsen's own light (at hand height, beside the people it lights) looks where its
    // shadows fall: the flashlight along its beam, the magic ball at the nearest character by him (else straight down)
    let dir = null; const hk = list[i][8] || '';
    if (/^hero-/.test(hk) && heroWho()) {
      if (hk === 'hero-flash' && typeof heroSpotDir === 'function') dir = heroSpotDir().clone().normalize();
      else if (isleLayers.actors) {
        const v = lampShadow.v2 || (lampShadow.v2 = new THREE.Vector3()); let best = null, bd = 1100;
        for (const g of isleLayers.actors.children) { if (!g.visible || !g.userData.actor) continue; g.getWorldPosition(v); const d = Math.hypot(v.x - x, v.z - z); if (d < bd) { bd = d; best = v.clone(); } }
        if (best) { best.y += 450; dir = best.sub(new THREE.Vector3(x, y, z)).normalize(); }
      }
    }
    cam.position.set(x, y, z);
    if (dir) { cam.fov = 110; cam.near = 150;   // (nothing right at the light: a hand, a sleeve, a spark would black out half its beam)
      cam.up.set(0, 1, 0); if (Math.abs(dir.y) > 0.95) cam.up.set(0, 0, -1); cam.lookAt(x + dir.x, y + dir.y, z + dir.z); }
    else { cam.fov = 120; cam.near = 300; cam.up.set(0, 0, -1); cam.lookAt(x, y - 1, z); }
    cam.far = fi; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    lampShadow.mat.uniforms.uLampPos.value.set(x, y, z); lampShadow.mat.uniforms.uFar.value = fi;
    rt.viewport.set((i % 2) * 1024, Math.floor(i / 2) * 1024, 1024, 1024); rt.scissor.copy(rt.viewport); rt.scissorTest = true;
    // Twinsen's own light (the magic ball, the flashlight): the other characters throw a shadow from it only when he is
    // right by them (from further it looked wrong: whole crowds shadowed by a light in his hand)
    const heroOff = [];
    const hw = /^hero-/.test(list[i][8] || '') && isleLayers.actors ? heroWho() : null;
    if (hw) {
      const v = lampShadow.v || (lampShadow.v = new THREE.Vector3());
      for (const g of isleLayers.actors.children) {
        if (!g.visible || !g.userData.actor) continue; g.getWorldPosition(v);
        if (Math.hypot(v.x - hw.x, v.z - hw.z) > 900) g.traverse(o => { if (o.isMesh && o.layers.isEnabled(1)) { o.layers.disable(1); heroOff.push(o); } });
      }
    }
    renderer.setRenderTarget(rt); renderer.render(scene, cam);
    for (const o of heroOff) o.layers.enable(1);
    enhU.uLampShadowMat.value[i].multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  }
  renderer.setRenderTarget(null); rt.scissorTest = false; rt.viewport.set(0, 0, 2048, 2048); rt.scissor.set(0, 0, 2048, 2048);
  for (const g of own) g.traverse(o => { if (o.isMesh && !o.userData.noShadow) o.layers.enable(1); });
  scene.overrideMaterial = prev; scene.background = bg; renderer.setClearColor(cc, ca);
  enhU.uLampShadowN.value = k;
}
// every frame: the lamps nearest to what the camera looks at, at the time of day's strength
