/* --- Editing lights, one by one ---
   Every light on an island can have its own colour, intensity and reach: a lamp found from its glow, an object you
   made a light, or a light you put down anywhere (Alt+click on the ground). "Glowing beam" draws the object itself as
   light (added, fading along its length) shining from its pivot: the lighthouse's ray. Kept in this browser. */
function saveLights() { try { localStorage.setItem('lba2.lights', JSON.stringify({ inst: Object.fromEntries(lampCfg.inst), free: Object.fromEntries(lampCfg.free) })); } catch { } }
try {
  const saved = JSON.parse(localStorage.getItem('lba2.lights') || 'null');
  if (saved && typeof saved === 'object') {
    if (saved.inst && typeof saved.inst === 'object') lampCfg.inst = new Map(Object.entries(saved.inst));
    if (saved.free && typeof saved.free === 'object') lampCfg.free = new Map(Object.entries(saved.free).filter(([, v]) => Array.isArray(v)));
  }
} catch { }
var looksReady = false;
const decorKey = (isle, sec, d) => `${isle.name}:${sec.id}:${d.index}`;
// scene actors shown on an island (the lighthouse's ray is one) can be lights and have a look too
const actorKey = (isle, g) => `${isle.name}:a${g.userData.scene ? g.userData.scene.num : '-'}:${g.userData.actor.index ?? 'hero'}`;
let actorMapCache = { layer: null, n: -1, first: null, map: new Map() };
function actorGroups() {   // key → group, for the actors shown now
  const A = isleLayers.actors, isle = state.isleShown; if (!A || !isle) return actorMapCache.map;
  const c = actorMapCache;
  if (c.layer === A && c.n === A.children.length && c.first === A.children[0]) return c.map;
  const map = new Map(); for (const g of A.children) if (g.userData && g.userData.actor) map.set(actorKey(isle, g), g);
  actorMapCache = { layer: A, n: A.children.length, first: A.children[0], map }; return map;
}
// where an object you made a light shines from: its glow, or near its top
function spotOf(isle, n) {
  const g = glowSpot(isle, n, true); if (g) return g;
  const bm = isleBody(isle, n), b = bm && bm.body.header.bbox;
  return b ? [(b[0] + b[1]) / 2, b[2] + (b[3] - b[2]) * 0.85, (b[4] + b[5]) / 2] : null;
}
// a model's own meshes (not the parts a look adds), and the k-th of them (island objects: which of the model's two)
function ownMeshes(g) { return g.children.filter(c => c.isMesh && !c.userData.lookAdded && (c.userData.geo0 || c.geometry).attributes.aColor); }
function ownMesh(g, k) {
  const own = ownMeshes(g);
  if (g.userData.decor) { const bm = state.isleShown && isleBody(state.isleShown, g.userData.decor.body); return (bm && own.find(c => (c.userData.geo0 || c.geometry) === bm.g[k])) || null; }
  return own[k] || null;
}
function meshK(g, mesh) {
  if (mesh.userData.partK !== undefined) return mesh.userData.partK;
  if (g.userData.decor) { const bm = isleBody(state.isleShown, g.userData.decor.body); return bm && (mesh.userData.geo0 || mesh.geometry) === bm.g[1] ? 1 : 0; }
  return Math.max(0, ownMeshes(g).indexOf(mesh));
}
// the faces of one colour of a model, cut out (with the rest), or the whole model when col is null. A glowing part
// shines from its root, its point nearest the model's own axis (the lighthouse's lantern), out to its farthest point.
// a look's part as some faces: "f:17-32,40" (sorted, runs joined) and back
function faceKeyOf(list) { const a = [...new Set(list)].sort((x, y) => x - y), out = []; for (let i = 0; i < a.length; i++) { let j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; out.push(j > i ? `${a[i]}-${a[j]}` : `${a[i]}`); i = j; } return 'f:' + out.join(','); }
function faceSetOf(key) { return new Set(String(key).slice(2).split(',').filter(Boolean).flatMap(r => { const [x, y] = r.split('-').map(Number); const o = []; for (let i = x; i <= (isFinite(y) ? y : x); i++) o.push(i); return o; })); }
const isFaceKey = c => typeof c === 'string' && c.startsWith('f:');
// does a look belong to what is picked: the same part, or (faces) any of the same faces
function lookMatches(lk, t) { const a = lk ? lk.part ?? null : undefined, b = t.col; if (a === b) return true; if (isFaceKey(a) && isFaceKey(b)) { const A = faceSetOf(a); for (const i of faceSetOf(b)) if (A.has(i)) return true; } return false; }
function lookWhat(part) { return part === null || part === undefined ? 'the whole model' : isFaceKey(part) ? `${faceSetOf(part).size} face${faceSetOf(part).size === 1 ? '' : 's'}` : `colour ${part & 255}`; }
function partInfo(g, k, col) {
  if (col === null || col === undefined) {
    if (!g.userData.wholeInfo) {
      const box = new THREE.Box3();
      for (const m of ownMeshes(g)) { const s = m.userData.geo0 || m.geometry; if (!s.boundingBox) s.computeBoundingBox(); box.union(s.boundingBox); }
      g.userData.wholeInfo = box.isEmpty() ? null : { whole: true, origin: [0, (box.min.y + box.max.y) / 2, 0], len: Math.max(box.getSize(new THREE.Vector3()).length(), 500),
        top: [(box.min.x + box.max.x) / 2, box.min.y + (box.max.y - box.min.y) * 0.85, (box.min.z + box.max.z) / 2] };
    }
    return g.userData.wholeInfo;
  }
  const m = ownMesh(g, k), src = m && (m.userData.geo0 || m.geometry); if (!src || !src.attributes.aColor) return null;
  const cache = src.userData.parts || (src.userData.parts = new Map());
  if (cache.has(col)) return cache.get(col);
  const ac = src.attributes.aColor.array, keep = [], beam = []; let v = null;
  // a part is a colour of the model, or ("f:17-32,40") some of its faces: when one colour covers parts that should differ
  const fset = isFaceKey(col) ? faceSetOf(col) : null, pof = src.userData.polyOf;
  for (let t = 0; t < ac.length; t += 3) ((fset ? !!(pof && fset.has(pof[t / 3])) : Math.round(ac[t]) === col) ? beam : keep).push(t);
  if (beam.length) {
    const sub = list => {
      const geo = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(src.attributes)) {
        const sz = a.itemSize, arr = new a.array.constructor(list.length * 3 * sz);
        list.forEach((t, j) => arr.set(a.array.subarray(t * sz, (t + 3) * sz), j * 3 * sz));
        geo.setAttribute(name, new THREE.BufferAttribute(arr, sz));
      }
      if (src.userData.polyOf) geo.userData.polyOf = list.map(t => src.userData.polyOf[t / 3]);
      return geo;
    };
    const geo = sub(beam), rest = sub(keep), P = geo.attributes.position.array;
    let o = [0, 0, 0], best = Infinity, len = 0;
    for (let i = 0; i < P.length; i += 3) { const r = Math.hypot(P[i], P[i + 2]); if (r < best) { best = r; o = [P[i], P[i + 1], P[i + 2]]; } }
    for (let i = 0; i < P.length; i += 3) len = Math.max(len, Math.hypot(P[i] - o[0], P[i + 1] - o[1], P[i + 2] - o[2]));
    v = { whole: false, k, geo, rest, origin: o, len: Math.max(len, 500) };
  }
  cache.set(col, v); return v;
}
// what a selection points at: { key, g, d, sec } (an island object) or { key, g, actor: true } (a scene actor)
function thingOf(sel) {
  const isle = state.isleShown; if (!sel || !isle || sel.kind === 'free') return null;
  if (sel.kind === 'beacon') return thingOf(sel.owner);
  if (sel.kind === 'actor') { const g = actorGroups().get(sel.key); return g ? { key: sel.key, g, actor: true } : null; }
  const g = isleEdit.groupOf && isleEdit.groupOf.get(sel.d); return g ? { key: sel.key, g, d: sel.d, sec: sel.sec } : null;
}
// the light a thing gives, or null: { key, spot (model space), col, k (intensity), reach (× the panel's), beam (its glowing part), ofs }
function thingLight(isle, t) {
  const rec = lampCfg.inst.get(tk(t));
  if (rec && rec.off) return null;
  let spot = t.d ? lampSpot(isle, t.d.body) : null;
  if (!spot && rec && rec.force) spot = t.d ? spotOf(isle, t.d.body) : ((partInfo(t.g, 0, null) || {}).top || null);
  if (!spot && !(rec && rec.beam)) return null;
  const beam = rec && rec.beam ? partInfo(t.g, rec.beamGeo ?? 0, rec.beamCol ?? null) : null;
  if (beam) spot = beam.origin;   // a beam shines from its root
  if (!spot) return null;
  return { key: t.key, spot, col: (rec && rec.col) || art('lamp'), k: rec && rec.pow !== undefined ? rec.pow : 1, reach: rec && rec.reach !== undefined ? rec.reach : 1,
    beam, beamShadow: !!(rec && rec.beamShadow), part: rec ? rec.beamCol ?? null : null, partK: rec ? rec.beamGeo ?? 0 : 0, ofs: rec && rec.ofs };
}
function decorLight(isle, sec, d) { const g = isleEdit.groupOf && isleEdit.groupOf.get(d); return g ? thingLight(isle, { key: decorKey(isle, sec, d), rk: recKey(isle, sec, d), g, d, sec }) : null; }
function beamMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: { uCol: { value: new THREE.Color() }, uOrigin: { value: new THREE.Vector3() }, uLen: { value: 3000 }, uPow: { value: 1 } },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uCol, uOrigin; uniform float uLen, uPow; varying vec3 vW;
      void main() { float a = (1.0 - smoothstep(0.0, uLen, distance(vW, uOrigin))) * 0.7 * uPow; gl_FragColor = vec4(uCol * a, 1.0); }` });
}
// a surface drawn through a screen door, so it is partly seen (its own material, so its own amount)
function doorMaterial(m, glass) {
  return new THREE.ShaderMaterial({ uniforms: { ...m.uniforms, uSeeThrough: { value: 1 }, uGlass: { value: glass || 0 }, uGlassMode: { value: 0 }, uGlassHL: { value: 0 } }, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader,
    glslVersion: m.glslVersion, side: m.side, transparent: m.transparent, depthWrite: m.depthWrite });
}

