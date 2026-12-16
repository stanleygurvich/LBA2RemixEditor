/* --- The world's look: presets for the whole island in one click (time of day, weather, lamps), your own looks
   saved alongside, and the fine controls (the lighting panel) opened from the same menu. --- */
const WORLD_PRESETS = [
  { id: 'rc4', name: 'RC4', sw: ['#4f7fc4', '#9fb8c8', '#e8d8a8'], note: 'The editor\'s own look: enhanced, a little rain, the day-and-night sky at 10:18', snap: {"room":{"ao":0.6,"main":1,"dither":false,"soft":0.21,"wallGrad":0.76,"wallShadows":true,"smooth":false,"relight":true,"relief":0.59,"edge":0.59,"hiK":0.18,"shine":11.5,"lampTint":0.61,"hiCol":[1,0.94,0.82]},"enh":true,"lights":true,"sky":"dayCycle","time":10.3,"playing":false,"sun":"custom","elev":56,"azim":149,"amb":0.23,"baked":0.31556967930029145,"mist":0.16394915451895065,"shadows":true,"shReach":1.6,"shFade":0.5,"shFadeA":0.5,"rain":0.26,"wet":0.26,"lampPow":1,"lampReach":4,"art":{"wetline":0.29,"wetlineH":0.33,"dusk":0.32,"duskCol":[1,0.55,0.42],"objBright":1.01,"charBright":1.09,"moon":0.26,"moonCurve":0.77,"moonMid":0.15,"on":{"gloss":true,"orig":true,"rainHaze":false,"tints":false,"lampChar":true,"rim":true,"topShineChar":true,"gao":true,"sky":true,"cgradChar":true,"cgrad":true,"wetDark":true,"wetShine":true,"topShine":true,"cshade":true,"contact":true,"shape":false,"lampGloss":true,"lampGround":true,"lamp":true,"ssao":true,"selfAO":false,"duskAuto":true,"actorWet":true,"moonNight":true,"dusk":true,"wetline":true,"moon":true,"charBright":true,"objBright":true},"origDark":0.15,"origLight":0,"rim":0.1,"rimWidth":0.41,"rimCol":[1,0.92,0.78],"cshade":0.36,"cshadeCol":[0.33725490196078434,0.4745098039215686,0.5411764705882353],"gloss":0.3,"glossSize":0.54,"contact":0.43,"sky":0.74,"shape":0.57,"cgrad":0.4,"cgradH":0.11,"cgradChar":0.23,"cgradHChar":0.09,"actorWet":0.35,"heroSelf":0.4,"gao":0.85,"gaoR":0,"objAO":0.81,"objAOSize":0.74,"selfAO":0.13,"ssao":0.94,"ssaoR":0.66,"rockAO":0.83,"treeAO":0.38,"topShine":0.47,"topShineChar":0.54,"lmist":0,"lmistH":0,"lmistGlow":0.13,"lmistCol":[0.75,0.8,0.85],"rainHaze":0.6,"lampRefl":0.54,"lampChar":0.47,"lampObj":0.23,"lampGround":0.59,"lampSelf":0.28,"lampGloss":0.5,"wetDark":0.18,"wetShine":0.35,"puddles":0.6,"bumps":0.35,"light":[1,1,1],"shade":[1,1,1],"zenith":[1,1,1],"horizon":[1,1,1],"lamp":[1,0.74,0.4]},"sea":{"refl":0.23,"sun":0.7,"sunStyle":10,"glintSize":1,"sunDither":0,"scale":0.5,"vary":0.74,"foamPx":20,"fx":31,"seaCol":[0.2,0.45,0.5],"seaTint":0.62,"bright":0.79,"dither":0,"soft":0.89,"surfDither":true,"foamCol":[0.96,0.94,0.86],"foamTint":0,"surfCol":[0.96,0.94,0.86],"surfTint":0,"shCol":[0.36,0.78,0.74],"shTint":0.15,"shLight":0.9,"shReach":2450,"shSmooth":false},"grassCol":{"hue":0,"sat":1.4000000000000001,"hueVar":0.15}} },
  { id: 'game', name: 'As the game', enh: false, sw: ['#5a6a8a', '#8aa0b8', '#d8d0b0'], note: 'The game\'s own flat shading' },
  { id: 'own', name: "Island's own light", sky: 'original', sw: ['#4f7fc4', '#a9c4de', '#fff2c8'], note: 'Enhanced, with the island\'s own sun' },
  { id: 'spring', name: 'Spring morning', sky: 'springMorning' },
  { id: 'noon', name: 'Summer noon', sky: 'midday' },
  { id: 'golden', name: 'Golden hour', sky: 'goldenHour' },
  { id: 'sunset', name: 'Sunset', sky: 'sunset' },
  { id: 'dusk', name: 'Dusk', sky: 'blueHour' },
  { id: 'night', name: 'Moonlit night', sky: 'moonlitNight' },
  { id: 'storm', name: 'Stormy night', sky: 'moonlitNight', rain: 0.85, wet: 0.95 },
  { id: 'rain', name: 'Rainy day', sky: 'overcast', rain: 0.6, wet: 0.85 },
  { id: 'after', name: 'After the rain', sky: 'goldenHour', wet: 0.7 },
  { id: 'autumn', name: 'Autumn dawn', sky: 'autumnDawn' },
  { id: 'overcast', name: 'Overcast', sky: 'overcast' },
  { id: 'cycle', name: 'Day and night', sky: 'dayCycle', play: true, sw: ['#0b1430', '#e48a50', '#7fb0e8'], note: 'The clock runs: the sun and moon move' },
];
var worldUi = { panel: false, cur: null, mine: [], keepTime: true };
worldUi.fresh = (() => { try { return localStorage.getItem('lba2.world') === null; } catch { return false; } })();   // (no look saved yet: the first island takes RC4)
try { const j = JSON.parse(localStorage.getItem('lba2.world') || 'null'); if (j) { worldUi.panel = false; worldUi.cur = j.cur || null; if (Array.isArray(j.mine)) worldUi.mine = j.mine.filter(m => m && m.name && m.snap); worldUi.keepTime = j.keepTime !== false; } } catch { }
const saveWorld = () => { try { localStorage.setItem('lba2.world', JSON.stringify({ panel: worldUi.panel, cur: state.mode === 'room' && placeLightSaved ? placeLightSaved.cur : worldUi.cur, mine: worldUi.mine, keepTime: worldUi.keepTime })); } catch { } };   // the islands' look (a room's is kept with the room's light)
const presetKind = m => m.kind || (/room/i.test(m.name) ? 'room' : 'isle');   // presets saved before rooms had their own: by name
const hexOf = c => '#' + c.map(v => Math.round(Math.min(Math.max(v, 0), 1) * 255).toString(16).padStart(2, '0')).join('');
function presetSwatch(p) {
  if (p.sw) return `linear-gradient(180deg, ${p.sw[0]} 0%, ${p.sw[1]} 62%, ${p.sw[2]} 100%)`;
  const S = SKY_PRESETS[p.sky]; if (!S) return '#444';
  const z = S.zenith === 'island' ? [0.33, 0.52, 0.8] : S.zenith, h = S.horizon;
  const wet = p.rain ? ', rgba(150,160,175,.55) 100%' : '';
  return `radial-gradient(circle at 70% ${Math.max(12, 80 - S.elev)}%, ${hexOf(S.sun)} 0 7%, transparent 9%), linear-gradient(180deg, ${hexOf(z)} 0%, ${hexOf(h)} 75%${wet || ', ' + hexOf(h.map(v => v * 0.7)) + ' 100%'})`;
}
// everything the world's look is made of, as plain values
function worldSnap() {
  return { room: { ao: lightCfg.ao, main: lampCfg.main, dither: !!enhU.uDither.value, soft: roomFx.soft, wallGrad: roomFx.wallGrad, wallShadows: !!roomFx.wallShadows, smooth: roomFx.smooth !== false, relight: !!roomFx.relight, relief: roomFx.relief, edge: roomFx.edge, hiK: roomFx.hiK, shine: roomFx.shine, lampTint: roomFx.lampTint ?? 0.5, rim: roomFx.rim ?? 1, hiCol: (roomFx.hiCol || [1, 0.94, 0.82]).slice() }, enh: lightCfg.on, lights: lampCfg.on, sky: atmo.preset, time: atmo.time, playing: atmo.playing, sun: lightCfg.sun, elev: lightCfg.elev, azim: lightCfg.azim,
    amb: enhU.uAmbient.value, baked: enhU.uBaked.value, mist: enhU.uMist.value, shadows: lightCfg.shadows, shReach: lightCfg.shadowReach, shFade: lightCfg.shadowFade, shFadeA: lightCfg.shadowFadeA,
    rain: rainCfg.rain, wet: rainCfg.wet, lampPow: lampCfg.pow, lampReach: lampCfg.reach, art: JSON.parse(JSON.stringify(artCfg)), sea: { ...seaCfg }, grassCol: { ...gTintCfg } };
}
const setBox = (id, v) => { const b = opt(id); if (b.checked !== v) { b.checked = v; b.dispatchEvent(new Event('change')); } };
function worldApply(W) {
  setBox('optEnh', W.enh !== false);
  if (W.enh === false) { atmo.playing = false; worldDone(); return; }
  setBox('optLights', W.lights !== false);
  if (W.art) { for (const k of Object.keys(ART_DEFAULTS)) if (W.art[k] !== undefined) artCfg[k] = JSON.parse(JSON.stringify(W.art[k])); applyArt(false); }
  if (W.grassCol) { const G = W.grassCol; gTintCfg.hue = G.hue ?? 0; gTintCfg.sat = G.sat ?? 1; gTintCfg.hueVar = G.hueVar ?? 0; gTintApply(); try { localStorage.setItem('lba2.grassHue', JSON.stringify(gTintCfg)); } catch { } }   // the grass's colour (a look from before it: the grass as it is)
  if (state.mode === 'room') {   // a room's look: its light, corners, lamps and art (no sky, time or rain indoors)
    if (W.elev !== undefined) {
      lightCfg.sun = W.sun; lightCfg.elev = W.elev; lightCfg.azim = W.azim; opt('lpSun').value = W.sun; opt('lpElev').value = W.elev; opt('lpAzim').value = W.azim;
      const R = W.room || {};
      lightPut({ amb: W.amb, baked: W.baked, ao: R.ao ?? lightCfg.ao, main: R.main ?? lampCfg.main, shadows: W.shadows !== false, dither: R.dither ?? !!enhU.uDither.value });
      lampCfg.pow = W.lampPow ?? 1; lampCfg.reach = W.lampReach ?? 4; opt('lpLamp').value = Math.round(lampCfg.pow * 100); opt('lpReach').value = lampCfg.reach;
      if (R.soft !== undefined) { roomFx.soft = R.soft; roomFx.wallGrad = R.wallGrad ?? roomFx.wallGrad; roomFx.wallShadows = !!R.wallShadows; if (R.smooth !== undefined) roomFx.smooth = R.smooth; if (R.relight !== undefined) roomFx.relight = R.relight; for (const key of ['relief', 'edge', 'hiK', 'shine', 'hiCol', 'lampTint', 'rim']) if (R[key] !== undefined) roomFx[key] = Array.isArray(R[key]) ? R[key].slice() : R[key]; saveRoomFx(); syncRoomFx(); }
    }
    worldDone(); relightRoomSoon(); return;
  }
  const keep = worldUi.keepTime && state.mode === 'isle' && enhU.uEnh.value;   // (Keep time of day: the sky, its clock and the sun stay as they are)
  if (!keep) {
    if (W.time !== undefined) atmo.time = W.time;
    const sky = W.sky && (W.sky === 'original' || W.sky === 'dayCycle' || SKY_PRESETS[W.sky]) ? W.sky : 'original';
    opt('lpSky').value = sky; setSkyPreset(sky);
    atmo.playing = !!(W.play || W.playing) && sky === 'dayCycle'; atmo.last = 0;
  }
  if (W.elev !== undefined) {   // a look you saved: every value as it was
    if (!keep) { lightCfg.sun = W.sun; lightCfg.elev = W.elev; lightCfg.azim = W.azim; }
    enhU.uAmbient.value = ambLocked(W.amb); enhU.uBaked.value = W.baked; enhU.uMist.value = W.mist;
    if (!keep) { opt('lpSun').value = W.sun; opt('lpElev').value = W.elev; opt('lpAzim').value = W.azim; } opt('lpAmb').value = Math.round(enhU.uAmbient.value * 100); opt('lpBaked').value = Math.round(W.baked * 100); opt('lpMist').value = Math.round(W.mist * 100);
    lightCfg.shadows = W.shadows !== false; opt('lpShadows').checked = lightCfg.shadows; lightCfg.shadowReach = W.shReach ?? lightCfg.shadowReach; lightCfg.shadowFade = W.shFade ?? lightCfg.shadowFade; lightCfg.shadowFadeA = W.shFadeA ?? W.shFade ?? lightCfg.shadowFadeA;
    lampCfg.pow = W.lampPow ?? 1; lampCfg.reach = W.lampReach ?? 4; opt('lpLamp').value = Math.round(lampCfg.pow * 100); opt('lpReach').value = lampCfg.reach;
  }
  rainCfg.rain = W.rain || 0; rainCfg.wet = Math.max(W.wet || 0, rainCfg.rain); if (rainCfg.rain > 0) rainCfg.lastRain = rainCfg.rain;
  if (W.sea && Number.isInteger(W.sea.fx)) { Object.assign(seaCfg, { fx: W.sea.fx, dither: W.sea.dither ?? seaCfg.dither, soft: W.sea.soft ?? seaCfg.soft }); seaPut(W.sea); saveSea(); if (typeof syncSeaUi === 'function') syncSeaUi(); }
  opt('lpRain').value = Math.round(rainCfg.rain * 100); opt('lpWet').value = Math.round(rainCfg.wet * 100);
  if (atmo.preset === 'dayCycle') applyCycle(); else applyAtmo();
  worldDone();
}
opt('optKeepTime').checked = worldUi.keepTime;
opt('optKeepTime').addEventListener('change', e => { worldUi.keepTime = e.target.checked; saveWorld(); status(worldUi.keepTime ? 'Keep time of day: picking a look keeps your sky, clock and sun.' : 'Picking a look sets its own time of day again.'); });
