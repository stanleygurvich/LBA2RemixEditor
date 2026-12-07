import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()

# --- 1. a brick's faces as the art draws them. The box's top diamond was taken half a pixel too low (its middle at row 12,
#     the art's at row 11: rows 0-22, row j spanning x = 22-2j ... 25+2j), so one pixel in two along the top edge of every
#     wall brick was read as a top: a dotted line across every wall at every level, in the light, the shade and the faces ---
P.one("""// which face of the cell's box a box pixel shows: 0 the top diamond, 1 the left side (+z), 2 the right side (+x); -1 outside
function boxFace(X, Y) {
  const x = X + 0.5, y = Y + 0.5;
  if (Math.abs(x - 24) / 24 + Math.abs(y - 12) / 12 <= 1) return 0;
  return x < 24 ? (y > 12 + x / 2 && y < 26 + x / 2 ? 1 : -1) : (y > 36 - x / 2 && y < 50 - x / 2 ? 2 : -1);
}""", """// which face of the cell's box a box pixel shows: 0 the top diamond, 1 the left side (+z), 2 the right side (+x); -1 outside.
// The art's own masks (1,274 floor tiles, 4,108 half walls): the diamond's row j spans x = 22-2j ... 25+2j (j <= 11, mirrored
// below: rows 0-22), each side face the 15 rows under it
function boxFace(X, Y) {
  if (X < 0 || X > 47) return -1;
  const f = (X < 24 ? X : 47 - X) >> 1;
  if (Y >= 11 - f && Y <= 11 + f) return 0;
  return Y >= 12 + f && Y <= 26 + f ? (X < 24 ? 1 : 2) : -1;
}""")
# the light pass's own cube (the bricks without their bake): the same rows
P.one("""    int s = max(raw & 127, 1);      // a picture with no shape is lit as a full brick
    float a = clamp((i - 24.0) / 24.0, -0.999, 0.999), lo = abs(a), hi = 2.0 - abs(a), S;
    vec3 n;
    if (above(s, a, j, hi) <= 0.0) {""", """    int s = max(raw & 63, 1);      // a picture with no shape is lit as a full brick
    float a = clamp((i - 24.0) / 24.0, -0.999, 0.999), lo = abs(a), hi = 2.0 - abs(a), S;
    vec3 n;
    if (s == 1) {   // a cube: its faces where the art draws them (the top diamond's row j spans x 22-2j ... 25+2j, the sides under it)
      int X = clamp(int(floor(i)), 0, 47), Y = int(floor(j)), f = (X < 24 ? X : 47 - X) >> 1;
      if (Y <= 11 + f) { S = clamp(j / 12.0, lo, hi); n = vec3(0.0, 1.0, 0.0); }
      else { S = hi; n = a > 0.0 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0); }
    }
    else if (above(s, a, j, hi) <= 0.0) {""")

# --- 2. darker corners from the room's cells as they are drawn. The corners were 12 probes into the cells' cubes: a wall's
#     cap or a rounded cutaway's piece drawn low in its cell sat inside its own "solid" cube and darkened itself (every wall
#     top, every arc), and the probes crossed cell borders all at once (stair-stepped bands). Now each face's four corners
#     from the three cells beside each in the air over the face (the classic smooth corner shade), blended across it; cells
#     drawn lower or thinner than their cube (caps, arcs' pieces, floors set low: bit 6 of the cells) close in no corner ---
P.one("""  // a cell's shape; a thing standing in a cell (128 and up: a chair, a lamp) is no solid for what is around it
  int shapeAt(ivec3 c) { int r = rawAt(c); return r >= 128 ? 0 : r; }""", """  // a cell's shape (bits 0-5); a thing standing in a cell (bit 7: a chair, a lamp) is no solid for what is around it; bit 6:
  // drawn lower or thinner than its cube (a wall's cap, a rounded cutaway's piece, a floor set low in its cell)
  int shapeAt(ivec3 c) { int r = rawAt(c); return r >= 128 ? 0 : r & 63; }
  // closes in a corner: a cell drawn as its solid (under the room counts; things and partly drawn cells don't)
  int aoAt(ivec3 c) { if (c.y < 0) return 1; int r = rawAt(c); return r == 0 || (r & 192) != 0 ? 0 : 1; }""")
P.one("""  float occlusion(vec3 p, vec3 n) {
    vec3 t1 = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), t2 = cross(n, t1);
    float hit = 0.0;
    for (int k = 0; k < 12; k++) {
      float fk = float(k), ct = 0.2 + 0.8 * (fk + 0.5) / 12.0, sn = sqrt(1.0 - ct * ct), ph = fk * 2.39996;
      vec3 d = (t1 * cos(ph) + t2 * sin(ph)) * sn + n * ct;
      if (solidAt(p + n * 16.0 + d * (120.0 + 260.0 * fract(fk * 0.618034)))) hit += 1.0;
    }
    return 1.0 - hit / 12.0;
  }""", """  // darker corners, the classic smooth corner shade: each corner of the face a point lies on takes the three cells beside it
  // in the air over the face (both sides closed in: the darkest), blended across the face
  float aoCorner(ivec3 A, ivec3 d1, ivec3 d2) { int s1 = aoAt(A + d1), s2 = aoAt(A + d2); return s1 + s2 == 2 ? 0.0 : float(3 - s1 - s2 - aoAt(A + d1 + d2)); }
  float faceAO(vec3 c, int ax, float sg) {   // c: the point in cells; ax: the face's axis (0 x, 1 y, 2 z), sg: its side
    vec3 q = c; q[ax] += sg * 0.06; ivec3 A = ivec3(floor(q));
    if (aoAt(A) == 1) return 1.0;   // (the air over it is a solid: nothing to tell)
    int a1 = ax == 0 ? 1 : 0, a2 = ax == 2 ? 1 : 2; ivec3 t1 = ivec3(0), t2 = ivec3(0); t1[a1] = 1; t2[a2] = 1;
    float f1 = fract(q[a1]), f2 = fract(q[a2]);
    float v = mix(mix(aoCorner(A, -t1, -t2), aoCorner(A, t1, -t2), f1), mix(aoCorner(A, -t1, t2), aoCorner(A, t1, t2), f1), f2);
    return (v + 1.2) / 4.2;
  }
  float occlusion(vec3 P, vec3 n) {   // P in world units; a turned surface (an arc, a rounded top) blends its two nearest faces'
    vec3 c = P / vec3(512.0, 256.0, 512.0), an = abs(n);
    int a0 = an.x >= an.y && an.x >= an.z ? 0 : an.y >= an.z ? 1 : 2;
    int a1 = a0 == 0 ? (an.y >= an.z ? 1 : 2) : a0 == 1 ? (an.x >= an.z ? 0 : 2) : (an.x >= an.y ? 0 : 1);
    float w0 = an[a0] * an[a0], w1 = an[a1] * an[a1], o = faceAO(c, a0, n[a0] > 0.0 ? 1.0 : -1.0);
    if (w1 > 0.04) o = (o * w0 + faceAO(c, a1, n[a1] > 0.0 ? 1.0 : -1.0) * w1) / (w0 + w1);
    return o;
  }""")
# the cells: bit 6 for a brick drawn lower or thinner than its cube
P.one("""    if (newV) V[x + 64 * (y + CUBE_Y * z)] = (e.shape & 127) | (!(e.shape >= 2 && e.shape <= 13) && (roomFx.bake === false ? brickIsThing(state.bkg, e.brick, e.shape) : blockIsThing(state.bkg, lib, grid.style, b - 1)) ? 128 : 0);""",
      """    if (newV) { const th = !(e.shape >= 2 && e.shape <= 13) && (roomFx.bake === false ? brickIsThing(state.bkg, e.brick, e.shape) : blockIsThing(state.bkg, lib, grid.style, b - 1)); V[x + 64 * (y + CUBE_Y * z)] = (e.shape & 63) | (th ? 128 : !th && e.shape === 1 && brickPartial(state.bkg, e.brick) ? 64 : 0); }""")
P.one("""function relightRoom(r, grid, sc, clut, pal) {""", """// a brick drawn lower or thinner than its cube: a wall's cap, a piece of an arc or a moulding, a small part, a floor set low
// in its cell (its cube is solid to walk on, but what is drawn of it doesn't fill it: it closes in no corner)
function brickPartial(bkg, brick) { const I = brickInfo(bkg, brick); return !!I && (I.cap || I.piece || I.small || (I.flat && I.spr.hy > 3)); }
function relightRoom(r, grid, sc, clut, pal) {""")

# --- 3. the wall shade (walls darker toward the floor in front of them) fades with how upright a surface is and takes the
#     floor in front along the way it faces, x or z or both: it was on or off at 60 degrees and took +z for anything not
#     facing +x, so a turned arc switched it on and off along its length ---
P.one("""    if (uWallGrad > 0.0 && !thing && abs(n.y) < 0.5) {
      ivec3 fc = ivec3(x, y, z) + (n.x > 0.5 ? ivec3(1, 0, 0) : ivec3(0, 0, 1));
      int fy = -1; for (int k = 0; k < 10; k++) { int yy = y - k; if (yy < 0) { fy = 0; break; } if (shapeAt(ivec3(fc.x, yy, fc.z)) != 0) { fy = yy + 1; break; } }
      if (fy >= 0) { float g = 1.0 - smoothstep(0.0, 2.4, P.y / 256.0 - float(fy)); ao *= 1.0 - uWallGrad * 0.6 * g * g; }
    }""", """    float upr = 1.0 - smoothstep(0.35, 0.75, abs(n.y));   // how upright it is
    if (uWallGrad > 0.0 && !thing && upr > 0.0) {
      float hx = n.x * n.x, hz = n.z * n.z, gs = 0.0;
      for (int sd = 0; sd < 2; sd++) {
        float wt = sd == 0 ? hx : hz; if (wt < 0.04 * (hx + hz)) continue;
        ivec3 fc = ivec3(x, y, z) + (sd == 0 ? ivec3(n.x > 0.0 ? 1 : -1, 0, 0) : ivec3(0, 0, n.z > 0.0 ? 1 : -1));
        int fy = -1; for (int k = 0; k < 10; k++) { int yy = y - k; if (yy < 0) { fy = 0; break; } if (shapeAt(ivec3(fc.x, yy, fc.z)) != 0) { fy = yy + 1; break; } }
        if (fy >= 0) { float g = 1.0 - smoothstep(0.0, 2.4, P.y / 256.0 - float(fy)); gs += wt * g * g; }
      }
      ao *= 1.0 - uWallGrad * 0.6 * upr * gs / max(hx + hz, 1e-4);
    }""")
# a surface turning away from the sun leaves its shadow gradually (it was cut off where it stopped facing it)
P.one("""    if (uShadows == 1 && nl > 0.0 && uFlk == 0) sh = softShadow(P / vec3(512.0, 256.0, 512.0) + n * vec3(0.03, 0.06, 0.03)) * actorShade(P);""",
      """    if (uShadows == 1 && nl > -0.1 && uFlk == 0) sh = mix(1.0, softShadow(P / vec3(512.0, 256.0, 512.0) + n * vec3(0.03, 0.06, 0.03)) * actorShade(P), smoothstep(-0.1, 0.12, nl));""")

# --- 4. "See: faces" shows which way each pixel faces, in colour (x red, up green, z blue), as the light takes it ---
P.one("""    if (uDebug >= 2) { fragColor = vec4(uDebug == 2 ? sh""", """    if (uDebug == 4) { fragColor = vec4(n * 0.5 + 0.5, 1.0); return; }
    if (uDebug >= 2) { fragColor = vec4(uDebug == 2 ? sh""")
P.one("""    if (roomView.see && OUT) { const v = OUT[o]; Dd[o] = Dd[o + 1] = Dd[o + 2] = v; Dd[o + 3] = 255; continue; }   // seeing the light: grey""",
      """    if (roomView.see && OUT) { const v = OUT[o]; if (roomView.see === 4) { Dd[o] = v; Dd[o + 1] = OUT[o + 1]; Dd[o + 2] = OUT[o + 2]; } else Dd[o] = Dd[o + 1] = Dd[o + 2] = v; Dd[o + 3] = 255; continue; }   // seeing the light: grey (the faces: their facing as colour)""")
P.one("""<option value="4">faces (from the bricks' cubes)</option>""", """<option value="4" title="Which way each pixel faces, as the light takes it: red toward +x (the right), green up, blue toward +z (the left)">which way surfaces face</option>""")
P.save()
