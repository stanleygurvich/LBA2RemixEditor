/* --- Names the game itself shows ---
   From TEXT.HQR (in the language the scripts panel reads) and HOLOMAP.HQR, with the editor's own names while those are
   not open.
   - items: an item's look picks its model, and the model numbers its texts (INVENT.CPP): name 100 + model, description
     200 + model, the "you found" line = model. Item i is model i but 9 (49, the crystal piece) and 24 (45, the memory
     viewer); its other looks come from STATE_INVENTORY, the magic level (ball, ring) and the planet (money).
   - behaviours: system text 80 + n for 0–11 (the buggy and the skeleton have none).
   - islands: game text 500 + 10 × island.
   - places: HOLOMAP.HQR entry 12 (ARROW.BIN: 305 records of 32 bytes, HOLO.H T_ARROW: x, y, z, alpha, beta, alt, text,
     objfix, flags, planet, island) holds record 50 + n for scene n (HOLOPLAN.CPP). Its text, when not -1, names the
     place; a scene without one takes the name of a record at the same spot on the same island. */
const ITEM_LOOKS = { 1: [1, 40, 41, 42], 4: [4, 47], 5: [5, 24], 8: [8, 43], 9: [49, 9, 50], 12: [12, 48], 19: [19, 51, 52, 53], 23: [23, 46], 24: [45], 31: [31, 44] };
const itemModel = (i, look = 0) => { const L = ITEM_LOOKS[i]; return L ? L[Math.max(0, Math.min(look | 0, L.length - 1))] : i; };
const plainName = t => t ? t.replace(/\.\s*$/, '').trim() || null : null;
function itemName(i, look) {   // (40 is not an item but the diving suit's flag: a weapon byte of 40 means the suit, OBJECT.CPP)
  if (!(i >= 0 && i < 40)) return VAR_NAMES[i] || `item ${i}`;
  return (state.text && plainName(gameText(2, 100 + itemModel(i, look)))) || ITEM_NAMES[i] || `item ${i}`;
}
function behaviourName(b) { return (state.text && b >= 0 && b < 12 && gameText(0, 80 + b)) || HERO_MODES[b] || `behaviour ${b}`; }
function islandName(i) { return (state.text && plainName(gameText(2, 500 + 10 * i))) || ISLE_NAMES[i] || `island ${i}`; }
const varName = v => v >= 0 && v < 40 ? itemName(v) : VAR_NAMES[v];   // game variables 0–39 are the inventory
function parseArrows(d) {
  const dv = new DataView(d.buffer, d.byteOffset, d.byteLength), out = [];
  for (let o = 0; o + 32 <= d.length; o += 32) out.push({ x: dv.getInt32(o, true), y: dv.getInt32(o + 4, true), z: dv.getInt32(o + 8, true), mess: dv.getInt32(o + 24, true), flags: d[o + 29], planet: d[o + 30], island: d[o + 31] });
  return out;
}
state.placeNames = null;   // scene → its holomap name (made when first asked, again when TEXT or HOLOMAP is opened)
function scenePlace(n) {
  const A = state.arrows; if (!A || !state.text || !state.scenes) return null;
  if (!state.placeNames) {
    const names = new Map(), named = r => r && r.mess >= 0 ? plainName(gameText(2, r.mess)) : null, spot = new Map();
    state.scenes.forEach((sc, m) => { const r = A[50 + m], t = named(r); if (sc && t && (r.x || r.z)) spot.set(`${sc.island}:${r.x}:${r.z}`, t); });
    state.scenes.forEach((sc, m) => { const r = A[50 + m]; if (!sc || !r) return; const t = named(r) || ((r.x || r.z) ? spot.get(`${sc.island}:${r.x}:${r.z}`) : null); if (t) names.set(m, t); });
    state.placeNames = names;
  }
  return state.placeNames.get(n) || null;
}
const scenePlaceTag = n => { const p = scenePlace(n); return p ? ` <span class="cmt">(${esc(p)})</span>` : ''; };
