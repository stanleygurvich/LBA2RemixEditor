/* --- Moving the view with W A S D (R up, F down, Shift faster), when switched on in the top bar: the camera and what
   it looks at move together, along the ground the way the camera faces. --- */
const wasd = { on: false, keys: new Set(), last: 0, held: 0, mult: 1 };
try { wasd.on = localStorage.getItem('lba2.wasd') === '1'; const m = parseFloat(localStorage.getItem('lba2.wasdSpeed')); if (m > 0) wasd.mult = m; } catch { }
opt('optWasd').checked = wasd.on;
opt('optWasd').addEventListener('change', e => { wasd.on = e.target.checked; wasd.keys.clear(); try { localStorage.setItem('lba2.wasd', wasd.on ? '1' : '0'); } catch { } });
window.addEventListener('keyup', e => { wasd.keys.delete(e.key.toLowerCase()); });
window.addEventListener('blur', () => wasd.keys.clear());
function wasdFrame(now) {
  const dt = Math.min((now - (wasd.last || now)) / 1000, 0.1); wasd.last = now;
  if (!wasd.on || !wasd.keys.size || state.mode === 'room' || (play && play.on)) { wasd.held = 0; return; }
  const K = wasd.keys, f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0;
  if (f.lengthSq() < 1e-6) f.set(0, 0, -1); f.normalize();
  const r = new THREE.Vector3(-f.z, 0, f.x), mv = new THREE.Vector3();
  if (K.has('w')) mv.add(f); if (K.has('s')) mv.sub(f); if (K.has('d')) mv.add(r); if (K.has('a')) mv.sub(r);
  if (K.has('r') || K.has('e')) mv.y += 1; if (K.has('f') || K.has('q')) mv.y -= 1;
  if (!mv.lengthSq()) { wasd.held = 0; return; }
  wasd.held += dt;   // a held key speeds up a little (to half as fast again)
  const speed = Math.max(camera.position.distanceTo(controls.target), 2000) * Math.min(1 + wasd.held * 0.5, 1.5) * wasd.mult * (K.has('shift') ? 3 : 1);
  mv.normalize().multiplyScalar(speed * dt); camera.position.add(mv); controls.target.add(mv);
}
// right-click the WASD toggle: its speed (Slow, Medium, Fast, or anything between)
function updateWasdMenu() {
  opt('wasdSpeed').value = Math.round(wasd.mult * 100); opt('wasdSpeedVal').textContent = Math.round(wasd.mult * 100) + '%';
  document.querySelectorAll('#wasdMenu button').forEach(b => b.classList.toggle('on', Math.abs(+b.dataset.sp - wasd.mult) < 0.01));
}
function setWasdSpeed(m) { wasd.mult = Math.max(0.1, Math.min(3, m)); try { localStorage.setItem('lba2.wasdSpeed', String(wasd.mult)); } catch { } updateWasdMenu(); }
opt('optWasd').parentElement.addEventListener('contextmenu', e => {
  e.preventDefault(); const m = opt('wasdMenu'), r = e.currentTarget.getBoundingClientRect();
  m.style.left = Math.min(r.left, window.innerWidth - 210) + 'px'; m.style.top = (r.bottom + 4) + 'px'; m.hidden = false; updateWasdMenu();
});
document.querySelectorAll('#wasdMenu button').forEach(b => b.addEventListener('click', () => setWasdSpeed(+b.dataset.sp)));
opt('wasdSpeed').addEventListener('input', e => setWasdSpeed(+e.target.value / 100));
document.addEventListener('pointerdown', e => { const m = opt('wasdMenu'); if (!m.hidden && !m.contains(e.target)) m.hidden = true; });
window.addEventListener('keydown', e => { if (e.key === 'Escape') opt('wasdMenu').hidden = true; });
looksReady = true;

