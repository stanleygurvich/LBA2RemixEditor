/* --- World look: its sections remember whether they are folded; a setting is found by its name across every tab
   (a row's name is its label; a row whose label starts small, "colour" or "width", belongs to the one above it) --- */
uiCfg.shut = Array.isArray(uiCfg.shut) ? uiCfg.shut : [];
for (const d of document.querySelectorAll('#lightPanel .lp-sec')) {
  if (uiCfg.shut.includes(d.dataset.sec)) d.open = false;
  d.addEventListener('toggle', () => {
    if (lpFind.q) return;   // (opened to show what was found: not a choice of yours)
    const i = uiCfg.shut.indexOf(d.dataset.sec); if (d.open && i >= 0) uiCfg.shut.splice(i, 1); else if (!d.open && i < 0) uiCfg.shut.push(d.dataset.sec); saveUi();
  });
}
function lpRows(sec) {   // a section's rows: [its elements, its name]
  const rows = []; let main = '';
  const name = el => el.textContent.trim().replace(/\s+/g, ' ');
  const eat = box => { const ch = [...box.children];
    for (let i = 0; i < ch.length; i++) { const el = ch[i];
      if (el.style.display === 'contents') { eat(el); continue; }
      const wide = /grid-column/.test(el.getAttribute('style') || ''), els = wide ? [el] : [el, ch[i + 1]].filter(Boolean); if (!wide) i++;
      const t = name(el), sub = !t || /^[a-z]/.test(t) || el.classList.contains('art-sub'); if (!sub) main = t;
      rows.push([els, (sub ? main + ' ' : '') + t]); } };
  for (const b of sec.querySelector('.lp-body').children) { if (b.classList.contains('gone')) continue; if (b.classList.contains('lp-grid')) eat(b); else rows.push([[b], name(b)]); }
  return rows;
}
function lpFindApply() {
  const lp = opt('lightPanel'), q = opt('lpFind').value.trim().toLowerCase(), was = lpFind.q; lpFind.q = q;
  lp.classList.toggle('finding', !!q);
  for (const sec of lp.querySelectorAll('.lp-sec')) {
    if (q && !was) sec.dataset.was = sec.open ? '1' : '0';
    const where = ' ' + sec.querySelector('summary').textContent + ' ' + (sec.closest('.lp-tab').dataset.name || ''); let any = false;
    for (const [els, nm] of lpRows(sec)) { const hit = !q || (nm + where).toLowerCase().includes(q); any = any || hit; for (const el of els) el.classList.toggle('lp-miss', !hit); }
    sec.classList.toggle('lp-miss', !!q && !any);
    if (q) sec.open = true; else if (sec.dataset.was) { sec.open = sec.dataset.was === '1'; delete sec.dataset.was; }
  }
  let shown = 0;
  for (const tab of lp.querySelectorAll('.lp-tab')) { const miss = !!q && !tab.querySelector('.lp-sec:not(.lp-miss)'); tab.classList.toggle('lp-miss', miss); }
  showLpTab();
  for (const tab of lp.querySelectorAll('.lp-tab')) if (!tab.hidden && !tab.classList.contains('lp-miss')) shown++;
  setHid(opt('lpNone'), !(q && !shown));
}
opt('lpFind').addEventListener('input', lpFindApply);
opt('lpFind').addEventListener('keydown', e => { if (e.key === 'Escape' && opt('lpFind').value) { opt('lpFind').value = ''; lpFindApply(); e.stopPropagation(); } });

