import { Mesh } from '../lib/mesh.js';
import { T } from '../lib/math.js';
import { battlement, corbelTable, pinnacle } from '../kit/castle.js';
import { preview } from '../lib/raster.js';
const m = new Mesh();
m.box('ashlar', [0, -4, -2], [6, 0, 0]);
m.add(corbelTable(6, {}), T(0, 0, 0)); m.add(battlement(6, {}), T(0, 0, 0.55));
m.add(pinnacle({ s: 0.8, h: 5 }), T(9, -4, 0));
preview(new URL('../../out/arch/corbel.png', import.meta.url).pathname, m, [
  { eye: [1.2, -2.6, 3.2], target: [2.4, -0.5, 0.3], fov: 50 }, { eye: [4, 1.2, 4], target: [3, 0.4, 0.3], fov: 50 }, { eye: [9.5, -1.2, 3.4], target: [9, -1.9, 0], fov: 40 }], { w: 700, h: 560, cols: 3 });
