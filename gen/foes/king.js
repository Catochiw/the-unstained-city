// 无垢王 · The Unstained King — the last foe of a run, as rigid parts for the runtime's IK rig, with its skeleton.
//
// What all the black iron in the city serves. Where its servants are blackened, dented and burning inside, it is
// immaculate: tall, upright, evenly made, in a whole harness of pale enamelled plate. Every lame ends in a hair-line of
// gilding; the breast and the belly are fluted in sprays, the great plates of the shoulders too; nothing on it is rubbed,
// dented or stained. Its helm has no face: a smooth prow of white with one lancet of darkness down its ridge — the
// servants look through a cross of embers, the king through a single narrow window with a cold white light behind it —
// and the crown is part of the helm: six small belfries, each with its bell hanging in it, and between them six bells
// standing on the band. A deep collar of plate, and on the breast a collar of gilt links with the city's badge hanging
// from it. In its right hand a long slender war sword of pale steel, its fuller gilt, its cross gilt with a bell at
// each end, its pommel a bell; in its left a hand-bell with a turned handle.
// Not modelled: the great mantle (white, powdered with gold bells, from the collar to the floor) and the panel that hangs
// from its belt with the bell in its ring — the runtime hangs them as cloth from the anchors given here.
//
// Frames, as for every foe (see gen/foes/build.js and gen/actors/rig.js): the figure stands on y = 0 at the origin facing
// +Z, its right (sword) hand on −X; body parts in the rest pose with their pivot joint at the origin; hands in the hand
// frame (wrist at the origin, fingers +Y, back of the hand +Z; the right thumb on −X, the left on +X); the sword in the
// weapon frame (the right hand's grip at the origin, blade +Y, edges ±X); the bell in the LEFT hand's frame (part
// `offhand`): its handle lies along X through the grip, the bell on the little finger's side (−X), so that with the
// thumb uppermost it hangs mouth down. Everything is at the kit's size (an ordinary man); the exporter scales by `scale`.
import { Mesh } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, mix, clamp, smooth, T, S, RX, RZ, X, basis, PI, TAU, DEG } from '../lib/math.js';
import { BOX, lin1, spline1, secPt, angles, limbFrame, place, limbTube, shell, bead, rivet, surfBar, fanPlate, surfNormal, ik2 } from '../kit/statue-lib.js';
import { _parts as K } from '../kit/statue.js';
import { breastZ, NECK_Y, WAIST_Y } from '../actors/items.js';
import { gripHand, VM_GRIP } from '../actors/gear.js';

const D = DEG;
export const SCALE = 1.4;
const EN = 'kingenamel', AU = 'kinggilt', MAIL = 'kingmail', BL = 'kingblade', HIDE = 'kinghide', COLD = 'glow_cold';
// proportions against the kit's ordinary man: long in the leg, upright, the chest only a little deepened
const LEG_Y = 1.08, LEG_XZ = 1.0, DY = 0.96 * (LEG_Y - 1);       // everything above the hips rides up by DY
const ARM = 1.07, HAND = 1.14, CHEST_X = 1.07, CHEST_Z = 1.03, HEAD_TILT = 3 * D, HELM = 1.05;
const wrapPh = (ph) => { ph = ((ph % TAU) + TAU) % TAU; return ph > PI ? ph - TAU : ph; };
const chestW = (y) => smooth(1.2, 1.44, y) * (1 - smooth(1.545, 1.612, y));
const chest = (p) => { const w = chestW(p[1]); return [p[0] * (1 + (CHEST_X - 1) * w), p[1], 0.01 + (p[2] - 0.01) * (1 + (CHEST_Z - 1) * w)]; };
const WAIST = [0, WAIST_Y + DY, 0.004];
const lift = (p) => [p[0], p[1] + DY, p[2]];
const tor = (p) => lift(chest(p));

/* ───────────────────────────── small makers ───────────────────────────── */

/** A ring about centre c in the plane of unit vectors Xa, Ya (radii rx, o.ry); prof: its section [[radial, axial], …]. */
function torus(m, mat, c, Xa, Ya, rx, prof, seg = 40, o = {}) {
  const Za = cross(Xa, Ya), ry = o.ry ?? rx, fr = [];
  for (let i = 0; i < seg; i++) { const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a); fr.push({ p: add(c, add(mul(Xa, ca * rx), mul(Ya, sa * ry))), n: norm(add(mul(Xa, ca * ry), mul(Ya, sa * rx))), b: Za }); }
  m.sweep(mat, prof, fr, { closed: true, loop: true, uv: BOX, crease: o.crease ?? 34 });
}
const wire = (r) => [[r, -r], [r, r], [-r, r], [-r, -r]];
/** v ∈ 0..1 → a value, visiting the given ones at equal steps of v. */
const rows = (ys) => (v) => { const t = clamp(v) * (ys.length - 1), i = Math.min(ys.length - 2, Math.floor(t)); return mix(ys[i], ys[i + 1], t - i); };
/**
 * A lapped lame about a body surface g(ph, y, off): from yT (tucked under the plate above) down to a lip at yB.
 * Returns at(ph, dy): a point on its face dy above the lip.
 */
function lame(m, mat, g, PH, yT, yB, off, o = {}) {
  const lip = o.lip ?? 0.0065, t = o.t ?? 0.0064, dip = o.dip || (() => 0), rise = o.rise || (() => 0);   // dip: the lip lower (−) or higher (+) at ph; rise: the same for its top edge
  const r = (s, dy, of) => PH.map((ph) => g(ph, mix(yT + rise(ph), yB + dip(ph), s) + dy, of));
  m.loft(mat, [r(0, 0, off + 0.0008), r(0.5, 0, off + t * 0.82), r(1, lip, off + t), r(1, 0, off + t), r(1, 0, off + 0.001)], { uv: BOX, capStart: true, capEnd: true, crease: o.crease ?? 24 });
  return (ph, dy = lip * 0.5) => g(ph, yB + dy + dip(ph), off + t * (dy > lip ? 0.94 : 1));
}
/** A gilt wire laid round a closed line of points lying on a body: pts, with `down` how far its normal leans downward. */
const hoop = (m, pts, r, o = {}) => bead(m, o.mat || AU, pts, pts.map((p) => norm([p[0], (o.lean ?? 0) * Math.hypot(p[0], p[2]), p[2] - (o.zc ?? 0)])), r, { loop: true, seg: o.seg ?? (r < 0.0018 ? 3 : 5) });
/** A bead round a limb between A and B at fraction t of its length; s: its section there [a, b, e, kf, kb, kw]. */
function limbBead(m, mat, A, B, front, t, s, r, N = 20, seg = 5) {
  const fr = limbFrame(sub(B, A), front), c = add(A, mul(fr.Y, t * len(sub(B, A)))), pts = [], nn = [];
  for (const ph of angles(N)) { const q = secPt(ph, s[0], s[1], s[2] ?? 2.1, s[3] || 0, s[4] || 0, s[5] ?? 0.8), p = place(c, fr, q[0], q[1]); pts.push(p); nn.push(norm(sub(p, c))); }
  bead(m, mat, pts, nn, r, { loop: true, seg });
}
/** Lapped lames round a limb between A and B (bands [t0, t1, off] as fractions of its length), standing `off` proud of secAt(t). */
function limbLames(m, mat, A, B, front, secAt, bands, o = {}) {
  for (const [t0, t1, off] of bands) {
    const s = (t, k) => { const q = secAt(t); return [t, q[0] + off * k, q[1] + off * k, q[2] ?? 2.1, q[3] || 0, 0, q[5] ?? 0.45]; }, e = o.e ?? 0.024;
    limbTube(m, mat, o.N ?? 20, A, B, front, [s(t0, 0.15), s(mix(t0, t1, 0.5), 0.9), s(t1 - e, 1), s(t1, 1), s(t1, 0.12)], { crease: 24 });
  }
}

/* ───────────────────────────── the helm and its crown ───────────────────────────── */

// half width, half depth before and behind the ears, by height above the rim
const HS = spline1([[0, 0.1195, 0.129, 0.1265], [0.012, 0.115, 0.1255, 0.122], [0.036, 0.1085, 0.123, 0.1175], [0.072, 0.1075, 0.1325, 0.1185], [0.12, 0.1095, 0.144, 0.123], [0.168, 0.1108, 0.1475, 0.127],
  [0.214, 0.109, 0.142, 0.128], [0.258, 0.1015, 0.1275, 0.1235], [0.298, 0.087, 0.107, 0.109], [0.334, 0.063, 0.077, 0.081], [0.358, 0.035, 0.043, 0.045], [0.371, 0.007, 0.009, 0.009]]);
// the ridge down the face, running on over the skull as a low comb
const HKF = lin1([[0.03, 0], [0.075, 0.0065], [0.13, 0.013], [0.19, 0.012], [0.24, 0.0075], [0.3, 0.004], [0.36, 0.0015], [0.372, 0]]);
const HELM_TOP = 0.372, E_H = 2.15;
function helmPt(ph, y, off = 0, shrink = 1) {
  const [a0, bf0, bb0] = HS(y), s = Math.sin(ph), c = Math.cos(ph), a = (Math.max(0.004, a0) + off) * shrink, b = (Math.max(0.004, c >= 0 ? bf0 : bb0) + off) * shrink;
  const x = a * Math.sign(s) * Math.abs(s) ** (2 / E_H);
  let z = b * Math.sign(c) * Math.abs(c) ** (2 / E_H);
  if (c > 1e-9) z += HKF(y)[0] * shrink * Math.max(0, 1 - Math.abs(x) / (a * 0.62));
  return [x, y, z + 0.003];
}

/** One of the crown's six belfries: a plinth, four posts, a cornice, a spire with its knop — and the bell hanging inside. Stands on y = 0, its front toward +Z. */
function belfry() {
  const b = new Mesh(), W = 0.0125, Dp = 0.0105, sq = (hx, hz, y, cx = 0, cz = 0) => [[cx + hx, y, cz + hz], [cx + hx, y, cz - hz], [cx - hx, y, cz - hz], [cx - hx, y, cz + hz]], o = { uv: BOX, capStart: true, capEnd: true, crease: 30 };
  b.loft(AU, [sq(W, Dp, -0.005), sq(W, Dp, 0.0058), sq(W * 0.86, Dp * 0.86, 0.0086)], o);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.loft(AU, [sq(0.0021, 0.0021, 0.008, sx * 0.0092, sz * 0.0074), sq(0.0021, 0.0021, 0.052, sx * 0.0092, sz * 0.0074)], o);
  b.loft(AU, [sq(W * 0.9, Dp * 0.9, 0.0505), sq(W * 0.9, Dp * 0.9, 0.0548), sq(W * 1.1, Dp * 1.1, 0.0564), sq(W * 1.1, Dp * 1.1, 0.0596)], o);
  b.loft(AU, [sq(W, Dp, 0.0596), sq(W * 0.6, Dp * 0.6, 0.073), sq(W * 0.33, Dp * 0.33, 0.094), sq(W * 0.15, Dp * 0.15, 0.119), sq(0.0005, 0.0005, 0.141)], o);
  b.lathe(AU, [[0, 0.1135], [0.0027, 0.1148], [0.0035, 0.1185], [0.0027, 0.1222], [0, 0.1235]], { seg: 6, uv: BOX, crease: 40 });
  // the bell: white, mouth down, on a short stem from the lintel
  b.lathe(EN, [[0, 0.0178], [0.0066, 0.0178], [0.0076, 0.0192], [0.0069, 0.0226], [0.0054, 0.0288], [0.0045, 0.036], [0.0038, 0.041], [0.0021, 0.0444], [0.0011, 0.0455], [0.0011, 0.051], [0, 0.051]], { seg: 8, uv: BOX, crease: 34 });
  b.lathe(AU, [[0, 0.0138], [0.0019, 0.0144], [0.0024, 0.0162], [0.0012, 0.0178], [0, 0.0178]], { seg: 5, uv: BOX, crease: 40 });   // the clapper's end
  return b;
}
/** One of the six bells that stand on the band between the belfries. */
function crownBell() {
  const b = new Mesh();
  b.lathe(AU, [[0, -0.003], [0.0104, -0.003], [0.012, 0.0012], [0.0122, 0.0026], [0.0108, 0.0066], [0.0086, 0.0148], [0.0073, 0.0238], [0.0078, 0.025], [0.0066, 0.0266], [0.0064, 0.03], [0.0045, 0.0345], [0.0023, 0.0364], [0.0023, 0.0384], [0, 0.0384]], { seg: 10, uv: BOX, crease: 34 });
  torus(b, AU, [0, 0.0424, 0], [1, 0, 0], [0, 1, 0], 0.0041, wire(0.0013), 8, { crease: 50 });
  return b;
}

/**
 * The king's helm: a smooth ovoid, its face a prow with one lancet of darkness on the ridge and a cold light behind;
 * skull, visor, bevor and a fluted crown plate; the crown is forged on. Local origin at the centre of the lower rim,
 * facing +Z; 0.372 tall without its finial, about 0.42 to the tips of the belfries (the rig sets it on the neck a twentieth larger).
 */
export function kingHelm() {
  const m = new Mesh(), H = helmPt, TH = 0.004, SE = 58, VO = 0.0045, BO = 0.002;
  const YV0 = 0.07, YC = 0.226, YL0 = 0.092, YL1 = 0.212, LW = 0.006;
  // the lancet: its half width at height y — straight-sided, a pointed arch at its head, narrowing a little to a pointed foot
  const hw = (y) => { if (y <= YL0 || y >= YL1) return 0; const ta = Math.min(1, (YL1 - y) / 0.036), tb = Math.min(1, (y - YL0) / 0.014); return LW * (1 - (1 - ta) ** 1.7) * mix(0.6, 1, smooth(YL0, YL0 + 0.075, y)) * tb ** 0.75; };
  const angOf = (w, y, off) => Math.asin(Math.min(1, Math.max(0, w / (HS(y)[0] + off)) ** (E_H / 2)));   // the angle at which the surface is w from the ridge
  const a0 = (y) => angOf(hw(y), y, VO);
  const aEk = lin1([[0.055, 54], [0.1, 61], [0.172, 67], [YC, 62]]), aE = (y) => aEk(y)[0] * D;                  // the visor's rear edge
  const g = (off) => (ph, y) => H(ph, y, off), nrmAt = (off, ph, y) => { const p = H(ph, y, off); return surfNormal(g(off), ph, y, 2e-3, [p[0], 0, p[2] - 0.003]); };

  // ── darkness inside, and the light: a strip well behind the lancet
  const P32 = angles(32);
  m.loft('dark', [0.03, 0.1, 0.2, 0.3, 0.345].map((y) => P32.map((ph) => H(ph, y, 0, 0.86))), { uv: BOX, capStart: true, capEnd: true });
  m.grid(COLD, 2, 10, (u, v) => H(mix(-10, 10, u) * D, mix(YL0 - 0.014, YL1 + 0.014, v), 0, 0.905), { uvf: (u, v) => [u * 0.05, v * 0.3] });

  // ── the skull: one plate over the back and the sides, from the rim to under the crown
  { const yv = rows([0, 0.012, 0.036, 0.072, 0.12, 0.168, 0.2, YC]); shell(m, EN, 30, 7, (u, v) => H(mix(SE, 360 - SE, u) * D, yv(v)), TH, { crease: 22 }); }
  // ── the bevor: the chin and the throat, lapping the skull at each side, rising toward the pivots
  { const bv = rows([0, 0.15, 0.45, 0.78, 1]), f = (u, v) => { const ph = mix(-63, 63, u) * D, yT = YV0 + 0.004 + 0.024 * (Math.abs(ph) / (63 * D)) ** 2; return H(ph, mix(0, yT, bv(v)), BO); };
    const sh = shell(m, EN, 20, 4, f, TH, { crease: 22 });
    for (const col of [0, 20]) { const pts = []; for (let j = 0; j <= 4; j++) pts.push(sh.P[j * sh.w + col]); bead(m, AU, pts, pts.map((p) => norm([p[0], 0, p[2] - 0.003])), 0.002, { seg: 5 }); } }
  // ── the visor: two halves meeting on the ridge, parted only by the lancet; its foot comes to a point under the chin
  const VY = [YV0 - 0.008, YV0 + 0.006, YL0, YL0 + 0.005, YL0 + 0.014, 0.122, 0.142, 0.16, 0.176, YL1 - 0.024, YL1 - 0.013, YL1 - 0.005, YL1, YC], yv = rows(VY), nv = VY.length - 1, nu = 12;
  for (const sd of [1, -1]) {
    const f = (u, v) => { const c = sd > 0 ? u : 1 - u, y = yv(v) - 0.014 * (1 - c) ** 1.6 * Math.max(0, 1 - v * nv), a = mix(a0(y), aE(y), c); return H(sd * a, y, VO); };   // c: 0 on the ridge … 1 at the rear edge
    const sh = shell(m, EN, nu, nv, f, TH, { crease: 22 });
    const rear = sd > 0 ? nu : 0, path = [];
    for (let i = 0; i <= nu; i++) path.push(sh.P[sd > 0 ? i : nu - i]);                                           // along its foot from the ridge to the rear corner …
    for (let j = 1; j <= nv - 1; j++) path.push(sh.P[j * sh.w + rear]);                                           // … and up its rear edge to the crown
    bead(m, AU, path, path.map((p) => norm([p[0], -0.15, p[2] - 0.003])), 0.0024, { seg: 5 });
    // a second, finer line inside the first: the border a goldsmith engraves
    const in2 = []; for (let j = 2; j <= nv - 1; j++) { const y = VY[j], a = aE(y) - 0.0078 / (HS(y)[0] + VO); in2.push(H(sd * a, y, VO)); }
    bead(m, AU, in2, in2.map((p) => norm([p[0], 0, p[2] - 0.003])), 0.0011, { seg: 4 });
    // the pivot: a small rose
    { const y = 0.172, a = sd * (aE(y) - 6.5 * D), p = H(a, y, VO), n = nrmAt(VO, a, y); fanPlate(m, AU, add(p, mul(n, 0.0008)), n, [0, 1, 0], 0.0105, { flutes: 6, scallop: 0.1, boss: 0.0062, rim: 0.0024, seg: 18 }); }
  }
  // the lancet's frame: a gilt moulding round the opening; above and below it the seam of the two halves under a finer wire
  { const pts = [], ys = []; for (let i = 0; i <= 22; i++) ys.push(mix(YL0, YL1, i / 22));
    const side = (sd, y) => H(sd * (a0(y) + 0.0036 / (HS(y)[0] + VO)), y, VO);
    for (const y of ys) pts.push(side(1, y)); pts.push(H(0, YL1 + 0.0065, VO)); for (const y of ys.slice().reverse()) pts.push(side(-1, y)); pts.push(H(0, YL0 - 0.0058, VO));
    bead(m, AU, pts, pts.map((p) => norm([p[0] * 3, 0, 1])), 0.0022, { loop: true, seg: 5 });
    for (const [y0, y1] of [[YL1 + 0.0085, YC - 0.019], [YV0 - 0.018, YL0 - 0.0078]]) { const q = [0, 0.5, 1].map((t) => H(0, mix(y0, y1, t), VO)); bead(m, AU, q, q.map(() => [0, 0, 1]), 0.0015, { seg: 5 }); } }
  // ── the rim: a rolled edge of gilt, a hair-line above it
  { const P48 = angles(48), pts = P48.map((ph) => H(ph, 0.004, 0.0028)); bead(m, AU, pts, pts.map((p) => norm([p[0], -0.35 * Math.hypot(p[0], p[2]), p[2] - 0.003])), 0.0046, { loop: true, seg: 6 });
    hoop(m, P48.map((ph) => H(ph, 0.031, 0.0026)), 0.0013, { seg: 4, zc: 0.003 }); }
  // ── the crown plate: lapped over the walls and fluted like a shell toward its point
  { const PHd = angles(64), NF = 16, fl = (ph, y) => 0.003 * smooth(YC + 0.026, YC + 0.058, y) * smooth(0.369, 0.332, y) * (1 - Math.abs(Math.sin(NF * ph / 2)) ** 0.8);
    const ring = (y, off) => PHd.map((ph) => H(ph, y, off + fl(ph, y)));
    m.loft(EN, [ring(YC - 0.016, VO + 0.0006), ring(YC - 0.0155, 0.0079), ring(YC - 0.004, 0.0079), ring(YC + 0.012, 0.0062), ring(YC + 0.03, 0.003), ...[0.27, 0.286, 0.302, 0.318, 0.334, 0.347, 0.358, 0.3655, 0.3705].map((y) => ring(y, 0.0015)), PHd.map(() => [0, HELM_TOP, 0.003])], { uv: BOX, capStart: true, crease: 26 });
    // its finial: a small turned knop
    m.add(new Mesh().lathe(AU, [[0, -0.005], [0.0108, -0.005], [0.0096, 0.0008], [0.0056, 0.0036], [0.0048, 0.0074], [0.0074, 0.011], [0.0082, 0.0148], [0.0062, 0.0192], [0.0026, 0.0226], [0, 0.0262]], { seg: 12, uv: BOX, crease: 34 }), T(0, HELM_TOP - 0.001, 0.003)); }
  // ── the crown: a band with pearls of white enamel; six belfries leaning outward; six bells between them
  { const P48 = angles(48), band = [[0.2045, VO + 0.0005], [0.2054, 0.0104], [0.2094, 0.0104], [0.2114, 0.0086], [0.2366, 0.0086], [0.2386, 0.0104], [0.2426, 0.0104], [0.2435, 0.0062]];
    m.loft(AU, band.map(([y, off]) => P48.map((ph) => H(ph, y, off))), { uv: BOX, capStart: true, capEnd: true, crease: 30 });
    for (let k = 0; k < 24; k++) { const ph = (k + 0.5) / 24 * TAU, p = H(ph, 0.224, 0.0086), n = nrmAt(0.0086, ph, 0.224); rivet(m, EN, p, n, 0.0034, { seg: 6, h: 0.0036 }); }
    const tower = belfry(), bell = crownBell(), LEAN = 9 * D;
    for (let k = 0; k < 12; k++) {
      const ph = k / 12 * TAU, p = H(ph, 0.2432, 0.0048), n = norm([p[0], 0, p[2] - 0.003]), t = cross([0, 1, 0], n);
      const up = norm(add([0, Math.cos(LEAN), 0], mul(n, Math.sin(LEAN)))), out = cross(t, up);
      m.add(k % 2 ? bell : tower, X(basis(t, up, out, p), S(1.3)));
    } }
  return m;
}

/* ───────────────────────────── breast, collar, the badge on its chain ───────────────────────────── */

const AV = lin1([[1.46, 0.262, 0.18], [1.5, 0.258, 0.176], [1.525, 0.242, 0.166], [1.55, 0.208, 0.153], [1.575, 0.165, 0.138], [1.6, 0.126, 0.124], [1.63, 0.106, 0.114], [1.7, 0.098, 0.108]]);
const avPt = (ph, y, off = 0) => { const [a, b] = AV(y), q = secPt(ph, a + off, b + off, 2.2); return [q[0], y, q[1] + 0.002]; };
const frontness = (ph) => Math.max(0, Math.cos(ph)) ** 1.2, pointed = (ph) => Math.max(0, 1 - Math.abs(wrapPh(ph)) / (24 * D)) ** 1.5;
/** The collar's surface: over the shoulders and the back it spreads like a mantle; at the front it comes down onto the breast. */
const colPt = (ph, y, off = 0) => { const w = smooth(1.6, 1.52, y) * frontness(ph); return w > 0 ? lerp(avPt(ph, y, off), K.torsoPt(ph, y, off - 0.004), w) : avPt(ph, y, off); };
/** Lower edge of the collar: deep behind and over the shoulders (the mantle hangs from it), short on the breast, where it comes to a point. */
const colEdge = (ph) => 1.497 - 0.014 * Math.max(0, -Math.cos(ph)) ** 2 + 0.039 * frontness(ph) - 0.014 * pointed(ph);

/** The breast and back, the plackart rising to a cusp, a second lame under it; sprays of flutes; gilt on every edge. Kit torso frame. */
function cuirassK(m) {
  const PH = angles(56), tp = K.torsoPt, radial = (p) => norm([p[0], 0, p[2] - 0.01]);
  m.loft(EN, [1.07, 1.125, 1.2, 1.25, 1.3, 1.345, 1.39, 1.43, 1.47, 1.5, 1.525, 1.55, 1.575, 1.605].map((y) => PH.map((ph) => tp(ph, y))), { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  const cusp = (ph) => { const a = Math.abs(wrapPh(ph)); return 0.104 * Math.max(0, 1 - a / (54 * D)) ** 1.55 + 0.05 * Math.max(0, 1 - (PI - a) / (44 * D)) ** 1.5; };
  const yPk = (ph) => 1.222 + cusp(ph), yPk2 = (ph) => 1.162 + cusp(ph) * 0.74;
  const pk = (s, off) => PH.map((ph) => tp(ph, mix(1.088, yPk(ph), s), off));
  m.loft(EN, [pk(0, 0.0005), pk(0.02, 0.008), pk(0.35, 0.008), pk(0.7, 0.008), pk(0.9, 0.008), pk(1, 0.008), pk(1, -0.004)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  const pk2 = (s, off) => PH.map((ph) => tp(ph, mix(1.088, yPk2(ph), s), off));
  m.loft(EN, [pk2(0, 0.0085), pk2(0.02, 0.0142), pk2(0.6, 0.0142), pk2(0.9, 0.0142), pk2(1, 0.0142), pk2(1, 0.005)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  // each cusped edge under a gilt wire, and a hair-line a finger below it
  const wireOn = (yOf, off, r) => { const pts = PH.map((ph) => tp(ph, yOf(ph), off)); bead(m, AU, pts, pts.map(radial), r, { loop: true, seg: r > 0.002 ? 5 : 3 }); };
  wireOn(yPk, 0.0088, 0.0031); wireOn((ph) => yPk(ph) - 0.0135, 0.0082, 0.0012);
  wireOn(yPk2, 0.015, 0.0027); wireOn((ph) => yPk2(ph) - 0.0125, 0.0144, 0.0011);
  // sprays of flutes: on the breast from above the cusp out to the arms, on the belly from under the cusp down to the waist
  const bar = (off, path, hw, h) => { const gg = (ph, y) => tp(ph, y, off); surfBar(m, EN, (s, w) => { const [ph0, y] = path(s), r = Math.hypot(...gg(ph0, y).filter((_, i) => i !== 1)), ph = ph0 + w / r, p = gg(ph, y); return { p, n: surfNormal(gg, ph, y, 2e-3, [p[0], 0, p[2] + 0.02]) }; }, 9, hw, h, { sink: 0.002 }); };
  const ends = [[25, 1.468], [37, 1.474], [49, 1.466], [60, 1.447], [69, 1.415]];
  for (const sx of [-1, 1]) {
    ends.forEach(([phE, yE], k) => { const ph0 = (5.5 + 8.2 * k) * D, y0 = yPk(ph0) + 0.013; bar(0.0004, (s) => [sx * mix(ph0, phE * D, s ** 1.25), mix(y0, yE, s)], (s) => 0.003 * (0.4 + 0.6 * Math.sin(PI * s)), 0.0034); });
    [[7, 1.098], [20, 1.1], [35, 1.106]].forEach(([phE, yE], k) => { const ph0 = (3.5 + 6 * k) * D, y0 = yPk2(ph0) - 0.022; bar(0.0142, (s) => [sx * mix(ph0, phE * D, s ** 0.9), mix(y0, yE, s)], (s) => 0.0026 * (0.45 + 0.55 * Math.sin(PI * s)), 0.003); });
  }
  bar(0.0142, (s) => [0, mix(yPk2(0) - 0.02, 1.1, s)], (s) => 0.0026 * (0.5 + 0.5 * Math.sin(PI * s)), 0.0034);        // the belly's medial ridge
  // mail in the armholes
  for (const sx of [-1, 1]) shell(m, MAIL, 8, 5, (u, v) => { const e = Math.sin(PI * u) ** 0.6; return tp(sx * mix(56, 128, u) * D, mix(1.34 + 0.05 * (1 - e), 1.5, v), 0.0045); }, 0.006, { flip: sx < 0, crease: 30 });
}
/** The deep collar of plate: a standing collar inside the helm's mouth and four lames spreading over the shoulders. Kit torso frame. */
function collar(m) {
  const PH = angles(48);
  m.loft(EN, [[1.596, -0.001], [1.625, -0.003], [1.65, -0.003], [1.65, -0.009], [1.6, -0.008]].map(([y, off]) => PH.map((ph) => avPt(ph, y, off))), { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  const lip = (at, r) => hoop(m, PH.map((ph) => at(ph)), r, { lean: -0.5, zc: 0.002, seg: r > 0.003 ? 6 : 5 });
  lip(lame(m, EN, avPt, PH, 1.626, 1.592, 0.0052, { t: 0.0052 }), 0.002);
  lip(lame(m, EN, colPt, PH, 1.604, 1.566, 0.007, { t: 0.0056, dip: (ph) => 0.006 * frontness(ph) }), 0.002);
  lip(lame(m, EN, colPt, PH, 1.58, 1.535, 0.0082, { t: 0.0058, rise: (ph) => 0.004 * frontness(ph), dip: (ph) => 0.018 * frontness(ph) - 0.012 * pointed(ph) }), 0.0022);
  const lB = lame(m, EN, colPt, PH, 1.549, 1.497, 0.0092, { t: 0.006, rise: (ph) => 0.016 * frontness(ph), dip: (ph) => colEdge(ph) - 1.497 });
  lip(lB, 0.0034);
  hoop(m, PH.map((ph) => lB(ph, 0.0125)), 0.0012, { lean: 0.3, zc: 0.002 });
}
/** The city's badge, a bell in a ring, hanging at (0, cy) on the breast; h: its size. Kit torso frame. */
function badge(m, cy, h) {
  const c = new Mesh(), sink = 0.002;
  const ringOn = (cx, cyy, R, t, hh, seg) => { const fr = []; for (let i = 0; i < seg; i++) { const a = i / seg * TAU; fr.push({ p: [cx + R * Math.cos(a), cyy + R * Math.sin(a), 0], n: [Math.cos(a), Math.sin(a), 0], b: [0, 0, 1] }); } c.sweep(AU, [[t, -sink], [t, hh * 0.45], [t * 0.55, hh], [-t * 0.55, hh], [-t, hh * 0.45], [-t, -sink]], fr, { closed: true, loop: true, uv: BOX, crease: 34 }); };
  ringOn(0, cy, 0.3 * h, 0.03 * h, 0.0042, 36);
  const Hb = 0.33 * h, Rb = 0.15 * h, by = cy - 0.19 * h;
  const prof = [[0.9, 0], [0.99, 0.02], [1, 0.05], [0.95, 0.082], [0.99, 0.096], [0.94, 0.112], [0.915, 0.13], [0.83, 0.19], [0.71, 0.3], [0.61, 0.44], [0.545, 0.59], [0.5, 0.71], [0.545, 0.732], [0.49, 0.755], [0.485, 0.79], [0.445, 0.85], [0.365, 0.905], [0.25, 0.94], [0.12, 0.955], [0, 0.958]].map(([r, y]) => [r * Rb, y * Hb]);
  const half = (profile) => { const b = new Mesh().lathe(AU, [[0, profile[0][1]], ...profile], { seg: 12, a0: 0, a1: PI, uv: BOX, crease: 30 }); b.deform((p) => [p[0], p[1], p[2] * 0.34]); const ol = [...profile.map((q) => [q[0], q[1]]), ...profile.slice(0, -1).reverse().map((q) => [-q[0], q[1]])]; b.extrude(AU, ol, [], -0.0005, 0, { front: false, side: false }); c.add(b, T(0, by, -sink)); };
  half(prof); half([[0.2, -0.2], [0.26, -0.15], [0.2, -0.08], [0.09, -0.04], [0.085, 0.01]].map(([r, y]) => [r * Rb, y * Hb]));
  ringOn(0, cy + 0.3 * h + 0.03 * h, 0.034 * h, 0.012 * h, 0.0034, 14);                       // the loop it hangs by, above the ring
  c.subdivide(0.011);
  c.deform((p) => [p[0], p[1], p[2] + breastZ(p[0], p[1]) + 0.0008]);
  m.add(c);
}
/** The collar of links across the breast, from under the plate collar at each side down to a point; the badge hangs there. Kit torso frame. */
function chain(m) {
  const gg = (ph, y) => K.torsoPt(ph, y, 0.0012), N = 21, A0 = 41 * D, YT = 1.527, YB = 1.412;
  const at = (s) => { const k = 2 * s - 1; return [k * A0, YB + (YT - YB) * Math.abs(k) ** 1.25]; };
  for (let i = 0; i <= N; i++) {
    const s = i / N, [ph, y] = at(s), [ph1, y1] = at(Math.min(1, s + 0.01)), [ph0, y0] = at(Math.max(0, s - 0.01)), p = gg(ph, y), n = surfNormal(gg, ph, y, 2e-3, [p[0], 0, p[2] + 0.02]), tg = norm(sub(gg(ph1, y1), gg(ph0, y0)));
    if (i % 2 === 0) fanPlate(m, AU, p, n, tg, 0.0082, { egg: 0.22, boss: 0.0046, rim: 0.0022, seg: 4 });
    else rivet(m, AU, add(p, mul(n, 0.0006)), n, 0.0041, { seg: 6, h: 0.0044 });
  }
  badge(m, YB - 0.0105 - 0.36 * 0.086, 0.086);
}

/* ───────────────────────────── shoulders, hips ───────────────────────────── */

/**
 * Shoulder defence for the +X side (after the kit's pauldron): four lapped plates along the line neck → shoulder point →
 * upper arm, each a ridged saddle with hanging wings, each lip a gilt wire; the great plate fluted, with a hair-line above its lip.
 */
function pauldronK(Sh, El) {
  const m = new Mesh(), dU = norm(sub(El, Sh));
  const C0 = [0.104, 1.546, -0.005], Cc = [Sh[0] + 0.057, Sh[1] + 0.033, -0.005], C2 = add(Sh, mul(dU, 0.222));
  const bez = (t) => [0, 1, 2].map((k) => (1 - t) ** 2 * C0[k] + 2 * t * (1 - t) * Cc[k] + t * t * C2[k]);
  const tan = (t) => norm([0, 1, 2].map((k) => 2 * (1 - t) * (Cc[k] - C0[k]) + 2 * t * (C2[k] - Cc[k])));
  const rn = lin1([[0, 0.052], [0.45, 0.079], [1, 0.068]]), rb = lin1([[0, 0.104], [0.42, 0.12], [0.7, 0.094], [1, 0.08]]);
  const frameAt = (t) => { const T_ = tan(t); let Bf = [0, 0, 1]; Bf = norm(sub(Bf, mul(T_, dot(Bf, T_)))); return { Bf, Nn: cross(Bf, T_) }; };
  // the wings (beyond ±90°) hang parallel to one fixed direction per plate (tw), so they cannot fold over on the inside of the shoulder bend
  const surf = (t, ph, off, tw) => {
    const c = bez(t), { Bf, Nn } = frameAt(t), a = Math.abs(ph), h = PI / 2, RN = rn(t)[0] + off, RB = rb(t)[0] + off;
    const ridge = 1 + 0.2 * Math.max(0, 1 - a / (18 * D)), bb = RB * Math.sin(Math.min(a, h)) * Math.sign(ph);
    if (a <= h) { const nn = RN * Math.cos(ph) * ridge; return [c[0] + Nn[0] * nn + Bf[0] * bb, c[1] + Nn[1] * nn + Bf[1] * bb, c[2] + Nn[2] * nn + Bf[2] * bb]; }
    const W = frameAt(clamp(t, tw[0], tw[1])).Nn, drop = (a - h) * RB * (1 - 0.5 * smooth(0.12, 0.5, t));
    return [c[0] + Bf[0] * bb - W[0] * drop, c[1] + Bf[1] * bb - W[1] * drop, c[2] + Bf[2] * bb - W[2] * drop];
  };
  const plates = [[0.0, 0.40, 126, 0.05, 0.0062, [0, 0.2]], [0.33, 0.6, 112, 0.07, 0.013, [0.64, 1]], [0.53, 0.79, 104, 0.05, 0.008, [0.64, 1]], [0.72, 0.97, 98, 0.04, 0.0062, [0.72, 1]]];
  const warp = (v) => (v < 0.75 ? v * 1.2 : 0.9 + (v - 0.75) * 0.4);                         // a ring of vertices close above each lip
  plates.forEach(([t0, t1, PhiDeg, lobe, flare, tw], k) => {
    const Phi = PhiDeg * D, nu = 18, nv = 4;
    const fw = (u, w) => { const ph = (u * 2 - 1) * Phi, te = t1 + lobe * Math.max(0, Math.cos(ph * 0.85)) ** 2.2 - 0.02; return surf(mix(t0, te, w), ph, 0.0005 + flare * w ** 1.5, tw); };
    const nrm = (u, w) => { const e = 0.02; return norm(cross(sub(fw(u + e, w), fw(u - e, w)), sub(fw(u, w + e), fw(u, w - e)))); };
    const sh = shell(m, EN, nu, nv, (u, v) => fw(u, warp(v)), 0.005, { crease: 24, ne: 0.06 });
    const edge = [], en = []; for (let i = 0; i <= nu; i++) { const P = sh.P[nv * sh.w + i], Q = sh.Q[nv * sh.w + i]; edge.push(P); en.push(sub(P, Q)); }
    bead(m, AU, edge, en, k === 1 ? 0.0032 : 0.0023, { seg: 5 });
    if (k === 1) {
      const line = [], ln = []; for (let i = 1; i < 2 * nu; i++) { const u = i / (2 * nu); line.push(fw(u, 0.84)); ln.push(nrm(u, 0.84)); }
      bead(m, AU, line, ln, 0.0011, { seg: 4 });
      for (const uc of [0.32, 0.41, 0.5, 0.59, 0.68]) surfBar(m, EN, (s, wl) => { const w = mix(0.1, 0.74, s), u = uc + (uc - 0.5) * 0.4 * s + wl / 0.4; return { p: fw(u, w), n: nrm(u, w) }; }, 8, (s) => 0.0028 * (0.4 + 0.6 * Math.sin(PI * s)), 0.003, { sink: 0.002 });
    }
  });
  return m;
}

/** The fauld: four lames, each lip a hair-line of gilt; over it a belt of gilt plaques with a round clasp. Kit frame. */
function fauldK(m) {
  const PH = angles(48), hp = K.hipPt;
  for (let k = 0; k < 4; k++) {
    const yT = 1.108 - k * 0.0335, yB = yT - 0.041;
    const arch = (ph) => (k === 3 ? 0.026 * Math.max(0, 1 - Math.abs(wrapPh(ph)) / (40 * D)) ** 2 : 0);
    const r = (y, off, ar = 1) => PH.map((ph) => hp(ph, y + arch(ph) * ar, off));
    m.loft(EN, [r(yT, 0.0008, 0), r(yB + 0.006, 0.0072), r(yB, 0.0072), r(yB, 0.001)], { uv: BOX, capStart: true, capEnd: true, crease: 24 });
    hoop(m, r(yB + 0.0022, 0.0074), 0.0016, { lean: -0.3, seg: 4 });
  }
  const by = 1.022;
  m.loft(AU, [[by - 0.014, 0.0072], [by - 0.014, 0.0105], [by + 0.014, 0.0105], [by + 0.014, 0.0072]].map(([y, off]) => PH.map((ph) => hp(ph, y, off))), { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  const NP = 26, gg = (a, y) => hp(a, y, 0.0105);
  for (let k = 0; k < NP; k++) {
    const ph = (k + 0.5) / NP * TAU; if (Math.abs(wrapPh(ph)) < 0.16) continue;
    const p = gg(ph, by), n = surfNormal(gg, ph, by, 2e-3, norm([p[0], 0, p[2]])), t = norm(cross([0, 1, 0], n));
    const sq = (h, w) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [p[0] + t[0] * a * h + n[0] * w, p[1] + b * h, p[2] + t[2] * a * h + n[2] * w]);
    m.loft(AU, [sq(0.0128, -0.002), sq(0.0128, 0.005), sq(0.0068, 0.005), sq(0.0046, 0.0092)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
    rivet(m, EN, add(p, mul(n, 0.0088)), n, 0.003, { seg: 6, h: 0.0032 });                 // a pearl of white enamel on each
  }
  const bp = gg(0, by);
  fanPlate(m, AU, bp, [0, 0, 1], [0, 1, 0], 0.03, { flutes: 12, scallop: 0.07, boss: 0.012, rim: 0.0046, seg: 36 });
  rivet(m, EN, add(bp, [0, 0, 0.0105]), [0, 0, 1], 0.0085, { seg: 10, h: 0.0075 });
}
/** Tassets over the thighs (set apart, so the panel hangs between them) and two lapped plates over each hip. Kit frame. */
function tassetsK(m) {
  for (const sx of [-1, 1]) {
    const ph0 = sx * 44 * D, W = 0.078, top = 0.996, Hh = 0.225;
    const wv = (v) => W * (v < 0.3 ? 1 : Math.cos(((v - 0.3) / 0.7) * PI / 2) ** 0.75);
    const g = (k, v) => K.hipPt(ph0 + k * wv(v) / 0.2, top - v * Hh, 0.012 + 0.03 * v + 0.008 * (1 - Math.abs(k)) * wv(v) / W);
    const sh = shell(m, EN, 8, 9, (u, v) => g(u * 2 - 1, v), 0.0062, { flip: true, crease: 24 });
    for (const col of [0, 8]) { const path = []; for (let j = 0; j <= 9; j++) path.push(sh.P[j * sh.w + (j === 9 ? 4 : col)]); bead(m, AU, path, path.map((p) => norm([p[0], 0, p[2]])), 0.0026, { seg: 5 }); }
    const nrm = (k, v) => { const e = 0.02, n = norm(cross(sub(g(k + e, v), g(k - e, v)), sub(g(k, v + e), g(k, v - e)))), p = g(k, v); return dot(n, [p[0], 0, p[2]]) < 0 ? mul(n, -1) : n; };
    for (const kf of [-0.52, 0, 0.52]) surfBar(m, EN, (s, w) => { const v = mix(0.08, kf ? 0.72 : 0.9, s), k = kf * (1 - 0.35 * s) + w / wv(v); return { p: g(k, v), n: nrm(k, v) }; }, 8, (s) => 0.0032 * (1 - 0.45 * s), 0.0032, { sink: 0.002 });
    { const top2 = [], tn = []; for (let i = 0; i <= 8; i++) { const k = (i / 8 * 2 - 1) * 0.985; top2.push(g(k, 0.012)); tn.push(nrm(k, 0.012)); } bead(m, AU, top2, tn, 0.0018, { seg: 4 }); }
    // over the point of the hip
    for (const [yT, yB, off] of [[1.0, 0.93, 0.012], [0.945, 0.865, 0.02]]) {
      const f = (u, v) => { const e = Math.sin(PI * u) ** 0.5; return K.hipPt(sx * mix(69, 125, u) * D, mix(yT, mix(yT, yB, 0.35 + 0.65 * e), v), off + 0.012 * v); };
      const hp = shell(m, EN, 8, 3, f, 0.0056, { crease: 24, flip: sx > 0 });
      const e = []; for (let i = 0; i <= 8; i++) e.push(hp.P[3 * hp.w + i]); bead(m, AU, e, e.map((p) => norm([p[0], 0, p[2]])), 0.0022, { seg: 5 });
    }
  }
}

/* ───────────────────────────── the sword and the bell ───────────────────────────── */

const taper = (keys) => { const f = lin1(keys); return (s) => f(s)[0]; };
/** Quillons: a bar along X lofted through stations [x, ry, rz, dy, dz], eight-sided. */
function barX(m, mat, st, y0) {
  const n = 8, rings = st.map(([x, ry, rz, dy = 0, dz = 0]) => Array.from({ length: n }, (_, k) => { const a = (k + 0.5) / n * TAU; return [x, y0 + dy + Math.cos(a) * ry, dz + Math.sin(a) * rz]; }));
  m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 24 });
}
const mirrorSt = (half) => [...half.map((q) => [-q[0], ...q.slice(1)]), ...half.slice(0, -1).reverse()];   // half: tip → centre (x ≥ 0 descending)
/** A bell's wall as a lathe profile (hollow, mouth down, crown at y = 0), radius R at the lip and height Hh: from the axis inside, down the inner wall, round the lip (BELL_IN), up the outside (BELL_OUT). */
const BELL_IN = [[0, -0.36], [0.4, -0.4], [0.52, -0.55], [0.6, -0.7], [0.72, -0.82], [0.84, -0.92], [0.93, -0.985]];
const BELL_OUT = [[1, -1], [1.03, -0.985], [1.0, -0.955], [0.94, -0.9], [0.83, -0.8], [0.7, -0.62], [0.63, -0.44], [0.595, -0.27], [0.61, -0.25], [0.64, -0.238], [0.64, -0.2], [0.6, -0.185], [0.56, -0.12], [0.44, -0.045], [0.3, -0.012], [0.3, 0.02], [0, 0.02]];
const bellProf = (R, Hh) => [...BELL_IN, ...BELL_OUT].map(([r, y]) => [r * R, y * Hh]);

/**
 * The king's sword in the weapon frame, kit size: long and slender, of pale steel — a fuller for its first two fifths, laid
 * with gilt, then a ridged point; a straight gilt cross with a small bell at each end; a grip of white hide for two
 * hands; a pommel like a bell, its clapper showing. The origin is where the right hand closes.
 */
function warSword() {
  const m = new Mesh(), gy = 0.076, by = gy + 0.018, L = 1.3, lo = 0.24, G2 = 0.17;
  const w = taper([[0, 0.0288], [0.04, 0.0288], [0.3, 0.0264], [0.6, 0.0234], [0.82, 0.019], [0.93, 0.013], [0.975, 0.0068], [1, 0.0008]]);
  const th = taper([[0, 0.0068], [0.3, 0.0056], [0.7, 0.0042], [0.93, 0.003], [1, 0.0009]]);
  const fl = (s) => smooth(0, 0.03, s) * smooth(0.44, 0.34, s), dia = (s) => smooth(0.33, 0.5, s);          // where the fuller runs; where the blade becomes a ridged point
  const sec = (s) => { const wp = w(s), t = th(s), d = dia(s), k = Math.min(1, wp / 0.02);
    return { wp, t, bw: wp * mix(0.76, 0.16, d), ew: 0.0026 * k, te: Math.min(t * 0.5, 0.0022) * k, fw: wp * mix(0.36, 0.13, d), fd: t * 0.52 * fl(s) }; };
  const ring = (q, y) => { const { wp, t, bw, ew, te, fw, fd } = q, f = Math.min(fw, bw * 0.92), b = t - fd, sm = t - fd * 0.78, we = wp - ew;
    return [[wp, y, 0], [we, y, te], [bw, y, t], [f, y, t], [f * 0.5, y, sm], [0, y, b], [-f * 0.5, y, sm], [-f, y, t], [-bw, y, t], [-we, y, te],
      [-wp, y, 0], [-we, y, -te], [-bw, y, -t], [-f, y, -t], [-f * 0.5, y, -sm], [0, y, -b], [f * 0.5, y, -sm], [f, y, -t], [bw, y, -t], [we, y, -te]]; };
  const ss = [0, 0.015, 0.03, 0.06, 0.1, 0.15, 0.2, 0.26, 0.32, 0.36, 0.4, 0.44, 0.48, 0.52, 0.58, 0.64, 0.7, 0.76, 0.82, 0.87, 0.905, 0.93, 0.95, 0.965, 0.978, 0.989, 1];
  m.loft(BL, ss.map((s) => ring(sec(s), by + s * L)), { uv: BOX, capStart: true, capEnd: true, crease: 14 });
  // the fuller gilt: a skin lying a hair above it on each flat
  for (const sd of [1, -1]) m.loft(AU, ss.filter((s) => fl(s) > 0.25).map((s) => { const q = sec(s), f = Math.min(q.fw, q.bw * 0.92) * 0.97, y = by + s * L, top = (x, z) => [x, y, sd * (z + 0.0003)], t = q.t, fd = q.fd;
    return [top(f, t - fd * 0.03), top(f * 0.5, t - fd * 0.78), top(0, t - fd), top(-f * 0.5, t - fd * 0.78), top(-f, t - fd * 0.03)]; }), { uv: BOX, closed: false, flip: sd > 0, crease: 20 });
  // the cross: straight, eight-sided, drawn out thin; at each end a small bell, its mouth outward
  const Q = 0.128, cy = gy + 0.0085;
  barX(m, AU, mirrorSt([[Q, 0.0048, 0.0045], [Q - 0.014, 0.0062, 0.0056], [0.086, 0.0072, 0.0064], [0.046, 0.0086, 0.0075], [0.021, 0.0102, 0.0088], [0, 0.0114, 0.0096]]), cy);
  { const fin = new Mesh().lathe(AU, [[0.0044, -0.003], [0.0046, 0.002], [0.006, 0.0052], [0.0083, 0.0112], [0.0103, 0.0158], [0.011, 0.0176], [0.0098, 0.0188], [0.0058, 0.018], [0.003, 0.0202], [0, 0.021]], { seg: 10, uv: BOX, crease: 34 });
    m.add(fin, X(T(Q - 0.002, cy, 0), RZ(-PI / 2))); m.add(fin, X(T(-Q + 0.002, cy, 0), RZ(PI / 2))); }
  // the block the blade stands in, a tongue of it running up each flat, a pearl of enamel at its heart
  m.box(AU, [-0.0185, gy - 0.004, -0.0128], [0.0185, gy + 0.021, 0.0128], { ch: 0.0042 });
  for (const sd of [-1, 1]) {
    m.extrude(AU, [[-0.0095, 0], [0.0095, 0], [0.0095, 0.03], [0, 0.052], [-0.0095, 0.03]].map((q) => [q[0], q[1] + gy + 0.017]), [], sd > 0 ? 0.0066 : -0.0094, sd > 0 ? 0.0094 : -0.0066, { crease: 20 });
    rivet(m, EN, [0, cy, sd * 0.0128], [0, 0, sd], 0.0062, { seg: 8, h: 0.0052 });
  }
  // the grip: white hide over cord, a waist under each palm, gilt wire rings at its ends and between the hands
  { const y0 = -lo, y1 = gy - 0.003, tOf = (y) => (y - y0) / (y1 - y0), n = 72, p = [[0, y0]];
    for (let i = 0; i <= n; i++) { const t = i / n, r = 0.0158 * (0.94 + 0.09 * Math.sin(PI * t)) * (1 - 0.07 * Math.exp(-(((t - tOf(0)) / 0.13) ** 2)) - 0.07 * Math.exp(-(((t - tOf(-G2)) / 0.13) ** 2))) + (i % 2 ? 0.0009 : 0); p.push([r, mix(y0, y1, t)]); }
    p.push([0, y1]);
    m.add(new Mesh().lathe(HIDE, p, { seg: 12, uv: BOX, crease: 50 }).deform((q) => [q[0], q[1], q[2] * 0.88]));
    const ringAt = (y, r) => m.add(new Mesh().lathe(AU, [[r - 0.003, -0.0062], [r + 0.0012, -0.005], [r + 0.0028, 0], [r + 0.0012, 0.005], [r - 0.003, 0.0062]], { seg: 14, uv: BOX, crease: 30 }).deform((q) => [q[0], q[1], q[2] * 0.9]), T(0, y, 0));
    ringAt(gy - 0.0085, 0.0172); ringAt(-G2 / 2 - 0.004, 0.0166); ringAt(-lo + 0.006, 0.0168); }
  // the pommel: a bell hung mouth-down from the end of the grip, hollow, its clapper showing
  const PR = 0.0292, PH_ = 0.074;
  m.add(new Mesh().lathe(AU, bellProf(PR, PH_), { seg: 18, uv: BOX, crease: 30 }), T(0, -lo, 0));
  m.lathe(BL, [[0, -1.1], [0.2, -1.09], [0.27, -1.02], [0.2, -0.95], [0.085, -0.8], [0.07, -0.36], [0, -0.36]].map(([r, y]) => [r * PR, y * PH_ - lo]), { seg: 8, uv: BOX, crease: 40 });
  return { mesh: m, info: { length: +(by + L).toFixed(4), guard: gy, pommel: +(lo + 1.1 * PH_).toFixed(4), grip2: G2 } };
}

/**
 * The hand-bell, in the LEFT hand's frame at kit size: a turned handle lying along X through the fist (`grip`, the centre
 * of the closed hand), a knop above the thumb, the bell below the little finger. Returns {mesh, mouth, axis, radius, length}.
 */
function handBell(grip) {
  const b = new Mesh(), R = 0.058, Hh = 0.112, yC = -0.074;                                   // built upright: handle up the Y axis, the fist's centre at the origin, the bell's crown at yC
  // the handle: enamel swelling between gilt ferrules, a knop like a small crown at its head
  { const p = [[0, -0.07]]; for (let i = 0; i <= 16; i++) { const t = i / 16; p.push([0.0128 + 0.0026 * Math.sin(PI * t) ** 1.4, mix(-0.066, 0.07, t)]); } p.push([0, 0.074]);
    b.lathe(EN, p, { seg: 12, uv: BOX, crease: 50 }); }
  const ferrule = (y, r) => b.add(new Mesh().lathe(AU, [[r - 0.003, -0.0058], [r + 0.001, -0.0048], [r + 0.0024, 0], [r + 0.001, 0.0048], [r - 0.003, 0.0058]], { seg: 14, uv: BOX, crease: 30 }), T(0, y, 0));
  ferrule(0.0705, 0.0138); ferrule(-0.066, 0.0142);
  b.lathe(AU, [[0, 0.073], [0.0086, 0.0738], [0.0068, 0.0792], [0.0064, 0.0832], [0.0104, 0.0884], [0.0124, 0.0946], [0.0112, 0.1006], [0.0078, 0.1052], [0.0046, 0.1082], [0.0052, 0.1112], [0.0028, 0.1146], [0, 0.116]], { seg: 12, uv: BOX, crease: 34 });
  // the neck between handle and bell, then the bell itself with its mouldings
  b.lathe(AU, [[0, yC - 0.004], [0.0166, yC - 0.004], [0.0185, yC + 0.0006], [0.0136, yC + 0.0042], [0.0118, yC + 0.0088], [0, yC + 0.0088]], { seg: 14, uv: BOX, crease: 34 });
  b.add(new Mesh().lathe(AU, bellProf(R, Hh), { seg: 28, uv: BOX, crease: 30 }), T(0, yC, 0));
  for (const [t, r] of [[0.62, 0.0015], [0.67, 0.0011], [0.9, 0.0013]]) {                                  // wires round its waist and above the sound-bow
    const P = BELL_OUT.map(([r, y]) => [r * R, y * Hh]), yy = -t * Hh; let rr = P[P.length - 1][0];
    for (let i = 1; i < P.length; i++) if ((P[i - 1][1] - yy) * (P[i][1] - yy) <= 0 && P[i][1] !== P[i - 1][1]) { rr = mix(P[i - 1][0], P[i][0], (yy - P[i - 1][1]) / (P[i][1] - P[i - 1][1])); break; }
    torus(b, AU, [0, yC + yy, 0], [1, 0, 0], [0, 0, 1], rr + r * 0.5, wire(r), 28, { crease: 50 });
  }
  // the clapper: a rod and a ball of pale steel, hanging just short of the lip
  b.lathe(BL, [[0, -1.02], [0.1, -1.012], [0.168, -0.965], [0.176, -0.925], [0.13, -0.88], [0.055, -0.84], [0.045, -0.36], [0, -0.36]].map(([r, y]) => [r * R, yC + y * Hh]), { seg: 10, uv: BOX, crease: 40 });
  // into the hand: the handle along X, the bell toward −X
  const M = X(T(...grip), RZ(-PI / 2));
  return { mesh: new Mesh().add(b, M), mouth: add(grip, [yC - Hh, 0, 0]), axis: [-1, 0, 0], radius: R * 1.03, length: -(yC - Hh) };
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
 * Build the king. Returns { parts: {name: Mesh (kit size, pivot at the origin)}, rig (kit size), J, clothMats, scale }.
 */
export function foeRig() {
  const parts = {}, put = (name, mesh, pivot) => { parts[name] = pivot ? mesh.transform(T(-pivot[0], -pivot[1], -pivot[2])) : mesh; };
  const up = T(0, DY, 0);

  // ── pelvis: fauld and belt, tassets, hip plates, mail under them
  const pel = new Mesh();
  fauldK(pel); tassetsK(pel);
  { // mail: the waist that shows when the body bends, and a short skirt closing the harness from below
    const PH = angles(30), rowsN = 9, rings = [], y0 = 1.215, dy = 0.0152;
    const body = (ph, y, off) => (y >= 1.09 ? (() => { const [a, b, zc] = K.TORSO(y), q = secPt(ph, a + off, b + off, 2.3); return [q[0], y, q[1] + zc]; })() : K.hipPt(ph, y, off));
    rings.push(PH.map((ph) => body(ph, y0, -0.03)));
    for (let r = 0; r < 9; r++) { const y = y0 - r * dy; rings.push(PH.map((ph) => body(ph, y, -0.0125)), PH.map((ph) => body(ph, y - dy * 0.94, -0.0092))); }
    rings.push(PH.map((ph) => body(ph, y0 - 9 * dy, -0.03)));
    pel.loft(MAIL, rings, { uv: BOX, capStart: true, capEnd: true, crease: 34 });
    const sk = [], yS = 0.992, dS = 0.0165;
    sk.push(PH.map((ph) => K.hipPt(ph, yS, -0.02)));
    for (let r = 0; r < rowsN; r++) { const y = yS - r * dS, k = r / rowsN; sk.push(PH.map((ph) => K.hipPt(ph, y, -0.004 - 0.012 * k)), PH.map((ph) => K.hipPt(ph, y - dS * 0.94, -0.0005 - 0.012 * k))); }
    sk.push(PH.map((ph) => K.hipPt(ph, yS - rowsN * dS, -0.0005 - 0.012)), PH.map((ph) => K.hipPt(ph, yS - rowsN * dS, -0.03)));
    pel.loft(MAIL, sk, { uv: BOX, capStart: true, capEnd: true, crease: 34 });
  }
  pel.transform(up);
  put('pelvis', pel, J.hips);

  // ── torso: breast and back, the collar of plate, the collar of links and the badge
  const tk = new Mesh();
  cuirassK(tk); collar(tk); chain(tk);
  tk.deform(chest);
  tk.transform(up);
  put('torso', tk, J.waist);

  // ── head
  const helm = new Mesh().add(kingHelm(), X(T(...J.neck), RX(HEAD_TILT), T(0, 0.004, 0), S(HELM)));
  put('head', helm, J.neck);

  // ── arms (built for +X at the kit's shoulder, then drawn out and carried to the broadened shoulder)
  const sh0 = KSH, wr0 = add(sh0, mul(sub(J.wrL, J.shL), 1 / ARM)), el0 = add(sh0, mul(sub(J.elL, J.shL), 1 / ARM));
  const armL = { upper: new Mesh(), elbow: new Mesh(), fore: new Mesh() };
  K.arm(EN, AU, 1, sh0, el0, wr0, armL);
  { const dU = norm(sub(el0, sh0)), dF = norm(sub(wr0, el0)), out = norm([1, -0.1, -0.25]);
    // three lames lapping down from under the pauldron, each lip a hair-line; a wire where the rerebrace ends
    const A = add(sh0, mul(dU, 0.02)), B = add(el0, mul(dU, -0.015)), secU = (t) => [mix(0.058, 0.048, t), mix(0.062, 0.051, t), 2.1];
    limbLames(armL.upper, EN, A, B, out, secU, [[0.08, 0.36, 0.0046], [0.3, 0.56, 0.0046], [0.5, 0.76, 0.0046]]);
    for (const t of [0.36, 0.56, 0.76]) { const q = secU(t); limbBead(armL.upper, AU, A, B, out, t - 0.006, [q[0] + 0.0048, q[1] + 0.0048, 2.1], 0.0015, 20, 3); }
    limbBead(armL.upper, AU, A, B, out, 0.975, [secU(0.975)[0] + 0.0006, secU(0.975)[1] + 0.0006, 2.1], 0.0022);
    // the vambrace: a lame at its head, a gilt line down its ridge, a wire at the wrist; the cuff's rolled lip gilt, a hair-line inside it
    const A2 = add(el0, mul(dF, 0.035)), B2 = add(wr0, mul(dF, -0.03)), secF = (t) => [mix(0.05, 0.039, t), mix(0.049, 0.036, t), 2.1, mix(0.007, 0.005, t), 0, 0.42];
    limbLames(armL.fore, EN, A2, B2, out, secF, [[0.02, 0.3, 0.0044]]);
    { const q = secF(0.3); limbBead(armL.fore, AU, A2, B2, out, 0.294, [q[0] + 0.0046, q[1] + 0.0046, 2.1, q[3], 0, 0.42], 0.0015, 20, 3); }
    { const fr = limbFrame(dF, out), L2 = len(sub(B2, A2)), pts = []; for (let i = 0; i <= 8; i++) { const t = mix(0.34, 0.8, i / 8), q = secF(t); pts.push(place(add(A2, mul(fr.Y, t * L2)), fr, 0, q[1] + q[3] * 0.96)); } bead(armL.fore, AU, pts, pts.map(() => fr.Z), 0.0015, { seg: 5 }); }
    const fr = limbFrame(dF, out), ring = (dy, a, b, r, seg) => { const cc = add(wr0, mul(dF, dy)), P = [], N = []; for (const ph of angles(20)) { const q = secPt(ph, a, b, 2.1), p = place(cc, fr, q[0], q[1]); P.push(p); N.push(norm(sub(p, cc))); } bead(armL.fore, AU, P, N, r, { loop: true, seg }); };
    ring(-0.1 + 0.112 * 0.08, 0.0635, 0.0605, 0.0034, 6); ring(-0.1 + 0.112 * 0.19, 0.0586, 0.0556, 0.0012, 4);
    // a gilt boss on the couter's wing
    const pe = norm(mul(add(norm(sub(sh0, el0)), norm(sub(wr0, el0))), -1)); let pn = norm(cross(sub(sh0, el0), sub(wr0, el0))); if (dot(pn, [1, 0, 0.7]) < 0) pn = mul(pn, -1);
    rivet(armL.elbow, AU, add(el0, add(mul(pe, -0.018), mul(pn, 0.046 + 0.0145))), pn, 0.0058, { h: 0.0058, seg: 8 });
  }
  const armM = X(T(...J.shL), S(ARM), T(-sh0[0], -sh0[1], -sh0[2]));
  for (const k of ['upper', 'elbow', 'fore']) armL[k].transform(armM);
  // pauldrons: a pair, alike
  const paulL = pauldronK(sh0, el0).transform(X(T(...J.shL), S(1.03), T(-sh0[0], -sh0[1], -sh0[2]))), paulR = new Mesh().add(paulL, S(-1, 1, 1));

  // ── legs
  const legInfo = {}, legL = { thigh: new Mesh(), knee: new Mesh(), shin: new Mesh(), foot: new Mesh() };
  K.leg(EN, AU, 0, { split: legL, info: legInfo });
  { const { Hp, Kn, An, front } = legInfo, A = lerp(Hp, Kn, 0.1), B = lerp(Hp, Kn, 0.93), secT = (t) => [mix(0.09, 0.071, t), mix(0.096, 0.075, t), 2.1, 0.0075, 0, 0.45];
    // the cuisse: two lames at its head, a ridge down its front, a wire above the knee
    limbLames(legL.thigh, EN, A, B, front, secT, [[0.03, 0.27, 0.006], [0.22, 0.48, 0.006]], { N: 22 });
    for (const t of [0.27, 0.48]) { const q = secT(t); limbBead(legL.thigh, AU, A, B, front, t - 0.006, [q[0] + 0.0062, q[1] + 0.0062, 2.1, q[3], 0, 0.45], 0.0016, 22, 3); }
    const dir = norm(sub(B, A)), Lr = len(sub(B, A)), pts = [], nn = [];
    for (let i = 0; i <= 8; i++) { const t = mix(0.5, 0.97, i / 8), q = secT(t); pts.push(add(add(A, mul(dir, t * Lr)), mul(front, q[1] + 0.0075 * 0.9))); nn.push(front); }
    bead(legL.thigh, EN, pts, nn, 0.0038, { seg: 5, flat: 1.2 });
    // the greave: a gilt line down the shin's ridge, a lame and a wire above the ankle
    const A3 = [Kn[0], Kn[1] - 0.06, Kn[2]], secS = (t) => (t < 0.75 ? [0.06, 0.066, 2.1, 0.0105, 0, 0.42] : [mix(0.052, 0.047, (t - 0.75) / 0.19), mix(0.058, 0.054, (t - 0.75) / 0.19), 2.1, 0.0095, 0, 0.42]);
    limbLames(legL.shin, EN, A3, An, front, secS, [[0.78, 0.93, 0.0052]], { N: 24, e: 0.03 });
    { const q = secS(0.93); limbBead(legL.shin, AU, A3, An, front, 0.922, [q[0] + 0.0054, q[1] + 0.0054, 2.1, q[3], 0, 0.42], 0.0018, 24, 4); }
    { const fr = limbFrame(sub(An, A3), front), L3 = len(sub(An, A3)), keys = lin1([[0, 0.072, 0.01, 0], [0.04, 0.0745, 0.01, 0], [0.08, 0.072, 0.01, 0], [0.34, 0.082, 0.011, -0.01], [0.75, 0.058, 0.01, 0]]), rp = [];
      for (let i = 0; i <= 10; i++) { const t = mix(0.1, 0.74, i / 10), [b, kf, dz] = keys(t); rp.push(place(add(A3, mul(fr.Y, t * L3)), fr, 0, b + kf + dz + 0.0002)); }
      bead(legL.shin, AU, rp, rp.map(() => fr.Z), 0.0017, { seg: 5 }); }
    // a gilt boss on the poleyn's wing
    rivet(legL.knee, AU, add([Kn[0] + 0.07, Kn[1] + 0.002, Kn[2] + 0.004], mul(norm([1, 0, 0.5]), 0.0165)), [1, 0, 0.5], 0.0062, { h: 0.006, seg: 8 });
    // gilt spurs: a neck from the heel and a small rowel
    const yaw = legInfo.yaw, back = [-Math.sin(yaw), 0, -Math.cos(yaw)], c = [An[0] + back[0] * 0.086, 0.052, An[2] + back[2] * 0.086], d = norm([back[0], 0.2, back[2]]);
    const s2 = (t, r) => { const p = add(c, mul(d, t)), x = norm(cross(d, [0, 1, 0])), u = cross(x, d); return [add(p, mul(x, r)), add(p, mul(u, r)), add(p, mul(x, -r)), add(p, mul(u, -r))]; };
    legL.foot.loft(AU, [s2(-0.016, 0.0085), s2(-0.002, 0.0085), s2(0.006, 0.0052), s2(0.034, 0.0034), s2(0.04, 0.0034)], { uv: BOX, capStart: true, capEnd: true, crease: 26 });
    { const rc = add(c, mul(d, 0.047)), ax = norm(cross(d, [0, 1, 0])), ya = norm(cross(ax, d)), star = [];
      for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, r = k % 2 ? 0.0052 : 0.0118; star.push([Math.cos(a) * r, Math.sin(a) * r]); }
      legL.foot.add(new Mesh().extrude(AU, star, [], -0.0012, 0.0012, { crease: 20 }), basis(d, ya, ax, rc)); }
  }
  const legM = S(LEG_XZ, LEG_Y, LEG_XZ);
  for (const k of ['thigh', 'knee', 'shin', 'foot']) legL[k].transform(legM);

  const M = S(-1, 1, 1), mir = (mesh) => new Mesh().add(mesh, M);
  put('pauldronL', paulL, J.shL); put('pauldronR', paulR, J.shR);
  for (const [nm, mesh, piv] of [['upper', armL.upper, 'sh'], ['elbow', armL.elbow, 'el'], ['fore', armL.fore, 'el'],
    ['thigh', legL.thigh, 'hip'], ['knee', legL.knee, 'kn'], ['shin', legL.shin, 'kn'], ['foot', legL.foot, 'an']]) {
    put(nm + 'R', mir(mesh), J[piv + 'R']); put(nm + 'L', mesh, J[piv + 'L']);
  }
  // ── gauntlets: fingered, every joint under its own cop, closed to grip (the pilgrim's own pattern, in the king's enamel)
  const hand = (side) => gripHand(side).remat({ gauntsteel: EN, gauntbrass: AU, gauntleather: HIDE }).transform(S(HAND));
  put('handL', hand('L')); put('handR', hand('R'));
  const GRIP = mul(VM_GRIP, HAND);
  // ── the sword; the bell
  const sw = warSword(); put('weapon', sw.mesh);
  const hb = handBell(GRIP); put('offhand', hb.mesh);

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
  ].map((p) => ({ ...p, mesh: 'king/' + p.name }));
  const top = (name) => { const q = list.find((e) => e.name === name); return parts[name].bounds().hi[1] + J[q.pivot][1]; };
  const rel = (p, piv) => sub(p, piv), r4 = (v) => v.map((x) => +x.toFixed(4));

  // where the cloth hangs. The mantle: from under the lip of the plate collar, from behind the left shoulder across the back to
  // behind the right, its ends inside the pauldrons (outer face = the side seen from behind; u runs from its left edge to its right). The panel: from under
  // the belt, between the tassets. `lining`: the runtime draws the mantle's inner face in that material (cloth.js).
  const cape = { part: 'torso', mat: 'kingmantle', lining: 'kinglining', cols: 23, rows: 20, length: 1.52, width: 1.75,
    anchors: [98, 110, 122, 136, 150, 165, 180, 195, 210, 224, 238, 250, 262].map((deg) => { const ph = deg * D; return rel(tor(avPt(ph, colEdge(ph) + 0.004, 0.0085)), J.waist); }) };
  const tabard = { part: 'pelvis', mat: 'kingtabard', cols: 7, rows: 12, length: 0.64, width: 0.21,
    anchors: [-21, -10.5, 0, 10.5, 21].map((deg) => rel(add(K.hipPt(deg * D, 1.009, 0.0125), [0, DY, 0]), J.hips)) };
  const rig = {
    scale: 1, height: top('head'), heightAll: top('head'),
    joints: Object.fromEntries(['hips', 'waist', 'neck', 'shR', 'shL', 'elR', 'elL', 'wrR', 'wrL', 'hipR', 'hipL', 'knR', 'knL', 'anR', 'anL'].map((k) => [k, J[k]])),
    len: { upper: UPPER, fore: FORE, thigh: len(sub(J.knL, J.hipL)), shin: len(sub(J.anL, J.knL)), ankle: J.anL[1], footLen: (legInfo.heel + legInfo.toe) * LEG_XZ, footHeel: legInfo.heel * LEG_XZ },
    frames, parts: list,
    footYaw: { L: legInfo.yaw, R: -legInfo.yaw },   // rest toe-out baked into the feet (radians about +Y; + turns the toe toward +X)
    hand: { grip: GRIP, axis: [-1, 0, 0], axisR: [-1, 0, 0], axisL: [1, 0, 0], knuckle: [0, 1, 0], back: [0, 0, 1], curls: [56, 64, 69] },
    weapon: sw.info,
    cloth: { cape, tabard },
    dangles: [],
    // what the left hand carries, in the left hand's frame, ALREADY at the size the asset is built at (× SCALE; the exporter
    // and the runtime's rig scale nothing here). mouth: the centre of the bell's mouth; axis: from the handle toward the
    // mouth (unit); radius: of the mouth; grip: where the fist closes on the handle; length: grip → mouth.
    offhand: { kind: 'bell', mouth: r4(mul(hb.mouth, SCALE)), axis: hb.axis, radius: +(hb.radius * SCALE).toFixed(4), grip: r4(mul(GRIP, SCALE)), length: +(hb.length * SCALE).toFixed(4), scale: SCALE },
  };
  return { parts, rig, J, clothMats: ['kingmantle', 'kingtabard', 'kinglining'], scale: SCALE };
}
