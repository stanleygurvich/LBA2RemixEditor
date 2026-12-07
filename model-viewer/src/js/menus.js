/* --- Right-click menus: one look for all of them. A title (what you clicked), then groups of items: a small icon, the
   words, the key that does the same; a tick when it is on; a family of choices opens to the side (point at it, or →).
   Arrow keys walk the menu, Enter picks, ← and Esc go back. Right-drag still turns the view: a menu opens only for a
   right-click that does not move. --- */
const CM = (a, label, o = {}) => ({ a, label, ...o });
function ctxItemHtml(it) {
  if (!it) return '';
  if (typeof it === 'string') return `<div class="cmx-gh">${esc(it)}</div>`;
  const ic = it.on ? '&#10003;' : (it.icon || ''), tip = it.tip ? ` title="${esc(it.tip)}"` : '';
  if (it.sub) {
    const subs = it.sub.filter(Boolean); if (!subs.length) return '';
    return `<div class="cmx-par"><button class="cmx-it" data-sub="1"${tip}><span class="cmx-ic">${ic}</span><span class="cmx-l">${esc(it.label)}</span><span class="cmx-k">&#9656;</span></button><div class="cmx-sub">${subs.map(ctxItemHtml).join('')}</div></div>`;
  }
  return `<button class="cmx-it${it.danger ? ' del' : ''}${it.on ? ' on' : ''}" data-a="${esc(it.a)}"${tip}${it.off ? ' disabled' : ''}><span class="cmx-ic">${ic}</span><span class="cmx-l">${esc(it.label)}</span>${it.key ? `<span class="cmx-k">${esc(it.key)}</span>` : ''}</button>`;
}
// spec = { title, sub, groups: [[item | 'a small heading', …], …] }; an item: CM(act, words, { icon, key, tip, on, danger, sub: [items] })
document.addEventListener('contextmenu', e => {
  const t = e.target; if (!(t instanceof Element) || t.closest('input, textarea, select, [contenteditable="true"]')) return;
  if (t.closest('#ctxMenu, .cmx, #isoView')) e.preventDefault();
}, true);
function ctxShow(x, y, spec) {
  const m = opt('ctxMenu'), groups = (spec.groups || []).map(g => (g || []).filter(Boolean)).filter(g => g.some(it => typeof it !== 'string'));
  m.className = 'cmx';
  m.innerHTML = `<div class="cmx-head"><b>${esc(spec.title || 'Here')}</b>${spec.sub ? `<span>${esc(spec.sub)}</span>` : ''}</div>`
    + groups.map(g => `<div class="cmx-g">${g.map(ctxItemHtml).join('')}</div>`).join('');
  m.hidden = false; const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(6, Math.min(x, innerWidth - w - 6)) + 'px'; m.style.top = Math.max(6, Math.min(y, innerHeight - h - 6)) + 'px';
}
// the old list menus ([act, words] rows, ['h', heading], ['-']) in the same look; '● ' / '○ ' in front: a choice, on or off
function ctxFromList(items, title) {
  const groups = [[]]; let head = title || '';
  for (const [a, t] of items) {
    if (a === '-') { groups.push([]); continue; }
    if (a === 'h') { if (!head) head = t; else groups[groups.length - 1].push(t); continue; }
    const m = /^([●○]) (.*)$/.exec(t);
    groups[groups.length - 1].push(m ? CM(a, m[2], { on: m[1] === '●' }) : CM(a, t, { danger: /(^|-)(del|unlamp)$/.test(a) }));
  }
  return { title: head, groups };
}
// a family's choices beside it, on whichever side has room, and up from the bottom of the window
function ctxPlaceSub(par) {
  const sub = par.querySelector(':scope > .cmx-sub'); if (!sub) return;
  par.classList.remove('left'); sub.style.top = '';
  const r = par.getBoundingClientRect(); if (r.right + sub.offsetWidth > innerWidth - 6) par.classList.add('left');
  const sr = sub.getBoundingClientRect(); if (sr.bottom > innerHeight - 6) sub.style.top = (-5 - (sr.bottom - innerHeight + 6)) + 'px';
}
opt('ctxMenu').addEventListener('pointerover', e => {
  const par = e.target.closest('.cmx-par'); if (!par || par.dataset.placed === '1') return;
  for (const o of par.parentElement.querySelectorAll(':scope > .cmx-par.open')) if (o !== par) o.classList.remove('open');
  par.dataset.placed = '1'; ctxPlaceSub(par);
});
opt('ctxMenu').addEventListener('pointerout', e => { const par = e.target.closest('.cmx-par'); if (par && !par.contains(e.relatedTarget)) delete par.dataset.placed; });
opt('ctxMenu').addEventListener('click', e => {   // a family: a click opens or closes it (the others at its level close)
  const b = e.target.closest('button[data-sub]'); if (!b) return;
  const par = b.parentElement, open = !par.classList.contains('open');
  for (const o of par.parentElement.querySelectorAll(':scope > .cmx-par.open')) o.classList.remove('open');
  par.classList.toggle('open', open); if (open) ctxPlaceSub(par);
});
window.addEventListener('keydown', e => {   // arrow keys walk the menu
  const m = opt('ctxMenu'); if (m.hidden || !/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const cur = m.contains(document.activeElement) ? document.activeElement : null, level = cur ? cur.closest('.cmx-sub') || m : m;
  const items = [...level.querySelectorAll(':scope > .cmx-g > .cmx-it, :scope > .cmx-g > .cmx-par > .cmx-it, :scope > .cmx-it, :scope > .cmx-par > .cmx-it')].filter(b => !b.disabled);
  if (!items.length) return;
  const i = cur ? items.indexOf(cur) : -1;
  if (e.key === 'ArrowDown') items[(i + 1) % items.length].focus();
  else if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length].focus();
  else if (e.key === 'ArrowRight' && cur && cur.dataset.sub) { const par = cur.parentElement; par.classList.add('open'); ctxPlaceSub(par); const f = par.querySelector(':scope > .cmx-sub > .cmx-it, :scope > .cmx-sub > .cmx-par > .cmx-it'); if (f) f.focus(); }
  else if (e.key === 'ArrowLeft' && level !== m) { const par = level.parentElement; par.classList.remove('open'); par.querySelector(':scope > .cmx-it').focus(); }
}, true);
const dockShow = () => { if (uiCfg.dockOff) setDockOff(false); };   // a menu item whose settings are in the dock brings the dock back

