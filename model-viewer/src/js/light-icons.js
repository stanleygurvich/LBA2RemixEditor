/* --- Light icons: a bulb at every light on the island (the game's lamps, the objects and actors you made lights, the
   lights you put down), drawn over everything so one hidden in a wall can still be found. Click one to edit that light.
   The top bar's Icons switches them off. --- */
const lightIcons = { on: true, list: [], sel: null };
try { lightIcons.on = localStorage.getItem('lba2.lightIcons') !== '0'; } catch { }
opt('optLightIcons').checked = lightIcons.on;
opt('optLightIcons').addEventListener('change', e => { lightIcons.on = e.target.checked; try { localStorage.setItem('lba2.lightIcons', lightIcons.on ? '1' : '0'); } catch { } });
{ // the badge: a dark disc (alpha) with a bulb on it (red), so it reads on bright and dark ground alike
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = 'rgb(0,255,0)'; x.beginPath(); x.arc(32, 32, 30, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgb(255,255,0)'; x.beginPath(); x.arc(32, 25, 13, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.moveTo(23, 31); x.lineTo(41, 31); x.lineTo(38, 41); x.lineTo(26, 41); x.closePath(); x.fill();
  x.fillRect(26, 43, 12, 3); x.fillRect(26, 48, 12, 3); x.fillRect(29, 53, 6, 3);
  const N = 512, geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  geo.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  geo.setAttribute('aSel', new THREE.BufferAttribute(new Float32Array(N), 1));
  geo.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(N), 1));
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uTex: { value: new THREE.CanvasTexture(c) }, uPx: { value: 1 } },
    vertexShader: `attribute vec3 aCol; attribute float aSel; attribute float aKind; uniform float uPx; varying vec3 vCol; varying float vSel; varying float vKind;
      void main() { vCol = aCol; vSel = aSel; vKind = aKind; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = (aSel > 0.5 ? 34.0 : 24.0) * uPx; }`,
    fragmentShader: `uniform sampler2D uTex; varying vec3 vCol; varying float vSel; varying float vKind;
      void main() {
        vec2 q = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y); vec4 t = texture2D(uTex, q);
        float r = length(gl_PointCoord - 0.5) * 2.0, ring = vSel * smoothstep(0.84, 0.9, r) * (1.0 - smoothstep(0.96, 1.0, r));
        vec3 c = vKind > 0.5 ? mix(vCol * 0.55, vec3(0.07, 0.06, 0.05), t.r) : mix(vec3(0.07, 0.06, 0.05), vCol, t.r);   // a mood light: the other way round
        c = mix(c, vec3(1.0, 0.82, 0.38), ring);
        float a = max(t.a * 0.88, ring);
        if (a < 0.02) discard;
        gl_FragColor = vec4(c, a);
      }` });
  lightIcons.points = new THREE.Points(geo, mat); lightIcons.points.frustumCulled = false; lightIcons.points.renderOrder = 40; lightIcons.points.visible = false;
  scene.add(lightIcons.points);
}
let lampsSeen = null;   // the lights isleLampFrame gathered this frame, if it did
function lightIconFrame() {
  const isle = state.isleShown, P = lightIcons.points;
  const on = lightIcons.on && !(play && play.on) && state.mode === 'isle' && isle && isle.parsed && isleEdit.groupOf;
  if (!on) { P.visible = false; lightIcons.list = []; lampsSeen = null; return; }
  const all = lampsSeen || collectLights(isle, controls.target, 0); lampsSeen = null;
  const n = Math.min(all.length, 512), pos = P.geometry.attributes.position, col = P.geometry.attributes.aCol, sel = P.geometry.attributes.aSel, kind = P.geometry.attributes.aKind;
  const sk = kitLight.sel ? kitLight.sel.key : lightEdit.on ? selKey(lightEdit.sel) : null;
  for (let i = 0; i < n; i++) {
    const q = all[i], c = q[5] || [1, 0.8, 0.5], m = Math.max(c[0], c[1], c[2], 0.001);
    pos.setXYZ(i, q[0], q[1], q[2]); col.setXYZ(i, c[0] / m, c[1] / m, c[2] / m); sel.setX(i, q[8] === sk ? 1 : 0); kind.setX(i, q[9] && q[9].mood ? 1 : 0);
  }
  pos.needsUpdate = col.needsUpdate = sel.needsUpdate = kind.needsUpdate = true;
  P.geometry.setDrawRange(0, n); P.material.uniforms.uPx.value = renderer.getPixelRatio(); P.visible = n > 0;
  lightIcons.list = all.slice(0, n).map(q => [q[0], q[1], q[2], q[8]]);
}
// the icon under a screen point (the nearest within its badge), or null
function lightIconAt(cx, cy) {
  if (!lightIcons.points.visible) return null;
  const r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3(); let best = null, bd = 14;
  for (const [x, y, z, key] of lightIcons.list) {
    v.set(x, y, z).project(camera); if (v.z > 1 || v.z < -1) continue;
    const d = Math.hypot((v.x + 1) / 2 * r.width + r.left - cx, (1 - v.y) / 2 * r.height + r.top - cy);
    if (d < bd) { bd = d; best = key; }
  }
  return best;
}
// what an icon's key points at, as a light-editing pick
function lightSelOf(isle, key) {
  if (key.startsWith('free:')) return { kind: 'free', i: +key.slice(5) };
  { const bm = key.match(/^(.*)\|b(\d+)$/); if (bm) { const o = lightSelOf(isle, bm[1]); return o ? { kind: 'beacon', key: bm[1], i: +bm[2], owner: o, d: o.d, sec: o.sec } : null; } }   // a beacon on a thing
  const em = key.match(/^(.*)\|e(\d+)$/);
  if (em) { const b = lightSelOf(isle, em[1]); return b && b.kind === 'decor' ? { kind: 'emit', key: em[1], i: +em[2], d: b.d, sec: b.sec } : null; }
  if (key.startsWith(isle.name + ':a')) return { kind: 'actor', key };
  const [, sid, di] = key.split(':'), sec = isle.parsed.sections.find(x => String(x.id) === sid), d = sec && sec.decors[+di];
  return d ? { kind: 'decor', key, d, sec } : null;
}
// clicking an icon: Edit lights, with that light picked (the gizmo on it)
function grabLight(key) {
  const isle = state.isleShown; if (!isle) return;
  if (String(key).startsWith('kit:')) { kitLightGrab(key); return; }
  kitLight.sel = null;
  const sel = lightSelOf(isle, key); if (!sel) return;
  if (objEdit && objEdit.on) { if (selOfEdited(sel)) { editPickLight(sel); return; } exitObjEdit(); }   // another object's light: done editing this model
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  if (kitEdit && kitEdit.open) closeKit();
  lightEdit.adding = null; pickLightSel(sel, 'light'); updateLightsUi();
  status(`${lightName(sel)}. Drag the arrows to move the light (Shift finer); Delete removes it.`);
}
view.addEventListener('pointerdown', e => {   // before the view's own handlers, so the click doesn't also pick or turn
  if (e.button !== 0 || e.target !== renderer.domElement || gzAxis() !== null) return;
  const key = lightIconAt(e.clientX, e.clientY); if (!key) { if (kitLight.sel) { kitLight.sel = null; if (objEdit && objEdit.on) renderLayers(); } return; }
  e.stopPropagation(); e.preventDefault(); pickDown = null;
  if (String(key).startsWith('free:') && state.isleShown && isleEdit.tool === 'objects') {   // a light you put down: Ctrl+click adds it; a grouped one picks its group
    const f = freeListOf(state.isleShown)[+String(key).slice(5)];
    if (f && (e.ctrlKey || e.metaKey)) { mselToggle(null, f); return; }
    const gid = groupOfLight(f); if (gid && msel.group !== gid) { pickGroup(gid); return; }
  }
  grabLight(key);
}, true);
renderer.domElement.addEventListener('pointermove', e => {
  if (e.buttons) return;
  const over = !!(lightIcons.points.visible && gzAxis() === null && lightIconAt(e.clientX, e.clientY));
  if (over !== !!lightIcons.hover) { lightIcons.hover = over; renderer.domElement.style.cursor = over ? 'pointer' : ''; }
});

