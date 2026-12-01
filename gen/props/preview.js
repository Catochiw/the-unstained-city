// node gen/props/preview.js [chest|open|lid|body|detail|purse|eye|count|all]   → out/props/pre-treasure-*.png
// Offline contact sheets of the treasure props (flat colours, sun shadows; back faces show magenta). No browser.
import fs from 'node:fs';
import { Mesh } from '../lib/mesh.js';
import { preview } from '../lib/raster.js';
import { T, RX, X, PI } from '../lib/math.js';
import { treasure, HINGE, OPEN } from './treasure.js';

const dir = new URL('../../out/props/', import.meta.url).pathname; fs.mkdirSync(dir, { recursive: true });
const what = process.argv[2] || 'all', want = (k) => what === 'all' || what === k, t0 = Date.now();
const colors = { chest_oak: [0.2, 0.14, 0.095], chest_iron: [0.07, 0.066, 0.064], chest_latten: [0.62, 0.46, 0.2], chest_lining: [0.25, 0.04, 0.035], chest_glow: [1.5, 1.05, 0.36], chest_bed: [0.5, 0.34, 0.12], dark: [0.012, 0.012, 0.014], purse_hide: [0.25, 0.155, 0.095], purse_cord: [0.52, 0.43, 0.28], purse_gold: [1.1, 0.8, 0.28] };
const sheet = (name, m, cams, o = {}) => { const r = preview(dir + 'pre-treasure-' + name + '.png', m, cams, { w: 560, h: 460, ss: 2, cols: 3, colors, ...o }); console.log(name.padEnd(10), String(r.tris).padStart(7), 'tris', Date.now() - t0, 'ms'); };
const look = (eye, target, fov = 30) => ({ eye, target, fov });
/** From `d` metres away at azimuth az (0 = in front of it, +Z) and elevation el, looking at c. */
const cam = (c, az, el, d, fov = 30) => look([c[0] + Math.sin(az * PI / 180) * Math.cos(el * PI / 180) * d, c[1] + Math.sin(el * PI / 180) * d, c[2] + Math.cos(az * PI / 180) * Math.cos(el * PI / 180) * d], c, fov);
const ground = (m, r = 1.6) => m.quad('dark', [-r, -0.001, r], [r, -0.001, r], [r, -0.001, -r], [-r, -0.001, -r], {});

const { meshes, info } = treasure(), { chest_body: body, chest_lid: lid, purse } = meshes;
const withLid = (deg) => new Mesh().add(body).add(lid, X(T(...HINGE), RX(-deg * PI / 180)));
if (want('count')) { for (const [n, m] of Object.entries(meshes)) { const b = m.bounds(); console.log(' ', n.padEnd(11), String(m.triCount).padStart(6), 'tris   lo', b.lo.map((v) => v.toFixed(3)).join(' '), '  hi', b.hi.map((v) => v.toFixed(3)).join(' ')); } console.log('  info', JSON.stringify(info)); }
const C = [0, 0.3, 0];
if (want('chest')) sheet('closed', withLid(0), [cam(C, 0, 8, 2.6), cam(C, 32, 22, 2.6), cam(C, 90, 10, 2.4), cam(C, 180, 14, 2.6), cam(C, 148, 30, 2.6), cam(C, 0, 80, 2.6)]);
if (want('open')) sheet('open', withLid(OPEN), [cam([0, 0.42, -0.1], 0, 12, 2.9), cam([0, 0.42, -0.1], 30, 30, 2.9), cam([0, 0.42, -0.1], 90, 12, 2.8), cam([0, 0.42, -0.1], 180, 16, 2.9), cam([0, 0.42, -0.1], 0, 62, 2.6), cam([0, 0.42, -0.1], -40, 40, 2.9)]);
if (want('swing')) sheet('swing', new Mesh().add(withLid(25)).add(withLid(60), T(1.3, 0, 0)).add(withLid(OPEN), T(2.6, 0, 0)).add(withLid(150), T(3.9, 0, 0)), [cam([1.95, 0.4, 0], 90, 4, 6.2, 34), cam([1.95, 0.4, 0], 180, 18, 6.6, 36)], { w: 1500, h: 520, cols: 1 });
if (want('lid')) { const m = new Mesh().add(lid, T(0, 0, -0.29)); sheet('lid', m, [cam([0, 0.07, 0], 20, 40, 2.3), cam([0, 0.07, 0], 0, 8, 2.3), cam([0, 0.07, 0], 160, 30, 2.3), cam([0, 0.07, 0], 30, -50, 2.3), cam([0, 0.07, 0], 90, 6, 2.2), cam([0, 0.07, 0], 0, 89, 2.2)]); }
if (want('body')) sheet('body', body, [cam(C, 0, 6, 2.5), cam(C, 0, 55, 2.4), cam(C, 90, 8, 2.3), cam(C, 180, 10, 2.5), cam(C, 40, -20, 2.5), cam(C, 0, 89, 2.4)]);
if (want('detail')) sheet('detail', withLid(0), [cam([0, 0.33, 0.29], 0, 6, 0.62, 30), cam([0, 0.33, 0.29], 28, 24, 0.62, 30), cam([0.29, 0.24, 0.27], 0, 4, 0.55, 30), cam([0.27, 0.5, 0.16], 20, 46, 0.7, 30), cam([0.47, 0.32, 0], 90, 6, 0.6, 30), cam([0, 0.44, -0.29], 180, 24, 0.75, 30), cam([0, 0.58, 0.02], 10, 60, 0.7, 30), cam([0.3, 0.4, 0], 0, 70, 0.9, 30), cam([0.4, 0.06, 0.24], 30, 12, 0.5, 30)], { w: 620, h: 520 });
if (want('inside')) sheet('inside', withLid(OPEN), [cam([0, 0.4, 0], 0, 52, 1.5, 34), cam([0.2, 0.4, 0], 20, 40, 0.7, 34), cam([0, 0.52, -0.33], 0, 20, 1.4, 34)], { w: 700, h: 560 });
// as the pilgrim meets it: the eye 1.68 m up, five metres off and one metre off, shut and open
if (want('eye')) { const e = (d) => look([0.25 * d, 1.68, d], [0, 0.34, 0], 55); sheet('eye', ground(withLid(0)), [e(5), e(1.6), e(1.05)], { w: 640, h: 400 }); sheet('eye-open', ground(withLid(OPEN)), [e(5), e(1.6), e(1.05)], { w: 640, h: 400 }); }
if (want('purse')) { const c = [0, 0.05, 0.02]; sheet('purse', ground(new Mesh().add(purse), 0.5), [cam(c, 0, 18, 0.75), cam(c, 50, 30, 0.75), cam(c, 140, 22, 0.75), cam(c, -70, 26, 0.75), cam(c, 0, 80, 0.75), look([0.3, 1.68, 1.2], [0, 0.04, 0], 22)], { w: 560, h: 460 }); }
