/* ==========================================================================
   Animations (ANIM.HQR). Layout and playback from LIB386/ANIM (FRAME.CPP,
   INTFRAME.CPP, INTERDEP.CPP); posing from ObjectDisplay in AFF_OBJ.CPP.
   Header: u16 frames, u16 groups, u16 loop frame, u16 pad. Each frame is
   (groups + 1) * 8 bytes: u16 time (ms taken to reach it), s16 X/Y/Z root
   step, u16 master flags, s16 alpha/beta/gamma root turn, then one record per
   group from group 1: u16 type, s16 a/b/c. Type 0 rotates (angles in 4096ths
   of a turn), type 1 translates (offset in the parent group's frame).
   ========================================================================== */
function parseAnim(data) {
  if (data.byteLength < 8) throw new Error('too small for an animation');
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const u16 = o => dv.getUint16(o, true), s16 = o => dv.getInt16(o, true);
  const nbFrames = u16(0), nbGroups = u16(2), loop = u16(4);
  if (!nbFrames || !nbGroups || nbGroups > 128 || loop >= nbFrames) throw new Error('not an animation header');
  const fsize = (nbGroups + 1) * 8;
  if (8 + nbFrames * fsize > data.byteLength) throw new Error('frames run past end');
  const frames = [];
  for (let f = 0; f < nbFrames; f++) {
    const o = 8 + f * fsize, groups = [];
    for (let g = 1; g < nbGroups; g++) { const r = o + 16 + (g - 1) * 8; groups.push({ type: u16(r), a: s16(r + 2), b: s16(r + 4), c: s16(r + 6) }); }
    frames.push({ time: u16(o), step: [s16(o + 2), s16(o + 4), s16(o + 6)], master: u16(o + 8), turn: [s16(o + 10), s16(o + 12), s16(o + 14)], groups });
  }
  return { nbFrames, nbGroups, loop, frames, duration: frames.reduce((s, f) => s + f.time, 0) };
}

// RESS.HQR entry 44 (RESS_FILE3D): one command list per actor type, read the way
// SearchBody / SearchAnim in FICHE.CPP walk it. F_BODY (1): u8 slot, u8 size, s16
// BODY.HQR index; F_ANIM (3): u16 slot, u8 size, s16 ANIM.HQR index; other
// commands: u8 slot, u8 size; 255 ends the list. `size` counts from its own byte.
function parseFile3d(data) {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength), n = dv.getUint32(0, true) / 4;
  if (!Number.isInteger(n) || n < 1 || n * 4 > data.byteLength) throw new Error('not a FILE3D table');
  const actors = [];
  for (let i = 0; i < n; i++) {
    let p = dv.getUint32(i * 4, true);
    const bodies = [], anims = [];
    for (let guard = 0; p < data.byteLength && guard < 1000; guard++) {
      const cmd = data[p++];
      if (cmd === 255) break;
      if (cmd === 3) { const slot = dv.getUint16(p, true); p += 2; anims.push({ slot, anim: dv.getInt16(p + 1, true) }); p += data[p] || 1; }
      else if (cmd === 1) { const slot = data[p++]; bodies.push({ slot, body: dv.getInt16(p + 1, true) }); p += data[p] || 1; }
      else { p++; p += data[p] || 1; }
    }
    actors.push({ bodies, anims });
  }
  return actors;
}
// GEN_ANIM_* slots (SOURCES/DEFINES.H), in English
const ANIM_SLOTS = ['idle', 'walk', 'walk back', 'turn left', 'turn right', 'hit', 'big hit', 'fall', 'land', 'land 2',
  'death', 'action', 'climb up', 'ladder', 'jump', 'throw', 'hide', 'punch 1', 'punch 2', 'punch 3', 'find', 'drown',
  'hit 2', 'sword', 'draw sword', 'jump left', 'jump right', 'push', 'talk', 'dart', 'climb down', 'ladder down',
  'dock', 'skate', 'skate left', 'blowgun', 'glove right', 'glove left', 'laser pistol', 'lightning', 'dodge right',
  'dodge left', 'dodge forward', 'dodge back', 'fire', 'blowtron', 'gas', 'maze death'];

// Group records between keyframe `last` and `next` at fraction f (ObjectSetInterFrame):
// angles take the short way round the 4096 circle, translations are linear.
function animGroupsAt(anim, last, next, f) {
  const L = anim.frames[last].groups, N = anim.frames[next].groups;
  const ang = (x, y) => { let d = (y - x) & 4095; if (d >= 2048) d -= 4096; return x + d * f; };
  return N.map((n, i) => {
    const l = L[i];
    return (n.type & 1)
      ? { type: 1, a: l.a + (n.a - l.a) * f, b: l.b + (n.b - l.b) * f, c: l.c + (n.c - l.c) * f }
      : { type: 0, a: ang(l.a, n.a), b: ang(l.b, n.b), c: ang(l.c, n.c) };
  });
}

// InitMatrixStd (IMATSTDI.CPP), row-major 3x3, applied as M * v
const ANGLE = Math.PI * 2 / 4096;
function matStd(a, b, g) {
  const sa = Math.sin(a * ANGLE), ca = Math.cos(a * ANGLE), sb = Math.sin(b * ANGLE), cb = Math.cos(b * ANGLE);
  const sg = Math.sin(g * ANGLE), cg = Math.cos(g * ANGLE);
  return [cb * cg, -sg, cg * sb,
          sb * sa + sg * ca * cb, cg * ca, sb * sg * ca - sa * cb,
          sg * sa * cb - ca * sb, cg * sa, sb * sg * sa + ca * cb];
}
function matMul(A, B) {
  const C = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
  return C;
}
const IDENT = [1, 0, 0, 0, 1, 0, 0, 0, 1];

// Pose every point (ObjectDisplay): group 0 is absolute; each later group gets its
// parent's matrix times its own rotation, about its pivot point as already posed.
// groupRecs[g - 1] drives group g; missing records leave the parent's orientation.
function poseBody(body, groupRecs) {
  const n = body.header.nb_points, L = body.local, NN = body.normals, NR = body.normalsRaw;
  const P = new Float32Array(L), N = new Float32Array(NN), R = new Float32Array(NR);
  const FR = body.faceNormalsRaw, F = new Float32Array(FR.length);
  const mats = [], pivots = [];
  let p = 0, f = 0;
  body.groups.forEach((g, gi) => {
    let M = IDENT, T = [0, 0, 0];
    if (gi > 0) {
      const PM = mats[g.parent] || IDENT, o = g.orgPoint * 3;
      T = [P[o] || 0, P[o + 1] || 0, P[o + 2] || 0];
      const r = groupRecs && groupRecs[gi - 1];
      if (r && (r.type & 1)) {
        M = PM;
        T = [T[0] + PM[0] * r.a + PM[1] * r.b + PM[2] * r.c, T[1] + PM[3] * r.a + PM[4] * r.b + PM[5] * r.c, T[2] + PM[6] * r.a + PM[7] * r.b + PM[8] * r.c];
      } else M = r ? matMul(PM, matStd(r.a, r.b, r.c)) : PM;
    }
    mats.push(M); pivots.push(T);
    for (let k = 0; k < g.nbPoints && p < n; k++, p++) {
      const i = p * 3, x = L[i], y = L[i + 1], z = L[i + 2];
      P[i] = M[0] * x + M[1] * y + M[2] * z + T[0]; P[i + 1] = M[3] * x + M[4] * y + M[5] * z + T[1]; P[i + 2] = M[6] * x + M[7] * y + M[8] * z + T[2];
      for (const [src, dst] of [[NN, N], [NR, R]]) {
        const a = src[i], b = src[i + 1], c = src[i + 2];
        dst[i] = M[0] * a + M[1] * b + M[2] * c; dst[i + 1] = M[3] * a + M[4] * b + M[5] * c; dst[i + 2] = M[6] * a + M[7] * b + M[8] * c;
      }
    }
    // each group owns the next NbNorm face normals (AFF_OBJ.CPP ObjectDisplay)
    for (let k = 0; k < g.nbNorm && f * 3 < FR.length; k++, f++) {
      const i = f * 3, a = FR[i], b = FR[i + 1], c = FR[i + 2];
      F[i] = M[0] * a + M[1] * b + M[2] * c; F[i + 1] = M[3] * a + M[4] * b + M[5] * c; F[i + 2] = M[6] * a + M[7] * b + M[8] * c;
    }
  });
  return { P, N, NR: R, NF: F, pivots, mats };
}

