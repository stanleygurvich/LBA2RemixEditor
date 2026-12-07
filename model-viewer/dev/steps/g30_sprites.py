import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- actors the game doesn't draw at the scene's start are not drawn in rooms either: invisible ones (flag 0x200: helpers the
#     scripts use, things that appear later) and ones with no body (255). They were drawn with their file's first model (a
#     small teal pyramid for the helpers, FILE3D 16). Each stays findable as a dashed marker (click it to pick it), and casts
#     no shadow and no glow ---
P.one("""    if (o.flags & SPRITE_3D) {
      const spr = actorPicture(o);   // indoors both kinds are drawn 1:1 (DEF_SCALE_FACTOR)""", """    if ((o.flags & OBJ_INVISIBLE) && !o.hero) { placed.push({ k, o, px, py, marker: true, hidden: true }); markers++; continue; }   // (not there at the start)
    if (o.flags & SPRITE_3D) {
      const spr = actorPicture(o);   // indoors both kinds are drawn 1:1 (DEF_SCALE_FACTOR)""")
P.one("""    const m = actorModel(o);
    if (!m) { placed.push({ k, o, px, py, marker: true }); markers++; continue; }""", """    const m = actorModel(o);
    if (!m || (o.body === 255 && !o.hero)) { placed.push({ k, o, px, py, marker: true, hidden: !!m }); markers++; continue; }   // (no body: drawn as nothing)""")
P.one("""  if (isoView.actors) for (const m of isoView.actors.markers) {   // actors with no model to draw""", """  if (isoView.actors) for (const m of isoView.actors.markers) {   // actors with no model to draw (and, dashed, ones the game doesn't draw at the start)
    if (m.hidden) { const [a, b] = W2S(m.o.x, m.o.y, m.o.z); isoCtx.save(); isoCtx.setLineDash([3, 2]); isoCtx.strokeStyle = '#9ecbff'; isoCtx.lineWidth = 1.5; isoCtx.beginPath(); isoCtx.arc(a, b - 6 * Math.max(S, 0.5), 5, 0, Math.PI * 2); isoCtx.stroke(); isoCtx.restore(); continue; }""")
P.one("""    if (o.flags & (SPRITE_3D | OBJ_INVISIBLE | (1 << 12))) continue;""", """    if ((o.flags & (SPRITE_3D | OBJ_INVISIBLE | (1 << 12))) || o.body === 255) continue;""")
P.one("""  if (!o || o.hero || (o.flags & (SPRITE_3D | OBJ_INVISIBLE))) return false;""", """  if (!o || o.hero || (o.flags & (SPRITE_3D | OBJ_INVISIBLE)) || o.body === 255) return false;""")
P.one("""    const o = list[k]; if (!(o.flags & SPRITE_3D)) continue;""", """    const o = list[k]; if (!(o.flags & SPRITE_3D) || (o.flags & OBJ_INVISIBLE)) continue;""")
# --- sprite objects in the room's light: their dark outlines kept dark (as the bricks' are: a lamp or a highlight no longer lifts
#     them into a rim), and the upright corner of their box rounded (a tank or a fan's base was two flat faces, a seam down
#     the middle of its light); a thin or a boxy one barely changes ---
P.one("""function roomActorLayer(r, sc) {""", """function spriteOutline(spr, pal) {   // a sprite's dark rim (the bake's rule for bricks): within 2 px of its edge, at the bottom of its ramp, clearly darker 2 px in
  const key = picId(pal); if (spr._outl && spr._outl.key === key) return spr._outl.m;
  const W = spr.w, H = spr.h, D = spriteDist(spr), M = new Uint8Array(W * H), lum = c => 0.299 * pal[c * 3] + 0.587 * pal[c * 3 + 1] + 0.114 * pal[c * 3 + 2];
  const air = (X, Y) => X < 0 || Y < 0 || X >= W || Y >= H || !spr.mask[Y * W + X];
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const i = Y * W + X; if (!spr.mask[i] || D[i] > 2) continue;
    const c = spr.px[i]; if (!(lum(c) < 32 && ((c & 15) <= 2 || c === 0 || c === 240))) continue;
    let ax = 0, ay = 0;
    for (const [dx, dy] of BAKE_DIRS) for (let st = 1; st <= 2; st++) { if (!air(X + dx * st, Y + dy * st)) continue; const l = Math.hypot(dx, dy) * st; ax += dx / l; ay += dy / l; break; }
    const al = Math.hypot(ax, ay); if (!(al > 0)) continue;
    const xi = Math.round(X - ax / al * 2), yi = Math.round(Y - ay / al * 2);
    if (!air(xi, yi) && lum(spr.px[yi * W + xi]) >= 1.6 * Math.max(lum(c), 8)) M[i] = 1;
  }
  spr._outl = { key, m: M }; return M;
}
function roomActorLayer(r, sc) {""")
P.one("""    const cover = spriteCover(o, spr, clipped), Dm = spriteDist(spr), b = spr.box;""",
      """    const cover = spriteCover(o, spr, clipped), Dm = spriteDist(spr), b = spr.box, OL = spriteOutline(spr, interiorPalette().pal);""")
P.one("""      if (lo <= hi) { tt = hi; f = hi === hy ? [0, 1, 0] : hi === hx ? [1, 0, 0] : [0, 0, 1]; }""",
      """      if (lo <= hi) {
        tt = hi; f = hi === hy ? [0, 1, 0] : hi === hx ? [1, 0, 0] : [0, 0, 1];
        if (hi !== hy) {   // (a side: turned toward the other side near their upright corner)
          const rw = 0.35 * Math.min(bx1 - bx0, bz1 - bz0), d = hi === hx ? bz1 - (Z0 + tt) : bx1 - (X0 + tt);
          if (d < rw) { const t = 0.5 * (1 - Math.max(0, d) / rw); f = hi === hx ? [1 - t, 0, t] : [t, 0, 1 - t]; }
        }
      }""")
P.one("""A.bk[o4 + 3] = Math.max(1, Dm[t0]);""", """A.bk[o4 + 3] = Math.max(1, Dm[t0]) | (OL[t0] << 2);""")
P.save()
