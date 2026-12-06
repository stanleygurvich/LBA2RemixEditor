import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- the lagoon's value noise: each lattice corner's hash remembered (a small table by a mix of its two numbers), so the
#     floor's points, which share their corners with their neighbours, rarely need a sine (it was 3.6 million of them, the
#     most of the lagoon's build); the same values ---
P.one("""const lagHash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };""",
      """const LAG_HC = { i: new Int32Array(65536).fill(0x7fffffff), j: new Int32Array(65536).fill(0x7fffffff), v: new Float64Array(65536) };   // (x, y: the noise's whole-number corners)
const lagHash = (x, y) => {
  const s = (Math.imul(x, 0x9E3779B1) ^ Math.imul(y, 0x85EBCA77)) >>> 16, H = LAG_HC;
  if (H.i[s] === x && H.j[s] === y) return H.v[s];
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453, v = h - Math.floor(h); H.i[s] = x; H.j[s] = y; H.v[s] = v; return v;
};""")
P.save()
