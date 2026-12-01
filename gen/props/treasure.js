// What the road pays out: a coffer that is opened, and a purse that is picked up.
//
// The coffer is one of the citadel's reliquary chests: dark oak on four corner posts that are also its feet, its front one
// broad plank carved with a blind arcade of trefoil-headed lancets; a lid like a low hipped roof, bound by three iron
// straps — the outer two are its hinges and end on the front slope in a leaf between two scrolls, the middle one comes
// down as the hasp into a box lock whose face carries the city's charge, the bell within its ring, in latten, with a
// latten quatrefoil nailed on under it. Ring handles on quatrefoil plates at the ends, a bail on the roof, iron shoes
// on the feet, latten studs. Inside it is lined with oxblood hide and full of coin: a dark mass of it (`chest_bed`) and,
// lying on that, the coins that show (`chest_glow`), which give a little light of their own — the game brings that
// material's `uEmit` up from nothing as the lid lifts.
//
// The purse is a hide pouch drawn shut with a cord and let fall: slumped to one side, its neck gathered into a frill, the
// cord's ends lying loose, and a few coins got out of it onto the ground (each lot of them the top of a column that goes
// 2 cm down, so that uneven paving neither swallows them nor leaves them in the air).
//
// Frames. `chest_body` and `purse`: the origin on the ground at the middle of the footprint, +Y up, +Z the front (the
// lock). `chest_lid`: the origin ON THE HINGE AXIS, which runs along X through HINGE (in the body's frame); closed is no
// rotation, and it opens by turning about X by a NEGATIVE angle (the front edge rises and goes back): −105° is "open".
// Nothing of the lid enters the body anywhere from 0° to −180° (checked vertex by vertex); at −105° it stands 0.99 m high
// and reaches 0.27 m behind the back, so a coffer set against a wall wants that much room or a smaller angle (−80°: 0.13 m).
// Sizes are true (metres): nothing here is scaled afterwards.
//
//   node gen/props/preview.js [chest|open|swing|lid|body|detail|inside|eye|purse|count]   offline sheets (TALLY=1: where the triangles go)
//   node gen/props/build.js                                                             → public/assets/props/treasure.bin + .json
//   tools/session.sh 9566 '' 'node gen/props/shots.js --studio'                         stills in the engine + studio sheets
import { Mesh, F_UV } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, mix, clamp, smooth, RNG, T, S, RX, RY, RZ, X, basis, PI, TAU, DEG } from '../lib/math.js';
import { BOX, spline1, bentTube, bead } from '../kit/statue-lib.js';
import { inset, trefoilOutline, foilOutline, tube, ring, alignY } from '../kit/props-util.js';

const OAK = 'chest_oak', IRON = 'chest_iron', LAT = 'chest_latten', LINE = 'chest_lining', GLOW = 'chest_glow', BED = 'chest_bed', DARK = 'dark';
const HIDE = 'purse_hide', CORD = 'purse_cord', GOLD = 'purse_gold';

// ───────────────────────────── measures ─────────────────────────────
export const W = 0.95, D = 0.55, H = 0.6;
const HX = W / 2, HZ = D / 2, FOOT = 0.07, RIM = 0.43;        // the carcase stands from FOOT to RIM on its posts
const POST = 0.058, SET = 0.005, BT = 0.022;                   // corner posts; the boards sit SET inside the posts' faces
const ZF = HZ - SET, XF = HX - SET, PX = HX - POST, PZ = HZ - POST;
/** The hinge axis (along X) in the body's frame: just behind the top of the back. */
export const HINGE = [0, RIM, -(HZ + 0.012)];
export const OPEN = 105;                                       // degrees it is meant to stand open at
// the lid in its own frame: y from the rim, z from the hinge axis
const OV = 0.006, RAIL = 0.04, RISE = 0.1, RUN = 0.125, RT = 0.02, TOPT = 0.016;
const LZB = -HZ - HINGE[2], LZF = HZ + OV - HINGE[2], LX = HX + OV, TOP = RAIL + RISE;
const SX = 0.27;                                               // where the two hinge straps run
const nBS = norm([0, RUN, -RISE]), nFS = norm([0, RUN, RISE]);  // the back and front slopes of the roof

// ───────────────────────────── helpers ─────────────────────────────
const TALLY = typeof process !== 'undefined' && process.env.TALLY, tally = (m, tag) => { if (!TALLY) return; m._n = m._n || 0; console.log('   ', tag.padEnd(22), String(m.triCount - m._n).padStart(6)); m._n = m.triCount; };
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
/** Timber: v runs along the grain (axis 0 | 1 | 2), u across it in the face; (ku, kv) moves each piece to its own place in the wood. */
const grain = (axis, ku = 0, kv = 0) => (p, n) => { const a = (axis + 1) % 3, b = (axis + 2) % 3; return [(Math.abs(n[a]) < Math.abs(n[b]) ? p[a] : p[b]) + ku, p[axis] + kv]; };
const timber = (m, q, axis, tint, rnd) => m.add(tintAll(uvMap(q, grain(axis, rnd() * 0.3, rnd() * 0.6)), tint));
/** A flat four-cornered face (a, b, c, d counter-clockwise seen from outside) cut into about L-sized cells, so that the dirt baked into its corners has somewhere to live. */
function panel(q, mat, a, b, c, d, L = 0.1) {
  const nu = Math.max(1, Math.round(Math.max(len(sub(b, a)), len(sub(c, d))) / L)), nv = Math.max(1, Math.round(Math.max(len(sub(d, a)), len(sub(c, b))) / L));
  return q.grid(mat, nu, nv, (u, v) => lerp(lerp(a, b, u), lerp(d, c, u), v), {});
}
/**
 * The show face of a board with its two long arrises eased: a (one end of its lower edge), along (to the other end), up
 * (across it), out (the way it faces).
 */
function boardFace(a, along, up, out, ch = 0.003, L = 0.1) {
  const q = new Mesh(), k = ch / len(up), P = (s, t, d) => add(add(add(a, mul(along, s)), mul(up, t)), mul(out, d));
  panel(q, OAK, P(0, 0, -ch), P(1, 0, -ch), P(1, k, 0), P(0, k, 0), L); panel(q, OAK, P(0, k, 0), P(1, k, 0), P(1, 1 - k, 0), P(0, 1 - k, 0), L); panel(q, OAK, P(0, 1 - k, 0), P(1, 1 - k, 0), P(1, 1, -ch), P(0, 1, -ch), L);
  return q;
}
/** A head standing on a surface at p (outward normal n): rings [radius, height] as fractions of r and h, closed over the last. */
function head(m, mat, p, n, r, h, seg, prof, a0 = 0) {
  n = norm(n); let x = cross(n, [0, 1, 0]); if (len(x) < 1e-3) x = cross(n, [1, 0, 0]); x = norm(x); const z = cross(x, n);
  m.loft(mat, prof.map(([rr, hh]) => Array.from({ length: seg }, (_, k) => { const a = a0 + k / seg * TAU, c = Math.cos(a) * r * rr, s = Math.sin(a) * r * rr; return [p[0] + x[0] * c + z[0] * s + n[0] * h * hh, p[1] + x[1] * c + z[1] * s + n[1] * h * hh, p[2] + x[2] * c + z[2] * s + n[2] * h * hh]; })), { uv: BOX, capEnd: true, crease: 62 });
}
/** A nail with a four-sided head. */
const nail = (m, mat, p, n, r = 0.0075, h = 0.0062) => head(m, mat, p, n, r, h, 4, [[1, -0.2], [1, 0.25], [0.16, 1]], PI / 4);
/** A round-headed stud (six facets: forged, not turned). */
const stud = (m, mat, p, n, r = 0.0085) => head(m, mat, p, n, r, r * 0.8, 6, [[1, -0.3], [0.96, 0.24], [0.52, 0.88]]);
/** A flat plate cut fine enough that only its arrises are rubbed bright (wear is baked per vertex). Built in XY, show face +Z; M places it. */
const plate = (m, mat, outer, holes, z0, z1, L = 0.018, o = {}, M = null) => m.add(new Mesh().extrude(mat, outer, holes, z0, z1, { crease: 30, ...o }).subdivide(L), M);
/** A ring about centre c in the plane of unit vectors Xa, Ya; prof: its section [[radial, axial], …]. */
function torus(m, mat, c, Xa, Ya, R, prof, seg = 20, o = {}) {
  const Za = cross(Xa, Ya), fr = [];
  for (let i = 0; i < seg; i++) { const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a), k = o.swell ? o.swell(a) : 1; fr.push({ p: add(c, add(mul(Xa, ca * R), mul(Ya, sa * R))), n: mul(norm(add(mul(Xa, ca), mul(Ya, sa))), k), b: mul(Za, k) }); }
  m.sweep(mat, prof, fr, { closed: true, loop: true, uv: BOX, crease: o.crease ?? 40 });
}
const NGON = (n, r, a0 = 0) => Array.from({ length: n }, (_, k) => { const a = a0 + (k + 0.5) / n * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; });
/**
 * An iron strap laid over the facets of a surface. pts: the corners of its centre line, ON the surface; nrm[i]: the outward
 * normal of the facet between pts[i] and pts[i + 1]; lat: the direction across it; hw: half width (number or function of
 * the fraction along it); h: how proud it stands. Mitred at the corners, bevelled on both arrises, cut every `step`.
 */
function strap(m, mat, pts, nrm, lat, hw, h, o = {}) {
  const sink = o.sink ?? 0.002, step = o.step ?? 0.045, hwf = typeof hw === 'function' ? hw : () => hw, acc = [0], V = []; let L = 0;
  for (let i = 1; i < pts.length; i++) { L += len(sub(pts[i], pts[i - 1])); acc.push(L); }
  for (let i = 0; i < pts.length; i++) {
    const n0 = nrm[Math.max(0, i - 1)], n1 = nrm[Math.min(nrm.length - 1, i)], nn = norm(add(n0, n1));
    V.push({ p: pts[i], n: mul(nn, 1 / Math.max(0.5, dot(nn, n1))), s: acc[i] / L });
    if (i < pts.length - 1) { const d = acc[i + 1] - acc[i], q = Math.max(1, Math.round(d / step)); for (let j = 1; j < q; j++) V.push({ p: lerp(pts[i], pts[i + 1], j / q), n: nrm[i], s: (acc[i] + d * j / q) / L }); }
  }
  const LAT_ = [-1, -0.62, 0, 0.62, 1], HG = [0.3, 1, 1, 1, 0.3];
  const rings = V.map((v) => { const w = hwf(v.s), at = (l, hh) => add(add(v.p, mul(lat, l * w)), mul(v.n, hh)); return [...LAT_.map((l, k) => at(l, h * HG[k])), at(1, -sink), at(-1, -sink)]; });
  m.loft(mat, rings, { uv: BOX, capStart: o.capStart !== false, capEnd: o.capEnd !== false, crease: o.crease ?? 28 });
  /** A point on its face at the fraction s along it, and the normal there. */
  return (s) => { let i = 0; while (i < V.length - 2 && V[i + 1].s < s) i++; const a = V[i], b = V[i + 1], t = clamp((s - a.s) / Math.max(1e-9, b.s - a.s)), n = norm(lerp(a.n, b.n, t)); return { p: add(lerp(a.p, b.p, t), mul(n, h)), n }; };
}
/**
 * The end of a strap, forged out: a leaf between two scrolls. E: where the strap stops (on the surface); t: the way it
 * was running; n: the surface's normal; k: size (1 suits a strap 33 mm wide at its end).
 */
function terminal(m, mat, E, t, n, k = 1) {
  const lat = cross(n, t), at = (u, v, w) => add(E, add(add(mul(t, u * k), mul(lat, v * k)), mul(n, w)));
  for (const sg of [1, -1]) {
    const pts = [], N = 8;
    for (let i = 0; i <= N; i++) { const q = i / N, th = q * 1.62 * PI, r = mix(0.0285, 0.0078, q ** 0.85); pts.push(at(-0.002 + Math.sin(th) * r, sg * (0.0355 - Math.cos(th) * r), 0.0031)); }
    bentTube(m, mat, 5, pts, (q) => [mix(0.0074, 0.0044, q) * k, 0.0027, 4], n, { crease: 40 });
  }
  plate(m, mat, [[-0.008, 0.0125], [-0.008, -0.0125], [0.02, -0.0092], [0.05, 0], [0.02, 0.0092]].map(([u, v]) => [u * k, v * k]), [], -0.001, 0.0048, 0.017, { back: false }, basis(t, lat, n, E));
}
/**
 * A coin lying at c (the middle of its under side) with its face along n. make: 0 its face only (for the ones half
 * buried), 1 with its edge, 2 with its edge eased and shut underneath (for the ones seen close, and the ones tipped up),
 * 3 its edge alone (one of a stack, under another).
 */
function coin(m, mat, c, n, r, th, seg, rnd, make = 1) {
  n = norm(n); let x = cross(n, [0, 1, 0]); if (len(x) < 1e-3) x = cross(n, [1, 0, 0]); x = norm(x); const z = cross(n, x), a0 = rnd() * TAU, tint = 96 + Math.floor(rnd() * 90);
  const at = (rr, hh) => Array.from({ length: seg }, (_, k) => { const a = a0 + k / seg * TAU, ca = Math.cos(a) * rr, sa = Math.sin(a) * rr; return [c[0] + x[0] * ca + z[0] * sa + n[0] * hh, c[1] + x[1] * ca + z[1] * sa + n[1] * hh, c[2] + x[2] * ca + z[2] * sa + n[2] * hh]; });
  const rings = make === 0 ? [at(r, th)] : make === 1 || make === 3 ? [at(r, 0), at(r, th)] : [at(r, 0), at(r, th * 0.8), at(r * 0.9, th)];
  m.add(tintAll(new Mesh().loft(mat, rings, { uv: BOX, capEnd: make !== 3, capStart: make === 2, crease: 50 }), tint));
}
/** The city's charge in half relief on a face toward +Z: a bell hanging in its ring. c: the ring's centre on the face, R: the ring. */
function badge(m, c, R, bellMat = LAT, ringMat = LAT) {
  const Rb = R * 0.6, Hb = R * 1.3, by = c[1] - R * 0.72, kz = 0.62;
  const prof = [[0.9, 0], [1, 0.035], [0.95, 0.082], [0.99, 0.096], [0.9, 0.14], [0.76, 0.25], [0.61, 0.44], [0.53, 0.63], [0.5, 0.71], [0.545, 0.732], [0.47, 0.81], [0.365, 0.905], [0, 0.958]].map(([r, y]) => [r * Rb, y * Hb]);
  const half = (mat, pr) => m.add(new Mesh().lathe(mat, [[0, pr[0][1]], ...pr], { seg: 9, a0: 0, a1: PI, uv: BOX, crease: 30 }).deform((p) => [p[0], p[1], p[2] * kz]), T(c[0], by, c[2] - 0.0006));
  half(bellMat, prof);                                                                   // the bell
  half(IRON, [[0.2, -0.2], [0.26, -0.15], [0.2, -0.08], [0.09, -0.04], [0.085, 0.01]].map(([r, y]) => [r * Rb, y * Hb]));   // its clapper, showing under the lip
  // the loop it hangs by, up to the ring
  bead(m, bellMat, [[c[0], by + Hb * 0.93, c[2] + 0.004], [c[0], c[1] + R - 0.004, c[2] + 0.005]], [[0, 0, 1], [0, 0, 1]], R * 0.07, { seg: 5 });
  torus(m, ringMat, [c[0], c[1], c[2] + R * 0.11], [1, 0, 0], [0, 1, 0], R, NGON(6, R * 0.118), 20);
}

// ───────────────────────────── the coffer's body ─────────────────────────────
function chestBody() {
  const m = new Mesh(), rnd = RNG(7391), Z = [0, 0, 1];
  // ── four posts: the corners of the carcase and its feet; the outer arris chamfered between two stops
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const CH = 0.011, ringAt_ = (y, c) => [[PX, PZ], [HX, PZ], [HX, HZ - c], [HX - c, HZ], [PX, HZ]].map(([x, z]) => [sx * x, y, sz * z]);
    const q = new Mesh().loft(OAK, [ringAt_(0, 0), ringAt_(0.105, 0), ringAt_(0.13, CH), ringAt_(RIM - 0.075, CH), ringAt_(RIM - 0.05, 0), ringAt_(RIM, 0)], { capEnd: true, crease: 30 }).subdivide(0.13);
    timber(m, q, 1, 112 + Math.floor(rnd() * 34), rnd);
    // an iron shoe on its foot
    m.box(IRON, [sx * (PX - 0.003), 0, sz * (PZ - 0.003)], [sx * (HX + 0.003), 0.03, sz * (HZ + 0.003)], { ch: 0.003, skip: 'y' });
  }
  tally(m, 'posts + shoes');
  // ── the front: one broad plank, carved — a blind arcade of lancets between the straps, a quatrefoil under the lock
  const REC = 0.007, SPLAY = 0.0035, LA = 0.022, Y0 = FOOT + 0.045, YS = RIM - 0.081, holes = [];
  const dens = (o, L = 0.09) => { const out = []; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = d > L * 1.25 ? Math.ceil(d / L) : 1; for (let j = 0; j < k; j++) out.push([mix(a[0], b[0], j / k), mix(a[1], b[1], j / k)]); } return out; };
  for (const sx of [-1, 1]) for (const cx of [0.1005, 0.1565, 0.2125, 0.326, 0.382]) holes.push(dens(trefoilOutline(LA, Y0, YS, { n: 16, point: 0.12, rt: 0.8, rise: 0.6 })).map(([x, y]) => [sx * cx + x, y]));
  { const q = new Mesh();
    q.extrude(OAK, dens([[-PX, FOOT], [PX, FOOT], [PX, RIM], [-PX, RIM]], 0.085), holes, ZF - REC, ZF, { back: false, side: false, holesBack: holes.map((h) => inset(h, SPLAY)), crease: 30 });
    for (const h of holes) q.extrude(OAK, inset(h, SPLAY), [], ZF - REC - 0.001, ZF - REC, { back: false, side: false });
    panel(q, OAK, [-PX, FOOT, ZF - BT], [PX, FOOT, ZF - BT], [PX, FOOT, ZF], [-PX, FOOT, ZF], 0.085);          // its under edge
    panel(q, OAK, [-PX, RIM, ZF], [PX, RIM, ZF], [PX, RIM, ZF - BT], [-PX, RIM, ZF - BT], 0.085);               // its upper edge: the rim
    timber(m, q, 0, 128, rnd); }
  // under the lock, a latten quatrefoil nailed on through its middle
  plate(m, LAT, foilOutline([0, 0.168], 0.035, 4, { n: 24 }), [], ZF - 0.001, ZF + 0.0032, 0.03, { back: false }); stud(m, LAT, [0, 0.168, ZF + 0.0032], Z, 0.0075);
  tally(m, 'front plank');
  // ── the back and the ends: two boards each
  const YM = (FOOT + RIM) / 2;
  for (const [y0, y1] of [[FOOT, YM], [YM, RIM]]) {
    timber(m, boardFace([PX, y0, -ZF], [-2 * PX, 0, 0], [0, y1 - y0, 0], [0, 0, -1]), 0, 108 + Math.floor(rnd() * 40), rnd);
    for (const sx of [-1, 1]) timber(m, boardFace([sx * XF, y0, sx * PZ], [0, 0, -sx * 2 * PZ], [0, y1 - y0, 0], [sx, 0, 0]), 2, 108 + Math.floor(rnd() * 40), rnd);
  }
  // the boards are nailed into the posts
  for (const sx of [-1, 1]) {
    for (const y of [FOOT + 0.05, RIM - 0.05]) nail(m, IRON, [sx * (PX - 0.016), y, ZF], Z, 0.0066, 0.0052);
    for (const y of [FOOT + 0.09, RIM - 0.09]) { nail(m, IRON, [sx * (PX - 0.016), y, -ZF], [0, 0, -1], 0.0066, 0.0052); for (const sz of [-1, 1]) nail(m, IRON, [sx * XF, y, sz * (PZ - 0.016)], [sx, 0, 0], 0.0066, 0.0052); }
  }
  // its under side (nobody sees it; it stops the light)
  m.quad(DARK, [-PX, FOOT + 0.001, -PZ], [PX, FOOT + 0.001, -PZ], [PX, FOOT + 0.001, PZ], [-PX, FOOT + 0.001, PZ], {});

  tally(m, 'board nails');
  // ── iron on the front: two straps from the foot to the rim, studded with latten
  for (const sx of [-1, 1]) {
    const at = strap(m, IRON, [[sx * SX, FOOT - 0.003, ZF], [sx * SX, RIM - 0.002, ZF]], [Z], [1, 0, 0], 0.021, 0.005);
    for (const y of [0.105, 0.2, 0.295, 0.39]) { const q = at((y - FOOT + 0.003) / (RIM - FOOT + 0.001)); stud(m, LAT, q.p, q.n, 0.0088); }
  }
  tally(m, 'front straps + studs');
  // ── the lock: an iron case standing off the plank, the hasp's slot in its top, and on its face the bell within its ring
  { const x1 = 0.064, y0 = 0.25, y1 = 0.405, z1 = ZF + 0.02, cy = 0.343;
    m.add(new Mesh().box(IRON, [-x1, y0, ZF - 0.001], [x1, y1, z1], { ch: 0.0045, skip: 'z' }).subdivide(0.045));
    m.quad(DARK, [-0.027, y1 + 0.0004, z1 - 0.0045], [0.027, y1 + 0.0004, z1 - 0.0045], [0.027, y1 + 0.0004, ZF + 0.004], [-0.027, y1 + 0.0004, ZF + 0.004], {});
    badge(m, [0, cy, z1], 0.041);
    // the keyhole, in a latten scutcheon under the ring
    const ky = y0 + 0.031, sc = [[0, -0.021], [0.012, -0.011], [0.0135, 0.008], [0.008, 0.017], [0, 0.02], [-0.008, 0.017], [-0.0135, 0.008], [-0.012, -0.011]].map(([x, y]) => [x, ky + y]);
    plate(m, LAT, sc, [], z1 - 0.0005, z1 + 0.0026, 0.02, { back: false });
    const kh = []; for (let i = 0; i <= 6; i++) { const a = (-50 + 280 * i / 6) * DEG; kh.push([0.0042 * Math.cos(a), ky + 0.006 + 0.0042 * Math.sin(a)]); } kh.push([-0.0036, ky - 0.012], [0.0036, ky - 0.012]);
    m.extrude(DARK, kh, [], z1 + 0.0026, z1 + 0.003, { back: false, side: false });
    for (const sxx of [-1, 1]) for (const yy of [y0 + 0.014, y1 - 0.014]) stud(m, LAT, [sxx * (x1 - 0.013), yy, z1], Z, 0.0058);
  }
  tally(m, 'lock + badge');
  // ── the ends: a ring to carry it by, hanging from a staple on a quatrefoil plate
  for (const sx of [-1, 1]) {
    const M = X(T(sx * XF, 0.338, 0), RY(sx * PI / 2)), py = 0.338;
    plate(m, IRON, foilOutline([0, 0], 0.047, 4, { n: 20 }), [], -0.001, 0.0042, 0.03, { back: false }, M);
    for (const [a, b] of [[0, 0.03], [0, -0.03], [0.03, 0], [-0.03, 0]]) nail(m, LAT, [sx * (XF + 0.0042), py + b, a], [sx, 0, 0], 0.0048, 0.0042);
    bentTube(m, IRON, 6, [[sx * (XF + 0.003), py, -0.014], [sx * (XF + 0.017), py, -0.013], [sx * (XF + 0.023), py, -0.006], [sx * (XF + 0.023), py, 0.006], [sx * (XF + 0.017), py, 0.013], [sx * (XF + 0.003), py, 0.014]], () => [0.0048, 0.0048, 2.6], [0, 1, 0], { crease: 40 });
    const R = 0.05; torus(m, IRON, [sx * (XF + 0.0125), py - R + 0.0065, 0], [0, 0, 1], [0, 1, 0], R, NGON(7, 0.0064), 16, { swell: (a) => 1 + 0.5 * Math.max(0, -Math.sin(a)) ** 8 });
  }
  tally(m, 'ring handles');
  // ── the back: three hinges — a leaf nailed to the boards, and the two knuckles that take the lid's pin between them
  for (const x0 of [-SX, 0, SX]) {
    const at = strap(m, IRON, [[x0, RIM - 0.004, -ZF], [x0, RIM - 0.135, -ZF]], [[0, 0, -1]], [1, 0, 0], (s) => mix(0.034, 0.02, smooth(0, 0.22, s)) * (1 - 0.8 * smooth(0.55, 1, s)), 0.005, { step: 0.03 });
    for (const s of [0.2, 0.55]) { const q = at(s); nail(m, IRON, q.p, q.n, 0.0066, 0.0056); }
    for (const sd of [-1, 1]) m.add(new Mesh().lathe(IRON, [[0, -0.0088], [0.011, -0.0088], [0.011, 0.0088], [0, 0.0088]], { seg: 8, uv: BOX, crease: 40 }), X(T(x0 + sd * 0.0257, HINGE[1], HINGE[2]), RZ(-PI / 2)));
  }

  tally(m, 'hinge leaves + knuckles');
  // ── inside: lined with hide, and full
  const IX = XF - BT - 0.001, IZ = ZF - BT - 0.001, FL = FOOT + 0.022, wall = (f) => m.grid(LINE, 6, 3, f, {});
  wall((u, v) => [mix(-PX, PX, u), mix(FL, RIM, v), -IZ]); wall((u, v) => [mix(PX, -PX, u), mix(FL, RIM, v), IZ]);
  wall((u, v) => [IX, mix(FL, RIM, v), mix(-PZ, PZ, u)]); wall((u, v) => [-IX, mix(FL, RIM, v), mix(PZ, -PZ, u)]);
  m.quad(LINE, [-IX, FL, IZ], [IX, FL, IZ], [IX, FL, -IZ], [-IX, FL, -IZ], {});
  // the rim of the ends and the back (the plank brought its own)
  timber(m, panel(new Mesh(), OAK, [-PX, RIM, -ZF + BT], [PX, RIM, -ZF + BT], [PX, RIM, -ZF], [-PX, RIM, -ZF], 0.09), 0, 120, rnd);
  for (const sx of [-1, 1]) timber(m, panel(new Mesh(), OAK, [sx * XF, RIM, sx * PZ], [sx * XF, RIM, -sx * PZ], [sx * (XF - BT), RIM, -sx * PZ], [sx * (XF - BT), RIM, sx * PZ], 0.09), 2, 120, rnd);
  tally(m, 'lining + rim');
  hoard(m, IX, IZ, rnd);
  tally(m, 'hoard');
  return m;
}
/** The coin it is full of: a heap that runs up to the middle, its top coins lying every way. All of it is the one glowing material. */
function hoard(m, hx, hz, rnd) {
  const B0 = RIM - 0.105, hgt = (x, z) => { const a = clamp(1 - (x / hx) ** 2), b = clamp(1 - (z / hz) ** 2); return B0 + 0.07 * (a * b) ** 0.7 + 0.008 * Math.sin(x * 31 + 1.3) * Math.sin(z * 37 + 0.4) + 0.006 * Math.sin(x * 67 + z * 53); };
  const nrm = (x, z) => { const e = 0.004; return norm([(hgt(x - e, z) - hgt(x + e, z)) / (2 * e), 1, (hgt(x, z - e) - hgt(x, z + e)) / (2 * e)]); };
  m.add(new Mesh().grid(BED, 14, 8, (u, v) => { const x = mix(-hx, hx, u), z = mix(hz, -hz, v); return [x, hgt(x, z) - 0.003, z]; }, {}));
  const R = 0.0195, TH = 0.0038, done = [];
  const scatter = (n, minD, make, tilt, lift) => {
    for (let i = 0, tries = 0; i < n && tries < n * 40; tries++) {
      const x = (rnd() * 2 - 1) * (hx - R * 0.9), z = (rnd() * 2 - 1) * (hz - R * 0.9);
      if (done.some((d) => d[2] === make && Math.hypot(d[0] - x, d[1] - z) < minD)) continue;
      done.push([x, z, make]); i++;
      const n0 = nrm(x, z), a = rnd() * TAU, k = tilt * (0.25 + 0.75 * rnd()), nn = norm([n0[0] + Math.cos(a) * k, n0[1], n0[2] + Math.sin(a) * k]), near = z > -0.07;
      coin(m, GLOW, [x, hgt(x, z) + lift * (0.3 + rnd()), z], nn, R * (0.88 + 0.22 * rnd()), TH, make ? (near ? 10 : 8) : 8, rnd, make);
    }
  };
  scatter(180, R * 1.04, 0, 0.28, 0.0018);              // the top of the mass: faces only, lapping like scales
  scatter(42, R * 1.95, 2, 0.5, 0.0056);                // and those that lie on it, whole
}

// ───────────────────────────── the lid ─────────────────────────────
function chestLid() {
  const m = new Mesh(), rnd = RNG(5527), xt = LX - RUN, zt0 = LZB + RUN, zt1 = LZF - RUN;
  const board = (axis, a, b, c, d, L = 0.085) => timber(m, panel(new Mesh(), OAK, a, b, c, d, L), axis, 108 + Math.floor(rnd() * 40), rnd);
  // ── the frame it sits on the rim by
  board(0, [-LX, 0, LZF], [LX, 0, LZF], [LX, RAIL, LZF], [-LX, RAIL, LZF]);
  board(0, [LX, 0, LZB], [-LX, 0, LZB], [-LX, RAIL, LZB], [LX, RAIL, LZB], 0.12);
  board(2, [LX, 0, LZF], [LX, 0, LZB], [LX, RAIL, LZB], [LX, RAIL, LZF], 0.1);
  board(2, [-LX, 0, LZB], [-LX, 0, LZF], [-LX, RAIL, LZF], [-LX, RAIL, LZB], 0.1);
  // ── the roof: four slopes and the flat they rise to (two boards)
  board(0, [-LX, RAIL, LZF], [LX, RAIL, LZF], [xt, TOP, zt1], [-xt, TOP, zt1], 0.075);
  board(0, [LX, RAIL, LZB], [-LX, RAIL, LZB], [-xt, TOP, zt0], [xt, TOP, zt0], 0.11);
  board(2, [LX, RAIL, LZF], [LX, RAIL, LZB], [xt, TOP, zt0], [xt, TOP, zt1], 0.09);
  board(2, [-LX, RAIL, LZB], [-LX, RAIL, LZF], [-xt, TOP, zt1], [-xt, TOP, zt0], 0.09);
  { const zm = (zt0 + zt1) / 2, c = 0.003, d = 0.002, L = 0.075;                       // (two boards, a V where they meet)
    const q1 = new Mesh(); panel(q1, OAK, [-xt, TOP, zt1], [xt, TOP, zt1], [xt, TOP, zm + c], [-xt, TOP, zm + c], L); panel(q1, OAK, [-xt, TOP, zm + c], [xt, TOP, zm + c], [xt, TOP - d, zm], [-xt, TOP - d, zm], L); timber(m, q1, 0, 104 + Math.floor(rnd() * 40), rnd);
    const q2 = new Mesh(); panel(q2, OAK, [-xt, TOP - d, zm], [xt, TOP - d, zm], [xt, TOP, zm - c], [-xt, TOP, zm - c], L); panel(q2, OAK, [-xt, TOP, zm - c], [xt, TOP, zm - c], [xt, TOP, zt0], [-xt, TOP, zt0], L); timber(m, q2, 0, 116 + Math.floor(rnd() * 40), rnd); }
  tally(m, 'lid frame + roof');
  // ── under it: the edge it shuts on, and the hide it is lined with
  const ix = LX - RT, iz0 = LZB + RT, iz1 = LZF - RT, it = TOP - TOPT, k = (it - RAIL) / RISE, ixt = ix - RUN * k, izt0 = iz0 + RUN * k, izt1 = iz1 - RUN * k;
  { const q = new Mesh();
    panel(q, OAK, [-LX, 0, LZB], [LX, 0, LZB], [ix, 0, iz0], [-ix, 0, iz0], 0.12); panel(q, OAK, [LX, 0, LZF], [-LX, 0, LZF], [-ix, 0, iz1], [ix, 0, iz1], 0.12);
    panel(q, OAK, [LX, 0, LZB], [LX, 0, LZF], [ix, 0, iz1], [ix, 0, iz0], 0.12); panel(q, OAK, [-LX, 0, LZF], [-LX, 0, LZB], [-ix, 0, iz0], [-ix, 0, iz1], 0.12);
    timber(m, q, 0, 116, rnd); }
  { const L = 0.16;
    panel(m, LINE, [ix, 0, iz1], [-ix, 0, iz1], [-ix, RAIL, iz1], [ix, RAIL, iz1], L); panel(m, LINE, [-ix, 0, iz0], [ix, 0, iz0], [ix, RAIL, iz0], [-ix, RAIL, iz0], L);
    panel(m, LINE, [ix, 0, iz0], [ix, 0, iz1], [ix, RAIL, iz1], [ix, RAIL, iz0], L); panel(m, LINE, [-ix, 0, iz1], [-ix, 0, iz0], [-ix, RAIL, iz0], [-ix, RAIL, iz1], L);
    panel(m, LINE, [ix, RAIL, iz1], [-ix, RAIL, iz1], [-ixt, it, izt1], [ixt, it, izt1], L); panel(m, LINE, [-ix, RAIL, iz0], [ix, RAIL, iz0], [ixt, it, izt0], [-ixt, it, izt0], L);
    panel(m, LINE, [ix, RAIL, iz0], [ix, RAIL, iz1], [ixt, it, izt1], [ixt, it, izt0], L); panel(m, LINE, [-ix, RAIL, iz1], [-ix, RAIL, iz0], [-ixt, it, izt0], [-ixt, it, izt1], L);
    panel(m, LINE, [-ixt, it, izt0], [ixt, it, izt0], [ixt, it, izt1], [-ixt, it, izt1], L); }
  tally(m, 'lid under side');
  // ── iron: the two hinge straps, from the pin up the back, over the roof, to a leaf between two scrolls on the front slope
  const X1 = [1, 0, 0], A = [0.002, LZB], B = [RAIL, LZB], C = [TOP, zt0], Dp = [TOP, zt1], dn = [-RISE / Math.hypot(RISE, RUN), RUN / Math.hypot(RISE, RUN)];
  const E = [Dp[0] + dn[0] * 0.056, Dp[1] + dn[1] * 0.056], on = (x, q) => [x, q[0], q[1]], knuckle = (x0) => m.add(new Mesh().lathe(IRON, [[0, -0.016], [0.011, -0.016], [0.011, 0.016], [0, 0.016]], { seg: 8, uv: BOX, crease: 40 }), X(T(x0, 0, 0), RZ(-PI / 2)));
  for (const sx of [-1, 1]) {
    const x = sx * SX, at = strap(m, IRON, [A, B, C, Dp, E].map((q) => on(x, q)), [[0, 0, -1], nBS, [0, 1, 0], nFS], X1, (s) => mix(0.0152, 0.021, smooth(0.03, 0.09, s)) * (1 - 0.2 * smooth(0.9, 1, s)), 0.005, { step: 0.06 });
    for (const s of [0.2, 0.44, 0.627, 0.81, 0.955]) { const q = at(s); stud(m, LAT, q.p, q.n, 0.0088); }
    terminal(m, IRON, on(x, E), [0, dn[0], dn[1]], nFS, 1.2);
    knuckle(x);
  }
  tally(m, 'hinge straps + terminals');
  // ── the middle strap is the hasp: over the roof, down the front, and past the lid's edge into the lock
  { const F = [RAIL, LZF], G = [0, LZF], Hh = [-0.031, LZF];
    const at = strap(m, IRON, [A, B, C, Dp, F, G, Hh].map((q) => on(0, q)), [[0, 0, -1], nBS, [0, 1, 0], nFS, [0, 0, 1], [0, 0, 1]], X1, (s) => mix(0.0152, 0.0245, smooth(0.03, 0.09, s)) * (1 - 0.32 * smooth(0.925, 0.97, s)), 0.0052, { sink: 0.0018, step: 0.06 });
    for (const s of [0.16, 0.33, 0.62, 0.795, 0.93]) { const q = at(s); stud(m, LAT, q.p, q.n, 0.0092); }
    knuckle(0); }
  tally(m, 'hasp strap');
  // ── a rolled iron on each hip of the roof
  for (const sx of [-1, 1]) for (const [za, zb, nz] of [[LZF, zt1, 1], [LZB, zt0, -1]]) {
    const n = norm([sx * RISE, 2 * RUN, nz * RISE]);
    bead(m, IRON, [[sx * LX, RAIL, za], [sx * xt, TOP, zb]], [n, n], 0.0052, { seg: 6 });
    stud(m, LAT, add([sx * xt, TOP, zb], mul(n, 0.002)), [0, 1, 0], 0.0072);
  }
  tally(m, 'hip rolls');
  // ── the bail it is lifted by, lying on the roof, its ends under two latten bosses
  { const zc = (zt0 + zt1) / 2 - 0.012, y = TOP + 0.0106, hx = 0.074, pts = [[-hx, y, zc], [-hx, y, zc + 0.036], [-hx + 0.009, y, zc + 0.05], [-hx + 0.026, y, zc + 0.056], [0, y + 0.0004, zc + 0.057], [hx - 0.026, y, zc + 0.056], [hx - 0.009, y, zc + 0.05], [hx, y, zc + 0.036], [hx, y, zc]];
    tube(m, IRON, pts, (t) => 0.0052 + 0.002 * Math.sin(PI * t) ** 6, { seg: 6, plane: [0, 1, 0] });
    for (const sx of [-1, 1]) { plate(m, IRON, NGON(8, 0.017), [], -0.0005, 0.004, 0.02, { back: false }, X(T(sx * hx, TOP, zc), RX(-PI / 2))); stud(m, LAT, [sx * hx, TOP + 0.0145, zc], [0, 1, 0], 0.0115); } }
  tally(m, 'bail');
  return m;
}

// ───────────────────────────── the purse ─────────────────────────────
function purse() {
  const m = new Mesh(), q = new Mesh(), rnd = RNG(2203), NU = 30, NV = 13, HN = 0.106, folds = 8;
  // a pouch let fall: broad and flat where it lies, drawn in to a neck. Rings from the ground to the cord: [radius, height]
  const PROF = spline1([[0, 0.058, 0], [0.1, 0.0765, 0.0065], [0.25, 0.085, 0.024], [0.45, 0.079, 0.051], [0.65, 0.059, 0.076], [0.8, 0.037, 0.092], [0.92, 0.0215, 0.102], [1, 0.0152, HN]]);
  const pouch = (u, v) => {
    const ph = u * TAU, [r0, y] = PROF(v), g = smooth(0.36, 1, v);
    const fold = 1 + g * (0.07 + 0.2 * g) * Math.cos(ph * folds + 0.5 * Math.sin(ph * 3 + 0.4)) * (0.65 + 0.35 * Math.sin(ph * 2 + 0.7));     // the gathers, deepening to the cord
    const flat = 1 + 0.15 * (1 - v) * Math.cos(ph - 0.5) ** 2 + 0.09 * Math.sin(PI * v) * Math.cos(ph);                              // it lies long one way, and its weight has run to the side it leans to
    const lump = (0.0075 * Math.sin(ph * 3 + 1.1) * Math.sin(v * 7 + 0.6) + 0.005 * Math.sin(ph * 5 + v * 9 + 2.2)) * (1 - g) * Math.sin(Math.min(1, v * 3) * PI / 2);   // the coin in it
    const buckle = 0.0085 * Math.exp(-(((y - 0.06) / 0.0085) ** 2)) * Math.max(0, Math.cos(ph)) ** 1.5;                              // where it folds over, the hide buckles in
    const r = r0 * fold * flat + lump - buckle;
    return [Math.cos(ph) * r, y, Math.sin(ph) * r * 0.92];
  };
  q.grid(HIDE, NU, NV, (u, v) => pouch(1 - u, v), {});
  // the frill above the cord: the gathered mouth, splayed, hide on both faces
  const frill = (u, v, inner) => { const ph = u * TAU, r = (0.0152 + 0.0235 * v ** 0.8) * (1 + v * (0.15 * Math.cos(ph * folds + 0.5 * Math.sin(ph * 3 + 0.4)) + 0.06 * Math.sin(ph * 5 + 1.7))) * (inner ? 0.84 : 1); return [Math.cos(ph) * r, HN + 0.004 + 0.03 * v * (0.82 + 0.18 * Math.sin(ph * 3 + 1)) - (inner ? 0.0016 : 0), Math.sin(ph) * r * 0.92]; };
  q.grid(HIDE, NU, 3, (u, v) => frill(1 - u, v, false), {});
  q.grid(HIDE, NU, 3, (u, v) => frill(u, v, true), {});
  q.grid(HIDE, NU, 1, (u, v) => frill(1 - u, 1, v > 0.5), {});                                   // its cut edge
  q.loft(DARK, [Array.from({ length: 10 }, (_, i) => { const p = frill(1 - i / 10, 0.12, true); return [p[0], p[1] + 0.001, p[2]]; })], { capEnd: true });
  // the cord: twice round the neck, and its knot
  for (const [dy, k] of [[0.0005, 1], [0.0062, 0.94]]) torus(q, CORD, [0, HN + dy, 0], [1, 0, 0], [0, 0, 1], 0.0176 * k, NGON(5, 0.0033), 12, { crease: 60 });
  const kn0 = [0.0168, HN + 0.004, 0.0086];
  q.loft(CORD, [[0.6, -0.8], [1, -0.2], [0.9, 0.4], [0.45, 0.85]].map(([r, h]) => Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU; return [kn0[0] + Math.cos(a) * 0.0068 * r, kn0[1] + h * 0.006, kn0[2] + Math.sin(a) * 0.0068 * r]; })), { capStart: true, capEnd: true, uv: BOX, crease: 50 });
  // it has slumped over toward +x: everything above the belly is bent round
  const Y0 = 0.046, K = 5.6, bend = (p) => { if (p[1] <= Y0) return p; const a = K * (p[1] - Y0), ca = Math.cos(a), sa = Math.sin(a); return [(1 - ca) / K + p[0] * ca, Y0 + sa / K - p[0] * sa, p[2]]; };
  m.add(q.deform(bend));
  // the cord's two ends, tagged with latten: one runs down the pouch and out onto the ground, the other lies on its shoulder
  const kn = bend(kn0), hug = (ph, v, off = 0.0042) => { const p = pouch(((ph % TAU) + TAU) % TAU / TAU, v), r = Math.hypot(p[0], p[2]) || 1; return bend([p[0] * (1 + off / r), p[1], p[2] * (1 + off / r)]); };
  const end = (pts) => { tube(m, CORD, pts, 0.0031, { seg: 5 }); const e = pts[pts.length - 1], d = norm(sub(e, pts[pts.length - 2])); m.add(new Mesh().lathe(GOLD, [[0, 0], [0.0042, 0.001], [0.0046, 0.009], [0.0026, 0.016], [0, 0.0175]], { seg: 6, uv: BOX, crease: 40 }), alignY(d, e)); };
  end([kn, hug(0.5, 0.93), hug(0.56, 0.78), hug(0.64, 0.6), hug(0.72, 0.42), hug(0.8, 0.25), hug(0.86, 0.1, 0.007), [0.06, 0.0045, 0.074], [0.052, 0.0042, 0.094], [0.036, 0.0042, 0.108]]);
  end([kn, hug(0.2, 0.95), hug(-0.2, 0.86), hug(-0.5, 0.74), hug(-0.72, 0.6), hug(-0.86, 0.47)]);
  // what got out of it. The ground is never as flat as this page (and what is drawn of it can stand a finger above what is
  // walked on): each lot of coins is a little stack of its own height on a column that goes 2 cm down, so that a hollow
  // under it shows more of the stack and paving that stands proud does not swallow all of them
  const R = 0.0165, TH = 0.0032, c = (x, z, y, n, r = 1, make = 2) => coin(m, GOLD, [x, y, z], n, R * r, TH, 10, rnd, make);
  const pile = (x, z, top, r = 1, n = [0, 1, 0], k = 0.3) => {
    const y1 = top - 2 * TH, y0 = y1 - 3 * TH, a = rnd() * TAU, b = rnd() * TAU, j = () => (rnd() - 0.5) * R * 0.1;
    coin(m, GOLD, [x, -0.02, z], [0, 1, 0], R * r * 0.98, 0.02 + y0, 8, rnd, 3);                                 // the column, deep in the ground…
    for (let i = 0; i < 3; i++) coin(m, GOLD, [x + j(), y0 + i * TH, z + j()], [0, 1, 0], R * r * (0.97 + 0.05 * rnd()), TH, 8, rnd, 3);   // …and the coins of it that a hollow would show
    coin(m, GOLD, [x + Math.cos(b) * R * 0.14, y1, z + Math.sin(b) * R * 0.14], [0, 1, 0], R * r * 1.02, TH, 10, rnd, 1);
    c(x + Math.cos(a) * R * k, z + Math.sin(a) * R * k, y1 + TH, n, r * 0.97);
  };
  pile(-0.086, 0.074, 0.0165, 1, [0.1, 1, -0.06]); pile(-0.06, 0.096, 0.0125, 1.03, [0.2, 1, -0.22], 0.5); pile(-0.118, 0.04, 0.0195, 1.04, [-0.05, 1, 0.08]);
  pile(-0.026, 0.12, 0.015, 0.95, [0.05, 1, 0.07]); pile(-0.13, 0.098, 0.0105, 1, [0.06, 1, -0.05], 0.6); pile(0.102, -0.056, 0.0175, 0.97, [-0.04, 1, 0.05]); pile(0.024, 0.112, 0.0215, 1.02, [-0.08, 1, 0.04], 0.45);
  c(-0.073, 0.05, 0.02, [-0.62, 0.62, 0.48], 1.02);                                               // one stood on edge against the pouch
  c(-0.098, -0.036, 0.0165, [0.46, 0.8, -0.2], 0.98);                                             // and one leaning on it round the side
  return m;
}

/** Everything, and what the game needs to know to put it together. */
export function treasure() {
  const meshes = { chest_body: chestBody(), chest_lid: chestLid(), purse: purse() }, r4 = (v) => +v.toFixed(4), pb = meshes.purse.bounds();
  return {
    meshes,
    info: {
      // hinge: where the lid's origin goes, in the body's frame; the lid turns about `axis` through it, by `open` degrees when it stands open (0 shut)
      chest: { body: 'chest_body', lid: 'chest_lid', size: [W, H, D], hinge: HINGE.map(r4), axis: [1, 0, 0], open: -OPEN, rim: RIM, glow: GLOW, bed: BED },
      // lo / hi: the box it fills with its coins about it (the pouch alone is about 0.17 across and 0.15 high)
      purse: { mesh: 'purse', lo: pb.lo.map(r4), hi: pb.hi.map(r4), gold: GOLD },
    },
  };
}
