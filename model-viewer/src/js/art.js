/* --- Art direction: the look's knobs on top of the time of day, kept in this browser --- */
function tintPreset(P) { return { ...P, warm: P.warm.map((v, i) => v * art('light')[i]), cool: P.cool.map((v, i) => v * art('shade')[i]) }; }
function lampGrade() { return LAMPLIGHT; }
const toHex = c => '#' + c.map(v => Math.round(Math.min(Math.max(v, 0), 1) * 255).toString(16).padStart(2, '0')).join('');
const fromHex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const ART_SLIDERS = { lpWetLine: 'wetline', lpWetLineH: 'wetlineH', lpDusk: 'dusk', lpObjBright: 'objBright', lpCharBright: 'charBright', lpMoon: 'moon', lpMoonCurve: 'moonCurve', lpMoonMid: 'moonMid', lpOrigDark: 'origDark', lpOrigLight: 'origLight', lpRim: 'rim', lpRimWidth: 'rimWidth', lpCShade: 'cshade', lpGloss: 'gloss', lpGlossSize: 'glossSize', lpContact: 'contact', lpSkyLt: 'sky', lpShape: 'shape', lpCGrad: 'cgrad', lpCGradH: 'cgradH', lpCGradChar: 'cgradChar', lpActorWet: 'actorWet', lpHeroSelf: 'heroSelf', lpCGradHChar: 'cgradHChar', lpGao: 'gao', lpGaoR: 'gaoR', lpGaoL: 'gao', lpGaoRL: 'gaoR', lpRockAO: 'rockAO', lpRockAOL: 'rockAO', lpTreeAO: 'treeAO', lpTreeAOL: 'treeAO', lpObjAO: 'objAO', lpObjAOL: 'objAO', lpObjAOSize: 'objAOSize', lpSelfAO: 'selfAO', lpSSAO: 'ssao', lpSSAOR: 'ssaoR', lpTopShine: 'topShine', lpTopShineL: 'topShine', lpLMist: 'lmist', lpLMistH: 'lmistH', lpLMistGlow: 'lmistGlow', lpLampRefl: 'lampRefl', lpLampChar: 'lampChar', lpLampObj: 'lampObj', lpTopShineChar: 'topShineChar', lpLampGround: 'lampGround', lpLampSelf: 'lampSelf', lpLampGloss: 'lampGloss', lpWetDark: 'wetDark', lpWetShine: 'wetShine', lpPuddles: 'puddles', lpBumps: 'bumps' };
const ART_COLOURS = { lpColDusk: 'duskCol', lpColLMist: 'lmistCol', lpColRim: 'rimCol', lpColCShade: 'cshadeCol', lpColLight: 'light', lpColShade: 'shade', lpColSky: 'zenith', lpColHorizon: 'horizon', lpColLamp: 'lamp' };
function updateArtPanel() {
  for (const box of document.querySelectorAll('#lightPanel input[data-art]')) box.checked = artOn(box.dataset.art);
  for (const [id, k] of Object.entries(ART_SLIDERS)) { opt(id).value = Math.round(artCfg[k] * 100); opt(id + 'Val').textContent = Math.round(artCfg[k] * 100) + '%'; }
  for (const [id, k] of Object.entries(ART_COLOURS)) opt(id).value = toHex(artCfg[k]);
}
function applyArt(regrade) {
  enhU.uLampRefl.value = art('lampRefl') * 2; uniforms.uLampChar.value = art('lampChar') * 2; isleObjUniforms.uLampChar.value = art('lampObj') * 2; enhU.uLampGround.value = art('lampGround') * 2; uniforms.uLampGloss.value = art('lampGloss') * 2; uniforms.uActorWet.value = art('actorWet'); uniforms.uHeroSelf.value = artOn('heroSelf') ? artCfg.heroSelf : 1; isleObjUniforms.uLampSelf.value = artOn('lampSelf') ? artCfg.lampSelf * 2 : 1; enhU.uWetDark.value = art('wetDark'); enhU.uWetShine.value = art('wetShine'); enhU.uPuddles.value = art('puddles'); enhU.uBumps.value = art('bumps');
  enhU.uLampCol.value.set(...art('lamp')); lampGlow.material.uniforms.uGlowCol.value.setRGB(...art('lamp'));
  rimU.uRim.value = art('rim'); rimU.uRimPow.value = 6 - 4.5 * artCfg.rimWidth; rimU.uRimCol.value.set(...artCfg.rimCol);
  rimU.uShade.value = art('cshade'); rimU.uShadeCol.value.set(...artCfg.cshadeCol);
  rimU.uGloss.value = art('gloss'); rimU.uGlossExp.value = 70 * Math.pow(5 / 70, artCfg.glossSize); rimU.uGlossK.value = 1.25 - 0.75 * artCfg.glossSize;   // broad highlights are dimmer, as light spreads
  enhU.uOrigDark.value = art('origDark'); enhU.uOrigLight.value = art('origLight');
  isleObjUniforms.uBright.value = art('objBright'); uniforms.uBright.value = art('charBright');
  enhU.uContactK.value = art('contact'); roomLight.U.uContactK.value = art('contact');
  const islandArt = state.mode !== 'room';
  skyU.uSkyLight.value = islandArt ? art('sky') : 0; skyU.uShape.value = islandArt ? art('shape') : 0; skyU.uCGrad.value = art('cgradChar'); skyU.uCGradH.value = 250 + 2750 * artCfg.cgradHChar; isleObjUniforms.uCGrad.value = art('cgrad'); isleObjUniforms.uCGradH.value = 250 + 2750 * artCfg.cgradH;   // characters, objects: each their own
  skyU.uGroundAO.value = art('gao'); skyU.uObjAO.value = art('objAO'); skyU.uSelfAO.value = art('selfAO');
  if (typeof fineAO === 'object' && fineAO && fineAO.size !== undefined && fineAO.size !== (artCfg.objAOSize ?? 1)) { fineAO.dirty = true; fineAO.at = 0; }   // a new size: drawn again   // its own switch (not Ground shade's)
  skyU.uTopShine.value = islandArt ? art('topShineChar') : 0; isleObjUniforms.uTopShine.value = islandArt ? art('topShine') : 0;   // characters, objects: each their own
  skyU.uRockAO.value = artCfg.rockAO; enhU.uLMistH.value = 200 + 6000 * artCfg.lmistH;
  if (isleShade.occReady && isleShade.treeK !== artCfg.treeAO) scheduleGroundShade();   // the discs are in the picture: made again
  if (isleShade.occReady && Math.abs(isleShade.reach - groundShadeReach()) > 1) scheduleGroundShade();   // a new reach: the picture blurred again
  if (state.mode === 'room') relightRoomSoon();   // rooms are drawn once: draw again
  else if (state.mode === 'body' && state.body) { /* the model view redraws every frame */ }
  try { localStorage.setItem('lba2.art', JSON.stringify(artCfg)); } catch { }
  if (regrade && atmo.preset !== 'original') applyAtmo();   // the palette graded again with the new colours
  updateArtPanel();
}
for (const [id, k] of Object.entries(ART_SLIDERS)) opt(id).addEventListener('input', e => { artCfg[k] = +e.target.value / 100; applyArt(false); });
for (const [id, key] of [['lpSelfAO', 'selfAO'], ['lpSSAO', 'ssao'], ['lpSSAOR', 'ssao']]) opt(id).addEventListener('input', () => { if (!artOn(key)) { artCfg.on = artCfg.on || {}; artCfg.on[key] = true; applyArt(false); } });
for (const id of ['lpObjAO', 'lpObjAOL']) opt(id).addEventListener('input', () => { if (!artOn('objAO')) { artCfg.on = artCfg.on || {}; artCfg.on.objAO = true; applyArt(false); } });   // moving it turns it on
opt('lpTopShineL').addEventListener('input', () => { if (!artOn('topShine')) { artCfg.on = artCfg.on || {}; artCfg.on.topShine = true; applyArt(false); } });   // moving it turns it on
for (const id of ['lpGao', 'lpGaoL', 'lpGaoRL', 'lpRockAO', 'lpRockAOL', 'lpTreeAO', 'lpTreeAOL']) opt(id).addEventListener('input', () => { if (!artOn('gao')) { artCfg.on = artCfg.on || {}; artCfg.on.gao = true; applyArt(false); } });   // moving it turns it on
for (const [id, k] of Object.entries(ART_COLOURS)) opt(id).addEventListener('input', e => { artCfg[k] = fromHex(e.target.value); applyArt(true); });
for (const box of document.querySelectorAll('#lightPanel input[data-art]')) box.addEventListener('change', () => { artCfg.on = artCfg.on || {}; artCfg.on[box.dataset.art] = box.checked; applyArt(box.dataset.art === 'tints' || box.dataset.art === 'lamp'); });
opt('lpArtReset').addEventListener('click', () => { Object.assign(artCfg, JSON.parse(JSON.stringify(ART_DEFAULTS))); applyArt(true); });
applyArt(false);

