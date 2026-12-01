// node gen/actors/preview2.js [weapons|shields|helm|check] [id]  → out/gear2/pre-*.png
// Offline contact sheets of the second set of arms (gen/actors/arms2.js). Back faces show magenta.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Mesh } from '../lib/mesh.js';
import { preview, orbit } from '../lib/raster.js';
import { T, S } from '../lib/math.js';
import * as IT from './items.js';
import { MODEL_IDS_2 } from './arms2.js';

fs.mkdirSync(new URL('../../out/gear2/', import.meta.url).pathname, { recursive: true });
const out = (n) => new URL(`../../out/gear2/pre-${n}.png`, import.meta.url).pathname;
const what = process.argv[2] || 'weapons', only = process.argv[3] || null, t0 = Date.now();
const colors = { gauntsteel: [0.46, 0.47, 0.5], gauntbrass: [0.6, 0.43, 0.18], gauntleather: [0.13, 0.08, 0.05], blade_worn: [0.5, 0.51, 0.54], blade_river: [0.4, 0.42, 0.45], blade_bright: [0.7, 0.7, 0.7], blade_ember: [0.16, 0.14, 0.14], blade_fuller: [0.03, 0.03, 0.035],
  hiltiron: [0.09, 0.09, 0.1], hiltblack: [0.03, 0.03, 0.035], hiltsilver: [0.7, 0.7, 0.68], hiltgold: [0.78, 0.56, 0.2], gripwire: [0.3, 0.3, 0.32], gripwire_gold: [0.7, 0.52, 0.2], grip_brown: [0.14, 0.08, 0.05], grip_black: [0.03, 0.028, 0.027], grip_pale: [0.55, 0.53, 0.5],
  waster_ash: [0.62, 0.5, 0.33], waster_cut: [0.04, 0.03, 0.02], grip_rope: [0.42, 0.34, 0.2], cudgel_wood: [0.1, 0.065, 0.04], wedge_plate: [0.45, 0.46, 0.48], slayer_gilt: [0.8, 0.58, 0.2], mirror_steel: [0.8, 0.82, 0.85], wheel_ash: [0.28, 0.22, 0.15], drake_enamel: [0.82, 0.68, 0.22],
  shieldoak: [0.22, 0.17, 0.12], shieldhide: [0.5, 0.42, 0.3], shieldpad: [0.2, 0.13, 0.08], shieldlining: [0.12, 0.02, 0.02], gem_violet: [0.1, 0.12, 0.5] };
const sheet = (name, m, cams, o = {}) => { const r = preview(out(name), m, cams, { w: 420, h: 560, ss: 2, cols: 4, colors, ...o }); console.log(name.padEnd(22), String(r.tris).padStart(7), 'tris', Date.now() - t0, 'ms'); };
const look = (eye, target, fov = 30) => ({ eye, target, fov });
const ids = (p) => MODEL_IDS_2.filter((id) => id.startsWith(p) && (!only || id === only));

if (what === 'weapons') for (const id of ids('w_')) {
  const q = IT.weapon(id), m = q.mesh, { lo, hi } = m.bounds(), cy = (lo[1] + hi[1]) / 2, H = hi[1] - lo[1];
  console.log(`${id}: ${m.triCount} tris ${JSON.stringify(q.info)} bounds y ${lo[1].toFixed(3)}…${hi[1].toFixed(3)} x ${lo[0].toFixed(3)}…${hi[0].toFixed(3)}`);
  const O = H * 1.08;
  sheet(id, m, [{ eye: [0, cy, 6], target: [0, cy, 0], ortho: O }, { eye: [3.4, cy + 0.7, 5], target: [0, cy, 0], ortho: O }, { eye: [6, cy, 0.01], target: [0, cy, 0], ortho: O }, { eye: [0, cy, -6], target: [0, cy, 0], ortho: O },
    look([0.03, 0.06, 0.6], [0, 0.03, 0], 28), look([0.4, 0.2, 0.42], [0, 0.03, 0], 28), look([-0.38, -0.12, -0.45], [0, 0.0, 0], 28), look([0.05, hi[1] - 0.1, 0.5], [0, hi[1] - 0.14, 0], 28)], { w: 300, h: 640, cols: 8 });
}
if (what === 'shields') for (const id of ids('s_')) {
  const q = IT.shield(id), m = q.mesh; console.log(`${id}: ${m.triCount} tris ${JSON.stringify(q.info)}`);
  sheet(id, m, [orbit(m, 0, 4, 4.4, 30), orbit(m, 38, 12, 4.4, 30), orbit(m, 90, 4, 4.4, 30), orbit(m, 180, 6, 4.4, 30), orbit(m, 215, 18, 4.4, 30), orbit(m, 22, 10, 2.0, 30)], { w: 420, h: 480, cols: 6 });
}
if (what === 'helm') for (const id of ids('h_')) {
  const m = IT.helm(id).mesh; console.log(`${id}: ${m.triCount} tris`);
  sheet(id, m, [orbit(m, 0, 6, 4.2, 30), orbit(m, 38, 14, 4.2, 30), orbit(m, 90, 6, 4.2, 30), orbit(m, 180, 10, 4.2, 30), orbit(m, 25, 50, 4.2, 30), orbit(m, -32, 14, 4.2, 30), orbit(m, 35, 18, 2.2, 30), orbit(m, 140, 24, 2.4, 30)], { w: 420, h: 480, cols: 8 });
}
// every mesh from 14 directions, counting back-face (magenta) pixels
if (what === 'check') {
  const tmp = out('_check');
  const magenta = (file) => {
    const b = fs.readFileSync(file); let o = 8, w = 0, h = 0; const idat = [];
    while (o < b.length) { const ln = b.readUInt32BE(o), type = b.toString('ascii', o + 4, o + 8); if (type === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); } if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + ln)); o += 12 + ln; }
    const raw = zlib.inflateSync(Buffer.concat(idat)); let n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * (w * 4 + 1) + 1 + x * 4, r = raw[i], g = raw[i + 1], bl = raw[i + 2]; if (r > 150 && bl > 150 && g < r * 0.6) n++; }
    return n;
  };
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0.01], [0, -1, 0.01], [0, 0, 1], [0, 0, -1], [1, 1, 1], [-1, 1, 1], [1, -1, 1], [-1, -1, 1], [1, 1, -1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1]];
  let bad = 0;
  for (const id of MODEL_IDS_2) {
    if (only && id !== only) continue;
    let m; try { m = IT.itemModel(id).mesh; } catch (e) { console.log('—         ' + id.padEnd(16), String(e.message).slice(0, 60)); continue; }
    const { lo, hi } = m.bounds(), c = lo.map((v, i) => (v + hi[i]) / 2), r = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
    const cams = dirs.map((d) => { const l = Math.hypot(...d); return { eye: c.map((v, i) => v + d[i] / l * r * 3), target: c, ortho: r * 2.1 }; });
    preview(tmp, m, cams, { w: 300, h: 300, ss: 1, cols: 7, shadows: false, colors });
    const n = magenta(tmp); bad += n;
    console.log((n ? 'BACKFACES ' : 'ok        ') + id.padEnd(16), String(m.triCount).padStart(6), 'tris', n ? n + ' px' : '');
    if (n) fs.copyFileSync(tmp, out('_bad_' + id));
  }
  fs.rmSync(tmp, { force: true });
  console.log(bad ? `\n${bad} back-face pixels in total` : '\nall clean');
}
