// Doors and ironwork: chain, grille, portcullis, the great door, plain door, the bell.
import { Mesh } from '../lib/mesh.js';
import { T, RX, RY, RZ, S, X, RNG, TAU, PI, lerp, add, sub, mul, norm, cross, len, basis, clamp } from '../lib/math.js';
import { spline, archY, archRise } from '../lib/paths.js';
import { tube, bar, scroll2, to3, bead, P, ring, ringAt, nail, rivet, grain, wood, beam, boardSolid, circ, rectP, alignY, planarFrames } from './props-util.js';

// ───────────────────────────────────────── chain

function linkProto(mat, L, W, rw, seg, sides) {
  const rc = W / 2 - rw, s = L / 2 - rc - rw, pts = [], h = Math.max(2, seg >> 1);
  for (let i = 0; i <= h; i++) { const t = i / h * PI; pts.push([rc * Math.cos(t), s + rc * Math.sin(t), 0]); }
  for (let i = 0; i <= h; i++) { const t = PI + i / h * PI; pts.push([rc * Math.cos(t), -s + rc * Math.sin(t), 0]); }
  return tube(new Mesh(), mat, pts, rw, { closed: true, seg: sides, plane: [0, 0, 1], opt: { noCollide: true } });
}

/**
 * Hanging chain of interlocked oval links from a to b. o.sag: drop of the middle below the chord (m);
 * o.link (link length, 0.09), o.wire (bar radius), o.width, o.mat ('iron'), o.seg / o.sides (tessellation).
 */
export function chain(a, b, o = {}) {
  const L = o.link ?? 0.09, rw = o.wire ?? L * 0.1, W = o.width ?? L * 0.68, sag = o.sag ?? 0, mat = o.mat || 'iron';
  const proto = linkProto(mat, L, W, rw, o.seg ?? 10, o.sides ?? 5), m = new Mesh();
  const N = 48, cv = [], cum = [0];
  for (let i = 0; i <= N; i++) { const t = i / N, p = lerp(a, b, t); p[1] -= 4 * sag * t * (1 - t); cv.push(p); if (i) cum.push(cum[i - 1] + len(sub(p, cv[i - 1]))); }
  const total = cum[N], n = Math.max(1, Math.round(total / (L - 4 * rw)));
  let k = 0, ref = o.ref || null;
  for (let i = 0; i < n; i++) {
    const d = (i + 0.5) / n * total; while (k < N - 1 && cum[k + 1] < d) k++;
    const f = (d - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k]), c = lerp(cv[k], cv[k + 1], f), y = norm(sub(cv[k + 1], cv[k]));
    if (!ref || Math.abs(y[0] * ref[0] + y[1] * ref[1] + y[2] * ref[2]) > 0.95) ref = Math.abs(y[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1];
    const z = norm(cross(ref, y)), x = cross(y, z);
    m.add(proto, i % 2 ? basis(z, y, mul(x, -1), c) : basis(x, y, z, c));
  }
  return m;
}

// ───────────────────────────────────────── grille

/**
 * Wrought-iron grille, w × h, in the XY plane, origin bottom centre, facing +Z.
 * Square bars set arris-forward, horizontals swelling into collars where the verticals pass. o.bar, o.sp (spacing), o.spikes, o.frame.
 */
export function grille(o = {}) {
  const w = o.w ?? 1.2, h = o.h ?? 1.8, b = o.bar ?? 0.02, sp = o.sp ?? 0.13, m = new Mesh(), fr = o.frame === false ? 0 : 0.012;
  const nv = Math.max(1, Math.round((w - 2 * fr) / sp) - 1), nh = Math.max(1, Math.round((h - 2 * fr) / (sp * 2.4)) - 1);
  const dia = rectP(b, b).map((q) => [(q[0] - q[1]) * 0.7071, (q[0] + q[1]) * 0.7071]); // square turned 45°
  const top = o.spikes ? h + 0.16 : h - fr * 0.5;
  for (let i = 1; i <= nv; i++) {
    const x = -w / 2 + fr + (w - 2 * fr) * i / (nv + 1);
    m.sweep('iron', dia, [{ p: [x, fr * 0.5, 0], n: [1, 0, 0], b: [0, 0, 1] }, { p: [x, top - (o.spikes ? 0.09 : 0), 0], n: [1, 0, 0], b: [0, 0, 1] }], { closed: true, caps: true });
    if (o.spikes) { // forged spear point
      const y0 = top - 0.09;
      m.loft('iron', [[b * 0.7, 0], [b * 1.5, 0.03], [b * 0.2, 0.09]].map(([r, y]) => [[x + r, y0 + y, 0], [x, y0 + y, r * 0.45], [x - r, y0 + y, 0], [x, y0 + y, -r * 0.45]]), { capEnd: true, crease: 20 });
    }
  }
  for (let j = 1; j <= nh; j++) {
    const y = fr + (h - 2 * fr) * j / (nh + 1), pts = [], wd = [];
    // the horizontal swells where each vertical passes through it
    const xs = [-w / 2 + fr * 0.5]; for (let i = 1; i <= nv; i++) { const x = -w / 2 + fr + (w - 2 * fr) * i / (nv + 1); xs.push(x - b * 1.5, x - b * 0.8, x + b * 0.8, x + b * 1.5); } xs.push(w / 2 - fr * 0.5);
    xs.forEach((x, i) => { pts.push([x, y, 0]); wd.push(i > 0 && i < xs.length - 1 && (i % 4 === 2 || i % 4 === 3) ? 1.75 : 1); });
    const frames = pts.map((p, i) => ({ p, n: [0, wd[i] * 0.94, 0], b: [0, 0, wd[i]] }));
    m.sweep('iron', dia, frames, { closed: true, caps: true });
  }
  if (fr) { // flat-bar frame
    const hw = w / 2, loop = [[-hw + fr / 2, fr / 2, 0], [hw - fr / 2, fr / 2, 0], [hw - fr / 2, h - fr / 2, 0], [-hw + fr / 2, h - fr / 2, 0]];
    const frames = loop.map((p, i) => { const a = loop[(i + 3) % 4], c = loop[(i + 1) % 4], t0 = norm(sub(p, a)), t1 = norm(sub(c, p)), t = norm(add(t0, t1)); return { p, n: mul(norm(cross([0, 0, 1], t)), 1 / (t[0] * t0[0] + t[1] * t0[1])), b: [0, 0, 1] }; });
    m.sweep('iron', rectP(fr, 0.04), frames, { closed: true, loop: true });
  }
  return m;
}

// ───────────────────────────────────────── portcullis

/**
 * Portcullis o.w × o.h, plane XY, origin bottom centre (at the tips of the iron shoes), outer face +Z.
 * Oak lattice, iron plates nailed at every crossing, pointed iron shoes on the verticals, two lifting rings on the head beam.
 */
export function portcullis(o = {}) {
  const w = o.w ?? 4.6, h = o.h ?? 6, m = new Mesh(), t = 0.13, sx = o.sx ?? 0.44, sy = o.sy ?? 0.52, shoe = 0.3;
  const nv = Math.max(2, Math.round(w / sx)), dx = (w - t) / nv, nh = Math.max(2, Math.round((h - shoe - 0.1) / sy)), dy = (h - 0.75 * t - shoe - t / 2) / nh;
  const xs = []; for (let i = 0; i <= nv; i++) xs.push(-w / 2 + t / 2 + i * dx);
  const ys = []; for (let j = 0; j <= nh; j++) ys.push(shoe + t / 2 + j * dy);
  for (let i = 0; i <= nv; i++) {
    const x = xs[i], edge = i === 0 || i === nv, bw = edge ? t * 1.25 : t;
    m.add(wood('oak', [x - bw / 2, shoe - 0.02, 0], [x + bw / 2, h, t], 'y', { ch: 0.012 }));
    // iron shoe: collar band + square spike
    m.box('iron', [x - bw / 2 - 0.006, shoe - 0.04, -0.006], [x + bw / 2 + 0.006, shoe + 0.1, t + 0.006], { skip: 'y' });
    const c = [x, 0, t / 2];
    m.loft('iron', [[bw / 2 + 0.006, shoe - 0.04], [bw * 0.3, shoe * 0.45], [0.004, 0]].map(([r, y]) => [[c[0] + r, y, c[2] + (r * t) / bw], [c[0] - r, y, c[2] + (r * t) / bw], [c[0] - r, y, c[2] - (r * t) / bw], [c[0] + r, y, c[2] - (r * t) / bw]]), { capEnd: true, crease: 25 });
    nail(m, 'iron', [x, shoe + 0.03, t + 0.006], [0, 0, 1], 0.03, 0.014);
  }
  for (let j = 0; j <= nh; j++) {
    const y = ys[j], top = j === nh, bh = top ? t * 1.5 : t * 0.85;
    m.add(wood('oak', [-w / 2, y - bh / 2, 0.016], [w / 2, y + bh / 2, t - 0.016], 'x', { ch: 0.01 }));
    for (let i = 0; i <= nv; i++) { // iron plate at the crossing, clenched with a big nail
      const x = xs[i], s = 0.052;
      m.box('iron', [x - s, y - s, t], [x + s, y + s, t + 0.005], { skip: 'z', tint: 'rand' });
      nail(m, 'iron', [x, y, t + 0.005], [0, 0, 1], 0.036, 0.02, { rot: 0 });
    }
  }
  for (const sgn of [-1, 1]) { // lifting rings
    const x = sgn * w * 0.3, y = h + 0.0;
    m.add(ringAt('iron', [x, y + 0.075, t / 2], [0, 0, 1], 0.07, 0.014, { seg: 14 }));
    m.box('iron', [x - 0.05, y - 0.16, -0.005], [x + 0.05, y + 0.012, t + 0.005], { tint: 'rand' });
  }
  return m;
}

// ───────────────────────────────────────── strap-hinge ironwork (shared by the doors)

/** A flat scroll forged out of the strap: lies on the plane z = z0, starting at p with heading a0. */
function flatScroll(m, p, a0, z0, o) {
  const pts = scroll2({ a0, da: 0.36, step: 0.03, ...o }).map((q) => [p[0] + q[0], p[1] + q[1], z0]);
  const w0 = o.w ?? 0.03, w1 = o.w1 ?? w0 * 0.4;
  bar(m, 'iron', pts, (t) => w0 + (w1 - w0) * t, () => o.th ?? 0.007, { plane: [0, 0, 1], sit: true, opt: { noCollide: true } });
  // the scroll ends in a little rolled eye
  const e = pts[pts.length - 1];
  m.add(new Mesh().lathe('iron', [[0, 0], [w1 * 0.75, 0], [w1 * 0.75, (o.th ?? 0.007) * 1.5], [0, (o.th ?? 0.007) * 1.5]], { seg: 6, noCollide: true }), X(T(e[0], e[1], z0), RX(PI / 2)));
  return pts;
}
/** Leaf-shaped spear terminal lying on z = z0 at p, pointing along heading a. */
function spearLeaf(m, p, a, z0, L = 0.16, W = 0.07, th = 0.008) {
  const out = [[0, -W * 0.16], [L * 0.25, -W * 0.5], [L * 0.6, -W * 0.3], [L, 0], [L * 0.6, W * 0.3], [L * 0.25, W * 0.5], [0, W * 0.16]];
  m.add(new Mesh().extrude('iron', out, [], 0, th, { back: false, noCollide: true }), X(T(p[0], p[1], z0), RZ(a)));
}

/**
 * One strap hinge on the plane z = z0, running from (x0,y) toward +x for length L, branching into scrolls.
 * k scales the scroll-work; rich = number of branch pairs.
 */
function strapHinge(m, x0, y, z0, L, k, rich, rg) {
  const th = 0.011, w0 = 0.085 * k, w1 = 0.05 * k, n = 10, pts = [];
  for (let i = 0; i <= n; i++) pts.push([x0 + L * i / n, y, z0]);
  bar(m, 'iron', pts, (t) => w0 + (w1 - w0) * t, () => th, { plane: [0, 0, 1], sit: true, opt: { noCollide: true } });
  // knuckle on the pintle
  m.add(new Mesh().lathe('iron', [[0, -0.07 * k], [0.022 * k, -0.07 * k], [0.03 * k, -0.06 * k], [0.03 * k, 0.06 * k], [0.022 * k, 0.07 * k], [0, 0.07 * k]], { seg: 8 }), T(x0 + 0.012, y, z0 + 0.016 * k));
  for (let x = x0 + 0.09; x < x0 + L - 0.05; x += 0.15 * k) nail(m, 'iron', [x, y, z0 + th], [0, 0, 1], 0.024 * k, 0.013 * k);
  // terminal: two horns rolled back, a spear between them
  const e = [x0 + L, y];
  for (const s of [1, -1]) flatScroll(m, e, s * 0.9, z0, { stem: 0.13 * k, bend: s * 0.55, r0: 0.1 * k, r1: 0.02 * k, turns: 1.35, dir: s, w: 0.042 * k });
  spearLeaf(m, [e[0] - 0.01, e[1]], 0, z0, 0.24 * k, 0.095 * k);
  // branch pairs: the first rolls back toward the hinge, the next forward; each stem throws a small counter-tendril
  for (let i = 0; i < rich; i++) {
    const t = rich === 1 ? 0.46 : 0.36 + 0.34 * i / (rich - 1), bx = x0 + L * t, back = true;
    for (const s of [1, -1]) {
      const size = k * (rich > 2 ? 0.9 : 1.08) * (0.94 + rg() * 0.12), dir = back ? s : -s;
      const pts = flatScroll(m, [bx, y], s * (back ? 1.72 : 1.28), z0, { stem: 0.24 * size, bend: s * (back ? 0.35 : -0.3), r0: 0.125 * size, r1: 0.022 * size, turns: 1.45, dir, w: 0.04 * k });
      const j = Math.round(0.2 * size / 0.03), p = pts[j], q = pts[j + 1], hd = Math.atan2(q[1] - p[1], q[0] - p[0]);
      flatScroll(m, [p[0], p[1]], hd - dir * 0.85, z0, { stem: 0.07 * size, bend: -dir * 0.5, r0: 0.058 * size, r1: 0.014 * size, turns: 1.2, dir: -dir, w: 0.028 * k, th: 0.006 });
    }
  }
}

// ───────────────────────────────────────── the great door

function greatLeaf(o) {
  // Left leaf: x from −w/2 to 0, y from the threshold up to the arch; z from −th/2 (inside) to +th/2 (outside).
  const { w, hs, r, th, rg } = o, m = new Mesh(), hw = w / 2, zf = th / 2, apex = hs + archRise(w, r), y0 = 0.012, gap = 0.0025;
  const top = (x) => hs + archY(w, r, x);
  const xEdge = (y) => (y <= hs ? -hw : -(Math.sqrt(Math.max(0, r * r - (y - hs) ** 2)) - (r - hw)));
  // outer skin: vertical boards
  const boards = []; let x = 0;
  while (x > -hw + 1e-6) { let bw = 0.2 + rg() * 0.08; if (-hw - (x - bw) > -0.12) bw = x + hw; boards.push([x - bw, x]); x -= bw; }
  const front = new Mesh();
  for (const [a, b] of boards) {
    const xa = a + gap, xb = b - gap, poly = [[xa, y0], [xb, y0], [xb, top(xb)]];
    for (let i = 1; i <= 3; i++) { const xx = xb + (xa - xb) * i / 4; poly.push([xx, top(xx)]); }
    poly.push([xa, Math.max(y0 + 0.01, top(xa))]);
    front.add(boardSolid('oak', poly, 0, zf, 0.005));
  }
  m.add(grain(front, [0, 1, 0]));
  // inner skin: horizontal boards
  const back = new Mesh(); let y = y0;
  while (y < apex - 0.03) {
    let bh = 0.22 + rg() * 0.08; if (apex - (y + bh) < 0.14) bh = apex - y;
    const ya = y + gap, yb = Math.min(apex - 0.004, y + bh - gap), poly = [[xEdge(ya), ya], [-gap, ya], [-gap, yb]];
    if (xEdge(yb) < -gap - 0.01) poly.push([xEdge(yb), yb]);
    for (let i = 1; i <= 2; i++) { const yy = yb + (ya - yb) * i / 3; poly.push([xEdge(yy), yy]); }
    back.add(boardSolid('oak', poly, 0, -zf, 0.004));
    y += bh;
  }
  m.add(grain(back, [1, 0, 0]));
  // clench nails in a lozenge pattern through both skins
  const heights = hs > 2.7 ? [0.42, hs * 0.5, hs - 0.24] : [0.38, hs - 0.3];
  boards.forEach(([a, b], bi) => {
    const xc = (a + b) / 2;
    for (let yy = 0.24 + (bi % 2) * 0.17; yy < top(xc) - 0.12; yy += 0.34) {
      if (heights.some((hh) => Math.abs(yy - hh) < 0.075)) continue;
      nail(m, 'iron', [xc, yy, zf], [0, 0, 1], 0.026, 0.013, { rot: 0, tint: 'rand' });
    }
  });
  // strap hinges
  const k = clamp(w / 3.2, 0.75, 1.5);
  heights.forEach((hh) => strapHinge(m, -hw + 0.004, hh, zf, hw * 0.7, k, hw > 1.2 ? 2 : 1, rg));
  if (apex - hs > 1.2) { // a shorter false strap in the head of the arch
    const yy = hs + (apex - hs) * 0.45, xe = xEdge(yy);
    strapHinge(m, xe + 0.02, yy, zf, -xe * 0.62, k * 0.8, 1, rg);
  }
  // ring pull on a rose plate
  const px = -0.17 * k - 0.03, py = 1.12;
  const rose = []; for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, rr = 0.062 * (1 + 0.13 * Math.cos(8 * a)); rose.push([px + Math.cos(a) * rr, py + Math.sin(a) * rr]); }
  m.extrude('iron', rose, [], zf, zf + 0.006, { back: false });
  rivet(m, 'iron', [px, py, zf + 0.006], [0, 0, 1], 0.024, 0.02, 8);
  tube(m, 'iron', [[px - 0.02, py - 0.012, zf + 0.004], [px - 0.02, py - 0.02, zf + 0.03], [px + 0.02, py - 0.02, zf + 0.03], [px + 0.02, py - 0.012, zf + 0.004]], 0.006, { seg: 5 });
  m.add(ringAt('iron', [px, py - 0.02 - 0.062, zf + 0.026], [0, 0.25, 1], 0.066, 0.011, { seg: 16, sides: 6 }));
  return m;
}

/**
 * Great double-leaf oak door for a pointed opening. o.w (width), o.hs (springing height), o.r (arch radius, as paths.archPts),
 * o.open (radians, or [left, right]; positive swings inward toward −Z), o.th, o.seed.
 * Origin: centre of the threshold; leaves lie in the XY plane centred on z = 0; the iron-bound outer face looks to +Z.
 * Each leaf is two skins of oak boards (vertical outside, horizontal inside) clenched with nails, hung on scrolled strap hinges.
 */
export function door(o = {}) {
  const w0 = o.w ?? 3.2, hs = o.hs ?? 3.4, r0 = o.r ?? w0 * 0.95, th = o.th ?? 0.09, rg = RNG(o.seed ?? 5);
  const w = w0 - 0.016, r = r0 - 0.008, open = Array.isArray(o.open) ? o.open : [o.open || 0, o.open || 0], m = new Mesh();
  const L = greatLeaf({ w, hs, r, th, rg }), R = greatLeaf({ w, hs, r, th, rg });
  // astragal on the right leaf covers the meeting joint
  const apex = hs + archRise(w, r);
  R.sweep('oak', [[0.03, -0.02], [0.03, 0.012], [0.018, 0.026], [-0.018, 0.026], [-0.03, 0.012], [-0.03, -0.02]],
    [{ p: [0.004, 0.012, th / 2], n: [1, 0, 0], b: [0, 0, 1] }, { p: [0.004, apex - 0.05, th / 2], n: [1, 0, 0], b: [0, 0, 1] }], { tint: 'rand', closed: true, caps: true });
  m.add(L, X(T(-w / 2, 0, -th / 2), RY(open[0]), T(w / 2, 0, th / 2)));
  m.add(R, X(T(w / 2, 0, -th / 2), RY(-open[1]), T(-w / 2, 0, th / 2), S(-1, 1, 1)));
  return m;
}

/**
 * Plain ledged-and-braced single door, square-headed. o.w (1.0), o.h (2.05), o.open (rad, inward to −Z), o.hinge 'L' | 'R'.
 * Origin centre of the threshold, plane XY, outer face +Z (boards and strap hinges); ledges and braces on the inside.
 */
export function doorRect(o = {}) {
  const w = (o.w ?? 1.0) - 0.012, h = (o.h ?? 2.05) - 0.012, th = 0.034, rg = RNG(o.seed ?? 9), m = new Mesh(), hw = w / 2, y0 = 0.01;
  let x = -hw; const n = Math.max(3, Math.round(w / 0.21));
  for (let i = 0; i < n; i++) { const bw = w / n; m.add(wood('oak', [x + 0.002, y0, 0], [x + bw - 0.002, y0 + h, th], 'y', { ch: 0.004 })); x += bw; }
  const ledges = [0.22, h / 2, h - 0.22];
  for (const ly of ledges) {
    m.add(wood('oak', [-hw + 0.03, y0 + ly - 0.07, -0.032], [hw - 0.03, y0 + ly + 0.07, 0], 'x', { ch: 0.008 }));
    for (let xx = -hw + 0.1; xx < hw - 0.05; xx += w / n) nail(m, 'iron', [xx, y0 + ly, th], [0, 0, 1], 0.02, 0.01, { rot: 0 });
  }
  for (let i = 0; i < 2; i++) beam(m, 'oak', [-hw + 0.08, y0 + ledges[i] + 0.07, -0.016], [hw - 0.08, y0 + ledges[i + 1] - 0.07, -0.016], 0.03, 0.11, { n0: [0, 0, 1] });
  // two strap hinges with spear ends
  for (const ly of [ledges[0], ledges[2]]) {
    const pts = []; for (let i = 0; i <= 6; i++) pts.push([-hw + 0.004 + (w * 0.62) * i / 6, y0 + ly, th]);
    bar(m, 'iron', pts, (t) => 0.055 - 0.02 * t, () => 0.008, { plane: [0, 0, 1], sit: true, opt: { noCollide: true } });
    spearLeaf(m, [-hw + w * 0.62 - 0.01, y0 + ly], 0, th, 0.13, 0.07);
    m.add(new Mesh().lathe('iron', [[0, -0.05], [0.017, -0.05], [0.022, -0.042], [0.022, 0.042], [0.017, 0.05], [0, 0.05]], { seg: 8 }), T(-hw + 0.01, y0 + ly, th + 0.012));
    for (let xx = -hw + 0.09; xx < -hw + w * 0.58; xx += 0.14) nail(m, 'iron', [xx, y0 + ly, th + 0.008], [0, 0, 1], 0.018, 0.01);
  }
  // ring latch
  const px = hw - 0.11, py = y0 + 1.02;
  m.box('iron', [px - 0.035, py - 0.05, th], [px + 0.035, py + 0.05, th + 0.005], { skip: 'z' });
  m.add(ringAt('iron', [px, py - 0.045, th + 0.022], [0, 0.3, 1], 0.045, 0.008, { seg: 12, sides: 5 }));
  rivet(m, 'iron', [px, py, th + 0.005], [0, 0, 1], 0.014, 0.012);
  const a = o.open || 0, left = o.hinge !== 'R';
  return new Mesh().add(m, left ? X(T(-hw, 0, 0), RY(a), T(hw, 0, 0)) : X(T(hw, 0, 0), RY(-a), T(-hw, 0, 0), S(-1, 1, 1)));
}

// ───────────────────────────────────────── the bell

/** Bell section as a closed lathe profile for mouth diameter D (lip at y = 0, crown at 0.85·D). */
function bellProfile(D) {
  const oc = [[0.5, 0], [0.4975, 0.03], [0.48, 0.082], [0.442, 0.14], [0.396, 0.215], [0.352, 0.32], [0.313, 0.44], [0.287, 0.55], [0.27, 0.65], [0.26, 0.72], [0.2555, 0.765]];
  const dense = spline(oc, 8), R = (y) => { let i = 0; while (i < dense.length - 2 && dense[i + 1][1] < y) i++; const a = dense[i], b = dense[i + 1], f = clamp((y - a[1]) / Math.max(1e-9, b[1] - a[1]), 0, 1); return a[0] + (b[0] - a[0]) * f; };
  const wires = [0.107, 0.124, 0.141, 0.386, 0.598, 0.613, 0.706, 0.721, 0.752], ww = 0.0065, wh = 0.0048;
  const ys = new Set(); for (let y = 0; y <= 0.7651; y += 0.0255) ys.add(+y.toFixed(5));
  for (const c of wires) for (const d of [-1, -0.6, 0, 0.6, 1]) ys.add(+(c + d * ww).toFixed(5));
  const outer = [...ys].sort((a, b) => a - b).map((y) => { let bump = 0; for (const c of wires) { const d = Math.abs(y - c) / ww; if (d < 1) bump = Math.max(bump, wh * Math.sqrt(1 - d * d)); } return [R(y) + bump, y]; });
  const shoulder = spline([[0.2555, 0.765], [0.249, 0.793], [0.228, 0.817], [0.19, 0.832], [0.13, 0.842], [0.06, 0.848], [0, 0.85]], 3).slice(1);
  const inner = spline([[0, 0.812], [0.07, 0.809], [0.13, 0.803], [0.185, 0.792], [0.215, 0.775], [0.228, 0.74], [0.238, 0.66], [0.254, 0.56], [0.279, 0.45], [0.313, 0.33], [0.345, 0.235], [0.372, 0.16], [0.392, 0.105], [0.413, 0.06], [0.44, 0.022], [0.467, 0.004]], 3);
  return [...outer, ...shoulder, ...inner].map((q) => [Math.max(0, q[0]) * D, q[1] * D]);
}

/**
 * Great bronze bell with canons, oak headstock, iron hoops and gudgeons, and a clapper.
 * o.d mouth diameter (1.6). Origin at the top centre of the headstock; the headstock runs along X; the mouth hangs at y ≈ −1.26·d.
 */
export function bell(o = {}) {
  const D = o.d ?? 1.6, m = new Mesh(), seg = o.seg ?? 44;
  m.lathe('bronze', bellProfile(D), { closed: true, seg, crease: 32 });
  // crown: central argent and six canons
  m.lathe('bronze', [[0.058 * D, 0.835 * D], [0.05 * D, 0.87 * D], [0.05 * D, 0.975 * D], [0.062 * D, 0.99 * D], [0.062 * D, 1.0 * D], [0, 1.0 * D]], { seg: 10 });
  const cp = spline([[0.175, 0.826], [0.196, 0.875], [0.185, 0.935], [0.13, 0.975], [0.045, 0.985]], 4);
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) / 6 * TAU, c = Math.cos(a), s = Math.sin(a);
    bar(m, 'bronze', cp.map(([rr, y]) => [rr * D * c, y * D, rr * D * s]), 0.04 * D, 0.03 * D, { plane: [-s, 0, c], ch: 0.008 * D, caps: false });
  }
  // headstock
  const hy0 = 0.995 * D, hh = 0.265 * D, hwid = 0.3 * D, hl = 1.34 * D, prof = rectP(hwid, hh, 0.07 * D);
  const hs = new Mesh().sweep('oak', prof, [{ p: [-hl / 2, hy0 + hh / 2, 0], n: [0, 0, -1], b: [0, 1, 0] }, { p: [hl / 2, hy0 + hh / 2, 0], n: [0, 0, -1], b: [0, 1, 0] }], { closed: true, caps: true });
  m.add(hs);
  for (const xk of [-0.6, -0.2, 0.2, 0.6]) { // iron hoops shrunk on round the headstock
    const loop = rectP(hwid + 0.012 * D, hh + 0.012 * D, 0.073 * D).map((q) => [xk * D, hy0 + hh / 2 + q[1], -q[0]]);
    bar(m, 'iron', loop, 0.012 * D, 0.045 * D, { closed: true, plane: [1, 0, 0] });
    for (const sz of [-1, 1]) nail(m, 'iron', [xk * D, hy0 + hh / 2, sz * (hwid / 2 + 0.012 * D)], [0, 0, sz], 0.03 * D, 0.016 * D);
  }
  for (const sg of [-1, 1]) { // gudgeons and end plates
    m.add(new Mesh().lathe('iron', [[0, 0], [0.034 * D, 0], [0.034 * D, 0.115 * D], [0.028 * D, 0.125 * D], [0, 0.125 * D]], { seg: 10 }), X(T(sg * hl / 2, hy0 + hh * 0.42, 0), RZ(-sg * PI / 2)));
    m.box('iron', [sg * hl / 2 - 0.004 * D, hy0 + hh * 0.16, -0.085 * D], [sg * hl / 2 + 0.006 * D, hy0 + hh * 0.7, 0.085 * D], { tint: 'rand' });
  }
  // strap bolts tying the canons to the headstock
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 0.085 * D, z = sz * (hwid / 2 + 0.012 * D);
    m.box('iron', [x - 0.016 * D, 0.9 * D, z - 0.005 * D], [x + 0.016 * D, hy0 + hh * 0.72, z + 0.005 * D], { tint: 'rand' });
    nail(m, 'iron', [x, hy0 + hh * 0.6, z + sz * 0.005 * D], [0, 0, sz], 0.022 * D, 0.012 * D);
    m.box('iron', [x - 0.012 * D, 0.9 * D, z - sz * 0.2 * D], [x + 0.012 * D, 0.918 * D, z + sz * 0.005 * D], { tint: 'rand' });
  }
  // clapper: staple, shaft, ball, flight
  m.add(ringAt('iron', [0, 0.795 * D, 0], [1, 0, 0], 0.022 * D, 0.007 * D, { seg: 10, sides: 5 }));
  m.lathe('iron', P([[0, 0.775 * D], [0.011 * D, 0.775 * D], [0.016 * D, 0.5 * D], [0.024 * D, 0.2 * D]], bead(0.024 * D, 0.045 * D, 0.185 * D, 0.046 * D, 6).reverse(), [[0.02 * D, 0.04 * D], [0.026 * D, 0.012 * D], [0.018 * D, 0.004 * D], [0, 0.004 * D]]).reverse(), { seg: 10 });
  return new Mesh().add(m, T(0, -(hy0 + hh), 0));
}
