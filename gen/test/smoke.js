// Smoke test for the builder: windings, sweep/lathe/extrude conventions, subdivision, preview.
import { Mesh } from '../lib/mesh.js';
import { T, RY, X } from '../lib/math.js';
import { polyFrames, archFrames, archOutline } from '../lib/paths.js';
import { preview } from '../lib/raster.js';
import { finalizePart } from '../lib/finalize.js';

const vol = (m) => { let v = 0; for (const p of m.parts.values()) for (let i = 0; i < p.n; i++) { const P = p.P, o = i * 9; v += (P[o] * (P[o + 4] * P[o + 8] - P[o + 5] * P[o + 7]) - P[o + 1] * (P[o + 3] * P[o + 8] - P[o + 5] * P[o + 6]) + P[o + 2] * (P[o + 3] * P[o + 7] - P[o + 4] * P[o + 6])) / 6; } return v; };
const near = (a, b, tol = 1e-3) => Math.abs(a - b) < tol * Math.max(1, Math.abs(b));
const check = (name, got, want) => console.log(near(got, want) ? 'ok  ' : 'FAIL', name, got.toFixed(4), 'expected', want.toFixed(4));

check('box volume', vol(new Mesh().box('ashlar', [0, 0, 0], [2, 3, 4])), 24);
{ const c = 0.1, full = 24, edges = 4 * (2 + 3 + 4 - 6 * c) * (c * c / 2), corners = 8 * (c ** 3) * (1 - 1 / 6) ; check('chamfer box volume', vol(new Mesh().box('ashlar', [0, 0, 0], [2, 3, 4], { ch: c })), full - edges - corners); }
check('lathe cylinder volume', vol(new Mesh().lathe('trim', [[0, 0], [1, 0], [1, 2], [0, 2]], { seg: 64 })), Math.PI * 2 * 0.9984);
check('extrude volume', vol(new Mesh().extrude('ashlar', [[0, 0], [4, 0], [4, 3], [0, 3]], [[[1, 1], [2, 1], [2, 2], [1, 2]]], 0, 0.5)), (12 - 1) * 0.5);
check('sweep closed volume', vol(new Mesh().sweep('trim', [[0, 0], [1, 0], [1, 1], [0, 1]], polyFrames([[0, 0, 0], [0, 0, 5]]), { closed: true, caps: true })), 5);
check('loft volume', vol(new Mesh().loft('trim', [0, 1, 2].map((y) => [[1, y, 1], [-1, y, 1], [-1, y, -1], [1, y, -1]]), { capStart: true, capEnd: true })), 8);
{ const m = new Mesh().box('ashlar', [0, 0, 0], [2, 3, 4]); const m2 = new Mesh().add(m, X(T(5, 0, 0), RY(0.7))).add(m, new Float64Array([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])); check('transformed + mirrored volume', vol(m2), 48); }
{ const m = new Mesh().box('ashlar', [0, 0, 0], [5, 3, 4]).subdivide(0.5); check('subdivided volume', vol(m), 60); console.log('   subdivided tris', m.triCount); }

// A little bay: wall with a pointed window, moulded surround, string course, buttress, column.
const m = new Mesh();
m.extrude('ashlar', [[-4, 0], [4, 0], [4, 10], [-4, 10]], [archOutline(2, 2, 5, 2, 12)], -0.7, 0);
m.sweep('trim', [[0.28, 0], [0.28, 0.05], [0.22, 0.11], [0.12, 0.11], [0.08, 0.06], [0, 0.06], [0, 0]], archFrames(2, 2, { ys: 5, jamb: 3, z: 0, seg: 12 }));
m.sweep('trim', [[0, -0.12], [0.1, -0.05], [0.14, -0.05], [0.14, 0.03], [0.04, 0.1], [0, 0.1]], polyFrames([[4, 7.6, 0], [-4, 7.6, 0]]));
m.box('ashlar', [2.6, 0, 0], [3.5, 7.6, 1.3], { ch: 0.06 });
m.lathe('trim', [[0.5, 0], [0.5, 0.2], [0.42, 0.28], [0.36, 0.3], [0.36, 4], [0.42, 4.1], [0.5, 4.3], [0.5, 4.5], [0, 4.5]], { seg: 20 });
m.add(new Mesh().lathe('trim', [[0.5, 0], [0.5, 0.2], [0.42, 0.28], [0.36, 0.3], [0.36, 4], [0.42, 4.1], [0.5, 4.3], [0.5, 4.5], [0, 4.5]], { seg: 20 }), T(-2.8, 0, 2.2));
m.quad('flag', [-8, 0, 8], [8, 0, 8], [8, 0, -2], [-8, 0, -2]);
const t0 = Date.now();
const r = preview(new URL('../../out/smoke.png', import.meta.url).pathname, m, [
  { eye: [7, 4.5, 11], target: [0, 4.2, 0], fov: 45 },
  { eye: [-1.5, 1.7, 5], target: [0.3, 5, 0], fov: 55 },
], { w: 800, h: 640 });
console.log('preview', r.tris, 'tris', Date.now() - t0, 'ms');
const f = finalizePart(m.part('ashlar'), 0.8);
console.log('finalize ashlar →', f.n, 'tris');
