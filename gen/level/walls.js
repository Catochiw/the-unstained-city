// The wall-walks of the lower ward: two stairs up from the court, rooms in the corner towers where two walks meet, and the
// way across the gatehouse (a little bridge from each south walk to its drum tower, the drum's upper room, and the chamber
// over the gate between them). The curtains, towers and the doors in them are in lower.js; this adds what is inside.
import { Mesh } from '../lib/mesh.js';
import { T, RY, RX, X, basis, sub, cross, dot } from '../lib/math.js';
import { wall } from '../kit/arch.js';
import { stairs, balustrade, newel, along } from '../kit/build.js';
import * as PR from '../kit/profiles.js';
import { polyFrames } from '../lib/paths.js';
import { floorPoly } from './lower.js';
import { WALKSTAIR } from './site.js';

const PI = Math.PI, RISE = 1 / 6;
/** Local frame of a flight: +X up the stair along `dir` ([x, z], unit), +Z to the right of that, origin at the foot. */
export const flightFrame = (o, dir) => basis([dir[0], 0, dir[1]], [0, 1, 0], [-dir[1], 0, dir[0]], o);
/** Shear matrix: y' = y + k·x (for raking balustrades up a flight built along +X). */
export const rake = (k) => new Float64Array([1, k, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
/** Quad a b c d (a planar loop) wound so that it faces along n. */
export function face(m, mat, a, b, c, d, n, o = {}) {
  const f = cross(sub(b, a), sub(c, a));
  if (dot(f, n) < 0) m.quad(mat, d, c, b, a, o); else m.quad(mat, a, b, c, d, o);
}

/** Stepped side outline of a flight (local XY, +X up the stair), from x = a to x = b, closed underneath by bottom(x). */
function sideOutline(n, tr, a, b, bottom) {
  const top = (x) => Math.min(n, Math.max(1, Math.ceil(x / tr - 1e-9))) * RISE, pts = [];
  const nb = Math.max(1, Math.ceil((b - a) / 0.9));
  for (let i = 0; i <= nb; i++) { const x = a + (b - a) * i / nb; pts.push([x, bottom(x)]); }
  pts.push([b, top(b)]);
  for (let i = Math.min(n - 1, Math.ceil(b / tr - 1e-9) - 1); i >= 0; i--) {
    const x = i * tr; if (x < a - 1e-6) break;
    if (x < a + 1e-6) { pts.push([x, (i + 1) * RISE]); break; }
    pts.push([x, (i + 1) * RISE], [x, i * RISE]);
  }
  if (pts[pts.length - 1][0] > a + 1e-6) pts.push([a, top(a + 1e-6)]);
  const out = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-6);
  while (out.length > 3 && Math.hypot(out[out.length - 1][0] - out[0][0], out[out.length - 1][1] - out[0][1]) < 1e-6) out.pop();
  return out;
}

/**
 * Side panel of a flight on its open side (local +Z), from x = a to b, closed underneath by bottom(x) (local).
 * (The panel against the wall is left out; the treads, nosings and the collision ramp come from the kit's stairs().)
 */
function sidePanel(m, M, w, n, tr, bottom, a = 0, b = n * tr) {
  m.add(new Mesh().extrude('ashlar', sideOutline(n, tr, a, b, bottom), [], w / 2 - 0.01, w / 2, { side: false, back: false }), M);
}
const treads = (m, M, w, n, tr) => m.add(stairs({ w, n, tread: tr, rise: RISE, sides: false }), M);

/** Raked balustrade along the open edge of a flight built along local +X (base on the line through the foot). */
function rail(m, M, L, k, z) { m.add(balustrade(L, { h: 1.12 }), X(M, T(0, 0, z), rake(k))); }

/** One stepped corbel against a wall plane (wall toward +dz), its top at y. */
function corbel(m, x, y, z, dz, steps = 3, d0 = 0.42) {
  for (let i = 0; i < steps; i++) { const h = 0.2, d = d0 * (1 - i / (steps + 0.2)), a = 0.16 - i * 0.025; m.box('trim', [x - a, y - h * (i + 1), dz > 0 ? z - d : z], [x + a, y - h * i, dz > 0 ? z : z + d], { ch: 0.018 }); }
}

// ─────────────────────────────────────────────────────────── the stair on the east curtain

function stairEast(m) {
  const S = WALKSTAIR.E, x1 = S.face, x0 = S.face - S.w, xc = (x0 + x1) / 2, L = S.n * S.tread, H1 = S.n * RISE, k = H1 / L;
  const z1 = S.foot + L, z2 = z1 + S.land, z3 = z2 + L;            // top of flight 1, foot of flight 2, top of flight 2
  const F1 = flightFrame([xc, 0, S.foot], [0, 1]), F2 = flightFrame([xc, H1, z2], [0, 1]);
  // (local +Z of these frames is world −x: the open side, toward the court)
  treads(m, F1, S.w, S.n, S.tread); sidePanel(m, F1, S.w, S.n, S.tread, () => 0);
  treads(m, F2, S.w, S.n, S.tread); sidePanel(m, F2, S.w, S.n, S.tread, () => -H1);
  // the landing, faced on the court side
  face(m, 'ashlar', [x0, 0, z1], [x0, 0, z2], [x0, H1, z2], [x0, H1, z1], [-1, 0, 0]);
  face(m, 'flag', [x0, H1, z1], [x1, H1, z1], [x1, H1, z2], [x0, H1, z2], [0, 1, 0]);
  // the top landing, run round the curve of the SE tower until it meets it
  const R = 4.98, zc = (x) => 56 - Math.sqrt(R * R - (x - 18) ** 2), top = [[x0, z3], [x1, z3]];
  for (let i = 0; i <= 8; i++) { const x = x1 - (x1 - x0) * i / 8; top.push([x, zc(x)]); }
  floorPoly(m, 'flag', top, 2 * H1);
  face(m, 'ashlar', [x0, 0, z3], [x0, 0, zc(x0) + 0.3], [x0, 2 * H1, zc(x0) + 0.3], [x0, 2 * H1, z3], [-1, 0, 0]);
  // balustrade on the open side; newels at the foot, the landing and the top; a fire basket on the first
  const xr = x0 + 0.11, zt = zc(x0) - 0.12;
  rail(m, F1, L, k, S.w / 2 - 0.11); rail(m, F2, L, k, S.w / 2 - 0.11);
  m.add(balustrade(S.land, { h: 1.12 }), X(T(xr, H1, z1), RY(-PI / 2)));
  m.add(balustrade(zt - z3, { h: 1.12 }), X(T(xr, 2 * H1, z3), RY(-PI / 2)));
  for (const [z, y, fire] of [[S.foot + 0.05, 0, 1], [z1, H1, 0], [z2, H1, 0], [z3, 2 * H1, 0], [zt, 2 * H1, 0]]) {
    m.add(newel({ s: 0.5, h: 1.45, finial: !fire }), T(xr, y, z));
    if (fire) m.anchor('brazier', [xr, y + 1.78, z], { kind: 'bowl-small' });
  }
  // the slit behind the upper flight now looks into masonry: give it a dark back
  face(m, 'dark', [x1 - 0.02, 3.6, 42.1], [x1 - 0.02, 3.6, 43.5], [x1 - 0.02, 5.8, 43.5], [x1 - 0.02, 5.8, 42.1], [1, 0, 0], { noCollide: true });
}

// ─────────────────────────────────────────────────────────── the stair on the south curtain

function stairSouth(m) {
  const S = WALKSTAIR.S, z1 = S.face, z0 = S.face - S.w, zc = (z0 + z1) / 2, L = S.n * S.tread, H1 = S.n * RISE, k = H1 / L;
  const x1 = S.foot - L, x2 = x1 - S.land, x3 = x2 - L, x4 = x3 - S.topLand;   // flight 1 top, flight 2 foot, flight 2 top, landing end
  const F1 = flightFrame([S.foot, 0, zc], [-1, 0]), F2 = flightFrame([x2, H1, zc], [-1, 0]);
  // (local +Z of these frames is world −z: the open side, toward the court)
  treads(m, F1, S.w, S.n, S.tread); sidePanel(m, F1, S.w, S.n, S.tread, () => 0);
  // the upper flight is solid as far as the ivy on the wall; beyond, it is corbelled out from the curtain and flies over it
  const xs = x2 - S.solidTo, soff = (x) => k * x - 1.55, yS = H1 + soff(xs), yT = H1 + soff(L), yL = 2 * H1 - 1.55;
  treads(m, F2, S.w, S.n, S.tread);
  sidePanel(m, F2, S.w, S.n, S.tread, () => -H1, 0, xs);
  sidePanel(m, F2, S.w, S.n, S.tread, soff, xs, L);
  face(m, 'ashlar', [x1, 0, z0], [x2, 0, z0], [x2, H1, z0], [x1, H1, z0], [0, 0, -1]);
  face(m, 'flag', [x1, H1, z0], [x2, H1, z0], [x2, H1, z1], [x1, H1, z1], [0, 1, 0]);
  // the end of the solid part, a pier facing west from the ground up to the soffit; the soffit; the landing slab
  face(m, 'ashlar', [S.solidTo, 0, z0], [S.solidTo, 0, z1], [S.solidTo, yS, z1], [S.solidTo, yS, z0], [-1, 0, 0]);
  face(m, 'ashlar', [S.solidTo, yS, z0], [x3, yT, z0], [x3, yT, z1], [S.solidTo, yS, z1], [0.5, -1, 0]);
  face(m, 'ashlar', [x3, yL, z0], [x4, yL, z0], [x4, yL, z1], [x3, yL, z1], [0, -1, 0]);
  face(m, 'ashlar', [x3, yL, z0], [x3, 2 * H1, z0], [x4, 2 * H1, z0], [x4, yL, z0], [0, 0, -1]);
  face(m, 'ashlar', [x4, yL, z0], [x4, 2 * H1, z0], [x4, 2 * H1, z1], [x4, yL, z1], [-1, 0, 0]);
  face(m, 'flag', [x3, 2 * H1, z0], [x3, 2 * H1, z1], [x4, 2 * H1, z1], [x4, 2 * H1, z0], [0, 1, 0]);
  // a roll along the flying edge; corbels under it against the wall; a deep stack under the end of the landing
  m.sweep('trim', [[0.0, -0.13], [0.04, -0.13], [0.09, -0.1], [0.1, -0.05], [0.07, -0.01], [0.0, 0.0]], polyFrames([[S.solidTo, yS, z0], [x3, yT, z0], [x4 - 0.02, yL, z0]], { up: [0, 0, -1] }).map((f) => ({ ...f, n: [0, 0, -1], b: [0, 1, 0] })), { caps: true });
  for (let x = S.solidTo - 0.75; x > x3 + 0.3; x -= 0.85) corbel(m, x, H1 + soff(x2 - x), z1, 1);
  for (const x of [x3 - 0.4, x4 + 0.45]) corbel(m, x, yL, z1, 1, 4, 1.25);
  // balustrade on the open side, with a return across the end of the landing; newels; a fire basket at the foot
  const zr = z0 + 0.11;
  rail(m, F1, L, k, S.w / 2 - 0.11); rail(m, F2, L, k, S.w / 2 - 0.11);
  m.add(balustrade(S.land, { h: 1.12 }), X(T(x1, H1, zr), RY(PI)));
  m.add(balustrade(S.topLand - 0.12, { h: 1.12 }), X(T(x3, 2 * H1, zr), RY(PI)));
  m.add(balustrade(S.w - 0.25, { h: 1.12 }), X(T(x4 + 0.11, 2 * H1, zr + 0.12), RY(-PI / 2)));
  for (const [x, y, fire] of [[S.foot - 0.05, 0, 1], [x1, H1, 0], [x2, H1, 0], [x3, 2 * H1, 0], [x4 + 0.11, 2 * H1, 0]]) {
    m.add(newel({ s: 0.5, h: 1.45, finial: !fire }), T(x, y, zr));
    if (fire) m.anchor('brazier', [x, y + 1.78, zr], { kind: 'bowl-small' });
  }
  face(m, 'dark', [-20.1, 3.6, z1 - 0.02], [-21.5, 3.6, z1 - 0.02], [-21.5, 5.8, z1 - 0.02], [-20.1, 5.8, z1 - 0.02], [0, 0, 1], { noCollide: true });
}

// ─────────────────────────────────────────────────────────── rooms in the towers

/** Boarded ceiling on beams over a round room (centre cx, cz; radius r) at height y: boards face down, beams run along x. */
function ceilingRound(m, cx, cz, r, y, beams = 5) {
  m.add(new Mesh().lathe('oak', [[0, y], [r + 0.06, y]], { seg: Math.round(r * 7), uv: 'box' }), T(cx, 0, cz));
  for (let i = 0; i < beams; i++) {
    const z = cz + (i - (beams - 1) / 2) * (2 * r / (beams + 0.4)), hw = Math.sqrt(Math.max(0, r * r - (z - cz) ** 2)) + 0.25;
    m.box('oak', [cx - hw, y - 0.3, z - 0.12], [cx + hw, y, z + 0.12], { ch: 0.02, skip: 'Y', tint: 'rand' });
  }
}
const disc = (m, mat, cx, cz, r, y) => m.add(new Mesh().lathe(mat, [[r, y], [0, y]], { seg: Math.round(r * 7.5), uv: 'box' }), T(cx, 0, cz));
const onWall = (cx, cz, r, a, y) => { const s = Math.sin(a * PI / 180), c = Math.cos(a * PI / 180); return [[cx + s * (r - 0.02), y, cz + c * (r - 0.02)], [-s, 0, -c]]; };

function towerRooms(m) {
  // SW tower (centre −40, 56; inner radius 4.6): floor at the west walk (9), a stair up to the south walk's door (11)
  { const cx = -40, cz = 56, ri = 4.6;
    disc(m, 'flag', cx, cz, ri + 0.06, 9);
    const a = 98.5 * PI / 180, d = [Math.sin(a), Math.cos(a)], n = 12, tr = 0.28, run = n * tr, top = 0.78, w = 1.5;
    const r0 = ri - top - run, F = flightFrame([cx + d[0] * r0, 9, cz + d[1] * r0], d);
    m.add(stairs({ w, n, tread: tr, rise: RISE }), F);
    const lm = new Mesh(); lm.box('ashlar', [run, 0, -w / 2], [run + top + 0.15, 2, w / 2], { skip: 'yY' }); face(lm, 'flag', [run, 2, -w / 2], [run + top + 0.15, 2, -w / 2], [run + top + 0.15, 2, w / 2], [run, 2, w / 2], [0, 1, 0]);
    m.add(lm, F);
    for (const s of [-1, 1]) {
      m.add(balustrade(run, { h: 1.1, t: 0.16 }), X(F, T(0, 0, s * (w / 2 - 0.09)), rake(2 / run)));
      m.add(balustrade(top - 0.05, { h: 1.1, t: 0.16 }), X(F, T(run, 2, s * (w / 2 - 0.09))));
      m.add(newel({ s: 0.28, h: 1.3 }), X(F, T(0.15, 0, s * (w / 2 - 0.14))));
    }
    ceilingRound(m, cx, cz, ri, 14.2, 6);
    const [p, dir] = onWall(cx, cz, ri, 205, 10.9); m.anchor('sconce', p, { dir });
  }
  // SE tower (centre 18, 56; inner radius 3.4): both walks come in at 11; the fighting top is overhead at 15
  { const cx = 18, cz = 56, ri = 3.4;
    disc(m, 'flag', cx, cz, ri + 0.06, 11);
    ceilingRound(m, cx, cz, ri, 14.5, 4);
    const [p, dir] = onWall(cx, cz, ri, 330, 12.9); m.anchor('sconce', p, { dir });
  }
}

/** Horizontal part of a disc (centre cx, cz; radius r) between z0 and z1, at y (a floor). */
function discBand(m, mat, cx, cz, r, z0, z1, y) {
  const pts = [], n = 14, half = (z) => Math.sqrt(Math.max(0, r * r - (z - cz) ** 2));
  for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n; pts.push([cx - half(z), z]); }
  for (let i = n; i >= 0; i--) { const z = z0 + (z1 - z0) * i / n; pts.push([cx + half(z), z]); }
  floorPoly(m, mat, pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-4), y);
}

/**
 * A stair round the inside of a tower wall: from angle a0 to a1 (degrees, 0 toward +z, 90 toward +x), n risers of 1/6 up
 * from y0, between radii r0 and r1 (r1 inside the wall). Solid under the treads, a parapet on its open (inner) edge.
 */
function wallStair(m, cx, cz, a0, a1, n, y0, r0, r1) {
  const P2 = (a, r) => [cx + Math.sin(a * PI / 180) * r, cz + Math.cos(a * PI / 180) * r], da = (a1 - a0) / n, ph = 1.0, pt = 0.2;
  const up = (a, r) => (a1 > a0 ? 1 : -1);
  for (let i = 0; i < n; i++) {
    const aa = a0 + da * i, ab = aa + da, y = y0 + (i + 1) * RISE, A0 = P2(aa, r0), A1 = P2(aa, r1), B0 = P2(ab, r0), B1 = P2(ab, r1);
    face(m, 'step', [A0[0], y, A0[1]], [A1[0], y, A1[1]], [B1[0], y, B1[1]], [B0[0], y, B0[1]], [0, 1, 0], { noCollide: true });
    const n0 = [-Math.sin(aa * PI / 180 + Math.sign(da) * PI / 2), 0, -Math.cos(aa * PI / 180 + Math.sign(da) * PI / 2)];
    face(m, 'step', [A0[0], y - RISE, A0[1]], [A1[0], y - RISE, A1[1]], [A1[0], y, A1[1]], [A0[0], y, A0[1]], n0, { noCollide: true });
    // the inner side, from the floor up to the parapet's top; the parapet's face toward the stair and its cap
    const yp = y0 + (i + 0.5) * RISE + ph, inn = [-(Math.sin((aa + ab) / 2 * PI / 180)), 0, -(Math.cos((aa + ab) / 2 * PI / 180))];
    face(m, 'ashlar', [A0[0], y0, A0[1]], [B0[0], y0, B0[1]], [B0[0], yp, B0[1]], [A0[0], yp, A0[1]], inn);
    const C0 = P2(aa, r0 + pt), D0 = P2(ab, r0 + pt);
    face(m, 'ashlar', [C0[0], y, C0[1]], [D0[0], y, D0[1]], [D0[0], yp, D0[1]], [C0[0], yp, C0[1]], [-inn[0], 0, -inn[2]]);
    face(m, 'trim', [A0[0], yp, A0[1]], [B0[0], yp, B0[1]], [D0[0], yp, D0[1]], [C0[0], yp, C0[1]], [0, 1, 0]);
  }
  // what the feet find: a smooth ramp up the middle of the treads
  for (let i = 0; i < n; i++) {
    const aa = a0 + da * i, ab = aa + da, ya = y0 + i * RISE, yb = y0 + (i + 1) * RISE, A0 = P2(aa, r0 + pt), A1 = P2(aa, r1), B0 = P2(ab, r0 + pt), B1 = P2(ab, r1);
    face(m, 'dark', [A0[0], ya + 0.02, A0[1]], [A1[0], ya + 0.02, A1[1]], [B1[0], yb + 0.02, B1[1]], [B0[0], yb + 0.02, B0[1]], [0, 1, 0], { colOnly: true });
  }
}

/** A wayside shrine against the south curtain's foot, under the flying part of the south stair: easily missed. */
function hiddenShrine(m) {
  const x = -24.6, z = 53.8, g = new Mesh();
  g.box('trim', [-0.75, 0, -0.32], [0.75, 0.32, 0], { ch: 0.03 });                                   // step
  for (const s of [-1, 1]) g.box('trim', [s * 0.62 - 0.13, 0.32, -0.26], [s * 0.62 + 0.13, 2.05, 0], { ch: 0.03 });   // jambs
  g.box('trim', [-0.78, 2.05, -0.34], [0.78, 2.3, 0], { ch: 0.03 });                                  // lintel and hood
  g.add(new Mesh().box('trim', [-0.82, 0, -0.16], [0.82, 0.12, 0.16], { ch: 0.02 }), X(T(0, 2.42, -0.17), RX(0)));
  face(g, 'marble_d', [-0.49, 0.32, -0.01], [0.49, 0.32, -0.01], [0.49, 2.05, -0.01], [-0.49, 2.05, -0.01], [0, 0, -1]);
  g.box('trim', [-0.45, 0.95, -0.24], [0.45, 1.01, 0], { noCollide: true });                         // shelf
  m.add(g, T(x, 0, z));
  m.add(new Mesh().lathe('wax', [[0, 0], [0.03, 0], [0.03, 0.16], [0, 0.17]], { seg: 8, noCollide: true }), T(x - 0.2, 1.01, z - 0.12));
  m.anchor('candle', [x - 0.2, 1.2, z - 0.12], {});
}

// ─────────────────────────────────────────────────────────── the north towers: from the walks up into the upper ward

function northTowers(m) {
  // NE tower (centre 19.5, 9; inner radius 2.8): the east walk comes in at 11 (door at 324°); six steps the whole width of
  // the room go up to the upper ward's level (12) and the door out onto the terrace (180°)
  { const cx = 19.5, cz = 9, ri = 2.8, zf = 9.25, zt = zf - 6 * 0.28;
    discBand(m, 'flag', cx, cz, ri + 0.06, zf, cz + ri + 0.06, 11);
    discBand(m, 'flag', cx, cz, ri + 0.06, cz - ri - 0.06, zt, 12);
    m.add(stairs({ w: 2 * ri + 0.2, n: 6, tread: 0.28, rise: RISE, sides: false }), flightFrame([cx, 11, zf], [0, -1]));
    ceilingRound(m, cx, cz, ri, 15.6, 4);
    { const [p, dir] = onWall(cx, cz, ri, 260, 13.4); m.anchor('sconce', p, { dir }); }
    { const [p, dir] = onWall(cx, cz, ri, 100, 14.6); m.anchor('sconce', p, { dir }); }
  }
  // NW tower (centre −41.5, 9; inner radius 3.1): the west walk comes in at 9 (door at 33°); a stair climbs round the east
  // side of the room to the upper ward's level (12) at the door out onto the parvis (180°)
  { const cx = -41.5, cz = 9, ri = 3.1, r0 = 1.25;
    disc(m, 'flag', cx, cz, ri + 0.06, 9);
    wallStair(m, cx, cz, 50, 160, 18, 9, r0, ri + 0.25);
    // the landing at the top, round to beyond the door; its open edge has the same parapet
    const P2 = (a, r) => [cx + Math.sin(a * PI / 180) * r, cz + Math.cos(a * PI / 180) * r], la = [160, 206];
    const pts = []; for (let k = 0; k <= 8; k++) pts.push(P2(la[0] + (la[1] - la[0]) * k / 8, ri + 0.25)); for (let k = 8; k >= 0; k--) pts.push(P2(la[0] + (la[1] - la[0]) * k / 8, r0));
    floorPoly(m, 'flag', pts, 12);
    for (let k = 0; k < 8; k++) {
      const aa = la[0] + (la[1] - la[0]) * k / 8, ab = la[0] + (la[1] - la[0]) * (k + 1) / 8, A = P2(aa, r0), B = P2(ab, r0), C = P2(aa, r0 + 0.2), D = P2(ab, r0 + 0.2), inn = [-Math.sin((aa + ab) / 2 * PI / 180), 0, -Math.cos((aa + ab) / 2 * PI / 180)];
      face(m, 'ashlar', [A[0], 9, A[1]], [B[0], 9, B[1]], [B[0], 13, B[1]], [A[0], 13, A[1]], inn);
      face(m, 'ashlar', [C[0], 12, C[1]], [D[0], 12, D[1]], [D[0], 13, D[1]], [C[0], 13, C[1]], [-inn[0], 0, -inn[2]]);
      face(m, 'trim', [A[0], 13, A[1]], [B[0], 13, B[1]], [D[0], 13, D[1]], [C[0], 13, C[1]], [0, 1, 0]);
    }
    { const e = la[1], A = P2(e, r0), B = P2(e, ri + 0.25), n = [Math.sin((e + 90) * PI / 180), 0, Math.cos((e + 90) * PI / 180)];
      face(m, 'ashlar', [A[0], 9, A[1]], [B[0], 9, B[1]], [B[0], 13, B[1]], [A[0], 13, A[1]], n);
      face(m, 'trim', [A[0], 13, A[1]], [B[0], 13, B[1]], [B[0] - n[0] * 0.2, 13, B[1] - n[2] * 0.2], [A[0] - n[0] * 0.2, 13, A[1] - n[2] * 0.2], [0, 1, 0]); }
    ceilingRound(m, cx, cz, ri, 16.4, 5);
    { const [p, dir] = onWall(cx, cz, ri, 300, 12.6); m.anchor('sconce', p, { dir }); }
    { const [p, dir] = onWall(cx, cz, ri, 120, 15.0); m.anchor('sconce', p, { dir }); }
  }
}

// ─────────────────────────────────────────────────────────── the way across the gatehouse

function gateCrossing(m) {
  for (const sx of [-1, 1]) {
    const cx = sx * 8.8, cz = 63.5, ri = 4.2;
    // the drum's upper room at walk level
    disc(m, 'flag', cx, cz, ri + 0.06, 11);
    ceilingRound(m, cx, cz, ri, 16.9, 6);
    { const [p, dir] = onWall(cx, cz, ri, 180 - sx * 45, 13.0); m.anchor('sconce', p, { dir }); }
    // the bridge from the curtain's walk to the drum's door: a slab on corbels with a parapet each side
    const xb0 = cx - 0.75, xb1 = cx + 0.75, zb0 = 56.05, zb1 = 57.85;
    m.box('ashlar', [xb0, 10.5, zb0], [xb1, 11, zb1], { skip: 'Yz' }); face(m, 'flag', [xb0, 11, zb0], [xb1, 11, zb0], [xb1, 11, zb1], [xb0, 11, zb1], [0, 1, 0]);
    for (const x of [xb0, xb1 - 0.2]) {
      m.box('ashlar', [x, 11, zb0], [x + 0.2, 12.0, zb1], { skip: 'y' });
      m.sweep('trim', PR.slabCap(0.3, 0.08), polyFrames([[x + 0.1, 11.99, zb0], [x + 0.1, 11.99, zb1]]), { closed: true, caps: true });
    }
    for (const x of [cx - 0.45, cx + 0.45]) corbel(m, x, 10.5, 56.0, -1, 3, 0.8);
    // the passage on into the chamber over the gate: its wall stands in front of the drum's swell into the chamber, and
    // its moulded reveal runs back through to the hole left in the flank (lower.js)
    const xw = sx * 2.95, len = 5.2 - 2.95;
    const pier = wall({ L: 8, H: 6.45, t: len, intFace: false, ends: false, top: false, openings: [{ x: 4, w: 1.2, y0: 0, ys: 2, r: 0.85, orders: 1, step: 0.12, kind: 'door' }] });
    m.add(pier, sx < 0 ? along([xw, 11, 67.5], [xw, 0, 59.5]) : along([xw, 11, 59.5], [xw, 0, 67.5]));
    for (const z of [59.5, 67.5]) face(m, 'ashlar', [sx * 4.0, 11, z], [xw, 11, z], [xw, 17.45, z], [sx * 4.0, 17.45, z], [0, 0, z < 63 ? -1 : 1]);
  }
  // the chamber over the gate: floor and ceiling at the walks' level, the portcullis windlass by the outer front
  face(m, 'flag', [-4.0, 11, 68.8], [4.0, 11, 68.8], [4.0, 11, 56.2], [-4.0, 11, 56.2], [0, 1, 0]);
  face(m, 'oak', [-4.05, 17.45, 56.15], [4.05, 17.45, 56.15], [4.05, 17.45, 68.85], [-4.05, 17.45, 68.85], [0, -1, 0], { uv: [[0, 0], [8.1, 0], [8.1, 12.7], [0, 12.7]] });
  for (let i = 0; i < 9; i++) { const z = 57.0 + i * 1.4; m.box('oak', [-4.1, 17.1, z - 0.13], [4.1, 17.45, z + 0.13], { ch: 0.02, skip: 'Y', tint: 'rand' }); }
  windlass(m, 0, 11, 67.55);
  for (const sx of [-1, 1]) m.anchor('sconce', [sx * 2.97, 13.2, 60.6], { dir: [-sx, 0, 0] });
  m.anchor('sconce', [0, 13.4, 56.22], { dir: [0, 0, 1] });
}

/** Portcullis windlass: two oak trestles carrying a drum with a capstan wheel of spokes at each end, chains down through a slot. */
function windlass(m, x, y, z) {
  const beam = (a, b, w, h) => m.sweep('oak', [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], polyFrames([a, b], { up: Math.abs(b[1] - a[1]) > 0.9 * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) ? [0, 0, 1] : [0, 1, 0] }), { closed: true, caps: true, tint: 'rand' });
  const yd = y + 1.45;
  for (const s of [-1, 1]) {
    const xs = x + s * 1.7;
    beam([xs, y, z - 0.75], [xs, yd, z], 0.2, 0.2); beam([xs, y, z + 0.75], [xs, yd, z], 0.2, 0.2);
    beam([xs, y + 0.06, z - 0.9], [xs, y + 0.06, z + 0.9], 0.22, 0.12);
    for (let i = 0; i < 4; i++) { const a = i * PI / 4 + 0.2; beam([x + s * 1.92, yd - Math.cos(a) * 0.85, z - Math.sin(a) * 0.85], [x + s * 1.92, yd + Math.cos(a) * 0.85, z + Math.sin(a) * 0.85], 0.07, 0.07); }
  }
  const d = new Mesh().lathe('oak', [[0, -1.62], [0.27, -1.62], [0.29, -1.5], [0.29, 1.5], [0.27, 1.62], [0, 1.62]], { seg: 16, tint: 'rand' });
  for (const s of [-1, 0, 1]) d.lathe('iron', [[0.292, s * 1.3 - 0.04], [0.31, s * 1.3 - 0.03], [0.31, s * 1.3 + 0.03], [0.292, s * 1.3 + 0.04]], { seg: 16 });
  d.lathe('iron', [[0, -2.0], [0.045, -2.0], [0.045, 2.0], [0, 2.0]], { seg: 8 });
  m.add(d, basis([0, 1, 0], [-1, 0, 0], [0, 0, 1], [x, yd, z]));
  face(m, 'dark', [x - 1.0, y + 0.006, z + 0.75], [x + 1.0, y + 0.006, z + 0.75], [x + 1.0, y + 0.006, z + 0.95], [x - 1.0, y + 0.006, z + 0.95], [0, 1, 0], { noCollide: true });
}

// ─────────────────────────────────────────────────────────── the ends of the walks

function walkEnds(m) {
  // where the west and east walks end against the north towers, a wedge of walk and of parapet was missing between the end
  // of the curtain and the curve of the tower
  const fill = (x0, x1, zEnd, cx, cz, R, y, sx) => {
    const zc = (x) => cz + Math.sqrt(Math.max(0, R * R - (x - cx) ** 2)), pts = [[x0, zEnd]];
    let xm = x1; for (let i = 0; i <= 80; i++) { const x = x0 + (x1 - x0) * i / 80; if (zc(x) >= zEnd) { xm = x; break; } }
    for (let i = 0; i <= 8; i++) { const x = x0 + (xm - x0) * i / 8; pts.push([x, Math.min(zEnd - 0.02, zc(x) - 0.25)]); }
    pts.push([xm, zEnd]);
    floorPoly(m, 'flag', pts, y);
    const xp = x0 + sx * 0.32; m.box('ashlar', [Math.min(x0, xp), y, zc(x0) - 0.4], [Math.max(x0, xp), y + 0.85, zEnd + 0.01], { skip: 'y' });
    m.sweep('trim', PR.slabCap(0.44, 0.09), polyFrames([[(x0 + xp) / 2, y + 0.84, zc(x0) - 0.4], [(x0 + xp) / 2, y + 0.84, zEnd + 0.01]]), { closed: true, caps: true });
  };
  fill(-37.8, -40.06, 13, -41.5, 9, 4.7, 9, -1);
  fill(15.8, 18.06, 12.6, 19.5, 9, 4.4, 11, 1);
  // the south walks stop against the ends of the gatehouse's inner front: close the slot between parapet and front, and the
  // end of the curtain where it stands proud of the front
  for (const sx of [-1, 1]) {
    m.box('ashlar', [sx > 0 ? 5.2 : -5.5, 11, 53.8], [sx > 0 ? 5.5 : -5.2, 11.85, 54.55], { skip: 'y' });
    face(m, 'ashlar', [sx * 5.2, 0, 53.8], [sx * 5.2, 0, 54.52], [sx * 5.2, 11, 54.52], [sx * 5.2, 11, 53.8], [-sx, 0, 0]);
  }
}

/** The wall-walks for the ambient probes: polylines of [x, walk y, z] along the middle of each walk, and the rooms on them. */
export const WALK_PROBES = [
  [[-39.1, 9, 13.6], [-39.1, 9, 50.2]],                       // west walk
  [[-33.9, 11, 55.1], [-5.6, 11, 55.1]],                      // south walk, west half
  [[5.6, 11, 55.1], [13.0, 11, 55.1]],                        // south walk, east half
  [[17.1, 11, 51.0], [17.1, 11, 13.2]],                       // east walk
  [[-40, 9, 56], [-37, 9, 55]], [[18, 11, 56], [16.5, 11, 55.3]],   // the corner towers' rooms
  [[-8.8, 11, 63.5], [-8.8, 11, 57.8]], [[8.8, 11, 63.5], [8.8, 11, 57.8]], [[-2.5, 11, 57.5], [2.5, 11, 57.5], [0, 11, 66.5]],   // drums, gate chamber
  [[14.95, 0, 31.5], [14.95, 5.5, 40.41], [14.95, 5.5, 41.31], [14.95, 11, 50.22]],      // the east stair
  [[-6.8, 0, 52.95], [-16.04, 5.5, 52.95], [-17.24, 5.5, 52.95], [-26.48, 11, 52.95], [-27.8, 11, 52.95]],   // the south stair
  [[-39.4, 9, 11.3], [-40.0, 9, 9.5], [-39.3, 10.5, 8.6], [-40.6, 12, 7.0], [-41.5, 12, 3.0]],          // up through the NW tower to the parvis
  [[17.6, 11, 11.3], [19.5, 11, 9.6], [19.5, 12, 7.3], [19.5, 12, 3.6]],                              // up through the NE tower to the terrace
];

export function walls() {
  const m = new Mesh();
  stairEast(m); stairSouth(m); towerRooms(m); northTowers(m); gateCrossing(m); walkEnds(m); hiddenShrine(m);
  return m;
}
