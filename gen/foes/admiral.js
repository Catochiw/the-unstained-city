// 溺海提督 · The Drowned Admiral — the lord of the harbour under the citadel, as rigid parts for the runtime's IK rig.
//
// The admiral of the city's fleet, who went down with it and has come up again. A broad, heavy figure that carries its
// head forward like a man leaning into weather: a long greatcoat of the fleet's blue-black broadcloth, so sodden it
// hangs like lead and so long dried and drowned again that the salt has come out of it in tide-lines; crimson facings
// gone the colour of old blood, lapels turned back and buttoned, cuffs as deep as a forearm, a collar standing high
// behind the head; gold lace and buttons tarnished green in every hollow. Under the coat, plate — a breastplate and
// gorget, cuisses and poleyns — eaten by the sea. Over its shoulders great pauldrons worn like epaulettes, a fringe of
// bullion hanging from them, and on them what grows on a wreck: barnacles in crusts and red coral in branching trees.
// Its helm is a burgonet with a falling buffe: between the peak and the buffe, a slot of darkness and two points of
// green fire; out of its comb grows a crest of red coral, swept back like a plume. Weed hangs from all of it.
// In its right hand a hanger — a broad curved sword of the sea, a falchion's clipped point, a shell guard and a lion of
// a pommel, the flats brown with pitting and the edge kept bright. In its left a ship's lantern held by its handle, a
// hexagonal cage of brass with two panes broken out of it, and in it, instead of flame, the green fire of the deep.
// Not modelled: the skirts of the coat (from the hips to the ankles, behind and before) — the runtime hangs them as
// cloth from the anchors given here; the knotted ends of the sash, which swing (a dangle).
//
// Frames, as for every foe (gen/foes/build.js, gen/actors/rig.js): the figure stands on y = 0 at the origin facing +Z,
// its right (sword) hand on −X; body parts in the rest pose with their pivot joint at the origin; hands in the hand frame
// (wrist at the origin, fingers +Y, back of the hand +Z; the right thumb on −X, the left on +X); the hanger in the weapon
// frame (the right hand's grip at the origin, blade +Y, the cutting edge toward +X, the back toward −X); the lantern in
// the LEFT hand's frame (part `offhand`): its handle lies along X through the fist, the lantern on the little finger's
// side (−X), so that with the thumb uppermost it hangs below the fist. Kit size (an ordinary man); the exporter scales.
//
// For whoever moves it (kit units): the hanger's edge is +X of the weapon frame — a stance's `edge` is where the cut
// leads. The blade is 0.95 long and bows back toward its spine; the guard stands 0.07 above the fist. The lantern hangs
// 0.37 below the fist (its foot is the `mouth`), 0.15 across: keep the left wrist 0.4 clear of the floor unless it is
// meant to strike it. The pauldrons stand 0.1 above the shoulder joints; the coat's collar rises behind the head to
// 1.73 and stands 0.19 off the neck: the head may pitch back 0.3 and turn ±0.8 inside it.
import { Mesh } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, mix, clamp, smooth, T, S, RX, RY, RZ, X, basis, PI, TAU, DEG, RNG } from '../lib/math.js';
import { BOX, lin1, spline1, secPt, angles, limbFrame, place, limbTube, shell, bead, rivet, fanPlate, surfNormal, ik2, bentTube } from '../kit/statue-lib.js';
import { _parts as K } from '../kit/statue.js';
import { NECK_Y, WAIST_Y } from '../actors/items.js';
import { gripHand, VM_GRIP } from '../actors/gear.js';

const D = DEG;
export const SCALE = 1.6;
const PL = 'admplate', WOOL = 'admwool', FAC = 'admfacing', SASH = 'admsash', LACE = 'admlace', BR = 'admbrass', HIDE = 'admhide', BOOT = 'admboot', ROPE = 'admrope', MAIL = 'admmail', BL = 'admblade';
const CORAL = 'admcoral', SHELL = 'admshell', WEED = 'admweed', FIRE = 'glow_seafire', GLASS = 'glow_seaglass', DARK = 'dark';
// proportions against the kit's ordinary man: broad and deep in the chest, heavy limbs, big hands
const LEG_Y = 1.0, LEG_XZ = 1.1, ARM = 1.14, HAND = 1.22, CHEST_X = 1.2, CHEST_Z = 1.14, HELM = 1.08;
const wrapPh = (ph) => { ph = ((ph % TAU) + TAU) % TAU; return ph > PI ? ph - TAU : ph; };
const chestW = (y) => smooth(1.12, 1.4, y) * (1 - smooth(1.545, 1.612, y));
const chest = (p) => { const w = chestW(p[1]); return [p[0] * (1 + (CHEST_X - 1) * w), p[1], 0.01 + (p[2] - 0.01) * (1 + (CHEST_Z - 1) * w)]; };
/** A point of the trunk (the kit's torso, broadened): ph from the front toward its left, y up. */
const tp = (ph, y, off = 0) => { const q = K.torsoPt(ph, clamp(y, 1.07, 1.605), off); return chest([q[0], y, q[2]]); };
/** Rotate v about the unit axis a by angle t (Rodrigues). */
const rot = (v, a, t) => { const c = Math.cos(t), s = Math.sin(t), k = dot(a, v) * (1 - c), x = cross(a, v); return [v[0] * c + x[0] * s + a[0] * k, v[1] * c + x[1] * s + a[1] * k, v[2] * c + x[2] * s + a[2] * k]; };
const perp = (d) => norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
const rows = (ys) => (v) => { const t = clamp(v) * (ys.length - 1), i = Math.min(ys.length - 2, Math.floor(t)); return mix(ys[i], ys[i + 1], t - i); };

/* ───────────────────────────── what the sea grows on it ───────────────────────────── */

/** One barnacle on a surface point p with outward normal n: a low volcano of six plates, its mouth dark. r: its radius. */
function barnacle(m, p, n, r, rnd) {
  const h = r * (0.65 + 0.6 * rnd()), lip = 0.44 + 0.12 * rnd(), ph0 = rnd() * TAU, kp = Array.from({ length: 6 }, () => 0.86 + 0.24 * rnd());
  const b = new Mesh();
  const seg = r > 0.01 ? 14 : r > 0.0065 ? 11 : 8;                                       // (the small ones are seen from a distance only)
  b.lathe(SHELL, [[r * 1.06, -0.35 * h], [r, 0], [r * 0.93, h * 0.3], [r * 0.72, h * 0.74], [r * lip, h], [r * (lip - 0.1), h * 0.95], [r * (lip - 0.17), h * 0.6], [0, h * 0.58]], { seg, uv: BOX, crease: 50 });
  // six wall plates, each its own height and girth, a suture sunk between each pair
  b.deform((q) => { const a = Math.atan2(q[2], q[0]) + ph0, k6 = a / (TAU / 6), i = ((Math.floor(k6) % 6) + 6) % 6, f = k6 - Math.floor(k6), sut = Math.abs(f - 0.5) > 0.42 ? 0.92 : 1, up = q[1] > 0 ? kp[i] : 1;
    return [q[0] * sut * (0.94 + 0.06 * kp[i]), q[1] * up, q[2] * sut * (0.94 + 0.06 * kp[i])]; });
  b.lathe(DARK, [[r * (lip - 0.18), h * 0.64], [0, h * 0.64]], { seg, uv: BOX });
  // the two valves that close the mouth, a slit between them
  for (const sd of [-1, 1]) b.box(SHELL, [sd > 0 ? r * 0.02 : -r * (lip - 0.22), h * 0.6, -r * (lip - 0.28)], [sd > 0 ? r * (lip - 0.22) : -r * 0.02, h * 0.7, r * (lip - 0.28)], {});
  const nn = norm(n), x0 = perp(nn), z0 = cross(x0, nn), a = rnd() * TAU, xa = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), za = cross(xa, nn);
  m.add(b, basis(xa, nn, za, p));
}
/** A crust of barnacles over a patch of a surface: at(u, v) → {p, n} for u, v in 0..1; N of them, radii r0..r1. */
function crust(m, at, N, r0, r1, rnd) {
  const put = [];
  for (let i = 0, tries = 0; i < N && tries < N * 8; tries++) {
    const u = rnd(), v = rnd(), q = at(u, v), r = mix(r0, r1, rnd() ** 1.8);
    if (put.some((o) => len(sub(o.p, q.p)) < (o.r + r) * 0.82)) continue;
    put.push({ p: q.p, r }); barnacle(m, q.p, q.n, r, rnd); i++;
  }
}
/** A tree of red coral from p0 along d0: a bent, tapering branch that forks at its end (depth more times), each tip a knob. */
function coral(m, p0, d0, L, r, depth, rnd, o = {}) {
  const n = 3, pts = [p0]; let d = norm(d0), p = p0;
  for (let i = 1; i <= n; i++) {
    const ax = norm(cross(d, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5])), a = (rnd() - 0.5) * (o.wiggle ?? 0.5);
    d = norm(add(rot(d, ax, a), mul(o.pull || [0, 0, 0], 0.12))); p = add(p, mul(d, L / n)); pts.push(p);
  }
  const r1 = r * 0.78;
  bentTube(m, CORAL, 7, pts, (t) => { const q = mix(r, r1, t) * (1 + 0.1 * Math.sin(t * 11 + r * 900)); return [q, q * 0.88, 2]; }, perp(d), { crease: 70 });
  if (depth > 0) {
    const k = 2 + (rnd() < (o.three ?? 0.25) ? 1 : 0), a0 = rnd() * TAU;
    for (let j = 0; j < k; j++) { const ax = rot(perp(d), d, a0 + j * TAU / k), a = 0.36 + 0.4 * rnd(); coral(m, p, rot(d, ax, a), L * (0.55 + 0.25 * rnd()), r1 * 0.92, depth - 1, rnd, o); }
  } else m.add(new Mesh().lathe(CORAL, [[0, -r1 * 1.1], [r1 * 1.2, -r1 * 0.7], [r1 * 1.38, 0.1 * r1], [r1 * 1.15, r1 * 0.9], [0, r1 * 1.45]], { seg: 7, uv: BOX, crease: 60 }), X(basis(perp(d), d, cross(perp(d), d), p)));
}
/** A strand of weed hanging from p: a thin ribbon that falls, curling and turning as it goes. */
function weed(m, p0, L, w, rnd, lean = [0, 0, 0]) {
  const n = 7, frames = []; let p = p0, d = norm(add([0, -1, 0], lean)), tw = rnd() * TAU;
  for (let i = 0; i <= n; i++) {
    const t = i / n, side = norm(cross(d, [Math.cos(tw), 0, Math.sin(tw)])), th = norm(cross(d, side)), k = (1 - 0.65 * t) * (0.7 + 0.3 * Math.sin(t * 7 + tw));
    frames.push({ p, n: mul(side, w * k), b: mul(th, 0.0016) });
    d = norm(add(d, [(rnd() - 0.5) * 0.5, -0.15, (rnd() - 0.5) * 0.5])); tw += (rnd() - 0.4) * 1.2; p = add(p, mul(d, L / n));
  }
  m.sweep(WEED, [[1, 0], [0.3, 0.8], [-0.3, 0.8], [-1, 0], [-0.3, -0.8], [0.3, -0.8]], frames, { closed: true, caps: true, uv: BOX, crease: 70 });
}
/** A ring about centre c in the plane of unit vectors Xa, Ya (radius rx, o.ry); prof: its section [[radial, axial], …]. */
function torus(m, mat, c, Xa, Ya, rx, prof, seg = 32, o = {}) {
  const Za = cross(Xa, Ya), ry = o.ry ?? rx, fr = [];
  for (let i = 0; i < seg; i++) { const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a); fr.push({ p: add(c, add(mul(Xa, ca * rx), mul(Ya, sa * ry))), n: norm(add(mul(Xa, ca * ry), mul(Ya, sa * rx))), b: Za }); }
  m.sweep(mat, prof, fr, { closed: true, loop: true, uv: BOX, crease: o.crease ?? 34 });
}
const wire = (r) => [[r, -r], [r, r], [-r, r], [-r, -r]];
/** A coat button: a domed boss of brass with a fluted rim (p on the cloth, n its normal). */
const button = (m, p, n, r, up = [0, 1, 0]) => { fanPlate(m, BR, add(p, mul(n, 0.0012)), n, up, r, { flutes: 7, scallop: 0.05, boss: r * 0.62, rim: r * 0.22, seg: 14 }); };
/** A line of lace laid along points on the cloth (with their normals): a rolled edge and a finer cord beside it. */
function lace(m, pts, nn, r = 0.0032, o = {}) {
  bead(m, LACE, pts, nn, r, { seg: 5, lift: r * 0.4, loop: !!o.loop });
  if (o.cord !== false) { const side = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = norm(sub(b, a)); return add(p, mul(norm(cross(nn[i], t)), (o.cordAt ?? 2.6) * r)); }); bead(m, LACE, side, nn, r * 0.42, { seg: 4, lift: r * 0.3, loop: !!o.loop }); }
}
/** Samples of a surface curve with normals: g(t) → point, n(t) → normal, for t in t0..t1 (n steps). */
const along = (g, nf, t0, t1, n) => { const P = [], N = []; for (let i = 0; i <= n; i++) { const t = mix(t0, t1, i / n); P.push(g(t)); N.push(nf(t)); } return [P, N]; };
/** A cloth tube along A→B: sections [[t, a, b], …] and a fold(t, ph) → outward offset laid over them. */
function foldTube(m, mat, A, B, front, secs, fold, o = {}) {
  const fr = limbFrame(sub(B, A), front), L = len(sub(B, A)), phs = angles(o.N ?? 30);
  const rings = secs.map(([t, a, b]) => { const c = add(A, mul(fr.Y, t * L)); return phs.map((ph) => { const q = secPt(ph, a, b, o.e ?? 2.15), f = fold(t, ph), s = 1 + f / Math.max(a, b); return place(c, fr, q[0] * s, q[1] * s); }); });
  m.loft(mat, rings, { uv: BOX, capStart: o.capStart !== false, capEnd: o.capEnd !== false, crease: o.crease ?? 44 });
  return fr;
}

/* ───────────────────────────── the helm ───────────────────────────── */

// half width, half depth before and behind, by height above the rim (below the rim: the jaw the buffe closes over)
const HS = spline1([[-0.07, 0.078, 0.094, 0.085], [-0.03, 0.098, 0.116, 0.108], [0, 0.112, 0.124, 0.122], [0.04, 0.119, 0.131, 0.132], [0.09, 0.121, 0.135, 0.137], [0.145, 0.12, 0.136, 0.137],
  [0.2, 0.113, 0.127, 0.13], [0.25, 0.097, 0.108, 0.113], [0.29, 0.072, 0.08, 0.086], [0.316, 0.043, 0.047, 0.051], [0.33, 0.013, 0.014, 0.016]]);
const HTOP = 0.334, EH = 2.15;
function hP(ph, y, off = 0, k = 1) {
  const [a0, bf0, bb0] = HS(y), s = Math.sin(ph), c = Math.cos(ph), a = (Math.max(0.004, a0) + off) * k, b = (Math.max(0.004, c >= 0 ? bf0 : bb0) + off) * k;
  return [a * Math.sign(s) * Math.abs(s) ** (2 / EH), y, b * Math.sign(c) * Math.abs(c) ** (2 / EH) + 0.004];
}
const hN = (ph, y, off = 0) => { const p = hP(ph, y, off); return surfNormal((a, b) => hP(a, b, off), ph, y, 2e-3, [p[0], 0.2, p[2]]); };
const Y_SIGHT = [0.122, 0.158];                                                       // the slot between the buffe and the peak
/**
 * The burgonet: a high skull with a comb, a peak over the eyes, a falling buffe over the face up to them and a short tail
 * behind; between buffe and peak the dark and the two points of fire. Coral grows out of the comb, barnacles crust its
 * side, weed hangs from the peak and the tail. Local origin at the centre of the rim (the neck), facing +Z.
 */
function admHelm(rnd) {
  const m = new Mesh(), PH = angles(52);
  // ── the skull: rim (a little lower before than behind) to crown; its mouth closed with darkness
  const y0 = (ph) => 0.004 + 0.024 * smooth(0.2, 0.9, -Math.cos(ph));
  const ring = (y, off = 0) => PH.map((ph) => hP(ph, Math.max(y, y0(ph)), off));
  m.loft(PL, [ring(0, -0.004), ring(0), ring(0.006), ...[0.04, 0.09, 0.145, 0.2, 0.25, 0.29, 0.316].map((y) => ring(y)), PH.map(() => [0, HTOP, 0.004])], { uv: BOX, crease: 30 });
  m.loft(DARK, [ring(0, -0.004), ring(0.02, -0.03)], { uv: BOX, capEnd: true });
  // a rolled rim of brass and its rivets
  { const pts = PH.map((ph) => hP(ph, y0(ph) + 0.004, 0.003)); bead(m, BR, pts, pts.map((p) => norm([p[0], -0.3, p[2]])), 0.0042, { loop: true, seg: 6 });
    for (let k = 0; k < 18; k++) { const ph = (k + 0.5) / 18 * TAU; if (Math.abs(wrapPh(ph)) < 1.2) continue; const y = y0(ph) + 0.02; rivet(m, BR, hP(ph, y, 0.001), hN(ph, y), 0.0042, { seg: 6, h: 0.004 }); } }
  // the dark of the face behind the slot, and the two points of fire
  m.grid(DARK, 10, 3, (u, v) => hP(mix(-62, 62, u) * D, mix(Y_SIGHT[0] - 0.012, Y_SIGHT[1] + 0.006, v), 0.0012), {});
  for (const sx of [-1, 1]) {
    const ph = sx * 0.33, y = 0.14, p = hP(ph, y, 0.004), n = hN(ph, y), x = norm(cross([0, 1, 0], n));
    m.add(new Mesh().lathe(FIRE, [[0, -0.0072], [0.0068, -0.0052], [0.0092, 0], [0.0068, 0.0052], [0, 0.0072]], { seg: 10, uv: BOX, crease: 70 }).deform((q) => [q[0] * 1.7, q[1] * 0.8, q[2] * 0.6]), basis(x, [0, 1, 0], n, p));
  }
  // ── the comb: a fin from the brow over the crown to the nape, its edge roped; the coral grows out of it
  const combPath = (s) => { const th = mix(-0.98, 1.28, s), a = th < 0 ? 0 : PI, y = HTOP * Math.cos(Math.min(Math.abs(th), 1.45)) ** 0.85 * 0.98; return { p: hP(a, Math.max(0.09, y), 0.001), n: hN(a, Math.max(0.09, y)) }; };
  const combH = (s) => 0.01 + 0.032 * Math.sin(PI * clamp((s - 0.04) / 0.92)) ** 0.7, combT = 0.0042, combTop = [];
  { const rings2 = []; for (let i = 0; i <= 30; i++) { const s = i / 30, { p, n } = combPath(s), h = combH(s), sd = [1, 0, 0]; combTop.push(add(p, mul(n, h)));
      rings2.push([[-combT, -0.006], [-combT, h * 0.86], [-combT * 0.4, h], [combT * 0.4, h], [combT, h * 0.86], [combT, -0.006]].map(([x, hh]) => add(add(p, mul(sd, x)), mul(n, hh)))); }
    m.loft(PL, rings2, { uv: BOX, closed: true, capStart: true, capEnd: true, crease: 40 });
    bead(m, BR, combTop, combTop.map((_, i) => combPath(i / 30).n), 0.0034, { seg: 5 }); }
  // ── the peak: a fall over the eyes, beaked in the middle, its edge rolled in brass
  { const pr = (ph) => 0.014 + 0.05 * Math.max(0, Math.cos(ph)) ** 1.4 + 0.016 * Math.max(0, 1 - Math.abs(ph) / 0.3) ** 2;
    const f = (u, v) => { const ph = mix(-80, 80, u) * D, r0 = hP(ph, 0.162, 0.002), out = norm([r0[0], 0, r0[2] - 0.004]); return add(r0, [out[0] * pr(ph) * v, -0.012 * v * v + 0.004 * v, out[2] * pr(ph) * v]); };
    const sh = shell(m, PL, 24, 3, f, 0.0048, { crease: 30, flip: true });
    const edge = [], en = []; for (let i = 0; i <= 24; i++) { edge.push(sh.P[3 * sh.w + i]); en.push(sub(sh.P[3 * sh.w + i], sh.Q[3 * sh.w + i])); }
    bead(m, BR, edge, edge.map((p) => norm([p[0], 0.1, p[2]])), 0.0035, { seg: 5 });
    // weed caught on its corners
    weed(m, edge[2], 0.12 + 0.05 * rnd(), 0.009, rnd, [-0.2, 0, 0.1]); weed(m, edge[22], 0.09, 0.008, rnd, [0.2, 0, 0.1]); weed(m, edge[5], 0.06, 0.006, rnd); }
  // ── the buffe: three lames lapped upward over the jaw, a keel down the middle, the top one rolled in brass under the slot
  { const bottom = (ph) => -0.062 + 0.066 * (Math.abs(ph) / (98 * D)) ** 2.2;
    const keel = (ph) => 0.009 * Math.max(0, 1 - Math.abs(ph) / 0.34) ** 1.4;
    const bands = [[Y_SIGHT[0], 0.074, 0.017], [0.084, 0.026, 0.021], [0.036, null, 0.025]];
    bands.forEach(([yT, yB, off], k) => {
      const f = (u, v) => { const ph = mix(-98, 98, u) * D, yb = yB === null ? bottom(ph) : Math.max(yB, bottom(ph) + 0.01), y = mix(yb, yT, v), o = off + keel(ph) - 0.004 * v * (k ? 1 : 0); return hP(ph, y, o + 0.004 * smooth(0.0, -0.06, y)); };
      const sh = shell(m, PL, 26, 3, f, 0.0046, { crease: 26 });
      const lo = [], ln = []; for (let i = 0; i <= 26; i++) { lo.push(sh.P[i]); ln.push(sub(sh.P[i], sh.Q[i])); }
      bead(m, k === 0 ? BR : PL, lo, ln, k === 0 ? 0.0024 : 0.0032, { seg: 5 });
      if (k === 0) { const top = [], tn = []; for (let i = 0; i <= 26; i++) { top.push(sh.P[3 * sh.w + i]); tn.push(sub(sh.P[3 * sh.w + i], sh.Q[3 * sh.w + i])); } bead(m, BR, top, tn, 0.0036, { seg: 6 }); }
    });
    // the pivots of the buffe: a rose of brass each side
    for (const sx of [-1, 1]) { const ph = sx * 96 * D, y = 0.07, p = hP(ph, y, 0.026), n = hN(ph, y); fanPlate(m, BR, p, n, [0, 1, 0], 0.013, { flutes: 8, scallop: 0.1, boss: 0.007, rim: 0.0026, seg: 18 }); } }
  // ── the tail: two short lames over the nape
  for (const [yT, yB, off] of [[0.07, 0.03, 0.005], [0.036, -0.004, 0.012]]) {
    const f = (u, v) => { const ph = mix(112, 248, u) * D, y = mix(yB, yT, v); return hP(ph, y, off + 0.012 * (1 - v)); };
    const sh = shell(m, PL, 18, 2, f, 0.004, { crease: 26, flip: true });
    const lo = [], ln = []; for (let i = 0; i <= 18; i++) { lo.push(sh.P[i]); ln.push(sub(sh.P[i], sh.Q[i])); }
    bead(m, BR, lo, ln, 0.0026, { seg: 5 });
    if (yB < 0) for (const i of [3, 7, 11, 15]) weed(m, lo[i], 0.06 + 0.1 * rnd(), 0.007, rnd, [0, 0, -0.25]);
  }
  // ── what has grown on it: a crust of barnacles over its right side and the back of the skull, a few on the buffe
  crust(m, (u, v) => { const ph = mix(-150, -78, u) * D, y = mix(0.07, 0.25, v); return { p: hP(ph, y), n: hN(ph, y) }; }, 26, 0.0055, 0.0135, rnd);
  crust(m, (u, v) => { const ph = mix(150, 205, u) * D, y = mix(0.09, 0.22, v); return { p: hP(ph, y), n: hN(ph, y) }; }, 10, 0.005, 0.011, rnd);
  crust(m, (u, v) => { const ph = mix(40, 82, u) * D, y = mix(-0.02, 0.06, v); return { p: hP(ph, y, 0.027), n: hN(ph, y) }; }, 6, 0.004, 0.008, rnd);
  // ── the crest: trees of red coral out of the comb, swept back like a plume; a few small ones on the brow
  const back = [0, 0, -1];
  [[0.14, 0.05, 2], [0.27, 0.075, 2], [0.4, 0.085, 3], [0.53, 0.085, 3], [0.66, 0.075, 2], [0.79, 0.06, 2], [0.9, 0.04, 1]].forEach(([s, L, dep], i) => {
    const q = combPath(s), base = add(q.p, mul(q.n, combH(s) * 0.6)), d = norm(add(mul(q.n, 1), mul(back, 0.3 + 0.7 * s)));
    coral(m, base, rot(d, [0, 0, 1], (i % 2 ? 1 : -1) * 0.22), L, 0.0125 - 0.006 * Math.abs(s - 0.47), dep, rnd, { pull: [0, 0.2, -0.7], wiggle: 0.42 });
  });
  for (const [ph, y, L] of [[0.5, 0.17, 0.03], [-0.7, 0.19, 0.026]]) { const p = hP(ph, y), n = hN(ph, y); coral(m, p, norm(add(n, [0, 0.8, 0])), L, 0.0065, 1, rnd); }
  return m;
}

/* ───────────────────────────── the coat on the trunk ───────────────────────────── */

const PHO = lin1([[1.02, 21], [1.25, 24], [1.45, 30], [1.6, 37]]), phO = (y) => PHO(y)[0] * D;      // half the angle of the coat's opening, by height
const LAPW = lin1([[1.225, 0], [1.29, 12], [1.42, 21], [1.56, 25], [1.6, 22]]);                       // how far a lapel lies back over the breast (degrees)
const Y_COAT = [1.03, 1.598], Y_LAP = 1.232;
const coatOff = (ph, y) => { const back = Math.max(0, -Math.cos(ph)); return 0.026 + 0.012 * back + 0.026 * smooth(1.26, 1.04, y) + 0.006 * smooth(1.42, 1.56, y) * Math.abs(Math.sin(ph)); };
const coatFold = (ph, y) => { const bk = smooth(0.15, 0.85, -Math.cos(ph)); return bk * smooth(1.5, 1.2, y) * (0.0058 * (0.5 + 0.5 * Math.cos(7 * (ph - PI) + 0.4)) + 0.0024 * Math.cos(13 * ph + 1.1)) + smooth(1.15, 1.04, y) * 0.004 * (0.5 + 0.5 * Math.cos(24 * ph)); };
/** A point on the outside of the coat over the trunk. */
const cP = (ph, y, off = 0) => tp(ph, y, coatOff(ph, y) + coatFold(ph, y) + off);
const cN = (ph, y, off = 0) => { const p = cP(ph, y, off); return surfNormal((a, b) => cP(a, b, off), ph, y, 2e-3, [p[0], 0, p[2] - 0.01]); };

/** The breastplate (what shows between the coat's fronts): globose, a keel down it, a plackart rising to a point; rivets and a brass hair-line. */
function breastplate(m, rnd) {
  const PH = angles(48), keel = (ph) => 0.008 * Math.max(0, 1 - Math.abs(wrapPh(ph)) / 0.3) ** 1.5;
  m.loft(PL, [1.06, 1.12, 1.2, 1.28, 1.36, 1.44, 1.5, 1.55, 1.585].map((y) => PH.map((ph) => tp(ph, y, 0.002 + keel(ph) * smooth(1.18, 1.3, y)))), { uv: BOX, capStart: true, capEnd: true, crease: 22 });
  const cusp = (ph) => 0.11 * Math.max(0, 1 - Math.abs(wrapPh(ph)) / (50 * D)) ** 1.6, yPk = (ph) => 1.2 + cusp(ph);
  const pk = (s, off) => PH.map((ph) => tp(ph, mix(1.06, yPk(ph), s), off + keel(ph) * 0.6));
  m.loft(PL, [pk(0, 0.002), pk(0.02, 0.0095), pk(0.5, 0.0095), pk(0.95, 0.0095), pk(1, 0.0095), pk(1, -0.002)], { uv: BOX, capStart: true, capEnd: true, crease: 22 });
  const rim = PH.map((ph) => tp(ph, yPk(ph), 0.0105)); bead(m, BR, rim, rim.map((p) => norm([p[0], 0, p[2] - 0.01])), 0.0028, { loop: true, seg: 5 });
  for (let k = -3; k <= 3; k++) { const ph = k * 9 * D, y = yPk(ph) - 0.018; rivet(m, BR, tp(ph, y, 0.0104), norm([Math.sin(ph), 0.1, Math.cos(ph)]), 0.0045, { seg: 7, h: 0.0042 }); }
  // the sea has had its breast: a crust low on its left, and a little coral
  crust(m, (u, v) => { const ph = mix(4, 26, u) * D, y = mix(1.07, 1.16, v), p = tp(ph, y, 0.0095); return { p, n: norm([Math.sin(ph), 0.05, Math.cos(ph)]) }; }, 9, 0.005, 0.0105, rnd);
  { const p = tp(-12 * D, 1.4, 0.008); coral(m, p, [0.1, 0.5, 1], 0.024, 0.0058, 1, rnd); }
}
/** The gorget: three lames round the neck, rising into the helm's mouth. */
function gorget(m) {
  const PH = angles(40), rr = (y, a, b) => PH.map((ph) => { const q = secPt(ph, a, b, 2.2); return [q[0], y, q[1] + 0.006]; });
  for (const [y0, y1, a, b] of [[1.548, 1.592, 0.142, 0.124], [1.582, 1.622, 0.126, 0.112], [1.612, 1.66, 0.112, 0.1]]) {
    m.loft(PL, [rr(y1, a - 0.012, b - 0.012), rr(y1 - 0.004, a, b), rr(y0 + 0.006, a + 0.006, b + 0.006), rr(y0, a + 0.006, b + 0.006), rr(y0, a - 0.004, b - 0.004)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
    const lip = rr(y0 + 0.002, a + 0.0085, b + 0.0085); bead(m, BR, lip, lip.map((p) => norm([p[0], -0.3, p[2] - 0.006])), 0.0022, { loop: true, seg: 4 });
  }
}
/** The coat over the trunk: body, lapels, the standing collar, the lace and the buttons. */
function coatBody(m, rnd) {
  // ── the body: round the back from one front edge to the other, from the sash up to the neck
  const yv = rows([Y_COAT[0], 1.08, 1.14, 1.2, 1.26, 1.32, 1.38, 1.43, 1.48, 1.52, 1.55, 1.575, Y_COAT[1]]);
  shell(m, WOOL, 60, 12, (u, v) => { const y = yv(v), a = phO(y); return cP(mix(a, TAU - a, u), y); }, 0.011, { crease: 40, ne: 0.01 });
  // the seam down the back and the two buttons over the vent
  { const [P, N] = along((y) => cP(PI, y, 0.001), (y) => cN(PI, y), 1.12, 1.52, 12); bead(m, WOOL, P, N, 0.0035, { seg: 4 }); }
  for (const sx of [-1, 1]) { const ph = PI + sx * 0.16; button(m, cP(ph, 1.125, 0.001), cN(ph, 1.125), 0.012); }
  // ── the lapels: crimson, turned back and buttoned, laced on both edges
  for (const sx of [1, -1]) {
    const f = (u, v) => { const y = mix(Y_LAP, Y_COAT[1], v), a = phO(y), w = LAPW(y)[0] * D; return cP(sx * (a + w * u), y, 0.006 + 0.005 * (1 - u) ** 2); };
    const nf = (u, v) => { const p = f(u, v), e = 0.01, n = norm(cross(sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)), sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e))))); return dot(n, [p[0], 0, p[2]]) < 0 ? mul(n, -1) : n; };
    shell(m, FAC, 7, 14, f, 0.0065, { crease: 36, flip: sx < 0 });
    for (const [u, r, cord] of [[1, 0.0034, true], [0.02, 0.003, false], [0.84, 0.0016, false]]) { const [P, N] = along((v) => add(f(u, v), mul(nf(u, v), 0.001)), (v) => nf(u, v), 0.02, 0.985, 18); lace(m, P, N, r, { cord, cordAt: -2.6 }); }
    for (const v of [0.16, 0.33, 0.5, 0.67, 0.84]) button(m, f(0.5, v), nf(0.5, v), 0.0125);
    // below the lapel the front edge runs down to the sash, laced, with two buttons
    const fe = (y) => cP(sx * (phO(y) + 0.02), y, 0.002);
    { const [P, N] = along(fe, (y) => cN(sx * (phO(y) + 0.02), y), 1.06, Y_LAP + 0.01, 8); lace(m, P, N, 0.0032, { cord: false }); }
    for (const y of [1.13, 1.19]) button(m, cP(sx * (phO(y) + 0.1), y, 0.002), cN(sx * (phO(y) + 0.1), y), 0.0115);
  }
  // ── the standing collar: a funnel of crimson round the neck, open before, high behind, its edge laced
  { const top = (ph) => 1.64 + 0.09 * Math.max(0, -Math.cos(ph)) ** 0.7 + 0.012 * Math.max(0, Math.cos(ph)) ** 2;
    const base = (ph) => cP(ph, 1.588, 0.002);
    const f = (u, v) => { const ph = mix(40, 320, u) * D, b = base(ph), y = mix(b[1], top(ph), v), out = norm([b[0], 0, b[2] - 0.004]), fl = 0.085 * v ** 0.72; return [b[0] + out[0] * fl, y, b[2] + out[2] * fl]; };
    shell(m, FAC, 34, 5, f, 0.0095, { crease: 34, flip: true });
    const [P, N] = along((u) => add(f(u, 1), [0, 0.003, 0]), (u) => norm([...[0, 1, 0]]), 0, 1, 34); lace(m, P, N, 0.0038, { cord: false });
    for (const u of [0, 1]) { const [P2, N2] = along((v) => f(u, v), (v) => { const p = f(u, v); return norm([u ? -1 : 1, 0, 0.6]); }, 0.04, 1, 6); bead(m, LACE, P2, N2, 0.0034, { seg: 5 }); }
    const [P3, N3] = along((u) => add(f(u, 0.5), mul(norm([f(u, 0.5)[0], 0, f(u, 0.5)[2]]), 0.006)), (u) => norm([f(u, 0.5)[0], 0.1, f(u, 0.5)[2]]), 0.03, 0.97, 30); bead(m, LACE, P3, N3, 0.0016, { seg: 4 }); }
  // ── a chain across the breast from lapel to lapel, and on it the bosun's call of the fleet
  { const at = (s) => { const k = 2 * s - 1, y = 1.36 - 0.07 * (1 - k * k), ph = k * 27 * D; return tp(ph, y, 0.016 + 0.004 * (1 - k * k)); };
    for (let i = 0; i <= 20; i++) { const p = at(i / 20), n = norm([p[0], 0.1, p[2]]); if (i % 2) rivet(m, LACE, p, n, 0.0042, { seg: 6, h: 0.004 }); else fanPlate(m, LACE, p, n, [0, 1, 0], 0.0058, { boss: 0.0034, rim: 0.0016, seg: 6, egg: 0.3 }); }
    const c = at(0.5), call = new Mesh();
    call.lathe(LACE, [[0, -0.05], [0.004, -0.049], [0.0055, -0.03], [0.006, 0.005], [0.0085, 0.012], [0.012, 0.022], [0.0125, 0.03], [0.009, 0.036], [0, 0.037]], { seg: 10, uv: BOX, crease: 40 });
    call.lathe(DARK, [[0.0075, 0.0365], [0, 0.0365]], { seg: 10 });
    torus(call, LACE, [0, -0.052, 0], [1, 0, 0], [0, 1, 0], 0.005, wire(0.0013), 10);
    m.add(call, X(T(c[0], c[1] - 0.06, c[2] + 0.012), RZ(0.5), RX(-0.25))); }
}

/* ───────────────────────────── shoulders: pauldrons worn as epaulettes ───────────────────────────── */

/** The left pauldron (mirror for the right): four lapped plates over the coat's shoulder, the great one fluted and crusted, a fringe of bullion under it. */
function pauldron(Sh, El, rnd) {
  const m = new Mesh(), dU = norm(sub(El, Sh));
  const C0 = [0.13, 1.556, -0.006], Cc = [Sh[0] + 0.064, Sh[1] + 0.048, -0.006], C2 = add(Sh, mul(dU, 0.24));
  const bez = (t) => [0, 1, 2].map((k) => (1 - t) ** 2 * C0[k] + 2 * t * (1 - t) * Cc[k] + t * t * C2[k]);
  const tan = (t) => norm([0, 1, 2].map((k) => 2 * (1 - t) * (Cc[k] - C0[k]) + 2 * t * (C2[k] - Cc[k])));
  const rn = lin1([[0, 0.062], [0.45, 0.092], [1, 0.08]]), rb = lin1([[0, 0.118], [0.42, 0.138], [0.7, 0.11], [1, 0.094]]);
  const frameAt = (t) => { const T_ = tan(t); let Bf = [0, 0, 1]; Bf = norm(sub(Bf, mul(T_, dot(Bf, T_)))); return { Bf, Nn: cross(Bf, T_) }; };
  const surf = (t, ph, off, tw) => {
    const c = bez(t), { Bf, Nn } = frameAt(t), a = Math.abs(ph), h = PI / 2, RN = rn(t)[0] + off, RB = rb(t)[0] + off;
    const ridge = 1 + 0.16 * Math.max(0, 1 - a / (18 * D)), bb = RB * Math.sin(Math.min(a, h)) * Math.sign(ph);
    if (a <= h) { const nn = RN * Math.cos(ph) * ridge; return [c[0] + Nn[0] * nn + Bf[0] * bb, c[1] + Nn[1] * nn + Bf[1] * bb, c[2] + Nn[2] * nn + Bf[2] * bb]; }
    const W = frameAt(clamp(t, tw[0], tw[1])).Nn, drop = (a - h) * RB * (1 - 0.5 * smooth(0.12, 0.5, t));
    return [c[0] + Bf[0] * bb - W[0] * drop, c[1] + Bf[1] * bb - W[1] * drop, c[2] + Bf[2] * bb - W[2] * drop];
  };
  const plates = [[0.0, 0.4, 126, 0.05, 0.0062, [0, 0.2]], [0.3, 0.62, 116, 0.08, 0.016, [0.64, 1]], [0.54, 0.8, 104, 0.05, 0.009, [0.64, 1]], [0.73, 0.98, 98, 0.04, 0.0066, [0.72, 1]]];
  const warp = (v) => (v < 0.75 ? v * 1.2 : 0.9 + (v - 0.75) * 0.4);
  let great = null;
  plates.forEach(([t0, t1, PhiDeg, lobe, flare, tw], k) => {
    const Phi = PhiDeg * D, nu = 18, nv = 4;
    const fw = (u, w) => { const ph = (u * 2 - 1) * Phi, te = t1 + lobe * Math.max(0, Math.cos(ph * 0.85)) ** 2.2 - 0.02; return surf(mix(t0, te, w), ph, 0.0005 + flare * w ** 1.5, tw); };
    const nrm = (u, w) => { const e = 0.02; return norm(cross(sub(fw(u + e, w), fw(u - e, w)), sub(fw(u, w + e), fw(u, w - e)))); };
    const sh = shell(m, PL, nu, nv, (u, v) => fw(u, warp(v)), 0.0055, { crease: 24, ne: 0.06 });
    const edge = [], en = []; for (let i = 0; i <= nu; i++) { const P = sh.P[nv * sh.w + i], Q = sh.Q[nv * sh.w + i]; edge.push(P); en.push(sub(P, Q)); }
    bead(m, k === 1 ? LACE : BR, edge, en, k === 1 ? 0.0036 : 0.0026, { seg: 5 });
    if (k === 1) great = { fw, nrm, edge, en };
  });
  // the great plate: fluted toward its lip, a hair-line of lace above it
  { const { fw, nrm } = great;
    const line = [], ln = []; for (let i = 1; i < 36; i++) { const u = i / 36; line.push(fw(u, 0.84)); ln.push(nrm(u, 0.84)); } bead(m, LACE, line, ln, 0.0013, { seg: 4, lift: 0.002 });
    // the fringe of bullion: twisted cords of tarnished gold hanging from its lip, longer at the outside of the arm
    const { edge, en } = great;
    for (let i = 1; i < edge.length - 1; i++) for (const f of [0.0, 0.5]) {
      const a = lerp(edge[i], edge[i + 1], f), u = (i + f) / (edge.length - 1), outw = Math.sin(PI * u), L = 0.042 + 0.034 * outw + 0.008 * rnd(), n = norm(en[i]);
      const pts = []; for (let j = 0; j <= 5; j++) { const t = j / 5; pts.push(add(add(a, mul(n, 0.004 + 0.012 * t * t)), [0, -L * t, 0])); }
      bentTube(m, LACE, 5, pts, (t) => [0.0038 * (1 - 0.15 * t) * (1 + 0.18 * Math.cos(t * 30)), 0.0038 * (1 - 0.15 * t), 2], perp([0, -1, 0]), { crease: 60 });
    }
    // what has grown on it: a crust of barnacles over its crown, and coral
    const at = (u, v) => ({ p: fw(mix(0.18, 0.82, u), mix(0.08, 0.6, v)), n: nrm(mix(0.18, 0.82, u), mix(0.08, 0.6, v)) });
    crust(m, at, 24, 0.0055, 0.014, rnd);
    for (const [u, v, L, dep] of [[0.62, 0.3, 0.05, 2], [0.4, 0.2, 0.038, 2], [0.72, 0.52, 0.03, 1]]) { const q = at(u, v); coral(m, q.p, norm(add(q.n, [0, 0.6, -0.4])), L, 0.0095, dep, rnd, { pull: [0, 0.4, -0.2], wiggle: 0.42 }); }
    for (const u of [0.85, 0.9, 0.12]) { const i = Math.round(u * (edge.length - 1)); weed(m, add(edge[i], mul(norm(en[i]), 0.006)), 0.1 + 0.08 * rnd(), 0.008, rnd, [0, 0, -0.2]); }
  }
  return m;
}

/* ───────────────────────────── the coat's skirts where they are stiff, the sash, the harness at the hips ───────────────────────────── */

const Y_SKIRT = 0.885, PH_SKIRT = 26 * D;                                                 // where the cloth takes over; the opening before
const hipOff = (ph, y) => 0.044 + 0.07 * smooth(1.06, Y_SKIRT, y) ** 1.2;
const pleat = (ph, y) => smooth(1.02, Y_SKIRT, y) * smooth(0.6, 1.4, Math.abs(wrapPh(ph))) * 0.009 * (0.5 + 0.5 * Math.cos(11 * ph + 0.6));
const sP = (ph, y, off = 0) => K.hipPt(ph, y, hipOff(ph, y) + pleat(ph, y) + off);
const sN = (ph, y) => { const p = sP(ph, y); return surfNormal((a, b) => sP(a, b), ph, y, 2e-3, [p[0], 0, p[2]]); };
function hips(m, rnd) {
  // ── the skirts' stiff tops: wool from under the sash, flaring, pleated at the sides and behind
  shell(m, WOOL, 54, 6, (u, v) => sP(mix(PH_SKIRT, TAU - PH_SKIRT, u), mix(Y_SKIRT, 1.1, v)), 0.011, { crease: 40, ne: 0.01 });
  for (const sx of [1, -1]) { const [P, N] = along((y) => sP(sx * (PH_SKIRT + 0.02), y, 0.002), (y) => sN(sx * (PH_SKIRT + 0.02), y), Y_SKIRT + 0.004, 1.0, 6); lace(m, P, N, 0.0032, { cord: false }); }
  // ── the plate under it: a fauld of three lames and two tassets before the thighs
  const PH = angles(40);
  for (let k = 0; k < 3; k++) {
    const yT = 1.06 - k * 0.034, yB = yT - 0.04, r = (y, off) => PH.map((ph) => K.hipPt(ph, y, off));
    m.loft(PL, [r(yT, 0.001), r(yB + 0.006, 0.0075), r(yB, 0.0075), r(yB, 0.001)], { uv: BOX, capStart: true, capEnd: true, crease: 24 });
    const lip = r(yB + 0.002, 0.008); bead(m, BR, lip, lip.map((p) => norm([p[0], -0.2, p[2]])), 0.0016, { loop: true, seg: 4 });
  }
  for (const sx of [-1, 1]) {
    const ph0 = sx * 17 * D, W = 0.07, top = 0.965, Hh = 0.19;
    const wv = (v) => W * (v < 0.35 ? 1 : Math.cos(((v - 0.35) / 0.65) * PI / 2) ** 0.7);
    const g = (k, v) => K.hipPt(ph0 + k * wv(v) / 0.2, top - v * Hh, 0.014 + 0.034 * v + 0.007 * (1 - Math.abs(k)) * wv(v) / W);
    const sh = shell(m, PL, 8, 8, (u, v) => g(u * 2 - 1, v), 0.0058, { flip: true, crease: 24 });
    for (const col of [0, 8]) { const path = []; for (let j = 0; j <= 8; j++) path.push(sh.P[j * sh.w + (j === 8 ? 4 : col)]); bead(m, BR, path, path.map((p) => norm([p[0], 0, p[2]])), 0.0024, { seg: 5 }); }
    crust(m, (u, v) => ({ p: g(mix(-0.6, 0.6, u), mix(0.45, 0.85, v)), n: norm([Math.sin(ph0), 0, Math.cos(ph0)]) }), sx > 0 ? 7 : 3, 0.004, 0.0085, rnd);
  }
  // ── the sash: crimson silk wound twice round, gathered into folds
  { const ys = [0.998, 1.006, 1.026, 1.05, 1.07, 1.094, 1.106], offs = [0, 0.012, 0.017, 0.011, 0.017, 0.012, 0];
    const PHs = angles(72), rings2 = ys.map((y, j) => PHs.map((ph) => { const f = 0.0035 * Math.sin(9 * ph + j * 1.3) + 0.002 * Math.sin(23 * ph - j * 2.1); return K.hipPt(ph, y, 0.04 + offs[j] + (offs[j] ? f : 0)); }));
    m.loft(SASH, rings2, { uv: BOX, closed: true, capStart: true, capEnd: true, crease: 50 }); }
  // the sword belt over it: black hide, a great buckle of brass with the fleet's anchor
  { const PHs = angles(64), r = (y, off) => PHs.map((ph) => K.hipPt(ph, y, off));
    m.loft(HIDE, [r(1.03, 0.054), r(1.031, 0.0645), r(1.069, 0.0645), r(1.07, 0.054)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
    for (let k = 0; k < 16; k++) { const ph = (k + 0.5) / 16 * TAU; if (Math.abs(wrapPh(ph)) < 0.3) continue; rivet(m, BR, K.hipPt(ph, 1.05, 0.0645), [Math.sin(ph), 0, Math.cos(ph)], 0.0036, { seg: 6, h: 0.0034 }); }
    const c = K.hipPt(0, 1.05, 0.066), bk = new Mesh();
    bk.extrude(BR, [[-0.034, -0.03], [0.034, -0.03], [0.038, -0.024], [0.038, 0.024], [0.034, 0.03], [-0.034, 0.03], [-0.038, 0.024], [-0.038, -0.024]], [[[-0.026, -0.021], [0.026, -0.021], [0.026, 0.021], [-0.026, 0.021]]], 0, 0.006, { crease: 30 });
    // the anchor in the frame: shank, stock, crown and flukes
    bk.box(BR, [-0.0025, -0.018, 0.001], [0.0025, 0.016, 0.0068], {}); bk.box(BR, [-0.012, 0.011, 0.001], [0.012, 0.0145, 0.0068], {});
    torus(bk, BR, [0, 0.019, 0.004], [1, 0, 0], [0, 1, 0], 0.0035, wire(0.0011), 8);
    { const arc = []; for (let i = 0; i <= 8; i++) { const a = mix(-1.15, 1.15, i / 8); arc.push([Math.sin(a) * 0.014, -0.006 - Math.cos(a) * 0.012, 0.004]); } bead(bk, BR, arc, arc.map(() => [0, 0, 1]), 0.0021, { seg: 5 }); }
    m.add(bk, T(c[0], c[1], c[2])); }
  // the knot of the sash at its left hip (its ends hang from it: a dangle)
  { const ph = 52 * D, c = K.hipPt(ph, 1.035, 0.072), n = norm([Math.sin(ph), 0, Math.cos(ph)]), x = norm(cross([0, 1, 0], n));
    const knot = new Mesh().lathe(SASH, [[0, -0.034], [0.018, -0.03], [0.026, -0.012], [0.027, 0.008], [0.02, 0.026], [0, 0.032]], { seg: 12, uv: BOX, crease: 50 }).deform((q) => { const a = Math.atan2(q[2], q[0]); const k = 1 + 0.12 * Math.sin(5 * a + q[1] * 90); return [q[0] * k, q[1], q[2] * k * 0.6]; });
    m.add(knot, basis(x, [0, 1, 0], n, c)); }
}
/** The ends of the sash: two lengths of crimson silk, knotted, with fringes of gold (fixing point at the origin, hanging −Y). */
function sashEnds() {
  const m = new Mesh(), strip = (x0, L, w, tw) => {
    const frames = []; for (let i = 0; i <= 8; i++) { const t = i / 8, wd = w * (1 + 0.25 * t), th = 0.0035 * (1 - 0.3 * t); frames.push({ p: [x0 + 0.01 * t * Math.sign(x0 || 1), -L * t, 0.004 * Math.sin(t * 5 + tw)], n: [wd * Math.cos(tw * t), 0, wd * Math.sin(tw * t)], b: [-th * Math.sin(tw * t), 0, th * Math.cos(tw * t)] }); }
    m.sweep(SASH, [[1, 0], [0.6, 1], [-0.6, 1], [-1, 0], [-0.6, -1], [0.6, -1]], frames, { closed: true, caps: true, uv: BOX, crease: 60 });
    const end = frames[8].p, cw = w * 1.25;
    for (let k = 0; k <= 7; k++) { const x = mix(-cw, cw, k / 7), a = add(end, [x * Math.cos(tw), 0.004, x * Math.sin(tw)]), pts = [a, add(a, [0.001, -0.018, 0.002]), add(a, [0.002, -0.036 - 0.004 * (k % 2), 0.001])]; bentTube(m, LACE, 4, pts, () => [0.0019, 0.0019, 2], [0, 0, 1], { crease: 70 }); }
    torus(m, LACE, add(end, [0, 0.006, 0]), [Math.cos(tw), 0, Math.sin(tw)], [0, 0, 1], cw * 0.95, wire(0.0022), 12, { ry: 0.006 });
  };
  m.lathe(SASH, [[0, 0.004], [0.016, 0], [0.019, -0.022], [0.012, -0.038], [0, -0.042]], { seg: 10, uv: BOX, crease: 50 });
  strip(-0.012, 0.25, 0.024, 0.5); strip(0.014, 0.31, 0.026, -0.4);
  return { mesh: m, length: 0.3 };
}

/* ───────────────────────────── arms: the coat's sleeves, cuffs and the gauntlets ───────────────────────────── */

/** One arm's sleeve, for the +X side (mirror for the other): upper, elbow and fore pieces. */
function sleeves(Sh, El, Wr, parts, rnd) {
  const dU = norm(sub(El, Sh)), dF = norm(sub(Wr, El)), out = norm([1, -0.1, -0.25]);
  const crease = (t, ph) => 0.0042 * (0.5 + 0.5 * Math.cos(5 * ph + 1)) * smooth(0.2, 1, t) + 0.0025 * Math.sin(3 * ph + 0.4) + 0.003 * smooth(0.75, 1, t) * Math.cos(9 * ph);
  foldTube(parts.upper, WOOL, add(Sh, mul(dU, -0.035)), add(El, mul(dU, -0.01)), out, [[0, 0.084, 0.08], [0.15, 0.086, 0.082], [0.55, 0.079, 0.075], [0.9, 0.074, 0.071], [1, 0.072, 0.07]], crease, { N: 30 });
  // the elbow: a bunch of folds in the crook
  { const bend = norm(add(mul(dU, -1), dF)), A = add(El, mul(dU, -0.07)), B = add(El, mul(dF, 0.07)), fr = limbFrame(sub(B, A), bend), Lb = len(sub(B, A)), phs = angles(28), rings2 = [];
    for (const [t, r] of [[0, 0.07], [0.2, 0.076], [0.38, 0.079], [0.5, 0.08], [0.62, 0.079], [0.8, 0.075], [1, 0.069]]) { const c = add(A, mul(fr.Y, t * Lb)); rings2.push(phs.map((ph) => { const k = 1 + 0.07 * Math.max(0, Math.cos(ph)) * Math.sin(PI * t) + 0.05 * Math.sin(4 * ph + t * 9) * Math.sin(PI * t); return place(c, fr, Math.sin(ph) * r * k, Math.cos(ph) * r * k); })); }
    parts.elbow.loft(WOOL, rings2, { uv: BOX, capStart: true, capEnd: true, crease: 44 }); }
  // the forearm's sleeve and its great turned-back cuff
  const fcrease = (t, ph) => 0.004 * Math.cos(4 * ph + 2) * smooth(0.5, 0, t) + 0.0028 * (0.5 + 0.5 * Math.cos(7 * ph + t * 6)) * smooth(0, 0.3, t);
  foldTube(parts.fore, WOOL, add(El, mul(dF, -0.005)), add(Wr, mul(dF, -0.17)), out, [[0, 0.073, 0.07], [0.4, 0.071, 0.068], [1, 0.066, 0.063]], fcrease, { N: 30 });
  { const fr = limbFrame(dF, out), at = (dy, a, b, ph) => { const c = add(Wr, mul(dF, dy)), q = secPt(ph, a, b, 2.1); return place(c, fr, q[0], q[1]); }, phs = angles(36);
    const prof = [[-0.226, 0.068, 0.065], [-0.222, 0.086, 0.082], [-0.212, 0.093, 0.089], [-0.14, 0.095, 0.091], [-0.06, 0.097, 0.093], [-0.028, 0.094, 0.09], [-0.018, 0.084, 0.081], [-0.03, 0.074, 0.071], [-0.1, 0.07, 0.067]];
    parts.fore.loft(FAC, prof.map(([dy, a, b]) => phs.map((ph) => at(dy, a, b, ph + 0.05 * Math.sin(5 * ph)))), { uv: BOX, closed: true, capStart: true, capEnd: true, crease: 34 });
    const ring = (dy, a, b) => phs.map((ph) => at(dy, a, b, ph)), rn = (dy) => phs.map((ph) => place([0, 0, 0], fr, Math.sin(ph), Math.cos(ph)));
    lace(parts.fore, ring(-0.207, 0.0955, 0.0915), rn(), 0.0034, { loop: true, cordAt: 2.8 });
    lace(parts.fore, ring(-0.03, 0.097, 0.093), rn(), 0.0028, { loop: true, cord: false });
    // three buttons up the outside of the cuff, a lace between them
    for (const dy of [-0.18, -0.13, -0.08]) { const ph = 0.05, p = at(dy, 0.097, 0.093, ph), n = norm(place([0, 0, 0], fr, Math.sin(ph), Math.cos(ph))); button(parts.fore, p, n, 0.0105, dF); }
    // the gauntlet's cuff of plate coming out of it, its lip rolled in brass
    limbTube(parts.fore, PL, 20, add(Wr, mul(dF, -0.075)), add(Wr, mul(dF, 0.014)), out, [[0, 0.058, 0.055, 2.1], [0.3, 0.061, 0.058, 2.1], [0.85, 0.064, 0.061, 2.1], [1, 0.05, 0.046, 2.1]], { crease: 26 });
    lace(parts.fore, ring(0.008, 0.0645, 0.0615), rn(), 0.0028, { loop: true, cord: false });
    weed(parts.fore, at(-0.2, 0.1, 0.096, 2.6), 0.08 + 0.06 * rnd(), 0.007, rnd);
  }
}

/* ───────────────────────────── legs: cuisses and poleyns, sea-boots ───────────────────────────── */

function boots(leg, info, rnd) {
  const { Kn, An, front, yaw } = info;
  // the shaft: black wet leather from under the knee to the ankle, creased over the instep
  const A = [Kn[0], Kn[1] - 0.04, Kn[2]], B = [An[0], An[1] + 0.012, An[2]];
  foldTube(leg.shin, BOOT, A, B, front, [[0, 0.073, 0.079], [0.22, 0.072, 0.08], [0.5, 0.064, 0.07], [0.82, 0.055, 0.061], [0.93, 0.057, 0.063], [1, 0.062, 0.068]],
    (t, ph) => smooth(0.7, 0.98, t) * 0.0032 * Math.cos(11 * t + ph * 2) + 0.0018 * Math.sin(5 * ph + 1.2), { N: 26 });
  // the bucket top: a wide funnel round the knee, cut low behind it, its edge turned down
  { const fr = limbFrame(sub(B, A), front), top = (ph) => 0.03 * Math.max(0, Math.cos(ph)) ** 1.4 - 0.05 * Math.max(0, -Math.cos(ph)) ** 0.8 + 0.012;
    const f = (u, v) => { const ph = u * TAU, y = mix(-0.1, top(ph), v), r = mix(0.077, 0.114, smooth(0, 1, v) ** 1.3) * (1 + 0.04 * Math.sin(6 * ph + 1)), q = secPt(ph, r * 0.97, r, 2.1); return place(add(A, mul(fr.Y, -y)), fr, q[0], q[1]); };
    shell(leg.shin, BOOT, 32, 5, f, 0.0075, { crease: 40 });
    const lip = [], ln = []; for (let i = 0; i < 32; i++) { const u = i / 32, p = f(u, 1), q = f(u, 0.92); lip.push(p); ln.push(norm(sub(p, q))); } bead(leg.shin, BOOT, lip, ln, 0.0062, { loop: true, seg: 6 });
    // salt dried white on the leather: a few barnacles where it has stood in the sea
    crust(leg.shin, (u, v) => { const ph = mix(-0.8, 0.9, u), t = mix(0.55, 0.86, v), c = add(A, mul(fr.Y, t * len(sub(B, A)))), q = secPt(ph, 0.064, 0.07, 2.1); return { p: place(c, fr, q[0], q[1]), n: norm(place([0, 0, 0], fr, Math.sin(ph), Math.cos(ph))) }; }, 5, 0.0045, 0.009, rnd); }
  // the spur-leather round the ankle, its buckle, and the spur
  { const fr = limbFrame(sub(B, A), front), c = add(An, [0, 0.03, 0]), phs = angles(24), ring = (dy, r) => phs.map((ph) => { const q = secPt(ph, r, r * 1.08, 2.1); return place(add(c, [0, dy, 0]), fr, q[0], q[1]); });
    leg.foot.loft(HIDE, [ring(-0.008, 0.06), ring(-0.007, 0.065), ring(0.007, 0.065), ring(0.008, 0.06)], { uv: BOX, capStart: true, capEnd: true, crease: 40 });
    const bp = place(c, fr, 0.066, 0.01); leg.foot.box(BR, add(bp, [-0.004, -0.011, -0.011]), add(bp, [0.004, 0.011, 0.011]), { ch: 0.002 });
    const back = [-Math.sin(yaw), 0, -Math.cos(yaw)], sc = [An[0] + back[0] * 0.08, 0.06, An[2] + back[2] * 0.08], sd = norm([back[0], 0.15, back[2]]);
    bentTube(leg.foot, BR, 6, [add(sc, mul(sd, -0.012)), add(sc, mul(sd, 0.03))], () => [0.0042, 0.0042, 2], [0, 1, 0]);
    const rc = add(sc, mul(sd, 0.04)), ax = norm(cross(sd, [0, 1, 0])), ya = norm(cross(ax, sd)), star = [];
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, r = k % 2 ? 0.006 : 0.0135; star.push([Math.cos(a) * r, Math.sin(a) * r]); }
    leg.foot.add(new Mesh().extrude(BR, star, [], -0.0014, 0.0014, { crease: 20 }), basis(sd, ya, ax, rc)); }
  // the foot of the boot: square-toed, a thick sole and heel
  { const FP = lin1([[-0.09, 0.044, 0.07], [-0.06, 0.054, 0.096], [-0.01, 0.058, 0.108], [0.04, 0.06, 0.088], [0.1, 0.062, 0.066], [0.16, 0.06, 0.05], [0.2, 0.058, 0.043], [0.236, 0.054, 0.036], [0.252, 0.046, 0.026]]);
    const fr = (z, off = 0) => { const [w, h] = FP(z), W = w + off, Hh = h + off, pts = [], n = 13; for (let i = 0; i < n; i++) { const a = PI * i / (n - 1), x = W * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7; pts.push([x, 0.018 + Math.max(0, Hh * Math.sin(a) ** 0.8), z]); } for (const t of [0.3, 0.7]) pts.push([-W + 2 * W * t, 0.016, z]); return pts; };
    const foot = new Mesh();
    foot.loft(BOOT, [fr(-0.092, -0.014), fr(-0.088), fr(-0.06), fr(-0.01), fr(0.04), fr(0.1), fr(0.16), fr(0.2), fr(0.236), fr(0.252), fr(0.256, -0.012)], { uv: BOX, capStart: true, capEnd: true, crease: 34 });
    // the sole and heel: a slab under it all, the heel a block
    const sole = (z) => { const w = FP(z)[0] + 0.004; return [[w, 0.018, z], [w, 0.0, z], [-w, 0.0, z], [-w, 0.018, z]]; };
    foot.loft(HIDE, [-0.094, -0.09, 0.0, 0.1, 0.2, 0.25, 0.258].map((z) => sole(z)), { uv: BOX, capStart: true, capEnd: true, crease: 30 });
    foot.box(HIDE, [-0.05, -0.004, -0.095], [0.05, 0.02, -0.035], { ch: 0.004 });
    leg.foot.add(foot, X(T(An[0], 0, An[2]), RY(yaw))); }
}

/* ───────────────────────────── the hanger and the lantern ───────────────────────────── */

/**
 * The hanger in the weapon frame, kit size: a broad curved blade of the sea, its spine (−X) bowing back as it goes, its
 * edge (+X) swelling toward a clipped point like a falchion's; a fuller along the spine; brown and pitted on the flats,
 * barnacled at its root, the edge bright. A short S of a cross, a scallop shell on each face, a grip of black shagreen
 * bound with wire, a pommel of brass. The origin is where the right hand closes.
 */
function hanger(rnd) {
  const m = new Mesh(), g0 = 0.074, y0 = g0 + 0.012, L = 0.95;
  const bow = (s) => -0.1 * s * s, lean = (s) => (0.1 - 0.012) * s;      // (lean: the blade set a little toward its edge at the hilt, so that its point comes back onto the hilt's line)
  const xb = (s) => (s < 0.8 ? -0.021 + bow(s) : mix(-0.021 + bow(0.8), bow(1) + 0.012, ((s - 0.8) / 0.2) ** 1.35));
  const xe = (s) => { const e = 0.024 + 0.066 * s ** 1.5 + bow(s); return s < 0.9 ? e : mix(0.024 + 0.066 * 0.9 ** 1.5 + bow(0.9), bow(1) + 0.012, ((s - 0.9) / 0.1) ** 1.8); };
  const th = (s) => mix(0.0078, 0.0042, s), fl = (s) => smooth(0.03, 0.09, s) * smooth(0.72, 0.6, s);
  const ring = (s) => {
    const a = xb(s), b = Math.max(a + 0.0008, xe(s)), w = b - a, t = th(s) * Math.min(1, w / 0.012), y = y0 + s * L, f = 1 - 0.38 * fl(s);
    const top = [[a, 0, 0.0], [a + 0.02 * w, 0, 0.86], [a + 0.1 * w, 0, 1], [a + 0.18 * w, 0, f], [a + 0.32 * w, 0, f], [a + 0.42 * w, 0, 0.96], [a + 0.7 * w, 0, 0.64], [b, 0, 0.0]];
    const pts = top.map(([x, , k]) => [x + lean(s), y, t * k]); const bot = top.slice(1, -1).reverse().map(([x, , k]) => [x + lean(s), y, -t * k]);
    return [...pts, ...bot];
  };
  const ss = [0, 0.02, 0.05, 0.09, 0.14, 0.2, 0.27, 0.34, 0.42, 0.5, 0.58, 0.64, 0.7, 0.76, 0.8, 0.84, 0.88, 0.91, 0.94, 0.965, 0.985, 1];
  m.loft(BL, ss.map(ring), { uv: BOX, capStart: true, capEnd: true, crease: 16 });
  // barnacles at its root, on both flats
  for (const sz of [1, -1]) crust(m, (u, v) => { const s = mix(0.02, 0.16, v), x = mix(xb(s) + 0.005, xb(s) + 0.022, u) + lean(s); return { p: [x, y0 + s * L, sz * th(s) * 0.9], n: [0, 0, sz] }; }, sz > 0 ? 5 : 3, 0.0032, 0.0065, rnd);
  // the cross: a short S — the fore quillon curling toward the blade, the back one toward the pommel, a knob on each end
  { const pts = []; for (let i = 0; i <= 12; i++) { const x = mix(-0.078, 0.088, i / 12), y = g0 + 0.006 + (x > 0 ? 0.03 * (x / 0.088) ** 2.4 : -0.026 * (-x / 0.078) ** 2.4); pts.push([x, y, 0]); }
    bentTube(m, BR, 8, pts, (t) => { const r = 0.0068 + 0.0022 * Math.sin(PI * t) * 0 + 0.0016 * Math.cos(t * TAU * 5) ** 2; return [r, r, 2]; }, [0, 0, 1], { crease: 40 });
    for (const p of [pts[0], pts[12]]) m.add(new Mesh().lathe(BR, [[0, -0.011], [0.0075, -0.009], [0.0105, -0.002], [0.009, 0.006], [0, 0.011]], { seg: 10, uv: BOX, crease: 40 }), T(p[0], p[1], p[2]));
    m.box(BR, [-0.024, g0 - 0.004, -0.014], [0.026, g0 + 0.016, 0.014], { ch: 0.004 }); }
  // a scallop shell on each face of the guard, dished toward the hand
  for (const sz of [1, -1]) {
    const c = [0.004, g0 + 0.004, sz * 0.012], f = (u, v) => { const a = mix(-1.3, 1.3, u), rr = 0.043 * v * (1 + 0.05 * Math.cos(13 * a)), rib = 0.0022 * (0.5 + 0.5 * Math.cos(13 * a)) * v; return [c[0] + Math.sin(a) * rr, c[1] + 0.004 - 0.012 * v * v - Math.cos(a) * rr * 0.12, c[2] + sz * (0.004 + 0.018 * v + rib) * (1 - 0.3 * Math.cos(a) ** 2 * v)]; };
    const sh = shell(m, BR, 22, 4, f, 0.0022, { crease: 40, flip: sz < 0 });
    const edge = []; for (let i = 0; i <= 22; i++) edge.push(sh.P[4 * sh.w + i]); bead(m, BR, edge, edge.map((p) => norm([p[0] - c[0], 0, sz])), 0.0018, { seg: 4 });
  }
  // the grip: black shagreen bound with a brass wire that winds down it, a ferrule at each end
  { const y1 = g0 - 0.004, ya = -0.064, n = 60, prof = [[0, ya]]; for (let i = 0; i <= n; i++) { const t = i / n; prof.push([0.0172 * (0.93 + 0.11 * Math.sin(PI * t) ** 0.8), mix(ya, y1, t)]); } prof.push([0, y1]);
    m.add(new Mesh().lathe(HIDE, prof, { seg: 12, uv: BOX, crease: 50 }).deform((q) => [q[0], q[1], q[2] * 0.86]));
    const hx = []; for (let i = 0; i <= 140; i++) { const t = i / 140, y = mix(ya + 0.006, y1 - 0.006, t), a = t * TAU * 11, r = 0.0172 * (0.93 + 0.11 * Math.sin(PI * t) ** 0.8) + 0.0007; hx.push([Math.cos(a) * r, y, Math.sin(a) * r * 0.86]); }
    bead(m, LACE, hx, hx.map((p) => norm([p[0], 0, p[2]])), 0.00105, { seg: 4 });
    for (const [y, r] of [[y1 - 0.003, 0.0192], [ya + 0.002, 0.019]]) m.add(new Mesh().lathe(BR, [[r - 0.003, -0.0055], [r + 0.0012, -0.0045], [r + 0.0024, 0], [r + 0.0012, 0.0045], [r - 0.003, 0.0055]], { seg: 14, uv: BOX, crease: 30 }).deform((q) => [q[0], q[1], q[2] * 0.88]), T(0, y, 0)); }
  // the pommel: a cap of brass, fluted like a shell, with a button
  { const p = [[0, -0.066], [0.016, -0.066], [0.019, -0.07], [0.022, -0.08], [0.023, -0.09], [0.02, -0.1], [0.013, -0.107], [0.0065, -0.11], [0.0068, -0.114], [0.004, -0.118], [0, -0.119]];
    m.add(new Mesh().lathe(BR, p.slice().reverse().map(([r, y]) => [r, y]), { seg: 24, uv: BOX, crease: 34 }).deform((q) => { const a = Math.atan2(q[2], q[0]), k = 1 + 0.07 * Math.cos(10 * a) * smooth(-0.07, -0.085, q[1]) * smooth(-0.112, -0.1, q[1]); return [q[0] * k, q[1], q[2] * k * 0.9]; })); }
  return { mesh: m, info: { length: +(y0 + L).toFixed(4), guard: g0, pommel: 0.119, grip2: 0.1 } };
}

/**
 * The ship's lantern, in the LEFT hand's frame at kit size: a handle wound in tarred rope through the fist (along X), a
 * ring above the thumb, and below the little finger the lantern — a pierced hood, a hexagonal cage of brass with its guard
 * wires, four panes of green glass (two are broken out), and in it the sea-fire. Returns {mesh, mouth (its foot), axis, radius, length}.
 */
function lantern(grip, rnd) {
  const b = new Mesh(), R = 0.07, yT = -0.152, yB = -0.338;                         // built upright: the handle up the Y axis through the fist's centre, the lantern below
  // the handle: a brass rod wound with tarred rope, a ferrule at each end, a ring above
  b.lathe(BR, [[0, -0.078], [0.0118, -0.078], [0.0118, 0.078], [0, 0.078]], { seg: 10, uv: BOX });
  { const hx = []; for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * TAU * 14; hx.push([Math.cos(a) * 0.0145, mix(-0.064, 0.064, t), Math.sin(a) * 0.0145]); } bead(b, ROPE, hx, hx.map((p) => norm([p[0], 0, p[2]])), 0.0036, { seg: 5 }); }
  for (const y of [-0.071, 0.071]) b.add(new Mesh().lathe(BR, [[0.0105, -0.007], [0.019, -0.006], [0.021, 0], [0.019, 0.006], [0.0105, 0.007]], { seg: 14, uv: BOX, crease: 30 }), T(0, y, 0));
  torus(b, BR, [0, 0.112, 0], [1, 0, 0], [0, 1, 0], 0.03, [[0.0055, -0.0055], [0.0055, 0.0055], [-0.0055, 0.0055], [-0.0055, -0.0055]], 20, { crease: 50 });
  b.lathe(BR, [[0, 0.077], [0.012, 0.077], [0.009, 0.083], [0.006, 0.084], [0, 0.084]], { seg: 10, uv: BOX });
  // the hood: a chimney, a ring of louvres, a dome down to the cage
  b.lathe(BR, [[0, -0.082], [0.016, -0.082], [0.02, -0.088], [0.02, -0.098], [0.03, -0.1], [0.032, -0.104], [0.026, -0.106], [0.04, -0.118], [0.056, -0.13], [0.068, -0.142], [0.074, -0.149], [0.077, -0.152], [0.072, -0.156], [0, -0.156]].reverse(), { seg: 24, uv: BOX, crease: 34 });
  for (let k = 0; k < 12; k++) { const a = (k + 0.5) / 12 * TAU, o = [Math.cos(a), 0, Math.sin(a)], t = [-Math.sin(a), 0, Math.cos(a)], c = add([0, -0.124, 0], mul(o, 0.052)); b.add(new Mesh().box(BR, [-0.0085, -0.004, -0.0015], [0.0085, 0.004, 0.0015], {}), X(basis(t, norm([o[0] * 0.6, 1, o[2] * 0.6]), cross(t, norm([o[0] * 0.6, 1, o[2] * 0.6])), add(c, mul(o, 0.006))), RX(-0.6))); }
  // the cage: six posts of brass, a band above and below, the guard wires; four panes; two broken out (shards in their corners)
  const corner = (k, r = R) => { const a = k / 6 * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; };
  for (let k = 0; k < 6; k++) { const [x, z] = corner(k); b.box(BR, [x - 0.0045, yB - 0.004, z - 0.0045], [x + 0.0045, yT + 0.004, z + 0.0045], { ch: 0.0015 }); }
  for (const [y0, y1, r] of [[yT - 0.012, yT + 0.002, R + 0.006], [yB - 0.002, yB + 0.012, R + 0.006]]) b.loft(BR, [y0, y0, y1, y1].map((y, i) => Array.from({ length: 6 }, (_, k) => { const [x, z] = corner(k, i === 0 || i === 3 ? r - 0.008 : r); return [x, y, z]; })), { uv: BOX, closed: true, capStart: true, capEnd: true, crease: 30 });
  for (let k = 0; k < 6; k++) {
    const [x0, z0] = corner(k, R - 0.003), [x1, z1] = corner(k + 1, R - 0.003), P = (u, y) => [mix(x0, x1, u), y, mix(z0, z1, u)], broken = k === 1 || k === 4;
    const pane = (a, c, d) => { b.tri(GLASS, a, c, d, {}); b.tri(GLASS, a, d, c, {}); };      // glass is seen from both sides (through the broken ones)
    if (!broken) { pane(P(0, yB + 0.012), P(1, yB + 0.012), P(1, yT - 0.012)); pane(P(0, yB + 0.012), P(1, yT - 0.012), P(0, yT - 0.012)); }
    else { pane(P(0, yB + 0.012), P(0.44, yB + 0.012), P(0, yB + 0.064)); pane(P(1, yT - 0.012), P(0.6, yT - 0.012), P(1, yT - 0.07)); pane(P(1, yB + 0.012), P(0.84, yB + 0.012), P(1, yB + 0.03)); }
    // guard wires bowed out over each pane
    for (const y of [-0.205, -0.285]) { const pts = []; for (let i = 0; i <= 6; i++) { const u = i / 6, p = P(u, y), o = norm([p[0], 0, p[2]]); pts.push(add(p, mul(o, 0.009 * Math.sin(PI * u) + 0.004))); } bead(b, BR, pts, pts.map((p) => norm([p[0], 0, p[2]])), 0.0021, { seg: 4 }); }
  }
  // the foot: a moulded base, a cup in it for the fire
  b.lathe(BR, [[0, -0.37], [0.05, -0.37], [0.062, -0.366], [0.07, -0.358], [0.08, -0.352], [0.079, -0.344], [0.074, -0.34], [0.074, -0.336], [0, -0.336]], { seg: 24, uv: BOX, crease: 34 });
  b.lathe(BR, [[0, -0.336], [0.022, -0.336], [0.026, -0.33], [0.024, -0.318], [0.017, -0.316], [0, -0.32]], { seg: 14, uv: BOX, crease: 34 });
  // the sea-fire: a tall cold flame with a second tongue beside it
  b.lathe(FIRE, [[0, -0.322], [0.012, -0.318], [0.026, -0.296], [0.031, -0.27], [0.027, -0.242], [0.017, -0.214], [0.008, -0.192], [0, -0.17]], { seg: 14, uv: BOX, crease: 60 });
  b.add(new Mesh().lathe(FIRE, [[0, -0.31], [0.01, -0.3], [0.014, -0.278], [0.009, -0.25], [0, -0.228]], { seg: 10, uv: BOX, crease: 60 }), X(T(0.018, 0, 0.01), RZ(-0.25)));
  // the sea's work on it: barnacles on the foot and the hood, weed from the foot
  crust(b, (u, v) => { const a = u * TAU, y = mix(-0.368, -0.346, v); return { p: [Math.cos(a) * 0.076, y, Math.sin(a) * 0.076], n: norm([Math.cos(a), 0.3, Math.sin(a)]) }; }, 9, 0.004, 0.0085, rnd);
  crust(b, (u, v) => { const a = mix(0.6, 2.4, u), r = mix(0.05, 0.07, v), y = mix(-0.128, -0.146, v); return { p: [Math.cos(a) * r, y, Math.sin(a) * r], n: norm([Math.cos(a), 0.8, Math.sin(a)]) }; }, 6, 0.0035, 0.007, rnd);
  weed(b, [0.06, -0.37, 0.02], 0.14, 0.008, rnd); weed(b, [-0.04, -0.37, -0.05], 0.09, 0.007, rnd);
  // into the hand: the handle along X, the lantern toward −X
  const M = X(T(...grip), RZ(-PI / 2));
  return { mesh: new Mesh().add(b, M), mouth: add(grip, [-0.37, 0, 0]), axis: [-1, 0, 0], radius: 0.08, length: 0.37 };
}

/* ───────────────────────────── the rig ───────────────────────────── */

const KSH = [0.232, 1.558, -0.005];
const J = { hips: [0, 0.96 * LEG_Y, 0], waist: [0, WAIST_Y, 0.004], neck: [0, NECK_Y, 0.004], shL: chest(KSH) };
J.hipL = [0.094 * LEG_XZ, 0.96 * LEG_Y, 0]; J.knL = [0.122 * LEG_XZ, 0.515 * LEG_Y, 0.014 * LEG_XZ]; J.anL = [0.146 * LEG_XZ, 0.098 * LEG_Y, -0.012 * LEG_XZ];
const UPPER = 0.305 * ARM, FORE = 0.262 * ARM;
J.wrL = add(J.shL, mul(norm([0.17, -1, 0.15]), 0.558 * ARM));
J.elL = ik2(J.shL, J.wrL, UPPER, FORE, [0.3, 0.05, -1]);
const mirror = (p) => [-p[0], p[1], p[2]];
for (const k of ['sh', 'el', 'wr', 'hip', 'kn', 'an']) J[k + 'R'] = mirror(J[k + 'L']);
const frameOf = (pivot, child, bend) => { const Y = norm(sub(child, pivot)), Z = norm(sub(bend, mul(Y, dot(bend, Y)))), Xa = cross(Y, Z); return [Xa[0], Y[0], Z[0], Xa[1], Y[1], Z[1], Xa[2], Y[2], Z[2]]; };

/** Build the admiral. Returns { parts: {name: Mesh (kit size, pivot at the origin)}, rig (kit size), J, clothMats, scale }. */
export function foeRig() {
  const parts = {}, put = (name, mesh, pivot) => { parts[name] = pivot ? mesh.transform(T(-pivot[0], -pivot[1], -pivot[2])) : mesh; };
  const R = (s) => RNG(s);

  // ── pelvis: the coat's stiff skirts, the sash and the belt, fauld and tassets
  const pel = new Mesh(); hips(pel, R(11)); put('pelvis', pel, J.hips);
  // ── torso: breastplate, gorget, the coat with its lapels and collar, the chain
  const tk = new Mesh(); breastplate(tk, R(21)); gorget(tk); coatBody(tk, R(22)); put('torso', tk, J.waist);
  // ── head
  const helm = new Mesh().add(admHelm(R(31)), X(T(...J.neck), RX(4 * D), T(0, 0.002, 0), S(HELM))); put('head', helm, J.neck);
  // ── arms (the +X side, then its mirror)
  const armL = { upper: new Mesh(), elbow: new Mesh(), fore: new Mesh() }, armR = { upper: new Mesh(), elbow: new Mesh(), fore: new Mesh() };
  sleeves(J.shL, J.elL, J.wrL, armL, R(41)); sleeves(J.shL, J.elL, J.wrL, armR, R(42));
  const paulL = pauldron(J.shL, J.elL, R(51)), paulR = new Mesh().add(pauldron(J.shL, J.elL, R(52)), S(-1, 1, 1));
  // ── legs: the kit's cuisse and poleyn, the admiral's own boots
  const legInfo = {}, legL = { thigh: new Mesh(), knee: new Mesh(), shin: new Mesh(), foot: new Mesh() }, scrap = { shin: new Mesh(), foot: new Mesh() };
  K.leg(PL, BR, 0, { split: { thigh: legL.thigh, knee: legL.knee, shin: scrap.shin, foot: scrap.foot }, info: legInfo });
  { const { Hp, Kn, front } = legInfo, A = lerp(Hp, Kn, 0.1), B = lerp(Hp, Kn, 0.93), dir = norm(sub(B, A));
    // a lame at the head of the cuisse, a brass line above the knee
    limbTube(legL.thigh, PL, 22, add(A, mul(dir, 0.01)), add(A, mul(dir, 0.1)), front, [[0, 0.096, 0.102, 2.1, 0.007, 0, 0.45], [0.8, 0.098, 0.104, 2.1, 0.008, 0, 0.45], [1, 0.091, 0.097, 2.1, 0.007, 0, 0.45]], { crease: 22 });
    const fr = limbFrame(dir, front), Lt = len(sub(B, A)), ring = (t, a, b) => angles(22).map((ph) => { const q = secPt(ph, a, b, 2.1, 0.007, 0, 0.45); return place(add(A, mul(fr.Y, t * Lt)), fr, q[0], q[1]); });
    const r1 = ring(0.88, 0.0745, 0.0785); bead(legL.thigh, BR, r1, r1.map((p) => norm(sub(p, add(A, mul(fr.Y, 0.88 * Lt))))), 0.0018, { loop: true, seg: 4 });
    boots(legL, legInfo, R(61)); }
  const legM = S(LEG_XZ, LEG_Y, LEG_XZ);
  for (const k of ['thigh', 'knee', 'shin', 'foot']) legL[k].transform(legM);
  const legR = { thigh: new Mesh().add(legL.thigh, S(-1, 1, 1)), knee: new Mesh().add(legL.knee, S(-1, 1, 1)), shin: new Mesh().add(legL.shin, S(-1, 1, 1)), foot: new Mesh().add(legL.foot, S(-1, 1, 1)) };
  // a crust on the left knee: it knelt on the bottom of the sea
  { const rnd = R(62), Kn = mul(legInfo.Kn, 1); crust(legL.knee, (u, v) => { const a = mix(-0.4, 1.2, u), y = mix(-0.05, 0.06, v); return { p: [Kn[0] * LEG_XZ + Math.sin(a) * 0.084, Kn[1] + y, Kn[2] * LEG_XZ + 0.008 + Math.cos(a) * 0.088], n: norm([Math.sin(a), 0.1, Math.cos(a)]) }; }, 7, 0.0045, 0.009, rnd); }

  put('pauldronL', paulL, J.shL); put('pauldronR', paulR, J.shR);
  const mir = (mesh) => new Mesh().add(mesh, S(-1, 1, 1));
  for (const [nm, piv] of [['upper', 'sh'], ['elbow', 'el'], ['fore', 'el']]) { put(nm + 'R', mir(armR[nm]), J[piv + 'R']); put(nm + 'L', armL[nm], J[piv + 'L']); }
  for (const [nm, piv] of [['thigh', 'hip'], ['knee', 'kn'], ['shin', 'kn'], ['foot', 'an']]) { put(nm + 'R', legR[nm], J[piv + 'R']); put(nm + 'L', legL[nm], J[piv + 'L']); }
  // ── gauntlets: the pilgrim's pattern of fingered plate, sea-eaten, big
  const hand = (side) => gripHand(side).remat({ gauntsteel: PL, gauntbrass: BR, gauntleather: HIDE }).transform(S(HAND));
  put('handL', hand('L')); put('handR', hand('R'));
  const GRIP = mul(VM_GRIP, HAND);
  // ── the hanger; the lantern; the ends of the sash
  const hg = hanger(R(71)); put('weapon', hg.mesh);
  const ln = lantern(GRIP, R(72)); put('offhand', ln.mesh);
  const se = sashEnds(); put('sash', se.mesh);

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
  ].map((p) => ({ ...p, mesh: 'admiral/' + p.name }));
  const top = (name) => { const q = list.find((e) => e.name === name); return parts[name].bounds().hi[1] + J[q.pivot][1]; };
  const rel = (p, piv) => sub(p, piv), r4 = (v) => v.map((x) => +x.toFixed(4));

  // where the cloth hangs: the coat's skirts, from the lower edge of their stiff tops — behind, from hip to hip (`cape`: it
  // hangs away from the body behind); before, a quarter on each side from the side seam to the open front edge
  const anchorAt = (deg) => rel(K.hipPt(deg * D, Y_SKIRT + 0.012, hipOff(0, Y_SKIRT) + 0.006), J.hips);
  const span = (a, b, n) => Array.from({ length: n }, (_, i) => anchorAt(mix(a, b, i / (n - 1))));
  const SK = 'admskirt', LONG = Y_SKIRT - 0.015;
  const cloth = {
    cape: { part: 'pelvis', mat: SK, cols: 15, rows: 16, length: LONG, width: 1.4, anchors: span(98, 262, 13) },
    skirtL: { part: 'pelvis', mat: SK, cols: 7, rows: 16, length: LONG - 0.03, width: 0.54, anchors: span(26, 104, 7) },
    skirtR: { part: 'pelvis', mat: SK, cols: 7, rows: 16, length: LONG - 0.03, width: 0.54, anchors: span(-26, -104, 7) },
  };
  const rig = {
    scale: 1, height: top('head'), heightAll: Math.max(top('head'), top('torso')),
    joints: Object.fromEntries(['hips', 'waist', 'neck', 'shR', 'shL', 'elR', 'elL', 'wrR', 'wrL', 'hipR', 'hipL', 'knR', 'knL', 'anR', 'anL'].map((k) => [k, J[k]])),
    len: { upper: UPPER, fore: FORE, thigh: len(sub(J.knL, J.hipL)), shin: len(sub(J.anL, J.knL)), ankle: J.anL[1], footLen: (legInfo.heel + legInfo.toe) * LEG_XZ, footHeel: legInfo.heel * LEG_XZ },
    frames, parts: list,
    footYaw: { L: legInfo.yaw, R: -legInfo.yaw },
    hand: { grip: GRIP, axis: [-1, 0, 0], axisR: [-1, 0, 0], axisL: [1, 0, 0], knuckle: [0, 1, 0], back: [0, 0, 1], curls: [56, 64, 69] },
    weapon: hg.info,
    cloth,
    dangles: [{ name: 'sash', mesh: 'admiral/sash', part: 'pelvis', pivot: rel(K.hipPt(52 * D, 1.01, 0.082), J.hips), length: se.length }],
    // what the left hand carries, in the left hand's frame, ALREADY at the size the asset is built at (× SCALE: the exporter
    // and the runtime's rig scale nothing here). mouth: the foot of the lantern (a blow with it strikes from there, a ring of
    // sea-fire goes out from there); axis: from the fist toward it; radius: of the cage; grip: where the fist closes.
    offhand: { kind: 'lantern', mouth: r4(mul(ln.mouth, SCALE)), axis: ln.axis, radius: +(ln.radius * SCALE).toFixed(4), grip: r4(mul(GRIP, SCALE)), length: +(ln.length * SCALE).toFixed(4), scale: SCALE },
  };
  return { parts, rig, J, clothMats: [SK], scale: SCALE };
}
