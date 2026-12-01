// The Warden of the Bridge (守桥人) as rigid armour parts for the runtime's IK rig, with the description of its skeleton.
//
// A hollow harness that has knelt at the bridge for centuries, with something still burning inside it. Blackened, blued
// steel rubbed bare at the edges; sparing tarnished gold. Top-heavy: deep chest, narrow waist, long legs, broad lapped
// pauldrons (the left one larger, with a standing guard beside the neck), big gauntlets, a slight stoop. A tall narrow helm
// flared at the rim like a bell, its sight a narrow cross; behind it, carried on a bracket from the collar, an iron ring
// with radiating spikes — the city's badge is a bell inside a ring, and its sky holds an eclipse. A dull fire shows behind
// the sight and where the plackart has parted from the breast. The cloak and the tabard are not modelled: the runtime
// hangs them as cloth from the anchors given here. A small bell hangs on a chain from the left hip.
//
// Frames. The figure stands on y = 0 at the origin and faces +Z; its right (sword) hand is on −X. Sides are named by its own
// hands: R = −X, L = +X. Body parts are stored in the rest pose of the figure frame, translated so their pivot joint is at the
// origin; hands in the hand frame (wrist at the origin, fingers +Y, back of the hand +Z); the sword in the weapon frame
// (upper grip at the origin, blade +Y, edges ±X, flats ±Z); the bell in its own frame (fixing point at the origin, hanging
// toward −Y). Everything here is at the kit's canonical size (an ordinary man); build.js scales by RIG_SCALE.
import { Mesh } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, mix, clamp, smooth, T, S, RX, X, PI, TAU, DEG } from '../lib/math.js';
import { BOX, lin1, spline1, secPt, angles, limbFrame, place, limbTube, shell, bead, rivet, surfBar, fanPlate, surfNormal, ik2 } from '../kit/statue-lib.js';
import { _parts as K } from '../kit/statue.js';
import { greatSword, breastZ, GRIP_CURLS, GRIP_CENTRE, NECK_Y, WAIST_Y } from './items.js';

const D = DEG;
export const RIG_SCALE = 1.28;
const PLATE = 'wardsteel', GOLD = 'wardgold', IRON = 'wardiron', MAIL = 'wardmail';
// proportions against the kit's ordinary man
const LEG_Y = 1.06, LEG_XZ = 1.05, DY = 0.96 * (LEG_Y - 1);     // longer legs: everything above the hips rides up by DY
const ARM = 1.12, ARM_FAT = 1.15, HAND = 1.3, CHEST_X = 1.2, CHEST_Z = 1.14, STOOP = 6.5 * D, HELM = 0.96, HEAD_TILT = 5 * D;
const wrapPh = (ph) => { ph = ((ph % TAU) + TAU) % TAU; return ph > PI ? ph - TAU : ph; };
const rotX = (p, c, a) => { const y = p[1] - c[1], z = p[2] - c[2], cs = Math.cos(a), sn = Math.sin(a); return [p[0], c[1] + y * cs - z * sn, c[2] + y * sn + z * cs]; };
/** The kit's torso drawn out into a deep chest and broad shoulders (the waist and the neck keep their size). */
const chestW = (y) => smooth(1.2, 1.44, y) * (1 - smooth(1.545, 1.612, y));
const chest = (p) => { const w = chestW(p[1]); return [p[0] * (1 + (CHEST_X - 1) * w), p[1], 0.01 + (p[2] - 0.01) * (1 + (CHEST_Z - 1) * w)]; };
const WAIST = [0, WAIST_Y + DY, 0.004];
/** From the (already broadened) kit torso to the rest pose: lifted with the longer legs, then stooped about the waist. */
const lift = (p) => rotX([p[0], p[1] + DY, p[2]], WAIST, STOOP);
const tor = (p) => lift(chest(p));
/** Front of the broadened breast as a height field z(x, y), kit heights. */
const breastZd = (x, y) => { const w = chestW(y); return 0.01 + (breastZ(x / (1 + (CHEST_X - 1) * w), y) - 0.01) * (1 + (CHEST_Z - 1) * w); };

/* ───────────────────────────── small makers ───────────────────────────── */

/** A ring about centre c in the plane of unit vectors Xa, Ya (radii rx, o.ry); prof: its section [[radial, axial], …]. */
function torus(m, mat, c, Xa, Ya, rx, prof, seg = 40, o = {}) {
  const Za = cross(Xa, Ya), ry = o.ry ?? rx, fr = [];
  for (let i = 0; i < seg; i++) { const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a); fr.push({ p: add(c, add(mul(Xa, ca * rx), mul(Ya, sa * ry))), n: norm(add(mul(Xa, ca * ry), mul(Ya, sa * rx))), b: Za }); }
  m.sweep(mat, prof, fr, { closed: true, loop: true, uv: BOX, crease: o.crease ?? 34 });
}
/** A four-sided spike from `base` along `dir`: half sizes a (across `side`) and b at the foot, drawn to a point. */
function spike(m, mat, base, dir, side, L, a, b, o = {}) {
  const d = norm(dir), s = norm(sub(side, mul(d, dot(side, d)))), u = cross(d, s);
  const ring = (t, k) => { const c = add(base, mul(d, t * L)); return [add(c, mul(s, a * k)), add(c, mul(u, b * k)), add(c, mul(s, -a * k)), add(c, mul(u, -b * k))]; };
  m.loft(mat, [ring(-0.08, 1), ring(0.08, 1), ring(o.waist ?? 0.5, o.mid ?? 0.52), ring(1, 0.04)], { uv: BOX, capStart: true, capEnd: true, crease: 24 });
}
/** v ∈ 0..1 → a value, visiting the given ones at equal steps of v. */
const rows = (ys) => (v) => { const t = clamp(v) * (ys.length - 1), i = Math.min(ys.length - 2, Math.floor(t)); return mix(ys[i], ys[i + 1], t - i); };
/**
 * A lapped lame about a body surface g(ph, y, off): from yT (tucked under the plate above) down to a lip at yB.
 * Returns at(ph, dy): a point on its face dy above the lip.
 */
function lame(m, mat, g, PH, yT, yB, off, o = {}) {
  const lip = o.lip ?? 0.0065, t = o.t ?? 0.0064, dip = o.dip || (() => 0);
  const r = (y, of, k = 1) => PH.map((ph) => g(ph, y + dip(ph) * k, of));
  m.loft(mat, [r(yT, off + 0.0008, 0), r(mix(yT, yB, 0.5), off + t * 0.82, 0.5), r(yB + lip, off + t), r(yB, off + t), r(yB, off + 0.001)], { uv: BOX, capStart: true, capEnd: true, crease: o.crease ?? 24 });
  return (ph, dy = lip * 0.5) => g(ph, yB + dy + dip(ph), off + t * (dy > lip ? 0.94 : 1));
}

/* ───────────────────────────── the helm ───────────────────────────── */

const HA = spline1([[0, 0.133], [0.012, 0.129], [0.036, 0.1165], [0.075, 0.1085], [0.14, 0.105], [0.23, 0.1035], [0.3, 0.0995], [0.345, 0.092], [0.385, 0.078], [0.42, 0.058], [0.446, 0.035], [0.462, 0.011]]);
const HKF = lin1([[0, 0.003], [0.06, 0.011], [0.2, 0.017], [0.3, 0.013], [0.4, 0.004], [0.462, 0]]);
const HELM_TOP = 0.462;
const helmSurf = (ph, y, off = 0, shrink = 1) => { const a = Math.max(0.004, HA(y)[0]), q = secPt(ph, (a + off) * shrink, (a * 1.17 + 0.004 + off) * shrink, 2.2, HKF(y)[0] * shrink, 0, 0.5); return [q[0], y, q[1] + 0.006]; };

/**
 * The warden's helm: tall and narrow, flared at the rim like a bell, its sight a narrow cross with a dull fire behind it.
 * Local origin at the centre of the lower rim, facing +Z, 0.46 tall (kit size) without the lug on its crown.
 */
export function wardenHelm() {
  const m = new Mesh(), H = helmSurf, TH = 0.0042;
  const SE = 60, VS = 3.3, YV0 = 0.118, YH0 = 0.2575, YH1 = 0.2715, YC = 0.352;          // sight: ±SE wide; the upright ±VS wide, from YV0 up to the crown plate
  const panel = (a0, a1, ys, nu) => { const yv = rows(ys); shell(m, PLATE, nu, ys.length - 1, (u, v) => H(mix(a0, a1, u) * D, yv(v)), TH, { crease: 22 }); };
  panel(SE, 360 - SE, [0, 0.012, 0.036, 0.075, 0.14, 0.2, YH0, YH1, 0.31, YC], 28);        // back and sides
  panel(-SE, SE, [0, 0.012, 0.036, 0.075, 0.106, YV0], 16);                                // chin
  for (const sd of [-1, 1]) {
    const a0 = sd > 0 ? VS : -SE, a1 = sd > 0 ? SE : -VS;
    panel(a0, a1, [YV0, 0.13, 0.17, 0.215, 0.246, YH0], 8);                                // cheeks
    panel(a0, a1, [YH1, 0.283, 0.32, YC], 8);                                              // brows
  }
  // crown plate, lapped over the walls: the shoulder and head of the bell
  const PH = angles(40), ring = (y, off = 0) => PH.map((ph) => H(ph, y, off));
  m.loft(PLATE, [ring(YC - 0.016, 0.0006), ring(YC - 0.0155, TH + 0.0008), ring(YC - 0.004, TH + 0.0008), ...[YC + 0.012, 0.385, 0.405, 0.423, 0.438, 0.45, 0.4585].map((y) => ring(y, 0.0012)), PH.map(() => [0, HELM_TOP, 0.006])], { uv: BOX, capStart: true, crease: 20 });
  // darkness inside, and the fire: a band behind the arms of the cross, a strip behind its upright
  m.loft('dark', [0.06, 0.2, 0.34, 0.4].map((y) => PH.map((ph) => H(ph, y, 0, 0.84))), { uv: BOX, capStart: true, capEnd: true });
  m.grid('glow_ember', 16, 2, (u, v) => H(mix(-SE - 3, SE + 3, u) * D, mix(YH0 - 0.013, YH1 + 0.013, v), 0, 0.876), { uvf: (u, v) => [0.03 + u * 0.3, 0.2 + v * 0.07] });
  m.grid('glow_ember', 2, 8, (u, v) => H(mix(-7.5, 7.5, u) * D, mix(YV0 - 0.012, YC - 0.012, v), 0, 0.879), { uvf: (u, v) => [0.16 + u * 0.05, 0.03 + v * 0.3] });
  // the cross edged in tarnished gold
  const g = (ph, y) => H(ph, y, 0), at = (ph, y) => { const p = g(ph, y); return { p, n: surfNormal(g, ph, y, 2e-3, [p[0], 0, p[2] + 0.02]) }; };
  const rad = (y) => HA(y)[0] * 1.1;
  for (const sd of [-1, 1]) {
    for (const [y0, y1] of [[YV0 - 0.014, YH0 - 0.0105], [YH1 + 0.0105, YC - 0.019]])       // beside the upright, below and above the arms
      surfBar(m, GOLD, (s, w) => { const y = mix(y0, y1, s); return at(sd * (VS * D + 0.0052 / rad(y)) + w / rad(y), y); }, 8, 0.0044, 0.0036, { sink: 0.003 });
    for (const y0 of [YH0 - 0.0058, YH1 + 0.0058])                                           // under and over each arm, flared at its end
      surfBar(m, GOLD, (s, w) => at(sd * mix(VS + 0.6, SE + 5, s) * D, y0 + w), 10, (s) => (s > 0.84 ? 0.0044 + 0.004 * Math.sin(PI * (s - 0.84) / 0.16) : 0.0044), 0.0036, { sink: 0.003 });
    // an iron strap down the seam between the face and the back, riveted
    surfBar(m, IRON, (s, w) => { const y = mix(0.03, YC - 0.02, s); return at(sd * SE * D + w / rad(y), y); }, 9, 0.0066, 0.0026, { sink: 0.002 });
    for (const y of [0.05, 0.11, 0.17, 0.225, 0.3]) { const q = at(sd * SE * D, y); rivet(m, PLATE, add(q.p, mul(q.n, 0.0026)), q.n, 0.0042, { seg: 5 }); }
  }
  // the foot of the cross: a lozenge of gold under the upright
  { const q = at(0, YV0 - 0.03); fanPlate(m, GOLD, add(q.p, mul(q.n, 0.001)), q.n, [0, 1, 0], 0.0125, { egg: 0.3, boss: 0.006, rim: 0.003, seg: 4 }); }
  // the bell's mouldings: a rolled rim, two wires above the flare, a riveted seam at the shoulder
  { const pts = PH.map((ph) => H(ph, 0.004, 0.001)), nn = pts.map((p) => norm([p[0], -0.35, p[2] - 0.006])); bead(m, GOLD, pts, nn, 0.0058, { loop: true, seg: 6 }); }
  for (const y of [0.05, 0.0625]) { const pts = PH.map((ph) => H(ph, y, 0.0004)); bead(m, PLATE, pts, pts.map((p) => norm([p[0], 0, p[2] - 0.006])), 0.0027, { loop: true, seg: 5 }); }
  for (let k = 0; k < 16; k++) { const ph = (k + 0.5) / 16 * TAU, gg = (a, y) => H(a, y, TH + 0.0008), p = gg(ph, YC - 0.0098); rivet(m, PLATE, p, surfNormal(gg, ph, YC - 0.0098, 2e-3, [p[0], 0, p[2]]), 0.0046, { seg: 5 }); }
  for (let k = 0; k < 14; k++) { const ph = (k + 0.5) / 14 * TAU, p = H(ph, 0.026, 0); rivet(m, PLATE, p, surfNormal((a, y) => H(a, y, 0), ph, 0.026, 2e-3, [p[0], 0, p[2]]), 0.0044, { seg: 5 }); }
  // the crown fluted like the breast: twelve ribs running up to the lug
  for (let k = 0; k < 12; k++) { const ph = (k + 0.5) / 12 * TAU, gg = (a, y) => H(a, y, 0.0012);
    surfBar(m, PLATE, (s, w) => { const y = mix(YC + 0.015, 0.444, s), a = ph + w / Math.max(0.02, HA(y)[0]), p = gg(a, y); return { p, n: surfNormal(gg, a, y, 2e-3, [p[0], 0.3, p[2] - 0.006]) }; }, 8, (s) => 0.0034 * (1 - 0.62 * s), 0.003, { sink: 0.002 }); }
  // the lug a bell hangs by, on a short neck
  { const c = new Mesh();
    c.lathe(IRON, [[0, -0.008], [0.022, -0.008], [0.019, 0.002], [0.0125, 0.007], [0.0125, 0.01], [0, 0.01]], { seg: 10, uv: BOX, crease: 30 });
    torus(c, IRON, [0, 0.014, 0], [1, 0, 0], [0, 1, 0], 0.0125, [[0.0062, -0.006], [0.0062, 0.006], [-0.0062, 0.006], [-0.0062, -0.006]], 12, { crease: 50 });
    m.add(c, T(0, HELM_TOP, 0.006)); }
  // breaths: a lozenge of holes in the right cheek, a short row in the left
  const hole = (deg, y) => { const q = at(deg * D, y), x = norm(cross(q.n, [0, 1, 0])), u = cross(x, q.n), r = 0.0036, rg = (h) => Array.from({ length: 6 }, (_, k) => { const a = k / 6 * TAU; return add(add(q.p, mul(q.n, h)), add(mul(x, Math.cos(a) * r), mul(u, Math.sin(a) * r))); });
    m.loft('dark', [rg(-0.003), rg(0.0016)], { uv: BOX, capStart: true, capEnd: true, crease: 20 }); };
  for (let r = 0; r < 5; r++) { const cnt = [1, 2, 3, 2, 1][r] + 1; for (let c = 0; c < cnt; c++) hole(-(31 + (c - (cnt - 1) / 2) * 6.6), 0.15 + r * 0.019); }
  for (let r = 0; r < 4; r++) hole(31, 0.16 + r * 0.021);
  return m;
}

/* ───────────────────────────── breast, neck, the ring ───────────────────────────── */

/**
 * The breast and back (after the kit's cuirass), but the plackart has parted from the breast above it across the front,
 * and the fire inside shows in the gap: a chevron of embers pointing at the helm.
 */
function cuirassW(m) {
  const PH = angles(40), tp = K.torsoPt, radial = (p) => norm([p[0], 0, p[2] - 0.01]), GAP = 0.0125;
  const cusp = (ph) => { const a = Math.abs(wrapPh(ph)); return 0.098 * Math.max(0, 1 - a / (56 * D)) ** 1.5 + 0.052 * Math.max(0, 1 - (PI - a) / (44 * D)) ** 1.5; };
  const yPk = (ph) => 1.228 + cusp(ph);                                                    // upper edge of the plackart
  const open = (ph) => 1 - smooth(16 * D, 52 * D, Math.abs(wrapPh(ph)));                   // 1 where the plates have parted
  const yLo = (ph) => yPk(ph) + mix(-0.014, GAP, open(ph));                                // lower edge of the breast
  const up = (s, off, dy = 0) => PH.map((ph) => tp(ph, mix(yLo(ph), 1.43, s) + dy, off));
  m.loft(PLATE, [up(0, -0.018, -0.003), up(0, 0), up(0.1, 0), up(0.36, 0), up(0.68, 0), up(1, 0), ...[1.47, 1.5, 1.525, 1.55, 1.575, 1.605].map((y) => PH.map((ph) => tp(ph, y)))], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  // the plackart, rising to a cusp at the breast and a lower one at the back
  const pk = (s, off) => PH.map((ph) => tp(ph, mix(1.088, yPk(ph), s), off));
  m.loft(PLATE, [pk(0, 0.0005), pk(0.02, 0.009), pk(0.35, 0.009), pk(0.7, 0.009), pk(0.93, 0.009), pk(1, 0.009), pk(1, -0.018)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  const front = [...Array.from({ length: 12 }, (_, i) => 28 + i), ...Array.from({ length: 13 }, (_, i) => i)], arc = (r) => front.map((i) => r[i]);
  const rim = arc(pk(1, 0.0098)); bead(m, PLATE, rim, rim.map(radial), 0.0042, {});
  // the fire, well inside the gap
  for (const sx of [-1, 1]) m.grid('glow_ember', 12, 1, (u, v) => { const ph = sx * mix(0, 56, u) * D; return tp(ph, mix(yPk(ph) - 0.007, yLo(ph) + 0.007, v), -0.0125); }, { flip: sx < 0, uvf: (u, v) => [0.26 + sx * u * 0.22, 0.31 + v * 0.05] });
  // a second, lower lame echoing the cusp, and a V-shaped stop-rib under the throat
  const pk2 = (s, off) => PH.map((ph) => tp(ph, mix(1.088, 1.165 + cusp(ph) * 0.72, s), off));
  m.loft(PLATE, [pk2(0, 0.0095), pk2(0.02, 0.0155), pk2(0.6, 0.0155), pk2(0.9, 0.0155), pk2(1, 0.0155), pk2(1, 0.006)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  const rim2 = arc(pk2(1, 0.016)); bead(m, PLATE, rim2, rim2.map(radial), 0.0034, {});
  const vr = [], vn = [];
  for (let i = -8; i <= 8; i++) { const ph = i / 8 * 36 * D, y = 1.425 + 0.062 * Math.abs(i / 8) ** 0.9, g = (a, yy) => tp(a, yy, 0.001), p = g(ph, y); vr.push(p); vn.push(surfNormal(g, ph, y, 2e-3, radial(p))); }
  bead(m, PLATE, vr, vn, 0.0046, { seg: 6 });
  // Gothic flutes fanning from above the gap toward the armholes
  const g = (ph, y) => tp(ph, y, 0.0006), ends = [[24, 1.452], [36, 1.462], [49, 1.455], [61, 1.438]];
  for (const sx of [-1, 1]) ends.forEach(([phE, yE], k) => {
    const ph0 = (10 + 9.5 * k) * D, y0 = yLo(ph0) + 0.015;
    surfBar(m, PLATE, (s, w) => { const y = mix(y0, yE, s), ph = sx * mix(ph0, phE * D, s ** 1.2) + w / 0.2; const p = g(ph, y); return { p, n: surfNormal(g, ph, y, 2e-3, [p[0], 0, p[2] + 0.02]) }; }, 10, (s) => 0.0032 * (0.45 + 0.55 * Math.sin(PI * s)), 0.0036, { sink: 0.002 });
  });
  // rivets along the plackart, under its rim
  for (const sx of [-1, 1]) for (const deg of [9, 21, 33, 46, 62, 80]) { const ph = sx * deg * D, gg = (a, y) => tp(a, y, 0.009), y = yPk(ph) - 0.017, p = gg(ph, y); rivet(m, PLATE, p, surfNormal(gg, ph, y, 2e-3, radial(p)), 0.0042, { seg: 5 }); }
  // mail in the armholes
  for (const sx of [-1, 1]) shell(m, MAIL, 8, 5, (u, v) => { const e = Math.sin(PI * u) ** 0.6; return tp(sx * mix(56, 128, u) * D, mix(1.34 + 0.05 * (1 - e), 1.5, v), 0.0045); }, 0.006, { flip: sx < 0, crease: 30 });
}

const AV = lin1([[1.46, 0.262, 0.18], [1.5, 0.258, 0.176], [1.525, 0.242, 0.166], [1.55, 0.208, 0.153], [1.575, 0.165, 0.138], [1.6, 0.126, 0.124], [1.63, 0.106, 0.114], [1.7, 0.098, 0.108]]);
const avPt = (ph, y, off = 0) => { const [a, b] = AV(y), q = secPt(ph, a + off, b + off, 2.2); return [q[0], y, q[1] + 0.002]; };
/** Lower edge of the kit's mail mantle. */
const avEdge = (ph) => 1.497 - 0.022 * Math.max(0, Math.cos(ph)) ** 2 - 0.014 * Math.max(0, -Math.cos(ph)) ** 2;

/** The mail mantle that spreads from the collar over the shoulders and the top of the breast (the kit's, in finer rows, its edge dagged). */
function mantle(m) {
  const PH = angles(36), rowsN = 12, rings = [];
  const ring = (s, off, dag = 0) => PH.map((ph, i) => { const y = mix(1.632, avEdge(ph), s + (i % 3 === 1 ? dag : 0)), [a, b] = AV(y), q = secPt(ph, a + off, b + off, 2.2); return [q[0], y, q[1] + 0.002]; });
  rings.push(PH.map((ph) => { const q = secPt(ph, 0.098, 0.108, 2.2); return [q[0], 1.7, q[1] + 0.002]; }));
  for (let r = 0; r < rowsN; r++) rings.push(ring(r / rowsN, 0.0012), ring((r + 1) / rowsN - 0.012, 0.0048));
  rings.push(ring(1, 0.0075), ring(1.035, 0.0075, 0.07), ring(1.035, -0.008, 0.07));
  m.loft(MAIL, rings, { uv: BOX, capStart: true, capEnd: true, crease: 30 });
}
/** A plate collar over the mail mantle: a standing collar inside the helm's mouth and two lames below it. Kit torso frame. */
function gorget(m) {
  const PH = angles(36);
  m.loft(PLATE, [[1.596, 0.002], [1.625, 0.002], [1.646, 0.002], [1.646, -0.006], [1.6, -0.006]].map(([y, off]) => PH.map((ph) => avPt(ph, y, off))), { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  lame(m, PLATE, avPt, PH, 1.624, 1.59, 0.0055, { t: 0.0056 });
  const lB = lame(m, PLATE, avPt, PH, 1.602, 1.566, 0.0075, { t: 0.006, dip: (ph) => -0.02 * Math.max(0, Math.cos(ph)) ** 8 });
  const lip = PH.map((ph) => lB(ph)); bead(m, PLATE, lip, lip.map((p) => norm([p[0], -0.5, p[2]])), 0.0036, { loop: true, seg: 6 });
  for (let k = 0; k < 14; k++) { const ph = (k + 0.5) / 14 * TAU, p = lB(ph, 0.016); rivet(m, PLATE, p, norm([p[0], 0.7 * Math.hypot(p[0], p[2]), p[2]]), 0.004, { seg: 5 }); }
}
/**
 * The guard that stands beside the neck on the left shoulder: a tall curved plate with a rolled lip, flaring outward.
 * Built in the broadened torso frame (kit heights), so it is not sheared by the broadening; its foot is inside the pauldron.
 */
function neckGuard(m) {
  const a0 = 34 * D, a1 = 140 * D, y0 = 1.575, Hh = 0.136;
  const f = (u, v) => { const ph = mix(a0, a1, u), e = Math.sin(PI * u) ** 0.6, h = Hh * (0.3 + 0.7 * e), fl = v * v; return [Math.sin(ph) * (0.2 + 0.026 * fl + 0.008 * e) + 0.01, y0 + h * v, Math.cos(ph) * (0.166 + 0.022 * fl) - 0.004]; };
  const sh = shell(m, PLATE, 14, 5, f, 0.0056, { crease: 26, ne: 0.02 });
  const top = []; for (let i = 0; i <= 14; i++) top.push(sh.P[5 * sh.w + i]);
  bead(m, GOLD, top, top.map((p) => norm([p[0], 0.25, p[2]])), 0.0052, { seg: 6 });
  for (const u of [0.3, 0.5, 0.7]) { const pts = [], nn = []; for (let j = 2; j <= 9; j++) { const p = f(u, j / 10); pts.push(p); nn.push(norm([p[0], 0, p[2]])); } bead(m, PLATE, pts, nn, 0.0034, { seg: 5, flat: 1.3 }); }
  for (const u of [0.1, 0.2, 0.4, 0.6, 0.8, 0.9]) { const v = 0.9 - 0.05 * Math.sin(PI * u), p = f(u, v); rivet(m, PLATE, p, norm([p[0], 0, p[2]]), 0.0042, { seg: 5 }); }
}
/**
 * The ring behind the head: iron, a gilt bead on its face, short spikes radiating like a corona; carried on a bracket
 * bolted to the back of the collar. Built in the broadened torso frame (kit heights).
 */
const HALO = { c: [0, NECK_Y + 0.285, -0.215], R: 0.215, tilt: 10 * D };
function halo(m) {
  const { c, R, tilt } = HALO, Xa = [1, 0, 0], Ya = [0, Math.cos(tilt), -Math.sin(tilt)], Za = cross(Xa, Ya);
  const at = (a, r = R) => add(c, add(mul(Xa, Math.cos(a) * r), mul(Ya, Math.sin(a) * r)));
  torus(m, IRON, c, Xa, Ya, R, [[0.0125, -0.0085], [0.0125, 0.0045], [0.0085, 0.0085], [-0.0085, 0.0085], [-0.0125, 0.0045], [-0.0125, -0.0085]], 48, { crease: 30 });
  torus(m, GOLD, add(c, mul(Za, 0.0085)), Xa, Ya, R, [[0.005, -0.002], [0.005, 0.0016], [0.0026, 0.004], [-0.0026, 0.004], [-0.005, 0.0016], [-0.005, -0.002]], 48, { crease: 50 });
  const N = 26;
  for (let k = 0; k < N; k++) {
    const a = PI / 2 + (k - N / 2 + 0.5) / N * TAU, sy = Math.sin(a); if (sy < -0.6) continue;         // none over the shoulders
    const n = add(mul(Xa, Math.cos(a)), mul(Ya, sy)), tang = add(mul(Xa, -sy), mul(Ya, Math.cos(a))), long = k % 2 === 0;
    spike(m, IRON, at(a, R + 0.009), n, tang, long ? 0.108 : 0.054, long ? 0.0105 : 0.008, long ? 0.0072 : 0.006, { waist: 0.45, mid: long ? 0.5 : 0.56 });
  }
  // the bracket: a block bolted to the back of the collar, a post and two stays up to the ring
  m.box(IRON, [-0.04, 1.572, -0.172], [0.04, 1.622, -0.128], { ch: 0.006 });
  for (const sd of [-1, 0, 1]) limbTube(m, IRON, 6, [sd * 0.03, 1.612, -0.162], at((-90 + sd * 32) * D), [0, 0, -1], [[-0.08, 0.0095, 0.008, 2.6], [0.5, 0.008, 0.007, 2.6], [1.04, 0.0095, 0.008, 2.6]], { crease: 40 });
  for (const sx of [-1, 1]) rivet(m, GOLD, [sx * 0.024, 1.592, -0.172], [0, 0, -1], 0.0062, { seg: 6 });
}
/** The city's badge on the breast, above the point of the gap: a bell in a ring. Broadened torso frame. */
function badge(m) {
  const c = new Mesh(), h = 0.112, cy = 1.4, sink = 0.002;
  const ringOn = (cx, cyy, R, t, hh, seg) => { const fr = []; for (let i = 0; i < seg; i++) { const a = i / seg * TAU; fr.push({ p: [cx + R * Math.cos(a), cyy + R * Math.sin(a), 0], n: [Math.cos(a), Math.sin(a), 0], b: [0, 0, 1] }); } c.sweep(GOLD, [[t, -sink], [t, hh * 0.45], [t * 0.55, hh], [-t * 0.55, hh], [-t, hh * 0.45], [-t, -sink]], fr, { closed: true, loop: true, uv: BOX, crease: 34 }); };
  ringOn(0, cy, 0.3 * h, 0.03 * h, 0.0046, 36);
  const Hb = 0.33 * h, Rb = 0.15 * h, by = cy - 0.19 * h;
  const prof = [[0.9, 0], [0.99, 0.02], [1, 0.05], [0.95, 0.082], [0.99, 0.096], [0.94, 0.112], [0.915, 0.13], [0.83, 0.19], [0.71, 0.3], [0.61, 0.44], [0.545, 0.59], [0.5, 0.71], [0.545, 0.732], [0.49, 0.755], [0.485, 0.79], [0.445, 0.85], [0.365, 0.905], [0.25, 0.94], [0.12, 0.955], [0, 0.958]].map(([r, y]) => [r * Rb, y * Hb]);
  const half = (profile) => { const b = new Mesh().lathe(GOLD, [[0, profile[0][1]], ...profile], { seg: 12, a0: 0, a1: PI, uv: BOX, crease: 30 }); b.deform((p) => [p[0], p[1], p[2] * 0.3]); const ol = [...profile.map((q) => [q[0], q[1]]), ...profile.slice(0, -1).reverse().map((q) => [-q[0], q[1]])]; b.extrude(GOLD, ol, [], -0.0005, 0, { front: false, side: false }); c.add(b, T(0, by, -sink)); };
  half(prof); half([[0.2, -0.2], [0.26, -0.15], [0.2, -0.08], [0.09, -0.04], [0.085, 0.01]].map(([r, y]) => [r * Rb, y * Hb]));
  ringOn(0, by + Hb * 0.958 + 0.03 * h, 0.032 * h, 0.012 * h, 0.0036, 14);
  c.subdivide(0.008);
  c.deform((p) => [p[0], p[1], p[2] + breastZd(p[0], p[1]) + 0.0008]);
  m.add(c);
}

/* ───────────────────────────── shoulders, limbs, hips ───────────────────────────── */

/**
 * Shoulder defence for the +X side: lapped plates following the line neck → shoulder point → upper arm, each a ridged
 * saddle with hanging wings (after the kit's pauldron, made broader and deeper, with riveted, beaded lips). big: five plates.
 */
function pauldron(Sh, El, big) {
  const m = new Mesh(), dU = norm(sub(El, Sh));
  const C0 = big ? [0.125, 1.54, -0.005] : [0.1, 1.545, -0.005], Cc = [Sh[0] + (big ? 0.062 : 0.058), Sh[1] + (big ? 0.036 : 0.032), -0.005], C2 = add(Sh, mul(dU, big ? 0.25 : 0.215));
  const bez = (t) => [0, 1, 2].map((k) => (1 - t) ** 2 * C0[k] + 2 * t * (1 - t) * Cc[k] + t * t * C2[k]);
  const tan = (t) => norm([0, 1, 2].map((k) => 2 * (1 - t) * (Cc[k] - C0[k]) + 2 * t * (C2[k] - Cc[k])));
  const rn = lin1([[0, 0.05], [0.45, 0.08], [1, 0.069]]), rb = lin1([[0, 0.102], [0.42, 0.122], [0.7, 0.096], [1, 0.082]]);
  const frameAt = (t) => { const T_ = tan(t); let Bf = [0, 0, 1]; Bf = norm(sub(Bf, mul(T_, dot(Bf, T_)))); return { Bf, Nn: cross(Bf, T_) }; };
  // the wings (beyond ±90°) hang parallel to one fixed direction per plate (tw), so they cannot fold over on the inside of the shoulder bend
  const surf = (t, ph, off, tw) => {
    const c = bez(t), { Bf, Nn } = frameAt(t), a = Math.abs(ph), h = PI / 2, RN = rn(t)[0] + off, RB = rb(t)[0] + off;
    const ridge = 1 + 0.2 * Math.max(0, 1 - a / (18 * D)), bb = RB * Math.sin(Math.min(a, h)) * Math.sign(ph);
    if (a <= h) { const nn = RN * Math.cos(ph) * ridge; return [c[0] + Nn[0] * nn + Bf[0] * bb, c[1] + Nn[1] * nn + Bf[1] * bb, c[2] + Nn[2] * nn + Bf[2] * bb]; }
    const W = frameAt(clamp(t, tw[0], tw[1])).Nn, drop = (a - h) * RB * (1 - 0.5 * smooth(0.12, 0.5, t));
    return [c[0] + Bf[0] * bb - W[0] * drop, c[1] + Bf[1] * bb - W[1] * drop, c[2] + Bf[2] * bb - W[2] * drop];
  };
  const plates = big
    ? [[0.0, 0.34, 126, 0.05, 0.0062, [0, 0.2]], [0.27, 0.52, 114, 0.07, 0.014, [0.6, 1]], [0.45, 0.68, 106, 0.055, 0.009, [0.6, 1]], [0.61, 0.83, 100, 0.05, 0.008, [0.7, 1]], [0.77, 0.985, 96, 0.04, 0.0065, [0.78, 1]]]
    : [[0.0, 0.40, 126, 0.05, 0.0062, [0, 0.2]], [0.33, 0.6, 112, 0.07, 0.013, [0.64, 1]], [0.53, 0.79, 104, 0.05, 0.008, [0.64, 1]], [0.72, 0.97, 98, 0.04, 0.0062, [0.72, 1]]];
  const warp = (v) => (v < 0.75 ? v * 1.2 : 0.9 + (v - 0.75) * 0.4);                         // a ring of vertices close above each lip
  plates.forEach(([t0, t1, PhiDeg, lobe, flare, tw], k) => {
    const Phi = PhiDeg * D, nu = 16, nv = 4, last = k === plates.length - 1;
    const fw = (u, w) => { const ph = (u * 2 - 1) * Phi, te = t1 + lobe * Math.max(0, Math.cos(ph * 0.85)) ** 2.2 - 0.02; return surf(mix(t0, te, w), ph, 0.0005 + flare * w ** 1.5, tw); };
    const sh = shell(m, PLATE, nu, nv, (u, v) => fw(u, warp(v)), 0.005, { crease: 24, ne: 0.06 });
    const edge = [], en = []; for (let i = 0; i <= nu; i++) { const P = sh.P[nv * sh.w + i], Q = sh.Q[nv * sh.w + i]; edge.push(P); en.push(sub(P, Q)); }
    bead(m, k === 1 || last ? GOLD : PLATE, edge, en, k === 1 ? 0.0042 : 0.0034, { seg: 5 });
    if (k > 0) for (const u of [0.14, 0.26, 0.38, 0.5, 0.62, 0.74, 0.86]) { const w = 0.8, e = 0.02, p = fw(u, w), n = norm(cross(sub(fw(u + e, w), fw(u - e, w)), sub(fw(u, w + e), fw(u, w - e)))); rivet(m, PLATE, p, n, 0.0036, { seg: 5 }); }
  });
  return m;
}
/** Thicken a limb about its axis A → B. */
const fatten = (mesh, A, B, k) => { const d = norm(sub(B, A)); return mesh.deform((p) => { const r = sub(p, A), t = dot(r, d); return add(A, add(mul(d, t), mul(sub(r, mul(d, t)), k))); }); };
/** Lapped lames round a limb between A and B (bands [t0, t1, off] as fractions of its length), standing `off` proud of secAt(t). */
function limbLames(m, mat, A, B, front, secAt, bands, o = {}) {
  for (const [t0, t1, off] of bands) {
    const s = (t, k) => { const q = secAt(t); return [t, q[0] + off * k, q[1] + off * k, q[2] ?? 2.1, q[3] || 0, 0, q[5] ?? 0.45]; }, e = o.e ?? 0.024;
    limbTube(m, mat, o.N ?? 20, A, B, front, [s(t0, 0.15), s(mix(t0, t1, 0.5), 0.9), s(t1 - e, 1), s(t1, 1), s(t1, 0.12)], { crease: 24 });
  }
}
/** Tassets over the thighs (set apart, so the tabard hangs between them) and two lapped plates over each hip. Kit frame. */
function tassets(m) {
  for (const sx of [-1, 1]) {
    const ph0 = sx * 43.5 * D, W = 0.08, top = 0.996, Hh = 0.215;
    const wv = (v) => W * (v < 0.3 ? 1 : Math.cos(((v - 0.3) / 0.7) * PI / 2) ** 0.75);
    const g = (k, v) => K.hipPt(ph0 + k * wv(v) / 0.2, top - v * Hh, 0.012 + 0.03 * v + 0.008 * (1 - Math.abs(k)) * wv(v) / W);
    const sh = shell(m, PLATE, 8, 9, (u, v) => g(u * 2 - 1, v), 0.0065, { flip: true, crease: 24 });
    for (const col of [0, 8]) { const path = []; for (let j = 0; j <= 9; j++) path.push(sh.P[j * sh.w + (j === 9 ? 4 : col)]); bead(m, PLATE, path, path.map((p) => norm([p[0], 0, p[2]])), 0.0034, { seg: 5 }); }
    const nrm = (k, v) => { const e = 0.02, n = norm(cross(sub(g(k + e, v), g(k - e, v)), sub(g(k, v + e), g(k, v - e)))), p = g(k, v); return dot(n, [p[0], 0, p[2]]) < 0 ? mul(n, -1) : n; };
    for (const kf of [-0.52, 0, 0.52]) surfBar(m, PLATE, (s, w) => { const v = mix(0.1, kf ? 0.72 : 0.9, s), k = kf * (1 - 0.35 * s) + w / wv(v); return { p: g(k, v), n: nrm(k, v) }; }, 8, (s) => 0.0034 * (1 - 0.45 * s), 0.0034, { sink: 0.002 });
    for (const k of [-0.78, -0.27, 0.27, 0.78]) rivet(m, PLATE, g(k, 0.045), nrm(k, 0.045), 0.0042, { seg: 5 });
    // over the point of the hip
    for (const [yT, yB, off] of [[1.0, 0.93, 0.012], [0.945, 0.865, 0.02]]) {
      const f = (u, v) => { const e = Math.sin(PI * u) ** 0.5; return K.hipPt(sx * mix(69, 125, u) * D, mix(yT, mix(yT, yB, 0.35 + 0.65 * e), v), off + 0.012 * v); };
      const hp = shell(m, PLATE, 8, 3, f, 0.0058, { crease: 24, flip: sx > 0 });
      const e = []; for (let i = 0; i <= 8; i++) e.push(hp.P[3 * hp.w + i]); bead(m, PLATE, e, e.map((p) => norm([p[0], 0, p[2]])), 0.003, { seg: 5 });
      for (const u of [0.22, 0.5, 0.78]) { const p = f(u, 0.62); rivet(m, PLATE, p, norm([p[0], 0, p[2]]), 0.004, { seg: 5 }); }
    }
  }
}

/** The warden's gauntlet: the kit's mitten gauntlet, its back fluted like the breast and riveted at the wrist. Hand frame, kit size. */
function gauntlet(thumbX) {
  const m = K.gauntletHand(PLATE, IRON, thumbX, GRIP_CURLS, false);
  const BK = lin1([[-0.014, 0.038, 0.024], [0.03, 0.046, 0.0255], [0.068, 0.0495, 0.0235], [0.088, 0.0495, 0.0215]]);   // the kit's back-of-hand plate
  const g = (x, y) => { const [a, b] = BK(y), t = Math.min(0.97, Math.abs(x) / a); return [x, y, b * (1 - t ** 2.7) ** (1 / 2.7)]; };
  const at = (x, y) => { const e = 1e-3, n = norm(cross(sub(g(x + e, y), g(x - e, y)), sub(g(x, y + e), g(x, y - e)))); return { p: g(x, y), n }; };
  for (const k of [-1, 0, 1]) surfBar(m, PLATE, (s, w) => at(k * mix(0.01, 0.027, s) + w, mix(-0.003, 0.071, s)), 6, (s) => 0.0026 * (0.6 + 0.4 * Math.sin(PI * s)), 0.003, { sink: 0.002 });
  for (const x of [-0.029, -0.0185, 0.0185, 0.029]) { const q = at(x, -0.006 + 0.004 * Math.abs(x) / 0.029); rivet(m, PLATE, q.p, q.n, 0.003, { seg: 5 }); }
  return m;
}

/* ───────────────────────────── the bell on its chain ───────────────────────────── */

/** A small bell hanging by a chain: fixing point at the origin, hanging toward −Y. Returns {mesh, length}. */
function bellDangle() {
  const m = new Mesh(), nL = 5, pitch = 0.0185, wire = [[0.0022, -0.0022], [0.0022, 0.0022], [-0.0022, 0.0022], [-0.0022, -0.0022]];
  for (let k = 0; k < nL; k++) torus(m, IRON, [0, -0.0096 - k * pitch, 0], k % 2 ? [0, 0, 1] : [1, 0, 0], [0, 1, 0], 0.0058, wire, 10, { ry: 0.0118, crease: 50 });
  const y0 = -0.0096 - (nL - 1) * pitch - 0.0118 - 0.004, k = 1.22;                         // crown of the bell: its lug hangs in the last link
  torus(m, GOLD, [0, y0 + 0.0065, 0], [0, 0, 1], [0, 1, 0], 0.0062, [[0.0026, -0.0026], [0.0026, 0.0026], [-0.0026, 0.0026], [-0.0026, -0.0026]], 10, { crease: 50 });
  const prof = [[0, -0.07], [0.02, -0.074], [0.0325, -0.086], [0.0352, -0.0935], [0.0385, -0.0945], [0.0405, -0.089], [0.037, -0.074], [0.0305, -0.052], [0.026, -0.03], [0.0236, -0.016], [0.0252, -0.0145], [0.0252, -0.012], [0.0228, -0.0105], [0.0185, -0.005], [0.0085, -0.0008], [0.0085, 0.003], [0, 0.003]];
  m.lathe(GOLD, prof.map(([r, y]) => [r * k, y0 + y * k]), { seg: 18, uv: BOX, crease: 30 });
  m.lathe(IRON, [[0, -0.104], [0.0075, -0.103], [0.0098, -0.096], [0.007, -0.0885], [0.003, -0.07], [0, -0.07]].map(([r, y]) => [r * k, y0 + y * k]), { seg: 8, uv: BOX, crease: 40 });   // clapper
  return { mesh: m, length: -(y0 - 0.104 * k) };
}

/* ───────────────────────────── the rig ───────────────────────────── */

const KSH = [0.232, 1.558, -0.005];                                                        // the kit's shoulder
const J = { hips: [0, 0.96 + DY, 0], waist: WAIST, neck: lift([0, NECK_Y, 0.002]), shL: tor(KSH) };
J.hipL = [0.094 * LEG_XZ, 0.96 * LEG_Y, 0]; J.knL = [0.122 * LEG_XZ, 0.515 * LEG_Y, 0.014 * LEG_XZ]; J.anL = [0.146 * LEG_XZ, 0.098 * LEG_Y, -0.012 * LEG_XZ];
const UPPER = 0.305 * ARM, FORE = 0.262 * ARM;
// rest arm: hanging, a little out and forward, the elbow bent about twenty degrees and pointing back
J.wrL = add(J.shL, mul(norm([0.17, -1, 0.15]), 0.558 * ARM));
J.elL = ik2(J.shL, J.wrL, UPPER, FORE, [0.3, 0.05, -1]);
const mirror = (p) => [-p[0], p[1], p[2]];
for (const k of ['sh', 'el', 'wr', 'hip', 'kn', 'an']) J[k + 'R'] = mirror(J[k + 'L']);

const frameOf = (pivot, child, bend) => { const Y = norm(sub(child, pivot)), Z = norm(sub(bend, mul(Y, dot(bend, Y)))), Xa = cross(Y, Z); return [Xa[0], Y[0], Z[0], Xa[1], Y[1], Z[1], Xa[2], Y[2], Z[2]]; };

/**
 * Build the warden. Returns { parts: {name: Mesh (kit size, pivot at the origin)}, rig (kit size; scale with scaleRig), J,
 * clothMats: materials of the simulated cloth, to travel with the asset }.
 */
export function wardenRig() {
  const parts = {}, put = (name, mesh, pivot) => { parts[name] = pivot ? mesh.transform(T(-pivot[0], -pivot[1], -pivot[2])) : mesh; };
  const up = T(0, DY, 0);

  // ── pelvis: fauld and belt, tassets, hip plates, mail under them
  const pel = new Mesh();
  pel.add(K.fauld(PLATE, GOLD)); tassets(pel);
  { // mail: the waist that shows when the body bends, and a short skirt closing the harness from below
    const PH = angles(36), rowsN = 9, rings = [], y0 = 1.215, dy = 0.0152;
    const body = (ph, y, off) => (y >= 1.09 ? (() => { const [a, b, zc] = K.TORSO(y), q = secPt(ph, a + off, b + off, 2.3); return [q[0], y, q[1] + zc]; })() : K.hipPt(ph, y, off));
    rings.push(PH.map((ph) => body(ph, y0, -0.03)));
    for (let r = 0; r < 9; r++) { const y = y0 - r * dy; rings.push(PH.map((ph) => body(ph, y, -0.0125)), PH.map((ph) => body(ph, y - dy * 0.94, -0.0092))); }
    rings.push(PH.map((ph) => body(ph, y0 - 9 * dy, -0.03)));
    pel.loft(MAIL, rings, { uv: BOX, capStart: true, capEnd: true, crease: 34 });
    const sk = [], yS = 0.992, dS = 0.0165;
    sk.push(PH.map((ph) => K.hipPt(ph, yS, -0.02)));
    for (let r = 0; r < rowsN; r++) { const y = yS - r * dS, k = r / rowsN; sk.push(PH.map((ph) => K.hipPt(ph, y, -0.004 - 0.012 * k)), PH.map((ph) => K.hipPt(ph, y - dS * 0.94, -0.0005 - 0.012 * k))); }
    sk.push(PH.map((ph, i) => K.hipPt(ph, yS - rowsN * dS - (i % 3 === 0 ? 0.014 : 0), -0.0005 - 0.012)), PH.map((ph, i) => K.hipPt(ph, yS - rowsN * dS - (i % 3 === 0 ? 0.014 : 0), -0.03)));
    pel.loft(MAIL, sk, { uv: BOX, capStart: true, capEnd: true, crease: 34 });
  }
  // the staple under the left hip plate that the bell's chain hangs from
  const stapleC = K.hipPt(96 * D, 0.868, 0.036), stapleN = norm([stapleC[0], 0, stapleC[2]]);
  torus(pel, IRON, stapleC, stapleN, [0, 1, 0], 0.009, [[0.0026, -0.0026], [0.0026, 0.0026], [-0.0026, 0.0026], [-0.0026, -0.0026]], 10, { crease: 50 });
  const bellAt = add(stapleC, [0, -0.0064, 0]);
  pel.transform(up);
  put('pelvis', pel, J.hips);

  // ── torso: breast and back, mail mantle, collar, flutes, badge; then (unsheared) the neck guard and the ring
  const tk = new Mesh();
  cuirassW(tk); mantle(tk); gorget(tk);
  tk.deform(chest);
  badge(tk);
  for (const sx of [-1, 1]) { // besagews: fluted roundels before the armpits
    const x = sx * 0.216, y = 1.452, c = [x, y, breastZd(x, y) + 0.0075], n = norm([sx * 0.66, 0.06, 0.75]);
    fanPlate(tk, PLATE, c, n, [0, 1, 0], 0.048, { flutes: 8, scallop: 0.12, boss: 0.02, rim: 0.0055, seg: 32 }); rivet(tk, GOLD, add(c, mul(n, 0.018)), n, 0.007, { h: 0.008, seg: 8 });
  }
  neckGuard(tk); halo(tk);
  tk.transform(X(T(...WAIST), RX(STOOP), T(-WAIST[0], -WAIST[1], -WAIST[2]), up));
  put('torso', tk, J.waist);

  // ── head: the helm, looking down a little at whoever stands before it
  const helm = new Mesh().add(wardenHelm(), X(T(...J.neck), RX(STOOP + HEAD_TILT), T(0, 0.004, 0.006), S(HELM), T(0, 0, -0.006)));
  put('head', helm, J.neck);

  // ── arms (built for +X at the kit's shoulder, then drawn out and carried to the broadened shoulder)
  const sh0 = KSH, wr0 = add(sh0, mul(sub(J.wrL, J.shL), 1 / ARM)), el0 = add(sh0, mul(sub(J.elL, J.shL), 1 / ARM));
  const armL = { upper: new Mesh(), elbow: new Mesh(), fore: new Mesh() };
  K.arm(PLATE, GOLD, 1, sh0, el0, wr0, armL);
  { // a mail sleeve under the pauldron, lames on the upper arm, a band at the top of the vambrace
    const dU = norm(sub(el0, sh0)), dF = norm(sub(wr0, el0)), out = norm([1, -0.1, -0.25]);
    const A = add(sh0, mul(dU, 0.02)), B = add(el0, mul(dU, -0.015)), secU = (t) => [mix(0.058, 0.048, t), mix(0.062, 0.051, t), 2.1];
    limbTube(armL.upper, MAIL, 16, A, B, out, [[-0.05, 0.0615, 0.0655, 2.1], [0.12, 0.0612, 0.065, 2.1], [0.3, 0.0585, 0.062, 2.1], [0.33, 0.052, 0.056, 2.1]], { crease: 30 });
    limbLames(armL.upper, PLATE, A, B, out, secU, [[0.36, 0.64, 0.0052], [0.58, 0.86, 0.0052]]);
    const A2 = add(el0, mul(dF, 0.035)), B2 = add(wr0, mul(dF, -0.03)), secF = (t) => [mix(0.05, 0.0415, t), mix(0.049, 0.0395, t), 2.1, 0.007, 0, 0.42];
    limbLames(armL.fore, PLATE, A2, B2, out, secF, [[0.02, 0.3, 0.0046]]);
    const fr = limbFrame(dF, out), cc = add(wr0, mul(dF, -0.1 + 0.112 * 0.08)), lipP = [], lipN = [];
    for (const ph of angles(20)) { const q = secPt(ph, 0.0635, 0.0605, 2.1), p = place(cc, fr, q[0], q[1]); lipP.push(p); lipN.push(norm(sub(p, cc))); }
    bead(armL.fore, GOLD, lipP, lipN, 0.0046, { loop: true, seg: 6 });
  }
  fatten(armL.upper, sh0, el0, ARM_FAT); fatten(armL.fore, el0, wr0, ARM_FAT); armL.elbow.transform(X(T(...el0), S(1 + (ARM_FAT - 1) * 0.7), T(-el0[0], -el0[1], -el0[2])));
  const armM = X(T(...J.shL), S(ARM), T(-sh0[0], -sh0[1], -sh0[2]));
  for (const k of ['upper', 'elbow', 'fore']) armL[k].transform(armM);
  // pauldrons: the left broad and deep, the right lighter for the sword arm
  const paul = (big) => pauldron(sh0, el0, big).transform(X(T(...J.shL), RX(STOOP), S(big ? 1.34 : 1.14), T(-sh0[0], -sh0[1], -sh0[2])));
  const paulL = paul(true), paulR = new Mesh().add(paul(false), S(-1, 1, 1));

  // ── legs
  const legInfo = {}, legL = { thigh: new Mesh(), knee: new Mesh(), shin: new Mesh(), foot: new Mesh() };
  K.leg(PLATE, GOLD, 0, { split: legL, info: legInfo });
  { // lames at the top of the cuisse and a ridge down its front; a band above the ankle; spurs
    const { Hp, Kn, An, front } = legInfo, A = lerp(Hp, Kn, 0.1), B = lerp(Hp, Kn, 0.93), secT = (t) => [mix(0.09, 0.071, t), mix(0.096, 0.075, t), 2.1, 0.0075, 0, 0.45];
    limbLames(legL.thigh, PLATE, A, B, front, secT, [[0.03, 0.27, 0.006], [0.22, 0.48, 0.006]], { N: 22 });
    const dir = norm(sub(B, A)), Lr = len(sub(B, A)), pts = [], nn = [];
    for (let i = 0; i <= 8; i++) { const t = mix(0.5, 0.97, i / 8), q = secT(t); pts.push(add(add(A, mul(dir, t * Lr)), mul(front, q[1] + 0.0075 * 0.9))); nn.push(front); }
    bead(legL.thigh, PLATE, pts, nn, 0.0042, { seg: 5, flat: 1.2 });
    const A3 = [Kn[0], Kn[1] - 0.06, Kn[2]], secS = (t) => (t < 0.75 ? [0.06, 0.066, 2.1, 0.0105, 0, 0.42] : [mix(0.052, 0.047, (t - 0.75) / 0.19), mix(0.058, 0.054, (t - 0.75) / 0.19), 2.1, 0.0095, 0, 0.42]);
    limbLames(legL.shin, PLATE, A3, An, front, secS, [[0.78, 0.93, 0.0052]], { N: 24, e: 0.03 });
    const c = [An[0] - Math.sin(legInfo.yaw) * 0.088, 0.05, An[2] - Math.cos(legInfo.yaw) * 0.088], d = norm([-Math.sin(legInfo.yaw), 0.18, -Math.cos(legInfo.yaw)]);
    const s2 = (t, r) => { const p = add(c, mul(d, t)), x = norm(cross(d, [0, 1, 0])), u = cross(x, d); return [add(p, mul(x, r)), add(p, mul(u, r)), add(p, mul(x, -r)), add(p, mul(u, -r))]; };
    legL.foot.loft(IRON, [s2(-0.016, 0.0105), s2(-0.002, 0.0105), s2(0.006, 0.0066), s2(0.03, 0.0044), s2(0.052, 0.0005)], { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  }
  const legM = S(LEG_XZ, LEG_Y, LEG_XZ);
  for (const k of ['thigh', 'knee', 'shin', 'foot']) legL[k].transform(legM);

  const M = S(-1, 1, 1), mir = (mesh) => new Mesh().add(mesh, M);
  put('pauldronL', paulL, J.shL); put('pauldronR', paulR, J.shR);
  for (const [nm, mesh, piv] of [['upper', armL.upper, 'sh'], ['elbow', armL.elbow, 'el'], ['fore', armL.fore, 'el'],
    ['thigh', legL.thigh, 'hip'], ['knee', legL.knee, 'kn'], ['shin', legL.shin, 'kn'], ['foot', legL.foot, 'an']]) {
    put(nm + 'R', mir(mesh), J[piv + 'R']); put(nm + 'L', mesh, J[piv + 'L']);
  }
  // ── gauntlets, big, closed to grip
  const hand = (thumbX) => gauntlet(thumbX).transform(S(HAND));
  put('handL', hand(1)); put('handR', hand(-1));
  // ── the great sword
  const gs = greatSword(); put('weapon', gs.mesh);
  // ── the bell on its chain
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
    { name: 'weapon', frame: 'weapon', parent: 'handR' },
  ].map((p) => ({ ...p, mesh: 'guardian/' + p.name }));
  const top = (name) => { const q = list.find((e) => e.name === name); return parts[name].bounds().hi[1] + J[q.pivot][1]; };

  // where the cloth hangs. The cloak: from under the rim of the mail mantle, from behind the left shoulder across the back to
  // behind the right (its ends are under the pauldrons' hanging wings). The tabard: from under the belt, between the tassets.
  const rel = (p, piv) => sub(p, piv);
  const cape = { part: 'torso', anchors: [118, 132, 146, 162, 180, 198, 214, 228, 242].map((deg) => { const ph = deg * D; return rel(tor(avPt(ph, avEdge(ph) + 0.002, -0.002)), J.waist); }), length: 1.44, width: 1.02 };
  const tabard = { part: 'pelvis', anchors: [-20.5, -10.5, 0, 10.5, 20.5].map((deg) => rel(add(K.hipPt(deg * D, 1.009, 0.012), [0, DY, 0]), J.hips)), length: 0.5, width: 0.24 };
  const rig = {
    scale: 1, height: top('head'), heightAll: top('torso'),
    joints: Object.fromEntries(['hips', 'waist', 'neck', 'shR', 'shL', 'elR', 'elL', 'wrR', 'wrL', 'hipR', 'hipL', 'knR', 'knL', 'anR', 'anL'].map((k) => [k, J[k]])),
    len: { upper: UPPER, fore: FORE, thigh: len(sub(J.knL, J.hipL)), shin: len(sub(J.anL, J.knL)), ankle: J.anL[1], footLen: (legInfo.heel + legInfo.toe) * LEG_XZ, footHeel: legInfo.heel * LEG_XZ },
    frames, parts: list,
    footYaw: { L: legInfo.yaw, R: -legInfo.yaw },   // rest toe-out baked into the feet (radians about +Y; + turns the toe toward +X)
    hand: { grip: mul(GRIP_CENTRE, HAND), axis: [-1, 0, 0], axisR: [-1, 0, 0], axisL: [1, 0, 0], knuckle: [0, 1, 0], back: [0, 0, 1], curls: GRIP_CURLS },
    weapon: gs.info,
    cloth: { cape, tabard },
    dangles: [{ name: 'bell', mesh: 'guardian/bell', part: 'pelvis', pivot: rel(add(bellAt, [0, DY, 0]), J.hips), length: bell.length }],
  };
  return { parts, rig, J, clothMats: ['cloak', 'tabard'] };
}

/** Where each part's origin sits in the rest pose (kit size): its pivot joint for body parts, null for hands, weapon and hanging pieces. */
export function restPlacement(w) { const o = {}; for (const p of w.rig.parts) o[p.name] = p.pivot ? w.J[p.pivot] : null; for (const d of w.rig.dangles || []) o[d.name] = null; return o; }

/** Scale a rig description (every length and position). */
export function scaleRig(rig, s) {
  const v = (p) => p.map((x) => +(x * s).toFixed(5)), r = JSON.parse(JSON.stringify(rig));
  r.scale = s; r.height = +(rig.height * s).toFixed(4); if (rig.heightAll) r.heightAll = +(rig.heightAll * s).toFixed(4);
  for (const k of Object.keys(r.joints)) r.joints[k] = v(rig.joints[k]);
  for (const k of Object.keys(r.len)) r.len[k] = +(rig.len[k] * s).toFixed(5);
  for (const k of Object.keys(r.frames)) r.frames[k] = rig.frames[k].map((x) => +x.toFixed(6));
  r.hand.grip = v(rig.hand.grip);
  for (const k of Object.keys(r.weapon)) r.weapon[k] = +(rig.weapon[k] * s).toFixed(5);
  r.footYaw = { L: +rig.footYaw.L.toFixed(5), R: +rig.footYaw.R.toFixed(5) };
  for (const c of Object.values(r.cloth || {})) { c.anchors = c.anchors.map(v); c.length = +(c.length * s).toFixed(4); c.width = +(c.width * s).toFixed(4); }
  for (const d of r.dangles || []) { d.pivot = v(d.pivot); d.length = +(d.length * s).toFixed(4); }
  return r;
}

/**
 * Put the parts back together in the rest pose (kit size) — what the runtime does with identity rotations.
 * The gauntlets continue the forearms; the sword lies in the right fist, its edge leading where the knuckles face;
 * the bell hangs from its staple.
 */
export function assembleRest(w) {
  const { parts, rig, J: Jw } = w, m = new Mesh();
  for (const p of rig.parts) { if (p.pivot) m.add(parts[p.name], T(...Jw[p.pivot])); }
  const handM = {};
  for (const [sd, sx] of [['R', -1], ['L', 1]]) {
    const dF = norm(sub(Jw['wr' + sd], Jw['el' + sd])), back = [sx, 0, 0.25];
    handM[sd] = K.handMatrix(Jw['wr' + sd], dF, back); m.add(parts['hand' + sd], handM[sd]);
  }
  // weapon: +Y (blade) along the right hand's grip axis, +X (edge) along the knuckles' direction
  const Hm = handM.R, col = (i) => [Hm[i * 4], Hm[i * 4 + 1], Hm[i * 4 + 2]], ax = rig.hand.axisR;
  const bladeDir = norm(add(add(mul(col(0), ax[0]), mul(col(1), ax[1])), mul(col(2), ax[2]))), edge = col(1), flat = cross(edge, bladeDir);
  const g = rig.hand.grip, o = add([Hm[12], Hm[13], Hm[14]], add(add(mul(col(0), g[0]), mul(col(1), g[1])), mul(col(2), g[2])));
  m.add(parts.weapon, new Float64Array([edge[0], edge[1], edge[2], 0, bladeDir[0], bladeDir[1], bladeDir[2], 0, flat[0], flat[1], flat[2], 0, o[0], o[1], o[2], 1]));
  for (const d of rig.dangles || []) m.add(parts[d.name], T(...add(Jw[rig.parts.find((p) => p.name === d.part).pivot], d.pivot)));
  return m;
}
