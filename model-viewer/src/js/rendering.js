/* ==========================================================================
   Rendering
   ========================================================================== */
const view = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });   // (nothing reads the picture back: renders for thumbnails and shots go to their own targets)
// Quality (View): one choice for what the graphics card is asked for. px: the most pixels drawn for each of the page's
// (2: full); shadow: the sun's shadow map's size; mirror: the sea's and puddles' mirror at half the picture's size, or a
// quarter; lampSh: how many lamps cast shadows at night
const QUALITY = { high: { px: 2, shadow: 4096, mirror: 0, lampSh: 4 }, balanced: { px: 1.5, shadow: 2048, mirror: 0, lampSh: 2 }, light: { px: 1, shadow: 2048, mirror: 1, lampSh: 1 } };
const quality = { name: 'high', ...QUALITY.high };
try { let q = localStorage.getItem('lba2.quality'); if (!QUALITY[q]) { const v = +localStorage.getItem('lba2.px'); q = v === 1 ? 'light' : v === 1.5 ? 'balanced' : 'high'; } Object.assign(quality, QUALITY[q], { name: q }); } catch { }
const pxCfg = { cap: quality.px };
renderer.setPixelRatio(Math.min(devicePixelRatio, pxCfg.cap));
view.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x14161a);
const camera = new THREE.PerspectiveCamera(40, 1, 1, 200000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
const grid = new THREE.GridHelper(4000, 20, 0x3a3f49, 0x262a31);
scene.add(grid);
const modelRoot = new THREE.Group(); scene.add(modelRoot);
// only the spheres use stock three.js materials; the mesh shader does its own lighting
scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(-1, 2, 1.5); scene.add(sun);

const enhU = { uEnh: { value: 0 }, uSunW: { value: new THREE.Vector3(0, 1, 0) }, uShadowMap: { value: null }, uShadowMatrix: { value: new THREE.Matrix4() },
  uShadowOn: { value: 0 }, uShadowTexel: { value: 1 / 4096 }, uShadowBias: { value: 0.0005 }, uAmbient: { value: 0.3 }, uBaked: { value: 0.35 },
  uDither: { value: 0 }, uLampDither: { value: 0 }, uDitherPx: { value: 1 }, uDitherPat: { value: 0 }, uShadowNormal: { value: 30 }, uShadowFade: { value: 0.35 }, uShadowFadeA: { value: 0.35 }, uOrigDark: { value: 0.5 }, uOrigLight: { value: 0.3 }, uSunScale: { value: 1 }, uLampAdd: { value: 0 },
  uAtmo: { value: 0 }, uQuant: { value: Object.assign(new THREE.DataTexture(new Uint8Array(1024 * 32), 1024, 32, THREE.RedFormat), { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, unpackAlignment: 1 }) },
  uZenith: { value: new THREE.Vector3() }, uHorizon: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Vector3() },
  uFogRange: { value: new THREE.Vector2(7000, 80000) }, uMist: { value: 0.5 }, uSeaY: { value: -50 },
  uSunDisc: { value: 1 }, uStars: { value: 0 }, uCloudCover: { value: 0.55 }, uCloudFill: { value: 0 }, uCloudCol: { value: new THREE.Vector3(1, 0.9, 0.82) },
  uSpotLamp: { value: -1 }, uSpotDir: { value: new THREE.Vector3(0, -1, 0) }, uSpotCos: { value: 0.92 },
  uIsleLampN: { value: 0 }, uIsleLamp: { value: Array.from({ length: 48 }, () => new THREE.Vector4()) }, uIsleLampDir: { value: Array.from({ length: 48 }, () => new THREE.Vector4(0, 0, 0, -2)) }, uIsleLampPow: { value: 0 },
  uLampShadowMap: { value: null }, uLampShadowMat: { value: Array.from({ length: 4 }, () => new THREE.Matrix4()) }, uLampShadowN: { value: 0 }, uLampShadowFar: { value: 5000 },
  uHeroLampA: { value: -1 }, uHeroLampB: { value: -1 }, uRain: { value: 0 }, uWet: { value: 0 }, uRainTime: { value: 0 }, uRainFx: { value: 0 }, uLampRefl: { value: 1 }, uLampGround: { value: 1 },
  uContactN: { value: 0 }, uContact: { value: Array.from({ length: 48 }, () => new THREE.Vector4()) }, uContactK: { value: 0.6 },
  uWetDark: { value: 0.5 }, uWetShine: { value: 0.35 }, uPuddles: { value: 0.6 }, uBumps: { value: 0.35 }, uLampCol: { value: new THREE.Vector3(1, 0.74, 0.4) },
  uIsleLampCol: { value: Array.from({ length: 48 }, () => new THREE.Vector3(1, 0.74, 0.4)) }, uIsleLampK: { value: new Array(48).fill(1) }, uIsleLampSrc: { value: new Array(48).fill(1) },
  uSeeLight: { value: 0 }, uSeeGradeOn: { value: 0 }, uSeeGrade: { value: Object.assign(new THREE.DataTexture(new Uint8Array(1024), 256, 1, THREE.RGBAFormat), { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }) }, uLMist: { value: 0 }, uLMistH: { value: 1400 }, uLMistCol: { value: new THREE.Vector3(0.75, 0.8, 0.85) },
  uReflOn: { value: 0 }, uReflTex: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflH: { value: 0 },
  uPalOrig: { value: Object.assign(new THREE.DataTexture(new Uint8Array(2048), 256, 2, THREE.RGBAFormat), { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }) },
  uPalLamp: { value: Object.assign(new THREE.DataTexture(new Uint8Array(1024), 256, 1, THREE.RGBAFormat), { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }) } };
// rim light on characters (art direction): one set of values for models, island actors and room actors
const rimU = { uSeeThrough: { value: 0 }, uGlassHL: { value: 0 }, uRim: { value: 0.12 }, uRimPow: { value: 4.4 }, uRimCol: { value: new THREE.Vector3(1, 0.92, 0.78) }, uShade: { value: 0.3 }, uShadeCol: { value: new THREE.Vector3(0.45, 0.5, 0.78) }, uGloss: { value: 0.5 }, uGlossExp: { value: 14 }, uGlossK: { value: 0.6 }, uGlass: { value: 0 }, uGlassMode: { value: 0 } };
// sky light and contact (art direction): the ambient from the sky (tops get the most, walls less, undersides the ground's
// bounce); the game's own shading as the shape where our light has no direction; objects darker toward the ground they
// stand on (the island's heights, uHMap); the ground darker around objects (a blurred top-down picture of them, uOccMap)
const skyU = { uWetLine: { value: 0 }, uWetLineH: { value: 260 }, uDusk: { value: 0 }, uDuskDir: { value: new THREE.Vector3(0, 1, 0) }, uDuskCol: { value: new THREE.Vector3(1, 0.55, 0.42) }, uMoonFill: { value: 0 }, uMoonCurve: { value: 0.5 }, uMoonMid: { value: 0.55 }, uSkyLight: { value: 0 }, uShape: { value: 0 }, uCGrad: { value: 0 }, uCGradH: { value: 1000 }, uHOn: { value: 0 },
  uHMap: { value: Object.assign(new THREE.DataTexture(new Float32Array(4), 2, 2, THREE.RedFormat, THREE.FloatType), { needsUpdate: true }) }, uHGrid: { value: new THREE.Vector3(0, 0, 512) },
  uGroundAO: { value: 0 }, uOccOn: { value: 0 }, uOccMap: { value: null }, uOccRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uObjAO: { value: 0 }, uSelfAO: { value: 0 }, uSSAO: { value: null }, uSSAOOn: { value: 0 }, uSSAOK: { value: 1 }, uSSAOScreen: { value: new THREE.Vector2(1, 1) }, uSSAOFit: { value: 1 }, uFineOn: { value: 0 }, uFineMap: { value: null }, uFineRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uTopShine: { value: 0 },
  uRockAO: { value: 1 }, uRockOn: { value: 0 }, uRockMap: { value: null } };
const isleShade = { isle: null, occReady: false, reach: -1, timer: 0, rtA: null, rtB: null, mats: null };
const LMIST_GLSL = /* glsl */`
  uniform int uSeeLight;   // 1: the light alone, grey
  uniform int uSeeGradeOn; uniform sampler2D uPalOrig;   // ...graded by the time of day, as the island's colours (row 1 of uPalOrig: its row 0 is the island's colours as drawn; one texture unit for both)
  vec3 seeCol(float g, float lampRel) {
    g = clamp(g, 0.0, 1.0); if (uSeeGradeOn == 0) return vec3(g);
    return mix(texelFetch(uPalOrig, ivec2(int(g * 255.0 + 0.5), 1), 0).rgb, vec3(g), clamp(3.0 * lampRel, 0.0, 1.0));
  }
  uniform float uLMist, uLMistH; uniform vec3 uLMistCol;   // the mist layer: thickness (0: none), height, colour as lit
  // how much of the layer a view from height ya to height yb, len long, passes through (thickest at the sea, thinning up)
  float lmistAmount(float ya, float yb, float len) {
    float k = 1.0 / max(uLMistH, 50.0), a = max(ya - uSeaY, 0.0) * k, b = max(yb - uSeaY, 0.0) * k;
    float f = abs(b - a) < 1e-3 ? exp(-a) : (exp(-a) - exp(-b)) / (b - a);
    return clamp(1.0 - exp(-uLMist * 0.0004 * len * f), 0.0, 0.97);
  }
  vec3 lowMist(vec3 col, vec3 wp) {
    if (uLMist <= 0.0) return col;
    return mix(col, uLMistCol, lmistAmount(cameraPosition.y, wp.y, length(wp - cameraPosition)));
  }
  // the sky: as far as the fog's end (or the sea, looking down), and faded by that fog as the far sea is, so the
  // horizon meets it with no band
  vec3 lowMistSky(vec3 col, vec3 d) {
    if (uLMist <= 0.0) return col;
    float R = uFogRange.y, len = d.y < -1e-4 ? min(R, max(cameraPosition.y - uSeaY, 0.0) / -d.y) : R;
    float m = lmistAmount(cameraPosition.y, cameraPosition.y + d.y * len, len);
    return mix(col, uLMistCol, m * (1.0 - 0.9 * smoothstep(uFogRange.x, uFogRange.y, len)));
  }`;
const SKY_GLSL = /* glsl */`
  uniform float uSkyLight, uMoonFill, uMoonCurve, uMoonMid;
  // the sunset glow: at dawn and dusk a warm fill from the low sun's side, wrapped soft round the forms (the sides that face
  // it glow, the tops a little; nothing black), its colour laid on what it lights (duskTint) — the golden hour's magic
  uniform float uDusk; uniform vec3 uDuskDir, uDuskCol;
  // the wet shoreline: the ground, rocks and objects darker just above the water (wet where the waves reach), fading up
  // over uWetLineH
  uniform float uWetLine, uWetLineH;
  vec3 wetLine(vec3 c, float y, float sea) { return uWetLine > 0.0 ? c * (1.0 - uWetLine * smoothstep(sea + uWetLineH, sea + 20.0, y)) : c; }
  float gDusk = 0.0;
  float duskAt(vec3 n) { float d = clamp(dot(n, uDuskDir) * 0.5 + 0.5, 0.0, 1.0); gDusk = uDusk * d * d; return gDusk; }
  vec3 duskTint(vec3 c) { return gDusk > 0.001 ? c * mix(vec3(1.0), uDuskCol * 1.3, clamp(gDusk * 1.6, 0.0, 0.75)) : c; }
  // the moon's fill: soft light from straight above whatever the moon's angle (the night sky's glow), the tops most,
  // shaped by an S curve over how much a surface faces up (0 bottom … 1 top) round uMoonMid, uMoonCurve its steepness
  float moonTop(vec3 n) {
    float t = clamp(n.y * 0.5 + 0.5, 0.0, 1.0), k = 0.5 + uMoonCurve * 12.0;
    float a = tanh((0.0 - uMoonMid) * k), b = tanh((1.0 - uMoonMid) * k);
    return clamp((tanh((t - uMoonMid) * k) - a) / max(b - a, 1e-4), 0.0, 1.0);
  }
  float skyLight(vec3 n) { float s = n.y >= 0.0 ? 0.78 + 0.22 * n.y : 0.78 + 0.36 * n.y; return mix(1.0, s, uSkyLight); }`;
const GROUND_AT_GLSL = /* glsl */`
  uniform sampler2D uHMap; uniform vec3 uHGrid;   // the island's heights: x, z of vertex 0, and the step
  float groundAt(vec2 p) {
    ivec2 sz = textureSize(uHMap, 0); vec2 g = clamp((p - uHGrid.xy) / uHGrid.z, vec2(0.0), vec2(sz - 1) - 0.001);
    ivec2 i = ivec2(floor(g)); vec2 f = g - vec2(i);
    float a = texelFetch(uHMap, i, 0).r, b = texelFetch(uHMap, i + ivec2(1, 0), 0).r, c = texelFetch(uHMap, i + ivec2(0, 1), 0).r, d = texelFetch(uHMap, i + ivec2(1, 1), 0).r;
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }`;
const uniforms = { uBright: { value: 1 }, ...enhU, ...rimU, ...skyU,
  uPal: { value: palTex }, uPage: { value: pageTex }, uHasPage: { value: 0 }, uLampChar: { value: 1 }, uLampSelf: { value: 1 }, uActorWet: { value: 0 }, uHeroSelf: { value: 0.4 }, uLampGloss: { value: 1 }, uPageHD: { value: pageHD.tex }, uHD: { value: (() => { try { return localStorage.getItem('lba2.texHD') === '0' ? 1 : 2; } catch { return 2; } })() },
  uAuthentic: { value: 1 }, uLight: { value: new THREE.Vector3(-0.45, 0.65, 0.6).normalize() },
  uHighlight: { value: -1 }, uClut: { value: null }, uHasClut: { value: 0 },
  uFogOn: { value: 0 }, uFog: { value: new THREE.Vector2(12000, 48000) }, uFogColor: { value: new THREE.Color() },
};
const vert = /* glsl */`
  attribute vec2 aUV; attribute vec3 aTex; attribute float aColor; attribute float aKind; attribute float aGroup;
  attribute float aFlags; attribute vec3 aEnvN; attribute float aRank; attribute float aOcc;   // aOcc: how shut in this corner of the model is (baked; 0 where not)
  uniform vec3 uLight; uniform float uRankCount;
  varying vec3 vViewPos; varying vec2 vUV; varying float vLit; varying vec3 vWorldPos; varying vec3 vWorldN; varying float vCap; varying float vOcc;
  flat varying vec3 vTex; flat varying float vColor; flat varying float vKind; flat varying float vGroup; flat varying float vFlags;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = mv.xyz; vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz; vWorldN = mat3(modelMatrix) * normal;
    vOcc = aOcc; vCap = length(normal) / 16384.0;   // the normal's stored length caps the light: carried on its own, so blending normals can't shrink it
    // LightList (LITLISTF.CPP): light vector of length 15360 . raw normal / 65536, clamped at 0;
    // the polygon fillers then use light >> 8. The normal's stored length caps how bright a face gets.
    vLit = max(floor(dot(normalMatrix * normal, uLight) * (15360.0 / 65536.0) + 0.5), 0.0) / 256.0;
    vUV = aUV; vTex = aTex; vColor = aColor; vKind = aKind; vGroup = aGroup; vFlags = aFlags;
    if ((int(aFlags + 0.5) & 2) != 0) {
      // BuildEnvMappedUv: u = (X + 0x4000) * scaleU >> 4 in 8.8, X = the raw normal turned into camera space
      float len = length(aEnvN);
      vec2 n = len > 0.0 ? normalize(normalMatrix * aEnvN).xy * len : vec2(0.0);
      vUV = (n + 16384.0) * aUV / 4096.0;
    }
    gl_Position = projectionMatrix * mv;
    // room actors: the engine's painter's order stands in for depth (later = nearer); a face
    // the engine skips (turned away) collapses to nothing
    if (uRankCount > 0.0) gl_Position = aRank < 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(gl_Position.xy, (1.0 - 2.0 * (aRank + 0.5) / uRankCount) * gl_Position.w, gl_Position.w);
  }`;
const frag = /* glsl */`
  precision highp float; precision highp int;
  uniform sampler2D uPal; uniform sampler2D uPage; uniform int uHasPage; uniform int uAuthentic; uniform sampler2D uPageHD; uniform int uHD; uniform float uBright;
  uniform float uActorWet;   // how wet the characters look, rain or not (Actors: Wetness); island objects keep 0
  uniform int uHeroLampA, uHeroLampB; uniform float uHeroSelf;   // Twinsen's lights (the ball, the flashlight) and how much of them he takes himself
  uniform float uLampChar;   // how much lamp light this model catches (Art: Lamps on characters, or on objects for island objects)
  uniform float uLampSelf;   // a lamp's light on its own fixture: what stands within a few hundred units of it, across (island objects)
  uniform vec3 uLight; uniform int uHighlight; uniform sampler2D uClut; uniform int uHasClut;
  uniform int uFogOn; uniform vec2 uFog; uniform vec3 uFogColor; uniform float uSunScale, uLampAdd; varying float vCap; varying float vOcc; uniform float uSelfAO;
  // screen-space ambient occlusion (Art: Ambient occlusion): how shut in this pixel is, from the frame's own depth; only
  // while the main view is drawn (uSSAOOn), so reflections and shadow passes don't read the screen's
  uniform sampler2D uSSAO; uniform int uSSAOOn; uniform float uSSAOK, uSSAOFit; uniform vec2 uSSAOScreen;   // (its picture reaches past the screen: uSSAOFit, the screen's part of it)
  float ssaoAt() { if (uSSAOOn == 0) return 1.0; return mix(1.0, texture(uSSAO, 0.5 + (gl_FragCoord.xy / uSSAOScreen - 0.5) * uSSAOFit).r, uSSAOK); }

  uniform float uRim, uRimPow, uRankCount, uShade; uniform vec3 uRimCol, uShadeCol;
  uniform float uGloss, uGlossExp, uGlossK, uGlass; uniform int uGlassMode; float gSunSh = 1.0;   // gloss; how much of the sun reaches this pixel
  // island lamps: pools of light around the lamps near the view, as strong as the time of day makes them
  uniform int uIsleLampN; uniform vec4 uIsleLamp[48]; uniform float uIsleLampPow; uniform vec3 uLampCol; uniform vec3 uIsleLampCol[48]; uniform float uIsleLampK[48];
  vec3 gLampCol = vec3(0.0); float gLampW = 0.0;   // the lamps' light on this pixel: colour-weighted, and its sum
  // the four lamps nearest the view cast shadows: each has a 1024² tile of a shadow map, looking down from the lamp,
  // holding the distance to the nearest thing (packed in four bytes)
  uniform sampler2D uLampShadowMap; uniform mat4 uLampShadowMat[4]; uniform int uLampShadowN; uniform float uLampShadowFar;
  float lampShadowAt(int i, vec3 P, float nl) {
    vec4 c = uLampShadowMat[i] * vec4(P, 1.0); if (c.w <= 0.0) return 1.0;
    vec2 p = c.xy / c.w * 0.5 + 0.5;
    if (p.x <= 0.0 || p.x >= 1.0 || p.y <= 0.0 || p.y >= 1.0) return 1.0;
    vec2 base = vec2(float(i - (i / 2) * 2), float(i / 2)) * 0.5;
    float d = (length(P - uIsleLamp[i].xyz) - 40.0 - 140.0 * (1.0 - nl)) / uIsleLamp[i].w, lit = 0.0;   // its own reach is its shadow's range
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
      lit += d <= dot(texture(uLampShadowMap, base + clamp(p + vec2(x, y) / 1024.0, 0.001, 0.999) * 0.5), vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)) ? 1.0 : 0.0;
    return lit / 9.0;
  }
  uniform int uSpotLamp; uniform vec3 uSpotDir; uniform float uSpotCos;   // the light uSpotLamp shines in a cone (-1: none)
  uniform vec4 uIsleLampDir[48];   // a ray light: the way it shines (xyz) and its cone's cos (w); w < -1.5: all round
  float lampCone(int i, vec3 toLamp) { float w = uIsleLampDir[i].w; return w > -1.5 ? smoothstep(w, mix(w, 1.0, 0.35), dot(-toLamp, uIsleLampDir[i].xyz)) : 1.0; }
  float isleLamps(vec3 P, vec3 n) {
    if (uIsleLampN == 0) return 0.0;
    float sum = 0.0;
    for (int i = 0; i < 48; i++) {
      if (i >= uIsleLampN) break;
      vec3 d = uIsleLamp[i].xyz - P; float dist = length(d), f = 1.0 - dist / uIsleLamp[i].w;
      if (f <= 0.0) continue;
      // characters and objects: a lamp high overhead strikes their upright sides at a glance, so the light wraps round
      // (half Lambert) and what their own shadow hides keeps some of it (the light bounced up from the lit ground)
      float nlL = dot(n, d / max(dist, 1.0)), g = f * f * (0.3 + 0.7 * clamp(nlL * 0.5 + 0.5, 0.0, 1.0));
      if (i == uHeroLampA || i == uHeroLampB) {   // Twinsen's own light on himself (what stands right by it): no wrap, so it shapes him, and dimmer
        float near = 1.0 - smoothstep(300.0, 900.0, dist);
        g = f * f * mix(0.3 + 0.7 * clamp(nlL * 0.5 + 0.5, 0.0, 1.0), max(nlL, 0.0), near) * mix(1.0, uHeroSelf, near);
      }
      if (i == uSpotLamp) g *= smoothstep(uSpotCos, uSpotCos + 0.09, dot(-d / max(dist, 1.0), uSpotDir));
      if (uIsleLampDir[i].w > -1.5) g *= smoothstep(uIsleLampDir[i].w, mix(uIsleLampDir[i].w, 1.0, 0.35), dot(-d / max(dist, 1.0), uIsleLampDir[i].xyz));   // a ray: only in its cone, soft at the rim
      if (i < uLampShadowN && g > 0.003) g *= mix(0.35, 1.0, lampShadowAt(i, P, max(nlL, 0.0)));
      g *= mix(uLampSelf, 1.0, smoothstep(250.0, 900.0, length(d.xz)));   // its own post and head: Lamp self light
      g *= uIsleLampK[i]; sum += g; gLampCol += uIsleLampCol[i] * g;   // each light's own intensity and colour
    }
    gLampW = sum;
    return sum * uIsleLampPow;
  }
  // the lights' own colours on what they light (their brightness comes through the shading lines)
  vec3 lampTint(vec3 c) {
    if (gLampW < 0.001) return c;
    vec3 k = gLampCol / gLampW;
    return c * mix(vec3(1.0), k / max(max(k.r, max(k.g, k.b)), 0.01) * 1.25, clamp(gLampW * uIsleLampPow * 1.4, 0.0, 0.85));
  }

  varying vec3 vViewPos; varying vec2 vUV; varying float vLit;
  flat varying vec3 vTex; flat varying float vColor; flat varying float vKind; flat varying float vGroup; flat varying float vFlags;
  out vec4 fragColor;
  // enhanced lighting: the sun per pixel, with shadows, still through the palette's shading lines
  uniform int uEnh, uShadowOn, uDither; uniform vec3 uSunW; uniform sampler2D uShadowMap; uniform mat4 uShadowMatrix;
  uniform float uShadowTexel, uShadowBias, uAmbient, uBaked, uDitherPx, uShadowNormal;
  varying vec3 vWorldPos; varying vec3 vWorldN;
  float bayer4() {
    ivec2 q = ivec2(mod(floor(gl_FragCoord.xy / uDitherPx), 4.0));
    float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
    return (m[q.x + q.y * 4] + 0.5) / 16.0;
  }
  uniform int uDitherPat;   // 0: a 4×4 grid; 1: the game's scanline carry
  // the threshold for cutting a shading value L to a whole step
  float ditherT(float L) {
    if (uDitherPat != 1) return bayer4();
    vec2 q = floor(gl_FragCoord.xy / uDitherPx);
    return fract(fract(L) * q.x + fract(q.y * 0.61803 + floor(q.y * 0.5) * 0.25));   // the fraction carried along the row, each row begun elsewhere
  }
  uniform float uShadowFade, uShadowFadeA;   // how much of the shadows' reach they spend thinning away (0: a hard edge): the objects' and ground's, the actors'
  float sunShadow(vec3 wp, float nl) {
    if (uShadowOn == 0) return 1.0;
    vec4 c = uShadowMatrix * vec4(wp, 1.0); vec3 p = c.xyz / c.w * 0.5 + 0.5;
    if (p.x <= 0.0 || p.x >= 1.0 || p.y <= 0.0 || p.y >= 1.0 || p.z >= 1.0) return 1.0;
    float bias = uShadowBias * (1.0 + 4.0 * (1.0 - nl)), occO = 0.0, occA = 0.0;   // how much is shadowed, by objects and ground / by actors (the map's fourth byte)
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec4 s = texture(uShadowMap, p.xy + vec2(x, y) * uShadowTexel); if (p.z - bias > dot(s.rgb, vec3(1.0, 1.0 / 255.0, 1.0 / 65025.0))) { if (s.a > 0.5) occA += 1.0; else occO += 1.0; } }
    occO /= 9.0; occA /= 9.0;
    float r = length(p.xy - 0.5) * 2.0;   // 0 where the view looks, 1 at the edge of the shadows' reach: they thin away, round
    float kO = uShadowFade > 0.0 ? smoothstep(1.0 - uShadowFade, 1.0, r) : 0.0, kA = uShadowFadeA > 0.0 ? smoothstep(1.0 - uShadowFadeA, 1.0, r) : 0.0;
    return 1.0 - occO * (1.0 - kO) - occA * (1.0 - kA);
  }
  // a shading line 0–15 (as the engine's light >> 8), cut to a whole line by an ordered dither or by rounding
  int ditherLine(float L) { return int(floor(clamp(L, 0.0, 15.0) + (uDither == 1 ? ditherT(clamp(L, 0.0, 15.0)) : 0.5))); }

  float gLamp = 0.0; uniform sampler2D uPalLamp; uniform int uLampDither;   // how lamp-lit this pixel is: that share of pixels, dithered, take the lamp-lit palette (or, not dithered, that much of it blended in)
  vec3 pal(int i) { vec3 p0 = texelFetch(uPal, ivec2(i & 255, 0), 0).rgb; if (gLamp <= 0.0) return p0; vec3 p1 = texelFetch(uPalLamp, ivec2(i & 255, 0), 0).rgb; return uLampDither == 1 ? (gLamp > bayer4() ? p1 : p0) : mix(p0, p1, gLamp); }

  // sky & mist (a time-of-day preset): the sky's colour toward a direction, and distant things faded into it,
  // dithered back to the nearest of the 256 colours so the picture stays in the palette
  uniform int uAtmo; uniform sampler2D uQuant; uniform vec3 uZenith, uHorizon, uSunCol; uniform vec2 uFogRange; uniform float uMist, uSeaY, uSunDisc, uRain, uWet, uRainTime, uRainFx, uWetDark, uWetShine, uPuddles, uBumps;
  vec3 skyColour(vec3 d) {
    vec3 c = mix(uHorizon, uZenith, pow(clamp(d.y, 0.0, 1.0), 0.5));
    c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * 0.8, uRainFx * 0.55);   // rain: a greyer, darker sky
    float s = max(dot(d, normalize(uSunW)), 0.0);
    return c + uSunDisc * (1.0 - uRainFx) * (uSunCol * (pow(s, 14.0) * 0.22 + pow(s, 160.0) * 0.5) + (s > 0.9995 ? vec3(0.55) : vec3(0.0)));
  }
  int nearestPal(vec3 c) { ivec3 q = ivec3(clamp(c, 0.0, 1.0) * 31.0 + 0.5); return int(texelFetch(uQuant, ivec2(q.r + 32 * q.b, q.g), 0).r * 255.0 + 0.5); }
  vec3 toPalette(vec3 c) { return pal(nearestPal(c + (bayer4() - 0.5) / 10.0)); }
  ${LMIST_GLSL}
  vec3 atmosphere(vec3 col, vec3 wp, float dist) {
    if (uSeeLight == 1) return col;   // the light alone: no fog, no mist, not back to the palette
    col = lowMist(col, wp);
    if (uAtmo == 0) return col;
    vec3 d = normalize(wp - cameraPosition);
    float fog = smoothstep(uFogRange.x, uFogRange.y, dist) * 0.9;
    float mist = uMist * exp(-max(wp.y - uSeaY, 0.0) / 1600.0) * smoothstep(0.0, uFogRange.y * 0.6, dist);   // lies low, over the sea
    float k = clamp(fog + mist + uRainFx * 0.3 * smoothstep(0.0, uFogRange.y * 0.5, dist), 0.0, 0.93);
    if (k < 0.004) return col;   // near and clear: the colour as it is
    float snapK = smoothstep(0.004, 0.16, k);   // (into the palette gradually, through a dither: a hard switch at one distance drew a straight line across the sea)
    vec3 fogged = mix(col, skyColour(normalize(vec3(d.x, max(d.y, 0.0) * 0.25, d.z))), k);
    if (gLamp > 0.0 && gLamp > bayer4()) return fogged;   // a lamp-lit pixel keeps its warm colour through the mist
    gLamp = 0.0; return bayer4() < snapK ? toPalette(fogged) : fogged;   // the rest: back to the nearest palette colour
  }
  // wet objects (islands): noise for rain drips, and lamps as highlights
  int gAlbIdx = 0;   // the colour a pixel is (uPalOrig, the island's colours as drawn: with the light mist's code)
  float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // lamps on a glossy character: each lamp's own highlight (as tight as the sun's, Gloss size) and a broad sheen where the
  // form turns toward it, in the lamp's colour, fading with its reach (Lamps tab: Lamp gloss)
  uniform float uLampGloss;
  vec3 lampGloss(vec3 P, vec3 n, vec3 V) {
    vec3 s = vec3(0.0);
    for (int i = 0; i < 48; i++) {
      if (i >= uIsleLampN) break;
      vec3 d = uIsleLamp[i].xyz - P; float dist = length(d), f = 1.0 - dist / uIsleLamp[i].w;
      if (f <= 0.0) continue;
      vec3 L = d / dist, H = normalize(L - V); float nh = max(dot(n, H), 0.0);
      float k = pow(nh, uGlossExp) * uGlossK + pow(nh, 6.0) * 0.22;
      if (i == uHeroLampA || i == uHeroLampB) {   // his own light on himself: only a small highlight, no broad sheen washing him flat
        float near = 1.0 - smoothstep(300.0, 900.0, dist);
        k = mix(k, pow(nh, uGlossExp) * uGlossK * uHeroSelf, near);
      }
      k *= lampCone(i, L);   // a ray: only in its cone
      if (i < uLampShadowN && k > 0.0001) k *= lampShadowAt(i, P, max(dot(n, L), 0.0));   // and not through what blocks it
      s += uIsleLampCol[i] * uIsleLampK[i] * f * f * k * smoothstep(-0.1, 0.25, dot(n, L));
    }
    return s * uIsleLampPow * uLampChar * 2.0;
  }
  vec3 lampSpec(vec3 P, vec3 R) {
    vec3 s = vec3(0.0);
    for (int i = 0; i < 48; i++) {
      if (i >= uIsleLampN) break;
      vec3 d = uIsleLamp[i].xyz - P; float dist = length(d);
      s += uIsleLampCol[i] * uIsleLampK[i] * pow(max(dot(R, d / dist), 0.0), 40.0) / (1.0 + dist * dist / 1.6e7) * max(lampCone(i, d / dist), 0.08);
    }
    return s * uIsleLampPow * 1.2;
  }

  int clut(int line, int c) { return int(texelFetch(uClut, ivec2(c & 255, clamp(line, 0, 15)), 0).r * 255.0 + 0.5); }
  // the game's own shading over ours, measured against ours (art direction), so nothing comes twice: it darkens only by
  // as much as it is darker than our light already is (and little where our sun reaches: no second shadow of a building
  // beside ours); its highlights lift toward white, with no colour of its own, only where they outshine our light.
  // gO, gE: the game's light and ours here, each against flat ground (a face) in full light; gSV: how much our sun reaches
  uniform float uOrigDark, uOrigLight;
  float gO = -1.0, gE = 1.0, gSV = 0.0, gLampRel = 0.0, gLit = -1.0;   // gLit: how lit this pixel is (0…1), for the light alone   // gLampRel: our lamps' light here, on the same footing
  vec3 origBlend(vec3 c, float o, float e, float sv) {
    if (gLamp > 0.0 && gLamp > bayer4()) return c;   // a pixel our lamps light is ours alone (and keeps its lamp-lit colour)
    float d = clamp(1.0 - o / max(e, 0.05), 0.0, 1.0) * (1.0 - 0.75 * sv) * (1.0 - clamp(3.0 * gLampRel, 0.0, 1.0)) * uOrigDark;   // our sun and lamps win
    float l = clamp(o - max(e + 3.0 * gLampRel, 1.0), 0.0, 1.0) * uOrigLight;   // where our lamps already shine, no second light
    if (d + l < 0.004) return c;
    c *= 1.0 - 0.85 * d;
    c = 1.0 - (1.0 - c) * (1.0 - 0.6 * l);
    return uAtmo == 1 && gLampRel < 0.01 ? toPalette(c) : c;   // (not snapped to the palette where a lamp lights it: its smooth fall-off came out in rings)
  }
  ${SKY_GLSL}
  ${GROUND_AT_GLSL}
  uniform float uShape, uCGrad, uCGradH, uTopShine; uniform int uHOn;
  // contact gradient: darker toward where an object (or a character) meets the ground
  float contactGrad(vec3 P) {
    if (uHOn == 0 || uCGrad <= 0.0 || uRankCount > 0.0) return 1.0;
    float t = 1.0 - smoothstep(0.0, uCGradH, max(P.y - groundAt(P.xz), 0.0));
    return 1.0 - uCGrad * 0.7 * t * t;
  }
  // the game's own light as the shape where ours has no direction (overcast, rain, night): a relief over our ambient,
  // the stronger the less of our light comes from the sun
  float gameShape(float cap) {
    if (uShape <= 0.0) return 1.0;
    float full = max(uAmbient + (1.0 - uAmbient) * uSunScale, 0.02), dir = (1.0 - uAmbient) * uSunScale / full;
    float g = clamp(vLit / (15.0 * max(cap, 0.05)), 0.0, 1.0);
    return mix(1.0, 0.5 + 0.75 * g, uShape * (1.0 - dir));
  }
  uniform float uSeeThrough;   // a glowing part's own surface, partly seen through (0: solid)
  uniform float uGlassHL;   // glass: how much its highlights stay, however see-through (Make it: highlights)
  void main() {
    float doorB = uSeeThrough > 0.0 ? bayer4() : 1.0;
    if (doorB < uSeeThrough && !(uGlass > 0.0 && uGlassHL > 0.0)) discard;
    int kind = int(vKind + 0.5), base = int(vColor + 0.5);
    gAlbIdx = kind == 1 ? min(base + 8, base | 15) : base;
    int shade = int(floor(vLit));                       // colour + (light >> 8): AFF_OBJ.CPP and the gouraud fillers
    float sm = fract(vLit);
    if (uEnh == 1 && (kind == 1 || kind == 4 || kind == 5)) {
      // the stored normal's length still caps how bright the face gets, as in the game
      float len = length(vWorldN), cap = clamp(vCap, 0.0, 1.0), nl = len > 0.001 ? max(dot(vWorldN / len, uSunW), 0.0) : 0.0;
      float ssA = ssaoAt(), selfAO = (1.0 - uSelfAO * clamp(vOcc, 0.0, 1.0)) * ssA;   // (and the screen's ambient occlusion with it)   // its own creases (baked per model: Art, Self shade): the sky's light most, the sun's and lamps' a little
      float lampI = isleLamps(vWorldPos, len > 0.001 ? vWorldN / len : vec3(0.0, 1.0, 0.0)) * (0.55 + 0.45 * selfAO); gLamp = clamp(lampI * 2.6, 0.0, 0.95);
      float sh = sunShadow(vWorldPos + (len > 0.001 ? vWorldN / len : vec3(0.0)) * uShadowNormal, nl), occ = contactGrad(vWorldPos);
      float sun = uAmbient * skyLight(len > 0.001 ? vWorldN / len : vec3(0.0, 1.0, 0.0)) * occ * selfAO * gameShape(cap) + (1.0 - uAmbient) * nl * sh * uSunScale * (0.25 + 0.75 * occ) * (0.7 + 0.3 * selfAO)
        + uMoonFill * moonTop(len > 0.001 ? vWorldN / len : vec3(0.0, 1.0, 0.0)) * occ * (0.6 + 0.4 * selfAO)   // the moon's fill
        + duskAt(len > 0.001 ? vWorldN / len : vec3(0.0, 1.0, 0.0)) * occ * (0.6 + 0.4 * selfAO);   // the sunset glow
      float capL = max(cap, 0.8) * uLampChar;   // the game's per-model brightness cap is for its own light, not the lamps'
      shade = ditherLine(15.0 * (cap * (sun + uLampAdd) + capL * lampI)); sm = 0.0; gLit = clamp(cap * (sun + uLampAdd) + capL * lampI, 0.0, 1.0);
      float full = max(uAmbient + (1.0 - uAmbient) * uSunScale, 0.02), amb = uAmbient / full;   // a face turned full to the light, ours
      gE = cap * sun / full; gO = cap * (amb + (1.0 - amb) * vLit / 15.0); gSV = nl * sh; gLampRel = (uLampAdd + lampI) / full; gSunSh = sh * uSunScale;
    }
    vec3 c; float a = 1.0;
    if (kind == 0) c = pal(base);
    else if (kind == 2) { c = pal(base); a = 0.55; }   // transparent / trame faces are drawn unlit
    else if (kind == 5 && uHasClut == 1) {               // gouraud/dither "table": through the shading table
      c = uAuthentic == 1 ? pal(clut(shade, base)) : mix(pal(clut(shade, base)), pal(clut(shade + 1, base)), sm);
    } else if (kind == 1 || kind == 5) {
      int i = min(base + shade, base | 15), j = i + 1;   // stay in the colour's own 16-colour ramp (strong light would spill into the next one)
      if ((j >> 4) != (i >> 4)) j = i;                  // smooth mode blends within the colour ramp only
      c = uAuthentic == 1 ? pal(i) : mix(pal(i), pal(j), sm);
    } else {
      if (uHasPage == 1) {
        ivec2 t = ivec2(floor(vUV));
        int off = int(vTex.x + 0.5), mu = int(vTex.y + 0.5), mvv = int(vTex.z + 0.5);
        int lin = (off + (((t.y & mvv) << 8) | (t.x & mu))) & 65535;   // PtrMap[(v<<8|u) & RepMask]
        int idx;
        if (uHD > 1) {   // the finer page: the quarter of this texel the point falls in
          ivec2 sub = clamp(ivec2(floor(vUV * float(uHD))) - t * uHD, ivec2(0), ivec2(uHD - 1));
          idx = int(texelFetch(uPageHD, ivec2((lin & 255) * uHD + sub.x, (lin >> 8) * uHD + sub.y), 0).r * 255.0 + 0.5);
        } else idx = int(texelFetch(uPage, ivec2(lin & 255, lin >> 8), 0).r * 255.0 + 0.5);
        gAlbIdx = idx;
        if (idx == 0 && (int(vFlags + 0.5) & 1) != 0) discard;   // "inc" types: chroma key on texel 0
        c = pal(idx);
      } else {
        ivec2 t = ivec2(floor(vUV / 8.0));
        c = ((t.x + t.y) & 1) == 0 ? vec3(0.75, 0.3, 0.7) : vec3(0.35, 0.12, 0.33);
      }
      if (kind == 4) {
        if (uHasClut == 1 && uHasPage == 1) {             // island objects: the island's shading table, as the game does
          ivec2 t = ivec2(floor(vUV));
          int off = int(vTex.x + 0.5), mu = int(vTex.y + 0.5), mvv = int(vTex.z + 0.5);
          int lin = (off + (((t.y & mvv) << 8) | (t.x & mu))) & 65535;
          int idx = uHD > 1 ? int(texelFetch(uPageHD, ivec2((lin & 255) * uHD, (lin >> 8) * uHD) + clamp(ivec2(floor(vUV * float(uHD))) - t * uHD, ivec2(0), ivec2(uHD - 1)), 0).r * 255.0 + 0.5)
                            : int(texelFetch(uPage, ivec2(lin & 255, lin >> 8), 0).r * 255.0 + 0.5);
          c = uAuthentic == 1 ? pal(clut(shade, idx)) : mix(pal(clut(shade, idx)), pal(clut(shade + 1, idx)), sm);
        } else c *= 0.4 + 0.6 * (uAuthentic == 1 ? float(shade) : vLit) / 12.0;   // shading tables leave line 12 unchanged
      }
    }
    if (uHighlight >= 0 && int(vGroup + 0.5) == uHighlight) c = mix(c, vec3(1.0, 0.78, 0.25), 0.45);
    if (uFogOn == 1) c = mix(c, uFogColor, clamp(floor(15.0 * (-vViewPos.z - uFog.x) / max(uFog.y - uFog.x, 1.0)), 0.0, 15.0) / 15.0);
    if (uSeeLight == 1) { bool litK = kind == 1 || kind == 4 || kind == 5; c = seeCol(litK ? (gLit >= 0.0 ? gLit : vLit / 15.0) : 0.85, gLampRel); }   // the light alone
    c = wetLine(duskTint(lampTint(c)), vWorldPos.y, uSeaY);
    if (uEnh == 1 && gO >= 0.0) c = origBlend(c, gO, gE, gSV);
    // character shade (art direction): the side turned from the light takes a colour and depth of its own
    if (uShade > 0.0 && length(vWorldN) > 0.001) {
      float tl = dot(normalize(vWorldN), normalize(uSunW));
      // mostly a colour (the shade colour at its own brightness, so the side turns cool rather than black), a little darker;
      // as strong as the sun is (none at night), and none where a lamp lights that side
      float k = (1.0 - smoothstep(-0.25, 0.3, tl)) * uShade * clamp(uSunScale, 0.0, 1.0) * (1.0 - clamp(gLampRel * 1.5, 0.0, 1.0));
      vec3 tint = uShadeCol / max(dot(uShadeCol, vec3(0.3, 0.59, 0.11)), 0.05);
      c = mix(c, c * mix(vec3(1.0), tint, 0.55) * 0.82, k);
    }
    // rim light (art direction): a soft edge of light around characters, so they stand out from what is behind them
    if (uRim > 0.0 && length(vWorldN) > 0.001) {
      vec3 n = normalize(vWorldN), V = uRankCount > 0.0 ? normalize(vec3(-1.0, -0.8, -1.0)) : normalize(vWorldPos - cameraPosition);   // rooms: the iso view
      c += uRimCol * pow(1.0 - clamp(dot(n, -V), 0.0, 1.0), uRimPow) * uRim;
    }
    // the sheen, once for every shiny look (gloss, wet, top sheen): the sun's highlight, the sky mirrored, the lamps glinting.
    // The sky and the lamps are worked out once and each is taken as strong as the strongest look asks (not added up)
    float wetA = max(uWet, uActorWet);   // the rain's wetness, or the characters' own (Actors: Wetness)
    if ((uGloss > 0.0 || wetA > 0.0 || (uTopShine > 0.0 && uEnh == 1)) && kind != 2 && length(vWorldN) > 0.001) {
      vec3 n = normalize(vWorldN), V = uRankCount > 0.0 ? normalize(vec3(-1.0, -0.8, -1.0)) : normalize(vWorldPos - cameraPosition);
      vec3 R = reflect(V, n); float up = clamp(n.y, 0.0, 1.0), fres = 0.04 + 0.96 * pow(1.0 - max(dot(-V, n), 0.0), 5.0);
      float shine = smoothstep(0.06, 0.5, dot(texelFetch(uPalOrig, ivec2(gAlbIdx & 255, 0), 0).rgb, vec3(0.3, 0.59, 0.11)));   // dark colours soak it up
      if (wetA > 0.0) {   // wet: darker first (and drips running down while it rains)
        float drip = (1.0 - up) * smoothstep(0.55, 0.9, vnoise(vec2((vWorldPos.x + vWorldPos.z) / 36.0, vWorldPos.y / 700.0 + uRainTime * 1.4 * uRain)));
        c *= 1.0 - (0.2 + 0.22 * drip) * 2.0 * uWetDark * wetA;
      }
      float soak = 0.45 + 0.55 * smoothstep(0.02, 0.3, dot(c, vec3(0.3, 0.59, 0.11)));
      float skyK = max(max(0.16 * up * up * uGloss * soak, fres * (0.3 + 0.5 * up) * 2.0 * uWetShine * wetA * shine), uEnh == 1 ? fres * smoothstep(0.05, 0.6, n.y) * 1.6 * uTopShine * shine : 0.0);
      float lampK = max(0.5 * uGloss * soak, (0.45 + 0.55 * up) * wetA * shine);
      vec3 sky = skyK > 0.0 ? (uAtmo == 1 ? skyColour(normalize(vec3(R.x, max(R.y, 0.03), R.z))) : vec3(0.36, 0.4, 0.48)) : vec3(0.0);
      vec3 add = sky * skyK + (lampK > 0.0 ? lampSpec(vWorldPos, R) * lampK : vec3(0.0));
      if (uGloss > 0.0) {   // the sun's (or moon's) highlight, broad like a balloon's or tight, gone in shadow
        vec3 H = normalize(normalize(uSunW) - V); float nl = dot(n, normalize(uSunW));
        add += (uAtmo == 1 ? uSunCol : vec3(1.0, 0.96, 0.88)) * pow(max(dot(n, H), 0.0), uGlossExp) * uGlossK * smoothstep(-0.05, 0.2, nl) * gSunSh * uGloss * soak;
        if (uLampGloss > 0.0 && uIsleLampN > 0) add += lampGloss(vWorldPos, n, V) * uLampGloss * uGloss * soak;   // and the lamps'
      }
      c += add;
    }
    // glass (a look): darker behind, the sky mirrored by its angle (most at a glancing look), the sun's glint, the lamps
    if (uGlass > 0.0 && length(vWorldN) > 0.001) {
      vec3 n = normalize(vWorldN), V = uRankCount > 0.0 ? normalize(vec3(-1.0, -0.8, -1.0)) : normalize(vWorldPos - cameraPosition);
      if (dot(n, V) > 0.0) n = -n;   // seen from inside: the other side mirrors too
      vec3 R = reflect(V, n);
      float fres = 0.38 + 0.62 * pow(1.0 - max(dot(-V, n), 0.0), 3.0);
      vec3 sky = uAtmo == 1 ? skyColour(normalize(vec3(R.x, abs(R.y) + 0.03, R.z))) : mix(vec3(0.3, 0.34, 0.42), vec3(0.74, 0.84, 1.0), clamp(R.y * 0.5 + 0.5, 0.0, 1.0));
      vec3 sunC = uAtmo == 1 ? uSunCol : vec3(1.0, 0.96, 0.88);
      float glint = pow(max(dot(R, normalize(uSunW)), 0.0), 160.0) * 4.0 * gSunSh;
      float studio = pow(max(dot(R, normalize(vec3(0.35, 0.85, 0.4))), 0.0), 10.0) * 0.55 + pow(max(dot(R, normalize(vec3(-0.5, 0.6, -0.2))), 0.0), 24.0) * 0.25;   // the soft highlights of a pre-rendered window
      vec3 hl = sunC * glint + lampSpec(vWorldPos, R) * 2.0 + vec3(studio), rf = clamp(sky * 1.15, 0.0, 1.0);   // the highlights; what it mirrors
      float k = clamp(fres, 0.0, 1.0) * uGlass;
      if (uGlassMode == 1) {          // overlay: the model's own colours and texture kept, lit and darkened by what it mirrors
        vec3 o = mix(2.0 * c * rf, 1.0 - 2.0 * (1.0 - c) * (1.0 - rf), step(0.5, c));
        c = mix(c, o, clamp(k * 1.6, 0.0, 1.0)) + hl * uGlass;
      } else if (uGlassMode == 2) {   // soft light: the same, gentler
        vec3 o = (1.0 - 2.0 * rf) * c * c + 2.0 * rf * c;
        c = mix(c, o, clamp(k * 1.6, 0.0, 1.0)) + hl * uGlass;
      } else if (uGlassMode == 3) {   // screen: only brightens, a sheen over the model
        c = 1.0 - (1.0 - c) * (1.0 - rf * k) + hl * uGlass;
      } else c = mix(c * (1.0 - 0.5 * uGlass), sky * 1.15, k) + hl * uGlass;   // mirror: the reflection over the model
      // see-through glass keeps its highlights: the sun's and lamps' glints and the bright mirrored edge stay, so it still
      // reads as glass however clear it is (the rest of it goes as the screen door says)
      if (doorB < uSeeThrough) { float keep = clamp(max(dot(hl, vec3(0.333)) * uGlass * 1.6, (k - 0.38 * uGlass) * 1.8), 0.0, 1.0) * uGlassHL; if (doorB < uSeeThrough * (1.0 - keep)) discard; }
    } else if (doorB < uSeeThrough) discard;
    c *= uBright;   // (art direction: objects', characters' brightness)
    fragColor = vec4(atmosphere(c, vWorldPos, -vViewPos.z), a);
  }`;
function makeMaterial(transparent) {
  // one-sided, as the engine draws models (TestVisible): thin parts made of two faces back to back no longer fight
  return new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, glslVersion: THREE.GLSL3,
    side: THREE.FrontSide, transparent, depthWrite: !transparent });
}
const matOpaque = makeMaterial(false), matTrans = makeMaterial(true);

// 0 solid colour, 1 lit colour, 2 transparent colour (unlit), 3 texture unlit, 4 texture lit,
// 5 lit colour through the shading table (gouraud/dither "table" types 6 and 7)
function polyKind(p) {
  if (p.rtype === 0) return 0;
  if (p.rtype === 2 || p.rtype === 3) return 2;
  if (p.rtype === 6 || p.rtype === 7) return 5;
  if (p.rtype <= 7) return 1;
  return [8, 12, 16, 20].includes(p.rtype) ? 3 : 4;
}
// Where a face's light comes from (AFF_OBJ.CPP): gouraud types light each corner from its
// point's normal; flat types use ListLights[Normale], which is a point normal below
// nb_points and a stored face normal above; the rest are unlit.
const GOURAUD_TYPES = new Set([4, 5, 6, 7, 10, 11, 14, 15, 18, 19, 22, 23]), FLAT_TYPES = new Set([1, 9, 13, 17, 21]);
function lightIndex(body, p, v) {
  const h = body.header;
  if (GOURAUD_TYPES.has(p.rtype)) return v < h.nb_normals ? v : -2;
  if (FLAT_TYPES.has(p.rtype)) return p.normal < h.nb_points ? (p.normal < h.nb_normals ? p.normal : -2)
    : (p.normal - h.nb_points < h.nb_normFaces ? p.normal : -2);
  return -1;
}
// raw (unnormalised) normal for a light index, from a pose's NR / NF arrays
function lightNormal(body, li, NR, NF, out) {
  const np = body.header.nb_points, src = li < np ? NR : NF, i = (li < np ? li : li - np) * 3;
  out[0] = src[i]; out[1] = src[i + 1]; out[2] = src[i + 2]; return out;
}

// Turn the parsed body into triangle geometry (quads split 0-1-2 / 0-2-3).
function buildGeometry(body, wantTransparent) {
  const pos = [], nor = [], uv = [], tex = [], col = [], kind = [], grp = [], flags = [], envN = [];
  const pidx = [], nsrc = [], polyOf = [];   // per vertex: source point and light index (-1 unlit, -2 computed face normal); per triangle: its face
  const W = body.world, NR = body.normalsRaw, NF = body.faceNormalsRaw, tmp = [0, 0, 0];
  for (let pi = 0; pi < body.polys.length; pi++) {
    const p = body.polys[pi];
    const k = polyKind(p);
    const chroma = p.rtype >= 12 && p.rtype <= 15 || p.rtype >= 20;
    const fl = (chroma ? 1 : 0) | (p.env && p.rtype >= 8 ? 2 : 0);
    if ((k === 2) !== wantTransparent) continue;
    const tris = p.quad ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]];
    const t = p.tex !== undefined ? (body.textures[p.tex] || { offset: 0, maskU: 255, maskV: 255 }) : { offset: 0, maskU: 0, maskV: 0 };
    // fallback only, for a face whose normal index is out of range: its own normal at full length
    const a = p.verts[0] * 3, b = p.verts[1] * 3, c = p.verts[2] * 3;
    const fn = new THREE.Vector3(W[b] - W[a], W[b + 1] - W[a + 1], W[b + 2] - W[a + 2])
      .cross(new THREE.Vector3(W[c] - W[a], W[c + 1] - W[a + 1], W[c + 2] - W[a + 2])).normalize().multiplyScalar(16384);
    for (const tri of tris) for (const vi of tri) {
      if (vi === tri[0]) polyOf.push(pi);
      const v = p.verts[vi], li = lightIndex(body, p, v);
      pos.push(W[v * 3], W[v * 3 + 1], W[v * 3 + 2]);
      if (li >= 0) nor.push(...lightNormal(body, li, NR, NF, tmp)); else if (li === -2) nor.push(fn.x, fn.y, fn.z); else nor.push(0, 0, 0);
      if (fl & 2) uv.push(p.scale & 0xff, p.scale >> 8);   // env: per-axis scale, UVs made in the shader
      else if (p.uv) uv.push(p.uv[vi * 2] / 256, p.uv[vi * 2 + 1] / 256); else uv.push(0, 0);
      tex.push(t.offset, t.maskU, t.maskV);
      col.push(p.color & 0xff); kind.push(k); grp.push(body.pointGroup[v]);
      flags.push(fl); envN.push(NR[v * 3], NR[v * 3 + 1], NR[v * 3 + 2]);
      pidx.push(v); nsrc.push(li);
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aTex', new THREE.Float32BufferAttribute(tex, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 1));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  g.setAttribute('aGroup', new THREE.Float32BufferAttribute(grp, 1));
  g.setAttribute('aFlags', new THREE.Float32BufferAttribute(flags, 1));
  g.setAttribute('aEnvN', new THREE.Float32BufferAttribute(envN, 3));
  g.userData = { pidx: Uint32Array.from(pidx), nsrc: Int32Array.from(nsrc), polyOf: Uint32Array.from(polyOf) };
  return g;
}

// Spheres and lines (AFF_OBJ.CPP Sphere / Line, POLYDISC.CPP Fill_Sphere) are flat and unlit, in
// the low byte of their colour. Sphere type 1 is see-through: it keeps the brightness under it.
// a lit ball's brightest step in its colour's ramp (0-15): the model's shaded faces of that colour say how far they reach
function ballTop(body, c) {
  c &= 255; if ((c & 15) >= 4) return c & 15;
  // a dark ball (the game draws it flat in its colour: eyes, buttons) stays dark, though faces of its colour (an elephant's
  // grey-purple skin, ramp start 208) reach high up the ramp: those eyes were lit up like the skin
  const pal = state.palette; if (pal && (0.2126 * pal[c * 3] + 0.7152 * pal[c * 3 + 1] + 0.0722 * pal[c * 3 + 2]) / 255 < 0.2) return c & 15;
  const NR = body.normalsRaw; let n = 0, sum = 0;
  for (const p of body.polys) {
    if ((p.color & 255) !== c || p.env || p.rtype < 4 || p.rtype > 7) continue;   // gouraud and dither faces
    for (const v of p.verts) if (v * 3 + 2 < NR.length) { sum += Math.hypot(NR[v * 3], NR[v * 3 + 1], NR[v * 3 + 2]); n++; }
  }
  return n ? Math.max(c & 15, Math.min(15, Math.round(sum / n / 16384 * 15))) : c & 15;
}
function buildExtras(body) {
  const W = body.world, np = body.header.nb_points, at = i => [W[i * 3], W[i * 3 + 1], W[i * 3 + 2]];
  const spheres = body.spheres.filter(q => q.p < np).map(q => ({ p: q.p, at: at(q.p), r: q.radius, color: q.color & 255, transp: q.type === 1, top: ballTop(body, q.color) }));
  const lines = body.lines.filter(l => l.p1 < np && l.p2 < np).map(l => ({ p1: l.p1, p2: l.p2, a: at(l.p1), b: at(l.p2), color: l.color & 255 }));
  return spheres.length || lines.length ? { spheres, lines } : null;
}
function palColor(i) {
  const p = state.palette; i &= 255;
  return new THREE.Color().setRGB(p[i * 3] / 255, p[i * 3 + 1] / 255, p[i * 3 + 2] / 255, THREE.SRGBColorSpace);
}

const layers = { mesh: null, wire: null, bones: null, box: null, extras: null };
function clearModel() {
  modelRoot.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  modelRoot.clear();
  for (const k in layers) layers[k] = null;
}

// a sphere as a ball lit like the model's faces: its colour's own shading ramp, brightest at the colour itself in full
// light; the radius is in the geometry (a scaled mesh would shrink its normals for the game's own light)
function litSphereGeo(r, c, t) {
  const sp = litSphereGeo.unit || (litSphereGeo.unit = new THREE.SphereGeometry(1, 18, 14).toNonIndexed().attributes.position.array), N = sp.length / 3, top = Math.max(c & 15, t || 0, 2) / 15 * 16384;
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3);
  for (let i = 0; i < N * 3; i++) { pos[i] = sp[i] * r; nor[i] = sp[i] * top; }
  const g = new THREE.BufferGeometry(), z = k => new THREE.Float32BufferAttribute(new Float32Array(N * k), k);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aUV', z(2)); g.setAttribute('aTex', z(3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(new Float32Array(N).fill(c & 0xf0), 1)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(new Float32Array(N).fill(1), 1));
  g.setAttribute('aGroup', z(1)); g.setAttribute('aFlags', z(1)); g.setAttribute('aEnvN', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
function showBody(body, keepView) {
  clearModel();
  const meshGroup = new THREE.Group();
  const gOpaque = buildGeometry(body, false), gTrans = buildGeometry(body, true);
  if (gOpaque) meshGroup.add(new THREE.Mesh(gOpaque, matOpaque));
  if (gTrans) meshGroup.add(new THREE.Mesh(gTrans, matTrans));
  layers.mesh = meshGroup; modelRoot.add(meshGroup);

  // the wireframe shares the mesh geometry, so it follows the pose for free
  const wire = new THREE.Group();
  for (const g of [gOpaque, gTrans]) if (g) wire.add(new THREE.Mesh(g,
    new THREE.MeshBasicMaterial({ color: 0xffd98a, wireframe: true, transparent: true, opacity: 0.55 })));
  layers.wire = wire; modelRoot.add(wire);

  const extras = new THREE.Group();
  for (const [si, s] of body.spheres.entries()) {
    if (s.p >= body.header.nb_points) continue;
    const m = s.type === 1 ? new THREE.Mesh(new THREE.SphereGeometry(Math.max(1, s.radius), 16, 12), new THREE.MeshBasicMaterial({ color: palColor(s.color & 0xff), transparent: true, opacity: 0.5 }))
      : new THREE.Mesh(litSphereGeo(Math.max(1, s.radius), s.color & 0xff, ballTop(body, s.color)), matOpaque);   // a ball, lit
    m.userData.p = s.p; m.userData.sphereIndex = si; extras.add(m);
  }
  for (const [li, l] of body.lines.entries()) {
    if (l.p1 >= body.header.nb_points || l.p2 >= body.header.nb_points) continue;
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(6, 3));
    const ln = new THREE.Line(g, new THREE.LineBasicMaterial({ color: palColor(l.color & 0xff) }));
    ln.userData = { p1: l.p1, p2: l.p2, lineIndex: li }; extras.add(ln);
  }
  layers.extras = extras; modelRoot.add(extras);

  const bones = new THREE.Group();
  const segs = [];
  body.groups.forEach((g, gi) => { if (gi > 0 && g.parent < body.groups.length) segs.push(g.parent, gi); });
  if (segs.length) {
    const ln = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(segs.length * 3, 3)),
      new THREE.LineBasicMaterial({ color: 0x6fd3ff, depthTest: false }));
    ln.renderOrder = 10; ln.userData.segs = segs; bones.add(ln);
  }
  const span = Math.max(...[0, 1, 2].map(k => body.header.bbox[k * 2 + 1] - body.header.bbox[k * 2]), 100);
  body.groups.forEach((g, gi) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(span * 0.012, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x6fd3ff, depthTest: false }));
    m.renderOrder = 11; m.userData.group = gi; bones.add(m);
  });
  layers.bones = bones; modelRoot.add(bones);
  applyPose(player.anim && !modelEdit.on ? currentPose() : poseBody(body, null));

  const b = body.header.bbox;
  const box = new THREE.Box3Helper(new THREE.Box3(new THREE.Vector3(b[0], b[2], b[4]), new THREE.Vector3(b[1], b[3], b[5])), 0x7d8594);
  layers.box = box; modelRoot.add(box);

  applyToggles();
  if (!keepView) frameModel(body);
  document.getElementById('empty').style.display = 'none';
  document.getElementById('exportBtn').disabled = false;
}

function frameModel(body) {
  const b = body.header.bbox;
  let box = new THREE.Box3(new THREE.Vector3(b[0], b[2], b[4]), new THREE.Vector3(b[1], b[3], b[5]));
  if (box.isEmpty() || box.getSize(new THREE.Vector3()).length() < 1) box = new THREE.Box3().setFromObject(layers.mesh);
  else if (layers.mesh) { const mb = new THREE.Box3().setFromObject(layers.mesh); if (!mb.isEmpty()) box.union(mb); }   // (a wrong header: its points reach further)
  const c = box.getCenter(new THREE.Vector3()), r = Math.max(box.getSize(new THREE.Vector3()).length() * 0.5, 50);
  controls.target.copy(c);
  camera.position.copy(c).add(new THREE.Vector3(0.55, 0.35, 1).normalize().multiplyScalar(r * 2.8));
  camera.near = r / 100; camera.far = r * 200; camera.updateProjectionMatrix();
  grid.scale.setScalar(Math.max(r / 1500, 0.2)); grid.position.y = Math.min(b[2], 0);
  controls.update();
}

// Move every scene layer to a pose from poseBody
function applyPose(pose) {
  state.posed = pose;
  const { P, NR, NF, pivots } = pose, body = state.body, tmp = [0, 0, 0];
  if (layers.mesh) for (const m of layers.mesh.children) {
    const g = m.geometry, { pidx, nsrc } = g.userData;
    const pos = g.attributes.position.array, nor = g.attributes.normal.array, en = g.attributes.aEnvN.array;
    for (let i = 0; i < pidx.length; i++) {
      const v = pidx[i] * 3, o = i * 3;
      pos[o] = P[v]; pos[o + 1] = P[v + 1]; pos[o + 2] = P[v + 2];
      en[o] = NR[v]; en[o + 1] = NR[v + 1]; en[o + 2] = NR[v + 2];
    }
    for (let t = 0; t < pidx.length; t += 3) {
      const a = t * 3, ux = pos[a + 3] - pos[a], uy = pos[a + 4] - pos[a + 1], uz = pos[a + 5] - pos[a + 2];
      const vx = pos[a + 6] - pos[a], vy = pos[a + 7] - pos[a + 1], vz = pos[a + 8] - pos[a + 2];
      let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx; const l = (Math.hypot(fx, fy, fz) || 1) / 16384;
      fx /= l; fy /= l; fz /= l;
      for (let k = 0; k < 3; k++) {
        const o = (t + k) * 3, li = nsrc[t + k];
        if (li >= 0) { lightNormal(body, li, NR, NF, tmp); nor[o] = tmp[0]; nor[o + 1] = tmp[1]; nor[o + 2] = tmp[2]; }
        else if (li === -2) { nor[o] = fx; nor[o + 1] = fy; nor[o + 2] = fz; }
        else nor[o] = nor[o + 1] = nor[o + 2] = 0;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.aEnvN.needsUpdate = true;
    g.computeBoundingSphere();
  }
  if (layers.extras) for (const o of layers.extras.children) {
    if (o.userData.p !== undefined) { const v = o.userData.p * 3; o.position.set(P[v], P[v + 1], P[v + 2]); }
    else if (o.userData.p1 !== undefined) {
      const a = o.geometry.attributes.position, v1 = o.userData.p1 * 3, v2 = o.userData.p2 * 3;
      a.setXYZ(0, P[v1], P[v1 + 1], P[v1 + 2]); a.setXYZ(1, P[v2], P[v2 + 1], P[v2 + 2]); a.needsUpdate = true;
      o.geometry.computeBoundingSphere();
    }
  }
  if (layers.bones) for (const o of layers.bones.children) {
    if (o.userData.segs) {
      const a = o.geometry.attributes.position;
      o.userData.segs.forEach((g, k) => { const p = pivots[g] || [0, 0, 0]; a.setXYZ(k, p[0], p[1], p[2]); });
      a.needsUpdate = true; o.geometry.computeBoundingSphere();
    } else if (o.userData.group !== undefined) { const p = pivots[o.userData.group] || [0, 0, 0]; o.position.set(p[0], p[1], p[2]); }
  }
}

