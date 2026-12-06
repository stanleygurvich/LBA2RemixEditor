/* ==========================================================================
   Islands (outdoor levels): NAME.ILE (ground) + NAME.OBL (object models)
     SOURCES/3DEXT/LOADISLE.CPP  file layout     3DEXT/LBA_EXT.H  T_HALF_POLY, T_DECORS
     SOURCES/3DEXT/TERRAIN.CPP   triangles, light, texture modes, sea
     SOURCES/3DEXT/DECORS.CPP    object placement
     SOURCES/AMBIANCE.CPP        per-island palette + shading table (RESS.HQR 27-42)
   An island is a 16×16 map of sections; each section is 64×64 squares of 512
   units (32768 a side), two triangles per square. Object positions are local to
   their section, like the ground.
   ========================================================================== */
const ISLE_INDEX = { citadel: 0, sendell: 1, desert: 2, emeraude: 3, otringal: 4, celebrat: 5, celebra2: 5,
  platform: 6, mosquibe: 7, knartas: 8, ilotcx: 9, ascence: 10, souscelb: 11 };   // EXTFUNC.CPP IleLst
function isleRessSlots(name) {
  const n = name.toLowerCase();
  if (n === 'citabau') return { xpl: 42, sky: 26, known: true };   // Citadel after the storm
  if (n === 'moon') return { xpl: 30, sky: 14, known: false };     // not in IleLst; same layout as EMERAUDE (the Emerald Moon)
  const i = ISLE_INDEX[n];
  return i === undefined ? { xpl: 27, sky: 11, known: false } : { xpl: 27 + i, sky: 11 + i, known: true };
}
const SECTION = 32768, SQUARE = 512, Y_SEA = -50, SEA_DRAW = -1;   // SEA_DRAW: where the water's surface is drawn (the sea and the lagoons alike): just under the game's own water squares, which lie at 0, so no step between them
const GROUND_CODES = { 1: 'water', 2: 'electrified (instant death)', 3: 'conveyor west', 4: 'conveyor east', 5: 'conveyor north',
  6: 'conveyor south', 7: 'maze (drawn only underfoot)', 8: 'invalid position', 9: 'lava', 11: 'gas', 12: 'shallow water',
  13: 'animated lava', 14: 'animated gas' };
const TEX_MODES = ['none', 'plain', 'flat-lit', 'gouraud'], COL_MODES = ['none', 'flat', 'gouraud', 'dither'];

function parseIsland(entries) {
  const get = i => (entries[i] ? hqrEntryData(entries[i]) : null);
  const dvOf = d => new DataView(d.buffer, d.byteOffset, d.byteLength);
  const map = get(0), ground = get(1), objTex = get(2);
  if (!map || map.length < 256 || !ground || ground.length < 65536) throw new Error('not an island (.ILE) file');
  const sections = [];
  for (let i = 0; i < 256; i++) {
    const id = map[i] & 127; if (!id) continue;
    const base = 3 + 6 * (id - 1);
    const inf = get(base), dob = get(base + 1), grd = get(base + 2), txd = get(base + 3), ys = get(base + 4), lum = get(base + 5);
    if (!inf || inf.length < 40 || !grd || grd.length < 32768 || !txd || !ys || ys.length < 8450 || !lum || lum.length < 4225)
      throw new Error(`section ${id} is incomplete`);
    const iv = dvOf(inf), I = k => iv.getInt32(k * 4, true);
    const info = { alphaLight: I(0) & 0xffff, seaBits: (I(0) >>> 16) & 0xffff, betaLight: I(1), nbDecors: I(2), skyY: I(3),
      startFog: I(4) || 12000, clipFar: I(5) || 48000 };
    const decors = [];
    if (info.nbDecors > 0 && dob) {
      const dv = dvOf(dob);
      for (let k = 0; k < info.nbDecors && (k + 1) * 48 <= dob.length; k++) {
        const r = j => dv.getInt32(k * 48 + j * 4, true);
        decors.push({ index: k, body: r(0) & 0xffff, x: r(1), y: r(2), z: r(3), codeJeu: r(4), beta: r(5) & 0xffff, numvar: r(5) >> 16,
          box: [r(6), r(7), r(8), r(9), r(10), r(11)], raw: Int32Array.from({ length: 12 }, (_, j) => r(j)) });
      }
    }
    const gv = dvOf(grd), tv = dvOf(txd), yv = dvOf(ys);
    sections.push({ id, cx: i & 15, cz: i >> 4, info, decors,
      grd: Uint32Array.from({ length: 8192 }, (_, k) => gv.getUint32(k * 4, true)),
      txd: Uint16Array.from({ length: txd.length >> 1 }, (_, k) => tv.getUint16(k * 2, true)),
      y: Int16Array.from({ length: 4225 }, (_, k) => yv.getInt16(k * 2, true)), lum: lum.slice() });
  }
  return { map, ground, objTex, sections };
}

// smooth normals for a section's ground, from the heights around each vertex (across section edges when the island is given)
function terrainNormals(sec, P) {
  const N = new Float32Array(4225 * 3);
  const H = (x, z) => {
    if (x >= 0 && x <= 64 && z >= 0 && z <= 64) return sec.y[z * 65 + x];
    if (P) { const v = vertexSections(P, sec.cx * 64 + x, sec.cz * 64 + z); if (v.length) return v[0][0].y[v[0][1]]; }
    return sec.y[Math.min(64, Math.max(0, z)) * 65 + Math.min(64, Math.max(0, x))];
  };
  for (let z = 0; z <= 64; z++) for (let x = 0; x <= 64; x++) {
    const nx = H(x - 1, z) - H(x + 1, z), nz = H(x, z - 1) - H(x, z + 1), l = Math.hypot(nx, 1024, nz), k = (z * 65 + x) * 3;
    N[k] = nx / l; N[k + 1] = 1024 / l; N[k + 2] = nz / l;
  }
  return N;
}
// One section's ground as triangles (DrawFeuillePolyZBuf). Corners of square (x,z):
// p0 = (x,z), p1 = (x,z+1), p2 = (x+1,z+1), p3 = (x+1,z). The first half's Sens bit
// picks the diagonal: 0 → (p0 p1 p2)(p2 p3 p0), 1 → (p3 p0 p1)(p1 p2 p3).
function buildTerrainGeometry(sec, P = state.isleShown && state.isleShown.parsed) {
  const pos = [], uv = [], light = [], info = [], words = [], squares = [], kk = [], mark = [], N = terrainNormals(sec, P);
  const { grd, txd, y, lum } = sec, ox = sec.cx * SECTION, oz = sec.cz * SECTION;
  const lit = k => Math.max((lum[k] & 15) * 256 - 255, 0);   // Pt_Light, 8.8
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {
    const k0 = z * 65 + x, k1 = k0 + 65, k2 = k0 + 66, k3 = k0 + 1;
    const w0 = grd[(z * 64 + x) * 2], w1 = grd[(z * 64 + x) * 2 + 1];
    const halves = (w0 >>> 16) & 1 ? [[w0, [k3, k0, k1]], [w1, [k1, k2, k3]]] : [[w0, [k0, k1, k2]], [w1, [k2, k3, k0]]];
    halves.forEach(([w, ks], half) => {
      const tex = (w >>> 4) & 3, poly = (w >>> 6) & 3;
      if (!tex && !poly) return;                          // nothing drawn (sea shows through)
      const L = ks.map(lit), flat = ((L[0] + L[1] + L[2]) * 21845) >>> 24;   // "/ 3" as the engine does it
      const t = (w >>> 19) * 6;
      ks.forEach((k, j) => {
        pos.push(ox + (k % 65) * SQUARE, y[k], oz + Math.floor(k / 65) * SQUARE); kk.push(k);
        uv.push((txd[t + j * 2] || 0) / 256, (txd[t + j * 2 + 1] || 0) / 256);
        light.push(L[j] / 256);
        info.push(w & 15, tex, poly, flat); mark.push((w >>> 12) & 15, (w >>> 8) & 15, (w >>> 17) & 1);
      });
      words.push(w); squares.push((z * 64 + x) * 2 + half);
    });
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(light, 1));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  g.setAttribute('aMark', new THREE.Float32BufferAttribute(mark, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Float32Array.from(kk.flatMap(k => [N[k * 3], N[k * 3 + 1], N[k * 3 + 2]])), 3));
  g.userData = { words: Uint32Array.from(words), squares: Uint16Array.from(squares), sec, ks: Uint16Array.from(kk) };
  return g;
}

// Sea (DrawOneSea): quads of 8192 at Y_SEA wherever the section's bit field says so,
// and everywhere outside sections. Sky (DrawSky): the same tiling at the sky height.
function buildSeaSkyGeometry(isle, sky) {
  const pos = [], uv = [], light = [], info = [];
  const have = new Map(isle.sections.map(s => [s.cz * 16 + s.cx, s]));
  const xs = isle.sections.map(s => s.cx), zs = isle.sections.map(s => s.cz);
  const x0 = Math.min(...xs) - 2, x1 = Math.max(...xs) + 2, z0 = Math.min(...zs) - 2, z1 = Math.max(...zs) + 2;
  const skyY = Math.max(...isle.sections.map(s => s.info.skyY), 4000), Q = SECTION / 4;
  for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
    const s = cx >= 0 && cx < 16 && cz >= 0 && cz < 16 ? have.get(cz * 16 + cx) : null;
    for (let b = 0; b < 16; b++) {
      if (!sky && s && !(s.info.seaBits & (1 << b))) continue;
      const qx = cx * SECTION + (b & 3) * Q, qz = cz * SECTION + (b >> 2) * Q, h = sky ? skyY : SEA_DRAW;
      // winding: the sky faces down so it is only seen from below
      const corners = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
      for (const [i, j] of corners) {
        pos.push(qx + i * Q, h, qz + j * Q); uv.push(i * 128, j * 128); light.push(0); info.push(0, sky ? 5 : 4, 0, 0);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(light, 1));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  return g;
}

const isleTex = {
  pal: new THREE.DataTexture(new Uint8Array(256 * 4), 256, 1, THREE.RGBAFormat),
  ground: new THREE.DataTexture(new Uint8Array(65536), 256, 256, THREE.RedFormat),
  obj: new THREE.DataTexture(new Uint8Array(65536), 256, 256, THREE.RedFormat),
  clut: new THREE.DataTexture(new Uint8Array(65536), 256, 256, THREE.RedFormat),
  skysea: new THREE.DataTexture(new Uint8Array(65536), 256, 256, THREE.RedFormat),
};
for (const t of Object.values(isleTex)) { t.magFilter = t.minFilter = THREE.NearestFilter; t.unpackAlignment = 1; }
// the sea, livelier as the old games drew water: uSeaFx 1 moving water, 2 shore foam, 4 shallows, 8 glints, 16 rain rings;
// uSeaMap: how far each island vertex lies from dry land (units), on the island's 1025 × 1025 grid (uSeaGrid: x, z of
// vertex 0, the step)
const seaU = { uShockN: { value: 0 }, uShock: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uSeaRefl: { value: 0.3 }, uSeaSun: { value: 0.7 }, uSeaScale: { value: 1 }, uSeaVary: { value: 1 }, uFoamPx: { value: 32 }, uGlintSize: { value: 1 }, uSunDither: { value: 0 }, uSeaSunMode: { value: 10 }, uGlint: { value: (() => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; })() }, uSeaFx: { value: 0 }, uSeaCol: { value: new THREE.Vector3(0.2, 0.45, 0.5) }, uSeaTint: { value: 0 }, uSeaBright: { value: 1 }, uSurfDither: { value: 1 }, uFoamCol: { value: new THREE.Vector3(0.96, 0.94, 0.86) }, uFoamTint: { value: 0 }, uSurfCol: { value: new THREE.Vector3(0.96, 0.94, 0.86) }, uSurfTint: { value: 0 }, uFoamDither: { value: 1 }, uFoamSoft: { value: 0 }, uShallowSmooth: { value: 0 }, uShallowTint: { value: 0 }, uShallowLight: { value: 2.2 }, uShallowReach: { value: 1900 }, uShallowCol: { value: new THREE.Vector3(0.36, 0.78, 0.74) }, uSeaGrid: { value: new THREE.Vector3(0, 0, 512) },
  uSeaMap: { value: Object.assign(new THREE.DataTexture(Float32Array.from([8192, 0, 0, 0, 8192, 0, 0, 0, 8192, 0, 0, 0, 8192, 0, 0, 0]), 2, 2, THREE.RGBAFormat, THREE.FloatType), { needsUpdate: true }) },
  uLagoonOn: { value: 0 }, uLagoon: { value: new THREE.Vector4(0, 0, 1, 1) }, uLagoonRot: { value: new THREE.Vector2(1, 0) }, uLagoonD: { value: 650 }, uLagoonVis: { value: 1100 }, uLagoonRim: { value: 0.3 }, uLagoonSurf: { value: 0.5 }, uLagoonCol: { value: new THREE.Vector3(0.3, 0.86, 0.8) }, uLagoonTint: { value: 0.75 }, uLagoonGlow: { value: 0 }, uLagoonView: { value: 0 } };
