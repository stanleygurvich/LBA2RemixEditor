/* --- Items and bonuses in Play, as the game keeps and gives them ---
   His counters (a new game's: life 255 = MAX_LIFE_POINTS, no magic, no money, no keys, 1 clover leaf in 2 boxes:
   PERSO.CPP, COMMON.H), shown top left while playing. Bonuses (EXTRA.CPP):
   - which one: of the kinds asked for (OptionFlags / a zone's Info0 bits 4-8: money, life, magic, key, clover), the one he
     needs most (WhichBonus: money against the chapter's need, life and magic against their room); money is Kashes, Zlitos
     past planet 1;
   - thrown out (ExtraBonus, InitFly) toward him, up and away; it waits on the ground, flashing near its end and gone after
     a while (a key stays); he takes it walking over it: Kashes and keys by its count, life 5 a count, magic 2 a count (with
     magic, up to 20 a level), clover leaves up to his boxes (one more than the boxes fills life and magic);
   - from a bonus zone (type 4, "zone giver") when he searches in it (Space, normal behaviour), once (ZoneGiveExtraBonus),
     and from an island actor with bonuses when it dies (GiveExtraBonus: straight up from it).
   Found items: a FOUND_OBJECT right after a KILL_OBJECT in a life script is the item that actor stands for (the Holomap
   on the table, scene 1 actor 7); one in an actor's own script is what that actor gives. Searching beside it (Space,
   normal behaviour) plays the found moment: the item turning in the game's box with its name and the line said on finding
   it (TEXT.HQR bank 2, m), spoken (VOX GAM), the jingle (SAMPLE_FOUND_OBJ); the item's actor is gone after. Play runs
   no scripts: what the scripts would ask first (a key, a chapter) is not asked. */
const BONUS_SPR = { money: 18, zlitos: 19, life: 4, magic: 5, key: 6, clover: 7 };
const pi = { extras: [], taken: new Set(), found: new Set(), gone: new Set(), icons: new Map(), moment: null, holders: new Map() };
function piStats() {
  if (!play.stats) play.stats = { life: 255, magicLevel: Math.max(1, (typeof heroLight === 'object' && heroLight.magic) || 1), magic: 20, kashes: 0, zlitos: 0, keys: 0, clovers: 1, boxes: 2, items: new Set() };
  return play.stats;
}
// which bonus he gets: of those asked for, the one he needs most (EXTRA.CPP WhichBonus), as a sprite number; null: none
function whichBonus(flags, planet) {
  const S = piStats(), kinds = []; for (let n = 0; n < 5; n++) if (flags & (1 << (n + 4))) kinds.push(n);
  if (!kinds.length) return null;
  let best = -1, max = 0;
  for (const n of kinds) {
    const cur = n === 0 ? (200 << 8) / Math.max(1, planet >= 2 ? S.zlitos : S.kashes) : n === 1 ? (255 << 8) / Math.max(10, S.life) : n === 2 ? (S.magicLevel ? ((S.magicLevel * 20) << 8) / Math.max(1, S.magic) : 0) : 0;
    if (cur > max) { max = cur; best = n; }
  }
  const n = max <= 256 || best < 0 ? kinds[Math.floor(Math.random() * kinds.length)] : best;
  return n === 0 ? (planet >= 2 ? BONUS_SPR.zlitos : BONUS_SPR.money) : n + 3;
}
// one bonus thrown out from (x, y, z): up at alpha (4096 a turn), toward beta, worth nb
function piThrow(sprite, nb, x, y, z, alpha, beta) {
  const a = alpha / 4096 * Math.PI * 2, b = beta / 4096 * Math.PI * 2, sp = 2600;
  pi.extras.push({ sprite, nb: Math.max(1, nb), x, y, z, vx: Math.sin(b) * Math.cos(a) * sp * 0.5, vy: Math.sin(a) * sp, vz: Math.cos(b) * Math.cos(a) * sp * 0.5, t0: performance.now(), landed: false, mesh: null });
  if (state.samples) sfxPlay(3, {});   // SAMPLE_BONUS
}
// the ground under a point: the room's cells, or the island's ground and objects
function piGround(x, y, z) { return play.room ? rpFloor(x, y + 200, z) : (supportAt(x, y + 200, z).s ?? 0); }
function piTake(E) {
  const S = piStats(), n = E.nb;
  if (E.sprite === BONUS_SPR.life) { if (S.life >= 255) return false; S.life = Math.min(255, S.life + n * 5); }
  else if (E.sprite === BONUS_SPR.magic) { if (!S.magicLevel || S.magic >= S.magicLevel * 20) return false; S.magic = Math.min(S.magicLevel * 20, S.magic + n * 2); }
  else if (E.sprite === BONUS_SPR.money) S.kashes = Math.min(999, S.kashes + n);
  else if (E.sprite === BONUS_SPR.zlitos) S.zlitos = Math.min(999, S.zlitos + n);
  else if (E.sprite === BONUS_SPR.key) S.keys += n;
  else if (E.sprite === BONUS_SPR.clover) {
    const over = S.clovers + n - S.boxes; S.clovers = Math.min(S.boxes, S.clovers + n);
    if (over > 0) { S.life = 255; S.magic = S.magicLevel * 20; }
  }
  if (state.samples) sfxPlay(2, {});   // SAMPLE_BONUS_TROUVE
  piHud(); return true;
}
// each frame: the bonuses fly, land, wait (flashing near their end), and he takes the ones he walks over
function piFrame(dt) {
  const s = dt / 1000, now = performance.now();
  for (let k = pi.extras.length - 1; k >= 0; k--) {
    const E = pi.extras[k];
    if (!E.landed) {
      E.vy -= 6000 * s; E.x += E.vx * s; E.y += E.vy * s; E.z += E.vz * s;
      const g = piGround(E.x, E.y, E.z); if (E.vy < 0 && E.y <= g) { E.y = g; E.landed = true; E.tl = now; }
    }
    const age = (now - E.t0) / 1000, keep = E.sprite === BONUS_SPR.key;
    if (!keep && age > 20) { piDrop(k); continue; }   // gone (EXTRA_TIME_OUT)
    E.flash = !keep && age > 16 ? Math.floor(age * 8) % 2 === 0 : false;
    if (E.landed && now - E.tl > 150 && Math.hypot(E.x - play.x, E.z - play.z) < 380 && Math.abs(E.y - play.y) < 700 && piTake(E)) { piDrop(k); continue; }
    if (E.mesh) { E.mesh.position.set(E.x, E.y + E.mesh.scale.y / 2, E.z); E.mesh.visible = !E.flash; }
  }
  piMomentFrame(now);
}
function piDrop(k) { const E = pi.extras[k]; if (E.mesh) { E.mesh.parent && E.mesh.parent.remove(E.mesh); E.mesh.material.map.dispose(); E.mesh.material.dispose(); } pi.extras.splice(k, 1); }
// a bonus sprite as a picture, in a palette (rooms: the interior one; islands: the island's)
function piSpriteCanvas(num, pal) {
  const key = `${num}|${picId(pal)}`; if (pi.icons.has(key)) return pi.icons.get(key);
  const spr = actorSprite(num); let cv = null;
  if (spr && pal) {
    cv = document.createElement('canvas'); cv.width = spr.w; cv.height = spr.h; const g = cv.getContext('2d'), im = g.createImageData(spr.w, spr.h);
    for (let i = 0; i < spr.w * spr.h; i++) if (spr.mask[i]) { const c = spr.px[i] * 3; im.data[i * 4] = pal[c]; im.data[i * 4 + 1] = pal[c + 1]; im.data[i * 4 + 2] = pal[c + 2]; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); cv.spr = spr;
  }
  pi.icons.set(key, cv); return cv;
}
// islands: each bonus a sprite in the scene, the size the room draws it
function piIsleMeshes() {
  if (play.room || typeof islandRoot === 'undefined') return;
  const pal = state.isleShown && state.isleShown.colours ? state.isleShown.colours.pal : state.palette;
  for (const E of pi.extras) if (!E.mesh) {
    const cv = piSpriteCanvas(E.sprite, pal); if (!cv) continue;
    const tex = new THREE.CanvasTexture(cv); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
    E.mesh = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })); E.mesh.scale.set(cv.width * 22, cv.height * 22, 1); islandRoot.add(E.mesh);
  }
}
// rooms: drawn over the picture where they are (as the game draws a sprite: its hot spot at the point)
function piPaintRoom() {
  if (!play.on || !play.room || !pi.extras.length || !isoView.render) return;
  const { pal } = interiorPalette(), [bx0, by0] = isoView.render.box, S = isoView.scale;
  isoCtx.save(); isoCtx.imageSmoothingEnabled = false;
  for (const E of pi.extras) {
    if (E.flash) continue; const cv = piSpriteCanvas(E.sprite, pal); if (!cv) continue;
    const [a, b] = isoProject(E.x, E.y, E.z), spr = cv.spr;
    isoCtx.drawImage(cv, isoView.tx + (a + spr.dx + spr.hx - bx0) * S, isoView.ty + (b + spr.dy + spr.hy - by0) * S, cv.width * S, cv.height * S);
  }
  isoCtx.restore();
}
// his counters, top left as in the game
function piHud() {
  const box = opt('playStats'); if (!box) return;
  if (!play.on) { box.hidden = true; return; }
  const S = piStats(), pal = state.palette, ic = n => { const cv = pal && piSpriteCanvas(n, pal); return cv ? `<img src="${cv.toDataURL()}" alt="">` : ''; };
  const zl = planetOf(play.scene) >= 2, money = zl ? S.zlitos : S.kashes;
  box.hidden = false;
  box.innerHTML = `<div class="ps-bar ps-life" title="Life ${S.life} of 255"><i style="width:${S.life / 255 * 100}%"></i></div>`
    + (S.magicLevel ? `<div class="ps-bar ps-magic" title="Magic ${S.magic} of ${S.magicLevel * 20}"><i style="width:${S.magic / (S.magicLevel * 20) * 100}%"></i></div>` : '')
    + `<div class="ps-row">${ic(zl ? BONUS_SPR.zlitos : BONUS_SPR.money)}<b>${money}</b>${ic(BONUS_SPR.key)}<b>${S.keys}</b>${ic(BONUS_SPR.clover)}<b>${S.clovers}/${S.boxes}</b>${S.items.size ? `<span title="Items found">✦ ${S.items.size}</span>` : ''}</div>`;
}
// what the scene's actors stand for (by scene): actor → item it is (after KILL_OBJECT) or gives (in its own script)
function piHoldersOf(sc) {
  if (pi.holders.has(sc)) return pi.holders.get(sc);
  const out = new Map();
  try {
    for (const s of sceneScripts(sc)) {
      const ins = s.readLife && s.readLife.ins; if (!ins) continue;
      ins.forEach((i, k) => {
        if (i.name !== 'FOUND_OBJECT') return; const item = i.args && i.args[0] ? i.args[0].v : null; if (item === null || item === undefined) return;
        let holder = s.index;
        for (let j = k - 1; j >= Math.max(0, k - 4); j--) if (ins[j].name === 'KILL_OBJ') { holder = ins[j].args[0].v; break; }
        if (holder > 0 && !out.has(holder)) out.set(holder, item);
      });
    }
  } catch { }
  pi.holders.set(sc, out); return out;
}
// Space (normal behaviour): an item beside him, or a bonus zone he stands in
function piSearch() {
  const room = !!play.room, sc = room ? play.scene : playSceneOf(play.x, play.z); if (!sc) return false;
  const ox = room ? 0 : sc.cubeX * SECTION, oz = room ? 0 : sc.cubeY * SECTION, lx = play.x - ox, lz = play.z - oz;
  // an item: the actor beside him (in front, within 900)
  const f = new THREE.Vector3(0, 0, 1).applyMatrix4(betaMatrix(Math.round(play.beta))), H = piHoldersOf(sc);
  let best = null, bd = 1e9;
  for (const [ai, item] of H) {
    const o = sc.actors.find(a => a.index === ai); if (!o || pi.gone.has(`${sc.num}:${ai}`) || piStats().items.has(item)) continue;
    const dx = o.x - lx, dz = o.z - lz, d = Math.hypot(dx, dz); if (d > 900 || Math.abs(o.y - play.y) > 1200 || (d > 200 && (dx * f.x + dz * f.z) / d < 0.2)) continue;
    if (d < bd) { bd = d; best = [o, item]; }
  }
  if (best) { piFound(best[1], sc, best[0]); return true; }
  // a bonus zone (type 4): its bonus, once
  for (const z of sc.zones) {
    if (z.type !== 4 || z.info[2] || pi.taken.has(`${sc.num}:${z.index}`)) continue;
    if (!inZone(z, lx, play.y + 1, lz)) continue;
    const sprite = whichBonus(z.info[0], planetOf(sc)); if (sprite === null) continue;
    pi.taken.add(`${sc.num}:${z.index}`);
    const cx = (z.box[0] + z.box[3]) / 2 + ox, cz = (z.box[2] + z.box[5]) / 2 + oz, top = Math.max(z.box[1], z.box[4]);
    const beta = Math.round(Math.atan2(play.x - cx, play.z - cz) / (Math.PI * 2) * 4096) + Math.floor(Math.random() * 512) - 256;
    piThrow(sprite, z.info[1], cx, top, cz, 180 * 4, beta); piIsleMeshes();
    return true;
  }
  return false;
}
const planetOf = sc => (sc && state.arrows && state.arrows[sc.island] ? state.arrows[sc.island].planet : 0);   // (HOLOMAP ARROW.BIN: the island's record has its planet; money is Zlitos from planet 2)
// an island actor with bonuses died: its bonus goes straight up from it (GiveExtraBonus)
function piActorDied(A) {
  const o = A && A.o; if (!o || !(o.options & 0x1f0)) return;
  const sprite = whichBonus(o.options, planetOf(A.sc)); if (sprite === null) return;
  piThrow(sprite, o.bonus || 1, A.x, A.y + 200, A.z, 256 * 4, 0); piIsleMeshes();
}
// the found moment: the item turning in the box, its name and found line (spoken), the jingle; Space, E or Enter goes on
function piFound(item, sc, holder) {
  const m = itemModel(item, 0), S = piStats(); S.items.add(item);
  if (holder) { pi.gone.add(`${sc.num}:${holder.index}`); if (!play.room) for (const A of play.actors || []) if (A.o === holder && A.grp.visible) { A.grp.visible = false; play.hidden.push(A.grp); } }
  const name = objfixName(m), line = state.text ? plainName(gameText(2, m)) : '', frames = [];
  for (let k = 0; k < 24; k++) { const cv = objfixDraw(m, 150, k * 15, 21); if (cv) frames.push(cv); }
  pi.moment = { item, m, name, line: line && !/^empty$/i.test(line.trim()) ? line : `You found ${name}.`, frames, t0: performance.now(), shown: 0 };
  const box = opt('playFound'); box.hidden = false; opt('pfName').textContent = name; opt('pfText').textContent = '';
  play.dialog = { lines: [], i: 0, found: true };   // (he stands still, the keys go on to the box)
  if (state.samples) sfxPlay(6, {});   // SAMPLE_FOUND_OBJ
  if (!sfx.muted) voicePlay(2, m, scriptView.lang);
  if (heroAnim(play.beh, GEN.action)) heroSetAnim(GEN.action, true, true);
  piHud();
}
function piMomentFrame(now) {
  const M = pi.moment; if (!M) return;
  const cv = opt('pfModel'), g = cv.getContext('2d'), fr = M.frames.length ? M.frames[Math.floor((now - M.t0) / 80) % M.frames.length] : null;
  g.clearRect(0, 0, cv.width, cv.height); if (fr) g.drawImage(fr, 0, 0, cv.width, cv.height);
  const n = Math.min(M.line.length, Math.floor((now - M.t0) / 1000 * 45));
  if (n !== M.shown) { M.shown = n; opt('pfText').textContent = M.line.slice(0, n); opt('playFound').classList.toggle('done', n >= M.line.length); }
}
// a key in the found moment: the whole line first, then it closes
function piMomentKey() {
  const M = pi.moment; if (!M) return false;
  if (M.shown < M.line.length) { M.t0 = -1e9; return true; }
  pi.moment = null; opt('playFound').hidden = true; play.dialog = null; voiceStop(); return true;
}
function piReset() {
  for (let k = pi.extras.length - 1; k >= 0; k--) piDrop(k);
  pi.taken.clear(); pi.found.clear(); pi.gone.clear(); pi.moment = null; play.stats = null;
  const b = opt('playFound'); if (b) b.hidden = true; const s = opt('playStats'); if (s) s.hidden = true;
}
// an actor taken away while playing (an item he found): not drawn, no shadow
const piGoneActor = (sc, o) => !!(play.on && sc && o && !o.hero && pi.gone.size && pi.gone.has(`${sc.num}:${o.index}`));
// to another place (a room, the island): its bonuses stay behind, his counters go with him
function piLeavePlace() { for (let k = pi.extras.length - 1; k >= 0; k--) piDrop(k); }
