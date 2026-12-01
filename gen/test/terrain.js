import { terrain } from '../level/terrain.js';
import { preview } from '../lib/raster.js';
const t0 = Date.now(); const m = terrain(); console.log('terrain', m.triCount, 'tris', Date.now() - t0, 'ms');
preview(new URL('../../out/level/terrain.png', import.meta.url).pathname, m, [
  { eye: [0, 6, 196], target: [-10, 0, 0], fov: 55 }, { eye: [-260, 40, 120], target: [-20, -20, 10], fov: 40 },
  { eye: [120, 120, 260], target: [-10, -10, 30], fov: 45 }, { eye: [-150, -40, -150], target: [-30, -10, -30], fov: 50 }], { w: 800, h: 520, cols: 2, sm: 2048 });
console.log('preview', Date.now() - t0, 'ms');
