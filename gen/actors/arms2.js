// The second set of arms: eleven weapons, three shields and a helm, built with the same pieces as the first (arms.js) and
// to the same rule — each is the thing itself, made in earnest. What the game calls them is the game's business (a
// practice sword may be named for a taunt); the object does not know the joke.
//
// Frames (the runtime depends on them), as in arms.js / items.js:
//   weapons   grip centre at the origin (the middle of the fist), the blade along +Y; a single edge is toward +X, flats toward ±Z
//   shields   centre at the origin, face toward +Z, up +Y; info.grip (the fist closes 4 cm behind it) and info.strap on the back
//   helms     origin at the neck pivot, facing +Z, human scale
import { Mesh } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, mix, clamp, smooth, T, S, RX, RY, RZ, X, PI, TAU, DEG } from '../lib/math.js';
import { BOX, lin1, spline1, secPt, angles, shell, bead, rivet, bentTube, surfBar, surfNormal } from '../kit/statue-lib.js';
import { _parts as K } from '../kit/statue.js';
import { uvMap } from './gear.js';
import { taper, ringFlat, ringRidge, ringBack, skin, fullerStrip, barX, mirrorSt, turned, gripOf, wheelPommel, peen, ecusson, sword, tintAll, fittings, strapOn, buckle, HAND_WEAR, SHIELD_WEAR } from './arms.js';

const D = DEG;
export const MODEL_IDS_2 = ['w_waster', 'w_cleaver', 'w_great', 'w_flamberge', 'w_cudgel', 'w_court', 'w_dirk', 'w_sabre', 'w_broken', 'w_wedge', 'w_slayer', 's_cartwheel', 's_buckler', 's_mirror', 'h_drake'];

/* ───────────────────────────── pieces ───────────────────────────── */

const circle = (cx, cy, r, n = 18, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * TAU; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
/**
 * The two faces of a ground bevel between a line where the blade has its thickness (inner: [[x, y], …], half thickness t — a
 * number, or one for every point) and its edge (outer, lying at z = 0).
 */
function bevel(m, mat, inner, outer, t) {
  const tt = (i) => (typeof t === 'number' ? t : t[i]);
  for (const sd of [1, -1]) {
    const g = m.group();
    for (let i = 0; i < inner.length - 1; i++) {
      const a = [inner[i][0], inner[i][1], sd * tt(i)], b = [outer[i][0], outer[i][1], 0], c = [outer[i + 1][0], outer[i + 1][1], 0], d = [inner[i + 1][0], inner[i + 1][1], sd * tt(i + 1)];
      const n = add(cross(sub(b, a), sub(c, a)), cross(sub(c, a), sub(d, a)));                    // (the quad's own normal: either of its halves may be a sliver)
      if ((n[2] > 0) === (sd > 0)) m.quad(mat, a, b, c, d, { grid: false, group: g, crease: 30 }); else m.quad(mat, a, d, c, b, { grid: false, group: g, crease: 30 });
    }
  }
  // where the grind stops short of the edge's end, the wedge between the two faces is closed
  const L = inner.length - 1, tl = tt(L);
  if (tl > 1e-5 && Math.hypot(inner[L][0] - outer[L][0], inner[L][1] - outer[L][1]) > 1e-5) {
    const a = [inner[L][0], inner[L][1], tl], b = [outer[L][0], outer[L][1], 0], c = [inner[L][0], inner[L][1], -tl], out = [inner[L][0] - inner[L - 1][0], inner[L][1] - inner[L - 1][1], 0];
    if (dot(cross(sub(b, a), sub(c, a)), out) > 0) m.tri(mat, a, b, c); else m.tri(mat, a, c, b);
  }
}
/** A flat mark lying a hair above a face at z (a groove gone dark, an engraved line): a strip through pts [[x, y], …], w wide. sd: which face. */
function mark(m, mat, pts, w, z, sd = 1) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], d = norm([b[0] - a[0], b[1] - a[1], 0]), nx = -d[1] * w / 2, ny = d[0] * w / 2, zz = sd * z;
    const q = [[a[0] - nx, a[1] - ny, zz], [a[0] + nx, a[1] + ny, zz], [b[0] + nx, b[1] + ny, zz], [b[0] - nx, b[1] - ny, zz]];
    if (sd > 0) m.quad(mat, q[1], q[0], q[3], q[2], { grid: false, crease: 20 }); else m.quad(mat, q[0], q[1], q[2], q[3], { grid: false, crease: 20 });
  }
}
/** A handle of two scales riveted on a flat tang: rounded-rectangle sections along Y. st: [[y, hx, hz, cx], …] from the butt up. */
function scales(m, mat, st, o = {}) {
  const N = 16, rings = st.map(([y, hx, hz, cx = 0]) => Array.from({ length: N }, (_, i) => { const q = secPt(i / N * TAU, hx, hz, o.e ?? 3.2); return [cx + q[0], y, q[1]]; }));
  m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 40 });
}
/** A small ring standing in a plane: centre c, the plane spanned by unit vectors a and b, radius R, wire r. */
function loopRing(m, mat, c, a, b, R, r, o = {}) {
  const n = o.n ?? 16, pts = [], nn = [];
  for (let i = 0; i < n; i++) { const q = i / n * TAU, v = add(mul(a, Math.cos(q)), mul(b, Math.sin(q))); pts.push(add(c, mul(v, R * (o.sx && Math.abs(Math.cos(q)) > 0.5 ? o.sx : 1)))); nn.push(v); }
  bead(m, mat, pts, nn, r, { seg: o.seg ?? 5, loop: true });
}

/** UVs for something turned about Y: v along the axis, u round it (k metres to the radian), with no smear where the angle wraps. */
const roundUV = (k) => (p, n) => { if (Math.abs(n[1]) > 0.92) return [p[0], p[2]]; let a = Math.atan2(p[2], p[0]); const an = Math.atan2(n[2], n[0]); if (a - an > PI) a -= TAU; else if (a - an < -PI) a += TAU; return [a * k, p[1]]; };
/** A smooth path through pts (3-D) in n spans: a cubic through them, keyed by the distance along. */
function curve(pts, n) {
  let L = 0; const keys = pts.map((q, i) => { if (i) L += len(sub(q, pts[i - 1])); return [L, ...q]; }), f = spline1(keys);
  return Array.from({ length: n + 1 }, (_, i) => f(L * i / n));
}
/**
 * A feather of metal: a leaf with a ridge down its middle, lying in the XY plane — from `base` toward the angle `ang`, L long,
 * w half as wide. o.roll tips it about its own length (so that it lies on its neighbour like a shingle), o.t its half thickness.
 */
function feather(m, mat, base, ang, L, w, o = {}) {
  const c = Math.cos(ang), s = Math.sin(ang), tz = o.t ?? 0.0017, cr = Math.cos(o.roll || 0), sr = Math.sin(o.roll || 0), z0 = o.z ?? 0;
  const rings = (o.prof || [[0, 0.5], [0.3, 1], [0.82, 0.8], [1, 0.07]]).map(([t, k]) => { const ww = w * k, tt = tz * (1 - 0.45 * t) * (t > 0.97 ? 0.4 : 1);
    return [[ww, 0], [0, tt], [-ww, 0], [0, -tt]].map(([a, b]) => { const a2 = a * cr - b * sr, b2 = a * sr + b * cr; return [base[0] + c * t * L - s * a2, base[1] + s * t * L + c * a2, z0 + b2]; }); });
  m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 20 });
}

/* ───────────────────────────── weapons ───────────────────────────── */

export function weapon2(id) {
  switch (id) {
    // ── the waster: a practice sword cut from one board of ash — thick, blunt, its edges dented and splintered by a
    //    thousand drills; a cross of the same wood pegged through; a grip bound in hemp; tally cuts on the flat.
    //    Its idea: the hours.
    case 'w_waster': {
      const m = new Mesh(), gy = 0.064, by = gy + 0.022, L = 0.74, lo = 0.06, AS = 'waster_ash';
      const w0 = taper([[0, 0.0215], [0.7, 0.0198], [0.9, 0.0184], [0.955, 0.0162], [0.985, 0.0122], [1, 0.0066]]), th = taper([[0, 0.0092], [0.9, 0.008], [0.97, 0.007], [1, 0.0042]]);
      const nicksP = [[0.33, 0.0032], [0.47, 0.0021], [0.52, 0.0038], [0.71, 0.0026], [0.82, 0.0018]], nicksN = [[0.41, 0.003], [0.63, 0.0034], [0.77, 0.002]];
      const nick = (list, s) => list.reduce((d, [c, dep]) => Math.max(d, dep * Math.max(0, 1 - Math.abs(s - c) / 0.011)), 0);
      const ring = (s, y) => { const t = th(s), wp = w0(s) - nick(nicksP, s), wn = w0(s) - nick(nicksN, s), e = Math.min(0.003, wp * 0.4);
        const top = [[wp, 0], [wp - e, t * 0.6], [wp * 0.5, t * 0.95], [0, t], [-wn * 0.5, t * 0.95], [-(wn - e), t * 0.6]], bot = [[-wn, 0], [-(wn - e), -t * 0.6], [-wn * 0.5, -t * 0.95], [0, -t], [wp * 0.5, -t * 0.95], [wp - e, -t * 0.6]];
        return [...top, ...bot].map(([x, z]) => [x, y, z]); };
      const ss = new Set(); for (let i = 0; i <= 44; i++) ss.add(+(i / 44).toFixed(4)); for (const [c] of [...nicksP, ...nicksN]) for (const d of [-0.011, 0, 0.011]) ss.add(+(c + d).toFixed(4)); for (const s of [0.955, 0.985]) ss.add(s);
      const SS = [...ss].sort((a, b) => a - b);
      const blade = new Mesh(); blade.loft(AS, SS.map((s) => ring(s, by + s * L)), { uv: BOX, capStart: true, capEnd: true, crease: 34 }); m.add(uvMap(blade, (p, n) => [Math.abs(n[2]) > 0.5 ? p[0] : p[2] + 0.11, p[1]]));
      // a long splinter lifted off the edge where it was struck hardest, and a split running down from the point
      { const s0 = 0.5, y0 = by + s0 * L, x0 = w0(s0) - 0.0038, pts = [[x0 - 0.002, y0, 0], [x0 + 0.001, y0 + 0.02, 0.0006], [x0 + 0.0052, y0 + 0.041, 0.0016], [x0 + 0.0105, y0 + 0.058, 0.0026]];
        m.loft(AS, pts.map((p, i) => { const k = [1, 0.8, 0.5, 0.08][i]; return [[p[0] + 0.0022 * k, p[1], p[2]], [p[0], p[1], p[2] + 0.0017 * k], [p[0] - 0.0016 * k, p[1], p[2]], [p[0], p[1], p[2] - 0.0014 * k]]; }), { uv: BOX, capStart: true, capEnd: true, crease: 24 }); }
      for (const sd of [1, -1]) { const pts = [[0.0012, 0.972], [0.0022, 0.94], [0.0008, 0.9], [0.0026, 0.86], [0.0016, 0.835]]; for (let i = 0; i < pts.length - 1; i++) mark(m, 'waster_cut', [[pts[i][0], by + L * pts[i][1]], [pts[i + 1][0], by + L * pts[i + 1][1]]], 0.0009, th(pts[i][1]) * 0.985 + 0.0002, sd); }
      // the tally: four strokes and one struck through them, cut with a knife near the cross
      { const z = th(0.1) + 0.00025, y0 = by + 0.05; for (const x of [-0.0095, -0.0045, 0.0005, 0.0055]) mark(m, 'waster_cut', [[x, y0], [x + 0.0006, y0 + 0.027]], 0.0011, z);
        mark(m, 'waster_cut', [[-0.0125, y0 + 0.006], [0.0085, y0 + 0.022]], 0.0011, z + 0.0001); }
      // the cross: a bar of the same ash let over the tang and pegged
      { const c = new Mesh(); barX(c, AS, mirrorSt([[0.089, 0.0074, 0.008], [0.0855, 0.0098, 0.0105], [0.05, 0.0105, 0.0113], [0.022, 0.011, 0.0126], [0, 0.0112, 0.013]]), gy + 0.011, { sides: 8, crease: 34 }); m.add(tintAll(uvMap(c, (p) => [p[1] + p[2], p[0]]), 96));
        for (const sd of [-1, 1]) rivet(m, 'waster_cut', [0, gy + 0.011, sd * 0.0122], [0, 0, sd], 0.0036, { h: 0.0016, seg: 6 }); }
      gripOf(m, -lo, gy + 0.003, { r: 0.0128, turns: 15, amp: 0.0017, mat: 'grip_rope', ferrule: null, oval: 0.9 });
      // the cord's end: a knot under the cross and two tails
      { const k = [0.0108, gy - 0.006, 0.0085]; rivet(m, 'grip_rope', k, [0.75, 0, 0.66], 0.0044, { h: 0.0052, seg: 6 });
        for (const [dx, dz, L2] of [[0.004, 0.006, 0.034], [0.0075, 0.001, 0.026]]) bentTube(m, 'grip_rope', 5, [k, [k[0] + dx * 0.6, k[1] - L2 * 0.4, k[2] + dz * 0.5 + 0.003], [k[0] + dx, k[1] - L2, k[2] + dz]], () => [0.0016, 0.0016, 2], [0, 0, 1], { crease: 50 }); }
      // the pommel: turned from the same piece
      { const yt = -lo, c = new Mesh(); turned(c, AS, [[0, yt - 0.04], [0.008, yt - 0.04], [0.0165, yt - 0.034], [0.021, yt - 0.022], [0.0195, yt - 0.009], [0.0135, yt - 0.002], [0.0125, yt + 0.002]], { seg: 12, flat: 0.8, crease: 34 }); m.add(tintAll(c, 150)); }
      return { mesh: m, info: { length: +(by + L).toFixed(4), guard: gy, pommel: +(lo + 0.04).toFixed(4), bladeLen: L }, wear: HAND_WEAR };
    }
    // ── the cleaver: a short slab of a blade, a hand and a half broad, its back as thick as a thumb; the point is a beak
    //    hooked forward over a notch; a hole by the back to hang it from; a full tang between two scales of dark wood.
    //    Its idea: weight, and one bite.
    case 'w_cleaver': {
      const m = new Mesh(), gy = 0.066, by = gy + 0.022, t = 0.0042, BL = 'blade_river', P = (q) => q.map(([x, y]) => [x, by + y]);
      const E = P([[0.036, 0], [0.058, 0.045], [0.08, 0.14], [0.093, 0.26], [0.098, 0.38], [0.097, 0.47], [0.091, 0.512], [0.083, 0.535], [0.0855, 0.556], [0.104, 0.584], [0.136, 0.61]]);        // the edge, heel → the beak's point
      const I = P([[0.036, 0], [0.0425, 0.047], [0.062, 0.14], [0.075, 0.26], [0.08, 0.38], [0.079, 0.47], [0.074, 0.508], [0.0665, 0.537], [0.07, 0.565], [0.09, 0.594], [0.127, 0.6105]]);   // where the grind begins
      const back = []; for (const y of [0.6, 0.52]) back.push([-0.022, y]); for (const y of [0.5, 0.482, 0.464]) back.push([-0.022, y + 0.007], [-0.0188, y + 0.0035], [-0.022, y]);   // three file-cuts in the back, for the thumb
      const top = P([[0.11, 0.632], [0.07, 0.646], [0.03, 0.652], [-0.004, 0.646], [-0.019, 0.632], ...back]), hole = circle(-0.002, by + 0.566, 0.0115, 18);
      m.extrude(BL, [[-0.022, by - 0.004], [0.036, by - 0.004], ...I, ...top], [hole], -t, t, { crease: 34 });
      // the smith's stamp: a lozenge struck into each flat above the bolster
      for (const sd of [1, -1]) { const c = [0.012, by + 0.03], q = [[0, -0.006], [0.0042, 0], [0, 0.006], [-0.0042, 0]].map(([a, b]) => [c[0] + a, c[1] + b, sd * (t + 0.0003)]); if (sd > 0) m.quad('blade_fuller', q[0], q[1], q[2], q[3], { grid: false }); else m.quad('blade_fuller', q[3], q[2], q[1], q[0], { grid: false }); }
      bevel(m, BL, I, E, t);
      for (const sd of [1, -1]) mark(m, 'blade_fuller', P([[-0.0125, 0.05], [-0.0125, 0.5]]), 0.0075, t + 0.0003, sd);                                                           // a groove under the back, left black from the forge
      // the bolster, and the handle: two scales on the tang, three latten rivets, the butt swelling into a hook for the little finger
      m.box('hiltiron', [-0.026, gy - 0.002, -0.0118], [0.041, by + 0.006, 0.0118], { ch: 0.0036 });
      scales(m, 'cudgel_wood', [[-0.074, 0.0155, 0.0105, 0.008], [-0.066, 0.0205, 0.0128, 0.0068], [-0.05, 0.0215, 0.0136, 0.004], [-0.03, 0.018, 0.0132, 0.001], [0, 0.0166, 0.0128, 0], [0.035, 0.0172, 0.0126, 0.001], [gy - 0.001, 0.019, 0.0122, 0.002]]);
      m.box('hiltiron', [-0.0165, -0.066, -0.0022], [0.0235, gy, 0.0022], {});                                                                                                // the tang showing between them
      for (const sd of [-1, 1]) for (const y of [-0.046, -0.004, 0.038]) rivet(m, 'gauntbrass', [0.0015, y, sd * 0.0128], [0, 0, sd], 0.0042, { h: 0.0026, seg: 8 });
      loopRing(m, 'hiltiron', [0.0085, -0.0825, 0], [1, 0, 0], [0, 1, 0], 0.0098, 0.0018, { n: 14 });                                                                        // a ring through the butt, to hang it by
      return { mesh: m, info: { length: +(by + 0.652).toFixed(4), guard: gy, pommel: 0.092, bladeLen: 0.652 }, wear: HAND_WEAR };
    }
    // ── the great sword: a blade longer than a man's leg, broad and nearly parallel; above the cross a ricasso wrapped in
    //    leather, closed by a pair of lugs; long straight quillons with a ring to either side; a grip for two hands though
    //    one must do. Its idea: reach, and the time it takes.
    case 'w_great': {
      const L = 1.2, w = taper([[0, 0.0262], [0.098, 0.0262], [0.106, 0.03], [0.117, 0.0505], [0.127, 0.0332], [0.15, 0.0338], [0.55, 0.0318], [0.84, 0.0278], [0.93, 0.0218], [0.975, 0.0108], [1, 0.0007]]);
      const th = taper([[0, 0.0064], [0.1, 0.006], [0.2, 0.005], [0.8, 0.0036], [0.96, 0.002], [1, 0.0006]]), fl = (s) => smooth(0.14, 0.19, s) * smooth(0.6, 0.48, s);
      const sec = (s) => { const W = w(s), t = th(s), sharp = smooth(0.125, 0.17, s), lug = smooth(0.1, 0.117, s) * smooth(0.13, 0.117, s);
        return { w: W, t: t * (1 - 0.35 * lug), bw: W * mix(0.93, 0.7, sharp) * (1 - 0.25 * lug), ew: mix(0.0006, 0.0026, sharp) * Math.min(1, W / 0.012), te: mix(t * 0.85, Math.min(t * 0.5, 0.002), sharp), fw: W * 0.24, fd: t * 0.42 * fl(s) }; };
      const ss = [0, 0.03, 0.07, 0.098, 0.106, 0.112, 0.117, 0.122, 0.127, 0.138, 0.15, 0.19, 0.25, 0.32, 0.4, 0.48, 0.55, 0.62, 0.7, 0.77, 0.84, 0.885, 0.93, 0.955, 0.975, 0.99, 1];
      const gy = 0.072, gh = 0.02, lo = 0.2, by = gy + gh;
      const q = sword({
        gy, gh, lo, blade: { L, mat: 'blade_worn', ring: (s, y) => ringFlat(sec(s), y), ss }, skins: [{ mat: 'blade_fuller', strip: fullerStrip(sec, fl) }],
        guard: (m, y) => {
          barX(m, 'hiltiron', mirrorSt([[0.158, 0.0034, 0.0034, 0.004], [0.154, 0.0078, 0.0074, 0.003], [0.146, 0.0084, 0.008, 0.002], [0.136, 0.0058, 0.0056, 0.001], [0.07, 0.0064, 0.006], [0.028, 0.0082, 0.0076], [0, 0.0094, 0.0088]]), y + 0.0092);
          ecusson(m, 'hiltiron', y - 0.004, y + 0.022, 0.0205, 0.0128, 0.004);
          // a ring to either side of the cross, for the knuckles of the hand that is put over it
          for (const sd of [-1, 1]) { const pts = []; for (let i = 0; i <= 12; i++) { const a = PI * i / 12; pts.push([-Math.cos(a) * 0.04, y + 0.0092, sd * (0.004 + Math.sin(a) ** 0.8 * 0.04)]); } bentTube(m, 'hiltiron', 6, pts, () => [0.0042, 0.0042, 2.4], [0, 1, 0], { crease: 44 }); }
        },
        grip: { r: 0.0142, turns: 40, risers: [0.24, 0.5, 0.76], mat: 'grip_black', amp: 0.0008, oval: 0.88, ferrule: 'hiltiron' },
        pommel: (m, yt) => { turned(m, 'hiltiron', [[0, yt - 0.062], [0.006, yt - 0.062], [0.0098, yt - 0.056], [0.0188, yt - 0.048], [0.0248, yt - 0.032], [0.0226, yt - 0.014], [0.0158, yt - 0.004], [0.0146, yt], [0, yt]], { seg: 8, crease: 22 }); peen(m, 'gripwire', yt - 0.062); return 0.0725; },
      });
      // the ricasso's leather: a sleeve sewn up one face, its seam showing
      { const m = q.mesh, rings = []; for (const s of [0.006, 0.03, 0.07, 0.094]) { const W = w(s) + 0.0019, t = th(s) + 0.0019, c = 0.0034; rings.push([[W, t - c], [W - c, t], [-W + c, t], [-W, t - c], [-W, -t + c], [-W + c, -t], [W - c, -t], [W, -t + c]].map(([x, z]) => [x, by + s * L, z])); }
        m.loft('grip_brown', rings, { uv: BOX, capStart: true, capEnd: true, crease: 34 });
        const seam = []; for (let i = 0; i <= 10; i++) seam.push([0.004 * (i % 2 ? 1 : -1), by + mix(0.012, 0.107, i / 10), th(0.05) + 0.0021]); bead(m, 'grip_pale', seam, seam.map(() => [0, 0, 1]), 0.0007, { seg: 4 }); }
      return q;
    }
    // ── the flame-blade: a blade that goes up like a flame, every wave of its two edges real; forge-dark flats and a ridge
    //    between them, quillons that curl, a writhen pommel. Its idea: the cut that comes later than it looks.
    case 'w_flamberge': {
      const L = 0.98, NW = 7.5, s0 = 0.11, s1 = 0.95, w = taper([[0, 0.0258], [0.1, 0.0252], [0.5, 0.0222], [0.85, 0.0162], [0.95, 0.009], [1, 0.0006]]), th = taper([[0, 0.006], [0.5, 0.005], [0.9, 0.003], [1, 0.0006]]);
      const ph = (s) => TAU * NW * (s - s0) / (s1 - s0), amp = (s) => 0.0082 * smooth(s0, s0 + 0.05, s) * smooth(1, s1 - 0.04, s) * (1 - 0.45 * s);
      const sec = (s) => { const sharp = smooth(0.03, 0.09, s), A = amp(s); return { w: w(s) * (1 + (A > 0 ? 0.07 * Math.cos(2 * ph(s)) : 0)), t: th(s), cx: A * Math.sin(ph(s)), ew: mix(0.0005, 0.0022, sharp) * Math.min(1, w(s) / 0.01), te: th(s) * mix(0.6, 0.22, sharp), hollow: 0.12 * sharp }; };
      const ss = [0, 0.03, 0.06, 0.09]; for (let i = 0; i <= NW * 8; i++) ss.push(+(s0 + (s1 - s0) * i / (NW * 8)).toFixed(4)); ss.push(0.965, 0.98, 0.992, 1);
      return sword({
        gy: 0.07, gh: 0.017, lo: 0.062, blade: { L, mat: 'blade_ember', ring: (s, y) => ringRidge(sec(s), y), ss },
        guard: (m, y) => {   // each quillon turns toward the point and curls at its end
          const yc = y + 0.008;
          for (const sx of [-1, 1]) {
            const pts = curve([[0.002, yc, 0], [0.04, yc, 0], [0.072, yc + 0.0015, 0], [0.09, yc + 0.008, 0], [0.098, yc + 0.02, 0], [0.094, yc + 0.031, 0], [0.084, yc + 0.034, 0], [0.0775, yc + 0.028, 0]].map(([a, b, c]) => [sx * a, b, c]), 18);
            bentTube(m, 'hiltiron', 8, pts, (t) => { const r = mix(0.0086, 0.0034, smooth(0, 1, t) ** 0.8); return [r * 0.94, r, 2.6]; }, [0, 0, 1], { crease: 30 });
            rivet(m, 'hiltiron', [sx * 0.0772, yc + 0.0265, 0], [-sx * 0.5, -0.85, 0], 0.0046, { h: 0.0058, seg: 8 });
          }
          ecusson(m, 'hiltiron', y - 0.004, y + 0.019, 0.0165, 0.011, 0.0036);
          for (const sd of [-1, 1]) rivet(m, 'gauntbrass', [0, yc, sd * 0.011], [0, 0, sd], 0.0038, { seg: 6 });
        },
        grip: { r: 0.0128, risers: [0.25, 0.75], mat: 'grip_black', turns: 30, ferrule: 'gauntbrass' },
        pommel: (m, yt) => {   // writhen: eight flutes twisted a third of a turn
          const g = new Mesh().lathe('hiltiron', [[0, -0.05], [0.0052, -0.05], [0.0086, -0.0455], [0.0178, -0.037], [0.0226, -0.025], [0.0198, -0.0115], [0.0138, -0.0035], [0.0128, 0], [0, 0]], { seg: 16, uv: BOX, crease: 20 });
          g.deform((p) => { const a = Math.atan2(p[2], p[0]), r = Math.hypot(p[0], p[2]), k = 1 + 0.11 * Math.cos(8 * a) * smooth(0.004, 0.014, r), tw = (p[1] + 0.05) * 22, c = Math.cos(tw), s = Math.sin(tw), x = p[0] * k, z = p[2] * k; return [x * c - z * s, p[1], x * s + z * c]; });
          m.add(g, T(0, yt, 0)); peen(m, 'gauntbrass', yt - 0.05, 0.9); return 0.0595;
        },
      });
    }
    // ── the cudgel: a club turned from one billet, slim in the hand and swelling to a head bound in iron and studded;
    //    a lashing of cord round the head where it split once; leather at the grip, a thong through the butt.
    //    Its idea: nothing on it is sharp, and it does not matter.
    case 'w_cudgel': {
      const m = new Mesh(), WD = 'cudgel_wood', FE = 'hiltiron';
      const prof = [[0, -0.094], [0.008, -0.094], [0.0165, -0.088], [0.0195, -0.078], [0.0185, -0.07], [0.0142, -0.063], [0.0138, -0.04], [0.0146, 0.03], [0.0142, 0.074], [0.0162, 0.084], [0.0148, 0.092], [0.0172, 0.1], [0.0152, 0.108], [0.0176, 0.116], [0.016, 0.124],
        [0.0185, 0.3], [0.0238, 0.44], [0.031, 0.545], [0.0385, 0.635], [0.0432, 0.705], [0.0436, 0.748], [0.038, 0.777], [0.025, 0.794], [0, 0.8]];
      const Rf = lin1(prof.slice(1, -1).map(([r, y]) => [y, r])), R = (y) => Rf(y)[0];
      { const c = new Mesh().lathe(WD, prof, { seg: 20, uv: BOX, crease: 30 }); m.add(uvMap(c, roundUV(0.03))); }
      gripOf(m, -0.06, 0.076, { r: 0.0156, turns: 13, amp: 0.0013, mat: 'grip_brown', ferrule: FE, oval: 1 });
      // three bands shrunk on to the head, a row of studs between the upper two, a cord lashing between the lower
      for (const [y0, y1] of [[0.545, 0.563], [0.648, 0.666], [0.738, 0.754]]) turned(m, FE, [[R(y0) + 0.0003, y0 - 0.001], [R(y0) + 0.003, y0 + 0.0015], [R(y1) + 0.003, y1 - 0.0015], [R(y1) + 0.0003, y1 + 0.001]], { seg: 20, crease: 30 });
      for (const [y, off] of [[0.688, 0], [0.718, 0.5]]) for (let k = 0; k < 8; k++) { const a = (k + off) / 8 * TAU, r = R(y) - 0.0006; rivet(m, FE, [Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a), 0.06, Math.sin(a)], 0.0068, { h: 0.0105, seg: 4 }); }
      { const p = []; for (let i = 0; i <= 12; i++) { const y = mix(0.585, 0.632, i / 12); p.push([R(y) + 0.0006 + (i % 2 ? 0.0021 : 0.0003), y]); } turned(m, 'grip_rope', p, { seg: 16, crease: 60 }); rivet(m, 'grip_rope', [R(0.61) + 0.002, 0.61, 0], [1, 0, 0], 0.0048, { h: 0.0055, seg: 6 }); }
      rivet(m, FE, [0, 0.797, 0], [0, 1, 0], 0.011, { h: 0.007, seg: 8 });                                                                                                   // the nail that holds the top band's strap
      // the thong: a loop of hide through the butt, hanging
      { const pts = [[0.0, -0.079, 0.0195], [0.004, -0.1, 0.024], [0.012, -0.135, 0.018], [0.014, -0.16, 0.0], [0.008, -0.135, -0.018], [0.002, -0.1, -0.024], [0, -0.079, -0.0195]]; bentTube(m, 'gauntleather', 6, pts, () => [0.0042, 0.0014, 3], [0, -1, 0], { crease: 40 }); }
      return { mesh: m, info: { length: 0.8, guard: 0.084, pommel: 0.094, bladeLen: 0.716 }, wear: HAND_WEAR };
    }
    // ── the court sword: a blade no broader than two fingers, its fuller set with small stones — garnet, sapphire, citrine,
    //    by turns; a gilt hilt of swept bars: a bow over the knuckles, two rings before the cross. Its idea: what it cost.
    case 'w_court': {
      const L = 0.9, w = taper([[0, 0.0128], [0.05, 0.0122], [0.6, 0.0088], [0.9, 0.005], [0.97, 0.0026], [1, 0.0004]]), th = taper([[0, 0.0052], [0.6, 0.004], [0.93, 0.0022], [1, 0.0006]]);
      const fl = (s) => smooth(0, 0.03, s) * smooth(0.5, 0.4, s), gy = 0.068, gh = 0.014, lo = 0.058, by = gy + gh;
      const sec = (s) => { const W = w(s), t = th(s), sharp = smooth(0.02, 0.07, s); return { w: W, t, bw: W * mix(0.9, 0.56, sharp), ew: mix(0.0005, 0.0018, sharp) * Math.min(1, W / 0.008), te: mix(t * 0.8, Math.min(t * 0.45, 0.0016), sharp), fw: W * 0.36, fd: t * 0.4 * fl(s) }; };
      const q = sword({
        gy, gh, lo, blade: { L, mat: 'blade_bright', ring: (s, y) => ringFlat(sec(s), y), ss: [0, 0.02, 0.045, 0.07, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.86, 0.9, 0.935, 0.96, 0.98, 0.992, 1] },
        skins: [{ mat: 'hiltgold', strip: fullerStrip(sec, fl) }],
        guard: (m, y) => {
          const AU = 'hiltgold', yc = y + 0.007, bar = (pts, r = 0.0034, zEnd = [0, 0, 1], n = 0) => bentTube(m, AU, 6, n ? curve(pts, n) : pts, (t) => [r * (1 - 0.25 * Math.abs(2 * t - 1) ** 3), r * (1 - 0.25 * Math.abs(2 * t - 1) ** 3), 2.2], zEnd, { crease: 44 });
          ecusson(m, AU, y - 0.003, y + 0.016, 0.0118, 0.0092, 0.003);
          // the back quillon, short and curled toward the hand; the front one runs out, turns down and becomes the bow over the knuckles
          bar([[-0.008, yc, 0], [-0.03, yc, 0], [-0.046, yc - 0.003, 0], [-0.054, yc - 0.012, 0], [-0.051, yc - 0.021, 0], [-0.044, yc - 0.022, 0]], 0.0034, [0, 0, 1], 12);
          rivet(m, AU, [-0.0425, yc - 0.0215, 0], [0.5, -0.6, 0], 0.0048, { h: 0.006, seg: 8 });
          bar([[0.008, yc, 0], [0.04, yc, 0], [0.062, yc - 0.003, 0], [0.0755, yc - 0.014, 0], [0.0795, yc - 0.04, 0], [0.078, -0.012, 0], [0.071, -0.05, 0], [0.056, -0.079, 0], [0.034, -0.092, 0], [0.0165, -0.0885, 0]], 0.0036, [0, 0, 1], 26);
          // two rings before the cross, one above the other, joined by a pair of posts: what stops a point from sliding down on to the fingers
          for (const [yy, rx, rz] of [[yc + 0.004, 0.034, 0.0305], [yc + 0.024, 0.024, 0.0215]]) { const pts = [], nn = []; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; pts.push([Math.cos(a) * rx, yy, Math.sin(a) * rz]); nn.push([Math.cos(a), 0, Math.sin(a)]); } bead(m, AU, pts, nn, 0.0026, { seg: 6, loop: true }); }
          for (const sd of [-1, 1]) for (const sx of [-1, 1]) bar([[sx * 0.024, yc + 0.004, sd * 0.0215], [sx * 0.022, yc + 0.014, sd * 0.02], [sx * 0.017, yc + 0.024, sd * 0.0152]], 0.0022, [0, 0, sd]);
          for (const sd of [-1, 1]) rivet(m, 'gem_garnet', [0, y + 0.0065, sd * 0.0092], [0, 0, sd], 0.0048, { h: 0.0042, seg: 10 });
        },
        grip: { r: 0.0116, mat: 'gripwire_gold', amp: 0.0008, turns: 32, oval: 0.88, ferrule: 'hiltgold' },
        pommel: (m, yt) => { turned(m, 'hiltgold', [[0, yt - 0.04], [0.0042, yt - 0.04], [0.006, yt - 0.036], [0.0105, yt - 0.033], [0.0168, yt - 0.024], [0.0178, yt - 0.016], [0.0152, yt - 0.007], [0.0112, yt - 0.002], [0.0118, yt], [0, yt]], { seg: 12, crease: 26 }); peen(m, 'hiltgold', yt - 0.04, 0.8); return 0.048; },
      });
      // the stones: small cabochons seated in the fuller, both flats
      { const stones = ['gem_garnet', 'gem_blue', 'gem_yellow']; for (let k = 0; k < 7; k++) { const s = 0.06 + k * 0.05, c = sec(s), z = c.t - c.fd * 0.85; for (const sd of [-1, 1]) rivet(q.mesh, stones[k % 3], [0, by + s * L, sd * z], [0, 0, sd], 0.0033 * (1 - 0.035 * k), { h: 0.003, seg: 6 }); } }
      return q;
    }
    // ── the dirk: a blade a forearm long and two fingers wide, stiff, ridged, quick; a short cross with one ring to guard
    //    the thumb; an acorn for a pommel. Its idea: it is back before it is seen to have gone.
    case 'w_dirk': {
      const L = 0.46, w = taper([[0, 0.0168], [0.06, 0.0162], [0.7, 0.0108], [0.92, 0.0054], [1, 0.0004]]), th = taper([[0, 0.0052], [0.7, 0.0038], [1, 0.0007]]);
      const sec = (s) => { const W = w(s), sharp = smooth(0.06, 0.13, s); return { w: W, t: th(s), ew: mix(0.0005, 0.002, sharp) * Math.min(1, W / 0.009), te: th(s) * mix(0.7, 0.22, sharp), hollow: 0.14 * sharp }; };
      return sword({
        gy: 0.064, gh: 0.014, lo: 0.056, blade: { L, mat: 'blade_bright', ring: (s, y) => ringRidge(sec(s), y), ss: [0, 0.03, 0.06, 0.09, 0.13, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.78, 0.85, 0.9, 0.94, 0.97, 0.988, 1] },
        guard: (m, y) => {
          barX(m, 'hiltiron', mirrorSt([[0.0495, 0.0028, 0.0028, -0.004], [0.047, 0.0062, 0.0058, -0.0032], [0.041, 0.0064, 0.006, -0.002], [0.034, 0.0046, 0.0044, -0.0008], [0.016, 0.0058, 0.0054], [0, 0.007, 0.0066]]), y + 0.0066);
          ecusson(m, 'hiltiron', y - 0.003, y + 0.016, 0.0128, 0.0094, 0.003);
          loopRing(m, 'hiltiron', [0, y + 0.0066, 0.0225], [1, 0, 0], [0, 0, 1], 0.0165, 0.0027, { n: 16, seg: 6 });
        },
        grip: { r: 0.0118, risers: [0.5], mat: 'grip_black', turns: 26, amp: 0.0007, ferrule: 'gripwire' },
        pommel: (m, yt) => { turned(m, 'hiltiron', [[0, yt - 0.038], [0.0036, yt - 0.038], [0.0058, yt - 0.034], [0.0122, yt - 0.027], [0.0162, yt - 0.017], [0.0146, yt - 0.0085], [0.0158, yt - 0.006], [0.0152, yt - 0.002], [0.0116, yt], [0, yt]], { seg: 10, crease: 24 }); return 0.038; },
      });
    }
    // ── the sabre: a single edge on the outside of a long curve, the back thick, the point widened and ground on both
    //    sides; a stirrup hilt of bright steel — bow, backstrap, a cap like a bird's head — and wire over hide.
    //    Its idea: the draw-cut, and being elsewhere after it.
    case 'w_sabre': {
      const L = 0.84, wp = taper([[0, 0.0205], [0.6, 0.02], [0.8, 0.0228], [0.9, 0.0192], [0.96, 0.0118], [1, 0.0012]]), wn = taper([[0, 0.011], [0.72, 0.0102], [0.86, 0.0082], [0.95, 0.0036], [1, -0.0006]]);
      const th = taper([[0, 0.0054], [0.7, 0.0042], [0.92, 0.0026], [1, 0.0006]]), fl = (s) => smooth(0.03, 0.08, s) * smooth(0.72, 0.6, s), bend = (s) => -0.088 * s * s + 0.004;
      const sec = (s) => ({ wp: wp(s), wn: wn(s), t: th(s), fd: th(s) * 0.4 * fl(s), cx: bend(s), ew: 0.0024 * Math.min(1, wp(s) / 0.012) });
      const gy = 0.068, gh = 0.014, lo = 0.062;
      return sword({
        gy, gh, lo, blade: { L, mat: 'blade_bright', ring: (s, y) => ringBack(sec(s), y), ss: [0, 0.03, 0.06, 0.1, 0.16, 0.24, 0.32, 0.4, 0.48, 0.56, 0.64, 0.72, 0.8, 0.85, 0.9, 0.93, 0.96, 0.98, 0.992, 1] },
        guard: (m, y) => {
          const ST = 'hiltsilver', yc = y + 0.0062, flatBar = (pts, a, b, zEnd = [0, 0, 1], n = 0) => bentTube(m, ST, 8, n ? curve(pts, n) : pts, () => [a, b, 3], zEnd, { crease: 40 });
          ecusson(m, ST, y - 0.003, y + 0.0155, 0.016, 0.0102, 0.0032);
          // langets: a tongue lying on each flat of the blade
          for (const sd of [-1, 1]) m.extrude(ST, [[-0.0055, 0], [0.0055, 0], [0.0055, 0.024], [0, 0.034], [-0.0055, 0.024]].map((q) => [q[0] + 0.002, q[1] + y + 0.012]), [], sd > 0 ? 0.0052 : -0.0065, sd > 0 ? 0.0065 : -0.0052, { crease: 20 });
          // the back quillon ends in a drop turned toward the blade; the front one becomes the bow
          flatBar([[-0.006, yc, 0], [-0.03, yc, 0], [-0.041, yc + 0.003, 0], [-0.047, yc + 0.011, 0]], 0.0058, 0.0036, [0, 0, 1], 8);
          rivet(m, ST, [-0.0475, yc + 0.0125, 0], [-0.4, 0.9, 0], 0.0062, { h: 0.007, seg: 8 });
          flatBar([[0.006, yc, 0], [0.045, yc, 0], [0.064, yc - 0.004, 0], [0.074, yc - 0.018, 0], [0.076, -0.004, 0], [0.071, -0.046, 0], [0.057, -0.08, 0], [0.036, -0.0965, 0], [0.018, -0.0965, 0]], 0.0034, 0.0064, [0, 0, 1], 26);
          // the backstrap: a strip of steel down the back of the grip, into the cap
          flatBar([[-0.0128, y - 0.002, 0], [-0.0142, 0.02, 0], [-0.0142, -0.03, 0], [-0.0128, -lo - 0.004, 0]], 0.0018, 0.0068, [0, 0, 1]);
        },
        grip: { r: 0.0124, mat: 'grip_black', amp: 0.0009, turns: 22, oval: 0.84, ferrule: 'hiltsilver' },
        pommel: (m, yt) => {   // the cap: a bird's head, its beak toward the edge
          const g = new Mesh().lathe('hiltsilver', [[0, -0.038], [0.0072, -0.0375], [0.0142, -0.031], [0.0176, -0.019], [0.0166, -0.007], [0.0138, 0], [0, 0]], { seg: 12, uv: BOX, crease: 26 });
          g.deform((p) => [p[0] + (p[1] < -0.004 ? (-p[1] - 0.004) * 0.36 : 0), p[1], p[2] * 0.82]); m.add(g, T(0, yt, 0));
          rivet(m, 'hiltsilver', [0.0125, yt - 0.0385, 0], [0.35, -1, 0], 0.0038, { h: 0.0034, seg: 6 }); return 0.042;
        },
      });
    }
    // ── the broken sword: a fine blade snapped a hand and a half above its cross — the break slants, the steel there torn
    //    in grains, a crack running back from it; the hilt is whole: gilt cross, gold wire, a wheel set with a garnet.
    //    Its idea: what is left.
    case 'w_broken': {
      const L = 0.4, FULL = 0.86, w = taper([[0, 0.0292], [0.04, 0.0286], [0.5, 0.0262], [0.76, 0.0224]]), th = taper([[0, 0.0052], [0.6, 0.0042]]), sOf = (s) => s * L / FULL;
      const fl = (s) => smooth(0, 0.03, sOf(s));
      const sec = (s) => { const u = sOf(s), W = w(u), t = th(u), sharp = smooth(0.02, 0.07, u); return { w: W, t, bw: W * mix(0.9, 0.7, sharp), ew: mix(0.0006, 0.0022, sharp), te: mix(t * 0.8, Math.min(t * 0.5, 0.0019), sharp), fw: W * 0.24, fd: t * 0.42 * fl(s) }; };
      // the break: it climbs from the back edge to the front, in three torn steps
      const J = lin1([[-0.03, -0.018], [-0.019, -0.006], [-0.015, -0.021], [-0.004, -0.004], [0.002, 0.012], [0.009, 0.004], [0.017, 0.026], [0.024, 0.019], [0.03, 0.034]]);
      const ring = (s, y) => { const pts = ringFlat(sec(s), y), k = smooth(0.8, 1, s); return k > 0 ? pts.map(([x, yy, z]) => [x, yy + k * (J(x)[0] + 0.004 * Math.sign(z) * Math.abs(z) / 0.004), z]) : pts; };
      const gy = 0.07, gh = 0.018, lo = 0.06, by = gy + gh;
      const q = sword({
        gy, gh, lo, blade: { L, mat: 'blade_bright', ring, ss: [0, 0.03, 0.07, 0.12, 0.2, 0.32, 0.45, 0.58, 0.7, 0.8, 0.88, 0.95, 1] }, skins: [{ mat: 'blade_fuller', strip: (s) => (s > 0.78 ? null : fullerStrip(sec, fl)(s)) }],
        guard: (m, y) => {   // a straight cross of lozenge section, its arms spreading to fishtails
          const up = [[0, 0.0082], [0.03, 0.0074], [0.085, 0.0078], [0.104, 0.0118], [0.113, 0.0168], [0.1165, 0.0128], [0.1185, 0.001]], tz = (x) => mix(0.0064, 0.0036, smooth(0.02, 0.11, x));
          barX(m, 'hiltgold', mirrorSt(up.slice().reverse().map(([x, h]) => [x, h, tz(x)])), y + 0.009, { sides: 4, crease: 14 });
          ecusson(m, 'hiltgold', y - 0.004, y + 0.005, 0.0185, 0.0112, 0.003);
          for (const sd of [-1, 1]) rivet(m, 'gem_garnet', [0, y + 0.009, sd * 0.0066], [0, 0, sd], 0.0052, { h: 0.0046, seg: 10 });
        },
        grip: { r: 0.0122, mat: 'gripwire_gold', amp: 0.0008, turns: 42, oval: 0.86, ferrule: 'hiltgold' },
        pommel: (m, yt) => { turned(m, 'hiltgold', [[0.0104, yt - 0.007], [0.0128, yt - 0.0045], [0.0128, yt - 0.001], [0.0114, yt + 0.001]], { seg: 14, flat: 0.86 }); wheelPommel(m, 'hiltgold', yt - 0.006 - 0.024, 0.024, 0.0105, { boss: 'gem_garnet' }); return 0.006 + 0.048 + 0.0105; },
      });
      // a crack running back down the flat from the lowest step of the break
      for (const sd of [1, -1]) mark(q.mesh, 'blade_fuller', [[-0.0152, by + L - 0.021], [-0.0135, by + L - 0.05], [-0.0158, by + L - 0.078], [-0.0142, by + L - 0.102]], 0.0007, th(sOf(0.9)) + 0.00025, sd);
      return { ...q, info: { ...q.info, length: +(by + L + 0.02).toFixed(4) } };
    }
    // ── the wedge: a blade a hand and a half broad at the cross, running straight to its point like a wedge cut from a
    //    wheel, and pierced through with round holes, large and small, to take the weight out of it. A cross that droops
    //    toward the point, a grip of pale horn. Its idea: a thing made for one cut, by someone who weighed it first.
    case 'w_wedge': {
      const m = new Mesh(), gy = 0.066, gh = 0.02, by = gy + gh, L = 0.72, B = 0.078, bw = 0.0118, t = 0.0048, PL = 'wedge_plate', lo = 0.06;
      const hw = (s) => B * Math.max(0, 1 - s) ** 0.94, sA = 1 - (bw / B) ** (1 / 0.94);                              // sA: where the two grinds meet on the middle line
      const N = 26, S1 = Array.from({ length: N + 1 }, (_, i) => sA * i / N), S2 = [0.25, 0.5, 0.75, 1].map((k) => sA + (1 - sA) * k);
      const y = (s) => by - 0.004 + s * (L + 0.004);
      for (const sx of [1, -1]) {
        const inner = [...S1.map((s) => [sx * (hw(s) - bw), y(s)]), ...S2.map((s) => [0, y(s)])], outer = [...S1, ...S2].map((s) => [sx * hw(s), y(s)]);
        bevel(m, PL, inner, outer, [...S1.map(() => t), ...S2.map((s) => t * Math.max(0, (1 - s) / (1 - sA)) ** 0.8)]);
      }
      const holes = [[-0.022, 0.07, 0.019], [0.028, 0.1, 0.013], [0.0, 0.17, 0.0085], [-0.03, 0.2, 0.011], [0.018, 0.235, 0.016], [-0.008, 0.31, 0.013], [0.008, 0.39, 0.009], [-0.004, 0.46, 0.0065]].map(([hx, hy, r]) => circle(hx, by + hy, r, r > 0.012 ? 20 : 14));
      m.extrude(PL, [...S1.map((s) => [hw(s) - bw, y(s)]), ...S1.slice(0, -1).reverse().map((s) => [-(hw(s) - bw), y(s)])], holes, -t, t, { crease: 34 });
      // the cross: a heavy bar drooping toward the point; langets of latten; the grip between two discs; a cap like a new moon
      barX(m, 'hiltiron', mirrorSt([[0.094, 0.0042, 0.0046, 0.03], [0.0915, 0.0086, 0.0084, 0.026], [0.08, 0.0092, 0.0088, 0.017], [0.055, 0.0086, 0.0086, 0.0065], [0.028, 0.0096, 0.0094, 0.0012], [0, 0.0106, 0.0102]]), gy + 0.0104);
      ecusson(m, 'hiltiron', gy - 0.004, by + 0.004, 0.03, 0.0122, 0.004);
      for (const sd of [-1, 1]) for (const x of [-0.014, 0.014]) rivet(m, 'gauntbrass', [x, gy + 0.0104, sd * 0.0122], [0, 0, sd], 0.0038, { seg: 6 });
      gripOf(m, -lo, gy + 0.003, { r: 0.0132, risers: [0.5], mat: 'grip_pale', turns: 18, amp: 0.0004, oval: 0.8, ferrule: 'gauntbrass' });
      for (const sd of [-1, 1]) for (const yy of [-0.028, 0.004, 0.036]) rivet(m, 'gauntbrass', [0, yy, sd * 0.0113], [0, 0, sd], 0.0046, { h: 0.0022, seg: 10 });
      { const g = new Mesh().lathe('hiltiron', [[0, -0.03], [0.012, -0.03], [0.0225, -0.0235], [0.0265, -0.012], [0.0215, -0.003], [0.0142, 0], [0, 0]], { seg: 14, uv: BOX, crease: 26 }); g.deform((p) => [p[0], p[1], p[2] * 0.62]); m.add(g, T(0, -lo, 0)); peen(m, 'gauntbrass', -lo - 0.03, 0.9); }
      return { mesh: m, info: { length: +(by + L).toFixed(4), guard: gy, pommel: +(lo + 0.0395).toFixed(4), bladeLen: L }, wear: HAND_WEAR };
    }
    // ── the dragon-slayer: the sword of a hundred promises — a blade gilt from cross to point, barbed at its shoulders
    //    and swelling toward its end, stones down its fuller; the guard a pair of spread wings with a great stone between
    //    them; an orb in four claws for a pommel. Too much of everything, and all of it well made. Its idea: to be looked at.
    case 'w_slayer': {
      const L = 1.06, w = taper([[0, 0.034], [0.035, 0.0345], [0.052, 0.058], [0.07, 0.036], [0.1, 0.0352], [0.16, 0.0325], [0.5, 0.0372], [0.7, 0.048], [0.8, 0.0535], [0.875, 0.0468], [0.94, 0.0292], [0.98, 0.0128], [1, 0.0008]]);
      const th = taper([[0, 0.0062], [0.6, 0.0052], [0.9, 0.0032], [1, 0.0007]]), fl = (s) => smooth(0.08, 0.12, s) * smooth(0.7, 0.6, s);
      const sec = (s) => { const W = w(s), t = th(s), sharp = smooth(0.075, 0.11, s), barb = smooth(0.035, 0.052, s) * smooth(0.07, 0.052, s);
        return { w: W, t: t * (1 - 0.3 * barb), bw: W * mix(0.92, 0.66, sharp) * (1 - 0.2 * barb), ew: mix(0.0006, 0.003, sharp) * Math.min(1, W / 0.012), te: mix(t * 0.8, Math.min(t * 0.5, 0.0021), sharp), fw: W * 0.2, fd: t * 0.46 * fl(s) }; };
      const gy = 0.072, gh = 0.022, lo = 0.07, by = gy + gh, AU = 'hiltgold';
      const q = sword({
        gy, gh, lo, blade: { L, mat: 'slayer_gilt', ring: (s, y) => ringFlat(sec(s), y), ss: [0, 0.035, 0.044, 0.052, 0.06, 0.07, 0.1, 0.16, 0.26, 0.38, 0.5, 0.6, 0.7, 0.76, 0.8, 0.84, 0.875, 0.91, 0.94, 0.962, 0.98, 0.992, 1] },
        skins: [{ mat: 'hiltblack', strip: fullerStrip(sec, fl) }],
        guard: (m, y) => {
          ecusson(m, AU, y - 0.004, y + gh + 0.004, 0.024, 0.0135, 0.004);
          // the wings: an arm arching out from the cross and three ranks of feathers hanging from it — short coverts over the
          // secondaries, the primaries fanned from the wrist. Every feather is a leaf with its own ridge; none hangs below the cross.
          for (const sx of [-1, 1]) {
            const A = (x, yy) => [sx * x, y + yy, 0], ang = (deg) => (sx > 0 ? deg * D : PI - deg * D), roll = sx * 0.2;
            bentTube(m, AU, 6, curve([[0.012, 0.018], [0.036, 0.034], [0.062, 0.047], [0.086, 0.0525], [0.1, 0.049]].map(([a, b]) => A(a, b)), 8), (t) => { const r = mix(0.0058, 0.0036, t); return [r, r, 2.2]; }, [0, 0, 1], { crease: 40 });
            rivet(m, AU, A(0.1025, 0.0472), [sx * 0.8, -0.6, 0], 0.0046, { h: 0.0052, seg: 6 });                                                                             // the wrist's knob
            for (const [x, yy, a, L2] of [[0.03, 0.028, -80, 0.026], [0.047, 0.038, -72, 0.031], [0.064, 0.0455, -63, 0.037], [0.08, 0.05, -54, 0.043]]) feather(m, AU, A(x, yy), ang(a), L2, 0.0105, { roll });
            for (const [a, L2] of [[-42, 0.05], [-26, 0.055], [-9, 0.056], [9, 0.052]]) feather(m, AU, A(0.09, 0.05), ang(a), L2, 0.0086, { roll, prof: [[0, 0.35], [0.42, 1], [0.86, 0.78], [1, 0.07]] });
            for (const [x, yy, a] of [[0.024, 0.024, -80], [0.04, 0.034, -74], [0.056, 0.042, -66], [0.072, 0.048, -57], [0.087, 0.051, -44]]) feather(m, AU, A(x, yy), ang(a), 0.0165, 0.0078, { roll, t: 0.0042 });
            for (const sd of [-1, 1]) rivet(m, 'gem_blue', [sx * 0.031, y + 0.0312, sd * 0.0052], [0, 0.2, sd], 0.0034, { h: 0.003, seg: 6 });                                // a small stone on each shoulder
          }
          // the great stone, in a collar of gold with four claws
          for (const sd of [-1, 1]) { const c = [0, y + 0.011, sd * 0.0135];
            m.add(new Mesh().lathe(AU, [[0.0155, -0.001], [0.0185, 0.0015], [0.0176, 0.0052], [0.0152, 0.0062], [0.014, 0.002]], { seg: 14, uv: BOX, crease: 30 }), X(T(...c), RX(sd * PI / 2)));
            m.add(new Mesh().lathe('gem_garnet', [[0, 0.0005], [0.0152, 0.0005], [0.0148, 0.0048], [0.0118, 0.0098], [0.0066, 0.0132], [0, 0.0142]], { seg: 12, uv: BOX, crease: 50 }), X(T(...c), RX(sd * PI / 2)));
            for (let k = 0; k < 4; k++) { const a = (k + 0.5) / 4 * TAU, cx = Math.cos(a), sy = Math.sin(a); bentTube(m, AU, 5, [[cx * 0.0172, c[1] + sy * 0.0172, c[2] + sd * 0.002], [cx * 0.0168, c[1] + sy * 0.0168, c[2] + sd * 0.0078], [cx * 0.0118, c[1] + sy * 0.0118, c[2] + sd * 0.0122]], (tt) => [0.0019 * (1 - 0.5 * tt), 0.0019 * (1 - 0.5 * tt), 2], [cx, sy, 0], { crease: 50 }); } }
        },
        grip: { r: 0.013, mat: 'gripwire_gold', amp: 0.001, turns: 25, oval: 0.88, risers: [0.5], ferrule: AU },
        pommel: (m, yt) => {   // an orb of red glass held in four claws on a gilt stem
          turned(m, AU, [[0.005, yt - 0.0145], [0.0128, yt - 0.0125], [0.0156, yt - 0.009], [0.0128, yt - 0.004], [0.012, yt + 0.001]], { seg: 12, crease: 30 });
          const cy = yt - 0.031, R = 0.0205; m.add(new Mesh().lathe('gem_garnet', Array.from({ length: 9 }, (_, i) => { const a = -PI / 2 + PI * i / 8; return [Math.cos(a) * R, Math.sin(a) * R]; }), { seg: 12, uv: BOX, crease: 60 }), T(0, cy, 0));
          for (let k = 0; k < 4; k++) { const a = (k + 0.5) / 4 * TAU, c = Math.cos(a), s = Math.sin(a), pts = []; for (let i = 0; i <= 4; i++) { const b = mix(1.25, -0.5, i / 4), rr = R + 0.0018; pts.push([c * Math.cos(b) * rr, cy + Math.sin(b) * rr, s * Math.cos(b) * rr]); } bentTube(m, AU, 5, pts, (tt) => [0.0036 * (1 - 0.7 * tt), 0.002 * (1 - 0.5 * tt), 2], [c, 0, s], { crease: 50 }); }
          return 0.0125 + 0.019 + R;
        },
      });
      // stones down the fuller, and a line of gold wire inside each edge
      { const stones = ['gem_garnet', 'gem_blue', 'gem_garnet', 'gem_yellow', 'gem_garnet']; stones.forEach((g, k) => { const s = 0.16 + k * 0.095, c = sec(s), z = c.t - c.fd * 0.8; for (const sd of [-1, 1]) rivet(q.mesh, g, [0, by + s * L, sd * z], [0, 0, sd], 0.0046, { h: 0.0038, seg: 6 }); }); }
      return q;
    }
    default: throw new Error('no such weapon ' + id);
  }
}

/* ───────────────────────────── shields ───────────────────────────── */

export function shield2(id) {
  const m = new Mesh();
  switch (id) {
    // ── the cart wheel: a wheel off a hand-cart, carried as a shield because it was there. Twelve spokes of ash let into
    //    a nave of elm, six felloes (one newer than the rest), an iron tyre nailed on; one spoke has split and been bound
    //    with cord. Behind: an iron bar across the back of the nave for the fist, a rope to sling it by.
    //    Its idea: it was never meant for this, and it holds.
    case 's_cartwheel': {
      const R = 0.314, r0 = 0.262, r1 = 0.3055, zh = 0.019, WD = 'wheel_ash';
      const spokeZ = (r) => 0.014 * clamp((r0 - r) / (r0 - 0.05)), spokeB = (r) => mix(0.0185, 0.0115, smooth(0.05, 0.2, r));   // the wheel is dished: the spokes lean toward the face at the nave
      // the felloes: six bent lengths, two spokes to each, butted end to end
      const sec = [[r0, -zh + 0.006], [r0 + 0.006, -zh], [r1, -zh], [r1, zh], [r0 + 0.006, zh], [r0, zh - 0.006]];
      for (let k = 0; k < 6; k++) {
        const am = (45 + 60 * k) * D, g = new Mesh(), rings = [];
        for (let i = 0; i <= 8; i++) { const a = am + (i / 8 - 0.5) * 59.6 * D, c = Math.cos(a), sn = Math.sin(a); rings.push(sec.map(([r, z]) => [c * r, sn * r, z])); }
        g.loft(WD, rings, { uv: BOX, capStart: true, capEnd: true, crease: 34 });
        uvMap(g, (q) => { let a = Math.atan2(q[1], q[0]) - am; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return [Math.hypot(q[0], q[1]) + q[2] + k * 0.13, a * 0.285]; });
        m.add(tintAll(g, [126, 110, 142, 118, 188, 104][k]));
      }
      // (the joints are not daylight: a tongue of dark wood shows in each)
      { const s2 = [[r0 + 0.0014, -zh + 0.0074], [r0 + 0.0068, -zh + 0.0014], [r1 - 0.0014, -zh + 0.0014], [r1 - 0.0014, zh - 0.0014], [r0 + 0.0068, zh - 0.0014], [r0 + 0.0014, zh - 0.0074]];
        for (let k = 0; k < 6; k++) m.loft('waster_cut', [-0.5, 0.5].map((dd) => { const a = (15 + 60 * k + dd) * D, c = Math.cos(a), sn = Math.sin(a); return s2.map(([r, z]) => [c * r, sn * r, z]); }), { uv: BOX, crease: 34 }); }
      // the tyre: a hoop of iron shrunk on, a nail through it to either side of every joint
      m.add(new Mesh().lathe('hiltiron', [[r1 - 0.0005, -zh + 0.002], [r1 - 0.0005, -zh - 0.0018], [R - 0.0012, -zh - 0.0018], [R, -zh + 0.0006], [R, zh - 0.0006], [R - 0.0012, zh + 0.0018], [r1 - 0.0005, zh + 0.0018], [r1 - 0.0005, zh - 0.002]], { seg: 48, uv: BOX, crease: 30 }), RX(PI / 2));
      for (let k = 0; k < 6; k++) for (const dd of [-6, 6]) { const a = (15 + 60 * k + dd) * D, c = Math.cos(a), sn = Math.sin(a); rivet(m, 'gripwire', [c * (R - 0.0004), sn * (R - 0.0004), 0], [c, sn, 0], 0.0062, { h: 0.0046, seg: 5 }); }
      // the nave: turned from a block of elm, black with grease; an iron hoop at either end, the axle's hole bushed with iron
      { const zB = -0.026, zF = 0.092, nv = new Mesh(), fe = new Mesh();
        nv.lathe('cudgel_wood', [[0, zB], [0.038, zB], [0.0425, zB + 0.004], [0.044, -0.008], [0.054, 0.002], [0.059, 0.016], [0.0585, 0.03], [0.05, 0.05], [0.0415, 0.064], [0.0395, 0.086], [0.0355, zF], [0.0245, zF], [0.0235, zF - 0.014], [0, zF - 0.014]], { seg: 20, uv: BOX, crease: 30 });
        uvMap(nv, roundUV(0.05));
        for (const [za, zb2, rr] of [[zB + 0.003, zB + 0.016, 0.0432], [0.068, 0.084, 0.0405]]) fe.lathe('hiltiron', [[rr - 0.004, za], [rr + 0.003, za + 0.0012], [rr + 0.003, zb2 - 0.0012], [rr - 0.004, zb2]], { seg: 20, uv: BOX, crease: 30 });
        fe.lathe('hiltiron', [[0.0275, zF - 0.0005], [0.0275, zF + 0.0018], [0.0222, zF + 0.0018], [0.0222, zF - 0.007]], { seg: 20, uv: BOX, crease: 30 });
        fe.lathe('hiltblack', [[0.0232, zF - 0.0135], [0, zF - 0.0135]], { seg: 20, uv: BOX });
        m.add(nv, RX(PI / 2)); m.add(fe, RX(PI / 2)); }
      // twelve spokes: square where they enter the nave, shaved oval toward the felloe
      const rs = [0.046, 0.072, 0.11, 0.18, 0.245, r0 + 0.004];
      for (let k = 0; k < 12; k++) {
        const g = new Mesh();
        bentTube(g, WD, 8, rs.map((r) => [r, 0, spokeZ(r)]), (t) => { const r = mix(rs[0], rs[5], t); return [mix(0.0112, 0.0092, smooth(0.05, 0.2, r)), spokeB(r), mix(4, 2.2, smooth(0.06, 0.16, r))]; }, [0, 0, 1], { crease: 34 });
        m.add(tintAll(uvMap(g, (q) => [q[1] + q[2] + k * 0.07, q[0]]), 110 + ((k * 37) % 34)), RZ(k * 30 * D));
      }
      // the split spoke (upper left, seen from the front): the crack, and the cord that has held it since
      { const g = new Mesh(), rr = []; for (let i = 0; i <= 10; i++) rr.push(0.134 + 0.0046 * i);
        bentTube(g, 'grip_rope', 8, rr.map((r) => [r, 0, spokeZ(r)]), (t) => { const i = Math.round(t * 10), up = i % 2 ? 0.0031 : 0.0015; return [0.0096 + up, spokeB(mix(rr[0], rr[10], t)) + up, 2.4]; }, [0, 0, 1], { crease: 60 });
        rivet(g, 'grip_rope', [0.158, 0.0118, spokeZ(0.158)], [0, 1, 0.3], 0.0056, { h: 0.006, seg: 6 });
        for (const sd of [1, -1]) { const pts = [[0.086, 0.001], [0.105, -0.0012], [0.122, 0.0014], [0.134, 0.0002]]; for (let i = 0; i < pts.length - 1; i++) { const zz = (r) => spokeZ(r) + sd * (spokeB(r) + 0.0002), a = pts[i], b = pts[i + 1], w = 0.0006;
          const q = [[a[0], a[1] - w, zz(a[0])], [b[0], b[1] - w, zz(b[0])], [b[0], b[1] + w, zz(b[0])], [a[0], a[1] + w, zz(a[0])]]; if (sd > 0) g.quad('waster_cut', q[0], q[1], q[2], q[3], { grid: false }); else g.quad('waster_cut', q[3], q[2], q[1], q[0], { grid: false }); } }
        m.add(g, RZ(150 * D)); }
      // the hand-grip: an iron bar across the back of the nave, its ends turned forward and driven into the two upright spokes; bound in leather where the fist closes
      const zg = -0.076;
      { const q = [[0, -0.058]]; for (let i = 0; i <= 28; i++) q.push([0.0118 * (0.94 + 0.1 * Math.sin(PI * i / 28)) + (i % 2 ? 0.0006 : 0), mix(-0.056, 0.056, i / 28)]); q.push([0, 0.058]); turned(m, 'gauntleather', q, { seg: 10, crease: 60, at: [0, 0, zg] }); }
      for (const sy of [-1, 1]) {
        const zz = spokeZ(0.09) - spokeB(0.09);
        bentTube(m, 'hiltiron', 6, [[0, sy * 0.09, zz + 0.004], [0, sy * 0.09, zg + 0.024], [0, sy * 0.0855, zg + 0.007], [0, sy * 0.071, zg], [0, sy * 0.05, zg]], () => [0.005, 0.005, 2.4], [0, 0, -1], { crease: 40 });
        m.box('hiltiron', [-0.0104, sy * 0.09 - 0.013, zz - 0.0026], [0.0104, sy * 0.09 + 0.013, zz + 0.002], { ch: 0.0012 });
        for (const dy of [-0.0085, 0.0085]) rivet(m, 'gripwire', [0, sy * 0.09 + dy, zz - 0.0026], [0, 0, -1], 0.0026, { seg: 5 });
      }
      // a length of rope tied from spoke to spoke, to sling it over the back
      { bentTube(m, 'grip_rope', 6, curve([[0.116, 0.2, -0.013], [0.07, 0.166, -0.023], [0, 0.151, -0.027], [-0.07, 0.166, -0.023], [-0.116, 0.2, -0.013]], 12), () => [0.0042, 0.0042, 2], [0, 0, -1], { crease: 60 });
        for (const sx of [-1, 1]) { const c = [sx * 0.116, 0.2009, spokeZ(0.232)], dr = norm([sx * 0.5, 0.866, 0]), pr = [-dr[1], dr[0], 0]; loopRing(m, 'grip_rope', c, pr, [0, 0, 1], 0.0142, 0.0038, { n: 10, seg: 5 }); rivet(m, 'grip_rope', [c[0], c[1], -0.0155], [0, 0, -1], 0.0072, { h: 0.008, seg: 6 }); } }
      return { mesh: m, info: { grip: [0, 0, +(zg + 0.04).toFixed(4)], strap: [0.2, 0, +(zg + 0.04).toFixed(4)], w: 2 * R, h: 2 * R }, wear: SHIELD_WEAR };
    }
    // ── the buckler: a plate of steel no broader than a forearm is long, its edge rolled, a boss at its heart drawn out
    //    to a point; the fist closes on a bar inside the boss. Nothing to hide behind: it has to be put where the blow is.
    //    Its idea: the hand that carries it.
    case 's_buckler': {
      const ST = 'gauntsteel', d = new Mesh(), zf = (r) => mix(0.0022, 0.015, clamp((0.1435 - r) / 0.0775) ** 0.85), zbk = (r) => zf(r) - 0.003;
      const groove = (r) => [[r + 0.0025, zf(r + 0.0025)], [r, zf(r) - 0.0011], [r - 0.0025, zf(r - 0.0025)]];
      d.lathe(ST, [[0, 0.0775], [0.012, 0.077], [0.024, 0.0675], [0.036, 0.0535], [0.0455, 0.037], [0.0505, 0.022], [0.054, 0.0135], [0.0575, 0.012], [0.066, zbk(0.066)], [0.1, zbk(0.1)], [0.1435, -0.0008],     // the back: the hollow of the boss, the plate
        [0.1478, -0.0034], [0.1522, -0.0012], [0.153, 0.0022], [0.1512, 0.0056], [0.1474, 0.0068], [0.1442, 0.0048], [0.143, 0.0024],                                                                                   // the edge, rolled forward over a wire
        [0.134, zf(0.134)], ...groove(0.1215), ...groove(0.0865), [0.0672, zf(0.0672)], [0.0668, zf(0.0668) + 0.0024], [0.057, 0.0195], [0.0525, 0.0245], [0.0495, 0.037], [0.0405, 0.0555], [0.0285, 0.0705], [0.016, 0.0815], [0.0092, 0.089], [0.0058, 0.102], [0.0028, 0.119], [0, 0.126]],
        { seg: 40, uv: BOX, crease: 30 });
      m.add(d, RX(PI / 2));
      for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU; rivet(m, 'gripwire', [Math.cos(a) * 0.062, Math.sin(a) * 0.062, 0.0182], [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 1], 0.0042, { h: 0.0036, seg: 6 }); }
      // the handle: an iron bar across the hollow, its ends riveted through the plate; bound in leather
      const zg = -0.004;
      { const q = [[0, -0.048]]; for (let i = 0; i <= 24; i++) q.push([0.0112 * (0.94 + 0.1 * Math.sin(PI * i / 24)) + (i % 2 ? 0.0006 : 0), mix(-0.046, 0.046, i / 24)]); q.push([0, 0.048]); turned(m, 'gauntleather', q, { seg: 10, crease: 60, at: [0, 0, zg] }); }
      for (const sy of [-1, 1]) {
        const zz = zbk(0.082);
        bentTube(m, 'hiltiron', 6, [[0, sy * 0.082, zz + 0.001], [0, sy * 0.082, zg + 0.005], [0, sy * 0.076, zg], [0, sy * 0.04, zg]], () => [0.0048, 0.0048, 2.4], [0, 0, -1], { crease: 40 });
        m.box('hiltiron', [-0.01, sy * 0.082 - 0.01, zz - 0.0022], [0.01, sy * 0.082 + 0.01, zz + 0.001], { ch: 0.0012 });
        rivet(m, 'gripwire', [0, sy * 0.082, zf(0.082) + 0.0004], [0, sy * 0.15, 1], 0.0052, { h: 0.0042, seg: 6 });
      }
      // a ring and a thong at the top of the back, to hang it at the belt
      { const y = 0.118, zz = zbk(y); m.box('hiltiron', [-0.007, y - 0.007, zz - 0.002], [0.007, y + 0.007, zz + 0.001], { ch: 0.001 }); loopRing(m, 'hiltiron', [0, y + 0.006, zz - 0.0105], [1, 0, 0], [0, 0.34, -0.94], 0.0098, 0.0019, { n: 12, seg: 5 });
        bentTube(m, 'gauntleather', 6, [[0.003, y + 0.012, zz - 0.019], [0.006, y + 0.03, zz - 0.022], [0.004, y + 0.047, zz - 0.014], [-0.004, y + 0.03, zz - 0.008], [-0.003, y + 0.014, zz - 0.016]], () => [0.0034, 0.0012, 3], [0, -1, 0], { crease: 40 }); }
      return { mesh: m, info: { grip: [0, 0, +(zg + 0.04).toFixed(4)], strap: [0.2, 0, +(zg + 0.04).toFixed(4)], w: 0.306, h: 0.306 }, wear: SHIELD_WEAR };
    }
    // ── the mirror: a round of steel hammered to a shallow dome and polished until it gives back whatever stands before
    //    it, in a gilt frame with a gadrooned edge; the ring it once hung by is still on its back, which is lined in red.
    //    Its idea: it agrees with whoever looks into it.
    case 's_mirror': {
      const R = 0.3, Rm = 0.268, zf = (r) => 0.042 * (1 - (r / R) ** 2), zbk = (r) => zf(r) - 0.004, d = new Mesh(), fr = new Mesh();
      d.lathe('mirror_steel', [Rm, 0.235, 0.195, 0.15, 0.105, 0.06, 0.025, 0].map((r) => [r, zf(r)]), { seg: 64, uv: BOX, crease: 60 });
      d.lathe('gauntsteel', [0, 0.06, 0.12, 0.18, 0.23, Rm].map((r) => [r, zbk(r)]), { seg: 48, uv: BOX, crease: 60 });
      // the frame: a hollow, a roll with a gadrooned edge, a fillet lying on the glass
      fr.lathe('hiltgold', [[0.2625, 0.0062], [0.2625, 0.0012], [0.291, -0.0012], [0.3, 0.0015], [0.3035, 0.007], [0.3005, 0.0125], [0.2925, 0.0162], [0.283, 0.0162], [0.2772, 0.0135], [0.2738, 0.0142], [0.2695, 0.0128], [0.2662, 0.0105], [0.2662, 0.0088]], { seg: 96, uv: BOX, crease: 32 });
      fr.deform((q) => { const r = Math.hypot(q[0], q[2]), k = smooth(0.2835, 0.2925, r) * smooth(-0.002, 0.004, q[1]); if (k <= 0) return q; const a = Math.atan2(q[2], q[0]), g = 1 + 0.011 * k * Math.cos(24 * a); return [q[0] * g, q[1] + 0.0016 * k * Math.cos(24 * a), q[2] * g]; });
      d.add(fr);
      // the lining: red hide, its edge pinked, nailed down with latten
      d.lathe('shieldlining', [0, 0.06, 0.12, 0.18, 0.236].map((r) => [r, zbk(r) - 0.0012]), { seg: 40, uv: BOX, crease: 60 });
      m.add(d, RX(PI / 2));
      const zb = (x, y) => zbk(Math.hypot(x, y)) - 0.0012;
      for (let k = 0; k < 12; k++) { const a = (k + 0.5) / 12 * TAU, x = Math.cos(a) * 0.226, y = Math.sin(a) * 0.226; rivet(m, 'gauntbrass', [x, y, zb(x, y) - 0.0002], [0, 0, -1], 0.0044, { h: 0.003, seg: 6 }); }
      // the ring it hung by
      { const y = 0.25, zz = zbk(y); m.box('hiltgold', [-0.008, y - 0.008, zz - 0.0024], [0.008, y + 0.008, zz + 0.001], { ch: 0.0012 }); loopRing(m, 'hiltgold', [0, y + 0.007, zz - 0.0125], [1, 0, 0], [0, 0.3, -0.95], 0.012, 0.0022, { n: 14, seg: 5 }); }
      const info = fittings(m, zb, { gx: -0.09, gy: 0.005, sx: 0.1 });
      return { mesh: m, info: { ...info, w: 0.607, h: 0.607 }, wear: SHIELD_WEAR };
    }
    default: throw new Error('no such shield ' + id);
  }
}

/* ───────────────────────────── helm ───────────────────────────── */

// The close helm's surface in its own frame (origin at the centre of its lower edge, facing +Z, 0.33 m tall): the half widths
// a (x), b (z) and the centre's shift at height y.
const CH = spline1([[0, 0.096, 0.108, 0.006], [0.05, 0.104, 0.118, 0.003], [0.11, 0.108, 0.124, 0], [0.17, 0.109, 0.126, -0.002], [0.22, 0.104, 0.121, -0.004], [0.265, 0.088, 0.104, -0.006], [0.3, 0.06, 0.072, -0.008], [0.32, 0.032, 0.039, -0.009], [0.331, 0.006, 0.0075, -0.009]]);
const chPt = (ph, y, off = 0) => { const [a, b, zc] = CH(y), q = secPt(ph, a + off, b + off, 2.15); return [q[0], y, q[1] + zc]; };
const chN = (ph, y, off = 0) => surfNormal((u, v) => chPt(u, v, off), ph, y, 2e-3, [Math.sin(ph), 0.25, Math.cos(ph)]);
/** A spike: a cone of n sides from c along `axis`, its foot ra wide along `side` and rb across it. */
function spike(m, mat, c, axis, L, ra, rb, side, n = 4) {
  const ax = norm(axis), sa = norm(sub(side, mul(ax, dot(side, ax)))), sb = cross(ax, sa);
  const rg = (h, k) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return add(add(c, mul(ax, h)), add(mul(sa, Math.cos(a) * ra * k), mul(sb, Math.sin(a) * rb * k))); });
  m.loft(mat, [rg(-L * 0.12, 1), rg(L * 0.45, 0.56), rg(L, 0.06)], { uv: BOX, capEnd: true, crease: 24 });
}

/**
 * The drake helm: a close helm — a round skull, a visor drawn out to a beak with its sights cut above the fold, a bevor for
 * the chin, two lames of gorget — its plates enamelled the colour of custard, every edge gilt; and on its comb a small
 * dragon of gilt latten: head laid on the brow with the snout over the visor, wings folded down either side of the skull,
 * four feet set on the plate, tail down the nape. Made as a jousting crest is made: lightly, and to be looked at.
 */
export function helm2(id) {
  if (id !== 'h_drake') throw new Error('no such helm ' + id);
  const g = new Mesh(), EN = 'drake_enamel', AU = 'hiltgold', N = 40, PH = angles(N), ring = (y, off = 0) => PH.map((ph) => chPt(ph, y, off));
  g.loft(EN, [0, 0.03, 0.06, 0.09, 0.12, 0.15, 0.18, 0.21, 0.24, 0.265, 0.285, 0.3, 0.312, 0.322, 0.331].map((y) => ring(y)), { uv: BOX, capStart: true, capEnd: true, crease: 24 });

  // ── the visor: a plate over the face, drawn forward to a beak along a fold at the height of the mouth
  const VW = 72 * D, yP = 0.128, HN = 0.05, vys = [0.098, 0.108, 0.118, yP, 0.142, 0.158, 0.172, 0.186, 0.2, 0.212, 0.222], yOf = lin1(vys.map((y, i) => [i / 10, y]));
  const prow = (ph, y) => HN * Math.max(0, 1 - Math.abs(ph) / VW) ** 1.25 * Math.max(0, 1 - Math.abs(y - yP) / (y > yP ? 0.094 : 0.03)) ** 0.9;
  const vis = (ph, y) => { const q = chPt(ph, y, 0.0045); return [q[0], q[1], q[2] + prow(ph, y)]; }, vN = (ph, y) => surfNormal(vis, ph, y, 2e-3, [Math.sin(ph), 0.2, Math.cos(ph)]);
  shell(g, EN, 20, 10, (u, v) => vis((u * 2 - 1) * VW, yOf(v)[0]), 0.003, { crease: 24 });
  for (const sd of [-1, 1]) {
    // the sight: a slit between two gilt lips
    const row = (dy) => (sv, w) => { const ph = sd * mix(7, 50, sv) * D, y = 0.179 + 0.004 * sv + dy + w; return { p: vis(ph, y), n: vN(ph, y) }; };
    surfBar(g, 'dark', row(0), 6, 0.004, 0.0026, { sink: 0.003 });
    surfBar(g, AU, row(0.0086), 6, 0.0034, 0.006, { sink: 0.004 });
    surfBar(g, AU, row(-0.0086), 6, 0.0034, 0.006, { sink: 0.004 });
    // the pivot at the temple: a rose of latten, and the visor's arm reaching back to it
    const pv = chPt(sd * 82 * D, 0.166, 0.004); rivet(g, AU, pv, [sd, 0, 0.14], 0.0128, { h: 0.0095, seg: 10 }); rivet(g, AU, add(pv, [sd * 0.0085, 0, 0.0012]), [sd, 0, 0.14], 0.0048, { h: 0.006, seg: 6 });
    surfBar(g, AU, (sv, w) => { const ph = sd * mix(70.5, 80, sv) * D, y = 0.166 + w; return { p: chPt(ph, y, 0.0042), n: chN(ph, y) }; }, 2, 0.0085, 0.003, { sink: 0.002 });
  }
  // breaths: a lozenge of holes on the right of the beak
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3 + (r % 2); c++) {
    const ph = -(19 + (c - (r % 2) * 0.5) * 7.5) * D, y = 0.143 + r * 0.0105, q = vis(ph, y), n = vN(ph, y), xa = norm(cross(n, [0, 1, 0])), ua = cross(xa, n);
    const rg = (h) => Array.from({ length: 6 }, (_, k) => { const a = k / 6 * TAU; return add(add(q, mul(n, h)), add(mul(xa, Math.cos(a) * 0.003), mul(ua, Math.sin(a) * 0.003))); });
    g.loft('dark', [rg(-0.003), rg(0.0012)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  }
  // a gilt wire round the visor's edge
  { const pts = [], nn = [], put = (ph, y) => { pts.push(vis(ph, y)); nn.push(vN(ph, y)); };
    for (let i = 0; i <= 18; i++) put(mix(-VW, VW, i / 18), 0.222); for (const y of [0.196, 0.168, 0.14, 0.116]) put(VW, y);
    for (let i = 0; i <= 18; i++) put(mix(VW, -VW, i / 18), 0.098); for (const y of [0.116, 0.14, 0.168, 0.196]) put(-VW, y);
    bead(g, AU, pts, nn, 0.0026, { seg: 5, loop: true }); }

  // ── the bevor: the chin's plate, lapped under the visor and rising to the pivots at either side
  const BW = 84 * D, bTop = (ph) => 0.112 + 0.05 * smooth(60 * D, BW, Math.abs(ph));
  const bev = (ph, y) => { const k = Math.max(0, 1 - (ph / BW) ** 2), t = clamp((y - 0.012) / 0.086); return chPt(ph, y, 0.003 + 0.0085 * k * Math.sin(PI * t) ** 0.9); };
  shell(g, EN, 16, 5, (u, v) => { const ph = (u * 2 - 1) * BW; return bev(ph, mix(0.012, bTop(ph), v)); }, 0.0028, { crease: 24 });
  for (const sd of [-1, 1]) for (const y of [0.034, 0.074, 0.116]) { const ph = sd * 79 * D, q = bev(ph, y); rivet(g, AU, q, chN(ph, y), 0.0036, { seg: 6 }); }

  // ── gilt bands: round the lower edge (nailed), and round the nape where the skull meets its collar
  g.loft(AU, [[0.003, 0], [0.003, 0.0072], [0.022, 0.0072], [0.0235, 0]].map(([y, off]) => ring(y, off)), { uv: BOX, crease: 30 });
  for (let k = 0; k < 12; k++) { const ph = (k + 0.5) / 12 * TAU, q = chPt(ph, 0.0125, 0.0072); rivet(g, AU, q, chN(ph, 0.0125), 0.004, { seg: 5 }); }
  { const NB = 24, rg = (y, off) => Array.from({ length: NB + 1 }, (_, i) => { const t = i / NB; return chPt((84 + 192 * t) * D, y, off * smooth(0, 0.05, t) * smooth(1, 0.95, t)); });
    g.loft(AU, [rg(0.094, 0), rg(0.0955, 0.0036), rg(0.1075, 0.0036), rg(0.109, 0)], { uv: BOX, closed: false, crease: 30 }); }

  // ── the gorget: two lames flaring toward the shoulders, each with a gilt edge
  for (const [y0, y1, o0, o1] of [[0.01, -0.03, 0.004, 0.017], [-0.02, -0.062, 0.0125, 0.036]]) {
    const oAt = (y) => mix(o0, o1, ((y0 - y) / (y0 - y1)) ** 1.25), inAt = (y) => mix(o1 - 0.003, o0 - 0.003, (y - y1 + 0.0005) / (y0 - y1 + 0.0005));
    g.loft(EN, [ring(y0, o0), ring(mix(y0, y1, 0.5), oAt(mix(y0, y1, 0.5))), ring(y1, o1), ring(y1 - 0.0005, o1 - 0.003), ring(y0, o0 - 0.003)], { uv: BOX, crease: 30 });
    g.loft(AU, [ring(y1 + 0.0085, oAt(y1 + 0.0085) + 0.0002), ring(y1 + 0.007, oAt(y1 + 0.007) + 0.0024), ring(y1, o1 + 0.0024), ring(y1 - 0.0018, o1 + 0.0004), ring(y1 - 0.0018, o1 - 0.0036), ring(y1 + 0.004, inAt(y1 + 0.004) - 0.001)], { uv: BOX, crease: 30 });
  }

  // ── the crest. The middle line of the helm, front and back, and the way out of the plate there:
  const zF = (y) => CH(y)[1] + CH(y)[2], zB = (y) => -CH(y)[1] + CH(y)[2], e = 1e-3;
  const onF = (y) => ({ p: [0, y, zF(y)], n: norm([0, -(zF(y + e) - zF(y - e)) / (2 * e), 1]) }), onB = (y) => ({ p: [0, y, zB(y)], n: norm([0, (zB(y + e) - zB(y - e)) / (2 * e), -1]) });
  const spine = [...[0.238, 0.258, 0.278, 0.296, 0.311, 0.322, 0.329].map(onF), { p: [0, 0.3318, CH(0.331)[2]], n: [0, 1, 0] }, ...[0.329, 0.322, 0.311, 0.296, 0.278, 0.256, 0.232, 0.206, 0.18, 0.156, 0.136].map(onB)];
  const girth = spline1([[0, 0.0104, 0.0098], [0.12, 0.0128, 0.0116], [0.26, 0.0178, 0.0152], [0.4, 0.0192, 0.0164], [0.55, 0.0166, 0.0142], [0.7, 0.0118, 0.0104], [0.85, 0.0072, 0.0066], [1, 0.0034, 0.0034]]);
  const NS = spine.length, uOf = (i) => i / (NS - 1), body = spine.map((q, i) => add(q.p, mul(q.n, girth(uOf(i))[1] * 0.5)));
  bentTube(g, AU, 8, body, (t) => { const [a, b] = girth(t); return [a, b, 2.3, b * 0.3, 0, 0.5]; }, spine[NS - 1].n, { crease: 34 });
  // the fins along its back
  for (let i = 4; i <= 15; i++) { const u = uOf(i), [, b] = girth(u), tg = norm(sub(body[i + 1], body[i - 1])), k = Math.sin(PI * clamp((u - 0.12) / 0.78)) ** 0.7;
    spike(g, AU, add(body[i], mul(spine[i].n, b * 1.12)), add(spine[i].n, mul(tg, 0.55)), 0.015 * k + 0.003, 0.0068 * k + 0.0015, 0.0022, tg); }
  // the tail's end: a spade lying on the nape
  { const st = [[0.14, 0.0028, 0.003], [0.133, 0.0095, 0.0032], [0.124, 0.0072, 0.0026], [0.114, 0.0012, 0.0012]];
    g.loft(AU, st.map(([y, w, t]) => { const q = onB(y), c = add(q.p, mul(q.n, 0.0022)); return [add(c, [w, 0, 0]), add(c, mul(q.n, t)), add(c, [-w, 0, 0]), sub(c, mul(q.n, 0.002))]; }), { uv: BOX, capStart: true, capEnd: true, crease: 24 }); }
  // the head, laid on the brow: the snout hangs over the visor's upper edge
  { const HK = 1.3, q0 = onF(0.242), H0 = add(q0.p, mul(q0.n, 0.013)), hd = norm([0, -0.5, 0.866]), hu = norm([0, 0.866, 0.5]), at = (dd, x, up) => add(add(H0, mul(hd, dd * HK)), add([x * HK, 0, 0], mul(hu, up * HK)));
    const hs = [[-0.007, 0.0085, 0.0075], [0.004, 0.0142, 0.0118], [0.016, 0.0162, 0.0128], [0.027, 0.0128, 0.0102], [0.038, 0.0102, 0.0082], [0.05, 0.0092, 0.0072], [0.059, 0.0082, 0.0064], [0.0645, 0.0044, 0.0038]];
    g.loft(AU, hs.map(([dd, w, h]) => Array.from({ length: 8 }, (_, k) => { const q = secPt(k / 8 * TAU, w, h, 2.7, h * 0.24, 0, 0.5); return at(dd, q[0], q[1]); })), { uv: BOX, capStart: true, capEnd: true, crease: 34 });
    for (const sx of [-1, 1]) {
      rivet(g, 'gem_garnet', at(0.019, sx * 0.0128, 0.0058), norm(add([sx, 0, 0], mul(hu, 0.75))), 0.004, { h: 0.0034, seg: 6 });                                       // an eye
      spike(g, AU, at(0.0135, sx * 0.0098, 0.0098), add(mul(hu, 1), add(mul(hd, -0.55), [sx * 0.25, 0, 0])), 0.0098, 0.0068, 0.0039, hd);                                // the brow over it
      bentTube(g, AU, 5, [at(0.002, sx * 0.0085, 0.0085), at(-0.014, sx * 0.0125, 0.0165), at(-0.03, sx * 0.0148, 0.0285), at(-0.04, sx * 0.0152, 0.0405)], (t) => { const r = 0.0055 * (1 - 0.82 * t); return [r, r, 2]; }, hu, { crease: 40 });   // a horn
      rivet(g, AU, at(0.0585, sx * 0.0042, 0.0056), norm(add([sx * 0.5, 0, 0], hu)), 0.0025, { seg: 4 });                                                                // a nostril
      spike(g, AU, at(0.008, sx * 0.0138, -0.002), add([sx, 0, 0], add(mul(hd, -0.9), mul(hu, -0.1))), 0.018, 0.0068, 0.0026, hu);                                       // the frill behind the jaw
    } }
  // four feet set on the plate
  for (const sd of [-1, 1]) for (const [i, phd, yf, back] of [[4, 21, 0.268, false], [11, 157, 0.262, true]]) {
    const ph = sd * phd * D, foot = chPt(ph, yf, 0.0042), fn = chN(ph, yf), sh = add(body[i], [sd * girth(uOf(i))[0] * 0.8, 0, 0]), knee = add(lerp(sh, foot, 0.52), add(mul(fn, 0.0095), [0, 0.004, 0]));
    bentTube(g, AU, 6, [sh, knee, foot], (t) => { const r = mix(0.0082, 0.0046, t); return [r, r * 0.9, 2.2]; }, fn, { crease: 40 });
    const dn = norm(sub(chPt(ph, yf - 0.01, 0.0042), foot)), sdw = norm(cross(fn, dn));
    for (const k of [-1, 0, 1]) spike(g, AU, add(foot, mul(fn, 0.001)), add(add(dn, mul(sdw, k * 0.62)), mul(fn, -0.08)), 0.0135, 0.0032, 0.003, fn);
  }
  // the wings, folded: an arm along the top, three fingers down from it, the skin between them hanging in scallops
  for (const sd of [-1, 1]) {
    const phL = (u) => sd * mix(15, 134, u ** 0.9) * D, phT = (u) => sd * mix(40, 134, u) * D, yL = (u) => 0.305 - 0.118 * u ** 1.5;
    const drop = (u) => 0.072 * Math.sin(PI * clamp(u) ** 0.8) ** 0.85 * (0.8 + 0.2 * Math.abs(Math.cos(4 * PI * u)) ** 0.7);
    const at = (u, v) => [mix(phL(u), phT(u), v), yL(u) - drop(u) * v], wf = (u, v, off = 0.0052) => { const [ph, y] = at(u, v); return chPt(ph, y, off); };
    shell(g, AU, 12, 3, (u, v) => wf(u, v), 0.0026, { flip: sd > 0, crease: 30 });
    const rib = (u0, v0, u1, v1, n, r) => { const pts = [], nn = []; for (let i = 0; i <= n; i++) { const t = i / n, [ph, y] = at(mix(u0, u1, t), mix(v0, v1, t)); pts.push(chPt(ph, y, 0.0058)); nn.push(chN(ph, y)); } bead(g, AU, pts, nn, r, { seg: 4 }); };
    rib(0.0, 0.07, 0.985, 0.07, 10, 0.0036);
    for (const k of [1, 2, 3]) rib(0.03, 0.45, k / 4, 0.985, 6, 0.0023);
    { const [ph, y] = at(0.345, 0.03); spike(g, AU, chPt(ph, y, 0.006), add(chN(ph, y), [0, 0.9, 0]), 0.011, 0.0034, 0.0034, [0, 0, 1]); }                              // the thumb's claw, at the bend of the arm
  }
  const m = new Mesh(); m.add(g, X(T(0, -0.028, 0.002), S(1.07)));
  return { mesh: m, info: {} };
}
