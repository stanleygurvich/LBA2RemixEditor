/* ==========================================================================
   LBA2 formats — read straight from the engine source:
     HQR container   LIB386/SYSTEM/HQFILE.CPP, docs/ENGINE_FILE_FORMATS.md
     LZSS / LZMIT    LIB386/SYSTEM/LZ.CPP (ExpandLZ)
     Body (3D model) LIB386/H/AFF_OBJ.INC, LIB386/OBJECT/BODY_LE.CPP, AFF_OBJ.CPP
   Nothing here touches the DOM, so it can be lifted into other tools.
   ========================================================================== */

// ExpandLZ: flag byte, LSB first; 1 = literal, 0 = 2-byte back-reference.
function lzDecode(src, size, method) {
  const min = method + 1;               // 1 = LZSS (min 2), 2 = LZMIT (min 3)
  const dst = new Uint8Array(size);
  let s = 0, d = 0;
  while (d < size) {
    if (s >= src.length) throw new Error('compressed data ended early');
    let flag = src[s++];
    for (let i = 0; i < 8 && d < size; i++, flag >>= 1) {
      if (flag & 1) { dst[d++] = src[s++]; continue; }
      const lo = src[s], hi = src[s + 1]; s += 2;
      const len = (lo & 0x0f) + min;
      const back = ((hi << 4) | (lo >> 4)) + 1;
      if (back > d) throw new Error('back-reference before start of data');
      for (let j = 0; j < len && d < size; j++, d++) dst[d] = dst[d - back];
    }
  }
  return dst;
}

// Greedy encoder for the same scheme (used by the built-in demo and self-test).
function lzEncode(data, method) {
  const min = method + 1, maxLen = min + 15, out = [];
  let i = 0;
  while (i < data.length) {
    const flagPos = out.length; out.push(0); let flag = 0;
    for (let bit = 0; bit < 8 && i < data.length; bit++) {
      let bestLen = 0, bestBack = 0;
      for (let back = 1; back <= Math.min(4096, i); back++) {
        let l = 0;
        while (l < maxLen && i + l < data.length && data[i + l] === data[i + l - back]) l++;
        if (l > bestLen) { bestLen = l; bestBack = back; if (l === maxLen) break; }
      }
      if (bestLen >= min) {
        const off = bestBack - 1;
        out.push(((off & 0x0f) << 4) | (bestLen - min), off >> 4);
        i += bestLen;
      } else { flag |= 1 << bit; out.push(data[i++]); }
    }
    out[flagPos] = flag;
  }
  return new Uint8Array(out);
}

// HQR: u32 offset table (count = first/4, last slot = file size), then per entry
// u32 size, u32 compressed size, s16 method (0 stored, 1 LZSS, 2 LZMIT), data.
function parseHqr(buf) {
  const bytes = new Uint8Array(buf), dv = new DataView(buf);
  if (bytes.length < 8) throw new Error('too small to be an HQR');
  const first = dv.getUint32(0, true);
  if (first % 4 || first < 8 || first > bytes.length) throw new Error('not an HQR archive');
  const n = first / 4, entries = [];
  for (let i = 0; i < n; i++) {
    const off = dv.getUint32(i * 4, true);
    const isLast = i === n - 1;
    if (isLast && (off === bytes.length || off === 0)) break;
    if (off === 0) { entries.push({ index: i, empty: true }); continue; }
    if (off + 10 > bytes.length) { entries.push({ index: i, error: 'header outside file' }); continue; }
    const size = dv.getUint32(off, true), csize = dv.getUint32(off + 4, true), method = dv.getInt16(off + 8, true);
    entries.push({ index: i, offset: off, size, csize, method,
      raw: bytes.subarray(off + 10, Math.min(bytes.length, off + 10 + csize)) });
  }
  return entries;
}

function hqrEntryData(e) {
  if (e.data) return e.data;
  if (e.empty || e.error) return null;
  if (e.method === 0) e.data = e.raw.slice(0, e.size);
  else if (e.method === 1 || e.method === 2) e.data = lzDecode(e.raw, e.size, e.method);
  else throw new Error('unknown compression method ' + e.method);
  return e.data;
}

// Build an HQR (used by the demo; also a starting point for a writer).
function buildHqr(payloads) {            // payloads: [{data, method}|null]
  const n = payloads.length + 1, parts = [];
  let pos = n * 4; const table = new Uint32Array(n);
  payloads.forEach((p, i) => {
    if (!p) { table[i] = 0; return; }
    const stored = p.method ? lzEncode(p.data, p.method) : p.data;
    const head = new DataView(new ArrayBuffer(10));
    head.setUint32(0, p.data.length, true); head.setUint32(4, stored.length, true); head.setInt16(8, p.method, true);
    table[i] = pos; parts.push(new Uint8Array(head.buffer), stored); pos += 10 + stored.length;
  });
  table[n - 1] = pos;
  const out = new Uint8Array(pos); out.set(new Uint8Array(table.buffer), 0);
  let w = n * 4; for (const p of parts) { out.set(p, w); w += p.length; }
  return out.buffer;
}

const POLY_TYPE_NAMES = ['solid','flat','transparent','trame','gouraud','dither','gouraud table','dither table',
  'texture solid','texture flat','texture gouraud','texture dither','texture solid inc','texture flat inc',
  'texture gouraud inc','texture dither inc','textureZ solid','textureZ flat','textureZ gouraud','textureZ dither',
  'textureZ solid inc','textureZ flat inc','textureZ gouraud inc','textureZ dither inc'];

// Body: 0x60-byte header (Info, SizeHeader, bbox, count+offset per section), then sections.
function parseBody(data) {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength), size = data.byteLength;
  if (size < 0x60) throw new Error('too small for a body');
  const i32 = o => dv.getInt32(o, true), u16 = o => dv.getUint16(o, true), s16 = o => dv.getInt16(o, true);
  const h = { info: i32(0), sizeHeader: s16(4), bbox: [i32(8), i32(12), i32(16), i32(20), i32(24), i32(28)] };
  const names = ['groups','points','normals','normFaces','polys','lines','spheres','textures'];
  names.forEach((nm, k) => { h['nb_' + nm] = i32(32 + k * 8); h['off_' + nm] = i32(36 + k * 8); });
  for (const nm of names) {
    const nb = h['nb_' + nm], off = h['off_' + nm];
    if (nb < 0 || nb > 20000) throw new Error(`implausible ${nm} count ${nb}`);
    if (nb > 0 && (off < 0x60 || off > size)) throw new Error(`${nm} offset outside body`);
  }
  if (h.nb_points === 0) throw new Error('body has no points');
  const fits = (nm, rec) => h['off_' + nm] + h['nb_' + nm] * rec <= size;
  for (const nm of ['groups','points','normals','normFaces','lines','spheres']) if (!fits(nm, 8)) throw new Error(`${nm} run past end`);
  if (!fits('textures', 4)) throw new Error('textures run past end');

  const groups = [];
  for (let g = 0; g < h.nb_groups; g++) {
    const o = h.off_groups + g * 8;
    groups.push({ parent: u16(o), orgPoint: u16(o + 2), nbPoints: u16(o + 4), nbNorm: u16(o + 6) });
  }
  const local = new Float32Array(h.nb_points * 3), pointGroup = new Uint16Array(h.nb_points);
  for (let p = 0; p < h.nb_points; p++) {
    const o = h.off_points + p * 8;
    local[p * 3] = s16(o); local[p * 3 + 1] = s16(o + 2); local[p * 3 + 2] = s16(o + 4);
  }
  const normals = new Float32Array(h.nb_points * 3), normalsRaw = new Int16Array(h.nb_points * 3);
  for (let p = 0; p < Math.min(h.nb_points, h.nb_normals); p++) {
    const o = h.off_normals + p * 8;
    const x = s16(o), y = s16(o + 2), z = s16(o + 4), l = Math.hypot(x, y, z) || 1;
    normals[p * 3] = x / l; normals[p * 3 + 1] = y / l; normals[p * 3 + 2] = z / l;
    normalsRaw[p * 3] = x; normalsRaw[p * 3 + 1] = y; normalsRaw[p * 3 + 2] = z;   // length matters for env UVs
  }
  // Face normals (NormFaces): flat-lit faces may point at one of these instead of a vertex normal
  const faceNormalsRaw = new Int16Array(h.nb_normFaces * 3);
  for (let k = 0; k < h.nb_normFaces; k++) {
    const o = h.off_normFaces + k * 8;
    faceNormalsRaw[k * 3] = s16(o); faceNormalsRaw[k * 3 + 1] = s16(o + 2); faceNormalsRaw[k * 3 + 2] = s16(o + 4);
  }
  // Rest pose: group 0 is absolute; group g's points are offsets from its OrgPoint,
  // which was already placed by an earlier group (AFF_OBJ.CPP, BodyDisplay).
  const world = new Float32Array(local);
  const warnings = [];
  if (groups.length) {
    let p = 0;
    groups.forEach((g, gi) => {
      let ox = 0, oy = 0, oz = 0;
      if (gi > 0) {
        if (g.orgPoint >= p) warnings.push(`group ${gi} pivots on a later point (${g.orgPoint})`);
        ox = world[g.orgPoint * 3] || 0; oy = world[g.orgPoint * 3 + 1] || 0; oz = world[g.orgPoint * 3 + 2] || 0;
      }
      for (let k = 0; k < g.nbPoints && p < h.nb_points; k++, p++) {
        world[p * 3] += ox; world[p * 3 + 1] += oy; world[p * 3 + 2] += oz; pointGroup[p] = gi;
      }
    });
    if (p !== h.nb_points) warnings.push(`groups cover ${p} of ${h.nb_points} points`);
  }

  const textures = [];
  for (let t = 0; t < h.nb_textures; t++) {
    const v = dv.getUint32(h.off_textures + t * 4, true);
    textures.push({ offset: v & 0xffff, maskU: (v >>> 16) & 0xff, maskV: (v >>> 24) & 0xff });
  }

  // Polygon blocks: u16 type, u16 count, u32 next; records sized by type (BODY_LE.CPP).
  const polys = [], typeCounts = {};
  const recSize = t => (t & 0x4000) ? 16 : ((t & 0xff) <= 7 ? 12 : ((t & 0x8000) ? 32 : 24));
  let off = h.off_polys; const end = h.nb_lines > 0 || h.off_lines > h.off_polys ? h.off_lines : size;
  while (h.nb_polys > 0 && off + 8 <= end && polys.length < h.nb_polys) {
    const type = u16(off), nb = u16(off + 2); off += 8;
    const rs = recSize(type);
    if (off + nb * rs > end) { warnings.push('polygon block runs past its section'); break; }
    const quad = !!(type & 0x8000), env = !!(type & 0x4000), rtype = type & 0xff;
    const key = (POLY_TYPE_NAMES[rtype] || 'type ' + rtype) + (env ? ' env' : '') + (quad ? ' quad' : ' tri');
    typeCounts[key] = (typeCounts[key] || 0) + nb;
    for (let r = 0; r < nb; r++, off += rs) {
      const w = k => u16(off + k * 2);
      const nv = quad ? 4 : 3, verts = [];
      for (let k = 0; k < nv; k++) verts.push(w(k));
      const poly = { rtype, quad, env, verts, off };
      // env records (STRUC_POLY3_ENV / STRUC_POLY4_ENV): UVs come from the vertex normals at draw time
      if (env && quad) { poly.color = w(4); poly.normal = w(5); poly.scale = w(6); poly.tex = w(7); }
      else if (env) { poly.tex = w(3); poly.color = w(4); poly.normal = w(5); poly.scale = w(6); }
      else if (rtype <= 7) { poly.color = w(4); poly.normal = w(5); }
      else if (quad) { poly.color = w(4); poly.normal = w(5); poly.uv = [w(6), w(7), w(8), w(9), w(10), w(11), w(12), w(13)]; poly.tex = w(14); }
      else { poly.tex = w(3); poly.color = w(4); poly.normal = w(5); poly.uv = [w(6), w(7), w(8), w(9), w(10), w(11)]; }
      polys.push(poly);
    }
  }
  const lines = [], spheres = [];
  for (let k = 0; k < h.nb_lines; k++) { const o = h.off_lines + k * 8; lines.push({ type: u16(o), color: u16(o + 2), p1: u16(o + 4), p2: u16(o + 6) }); }
  for (let k = 0; k < h.nb_spheres; k++) { const o = h.off_spheres + k * 8; spheres.push({ type: u16(o), color: u16(o + 2), p: u16(o + 4), radius: u16(o + 6) }); }
  const badIdx = polys.some(p => p.verts.some(v => v >= h.nb_points));
  if (badIdx) throw new Error('polygon points to a vertex that does not exist');
  return { header: h, groups, local, world, normals, normalsRaw, faceNormalsRaw, pointGroup, textures, polys, lines, spheres, typeCounts, warnings };
}

