// Things for the undercroft: bones and skulls, an ossuary wall, fallen masonry, shackles, cell grilles with gates, a hanging
// fire basket. Each returns a Mesh in local coordinates (metres, Y up); see each for its origin and facing.
import { Mesh } from '../lib/mesh.js';
import { T, RX, RY, RZ, X, S, RNG, PI, TAU } from '../lib/math.js';
import * as P from '../kit/props.js';
import { ringAt, lumps, tube } from '../kit/props-util.js';

const BONE = 'statue';

/** A long bone lying along +X from 0 to len: shaft with swollen, knuckled ends. */
function longBone(len, r, rg) {
  const m = new Mesh(), k = r * (1.9 + rg() * 0.4);
  const prof = [[0, 0], [k * 0.7, 0.01 * len], [k, 0.06 * len], [k * 0.85, 0.12 * len], [r * 1.05, 0.2 * len], [r, 0.5 * len], [r * 1.1, 0.8 * len], [k * 0.8, 0.9 * len], [k * 0.95, 0.95 * len], [k * 0.6, 0.995 * len], [0, len]];
  m.lathe(BONE, prof, { seg: 7, tint: 'rand', noCollide: true });
  return new Mesh().add(m, RZ(-PI / 2));
}

/** A skull, about 0.2 m long, resting on y = 0, face toward +Z. */
export function skull(o = {}) {
  const rg = RNG(o.seed ?? 1), m = new Mesh(), s = 0.95 + rg() * 0.12, lite = !!o.lite;
  // the brain-case: an egg, longer than it is wide, flattened at the sides
  const cr = new Mesh().lathe(BONE, lite ? [[0, 0], [0.06, 0.008], [0.083, 0.06], [0.07, 0.125], [0.03, 0.153], [0, 0.158]] : [[0, 0], [0.05, 0.004], [0.075, 0.03], [0.083, 0.07], [0.076, 0.11], [0.055, 0.14], [0.025, 0.155], [0, 0.158]], { seg: lite ? 9 : 14, tint: 'rand', noCollide: true });
  m.add(cr, X(T(0, 0.012, -0.012), S(0.86, 0.95, 1.18)));
  // the face: brow, cheekbones, the upper jaw; dark sockets and nose
  m.add(new Mesh().lathe(BONE, [[0, 0], [0.045, 0.004], [0.05, 0.03], [0.042, 0.052], [0, 0.06]], { seg: 10, noCollide: true }), X(T(0, 0.004, 0.058), S(1.1, 1.0, 0.75)));
  for (const sx of [-1, 1]) {
    m.add(new Mesh().lathe('dark', [[0, -0.014], [0.019, -0.012], [0.022, 0], [0.019, 0.012], [0, 0.014]], { seg: 8, noCollide: true }), X(T(sx * 0.031, 0.07, 0.078), S(1, 0.85, 0.6)));
    m.add(new Mesh().box(BONE, [-0.012, -0.01, -0.03], [0.012, 0.012, 0.012], { noCollide: true }), X(T(sx * 0.058, 0.05, 0.052), RY(sx * 0.5)));
  }
  m.quad('dark', [-0.01, 0.042, 0.095], [0.01, 0.042, 0.095], [0.006, 0.062, 0.093], [-0.006, 0.062, 0.093], { noCollide: true });
  if (!lite) for (let i = -3; i <= 3; i++) m.box(BONE, [i * 0.0095 - 0.0042, 0.006, 0.076 - Math.abs(i) * 0.004], [i * 0.0095 + 0.0042, 0.024, 0.086 - Math.abs(i) * 0.004], { noCollide: true });
  return new Mesh().add(m, S(s));
}

/** Bones dropped on the floor round the origin; o.n long bones, o.skull, o.spread (radius). */
export function bones(o = {}) {
  const rg = RNG((o.seed ?? 1) * 13 + 5), m = new Mesh(), sp = o.spread ?? 0.55;
  for (let i = 0; i < (o.n ?? 5); i++) {
    const len = 0.26 + rg() * 0.2, r = 0.012 + rg() * 0.008, a = rg() * TAU, rr = Math.sqrt(rg()) * sp;
    m.add(longBone(len, r, rg), X(T(Math.cos(a) * rr, r * 1.6, Math.sin(a) * rr), RY(rg() * TAU), T(-len / 2, 0, 0)));
  }
  if (o.skull) m.add(skull({ seed: o.seed }), X(T((rg() - 0.5) * sp, 0, (rg() - 0.5) * sp), RY(rg() * TAU), RZ((rg() - 0.5) * 0.4)));
  return m;
}

/**
 * Ossuary: a panel of bones stacked against a wall, ends outward, banded with rows of skulls, in a stone frame.
 * w × h; origin at the bottom centre on the wall plane, the stack standing out toward +Z (≈ 0.3).
 */
export function ossuary(o = {}) {
  const w = o.w ?? 1.8, h = o.h ?? 1.5, rg = RNG((o.seed ?? 1) * 7 + 1), m = new Mesh(), d = 0.3;
  // frame: a sill, two jambs, a lintel
  m.box('trim', [-w / 2 - 0.12, -0.12, 0], [w / 2 + 0.12, 0, d + 0.06], { ch: 0.02 });
  for (const s of [-1, 1]) m.box('trim', [s * (w / 2 + 0.06) - 0.06, 0, 0], [s * (w / 2 + 0.06) + 0.06, h, d + 0.02], { ch: 0.015 });
  m.box('trim', [-w / 2 - 0.12, h, 0], [w / 2 + 0.12, h + 0.14, d + 0.06], { ch: 0.02 });
  m.box('dark', [-w / 2, 0, 0], [w / 2, h, d - 0.12], { skip: 'yYxXz', noCollide: true });     // the dark behind the stack
  const end = new Mesh().lathe(BONE, [[0.026, 0], [0.031, 0.085], [0.02, 0.115], [0, 0.12]], { seg: 5, noCollide: true });
  let y = 0.03;
  for (let row = 0; y < h - 0.07; row++) {
    if (row % 6 === 3) {          // a band of skulls
      for (let x = -w / 2 + 0.09; x < w / 2 - 0.08; x += 0.165) m.add(skull({ seed: Math.round((x + y) * 100) + (o.seed ?? 1), lite: true }), X(T(x + (rg() - 0.5) * 0.02, y - 0.01, d - 0.2), RY((rg() - 0.5) * 0.3)));
      y += 0.17; continue;
    }
    const off = (row % 2) * 0.03;
    for (let x = -w / 2 + 0.04 + off; x < w / 2 - 0.035; x += 0.07) m.add(end, X(T(x, y + 0.03, d - 0.12 + (rg() - 0.5) * 0.05), RX(PI / 2), S(0.9 + rg() * 0.35, 1, 0.9 + rg() * 0.35)));
    y += 0.064;
  }
  return m;
}

/** Fallen masonry: o.n dressed and rough blocks tumbled within o.r of the origin, lying on y = 0. */
export function rubble(o = {}) {
  const rg = RNG((o.seed ?? 1) * 31 + 7), m = new Mesh(), R = o.r ?? 1;
  for (let i = 0; i < (o.n ?? 8); i++) {
    const a = rg() * TAU, rr = Math.sqrt(rg()) * R, sx = 0.14 + rg() * 0.3, sy = 0.1 + rg() * 0.18, sz = 0.12 + rg() * 0.22;
    m.add(new Mesh().box(rg() < 0.7 ? 'rubble' : 'trim', [-sx / 2, -sy / 2, -sz / 2], [sx / 2, sy / 2, sz / 2], { ch: 0.02, tint: 'rand', noCollide: true }), X(T(Math.cos(a) * rr, sy / 2 * (0.8 + rg() * 0.3), Math.sin(a) * rr), RY(rg() * TAU), RZ((rg() - 0.5) * 0.5)));
  }
  return m;
}

/** Shackles on a wall: o.n iron rings on plates with chains to open cuffs. Origin on the wall plane (z = 0), facing +Z. */
export function shackles(o = {}) {
  const m = new Mesh(), n = o.n ?? 2, rg = RNG(o.seed ?? 3);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.62, drop = 0.55 + rg() * 0.35;
    m.box('iron', [x - 0.06, -0.08, 0], [x + 0.06, 0.08, 0.012], { noCollide: true });
    m.add(ringAt('iron', [x, -0.04, 0.05], [1, 0, 0], 0.045, 0.009, { seg: 12, sides: 5 }));
    const a = [x, -0.085, 0.055], b = [x + (rg() - 0.5) * 0.2, -0.085 - drop, 0.09 + rg() * 0.06];
    m.add(P.chain(a, b, { sag: 0.04, link: 0.075, sides: 4, seg: 8 }));
    m.add(ringAt('iron', [b[0], b[1] - 0.05, b[2]], [0.2, 0.1, 1], 0.05, 0.012, { seg: 12, sides: 5 }));
  }
  m.flag(2);
  return m;
}

/**
 * A cell front: an iron grille w × h in the XY plane, bottom centre at the origin, facing +Z, with a gate of width o.gate at
 * its +X end hung on its left edge. o.open (radians) swings the gate toward −Z (into the cell).
 */
export function grilleGate(o = {}) {
  const w = o.w ?? 2.2, h = o.h ?? 2.2, g = o.gate ?? 0.8, m = new Mesh(), bar = 0.028, sp = 0.15;
  m.add(P.grille({ w: w - g, h, bar, sp }), T(-g / 2, 0, 0));
  const gate = new Mesh().add(P.grille({ w: g - 0.02, h: h - 0.04, bar, sp }), T(g / 2, 0.02, 0));
  gate.box('iron', [g - 0.2, 1.0, -0.04], [g - 0.05, 1.18, 0.04], {});                     // lock box
  for (const y of [0.25, h - 0.3]) gate.add(new Mesh().lathe('iron', [[0, -0.07], [0.018, -0.07], [0.018, 0.07], [0, 0.07]], { seg: 8 }), T(0, y, 0));
  const xh = w / 2 - g;
  m.add(gate, X(T(xh, 0, 0), RY(o.open || 0)));
  return m;
}

/** A hanging fire basket of flat iron bands with glowing coals, slung by three chains from a ring and hung on a chain o.chain long. Origin at the bottom of the basket. */
export function cresset(o = {}) {
  const m = new Mesh(), R = 0.27, H = 0.34, nb = 10, rg = RNG(o.seed ?? 5);
  const rad = (y) => R * (0.45 + 0.55 * Math.sqrt(y / H));
  for (let i = 0; i < nb; i++) {
    const a = i / nb * TAU, c = Math.cos(a), s = Math.sin(a), pts = [];
    for (let k = 0; k <= 6; k++) { const y = k / 6 * H; pts.push([c * rad(y), y, s * rad(y)]); }
    tube(m, 'iron', pts, 0.009, { seg: 5, opt: { noCollide: true } });
  }
  for (const y of [0.03, H * 0.55, H]) m.add(ringAt('iron', [0, y, 0], [0, 1, 0], rad(y) + 0.005, 0.012, { seg: 18, sides: 5 }));
  m.add(lumps(new Mesh(), ['ember', 'ember', 'ember', 'dark'], R * 0.82, 0.15, 26, 0.07, o.seed ?? 5, {}), T(0, H * 0.45, 0));
  m.anchor('fire', [0, H + 0.08, 0], { s: 0.48 });
  const top = [0, H + 0.75, 0];
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.3; m.add(P.chain([Math.cos(a) * R, H, Math.sin(a) * R], top, { link: 0.09, sides: 4, seg: 8 })); }
  m.add(ringAt('iron', top, [1, 0, 0], 0.05, 0.011, { seg: 12, sides: 5 }));
  m.add(P.chain([0, top[1] + 0.05, 0], [0, H + 0.75 + (o.chain ?? 2), 0], { link: 0.13, sides: 4, seg: 8 }));
  void rg;
  m.flag(2);
  return m;
}
