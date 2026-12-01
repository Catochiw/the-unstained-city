// Furniture and ritual pieces: throne, altar, tomb chest, tables and seats, table setting, lectern, chest.
import { Mesh, triangulate, ccw } from '../lib/mesh.js';
import { T, RX, RY, RZ, S, X, RNG, TAU, PI, basis, norm, sub, cross } from '../lib/math.js';
import { spline, polyFrames } from '../lib/paths.js';
import { tube, bar, scroll2, qarc, bead, P, ringAt, nail, rivet, peg, grain, wood, beam, sheet, mound, mouldRect, trefoilOutline, foilOutline, boardSolid, rectP } from './props-util.js';
import { candle } from './props-fire.js';

// ───────────────────────────────────────── shared pieces

const rrect = (w, d, r, n = 3) => {
  const out = [], cs = [[w / 2 - r, d / 2 - r, 0], [-(w / 2 - r), d / 2 - r, PI / 2], [-(w / 2 - r), -(d / 2 - r), PI], [w / 2 - r, -(d / 2 - r), 1.5 * PI]];
  for (const [cx, cz, a0] of cs) for (let i = 0; i <= n; i++) { const a = a0 + i / n * PI / 2; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return out;
};

/** Stuffed cushion w × d × h resting on y = 0, with four gilt corner tassels. o.mat ('cloth_red'). */
export function cushion(o = {}) {
  const w = o.w ?? 0.8, d = o.d ?? 0.6, h = o.h ?? 0.1, mat = o.mat || 'cloth_red', m = new Mesh(), k = Math.min(w, d) / 2;
  const lv = [[0.34, 0], [0.1, 0.14], [0, 0.48], [0.1, 0.84], [0.36, 1]], nr = lv.length;
  const rings = lv.map(([ins, hf]) => rrect(w - 2 * ins * k, d - 2 * ins * k, k * 0.42 * (1 - ins * 0.6), 3).map((q) => [q[0], hf * h, q[1]]));
  m.loft(mat, rings, { capStart: true, capEnd: true, crease: 70, uvf: (j, kk) => [0.22 + 0.08 * kk / 16, 0.74 + 0.06 * j / (nr - 1)] });
  if (o.tassels !== false) for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.add(new Mesh().lathe('gold', [[0, -0.045], [0.012, -0.04], [0.008, -0.012], [0.011, -0.004], [0, 0.004]], { seg: 5, noCollide: true }), X(T(sx * (w / 2 - 0.012), h * 0.45, sz * (d / 2 - 0.012)), RZ(-sx * 0.9), RX(sz * 0.9)));
  return m;
}

/**
 * Slab with blind panels: lies in XY, show face at z = depth looking +Z, recesses cut back to z = 0 and floored (backMat).
 * holes are outlines already placed inside the rectangle x0..x1 × y0..y1.
 */
function panelSlab(mat, x0, y0, x1, y1, holes, depth, backMat = mat, o = {}) {
  const m = new Mesh();
  m.extrude(mat, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], holes, 0, depth, { back: false, side: !!o.side });
  for (const h of holes) { const tr = triangulate(ccw(h)), g = ++m.gseq; for (const f of tr.faces) m.tri(backMat, [tr.pts[f[0]][0], tr.pts[f[0]][1], 0], [tr.pts[f[1]][0], tr.pts[f[1]][1], 0], [tr.pts[f[2]][0], tr.pts[f[2]][1], 0], { group: g }); }
  return m;
}
const moveOutline = (pts, dx, dy = 0) => pts.map((q) => [q[0] + dx, q[1] + dy]);

/** Gothic crocket: a hooked bud. Local: origin at its root, +Y away from the edge it grows on, +X up the slope. Size ≈ 0.12·s. */
function crocket(mat, s = 1) {
  const m = new Mesh(), path = spline([[0, -0.01, 0], [0.012, 0.045, 0], [0.05, 0.085, 0], [0.095, 0.088, 0], [0.118, 0.062, 0], [0.104, 0.04, 0]], 3).map((q) => [q[0] * s, q[1] * s, q[2] * s]);
  tube(m, mat, path, (t) => s * (0.03 - 0.012 * t), { seg: 5, plane: [0, 0, 1], opt: { noCollide: true } });
  m.add(new Mesh().lathe(mat, [[0, -0.026 * s], [0.02 * s, -0.016 * s], [0.027 * s, 0], [0.02 * s, 0.016 * s], [0, 0.026 * s]], { seg: 6, noCollide: true }), T(0.1 * s, 0.043 * s, 0));
  return m;
}
/** Finial: stem, knop and a bud ringed by four leaves. Origin at the foot, height ≈ 0.3·s. */
function finial(mat, s = 1) {
  const m = new Mesh();
  m.lathe(mat, P([[0.032, 0], [0.028, 0.045]], bead(0.026, 0.05, 0.085, 0.022, 4), [[0.02, 0.1], [0.022, 0.14]], qarc([0.022, 0.14], [0.05, 0.185], false, 3), qarc([0.05, 0.185], [0.03, 0.25], true, 3), [[0.012, 0.285], [0, 0.3]]).map((q) => [q[0] * s, q[1] * s]), { seg: 8, noCollide: true });
  const c = crocket(mat, 0.62 * s);
  for (let i = 0; i < 4; i++) m.add(c, X(RY(i * PI / 2 + PI / 4), T(0.02 * s, 0.125 * s, 0), RZ(0.35)));
  return m;
}
/**
 * Square pinnacle: shaft with a gablet on each face, crocketed spire, finial. Origin at the centre of its foot.
 * o.w shaft width, o.h shaft height, o.spire spire height, o.mat, o.gilt (material of crockets and finial).
 */
function pinnacle(o = {}) {
  const w = o.w ?? 0.17, h = o.h ?? 3.2, sp = o.spire ?? 1.0, mat = o.mat || 'marble_w', gilt = o.gilt || 'gold', m = new Mesh(), hw = w / 2;
  m.box(mat, [-hw, 0, -hw], [hw, h, hw], { ch: 0.012, skip: 'y' });
  mouldRect(m, mat, w, w, [[0.03, 0], [0.03, 0.05], [0.012, 0.075], [0.012, 0.09], [0, 0.11]], { y: 0 });
  for (let i = 0; i < 4; i++) { // gablets
    const g = new Mesh().extrude(mat, [[-hw - 0.012, 0], [hw + 0.012, 0], [0, w * 1.25]], [], hw - 0.01, hw + 0.016);
    m.add(g, X(T(0, h - 0.02, 0), RY(i * PI / 2)));
  }
  const y0 = h + 0.02, r0 = hw * 0.86, ring = (r, y) => [[r, y, r], [-r, y, r], [-r, y, -r], [r, y, -r]];
  m.loft(mat, [ring(r0, y0), ring(0.012, y0 + sp)], { crease: 20 });
  const c = crocket(gilt, 0.5);
  for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) {
    const t = (j + 0.6) / 4.4, r = (r0 + (0.012 - r0) * t) * 1.414, dr = r0 * 1.414, L = Math.hypot(dr, sp);
    m.add(c, X(RY(k * PI / 2 + PI / 4), basis([-dr / L, sp / L, 0], [sp / L, dr / L, 0], [0, 0, -1], [r - 0.004, y0 + sp * t, 0])));
  }
  m.add(finial(gilt, 0.55), T(0, y0 + sp - 0.03, 0));
  return m;
}

// ───────────────────────────────────────── throne

/**
 * The throne: white marble with gilt enrichments. Overall ≈ 2.06 wide × 2.0 deep (with footstool) × 4.6 high.
 * Seat block with trefoil-panelled sides, arms rolling into volutes, a traceried back under a crocketed gable with a pierced
 * quatrefoil, two flanking pinnacles, a red cushion, a footstool. Origin at the centre of the base on the floor, facing +Z.
 * o.mat body ('marble_w'), o.inlay recess floors ('marble_d'), o.gilt ('gold'), o.footstool (true).
 */
export function throne(o = {}) {
  return buildThrone({ mat: o.mat || 'marble_w', inlay: o.inlay || 'marble_d', gilt: o.gilt || 'gold', yP: 0.16, zB0: -0.68, zB1: -0.42, xS: 0.56, xW: 0.8, zF: 0.56, yArm: 1.18, ySeat: 0.74, yGab: 3.0, yApex: 4.16, footstool: o.footstool !== false });
}

/** polyFrames with the mitre stretch capped, for rolls laid along cusped outlines. */
function softFrames(pts, up, closed = false) {
  const fr = polyFrames(pts, { up, closed });
  for (const f of fr) { const l = Math.hypot(f.n[0], f.n[1], f.n[2]); if (l > 1.4) f.n = f.n.map((v) => v / l * 1.4); }
  return fr;
}

function buildThrone(c) {
  const { mat, inlay, gilt, yP, zB0, zB1, xS, xW, zF, yArm, ySeat, yGab, yApex } = c, m = new Mesh();
  mouldRect(m, mat, 1.94, 1.38, P([[0.06, 0], [0.06, 0.075]], qarc([0.06, 0.075], [0.03, 0.105], false, 3), bead(0.03, 0.105, 0.135, 0.012, 3), [[0.016, 0.145], [0, yP]]), { top: true, opt: { crease: 35 } });
  const fa = 0.13;
  m.add(panelSlab(mat, -xS, yP, xS, 0.68, [-0.36, 0, 0.36].map((x) => moveOutline(trefoilOutline(fa, yP + 0.09, yP + 0.3, { n: 20 }), x)), 0.04, inlay), T(0, 0, 0.46));
  m.sweep(mat, P([[0, 0], [0.03, 0], [0.045, 0.012]], bead(0.045, 0.012, 0.06, 0.016, 4), [[0, 0.06]]), polyFrames([[xS, 0.68, 0.5], [-xS, 0.68, 0.5]]), { crease: 35 });
  m.quad(mat, [-xS, ySeat, 0.5], [xS, ySeat, 0.5], [xS, ySeat, zB1], [-xS, ySeat, zB1]);
  m.add(cushion({ w: 0.92, d: 0.74, h: 0.12 }), T(0, ySeat, 0.03));
  const yc = yArm - 0.22, colProf = P([[0, yP], [0.07, yP], [0.07, yP + 0.03]], bead(0.058, yP + 0.03, yP + 0.065, 0.014, 3), qarc([0.058, yP + 0.065], [0.042, yP + 0.1], false, 3), [[0.04, yP + 0.11], [0.038, yc - 0.2]], bead(0.038, yc - 0.2, yc - 0.175, 0.012, 3), qarc([0.04, yc - 0.17], [0.07, yc - 0.07], false, 4), [[0.076, yc - 0.07], [0.076, yc - 0.03], [0, yc - 0.03]]);
  for (const sx of [-1, 1]) {
    const side = new Mesh(), a = 0.17, zc = (zB1 + zF) / 2, xo = xW - 0.045;
    const slab = panelSlab(mat, -(zF - zB1) / 2, yP, (zF - zB1) / 2, yArm, [-0.225, 0.225].map((cc) => moveOutline(trefoilOutline(a, yP + 0.14, yP + 0.6, { n: 24 }), cc)), 0.045, inlay);
    side.add(slab, X(T(xo, 0, zc), RY(PI / 2)));                          // show face → +X
    side.quad(mat, [xS, yP, zB1], [xS, yP, zF], [xS, yArm, zF], [xS, yArm, zB1]);   // inner face toward the seat
    side.quad(mat, [xS, yP, zF], [xW, yP, zF], [xW, yArm, zF], [xS, yArm, zF]);     // front end
    side.quad(mat, [xS, yArm, zF], [xW, yArm, zF], [xW, yArm, zB1], [xS, yArm, zB1]); // top under the arm cap
    side.add(new Mesh().lathe(mat, colProf, { seg: 10 }), T((xS + xW) / 2, 0, zF + 0.035));
    // arm cap: a band running forward and rolling down into a volute
    const sc = scroll2({ a0: 0, stem: 0.9, r0: 0.135, r1: 0.04, turns: 1.3, dir: -1, step: 0.15, da: 0.3 });
    const pts = sc.map((q) => [(xS + xW) / 2, yArm + 0.03 + q[1], zB1 + q[0]]);
    bar(side, mat, pts, 0.06, xW - xS + 0.05, { plane: [1, 0, 0], ch: 0.014 });
    const eye = pts[pts.length - 1];
    for (const s2 of [-1, 1]) side.add(new Mesh().lathe(gilt, [[0.05, 0], [0.042, 0.012], [0.03, 0.02], [0.014, 0.03], [0, 0.032]], { seg: 10 }), X(T(eye[0] + s2 * ((xW - xS) / 2 + 0.025), eye[1], eye[2]), RZ(-s2 * PI / 2)));
    m.add(side, sx > 0 ? null : S(-1, 1, 1));
  }
  // back: two trefoil-headed lights and a quatrefoil, cut as blind tracery in a tall panel
  const light = (x) => moveOutline(trefoilOutline(0.27, ySeat + 0.16, 2.0, { n: 30 }), x);
  const backSlab = panelSlab(mat, -xW, yP, xW, yGab, [light(-0.35), light(0.35), foilOutline([0, 2.63], 0.2, 4, { k: 0.46 })], 0.06, inlay);
  m.add(backSlab, T(0, 0, zB1 - 0.06));
  m.box(mat, [-xW, yP, zB0], [xW, yGab, zB1], { skip: 'yzZ' });
  // gilt rolls framing the lights
  for (const x of [-0.35, 0.35]) { const l0 = light(x), ol = l0.slice(1).concat([l0[0]]); m.sweep(gilt, [[0.016, 0], [0.016, 0.012], [0, 0.02], [-0.016, 0.012], [-0.016, 0]], softFrames(ol.map((q) => [q[0], q[1], zB1]), [0, 0, 1]), { crease: 50, noCollide: true }); }
  m.add(ringAt(gilt, [0, 2.63, zB1], [0, 0, 1], 0.235, 0.016, { seg: 28, sides: 6 }));
  // plain sunk panel on the rear
  m.add(panelSlab(mat, -xW, yP, xW, yGab, [[[-0.62, 0.45], [0.62, 0.45], [0.62, 2.75], [-0.62, 2.75]]], 0.03, mat), X(T(0, 0, zB0 + 0.03), RY(PI)));
  // gable with a pierced quatrefoil, coping, crockets, finial
  const zg0 = zB0 + 0.03, zg1 = zB1 - 0.03, zgc = (zg0 + zg1) / 2, gy = 3.37;
  m.extrude(mat, [[-xW, yGab], [xW, yGab], [0, yApex]], [foilOutline([0, gy], 0.215, 4, { k: 0.46 })], zg0, zg1);
  m.add(ringAt(gilt, [0, gy, zg1], [0, 0, 1], 0.25, 0.016, { seg: 28, sides: 6 }));
  const ext = 0.07, sl = (yApex - yGab) / xW, rake = [[-xW - ext, yGab - ext * sl, zgc], [0, yApex + 0.02, zgc], [xW + ext, yGab - ext * sl, zgc]], gw = (zg1 - zg0) / 2 + 0.05;
  m.sweep(mat, [[0, -gw], [0.035, -gw], [0.07, -0.035], [0.095, 0], [0.07, 0.035], [0.035, gw], [0, gw]], polyFrames(rake, { up: [0, 0, 1] }), { closed: true, caps: true, crease: 35 });
  const croc = crocket(gilt, 1), L = Math.hypot(xW, yApex - yGab), ux = xW / L, uy = (yApex - yGab) / L;
  for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) {
    const t = 0.1 + 0.17 * i, px = sx * xW * (1 - t), py = yGab + (yApex - yGab) * t;
    const xa = [-sx * ux, uy, 0], ya = [sx * uy, ux, 0], za = cross(xa, ya);
    m.add(croc, basis(xa, ya, za, [px + ya[0] * 0.088, py + ya[1] * 0.088, zgc]));
  }
  m.add(finial(gilt, 1.1), T(0, yApex + 0.06, zgc));
  // cornice between panel and gable
  m.sweep(mat, P([[0, -0.05], [0.02, -0.05]], qarc([0.02, -0.05], [0.055, -0.01], false, 3), [[0.065, -0.01], [0.065, 0.02], [0.04, 0.045], [0, 0.045]]), polyFrames([[xW, yGab, zB1], [-xW, yGab, zB1]]), { crease: 35 });
  // flanking pinnacles
  for (const sx of [-1, 1]) m.add(pinnacle({ mat, gilt, w: 0.17, h: 3.28, spire: 1.02 }), T(sx * (xW + 0.085), 0, zgc));
  // footstool
  if (c.footstool) {
    const f = new Mesh();
    mouldRect(f, mat, 0.74, 0.3, P([[0.035, 0], [0.035, 0.04]], qarc([0.035, 0.04], [0.012, 0.065], false, 3), [[0.012, 0.15]], qarc([0.012, 0.15], [0.035, 0.175], false, 3), [[0.04, 0.175], [0.04, 0.2]]), { top: true, opt: { crease: 35 } });
    f.add(cushion({ w: 0.7, d: 0.28, h: 0.06, tassels: false }), T(0, 0.2, 0));
    m.add(f, T(0, 0, 0.95));
  }
  return m;
}

// ───────────────────────────────────────── altar

/** Small turned candlestick with a candle. o.h (0.42), o.mat ('bronze'), o.candle height. Origin under the foot. */
export function candlestick(o = {}) {
  const h = o.h ?? 0.42, mat = o.mat || 'bronze', m = new Mesh(), k = h / 0.42;
  m.lathe(mat, P([[0, 0], [0.078 * k, 0], [0.08 * k, 0.012 * k]], qarc([0.08 * k, 0.012 * k], [0.03 * k, 0.05 * k], false, 3), [[0.016 * k, 0.07 * k], [0.014 * k, 0.16 * k]], bead(0.014 * k, 0.16 * k, 0.2 * k, 0.02 * k, 4), [[0.012 * k, 0.21 * k], [0.012 * k, 0.33 * k]], bead(0.012 * k, 0.33 * k, 0.355 * k, 0.012 * k, 3), qarc([0.012 * k, 0.36 * k], [0.055 * k, 0.405 * k], false, 3), [[0.06 * k, 0.405 * k], [0.06 * k, 0.42 * k], [0.05 * k, 0.418 * k], [0.02 * k, 0.408 * k], [0, 0.408 * k]]), { seg: 10 });
  m.add(candle({ h: o.candle ?? 0.3, r: 0.02 * k, seed: o.seed }), T(0, 0.408 * k, 0));
  return m;
}

/**
 * Stone altar 2.4 × 1.0 × 1.05 m: moulded plinth, front arcade of five trefoil panels between colonnettes, mensa with a
 * hollow-chamfered edge, a fair linen hanging at both ends, two bronze candlesticks (anchors 'candle') and a gilt standing cross.
 * Origin at the centre of the base on the floor; the arcaded front looks to +Z.
 */
export function altar(o = {}) {
  const mat = o.mat || 'trim', m = new Mesh(), hw = 1.1, hd = 0.4, y0 = 0.1, y1 = 0.92;
  mouldRect(m, mat, 2 * hw, 2 * hd, P([[0.05, 0], [0.05, 0.055]], qarc([0.05, 0.055], [0.012, y0 - 0.008], false, 3), [[0, y0]]), { opt: { crease: 35 } });
  const a = 0.15, cx = [-0.84, -0.42, 0, 0.42, 0.84];
  m.add(panelSlab(mat, -hw, y0, hw, y1, cx.map((x) => moveOutline(trefoilOutline(a, y0 + 0.1, y0 + 0.47, { n: 24 }), x)), 0.045), T(0, 0, hd - 0.045));
  m.box(mat, [-hw, y0, -hd], [hw, y1, hd - 0.045], { skip: 'yYZxX' });
  for (const sx of [-1, 1]) m.add(panelSlab(mat, -hd, y0, hd, y1, [moveOutline(trefoilOutline(0.2, y0 + 0.1, y0 + 0.42, { n: 24 }), 0)], 0.045), X(T(sx * (hw - 0.045), 0, 0), RY(sx * PI / 2)));
  for (let i = 0; i <= 5; i++) { // colonnettes between the panels
    const x = -1.05 + i * 0.42;
    m.add(new Mesh().lathe(mat, P([[0, y0], [0.045, y0], [0.045, y0 + 0.025]], qarc([0.045, y0 + 0.025], [0.028, y0 + 0.06], false, 2), [[0.026, y0 + 0.07], [0.026, y1 - 0.11]], bead(0.026, y1 - 0.11, y1 - 0.09, 0.008, 2), qarc([0.027, y1 - 0.085], [0.046, y1 - 0.035], false, 3), [[0.05, y1 - 0.035], [0.05, y1 - 0.004], [0, y1 - 0.004]]), { seg: 8 }), T(x, 0, hd + 0.03));
  }
  // mensa
  mouldRect(m, mat, 2 * hw, 2 * hd, P([[-0.02, 0], [0.01, 0]], qarc([0.01, 0], [0.09, 0.055], false, 4), [[0.1, 0.055], [0.1, 0.13]]), { y: y1, top: true, bottom: true, opt: { crease: 35 } });
  const yt = y1 + 0.13, ex = hw + 0.1 + 0.006, hang = 0.34, dz = hd + 0.1 - 0.035;
  // fair linen: over the top and down both ends, in soft pleats
  sheet(m, 'wax', 20, 16, (u, v) => {
    const z = -dz + 2 * dz * v;
    if (u <= 0.2) { const t = 1 - u / 0.2; return [-ex - (0.022 + 0.02 * Math.sin(v * 21 + 1)) * Math.sqrt(t) + 0.012 * t * t, yt + 0.004 - hang * t + 0.014 * Math.sin(v * 9) * t * t, z * (1 - 0.02 * t)]; }
    if (u >= 0.8) { const t = (u - 0.8) / 0.2; return [ex + (0.022 + 0.02 * Math.sin(v * 19 + 2)) * Math.sqrt(t) - 0.012 * t * t, yt + 0.004 - hang * t + 0.014 * Math.sin(v * 8 + 1) * t * t, z * (1 - 0.02 * t)]; }
    return [-ex + 2 * ex * (u - 0.2) / 0.6, yt + 0.004, z];
  }, { th: 0.004, opt: { crease: 50, noCollide: true } });
  for (const sx of [-1, 1]) m.add(candlestick({ seed: 5 + sx }), T(sx * 0.78, yt + 0.006, -0.08));
  // standing cross
  const cr = new Mesh();
  cr.lathe('gold', P([[0, 0], [0.085, 0], [0.085, 0.014]], qarc([0.085, 0.014], [0.03, 0.06], false, 3), [[0.02, 0.075]], bead(0.02, 0.075, 0.115, 0.022, 4), [[0.016, 0.125], [0.016, 0.15], [0, 0.15]]), { seg: 10 });
  cr.box('gold', [-0.019, 0.14, -0.011], [0.019, 0.68, 0.011], { ch: 0.004 });
  cr.box('gold', [-0.15, 0.49, -0.0105], [0.15, 0.528, 0.0105], { ch: 0.004 });
  for (const [x, y] of [[-0.15, 0.509], [0.15, 0.509], [0, 0.68]]) cr.box('gold', [x - 0.03, y - 0.03, -0.013], [x + 0.03, y + 0.03, 0.013], { ch: 0.008 });
  m.add(cr, T(0, yt + 0.006, -0.26));
  return m;
}

// ───────────────────────────────────────── tomb chest

/**
 * Tomb chest 2.3 × 0.9 × 0.95 m in dressed stone: stepped plinth, sides arcaded with trefoil-headed blind panels between
 * little offset buttresses (five panels on the long sides, two on the ends), moulded top slab. The top is flat at y = 0.95
 * to take an effigy. Origin at the centre of the base on the floor, long axis X. o.mat ('trim').
 */
export function tombChest(o = {}) {
  const mat = o.mat || 'trim', m = new Mesh(), hw = 1.05, hd = 0.35, y0 = 0.14, y1 = 0.82, dp = 0.035;
  mouldRect(m, mat, 2 * hw, 2 * hd, P([[0.1, 0], [0.1, 0.085], [0.072, 0.11], [0.072, 0.118]], qarc([0.072, 0.118], [0.04, y0 - 0.004], false, 3), [[0.035, y0]]), { opt: { crease: 35 } });
  const butt = (wd) => new Mesh().extrude(mat, [[0, y0], [0.075, y0], [0.075, y0 + 0.3], [0.048, y0 + 0.35], [0.048, y1 - 0.1], [0, y1 - 0.03]], [], -wd / 2, wd / 2, { back: true });
  const longSide = new Mesh(), cx = [-0.84, -0.42, 0, 0.42, 0.84];
  longSide.add(panelSlab(mat, -hw, y0, hw, y1, cx.map((x) => moveOutline(trefoilOutline(0.155, y0 + 0.1, y0 + 0.4, { n: 22, point: 0.3 }), x)), dp), T(0, 0, hd));
  for (let i = 0; i <= 5; i++) longSide.add(butt(0.06), X(T(-hw + i * 0.42, 0, hd + dp), RY(-PI / 2)));
  m.add(longSide).add(longSide, RY(PI));
  const end = new Mesh();
  end.add(panelSlab(mat, -hd, y0, hd, y1, [-0.175, 0.175].map((x) => moveOutline(trefoilOutline(0.125, y0 + 0.1, y0 + 0.42, { n: 22, point: 0.3 }), x)), dp), T(0, 0, hw));
  end.add(butt(0.05), X(T(0, 0, hw + dp), RY(-PI / 2)));
  m.add(end, RY(PI / 2)).add(end, RY(-PI / 2));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(mat, [sx * (hw + dp) - 0.04, y0, sz * (hd + dp) - 0.04], [sx * (hw + dp) + 0.04, y1 + 0.03, sz * (hd + dp) + 0.04], { skip: 'y', ch: 0.01 }); // clasping corner piers
  mouldRect(m, mat, 2 * (hw + dp), 2 * (hd + dp), P([[-0.01, 0], [0.012, 0]], qarc([0.012, 0], [0.05, 0.04], false, 3), [[0.058, 0.04], [0.058, 0.055]], qarc([0.058, 0.055], [0.065, 0.075], true, 2), [[0.065, 0.118], [0.053, 0.13]]), { y: y1, top: true, bottom: true, opt: { crease: 35 } });
  return m;
}

// ───────────────────────────────────────── tables and seats

function slabEnd(mat, half, th, hole) {
  const poly = half.concat(half.slice(1, -1).reverse().map((q) => [-q[0], q[1]]));
  return grain(new Mesh().extrude(mat, poly, hole ? [hole] : [], -th / 2, th / 2, { tint: 'rand' }), [0, 1, 0]);
}

/**
 * Trestle table: planked oak top on shaped slab-end trestles tied by a stretcher with tusk-wedged through-tenons.
 * o.len (4.2, up to ≈ 8), o.w (0.95), o.h (0.78). Origin at the centre on the floor, long axis X.
 */
export function longTable(o = {}) {
  const len = o.len ?? 4.2, w = o.w ?? 0.95, h = o.h ?? 0.78, m = new Mesh(), rg = RNG(o.seed ?? 21), tt = 0.06, k = w / 0.95, yu = h - tt;
  const half = [[0, 0.14], [0.16 * k, 0.12], [0.24 * k, 0.05], [0.27 * k, 0], [0.4 * k, 0], [0.4 * k, 0.06], [0.33 * k, 0.12], [0.24 * k, 0.2], [0.17 * k, 0.33], [0.16 * k, 0.45], [0.2 * k, 0.56], [0.3 * k, 0.64], [0.36 * k, 0.67], [0.36 * k, yu], [0, yu]];
  const nt = Math.max(2, Math.round(len / 2.6) + 1), xe = len / 2 - 0.5;
  for (let i = 0; i < nt; i++) {
    const x = -xe + 2 * xe * i / (nt - 1);
    m.add(slabEnd('oak', half, 0.06, foilOutline([0, 0.52], 0.065, 3, { k: 0.48 })), X(T(x, 0, 0), RY(PI / 2)));
    m.add(wood('oak', [x - 0.11, yu - 0.04, -w / 2 + 0.06], [x - 0.035, yu, w / 2 - 0.06], 'z')); // cleat under the top
  }
  m.add(wood('oak', [-xe - 0.17, 0.27, -0.035], [xe + 0.17, 0.39, 0.035], 'x', { ch: 0.01 }));
  for (const sx of [-1, 1]) { // tusk wedges
    m.add(wood('oak_pale', [-0.016, 0.2, -0.02], [0.016, 0.46, 0.02], 'y', { ch: 0.004 }), X(T(sx * (xe + 0.066), 0, 0), RZ(sx * 0.12), T(0, -0.0, 0)));
  }
  const np = Math.max(3, Math.round(w / 0.24)), pw = w / np;
  for (let i = 0; i < np; i++) {
    const z0 = -w / 2 + i * pw, d0 = rg() * 0.03, d1 = rg() * 0.03;
    m.add(wood('oak', [-len / 2 + d0, yu, z0 + 0.0015], [len / 2 - d1, h + (rg() - 0.5) * 0.004, z0 + pw - 0.0015], 'x', { ch: 0.007 }));
  }
  return m;
}

/** Plain bench: plank seat on slab ends with a V-cut foot, side rails pegged through. o.len (2.2), o.h (0.46). Long axis X. */
export function bench(o = {}) {
  const len = o.len ?? 2.2, h = o.h ?? 0.46, m = new Mesh(), xe = len / 2 - 0.16, st = 0.045, yu = h - st;
  const half = [[0, 0.11], [0.055, 0], [0.145, 0], [0.135, yu], [0, yu]];
  for (const sx of [-1, 1]) {
    m.add(slabEnd('oak', half, 0.04), X(T(sx * xe, 0, 0), RY(PI / 2)));
    for (const sz of [-1, 1]) for (const y of [yu - 0.07, yu - 0.035]) peg(m, 'oak_pale', [sx * xe, y, sz * 0.116], [0, 0, sz], 0.008, 0.004);
  }
  for (const sz of [-1, 1]) m.add(wood('oak', [-xe - 0.05, yu - 0.1, sz * 0.105 - 0.011], [xe + 0.05, yu - 0.005, sz * 0.105 + 0.011], 'x'));
  m.add(wood('oak', [-len / 2, yu, -0.155], [len / 2, h, 0.155], 'x', { ch: 0.008 }));
  return m;
}

/**
 * Panelled high-backed chair for the dais: pegged frame-and-panel box chair, a trefoil-headed arch carved in the back panel,
 * turned finials, red cushion. 0.7 wide × 0.58 deep × 1.82 high, seat at 0.48. Origin centre of the footprint, facing +Z.
 */
export function highChair(o = {}) {
  const w = o.w ?? 0.7, d = o.d ?? 0.58, m = new Mesh(), hw = w / 2, hd = d / 2, ps = 0.058, ys = 0.48, ya = 0.74, yb = 1.7;
  const post = (x, z, top) => m.add(wood('oak', [x - ps / 2, 0, z - ps / 2], [x + ps / 2, top, z + ps / 2], 'y', { ch: 0.008 }));
  const xp = hw - ps / 2, zp = hd - ps / 2;
  for (const sx of [-1, 1]) { post(sx * xp, zp, ya); post(sx * xp, -zp, yb); }
  const railX = (z, y0, y1, th = 0.04) => m.add(wood('oak', [-xp + ps / 2, y0, z - th / 2], [xp - ps / 2, y1, z + th / 2], 'x'));
  const railZ = (x, y0, y1, th = 0.04) => m.add(wood('oak', [x - th / 2, y0, -zp + ps / 2], [x + th / 2, y1, zp - ps / 2], 'z'));
  const panX = (z, y0, y1) => m.add(wood('oak', [-xp + ps / 2, y0, z - 0.008], [xp - ps / 2, y1, z + 0.008], 'y', { ch: 0 }));
  const panZ = (x, y0, y1) => m.add(wood('oak', [x - 0.008, y0, -zp + ps / 2], [x + 0.008, y1, zp - ps / 2], 'y', { ch: 0 }));
  // front
  railX(zp, 0.07, 0.15); railX(zp, ys - 0.1, ys - 0.02); panX(zp, 0.15, ys - 0.1);
  // back
  railX(-zp, 0.07, 0.15); railX(-zp, ys - 0.1, ys - 0.02); railX(-zp, 0.9, 0.98); railX(-zp, yb - 0.16, yb - 0.04, 0.045);
  panX(-zp, 0.15, ys - 0.1); panX(-zp, ys - 0.02, 0.9);
  m.add(wood('oak', [-xp + ps / 2, 0.98, -zp - 0.008], [xp - ps / 2, yb - 0.16, -zp + 0.002], 'y', { ch: 0 }));
  // carved head in the tall back panel
  const hp = panelSlab('oak', -xp + ps / 2, 0.98, xp - ps / 2, yb - 0.16, [trefoilOutline(0.19, 1.04, 1.3, { n: 22, point: 0.3 })], 0.012);
  m.add(grain(hp, [0, 1, 0]), T(0, 0, -zp + 0.004));
  // sides
  for (const sx of [-1, 1]) { const x = sx * xp; railZ(x, 0.07, 0.15); railZ(x, ys - 0.1, ys - 0.02); railZ(x, ya - 0.09, ya - 0.02); panZ(x, 0.15, ys - 0.1); panZ(x, ys - 0.02, ya - 0.09);
    m.add(wood('oak', [x - 0.05, ya - 0.02, -zp - 0.0], [x + 0.05, ya + 0.012, zp + 0.05], 'z', { ch: 0.01 })); }
  // pegs at the joints
  for (const sx of [-1, 1]) for (const y of [0.11, ys - 0.06]) { for (const dx of [-0.012, 0.012]) peg(m, 'oak_pale', [sx * xp + dx, y, zp + ps / 2], [0, 0, 1], 0.006, 0.003); }
  for (const sx of [-1, 1]) for (const y of [0.94, yb - 0.1]) peg(m, 'oak_pale', [sx * xp, y, -zp + ps / 2], [0, 0, 1], 0.006, 0.003);
  // seat, cresting, finials, cushion
  m.add(wood('oak', [-hw + 0.004, ys - 0.02, -zp + 0.02], [hw - 0.004, ys + 0.012, hd + 0.02], 'x', { ch: 0.008 }));
  const cr = P([[0.0225, 0], [0.0345, 0]], qarc([0.0345, 0], [0.0575, 0.03], false, 3), [[0.0625, 0.03], [0.0625, 0.05], [0.0425, 0.065]]);
  m.sweep('oak', cr.concat(cr.slice().reverse().map((q) => [-q[0], q[1]])), polyFrames([[hw + 0.012, yb - 0.04, -zp], [-hw - 0.012, yb - 0.04, -zp]]), { closed: true, caps: true, tint: 'rand' });
  for (const sx of [-1, 1]) m.add(new Mesh().lathe('oak', P([[0.024, 0], [0.024, 0.02], [0.014, 0.03]], bead(0.014, 0.035, 0.1, 0.022, 5), [[0.01, 0.105], [0.006, 0.125], [0, 0.13]]), { seg: 8, tint: 'rand' }), T(sx * xp, yb, -zp));
  if (o.cushion !== false) m.add(cushion({ w: w - 0.16, d: d - 0.14, h: 0.07, tassels: false }), T(0, ys + 0.012, 0.02));
  return m;
}

// ───────────────────────────────────────── table setting

const plate = (mat) => new Mesh().lathe(mat, [[0, 0], [0.085, 0], [0.13, 0.014], [0.133, 0.019], [0.126, 0.019], [0.088, 0.008], [0, 0.007]], { seg: 10, noCollide: true });
const goblet = (mat) => new Mesh().lathe(mat, P([[0, 0], [0.038, 0], [0.036, 0.006], [0.012, 0.015], [0.009, 0.05]], bead(0.009, 0.05, 0.066, 0.008, 3), [[0.009, 0.076], [0.02, 0.086], [0.036, 0.11], [0.041, 0.15], [0.042, 0.166], [0.038, 0.165], [0.035, 0.12], [0.018, 0.094], [0, 0.09]]), { seg: 8, noCollide: true });
function jug(mat) {
  const m = new Mesh();
  m.lathe(mat, P([[0, 0], [0.06, 0], [0.062, 0.012], [0.058, 0.02]], spline([[0.07, 0.04], [0.086, 0.095], [0.074, 0.16], [0.048, 0.215], [0.046, 0.25], [0.054, 0.275]], 3), [[0.05, 0.276], [0.043, 0.25], [0.042, 0.22], [0, 0.21]]), { seg: 10, noCollide: true });
  tube(m, mat, spline([[0.05, 0.25, 0], [0.105, 0.245, 0], [0.125, 0.18, 0], [0.085, 0.09, 0]], 4), 0.008, { seg: 5, plane: [0, 0, 1], opt: { noCollide: true } });
  return m;
}
/**
 * Things on a laid table: plates or trenchers, goblets, knives at each place; jugs, loaves and candlesticks down the middle.
 * o.len (table length, 4), o.w (table width, 0.95), o.rich (gilt goblets), o.seed. Origin: centre of the table TOP surface (y = 0), long axis X.
 * Anchors 'candle'.
 */
export function tableSetting(o = {}) {
  const len = o.len ?? 4, w = o.w ?? 0.95, rg = RNG(o.seed ?? 31), m = new Mesh(), pew = 'lead', gob = o.rich ? 'gold' : 'lead';
  const P1 = plate(pew), G1 = goblet(gob), J1 = jug(pew), n = Math.max(1, Math.floor((len - 0.5) / 0.75)), pitch = (len - 0.6) / n;
  for (const sz of [-1, 1]) for (let i = 0; i < n; i++) {
    if (rg() < 0.12) continue;
    const x = -len / 2 + 0.3 + pitch * (i + 0.5) + (rg() - 0.5) * 0.08, z = sz * (w / 2 - 0.19), ry = RY(rg() * TAU);
    if (rg() < 0.6) m.add(P1, X(T(x, 0, z), ry)); else m.add(wood('oak_pale', [-0.1, 0, -0.08], [0.1, 0.012, 0.08], 'x', { ch: 0.003 }), X(T(x, 0, z), RY((rg() - 0.5) * 0.3)));
    m.add(G1, X(T(x + 0.17 * sz, 0, z - sz * 0.1), ry));
    const kn = new Mesh(); kn.box('steel', [0, 0, -0.008], [0.13, 0.002, 0.008]); kn.box('oak', [-0.085, 0, -0.007], [0, 0.012, 0.007], { ch: 0.003 });
    m.add(kn, X(T(x - 0.18 * sz, 0.001, z), RY(PI / 2 * sz + (rg() - 0.5) * 0.4)));
  }
  const nc = Math.max(1, Math.round(len / 1.3));
  for (let i = 0; i < nc; i++) {
    const x = -len / 2 + len * (i + 0.5) / nc, r = i % 3;
    if (r === 0) m.add(candlestick({ h: 0.24, mat: pew, candle: 0.2, seed: i }), T(x, 0, (rg() - 0.5) * 0.06));
    else if (r === 1) m.add(J1, X(T(x, 0, (rg() - 0.5) * 0.1), RY(rg() * TAU)));
    else { m.add(wood('oak_pale', [-0.17, 0, -0.12], [0.17, 0.014, 0.12], 'x', { ch: 0.004 }), X(T(x, 0, 0), RY((rg() - 0.5) * 0.5))); m.add(mound(new Mesh(), 'oak_pale', 0.115, 0.095, 0.075, { seed: i + 3, rough: 0.1, crease: 70, seg: 9, rings: 3, tint: 40 }), T(x, 0.014, 0)); }
  }
  return m;
}

// ───────────────────────────────────────── lectern

/** An open book lying on y = 0, spine along Z. 0.44 wide open × 0.3 tall. o.mat cover ('cloth_red'). */
export function book(o = {}) {
  const m = new Mesh(), bw = 0.21, bh = 0.3, n = 8, top = (x) => 0.008 + 0.03 * (1 - Math.exp(-x / 0.022)) - 0.007 * (x / bw);
  for (const sx of [-1, 1]) {
    const poly = [[0, 0.007], [bw, 0.007]]; for (let i = n; i >= 0; i--) { const x = bw * i / n; poly.push([x, top(x)]); }
    const pg = new Mesh().extrude('wax', poly, [], -bh / 2, bh / 2, { tint: 'rand', crease: 50 });
    m.add(pg, sx > 0 ? null : S(-1, 1, 1));
    m.box(o.mat || 'velvet', [sx > 0 ? 0 : -bw - 0.008, 0, -bh / 2 - 0.008], [sx > 0 ? bw + 0.008 : 0, 0.007, bh / 2 + 0.008], { skip: sx > 0 ? 'x' : 'X' });      // (velvet: still cloth — cloth_red is the banners', which sway in the wind)
  }
  m.quad('cloth_red', [0.004, top(0.004) + 0.001, -bh * 0.1], [0.004, top(0.004) + 0.001, bh / 2 + 0.05], [0.014, top(0.014) + 0.001, bh / 2 + 0.05], [0.014, top(0.014) + 0.001, -bh * 0.1], { noCollide: true, uv: [[0.25, 0.75], [0.25, 0.8], [0.27, 0.8], [0.27, 0.75]] });
  return m;
}

/**
 * Oak lectern: sloped desk with a book-stop on an octagonal pillar rising from a cross foot with four knee braces; an open book lies on it.
 * ≈ 0.6 wide × 0.7 deep × 1.36 high; the reader stands at +Z. Origin centre of the foot on the floor. o.book (true).
 */
export function lectern(o = {}) {
  const m = new Mesh();
  m.add(wood('oak', [-0.36, 0, -0.045], [0.36, 0.09, 0.045], 'x', { ch: 0.02 }));
  m.add(wood('oak', [-0.045, 0, -0.36], [0.045, 0.084, 0.36], 'z', { ch: 0.02 }));
  m.add(grain(new Mesh().lathe('oak', P([[0.1, 0.06], [0.1, 0.12]], qarc([0.1, 0.12], [0.06, 0.2], false, 3), [[0.055, 0.22], [0.052, 0.98]], bead(0.052, 0.98, 1.01, 0.012, 3), qarc([0.054, 1.015], [0.1, 1.08], false, 3), [[0.105, 1.08], [0.105, 1.11], [0, 1.11]]), { seg: 8, a0: PI / 8, a1: PI / 8 + TAU, crease: 30, tint: 'rand' }), [0, 1, 0]));
  for (let i = 0; i < 4; i++) { // knee braces
    const a = i * PI / 2, c = Math.cos(a), s = Math.sin(a), pts = spline([[0.3, 0.085], [0.2, 0.13], [0.1, 0.26], [0.055, 0.42]], 4).map((q) => [q[0] * c, q[1], q[0] * s]);
    bar(m, 'oak', pts, 0.04, 0.035, { plane: [-s, 0, c], opt: { tint: 'rand' } });
  }
  const desk = new Mesh();
  desk.add(wood('oak', [-0.29, 0, -0.22], [0.29, 0.03, 0.22], 'x', { ch: 0.006 }));
  desk.add(wood('oak', [-0.29, 0.03, 0.185], [0.29, 0.06, 0.22], 'x', { ch: 0.006 }));
  if (o.book !== false) desk.add(book(), T(0, 0.03, -0.015));
  m.add(desk, X(T(0, 1.2, 0.03), RX(0.55)));
  for (const sx of [-1, 1]) m.add(grain(new Mesh().extrude('oak', [[-0.2, 1.11], [0.2, 1.11], [0.215, 1.085 + 0.02], [-0.16, 1.31]], [], -0.015, 0.015, { tint: 'rand' }), [1, 0, 0]), X(T(sx * 0.12, 0, 0), RY(-PI / 2)));
  return m;
}

// ───────────────────────────────────────── chest

/**
 * Iron-bound oak chest with a barrel lid: 1.1 × 0.55 × 0.62 m. Three straps over the lid, corner irons, lock plate with hasp,
 * ring handles on the ends. Origin centre of the footprint on the floor, front to +Z.
 */
export function chest(o = {}) {
  const w = o.w ?? 1.1, d = o.d ?? 0.55, m = new Mesh(), hw = w / 2, hd = d / 2, y0 = 0.045, yb = 0.4, rise = 0.19, th = 0.028;
  for (const sx of [-1, 1]) m.add(wood('oak', [sx * (hw - 0.14) - 0.04, 0, -hd + 0.01], [sx * (hw - 0.14) + 0.04, y0, hd - 0.01], 'z', { ch: 0.01 }));
  const bh = (yb - y0) / 2;
  for (let i = 0; i < 2; i++) {
    const ya = y0 + i * bh + 0.0015, yz = y0 + (i + 1) * bh - 0.0015;
    for (const sz of [-1, 1]) m.add(wood('oak', [-hw, ya, sz * hd - (sz > 0 ? th : 0)], [hw, yz, sz * hd + (sz > 0 ? 0 : th)], 'x'));
    for (const sx of [-1, 1]) m.add(wood('oak', [sx * hw - (sx > 0 ? th : 0), ya, -hd + th], [sx * hw + (sx > 0 ? 0 : th), yz, hd - th], 'z'));
  }
  m.add(wood('oak', [-hw + th, y0, -hd + th], [hw - th, y0 + 0.02, hd - th], 'x', { ch: 0 }));
  // barrel lid of staves
  const R = (hd * hd + rise * rise) / (2 * rise), cy = yb + rise - R, a0 = Math.asin(hd / R), ns = 7, lid = new Mesh();
  for (let i = 0; i < ns; i++) {
    const t0 = -a0 + 2 * a0 * i / ns + 0.004, t1 = -a0 + 2 * a0 * (i + 1) / ns - 0.004, poly = [];
    for (let j = 0; j <= 2; j++) { const t = t0 + (t1 - t0) * j / 2; poly.push([R * Math.sin(t), cy + R * Math.cos(t)]); }
    for (let j = 2; j >= 0; j--) { const t = t0 + (t1 - t0) * j / 2; poly.push([(R - th) * Math.sin(t), cy + (R - th) * Math.cos(t)]); }
    lid.extrude('oak', poly, [], -hw, hw, { tint: 'rand' });
  }
  for (const sx of [-1, 1]) { // lunette boards closing the ends
    const lun = []; for (let j = 0; j <= 8; j++) { const t = a0 - 2 * a0 * j / 8; lun.push([(R - th) * Math.sin(t), cy + (R - th) * Math.cos(t)]); }
    lun.push([-(R - th) * Math.sin(a0), yb], [(R - th) * Math.sin(a0), yb]);
    lid.extrude('oak', lun, [], sx * hw - (sx > 0 ? th : 0), sx * hw + (sx > 0 ? 0 : th), { tint: 'rand' });
  }
  m.add(grain(lid, [0, 0, 1]), RY(-PI / 2));
  // iron straps over the lid, nails
  for (const x of [-hw + 0.13, 0, hw - 0.13]) {
    const pts = [[x, y0 + 0.02, hd + 0.003], [x, yb, hd + 0.003]];
    for (let j = 0; j <= 10; j++) { const t = a0 - 2 * a0 * j / 10; pts.push([x, cy + (R + 0.003) * Math.cos(t), (R + 0.003) * Math.sin(t)]); }
    pts.push([x, yb, -hd - 0.003], [x, y0 + 0.02, -hd - 0.003]);
    bar(m, 'iron', pts, 0.006, 0.05, { plane: [1, 0, 0], opt: { noCollide: true } });
    for (const y of [y0 + 0.07, yb - 0.07]) for (const sz of [-1, 1]) nail(m, 'iron', [x, y, sz * (hd + 0.006)], [0, 0, sz], 0.018, 0.009);
    for (let j = 1; j < 4; j++) { const t = a0 - 2 * a0 * j / 4; nail(m, 'iron', [x, cy + (R + 0.006) * Math.cos(t), (R + 0.006) * Math.sin(t)], [0, Math.cos(t), Math.sin(t)], 0.018, 0.009); }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [y0 + 0.03, yb - 0.09]) { // corner irons
    m.box('iron', [sx * (hw - 0.1), y, sz * hd], [sx * (hw + 0.004), y + 0.05, sz * (hd + 0.004)], { tint: 'rand' });
    m.box('iron', [sx * hw, y, sz * (hd - 0.1)], [sx * (hw + 0.004), y + 0.05, sz * (hd + 0.004)], { tint: 'rand' });
    nail(m, 'iron', [sx * (hw - 0.05), y + 0.025, sz * (hd + 0.004)], [0, 0, sz], 0.016, 0.008); nail(m, 'iron', [sx * (hw + 0.004), y + 0.025, sz * (hd - 0.05)], [sx, 0, 0], 0.016, 0.008);
  }
  // lock plate and hasp
  m.extrude('iron', [[-0.055, yb - 0.17], [0, yb - 0.2], [0.055, yb - 0.17], [0.055, yb - 0.05], [0.03, yb - 0.03], [-0.03, yb - 0.03], [-0.055, yb - 0.05]], [], hd, hd + 0.008, { back: false });
  m.box('iron', [-0.018, yb - 0.12, hd + 0.008], [0.018, yb + 0.02, hd + 0.016], { tint: 'rand' });
  m.box('dark', [-0.006, yb - 0.16, hd + 0.008], [0.006, yb - 0.135, hd + 0.0095]);
  for (const sx of [-1, 1]) { // ring handles
    tube(m, 'iron', [[sx * (hw + 0.002), 0.3, -0.03], [sx * (hw + 0.03), 0.3, -0.03], [sx * (hw + 0.03), 0.3, 0.03], [sx * (hw + 0.002), 0.3, 0.03]], 0.007, { seg: 5 });
    m.add(ringAt('iron', [sx * (hw + 0.028), 0.3 - 0.058, 0], [sx, 0.3, 0], 0.055, 0.009, { seg: 14, sides: 5 }));
  }
  return m;
}
