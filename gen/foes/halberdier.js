// The Halberdier of the Long Bridge (巡桥戟卫) as rigid armour parts for the runtime's IK rig, with the description of its skeleton.
//
// The sentry who walks the middle of the bridge between the two braziers. Where the warden is a mass, this is a line:
// long legs, a narrow waist, small shoulders, and above its head the crescent of a halberd as long as itself. It wears
// what a man-at-arms on foot wore a century before the warden's harness was made: a hauberk to the knee, and over it a
// coat of plates covered in hide gone almost black, the heads of its nails in tarnished latten running round every hoop;
// plate only on the limbs. Its helm is a tall kettle hat whose brim sweeps down like the lip of a bell, a rolled latten
// rim round it; under the brim a mail coif closes the face, and in the slit left for the eyes two embers burn. Every edge
// of the mail is bordered with a row of latten rings. The halberd: a crescent axe pierced with a round hole ringed in
// latten (the city's eclipse), a hooked beak behind, a long four-sided spike, langets down the haft, an iron shoe — and
// under the beak a small signal bell on a chain, so that the weapon rings when it moves.
// Not modelled: the long narrow panel down its back and the one before its legs (the bell and ring on it). The runtime
// hangs them as cloth from the anchors given here.
//
// Frames (the same as the warden's, gen/actors/rig.js). The figure stands on y = 0 at the origin and faces +Z; its right
// hand is on −X. Sides are named by its own hands: R = −X, L = +X. Body parts are stored in the rest pose, translated so
// their pivot joint is at the origin; hands in the hand frame (wrist at the origin, fingers +Y, back of the hand +Z); the
// halberd in the weapon frame (the RIGHT hand's grip at the origin, the head toward +Y, the axe's edge toward +X, the beak
// toward −X, flats ±Z; the left hand closes `grip2` further down the haft); the bell in its own frame (fixing point at
// the origin, hanging toward −Y). Everything is at the kit's canonical size (an ordinary man); gen/foes/build.js scales
// by `scale`.
import { Mesh } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, mix, clamp, smooth, T, S, RX, RZ, X, PI, TAU, DEG } from '../lib/math.js';
import { BOX, lin1, spline1, secPt, angles, limbFrame, place, limbTube, shell, bead, rivet, surfBar, fanPlate, surfNormal, ik2 } from '../kit/statue-lib.js';
import { _parts as K } from '../kit/statue.js';

const D = DEG;
export const SCALE = 1.25;
const PLATE = 'wardsteel', GOLD = 'wardgold', IRON = 'wardiron', MAIL = 'wardmail', BLADE = 'wardblade', COAT = 'halb_coat', HIDE = 'leather_blk', WOOD = 'halb_shaft';
const NECK_Y = 1.62, WAIST_Y = 1.085, GRIP_CENTRE = [0, 0.085, -0.036];          // the kit's neck and waist; where a haft lies in the kit's closed mitten
// proportions against the kit's ordinary man
const LEG_Y = 1.16, LEG_XZ = 0.96, DY = 0.96 * (LEG_Y - 1);                        // long lean legs: everything above the hips rides up by DY
const HIP_X = 0.97, HIP_Z = 0.98;                                                // the hips drawn in a little
const ARM = 1.1, ARM_FAT = 0.96, HAND = 1.12, STOOP = 2 * D, HEAD_TILT = 3 * D;
const GRIP_CURLS = [58, 74, 62];                                                 // the mitten closed on a haft thicker than a sword's grip
const wrapPh = (ph) => { ph = ((ph % TAU) + TAU) % TAU; return ph > PI ? ph - TAU : ph; };
const rotX = (p, c, a) => { const y = p[1] - c[1], z = p[2] - c[2], cs = Math.cos(a), sn = Math.sin(a); return [p[0], c[1] + y * cs - z * sn, c[2] + y * sn + z * cs]; };
const WAIST = [0, WAIST_Y + DY, 0.004];
/** From the body as it is drawn (kit heights) to the rest pose: lifted with the longer legs, then leaning a little about the waist. */
const lift = (p) => rotX([p[0], p[1] + DY, p[2]], WAIST, STOOP);

/* ───────────────────────────── small makers (after gen/actors/rig.js) ───────────────────────────── */

/** A ring about centre c in the plane of unit vectors Xa, Ya (radii rx, o.ry); prof: its section [[radial, axial], …]. */
function torus(m, mat, c, Xa, Ya, rx, prof, seg = 40, o = {}) {
  const Za = cross(Xa, Ya), ry = o.ry ?? rx, fr = [];
  for (let i = 0; i < seg; i++) { const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a); fr.push({ p: add(c, add(mul(Xa, ca * rx), mul(Ya, sa * ry))), n: norm(add(mul(Xa, ca * ry), mul(Ya, sa * rx))), b: Za }); }
  m.sweep(mat, prof, fr, { closed: true, loop: true, uv: BOX, crease: o.crease ?? 34 });
}
/**
 * A lapped lame about a body surface g(ph, y, off): from yT (tucked under the plate above) down to a lip at yB.
 * Returns at(ph, dy): a point on its face dy above the lip.
 */
function lame(m, mat, g, PH, yT, yB, off, o = {}) {
  const lip = o.lip ?? 0.0065, t = o.t ?? 0.0064;
  const r = (y, of) => PH.map((ph) => g(ph, y, of));
  m.loft(mat, [r(yT, off + 0.0008), r(mix(yT, yB, 0.5), off + t * 0.82), r(yB + lip, off + t), r(yB, off + t), r(yB, off + 0.001)], { uv: BOX, capStart: true, capEnd: true, crease: o.crease ?? 24 });
  return (ph, dy = lip * 0.5) => g(ph, yB + dy, off + t * (dy > lip ? 0.94 : 1));
}
/** Thicken (or thin) a limb about its axis A → B. */
const fatten = (mesh, A, B, k) => { const d = norm(sub(B, A)); return mesh.deform((p) => { const r = sub(p, A), t = dot(r, d); return add(A, add(mul(d, t), mul(sub(r, mul(d, t)), k))); }); };
/** Lapped lames round a limb between A and B (bands [t0, t1, off] as fractions of its length), standing `off` proud of secAt(t). */
function limbLames(m, mat, A, B, front, secAt, bands, o = {}) {
  for (const [t0, t1, off] of bands) {
    const s = (t, k) => { const q = secAt(t); return [t, q[0] + off * k, q[1] + off * k, q[2] ?? 2.1, q[3] || 0, 0, q[5] ?? 0.45]; }, e = o.e ?? 0.024;
    limbTube(m, mat, o.N ?? 20, A, B, front, [s(t0, 0.15), s(mix(t0, t1, 0.5), 0.9), s(t1 - e, 1), s(t1, 1), s(t1, 0.12)], { crease: 24 });
  }
}
/**
 * Mail as modelled rows: ring(s, off) gives the points at s (0 at the first row's top … 1 at the last row's foot) standing
 * `off` proud of the body. Each row swells from the surface to its foot, where the next begins.
 */
const mailRows = (ring, n, o = {}) => { const out = [], lo = o.lo ?? 0.0012, hi = o.hi ?? 0.0046; for (let r = 0; r < n; r++) out.push(ring(r / n, lo), ring((r + 0.93) / n, hi)); return out; };
/** A nail head cut to a low point, five-sided (half the triangles of the kit's rivet: there are hundreds of them). */
function stud(m, mat, p, n, r, h = r * 0.7) {
  n = norm(n); let x = cross(n, [0, 1, 0]); if (len(x) < 1e-3) x = cross(n, [1, 0, 0]); x = norm(x); const z = cross(x, n);
  const ring = (rr, hh) => Array.from({ length: 5 }, (_, k) => { const a = k / 5 * TAU, c = Math.cos(a) * r * rr, e = Math.sin(a) * r * rr; return [p[0] + x[0] * c + z[0] * e + n[0] * h * hh, p[1] + x[1] * c + z[1] * e + n[1] * h * hh, p[2] + x[2] * c + z[2] * e + n[2] * h * hh]; });
  const a = ring(1, -0.4), b = ring(0.86, 0.38), top = add(p, mul(n, h)), g = m.group();
  m.loft(mat, [a, b], { uv: BOX, crease: 62 });
  for (let k = 0; k < 5; k++) m.tri(mat, b[(k + 1) % 5], b[k], top, { group: g, crease: 62 });
}

/* ───────────────────────────── the helm ───────────────────────────── */

// The bell: rows [height above the neck joint, half width, keel] from the lip up to the apex. A deep flaring mouth, a
// tall straight waist, a round shoulder.
const HELM_ROWS = [[0.17, 0.186, 0], [0.174, 0.1905, 0], [0.18, 0.19, 0], [0.188, 0.182, 0], [0.198, 0.168, 0], [0.212, 0.152, 0.001], [0.228, 0.138, 0.002], [0.246, 0.127, 0.003], [0.264, 0.12, 0.004],
  [0.29, 0.1145, 0.005], [0.318, 0.11, 0.006], [0.345, 0.1055, 0.006], [0.368, 0.1, 0.0055], [0.385, 0.091, 0.005], [0.398, 0.076, 0.004], [0.407, 0.056, 0.003], [0.412, 0.033, 0.0015], [0.414, 0.012, 0]];
const HELM_A = lin1(HELM_ROWS), HELM_TOP = 0.414, HELM_TH = 0.0042;
/** A point of the bell: behind, the lip dips and reaches further out, over the nape. */
const helmRaw = (ph, y, a, kf, off = 0) => { const lip = smooth(0.125, 0.185, a), q = secPt(ph, a + off, a * 1.07 + 0.004 + off, 2.12, kf, kf * 0.8, 0.4), c = Math.max(0, -Math.cos(ph)); return [q[0], y - 0.014 * lip * c * c, q[1] + 0.004 - 0.012 * lip]; };
const helmPt = (ph, y, off = 0) => { const [a, kf] = HELM_A(y); return helmRaw(ph, y, a, kf, off); };

/** The mail coif under the helm, close about the head: rows [height, half width, half depth, centre z, keel of the nose]. */
const COIF = lin1([[-0.034, 0.15, 0.129, 0.006, 0], [-0.02, 0.125, 0.117, 0.004, 0], [0, 0.098, 0.096, 0.002, 0], [0.025, 0.082, 0.085, 0.002, 0], [0.05, 0.077, 0.082, 0.003, 0], [0.075, 0.081, 0.088, 0.006, 0],
  [0.1, 0.09, 0.1, 0.008, 0.003], [0.125, 0.095, 0.103, 0.007, 0.007], [0.15, 0.097, 0.105, 0.006, 0.01], [0.172, 0.097, 0.106, 0.005, 0.004], [0.2, 0.096, 0.106, 0.004, 0], [0.265, 0.094, 0.104, 0.004, 0]]);
const coifPt = (ph, y, off = 0) => { const [a, b, zc, kf] = COIF(y), q = secPt(ph, a + off, b + off, 2.15, kf, 0, 0.3); return [q[0], y, q[1] + zc]; };
// the slit left for the eyes: its sill level, its brow arched, closing at the temples
// (low on the face: under so deep a brim they must be, to be seen from where the pilgrim stands)
const SLIT = 60 * D, SLIT_Y = 0.166, EYE_Y = 0.18, browY = (ph) => { const a = Math.abs(wrapPh(ph)); return a >= SLIT ? SLIT_Y : 0.196 - 0.03 * (a / SLIT) ** 2.6; };

/**
 * The halberdier's head: a tall kettle hat made like a bell, over a mail coif that closes the face.
 * Local origin at the neck joint, facing +Z; 0.414 tall (kit size) without the lug on its crown.
 */
export function kettleHelm() {
  const m = new Mesh(), PH = angles(40), n = HELM_ROWS.length;
  // one skin, out and in: up the outside from the lip to the apex, down the inside, and round the lip again
  const outer = HELM_ROWS.map(([y, a, kf]) => PH.map((ph) => helmRaw(ph, y, a, kf))), inner = [];
  for (let i = n - 1; i >= 3; i -= (i > 9 ? 2 : 1)) {
    const p = HELM_ROWS[Math.max(0, i - 1)], q = HELM_ROWS[Math.min(n - 1, i + 1)], dy = q[0] - p[0], da = q[1] - p[1], L = Math.hypot(dy, da), [y, a, kf] = HELM_ROWS[i];
    const ai = Math.max(0.004, a - HELM_TH * dy / L), yi = y + HELM_TH * da / L;
    inner.push(PH.map((ph) => helmRaw(ph, yi, ai, kf * 0.5)));
  }
  m.loft(PLATE, [...outer, ...inner, PH.map((ph) => helmRaw(ph, 0.1725, 0.1815, 0)), outer[0]], { uv: BOX, crease: 30 });
  const wire = (mat, y, off, r, tilt, seg = 5) => { const pts = PH.map((ph) => helmPt(ph, y, off)); bead(m, mat, pts, pts.map((p) => norm([p[0], tilt * Math.hypot(p[0], p[2]), p[2]])), r, { loop: true, seg }); };
  // the sound-bow: a rolled rim of latten round the lip
  { const pts = PH.map((ph) => helmRaw(ph, 0.177, 0.1918, 0)); bead(m, GOLD, pts, pts.map((p) => norm([p[0], -0.25 * Math.hypot(p[0], p[2]), p[2]])), 0.0056, { loop: true, seg: 6 }); }
  // the mouldings a bell is cast with: two wires above the lip, two under the shoulder
  wire(PLATE, 0.2035, 0.0008, 0.0025, 1.1); wire(PLATE, 0.2095, 0.0008, 0.0025, 1.1); wire(PLATE, 0.3655, 0.0004, 0.0024, 0.15); wire(PLATE, 0.3725, 0.0004, 0.0024, 0.2);
  // the band that joins brim to skull, nailed with latten
  { const at = (y, off) => PH.map((ph) => helmPt(ph, y, off)), g = (a, y) => helmPt(a, y, 0.0034);
    m.loft(PLATE, [at(0.2565, -0.002), at(0.2565, 0.0034), at(0.2715, 0.0034), at(0.2715, -0.002)], { uv: BOX, crease: 24 });
    for (let k = 0; k < 20; k++) { const ph = (k + 0.5) / 20 * TAU, p = g(ph, 0.264); stud(m, GOLD, p, surfNormal(g, ph, 0.264, 2e-3, [p[0], 0, p[2]]), 0.0042); } }
  // the lug a bell hangs by
  { const c = new Mesh();
    c.lathe(IRON, [[0, -0.008], [0.021, -0.008], [0.018, 0.002], [0.0115, 0.007], [0.0115, 0.0105], [0, 0.0105]], { seg: 10, uv: BOX, crease: 30 });
    torus(c, IRON, [0, 0.0148, 0], [1, 0, 0], [0, 1, 0], 0.012, [[0.0058, -0.0055], [0.0058, 0.0055], [-0.0058, 0.0055], [-0.0058, -0.0055]], 12, { crease: 50 });
    m.add(c, T(0, HELM_TOP, 0.004)); }

  // ── the coif
  const PC = angles(32);
  { // from inside the helm down to the brow, and round the back of the head down to the sill of the slit
    const ring = (s, off) => PC.map((ph) => coifPt(ph, mix(0.265, browY(ph), s), off));
    m.loft(MAIL, [PC.map((ph) => coifPt(ph, 0.268, -0.004)), ...mailRows(ring, 8), ring(1, 0.0046), ring(1, -0.004)], { uv: BOX, crease: 30 }); }
  { // from the sill down over the face and the throat, spreading on the collar
    const y0 = SLIT_Y, y1 = -0.019, at = (y, off) => PC.map((ph) => coifPt(ph, y, off)), ring = (s, off) => at(mix(y0, y1, s), off);
    m.loft(MAIL, [ring(0, -0.004), ...mailRows(ring, 16), at(-0.03, 0.0046), at(-0.03, -0.006)], { uv: BOX, crease: 30 });
    m.loft(GOLD, [at(y1 + 0.001, 0.003), at(y1 - 0.002, 0.0062), at(-0.0302, 0.0062), at(-0.0318, 0.0034)], { uv: BOX, crease: 30 }); }      // a border of latten rings
  { // the slit bound with latten wire above and below
    const N = 14, lo = [], up = [], rad = (p) => norm([p[0], 0, p[2] - 0.005]);
    for (let i = 0; i <= N; i++) { const ph = mix(-SLIT, SLIT, i / N); lo.push(coifPt(ph, SLIT_Y, 0.003)); up.push(coifPt(ph, browY(ph), 0.003)); }
    bead(m, GOLD, lo, lo.map(rad), 0.0028, { seg: 5 }); bead(m, GOLD, up, up.map(rad), 0.0028, { seg: 5 }); }
  // darkness close inside the mail, and the two embers
  m.loft('dark', [0.085, 0.13, SLIT_Y - 0.004, 0.19, 0.215, 0.27].map((y) => PC.map((ph) => coifPt(ph, y, -0.0036))), { uv: BOX, capStart: true, capEnd: true });
  for (const sd of [-1, 1]) m.grid('glow_ember', 5, 2, (u, v) => { const ph = (sd * 20 + mix(-8.5, 8.5, u)) * D, h = 0.0012 + 0.0052 * Math.sin(PI * u) ** 0.6; return coifPt(ph, EYE_Y + (v - 0.5) * 2 * h + sd * (u - 0.5) * 0.006, -0.0022); }, { uvf: (u, v) => [0.3691 + u * 0.0235, 0.0801 + v * 0.0097] });   // (the hottest patch of the ember texture)
  return m;
}

/* ───────────────────────────── the coat of plates, the mail over the shoulders ───────────────────────────── */

// The coat's surface: rows [height (kit), half width, half depth, centre z]. Narrow at the waist, flat in the breast.
const COATB = spline1([[1.05, 0.162, 0.124, 0.004], [1.1, 0.156, 0.119, 0.005], [1.16, 0.161, 0.125, 0.008], [1.24, 0.18, 0.137, 0.014], [1.32, 0.199, 0.147, 0.017], [1.4, 0.211, 0.15, 0.014], [1.46, 0.214, 0.147, 0.009],
  [1.52, 0.2, 0.126, 0.004], [1.565, 0.155, 0.104, 0], [1.605, 0.1, 0.092, 0]]);
const coatPt = (ph, y, off = 0) => { const [a, b, zc] = COATB(y), q = secPt(ph, a + off, b + off, 2.3); return [q[0], y, q[1] + zc]; };
/** The angle at which the coat's surface (off proud) is x to the side of the middle, before or behind. */
const coatPh = (x, y, off = 0) => { const a = COATB(y)[0] + off; return Math.sign(x) * Math.asin(Math.min(1, (Math.abs(x) / a) ** 1.15)); };
const C_OFF = 0.003, C_T = 0.0042;                                                // the hoops stand C_OFF proud of that surface, and are C_T thick at their lips

function coat(m) {
  const PH = angles(40), face = (ph, y) => coatPt(ph, y, C_OFF + C_T), nrm = (ph, y) => { const p = face(ph, y); return surfNormal(face, ph, y, 2e-3, [p[0], 0, p[2] - 0.01]); };
  const riv = (ph, y, r = 0.0056) => stud(m, GOLD, face(ph, y), nrm(ph, y), r);
  // four hoops round the belly, each lapping the one below
  const hoops = [[1.141, 1.092], [1.186, 1.134], [1.231, 1.179], [1.276, 1.224]];
  for (const [yT, yB] of hoops) lame(m, COAT, coatPt, PH, yT, yB, C_OFF, { t: C_T, lip: 0.007, crease: 44 });
  // breast and back in one piece, lapping the top hoop
  { const r = (y, off) => PH.map((ph) => coatPt(ph, y, off)), ys = [1.535, 1.5, 1.46, 1.42, 1.38, 1.34, 1.3];
    m.loft(COAT, [...ys.map((y, i) => r(y, C_OFF + (i === 0 ? 0.0008 : C_T * Math.min(1, 0.5 + i * 0.25)))), r(1.276, C_OFF + C_T), r(1.269, C_OFF + C_T), r(1.269, C_OFF + 0.001)], { uv: BOX, capStart: true, capEnd: true, crease: 44 }); }
  // the nails that hold the plates: a row round every hoop, a row along the foot of the breast, columns up the breast and the back
  hoops.forEach(([, yB], k) => { for (let i = 0; i < 36; i++) { const ph = (i + 0.5) / 36 * TAU; if (Math.abs(wrapPh(ph)) < (k % 2 ? 21 : 6) * D) continue; riv(ph, yB + 0.023); } });
  for (let i = 0; i < 36; i++) { const ph = (i + 0.5) / 36 * TAU; if (Math.abs(wrapPh(ph)) > 6 * D) riv(ph, 1.285, 0.0048); }
  for (const y of [1.308, 1.348, 1.388, 1.428]) { for (const deg of [27, 41, 56, 118, 134, 150, 166]) for (const sx of [-1, 1]) riv(sx * deg * D, y); riv(PI, y); }
  // the closing down the front: a strip of hide over the join, and four straps buckled across it
  const lay = (off) => (ph, y) => { const g = (a, yy) => coatPt(a, yy, off), p = g(ph, y); return { p, n: surfNormal(g, ph, y, 2e-3, [p[0], 0, p[2] - 0.01]) }; };
  { const at = lay(C_OFF + C_T + 0.0003); surfBar(m, HIDE, (s, w) => { const y = mix(1.096, 1.478, s); return at(coatPh(w, y), y); }, 16, 0.0085, 0.0022, { sink: 0.003 }); }
  for (const y0 of [1.157, 1.247, 1.34, 1.425]) {
    const at = lay(C_OFF + C_T + 0.0022), top = lay(C_OFF + C_T + 0.0048), X0 = -0.056, X1 = 0.076, XB = 0.046;
    surfBar(m, HIDE, (s, w) => at(coatPh(mix(X0, X1, s), y0), y0 + w), 12, (s) => 0.0105 * (s > 0.9 ? 1 - 0.75 * (s - 0.9) / 0.1 : 1), 0.0026, { sink: 0.002 });
    for (const dy of [-0.0045, 0.0045]) { const q = top(coatPh(X0 + 0.01, y0), y0 + dy); stud(m, GOLD, q.p, q.n, 0.0034); }           // nailed at its right end
    { const q = top(coatPh(XB, y0), y0), tx = norm(cross([0, 1, 0], q.n)), up = cross(q.n, tx), k = Math.SQRT1_2;                                // buckled at its left
      torus(m, GOLD, add(q.p, mul(q.n, -0.001)), mul(add(tx, up), k), mul(sub(up, tx), k), 0.0195, [[0.0026, -0.0012], [0.0026, 0.0034], [-0.0026, 0.0034], [-0.0026, -0.0012]], 4, { crease: 20 });
      limbTube(m, GOLD, 4, add(add(q.p, mul(tx, -0.0135)), mul(q.n, 0.003)), add(add(q.p, mul(tx, 0.0135)), mul(q.n, 0.0036)), q.n, [[0, 0.0021, 0.0019, 2], [1, 0.0014, 0.0013, 2]], { crease: 30 }); }
    { const q = top(coatPh(X1 - 0.009, y0), y0); stud(m, GOLD, q.p, q.n, 0.003); }                                                  // the stud on the strap's end
  }
}

// The mail that spreads from the throat over the shoulders (after the kit's aventail): rows [height, half width, half depth, centre z].
const AVH = lin1([[1.46, 0.258, 0.162, 0.008], [1.5, 0.254, 0.158, 0.008], [1.525, 0.24, 0.151, 0.008], [1.55, 0.208, 0.143, 0.008], [1.575, 0.165, 0.132, 0.006], [1.6, 0.118, 0.112, 0.004], [1.625, 0.092, 0.092, 0.002], [1.66, 0.072, 0.076, 0.002]]);
const avPt = (ph, y, off = 0) => { const [a, b, zc] = AVH(y), q = secPt(ph, a + off, b + off, 2.2); return [q[0], y, q[1] + zc]; };
const avEdge = (ph) => 1.497 - 0.022 * Math.max(0, Math.cos(ph)) ** 2 - 0.014 * Math.max(0, -Math.cos(ph)) ** 2;
function mantle(m) {
  const PH = angles(36), ring = (s, off, dg = 0) => PH.map((ph, i) => avPt(ph, mix(1.622, avEdge(ph), s + (i % 2 ? dg : 0)), off));
  m.loft(MAIL, [PH.map((ph) => { const q = secPt(ph, 0.066, 0.07, 2.2); return [q[0], 1.672, q[1] + 0.002]; }), ...mailRows(ring, 11), ring(1, 0.0048), ring(1.05, 0.0048, 0.035), ring(1.05, -0.008, 0.035)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  m.loft(GOLD, [ring(0.975, 0.003), ring(0.986, 0.0064), ring(1.05, 0.0064, 0.035), ring(1.058, 0.0034, 0.035)], { uv: BOX, crease: 30 });      // its border of latten rings, cut in small points
}

/* ───────────────────────────── the skirt of the coat, the belt ───────────────────────────── */

const SK_BANDS = [[1.104, 1.05], [1.06, 1.004], [1.014, 0.957], [0.967, 0.911], [0.921, 0.866]], SK_T = 0.0045, skOff = (k) => 0.002 + 0.0024 * k, BELT_Y = 1.068;
/** The kit's hips, drawn in a little (the waist keeps its size). */
const hipPt = (ph, y, off = 0) => { const p = K.hipPt(ph, y, off), k = smooth(1.1, 0.98, y); return [p[0] * mix(1, HIP_X, k), p[1], p[2] * mix(1, HIP_Z, k)]; };
function skirt(m) {
  const PH = angles(40), g = hipPt;
  const ats = SK_BANDS.map(([yT, yB], k) => lame(m, COAT, g, PH, yT, yB, skOff(k), { t: SK_T, lip: 0.007, crease: 44 }));
  SK_BANDS.forEach(([, yB], k) => {
    if (!k) return;
    const gg = (a, y) => g(a, y, skOff(k) + SK_T);
    for (let i = 0; i < 32; i++) { const ph = (i + 0.5) / 32 * TAU; if (Math.abs(wrapPh(ph)) < 12 * D) continue; const p = ats[k](ph, 0.027); stud(m, GOLD, p, surfNormal(gg, ph, yB + 0.027, 2e-3, [p[0], 0, p[2]]), 0.0056); }
  });
  { const pts = PH.map((ph) => ats[4](ph, 0.0032)); bead(m, GOLD, pts, pts.map((p) => norm([p[0], 0, p[2]])), 0.003, { loop: true, seg: 5 }); }   // the hem bound with latten
  // mail under it: the waist that shows when the body bends, and the hauberk's seat closing the coat from below
  { const P = angles(28), ring = (s, off) => P.map((ph) => coatPt(ph, mix(1.2, 1.05, s), off));
    m.loft(MAIL, [ring(0, -0.03), ...mailRows(ring, 9, { lo: -0.008, hi: -0.0046 }), ring(1, -0.03)], { uv: BOX, capStart: true, capEnd: true, crease: 34 });
    const seat = (s, off) => P.map((ph) => g(ph, mix(0.985, 0.858, s), off));
    m.loft(MAIL, [seat(0, -0.014), ...mailRows(seat, 9, { lo: -0.004, hi: -0.0006 }), seat(1, -0.03)], { uv: BOX, capStart: true, capEnd: true, crease: 34 }); }
  // the belt: black hide with lozenge mounts, a square buckle, its end hanging at the right hip
  const bo = skOff(0) + SK_T - 0.001, bg = (a, y) => g(a, y, bo + 0.004);
  m.loft(HIDE, [[BELT_Y - 0.015, bo], [BELT_Y - 0.015, bo + 0.004], [BELT_Y + 0.015, bo + 0.004], [BELT_Y + 0.015, bo]].map(([y, off]) => PH.map((ph) => g(ph, y, off))), { uv: BOX, crease: 30 });
  for (let k = 0; k < 18; k++) { const ph = (k + 0.5) / 18 * TAU, a = wrapPh(ph); if (Math.abs(a) < 16 * D || (a < -22 * D && a > -38 * D)) continue; const p = bg(ph, BELT_Y); fanPlate(m, GOLD, p, surfNormal(bg, ph, BELT_Y, 2e-3, [p[0], 0, p[2]]), [0, 1, 0], 0.0105, { boss: 0.0052, rim: 0.0024, seg: 4 }); }
  { const p = bg(0, BELT_Y), k = Math.SQRT1_2;
    torus(m, GOLD, add(p, [0, 0, -0.0012]), [k, k, 0], [-k, k, 0], 0.027, [[0.0034, -0.001], [0.0034, 0.0042], [-0.0034, 0.0042], [-0.0034, -0.001]], 4, { crease: 20 });
    limbTube(m, GOLD, 4, add(p, [-0.019, 0, 0.0036]), add(p, [0.019, 0, 0.0044]), [0, 0, 1], [[0, 0.0026, 0.0022, 2], [1, 0.0017, 0.0015, 2]], { crease: 30 }); }
  { // the strap's end: through a keeper at the right hip, then hanging down over the hoops to a latten chape
    const PH0 = -30 * D, off = (y) => 0.0105 + 0.0024 * clamp((1.05 - y) / 0.047, 0, 4), lay = (ph, y) => { const o = off(y), gg = (a, yy) => g(a, yy, o), p = gg(ph, y); return { p, n: surfNormal(gg, ph, y, 2e-3, [p[0], 0, p[2]]) }; };
    const rad = (y) => K.HIP(y)[0] * HIP_X;
    surfBar(m, HIDE, (s, w) => { const y = mix(BELT_Y + 0.004, 0.955, s); return lay(PH0 + w / rad(y), y); }, 12, 0.0105, 0.003, { sink: 0.002 });
    surfBar(m, GOLD, (s, w) => { const y = mix(0.958, 0.918, s); return lay(PH0 + w / rad(y), y); }, 6, (s) => 0.0118 * (s > 0.5 ? 1 - 0.92 * (s - 0.5) / 0.5 : 1), 0.0042, { sink: 0.002 });
    surfBar(m, GOLD, (s, w) => { const y = BELT_Y + w; return lay(PH0 + mix(-0.016, 0.016, s) / rad(y), y); }, 4, 0.0185, 0.0052, { sink: 0.001 });      // the keeper
  }
}

/* ───────────────────────────── shoulders, hands, legs ───────────────────────────── */

/**
 * A spaulder for the +X side: a cop on the point of the shoulder and three lames down the arm (after the warden's
 * pauldron, without the plates toward the neck: the mail shows there).
 */
function spaulder(Sh, El) {
  const m = new Mesh(), dU = norm(sub(El, Sh));
  const C0 = [0.1, 1.545, -0.005], Cc = [Sh[0] + 0.056, Sh[1] + 0.03, -0.005], C2 = add(Sh, mul(dU, 0.215));
  const bez = (t) => [0, 1, 2].map((k) => (1 - t) ** 2 * C0[k] + 2 * t * (1 - t) * Cc[k] + t * t * C2[k]);
  const tan = (t) => norm([0, 1, 2].map((k) => 2 * (1 - t) * (Cc[k] - C0[k]) + 2 * t * (C2[k] - Cc[k])));
  const rn = lin1([[0, 0.05], [0.45, 0.077], [1, 0.067]]), rb = lin1([[0, 0.1], [0.42, 0.116], [0.7, 0.093], [1, 0.08]]);
  const frameAt = (t) => { const T_ = tan(t); let Bf = [0, 0, 1]; Bf = norm(sub(Bf, mul(T_, dot(Bf, T_)))); return { Bf, Nn: cross(Bf, T_) }; };
  const surf = (t, ph, off, tw) => {
    const c = bez(t), { Bf, Nn } = frameAt(t), a = Math.abs(ph), h = PI / 2, RN = rn(t)[0] + off, RB = rb(t)[0] + off;
    const ridge = 1 + 0.16 * Math.max(0, 1 - a / (18 * D)), bb = RB * Math.sin(Math.min(a, h)) * Math.sign(ph);
    if (a <= h) { const nn = RN * Math.cos(ph) * ridge; return [c[0] + Nn[0] * nn + Bf[0] * bb, c[1] + Nn[1] * nn + Bf[1] * bb, c[2] + Nn[2] * nn + Bf[2] * bb]; }
    const W = frameAt(clamp(t, tw[0], tw[1])).Nn, drop = (a - h) * RB * (1 - 0.5 * smooth(0.12, 0.5, t));
    return [c[0] + Bf[0] * bb - W[0] * drop, c[1] + Bf[1] * bb - W[1] * drop, c[2] + Bf[2] * bb - W[2] * drop];
  };
  const plates = [[0.2, 0.56, 106, 0.07, 0.011, [0.6, 1]], [0.48, 0.71, 104, 0.05, 0.008, [0.6, 1]], [0.63, 0.85, 100, 0.045, 0.007, [0.7, 1]], [0.78, 0.985, 96, 0.04, 0.0062, [0.78, 1]]];
  const warp = (v) => (v < 0.75 ? v * 1.2 : 0.9 + (v - 0.75) * 0.4);                         // a ring of vertices close above each lip
  plates.forEach(([t0, t1, PhiDeg, lobe, flare, tw], k) => {
    const Phi = PhiDeg * D, nu = 16, nv = 4, last = k === plates.length - 1;
    const fw = (u, w) => { const ph = (u * 2 - 1) * Phi, te = t1 + lobe * Math.max(0, Math.cos(ph * 0.85)) ** 2.2 - 0.02; return surf(mix(t0, te, w), ph, 0.0005 + flare * w ** 1.5, tw); };
    const sh = shell(m, PLATE, nu, nv, (u, v) => fw(u, warp(v)), 0.005, { crease: 24, ne: 0.06 });
    const edge = [], en = []; for (let i = 0; i <= nu; i++) { const P = sh.P[nv * sh.w + i], Q = sh.Q[nv * sh.w + i]; edge.push(P); en.push(sub(P, Q)); }
    bead(m, k === 0 || last ? GOLD : PLATE, edge, en, k === 0 ? 0.0042 : 0.0034, { seg: 5 });
    for (const u of [0.14, 0.26, 0.38, 0.5, 0.62, 0.74, 0.86]) { const w = 0.8, e = 0.02, p = fw(u, w), nn = norm(cross(sub(fw(u + e, w), fw(u - e, w)), sub(fw(u, w + e), fw(u, w - e)))); stud(m, k ? PLATE : GOLD, p, nn, 0.0038); }
  });
  return m;
}

/** The gauntlet: the kit's mitten closed on the haft, its back fluted and riveted at the wrist like the warden's. Hand frame, kit size. */
function gauntlet(thumbX) {
  const m = K.gauntletHand(PLATE, IRON, thumbX, GRIP_CURLS, false);
  const BK = lin1([[-0.014, 0.038, 0.024], [0.03, 0.046, 0.0255], [0.068, 0.0495, 0.0235], [0.088, 0.0495, 0.0215]]);   // the kit's back-of-hand plate
  const g = (x, y) => { const [a, b] = BK(y), t = Math.min(0.97, Math.abs(x) / a); return [x, y, b * (1 - t ** 2.7) ** (1 / 2.7)]; };
  const at = (x, y) => { const e = 1e-3, n = norm(cross(sub(g(x + e, y), g(x - e, y)), sub(g(x, y + e), g(x, y - e)))); return { p: g(x, y), n }; };
  for (const k of [-1, 0, 1]) surfBar(m, PLATE, (s, w) => at(k * mix(0.01, 0.027, s) + w, mix(-0.003, 0.071, s)), 6, (s) => 0.0026 * (0.6 + 0.4 * Math.sin(PI * s)), 0.003, { sink: 0.002 });
  for (const x of [-0.029, -0.0185, 0.0185, 0.029]) { const q = at(x, -0.006 + 0.004 * Math.abs(x) / 0.029); stud(m, GOLD, q.p, q.n, 0.003); }
  return m;
}

/**
 * The hauberk's skirt, carried by the thigh so that it follows the leg: mail from under the coat to just above the knee,
 * hanging a little away from the cuisse toward its hem, the hem cut in points and bordered with latten. +X leg, kit frame.
 */
function thighMail(m, Hp, Kn, front) {
  const fr = limbFrame(sub(Kn, Hp), front), L = len(sub(Kn, Hp)), PHs = angles(20), s0 = -0.03, s1 = 0.7, s2 = 0.735;
  const sec = (s) => { const tt = clamp((s - 0.1) / 0.83, 0, 1); return tt < 0.5 ? [mix(0.09, 0.083, tt / 0.5), mix(0.096, 0.09, tt / 0.5)] : [mix(0.083, 0.071, (tt - 0.5) / 0.5), mix(0.09, 0.075, (tt - 0.5) / 0.5)]; };
  const ringAt = (s, off, zig = 0) => { const [a, b] = sec(s), k = clamp((s - s0) / (s2 - s0), 0, 1), fl = 0.004 + 0.0165 * k ** 1.5;      // (close to the cuisse under the coat's skirt, so that a wide stance does not push it through the hem)
    return PHs.map((ph, i) => { const q = secPt(ph, a + fl + off, b + fl + off, 2.1, 0.006, 0, 0.45); return place(add(Hp, mul(fr.Y, (s + (i % 2 ? zig : 0)) * L)), fr, q[0] - 0.006 * k * k, q[1] + 0.003 * k); }); };
  const ring = (u, off) => ringAt(mix(s0, s1, u), off);
  m.loft(MAIL, [ringAt(s0, -0.02), ...mailRows(ring, 21), ringAt(s2, 0.0046, 0.016), ringAt(s2, -0.012, 0.016)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  m.loft(GOLD, [ringAt(s1 - 0.006, 0.003), ringAt(s1 + 0.004, 0.0064), ringAt(s2, 0.0064, 0.016), ringAt(s2 + 0.005, 0.0034, 0.016)], { uv: BOX, crease: 30 });
}

/* ───────────────────────────── the halberd, its bell ───────────────────────────── */

const HAFT_R = 0.018, W_TOP = 1.3, W_HEAD = 0.8, W_BUTT = 0.78, W_GRIP2 = 0.6, BELL_AT = [-0.076, 0.9545, 0];
/**
 * The halberd, in the weapon frame at the kit's size: the right hand's grip at the origin, the head toward +Y, the axe's
 * edge toward +X. Returns {mesh, info: {length, guard, pommel, grip2}} (distances from the origin: to the point of the
 * spike, to where the head's steel begins, to the butt, to the left hand's grip).
 */
export function halberd() {
  const m = new Mesh(), R = HAFT_R, A0 = PI / 8, FLAT = R * Math.cos(PI / 8);                  // an octagonal haft, flats toward ±X and ±Z
  const oct = (mat, prof, o = {}) => m.lathe(mat, prof, { seg: 8, a0: A0, a1: A0 + TAU, uv: BOX, crease: 24, ...o });
  { const ys = []; for (let y = -0.72; y < 0.86; y += 0.12) ys.push(y);
    oct(WOOD, [[0, -0.72], ...ys.map((y) => [R, y]), [R, 0.87], [0, 0.87]], { uv: undefined, swapUV: false }); }
  // where the hands close: bound in cord under hide, a latten ring at each end
  const wrap = (y0, y1) => { const n = 18, p = [[R - 0.001, y0]]; for (let i = 0; i <= n; i++) p.push([R + 0.0022 + (i % 2 ? 0.0013 : 0), mix(y0, y1, i / n)]); p.push([R - 0.001, y1]);
    m.lathe(HIDE, p, { seg: 10, uv: BOX, crease: 50 });
    for (const y of [y0 - 0.006, y1 + 0.006]) m.lathe(GOLD, [[R - 0.001, y - 0.006], [R + 0.004, y - 0.0045], [R + 0.0052, y], [R + 0.004, y + 0.0045], [R - 0.001, y + 0.006]], { seg: 10, uv: BOX, crease: 30 }); };
  wrap(-0.08, 0.08); wrap(-W_GRIP2 - 0.075, -W_GRIP2 + 0.075);
  // the shoe: an iron ferrule drawn to a blunt point
  oct(IRON, [[0, -W_BUTT], [0.004, -W_BUTT + 0.004], [0.0085, -0.752], [0.012, -0.742], [R + 0.006, -0.738], [R + 0.006, -0.729], [R + 0.0034, -0.725], [R + 0.0034, -0.708], [R + 0.0055, -0.705], [R + 0.0055, -0.699], [R - 0.001, -0.695]]);
  // the socket
  oct(IRON, [[R - 0.001, W_HEAD - 0.004], [R + 0.0052, W_HEAD], [R + 0.0052, 0.812], [R + 0.0028, 0.816], [R + 0.0028, 0.905], [R + 0.006, 0.915], [R + 0.006, 1.052], [R + 0.0025, 1.06], [0.0135, 1.066], [0, 1.066]]);
  // langets down the flats, nailed with latten; below them a line of latten tacks down to the grip
  for (const sd of [-1, 1]) {
    const z0 = sd * (FLAT - 0.0006), z1 = sd * (FLAT + 0.003), w = 0.0062;
    m.extrude(IRON, [[-w, W_HEAD + 0.002], [w, W_HEAD + 0.002], [w, 0.535], [0, 0.505], [-w, 0.535]], [], Math.min(z0, z1), Math.max(z0, z1), { crease: 20 });
    for (const y of [0.56, 0.635, 0.71, 0.775]) stud(m, GOLD, [0, y, sd * (FLAT + 0.003)], [0, 0, sd], 0.0042);
    for (let i = 0; i < 6; i++) stud(m, GOLD, [0, 0.135 + i * 0.062, sd * FLAT], [0, 0, sd], 0.0032);
  }
  // the spike: four-sided, waisted above the socket
  { const ring = (y, a, b) => { const c = [[a, 0], [0, b], [-a, 0], [0, -b]], pts = []; for (let k = 0; k < 4; k++) { const p = c[k], q = c[(k + 1) % 4]; pts.push([p[0], y, p[1]], [(p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2]); } return pts; };
    m.loft(BLADE, [[1.05, 0.0135, 0.0115], [1.075, 0.0105, 0.009], [1.1, 0.0125, 0.0098], [1.14, 0.0138, 0.0098], [1.2, 0.0108, 0.0074], [1.26, 0.006, 0.0043], [W_TOP, 0.0006, 0.0006]].map(([y, a, b]) => ring(y, a, b)), { uv: BOX, capStart: true, capEnd: true, crease: 20 }); }

  // ── the axe: a crescent moon carried on a ring. The ring is the city's eclipse; the sky shows through it, and between
  //    the horns and the haft.
  const C = [0.03, 0.985], Re = 0.185, aLo = -74 * D, aHi = 80 * D, T0 = 0.0034, NA = 30;
  const wb = (a) => 0.003 + 0.024 * Math.sin(PI * (a - aLo) / (aHi - aLo)) ** 0.7;             // width of the ground bevel
  const O = (a, w = 0) => [C[0] + (Re - w) * Math.cos(a), C[1] + (Re - w) * Math.sin(a)];
  const as = Array.from({ length: NA + 1 }, (_, i) => mix(aLo, aHi, i / NA));
  const circle3 = (a, b, c) => { const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])), A = a[0] ** 2 + a[1] ** 2, B = b[0] ** 2 + b[1] ** 2, Cc = c[0] ** 2 + c[1] ** 2;
    const ux = (A * (b[1] - c[1]) + B * (c[1] - a[1]) + Cc * (a[1] - b[1])) / d, uy = (A * (c[0] - b[0]) + B * (a[0] - c[0]) + Cc * (b[0] - a[0])) / d; return { c: [ux, uy], r: Math.hypot(a[0] - ux, a[1] - uy) }; };
  const inn = circle3(O(aLo, 0.003), [0.098, 0.986], O(aHi, 0.003)), innAt = (y) => [inn.c[0] + Math.sqrt(inn.r ** 2 - (y - inn.c[1]) ** 2), y];   // the crescent's inner edge: an arc through both horns, standing off the haft
  const RC = [0.058, 0.985], RO = 0.047, RH = 0.029, SX = 0.0215, ringPt = (th) => [RC[0] + RO * Math.cos(th), RC[1] + RO * Math.sin(th)];
  const thS = Math.acos((SX - RC[0]) / RO), past = (th) => Math.hypot(ringPt(th)[0] - inn.c[0], ringPt(th)[1] - inn.c[1]) >= inn.r;             // where the ring meets the socket; whether it has run into the crescent
  let th0 = -PI / 2, th1 = PI / 2; while (th0 < 0 && !past(th0)) th0 += 0.004; while (th1 > 0 && !past(th1)) th1 -= 0.004;
  const arc = (a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => ringPt(mix(a0, a1, i / n)));
  const cusp = (y, dy) => { const q = innAt(y); return [q[0] - 0.024, y + dy]; };            // a Gothic cusp on the inner edge, pointing at the haft
  const lowIn = [innAt(0.945), innAt(0.925), innAt(0.909), cusp(0.899, -0.004), innAt(0.889), innAt(0.868), innAt(0.846), innAt(0.826)];
  const upIn = [innAt(1.147), innAt(1.127), innAt(1.106), innAt(1.086), cusp(1.076, 0.004), innAt(1.066), innAt(1.045), innAt(1.028)];
  const circ = (c, r, n) => Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos(i / n * TAU), c[1] + r * Math.sin(i / n * TAU)]);
  const pierce = [O(-43 * D, 0.058), O(47 * D, 0.058)];
  m.extrude(BLADE, [...arc(-thS, th0, 10), ...lowIn, ...as.map((a) => O(a, wb(a))), ...upIn, ...arc(th1, thS, 10)], [circ(RC, RH, 24), ...pierce.map((c) => circ(c, 0.0066, 10))], -T0, T0, { crease: 20 });
  // the bevel ground down to the edge, and the edge itself a second, steeper one: the line of bright steel
  m.loft(BLADE, as.map((a) => { const w = wb(a), o = O(a), e = O(a, Math.min(0.0036, w * 0.3)), b = O(a, w), te = Math.min(0.0013, T0 * 0.4 * w / 0.027 + 0.0003);
    return [[o[0], o[1], 0], [e[0], e[1], te], [b[0], b[1], T0], [b[0], b[1], -T0], [e[0], e[1], -te]]; }), { uv: BOX, capStart: true, capEnd: true, crease: 16 });
  // a line cut into each flat inside the bevel, following the edge
  for (const sd of [-1, 1]) m.loft('blackmatte', as.filter((_, i) => i >= 3 && i <= NA - 3).map((a, i, l) => { const k = Math.sin(PI * i / (l.length - 1)) ** 0.5, w = wb(a) + 0.007, p0 = O(a, w), p1 = O(a, w + 0.0008 + 0.0026 * k); return [[p0[0], p0[1], sd * (T0 + 0.0003)], [p1[0], p1[1], sd * (T0 + 0.0003)]]; }), { uv: BOX, closed: false, flip: sd > 0, crease: 20 });
  // a ring of latten let into each flat round the hole
  for (const sd of [-1, 1]) torus(m, GOLD, [RC[0], RC[1], sd * T0], [1, 0, 0], [0, sd, 0], RH + 0.0048, [[0.0036, -0.0006], [0.0036, 0.0009], [0.0018, 0.0016], [-0.0018, 0.0016], [-0.0036, 0.0009], [-0.0036, -0.0006]], 28, { crease: 40 });
  // the beak behind: hooked downward, ridged
  { const cl = [[-0.02, 0.992], [-0.05, 0.996], [-0.082, 0.992], [-0.112, 0.979], [-0.136, 0.957], [-0.151, 0.927]], hh = [0.034, 0.028, 0.0225, 0.017, 0.0105, 0.001], tz = [0.0075, 0.007, 0.0062, 0.0052, 0.0038, 0.0006];
    m.loft(BLADE, cl.map((c, i) => { const a = cl[Math.max(0, i - 1)], b = cl[Math.min(cl.length - 1, i + 1)], t = norm([b[0] - a[0], b[1] - a[1], 0]), nn = [-t[1], t[0], 0], h = hh[i], z = tz[i];
      const v = [[h, 0], [0, z], [-h, 0], [0, -z]], pts = []; for (let k = 0; k < 4; k++) { const p = v[k], q = v[(k + 1) % 4]; for (const [e, f] of [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]]) pts.push([c[0] + nn[0] * e, c[1] + nn[1] * e, f]); } return pts; }), { uv: BOX, capStart: true, capEnd: true, crease: 20 }); }
  // the lug under the beak that the bell's chain hangs from
  torus(m, IRON, [BELL_AT[0], BELL_AT[1] + 0.0075, 0], [1, 0, 0], [0, 1, 0], 0.0075, [[0.0026, -0.0028], [0.0026, 0.0028], [-0.0026, 0.0028], [-0.0026, -0.0028]], 10, { crease: 50 });
  return { mesh: m, info: { length: W_TOP, guard: W_HEAD, pommel: W_BUTT, grip2: W_GRIP2 } };
}

/** The signal bell on its chain: fixing point at the origin, hanging toward −Y. Returns {mesh, length}. */
function bellDangle() {
  const m = new Mesh(), nL = 3, pitch = 0.0165, wire = [[0.002, -0.002], [0.002, 0.002], [-0.002, 0.002], [-0.002, -0.002]];
  for (let k = 0; k < nL; k++) torus(m, IRON, [0, -0.0086 - k * pitch, 0], k % 2 ? [1, 0, 0] : [0, 0, 1], [0, 1, 0], 0.0052, wire, 10, { ry: 0.0105, crease: 50 });
  const y0 = -0.0086 - (nL - 1) * pitch - 0.0105 - 0.0036, k = 0.84;                          // crown of the bell: its lug hangs in the last link
  torus(m, GOLD, [0, y0 + 0.0058, 0], [1, 0, 0], [0, 1, 0], 0.0056, [[0.0023, -0.0023], [0.0023, 0.0023], [-0.0023, 0.0023], [-0.0023, -0.0023]], 10, { crease: 50 });
  const prof = [[0, -0.07], [0.02, -0.074], [0.0325, -0.086], [0.0352, -0.0935], [0.0385, -0.0945], [0.0405, -0.089], [0.037, -0.074], [0.0305, -0.052], [0.026, -0.03], [0.0236, -0.016], [0.0252, -0.0145], [0.0252, -0.012], [0.0228, -0.0105], [0.0185, -0.005], [0.0085, -0.0008], [0.0085, 0.003], [0, 0.003]];
  m.lathe(GOLD, prof.map(([r, y]) => [r * k, y0 + y * k]), { seg: 16, uv: BOX, crease: 30 });
  m.lathe(IRON, [[0, -0.104], [0.0075, -0.103], [0.0098, -0.096], [0.007, -0.0885], [0.003, -0.07], [0, -0.07]].map(([r, y]) => [r * k, y0 + y * k]), { seg: 8, uv: BOX, crease: 40 });   // clapper
  return { mesh: m, length: -(y0 - 0.104 * k) };
}

/* ───────────────────────────── the rig ───────────────────────────── */

const KSH = [0.232, 1.558, -0.005];                                                        // the kit's shoulder
const J = { hips: [0, 0.96 + DY, 0], waist: WAIST, neck: lift([0, NECK_Y, 0.002]), shL: lift(KSH) };
J.hipL = [0.094 * LEG_XZ, 0.96 * LEG_Y, 0]; J.knL = [0.122 * LEG_XZ, 0.515 * LEG_Y, 0.014 * LEG_XZ]; J.anL = [0.146 * LEG_XZ, 0.098 * LEG_Y, -0.012 * LEG_XZ];
const UPPER = 0.305 * ARM, FORE = 0.262 * ARM;
// rest arm: hanging, a little out and forward, the elbow bent about twenty degrees and pointing back
J.wrL = add(J.shL, mul(norm([0.17, -1, 0.15]), 0.558 * ARM));
J.elL = ik2(J.shL, J.wrL, UPPER, FORE, [0.3, 0.05, -1]);
const mirror = (p) => [-p[0], p[1], p[2]];
for (const k of ['sh', 'el', 'wr', 'hip', 'kn', 'an']) J[k + 'R'] = mirror(J[k + 'L']);

const frameOf = (pivot, child, bend) => { const Y = norm(sub(child, pivot)), Z = norm(sub(bend, mul(Y, dot(bend, Y)))), Xa = cross(Y, Z); return [Xa[0], Y[0], Z[0], Xa[1], Y[1], Z[1], Xa[2], Y[2], Z[2]]; };

/**
 * Build the halberdier. Returns { parts: {name: Mesh (kit size, pivot at the origin)}, rig (kit size), J,
 * clothMats: materials of the simulated cloth, to travel with the asset, scale }.
 */
export function foeRig() {
  const parts = {}, put = (name, mesh, pivot) => { parts[name] = pivot ? mesh.transform(T(-pivot[0], -pivot[1], -pivot[2])) : mesh; };
  const up = T(0, DY, 0), stoop = X(T(...WAIST), RX(STOOP), T(-WAIST[0], -WAIST[1], -WAIST[2]), up);

  // ── pelvis: the coat's skirt, the belt, mail under them
  const pel = new Mesh(); skirt(pel); pel.transform(up); put('pelvis', pel, J.hips);

  // ── torso: the coat of plates, the mail over the shoulders
  const tk = new Mesh(); coat(tk); mantle(tk); tk.transform(stoop); put('torso', tk, J.waist);

  // ── head: the kettle hat and the coif, looking down a little at whoever stands before it
  const head = new Mesh().add(kettleHelm(), X(T(...J.neck), RX(STOOP + HEAD_TILT)));
  put('head', head, J.neck);

  // ── arms (built for +X at the kit's shoulder, then drawn out and carried to the shoulder)
  const sh0 = KSH, wr0 = add(sh0, mul(sub(J.wrL, J.shL), 1 / ARM)), el0 = add(sh0, mul(sub(J.elL, J.shL), 1 / ARM));
  const armL = { upper: new Mesh(), elbow: new Mesh(), fore: new Mesh() };
  K.arm(PLATE, GOLD, 1, sh0, el0, wr0, armL);
  { const dU = norm(sub(el0, sh0)), dF = norm(sub(wr0, el0)), out = norm([1, -0.1, -0.25]);
    const A = add(sh0, mul(dU, 0.02)), B = add(el0, mul(dU, -0.015)), secU = (t) => [mix(0.058, 0.048, t), mix(0.062, 0.051, t), 2.1];
    // the hauberk's sleeve to the middle of the upper arm, bordered with latten
    const row = (t, off) => { const q = secU(t); return [t, q[0] + 0.0028 + off, q[1] + 0.0028 + off, 2.1]; }, rows = [], t0 = -0.05, t1 = 0.47, nR = 11;
    for (let r = 0; r < nR; r++) rows.push(row(mix(t0, t1, r / nR), 0.0012), row(mix(t0, t1, (r + 0.93) / nR), 0.0046));
    limbTube(armL.upper, MAIL, 16, A, B, out, [...rows, row(t1 + 0.012, 0.0046), row(t1 + 0.012, -0.004)], { crease: 30 });
    limbTube(armL.upper, GOLD, 16, A, B, out, [row(t1 - 0.03, 0.003), row(t1 - 0.02, 0.0064), row(t1 + 0.014, 0.0064), row(t1 + 0.02, 0.003)], { crease: 30, capStart: false, capEnd: false });
    // lames above the couter and below it, a wire round the gauntlet's cuff
    limbLames(armL.upper, PLATE, A, B, out, secU, [[0.6, 0.82, 0.0048], [0.76, 0.97, 0.0048]]);
    const A2 = add(el0, mul(dF, 0.035)), B2 = add(wr0, mul(dF, -0.03)), secF = (t) => [mix(0.05, 0.0415, t), mix(0.049, 0.0395, t), 2.1, 0.007, 0, 0.42];
    limbLames(armL.fore, PLATE, A2, B2, out, secF, [[0.02, 0.26, 0.0046]]);
    const fr = limbFrame(dF, out), cc = add(wr0, mul(dF, -0.1 + 0.112 * 0.08)), lipP = [], lipN = [];
    for (const ph of angles(20)) { const q = secPt(ph, 0.0635, 0.0605, 2.1), p = place(cc, fr, q[0], q[1]); lipP.push(p); lipN.push(norm(sub(p, cc))); }
    bead(armL.fore, GOLD, lipP, lipN, 0.0042, { loop: true, seg: 6 });
  }
  fatten(armL.upper, sh0, el0, ARM_FAT); fatten(armL.fore, el0, wr0, ARM_FAT);
  const armM = X(T(...J.shL), S(ARM), T(-sh0[0], -sh0[1], -sh0[2]));
  for (const k of ['upper', 'elbow', 'fore']) armL[k].transform(armM);
  const paulL = spaulder(sh0, el0).transform(X(T(...J.shL), RX(STOOP), S(1.04), T(-sh0[0], -sh0[1], -sh0[2])));

  // ── legs
  const legInfo = {}, legL = { thigh: new Mesh(), knee: new Mesh(), shin: new Mesh(), foot: new Mesh() };
  K.leg(PLATE, GOLD, 0, { split: legL, info: legInfo });
  { const { Hp, Kn, An, front } = legInfo;
    thighMail(legL.thigh, Hp, Kn, front);
    // a band above the ankle
    const A3 = [Kn[0], Kn[1] - 0.06, Kn[2]], secS = (t) => (t < 0.75 ? [0.06, 0.066, 2.1, 0.0105, 0, 0.42] : [mix(0.052, 0.047, (t - 0.75) / 0.19), mix(0.058, 0.054, (t - 0.75) / 0.19), 2.1, 0.0095, 0, 0.42]);
    limbLames(legL.shin, PLATE, A3, An, front, secS, [[0.78, 0.93, 0.0052]], { N: 24, e: 0.03 });
  }
  const legM = S(LEG_XZ, LEG_Y, LEG_XZ);
  for (const k of ['thigh', 'knee', 'shin', 'foot']) legL[k].transform(legM);

  const M = S(-1, 1, 1), mir = (mesh) => new Mesh().add(mesh, M);
  put('pauldronR', mir(paulL), J.shR); put('pauldronL', paulL, J.shL);
  for (const [nm, mesh, piv] of [['upper', armL.upper, 'sh'], ['elbow', armL.elbow, 'el'], ['fore', armL.fore, 'el'],
    ['thigh', legL.thigh, 'hip'], ['knee', legL.knee, 'kn'], ['shin', legL.shin, 'kn'], ['foot', legL.foot, 'an']]) {
    put(nm + 'R', mir(mesh), J[piv + 'R']); put(nm + 'L', mesh, J[piv + 'L']);
  }
  // ── gauntlets, closed on the haft
  const hand = (thumbX) => gauntlet(thumbX).transform(S(HAND));
  put('handL', hand(1)); put('handR', hand(-1));
  // ── the halberd and its bell
  const hb = halberd(); put('weapon', hb.mesh);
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
  ].map((p) => ({ ...p, mesh: 'halberdier/' + p.name }));
  const top = (name) => { const q = list.find((e) => e.name === name); return parts[name].bounds().hi[1] + J[q.pivot][1]; };

  // where the cloth hangs. The long panel down the back: from under the edge of the mail between the shoulder blades.
  // The panel before the legs: from under the belt.
  const rel = (p, piv) => sub(p, piv);
  const cape = { part: 'torso', mat: 'halb_cape', anchors: [150, 162, 174, 186, 198, 210].map((deg) => { const ph = deg * D; return rel(lift(avPt(ph, avEdge(ph) + 0.004, -0.004)), J.waist); }), length: 1.26, width: 0.48 };
  const tabard = { part: 'pelvis', mat: 'halb_tabard', anchors: [-24, -12, 0, 12, 24].map((deg) => rel(add(hipPt(deg * D, 1.049, 0.0125), [0, DY, 0]), J.hips)), length: 0.62, width: 0.25 };
  const rig = {
    scale: 1, height: top('head'), heightAll: Math.max(top('head'), top('torso')),
    joints: Object.fromEntries(['hips', 'waist', 'neck', 'shR', 'shL', 'elR', 'elL', 'wrR', 'wrL', 'hipR', 'hipL', 'knR', 'knL', 'anR', 'anL'].map((k) => [k, J[k]])),
    len: { upper: UPPER, fore: FORE, thigh: len(sub(J.knL, J.hipL)), shin: len(sub(J.anL, J.knL)), ankle: J.anL[1], footLen: (legInfo.heel + legInfo.toe) * LEG_XZ, footHeel: legInfo.heel * LEG_XZ },
    frames, parts: list,
    footYaw: { L: legInfo.yaw, R: -legInfo.yaw },   // rest toe-out baked into the feet (radians about +Y; + turns the toe toward +X)
    hand: { grip: mul(GRIP_CENTRE, HAND), axis: [-1, 0, 0], axisR: [-1, 0, 0], axisL: [1, 0, 0], knuckle: [0, 1, 0], back: [0, 0, 1], curls: GRIP_CURLS },
    weapon: hb.info,
    cloth: { cape, tabard },
    dangles: [{ name: 'bell', mesh: 'halberdier/bell', part: 'weapon', pivot: BELL_AT, length: bell.length }],
  };
  return { parts, rig, J, clothMats: ['halb_cape', 'halb_tabard'], scale: SCALE };
}
