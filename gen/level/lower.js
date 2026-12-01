// The approach and the lower ward: bridge, gatehouse, curtain walls and towers, the lower court and the great stair.
import { Mesh, triangulate } from '../lib/mesh.js';
import { T, RY, X, basis } from '../lib/math.js';
import { wall } from '../kit/arch.js';
import { battlement, corbelTable, tower, buttress, pinnacle, SIDE } from '../kit/castle.js';
import { stairs, balustrade, newel, blindArcade, along, span, canopy } from '../kit/build.js';
import { barrelVault } from '../kit/vault.js';
import * as PR from '../kit/profiles.js';
import { polyFrames, archPts, archFrames } from '../lib/paths.js';
import { BRIDGE, SEA, UP, at, WALKSTAIR, DESCENT } from './site.js';

const PI = Math.PI;
/** XY-plane shape → world with x → +Z, out-of-plane (+z) → +X. Mirrored (handled by Mesh.add). */
const SIDE_E = basis([0, 0, 1], [0, 1, 0], [1, 0, 0]);

/** Horizontal polygon given as [x,z] points, facing up at height y. */
export function floorPoly(m, mat, pts, y, o = {}) {
  const tr = triangulate(pts.map((p) => [p[0], -p[1]]));
  for (const f of tr.faces) { const a = pts[f[0]], b = pts[f[1]], c = pts[f[2]]; m.tri(mat, [a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], o); }
  return m;
}

/** The parts of [0, L] left between the gaps ([[a, b], …] along the wall). */
const runs = (L, gaps = []) => { const out = []; let x = 0; for (const [a, b] of gaps.slice().sort((p, q) => p[0] - q[0])) { if (a > x + 0.05) out.push([x, a]); x = Math.max(x, b); } if (L > x + 0.05) out.push([x, L]); return out; };

/**
 * Curtain wall from A to B ([x,z]); the outside is on the right-hand side of A → B. Machicolated parapet outside, a low
 * parapet inside, a paved wall-walk between. o: {H = 11, t = 2.2, y = 0, slits: [positions along the wall], buttresses: [positions], inner: true,
 *   gaps: [[a, b]] (openings in the inner parapet, where a stair comes up), outerGaps: [[a, b]] (openings in the battlement, for a bridge)}
 */
export function curtain(A, B, o = {}) {
  const L = span([A[0], 0, A[1]], [B[0], 0, B[1]]), H = o.H ?? 11, t = o.t ?? 2.2, m = new Mesh();
  const slits = (o.slits || []).map((x) => ({ x, w: 0.14, y0: H * 0.34, ys: H * 0.34 + 1.9, kind: 'slit', splay: 0.55 }));
  m.add(wall({ L, H, t, plinth: o.plinth === null ? null : { h: 1.6, p: 0.3 }, strings: o.strings ?? [H * 0.66], openings: [...slits, ...(o.openings || [])], ends: o.ends ?? false, top: false, ext: o.ext, int: o.int }));
  m.quad('flag', [0, H, -t], [0, H, 0.06], [L, H, 0.06], [L, H, -t]);
  if (o.parapet !== 'none') { m.add(corbelTable(L, {}), T(0, H, 0)); for (const [a, b] of runs(L, o.outerGaps)) m.add(battlement(b - a, {}), T(a, H, 0.55)); }
  if (o.inner !== false) for (const [a, b] of runs(L, o.gaps)) {
    m.box('ashlar', [a, H, -t], [b, H + 0.85, -t + 0.32], { skip: 'y' });
    m.sweep('trim', PR.slabCap(0.44, 0.09), polyFrames([[a, H + 0.84, -t + 0.16], [b, H + 0.84, -t + 0.16]]), { closed: true, caps: true });
  }
  for (const x of o.buttresses || []) m.add(buttress({ w: 1.7, d: 1.7, h: H * 0.8, stages: 2, plinth: { h: 1.6, p: 0.3 } }), T(x, 0, 0));
  return new Mesh().add(m, along([A[0], o.y ?? 0, A[1]], [B[0], 0, B[1]]));
}

// ───────────────────────────────────────────────────────────── bridge

export function bridge() {
  const m = new Mesh(), { z0, z1, piers } = BRIDGE, hw = 4.5, zc = [z1, ...piers, z0], ph = 2.6, ys = -11.8, sp = 19.2 - 2 * ph, r = 9.5;
  // side elevation as a polygon in (z, y), extruded across the width
  const el = [[z0 - 3, -0.04], [z1 + 3, -0.04], [z1 + 3, -34], [z1 - ph, -34]];   // top kept just under the paving (no coplanar faces)
  for (let i = 0; i < zc.length - 1; i++) {
    const a = zc[i] - ph, b = zc[i + 1] + ph, mid = (a + b) / 2;
    el.push([a, ys]);
    for (const q of archPts(sp, r, 12).slice(1, -1).reverse()) el.push([mid + q[0], ys + q[1]]);
    el.push([b, ys]);
    if (i < zc.length - 2) el.push([b, SEA - 4], [zc[i + 1] - ph, SEA - 4]); else el.push([b, -24], [z0 - 3, -24]);
  }
  m.add(new Mesh().extrude('ashlar', el, [], -hw, hw, { tint: 110 }), SIDE);
  // moulded arch rings and keystones on both faces
  const ring = [[0.62, 0], [0.62, 0.07], [0.5, 0.13], [0.16, 0.13], [0.08, 0.05], [0, 0.05], [0, 0]];
  for (let i = 0; i < zc.length - 1; i++) {
    const mid = (zc[i] - ph + zc[i + 1] + ph) / 2, a = new Mesh().sweep('trim', ring, archFrames(sp, r, { ys: 0, seg: 14 }), { caps: true });
    m.add(a, X(T(hw, ys, mid), SIDE_E)); m.add(a, X(T(-hw, ys, mid), SIDE));
  }
  // cutwaters: half-hexagonal buttress towers on every pier, carrying a refuge at deck level
  const bay = (zcn, sx) => [[sx * hw, zcn + ph], [sx * (hw + 2.1), zcn + 1.25], [sx * (hw + 2.1), zcn - 1.25], [sx * hw, zcn - ph]];
  for (const zp of piers) for (const sx of [-1, 1]) {
    const pl = bay(zp, sx), pts = sx > 0 ? pl : pl.slice().reverse();
    const prism = new Mesh().extrude('rubble', pts.map((q) => [q[0], -q[1]]), [], SEA - 4, -0.9, { front: false, back: false });
    m.add(prism, basis([1, 0, 0], [0, 0, -1], [0, 1, 0]));
    floorPoly(m, 'flag', pts.slice().reverse(), 0.0);
    // corbelled cap under the refuge
    m.sweep('trim', PR.cornice(1.5), polyFrames(pts.map((q) => [q[0], -1.45, q[1]]).reverse()), { caps: true });
    m.add(new Mesh().extrude('ashlar', pts.map((q) => [q[0], -q[1]]), [], -0.92, 0, { front: false, back: false }), basis([1, 0, 0], [0, 0, -1], [0, 1, 0]));
  }
  // deck
  m.quad('cobble', [-hw, 0.0, z1 + 3], [hw, 0.0, z1 + 3], [hw, 0.0, z0 - 3], [-hw, 0.0, z0 - 3]);
  m.quad('flag', [-1.5, 0.012, z1 + 3], [1.5, 0.012, z1 + 3], [1.5, 0.012, z0 - 3], [-1.5, 0.012, z0 - 3], { noCollide: true });
  // parapets with coping, jogging out round each refuge; string course below
  const par = [[-0.26, 0], [0.26, 0], [0.26, 1.02], [0.33, 1.02], [0.33, 1.08], [0.05, 1.24], [-0.05, 1.24], [-0.33, 1.08], [-0.33, 1.02], [-0.26, 1.02]];
  for (const sx of [-1, 1]) {
    const line = [[sx * (hw - 0.26), z1 + 3]];
    for (const zp of piers) { const b = bay(zp, sx); line.push([sx * (hw - 0.26), b[0][1] + 0.1], [sx * (hw + 1.84), b[1][1] + 0.05], [sx * (hw + 1.84), b[2][1] - 0.05], [sx * (hw - 0.26), b[3][1] - 0.1]); }
    line.push([sx * (hw - 0.26), z0 - 1.5]);
    const pts = line.map((q) => [q[0], 0, q[1]]);
    m.sweep('ashlar', par, polyFrames(sx > 0 ? pts : pts.slice().reverse()), { closed: true, caps: true, uv: 'box' });
    m.sweep('trim', PR.stringCourse(1.3), polyFrames([[sx * hw, -0.5, sx > 0 ? z0 - 3 : z1 + 3], [sx * hw, -0.5, sx > 0 ? z1 + 3 : z0 - 3]]));
    for (const zp of piers) m.anchor('statue', [sx * (hw + 1.0), 0, zp], { kind: 'bridge', dir: [-sx, 0, 0] });
  }
  return m;
}

// ───────────────────────────────────────────────────────────── gatehouse

export function gatehouse() {
  const m = new Mesh(), zo = 70.5, zi = 54.5, bw = 5.2, H = 18, pw = 2.6, vs = 4.7, vr = 4.2;
  // outer front: the great gate, a window to the portcullis chamber, the city's arms
  m.add(wall({ L: 2 * bw, H, t: 1.7, strings: [9.6, 14.6], plinth: { h: 1.6, p: 0.3 }, ends: true,
    openings: [{ x: bw, w: 2 * pw, y0: 0, ys: vs, r: vr, orders: 4, step: 0.22, kind: 'door' },
      { x: bw, w: 1.9, y0: 10.6, ys: 12.5, r: 1.9, lights: 2, orders: 2, hood: true },
      { x: bw - 3.3, w: 1.0, y0: 10.4, ys: 12.1, r: 0.95, kind: 'niche', depth: 0.5, orders: 1, hood: true }, { x: bw + 3.3, w: 1.0, y0: 10.4, ys: 12.1, r: 0.95, kind: 'niche', depth: 0.5, orders: 1, hood: true }] }), along([-bw, 0, zo], [bw, 0, zo]));
  m.anchor('shield', [0, 9.0, zo + 0.05], { dir: [0, 0, 1] });
  m.anchor('statue', [-3.3, 10.4, zo - 0.3], { kind: 'niche', dir: [0, 0, 1] }); m.anchor('statue', [3.3, 10.4, zo - 0.3], { kind: 'niche', dir: [0, 0, 1] });
  // inner front toward the court
  m.add(wall({ L: 2 * bw, H, t: 1.7, strings: [9.6, 14.6], ends: true,
    openings: [{ x: bw, w: 2 * pw, y0: 0, ys: vs, r: vr, orders: 2, step: 0.2, kind: 'door' }, { x: bw - 2.6, w: 1.3, y0: 10.8, ys: 12.6, r: 1.3, lights: 1, orders: 1, hood: true }, { x: bw + 2.6, w: 1.3, y0: 10.8, ys: 12.6, r: 1.3, lights: 1, orders: 1, hood: true }] }), along([bw, 0, zi], [-bw, 0, zi]));
  // flanks, where they show between the towers and the fronts; each pierced at the level of the wall-walks (y = 11) by the
  // passage from its drum tower into the chamber over the gate (the passage brings its own lining: see walls.js)
  const pass = (x) => ({ x, w: 1.2, y0: 11, ys: 13, r: 0.85, kind: 'pass' });
  m.add(wall({ L: zo - zi - 3.4, H, t: 1.2, ends: false, top: false, openings: [pass(zo - 1.7 - 63.5)] }), along([bw, 0, zo - 1.7], [bw, 0, zi + 1.7]));
  m.add(wall({ L: zo - zi - 3.4, H, t: 1.2, ends: false, top: false, openings: [pass(63.5 - zi - 1.7)] }), along([-bw, 0, zi + 1.7], [-bw, 0, zo - 1.7]));
  // the passage
  const z0 = zi + 1.7, z1 = zo - 1.7, len = z1 - z0;
  m.add(barrelVault({ w: 2 * pw, len, hs: vs, r: vr, web: 'ashlar', ribEvery: len / 3, ribW: 0.34, ribD: 0.3 }), T(0, 0, z0));
  m.quad('ashlar', [-pw, 0, z1], [-pw, 0, z0], [-pw, vs, z0], [-pw, vs, z1]); m.quad('ashlar', [pw, 0, z0], [pw, 0, z1], [pw, vs, z1], [pw, vs, z0]);   // side walls, facing into the passage
  for (const sx of [-1, 1]) { m.sweep('trim', PR.stringCourse(1.1), polyFrames(sx > 0 ? [[pw, vs, z1], [pw, vs, z0]] : [[-pw, vs, z0], [-pw, vs, z1]])); }
  m.quad('cobble', [-pw - 1, 0.0, zo + 1.5], [pw + 1, 0.0, zo + 1.5], [pw + 1, 0.0, zi - 1], [-pw - 1, 0.0, zi - 1]);
  // roof terrace with a machicolated parapet all round
  m.quad('flag', [-bw, H + 0.015, zo], [bw, H + 0.015, zo], [bw, H + 0.015, zi], [-bw, H + 0.015, zi]);
  for (const [a, b] of [[[-bw, zo], [bw, zo]], [[bw, zi], [-bw, zi]]]) { const M = along([a[0], H, a[1]], [b[0], 0, b[1]]); m.add(corbelTable(2 * bw, {}), M); m.add(battlement(2 * bw, {}), X(M, T(0, 0, 0.55))); }
  // the two drum towers
  for (const sx of [-1, 1]) {
    const slit = (a, y) => ({ a, w: 0.14, y0: y, ys: y + 2.0, kind: 'slit', splay: 0.55 });
    m.add(tower({ R: 5.8, H: 23, batter: { h: 5, d: 1.6 }, strings: [10, 17], roof: { h: 13.5 },
      openings: [slit(sx * 38, 5.5), slit(-sx * 20, 5.5), slit(sx * 70, 11.5), slit(0, 11.5), slit(sx * 30, 18), slit(-sx * 35, 18),
        { a: sx * 150, w: 1.3, y0: 18.2, ys: 19.8, r: 1.3, lights: 1, orders: 1 },
        // at the level of the wall-walks: a door on the court side, reached by a little bridge from the curtain, and the
        // passage on through the flank into the chamber over the gate
        { a: 180, w: 1.3, y0: 11, ys: 13, r: 0.85, orders: 1, step: 0.12, kind: 'door' }, { a: sx > 0 ? 270 : 90, w: 2.0, y0: 11, ys: 13.3, r: 1.4, kind: 'pass' }] }), T(sx * 8.8, 0, 63.5));
  }
  for (const sx of [-1, 1]) { m.anchor('sconce', [sx * 4.3, 3.0, zo + 0.03], { dir: [0, 0, 1] }); m.anchor('sconce', [sx * 4.3, 3.0, zi - 0.03], { dir: [0, 0, -1] }); }
  m.anchor('portcullis', [0, 0, zo - 0.95], { w: 2 * pw, h: vs + 3.6 });
  m.anchor('door', [0, 0, zi + 0.9], { w: 2 * pw, hs: vs, r: vr, dir: [0, 0, -1] });
  for (const sx of [-1, 1]) for (const z of [z0 + 3.5, z1 - 3.5]) m.anchor('sconce', [sx * pw, 2.5, z], { dir: [-sx, 0, 0] });
  return m;
}

// ───────────────────────────────────────────────────────────── lower ward

export function lowerWard() {
  const m = new Mesh();
  const SW = [-40, 56], SE = [18, 56], NW = [-41.5, 9], NE = [19.5, 9];
  // curtain walls (outside on the right of travel). The inner parapets open where the two wall stairs arrive (walls.js).
  const WS = WALKSTAIR.S, sTop = WS.foot - 2 * WS.n * WS.tread - WS.land;
  m.add(curtain([SW[0] + 5.2, SW[1]], [-13.4, 56], { slits: [6, 14], buttresses: [10.5], gaps: [[sTop - WS.topLand + 0.1 + 34.8, sTop - 0.12 + 34.8]] }));
  m.add(curtain([13.4, 56], [SE[0] - 4.2, SE[1]], {}));
  // the south curtain carried on to the gatehouse on both sides: it used to stop short of the drum towers and leave a way
  // round them. A gap in each new battlement lets a little bridge cross to the drum tower's door (walls.js).
  m.add(curtain([-13.4, 56], [-5.2, 56], { outerGaps: [[3.85, 5.35]] }));
  m.add(curtain([5.2, 56], [13.4, 56], { outerGaps: [[2.85, 4.35]] }));
  m.add(curtain([SE[0], SE[1] - 4.2], [NE[0] - 1.5, NE[1] + 3.6], { slits: [9, 19, 29], buttresses: [14, 28], gaps: [[0, 1.5]] }));
  m.add(curtain([NW[0] + 1.5, NW[1] + 4], [SW[0], SW[1] - 5.2], { H: 9, slits: [8, 18, 28], buttresses: [12.5, 25] }));
  const slit = (a, y) => ({ a, w: 0.14, y0: y, ys: y + 2.0, kind: 'slit', splay: 0.55 });
  // doors into the corner towers at walk level, where two walks meet (the SW tower's slit over the west walk is now its door)
  const tdoor = (a, y) => ({ a, w: 1.3, y0: y, ys: y + 2.0, r: 0.85, orders: 1, step: 0.12, kind: 'door' });
  m.add(tower({ R: 6.2, H: 19, batter: { h: 5, d: 1.7 }, strings: [8.5, 14], roof: { h: 13 }, openings: [slit(200, 5), slit(250, 5), slit(230, 10), slit(280, 10), { a: 225, w: 1.3, y0: 14.6, ys: 16.2, r: 1.3, lights: 1, orders: 1 }, tdoor(98.5, 11), tdoor(171.5, 9)] }), T(SW[0], 0, SW[1]));
  m.add(tower({ R: 5.0, H: 15, batter: { h: 4, d: 1.4 }, strings: [7.5], openings: [slit(120, 5), slit(60, 5), slit(90, 9.5), slit(30, 9.5), tdoor(259.5, 11), tdoor(190.5, 11)] }), T(SE[0], 0, SE[1]));
  // the north towers: a door from the walk, and one out onto the upper ward (the stairs between are in walls.js)
  m.add(tower({ R: 4.7, H: 24, batter: { h: 4, d: 1.3 }, strings: [9, 16.5], roof: { h: 11 }, openings: [slit(250, 6), slit(290, 12), slit(240, 18.5), { a: 150, w: 1.1, y0: 19.4, ys: 20.8, r: 1.1, lights: 1, orders: 1 }, tdoor(33, 9), tdoor(180, 12)] }), T(NW[0], 0, NW[1]));
  m.add(tower({ R: 4.4, H: 21, batter: { h: 4, d: 1.2 }, strings: [9, 15.5], openings: [slit(80, 6), slit(110, 12), slit(60, 16.5), tdoor(324, 11), tdoor(180, 12)] }), T(NE[0], 0, NE[1]));
  // the court: setts, with a flagged way from the gate to the foot of the stair. (Under the great stair, where nobody sees it,
  // the paving stops round the stair down to the undercroft: a notch from the recess of its door back to the retaining wall.)
  const dx0 = DESCENT.x - 1.54, dx1 = DESCENT.x + 1.56;
  floorPoly(m, 'cobble', [[-41, 8.5], [-41, 55.2], [19, 55.2], [19, 8.5], [dx1, 8.5], [dx1, 14.62], [dx0, 14.62], [dx0, 8.5]], 0.0);
  const way = [[-1.7, 54.5], [1.7, 54.5], [1.7, 40], [5.2, 30], [11.2, 17.2], [7, 14.6], [1.4, 27.5], [-1.7, 37]];
  floorPoly(m, 'flag', way, 0.012, { noCollide: true });

  // retaining wall of the upper ward, buttressed, with niches; a pierced parapet along the terrace above
  const RW = [[-37.6, 8.6], [15.9, 8.6]], RL = RW[1][0] - RW[0][0];
  const niches = [8.2, 16.4].map((x) => ({ x: RL - x, w: 1.05, y0: 4.6, ys: 6.4, r: 1.0, kind: 'niche', depth: 0.5, orders: 1, hood: true }));
  // the stair down to the undercroft passes under the wall, inside the mass of the great stair: a plain hole in both faces
  // there (the passage is lined, see dungeon.js), and the buttress that stood in the way built only from the top of the mass up
  const rwPass = { x: DESCENT.x - RW[0][0], w: 3.4, y0: 0, ys: 3.2, r: 0, kind: 'pass' };
  const rw = new Mesh().add(wall({ L: RL, H: UP, t: 2.0, plinth: { h: 1.6, p: 0.3 }, strings: [UP - 0.5], openings: [...niches, rwPass], ends: false, top: false }));
  for (const x of [4.2, 12.3, 20.4, 30, 39.2, 48.4]) rw.add(buttress({ w: 1.5, d: 1.6, h: UP - 0.9, stages: 3, plinth: { h: 1.6, p: 0.3 }, pinnacle: { s: 0.62, h: 4.4, sink: 0.6 }, from: x === 30 ? 6 : undefined }), T(RL - x, 0, 0));
  for (const n of niches) rw.anchor('statue', [n.x, n.y0, -0.28], { kind: 'niche', dir: [0, 0, 1] });
  m.add(rw, along([RW[0][0], 0, RW[0][1]], [RW[1][0], 0, RW[1][1]]));
  m.add(balustrade(31.4, { h: 1.15 }), T(-17.6, UP, 8.35)); m.add(balustrade(13.0, { h: 1.15 }), T(-37.6, UP, 8.35));

  // the great stair: two flights climbing west along the wall
  const sz0 = 8.6, sz1 = 14.6, zc = (sz0 + sz1) / 2, sw = sz1 - sz0, run = 36 * 0.34;
  const x1 = 8, x2 = x1 - run, x3 = x2 - 3, x4 = x3 - run, x5 = x4 - 6;
  m.add(stairs({ w: sw, n: 36 }), X(T(x1, 0, zc), RY(PI)));
  m.add(stairs({ w: sw, n: 36 }), X(T(x3, 6, zc), RY(PI)));
  m.box('ashlar', [x3, 0, sz0], [x2, 6, sz1], { skip: 'yzY' }); m.quad('flag', [x3, 6, sz1], [x2, 6, sz1], [x2, 6, sz0], [x3, 6, sz0]);
  // mass under the upper flight, pierced by a vaulted recess
  // the door at the back of the recess stands open, both leaves thrown back against its sides: the stair goes straight down
  // from the threshold to the undercroft (dungeon.js)
  m.add(wall({ L: run, H: 6, t: sw - 0.01, ends: false, top: false, intFace: false, openings: [{ x: run / 2, w: 3.0, y0: 0, ys: 2.2, r: 2.4, kind: 'niche', depth: 2.4, orders: 2, door: { w: 2.2, hs: 2.0, r: 1.8 } }] }), along([x4, 0, sz1], [x3, 0, sz1]));
  m.anchor('door', [(x3 + x4) / 2, 0, sz1 - 2.3], { w: 2.2, hs: 2.0, r: 1.8, dir: [0, 0, 1], kind: 'small', open: [-1.92, -1.92] });
  for (const sx of [-1, 1]) m.anchor('sconce', [(x3 + x4) / 2 + sx * 2.6, 2.5, sz1 + 0.02], { dir: [0, 0, 1] });
  m.box('ashlar', [x5, 0, sz0], [x4, UP, sz1], { skip: 'yzY' }); m.quad('flag', [x5, UP + 0.012, sz1], [x4, UP + 0.012, sz1], [x4, UP + 0.012, sz0], [x5, UP + 0.012, sz0]);
  // raked and level balustrades on the open side, newels with fire baskets at the turns
  const rake = (x, y) => { const b = new Mesh().add(balustrade(run, { h: 1.1 })); const S = new Float64Array([1, 6 / run, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); return new Mesh().add(b, X(T(x, y, sz1 - 0.2), RY(PI), S)); };
  m.add(rake(x1, 0)); m.add(rake(x3, 6));
  m.add(balustrade(3, {}), T(x3, 6, sz1 - 0.2)); m.add(balustrade(6, {}), T(x5, UP, sz1 - 0.2));
  m.add(balustrade(sw - 0.4, {}), X(T(x5 + 0.2, UP, sz0 + 0.2), RY(-PI / 2)));
  for (const [x, y, fire] of [[x1 + 0.3, 0, 1], [x2 - 0.05, 6, 0], [x3 + 0.05, 6, 1], [x4 - 0.05, UP, 0], [x5 + 0.2, UP, 1]]) {
    m.add(newel({ s: 0.62, h: 1.55, finial: !fire }), T(x, y, sz1 - 0.2));
    if (fire) m.anchor('brazier', [x, y + 1.9, sz1 - 0.2], { kind: 'bowl-small' });
  }
  m.add(newel({ s: 0.62, h: 1.55 }), T(x1 + 0.3, 0, sz0 + 0.45));
  return m;
}
