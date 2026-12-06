// Hot-swapping shader edits into the running page (for development: no reload, no game files read again, no island built
// again, and no freeze). pairs: [{ a, b }] — GLSL text as it was and as it is now. Every material in the scene whose shader
// holds `a` gets a copy with `b` instead (the same uniforms, so it stays live); the copies compile in the background
// (KHR_parallel_shader_compile, via renderer.compileAsync) while the old ones keep drawing, then they're swapped in.
// Works for changes inside the shaders' own text; a change that adds a uniform, or JavaScript, still needs a reload.
// Materials made later from the page's own strings (a lagoon rebuilt, say) get the old text until the next reload:
// window.lbaHotPairs keeps the pairs and lbaHotAgain(L) lays them on again.
window.lbaHot = async (L, pairs, log = () => {}) => {
  const T = await import('three'), users = new Map(), add = (m, o, slot) => { if (!m || !(m.isShaderMaterial || m.isRawShaderMaterial)) return; if (!users.has(m)) users.set(m, []); users.get(m).push([o, slot]); };
  L.scene.traverse(o => {
    if (Array.isArray(o.material)) o.material.forEach((m, i) => add(m, o, i)); else add(o.material, o, 'material');
    add(o.customDepthMaterial, o, 'customDepthMaterial'); add(o.customDistanceMaterial, o, 'customDistanceMaterial');
  });
  const fresh = new Map(), missing = [];
  for (const { a, b } of pairs) {
    let found = false;
    for (const m of users.keys()) {
      const cur = fresh.get(m) || m;
      for (const k of ['fragmentShader', 'vertexShader']) if (typeof cur[k] === 'string' && cur[k].includes(a)) {
        if (!fresh.has(m)) { const c = m.clone(); c.uniforms = m.uniforms; c.defines = m.defines; fresh.set(m, c); }
        const c = fresh.get(m); c[k] = c[k].split(a).join(b); found = true;
      }
    }
    if (!found) missing.push(a.slice(0, 80));
  }
  window.lbaHotPairs = (window.lbaHotPairs || []).concat(pairs);
  if (!fresh.size) return { materials: 0, notFound: missing };
  // compile the copies off to the side (each on a stand-in of the kind of object that uses it), the old ones still drawing
  const side = new T.Scene(), t0 = performance.now();
  for (const [m, c] of fresh) { const [o] = users.get(m)[0]; const g = o.geometry || new T.BufferGeometry();
    const s = o.isInstancedMesh ? new T.InstancedMesh(g, c, 1) : o.isLineSegments ? new T.LineSegments(g, c) : o.isPoints ? new T.Points(g, c) : new T.Mesh(g, c);
    s.frustumCulled = false; side.add(s); }
  log(`compiling ${fresh.size} material(s) in the background…`);
  await L.renderer.compileAsync(side, L.camera, L.scene);
  for (const [m, c] of fresh) for (const [o, slot] of users.get(m)) { if (typeof slot === 'number') o.material[slot] = c; else o[slot] = c; }
  // and every reference the page keeps to the old ones (a look keeps a thing's own material to put back, a glow its
  // material…): pointed at the new — else a look undone would bring back the old shader, or a hidden part (the
  // lighthouse's old cone) would show again. The old materials are left alone (not disposed): something may still hold them
  L.scene.traverse(o => { const u = o.userData; if (!u) return; for (const k of Object.keys(u)) { const v = u[k]; if (v && fresh.has(v)) u[k] = fresh.get(v); } });
  return { materials: fresh.size, notFound: missing, seconds: +((performance.now() - t0) / 1000).toFixed(1) };
};
window.lbaHotAgain = L => window.lbaHot(L, (window.lbaHotPairs || []).splice(0));
// one call from the outside: read parts/hot-pairs.json and swap it in (window.lbaHotLast holds how it went)
window.lbaHotFile = L => { window.lbaHotLast = { busy: true }; return fetch('parts/hot-pairs.json?v=' + Date.now()).then(r => r.json()).then(p => window.lbaHot(L, p)).then(r => (window.lbaHotLast = r), e => (window.lbaHotLast = { error: String(e) })); };
'ok';
