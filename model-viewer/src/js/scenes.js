/* ==========================================================================
   Scenes (SCENE.HQR; entry n + 1 is scene n), read as SOURCES/DISKFUNC.CPP LoadScene does:
     world: island, cube x, cube y, shadow, maze, mode (0 indoor, 1 outdoor), 1 byte
     ambience: light alpha, beta, 4 × 5 sample words, 2 words, jingle byte
     hero start x, y, z, then its track and life scripts (S16 size + bytes each)
     actors (count includes the hero): flags U32, FILE3D type S16, body slot U8, anim slot S16,
       sprite S16, x y z S16, hit U8, options S16, beta S16, rot speed S16, move U8, 4 info S16,
       bonus S16, colour U8, [ANIM_3DS: U32 + S16], armour U8, life U8, track + life scripts
     checksum U32; zones (S16 count, 60 bytes each); track points (S16 count, 3 × S32); patches
   Indoor scenes name their room through TabAllCube (LBA_BKG.HQR); outdoor ones their island
   and section. Positions are world units: in the room, or in the island section.
   ========================================================================== */
const SPRITE_3D = 1 << 10, ANIM_3DS = 1 << 18, OBJ_INVISIBLE = 1 << 9;
const ZONE_TYPES = ['scene change', 'camera', 'scenario', 'brick layer (GRM)', 'giver', 'message', 'ladder', 'conveyor', 'hit', 'rail'];
const ZONE_COLOURS = ['#ff5a5a', '#5ab4ff', '#c78bff', '#ffd060', '#7dff8a', '#ffffff', '#ffa040', '#40e0d0', '#ff4fd8', '#b0b0b0'];
function parseScene(d, num) {
  const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  let p = 0;
  const u8 = () => d[p++], s16 = () => { const v = dv.getInt16(p, true); p += 2; return v; };
  const u32 = () => { const v = dv.getUint32(p, true); p += 4; return v; }, i32 = () => { const v = dv.getInt32(p, true); p += 4; return v; };
  const script = () => { const n = s16(); const at = p; p += Math.max(n, 0); return { at, size: n, bytes: d.subarray(at, at + Math.max(n, 0)) }; };
  const sc = { num, island: u8(), cubeX: u8(), cubeY: u8(), shadow: u8(), maze: u8(), mode: u8() };
  u8();
  sc.alphaLight = s16(); sc.betaLight = s16();
  p += 22 * 2 + 1;   // ambient samples, then the jingle
  sc.hero = { x: s16(), y: s16(), z: s16() };
  sc.hero.track = script(); sc.hero.life = script();
  const count = s16(); sc.actors = [];
  for (let i = 1; i < count; i++) {
    const o = { index: i, flags: u32(), file3d: s16(), body: u8(), anim: s16(), sprite: s16(), x: s16(), y: s16(), z: s16() };
    o.hit = u8(); o.options = s16(); o.beta = s16(); o.rotSpeed = s16(); o.move = u8();
    o.info = [s16(), s16(), s16(), s16()]; o.bonus = s16(); o.colour = u8();
    if (o.flags & ANIM_3DS) { o.anim3ds = u32(); o.fps = s16(); }
    o.armour = u8(); o.life = u8(); o.trackScript = script(); o.lifeScript = script();
    sc.actors.push(o);
  }
  sc.checksum = u32();
  const nz = s16(); sc.zones = [];
  for (let k = 0; k < nz; k++) {
    const b = [i32(), i32(), i32(), i32(), i32(), i32()], info = Array.from({ length: 8 }, i32);
    sc.zones.push({ index: k, box: b, info, type: s16(), num: s16() });
  }
  const nt = s16(); sc.tracks = [];
  for (let k = 0; k < nt; k++) sc.tracks.push([i32(), i32(), i32()]);
  const np = u32(); sc.patches = [];
  for (let k = 0; k < np && p + 4 <= d.length; k++) sc.patches.push([s16(), s16()]);
  if (p > d.length) throw new Error(`scene ${num} runs past its end`);
  sc.exact = p === d.length; sc.raw = d; sc.tail = d.subarray(p);
  return sc;
}
function loadScenes(entries) {
  const out = [];
  for (let n = 0; n + 1 < entries.length; n++) {
    const e = entries[n + 1];
    try { out.push(e && !e.empty ? parseScene(hqrEntryData(e), n) : null); } catch { out.push(null); }
  }
  return out;
}

// An actor's model and first pose: FILE3D (RESS.HQR 44) pairs its type's body and
// animation slots with BODY.HQR and ANIM.HQR entries (InitBody / InitAnim).
state.actorBodies = new Map();
function actorModel(o) {
  const f3 = state.file3d && state.file3d[o.file3d]; if (!f3) return null;
  const arch = state.archives.find(a => /^BODY/i.test(a.name)); if (!arch) return null;
  const b = f3.bodies.find(x => x.slot === o.body) || f3.bodies[0]; if (!b) return null;
  const a = f3.anims.find(x => x.slot === o.anim);
  const key = `${b.body}/${a ? a.anim : -1}`;
  if (state.actorBodies.has(key)) return state.actorBodies.get(key);
  let v = null;
  try {
    const e = arch.entries[b.body];
    const body = parseBody(hqrEntryData(e));
    const ae = a && state.anims.find(x => x.index === a.anim);
    const pose = poseBody(body, ae ? animGroupsAt(ae.anim, 0, 0, 0) : null);
    const posed = { ...body, world: pose.P, normalsRaw: pose.NR, faceNormalsRaw: pose.NF };
    v = { body, posed, bodyNum: b.body, animNum: a ? a.anim : null, posedByAnim: !!ae, g: [buildGeometry(posed, false), buildGeometry(posed, true)], extras: buildExtras(posed) };
    if (!v.g[0] && !v.g[1] && !v.extras) v = null;   // nothing to draw: shown as a marker
  } catch { v = null; }
  state.actorBodies.set(key, v); return v;
}
const HERO = { file3d: 0, body: 0, anim: 0 };
function actorRows(sc, o) {
  if (o.hero) return [['What', `Twinsen's start in scene ${sc.num}`], ['Position', `${sc.hero.x}, ${sc.hero.y}, ${sc.hero.z}`],
    ['Scripts', `track ${sc.hero.track.size} bytes · life ${sc.hero.life.size} bytes · <a href="#" class="ref" data-scripts="${sc.num}:0">read them</a>`]];
  const m = o.flags & SPRITE_3D ? null : actorModel(o);
  const flags = [o.flags & OBJ_INVISIBLE ? 'invisible at start' : '', o.flags & SPRITE_3D ? 'sprite' : '', o.flags & ANIM_3DS ? '3DS animation' : ''].filter(Boolean);
  return [['What', `Actor ${o.index} in scene ${sc.num}`],
    ['Kind', o.flags & SPRITE_3D ? `sprite ${o.sprite}` : `3D · actor type ${o.file3d}${m ? ` · BODY.HQR #${m.bodyNum}` : ''}`],
    ...(o.flags & SPRITE_3D ? [] : [['Animation', m && m.animNum !== null ? `${ANIM_SLOTS[o.anim] || 'slot ' + o.anim} · ANIM.HQR #${m.animNum}${m.posedByAnim ? '' : ' <span class="muted">(open ANIM.HQR to pose it)</span>'}` : `slot ${o.anim}`]]),
    ['Position', `${o.x}, ${o.y}, ${o.z}`], ['Turn', `${o.beta} <span class="muted">(${Math.round(o.beta * 360 / 4096)}°)</span>`],
    ['Life points', `${o.life} · armour ${o.armour} · hit ${o.hit}`],
    ['Scripts', `track ${o.trackScript.size} bytes · life ${o.lifeScript.size} bytes · <a href="#" class="ref" data-scripts="${sc.num}:${o.index}">read them</a>`],
    ...(flags.length ? [['Flags', flags.join(', ')]] : [])];
}
// the island's own palette and shading table, the RESS texture page
const actorUniforms = { ...uniforms, uPal: { value: isleTex.pal }, uClut: { value: isleTex.clut }, uHasClut: groundUniforms.uHasClut,
  uHighlight: { value: -1 }, uFogOn: groundUniforms.uFogOn, uFog: groundUniforms.uFog, uFogColor: isleObjUniforms.uFogColor };
const actorMat = [false, true].map(tr => new THREE.ShaderMaterial({ uniforms: actorUniforms, vertexShader: vert, fragmentShader: frag,
  glslVersion: THREE.GLSL3, side: THREE.FrontSide, transparent: tr, depthWrite: !tr }));   // one-sided, as the engine draws them

