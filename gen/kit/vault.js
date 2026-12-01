// Rib vaults, barrel vaults, shafts and piers.
import { Mesh, F_NOCOL } from '../lib/mesh.js';
import { T, RX, X, norm, cross, sub } from '../lib/math.js';
import { archY, archRise } from '../lib/paths.js';
import * as PR from './profiles.js';

const TAU = Math.PI * 2;

/** Frames along a curve hanging under a vault: n = horizontal across the rib, b = into the room (downward normal). */
function ribFrames(pts) {
  const out = [], n = pts.length; let u = 0;
  for (let i = 0; i < n; i++) {
    const t = norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]));
    let h = cross([0, 1, 0], t); const hl = Math.hypot(...h) || 1; h = h.map((v) => v / hl);
    let b = cross(t, h); if (b[1] > 0) b = b.map((v) => -v);
    if (i > 0) u += Math.hypot(...sub(pts[i], pts[i - 1]));
    out.push({ p: pts[i], n: h, b: norm(b), u });
  }
  return out;
}

/**
 * Quadripartite rib vault over one bay. Origin at the centre of the bay on the floor; bay spans x ∈ ±w/2, z ∈ ±d/2.
 * o: {w, d, hs (springing height), rise (crown above springing), sharp = 0.85 (arch radius / span; 0.5 round … 1 equilateral),
 *     web = 'plaster', rib = 'trim', ribW = 0.26, ribD = 0.3,
 *     ribs: {diag = true, n, s, e, w (transverse / wall ribs on that side), ridge}, boss = true, seg = 10}
 */
export function vaultBay(o) {
  const { w, d, hs, rise } = o, sharp = o.sharp ?? 0.85, m = new Mesh(), web = o.web || 'plaster', ribM = o.rib || 'trim';
  const R0 = archRise(2, 2 * sharp), F = (t) => archY(2, 2 * sharp, Math.max(-1, Math.min(1, t))) / R0;
  const ns = o.seg ?? 10, nq = Math.max(4, Math.round(ns * 0.6));
  // arc length along the profile, for UVs
  const al = (t, half) => { let s = 0, px = 0, py = rise; const k = 12, at = Math.abs(t); for (let i = 1; i <= k; i++) { const x = at * i / k * half, y = rise * F(at * i / k); s += Math.hypot(x - px, y - py); px = x; py = y; } return t < 0 ? -s : s; };
  const cell = (ax, sign) => m.grid(web, ns * 2, nq, (u, v) => {
    const s = u * 2 - 1, q = v, y = hs + rise * F(s * q);
    return ax === 'z' ? [s * q * w / 2, y, sign * q * d / 2] : [sign * q * w / 2, y, s * q * d / 2];
  }, { flip: ax === 'z' ? sign < 0 : sign > 0, crease: 50, uvf: (u, v) => { const s = u * 2 - 1, q = v; return ax === 'z' ? [al(s * q, w / 2), sign * q * d / 2] : [al(s * q, d / 2), sign * q * w / 2]; } });
  cell('z', 1); cell('z', -1); cell('x', 1); cell('x', -1);
  const rp = PR.rib(o.ribW ?? 0.26, o.ribD ?? 0.3), rb = o.ribs || {}, k = ns * 2;
  const curve = (f) => { const pts = []; for (let i = 0; i <= k; i++) pts.push(f(i / k * 2 - 1)); return pts; };
  const sw = (pts, prof = rp) => m.sweep(ribM, prof, ribFrames(pts), { closed: true, caps: true, crease: 50 });   // capped: a rib end that overhangs its capital is still solid stone
  if (rb.diag !== false) {
    sw(curve((t) => [t * w / 2, hs + rise * F(t), t * d / 2]));
    sw(curve((t) => [t * w / 2, hs + rise * F(t), -t * d / 2]));
  }
  const big = PR.rib((o.ribW ?? 0.26) * 1.25, (o.ribD ?? 0.3) * 1.2);
  if (rb.s) sw(curve((t) => [t * w / 2, hs + rise * F(t), d / 2]), big);
  if (rb.n) sw(curve((t) => [t * w / 2, hs + rise * F(t), -d / 2]), big);
  if (rb.e) sw(curve((t) => [w / 2, hs + rise * F(t), t * d / 2]), big);
  if (rb.w) sw(curve((t) => [-w / 2, hs + rise * F(t), t * d / 2]), big);
  if (rb.ridge) { sw([[0, hs + rise, -d / 2], [0, hs + rise, d / 2]]); sw([[-w / 2, hs + rise, 0], [w / 2, hs + rise, 0]]); }
  if (o.boss !== false) {
    const r = (o.ribW ?? 0.26) * 1.15;
    m.add(new Mesh().lathe(o.bossMat || ribM, [[0, 0], [r * 0.9, 0], [r * 1.25, r * 0.25], [r * 1.25, r * 0.5], [r * 0.95, r * 0.62], [r * 0.95, r * 0.78], [r * 0.5, r * 0.98], [r * 0.5, r * 1.12], [r * 0.2, r * 1.3], [0, r * 1.36]], { seg: 12 }), X(T(0, hs + rise - (o.ribD ?? 0.3) * 0.2, 0), RX(Math.PI)));
  }
  return m.flag(F_NOCOL);
}

/**
 * A broad transverse arch (arc doubleau) under a vault: a square-edged band with hollow-chamfered arrises.
 * Stands at x = 0 and spans z ∈ ±d/2, following the same curve as vaultBay's transverse ribs.
 * o: {d, hs, rise, w = 0.6 (width along x), depth = 0.28, sharp = 0.85, mat = 'trim', seg = 10}
 */
export function archBand(o) {
  const { d, hs, rise } = o, sharp = o.sharp ?? 0.85, w = o.w ?? 0.6, dp = o.depth ?? 0.28, m = new Mesh();
  const R0 = archRise(2, 2 * sharp), F = (t) => archY(2, 2 * sharp, Math.max(-1, Math.min(1, t))) / R0;
  const k = (o.seg ?? 10) * 2, pts = [];
  for (let i = 0; i <= k; i++) { const t = i / k * 2 - 1; pts.push([0, hs + rise * F(t), t * d / 2]); }
  const a = w / 2, c = Math.min(0.075, dp * 0.3), prof = [[-a, -0.05], [a, -0.05], [a, dp - c - 0.02], [a - 0.02, dp - c]];
  for (let i = 1; i <= 3; i++) { const q = i / 4 * Math.PI / 2; prof.push([a - 0.02 - c * Math.sin(q), dp - c * Math.cos(q)]); }
  prof.push([a - 0.02 - c, dp], [-(a - 0.02 - c), dp]);
  for (let i = 3; i >= 1; i--) { const q = i / 4 * Math.PI / 2; prof.push([-(a - 0.02 - c * Math.sin(q)), dp - c * Math.cos(q)]); }
  prof.push([-(a - 0.02), dp - c], [-a, dp - c - 0.02]);
  m.sweep(o.mat || 'trim', prof, ribFrames(pts), { closed: true, caps: true, crease: 40 });
  return m.flag(F_NOCOL);
}

/**
 * Pointed barrel vault running along +Z from 0 to len, centred on x = 0. o: {w, len, hs, r, web, ribEvery (m), rib}
 */
export function barrelVault(o) {
  const { w, len, hs, r } = o, m = new Mesh(), ns = o.seg ?? 12;
  const nz = Math.max(1, Math.round(len / 2));
  const al = (x) => { let s = 0, px = 0, py = archY(w, r, 0); const k = 10, ax = Math.abs(x); for (let i = 1; i <= k; i++) { const xx = ax * i / k, y = archY(w, r, xx); s += Math.hypot(xx - px, y - py); px = xx; py = y; } return x < 0 ? -s : s; };
  m.grid(o.web || 'plaster', ns * 2, nz, (u, v) => { const x = (u * 2 - 1) * w / 2; return [x, hs + archY(w, r, x), v * len]; }, { crease: 50, uvf: (u, v) => [al((u * 2 - 1) * w / 2), v * len] });
  if (o.ribEvery) {
    const n = Math.max(1, Math.round(len / o.ribEvery)), rp = PR.rib(o.ribW ?? 0.3, o.ribD ?? 0.28);
    for (let i = 0; i <= n; i++) {
      const z = len * i / n, pts = []; for (let j = 0; j <= ns * 2; j++) { const x = (j / (ns * 2) * 2 - 1) * w / 2; pts.push([x, hs + archY(w, r, x), z]); }
      m.sweep(o.rib || 'trim', rp, ribFrames(pts), { closed: true, crease: 50 });
    }
  }
  return m;
}

/**
 * Shaft with moulded base and capital. Origin at the centre of the base, total height h (floor to top of abacus).
 * o: {r = 0.14, h = 3, seg = 14, mat = 'trim', base = true, cap = true, plinth = true (square sub-base), abacus: 'round' | 'square' | 'oct'}
 */
export function colonnette(o = {}) {
  const r = o.r ?? 0.14, h = o.h ?? 3, mat = o.mat || 'trim', seg = o.seg ?? (r < 0.11 ? 8 : 12), m = new Mesh();
  const thin = (p) => (r < 0.125 ? p.filter((_, i) => i % 2 === 0 || i === p.length - 1) : p);
  const ph = o.plinth === false ? 0 : r * 1.3, bh = o.base === false ? 0 : r * 1.5, ch = o.cap === false ? 0 : r * (o.capH ?? 2.3);
  if (ph) m.box(mat, [-r * 1.7, 0, -r * 1.7], [r * 1.7, ph, r * 1.7], { ch: r * 0.12, skip: 'y' });
  if (bh) m.lathe(mat, thin(PR.baseProfile(r, bh)).map((q) => [q[0], q[1] + ph]), { seg });
  m.lathe(mat, bh ? [[r, ph + bh], [r, h - ch]] : [[0, 0], [r, 0], [r, h - ch]], { seg });   // a shaft without a base is closed underneath
  if (ch) {
    const cp = thin(PR.capitalProfile(r, ch, o.spread ?? 1.75)).map((q) => [q[0], q[1] + h - ch]);
    if (o.abacus === 'square' || o.abacus === 'oct') {
      m.lathe(mat, cp.slice(0, -3), { seg });
      const R = r * (o.spread ?? 1.75) * 1.02, a = ch * 0.14;
      if (o.abacus === 'square') m.box(mat, [-R, h - a * 1.6, -R], [R, h, R], { ch: a * 0.3 });
      else m.lathe(mat, [[0, h - a * 1.6], [R * 1.08, h - a * 1.6], [R * 1.08, h], [0, h]], { seg: 8, crease: 20, a0: Math.PI / 8, a1: TAU + Math.PI / 8 });
    } else m.lathe(mat, cp, { seg });
  }
  return m;
}

/**
 * Clustered pier: a round core with attached shafts sharing a moulded base and capital.
 * o: {R = 0.5 (core radius), h, shafts = 8, rs = 0.13, baseH = 0.9, capH = 0.7, mat}
 */
export function pier(o = {}) {
  const R = o.R ?? 0.5, h = o.h ?? 8, ns = o.shafts ?? 8, rs = o.rs ?? R * 0.26, mat = o.mat || 'trim', m = new Mesh();
  const bh = o.baseH ?? R * 1.8, ch = o.capH ?? R * 1.4, RR = R + rs * 1.1;
  // polygonal plinth, then the moulded base
  m.lathe(mat, [[0, 0], [RR * 1.32, 0], [RR * 1.32, bh * 0.45], [RR * 1.22, bh * 0.52], [0, bh * 0.52]], { seg: 8, crease: 20, a0: Math.PI / 8, a1: TAU + Math.PI / 8 });
  m.lathe(mat, PR.baseProfile(RR, bh * 0.48).map((q) => [q[0] * 0.98, q[1] + bh * 0.52]), { seg: 28 });
  m.lathe(mat, [[R, bh], [R, h - ch]], { seg: 24 });
  for (let i = 0; i < ns; i++) {
    const a = TAU * i / ns, big = ns === 8 && i % 2 === 0, r = big ? rs * 1.25 : rs * 0.85;
    m.add(new Mesh().lathe(mat, [[0, bh * 0.9], [r, bh * 0.9], [r, h - ch + 0.05], [0, h - ch + 0.05]], { seg: 10 }), T(Math.cos(a) * (R + r * 0.35), 0, Math.sin(a) * (R + r * 0.35)));
  }
  m.lathe(mat, PR.capitalProfile(RR * 1.04, ch, 1.3).map((q) => [q[0], q[1] + h - ch]), { seg: 28 });
  return m;
}
