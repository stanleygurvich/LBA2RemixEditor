/* --- The Objects panel: dragged by its bar (double-click puts it back), folded to it, its help shown or not --- */
const ipPos = { x: null, y: null, fold: false, help: false };
try { Object.assign(ipPos, JSON.parse(localStorage.getItem('lba2.panel') || '{}')); } catch { }
function placeIslePanel() { const p = opt('islePanel'); p.style.left = p.style.top = p.style.right = p.style.maxHeight = ''; }   // (it lives in the dock: see The shell)
const saveIp = () => { try { localStorage.setItem('lba2.panel', JSON.stringify(ipPos)); } catch { } };
new ResizeObserver(() => { if (ipPos.x !== null) placeIslePanel(); }).observe(view);   // a narrower window keeps it on screen
opt('ipHead').addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.target.closest('button')) return;
  const head = opt('ipHead'), r = opt('islePanel').getBoundingClientRect(), v = view.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
  e.preventDefault(); head.setPointerCapture(e.pointerId); head.classList.add('dragging');
  const move = ev => { ipPos.x = Math.round(ev.clientX - v.left - dx); ipPos.y = Math.round(ev.clientY - v.top - dy); placeIslePanel(); };
  const up = () => { head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', up); head.classList.remove('dragging'); saveIp(); };
  head.addEventListener('pointermove', move); head.addEventListener('pointerup', up);
});
opt('ipHead').addEventListener('dblclick', e => { if (e.target.closest('button')) return; ipPos.x = ipPos.y = null; placeIslePanel(); saveIp(); });
opt('ipFold').addEventListener('click', () => { ipPos.fold = !ipPos.fold; placeIslePanel(); saveIp(); });
opt('ipHelp').addEventListener('click', () => { ipPos.help = !ipPos.help; placeIslePanel(); saveIp(); });
new ResizeObserver(() => placeIslePanel()).observe(view);
placeIslePanel();

