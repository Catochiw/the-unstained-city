// The upper ward, built in the U frame (x_u "east" = away from the sun, z_u "south"), floor at y = 0 (world 12).
import { Mesh, triangulate } from '../lib/mesh.js';
import { T, RY, RX, X, basis, xf } from '../lib/math.js';
import { wall, flatPoly } from '../kit/arch.js';
import { battlement, buttress, pinnacle, SIDE, finial, tower } from '../kit/castle.js';
import { stairs, balustrade, newel, blindArcade, along, span, gableRoof, spire, pyramidRoof } from '../kit/build.js';
import { vaultBay, colonnette, pier, archBand } from '../kit/vault.js';
import * as PR from '../kit/profiles.js';
import { polyFrames, archPts, archFrames, archRise, archY } from '../lib/paths.js';
import { MU, UP, UPPER_POLY, KEEP_FLOOR, SEA_TOWER_GAPS } from './site.js';

const PI = Math.PI;
/** Horizontal polygon [x,z] facing up at height y, with UVs in the local frame (so paving follows the buildings). */
export function paved(m, mat, pts, y, o = {}) {
  const tr = triangulate(pts.map((p) => [p[0], -p[1]]));
  for (const f of tr.faces) { const a = pts[f[0]], b = pts[f[1]], c = pts[f[2]]; m.tri(mat, [a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], { ...o, uv: [[a[0], a[1]], [b[0], b[1]], [c[0], c[1]]] }); }
  return m;
}
const rect = (x0, z0, x1, z1) => [[x0, z0], [x0, z1], [x1, z1], [x1, z0]];
/** wall() placed from A to B ([x,z]) at height y; outside on the right of travel. */
const W = (A, B, y, o) => new Mesh().add(wall({ L: span([A[0], 0, A[1]], [B[0], 0, B[1]]), ...o }), along([A[0], y, A[1]], [B[0], 0, B[1]]));
const inv = (M, p) => { // world → U frame (rotation + translation only)
  const dx = p[0] - M[12], dz = p[1] - M[14]; return [M[0] * dx + M[2] * dz, M[8] * dx + M[10] * dz];
};

// ───────────────────────────────────────────────────────────── terrace and perimeter

/**
 * The polygon with the part inside a circle (centre c, radius r) cut away, the circle crossing its boundary twice: the
 * arc of the circle that lies inside the polygon takes the place of the boundary inside the circle.
 */
function notch(poly, c, r, n = 20) {
  const d = (p) => Math.hypot(p[0] - c[0], p[1] - c[1]), pts = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    pts.push({ p: a, in: d(a) < r });
    const ex = b[0] - a[0], ez = b[1] - a[1], fx = a[0] - c[0], fz = a[1] - c[1], A = ex * ex + ez * ez, B = 2 * (fx * ex + fz * ez), C = fx * fx + fz * fz - r * r, D = B * B - 4 * A * C;
    if (D > 0) for (const t of [(-B - Math.sqrt(D)) / (2 * A), (-B + Math.sqrt(D)) / (2 * A)].sort((u, v) => u - v)) if (t > 1e-6 && t < 1 - 1e-6) pts.push({ p: [a[0] + ex * t, a[1] + ez * t], cut: true });
  }
  const N = pts.length, i0 = pts.findIndex((q, i) => q.cut && !pts[(i + N - 1) % N].in);
  if (i0 < 0) return poly;
  const out = [];
  for (let k = 0; k < N; k++) {
    const q = pts[(i0 + k) % N];
    if (k === 0) {        // where the boundary enters the circle: round the arc (the way that stays inside) to where it leaves
      let j = 1; while (!pts[(i0 + j) % N].cut) j++;
      const ex = pts[(i0 + j) % N].p, a0 = Math.atan2(q.p[1] - c[1], q.p[0] - c[0]), a1r = Math.atan2(ex[1] - c[1], ex[0] - c[0]);
      const arc = (dir) => { let a1 = a1r; while (dir > 0 ? a1 < a0 : a1 > a0) a1 += dir * 2 * Math.PI; const s = []; for (let u = 0; u <= n; u++) { const a = a0 + (a1 - a0) * u / n; s.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); } return s; };
      let s = arc(1); const mid = s[n >> 1]; if (!inPolyU(poly, mid[0], mid[1])) s = arc(-1);
      out.push(...s); k = j; continue;
    }
    if (!q.in && !q.cut) out.push(q.p);
  }
  return out;
}
function inPolyU(poly, x, z) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }

export function terrace() {
  const m = new Mesh();
  // (inside the two north towers of the lower ward, where the wall-walks now come up into the upper ward, the paving and
  // the end of the parapet stop at the towers' walls: their rooms are their own, see walls.js)
  const towers = [[-41.5, 9, 3.4], [19.5, 9, 3.1]].map(([x, z, r]) => [inv(MU, [x, z]), r]);
  let floor = UPPER_POLY.map((p) => inv(MU, p));
  for (const [c, r] of towers) floor = notch(floor, c, r);
  paved(m, 'flag', floor, 0.0);
  // revetment and crenellated parapet along the cliff edge; a pierced balustrade toward the sea on the parvis
  const P = UPPER_POLY.map((p) => inv(MU, p));
  const edge = (a, b, kind) => {
    const L = span([a[0], 0, a[1]], [b[0], 0, b[1]]), M = along([a[0], 0, a[1]], [b[0], 0, b[1]]), s = new Mesh();
    s.add(wall({ L, H: 5.2, t: 1.0, strings: [4.9], ends: true, top: false, intFace: false }), T(0, -5.2, 0));
    if (kind === 'bal') {
      // (where the sea tower stands across the balustrade near the parvis's far end there is none: see harbour.js)
      const n = Math.max(1, Math.round(L / 6.2)), seg = L / n, uz = (b[1] - a[1]) / L;
      const gaps = SEA_TOWER_GAPS.map(([z0, z1]) => { const t0 = (z0 - a[1]) / uz, t1 = (z1 - a[1]) / uz; return [Math.min(t0, t1), Math.max(t0, t1)]; }).filter(([g0, g1]) => g1 > 0 && g0 < L);
      const inGap = (t) => gaps.some(([g0, g1]) => t > g0 - 0.3 && t < g1 + 0.3);
      for (let i = 0; i < n; i++) {
        let s0 = i * seg + 0.3, s1 = (i + 1) * seg - 0.3;
        for (const [g0, g1] of gaps) if (s1 > g0 && s0 < g1) { if (s0 < g0) s1 = Math.min(s1, g0 - 0.3); else s0 = Math.max(s0, g1 + 0.3); }
        if (s1 - s0 > 0.4) s.add(balustrade(s1 - s0, { h: 1.15 }), T(s0, 0, -0.35));
      }
      for (let i = 0; i <= n; i++) if (!inGap(i * seg)) s.add(newel({ s: 0.6, h: 1.5 }), T(i * seg, 0, -0.35));
      for (const [g0, g1] of gaps) for (const t of [g0, g1]) s.add(newel({ s: 0.6, h: 1.5 }), T(t, 0, -0.35));
    } else s.add(battlement(L, { sill: 1.1, merlon: 0.9, t: 0.5 }), T(0, 0, 0));
    m.add(s, M);
  };
  // polygon order in UPPER_POLY: SW corner → SE → east side → north → west (parvis) → back. Outside must be on the right.
  for (let i = 1; i < P.length; i++) {
    const a = P[i]; let b = P[(i + 1) % P.length];
    // the last stretch of parapet used to run on into the north-west tower: stop it at the tower's face
    if (i === P.length - 1) { const [c] = towers[0], ux = b[0] - a[0], uz = b[1] - a[1]; for (let t = 0; t <= 1; t += 0.002) if (Math.hypot(a[0] + ux * t - c[0], a[1] + uz * t - c[1]) < 4.75) { b = [a[0] + ux * t, a[1] + uz * t]; break; } }
    edge(a, b, i === 6 || i === 7 ? 'bal' : 'wall');
  }
  return m;
}

// ───────────────────────────────────────────────────────────── cloister

export function cloister() {
  // Five bays a side, so every side has a middle bay: the four doors and the garth doorways all stand on the two axes.
  const m = new Mesh(), Ro = 13.6, Ri = 12.7, Ao = 9.0, Ag = 8.4, hs = 3.3, rise = 1.9, N = 5, bay = 2 * Ag / N;
  const door = (x, w = 2.4) => ({ x, w, y0: 0, ys: 2.9, r: w, orders: 3, step: 0.16, kind: 'door', hood: true });
  // outer walls: south (entrance from the forecourt), east (to the chapel), west (to the parvis). North is the hall's wall.
  const lw = (x) => ({ x, w: 1.7, y0: 1.9, ys: 3.5, r: 1.7, lights: 2, orders: 1, hood: true, splay: 0.2 });
  const butt = (w = 0.8) => buttress({ w, d: 0.9, h: 6.4, stages: 2, plinth: { h: 0.9, p: 0.14 } });
  const sw = W([-Ro, Ro], [Ro, Ro], 0, { H: 7.25, t: 0.9, plinth: { h: 0.9, p: 0.14 }, strings: [6.85], openings: [door(Ro, 2.4), lw(Ro - 2 * bay), lw(Ro + 2 * bay)], ends: true });
  for (const xu of [-12.6, -Ag, -1.5 * bay, 1.5 * bay, Ag, 12.6]) sw.add(butt(), X(along([-Ro, 0, Ro], [Ro, 0, Ro]), T(Ro + xu, 0, 0)));
  m.add(sw);
  const ew = W([Ro, Ro], [Ro, -Ri], 0, { H: 7.25, t: 0.9, strings: [6.85], openings: [door(Ro, 2.0)], ends: true });
  ew.add(butt(), X(along([Ro, 0, Ro], [Ro, 0, -Ri]), T(1.0, 0, 0)));
  m.add(ew);
  const ww = W([-Ro, -Ri], [-Ro, Ro], 0, { H: 7.25, t: 0.9, plinth: { h: 0.9, p: 0.14 }, strings: [6.85], openings: [door(Ri, 2.2), lw(Ri - 2 * bay), lw(Ri + 2 * bay)], ends: true });
  for (const zu of [-Ag, -1.5 * bay, 1.5 * bay, Ag, 12.6]) ww.add(butt(), X(along([-Ro, 0, -Ri], [-Ro, 0, Ro]), T(Ri + zu, 0, 0)));
  m.add(ww);
  // arcades toward the garth: traceried bays on a dwarf wall, the middle bay of each side an open doorway.
  // The arches stay inside the vault's wall arch (crown 5.2), and under the eaves cornice.
  const arc = () => { const o = []; for (let i = 0; i < N; i++) { const x = Ao - Ag + bay * (i + 0.5); o.push(i === (N - 1) / 2 ? { x, w: 2.6, y0: 0, ys: 2.75, r: 2.6, orders: 1, kind: 'door' } : { x, w: 2.6, y0: 0.8, ys: 2.75, r: 2.6, lights: 3, glass: null, orders: 1, traceryOpts: { bar: 0.1, depth: 0.2 } }); } return o; };
  const A = (a, b) => m.add(W(a, b, 0, { H: 5.6, t: Ao - Ag, openings: arc(), cornice: 0.62, ends: true, top: true }));
  A([Ao, Ag], [-Ao, Ag]); A([-Ao, -Ag], [Ao, -Ag]); A([Ag, -Ao], [Ag, Ao]); A([-Ag, Ao], [-Ag, -Ao]);
  // little buttresses between the bays, on the garth side
  for (let s = 0; s < 4; s++) for (let i = 1; i < N; i++) m.add(buttress({ w: 0.46, d: 0.58, h: 4.9, stages: 2, taper: 0.3 }), X(RY(s * PI / 2), T(-Ag + bay * i, 0, -Ag)));
  // vaults: five bays to a walk and a square bay in each corner, parted from the walks by broad arches that spring
  // from the corner pier of the arcade. Single wall shafts under the ribs, triple responds under the broad arches.
  const zc = (Ao + Ri) / 2, dw = Ri - Ao, xb = (Ag + Ao) / 2;
  const shaft = () => colonnette({ r: 0.1, h: hs + 0.08, seg: 10, abacus: 'oct', spread: 2.1 });
  // respond against a wall at z = 0, standing out toward +z: a shaft for the broad arch, and one each side (where asked)
  // for the diagonal ribs of the bays it parts; all under one abacus
  const respond = (left, right) => {
    const g = new Mesh(), h = hs + 0.02, x0 = left ? -0.52 : -0.38, x1 = right ? 0.52 : 0.38;
    g.box('trim', [x0, 0, 0], [x1, 0.24, 0.32], { ch: 0.025, skip: 'yz' });
    g.add(colonnette({ r: 0.1, h: h - 0.24, seg: 10, plinth: false }), T(0, 0.24, 0.17));
    if (left) g.add(colonnette({ r: 0.075, h: h - 0.24, seg: 8, plinth: false }), T(-0.32, 0.24, 0.1));
    if (right) g.add(colonnette({ r: 0.075, h: h - 0.24, seg: 8, plinth: false }), T(0.32, 0.24, 0.1));
    g.box('trim', [x0 - 0.01, h - 0.015, 0], [x1 + 0.01, h + 0.075, 0.345], { ch: 0.02, skip: 'z' });
    return g;
  };
  for (let s = 0; s < 4; s++) {
    const R = RY(s * PI / 2), rb = { ribW: 0.18, ribD: 0.22, seg: 7 };
    for (let i = 0; i < N; i++) m.add(vaultBay({ w: bay, d: dw, hs, rise, ...rb, ribs: { e: i < N - 1, n: true, s: true } }), X(R, T(-Ag + bay * (i + 0.5), 0, zc)));
    m.add(vaultBay({ w: dw, d: dw, hs, rise, ...rb, ribs: { e: true, s: true } }), X(R, T(zc, 0, zc)));
    for (let i = 1; i < N; i++) { m.add(shaft(), X(R, T(-Ag + bay * i, 0, Ri - 0.1))); m.add(shaft(), X(R, T(-Ag + bay * i, 0, Ao + 0.1))); }
    m.add(shaft(), X(R, T(Ri - 0.1, 0, Ri - 0.1)));
    // the salient corner of the arcade: one shaft on the angle, under the corner bay's diagonal, shared by both responds
    const ca = new Mesh().add(colonnette({ r: 0.085, h: hs + 0.02 - 0.24, seg: 8, plinth: false }), T(0.09, 0.24, 0.09));
    ca.box('trim', [-0.02, 0, -0.02], [0.32, 0.24, 0.32], { ch: 0.025, skip: 'y' }); ca.box('trim', [-0.03, hs + 0.005, -0.03], [0.345, hs + 0.095, 0.345], { ch: 0.02 });
    m.add(ca, X(R, T(Ao, 0, Ao)));
    for (const sx of [-1, 1]) {
      m.add(archBand({ d: dw, hs, rise, w: Ao - Ag + 0.1, depth: 0.27, seg: 8 }), X(R, T(sx * xb, 0, zc)));
      m.add(respond(sx > 0, sx < 0), X(R, T(sx * xb, 0, Ao)));
      m.add(respond(true, true), X(R, T(sx * xb, 0, Ri), RY(PI)));
    }
  }
  // floors: flagged walks; turf in the garth, with paths from the four doorways to a paved round about the fountain
  const ring = [[-Ri, -Ri], [-Ri, Ri], [Ri, Ri], [Ri, -Ri]];
  paved(m, 'flag', ring, 0.01, {});
  paved(m, 'grass', rect(-Ag, -Ag, Ag, Ag), 0.05, { tint: 150 });
  for (const r of [rect(-0.95, -Ag, 0.95, Ag), rect(-Ag, -0.95, Ag, 0.95)]) paved(m, 'flag', r, 0.07, { noCollide: true });
  for (let k = 0; k < 8; k++) {
    const a0 = PI / 8 + k * PI / 4, a1 = a0 + PI / 4, r0 = 2.2, r1 = 3.55, c = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
    paved(m, 'flag', [c(r0, a0), c(r0, a1), c(r1, a1), c(r1, a0)], 0.075, { noCollide: true });
  }
  m.sweep('trim', [[0, 0], [0.16, 0], [0.16, 0.1], [0.12, 0.14], [0, 0.14]], polyFrames(Array.from({ length: 8 }, (_, k) => [3.55 * Math.cos(PI / 8 - k * PI / 4), 0.02, 3.55 * Math.sin(PI / 8 - k * PI / 4)]), { closed: true }), { loop: true, noCollide: true });
  // lean-to roofs over the walks: lead sheet on boards, dressed over wood rolls, draining to the garth
  const yT = 7.2, zT = Ro - 0.35, yE = 5.68, zE = Ag - 0.36, sl = (yT - yE) / (zT - zE), yAt = (z) => yE + (z - zE) * sl;
  for (let s = 0; s < 4; s++) {
    const g = new Mesh();
    g.quad('lead', [-zT, yT, zT], [zT, yT, zT], [zE, yE, zE], [-zE, yE, zE], { uv: [[-zT, 5.4], [zT, 5.4], [zE, 0], [-zE, 0]] });
    g.quad('oak', [zE, yE - 0.17, zE], [-zE, yE - 0.17, zE], [-zE, yE, zE], [zE, yE, zE]);   // fascia
    g.quad('oak', [zE, yE - 0.17, zE], [zT, yT - 0.17, zT], [-zT, yT - 0.17, zT], [-zE, yE - 0.17, zE], { uv: [[0, zE], [5.4, zT], [5.4, -zT], [0, -zE]] });   // boarded soffit, facing down
    const nr = 31, roll = []; for (let i = 0; i <= 6; i++) { const q = PI * i / 6; roll.push([0.034 * Math.cos(q), 0.034 * Math.sin(q) * 1.15 - 0.004]); }
    for (let i = 0; i < nr; i++) {
      const x = (i - (nr - 1) / 2) * 0.68, z0 = Math.max(zE + 0.02, Math.abs(x) + 0.05);
      if (z0 > zT - 0.3) continue;
      g.sweep('lead', roll, polyFrames([[x, yAt(z0), z0], [x, yT, zT]], { up: [0, 1, sl] }), { caps: true, noCollide: true });
    }
    m.add(g, RY(s * PI / 2));
  }
  // fountain: stepped octagonal base, moulded basin, a bronze bowl on a shaft
  const f = new Mesh();
  f.lathe('trim', [[0, 0], [2.3, 0], [2.3, 0.17], [1.95, 0.17], [1.95, 0.34], [1.6, 0.34], [1.6, 0.4], [0, 0.4]], { seg: 8, crease: 20, a0: PI / 8, a1: PI * 2 + PI / 8 });
  f.lathe('trim', [[0, 0.4], [1.28, 0.4], [1.36, 0.5], [1.4, 0.62], [1.4, 0.96], [1.46, 1.0], [1.46, 1.08], [1.3, 1.08], [1.24, 1.0], [1.18, 0.72], [0, 0.66]], { seg: 32 });
  f.lathe('water', [[1.2, 0.98], [0, 0.98]], { seg: 24, noBake: true, noShadow: true });
  f.lathe('trim', [[0, 0.66], [0.2, 0.66], [0.2, 0.9], [0.13, 1.0], [0.13, 1.7], [0.2, 1.78], [0.22, 1.86], [0.1, 1.9], [0, 1.9]], { seg: 12 });
  f.lathe('bronze', [[0, 1.88], [0.12, 1.88], [0.42, 1.98], [0.6, 2.1], [0.64, 2.18], [0.56, 2.18], [0.5, 2.12], [0.1, 2.06], [0.07, 2.4], [0.11, 2.46], [0.05, 2.56], [0, 2.58]], { seg: 20 });
  m.add(f, T(0, 0.06, 0));
  // torches in the walks: a pair to each, flanking the door (north walk: flanking the niche in the hall's wall)
  for (const x of [-bay, bay]) {
    m.anchor('sconce', [x, 2.45, Ri - 0.02], { dir: [0, 0, -1] }); m.anchor('sconce', [x, 2.45, -Ri + 0.02], { dir: [0, 0, 1] });
    m.anchor('sconce', [Ri - 0.02, 2.45, x], { dir: [-1, 0, 0] }); m.anchor('sconce', [-Ri + 0.02, 2.45, x], { dir: [1, 0, 0] });
  }
  // low clipped hedges lining the four paths
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    m.anchor('hedge', [sx * 5.75, 0.05, sz * 1.55], { dir: [0, 0, 1], w: 3.7, d: 0.7 });
    m.anchor('hedge', [sx * 1.55, 0.05, sz * 5.75], { dir: [1, 0, 0], w: 3.7, d: 0.7 });
  }
  return m;
}

// ───────────────────────────────────────────────────────────── great hall

export const HALL = { x0: -24, x1: 12.3, z0: -28.2, z1: -14.2, t: 1.5, H: 13, pitch: 52, nT: 8 };

export function greatHall() {
  const m = new Mesh(), { x0, x1, z0, z1, t, H, pitch, nT } = HALL, zc = (z0 + z1) / 2, hw = (z1 - z0) / 2, L = x1 - x0 + 2 * t;
  const tp = Math.tan(pitch * PI / 180), gab = (hw + t) * tp, sp = (x1 - x0) / nT;   // one bay = one truss spacing
  const win = (x, y0, ys, w = 2.3) => ({ x, w, y0, ys, r: w, lights: 2, orders: 2, hood: true, splay: 0.25 });
  // south wall (toward the cloister): the door from the corner of the cloister into the screens passage, a statue niche
  // on the cloister's axis, and a clerestory above the cloister roof. Windows sit in the middle of each bay.
  const so = [{ x: 10.85 - x0 + t, w: 2.0, y0: 0, ys: 2.8, r: 2.0, orders: 2, kind: 'door' }, { x: -x0 + t, w: 1.25, y0: 0.9, ys: 2.6, r: 1.2, kind: 'niche', depth: 0.6, orders: 1, hood: true },
    { x: -10.85 - x0 + t, w: 1.25, y0: 0.9, ys: 2.6, r: 1.2, kind: 'niche', depth: 0.6, orders: 1, hood: true }];
  for (let i = 0; i < nT; i++) so.push(win(t + sp * (i + 0.5), 7.5, 10.1));
  m.add(W([x0 - t, z1 + t], [x1 + t, z1 + t], 0, { H, t, int: 'ashlar', strings: [6.9], intStrings: [6.9], openings: so, cornice: true, ends: true }));
  for (const x of [0, -10.85]) m.anchor('statue', [x, 0.9, z1 + t - 0.32], { kind: 'niche', dir: [0, 0, 1] });
  // north wall: tall windows between buttresses, the chimney breast in the fifth bay
  const CH = 4, no = []; for (let i = 0; i < nT; i++) if (i !== CH) no.push(win(L - (t + sp * (i + 0.5)), 4.6, 9.9, 2.4));
  const nw = W([x1 + t, z0 - t], [x0 - t, z0 - t], 0, { H, t, plinth: { h: 1.2, p: 0.2 }, strings: [4.1], intStrings: [4.1], openings: no, cornice: true, ends: true });
  m.add(nw);
  for (let i = 0; i <= nT; i++) m.add(buttress({ w: 1.2, d: 1.5, h: 12.2, stages: 3, plinth: { h: 1.2, p: 0.2 } }), X(T(x0 + sp * i, 0, z0 - t), RY(PI)));
  // chimney on the north side: a broad breast to the eaves, weathered back to a slimmer stack with a moulded cap and two pots
  const cx = x0 + sp * (CH + 0.5), zb = z0 - t, ySh = H - 2.4;
  m.box('ashlar', [cx - 1.5, 0, zb - 1.1], [cx + 1.5, ySh, zb + 0.2], { ch: 0.05, skip: 'Y' });
  m.loft('trim', [[[cx + 1.5, ySh, zb + 0.2], [cx - 1.5, ySh, zb + 0.2], [cx - 1.5, ySh, zb - 1.1], [cx + 1.5, ySh, zb - 1.1]], [[cx + 1.05, ySh + 1.1, zb + 0.2], [cx - 1.05, ySh + 1.1, zb + 0.2], [cx - 1.05, ySh + 1.1, zb - 0.8], [cx + 1.05, ySh + 1.1, zb - 0.8]]], { crease: 20 });
  m.box('ashlar', [cx - 1.05, ySh + 1.1, zb - 0.8], [cx + 1.05, H + 9.3, zb + 0.2], { ch: 0.04, skip: 'y' });
  m.sweep('trim', PR.stringCourse(1), polyFrames([[cx + 1.05, H + 4.2, zb + 0.2], [cx - 1.05, H + 4.2, zb + 0.2], [cx - 1.05, H + 4.2, zb - 0.8], [cx + 1.05, H + 4.2, zb - 0.8]], { closed: true }), { loop: true });
  m.sweep('trim', PR.cornice(0.9), polyFrames([[cx + 1.05, H + 8.95, zb + 0.2], [cx - 1.05, H + 8.95, zb + 0.2], [cx - 1.05, H + 8.95, zb - 0.8], [cx + 1.05, H + 8.95, zb - 0.8]], { closed: true }), { loop: true });
  for (const dx of [-0.5, 0.5]) m.add(new Mesh().lathe('trim', [[0, 0], [0.34, 0], [0.34, 1.0], [0.4, 1.07], [0.4, 1.2], [0.25, 1.2], [0.25, 0.3], [0, 0.3]], { seg: 8, crease: 20 }), T(cx + dx, H + 9.3, zb - 0.3));
  // west gable: the great window over the dais, and the lord's door to the parvis
  m.add(W([x0 - t, z0 - t], [x0 - t, z1 + t], 0, { H, t, gable: gab, plinth: { h: 1.2, p: 0.2 }, strings: [4.4], intStrings: [4.4],
    openings: [{ x: hw + t, w: 6.2, y0: 5.0, ys: 10.6, r: 5.8, lights: 4, orders: 3, step: 0.17, hood: true, traceryOpts: { bar: 0.15, depth: 0.28, maxCircles: 7 } }, { x: 2 * hw + t - 1.9, w: 1.9, y0: 0, ys: 2.6, r: 1.9, orders: 2, kind: 'door' }] }));
  // east gable: a wheel window high up
  m.add(W([x1 + t, z1 + t], [x1 + t, z0 - t], 0, { H, t, gable: gab, plinth: { h: 1.2, p: 0.2 }, strings: [6.9], openings: [{ x: hw + t, w: 4.4, y0: 7.9, round: true, orders: 2, glass: 'stained_rose', roseOpts: { n: 8 } }] }));
  for (const [x, a] of [[x0 - t, PI / 2], [x1 + t, -PI / 2]]) m.add(finial(1.3), T(x + (a > 0 ? 0.75 : -0.75), H + gab + 0.2, zc));
  // roof
  m.add(gableRoof({ L: L - 0.5, W: 2 * (hw + t), pitch, over: 0.28 }), T(x0 - t + 0.25, H, zc));
  // floor and dais
  paved(m, 'flag', rect(x0, z0, x1, z1), 0.02);
  m.box('step', [x0, 0, z0], [x0 + 5.2, 0.17, z1], { skip: 'yxzZ' }); m.box('step', [x0, 0.17, z0], [x0 + 4.8, 0.34, z1], { skip: 'yxzZ' });
  // the open timber roof: arch-braced collar trusses, purlins, rafters
  const tr = new Mesh(), beam = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], hy = (h) => hw - h / tp;
  const P2 = (z, y) => [0, y, z], ridgeY = H + hw * tp;
  for (const s of [-1, 1]) {
    tr.sweep('oak', beam(0.3, 0.42), polyFrames([P2(s * hw, H - 0.1), P2(0, ridgeY - 0.3)], { up: [1, 0, 0] }), { closed: true, caps: true });
    tr.sweep('oak', beam(0.3, 0.3), polyFrames([P2(s * (hw - 0.16), H - 3.7), P2(s * (hw - 0.16), H)], { up: [1, 0, 0] }), { closed: true, caps: true });
    const br = []; for (let i = 0; i <= 12; i++) { const a = i / 12; br.push(P2(s * (hw - 0.3) * Math.cos(a * PI / 2) ** 0.85, H - 3.3 + (8.3) * Math.sin(a * PI / 2) ** 0.92)); }
    tr.sweep('oak', beam(0.28, 0.38), polyFrames(br, { up: [1, 0, 0] }), { closed: true, caps: true });
    // moulded stone corbel under the wall post
    tr.add(new Mesh().lathe('trim', [[0, -0.75], [0.07, -0.75], [0.12, -0.6], [0.22, -0.36], [0.3, -0.16], [0.34, -0.1], [0.34, 0], [0, 0]], { seg: 10 }), T(0, H - 3.7, s * (hw - 0.1)));
  }
  tr.sweep('oak', beam(0.3, 0.36), polyFrames([P2(-hy(5.3) - 0.1, H + 5.3), P2(hy(5.3) + 0.1, H + 5.3)], { up: [1, 0, 0] }), { closed: true, caps: true });
  tr.sweep('oak', beam(0.26, 0.26), polyFrames([P2(0, H + 5.3), P2(0, ridgeY - 0.35)], { up: [1, 0, 0] }), { closed: true, caps: true });
  for (let i = 1; i < nT; i++) m.add(tr, T(x0 + i * sp, 0, zc));
  for (const s of [-1, 1]) {
    for (const h of [2.7, 5.3]) m.sweep('oak', beam(0.24, 0.28), polyFrames([[x0, H + h - 0.25, zc + s * hy(h)], [x1, H + h - 0.25, zc + s * hy(h)]]), { closed: true });
    for (let i = 0; i < 48; i++) { const x = x0 + (i + 0.5) * (x1 - x0) / 48; m.sweep('oak', beam(0.1, 0.14), polyFrames([[x, H - 0.05, zc + s * hw], [x, ridgeY - 0.12, zc]], { up: [1, 0, 0] }), { closed: true, noCollide: true, tint: 'rand' }); }
    m.sweep('oak', beam(0.3, 0.26), polyFrames([[x0, H + 0.02, zc + s * (hw - 0.14)], [x1, H + 0.02, zc + s * (hw - 0.14)]]), { closed: true });
  }
  m.sweep('oak', beam(0.2, 0.3), polyFrames([[x0, ridgeY - 0.3, zc], [x1, ridgeY - 0.3, zc]]), { closed: true });
  // hooded fireplace on the north wall
  const fp = new Mesh();
  for (const sx of [-1, 1]) { fp.box('trim', [sx * 1.9 - 0.3, 0, 0], [sx * 1.9 + 0.3, 2.3, 0.95], { ch: 0.04 }); fp.add(colonnette({ r: 0.13, h: 2.3, seg: 10, abacus: 'square' }), T(sx * 1.9, 0, 1.0)); }
  fp.sweep('trim', PR.cornice(1.25).map((q) => [q[0], q[1]]), polyFrames([[2.35, 2.3, 0], [2.35, 2.3, 1.2], [-2.35, 2.3, 1.2], [-2.35, 2.3, 0]]), { caps: true });
  fp.loft('trim', [[[2.3, 2.75, 0.02], [-2.3, 2.75, 0.02], [-2.3, 2.75, 1.25], [2.3, 2.75, 1.25]], [[1.2, 7.4, 0.02], [-1.2, 7.4, 0.02], [-1.2, 7.4, 0.42], [1.2, 7.4, 0.42]]], { capEnd: true, crease: 20 });
  fp.box('dark', [-1.6, 0.02, -0.5], [1.6, 2.3, 0.02], { skip: 'Z', noBake: false });
  fp.box('step', [-2.4, 0, 0], [2.4, 0.12, 1.9], { skip: 'yz' });
  fp.anchor('hearth', [0, 0.14, 0.25], { s: 0.9 }); fp.anchor('shield', [0, 4.6, 0.92], { dir: [0, 0, 1] });
  m.add(fp, T(cx, 0, z0));
  // where things go
  m.anchor('dais', [x0 + 2.4, 0.34, zc], { dir: [1, 0, 0], w: 9 });
  for (let i = 0; i < 2; i++) for (const s of [-1, 1]) m.anchor('longtable', [x0 + 11 + i * 9.5, 0.02, zc + s * 3.4], { len: 7.5, dir: [0, 0, 1] });
  for (const i of [2, 4, 6]) m.anchor('chandelier', [x0 + i * sp, H + 5.1, zc], { drop: 5.2, d: 3.0 });
  for (let i = 1; i < nT; i++) for (const s of [-1, 1]) if (i % 2) m.anchor('banner', [x0 + i * sp + 0.6, H - 4.4, zc + s * (hw - 0.25)], { dir: [0, 0, -s], h: 4.6, w: 1.3, mount: 'wall' });
  m.anchor('screen', [x1 - 4.2, 0.02, zc], { w: 2 * hw, dir: [-1, 0, 0] });
  for (const i of [1, 3, 5, 7]) { m.anchor('sconce', [x0 + i * sp, 3.1, z1 - 0.02], { dir: [0, 0, -1] }); if (i !== 5 && i !== 3) m.anchor('sconce', [x0 + i * sp, 3.1, z0 + 0.02], { dir: [0, 0, 1] }); }
  m.anchor('carpet', [x0 + 5.4, 0.03, zc], { dir: [1, 0, 0], len: x1 - x0 - 10.5, w: 2.2 });
  m.anchor('door', [10.85, 0, z1 + t * 0.5], { w: 2.0, hs: 2.8, r: 2.0, dir: [0, 0, 1], kind: 'oak' });
  m.anchor('door', [x0 - t * 0.5, 0, z1 - 1.9], { w: 1.9, hs: 2.6, r: 1.9, dir: [-1, 0, 0], kind: 'oak' });
  return m;
}

// ───────────────────────────────────────────────────────────── chapel

export function chapel() {
  const m = new Mesh(), x0 = 14.8, x1 = 33, hz = 5, t = 1.2, H = 12.6, hs = 8.2, rise = 4.6, nb = 4, bay = (x1 - x0) / nb;
  const win = (x) => ({ x, w: 2.4, y0: 3.2, ys: 8.0, r: 2.6, lights: 2, glass: 'stained', orders: 2, hood: true, splay: 0.2 });
  const sidewall = (a, b) => { const o = []; for (let i = 0; i < nb; i++) o.push(win(t * 0 + bay * (i + 0.5))); return W(a, b, 0, { H, t, plinth: { h: 1.1, p: 0.18 }, strings: [2.9], intStrings: [2.9], openings: o, cornice: true, ends: true, int: 'ashlar' }); };
  m.add(sidewall([x0, hz + t], [x1, hz + t]));
  m.add(sidewall([x1, -hz - t], [x0, -hz - t]));
  for (let i = 0; i <= nb; i++) for (const s of [-1, 1]) {
    m.add(buttress({ w: 1.1, d: 1.5, h: H - 0.4, stages: 3, plinth: { h: 1.1, p: 0.18 }, pinnacle: { s: 0.6, h: 4.2, sink: 0.5 } }), X(T(x0 + bay * i, 0, s * (hz + t)), RY(s > 0 ? 0 : PI)));
    if (i > 0 && i < nb) m.add(colonnette({ r: 0.12, h: hs, seg: 10, abacus: 'oct' }), T(x0 + bay * i, 0, s * (hz - 0.12)));
  }
  // west wall: door from the cloister and a rose above its roof
  const gab = (hz + t) * Math.tan(58 * PI / 180);
  m.add(W([x0 - t, -hz - t], [x0 - t, hz + t], 0, { H, t, gable: gab, openings: [{ x: hz + t, w: 2.0, y0: 0, ys: 2.9, r: 2.0, orders: 2, kind: 'door' }, { x: hz + t, w: 3.8, y0: 7.7, round: true, orders: 2, glass: 'stained_rose', roseOpts: { n: 8 } }], int: 'ashlar' }));
  m.add(finial(1.1), T(x0 - t + 0.6, H + gab + 0.2, 0));
  // apse: three sides, each with a tall window
  const A = [[x1, hz], [37.3, 2.5], [37.3, -2.5], [x1, -hz]], out = (p, q) => { const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); return [-dz / l, dx / l]; };
  for (let i = 0; i < 3; i++) {
    const p = A[i], q = A[i + 1], n = out(p, q), a = [p[0] + n[0] * t * 0, p[1]], L = span([p[0], 0, p[1]], [q[0], 0, q[1]]);
    const P0 = [p[0] + n[0] * t, p[1] + n[1] * t], Q0 = [q[0] + n[0] * t, q[1] + n[1] * t];
    m.add(W(P0, Q0, 0, { H, t, plinth: { h: 1.1, p: 0.18 }, strings: [2.9], intStrings: [2.9], cornice: true, ends: true, int: 'ashlar', openings: [{ x: L / 2, w: 2.0, y0: 3.2, ys: 8.0, r: 2.3, lights: 2, glass: 'stained', orders: 2, hood: true }] }));
  }
  for (const c of [A[1], A[2]]) { const dx = c[0] - (x1 + 1), dz = c[1], l = Math.hypot(dx, dz); m.add(buttress({ w: 1.0, d: 1.4, h: H - 0.4, stages: 3, plinth: { h: 1.1, p: 0.18 }, pinnacle: { s: 0.56, h: 4, sink: 0.5 } }), X(T(c[0] + dx / l * t, 0, c[1] + dz / l * t), RY(Math.atan2(dx, dz)))); }
  // vaults: four bays and a fan of webs over the apse
  for (let i = 0; i < nb; i++) m.add(vaultBay({ w: bay, d: 2 * hz, hs, rise, sharp: 0.9, ribs: { e: true, w: i === 0, n: true, s: true } }), T(x0 + bay * (i + 0.5), 0, 0));
  const K = [x1 + 0.8, hs + rise, 0];
  for (let i = 0; i < 3; i++) {
    const p = A[i], q = A[i + 1], L = span([p[0], 0, p[1]], [q[0], 0, q[1]]), r = L * 0.95, ah = archRise(L, r), sc = (rise - 0.35) / ah;
    const pts = archPts(L, r, 8).map((a) => { const u = (a[0] + L / 2) / L; return [p[0] + (q[0] - p[0]) * u, hs + a[1] * sc, p[1] + (q[1] - p[1]) * u]; });
    m.grid('plaster', pts.length - 1, 6, (u, v) => { const k = Math.min(pts.length - 1, Math.round(u * (pts.length - 1))), a = pts[k]; return [a[0] + (K[0] - a[0]) * v, a[1] + (K[1] - a[1]) * v + Math.sin(v * PI) * 0.25, a[2] + (K[2] - a[2]) * v]; }, { crease: 50, flip: true, uvf: (u, v) => [u * L, v * 5] });
  }
  // the web that closes the fan against the last bay's arch (both faces, so no sky shows from any side)
  { const sh = 0.9, R0 = archRise(2, 2 * sh), f = (u, v) => { const t = u * 2 - 1, y = hs + rise * archY(2, 2 * sh, t) / R0; return [x1 + (K[0] - x1) * v, y + (K[1] - y) * v, t * hz * (1 - v)]; };
    m.grid('plaster', 16, 4, f, { crease: 60, uvf: (u, v) => [u * 10, v * 2] }); m.grid('plaster', 16, 4, f, { crease: 60, flip: true, uvf: (u, v) => [u * 10, v * 2] }); }
  const rp = PR.rib(0.22, 0.28);
  for (const c of A) { const pts = []; for (let k = 0; k <= 10; k++) { const v = k / 10; pts.push([c[0] + (K[0] - c[0]) * v, hs + (K[1] - hs) * Math.sin(v * PI / 2) ** 0.9, c[1] + (K[2] - c[1]) * v]); } m.sweep('trim', rp, polyFrames(pts, { up: [0, -1, 0] }).map((f) => ({ ...f, b: [0, -1, 0] })), { closed: true }); m.add(colonnette({ r: 0.12, h: hs, seg: 10, abacus: 'oct' }), T(c[0] - (c[0] > x1 ? 0.12 : 0), 0, c[1] * 0.985)); }
  // roof with an apsidal end, and a slender flèche
  m.add(gableRoof({ L: x1 - x0 + t + 0.6, W: 2 * (hz + t), pitch: 58, over: 0.25 }), T(x0 - t + 0.3, H, 0));
  const rh = (hz + t) * Math.tan(58 * PI / 180), E = [[x1 + 0.6, hz + t + 0.25], [38.75, 3.1], [38.75, -3.1], [x1 + 0.6, -hz - t - 0.25]], top = [x1 + 0.9, H + rh, 0];
  for (let i = 0; i < 3; i++) {
    const a = [E[i][0], H - 0.2, E[i][1]], b = [E[i + 1][0], H - 0.2, E[i + 1][1]], dn = (q) => [q[0], q[1] - 0.16, q[2]];
    m.tri('slate', a, b, top, { uv: [[0, 0], [5, 0], [2.5, 9]] });
    m.tri('oak', dn(b), dn(a), dn(top));            // boarded underside, seen at the eaves
    m.quad('oak', dn(a), dn(b), b, a);              // eave edge
  }
  m.add(spire({ R: 0.85, h: 9.5 }), T((x0 + x1) / 2, H + rh - 0.6, 0));
  paved(m, 'marble_chk', [[x0, -hz], [x0, hz], [x1, hz], [37.3, 2.5], [37.3, -2.5], [x1, -hz]], 0.02);
  m.box('step', [x1 - 1.2, 0, -hz], [37.5, 0.17, hz], { skip: 'y' }); m.box('step', [x1 - 0.7, 0.17, -hz + 0.6], [37.5, 0.34, hz - 0.6], { skip: 'y' });
  m.anchor('altar', [x1 + 1.6, 0.34, 0], { dir: [-1, 0, 0] });
  for (const [i, s] of [[0, 1], [1, -1], [2, 1], [3, -1]]) m.anchor('tomb', [x0 + bay * (i + 0.5), 0.02, s * (hz - 1.25)], { dir: [0, 0, -s] });
  for (const s of [-1, 1]) m.anchor('candlestand', [x1 - 1.8, 0.02, s * 3.2], { n: 7 });
  m.anchor('lamp', [x1 - 2, 9, 0], { drop: 4 });
  for (const i of [1, 3]) for (const s of [-1, 1]) m.anchor('sconce', [x0 + bay * i, 2.5, s * (hz - 0.26)], { dir: [0, 0, -s] });
  m.anchor('door', [x0 - t * 0.5, 0, 0], { w: 2.0, hs: 2.9, r: 2.0, dir: [-1, 0, 0], kind: 'oak' });
  return m;
}
