/* ==========================================================================
   Built-in demo model + self-test (no game data needed)
   ========================================================================== */
function buildDemoBody() {
  // group 0: torso cube (8) + sign quad (4); group 1: head cube (8), pivot = torso top point 4
  const torso = [[-200,0,-120],[200,0,-120],[200,0,120],[-200,0,120],[-200,500,-120],[200,500,-120],[200,500,120],[-200,500,120]];
  const sign = [[-120,120,121],[120,120,121],[120,380,121],[-120,380,121]];
  const head = [[0,0,-100],[260,0,-100],[260,240,-100],[0,240,-100],[0,0,100],[260,0,100],[260,240,100],[0,240,100]]
    .map(([x, y, z]) => [x + 70, y, z + 120]);   // relative to pivot point 4 (-200,500,-120)
  const pts = [...torso, ...sign, ...head];
  const groups = [[0, 0, 12, 0], [0, 4, 8, 0]];
  const cubeFaces = [[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
  const flatQuads = cubeFaces.map((f, i) => ({ v: f, color: 0x10 * (1 + i % 3) }));
  const headQuads = cubeFaces.map(f => ({ v: f.map(k => k + 12), color: 0x70 }));
  const texQuad = { v: [8, 9, 10, 11], uv: [0, 0, 128, 0, 128, 128, 0, 128].map(x => x << 8) };
  const normals = pts.map((p, i) => { const c = i < 8 ? [0, 250, 0] : i < 12 ? [0, 250, -400] : [130, 120, 0]; const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; const l = Math.hypot(...d) || 1; return d.map(x => Math.round(x / l * 16384)); });

  const sec = { groups: groups.length * 8, points: pts.length * 8, normals: normals.length * 8, normFaces: 0,
    polys: (8 + flatQuads.length * 12) + (8 + headQuads.length * 12) + (8 + 32), lines: 8, spheres: 8, textures: 4 };
  const order = ['groups','points','normals','normFaces','polys','lines','spheres','textures'];
  const offs = {}; let o = 0x60; for (const k of order) { offs[k] = o; o += sec[k]; }
  const buf = new ArrayBuffer(o), dv = new DataView(buf);
  const counts = { groups: groups.length, points: pts.length, normals: normals.length, normFaces: 0,
    polys: flatQuads.length + headQuads.length + 1, lines: 1, spheres: 1, textures: 1 };
  dv.setInt32(0, 0x100 | 0x10, true); dv.setInt16(4, 0x60, true);
  [-200, 340, 0, 740, -120, 220].forEach((v, k) => dv.setInt32(8 + k * 4, v, true));
  order.forEach((k, i) => { dv.setInt32(32 + i * 8, counts[k], true); dv.setInt32(36 + i * 8, offs[k], true); });
  groups.forEach((g, i) => g.forEach((v, k) => dv.setUint16(offs.groups + i * 8 + k * 2, v, true)));
  pts.forEach((p, i) => { p.forEach((v, k) => dv.setInt16(offs.points + i * 8 + k * 2, v, true)); dv.setInt16(offs.points + i * 8 + 6, i < 12 ? 0 : 1, true); });
  normals.forEach((n, i) => n.forEach((v, k) => dv.setInt16(offs.normals + i * 8 + k * 2, v, true)));
  let w = offs.polys;
  const block = (type, recs, rs, fill) => { dv.setUint16(w, type, true); dv.setUint16(w + 2, recs.length, true); dv.setUint32(w + 4, 8 + recs.length * rs, true); w += 8; recs.forEach(r => { fill(r); w += rs; }); };
  block(0x8000 | 1, flatQuads, 12, r => { r.v.forEach((v, k) => dv.setUint16(w + k * 2, v, true)); dv.setUint16(w + 8, r.color, true); });
  block(0x8000 | 4, headQuads, 12, r => { r.v.forEach((v, k) => dv.setUint16(w + k * 2, v, true)); dv.setUint16(w + 8, r.color, true); });
  block(0x8000 | 9, [texQuad], 32, r => { r.v.forEach((v, k) => dv.setUint16(w + k * 2, v, true)); r.uv.forEach((v, k) => dv.setUint16(w + 12 + k * 2, v, true)); dv.setUint16(w + 28, 0, true); });
  [1, 0x40, 3, 14].forEach((v, k) => dv.setUint16(offs.lines + k * 2, v, true));          // antenna: torso pt 3 → head pt 14
  [1, 0xa0, 18, 45].forEach((v, k) => dv.setUint16(offs.spheres + k * 2, v, true));       // pompom on head pt 18
  dv.setUint32(offs.textures, (0x3f3f << 16) | 0, true);                                  // 64×64 tile at page origin, repeating
  return new Uint8Array(buf);
}

// frames: [{time, recs: [[type, a, b, c] per group from 1]}], in the ANIM.HQR layout
function buildAnim(nbGroups, loop, frames) {
  const fsize = (nbGroups + 1) * 8, buf = new ArrayBuffer(8 + frames.length * fsize), dv = new DataView(buf);
  dv.setUint16(0, frames.length, true); dv.setUint16(2, nbGroups, true); dv.setUint16(4, loop, true);
  frames.forEach((f, i) => {
    const o = 8 + i * fsize; dv.setUint16(o, f.time, true);
    f.recs.forEach((r, g) => { dv.setUint16(o + 16 + g * 8, r[0], true); for (let k = 1; k < 4; k++) dv.setInt16(o + 16 + g * 8 + k * 2, r[k], true); });
  });
  return new Uint8Array(buf);
}
// demo: the head nods (alpha) and turns (beta), then loops from keyframe 1
const demoAnim = () => buildAnim(2, 1, [
  { time: 400, recs: [[0, 0, 0, 0]] }, { time: 500, recs: [[0, 3800, 0, 0]] },
  { time: 500, recs: [[0, 300, 600, 0]] }, { time: 500, recs: [[0, 0, 3500, 0]] }]);

function demoPage() {
  const page = new Uint8Array(65536);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const ring = Math.hypot(x - 31.5, y - 31.5);
    page[y * 256 + x] = ring < 10 ? 0xc6 : ring < 22 ? 0x9a + (((x >> 3) + (y >> 3)) & 1) * 4 : 0x52 + ((x ^ y) & 4 ? 6 : 0);
  }
  return page;
}

function selfTest() {
  const results = [];
  const check = (name, ok) => results.push((ok ? 'PASS ' : 'FAIL ') + name);
  const sample = new Uint8Array(3000).map((_, i) => (i * 7 + (i >> 5)) & 0x3f);
  for (const m of [1, 2]) {
    const enc = lzEncode(sample, m), dec = lzDecode(enc, sample.length, m);
    check(`LZ method ${m} round-trip (${sample.length} → ${enc.length} bytes)`, dec.every((v, i) => v === sample[i]));
  }
  const body = buildDemoBody();
  const hqr = parseHqr(buildHqr([{ data: body, method: 2 }, null, { data: body, method: 0 }, { data: body, method: 1 }]));
  check('HQR has 4 slots, slot 1 empty', hqr.length === 4 && hqr[1].empty);
  check('LZMIT entry decodes to the original body', hqrEntryData(hqr[0]).every((v, i) => v === body[i]));
  check('LZSS entry decodes to the original body', hqrEntryData(hqr[3]).every((v, i) => v === body[i]));
  const pb = parseBody(hqrEntryData(hqr[2]));
  check('body: 20 points, 2 groups, 13 polys, 1 line, 1 sphere, 1 texture',
    pb.header.nb_points === 20 && pb.groups.length === 2 && pb.polys.length === 13 && pb.lines.length === 1 && pb.spheres.length === 1 && pb.textures.length === 1);
  check('head group placed on its pivot (pt 12 at x=-130, y=500)', pb.world[36] === -130 && pb.world[37] === 500);
  check('textured quad UVs and repeat mask read', pb.polys[12].uv[2] === 128 << 8 && pb.textures[0].maskU === 63 && pb.textures[0].maskV === 63);
  let rejected = false; try { parseBody(new Uint8Array(200)); } catch { rejected = true; }
  check('rejects data that is not a body', rejected);

  const rest = poseBody(pb, null);
  check('rest pose with no animation matches the parsed body', rest.P.every((v, i) => Math.abs(v - pb.world[i]) < 1e-3));
  const an = parseAnim(buildAnim(2, 1, [{ time: 0, recs: [[0, 0, 0, 0]] }, { time: 300, recs: [[0, 0, 1024, 0]] }, { time: 300, recs: [[1, 0, 100, 0]] }]));
  check('animation header and keyframes read', an.nbFrames === 3 && an.nbGroups === 2 && an.loop === 1 && an.frames[1].time === 300 && an.frames[1].groups[0].b === 1024 && an.duration === 600);
  const near = (P, i, x, y, z) => Math.abs(P[i * 3] - x) < 1e-3 && Math.abs(P[i * 3 + 1] - y) < 1e-3 && Math.abs(P[i * 3 + 2] - z) < 1e-3;
  const turned = poseBody(pb, animGroupsAt(an, 0, 1, 1));
  check('quarter turn (beta 1024) swings the head about its pivot (pt 12 → -180, 500, -190)', near(turned.P, 12, -180, 500, -190) && near(turned.P, 0, -200, 0, -120));
  const moved = poseBody(pb, animGroupsAt(an, 2, 2, 0));
  check('translate record shifts the head (pt 12 → -130, 600, -100)', near(moved.P, 12, -130, 600, -100));
  const wrap = animGroupsAt(parseAnim(buildAnim(2, 0, [{ time: 0, recs: [[0, 4000, 0, 0]] }, { time: 100, recs: [[0, 100, 0, 0]] }])), 0, 1, 0.5);
  check('interpolation takes the short way round (4000 → 100 at half = 4098)', Math.abs(wrap[0].a - 4098) < 1e-9);

  // a one-section island: square (0,0) textured with Sens 1, square (1,0) empty, one object
  const i32 = a => new Uint8Array(new Int32Array(a).buffer), u = n => new Uint8Array(n);
  const map = u(256); map[2 * 16 + 5] = 1;                       // section at x=5, z=2
  const grd = new Uint32Array(8192); grd[0] = (1 << 16) | (3 << 4) | 7; grd[1] = (2 << 6) | (12 << 12) | 4;
  const ys = new Int16Array(4225); ys[1] = 300;                 // vertex (1,0) raised
  const lum = u(4225).fill(9);
  const txd = new Uint16Array(6).map((_, k) => (k + 1) * 256);
  const dob = i32([3, 1000, 200, 3000, 0, (-5 << 16) | 1024, 0, 0, 0, 0, 0, 0]);
  const isleHqr = parseHqr(buildHqr([map, u(65536), u(65536), i32([0, 0, 1, 9000, 0, 0, 0, 0, -1, -1]), dob,
    new Uint8Array(grd.buffer), new Uint8Array(txd.buffer), new Uint8Array(ys.buffer), lum].map(data => ({ data, method: 0 }))));
  const isl = parseIsland(isleHqr), sec = isl.sections[0];
  check('island: one section at 5,2 with one object', isl.sections.length === 1 && sec.cx === 5 && sec.cz === 2 && sec.decors.length === 1);
  check('island object: body 3, turn 1024, shown by game variable -5', sec.decors[0].body === 3 && sec.decors[0].beta === 1024 && sec.decors[0].numvar === -5);
  const tg = buildTerrainGeometry(sec), tp = tg.attributes.position.array;
  check('ground: 2 triangles from the one drawn square', tg.userData.words.length === 2);
  check('Sens 1 splits along p3→p1 (first triangle starts at (1,0), raised to 300)',
    tp[0] === 5 * SECTION + SQUARE && tp[1] === 300 && tp[2] === 2 * SECTION && tp[3] === 5 * SECTION && tp[5] === 2 * SECTION);
  check('ground UVs, light and modes read (u = 1, light (9×256−255)/256, gouraud texture, bank 7)',
    tg.attributes.aUV.array[0] === 1 && Math.abs(tg.attributes.aLight.array[0] - (9 * 256 - 255) / 256) < 1e-6 && tg.attributes.aInfo.array[1] === 3 && tg.attributes.aInfo.array[0] === 7);
  const turned90 = new THREE.Vector3(100, 0, 0).applyMatrix4(betaMatrix(1024));
  check('object turn 1024 takes +X to −Z (matches the game\'s stored bounds)', Math.abs(turned90.z + 100) < 1e-9 && Math.abs(turned90.x) < 1e-9);

  // a tiny LBA_BKG.HQR: one room, one block library, one brick sprite, a scene table
  const hdr = new DataView(new ArrayBuffer(28)); [1, 2, 2, 3, 1, 500].forEach((v, k) => hdr.setUint16(k * 2, v, true));
  const gridBytes = [...u(34)], cols = [];
  const emptyCol = [1, 0x18], col = [3, 0x01, 0x81, 1, 0, 0x40, 1, 1];   // 2 empty, 2 × (block 1, brick 0), 1 × (block 1, brick 1)
  for (let i = 0; i < 4096; i++) cols.push(i === 3 * 64 + 2 ? 8194 : 8192);   // offsets from the end of the header; column x=2, z=3 is the special one
  for (const c of cols) gridBytes.push(c & 255, c >> 8);
  gridBytes.push(...emptyCol, ...col);
  const bll = new Uint8Array([4, 0, 0, 0, 1, 2, 1, 1, 0, 1, 0, 2, 5, 1, 0]);   // block 0: 1×2×1, bricks (shape 1) and (shape 2, code 5), both sprite 1
  const spr = new Uint8Array([3, 2, 0xff, 2, 2, 0x41, 7, 8, 0x80, 9, 2, 0x00, 0xc1, 5]);
  const tab = new Uint8Array([1, 0, 2, 0, 1, 0]);
  const bk = parseBkg(parseHqr(buildHqr([new Uint8Array(hdr.buffer), new Uint8Array(gridBytes), bll, spr, tab].map(data => ({ data, method: 0 })))));
  check('interiors: header read, room 0 used by interior scenes 0 and 2 (not the exterior one)', bk.rooms === 1 && String(bk.scenesOf.get(0)) === '0,2');
  const rg = parseRoomGrid(bk, 0), cellAt = (x, y, z) => [rg.cells[((z * 64 + x) * 25 + y) * 2], rg.cells[((z * 64 + x) * 25 + y) * 2 + 1]];
  check('room column runs: skip 2, repeat a pair twice, then one pair', String(cellAt(2, 1, 3)) === '0,0' && String(cellAt(2, 2, 3)) === '1,0' && String(cellAt(2, 3, 3)) === '1,0' && String(cellAt(2, 4, 3)) === '1,1' && String(cellAt(2, 5, 3)) === '0,0' && String(cellAt(3, 2, 3)) === '0,0');
  const blk = roomLibrary(bk, 0).blocks[0];
  check('block library: 1×2×1 block, second brick has shape 2, code 5', blk.dx === 1 && blk.dy === 2 && blk.bricks[1].shape === 2 && blk.bricks[1].code === 5 && blk.bricks[1].brick === 1);
  const sp = roomBrick(bk, 1);
  check('brick sprite: copy, repeat, skip and opcode 3 (repeat), signed hot spot', sp.hx === -1 && sp.hy === 2 && String([...sp.px.slice(0, 3)]) === '7,8,9' && String([...sp.mask.slice(3)]) === '0,1,1' && sp.px[4] === 5 && sp.px[5] === 5);
  const rr = renderRoom(bk, rg), X = 24 * (2 - 3) + ISO_OX - 1, Y = 12 * 5 - 15 * 4 + ISO_OY + 2;
  check('room drawn on the 24/12/15 lattice (3 bricks; cell y=4 at its pixel)', rr.drawn === 3 && rr.idx[Y * ISO_W + X] === 7 && rr.who[Y * ISO_W + X] === (3 * 64 + 2) * 25 + 4);

  // a scene with every variable-length part: scripts, a 3DS sprite actor, a zone, a track point, a patch
  const sb = [], W8 = v => sb.push(v & 255), W16 = v => sb.push(v & 255, (v >> 8) & 255), W32 = v => { W16(v & 0xffff); W16((v >>> 16) & 0xffff); };
  [3, 7, 8, 10, 0, 1, 0].forEach(W8); W16(100); W16(200); for (let k = 0; k < 22; k++) W16(0); W8(20);
  W16(1000); W16(2000); W16(3000); W16(2); W8(9); W8(9); W16(0);   // hero, track 2 bytes, life 0
  W16(2);                                                             // hero + 1 actor
  W32(SPRITE_3D | ANIM_3DS); W16(-1); W8(0); W16(0); W16(120); W16(512); W16(256); W16(-512);
  W8(0); W16(0); W16(1024); W16(0); W8(0); for (let k = 0; k < 4; k++) W16(0); W16(0); W8(0);
  W32(7); W16(12); W8(0); W8(50); W16(0); W16(3); W8(1); W8(2); W8(3);
  W32(0);                                                             // checksum
  W16(1); [0, 0, 0, 512, 256, 512].forEach(W32); for (let k = 0; k < 8; k++) W32(k); W16(6); W16(2);
  W16(1); [100, 200, 300].forEach(W32);
  W32(1); W16(4); W16(8);
  const scn = parseScene(new Uint8Array(sb), 5);
  check('scene: header, hero, one 3DS sprite actor, zone, track point, read to its exact end',
    scn.exact && scn.island === 3 && scn.cubeX === 7 && scn.mode === 1 && scn.hero.z === 3000 && scn.actors.length === 1 &&
    scn.actors[0].sprite === 120 && scn.actors[0].z === -512 && scn.actors[0].beta === 1024 && scn.actors[0].life === 50 && scn.actors[0].lifeScript.size === 3 &&
    scn.zones.length === 1 && scn.zones[0].type === 6 && scn.zones[0].info[7] === 7 && scn.tracks[0][2] === 300);
  check('scene written back byte for byte (hero, scripts, a 3DS sprite actor, zone, track point, patch)', String(writeScene(scn)) === String(sb));
  // deleting actor 1 renumbers the others where Twinsen's life names them: SET_TRACK_OBJ 3, IF COL_OBJ 2 == 3
  const tsc = { hero: { x: 0, y: 0, z: 0, track: { at: 1, size: 1, bytes: new Uint8Array([0]) }, life: { at: 2, size: 12, bytes: new Uint8Array([24, 3, 0, 0, 12, 1, 2, 0, 3, 11, 0, 0]) } },
    actors: [1, 2, 3].map(i => ({ index: i, flags: 0, info: [0, 0, 0, 0], trackScript: { at: -1, size: 1, bytes: new Uint8Array([0]) }, lifeScript: { at: -1, size: 1, bytes: new Uint8Array([0]) } })), owned: true };
  const refused = removeActorFrom(tsc, 2), ok1 = removeActorFrom(tsc, 1), hb = tsc.hero.life.bytes;
  check('deleting an actor: refused while a script names it; otherwise later actors are renumbered in every script', !!refused && ok1 === null && tsc.actors.length === 2 && hb[1] === 2 && hb[6] === 1 && hb[8] === 2);
  // zones: what scripts find them by, and a delete refused while a script needs the only one with that number
  const zsc = { hero: { x: 0, y: 0, z: 0, track: { at: -1, size: 1, bytes: new Uint8Array([0]) }, life: { at: -1, size: 7, bytes: new Uint8Array([76, 7, 1, 77, 4, 1, 0]) } }, actors: [],
    zones: [{ index: 0, box: [0, 0, 0, 512, 256, 512], info: [0, 0, 0, 0, 0, 0, 0, 0], type: 3, num: 7 }, { index: 1, box: [0, 0, 0, 512, 256, 512], info: [0, 0, 0, 0, 4, 0, 0, 1], type: 0, num: 12 },
      { index: 2, box: [0, 0, 0, 512, 256, 512], info: [0, 0, 0, 0, 0, 0, 0, 0], type: 2, num: 3 }], owned: true };
  const zr = zoneRefs(zsc);
  check('zones in scripts: SET_GRM 7 names the GRM zone numbered 7; SET_CHANGE_CUBE 4 the scene change whose Info4 is 4', zr.some(r => r.type === 3 && r.key === 7) && zr.some(r => r.type === 0 && r.key === 4) && zoneKey(zsc.zones[1]) === 4);
  check('deleting a zone: refused while a script needs it, allowed when nothing names it', !!removeZoneFrom(zsc, 0) && removeZoneFrom(zsc, 2) === null && zsc.zones.length === 2 && zsc.zones[1].index === 1);
  // scripts as text: IF/ELSE/ENDIF and SWITCH/CASE come back to the same bytes
  const ltext = 'COMPORTEMENT 0\n  SWITCH VAR_CUBE 2\n    CASE == 1\n      MESSAGE 300\n      BREAK\n    DEFAULT\n      BETA 1024\n  END_SWITCH\n  IF ZONE == 2\n  ELSE\n    MESSAGE 300\n  ENDIF\nEND_COMPORTEMENT\nEND\n';
  const la = assembleScript(ltext, 'life', { self: 0, A: [] }), lr = la.errors.length ? null : readScript(la.bytes, 'life');
  check('script text assembles: CASE jumps to DEFAULT, BREAK to END_SWITCH, IF to after its ELSE, ELSE to the ENDIF', !!lr && lr.ok && lr.ins[1].args[0].v === lr.ins[4].at && lr.ins[3].args[0].v === lr.ins[6].at
    && lr.ins[7].args[1].v === lr.ins[8].at + 3 && lr.ins[8].args[0].v === lr.ins[10].at);
  const ta = assembleScript('LABEL 0\n  WAIT_NB_DIZIEME 5\n  ANGLE 1024\n  GOTO 0\nEND\n', 'track', {});
  check('track text: the wait\'s timer and the ANGLE word get their save-game patches; GOTO goes to its LABEL', !ta.errors.length && String(ta.patches) === '4,4,2,9' && ta.bytes[13] === 0 && ta.bytes[14] === 0);
  check('script text errors name the line', assembleScript('IF ZONE == 1\nEND\n', 'life', { A: [] }).errors.some(e => /^line 1: IF without/.test(e)) && assembleScript('FOO 3\nEND\n', 'track', {}).errors[0].startsWith('line 1: unknown'));
  // dialogue: a file written back as the game reads it (offsets, flag byte, code page 437, a 0 after each text)
  const tfe = encodeTextFile({ order: [5, 9], texts: [{ flag: 1, str: 'Hi' }, { flag: 9, str: 'é' }] });
  check('dialogue file: numbers, offset table, flag byte, text in code page 850 and its 0', String(tfe.order) === '5,0,9,0' && String(tfe.texts) === '6,0,10,0,13,0,1,72,105,0,9,130,0' && decodeCp850([130, 64]) === 'é@' && decodeCp850([110, 0xc6, 111]) === 'não');
  // models: a face's colour sits at its record + 8; moving points keeps every normal at its stored length
  const mb = buildDemoBody(), mp = parseBody(mb), mpi = Math.max(0, mp.polys.findIndex(q => FLAT_TYPES.has(q.rtype) || GOURAUD_TYPES.has(q.rtype)));
  const mc = mb.slice(); mc[mp.polys[mpi].off + 8] = 77;
  const mcp = parseBody(mc), mv = mp.polys[mpi].verts[0], mmoved = parseBody(moveBodyPoints(mb, [mv], [40, 0, 0]));
  const lens = b2 => Array.from({ length: b2.header.nb_normals }, (_, i) => Math.round(Math.hypot(b2.normalsRaw[i * 3], b2.normalsRaw[i * 3 + 1], b2.normalsRaw[i * 3 + 2])));
  check('model edits: a face repainted keeps its colour word\'s high byte; a moved point moves by 40 and normals keep their lengths (±1)',
    (mcp.polys[mpi].color & 255) === 77 && (mcp.polys[mpi].color >> 8) === (mp.polys[mpi].color >> 8) && mmoved.local[mv * 3] === mp.local[mv * 3] + 40 && lens(mmoved).every((l, i) => Math.abs(l - lens(mp)[i]) <= 1));
  // the day cycle: on a keyframe the look is that preset's, the sun is highest at noon and the moon at midnight
  const cy = cyclePreset(12.5), cm = clockLight(12), cn = clockLight(0);
  check('day cycle: keyframes and the sun\'s and moon\'s heights', cy.ambient === SKY_PRESETS.midday.ambient && Math.abs(cm.elev - 62) < 1e-9 && Math.abs(cn.elev - 42) < 1e-9
    && cyclePreset(0).stars === 1 && cyclePreset(11).ambient > SKY_PRESETS.springMorning.ambient - 1e-9 && cyclePreset(11).ambient < SKY_PRESETS.midday.ambient + 1e-9);
  // room lighting: the collision shapes' heights (ReajustPos), e.g. 6 = higher of the x and z ramps, 8 = split along the other diagonal
  check('room shapes: full, ramps and split ramps give the engine\'s heights', roomShapeH(1, 0.3, 0.6) === 1 && roomShapeH(2, 0.3, 0.6) === 0.3 && roomShapeH(5, 0.3, 0.6) === 0.7
    && roomShapeH(6, 0.2, 0.7) === 0.7 && roomShapeH(10, 0.2, 0.7) === 0.2 && Math.abs(roomShapeH(8, 0.2, 0.3) - 0.7) < 1e-9 && roomShapeH(8, 0.9, 0.5) === 0.9);
  // enhanced lighting: ground normals from the heights (flat ground points straight up; a slope down +x leans to +x)
  const ns = { cx: 0, cz: 0, y: new Int16Array(4225) }, nf = terrainNormals(ns, null);
  for (let z = 0; z <= 64; z++) for (let x = 0; x <= 64; x++) ns.y[z * 65 + x] = 2000 - x * 512;
  const nt = terrainNormals(ns, null), k0 = (10 * 65 + 10) * 3;
  check('ground normals: flat ground faces up; ground falling 512 per square toward +x leans 45° that way', nf[k0 + 1] === 1 && Math.abs(nt[k0] - Math.SQRT1_2) < 1e-6 && Math.abs(nt[k0 + 1] - Math.SQRT1_2) < 1e-6);
  const rs = decodeRawSprite(new Uint8Array([4, 0, 0, 0, 2, 2, 0xfe, 0xfd, 5, 0, 0, 9]));
  check('raw sprite: 2×2 with hot spot (−2, −3), colour 0 see-through', rs.w === 2 && rs.hx === -2 && rs.hy === -3 && String([...rs.px]) === '5,0,0,9' && String([...rs.mask]) === '1,0,0,1');
  // room change: a 2×1×1 layer copied in at the zone's corner cell (2, 3, 4)
  const grmBkg = { H: { grm: 0 }, entries: parseHqr(buildHqr([{ data: new Uint8Array([2, 1, 1, 5, 0, 6, 1]), method: 0 }])) };
  const grmBase = { grm: 0, cells: new Uint8Array(64 * 25 * 64 * 2) };
  const grmZone = { type: 3, index: 0, info: [0, 0, 0, 0, 0, 0, 0, 0], box: [2 * 512, 3 * 256, 4 * 512, 3 * 512, 3 * 256, 4 * 512] };
  const gc = roomCells(grmBkg, grmBase, { zones: [grmZone] }, new Map([[0, true]])), at = (x, y, z) => ((z * 64 + x) * 25 + y) * 2;
  check('room change copies its cells in at the zone corner (and leaves the base grid alone)', gc[at(2, 3, 4)] === 5 && gc[at(3, 3, 4)] === 6 && gc[at(3, 3, 4) + 1] === 1 && !grmBase.cells.some(Boolean)
    && roomCells(grmBkg, grmBase, { zones: [grmZone] }, new Map([[0, false]])) === grmBase.cells);
  const door = trackDoor({ trackScript: { bytes: new Uint8Array([9, 0, 30, 65, 0, 18, 0, 0, 0, 0, 0, 23, 0x00, 0x04, 0]) } });
  check('door found after a label, a film name and a wait: opens up 1024 (z − 1024)', door && door.dir === 'up' && door.width === 1024 && door.dz === -1024 && door.dx === 0);
  // room editing: a block's bricks run x, then y, then z; packing reads back cell for cell
  const eb = { dx: 2, dy: 2, dz: 1 }, bc = new Map(blockCells(eb, 1, 0, 1));
  check('a 2×2×1 block placed at 1, 0, 1 puts brick 3 at 2, 1, 1 (x fastest, then y)', bc.get(cellIndex(2, 1, 1)) === 3 && bc.get(cellIndex(1, 1, 1)) === 2 && bc.size === 4);
  const ec = new Uint8Array(64 * 25 * 64 * 2), put2 = (x, y, z, b, q) => { ec[cellIndex(x, y, z) * 2] = b; ec[cellIndex(x, y, z) * 2 + 1] = q; };
  put2(0, 0, 0, 3, 0); put2(0, 1, 0, 3, 0); put2(0, 2, 0, 0, 1); put2(0, 3, 0, 9, 4); put2(0, 4, 0, 9, 5); put2(5, 24, 7, 255, 2); put2(6, 24, 7, 255, 2);
  const eg = encodeRoomGrid(new Uint8Array(34).fill(0).map((v, i) => i === 0 ? 0 : i === 1 ? 2 : 0), ec);
  const ebk = { entries: parseHqr(buildHqr([{ data: eg, method: 1 }])), H: { gri: 0 } }, eback = parseRoomGrid(ebk, 0).cells;
  check('room packing reads back cell for cell (repeat, invisible brick, literal pairs, top level, shared columns)', eback.every((v, i) => v === ec[i]) && eg[34 + 2] === eg[34 + 4] && eg[0] === 0 && eg[1] === 2);
  check('UsedBlock gains the blocks the grid uses (bit 7 − (i & 7) of byte i >> 3)', eg[2] === 0x10 && eg[3] === 0x40 && eg[33] === 0x01);
  check('column runs packed as the game does: repeat, invisible pair, literal pairs, then 20 empty', String(encodeColumn(ec, 0)) === '3,129,3,0,66,0,1,9,4,9,5,19');
  const hq = buildHqr([{ data: new Uint8Array([1, 2, 3]), method: 0 }, null, { data: new Uint8Array(300).fill(7), method: 1 }]), hqe = parseHqr(hq);
  const same = rebuildHqr(hqe, new Map()), swap = parseHqr(rebuildHqr(hqe, new Map([[0, packEntry(new Uint8Array(64).fill(4))]])).buffer);
  check('HQR rebuilt with nothing changed is byte for byte the same; a replaced entry reads back', same.length === hq.byteLength && same.every((v, i) => v === new Uint8Array(hq)[i])
    && hqrEntryData(swap[0]).length === 64 && hqrEntryData(swap[0])[63] === 4 && swap[1].empty && hqrEntryData(swap[2])[299] === 7);
  check('packed data that would be overrun while unpacking in place is refused', lzInPlaceSafe(lzEncode(new Uint8Array(2000).fill(1), 1), 2000, 1)
    && !lzInPlaceSafe(new Uint8Array(3000).fill(255), 2000, 1));
  // scripts: a nested SWITCH leaves its width for the outer CASEs; IF with an empty body and an ELSE
  const ls = readScript(new Uint8Array([113, 11, 2, 115, 12, 0, 0, 1, 113, 2, 1, 118, 115, 18, 0, 0, 44, 1, 118, 12, 3, 0, 2, 28, 0, 15, 31, 0, 25, 44, 1, 35, 0]), 'life');
  check('life script: 11 instructions to its exact end; the outer CASE after a nested SWITCH compares a 2-byte 300', ls.ok && ls.ins.length === 11 && ls.ins[4].args[1].value === 300 && ls.ins[1].args[1].value === 1);
  const lsc = { num: 0, island: 0, hero: { track: { bytes: new Uint8Array([9, 0, 4, 3, 18, 2, 1, 2, 3, 4, 10, 0, 0, 0]) }, life: { bytes: new Uint8Array([113, 11, 2, 115, 12, 0, 0, 1, 113, 2, 1, 118, 115, 18, 0, 0, 44, 1, 118, 12, 3, 0, 2, 28, 0, 15, 31, 0, 25, 44, 1, 35, 0]) } }, actors: [] };
  const ll = scriptLines(lsc, 0, 'life').map(l => l.html.replace(/<[^>]+>/g, '')), tl = scriptLines(lsc, 0, 'track').map(l => l.html.replace(/<[^>]+>/g, ''));
  check('life listing: IF / ELSE / indented MESSAGE / ENDIF, behaviour header first', ll[0].startsWith('COMPORTEMENT 0') && ll.includes('IF ZONE == scenario zone 2') && ll[ll.indexOf('IF ZONE == scenario zone 2') + 1] === 'ELSE' && ll.includes('ENDIF'));
  check('track script: label, walk to point 3, wait 2 s (timer skipped), GOTO back to label 0', sceneScripts(lsc)[0].readTrack.ok && tl.join('|') === 'LABEL 0|GOTO_POINT point 3|WAIT_NB_SECOND 2|GOTO label 0|END');
  check('text in code page 850 (0x82 é, 0x93 ô, 0xC6 ã)', CP850_HI.length === 128 && CP850_HI[0x82 - 128] === 'é' && CP850_HI[0x93 - 128] === 'ô' && CP850_HI[0xc6 - 128] === 'ã' && encodeCp850('ã').bytes[0] === 0xc6);
  // islands: an object's ZV box, the ground under a point on either diagonal, a vertex on a shared edge, object records
  check('object box: turned a quarter, a 200 × 40 model spans 40 in x and 200 in z around its position',
    String(decorBox({ x: 1000, y: 10, z: 2000, beta: 1024 }, [-100, 100, 0, 50, -20, 20])) === '980,10,1900,1020,60,2100');
  const gs = { cx: 0, cz: 0, y: new Int16Array(4225), grd: new Uint32Array(8192) }, gP = { sections: [gs] }; gs.y[66] = 100;
  const h0 = groundHeight(gP, 256, 256); gs.grd[0] = 1 << 16; const h1 = groundHeight(gP, 256, 256);
  check('ground height follows the square\'s diagonal (Sens 0: 50 at the centre, Sens 1: 0)', h0 === 50 && h1 === 0);
  const vP = { sections: [{ cx: 0, cz: 0 }, { cx: 1, cz: 0 }] }, vs = vertexSections(vP, 64, 10);
  check('a vertex on the edge between two sections is kept by both (index 714 in one, 650 in the other)', vs.length === 2 && vs.some(([x, i]) => x.cx === 0 && i === 714) && vs.some(([x, i]) => x.cx === 1 && i === 650));
  const dd = { body: 5, x: 10, y: 20, z: 30, codeJeu: 1, beta: 100, numvar: -3, box: [1, 2, 3, 4, 5, 6], raw: Int32Array.from([0x30005, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]) };
  const ed = new DataView(encodeDecors([dd]).buffer);
  check('object record written back: model and its flags, position, turn with game variable −3, box', ed.getInt32(0, true) === 0x30005 && ed.getInt32(20, true) >> 16 === -3 && (ed.getInt32(20, true) & 0xffff) === 100 && ed.getInt32(44, true) === 6);
  // ground painting: word fields, a look with its diagonal and UVs, texture lists reused or extended
  const w0 = 0x00281234;
  check('painting a triangle\'s ground code, footstep sound and blocking changes only those bits', paintWord(w0, 'code', 9) === 0x00289234 && paintWord(w0, 'step', 5) === 0x00281534 && paintWord(w0, 'blocked', 1) === 0x002a1234);
  check('a look sets bank, texture and colour modes, diagonal and texture index, and keeps code and sound', lookWord(0x0000f300, { bank: 7, tf: 3, pf: 2, sens: 1 }, 5) === ((0x0000f300 | 7 | (3 << 4) | (2 << 6) | (1 << 16) | (5 << 19)) >>> 0));
  const ts = { cx: 0, cz: 0, txd: new Uint16Array([1, 2, 3, 4, 5, 6, 9, 9, 9, 9, 9, 9, 7]) };
  const i1 = txdIndex(ts, [9, 9, 9, 9, 9, 9]), i2 = txdIndex(ts, [8, 8, 8, 8, 8, 8]);
  check('texture list: an identical UV triple is reused; a new one goes after the partial entry at the end', i1 === 1 && i2 === 3 && ts.txd.length === 24 && ts.txd[12] === 7 && ts.txd[18] === 8);
  const ls2 = { cx: 0, cz: 0, info: { alphaLight: 1024, betaLight: 0 }, y: new Int16Array(4225), lum: new Uint8Array(4225) }, lP = { sections: [ls2] };
  check('the sun from the section\'s angles: straight up at alpha 1024 lights flat ground fully', Math.abs(slopeDot(lP, ls2, 10, 10) - 1) < 1e-6);
  const [ipx, ipy] = isoProject(512, 256, 512);
  check('iso projection: world (512, 256, 512) lands where cell (1, 1, 1)\'s brick does, plus (23, 15)', ipx === 24 * 0 + ISO_OX + 23 && ipy === 12 * 2 - 15 + ISO_OY + 15);
  return results;
}

document.getElementById('demoBtn').addEventListener('click', () => {
  const results = selfTest();
  console.log('LBA2 viewer self-test:\n' + results.join('\n'));
  const body = buildDemoBody();
  if (!state.pageSource) { state.page = demoPage(); state.pageSource = 'demo texture'; uploadPage(); uniforms.uHasPage.value = 1; }
  if (!state.anims.length) addArchive('ANIM_DEMO.HQR', buildHqr([{ data: demoAnim(), method: 0 }]));
  addArchive('DEMO.HQR', buildHqr([{ data: body, method: 2 }]));
  if (player.index < 0 && state.anims.length) setAnim(0);
  const failed = results.filter(r => r.startsWith('FAIL'));
  status(failed.length ? `Self-test: ${failed.length} failed — ${failed.join('; ')}` : `Demo model loaded · self-test: ${results.length}/${results.length} checks passed`, failed.length > 0);
});

