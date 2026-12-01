// node gen/kit/statue-preview.js <what> [variant…]   → out/statue/*.png
import * as ST from './statue.js';
import { Mesh } from '../lib/mesh.js';
import { preview, orbit } from '../lib/raster.js';
import { S } from '../lib/math.js';

const out = (n) => new URL(`../../out/statue/${n}.png`, import.meta.url).pathname;
const what = process.argv[2] || 'knight', args = process.argv.slice(3);
const t0 = Date.now();
const colors = { trim: [0.6, 0.55, 0.45], dark: [0.012, 0.012, 0.014], bronze: [0.42, 0.3, 0.16], gold: [0.8, 0.6, 0.22] };

function sheet(name, m, cams, o = {}) {
  const r = preview(out(name), m, cams, { w: 440, h: 560, ss: 2, cols: 4, colors, ...o });
  console.log(name, r.tris, 'tris', Date.now() - t0, 'ms');
}
const look = (eye, target, fov = 30) => ({ eye, target, fov });

if (what === 'helm') {
  const m = ST._parts.greatHelm('trim', 'trim', { crown: args.includes('crown') });
  sheet('helm' + (args.includes('crown') ? '-crown' : ''), m, [orbit(m, 0, 5, 2.6, 30), orbit(m, 35, 12, 2.6, 30), orbit(m, 90, 5, 2.6, 30), orbit(m, 180, 10, 2.6, 30), orbit(m, 20, 55, 2.6, 30), orbit(m, -30, -25, 2.6, 30), look([0.1, 0.2, 0.42], [0.03, 0.19, 0.1], 30), look([-0.3, 0.12, 0.34], [-0.05, 0.11, 0.08], 30)], { w: 480, h: 520 });
} else {
  const fn = ST[what];
  const opt = {}; for (const a of args) { const [k, v] = a.split('='); opt[k] = v === undefined ? true : isNaN(+v) ? v : +v; }
  const m = fn(opt);
  const { lo, hi } = m.bounds(), h = hi[1] - lo[1], cy = (lo[1] + hi[1]) / 2, cz = (lo[2] + hi[2]) / 2;
  const R = h * 1.9;
  const ob = (az, el, k = 1, ty = cy, fov = 30) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return { eye: [Math.sin(a) * Math.cos(e) * R * k, ty + Math.sin(e) * R * k, cz + Math.cos(a) * Math.cos(e) * R * k], target: [0, ty, cz], fov }; };
  const tag = what + (args.length ? '-' + args.join('-').replace(/=/g, '') : '');
  if (what === 'knight' || what === 'mourner') {
    sheet(tag, m, [ob(0, 4), ob(35, 8), ob(90, 4), ob(180, 6), ob(-40, 28), ob(0, 80, 1, cy, 30),
      look([h * 0.16, h * 0.9, h * 0.72], [0, h * 0.84, 0], 34), what === 'mourner' ? look([h * 0.3, h * 0.72, h * 0.75], [0, h * 0.6, h * 0.08], 30) : look([h * 0.22, h * 0.66, h * 0.62], [0, h * 0.55, h * 0.1], 30)]);
    if (args.includes('close') || process.env.CLOSE) sheet(tag + '-close', m, [look([0, h * 0.86, h * 0.8], [0, h * 0.8, 0], 30), look([-h * 0.3, h * 0.72, h * 0.55], [0, h * 0.57, h * 0.12], 26), look([h * 0.1, h * 0.2, h * 0.75], [0, h * 0.17, 0], 30),
      look([h * 0.5, h * 0.9, -h * 0.65], [0, h * 0.78, 0], 30), look([h * 0.28, h * 0.02, h * 0.62], [0, h * 0.6, 0], 50), look([h * 0.85, h * 0.8, h * 0.1], [0, h * 0.74, 0.02], 30)], { w: 640, h: 640, cols: 3 });
    sheet(tag + '-far', m, [ob(0, 2, 3), ob(30, 2, 3), ob(90, 2, 3), ob(0, -12, 1.1, cy), ob(-35, -8, 1.1, cy)], { w: 300, h: 380, cols: 5 });
  } else if (what === 'effigy') {
    sheet(tag, m, [look([-1.9, 1.5, 1.3], [0, 0.22, 0], 34), look([0.001, 3.6, 0], [0, 0, 0], 34), look([3.0, 0.5, 0], [0, 0.28, 0], 30), look([1.0, 1.0, -2.1], [0, 0.3, -0.45], 34),
      look([0.8, 0.85, -0.3], [0, 0.34, -0.68], 36), look([-0.75, 0.7, -0.05], [0, 0.34, -0.36], 36), look([0.75, 0.6, 1.4], [0, 0.22, 0.85], 36), look([-0.5, 0.42, -1.55], [0, 0.3, -0.8], 36)], { w: 560, h: 420 });
  } else {
    sheet(tag, m, [orbit(m, 0, 3, 3.6, 30), orbit(m, 35, 10, 3.6, 30), orbit(m, 90, 5, 3.6, 30), orbit(m, 150, 8, 3.6, 30), orbit(m, -30, 30, 3.6, 30), orbit(m, 25, -25, 3.6, 30), orbit(m, 12, 8, 1.7, 30), orbit(m, 0, 2, 9, 30)]);
  }
}
