// Opens the game in a test page from the local file server (dev/cors_serve.py <Common folder> on 127.0.0.1:8766):
// paste into the page (javascript_tool). Lists the server's folder, its Music/ and VOX/, and hands the files to
// lba2.openGameFolder as File-like objects (name, webkitRelativePath, arrayBuffer, slice). The server has no Range
// support, so slice() fetches the whole file once and cuts it.
(async () => {
  const base = 'http://127.0.0.1:8766/';
  const list = async dir => { const r = await fetch(base + dir); if (!r.ok) return []; const t = await r.text(); return [...t.matchAll(/href="([^"?]+)"/g)].map(m => decodeURIComponent(m[1])).filter(n => !n.endsWith('/')); };
  const top = (await list('')).filter(n => /\.(ILE|OBL|HQR)$/i.test(n));
  const music = (await list('Music/')).filter(n => /\.ogg$/i.test(n)).map(n => 'Music/' + n);
  const vox = (await list('VOX/')).filter(n => /\.VOX$/i.test(n)).map(n => 'VOX/' + n);
  const whole = new Map();
  const get = p => { if (!whole.has(p)) whole.set(p, fetch(base + encodeURI(p)).then(r => r.arrayBuffer())); return whole.get(p); };
  const mk = p => {
    const f = { name: p.split('/').pop(), webkitRelativePath: 'Common/' + p, arrayBuffer: () => get(p) };
    f.slice = (a, b) => ({ arrayBuffer: () => get(p).then(buf => buf.slice(a, b)) });
    return f;
  };
  window.__loadGame = 'loading';
  await lba2.openGameFolder([...top, ...music, ...vox].map(mk));
  window.__loadGame = 'done';
})();
'started';
