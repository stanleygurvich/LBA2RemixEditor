import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
# --- playing indoors: the editing marks (the circles at actors with nothing drawn, the picked brick's outline) are not
#     drawn; an impact's words merge its thrown pieces and sprites (10 OBJFIX pieces 82–91 thrown) ---
P = Patch()
P.one(r"""  if (isoView.actors) for (const m of isoView.actors.markers) {   // actors with no model to draw (and, dashed, ones the game doesn't draw at the start)""",
      r"""  if (isoView.actors && !(play.on && play.room)) for (const m of isoView.actors.markers) {   // actors with no model to draw (and, dashed, ones the game doesn't draw at the start; not while playing)""")
P.one(r"""  const p = isoView.pick; if (!p || p.actor) return;""", r"""  const p = isoView.pick; if (!p || p.actor || (play.on && play.room)) return;""")
P.one(r"""  const w = [];
  for (const k of L) {
    w.push(k.c === 2 ? `sound ${k.s}` : k.c === 3 ? `flow ${k.flow}` : k.c === 4 ? `sprite ${k.spr} thrown` : k.c === 5 ? `pof ${k.pof} thrown` : k.c === 6 ? `OBJFIX ${k.body} thrown`
      : k.c === 7 ? `sprite${k.fin !== k.deb ? `s ${k.deb}–${k.fin}` : ` ${k.deb}`}` : k.c === 8 ? `flow ${k.flow} of sprite${k.fin !== k.deb ? `s ${k.deb}–${k.fin}` : ` ${k.deb}`}`
        : k.c === 9 ? `flow ${k.flow} of OBJFIX ${k.body}` : `flow ${k.flow} of pof ${k.pof}`);
  }
  const out = []; for (const s of w) { const q = out[out.length - 1]; if (q && q.s === s) q.n++; else out.push({ s, n: 1 }); }
  return out.map(q => q.n > 1 ? `${q.s} ×${q.n}` : q.s).join(' · ');""", r"""  const w = [], thrown = new Map();   // (thrown sprites and pieces: counted, once, where the first was)
  const span = a => { const s = [...new Set(a)].sort((p, q) => p - q), r = []; for (let i = 0; i < s.length; i++) { let j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++; r.push(j > i + 1 ? `${s[i]}–${s[j]}` : j === i + 1 ? `${s[i]}, ${s[j]}` : `${s[i]}`); i = j; } return r.join(', '); };
  for (const k of L) {
    if (k.c === 4 || k.c === 6) { const key = k.c === 4 ? 'spr' : 'obj'; if (!thrown.has(key)) { thrown.set(key, []); w.push(key); } thrown.get(key).push(k.c === 4 ? k.spr : k.body); continue; }
    w.push(k.c === 2 ? `sound ${k.s}` : k.c === 3 ? `flow ${k.flow}` : k.c === 5 ? `pof ${k.pof} thrown`
      : k.c === 7 ? `sprite${k.fin !== k.deb ? `s ${k.deb}–${k.fin}` : ` ${k.deb}`}` : k.c === 8 ? `flow ${k.flow} of sprite${k.fin !== k.deb ? `s ${k.deb}–${k.fin}` : ` ${k.deb}`}`
        : k.c === 9 ? `flow ${k.flow} of OBJFIX ${k.body}` : `flow ${k.flow} of pof ${k.pof}`);
  }
  const out = [];
  for (const s of w) {
    if (s === 'spr' || s === 'obj') { const a = thrown.get(s), n = a.length; out.push({ s: s === 'spr' ? `${n} × sprite ${span(a)} thrown` : `${n} OBJFIX piece${n > 1 ? 's' : ''} ${span(a)} thrown`, n: 1 }); continue; }
    const q = out[out.length - 1]; if (q && q.s === s) q.n++; else out.push({ s, n: 1 });
  }
  return out.map(q => q.n > 1 ? `${q.s} ×${q.n}` : q.s).join(' · ');""")
P.save()
