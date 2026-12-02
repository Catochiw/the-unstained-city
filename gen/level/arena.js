// The Proving Ground (试炼场): where the daily challenge is fought. A sea stack off the west of the citadel, on the line of
// the setting sun from the throne, carries a drum of masonry and on it a round lists open to the sky. Its floor is laid as a
// labyrinth — eleven circuits of pale stone between lines of black marble, a ring of little arches round it, a rose at the
// heart where the day's foe waits — and three sides of it are walled by an arcade of nine tall pointed arches under
// crocketed gables: a champion stands on a shaft between each pair of arches, a fire burns in every arch but the one that
// faces the sun, banners hang in every other one. The fourth side is open to the citadel between two pylons, a colossus
// before each: whoever stands at the mouth of the labyrinth sees the foe at its heart and the Unstained City across the
// water behind it.
// Nobody walks there from the city; the game sets the pilgrim down at the labyrinth's mouth (public/js/game/data.js ARENA).
//
// Built in the arena frame: origin at the centre of the floor, +x toward the citadel (the throne hall's west front), y up
// from the floor. MA takes it to the world. Angles θ (degrees) run in the floor plane from +x toward +z.
import { Mesh, triangulate, F_NOCOL } from '../lib/mesh.js';
import { T, RY, X, xf, RNG, smooth, cross, sub, dot } from '../lib/math.js';
import { fbm2, fbm3, ridged3, perlin3, worley2 } from '../lib/noise.js';
import { polyFrames, archPts, archRise } from '../lib/paths.js';
import { wall } from '../kit/arch.js';
import { buttress, pinnacle, finial, crocket, corbelTable } from '../kit/castle.js';
import { balustrade, newel, canopy, blindArcade, along } from '../kit/build.js';
import { colonnette } from '../kit/vault.js';
import * as PR from '../kit/profiles.js';
import * as P from '../kit/props.js';
import { knight, shieldRelief } from '../kit/statue.js';
import { surfaceNets } from './terrain.js';
import { plinth } from './dress.js';
import { MU, PHI, SEA } from './site.js';

const D = Math.PI / 180;
/** The plan. u: centre in the upper ward's frame (x_u, z_u); y: the floor (world); aim: what the open side faces (U frame:
 *  the middle of the throne hall's west front); Ri: inner faces of the arcade (radius of the corners); t, H: its walls'
 *  thickness and height; Rd: the drum (corners); Rr: the edge of the rim on its corbels; stand: where the pilgrim is set
 *  down, on the axis, at the labyrinth's mouth; clear: the floor's free radius round the centre. */
export const PG = { u: [-150, -38], y: -4, aim: [-30, -45], Ri: 13.8, t: 1.2, H: 11.2, Rd: 17.5, Rr: 17.8, stand: 9.2, clear: 10.8 };
const AIM = Math.atan2(PG.aim[1] - PG.u[1], PG.aim[0] - PG.u[0]);
/** The arena frame's turn about Y in the world. */
export const ROT = PHI - AIM;
const C0 = xf(MU, [PG.u[0], 0, PG.u[1]]);
/** Arena frame → world. */
export const MA = X(T(C0[0], PG.y, C0[2]), RY(ROT));
export const A2W = (x, y, z) => xf(MA, [x, y, z]).map((v) => +v.toFixed(3));
const pol = (r, th, y = 0) => [r * Math.cos(th * D), y, r * Math.sin(th * D)];
const at = (p, a = 0) => X(T(p[0], p[1], p[2]), RY(a));
/** RY turn that faces local +z toward the centre from angle θ (and its opposite, outward). */
const inward = (th) => Math.atan2(-Math.cos(th * D), -Math.sin(th * D)), outward = (th) => Math.atan2(Math.cos(th * D), Math.sin(th * D));

/** A quad turned to face n, its uvs kept on the corners they were given for. */
function fq(m, mat, A, B, C, Dd, n, o = {}) {
  if (dot(cross(sub(B, A), sub(C, A)), n) >= 0) { m.quad(mat, A, B, C, Dd, o); return; }
  m.quad(mat, Dd, C, B, A, o.uv ? { ...o, uv: [o.uv[3], o.uv[2], o.uv[1], o.uv[0]] } : o);
}
/** A flat ring sector r0..r1 × θ0..θ1 at height y, facing up; uvs laid along the arc (u, metres at the middle radius) and
 *  across it (v = radius), so that a paving texture follows the curve. */
function sector(m, mat, r0, r1, t0, t1, y = 0, o = {}) {
  if (t1 - t0 < 1e-6 || r1 - r0 < 1e-6) return;
  const n = Math.max(1, Math.ceil((t1 - t0) / (o.step ?? 2.5))), rm = o.rm ?? (r0 + r1) / 2, u0 = o.u0 ?? 0, g = o.group ?? m.group();
  for (let i = 0; i < n; i++) {
    const a = t0 + (t1 - t0) * i / n, b = t0 + (t1 - t0) * (i + 1) / n;
    fq(m, mat, pol(r0, a, y), pol(r0, b, y), pol(r1, b, y), pol(r1, a, y), [0, 1, 0], { noCollide: true, grid: false, group: g, tint: o.tint, uv: [[u0 + rm * a * D, r0], [u0 + rm * b * D, r0], [u0 + rm * b * D, r1], [u0 + rm * a * D, r1]] });
  }
}
/** A flat polygon ([x, z] points) at height y facing up, planar uvs. */
function flat(m, mat, pts, holes = [], y = 0, o = {}) {
  const tr = triangulate(pts, holes), g = o.group ?? m.group();
  for (const f of tr.faces) {
    let a = tr.pts[f[0]], b = tr.pts[f[1]], c = tr.pts[f[2]];
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) [b, c] = [c, b];      // (x, z) seen from above: clockwise = facing up
    m.tri(mat, [a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], { noCollide: true, group: g, tint: o.tint, uv: [[a[0], a[1]], [b[0], b[1]], [c[0], c[1]]] });
  }
}

// ─────────────────────────────────────────────────────────── the labyrinth
// Eleven circuits (1 outermost) in four quarters (q: θ from 90q to 90q + 90). The path enters circuit 1 from the mouth at
// θ 180 (facing the pilgrim) and reaches the heart from circuit 11 on the same axis; it turns back on itself only on the
// four axes. Each step is an arc: circuit, quarter, way round (+: θ rising). Found once by a search (one path through every
// arc, its thirty turns spread over all four axes, every quarter entered three or four times, as at Chartres) and kept.
const LAB = { N: 11, R0: 8.75, RN: 2.05, ww: 0.085, seq: '1c+ 2c- 3c+ 4c- 5c+ 5d+ 6d- 6c- 7c+ 7d+ 8d- 8c- 9c+ 10c- 11c+ 11d+ 10d- 9d+ 9a+ 8a- 7a+ 6a- 5a+ 4a- 4d- 3d+ 2d- 1d+ 1a+ 1b+ 2b- 2a- 3a+ 3b+ 4b- 5b+ 6b- 7b+ 8b- 9b+ 10b- 10a- 11a+ 11b+' };
function labyrinth(m) {
  const { N, R0, RN, ww } = LAB, w = (R0 - RN) / N, h = ww / 2, R = (k) => R0 - k * w;
  const path = LAB.seq.split(' ').map((s) => ({ c: +s.slice(0, -2), q: 'abcd'.indexOf(s.slice(-2, -1)), dir: s.endsWith('+') ? 1 : -1 }));
  const axisAt = (a) => ((a.dir > 0 ? a.q + 1 : a.q) & 3);
  // what joins the arcs: crossings of an axis (no wall across that circuit there), and turns (a gap in the line between two circuits)
  const crosses = new Set(), turns = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], ax = axisAt(a);
    if (a.c === b.c) crosses.add(`${ax}:${a.c}`); else turns.push({ k: Math.min(a.c, b.c), q: a.q, ax });
  }
  const first = path[0], last = path[path.length - 1];
  const hwAt = (r) => h / r / D;                                    // half a line's width, as an angle at radius r
  const turnW = (r) => (w - ww) / r / D;                            // a path's width, as an angle at radius r
  const stone = 'step', line = 'marble_d', rng = RNG(5150);
  // the circuits: pale stone between the lines, cut short where a line runs across them on an axis
  for (let c = 1; c <= N; c++) {
    const r0 = R(c) + h, r1 = R(c - 1) - h, rm = (r0 + r1) / 2, hw = hwAt(rm);
    for (let q = 0; q < 4; q++) {
      const wallA = !crosses.has(`${q}:${c}`), wallB = !crosses.has(`${(q + 1) & 3}:${c}`);
      sector(m, stone, r0, r1, 90 * q + (wallA ? hw : 0), 90 * (q + 1) - (wallB ? hw : 0), 0, { tint: 110 + Math.floor(rng() * 40), u0: rng() * 4 });
    }
    for (let a = 0; a < 4; a++) if (!crosses.has(`${a}:${c}`)) sector(m, line, r0, r1, 90 * a - hw, 90 * a + hw, 0, { step: 1 });
  }
  // the lines between circuits (k = 0 outside circuit 1 … N round the heart), opened where the path turns through them
  for (let k = 0; k <= N; k++) {
    const r0 = R(k) - h, r1 = R(k) + h, rk = R(k), gaps = [];
    for (const t of turns) if (t.k === k) gaps.push({ q: t.q, ax: t.ax });
    if (k === 0) gaps.push({ q: first.q, ax: first.dir > 0 ? first.q : (first.q + 1) & 3 });             // the mouth
    if (k === N) gaps.push({ q: last.q, ax: axisAt(last) });                                              // into the heart
    for (let q = 0; q < 4; q++) {
      let a0 = 90 * q, a1 = 90 * (q + 1);
      const cuts = [];
      for (const g of gaps) if (g.q === q) {
        const hw = hwAt(rk), tw = turnW(rk);
        if (g.ax === q) cuts.push([a0 + hw, a0 + hw + tw]); else cuts.push([a1 - hw - tw, a1 - hw]);
      }
      cuts.sort((p, s) => p[0] - s[0]);
      for (const [c0, c1] of cuts) { sector(m, line, r0, r1, a0, c0, 0, { step: 1.5 }); sector(m, stone, r0, r1, c0, c1, 0, { step: 1 }); a0 = c1; }
      sector(m, line, r0, r1, a0, a1, 0, { step: 1.5 });
    }
  }
  // the heart: a six-lobed rose of white marble in a ring of black, a disc of bronze at its middle
  const Rh = RN - h;
  const rose = [];
  for (let i = 0; i < 72; i++) { const a = i / 72 * 360; rose.push([Rh * Math.cos(a * D), Rh * Math.sin(a * D)]); }
  flat(m, 'marble_w', rose, [], 0);
  const lobe = (cx, cz, r, n = 28) => { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * 360; pts.push([cx + r * Math.cos(a * D), cz + r * Math.sin(a * D)]); } return pts; };
  for (let k = 0; k < 6; k++) {
    const a = (k * 60 + 30) * D, cx = Math.cos(a) * 1.18, cz = Math.sin(a) * 1.18;
    const o = lobe(cx, cz, 0.6), i = lobe(cx, cz, 0.53);
    // a ring of black for each lobe, laid a centimetre proud (the heart is small: no stone needs cutting round it)
    for (let j = 0; j < o.length; j++) { const j1 = (j + 1) % o.length; fq(m, line, [o[j][0], 0.008, o[j][1]], [o[j1][0], 0.008, o[j1][1]], [i[j1][0], 0.008, i[j1][1]], [i[j][0], 0.008, i[j][1]], [0, 1, 0], { noCollide: true }); }
  }
  const ring = (r0, r1, mat, y) => sector(m, mat, r0, r1, 0, 360, y, { step: 6 });
  ring(0.5, 0.58, line, 0.009); ring(0, 0.5, 'bronze', 0.01);
  // round the labyrinth: a band of little arches (Chartres' lunations) in black and pale stone, then bronze, then black
  const Rl0 = R0 + h, Rl1 = Rl0 + 0.56, nl = 112, rl = 0.2;
  for (let i = 0; i < nl; i++) {
    const a0 = i / nl * 360, a1 = (i + 1) / nl * 360, am = (a0 + a1) / 2, P2 = (r, a) => [r * Math.cos(a * D), r * Math.sin(a * D)];
    const half = rl / Rl0 / D, arch = [];
    // a little pointed arch standing on the inner edge, opening outward
    const ap = archPts(2 * rl, rl * 1.35, 6).map((q) => [q[0], q[1] * 1.15]);
    const cA = Math.cos(am * D), sA = Math.sin(am * D), base = P2(Rl0, am);
    for (const q of ap) arch.push([base[0] + cA * q[1] - sA * q[0], base[1] + sA * q[1] + cA * q[0]]);
    const inner = []; for (let k = 0; k < 3; k++) inner.push(P2(Rl0, a0 + (am - half - a0) * k / 3));
    const inner2 = []; for (let k = 1; k <= 3; k++) inner2.push(P2(Rl0, am + half + (a1 - am - half) * k / 3));
    const outer = []; for (let k = 6; k >= 0; k--) outer.push(P2(Rl1, a0 + (a1 - a0) * k / 6));
    flat(m, line, [...inner, ...arch, ...inner2, ...outer.slice(0, -1)], [], 0);
    flat(m, stone, arch, [], 0, { tint: 140 });
  }
  ring(Rl1, Rl1 + 0.08, 'bronze', 0); ring(Rl1 + 0.08, Rl1 + 0.2, line, 0);
  return Rl1 + 0.2;
}

// ─────────────────────────────────────────────────────────── floor, drum and rim

function floorAndDrum(m) {
  const { Ri, Rd, Rr } = PG, rng = RNG(808);
  const r0 = labyrinth(m);
  // the field round it: courses of flags, each course a ring, the stones breaking joint from one course to the next
  const cw = 1.04, nc = Math.ceil((Rr - r0) / cw);
  for (let i = 0; i < nc; i++) {
    const a = r0 + (Rr - r0) * i / nc, b = r0 + (Rr - r0) * (i + 1) / nc;
    for (let q = 0; q < 8; q++) sector(m, 'flag', a, b, q * 45, (q + 1) * 45, 0, { u0: rng() * 4 + i * 1.7, tint: 108 + Math.floor(rng() * 44), rm: (a + b) / 2 });
  }
  // what is walked on: one flat disc (the inlays are only seen)
  const disc = []; for (let i = 0; i < 72; i++) { const a = i / 72 * 360; disc.push([Rr * Math.cos(a * D), 0, Rr * Math.sin(a * D)]); }
  for (let i = 0; i < 72; i++) m.tri('dark', [0, 0, 0], disc[(i + 1) % 72], disc[i], { colOnly: true });
  // the drum: twenty-four faces of ashlar from the floor down into the rock, its rim carried out on a corbel table
  const n = 24, V = (k, r = Rd) => pol(r, k * 360 / n);
  for (let k = 0; k < n; k++) {
    const A = V(k + 1), B = V(k), M = along(A, B), L = Math.hypot(B[0] - A[0], B[2] - A[2]);
    const dr = new Mesh().add(wall({ L, H: 10.5, t: 0.8, ext: 'ashlar', intFace: false, ends: false, top: false, strings: [8.6] }).flag(F_NOCOL), T(0, -10.5, 0));      // (below the floor: nothing walks there)
    dr.add(corbelTable(L, { p: Rr - Rd * Math.cos(Math.PI / n) - 0.02, s: 1.0 }), T(0, 0, 0));
    m.add(dr, M);
  }
  // round the rim: a pierced parapet where it is the arena's edge (between the pylons), a plain coped one behind the
  // arcade, where only the sea sees it
  const Rb = Rr - 0.16 / Math.cos(Math.PI / n), open = (k) => k * 15 < 45 || k * 15 >= 315;
  for (let k = 0; k < n; k++) {
    const A = pol(Rb, (k + 1) * 360 / n), B = pol(Rb, k * 360 / n), L = Math.hypot(B[0] - A[0], B[2] - A[2]), M = along(A, B);
    if (open(k)) { m.add(balustrade(L - 0.44, { h: 1.15 }), X(M, T(0.22, 0, 0))); m.add(newel({ s: 0.48, h: 1.42 }), T(...B)); if (k === 2) m.add(newel({ s: 0.48, h: 1.42 }), T(...A)); continue; }
    const pw = new Mesh(); pw.box('ashlar', [-0.02, 0, -0.14], [L + 0.02, 0.98, 0.14], { skip: 'y' });
    pw.sweep('trim', PR.coping(0.4, 0.16), polyFrames([[-0.04, 0.97, 0], [L + 0.04, 0.97, 0]]), { closed: true, caps: true });
    m.add(pw, M);
  }
}

// ─────────────────────────────────────────────────────────── the arcade

const ARCH = { w: 4.6, ys: 5.6, orders: 3, step: 0.17 };
/** One bay: the wall with its arch, the balustrade across the arch, the gable over it, the parapet on top. Local frame as
 *  wall(): along +x from 0 to L, the face toward the arena at z = 0 (+z inward), the wall behind it to z = −t. */
function bay(L, j) {
  const { t, H } = PG, { w, ys, orders, step } = ARCH, X0 = orders * step, m = new Mesh(), cx = L / 2;
  m.add(wall({ L, H, t, ext: 'ashlar', int: 'ashlar', trim: 'trim', ends: false, top: true,
    openings: [{ x: cx, w, y0: 0, ys, r: w, kind: 'door', orders, step, hood: true }] }));
  m.add(balustrade(w + 0.08, { h: 1.16 }), T(cx - (w + 0.08) / 2, 0, -0.95));
  // the gable: a crocketed wimperg standing proud of the face over the arch's head, from two corbels part-way up the arch
  // (where its rakes clear the moulding) to above the parapet; the arms of the citadel in its field
  const zf = 0.36, wg = w + 2 * X0 + 0.34, rg = w + X0 + 0.17, cxc = rg - wg / 2, ya = 13.75, d0 = 2.6;
  const xa = cxc - Math.sqrt(rg * rg - d0 * d0), hb = -xa + 0.32, yf = ys + d0;              // the arch's half-width where the gable starts, and its foot
  const head = archPts(wg, rg, 16).map((q) => [cx + q[0], ys + q[1]]).filter((q) => q[1] > yf + 1e-3);
  const out = [[cx - hb, yf], [cx + xa, yf], ...head, [cx - xa, yf], [cx + hb, yf], [cx, ya]];
  const g = new Mesh().extrude('trim', out, [], 0, zf, {});
  const rake = PR.dripMould(1.6).map(([px, py]) => [py + 0.02, px]).reverse();
  g.sweep('trim', rake, polyFrames([[cx + hb + 0.06, yf + 0.06, zf], [cx, ya + 0.05, zf], [cx - hb - 0.06, yf + 0.06, zf]], { up: [0, 0, 1], right: true }), { closed: true, caps: true });
  for (const sx of [-1, 1]) {
    // a corbel under each foot, a little gabled kneeler on it
    g.add(new Mesh().lathe('trim', [[0, -0.62], [0.06, -0.62], [0.12, -0.5], [0.2, -0.3], [0.27, -0.12], [0.3, -0.06], [0.3, 0], [0, 0]], { seg: 8, crease: 30 }), T(cx + sx * (hb - 0.2), yf, zf * 0.55));
    g.box('trim', [cx + sx * (hb - 0.2) - 0.3, yf, 0], [cx + sx * (hb - 0.2) + 0.3, yf + 0.34, zf + 0.06], { ch: 0.03 });
  }
  const cr = crocket(0.44, 'trim'), nC = 5;
  for (const sx of [-1, 1]) for (let i = 0; i < nC; i++) { const u = (i + 0.8) / (nC + 0.4); g.add(cr, X(T(cx + sx * hb * (1 - u), yf + 0.3 + (ya - yf - 0.3) * u, zf - 0.08), RY(sx > 0 ? 0 : Math.PI))); }
  g.add(finial(1.55, 'trim'), T(cx, ya - 0.08, zf - 0.17));
  const yTop = ys + archRise(wg, rg);
  g.add(shieldRelief({ mat: 'trim', h: 1.1, strap: false }), T(cx, yTop + 1.08, zf - 0.02));
  m.add(g.flag(F_NOCOL));
  // the parapet on the wall head
  m.add(balustrade(L - 0.62, { h: 1.16 }), T(0.31, H, -t / 2));
  // banners in every other arch: blue either side of the sun's, red beyond. (Without their 'banner' anchor: dress.js would
  // read it as asking for another banner there. The cloth sways by its uvs alone.)
  if (j % 2) { const b = P.banner({ mount: 'hang', w: 1.5, h: 4.0, drop: 0.45, seed: 60 + j, mat: j === 3 || j === 5 ? 'cloth_blue' : 'cloth_red' }); b.anchors = []; m.add(b, T(cx, ys + archRise(w, w) - 0.32, -t / 2)); }
  return m;
}

/** A statue's shaft: a shaft and an eight-sided corbel capital; the champion on it under a canopy. Local: origin at the
 *  corner of two bays on the face, +z toward the arena. */
function champion(seed, helm, pose) {
  const m = new Mesh(), z = 0.42, hs = 2.45;
  m.add(colonnette({ r: 0.17, h: hs, seg: 12, abacus: 'oct' }), T(0, 0, z));
  m.add(new Mesh().lathe('trim', [[0, 0], [0.19, 0], [0.24, 0.05], [0.27, 0.13], [0.36, 0.24], [0.5, 0.35], [0.62, 0.43], [0.66, 0.47], [0.66, 0.56], [0.7, 0.58], [0.7, 0.66], [0, 0.66]], { seg: 8, a0: Math.PI / 8, a1: Math.PI * 2 + Math.PI / 8, crease: 30 }), T(0, hs, z));
  const st = knight({ mat: 'statue', h: 2.3, lite: true, seed, helm, pose });
  m.add(st.flag(F_NOCOL), T(0, hs + 0.66, z));
  m.add(canopy(1.25, { proj: 0.82 }).flag(F_NOCOL), T(0, 5.64, -0.2));
  m.add(new Mesh().box('dark', [-0.7, 0, -0.1], [0.7, 5.5, z + 0.75], { colOnly: true }));
  return m;
}

/** A pylon at the end of the arcade: a square pier of ashlar banded with string courses, blind arcading on its faces, a
 *  pierced parapet and a cluster of pinnacles. Local: centred on its base, +x outward along the ray, z across it. */
function pylon(open) {
  const m = new Mesh(), a = 2.3, b = 1.3, Hp = 12.2, loop = (e, y) => polyFrames([[a + e, y, b + e], [-a - e, y, b + e], [-a - e, y, -b - e], [a + e, y, -b - e]], { closed: true });
  m.box('ashlar', [-a, 0, -b], [a, Hp, b], { skip: 'y' });
  m.box('ashlar', [-a - 0.18, 0, -b - 0.18], [a + 0.18, 0.65, b + 0.18], { skip: 'yY' });
  m.sweep('trim', PR.plinthCap(0.18, 0.3), loop(0, 0.65), { loop: true });
  for (const y of [5.6, 9.5]) m.sweep('trim', PR.stringCourse(1.25), loop(0, y), { loop: true });
  m.sweep('trim', PR.cornice(1.1), loop(0, Hp - 0.4), { loop: true });
  // blind arcading: on the face toward the arena and the face toward the open side, two storeys of it
  const faces = [[X(T(-a, 0, -b), RY(-Math.PI / 2)), 2 * b], [open > 0 ? X(T(-a, 0, b), RY(0)) : X(T(a, 0, -b), RY(Math.PI)), 2 * a]];
  for (const [M, L] of faces) {
    m.add(blindArcade(L - 0.3, { h: 4.6, bench: 1.1, n: Math.max(2, Math.round(L / 1.15)), proj: 0.18 }), X(M, T(0.15, 0, 0)));
    m.add(blindArcade(L - 0.5, { h: 3.0, bench: 0, n: Math.max(2, Math.round(L / 1.5)), proj: 0.15 }), X(M, T(0.25, 6.15, 0)));
  }
  // on top: a pierced parapet between corner posts, and a tall pinnacle in the middle
  for (let i = 0; i < 4; i++) { const c = [[a, b], [-a, b], [-a, -b], [a, -b]], p = c[i], q = c[(i + 1) % 4], L = Math.hypot(q[0] - p[0], q[1] - p[1]); m.add(balustrade(L - 0.9, { h: 1.1 }), X(along([p[0], Hp, p[1]], [q[0], 0, q[1]]), T(0.45, 0, 0.3))); m.add(newel({ s: 0.5, h: 1.3 }), T(p[0] - Math.sign(p[0]) * 0.3, Hp, p[1] - Math.sign(p[1]) * 0.3)); }
  m.box('lead', [-a + 0.6, Hp, -b + 0.6], [a - 0.6, Hp + 0.05, b - 0.6], { skip: 'y' });
  m.add(pinnacle({ s: 1.2, h: 6.6 }), T(0, Hp, 0));
  return m;
}

function arcade(m) {
  const { Ri, t, H } = PG, L = 2 * Ri * Math.sin(15 * D);
  const helms = ['great', 'bascinet', 'crown', 'great', 'bascinet', 'great', 'crown', 'bascinet'];
  for (let j = 0; j < 9; j++) {
    const ta = 45 + 30 * j, tb = ta + 30, A = pol(Ri, ta), B = pol(Ri, tb), Mb = along(A, B);
    m.add(bay(L, j), Mb);
    // a fire in each arch (but the sun's)
    if (j !== 4) m.add(P.brazier({ type: 'bowl', seed: 30 + j }), T(...pol(Ri * Math.cos(15 * D) - 0.95, ta + 15, 0.01)));
  }
  for (let k = 1; k <= 8; k++) {
    const th = 45 + 30 * k, V = pol(Ri, th);
    // the corner between two bays: closed behind (the walls' ends leave a wedge), a champion before it, a buttress outside
    const na = pol(1, th - 15), nb = pol(1, th + 15), w0 = [V[0], V[2]], w1 = [V[0] + na[0] * t, V[2] + na[2] * t], w2 = [V[0] + nb[0] * t, V[2] + nb[2] * t];
    const wedge = new Mesh(); wedge.extrude('ashlar', [w0, w1, w2].map((p) => [p[0], -p[1]]), [], 0, H, { back: false });
    m.add(wedge, new Float64Array([1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1]));
    m.add(champion(k * 7 + 3, helms[k - 1], k % 3 === 1 ? 'shield' : 'sword'), at(V, inward(th)));
    m.add(buttress({ w: 1.35, d: 2.05, h: 10.4, stages: 3, plinth: { h: 1.0, p: 0.15 }, pinnacle: { s: 0.78, h: 5.4, sink: 0.45 } }), at(pol(Ri + 1.08, th), outward(th)));
    m.add(newel({ s: 0.66, h: 1.45 }), T(...pol(Ri + (t / 2) / Math.cos(15 * D), th, H)));
  }
  // the inner face's cornice, one run mitred round all nine bays, and a plain one outside
  const ci = []; for (let th = 315; th >= 45; th -= 30) ci.push(pol(Ri, th, H - 0.36 * 0.95));
  m.sweep('trim', PR.cornice(0.95), polyFrames(ci), {});
  const co = []; for (let th = 45; th <= 315; th += 30) { const V = pol(Ri, th, H - 0.12); for (const s of th === 45 ? [1] : th === 315 ? [-1] : [-1, 1]) { const n = pol(t, th + s * 15); co.push([V[0] + n[0], V[1], V[2] + n[2]]); } }
  m.sweep('trim', PR.dripMould(1.4), polyFrames(co), {});
  // the pylons at the mouth, and the colossi before them, facing the floor
  for (const [th, open] of [[45, -1], [315, 1]]) {
    m.add(pylon(open), X(T(...pol(15.35, th)), RY(-th * D)));
    const pc = pol(11.85, th);
    m.add(plinth(2.0, 2.25, 2.0, 'trim'), at(pc, inward(th)));
    m.add(knight({ mat: 'statue', h: 5.6, seed: th === 45 ? 11 : 4, helm: th === 45 ? 'crown' : 'great', pose: 'sword', lite: true }).flag(F_NOCOL), at([pc[0], 2.25, pc[2]], inward(th)));
    m.add(P.brazier({ type: 'bowl', seed: th }), T(...pol(11.9, th === 45 ? 32.5 : 327.5, 0.01)));
    m.add(new Mesh().box('dark', [-0.48, 0, -0.48], [0.48, 1.3, 0.48], { colOnly: true }), T(...pol(11.9, th === 45 ? 32.5 : 327.5)));
  }
  for (let j = 0; j < 9; j++) if (j !== 4) m.add(new Mesh().box('dark', [-0.48, 0, -0.48], [0.48, 1.3, 0.48], { colOnly: true }), T(...pol(Ri * Math.cos(15 * D) - 0.95, 60 + 30 * j)));
}

// ─────────────────────────────────────────────────────────── the sea stack

function stackNoise(x, y, z, seed) {      // the crag's own faces (terrain.js cliffNoise), a little quieter
  const big = fbm3(x * 0.03, y * 0.024, z * 0.03, { oct: 4, seed }) * 6.0;
  const mid = (ridged3(x * 0.09, y * 0.05, z * 0.09, { oct: 3, seed: seed + 5 }) - 0.5) * 3.0;
  const warp = perlin3(x * 0.03, y * 0.02, z * 0.03, seed + 9) * 2.0;
  const st = ((y + warp) / 4.2) % 1, sf = st < 0 ? st + 1 : st, strata = (smooth(0, 0.16, sf) - smooth(0.78, 1, sf)) * 1.1 - 0.5;
  const wv = worley2(x * 0.085 + warp * 0.05, z * 0.085, seed + 3), joints = -Math.max(0, 0.16 - (wv.f2 - wv.f1)) * 7.0;
  return big + mid + strata + joints;
}
/** World [x, z, radius] of the rocks about the stack's foot. */
const SKERRIES = [[-31, 9, 6.5], [24, -27, 4.5], [-13, 33, 5.2], [33, 19, 3.4]].map(([x, z, r]) => { const p = xf(MA, [x, 0, z]); return [p[0], p[2], r]; });
function islet() {
  const cx = C0[0], cz = C0[2], top = PG.y - 6.2;
  // (the stack leans a little toward the open sea as it rises, and spreads below in three great buttresses of rock)
  const lean = [Math.cos(ROT + Math.PI) * 0.07, Math.sin(ROT) * 0.07];
  const f = (x, y, z) => {
    const depth = top - y, dx = x - cx + lean[0] * Math.max(0, depth), dz = z - cz + lean[1] * Math.max(0, depth), r = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
    const lobes = 1 + (0.13 * Math.sin(3 * a + 0.7) + 0.07 * Math.sin(5 * a + 2.3)) * smooth(4, 45, depth);
    const R = (18.9 + Math.max(0, depth) * 0.1 + Math.max(0, depth - 36) * 0.16 + Math.max(0, depth - 52) * 0.55) * lobes;
    let d = r - R - stackNoise(x, y, z, 91) * (0.35 + 0.65 * smooth(0.5, 7, depth));
    d = Math.max(d, y - (top + fbm2(x * 0.15, z * 0.15, { oct: 3, seed: 5 }) * 0.9));
    if (y < SEA + 5) for (const [sx, sz, sr] of SKERRIES) { const q = Math.hypot(x - sx, z - sz); if (q < sr + 6) d = Math.min(d, Math.max(q - sr - stackNoise(x, y, z, 97) * 0.35 + (y - SEA) * 0.12, y - SEA - sr * 0.45)); }
    return d;
  };
  return surfaceNets(f, [cx - 56, SEA - 6, cz - 56], [cx + 56, top + 2.5, cz + 56], 1.2, 'rock', (x, y) => smooth(top - 9, top - 0.5, y) * 0.6 + 0.1);
}

// ─────────────────────────────────────────────────────────── the whole, and what the game and the tools need of it

export function provingGround() {
  const m = new Mesh();
  floorAndDrum(m); arcade(m);
  const w = new Mesh().add(m, MA);
  w.add(islet().flag(F_NOCOL));      // (the rock is only seen: the balustrades keep everyone on the floor)
  return w;
}

const C = A2W(0, 0, 0), S = A2W(-PG.stand, 0, 0);
const YAW = +(Math.atan2(S[0] - C[0], S[2] - C[2]) / D).toFixed(1);
/** For public/js/game/data.js: the foe at the heart facing the mouth, the pilgrim at the mouth facing it. */
export const ARENA_DEF = { id: 'arena', at: [+C[0].toFixed(2), PG.y, +C[2].toFixed(2)], yaw: YAW, stand: [+S[0].toFixed(2), +(PG.y + 0.4).toFixed(2), +S[2].toFixed(2), YAW], clear: PG.clear };
/** Its name (world.js meta.areas). */
export const PG_AREA = { name: '试炼场', sub: 'THE PROVING GROUND', f: 'w', box: [+(C[0] - 19).toFixed(1), PG.y - 2, +(C[2] - 19).toFixed(1), +(C[0] + 19).toFixed(1), PG.y + 30, +(C[2] + 19).toFixed(1)] };
/** For tools/pack-plan.js (world.json meta.arena): the floor's middle and what to bring with it. */
export const PG_META = { at: ARENA_DEF.at, r: 32 };
/** Probe points over the floor (world): every 3 m within 12 m of the heart, at a man's chest and at a giant's. */
export const PG_PROBES = (() => {
  const out = [];
  for (let x = -12; x <= 12; x += 3) for (let z = -12; z <= 12; z += 3) { if (Math.hypot(x, z) > 12.2) continue; out.push(A2W(x, 1.5, z)); if ((x + z) % 6 === 0) out.push(A2W(x, 2.9, z)); }
  return out;
})();
