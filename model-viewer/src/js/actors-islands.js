/* --- Actors on islands: every outdoor scene of this island, placed in its section --- */
function islandScenes(name) {
  const n = name.toLowerCase(), idx = n === 'citabau' ? 0 : ISLE_INDEX[n];
  if (idx === undefined || !state.scenes) return [];
  return state.scenes.filter(sc => sc && sc.mode === 1 && sc.island === idx);
}
// Outdoors a sprite is scaled with distance: CalculeScaleFactorSprite makes 70 screen pixels
// match 1000 world units at its depth, so one sprite pixel is 1000 / 70 world units. The
// projected point sits at the placement offset plus the hot spot from the sprite's top left.
const SPRITE_UNIT = 1000 / 70;
function spriteBillboard(spr, pal) {
  const cv = document.createElement('canvas'); cv.width = spr.w; cv.height = spr.h;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(spr.w, spr.h);
  for (let i = 0; i < spr.w * spr.h; i++) if (spr.mask[i]) { const c = spr.px[i] * 3; img.data.set([pal[c], pal[c + 1], pal[c + 2], 255], i * 4); }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, alphaTest: 0.5 }));
  sp.scale.set(spr.w * SPRITE_UNIT, spr.h * SPRITE_UNIT, 1);
  const ax = -(spr.dx + spr.hx), ay = -(spr.dy + spr.hy);   // the projected point, in sprite pixels from the top left
  sp.center.set(ax / Math.max(spr.w, 1), 1 - ay / Math.max(spr.h, 1));
  return sp;
}
const unitSphere = new THREE.SphereGeometry(1, 16, 12);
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
}
// the island's scenes in the picture: the first of each section, all of them, or the one chosen (View: Scenes)
function isleScenesShown(isle) {
  const all = islandScenes(isle.name), want = isle.sceneChoice || 'first', seen = new Set();
  return want === 'all' ? all : want === 'first' ? all.filter(sc => { const k = sc.cubeX + ',' + sc.cubeY; if (seen.has(k)) return false; seen.add(k); return true; })
    : all.filter(sc => String(sc.num) === want);
}
function addIslandActors(isle) {
  const all = islandScenes(isle.name), sel = opt('isleSceneSel');
  const want = isle.sceneChoice || 'first';
  sel.innerHTML = `<option value="first">first per section</option><option value="all">all ${all.length}</option>` +
    all.map(sc => `<option value="${sc.num}">${sc.num} · section ${sc.cubeX},${sc.cubeY}</option>`).join('');
  sel.value = want;
  const scenes = isleScenesShown(isle);
  const actors = new THREE.Group(), zonePts = [], zoneCols = [], trackPts = [];
  let models = 0, sprites = 0, spriteCount = 0;
  const markerGeo = new THREE.OctahedronGeometry(220);
  for (const sc of scenes) {
    const ox = sc.cubeX * SECTION, oz = sc.cubeY * SECTION;
    for (const o of [{ hero: true, ...HERO, x: sc.hero.x, y: sc.hero.y, z: sc.hero.z, beta: 0, flags: 0 }, ...sc.actors]) {
      const grp = new THREE.Group();
      const m = o.flags & SPRITE_3D ? null : actorModel(o);
      const spr = actorPicture(o);
      if (m) { for (let k = 0; k < 2; k++) if (m.g[k]) grp.add(new THREE.Mesh(m.g[k], actorMat[k])); for (const x of isleExtras(m, isle.colours.pal)) grp.add(x); models++; }
      else if (spr) { grp.add(spriteBillboard(spr, isle.colours.pal)); spriteCount++; }
      else {
        grp.add(new THREE.Mesh(markerGeo, new THREE.MeshBasicMaterial({ color: o.flags & SPRITE_3D ? 0x7dff8a : 0xff7d7d })));
        grp.children[0].position.y = 300; sprites++;
      }
      grp.position.set(ox + o.x, o.y, oz + o.z);
      grp.quaternion.setFromRotationMatrix(betaMatrix(o.beta || 0));
      grp.userData = { actor: o, scene: sc };
      actors.add(grp);
    }
    for (const z of sc.zones) {
      const [x0, y0, z0, x1, y1, z1] = z.box, c = new THREE.Color(ZONE_COLOURS[z.type] || '#ffffff');
      const v = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
      for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) {
        zonePts.push(ox + v[a][0], v[a][1], oz + v[a][2], ox + v[b][0], v[b][1], oz + v[b][2]);
        zoneCols.push(c.r, c.g, c.b, c.r, c.g, c.b);
      }
    }
    for (const t of sc.tracks) trackPts.push(ox + t[0], t[1], oz + t[2]);
  }
  isleLayers.actors = actors; islandRoot.add(actors); isle.shownScenes = scenes;
  const zg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(zonePts, 3)).setAttribute('color', new THREE.Float32BufferAttribute(zoneCols, 3));
  isleLayers.zones = new THREE.LineSegments(zg, new THREE.LineBasicMaterial({ vertexColors: true })); islandRoot.add(isleLayers.zones);
  isleLayers.tracks = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(trackPts, 3)),
    new THREE.PointsMaterial({ color: 0xffe080, size: 6, sizeAttenuation: false })); islandRoot.add(isleLayers.tracks);
  return { scenes: scenes.length, models, sprites, spriteCount };
}

