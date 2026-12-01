// 修枝人 · THE PRUNER of the lower court, as rigid parts for the runtime's IK rig, with the description of its skeleton.
//
// The gardener of the citadel, who prunes what grows where it should not: an executioner who works with a gardener's
// tools. The fast one of the run — slight and wiry, barely taller than a man, all forward lean and long forearms.
// A deep pointed hood of oiled hide and, where a face should be, a plain iron mask: two slits and no mouth. A short
// mantle of the same hide, its edge cut in scallops, a latten stud in every tongue; under it a sleeveless jack of small
// iron plates, each riveted through, over a quilted coat of washed-out gardener's blue. Bracers and greaves are all its
// harness; the rest is hide, soft boots, heavy gloves with an iron bar over the knuckles. From the belt hang a leather
// apron cut into tongues, a coil of cord, a pouch and a small bell. In each hand a billhook grown into a falchion:
// single-edged, forge-black with a bright ground bevel, the blade turning over into a beak, a thorn standing on its back.
// They are not a pair — the right one longer and slimmer, the left broader and heavier.
//
// Not modelled, for the runtime to hang as cloth: the long tail of the hood (from its point, down the back: `cape`) and
// the lower halves of the apron's five tongues (`tongue0`…`tongue4`). The bell swings from the belt as a dangle.
//
// Frames (as gen/actors/rig.js). The figure stands on y = 0 at the origin and faces +Z; its right hand is on −X; sides are
// named by its own hands (R = −X, L = +X). Body parts are stored in the rest pose, translated so their pivot joint is at
// the origin; hands in the hand frame (wrist at the origin, fingers +Y, back of the hand +Z); `weapon` in the weapon frame
// (the grip's centre at the origin, blade +Y, edge +X); `offhand` — the second blade — in the LEFT hand's frame, lying in
// the fist the way the first lies in the right (see rig.offhand); the bell in its own frame (fixing point at the origin,
// hanging toward −Y). Everything here is at the kit's canonical size (an ordinary man); gen/foes/build.js scales by `scale`.
import { Mesh } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, mix, clamp, smooth, basis, xf, T, S, RX, RY, RZ, X, PI, TAU, DEG } from '../lib/math.js';
import { BOX, lin1, spline1, secPt, angles, limbFrame, place, limbTube, bentTube, shell, bead, rivet, surfBar, fanPlate, surfNormal, ik2 } from '../kit/statue-lib.js';
import { _parts as K } from '../kit/statue.js';
import { GRIP_CURLS, GRIP_CENTRE, NECK_Y, WAIST_Y } from '../actors/items.js';

const D = DEG;
export const PRUNER_SCALE = 1.1;
const HIDE = 'prunerhide', STRAP = 'prunerstrap', QUILT = 'prunerquilt', HOSE = 'prunerhose', MASK = 'prunermask', IRON = 'pruneriron', BRASS = 'gauntbrass';
const STEEL = 'prunerblade', EDGE = 'blade_worn', HAFT = 'prunerhaft', CORD = 'rope';
// proportions against the kit's ordinary man: a little long in the leg, narrow, the forearm a fifth longer than a man's
const LEG_Y = 1.02, LEG_XZ = 0.93, DY = 0.96 * (LEG_Y - 1);
const UPPER = 0.298, FORE = 0.318, HAND = 1.0, STOOP = 15 * D, HEAD_TILT = 8 * D, HEAD_K = 1.06;
const wrapPh = (ph) => { ph = ((ph % TAU) + TAU) % TAU; return ph > PI ? ph - TAU : ph; };
const rotX = (p, c, a) => { const y = p[1] - c[1], z = p[2] - c[2], cs = Math.cos(a), sn = Math.sin(a); return [p[0], c[1] + y * cs - z * sn, c[2] + y * sn + z * cs]; };
const WAIST = [0, WAIST_Y + DY, 0.004];
/** From the kit's upright torso to the rest pose: lifted with the legs, then bowed forward — little at the loins, most at the shoulders. */
const bowAt = (y) => STOOP * (0.4 + 0.6 * smooth(1.12, 1.56, y));
const tor = (p) => rotX([p[0], p[1] + DY, p[2]], WAIST, bowAt(p[1]));

/* ───────────────────────────── small makers ───────────────────────────── */

/** A ring about centre c in the plane of unit vectors Xa, Ya (radii rx, o.ry); prof: its section [[radial, axial], …]. */
function torus(m, mat, c, Xa, Ya, rx, prof, seg = 40, o = {}) {
  const Za = cross(Xa, Ya), ry = o.ry ?? rx, fr = [];
  for (let i = 0; i < seg; i++) { const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a); fr.push({ p: add(c, add(mul(Xa, ca * rx), mul(Ya, sa * ry))), n: norm(add(mul(Xa, ca * ry), mul(Ya, sa * rx))), b: Za }); }
  m.sweep(mat, prof, fr, { closed: true, loop: true, uv: BOX, crease: o.crease ?? 34 });
}
const polygon = (r, n, ra = r) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * TAU; return [Math.cos(a) * r, Math.sin(a) * ra]; });
/** v ∈ 0..1 → a value, visiting the given ones at equal steps of v. */
const rows = (ys) => (v) => { const t = clamp(v) * (ys.length - 1), i = Math.min(ys.length - 2, Math.floor(t)); return mix(ys[i], ys[i + 1], t - i); };
const frameOf = (pivot, child, bend) => { const Y = norm(sub(child, pivot)), Z = norm(sub(bend, mul(Y, dot(bend, Y)))), Xa = cross(Y, Z); return [Xa[0], Y[0], Z[0], Xa[1], Y[1], Z[1], Xa[2], Y[2], Z[2]]; };
const taper = (keys) => { const f = lin1(keys); return (s) => f(s)[0]; };
/** A unit ball. */
const ball = (mat, seg = 12) => new Mesh().lathe(mat, [-90, -60, -30, 0, 30, 60, 90].map((a) => [Math.max(0, Math.cos(a * D)), Math.sin(a * D)]), { seg, uv: BOX, crease: 40 });
/** A small domed stud at p, standing along n. */
function stud(m, mat, p, n, r, seg = 4) {
  n = norm(n); let x = cross(n, [0, 1, 0]); if (len(x) < 1e-3) x = cross(n, [1, 0, 0]); x = norm(x); const z = cross(x, n), h = r * 0.7;
  const ring = (rr, hh) => Array.from({ length: seg }, (_, k) => { const a = (k + 0.5) / seg * TAU, c = Math.cos(a) * r * rr, s = Math.sin(a) * r * rr; return [p[0] + x[0] * c + z[0] * s + n[0] * h * hh, p[1] + x[1] * c + z[1] * s + n[1] * h * hh, p[2] + x[2] * c + z[2] * s + n[2] * h * hh]; });
  m.loft(mat, [ring(1, -0.4), ring(1, 0.3), ring(0.55, 1)], { uv: BOX, capEnd: true, crease: 62 });
}
/** Something turned about the Y axis: prof [[r, y], …] bottom → top; o.flat presses it oval (z). */
function turned(m, mat, prof, o = {}) {
  const g = new Mesh().lathe(mat, prof, { seg: o.seg ?? 14, uv: BOX, crease: o.crease ?? 30 });
  if (o.flat) g.deform((q) => [q[0], q[1], q[2] * o.flat]);
  m.add(g, o.at ? T(...o.at) : null);
}
/** A bar along X lofted through stations [x, ry, rz, dy, dz], eight-sided. */
function barX(m, mat, st, y0, o = {}) {
  const n = o.sides ?? 8, rings = st.map(([x, ry, rz, dy = 0, dz = 0]) => Array.from({ length: n }, (_, k) => { const a = (k + 0.5) / n * TAU; return [x, y0 + dy + Math.cos(a) * ry, dz + Math.sin(a) * rz]; }));
  m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: o.crease ?? 26 });
}
/** A padded sleeve along A → B: its channels run along it. st: stations [t along the limb, radius, k (0 = smooth: a hem, the head of the sleeve)]. */
function quiltTube(m, mat, A, B, front, st, Kq = 7, o = {}) {
  const fr = limbFrame(sub(B, A), front), L = len(sub(B, A)), N = Kq * 6, amp = o.amp ?? 0.0052, fl = o.flat ?? 1.05;
  const rings = st.map(([t, r, k = 1]) => { const c = add(A, mul(fr.Y, t * L)); return Array.from({ length: N }, (_, i) => { const a = i / N * TAU, rr = r + k * amp * Math.abs(Math.sin(Kq * a)) ** 0.62; return place(c, fr, Math.sin(a) * rr, Math.cos(a) * rr * fl); }); });
  m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 60 });
}
/** Loft an open strip of rings so that it faces away from `inside` (a point within the thing, near the first ring). */
function strip(m, mat, rings, inside, o = {}) {
  const A = rings[0][0], B = rings[0][1], C = rings[1][1], nn = cross(sub(B, A), sub(C, A)), c = mul(add(add(A, B), C), 1 / 3);
  m.loft(mat, rings, { uv: BOX, closed: false, flip: dot(nn, sub(c, inside)) < 0, crease: o.crease ?? 14 });
}

/* ───────────────────────────── the body under the clothes ───────────────────────────── */

// half width · half depth · centre z, by height (kit frame, upright): a narrow chest, a waist with nothing on it
const BODY = spline1([[0.8, 0.168, 0.12, 0], [0.9, 0.166, 0.118, 0], [0.97, 0.16, 0.112, 0.001], [1.035, 0.146, 0.104, 0.002], [1.085, 0.135, 0.098, 0.003], [1.2, 0.146, 0.107, 0.008],
  [1.3, 0.16, 0.117, 0.012], [1.38, 0.17, 0.121, 0.012], [1.46, 0.172, 0.115, 0.008], [1.51, 0.16, 0.102, 0.004], [1.555, 0.125, 0.09, 0.001], [1.6, 0.085, 0.08, 0]]);
const body = (ph, y, off = 0) => { const [a, b, zc] = BODY(y), q = secPt(ph, a + off, b + off, 2.25); return [q[0], y, q[1] + zc]; };
const outOf = (ph, y) => norm(sub(body(ph, y, 0.02), body(ph, y, 0)));

/* ───────────────────────────── jack, mantle, cowl ───────────────────────────── */

/** The jack: seven rows of small iron plates lapping downward, each with its lower corners struck off and a latten rivet through it. Kit frame. */
function jack(m) {
  const NP = 24, ROW = 0.046, d = TAU / NP / 2 * 0.93, o0 = 0.0045, o1 = 0.0118;
  for (let k = 0; k < 7; k++) {
    const yB = 1.066 + k * ROW, yT = yB + ROW + 0.01, yM = mix(yB, yT, 0.26), oM = mix(o1, o0, 0.26);
    for (let j = 0; j < NP; j++) {
      const ph = (j + (k % 2) * 0.5) / NP * TAU;
      if (k === 6 && Math.abs(Math.abs(wrapPh(ph)) - PI / 2) < 36 * D) continue;      // the armholes
      const hex = (e) => [body(ph - d, yT, o0 + e), body(ph + d, yT, o0 + e), body(ph + d, yM, oM + e), body(ph + d * 0.46, yB, o1 + e), body(ph - d * 0.46, yB, o1 + e), body(ph - d, yM, oM + e)];
      m.loft(IRON, [hex(0), hex(-0.0045)], { uv: BOX, capStart: true, crease: 30 });
      const yr = mix(yB, yT, 0.66); stud(m, BRASS, body(ph, yr, mix(o1, o0, 0.66) + 0.0002), add(outOf(ph, yr), [0, 0.12, 0]), 0.0034, 4);
    }
  }
}

// the mantle: half width · half depth before · half depth behind, by height (kit frame). It lies on sloping shoulders, hangs
// clear of the breast, and comes down to a point before and a longer one behind, as the cape of a hood does.
const NSC = 20, TONGUE = TAU / NSC, NECK_TOP = 1.608;
const MAN = lin1([[1.25, 0.25, 0.158, 0.15], [1.4, 0.25, 0.154, 0.142], [1.45, 0.246, 0.148, 0.136], [1.5, 0.241, 0.14, 0.128], [1.54, 0.23, 0.13, 0.12], [1.565, 0.205, 0.12, 0.112], [1.585, 0.165, 0.11, 0.104], [1.6, 0.12, 0.1, 0.097], [1.608, 0.097, 0.093, 0.092]]);
const manPt = (ph, y, off = 0) => { const [a, bf, bb] = MAN(y), q = secPt(ph, a + off, (Math.cos(ph) >= 0 ? bf : bb) + off, 2.2); return [q[0], y, q[1] + 0.002]; };
/** 1 at the middle of a tongue of the scalloped edge (one is centred on the breast), 0 at the cusps between. */
const scal = (ph) => { const f = (((ph / TONGUE + 0.5) % 1) + 1) % 1; return Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2)); };
const hem0 = (ph) => 1.432 - 0.085 * Math.max(0, Math.cos(ph)) ** 2.2 - 0.125 * Math.max(0, -Math.cos(ph)) ** 2.2;
const hem = (ph) => hem0(ph) - 0.03 * scal(ph);
/** The hide does not hang flat: slow folds that grow toward the edge (w: 0 at the neck, 1 at the edge). */
const mfold = (ph, w) => w ** 1.5 * (0.0065 * Math.cos(7 * ph + 1) + 0.0045 * Math.cos(11 * ph + 2.6));
const manAt = (ph, w, off = 0, rise = 0) => manPt(ph, mix(NECK_TOP, hem(ph) + rise, w), off + mfold(ph, w));
/** One piece of the mantle, from cusp to cusp: W are its rows as fractions of the way from the neck to the edge (rise: its edge so much higher). A stud in each tongue. */
function mantlePanel(m, ph0, ph1, W, off, rise = 0) {
  const nt = Math.round((ph1 - ph0) / TONGUE), row = rows(W), g = (ph, w) => manAt(ph, w, off, rise);
  shell(m, HIDE, nt * 6, W.length - 1, (u, v) => manAt(mix(ph0, ph1, u), row(v), off, rise), 0.0036, { flip: true, crease: 62, ne: 0.004 });
  for (let i = 0; i < nt; i++) { const ph = ph0 + (i + 0.5) * TONGUE, w = 1 - 0.017 / (NECK_TOP - hem(ph) - rise), p = g(ph, w); stud(m, BRASS, p, surfNormal(g, ph, w, 2e-3, [p[0], 0, p[2]]), 0.0042, 6); }
}
// The mantle is in four pieces: before and behind it is part of the body (and reaches round to the points of the shoulders);
// over each shoulder lies a shorter flap that rides with the arm — small, so that a lifted arm lifts a cap and not a wing.
const W_YOKE = [0, 0.06, 0.13, 0.22, 0.34, 0.5, 0.66, 0.83, 1], W_FLAP = [0.2, 0.3, 0.42, 0.56, 0.72, 0.86, 1], FLAP_RISE = 0.034;

// the cowl: the hood's own hide gathered about the neck in a wide folded collar, sagging before (it hides where the head turns on the shoulders)
const COWL_M = X(T(0, 1.59, 0), RX(10 * D), T(0, -1.59, 0));
function cowl() {
  const m = new Mesh(), PH = angles(48), fold = (ph) => 0.5 * Math.cos(5 * ph + 0.6) + 0.3 * Math.cos(8 * ph + 2.1) + 0.2 * Math.cos(13 * ph + 4);
  const ring = (y, a, b, k, dy = 0) => PH.map((ph) => { const f = 1 + k * fold(ph), q = secPt(ph, a * f, b * f, 2.1); return [q[0], y + dy * fold(ph), q[1] + 0.002]; });
  m.loft(HIDE, [ring(1.668, 0.08, 0.084, 0), ring(1.642, 0.088, 0.092, 0.02), ring(1.616, 0.1, 0.103, 0.05), ring(1.593, 0.115, 0.116, 0.075, 0.004), ring(1.576, 0.124, 0.124, 0.085, 0.006), ring(1.567, 0.121, 0.121, 0.08, 0.006), ring(1.567, 0.1, 0.1, 0.02)], { uv: BOX, capStart: true, capEnd: true, crease: 50 });
  return m.transform(COWL_M);
}

/* ───────────────────────────── hood and mask ───────────────────────────── */

const HEAD_M = X(RX(HEAD_TILT), S(HEAD_K));
const TAIL_ANCHORS = [[-0.024, 0.036, -0.166], [0, 0.032, -0.171], [0.024, 0.036, -0.166]];     // where the hood's tail (cloth) is sewn on (head frame, before HEAD_M)
/**
 * The head: a hood of hide — a fan of ovals hinged under the chin, the last of them the opening, which overhangs the brow in
 * a point — its own point flopped over behind and hanging down the nape (the cloth tail is sewn to its end); and in the
 * opening the iron face. Local: the neck joint at the origin, facing +Z.
 */
function headMesh() {
  const m = new Mesh(), P0 = [0, -0.04, 0.066], NR = 17, N = 32, PHH = angles(N);
  // by the fan's angle (deg, 0 = straight back from the hinge, 90 = up): length · half width · how sharp its far end
  const HOOD = spline1([[-14, 0.178, 0.096, 0], [4, 0.186, 0.102, 0], [20, 0.2, 0.106, 0.002], [36, 0.238, 0.108, 0.004], [50, 0.276, 0.108, 0.006], [64, 0.302, 0.105, 0.008], [78, 0.306, 0.1, 0.01], [90, 0.3, 0.094, 0.012], [101, 0.29, 0.088, 0.02]]);
  const THS = Array.from({ length: NR }, (_, i) => mix(-14, 101, i / (NR - 1)));
  const fan = (deg, scale = 1, depth = 0) => {
    const th = deg * D, dir = [0, Math.sin(th), -Math.cos(th)], nrm = [0, Math.cos(th), Math.sin(th)], [L, ha, hk] = HOOD(deg);
    return PHH.map((ps) => { const q = secPt(ps, ha * scale, L / 2 * scale, 2.15, hk * scale, 0, 0.5), al = q[1] + L / 2; return [q[0], P0[1] + dir[1] * al - nrm[1] * depth, P0[2] + dir[2] * al - nrm[2] * depth]; });
  };
  m.loft(HIDE, [...THS.map((t) => fan(t)), fan(101, 0.92, 0.01), fan(101, 0.865, 0.03)], { uv: BOX, capStart: true, capEnd: true, crease: 46 });
  m.loft('dark', [fan(101, 0.86, 0.034), fan(101, 0.8, 0.055)], { uv: BOX, capStart: true, capEnd: true });
  // a rolled edge round the opening, and the seam over the crown
  const rim = fan(101, 1, -0.0015), rc = rim.reduce((s, p) => add(s, p), [0, 0, 0]).map((v) => v / N);
  bead(m, HIDE, rim, rim.map((p) => sub(p, rc)), 0.0072, { loop: true, seg: 6 });
  const crest = THS.slice(3).map((deg) => { const th = deg * D, dir = [0, Math.sin(th), -Math.cos(th)], [L, , hk] = HOOD(deg); return { p: add(P0, mul(dir, L + hk)), n: dir }; });
  bead(m, HIDE, crest.map((c) => c.p), crest.map((c) => c.n), 0.0032, { seg: 5 });
  // the point of the hood: it leaves the back of the crown, folds over and hangs down the nape, close against the hood
  { const path = spline1([[0, 0.222, -0.058], [0.14, 0.226, -0.098], [0.32, 0.2, -0.134], [0.55, 0.15, -0.154], [0.8, 0.085, -0.163], [1, 0.03, -0.166]]), pts = Array.from({ length: 13 }, (_, i) => { const [y, z] = path(i / 12); return [0, y, z]; });
    bentTube(m, HIDE, 10, pts, (t) => [mix(0.046, 0.026, smooth(0, 0.85, t)), mix(0.034, 0.011, smooth(0.05, 1, t)), 2.1], [0, 0, -1], { crease: 46 }); }

  // the mask: one long plain plate bent round the face; two sights, drooping a little outward, and nothing else
  const MW = spline1([[-0.02, 0.012], [-0.008, 0.028], [0.02, 0.043], [0.06, 0.057], [0.105, 0.0645], [0.15, 0.066], [0.19, 0.063], [0.22, 0.055], [0.238, 0.042]]);
  const MZ = spline1([[-0.02, 0.079], [0, 0.09], [0.05, 0.1], [0.11, 0.105], [0.16, 0.105], [0.2, 0.1], [0.238, 0.089]]), RM = 0.105;
  const EY = 0.134, EH = 0.0048, SL = 0.12, DEEP = 0.014, NU = 20;
  const VS = [-0.02, -0.008, 0.02, 0.06, 0.1, EY - 0.016, EY - EH, EY, EY + EH, EY + 0.016, 0.168, 0.196, 0.22, 0.238], NV = VS.length - 1, yv = rows(VS);
  const droop = (x, y) => y - SL * Math.max(0, Math.abs(x) - 0.018) * (1 - smooth(0.016, 0.055, Math.abs(y - EY)));
  const mk = (x, y, off = 0) => [x, droop(x, y), MZ(y)[0] + Math.sqrt(RM * RM - x * x) - RM + off];
  const groove = (u, v) => { const a = Math.abs(u * 2 - 1) * NU / 2; return clamp(Math.min(a - 3, 8 - a)) * Math.max(0, 1 - Math.abs(v * NV - 7)); };   // 1 along the bottom of each sight
  shell(m, MASK, NU, NV, (u, v) => { const y = yv(v); return mk((u * 2 - 1) * MW(y)[0], y, -DEEP * groove(u, v)); }, 0.0042, { crease: 26 });
  for (const sx of [-1, 1]) m.grid('dark', 4, 1, (a, b) => mk(sx * mix(0.335, 0.765, a) * MW(EY)[0], EY + (b - 0.5) * 2 * EH * 0.76, -0.003), { flip: sx < 0 });
  for (const y of [0.005, 0.05, 0.095, 0.178, 0.212]) for (const sx of [-1, 1]) { const x = sx * (MW(y)[0] - 0.008); rivet(m, MASK, mk(x, y), [x / RM, 0, Math.sqrt(1 - (x / RM) ** 2)], 0.0032, { seg: 5 }); }
  return m.transform(HEAD_M);
}

/* ───────────────────────────── hips: the coat's skirt, belt, apron, what hangs from it ───────────────────────────── */

const SKIRT_K = 14, BELT_Y = 1.035;
const flare = (y) => 0.011 + 0.03 * smooth(1.07, 0.86, y);
const beltOff = flare(BELT_Y) + 0.0062 + 0.002, apronOff = (y) => flare(y) + 0.0062 + 0.0052;
const TONGUES = [-2, -1, 0, 1, 2].map((i) => i * 23.5 * D), TONGUE_HW = 10.7 * D, APRON_Y = 0.884;
/** Kit frame (upright, not yet lifted). Returns { mesh, bellAt }. */
function pelvisKit() {
  const m = new Mesh(), PH = angles(SKIRT_K * 6), P36 = angles(36), P48 = angles(48);
  // the coat at the waist, which shows when the body bends
  m.loft(QUILT, [1.2, 1.14, 1.085, 1.04].map((y) => P36.map((ph) => body(ph, y, -0.003))), { uv: BOX, capStart: true, capEnd: true, crease: 40 });
  // its skirt: quilted in upright channels, a rolled hem
  const ch = (ph) => 0.0062 * Math.abs(Math.sin(SKIRT_K * ph)) ** 0.62, ring = (y, e = 0, q = 1) => PH.map((ph) => body(ph, y, flare(y) + e + q * ch(ph)));
  m.loft(QUILT, [ring(1.105, -0.009, 0), ring(1.085), ring(1.03), ring(0.975), ring(0.925), ring(0.882), ring(0.866, 0.0045, 0), ring(0.853, 0.0045, 0), ring(0.853, -0.012, 0), ring(0.91, -0.02, 0)], { uv: BOX, capStart: true, capEnd: true, crease: 60 });
  // belt, buckle, the strap's end
  m.loft(STRAP, [[BELT_Y - 0.02, 0], [BELT_Y - 0.0185, 0.0048], [BELT_Y + 0.0185, 0.0048], [BELT_Y + 0.02, 0]].map(([y, e]) => P48.map((ph) => body(ph, y, beltOff + e))), { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  const on = (ph, y, e = 0) => { const p = body(ph, y, beltOff + 0.0048 + e), n = outOf(ph, y), t = norm(cross([0, 1, 0], n)); return { p, n, t, M: basis(t, [0, 1, 0], n, p) }; };
  { const b = new Mesh();
    b.extrude(IRON, [[-0.021, -0.027], [0.021, -0.027], [0.021, 0.027], [-0.021, 0.027]], [[[-0.0125, -0.0185], [0.0125, -0.0185], [0.0125, 0.0185], [-0.0125, 0.0185]]], 0, 0.0055, { crease: 20 });
    b.box(IRON, [-0.016, -0.0028, 0.003], [0.021, 0.0028, 0.0085], { ch: 0.001 });
    m.add(b, on(14 * D, BELT_Y).M);
    const e = new Mesh(); e.extrude(STRAP, [[-0.0105, 0], [0.0105, 0], [0.0105, -0.1], [0, -0.118], [-0.0105, -0.1]], [], 0, 0.004, { crease: 20 });
    m.add(e, X(on(23 * D, BELT_Y - 0.014).M, RZ(-8 * D))); }
  // the apron: its tongues begin under the belt (their lower halves are cloth)
  for (const pc of TONGUES) {
    const f = (u, v) => { const y = mix(1.034, 0.868, v); return body(pc + mix(-TONGUE_HW, TONGUE_HW, u), y, apronOff(y) + 0.005 * v * v); };
    shell(m, HIDE, 4, 5, f, 0.0038, { flip: true, crease: 30 });
    for (const sg of [-1, 1]) { const ph = pc + sg * 0.55 * TONGUE_HW, y = 0.998; stud(m, BRASS, body(ph, y, apronOff(y) + 0.0004), outOf(ph, y), 0.0038, 5); }
  }
  // a coil of cord at the right hip, hung from the belt by a loop of strap
  { const ph = -106 * D, y = 0.94, c0 = body(ph, y, flare(y) + 0.0062 + 0.014), n = outOf(ph, y), t = norm(cross([0, 1, 0], n)), wire = polygon(0.0052, 6);
    for (let k = 0; k < 5; k++) { const a = ((k * 37) % 11 - 5) * 0.012; torus(m, CORD, add(add(c0, mul(n, (k - 2) * 0.0042)), [0, (k % 2) * 0.004, 0]), norm(add(t, mul(n, a))), [0, 1, 0], 0.047 + (k % 3) * 0.0025, wire, 20, { ry: 0.06 + (k % 2) * 0.003, crease: 50 }); }
    const tie = [[0.0022, -0.0065], [0.0022, 0.0065], [-0.0022, 0.0065], [-0.0022, -0.0065]];
    for (const sg of [1, -1]) torus(m, sg > 0 ? STRAP : CORD, add(c0, [0, sg * 0.062, 0]), n, [0, 1, 0], 0.0155, tie, 12, { ry: 0.0095, crease: 40 });
    const lp = new Mesh(); lp.box(STRAP, [-0.0085, 0.05, -0.016], [0.0085, 0.105, -0.011], { ch: 0.001 }); lp.box(STRAP, [-0.0085, 0.05, 0.011], [0.0085, 0.105, 0.016], { ch: 0.001 });
    m.add(lp, basis(t, [0, 1, 0], n, c0)); }
  // a pouch behind the left hip
  { const q = on(150 * D, BELT_Y - 0.055), b = new Mesh();
    b.box(STRAP, [-0.036, -0.04, -0.006], [0.036, 0.034, 0.027], { ch: 0.007 });
    b.box(HIDE, [-0.038, -0.006, -0.002], [0.038, 0.04, 0.0305], { ch: 0.006 });
    rivet(b, BRASS, [0, 0.002, 0.0305], [0, 0, 1], 0.005, { seg: 6 });
    for (const x of [-0.022, 0.022]) b.box(STRAP, [x - 0.007, 0.03, -0.004], [x + 0.007, 0.078, 0.005], { ch: 0.0015 });
    m.add(b, q.M); }
  // the staple the bell's chain hangs from, under the belt at the left hip
  const sph = 76 * D, sy = BELT_Y - 0.03, sc = body(sph, sy, beltOff + 0.006), sn = outOf(sph, sy);
  torus(m, IRON, sc, sn, [0, 1, 0], 0.0085, polygon(0.0026, 4), 10, { crease: 50 });
  return { mesh: m, bellAt: add(sc, [0, -0.0062, 0]) };
}

/* ───────────────────────────── limbs ───────────────────────────── */

/** The arm for the +X side between the given joints: upper — the sleeve; elbow — its padding and a patch of hide; fore — sleeve's end, the glove's cuff, the bracer. */
function armParts(sh, el, wr) {
  const A = { upper: new Mesh(), elbow: new Mesh(), fore: new Mesh() }, out = norm([1, -0.1, -0.25]);
  quiltTube(A.upper, QUILT, sh, el, out, [[-0.13, 0.022, 0], [-0.09, 0.036, 0], [-0.02, 0.0425], [0.2, 0.0445], [0.55, 0.0425], [0.9, 0.041], [1.03, 0.0415]], 7);
  const pe = norm(mul(add(norm(sub(sh, el)), norm(sub(wr, el))), -1));                   // the point of the elbow
  A.elbow.add(ball(QUILT, 12), X(T(...el), S(0.0438)));
  fanPlate(A.elbow, HIDE, add(el, mul(pe, 0.0375)), pe, sub(sh, el), 0.036, { boss: 0.012, rim: 0.0035, seg: 12 });
  const dF = norm(sub(wr, el)), Lf = len(sub(wr, el)), frF = limbFrame(dF, out), at = (t) => add(el, mul(dF, t * Lf));
  const ra = (t) => mix(0.0415, 0.03, t), rb = (t) => mix(0.04, 0.0255, t);
  quiltTube(A.fore, QUILT, el, wr, out, [[-0.06, 0.0405], [0.1, 0.042], [0.3, 0.04], [0.4, 0.039], [0.412, 0.042, 0], [0.43, 0.042, 0], [0.432, 0.035, 0]], 7);
  limbTube(A.fore, HIDE, 16, at(0.36), at(1.025), out, [[0, ra(0.36), rb(0.36), 2.1], [0.5, ra(0.69), rb(0.69), 2.1], [1, ra(1.02), rb(1.02), 2.1]], { crease: 30 });
  // the bracer: a gutter of iron over the back of the forearm, three ribs along it, its ends turned out; three straps beneath
  const br = (phi, t, off = 0) => place(at(t), frF, Math.sin(phi) * (ra(t) + off), Math.cos(phi) * (rb(t) + off));
  const lip = (v) => 0.004 * (smooth(0.14, 0, v) + smooth(0.88, 1, v));
  shell(A.fore, IRON, 12, 7, (u, v) => br(mix(-116, 116, u) * D, mix(0.45, 0.95, v), 0.0042 + lip(v)), 0.004, { crease: 24 });
  for (const p0 of [-58, 0, 58]) surfBar(A.fore, IRON, (s, w) => { const t = mix(0.5, 0.905, s), p = br(p0 * D + w / ra(t), t, 0.0042); return { p, n: norm(sub(p, at(t))) }; }, 6, (s) => 0.0032 * (0.6 + 0.4 * Math.sin(PI * s)), 0.003, { sink: 0.002 });
  for (const t of [0.53, 0.7, 0.87]) {
    limbTube(A.fore, STRAP, 14, at(t - 0.011), at(t + 0.011), out, [[0, ra(t) + 0.0022, rb(t) + 0.0022, 2.1], [1, ra(t) + 0.0022, rb(t) + 0.0022, 2.1]], { crease: 30 });
    for (const sg of [-1, 1]) { const p = br(sg * 103 * D, t, 0.0044); rivet(A.fore, BRASS, p, norm(sub(p, at(t))), 0.0036, { seg: 5 }); }
  }
  return A;
}

/** A heavy glove closed to grip, an iron bar over its knuckles, a cuff that covers the wrist. Hand frame. */
function glove(thumbX) {
  const m = K.gauntletHand(HIDE, IRON, thumbX, GRIP_CURLS, false);
  const ring = (y, a, b) => angles(14).map((p) => { const q = secPt(p, a, b, 2.3); return [q[0], y, q[1]]; });
  m.loft(HIDE, [ring(-0.052, 0.0375, 0.033), ring(-0.05, 0.0405, 0.036), ring(-0.044, 0.0405, 0.036), ring(-0.02, 0.038, 0.031), ring(0.004, 0.037, 0.0265), ring(0.004, 0.03, 0.02)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  return m.transform(S(HAND));
}

/** The leg for the +X side at the kit's joints (info receives them): hose, a pad strapped on the knee, a soft boot, a greave over its shaft. */
function legParts(info) {
  const L = { thigh: new Mesh(), knee: new Mesh(), shin: new Mesh(), foot: new Mesh() };
  const Hp = [0.094, 0.96, 0], Kn = [0.122, 0.515, 0.014], An = [0.146, 0.098, -0.012], yaw = 13 * D, front = [Math.sin(yaw * 0.6), 0, Math.cos(yaw * 0.6)];
  Object.assign(info, { Hp, Kn, An, yaw, front, heel: 0.07, toe: 0.196 });
  limbTube(L.thigh, HOSE, 18, lerp(Hp, Kn, -0.05), lerp(Hp, Kn, 0.985), front, [[0, 0.07, 0.074, 2.1], [0.14, 0.088, 0.094, 2.1], [0.45, 0.082, 0.09, 2.1, 0, 0, 0.8, 0, 0.004], [0.8, 0.064, 0.067, 2.1], [1, 0.055, 0.057, 2.1]], { crease: 30 });
  // knee
  const kc = (dy) => add(Kn, [0, dy, -0.002]);
  limbTube(L.knee, HOSE, 14, kc(0.062), kc(-0.062), front, [[0, 0.03, 0.03, 2], [0.2, 0.049, 0.05, 2], [0.5, 0.055, 0.058, 2], [0.8, 0.049, 0.05, 2], [1, 0.03, 0.03, 2]], { crease: 30 });
  fanPlate(L.knee, HIDE, add(Kn, mul(front, 0.05)), front, [0, 1, 0], 0.044, { egg: 0.12, boss: 0.016, rim: 0.004, seg: 14 });
  limbTube(L.knee, STRAP, 14, kc(0.011), kc(-0.011), front, [[0, 0.0575, 0.0605, 2], [1, 0.0575, 0.0605, 2]], { crease: 30 });
  // shin: the hose down into the boot; the boot's shaft with its turned-down top; the greave
  limbTube(L.shin, HOSE, 14, [Kn[0], Kn[1] - 0.01, Kn[2]], [Kn[0] + 0.004, Kn[1] - 0.1, Kn[2] - 0.002], front, [[0, 0.05, 0.052, 2.1], [1, 0.05, 0.055, 2.1]], { crease: 30 });
  const A3 = [Kn[0], Kn[1] - 0.07, Kn[2]], frS = limbFrame(sub(An, A3), front), Ls = len(sub(An, A3)), sc = (t) => add(A3, mul(frS.Y, t * Ls));
  const SH = lin1([[0, 0.052, 0.057, 0], [0.025, 0.0585, 0.064, 0], [0.085, 0.0585, 0.064, 0], [0.1, 0.053, 0.059, 0], [0.36, 0.054, 0.066, -0.008], [0.75, 0.04, 0.046, 0], [0.95, 0.0405, 0.046, 0], [1.02, 0.044, 0.05, 0]]);
  limbTube(L.shin, HIDE, 18, A3, An, front, [0, 0.025, 0.085, 0.1, 0.22, 0.36, 0.55, 0.75, 0.95, 1.02].map((t) => { const [a, b, dz] = SH(t); return [t, a, b, 2.1, 0, 0, 0.8, 0, dz]; }), { crease: 30 });
  const gv = (phi, t, off) => { const [a, b, dz] = SH(t), q = secPt(phi, a + off, b + off, 2.1, 0.009, 0, 0.4); return place(sc(t), frS, q[0], q[1] + dz); };
  const lip = (v) => 0.0035 * (smooth(0.12, 0, v) + smooth(0.9, 1, v));
  shell(L.shin, IRON, 14, 8, (u, v) => { const phi = mix(-100, 100, u) * D; return gv(phi, mix(0.14 - 0.06 * Math.max(0, Math.cos(phi)) ** 3, 0.93, v), 0.0045 + lip(v)); }, 0.0042, { crease: 24 });
  for (const t of [0.3, 0.74]) {
    const [a, b, dz] = SH(t);
    limbTube(L.shin, STRAP, 16, sc(t - 0.014), sc(t + 0.014), front, [[0, a + 0.0022, b + 0.0022, 2.1, 0, 0, 0.8, 0, dz], [1, a + 0.0022, b + 0.0022, 2.1, 0, 0, 0.8, 0, dz]], { crease: 30 });
    for (const sg of [-1, 1]) { const p = gv(sg * 88 * D, t, 0.0048), c = sc(t); rivet(L.shin, BRASS, p, norm(sub(p, c)), 0.004, { seg: 5 }); }
  }
  // foot: a soft boot on a sole, the ankle wound twice with a thong
  const foot = new Mesh(), FP = lin1([[-0.07, 0.03, 0.058], [-0.05, 0.04, 0.082], [-0.012, 0.045, 0.098], [0.03, 0.046, 0.084], [0.08, 0.048, 0.058], [0.13, 0.049, 0.043], [0.16, 0.046, 0.037], [0.183, 0.037, 0.031], [0.196, 0.02, 0.022]]), LIFT = 0.009;
  const fr = (z, off = 0) => { const [w, h] = FP(z), W = w + off, Hh = h + off, pts = [], n = 11; for (let i = 0; i < n; i++) { const a = PI * i / (n - 1); pts.push([W * Math.cos(a), LIFT + Math.max(0, Hh * Math.sin(a) ** 0.8), z]); } for (const t of [0.25, 0.5, 0.75]) pts.push([-W + 2 * W * t, LIFT - 0.002, z]); return pts; };
  foot.loft(HIDE, [fr(-0.07, -0.01), fr(-0.066), fr(-0.05), fr(-0.012), fr(0.03), fr(0.08), fr(0.13), fr(0.16), fr(0.183), fr(0.196)], { uv: BOX, capStart: true, capEnd: true, crease: 55 });
  const sole = (z, e) => { const W = FP(z)[0] + e; return [[W, LIFT + 0.002, z], [-W, LIFT + 0.002, z], [-W, 0, z], [W, 0, z]]; };
  foot.loft(STRAP, [sole(-0.075, -0.012), sole(-0.072, 0.003), sole(-0.05, 0.003), sole(-0.012, 0.003), sole(0.03, 0.003), sole(0.08, 0.003), sole(0.13, 0.003), sole(0.16, 0.003), sole(0.183, 0.003), sole(0.198, 0.002), sole(0.202, -0.007)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  limbTube(foot, HIDE, 14, [0, 0.135, -0.004], [0, 0.068, 0.002], [0, 0, 1], [[0, 0.043, 0.049, 2.1], [0.5, 0.047, 0.054, 2.1], [1, 0.046, 0.058, 2.1]], { crease: 30 });
  for (const y of [0.114, 0.097]) limbTube(foot, STRAP, 12, [0, y + 0.0045, -0.002], [0, y - 0.0045, -0.002], [0, 0, 1], [[0, 0.049, 0.057, 2.1], [1, 0.049, 0.0575, 2.1]], { crease: 30 });
  L.foot.add(foot, X(T(An[0], 0, An[2]), RY(yaw)));
  return L;
}

/* ───────────────────────────── the bell ───────────────────────────── */

/** A small bell on a few links of chain: fixing point at the origin, hanging toward −Y. Returns {mesh, length}. */
function bellDangle() {
  const m = new Mesh(), nL = 4, pitch = 0.0165, wire = polygon(0.0021, 4);
  for (let k = 0; k < nL; k++) torus(m, IRON, [0, -0.0086 - k * pitch, 0], k % 2 ? [0, 0, 1] : [1, 0, 0], [0, 1, 0], 0.0052, wire, 10, { ry: 0.0106, crease: 50 });
  const y0 = -0.0086 - (nL - 1) * pitch - 0.0106 - 0.0036, k = 0.92;
  torus(m, BRASS, [0, y0 + 0.006, 0], [0, 0, 1], [0, 1, 0], 0.0058, polygon(0.0024, 4), 10, { crease: 50 });
  const prof = [[0, -0.07], [0.02, -0.074], [0.0325, -0.086], [0.0352, -0.0935], [0.0385, -0.0945], [0.0405, -0.089], [0.037, -0.074], [0.0305, -0.052], [0.026, -0.03], [0.0236, -0.016], [0.0252, -0.0145], [0.0252, -0.012], [0.0228, -0.0105], [0.0185, -0.005], [0.0085, -0.0008], [0.0085, 0.003], [0, 0.003]];
  m.lathe(BRASS, prof.map(([r, y]) => [r * k, y0 + y * k]), { seg: 16, uv: BOX, crease: 30 });
  m.lathe(IRON, [[0, -0.104], [0.0075, -0.103], [0.0098, -0.096], [0.007, -0.0885], [0.003, -0.07], [0, -0.07]].map(([r, y]) => [r * k, y0 + y * k]), { seg: 8, uv: BOX, crease: 40 });
  return { mesh: m, length: -(y0 - 0.104 * k) };
}

/* ───────────────────────────── the two hooks ───────────────────────────── */

/** A thorn: a flat spike from `base` along `dir`, its width (half a) lying along `side`, half thickness b, leaning over toward `side` as it goes. */
function thorn(m, mat, base, dir, side, L, a, b, hook = 0) {
  const d = norm(dir), s = norm(sub(side, mul(d, dot(side, d)))), u = cross(d, s), rings = [];
  for (const [t, k] of [[-0.12, 1.05], [0.06, 1], [0.3, 0.7], [0.55, 0.44], [0.8, 0.2], [1, 0.03]]) {
    const c = add(add(base, mul(d, t * L)), mul(s, hook * L * t * t)), kb = Math.min(1, k * 1.6);
    rings.push([add(c, mul(s, a * k)), add(c, mul(u, b * kb)), add(c, mul(s, -a * k)), add(c, mul(u, -b * kb))]);
  }
  m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 20 });
}

/**
 * A billhook grown into a falchion, in the weapon frame: the middle of the fist at the origin, the blade toward +Y, its
 * edge toward +X. The blade runs up (leaning a little back), then turns over toward its edge into a beak; the edge is on
 * the inside of the turn. Its flats are left black from the forge and only the bevel is ground bright.
 * o: G (origin → underside of the hand-stop) · Lc (length of the blade along its middle line) · s0 (where the turn begins, 0..1) ·
 *    lean, turn (heading at the foot and at the point, from +Y toward +X) · pw (how late the turn tightens) ·
 *    sec(s) → {wp, wn (half widths toward the edge / the back), t, ew, te (the bevel: its width, half thickness where it begins), fd} ·
 *    thorns [{s, L, a, lean, hook}] · hole {s, f, r} · fit(m, G): hand-stop, haft, butt → pommel length
 * Returns {mesh, info: {length (to the top of the blade), guard, pommel, grip2, hook, hookY (where the beak's point is: +X, +Y)}}.
 */
function billhook(o) {
  const m = new Mesh(), G = o.G, by = G + 0.03, NI = 480, P = [[o.x0 || 0, by]];
  const head = (s) => o.lean + (o.turn - o.lean) * (s <= o.s0 ? 0 : ((s - o.s0) / (1 - o.s0)) ** o.pw);
  for (let i = 0; i < NI; i++) { const h = head((i + 0.5) / NI), q = P[i]; P.push([q[0] + Math.sin(h) * o.Lc / NI, q[1] + Math.cos(h) * o.Lc / NI]); }
  const at = (s) => { const f = clamp(s) * NI, i = Math.min(NI - 1, Math.floor(f)), k = f - i, h = head(s); return { p: [mix(P[i][0], P[i + 1][0], k), mix(P[i][1], P[i + 1][1], k)], t: [Math.sin(h), Math.cos(h)], n: [Math.cos(h), -Math.sin(h)] }; };
  const pt = (s, u, z) => { const a = at(s); return [a.p[0] + a.n[0] * u, a.p[1] + a.n[1] * u, z]; };
  const ss = [0, 0.03, 0.08, 0.16, 0.26, 0.36, 0.46, 0.55, 0.62, 0.68, 0.72, 0.76, 0.8, 0.83, 0.86, 0.885, 0.91, 0.93, 0.95, 0.965, 0.98, 0.992, 1];
  const flats = [], bevel = [];
  for (const s of ss) {
    const q = o.sec(s), W = q.wp + q.wn, f = (k) => -q.wn + W * k, t = q.t, fd = q.fd || 0, sh = q.wp - q.ew, te = q.te;
    const top = [[sh, te], [f(0.5), t * 0.97], [f(0.34), t], [f(0.27), t - fd * 0.6], [f(0.2), t - fd], [f(0.13), t - fd * 0.6], [f(0.07), t], [-q.wn, t * 0.78]];
    flats.push([...top, ...top.slice().reverse().map(([u, z]) => [u, -z])].map(([u, z]) => pt(s, u, z)));
    bevel.push([[sh, -te], [q.wp, 0], [sh, te]].map(([u, z]) => pt(s, u, z)));
  }
  const inside = [P[0][0], P[0][1], 0];
  strip(m, STEEL, flats, inside); strip(m, EDGE, bevel, inside);
  for (const th of o.thorns || []) {
    const a = at(th.s), q = o.sec(th.s), base = [a.p[0] - a.n[0] * (q.wn - 0.005), a.p[1] - a.n[1] * (q.wn - 0.005), 0], cl = Math.cos(th.lean), sl = Math.sin(th.lean);
    thorn(m, STEEL, base, [-a.n[0] * cl + a.t[0] * sl, -a.n[1] * cl + a.t[1] * sl, 0], [a.t[0], a.t[1], 0], th.L, th.a, q.t * 0.92, th.hook || 0);
  }
  if (o.hole) {   // the hole it hangs by on its nail
    const q = o.sec(o.hole.s), c = pt(o.hole.s, -q.wn + (q.wp + q.wn) * o.hole.f, 0), r = o.hole.r;
    for (const sd of [-1, 1]) { const ring = (z) => Array.from({ length: 8 }, (_, i) => { const al = i / 8 * TAU; return [c[0] + Math.cos(al) * r, c[1] + Math.sin(al) * r, sd * z]; }); m.loft('dark', [ring(q.t * 0.5), ring(q.t + 0.0004)], { uv: BOX, capEnd: true }); }
  }
  // the socket: an iron sleeve from the haft up over the foot of the blade, riveted through
  const q0 = o.sec(0), cx0 = (o.x0 || 0) + (q0.wp - q0.wn) / 2, hw0 = (q0.wp + q0.wn) / 2;
  const sring = (y, cx, a, b, e) => angles(14).map((ph) => { const q = secPt(ph, a, b, e); return [cx + q[0], y, q[1]]; });
  m.loft(IRON, [sring(G + 0.006, 0, 0.0155, 0.0135, 2.2), sring(G + 0.01, 0, 0.0178, 0.0152, 2.2), sring(G + 0.02, 0, 0.0178, 0.0152, 2.2), sring(by + 0.006, cx0, hw0 + 0.0035, q0.t + 0.0042, 3.2), sring(by + 0.036, cx0, hw0 + 0.002, q0.t + 0.0032, 3.6), sring(by + 0.042, cx0, hw0 - 0.002, q0.t + 0.0006, 3.6)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  for (const sd of [-1, 1]) for (const y of [by + 0.013, by + 0.029]) rivet(m, BRASS, [cx0, y, sd * (q0.t + 0.0036)], [0, 0, sd], 0.0036, { seg: 6 });
  const pommel = o.fit(m, G);
  let top = 0; for (const r of flats) for (const p of r) top = Math.max(top, p[1]);
  const tip = pt(1, 0, 0);
  return { mesh: m, info: { length: +top.toFixed(4), guard: +G.toFixed(4), pommel: +pommel.toFixed(4), grip2: 0.09, hook: +tip[0].toFixed(4), hookY: +tip[1].toFixed(4) } };
}

/** The right hand's: the long hook. A slimmer blade, a long beak, a slender thorn; an oval hand-stop, a plain ash haft, a ring at its butt. */
function longHook() {
  const wp = taper([[0, 0.02], [0.06, 0.024], [0.4, 0.03], [0.68, 0.038], [0.8, 0.036], [0.9, 0.026], [0.97, 0.011], [1, 0.0015]]), wn = taper([[0, 0.013], [0.5, 0.016], [0.72, 0.018], [0.86, 0.014], [0.95, 0.008], [1, 0.001]]), th = taper([[0, 0.005], [0.6, 0.0042], [0.88, 0.0031], [1, 0.0008]]);
  const sec = (s) => { const a = wp(s), b = wn(s), t = th(s), sharp = smooth(0.03, 0.1, s); return { wp: a, wn: b, t, ew: Math.min(mix(0.002, 0.011, sharp), (a + b) * 0.3), te: t * mix(0.9, 0.66, sharp), fd: t * 0.36 * smooth(0.05, 0.12, s) * smooth(0.8, 0.66, s) }; };
  return billhook({ G: 0.05, Lc: 0.63, s0: 0.7, lean: -3 * D, turn: 100 * D, pw: 1.35, x0: 0.002, sec, thorns: [{ s: 0.63, L: 0.072, a: 0.013, lean: 26 * D, hook: 0.12 }], hole: { s: 0.52, f: 0.3, r: 0.0046 },
    fit: (m, G) => { const lo = 0.062, r = 0.0142;
      turned(m, IRON, [[0, G], [0.021, G], [0.0265, G + 0.002], [0.0275, G + 0.0045], [0.0265, G + 0.007], [0.021, G + 0.009], [0, G + 0.009]], { seg: 16, flat: 0.78, crease: 30 });      // the hand-stop
      turned(m, HAFT, [[0, -lo], [r * 1.16, -lo], [r * 1.2, -lo + 0.01], [r * 1.07, -lo + 0.032], [r * 0.98, -0.012], [r, 0.012], [r * 1.05, G - 0.012], [r * 1.02, G + 0.001], [0, G + 0.001]], { seg: 12, flat: 0.86 });
      turned(m, IRON, [[0, -lo - 0.011], [0.0118, -lo - 0.011], [0.0176, -lo - 0.005], [0.0182, -lo + 0.007], [0.017, -lo + 0.009], [0, -lo + 0.009]], { seg: 12, flat: 0.86, crease: 26 });   // butt cap
      torus(m, IRON, [0, -lo - 0.0185, 0], [1, 0, 0], [0, 1, 0], 0.0082, polygon(0.0023, 4), 10, { crease: 50 });                                                                   // and its ring
      return lo + 0.011 + 0.0165; } });
}
/** The left hand's: the broad hook. A cleaver's belly, a short beak, a heavy thorn; a finger-lug for a guard, a haft bound in tarred cord. */
function broadHook() {
  const wp = taper([[0, 0.026], [0.08, 0.031], [0.42, 0.04], [0.64, 0.05], [0.78, 0.046], [0.9, 0.032], [0.97, 0.013], [1, 0.0016]]), wn = taper([[0, 0.016], [0.5, 0.02], [0.7, 0.022], [0.86, 0.016], [0.95, 0.009], [1, 0.0012]]), th = taper([[0, 0.0054], [0.6, 0.0046], [0.88, 0.0033], [1, 0.0009]]);
  const sec = (s) => { const a = wp(s), b = wn(s), t = th(s), sharp = smooth(0.04, 0.12, s); return { wp: a, wn: b, t, ew: Math.min(mix(0.002, 0.013, sharp), (a + b) * 0.3), te: t * mix(0.9, 0.66, sharp), fd: t * 0.36 * smooth(0.06, 0.14, s) * smooth(0.78, 0.64, s) }; };
  return billhook({ G: 0.05, Lc: 0.57, s0: 0.66, lean: -2 * D, turn: 106 * D, pw: 1.3, x0: 0.003, sec, thorns: [{ s: 0.52, L: 0.056, a: 0.02, lean: 10 * D, hook: 0.28 }], hole: { s: 0.44, f: 0.3, r: 0.005 },
    fit: (m, G) => { const lo = 0.06, r = 0.0138, n = 44, p = [[0, -lo + 0.012]];
      turned(m, IRON, [[0, G - 0.001], [0.0185, G - 0.001], [0.0215, G + 0.003], [0.0215, G + 0.008], [0.0185, G + 0.012], [0, G + 0.012]], { seg: 14, flat: 0.84, crease: 30 });                // a heavy collar
      barX(m, IRON, [[0.01, 0.0066, 0.006, 0], [0.03, 0.0062, 0.0056, 0.001], [0.042, 0.0052, 0.0048, 0.006], [0.049, 0.0034, 0.0032, 0.014], [0.0515, 0.0012, 0.0012, 0.021]], G + 0.0055);        // the lug before the fingers
      for (let i = 0; i <= n; i++) { const t = i / n; p.push([r * (0.96 + 0.1 * Math.sin(PI * t)) + (i % 2 ? 0.0011 : 0), mix(-lo + 0.012, G - 0.004, t)]); } p.push([0, G - 0.004]);
      turned(m, 'grip_black', p, { seg: 12, flat: 0.86, crease: 60 });
      turned(m, HAFT, [[0, -lo - 0.006], [r * 1.22, -lo - 0.006], [r * 1.3, -lo + 0.002], [r * 1.14, -lo + 0.016], [0, -lo + 0.016]], { seg: 12, flat: 0.86 });                                  // the wood swells at the butt
      turned(m, IRON, [[0, -lo - 0.0135], [0.0046, -lo - 0.0135], [0.0072, -lo - 0.011], [0.0125, -lo - 0.0085], [0.0135, -lo - 0.005], [0, -lo - 0.005]], { seg: 8, flat: 0.86, crease: 26 });   // a washer and the tang peened over it
      return lo + 0.0135; } });
}

/* ───────────────────────────── the rig ───────────────────────────── */

const KSH = [0.185, 1.52, -0.008];                                                        // the shoulder, kit frame
const J = { hips: [0, 0.96 + DY, 0], waist: WAIST, neck: tor([0, NECK_Y, 0.002]), shL: tor(KSH) };
J.hipL = [0.094 * LEG_XZ, 0.96 * LEG_Y, 0]; J.knL = [0.122 * LEG_XZ, 0.515 * LEG_Y, 0.014 * LEG_XZ]; J.anL = [0.146 * LEG_XZ, 0.098 * LEG_Y, -0.012 * LEG_XZ];
// rest arm: hanging, a little out and well forward of the hips, the elbow bent and pointing back
J.wrL = add(J.shL, mul(norm([0.17, -1, 0.15]), 0.975 * (UPPER + FORE)));
J.elL = ik2(J.shL, J.wrL, UPPER, FORE, [0.3, 0.05, -1]);
const mirror = (p) => [-p[0], p[1], p[2]];
for (const k of ['sh', 'el', 'wr', 'hip', 'kn', 'an']) J[k + 'R'] = mirror(J[k + 'L']);

/**
 * Build the pruner. Returns { parts: {name: Mesh (kit size, pivot at the origin)}, rig (kit size; build.js scales it), J,
 * clothMats: materials of the simulated cloth, scale: the size it is built at against a man }.
 */
export function foeRig() {
  const parts = {}, put = (name, mesh, pivot) => { parts[name] = pivot ? mesh.transform(T(-pivot[0], -pivot[1], -pivot[2])) : mesh; };
  const rel = (p, piv) => sub(p, piv), up = (p) => [p[0], p[1] + DY, p[2]];

  // ── pelvis
  const pk = pelvisKit(); put('pelvis', pk.mesh.transform(T(0, DY, 0)), J.hips);

  // ── torso: the hide the plates are riveted to, the jack, the mantle before and behind, the cowl
  const tk = new Mesh(), P40 = angles(40);
  tk.loft(STRAP, [1.05, 1.085, 1.14, 1.2, 1.26, 1.32, 1.38, 1.43, 1.47, 1.5, 1.525, 1.55, 1.575, 1.6].map((y) => P40.map((ph) => body(ph, y, 0.0035))), { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  jack(tk);
  mantlePanel(tk, -63 * D, 63 * D, W_YOKE, 0); mantlePanel(tk, 117 * D, 243 * D, W_YOKE, 0);
  tk.add(cowl());
  put('torso', tk.deform(tor), J.waist);

  // ── head
  put('head', headMesh());

  // ── shoulders: the mantle's flaps, which ride with the arms
  const flap = new Mesh(); mantlePanel(flap, 45 * D, 135 * D, W_FLAP, 0.0046, FLAP_RISE);
  { const g = (ph, w) => manAt(ph, w, 0.0046 + 0.0005, FLAP_RISE), pts = [], nn = []; for (const w of [0.24, 0.32, 0.42, 0.54, 0.66, 0.78, 0.9]) { const p = g(PI / 2, w); pts.push(p); nn.push(surfNormal(g, PI / 2, w, 2e-3, [p[0], 0.3, 0])); } bead(flap, HIDE, pts, nn, 0.0034, { seg: 5 }); }   // the seam over the point of the shoulder
  flap.deform(tor);
  const M = S(-1, 1, 1), mir = (mesh) => new Mesh().add(mesh, M);
  put('pauldronR', mir(flap), J.shR); put('pauldronL', flap, J.shL);

  // ── arms and legs (built for +X, mirrored for the right)
  const armL = armParts(J.shL, J.elL, J.wrL);
  const legInfo = {}, legL = legParts(legInfo), legM = S(LEG_XZ, LEG_Y, LEG_XZ);
  for (const k of ['thigh', 'knee', 'shin', 'foot']) legL[k].transform(legM);
  for (const [nm, mesh, piv] of [['upper', armL.upper, 'sh'], ['elbow', armL.elbow, 'el'], ['fore', armL.fore, 'el'],
    ['thigh', legL.thigh, 'hip'], ['knee', legL.knee, 'kn'], ['shin', legL.shin, 'kn'], ['foot', legL.foot, 'an']]) {
    put(nm + 'R', mir(mesh), J[piv + 'R']); put(nm + 'L', mesh, J[piv + 'L']);
  }
  put('handL', glove(1)); put('handR', glove(-1));

  // ── the hooks: the long one in the right hand's frame of its own; the broad one laid in the left fist — its blade along the
  //    hand's +X (the thumb's side), its edge toward the knuckles (+Y)
  const hookR = longHook(), hookL = broadHook(), gripL = mul([-GRIP_CENTRE[0], GRIP_CENTRE[1], GRIP_CENTRE[2]], HAND);
  put('weapon', hookR.mesh);
  put('offhand', hookL.mesh.transform(basis([0, 1, 0], [1, 0, 0], [0, 0, -1], gripL)));
  const bell = bellDangle(); put('bell', bell.mesh);

  // ── skeleton description
  const bendArm = (sh, el, wr) => { const c = sub(wr, sh), t = dot(sub(el, sh), c) / dot(c, c); return norm(sub(el, add(sh, mul(c, t)))); };
  const frames = {}, kneeFront = (sx) => [sx * legInfo.front[0], 0, legInfo.front[2]];
  for (const [sd, sx] of [['R', -1], ['L', 1]]) {
    const b = bendArm(J['sh' + sd], J['el' + sd], J['wr' + sd]);
    frames['upper' + sd] = frameOf(J['sh' + sd], J['el' + sd], b); frames['fore' + sd] = frameOf(J['el' + sd], J['wr' + sd], b);
    frames['thigh' + sd] = frameOf(J['hip' + sd], J['kn' + sd], kneeFront(sx)); frames['shin' + sd] = frameOf(J['kn' + sd], J['an' + sd], kneeFront(sx));
  }
  const list = [
    { name: 'pelvis', pivot: 'hips', parent: null }, { name: 'torso', pivot: 'waist', parent: 'pelvis' }, { name: 'head', pivot: 'neck', parent: 'torso' },
    ...['R', 'L'].flatMap((s) => [
      { name: 'pauldron' + s, pivot: 'sh' + s, parent: 'torso' }, { name: 'upper' + s, pivot: 'sh' + s, parent: 'torso' }, { name: 'elbow' + s, pivot: 'el' + s, parent: 'upper' + s },
      { name: 'fore' + s, pivot: 'el' + s, parent: 'upper' + s }, { name: 'hand' + s, frame: 'hand', parent: 'fore' + s },
      { name: 'thigh' + s, pivot: 'hip' + s, parent: 'pelvis' }, { name: 'knee' + s, pivot: 'kn' + s, parent: 'thigh' + s }, { name: 'shin' + s, pivot: 'kn' + s, parent: 'thigh' + s }, { name: 'foot' + s, pivot: 'an' + s, parent: 'shin' + s }]),
    { name: 'weapon', frame: 'weapon', parent: 'handR' }, { name: 'offhand', frame: 'hand', parent: 'handL' },
  ].map((p) => ({ ...p, mesh: 'pruner/' + p.name }));
  const top = (name) => { const q = list.find((e) => e.name === name); return parts[name].bounds().hi[1] + J[q.pivot][1]; };

  // where the cloth hangs. The hood's tail: a narrow strip from the end of the hood's point (it rides with the head), down the back.
  // The apron: each tongue from the lower edge of its modelled half (a hand below the belt) to its end at the knee.
  const cloth = { cape: { part: 'head', anchors: TAIL_ANCHORS.map((p) => xf(HEAD_M, p)), length: 0.78, width: 0.05, mat: 'prunerscarf', cols: 3, rows: 14 } };
  TONGUES.forEach((pc, i) => { cloth['tongue' + i] = { part: 'pelvis', anchors: [-1, 1].map((sg) => rel(up(body(pc + sg * TONGUE_HW * 0.92, APRON_Y, apronOff(APRON_Y) - 0.001)), J.hips)), length: 0.42, width: 0.062, mat: 'prunerapron', cols: 3, rows: 8 }; });
  const SC = PRUNER_SCALE, r4 = (v) => +(v * SC).toFixed(5);
  const rig = {
    scale: 1, height: top('head'), heightAll: Math.max(top('head'), top('torso')),
    joints: Object.fromEntries(['hips', 'waist', 'neck', 'shR', 'shL', 'elR', 'elL', 'wrR', 'wrL', 'hipR', 'hipL', 'knR', 'knL', 'anR', 'anL'].map((k) => [k, J[k]])),
    len: { upper: UPPER, fore: FORE, thigh: len(sub(J.knL, J.hipL)), shin: len(sub(J.anL, J.knL)), ankle: J.anL[1], footLen: (legInfo.heel + legInfo.toe) * LEG_XZ, footHeel: legInfo.heel * LEG_XZ },
    frames, parts: list,
    footYaw: { L: legInfo.yaw, R: -legInfo.yaw },   // rest toe-out baked into the feet (radians about +Y; + turns the toe toward +X)
    hand: { grip: mul(GRIP_CENTRE, HAND), axis: [-1, 0, 0], axisR: [-1, 0, 0], axisL: [1, 0, 0], knuckle: [0, 1, 0], back: [0, 0, 1], curls: GRIP_CURLS },
    weapon: hookR.info,
    // The second blade, in the LEFT hand's frame. build.js passes this through unscaled, so these are already at the size of the
    // exported mesh (kit × scale): actor.point('offhand', origin) is the middle of the fist, origin + axis · length the top of the blade.
    offhand: { kind: 'blade', axis: [1, 0, 0], edge: [0, 1, 0], origin: gripL.map(r4), length: r4(hookL.info.length), guard: r4(hookL.info.guard), pommel: r4(hookL.info.pommel), hook: r4(hookL.info.hook), hookY: r4(hookL.info.hookY) },
    cloth,
    dangles: [{ name: 'bell', mesh: 'pruner/bell', part: 'pelvis', pivot: rel(up(pk.bellAt), J.hips), length: bell.length }],
  };
  return { parts, rig, J, clothMats: ['prunerscarf', 'prunerapron'], scale: PRUNER_SCALE };
}
