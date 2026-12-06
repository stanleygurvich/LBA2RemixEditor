/* --- Puddle reflections ---
   The place seen in a mirror at the ground height around the view (the camera reflected in that plane, its near
   plane bent onto the mirror so nothing under it shows), drawn at half size into a texture the puddles read
   through the same projection. One extra draw of the scene while the ground is wet. */
const puddle = { rt: new THREE.WebGLRenderTarget(2, 2), cam: new THREE.PerspectiveCamera(), plane: new THREE.Plane(), clip: new THREE.Vector4(),
  bias: new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1) };
// is any sea on screen (where its mirror would show): rays through a 13×9 grid of the screen meet the sea's level where no
// ground stands above it (past the island, a hole in the ground, ground under the water) and no hill hides, within 40,000
const seaRay = new THREE.Raycaster(), seaNdc = new THREE.Vector2();
function seaOnScreen(isle) {
  const P = isle.parsed;
  for (let j = 0; j < 9; j++) for (let i = 0; i < 13; i++) {
    seaNdc.set(i / 12 * 2 - 1, j / 8 * 2 - 1); seaRay.setFromCamera(seaNdc, camera); const d = seaRay.ray.direction, org = seaRay.ray.origin;
    if (d.y >= -1e-4 || org.y <= Y_SEA) continue;   // up into the sky
    const t = (Y_SEA - org.y) / d.y; if (t > Math.min(camera.far, 40000)) continue;   // (further: lost in the haze)
    let hid = false; for (let k = 1; k < 10 && !hid; k++) { const s2 = t * k / 10, gy = groundHeight(P, org.x + d.x * s2, org.z + d.z * s2); if (gy !== null && gy > org.y + d.y * s2) hid = true; }   // a hill in the way
    if (hid) continue;
    const x = org.x + d.x * t, z = org.z + d.z * t, w = groundWord(P, x, z);
    if (w === null || (!((w >>> 4) & 3) && !((w >>> 6) & 3))) return true;
    const gh = groundHeight(P, x, z); if (gh !== null && gh <= Y_SEA + 1) return true;
  }
  return false;
}
function renderPuddleReflection() {
  const isle = state.isleShown;
  const wetOn = enhU.uWet.value > 0, seaOn = seaCfg.refl > 0 && lightCfg.on && seaU.uSeaFx.value !== 0 && state.mode === 'isle' && !!(isle && isle.parsed) && seaOnScreen(isle);   // (no sea in sight: no mirror to draw)
  if (state.mode !== 'isle' || !(wetOn || seaOn) || !isle || !isle.parsed) { enhU.uReflOn.value = 0; return; }
  const W = Math.max(2, renderer.domElement.width >> (1 + quality.mirror)), H = Math.max(2, renderer.domElement.height >> (1 + quality.mirror));
  if (puddle.rt.width !== W || puddle.rt.height !== H) puddle.rt.setSize(W, H);
  // the mirror's height: the ground under the point the camera orbits. It holds still while you turn and zoom
  // (a height chased every frame made the puddles swim until the camera stopped)
  // (the sea's own mirror is at sea level: when the ground isn't wet, or the view is over the water)
  const o = camera.position, t = controls.target, g = wetOn ? groundHeight(isle.parsed, t.x, t.z) : null;
  if (g === null && !seaOn) { enhU.uReflOn.value = 0; return; }
  if (still.n >= still.wait && puddle.drawn !== undefined && still.frame - puddle.drawn < 3 && enhU.uReflTex.value === puddle.rt.texture && enhU.uReflOn.value === 1) return;   // (the view holds still: the mirror as it was)
  puddle.drawn = still.frame;
  const seaMirror = g === null, h = seaMirror ? Y_SEA : g, N = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(t.x, h, t.z), cam = puddle.cam;
  camera.updateMatrixWorld();
  const cp = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), rot = new THREE.Matrix4().extractRotation(camera.matrixWorld);
  const view = at.clone().sub(cp).reflect(N).negate().add(at);
  const look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(cp), target = at.clone().sub(look).reflect(N).negate().add(at);
  cam.position.copy(view); cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(N); cam.lookAt(target);
  cam.near = camera.near; cam.far = camera.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
  enhU.uReflMat.value.copy(puddle.bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  // the near plane bent onto the mirror (as three's Reflector does)
  puddle.plane.setFromNormalAndCoplanarPoint(N, at).applyMatrix4(cam.matrixWorldInverse);
  const c = puddle.clip.set(puddle.plane.normal.x, puddle.plane.normal.y, puddle.plane.normal.z, puddle.plane.constant), e = cam.projectionMatrix.elements;
  const q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
  // draw it: dry (no feedback from the puddles themselves), no rain, the sky dome around the mirrored camera
  const wet = enhU.uWet.value, rainOn = rainMesh.visible, groundOn = isleLayers.terrain && isleLayers.terrain.visible;
  enhU.uWet.value = 0; enhU.uReflOn.value = 0; enhU.uReflTex.value = null; rainMesh.visible = false;
  const gizmoOn = isleGizmo.visible, turnOn = turnGizmo.visible; isleGizmo.visible = false; turnGizmo.visible = false;
  const grassOn = !!(grass.root && grass.root.visible); if (grass.root) grass.root.visible = false;
  // the ground's own bumps poked through a puddle's mirror; the sea's mirror (below all the ground) sees the island, from
  // above only (the ground seen from under the water would cover it), and not the sea itself
  const seaOn0 = isleLayers.sea ? isleLayers.sea.visible : false, side0 = groundMat.side, lagOn0 = !!(typeof lagoon === 'object' && lagoon.group && lagoon.group.visible);
  if (lagOn0) lagoon.group.visible = false;   // (a lagoon is under the water: nothing of it in the mirror)
  if (isleLayers.terrain) { if (seaMirror) groundMat.side = THREE.FrontSide; else isleLayers.terrain.visible = false; }
  if (seaMirror && isleLayers.sea) isleLayers.sea.visible = false;
  if (atmo.dome) { atmo.dome.position.copy(cam.position); atmo.dome.scale.setScalar(Math.min((2 * Math.abs(o.y - h) + 4000) / 1000, camera.far * 0.8 / 1000)); }   // reaching past the mirror, inside the far plane
  renderer.setRenderTarget(puddle.rt); renderer.render(scene, cam); renderer.setRenderTarget(null);
  if (atmo.dome) { atmo.dome.position.copy(camera.position); atmo.dome.scale.setScalar(1); }
  enhU.uWet.value = wet; rainMesh.visible = rainOn; isleGizmo.visible = gizmoOn; turnGizmo.visible = turnOn; if (grass.root) grass.root.visible = grassOn; if (isleLayers.terrain) isleLayers.terrain.visible = groundOn;
  groundMat.side = side0; if (isleLayers.sea) isleLayers.sea.visible = seaOn0; if (lagOn0) lagoon.group.visible = true;
  enhU.uReflTex.value = puddle.rt.texture; enhU.uReflH.value = h; enhU.uReflOn.value = 1;
}

