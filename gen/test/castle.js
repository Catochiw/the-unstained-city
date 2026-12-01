import { Mesh } from '../lib/mesh.js';
import { T, RY, X } from '../lib/math.js';
import { wall } from '../kit/arch.js';
import { battlement, corbelTable, tower, buttress, pinnacle, crocket, finial } from '../kit/castle.js';
import { preview } from '../lib/raster.js';
const out = (n) => new URL(`../../out/arch/${n}.png`, import.meta.url).pathname;
let t0 = Date.now();
const m = new Mesh();
// curtain wall with machicolated parapet between two towers
m.add(wall({ L: 24, H: 12, t: 2.2, plinth: { h: 1.4, p: 0.25 }, strings: [7.5], openings: [{ x: 8, w: 0.14, y0: 3.4, ys: 5.2, kind: 'slit', splay: 0.5 }, { x: 16, w: 0.14, y0: 3.4, ys: 5.2, kind: 'slit', splay: 0.5 }] }), T(0, 0, 0));
m.add(corbelTable(24, {}), T(0, 12, 0));
m.add(battlement(24, {}), T(0, 12, 0.55));
m.add(buttress({ h: 9.5, d: 2.0, plinth: { h: 1.4, p: 0.25 }, pinnacle: null }), T(12, 0, 0));
m.add(tower({ R: 5.2, H: 19, batter: { h: 4, d: 1.3 }, strings: [9, 15], roof: { h: 11 },
  openings: [{ a: 20, w: 0.14, y0: 6, ys: 8, kind: 'slit', splay: 0.5 }, { a: -30, w: 0.14, y0: 11, ys: 13, kind: 'slit', splay: 0.5 }, { a: 5, w: 1.2, y0: 15.6, ys: 17, r: 1.3, lights: 1, orders: 1 }] }), T(-3.2, 0, -1.2));
m.add(tower({ R: 4.2, H: 16, batter: { h: 3, d: 1 }, strings: [8], top: 'machicolated', openings: [{ a: 0, w: 0.14, y0: 9, ys: 11, kind: 'slit', splay: 0.5 }] }), T(27, 0, -1.2));
m.add(pinnacle({ s: 0.8, h: 5 }), T(12, 0, 6));
m.add(crocket(1.2), T(15, 0, 6)); m.add(finial(1.6), T(17, 0, 6));
m.quad('flag', [-14, 0, 16], [38, 0, 16], [38, 0, -10], [-14, 0, -10]);
const r = preview(out('castle'), m, [
  { eye: [14, 7, 34], target: [11, 11, 0], fov: 50 },
  { eye: [8, 1.7, 9], target: [3, 12.5, 0], fov: 60 },
  { eye: [13, 2.6, 10.5], target: [12.6, 2.6, 6], fov: 55 },
  { eye: [20, 13.2, 6], target: [14, 12.2, 0.4], fov: 55 },
], { w: 800, h: 600, cols: 2, sun: [-0.6, 0.45, 0.66] });
console.log('castle', r.tris, 'tris', Date.now() - t0, 'ms');
