// Yard and working gear: cooperage, crate, sack, cart, hay, well, arms and practice gear, anvil, ladder, scaffold.
import { Mesh } from '../lib/mesh.js';
import { T, RX, RY, RZ, S, X, RNG, TAU, PI, add, sub, mul, norm, cross, lerp, basis } from '../lib/math.js';
import { spline } from '../lib/paths.js';
import { tube, bar, scroll2, qarc, bead, P, ringAt, nail, rivet, peg, grain, wood, beam, mound, helix, rectP, alignY, along } from './props-util.js';

const drg = RNG(4242);
/** Flat disc of boards at height y (facing up or down), boards running along X. */
function discBoards(m, mat, r, y, up, nb = 4) {
  for (let i = 0; i < nb; i++) {
    const z0 = -r + 2 * r * i / nb + 0.001, z1 = -r + 2 * r * (i + 1) / nb - 0.001, zm = (z0 + z1) / 2, hx = (z) => Math.sqrt(Math.max(0, r * r - z * z));
    const poly = [[-hx(z0), z0], [-hx(zm), zm], [-hx(z1), z1], [hx(z1), z1], [hx(zm), zm], [hx(z0), z0]].filter((q, k, a) => k === 0 || Math.hypot(q[0] - a[k - 1][0], q[1] - a[k - 1][1]) > 1e-4);
    const c = [0, y, zm], tint = Math.floor(drg() * 256), group = ++m.gseq;
    for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length], A = [a[0], y, a[1]], B = [b[0], y, b[1]]; if (up) m.tri(mat, c, A, B, { tint, group }); else m.tri(mat, c, B, A, { tint, group }); }
  }
}

/**
 * Coopered barrel: flat-backed staves with a true bilge, chamfered chimes, recessed heads, six hoops, a bung.
 * o.h (0.95), o.r bilge radius (0.36), o.hoops 'iron' | 'withy', o.lie (true = on its side with two chocks). Origin on the floor at the centre.
 */
export function barrel(o = {}) {
  const h = o.h ?? 0.95, rb = o.r ?? 0.36, rh = rb * 0.8, ns = o.staves ?? 18, m = new Mesh(), tk = 0.026, cz = 0.04;
  const ro = (y) => rh + (rb - rh) * (1 - (2 * y / h - 1) ** 2);
  const prof = [[rh - tk, cz], [rh - tk, 0.006], [rh - tk + 0.008, 0]];
  for (let i = 0; i <= 8; i++) prof.push([ro(h * i / 8), h * i / 8]);
  prof.push([rh - tk + 0.008, h], [rh - tk, h - 0.006], [rh - tk, h - cz]);
  for (let i = 0; i < ns; i++) m.lathe('oak', prof, { seg: 1, a0: i / ns * TAU, a1: (i + 1) / ns * TAU, tint: 'rand', crease: 25 });
  const k = Math.cos(PI / ns);
  discBoards(m, 'oak', (rh - tk) * k + 0.004, h - cz, true, 4); discBoards(m, 'oak', (rh - tk) * k + 0.004, cz, false, 4);
  for (const f of (o.hoops === 'withy' ? [0.06, 0.2, 0.8, 0.94] : [0.045, 0.15, 0.32, 0.68, 0.85, 0.955])) {
    const y0 = h * f - 0.019, y1 = h * f + 0.019;
    if (o.hoops === 'withy') for (const dy of [-0.013, 0.013]) { const yy = h * f + dy, r0 = ro(yy); m.lathe('oak_pale', [[r0, yy - 0.012], [r0 + 0.009, yy - 0.008], [r0 + 0.012, yy], [r0 + 0.009, yy + 0.008], [r0, yy + 0.012]], { seg: ns, tint: 'rand', crease: 60 }); }
    else m.lathe('iron', [[ro(y0) + 0.0005, y0], [ro(y0) + 0.005, y0], [ro(y1) + 0.005, y1], [ro(y1) + 0.0005, y1]], { seg: ns, tint: 'rand', crease: 25 });
  }
  const ab = PI / ns; peg(m, 'oak_pale', [ro(h / 2) * k * Math.cos(ab), h / 2, ro(h / 2) * k * Math.sin(ab)], [Math.cos(ab), 0, Math.sin(ab)], 0.024, 0.014);
  if (!o.lie) return m;
  const out = new Mesh().add(m, X(T(0, rb, 0), RX(PI / 2), T(0, -h / 2, 0)));
  for (const s of [-1, 1]) out.add(grain(new Mesh().extrude('oak_pale', [[0, 0], [0.16, 0], [0, 0.08]], [], -0.05, 0.05, { tint: 'rand' }), [1, 0, 0]), X(T(s * (rb * 0.72), 0, 0), s > 0 ? RY(0) : RY(PI)));
  return out;
}

/** Boarded crate with corner battens and a braced side. o.w (0.7), o.d (0.5), o.h (0.5). Origin on the floor at the centre. */
export function crate(o = {}) {
  const w = o.w ?? 0.7, d = o.d ?? 0.5, h = o.h ?? 0.5, m = new Mesh(), hw = w / 2, hd = d / 2, t = 0.018, nb = 3, bh = h / nb;
  for (let i = 0; i < nb; i++) {
    const y0 = i * bh + 0.003, y1 = (i + 1) * bh - 0.003;
    for (const sz of [-1, 1]) m.add(wood('oak_pale', [-hw, y0, sz * hd - (sz > 0 ? t : 0)], [hw, y1, sz * hd + (sz > 0 ? 0 : t)], 'x', { ch: 0.003 }));
    for (const sx of [-1, 1]) m.add(wood('oak_pale', [sx * hw - (sx > 0 ? t : 0), y0, -hd + t], [sx * hw + (sx > 0 ? 0 : t), y1, hd - t], 'z', { ch: 0.003 }));
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // corner battens on the long faces
    m.add(wood('oak_pale', [sx * hw - (sx > 0 ? 0.06 : 0), 0, sz * hd], [sx * hw + (sx > 0 ? 0 : 0.06), h, sz * (hd + 0.016)], 'y', { ch: 0.003 }));
    for (let i = 0; i < nb; i++) nail(m, 'iron', [sx * (hw - 0.03), (i + 0.5) * bh, sz * (hd + 0.016)], [0, 0, sz], 0.012, 0.005);
  }
  for (const sz of [-1, 1]) beam(m, 'oak_pale', [-hw + 0.075, 0.03, sz * (hd + 0.008)], [hw - 0.075, h - 0.03, sz * (hd + 0.008)], 0.016, 0.055, { n0: [0, 0, 1], ch: 0.002 });
  const nl = 4, lw = d / nl;
  for (let i = 0; i < nl; i++) m.add(wood('oak_pale', [-hw - 0.01, h, -hd + i * lw + 0.003], [hw + 0.01, h + t, -hd + (i + 1) * lw - 0.003], 'x', { ch: 0.003 }));
  for (const sx of [-1, 1]) m.add(wood('oak_pale', [sx * (hw - 0.09) - 0.03, h + t, -hd], [sx * (hw - 0.09) + 0.03, h + t + 0.016, hd], 'z', { ch: 0.003 }));
  return m;
}

/** Tied grain sack. o.h (0.62), o.r (0.23), o.lie (lying on its side), o.seed. Origin on the floor. */
export function sack(o = {}) {
  const h = o.h ?? 0.62, r = o.r ?? 0.23, rg = RNG(o.seed ?? 51), m = new Mesh(), k = h / 0.62, q = r / 0.23, seg = 10;
  const lv = [[0.15, 0], [0.215, 0.035], [0.235, 0.15], [0.225, 0.3], [0.175, 0.42], [0.075, 0.5], [0.06, 0.53], [0.1, 0.585], [0.085, 0.6]];
  const rings = lv.map(([rr, y], j) => Array.from({ length: seg }, (_, i) => { const a = i / seg * TAU, n = j > 0 && j < 5 ? 1 + (rg() - 0.5) * 0.16 : 1 + (rg() - 0.5) * 0.3 * (j > 6 ? 1 : 0); return [Math.cos(a) * rr * q * n, y * k, Math.sin(a) * rr * q * n * 0.86]; }));
  m.loft('rope', rings, { capStart: true, capEnd: true, crease: 55, uv: 'box', tint: 'rand' });
  m.add(ringAt('rope', [0, 0.515 * k, 0], [0, 1, 0], 0.068 * q, 0.009, { seg: 10, sides: 4, opt: { tint: 30 } }));
  if (!o.lie) return m;
  return new Mesh().add(m, X(T(0, r * 0.8, 0), RZ(PI / 2 - 0.08), S(1, 1, 0.92), T(0, -h * 0.45, 0)));
}

/** Coopered bucket with two hoops and an iron bail. o.h (0.3), o.r top radius (0.165). Origin on the floor. */
export function bucket(o = {}) {
  const h = o.h ?? 0.3, rt = o.r ?? 0.165, rb = rt * 0.8, ns = 12, m = new Mesh(), tk = 0.013;
  for (let i = 0; i < ns; i++) m.lathe('oak_pale', [[rb - tk, 0.03], [rb - tk, 0], [rb, 0], [rt, h], [rt - tk, h], [rb - tk + (rt - rb) * 0.1, 0.03]], { seg: 1, a0: i / ns * TAU, a1: (i + 1) / ns * TAU, tint: 'rand', crease: 25 });
  const k = Math.cos(PI / ns);
  discBoards(m, 'oak_pale', (rb - tk) * k + 0.01, 0.03, true, 3); discBoards(m, 'oak_pale', (rb - tk) * k + 0.004, 0.012, false, 3);
  for (const f of [0.18, 0.8]) { const y0 = h * f - 0.012, y1 = h * f + 0.012, R = (y) => rb + (rt - rb) * y / h; m.lathe('iron', [[R(y0) + 0.0005, y0], [R(y0) + 0.004, y0], [R(y1) + 0.004, y1], [R(y1) + 0.0005, y1]], { closed: true, seg: ns, crease: 25 }); }
  const pts = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * PI; pts.push([Math.cos(a) * (rt + 0.006), h - 0.02 + Math.sin(a) * (rt + 0.02) * Math.cos(o.bail ?? 1.15), Math.sin(a) * (rt + 0.02) * Math.sin(o.bail ?? 1.15)]); }
  tube(m, 'iron', pts, 0.006, { seg: 5, opt: { noCollide: true } });
  for (const s of [-1, 1]) m.box('iron', [s * (rt - 0.004), h - 0.06, -0.014], [s * (rt + 0.01), h + 0.012, 0.014], { tint: 'rand' });
  return m;
}

// ───────────────────────────────────────── cart and hay

function wheel(R = 0.65) {
  // Built with the axle along Y, then turned so the axle lies along X.
  const m = new Mesh(), rin = R - 0.085, nsp = 12;
  m.lathe('oak', [[0, -0.17], [0.07, -0.17], [0.085, -0.15], [0.125, -0.06], [0.132, 0], [0.125, 0.06], [0.085, 0.15], [0.07, 0.17], [0, 0.17]], { seg: 12, tint: 'rand' });
  for (const y of [-0.125, 0.125]) m.lathe('iron', [[0.097, y - 0.016], [0.103, y - 0.016], [0.103, y + 0.016], [0.097, y + 0.016]], { closed: true, seg: 12 });
  for (let i = 0; i < nsp; i++) { const a = i / nsp * TAU, c = Math.cos(a), s = Math.sin(a); bar(m, 'oak_pale', [[c * 0.115, 0.012, s * 0.115], [c * (rin + 0.01), -0.012, s * (rin + 0.01)]], (t) => 0.048 - 0.008 * t, (t) => 0.062 - 0.016 * t, { n0: [0, 1, 0], caps: false, opt: { tint: 'rand' } }); }
  for (let i = 0; i < 6; i++) m.lathe('oak', [[rin, -0.036], [R - 0.008, -0.036], [R - 0.008, 0.036], [rin, 0.036]], { closed: true, seg: 5, a0: (i - 0.5) / 6 * TAU, a1: (i + 0.5) / 6 * TAU, tint: 'rand', crease: 30 });
  for (let i = 0; i < 6; i++) { // iron strakes nailed across the felloe joints
    const a0 = i / 6 * TAU, a1 = (i + 1) / 6 * TAU;
    m.lathe('iron', [[R - 0.008, -0.04], [R, -0.04], [R, 0.04], [R - 0.008, 0.04]], { closed: true, seg: 5, a0, a1, tint: 'rand', crease: 30 });
    for (const a of [a0 + 0.07, a1 - 0.07]) for (const y of [-0.018, 0.018]) nail(m, 'iron', [Math.cos(a) * R, y, Math.sin(a) * R], [Math.cos(a), 0, Math.sin(a)], 0.022, 0.012);
  }
  return new Mesh().add(m, RZ(PI / 2));
}

/** Loose heap of hay. o.r (1.0), o.h (0.65), o.seed. Origin on the floor. */
export function hayHeap(o = {}) {
  const r = o.r ?? 1, h = o.h ?? 0.65, m = new Mesh(), rg = RNG(o.seed ?? 61);
  mound(m, 'hay', r, r * (0.8 + rg() * 0.3), h, { seed: o.seed ?? 61, rough: 0.22, seg: 14, rings: 5, crease: 50, pow: 0.85 });
  for (let i = 0; i < 9; i++) { // stray wisps round the skirt
    const a = rg() * TAU, rr = r * (0.75 + rg() * 0.35), p = [Math.cos(a) * rr, h * 0.12 * rg(), Math.sin(a) * rr], L = 0.25 + rg() * 0.25;
    m.tri('hay', p, [p[0] + Math.cos(a + 0.5) * L, 0.004, p[2] + Math.sin(a + 0.5) * L], [p[0] + Math.cos(a - 0.5) * L, 0.004, p[2] + Math.sin(a - 0.5) * L], { tint: 'rand', noCollide: true });
  }
  return m;
}
/** A truss of hay bound with two straw ropes (the nearest honest thing to a bale). 0.9 × 0.45 × 0.4. Origin on the floor, long axis X. */
export function hayBale(o = {}) {
  const L = o.len ?? 0.9, w = o.w ?? 0.45, h = o.h ?? 0.4, rg = RNG(o.seed ?? 62), m = new Mesh(), n = 7, seg = 12;
  const rings = []; for (let j = 0; j <= n; j++) { const x = -L / 2 + L * j / n, e = j === 0 || j === n ? 0.82 : 1; rings.push(Array.from({ length: seg }, (_, i) => { const a = i / seg * TAU, sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.7, k = e * (1 + (rg() - 0.5) * 0.12); return [x + (rg() - 0.5) * 0.02, h / 2 + Math.sin(a) * h / 2 * sq * k * 0.86, Math.cos(a) * w / 2 * sq * k * 0.86]; })); }
  m.loft('hay', rings, { capStart: true, capEnd: true, crease: 45, uv: 'box', tint: 'rand' });
  for (const x of [-L * 0.24, L * 0.24]) m.add(new Mesh().loft('rope', [-0.012, 0.012].map((dx) => Array.from({ length: seg }, (_, i) => { const a = i / seg * TAU, sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.7; return [x + dx, h / 2 + Math.sin(a) * h / 2 * sq * 0.9, Math.cos(a) * w / 2 * sq * 0.9]; })), { uv: 'box' }));
  return new Mesh().add(m, T(0, -m.bounds().lo[1], 0));
}
/** Standing bound sheaf of straw. o.h (1.1). Origin on the floor. */
export function sheaf(o = {}) {
  const h = o.h ?? 1.1, rg = RNG(o.seed ?? 63), m = new Mesh(), seg = 9;
  const lv = [[0.21, 0], [0.16, 0.25], [0.085, 0.56], [0.1, 0.66], [0.17, 0.9], [0.2, 1], [0.05, 1.03]];
  m.loft('hay', lv.map(([r, y], j) => Array.from({ length: seg }, (_, i) => { const a = i / seg * TAU, k = 1 + (rg() - 0.5) * (j > 3 ? 0.35 : 0.14); return [Math.cos(a) * r * k, y * h + (j > 3 ? (rg() - 0.5) * 0.05 : 0), Math.sin(a) * r * k]; })), { capStart: true, capEnd: true, crease: 20, uv: 'box', tint: 'rand' });
  m.add(ringAt('rope', [0, 0.57 * h, 0], [0, 1, 0], 0.092, 0.011, { seg: 9, sides: 4 }));
  return m;
}

/**
 * Two-wheeled hay cart standing with its shafts on the ground. Spoked wheels (Ø 1.3 m) with felloes and iron strakes,
 * pegged bed frame, slatted outward-leaning sides. o.hay 0..1 load (0.6). ≈ 1.75 wide × 4.9 long × 1.6 high.
 * Origin on the ground under the middle of the axle; shafts point to +Z.
 */
export function cart(o = {}) {
  const R = 0.65, m = new Mesh(), body = new Mesh(), xw = 0.8, yb = R + 0.13, zr = -1.3, zf = 1.2, zs = 3.4, hx = 0.5;
  const W = wheel(R); m.add(W, T(xw, R, 0)).add(W, X(T(-xw, R, 0), RX(0.4)));
  m.add(wood('oak', [-xw - 0.16, R - 0.055, -0.055], [xw + 0.16, R + 0.055, 0.055], 'x', { ch: 0.012 }));
  for (const s of [-1, 1]) { m.add(new Mesh().lathe('iron', [[0, 0], [0.03, 0], [0.03, 0.03], [0, 0.03]], { seg: 6 }), X(T(s * (xw + 0.185), R, 0), RZ(-s * PI / 2))); m.box('iron', [s * (xw + 0.2) - 0.006, R - 0.05, -0.006], [s * (xw + 0.2) + 0.006, R + 0.07, 0.006]); }
  // body (built level, tilted afterwards about the axle)
  for (const s of [-1, 1]) {
    bar(body, 'oak', [[s * hx, yb, zr], [s * hx, yb, zf], [s * 0.36, yb - 0.02, zs]], 0.07, 0.09, { up: [0, 1, 0], ch: 0.01, opt: { tint: 'rand' } });
    body.add(wood('oak', [s * hx - 0.045, R + 0.055, -0.07], [s * hx + 0.045, yb - 0.045, 0.07], 'y'));
    // standards leaning outward, top and middle rails
    const lean = 0.27, hs = 0.52, n = 7;
    for (let i = 0; i < n; i++) { const z = zr + 0.06 + (zf - zr - 0.12) * i / (n - 1); beam(body, 'oak_pale', [s * (hx + 0.0), yb + 0.03, z], [s * (hx + lean * hs), yb + 0.045 + hs, z], 0.034, 0.034, { ch: 0.004 }); }
    for (const f of [0.52, 1]) beam(body, 'oak_pale', [s * (hx + lean * hs * f + 0.03), yb + 0.045 + hs * f, zr - 0.05], [s * (hx + lean * hs * f + 0.03), yb + 0.045 + hs * f, zf + 0.05], 0.04, 0.05, { ch: 0.006 });
  }
  for (const z of [zr + 0.04, -0.62, 0.02, 0.62, zf - 0.04]) { body.add(wood('oak', [-hx - 0.06, yb - 0.035, z - 0.035], [hx + 0.06, yb + 0.035, z + 0.035], 'x')); for (const s of [-1, 1]) peg(body, 'oak_pale', [s * hx, yb + 0.045, z], [0, 1, 0], 0.01, 0.005); }
  for (let i = 0; i < 5; i++) { const x0 = -hx + 0.035 + (2 * hx - 0.07) * i / 5; body.add(wood('oak_pale', [x0 + 0.003, yb + 0.035, zr], [x0 + (2 * hx - 0.07) / 5 - 0.003, yb + 0.062, zf], 'z', { ch: 0.004 })); }
  for (const z of [zr + 0.02, zf - 0.02]) for (const f of [0.5, 1]) beam(body, 'oak_pale', [-hx - 0.27 * 0.52 * f, yb + 0.045 + 0.52 * f - 0.05, z], [hx + 0.27 * 0.52 * f, yb + 0.045 + 0.52 * f - 0.05, z], 0.035, 0.045, { ch: 0.005 });
  const hay = o.hay ?? 0.45;
  if (hay > 0) {
    const rg = RNG(o.seed ?? 71);
    body.add(mound(new Mesh(), 'hay', hx + 0.1, (zf - zr) / 2 + 0.02, 0.3 + 0.7 * hay, { seed: o.seed ?? 71, rough: 0.1, seg: 18, rings: 6, crease: 75, pow: 0.75, sq: 0.6, cap: true }), T(0, yb + 0.06, (zr + zf) / 2));
  }
  const tilt = Math.asin((yb - 0.045 - R - 0.02 + R - 0.035) / zs);
  m.add(body, X(T(0, R, 0), RX(tilt), T(0, -R, 0)));
  return m;
}

// ───────────────────────────────────────── well

/**
 * Round stone well with a moulded coping on a ring of flags, and an overthrow with rope and bucket.
 * o.frame 'iron' (wrought-iron arch with scrolls and a pulley, default) | 'oak' (posts, beam and windlass) | 'none'.
 * Outer Ø 1.9 m (flag ring Ø 2.5), coping at 0.97 m, overthrow to ≈ 2.9 m. Origin on the ground at the centre; the arch stands in the XY plane.
 */
export function well(o = {}) {
  const m = new Mesh(), ro = 0.95, ri = 0.66, y0 = 0.14, rg = RNG(o.seed ?? 81);
  for (let i = 0; i < 12; i++) m.lathe('flag', [[1.25, 0], [1.25, y0 - 0.02], [1.23, y0], [ri, y0]], { seg: 2, a0: i / 12 * TAU, a1: (i + 1) / 12 * TAU, tint: 'rand', crease: 30 });
  for (let k = 0; k < 2; k++) { const ya = y0 + k * 0.35, yb = ya + 0.35, nb = 9;
    for (let i = 0; i < nb; i++) { const a0 = (i + k * 0.5) / nb * TAU; m.lathe('ashlar', [[ri, ya], [ro - 0.008, ya], [ro, ya + 0.008], [ro, yb - 0.008], [ro - 0.008, yb], [ri, yb]], { closed: true, seg: 3, a0, a1: a0 + TAU / nb, tint: 'rand', crease: 30 }); } }
  const yc = y0 + 0.7, cop = P([[ri - 0.025, yc], [ro - 0.005, yc]], qarc([ro - 0.005, yc], [ro + 0.04, yc + 0.045], false, 3), [[ro + 0.05, yc + 0.045]], bead(ro + 0.05, yc + 0.045, yc + 0.105, 0.018, 4), [[ro + 0.03, yc + 0.13], [ri - 0.025, yc + 0.13]]);
  for (let i = 0; i < 8; i++) m.lathe('trim', cop, { closed: true, seg: 3, a0: (i + 0.25) / 8 * TAU, a1: (i + 1.25) / 8 * TAU, tint: 'rand', crease: 35 });
  const yt = yc + 0.13, deep = o.depth ?? 0;
  m.lathe('ashlar', [[ri - 0.02, yt], [ri - 0.02, 0.03 - deep]], { seg: 24, flip: false });
  m.lathe('dark', [[ri, 0.03 - deep], [0, 0.03 - deep]], { seg: 24 });
  const B = bucket(), frame = o.frame ?? 'iron';
  if (frame === 'iron') {
    const xa = (ro + ri) / 2, half = spline([[xa, yt - 0.01, 0], [xa, 1.75, 0], [xa - 0.16, 2.25, 0], [0.34, 2.6, 0], [0, 2.78, 0]], 6);
    for (const s of [-1, 1]) {
      bar(m, 'iron', half.map((q) => [s * q[0], q[1], 0]), 0.034, 0.034, { plane: [0, 0, 1] });
      m.box('iron', [s * xa - 0.07, yt, -0.05], [s * xa + 0.07, yt + 0.012, 0.05], { tint: 'rand' });
      // scrolls in the haunch
      // scroll rising against the upright and rolling inward
      const sc = scroll2({ a0: PI / 2, stem: 0.4, bend: -0.35, r0: 0.13, r1: 0.03, turns: 1.3, dir: -1, step: 0.04 });
      bar(m, 'iron', sc.map((q) => [s * (xa - 0.03 - q[0]), 1.08 + q[1], 0]), 0.009, (t) => 0.032 - 0.016 * t, { plane: [0, 0, 1] });
    }
    const tie = [], xt = xa - 0.07; for (let j = 0; j <= 18; j++) tie.push([-xt + 2 * xt * j / 18, 1.98, 0]);
    bar(m, 'iron', tie, 0.022, 0.022, { n0: [0, 1, 0], twist: (u) => PI * 4 * Math.min(1, Math.max(0, (u - 0.3) / (2 * xt - 0.6))) });
    m.loft('iron', [[0.03, 2.74], [0.05, 2.84], [0.006, 3.0]].map(([r, y]) => [[r, y, 0], [0, y, r * 0.5], [-r, y, 0], [0, y, -r * 0.5]]), { capEnd: true, crease: 20 });
    // pulley and rope
    m.add(new Mesh().lathe('iron', [[0, -0.02], [0.1, -0.02], [0.1, -0.012], [0.085, 0], [0.1, 0.012], [0.1, 0.02], [0, 0.02]], { seg: 14 }), X(T(0, 2.42, 0), RX(PI / 2)));
    m.box('iron', [-0.012, 2.4, -0.035], [0.012, 2.7, -0.027]); m.box('iron', [-0.012, 2.4, 0.027], [0.012, 2.7, 0.035]);
    tube(m, 'rope', [[-0.09, 2.42, 0], [-0.1, 1.6, 0], [-0.12, 0.2 - deep, 0]], 0.011, { seg: 5, opt: { noCollide: true } });
    const bx = xa - 0.02, bz = 0.0;
    tube(m, 'rope', spline([[0.09, 2.42, 0], [0.14, 1.9, 0.02], [bx - 0.06, 1.55, 0.02], [bx, yt + 0.34, bz]], 5), 0.011, { seg: 5, opt: { noCollide: true } });
    m.add(B, X(T(bx, yt, bz), RY(0.6)));
  } else if (frame === 'oak') {
    const xp = ro + 0.1, ht = 2.35;
    for (const s of [-1, 1]) {
      m.add(wood('oak', [s * xp - 0.07, 0, -0.07], [s * xp + 0.07, ht, 0.07], 'y', { ch: 0.012 }));
      bar(m, 'oak', spline([[s * (xp - 0.07), ht - 0.75, 0], [s * (xp - 0.2), ht - 0.3, 0], [s * (xp - 0.6), ht - 0.09, 0]], 5), 0.07, 0.06, { plane: [0, 0, 1], opt: { tint: 'rand' } });
      for (const dy of [-0.05, 0.05]) peg(m, 'oak_pale', [s * xp, ht - 0.07 + dy * 0.6, 0.07], [0, 0, 1], 0.011, 0.006);
    }
    m.add(wood('oak', [-xp - 0.3, ht - 0.14, -0.065], [xp + 0.3, ht, 0.065], 'x', { ch: 0.012 }));
    // windlass with crank, rope wound on the drum
    m.add(grain(new Mesh().lathe('oak', [[0, -xp + 0.07], [0.085, -xp + 0.07], [0.09, 0], [0.085, xp - 0.07], [0, xp - 0.07]], { seg: 10, tint: 'rand' }), [0, 1, 0]), X(T(0, 1.5, 0), RZ(PI / 2)));
    tube(m, 'iron', [[xp - 0.07, 1.5, 0], [xp + 0.2, 1.5, 0], [xp + 0.2, 1.24, 0.1], [xp + 0.42, 1.24, 0.1]], 0.014, { seg: 6 });
    tube(m, 'rope', helix(0.1, -0.22, 0.2, 6, 60).map((q) => [q[1], 1.5 + q[0], q[2]]), 0.011, { seg: 4, opt: { noCollide: true } });
    tube(m, 'rope', [[0.2, 1.4, 0.01], [0.2, yt + 0.5, 0.0], [0.2, yt + 0.36, 0]], 0.011, { seg: 5, opt: { noCollide: true } });
    m.add(B, X(T(0.2, yt + 0.03, 0), RY(0.4)));
  }
  void rg;
  return m;
}

// ───────────────────────────────────────── arms

/** Arming sword standing point-up, pommel at y = 0. o.len blade length (0.82). */
export function sword(o = {}) {
  const L = o.len ?? 0.82, m = new Mesh(), g = 0.12 * (L / 0.82) ** 0.5;
  m.add(new Mesh().lathe('steel', [[0, -0.011], [0.022, -0.011], [0.03, -0.005], [0.03, 0.005], [0.022, 0.011], [0, 0.011]], { seg: 10 }), X(T(0, 0.028, 0), RX(PI / 2)));
  m.lathe('oak', [[0.011, 0.05], [0.014, 0.05 + g * 0.5], [0.012, 0.05 + g]], { seg: 6, tint: 30 });
  const yg = 0.05 + g;
  bar(m, 'steel', [[-0.1, yg + 0.004, 0], [-0.05, yg + 0.008, 0], [0.05, yg + 0.008, 0], [0.1, yg + 0.004, 0]], 0.016, 0.014, { n0: [0, 1, 0], ch: 0.003 });
  const sec = (y, w, t) => [[w, y, 0], [0, y, t], [-w, y, 0], [0, y, -t]];
  m.loft('steel', [sec(yg + 0.012, 0.027, 0.0045), sec(yg + L * 0.5, 0.022, 0.0038), sec(yg + L * 0.88, 0.014, 0.0026), sec(yg + L, 0.0015, 0.0008)], { capEnd: true, crease: 15 });
  return m;
}

/** A polearm standing butt-down on y = 0. type 'spear' | 'halberd' | 'bill' | 'poleaxe', o.len shaft length. */
export function polearm(type = 'spear', o = {}) {
  const L = o.len ?? (type === 'spear' ? 2.3 : type === 'poleaxe' ? 1.8 : 2.1), m = new Mesh(), th = 0.006;
  m.lathe('oak_pale', [[0, 0], [0.015, 0], [0.017, L * 0.5], [0.015, L], [0, L]], { seg: 6, tint: 'rand' });
  m.lathe('steel', [[0.019, L - 0.14], [0.021, L - 0.13], [0.016, L + 0.02], [0, L + 0.02]], { seg: 6 });
  const flat = (poly) => m.extrude('steel', poly.map((q) => [q[0], L + q[1]]), [], -th / 2, th / 2);
  const spike = (len, w = 0.011) => m.loft('steel', [[w, L + 0.01], [w * 0.8, L + len * 0.5], [0.001, L + len]].map(([r, y]) => [[r, y, 0], [0, y, r], [-r, y, 0], [0, y, -r]]), { capEnd: true, crease: 15 });
  if (type === 'spear') m.loft('steel', [[0.013, 0.006, 0.01], [0.034, 0.006, 0.08], [0.027, 0.005, 0.2], [0.002, 0.001, 0.36]].map(([w, t, y]) => [[w, L + y, 0], [0, L + y, t], [-w, L + y, 0], [0, L + y, -t]]), { capEnd: true, crease: 15 });
  else if (type === 'halberd') { flat([[0.012, -0.12], [0.09, -0.16], [0.165, -0.1], [0.19, 0], [0.165, 0.1], [0.09, 0.15], [0.012, 0.06]]); flat([[-0.012, -0.05], [-0.15, -0.015], [-0.012, 0.03]]); spike(0.3); }
  else if (type === 'bill') { flat([[0.014, -0.1], [0.05, 0.0], [0.05, 0.2], [0.085, 0.3], [0.14, 0.31], [0.165, 0.25], [0.15, 0.36], [0.085, 0.42], [0.02, 0.5], [-0.014, 0.3], [-0.014, -0.1]]); flat([[-0.012, 0.1], [-0.11, 0.14], [-0.012, 0.18]]); }
  else { m.box('steel', [0.012, L - 0.07, -0.022], [0.075, L - 0.015, 0.022], { ch: 0.006 }); flat([[-0.012, -0.1], [-0.075, -0.12], [-0.115, -0.045], [-0.075, 0.03], [-0.012, 0.01]]); spike(0.24); for (const s of [-1, 1]) m.box('steel', [-0.004, L - 0.42, s * 0.017], [0.004, L - 0.14, s * 0.02]); }
  return m;
}

/**
 * Oak rack of pole weapons. o.n weapons (6), o.seed. ≈ (0.3 + 0.24·n) long × 0.6 deep × 1.5 high (weapons to ≈ 2.4 m).
 * Origin on the floor at the centre, long axis X, weapons lean back toward −Z.
 */
export function weaponRack(o = {}) {
  const n = o.n ?? 6, rg = RNG(o.seed ?? 91), m = new Mesh(), len = 0.3 + 0.24 * n, xe = len / 2 - 0.05, hr = 1.42;
  for (const s of [-1, 1]) {
    m.add(wood('oak', [s * xe - 0.035, 0, -0.3], [s * xe + 0.035, 0.08, 0.3], 'z', { ch: 0.015 }));
    m.add(wood('oak', [s * xe - 0.035, 0.08, -0.08], [s * xe + 0.035, hr + 0.06, -0.01], 'y', { ch: 0.008 }));
    beam(m, 'oak', [s * xe, 0.08, 0.22], [s * xe, 0.62, -0.03], 0.05, 0.045, { n0: [1, 0, 0] });
  }
  // top rail with scalloped rests, bottom board with butt sockets
  const top = [[-xe, -0.07], [xe, -0.07], [xe, 0.05]];
  for (let i = n - 1; i >= 0; i--) { const xc = -len / 2 + 0.27 + i * 0.24; for (let j = 0; j <= 6; j++) { const a = j / 6 * PI; top.push([xc + Math.cos(a) * 0.045, 0.05 - Math.sin(a) * 0.045]); } }
  top.push([-xe, 0.05]);
  m.add(grain(new Mesh().extrude('oak', top, [], -0.016, 0.016, { tint: 'rand' }), [1, 0, 0]), X(T(0, hr, -0.01), RX(PI / 2)));
  m.add(wood('oak', [-xe, 0.08, 0.1], [xe, 0.11, 0.26], 'x'));
  m.add(wood('oak', [-xe, 0.11, 0.24], [xe, 0.15, 0.26], 'x', { ch: 0.004 }));
  const types = ['halberd', 'spear', 'bill', 'spear', 'poleaxe', 'halberd', 'spear', 'bill'];
  for (let i = 0; i < n; i++) {
    if (rg() < 0.12) continue;
    const xc = -len / 2 + 0.27 + i * 0.24, w = polearm(types[(i + (o.seed ?? 0)) % types.length], {}), zb = 0.17, zt = 0.012, lean = Math.atan2(zb - zt, hr - 0.11);
    m.add(w, X(T(xc + (rg() - 0.5) * 0.02, 0.11, zb), RX(-lean), RY((rg() - 0.5) * 1.2 + (i % 2 ? 0.3 : -0.3))));
  }
  return m;
}

/** Low stand with swords set point-down. o.n (4). ≈ (0.25 + 0.18·n) × 0.3 × 1.1. Origin on the floor, long axis X. */
export function swordStand(o = {}) {
  const n = o.n ?? 4, m = new Mesh(), len = 0.25 + 0.18 * n, xe = len / 2 - 0.03, hr = 0.74;
  for (const s of [-1, 1]) m.add(grain(new Mesh().extrude('oak', [[-0.15, 0], [-0.07, 0], [0, 0.08], [0.07, 0], [0.15, 0], [0.07, hr + 0.04], [-0.07, hr + 0.04]], [], -0.018, 0.018, { tint: 'rand' }), [0, 1, 0]), X(T(s * xe, 0, 0), RY(PI / 2)));
  const top = [[-xe, -0.06], [xe, -0.06], [xe, 0.06]];
  for (let i = n - 1; i >= 0; i--) { const xc = -len / 2 + 0.215 + i * 0.18; top.push([xc + 0.028, 0.06], [xc + 0.028, 0.012], [xc - 0.028, 0.012], [xc - 0.028, 0.06]); }
  top.push([-xe, 0.06]);
  m.add(grain(new Mesh().extrude('oak', top, [], -0.014, 0.014, { tint: 'rand' }), [1, 0, 0]), X(T(0, hr, 0), RX(PI / 2)));
  m.add(wood('oak', [-xe, 0.1, -0.07], [xe, 0.135, 0.07], 'x'));
  const sw = sword();
  for (let i = 0; i < n; i++) { const xc = -len / 2 + 0.215 + i * 0.18; m.add(sw, X(T(xc, 0.135 + 0.992, 0.036), RX(0.035), RZ(PI), RY(PI / 2))); }
  return m;
}

/**
 * Heater shield, keeled and gently curved, with a bound rim. o.w (0.56), o.h (0.72), o.mat face ('steel'), o.rim ('gold').
 * Hangs in the XY plane: origin at the top centre of the back, face toward +Z. o.dent roughness for a battered one.
 */
export function shield(o = {}) {
  const w = o.w ?? 0.56, h = o.h ?? 0.72, mat = o.mat || 'steel', rim = o.rim || 'gold', m = new Mesh(), nu = 8, nv = 10, rg = RNG(o.seed ?? 95), dent = o.dent ?? 0;
  const hw = (v) => { const t = Math.max(0, (v - 0.22) / 0.78); return w / 2 * (1 - t ** 2.1) ** 0.72; };
  const noise = Array.from({ length: (nu + 1) * (nv + 1) }, () => (rg() - 0.5) * dent);
  const f = (u, v, dz) => { const x = (u * 2 - 1) * hw(v), i = Math.round(u * nu), j = Math.round(v * nv); return [x, -v * h, 0.03 + dz + 0.05 * (1 - (x / (w / 2)) ** 2) + 0.012 * (1 - Math.abs(u * 2 - 1)) + noise[j * (nu + 1) + i]]; };
  m.grid(mat, nu, nv, (u, v) => f(u, v, 0), { flip: true, crease: 50 });
  m.grid('oak', nu, nv, (u, v) => f(u, v, -0.016), { crease: 50 });
  // rim binding round the outline
  const out = []; for (let j = 0; j <= nv; j++) out.push(f(1, j / nv, -0.008)); for (let j = nv - 1; j >= 0; j--) out.push(f(0, j / nv, -0.008)); for (let i = 1; i < nu; i++) out.push(f(i / nu, 0, -0.008));
  tube(m, rim, out, 0.012, { closed: true, seg: 5, n0: [0, 0, 1] });
  return m;
}

/** Pell: a hacked practice post with a straw-bound body, crossbar arms and a battered shield. ≈ 1.2 wide × 1.95 high. Origin on the ground. */
export function trainingDummy(o = {}) {
  const m = new Mesh(), rg = RNG(o.seed ?? 97);
  m.loft('oak', [[0.095, -0.05], [0.09, 0.4], [0.082, 1.1], [0.078, 1.86], [0.05, 1.9]].map(([r, y]) => Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU, k = 1 + (rg() - 0.5) * 0.14; return [Math.cos(a) * r * k, y, Math.sin(a) * r * k]; })), { capEnd: true, crease: 30, uv: 'box', tint: 'rand' });
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.4; m.add(grain(new Mesh().extrude('oak_pale', [[0, 0], [0.16, 0], [0, 0.2]], [], -0.04, 0.04, { tint: 'rand' }), [0, 1, 0]), X(RY(a), T(0.08, 0, 0))); }
  tube(m, 'oak_pale', [[-0.56, 1.4, 0.01], [0.56, 1.43, -0.01]], 0.032, { seg: 6, opt: { tint: 'rand' } });
  // straw body and head, bound with rope
  m.loft('hay', [[0.11, 0.72], [0.19, 0.8], [0.21, 1.05], [0.2, 1.3], [0.17, 1.47], [0.1, 1.53]].map(([r, y]) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU, k = 1 + (rg() - 0.5) * 0.18; return [Math.cos(a) * r * k, y, Math.sin(a) * r * k * 0.9]; })), { capStart: true, capEnd: true, crease: 45, uv: 'box', tint: 'rand' });
  for (const y of [0.86, 1.08, 1.3]) m.add(ringAt('rope', [0, y, 0], [0.04, 1, 0.03], 0.2, 0.011, { seg: 12, sides: 4 }));
  m.loft('hay', [[0.07, 1.55], [0.13, 1.63], [0.135, 1.74], [0.09, 1.84], [0.02, 1.87]].map(([r, y]) => Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU, k = 1 + (rg() - 0.5) * 0.14; return [Math.cos(a) * r * k, y, Math.sin(a) * r * k]; })), { capStart: true, capEnd: true, crease: 45, uv: 'box', tint: 'rand' });
  m.add(ringAt('rope', [0, 1.585, 0], [0, 1, 0], 0.085, 0.01, { seg: 10, sides: 4 }));
  m.add(shield({ mat: 'oak_pale', rim: 'iron', dent: 0.014, seed: 3 }), X(T(-0.42, 1.52, 0.05), RZ(0.12), RX(-0.08)));
  return m;
}

/** Anvil on an elm stump with a hammer. Face at ≈ 0.82 m. Origin on the ground, horn toward −X. */
export function anvil(o = {}) {
  const m = new Mesh(), rg = RNG(o.seed ?? 99), ys = 0.56;
  m.loft('oak', [[0.27, 0], [0.25, 0.1], [0.235, ys - 0.02], [0.225, ys]].map(([r, y]) => Array.from({ length: 11 }, (_, i) => { const a = i / 11 * TAU, k = 1 + 0.05 * Math.sin(a * 3 + 1) + (rg() - 0.5) * 0.05; return [Math.cos(a) * r * k, y, Math.sin(a) * r * k]; })), { capEnd: true, crease: 30, uv: 'box', tint: 'rand' });
  m.lathe('iron', [[0.236, ys - 0.1], [0.242, ys - 0.1], [0.24, ys - 0.06], [0.234, ys - 0.06]], { closed: true, seg: 11 });
  const a = new Mesh();
  a.box('steel', [-0.18, 0, -0.1], [0.18, 0.05, 0.1], { ch: 0.012 });
  a.extrude('steel', [[-0.15, 0.04], [0.15, 0.04], [0.1, 0.1], [0.095, 0.17], [0.21, 0.215], [0.21, 0.265], [-0.13, 0.265], [-0.13, 0.19], [-0.095, 0.17], [-0.1, 0.1]], [], -0.055, 0.055);
  a.loft('steel', [[-0.13, 0.05, 0.036], [-0.26, 0.036, 0.026], [-0.38, 0.016, 0.012], [-0.44, 0.003, 0.003]].map(([x, w, hh]) => Array.from({ length: 8 }, (_, i) => { const t = i / 8 * TAU; return [x, 0.265 - hh + Math.sin(t) * hh, Math.cos(t) * w]; })), { capEnd: true, capStart: true, crease: 50 });
  a.box('dark', [0.15, 0.2655, -0.012], [0.175, 0.2665, 0.012]);
  m.add(a, X(T(0.02, ys, 0), RY(0.12)));
  for (const s of [-1, 1]) tube(m, 'iron', [[s * 0.21, ys - 0.03, 0.12], [s * 0.21, ys + 0.062, 0.1], [s * 0.21, ys + 0.062, -0.1], [s * 0.21, ys - 0.03, -0.12]].map((q) => [q[0] * 0.8 + 0.02, q[1], q[2]]), 0.007, { seg: 5 });
  const hm = new Mesh(); hm.box('steel', [0.27, -0.018, -0.055], [0.31, 0.018, 0.055], { ch: 0.006 }); tube(hm, 'oak_pale', [[0, 0, 0], [0.32, 0, 0]], (t) => 0.013 - 0.002 * t, { seg: 6 });
  m.add(hm, X(T(-0.02, ys + 0.265 + 0.018, 0.02), RY(0.7)));
  return m;
}

/** Pole ladder standing along +Y in the XY plane (lean it yourself). o.h (4), o.w foot width (0.44). Origin at the centre of the foot. */
export function ladder(o = {}) {
  const h = o.h ?? 4, w = o.w ?? 0.44, m = new Mesh(), wt = w * 0.82;
  for (const s of [-1, 1]) tube(m, 'oak_pale', [[s * w / 2, 0, 0], [s * (w + wt) / 4 + s * 0.004, h / 2, 0.006], [s * wt / 2, h, 0]], (t) => 0.03 - 0.006 * t, { seg: 6, opt: { tint: 'rand' } });
  for (let y = 0.28; y < h - 0.1; y += 0.28) { const hw = (w + (wt - w) * y / h) / 2 + 0.035; tube(m, 'oak_pale', [[-hw, y, 0.003], [hw, y, 0.003]], 0.016, { seg: 5, opt: { tint: 'rand' } }); }
  return m;
}

/**
 * Putlog scaffold against a wall under repair: standards, ledgers and putlogs of lashed poles, plank decks, braces, a ladder,
 * and a few dressed blocks waiting on the top lift. o.w length along the wall (6), o.h top deck height (7), o.levels (3), o.dress (true).
 * The wall is the plane z = 0 (putlogs run 0.15 m into it); the scaffold stands out to z ≈ 1.45. Origin on the ground at the centre of the wall line.
 */
export function scaffold(o = {}) {
  const w = o.w ?? 6, h = o.h ?? 7, lv = o.levels ?? 3, m = new Mesh(), rg = RNG(o.seed ?? 101), zo = 1.25, lift = h / lv;
  const ns = Math.max(2, Math.round(w / 2.1) + 1), xs = Array.from({ length: ns }, (_, i) => -w / 2 + 0.2 + (w - 0.4) * i / (ns - 1) + (rg() - 0.5) * 0.08);
  const pole = (a, b, r0, r1 = r0, mat = 'oak_pale') => { const mid = lerp(a, b, 0.5).map((v) => v + (rg() - 0.5) * 0.035); tube(m, mat, [a, mid, b], (t) => r0 + (r1 - r0) * t, { seg: 6, opt: { tint: 'rand' } }); };
  const lash = (p, a, b) => { const d1 = norm(add(a, b)), d2 = norm(sub(a, b)); m.add(ringAt('rope', p, d1, 0.078, 0.012, { seg: 7, sides: 3, opt: { noCollide: true } })); m.add(ringAt('rope', p, d2, 0.078, 0.012, { seg: 7, sides: 3, opt: { noCollide: true } })); };
  for (const x of xs) pole([x, -0.05, zo], [x + (rg() - 0.5) * 0.06, h + 1.05, zo + (rg() - 0.5) * 0.04], 0.058, 0.04);
  for (let k = 1; k <= lv; k++) {
    const yk = k * lift, yl = yk - 0.14, yp = yl + 0.088;
    pole([-w / 2 - 0.25, yl, zo + 0.1], [w / 2 + 0.25, yl + (rg() - 0.5) * 0.04, zo + 0.1], 0.047, 0.04);
    for (const x of xs) lash([x, yl, zo + 0.05], [1, 0, 0], [0, 1, 0]);
    const np = (ns - 1) * 2 + 1;
    for (let i = 0; i < np; i++) { const x = xs[0] + (xs[ns - 1] - xs[0]) * i / (np - 1) + (i % 2 ? 0 : 0.09); pole([x, yp, -0.15], [x, yp, zo + 0.32], 0.042, 0.036); lash([x, yl + 0.044, zo + 0.1], [1, 0, 0], [0, 0, 1]); }
    const nb = 4, bw = (zo - 0.2) / nb;
    for (let i = 0; i < nb; i++) {
      if (k < lv && i === nb - 1 && rg() < 0.6) continue; // a plank borrowed for the lift above
      const x0 = -w / 2 + (rg() - 0.2) * 0.3, x1 = w / 2 - (rg() - 0.2) * 0.3;
      m.add(wood('oak_pale', [x0, yp + 0.04, 0.14 + i * bw + 0.008], [x1, yp + 0.078, 0.14 + (i + 1) * bw - 0.008], 'x', { ch: 0.005 }));
    }
    if (k === lv) { pole([-w / 2 - 0.2, yk + 1.0, zo + 0.07], [w / 2 + 0.2, yk + 0.98, zo + 0.07], 0.036, 0.032); for (const x of xs) lash([x, yk + 0.99, zo + 0.035], [1, 0, 0], [0, 1, 0]); }
  }
  pole([xs[0], 0.1, zo + 0.07], [xs[1], 2 * lift - 0.2, zo + 0.07], 0.042, 0.036);
  if (ns > 2) pole([xs[ns - 1], 0.1, zo + 0.07], [xs[ns - 2], 2 * lift - 0.2, zo + 0.07], 0.042, 0.036);
  // ladder to the first lift
  const lh = lift + 1.0, la = 0.3;
  m.add(ladder({ h: lh }), X(T(xs[ns - 1] - 0.4, 0, zo + 0.42), RZ(la), RY(PI / 2)));
  if (o.dress !== false) {
    const yt = lv * lift - 0.14 + 0.088 + 0.078;
    for (let i = 0; i < 4; i++) m.box('ashlar', [xs[0] + 0.3 + i * 0.47, yt, 0.35 + (i % 2) * 0.05], [xs[0] + 0.72 + i * 0.47, yt + 0.28, 0.75 + (i % 2) * 0.05], { ch: 0.012, tint: 'rand' });
    m.box('ashlar', [xs[0] + 0.55, yt + 0.28, 0.38], [xs[0] + 1.0, yt + 0.56, 0.76], { ch: 0.012, tint: 'rand' });
    m.add(bucket(), T(xs[0] + 2.6, yt, 0.9));
    const tub = grain(new Mesh().box('oak_pale', [0, 0, 0], [0.7, 0.11, 0.45], { tint: 'rand', ch: 0.006 }), [1, 0, 0]); tub.box('plaster', [0.03, 0.08, 0.03], [0.67, 0.118, 0.42], { skip: 'y' });
    m.add(tub, T(xs[ns - 1] - 1.6, yt, 0.4));
  }
  return m;
}
