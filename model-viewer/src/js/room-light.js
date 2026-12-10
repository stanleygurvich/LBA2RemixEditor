/* --- Enhanced lighting in rooms ---
   A room is a picture of ready-drawn bricks, but every pixel knows its brick's cell, and the cell's
   collision shape (full, one of four ramps, or a ramp split along a diagonal: ReajustPos in EXTRA.CPP)
   says what solid the brick stands for. Following the iso view ray through a pixel into that solid
   gives the pixel a 3D point and a normal. From there: the light (the scene's own, the one the game
   lights its actors with indoors, or one you set), shadows by walking toward it through the room's
   cells and past the actors (as ellipsoids), and darker corners from the cells around (ambient
   occlusion). The result picks a line of the interior shading table around line 12, the one that
   leaves colours as drawn, so the bricks keep their art and every pixel is still a palette colour. */
const roomShapeH = (s, u, w) => {   // the solid's height (0–1 of a level) at u, w (0–1 of the cell along x, z)
  switch (s) {
    case 2: return u; case 3: return w; case 4: return 1 - w; case 5: return 1 - u;
    case 6: return Math.max(u, w); case 7: return 1 - Math.min(u, w); case 10: return Math.min(u, w); case 11: return 1 - Math.max(u, w);
    case 8: return 1 - u > w ? 1 - w : u; case 9: return 1 - u > w ? 1 - u : w;
    case 12: return 1 - u > w ? u : 1 - w; case 13: return 1 - u > w ? w : 1 - u;
    default: return 1;
  }
};
const ROOM_LIGHT_FRAG = /* glsl */`
  precision highp float; precision highp int;
  uniform sampler2D uIn, uClut; uniform highp sampler3D uVox; uniform vec2 uBox; uniform vec3 uSun, uSunRef;
  uniform float uAmbient, uBaked, uDitherPx, uAO; uniform int uDither, uShadows, uNeutral, uActN;
  uniform vec4 uAct[48]; uniform float uActH[48];
  uniform int uLampN; uniform vec4 uLamp[64]; uniform float uLampPow, uMain; uniform float uLampK[64]; uniform float uLampBlk[64]; uniform vec3 uLampCol[64]; uniform int uFlk, uDeltaOut, uFlkE; uniform vec4 uFlkS; uniform sampler2D uFlkTex;   // the flicker's passes
  uniform float uRelief, uEdge, uHiK, uShine; uniform int uHiLamp; uniform vec3 uHiCol;   // the art's shape, and its highlights   // uLampK: each lamp's own intensity
  uniform int uPass; uniform sampler2D uDepth, uTone; uniform vec2 uSize; uniform float uContactK;
  uniform sampler2D uBlk; float gBlk = -1.0; uniform float uSoft, uWallGrad; uniform int uWallShadows;
  // the shape baked from each brick's own picture (uBake, see brickBake): RG its normal (octahedral), B its depth along the
  // view in its cell (S, 0–2), A flags: bits 0–1 the distance to its own silhouette (1, 2, 3+; 0: no brick), bit 2 an outline
  // pixel, bit 3 a piece or a thing (not a plain face), bits 4–7 its sides open to the air (right, left, down, up)
  uniform sampler2D uBake; uniform int uUseBake;
  uniform sampler2D uField; uniform float uCurve;
  // the room's field at a point (in cells): its 8 nearest cells' slopes, blended
  vec3 fieldAt(vec3 c) {
    vec3 b = c - 0.5, f = fract(b); ivec3 i0 = ivec3(floor(b)); vec3 acc = vec3(0.0);
    for (int k = 0; k < 8; k++) {
      ivec3 q = clamp(i0 + ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1), ivec3(0), ivec3(63, ${CUBE_Y - 1}, 63));
      vec3 t = vec3((k & 1) == 1 ? f.x : 1.0 - f.x, ((k >> 1) & 1) == 1 ? f.y : 1.0 - f.y, ((k >> 2) & 1) == 1 ? f.z : 1.0 - f.z);
      vec4 v = texelFetch(uField, ivec2(q.x, q.y + ${CUBE_Y} * q.z), 0);
      acc += (v.rgb * 2.0 - 1.0) * v.a * t.x * t.y * t.z;
    }
    return acc;
  }
  vec3 octDec(vec2 e) {
    vec2 v = e * 2.0 - 1.0; vec3 n = vec3(v.x, 1.0 - abs(v.x) - abs(v.y), v.y);
    if (n.y < 0.0) n.xz = (1.0 - abs(n.zx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.z >= 0.0 ? 1.0 : -1.0);
    return normalize(n);
  }
  int bakeFlags(ivec2 q) { return uUseBake == 1 ? int(texelFetch(uBake, q, 0).a * 255.0 + 0.5) : 0; }
  uniform sampler2D uShadowTex; uniform int uShTex;   // the sun's shadows as kept (pass 6)
  uniform sampler2D uHiTex, uPalTex, uLutOf; uniform int uHasHi, uSee; uniform float uCapL, uKL, uTintK, uSwing[64]; uniform vec3 uLampColN[64];   // pass 5: the colours
  uniform sampler2D uLightTex; uniform int uRelight; uniform float uBlurR; uniform int uDebug;   // uDebug: 1 light, 2 shadows, 3 corners, 4 faces   // pass 2: the light's change, smoothed; faces shaded by the sun or not   // the block this pixel is part of: its own parts don't shade it
  out vec4 fragColor;
  int rawAt(ivec3 c) {
    if (c.x < 0 || c.y < 0 || c.z < 0 || c.x >= 64 || c.y >= 25 || c.z >= 64) return 0;
    return int(texelFetch(uVox, c, 0).r * 255.0 + 0.5);
  }
  // a cell's shape (bits 0-5); a thing standing in a cell (bit 7: a chair, a lamp) is no solid for what is around it; bit 6:
  // drawn lower or thinner than its cube (a wall's cap, a rounded cutaway's piece, a floor set low in its cell)
  int shapeAt(ivec3 c) { int r = rawAt(c); return r >= 128 ? 0 : r & 63; }
  // closes in a corner: a cell drawn as its solid (under the room counts; things and partly drawn cells don't)
  int aoAt(ivec3 c) { if (c.y < 0) return 1; int r = rawAt(c); return r == 0 || (r & 192) != 0 ? 0 : 1; }
  float shapeH(int s, float u, float w) {
    if (s == 2) return u; if (s == 3) return w; if (s == 4) return 1.0 - w; if (s == 5) return 1.0 - u;
    if (s == 6) return max(u, w); if (s == 7) return 1.0 - min(u, w); if (s == 10) return min(u, w); if (s == 11) return 1.0 - max(u, w);
    bool d = 1.0 - u > w;
    if (s == 8) return d ? 1.0 - w : u; if (s == 9) return d ? 1.0 - u : w;
    if (s == 12) return d ? u : 1.0 - w; if (s == 13) return d ? w : 1.0 - u;
    return 1.0;
  }
  bool solidAt(vec3 q) {
    vec3 c = q / vec3(512.0, 256.0, 512.0);
    if (c.y < 0.0) return true;
    ivec3 ci = ivec3(floor(c)); int s = shapeAt(ci);
    if (s == 0) return false; if (s == 1 || s > 13) return true;
    vec3 f = c - vec3(ci); return f.y < shapeH(s, f.x, f.z);
  }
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
  // Shadows from the finished picture itself, so they take the sprites' outlines (a chair's legs, a lamp's
  // pole), not their collision boxes. Pass 0 stores each pixel's depth along the view, cx + cz in cells
  // (it grows toward the viewer); a point is hidden when what is drawn at its pixel stands just in front of it.
  vec2 isoOf(vec3 c) { return vec2(24.0 * (c.x - c.z) + ${ISO_OX}.0 + 24.0, 12.0 * (c.x + c.z) - 15.0 * c.y + ${ISO_OY}.0 + 15.0); }
  bool hidden(vec3 c, bool walls, float lb) {
    vec2 q = isoOf(c) - uBox;
    if (q.x < 0.0 || q.y < 0.0 || q.x >= uSize.x || q.y >= uSize.y) return false;
    vec4 t = texelFetch(uDepth, ivec2(q), 0);
    if (!walls && t.a < 0.5) return false;   // only things cast sun shadows (walls and floors darken by their corners instead)
    if (gBlk >= 0.0 && abs(t.b - gBlk) < 0.5 / 255.0) return false;   // the same block (an arch's pieces, a chair's seat and back) doesn't shade itself
    if (lb >= 0.0 && abs(t.b - lb) < 0.5 / 255.0) return false;   // nor the lamp's own fixture its light (a bulb inside its shade)
    float d = (t.r + t.g / 255.0) * 128.0;
    float dd = d - (c.x + c.z);
    return d > 0.0 && dd > 0.12 && dd < 1.4;
  }
  // toward the sun, a pixel's step at first and then longer, until off the picture or above the room
  float spriteShadow(vec3 c, vec3 L) {
    float st = 1.0 / max(length(vec2(24.0 * (L.x - L.z), 12.0 * (L.x + L.z) - 15.0 * L.y)), 1e-3), t = st;
    for (int k = 0; k < 96; k++) {
      vec3 q = c + L * t; vec2 r = isoOf(q) - uBox;
      if (q.y > 25.0 || t > 48.0 || r.x < 0.0 || r.y < 0.0 || r.x >= uSize.x || r.y >= uSize.y) return 1.0;
      if (hidden(q, uWallShadows == 1, -1.0)) return 0.0;
      t += st; st *= 1.035;
    }
    return 1.0;
  }
  // soft shadows: several rays spread around the light's direction (the further a shadow falls, the softer its edge)
  float softShadow(vec3 c) {
    vec3 L0 = normalize(uSun / vec3(512.0, 256.0, 512.0));   // in cells, so t counts cells
    if (uSoft <= 0.0) return spriteShadow(c, L0);
    vec3 t1 = normalize(cross(L0, abs(L0.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), t2 = cross(L0, t1);
    float sum = 0.0, rot = bayer4() * 6.2832;
    for (int k = 0; k < 6; k++) {
      float a = rot + float(k) * 1.0472, rr = uSoft * 0.3 * (0.35 + 0.65 * fract(float(k) * 0.618034 + bayer4()));
      sum += spriteShadow(c, normalize(L0 + (t1 * cos(a) + t2 * sin(a)) * rr));
    }
    return sum / 6.0;
  }
  // toward a lamp, stopping short of the lamp's own picture
  float lampSeen(vec3 c, vec3 lc, float lb) {
    vec3 d = lc - c; float len = length(d * vec3(1.0, 0.5, 1.0));
    for (int k = 1; k < 16; k++) {
      float f = float(k) / 16.0;
      if ((1.0 - f) * len < 0.55) break;
      if (hidden(c + d * f, true, lb)) return 0.0;
    }
    return 1.0;
  }
  // the actors as upright ellipsoids, with a soft edge
  float actorShade(vec3 p) {
    float lit = 1.0;
    for (int i = 0; i < 48; i++) {
      if (i >= uActN) break;
      vec3 k = vec3(1.0, uAct[i].w / uActH[i], 1.0), o = (p - uAct[i].xyz) * k, d = uSun * k;
      float t = -dot(o, d) / dot(d, d);
      if (t <= 0.0) continue;
      lit = min(lit, smoothstep(0.65 - 0.45 * uSoft, 1.0 + 0.15 * uSoft, length(o + d * t) / uAct[i].w));
    }
    return lit;
  }
  // darker corners, the classic smooth corner shade: each corner of the face a point lies on takes the three cells beside it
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
  }
  int gLampBest = -1; float gLampBestG = 0.0;   // the lamp giving most of a pixel's lamp light
  bool gLavaPx = false;   // a lava pixel: lava's own light (lamps marked -2) leaves it out
  // the view's directions in the world: toward the viewer, the screen's right and up
  const vec3 VIEW_N = vec3(0.6155, 0.4924, 0.6155), SCR_R = vec3(0.7071, 0.0, -0.7071), SCR_U = vec3(-0.3482, 0.8704, -0.3482);
  int gC0 = -1;   // the colour of the pixel whose relief is read
  uniform float uRim;   // how strongly the edges of objects catch the lamps' light (pass 4)
  float toneAtPx(ivec2 q, float t0) {
    if (q.x < 0 || q.y < 0 || q.x >= int(uSize.x) || q.y >= int(uSize.y)) return t0;
    vec4 a = texelFetch(uIn, q, 0); if (a.g + a.b + a.a <= 0.0) return t0;   // the air: as flat as here
    if ((bakeFlags(q) & 4) != 0) return t0;   // an outline pixel: as the air, for the relief
    int c1 = int(a.r * 255.0 + 0.5);
    if (gC0 >= 0 && (c1 >> 4) == (gC0 >> 4) && abs(c1 - gC0) <= 1) return t0;   // the next step of the same ramp: banding, not a bump
    return texelFetch(uTone, ivec2(c1, 0), 0).r;
  }
  float depthAtPx(ivec2 q) {
    if (q.x < 0 || q.y < 0 || q.x >= int(uSize.x) || q.y >= int(uSize.y)) return -1.0;
    vec4 d = texelFetch(uDepth, q, 0); return d.r + d.g <= 0.0 ? -1.0 : (d.r + d.g / 255.0) * 128.0;
  }
  // a piece or a thing (bake flag 3) within 2 px of its own silhouette turns outward, up to ~60° at the rim (the study's
  // pillow): toward each side open in its picture (its own open bits, or its neighbour's toward the air), but only where
  // the room is open there too: nothing drawn, or another object lying behind. The next piece of the same object (a
  // moulding's next cell, an arch's other half) is no edge, so it doesn't round off there
  vec3 pillowAt(ivec2 px, vec3 n0, int fl) {
    int D = fl & 3; if (D == 0 || D > 2 || (fl & 8) == 0) return n0;
    float b0 = texelFetch(uBlk, px, 0).r, d0 = depthAtPx(px); vec2 o = vec2(0.0);
    for (int k = 0; k < 4; k++) {
      ivec2 dir = k == 0 ? ivec2(1, 0) : k == 1 ? ivec2(-1, 0) : k == 2 ? ivec2(0, 1) : ivec2(0, -1);
      int f1 = D == 1 ? fl : bakeFlags(px + dir);
      if ((f1 & (16 << k)) == 0) continue;
      ivec2 q = px + dir * D; float dq = depthAtPx(q);
      if (dq < 0.0 || (abs(texelFetch(uBlk, q, 0).r - b0) >= 0.5 / 255.0 && d0 - dq > 0.35)) o += vec2(dir);
    }
    if (dot(o, o) < 0.01) return n0;
    o = normalize(o); float t = D == 1 ? 0.83 : 0.5;
    return normalize(n0 * sqrt(1.0 - 0.75 * t * t) + normalize(o.x * SCR_R - o.y * SCR_U) * 0.87 * t);
  }
  // a pixel's direction from the art: bright reads as raised (its slope tilts it), and near its outline it turns outward
  vec3 artNormal(ivec2 px, vec3 nGeo, bool thing, float t0) {
    float a00 = toneAtPx(px + ivec2(-1, -1), t0), a10 = toneAtPx(px + ivec2(0, -1), t0), a20 = toneAtPx(px + ivec2(1, -1), t0);
    float a01 = toneAtPx(px + ivec2(-1, 0), t0), a21 = toneAtPx(px + ivec2(1, 0), t0);
    float a02 = toneAtPx(px + ivec2(-1, 1), t0), a12 = toneAtPx(px + ivec2(0, 1), t0), a22 = toneAtPx(px + ivec2(1, 1), t0);
    float gx = (a20 + 2.0 * a21 + a22) - (a00 + 2.0 * a01 + a02), gy = (a02 + 2.0 * a12 + a22) - (a00 + 2.0 * a10 + a20);
    vec2 e = vec2(0.0);
    if (uEdge > 0.0 && uUseBake == 2) {
      int f0 = bakeFlags(px);
      if ((f0 & 3) == 1) {
        float d0 = depthAtPx(px), b0 = texelFetch(uBlk, px, 0).r;
        for (int k = 0; k < 4; k++) {
          if ((f0 & (16 << k)) == 0) continue;
          ivec2 dir = k == 0 ? ivec2(1, 0) : k == 1 ? ivec2(-1, 0) : k == 2 ? ivec2(0, 1) : ivec2(0, -1);
          ivec2 q = px + dir; float dq = depthAtPx(q);
          if (dq < 0.0) { e += vec2(dir); continue; }   // nothing drawn there
          if (abs(texelFetch(uBlk, q, 0).r - b0) < 0.5 / 255.0) continue;   // the same object: a seam, never an edge
          if (d0 - dq > 0.35) e += vec2(dir);   // it lies behind: this is the front
        }
        e *= 1.6;   // one pixel of rim (the old probe spread it over three)
      }
    } else if (uEdge > 0.0) {
      float d0 = depthAtPx(px);
      for (int k = 0; k < 8; k++) {
        ivec2 dir = k == 0 ? ivec2(1, 0) : k == 1 ? ivec2(-1, 0) : k == 2 ? ivec2(0, 1) : k == 3 ? ivec2(0, -1) : k == 4 ? ivec2(1, 1) : k == 5 ? ivec2(-1, 1) : k == 6 ? ivec2(1, -1) : ivec2(-1, -1);
        for (int st = 1; st <= 3; st++) {
          float dq = depthAtPx(px + dir * st);
          if (dq < 0.0 || d0 - dq > 0.35) { e += normalize(vec2(dir)) * (1.0 - float(st - 1) / 3.0); break; }
        }
      }
    }
    vec2 g = vec2(-gx, gy) * uRelief * 1.2 + vec2(e.x, -e.y) * uEdge * 0.45;
    return normalize((thing ? VIEW_N : nGeo) + g.x * SCR_R + g.y * SCR_U);
  }
  // an object's edge for its rim light: open past it (nothing drawn, or another object lying behind; never the same object)
  bool rimOpen(ivec2 q, float d0, float b0, int xz0) {
    float dq = depthAtPx(q); if (dq < 0.0) return true;
    if (abs(texelFetch(uBlk, q, 0).r - b0) < 0.5 / 255.0 || d0 - dq <= 0.35) return false;
    vec4 tq = texelFetch(uIn, q, 0); int cq = int(tq.g * 255.0 + 0.5) + (int(tq.b * 255.0 + 0.5) << 8) + (int(tq.a * 255.0 + 0.5) << 16) - 1;
    if (cq >= 0 && cq / 25 == xz0) return false;   // the cell under or over it: where it stands (a lamp on a table, a wall's cap on the wall: their pictures' depths needn't agree)
    if (d0 - dq > 1.0) return true;
    // just behind, only a plain wall or floor: another object's piece there is part of the same build (a cut wall's end
    // and the moulding it meets)
    return texelFetch(uDepth, q, 0).a < 0.5 && (bakeFlags(q) & 8) == 0;
  }
  bool rimOutline(ivec2 q) {
    if (q.x < 0 || q.y < 0 || q.x >= int(uSize.x) || q.y >= int(uSize.y)) return false;
    if (uUseBake != 1 && texelFetch(uBlk, q, 0).r * 255.0 <= 231.5) return false;   // (bricks' flags only with their shape)
    return (int(texelFetch(uBake, q, 0).a * 255.0 + 0.5) & 4) != 0;
  }
  // the screen direction an object's edge faces near a pixel (xy), and how far in from it the pixel lies (z: 1 its outermost
  // pixel, or the one just inside its outline; up to 5; 0: no edge that near)
  vec3 rimDir(ivec2 px, int xz0) {
    float d0 = depthAtPx(px), b0 = texelFetch(uBlk, px, 0).r, dm = 99.0; vec2 o = vec2(0.0);
    for (int k = 0; k < 8; k++) {
      ivec2 dir = k == 0 ? ivec2(1, 0) : k == 1 ? ivec2(-1, 0) : k == 2 ? ivec2(0, 1) : k == 3 ? ivec2(0, -1) : k == 4 ? ivec2(1, 1) : k == 5 ? ivec2(-1, 1) : k == 6 ? ivec2(1, -1) : ivec2(-1, -1);
      bool ol = k < 4 && rimOutline(px + dir);   // (a dark outline between: counted from inside it)
      for (int st = 1; st <= 6; st++) if (rimOpen(px + dir * st, d0, b0, xz0)) {
        if (k < 4) dm = min(dm, float(ol && st > 1 ? st - 1 : st));
        o += normalize(vec2(dir)) * (1.0 - float(st - 1) / 6.0); break;   // (read over a few pixels around, so it turns evenly along a curve or a slant)
      }
    }
    return dm <= 5.0 && dot(o, o) > 0.01 ? vec3(normalize(o), dm) : vec3(0.0);
  }
  // lamps: a pool of light around each, fading to nothing at its reach, brighter on what faces it
  uniform sampler2D uWinOf; uniform float uDay; uniform vec3 uDayDir;   // daylight: the window blocks (by block + 1), its strength (0: none), the way toward the sky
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
    return uDay * 1.6 * clamp(f * 1.2, 0.0, 1.0) * sum / 4.0;
  }
  float lampLight(vec3 P, vec3 n) {
    float sum = 0.0; vec3 W = vec3(512.0, 256.0, 512.0), c = P / W + n * vec3(0.03, 0.06, 0.03);
    for (int i = 0; i < 64; i++) {
      if (i >= uLampN) break;
      vec3 d = uLamp[i].xyz - P; float dist = length(d), f = 1.0 - dist / uLamp[i].w;
      if (f <= 0.0 || (gLavaPx && uLampBlk[i] < -1.5)) continue;
      float g = f * f * clamp(dot(n, d / max(dist, 1.0)) * 0.75 + 0.25, 0.0, 1.0);
      if (g > 0.004 && uShadows == 1) g *= lampSeen(c, uLamp[i].xyz / W, uLampBlk[i]);
      float gk = g * uLampK[i]; sum += gk; if (gk > gLampBestG) { gLampBestG = gk; gLampBest = i; }
    }
    return sum * uLampPow * 1.6;
  }
  // along the view ray through a pixel: u − w = a, S = u + w, v = 1 − (j − 12 S) / 15; v − h only grows toward the viewer
  float above(int s, float a, float j, float S) { return 1.0 - (j - 12.0 * S) / 15.0 - shapeH(s, (S + a) * 0.5, (S - a) * 0.5); }
  void main() {
    ivec2 px = ivec2(gl_FragCoord.xy);
    vec4 tin = texelFetch(uIn, px, 0);
    int c = int(tin.r * 255.0 + 0.5);
    if (uPass == 5) {   // the picture's colours from the light pass (uLightTex: the shaded colour, light level, lamps' share, lamp)
      if (tin.g + tin.b + tin.a <= 0.0) { fragColor = vec4(0.0); return; }   // (no brick, no sprite object: clear)
      vec4 lo = texelFetch(uLightTex, px, 0);
      if (uSee > 0) { fragColor = uSee == 4 ? vec4(lo.rgb, 1.0) : vec4(lo.rrr, 1.0); return; }   // seeing the light: grey (the faces: their facing)
      int li = int(lo.a * 255.0 + 0.5) - 1;
      float t0 = texelFetch(uTone, ivec2(c, 0), 0).r, dL = uKL * (0.35 + 2.6 * t0 * (1.0 - t0)) * float(int(lo.b * 255.0 + 0.5)) * (4.0 / 255.0);
      if (li >= 0 && dL * uSwing[li] > 0.12) { fragColor = vec4(lo.g, lo.b, lo.a, 254.0 / 255.0); return; }   // a flickering lamp's: its light, lit on the CPU
      float bk = texelFetch(uBlk, px, 0).r * 255.0; int lut = bk > 231.5 ? 0 : int(texelFetch(uLutOf, ivec2(int(bk + 0.5), 0), 0).r * 255.0 + 0.5);
      vec3 col = texelFetch(uPalTex, ivec2(int(lo.r * 255.0 + 0.5), lut), 0).rgb * 255.0;
      float Lf = float(int(lo.g * 255.0 + 0.5)) * (24.0 / 255.0), over = Lf > uCapL ? (Lf - uCapL) / 12.0 : 0.0;
      if (li >= 0) { vec3 lc = uLampColN[li]; float t = min(dL / 12.0, 1.0) * uTintK; col *= (vec3(1.0 - t) + t * lc) * (vec3(1.0) + over * lc); }
      else if (over > 0.0) col *= 1.0 + over;
      if (uHasHi == 1) col += floor(texelFetch(uHiTex, px, 0).rgb * 255.0 + 0.5);
      fragColor = vec4(min(col, vec3(255.0)) / 255.0, 1.0); return;
    }
    if (uPass == 3) {   // the flicker's steps: the light with the lamps' share scaled by uFlkS, a step's colour in each channel
      vec4 dc = texelFetch(uDepth, px, 0); float d0 = (dc.r + dc.g / 255.0) * 128.0;
      float sum = 0.0, lsum = 0.0, wsum = 0.0; int R = int(uBlurR);
      for (int yy = -6; yy <= 6; yy++) for (int xx = -6; xx <= 6; xx++) {
        if (abs(xx) > R || abs(yy) > R) continue;
        ivec2 q = px + ivec2(xx, yy); if (q.x < 0 || q.y < 0 || q.x >= int(uSize.x) || q.y >= int(uSize.y)) continue;
        vec4 dq = texelFetch(uDepth, q, 0); if (dq.r + dq.g <= 0.0) continue;
        float dz = (dq.r + dq.g / 255.0) * 128.0 - d0, r2 = float(xx * xx + yy * yy);
        float wgt = exp(-r2 / (0.6 * float(R * R) + 0.6)) * exp(-dz * dz / 0.06);
        vec4 lq = texelFetch(uLightTex, q, 0); sum += ((lq.r + lq.g / 255.0) * 2.0 - 1.0) * wgt;
        vec4 fq = texelFetch(uFlkTex, q, 0); lsum += (fq.r + fq.g / 255.0) * 4.0 * wgt; wsum += wgt;
      }
      float dl = wsum > 0.0 ? sum / wsum : 0.0, lm = wsum > 0.0 ? lsum / wsum : 0.0;
      float tone3 = texelFetch(uTone, ivec2(c, 0), 0).r, wt3 = 0.35 + 2.6 * tone3 * (1.0 - tone3);
      vec4 o = vec4(0.0);
      for (int k = 0; k < 4; k++) {
        float L3 = float(uNeutral) + 15.0 * (1.0 - uBaked) * (dl + (uFlkS[k] - 1.0) * lm) * wt3;
        int l3 = int(floor(clamp(min(L3, float(uNeutral)), 0.0, 15.0) + (uDither == 1 ? ditherT(min(L3, float(uNeutral))) : 0.5)));
        o[k] = uFlkE == 1 ? clamp((L3 - float(uNeutral)) / 8.0, 0.0, 1.0) : texelFetch(uClut, ivec2(c, min(l3, 15)), 0).r;   // the colour, or the light past it
      }
      fragColor = o; return;
    }
    if (uPass == 2) {
      vec4 dc = texelFetch(uDepth, px, 0); float d0 = (dc.r + dc.g / 255.0) * 128.0;
      float sum = 0.0, wsum = 0.0; int R = int(uBlurR);
      for (int yy = -6; yy <= 6; yy++) for (int xx = -6; xx <= 6; xx++) {
        if (abs(xx) > R || abs(yy) > R) continue;
        ivec2 q = px + ivec2(xx, yy); if (q.x < 0 || q.y < 0 || q.x >= int(uSize.x) || q.y >= int(uSize.y)) continue;
        vec4 dq = texelFetch(uDepth, q, 0); if (dq.r + dq.g <= 0.0) continue;   // no brick there
        float dz = (dq.r + dq.g / 255.0) * 128.0 - d0, r2 = float(xx * xx + yy * yy);
        float wgt = exp(-r2 / (0.6 * float(R * R) + 0.6)) * exp(-dz * dz / 0.06);
        vec4 lq = texelFetch(uLightTex, q, 0); sum += ((lq.r + lq.g / 255.0) * 2.0 - 1.0) * wgt; wsum += wgt;
      }
      float dl = wsum > 0.0 ? sum / wsum : 0.0;
      if ((bakeFlags(px) & 4) != 0) dl = min(dl, 0.0);   // smoothed light from around doesn't lift an outline either
      if (uDebug == 1) { fragColor = vec4(clamp((float(uNeutral) + 15.0 * (1.0 - uBaked) * dl) / 15.0, 0.0, 1.0), 0.0, 0.0, 1.0); return; }
      float tone2 = texelFetch(uTone, ivec2(c, 0), 0).r, wt2 = 0.35 + 2.6 * tone2 * (1.0 - tone2);
      float L2 = float(uNeutral) + 15.0 * (1.0 - uBaked) * dl * wt2;
      int line2 = int(floor(clamp(min(L2, float(uNeutral)), 0.0, 15.0) + (uDither == 1 ? ditherT(min(L2, float(uNeutral))) : 0.5)));   // the table up to the drawn line
      { vec4 own = texelFetch(uLightTex, px, 0); fragColor = vec4(texelFetch(uClut, ivec2(c, min(line2, 15)), 0).r, clamp(L2 / 24.0, 0.0, 1.0), own.b, own.a); } return;   // its colour, light level, the lamps' share and lamp
    }
    int cell = int(tin.g * 255.0 + 0.5) + (int(tin.b * 255.0 + 0.5) << 8) + (int(tin.a * 255.0 + 0.5) << 16) - 1;
    if (cell < 0) { fragColor = uPass == 0 || uPass == 4 ? vec4(0.0) : vec4(tin.r, 0.0, 0.0, 1.0); return; }
    int y = cell % 25, xz = cell / 25, x = xz % 64, z = xz / 64;
    gBlk = texelFetch(uBlk, px, 0).r;
    gLavaPx = gBlk * 255.0 < 231.5 && texelFetch(uLutOf, ivec2(int(gBlk * 255.0 + 0.5), 0), 0).g > 0.5;
    bool isAct = gBlk * 255.0 > 231.5;   // a sprite object's pixel (roomActorLayer)
    vec2 iso = uBox + vec2(px) + 0.5;
    float i = iso.x - (24.0 * float(x - z) + ${ISO_OX}.0), j = iso.y - (12.0 * float(x + z) - 15.0 * float(y) + ${ISO_OY}.0);
    int raw = rawAt(ivec3(x, y, z)); bool thing = raw >= 128 && !isAct;
    int s = max(raw & 63, 1);      // a picture with no shape is lit as a full brick
    float a = clamp((i - 24.0) / 24.0, -0.999, 0.999), lo = abs(a), hi = 2.0 - abs(a), S;
    vec3 n;
    if (s == 1) {   // a cube: its faces where the art draws them (the top diamond's row j spans x 22-2j ... 25+2j, the sides under it)
      int X = clamp(int(floor(i)), 0, 47), Y = int(floor(j)), f = (X < 24 ? X : 47 - X) >> 1;
      if (Y <= 11 + f) { S = clamp(j / 12.0, lo, hi); n = vec3(0.0, 1.0, 0.0); }
      else { S = hi; n = a > 0.0 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0); }
    }
    else if (above(s, a, j, hi) <= 0.0) { S = hi; n = a > 0.0 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0); }   // leaves through a side
    else if (above(s, a, j, lo) > 0.0) { S = lo; n = vec3(0.0, 1.0, 0.0); }   // drawn above its solid: lit as a top
    else {
      for (int k = 0; k < 14; k++) { float m = 0.5 * (lo + hi); if (above(s, a, j, m) > 0.0) hi = m; else lo = m; }
      S = lo;
      float u = (S + a) * 0.5, w = (S - a) * 0.5, e = 0.02;
      float hu = (shapeH(s, u + e, w) - shapeH(s, u - e, w)) / (2.0 * e), hw = (shapeH(s, u, w + e) - shapeH(s, u, w - e)) / (2.0 * e);
      n = normalize(vec3(-0.5 * hu, 1.0, -0.5 * hw));   // a level is 256 high, a cell 512 wide
    }
    // a face against a solid neighbour can't be the one seen (thin walls are drawn inside full cells): take the next one out
    if ((n.x > 0.5 && shapeAt(ivec3(x + 1, y, z)) != 0) || (n.z > 0.5 && shapeAt(ivec3(x, y, z + 1)) != 0)) { S = clamp(j / 12.0, abs(a), 2.0 - abs(a)); n = vec3(0.0, 1.0, 0.0); }   // kept inside its cell
    else if (n.y > 0.99 && shapeAt(ivec3(x, y + 1, z)) != 0) { S = 2.0 - abs(a); n = a > 0.0 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0); }
    // a thing in its cell (a chair, a lamp): one light over all of it, as if facing the viewer, so the cube's faces don't cut
    // across its picture (its own drawn shading is kept)
    if (thing) n = VIEW_N;
    vec4 bk = texelFetch(uBake, px, 0); int bfl = uUseBake == 1 || isAct ? int(bk.a * 255.0 + 0.5) : 0;
    bool baked = (bfl & 3) != 0 && (isAct || ((s < 2 || s > 13) && !thing)), outline = (bfl & 4) != 0;   // a thing keeps its one light (as without)
    if ((bfl & 3) != 0 && (s < 2 || s > 13) && thing) S = bk.b * 4.0;   // but sits on its plane (shadows, edges)
    if (baked) {
      n = octDec(bk.rg); S = bk.b * 4.0;   // its plane may carry on past its cell (a moulding, a wall)
      if ((bfl & 8) != 0 && uCurve > 0.0) {   // a piece of an arch or a curve: turned as the room's walls turn there
        float u1 = (S + a) * 0.5, w1 = (S - a) * 0.5, v1 = 1.0 - (j - 12.0 * S) / 15.0;
        vec3 fg = fieldAt(vec3(float(x) + u1, float(y) + v1, float(z) + w1));
        float m = length(fg); if (m > 0.02) n = normalize(n + fg / m * uCurve * smoothstep(0.02, 0.25, m));
      }
    }
    float u = (S + a) * 0.5, w = (S - a) * 0.5, v = 1.0 - (j - 12.0 * S) / 15.0;
    if (uPass == 0) {   // this pixel's depth, packed into four bytes
      float dp = clamp((float(x) + u + float(z) + w) / 128.0, 0.0, 1.0), hiB = floor(dp * 255.0) / 255.0;
      fragColor = vec4(hiB, fract(dp * 255.0), texelFetch(uBlk, px, 0).r, thing || isAct ? 1.0 : 0.0); return;   // depth in two bytes, its block, whether a thing
    }
    vec3 P = vec3((float(x) + u) * 512.0, (float(y) + v) * 256.0, (float(z) + w) * 512.0);
    if (uPass == 6) { float s6 = 1.0; if (uShadows == 1 && dot(n, uSun) > -0.1) s6 = softShadow(P / vec3(512.0, 256.0, 512.0) + n * vec3(0.03, 0.06, 0.03)); fragColor = vec4(s6, 0.0, 0.0, 1.0); return; }   // the sun's shadows, kept
    float tone0 = texelFetch(uTone, ivec2(c, 0), 0).r; gC0 = c;
    vec3 nL = (uRelief > 0.0 || uEdge > 0.0) && !outline ? artNormal(px, n, thing && !baked, tone0) : n;   // the art's shape, for the light
    if (uPass == 4) {   // the highlights, all at once: the main light's and every lamp's shine on the art's bumps and edges (more than its flat surface gets), each in its colour
      vec3 nB = n, hc = vec3(0.0), rc = vec3(0.0), W = vec3(512.0, 256.0, 512.0); float m = smoothstep(0.1, 0.45, tone0);   // dark crevices don't shine
      float hk = outline ? 0.0 : m * uHiK;   // (an outline takes none)
      if (uRim > 0.0 && !outline && uLampN > 0 && uLampPow > 0.0 && (thing || isAct || (bfl & 8) != 0)) {   // the lamps' rim light, along an object's edge facing each
        vec3 rd = rimDir(px, xz);
        if (rd.z > 0.0) {
          vec2 o = rd.xy; float wf = pow(0.7, rd.z - 1.0);   // (fading gently inward from the edge)
          vec3 eN = normalize(o.x * SCR_R - o.y * SCR_U); float rA = 0.0; vec3 rT = vec3(0.0), rL = vec3(0.0);
          for (int i = 0; i < 64; i++) {
            if (i >= uLampN) break;
            vec4 Lm = uLamp[i]; vec3 dv = Lm.xyz - P; float dist = length(dv), f = 1.0 - dist / (2.0 * Lm.w);   // (a glint on an edge carries further than the lamp's pool)
            if (f <= 0.0 || abs(gBlk - uLampBlk[i]) < 0.5 / 255.0) continue;   // (nor on the lamp's own fixture: its art is drawn lit)
            float g = smoothstep(0.15, 0.7, dot(eN, dv / max(dist, 1.0))) * 0.6 * (1.0 - exp(-2.2 * f * sqrt(f))) * uLampK[i] * uLampPow;   // (easing off close by: no white lines beside a lamp)
            if (g * uRim * wf < 0.004) continue;
            if (uShadows == 1) g *= lampSeen(P / W + eN * vec3(0.04, 0.08, 0.04), Lm.xyz / W, uLampBlk[i]);
            rA += g; rT += (0.55 + 0.45 * uLampCol[i]) * g; rL += uLampCol[i] * g;   // (toward a bright cream of the lamp's colour)
          }
          if (rA > 0.0) {   // each pixel of the line taken the same way toward that colour, whatever its own, so it reads as one clean line
            float bk4 = gBlk * 255.0; int lut4 = bk4 > 231.5 ? 0 : int(texelFetch(uLutOf, ivec2(int(bk4 + 0.5), 0), 0).r * 255.0 + 0.5);
            vec3 base = texelFetch(uPalTex, ivec2(c, lut4), 0).rgb;
            float ra = min(rA * uRim * 1.2, 0.85);
            rc = min(base * (rL / rA) * ra * wf * 1.1, max(rT / rA - base, 0.0));   // lit in its own colour, fading inward (never past the cream)
            if (rd.z < 1.5) rc += max(rT / rA - base, 0.0) * ra * 0.25;   // (and a faint line on the edge itself)
          }
        }
      }
      if (hk <= 0.004) { fragColor = vec4(clamp(rc, 0.0, 1.0), 1.0); return; }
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
        if (f <= 0.0 || (gLavaPx && uLampBlk[i] < -1.5)) continue;
        vec3 Ld = dv / max(dist, 1.0); float d = max(dot(nL, Ld), 0.0), d0 = max(dot(nB, Ld), 0.0);
        float hl = max(0.0, pow(d, uShine) - 0.9 * pow(d0, uShine)) * f * f;
        if (hl * uLampK[i] * uLampPow * 2.2 <= lim) continue;
        if (uShadows == 1) hl *= lampSeen(P / W + n * vec3(0.03, 0.06, 0.03), Lm.xyz / W, uLampBlk[i]);
        hc += uLampCol[i] * hl * uLampK[i] * uLampPow * 2.2;
      }
      fragColor = vec4(clamp(hc * hk + rc, 0.0, 1.0), 1.0); return;
    }
    float nl = max(dot(nL, uSun), 0.0), sh = 1.0;
    float nG = dot(n, uSun);   // (its own facing: the art's bumps don't decide where shadows fall)
    if (uShadows == 1 && nG > -0.1 && uFlk == 0) sh = mix(1.0, (uShTex == 1 ? texelFetch(uShadowTex, px, 0).r : softShadow(P / vec3(512.0, 256.0, 512.0) + n * vec3(0.03, 0.06, 0.03))) * actorShade(P), smoothstep(-0.1, 0.12, nG));
    float ao = uAO > 0.0 ? mix(1.0, occlusion(P, n), uAO) : 1.0;
    float upr = 1.0 - smoothstep(0.35, 0.75, abs(n.y));   // how upright it is
    if (uWallGrad > 0.0 && !thing && upr > 0.0) {
      float hx = n.x * n.x, hz = n.z * n.z, gs = 0.0;
      for (int sd = 0; sd < 2; sd++) {
        float wt = sd == 0 ? hx : hz; if (wt < 0.04 * (hx + hz)) continue;
        ivec3 fc = ivec3(x, y, z) + (sd == 0 ? ivec3(n.x > 0.0 ? 1 : -1, 0, 0) : ivec3(0, 0, n.z > 0.0 ? 1 : -1));
        int fy = -1; for (int k = 0; k < 10; k++) { int yy = y - k; if (yy < 0) { fy = 0; break; } if (shapeAt(ivec3(fc.x, yy, fc.z)) != 0) { fy = yy + 1; break; } }
        if (fy >= 0) { float g = 1.0 - smoothstep(0.0, 2.4, P.y / 256.0 - float(fy)); gs += wt * g * g; }
      }
      ao *= 1.0 - uWallGrad * 0.6 * upr * gs / max(hx + hz, 1e-4);
    }
    for (int i = 0; i < 48; i++) {   // contact shadows: the floor darkens softly under each actor's feet
      if (i >= uActN) break;
      vec3 f = P - vec3(uAct[i].x, uAct[i].y - uActH[i], uAct[i].z); float r = uAct[i].w;
      ao *= 1.0 - smoothstep(r * 1.7, r * 0.2, length(f.xz)) * smoothstep(r * 1.2, 0.0, abs(f.y)) * uContactK;
    }
    if (uFlk == 1) {   // the lamps' share of the light alone (two bytes), and the lamp giving most of it
      float lt = clamp(ao * lampLight(P, nL) * 0.25, 0.0, 1.0);
      fragColor = vec4(floor(lt * 255.0) / 255.0, fract(lt * 255.0), float(gLampBest + 1) / 255.0, 1.0); return;
    }
    // the bricks are drawn lit already (taken as by the scene's own light): shade only by what changes,
    // shadows, corners, a moved light. A face read wrongly from a thin wall then changes little.
    float nlD = uRelight == 1 ? max(dot(n, uSunRef), 0.0) : 0.7, nlU = uRelight == 1 ? nl : 0.7;
    float drawn = uAmbient + (1.0 - uAmbient) * nlD;
    // the main light turned down dims every face alike (the art keeps the facing it was drawn with), and its shadows fade with it
    float lampL = ao * lampLight(P, nL), lampS = clamp(lampL * 0.25, 0.0, 1.0), lampI = float(gLampBest + 1) / 255.0;   // the lamps' share and the lamp giving most of it
    float dayL = uDay > 0.0 && !isAct ? ao * daylight(P, n, nL) : 0.0;   // (through the windows)
    float delta = uMain * (ao * (uAmbient + (1.0 - uAmbient) * nlU * sh) - drawn)
                + (1.0 - uMain) * (ao * uAmbient - uAmbient - 0.62 * (1.0 - uAmbient)) + lampL + dayL;
    if (outline) { delta = min(delta, 0.0); lampS = 0.0; }   // the art's dark rim: shadows may darken it, light never lifts it
    // overlay-like: mid tones take the whole change, the art's darkest and brightest colours less of it
    float tone = texelFetch(uTone, ivec2(c, 0), 0).r, wt = 0.35 + 2.6 * tone * (1.0 - tone);
    float L = float(uNeutral) + 15.0 * (1.0 - uBaked) * delta * wt;
    if (uDebug == 4) { fragColor = vec4(n * 0.5 + 0.5, 1.0); return; }
    if (uDebug >= 2) { fragColor = vec4(uDebug == 2 ? sh : uDebug == 3 ? ao : uDebug == 5 ? clamp(0.5 + 0.55 * dot(nL, normalize(vec3(-0.35, 0.75, 0.55))), 0.0, 1.0) : thing ? 0.12 : n.y > 0.5 ? 1.0 : n.x > 0.5 ? 0.66 : 0.38, 0.0, 0.0, 1.0); return; }
    if (uDebug == 1 && uBlurR < 1.0) { fragColor = vec4(clamp((float(uNeutral) + 15.0 * (1.0 - uBaked) * delta) / 15.0, 0.0, 1.0), 0.0, 0.0, 1.0); return; }
    if (uBlurR >= 1.0 || uDeltaOut == 1) {   // the change itself, for pass 2 to smooth (two bytes)
      float v = clamp(delta * 0.5 + 0.5, 0.0, 1.0);
      fragColor = vec4(floor(v * 255.0) / 255.0, fract(v * 255.0), lampS, lampI); return;   // the change (two bytes), the lamps' share, their lamp
    }
    int line = int(floor(clamp(min(L, float(uNeutral)), 0.0, 15.0) + (uDither == 1 ? ditherT(min(L, float(uNeutral))) : 0.5)));
    fragColor = vec4(texelFetch(uClut, ivec2(c, min(line, 15)), 0).r, clamp(L / 24.0, 0.0, 1.0), lampS, lampI);   // its colour, its light level, the lamps' share, their lamp
  }`;
const roomLight = (() => {
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const vox = new THREE.Data3DTexture(new Uint8Array(64 * 25 * 64), 64, 25, 64);
  const clut = new THREE.DataTexture(new Uint8Array(65536), 256, 256, THREE.RedFormat), tone = new THREE.DataTexture(new Uint8Array(256), 256, 1, THREE.RedFormat);
  for (const t of [vox, clut, tone]) { t.format = THREE.RedFormat; t.magFilter = t.minFilter = THREE.NearestFilter; t.unpackAlignment = 1; }
  const U = { uIn: { value: null }, uVox: { value: vox }, uClut: { value: clut }, uBox: { value: new THREE.Vector2() }, uSun: enhU.uSunW, uSunRef: { value: new THREE.Vector3(0, 1, 0) },
    uAmbient: enhU.uAmbient, uBaked: enhU.uBaked, uDither: enhU.uDither, uDitherPx: enhU.uDitherPx, uDitherPat: enhU.uDitherPat,
    uShadows: { value: 1 }, uAO: { value: 0.6 }, uNeutral: { value: 12 }, uActN: { value: 0 },
    uAct: { value: Array.from({ length: 48 }, () => new THREE.Vector4()) }, uActH: { value: new Array(48).fill(1) },
    uLampN: { value: 0 }, uLamp: { value: Array.from({ length: 64 }, () => new THREE.Vector4()) }, uLampK: { value: new Array(64).fill(1) }, uLampCol: { value: Array.from({ length: 64 }, () => new THREE.Vector3(1, 0.84, 0.6)) }, uLampPow: { value: 1 }, uMain: { value: 1 },
    uPass: { value: 1 }, uDepth: { value: null }, uBlk: { value: null }, uSoft: { value: 0.5 }, uWallGrad: { value: 0.5 }, uWallShadows: { value: 0 }, uLightTex: { value: null }, uRelief: { value: 0.6 }, uEdge: { value: 0.8 }, uHiK: { value: 0.6 }, uRim: { value: 1 }, uShine: { value: 3 }, uHiLamp: { value: -1 }, uHiCol: { value: new THREE.Vector3(1, 0.94, 0.82) }, uFlk: { value: 0 }, uDeltaOut: { value: 0 }, uFlkE: { value: 0 }, uFlkS: { value: new THREE.Vector4(1, 1, 1, 1) }, uFlkTex: { value: null }, uRelight: { value: 0 }, uBlurR: { value: 3 }, uDebug: { value: 0 }, uTone: { value: tone }, uSize: { value: new THREE.Vector2() }, uContactK: { value: 0.6 }, uBake: { value: null }, uUseBake: { value: 1 }, uField: { value: null }, uCurve: { value: 1 }, uLampBlk: { value: new Float32Array(64).fill(-1) },
    uHiTex: { value: null }, uPalTex: { value: null }, uLutOf: { value: null }, uHasHi: { value: 0 }, uSee: { value: 0 }, uCapL: { value: 12 }, uKL: { value: 0 }, uTintK: { value: 0.5 }, uSwing: { value: new Float32Array(64) }, uShadowTex: { value: null }, uShTex: { value: 0 }, uLampColN: { value: Array.from({ length: 64 }, () => new THREE.Vector3(1, 1, 1)) },
    uWinOf: { value: null }, uDay: { value: 0 }, uDayDir: { value: new THREE.Vector3(-0.85, 1.2, -0.85) } };
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, depthTest: false, depthWrite: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: ROOM_LIGHT_FRAG });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(mesh);
  return { U, vox, clut, tone, sc, cam: new THREE.Camera(), rt: null, rtD: null, inTex: null, clutOf: null, active: false };
})();
// the shading-table line that leaves the most colours as they are (12 for the interiors)
function neutralLine(clut) {
  let best = 12, most = -1;
  for (let l = 0; l < 16; l++) { let n = 0; for (let c = 0; c < 256; c++) if (clut[l * 256 + c] === c) n++; if (n > most) { most = n; best = l; } }
  return best;
}
// a point sees another (a lamp) past the room's bricks: the ends' own cells left out
function roomSegSeen(V, p, q) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], len = Math.hypot(d[0], d[1], d[2]); if (len < 200) return true;
  for (let t = 96; t < len - 300; t += 64) { const k = t / len; if (roomSolid(V, [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k])) return false; }
  return true;
}
// the room's light at a point, as a brick there would get it: how much of the drawn brightness (base), the light past it
// (over, in steps of the drawn brightness), how much it takes the lamps' colour (t) and that colour
function roomLightAt(P) {
  const V = roomLight.vox.image.data, amb = enhU.uAmbient.value, main = lampCfg.main, neutral = roomLight.U.uNeutral.value || 12;
  const sh = lightCfg.shadows && main > 0.02 ? (roomSunSeen(V, P, enhU.uSunW.value) ? 1 : 0) : 1;
  const dSun = main * (1 - amb) * 0.7 * (sh - 1) - (1 - main) * 0.62 * (1 - amb);
  let lamp = 0, best = -1, bestG = 0; const cw = [0, 0, 0], cols = roomLight.lit && roomLight.lit.cols;
  (roomLight.lamps || []).forEach((q, i) => {
    if (q[10] && q[10].gem !== undefined) return;   // (a gem's light: the bricks only; lava lights the characters too)
    const R = (q[4].reach ?? lampCfg.reach) * 512, d = Math.hypot(q[0] - P[0], q[1] - P[1], q[2] - P[2]), f = 1 - d / R; if (f <= 0) return;
    let g = f * f * 0.7 * (q[4].pow ?? 1); if (g > 0.004 && lightCfg.shadows && !roomSegSeen(V, P, q)) g = 0;
    if (!(g > 0)) return; lamp += g; if (g > bestG) { bestG = g; best = i; } const c = cols && cols[i] ? cols[i] : [1, 1, 1]; cw[0] += g * c[0]; cw[1] += g * c[1]; cw[2] += g * c[2];
  });
  lamp *= lampPow() * 1.6;
  const k = 15 * (1 - enhU.uBaked.value) * 0.95, Lv = neutral + k * (dSun + lamp), mx = Math.max(cw[0], cw[1], cw[2], 1e-6);
  const G = roomLight.lineGain, Lc = Math.max(0, Math.min(Lv, neutral)), l0 = Math.floor(Lc), gain = G ? G[l0] + (G[Math.min(l0 + 1, 15)] - G[l0]) * (Lc - l0) : Lc / neutral;
  const Ls = Math.max(0, Math.min(neutral + k * dSun, neutral)), s0 = Math.floor(Ls), gainSun = G ? G[s0] + (G[Math.min(s0 + 1, 15)] - G[s0]) * (Ls - s0) : Ls / neutral;
  return { best, lampGain: Math.max(0.04, gain) / Math.max(0.05, gainSun), base: Math.max(0.04, gain), over: Math.max(0, Lv - neutral) / 12, t: Math.min(1, k * lamp / 12) * (roomFx.lampTint ?? 0.5), col: cw.map(v => v / mx) };
}
// an actor's light from its feet to its head (screen rows of its picture, top = head), as colour multipliers
function roomActorLightFn(o, yBase, H, hh, lampsOnly) {
  if (!(lightCfg.on && roomLight.active && roomLight.U && roomLight.vox) || roomView.see) return null;
  const ls = [0.1, 0.5, 0.9].map(f => roomLightAt([o.x, yBase + H * f, o.z]));
  const at = ls.map(l => { const g = lampsOnly ? l.lampGain : l.base; return [0, 1, 2].map(c => g * (1 - l.t + l.t * l.col[c]) * (1 + l.over * l.col[c])); });
  const fr = ls.map(l => Math.max(0, 1 - 1 / Math.max(l.lampGain * (1 + l.over), 1e-3)));   // how much of the light is the lamps'
  const out = [1, 1, 1], band = Y => { const f = Math.min(1, Math.max(0, 1 - Y / Math.max(hh, 1))), lo = f < 0.5; return [lo ? 0 : 1, lo ? 1 : 2, Math.min(1, Math.max(0, lo ? (f - 0.1) / 0.4 : (f - 0.5) / 0.4))]; };
  const fn = (X, Y) => {
    const [i, j, u] = band(Y), a = at[i], b = at[j];
    out[0] = a[0] + (b[0] - a[0]) * u; out[1] = a[1] + (b[1] - a[1]) * u; out[2] = a[2] + (b[2] - a[2]) * u; return out;
  };
  fn.frac = Y => { const [i, j, u] = band(Y); return fr[i] + (fr[j] - fr[i]) * u; };
  fn.lamp = ls[1].best >= 0 ? ls[1].best : ls[2].best >= 0 ? ls[2].best : ls[0].best;
  return fn;
}
function roomSolid(V, q) {
  const cx = q[0] / 512, cy = q[1] / 256, cz = q[2] / 512;
  if (cy < 0) return true;
  const X = Math.floor(cx), Y = Math.floor(cy), Z = Math.floor(cz);
  if (X < 0 || Z < 0 || X >= 64 || Z >= 64 || Y >= CUBE_Y) return false;
  const s = V[X + 64 * (Y + CUBE_Y * Z)]; if (!s) return false; if (s === 1 || s > 13) return true;
  return cy - Y < roomShapeH(s, cx - X, cz - Z);
}
function roomSunSeen(V, p, L) {   // does a point see the light past the room's bricks
  for (let t = 48; t < 48000; t += 48) {
    const q = [p[0] + L.x * t, p[1] + L.y * t, p[2] + L.z * t];
    if (q[1] >= CUBE_Y * 256 || q[0] < 0 || q[2] < 0 || q[0] >= 32768 || q[2] >= 32768) return true;
    if (roomSolid(V, q)) return false;
  }
  return true;
}
// actors that cast shadows: 3D models, not hidden, not flagged "no shadow"
function roomCasters(sc) {
  if (!sc || !opt('optActors').checked) return [];
  const out = [];
  const hero = play.on && play.room && rp.model ? { ...HERO, x: play.x, y: play.y, z: play.z, flags: 0, play: true } : { ...HERO, x: sc.hero.x, y: sc.hero.y, z: sc.hero.z, flags: 0 };
  for (const o of [hero, ...sc.actors]) {
    if ((o.flags & (SPRITE_3D | OBJ_INVISIBLE | (1 << 12))) || o.body === 255 || piGoneActor(sc, o)) continue;
    const m = o.play ? rp.model : actorModel(o); if (!m) continue;
    const b = modelBox(m), hh = Math.max((b.max.y - b.min.y) / 2, 64);
    out.push([o.x, o.y + b.min.y + hh, o.z, Math.max(Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 0.42, 64), hh]);
  }
  return out.slice(0, 48);
}
// relight the drawn room in place: r.idx gets the shaded palette index of every brick pixel
// a brick drawn as a thing standing in its cell (a chair, a lamp, a pot) rather than as the cell's solid: its picture
// leaves most of the cube's top diamond empty (floors, walls and cupboards fill it). Slopes and stairs keep their shape.
const brickThings = new WeakMap();
function brickIsThing(bkg, brick, shape) {
  if (shape >= 2 && shape <= 13) return false;
  let m = brickThings.get(bkg); if (!m) brickThings.set(bkg, m = new Map());
  let v = m.get(brick); if (v !== undefined) return v;
  const spr = roomBrick(bkg, brick), n = [0, 0, 0], k = [0, 0, 0];   // the top, the left side, the right side
  if (spr) for (let j = 0; j < 38; j++) for (let i = 0; i < 48; i++) {
    const X = i + 0.5, Y = j + 0.5;
    const f = Math.abs(X - 24) / 24 + Math.abs(Y - 12) / 12 <= 1 ? 0 : X < 24 ? (Y > 12 + X / 2 && Y < 26 + X / 2 ? 1 : -1) : (Y > 36 - X / 2 && Y < 50 - X / 2 ? 2 : -1);
    if (f < 0) continue; n[f]++;
    const si = i - spr.hx, sj = j - spr.hy;
    if (si >= 0 && sj >= 0 && si < spr.w && sj < spr.h && spr.mask[sj * spr.w + si]) k[f]++;
  }
  v = !!spr && n[0] > 0 && k[0] / n[0] < 0.7 && k[1] / Math.max(n[1], 1) < 0.85 && k[2] / Math.max(n[2], 1) < 0.85;
  if (v && spr) {   // structure the face test misreads (the sprite study): a floor tile set lower in its cell, a wall piece with an opening
    let px = 0; for (let t = 0; t < spr.mask.length; t++) px += spr.mask[t];
    const fill = px / Math.max(spr.w * spr.h, 1);
    if (spr.w >= 44 && spr.h <= 24 && fill >= 0.4) v = false;   // a whole diamond, lower down: floor
    else if (spr.h >= 24 && spr.w >= 22 && (spr.hx <= 1 || spr.hx >= 23 || spr.w >= 44) && fill >= 0.4) v = false;   // a side face (or a half one) mostly filled: wall
  }
  m.set(brick, v); return v;
}
