// Stairs, roofs, parapets and applied ornament.
import { Mesh, F_NOCOL } from '../lib/mesh.js';
import { T, RY, X } from '../lib/math.js';
import { polyFrames, archFrames, archOutline, arcFrames } from '../lib/paths.js';
import * as PR from './profiles.js';
import { colonnette } from './vault.js';
import { finial, crocket } from './castle.js';

const TAU = Math.PI * 2;

/** Place a local frame so that local +X runs from A to B on the ground plane (y = A[1]); local +Z is to the RIGHT of travel. */
export function along(A, B) {
  const dx = B[0] - A[0], dz = B[2] - A[2], l = Math.hypot(dx, dz) || 1, x = [dx / l, 0, dz / l];
  return new Float64Array([x[0], 0, x[2], 0, 0, 1, 0, 0, -x[2], 0, x[0], 0, A[0], A[1], A[2], 1]);
}
export const span = (A, B) => Math.hypot(B[0] - A[0], B[2] - A[2]);

/**
 * Straight flight. Ascends along +X from (0,0) to (n·tread, n·rise); width along z ∈ ±w/2. Solid masonry with moulded nosings.
 * A collide-only ramp is added (the steps themselves do not collide).  o: {w, n, rise = 0.165, tread = 0.34, mat = 'step', side = 'ashlar'}
 */
export function stairs(o) {
  const { w, n } = o, rise = o.rise ?? 0.165, tr = o.tread ?? 0.34, m = new Mesh(), mat = o.mat || 'step';
  const p = new PR.Prof().to(n * tr + 0.02, n * rise);
  for (let i = n - 1; i >= 0; i--) {
    const x = i * tr, y = (i + 1) * rise;
    p.to(x - 0.022, y).to(x - 0.034, y - 0.012).to(x - 0.034, y - 0.036).to(x - 0.022, y - 0.05).to(x, y - 0.052).to(x, y - rise);
  }
  m.sweep(mat, p.get(), polyFrames([[0, 0, -w / 2], [0, 0, w / 2]]), { noCollide: true, crease: 50 });
  if (o.sides !== false) {
    const poly = [[0, 0], [n * tr, 0], [n * tr, n * rise]];
    for (let i = n - 1; i >= 0; i--) poly.push([i * tr, (i + 1) * rise], [i * tr, i * rise]);
    poly.pop();
    m.extrude(o.side || 'ashlar', poly, [], -w / 2, w / 2, { side: false });
  }
  m.quad('dark', [-0.25, -0.02, w / 2], [n * tr, n * rise, w / 2], [n * tr, n * rise, -w / 2], [-0.25, -0.02, -w / 2], { colOnly: true });
  return m;
}

/**
 * Gabled roof. Ridge along +X from 0 to L at z = 0; eave plane at y = 0; eaves at z = ±(W/2 + over).
 * o: {L, W, pitch = 58 (deg), over = 0.35, thick = 0.16, under = 'oak' | null, crest = true, hipA / hipB (hipped ends)}
 */
export function gableRoof(o) {
  const { L, W } = o, pitch = (o.pitch ?? 58) * Math.PI / 180, ov = o.over ?? 0.35, th = o.thick ?? 0.16, m = new Mesh();
  const hw = W / 2 + ov, rh = (W / 2) * Math.tan(pitch), y0 = -ov * Math.tan(pitch), sl = Math.hypot(hw, rh - y0), under = o.under === undefined ? 'oak' : o.under;
  const xa = (t) => (o.hipA ? t * W / 2 - ov * (1 - t) : 0), xb = (t) => (o.hipB ? L - t * W / 2 + ov * (1 - t) : L);
  const ny = Math.max(2, Math.round(sl / 1.5)), nx = Math.max(1, Math.round(L / 2));
  for (const s of [1, -1]) {
    // t = 0 at the eave, 1 at the ridge; hipped ends pull the slope in toward the ridge
    const f = (u, t) => { const xs = xa(t), xe = xb(t); return [xs + (xe - xs) * u, y0 + (rh - y0) * t, s * hw * (1 - t)]; };
    m.grid('slate', nx, ny, f, { flip: s < 0, uvf: (u, t) => [f(u, t)[0], t * sl] });
    if (under) m.grid(under, nx, ny, (u, t) => { const q = f(u, t); return [q[0], q[1] - th, q[2]]; }, { flip: s > 0, uvf: (u, t) => [t * sl, f(u, t)[0]] });
    // eave edge closing the thickness
    const e0 = [xa(0), y0, s * hw], e1 = [xb(0), y0, s * hw], d0 = [xa(0), y0 - th, s * hw], d1 = [xb(0), y0 - th, s * hw];
    if (s > 0) m.quad('oak', d0, d1, e1, e0); else m.quad('oak', d1, d0, e0, e1);
  }
  for (const [hip, dir] of [[o.hipA, 1], [o.hipB, -1]]) {
    const x0 = dir > 0 ? 0 : L;
    if (!hip) { // verge: close the roof thickness at a plain gable end
      for (const s of [1, -1]) { const a = [x0, y0, s * hw], b = [x0, rh, 0], a2 = [x0, y0 - th, s * hw], b2 = [x0, rh - th, 0]; if ((s > 0) === (dir > 0)) m.quad('oak', a, b, b2, a2); else m.quad('oak', a2, b2, b, a); }
      continue;
    }
    const f = (u, t) => [x0 + dir * (t * W / 2 - ov * (1 - t)), y0 + (rh - y0) * t, (u * 2 - 1) * hw * (1 - t)];
    m.grid('slate', Math.max(1, Math.round(W / 2)), ny, f, { flip: dir < 0, uvf: (u, t) => [f(u, t)[2], t * sl] });
    if (under) m.grid(under, Math.max(1, Math.round(W / 2)), ny, (u, t) => { const q = f(u, t); return [q[0] + dir * th * 0.5, q[1] - th, q[2]]; }, { flip: dir > 0, uvf: (u, t) => [t * sl, f(u, t)[2]] });
  }
  // lead ridge roll and iron cresting
  const r0 = o.hipA ? W / 2 : -0.05, r1 = o.hipB ? L - W / 2 : L + 0.05;
  const circ = []; for (let i = 0; i < 8; i++) circ.push([Math.cos(TAU * i / 8) * 0.085, Math.sin(TAU * i / 8) * 0.085 + 0.03]);
  m.sweep('lead', circ, polyFrames([[r0, rh, 0], [r1, rh, 0]]), { closed: true, caps: true });
  m.sweep('lead', [[0.24, -0.26], [0.03, 0.05], [-0.03, 0.05], [-0.24, -0.26]], polyFrames([[r0, rh + 0.02, 0], [r1, rh + 0.02, 0]]), { closed: true, caps: true });
  if (o.crest !== false) {
    const n = Math.max(1, Math.round((r1 - r0) / 0.42)), st = (r1 - r0) / n, out = [[r0, 0]];
    for (let i = 0; i < n; i++) { const x = r0 + i * st; out.push([x + st * 0.2, 0.05], [x + st * 0.3, 0.22], [x + st * 0.36, 0.2], [x + st * 0.5, 0.48], [x + st * 0.64, 0.2], [x + st * 0.7, 0.22], [x + st * 0.8, 0.05], [x + st, 0]); }
    m.add(new Mesh().extrude('iron', out, [], -0.012, 0.012, { noCollide: true }), T(0, rh + 0.1, 0));
  }
  return m;
}

/** Pyramid / hipped roof on a rectangle w × d (x, z), apex height h, eave at y = 0. Slated, lead finial. */
export function pyramidRoof(o) {
  const { w, d, h } = o, ov = o.over ?? 0.3, m = new Mesh(), a = w / 2 + ov, b = d / 2 + ov, rl = Math.max(0, (w - d) / 2);
  const ring = (t) => { const x = a + (rl - a) * t, z = b * (1 - t), y = h * t - ov * 1.2 * (1 - t); return [[x, y, z], [-x, y, z], [-x, y, -z], [x, y, -z]]; };
  m.loft('slate', [ring(0), ring(0.5), ring(1)], { crease: 20, uvf: (j, k) => [k * (k % 2 ? d : w), j * Math.hypot(h, b) / 2] });
  m.quad('oak', [a, -ov * 1.2, b], [a, -ov * 1.2, -b], [-a, -ov * 1.2, -b], [-a, -ov * 1.2, b]);
  if (o.finial !== false) m.lathe('lead', [[0.1, h - 0.1], [0.18, h], [0.2, h + 0.15], [0.1, h + 0.3], [0.06, h + 0.7], [0.14, h + 0.85], [0.06, h + 1.05], [0, h + 1.1]], { seg: 8 });
  return m;
}

/** Octagonal lead spire with rolls on the arrises, a knop and a cross. Origin at the centre of the base. o: {R, h} */
export function spire(o) {
  const { R, h } = o, m = new Mesh(), mat = o.mat || 'lead';
  const ring = (r, y) => { const q = []; for (let i = 0; i < 8; i++) q.push([Math.cos(TAU * (i + 0.5) / 8) * r, y, -Math.sin(TAU * (i + 0.5) / 8) * r]); return q; };
  m.loft(mat, [ring(R * 1.12, -0.15), ring(R * 1.06, 0), ring(R * 0.93, h * 0.07), ring(R * 0.5, h * 0.5), ring(0.07, h)], { crease: 15 });
  const circ = []; for (let i = 0; i < 6; i++) circ.push([Math.cos(TAU * i / 6) * 0.05, Math.sin(TAU * i / 6) * 0.05]);
  for (let i = 0; i < 8; i++) {
    const a = TAU * (i + 0.5) / 8, c = Math.cos(a), s = -Math.sin(a);
    m.sweep(mat, circ, polyFrames([[c * R * 1.06, 0, s * R * 1.06], [c * R * 0.93, h * 0.07, s * R * 0.93], [c * R * 0.5, h * 0.5, s * R * 0.5], [c * 0.07, h, s * 0.07]], { up: [-s, 0, c] }), { closed: true });
  }
  m.lathe(o.knop || 'gold', [[0.06, h - 0.1], [0.2, h + 0.05], [0.26, h + 0.25], [0.2, h + 0.45], [0.07, h + 0.55], [0, h + 0.56]], { seg: 10 });
  m.box('iron', [-0.025, h + 0.5, -0.025], [0.025, h + 2.1, 0.025]); m.box('iron', [-0.42, h + 1.45, -0.02], [0.42, h + 1.51, 0.02]);
  return m;
}

/** Closed outline of an n-foil centred on (0,0) fitting inside radius rho. */
export function foilOutline(rho, n = 4, phi0 = Math.PI / 4, k = 6) {
  const q = 1.03, s = Math.sin(Math.PI / n), dl = rho / (1 + q * s), rl = rho - dl, pts = [];
  const dc = dl * Math.cos(Math.PI / n) + Math.sqrt(Math.max(0, rl * rl - dl * dl * s * s));
  for (let i = 0; i < n; i++) {
    const ph = phi0 + TAU * i / n, lx = dl * Math.cos(ph), ly = dl * Math.sin(ph);
    let al = Math.atan2(dc * Math.sin(ph + Math.PI / n) - ly, dc * Math.cos(ph + Math.PI / n) - lx) - ph; while (al < 0) al += TAU; while (al > Math.PI) al -= TAU; al = Math.abs(al);
    for (let j = 0; j < k; j++) { const a = ph - al + 2 * al * j / k; pts.push([lx + rl * Math.cos(a), ly + rl * Math.sin(a)]); }
  }
  return pts;
}

/**
 * Pierced Gothic parapet (quatrefoils). Runs along +X from 0 to L; centred on z = 0; base at y = 0.
 * o: {h = 1.1, t = 0.2, panel ≈ 1.0, post: true (end posts)}
 */
export function balustrade(L, o = {}) {
  const h = o.h ?? 1.1, t = o.t ?? 0.2, mat = o.mat || 'trim', m = new Mesh();
  const n = Math.max(1, Math.round(L / (o.panel ?? 1.0))), pw = L / n, b0 = 0.16, b1 = h - 0.14;
  const holes = [];
  for (let i = 0; i < n; i++) {
    const cx = (i + 0.5) * pw, cy = (b0 + b1) / 2, rr = Math.min(pw * 0.5 - 0.09, (b1 - b0) / 2 - 0.05);
    holes.push(foilOutline(rr, 4, Math.PI / 4, 10).map((q) => [cx + q[0], cy + q[1]]));
  }
  m.extrude(mat, [[0, 0], [L, 0], [L, h - 0.1], [0, h - 0.1]], holes, -t * 0.32, t * 0.32, {});
  m.sweep(mat, PR.coping(t + 0.1, 0.16), polyFrames([[0, h - 0.11, 0], [L, h - 0.11, 0]]), { closed: true, caps: true });
  m.sweep(mat, [[-t / 2 - 0.03, 0], [t / 2 + 0.03, 0], [t / 2 + 0.03, 0.08], [t * 0.34, 0.15], [-t * 0.34, 0.15], [-t / 2 - 0.03, 0.08]], polyFrames([[0, 0, 0], [L, 0, 0]]), { closed: true, caps: true });
  for (let i = 0; i <= n; i++) m.box(mat, [i * pw - 0.045, 0.1, -t * 0.42], [i * pw + 0.045, h - 0.08, t * 0.42], { ch: 0.015 });
  return m;
}

/** Newel / parapet pier with a moulded cap. Origin at base centre. */
export function newel(o = {}) {
  const s = o.s ?? 0.5, h = o.h ?? 1.5, mat = o.mat || 'trim', m = new Mesh(), a = s / 2;
  m.box(mat, [-a, 0, -a], [a, h, a], { ch: s * 0.06, skip: 'y' });
  const loop = (d, y) => polyFrames([[a + d, y, a + d], [-a - d, y, a + d], [-a - d, y, -a - d], [a + d, y, -a - d]], { closed: true });
  m.sweep(mat, PR.plinthCap(s * 0.12, s * 0.4), loop(0, 0), { loop: true });
  m.sweep(mat, PR.cornice(s * 0.55), loop(0, h - s * 0.2), { loop: true });
  m.loft(mat, [[[a * 1.25, h, a * 1.25], [-a * 1.25, h, a * 1.25], [-a * 1.25, h, -a * 1.25], [a * 1.25, h, -a * 1.25]], [[0.04, h + s * 0.5, 0.04], [-0.04, h + s * 0.5, 0.04], [-0.04, h + s * 0.5, -0.04], [0.04, h + s * 0.5, -0.04]]], { capEnd: true, crease: 20 });
  if (o.finial !== false) m.add(finial(s * 0.7, mat), T(0, h + s * 0.45, 0));
  return m;
}

/**
 * Blind arcade applied to a wall face. Runs along +X from 0 to L on the plane z = 0 (projecting +Z); floor at y = 0.
 * o: {h = 3.2 (to the top of the arches), n (bays) or bay ≈ 1.2, bench = 0.45 (plinth seat height), proj = 0.16}
 */
export function blindArcade(L, o = {}) {
  const h = o.h ?? 3.2, mat = o.mat || 'trim', m = new Mesh(), proj = o.proj ?? 0.16;
  const n = o.n ?? Math.max(1, Math.round(L / (o.bay ?? 1.2))), bw = L / n, bench = o.bench ?? 0.45, r = 0.06 + bw * 0.035;
  const aw = bw - 2 * r * 1.2, ar = aw * 0.78, rise = Math.sqrt(ar * ar - (ar - aw / 2) ** 2), ys = h - rise - 0.1;
  if (bench > 0) { m.box(mat, [0, 0, 0], [L, bench - 0.06, proj + 0.14], { skip: 'yz' }); m.sweep(mat, PR.slabCap(proj + 0.2, 0.07), polyFrames([[0, bench - 0.07, (proj + 0.14) / 2 - 0.01], [L, bench - 0.07, (proj + 0.14) / 2 - 0.01]]), { closed: true, caps: true }); }
  const col = colonnette({ r, h: ys - bench, mat, seg: 10, abacus: 'square', plinth: true });
  for (let i = 0; i <= n; i++) m.add(col, T(i * bw, bench, proj * 0.55));
  // without a bench the shafts stand on a chamfered shelf corbelled out from the wall (so their plinths never overhang nothing)
  if (!(bench > 0)) { const P = proj * 0.55 + r * 1.7 + 0.03; m.sweep(mat, [[0, -0.13], [0.07, -0.13], [0.07, -0.11], [P, -0.03], [P, 0.004], [0, 0.004]], polyFrames([[L + r * 1.7, 0, 0], [-r * 1.7, 0, 0]]), { caps: true }); }
  const roll = [[0.14, 0], [0.14, proj * 0.5], [0.1, proj * 0.9], [0.05, proj * 0.9], [0.02, proj * 0.55], [0, proj * 0.55], [0, 0]];
  for (let i = 0; i < n; i++) {
    m.sweep(mat, roll, archFrames(aw, ar, { ys, seg: 7 }).map((f) => ({ ...f, p: [f.p[0] + (i + 0.5) * bw, f.p[1], 0] })), { caps: true });
    // trefoil cusps under each arch
    for (const sx of [-1, 1]) m.add(cuspSpur(aw, rise, sx, mat), T((i + 0.5) * bw, ys, 0.02));
  }
  m.sweep(mat, PR.dripMould(1.2), polyFrames([[L, h + 0.02, 0], [0, h + 0.02, 0]]), { caps: true });
  return m.flag(F_NOCOL);
}
// a single cusp spur for blind arches (flat relief)
function cuspSpur(aw, rise, sx, mat) {
  const m = new Mesh(), a = aw / 2;
  const poly = [[sx * a, rise * 0.05], [sx * a * 0.5, rise * 0.42], [sx * a * 0.62, rise * 0.62], [sx * a * 0.93, rise * 0.34]];
  m.extrude(mat, poly, [], 0, 0.06, { back: false });
  return m;
}

/** Gothic canopy over a niche: a gabled, crocketed hood with an arched soffit and a finial. Origin at the centre of its base on the wall plane. w = niche width. */
export function canopy(w = 1.0, o = {}) {
  const m = new Mesh(), mat = o.mat || 'trim', a = w / 2 + 0.14, pr = o.proj ?? 0.36, gh = w * 1.0;
  const notch = archOutline(w * 0.86, 0, 0.02, w * 0.6, 6).slice(2).map((q) => [q[0], q[1]]);   // right springing → apex → left springing
  const poly = [[-a, 0], [-a, 0.2], [0, gh], [a, 0.2], [a, 0], ...notch];
  m.extrude(mat, poly, [], 0, pr, {});
  const rake = PR.dripMould(w * 0.9).map(([px, py]) => [py + 0.02, px]).reverse();
  m.sweep(mat, rake, polyFrames([[a + 0.04, 0.16, pr], [0, gh + 0.04, pr], [-a - 0.04, 0.16, pr]], { up: [0, 0, 1], right: true }), { closed: true, caps: true });
  const cr = crocket(w * 0.17, mat);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const t = (i + 0.6) / 3.5; m.add(cr, X(T(sx * a * (1 - t), 0.2 + (gh - 0.2) * t, pr - 0.07), RY(sx > 0 ? 0 : Math.PI))); }
  m.add(finial(w * 0.4, mat), T(0, gh - 0.02, pr - 0.07));
  for (const sx of [-1, 1]) m.add(new Mesh().lathe(mat, [[0, -0.34], [0.03, -0.34], [0.06, -0.22], [0.11, -0.06], [0.13, 0], [0.13, 0.02], [0, 0.02]], { seg: 8 }), T(sx * (a - 0.07), 0, pr * 0.6));
  return m;
}
