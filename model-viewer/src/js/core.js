// the project on disk (serve.py keeps projects/<name>.lba2.json): when this browser's storage was wiped, or is older than
// the file, its settings come back from the file before anything here reads them. The browser pane's own storage does not
// outlive a restart of the machine; the file does
const diskBoot = (() => {
  const out = { on: false, file: null, apply: false, name: 'main' };
  if (/[?&]nodisk(?![a-z])/.test(location.search)) return out;   // a test page: never the project on disk
  try {
    const tp = (location.search.match(/[?&]testproject=([A-Za-z0-9_-]{1,32})/) || [])[1];   // a test page on its own project file: never copies its settings into this browser
    out.name = tp || localStorage.getItem('lba2.projectName') || 'main'; out.test = !!tp;
    const x = new XMLHttpRequest(); x.open('GET', '/api/project/' + encodeURIComponent(out.name), false); x.send();
    if (x.status === 404 && /json/.test(x.getResponseHeader('Content-Type') || '')) { out.on = true; return out; }   // the server keeps projects; none yet
    if (x.status !== 200) return out;
    const j = JSON.parse(x.responseText); if (!j || j.app !== 'lba2-editor project') return out;
    out.on = true; out.file = j;
    const mark = +localStorage.getItem('lba2.projectAt') || 0, saved = Date.parse(j.saved) || 0;
    if (saved > mark && !out.test) {
      for (const [k, v] of Object.entries(j.settings || {})) if (k.startsWith('lba2.') && k !== 'lba2.projectAt' && k !== 'lba2.projectName') localStorage.setItem(k, v);
      localStorage.setItem('lba2.projectAt', String(saved)); out.apply = true;
    }
  } catch (e) { console.warn('the project on disk', e); }
  return out;
})();
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

