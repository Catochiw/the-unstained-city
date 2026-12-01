import { Mesh } from '../lib/mesh.js';
import { T } from '../lib/math.js';
import { wall } from '../kit/arch.js';
import { battlement, corbelTable, tower, buttress } from '../kit/castle.js';
import { stairs, balustrade, newel, blindArcade } from '../kit/build.js';
import { vaultBay, pier } from '../kit/vault.js';

export function buildWorld() {
  const m = new Mesh();
  m.add(wall({ L: 24, H: 12, t: 2.2, plinth: { h: 1.4, p: 0.25 }, strings: [7.5], openings: [{ x: 6, w: 2.4, y0: 3.2, ys: 6.4, r: 2.4, lights: 2, orders: 2, hood: true }, { x: 12, w: 2.6, y0: 0, ys: 3.4, r: 2.6, orders: 3, step: 0.2, kind: 'door' }, { x: 18, w: 2.4, y0: 3.2, ys: 6.4, r: 2.4, lights: 2, orders: 2, hood: true, glass: 'stained' }] }));
  m.add(corbelTable(24, {}), T(0, 12, 0)); m.add(battlement(24, {}), T(0, 12, 0.55));
  m.add(buttress({ h: 9.5, d: 2.0, plinth: { h: 1.4, p: 0.25 } }), T(9, 0, 0)); m.add(buttress({ h: 9.5, d: 2.0, plinth: { h: 1.4, p: 0.25 } }), T(15, 0, 0));
  m.add(tower({ R: 5.2, H: 19, batter: { h: 4, d: 1.3 }, strings: [9, 15], roof: { h: 11 }, openings: [{ a: 20, w: 0.14, y0: 6, ys: 8, kind: 'slit', splay: 0.5 }] }), T(-3.2, 0, -1.2));
  m.add(tower({ R: 4.2, H: 16, batter: { h: 3, d: 1 }, strings: [8] }), T(27, 0, -1.2));
  m.add(stairs({ w: 5, n: 12 }), T(30, 0, 9)); m.add(balustrade(4.1, {}), T(30, 0, 11.6)); m.add(newel({}), T(29.7, 0, 11.8));
  m.add(blindArcade(8, {}), T(1, 0, 0.26));
  for (let i = 0; i < 2; i++) m.add(vaultBay({ w: 8, d: 7, hs: 6, rise: 3.4, ribs: { n: true, s: true, e: true, w: true } }), T(8 + i * 8, 0, -6));
  for (let i = 0; i < 3; i++) for (const z of [-2.5, -9.5]) m.add(pier({ R: 0.4, h: 6 }), T(4 + i * 8, 0, z));
  m.box('ashlar', [0, 0, -10.5], [24, 11, -9.5]); m.box('ashlar', [0, 0, -10.5], [1, 11, -2.2]); m.box('ashlar', [23, 0, -10.5], [24, 11, -2.2]); m.box('ashlar', [0, 9.6, -10.5], [24, 11, -2.2]);
  m.quad('flag', [-30, 0, 40], [60, 0, 40], [60, 0, -40], [-30, 0, -40]);
  return { mesh: m, meta: { spawn: [12, 0.1, 22, 0, 4] } };
}
