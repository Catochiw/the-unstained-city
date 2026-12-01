// Models for everything a pilgrim can wear or wield (public/js/game/data.js → `model`), and the first-person arm pieces.
// Hard-surface only: blades are lofted sections, plates are thick shells, bands are swept — nothing is a blended blob.
//
// Frames (the runtime depends on them):
//   weapons   grip centre at the origin, blade along +Y, edges toward ±X, flats toward ±Z
//   shields   centre at the origin, face toward +Z, up +Y; arm strap and hand grip on the back
//   helms     origin at the neck pivot, facing +Z, human scale
//   armours   a bust: origin at the waist, facing +Z
//   rings     band centre at the origin, axis along +Z, bezel at +Y (real size: about 2.2 cm across)
// Preview: node gen/actors/preview.js items
import { Mesh } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, mix, clamp, smooth, RNG, T, S, RX, RY, RZ, X, PI, TAU, DEG } from '../lib/math.js';
import { BOX, lin1, spline1, secPt, angles, limbTube, bentTube, shell, bead, rivet, surfBar, fanPlate, surfNormal } from '../kit/statue-lib.js';
import { _parts as K, shieldRelief } from '../kit/statue.js';
import { weapon as weapon1, shield as shield1 } from './arms.js';
import { weapon2, shield2, helm2, MODEL_IDS_2 } from './arms2.js';

const D = DEG;

/* ───────────────────────────── blades ───────────────────────────── */

/** Double-edged section at height y. q: {wp, wn (half widths toward +X / −X), t (half thickness), fw, fd (fuller half width, depth), cx}. */
function bladeRing(q, y) {
  const { wp, wn = wp, t, fw = 0, fd = 0, cx = 0 } = q, f = Math.min(fw, wp * 0.92, wn * 0.92), b = t - fd, s = t - fd * 0.78;
  return [[cx + wp, y, 0], [cx + f, y, t], [cx + f * 0.5, y, s], [cx, y, b], [cx - f * 0.5, y, s], [cx - f, y, t],
    [cx - wn, y, 0], [cx - f, y, -t], [cx - f * 0.5, y, -s], [cx, y, -b], [cx + f * 0.5, y, -s], [cx + f, y, -t]];
}
/** Single-edged section: the edge at +X (cx + wp), a flat spine at −X (cx − wn), an optional groove near the spine. */
function backRing(q, y) {
  const { wp, wn, t, fd = 0, cx = 0 } = q, xs = cx - wn, W = Math.max(1e-5, cx + wp - xs), at = (f) => xs + W * f;
  return [[at(1), y, 0], [at(0.6), y, t * 0.9], [at(0.36), y, t], [at(0.22), y, t - fd], [at(0.08), y, t], [xs, y, t * 0.78],
    [xs, y, -t * 0.78], [at(0.08), y, -t], [at(0.22), y, -(t - fd)], [at(0.36), y, -t], [at(0.6), y, -t * 0.9]];
}
/** A thin sheet lying in the fuller of a double-edged blade (both flats), for an inlay or a matte groove. */
function fullerInlay(m, mat, sec, ys, y0, len, e = 0.00028) {
  for (const sd of [1, -1]) {
    const rings = [];
    for (const s of ys) {
      const { t, fw = 0, fd = 0, cx = 0, wp, wn = wp } = sec(s), f = Math.min(fw, wp * 0.92, wn * 0.92) * 0.97, y = y0 + s * len;
      if (f < 1e-5 || fd < 1e-5) { rings.push(null); continue; }
      const top = (x, z) => [cx + x, y, sd * (z + e)], und = (x, z) => [cx + x, y, sd * (z - 0.0004)];
      rings.push([top(f, t - fd * 0.03), top(f * 0.5, t - fd * 0.78), top(0, t - fd), top(-f * 0.5, t - fd * 0.78), top(-f, t - fd * 0.03), und(-f * 0.5, t - fd * 0.78), und(0, t - fd), und(f * 0.5, t - fd * 0.78)]);
    }
    let run = [];
    const flush = () => { if (run.length > 1) m.loft(mat, run, { uv: BOX, capStart: true, capEnd: true, crease: 20 }); run = []; };
    for (const r of rings) { if (r) run.push(r); else flush(); }
    flush();
  }
}

/** Quillons: a bar along X lofted through stations [x, ry, rz, dy, dz]. sides 4 = diamond section, 8 = octagon. */
function barX(m, mat, st, y0, o = {}) {
  const n = o.sides ?? 4, rings = st.map(([x, ry, rz, dy = 0, dz = 0]) => Array.from({ length: n }, (_, k) => { const a = (k + (n === 4 ? 0 : 0.5)) / n * TAU; return [x, y0 + dy + Math.cos(a) * ry, dz + Math.sin(a) * rz]; }));
  m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: o.crease ?? 24 });
}
const mirrorSt = (half) => [...half.map((q) => [-q[0], ...q.slice(1)]), ...half.slice(0, -1).reverse()];   // half: tip → centre (x ≥ 0 descending)

/** A grip turned on the lathe then pressed to an oval. prof(t) → radius for t 0 (pommel end) … 1 (guard end). */
function grip(m, mat, y0, y1, prof, o = {}) {
  const n = o.n ?? 28, p = [[0, y0]];
  for (let i = 0; i <= n; i++) { const t = i / n; p.push([prof(t, i), y0 + (y1 - y0) * t]); }
  p.push([0, y1]);
  const g = new Mesh().lathe(mat, p, { seg: o.seg ?? 12, uv: BOX, crease: o.crease ?? 50 });
  g.deform((q) => [q[0], q[1], q[2] * (o.oval ?? 0.84)]);
  m.add(g);
}
const cordGrip = (r, turns, amp = 0.0022) => (t, i) => r * (0.94 + 0.12 * Math.sin(PI * t)) + (i % 2 ? amp : 0) * (turns ? 1 : 0);
const riserGrip = (r, risers = [0.18, 0.5, 0.82], amp = 0.0026) => (t) => r * (0.92 + 0.14 * Math.sin(PI * t)) + amp * Math.max(...risers.map((c) => Math.max(0, 1 - Math.abs(t - c) / 0.035)));

/** Wheel pommel (a disc seen face-on from ±Z) at height y (its centre). */
function wheelPommel(m, mat, y, R, th, o = {}) {
  const k = R / 0.042, pr = [[0, -0.02], [0.018, -0.02], [0.024, -0.015], [0.037, -0.015], [0.042, -0.0105], [0.042, 0.0105], [0.037, 0.015], [0.024, 0.015], [0.018, 0.02], [0, 0.02]].map(([r, z]) => [r * k, z * th / 0.02]);
  m.add(new Mesh().lathe(mat, pr, { seg: o.seg ?? 20, uv: BOX, crease: 28 }), X(T(0, y, 0), RX(PI / 2)));
  m.lathe(mat, [[0, y - R - 0.012], [0.006 * k, y - R - 0.01], [0.0085 * k, y - R], [0, y - R + 0.004]], { seg: 8, uv: BOX });   // peen button
}
/** A pommel turned about the grip's axis: prof is [r, y] bottom → top, relative to its top (where the grip ends). */
function turnedPommel(m, mat, yTop, prof, o = {}) {
  const g = new Mesh().lathe(mat, prof.map(([r, y]) => [r, yTop + y]), { seg: o.seg ?? 16, uv: BOX, crease: o.crease ?? 30 });
  if (o.flat) g.deform((q) => [q[0], q[1], q[2] * o.flat]);
  m.add(g);
}

/**
 * A sword in the weapon frame. o:
 *   blade {len, sec(s) → section, ss (sample positions 0..1), single, mat, inlay (material laid in the fuller)}
 *   guardY (grip centre → underside of the guard) · gripLo (grip centre → pommel end of the grip, positive)
 *   guard(m, y) · grip {mat, prof, oval} · pommel(m, yTop)
 * Returns {mesh, info: {length, guard, pommel, bladeLen}} (distances from the origin).
 */
function swordModel(o) {
  const m = new Mesh(), gy = o.guardY, by = gy + (o.guardH ?? 0.014), b = o.blade;
  const ss = b.ss || [0, 0.02, 0.06, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.68, 0.76, 0.82, 0.87, 0.91, 0.945, 0.97, 0.988, 1];
  const ring = b.single ? backRing : bladeRing;
  m.loft(b.mat || 'steel', ss.map((s) => ring(b.sec(s), by + s * b.len)), { uv: BOX, capStart: true, capEnd: true, crease: 14 });
  if (b.inlay) fullerInlay(m, b.inlay, b.sec, ss, by, b.len);
  if (o.guard) o.guard(m, gy);
  grip(m, o.grip.mat || 'leather', -o.gripLo, gy + 0.004, o.grip.prof, o.grip);
  let pommelEnd = o.gripLo;
  if (o.pommel) pommelEnd = o.pommel(m, -o.gripLo) ?? o.gripLo;
  return { mesh: m, info: { length: +(by + b.len).toFixed(4), guard: +gy.toFixed(4), pommel: +pommelEnd.toFixed(4), bladeLen: b.len } };
}
const taper = (keys) => { const f = lin1(keys); return (s) => f(s)[0]; };

// The pilgrim's swords are built in arms.js, the second set in arms2.js (imported at the top).
const SECOND = new Set(MODEL_IDS_2);
export const weapon = (id) => (SECOND.has(id) ? weapon2(id) : weapon1(id));

/**
 * The warden's sword, in the weapon frame at the kit's canonical size (the rig scales it): an executioner's two-hander —
 * a broad blade with almost parallel edges and a clipped point, a wide dark fuller, a long ricasso with horned shoulders,
 * a crescent guard whose horns turn toward the blade, a grip for both gauntlets and a pommel shaped like a small bell.
 * The origin is where the upper (right) hand closes. Returns {mesh, info: {length, guard, pommel, grip2}}.
 */
export function greatSword() {
  const m = new Mesh(), gy = 0.085, by = gy + 0.024, L = 1.34, lo = 0.228, G2 = 0.15, BL = 'wardblade', FE = 'wardiron', AU = 'wardgold';   // (the grip no longer than the two gauntlets need: a long hilt fouls the helm when the sword is overhead)
  const w = taper([[0, 0.035], [0.1, 0.035], [0.112, 0.0362], [0.128, 0.049], [0.146, 0.058], [0.172, 0.0565], [0.22, 0.0548], [0.6, 0.052], [0.86, 0.0485], [0.925, 0.0445], [0.96, 0.031], [0.985, 0.0145], [1, 0.0012]]);
  const th = taper([[0, 0.0105], [0.11, 0.0098], [0.17, 0.0076], [0.7, 0.0056], [0.93, 0.0036], [1, 0.0009]]);
  const fl = (s) => smooth(0.125, 0.19, s) * smooth(0.76, 0.64, s);                       // where the fuller runs
  // flat body with a broad shallow fuller; from the ricasso's end a ground bevel a quarter of the half-width runs down each edge
  // and the edge itself is a second, steeper bevel a few millimetres wide: the line of bright steel
  const sec = (s) => { const wp = w(s), t = th(s), sharp = smooth(0.11, 0.17, s), k = Math.min(1, wp / 0.03);
    return { wp, t, bw: wp * mix(0.86, 0.71, sharp), ew: mix(0.0008, 0.0034, sharp) * k, te: mix(0.004, Math.min(t * 0.55, 0.0029), sharp) * k, fw: wp * mix(0.52, 0.4, sharp) * (1 - 0.5 * smooth(0.9, 1, s)), fd: t * 0.5 * fl(s) }; };
  const ring = (q, y) => { const { wp, t, bw, ew, te, fw, fd } = q, f = Math.min(fw, bw * 0.92), b = t - fd, sm = t - fd * 0.78, we = wp - ew;
    return [[wp, y, 0], [we, y, te], [bw, y, t], [f, y, t], [f * 0.5, y, sm], [0, y, b], [-f * 0.5, y, sm], [-f, y, t], [-bw, y, t], [-we, y, te],
      [-wp, y, 0], [-we, y, -te], [-bw, y, -t], [-f, y, -t], [-f * 0.5, y, -sm], [0, y, -b], [f * 0.5, y, -sm], [f, y, -t], [bw, y, -t], [we, y, -te]]; };
  const ss = [0, 0.03, 0.07, 0.1, 0.112, 0.128, 0.146, 0.172, 0.2, 0.23, 0.29, 0.36, 0.43, 0.5, 0.57, 0.64, 0.7, 0.76, 0.82, 0.87, 0.905, 0.925, 0.943, 0.96, 0.975, 0.988, 1];
  m.loft(BL, ss.map((s) => ring(sec(s), by + s * L)), { uv: BOX, capStart: true, capEnd: true, crease: 14 });
  // the fuller blackened: a skin lying a hair above it on each flat
  for (const sd of [1, -1]) m.loft('blackmatte', ss.filter((s) => fl(s) > 0.3).map((s) => { const q = sec(s), f = Math.min(q.fw, q.bw * 0.92) * 0.97, y = by + s * L, top = (x, z) => [x, y, sd * (z + 0.0003)], t = q.t, fd = q.fd;
    return [top(f, t - fd * 0.03), top(f * 0.5, t - fd * 0.78), top(0, t - fd), top(-f * 0.5, t - fd * 0.78), top(-f, t - fd * 0.03)]; }), { uv: BOX, closed: false, flip: sd > 0, crease: 20 });
  // the crescent: iron, diamond in section, its horns turned toward the blade
  // (a point in the middle of each face as well as on each arris, so that only the arrises wear bright)
  m.loft(FE, mirrorSt([[0.214, 0.0032, 0.0042, 0.078], [0.203, 0.008, 0.0074, 0.062], [0.176, 0.012, 0.0102, 0.04], [0.136, 0.0148, 0.0124, 0.021], [0.088, 0.0166, 0.0142, 0.0085], [0.042, 0.018, 0.0158, 0.0018], [0, 0.019, 0.0166, 0]]).map(([x, ry, rz, dy = 0]) => {
    const c = [[ry, 0], [0, rz], [-ry, 0], [0, -rz]], pts = []; for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4]; pts.push([x, gy + 0.012 + dy + a[0], a[1]], [x, gy + 0.012 + dy + (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); } return pts; }), { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  m.box(FE, [-0.031, gy - 0.007, -0.021], [0.031, gy + 0.03, 0.021], { ch: 0.006 });
  // on each flat: a gilt boss on the block, and an iron tongue running up the ricasso
  for (const sd of [-1, 1]) {
    m.extrude(FE, [[-0.0135, 0], [0.0135, 0], [0.0135, 0.062], [0, 0.092], [-0.0135, 0.062]].map((q) => [q[0], q[1] + gy + 0.026]), [], sd > 0 ? 0.0092 : -0.0128, sd > 0 ? 0.0128 : -0.0092, { crease: 20 });
    fanPlate(m, AU, [0, gy + 0.0115, sd * 0.021], [0, 0, sd], [0, 1, 0], 0.0125, { egg: 0.25, boss: 0.007, rim: 0.003, seg: 4 });
  }
  // grip for two hands: bound in cord, a waist under each palm, a gilt ring between them
  const tOf = (y) => (y + lo) / (lo + gy + 0.005);
  grip(m, 'leather_blk', -lo, gy + 0.005, (t, i) => 0.0176 * (0.93 + 0.1 * Math.sin(PI * t)) * (1 - 0.06 * Math.exp(-(((t - tOf(0)) / 0.12) ** 2)) - 0.06 * Math.exp(-(((t - tOf(-G2)) / 0.12) ** 2))) + (i % 2 ? 0.0015 : 0), { n: 70, oval: 0.86, seg: 12 });
  const ringY = -G2 / 2;
  m.add(new Mesh().lathe(AU, [[0.0172, -0.0075], [0.0215, -0.006], [0.0232, 0], [0.0215, 0.006], [0.0172, 0.0075]], { seg: 14, uv: BOX, crease: 30 }).deform((q) => [q[0], q[1], q[2] * 0.88]), T(0, ringY, 0));
  m.add(new Mesh().lathe(FE, [[0.0178, -0.006], [0.0222, -0.0045], [0.0222, 0.0045], [0.0178, 0.006]], { seg: 14, uv: BOX, crease: 30 }).deform((q) => [q[0], q[1], q[2] * 0.88]), T(0, gy - 0.012, 0));
  // pommel: a little bell hung mouth-down from the end of the grip, hollow, with its clapper showing
  const PK = 0.9, pk = ([r, y]) => [r * 0.94, y * PK];
  turnedPommel(m, AU, -lo, [[0, -0.066], [0.019, -0.07], [0.0285, -0.086], [0.0315, -0.0935], [0.0352, -0.0946], [0.037, -0.09], [0.0345, -0.078], [0.029, -0.06], [0.0248, -0.04], [0.0226, -0.024], [0.0242, -0.022], [0.0242, -0.019], [0.022, -0.0172], [0.0208, -0.011], [0.0168, -0.0035], [0.0168, 0.001], [0, 0.001]].map(([r, y]) => (y > -0.004 ? [r, y] : pk([r, y]))), { seg: 16, crease: 30 });
  m.lathe(FE, [[0, -0.102], [0.0064, -0.101], [0.0088, -0.0945], [0.0064, -0.088], [0.003, -0.066], [0, -0.066]].map(pk).map(([r, y]) => [r, y - lo]), { seg: 8, uv: BOX, crease: 40 });
  return { mesh: m, info: { length: by + L, guard: gy, pommel: +(lo + 0.102 * PK).toFixed(4), grip2: G2 } };
}

/* ───────────────────────────── shields ───────────────────────────── */

const tintAll = (mesh, k) => { for (const p of mesh.parts.values()) p.K.fill(k, 0, p.n); return mesh; };

/** A curved board as a thick shell, face toward +Z. xl(v), xr(v): left / right edge at v (0 top … 1 bottom); faceZ(x, y). */
function board(m, mat, H, xl, xr, faceZ, t, o = {}) {
  const nu = o.nu ?? 10, nv = o.nv ?? 14, top = H / 2, v0 = o.v0 ?? 0, v1 = o.v1 ?? 1, warp = o.warp || ((q) => q);
  const f = (u, vv) => { const v = warp(v0 + (v1 - v0) * vv), y = top - v * H, a = xl(v), b = Math.max(a, xr(v)), x = a + (b - a) * u; return [x, y, faceZ(x, y)]; };
  return shell(m, mat, nu, nv, f, t, { flip: true, crease: o.crease ?? 30 });
}
/** The outline of a board as a closed loop of mid-thickness points with outward normals (for rims). Flat ends are followed too. */
function outlineOf(H, half, faceZ, t, n = 26, warp = (q) => q) {
  const top = H / 2, R = [], xy = [];
  for (let i = 0; i <= n; i++) { const v = warp(i / n); R.push([half(v), top - v * H]); }
  if (half(0) > 1e-3) { const k = Math.max(2, Math.round(half(0) / 0.035)); for (let i = -k + 1; i < k; i++) xy.push([half(0) * i / k, top]); }                // top edge, left → right
  xy.push(...R);                                                                                                                                           // right edge, top → bottom
  if (half(1) > 1e-3) { const k = Math.max(2, Math.round(half(1) / 0.035)); for (let i = k - 1; i > -k; i--) xy.push([half(1) * i / k, top - H]); }        // bottom edge, right → left
  xy.push(...R.slice().reverse().map(([x, y]) => [-x, y]));                                                                                                // left edge, bottom → top
  const q = xy.filter((p, i) => { const o = xy[(i + xy.length - 1) % xy.length]; return Math.hypot(p[0] - o[0], p[1] - o[1]) > 1e-4; }), m = q.length;
  const pts = q.map(([x, y]) => [x, y, faceZ(x, y) - t / 2]);
  const nrm = q.map((p, i) => { const a = q[(i + m - 1) % m], b = q[(i + 1) % m]; return norm([-(b[1] - a[1]), b[0] - a[0], 0]); });   // the loop runs clockwise seen from +Z: outside is on its left
  return { pts, nrm };
}
/** A strap arching off the back of a shield in a vertical plane at x: for the forearm (flat) or the hand (padded). */
function strapLoop(m, mat, x, y0, y1, zb, stand, o = {}) {
  const n = 14, pts = [], mid = (y0 + y1) / 2, hl = (y1 - y0) / 2;
  for (let i = 0; i <= n; i++) { const a = PI * i / n; pts.push([x, mid - Math.cos(a) * hl, zb(x, mid - Math.cos(a) * hl) - 0.003 - Math.sin(a) ** 0.8 * stand]); }
  const w = o.w ?? 0.017, th = o.th ?? 0.0024;
  bentTube(m, mat, 8, pts, () => [w, th, o.e ?? 4], [0, 1, 0], { crease: 40 });
  for (const y of [y0, y1]) rivet(m, o.rivet || 'iron', [x, y, zb(x, y) - 0.002], [0, 0, -1], 0.0062, { h: 0.006, seg: 8 });
}
/** The city's charge — a bell within a ring — modelled flat and laid on a face. cm: material, h: reference height. */
function bellCharge(cm, h, faceZ, cy = 0.035 * h, o = {}) {
  const c = new Mesh(), rh = (o.relief ?? 0.019) * h, sink = 0.004 * h;
  const ringOn = (cx, cyy, R, t, hh, seg) => {
    const frames = []; for (let i = 0; i < seg; i++) { const a = i / seg * TAU; frames.push({ p: [cx + R * Math.cos(a), cyy + R * Math.sin(a), 0], n: [Math.cos(a), Math.sin(a), 0], b: [0, 0, 1] }); }
    c.sweep(cm, [[t, -sink], [t, hh * 0.45], [t * 0.55, hh], [-t * 0.55, hh], [-t, hh * 0.45], [-t, -sink]], frames, { closed: true, loop: true, uv: BOX, crease: 34 });
  };
  ringOn(0, cy, 0.268 * h, 0.021 * h, rh, 40);
  const Hb = 0.3 * h, Rb = 0.132 * h, by = cy - 0.165 * h, kz = 0.21 * (o.relief ?? 0.019) / 0.019;
  const prof = [[0.9, 0], [0.99, 0.02], [1, 0.05], [0.95, 0.082], [0.99, 0.096], [0.94, 0.112], [0.915, 0.13], [0.83, 0.19], [0.71, 0.3], [0.61, 0.44], [0.545, 0.59], [0.5, 0.71], [0.545, 0.732], [0.49, 0.755], [0.485, 0.79], [0.445, 0.85], [0.365, 0.905], [0.25, 0.94], [0.12, 0.955], [0, 0.958]].map(([r, y]) => [r * Rb, y * Hb]);
  const half = (profile, x0, y0) => {
    const b = new Mesh().lathe(cm, [[0, profile[0][1]], ...profile], { seg: 14, a0: 0, a1: PI, uv: BOX, crease: 30 });
    b.deform((p) => [p[0], p[1], p[2] * kz]);
    const outline = [...profile.map((q) => [q[0], q[1]]), ...profile.slice(0, -1).reverse().map((q) => [-q[0], q[1]])];
    b.extrude(cm, outline, [], -0.0005, 0, { front: false, side: false });
    c.add(b, T(x0, y0, -sink));
  };
  half(prof, 0, by);
  half([[0.2, -0.2], [0.26, -0.15], [0.2, -0.08], [0.09, -0.04], [0.085, 0.01]].map(([r, y]) => [r * Rb, y * Hb]), 0, by);   // clapper
  ringOn(0, by + Hb * 0.958 + 0.021 * h, 0.024 * h, 0.0085 * h, rh * 0.8, 16);                                                  // crown loop
  c.subdivide(0.05 * h);
  c.deform((p) => [p[0], p[1], p[2] + faceZ(p[0], p[1])]);
  return c;
}

// The pilgrim's shields are built in arms.js, the second set in arms2.js (imported at the top).
export const shield = (id) => (SECOND.has(id) ? shield2(id) : shield1(id));

/* ───────────────────────────── helms ───────────────────────────── */

export const NECK_Y = 1.62, WAIST_Y = 1.085;   // the figure's neck and waist pivots (kit's canonical frame)

/** A ring of blades standing on a helm and flaring outward like a corona. surf(ph, y, off) → point on the helm. */
function coronaOn(m, mat, surf, y0, o = {}) {
  const n = o.n ?? 14, band = 0.02, th = 0.006, N = 48;
  const ring = (y, off) => Array.from({ length: N }, (_, i) => surf(i / N * TAU, y, off));
  m.loft(mat, [ring(y0 - 0.0012, 0.002), ring(y0, th), ring(y0 + 0.004, th + 0.0025), ring(y0 + band - 0.004, th + 0.0025), ring(y0 + band, th), ring(y0 + band, 0.002)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  for (let k = 0; k < n; k++) {
    const ph = (k + 0.5) / n * TAU, long = k % 2 === 0, base = surf(ph, y0 + band - 0.003, th * 0.4), out = norm([base[0], 0, base[2] - 0.004]), side = norm(cross([0, 1, 0], out));
    const hgt = (long ? o.long ?? 0.115 : o.short ?? 0.07) * (1 + 0.12 * Math.sin(k * 2.4)), w = long ? 0.0135 : 0.0105, lean = o.lean ?? 0.62;
    // a blade with a medial ridge: lozenge sections shrinking to the point
    const up = norm([out[0] * lean, 1, out[2] * lean]), fwd = norm(cross(side, up));
    const sec = (t, k2) => { const c = add(base, mul(up, hgt * t)), ww = w * k2, tt = 0.0034 * k2; return [add(c, mul(side, ww)), add(c, mul(fwd, tt)), add(c, mul(side, -ww)), add(c, mul(fwd, -tt))]; };
    m.loft(mat, [sec(-0.04, 0.9), sec(0.12, 1), sec(0.45, 0.72), sec(0.8, 0.36), sec(1, 0.04)], { uv: BOX, capStart: true, capEnd: true, crease: 22 });
    if (o.stud) rivet(m, o.stud, surf(ph, y0 + band / 2, th + 0.0022), out, 0.0042, { seg: 6 });
  }
}

export function helm(id) {
  if (SECOND.has(id)) return helm2(id);
  const m = new Mesh(), place = (mesh, k, dy = 0, dz = 0) => m.add(mesh, X(T(0, 1.6 - NECK_Y + dy, dz), S(k)));
  switch (id) {
    // ── kettle hat: a low ridged skull over a wide sloping brim, the two joined by a nailed band.
    case 'h_kettle': {
      const a = 0.101, b = 0.117, y0 = 0.195, N = 40;
      const prof = lin1([[0, 1.62, 0.0], [0.1, 1.5, 0.012], [0.3, 1.04, 0.05], [0.36, 1.0, 0.062], [0.5, 0.97, 0.098], [0.66, 0.84, 0.134], [0.8, 0.63, 0.158], [0.91, 0.36, 0.172], [1, 0.045, 0.178]]);   // (the pin-hole left at the apex lies under the comb)
      const f = (u, v) => { const ph = u * TAU, [k, y] = prof(v), q = secPt(ph, a * k, b * k, 2.1); return [q[0], y0 + y, q[1] + 0.004]; };
      shell(m, 'wardsteel', N, 18, f, 0.0034, { crease: 26 });
      // a low comb over the crown, from brow to nape
      const mer = (t) => { const v = 1 - Math.abs(t) * 0.56, [k, y] = prof(v); return [0, y0 + y, (t < 0 ? 1 : -1) * b * k + 0.004]; };
      surfBar(m, 'wardsteel', (sv, wl) => { const t = sv * 2 - 1, p = mer(t), d = norm(sub(mer(Math.min(1, t + 0.02)), mer(Math.max(-1, t - 0.02)))), n = norm(cross([1, 0, 0], d)); return { p: [wl, p[1] - 0.0009 * (wl / 0.006) ** 2, p[2]], n: n[1] < 0 ? mul(n, -1) : n }; }, 26, (sv) => 0.0058 * Math.sin(PI * sv) ** 0.5 + 0.0008, 0.0082, { sink: 0.003 });
      // the band where skull meets brim
      const ringAt = (v, off) => Array.from({ length: N }, (_, i) => { const ph = i / N * TAU, [k, y] = prof(v), q = secPt(ph, a * k + off, b * k + off, 2.1); return [q[0], y0 + y, q[1] + 0.004]; });
      m.loft('iron', [ringAt(0.31, 0.001), ringAt(0.31, 0.0045), ringAt(0.37, 0.0045), ringAt(0.37, 0.001)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
      for (let k = 0; k < 14; k++) { const ph = (k + 0.5) / 14 * TAU, [kk, y] = prof(0.34), q = secPt(ph, a * kk + 0.0045, b * kk + 0.0045, 2.1); rivet(m, 'iron', [q[0], y0 + y, q[1] + 0.004], [q[0], 0.02, q[1]], 0.0048, { seg: 6 }); }
      // rolled brim edge
      const edge = Array.from({ length: N }, (_, i) => f(i / N, 0)); bead(m, 'wardsteel', edge, edge.map((p) => [p[0], -0.3, p[2]]), 0.0036, { seg: 6, loop: true });
      // chin strap: two leather tails hanging from the lining
      for (const sx of [-1, 1]) bentTube(m, 'leather', 6, [[sx * 0.092, y0 + 0.05, 0.01], [sx * 0.096, y0 - 0.01, 0.014], [sx * 0.088, y0 - 0.075, 0.022], [sx * 0.07, y0 - 0.125, 0.034]], () => [0.0022, 0.0105, 4], [0, 0, 1], { crease: 40 });
      return { mesh: m, info: {} };
    }
    // ── bascinet: pointed skull, hounskull visor, a mail aventail hanging to the shoulders.
    case 'h_bascinet': {
      place(K.bascinet('steel', 'iron', {}), 1.07, -0.008, 0.002);
      m.add(K.aventail('mail'), T(0, -NECK_Y, 0));
      return { mesh: m, info: {} };
    }
    // ── great helm: the flat-topped pot with two sights and a reinforcing cross.
    case 'h_great': { place(K.greatHelm('steel', 'iron', {}), 1.1, 0.012, 0.004); return { mesh: m, info: {} }; }
    // ── the same, crowned: an open gilt crown of fleurons, the cross gilded.
    case 'h_crown': { place(K.greatHelm('silver', 'gold', { crown: true, crownMat: 'gold' }), 1.1, 0.012, 0.004); return { mesh: m, info: {} }; }
    // ── black helm whose crown opens outward like the corona round a dark sun.
    case 'h_eclipse': {
      const g = K.greatHelm('blacksteel', 'blacksteel', {}), H = K.greatHelmSurf();
      coronaOn(g, 'blacksteel', (ph, y, off) => H(ph, y, 0.0035 + off), 0.258, { n: 16, long: 0.125, short: 0.078, lean: 0.68, stud: 'gold' });
      place(g, 1.1, 0.012, 0.004);
      return { mesh: m, info: {} };
    }
    default: throw new Error('no such helm ' + id);
  }
}

/* ───────────────────────────── armour (busts) ───────────────────────────── */

const SH = [0.232, 1.558, -0.005], EL = [0.262, 1.262, -0.03];   // shoulder and a hanging elbow, for the pauldrons

/** Front surface of the kit's breastplate as a height field z(x, y) (canonical frame). */
export function breastZ(x, y) {
  const [a, b, zc, kf] = K.TORSO(y), t = Math.min(0.999, Math.abs(x) / a), s = t ** (2.3 / 2), c = Math.sqrt(1 - s * s);
  return b * c ** (2 / 2.3) + kf * Math.max(0, 1 - Math.abs(x) / (a * 0.38)) + zc;
}
/** Hollow throat of a harness on its stand: a standing collar with darkness inside. */
function collar(m, mat, y0 = 1.585, y1 = 1.652, r0 = 0.092, r1 = 0.081, dark = true) {
  const N = 28, ring = (y, a, b) => angles(N).map((ph) => { const q = secPt(ph, a, b, 2.2); return [q[0], y, q[1] + 0.002]; }), k = (y) => mix(r0, r1, (y - y0) / (y1 - y0));
  m.loft(mat, [ring(y0, k(y0), k(y0) * 1.12), ring(y1 - 0.006, k(y1), k(y1) * 1.12), ring(y1, k(y1) - 0.002, k(y1) * 1.12 - 0.002), ring(y1, k(y1) - 0.012, k(y1) * 1.12 - 0.012), ring(y0 + 0.02, k(y0) - 0.014, k(y0) * 1.12 - 0.014)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  if (dark) m.loft('dark', [ring(y0 + 0.022, 0.001, 0.001), ring(y0 + 0.022, k(y0) - 0.012, k(y0) * 1.12 - 0.012)], { uv: BOX, flip: true });
}
function plateBust(mat, trim, o = {}) {
  const m = new Mesh();
  m.add(K.cuirass(mat, trim)); m.add(K.fauld(mat, trim));
  if (o.tassets) m.add(K.tassets(mat, trim));
  m.add(K.pauldron(mat, trim, SH, EL, false)); m.add(K.pauldron(mat, trim, SH, EL, false), S(-1, 1, 1));
  collar(m, o.collar || 'mail');
  return m;
}
/** Body section under a soft garment: the kit's torso and hips without the breastplate's keel, the waist filled out a little. */
function bodyPt(ph, y, off) {
  const fill = 0.016 * smooth(1.0, 1.1, y) * smooth(1.3, 1.16, y);
  if (y >= 1.09) { const [a, b, zc] = K.TORSO(Math.min(y, 1.6)), q = secPt(ph, a + off + fill, b + off + fill * 0.8, 2.3); return [q[0], y, q[1] + zc]; }
  const [a, b, zc] = K.HIP(y), [a1, b1, zc1] = K.TORSO(1.09), t = smooth(1.0, 1.09, y), q = secPt(ph, mix(a, a1, t) + off + fill, mix(b, b1, t) + off + fill * 0.8, 2.28);
  return [q[0], y, q[1] + mix(zc, zc1, t)];
}
/** A soft garment over the body: rings pushed out by off(ph, y). */
function garment(m, mat, ys, off, N = 48, o = {}) {
  const PH = angles(N);
  m.loft(mat, ys.map((y) => PH.map((ph) => bodyPt(ph, y, off(ph, y)))), { uv: BOX, capStart: true, capEnd: true, crease: o.crease ?? 34 });
}
/** A padded sleeve cap from A to B: channels run along it, a rolled hem closes it. */
function quiltSleeve(m, mat, A, B, r0, r1, Kq = 9) {
  const d = norm(sub(B, A)), L = len(sub(B, A)); let x = norm(cross(d, [0, 0, 1])); const z = cross(x, d), N = Kq * 6, rings = [];
  for (const [t, k, hem] of [[-0.08, 0.9, 0], [0.05, 1, 0], [0.3, 1.03, 0], [0.6, 1.0, 0], [0.86, 0.98, 0], [0.93, 1.0, 0.006], [1.0, 0.98, 0.006], [1.0, 0.84, 0.0001], [0.72, 0.8, 0.0001]]) {   // the mouth turns in, so its end cap sits deep inside
    const c = add(A, mul(d, t * L)), r = mix(r0, r1, clamp(t)) * k;
    rings.push(Array.from({ length: N }, (_, i) => { const a = i / N * TAU, rr = r + hem + (hem ? 0 : 0.0062 * Math.abs(Math.sin(Kq * a)) ** 0.62); return add(c, add(mul(x, Math.cos(a) * rr), mul(z, Math.sin(a) * rr * 1.08))); }));
  }
  m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 60 });
}

export function armor(id) {
  const m = new Mesh(), done = (g) => { m.add(g, T(0, -WAIST_Y, 0)); return { mesh: m, info: {} }; };
  switch (id) {
    // ── gambeson: linen quilted in upright channels, a standing collar, cap sleeves, a belt.
    case 'a_gambeson': {
      const g = new Mesh(), Kq = 15, quilt = (ph, y) => 0.011 + 0.0075 * Math.abs(Math.sin(Kq * ph)) ** 0.62;
      const ys = []; for (let y = 0.9; y <= 1.5901; y += 0.03) ys.push(+y.toFixed(4));
      garment(g, 'quilt', ys, quilt, 90, { crease: 60 });
      // cross-stitched bands every hand's breadth
      for (const y of [1.0, 1.2, 1.38]) garment(g, 'quilt', [y - 0.004, y - 0.0015, y + 0.0015, y + 0.004], (ph, yy) => 0.011 + 0.0045 + 0.0035 * (1 - Math.abs(yy - y) / 0.004), 60, { crease: 40 });
      // cap sleeves: padded rolls over the point of the shoulder
      for (const sx of [-1, 1]) quiltSleeve(g, 'quilt', [sx * 0.2, 1.55, -0.005], [sx * 0.305, 1.385, 0.0], 0.088, 0.08);
      collar(g, 'quilt', 1.565, 1.668, 0.1, 0.086);
      // belt and buckle
      const by = 1.035; garment(g, 'leather', [by - 0.02, by - 0.019, by + 0.019, by + 0.02], () => 0.0245, 48, { crease: 30 });
      const bp = bodyPt(0, by, 0.0265); g.extrude('iron', [[-0.026, -0.024], [0.026, -0.024], [0.026, 0.024], [-0.026, 0.024]].map((q) => [q[0], q[1] + by]), [[[-0.016, -0.014], [0.016, -0.014], [0.016, 0.014], [-0.016, 0.014]].map((q) => [q[0], q[1] + by])], bp[2] - 0.001, bp[2] + 0.006, { crease: 20 });
      g.box('iron', [-0.0026, by - 0.019, bp[2] + 0.002], [0.0026, by + 0.019, bp[2] + 0.008], {});
      // toggles down the breast
      for (let k = 0; k < 6; k++) { const y = 1.12 + k * 0.072, p = bodyPt(0, y, 0.0195); rivet(g, 'leather', [0.012, y, p[2]], [0, 0, 1], 0.0085, { h: 0.008, seg: 8 }); g.box('leather', [-0.03, y - 0.0028, p[2] - 0.004], [0.012, y + 0.0028, p[2] + 0.0025], { ch: 0.001 }); }
      return done(g);
    }
    // ── hauberk: riveted mail in lapping rows from collar to hip, short sleeves, leather at the neck, a belt to take the weight.
    case 'a_mail': {
      const g = new Mesh(), N = 40, PH = angles(N), rows = 38, yTop = 1.585, yBot = 0.9, dy = (yTop - yBot) / rows, rings = [];
      const pt = bodyPt, base = (y) => 0.009 + 0.012 * smooth(1.02, 0.9, y);
      rings.push(PH.map((ph) => pt(ph, yTop + 0.004, base(yTop) - 0.004)));
      for (let r = 0; r < rows; r++) { const y = yTop - r * dy; rings.push(PH.map((ph) => pt(ph, y, base(y) + 0.0002)), PH.map((ph) => pt(ph, y - dy * 0.94, base(y) + 0.0036))); }
      rings.push(PH.map((ph) => pt(ph, yBot - 0.004, base(yBot) + 0.0036)), PH.map((ph) => pt(ph, yBot - 0.004, base(yBot) - 0.006)));
      g.loft('mail', rings, { uv: BOX, capStart: true, capEnd: true, crease: 34 });
      for (const sx of [-1, 1]) {
        const A = [sx * 0.2, 1.548, -0.005], B = [sx * 0.3, 1.33, 0.0], secs = [[-0.05, 0.082, 0.09, 2.1]];
        for (let r = 0; r < 12; r++) { const t = r / 12; secs.push([t + 0.004, mix(0.084, 0.07, t), mix(0.092, 0.076, t), 2.1], [t + 0.078, mix(0.084, 0.07, t) + 0.0034, mix(0.092, 0.076, t) + 0.0034, 2.1]); }
        secs.push([1.0, 0.0735, 0.0795, 2.1], [1.0, 0.062, 0.068, 2.1]);
        limbTube(g, 'mail', 20, A, B, [0, 0, 1], secs, { crease: 34 });
      }
      collar(g, 'leather', 1.572, 1.64, 0.096, 0.088);
      const by = 1.04; garment(g, 'leather_blk', [by - 0.021, by - 0.02, by + 0.02, by + 0.021], () => 0.0225, 40, { crease: 30 });
      const bp = bodyPt(0, by, 0.0245); g.extrude('bronze', [[-0.027, -0.025], [0.027, -0.025], [0.027, 0.025], [-0.027, 0.025]].map((q) => [q[0], q[1] + by]), [[[-0.017, -0.015], [0.017, -0.015], [0.017, 0.015], [-0.017, 0.015]].map((q) => [q[0], q[1] + by])], bp[2] - 0.001, bp[2] + 0.0065, { crease: 20 });
      g.box('bronze', [-0.0028, by - 0.02, bp[2] + 0.002], [0.0028, by + 0.02, bp[2] + 0.009], {});
      return done(g);
    }
    // ── warden's plate: cuirass, fauld and pauldrons in plain steel with iron edging.
    case 'a_plate': return done(plateBust('steel', 'iron'));
    // ── gilt harness: bright plate, every edge run with a gilded bead, tassets at the hips, a roundel at the throat.
    case 'a_gilt': {
      const g = plateBust('silver', 'gold', { tassets: true }), bp = [0, 1.492, 0.186], bn = norm([0, 0.3, 1]);
      fanPlate(g, 'gold', bp, bn, [0, 1, 0], 0.034, { flutes: 8, scallop: 0.16, boss: 0.014, rim: 0.005, seg: 32 });
      rivet(g, 'gem_garnet', add(bp, mul(bn, 0.012)), bn, 0.0095, { h: 0.009, seg: 10 });
      for (const sx of [-1, 1]) { const c = [sx * 0.184, 1.452, breastZ(0.184, 1.452) + 0.007], n = norm([sx * 0.68, 0.06, 0.73]); fanPlate(g, 'gold', c, n, [0, 1, 0], 0.046, { flutes: 6, scallop: 0.1, boss: 0.02, rim: 0.005, seg: 24 }); }
      return done(g);
    }
    // ── umbral harness: black plate that gives back no firelight; a gorget of upright lames opens round the throat like a corona.
    case 'a_eclipse': {
      const g = plateBust('blacksteel', 'blacksteel', { tassets: true, collar: 'blackmatte' });
      for (let k = 0; k < 11; k++) {
        const ph = (-100 + k * 20) * D + PI, c0 = [Math.sin(ph) * 0.1, 1.598, Math.cos(ph) * 0.108 + 0.002], out = norm([Math.sin(ph), 0, Math.cos(ph)]), side = norm(cross([0, 1, 0], out));
        const hgt = 0.07 + 0.045 * Math.cos((k - 5) / 5 * PI / 2) ** 1.5, up = norm([out[0] * 0.5, 1, out[2] * 0.5]), fwd = norm(cross(side, up));
        const sec = (t, kk) => { const c = add(c0, mul(up, hgt * t)); return [add(c, mul(side, 0.017 * kk)), add(c, mul(fwd, 0.0036 * kk)), add(c, mul(side, -0.017 * kk)), add(c, mul(fwd, -0.0036 * kk))]; };
        g.loft('blacksteel', [sec(-0.25, 1), sec(0.2, 1), sec(0.6, 0.78), sec(0.86, 0.44), sec(1, 0.05)], { uv: BOX, capStart: true, capEnd: true, crease: 22 });
      }
      const bp = [0, 1.492, 0.186], bn = norm([0, 0.3, 1]);
      fanPlate(g, 'blacksteel', bp, bn, [0, 1, 0], 0.036, { flutes: 12, scallop: 0.22, boss: 0.006, rim: 0.004, seg: 36 });
      rivet(g, 'gem_violet', add(bp, mul(bn, 0.006)), bn, 0.012, { h: 0.008, seg: 12 });
      return done(g);
    }
    default: throw new Error('no such armour ' + id);
  }
}

/* ───────────────────────────── rings ───────────────────────────── */

// Rings are modelled ten times life size (1 mm = 0.01) so that welding and normals keep their detail; the exporter scales them back.
export const RING_SCALE = 10;
const MM = 0.01;

/** The hoop: a D-section band about the Z axis, broadening toward the bezel at +Y. */
function hoop(m, mat, o = {}) {
  const ri = (o.ri ?? 8.8) * MM, ro = (o.ro ?? 10.7) * MM, w = (o.w ?? 2.3) * MM, e = 0.25 * MM;
  const g = new Mesh().lathe(mat, [[ri, -w + e], [ri + e, -w], [ro - 0.5 * MM, -w], [ro, -w * 0.45], [ro, w * 0.45], [ro - 0.5 * MM, w], [ri + e, w], [ri, w - e]], { closed: true, seg: o.seg ?? 48, uv: BOX, crease: o.crease ?? 36 });
  g.transform(RX(PI / 2));
  const sh = o.shoulder ?? 0.5;
  g.deform((p) => { const k = smooth(0.15, 1, p[1] / ro); return [p[0], p[1], p[2] * (1 + sh * k)]; });
  m.add(g);
  return { ri, ro, w: w * (1 + sh) };
}
/** A stone turned about +Y at height y0: profile [r, y] in mm from the girdle up. seg few + low crease = facets. */
function stone(m, mat, y0, prof, o = {}) {
  const g = new Mesh().lathe(mat, prof.map(([r, y]) => [r * MM, y * MM]), { seg: o.seg ?? 16, uv: BOX, crease: o.crease ?? 60 });
  if (o.sx || o.sz) g.deform((p) => [p[0] * (o.sx ?? 1), p[1], p[2] * (o.sz ?? 1)]);
  m.add(g, T(0, y0, 0));
}
/** Claws: n prongs rising from radius r0 at y0 and closing over the stone at radius r1, y1 (mm, relative to the bezel seat). */
function claws(m, mat, seat, n, r0, y0, r1, y1, o = {}) {
  for (let k = 0; k < n; k++) {
    const a = (k + (o.phase ?? 0.5)) / n * TAU, c = Math.cos(a), sn = Math.sin(a), sx = o.sx ?? 1, sz = o.sz ?? 1;
    const A = [c * r0 * MM * sx, seat + y0 * MM, sn * r0 * MM * sz], B = [c * r1 * MM * sx, seat + y1 * MM, sn * r1 * MM * sz], mid = [c * (r0 + (o.bow ?? 0.25)) * MM * sx, seat + mix(y0, y1, 0.62) * MM, sn * (r0 + (o.bow ?? 0.25)) * MM * sz];
    bentTube(m, mat, 5, [A, lerp(A, mid, 0.6), mid, lerp(mid, B, 0.6), B], (t) => { const r = mix(o.t0 ?? 0.42, o.t1 ?? 0.2, t) * MM; return [r, r, 2]; }, [c, 0, sn], { crease: 50 });
  }
}

export function ring(id) {
  const m = new Mesh();
  switch (id) {
    // ── blackened iron: a hammered hoop with a flat lozenge struck into its crown. No stone.
    case 'r_ash': {
      const h = hoop(m, 'iron', { seg: 20, crease: 16, w: 2.5, shoulder: 0.35 });
      const y = h.ro - 0.2 * MM, loz = (k, yy) => [[3.4 * k * MM, yy, 0], [0, yy, 2.6 * k * MM], [-3.4 * k * MM, yy, 0], [0, yy, -2.6 * k * MM]];
      m.loft('iron', [loz(1.05, y - 0.6 * MM), loz(1.05, y + 0.5 * MM), loz(0.9, y + 0.9 * MM)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
      m.loft('dark', [loz(0.5, y + 0.86 * MM), loz(0.5, y + 0.93 * MM), loz(0.4, y + 0.93 * MM)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });   // a sooty heart to the lozenge
      return { mesh: m, info: {} };
    }
    // ── kindling ring: gold, a garnet cabochon in six claws, a beaded collar under it.
    case 'r_spark': {
      const h = hoop(m, 'gold', { w: 2.0, shoulder: 0.7 }), seat = h.ro - 0.3 * MM;
      stone(m, 'gold', seat, [[0, 0], [3.3, 0], [3.7, 0.5], [3.6, 1.5], [3.2, 1.7], [0, 1.7]], { seg: 20, crease: 40 });
      for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; rivet(m, 'gold', [Math.cos(a) * 3.75 * MM, seat + 0.55 * MM, Math.sin(a) * 3.75 * MM], [Math.cos(a), 0.2, Math.sin(a)], 0.42 * MM, { seg: 6 }); }
      stone(m, 'gem_garnet', seat + 1.5 * MM, [[0, 0], [3.1, 0], [3.0, 0.7], [2.5, 1.7], [1.5, 2.5], [0.5, 2.85], [0, 2.9]], { seg: 20, crease: 70 });
      claws(m, 'gold', seat, 6, 3.35, 0.9, 2.3, 3.5);
      return { mesh: m, info: {} };
    }
    // ── rime signet: silver, a step-cut blue stone in a square collet with a claw at every corner, a bead on each shoulder.
    case 'r_frost': {
      const h = hoop(m, 'silver', { w: 2.2, shoulder: 0.75 }), seat = h.ro - 0.3 * MM;
      const oct = (hx, hz, c, y) => [[hx - c, y, hz], [hx, y, hz - c], [hx, y, -hz + c], [hx - c, y, -hz], [-hx + c, y, -hz], [-hx, y, -hz + c], [-hx, y, hz - c], [-hx + c, y, hz]].map((q) => [q[0] * MM, seat + q[1] * MM, q[2] * MM]);
      m.loft('silver', [oct(3.9, 3.2, 0.8, 0), oct(4.3, 3.6, 0.9, 0.6), oct(4.3, 3.6, 0.9, 1.8), oct(3.9, 3.2, 0.8, 2.0), oct(3.6, 2.9, 0.7, 1.7)], { uv: BOX, capStart: true, capEnd: true, crease: 26 });
      m.loft('gem_blue', [oct(3.6, 2.9, 0.7, 1.6), oct(3.6, 2.9, 0.7, 2.3), oct(3.0, 2.3, 0.6, 2.9), oct(2.2, 1.5, 0.45, 3.25)], { uv: BOX, capStart: true, capEnd: true, crease: 14 });
      claws(m, 'silver', seat, 4, 5.2, 0.5, 3.7, 3.0, { phase: 0.5, sx: 1.0, sz: 0.84, t0: 0.5, t1: 0.24, bow: 0.1 });
      for (const sx of [-1, 1]) for (const dz of [-1, 0, 1]) rivet(m, 'silver', [sx * 6.0 * MM, seat - 1.2 * MM - Math.abs(dz) * 0.1 * MM, dz * 1.3 * MM], [sx * 0.9, 0.6, 0], 0.5 * MM, { seg: 6 });
      return { mesh: m, info: {} };
    }
    // ── levin ring: heavy gold; the yellow stone has a crack clean across it.
    case 'r_storm': {
      const h = hoop(m, 'gold', { w: 2.8, ro: 10.9, shoulder: 0.55 }), seat = h.ro - 0.3 * MM;
      stone(m, 'gold', seat, [[0, 0], [4.3, 0], [4.6, 0.4], [4.6, 1.0], [4.1, 1.9], [3.9, 1.9], [0, 1.6]], { seg: 8, crease: 24 });
      const prof = [[0, 0], [3.7, 0], [3.7, 0.5], [2.9, 1.5], [1.8, 2.0], [0, 2.0]];
      stone(m, 'gem_yellow', seat + 1.6 * MM, prof, { seg: 8, crease: 16 });
      // the crack: a hair of darkness lying on the crown of the stone
      const top = (x, z) => { const r = Math.hypot(x, z); return seat + (1.6 + (r < 1.8 ? 2.0 : r < 2.9 ? mix(2.0, 1.5, (r - 1.8) / 1.1) : mix(1.5, 0.5, Math.min(1, (r - 2.9) / 0.8)))) * MM; };
      const path = [[-3.4, -0.7], [-2.2, -0.2], [-1.5, -0.9], [-0.4, -0.1], [0.5, -0.6], [1.3, 0.3], [2.3, -0.1], [3.4, 0.6]];
      const pts = path.map(([x, z]) => [x * MM, top(x, z) + 0.035 * MM, z * MM]);
      bead(m, 'dark', pts, pts.map(() => [0, 1, 0]), 0.085 * MM, { seg: 4 });
      claws(m, 'gold', seat, 4, 4.2, 0.9, 2.9, 3.3, { phase: 0.5, t0: 0.55, t1: 0.26 });
      return { mesh: m, info: {} };
    }
    // ── ring of the dark sun: black steel edged with gold wire; a violet stone in a corona of fine points.
    case 'r_eclipse': {
      const h = hoop(m, 'blacksteel', { w: 2.4, shoulder: 0.6 }), seat = h.ro - 0.3 * MM;
      for (const sd of [-1, 1]) { const pts = [], nn = []; for (let i = 0; i < 56; i++) { const a = i / 56 * TAU, k = 1 + 0.6 * smooth(0.15, 1, Math.sin(a)); pts.push([Math.cos(a) * (h.ro - 0.25 * MM), Math.sin(a) * (h.ro - 0.25 * MM), sd * 2.4 * MM * k]); nn.push([Math.cos(a), Math.sin(a), sd * 0.6]); } bead(m, 'gold', pts, nn, 0.24 * MM, { seg: 5, loop: true }); }
      stone(m, 'blacksteel', seat, [[0, 0], [3.4, 0], [3.9, 0.7], [3.7, 1.6], [3.3, 1.8], [0, 1.6]], { seg: 24, crease: 36 });
      stone(m, 'gem_violet', seat + 1.5 * MM, [[0, 0], [3.2, 0], [3.2, 0.4], [2.4, 1.3], [1.6, 1.6], [0, 1.6]], { seg: 10, crease: 14 });
      // the corona: gold points thrown outward round the stone, long and short by turns
      for (let k = 0; k < 16; k++) {
        const a = (k + 0.5) / 16 * TAU, c = Math.cos(a), sn = Math.sin(a), L = (k % 2 ? 1.5 : 2.7) * MM, A = [c * 3.6 * MM, seat + 1.2 * MM, sn * 3.6 * MM], B = [c * 3.6 * MM + c * L, seat + 1.2 * MM + L * 0.55, sn * 3.6 * MM + sn * L];
        limbTube(m, 'gold', 4, A, B, [0, 1, 0], [[-0.1, 0.36 * MM, 0.2 * MM, 2], [0.3, 0.3 * MM, 0.18 * MM, 2], [1, 0.03 * MM, 0.03 * MM, 2]], { crease: 30 });
      }
      return { mesh: m, info: {} };
    }
    default: throw new Error('no such ring ' + id);
  }
}

/* ───────────────────────────── first-person pieces ───────────────────────────── */

/** The kit's mitten gauntlet closed on a haft (the warden's hands are built from it): finger flexion, and the centre of its fist. */
export const GRIP_CURLS = [62, 78, 66];
export const GRIP_CENTRE = [0, 0.085, -0.036];
// The pilgrim's own gauntlet and vambrace are built in gear.js.
export { gripHand, foreArm, VM_GRIP, VM_WEAR, VM_INFO } from './gear.js';

export const MODEL_IDS = ['w_warden', 'w_ferry', 'w_ember', 'w_rime', 'w_vesper', 'w_eclipse', 's_plank', 's_kite', 's_gate', 's_rime', 's_seal', 's_wheel', 'h_kettle', 'h_bascinet', 'h_great', 'h_crown', 'h_eclipse', 'a_gambeson', 'a_mail', 'a_plate', 'a_gilt', 'a_eclipse', 'r_ash', 'r_spark', 'r_frost', 'r_storm', 'r_eclipse', ...MODEL_IDS_2];

/** Build the model for an item id. Returns {mesh, info, post (scale to apply after finalizing; rings only)}. */
export function itemModel(id) {
  const k = id[0];
  if (k === 'w') return weapon(id);
  if (k === 's') return shield(id);
  if (k === 'h') return helm(id);
  if (k === 'a') return armor(id);
  if (k === 'r') return { ...ring(id), post: 1 / RING_SCALE };
  throw new Error('no model for ' + id);
}
