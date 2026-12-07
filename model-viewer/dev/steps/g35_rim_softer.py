import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- softer lamp rims: the edge's line much weaker (its pixel lit in its own colour like the ones inside, with only a quarter
#     of the old cream line), and the fade gentler and one pixel longer (0.7 of the one before, 5 px in all), so it reads as
#     light rolling off the edge, not a line drawn on it ---
P.one("""      for (int st = 1; st <= 5; st++) if (rimOpen(px + dir * st, d0, b0, xz0)) {""", """      for (int st = 1; st <= 6; st++) if (rimOpen(px + dir * st, d0, b0, xz0)) {""")
P.one("""        o += normalize(vec2(dir)) * (1.0 - float(st - 1) / 5.0); break;""", """        o += normalize(vec2(dir)) * (1.0 - float(st - 1) / 6.0); break;""")
P.one("""    return dm <= 4.0 && dot(o, o) > 0.01 ? vec3(normalize(o), dm) : vec3(0.0);""", """    return dm <= 5.0 && dot(o, o) > 0.01 ? vec3(normalize(o), dm) : vec3(0.0);""")
P.one("""// pixel, or the one just inside its outline; up to 4; 0: no edge that near)""", """// pixel, or the one just inside its outline; up to 5; 0: no edge that near)""")
P.one("""float wf = pow(0.55, rd.z - 1.0);   // (fading inward from the edge)""", """float wf = pow(0.7, rd.z - 1.0);   // (fading gently inward from the edge)""")
P.one("""            rc = rd.z < 1.5 ? max(rT / rA - base, 0.0) * ra : base * (rL / rA) * ra * wf * 1.6;   // (inside: lit in its own colour, fading)""",
      """            rc = base * (rL / rA) * ra * wf * 1.8;   // lit in its own colour, fading inward
            if (rd.z < 1.5) rc += max(rT / rA - base, 0.0) * ra * 0.25;   // (and a faint line on the edge itself)""")
P.save()
# --- and the glow itself lower (1.8 → 1.1: the chair's slats glowed orange), never past the lamp's cream (bright brass on the
#     lantern's hook clipped to orange) ---
P = Patch()
P.one("""            rc = base * (rL / rA) * ra * wf * 1.8;   // lit in its own colour, fading inward""",
      """            rc = min(base * (rL / rA) * ra * wf * 1.1, max(rT / rA - base, 0.0));   // lit in its own colour, fading inward (never past the cream)""")
P.save()
