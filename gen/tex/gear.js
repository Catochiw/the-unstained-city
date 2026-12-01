// Surfaces of what a pilgrim holds: seen at arm's length, so they are made at the scale of the hand. One repeat covers
// a hand's breadth or two (the world's metals cover a metre and go blank at this distance).
//   gearsteel   plate that has been in the field: scratched every way, freckled, clouded with tarnish, faintly planished
//   bladesteel  a blade's flat: u ACROSS the blade, v ALONG it — polished lengthwise, stained, with the scratches of use
//   gearbrass   latten trim: warm, dull in clouds, scratched
//   gearleather vegetable-tanned leather: pebbled grain, creased, polished where a hand has worn it
//   shieldwood  a board for a shield: u across the grain, v along it — no joints and no nails (the model makes the planks)
//   gearpaint   distemper on a board: brushed, crazed, flaked off in places down to the ground and the wood (tinted by the material)
import { RNG } from '../lib/math.js';
import { F, clamp, mix, smooth, hex, mod, ihash, fbmField, worleyField, blur } from './img.js';
import { finish } from './finish.js';

function set(name, W, H, tile, fn, o = {}) {
  const alb = new Float32Array(W * H * 3), rough = new F(W, H), metal = new F(W, H), Hh = new F(W, H), out = { c: [0, 0, 0], r: 0.5, m: 1, h: 0 };
  for (let i = 0; i < W * H; i++) { fn(i, i % W, (i / W) | 0, out); alb[i * 3] = out.c[0]; alb[i * 3 + 1] = out.c[1]; alb[i * 3 + 2] = out.c[2]; rough.d[i] = out.r; metal.d[i] = out.m; Hh.d[i] = out.h; }
  return finish(name, { w: W, h: H, tile, alb, height: Hh, rough, metal }, { nScale: o.nScale ?? 1, ao: o.ao ?? false, ...o.fin });
}
/**
 * Scratches: n straight strokes of random direction scattered over a wrapping field, each a pixel or so wide and fading at its ends.
 * Returns a field 0..1 (1 in the stroke). lenPx [lo, hi]; ang: null for any direction, or [centre, spread] in radians.
 */
function scratches(W, H, n, lenPx, seed, ang = null, width = 0.7) {
  const f = new F(W, H), rng = RNG(seed);
  for (let k = 0; k < n; k++) {
    const x0 = rng.range(0, W), y0 = rng.range(0, H), a = ang ? ang[0] + rng.range(-ang[1], ang[1]) : rng.range(0, Math.PI), L = rng.range(lenPx[0], lenPx[1]), dx = Math.cos(a), dy = Math.sin(a), amp = rng.range(0.35, 1), w = width * rng.range(0.7, 1.5);
    for (let s = 0; s <= L; s += 0.5) {
      const cx = x0 + dx * s, cy = y0 + dy * s, e = Math.min(1, s / 4, (L - s) / 4) * amp;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const px = Math.floor(cx) + i, py = Math.floor(cy) + j, d = Math.abs((px + 0.5 - cx) * -dy + (py + 0.5 - cy) * dx), v = e * clamp(1 - d / w), q = mod(py, H) * W + mod(px, W);
        if (v > f.d[q]) f.d[q] = v;
      }
    }
  }
  return f;
}

// ---------------------------------------------------------------- plate
export function gearsteel(size = 512, seed = 301) {
  const W = size, H = size, s = seed * 100, A = [0.56, 0.57, 0.59], TARN = hex('#4a4640'), RUST = hex('#5a3a22');
  const cloud = fbmField(W, H, 3, { oct: 5, gain: 0.6, seed: s + 1 }), cloudB = fbmField(W, H, 11, { oct: 4, gain: 0.55, seed: s + 2 }), nHi = fbmField(W, H, 128, { oct: 2, seed: s + 3 });
  const hazeA = fbmField(W, H, 200, { cy: 5, oct: 1, seed: s + 4 }), hazeB = fbmField(W, H, 5, { cy: 200, oct: 1, seed: s + 5 });          // the last polish, two ways
  const scr = scratches(W, H, 420, [12, 90], s + 6), deep = scratches(W, H, 26, [40, 200], s + 7, null, 1.1);
  const wP = worleyField(W, H, 70, 70, s + 8), wH = worleyField(W, H, 9, 9, s + 9, 1, { offset: true });
  const plan = blur(F.gen(W, H, (x, y) => { const q = y * W + x; return -(1 - Math.min(1, wH.f1.d[q] / 0.75) ** 2); }), 5);                    // planishing: shallow dishes left by the hammer
  return set('gearsteel', W, H, [0.14, 0.14], (i, x, y, o) => {
    const tarn = smooth(-0.25, 0.7, cloud.d[i] * 0.9 + cloudB.d[i] * 0.25), rub = smooth(0.05, 0.6, -cloud.d[i] * 0.7 + cloudB.d[i] * 0.2);
    const pid = wP.id.d[i], pit = pid > 0.955 ? smooth(0.42, 0.1, wP.f1.d[i] + nHi.d[i] * 0.25) * smooth(0.955, 0.99, pid) : 0;
    const sc = Math.max(scr.d[i] * 0.7, deep.d[i]), k = 1 + 0.03 * hazeA.d[i] + 0.03 * hazeB.d[i] + 0.02 * nHi.d[i] + 0.06 * sc * (1 - tarn * 0.5);
    for (let c = 0; c < 3; c++) o.c[c] = mix(mix(A[c] * k, TARN[c], tarn * 0.2), RUST[c] * 0.45, pit * 0.7) * (1 + 0.05 * rub);
    o.m = 1; o.r = clamp(0.32 + 0.1 * tarn - 0.06 * rub + 0.05 * sc + 0.03 * (hazeA.d[i] + hazeB.d[i]) + 0.06 * pit, 0.22, 0.7);
    o.h = plan.d[i] * 0.00004 - sc * 0.000008 - deep.d[i] * 0.000014 - pit * 0.000006 + (hazeA.d[i] + hazeB.d[i]) * 0.000003;
  }, { nScale: 1.2 });
}

// ---------------------------------------------------------------- blade (u across, v along)
export function bladesteel(seed = 302) {
  const W = 256, H = 1024, s = seed * 100, A = [0.62, 0.63, 0.65], STAIN = hex('#3c3d42'), RUST = hex('#57371f');
  const grind = fbmField(W, H, 110, { cy: 3, oct: 2, seed: s + 1 }), grindB = fbmField(W, H, 40, { cy: 2, oct: 1, seed: s + 2 });        // drawn lengthwise on the stone
  const cloud = fbmField(W, H, 2, { cy: 5, oct: 5, gain: 0.6, seed: s + 3 }), cloudB = fbmField(W, H, 6, { cy: 20, oct: 4, gain: 0.55, seed: s + 4 }), nHi = fbmField(W, H, 64, { cy: 256, oct: 2, seed: s + 5 });
  const use = scratches(W, H, 150, [14, 110], s + 6, [0.5, 0.5]), useB = scratches(W, H, 90, [10, 60], s + 7, [2.5, 0.6]), wP = worleyField(W, H, 40, 160, s + 8);
  return set('bladesteel', W, H, [0.07, 0.28], (i, x, y, o) => {
    const stain = smooth(0.12, 0.5, cloud.d[i] * 0.75 + cloudB.d[i] * 0.5), pid = wP.id.d[i], pit = pid > 0.93 ? smooth(0.3, 0.06, wP.f1.d[i]) * smooth(0.93, 0.98, pid) : 0;
    const sc = Math.max(use.d[i], useB.d[i]), k = 1 + 0.045 * grind.d[i] + 0.03 * grindB.d[i] + 0.015 * nHi.d[i] + 0.07 * sc;
    for (let c = 0; c < 3; c++) o.c[c] = mix(mix(A[c] * k, STAIN[c], stain * 0.5), RUST[c] * 0.45, pit * 0.7);
    o.m = 1; o.r = clamp(0.24 + 0.05 * grind.d[i] + 0.16 * stain + 0.05 * sc + 0.06 * pit, 0.16, 0.62);
    o.h = grind.d[i] * 0.000006 + grindB.d[i] * 0.000005 - sc * 0.000007 - pit * 0.000006;
  }, { nScale: 1.2 });
}

// ---------------------------------------------------------------- latten
export function gearbrass(size = 512, seed = 303) {
  const W = size, H = size, s = seed * 100, A = [0.76, 0.56, 0.25], DULL = hex('#7d5c2a'), GRN = hex('#4a4a30');
  const cloud = fbmField(W, H, 4, { oct: 5, gain: 0.6, seed: s + 1 }), cloudB = fbmField(W, H, 14, { oct: 4, gain: 0.55, seed: s + 2 }), nHi = fbmField(W, H, 128, { oct: 2, seed: s + 3 });
  const scr = scratches(W, H, 380, [10, 80], s + 4), wP = worleyField(W, H, 60, 60, s + 5), cast = fbmField(W, H, 40, { oct: 3, seed: s + 6 });
  return set('gearbrass', W, H, [0.12, 0.12], (i, x, y, o) => {
    const dull = smooth(-0.3, 0.7, cloud.d[i] * 0.9 + cloudB.d[i] * 0.25), pid = wP.id.d[i], spot = pid > 0.965 ? smooth(0.3, 0.08, wP.f1.d[i]) : 0;
    const k = 1 + 0.03 * nHi.d[i] + 0.1 * scr.d[i] * (1 - dull * 0.6) + 0.03 * cast.d[i];
    for (let c = 0; c < 3; c++) o.c[c] = mix(mix(A[c] * k, DULL[c], dull * 0.45), GRN[c] * 0.6, spot * 0.6);
    o.m = 1; o.r = clamp(0.3 + 0.16 * dull + 0.05 * scr.d[i] + 0.06 * spot + 0.03 * nHi.d[i], 0.22, 0.7);
    o.h = cast.d[i] * 0.000012 - scr.d[i] * 0.000007 - spot * 0.000006;
  }, { nScale: 1.2 });
}

// ---------------------------------------------------------------- leather
export function gearleather(size = 512, seed = 304) {
  const W = size, H = size, s = seed * 100, A = [0.42, 0.41, 0.4], DK = [0.24, 0.235, 0.23], WORN = [0.6, 0.58, 0.55];   // neutral: the material's colour dyes it
  const wG = worleyField(W, H, 78, 78, s + 1, 0.9, { f2: true }), wB = worleyField(W, H, 24, 24, s + 2, 1, { f2: true });
  const cloud = fbmField(W, H, 3, { oct: 5, gain: 0.6, seed: s + 3 }), nMid = fbmField(W, H, 24, { oct: 3, seed: s + 4 }), nHi = fbmField(W, H, 128, { oct: 2, seed: s + 5 });
  const crease = fbmField(W, H, 5, { oct: 4, gain: 0.55, seed: s + 6, ridged: true }), creaseB = fbmField(W, H, 9, { cy: 3, oct: 3, seed: s + 7, ridged: true });
  const scr = scratches(W, H, 60, [10, 70], s + 8, null, 1.0);
  return set('gearleather', W, H, [0.09, 0.09], (i, x, y, o) => {
    const edge = wG.f2.d[i] - wG.f1.d[i], cell = smooth(0.0, 0.3, edge), big = smooth(0.0, 0.12, wB.f2.d[i] - wB.f1.d[i]);      // pebbles of the grain, and the coarser net they sit in
    const cr = Math.max(smooth(0.82, 0.96, crease.d[i]), smooth(0.86, 0.97, creaseB.d[i]) * 0.7), worn = smooth(0.05, 0.5, cloud.d[i] + nMid.d[i] * 0.25);
    const k = (0.82 + 0.18 * cell) * (0.94 + 0.06 * big) * (1 + 0.05 * nHi.d[i]) * (1 - 0.35 * cr) * (1 - 0.2 * scr.d[i]);
    for (let c = 0; c < 3; c++) o.c[c] = mix(mix(A[c], DK[c], smooth(0.1, 0.5, -cloud.d[i]) * 0.5), WORN[c], worn * 0.35 * cell) * k;
    o.m = 0; o.r = clamp(0.72 - 0.2 * worn * cell + 0.1 * (1 - cell) + 0.1 * cr + 0.04 * nHi.d[i], 0.42, 0.92);
    o.h = cell * 0.00006 + big * 0.00003 - cr * 0.00012 - scr.d[i] * 0.00003 + nMid.d[i] * 0.00002;
  }, { nScale: 1.3, ao: { r1: 0.0005, d1: 0.0002, r2: 0.002, d2: 0.0004, k1: 0.5, k2: 0.3 } });
}

// ---------------------------------------------------------------- shield board (u across the grain, v along it)
export function shieldwood(seed = 305) {
  const W = 512, H = 1024, s = seed * 100, EARLY = hex('#7d6c56'), LATE = hex('#56483a'), GREY = hex('#77736a');
  const wand = fbmField(W, H, 2, { cy: 3, oct: 3, seed: s + 1 }), wob = fbmField(W, H, 6, { cy: 10, oct: 3, seed: s + 2 }), fib = fbmField(W, H, 90, { cy: 6, oct: 2, seed: s + 3 }), fibB = fbmField(W, H, 200, { cy: 20, oct: 1, seed: s + 4 });
  const cloud = fbmField(W, H, 3, { cy: 4, oct: 4, gain: 0.6, seed: s + 5 }), nHi = fbmField(W, H, 128, { cy: 256, oct: 2, seed: s + 6 }), wPore = worleyField(W, H, 90, 60, s + 7), tool = fbmField(W, H, 3, { cy: 26, oct: 2, seed: s + 8 });
  const chk = fbmField(W, H, 40, { cy: 3, oct: 2, seed: s + 9, ridged: true });
  const RINGS = 17;                                                             // growth rings across one repeat (0.3 m): quarter-sawn, so they run nearly straight
  return set('shieldwood', W, H, [0.3, 0.6], (i, x, y, o) => {
    const u = (x + 0.5) / W, t = u * RINGS + wand.d[i] * 0.55 + wob.d[i] * 0.12, fr = t - Math.floor(t);
    const late = smooth(0.55, 0.9, fr) * smooth(1.0, 0.94, fr), pore = wPore.id.d[i] > 0.6 ? smooth(0.3, 0.05, wPore.f1.d[i]) * (1 - late) : 0;            // early wood is open-pored
    const grey = smooth(0.0, 0.5, cloud.d[i]), check = smooth(0.9, 0.985, chk.d[i]) * smooth(0.2, 0.6, cloud.d[i] + 0.3);                                   // weathered patches; a few drying checks along the grain
    const k = (1 + 0.07 * fib.d[i] + 0.04 * fibB.d[i] + 0.03 * nHi.d[i]) * (1 - 0.3 * pore) * (1 - 0.5 * check);
    for (let c = 0; c < 3; c++) o.c[c] = mix(mix(EARLY[c], LATE[c], late * 0.7), GREY[c], grey * 0.3) * k;
    o.m = 0; o.r = clamp(0.78 - 0.08 * late + 0.08 * grey + 0.05 * nHi.d[i], 0.6, 0.95);
    o.h = late * 0.00007 - pore * 0.00005 - check * 0.0003 + fib.d[i] * 0.00003 + tool.d[i] * 0.0001;
  }, { nScale: 1.2, ao: { r1: 0.0012, d1: 0.0004, r2: 0.005, d2: 0.0008, k1: 0.5, k2: 0.3 } });
}

// ---------------------------------------------------------------- paint on a board (tinted by the material's colour)
export function gearpaint(size = 512, seed = 306) {
  const W = size, H = size, s = seed * 100, P = [0.62, 0.61, 0.6], GESSO = [0.52, 0.5, 0.46], WOOD = [0.2, 0.15, 0.1];
  const brush = fbmField(W, H, 4, { cy: 90, oct: 2, seed: s + 1 }), cloud = fbmField(W, H, 3, { oct: 5, gain: 0.6, seed: s + 2 }), cloudB = fbmField(W, H, 12, { oct: 4, gain: 0.6, seed: s + 3 }), nHi = fbmField(W, H, 128, { oct: 2, seed: s + 4 });
  const wC = worleyField(W, H, 44, 44, s + 5, 1, { f2: true }), wF = worleyField(W, H, 9, 9, s + 6, 1, { f2: true }), scr = scratches(W, H, 110, [14, 120], s + 7, null, 1.2), dirt = fbmField(W, H, 5, { oct: 4, gain: 0.6, seed: s + 8 });
  return set('gearpaint', W, H, [0.4, 0.4], (i, x, y, o) => {
    const craze = smooth(0.05, 0.0, wC.f2.d[i] - wC.f1.d[i]), fl = smooth(0.27, 0.34, cloud.d[i] * 0.7 + cloudB.d[i] * 0.5 + nHi.d[i] * 0.04 + craze * 0.05);           // crazing; flakes lost where the board has had weather
    const deep = smooth(0.4, 0.48, cloud.d[i] * 0.7 + cloudB.d[i] * 0.5), cut = Math.max(scr.d[i], 0), grime = smooth(0.0, 0.5, dirt.d[i]);
    const k = (1 + 0.05 * brush.d[i] + 0.03 * nHi.d[i]) * (1 - 0.3 * craze) * (1 - 0.22 * grime);
    for (let c = 0; c < 3; c++) o.c[c] = mix(mix(mix(P[c] * k, GESSO[c], Math.max(fl * 0.8, cut * 0.5)), WOOD[c], deep), WOOD[c], cut * 0.25);
    o.m = 0; o.r = clamp(0.66 + 0.08 * grime + 0.12 * fl + 0.05 * nHi.d[i] - 0.05 * brush.d[i], 0.5, 0.95);
    o.h = brush.d[i] * 0.00005 - craze * 0.00008 - fl * 0.00018 - deep * 0.0002 - cut * 0.0001;
  }, { nScale: 1.2, ao: { r1: 0.001, d1: 0.0003, r2: 0.004, d2: 0.0006, k1: 0.5, k2: 0.3 } });
}
