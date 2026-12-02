// Assembles the whole citadel.
import { Mesh } from '../lib/mesh.js';
import { T, X } from '../lib/math.js';
import { terrain } from './terrain.js';
import { bridge, gatehouse, lowerWard } from './lower.js';
import { terrace, cloister, greatHall, chapel, HALL } from './upper.js';
import { keep } from './keep.js';
import { MU, U, UO, PHI, BRIDGE, SEA, UP } from './site.js';
import { dress, headland } from './dress.js';
import { landHeight as landHeightAt } from './terrain.js';
import { walls } from './walls.js';
import { dungeon } from './dungeon.js';
import { eastTerrace } from './east.js';
import { seaStair, MH, HAREAS } from './harbour.js';
import { provingGround, PG_AREA, PG_META } from './arena.js';

export function buildWorld(args = {}) {
  const m = new Mesh();
  const only = args.only ? String(args.only).split(',') : null, want = (k) => !only || only.includes(k);
  const t = (k, f) => { if (!want(k)) return; const t0 = Date.now(), s = f(); if (args.verbose) console.log(`  ${k.padEnd(9)} ${String(s.triCount).padStart(8)} tris  ${Date.now() - t0} ms`); return s; };
  const add = (k, f, M) => { const s = t(k, f); if (s) m.add(s, M); };
  add('terrain', terrain);
  add('bridge', bridge);
  add('gate', gatehouse);
  add('lower', lowerWard);
  add('walls', walls);
  add('dungeon', dungeon);
  add('terrace', terrace, MU);
  add('cloister', cloister, MU);
  add('hall', greatHall, MU);
  add('chapel', chapel, MU);
  add('keep', keep, MU);
  add('east', eastTerrace, MU);
  add('harbour', seaStair, MH);
  add('arena', provingGround);
  add('headland', headland);
  if (want('dress')) { const t0 = Date.now(), d = dress(m.anchors.slice()); if (args.verbose) console.log(`  dress     ${String(d.triCount).padStart(8)} tris  ${Date.now() - t0} ms`); m.add(d); }
  const Z1 = BRIDGE.z1, e = 1.7, u = (xu, zu, y = 0) => { const p = U(xu, zu, y + e); return [+p[0].toFixed(2), +p[1].toFixed(2), +p[2].toFixed(2)]; };
  const meta = {
    spawn: [0, +(landHeightAt(0, Z1 + 22) + 0.2).toFixed(2), Z1 + 22, 0, 4],
    shadowBox: [[-130, -76, -115], [110, 84, Z1 + 82]],
    glassBox: [[-82, 11, -84], [46, 52, 10]],
    sea: SEA, u: { o: UO, phi: PHI },
    // the arena (arena.js): tools/pack-plan.js brings what lies within r of it in with the start, so a daily link starts as soon as the title does
    arena: PG_META,
    // named places: boxes [x0,y0,z0,x1,y1,z1] in the world frame ('w') or the upper-ward frame ('u', y measured from the upper ward)
    areas: [
      // the arena of the daily challenge on its sea stack (arena.js): off the road, nothing else near it
      PG_AREA,
      // under the citadel (before the others: nothing else overlaps these, but the first match wins)
      { name: '地牢', sub: 'THE UNDERCROFT', f: 'w', box: [-19.4, -9, -12.2, -7.8, 4.2, 12.3] },
      { name: '牢房', sub: 'THE GAOL', f: 'w', box: [-48.4, -9, -12.4, -19.4, -2, -2.6] },
      { name: '蓄水池', sub: 'THE CISTERN', f: 'w', box: [-7.8, -9, -28.2, 16.2, 3, -5.8] },
      { name: '地下墓穴', sub: 'THE DEEP CRYPT', f: 'w', box: [-58.5, -17, -34.4, -37.6, 3, -13.6] },
      // the sea stair and the harbour (harbour.js), before the parvis: the tower stands on its edge
      ...HAREAS,
      { name: '望城崖', sub: 'THE HEADLAND', f: 'w', box: [-60, -5, Z1 + 13, 60, 30, Z1 + 80] },
      { name: '长桥', sub: 'THE LONG BRIDGE', f: 'w', box: [-7, -2, 73, 7, 8, Z1 + 1] },
      { name: '双塔门', sub: 'THE TWIN-TOWER GATE', f: 'w', box: [-3, -1, 56, 3, 9, 71] },
      { name: '下庭', sub: 'THE LOWER COURT', f: 'w', box: [-38, -1, 16, 16, 4, 53] },
      { name: '回廊', sub: 'THE CLOISTER', f: 'u', box: [-12.6, -1, -12.6, 12.6, 6, 12.6] },
      { name: '大厅', sub: 'THE GREAT HALL', f: 'u', box: [HALL.x0, -1, HALL.z0, HALL.x1, 22, HALL.z1] },
      { name: '礼拜堂', sub: 'THE CHAPEL', f: 'u', box: [14.8, -1, -5, 38, 16, 5] },
      { name: '望海台', sub: 'THE PARVIS', f: 'u', box: [-49, -1, -58, -26, 5, 4] },
      { name: '王座厅', sub: 'THE HALL OF THE THRONE', f: 'u', box: [-28.4, 5, -54.4, 15.5, 30, -35.6] },
    ],
    // the walk a visitor is led on (eye positions)
    tour: [[0, landHeightAt(0, Z1 + 22) + 1.9, Z1 + 22], [0, 1.9, Z1 + 6], [0, 1.8, 112], [0, 1.8, 78], [0, 1.8, 63], [0, 1.8, 50], [2.5, 1.8, 38], [9, 1.8, 20], [10.6, 1.8, 11.7], [2, 4.65, 11.7], [-5.7, 7.7, 11.7], [-13.4, 10.7, 11.7], [-22.4, 13.7, 11.7], [-22.4, 13.7, 6.6],
      u(-9, 21), u(0, 19.5), u(0, 14.6), u(0, 10.9), u(0, 8.7), u(-0.3, 4.4), u(-3.1, 0.9), u(-2.6, -1.6), u(-0.4, -4.2), u(0, -5.5), u(0, -8.7), u(1.6, -10.85), u(9.6, -10.85), u(10.85, -14.4), u(10.7, -17.4), u(7.8, -18.15), u(3, -19.4), u(-6, -21.2), u(-17.5, -21.2), u(-21, -17.4, 0.34), u(-23, -16.1, 0.34), u(-27.5, -16.1), u(-36, -21), u(-44, -34), u(-45.4, -44), u(-43, -45), u(-37.6, -45, 3), u(-32, -45, 6), u(-28.6, -45, 6), u(-21, -45, 6), u(-6, -45, 6), u(3.6, -45, 6)].map((p) => p.map((v) => +v.toFixed(2))),
  };
  return { mesh: m, meta };
}
