/* --- Gems glow (rooms). The red crystals (FILE3D.HQR entry 229: 31 of them in 12 scenes) and any model you mark (right-click
   an actor ▸ Glow, for every copy of its model) get a soft light of their own colour round them, breathing slowly, with a
   glint now and then. With the room's own light on (Enhanced), each also lights what is round it a little in that colour:
   a small steady lamp at its middle (relightRoom), so the rock under a gem takes its red. The game itself draws none of
   this; "Gems glow" in the room's toolbar takes it all away --- */
const GEM_MODELS = new Set([229]);   // the red crystals
const glowModels = new Map();   // FILE3D entry → true / false: what you set, for every copy of that model
try { const j = JSON.parse(localStorage.getItem('lba2.glowModels') || 'null'); if (j && typeof j === 'object') for (const [k, v] of Object.entries(j)) glowModels.set(+k, !!v); } catch { }
function saveGlowModels() { try { localStorage.setItem('lba2.glowModels', JSON.stringify(Object.fromEntries(glowModels))); } catch { } }
var gemCfg = { on: true };
try { if (localStorage.getItem('lba2.gemGlow') === '0') gemCfg.on = false; } catch { }
// does this actor glow: a 3D model (not a sprite, not hidden) that is a gem, or one you marked
function actorGlows(o) {
  if (!o || o.hero || (o.flags & (SPRITE_3D | OBJ_INVISIBLE)) || o.body === 255) return false;
  return glowModels.has(o.file3d) ? glowModels.get(o.file3d) : GEM_MODELS.has(o.file3d);
}
// a gem's colour: of its model's faces (and balls), the most colourful ramp, a bright step of it, as the room's palette has it
const gemCols = new Map();
function gemSat(v) {   // a glow's colour: twice as far from grey as v, brightest channel 1
  const g = (v[0] + v[1] + v[2]) / 3, s = v.map(x => Math.max(0, g + (x - g) * 2)), m = Math.max(s[0], s[1], s[2]) || 1;
  return s.map(x => Math.round(x / m * 100) / 100);
}
function gemColour(m, pal) {
  const key = `${m.bodyNum}|${picId(pal)}`; let c = gemCols.get(key); if (c) return c;
  const wt = new Map(), B = m.body || {};
  for (const p of B.polys || []) { const r = p.color & 0xf0; wt.set(r, (wt.get(r) || 0) + 1); }
  for (const s of B.spheres || []) { const r = s.color & 0xf0; wt.set(r, (wt.get(r) || 0) + 1); }
  let best = null, bs = -1;
  for (const [r, n] of wt) {
    const i = (r | 11) * 3, R = pal[i], G = pal[i + 1], Bl = pal[i + 2], mx = Math.max(R, G, Bl), mn = Math.min(R, G, Bl), s = (mx - mn + 24) * (mx + 1) * n;
    if (s > bs) { bs = s; best = [R, G, Bl]; }
  }
  const mx = best ? Math.max(best[0], best[1], best[2], 1) : 1;
  c = best ? gemSat(best) : [1, 0.35, 0.3];
  gemCols.set(key, c); return c;
}
// a scene's glowing actors as the room shows them (a story step can move or leave out actors): their middle, size and colour
function roomGems(sc) {
  if (!sc || !gemCfg.on || !opt('optActors').checked) return [];
  let list = [{ hero: true, ...HERO, x: sc.hero.x, y: sc.hero.y, z: sc.hero.z, beta: 0, flags: 0, index: 0 }, ...sc.actors];
  try { list = tlRoomList(sc, list); } catch { }
  const { pal } = interiorPalette(), out = [];
  for (const o of list) {
    if (!actorGlows(o)) continue;
    const m = actorModel(o); if (!m) continue;
    const b = m.box, cy = b ? (b.min.y + b.max.y) / 2 : 96, rad = b ? Math.max(b.max.x - b.min.x, b.max.z - b.min.z, b.max.y - b.min.y) / 2 : 120;
    out.push({ o, x: o.x, y: o.y + cy, z: o.z, rad, col: gemColour(m, pal), ckey: `${m.bodyNum}|${picId(pal)}`, seen: true });
  }
  return out;
}
// after the actors are drawn: which gems show (one hidden behind the bricks in front of it gets no glow either)
function roomGemsSeen(r, D, w, h) {
  const G = isoView.gems, L = isoView.actors && isoView.actors.list; if (!G || !G.length) return;
  const [x0, y0] = r.box; let changed = false;
  for (const g of G) {
    const k = L ? L.findIndex(q => !q.hero && q.index === g.o.index) : -1, [a, b] = isoProject(g.x, g.y, g.z), ax = Math.round(a), ay = Math.round(b);
    const RR = Math.ceil(g.rad / 512 * 24) + 8; let n = 0, sr = 0, sg = 0, sb = 0, sw = 0;
    if (k >= 0) for (let py = ay - RR - 4; py <= ay + RR + 4; py++) for (let px = ax - RR; px <= ax + RR; px++) {
      if (px < 0 || py < 0 || px >= ISO_W || py >= ISO_H || r.who[py * ISO_W + px] !== -2 - k) continue;
      n++; const ix = px - x0, iy = py - y0; if (!D || ix < 0 || iy < 0 || ix >= w || iy >= h) continue;
      const o = (iy * w + ix) * 4, R0 = D[o], G0 = D[o + 1], B0 = D[o + 2], mx = Math.max(R0, G0, B0), wt = (mx - Math.min(R0, G0, B0)) * mx;   // (colourful and bright counts most)
      sr += R0 * wt; sg += G0 * wt; sb += B0 * wt; sw += wt;
    }
    g.seen = n > 0;
    if (sw > 0 && !roomView.see) {
      const c = gemSat([sr, sg, sb]);
      if (Math.abs(c[0] - g.col[0]) + Math.abs(c[1] - g.col[1]) + Math.abs(c[2] - g.col[2]) > 0.12) changed = true;
      g.col = c; gemCols.set(g.ckey, c);
    }
  }
  if (changed && lightCfg.on && roomLight.active && roomLight.gemN) relightRoomSoon();   // (the gems' light in their own colour)
}
// drawn over the room (paintIso): each gem's light, and a glint now and then
function paintGemGlow() {
  if (state.mode !== 'room' || !gemCfg.on || !isoView.render || roomView.see) return;
  const G = isoView.gems; if (!G || !G.length) return;
  const [bx0, by0] = isoView.render.box, S = isoView.scale, t = performance.now() / 1000; if (!(S > 0)) return;
  const k = lightCfg.on && roomLight.active ? 0.6 + 0.6 * (1 - lampCfg.main) : 0.85;   // (with the room's own light: stronger as it goes down)
  isoCtx.save(); isoCtx.globalCompositeOperation = 'lighter';
  for (const g of G) {
    if (!g.seen) continue;
    const [a, b] = isoProject(g.x, g.y, g.z), x = isoView.tx + (a - bx0) * S, y = isoView.ty + (b - by0) * S;
    const seed = (g.o.index * 2.399) % 6.283, br = 0.84 + 0.16 * Math.sin(t * 1.5 + seed) * Math.sin(t * 0.63 + seed * 1.7);   // slow breathing
    const px = g.rad / 512 * 24, R = (9 + 1.6 * px) * S, c = g.col;
    const rgba = (m, al) => `rgba(${Math.round(c[0] * 255 * m)},${Math.round(c[1] * 255 * m)},${Math.round(c[2] * 255 * m)},${al.toFixed(3)})`;
    const grd = isoCtx.createRadialGradient(x, y, 0, x, y, R * 1.8);
    grd.addColorStop(0, rgba(1, 0.16 * k * br)); grd.addColorStop(0.22, rgba(1, 0.34 * k * br)); grd.addColorStop(0.45, rgba(0.9, 0.14 * k * br)); grd.addColorStop(0.75, rgba(0.85, 0.04 * k * br)); grd.addColorStop(1, rgba(0.8, 0));
    isoCtx.fillStyle = grd; isoCtx.fillRect(x - R * 1.8, y - R * 1.8, R * 3.6, R * 3.6);
    // a glint: a small four-pointed star on its upper side, a quarter of a second every few seconds
    const per = 2.4 + (g.o.index % 5) * 0.41, ph = ((t + seed * 0.7) % per) / per;
    if (ph < 0.1) {
      const f = Math.sin(ph / 0.1 * Math.PI), L = (2.5 + 5 * f) * Math.max(S, 0.8), gx = x - 0.25 * px * S, gy = y - 0.45 * px * S;
      const w = Math.max(1, 0.9 * S), core = `rgba(255,255,255,${(0.85 * f).toFixed(3)})`, tint = rgba(1, 0.7 * f);
      isoCtx.fillStyle = tint; isoCtx.fillRect(gx - L, gy - w / 2, 2 * L, w); isoCtx.fillRect(gx - w / 2, gy - L, w, 2 * L);
      isoCtx.fillStyle = core; isoCtx.fillRect(gx - L * 0.45, gy - w / 2, L * 0.9, w); isoCtx.fillRect(gx - w / 2, gy - L * 0.45, w, L * 0.9);
    }
  }
  isoCtx.restore();
}
// kept moving: the room painted again about 25 times a second while a gem shows (not when it was just painted)
let gemPaintLast = 0;
(function gemTick(now) {
  requestAnimationFrame(gemTick);
  if (state.mode !== 'room' || !gemCfg.on || document.hidden || !isoView.gems || !isoView.render) return;
  const [bx0, by0] = isoView.render.box, S = isoView.scale, W = isoCanvas.clientWidth, H = isoCanvas.clientHeight;
  if (!isoView.gems.some(g => { if (!g.seen) return false; const [a, b] = isoProject(g.x, g.y, g.z), x = isoView.tx + (a - bx0) * S, y = isoView.ty + (b - by0) * S; return x > -60 && y > -60 && x < W + 60 && y < H + 60; })) return;
  if (now - gemPaintLast < 40 || now - (isoView.paintAt || 0) < 30) return;
  gemPaintLast = now; paintIso();
})(0);
opt('optGemGlow').checked = gemCfg.on;
opt('optGemGlow').addEventListener('change', e => {
  gemCfg.on = e.target.checked; try { localStorage.setItem('lba2.gemGlow', gemCfg.on ? '1' : '0'); } catch { }
  if (state.mode === 'room' && isoView.base) drawRoom(false);
});
