// The sea stair and the harbour. From the far end of the parvis a square stair tower stands on the cliff edge; inside it a
// stair turns down in storeys of twelve metres, past the Chapel of the Drowned (−24), the Smugglers' Store (−48) and the
// guardroom of the Sea Gate (−60), from which a last stair goes down through the rock into a sea cave at the foot of the
// crag: the harbour, its quays at −68, two metres over the sea, the cave's mouth open to the west and the evening sun.
//
// Built in the H frame: x and z as in the upper ward's U frame (−x toward the sea and the sun; the parvis's edge runs
// along z), y in WORLD heights. MH takes it to the world.
import { Mesh, triangulate } from '../lib/mesh.js';
import { T, RY, RX, RZ, X, S, basis, RNG } from '../lib/math.js';
import { wall } from '../kit/arch.js';
import { balustrade, newel, pyramidRoof, along, gableRoof } from '../kit/build.js';
import { battlement, corbelTable } from '../kit/castle.js';
import { vaultBay } from '../kit/vault.js';
import * as PR from '../kit/profiles.js';
import * as P from '../kit/props.js';
import { mourner } from '../kit/statue.js';
import { polyFrames, archY } from '../lib/paths.js';
import { fbm3 } from '../lib/noise.js';
import { UO, PHI } from './site.js';
import { face, rect, poly, W, pl, flight, sconce, candle, barrel, passWalls } from './dungeon.js';
import { bones, skull } from './dungeon-props.js';
import { boat, crane, netRack, netHeap, coil, bollard, anchor, torchPost, gangway, pot, rope } from './harbour-props.js';

const PI = Math.PI, RISE = 1 / 6;
/** H frame → world. */
export const MH = X(T(UO[0], 0, UO[2]), RY(PHI));
const cph = Math.cos(PHI), sph = Math.sin(PHI);
export const toW = (x, y, z) => [+(UO[0] + cph * x + sph * z).toFixed(2), +(+y).toFixed(2), +(UO[2] - sph * x + cph * z).toFixed(2)];
export const toH = (x, z) => { const dx = x - UO[0], dz = z - UO[2]; return [cph * dx - sph * dz, sph * dx + cph * dz]; };

// ─────────────────────────────────────────────────────────── the plan (H frame, world heights)
export const HB = {
  // the tower: its inside (the stairwell) x0..x1, z0..z1; walls t thick from `base` (where the crag closes round it) to `top`
  tw: { x0: -56.6, x1: -50.3, z0: -52.6, z1: -38.9, t: 1.3, top: 20, bottom: -60 },
  // the stair: west and east flights either side of a solid spine; landings north (zN) and south (zS); storeys of 12 m
  st: { xw: [-56.6, -54.0], xs: [-54.0, -52.9], xe: [-52.9, -50.3], zN: -50.8, zS: -40.72, n: 36, tr: 0.28, yN: [12, 0, -12, -24, -36, -48, -60], yS: [6, -6, -18, -30, -42, -54] },
  door: -51.7,                                                         // z of the doors off the north landings
  chapel: { x0: -49.0, x1: -35.0, z0: -63.9, z1: -50.9, y: -24 },
  store: { x0: -62.0, x1: -46.0, z0: -68.9, z1: -53.9, y: -48 },
  guard: { x0: -49.0, x1: -33.0, z0: -64.9, z1: -50.9, y: -60 },
  gate: { x: -42, w: 3.0, z0: -50.9, zTop: -48.4, zFoot: -34.96, n: 48, tr: 0.28, y: -60 },
  cave: { sea: -70, quay: -68, floor: -76 },
  nq: { x0: -72, x1: -35, z0: -35, z1: -22 },                          // north quay
  eq: { x0: -48, x1: -35, z0: -22, z1: 7 },                            // east quay
  pier: { x0: -52.9, x1: -48, z0: -8.5, z1: -3.5 },
  arena: { c: [-63, -6], R: 10.5, clear: 9 },
  boathouse: { x0: -72, x1: -62, z0: -35, z1: -26.5 },
};

/** A wall from A to B ([x, z]) with its exterior on the right of travel; openings placed by `at` (world x or z). */
function WT(m, A, B, y0, H, t, ops = [], o = {}) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L;
  const openings = ops.map((q) => { const s = Math.abs(ux) > 0.5 ? (q.at - A[0]) / ux : (q.at - A[1]) / uz; const r = { ...q, x: s }; delete r.at; return r; });
  m.add(wall({ L, H, t, ext: o.ext || 'ashlar', int: o.int || 'rubble', trim: 'trim', sill: 'flag', intFace: o.intFace ?? true, ends: !!o.ends, top: !!o.top, strings: o.strings, plinth: o.plinth, openings }), along([A[0], y0, A[1]], [B[0], 0, B[1]]));
}
const beamBox = (m, mat, a, b, o = {}) => m.box(mat, a, b, { ch: 0.02, tint: 'rand', ...o });

// ─────────────────────────────────────────────────────────── the tower and its stair

function seaTower(m) {
  const { x0, x1, z0, z1, t, top, bottom } = HB.tw, X0 = x0 - t, X1 = x1 + t, Z0 = z0 - t, Z1 = z1 + t, yb = bottom - 1, H = top - yb, St = HB.st, dz = HB.door;
  const win = (at, y, o = {}) => ({ at, w: 1.0, y0: y - yb, ys: y - yb + 1.9, r: 0.6, kind: 'window', orders: 1, step: 0.12, splay: 0.28, glass: null, ...o });
  const dr = (at, y, o = {}) => ({ at, w: 1.6, y0: y - yb, ys: y - yb + 2.3, r: 1.15, kind: 'door', orders: 1, step: 0.14, ...o });
  const strings = [12 - yb - 0.05, 18.6 - yb];
  // the sea front: a window at every landing down to where the crag closes over the tower, two lights high up
  const westOps = [];
  for (const y of St.yN) if (y >= -12) westOps.push(win(-51.7, y + 0.95));
  for (const y of St.yS) if (y >= -18) westOps.push(win(-39.81, y + 0.95));
  westOps.push(win(-45.75, 14.4, { w: 1.5, ys: 14.4 - yb + 2.4, r: 0.85, lights: 2 }));
  WT(m, [X0, Z0], [X0, Z1], yb, H, t, westOps, { strings });
  // north and south: a window over the top landing; the north wall's door into the store
  WT(m, [X1, Z0], [X0, Z0], yb, H, t, [win(-53.45, 14.4, { w: 1.3, ys: 14.4 - yb + 2.2, r: 0.75 }), dr(-53.45, -48)], { strings });
  WT(m, [X0, Z1], [X1, Z1], yb, H, t, [win(-53.45, 14.4, { w: 1.3, ys: 14.4 - yb + 2.2, r: 0.75 }), { at: -55.3, w: 0.9, y0: -42 + 0.9 - yb, ys: -42 + 0.9 - yb + 0.95, r: 0.45, kind: 'niche', depth: 0.6, orders: 1, step: 0.1 }], { strings });
  // the parvis front: the door at the parvis's level (y 12), the doors into the chapel and the guardroom below
  WT(m, [X1, Z1], [X1, Z0], yb, H, t, [dr(dz, 12, { w: 1.7, ys: 12 - yb + 2.5, r: 1.35, orders: 2, hood: true }), dr(dz, -24), dr(dz, -60), win(-43.6, 14.4, { w: 1.3, ys: 14.4 - yb + 2.2, r: 0.75 })], { strings });
  m.anchor('door', [X1 + 0.02, 12, dz], { w: 1.7, hs: 2.5, r: 1.35, dir: [1, 0, 0], kind: 'small', open: [-1.85, -1.85] });
  // the top: machicolated parapet, a leaded walk and a hipped slate roof inside it
  const P4 = [[X1, Z0], [X0, Z0], [X0, Z1], [X1, Z1]];
  for (let i = 0; i < 4; i++) { const a = P4[i], b = P4[(i + 1) % 4], M = along([a[0], top, a[1]], [b[0], 0, b[1]]), L = Math.hypot(b[0] - a[0], b[1] - a[1]); m.add(corbelTable(L, {}), M); m.add(battlement(L, {}), X(M, T(0, 0, 0.55))); }
  rect(m, 'lead', X0, Z0, X1, Z1, top + 0.01);
  m.add(pyramidRoof({ w: X1 - X0 - 2.2, d: Z1 - Z0 - 2.2, h: 6.2, over: 0.25 }), T((X0 + X1) / 2, top + 0.6, (Z0 + Z1) / 2));
  m.box('ashlar', [X0 + 1.1, top, Z0 + 1.1], [X1 - 1.1, top + 0.62, Z1 - 1.1], { skip: 'yY' });
  m.box('flag', [-55.72, -41.16, -38.92], [-54.88, -41.1, -38.28], { ch: 0.01 });        // the sill of the niche at the landing −42
  // inside the top storey: a boarded ceiling on beams
  rect(m, 'oak', x0, z0, x1, z1, 19.3, true);
  for (let z = z0 + 1.0; z < z1 - 0.5; z += 1.7) beamBox(m, 'oak', [x0, 18.95, z - 0.14], [x1, 19.3, z + 0.14], { skip: 'Y' });
}

function stairwell(m) {
  const St = HB.st, { x0, x1, z0, z1, bottom } = HB.tw, th = 0.5, { xw, xs, xe, zN, zS, n, tr } = St;
  const xwc = (xw[0] + xw[1]) / 2, xec = (xe[0] + xe[1]) / 2;
  const soffit = (xr, zf, zt, yf, yt) => face(m, 'rubble', [xr[0], yf - th, zf], [xr[1], yf - th, zf], [xr[1], yt - th, zt], [xr[0], yt - th, zt], [0, -1, 0]);
  // landings: flags on top, rubble underneath; the bottom one is the floor of the whole stairwell
  for (const y of St.yN) { if (y === bottom) rect(m, 'flag', x0, z0, x1, z1, y); else { rect(m, 'flag', x0, z0, x1, zN, y); rect(m, 'rubble', x0, z0, x1, zN, y - th, true); } }
  for (const y of St.yS) { rect(m, 'flag', x0, zS, x1, z1, y); rect(m, 'rubble', x0, zS, x1, z1, y - th, true); }
  // flights: east ones from a south landing up north to the north landing above; west ones from a north landing up south
  for (const y of St.yN) if (y > bottom) { flight(m, [xec, y - 6, zS], [0, -1], xe[1] - xe[0], n, tr); soffit(xe, zS, zN, y - 6, y); }
  for (const y of St.yS) { flight(m, [xwc, y - 6, zN], [0, 1], xw[1] - xw[0], n, tr); soffit(xw, zN, zS, y - 6, y); }
  // the top landing looks down into the west flight's well: its edge and a balustrade
  face(m, 'rubble', [xw[0], 12 - th, zN], [xw[1], 12 - th, zN], [xw[1], 12, zN], [xw[0], 12, zN], [0, 0, 1]);
  m.add(balustrade(xw[1] - xw[0] - 0.05, { h: 1.1 }), T(xw[0], 12, zN + 0.12));
  // the spine between the flights, capped, full height
  m.box('ashlar', [xs[0], bottom, zN], [xs[1], 12.95, zS], { skip: 'y' });
  m.sweep('trim', PR.slabCap(xs[1] - xs[0] + 0.12, 0.1), polyFrames([[(xs[0] + xs[1]) / 2, 12.95, zN - 0.04], [(xs[0] + xs[1]) / 2, 12.95, zS + 0.04]]), { closed: true, caps: true });
  // torches at every landing; the parvis door's own pair above the top landing
  for (const y of St.yN) sconce(m, [x0 + 1.25, y + 2.7, z0 + 0.02], [0, 0, 1]);
  for (const y of St.yS) sconce(m, [x1 - 1.25, y + 2.7, z1 - 0.02], [0, 0, -1]);
  for (const y of St.yN.slice(1)) sconce(m, [x0 + 0.02, y + 3.6, zN + 2.6], [1, 0, 0]);
}

// ─────────────────────────────────────────────────────────── the chambers off the stair

/** Room walls with the tower's own wall standing in where they meet it (skip: 'w' from z1 − 3, or 's' between tower x). */
function chamberWalls(m, R, H, ops = {}, cut = 'w') {
  const { x0, x1, z0, z1, y } = R, tw = HB.tw, TX0 = tw.x0 - tw.t, TX1 = tw.x1 + tw.t, TZ0 = tw.z0 - tw.t;
  W(m, [x0, z0], [x1, z0], y, H, 0.8, ops.n || []);
  W(m, [x1, z0], [x1, z1], y, H, 0.8, ops.e || []);
  if (cut === 's') {     // the store: its south wall is the tower's north wall between the tower's corners
    W(m, [x1, z1], [TX1, z1], y, H, 0.8, []); W(m, [TX0, z1], [x0, z1], y, H, 0.8, []);
  } else W(m, [x1, z1], [x0, z1], y, H, 0.8, ops.s || []);
  if (cut === 'w') { W(m, [x0, TZ0], [x0, z0], y, H, 0.8, ops.w || []); }
  else W(m, [x0, z1], [x0, z0], y, H, 0.8, ops.w || []);
}
const twoBays = (m, R, hs, rise, o = {}) => { const w = (R.x1 - R.x0) / 2, d = R.z1 - R.z0; for (const k of [0, 1]) m.add(vaultBay({ w, d, hs, rise, sharp: 0.8, web: 'rubble', rib: 'trim', ribW: 0.28, ribD: 0.3, ribs: { n: true, s: true, e: true, w: true }, seg: 10, ...o }), T(R.x0 + w * (k + 0.5), R.y, (R.z0 + R.z1) / 2)); };

function chapelOfTheDrowned(m) {
  const C = HB.chapel, y = C.y, H = 5.0, cz = (C.z0 + C.z1) / 2, rng = RNG(77);
  rect(m, 'flag', C.x0, C.z0, C.x1, C.z1, y);
  chamberWalls(m, C, H, { e: [{ at: cz, w: 4.2, y0: 0, ys: 3.2, r: 2.6, kind: 'niche', depth: 1.6, orders: 2, step: 0.14, hood: true }] });
  twoBays(m, C, H, 3.4);
  // the altar in the east recess, the Lady of the Sea over it, ex-votos: little ships hung on chains, the names of the drowned
  m.add(P.altar(), X(T(C.x1 - 0.55, y, cz), RY(-PI / 2)));
  m.box('trim', [C.x1 + 0.45, y, cz - 0.55], [C.x1 + 1.45, y + 1.25, cz + 0.55], { ch: 0.04 });
  m.add(mourner({ mat: 'statue', h: 2.2, seed: 9, holds: 'lamp' }), X(T(C.x1 + 0.95, y + 1.25, cz), RY(-PI / 2)));
  for (const s of [-1, 1]) m.add(P.candleStand({ n: 5 }), T(C.x1 - 1.7, y, cz + s * 2.6));
  for (const [x, z, k] of [[-46.5, -55.2, 1], [-43.2, -60.7, 2], [-39.4, -55.5, 3], [-37.4, -60.4, 4], [-44.2, -53.4, 5], [-39.0, -62.4, 6]]) {
    const b = boat({ L: 0.95 + 0.25 * (k % 3), B: 0.3, D: 0.15, draft: 0.05, mast: k % 2 ? 0.6 : 0, seed: k }); b.flag(2);
    m.add(b, X(T(x, y + 6.2 - 0.25 * (k % 3), z), RY(k * 1.1)));
    rope(m, [x, y + 6.2 - 0.25 * (k % 3) + 0.15, z], [x, y + 9.0, z], 0, 0.006);
  }
  for (const [x, z, nz] of [[-46, C.z0, 1], [-42, C.z0, 1], [-38.5, C.z0, 1], [-46, C.z1, -1], [-38.5, C.z1, -1]]) {
    m.box('marble_d', [x - 0.55, y + 1.5, z + nz * 0.005], [x + 0.55, y + 2.3, z + nz * 0.04], { noCollide: true });
    m.box('trim', [x - 0.6, y + 1.45, z + nz * 0.005], [x + 0.6, y + 1.5, z + nz * 0.06], { noCollide: true });
  }
  m.add(anchor({ L: 2.2 }), X(T(C.x0 + 0.9, y + 0.15, C.z0 + 1.0), RZ(-0.2), RY(0.7)));
  for (let i = 0; i < 9; i++) candle(m, [C.x1 - 2.3 - rng() * 1.2, y + 0.02, cz + (rng() - 0.5) * 5.6], 20 + i);
  for (const [x, z, d] of [[C.x0 + 0.02, -58, [1, 0, 0]], [C.x1 - 0.02, -55.2, [-1, 0, 0]], [C.x1 - 0.02, -60.6, [-1, 0, 0]], [-42, C.z0 + 0.02, [0, 0, 1]], [-42, C.z1 - 0.02, [0, 0, -1]]]) sconce(m, [x, y + 3.0, z], d);
  m.add(bones({ seed: 5, n: 4, skull: true, spread: 0.4 }), T(C.x0 + 0.7, y, C.z0 + 2.6));
}

function smugglersStore(m) {
  const Sr = HB.store, y = Sr.y, H = 4.6, rng = RNG(31);
  rect(m, 'flag', Sr.x0, Sr.z0, Sr.x1, Sr.z1, y);
  chamberWalls(m, Sr, H, {}, 's');
  twoBays(m, Sr, H, 3.0);
  // casks on racks along the north wall, stacks of crates, bales and sacks round the walls; a counting table with a lamp;
  // a hoisting beam with its tackle in the corner where the goods come up
  for (let i = 0; i < 6; i++) { const x = Sr.x0 + 1.6 + i * 2.2; for (const k of [0, 1]) m.add(P.barrel({ seed: i * 3 + k }), X(T(x + k * 0.9 - 0.45, y + 0.5 + 0.02, Sr.z0 + 0.75), RX(PI / 2))); beamBox(m, 'oak', [x - 1.05, y, Sr.z0 + 0.2], [x + 1.05, y + 0.12, Sr.z0 + 1.3], { noCollide: true }); }
  const stack = (x, z, n, s) => { for (let k = 0; k < n; k++) m.add(P.crate({ w: 0.85 - (k % 2) * 0.1, d: 0.8, h: 0.8, seed: s + k }), X(T(x + (k % 2) * 0.12, y + k * 0.82, z + (k % 2) * 0.08), RY(k * 0.3))); };
  stack(Sr.x1 - 0.8, -57.5, 3, 1); stack(Sr.x1 - 0.8, -59.0, 2, 5); stack(Sr.x1 - 0.85, -64.8, 3, 9); stack(Sr.x0 + 0.8, -66.6, 2, 13); stack(Sr.x0 + 0.8, -60.1, 3, 17); stack(Sr.x0 + 1.9, -67.8, 1, 21);
  for (let i = 0; i < 7; i++) m.add(P.sack({ seed: i }), X(T(Sr.x1 - 0.7 - (i % 3) * 0.6, y, -62.6 + Math.floor(i / 3) * 0.7), RY(rng() * PI)));
  // (the bales are velvet: a still cloth — cloth_red and cloth_blue are the banners', which sway in the wind)
  for (let i = 0; i < 4; i++) { const b = new Mesh(); b.box(i % 2 ? 'velvet' : 'velvet_blue', [-0.55, 0, -0.38], [0.55, 0.5, 0.38], { ch: 0.12 }); m.add(b, X(T(Sr.x0 + 0.8, y + (i % 2) * 0.5, -57.0 + Math.floor(i / 2) * 1.0), RY(0.1 * i))); }
  m.add(P.longTable({ len: 2.2 }), X(T(-48.0, y, -66.6), RY(PI / 2)));
  m.add(P.bench({ len: 1.6 }), X(T(-48.9, y, -66.6), RY(PI / 2)));
  m.add(P.lantern({}), T(-48.0, y + 0.82, -66.1));
  m.add(P.book({}), T(-47.9, y + 0.8, -67.1));
  beamBox(m, 'oak', [Sr.x0 + 0.3, y + 3.7, Sr.z0 + 0.4], [Sr.x0 + 4.4, y + 3.95, Sr.z0 + 0.65], { noCollide: true });
  rope(m, [Sr.x0 + 4.1, y + 3.7, Sr.z0 + 0.52], [Sr.x0 + 4.1, y + 1.3, Sr.z0 + 0.52], 0, 0.02);
  m.add(new Mesh().lathe('oak', [[0, -0.1], [0.12, -0.08], [0.14, 0], [0.12, 0.08], [0, 0.1]], { seg: 10, noCollide: true }), basis([1, 0, 0], [0, 0, 1], [0, 1, 0], [Sr.x0 + 4.1, y + 3.55, Sr.z0 + 0.52]));
  for (const [x, z, d] of [[Sr.x0 + 0.02, -61.5, [1, 0, 0]], [Sr.x1 - 0.02, -61.5, [-1, 0, 0]], [-54, Sr.z0 + 0.02, [0, 0, 1]]]) sconce(m, [x, y + 2.8, z], d);
  m.anchor('lamp', [-54, y + 3.4, -61.4], {});
}

function seaGate(m) {
  const G = HB.guard, y = G.y, H = 5.0, g = HB.gate, cz = (G.z0 + G.z1) / 2;
  rect(m, 'flag', G.x0, G.z0, G.x1, G.z1, y);
  chamberWalls(m, G, H, { s: [{ at: g.x, w: g.w, y0: 0, ys: 2.8, r: 1.9, kind: 'door', orders: 2, step: 0.15, hood: true }] });
  twoBays(m, G, H, 3.0);
  // the sea gate: its portcullis drawn up into the wall, the leaves of the door folded back
  m.anchor('door', [g.x, y, G.z1 + 0.25], { w: g.w, hs: 2.8, r: 1.9, dir: [0, 0, -1], kind: 'small', open: [-1.85, -1.85] });
  const pc = P.portcullis({ w: g.w + 0.2, h: 4.2 }); m.add(pc, T(g.x, y + 2.95, G.z1 + 0.55));
  // the guard's things along the walls: racks of arms, a table and benches, a brazier, the bell that calls the gate
  m.add(P.weaponRack({}), X(T(G.x0 + 0.5, y, -60.5), RY(PI / 2)));
  m.add(P.weaponRack({}), X(T(G.x1 - 0.5, y, -55.4), RY(-PI / 2)));
  m.add(P.longTable({ len: 2.4 }), X(T(-38.0, y, G.z0 + 0.9), RY(0)));
  m.add(P.bench({ len: 2.2 }), X(T(-38.0, y, G.z0 + 1.7), RY(0)));
  m.add(P.brazier({ type: 'basket' }), T(G.x1 - 1.1, y, G.z1 - 1.1));
  for (const [x, z, k] of [[G.x1 - 0.8, G.z0 + 0.8, 0], [G.x0 + 0.8, G.z0 + 0.9, 1]]) m.add(P.barrel({ seed: 40 + k }), T(x, y, z));
  m.add(P.bell({ d: 0.55 }), T(-45.5, y + 3.6, G.z0 + 0.6));
  beamBox(m, 'oak', [-46.4, y + 4.25, G.z0 + 0.2], [-44.6, y + 4.4, G.z0 + 0.95], { noCollide: true });
  for (const [x, z, d] of [[G.x0 + 0.02, -58.2, [1, 0, 0]], [G.x1 - 0.02, -58.2, [-1, 0, 0]], [-41, G.z0 + 0.02, [0, 0, 1]], [-45.8, G.z1 - 0.02, [0, 0, -1]], [-38.2, G.z1 - 0.02, [0, 0, -1]]]) sconce(m, [x, y + 2.8, z], d);
  // the stair down through the rock to the harbour
  const xa = g.x - g.w / 2, xb = g.x + g.w / 2, y1 = y - g.n * RISE;
  rect(m, 'flag', xa, g.z0, xb, g.zTop, y);
  flight(m, [g.x, y1, g.zFoot], [0, -1], g.w, g.n, g.tr);
  const stairY = pl([[g.zFoot, y1], [g.zTop, y], [g.z0, y]]), springY = (z) => stairY(z) + 2.75;
  const A = [g.x, g.z0 - 0.02], B = [g.x, g.zFoot + 0.3];
  passWalls(m, A, B, g.w, 0, B[1] - A[1], (s) => stairY(A[1] + s) - 0.35, (s) => springY(A[1] + s));
  barrel(m, A, B, g.w, 1.7, (s) => springY(A[1] + s), [2.0, 6.5, 11.0], { ribW: 0.24, ribD: 0.22 });
  for (const z of [-46.0, -41.0, -36.6]) for (const s of [-1, 1]) sconce(m, [g.x + s * (g.w / 2 - 0.02), stairY(z) + 2.2, z], [-s, 0, 0]);
  // its mouth in the cave's wall: a portal of dressed stone round the arch
  const pz = g.zFoot + 0.3, yq = HB.cave.quay;
  m.add(wall({ L: 8.0, H: 12.5, t: 1.4, ext: 'ashlar', int: 'rubble', trim: 'trim', intFace: false, ends: true, top: true, openings: [{ x: 4.0, w: g.w, y0: 0, ys: 3.0, r: 2.0, kind: 'door', orders: 3, step: 0.16, hood: true }], plinth: { h: 0.6, p: 0.15 } }), along([g.x - 4.0, yq, pz], [g.x + 4.0, 0, pz]));
}

// ─────────────────────────────────────────────────────────── the harbour in the sea cave

/** A built mass standing in the water: top at y, sides down to −72, with a coping along the open edges. */
function quayBlock(m, pts, y, openEdges, mat = 'flag') {
  poly(m, mat, pts, [], y);
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    if (!openEdges.includes(i)) continue;
    const a = pts[i], b = pts[(i + 1) % n], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez);
    let o = [ez / L, 0, -ex / L]; const mx = (a[0] + b[0]) / 2 + o[0] * 0.05, mz = (a[1] + b[1]) / 2 + o[2] * 0.05;
    if (inPoly2(pts, mx, mz)) o = [-o[0], 0, -o[2]];
    face(m, 'ashlar', [a[0], -72.5, a[1]], [b[0], -72.5, b[1]], [b[0], y - 0.3, b[1]], [a[0], y - 0.3, a[1]], o);
    face(m, 'trim', [a[0], y - 0.3, a[1]], [b[0], y - 0.3, b[1]], [b[0], y + 0.012, b[1]], [a[0], y + 0.012, a[1]], o, { noCollide: true });
    face(m, 'dark', [a[0], y - 0.3, a[1]], [b[0], y - 0.3, b[1]], [b[0], y, b[1]], [a[0], y, a[1]], o, { colOnly: true });
    const ia = [a[0] - o[0] * 0.38, a[1] - o[2] * 0.38], ib = [b[0] - o[0] * 0.38, b[1] - o[2] * 0.38];
    face(m, 'trim', [a[0], y + 0.012, a[1]], [b[0], y + 0.012, b[1]], [ib[0], y + 0.012, ib[1]], [ia[0], y + 0.012, ia[1]], [0, 1, 0], { noCollide: true });
  }
}
function inPoly2(poly, x, z) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
/** A triangle facing up. */
const triUp = (m, mat, a, b, c, o = {}) => { const n = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); if (n > 0) m.tri(mat, a, b, c, o); else m.tri(mat, a, c, b, o); };

function harbour(m) {
  const C = HB.cave, yq = C.quay, nq = HB.nq, eq = HB.eq, pr = HB.pier, Ar = HB.arena, [ax, az] = Ar.c, rng = RNG(123);
  // the quays: an L along the north wall and the back wall, run on into the rock so that no seam shows
  quayBlock(m, [[nq.x0, nq.z0 - 1.5], [nq.x0, nq.z1], [eq.x0, nq.z1], [eq.x0, eq.z1 + 1.5], [eq.x1 + 1.5, eq.z1 + 1.5], [eq.x1 + 1.5, nq.z0 - 1.5]], yq, [0, 1, 2]);
  // the pier, and at its end the round platform where the lord of the harbour waits
  quayBlock(m, [[pr.x0, pr.z0], [pr.x0, pr.z1], [pr.x1, pr.z1], [pr.x1, pr.z0]], yq, [0, 3]);
  const ring = []; for (let i = 0; i < 64; i++) { const a = i / 64 * 2 * PI; ring.push([ax + Math.cos(a) * Ar.R, az + Math.sin(a) * Ar.R]); }
  quayBlock(m, ring, yq, ring.map((_, i) => i));
  // its floor: a compass of black and white stone let into the flags, a bronze ring at the middle
  m.add(new Mesh().lathe('marble_d', [[7.2, 0.004], [6.7, 0.004]], { seg: 64, noCollide: true }), T(ax, yq, az));
  m.add(new Mesh().lathe('bronze', [[1.4, 0.006], [1.15, 0.006]], { seg: 32, noCollide: true }), T(ax, yq, az));
  m.add(new Mesh().lathe('marble_d', [[1.15, 0.005], [0, 0.005]], { seg: 32, noCollide: true }), T(ax, yq, az));
  for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI, r1 = i % 4 === 0 ? 6.6 : i % 2 === 0 ? 4.6 : 3.2, w = i % 4 === 0 ? 0.42 : 0.26, c = Math.cos(a), s = Math.sin(a), p = (r, k) => [ax + c * r - s * k, yq + 0.005, az + s * r + c * k]; triUp(m, i % 4 === 0 ? 'marble_w' : 'marble_d', p(1.45, -w), p(r1, 0), p(1.45, w), { noCollide: true }); }
  // a parapet round it, open to the pier and to the water steps on the far side; fire baskets on it
  const gaps = [[-0.33, 0.33], [PI - 0.2, PI + 0.2]], inGap = (a) => gaps.some(([g0, g1]) => { let t = a; while (t < g0) t += 2 * PI; while (t > g0 + 2 * PI) t -= 2 * PI; return t <= g1; });
  for (let i = 0; i < 72; i++) {
    const a0 = i / 72 * 2 * PI, a1 = (i + 1) / 72 * 2 * PI; if (inGap(a0) || inGap(a1)) continue;
    const q = (a, r, yy) => [ax + Math.cos(a) * r, yy, az + Math.sin(a) * r];
    face(m, 'ashlar', q(a0, Ar.R - 0.45, yq), q(a1, Ar.R - 0.45, yq), q(a1, Ar.R - 0.45, yq + 0.9), q(a0, Ar.R - 0.45, yq + 0.9), [-Math.cos((a0 + a1) / 2), 0, -Math.sin((a0 + a1) / 2)]);
    face(m, 'trim', q(a0, Ar.R - 0.5, yq + 0.9), q(a1, Ar.R - 0.5, yq + 0.9), q(a1, Ar.R + 0.05, yq + 0.9), q(a0, Ar.R + 0.05, yq + 0.9), [0, 1, 0]);
    face(m, 'ashlar', q(a0, Ar.R, yq + 0.9), q(a1, Ar.R, yq + 0.9), q(a1, Ar.R, yq - 0.3), q(a0, Ar.R, yq - 0.3), [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)], { noCollide: true });
  }
  for (const g of gaps) for (const a of g) { const c = Math.cos(a), s = Math.sin(a); m.add(newel({ s: 0.62, h: 1.25 }), T(ax + c * (Ar.R - 0.25), yq, az + s * (Ar.R - 0.25))); }
  for (const a of [0.9, 2.0, 4.2, 5.4]) { const c = Math.cos(a), s = Math.sin(a); m.add(newel({ s: 0.6, h: 1.0, finial: false }), T(ax + c * (Ar.R - 0.25), yq, az + s * (Ar.R - 0.25))); m.anchor('brazier', [ax + c * (Ar.R - 0.25), yq + 1.22, az + s * (Ar.R - 0.25)], { kind: 'bowl-small' }); }
  // the water steps on the sea side of the platform, a little boat at them
  { const n = 14, tr = 0.3, x = ax - Ar.R + 0.2; flight(m, [x - n * tr, yq - n * RISE, az], [1, 0], 2.4, n, tr, true); }
  // bollards and rings along the edges
  for (let x = nq.x0 + 2; x < eq.x0 - 1; x += 6.5) m.add(bollard(), T(x, yq, nq.z1 - 0.55));
  for (let z = nq.z1 + 3; z < eq.z1; z += 6.5) if (Math.abs(z - (pr.z0 + pr.z1) / 2) > 3.5) m.add(bollard(), T(eq.x0 + 0.55, yq, z));
  for (const z of [pr.z0 + 0.5, pr.z1 - 0.5]) m.add(bollard(), T(pr.x0 + 1.2, yq, z));
  // boats: two at the north quay (one with a plank down into it), one by the east quay, a little one at the water steps
  m.add(boat({ L: 6.8, B: 2.3, D: 1.0, draft: 0.3, seed: 2, collide: true }), X(T(-58.5, C.sea, nq.z1 + 2.3), RY(0.03)));
  gangway(m, [-59.2, yq + 0.02, nq.z1 - 0.3], [-59.2, C.sea + 0.17, nq.z1 + 2.05], 0.75, { collide: false });       // (clear of the bollard at −57)
  // what the feet find on it: a ramp from the very edge of the quay, flush with its top, down onto the boat's floorboards
  face(m, 'dark', [-59.65, yq, nq.z1], [-58.75, yq, nq.z1], [-58.75, C.sea + 0.15, nq.z1 + 2.15], [-59.65, C.sea + 0.15, nq.z1 + 2.15], [0, 1, 0], { colOnly: true });
  m.add(boat({ L: 9.6, B: 2.9, D: 1.3, draft: 0.4, mast: 7.5, seed: 4 }), X(T(-68.0, C.sea, nq.z1 + 2.9), RY(-0.05)));
  m.add(boat({ L: 6.0, B: 2.1, D: 0.95, draft: 0.3, seed: 6 }), X(T(eq.x0 - 1.9, C.sea, 2.8), RY(PI / 2 + 0.04)));
  m.add(boat({ L: 4.6, B: 1.7, D: 0.8, draft: 0.28, seed: 8 }), X(T(ax - Ar.R - 3.2, C.sea, az + 2.6), RY(0.5)));
  for (const [a, b] of [[[-61.5, yq + 0.6, nq.z1 - 0.55], [-61.6, C.sea + 0.75, nq.z1 + 2.1]], [[-54.9, yq + 0.6, nq.z1 - 0.55], [-55.4, C.sea + 0.75, nq.z1 + 2.1]], [[-72.5, yq + 0.6, nq.z1 - 0.55], [-72.2, C.sea + 0.8, nq.z1 + 2.5]]]) rope(m, a, b, 0.25, 0.022);
  // the boathouse at the west end of the north quay: stone sides, a timber gable, open to the sea; a boat upturned inside
  { const B = HB.boathouse, hh = 4.2;
    WT(m, [B.x1, B.z1], [B.x1, B.z0], yq, hh, 0.6, [{ at: -30.8, w: 1.5, y0: 0, ys: 2.1, r: 0, kind: 'door' }], { ext: 'rubble', int: 'rubble' });
    WT(m, [B.x0, B.z1], [B.x1, B.z1], yq, hh, 0.6, [{ at: -67, w: 1.4, y0: 1.1, ys: 2.4, r: 0.7, kind: 'window', glass: null }], { ext: 'rubble', int: 'rubble' });
    WT(m, [B.x1, B.z0], [B.x0, B.z0], yq, hh, 0.6, [], { ext: 'rubble', int: 'rubble', intFace: true });
    m.add(gableRoof({ L: B.x1 - B.x0 + 1.0, W: B.z1 - B.z0 + 0.6, pitch: 40 }), X(T(B.x0 - 0.5, yq + hh, (B.z0 + B.z1) / 2), RY(0)));
    beamBox(m, 'oak', [B.x0 - 0.3, yq + hh - 0.45, B.z0], [B.x0 + 0.1, yq + hh, B.z1 + 0.3]);
    for (const z of [B.z0 + 0.3, B.z1 - 0.3]) beamBox(m, 'oak', [B.x0 - 0.2, yq, z - 0.18], [B.x0 + 0.16, yq + hh - 0.45, z + 0.18]);
    const ub = boat({ L: 5.4, B: 1.9, D: 0.85, draft: 0.3, seed: 10 }); m.add(ub, X(T(-67.4, yq + 1.3, -31.0), RZ(PI), RY(0.08)));
    for (const x of [-69.2, -65.6]) { beamBox(m, 'oak', [x - 0.12, yq, -32.0], [x + 0.12, yq + 0.62, -30.0]); beamBox(m, 'oak', [x - 0.15, yq + 0.62, -32.2], [x + 0.15, yq + 0.74, -29.8]); }
    m.add(netHeap({ r: 0.8, seed: 3 }), T(-63.4, yq, -33.6)); m.add(coil({ R: 0.36 }), T(-70.6, yq, -33.8)); m.add(P.lantern({ chain: 0.6 }), T(-67.0, yq + hh - 0.5, -31.0));
    m.add(anchor({ L: 2.0 }), X(T(-61.4, yq + 0.1, -26.0), RZ(0.15), RY(-0.4)));
  }
  // the crane at the edge of the east quay, its jib over the water; casks, crates, sacks and nets along the walls
  m.add(crane({ H: 5.8, J: 4.8, load: 2.4 }), X(T(eq.x0 + 1.1, yq, -15.5), RY(PI)));
  const crates = (x, z, n, seed) => { for (let k = 0; k < n; k++) m.add(P.crate({ w: 0.9, d: 0.85, h: 0.86, seed: seed + k }), X(T(x + (k % 2) * 0.15, yq + Math.floor(k / 2) * 0.88, z + (k % 2) * 0.95), RY(0.15 * k))); };
  crates(-36.4, -12.6, 3, 1); crates(-37.9, -33.9, 4, 7); crates(-48.6, -34.0, 3, 21);
  for (let i = 0; i < 6; i++) m.add(P.barrel({ seed: 50 + i }), T(-36.5 - (i % 2) * 0.75, yq, -9.4 + Math.floor(i / 2) * 0.8));
  for (let i = 0; i < 5; i++) m.add(P.barrel({ seed: 60 + i }), T(-52.6 + i * 0.8, yq, -34.1));      // (west of the gate stair's foot)
  for (let i = 0; i < 6; i++) m.add(P.sack({ seed: 70 + i }), X(T(-36.6 - (i % 3) * 0.5, yq, -30.2 + Math.floor(i / 3) * 0.7), RY(i)));
  m.add(netRack({ L: 3.8, H: 2.4, seed: 2 }), X(T(-50.4, yq, -34.2), RY(0)));
  m.add(netRack({ L: 3.6, H: 2.2, seed: 7, side: -1 }), X(T(-36.0, yq, -14.4), RY(-PI / 2)));
  m.add(netHeap({ r: 1.0, seed: 8 }), T(-37.8, yq, -6.2)); m.add(netHeap({ r: 0.7, seed: 9 }), T(-64.2, yq, -24.4));
  for (const [x, z] of [[-37.2, -27.6], [-37.0, -26.9], [-36.6, -27.4]]) m.add(pot({ r: 0.3 }), T(x, yq, z));
  m.add(coil({ R: 0.42, n: 5 }), T(-46.6, yq, -12.2)); m.add(coil({ R: 0.3 }), T(-50.9, yq, -4.4));
  m.add(anchor({ L: 2.6 }), X(T(-35.9, yq + 0.1, -4.6), RZ(0.18), RY(PI / 2)));
  // torches on posts along the quays; the gate's portal has its own pair
  for (const p of [[-67.2, nq.z1 - 1.1], [-63.9, -33.6], [-49.6, nq.z1 - 1.1], [eq.x0 + 1.1, -9.8], [eq.x0 + 0.9, 7.6], [-36.3, -27.8], [-36.3, -5.6], [pr.x0 + 1.9, pr.z0 + 0.4]]) torchPost(m, [p[0], yq, p[1]]);
  const g = HB.gate; for (const s of [-1, 1]) sconce(m, [g.x + s * 3.2, yq + 3.4, g.zFoot + 0.3 + 0.02], [0, 0, 1]);
}

export function seaStair(o = {}) {
  const m = new Mesh();
  for (const [k, f] of [['tower', seaTower], ['stair', stairwell], ['chapel', chapelOfTheDrowned], ['store', smugglersStore], ['seagate', seaGate], ['harbour', harbour]]) {
    const n0 = m.triCount; f(m); if (o.verbose) console.log('   ', k.padEnd(10), m.triCount - n0);
  }
  return m;
}

// ─────────────────────────────────────────────────────────── the rock cut away (in the H frame)
// Boxes [x0, y0, z0, x1, y1, z1] round the tower's inside, the chambers and the gate stair; the cave is a shape of its own.
export const HCARVE = [
  [-57.75, -61.4, -53.75, -49.15, 21, -37.75],                 // the stairwell (out to just inside the tower's outer faces)
  [-49.6, -25.4, -64.5, -34.4, -14.4, -50.3],                  // the chapel
  [-34.6, -24.6, -60.3, -32.9, -18.2, -55.0],                  // its altar recess
  [-62.6, -49.4, -69.5, -45.4, -39.2, -52.7],                  // the store (and its door through the tower's wall)
  [-49.6, -61.4, -65.5, -32.4, -50.6, -50.3],                  // the guardroom
  [-44.3, -69.6, -51.0, -39.7, -55.0, -33.0],                  // the gate stair
  [-47.0, -69.0, -36.6, -37.0, -57.0, -33.0],                  // the gate's portal in the cave wall
];
// Where the chapel's north-east corner comes near the north face of the crag, the face is let out (≤ 1.6 m, over 5 m)
// so that two metres of rock stay: [x, y, z (H frame), radius, amount].
export const HKEEP = [[-34.5, -15.5, -67.0, 5.5, 1.6], [-42.0, -16.5, -67.5, 6.0, 1.2], [-64.5, -40.0, -55.0, 4.5, 0.9]];
export function hkeep(x, y, z) {
  const [hx, hz] = toH(x, z); let s = 0;
  for (const [kx, ky, kz, r, a] of HKEEP) { const d = Math.hypot(hx - kx, y - ky, hz - kz); if (d < r) { const t = Math.max(0, Math.min(1, (d - 0.3 * r) / (0.7 * r))); s += a * (1 - t * t * (3 - 2 * t)); } }
  return s;
}
/** The cave: a rounded hall from the back wall (x −35) out through the cliff, its roof a vault across z, highest seaward. */
export function caveSDF(x, y, z) {
  const cx = -65, cz = -14, hx = 30, hz = 21, rc = 6;
  const qx = Math.abs(x - cx) - (hx - rc), qz = Math.abs(z - cz) - (hz - rc);
  const dPlan = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - rc;
  const u = (z - cz) / hz, fx = x < -52 ? 1 : Math.max(0.36, 1 - (x + 52) / 17 * 0.64);
  const ceil = -64 + 20 * Math.sqrt(Math.max(0, 1 - u * u)) * fx;
  return Math.max(dPlan, (y - ceil) * 0.8, HB.cave.floor - y) - fbm3(x * 0.1, y * 0.1, z * 0.1, { oct: 3, seed: 71 }) * 1.2;
}
export const caveBox = [-96, -77, -36.5, -33, -42, 8.5];        // what the cave can reach (H frame), for the bounds
const boxSD = (b, x, y, z) => { const qx = Math.max(b[0] - x, x - b[3]), qy = Math.max(b[1] - y, y - b[4]), qz = Math.max(b[2] - z, z - b[5]); return qx > 0 || qy > 0 || qz > 0 ? Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) : Math.max(qx, qy, qz); };
/** Signed distance (world coordinates in, negative inside) to everything cut for the sea stair and the harbour. */
export function carveH(x, y, z) {
  const [hx, hz] = toH(x, z);
  let d = 1e9;
  for (const b of HCARVE) d = Math.min(d, boxSD(b, hx, y, hz));
  if (hx > caveBox[0] - 2 && hx < caveBox[3] + 2 && y > caveBox[1] - 2 && y < caveBox[4] + 2 && hz > caveBox[2] - 2 && hz < caveBox[5] + 2) d = Math.min(d, caveSDF(hx, y, hz));
  return d;
}
/** World AABB of carveH (for the crag's bounds test). */
export const HCARVE_BOUNDS = (() => {
  const all = [...HCARVE, caveBox]; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const b of all) for (const x of [b[0], b[3]]) for (const z of [b[2], b[5]]) { const w = toW(x, 0, z); lo = [Math.min(lo[0], w[0]), Math.min(lo[1], b[1]), Math.min(lo[2], w[2])]; hi = [Math.max(hi[0], w[0]), Math.max(hi[1], b[4]), Math.max(hi[2], w[2])]; }
  return [lo[0] - 3, lo[1] - 3, lo[2] - 3, hi[0] + 3, hi[1] + 3, hi[2] + 3];
})();

// ─────────────────────────────────────────────────────────── named places, and where the ambient probes go
// meta.areas boxes in the upper ward's frame ('u': y measured from the upper ward, world y − 12)
export const HAREAS = [
  { name: '海门阶', sub: 'THE SEA STAIR', f: 'u', box: [-57.9, -73, -53.9, -49.0, 8, -37.6] },
  { name: '溺者礼拜堂', sub: 'THE CHAPEL OF THE DROWNED', f: 'u', box: [-49.0, -36.5, -64.9, -30.4, -25, -50.9] },
  { name: '走私者仓库', sub: "THE SMUGGLERS' STORE", f: 'u', box: [-62.0, -60.5, -68.9, -46.0, -51, -53.9] },
  { name: '海门', sub: 'THE SEA GATE', f: 'u', box: [-49.0, -81, -64.9, -33.0, -61, -34.9] },
  { name: '码头', sub: 'THE HARBOUR', f: 'u', box: [-80, -84, -34.9, -33, -56, 8] },
];
/** Probe points (world coordinates) through the sea stair, its chambers and the harbour. */
export const HPROBES = (() => {
  const out = [], add = (x, y, z) => out.push(toW(x, y, z)), St = HB.st, xwc = (St.xw[0] + St.xw[1]) / 2, xec = (St.xe[0] + St.xe[1]) / 2;
  for (const y of St.yN) { add(-55.3, y + 1.5, -51.7); add(-51.6, y + 1.5, -51.7); }
  for (const y of St.yS) { add(-55.3, y + 1.5, -39.8); add(-51.6, y + 1.5, -39.8); }
  for (const y of St.yN) if (y > St.yN[St.yN.length - 1]) add(xec, y - 3 + 1.5, -45.76);
  for (const y of St.yS) add(xwc, y - 3 + 1.5, -45.76);
  add(-53.45, 15.5, -45.76);
  const grid = (R, hs) => { for (let x = R.x0 + 1.6; x < R.x1 - 1; x += 3.2) for (let z = R.z0 + 1.6; z < R.z1 - 1; z += 3.2) for (const h of hs) add(x, R.y + h, z); };
  grid(HB.chapel, [1.5, 3.4]); grid(HB.store, [1.5]); grid(HB.guard, [1.5, 3.0]);
  const g = HB.gate; for (const z of [-49.6, -46, -42, -38, -35.6]) add(g.x, (z > g.zTop ? g.y - (z - g.zTop) / g.tr * RISE : g.y) + 1.5, z);
  const yq = HB.cave.quay, nq = HB.nq, eq = HB.eq, Ar = HB.arena;
  for (let x = nq.x0 + 1.5; x < nq.x1 - 1; x += 3.5) for (let z = nq.z0 + 1.5; z < nq.z1 - 0.5; z += 3.4) for (const h of [1.5, 2.9]) add(x, yq + h, z);
  for (let x = eq.x0 + 1.5; x < eq.x1 - 1; x += 3.4) for (let z = eq.z0 + 1.5; z < eq.z1 - 0.5; z += 3.5) for (const h of [1.5, 2.9]) add(x, yq + h, z);
  for (const x of [-49.5, -51.5]) add(x, yq + 1.5, -6);
  for (let r = 0; r <= 8; r += 3.6) for (let k = 0, nk = r ? Math.round(r * 1.6) : 1; k < nk; k++) { const a = k / nk * 2 * PI; for (const h of [1.5, 2.9]) add(Ar.c[0] + Math.cos(a) * r, yq + h, Ar.c[1] + Math.sin(a) * r); }
  return out;
})();
