// Fire and light: braziers, torch sconce, candles, candle stand, corona chandelier, lantern.
import { Mesh } from '../lib/mesh.js';
import { T, RX, RY, RZ, X, RNG, TAU, PI, add, mul } from '../lib/math.js';
import { spline } from '../lib/paths.js';
import { tube, bar, scroll2, qarc, bead, P, ringAt, nail, rivet, lumps, helix, rectP, alignY } from './props-util.js';
import { chain } from './props-iron.js';

/** Wax candle standing on y = 0. o.h (0.22), o.r (0.019), o.drips, o.seed. Anchor 'candle' at the flame. */
export function candle(o = {}) {
  const h = o.h ?? 0.22, r = o.r ?? 0.019, rg = RNG(o.seed ?? 3), m = new Mesh();
  m.lathe('wax', [[0, 0], [r * 0.97, 0], [r, h * 0.55], [r * 1.03, h - 0.004], [r * 0.9, h], [r * 0.5, h - 0.007], [0, h - 0.009]], { seg: 8, tint: 'rand', noCollide: true });
  for (let i = 0, nd = o.drips ?? 2; i < nd; i++) {
    const a = rg() * TAU, L = h * (0.2 + rg() * 0.35), c = Math.cos(a), s = Math.sin(a);
    tube(m, 'wax', [[c * r * 0.95, h - 0.003, s * r * 0.95], [c * r * 1.13, h - L * 0.5, s * r * 1.13], [c * r * 1.1, h - L, s * r * 1.1]], (t) => r * (0.22 + 0.16 * t), { seg: 4, opt: { tint: 'rand', noCollide: true } });
  }
  tube(m, 'dark', [[0, h - 0.01, 0], [0.0015, h + 0.012, 0.001]], 0.0018, { seg: 4, opt: { noCollide: true } });
  m.anchor('candle', [0, h + 0.022, 0], { s: 0.04 });
  return m;
}

/** Drip pan with a candle; origin under the pan. */
function pricket(mat, o = {}) {
  const m = new Mesh(), R = o.pan ?? 0.058;
  m.lathe(mat, [[0, 0], [R * 0.3, 0], [R * 0.75, 0.007], [R, 0.016], [R * 1.03, 0.026], [R * 0.93, 0.025], [R * 0.7, 0.014], [0.012, 0.011], [0.008, 0.02], [0, 0.02]], { seg: o.seg ?? 10, noCollide: true });
  m.add(candle({ h: o.h ?? 0.2, r: o.r ?? 0.017, seed: o.seed, drips: o.drips }), T(0, 0.011, 0));
  return m;
}

function coals(m, y, r, hgt, seed, logs = 3, fit = null) {
  const rg = RNG(seed);
  m.add(lumps(new Mesh(), ['ember', 'ember', 'ember', 'ember', 'dark'], r, hgt, Math.round(22 + r * 60), 0.05 + r * 0.06, seed, { fit }), T(0, y, 0));
  for (let i = 0; i < logs; i++) { // half-burnt billets leaning into the heap
    const a = rg() * TAU, tilt = 0.25 + rg() * 0.45, L = Math.min(0.42, r * (1.2 + rg() * 0.5)), c = Math.cos(a), s = Math.sin(a), rr = 0.024 + rg() * 0.012;
    const p0 = [c * r * 0.7, y + hgt * 0.35, s * r * 0.7], p1 = [p0[0] - c * L * Math.cos(tilt), p0[1] + L * Math.sin(tilt), p0[2] - s * L * Math.cos(tilt)];
    const mid = [(p0[0] + p1[0]) / 2 + (rg() - 0.5) * 0.03, (p0[1] + p1[1]) / 2 + 0.012, (p0[2] + p1[2]) / 2 + (rg() - 0.5) * 0.03];
    tube(m, 'dark', [p0, mid, p1], (t) => rr * (1.15 - 0.4 * t), { seg: 5, opt: { crease: 25, tint: 'rand', noCollide: true } });
  }
}

function brazierBasket(o) {
  const m = new Mesh(), h = o.h ?? 1.5, yB = h - 0.48, r0 = 0.19, r1 = 0.3, yT = h - 0.07, nb = 10;
  // tripod: three square bars pinched at the waist, feet rolled into scrolls
  let leg = spline([[r0 - 0.012, yB + 0.02], [r0 - 0.035, yB - 0.1], [0.085, yB - 0.3], [0.05, yB - 0.45], [0.075, yB - 0.6], [0.2, 0.24], [0.3, 0.085]], 6);
  const e = leg[leg.length - 1], d = leg[leg.length - 2], a0 = Math.atan2(e[1] - d[1], e[0] - d[0]);
  leg = leg.concat(scroll2({ stem: 0, r0: 0.062, r1: 0.016, turns: 1.2, dir: 1, a0, da: 0.4 }).slice(1).map((q) => [q[0] + e[0], q[1] + e[1]]));
  const ymin = Math.min(...leg.map((q) => q[1])), N = leg.length;
  leg = leg.map((q, i) => [q[0], q[1] - (ymin - 0.011) * Math.min(1, i / (N * 0.5))]);
  for (let k = 0; k < 3; k++) {
    const a = k / 3 * TAU + PI / 2, c = Math.cos(a), s = Math.sin(a);
    bar(m, 'iron', leg.map((q) => [q[0] * c, q[1], q[0] * s]), (t) => 0.022 * (t < 0.8 ? 1 : 1 - 0.55 * (t - 0.8) / 0.2), (t) => 0.022 * (t < 0.8 ? 1 : 1 - 0.3 * (t - 0.8) / 0.2), { plane: [-s, 0, c] });
  }
  m.add(ringAt('iron', [0, yB - 0.45, 0], [0, 1, 0], 0.062, 0.013, { seg: 14, sides: 6 }));
  m.add(ringAt('iron', [0, 0.24, 0], [0, 1, 0], 0.212, 0.007, { seg: 20, sides: 5 }));
  // basket: flared flat bars inside three riveted hoops
  const rad = (y) => r0 + (r1 - r0) * ((y - yB) / (yT - yB)) ** 1.35;
  for (let i = 0; i < nb; i++) {
    const a = (i + 0.5) / nb * TAU, c = Math.cos(a), s = Math.sin(a);
    let bp = spline([[r0 - 0.03, yB - 0.012], [r0, yB + 0.02], [rad(yB + 0.2), yB + 0.2], [rad(yT), yT], [rad(yT) + 0.035, yT + 0.075]], 4);
    const eb = bp[bp.length - 1], db = bp[bp.length - 2];
    bp = bp.concat(scroll2({ stem: 0, r0: 0.022, r1: 0.01, turns: 0.6, dir: -1, a0: Math.atan2(eb[1] - db[1], eb[0] - db[0]), da: 0.6 }).slice(1).map((q) => [q[0] + eb[0], q[1] + eb[1]]));
    bar(m, 'iron', bp.map((q) => [q[0] * c, q[1], q[0] * s]), 0.007, 0.03, { plane: [-s, 0, c], opt: { noCollide: true } });
    for (const yh of [yB + 0.03, (yB + yT) / 2, yT]) nail(m, 'iron', [(rad(yh) + 0.0105) * c, yh, (rad(yh) + 0.0105) * s], [c, 0, s], 0.015, 0.008);
  }
  for (const yh of [yB + 0.03, (yB + yT) / 2, yT]) {
    const R = rad(yh) + 0.0035, sl = (rad(yh + 0.016) - rad(yh - 0.016));
    m.lathe('iron', [[R - sl / 2, yh - 0.016], [R + 0.007 - sl / 2, yh - 0.016], [R + 0.007 + sl / 2, yh + 0.016], [R + sl / 2, yh + 0.016]], { closed: true, seg: 20 });
  }
  m.lathe('iron', [[0, yB - 0.03], [r0, yB - 0.004], [r0, yB + 0.006], [0, yB - 0.02]], { closed: true, seg: 20 });
  coals(m, yB + 0.02, 0.23, 0.2, o.seed ?? 11, 3, (y) => rad(yB + 0.02 + Math.max(0, y)) - 0.012);
  m.anchor('fire', [0, yB + 0.2, 0], { s: 0.55 });
  return m;
}

function brazierBowl(o) {
  const m = new Mesh();
  // turned stone pedestal
  // octagonal stone pedestal: plinth, roll-and-hollow base, shaft, moulded cap
  m.lathe('trim', P([[0, 0], [0.37, 0], [0.37, 0.09], [0.33, 0.115]], bead(0.33, 0.115, 0.165, 0.024), qarc([0.33, 0.165], [0.235, 0.245], false, 4), [[0.235, 0.265], [0.215, 0.285], [0.215, 0.6], [0.23, 0.615]], bead(0.23, 0.615, 0.65, 0.018, 4), qarc([0.23, 0.655], [0.32, 0.745], false, 4), [[0.335, 0.745], [0.335, 0.8], [0.315, 0.82], [0, 0.82]]), { seg: 8, a0: PI / 8, a1: PI / 8 + TAU, crease: 30 });
  // bronze bowl: foot, body, moulded rim, inside
  const outer = spline([[0.115, 0.89], [0.17, 0.925], [0.3, 0.985], [0.43, 1.065], [0.52, 1.155], [0.553, 1.205]], 4);
  const inner = spline([[0.512, 1.2], [0.48, 1.14], [0.4, 1.075], [0.27, 1.015], [0.13, 0.975], [0, 0.965]], 3);
  m.lathe('bronze', P([[0, 0.82], [0.15, 0.82], [0.15, 0.845], [0.135, 0.855]], qarc([0.135, 0.855], [0.115, 0.89], false, 3), outer, bead(0.553, 1.205, 1.245, 0.02, 4), [[0.535, 1.25], [0.52, 1.24]], inner), { closed: true, seg: 28 });
  for (let k = 0; k < 3; k++) { // loose ring handles on staples
    const a = k / 3 * TAU + PI / 6, c = Math.cos(a), s = Math.sin(a), R = 0.565, y = 1.17;
    tube(m, 'bronze', [[R * c - s * 0.03, y, R * s + c * 0.03], [(R + 0.035) * c - s * 0.03, y - 0.004, (R + 0.035) * s + c * 0.03], [(R + 0.035) * c + s * 0.03, y - 0.004, (R + 0.035) * s - c * 0.03], [R * c + s * 0.03, y, R * s - c * 0.03]], 0.009, { seg: 5 });
    m.add(ringAt('bronze', [(R + 0.033) * c, y - 0.072, (R + 0.033) * s], [c, 0.35, s], 0.066, 0.011, { seg: 16, sides: 6 }));
  }
  coals(m, 1.07, 0.41, 0.19, o.seed ?? 12, 4);
  m.anchor('fire', [0, 1.3, 0], { s: 0.8 });
  return m;
}

/**
 * Brazier. o.type 'basket' (wrought-iron fire basket on a scroll-footed tripod, h ≈ 1.5 m, footprint Ø 0.7)
 * or 'bowl' (bronze bowl Ø 1.1 m on a turned stone pedestal, rim at 1.25 m). Origin on the ground at the centre.
 * Anchor 'fire' above the coals.
 */
export function brazier(o = {}) { return o.type === 'bowl' ? brazierBowl(o) : brazierBasket(o); }

/**
 * Wall torch in a wrought-iron bracket. Origin on the wall plane (z = 0) at the centre of the back-plate, facing +Z.
 * Projects 0.34 m; the torch head stands ≈ 0.45 m above the origin. Anchor 'fire' at the head.
 */
export function torchSconce(o = {}) {
  const m = new Mesh();
  m.extrude('iron', [[-0.036, -0.13], [0, -0.185], [0.036, -0.13], [0.036, 0.13], [0, 0.185], [-0.036, 0.13]], [], 0, 0.007, { back: false });
  for (const y of [-0.14, 0.14]) nail(m, 'iron', [0, y, 0.007], [0, 0, 1], 0.022, 0.012);
  // arm: square bar, twisted along the straight run, turned up into the cup
  const arm = spline([[0, 0.03, 0.004], [0, 0.03, 0.07], [0, 0.03, 0.15], [0, 0.035, 0.215], [0, 0.07, 0.262], [0, 0.125, 0.272]], 8);
  bar(m, 'iron', arm, 0.017, 0.017, { n0: [1, 0, 0], twist: (u) => PI * 3 * Math.min(1, Math.max(0, (u - 0.025) / 0.15)) });
  // scrolled stay under the arm
  const st = scroll2({ a0: 0.55, stem: 0.19, bend: 0.5, r0: 0.036, r1: 0.012, turns: 1.1, dir: 1, step: 0.02 });
  bar(m, 'iron', st.map((q) => [0, -0.13 + q[1], 0.006 + q[0]]), 0.007, 0.02, { plane: [1, 0, 0] });
  // cup ring and torch
  const ax = [0, Math.cos(0.3), Math.sin(0.3)], c = [0, 0.15, 0.285], M = alignY(ax, c);
  m.add(new Mesh().lathe('iron', [[0.026, -0.03], [0.031, -0.03], [0.04, 0.03], [0.035, 0.03]], { closed: true, seg: 10 }), M);
  m.add(new Mesh().lathe('oak_pale', [[0, -0.2], [0.015, -0.2], [0.02, -0.05], [0.024, 0.12], [0, 0.12]], { seg: 7, tint: 'rand' }), M);
  // head: pitch-soaked rag wound on the shaft, lashed with a spiral of cord
  const hd = new Mesh().lathe('dark', [[0, 0.075], [0.025, 0.08], [0.037, 0.11], [0.044, 0.165], [0.046, 0.225], [0.041, 0.28], [0.029, 0.318], [0.013, 0.334], [0, 0.337]], { seg: 9, crease: 35 });
  tube(hd, 'rope', helix((t) => 0.038 + 0.0105 * Math.sin(PI * (0.08 + 0.8 * t)), 0.095, 0.285, 3.6, 44), 0.0042, { seg: 4, up: [1, 0, 0], opt: { noCollide: true } });
  m.add(hd, M);
  m.anchor('fire', add(c, mul(ax, 0.37)), { s: 0.3 });
  return m;
}

/**
 * Floor candle stand (pricket candelabrum) on three scrolled feet. o.n lights: 1, 3 or 7; o.h (1.5); o.mat ('iron' | 'bronze').
 * Origin on the floor at the centre. Anchors 'candle'.
 */
export function candleStand(o = {}) {
  const n = o.n ?? 1, h = o.h ?? 1.5, mat = o.mat || 'iron', m = new Mesh(), yb = 0.2, top = n === 1 ? h - 0.235 : h - 0.4;
  const k1 = yb + (top - yb) * 0.3, k2 = yb + (top - yb) * 0.66;
  m.lathe(mat, P([[0, yb - 0.035], [0.046, yb - 0.035], [0.055, yb - 0.02]], qarc([0.055, yb - 0.02], [0.02, yb + 0.03], false, 3), [[0.015, yb + 0.06], [0.014, k1]], bead(0.014, k1, k1 + 0.05, 0.021), [[0.013, k1 + 0.07], [0.013, k2]], bead(0.013, k2, k2 + 0.045, 0.018), [[0.012, top - 0.035]], qarc([0.012, top - 0.035], [0.032, top], false, 3), [[0.032, top + 0.007], [0, top + 0.007]]), { seg: 10 });
  let leg = spline([[0.03, yb - 0.01], [0.1, yb + 0.035], [0.2, yb - 0.065], [0.285, 0.035]], 6);
  const e = leg[leg.length - 1], d = leg[leg.length - 2];
  leg = leg.concat(scroll2({ stem: 0, r0: 0.034, r1: 0.011, turns: 1.05, dir: 1, a0: Math.atan2(e[1] - d[1], e[0] - d[0]), da: 0.5 }).slice(1).map((q) => [q[0] + e[0], q[1] + e[1]]));
  const ymin = Math.min(...leg.map((q) => q[1])); leg = leg.map((q) => [q[0], q[1] - ymin + 0.005]);
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + PI / 2, c = Math.cos(a), s = Math.sin(a); bar(m, mat, leg.map((q) => [q[0] * c, q[1], q[0] * s]), 0.009, (t) => 0.026 - 0.012 * t, { plane: [-s, 0, c] }); }
  if (n === 1) m.add(pricket(mat, { h: 0.22, r: 0.021, pan: 0.07, seed: o.seed }), T(0, top + 0.007, 0));
  else if (n === 3) {
    bar(m, mat, spline([[-0.25, top + 0.075, 0], [-0.235, top + 0.02, 0], [-0.17, top, 0], [0, top + 0.004, 0], [0.17, top, 0], [0.235, top + 0.02, 0], [0.25, top + 0.075, 0]], 5), 0.009, 0.02, { plane: [0, 0, 1] });
    for (const s of [-1, 1]) {
      bar(m, mat, scroll2({ a0: 1.0, stem: 0.11, bend: -0.9, r0: 0.03, r1: 0.01, turns: 1, dir: -1, step: 0.02 }).map((q) => [s * (0.014 + q[0]), top - 0.2 + q[1], 0]), 0.006, 0.016, { plane: [0, 0, 1] });
      m.add(pricket(mat, { seed: (o.seed ?? 1) + s }), T(s * 0.25, top + 0.075, 0));
    }
    m.lathe(mat, [[0.01, top], [0.01, top + 0.13], [0, top + 0.13]], { seg: 6 });
    m.add(pricket(mat, { h: 0.22, seed: o.seed }), T(0, top + 0.13, 0));
  } else {
    const R = 0.25, yr = top + 0.06;
    m.lathe(mat, [[R - 0.004, yr - 0.012], [R + 0.004, yr - 0.012], [R + 0.004, yr + 0.012], [R - 0.004, yr + 0.012]], { closed: true, seg: 24 });
    for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + PI / 6, c = Math.cos(a), s = Math.sin(a); bar(m, mat, spline([[0.012, top - 0.16], [0.09, top - 0.14], [0.17, top - 0.03], [R, yr - 0.01]], 5).map((q) => [q[0] * c, q[1], q[0] * s]), 0.007, 0.018, { plane: [-s, 0, c] }); }
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, c = Math.cos(a), s = Math.sin(a); m.add(pricket(mat, { pan: 0.045, h: 0.17, r: 0.015, seed: (o.seed ?? 1) + k }), T(R * c, yr + 0.012, R * s)); }
    m.lathe(mat, [[0.01, top], [0.01, top + 0.2], [0, top + 0.2]], { seg: 6 });
    m.add(pricket(mat, { h: 0.24, r: 0.02, seed: o.seed }), T(0, top + 0.2, 0));
  }
  return m;
}

/** Flat fleur-de-lis cut from plate, height hh, standing in the XY plane on y = 0, 5 mm thick about z = 0. */
function fleur(mat, hh) {
  const half = [[0.035, 0], [0.085, 0.045], [0.15, 0.03], [0.165, 0.09], [0.11, 0.17], [0.065, 0.2], [0.085, 0.225], [0.085, 0.28], [0.15, 0.3], [0.25, 0.37], [0.305, 0.49], [0.285, 0.6], [0.225, 0.625], [0.235, 0.545], [0.19, 0.46], [0.115, 0.435], [0.1, 0.52], [0.13, 0.66], [0.1, 0.83], [0, 1]];
  const poly = half.concat(half.slice(0, -1).reverse().map((q) => [-q[0], q[1]])).map((q) => [q[0] * hh, q[1] * hh]);
  return new Mesh().extrude(mat, poly, [], -0.0025, 0.0025, { noCollide: true });
}

/**
 * Corona chandelier: a riveted iron ring with fleur-de-lis cresting and candle prickets, hung on chains.
 * o.d ring diameter (3.0), o.n candles (12), o.drop length of the single chain above the gathering ring (1.5),
 * o.chains (4 or 6). Origin at the top suspension point; the ring hangs at y = −(drop + 0.55·d).
 */
export function chandelier(o = {}) {
  const d = o.d ?? 3, R = d / 2, n = o.n ?? 12, drop = o.drop ?? 1.5, nc = o.chains ?? (d > 3.2 ? 6 : 4), rise = d * 0.55, m = new Mesh();
  const seg = Math.max(32, Math.round(d * 16)), bh = 0.14;
  m.lathe('iron', [[R - 0.005, 0], [R + 0.008, 0], [R + 0.008, 0.014], [R + 0.004, 0.017], [R + 0.004, bh - 0.017], [R + 0.008, bh - 0.014], [R + 0.008, bh], [R - 0.005, bh]], { closed: true, seg });
  const fl = fleur('iron', 0.21);
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a), a2 = (i + 0.5) / n * TAU, c2 = Math.cos(a2), s2 = Math.sin(a2);
    // bracket arm, pan and candle
    const arm = spline([[R + 0.004, 0.035], [R + 0.07, 0.02], [R + 0.125, 0.04], [R + 0.14, 0.1]], 4);
    bar(m, 'iron', arm.map((q) => [q[0] * c, q[1], q[0] * s]), 0.008, 0.022, { plane: [-s, 0, c], opt: { noCollide: true } });
    m.add(pricket('iron', { pan: 0.065, h: 0.27, r: 0.021, seed: i * 7 + 1 }), T((R + 0.14) * c, 0.1, (R + 0.14) * s));
    // cresting between the candles, rivets on the band
    m.add(fl, X(T((R + 0.0015) * c2, bh - 0.004, (R + 0.0015) * s2), RY(PI / 2 - a2)));
    for (const off of [-0.25, 0, 0.25]) { const a3 = (i + 0.5 + off) / n * TAU; rivet(m, 'iron', [(R + 0.004) * Math.cos(a3), bh / 2, (R + 0.004) * Math.sin(a3)], [Math.cos(a3), 0, Math.sin(a3)], 0.011, 0.007, 5); }
  }
  // suspension
  const link = o.link ?? 0.17;
  for (let k = 0; k < nc; k++) {
    const a = (k + 0.5) / nc * TAU, c = Math.cos(a), s = Math.sin(a);
    m.add(ringAt('iron', [(R - 0.012) * c, bh + 0.022, (R - 0.012) * s], [-s, 0, c], 0.024, 0.006, { seg: 10, sides: 5 }));
    m.add(chain([(R - 0.012) * c, bh + 0.04, (R - 0.012) * s], [0.03 * c, rise - 0.03, 0.03 * s], { link, wire: 0.0068, width: 0.054, sag: 0.02 * d, seg: 8, sides: 4 }));
  }
  m.add(ringAt('iron', [0, rise, 0], [0, 1, 0], 0.05, 0.012, { seg: 14, sides: 6 }));
  m.add(chain([0, rise + 0.04, 0], [0, rise + drop, 0], { link, wire: 0.008, width: 0.058, seg: 8, sides: 4 }));
  return new Mesh().add(m, T(0, -(rise + drop), 0));
}

/**
 * Hanging six-sided iron lantern with glass panes and a candle inside. Body 0.2 across × 0.34 high plus the cap.
 * Origin at the hanging ring on top (the lantern hangs below, ≈ 0.57 m). o.chain: length of chain added above the origin.
 * Anchor 'lamp' at the candle flame.
 */
export function lantern(o = {}) {
  const R = (o.w ?? 0.2) / 2, bh = o.h ?? 0.34, m = new Mesh(), a0 = PI / 6;
  const hex = (r, y) => Array.from({ length: 6 }, (_, i) => [Math.cos(a0 + i / 6 * TAU) * r, y, Math.sin(a0 + i / 6 * TAU) * r]);
  m.lathe('iron', [[0, 0], [R + 0.01, 0], [R + 0.01, 0.012], [0, 0.012]], { seg: 6, a0, a1: a0 + TAU, crease: 20 });
  m.lathe('iron', [[R - 0.02, bh], [R + 0.01, bh], [R + 0.01, bh + 0.012], [R - 0.02, bh + 0.012]], { closed: true, seg: 6, a0, a1: a0 + TAU, crease: 20 });
  const v = hex(R, 0);
  for (let i = 0; i < 6; i++) {
    const p = v[i], q = v[(i + 1) % 6];
    bar(m, 'iron', [[p[0], 0.012, p[2]], [p[0], bh, p[2]]], 0.011, 0.011, { n0: [p[0], 0, p[2]], caps: false });
    // pane: thin glass between the posts, a lead bar across the middle
    const nx = (p[0] + q[0]) / 2, nz = (p[2] + q[2]) / 2, nl = Math.hypot(nx, nz), ox = nx / nl * 0.002, oz = nz / nl * 0.002;
    const k = 0.93, A = [nx + (p[0] - nx) * k, 0.012, nz + (p[2] - nz) * k], B = [nx + (q[0] - nx) * k, 0.012, nz + (q[2] - nz) * k];
    m.quad('glass', [B[0] + ox, A[1], B[2] + oz], [A[0] + ox, A[1], A[2] + oz], [A[0] + ox, bh, A[2] + oz], [B[0] + ox, bh, B[2] + oz], { noCollide: true });
    m.quad('glass', [A[0] - ox, A[1], A[2] - oz], [B[0] - ox, A[1], B[2] - oz], [B[0] - ox, bh, B[2] - oz], [A[0] - ox, bh, A[2] - oz], { noCollide: true });
    bar(m, 'iron', [[A[0], bh * 0.5, A[2]], [B[0], bh * 0.5, B[2]]], 0.006, 0.008, { up: [0, 1, 0], caps: false });
  }
  // cap with a swept (bell-cast) hexagonal roof, vent knob and ring
  m.loft('iron', [[R + 0.032, bh + 0.008], [R + 0.014, bh + 0.03], [R * 0.56, bh + 0.085], [R * 0.22, bh + 0.135], [0.014, bh + 0.155]].map(([r, y]) => hex(r, y)), { capEnd: true, capStart: true, crease: 30 });
  m.lathe('iron', [[0.012, bh + 0.15], [0.021, bh + 0.163], [0.012, bh + 0.178], [0.006, bh + 0.19], [0, bh + 0.19]], { seg: 6 });
  m.add(ringAt('iron', [0, bh + 0.205, 0], [0, 0, 1], 0.02, 0.005, { seg: 10, sides: 5 }));
  const cd = candle({ h: 0.13, r: 0.016, drips: 1 }); const flame = cd.anchors[0].p; cd.anchors = [];
  m.add(cd, T(0, 0.012, 0));
  m.anchor('lamp', [0, 0.012 + flame[1], 0], { s: 0.12 });
  const top = bh + 0.225, out = new Mesh().add(m, T(0, -top, 0));
  if (o.chain) out.add(chain([0, 0.005, 0], [0, o.chain, 0], { link: 0.05, seg: 8, sides: 4 }));
  return out;
}
