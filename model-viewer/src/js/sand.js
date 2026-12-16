/* --- Sand (Enhanced): the island's ground whose footsteps sound like sand (sound 12, the beaches; or the sounds picked
   under Grass & sand) gets a fine grain, wind ripples and grains glinting in the sun; and where Twinsen and the
   others walk in Play, footprints: a trail map (a 1024² picture of 8192 units round him, moved along with him) that they
   are pressed into, read by the ground shader as a dent (its slope turns the light, so the prints catch the sun and the
   shade like the rest of the ground) and a little darker. The prints smooth over slowly (Fade). --- */
const sandCfg = { on: true, grain: 0.6, speck: 0.6, grainSize: 10, ripple: 0.5, ripSize: 1, ripPix: true, sparkle: 0.5, print: 1, fade: 180, sounds: {}, dirtOn: true, dirt: 0.8, pebbles: 0.6, clod: 55, dirtSounds: {} };
// dirt (Enhanced): the ground whose footsteps sound like dirt (4: Citadel's brown earth, its flat-coloured ground; or the sounds picked) gets clods, grit,
// pebbles, damp by the water and the same footprints as sand, all worked out in the ground shader: no textures, no meshes
const DIRT_SOUND = 4;
try { const j = JSON.parse(localStorage.getItem('lba2.sand') || 'null'); if (j && typeof j === 'object') for (const k of Object.keys(sandCfg)) if (typeof j[k] === typeof sandCfg[k] && j[k] !== null) sandCfg[k] = j[k]; } catch { }
const saveSand = () => { try { localStorage.setItem('lba2.sand', JSON.stringify(sandCfg)); } catch { } };
const trail = { N: 1024, span: 8192, data: null, tex: null, ox: 0, oz: 0, walk: new Map(), any: false, dirty: false, fadeAt: 0, upAt: 0, isle: null, used: 0, auto: 0 };
trail.data = new Uint8Array(trail.N * trail.N);
trail.tex = new THREE.DataTexture(trail.data, trail.N, trail.N, THREE.RedFormat, THREE.UnsignedByteType);
trail.tex.minFilter = trail.tex.magFilter = THREE.LinearFilter; trail.tex.needsUpdate = true;
const sandU = { uGHue: { value: 0 }, uGSat: { value: 1 }, uGHueVar: { value: 0 }, uSandSpeck: { value: 0.6 }, uSandRipPix: { value: 1 }, uSandGrainSize: { value: 10 }, uSandRipSize: { value: 1 }, uHiSound: { value: -1 }, uDirtSize: { value: 55 }, uDirtMask: { value: 0 }, uDirt: { value: 0.8 }, uDirtPeb: { value: 0.6 }, uSandOn: { value: 0 }, uSandMask: { value: 0 }, uSandGrain: { value: 0.6 }, uSandRipple: { value: 0.5 }, uSandSpark: { value: 0.5 }, uSandPrint: { value: 1 },
  uTrail: { value: trail.tex }, uTrailRect: { value: new THREE.Vector4(0, 0, trail.span, trail.span / trail.N) } };
const groundUniforms = {
  uPal: { value: isleTex.pal }, uGround: { value: isleTex.ground }, uClut: { value: isleTex.clut }, uSkySea: { value: isleTex.skysea },
  uHasClut: { value: 0 }, uHasSky: { value: 0 }, uAuthentic: uniforms.uAuthentic, uFogOn: { value: 0 },
  uFog: { value: new THREE.Vector2(12000, 48000) }, uNormalLine: { value: 12 }, uOverlay: { value: 0 }, ...enhU, ...skyU, ...seaU, ...sandU,
};
const groundVert = /* glsl */`
  attribute vec2 aUV; attribute float aLight; attribute vec4 aInfo; attribute vec3 aMark;
  varying vec2 vUV; varying float vLight; varying float vDist; flat varying vec4 vInfo; flat varying vec3 vMark; varying vec3 vWorldPos; varying vec3 vWorldN;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz; vWorldN = mat3(modelMatrix) * normal;
    vUV = aUV; vLight = aLight; vInfo = aInfo; vDist = -mv.z; vMark = aMark;
    gl_Position = projectionMatrix * mv;
  }`;
const groundFrag = /* glsl */`
  precision highp float; precision highp int;
  uniform sampler2D uPal, uGround, uClut, uSkySea; uniform int uHasClut, uHasSky, uAuthentic, uFogOn, uNormalLine, uOverlay; uniform vec2 uFog;
  varying vec2 vUV; varying float vLight; varying float vDist; flat varying vec4 vInfo; flat varying vec3 vMark;
  vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
  uniform float uSunScale;

  // contact shadows (art direction): the ground darkens softly where characters stand
  uniform int uContactN; uniform vec4 uContact[48]; uniform float uContactK;
  float contactShade(vec3 P) {
    float a = 1.0;
    for (int i = 0; i < 48; i++) {
      if (i >= uContactN) break;
      vec3 d = P - uContact[i].xyz; float r = uContact[i].w;
      a *= 1.0 - smoothstep(r * 1.7, r * 0.2, length(d.xz)) * smoothstep(r * 1.2, 0.0, abs(d.y)) * uContactK;
    }
    return a;
  }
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
    float d = (length(P - uIsleLamp[i].xyz) - 70.0 - 260.0 * (1.0 - nl)) / uIsleLamp[i].w, lit = 0.0;   // (a wider margin on the ground: no rings of self-shadow round the lamps)   // its own reach is its shadow's range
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
      float nlL = dot(n, d / max(dist, 1.0)), g = f * f * clamp(nlL * 0.75 + 0.25, 0.0, 1.0);
      if (i == uSpotLamp) g *= smoothstep(uSpotCos, uSpotCos + 0.09, dot(-d / max(dist, 1.0), uSpotDir));
      if (uIsleLampDir[i].w > -1.5) g *= smoothstep(uIsleLampDir[i].w, mix(uIsleLampDir[i].w, 1.0, 0.35), dot(-d / max(dist, 1.0), uIsleLampDir[i].xyz));
      if (i < uLampShadowN && g > 0.003) g *= lampShadowAt(i, P, max(nlL, 0.0));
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

  out vec4 fragColor;
  int block;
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
  // rain and wet ground
  uniform int uReflOn; uniform sampler2D uReflTex; uniform mat4 uReflMat; uniform float uReflH;
  float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // a ring spreading from a random point in each 260-wide cell, about once a second: the normal's tilt
  vec2 ripple(vec2 xz) {
    vec2 g = xz / 260.0, cell = floor(g), f = fract(g) - 0.5;
    float h = hash12(cell), t = fract(uRainTime * 1.1 + h);
    vec2 d = f - (vec2(hash12(cell + 7.1), hash12(cell + 3.3)) - 0.5) * 0.5;
    float r = length(d), ring = exp(-pow((r - t * 0.45) * 28.0, 2.0)) * (1.0 - t);
    return r > 0.001 ? d / r * ring : vec2(0.0);
  }
  // lamps seen in a wet surface: a long streak toward the viewer, plus a soft blob
  uniform float uIsleLampSrc[48];   // 1: a light with a source you see (a lamp), 0: a mood light (light with no lamp: nothing to mirror)
  uniform float uLampRefl;   // how strongly lamps show in wet ground (Art: Lamp reflections)
  uniform float uLampGround;   // how bright the lamps light the ground (Lamps tab)
  vec3 lampStreaks(vec3 P, vec3 R) {
    vec3 s = vec3(0.0);
    vec2 rh = R.xz / max(length(R.xz), 1e-4);
    for (int i = 0; i < 48; i++) {
      if (i >= uIsleLampN) break;
      vec3 d = uIsleLamp[i].xyz - P; float dist = length(d); vec3 L = d / dist;
      vec2 lh = L.xz / max(length(L.xz), 1e-4);
      // toned down (they read as torches of fire): a shorter streak, a softer blob, less of the lamp's own orange
      float k = pow(max(dot(rh, lh), 0.0), 260.0) * exp(-abs(R.y - L.y) * 2.8) + pow(max(dot(R, L), 0.0), 90.0) * 0.6;
      vec3 lc = uIsleLampCol[i]; lc = mix(vec3(dot(lc, vec3(0.3, 0.59, 0.11))), lc, 0.7);
      s += lc * uIsleLampK[i] * uIsleLampSrc[i] * k / (1.0 + dist * dist / 3.6e7) * max(lampCone(i, L), 0.08);
    }
    return s * uIsleLampPow * uLampRefl;
  }

  int tex8(sampler2D t, int x, int y) { return int(texelFetch(t, ivec2(x & 255, y & 255), 0).r * 255.0 + 0.5); }
  // shading table: 16 blocks (fog distance) of 16 lines (light), each line maps 256 colours
  vec3 shade(int line, int c) {
    line = clamp(line, 0, 15);
    if (uHasClut == 1) return pal(tex8(uClut, c, block * 16 + line));
    return pal(c) * (0.3 + 0.7 * float(line) / 14.0);
  }
  vec3 shadeL(float L, int c) {
    int l = int(floor(L));
    if (uAuthentic == 1) return shade(l, c);
    return mix(shade(l, c), shade(l + 1, c), fract(L));
  }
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
  // the ground darker around objects: a blurred picture of them from above
  uniform float uGroundAO, uRockAO; uniform int uOccOn, uRockOn; uniform sampler2D uOccMap; uniform vec4 uOccRect;   // (red: objects, green: rocks; one picture, one texture unit)
  // and right under them: a sharp picture of the objects round where you look, from above, blurred only a little (Under objects)
  uniform float uObjAO; uniform int uFineOn; uniform sampler2D uFineMap; uniform vec4 uFineRect;
  // screen-space ambient occlusion (Art: Ambient occlusion): how shut in this pixel is, from the frame's own depth; only
  // while the main view is drawn (uSSAOOn), so reflections and shadow passes don't read the screen's
  uniform sampler2D uSSAO; uniform int uSSAOOn; uniform float uSSAOK, uSSAOFit; uniform vec2 uSSAOScreen;   // (its picture reaches past the screen: uSSAOFit, the screen's part of it)
  float ssaoAt() { if (uSSAOOn == 0) return 1.0; return mix(1.0, texture(uSSAO, 0.5 + (gl_FragCoord.xy / uSSAOScreen - 0.5) * uSSAOFit).r, uSSAOK); }

  float groundOcc(vec3 P) {
    float a = 1.0;
    vec2 q = (P.xz - uOccRect.xy) / uOccRect.zw;
    if (uOccOn == 1 && uGroundAO > 0.0 && q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0) {
      a = 1.0 - uGroundAO * 0.85 * min(texture(uOccMap, q).r * (1.7 + 1.6 * max(uGroundAO - 1.0, 0.0)), 1.0);   // objects: pushed out past the edge, where it shows (further past 100%)
      if (uRockOn == 1 && uRockAO > 0.0) a *= 1.0 - min(uGroundAO * uRockAO * texture(uOccMap, q).g, 0.9);   // the foot of the rocks, the hollows
    }
    vec2 f = (P.xz - uFineRect.xy) / uFineRect.zw;
    if (uFineOn == 1 && uObjAO > 0.0 && f.x > 0.0 && f.y > 0.0 && f.x < 1.0 && f.y < 1.0) {
      vec2 e = min(f, 1.0 - f); float fade = smoothstep(0.0, 0.12, min(e.x, e.y));   // fading out toward the picture's edge
      a *= 1.0 - min(uObjAO * 0.75 * texture(uFineMap, f).r, 0.88) * fade;
    }
    return max(a, 0.06);
  }
  // the sea as the old games drew water: its own texture and palette, its own big pixels (64 units across), moving in
  // steps of an eighth of a second
  // the Magic Ball's shockwaves on the ground (x, z, age in s, strength): a ring racing out from where it bounced and
  // slowing, a smaller one behind it, as a raindrop's ripple in a puddle but far bigger; gShock: its tilt (x, z) and crest (y)
  uniform int uShockN; uniform vec4 uShock[4]; uniform float uSeaRefl, uSeaSun, uSeaScale, uSeaVary, uFoamPx, uGlintSize; uniform int uSunDither; uniform int uSeaSunMode; uniform sampler2D uGlint;
  vec3 gShock = vec3(0.0);
  void shockAt(vec2 xz) {
    gShock = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      if (i >= uShockN) break;
      vec2 d = xz - uShock[i].xy; float r = length(d), age = uShock[i].z, k = uShock[i].w;
      if (r < 1.0 || r > 2400.0) continue;
      float life = clamp(1.0 - age / 1.1, 0.0, 1.0); life *= life * k;
      float R1 = 1900.0 * age * (1.0 - 0.3 * age), R2 = R1 * 0.6, w1 = 48.0 + 70.0 * age, w2 = w1 * 0.8;
      float u1 = (r - R1) / w1, u2 = (r - R2) / w2, e1 = exp(-u1 * u1), e2 = exp(-u2 * u2) * 0.55 * step(0.08, age);
      gShock.xz += d / r * (u1 * e1 + u2 * e2) * life;   // a crest's slopes: out on its far side, in on its near one
      gShock.y += (e1 + e2) * life;
    }
  }
  uniform int uSeaFx, uShallowSmooth, uSurfDither; uniform vec3 uFoamCol, uSurfCol; uniform float uFoamTint, uSurfTint, uSeaTint, uSeaBright; uniform vec3 uSeaCol; uniform float uFoamDither, uFoamSoft, uShallowTint, uShallowLight, uShallowReach; uniform vec3 uShallowCol; uniform sampler2D uSeaMap; uniform vec3 uSeaGrid;
  uniform int uLagoonOn, uLagoonView; uniform float uLagoonD, uLagoonVis, uLagoonRim, uLagoonSurf, uLagoonTint, uLagoonGlow; uniform vec3 uLagoonCol;   // lagoons painted on the sea: how much, in the sea map's second channel
  float lagM(vec2 p) { ivec2 sz = textureSize(uSeaMap, 0); vec2 g0 = (p - uSeaGrid.xy) / uSeaGrid.z, g = clamp(g0, vec2(0.0), vec2(sz - 1) - 0.001); ivec2 i = ivec2(floor(g)); vec2 f = g - vec2(i);
    float edge = smoothstep(0.0, 6.0, min(min(g0.x, g0.y), min(float(sz.x - 1) - g0.x, float(sz.y - 1) - g0.y)));   // (fading out over the map's last cells, none past it: else its edge row ran on to the horizon)
    return edge * mix(mix(texelFetch(uSeaMap, i, 0).g, texelFetch(uSeaMap, i + ivec2(1, 0), 0).g, f.x), mix(texelFetch(uSeaMap, i + ivec2(0, 1), 0).g, texelFetch(uSeaMap, i + ivec2(1, 1), 0).g, f.x), f.y); }
  // the lagoon's water, as deep as its floor is (the floor's own sum: deeper as the paint fades, a rim, the shores): how
  // much of the sea shows (opaque past uLagoonVis), and how shallow (for its turquoise)
  float shoreDist(vec2 p);
  float gLagA = 1.0, gLagShallow = 0.0, gLagW = 0.0, gLagShore = 1e9, gRainRing = 0.0;   // gRainRing: a rain ring drawn here (the lagoon's top shows it whole)
  void lagoonTop(vec2 p, float lm) {
    float s = smoothstep(0.02, 0.85, lm), dep = mix(max(max(uLagoonD * 3.0, uLagoonVis * 1.3), 1800.0), uLagoonD * 0.78, s); gLagW = s;   // (the paint's whole fade: the colour and the depth melt into the sea's)
    gLagShore = shoreDist(p); dep = mix(dep, 45.0, uLagoonRim * exp(-pow((lm - 0.4) / 0.12, 2.0))); dep = min(dep, gLagShore * 0.3 + 12.0);
    float vis = smoothstep(0.0, uLagoonVis, dep); gLagA = max(mix(uLagoonSurf, 1.0, pow(vis, 0.8)), 1.0 - smoothstep(0.02, 0.22, lm)); gLagShallow = 1.0 - vis;   // (solid at the paint's edge: the sea's own)
  }
  // the sea over it: at least uLagoonSurf of it, its bright moving crests more (the sea's own animation, plain on top)
  float lagAlpha(vec3 c) { float lum = dot(c, vec3(0.3, 0.59, 0.11)); return clamp(max(gLagA + smoothstep(0.1, 0.5, lum) * 0.45 * (1.0 - gLagA), gRainRing * 0.9), 0.0, 1.0); }
  vec3 lagoonTint(vec3 c) {   // toward the lagoon's colour as the paint is full, keeping the water's own light and dark
    float lb = dot(c, vec3(0.3, 0.59, 0.11)), lc = max(dot(uLagoonCol, vec3(0.3, 0.59, 0.11)), 0.05), k = gLagW * uLagoonTint * (0.6 + 0.4 * gLagShallow);
    c = mix(c, clamp(uLagoonCol * lb / lc * 1.1, 0.0, 1.0), k);
    return c + uLagoonCol * uLagoonGlow * gLagW * (0.35 + 0.65 * exp(-max(gLagShore, 0.0) / 700.0)) * 0.7;   // glow: the lagoon's colour lit, most by the shore
  }
  float seaHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float seaNoise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);   // smooth value noise
    return mix(mix(seaHash(i), seaHash(i + vec2(1.0, 0.0)), f.x), mix(seaHash(i + vec2(0.0, 1.0)), seaHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  float landDist(vec2 p) {   // on land: how far to the water, in units (the sea map's third channel)
    ivec2 sz = textureSize(uSeaMap, 0); vec2 g = clamp((p - uSeaGrid.xy) / uSeaGrid.z, vec2(0.0), vec2(sz - 1) - 0.001); ivec2 i = ivec2(floor(g)); vec2 f = g - vec2(i);
    return mix(mix(texelFetch(uSeaMap, i, 0).b, texelFetch(uSeaMap, i + ivec2(1, 0), 0).b, f.x), mix(texelFetch(uSeaMap, i + ivec2(0, 1), 0).b, texelFetch(uSeaMap, i + ivec2(1, 1), 0).b, f.x), f.y); }
  float shoreDist(vec2 p) {   // how far from dry land, in units
    ivec2 sz = textureSize(uSeaMap, 0); vec2 g = clamp((p - uSeaGrid.xy) / uSeaGrid.z, vec2(0.0), vec2(sz - 1) - 0.001);
    ivec2 i = ivec2(floor(g)); vec2 f = g - vec2(i);
    float a = texelFetch(uSeaMap, i, 0).r, b = texelFetch(uSeaMap, i + ivec2(1, 0), 0).r, c = texelFetch(uSeaMap, i + ivec2(0, 1), 0).r, d = texelFetch(uSeaMap, i + ivec2(1, 1), 0).r;
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float cellBayer(vec2 cell) {   // an ordered dither over the sea's own pixels, not the screen's
    int x = int(mod(cell.x, 4.0)), y = int(mod(cell.y, 4.0));
    int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
    return (float(m[y * 4 + x]) + 0.5) / 16.0;
  }
  float palLum(int c) { return dot(pal(c), vec3(0.3, 0.59, 0.11)); }
  // the sea's own tone: toward uSeaCol by uSeaTint keeping the water's own light and dark (as the shallows' colour), and
  // its brightness; the palette is reached after, with the fog
  vec3 seaTone(vec3 c) {
    if (uSeaTint > 0.0) { float lb = dot(c, vec3(0.3, 0.59, 0.11)), lc = max(dot(uSeaCol, vec3(0.3, 0.59, 0.11)), 0.05); c = mix(c, clamp(uSeaCol * lb / lc, 0.0, 1.0), uSeaTint); }
    return uSeaBright == 1.0 ? c : clamp(c * uSeaBright, 0.0, 1.0);
  }
  vec3 seaOver(vec3 col, int c, int line, float D);
  // the sea texture's own pixel here (both moving layers, the brighter), as seaColour takes it
  int seaRaw(ivec2 t) {
    float T = floor(uRainTime * 8.0) / 8.0;
    int c = tex8(uSkySea, t.x & 127, t.y & 127);
    if ((uSeaFx & 1) != 0) { ivec2 a = t + ivec2(int(T * 2.0), int(T * 0.75)), b = t + ivec2(-int(T * 1.25), int(T * 1.75)); int ca = tex8(uSkySea, a.x & 127, a.y & 127), cb = tex8(uSkySea, b.x & 127, b.y & 127); c = palLum(ca) >= palLum(cb) ? ca : cb; }
    return c;
  }
  // the sea's texture repeats every 128 pixels, a grid you see from high up. Over wide, slowly drifting patches (two
  // noises, a few thousand units across) the same water is laid a quarter-turn round and shifted, so no two tiles read alike
  float seaPatch() { return seaNoise(vWorldPos.xz / 2300.0 + vec2(13.1, 7.7) + uRainTime * 0.004) * 0.7 + seaNoise(vWorldPos.xz / 820.0 + vec2(3.3, 1.9)) * 0.3; }
  int seaPick(ivec2 t) {
    if (uSeaVary <= 0.0) return seaRaw(t);
    return seaPatch() > 0.5 ? seaRaw(ivec2(t.y + 53, 91 - t.x)) : seaRaw(t);
  }
  int seaTexelAt(ivec2 t) { return seaPick(t); }
  vec3 seaColour(ivec2 t) {
    vec2 cell = floor(vWorldPos.xz / 64.0), mid = cell * 64.0 + 32.0;
    int c = seaPick(t), line = uNormalLine;   // (moving water: two layers drifting past each other, each pixel the brighter)

    float D = (uSeaFx & 6) != 0 ? shoreDist(mid) : 1e9;
    if ((uSeaFx & 4) != 0) {
      // shallows: lighter near the land by uShallowLight lines out to uShallowReach, dithered in pixels a quarter of the
      // sea's own or blended smoothly, and tinted toward uShallowCol, keeping the water's own light and dark (its
      // brightness, the colour's hue)
      float sh; vec3 base;
      if (uShallowSmooth == 1) {
        sh = 1.0 - smoothstep(250.0, uShallowReach, shoreDist(vWorldPos.xz));
        float L = sh * uShallowLight; int l0 = line + int(floor(L)); base = seaTone(mix(shade(l0, c), shade(l0 + 1, c), fract(L)));
      } else {
        vec2 sc = floor(vWorldPos.xz / 16.0);
        sh = 1.0 - smoothstep(250.0, uShallowReach, shoreDist(sc * 16.0 + 8.0));
        line += int(floor(sh * uShallowLight + cellBayer(sc))); base = seaTone(shade(line, c));
      }
      if (uShallowTint > 0.0) {
        float lb = dot(base, vec3(0.3, 0.59, 0.11)), lc = max(dot(uShallowCol, vec3(0.3, 0.59, 0.11)), 0.05);
        base = mix(base, clamp(uShallowCol * lb / lc, 0.0, 1.0), sh * uShallowTint);
      }
      return seaOver(base, c, line, D);
    }
    return seaOver(seaTone(shade(line, c)), c, line, D);
  }
  // what lies on the water: foam, glints, rain rings (the sea, and the ground the island paints as water)
  // the foam's two tones: thick (the water's brightest shade lifted, or toward uFoamCol by uFoamTint, dimmed as the water is)
  // and thin (lighter water, half way toward the colour); each one palette colour, so the dithered pixels stay clean
  int gFoamLine = 15; float gFoamK = 1.0;   // (set by seaOver from the water's light: the foam takes the light as the water does)
  vec3 foamOwn(int c) { return shade(gFoamLine, c) * (1.0 + 0.22 * gFoamK) + 0.07 * gFoamK; }
  vec3 foamCol(int c, vec3 k) { return k * clamp(dot(foamOwn(c), vec3(0.3, 0.59, 0.11)) / 0.85, 0.2, 1.1); }
  vec3 foamThick(int c, vec3 k, float t) { return pal(nearestPal(t > 0.0 ? mix(foamOwn(c), foamCol(c, k), t) : foamOwn(c))); }
  vec3 foamThin(int c, int line, vec3 k, float t) { vec3 w = shade(min(line + 3, 15), c); return t > 0.0 ? pal(nearestPal(mix(w, foamCol(c, k), 0.5 * t))) : w; }
  vec3 seaOver(vec3 col, int c, int line, float D) {
    float T = floor(uRainTime * 8.0) / 8.0;
    gFoamLine = clamp(line + 6, 0, 15); gFoamK = clamp(float(line + 1) / float(max(uNormalLine, 1) + 1), 0.12, 1.0);   // at night the light's line is low: the foam, surf and glints with it
    vec2 cell = floor(vWorldPos.xz / 64.0);
    if ((uSeaFx & 2) != 0 && uFoamSoft > 0.0 && D < 1200.0) {
      // the soft surf, as the game paints: waves rolling in toward the shore, each a crest that grows as it nears, steep on
      // its shore side, broken along its length; at the shore it washes up and draws back. Waves come every 3.6 seconds, a
      // little earlier or later along the coast. Dithered (uSurfDither): in the dithered foam's pixels and two tones, how much
      // shows the share of pixels; smooth: blended, in the water's own colours lifted toward white
      float fpx = max(uFoamPx, 4.0); vec2 fc = floor(vWorldPos.xz / fpx), p = uSurfDither == 1 ? fc * fpx + fpx * 0.5 : vWorldPos.xz; float T = uRainTime;   // its pixels: Foam pixels
      float Dw = shoreDist(p) + (seaNoise(p / 260.0 + vec2(T * 0.05, 0.0)) - 0.5) * 120.0;
      float off = seaNoise(p / 1600.0) * 1.7, x = fract(Dw / 260.0 + T / 3.6 + off);
      float crest = smoothstep(0.5, 0.94, x) * (1.0 - smoothstep(0.94, 1.0, x)) * (0.55 + 0.45 * seaNoise(p / 120.0 + T * 0.15));
      float env = 1.0 - smoothstep(150.0, 820.0, Dw);   // the waves grow toward the shore
      float wash = 1.0 - smoothstep(0.0, 0.5, fract(T / 3.6 + off));   // the last wave spreading up the shore, then drawing back
      float band = (1.0 - smoothstep(25.0, 100.0 + 160.0 * wash, Dw)) * (0.8 + 0.2 * seaNoise(p / 70.0 + T * 0.3));
      float a = max(band, crest * env * 0.85);
      if (uSurfDither == 1) {
        float v = clamp(a, 0.0, 1.0) * uFoamSoft, th = cellBayer(fc);
        if (v > th + 0.35) col = foamThick(c, uSurfCol, uSurfTint); else if (v > th) col = foamThin(c, line, uSurfCol, uSurfTint);
      } else col = mix(col, mix(mix(shade(gFoamLine, c), vec3(0.84, 0.87, 0.9) * gFoamK, 0.55), foamCol(c, uSurfCol) * gFoamK, uSurfTint), clamp(a, 0.0, 1.0) * 0.92 * uFoamSoft);
    }
    if ((uSeaFx & 2) != 0 && uFoamDither > 0.0 && D < 900.0) {
      // the dithered foam over it: in pixels a quarter of the sea's own, thickest at the shore and thinning out through an
      // ordered dither, in clumps that drift and a reach that breathes in and out; white foam where it is thick, lighter
      // water where it thins
      float fpx = max(uFoamPx, 4.0); vec2 fc = floor(vWorldPos.xz / fpx), fw = fc * (fpx / 16.0);   // its pixels (Foam pixels); its clumps keep their size
      float Df = shoreDist(fc * fpx + fpx * 0.5);
      float reach = 380.0 + 90.0 * sin(T * 0.9 + seaNoise(fw * 0.01) * 4.0);
      float f = 1.0 - smoothstep(-60.0, reach, Df);
      float n = seaNoise(fw * 0.08 + vec2(T * 0.11, -T * 0.07)) * 0.6 + seaNoise(fw * 0.225 - vec2(T * 0.17, T * 0.05)) * 0.4;
      float dens = f * (0.55 + 1.0 * n), th = cellBayer(fc);
      if (dens > th + 0.36) col = mix(col, foamThick(c, uFoamCol, uFoamTint), uFoamDither);   // (white mixed in finds the island's pinks and creams: the water's own shade lifted, or the colour)
      else if (dens > th) col = mix(col, foamThin(c, line, uFoamCol, uFoamTint), uFoamDither);
    }
    if ((uSeaFx & 8) != 0) {   // glints: bright pixels twinkling, thicker along the sun's path
      vec3 V = normalize(vWorldPos - cameraPosition), R = reflect(V, vec3(0.0, 1.0, 0.0));
      float sun = uSeaSunMode >= 9 ? 0.0 : pow(max(dot(R, uSunW), 0.0), 24.0) * smoothstep(-0.05, 0.15, uSunW.y);   // (with the clean reflection: none gathered on it)
      // (the old twinkling whole sea pixels: gone, big squares up close; the sun's path has its own glints, sized by Glints)
    }
    if ((uSeaFx & 16) != 0 && uRain > 0.0) {
      // rain rings, in pixels a quarter of the sea's own: two grids of blocks, one offset from the other so the drops never
      // line up; in each block a drop now and then, at its own moment, place and size, a dot that opens into a ring and goes
      vec2 rc = floor(vWorldPos.xz / 16.0);
      for (int g = 0; g < 2; g++) {
        vec2 off = g == 0 ? vec2(0.0) : vec2(7.0, 4.0), b = floor((rc + off) / 15.0);
        float x = T * (1.1 + 0.5 * seaHash(b + off.yx)) + seaHash(b + off) * 9.0, slot = floor(x), ph = fract(x);
        if (seaHash(b * 1.7 + slot * 3.1 + off) > uRain * 0.55) continue;
        vec2 ctr = b * 15.0 - off + 3.0 + floor(vec2(seaHash(b + slot + 3.1), seaHash(b + slot * 1.3 + 7.7)) * 9.0);
        float rmax = 2.0 + floor(seaHash(b + slot * 2.1 + off) * 3.0), r = floor(ph * (rmax + 1.5)), d = length(rc - ctr);
        if (r <= rmax && abs(d - r) < 0.55) { col = shade(min(line + (r < rmax * 0.5 ? 2 : 1), 15), c); gRainRing = 1.0; }
      }
    }
    return col;
  }
  // sand: grain, ripples, glints and footprints (on the ground whose footsteps sound like sand)
  uniform int uSandOn, uSandMask; uniform float uSandGrain, uSandRipple, uSandSpark, uSandPrint, uSandRipSize, uSandGrainSize, uSandSpeck; uniform int uSandRipPix; uniform sampler2D uTrail; uniform vec4 uTrailRect;
  float sHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float sNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  bool isSand(int st, int tf) { return uSandOn == 1 && tf < 4 && ((uSandMask >> st) & 1) == 1; }   // by its footstep sound
  // dirt: clods, grit, pebbles, damp by the water, footprints (on the ground whose footsteps sound like dirt)
  uniform int uDirtMask, uHiSound; uniform float uDirt, uDirtPeb, uDirtSize;
  bool isDirt(int st, int tf) { return uDirtMask != 0 && tf < 4 && ((uDirtMask >> st) & 1) == 1; }
  float trailAt(vec2 xz);
  // the pebble here, if any: xy where on it (-1 to 1 from its middle), z how far in (0: none)
  vec3 dirtPeb(vec2 xz) {
    vec2 c = floor(xz / 70.0); if (sHash(c + 17.3) > 0.11 * uDirtPeb) return vec3(0.0);
    vec2 o = (c + 0.25 + 0.5 * vec2(sHash(c + 3.1), sHash(c + 7.7))) * 70.0, d = (xz - o) / (5.0 + 16.0 * pow(sHash(c + 11.9), 2.0));   // mostly small, now and then a bigger one
    float q = 1.0 - dot(d, d); return q > 0.0 ? vec3(d, q) : vec3(0.0);
  }
  // clods: the earth broken into clumps (Voronoi cells, about 55 across): x the way to the clump's middle, y how far from
  // its edge (the crack between it and the next), z the clump's own random value
  vec2 gClodR = vec2(0.0);
  vec3 dirtClod(vec2 xz) {
    // bent by a slow warp (so the clumps don't line up in a grid: some stretched, some squeezed, the cracks wandering)
    vec2 wq = xz / (uDirtSize * 2.7), wp = vec2(sNoise(wq + 1.7), sNoise(wq + 8.3)) - 0.5;
    vec2 p = xz / uDirtSize + wp * 1.3, i = floor(p), f = fract(p), r1 = vec2(0.0), id = vec2(0.0); float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 gc = vec2(float(x), float(y)), r = gc + 0.15 + 0.7 * vec2(sHash(i + gc), sHash(i + gc + 19.7)) - f; float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; r1 = r; id = i + gc; } else if (d < d2) d2 = d;
    }
    gClodR = r1; return vec3(sqrt(d1), sqrt(d2) - sqrt(d1), sHash(id + 5.3));
  }
  vec3 dirtNormal(vec3 n, vec3 P, float far) {
    vec2 xz = P.xz; vec3 cl = dirtClod(xz);
    float h = sHash(vec2(cl.z, 3.7)) * 6.2832;
    float ck = smoothstep(0.42, 0.68, sNoise(xz / 340.0 + 7.1));   // where the earth has dried and cracked (in patches; elsewhere soft clods)
    vec2 g = (-gClodR * (0.12 + 0.2 * ck) * smoothstep(0.0, 0.18, cl.y) + vec2(cos(h), sin(h)) * 0.1 * cl.z) * uDirt * far;   // each clump gently domed, and tipped its own way
    g += normalize(-gClodR + 1e-4) * 0.3 * ck * (1.0 - smoothstep(0.0, 0.045, cl.y)) * uDirt * far;   // the crack's walls
    vec3 pb = dirtPeb(xz); if (pb.z > 0.0) g += pb.xy * 0.9 * far;   // a pebble's round top
    if (uSandPrint > 0.0) { float e2 = uTrailRect.w * 1.5;
      g += vec2(trailAt(xz + vec2(e2, 0.0)) - trailAt(xz - vec2(e2, 0.0)), trailAt(xz + vec2(0.0, e2)) - trailAt(xz - vec2(0.0, e2))) * uSandPrint * 0.9; }
    return normalize(n + vec3(g.x, 0.0, g.y));
  }
  // the grass's colour: all the green ground (and the grass tufts on it) its hue turned by uGHue (radians, round the grey
  // axis: below 0 toward yellow, above toward blue) and its saturation uGSat times, keeping its light and dark
  uniform float uGHue, uGSat, uGHueVar;   // uGHueVar: how much the hue wanders over the ground (soft, broad; 1: 40° either way)
  vec3 grassTint(vec3 col, vec2 xz) {
    float gm = smoothstep(0.004, 0.04, col.g - max(col.r, col.b)); if (gm <= 0.0) return col;   // only on the green
    float hv = uGHueVar > 0.0 ? (sNoise(xz / 2400.0 + 4.7) * 0.65 + sNoise(xz / 700.0 + 9.2) * 0.35 - 0.5) * 2.0 * uGHueVar * 0.7 : 0.0;   // -40° … +40° at full
    const vec3 k = vec3(0.57735); float hA = uGHue + hv, ca = cos(hA);
    vec3 c = col * ca + cross(k, col) * sin(hA) + k * dot(k, col) * (1.0 - ca);   // the hue turned
    float lum = dot(c, vec3(0.3, 0.59, 0.11)); c = max(mix(vec3(lum), c, uGSat), 0.0);
    c *= dot(col, vec3(0.3, 0.59, 0.11)) / max(dot(c, vec3(0.3, 0.59, 0.11)), 1e-4);   // as light as it was
    return mix(col, c, gm);
  }
  vec3 dirtColour(vec3 col, vec3 P, float far) {
    vec2 xz = P.xz;
    vec3 cl = dirtClod(xz);
    float ck = smoothstep(0.42, 0.68, sNoise(xz / 340.0 + 7.1));
    col *= 1.0 + ((cl.z - 0.5) * 0.1 * far + (sNoise(xz / 400.0) - 0.5) * 0.16) * uDirt;   // each clump a shade of its own, and broad patches
    col *= 1.0 - 0.3 * ck * uDirt * far * (1.0 - smoothstep(0.01, 0.06, cl.y));   // the cracks, darker (only where it's dried)
    col *= 1.0 + (sHash(floor(xz / 6.0)) - 0.5) * 0.12 * uDirt * far;   // grit
    vec3 pb = dirtPeb(xz); if (pb.z > 0.0) col = mix(col, col * (1.12 + 0.3 * sHash(floor(xz / 70.0) + 5.0)) * vec3(1.0, 0.98, 0.94), smoothstep(0.0, 0.25, pb.z) * far);   // pebbles a little paler
    if (uSandPrint > 0.0) col *= 1.0 - trailAt(xz) * 0.18 * min(uSandPrint, 1.5);
    return col;
  }
  float trailAt(vec2 xz) { vec2 q = (xz - uTrailRect.xy) / uTrailRect.z; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 0.0; return texture(uTrail, q).r; }
  // its slope: wind ripples (wavy lines across the beach, stronger in patches) and the footprints' dents
  // its grains: square pixels (uSandGrainSize across), each one flat shade — the low-res look of the game's own pixels
  vec2 gSandId = vec2(0.0);
  // laid along the ripples: across a crest by the ripples' own (wavy) phase, along it straight; each pixel 2.6 times longer
  // along the crest than across, so the specks run with the lines the wind left
  // the grains, then rasterized: the pattern (grains a few pixels long, stretched along the ripples' own wavy lines, bent once
  // by a slow warp) read at the middle of square, world-aligned pixels (uSandGrainSize across), each pixel one flat shade —
  // straight pixels, the shadow's low-res look. gSandId: the grain; gSandPx: the pixel
  vec2 gSandPx = vec2(0.0);
  float sandPix(vec2 xz) {
    float px = max(uSandGrainSize, 1.0); gSandPx = floor(xz / px); vec2 q = (gSandPx + 0.5) * px;   // the pixel's middle
    vec2 wq = q / (px * 11.0), w = vec2(sNoise(wq + 1.7), sNoise(wq + 8.3)) - 0.5; q += w * px * 7.0;   // warped once
    vec2 dir = vec2(0.8, 0.6), xs = q / max(uSandRipSize, 0.1);
    float across = (dot(xs, dir) / 150.0 + sNoise(xs / 700.0) * 5.0 + sNoise(xs / 210.0) * 0.8) * 150.0 * max(uSandRipSize, 0.1);
    float along = dot(q, vec2(-dir.y, dir.x));
    float row = floor(across / (px * 1.4)); along += sHash(vec2(row, 3.3)) * px * 3.5;   // grains ~3.5 pixels long, 1.4 across, rows staggered
    gSandId = vec2(floor(along / (px * 3.5)), row); return sHash(gSandId + 7.7);
  }
  // the ripples' slope at xr (the wind's lines: wavy, stronger in patches; Ripple size spreads them)
  vec2 sandRipSlope(vec2 xr, float far, float k) {
    vec2 dir = vec2(0.8, 0.6), xs = xr / max(uSandRipSize, 0.1);
    float ph = dot(xs, dir) / 150.0 + sNoise(xs / 700.0) * 5.0 + sNoise(xs / 210.0) * 0.8;
    float amp = k * (0.35 + 0.65 * smoothstep(0.25, 0.75, sNoise(xs / 1600.0 + 3.1))) * far;
    return dir * cos(ph * 6.2832) * amp * 0.1;
  }
  vec3 sandNormal(vec3 n, vec3 P, float far) {
    vec2 xz = P.xz;
    vec2 g = sandRipSlope(xz, far, uSandRipple);   // the ripples: the surface tilted for the light

    if (uSandPrint > 0.0) { float e = uTrailRect.w * 1.5;
      g += vec2(trailAt(xz + vec2(e, 0.0)) - trailAt(xz - vec2(e, 0.0)), trailAt(xz + vec2(0.0, e)) - trailAt(xz - vec2(0.0, e))) * uSandPrint * 0.9; }
    return normalize(n + vec3(g.x, 0.0, g.y));
  }
  // its colour: grain (fading out with distance, so it doesn't shimmer), broad mottling, the prints a little darker, glints
  vec3 sandColour(vec3 col, vec3 P, float far, float sunVis) {
    vec2 xz = P.xz;
    float gf = 1.0;   // the pixels at any distance (they're the look: no fading out)
    col *= 1.0 + (sNoise(xz / 260.0) - 0.5) * 0.12 * uSandGrain;   // broad mottling
    // the grain: the ripples' pattern in whole square pixels (Grain size), one shade each read at its middle — the side
    // facing the sun a step lighter, as the game's own art paints it (Grain: how strong)
    { float px = max(uSandGrainSize, 1.0); vec2 g = sandRipSlope((floor(xz / px) + 0.5) * px, max(far, 0.5), uSandGrain * 2.0);
      vec2 sd = length(uSunW.xz) > 0.01 ? normalize(uSunW.xz) : vec2(0.6, 0.8);
      col *= 1.0 + clamp(dot(g, sd) * 2.2, -0.35, 0.35) * gf;
      // the sand's grains, in clumps: little clusters of a few pixels a step lighter (sun-bleached) or darker (damp, mineral),
      // and single grains scattered between — irregular, as sand is (the clusters from a noise read at each pixel's middle)
      vec2 pcI = floor(xz / px), pcC = (pcI + 0.5) * px; float h = sHash(pcI + 3.7), n = sNoise(pcC / (px * 2.6) + 9.1);
      float t = 0.0;
      if (n > 0.64 && h > 0.3) t = 0.075; else if (n < 0.33 && h > 0.45) t = -0.085;
      if (h > 0.975) t = 0.11; else if (h < 0.02) t = -0.12;
      col *= 1.0 + t * min(uSandGrain * 2.0, 1.6); }
    if (uSandPrint > 0.0) col *= 1.0 - trailAt(xz) * 0.14 * min(uSandPrint, 1.5);
    return col;
  }
  void main() {
    // BoundRegleTrois(0, 15, ClipZFar - StartZFog, z - StartZFog)
    block = uFogOn == 1 ? clamp(int(15.0 * (vDist - uFog.x) / max(uFog.y - uFog.x, 1.0)), 0, 15) : 0;
    int bank = int(vInfo.x + 0.5), tf = int(vInfo.y + 0.5), pf = int(vInfo.z + 0.5), fl = int(vInfo.w + 0.5);
    float lt = vLight;
    if (uEnh == 1 && tf < 4 && length(vWorldN) > 0.001) {
      // the sun on the real slope, shadowed; some of the baked light kept for the artists' touches
      vec3 gN = normalize(vWorldN), gN0 = gN;   // gN0: the ground's own slope, before the sand's and dirt's detail
      if (isSand(int(vMark.y + 0.5), tf)) gN = sandNormal(gN, vWorldPos, smoothstep(26000.0, 6000.0, vDist));   // sand: ripples and footprints
      else if (isDirt(int(vMark.y + 0.5), tf)) gN = dirtNormal(gN, vWorldPos, smoothstep(14000.0, 2500.0, vDist));   // dirt: clods, pebbles, footprints
      if (uShockN > 0) { shockAt(vWorldPos.xz); gN = normalize(gN + vec3(gShock.x, 0.0, gShock.z) * 0.6); }   // a shockwave rippling the ground (gently: mostly its dark ring shows)
      float nl = max(dot(gN, uSunW), 0.0);
      // lines 0–14, the range the game's ground light has ((15·256 − 255) >> 8)
      float lampI = isleLamps(vWorldPos, gN) * uLampGround; gLamp = clamp(lampI * 2.6, 0.0, 0.95);   // Lamps on ground
      float sh = sunShadow(vWorldPos + normalize(vWorldN) * uShadowNormal, nl), ao = groundOcc(vWorldPos);
      float ssA = ssaoAt();
      // in shade the detail (ripples, prints, clods) still shows: the light that comes round into the shadow, from the sun's
      // side of the sky, picks it out as the sun does in the open (so shadows don't wipe the ground flat)
      vec3 sdD = normalize(vec3(uSunW.x, max(uSunW.y, 0.25), uSunW.z));
      float rel = clamp(1.0 + (dot(gN, sdD) - dot(gN0, sdD)) * 1.8 * (1.0 - sh), 0.5, 1.7);
      float sun = uAmbient * skyLight(gN) * ao * ssA * rel + (1.0 - uAmbient) * nl * sh * uSunScale * (0.12 + 0.88 * ao) + uMoonFill * moonTop(gN) * ao * ssA + duskAt(gN) * ao * ssA;   // (the moon's fill, the sunset glow)
      float Lb = mix(14.0 * sun, vLight * (0.35 + 0.65 * ao * ssA), uBaked), Ll = 14.0 * lampI / (1.0 + 0.45 * lampI);   // lamps roll off softly
      float L = Lb + min(Ll, max(12.5 - Lb, 0.8)) - gShock.y * 2.2;   // and leave the top lines free (a light close by: the texture keeps its contrast); the ripple's crest: a darker ring
      float flatLit = max(uAmbient + (1.0 - uAmbient) * max(uSunW.y, 0.05) * uSunScale, 0.02);   // our flat ground in full light
      gO = vLight / 6.0; gE = mix(sun / flatLit, gO, uBaked); gSV = nl * sh; gLampRel = lampI / flatLit;
      fl = ditherLine(L); lt = float(fl);
    }
#ifdef LAGOON_TOP
    // the lagoon's top: only where the sea below left off, see-through by depth
    if (tf != 4 || uLagoonOn == 0 || uLagoonView == 1) discard;
    { float lm = lagM(vWorldPos.xz); lagoonTop(vWorldPos.xz, lm); }   // (unpainted: the open sea, opaque — this sheet is all the water)
#else
    if (uLagoonView == 1 && (tf == 4 || (tf < 4 && vWorldPos.y < uSeaY + 300.0 && (int(vMark.x + 0.5) == 1 || int(vMark.x + 0.5) == 12)))) { fragColor = vec4(vec3(lagM(vWorldPos.xz)), 1.0); return; }   // the paint, seen (white: lagoon)
    if (tf == 4 && uLagoonOn == 1) discard;   // (a lagoon on: its sheet is all the water)
    if (tf < 4 && uLagoonOn == 1 && vWorldPos.y < uSeaY + 300.0) { int wc = int(vMark.x + 0.5); if (wc == 1 || wc == 12) discard; }   // the ground the game paints as water (its shallows by the shore) opens onto a lagoon painted there   // a lagoon's top is drawn there (where the paint is thin the water is deep: its top as solid as the sea, so no seam; a dither here put holes in the depth that the screen-space shading flickered on)
#endif
    ivec2 t = ivec2(floor(vUV));
    if (tf == 4 && uEnh == 1 && uSeaFx != 0 && uHasSky == 1 && uSeeLight == 0) {
      t = ivec2(floor(vUV / max(uSeaScale, 0.05)));   // the sea texture's scale (Texture scale)
      vec3 sc = seaColour(t);
      if (uSeaVary > 0.0) sc *= 1.0 + (seaNoise(vWorldPos.xz / 3600.0 + vec2(5.2, 9.4)) - 0.5) * 0.32 * uSeaVary;   // a broad swell of light and shade, smooth: the repeat hides in it
      if (uReflOn == 1 && uSeaRefl > 0.0) {
        // the place mirrored at the sea's height (the puddles' mirror, put at sea level), broken up by the waves: the lookup
        // drifts and wobbles with two slow noises, more at a glancing view. Over the water as an overlay: what is brighter
        // than the water (lamps, lit walls, the sky's glow) shows most, the rest only tints it; then back into the palette
        vec2 wv = vec2(seaNoise(vWorldPos.xz / 380.0 + vec2(uRainTime * 0.07, 0.0)), seaNoise(vWorldPos.xz / 290.0 - vec2(0.0, uRainTime * 0.05))) - 0.5;
        vec4 q = uReflMat * vec4(vWorldPos.x, uReflH, vWorldPos.z, 1.0);
        vec3 m = texture(uReflTex, q.xy / q.w + wv * 0.035).rgb;
        vec3 V = normalize(vWorldPos - cameraPosition); float fres = 0.3 + 0.7 * pow(1.0 - max(-V.y, 0.0), 3.0);
        float k = uSeaRefl * fres * exp(-abs(${Y_SEA}.0 - uReflH) / 350.0);
        sc += max(m - sc, vec3(0.0)) * k + (m - sc) * k * 0.25;
      }
      // the sun on the water (the mirror holds the place, not the sky): small moving waves, each turned a little, catch it
      // toward you in a path of glints under the sun, with a soft sheen round it; lower and redder as it sets, none at night
      vec3 glint = vec3(0.0);
      if (uSeaSunMode > 0 && uSeaSun > 0.0 && uSunW.y > -0.05) {
        // the sun's path from the long, slow swell only, taken per sea pixel (64 units), so it stays as coarse as the texture
        vec2 cp = floor(vWorldPos.xz / 64.0), sp = cp * 64.0 + 32.0, d2 = vec2(-uRainTime * 0.05, uRainTime * 0.08);
        float m0 = seaNoise(sp / 900.0 + d2), mx = seaNoise((sp + vec2(90.0, 0.0)) / 900.0 + d2), mz = seaNoise((sp + vec2(0.0, 90.0)) / 900.0 + d2);
        vec3 Nw = normalize(vec3((m0 - mx) * 3.2, 1.0, (m0 - mz) * 3.2)), Vw = normalize(vec3(sp.x, ${Y_SEA}.0, sp.y) - cameraPosition), Ls = normalize(uSunW);
        float sd = max(dot(reflect(Vw, Nw), Ls), 0.0), up = smoothstep(-0.05, 0.05, Ls.y) * uSunDisc * (1.0 - uRainFx) * uSeaSun;
        float P = (pow(sd, 70.0) * 1.3 + pow(sd, 14.0) * 0.12) * up;   // the path: a broken column under the sun
        int c = seaTexelAt(t); float b = palLum(c), bar = cellBayer(cp);
        vec3 sunT = uSunCol / max(max(uSunCol.r, max(uSunCol.g, uSunCol.b)), 1e-3);
        ivec2 tg = ivec2(floor(vUV / max(uSeaScale * uGlintSize, 0.05)));   // the glint texture's pixels (Glints size)
        if (uSeaSunMode == 9 || uSeaSunMode == 10) {
          // the sun mirrored cleanly in the sea you have: its disc and the glow round it, as the sky draws them, seen in the
          // water; a long slow swell only rocks it gently. No glints, no streaks: the water's own texture carries it
          // dithered (uSunDither): taken whole per pixel of the foam's size and stepped in fifths through an ordered dither, so
          // it sits in the water as its pixels do
          float dpx = max(uFoamPx, 8.0); vec2 dc = floor(vWorldPos.xz / dpx);
          vec2 wp = uSunDither == 1 ? dc * dpx + dpx * 0.5 : vWorldPos.xz, d3 = vec2(-uRainTime * 0.03, uRainTime * 0.05);
          float s0 = seaNoise(wp / 1800.0 + d3), sx = seaNoise((wp + vec2(150.0, 0.0)) / 1800.0 + d3), sz = seaNoise((wp + vec2(0.0, 150.0)) / 1800.0 + d3);
          vec3 Nf = normalize(vec3((s0 - sx) * 0.5, 1.0, (s0 - sz) * 0.5)), Vr = normalize(vec3(wp.x, ${Y_SEA}.0, wp.y) - cameraPosition);
          float sr = max(dot(reflect(Vr, Nf), Ls), 0.0);
          float disc = smoothstep(0.9986, 0.9995, sr), glow = pow(sr, 160.0) * 0.55 + pow(sr, 14.0) * 0.2 + pow(sr, 4.0) * 0.03;
          float I = disc * 0.9 + glow;
          if (uSunDither == 1) I = floor(I * 5.0 + cellBayer(dc)) / 5.0;
          glint = uSunCol * I * up * 1.2;
        }
        if (uSeaSunMode == 8) {
          // a glitter path, as the sun on a sea looks from afar: a smooth path under it (the water taken flat, a gentle swell
          // bending it), and in it thin bright streaks, small pixels laid across the path (the glint texture, turned to lie
          // across the line to the sun), many at its heart, fewer toward its edges, and a faint warm sheen. No blocks
          vec2 a2 = length(Ls.xz) > 1e-3 ? normalize(Ls.xz) : vec2(0.0, 1.0), u2 = vec2(-a2.y, a2.x);
          vec2 wp = vWorldPos.xz, d3 = vec2(-uRainTime * 0.05, uRainTime * 0.08);
          float s0 = seaNoise(wp / 1400.0 + d3), sx = seaNoise((wp + vec2(120.0, 0.0)) / 1400.0 + d3), sz = seaNoise((wp + vec2(0.0, 120.0)) / 1400.0 + d3);
          vec3 Nf = normalize(vec3((s0 - sx) * 0.9, 1.0, (s0 - sz) * 0.9)), Vr = normalize(vWorldPos - cameraPosition);
          float sr = max(dot(reflect(Vr, Nf), Ls), 0.0);
          float path = pow(sr, 40.0), halo = pow(sr, 8.0);
          float T = floor(uRainTime * 8.0) / 8.0, px = 16.0 * max(uSeaScale, 0.25) * max(uGlintSize, 0.1);
          vec2 q = vec2(dot(wp, u2), dot(wp, a2)) / px;
          ivec2 ga = ivec2(floor(q + vec2(T * 1.5, T * 0.6))) & 127, gb = ivec2(floor(q * vec2(1.0, 1.0) + vec2(41.0 - T * 1.1, 73.0 - T * 0.9))) & 127;
          float g = max(texelFetch(uGlint, ga, 0).r, texelFetch(uGlint, gb, 0).r * 0.75);
          float dens = smoothstep(0.08, 0.9, path + halo * 0.25);   // which streaks show: all at its heart, the brightest further out
          float st = g > 1.0 - dens * 0.95 ? g : 0.0;
          glint = sunT * (st * (0.6 + 1.2 * path) + path * 0.22 + halo * 0.05) * up * 1.4;
        }
        else if (uSeaSunMode == 7) {
          // the sun mirrored in the water, as a reflection should be: its bright disc where the water faces it, stretched and
          // broken toward you by the waves (the long swell, and the sea texture's own ripples pixel by pixel), in a warm glow
          // that fades out round it; the glint texture sparkles only along its edges
          int c0 = seaPick(t), cx1 = seaPick(t + ivec2(1, 0)), cz1 = seaPick(t + ivec2(0, 1));
          float l0 = palLum(c0), lx = palLum(cx1), lz = palLum(cz1);
          vec2 wp = vWorldPos.xz, d3 = vec2(-uRainTime * 0.05, uRainTime * 0.08);
          float s0 = seaNoise(wp / 900.0 + d3), sx = seaNoise((wp + vec2(90.0, 0.0)) / 900.0 + d3), sz = seaNoise((wp + vec2(0.0, 90.0)) / 900.0 + d3);
          vec3 Nr = normalize(vec3((s0 - sx) * 1.6 + (l0 - lx) * 0.8, 1.0, (s0 - sz) * 1.6 + (l0 - lz) * 0.8));
          vec3 Vr = normalize(vWorldPos - cameraPosition);
          float sr = max(dot(reflect(Vr, Nr), Ls), 0.0);
          float core = smoothstep(0.9955, 0.9990, sr), glow = pow(sr, 120.0) * 0.75 + pow(sr, 22.0) * 0.16 + pow(sr, 5.0) * 0.03;
          float T = floor(uRainTime * 8.0) / 8.0;
          ivec2 ga = (tg + ivec2(int(T * 1.5), int(T * 0.5))) & 127, gb = (tg + ivec2(37 - int(T * 1.0), 61 + int(T * 0.75))) & 127;
          float g = max(texelFetch(uGlint, ga, 0).r, texelFetch(uGlint, gb, 0).r * 0.7);
          float spk = pow(sr, 30.0) * (1.0 - core);
          glint = sunT * (core * 1.7 + glow + g * spk * 0.9) * up * 1.3;
        }
        else if (uSeaSunMode == 1 || uSeaSunMode == 10) {   // the glint texture (parts/sea-glint.png) over the original, pixel for pixel, in two drifting layers, lit along the path
          float T = floor(uRainTime * 8.0) / 8.0;
          ivec2 ga = (tg + ivec2(int(T * 1.5), int(T * 0.5))) & 127, gb = (tg + ivec2(37 - int(T * 1.0), 61 + int(T * 0.75))) & 127;
          float g = max(texelFetch(uGlint, ga, 0).r, texelFetch(uGlint, gb, 0).r * 0.7);
          glint += sunT * P * (g * 1.5 + (uSeaSunMode == 10 ? 0.0 : 0.1)) * (uSeaSunMode == 10 ? 0.8 : 1.0);   // (with the reflection: the glints only)
        }
        else if (uSeaSunMode == 5 || uSeaSunMode == 6) {   // option 1's sheen on the texture's light pixels, and small sparkles (a quarter or an eighth of a sea pixel) twinkling in the path
          glint = sunT * P * (0.25 + 0.9 * smoothstep(0.2, 0.5, b)) * 0.55;
          float cs = uSeaSunMode == 5 ? 16.0 : 8.0; vec2 sc2 = floor(vWorldPos.xz / cs);
          float h = fract(sin(dot(sc2, vec2(12.9898, 78.233)) + floor(uRainTime * 4.0 + fract(sin(dot(sc2, vec2(4.1, 7.7))) * 91.3) * 4.0) * 1.7) * 43758.5453);
          if (h < P * P * 0.06 * (0.4 + b)) glint += sunT * 1.1;   // sparse, thickest at the heart of the path
        }
   // the texture's light pixels catch it, smoothly
        else if (uSeaSunMode == 2) glint = sunT * (P * (0.4 + 1.2 * smoothstep(0.2, 0.5, b)) > 0.08 + bar * 0.9 ? 0.85 : 0.0);   // the same, dithered: whole pixels on or off
        else if (uSeaSunMode == 3) {   // the texture lifted along the path, back in the palette: brighter shades of its own colours, dithered
          int k = int(floor(P * 7.0 + bar)); vec3 lift = seaTone(shade(uNormalLine + k, c)) * mix(vec3(1.0), sunT, 0.55);
          if (k > 0) sc = max(sc, lift); glint = vec3(0.0);
        } else if (uSeaSunMode == 4) {   // lifted and sparkling: the lift, and its brightest pixels flashing in the sun's colour, dithered
          int k = int(floor(P * 5.0 + bar)); vec3 lift = seaTone(shade(uNormalLine + k, c)) * mix(vec3(1.0), sunT, 0.55);
          if (k > 0) sc = max(sc, lift);
          float tw = fract(sin(dot(cp, vec2(12.9898, 78.233)) + floor(uRainTime * 3.0)) * 43758.5453);   // each pixel twinkles on its own beat
          glint = sunT * (P * (0.3 + smoothstep(0.25, 0.55, b)) * (0.5 + tw) > 0.15 + bar * 0.9 ? 0.8 : 0.0);
        }
      } else if (uSeaSun > 0.0 && uSunW.y > -0.05) {
        vec2 sp = vWorldPos.xz, d1 = vec2(uRainTime * 0.21, uRainTime * 0.13), d2 = vec2(-uRainTime * 0.05, uRainTime * 0.08);
        float n0 = seaNoise(sp / 140.0 + d1), nx = seaNoise((sp + vec2(25.0, 0.0)) / 140.0 + d1), nz = seaNoise((sp + vec2(0.0, 25.0)) / 140.0 + d1);
        float m0 = seaNoise(sp / 520.0 + d2), mx = seaNoise((sp + vec2(60.0, 0.0)) / 520.0 + d2), mz = seaNoise((sp + vec2(0.0, 60.0)) / 520.0 + d2);
        vec3 Nw = normalize(vec3((n0 - nx) * 2.4 + (m0 - mx) * 1.4, 1.0, (n0 - nz) * 2.4 + (m0 - mz) * 1.4));
        vec3 Vw = normalize(vWorldPos - cameraPosition), Rw = reflect(Vw, Nw), Ls = normalize(uSunW);
        float sd = max(dot(Rw, Ls), 0.0), up = smoothstep(-0.05, 0.05, Ls.y);
        glint = uSunCol * (pow(sd, 600.0) * 2.6 + pow(sd, 45.0) * 0.16 + pow(sd, 8.0) * 0.03) * up * uSunDisc * (1.0 - uRainFx) * uSeaSun;
      }
#ifdef LAGOON_TOP
      sc = lagoonTint(sc);
#endif
      fragColor = vec4(atmosphere(sc + glint * 0.3, vWorldPos, vDist) + glint * 0.7, max(lagAlpha(sc), min(dot(glint, vec3(0.33)) * 2.0, 1.0))); return;   // bright enough to show through the haze
    }
    if (tf >= 4) {                                        // sea (4) or sky (5): 128×128 halves of the SKYSEA page
      int c = uHasSky == 1 ? tex8(uSkySea, (t.x & 127) + (tf == 5 ? 128 : 0), t.y & 127) : 0;
      vec3 sc0 = uHasSky == 1 ? shade(uNormalLine, c) : vec3(0.1, 0.2, 0.35);
#ifdef LAGOON_TOP
      sc0 = lagoonTint(sc0);
#endif
      fragColor = vec4(uSeeLight == 1 ? seeCol(0.3, 0.0) * vec3(0.88, 0.97, 1.1) : atmosphere(sc0, vWorldPos, vDist), lagAlpha(sc0));
      return;
    }
    vec3 col = vec3(0.0);
    int base = bank * 16 + 11, albIdx = base + 6;   // albIdx: the colour this pixel is (for how it takes the wet)
    if (pf == 1) col = pal(base + fl);
    else if (pf == 2) col = shadeL(lt, base);
    else if (pf == 3) col = mix(shade(int(floor(lt)), base), shade(int(floor(lt)) + 1, base), fract(lt));  // dither ≈ blend
    if (tf > 0) {
      int c = tex8(uGround, t.x, t.y);
      if (!(pf > 0 && c == 0)) {
        albIdx = c;                          // with a colour underneath, texel 0 lets it show through
        if (tf == 1) col = uShockN > 0 && gShock.y + abs(gShock.x) + abs(gShock.z) > 0.01 ? shadeL(float(uNormalLine) - gShock.y * 2.2 + dot(vec3(gShock.x, 0.0, gShock.z), uSunW) * 2.0, c) : pal(c);   // an unlit texture (paved paths): the shockwave still shows on it
        else if (tf == 2) col = shade(fl, c);
        else col = shadeL(lt, c);
      }
    }
    if (uEnh == 1 && uSeeLight == 0 && isSand(int(vMark.y + 0.5), tf)) col = sandColour(col, vWorldPos, smoothstep(16000.0, 3000.0, vDist), gSV);
    if (uEnh == 1 && uSeeLight == 0 && (uGHue != 0.0 || uGSat != 1.0 || uGHueVar > 0.0) && tf < 4) col = grassTint(col, vWorldPos.xz);   // the grass's hue and saturation
    if (uEnh == 1 && uSeeLight == 0 && isDirt(int(vMark.y + 0.5), tf)) col = dirtColour(col, vWorldPos, smoothstep(14000.0, 2500.0, vDist));
    if (uSeeLight == 1) col = seeCol(lt / 14.0, gLampRel);   // the light alone
    col = duskTint(lampTint(col)); { int gw = int(vMark.x + 0.5); if (tf < 4 && gw != 1 && gw != 12) col = mix(col, wetLine(col, vWorldPos.y, uSeaY), 1.0 - smoothstep(uWetLineH * 0.8, uWetLineH * 2.4, landDist(vWorldPos.xz))); }   // (only near the water: a flat beach low by the sea dark just along its edge)   // (not the ground that is water)
    if (uEnh == 1 && uSeaFx != 0 && tf < 4 && uSeeLight == 0) { int gc = int(vMark.x + 0.5); if (gc == 1 || gc == 12) col = seaOver(seaTone(col), albIdx, fl, (uSeaFx & 2) != 0 ? shoreDist(floor(vWorldPos.xz / 64.0) * 64.0 + 32.0) : 1e9); }
    if (uHiSound >= 0 && tf < 4 && int(vMark.y + 0.5) == uHiSound) col = mix(col, vec3(1.0, 0.82, 0.15), 0.55);   // a footstep sound's ground, lit up (hovering its button)
    // painting overlays: ground codes, footstep sounds, blocked triangles
    if (uOverlay == 1 && vMark.x > 0.5) {
      // water blue, electric yellow, conveyors green, maze grey, invalid magenta, lava orange, gas purple, shallow water cyan
      vec3 cc[16] = vec3[16](vec3(0.0), vec3(0.15, 0.45, 1.0), vec3(1.0, 0.95, 0.2), vec3(0.2, 0.85, 0.3), vec3(0.3, 0.95, 0.45), vec3(0.15, 0.7, 0.25),
        vec3(0.45, 1.0, 0.55), vec3(0.6, 0.6, 0.6), vec3(1.0, 0.2, 0.9), vec3(1.0, 0.45, 0.05), vec3(0.1, 0.8, 0.8), vec3(0.6, 0.3, 0.9),
        vec3(0.45, 0.9, 1.0), vec3(1.0, 0.2, 0.05), vec3(0.75, 0.4, 1.0), vec3(1.0));
      col = mix(col, cc[int(vMark.x + 0.5) & 15], 0.55);
    }
    else if (uOverlay == 2) col = mix(col, hue(vMark.y / 16.0), 0.45);
    else if (uOverlay == 3 && vMark.z > 0.5) col = mix(col, vec3(1.0, 0.15, 0.15), 0.55);
    // wet ground: darker, with puddles on flat ground (in patches) that mirror the sky and, at night, the lamps
    // as long streaks; rain rings spread in the puddles
    if (uWet > 0.0 && uEnh == 1 && tf < 4 && length(vWorldN) > 0.001) {
      vec3 n = normalize(vWorldN), V = normalize(vWorldPos - cameraPosition);
      float puddle = smoothstep(0.93, 0.995, n.y) * smoothstep(0.72 - 0.5 * uPuddles, 0.92 - 0.5 * uPuddles, vnoise(vWorldPos.xz / 1500.0) * 0.7 + vnoise(vWorldPos.xz / 420.0) * 0.3);
      float wet = uWet * mix(0.3, 1.0, puddle);
      col *= 1.0 - 0.6 * uWetDark * wet;
      // what the surface is: its own colour's brightness. Dark soil, grass and the gaps between stones soak the
      // water up and hardly shine; light stone shines. Standing water shines whatever lies under it.
      float alb = dot(texelFetch(uPalOrig, ivec2(albIdx & 255, 0), 0).rgb, vec3(0.3, 0.59, 0.11));
      float shine = mix(smoothstep(0.06, 0.5, alb), 1.0, puddle * 0.8);
      // the same brightness as a height: little bumps that break the reflections up along the stones
      // (screen-space bump mapping), smoothed away where water stands
      vec3 dpx = dFdx(vWorldPos), dpy = dFdy(vWorldPos), r1 = cross(dpy, n), r2 = cross(n, dpx);
      float det = dot(dpx, r1), bh = 60.0 * uBumps * (1.0 - puddle);
      vec3 nb = normalize(abs(det) * n - sign(det) * (dFdx(alb) * bh * r1 + dFdy(alb) * bh * r2));
      vec3 nP = normalize(mix(nb, vec3(0.0, 1.0, 0.0), puddle));
      if (uRain > 0.0) { vec2 rp = ripple(vWorldPos.xz); nP = normalize(nP + vec3(rp.x, 0.0, rp.y) * uRain * puddle * 0.35 * smoothstep(14000.0, 3000.0, vDist)); }   // ripples fade out with distance
      if (uShockN > 0) nP = normalize(nP + vec3(gShock.x, 0.0, gShock.z) * 0.6);   // the Magic Ball's shockwave
      vec3 R = reflect(V, nP);
      float fres = 0.05 + 0.95 * pow(1.0 - max(dot(-V, nP), 0.0), 5.0);
      vec3 sky = uAtmo == 1 ? skyColour(normalize(vec3(R.x, max(R.y, 0.03), R.z))) : vec3(0.36, 0.4, 0.48);
      // puddles hold a mirror image of the place (a mirrored render at the ground height around the view),
      // shaken by the ripples; far from that height they fall back on the sky
      if (uReflOn == 1 && puddle > 0.05) {
        vec4 q = uReflMat * vec4(vWorldPos, 1.0);
        vec3 m = texture(uReflTex, q.xy / q.w + (nP.xz - n.xz) * 0.06).rgb;
        sky = mix(sky, m, exp(-abs(vWorldPos.y - uReflH) / 700.0));
      }
      col = mix(col, sky, clamp(0.3 + 0.7 * fres, 0.0, 0.9) * puddle * wet * shine);   // a puddle is a mirror
      col += (sky * fres * 1.8 * uWetShine * (1.0 - puddle) + lampStreaks(vWorldPos, R) * mix(0.25, 1.0, puddle)) * wet * shine;
    }
    if (uEnh == 1 && tf < 4 && gO >= 0.0) col = origBlend(col, gO, gE, gSV);
    if (uContactN > 0 && tf < 4) col *= contactShade(vWorldPos);
    fragColor = vec4(atmosphere(col, vWorldPos, vDist), 1.0);
  }`;
const groundMat = new THREE.ShaderMaterial({ uniforms: groundUniforms, vertexShader: groundVert, fragmentShader: groundFrag,
  glslVersion: THREE.GLSL3, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
// a lagoon's top: the sea's own look (its texture, light, glints, the place mirrored in it, foam), see-through by depth
const lagTopMat = new THREE.ShaderMaterial({ uniforms: groundUniforms, vertexShader: groundVert, fragmentShader: groundFrag, defines: { LAGOON_TOP: 1 },
  glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });   // (as the ground's: the two told apart by their heights alone, at any zoom)
const skyMat = new THREE.ShaderMaterial({ uniforms: groundUniforms, vertexShader: groundVert, fragmentShader: groundFrag,
  glslVersion: THREE.GLSL3, side: THREE.FrontSide });
// island objects: the model shader, fed the island's palette and object texture page
const isleObjUniforms = { ...uniforms, uBright: { value: 1 }, uHD: { value: 1 }, uActorWet: { value: 0 }, uTopShine: { value: 0 }, uCGrad: { value: 0 }, uCGradH: { value: 1000 }, uLampChar: { value: 1 }, uLampSelf: { value: 0.5 }, uRim: { value: 0 }, uShade: { value: 0 }, uGloss: { value: 0 }, uPal: { value: isleTex.pal }, uPage: { value: isleTex.obj }, uHasPage: { value: 1 },
  uHighlight: { value: -1 }, uClut: { value: isleTex.clut }, uHasClut: groundUniforms.uHasClut,
  uFogOn: groundUniforms.uFogOn, uFog: groundUniforms.uFog, uFogColor: { value: new THREE.Color() } };
// plants sway in the wind (Enhanced): aSway, set on a plant model's own vertices (swayPrep): x how far the whole plant bends
// there (more toward its top), y how far its leaves flutter (more toward their tips); each plant has its own timing
Object.assign(isleObjUniforms, { uSwayTime: { value: 0 }, uSwayAmp: { value: 0 } });
const SWAY_GLSL = /* glsl */`
  attribute vec2 aSway; uniform float uSwayTime, uSwayAmp;
  vec3 swayed(vec3 wp, vec3 lp) {   // a point of a plant, moved by the wind (wp in the world, lp in the model)
    if (uSwayAmp <= 0.0 || aSway.x + aSway.y <= 0.0) return wp;
    float ph = dot(modelMatrix[3].xz, vec2(0.00031, 0.00023)); vec2 wd = vec2(0.8, 0.6);
    float s1 = sin(uSwayTime * 0.45 + ph) * 0.7 + sin(uSwayTime * 0.77 + ph * 1.9) * 0.3;   // slow
    wp.xz += wd * s1 * aSway.x * uSwayAmp;
    float s2 = sin(uSwayTime * 1.1 + ph * 3.1 + (lp.x + lp.z) * 0.002);                    // the leaves, a little quicker
    wp.y += s2 * aSway.y * uSwayAmp * 0.6; wp.xz += wd * s2 * aSway.y * uSwayAmp * 0.4;
    return wp;
  }`;
const SWAY_DEFAULTS = { color: [1, 1, 1], uv: [0, 0], uv1: [0, 0], aSway: [0, 0] };   // a model without it holds still
const isleVert = (() => {
  const a = 'vec4 mv = modelViewMatrix * vec4(position, 1.0);\n    vViewPos = mv.xyz; vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;';
  if (vert.split(a).length !== 2) throw new Error('island object shader: no place for the sway');
  return SWAY_GLSL + vert.replace(a, `vec3 wpS = swayed((modelMatrix * vec4(position, 1.0)).xyz, position);
    vec4 mv = viewMatrix * vec4(wpS, 1.0);
    vViewPos = mv.xyz; vWorldPos = wpS;`);
})();
const isleObjMat = [false, true].map(tr => new THREE.ShaderMaterial({ uniforms: isleObjUniforms, vertexShader: isleVert, fragmentShader: frag, defaultAttributeValues: { ...SWAY_DEFAULTS },
  glslVersion: THREE.GLSL3, side: THREE.FrontSide, transparent: tr, depthWrite: !tr }));   // one-sided, as the engine draws them

const islandRoot = new THREE.Group(); scene.add(islandRoot);
const isleLayers = { terrain: null, wire: null, objects: null, boxes: null, sea: null, sky: null, pick: null, actors: null, zones: null, tracks: null };
state.isles = new Map();     // base name → {name, ile, obl, parsed}
state.isleShown = null;
function clearIsland() {
  islandRoot.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  islandRoot.clear();
  for (const k in isleLayers) isleLayers[k] = null;
  state.isleShown = null; state.isPick = null;
}
function setMode(m) {
  if (typeof roomLightSwap === 'function' && roomLightCfg) roomLightSwap(state.mode, m);   // rooms and islands each keep their own light
  if (typeof play === 'object' && play && play.on && m !== 'isle' && !(play.room && m === 'room')) playStop();   // (indoors: room to room it goes on)
  state.mode = m;
  document.querySelectorAll('.only-body').forEach(el => { el.hidden = m !== 'body'; });
  document.querySelectorAll('.only-isle').forEach(el => { el.hidden = m !== 'isle'; });
  document.querySelectorAll('.only-room').forEach(el => { el.hidden = m !== 'room'; });
  document.querySelectorAll('.not-room').forEach(el => { el.hidden = m === 'room'; });
  document.querySelectorAll('.not-body').forEach(el => { el.hidden = m === 'body'; });
  document.querySelectorAll('.only-place').forEach(el => { el.hidden = m === 'body' || !state.scenes || (el.classList.contains('only-isle') && m !== 'isle'); });
  const iso = document.getElementById('isoView');
  if (iso) iso.hidden = m !== 'room';
  if (m !== 'room') document.getElementById('blockPanel').hidden = true;
  if (typeof isleEdit !== 'undefined') { if (m !== 'isle' && isleEdit.tool !== 'look') setIsleTool('look'); updateIsleUi(); }
  if (typeof sceneEdit !== 'undefined') { if (m !== 'room' && (roomEdit.tool === 'actors' || roomEdit.tool === 'zones')) roomEdit.tool = 'inspect'; updateActorPanel(); updateZonePanel(); }
  if (typeof modelEdit !== 'undefined') { updateModelOverlay(); updateModelPanel(); }
  if (typeof lightCfg !== 'undefined') updateLightPanel();
  if (typeof scriptView !== 'undefined') syncScriptPanel();
  renderer.domElement.style.visibility = m === 'room' ? 'hidden' : '';
  if (m === 'room') { document.getElementById('pageView').hidden = true; document.getElementById('empty').style.display = 'none'; }
  else { state.roomShown = null; if (typeof isoView !== 'undefined') isoView.room = null; }
  const ex = document.getElementById('exportBtn');
  ex.textContent = m === 'room' ? 'Save .png' : 'Export .glb'; ex.disabled = m === 'isle' || (m === 'body' && !state.body);
  grid.visible = m === 'body';
  controls.zoomToCursor = m === 'isle'; controls.zoomSpeed = m === 'isle' ? 4 : 1;
  if (m === 'body') scene.background = new THREE.Color(0x14161a);
}

// Palette, shading table and sky for this island from RESS.HQR (AMBIANCE.CPP ChoicePalette)
function loadIsleColours(isle) {
  const slots = isleRessSlots(isle.name), R = state.ress;
  let pal = state.palette, clut = null, fogIdx = -1, normal = 12, sky = null, src = 'main palette (open RESS.HQR for the island colours)';
  try {
    const x = R && R[slots.xpl] && hqrEntryData(R[slots.xpl]);
    if (x && x.length >= 812 + 65536) {
      const dv = new DataView(x.buffer, x.byteOffset, x.byteLength), H = k => dv.getInt32(k * 4, true);
      const offPal = H(1), offFog = H(3);
      if (offPal + 768 <= x.length && offFog + 65536 <= x.length) {
        pal = x.slice(offPal, offPal + 768); clut = x.subarray(offFog, offFog + 65536);
        normal = H(6); fogIdx = H(8);
        src = `RESS.HQR entry ${slots.xpl}${slots.known ? '' : ' (this island is not in the game\'s list: colours guessed)'}`;
      }
    }
    const s = R && R[slots.sky] && hqrEntryData(R[slots.sky]);
    if (s && s.length >= 65536) sky = s;
  } catch (err) { src = `could not read RESS.HQR (${err.message})`; }
  const d = isleTex.pal.image.data;
  for (let i = 0; i < 256; i++) { d[i * 4] = pal[i * 3]; d[i * 4 + 1] = pal[i * 3 + 1]; d[i * 4 + 2] = pal[i * 3 + 2]; d[i * 4 + 3] = 255; }
  isleTex.pal.needsUpdate = true;
  enhU.uPalOrig.value.image.data.set(d); enhU.uPalOrig.value.needsUpdate = true;   // the colours as drawn, for wetness
  if (clut) { isleTex.clut.image.data.set(clut); isleTex.clut.needsUpdate = true; }
  if (sky) { isleTex.skysea.image.data.set(sky.subarray(0, 65536)); isleTex.skysea.needsUpdate = true; }
  groundUniforms.uHasClut.value = clut ? 1 : 0; groundUniforms.uHasSky.value = sky ? 1 : 0;
  groundUniforms.uNormalLine.value = normal & 15;
  isle.colours = { pal, src, fogIdx };
  if (typeof applyAtmo === 'function' && atmo.preset !== 'original') applyAtmo();
  if (fogIdx >= 0) isleObjUniforms.uFogColor.value.setRGB(pal[fogIdx * 3] / 255, pal[fogIdx * 3 + 1] / 255, pal[fogIdx * 3 + 2] / 255);
  scene.background = fogIdx >= 0 ? new THREE.Color().setRGB(pal[fogIdx * 3] / 255, pal[fogIdx * 3 + 1] / 255, pal[fogIdx * 3 + 2] / 255, THREE.SRGBColorSpace)
    : new THREE.Color(0x14161a);
}

function isleBody(isle, n) {
  isle.bodies = isle.bodies || new Map();
  if (isle.bodies.has(n)) return isle.bodies.get(n);
  let v = null;
  try {
    const e = isle.obl && isle.obl[n];
    if (e && !e.empty && !e.error) { const body = parseBody(hqrEntryData(e)); v = { body, g: [buildGeometry(body, false), buildGeometry(body, true)] }; }
  } catch { v = null; }
  isle.bodies.set(n, v); return v;
}
// BodyDisplay(x, y, z, 0, beta, 0): the same InitMatrixStd as the animation code
function betaMatrix(beta) {
  const M = matStd(0, beta, 0);
  return new THREE.Matrix4().set(M[0], M[1], M[2], 0, M[3], M[4], M[5], 0, M[6], M[7], M[8], 0, 0, 0, 0, 1);
}

function showIsland(isle) {
  clearModel(); clearIsland();
  state.body = null; state.selected = -1; state.posed = null;
  setMode('isle');
  isle.parsed = isle.parsed || parseIsland(isle.ile);
  const P = isle.parsed;
  state.isleShown = isle;   // set before the ground is built: normals at section edges look across them
  if (msel) { msel.objs.clear(); msel.lights.clear(); msel.group = null; msel.helpers = null; mselBar(); } groupsResolve(isle); keysSnapshot(isle);
  loadIsleColours(isle);
  isleTex.ground.image.data.set(P.ground.subarray(0, 65536)); isleTex.ground.needsUpdate = true;
  if (P.objTex && P.objTex.length >= 65536) { isleTex.obj.image.data.set(P.objTex.subarray(0, 65536)); isleTex.obj.needsUpdate = true; applyPagePatches(isle); }

  const terrain = new THREE.Group(), wire = new THREE.Group();
  const wireMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, wireframe: true, transparent: true, opacity: 0.35 });
  let tris = 0;
  for (const sec of P.sections) {
    const g = buildTerrainGeometry(sec); if (!g) continue;
    tris += g.userData.words.length;
    const m = new THREE.Mesh(g, groundMat), wm = new THREE.Mesh(g, wireMat); m.userData.section = sec; m.userData.wire = wm; terrain.add(m);
    wire.add(wm);
  }
  isleLayers.terrain = terrain; isleLayers.wire = wire; islandRoot.add(terrain, wire);
  for (const s of P.sections) if (s.added) seaBitsOf(s);   // (sections made here: their sea where they're dug or low)
  const sea = new THREE.Mesh(buildSeaSkyGeometry(P, false), groundMat), sky = new THREE.Mesh(buildSeaSkyGeometry(P, true), skyMat);
  isleLayers.sea = sea; isleLayers.sky = sky; islandRoot.add(sea, sky);

  isleEdit.sel = null; isleEdit.helper = null; isleEdit.ghost = null; isleEdit.drag = null; isleEdit.stroke = null;
  const { placed, missing } = buildIsleObjects(isle);
  isle.stats = { tris, placed, missing, decors: P.sections.reduce((n, s) => n + s.decors.length, 0) };
  isle.actorStats = state.scenes ? addIslandActors(isle) : null; if (typeof applyHidden === 'function') applyHidden();
  applyToggles(); frameIsland(); showIsleInfo(); renderEntries(); updateIsleUi();
  document.getElementById('empty').style.display = 'none';
  document.getElementById('exportBtn').disabled = true;
  const objNote = !isle.obl ? ` · open ${isle.name}.OBL (models) to see its objects` : missing ? ` · ${missing} objects without a model` : '';
  const A = isle.actorStats, actNote = A ? ` · ${A.scenes} scenes, ${A.models} actor models${A.spriteCount ? `, ${A.spriteCount} sprites` : ''}${A.sprites ? `, ${A.sprites} markers` : ''}` : '';
  status(`${isle.name} · ${P.sections.length} sections · ${tris.toLocaleString()} ground triangles · ${placed} objects${actNote}${objNote}`);
  if (worldUi.fresh && typeof worldDefault === 'function') worldDefault();   // (a first visit: the editor's own look)
}

// on islands zooming never stalls: once the camera nears the point it turns around, that point moves on ahead of it,
// so zoom, pan and WASD keep a usable speed close to the ground (the camera flies on through)
function keepOrbitAhead() {
  if (state.mode !== 'isle' || (play && play.on)) return;
  if (typeof orbitSel === 'object' && orbitSel && orbitSel.key) return;   // turning round what is picked: the point stays on it
  const D = 4000; if (camera.position.distanceTo(controls.target) >= D) return;
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  controls.target.copy(camera.position).addScaledVector(dir, D);
}
