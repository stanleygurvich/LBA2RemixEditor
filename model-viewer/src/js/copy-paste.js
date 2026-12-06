/* --- Copy and paste island objects (Ctrl+C, Ctrl+V): the copy lands under the mouse, as high above the ground as the
   original stood, with the original's light and look. --- */
let objClip = null; const mouseAt = { x: null, y: null };
renderer.domElement.addEventListener('pointermove', e => { mouseAt.x = e.clientX; mouseAt.y = e.clientY; });
function copySelected() {
  multiClip = null;
  const isle = state.isleShown, d = (lightEdit.on && lightEdit.sel && lightEdit.sel.kind === 'decor') ? lightEdit.sel.d : isleEdit.sel;
  if (!isle || !d) { status('Pick an object to copy (Objects tool, or Edit lights).', true); return; }
  const P = isle.parsed, sec = secOfDecor(P, d), [wx, wy, wz] = decorWorld(P, d), gy = groundHeight(P, wx, wz), key = decorKey(isle, sec, d);
  objClip = { d: cloneDecor(d), above: gy === null ? 0 : wy - gy, uniq: uniqObjs.has(key), light: uniqObjs.has(key) && lampCfg.inst.has(key) ? JSON.parse(JSON.stringify(lampCfg.inst.get(key))) : null, look: uniqObjs.has(key) && objLook.has(key) ? { ...objLook.get(key) } : null };
  status(`Copied model ${d.body}. Ctrl+V pastes it under the mouse.`);
}
function pasteAtMouse() {
  const isle = state.isleShown; if (!isle || !objClip) return;
  let hit = null;
  if (mouseAt.x !== null) { isleRay({ clientX: mouseAt.x, clientY: mouseAt.y }); hit = groundHit(); }
  if (!hit) { status('Point at the ground where it should go, then Ctrl+V.', true); return; }
  const P = isle.parsed; let x = hit.point.x, z = hit.point.z;
  if (moveCfg.grid) { x = Math.round(x / moveCfg.size) * moveCfg.size; z = Math.round(z / moveCfg.size) * moveCfg.size; }
  const sec = sectionAt(P, Math.floor(x / SECTION), Math.floor(z / SECTION));
  if (!sec) { status('There is no ground section there: objects belong to a section.', true); return; }
  const touch = new Map(); snapSection(touch, sec, 'decors');
  const d = cloneDecor(objClip.d); sec.decors.push(d); renumber(sec);
  const gy = groundHeight(P, x, z);
  d.x = Math.round(x - sec.cx * SECTION); d.y = Math.round((gy ?? hit.point.y) + objClip.above); d.z = Math.round(z - sec.cz * SECTION);
  rebox(isle, d); buildIsleObjects(isle); commitIsleEdit(touch, `pasted object (model ${d.body})`);
  const key = decorKey(isle, sec, d), clip = objClip;
  if (clip.uniq) lookEdit('pasted object’s light and look', () => {
    uniqObjs.add(key); saveUniq(); saveLooks();
    if (clip.light) { lampCfg.inst.set(key, JSON.parse(JSON.stringify(clip.light))); saveLights(); }
    if (clip.look) { objLook.set(key, { ...clip.look }); saveLooks(); }
  });
  if (isleEdit.tool !== 'objects') setIsleTool('objects');
  selectDecor(d);
  status(`Pasted model ${d.body} in section ${sec.cx},${sec.cz} (Ctrl+Z takes it back).`);
}

