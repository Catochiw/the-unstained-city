// The Bell-Ringer (敲钟人) as rigid parts for the runtime's IK rig, with the description of its skeleton.
//
// The labourer of the belfry: a hill of a body with a hammer. Everything it is sits above the waist — a back humped
// like a bell's shoulder, arms that hang to the knees, a chest as deep as a door is wide — carried on short bowed legs.
// Its head hangs before its breast, lower than its own shoulders: a cracked bell jammed down over whatever is
// underneath; the only face it has is the crack, and the dull fire that shows in it. It wears what a man who hauls rope
// all day wears, made for something twice his size: a quilted coat gone grey, and over it a habit of the city's oxblood
// wool, black with tallow, patched with sacking and girt with three turns of bell-rope — its cowl wrung into a roll
// behind the bell, its skirts hanging in rags. Iron only where a rope or a beam would chafe it through: one dished
// plate with a flange on the right shoulder where the clapper is carried, strapped splints on the forearms, cops on
// the knees, a plate on each shin; on the left shoulder a porter's pad of hide under a coil of rope. A wide iron collar
// with a few links of broken chain: it was kept. Its weapon is what it rang: the clapper of the great bell, a bronze
// ball the size of a barrel on an iron-bound beam, held in both hands.
//
// For whoever moves it (kit units: an ordinary man; the asset is built × `scale` and shown at about 2.0):
//   · the bell fills the space before the breast from y 1.0 to 1.46, out to z 0.56: a hand that crosses the body must
//     pass under it (at or below the girdle, y ≤ 0.85) or over the shoulders. The belly stands out to z 0.33 from the
//     girdle up, and the skirts hang at z 0.25 below it: wrists want to be 0.12 clear of those.
//   · the beam is 1.6 long, 0.71 of it behind the right hand: with both hands on it the ball can lie on the ground
//     before the right foot or drag behind the right heel, the beam crossing the thighs (out/foes/ringer/final-*.jpg).
//   · the head turns about the neck inside a roll of cloth and an iron collar that belong to the torso: keep its yaw
//     within about ±35° and its pitch between −10° and +20°.
//
// Frames (the same as the warden's, gen/actors/rig.js). The figure stands on y = 0 at the origin and faces +Z; its
// right hand is on −X. Body parts are stored in the rest pose, translated so their pivot joint is at the origin; hands
// in the hand frame (wrist at the origin, fingers +Y, back of the hand +Z); the clapper in the weapon frame (the right
// hand's grip at the origin, the head toward +Y); hanging pieces with their fixing point at the origin, hanging −Y.
// Everything is at the kit's canonical size (an ordinary man); gen/foes/build.js scales by `scale`.
import { Mesh } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, mix, clamp, smooth, T, S, RX, RY, RZ, X, PI, TAU, DEG } from '../lib/math.js';
import { BOX, lin1, spline1, secPt, angles, limbFrame, place, limbTube, shell, bead, rivet, fanPlate, ik2 } from '../kit/statue-lib.js';
import { _parts as K } from '../kit/statue.js';

const D = DEG;
export const RINGER_SCALE = 1.6;
const WOOL = 'ringerwool', WOOL2 = 'ringercowl', SACK = 'ringerpatch', DARK2 = 'ringerpatch2', QUILT = 'ringerquilt', IRON = 'ringeriron', BRONZE = 'ringerbronze', ROPE = 'ringerrope', HIDE = 'ringerleather', WOOD = 'ringerwood', RAG = 'ringerrag';
const GRIP_CURLS = [62, 78, 66], GRIP_CENTRE = [0, 0.085, -0.036];      // the kit's mitten closed on a haft (as gen/actors/items.js)

/* ───────────────────────────── proportions ───────────────────────────── */

const HIP_Y = 0.73, WAIST = [0, 0.86, 0], STOOP = 23 * D, BELL_TILT = 30 * D, HAND = 1.7;
const UPPER = 0.5, FORE = 0.44, THIGH = 0.345, SHIN = 0.335, TOE_OUT = 20 * D;
const rotX = (p, c, a) => { const y = p[1] - c[1], z = p[2] - c[2], cs = Math.cos(a), sn = Math.sin(a); return [p[0], c[1] + y * cs - z * sn, c[2] + y * sn + z * cs]; };
/** From the upright trunk to the rest pose: stooped forward about the waist. */
const stoop = (p) => rotX(p, WAIST, STOOP);
const wrapPh = (ph) => { ph = ((ph % TAU) + TAU) % TAU; return ph > PI ? ph - TAU : ph; };

// The trunk, upright: half width · depth in front · depth behind · squareness · how far the section's centre lies back.
// (Below the waist it is the hips. Above the breast the trunk does not end in shoulders and a neck: its back goes on
// rising and leaning back into the hump, a wedge whose front slope is where the head sits — so that once the whole is
// stooped the crest of the hump stands over the hips, above and behind the head, and the head hangs before the breast.)
const TOP_Y = 1.709;
const BODY = spline1([
  [0.5, 0.298, 0.2, 0.215, 2.3, 0], [0.62, 0.3, 0.212, 0.222, 2.3, 0], [0.73, 0.29, 0.216, 0.22, 2.3, 0], [0.86, 0.275, 0.224, 0.2, 2.3, 0],
  [0.98, 0.312, 0.25, 0.222, 2.3, 0.005], [1.12, 0.368, 0.262, 0.27, 2.35, 0.02], [1.27, 0.408, 0.24, 0.33, 2.4, 0.05], [1.4, 0.42, 0.265, 0.265, 2.4, 0.165],
  [1.5, 0.4, 0.2125, 0.2125, 2.3, 0.2225], [1.58, 0.35, 0.16, 0.16, 2.2, 0.26], [1.65, 0.27, 0.1025, 0.1025, 2.1, 0.2725], [1.69, 0.17, 0.0525, 0.0525, 2, 0.2675], [TOP_Y, 0.05, 0.02, 0.02, 2, 0.255]]);
const bodyPt = (ph, y, off = 0) => { const [a, bf, bb, e, zb] = BODY(y), q = secPt(ph, Math.max(0.004, a + off), Math.max(0.004, (Math.cos(ph) >= 0 ? bf : bb) + off), e); return [q[0], y, q[1] - zb]; };
const bodyN = (ph, y, off = 0) => { const e = 2e-3, n = cross(sub(bodyPt(ph + e, y, off), bodyPt(ph - e, y, off)), sub(bodyPt(ph, y + e, off), bodyPt(ph, y - e, off))); const p = bodyPt(ph, y, off), [, , , , zb] = BODY(y), nn = norm(n); return dot(nn, [p[0], 0.1, p[2] + zb]) < 0 ? mul(nn, -1) : nn; };

const SH0 = [0.45, 1.46, -0.04], NK0 = [0, 1.283, 0.228];                   // shoulder and neck, upright
const J = { hips: [0, HIP_Y, 0], waist: WAIST, neck: stoop(NK0), shL: stoop(SH0) };
J.hipL = [0.138, HIP_Y, 0]; J.anL = [0.228, 0.098, -0.03]; J.knL = ik2(J.hipL, J.anL, THIGH, SHIN, [0.55, 0, 1]);
// rest arm: hanging forward of the knees, the elbow a little bent and pointing back and out
J.wrL = add(J.shL, mul(norm([0.1, -1, 0.15]), 0.915));
J.elL = ik2(J.shL, J.wrL, UPPER, FORE, [0.35, 0.05, -1]);
const mirror = (p) => [-p[0], p[1], p[2]];
for (const k of ['sh', 'el', 'wr', 'hip', 'kn', 'an']) J[k + 'R'] = mirror(J[k + 'L']);
const frameOf = (pivot, child, bend) => { const Y = norm(sub(child, pivot)), Z = norm(sub(bend, mul(Y, dot(bend, Y)))), Xa = cross(Y, Z); return [Xa[0], Y[0], Z[0], Xa[1], Y[1], Z[1], Xa[2], Y[2], Z[2]]; };

/* ───────────────────────────── small makers ───────────────────────────── */

/** A ring about centre c in the plane of unit vectors Xa, Ya (radii rx, o.ry); prof: its section [[radial, axial], …]. */
function torus(m, mat, c, Xa, Ya, rx, prof, seg = 40, o = {}) {
  const Za = cross(Xa, Ya), ry = o.ry ?? rx, fr = [];
  for (let i = 0; i < seg; i++) { const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a); fr.push({ p: add(c, add(mul(Xa, ca * rx), mul(Ya, sa * ry))), n: norm(add(mul(Xa, ca * ry), mul(Ya, sa * rx))), b: Za }); }
  m.sweep(mat, prof, fr, { closed: true, loop: true, uv: BOX, crease: o.crease ?? 34 });
}
const sq = (r) => [[r, -r], [r, r], [-r, r], [-r, -r]];
/** v ∈ 0..1 → a value, visiting the given ones at equal steps of v. */
const rows = (ys) => (v) => { const t = clamp(v) * (ys.length - 1), i = Math.min(ys.length - 2, Math.floor(t)); return mix(ys[i], ys[i + 1], t - i); };
/**
 * Laid rope along a polyline: strands, so its section is lobed and turns as it goes. r: radius.
 * o.loop closes it (the twist is made to meet itself) · o.pitch: length of one turn in radii · o.seg sides ·
 * o.lobes (3) and o.deep (0.16): how many strands and how deep the grooves between them · o.taper(s 0..1) → scale of the section.
 */
function rope(m, mat, pts, r, o = {}) {
  const n = pts.length, loop = !!o.loop, seg = o.seg ?? 9, lobes = o.lobes ?? 3, dp = o.deep ?? 0.16, prof = [];
  for (let k = 0; k < seg; k++) { const a = k / seg * TAU, rr = r * (1 - dp + dp * Math.cos(lobes * a)); prof.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  let L = 0; const acc = [0]; for (let i = 1; i < n; i++) { L += len(sub(pts[i], pts[i - 1])); acc.push(L); } if (loop) L += len(sub(pts[0], pts[n - 1]));
  const turns = Math.max(1, Math.round(L / (r * (o.pitch ?? 9)) * lobes)), frames = []; let N0 = null;
  for (let i = 0; i < n; i++) {
    const a = pts[loop ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[loop ? (i + 1) % n : Math.min(n - 1, i + 1)], t = norm(sub(b, a));
    let nn = N0 ? sub(N0, mul(t, dot(N0, t))) : cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]); nn = norm(nn); N0 = nn;
    const tw = acc[i] / L * turns * TAU / lobes, c = Math.cos(tw), sn = Math.sin(tw), bi = cross(t, nn), k = o.taper ? o.taper(acc[i] / L) : 1;
    frames.push({ p: pts[i], n: mul(add(mul(nn, c), mul(bi, sn)), k), b: mul(add(mul(bi, c), mul(nn, -sn)), k) });
  }
  m.sweep(mat, prof, frames, { closed: true, loop, caps: !loop, uv: BOX, crease: o.crease ?? 70 });
}
/**
 * A tube along A→B quilted in Kc channels that run along it: each a plump roll, the seams between them sharp, q deep.
 * secs: [[t, a, b, e, how much of the quilting], …] (a: half width, b: half depth toward `front`).
 */
function ribTube(m, mat, Kc, A, B, front, secs, q, o = {}) {
  const fr = limbFrame(sub(B, A), front), L = len(sub(B, A)), phs = angles(Kc * 6);
  const rings = secs.map((sc) => { const c = add(A, mul(fr.Y, sc[0] * L)), R = Math.max(sc[1], sc[2]), kq = sc[4] ?? 1;
    return phs.map((ph) => { const k = 1 + (q * kq / R) * (Math.abs(Math.sin(Kc * ph / 2)) ** 0.45 - 0.55), pt = secPt(ph, sc[1] * k, sc[2] * k, sc[3] ?? 2.1); return place(c, fr, pt[0], pt[1]); }); });
  m.loft(mat, rings, { uv: BOX, capStart: o.capStart !== false, capEnd: o.capEnd !== false, crease: o.crease ?? 30 });
  return fr;
}
/** A band wound round a limb: a short thick tube at fraction t of A→B (a strap, a turn of rag). */
function band(m, mat, A, B, front, t, a, b, w, th, o = {}) {
  const L = len(sub(B, A)), dt = w / L;
  limbTube(m, mat, o.N ?? 18, A, B, front, [[t - dt * 0.5, a + th * 0.2, b + th * 0.2, 2.1], [t - dt * 0.32, a + th, b + th, 2.1], [t + dt * 0.32, a + th, b + th, 2.1], [t + dt * 0.5, a + th * 0.2, b + th * 0.2, 2.1]], { crease: 36 });
}
/** A crude plate: a patch of a surface g(u, v) → point (u across, v along), thick, hammered, a raised rim beaten round it. o.mat, o.rimMat: other stuff than iron. */
function plate(m, g, nu, nv, th, o = {}) {
  const mat = o.mat || IRON, sh = shell(m, mat, nu, nv, g, th, { crease: o.crease ?? 28, flip: !!o.flip, ne: 0.03 }), w = sh.w, rim = [];
  for (let i = 0; i <= nu; i++) rim.push(i); for (let j = 1; j <= nv; j++) rim.push(j * w + nu); for (let i = nu - 1; i >= 0; i--) rim.push(nv * w + i); for (let j = nv - 1; j >= 1; j--) rim.push(j * w);
  const pts = rim.map((k) => sh.P[k]), nn = rim.map((k) => sub(sh.P[k], sh.Q[k]));
  bead(m, o.rimMat || mat, pts, nn, o.rim ?? 0.0075, { loop: true, seg: 5, lift: (o.rim ?? 0.0075) * 0.3 });
  return sh;
}
/** The unit square laid on the unit disc (corners rounded away): (u, v) ∈ 0..1 → [x, y] with x² + y² ≤ 1. */
const disc = (u, v) => { const x = 2 * u - 1, y = 2 * v - 1; return [x * Math.sqrt(1 - y * y / 2), y * Math.sqrt(1 - x * x / 2)]; };
/** A big dome-headed nail in a surface point with normal n. */
const stud = (m, p, n, r = 0.011, mat = IRON) => rivet(m, mat, p, n, r, { seg: 7, h: r * 0.85 });

/* ───────────────────────────── the bell it wears ───────────────────────────── */

// outer radius and wall thickness of the bell up its height (mouth at 0)
const BELL = spline1([[0, 0.157, 0.026], [0.007, 0.169, 0.031], [0.026, 0.1665, 0.03], [0.048, 0.15, 0.022], [0.078, 0.134, 0.017], [0.12, 0.1185, 0.0145], [0.168, 0.109, 0.013], [0.214, 0.1035, 0.0125], [0.246, 0.1005, 0.0125], [0.264, 0.094, 0.013], [0.2795, 0.077, 0.014], [0.2895, 0.053, 0.014], [0.2955, 0.022, 0.014]]);
const BELL_H = 0.2955;
/**
 * The cracked bell: mouth at y = 0 about the origin, crown up, the crack on its front a little to its left (+X).
 * Old bell metal with its mouldings; the crack runs from the lip two thirds of the way up, and the fire shows in it.
 */
function bellHelm() {
  const m = new Mesh(), PHc = 24 * D, R = (y) => BELL(y)[0], Wt = (y) => BELL(y)[1];
  const ys = [0, 0.007, 0.026, 0.048, 0.078, 0.1, 0.12, 0.145, 0.168, 0.192], yv = rows(ys);
  const hw = rows([0.21, 0.185, 0.12, 0.088, 0.115, 0.07, 0.092, 0.05, 0.034, 0.004]), zig = rows([0.03, 0.01, 0.03, -0.05, 0.05, -0.04, 0.055, -0.01, 0.04, 0.015]);
  // the wall below the head of the crack: one sheet that stops either side of it
  shell(m, BRONZE, 54, ys.length - 1, (u, v) => { const y = yv(v), c = PHc + zig(v), h = hw(v), ph = mix(c + h, c - h + TAU, u), r = R(y); return [Math.sin(ph) * r, y, Math.cos(ph) * r]; }, (u, v) => Wt(yv(v)), { crease: 30, ne: 0.004 });
  // the waist, shoulder and head of the bell: over the top and down the inside
  const PH = angles(54), ring = (y, r) => PH.map((ph) => [Math.sin(ph) * r, y, Math.cos(ph) * r]);
  const up = [0.192, 0.214, 0.246, 0.264, 0.2795, 0.2895, 0.2955];
  m.loft(BRONZE, [...up.map((y) => ring(y, R(y))), ring(BELL_H, 0.004), ...[0.276, 0.26, 0.24, 0.214, 0.192].map((y) => ring(y, Math.max(0.01, R(y) - Wt(y))))], { uv: BOX, capStart: false, capEnd: false, crease: 30 });
  // mouldings: two wires above the sound bow, a band between wires at the waist, one at the shoulder
  const wire = (y, r, a0 = null, a1 = null) => { const pts = [], nn = []; const n = 54; for (let i = 0; i <= (a0 === null ? n - 1 : n); i++) { const ph = a0 === null ? i / n * TAU : mix(a0, a1, i / n); pts.push([Math.sin(ph) * (R(y) + r * 0.2), y, Math.cos(ph) * (R(y) + r * 0.2)]); nn.push([Math.sin(ph), 0.15, Math.cos(ph)]); } bead(m, BRONZE, pts, nn, r, { loop: a0 === null, seg: 5 }); };
  const cut = (y) => { const t = clamp(ys.findIndex((q) => q >= y) / (ys.length - 1)), c = PHc + zig(t), h = hw(t) + 0.02; return [c + h, c - h + TAU]; };
  for (const y of [0.052, 0.064]) wire(y, 0.0034, ...cut(y));
  for (const y of [0.196, 0.238]) wire(y, 0.0032); wire(0.2655, 0.0036);
  // the founder's band: a row of raised lozenges between the waist wires (letters worn past reading)
  for (let k = 0; k < 22; k++) { const ph = (k + 0.5) / 22 * TAU, y = 0.217, p = [Math.sin(ph) * R(y), y, Math.cos(ph) * R(y)]; fanPlate(m, BRONZE, p, [Math.sin(ph), 0.08, Math.cos(ph)], [0, 1, 0], 0.0082, { egg: 0.5, boss: 0.0034, rim: 0.0016, seg: 4 }); }
  // the cannons: a block on the head, a stout loop through it and four lesser loops leaning out — a crown of sorts
  m.lathe(BRONZE, [[0, 0.288], [0.046, 0.288], [0.05, 0.297], [0.044, 0.31], [0.03, 0.315], [0, 0.315]], { seg: 14, uv: BOX, crease: 34 });
  torus(m, BRONZE, [0, 0.334, 0], [1, 0, 0], [0, 1, 0], 0.026, [[0.0105, -0.0105], [0.0105, 0.0105], [-0.0105, 0.0105], [-0.0105, -0.0105]], 16, { ry: 0.03, crease: 40 });
  for (let k = 0; k < 4; k++) { const a = (k + 0.5) / 4 * TAU, o = [Math.sin(a), 0, Math.cos(a)], c = add([0, 0.312, 0], mul(o, 0.036)); torus(m, BRONZE, c, norm([o[0], 0.9, o[2]]), [-o[2], 0, o[0]], 0.021, [[0.008, -0.008], [0.008, 0.008], [-0.008, 0.008], [-0.008, -0.008]], 12, { ry: 0.016, crease: 40 }); }
  // inside: darkness, and behind the crack the fire
  m.loft('dark', [0.004, 0.08, 0.17, 0.25].map((y) => ring(y, (R(y) - Wt(y)) * 0.86)), { uv: BOX, capStart: true, capEnd: true });
  m.grid('glow_ember', 8, 8, (u, v) => { const y = mix(0.004, 0.205, v), ph = PHc + mix(-0.5, 0.5, u), r = (R(y) - Wt(y)) * 0.93; return [Math.sin(ph) * r, y, Math.cos(ph) * r]; }, { uvf: (u, v) => [0.1 + u * 0.2, 0.05 + v * 0.34] });
  // a chip out of the lip beside the crack's foot, and a long shallow dent on the far cheek, are left to the eye: the lip is rolled in a wire
  { const pts = [], nn = [], [a0, a1] = cut(0.002); for (let i = 0; i <= 54; i++) { const ph = mix(a0, a1, i / 54); pts.push([Math.sin(ph) * (R(0.002) - 0.012), -0.0015, Math.cos(ph) * (R(0.002) - 0.012)]); nn.push([Math.sin(ph) * 0.4, -1, Math.cos(ph) * 0.4]); } bead(m, BRONZE, pts, nn, 0.0058, { seg: 5 }); }
  return m;
}

/* ───────────────────────────── trunk ───────────────────────────── */

const HEM_Y = 0.875;
/** Where on the wool's texture a length of cloth lies: back and forth within the part of it that is whole (its lower third is the skirts' torn hem). s: length in half-bands. */
const wv = (sv) => { const f = ((sv % 2) + 2) % 2; return 0.6 + 0.38 * (f < 1 ? f : 2 - f); };
/**
 * A point of the habit above the girdle: t = 0 at the crest of the hump, 1 where the rope gathers it. It is drawn into
 * folds toward the rope and hangs over it, most over the belly.
 */
const mantlePt = (ph, t, off = 0) => {
  const y = mix(TOP_Y, HEM_Y, t), g = smooth(0.4, 1, t);
  const fold = (0.006 + 0.02 * g) * t * (0.5 + 0.5 * Math.cos(11 * ph + 0.7)) + 0.007 * t * Math.cos(5 * ph + 2.1);
  const blouse = smooth(0.74, 0.93, t) * (0.028 + 0.022 * Math.max(0, Math.cos(ph)));
  return bodyPt(ph, y, 0.022 + 0.012 * t + fold + blouse + off);
};
const mantleN = (ph, t) => { const e = 2e-3, n = norm(cross(sub(mantlePt(ph + e, t), mantlePt(ph - e, t)), sub(mantlePt(ph, t - e), mantlePt(ph, t + e)))), p = mantlePt(ph, t); return dot(n, [p[0], 0.2, p[2] + BODY(mix(TOP_Y, HEM_Y, t))[4]]) < 0 ? mul(n, -1) : n; };
/** Slide a point along `dir` until it stands `off` clear of the trunk (before the stoop). */
function seat(p, dir, off) {
  const g = (q) => { const y = clamp(q[1], 0.5, TOP_Y), [a, bf, bb, e, zb] = BODY(y), z = q[2] + zb; return (Math.abs(q[0]) / Math.max(0.01, a + off)) ** e + (Math.abs(z) / Math.max(0.01, (z >= 0 ? bf : bb) + off)) ** e - 1 + Math.max(0, q[1] - TOP_Y) * 8; };
  let lo = -0.3, hi = 0.3; if (g(add(p, mul(dir, lo))) > 0 || g(add(p, mul(dir, hi))) < 0) return p;
  for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (g(add(p, mul(dir, mid))) < 0) lo = mid; else hi = mid; }
  return add(p, mul(dir, hi));
}
/** A sewn seam along points on the habit (with their normals): a welt, and coarse stitches across it. */
function seam(m, pts, nn, o = {}) {
  bead(m, WOOL2, pts, nn, o.r ?? 0.0065, { seg: 5 });
  for (let i = 1; i < pts.length - 1; i += 2) { const c = pts[i], n = nn[i], t = norm(sub(pts[i + 1], pts[i - 1])), sd = norm(cross(n, t)), w = o.w ?? 0.018; bead(m, ROPE, [add(c, mul(sd, -w)), add(c, mul(n, 0.006)), add(c, mul(sd, w))], [n, n, n], 0.0027, { seg: 4, lift: 0.003 }); }
}
/**
 * A patch sewn on cloth. P(p, q, off) → a point of the cloth at its own coordinates (p, q), `off` above it; the patch is centred
 * on (p0, q0) with half sizes dp × dq and turned by `rot`. A welt of coarse thread stands round it, every other stitch missed.
 */
function patchOn(m, mat, P, p0, q0, dp, dq, rot = 0) {
  const cs = Math.cos(rot), sn = Math.sin(rot), at = (u, v, off) => { const a = (u - 0.5) * 2 * dp, b = (v - 0.5) * 2 * dq, r = 1 - 0.06 * ((u - 0.5) ** 2 + (v - 0.5) ** 2) * 4; return P(p0 + (a * cs - b * sn * dp / dq) * r, q0 + (a * sn * dq / dp + b * cs) * r, off); };
  const sh = shell(m, mat, 6, 6, (u, v) => at(u, v, 0.0075), 0.0085, { crease: 40, ne: 0.02 }), w = sh.w, rim = [];
  for (let i = 0; i <= 6; i++) rim.push(i); for (let j = 1; j <= 6; j++) rim.push(j * w + 6); for (let i = 5; i >= 0; i--) rim.push(6 * w + i); for (let j = 5; j >= 1; j--) rim.push(j * w);
  for (let k = 0; k < rim.length; k++) { if (k % 2) continue; const a = sh.P[rim[k]], b = sh.P[rim[(k + 1) % rim.length]], n = norm(sub(a, sh.Q[rim[k]])), mid = lerp(a, b, 0.5), cen = sh.P[3 * w + 3], inw = norm(sub(cen, mid));
    bead(m, ROPE, [add(lerp(a, b, 0.18), mul(inw, 0.007)), add(lerp(a, b, 0.82), mul(inw, 0.007))], [n, n], 0.0028, { seg: 4, lift: 0.0015 }); }
}
/** A patch on the habit: centre (ph0, t0), half sizes da (radians) × dt. */
const patch = (m, mat, ph0, t0, da, dt, rot = 0) => patchOn(m, mat, (ph, t, off) => mantlePt(ph, clamp(t, 0.02, 0.985), off), ph0, t0, da, dt, rot);

function torso() {
  const m = new Mesh(), PH = angles(40);
  // the quilted coat under the habit (it shows only where the habit gapes at the girdle)
  m.loft(QUILT, [0.83, 0.88, 0.96, 1.1, 1.3, 1.5].map((y, i) => PH.map((ph) => bodyPt(ph, y, i === 0 ? -0.012 : 0))), { uv: BOX, capStart: true, capEnd: true, crease: 50 });
  // the habit: from the crest of the hump down to the rope. Its own UVs keep to the whole cloth of the wool (the texture's torn hem is for the skirts).
  const NA = 72, MP = angles(NA), TS = [0, 0.015, 0.03, 0.05, ...Array.from({ length: 14 }, (_, i) => (i + 1) / 14)], ring = (t, off = 0) => MP.map((ph) => mantlePt(ph, t, off));
  const apex = [0, TOP_Y + 0.024, -BODY(TOP_Y)[4]], rings = [ring(0).map((q) => lerp(apex, q, 0.012)), ...TS.map((t) => ring(t)), ring(1, -0.035), ring(0.97, -0.07)];
  const tOf = (j) => (j === 0 ? 0 : j <= TS.length ? TS[j - 1] : 1);
  // round the trunk the cloth's grain runs down it; over the crest it is laid flat (front to back), or the streaks of the weave would meet in a star
  m.loft(WOOL, rings, { uvf: (j, k) => { const q = rings[j][k % NA], w = smooth(0.42, 0.14, tOf(j)); return [mix(k / NA * 8, 1.5 + q[0] / 0.3, w), mix(wv(7 * tOf(j)), wv(q[2] * 4 + 0.4), w)]; }, capStart: false, capEnd: false, crease: 60 });
  // patches: sacking where it has worn through on the hump and over the belly, older dark ones beside them
  patch(m, SACK, 196 * D, 0.3, 0.3, 0.085, 0.18); patch(m, SACK, 150 * D, 0.6, 0.2, 0.07, -0.3); patch(m, DARK2, 228 * D, 0.66, 0.17, 0.06, 0.25); patch(m, SACK, 252 * D, 0.42, 0.12, 0.065, 0.1);
  patch(m, SACK, 30 * D, 0.72, 0.2, 0.075, -0.16); patch(m, DARK2, -40 * D, 0.8, 0.15, 0.055, 0.2); patch(m, SACK, 38 * D, 0.19, 0.24, 0.05, 0.3); patch(m, DARK2, 118 * D, 0.2, 0.2, 0.05, -0.2);
  // a long mended tear down the back of the hump, and the seams over the shoulders
  { const line = (f) => { const pts = [], nn = []; for (let i = 0; i <= 14; i++) { const [ph, t] = f(i / 14); pts.push(mantlePt(ph, t, 0.004)); nn.push(mantleN(ph, t)); } return [pts, nn]; };
    seam(m, ...line((sv) => [(166 + 7 * Math.sin(sv * 5)) * D, mix(0.07, 0.2, sv)]), { r: 0.007, w: 0.02 });
    for (const sd of [-1, 1]) seam(m, ...line((sv) => [sd * mix(34, 84, sv) * D, mix(0.4, 0.31, sv) + 0.012 * Math.sin(sv * 7)])); }

  // ── about the neck. The head sits on the fore slope of the hump; behind and beside it the cowl lies pushed back in a
  //    heap, and round all of it hangs the collar: a hoop of iron aslant like a yoke, high on the withers, low on the breast.
  const Xa = [1, 0, 0], tilt = (deg) => { const ax = [0, Math.cos(deg * D), Math.sin(deg * D)]; return { ax, Ya: cross(ax, Xa) }; };      // an axis leaning forward by `deg`; Ya points back and up
  { // the cowl: wrung into a rope of cloth and wound round the back of the bell's foot, where it meets the withers
    const { ax, Ya } = tilt(30), c0 = add(NK0, [0, 0.035, -0.02]), pts = [], n = 40;
    for (let i = 0; i <= n; i++) { const sv = i / n, deg = mix(-14, 194, sv), o = add(mul(Xa, Math.cos(deg * D)), mul(Ya, Math.sin(deg * D))), k = Math.min(1, Math.sin(PI * sv) * 2.2) ** 0.6; pts.push(add(seat(add(c0, mul(o, 0.205 + 0.01 * Math.cos(deg * D * 3))), ax, 0.02 + 0.036 * k), mul(ax, 0.008 * Math.sin(sv * 23)))); }
    rope(m, WOOL2, pts, 0.052, { seg: 14, lobes: 2, deep: 0.2, pitch: 6.5, crease: 80, taper: (sv) => 0.25 + 0.75 * Math.min(1, Math.sin(PI * sv) * 2.2) ** 0.6 }); }
  const { ax, Ya } = tilt(58), NC = [0, 1.293, 0.168], CR = 0.235, bar = [[0.036, -0.014], [0.036, 0.01], [0.029, 0.017], [-0.029, 0.017], [-0.036, 0.01], [-0.036, -0.014]];
  torus(m, IRON, NC, Xa, Ya, CR, bar, 44, { crease: 30 });
  const dirC = (deg) => add(mul(Xa, Math.cos(deg * D)), mul(Ya, Math.sin(deg * D))), onCollar = (deg, r = CR, h = 0.017) => add(add(NC, mul(ax, h)), mul(dirC(deg), r));     // deg: 0 at its left (+X), 90 behind, 270 before
  for (const deg of [200, 216, 232, 262, 278, 308, 324, 340, 356, 12, 184, 168]) stud(m, onCollar(deg), ax, 0.0105);
  // the hasp, before and a little to its left: a strap folded over the staple, and the pin through it
  { const c = onCollar(292, CR + 0.004, 0.0), o = dirC(292), t = cross(ax, o), M = new Mesh();
    M.box(IRON, [-0.034, -0.022, -0.008], [0.034, 0.03, 0.03], { ch: 0.005 }); M.box(IRON, [-0.012, -0.03, 0.022], [0.012, 0.038, 0.044], { ch: 0.004 });
    torus(M, IRON, [0, 0.004, 0.05], [1, 0, 0], [0, 0, 1], 0.017, sq(0.0058), 12, { crease: 50 });
    m.add(M, new Float64Array([t[0], t[1], t[2], 0, ax[0], ax[1], ax[2], 0, o[0], o[1], o[2], 0, c[0], c[1], c[2], 1])); }
  // the staple the chain was let into, before and to its right
  const so = dirC(247), stapleAt = onCollar(247, CR + 0.032, -0.002);
  torus(m, IRON, add(stapleAt, mul(so, -0.006)), so, ax, 0.02, sq(0.007), 12, { crease: 50 });

  // ── the coil of bell-rope slung over the left of the hump and down to the right flank: four turns, not lying quite together
  for (let k = 0; k < 4; k++) {
    const pts = [];
    for (let i = 0; i < 64; i++) { const sv = i / 64 * TAU, ph = 96 * D + sv + 16 * D * (1 - Math.cos(sv)) / 2, yy = 1.335 + 0.25 * Math.cos(sv) + (k - 1.5) * 0.027 * (0.55 + 0.45 * Math.cos(sv * 2 + k)), t = clamp((TOP_Y - yy) / (TOP_Y - HEM_Y), 0.02, 0.98);
      pts.push(add(mantlePt(ph, t, 0.012), mul(mantleN(ph, t), 0.012 + 0.006 * ((k * 5 + 1) % 3) + 0.006 * Math.sin(sv * 3 + k * 2)))); }
    rope(m, ROPE, pts, 0.0175, { loop: true, seg: 8 });
  }
  return { mesh: m, stapleAt };
}

function pelvis() {
  const m = new Mesh(), PH = angles(84);
  // the coat's skirts: quilted in channels, cut away before and behind (where the habit's own skirts hang), long over the hips
  const q = (ph) => 0.016 * (Math.abs(Math.sin(7 * ph)) ** 0.45 - 0.55);
  const cut = (ph) => { const a = Math.abs(wrapPh(ph)) / D; return Math.max(smooth(54, 32, a), smooth(116, 138, a)); };                       // 1 where it is cut away
  const hem = (ph) => mix(0.52, 0.7, cut(ph)), flare = (ph, y) => 0.04 * smooth(0.74, 0.53, y) * (1 - cut(ph));
  m.loft(QUILT, [[-0.04, -0.016, 0], [0, 0, 1], [0.12, 0, 1], [0.3, 0, 1], [0.5, 0, 1], [0.72, 0, 1], [0.9, 0, 1], [1, 0, 0.6], [1, -0.022, 0], [0.8, -0.05, 0]]
    .map(([f, off, k]) => PH.map((ph) => { const y = mix(0.87, hem(ph), f); return bodyPt(ph, y, off + flare(ph, y) + q(ph) * k); })), { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  { const pts = PH.map((ph) => bodyPt(ph, hem(ph) - 0.001, flare(ph, hem(ph)) + 0.003)); bead(m, HIDE, pts, PH.map((ph) => norm(add(bodyN(ph, hem(ph) + 0.03), [0, -0.8, 0]))), 0.0082, { loop: true, seg: 5 }); }
  // what the skirts hide: the seat of its breeches
  m.loft(RAG, [[0.75, -0.02, 1], [0.66, -0.028, 1], [0.58, -0.034, 0.96], [0.52, -0.04, 0.82], [0.47, -0.04, 0.55], [0.445, -0.04, 0.2]].map(([y, off, k]) => angles(24).map((ph) => { const pt = bodyPt(ph, y, off); return [pt[0] * k, y, pt[2] * k]; })), { uv: BOX, capStart: true, capEnd: true, crease: 40 });
  // the girdle: bell-rope wound three times round and knotted over the right hip
  const girdle = (y, off, k) => angles(64).map((ph, i) => bodyPt(ph, y + 0.006 * Math.sin(ph * 2 + k), off + 0.004 * Math.sin(i * 0.9 + k * 2)));
  rope(m, ROPE, girdle(0.846, 0.02, 0), 0.0165, { loop: true, seg: 8 }); rope(m, ROPE, girdle(0.816, 0.026, 1), 0.0165, { loop: true, seg: 8 }); rope(m, ROPE, girdle(0.786, 0.022, 2), 0.0165, { loop: true, seg: 8 });
  const kPh = -52 * D, kc = bodyPt(kPh, 0.816, 0.05), kn = bodyN(kPh, 0.816), kt = norm(cross([0, 1, 0], kn)), hex = [[0.014, 0], [0.007, 0.012], [-0.007, 0.012], [-0.014, 0], [-0.007, -0.012], [0.007, -0.012]];
  // the knot: two bights crossing and a lump between them
  torus(m, ROPE, add(kc, mul(kn, 0.012)), kt, [0, 1, 0], 0.03, hex, 14, { ry: 0.04, crease: 60 });
  torus(m, ROPE, add(kc, mul(kn, 0.024)), norm(add(kt, [0, 0.5, 0])), norm(add([0, 1, 0], mul(kt, -0.5))), 0.024, hex, 12, { ry: 0.034, crease: 60 });
  const ropeAt = add(kc, add(mul(kn, 0.03), [0, -0.036, 0]));
  // a ring of iron on the left hip, and on it the belfry's keys — two, each as long as a forearm
  const rPh = 62 * D, rc = add(bodyPt(rPh, 0.77, 0.06), [0, -0.02, 0]), rn = bodyN(rPh, 0.77), rt = norm(cross([0, 1, 0], rn));
  torus(m, IRON, add(rc, [0, 0.03, 0]), rn, [0, 1, 0], 0.016, sq(0.0052), 10, { crease: 50 });                         // the staple on the girdle
  torus(m, IRON, rc, rt, [0, 1, 0], 0.034, sq(0.0058), 16, { crease: 50 });
  for (const [k, tl] of [[-1, 0.2], [1, -0.12]]) {
    const key = new Mesh();
    torus(key, IRON, [0, -0.02, 0], [1, 0, 0], [0, 1, 0], 0.02, sq(0.0055), 12, { crease: 50 });                         // bow
    key.box(IRON, [-0.0065, -0.2, -0.0065], [0.0065, -0.038, 0.0065], { ch: 0.002 });                                     // stem
    key.box(IRON, [0.004, -0.2, -0.004], [0.038, -0.158, 0.004], { ch: 0.0015 }); key.box(IRON, [0.018, -0.172, -0.0045], [0.03, -0.158, 0.0045]);   // bit
    key.box(IRON, [-0.011, -0.062, -0.011], [0.011, -0.05, 0.011], { ch: 0.003 });                                        // collar
    m.add(key, X(T(...add(add(rc, [0, -0.034, 0]), mul(rn, 0.008 + k * 0.007))), new Float64Array([rt[0], rt[1], rt[2], 0, 0, 1, 0, 0, rn[0], rn[1], rn[2], 0, 0, 0, 0, 1]), RZ(tl), RY(k * 0.5)));
  }
  return { mesh: m, ropeAt };
}

/* ───────────────────────────── limbs ───────────────────────────── */

/** What lies on top of a shoulder (for +X): the frame of a cap over it. N: up and out, A: from the neck outward and down, B: forward; C: on the crown of the sleeve. */
function capFrame(Sh) { const N = norm([0.42, 0.9, 0.06]), A = norm(sub([1, 0, 0], mul(N, N[0]))), B = cross(A, N); return { N, A, B, C: add(Sh, mul(N, 0.182)) }; }
/**
 * The shoulder plate (right; built for +X): one dished sheet of iron as broad as a shield where the beam is carried, its inner
 * edge turned up in a flange so the beam cannot roll in against the head.
 */
function shoulderPlate(Sh) {
  const m = new Mesh(), { N, A, B, C } = capFrame(Sh), R = 0.252, sag = (a, b) => R - Math.sqrt(Math.max(4e-3, R * R - a * a - 0.85 * b * b));
  const P = (a, b, lift = 0) => add(C, add(add(mul(A, a), mul(B, b)), mul(N, lift - sag(a, b))));
  const g = (u, v) => { const [x, y] = disc(u, v); return P(0.035 + 0.225 * x, 0.245 * y * (1 - 0.1 * x)); };
  const sh = plate(m, g, 12, 12, 0.013, { rim: 0.0115 }), nAt = (k) => norm(sub(sh.P[k], sh.Q[k]));
  for (let k = 0; k < 11; k++) { const a = (k + 0.5) / 11 * TAU, u = 0.5 + 0.41 * Math.cos(a), v = 0.5 + 0.41 * Math.sin(a), kk = Math.round(v * 12) * sh.w + Math.round(u * 12); if (Math.cos(a) < -0.75) continue; stud(m, add(sh.P[kk], mul(nAt(kk), 0.002)), nAt(kk), 0.0155); }
  // the flange: stands from the plate's inner edge in a long low arc
  const Hd = norm([0.2, 1, 0.02]), fl = (u, v) => { const b = mix(-0.2, 0.2, u), h = 0.118 * Math.max(0, 1 - (2 * u - 1) ** 2) ** 0.4; return add(P(-0.13 - 0.03 * (1 - (2 * u - 1) ** 2), b, 0.004), add(mul(Hd, h * v), mul(A, 0.034 * v * v))); };
  const sf = plate(m, fl, 14, 4, 0.012, { rim: 0.0105, flip: true });
  for (const u of [0.2, 0.4, 0.6, 0.8]) { const kk = 1 * sf.w + Math.round(u * 14), n = norm(sub(sf.P[kk], sf.Q[kk])); stud(m, add(sf.P[kk], mul(n, 0.002)), n, 0.0125); }
  return m;
}
/** The left shoulder (built for +X) carries the rope: a porter's pad of thick hide, stitched round and bound with two straps of iron. */
function shoulderPad(Sh) {
  const m = new Mesh(), { N, A, B, C } = capFrame(Sh), R = 0.205, sag = (a, b) => R - Math.sqrt(Math.max(3e-3, R * R - a * a - 0.9 * b * b));
  const P = (a, b, lift = 0) => add(C, add(add(mul(A, a), mul(B, b)), mul(N, lift - sag(a, b) - 0.012)));
  const g = (u, v) => { const [x, y] = disc(u, v); return P(0.03 + 0.148 * x, 0.166 * y * (1 - 0.08 * x), 0.006); };
  const sh = plate(m, g, 12, 12, 0.024, { mat: HIDE, rim: 0.011, crease: 50 }), nAt = (u, v) => { const k = Math.round(v * 12) * sh.w + Math.round(u * 12); return norm(sub(sh.P[k], sh.Q[k])); };
  for (let k = 0; k < 20; k++) { const at = (a) => { const u = 0.5 + 0.385 * Math.cos(a), v = 0.5 + 0.385 * Math.sin(a); return [g(u, v), nAt(u, v)]; }, [p0, n0] = at(k / 20 * TAU), [p1, n1] = at((k + 0.58) / 20 * TAU); bead(m, ROPE, [p0, p1], [n0, n1], 0.0042, { seg: 4, lift: 0.004 }); }       // the stitching: cord, a finger long
  for (const b0 of [-0.066, 0.066]) {
    const st = plate(m, (u, v) => P(mix(-0.1, 0.165, u), b0 + (v - 0.5) * 0.034, 0.0125), 8, 1, 0.006, { rim: 0.003 });
    for (const u of [0.06, 0.94]) { const k = Math.round(u * 8), n = norm(sub(st.P[k], st.Q[k])), c = lerp(st.P[k], st.P[k + st.w], 0.5); stud(m, add(c, mul(n, 0.001)), n, 0.0105); }
  }
  return m;
}

/** One arm for +X: { upper, elbow, fore } meshes in the figure frame. */
function arm(Sh, El, Wr, o = {}) {
  const U = new Mesh(), E = new Mesh(), F = new Mesh(), dU = norm(sub(El, Sh)), dF = norm(sub(Wr, El)), out = norm([1, -0.1, -0.25]), Ue = add(El, mul(dU, -0.05));
  // the coat's sleeve: quilted along the arm, ending in a bound edge above the elbow
  ribTube(U, QUILT, 16, Sh, Ue, out, [[-0.2, 0.05, 0.055, 2.1, 0], [-0.15, 0.094, 0.1, 2.1, 0.3], [-0.06, 0.126, 0.132, 2.1, 0.8], [0.05, 0.138, 0.144, 2.1], [0.3, 0.137, 0.143, 2.1], [0.6, 0.128, 0.132, 2.1], [0.85, 0.119, 0.123, 2.1], [0.97, 0.115, 0.119, 2.1], [1, 0.105, 0.109, 2.1, 0]], 0.0085);
  band(U, HIDE, Sh, Ue, out, 0.985, 0.114, 0.118, 0.03, 0.007, { N: 24 });
  // over it the habit's own sleeve: short and wide, a cape over the head of the arm, its hem hanging uneven (the wool's whole cloth, by its own UVs)
  { const fr = limbFrame(sub(Ue, Sh), out), L = len(sub(Ue, Sh)), N = 44, phs = angles(N), hemT = (ph) => 0.41 + 0.035 * Math.cos(3 * ph + 0.5) + 0.018 * Math.cos(7 * ph + 2);
    const prof = lin1([[0, 0.004], [0.05, 0.06], [0.13, 0.112], [0.27, 0.152], [0.43, 0.168], [0.55, 0.173], [0.68, 0.178], [0.82, 0.184], [0.92, 0.188], [1, 0.192]]);          // from the crown to the hem → radius
    const capPt = (ph, f, off = 0) => { const t = mix(-0.27, hemT(ph), f), gf = smooth(0.25, 1, f), rr = (prof(f)[0] + off) * (1 + 0.085 * gf * (Math.abs(Math.sin(3.5 * ph + 0.4)) ** 0.7 - 0.62) + 0.02 * gf * Math.cos(11 * ph)), q = secPt(ph, rr, rr * 1.04, 2.1); return place(add(Sh, mul(fr.Y, t * L)), fr, q[0], q[1]); };
    const fs = [0, 0.05, 0.13, 0.27, 0.43, 0.55, 0.68, 0.82, 0.92, 1], rings = [...fs.map((f) => phs.map((ph) => capPt(ph, f))), phs.map((ph) => capPt(ph, 1, -0.016)), phs.map((ph) => capPt(ph, 0.88, -0.02))], vs = [...fs.map((f) => wv(0.05 + 0.9 * f)), 0.61, 0.63];
    U.loft(WOOL, rings, { uvf: (j, k) => [k / N * 3, vs[j]], capStart: false, capEnd: false, crease: 70 });
    for (let k = 0; k < 26; k++) { const a0 = k / 26 * TAU, a1 = (k + 0.6) / 26 * TAU, nrm = (ph) => norm(sub(capPt(ph, 0.93, 0.01), capPt(ph, 0.93, 0))); bead(U, ROPE, [capPt(a0, 0.93, 0.002), capPt(a1, 0.93, 0.002)], [nrm(a0), nrm(a1)], 0.0036, { seg: 4, lift: 0.002 }); }       // the hem, sewn with cord
    for (const [mat, deg, f0, dph, df, rot] of o.patches || []) patchOn(U, mat, (ph, f, off) => capPt(ph, clamp(f, 0.08, 0.97), off), deg * D, f0, dph, df, rot); }
  // under it the arm is bound in rag
  limbTube(U, RAG, 16, add(El, mul(dU, -0.09)), add(El, mul(dU, 0.0)), out, [[0, 0.102, 0.106, 2.1], [1, 0.098, 0.102, 2.1]], { crease: 40 });
  // the elbow: a cop of boiled hide, strapped
  { const pe = norm(mul(add(norm(sub(Sh, El)), norm(sub(Wr, El))), -1)); let pn = norm(cross(sub(Sh, El), sub(Wr, El))); if (dot(pn, [1, 0, 0.7]) < 0) pn = mul(pn, -1); const px = norm(cross(pn, pe)), rings = [];
    for (const t of [-1, -0.82, -0.5, -0.1, 0.3, 0.62, 0.86, 1]) { const rr = Math.sqrt(Math.max(0, 1 - (t * 0.98) ** 2)) ** 0.9, c = add(El, mul(pe, t * 0.098 + 0.012)); rings.push(Array.from({ length: 14 }, (_, i) => { const al = i / 14 * TAU, k = 0.112 * rr; return add(c, add(mul(px, Math.cos(al) * k), mul(pn, Math.sin(al) * k))); })); }
    E.loft(RAG, rings, { uv: BOX, capStart: true, capEnd: true, crease: 30 });
    const cap = (u, v) => { const a = (u - 0.5) * 2.3, b = (v - 0.5) * 2.1, r = 0.119; return add(El, add(add(mul(pe, r * Math.cos(a) * Math.cos(b) + 0.014), mul(px, r * Math.sin(a) * Math.cos(b))), mul(pn, r * Math.sin(b)))); };
    plate(E, cap, 8, 6, 0.012, { mat: HIDE, rim: 0.006, crease: 34 }); stud(E, add(El, mul(pe, 0.136)), pe, 0.015); }
  // the forearm: rag, then two splints of iron as long as the forearm, strapped on
  const A = add(El, mul(dF, 0.05)), B = add(Wr, mul(dF, -0.012)), sec = (t) => [mix(0.114, 0.083, t), mix(0.108, 0.078, t)];
  limbTube(F, RAG, 18, A, B, out, [[-0.02, 0.108, 0.103, 2.1], [0.2, 0.115, 0.109, 2.1], [0.6, 0.101, 0.095, 2.1], [1, 0.083, 0.078, 2.1]], { crease: 40 });
  for (const t of [0.08, 0.3, 0.52, 0.74, 0.93]) band(F, RAG, A, B, out, t, sec(t)[0], sec(t)[1], 0.07, 0.0045, { N: 16 });       // the rag's turns
  const fr = limbFrame(dF, out), L = len(sub(B, A));
  for (const [a0, a1] of [[-60, 60], [120, 240]]) {       // outer splint (over the back of the arm) and inner
    const g = (u, v) => { const t = mix(0.05, 0.9, v), ph = (mix(a0, a1, u) + 90) * D, sc = sec(t), rg = 0.009 * Math.max(0, 1 - Math.abs(u - 0.5) / 0.14), q = secPt(ph, sc[0] + 0.012 + rg, sc[1] + 0.012 + rg, 2.1); return place(add(A, mul(fr.Y, t * L)), fr, q[0], q[1]); };
    const sh = plate(F, g, 8, 7, 0.0095, { rim: 0.007 });
    for (const [u, v] of [[0.2, 0.07], [0.8, 0.07], [0.2, 0.93], [0.8, 0.93]]) { const k = Math.round(v * 7) * sh.w + Math.round(u * 8), n = norm(sub(sh.P[k], sh.Q[k])); stud(F, add(sh.P[k], mul(n, 0.0015)), n, 0.0105); }
  }
  for (const t of [0.24, 0.72]) {       // the straps that hold them, each with its buckle on the back of the arm
    band(F, HIDE, A, B, out, t, sec(t)[0] + 0.024, sec(t)[1] + 0.024, 0.034, 0.006, { N: 22 });
    const q = secPt(90 * D, sec(t)[0] + 0.032, sec(t)[1] + 0.032, 2.1), c = place(add(A, mul(fr.Y, t * L)), fr, q[0], q[1]), bk = new Mesh();
    torus(bk, IRON, [0, 0, 0], [0, 1, 0], [0, 0, 1], 0.022, sq(0.0042), 4, { ry: 0.017, crease: 60 }); bk.box(IRON, [-0.003, -0.0035, -0.016], [0.004, 0.0035, 0.016]);
    F.add(bk, new Float64Array([fr.X[0], fr.X[1], fr.X[2], 0, fr.Y[0], fr.Y[1], fr.Y[2], 0, fr.Z[0], fr.Z[1], fr.Z[2], 0, c[0], c[1], c[2], 1]));
  }
  // the mitt's cuff
  limbTube(F, HIDE, 18, add(Wr, mul(dF, -0.09)), add(Wr, mul(dF, 0.018)), out, [[0, 0.092, 0.087, 2.1], [0.08, 0.1, 0.094, 2.1], [0.2, 0.098, 0.092, 2.1], [1, 0.07, 0.061, 2.1]], { crease: 30 });
  return { upper: U, elbow: E, fore: F };
}

/** One leg for +X: { thigh, knee, shin, foot } meshes, and what the rig needs to know of it. */
function leg(Hp, Kn, An) {
  const Th = new Mesh(), Kc = new Mesh(), Sn = new Mesh(), Ft = new Mesh(), yaw = TOE_OUT, front = [Math.sin(yaw * 0.7), 0, Math.cos(yaw * 0.7)];
  // breeches of the same quilting, bagged at the knee
  ribTube(Th, QUILT, 10, lerp(Hp, Kn, -0.08), lerp(Hp, Kn, 0.94), front, [[0, 0.142, 0.13, 2.15, 0.5], [0.3, 0.146, 0.136, 2.15], [0.7, 0.13, 0.128, 2.15], [0.93, 0.118, 0.12, 2.1], [1, 0.1, 0.104, 2.1, 0]], 0.015);
  // the knee: an iron cop the size of a helmet, on a strap
  { const rings = [], cy = Math.cos(yaw * 0.7), sy = Math.sin(yaw * 0.7);
    for (const t of [-1, -0.86, -0.6, -0.25, 0.1, 0.45, 0.75, 0.93, 1]) { const rr = Math.sqrt(Math.max(0, 1 - (t * 0.985) ** 2)) ** 0.9; rings.push(angles(16).map((ph) => { const q = secPt(ph, 0.104 * rr, 0.108 * rr, 2.1); return [Kn[0] + q[0] * cy + q[1] * sy, Kn[1] + t * 0.098, Kn[2] + 0.004 - q[0] * sy + q[1] * cy]; })); }
    Kc.loft(RAG, rings, { uv: BOX, capStart: true, capEnd: true, crease: 26 });
    const side = [front[2], 0, -front[0]], g = (u, v) => { const a = (u - 0.5) * 2.5, b = (v - 0.5) * 2.2, r = 0.122 + 0.016 * Math.max(0, 1 - Math.abs(u - 0.5) / 0.12); return add(Kn, add(add(mul(front, r * Math.cos(a) * Math.cos(b) + 0.012), mul(side, r * 0.96 * Math.sin(a) * Math.cos(b))), [0, r * 1.02 * Math.sin(b), 0])); };
    const sh = plate(Kc, g, 10, 8, 0.011, { rim: 0.008 }); void sh;
    stud(Kc, add(Kn, mul(front, 0.153)), front, 0.016);
    band(Kc, HIDE, add(Kn, [0, -0.05, 0]), add(Kn, [0, 0.05, 0]), front, 0.5, 0.112, 0.114, 0.034, 0.006, { N: 20 }); }
  // the shin: rag to the ankle, an iron plate before it, strapped
  const A = [Kn[0], Kn[1] - 0.07, Kn[2]], sec = (t) => [mix(0.102, 0.078, t ** 0.8), mix(0.11, 0.084, t ** 0.8)];
  limbTube(Sn, RAG, 20, A, An, front, [[-0.04, 0.1, 0.106, 2.1], [0.25, 0.108, 0.118, 2.1, 0, 0, 0.8, 0, -0.012], [0.7, 0.088, 0.094, 2.1], [1.02, 0.08, 0.086, 2.1]], { crease: 40 });
  for (const t of [0.1, 0.32, 0.54, 0.76, 0.95]) band(Sn, RAG, A, An, front, t, sec(t)[0] + 0.004, sec(t)[1] + 0.006, 0.062, 0.0045, { N: 16 });
  const fr = limbFrame(sub(An, A), front), L = len(sub(An, A));
  { const g = (u, v) => { const t = mix(0.03, 0.9, v), ph = mix(-66, 66, u) * D, s = sec(t), ridge = 0.012 * Math.max(0, 1 - Math.abs(u - 0.5) / 0.12), q = secPt(ph, s[0] + 0.016 + ridge, s[1] + 0.018 + ridge, 2.1); return place(add(A, mul(fr.Y, t * L)), fr, q[0], q[1]); };
    const sh = plate(Sn, g, 10, 8, 0.0095, { rim: 0.007 });
    for (const [u, v] of [[0.14, 0.07], [0.86, 0.07], [0.12, 0.5], [0.88, 0.5], [0.16, 0.93], [0.84, 0.93]]) { const k = Math.round(v * 8) * sh.w + Math.round(u * 10), n = norm(sub(sh.P[k], sh.Q[k])); stud(Sn, add(sh.P[k], mul(n, 0.0015)), n, 0.0105); } }
  for (const t of [0.22, 0.68]) band(Sn, HIDE, A, An, front, t, sec(t)[0] + 0.03, sec(t)[1] + 0.032, 0.036, 0.006, { N: 22 });       // the straps that hold it
  // the boot: a thick sole, a hide upper, the toe capped in iron
  const heel = 0.118, toe = 0.31, FP = lin1([[-heel, 0.058, 0.08], [-0.08, 0.072, 0.118], [-0.02, 0.082, 0.14], [0.04, 0.086, 0.118], [0.11, 0.092, 0.09], [0.19, 0.094, 0.076], [0.25, 0.084, 0.068], [0.29, 0.06, 0.058], [toe, 0.02, 0.04]]);
  const fsec = (z, off = 0, y0 = 0.03) => { const [w, h] = FP(z), W = w + off, Hh = h + off, pts = [], n = 11; for (let i = 0; i < n; i++) { const a = PI * i / (n - 1); pts.push([W * Math.cos(a), y0 + Math.max(0, (Hh - y0) * Math.sin(a) ** 0.72), z]); } for (const t of [0.25, 0.5, 0.75]) pts.push([-W + 2 * W * t, y0 - 0.002, z]); return pts; };
  const foot = new Mesh();
  foot.loft(HIDE, [fsec(-heel, -0.014), fsec(-heel + 0.004), fsec(-0.08), fsec(-0.02), fsec(0.04), fsec(0.11), fsec(0.19), fsec(0.25), fsec(0.29), fsec(toe)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  // sole: a slab a finger thicker than the boot all round
  const sole = (z, off) => { const [w] = FP(z), W = w + off; return [[-W, 0, z], [W, 0, z], [W, 0.034, z], [-W, 0.034, z]]; };
  foot.loft(WOOD, [sole(-heel - 0.008, -0.016), sole(-heel, 0.008), sole(-0.02, 0.012), sole(0.11, 0.012), sole(0.25, 0.01), sole(toe - 0.004, 0.004), sole(toe + 0.012, -0.012)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  // toe cap and a strap over the instep
  foot.loft(IRON, [fsec(0.185, 0.004), fsec(0.2, 0.0075), fsec(0.25, 0.0075), fsec(0.29, 0.0075), fsec(toe, 0.0075), fsec(toe + 0.006, -0.01)], { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  foot.loft(HIDE, [fsec(0.03, 0.002), fsec(0.04, 0.008), fsec(0.085, 0.008), fsec(0.095, 0.002)], { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  for (const x of [-0.06, 0, 0.06]) stud(foot, [x, FP(0.245)[1] * Math.sqrt(Math.max(0.05, 1 - (x / 0.09) ** 2)) + 0.008, 0.245], [x * 3, 1, 0.2], 0.0085);
  // the ankle bound in rag above the boot's mouth
  Ft.add(foot, X(T(An[0], 0, An[2]), RY(yaw)));
  limbTube(Ft, HIDE, 16, [An[0], An[1] - 0.02, An[2]], [An[0], An[1] + 0.062, An[2]], front, [[0, 0.084, 0.092, 2.1], [0.7, 0.088, 0.096, 2.1], [1, 0.094, 0.102, 2.1]], { crease: 30 });
  return { thigh: Th, knee: Kc, shin: Sn, foot: Ft, info: { yaw, front, heel, toe } };
}

/** The work-mitt: the kit's mitten in hide with an iron bar across the knuckles, closed to grip. Hand frame, kit size. */
function mitt(thumbX) {
  const m = K.gauntletHand(HIDE, IRON, thumbX, GRIP_CURLS, false);
  // a strap across the back of the hand
  m.box(HIDE, [-0.049, 0.012, 0.0215], [0.049, 0.03, 0.0285], { ch: 0.003 });
  rivet(m, IRON, [thumbX * -0.03, 0.021, 0.0285], [0, 0, 1], 0.0052, { seg: 6 });
  return m;
}

/* ───────────────────────────── the clapper ───────────────────────────── */

/**
 * What it rang, in the weapon frame: an oak beam bound with iron, and on its end the clapper's ball — bronze, the size
 * of a barrel, with its flight still on it. The origin is where the right hand closes; the left closes G2 further down.
 * Returns { mesh, info: { length, guard, pommel, grip2 }, tailAt: where the rope's tail is tied }.
 */
function clapper() {
  const m = new Mesh(), G2 = 0.52, BUTT = -0.66, NECK = 0.3, HR = 0.165, HL = 0.4, hr = 0.0305;
  // the beam: round and worn where the hands go, squared and chamfered between them and the head
  const oct = (y, a, b = a, k = 0.3) => { const c = a * k, d = b * k; return [[a - c, y, b], [-a + c, y, b], [-a, y, b - d], [-a, y, -b + d], [-a + c, y, -b], [a - c, y, -b], [a, y, -b + d], [a, y, b - d]]; };
  const round = (y, r) => oct(y, r, r, 0.42);
  m.loft(WOOD, [round(BUTT + 0.02, hr * 0.9), round(BUTT + 0.05, hr * 1.12), round(-G2 - 0.105, hr * 1.1), round(-G2 - 0.085, hr), round(-G2 + 0.085, hr), round(-G2 + 0.125, hr * 1.1),
    round(-0.125, hr * 1.1), round(-0.085, hr), round(0.085, hr), round(0.115, hr * 1.14), oct(0.15, 0.042, 0.037), oct(0.22, 0.047, 0.041), oct(NECK - 0.03, 0.05, 0.043), oct(NECK + 0.1, 0.05, 0.043)], { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  // where the hands go the beam is served with cord
  for (const y0 of [0, -G2]) { const pts = []; for (let i = 0; i <= 150; i++) { const s = i / 150, a = s * 15 * TAU; pts.push([Math.cos(a) * (hr + 0.0028), y0 - 0.078 + s * 0.156, Math.sin(a) * (hr + 0.0028)]); } rope(m, ROPE, pts, 0.0052, { seg: 5, pitch: 7 }); }
  // iron hoops shrunk on the beam, and two straps running down it from the head, nailed
  for (const [y, a, b] of [[0.15, 0.042, 0.037], [-0.26, hr * 1.1 + 0.001, hr * 1.1 + 0.001]]) m.loft(IRON, [oct(y - 0.022, a + 0.001, b + 0.001), oct(y - 0.018, a + 0.0085, b + 0.0085), oct(y + 0.018, a + 0.0085, b + 0.0085), oct(y + 0.022, a + 0.001, b + 0.001)], { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  for (const sd of [-1, 1]) {
    const wAt = (y) => (y < 0.15 ? 0.042 : y < 0.22 ? mix(0.042, 0.047, (y - 0.15) / 0.07) : mix(0.047, 0.05, clamp((y - 0.22) / (NECK - 0.25)))), st = new Mesh();
    st.loft(IRON, [0.176, 0.2, 0.235, 0.27, NECK + 0.02].map((y, i) => { const x = sd * (wAt(y) + 0.0012), w = i === 0 ? 0.008 : 0.017, t = 0.0075; return [[x, y, -w], [x + sd * t, y, -w * 0.7], [x + sd * t, y, w * 0.7], [x, y, w]]; }), { uv: BOX, capStart: true, capEnd: true, crease: 26 });
    m.add(st); for (const y of [0.2, 0.245]) rivet(m, IRON, [sd * (wAt(y) + 0.008), y, 0], [sd, 0, 0], 0.0078, { seg: 6 });
  }
  // the socket: an iron cup the ball's stem is wedged into, with four cheeks gripping the ball
  m.lathe(IRON, [[0.05, NECK - 0.035], [0.066, NECK - 0.03], [0.072, NECK - 0.005], [0.07, NECK + 0.03], [0.082, NECK + 0.06], [0.064, NECK + 0.064], [0.05, NECK + 0.04]], { seg: 16, uv: BOX, crease: 30 });
  // the ball: a pear of bronze, heaviest two thirds out, with the flight (the stub that swings past the bell's lip) at its end
  const prof = spline1([[0, 0.058], [0.05, 0.07], [0.12, 0.104], [0.2, 0.142], [0.29, 0.168], [0.36, HR], [0.43, 0.168], [0.5, 0.142], [0.56, 0.104], [0.6, 0.076], [0.635, 0.062], [0.7, 0.06], [0.76, 0.064], [0.8, 0.058], [0.83, 0.04]]);
  const y0 = NECK + 0.03, ky = HL / 0.6, hs = [0, 0.05, 0.12, 0.2, 0.29, 0.36, 0.43, 0.5, 0.56, 0.6, 0.635, 0.7, 0.76, 0.8, 0.83], PH = angles(36);
  // not a turned thing: cast in a pit and beaten on ever since — flats where it has struck, one side, and a general unroundness
  const dent = (ph, h) => 1 - 0.07 * Math.max(0, Math.cos(ph - 0.3)) ** 6 * smooth(0.16, 0.34, h) * smooth(0.56, 0.42, h) - 0.045 * Math.max(0, Math.cos(ph - 3.5)) ** 10 * smooth(0.2, 0.36, h) * smooth(0.55, 0.4, h) + 0.012 * Math.cos(3 * ph + h * 9);
  m.loft(BRONZE, [...hs.map((h) => PH.map((ph) => { const r = prof(h)[0] * dent(ph, h); return [Math.sin(ph) * r, y0 + h * ky, Math.cos(ph) * r]; })), PH.map(() => [0, y0 + 0.838 * ky, 0])], { uv: BOX, capStart: true, capEnd: false, crease: 34 });
  const tip = y0 + 0.838 * ky;
  // two cast wires round its waist, either side of the striking band
  for (const h of [0.235, 0.485, 0.598]) { const pts = PH.map((ph) => { const r = prof(h)[0] * dent(ph, h) + 0.0008; return [Math.sin(ph) * r, y0 + h * ky, Math.cos(ph) * r]; }); bead(m, BRONZE, pts, pts.map((p) => [p[0], 0, p[2]]), h > 0.55 ? 0.005 : 0.0062, { loop: true, seg: 5 }); }
  // the founder's band, as on the bell it hung in: a row of raised lozenges beyond the striking band
  for (let k = 0; k < 18; k++) { const ph = (k + 0.5) / 18 * TAU, h = 0.542, r = prof(h)[0] * dent(ph, h), sl = (prof(h + 0.01)[0] - prof(h - 0.01)[0]) / (0.02 * ky), nn = norm([Math.sin(ph), -sl, Math.cos(ph)]); fanPlate(m, BRONZE, [Math.sin(ph) * r, y0 + h * ky, Math.cos(ph) * r], nn, [0, 1, 0], 0.0105, { egg: 0.5, boss: 0.004, rim: 0.002, seg: 4 }); }
  for (let k = 0; k < 4; k++) {       // the cheeks
    const ph = (k + 0.5) / 4 * TAU, g = (u, v) => { const h = mix(0.0, 0.2, v), a = ph + (u - 0.5) * 0.5 * (1 - 0.55 * v), r = prof(h)[0] * dent(a, h) + 0.0035; return [Math.sin(a) * r, y0 + h * ky, Math.cos(a) * r]; };
    const sh = shell(m, IRON, 4, 5, g, 0.009, { crease: 30, ne: 0.02 }); const kk = 4 * sh.w + 2, n = norm(sub(sh.P[kk], sh.Q[kk])); stud(m, add(sh.P[kk], mul(n, 0.002)), n, 0.0125);
  }
  // the butt: an iron shoe and a ring for the rope
  m.lathe(IRON, [[0, BUTT - 0.012], [0.026, BUTT - 0.01], [0.037, BUTT + 0.004], [0.039, BUTT + 0.045], [0.034, BUTT + 0.05], [0.03, BUTT + 0.03]], { seg: 12, uv: BOX, crease: 30 });
  torus(m, IRON, [0, BUTT - 0.03, 0], [1, 0, 0], [0, 1, 0], 0.021, sq(0.0062), 12, { crease: 50 });
  return { mesh: m, info: { length: +tip.toFixed(4), guard: +(NECK + 0.03).toFixed(4), pommel: +(-(BUTT - 0.051)).toFixed(4), grip2: G2 }, tailAt: [0, BUTT - 0.048, 0] };
}

/* ───────────────────────────── hanging pieces ───────────────────────────── */

/** A few links of the chain it was kept on, the last one sprung open. Fixing point at the origin, hanging −Y. */
function chainDangle() {
  const m = new Mesh(), n = 5, pitch = 0.047; let y = -0.02;
  for (let k = 0; k < n; k++, y -= pitch) {
    if (k < n - 1) torus(m, IRON, [0, y, 0], k % 2 ? [0, 0, 1] : [1, 0, 0], [0, 1, 0], 0.0165, sq(0.0064), 12, { ry: 0.031, crease: 50 });
    else { const fr = []; for (let i = 0; i <= 12; i++) { const a = (-0.62 + i / 12 * 1.5) * PI, ca = Math.cos(a), sa = Math.sin(a); fr.push({ p: [ca * 0.0165, y + sa * 0.031, 0], n: norm([ca * 0.031, sa * 0.0165, 0]), b: [0, 0, 1] }); } m.sweep(IRON, sq(0.0064), fr, { closed: true, caps: true, uv: BOX, crease: 50 }); }
  }
  return { mesh: m, length: +(-(y + pitch) + 0.031).toFixed(4) };
}
/** A length of rope hanging from a knot or a ring, with a stopper knot and a frayed end. Fixing point at the origin, hanging −Y. */
function ropeDangle(L, r, sway = 0.012) {
  const m = new Mesh(), pts = []; for (let i = 0; i <= 16; i++) { const s = i / 16; pts.push([sway * Math.sin(s * 5), -s * L, sway * 0.6 * Math.sin(s * 3.3 + 1)]); }
  rope(m, ROPE, pts, r, { seg: 8 });
  const e = pts[pts.length - 1];
  m.loft(ROPE, [-1, -0.7, -0.2, 0.3, 0.75, 1].map((t) => angles(8).map((ph, i) => { const rr = Math.sqrt(Math.max(0.01, 1 - t * t)) * r * 2.1 * (1 + 0.12 * Math.cos(i * 2.2)); return [e[0] + Math.sin(ph) * rr, e[1] + 0.03 + t * r * 1.8, e[2] + Math.cos(ph) * rr]; })), { uv: BOX, capStart: true, capEnd: true, crease: 50 });
  for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; bead(m, ROPE, [[e[0] + Math.sin(a) * r * 0.5, e[1], e[2] + Math.cos(a) * r * 0.5], [e[0] + Math.sin(a) * r * 1.5, e[1] - r * 3.4, e[2] + Math.cos(a) * r * 1.5]], [[Math.sin(a), 0, Math.cos(a)], [Math.sin(a), 0, Math.cos(a)]], r * 0.34, { seg: 4 }); }
  return { mesh: m, length: +(L + r * 3.4).toFixed(4) };
}

/* ───────────────────────────── the rig ───────────────────────────── */

/**
 * Build the bell-ringer. Returns { parts: {name: Mesh (kit size, pivot at the origin)}, rig (kit size), J, clothMats, scale }.
 */
export function foeRig() {
  const parts = {}, put = (name, mesh, pivot) => { parts[name] = pivot ? mesh.transform(T(-pivot[0], -pivot[1], -pivot[2])) : mesh; };
  const SM = X(T(...WAIST), RX(STOOP), T(-WAIST[0], -WAIST[1], -WAIST[2]));        // the stoop, as a matrix

  const pel = pelvis(); put('pelvis', pel.mesh, J.hips);
  const tor = torso(); tor.mesh.transform(SM); put('torso', tor.mesh, J.waist);

  // the head: the bell bowed forward, sunk in the cowl; the neck under it wound in the cowl's cloth
  const head = new Mesh(), HM = X(T(...J.neck), RX(BELL_TILT), T(0, -0.02, 0));
  head.add(bellHelm(), HM);
  { const nk = new Mesh(); nk.loft(WOOL2, [[0.1, 0.1], [0.04, 0.114], [-0.02, 0.124], [-0.07, 0.132]].map(([y, r], j) => angles(16).map((ph, i) => { const rr = r * (1 + 0.07 * Math.cos(5 * ph + j)); return [Math.sin(ph) * rr, y, Math.cos(ph) * rr]; })), { uv: BOX, capStart: true, capEnd: true, crease: 46 }); head.add(nk, HM); }
  put('head', head, J.neck);

  // arms: built for +X at the rest joints
  const aL = arm(J.shL, J.elL, J.wrL, { patches: [[SACK, 50, 0.66, 0.44, 0.14, 0.15]] }), aR = arm(J.shL, J.elL, J.wrL, { patches: [[DARK2, 38, 0.76, 0.36, 0.1, -0.2], [SACK, -80, 0.62, 0.3, 0.12, 0.3]] }), M = S(-1, 1, 1), mir = (mesh) => new Mesh().add(mesh, M);
  const lg = leg(J.hipL, J.knL, J.anL);
  put('pauldronL', shoulderPad(J.shL), J.shL); put('pauldronR', mir(shoulderPlate(J.shL)), J.shR);
  for (const [nm, mesh, piv, other] of [['upper', aL.upper, 'sh', aR.upper], ['elbow', aL.elbow, 'el'], ['fore', aL.fore, 'el'], ['thigh', lg.thigh, 'hip'], ['knee', lg.knee, 'kn'], ['shin', lg.shin, 'kn'], ['foot', lg.foot, 'an']]) {
    put(nm + 'R', mir(other || mesh), J[piv + 'R']); put(nm + 'L', mesh, J[piv + 'L']);
  }
  const hand = (thumbX) => mitt(thumbX).transform(S(HAND));
  put('handL', hand(1)); put('handR', hand(-1));
  const cl = clapper(); put('weapon', cl.mesh);
  const chain = chainDangle(), rope1 = ropeDangle(0.34, 0.0165), tail = ropeDangle(0.26, 0.013, 0.008);
  put('chain', chain.mesh); put('rope', rope1.mesh); put('tail', tail.mesh);

  // ── skeleton description
  const bendArm = (sh, el, wr) => { const c = sub(wr, sh), t = dot(sub(el, sh), c) / dot(c, c); return norm(sub(el, add(sh, mul(c, t)))); };
  const frames = {}, kneeFront = (sx) => [sx * lg.info.front[0], 0, lg.info.front[2]];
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
    { name: 'weapon', frame: 'weapon', parent: 'handR' },
  ].map((p) => ({ ...p, mesh: 'ringer/' + p.name }));
  const top = (name) => { const q = list.find((e) => e.name === name); return parts[name].bounds().hi[1] + J[q.pivot][1]; };

  // where the cloth hangs: the skirts of the habit, before and behind, from under the girdle (over the hips the coat's own skirts show)
  const rel = (p, piv) => sub(p, piv), under = (deg) => rel(bodyPt(deg * D, 0.772, 0.034), J.hips);
  const cape = { part: 'pelvis', mat: WOOL, anchors: [122, 137, 152, 166, 180, 194, 208, 223, 238].map(under), length: 0.6, width: 0.66 };
  const tabard = { part: 'pelvis', mat: 'ringerapron', anchors: [-36, -18, 0, 18, 36].map(under), length: 0.5, width: 0.4 };
  const xfS = (p) => rotX(p, WAIST, STOOP);
  const rig = {
    scale: 1, height: top('head'), heightAll: top('torso'),
    joints: Object.fromEntries(['hips', 'waist', 'neck', 'shR', 'shL', 'elR', 'elL', 'wrR', 'wrL', 'hipR', 'hipL', 'knR', 'knL', 'anR', 'anL'].map((k) => [k, J[k]])),
    len: { upper: UPPER, fore: FORE, thigh: THIGH, shin: SHIN, ankle: J.anL[1], footLen: lg.info.heel + lg.info.toe, footHeel: lg.info.heel },
    frames, parts: list,
    footYaw: { L: lg.info.yaw, R: -lg.info.yaw },
    hand: { grip: mul(GRIP_CENTRE, HAND), axis: [-1, 0, 0], axisR: [-1, 0, 0], axisL: [1, 0, 0], knuckle: [0, 1, 0], back: [0, 0, 1], curls: GRIP_CURLS },
    weapon: cl.info,
    cloth: { cape, tabard },
    dangles: [
      { name: 'chain', mesh: 'ringer/chain', part: 'torso', pivot: rel(xfS(add(tor.stapleAt, [0, -0.022, 0])), J.waist), length: chain.length },
      { name: 'rope', mesh: 'ringer/rope', part: 'pelvis', pivot: rel(pel.ropeAt, J.hips), length: rope1.length },
      { name: 'tail', mesh: 'ringer/tail', part: 'weapon', pivot: cl.tailAt, length: tail.length },
    ],
  };
  return { parts, rig, J, clothMats: [WOOL, 'ringerapron'], scale: RINGER_SCALE };
}
