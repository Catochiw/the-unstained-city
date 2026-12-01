// The Keeper of the Gate (门卫) as rigid armour parts for the runtime's IK rig, with the description of its skeleton.
//
// It stands in the dark passage of the twin-tower gate, and it is made the way the gate is made. Squat and broad: a barrel
// of a body bound in iron hoops, short thick legs, enormous shoulders — a wall with a helm on it. On each shoulder stands
// a half-round battlemented turret, and between them, sunk to its chin in a collar, a great barrel helm whose face is a
// gateway shut by a portcullis: square bars whose points all but touch the sill, a dull fire behind them. In the middle
// of its breast is a lock, and the same fire shows through the keyhole. Hammered iron gone brown-black, rubbed grey on every arris; studs,
// keys and knocker of dull latten. On its left arm it carries a leaf of the gate itself — oak boards once limewashed,
// three strap hinges torn from their pins, a wicket with a grille, a ring knocker hanging from a bell — and in its right
// hand a mace whose head is the clapper of a bell. The ring of the gate's keys hangs at its hip.
//
// Frames. The figure stands on y = 0 at the origin and faces +Z; its right (mace) hand is on −X. Sides are named by its
// own hands: R = −X, L = +X. Body parts are stored in the rest pose of the figure frame, translated so their pivot joint is
// at the origin; hands in the hand frame (wrist at the origin, fingers +Y, back of the hand +Z); the mace in the weapon frame
// (grip at the origin, head +Y, two of its flanges toward ±X); the door in the LEFT hand's frame (part `offhand`: its
// face toward +Z, its height along the hand's X, the handle through the closed fist); the keys in their own frame (fixing
// point at the origin, hanging toward −Y). Everything here is at the kit's canonical size (an ordinary man);
// gen/foes/build.js scales by `scale`.
import { Mesh, F_UV } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, mix, clamp, smooth, RNG, T, S, RX, RY, RZ, X, PI, TAU, DEG } from '../lib/math.js';
import { BOX, lin1, spline1, secPt, angles, limbFrame, place, limbTube, bentTube, shell, bead, rivet, surfBar, fanPlate, surfNormal, ik2 } from '../kit/statue-lib.js';
import { _parts as K } from '../kit/statue.js';
import { GRIP_CURLS, GRIP_CENTRE } from '../actors/items.js';

const D = DEG;
export const SCALE = 1.3;
const IRON = 'gateiron', STRAP = 'gatestrap', BRASS = 'gatebrass', MAIL = 'wardmail', OAK = 'gateoak', WASH = 'gatewash', HIDE = 'gauntleather', BAR = 'blackmatte', PAD = 'grip_brown';
// proportions against the kit's ordinary man
const LEG_Y = 0.76, LEG_XZ = 1.46, FOOT = 1.15, DY = 0.96 * (LEG_Y - 1);       // short thick legs: everything above the hips comes down by −DY
const ARM = 1.06, ARM_FAT = 1.4, FORE_FAT = 1.18, HAND = 1.36, STOOP = 4 * D, HELM = 1.24, HEAD_TILT = 4 * D;
const NECK_Y = 1.522, WAIST_Y = 1.075;                          // no neck: the helm stands between the shoulders
const WAIST = [0, WAIST_Y + DY, 0.008];
const wrapPh = (ph) => { ph = ((ph % TAU) + TAU) % TAU; return ph > PI ? ph - TAU : ph; };
const rotX = (p, c, a) => { const y = p[1] - c[1], z = p[2] - c[2], cs = Math.cos(a), sn = Math.sin(a); return [p[0], c[1] + y * cs - z * sn, c[2] + y * sn + z * cs]; };
/** From the body as it is drawn (kit heights) to the rest pose: down with the short legs, then stooped a little about the waist. */
const lift = (p) => rotX([p[0], p[1] + DY, p[2]], WAIST, STOOP);
const rows = (ys) => (v) => { const t = clamp(v) * (ys.length - 1), i = Math.min(ys.length - 2, Math.floor(t)); return mix(ys[i], ys[i + 1], t - i); };

/* ───────────────────────────── the barrel ───────────────────────────── */

// half width, half depth and centre (z) of the body at height y (kit heights): no waist — a cask from the belt to the collar
const BODY = lin1([[0.985, 0.25, 0.206, 0.006], [1.02, 0.2555, 0.2145, 0.008], [1.06, 0.26, 0.222, 0.01], [1.105, 0.2655, 0.2285, 0.013], [1.15, 0.27, 0.234, 0.016], [1.2, 0.2735, 0.2352, 0.018], [1.25, 0.276, 0.234, 0.02], [1.3, 0.2775, 0.2305, 0.02], [1.35, 0.278, 0.224, 0.02],
  [1.4, 0.2772, 0.215, 0.017], [1.44, 0.274, 0.204, 0.014], [1.47, 0.264, 0.196, 0.011], [1.5, 0.244, 0.19, 0.008], [1.53, 0.214, 0.186, 0.005], [1.558, 0.184, 0.184, 0.004]]);
const EXP = 2.5;
const bodyPt = (ph, y, off = 0) => { const [a, b, zc] = BODY(y), q = secPt(ph, a + off, b + off, EXP); return [q[0], y, q[1] + zc]; };
const bodyN = (ph, y, off = 0) => { const g = (a, yy) => bodyPt(a, yy, off), p = g(ph, y); return surfNormal(g, ph, y, 2e-3, [p[0], 0, p[2] - 0.01]); };
/** The front of the barrel as a height field z(x, y). */
const frontZ = (x, y, off = 0) => { const [a, b, zc] = BODY(y), t = Math.min(0.985, Math.abs(x) / (a + off)); return zc + (b + off) * (1 - t ** EXP) ** (1 / EXP); };
// the skirt of plates below the belt, flaring over the thighs
const SKIRT = lin1([[0.8, 0.322, 0.286, 0.01], [0.9, 0.292, 0.25, 0.008], [0.985, 0.262, 0.216, 0.006], [1.04, 0.256, 0.212, 0.006]]);
const skirtPt = (ph, y, off = 0) => { const [a, b, zc] = SKIRT(y), q = secPt(ph, a + off, b + off, EXP); return [q[0], y, q[1] + zc]; };
const skirtN = (ph, y, off = 0) => { const g = (a, yy) => skirtPt(a, yy, off), p = g(ph, y); return surfNormal(g, ph, y, 2e-3, [p[0], 0, p[2]]); };

/** A ring about centre c in the plane of unit vectors Xa, Ya (radii rx, o.ry); prof: its section [[radial, axial], …]. */
function torus(m, mat, c, Xa, Ya, rx, prof, seg = 40, o = {}) {
  const Za = cross(Xa, Ya), ry = o.ry ?? rx, fr = [];
  for (let i = 0; i < seg; i++) { const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a); fr.push({ p: add(c, add(mul(Xa, ca * rx), mul(Ya, sa * ry))), n: norm(add(mul(Xa, ca * ry), mul(Ya, sa * rx))), b: Za }); }
  m.sweep(mat, prof, fr, { closed: true, loop: true, uv: BOX, crease: o.crease ?? 34 });
}
const SQ = (r) => [[r, -r], [r, r], [-r, r], [-r, -r]];
/** A head standing on a surface at p (outward normal n): rings [radius, height] as fractions of r and h, closed over the last. */
function head(m, mat, p, n, r, h, seg, prof, a0 = 0) {
  n = norm(n); let x = cross(n, [0, 1, 0]); if (len(x) < 1e-3) x = cross(n, [1, 0, 0]); x = norm(x); const z = cross(x, n);
  m.loft(mat, prof.map(([rr, hh]) => Array.from({ length: seg }, (_, k) => { const a = a0 + k / seg * TAU, c = Math.cos(a) * r * rr, s = Math.sin(a) * r * rr; return [p[0] + x[0] * c + z[0] * s + n[0] * h * hh, p[1] + x[1] * c + z[1] * s + n[1] * h * hh, p[2] + x[2] * c + z[2] * s + n[2] * h * hh]; })), { uv: BOX, capEnd: true, crease: 62 });
}
/** A nail with a four-sided head, struck into a surface at p along −n. */
const nail = (m, mat, p, n, r = 0.0075, h = 0.0062) => head(m, mat, p, n, r, h, 4, [[1, -0.3], [1, 0.22], [0.16, 1]], PI / 4);
/** A round-headed stud (six facets: it was forged, not turned). */
const stud = (m, mat, p, n, r = 0.0072) => head(m, mat, p, n, r, r * 0.8, 6, [[1, -0.3], [0.96, 0.24], [0.52, 0.88]]);
/** An iron band round a body surface g(ph, y, off) at height y: h tall, t proud, with a bevel on both arrises. */
function hoop(m, mat, g, PH, y, h, t = 0.0075, dip = () => 0) {
  const r = (dy, off) => PH.map((ph) => g(ph, y + dy + dip(ph), off));
  m.loft(mat, [r(-h / 2, 0.0004), r(-h / 2 + 0.0045, t), r(h / 2 - 0.0045, t), r(h / 2, 0.0004)], { uv: BOX, crease: 26 });
}
/**
 * A lapped lame about a body surface g(ph, y, off): from yT (tucked under the plate above) down to a thick lip at yB.
 * Returns at(ph, dy): a point on its face dy above the lip.
 */
function lame(m, mat, g, PH, yT, yB, off, o = {}) {
  const lip = o.lip ?? 0.008, t = o.t ?? 0.0075, dip = o.dip || (() => 0);
  const r = (y, of, k = 1) => PH.map((ph) => g(ph, y + dip(ph) * k, of));
  m.loft(mat, [r(yT, off + 0.0008, 0), r(mix(yT, yB, 0.5), off + t * 0.82, 0.5), r(yB + lip, off + t), r(yB, off + t), r(yB, off - 0.004)], { uv: BOX, crease: o.crease ?? 24 });
  return (ph, dy = lip * 0.5) => g(ph, yB + dy + dip(ph), off + t * (dy > lip ? 0.94 : 1));
}

/**
 * The breast and back: one cask of hammered plate bound by three iron hoops, each studded all round; in the middle of
 * the breast a lock, and fire behind its keyhole.
 */
function cuirass(m) {
  const PH = angles(48);
  m.loft(IRON, [0.985, 1.02, 1.06, 1.105, 1.15, 1.2, 1.25, 1.3, 1.35, 1.4, 1.44, 1.47, 1.5, 1.53, 1.558].map((y) => PH.map((ph) => bodyPt(ph, y))), { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  const HOOPS = [[1.068, 0.04], [1.222, 0.036], [1.412, 0.034]];
  for (const [y, h] of HOOPS) {
    hoop(m, STRAP, bodyPt, PH, y, h);
    const N = 22; for (let k = 0; k < N; k++) { const ph = (k + 0.5) / N * TAU; stud(m, BRASS, bodyPt(ph, y, 0.0075), bodyN(ph, y, 0.0075), 0.0078); }
  }
  // staves: low ribs between the hoops, where the plates of the cask are lapped and hammered down
  const N = 14;
  for (let k = 0; k < N; k++) {
    const ph = (k + 0.5) / N * TAU; if (Math.abs(wrapPh(ph)) < 0.3) continue;                    // (the lock has the middle of the breast)
    for (const [y0, y1] of [[1.092, 1.2], [1.244, 1.391]]) surfBar(m, IRON, (s, w) => { const y = mix(y0, y1, s), a = ph + w / (BODY(y)[0] * 0.9), p = bodyPt(a, y, 0.0006); return { p, n: bodyN(a, y, 0.0006) }; }, 3, 0.0052, 0.0034, { sink: 0.002 });
  }
  lockPlate(m);
  // mail in the armholes
  for (const sx of [-1, 1]) shell(m, MAIL, 8, 5, (u, v) => { const e = Math.sin(PI * u) ** 0.6; return bodyPt(sx * mix(58, 126, u) * D, mix(1.34 + 0.05 * (1 - e), 1.5, v), 0.0045); }, 0.006, { flip: sx < 0, crease: 30 });
}
/** The lock on the breast: an iron escutcheon nailed at its corners, a keyhole cut through it, and the fire inside. */
function lockPlate(m) {
  const c = new Mesh(), cy = 1.318, w = 0.062, h = 0.0765, kc = 0.016;
  const ol = [[-w, -h * 0.42], [-w * 0.52, -h * 0.84], [0, -h], [w * 0.52, -h * 0.84], [w, -h * 0.42], [w, h * 0.8], [w * 0.8, h], [-w * 0.8, h], [-w, h * 0.8]].map(([x, y]) => [x, y + cy]);
  const key = []; for (let i = 0; i <= 10; i++) { const a = (-50 + 280 * i / 10) * D; key.push([0.0165 * Math.cos(a), cy + kc + 0.0165 * Math.sin(a)]); }
  key.push([-0.0145, cy + kc - 0.052], [0.0145, cy + kc - 0.052]);
  c.extrude(STRAP, ol, [key], -0.006, 0.0085, { crease: 30 }); c.subdivide(0.02);
  // a raised border and a boss over the top of the keyhole's slot
  const rim = ol.map(([x, y]) => [x, y, 0.0085]); bead(c, STRAP, rim, rim.map(() => [0, 0, 1]), 0.0036, { seg: 5, loop: true });
  for (const [x, y] of [[-w * 0.72, h * 0.72], [w * 0.72, h * 0.72], [-w * 0.72, -h * 0.3], [w * 0.72, -h * 0.3]]) nail(c, BRASS, [x, cy + y, 0.0085], [0, 0, 1], 0.0082, 0.0066);
  // in the keyhole, the fire: a sheet of it lying on the cask inside the thickness of the plate (nothing of it shows but through the hole)
  c.grid('glow_ember', 3, 5, (u, v) => [mix(-0.021, 0.021, u), cy + kc + mix(-0.056, 0.02, v), 0.0016], { uvf: (u, v) => [0.56 + u * 0.07, 0.3 + v * 0.13] });
  c.deform((p) => [p[0], p[1], p[2] + frontZ(p[0], p[1])]);
  m.add(c);
}

// the collar: its own sections, from where it sits on the cask up round the foot of the helm
const COLLAR = lin1([[1.44, 0.274, 0.204], [1.48, 0.262, 0.2], [1.52, 0.236, 0.202], [1.552, 0.208, 0.207], [1.59, 0.197, 0.209], [1.622, 0.2, 0.213]]);
const collarPt = (ph, y, off = 0) => { const [a, b] = COLLAR(y), q = secPt(ph, a + off, b + off, 2.3); return [q[0], y, q[1] + 0.006]; };
/** A heavy gorget: a low standing collar with a rolled lip — the helm stands in it — and two broad lames lapped over the shoulders of the cask. */
function gorget(m) {
  const PH = angles(40), TOP = 1.622;
  m.loft(IRON, [[1.53, 0.003], [1.57, 0.003], [TOP - 0.012, 0.003], [TOP, 0.003], [TOP, -0.0055], [1.55, -0.0055]].map(([y, off]) => PH.map((ph) => collarPt(ph, y, off))), { uv: BOX, crease: 26 });
  { const fl = PH.map((ph) => collarPt(ph, 1.566, -0.005)); for (let k = 0; k < fl.length; k++) m.tri(IRON, [0, 1.566, 0.006], fl[k], fl[(k + 1) % fl.length]); }      // its floor
  { const pts = PH.map((ph) => collarPt(ph, TOP, -0.0012)); bead(m, STRAP, pts, pts.map((p) => norm([p[0], 0.9 * Math.hypot(p[0], p[2]), p[2]])), 0.0068, { loop: true, seg: 6 }); }
  const lA = lame(m, IRON, collarPt, PH, 1.566, 1.512, 0.0075, { t: 0.007 });
  for (let k = 0; k < 14; k++) { const ph = (k + 0.5) / 14 * TAU, p = lA(ph, 0.016); nail(m, STRAP, p, norm([p[0], 0.8 * Math.hypot(p[0], p[2]), p[2]]), 0.005, 0.0042); }
  const dip = (ph) => -0.026 * Math.max(0, Math.cos(ph)) ** 6 - 0.018 * Math.max(0, -Math.cos(ph)) ** 6;
  const lB = lame(m, IRON, collarPt, PH, 1.526, 1.458, 0.0105, { t: 0.0075, dip });
  const lip = PH.map((ph) => lB(ph)); bead(m, STRAP, lip, lip.map((p) => norm([p[0], -0.5, p[2]])), 0.0044, { loop: true, seg: 6 });
  for (let k = 0; k < 16; k++) { const ph = (k + 0.5) / 16 * TAU, p = lB(ph, 0.02); stud(m, BRASS, p, norm([p[0], 0.7 * Math.hypot(p[0], p[2]), p[2]]), 0.0062); }
}
/**
 * The towers. On each shoulder, beside the helm, stands a half-round turret of plate: battered at its foot, corbelled out
 * under its battlements, a loop in its face — tower, gate, tower. Built in the torso's frame (kit heights); its foot is
 * inside the pauldron. sx: +1 for the left.
 */
const TUR = { x: 0.283, z: 0.002, R: 0.092, y0: 1.45, yC: 1.728, yM: 1.772, a0: -128, a1: 128 };
function turret(m, sx) {
  const { R, y0, yC, yM } = TUR, TH = 0.0064, A0 = TUR.a0 * D, A1 = TUR.a1 * D;
  const girth = (y) => 0.014 * (1 - smooth(1.47, 1.6, y)) + 0.0085 * smooth(yC - 0.052, yC - 0.037, y);
  // a: the angle about its axis, 0 straight outward, +90° to the front; the open side is toward the neck
  const pt = (a, y, off = 0) => { const r = R + off + girth(y); return [sx * (TUR.x + Math.cos(a) * r), y, TUR.z + Math.sin(a) * r]; };
  const nr = (a) => [sx * Math.cos(a), 0, Math.sin(a)];
  const yv = rows([y0, 1.53, 1.6, 1.65, yC - 0.052, yC - 0.037, yC]);
  shell(m, IRON, 22, 6, (u, v) => pt(mix(A0, A1, u), yv(v)), TH, { crease: 24, flip: sx > 0 });
  // battlements: five merlons, four crenels
  const MW = 31 * D, CW = (A1 - A0 - 5 * MW) / 4;
  for (let k = 0; k < 5; k++) { const a = A0 + k * (MW + CW); shell(m, IRON, 4, 3, (u, v) => pt(mix(a, a + MW, u), mix(yC - 0.001, yM, v)), TH, { crease: 24, flip: sx > 0 }); }
  // the string course under them, studded; a band round the foot of the corbelling
  const ring = (y, off, n = 24) => Array.from({ length: n + 1 }, (_, i) => pt(mix(A0, A1, i / n), y, off)), rn = (n = 24) => Array.from({ length: n + 1 }, (_, i) => nr(mix(A0, A1, i / n)));
  bead(m, STRAP, ring(yC - 0.018, 0.0008), rn(), 0.0052, { seg: 5, flat: 0.8 });
  bead(m, STRAP, ring(yC - 0.058, 0.0008), rn(), 0.0036, { seg: 5 });
  for (let k = 0; k < 5; k++) { const a = A0 + k * (MW + CW) + MW / 2; stud(m, BRASS, pt(a, yC + 0.021, 0), nr(a), 0.0056); }
  // seams between its plates, and a loop to shoot through
  for (const ad of [-64, 0, 112]) { const a = ad * D; surfBar(m, IRON, (s, w) => { const y = mix(1.56, yC - 0.062, s); return { p: pt(a + w / R, y, 0.0004), n: nr(a + w / R) }; }, 3, 0.0036, 0.0028, { sink: 0.002 }); }
  { const a = 62 * D, Y = yC - 0.118, slit = (off) => [[-0.0028, 0], [0.0028, 0], [0.0028, 0.036], [0.011, 0.036], [0.011, 0.042], [0.0028, 0.042], [0.0028, 0.066], [-0.0028, 0.066], [-0.0028, 0.042], [-0.011, 0.042], [-0.011, 0.036], [-0.0028, 0.036]].map(([w, y]) => pt(a + w / R, Y + y, off));
    m.loft('dark', [slit(-0.003), slit(0.0011)], { uv: BOX, capEnd: true, crease: 20 }); }
}

/* ───────────────────────────── the skirt ───────────────────────────── */

/** The belt, the studded skirt of plates below it, the mail that shows under the last of them. Kit heights. */
function skirt(m) {
  const PH = angles(44);
  // four broad lames, each lapped over the next and studded along its lip
  const yTs = [1.012, 0.962, 0.912, 0.862];
  yTs.forEach((yT, k) => {
    const yB = yT - 0.064, off = 0.004 + k * 0.0012, at = lame(m, IRON, skirtPt, PH, yT, yB, off, { t: 0.008, lip: 0.009 });
    const N = 24; for (let i = 0; i < N; i++) { const ph = (i + (k % 2 ? 0 : 0.5)) / N * TAU, p = at(ph, 0.022); stud(m, k === 3 ? BRASS : STRAP, p, skirtN(ph, yB + 0.022, off + 0.008), 0.0064); }
  });
  // mail under the last lame
  { const rings = [], y0 = 0.812, dy = 0.0152; for (let r = 0; r < 3; r++) { const y = y0 - r * dy; rings.push(PH.map((ph) => skirtPt(ph, y, -0.004)), PH.map((ph) => skirtPt(ph, y - dy * 0.94, -0.0008))); }
    rings.push(PH.map((ph, i) => skirtPt(ph, y0 - 3 * dy - (i % 2 ? 0.012 : 0), -0.0008)), PH.map((ph, i) => skirtPt(ph, y0 - 3 * dy - (i % 2 ? 0.012 : 0), -0.02)));
    m.loft(MAIL, [PH.map((ph) => skirtPt(ph, y0 + 0.02, -0.02)), ...rings], { uv: BOX, capStart: true, capEnd: true, crease: 34 }); }
  // the belt: a broad strap of iron-bound leather with square plaques, and a great buckle
  const by = 1.03;
  m.loft(HIDE, [[by - 0.026, 0.008], [by - 0.026, 0.0135], [by + 0.026, 0.0135], [by + 0.026, 0.008]].map(([y, off]) => PH.map((ph) => skirtPt(ph, y, off))), { uv: BOX, crease: 30 });
  const NP = 18;
  for (let k = 0; k < NP; k++) {
    const ph = (k + 0.5) / NP * TAU; if (Math.abs(wrapPh(ph)) < 0.16) continue;
    const p = skirtPt(ph, by, 0.0135), n = skirtN(ph, by, 0.0135), t = norm(cross([0, 1, 0], n));
    const sq = (hh, w) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [p[0] + t[0] * a * hh + n[0] * w, p[1] + b * hh, p[2] + t[2] * a * hh + n[2] * w]);
    m.loft(STRAP, [sq(0.019, -0.002), sq(0.019, 0.0058), sq(0.012, 0.0058), sq(0.0085, 0.0105)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  }
  { const p = skirtPt(0, by, 0.0135); m.box(STRAP, [-0.046, by - 0.04, p[2] - 0.004], [0.046, by + 0.04, p[2] + 0.0105], { ch: 0.0058 }); m.box('dark', [-0.027, by - 0.022, p[2] + 0.0102], [0.027, by + 0.022, p[2] + 0.0112], {});
    m.box(BRASS, [-0.0058, by - 0.034, p[2] + 0.0108], [0.0058, by + 0.034, p[2] + 0.0168], { ch: 0.0024 }); }
}

/* ───────────────────────────── shoulders, limbs ───────────────────────────── */

/**
 * Shoulder defence for the +X side: three great lapped plates following the line neck → shoulder point → upper arm, each a
 * ridged saddle with hanging wings (after the kit's pauldron, made far broader and deeper), thick-lipped and studded.
 */
function pauldron(Sh, El) {
  const m = new Mesh(), dU = norm(sub(El, Sh));
  const C0 = [0.118, 1.538, -0.005], Cc = [Sh[0] + 0.062, Sh[1] + 0.04, -0.005], C2 = add(Sh, mul(dU, 0.24));
  const bez = (t) => [0, 1, 2].map((k) => (1 - t) ** 2 * C0[k] + 2 * t * (1 - t) * Cc[k] + t * t * C2[k]);
  const tan = (t) => norm([0, 1, 2].map((k) => 2 * (1 - t) * (Cc[k] - C0[k]) + 2 * t * (C2[k] - Cc[k])));
  const rn = lin1([[0, 0.052], [0.45, 0.084], [1, 0.072]]), rb = lin1([[0, 0.106], [0.42, 0.128], [0.7, 0.102], [1, 0.086]]);
  const frameAt = (t) => { const T_ = tan(t); let Bf = [0, 0, 1]; Bf = norm(sub(Bf, mul(T_, dot(Bf, T_)))); return { Bf, Nn: cross(Bf, T_) }; };
  const surf = (t, ph, off, tw) => {
    const c = bez(t), { Bf, Nn } = frameAt(t), a = Math.abs(ph), h = PI / 2, RN = rn(t)[0] + off, RB = rb(t)[0] + off;
    const ridge = 1 + 0.12 * Math.max(0, 1 - a / (24 * D)), bb = RB * Math.sin(Math.min(a, h)) * Math.sign(ph);
    if (a <= h) { const nn = RN * Math.cos(ph) * ridge; return [c[0] + Nn[0] * nn + Bf[0] * bb, c[1] + Nn[1] * nn + Bf[1] * bb, c[2] + Nn[2] * nn + Bf[2] * bb]; }
    const W = frameAt(clamp(t, tw[0], tw[1])).Nn, drop = (a - h) * RB * (1 - 0.5 * smooth(0.12, 0.5, t));
    return [c[0] + Bf[0] * bb - W[0] * drop, c[1] + Bf[1] * bb - W[1] * drop, c[2] + Bf[2] * bb - W[2] * drop];
  };
  const plates = [[0.0, 0.46, 124, 0.05, 0.007, [0, 0.2]], [0.36, 0.74, 112, 0.062, 0.014, [0.62, 1]], [0.64, 0.985, 100, 0.045, 0.0085, [0.74, 1]]];
  const warp = (v) => (v < 0.75 ? v * 1.2 : 0.9 + (v - 0.75) * 0.4);
  plates.forEach(([t0, t1, PhiDeg, lobe, flare, tw], k) => {
    const Phi = PhiDeg * D, nu = 16, nv = 4;
    const fw = (u, w) => { const ph = (u * 2 - 1) * Phi, te = t1 + lobe * Math.max(0, Math.cos(ph * 0.85)) ** 2.2 - 0.02; return surf(mix(t0, te, w), ph, 0.0005 + flare * w ** 1.5, tw); };
    const sh = shell(m, IRON, nu, nv, (u, v) => fw(u, warp(v)), 0.0062, { crease: 24, ne: 0.06 });
    const edge = [], en = []; for (let i = 0; i <= nu; i++) { const P = sh.P[nv * sh.w + i], Q = sh.Q[nv * sh.w + i]; edge.push(P); en.push(sub(P, Q)); }
    bead(m, STRAP, edge, en, 0.0048, { seg: 5 });
    for (const u of [0.12, 0.24, 0.37, 0.5, 0.63, 0.76, 0.88]) { const w = 0.78, e = 0.02, p = fw(u, w), n = norm(cross(sub(fw(u + e, w), fw(u - e, w)), sub(fw(u, w + e), fw(u, w - e)))); stud(m, k === 1 ? BRASS : STRAP, p, n, 0.0052); }
  });
  return m;
}
/** Thicken a limb about its axis A → B (by k at A, k1 at B). */
const fatten = (mesh, A, B, k, k1 = k) => { const d = norm(sub(B, A)), L = len(sub(B, A)); return mesh.deform((p) => { const r = sub(p, A), t = dot(r, d), kk = mix(k, k1, clamp(t / L)); return add(A, add(mul(d, t), mul(sub(r, mul(d, t)), kk))); }); };
/** Lapped lames round a limb between A and B (bands [t0, t1, off] as fractions of its length), standing `off` proud of secAt(t). */
function limbLames(m, mat, A, B, front, secAt, bands, o = {}) {
  for (const [t0, t1, off] of bands) {
    const s = (t, k) => { const q = secAt(t); return [t, q[0] + off * k, q[1] + off * k, q[2] ?? 2.1, q[3] || 0, 0, q[5] ?? 0.45]; }, e = o.e ?? 0.024;
    limbTube(m, mat, o.N ?? 20, A, B, front, [s(t0, 0.15), s(mix(t0, t1, 0.5), 0.9), s(t1 - e, 1), s(t1, 1), s(t1, 0.12)], { crease: 24 });
  }
}
/** A flat iron strap round a limb at fraction t of A → B, studded. */
function limbStrap(m, A, B, front, t, a, b, o = {}) {
  const hw = o.hw ?? 0.03, L = len(sub(B, A)), dt = hw / L, th = o.th ?? 0.0052, e = o.e ?? 2.1;
  limbTube(m, STRAP, 20, A, B, front, [[t - dt, a + 0.0004, b + 0.0004, e], [t - dt * 0.7, a + th, b + th, e], [t + dt * 0.7, a + th, b + th, e], [t + dt, a + 0.0004, b + 0.0004, e]], { crease: 26, capStart: false, capEnd: false });
  const fr = limbFrame(sub(B, A), front), c = add(A, mul(fr.Y, t * L)), n = o.n ?? 8;
  for (let k = 0; k < n; k++) { const ph = (k + 0.5) / n * TAU, q = secPt(ph, a + th, b + th, e), p = place(c, fr, q[0], q[1]); stud(m, o.mat || BRASS, p, norm(sub(p, c)), o.r ?? 0.0052); }
}

/** The gauntlet: the kit's mitten gauntlet, heavy, its knuckles studded. Hand frame, kit size. */
function gauntlet(thumbX) {
  const m = K.gauntletHand(IRON, STRAP, thumbX, GRIP_CURLS, false);
  const BK = lin1([[-0.014, 0.038, 0.024], [0.03, 0.046, 0.0255], [0.068, 0.0495, 0.0235], [0.088, 0.0495, 0.0215]]);   // the kit's back-of-hand plate
  const g = (x, y) => { const [a, b] = BK(y), t = Math.min(0.97, Math.abs(x) / a); return [x, y, b * (1 - t ** 2.7) ** (1 / 2.7)]; };
  const at = (x, y) => { const e = 1e-3, n = norm(cross(sub(g(x + e, y), g(x - e, y)), sub(g(x, y + e), g(x, y - e)))); return { p: g(x, y), n }; };
  surfBar(m, STRAP, (s, w) => at(mix(-0.036, 0.036, s), 0.03 + w), 8, 0.0085, 0.003, { sink: 0.002 });
  for (const x of [-0.026, -0.009, 0.009, 0.026]) { const q = at(x, 0.03); stud(m, BRASS, add(q.p, mul(q.n, 0.003)), q.n, 0.0036); }
  return m;
}

/**
 * A sabaton like a door wedge: broad, blunt, its top one long slope from the instep down to a square toe.
 * Local frame: the sole on y = 0, the ankle over the origin, the toe toward +Z; made at the kit's size (× FOOT on the leg).
 */
function sabaton() {
  const m = new Mesh();
  const FP = lin1([[-0.102, 0.05, 0.06], [-0.07, 0.064, 0.088], [-0.02, 0.072, 0.106], [0.03, 0.076, 0.096], [0.09, 0.078, 0.074], [0.15, 0.076, 0.054], [0.196, 0.07, 0.04], [0.214, 0.064, 0.03]]);
  const fr = (z, off = 0) => {
    const [w, h] = FP(z), W = w + off, Hh = h + off, pts = [], n = 13;
    for (let i = 0; i < n; i++) { const a = PI * i / (n - 1), x = W * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.62; pts.push([x, Math.max(0, Hh * Math.sin(a) ** 0.55), z]); }
    for (const t of [0.25, 0.5, 0.75]) pts.push([-W + 2 * W * t, -0.002, z]);
    return pts;
  };
  m.loft(IRON, [fr(-0.102, -0.014), fr(-0.098), fr(-0.07), fr(-0.02), fr(0.012)], { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  const zE = [0.0, 0.052, 0.104, 0.154];
  for (let k = 0; k < 3; k++) { const z0 = zE[k], z1 = zE[k + 1] + 0.012; m.loft(IRON, [fr(z0, 0.0006), fr(z1 - 0.006, 0.0052), fr(z1, 0.0052), fr(z1, 0.0004)], { uv: BOX, capStart: true, capEnd: true, crease: 26 });
    for (const sx of [-1, 1]) { const [w, h] = FP(z1 - 0.014); stud(m, STRAP, [sx * (w + 0.0052) * 0.86, (h + 0.0052) * 0.74, z1 - 0.014], norm([sx * 0.8, 0.6, 0]), 0.0048); } }
  // the toe: a square cap, its end cut off straight
  m.loft(IRON, [fr(0.154, 0.0006), fr(0.18, 0.0034), fr(0.206, 0.0034), fr(0.214, 0.0016), fr(0.2145, -0.012)], { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  { const [w, h] = FP(0.19); for (const sx of [-0.5, 0.5]) stud(m, BRASS, [sx * w, h + 0.0034, 0.19], [0, 1, 0.2], 0.0056); }
  return m;
}

/* ───────────────────────────── the helm ───────────────────────────── */

// a barrel: half width, half depth, how square; its girth at height y (a rolled foot, a little belly, drawn in under the lid)
const HA = 0.135, HB = 0.143, HE = 2.25, HZC = 0.004, HT = 0.272;
const HS = spline1([[0, 1.03], [0.014, 1.0], [0.07, 1.006], [0.15, 1.014], [0.225, 1.004], [HT, 0.984]]);
const helmPt = (ph, y, off = 0, shrink = 1) => { const s = HS(y)[0], q = secPt(ph, (HA * s + off) * shrink, (HB * s + off) * shrink, HE); return [q[0], y, q[1] + HZC]; };
/** The angle at which the helm's wall has this x (so that things on its face can be set out in metres). */
const helmPh = (x, y, off = 0) => { const a = HA * HS(y)[0] + off; return Math.sign(x) * Math.asin(Math.min(1, (Math.abs(x) / a) ** (HE / 2))); };
const helmAt = (x, y, off = 0, shrink = 1) => helmPt(helmPh(x, y, off), y, off, shrink);
const helmN = (ph, y, off = 0) => { const g = (a, yy) => helmPt(a, yy, off), p = g(ph, y); return surfNormal(g, ph, y, 2e-3, [p[0], 0, p[2] - HZC]); };
const helmNx = (x, y, off = 0) => helmN(helmPh(x, y, off), y, off);
// the gateway in its face: half width, sill, springing, crown of the arch (a pointed arch struck from two centres)
const GW = 0.081, GS = 0.086, GSP = 0.152, GA = 0.2305;
const archN = (t) => { const c = 0.3, R = 1 + c; return Math.sqrt(Math.max(0, R * R - (Math.min(1, Math.abs(t)) + c) ** 2)) / Math.sqrt(R * R - c * c); };
const archY = (x) => GSP + (GA - GSP) * archN(x / GW);

/**
 * The keeper's helm: a great barrel helm, flat-lidded and hooped like the cask it sits on. Its face is a gateway — two
 * posts, a pointed arch between them — and the gateway is shut by a portcullis: five square bars and two rails, the bars
 * ending in points that all but touch the sill. Behind them a short dark passage, and the fire at the end of it.
 * Local origin at the centre of the lower rim, facing +Z, 0.30 tall and 0.27 across (kit size, before HELM).
 */
function gateHelm() {
  const m = new Mesh(), TH = 0.005, PH = angles(44), BROW = GA + 0.0145;
  const A = (y) => helmPh(GW, y);
  const wall = (a0, a1, ys, nu) => { const yv = rows(ys); shell(m, IRON, nu, ys.length - 1, (u, v) => { const y = yv(v); return helmPt(mix(a0(y), a1(y), u), y); }, TH, { crease: 22 }); };
  wall(A, (y) => TAU - A(y), [0, 0.014, 0.05, 0.1, 0.15, 0.2, 0.24, HT], 30);                 // back and sides, round to the jambs
  wall((y) => -A(y), A, [0, 0.014, 0.05, GS], 12);                                              // the chin, up to the sill
  shell(m, IRON, 16, 3, (u, v) => { const x = mix(-GW, GW, u); return helmAt(x, mix(archY(x), HT, v)); }, TH, { crease: 22 });   // the wall over the arch
  // the lid: a rim lapped over the walls, a low cone, a boss
  const top = (y, k, off) => PH.map((ph) => { const p = helmPt(ph, HT, off); return [p[0] * k, y, HZC + (p[2] - HZC) * k]; });
  m.loft(IRON, [top(HT - 0.013, 1, 0.0006), top(HT - 0.013, 1, 0.0066), top(HT + 0.003, 1, 0.0066), top(HT + 0.0078, 0.955, 0.0066), top(HT + 0.0105, 0.9, 0.002), top(HT + 0.021, 0.56, 0), top(HT + 0.028, 0.24, 0), top(HT + 0.031, 0.07, 0)], { uv: BOX, capEnd: true, crease: 26 });
  fanPlate(m, STRAP, [0, HT + 0.0298, HZC], [0, 1, 0], [0, 0, 1], 0.019, { boss: 0.011, rim: 0.0036, seg: 8 });
  for (let k = 0; k < 16; k++) { const ph = (k + 0.5) / 16 * TAU, p = helmPt(ph, HT - 0.005, 0.0066); stud(m, BRASS, p, helmN(ph, HT - 0.005, 0.0066), 0.0044); }
  // hoops: one about the foot, one about the brow (the crown of the arch touches it)
  hoop(m, STRAP, helmPt, PH, 0.021, 0.03, 0.0062); hoop(m, STRAP, helmPt, PH, BROW, 0.021, 0.0056);
  { const pts = PH.map((ph) => helmPt(ph, 0.003, 0.0012)); bead(m, STRAP, pts, pts.map((p) => norm([p[0], -0.4, p[2] - HZC])), 0.0056, { loop: true, seg: 6 }); }
  for (let k = 0; k < 14; k++) { const ph = (k + 0.5) / 14 * TAU; stud(m, BRASS, helmPt(ph, 0.021, 0.0062), helmN(ph, 0.021, 0.0062), 0.0052); }
  for (let k = 0; k < 14; k++) { const ph = (k + 0.5) / 14 * TAU; nail(m, STRAP, helmPt(ph, BROW, 0.0056), helmN(ph, BROW, 0.0056), 0.0046, 0.004); }
  // staves: the seams of the barrel, round the sides and back
  for (let k = 0; k < 9; k++) { const ph = (62 + k * 29.5) * D;
    surfBar(m, IRON, (s, w) => { const y = mix(0.039, BROW - 0.013, s), a = ph + w / (HA * 1.05); return { p: helmPt(a, y, 0.0004), n: helmN(a, y) }; }, 6, 0.0042, 0.003, { sink: 0.002 }); }
  // the gateway: a post each side, the arch sprung between them, a keystone
  for (const sx of [-1, 1]) {
    const xc = sx * (GW + 0.0082);
    surfBar(m, STRAP, (s, w) => { const y = mix(0.0375, BROW - 0.0115, s); return { p: helmAt(xc + w, y, 0.0004), n: helmNx(xc + w, y) }; }, 10, 0.0094, 0.0072, { sink: 0.002 });
    for (const y of [0.058, 0.099, 0.14, 0.181, 0.221]) nail(m, BRASS, helmAt(xc, y, 0.0072), helmNx(xc, y), 0.0044, 0.0038);
  }
  { const c = (s) => { const x = -GW * Math.cos(PI * s); return [x, archY(x)]; }, dOut = 0.0046;
    surfBar(m, STRAP, (s, w) => { const e = 0.004, a = c(Math.max(0, s - e)), b = c(Math.min(1, s + e)), tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / tl, (b[0] - a[0]) / tl], q = c(s), x = q[0] + n[0] * (dOut + w), y = q[1] + n[1] * (dOut + w);
      return { p: helmAt(x, y, 0.0004), n: helmNx(x, y) }; }, 22, 0.0056, 0.0086, { sink: 0.002 });
    nail(m, BRASS, helmAt(0, GA + dOut, 0.0086), helmNx(0, GA + dOut), 0.0062, 0.0052); }
  // the portcullis, hung within the thickness of the wall
  const BW = 0.0052, F0 = -0.0012, F1 = -0.011, FM = (F0 + F1) / 2, R1 = GS + 0.041, R2 = GSP + 0.008;
  for (let k = -2; k <= 2; k++) {
    const x = k * GW / 3, yT = archY(x) + 0.0006;
    const ring = (y, kk = 1) => [[-1, F0], [1, F0], [1, F1], [-1, F1]].map(([sx, f]) => helmAt(x + sx * BW * kk, y, mix(FM, f, kk)));
    m.loft(BAR, [ring(yT), ring(mix(yT, R2, 0.5)), ring(R2), ring(R1), ring(GS + 0.031), ring(GS + 0.004, 0.03)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
    for (const y of [R1, R2]) nail(m, STRAP, helmAt(x, y, F0), helmNx(x, y), 0.0036, 0.003);
  }
  for (const y of [R1, R2]) {
    const rings = []; for (let i = 0; i <= 10; i++) { const x = mix(-GW, GW, i / 10); rings.push([[-0.0042, F0 - 0.003], [0.0042, F0 - 0.003], [0.0042, F1 - 0.0012], [-0.0042, F1 - 0.0012]].map(([dy, f]) => helmAt(x, y + dy, f))); }
    m.loft(BAR, rings, { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  }
  // the passage behind the bars: darkness, and at its end the fire
  const loop = [];
  for (let i = 0; i <= 8; i++) loop.push([mix(-GW, GW, i / 8), GS]);
  for (let i = 1; i <= 3; i++) loop.push([GW, mix(GS, GSP, i / 3)]);
  for (let i = 1; i < 16; i++) { const x = GW * Math.cos(PI * i / 16); loop.push([x, archY(x)]); }
  for (let i = 0; i < 3; i++) loop.push([-GW, mix(GSP, GS, i / 3)]);
  const DEEP = 0.72;
  m.loft('dark', [loop.map(([x, y]) => helmAt(x, y, -0.004)), loop.map(([x, y]) => helmAt(x, y, -0.004, 0.86)), loop.map(([x, y]) => helmAt(x, y, 0, DEEP))], { uv: BOX, flip: true });
  m.grid('glow_ember', 8, 10, (u, v) => helmAt(mix(-GW - 0.005, GW + 0.005, u), mix(GS - 0.005, GA + 0.005, v), 0, DEEP), { uvf: (u, v) => [0.3 + u * 0.19, 0.18 + v * 0.3] });
  // loops in the cheeks to breathe through: two tall slits a side, like the loops of a gatehouse
  for (const sx of [-1, 1]) for (const d of [57, 70]) {
    const ph = sx * d * D, r = HA * 1.05, slit = (off) => [[-0.0023, 0.1], [0.0023, 0.1], [0.0023, 0.146], [0, 0.151], [-0.0023, 0.146]].map(([w, y]) => helmPt(ph + w / r, y, off));
    m.loft('dark', [slit(-0.003), slit(0.0011)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  }
  return m;
}

/* ───────────────────────────── the mace ───────────────────────────── */

/**
 * The clapper of a great bell, hafted as a mace: the eye it hung by is its pommel, its shank the haft, and its head the
 * ball of the clapper with the flight above — six thick flanges let into the ball. Weapon frame: the grip at the
 * origin, the head toward +Y, two of the flanges toward ±X. Returns {mesh, info}.
 */
function mace() {
  const m = new Mesh();
  const oct = (r, y) => Array.from({ length: 8 }, (_, k) => { const a = (k + 0.5) / 8 * TAU; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  // the shank: iron, eight-sided, swelling to the head; two wrought bands on it
  m.loft(STRAP, [oct(0.0142, 0.07), oct(0.013, 0.12), oct(0.0124, 0.2), oct(0.0132, 0.262), oct(0.0162, 0.304)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  for (const y of [0.128, 0.236]) m.lathe(IRON, [[0.0125, y - 0.012], [0.0158, y - 0.009], [0.0172, y - 0.003], [0.0172, y + 0.003], [0.0158, y + 0.009], [0.0125, y + 0.012]], { seg: 8, a0: PI / 8, a1: TAU + PI / 8, uv: BOX, crease: 34 });
  // the grip: cord under hide, pressed to an oval
  { const p = [[0, -0.079]], n = 26; for (let i = 0; i <= n; i++) { const t = i / n; p.push([0.0156 * (0.93 + 0.11 * Math.sin(PI * t)) + (i % 2 ? 0.0007 : 0), mix(-0.077, 0.062, t)]); } p.push([0, 0.064]);
    m.add(new Mesh().lathe(HIDE, p, { seg: 12, uv: BOX, crease: 60 }).deform((q) => [q[0], q[1], q[2] * 0.9])); }
  // a rondel over the fist
  m.lathe(STRAP, [[0, 0.059], [0.03, 0.059], [0.0345, 0.063], [0.0345, 0.0685], [0.03, 0.0725], [0.0165, 0.0765], [0.015, 0.083], [0, 0.083]], { seg: 8, a0: PI / 8, a1: TAU + PI / 8, uv: BOX, crease: 30 });
  // the pommel: a ferrule, and the eye the clapper hung by in its bell, worn thin where the staple ran
  m.lathe(STRAP, [[0, -0.0915], [0.0125, -0.0915], [0.0182, -0.087], [0.0196, -0.081], [0.0178, -0.0755], [0, -0.0755]], { seg: 10, uv: BOX, crease: 34 });
  { const EC = -0.112, fr = [], N = 20; for (let i = 0; i < N; i++) { const a = i / N * TAU, k = 1 - 0.3 * Math.max(0, -Math.sin(a)) ** 3; fr.push({ p: [Math.cos(a) * 0.0165, EC + Math.sin(a) * 0.0185, 0], n: mul([Math.cos(a), Math.sin(a), 0], k), b: [0, 0, k] }); }
    m.sweep(STRAP, Array.from({ length: 8 }, (_, k) => { const a = (k + 0.5) / 8 * TAU; return [Math.cos(a) * 0.0068, Math.sin(a) * 0.0076]; }), fr, { closed: true, loop: true, uv: BOX, crease: 40 }); }
  // the head: a collar of latten, the ball, the flight
  m.lathe(BRASS, [[0.0165, 0.2985], [0.0236, 0.302], [0.0248, 0.3075], [0.0236, 0.313], [0.0165, 0.3165]], { seg: 16, uv: BOX, crease: 34 });
  m.lathe(IRON, [[0, 0.31], [0.0182, 0.31], [0.0195, 0.324], [0.0325, 0.3375], [0.0475, 0.36], [0.0555, 0.389], [0.0535, 0.418], [0.0435, 0.4425], [0.0305, 0.457], [0.0235, 0.465], [0.0215, 0.489], [0.0186, 0.498], [0, 0.5005]], { seg: 20, uv: BOX, crease: 32 });
  for (const y of [0.468, 0.4745]) { const fr = []; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; fr.push({ p: [Math.cos(a) * 0.0228, y, Math.sin(a) * 0.0228], n: [Math.cos(a), 0, Math.sin(a)], b: [0, 1, 0] }); } m.sweep(IRON, SQ(0.0017), fr, { closed: true, loop: true, uv: BOX, crease: 50 }); }
  // six flanges: thick ribs standing a finger proud of the ball, each drawn down to a blunt beak; thick at the root, a narrow flat for an edge
  { const OUT = lin1([[0.332, 0.03], [0.3405, 0.048], [0.36, 0.0705], [0.385, 0.0815], [0.4025, 0.0855], [0.4225, 0.075], [0.4435, 0.058], [0.4605, 0.04], [0.468, 0.03]]), one = new Mesh();
    const ring = (y) => { const ro = OUT(y)[0], ri = 0.014, rm = mix(ri, ro, 0.7); return [[ri, 0.0064], [rm, 0.0052], [ro, 0.002], [ro, -0.002], [rm, -0.0052], [ri, -0.0064]].map(([r, z]) => [r, y, z]); };
    one.loft(IRON, [0.332, 0.3405, 0.36, 0.385, 0.4025, 0.4225, 0.4435, 0.4605, 0.468].map(ring), { uv: BOX, capStart: true, capEnd: true, crease: 34 });
    for (let k = 0; k < 6; k++) m.add(one, RY(k * TAU / 6)); }
  return { mesh: m, info: { length: 0.5005, guard: 0.298, pommel: 0.138, grip2: 0.09 } };
}

/* ───────────────────────────── the keys ───────────────────────────── */

/** One great key, its bow at the origin, hanging toward −Y. */
function key(mat, o = {}) {
  const m = new Mesh(), L = o.len ?? 0.108, r = 0.0034;
  // the bow: a ring, flat, with a cusp at its foot
  torus(m, mat, [0, 0, 0], [1, 0, 0], [0, 1, 0], 0.0128, [[0.003, -0.0021], [0.003, 0.0021], [-0.003, 0.0021], [-0.003, -0.0021]], 14, { crease: 40 });
  m.lathe(mat, [[0, -0.026], [0.0052, -0.026], [0.006, -0.0225], [0.0052, -0.019], [0.0036, -0.0165], [0.0036, -0.0125], [0, -0.0125]], { seg: 8, uv: BOX, crease: 34 });
  m.loft(mat, [-0.026, -L + 0.004, -L].map((y, i) => Array.from({ length: 8 }, (_, k) => { const a = (k + 0.5) / 8 * TAU, rr = i === 2 ? r * 0.6 : r; return [Math.cos(a) * rr, y, Math.sin(a) * rr]; })), { uv: BOX, capStart: true, capEnd: true, crease: 34 });
  // the bit, with its wards cut in
  const b0 = -L + 0.006, bit = o.bit === 1
    ? [[0.002, 0], [0.023, 0], [0.023, 0.009], [0.015, 0.009], [0.015, 0.0135], [0.023, 0.0135], [0.023, 0.026], [0.0115, 0.026], [0.0115, 0.021], [0.002, 0.021]]
    : [[0.002, 0], [0.021, 0], [0.021, 0.006], [0.0125, 0.006], [0.0125, 0.0105], [0.021, 0.0105], [0.021, 0.0165], [0.014, 0.0165], [0.014, 0.0205], [0.021, 0.0205], [0.021, 0.028], [0.002, 0.028]];
  m.extrude(mat, bit.map(([x, y]) => [x, y + b0]), [], -0.0019, 0.0019, { crease: 30 });
  return m;
}
/** The ring of the gate's keys on its hook: fixing point at the origin, hanging toward −Y, its face toward +Z. Returns {mesh, length}. */
function keys() {
  const m = new Mesh(), wire = (r) => [[r, -r], [r, r], [-r, r], [-r, -r]];
  torus(m, STRAP, [0, -0.0105, 0], [0, 0, 1], [0, 1, 0], 0.0068, wire(0.0025), 10, { ry: 0.0128, crease: 50 });           // a link, edge on
  const RR = 0.029, cy = -0.0105 - 0.0128 + 0.004 - RR;
  torus(m, STRAP, [0, cy, 0], [1, 0, 0], [0, 1, 0], RR, wire(0.003), 22, { crease: 50 });                                  // the ring
  // three keys threaded on it, fallen to the bottom, each turned its own way
  const foot = [0, cy - RR, 0];
  for (const [mat, lean, turn, dz, len, bit] of [[STRAP, -17, 62, -0.0052, 0.102, 0], [BRASS, 3, -48, 0.0042, 0.09, 1], [STRAP, 21, 74, 0.0006, 0.096, 1]])
    m.add(key(mat, { len, bit }), X(T(foot[0], foot[1], foot[2] + dz), RZ(lean * D), T(0, -0.0092, 0), RY(turn * D)));
  return { mesh: m, length: -(cy - RR) + 0.062 };
}

/* ───────────────────────────── the door ───────────────────────────── */

/** A flat plate cut fine enough that only its arrises are rubbed bright (wear is baked per vertex). */
const plate = (m, mat, outer, holes, z0, z1, L = 0.016, o = {}) => m.add(new Mesh().extrude(mat, outer, holes, z0, z1, { crease: 30, ...o }).subdivide(L));
const tintAll = (mesh, k) => { for (const p of mesh.parts.values()) p.K.fill(k, 0, p.n); return mesh; };
/** Give every triangle its own UVs: f(point, face normal) → [u, v] in metres. */
function uvMap(mesh, f) {
  for (const p of mesh.parts.values()) for (let t = 0; t < p.n; t++) {
    const o = t * 9, P = p.P, a = [P[o], P[o + 1], P[o + 2]], b = [P[o + 3], P[o + 4], P[o + 5]], c = [P[o + 6], P[o + 7], P[o + 8]], n = norm(cross(sub(b, a), sub(c, a)));
    [a, b, c].forEach((q, i) => { const uv = f(q, n); p.U[t * 6 + i * 2] = uv[0]; p.U[t * 6 + i * 2 + 1] = uv[1]; });
    p.F[t] |= F_UV;
  }
  return mesh;
}
// The leaf in its own frame: x across (the hinges on +x), y up, z out of its face; z = 0 is its back. It is one leaf of a
// pair that closed a pointed arch, so its head climbs from the hinge side to the meeting side.
const DW = 0.28, DT = 0.03, DB = -0.5, DHY = [0.16, -0.1, -0.36];
const doorTop = (x) => 0.36 + 0.14 * Math.sin(PI / 2 * clamp((DW - x) / (2 * DW))) ** 0.85;
// where it sits in the LEFT hand's frame: the leaf's own origin (the middle of its back), and its axes there
const DOOR_AT = [-0.03, -0.07, 0.088], DOOR_M = X(T(...DOOR_AT), RZ(-PI / 2));

/**
 * A leaf of the gate, carried as a pavise: five oak boards, the limewash of the white city still on the upper part of them,
 * hung on three strap hinges whose eyes are empty; a wicket with a grille to look through, the gate's knocker (the city's
 * bell within its ring), a lock, an iron shoe. Behind: the ledges and the brace the boards are nailed to, a handle on two
 * iron stirrups, a pad and a strap for the forearm. Returns {mesh (in the LEFT hand's frame), centre, w, h, t, …}.
 */
function door() {
  const m = new Mesh(), rnd = RNG(4177), Z = [0, 0, 1], NZ = [0, 0, -1];
  const XS = [-DW, -0.166, -0.058, 0.054, 0.165, DW], GAP = 0.0015, CH = 0.0034, FOOT = [0.004, 0.012, 0.005, 0.016, 0.007], TINT = [120, 148, 128, 106, 140];
  const WX0 = XS[1], WX1 = XS[2], WY0 = 0.27, WY1 = 0.37;                                    // the wicket: the whole width of the second board
  const plank = (k, y0f, y1f, n = 8) => {
    const xl = XS[k] + GAP, xr = XS[k + 1] - GAP, q = new Mesh();
    const ring = (v) => [[xl, 0], [xr, 0], [xr, DT - CH], [xr - CH, DT], [xl + CH, DT], [xl, DT - CH]].map(([x, z]) => [x, mix(y0f(x), y1f(x), v), z]);
    q.loft(OAK, Array.from({ length: n + 1 }, (_, i) => ring(i / n)), { capStart: true, capEnd: true, crease: 30 });
    const ku = k * 0.137, kv = k * 0.29;
    uvMap(q, (p, nn) => (Math.abs(nn[1]) > 0.7 ? [p[0] + ku, p[2] + kv] : Math.abs(nn[0]) > 0.7 ? [p[2] + ku, p[1] + kv] : [p[0] + ku, p[1] + kv]));
    m.add(tintAll(q, TINT[k]));
  };
  /** Limewash on the face of board k between a lower and an upper edge (functions of x and of the column across the board). */
  const wash = (k, lo, hi) => {
    const xl = XS[k] + GAP + CH + 0.0006, xr = XS[k + 1] - GAP - CH - 0.0006, nu = 12;
    const q = new Mesh().grid(WASH, nu, 6, (u, v) => { const x = mix(xl, xr, u), i = Math.round(u * nu); return [x, mix(lo(x, i), hi(x, i), v), DT + 0.0007]; }, {});
    m.add(tintAll(q, TINT[k] - 4));
  };
  const jag = (base, amp) => { const p1 = rnd() * 6.3, p2 = rnd() * 6.3, lean = (rnd() * 2 - 1) * 0.025, a = Array.from({ length: 13 }, (_, i) => base + (i / 12 - 0.5) * lean * 2 + amp * (0.7 * Math.sin(i * 0.5 + p1) + 0.3 * Math.sin(i * 1.12 + p2)) + (rnd() * 2 - 1) * 0.004); return (x, i) => a[i]; };
  const head = (x) => doorTop(x), headIn = (d) => (x) => doorTop(x) - d;
  for (let k = 0; k < 5; k++) {
    const foot = () => DB + FOOT[k];
    if (k === 1) { plank(k, foot, () => WY0, 6); plank(k, () => WY1, head, 3); wash(k, jag(-0.34, 0.035), () => WY0 - 0.026); wash(k, () => WY1 + 0.026, headIn(0.006)); }
    else { plank(k, foot, head); wash(k, jag([-0.25, 0, -0.19, -0.38, -0.29][k], 0.04), headIn(0.006)); }
  }
  // a shadow in each joint, so that there is no daylight between the boards
  for (let k = 1; k < 5; k++) for (const sd of [1, -1]) m.grid('dark', 1, 6, (u, v) => { const x = XS[k] + sd * (u - 0.5) * 3 * GAP; return [x, mix(DB + 0.02, doorTop(x) - 0.004, v), DT * (0.5 + 0.05 * sd)]; }, {});

  const nails = [], zf = DT + 0.0004;
  // ── three strap hinges: an empty eye at the edge, the strap drawn out across four boards, split at its end into two scrolls and a leaf
  for (const y of DHY) {
    const x0 = DW + 0.006, x1 = -0.118;
    surfBar(m, STRAP, (s, w) => ({ p: [mix(x0, x1, s), y + w, zf], n: Z }), 8, (s) => mix(0.0285, 0.0165, s), 0.006, { sink: 0.002 });
    m.add(new Mesh().lathe(STRAP, [[0.0058, -0.034], [0.0128, -0.034], [0.0128, -0.017], [0.0128, 0], [0.0128, 0.017], [0.0128, 0.034], [0.0058, 0.034], [0.0058, 0]], { seg: 10, closed: true, uv: BOX, crease: 40 }), T(DW + 0.0125, y, DT * 0.62));
    for (const sg of [1, -1]) {
      const pts = [], n = 10;
      for (let i = 0; i <= n; i++) { const t = i / n, a = -PI / 2 - t * 1.62 * PI, r = mix(0.0285, 0.0078, t ** 0.85); pts.push([x1 - 0.002 + Math.cos(a) * r, y + sg * (0.0355 + Math.sin(a) * r), DT + 0.0031]); }
      bentTube(m, STRAP, 6, pts, (t) => [mix(0.0074, 0.0044, t), 0.0027, 4], Z, { crease: 40 });
    }
    plate(m, STRAP, [[x1 + 0.008, y + 0.0125], [x1 - 0.02, y + 0.0092], [x1 - 0.05, y], [x1 - 0.02, y - 0.0092], [x1 + 0.008, y - 0.0125]], [], DT - 0.001, DT + 0.0048, 0.017, { back: false });
    for (const s of [0.07, 0.25, 0.43, 0.61, 0.79, 0.95]) { const x = mix(x0, x1, s); nail(m, STRAP, [x, y, DT + 0.006], Z, 0.0088, 0.0075); nails.push([x, y]); }
    // where the strap does not reach, the boards are nailed straight to the ledge behind
    for (const x of [-0.252, -0.2]) { const yy = y + (x < -0.22 ? 0.012 : -0.012); nail(m, STRAP, [x, yy, DT], Z, 0.0074, 0.0064); nails.push([x, yy]); }
  }
  // ── the wicket: an iron frame let through the leaf, three bars set arris-forward and a rail behind them
  const fx0 = WX0 - 0.024, fx1 = WX1 + 0.024, fy0 = WY0 - 0.024, fy1 = WY1 + 0.024, hx0 = WX0 + 0.007, hx1 = WX1 - 0.007, hy0 = WY0 + 0.004, hy1 = WY1 - 0.004;
  { const fo = [[fx0, fy0], [fx1, fy0], [fx1, fy1], [fx0, fy1]], fh = [[[hx0, hy0], [hx1, hy0], [hx1, hy1], [hx0, hy1]]];
    m.extrude(STRAP, fo, fh, -0.0015, DT + 0.001, { front: false, back: false, crease: 30 }); plate(m, STRAP, fo, fh, DT + 0.001, DT + 0.0062, 0.022, { back: false }); plate(m, STRAP, fo, fh, -0.003, -0.0015, 0.034, { front: false });
    for (const [x, y] of [[fx0 + 0.011, fy0 + 0.011], [fx1 - 0.011, fy0 + 0.011], [fx0 + 0.011, fy1 - 0.011], [fx1 - 0.011, fy1 - 0.011], [(fx0 + fx1) / 2, fy0 + 0.0105], [(fx0 + fx1) / 2, fy1 - 0.0105], [fx0 + 0.0105, (fy0 + fy1) / 2], [fx1 - 0.0105, (fy0 + fy1) / 2]]) nail(m, BRASS, [x, y, DT + 0.0062], Z, 0.0062, 0.0054);
    const zc = DT * 0.5;
    for (const k of [-1, 0, 1]) { const x = (hx0 + hx1) / 2 + k * (hx1 - hx0) / 4, r = 0.0056; m.loft(BAR, [hy0 - 0.002, hy1 + 0.002].map((y) => [[x + r, y, zc], [x, y, zc + r], [x - r, y, zc], [x, y, zc - r]]), { uv: BOX, crease: 30 }); }
    m.box(BAR, [hx0 - 0.002, (hy0 + hy1) / 2 - 0.0045, zc - 0.0105], [hx1 + 0.002, (hy0 + hy1) / 2 + 0.0045, zc - 0.0025], {}); }
  // ── the knocker: the city's charge made of iron and latten — a bell, and round it the ring that is lifted to strike
  { const bx = -0.002, by = -0.012, Rb = 0.041, Hb = 0.09, kz = 0.6;
    const bell = [[0.9, 0], [0.99, 0.02], [1, 0.05], [0.95, 0.082], [0.99, 0.096], [0.915, 0.13], [0.83, 0.19], [0.71, 0.3], [0.61, 0.44], [0.545, 0.59], [0.5, 0.71], [0.545, 0.732], [0.485, 0.79], [0.445, 0.85], [0.365, 0.905], [0.25, 0.94], [0, 0.958]].map(([r, y]) => [r * Rb, y * Hb]);
    const half = (mat, prof) => m.add(new Mesh().lathe(mat, [[0, prof[0][1]], ...prof], { seg: 12, a0: 0, a1: PI, uv: BOX, crease: 30 }).deform((p) => [p[0], p[1], p[2] * kz]), T(bx, by, DT - 0.001));
    half(BRASS, bell); half(STRAP, [[0.2, -0.2], [0.26, -0.15], [0.2, -0.08], [0.09, -0.04], [0.085, 0.01]].map(([r, y]) => [r * Rb, y * Hb]));
    const sy = by + Hb + 0.019, RR = 0.073, rc = [bx, sy - RR + 0.0045, DT + 0.0165];
    // the plate and the staple it hangs from
    plate(m, STRAP, [[-0.03, -0.012], [-0.02, -0.022], [0, -0.027], [0.02, -0.022], [0.03, -0.012], [0.03, 0.012], [0.02, 0.022], [0, 0.027], [-0.02, 0.022], [-0.03, 0.012]].map(([x, y]) => [bx + x, sy + y]), [], DT - 0.001, DT + 0.0048, 0.019, { back: false });
    bentTube(m, STRAP, 6, [[bx - 0.016, sy, DT + 0.003], [bx - 0.015, sy, DT + 0.019], [bx - 0.008, sy, DT + 0.028], [bx + 0.008, sy, DT + 0.028], [bx + 0.015, sy, DT + 0.019], [bx + 0.016, sy, DT + 0.003]], () => [0.005, 0.005, 2.6], [0, 1, 0], { crease: 40 });
    for (const sx of [-1, 1]) for (const yy of [-0.013, 0.013]) nail(m, BRASS, [bx + sx * 0.022, sy + yy, DT + 0.0048], Z, 0.0046, 0.004);
    // the ring: eight-sided iron, swollen where it strikes; it hangs a little off the boards
    const fr = [], N = 28; for (let i = 0; i < N; i++) { const a = i / N * TAU, k = 1 + 0.75 * Math.max(0, -Math.sin(a)) ** 10; fr.push({ p: [rc[0] + Math.cos(a) * RR, rc[1] + Math.sin(a) * RR, rc[2] - 0.004 * Math.sin(a)], n: mul([Math.cos(a), Math.sin(a), 0], k), b: mul(Z, k) }); }
    m.sweep(STRAP, Array.from({ length: 8 }, (_, k) => { const a = (k + 0.5) / 8 * TAU; return [Math.cos(a) * 0.0078, Math.sin(a) * 0.0078]; }), fr, { closed: true, loop: true, uv: BOX, crease: 40 });
    // the stud it strikes
    m.add(new Mesh().lathe(STRAP, [[0, 0], [0.017, 0], [0.017, 0.004], [0.012, 0.008], [0, 0.0095]], { seg: 8, uv: BOX, crease: 34 }), X(T(bx, rc[1] - RR, DT), RX(PI / 2))); }
  // ── the lock, on the meeting board
  { const lx = -0.224, ly = -0.232, w = 0.036, h = 0.056, kc = 0.012;
    const ol = [[-w, -h * 0.5], [-w * 0.5, -h * 0.86], [0, -h], [w * 0.5, -h * 0.86], [w, -h * 0.5], [w, h * 0.82], [w * 0.78, h], [-w * 0.78, h], [-w, h * 0.82]].map(([x, y]) => [lx + x, ly + y]);
    const kh = []; for (let i = 0; i <= 8; i++) { const a = (-50 + 280 * i / 8) * D; kh.push([lx + 0.0095 * Math.cos(a), ly + kc + 0.0095 * Math.sin(a)]); } kh.push([lx - 0.0078, ly + kc - 0.034], [lx + 0.0078, ly + kc - 0.034]);
    plate(m, STRAP, ol, [kh], DT - 0.001, DT + 0.0058, 0.019, { back: false });
    m.box('dark', [lx - 0.014, ly + kc - 0.04, DT - 0.0006], [lx + 0.014, ly + kc + 0.014, DT + 0.0012], {});
    for (const [x, y] of [[-w * 0.68, h * 0.72], [w * 0.68, h * 0.72], [-w * 0.68, -h * 0.36], [w * 0.68, -h * 0.36]]) nail(m, BRASS, [lx + x, ly + y, DT + 0.0058], Z, 0.0054, 0.0046); }
  // ── an iron shoe on its foot, nailed through
  m.box(STRAP, [-DW - 0.003, DB - 0.004, -0.0036], [DW + 0.003, DB + 0.056, DT + 0.0042], { ch: 0.003 });
  for (const x of [-0.235, -0.141, -0.047, 0.047, 0.141, 0.235]) { nail(m, STRAP, [x, DB + 0.03, DT + 0.0042], Z, 0.0082, 0.007); rivet(m, STRAP, [x, DB + 0.03, -0.0036], NZ, 0.0046, { h: 0.003, seg: 5 }); }

  // ── behind: three ledges and a brace, the points of the nails clenched over
  const timber = (q, tint) => m.add(tintAll(uvMap(q, (p, nn) => (Math.abs(nn[0]) > 0.7 ? [p[2], p[1]] : [p[1], p[0]])), tint));
  for (const y of DHY) timber(new Mesh().box(OAK, [-0.262, y - 0.034, -0.021], [0.262, y + 0.034, 0], { ch: 0.004 }), 96);
  { const ang = Math.atan2(-0.192, 0.4), L = Math.hypot(0.4, 0.192) - 0.012; m.add(tintAll(uvMap(new Mesh().box(OAK, [-L / 2, -0.03, -0.0195], [L / 2, 0.03, 0], { ch: 0.004 }), (p) => [p[1], p[0]]), 112), X(T(0, -0.23, 0), RZ(ang))); }
  for (const [x, y] of nails) nail(m, STRAP, [x, y, -0.021], NZ, 0.0046, 0.0028);
  // ── the handle: where the fist of the left hand closes. An ash bar bound in hide, on two iron stirrups bolted to the ledges
  const G = mul(GRIP_CENTRE, HAND), gx = DOOR_AT[1] - G[1], gy = G[0] - DOOR_AT[0], gz = G[2] - DOOR_AT[2], HL = 0.098;
  { const p = [[0, -HL]]; for (let i = 0; i <= 12; i++) p.push([0.0152 * (0.95 + 0.09 * Math.sin(PI * i / 12)) + (i % 2 ? 0.0009 : 0), mix(-HL + 0.002, HL - 0.002, i / 12)]); p.push([0, HL]);
    m.add(new Mesh().lathe(HIDE, p, { seg: 10, uv: BOX, crease: 60 }), T(gx, gy, gz)); }
  for (const sy of [-1, 1]) {
    const ye = gy + sy * (HL - 0.008), yf = gy + sy * 0.118;
    bentTube(m, STRAP, 8, [[gx, ye, gz - 0.02], [gx, ye, gz + 0.004], [gx, ye, gz + 0.03], [gx, mix(ye, yf, 0.55), gz + 0.084], [gx, yf, -0.034], [gx, yf, -0.0205]], (t) => [0.0155, 0.0044, 4], [0, sy, 0], { crease: 40 });
    m.box(STRAP, [gx - 0.02, yf - 0.016, -0.0262], [gx + 0.02, yf + 0.016, -0.0205], { ch: 0.0016 });
    for (const dx of [-0.0115, 0.0115]) rivet(m, BRASS, [gx + dx, yf, -0.0262], NZ, 0.0044, { seg: 6 });
  }
  // ── the forearm lies between the upper ledges: a quilted pad under it, a strap over it
  { const x0 = 0.03, x1 = 0.236, ya = -0.06, yb = 0.12;
    m.grid(PAD, 10, 7, (u, v) => { const x = mix(x0, x1, u), y = mix(ya, yb, v), e = Math.min(u, 1 - u, v, 1 - v), pil = (0.5 - 0.5 * Math.cos(TAU * 3 * u)) ** 0.7 * (0.5 - 0.5 * Math.cos(TAU * 2 * v)) ** 0.7; return [x, y, -0.0004 - (0.004 + 0.0095 * pil) * smooth(0, 0.09, e)]; }, { flip: true });
    const sx = 0.118, hl = 0.089, n = 16, pts = [];
    for (let i = 0; i <= n; i++) { const a = PI * i / n; pts.push([sx, gy - Math.cos(a) * hl, -0.002 - Math.sin(a) ** 0.62 * 0.172]); }
    bentTube(m, HIDE, 8, pts, () => [0.021, 0.003, 4], [0, 1, 0], { crease: 40 });
    for (const sy of [-1, 1]) { const y = gy + sy * hl; m.box(STRAP, [sx - 0.015, y - 0.011, -0.0056], [sx + 0.015, y + 0.011, 0], { ch: 0.001 }); rivet(m, BRASS, [sx, y, -0.0056], NZ, 0.0044, { seg: 6 }); }
    // its buckle
    const k = 3, p = pts[k], tng = norm(sub(pts[k + 1], pts[k - 1])); let off = norm(cross([1, 0, 0], tng)); if (off[2] > 0) off = mul(off, -1);
    const loop = [], nn = [], w = 0.026, h = 0.0092, c = 0.003;
    for (const [a, b] of [[-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c]]) { loop.push(add(p, add(add(mul([1, 0, 0], a), mul(tng, b)), mul(off, 0.003)))); nn.push(off); }
    bead(m, BRASS, loop, nn, 0.002, { seg: 4, loop: true });
    bead(m, BRASS, [add(p, add(mul(tng, -h), mul(off, 0.0045))), add(p, add(mul(tng, h * 1.1), mul(off, 0.0045)))], [off, off], 0.0013, { seg: 4 }); }
  m.transform(DOOR_M);
  const toHand = (d) => [DOOR_AT[0] + d[1], DOOR_AT[1] - d[0], DOOR_AT[2] + d[2]];
  return { mesh: m, centre: toHand([0, 0, DT]), w: 2 * DW, h: 1, hLow: doorTop(DW) - DB, t: DT, wicket: toHand([(hx0 + hx1) / 2, (hy0 + hy1) / 2, DT / 2]), wicketSize: [hx1 - hx0, hy1 - hy0], grip: G };
}

/* ───────────────────────────── the rig ───────────────────────────── */

const KSH = [0.232, 1.558, -0.005];                                                       // the kit's shoulder
const J = { hips: [0, 0.96 + DY, 0], waist: WAIST, neck: lift([0, NECK_Y, 0.006]), shL: lift([0.335, 1.5, 0]) };
J.hipL = [0.094 * LEG_XZ, 0.96 * LEG_Y, 0]; J.knL = [0.122 * LEG_XZ, 0.515 * LEG_Y, 0.014 * LEG_XZ]; J.anL = [0.146 * LEG_XZ, 0.098 * LEG_Y, -0.012 * LEG_XZ];
const UPPER = 0.305 * ARM, FORE = 0.262 * ARM;
// rest arm: hanging well out from the cask, a little forward, the elbow bent about twenty degrees and pointing back
J.wrL = add(J.shL, mul(norm([0.36, -1, 0.16]), 0.558 * ARM));
J.elL = ik2(J.shL, J.wrL, UPPER, FORE, [0.3, 0.05, -1]);
const mirror = (p) => [-p[0], p[1], p[2]];
for (const k of ['sh', 'el', 'wr', 'hip', 'kn', 'an']) J[k + 'R'] = mirror(J[k + 'L']);
const frameOf = (pivot, child, bend) => { const Y = norm(sub(child, pivot)), Z = norm(sub(bend, mul(Y, dot(bend, Y)))), Xa = cross(Y, Z); return [Xa[0], Y[0], Z[0], Xa[1], Y[1], Z[1], Xa[2], Y[2], Z[2]]; };

/**
 * Build the keeper. Returns { parts: {name: Mesh (kit size, pivot at the origin)}, rig (kit size), J, clothMats, scale }.
 */
export function foeRig() {
  const parts = {}, put = (name, mesh, pivot) => { parts[name] = pivot ? mesh.transform(T(-pivot[0], -pivot[1], -pivot[2])) : mesh; };
  const up = T(0, DY, 0), stoop = X(T(...WAIST), RX(STOOP), T(-WAIST[0], -WAIST[1], -WAIST[2]), up);

  // ── pelvis: the belt and the skirt of plates
  const pel = new Mesh(); skirt(pel);
  // the hook the keys hang on: a forged arm standing off the belt at its right hip, so that they swing clear of the skirt
  const KPH = -38 * D, kb = skirtPt(KPH, 1.022, 0.0135), kn = skirtN(KPH, 1.022, 0.0135), kOut = (d, dy = 0) => add(add(kb, mul(kn, d)), [0, dy, 0]), keyAt = kOut(0.072, -0.027);
  bentTube(pel, STRAP, 8, [kOut(-0.004), kOut(0.03), kOut(0.058, -0.003), kOut(0.076, -0.012), kOut(0.079, -0.024), kOut(0.072, -0.032), kOut(0.064, -0.027)], () => [0.0056, 0.0044, 3], [0, 1, 0], { crease: 40 });
  pel.transform(up); put('pelvis', pel, J.hips);

  // ── torso: the cask, the collar, the two towers
  const tk = new Mesh(); cuirass(tk); gorget(tk); turret(tk, 1); turret(tk, -1);
  tk.transform(stoop); put('torso', tk, J.waist);

  // ── head
  const helm = new Mesh().add(gateHelm(), X(T(...J.neck), RX(STOOP + HEAD_TILT), T(0, 0.0, 0.004), S(HELM)));
  put('head', helm, J.neck);

  // ── arms (built for +X at the kit's shoulder, then drawn out, thickened and carried to the shoulder)
  const sh0 = KSH, wr0 = add(sh0, mul(sub(J.wrL, J.shL), 1 / ARM)), el0 = add(sh0, mul(sub(J.elL, J.shL), 1 / ARM));
  const armL = { upper: new Mesh(), elbow: new Mesh(), fore: new Mesh() };
  K.arm(IRON, STRAP, 1, sh0, el0, wr0, armL);
  { const dU = norm(sub(el0, sh0)), dF = norm(sub(wr0, el0)), out = norm([1, -0.1, -0.25]);
    const A = add(sh0, mul(dU, 0.02)), B = add(el0, mul(dU, -0.015)), secU = (t) => [mix(0.058, 0.048, t), mix(0.062, 0.051, t), 2.1];
    limbTube(armL.upper, MAIL, 16, A, B, out, [[-0.05, 0.0615, 0.0655, 2.1], [0.12, 0.0612, 0.065, 2.1], [0.3, 0.0585, 0.062, 2.1], [0.33, 0.052, 0.056, 2.1]], { crease: 30 });
    limbLames(armL.upper, IRON, A, B, out, secU, [[0.36, 0.66, 0.0056], [0.6, 0.88, 0.0056]]);
    const A2 = add(el0, mul(dF, 0.035)), B2 = add(wr0, mul(dF, -0.03));
    limbStrap(armL.fore, A2, B2, out, 0.2, 0.0492, 0.048, { hw: 0.017, n: 7, r: 0.0042 }); limbStrap(armL.fore, A2, B2, out, 0.62, 0.0448, 0.0432, { hw: 0.015, n: 7, r: 0.004 });
    fanPlate(armL.elbow, STRAP, add(el0, mul(norm([0.5, -0.1, -1]), 0.058)), norm([0.5, -0.1, -1]), [0, 1, 0], 0.03, { boss: 0.016, rim: 0.005, seg: 12 }); }
  fatten(armL.upper, sh0, el0, ARM_FAT); fatten(armL.fore, el0, wr0, ARM_FAT, FORE_FAT); armL.elbow.transform(X(T(...el0), S(1 + (ARM_FAT - 1) * 0.8), T(-el0[0], -el0[1], -el0[2])));
  const armM = X(T(...J.shL), S(ARM), T(-sh0[0], -sh0[1], -sh0[2]));
  for (const k of ['upper', 'elbow', 'fore']) armL[k].transform(armM);
  const paulL = pauldron(sh0, el0).transform(X(T(...J.shL), RX(STOOP), S(1.52), T(-sh0[0], -sh0[1], -sh0[2]))), paulR = new Mesh().add(paulL, S(-1, 1, 1));

  // ── legs: the kit's, shortened and thickened; the sabatons are its own
  const legInfo = {}, legL = { thigh: new Mesh(), knee: new Mesh(), shin: new Mesh(), foot: new Mesh() };
  K.leg(IRON, STRAP, 0, { split: legL, info: legInfo });
  { const { Hp, Kn, An, front } = legInfo, A = lerp(Hp, Kn, 0.1), B = lerp(Hp, Kn, 0.93);
    limbStrap(legL.thigh, A, B, front, 0.72, 0.0775, 0.0825, { hw: 0.022, n: 9, r: 0.0046 });
    const A3 = [Kn[0], Kn[1] - 0.06, Kn[2]];
    limbStrap(legL.shin, A3, An, front, 0.2, 0.0685, 0.077, { hw: 0.02, n: 9, r: 0.0044, e: 2.1 }); limbStrap(legL.shin, A3, An, front, 0.86, 0.0495, 0.056, { hw: 0.018, n: 8, r: 0.004, e: 2.1 });
    stud(legL.knee, BRASS, [Kn[0], Kn[1], Kn[2] + 0.008 + 0.094], [0, 0, 1], 0.012); }
  const legM = S(LEG_XZ, LEG_Y, LEG_XZ);
  for (const k of ['thigh', 'knee', 'shin']) legL[k].transform(legM);
  const footL = new Mesh().add(sabaton(), X(T(J.anL[0], 0, J.anL[2]), RY(legInfo.yaw), S(FOOT)));

  const M = S(-1, 1, 1), mir = (mesh) => new Mesh().add(mesh, M);
  put('pauldronL', paulL, J.shL); put('pauldronR', paulR, J.shR);
  for (const [nm, mesh, piv] of [['upper', armL.upper, 'sh'], ['elbow', armL.elbow, 'el'], ['fore', armL.fore, 'el'],
    ['thigh', legL.thigh, 'hip'], ['knee', legL.knee, 'kn'], ['shin', legL.shin, 'kn'], ['foot', footL, 'an']]) {
    put(nm + 'R', mir(mesh), J[piv + 'R']); put(nm + 'L', mesh, J[piv + 'L']);
  }
  // ── gauntlets, big, closed to grip
  const hand = (thumbX) => gauntlet(thumbX).transform(S(HAND));
  put('handL', hand(1)); put('handR', hand(-1));
  // ── the mace, the door, the keys
  const mc = mace(); put('weapon', mc.mesh);
  const dr = door(); put('offhand', dr.mesh);
  const ky = keys(); put('keys', ky.mesh.transform(RY(Math.atan2(kn[0], kn[2]))));      // (a hanging piece keeps its +Z toward where the body faces: turn the ring to lie along the skirt)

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
  ].map((p) => ({ ...p, mesh: 'gatekeeper/' + p.name }));
  const top = (name) => { const q = list.find((e) => e.name === name); return parts[name].bounds().hi[1] + J[q.pivot][1]; };
  const rel = (p, piv) => sub(p, piv), sc1 = (x) => +(x * SCALE).toFixed(4), sc3 = (v) => v.map(sc1);
  const rig = {
    scale: 1, height: top('head'), heightAll: Math.max(top('head'), top('torso')),
    joints: Object.fromEntries(['hips', 'waist', 'neck', 'shR', 'shL', 'elR', 'elL', 'wrR', 'wrL', 'hipR', 'hipL', 'knR', 'knL', 'anR', 'anL'].map((k) => [k, J[k]])),
    len: { upper: UPPER, fore: FORE, thigh: len(sub(J.knL, J.hipL)), shin: len(sub(J.anL, J.knL)), ankle: J.anL[1], footLen: (0.102 + 0.2145) * FOOT, footHeel: 0.102 * FOOT },
    frames, parts: list,
    footYaw: { L: legInfo.yaw, R: -legInfo.yaw },
    hand: { grip: mul(GRIP_CENTRE, HAND), axis: [-1, 0, 0], axisR: [-1, 0, 0], axisL: [1, 0, 0], knuckle: [0, 1, 0], back: [0, 0, 1], curls: GRIP_CURLS },
    weapon: mc.info,
    cloth: {},
    dangles: [{ name: 'keys', mesh: 'gatekeeper/keys', part: 'pelvis', pivot: rel(add(keyAt, [0, DY, 0]), J.hips), length: ky.length }],
    // What the left hand carries, in the LEFT hand's frame (wrist at the origin, fingers +Y, back of the hand +Z). gen/foes/build.js
    // copies this as it is and the runtime's rig scales nothing in it, so every length here is ALREADY at the size the asset is
    // built at (× SCALE); a rig shown larger (Rig.K) must multiply by K. face: the unit normal of its front; up: the way its height
    // runs (toward the thumb); hinge: the way its hinge edge lies (toward the elbow); centre: the middle of its FACE; w, h: across
    // and up (h at the tall meeting edge, hLow at the hinge edge); thick: the boards; wicket: the middle of the barred opening it
    // can look through, and its size [across, up]; grip: where the fist closes on the handle (= rig.hand.grip, mirrored for the left);
    // mouth: where it strikes when it is the door that is thrown (a blow marked hand: 'L'): the middle of its face — the runtime's
    // rig takes the 'blade' of such a blow to run from the wrist to there.
    offhand: { kind: 'shield', face: [0, 0, 1], up: [1, 0, 0], hinge: [0, -1, 0], centre: sc3(dr.centre), w: sc1(dr.w), h: sc1(dr.h), hLow: sc1(dr.hLow), thick: sc1(dr.t),
      wicket: sc3(dr.wicket), wicketSize: dr.wicketSize.map(sc1), grip: sc3(dr.grip), mouth: sc3(dr.centre), scale: SCALE },
  };
  return { parts, rig, J, clothMats: [], scale: SCALE };
}
