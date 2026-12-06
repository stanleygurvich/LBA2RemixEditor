/* ==========================================================================
   Export the current model as .glb (the pose on screen, colours and textures baked)
   ========================================================================== */
document.getElementById('exportBtn').addEventListener('click', () => {
  if (state.mode === 'room') {   // the room as drawn, at the game's own pixel size
    if (!isoView.img) return;
    isoView.img.toBlob(blob => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = `room_${isoView.room.n}${isoView.maxY < CUBE_Y - 1 ? `_cut${isoView.maxY}` : ''}.png`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000); status(`Saved ${a.download}`);
    });
    return;
  }
  const b = state.body; if (!b) return;
  const root = new THREE.Group(); root.name = state.list[state.selected].label;
  const colPos = [], colCol = [], texPos = [], texUV = [];
  const W = state.posed ? state.posed.P : b.world;   // the pose on screen
  const page = state.livePage || state.page;   // animated boxes are baked as their current frame
  const bakePage = keyed => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(256, 256);
    for (let i = 0; i < 65536; i++) { const c = page[i]; img.data.set([state.palette[c * 3], state.palette[c * 3 + 1], state.palette[c * 3 + 2], keyed && c === 0 ? 0 : 255], i * 4); }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false; return t;
  };
  const canvasTex = page ? bakePage(false) : null;
  const keyPos = [], keyUV = [];   // "inc" faces: texel 0 is see-through
  for (const p of b.polys) {
    const tris = p.quad ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]];
    const textured = p.uv && canvasTex;
    const keyed = p.rtype >= 12 && p.rtype <= 15 || p.rtype >= 20;
    let t, du = 0, dv = 0;
    if (textured) {
      t = b.textures[p.tex] || { offset: 0, maskU: 255, maskV: 255 };
      // wrap the face's UVs into its tile so a plain texture lookup matches the repeat mask
      const us = [], vs = []; for (let k = 0; k < p.verts.length; k++) { us.push(p.uv[k * 2] / 256); vs.push(p.uv[k * 2 + 1] / 256); }
      const su = t.maskU + 1, sv = t.maskV + 1;
      du = Math.floor(Math.min(...us) / su) * su; dv = Math.floor(Math.min(...vs) / sv) * sv;
    }
    for (const tri of tris) for (const vi of tri) {
      const v = p.verts[vi], xyz = [W[v * 3], W[v * 3 + 1], W[v * 3 + 2]];
      if (textured) {
        (keyed ? keyPos : texPos).push(...xyz);
        const ox = t.offset & 255, oy = t.offset >> 8;
        (keyed ? keyUV : texUV).push((ox + p.uv[vi * 2] / 256 - du) / 256, (oy + p.uv[vi * 2 + 1] / 256 - dv) / 256);
      } else {
        colPos.push(...xyz);
        // bake the game's shade at a typical 40° to the light; the stored normal's length caps it, as in the game
        const li = lightIndex(b, p, v), k = polyKind(p);
        let shade = 0;
        if ((k === 1 || k === 5) && li >= 0) {
          const n = lightNormal(b, li, state.posed ? state.posed.NR : b.normalsRaw, state.posed ? state.posed.NF : b.faceNormalsRaw, [0, 0, 0]);
          shade = Math.floor(Math.round(Math.hypot(...n) * 0.766 * 15360 / 65536) / 256);
        }
        const c = palColor((p.color & 0xff) + shade).convertSRGBToLinear();
        colCol.push(c.r, c.g, c.b);
      }
    }
  }
  if (colPos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(colPos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colCol, 3));
    g.computeVertexNormals();
    root.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, flatShading: true })));
  }
  if (texPos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(texPos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(texUV, 2));
    g.computeVertexNormals();
    root.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: canvasTex, roughness: 0.9, side: THREE.DoubleSide, flatShading: true })));
  }
  if (keyPos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(keyPos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(keyUV, 2));
    g.computeVertexNormals();
    root.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: bakePage(true), alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide, flatShading: true })));
  }
  root.scale.setScalar(0.001);   // engine units → roughly metres for Blender
  new GLTFExporter().parse(root, glb => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
    a.download = root.name.replace(/[^\w.-]+/g, '_') + '.glb'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    status(`Exported ${a.download}${texPos.length && !canvasTex ? ' (no textures: open RESS.HQR first)' : ''}`);
  }, err => status('Export failed: ' + err.message, true), { binary: true });
});

