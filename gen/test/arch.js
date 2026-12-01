import { Mesh } from '../lib/mesh.js';
import { T } from '../lib/math.js';
import { wall, tracery, rose, portal } from '../kit/arch.js';
import { preview } from '../lib/raster.js';
const out = (n) => new URL(`../../out/arch/${n}.png`, import.meta.url).pathname;
const t0 = Date.now();
const m = new Mesh();
m.add(wall({ L: 26, H: 14, t: 1.4, plinth: { h: 1.1, p: 0.18 }, strings: [5.2, 12.4], cornice: true,
  openings: [
    { x: 4, w: 2.6, y0: 5.4, ys: 8.6, r: 2.6, lights: 2, orders: 2, hood: true },
    { x: 9.5, w: 3.6, y0: 5.4, ys: 8.2, r: 3.4, lights: 3, orders: 2, hood: true },
    { x: 15.5, w: 2.4, y0: 0, ys: 3.2, r: 2.4, orders: 3, step: 0.2, kind: 'door' },
    { x: 20, w: 0.14, y0: 1.6, ys: 3.4, kind: 'slit', splay: 0.5 },
    { x: 21.5, w: 4.4, y0: 6.2, round: true, orders: 2 },
    { x: 15.5, w: 1.2, y0: 6.4, ys: 8.2, r: 1.3, lights: 1, orders: 1 },
  ] }));
m.quad('flag', [-4, 0, 14], [30, 0, 14], [30, 0, -4], [-4, 0, -4]);
const r = preview(out('wall'), m, [
  { eye: [13, 6, 26], target: [13, 6.5, 0], fov: 50 },
  { eye: [5, 2, 7], target: [7, 7.5, 0], fov: 55 },
  { eye: [17.5, 1.7, 5], target: [15.5, 2.6, 0], fov: 55 },
  { eye: [21.5, 4, 9], target: [21.5, 8.4, 0], fov: 40 },
], { w: 800, h: 600, cols: 2, sun: [-0.6, 0.5, 0.62] });
console.log('wall', r.tris, 'tris', Date.now() - t0, 'ms');
