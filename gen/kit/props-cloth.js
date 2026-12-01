// Cloth: banners, tapestry, carpet runner.
import { Mesh } from '../lib/mesh.js';
import { T, RX, RY, RZ, X, RNG, TAU, PI } from '../lib/math.js';
import { tube, bar, scroll2, bead, P, ringAt, nail, mouldRect } from './props-util.js';

const finialKnob = (mat, s = 1) => new Mesh().lathe(mat, P([[0.02, 0], [0.02, 0.012]], bead(0.016, 0.012, 0.07, 0.024, 5), [[0.012, 0.08], [0.004, 0.13], [0, 0.136]]).map((q) => [q[0] * s, q[1] * s]), { seg: 8, noCollide: true });

/**
 * Hanging banner. Cloth o.w × o.h (1.4 × 4.2 m) as an open sheet of o.nu × o.nv quads (8 × 24) with soft vertical folds and a
 * slight billow; UVs 0..1 over the whole cloth (u left→right seen from the front, v = 1 at the top). o.mat ('cloth_red').
 * o.mount:
 *   'hang' — turned crossbar with gilt finials hung on two cords of length o.drop (0.6); origin at the suspension height, cloth faces +Z.
 *   'wall' — bar projecting from a wall on an iron bracket with a scrolled stay; origin on the wall plane (z = 0) at the bar, cloth hangs in the YZ plane.
 *   'pole' — free-standing standard of height o.pole (6) in a stone socket, crossbar slung below the gilt spearhead; origin on the ground, cloth faces +Z.
 * Anchor 'banner' at the top centre of the cloth: s = cloth height, w = width, dir = cloth normal.
 */
export function banner(o = {}) {
  const w = o.w ?? 1.4, h = o.h ?? 4.2, mat = o.mat || 'cloth_red', mount = o.mount || 'hang', nu = o.nu ?? 8, nv = o.nv ?? 24, rg = RNG(o.seed ?? 41), m = new Mesh();
  const ph = rg() * TAU, folds = 1.5 + rg() * 0.9, A = 0.032 * w, rb = 0.024, bl = (rg() - 0.5) * 0.5 + 0.4;
  const cloth = new Mesh().grid(mat, nu, nv, (u, v) => {
    const env = Math.min(1, 0.1 + v * 1.5), x = (u - 0.5) * w * (1 - 0.045 * v);
    return [x, -v * h, rb + 0.004 + A * Math.sin(u * folds * TAU + ph) * env + 0.055 * w * v * v * (u - bl) + 0.018 * w * Math.sin(v * 5 + ph) * v];
  }, { uvf: (u, v) => [u, 1 - v], flip: true, noCollide: true, crease: 80 });
  const rod = (x0, x1, f0, f1) => { // turned bar along X
    const r = new Mesh().lathe('oak', [[0, x0], [rb, x0], [rb * 1.06, (x0 + x1) / 2], [rb, x1], [0, x1]], { seg: 8, tint: 'rand' });
    if (f1) r.add(finialKnob('gold'), T(0, x1, 0)); if (f0) r.add(finialKnob('gold'), X(T(0, x0, 0), RZ(PI)));
    return new Mesh().add(r, RZ(-PI / 2));
  };
  if (mount === 'wall') {
    const reach = 0.3, asm = new Mesh().add(cloth).add(rod(-(w / 2 + reach), w / 2 + 0.1, false, true));
    m.add(asm, X(T(0, 0, reach + w / 2), RY(-PI / 2)));
    m.extrude('iron', [[-0.05, -0.16], [0, -0.22], [0.05, -0.16], [0.05, 0.09], [0, 0.15], [-0.05, 0.09]], [], 0, 0.008, { back: false });
    for (const y of [-0.17, 0.1]) nail(m, 'iron', [0, y, 0.008], [0, 0, 1], 0.024, 0.012);
    m.add(new Mesh().lathe('iron', [[rb + 0.002, 0], [rb + 0.012, 0], [rb + 0.008, 0.05], [rb + 0.002, 0.05]], { closed: true, seg: 10 }), X(T(0, 0, 0.008), RX(PI / 2)));
    const st = scroll2({ a0: 0.95, stem: 0.6, bend: -0.55, r0: 0.05, r1: 0.014, turns: 1.05, dir: -1, step: 0.03 });
    bar(m, 'iron', st.map((q) => [0, -0.44 + q[1], 0.008 + q[0]]), 0.009, 0.026, { plane: [1, 0, 0] });
    m.anchor('banner', [0, 0, reach + w / 2], { s: h, w, dir: [-1, 0, 0] });
    return m;
  }
  const asm = new Mesh().add(cloth).add(rod(-(w / 2 + 0.1), w / 2 + 0.1, true, true));
  if (mount === 'pole') {
    const H = o.pole ?? 6, yb = H - 0.32;
    mouldRect(m, 'trim', 0.34, 0.34, [[0.05, 0], [0.05, 0.1], [0.02, 0.14], [0.02, 0.2], [0, 0.23]], { top: true, opt: { crease: 35 } });
    m.lathe('oak', [[0, 0.1], [0.042, 0.1], [0.038, H * 0.5], [0.028, H], [0, H]], { seg: 8, tint: 'rand' });
    m.lathe('iron', [[0.04, 0.23], [0.052, 0.23], [0.05, 0.3], [0.04, 0.3]], { closed: true, seg: 8 });
    m.lathe('gold', P([[0.03, H - 0.01], [0.03, H + 0.02]], bead(0.024, H + 0.02, H + 0.07, 0.022, 4), [[0.016, H + 0.08], [0.034, H + 0.16], [0.02, H + 0.3], [0.002, H + 0.42], [0, H + 0.42]]), { seg: 8 });
    m.add(asm, T(0, yb, 0.046));
    for (const s of [-1, 1]) tube(m, 'rope', [[s * (w / 2 + 0.06), yb + 0.02, 0.046], [s * 0.02, H - 0.03, 0.02]], 0.007, { seg: 5, opt: { noCollide: true } });
    m.anchor('banner', [0, yb, 0.046 + rb], { s: h, w, dir: [0, 0, 1] });
    return m;
  }
  const drop = o.drop ?? 0.6;
  m.add(asm, T(0, -drop, 0));
  for (const s of [-1, 1]) { tube(m, 'rope', [[s * (w / 2 + 0.05), 0, 0], [s * (w / 2 + 0.05), -drop, 0]], 0.007, { seg: 5, opt: { noCollide: true } }); m.add(ringAt('rope', [s * (w / 2 + 0.05), -drop, 0], [1, 0, 0], rb + 0.008, 0.007, { seg: 8, sides: 4 })); }
  m.anchor('banner', [0, -drop, rb], { s: h, w, dir: [0, 0, 1] });
  return m;
}

/**
 * Wall tapestry o.w × o.h (3 × 2.4 m) on an iron rod with rings: the top edge scallops between the rings, the cloth falls in heavy pleats.
 * UVs 0..1 over the cloth (v = 1 at the top), o.mat ('cloth_blue'). Origin on the wall plane at the centre of the rod; cloth faces +Z.
 */
export function tapestry(o = {}) {
  const w = o.w ?? 3, h = o.h ?? 2.4, mat = o.mat || 'cloth_blue', nr = Math.max(2, Math.round(w / 0.3)), nu = nr * 4, nv = o.nv ?? 14, m = new Mesh(), z0 = 0.055, sag = 0.032;
  m.grid(mat, nu, nv, (u, v) => {
    const ph = (u * nr) % 1, s = 4 * ph * (1 - ph), ridge = (1 - Math.cos(ph * TAU)) / 2;
    return [(u - 0.5) * w, -0.036 - v * h - sag * s * (1 - 0.6 * v), z0 + 0.034 * ridge * (1 - 0.4 * v) + 0.012 * Math.sin(u * 9 + v * 3) * v];
  }, { uvf: (u, v) => [u, 1 - v], flip: true, noCollide: true, crease: 80 });
  tube(m, 'iron', [[-w / 2 - 0.12, 0, z0], [w / 2 + 0.12, 0, z0]], 0.012, { seg: 6 });
  for (const s of [-1, 1]) m.add(finialKnob('iron', 0.7), X(T(s * (w / 2 + 0.12), 0, z0), RZ(-s * PI / 2)));
  for (let k = 0; k <= nr; k++) m.add(ringAt('iron', [(k / nr - 0.5) * w, -0.012, z0], [1, 0, 0], 0.023, 0.004, { seg: 8, sides: 4, opt: { noCollide: true } }));
  const nbk = w > 3.6 ? 3 : 2;
  for (let k = 0; k < nbk; k++) { const x = nbk === 2 ? (k ? 1 : -1) * (w / 2 + 0.06) : (k - 1) * (w / 2 + 0.06); m.box('iron', [x - 0.012, -0.014, 0], [x + 0.012, 0.014, z0 + 0.018]); m.box('iron', [x - 0.03, -0.05, 0], [x + 0.03, 0.05, 0.006], { skip: 'z' }); }
  return m;
}

/**
 * Carpet runner lying on the floor: o.w wide (1.6), 2 cm thick, fringed ends. Runs from the origin along +Z for o.len (10),
 * or follows o.path (array of [x,y,z] centre-line points). o.yAt(x,z) → floor height lets it drape over steps
 * (risers are found by bisection and the carpet turns down them squarely).
 * UVs: u = 0..o.tile (2) across the width — one repeat of the carpet texture at its 2 m tile — v = distance along × tile / w, so the weave is not stretched.
 */
export function carpetRunner(o = {}) {
  const w = o.w ?? 1.6, th = 0.02, tile = o.tile ?? 2, rg = RNG(o.seed ?? 43), m = new Mesh(), ds = o.ds ?? 0.2;
  const path = o.path || [[0, 0, 0], [0, 0, o.len ?? 10]], cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2]));
  const L = cum[cum.length - 1];
  const at = (s) => { // centre-line point at plan distance s (clamped), with plan tangent
    let k = 0; while (k < path.length - 2 && cum[k + 1] < s) k++;
    const a = path[k], b = path[k + 1], f = (s - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k]), dl = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const x = a[0] + (b[0] - a[0]) * f, z = a[2] + (b[2] - a[2]) * f, yy = o.yAt ? o.yAt(x, z) : null;
    return { x, z, tx: (b[0] - a[0]) / dl, tz: (b[2] - a[2]) / dl, y: yy ?? a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, f)) };
  };
  const ss = [], risers = [];
  const push = (s, y, shift = 0) => ss.push({ s: s + shift, y, reg: shift === 0 });
  const scan = (a, b) => { // find risers between plan distances a and b
    const ya = at(a).y, yb = at(b).y;
    if (Math.abs(ya - yb) < 0.03 || b - a < 1e-4) return;
    let lo = a, hi = b; for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (Math.abs(at(mid).y - ya) < 0.012) lo = mid; else hi = mid; }
    const yh = at(hi).y, sh = yh < ya ? th : -th; push(lo, ya, sh); push(hi, yh, sh); risers.push({ s0: lo, sh, ya, yh }); scan(hi + 1e-4, b);
  };
  const n = Math.max(1, Math.ceil(L / ds));
  for (let i = 0; i <= n; i++) { const s = L * i / n; push(s, at(s).y); if (i < n) scan(s, L * (i + 1) / n); }
  for (const q of ss) if (q.reg) for (const r of risers) { // keep ordinary samples from cutting the squared-off turn at a riser
    if (r.sh > 0 && q.s > r.s0 - 1e-6 && q.s < r.s0 + r.sh + 1e-6) q.y = r.ya;
    if (r.sh < 0 && q.s > r.s0 + r.sh - 1e-6 && q.s < r.s0 + 1e-3) q.y = r.yh;
  }
  ss.sort((p, q) => p.s - q.s || 0);
  const rows = ss.map((q, i) => { const c = at(Math.min(L, Math.max(0, q.s))), over = q.s - Math.min(L, Math.max(0, q.s)), wob = 0.012 * Math.sin(q.s * 1.7 + 1) + 0.006 * Math.sin(q.s * 4.3), lift = 0.003 * Math.sin(q.s * 2.9 + 2);
    const cx = c.x + c.tx * over, cz = c.z + c.tz * over, nx = c.tz, nz = -c.tx; // left of travel = up × t
    return { L: [cx + nx * (w / 2 + wob), q.y + th + lift, cz + nz * (w / 2 + wob)], R: [cx - nx * (w / 2 - wob), q.y + th + lift, cz - nz * (w / 2 - wob)], t: [c.tx, c.tz] }; });
  let v = 0; const k = tile / w, g = ++m.gseq, gs = ++m.gseq, dn = (p) => [p[0], p[1] - th, p[2]];
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i], b = rows[i + 1], d = Math.hypot(b.L[0] - a.L[0] + b.R[0] - a.R[0], b.L[1] - a.L[1] + b.R[1] - a.R[1], b.L[2] - a.L[2] + b.R[2] - a.R[2]) / 2, v1 = v + d * k;
    m.quad('carpet', a.L, a.R, b.R, b.L, { group: g, crease: 50, uv: [[0, v], [tile, v], [tile, v1], [0, v1]] });
    m.quad('carpet', a.L, b.L, dn(b.L), dn(a.L), { group: gs, uv: [[0, v], [0, v1], [0.02, v1], [0.02, v]] });
    m.quad('carpet', b.R, a.R, dn(a.R), dn(b.R), { group: gs, uv: [[tile, v1], [tile, v], [tile - 0.02, v], [tile - 0.02, v1]] });
    v = v1;
  }
  const ends = [[rows[0], -1], [rows[rows.length - 1], 1]];
  for (const [r, sg] of ends) {
    if (sg < 0) m.quad('carpet', r.R, r.L, dn(r.L), dn(r.R), { uv: [[tile, 0], [0, 0], [0, 0.02], [tile, 0.02]] }); else m.quad('carpet', r.L, r.R, dn(r.R), dn(r.L), { uv: [[0, v], [tile, v], [tile, v - 0.02], [0, v - 0.02]] });
    const nf = Math.round(w / 0.028), fy = r.L[1] - th + 0.003;
    for (let i = 0; i < nf; i++) { // fringe
      const f0 = i / nf, f1 = (i + 0.8) / nf, a = [r.L[0] + (r.R[0] - r.L[0]) * f0, fy + 0.006, r.L[2] + (r.R[2] - r.L[2]) * f0], b = [r.L[0] + (r.R[0] - r.L[0]) * f1, fy + 0.006, r.L[2] + (r.R[2] - r.L[2]) * f1];
      const len = 0.055 + rg() * 0.03, sk = (rg() - 0.5) * 0.02, tip = [(a[0] + b[0]) / 2 + r.t[0] * sg * len + r.t[1] * sk, fy, (a[2] + b[2]) / 2 + r.t[1] * sg * len - r.t[0] * sk];
      if (sg > 0) m.tri('rope', a, b, tip, { noCollide: true, tint: 'rand' }); else m.tri('rope', a, tip, b, { noCollide: true, tint: 'rand' });
    }
  }
  return m;
}
