// node gen/kit/statue-check.js  — renders every part from 14 directions and counts back-face (magenta) pixels.
import fs from 'node:fs';
import zlib from 'node:zlib';
import * as ST from './statue.js';
import { RNG } from '../lib/math.js';
import { preview } from '../lib/raster.js';

const tmp = new URL('../../out/statue/_check.png', import.meta.url).pathname;
function magenta(file) {
  const b = fs.readFileSync(file); let o = 8, w = 0, h = 0; const idat = [];
  while (o < b.length) { const len = b.readUInt32BE(o), type = b.toString('ascii', o + 4, o + 8); if (type === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); } if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len)); o += 12 + len; }
  const raw = zlib.inflateSync(Buffer.concat(idat)); let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * (w * 4 + 1) + 1 + x * 4, r = raw[i], g = raw[i + 1], bl = raw[i + 2]; if (r > 150 && bl > 150 && g < r * 0.6) n++; }
  return n;
}
const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0.01], [0, -1, 0.01], [0, 0, 1], [0, 0, -1], [1, 1, 1], [-1, 1, 1], [1, -1, 1], [-1, -1, 1], [1, 1, -1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1]];
function check(name, m) {
  const { lo, hi } = m.bounds(), c = lo.map((v, i) => (v + hi[i]) / 2), r = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
  const cams = dirs.map((d) => { const l = Math.hypot(...d); return { eye: c.map((v, i) => v + d[i] / l * r * 3), target: c, ortho: r * 2.1 }; });
  preview(tmp, m, cams, { w: 260, h: 260, ss: 1, cols: 7, shadows: false });
  const n = magenta(tmp);
  console.log((n ? 'BACKFACES ' : 'ok        ') + name.padEnd(26), String(m.triCount).padStart(6), 'tris', n ? n + ' px' : '');
  if (n) fs.copyFileSync(tmp, tmp.replace('_check', '_bad_' + name.replace(/\W+/g, '_')));
  return n;
}
const P = ST._parts, Sh = [0.232, 1.558, -0.005], El = [0.25, 1.26, 0.07], Wr = [0.06, 1.16, 0.23];
let bad = 0;
const only = process.argv[2];
const parts = {
  greatHelm: () => P.greatHelm('trim', 'trim', {}), crownHelm: () => P.greatHelm('trim', 'trim', { crown: true }), bascinet: () => P.bascinet('trim', 'trim', {}),
  sword: () => P.sword('trim', 'trim'), handL: () => P.gauntletHand('trim', 'trim', 1), handR: () => P.gauntletHand('trim', 'trim', -1), leg: () => P.leg('trim', 'trim', 0),
  pauldron: () => P.pauldron('trim', 'trim', Sh, El), cuirass: () => P.cuirass('trim', 'trim'), fauld: () => P.fauld('trim', 'trim'), tassets: () => P.tassets('trim', 'trim'),
  skirt: () => P.skirt('trim', RNG(5)), aventail: () => P.aventail('trim'), cloak: () => P.cloak('trim', RNG(5)), arm: () => P.arm('trim', 'trim', 1, Sh, El, Wr),
  shieldRelief: () => ST.shieldRelief({}), knight: () => ST.knight({}), 'knight-shield-crown': () => ST.knight({ pose: 'shield', helm: 'crown' }), 'knight-bascinet-lite': () => ST.knight({ helm: 'bascinet', lite: true }),
  effigy: () => ST.effigy({}), mourner: () => ST.mourner && ST.mourner({}), 'mourner-bell': () => ST.mourner && ST.mourner({ holds: 'bell', seed: 3 }), gargoyle: () => ST.gargoyle && ST.gargoyle({}),
};
for (const [k, f] of Object.entries(parts)) { if (only && !k.startsWith(only)) continue; const m = f(); if (m) bad += check(k, m); }
fs.rmSync(tmp, { force: true });
console.log(bad ? `\n${bad} back-face pixels in total` : '\nall clean');
