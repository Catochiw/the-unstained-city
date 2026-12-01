import { Mesh } from '../lib/mesh.js';
import { pinnacle } from '../kit/castle.js';
import { preview, orbit } from '../lib/raster.js';
const m = pinnacle({ s: 0.8, h: 5 });
preview(new URL('../../out/arch/pin.png', import.meta.url).pathname, m, [orbit(m, 20, 10, 1.6), orbit(m, 65, 25, 1.5), { eye: [1.6, 2.4, 2.2], target: [0, 2.2, 0], fov: 40 }, { eye: [-1.6, 3.0, 2.2], target: [0, 2.3, 0], fov: 40 }], { w: 500, h: 700, cols: 4 });
