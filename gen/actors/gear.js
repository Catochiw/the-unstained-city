// What the pilgrim sees of their own arms: a plate gauntlet closed round a grip, and the vambrace behind it.
// They are on the screen for the whole of a fight, a hand's breadth from the eye, so they are built the way the real
// thing is: a leather glove, and over it separate plates — a metacarpal plate, a knuckle plate with its gadlings, lames
// lapped like roof tiles down every finger with a cop over each joint, a thumb on its own hinge plate.
//
// Frames (the runtime depends on them):
//   hand     wrist at the origin, fingers +Y, back of the hand +Z; the right hand's thumb is on −X, the left's on +X.
//            It is closed on a haft lying along X through VM_GRIP.
//   forearm  wrist at the origin, the forearm running toward −Y; +Z is the face the bend of the elbow points away from.
import { Mesh, F_UV } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, mix, clamp, smooth, S, PI, TAU, DEG } from '../lib/math.js';
import { BOX, shell, bead, rivet, bentTube, lin1 } from '../kit/statue-lib.js';

/** Centre of the closed fist in the hand frame: where the axis of the haft passes (its top lies against the palm). */
export const VM_GRIP = [0, 0.084, -0.03];
/** Wear bake settings for what is held a hand's breadth from the eye: millimetres, not the centimetres of a harness. */
export const VM_WEAR = { R: 0.012, curv: { spread: 0.003 } };
/** Extra fields for actors.json → vm (the runtime reads grip, axisR, axisL, armLen). */
export const VM_INFO = {};

const ST = 'gauntsteel', BR = 'gauntbrass', LE = 'gauntleather', D = DEG;
/** A plate of thickness t lying on the surface f(u, v); its outer face is on the side of ∂u × ∂v. */
const plate = (m, mat, nu, nv, f, t = 0.0012, crease = 34) => shell(m, mat, nu, nv, f, t, { crease });
/** Give triangles their own UVs (metres): f(p, faceNormal) → [u, v]. mats: only these materials (default all). */
export function uvMap(mesh, f, mats = null) {
  for (const [k, p] of mesh.parts) {
    if (mats && !mats.includes(k)) continue;
    for (let t = 0; t < p.n; t++) {
      const o = t * 9, P = p.P, a = [P[o], P[o + 1], P[o + 2]], b = [P[o + 3], P[o + 4], P[o + 5]], c = [P[o + 6], P[o + 7], P[o + 8]], n = norm(cross(sub(b, a), sub(c, a)));
      [a, b, c].forEach((q, i) => { const uv = f(q, n); p.U[t * 6 + i * 2] = uv[0]; p.U[t * 6 + i * 2 + 1] = uv[1]; });
      p.F[t] |= F_UV;
    }
  }
  return mesh;
}

/**
 * A lame bent over a limb: an arc of half-angle phi about the axis A→B. x: across (unit), n: outward (unit), with x × (B − A) ∥ n.
 * o: rx, rn (radii across / outward at A) · k1 (their scale at B) · lift (how far the B end rides up, to lap over the next) ·
 *    dome (outward bulge in the middle, for a cop over a joint) · ridge (height of a medial ridge) · phi · nu, nv · t ·
 *    tip (0 < tip < 1: the plate runs straight for that fraction of A→B, then closes over the end of the finger like a thimble;
 *    half the rows of the plate go to the straight part and half round the end)
 */
function lame(m, mat, A, B, x, n, o = {}) {
  const phi = o.phi ?? 1.9, rx = o.rx ?? 0.0104, rn = o.rn ?? 0.0104, k1 = o.k1 ?? 1, lift = o.lift ?? 0.001, dome = o.dome ?? 0, ridge = o.ridge ?? 0, tip = o.tip ?? 0;
  const f = (u, v0) => {
    let v = v0, kk = 1;
    if (tip) { if (v0 < 0.5) v = v0 * 2 * tip; else { const th = (v0 - 0.5) * PI; v = tip + (1 - tip) * Math.sin(th); kk = Math.max(0.03, Math.cos(th)); } }
    const a = (u * 2 - 1) * phi, c = lerp(A, B, v), k = mix(1, k1, v) * kk, up = (dome * Math.sin(PI * v) ** 0.8 + lift * v + ridge * Math.max(0, 1 - Math.abs(a) / 0.32) ** 2) * kk;
    return add(c, add(mul(x, Math.sin(a) * (rx * k + lift * v * 0.6 * kk)), mul(n, Math.cos(a) * (rn * k + up))));  };
  plate(m, mat, o.nu ?? 6, o.nv ?? 2, f, o.t ?? 0.0011, o.crease ?? 48);   // (the arc is cut in few, wide steps: shade it round, the edges stay crisp)
}
const X1 = [1, 0, 0];
/** bentTube with a scale K[i] on the section at each point of the path (to round the end of a finger off inside its last plate). */
function tubeK(m, mat, N, pts, K, sec, zEnd, o) { let i = 0; bentTube(m, mat, N, pts, (t) => { const q = sec(t), k = K[i++] ?? 1; return [q[0] * k, q[1] * k, q[2]]; }, zEnd, o); }
/** The scales that go with a finger's last five points (TIPQ of its last bone): a rounded end that stays inside the plate. */
const TIPQ = [0.45, 0.7, 0.86, 0.95, 1], TIPK = [1, 0.95, 0.76, 0.55, 0.3];
/** Those five points for the bone A→B: as the section shrinks its centre sinks toward the pad (−n), so the pad keeps its level and fills the open side of the plate. b: the section's radius along n. */
const tipPts = (A, B, n, b) => TIPQ.map((q, i) => sub(lerp(A, B, q), mul(n, b * (1 - TIPK[i]))));

/** Gauntlet in the hand frame, closed to grip. side 'R' | 'L' (the wearer's own hand). */
export function gripHand(side) {
  const m = new Mesh(), Tm = -1;                                                        // built as a right hand (thumb on −X); the left is its mirror
  const FX = [-1.5, -0.5, 0.5, 1.5].map((k) => k * 0.0215);                             // index, middle, ring, little (from the thumb's side)
  const MY = [0.086, 0.089, 0.086, 0.079], MZ = [0.006, 0.0075, 0.006, 0.003], SC = [0.96, 1, 0.94, 0.8], WD = [1, 1.03, 0.98, 0.9];
  const kY = lin1(FX.map((x, i) => [x, MY[i]])), kZ = lin1(FX.map((x, i) => [x, MZ[i]]));
  const mcpY = (x) => kY(clamp(x, FX[0], FX[3]))[0], mcpZ = (x) => kZ(clamp(x, FX[0], FX[3]))[0];

  // ── the glove: the body of the hand
  { const rings = [], N = 14;
    for (const [y, a, b, zc] of [[-0.034, 0.0335, 0.0185, 0.002], [-0.01, 0.034, 0.0185, 0.002], [0.02, 0.0375, 0.0185, 0.002], [0.05, 0.042, 0.018, 0.0018], [0.074, 0.0445, 0.0165, 0.0018], [0.086, 0.044, 0.0125, 0.0025]])
      rings.push(Array.from({ length: N }, (_, i) => { const ph = i / N * TAU, s = Math.sin(ph), c = Math.cos(ph), e = 2 / 2.6; return [a * Math.sign(s) * Math.abs(s) ** e, y, zc + b * Math.sign(c) * Math.abs(c) ** e]; }));
    m.loft(LE, rings, { uv: BOX, capStart: true, capEnd: true, crease: 50 }); }

  // ── four fingers
  FX.forEach((xf, fi) => {
    const sc = SC[fi], w = WD[fi], mcp = [xf, MY[fi], MZ[fi]], curl = [56 + [0, 0, 1, 4][fi], 64 + [2, 0, 1, 3][fi], 69], L = [0.039 * sc, 0.029 * sc, 0.0275 * sc];
    let a = 0, c = mcp; const J = [mcp], Dv = [], Nv = [];
    for (let k = 0; k < 3; k++) { a += curl[k] * D; const d = [0, Math.cos(a), -Math.sin(a)]; Dv.push(d); Nv.push([0, Math.sin(a), Math.cos(a)]); c = add(c, mul(d, L[k])); J.push(c); }
    const P = (k, s) => add(J[k], mul(Dv[k], s * L[k]));
    tubeK(m, LE, 8, [sub(J[0], mul(Dv[0], 0.014)), J[0], P(0, 0.5), J[1], P(1, 0.5), J[2], ...tipPts(J[2], J[3], Nv[2], 0.0072 * w)], [1, 1, 1, 1, 1, 1, ...TIPK],
      (t) => [0.0086 * w * (1 - 0.13 * t), 0.0083 * w * (1 - 0.15 * t), 2], Nv[2], { crease: 50 });   // (a plain ellipse, and slim enough to clear the flats of the plates' few-sided arcs)
    const rx = 0.0104 * w, rn = 0.0102 * w;
    lame(m, ST, P(0, -0.05), P(0, 0.4), X1, Nv[0], { rx, rn });
    lame(m, ST, P(0, 0.35), P(0, 0.8), X1, Nv[0], { rx: rx * 0.99, rn: rn * 0.99 });
    for (const [k, dome] of [[0, 0.0056], [1, 0.005]]) {                                // a cop over each joint, lying along the chord across it
      const A = P(k, 0.74), B = P(k + 1, 0.27), d = norm(sub(B, A)), n = [0, -d[2], d[1]];
      lame(m, ST, A, B, X1, n, { rx: rx * 1.03, rn: rn * 0.98, dome, lift: 0, ridge: 0.0007, nv: 3, phi: 1.75 });
    }
    lame(m, ST, P(1, 0.2), P(1, 0.8), X1, Nv[1], { rx: rx * 0.97, rn: rn * 0.96 });
    lame(m, ST, P(2, 0.17), P(2, 1.08), X1, Nv[2], { rx: rx * 0.95, rn: rn * 0.93, k1: 0.86, lift: 0, nv: 6, phi: 2.1, tip: 0.6, ridge: 0.0005 });   // the last plate closes over the end of the finger
  });

  // ── the knuckle plate: one lame arched over all four knuckles, a gadling of latten on each
  { const Rk = 0.0138, a0 = -18 * D, a1 = 74 * D;
    const f = (u, v) => {
      const x = mix(-0.0462, 0.0462, u), y0 = mcpY(x), z0 = mcpZ(x), near = FX.reduce((b, q) => (Math.abs(x - q) < Math.abs(x - b) ? q : b), FX[0]);
      const sc = 0.0011 * Math.cos(PI * clamp((x - near) / 0.0215, -0.5, 0.5)) ** 2, side = 0.0105 * smooth(0.033, 0.0462, Math.abs(x)) ** 1.5;
      if (v < 0.24) { const s = v / 0.24; return [x, y0 - 0.0175 + 0.0132 * s, z0 + (Rk + sc) * Math.cos(a0) - side + 0.0006 * (1 - s)]; }       // the tail that laps back over the metacarpal plate
      const a = mix(a0, a1, (v - 0.24) / 0.76); return [x, y0 + (Rk + sc) * Math.sin(a), z0 + (Rk + sc) * Math.cos(a) - side * (0.6 + 0.4 * Math.cos(a))];
    };
    plate(m, ST, 18, 6, f, 0.0013, 30);
    FX.forEach((x, i) => {                                                               // gadlings: low six-sided points
      const c = [x, MY[i] + Rk * Math.sin(16 * D), MZ[i] + (Rk + 0.0011) * Math.cos(16 * D)], n = norm([0, Math.sin(16 * D), Math.cos(16 * D)]), ax = norm(cross(n, X1)), rings = [];
      for (const [r, h] of [[0.0074, -0.0006], [0.0074, 0.0009], [0.0056, 0.0026], [0.0012, 0.0062]]) rings.push(Array.from({ length: 6 }, (_, k) => { const q = k / 6 * TAU + PI / 6; return add(c, add(add(mul(X1, Math.cos(q) * r), mul(ax, Math.sin(q) * r)), mul(n, h))); }));
      m.loft(BR, rings, { uv: BOX, capStart: true, capEnd: true, crease: 24 });
    });
    for (const sx of [-1, 1]) rivet(m, BR, [sx * 0.0405, mcpY(sx * 0.04) - 0.011, mcpZ(sx * 0.04) + Rk - 0.0046], [sx * 0.5, 0, 1], 0.0026, { seg: 6 }); }

  // ── the metacarpal plate: the back of the hand under one fluted plate, its sides turned down
  { const TH = 100 * D, y1 = (x) => mcpY(x) - 0.0105;
    const f = (u, v) => {
      const th = (u * 2 - 1) * TH, hw = mix(0.0372, 0.0468, v) / Math.sin(TH), x = hw * Math.sin(th), yy = mix(-0.004, y1(x), v);
      let fl = 0; for (const uc of [0.35, 0.5, 0.65]) fl += Math.max(0, 1 - Math.abs(u - uc) / 0.05);
      const z = 0.0006 + (0.0212 + 0.0015 * fl * smooth(0.02, 0.3, v) * smooth(1, 0.8, v) + 0.0016 * smooth(0.16, 0, v)) * Math.cos(th);
      return [x, yy, z];
    };
    plate(m, ST, 20, 7, f, 0.0013, 30);
    for (const sx of [-1, 1]) { rivet(m, BR, f(0.5 + sx * 0.4, 0.1).map((q, i) => q + [sx * 0.0004, 0, 0.0004][i]), [sx * 0.8, 0, 0.6], 0.0024, { seg: 6 }); rivet(m, BR, f(0.5 + sx * 0.4, 0.9).map((q, i) => q + [sx * 0.0004, 0, 0.0004][i]), [sx * 0.8, 0, 0.6], 0.0024, { seg: 6 }); } }

  // ── two lames at the wrist, sliding under the cuff
  for (const [ya, yb, hw, B] of [[-0.03, -0.0105, 0.0362, 0.0221], [-0.0125, 0.0045, 0.0372, 0.0229]]) {
    const TH = 104 * D, f = (u, v) => { const th = (u * 2 - 1) * TH; return [hw / Math.sin(TH) * Math.sin(th), mix(ya, yb, v), 0.0006 + (B + 0.0009 * v) * Math.cos(th)]; };
    plate(m, ST, 14, 1, f, 0.0012, 30);
    for (const sx of [-1, 1]) rivet(m, BR, f(0.5 + sx * 0.44, 0.5), [sx, 0, 0.25], 0.0021, { seg: 6 });
  }

  // ── the thumb: wrapped round the haft beside the forefinger, on a hinge plate of its own
  { const Tp = [[Tm * 0.039, 0.016, -0.007], [Tm * 0.0505, 0.048, -0.034], [Tm * 0.052, 0.0755, -0.0565], [Tm * 0.049, 0.1035, -0.0475]], hc = VM_GRIP;
    const fr = (A, B) => { const d = norm(sub(B, A)), mid = lerp(A, B, 0.5); let n = sub(mid, [mid[0], hc[1], hc[2]]); n = [n[0] + Tm * 0.02, n[1], n[2]]; n = norm(sub(n, mul(d, dot(n, d)))); return { d, n, x: cross(d, n) }; };
    tubeK(m, LE, 8, [sub(Tp[0], mul(norm(sub(Tp[1], Tp[0])), 0.012)), Tp[0], lerp(Tp[0], Tp[1], 0.5), Tp[1], lerp(Tp[1], Tp[2], 0.5), Tp[2], ...tipPts(Tp[2], Tp[3], fr(Tp[2], Tp[3]).n, 0.008)], [1, 1, 1, 1, 1, 1, ...TIPK],
      (t) => [0.0108 * (1 - 0.22 * t), 0.0102 * (1 - 0.24 * t), 2], fr(Tp[2], Tp[3]).n, { crease: 50 });
    const f0 = fr(Tp[0], Tp[1]), f1 = fr(Tp[1], Tp[2]), f2 = fr(Tp[2], Tp[3]), at = (A, B, s) => lerp(A, B, s);
    lame(m, ST, at(Tp[0], Tp[1], -0.2), at(Tp[0], Tp[1], 0.86), f0.x, f0.n, { rx: 0.0142, rn: 0.0134, k1: 0.9, phi: 1.75, nu: 8, nv: 3, ridge: 0.0008, lift: 0.0008 });   // the hinge plate over the ball of the thumb
    { const A = at(Tp[0], Tp[1], 0.82), B = at(Tp[1], Tp[2], 0.24), d = norm(sub(B, A)); let n = norm(add(f0.n, f1.n)); n = norm(sub(n, mul(d, dot(n, d)))); lame(m, ST, A, B, cross(d, n), n, { rx: 0.0126, rn: 0.0118, dome: 0.0038, lift: 0, nv: 3, phi: 1.75, ridge: 0.0006 }); }
    lame(m, ST, at(Tp[1], Tp[2], 0.2), at(Tp[1], Tp[2], 0.84), f1.x, f1.n, { rx: 0.012, rn: 0.0113, k1: 0.95 });
    { const A = at(Tp[1], Tp[2], 0.8), B = at(Tp[2], Tp[3], 0.22), d = norm(sub(B, A)); let n = norm(add(f1.n, f2.n)); n = norm(sub(n, mul(d, dot(n, d)))); lame(m, ST, A, B, cross(d, n), n, { rx: 0.0116, rn: 0.0108, dome: 0.0036, lift: 0, nv: 3, phi: 1.75 }); }
    lame(m, ST, at(Tp[2], Tp[3], 0.18), at(Tp[2], Tp[3], 1.09), f2.x, f2.n, { rx: 0.0112, rn: 0.0106, k1: 0.86, lift: 0, nv: 6, phi: 2.3, tip: 0.6, ridge: 0.0006 });   // … and closes over the end of the thumb: it is what the eye rests on when the sword is at rest
    rivet(m, BR, add(at(Tp[0], Tp[1], 0.02), mul(f0.n, 0.0138)), f0.n, 0.0027, { seg: 6 }); }

  // ── the strap that keeps it on: across the palm from one edge of the metacarpal plate to the other, buckled
  { const y = 0.034, pts = [[-0.0385, y, 0.001], [-0.037, y, -0.0105], [-0.024, y, -0.0178], [0, y, -0.0192], [0.024, y, -0.0178], [0.037, y, -0.0105], [0.0385, y, 0.001]];
    bentTube(m, LE, 8, pts, () => [0.0075, 0.0016, 4], [0, 0, 1], { crease: 40 });
    const loop = [], nn = []; for (const [dx, dy] of [[-0.006, -0.0105], [0.006, -0.0105], [0.006, 0.0105], [-0.006, 0.0105]]) { loop.push([0.012 + dx, y + dy, -0.0212]); nn.push([0, 0, -1]); }
    bead(m, BR, loop, nn, 0.0012, { seg: 4, loop: true }); bead(m, BR, [[0.012, y - 0.0105, -0.0222], [0.012, y + 0.011, -0.0222]], [[0, 0, -1], [0, 0, -1]], 0.0009, { seg: 4 });
    for (const sx of [-1, 1]) rivet(m, BR, [sx * 0.0388, y, -0.002], [sx, 0, -0.2], 0.0022, { seg: 5 }); }

  if (side === 'L') return new Mesh().add(m, S(-1, 1, 1));
  return m;
}

/** Vambrace and cuff. side 'R' | 'L'. */
export function foreArm(side) {
  const m = new Mesh();
  const P = (ph, y, a, b, zc = 0.002) => [a * Math.sin(ph), y, zc + b * Math.cos(ph)];                      // ph from the outer face (+Z) toward +X
  const wrapPh = (q) => { while (q > PI) q -= TAU; while (q < -PI) q += TAU; return q; };
  // ── the cuff: narrow at the wrist, flaring to a rolled edge lined with latten; fluted on its outer face, where the rim runs out to a point.
  //    (flutes every 20°, each on a line of vertices, so they stay crisp)
  const yW = 0.012, yE = -0.1, NC = 36, flute = (ph) => { const q = wrapPh(ph) / (20 * D), k = Math.round(q); return Math.abs(k) <= 3 ? Math.max(0, 1 - Math.abs(q - k) * 2) : 0; };
  const out = (ph) => Math.max(0, Math.cos(wrapPh(ph))) ** 5, rimY = (ph) => yE - 0.034 * out(ph);
  const cuff = (u, v) => {                                                                                    // v 0: the rim (elbow end) … 1: the wrist
    const ph = u * TAU, y = mix(rimY(ph), yW, v), s = clamp((yW - y) / (yW - yE), 0, 1.5), fl = s ** 1.7;
    const a = 0.0452 + 0.021 * fl + 0.0024 * flute(ph) * smooth(0.1, 0.45, s) + 0.003 * smooth(0.9, 1.3, s);
    return P(ph, y, a, a * 0.91);
  };
  shell(m, ST, NC, 5, cuff, 0.0013, { crease: 32 });
  { const rim = [], nr = [];
    for (let i = 0; i < NC; i++) { const u = i / NC, ph = u * TAU; rim.push(cuff(u, 0)); nr.push(norm([Math.sin(ph), -0.25, Math.cos(ph)])); }
    bead(m, BR, rim, nr, 0.0024, { seg: 4, loop: true });
    // the lining: a band of latten laid just inside the rolled edge, pinned with small rivets
    m.grid(BR, NC, 1, (u, v) => { const p = cuff(u, mix(0.03, 0.15, v)), ph = u * TAU; return add(p, mul(norm([Math.sin(ph), -0.3, Math.cos(ph)]), 0.0007)); }, { uv: BOX, crease: 30 });
    for (let k = 0; k < 6; k++) { const u = (k + 0.5) / 6, p = cuff(u, 0.09), ph = u * TAU, n = norm([Math.sin(ph), -0.3, Math.cos(ph)]); rivet(m, ST, add(p, mul(n, 0.0012)), n, 0.0022, { seg: 5 }); } }

  // ── the vambrace: two plates round the forearm, the outer lapping the inner; hinged down one side, strapped and buckled down the other
  const y0 = -0.086, y1 = -0.292, rad = (y) => { const s = clamp((y0 - y) / (y0 - y1)); return 0.0458 + 0.011 * Math.sin(PI * Math.min(1, s * 0.72 + 0.1)) ** 1.3 + 0.004 * s; };
  const HA = 104 * D;                                                                                         // the outer plate covers ±HA about +Z
  const outer = (u, v) => { const ph = (u * 2 - 1) * HA, y = mix(y1, y0, v), a = rad(y) + 0.0014 + 0.0026 * Math.max(0, 1 - Math.abs(u - 0.5) / 0.0625) * smooth(0, 0.1, v) * smooth(1, 0.88, v); return P(ph, y, a, a * 0.92); };
  shell(m, ST, 16, 4, outer, 0.0013, { crease: 32 });
  m.grid(ST, 12, 3, (u, v) => { const ph = HA - 0.14 + u * (TAU - 2 * HA + 0.28), y = mix(y1 + 0.004, y0 - 0.004, v), a = rad(y); return P(ph, y, a, a * 0.92); }, { uv: BOX, crease: 32 });
  for (const v of [0, 1]) { const pts = [], nn = []; for (let i = 0; i <= 16; i++) { const u = i / 16, ph = (u * 2 - 1) * HA; pts.push(outer(u, v)); nn.push([Math.sin(ph), v ? 0.5 : -0.5, Math.cos(ph)]); } bead(m, ST, pts, nn, 0.0017, { seg: 4 }); }
  // hinges on the −X seam
  for (const y of [-0.125, -0.25]) { const a = rad(y) + 0.0022, c = P(-HA, y, a, a * 0.92), n = norm([Math.sin(-HA), 0, Math.cos(-HA)]);
    m.add(new Mesh().lathe(ST, [[0, -0.011], [0.0034, -0.011], [0.0034, 0.011], [0, 0.011]], { seg: 6, uv: BOX, crease: 40 }), new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, c[0] + n[0] * 0.0012, c[1], c[2] + n[2] * 0.0012, 1]));
    for (const dy of [-0.0075, 0.0075]) rivet(m, BR, add(P(-HA + 0.13, y + dy, a, a * 0.92), mul(n, 0.0002)), [Math.sin(-HA + 0.13), 0, Math.cos(-HA + 0.13)], 0.0022, { seg: 5 }); }
  // two straps round the inner plate, each drawn through a buckle of latten on the outer plate's +X edge
  for (const y of [-0.132, -0.238]) {
    const hw = 0.0085, a = rad(y) + 0.0012, strap = (u, v) => { const ph = HA - 0.22 + u * (TAU - 2 * HA + 0.2), aa = a + 0.0006; return P(ph, y - hw + 2 * hw * v, aa, aa * 0.92); };
    shell(m, LE, 12, 1, strap, 0.0018, { crease: 40 });
    const ph = HA - 0.2, c = P(ph, y, a + 0.003, (a + 0.003) * 0.92), n = norm([Math.sin(ph), 0, Math.cos(ph)]), t = norm([Math.cos(ph), 0, -Math.sin(ph)]);
    // the buckle: a D of wire with its tongue
    const fr = (du, dv) => add(c, add(mul(t, du), [0, dv, 0])), loop = [], ln = [];
    for (let i = 0; i < 10; i++) { const q = i / 10 * TAU, du = Math.cos(q) * 0.0078 * (Math.cos(q) > 0 ? 1 : 0.72), dv = Math.sin(q) * 0.0118; loop.push(fr(du, dv)); ln.push(n); }
    bead(m, BR, loop, ln, 0.0015, { seg: 4, loop: true });
    bead(m, BR, [fr(-0.0056, 0), fr(0.0085, 0)].map((q) => add(q, mul(n, 0.0012))), [n, n], 0.0011, { seg: 4 });
    rivet(m, BR, add(P(ph - 0.3, y, a + 0.0012, (a + 0.0012) * 0.92), mul(n, 0.0002)), [Math.sin(ph - 0.3), 0, Math.cos(ph - 0.3)], 0.0023, { seg: 5 });
  }
  // the sleeve of the arming coat showing at the elbow, and closing the end
  { const rings = [], N = 14; for (const [y, k] of [[y1 + 0.03, 0.9], [y1 - 0.01, 0.97], [y1 - 0.05, 1.02], [y1 - 0.075, 0.94]]) rings.push(Array.from({ length: N }, (_, i) => { const ph = i / N * TAU, a = rad(y1) * k * (1 + 0.035 * Math.cos(7 * ph)); return P(ph, y, a, a * 0.92); }));
    m.loft(LE, rings, { uv: BOX, capStart: true, capEnd: true, crease: 50 }); }
  if (side === 'L') return new Mesh().add(m, S(-1, 1, 1));
  return m;
}
