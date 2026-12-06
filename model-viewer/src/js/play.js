/* --- Play: hop in anywhere on the island and play it as the game plays, in the look you made (lights, time of day, rain).
   Twinsen is the game's own: his body and animations from RESS.HQR's FILE3D (record = behaviour: 0 normal, 1 sporty,
   2 aggressive, 3 discreet), and he moves as the game moves him (OBJECT.CPP GereObjAnim): each keyframe carries the root
   step he makes over the time into it, turned by his facing; turning while walking is 1024/s; he falls at 2560/s. On the
   island (EXTFUNC.CPP DoAnimExt) the ground holds him up wherever it is not marked blocked (Col), objects stop him by their
   ZV boxes and he steps onto one up to 128 high, water stops him, people stop him, and walking downhill snaps to the
   ground. The camera is the game's outdoor one (INTEXT.CPP CameraCenter, GLOBAL.CPP DefAlphaCam/DefVueDistance): 300/4096
   of a turn down, looking ahead of him, still until he nears the edge of the screen, then cut to him again; Enter puts it
   behind him (C: a camera that follows behind instead). Space is the behaviour's action, E talks to who is in front of
   him or reads the sign he stands at. People near him play their animations. Sounds are the game's (SAMPLES.HQR): his
   steps from his animations' step actions and the ground's footstep sound (FICHE.CPP F_LEFT_STEP/F_RIGHT_STEP: ground
   sound + 30 or + 45 outdoors), the scene's ambience (AMBIANCE.CPP: loops, and the others at random every SecondMin +
   rnd(SecondEcart) seconds), the rain, and the scene's music (MUSIC.CPP: its jingle number → Music\*.ogg).
   Esc comes back to editing, where you were. --- */
var play = { on: false };
const GEN = { idle: 0, walk: 1, back: 2, left: 3, right: 4, fall: 7, land: 8, land2: 9, action: 11, jump: 14, throw: 15, hide: 16, punch: 17 };
const sext12 = v => (v << 20) >> 20;
// the ANIM.HQR animation for a generic slot in a behaviour's record (falling back to normal, then to sporty)
function heroAnim(beh, gen) {
  const c = play.animCache || (play.animCache = new Map()), k = beh + ':' + gen;
  if (c.has(k)) return c.get(k);
  let out = null;
  for (const rec of [beh, 0, 1]) {   // a slot the record lacks: normal's, then sporty's (a jump from any behaviour)
    const f3 = state.file3d && state.file3d[rec], a = f3 && f3.anims.find(x => x.slot === gen);
    const e = a && state.anims.find(x => x.index === a.anim);
    if (e) { out = e.anim; break; }
  }
  c.set(k, out); return out;
}
// which record that animation came from (its actions are that record's)
function heroAnimRec(beh, gen) {
  for (const rec of [beh, 0, 1]) { const f3 = state.file3d && state.file3d[rec], a = f3 && f3.anims.find(x => x.slot === gen); if (a && state.anims.some(x => x.index === a.anim)) return rec; }
  return beh;
}
function heroBodyNum(beh) {
  for (const rec of [beh, 0]) { const f3 = state.file3d && state.file3d[rec]; if (!f3) continue; const b = f3.bodies.find(x => x.slot === 1) || f3.bodies.find(x => x.slot === 0) || f3.bodies[0]; if (b) return b.body; }
  return null;
}
// a model drawn as the island's actors are (their palette, light, rim and shade), posable
function heroMeshes(bodyNum) {
  const arch = state.archives.find(a => /^BODY/i.test(a.name)); if (!arch || !arch.entries[bodyNum]) return null;
  const body = parseBody(hqrEntryData(arch.entries[bodyNum])), g = new THREE.Group(), meshes = [];
  const bb = body.header.bbox, bs = new THREE.Sphere(new THREE.Vector3((bb[0] + bb[1]) / 2, (bb[2] + bb[3]) / 2, (bb[4] + bb[5]) / 2), Math.hypot(bb[1] - bb[0], bb[3] - bb[2], bb[5] - bb[4]) * 0.8 + 150);
  for (let k = 0; k < 2; k++) { const geo = buildGeometry(body, k === 1); if (!geo) continue; geo.boundingSphere = bs.clone(); const m = new THREE.Mesh(geo, actorMat[k]); g.add(m); meshes.push(m); }
  const pal = state.isleShown && state.isleShown.colours ? state.isleShown.colours.pal : state.palette, col = c => new THREE.Color().setRGB(pal[c * 3] / 255, pal[c * 3 + 1] / 255, pal[c * 3 + 2] / 255, THREE.SRGBColorSpace);
  // balls (Twinsen's hands, heads, buttons): lit like his faces, in their colour's ramp, as the island's actors are; they
  // used to be flat unlit discs that kept their full colour at night. See-through ones stay as they were
  const spheres = body.spheres.filter(q => q.p < body.header.nb_points).map(q => {
    const s = q.type === 1 ? new THREE.Mesh(unitSphere, new THREE.MeshBasicMaterial({ color: col(q.color & 255), transparent: true, opacity: 0.5 }))
      : new THREE.Mesh(litSphereGeo(Math.max(q.radius, 1), q.color & 255, ballTop(body, q.color)), actorMat[0]);
    if (q.type === 1) s.scale.setScalar(Math.max(q.radius, 1));
    s.userData.p = q.p; g.add(s); return s;
  });
  const b = body.header.bbox, r = Math.max(60, Math.min(260, ((b[1] - b[0]) + (b[5] - b[4])) / 4));
  return { body, group: g, meshes, spheres, r, h: Math.max(400, b[3] - b[2]), eyes: eyeDataFor(hqrEntryData(arch.entries[bodyNum]), `${arch.name}#${bodyNum}`) };
}

