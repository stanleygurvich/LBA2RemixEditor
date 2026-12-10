import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
# --- daylight through room windows (the room light's "Daylight through windows", 0 = off by default): a pixel takes
#     daylight when the way toward the sky (from the back walls' side, about 45 degrees up) leaves the room through a
#     window: walking that way over the picture's depth (as the room's shadows do), the first thing it passes behind must
#     be a window's block (a 256 x 1 table by block, like the lava one). Chairs, people and walls on the way keep it out;
#     the sky over the room (no ceiling is drawn) gives none. A few rays around the way, for soft edges; added to the
#     light like a lamp's, so every pixel stays a palette colour. Windows: a table of blocks by style (enhanced-light.js) ---
P = Patch()
P.one(r"""const OLD_DEFAULT_LAMPS = ['0:29', '0:89', '0:86'];""", r"""const OLD_DEFAULT_LAMPS = ['0:29', '0:89', '0:86'];
// windows: a kind of block (room style : block) whose glass lets daylight in (the room light's "Daylight through windows")
const DEFAULT_WINDOWS = new Set([
  '9:56',   // the palace's tall windows
]);
function roomWindowBlocks(style) { const s = new Set(); for (const k of DEFAULT_WINDOWS) { const [st, b] = k.split(':').map(Number); if (st === style) s.add(b); } return s; }""")
# the shader: the table, the strength and the way it comes in; the walk toward the sky
P.one(r"""  float lampLight(vec3 P, vec3 n) {
    float sum = 0.0; vec3 W = vec3(512.0, 256.0, 512.0), c = P / W + n * vec3(0.03, 0.06, 0.03);""", r"""  uniform sampler2D uWinOf; uniform float uDay; uniform vec3 uDayDir;   // daylight: the window blocks (by block + 1), its strength (0: none), the way toward the sky
  // toward the sky: through a window or not at all (the first thing it passes behind must be a window's, inside the picture)
  float dayRay(vec3 c, vec3 L) {
    float st = 1.0 / max(length(vec2(24.0 * (L.x - L.z), 12.0 * (L.x + L.z) - 15.0 * L.y)), 1e-3), t = st;
    for (int k = 0; k < 160; k++) {
      vec3 q = c + L * t; vec2 r = isoOf(q) - uBox;
      if (q.y > 25.0 || t > 64.0 || r.x < 0.0 || r.y < 0.0 || r.x >= uSize.x || r.y >= uSize.y) return 0.0;
      vec4 d4 = texelFetch(uDepth, ivec2(r), 0); float d = (d4.r + d4.g / 255.0) * 128.0, dd = d - (q.x + q.z);
      if (d > 0.0 && dd > 0.12 && dd < 1.4) {
        if (gBlk >= 0.0 && abs(d4.b - gBlk) < 0.5 / 255.0 && t < 1.5) { t += st; st *= 1.03; continue; }   // (its own block, close by)
        return texelFetch(uWinOf, ivec2(int(d4.b * 255.0 + 0.5), 0), 0).r > 0.5 ? 1.0 : 0.0;
      }
      t += st; st *= 1.03;
    }
    return 0.0;
  }
  float daylight(vec3 P, vec3 n, vec3 nl) {
    vec3 D = normalize(uDayDir); float f = dot(nl, D); if (f <= 0.02) return 0.0;
    vec3 L = normalize(uDayDir / vec3(512.0, 256.0, 512.0)), c = P / vec3(512.0, 256.0, 512.0) + n * vec3(0.03, 0.06, 0.03);
    vec3 t1 = normalize(cross(L, vec3(0.0, 1.0, 0.0))), t2 = cross(L, t1); float sum = 0.0, rot = bayer4() * 6.2832;
    for (int k = 0; k < 4; k++) { float a = rot + float(k) * 1.5708; sum += dayRay(c, normalize(L + (t1 * cos(a) + t2 * sin(a)) * 0.07)); }
    return uDay * 0.9 * clamp(f * 1.2, 0.0, 1.0) * sum / 4.0;
  }
  float lampLight(vec3 P, vec3 n) {
    float sum = 0.0; vec3 W = vec3(512.0, 256.0, 512.0), c = P / W + n * vec3(0.03, 0.06, 0.03);""")
P.one(r"""    float lampL = ao * lampLight(P, nL), lampS = clamp(lampL * 0.25, 0.0, 1.0), lampI = float(gLampBest + 1) / 255.0;   // the lamps' share and the lamp giving most of it""",
      r"""    float lampL = ao * lampLight(P, nL), lampS = clamp(lampL * 0.25, 0.0, 1.0), lampI = float(gLampBest + 1) / 255.0;   // the lamps' share and the lamp giving most of it
    float dayL = uDay > 0.0 && !isAct ? ao * daylight(P, n, nL) : 0.0;   // (through the windows)""")
P.one(r"""                + (1.0 - uMain) * (ao * uAmbient - uAmbient - 0.62 * (1.0 - uAmbient)) + lampL;""", r"""                + (1.0 - uMain) * (ao * uAmbient - uAmbient - 0.62 * (1.0 - uAmbient)) + lampL + dayL;""")
P.one(r"""uLampColN: { value: Array.from({ length: 64 }, () => new THREE.Vector3(1, 1, 1)) } };""", r"""uLampColN: { value: Array.from({ length: 64 }, () => new THREE.Vector3(1, 1, 1)) },
    uWinOf: { value: null }, uDay: { value: 0 }, uDayDir: { value: new THREE.Vector3(-1, 1.15, -0.6) } };""")
# the table filled for the room's style, the strength from the panel; a moving actor's partial relight isn't enough then
P.one(r"""    if (ch) roomLight.lutOf.needsUpdate = true; U.uLutOf.value = roomLight.lutOf; }""", r"""    if (ch) roomLight.lutOf.needsUpdate = true; U.uLutOf.value = roomLight.lutOf; }
  { if (!roomLight.winOf) { const T = roomLight.winOf = new THREE.DataTexture(new Uint8Array(256), 256, 1, THREE.RedFormat); T.magFilter = T.minFilter = THREE.NearestFilter; T.unpackAlignment = 1; T.needsUpdate = true; }
    const WD = roomLight.winOf.image.data, WS = roomWindowBlocks(grid.style); let ch = false;   // (the windows: daylight comes in through them)
    for (let b = 0; b < 256; b++) { const v = WS.has(b - 1) ? 255 : 0; if (WD[b] !== v) { WD[b] = v; ch = true; } }
    if (ch) roomLight.winOf.needsUpdate = true; U.uWinOf.value = roomLight.winOf; U.uDay.value = WS.size ? Math.max(0, roomFx.day || 0) : 0; }""")
P.one(r"""const ROOM_LIGHT_SKIP = new Set(['uAct', 'uActH', 'uActN', 'uPass', 'uLightTex', 'uHiTex', 'uDepth', 'uShadowTex', 'uShTex', 'uFlk', 'uFlkS', 'uFlkE', 'uFlkTex', 'uDeltaOut', 'uSwing', 'uLampColN', 'uPalTex', 'uLutOf']);""",
      r"""const ROOM_LIGHT_SKIP = new Set(['uAct', 'uActH', 'uActN', 'uPass', 'uLightTex', 'uHiTex', 'uDepth', 'uShadowTex', 'uShTex', 'uFlk', 'uFlkS', 'uFlkE', 'uFlkTex', 'uDeltaOut', 'uSwing', 'uLampColN', 'uPalTex', 'uLutOf', 'uWinOf']);""")
P.one(r"""  if (drag && roomLight.lkey === lkey && roomLight.pixW === w""", r"""  if (drag && !(roomFx.day > 0) && roomLight.lkey === lkey && roomLight.pixW === w""")
# the panel: its slider (0: off)
P.one(r"""<span title="How much a lamp's light takes the lamp's colour""", r"""<span title="Daylight through the windows: a soft patch of light on the floor and walls in front of each window, where the window lets the sky in (chairs and people on the way shade it). Off: the rooms as drawn">Daylight in windows</span><span class="row" style="flex-wrap:nowrap"><input type="range" id="lpDay" min="0" max="100"><span id="lpDayVal"></span></span><span title="How much a lamp's light takes the lamp's colour""")
P.one(r"""  opt('lpLampRim').value = Math.round((roomFx.rim ?? 1) * 100); opt('lpLampRimVal').textContent = Math.round((roomFx.rim ?? 1) * 100) + '%';""",
      r"""  opt('lpLampRim').value = Math.round((roomFx.rim ?? 1) * 100); opt('lpLampRimVal').textContent = Math.round((roomFx.rim ?? 1) * 100) + '%';
  opt('lpDay').value = Math.round((roomFx.day || 0) * 100); opt('lpDayVal').textContent = roomFx.day > 0 ? Math.round(roomFx.day * 100) + '%' : 'off';""")
P.one(r"""['lpLampRim', 'rim', 100], ['lpLampTint', 'lampTint', 100]]) opt(id)""", r"""['lpLampRim', 'rim', 100], ['lpLampTint', 'lampTint', 100], ['lpDay', 'day', 100]]) opt(id)""")
P.save()
