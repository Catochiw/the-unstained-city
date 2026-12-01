// What the drowned admiral is made of that nothing else in the city shares: its sea-eaten plate, the broadcloth of its coat
// and its crimson facings, and the coral that has grown on it.
//   node gen/tex/admiral.js [admplate] [admwool] [admfacing] [admcoral]      (no names = all four)
// Writes public/assets/tex/<name>_a/_n/_orm.png and merges its own entries into the manifest in one step (read – add – write to a
// temporary file – rename), so that other generators running at the same time lose nothing.
//
// All four are tiles (the actor's parts are box-mapped). The plate is a metre of steel that lay a long time under the sea:
// rust come up through it in blooms and pitted it, a crust of salt dried white on it, and only the bare steel between is grey.
// The wool is the fleet's blue-black broadcloth, fulled thick, black with water — and as it dried the salt came out of it in
// tide-lines; the facings are the same cloth in the admiralty's crimson, darkened. The coral is red, porous, its polyps' cups
// in it like pores, paler where it is worn.
import fs from 'node:fs';
import path from 'node:path';
import { F, clamp, mix, smooth, hex, ihash, fbmField, worleyField, blur } from './img.js';
import { finish, TEX } from './finish.js';

/** A tile from a per-pixel function fn(i, x, y, o) that fills o.c (linear rgb), o.r (roughness), o.m (metalness), o.h (height, m). */
function set(name, W, H, tile, fn, o = {}) {
  const alb = new Float32Array(W * H * 3), rough = new F(W, H), metal = new F(W, H), Hh = new F(W, H), out = { c: [0, 0, 0], r: 0.5, m: 0, h: 0 };
  for (let i = 0; i < W * H; i++) { fn(i, i % W, (i / W) | 0, out); alb[i * 3] = out.c[0]; alb[i * 3 + 1] = out.c[1]; alb[i * 3 + 2] = out.c[2]; rough.d[i] = out.r; metal.d[i] = out.m; Hh.d[i] = out.h; }
  return finish(name, { w: W, h: H, tile, alb, height: Hh, rough, metal }, { nScale: o.nScale ?? 1, ao: o.ao ?? { r1: 0.002, d1: 0.001, r2: 0.008, d2: 0.002, k1: 0.3, k2: 0.2 }, lit: { tiles: 2, persp: false } });
}

/** The plate: 0.5 m. Grey steel left between blooms of rust that have eaten pits into it, salt dried in a white crust over both. */
export function admplate() {
  const W = 512, H = 512, s = 5100, STEEL = hex('#5b5d60'), TARN = hex('#2c3034'), RUST = hex('#6a3a1d'), RUSTD = hex('#33200f'), RUSTL = hex('#8a5328'), SALT = hex('#b9b5aa'), SEA = hex('#3d4a44');
  const bloom = fbmField(W, H, 4, { oct: 5, gain: 0.58, seed: s + 1 }), bloomB = fbmField(W, H, 13, { oct: 4, gain: 0.55, seed: s + 2 }), fine = fbmField(W, H, 90, { oct: 3, seed: s + 3 });
  const crust = fbmField(W, H, 6, { oct: 5, gain: 0.62, seed: s + 4 }), grain = fbmField(W, H, 160, { oct: 2, seed: s + 5 }), tarn = fbmField(W, H, 3, { oct: 4, gain: 0.55, seed: s + 6 });
  const pits = worleyField(W, H, 46, 46, s + 7, 1, { f2: true }), pitsB = worleyField(W, H, 120, 120, s + 8);
  const scale = blur(F.gen(W, H, (x, y) => { const q = y * W + x; return smooth(0.18, 0.5, pits.f2.d[q] - pits.f1.d[q]); }), 1.2);          // rust lifts in scales along the cell borders
  return set('admplate', W, H, [0.5, 0.5], (i, x, y, o) => {
    const r0 = bloom.d[i] * 0.8 + bloomB.d[i] * 0.35 + fine.d[i] * 0.12, rust = smooth(-0.08, 0.32, r0), deep = smooth(0.25, 0.6, r0);
    const sz = 0.35 + 0.65 * pits.id.d[i], pit = (pits.id.d[i] > 0.62 ? smooth(0.3 * sz, 0.05 * sz, pits.f1.d[i] + 0.08 * fine.d[i]) * smooth(0.0, 0.4, r0 + 0.15) : 0) + (pitsB.id.d[i] > 0.78 ? smooth(0.26, 0.04, pitsB.f1.d[i]) * rust * 0.5 : 0);
    const salt = smooth(0.3, 0.56, crust.d[i] + grain.d[i] * 0.16 - rust * 0.08) * 0.8, sea = smooth(0.1, 0.6, tarn.d[i]) * (1 - rust) * 0.5;
    const k = 1 + 0.08 * fine.d[i] + 0.05 * grain.d[i];
    for (let c = 0; c < 3; c++) {
      let v = mix(STEEL[c], TARN[c], smooth(-0.4, 0.6, tarn.d[i]) * 0.65) * k;
      v = mix(v, SEA[c], sea * 0.5);
      v = mix(v, mix(RUST[c], RUSTL[c], smooth(0.2, 0.7, fine.d[i] + bloomB.d[i] * 0.3)) * (0.85 + 0.25 * scale.d[i]), rust);
      v = mix(v, RUSTD[c], deep * 0.6 + pit * 0.8);
      o.c[c] = mix(v, SALT[c] * (0.85 + 0.2 * grain.d[i]), salt);
    }
    o.m = clamp((1 - rust * 0.92) * (1 - salt) * (1 - pit * 0.5)); o.r = clamp(mix(mix(0.46 + 0.08 * tarn.d[i], 0.86, rust), 0.96, salt) + 0.04 * fine.d[i], 0.3, 1);
    o.h = rust * (0.00022 + 0.00018 * scale.d[i]) + deep * 0.0001 - pit * 0.00045 + salt * (0.00012 + 0.0001 * grain.d[i]) + fine.d[i] * 0.00003;
  }, { nScale: 1.25 });
}

/** Broadcloth, fulled thick and drowned: one colour, wet dark in clouds, the salt dried out of it in tide-lines and haze. 0.6 m. */
function wool(name, base, deepC, saltC, seed) {
  const W = 512, H = 512, s = seed * 100, BASE = hex(base), DEEP = hex(deepC), SALT = hex(saltC), WEED = hex('#2f3220');
  const nLow = fbmField(W, H, 3, { oct: 4, gain: 0.55, seed: s + 1 }), nMid = fbmField(W, H, 18, { oct: 3, seed: s + 2 }), felt = fbmField(W, H, 140, { oct: 3, gain: 0.6, seed: s + 3 });
  const tide = fbmField(W, H, 2, { oct: 3, gain: 0.5, seed: s + 4 }), tideB = fbmField(W, H, 7, { oct: 2, seed: s + 5 }), haze = fbmField(W, H, 5, { oct: 4, gain: 0.6, seed: s + 6 }), stain = fbmField(W, H, 4, { oct: 4, gain: 0.6, seed: s + 7 });
  return set(name, W, H, [0.6, 0.6], (i, x, y, o) => {
    const wet = smooth(-0.2, 0.5, nLow.d[i] * 0.8 + nMid.d[i] * 0.3), twill = Math.sin((x + y) * Math.PI * 0.5) * 0.5 + 0.5;
    // tide-lines: the edges of the patches where the cloth dried, a thin pale rim each, a fainter one inside it
    const t = tide.d[i] * 1.6 + tideB.d[i] * 0.35, brk = smooth(-0.15, 0.35, stain.d[i] * 0.8 + nMid.d[i] * 0.6), line = Math.max(smooth(0.045, 0.0, Math.abs(t - 0.12)) * (0.35 + 0.65 * brk), smooth(0.03, 0.0, Math.abs(t + 0.4)) * 0.4 * brk);
    const salt = clamp(line * (0.5 + 0.5 * felt.d[i]) * 0.75 + smooth(0.45, 0.85, haze.d[i]) * 0.22 * (0.7 + 0.3 * felt.d[i])), weed = smooth(0.42, 0.7, stain.d[i]) * 0.5;
    const k = 1 + 0.12 * felt.d[i] + 0.05 * nMid.d[i] + 0.04 * (twill - 0.5);
    for (let c = 0; c < 3; c++) { let v = mix(BASE[c], DEEP[c], wet * 0.7) * k; v = mix(v, WEED[c], weed); o.c[c] = mix(v, SALT[c] * (0.8 + 0.3 * felt.d[i]), salt * 0.8); }
    o.m = 0; o.r = clamp(mix(0.9 + 0.05 * felt.d[i], 0.62, wet * 0.6) + salt * 0.06, 0.5, 1);
    o.h = felt.d[i] * 0.00012 + twill * 0.00004 + nMid.d[i] * 0.00006 + salt * 0.00006;
  }, { nScale: 1.1 });
}
export const admwool = () => wool('admwool', '#1c2434', '#0c1018', '#7f8386', 51);
export const admfacing = () => wool('admfacing', '#4a1719', '#220809', '#8a7c78', 52);

/** Red coral: porous, a polyp's cup every few millimetres, paler and chalky where it is worn. 0.16 m. */
export function admcoral() {
  const W = 256, H = 256, s = 5300, RED = hex('#a3322a'), DEEP = hex('#5e1612'), PALE = hex('#d68570'), CHALK = hex('#d9c9bd');
  const cups = worleyField(W, H, 22, 22, s + 1, 0.9, { f2: true }), nLow = fbmField(W, H, 3, { oct: 4, seed: s + 2 }), nMid = fbmField(W, H, 12, { oct: 3, seed: s + 3 }), worn = fbmField(W, H, 5, { oct: 4, gain: 0.6, seed: s + 4 });
  return set('admcoral', W, H, [0.16, 0.16], (i, x, y, o) => {
    const cup = smooth(0.3, 0.12, cups.f1.d[i]), rim = smooth(0.2, 0.32, cups.f1.d[i]) * smooth(0.5, 0.34, cups.f1.d[i]), ridge = smooth(0.06, 0.0, cups.f2.d[i] - cups.f1.d[i]) * 0.5;
    const pale = smooth(0.1, 0.6, worn.d[i]) * 0.6, chalk = smooth(0.45, 0.8, worn.d[i] + nMid.d[i] * 0.3) * 0.5;
    for (let c = 0; c < 3; c++) { let v = mix(RED[c], PALE[c], pale * 0.6 + rim * 0.25) * (1 + 0.1 * nMid.d[i] + 0.06 * nLow.d[i]); v = mix(v, DEEP[c], cup * 0.85); o.c[c] = mix(v, CHALK[c], chalk * (1 - cup)); }
    o.m = 0; o.r = clamp(0.62 + 0.15 * cup + 0.12 * chalk - 0.08 * rim, 0.4, 1);
    o.h = -cup * 0.0006 + rim * 0.0002 + ridge * 0.0002 + nMid.d[i] * 0.00008;
  }, { nScale: 1.3 });
}

const ALL = { admplate, admwool, admfacing, admcoral };
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const want = process.argv.slice(2).filter((a) => !a.startsWith('-')), names = want.length ? want : Object.keys(ALL), mine = {};
  for (const n of names) { if (!ALL[n]) { console.error('unknown texture:', n); process.exit(1); } const t0 = Date.now(); mine[n] = ALL[n](); console.log(`${n.padEnd(12)} ${mine[n].w}×${mine[n].h} mean ${mine[n].mean} rough ${mine[n].roughMean}  ${((Date.now() - t0) / 1000).toFixed(1)}s`); }
  const mf = path.join(TEX, 'manifest.json'), tmp = `${mf}.admiral.${process.pid}.tmp`;
  const all = JSON.parse(fs.readFileSync(mf, 'utf8')); Object.assign(all, mine);
  fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(Object.entries(all).sort()), null, 1)); fs.renameSync(tmp, mf);
  console.log('manifest:', Object.keys(mine).join(', '));
}
