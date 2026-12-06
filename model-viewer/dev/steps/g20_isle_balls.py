import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- island actors: a model's lit balls as one mesh (each ball was its own draw: 331 of Citadel's ~700 draws a frame, the
#     shadow and contact passes drawing them again), made once per model and shared by every actor wearing it; its lines'
#     shape too (per palette), with one material for all ---
P.one("""const unitSphere = new THREE.SphereGeometry(1, 16, 12);
function isleExtras(m, pal) {
  const ex = m.extras; if (!ex) return [];
  const col = c => new THREE.Color().setRGB(pal[c * 3] / 255, pal[c * 3 + 1] / 255, pal[c * 3 + 2] / 255, THREE.SRGBColorSpace);
  const out = ex.spheres.map(q => {
    if (!q.transp) { const s = new THREE.Mesh(litSphereGeo(Math.max(q.r, 1), q.color, q.top), actorMat[0]); s.position.set(...q.at); return s; }   // a ball, lit
    const s = new THREE.Mesh(unitSphere, new THREE.MeshBasicMaterial({ color: col(q.color), transparent: q.transp, opacity: q.transp ? 0.5 : 1 }));
    s.position.set(...q.at); s.scale.setScalar(Math.max(q.r, 1)); return s;
  });
  if (ex.lines.length) {
    const pos = [], cols = [];
    for (const l of ex.lines) { const c = col(l.color); pos.push(...l.a, ...l.b); cols.push(c.r, c.g, c.b, c.r, c.g, c.b); }
    out.push(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)),
      new THREE.LineBasicMaterial({ vertexColors: true })));
  }
  return out;
}""", """const unitSphere = new THREE.SphereGeometry(1, 16, 12);
// a model's lit balls, each where it sits, as one geometry (the same as a mesh per ball); null when it has none
function isleBallsGeo(m) {
  if (m.isleBalls !== undefined) return m.isleBalls;
  const q = m.extras ? m.extras.spheres.filter(s => !s.transp) : [];
  if (!q.length) return (m.isleBalls = null);
  const parts = q.map(s => litSphereGeo(Math.max(s.r, 1), s.color, s.top)), g = new THREE.BufferGeometry();
  for (const name of Object.keys(parts[0].attributes)) {
    const out = new Float32Array(parts.reduce((t, p) => t + p.attributes[name].array.length, 0)); let o = 0;
    parts.forEach((p, i) => { const a = p.attributes[name].array; out.set(a, o);
      if (name === 'position') { const [x, y, z] = q[i].at; for (let k = o; k < o + a.length; k += 3) { out[k] += x; out[k + 1] += y; out[k + 2] += z; } }
      o += a.length; });
    g.setAttribute(name, new THREE.Float32BufferAttribute(out, parts[0].attributes[name].itemSize));
  }
  parts.forEach(p => p.dispose());
  return (m.isleBalls = g);
}
const isleLineMat = new THREE.LineBasicMaterial({ vertexColors: true });
function isleExtras(m, pal) {
  const ex = m.extras; if (!ex) return [];
  const col = c => new THREE.Color().setRGB(pal[c * 3] / 255, pal[c * 3 + 1] / 255, pal[c * 3 + 2] / 255, THREE.SRGBColorSpace);
  const out = [], bg = isleBallsGeo(m);
  if (bg) out.push(new THREE.Mesh(bg, actorMat[0]));   // its balls, lit
  for (const q of ex.spheres) if (q.transp) {
    const s = new THREE.Mesh(unitSphere, new THREE.MeshBasicMaterial({ color: col(q.color), transparent: q.transp, opacity: q.transp ? 0.5 : 1 }));
    s.position.set(...q.at); s.scale.setScalar(Math.max(q.r, 1)); out.push(s);
  }
  if (ex.lines.length) {
    let L = m.isleLines; if (!L || L.pal !== pal) {
      const pos = [], cols = [];
      for (const l of ex.lines) { const c = col(l.color); pos.push(...l.a, ...l.b); cols.push(c.r, c.g, c.b, c.r, c.g, c.b); }
      L = m.isleLines = { pal, geo: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)) };
    }
    out.push(new THREE.LineSegments(L.geo, isleLineMat));
  }
  return out;
}""")
P.save()
