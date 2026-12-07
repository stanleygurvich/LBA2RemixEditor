// Room picture helpers for a test page (paste with javascript_tool: eval(await (await fetch('dev/room-shots.js')).text())).
// Each posts a PNG to dev/shot_recv.py (127.0.0.1:8767), saved in its folder as NAME.png.
//   __shot(name, canvas, [x, y, w, h], scale)        a canvas (or a part of it)
//   __both(name, crop, scale)                        the room as the game draws it (_plain) and with its own light (_lit)
//   __see(name, crop, [views], scale)                the light's own views: 1 light only, 2 shadows, 3 corners, 4 faces, 5 art shape
//   __lit(on)                                        Enhanced lighting on or off, then the room drawn again
window.__shot = async (name, cv, crop, scale = 1) => {
  let c = cv;
  if (crop || scale !== 1) {
    const [x, y, w, h] = crop || [0, 0, cv.width, cv.height];
    c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    const g = c.getContext('2d'); g.imageSmoothingEnabled = scale < 1; g.drawImage(cv, x, y, w, h, 0, 0, c.width, c.height);
  }
  const r = await fetch('http://127.0.0.1:8767/' + name, { method: 'POST', body: c.toDataURL('image/png') });
  return r.status + ' ' + c.width + 'x' + c.height;
};
window.__lit = on => { const el = document.getElementById('optEnh'); el.checked = on; el.dispatchEvent(new Event('change')); lba2.drawRoom(false); };
window.__both = async (name, crop, scale = 2) => {
  const res = [];
  for (const on of [false, true]) { __lit(on); res.push(await __shot(name + (on ? '_lit' : '_plain'), lba2.isoView.img, crop, scale)); }
  return res.join(', ');
};
window.__see = async (name, crop, views = [1, 4], scale = 2) => {
  __lit(true); const res = [];
  for (const s of views) { lba2.roomView.see = s; lba2.drawRoom(false); res.push(await __shot(name + '_see' + s, lba2.isoView.img, crop, scale)); }
  lba2.roomView.see = 0; lba2.drawRoom(false); return res.join(', ');
};
'room shots ready';
