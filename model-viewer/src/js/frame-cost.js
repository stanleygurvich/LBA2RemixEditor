/* --- Frame cost (View ▾ → Frame cost): where a frame's time goes. While it measures, every pass of the frame (the logic,
   the sun's shadow map, the lamps' shadows, the puddle mirror, SSAO, the scene itself, the shade bakes, grass...) is timed
   with the GPU made to finish before and after it (gl.finish), so each figure is its own GPU and CPU time; frames run
   slower while it does. Then each per-pixel feature of the scene's shaders is switched off for a few frames (contact
   shade, the lamps' light, the shade maps, SSAO's darkening, grass, sand, the sea's effects) and the scene's draw timed
   again: the difference is what that feature costs. First, a free run gives the real frame rate. --- */
const prof = { on: false, sync: false, acc: new Map(), frames: 0, depth: 0, force: null, last: 0, gaps: [], calls: 0, tris: 0, running: false };
function profT(name, fn) {
  if (!prof.on) return fn();
  const gl = renderer.getContext(); if (prof.sync) gl.finish();
  const t0 = performance.now(), level = prof.depth; prof.depth++;
  try { return fn(); } finally {
    if (prof.sync) gl.finish(); prof.depth--;
    const a = prof.acc.get(name) || { ms: 0, n: 0, level }; a.ms += performance.now() - t0; a.n++; prof.acc.set(name, a);
  }
}
const profWrap = (name, f) => function (...args) { return profT(name, () => f.apply(this, args)); };
function profFrameStart(now) { if (!prof.on) return; if (prof.last) prof.gaps.push(now - prof.last); prof.last = now; renderer.info.autoReset = false; renderer.info.reset(); }
function profFrameEnd() { if (!prof.on) return; prof.frames++; prof.calls += renderer.info.render.calls; prof.tris += renderer.info.render.triangles; renderer.info.autoReset = true; }
const profFrames = n => new Promise(res => { const start = prof.frames, chk = () => prof.frames - start >= n ? res() : requestAnimationFrame(chk); requestAnimationFrame(chk); });
function profReset(sync) { prof.acc = new Map(); prof.frames = 0; prof.gaps = []; prof.last = 0; prof.calls = 0; prof.tris = 0; prof.sync = sync; }
// the features switched off one at a time (each returns how to put it back)
const PROF_FEATURES = [
  ['contact shade (characters)', () => { const v = enhU.uContactN.value; enhU.uContactN.value = 0; return () => { enhU.uContactN.value = v; }; }],
  ['lamp light (ground, objects)', () => { const v = enhU.uIsleLampN.value; enhU.uIsleLampN.value = 0; return () => { enhU.uIsleLampN.value = v; }; }],
  ['shade maps (broad + sharp)', () => { const a = skyU.uOccOn.value, b = skyU.uFineOn.value; skyU.uOccOn.value = 0; skyU.uFineOn.value = 0; return () => { skyU.uOccOn.value = a; skyU.uFineOn.value = b; }; }],
  ['SSAO darkening (in the shaders)', () => { const v = skyU.uSSAOOn.value; skyU.uSSAOOn.value = 0; return () => { skyU.uSSAOOn.value = v; }; }],
  ['grass', () => { const r = grass.root, v = r && r.visible; if (r) r.visible = false; return () => { if (r) r.visible = v; }; }],
  ['sand', () => { const v = sandU.uSandOn.value; sandU.uSandOn.value = 0; return () => { sandU.uSandOn.value = v; }; }],
  ['sea effects', () => { const v = seaU.uSeaFx.value; seaU.uSeaFx.value = 0; return () => { seaU.uSeaFx.value = v; }; }],
];
async function measureFrames(opt = {}) {
  if (prof.running) return null; prof.running = true;
  const N = opt.frames || 90, NA = opt.abFrames || 45, out = { when: new Date().toISOString(), where: state.mode === 'isle' && state.isleShown ? state.isleShown.name : state.mode, size: renderer.getDrawingBufferSize(new THREE.Vector2()).toArray() };
  const avg = name => { const a = prof.acc.get(name); return a ? a.ms / Math.max(1, prof.frames) : 0; };
  try {
    // 1. as it runs
    profReset(false); prof.on = true; await profFrames(N);
    const g = prof.gaps.slice().sort((a, b) => a - b), mean = g.reduce((t, x) => t + x, 0) / Math.max(1, g.length);
    out.fps = Math.round(1000 / mean * 10) / 10; out.frameMs = Math.round(mean * 100) / 100; out.p95 = Math.round((g[Math.floor(g.length * 0.95)] || 0) * 100) / 100;
    out.drawCalls = Math.round(prof.calls / Math.max(1, prof.frames)); out.triangles = Math.round(prof.tris / Math.max(1, prof.frames));
    // 2. every pass on its own (synced)
    profReset(true); await profFrames(N);
    out.passes = [...prof.acc].map(([name, a]) => ({ name, ms: Math.round(a.ms / prof.frames * 100) / 100, inside: a.level > 0, level: a.level })).sort((a, b) => b.ms - a.ms);
    const total = out.passes.filter(x => !x.inside).reduce((t, x) => t + x.ms, 0); out.syncedTotal = Math.round(total * 100) / 100;
    const logic = out.passes.find(x => x.name === 'frame logic'); if (logic) logic.own = Math.round((logic.ms - out.passes.filter(x => x.level === 1).reduce((t, x) => t + x.ms, 0)) * 100) / 100;
    const base = avg('scene draw');
    // 3. each shader feature off in turn: what the scene's draw saves
    out.features = [];
    for (const [name, off] of PROF_FEATURES) {
      prof.force = off; profReset(true); await profFrames(NA); prof.force = null;
      out.features.push({ name, ms: Math.round((base - avg('scene draw')) * 100) / 100 });
    }
    profReset(true); await profFrames(NA); out.sceneDraw = Math.round(((base + avg('scene draw')) / 2) * 100) / 100;   // the base again (they drift)
    out.features.sort((a, b) => b.ms - a.ms);
  } finally { prof.on = false; prof.sync = false; prof.force = null; prof.running = false; renderer.info.autoReset = true; }
  prof.lastResult = out; return out;
}
function profShow(r) {
  const box = opt('profOut'); if (!box) return;
  if (!r) { box.innerHTML = '<span class="muted">Measuring: keep the view still for about 10 seconds…</span>'; return; }
  const bar = (ms, max) => `<span style="display:inline-block;height:8px;width:${Math.max(1, Math.round(ms / Math.max(max, 0.01) * 90))}px;background:var(--accent);vertical-align:middle;opacity:.8"></span>`;
  const top = r.passes.filter(x => !x.inside), inner = r.passes.filter(x => x.inside), mx = Math.max(...r.passes.map(x => x.ms), 0.01), fm = Math.max(...r.features.map(x => Math.abs(x.ms)), 0.01);
  const row = (n, ms, max, sub) => `<tr><td style="padding:1px 6px 1px ${(sub || 0) * 14}px">${n}</td><td style="text-align:right;padding:1px 6px">${ms.toFixed(2)}</td><td>${bar(Math.max(ms, 0), max)}</td></tr>`;
  box.innerHTML = `<div><b>${r.fps} fps</b> · ${r.frameMs} ms a frame (slowest 5%: ${r.p95} ms) · ${r.drawCalls} draws, ${(r.triangles / 1000).toFixed(0)}k triangles · ${r.size[0]}×${r.size[1]} · ${r.where}</div>
    <div class="muted" style="margin:6px 0 2px">Each pass, its GPU and CPU time (ms a frame; the frame synced, so they add up to ${r.syncedTotal} ms):</div>
    <table style="border-collapse:collapse;font-size:11px">${top.map(x => row(x.name + (x.own !== undefined ? ` <span class="muted">(${x.own.toFixed(2)} of its own)</span>` : ''), x.ms, mx, false) + (x.name === 'frame logic' ? inner.map(y => row(y.name, y.ms, mx, y.level)).join('') : '')).join('')}</table>
    <div class="muted" style="margin:6px 0 2px">What each shader feature adds to the scene draw (${r.sceneDraw} ms):</div>
    <table style="border-collapse:collapse;font-size:11px">${r.features.map(x => row(x.name, x.ms, fm, false)).join('')}</table>`;
}
