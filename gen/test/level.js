// Offline look at the level: node gen/test/level.js [view ...] [--only=a,b]
import { buildWorld } from '../level/world.js';
import { preview } from '../lib/raster.js';
import { U } from '../level/site.js';
import { A2W, PG } from '../level/arena.js';
const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const V = {
  arrive: { eye: [0.5, 3.1, 171], target: [-8, 16, 60], fov: 60 },
  bridge: { eye: [1.5, 1.7, 120], target: [-1, 9, 66], fov: 62 },
  aerial: { eye: [150, 120, 210], target: [-10, 0, 10], fov: 42 },
  west: { eye: [-190, 30, 90], target: [-20, 5, 0], fov: 42 },
  court: { eye: [0.5, 1.7, 50], target: [-14, 9, 10], fov: 68 },
  stair: { eye: [14, 1.7, 22], target: [-10, 7, 9], fov: 62 },
  plan: { eye: [-12, 400, 20], target: [-12, 0, 19.9], ortho: 230 },
  upper: { eye: [-8, 13.7, 6], target: [-10, 17, -30], fov: 68 },
  hallin: { eye: U(9.5, -21.2, 1.9), target: U(-24, -21.2, 7), fov: 72 },
  keepin: { eye: U(-26, -45, 7.8), target: U(10, -45, 13), fov: 72 },
  keepback: { eye: U(4, -45, 8.4), target: U(-30, -45, 20), fov: 75 },
  cloister: { eye: U(-10.8, 9.5, 1.7), target: U(6, -6, 2.6), fov: 72 },
  chapel: { eye: U(16.5, 0, 1.7), target: U(36, 0, 6), fov: 72 },
  garth: { eye: U(-6, 6, 1.7), target: U(3, -9, 6), fov: 70 },
  parvis: { eye: [-52, 13.7, -12], target: [-36, 24, -38], fov: 68 },
  // a sweep of ordinary viewpoints, to look for faces that would be seen from behind (magenta)
  c1: { eye: [-30, 1.7, 48], target: [-10, 6, 20], fov: 75 }, c2: { eye: [12, 1.7, 46], target: [-20, 8, 12], fov: 75 }, c3: { eye: [-34, 1.7, 14], target: [10, 6, 40], fov: 75 }, c4: { eye: [0, 1.7, 63], target: [0, 4, 40], fov: 75 },
  c5: { eye: [-22, 13.7, 12], target: [-6, 15, -8], fov: 75 }, c6: { eye: U(0, 19, 1.7), target: U(0, 0, 4), fov: 75 }, c7: { eye: U(10.8, 10.8, 1.7), target: U(-8, 10, 3.2), fov: 75 }, c8: { eye: U(-10.8, -10.8, 1.7), target: U(8, -10.4, 3.2), fov: 75 },
  c9: { eye: U(5, -21.2, 1.9), target: U(-24, -21.2, 9), fov: 75 }, c10: { eye: U(-20, -21.2, 1.9), target: U(12, -21.2, 9), fov: 75 }, c11: { eye: U(-40, -20, 1.7), target: U(-24, -22, 8), fov: 75 }, c12: { eye: U(-46, -44, 1.7), target: U(-30, -45, 16), fov: 75 },
  c13: { eye: U(-24, -45, 7.8), target: U(10, -45, 14), fov: 80 }, c14: { eye: U(6, -45, 8.6), target: U(-30, -45, 17), fov: 80 }, c15: { eye: U(-8, -52.5, 7.8), target: U(4, -46, 14), fov: 80 }, c16: { eye: U(30, 0, 1.9), target: U(14, 0, 8), fov: 80 },
  c17: { eye: [0, 1.8, 120], target: [-6, 3, 90], fov: 75 }, c18: { eye: U(-38, 6, 1.7), target: U(-13, 4, 4), fov: 75 }, c19: { eye: U(22, -18, 1.7), target: U(5, -32, 10), fov: 75 }, c20: { eye: [-8, 13.7, 4], target: [10, 14, -12], fov: 75 },
  d1: { eye: U(0, 16.5, 1.7), target: U(0, 12, 4.6), fov: 60 }, d2: { eye: [0, 1.7, 66], target: [-2.6, 2.5, 60], fov: 75 }, d3: { eye: U(0.5, 11.4, 1.7), target: U(0.2, 13.4, 5.4), fov: 70 },
  north: { eye: [-90, 70, -190], target: [-20, 15, -30], fov: 42 },
  // the Proving Ground (arena.js): from where the pilgrim is set down, at the foe's post with the citadel behind; the arcade
  // seen from the heart; from above; from the parvis across the water
  pg: { eye: A2W(-PG.stand, 1.68, 0), target: A2W(0, 2.6, 0), fov: 65 },
  pgback: { eye: A2W(9, 1.68, 0), target: A2W(-14, 5, 0), fov: 70 },
  pgside: { eye: A2W(2, 1.68, -9), target: A2W(-3, 5, 13), fov: 70 },
  pgair: { eye: A2W(-38, 34, -44), target: A2W(0, 1, 0), fov: 50 },
  pgplan: { eye: A2W(0, 300, 0), target: A2W(0.01, 0, 0), ortho: 42 },
  pgparvis: { eye: U(-46, -30, 1.7), target: A2W(0, 4, 0), fov: 45 },
  pgbridge: { eye: [-4, 1.7, 112], target: A2W(0, 4, 0), fov: 40 },
};
const t0 = Date.now(), { mesh } = buildWorld(args);
console.log('built', mesh.triCount, 'tris in', Date.now() - t0, 'ms');
const list = (names.length ? names : ['arrive', 'aerial', 'court', 'plan']);
// ad hoc views: "@u:xu,zu,y/u:xu,zu,y/fov" or "@x,y,z/x,y,z/fov"
const pt = (t) => { const u = t.startsWith('u:'), v = t.replace('u:', '').split(',').map(Number); return u ? U(v[0], v[1], v[2]) : v; };
for (const n of list) if (n[0] === '@') { const [a, b, f] = n.slice(1).split('/'); V[n] = { eye: pt(a), target: pt(b), fov: +(f || 70) }; }
preview(new URL(`../../out/level/${args.out || 'level'}.png`, import.meta.url).pathname, mesh, list.map((n) => V[n]), { w: 960, h: 600, cols: 2, sm: 4096, ss: 1 });
console.log('done', Date.now() - t0, 'ms');
