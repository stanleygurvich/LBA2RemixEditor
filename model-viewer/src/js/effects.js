/* --- The game's effects (FLOW.CPP, IMPACT.CPP, POF.CPP, EXTRA.CPP), in Play and from the script panel ---
   RESS.HQR 45 holds 96 particle flows: a burst of dots, each a 2 x 2 pixel box of one palette colour (bank * 16 + colour +
   a random step of its range), flung within an opening around the flow's angles at a random speed, falling by their
   weight in 20 ms ticks (y - weight * t * t / 20), each gone once it leaves the flow's box. 46 holds the pofs: line
   drawings in one colour (the hit star, the puff a thrown thing leaves where it lands, shards, rings), drawn facing the
   screen, a pof unit 1000 / scale world units, growing or shrinking and turning. 47 holds 43 impacts: small scripts of
   sounds, flows, thrown sprites, animated sprites (explosions, splashes), thrown OBJFIX pieces (debris, tumbling a turn
   every `rot` ms till they land) and pofs; a thrown sprite or piece that lands leaves pof 1 (POF_COL, 100 ms).
   Sprites are SPRIRAW.HQR's (with RESS.HQR 8's hot spots), a sprite pixel 1000 / scale world units (70 when unset).
   In Play: the Magic Ball bursts (flow 0, MagicBallExplo, a brick level up) where it strikes someone, where its last
   bounce ends and when it is called back; animations fire their flows and impacts on their keyframes (F_FLOW_3D,
   F_IMPACT_3D: his, and the people and unseen emitters of the place: fires, smoke, sparks). The script panel plays an
   IMPACT line's impact where it happens. The effects only show: nobody is hurt by them --- */
const fx = { data: null, flows: [], ex: [], emit: null, place: null, last: 0, now: 0, drawn: false, pts: null, spr: new Map(), cv: new Map(), tex: new Map(), tpl: new Map(), pics: new Map(), lib: null, budget: 0 };
const FX_FLOWS = 40, FX_DOTS = 100, FX_EX = 160, FX_FLOW_EX = 10, FXA = Math.PI * 2 / 4096, FX_ISO = 1000 * 15 / 256;   // (FX_ISO: 1000 world units up, in room pixels)
const fxRnd = n => (n > 0 ? Math.floor(Math.random() * n) : 0);
// InitFly / CreateParticleFlow: Rotate(speed, 0, alpha) gives the climb, Rotate(0, X0, beta) the heading (beta 0: +z)
const fxVel = (alpha, beta, v) => { const a = alpha * FXA, b = beta * FXA, h = v * Math.cos(a); return [h * Math.sin(b), v * Math.sin(a), h * Math.cos(b)]; };

// RESS.HQR 45 (T_FLOW, 36 bytes each), 46 (pofs: colour, points, lines), 47 (impacts, as IMPACT.CPP compiles them), read once
function fxData() {
  if (fx.data !== null) return fx.data;
  fx.data = false;
  try {
    const ent = n => { const e = state.ress && state.ress[n]; return e && !e.empty ? hqrEntryData(e) : null; };
    const fd = ent(45), pd = ent(46), id = ent(47); if (!fd || !pd || !id) return false;
    const DV = d => new DataView(d.buffer, d.byteOffset, d.byteLength);
    const fv = DV(fd), flows = [];
    for (let o = 0; o + 36 <= fd.byteLength; o += 36) {
      const g = k => fv.getInt16(o + k * 2, true);
      flows.push({ alpha: g(0), beta: g(1), oa: g(2), ob: g(3), box: [g(4), g(5), g(6), g(7), g(8), g(9)], delay: g(10), speed: g(11), weight: g(12), nb: Math.max(0, Math.min(g(13), FX_DOTS)), bank: g(14) * 16, coul: fd[o + 30], range: fd[o + 31] });
    }
    const pv = DV(pd), pofs = [], np = pv.getUint32(0, true) / 4;
    for (let i = 0; i < np; i++) {
      let p = pv.getUint32(i * 4, true); if (p + 2 > pd.byteLength) { pofs.push(null); continue; }
      const col = pd[p++], n = pd[p++], pts = [];
      for (let k = 0; k < n; k++, p += 4) pts.push([pv.getInt16(p, true), pv.getInt16(p + 2, true)]);
      const nl = pd[p++] || 0, lines = [];
      for (let k = 0; k < nl; k++, p += 2) if (pd[p] < n && pd[p + 1] < n) lines.push([pd[p], pd[p + 1]]);
      pofs.push({ col, pts, lines });
    }
    const iv = DV(id), imps = [], ni = iv.getUint32(0, true) / 4;
    for (let i = 0; i < ni; i++) {
      let p = iv.getUint32(i * 4, true); const L = [];
      const s16 = () => { const v = iv.getInt16(p, true); p += 2; return v; }, s32 = () => { const v = iv.getInt32(p, true); p += 4; return v; }, u8 = () => id[p++];
      for (let g = 0; g < 24 && p < id.byteLength; g++) {
        const c = id[p++]; if (!c) break;
        if (c === 2) L.push({ c, s: s16(), freq: s16(), decal: s16(), vol: u8() });
        else if (c === 3) L.push({ c, flow: u8() });
        else if (c === 4) L.push({ c, spr: s16(), alpha: s16(), beta: s16(), speed: s16(), w: s16(), force: u8() });
        else if (c === 5) L.push({ c, pof: s16(), alpha: s16(), beta: s16(), speed: s16(), w: s16(), scale: s32() });
        else if (c === 6) L.push({ c, body: s16(), alpha: s16(), beta: s16(), speed: s16(), w: s16(), rot: s16(), force: u8() });
        else if (c === 7) L.push({ c, deb: s16(), fin: s16(), tempo: s32(), scale: s32(), tr: u8(), force: u8() });
        else if (c === 8) L.push({ c, flow: u8(), deb: s16(), fin: s16(), tempo: s32(), scale: s32(), tr: u8(), force: u8() });
        else if (c === 9) L.push({ c, flow: u8(), body: s16(), force: u8() });
        else if (c === 10) L.push({ c, flow: u8(), pof: s16(), s0: s32(), s1: s32(), tempo: s32(), rot: s16() });
        else break;   // (a command it doesn't know: the rest can't be read)
      }
      imps.push(L);
    }
    fx.data = { flows, pofs, imps };
  } catch { fx.data = false; }
  return fx.data;
}
// an impact in words (the script panel's tooltip)
function fxImpactText(n) {
  const D = fxData(), L = D && D.imps[n]; if (!L) return '';
  const w = [], thrown = new Map();   // (thrown sprites and pieces: counted, once, where the first was)
  const span = a => { const s = [...new Set(a)].sort((p, q) => p - q), r = []; for (let i = 0; i < s.length; i++) { let j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++; r.push(j > i + 1 ? `${s[i]}–${s[j]}` : j === i + 1 ? `${s[i]}, ${s[j]}` : `${s[i]}`); i = j; } return r.join(', '); };
  for (const k of L) {
    if (k.c === 4 || k.c === 6) { const key = k.c === 4 ? 'spr' : 'obj'; if (!thrown.has(key)) { thrown.set(key, []); w.push(key); } thrown.get(key).push(k.c === 4 ? k.spr : k.body); continue; }
    w.push(k.c === 2 ? `sound ${k.s}` : k.c === 3 ? `flow ${k.flow}` : k.c === 5 ? `pof ${k.pof} thrown`
      : k.c === 7 ? `sprite${k.fin !== k.deb ? `s ${k.deb}–${k.fin}` : ` ${k.deb}`}` : k.c === 8 ? `flow ${k.flow} of sprite${k.fin !== k.deb ? `s ${k.deb}–${k.fin}` : ` ${k.deb}`}`
        : k.c === 9 ? `flow ${k.flow} of OBJFIX ${k.body}` : `flow ${k.flow} of pof ${k.pof}`);
  }
  const out = [];
  for (const s of w) {
    if (s === 'spr' || s === 'obj') { const a = thrown.get(s), n = a.length; out.push({ s: s === 'spr' ? `${n} × sprite ${span(a)} thrown` : `${n} OBJFIX piece${n > 1 ? 's' : ''} ${span(a)} thrown`, n: 1 }); continue; }
    const q = out[out.length - 1]; if (q && q.s === s) q.n++; else out.push({ s, n: 1 });
  }
  return out.map(q => q.n > 1 ? `${q.s} ×${q.n}` : q.s).join(' · ');
}

// where effects are drawn now: a room (over its picture) or an island (in its scene)
function fxPlace() { return state.mode === 'room' && isoView.room ? `room:${isoView.room.n}` : state.mode === 'isle' && state.isleShown ? `isle:${state.isleShown.name}` : null; }
function fxPal() {
  if (state.mode === 'room') { try { return interiorPalette().pal; } catch { return state.palette; } }
  const isle = state.isleShown; return isle && isle.colours ? isle.colours.pal : state.palette;
}

/* --- a flow of dots (CreateParticleFlow, AnimParticleFlow) --- */
function fxFlow(n, x, y, z, beta) {
  const D = fxData(), F = D && D.flows[n]; if (!F || !F.nb) return false;
  if (fx.flows.length >= FX_FLOWS) fx.flows.shift();   // (the game has 10 at once; here the oldest gives way)
  const N = F.nb, hs = Math.max(1, F.speed >> 1), hw = Math.max(1, F.weight >> 1), ha = F.oa >> 1, hb = F.ob >> 1, b0 = beta + F.beta;
  const f = { F, n: N, x, y, z, t0: fx.now, v: new Float32Array(N * 3), w: new Float32Array(N), dl: new Float32Array(N), col: new Uint8Array(N), pos: new Float32Array(N * 3), on: new Uint8Array(N), dead: new Uint8Array(N) };
  for (let i = 0; i < N; i++) {
    const speed = fxRnd(hs) + F.speed; f.w[i] = fxRnd(hw) + F.weight;
    const v = fxVel(F.alpha + fxRnd(F.oa) - ha, b0 + fxRnd(F.ob) - hb, speed); f.v[i * 3] = v[0]; f.v[i * 3 + 1] = v[1]; f.v[i * 3 + 2] = v[2];
    f.dl[i] = F.delay ? fxRnd(F.delay) : 0; f.col[i] = (F.bank + fxRnd(F.range) + F.coul) & 255;
  }
  fx.flows.push(f); return true;
}
function fxFlowsStep(now) {
  for (let k = fx.flows.length - 1; k >= 0; k--) {
    const f = fx.flows[k], t = now - f.t0, B = f.F.box; let live = false;
    for (let i = 0; i < f.n; i++) {
      if (f.dead[i]) continue;
      if (t < f.dl[i]) { f.on[i] = 0; live = true; continue; }   // (still waiting: the flow lives)
      const tw = (t - f.dl[i]) / 20, X = f.v[i * 3] * tw, Y = f.v[i * 3 + 1] * tw - f.w[i] * tw * tw / 20, Z = f.v[i * 3 + 2] * tw;
      if (X >= B[0] && X <= B[3] && Y >= B[1] && Y <= B[4] && Z >= B[2] && Z <= B[5]) { f.pos[i * 3] = f.x + X; f.pos[i * 3 + 1] = f.y + Y; f.pos[i * 3 + 2] = f.z + Z; f.on[i] = 1; live = true; }
      else { f.dead[i] = 1; f.on[i] = 0; }   // out of its box: gone
    }
    if (!live || t > 15000) fx.flows.splice(k, 1);
  }
}

/* --- extras: sprites (still or animated), OBJFIX pieces, pofs, flying from (ox, oy, oz) in 20 ms ticks
   (y - weight * t * t / 16); `end`: gone where it meets the ground or a brick (EXTRA_END_COL), `imp`: leaving pof 1 --- */
function fxExtra(E) {
  if (fx.ex.length >= FX_EX) fxDrop(0);
  E.t0 = fx.now + (E.wait || 0); E.x = E.ox; E.y = E.oy; E.z = E.oz; E.hide = !!E.wait; fx.ex.push(E); return E;
}
function fxFly(E, alpha, beta, speed, w) { E.v = fxVel(alpha, beta, speed); E.w = w; return E; }
function fxPuff(x, y, z) { fxExtra({ k: 'pof', pof: 1, ox: x, oy: y, oz: z, s0: 1000, s1: 4000, dur: 100, rot: 0, timeout: 100 }); }   // POF_COL_SCALE_DEB / FIN, POF_COL_DUREE
function fxDrop(k) {
  const E = fx.ex[k]; fx.ex.splice(k, 1); if (!E || !E.mesh) return;
  if (E.mesh.parent) E.mesh.parent.remove(E.mesh);
  if (E.k === 'spr') E.mesh.material.dispose();
  else if (E.k === 'pof') { E.mesh.geometry.dispose(); E.mesh.material.dispose(); }
  E.mesh = null;   // (a piece is a copy of its body's meshes: nothing of its own to free)
}
// something solid: the island's ground (the sea off it) and, playing, its objects; a room's bricks, its floor and walls
function fxSolid(x, y, z) {
  if (state.mode === 'room') {
    const g = isoView.room; if (!g) return false;
    if (x < 0 || z < 0 || x > 512 * 63 || z > 512 * 63 || y < 0) return true;
    const X = Math.floor(x / 512), Y = Math.floor(y / 256), Z = Math.floor(z / 512); if (Y >= CUBE_Y) return false;
    if (!fx.lib || fx.lib.g !== g) fx.lib = { g, l: roomLibrary(state.bkg, g.style) };
    const s = cellShape(g, fx.lib.l, X, Y, Z); return !!s && y < rpTop(s, Y, x / 512 - X, z / 512 - Z);
  }
  const P = state.isleShown && state.isleShown.parsed; if (!P) return false;
  const gh = groundHeight(P, x, z); if (gh === null ? y < Y_SEA : y < gh) return true;
  if (play.on && !play.room) for (const b of play.boxes || []) if (x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5]) return true;
  return false;
}
function fxExStep(now) {
  for (let k = fx.ex.length - 1; k >= 0; k--) {
    const E = fx.ex[k];
    if (now < E.t0) { E.hide = true; continue; }   // (EXTRA_WAIT: a flow's delay)
    E.hide = false; const el = now - E.t0;
    if ((E.timeout && el >= E.timeout) || el > 12000) { fxDrop(k); continue; }
    if (E.k === 'spr') {
      if (E.fin !== E.deb) { const f = Math.floor(E.deb + (E.fin + 1 - E.deb) * el / Math.max(1, E.tempo)); if (f > E.fin) { fxDrop(k); continue; } E.cur = f; }   // BoundRegleTrois: deb to fin + 1 over the tempo
      else E.cur = E.deb;
    } else if (E.k === 'pof') {
      E.ang = E.rot ? (el * 4096 / E.rot) % 4096 : 0;
      if (E.s0 !== E.s1) { if (el >= E.dur) { fxDrop(k); continue; } E.scale = E.s0 + (E.s1 - E.s0) * el / Math.max(1, E.dur); } else E.scale = E.s0;
    }
    if (E.v) {
      const t = el / 20, px = E.x, py = E.y, pz = E.z;
      E.x = E.ox + E.v[0] * t; E.y = E.oy + E.v[1] * t - E.w * t * t / 16; E.z = E.oz + E.v[2] * t;
      if (E.k === 'obj') E.alpha = E.rot > 0 ? (4096 * el / E.rot) % 4096   // a turn every `rot` ms
        : E.rot < 0 ? 1024 - Math.atan2(Math.hypot(E.v[0], E.v[2]) * 5, -E.v[1] * 5 + (E.w * 10 * t + 25) / 16) / FXA : 0;   // along its path
      if (E.end && t > 0.2 && fxSolid(E.x, E.y, E.z)) { if (E.imp) fxPuff(px, py, pz); fxDrop(k); continue; }
    }
  }
}

/* --- an impact (DoImpact): its commands, at a point, turned by its owner's facing --- */
function fxImpact(n, x, y, z, beta = 0) {
  const D = fxData(), L = D && D.imps[n]; if (!L) return false;
  for (const k of L) {
    const be = (k.beta + beta) & 4095;
    switch (k.c) {
      case 2: fxSound(k.s, k.freq, k.decal, k.vol, x, y, z); break;
      case 3: fxFlow(k.flow, x, y, z, beta); break;
      case 4: fxExtra(fxFly({ k: 'spr', deb: k.spr, fin: k.spr, scale: -1, ox: x, oy: y, oz: z, end: true, imp: true }, k.alpha, be, k.speed, k.w)); break;   // ThrowExtra
      case 5: fxExtra(fxFly({ k: 'pof', pof: k.pof, s0: k.scale, s1: k.scale, dur: 0, rot: 0, ox: x, oy: y, oz: z, end: true }, k.alpha, be, k.speed, k.w)); break;
      case 6: fxExtra(fxFly({ k: 'obj', body: k.body, rot: k.rot, yaw: be, ox: x, oy: y, oz: z, end: true, imp: true }, k.alpha, be, k.speed, k.w)); break;   // ThrowExtraObj
      case 7: fxExtra({ k: 'spr', deb: k.deb, fin: k.fin, tempo: k.tempo, scale: k.scale, tr: k.tr, ox: x, oy: y, oz: z, end: k.force > 0, imp: k.force > 0 }); break;   // InitExtraAnimSprite
      case 8: fxFlowExtras('spr', k, x, y, z, 0); break;   // (the game passes no facing to a flow of sprites)
      case 9: fxFlowExtras('obj', k, x, y, z, beta); break;
      case 10: fxFlowExtras('pof', k, x, y, z, beta); break;
    }
  }
  return true;
}
// CreateExtraParticleFlow: up to 10 extras, each flung as the flow flings a dot (its speed, weight, opening, delay)
function fxFlowExtras(kind, k, x, y, z, beta) {
  const D = fxData(), F = D && D.flows[k.flow]; if (!F) return;
  const nb = Math.min(F.nb, FX_FLOW_EX), hs = Math.max(1, F.speed >> 1), hw = Math.max(1, F.weight >> 1), ha = F.oa >> 1, hb = F.ob >> 1, b0 = beta + F.beta;
  for (let i = 0; i < nb; i++) {
    const v = fxRnd(hs) + F.speed, w = fxRnd(hw) + F.weight, wait = F.delay ? fxRnd(F.delay) : 0, al = F.alpha + fxRnd(F.oa) - ha, be = (b0 + fxRnd(F.ob) - hb) & 4095;
    let E;
    if (kind === 'obj') E = { k: 'obj', body: k.body, rot: -1, yaw: be, end: true, imp: true };   // (turning along its path)
    else if (kind === 'spr') E = k.deb === k.fin ? { k: 'spr', deb: k.deb, fin: k.deb, scale: k.scale, end: true, imp: true } : { k: 'spr', deb: k.deb, fin: k.fin, tempo: k.tempo, scale: k.scale, tr: k.tr, end: k.force > 0, imp: k.force > 0 };
    else E = { k: 'pof', pof: k.pof, s0: k.s0, s1: k.s1, dur: k.tempo, rot: k.rot === -1 ? v : k.rot, end: true };
    Object.assign(E, { ox: x, oy: y, oz: z, wait });
    fxExtra(fxFly(E, al, be, v, w));
  }
}
// HQ_3D_MixSample: quieter with distance from him (or from the view's middle)
function fxSound(s, freq, decal, vol, x, y, z) {
  if (!state.samples || s < 0) return;
  let d = 0;
  if (play.on) d = Math.hypot(x - play.x, y - play.y, z - play.z);
  else if (state.mode === 'isle' && typeof controls !== 'undefined') d = Math.hypot(x - controls.target.x, z - controls.target.z);
  const k = Math.max(0, 1 - d / 16000); if (k < 0.03) return;
  sfxPlay(s, { rate: sfxRate(freq, decal), vol: vol * k, any: true });
}
// the Magic Ball strikes (MagicBallExplo): flow 0 a brick level up, flung the way it was going
function fxBallBurst(p, v, sound) {
  fxFlow(0, p.x, (Math.floor(p.y / 256) + 1) * 256, p.z, Math.round(Math.atan2(v[0], v[2]) / FXA) & 4095);
  if (sound && state.samples) sfxPlay(8, { rate: sfxRate(0x1000, 300) });   // SAMPLE_EXPLO_MAGIC_BALL
}
// an animation's F_FLOW_3D / F_IMPACT_3D: its point turned by the facing (Rotate), from where the character stands
function fxAnimAct(c, x, y, z, beta) {
  const b = beta * FXA, s = Math.sin(b), co = Math.cos(b), X = c.x * co + c.z * s, Z = c.z * co - c.x * s;
  if (c.t === 26) fxFlow(c.flow, x + X, y + c.y, z + Z, beta); else fxImpact(c.imp, x + X, y + c.y, z + Z, beta);
}

/* --- Play: the place's characters whose animation fires flows or impacts (fires, smoke: often unseen emitters), each
   on its own clock from a random point of its animation; near him only on islands --- */
function fxPlayStart() {
  fxClear(); fx.place = fxPlace(); fx.emit = [];
  const F = file3dActions(); if (!F) return;
  const scenes = play.room ? [play.scene].filter(Boolean) : (state.isleShown ? islandScenes(state.isleShown.name) : []);
  for (const sc of scenes) {
    const ox = play.room ? 0 : sc.cubeX * SECTION, oz = play.room ? 0 : sc.cubeY * SECTION;
    for (const o of sc.actors) {
      if (o.hero) continue;
      const acts = F[o.file3d] && F[o.file3d].get(o.anim), fire = acts && acts.filter(c => c.t === 26 || c.t === 40); if (!fire || !fire.length) continue;
      const f3 = state.file3d && state.file3d[o.file3d], a = f3 && f3.anims.find(x => x.slot === o.anim), e = a && state.anims.find(x => x.index === a.anim), an = e && e.anim;
      if (!an || !an.nbFrames) continue;
      const P = { sc, o, x: o.x + ox, y: o.y, z: o.z + oz, beta: o.beta || 0, fire, an, next: 0, t: 0 };
      P.next = fxRnd(an.nbFrames); P.t = Math.random() * Math.max(an.frames[P.next].time, 1);
      fx.emit.push(P);
    }
  }
}
function fxEmitStep(dt) {
  for (const P of fx.emit) {
    if (!play.room && Math.hypot(P.x - play.x, P.z - play.z) > 14000) continue;
    if (typeof piGoneActor === 'function' && piGoneActor(P.sc, P.o)) continue;
    const dead = !play.room && (play.actors || []).find(A => A.o === P.o && A.dead); if (dead) continue;
    const a = P.an; let rem = dt;
    for (let g = 0; g < 16 && rem > 0; g++) {
      const dur = Math.max(a.frames[P.next].time, 1), take = Math.min(rem, dur - P.t); P.t += take; rem -= take;
      if (P.t >= dur - 1e-6) {
        P.t = 0; const k = P.next;
        for (const c of P.fire) if (c.fr === k) fxAnimAct(c, P.x, P.y, P.z, P.beta);
        P.next = k + 1 >= a.nbFrames ? (a.loop || 0) : k + 1;
      }
    }
  }
}
function fxClear() {
  for (let k = fx.ex.length - 1; k >= 0; k--) fxDrop(k);
  fx.flows.length = 0; fx.emit = null;
  if (fx.pts) { fx.pts.visible = false; if (fx.pts.parent) fx.pts.parent.remove(fx.pts); }
}

/* --- every frame (ui3Frame): the clock, the place, the drawing --- */
function fxTick(now) {
  const dt = Math.min(Math.max(now - (fx.last || now), 0), 50); fx.last = now; fx.now = now;
  const place = fxPlace(); if (place !== fx.place) { const was = fx.place; fxClear(); fx.place = place; if (was && play.on) fxPlayStart(); }
  if (play.on && fx.emit && !play.dialog) fxEmitStep(dt);
  if (!fx.flows.length && !fx.ex.length) {
    if (fx.drawn) { fx.drawn = false; if (fx.pts) fx.pts.visible = false; if (state.mode === 'room') paintIso(); }
    return;
  }
  fxFlowsStep(now); fxExStep(now); fx.budget = 3;
  if (state.mode === 'isle') { fxIsleDraw(); if (typeof still !== 'undefined') still.n = 0; }
  else if (state.mode === 'room') paintIso();
  fx.drawn = true;
}

/* --- sprites: SPRIRAW.HQR (every extra's sprite is a raw one), with RESS.HQR 8's offsets --- */
function fxSprite(num) {
  if (fx.spr.has(num)) return fx.spr.get(num);
  let v = null;
  try {
    const e = state.spriraw && state.spriraw[num];
    if (e && !e.empty) {
      const img = decodeRawSprite(hqrEntryData(e)), zv = state.ress && state.ress[8] && hqrEntryData(state.ress[8]);
      const zd = zv && zv.length >= (num + 1) * 16 ? new DataView(zv.buffer, zv.byteOffset, zv.byteLength) : null, Z = k => (zd ? zd.getInt16(num * 16 + k * 2, true) : 0);
      v = { ...img, dx: Z(0), dy: Z(1) };
    }
  } catch { v = null; }
  fx.spr.set(num, v); return v;
}
function fxSprCanvas(num, pal) {
  const key = `${num}|${picId(pal)}`; if (fx.cv.has(key)) return fx.cv.get(key);
  const spr = fxSprite(num); let cv = null;
  if (spr && pal && spr.w && spr.h) {
    cv = document.createElement('canvas'); cv.width = spr.w; cv.height = spr.h; const g = cv.getContext('2d'), im = g.createImageData(spr.w, spr.h);
    for (let i = 0; i < spr.w * spr.h; i++) if (spr.mask[i]) { const c = spr.px[i] * 3; im.data[i * 4] = pal[c]; im.data[i * 4 + 1] = pal[c + 1]; im.data[i * 4 + 2] = pal[c + 2]; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); cv.spr = spr;
  }
  fx.cv.set(key, cv); return cv;
}
function fxSprTex(num, pal) {
  const key = `${num}|${picId(pal)}`; if (fx.tex.has(key)) return fx.tex.get(key);
  const cv = fxSprCanvas(num, pal); let t = null;
  if (cv) { t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; }
  fx.tex.set(key, t); return t;
}

/* --- islands: dots as points 2 game pixels wide, sprites as sprites, pieces as their meshes, pofs as ribbons facing the
   screen one game pixel wide --- */
const fxV = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()];
function fxIsleDraw() {
  const root = islandRoot, pal = fxPal(); if (!pal) return;
  if (!fx.pts) {
    const geo = new THREE.BufferGeometry(), N = FX_FLOWS * FX_DOTS;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    fx.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, toneMapped: false, fog: false, depthWrite: false }));
    fx.pts.frustumCulled = false; fx.pts.renderOrder = 24;
  }
  if (fx.pts.parent !== root) root.add(fx.pts);
  if (fx.linPal !== pal) { fx.linPal = pal; fx.lin = new Float32Array(768); const c = new THREE.Color(); for (let i = 0; i < 256; i++) { c.setRGB(pal[i * 3] / 255, pal[i * 3 + 1] / 255, pal[i * 3 + 2] / 255, THREE.SRGBColorSpace); fx.lin[i * 3] = c.r; fx.lin[i * 3 + 1] = c.g; fx.lin[i * 3 + 2] = c.b; } }
  const PA = fx.pts.geometry.attributes.position, CA = fx.pts.geometry.attributes.color, P = PA.array, C = CA.array, lin = fx.lin; let m = 0;
  for (const f of fx.flows) for (let i = 0; i < f.n; i++) if (f.on[i]) {
    P[m * 3] = f.pos[i * 3]; P[m * 3 + 1] = f.pos[i * 3 + 1]; P[m * 3 + 2] = f.pos[i * 3 + 2];
    const c = f.col[i] * 3; C[m * 3] = lin[c]; C[m * 3 + 1] = lin[c + 1]; C[m * 3 + 2] = lin[c + 2]; m++;
  }
  fx.pts.geometry.setDrawRange(0, m); PA.needsUpdate = true; CA.needsUpdate = true; fx.pts.visible = m > 0;
  fx.pts.material.size = Math.max(2, 2 * renderer.domElement.height / 480);
  // the camera's right and up in the island's frame, and a game pixel's size at a distance
  root.updateMatrixWorld(); const inv = fxV[3].copy(root.matrixWorld).invert();
  const right = fxV[0].set(1, 0, 0).applyQuaternion(camera.quaternion).transformDirection(inv), up = fxV[1].set(0, 1, 0).applyQuaternion(camera.quaternion).transformDirection(inv);
  const camL = fxV[2].copy(camera.position).applyMatrix4(inv), pxK = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov || 50) / 2) / 480;
  for (const E of fx.ex) {
    if (E.k === 'spr') {
      const num = E.cur ?? E.deb, cv = fxSprCanvas(num, pal); if (!cv) continue;
      if (!E.mesh) { E.mesh = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false, opacity: E.tr ? 0.55 : 1 })); E.mesh.renderOrder = 25; root.add(E.mesh); }
      if (E.mnum !== num) {
        E.mnum = num; E.mesh.material.map = fxSprTex(num, pal); E.mesh.material.needsUpdate = true;
        const u = 1000 / (E.scale > 0 ? E.scale : 70), s = cv.spr;
        E.mesh.scale.set(cv.width * u, cv.height * u, 1); E.mesh.center.set(-(s.dx + (s.hx || 0)) / cv.width, 1 + (s.dy + (s.hy || 0)) / cv.height);
      }
      E.mesh.visible = !E.hide; E.mesh.position.set(E.x, E.y, E.z);
    } else if (E.k === 'obj') {
      if (!E.mesh) { E.mesh = fxPiece(E.body); if (!E.mesh) { E.k = 'none'; continue; } root.add(E.mesh); }
      const M = matStd(Math.round(E.alpha || 0) & 4095, E.yaw & 4095, 0);
      E.mesh.matrix.set(M[0], M[1], M[2], E.x, M[3], M[4], M[5], E.y, M[6], M[7], M[8], E.z, 0, 0, 0, 1); E.mesh.matrixWorldNeedsUpdate = true; E.mesh.visible = !E.hide;
    } else if (E.k === 'pof') {
      const D = fxData(), Pf = D && D.pofs[E.pof]; if (!Pf || !Pf.lines.length || !E.scale) continue;
      if (!E.mesh) {
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Pf.lines.length * 18), 3));
        const c = new THREE.Color().setRGB(pal[Pf.col * 3] / 255, pal[Pf.col * 3 + 1] / 255, pal[Pf.col * 3 + 2] / 255, THREE.SRGBColorSpace);
        E.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, toneMapped: false, fog: false, depthWrite: false, transparent: true }));
        E.mesh.frustumCulled = false; E.mesh.renderOrder = 25; root.add(E.mesh);
      }
      E.mesh.visible = !E.hide; E.mesh.position.set(E.x, E.y, E.z); if (E.hide) continue;
      const k = 1000 / E.scale, hw = Math.max(1, camL.distanceTo(E.mesh.position) * pxK) / 2, a = (E.ang || 0) * FXA, ca = Math.cos(a), sa = Math.sin(a), A = E.mesh.geometry.attributes.position.array;
      const pt = q => { const X = (q[0] * ca + q[1] * sa) * k, Y = (q[1] * ca - q[0] * sa) * k; return [X, -Y]; };   // (Rotate in the screen's plane; pof y runs down the screen)
      let o = 0;
      for (const [i, j] of Pf.lines) {
        const [ax, ay] = pt(Pf.pts[i]), [bx, by] = pt(Pf.pts[j]), l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l * hw, ny = (bx - ax) / l * hw;
        for (const [u, w] of [[ax + nx, ay + ny], [ax - nx, ay - ny], [bx + nx, by + ny], [bx + nx, by + ny], [ax - nx, ay - ny], [bx - nx, by - ny]]) {
          A[o++] = right.x * u + up.x * w; A[o++] = right.y * u + up.y * w; A[o++] = right.z * u + up.z * w;
        }
      }
      E.mesh.geometry.attributes.position.needsUpdate = true;
    }
  }
}
// an OBJFIX piece's meshes, made once per body and copied (shared geometry and materials) for each piece thrown
function fxPiece(m) {
  if (!fx.tpl.has(m)) {
    let g = null;
    try {
      const body = objfixBody(m);
      if (body) { g = new THREE.Group(); for (let k = 0; k < 2; k++) { const geo = buildGeometry(body, k === 1); if (geo) g.add(new THREE.Mesh(geo, isleObjMat[k])); } for (const x of extraMeshes({ body }, state.palette)) g.add(x); }
    } catch { g = null; }
    fx.tpl.set(m, g);
  }
  const t = fx.tpl.get(m); if (!t) return null;
  const c = t.clone(); c.matrixAutoUpdate = false; c.traverse(o => { o.frustumCulled = false; }); return c;
}

/* --- rooms: over the picture (paintIso), as the game's iso view draws them: dots 2 x 2 pixels, sprites at their hot
   spot (unscaled unless given a scale), pofs in lines, pieces as small pictures of their model (8 turns, made as needed) --- */
function fxPaintRoom() {
  if (state.mode !== 'room' || (!fx.flows.length && !fx.ex.length) || !isoView.render) return;
  const pal = fxPal(), [bx0, by0] = isoView.render.box, S = isoView.scale, g = isoCtx; if (!pal) return;
  const W2S = (X, Y, Z) => { const [a, b] = isoProject(X, Y, Z); return [isoView.tx + (a - bx0) * S, isoView.ty + (b - by0) * S]; };
  g.save(); g.imageSmoothingEnabled = false;
  const d = Math.max(1, 2 * S);
  for (const f of fx.flows) for (let i = 0; i < f.n; i++) if (f.on[i]) {
    const [a, b] = W2S(f.pos[i * 3], f.pos[i * 3 + 1], f.pos[i * 3 + 2]), c = f.col[i] * 3;
    g.fillStyle = `rgb(${pal[c]},${pal[c + 1]},${pal[c + 2]})`; g.fillRect(a, b, d, d);
  }
  for (const E of fx.ex) {
    if (E.hide) continue;
    if (E.k === 'spr') {
      const cv = fxSprCanvas(E.cur ?? E.deb, pal); if (!cv) continue;
      const s = cv.spr, f = E.scale === -1 || E.scale === undefined ? 1 : FX_ISO / (E.scale > 0 ? E.scale : 70), [a, b] = W2S(E.x, E.y, E.z);
      g.globalAlpha = E.tr ? 0.55 : 1; g.drawImage(cv, a + (s.dx + (s.hx || 0)) * f * S, b + (s.dy + (s.hy || 0)) * f * S, cv.width * f * S, cv.height * f * S);
    } else if (E.k === 'pof') {
      const D = fxData(), Pf = D && D.pofs[E.pof]; if (!Pf || !E.scale) continue;
      const k = FX_ISO / E.scale * S, a0 = (E.ang || 0) * FXA, ca = Math.cos(a0), sa = Math.sin(a0), [a, b] = W2S(E.x, E.y, E.z), c = Pf.col * 3;
      g.globalAlpha = 1; g.strokeStyle = `rgb(${pal[c]},${pal[c + 1]},${pal[c + 2]})`; g.lineWidth = Math.max(1, S); g.beginPath();
      const pt = q => [a + (q[0] * ca + q[1] * sa) * k, b + (q[1] * ca - q[0] * sa) * k];
      for (const [i, j] of Pf.lines) { g.moveTo(...pt(Pf.pts[i])); g.lineTo(...pt(Pf.pts[j])); }
      g.stroke();
    } else if (E.k === 'obj') {
      const a8 = Math.round((E.alpha || 0) / 512) & 7, pic = fxPiecePic(E.body, a8); if (!pic) continue;
      const sz = 2 * pic.r / Math.cos(Math.PI / 12) * (15 / 256) * S, [a, b] = W2S(E.x + pic.c.x, E.y + pic.c.y, E.z + pic.c.z);
      g.globalAlpha = 1; g.imageSmoothingEnabled = true; g.drawImage(pic, a - sz / 2, b - sz / 2, sz, sz); g.imageSmoothingEnabled = false;
    }
  }
  g.restore();
}
function fxPiecePic(m, a8) {
  const key = `${m}|${a8}`; if (fx.pics.has(key)) return fx.pics.get(key);
  if (fx.budget <= 0) { for (let d = 1; d < 8; d++) { const q = fx.pics.get(`${m}|${(a8 + d) & 7}`); if (q) return q; } return null; }   // (a few made a frame: meanwhile the nearest turn made)
  fx.budget--;
  let cv = null; try { cv = objfixDraw(m, 64, 45, 30, { spin: a8 * 45, clear: true }); } catch { cv = null; }
  fx.pics.set(key, cv); return cv;
}

/* --- the script panel: an IMPACT line played where it happens (the scene shown first if it isn't) --- */
function fxSceneShown(sc) {
  if (state.mode === 'room') return isoView.scene === sc ? 'room' : null;
  if (state.mode === 'isle' && state.isleShown) { try { return islandScenes(state.isleShown.name).includes(sc) ? 'isle' : null; } catch { return null; } }
  return null;
}
function fxPreview(sc, ai, i, tries = 0) {
  const n = i.args && i.args[1] ? i.args[1].v : null; if (n === null || !fxData()) return;
  const where = fxSceneShown(sc);
  if (!where) { if (tries === 0 && !goToScene(sc.num)) return; if (tries < 30) setTimeout(() => fxPreview(sc, ai, i, tries + 1), 150); return; }
  const ox = where === 'isle' ? sc.cubeX * SECTION : 0, oz = where === 'isle' ? sc.cubeY * SECTION : 0;
  const who = k => (k === 0 ? sc.hero : sc.actors.find(a => a.index === k));
  let x, y, z, beta = 0;
  if (i.name === 'IMPACT_OBJ') { const o = who(i.args[0].v); if (!o) return; const w = i.args[2] ? (i.args[2].v << 16) >> 16 : 0; x = o.x; y = o.y + w; z = o.z; beta = o.beta || 0; }
  else { const t = sc.tracks[i.args[0].v]; if (!t) return; [x, y, z] = t; const o = who(ai); beta = (o && o.beta) || 0; }
  if (fx.place !== fxPlace()) { fxClear(); fx.place = fxPlace(); }
  sfxInit(); fxImpact(n, x + ox, y, z + oz, beta);
}
