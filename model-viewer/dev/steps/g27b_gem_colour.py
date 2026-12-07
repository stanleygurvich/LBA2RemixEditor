import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- a gem's colour from its own drawn pixels (its faces' ramp numbers gave a pale cream for the red crystals: the shading
#     table, not the ramp's end, makes them red), kept per model; the light follows on the next redraw when it changed ---
P.one("""    out.push({ o, x: o.x, y: o.y + cy, z: o.z, rad, col: gemColour(m, pal), seen: true });""",
      """    out.push({ o, x: o.x, y: o.y + cy, z: o.z, rad, col: gemColour(m, pal), ckey: `${m.bodyNum}|${picId(pal)}`, seen: true });""")
P.one("""function roomGemsSeen(r) {
  const G = isoView.gems, L = isoView.actors && isoView.actors.list; if (!G || !G.length) return;
  for (const g of G) {
    const k = L ? L.findIndex(q => !q.hero && q.index === g.o.index) : -1, [a, b] = isoProject(g.x, g.y, g.z), ax = Math.round(a), ay = Math.round(b);
    let seen = false;
    if (k >= 0) for (let dy = -6; dy <= 6 && !seen; dy++) for (let dx = -6; dx <= 6; dx++) {
      const px = ax + dx, py = ay + dy; if (px < 0 || py < 0 || px >= ISO_W || py >= ISO_H) continue;
      if (r.who[py * ISO_W + px] === -2 - k) { seen = true; break; }
    }
    g.seen = seen;
  }
}""", """function roomGemsSeen(r, D, w, h) {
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
      const m = Math.max(sr, sg, sb) || 1, c = [sr / m, sg / m, sb / m].map(v => Math.round(v * 100) / 100);
      if (Math.abs(c[0] - g.col[0]) + Math.abs(c[1] - g.col[1]) + Math.abs(c[2] - g.col[2]) > 0.12) changed = true;
      g.col = c; gemCols.set(g.ckey, c);
    }
  }
  if (changed && lightCfg.on && roomLight.active && roomLight.gemN) relightRoomSoon();   // (the gems' light in their own colour)
}""")
P.one("""  isoView.gems = roomGems(sc); roomGemsSeen(r);""", """  isoView.gems = roomGems(sc); roomGemsSeen(r, img.data, w, h);""")
# the glow rings the gem (it doesn't cover it): faint on it, most round its edge, then fading
P.one("""    grd.addColorStop(0, rgba(1, 0.5 * k * br)); grd.addColorStop(0.18, rgba(0.95, 0.3 * k * br)); grd.addColorStop(0.5, rgba(0.85, 0.09 * k * br)); grd.addColorStop(1, rgba(0.8, 0));""",
      """    grd.addColorStop(0, rgba(1, 0.16 * k * br)); grd.addColorStop(0.22, rgba(1, 0.34 * k * br)); grd.addColorStop(0.45, rgba(0.9, 0.14 * k * br)); grd.addColorStop(0.75, rgba(0.85, 0.04 * k * br)); grd.addColorStop(1, rgba(0.8, 0));""")
# a gem's light is for the bricks round it: characters (the gem itself among them) aren't lit by it
P.one("""  (roomLight.lamps || []).forEach((q, i) => {
    const R = (q[4].reach ?? lampCfg.reach) * 512""", """  (roomLight.lamps || []).forEach((q, i) => {
    if (q[10]) return;   // (a gem's light: the bricks only)
    const R = (q[4].reach ?? lampCfg.reach) * 512""")
P.one("""    const key = `${grid.n}:g${gm.o.index}`, rc = { kind: 'ambient', col: gm.col, reach: 1.2, pow: 0.5, flick: 0, glow: false, ...(roomLamps.get(key) || {}) };""",
      """    const key = `${grid.n}:g${gm.o.index}`, rc = { kind: 'ambient', col: gm.col, reach: 1.25, pow: 0.42, flick: 0, glow: false, ...(roomLamps.get(key) || {}) };""")
P.save()
