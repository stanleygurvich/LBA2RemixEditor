import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the curved surfaces' sheen taken out again: it can't tell a wood grain from a curve (both are smooth runs of one colour's
#     shades), so a cupboard's top came out like marble and a bench's cloth streaked; without it they look as drawn. The
#     highlight pass is back to the art's bumps and edges only; pass 7 and its object flags are gone ---
def cut(name, start, end, keep_end=True, repl=''):
    s = P.files[name]; a = s.index(start); b = s.index(end, a)
    P.files[name] = s[:a] + repl + (s[b:] if keep_end else s[b + len(end):]); P.changed.add(name)
cut('js/room-light.js', '    if (uPass == 7) {', '    if (uPass == 5) {')
cut('js/room-light.js', '    if (uPass == 4) {   // the highlights, all at once', '      fragColor = vec4(clamp(hc * hk + sc * shv * 0.85, 0.0, 1.0), 1.0); return;\n    }', keep_end=False, repl="""    if (uPass == 4) {   // the highlights, all at once: the main light's and every lamp's shine on the art's bumps and edges (more than its flat surface gets), each in its colour
      vec3 nB = n, hc = vec3(0.0), W = vec3(512.0, 256.0, 512.0); float m = smoothstep(0.1, 0.45, tone0);   // dark crevices don't shine
      float hk = outline ? 0.0 : m * uHiK;   // (an outline takes none)
      if (hk <= 0.004) { fragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      float lim = 0.002 / max(hk, 1e-3);   // less than this would not show
      if (uMain > 0.02) {
        float d = max(dot(nL, uSun), 0.0), d0 = max(dot(nB, uSun), 0.0);
        float hl = max(0.0, pow(d, uShine) - 0.9 * pow(d0, uShine));
        if (hl * uMain > lim && uShadows == 1) hl *= uShTex == 1 ? texelFetch(uShadowTex, px, 0).r : spriteShadow(P / W + n * vec3(0.03, 0.06, 0.03), normalize(uSun / W));
        if (hl * uMain > lim) hc = uHiCol * hl * uMain;
      }
      for (int i = 0; i < 64; i++) {
        if (i >= uLampN) break;
        vec4 Lm = uLamp[i]; vec3 dv = Lm.xyz - P; float dist = length(dv), f = 1.0 - dist / Lm.w;
        if (f <= 0.0) continue;
        vec3 Ld = dv / max(dist, 1.0); float d = max(dot(nL, Ld), 0.0), d0 = max(dot(nB, Ld), 0.0);
        float hl = max(0.0, pow(d, uShine) - 0.9 * pow(d0, uShine)) * f * f;
        if (hl * uLampK[i] * uLampPow * 2.2 <= lim) continue;
        if (uShadows == 1) hl *= lampSeen(P / W + n * vec3(0.03, 0.06, 0.03), Lm.xyz / W, uLampBlk[i]);
        hc += uLampCol[i] * hl * uLampK[i] * uLampPow * 2.2;
      }
      fragColor = vec4(clamp(hc * hk, 0.0, 1.0), 1.0); return;
    }""")
P.one("""  uniform sampler2D uSheenTex; uniform float uSheen;   // the curved surfaces' soft sheen (pass 7), and how strong
  const vec3 ART_L = vec3(0.0, 0.6768, 0.7362);   // the light the bricks were drawn with
""", "")
P.one("""    if (uDebug == 6) { fragColor = vec4(vec3(texelFetch(uSheenTex, px, 0).r), 1.0); return; }   // where a curve's sheen goes, and how much
""", "")
P.one(""" uSheenTex: { value: null }, uSheen: { value: 0.6 },""", "")
cut('js/shape-bake.js', 'function roomObjFlags(grid, lib) {', 'function roomPalTex(pal, rc) {')
P.one("""   // (red: the recolour table; green: an object, roomObjFlags)""", "")
P.one(""" if (k === 'rtSh') roomLight.sheenGeo = null;""", "")
s = P.files['js/shape-bake.js']; a = s.index('  // pass 7: where curves take their sheen'); b = s.index('  // pass 6: the sun', a)
P.files['js/shape-bake.js'] = s[:a] + s[b:]
P.one("""  U.uSheen.value = roomFx.sheen ?? 0.6;
""", "")
P.one("""(roomFx.hiK > 0 || ((roomFx.sheen ?? 0.6) > 0 && U.uSheenTex.value)) && roomLight.lit""", """roomFx.hiK > 0 && roomLight.lit""")
P.one(""", lampTint: 0.5, sheen: 0.6 };""", """, lampTint: 0.5 };""")
P.one("""try { const j = JSON.parse(localStorage.getItem('lba2.roomFx') || 'null'); if (j && typeof j === 'object') Object.assign(roomFx, j); } catch { }""",
      """try { const j = JSON.parse(localStorage.getItem('lba2.roomFx') || 'null'); if (j && typeof j === 'object') Object.assign(roomFx, j); } catch { }
delete roomFx.sheen;   // (a setting there was for a while)""")
P.one("""
  opt('lpSheen').value = Math.round((roomFx.sheen ?? 0.6) * 100); opt('lpSheenVal').textContent = Math.round((roomFx.sheen ?? 0.6) * 100) + '%';""", "")
P.one(""", ['lpSheen', 'sheen', 100]]""", """]""")
P.one("""<span title="A soft sheen on curved surfaces (a cloth, a pot, a pillar, a pipe, a moulding), read from how the art shades them: their brightest part glows a little in the sun's and the lamps' colours">Sheen</span><span class="row" style="flex-wrap:nowrap"><input type="range" id="lpSheen" min="0" max="200"><span id="lpSheenVal"></span></span>""", "")
P.one("""<option value="6" title="Where curved surfaces take their soft sheen, and how much (white: most)">curved surfaces (sheen)</option>""", "")
P.save()
