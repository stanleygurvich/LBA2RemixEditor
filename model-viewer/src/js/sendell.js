/* --- Sendell's light: a faint blue light hovering over the ground where the mouse points (as if Sendell were helping
   Twinsen see), drifting after it, a soft glow round it and now and then a wisp. Kept in this browser (lba2.sendell). --- */
var sendellCfg = { on: false, pow: 0.55, reach: 0.4 };
try { const j = JSON.parse(localStorage.getItem('lba2.sendell') || 'null'); if (j) Object.assign(sendellCfg, j); } catch { }
const saveSendell = () => { try { localStorage.setItem('lba2.sendell', JSON.stringify(sendellCfg)); } catch { } };
var sendell = { at: null, glow: null, last: 0, wispT: 0, ray: new THREE.Raycaster() };
function sendellToggle() { sendellCfg.on = !sendellCfg.on; saveSendell(); if (opt('lpSendell')) opt('lpSendell').checked = sendellCfg.on; if (!sendellCfg.on) sendell.at = null; if (play.on) playHud(); status(`Sendell’s light ${sendellCfg.on ? 'on: it follows the mouse' : 'off'}.`); }
// where the mouse points on the ground (or the sea): marched along the view ray
function sendellAim() {
  const isle = state.isleShown, P = isle && isle.parsed; if (!P || !eyeMouse.on) return null;
  sendell.ray.setFromCamera({ x: eyeMouse.x, y: eyeMouse.y }, camera); const O = sendell.ray.ray.origin, D = sendell.ray.ray.direction;
  let t0 = 0, t = 40;
  for (let i = 0; i < 90 && t < 60000; i++, t0 = t, t *= 1.12) {
    const x = O.x + D.x * t, y = O.y + D.y * t, z = O.z + D.z * t, g = groundHeight(P, x, z), h = g === null ? Y_SEA : Math.max(g, Y_SEA);
    if (y <= h) { let a = t0, b = t; for (let k = 0; k < 8; k++) { const m = (a + b) / 2, gx = O.x + D.x * m, gz = O.z + D.z * m, gg = groundHeight(P, gx, gz), hh = gg === null ? Y_SEA : Math.max(gg, Y_SEA); if (O.y + D.y * m <= hh) b = m; else a = m; }
      return new THREE.Vector3(O.x + D.x * b, O.y + D.y * b, O.z + D.z * b); }
  }
  return null;
}
function sendellFrame(now) {
  const want = sendellCfg.on && state.mode === 'isle' && lightCfg.on, dt = Math.min(0.1, Math.max(0, (now - (sendell.last || now)) / 1000)); sendell.last = now;
  if (!want) { sendell.at = null; if (sendell.glow) sendell.glow.visible = false; return; }
  const hit = sendellAim(); if (hit) { hit.y += 150 + 25 * Math.sin(now / 1000 * 1.7); if (!sendell.at) sendell.at = hit.clone(); else sendell.at.lerp(hit, 1 - Math.exp(-dt * 6)); }
  if (!sendell.at) return;
  if (!sendell.glow) {
    sendell.glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * 70.0; gl_Position = projectionMatrix * c; }',
      fragmentShader: 'uniform float uT; varying vec2 vUv; void main() { float r2 = dot(vUv, vUv); if (r2 > 1.0) discard; float a = (exp(-r2 * 18.0) * 0.9 + exp(-r2 * 3.5) * 0.25) * (1.0 - r2) * (0.85 + 0.15 * sin(uT * 2.3)); gl_FragColor = vec4(vec3(0.55, 0.86, 1.0) * a, 1.0); }' }));
    sendell.glow.renderOrder = 21; sendell.glow.frustumCulled = false; scene.add(sendell.glow);
  }
  sendell.glow.visible = true; sendell.glow.position.copy(sendell.at); sendell.glow.material.uniforms.uT.value = now / 1000;
  if (now >= sendell.wispT && typeof magicWispDrift === 'function') { sendell.wispT = now + 450 + Math.random() * 600; try { magicWispDrift(sendell.at.clone()); } catch { } }
}
opt('lpSendell').checked = sendellCfg.on;
opt('lpSendell').addEventListener('change', e => { if (e.target.checked !== sendellCfg.on) sendellToggle(); });
