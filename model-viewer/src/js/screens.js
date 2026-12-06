/* --- Story pictures (SCREEN.HQR): entry 2n is picture n (640×480, one byte a pixel), 2n + 1 its palette (768 bytes, 0–255) ---
   Scripts show them: PCX n effect (life 148; effect 0 fades in, 1 wipes down; a key closes it, GAMEMENU.CPP) and
   PCX_MESS_OBJ n effect actor text (154: the picture, then the actor's line). MEMO_ARDOISE n (71) adds picture n to the
   magic slate when Twinsen has it: picture 3, with n's non-zero pixels laid over it in x 78–557, y 61–421, in RESS.HQR's
   main palette (INVENT.CPP). The COMMON.H PCR_* numbers are entry numbers, not picture numbers. */
state.screen = null;
const PIC_W = 640, PIC_H = 480;
function screenPicture(n) {
  const E = state.screen; if (!E || n < 0) return null;
  const pe = E[2 * n], ce = E[2 * n + 1]; if (!pe || pe.empty || pe.error) return null;
  try {
    const px = hqrEntryData(pe), pal = ce && !ce.empty ? hqrEntryData(ce) : state.palette;
    return px && px.length >= PIC_W * PIC_H ? { px, pal } : null;
  } catch { return null; }
}
const screenCount = () => state.screen ? Math.floor(state.screen.length / 2) : 0;
// picture n on a canvas (slate: laid over the slate, picture 3, in the main palette, as MEMO_ARDOISE shows it)
function pictureCanvas(n, slate) {
  const P = screenPicture(n); if (!P) return null;
  const cv = document.createElement('canvas'); cv.width = PIC_W; cv.height = PIC_H;
  const g = cv.getContext('2d'), im = g.createImageData(PIC_W, PIC_H);
  let px = P.px, pal = P.pal;
  if (slate) {
    const S = screenPicture(3); if (!S) return null;
    px = S.px.slice(0, PIC_W * PIC_H); pal = state.palette || S.pal;
    for (let y = 61; y <= 421; y++) for (let x = 78; x <= 557; x++) { const c = P.px[y * PIC_W + x]; if (c) px[y * PIC_W + x] = c; }
  }
  for (let i = 0; i < PIC_W * PIC_H; i++) { const c = px[i] * 3; im.data[i * 4] = pal[c]; im.data[i * 4 + 1] = pal[c + 1]; im.data[i * 4 + 2] = pal[c + 2]; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); return cv;
}
const picView = { n: -1, slate: false };
function showPicture(n, slate = false) {
  if (!state.screen) { status('Open SCREEN.HQR (with the game folder) to see the story pictures.', true); return; }
  const cv = pictureCanvas(n, slate); if (!cv) { status(`SCREEN.HQR has no picture ${n}.`, true); return; }
  picView.n = n; picView.slate = slate;
  const box = opt('picView'), host = opt('pvPic'); host.innerHTML = ''; host.appendChild(cv); box.hidden = false;
  opt('pvCap').textContent = `${slate ? `Picture ${n} on the magic slate (MEMO_ARDOISE ${n})` : `Picture ${n}`} · SCREEN.HQR entries ${2 * n} and ${2 * n + 1} · ${n + 1} of ${screenCount()} · ← → for the others, Esc or a click closes`;
}
function picStep(d) { const N = screenCount(); if (!N) return; let n = picView.n; for (let k = 0; k < N; k++) { n = (n + d + N) % N; if (screenPicture(n)) break; } showPicture(n, false); }
opt('picView').addEventListener('click', e => { if (e.target.closest('.pv-nav')) return; opt('picView').hidden = true; });
opt('pvPrev').addEventListener('click', () => picStep(-1));
opt('pvNext').addEventListener('click', () => picStep(1));
window.addEventListener('keydown', e => {
  if (opt('picView').hidden) return;
  if (e.key === 'Escape') { opt('picView').hidden = true; e.preventDefault(); e.stopPropagation(); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { picStep(e.key === 'ArrowLeft' ? -1 : 1); e.preventDefault(); e.stopPropagation(); }
}, true);
