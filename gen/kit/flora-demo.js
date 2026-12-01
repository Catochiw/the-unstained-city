// Contact sheets for the flora module.   node gen/kit/flora-demo.js [oak|bare|dead|ivy|grass|hedge|leaves|all] [seed]
import { Mesh } from '../lib/mesh.js';
import { T, RY, X } from '../lib/math.js';
import { fpreview } from './flora-preview.js';
import * as F from './flora.js';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../../out/flora/', import.meta.url));
const what = process.argv[2] || 'all', seed = process.argv[3] ? +process.argv[3] : undefined;
const tris = (m) => { const o = {}; for (const [k, p] of m.parts) o[k] = p.n; return o; };
const ground = (m, r, mat = 'grass') => m.quad(mat, [-r, 0, r], [r, 0, r], [r, 0, -r], [-r, 0, -r]);
const want = (k) => what === 'all' || what === k;
const time = (label, fn) => { const t = Date.now(); const r = fn(); console.log(label, Date.now() - t, 'ms'); return r; };

if (want('bare')) {
  const m = time('oak bare', () => F.oak({ seed, leaves: 0, debug: true })); console.log(' ', tris(m), m.stats);
  ground(m, 16);
  fpreview(OUT + 'oak_bare.png', m, [
    { eye: [0, 5, 30], target: [0, 6.5, 0], fov: 36 }, { eye: [30, 5, 0], target: [0, 6.5, 0], fov: 36 },
    { eye: [-21, 5, -21], target: [0, 6.5, 0], fov: 36 }, { eye: [3.2, 1.7, 5.5], target: [-0.5, 7.5, -1], fov: 62 },
  ], { w: 900, h: 760, cols: 2, shadowBox: 30 });
}
if (want('oak')) {
  const m = time('oak', () => F.oak({ seed, debug: true })); console.log(' ', tris(m), m.stats);
  ground(m, 16);
  fpreview(OUT + 'oak.png', m, [
    { eye: [0, 5, 31], target: [0, 6.6, 0], fov: 36 }, { eye: [31, 5, 0], target: [0, 6.6, 0], fov: 36 },
    { eye: [0, 5, -31], target: [0, 6.6, 0], fov: 36 }, { eye: [-31, 5, 0], target: [0, 6.6, 0], fov: 36 },
    { eye: [3.4, 1.7, 6], target: [-0.6, 7.6, -1.2], fov: 64 }, { eye: [9, 1.7, 13], target: [1, 6, 0], fov: 55 },
  ], { w: 900, h: 760, cols: 2, shadowBox: 30 });
}
if (want('dead')) {
  const m = time('dead tree', () => F.deadTree({ seed })); console.log(' ', tris(m));
  ground(m, 8, 'rock');
  fpreview(OUT + 'dead.png', m, [{ eye: [0, 3, 15], target: [0.8, 3.2, 0], fov: 36 }, { eye: [15, 3, 0], target: [0.8, 3.2, 0], fov: 36 }, { eye: [-10, 2.5, -10], target: [0.8, 3.2, 0], fov: 36 }], { w: 700, h: 700, cols: 3 });
}
if (want('ivy')) {
  const m = new Mesh();
  m.box('ashlar', [-9, 0, -0.6], [9, 9.5, 0]); ground(m, 12, 'flag');
  const a = time('ivy 6x8', () => F.ivy({ w: 6, h: 8, seed: seed ?? 3 })); console.log(' ', tris(a));
  m.add(a, T(-4.6, 0, 0));
  const b = F.ivy({ w: 3, h: 4.5, seed: (seed ?? 3) + 5, density: 0.7 }); console.log('  small', tris(b)); m.add(b, T(1.2, 0, 0));
  const c = F.ivy({ w: 5, h: 2.6, seed: (seed ?? 3) + 9, hang: true }); console.log('  hang', tris(c)); m.add(c, T(5.6, 9.5, 0));
  fpreview(OUT + 'ivy.png', m, [{ eye: [0, 5, 17], target: [0, 4.8, 0], fov: 40 }, { eye: [-9.5, 1.7, 5.5], target: [-4.2, 4.2, 0], fov: 55 }], { w: 1100, h: 760, cols: 1, sun: [-0.5, 0.5, 0.7] });
  fpreview(OUT + 'ivy_close.png', m, [{ eye: [-4.2, 1.7, 2.6], target: [-4.4, 2.6, 0], fov: 55 }, { eye: [5.6, 7.6, 3.2], target: [5.6, 8.4, 0], fov: 50 }], { w: 900, h: 700, cols: 2, sun: [-0.5, 0.5, 0.7] });
}
if (want('grass')) {
  const m = new Mesh(); ground(m, 6, 'dirt');
  m.box('ashlar', [-6, 0, -3.6], [6, 2.4, -3]);
  const g = time('grass patch', () => F.grassPatch({ w: 9, d: 5, count: 90, seed: seed ?? 2 })); console.log(' ', tris(g)); m.add(g);
  m.add(F.fallenLeaves({ w: 8, d: 2.2, count: 260, seed: 4, drift: 0.8 }), T(0, 0, -1.9));
  for (let i = 0; i < 4; i++) m.add(F.grassTuft({ seed: 20 + i, kind: i, h: 0.6 }), T(-3 + i * 2, 0, 3.4));
  fpreview(OUT + 'grass.png', m, [{ eye: [0, 1.6, 7.5], target: [0, 0.3, 0], fov: 50 }, { eye: [-2.4, 0.5, 5.2], target: [-1.2, 0.25, 3.2], fov: 50 }], { w: 1000, h: 640, cols: 2 });
}
if (want('hedge')) {
  const m = new Mesh(); ground(m, 6, 'flag');
  const hd = time('hedge', () => F.hedge({ w: 4, h: 1.0, d: 0.8, seed: seed ?? 1 })); console.log(' ', tris(hd));
  m.add(hd, T(-1, 0, 0)); m.add(F.hedge({ w: 3, h: 0.7, d: 0.6, seed: 8 }), X(T(2.2, 0, 1.8), RY(Math.PI / 2)));
  fpreview(OUT + 'hedge.png', m, [{ eye: [3, 1.7, 5.5], target: [-0.5, 0.5, 0], fov: 45 }, { eye: [-2.2, 1.2, 2.1], target: [-1.2, 0.7, 0], fov: 45 }], { w: 900, h: 640, cols: 2 });
}

if (what === 'seeds') {
  const m = new Mesh(); ground(m, 60);
  [5, 6, 7, 9, 11, 12].forEach((sd, i) => { const t = F.oak({ seed: sd, debug: true }); console.log(' seed', sd, tris(t), 'cards', t.stats.cards); m.add(t, T((i % 3 - 1) * 26, 0, (i < 3 ? -1 : 1) * 14)); });
  fpreview(OUT + 'oak_seeds.png', m, [{ eye: [0, 16, 62], target: [0, 5, 0], fov: 46 }, { eye: [62, 14, 0], target: [0, 5, 0], fov: 40 }], { w: 1500, h: 760, cols: 1, sm: 4096 });
}
