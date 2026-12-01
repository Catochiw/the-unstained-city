// Under the citadel: the undercroft behind the open door under the great stair, and what lies below it.
//   D0 the descent — a barrel-vaulted stair from the door, north under the retaining wall, down to y = −8
//   D1 the guardroom (−8)        D2 the gaol: a vaulted corridor of barred cells running west (−8)
//   D3 the cistern: a pillared hall with a sunken pool round a dry island where its keeper waits (−8)
//   D4 the bone stair: from the gaol's west end, down under the gaol and north beside the crypt (to −16)
//   D5 the deep crypt: a tall star-vaulted hall of tombs, the first king's open tomb on a dais at the west end (−16)
//   D6 the vault: a small hidden room behind the crypt's west wall, at the end of a passage broken out of a cell (−8)
// All in world coordinates (+x east, +z south). Everything here is inside the rock of the crag; CARVE (below) is what
// terrain.js cuts out of the rock round it, so that no rock surface crosses any of these spaces.
import { Mesh, triangulate } from '../lib/mesh.js';
import { T, RY, RX, RZ, X, S, basis, RNG, sub, cross, dot, norm } from '../lib/math.js';
import { wall } from '../kit/arch.js';
import { stairs, balustrade, newel, along } from '../kit/build.js';
import { vaultBay, colonnette, pier, archBand } from '../kit/vault.js';
import * as PR from '../kit/profiles.js';
import * as P from '../kit/props.js';
import { effigy, knight, mourner } from '../kit/statue.js';
import { polyFrames, archY, archRise, archOutline, archFrames } from '../lib/paths.js';
import { DESCENT } from './site.js';
import { bones, skull, ossuary, rubble, shackles, cresset, grilleGate } from './dungeon-props.js';

const PI = Math.PI, RISE = 1 / 6, WALLM = 'rubble', TRIM = 'trim', WEB = 'rubble';

// ─────────────────────────────────────────────────────────── the plan (world coordinates)
export const DUNGEON = {
  D0: { x: DESCENT.x, w: 2.8, zDoor: DESCENT.z, zTop: 11.9, tr: 0.265, z1: 5.54, z2: 4.24, zFoot: -2.12, zEnd: -2.2 },
  D1: { x0: -19, x1: -8.4, z0: -12, z1: -3, y: -8 },
  D2: { x0: -41, x1: -19.8, z0: -9, z1: -6, y: -8, hall: -48.2, parts: [-40.8, -37.7, -34.6, -31.5, -28.4, -25.3, -22.2], zn: -12, zs: -3, wt: 0.5 },
  D3: { x0: -7.6, x1: 16, z0: -28, z1: -6, y: -8, gx: [-3.2, 1.6, 6.4, 11.2], gz: [-23.6, -19.2, -14.8, -10.4], isl: [-1.5, -22.5, 9.5, -11.5], walk: 2.4, pool: -8.5, hs: 4.5, rise: 2.5 },
  D4: { head: -47.0, well: 4.7, x1: -37.1, x2: -34.5, z0: -8.7, z1: -6.3, foot2: -13.92, end: -25.6, y1: -13, y: -16, door: -24 },
  D5: { x0: -58, x1: -38, z0: -34, z1: -14, y: -16, c: [-48, -24], spring: -8, K: 1.2 },
  D6: { x0: -62.4, x1: -58.6, z0: -26, z1: -21.4, y: -8 },
  SP: { z0: -13.4, z1: -12.4, x0: -59.6, x1: -37.9, y: -8 },
};

// ─────────────────────────────────────────────────────────── helpers
/** Quad a b c d wound to face along n. */
export function face(m, mat, a, b, c, d, n, o = {}) { if (dot(cross(sub(b, a), sub(c, a)), n) < 0) m.quad(mat, d, c, b, a, o); else m.quad(mat, a, b, c, d, o); }
/** Horizontal rectangle at y facing up (dn: down). */
export const rect = (m, mat, x0, z0, x1, z1, y, dn = false, o = {}) => face(m, mat, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, dn ? -1 : 1, 0], o);
/** Horizontal polygon [[x,z]…] with holes at y, facing up (dn: down). */
export function poly(m, mat, outer, holes, y, dn = false, o = {}) {
  const tr = triangulate(outer.map((p) => [p[0], -p[1]]), (holes || []).map((h) => h.map((p) => [p[0], -p[1]])));
  for (const f of tr.faces) { const a = tr.pts[f[0]], b = tr.pts[f[1]], c = tr.pts[f[2]], A = [a[0], y, -a[1]], B = [b[0], y, -b[1]], C = [c[0], y, -c[1]]; if (dn) m.tri(mat, A, C, B, o); else m.tri(mat, A, B, C, o); }
}
/** Grid surface f(u, v) wound so its normal at the middle points along `toward` (a direction or a function of the point). */
export function surf(m, mat, nu, nv, f, toward, o = {}) {
  const p = f(0.5, 0.5), du = sub(f(0.52, 0.5), f(0.48, 0.5)), dv = sub(f(0.5, 0.52), f(0.5, 0.48)), n = cross(du, dv);
  const t = typeof toward === 'function' ? toward(p) : toward;
  m.grid(mat, nu, nv, f, { ...o, flip: dot(n, t) < 0 });
}
/**
 * A wall from A to B ([x, z]) standing at y0, H high, t thick, its face on the RIGHT of A → B (the room side).
 * ops: openings with `at` (the world x or z of their centre) instead of x. o.both: face both sides.
 */
export function W(m, A, B, y0, H, t, ops = [], o = {}) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L;
  const openings = (ops || []).map((q) => { const s = Math.abs(ux) > 0.5 ? (q.at - A[0]) / ux : (q.at - A[1]) / uz; const r = { ...q, x: s }; delete r.at; return r; });
  m.add(wall({ L, H, t, ext: o.mat || WALLM, int: o.mat || WALLM, trim: TRIM, sill: o.sill || 'flag', intFace: !!o.both, ends: !!o.ends, top: !!o.top, openings }), along([A[0], y0, A[1]], [B[0], 0, B[1]]));
}
/** Walls of a box room facing in: x0..x1 (west, east), z0..z1 (north, south), from y0, H high; ops {n, e, s, w}; skip sides. */
export function roomWalls(m, x0, z0, x1, z1, y0, H, t, ops = {}, skip = '', both = '') {
  if (!skip.includes('n')) W(m, [x0, z0], [x1, z0], y0, H, t, ops.n, { both: both.includes('n') });
  if (!skip.includes('e')) W(m, [x1, z0], [x1, z1], y0, H, t, ops.e, { both: both.includes('e') });
  if (!skip.includes('s')) W(m, [x1, z1], [x0, z1], y0, H, t, ops.s, { both: both.includes('s') });
  if (!skip.includes('w')) W(m, [x0, z1], [x0, z0], y0, H, t, ops.w, { both: both.includes('w') });
}
export const door = (at, w, ys, r, o = {}) => ({ at, w, y0: 0, ys, r, kind: 'door', orders: 1, step: 0.14, ...o });
export const hole = (at, w, ys, r, y0 = 0) => ({ at, w, y0, ys, r, kind: 'pass' });
/** Piecewise-linear function through [[x, y]…]. */
export const pl = (pts) => { const p = pts[0][0] <= pts[pts.length - 1][0] ? pts : pts.slice().reverse(); return (x) => { if (x <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x <= p[i][0]) { const a = p[i - 1], b = p[i], t = (x - a[0]) / ((b[0] - a[0]) || 1); return a[1] + (b[1] - a[1]) * t; } return p[p.length - 1][1]; }; };
/** A flight of stairs (kit) from its foot o going up along d ([x, z] unit). */
export const flight = (m, o, d, w, n, tr, sides = false) => m.add(stairs({ w, n, tread: tr, rise: RISE, sides }), basis([d[0], 0, d[1]], [0, 1, 0], [-d[1], 0, d[0]], o));
export const sconce = (m, p, dir) => m.anchor('sconce', p, { dir });
export const candle = (m, p, n = 1) => { m.add(P.candle({ h: 0.12 + 0.1 * (n % 3) / 2, seed: n }), T(p[0], p[1], p[2])); };

/** Rib along a polyline that lies under a vault surface: n across the rib, b downward into the room. */
export function ribAlong(m, pts, prof, mat = TRIM) {
  const fr = pts.map((p, i) => {
    const q = pts[Math.min(pts.length - 1, i + 1)], pp = pts[Math.max(0, i - 1)], t = norm(sub(q, pp));
    let h = cross([0, 1, 0], t); const hl = Math.hypot(...h); h = hl > 1e-6 ? h.map((v) => v / hl) : [1, 0, 0];
    let b = cross(t, h); if (b[1] > 0) b = b.map((v) => -v);
    return { p, n: h, b: norm(b) };
  });
  m.sweep(mat, prof, fr, { closed: true, caps: true, crease: 50, noCollide: true });
}

/**
 * Barrel vault (pointed, w wide, arch radius r) over a passage whose axis runs from a to b ([x, z]); spring(s) gives the
 * springing height at distance s along the axis (level or raking). Plumb transverse ribs at distances ribs[] with corbels.
 */
export function barrel(m, a, b, w, r, spring, ribs = [], o = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], side = [-d[1], d[0]];
  const P3 = (x, s) => [a[0] + d[0] * s + side[0] * x, spring(s) + archY(w, r, x), a[1] + d[1] * s + side[1] * x];
  surf(m, o.web || WEB, 12, Math.max(2, Math.ceil(L / 0.6)), (u, v) => P3((u - 0.5) * w, v * L), [0, -1, 0], { crease: 50, uvf: (u, v) => [(u - 0.5) * w * 1.5, v * L] });
  const rp = PR.rib(o.ribW ?? 0.24, o.ribD ?? 0.22);
  for (const s of ribs) {
    const pts = []; for (let i = 0; i <= 16; i++) pts.push(P3((i / 16 - 0.5) * w, s));
    ribAlong(m, pts, rp);
    if (o.corbels !== false) for (const k of [-1, 1]) {
      const c = P3(k * w / 2, s), cx = c[0], cz = c[2];
      m.add(new Mesh().box(TRIM, [-0.17, -0.34, 0], [0.17, 0.02, 0.2], { ch: 0.03 }), basis([d[0], 0, d[1]], [0, 1, 0], [-side[0] * k, 0, -side[1] * k], [cx, spring(s), cz]));
    }
  }
}
/** Side walls of such a passage, faces in, from bottom(s) up to top(s), between distances s0 and s1 along a → b. */
export function passWalls(m, a, b, w, s0, s1, bottom, top, mat = WALLM) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], side = [-d[1], d[0]], n = Math.max(1, Math.ceil((s1 - s0) / 0.85));
  for (const k of [-1, 1]) for (let i = 0; i < n; i++) {
    const sa = s0 + (s1 - s0) * i / n, sb = s0 + (s1 - s0) * (i + 1) / n, P2 = (s) => [a[0] + d[0] * s + side[0] * k * w / 2, a[1] + d[1] * s + side[1] * k * w / 2];
    const A = P2(sa), Bq = P2(sb);
    face(m, mat, [A[0], bottom(sa), A[1]], [Bq[0], bottom(sb), Bq[1]], [Bq[0], top(sb), Bq[1]], [A[0], top(sa), A[1]], [-side[0] * k, 0, -side[1] * k]);
  }
}

/**
 * Star vault: from springing points C[] ([x, z], at height hs) ribs rise to a central boss K ([x, y, z]); between
 * neighbours a pointed wall arch; webs from each arch to K, domed. Webs face down.
 */
export function radialVault(m, C, hs, K, o = {}) {
  const sharp = o.sharp ?? 0.85, R0 = archRise(2, 2 * sharp), F = (t) => archY(2, 2 * sharp, Math.max(-1, Math.min(1, t))) / R0;
  const h = (v) => Math.sin(Math.min(1, v) * PI / 2) ** (o.dome ?? 0.75), n = C.length;
  const rise = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return Math.min(o.maxRise ?? 1e9, archRise(L, L * sharp)); };
  const A = (i, u) => { const a = C[i], b = C[(i + 1) % n], r = rise(a, b); return [a[0] + (b[0] - a[0]) * u, hs + r * F(u * 2 - 1), a[1] + (b[1] - a[1]) * u]; };
  for (let i = 0; i < n; i++) surf(m, o.web || WEB, 12, 10, (u, v) => { const p = A(i, u), hv = h(v); return [p[0] + (K[0] - p[0]) * v, p[1] + (K[1] - p[1]) * hv, p[2] + (K[2] - p[2]) * v]; }, [0, -1, 0], { crease: 55, uvf: (u, v) => [u * 5, v * 7] });
  const rp = PR.rib(o.ribW ?? 0.3, o.ribD ?? 0.3), bigP = PR.rib((o.ribW ?? 0.3) * 1.25, (o.ribD ?? 0.3) * 1.15);
  for (let i = 0; i < n; i++) {
    const pts = []; for (let k = 0; k <= 18; k++) { const v = k / 18 * 0.985; pts.push([C[i][0] + (K[0] - C[i][0]) * v, hs + (K[1] - hs) * h(v), C[i][1] + (K[2] - C[i][1]) * v]); }
    ribAlong(m, pts, rp);
    if (o.arches !== false) { const a = []; for (let k = 0; k <= 16; k++) a.push(A(i, k / 16)); ribAlong(m, a, bigP); }
  }
  const r = (o.ribW ?? 0.3) * (o.boss ?? 2.0);
  m.add(new Mesh().lathe(TRIM, [[0, 0], [r * 0.9, 0], [r * 1.25, r * 0.25], [r * 1.25, r * 0.55], [r * 0.9, r * 0.7], [r * 0.95, r * 0.85], [r * 0.5, r * 1.05], [r * 0.5, r * 1.2], [r * 0.2, r * 1.35], [0, r * 1.4]], { seg: 16, noCollide: true }), X(T(K[0], K[1] + 0.06, K[2]), RX(PI)));
}

// ─────────────────────────────────────────────────────────── D0 the descent

function descent(m) {
  const D = DUNGEON.D0, x = D.x, w = D.w, hw = w / 2, n = 24;
  // the floor: a threshold behind the door, two flights of 24 with a landing between, the foot running on to the guardroom
  rect(m, 'flag', x - hw, D.zTop, x + hw, D.zDoor, 0);
  flight(m, [x, -4, D.z1], [0, 1], w, n, D.tr);
  rect(m, 'flag', x - hw, D.z2, x + hw, D.z1, -4);
  flight(m, [x, -8, D.zFoot], [0, 1], w, n, D.tr);
  rect(m, 'flag', x - hw, D.zEnd, x + hw, D.zFoot, -8);
  // the vault springs 2.3 above the floor at the landings and keeps that height above the nosings down the flights
  const a = [x, D.zDoor], b = [x, D.zEnd - 0.02], s = (z) => D.zDoor - z;
  const spring = pl([[s(D.zDoor), 2.3], [s(D.zTop), 2.3], [s(D.z1), -1.7], [s(D.z2), -1.7], [s(D.zFoot), -5.7], [s(D.zEnd), -5.7]]);
  const floor = pl([[s(D.zDoor), 0], [s(D.zTop), 0], [s(D.z1), -4], [s(D.z2), -4], [s(D.zFoot), -8], [s(D.zEnd), -8]]);
  barrel(m, a, b, w, 1.6, spring, [0.3, 2.8, 5.3, s(D.z1), s(D.z2), 10.6, 12.8, s(D.zEnd) - 0.1]);
  passWalls(m, a, b, w, 0, s(D.zEnd), (q) => floor(q) - 0.8, (q) => spring(q) + 0.4);
  // the doorway through the back of the recess: a chamfered reveal, and the wall closing the passage round it
  const dw = 2.2, dhs = 2.0, dr = 1.8, depth = D.zDoor - D.zTop;
  m.add(new Mesh().sweep(TRIM, PR.chamferSurround(0.07, depth, 0.0, 0), archFrames(dw, dr, { ys: dhs, jamb: dhs, seg: 9 })), X(T(x, 0, D.zDoor), RY(0)));
  { const outer = archOutline(w, 0, 2.3, 1.6, 10), inner = archOutline(dw, 0, dhs, dr, 9);
    const ring = [outer[0], [-dw / 2, 0], ...inner.slice(2).reverse(), [dw / 2, 0], ...outer.slice(1)];
    const tr = triangulate(ring), z = D.zTop;
    for (const f of tr.faces) { const A = tr.pts[f[0]], Bq = tr.pts[f[1]], C = tr.pts[f[2]]; m.tri(WALLM, [x + C[0], C[1], z], [x + Bq[0], Bq[1], z], [x + A[0], A[1], z]); } }
  // torches: inside the door, on the landing, at the foot
  sconce(m, [x - hw + 0.02, 1.75, 10.9], [1, 0, 0]);
  sconce(m, [x + hw - 0.02, -2.0, (D.z1 + D.z2) / 2], [-1, 0, 0]);
  sconce(m, [x - hw + 0.02, -5.85, -1.1], [1, 0, 0]);
}

// ─────────────────────────────────────────────────────────── D1 the guardroom

function guardroom(m) {
  const D = DUNGEON.D1, y = D.y, H = 7.2, hs = 3.1, rise = 3.2, cx = (D.x0 + D.x1) / 2, cz = (D.z0 + D.z1) / 2;
  rect(m, 'flag', D.x0, D.z0, D.x1, D.z1, y);
  // walls: the descent comes in through the south wall; the gaol's corridor opens in the west; a door east to the cistern
  // (that wall is shared with the cistern and is built there); a hearth on the north wall
  W(m, [D.x1, D.z1], [D.x0, D.z1], y, H, 0.8, [door(DUNGEON.D0.x, DUNGEON.D0.w, 2.3, 1.6, { orders: 1, step: 0.16 })]);
  W(m, [D.x0, D.z1], [D.x0, D.z0], y, H, 0.8, [door(-7.5, 3.0, 2.6, 1.7, { orders: 2, step: 0.13 })]);
  W(m, [D.x0, D.z0], [D.x1, D.z0], y, H, 0.8, []);
  m.add(vaultBay({ w: D.x1 - D.x0, d: D.z1 - D.z0, hs, rise, sharp: 0.78, web: WEB, rib: TRIM, ribW: 0.3, ribD: 0.32, ribs: { n: true, s: true, e: true, w: true }, seg: 12 }), T(cx, y, cz));
  for (const [px, pz] of [[D.x0, D.z0], [D.x1, D.z0], [D.x0, D.z1], [D.x1, D.z1]]) m.add(colonnette({ r: 0.17, h: hs + 0.05, seg: 10, abacus: 'oct', spread: 2.0 }), T(px + Math.sign(cx - px) * 0.16, y, pz + Math.sign(cz - pz) * 0.16));
  // the hearth: a hooded fireplace on the north wall, west of the middle (the middle of the room is kept clear)
  const fx = -11.0, fz = D.z0, fp = new Mesh();
  for (const sx of [-1, 1]) fp.box(TRIM, [sx * 1.25 - 0.25, 0, 0], [sx * 1.25 + 0.25, 1.7, 0.75], { ch: 0.04 });
  fp.sweep(TRIM, PR.cornice(0.95), polyFrames([[1.7, 1.7, 0], [1.7, 1.7, 0.95], [-1.7, 1.7, 0.95], [-1.7, 1.7, 0]]), { caps: true });
  fp.loft(TRIM, [[[1.65, 2.04, 0.02], [-1.65, 2.04, 0.02], [-1.65, 2.04, 0.95], [1.65, 2.04, 0.95]], [[0.85, 4.6, 0.02], [-0.85, 4.6, 0.02], [-0.85, 4.6, 0.32], [0.85, 4.6, 0.32]]], { capEnd: true, crease: 20 });
  fp.box('dark', [-1.0, 0.02, -0.4], [1.0, 1.7, 0.02], { skip: 'Z' });
  fp.box('step', [-1.7, 0, 0], [1.7, 0.1, 1.3], { skip: 'y' });
  fp.anchor('hearth', [0, 0.12, 0.2], { s: 0.75 });
  m.add(fp, T(fx, y, fz));
  // furniture along the walls: a trestle table and benches, the gaolers' arms, barrels and a chest, a rack of irons
  const d = new Mesh(); d.add(P.longTable({ len: 3.4, w: 0.9, h: 0.78 })); for (const s of [-1, 1]) d.add(P.bench({ len: 3.0 }), T(0, 0, s * 0.78));
  d.add(P.candlestick({ h: 0.36 }), T(-0.7, 0.78, 0.1)); d.add(P.bucket({}), T(1.3, 0.78, -0.1)); d.add(P.book({}), T(0.4, 0.78, 0.05));
  m.add(d, X(T(-17.3, y, -10.95), RY(0.03)));
  m.add(P.weaponRack({ n: 5, seed: 4 }), X(T(-18.6, y, -4.2), RY(PI / 2)));
  for (const [px, pz, k] of [[-14.6, -11.45, 0], [-13.85, -11.5, 0], [-14.3, -10.7, 2], [-9.15, -5.4, 2], [-10.1, -3.6, 1], [-13.2, -11.4, 1]]) {
    const q = k === 0 ? P.barrel({ hoops: 'iron' }) : k === 1 ? P.barrel({ lie: true }) : P.crate({ w: 0.7, d: 0.5, h: 0.5 });
    m.add(q, X(T(px, y, pz), RY(px * 7.1 % 3)));
  }
  m.add(P.chest(), X(T(D.x1 - 0.4, y, -4.3), RY(-PI / 2)));
  m.add(shackles({ n: 3 }), T(-16.8, y + 2.4, D.z1 - 0.02));
  m.add(P.brazier({ type: 'basket' }), T(-16.6, y, -3.85));
  for (const [px, pz, dir] of [[D.x0 + 0.02, -10.6, [1, 0, 0]], [D.x1 - 0.02, -4.4, [-1, 0, 0]]]) sconce(m, [px, y + 2.4, pz], dir);
}

// ─────────────────────────────────────────────────────────── D2 the gaol

function gaol(m) {
  const D = DUNGEON.D2, y = D.y, H = 3.7, wt = D.wt, xs = D.parts, hall = D.hall;
  const zcN = D.z0 - wt, zcS = D.z1 + wt;                             // the cells' faces of the corridor walls
  // floors: corridor and stair hall in one (with the stairwell of the bone stair cut out), and the cells
  const sw = DUNGEON.D4, we = sw.head + sw.well, well = [[sw.head, sw.z0], [we, sw.z0], [we, sw.z1], [sw.head, sw.z1]];
  poly(m, 'flag', [[hall, D.zn], [-41.0, D.zn], [-41.0, D.z0], [D.x1, D.z0], [D.x1, D.z1], [-41.0, D.z1], [-41.0, D.zs], [hall, D.zs]], [well], y);
  for (let i = 0; i < xs.length - 1; i++) { rect(m, 'flag', xs[i] + 0.2, D.zn, xs[i + 1] - 0.2, zcN, y); rect(m, 'flag', xs[i] + 0.2, zcS, xs[i + 1] - 0.2, D.zs, y); }
  // the corridor: its two walls carry the cell fronts (square-headed openings filled with iron); a barrel vault over it
  const cellsAt = []; for (let i = 0; i < xs.length - 1; i++) cellsAt.push((xs[i] + xs[i + 1]) / 2);
  const fronts = cellsAt.map((c) => ({ at: c, w: 2.2, y0: 0, ys: 2.25, r: 0, kind: 'door', orders: 1, step: 0.1 }));
  W(m, [-41, D.z0], [D.x1, D.z0], y, H, wt, fronts, { both: true, ends: true });
  W(m, [D.x1, D.z1], [-41, D.z1], y, H, wt, fronts, { both: true, ends: true });
  barrel(m, [-41.0, -7.5], [D.x1, -7.5], 3.0, 1.7, () => y + 2.6, [...xs.map((p) => p + 41), D.x1 + 41 - 0.15], { ribW: 0.26, ribD: 0.22 });
  // cells: partitions between them, back walls, a low barrel vault in each running front to back
  for (let i = 0; i < xs.length; i++) {
    const xp = xs[i];
    W(m, [xp - 0.2, D.zn], [xp - 0.2, zcN], y, H, 0.4, [], { both: true, ends: true });
    W(m, [xp - 0.2, zcS], [xp - 0.2, D.zs], y, H, 0.4, [], { both: true, ends: true });
  }
  const brokenX = (xs[0] + xs[1]) / 2;                                 // the westernmost cell on the north side
  W(m, [xs[1] - 0.2, D.zn], [xs[xs.length - 1] + 0.2, D.zn], y, H, 0.4, []);
  W(m, [xs[xs.length - 1] + 0.2, D.zs], [xs[0] - 0.2, D.zs], y, H, 0.4, []);
  brokenWall(m, xs[0] + 0.2, xs[1] - 0.2, D.zn, y, H, brokenX);
  for (let i = 0; i < xs.length - 1; i++) {
    const c = cellsAt[i], cw = xs[i + 1] - xs[i] - 0.4;
    for (const [za, zb] of [[zcN, D.zn], [zcS, D.zs]]) barrel(m, [c, za], [c, zb], cw, 1.45, () => y + 2.0, [], { corbels: false });
  }
  // the bars: each front a grille with a gate in it; one gate stands open (the cell whose back wall is broken)
  cellsAt.forEach((c, i) => {
    for (const [z, sgn] of [[D.z0 - wt / 2, -1], [D.z1 + wt / 2, 1]]) {
      const open = i === 0 && sgn < 0;
      m.add(grilleGate({ w: 2.2, h: 2.25, gate: 0.82, open: open ? 1.75 : 0, seed: i * 2 + (sgn > 0 ? 1 : 0) }), X(T(c, y, z), RY(sgn < 0 ? 0 : PI)));
    }
  });
  // what is left in the cells
  cellsAt.forEach((c, i) => {
    for (const [zb, sgn] of [[D.zn, 1], [D.zs, -1]]) {
      const k = (i * 2 + (sgn > 0 ? 0 : 1)) % 5;
      const broken = i === 0 && sgn > 0;                                 // (the cell with the hole in its back wall)
      if ((k === 0 || k === 3) && !broken) m.add(P.hayHeap({ r: 0.75, h: 0.32, seed: i + 3 }), T(c - 0.4, y, zb + sgn * 0.9));
      if (k !== 4 || i === 0) m.add(shackles({ n: k === 1 ? 2 : 1 }), X(T(broken ? c - 0.95 : c + 0.3, y + 1.6, zb + sgn * 0.02), RY(sgn > 0 ? 0 : PI)));
      if (broken) m.add(P.hayHeap({ r: 0.6, h: 0.22, seed: 9 }), T(c + 0.85, y, zb + 2.0));
      if (k === 1 || k === 4) m.add(bones({ seed: i * 7 + k, n: 5, skull: true }), T(c + 0.25, y, zb + sgn * 0.8));
      if (k === 2) m.add(P.bucket({}), T(c + 0.8, y, zb + sgn * 0.7));
      if (k === 3) m.add(P.bench({ len: 1.8 }), X(T(c, y, zb + sgn * 0.35), RY(0)));
    }
  });
  // the stair hall at the west end: walls round it, a rib vault, a parapet round the well of the bone stair
  const hx0 = hall, hx1 = -41, Hh = 6.0;
  W(m, [hx0, D.zs], [hx0, D.zn], y, Hh, 0.6, []);                                   // west wall
  W(m, [hx0, D.zn], [hx1, D.zn], y, Hh, 0.4, []);                                   // north wall (the secret passage is behind it)
  W(m, [hx1, D.zs], [hx0, D.zs], y, Hh, 0.6, []);                                   // south wall
  // east wall over the cells' end partitions and round the end of the corridor's vault
  { const spY = y + 2.6, rr = 1.7, cz = -7.5, out = [[D.zn, y + H], [D.z0, y + H], [D.z0, spY]];
    for (let i = 1; i < 16; i++) { const zz = D.z0 + (D.z1 - D.z0) * i / 16; out.push([zz, spY + archY(3.0, rr, zz - cz)]); }
    out.push([D.z1, spY], [D.z1, y + H], [D.zs, y + H], [D.zs, y + Hh], [D.zn, y + Hh]);
    const tr = triangulate(out.map(([zz, yy]) => [zz, yy]));
    for (const f of tr.faces) { const a = tr.pts[f[0]], b = tr.pts[f[1]], c = tr.pts[f[2]]; face(m, WALLM, [hx1, a[1], a[0]], [hx1, b[1], b[0]], [hx1, c[1], c[0]], [hx1, c[1], c[0]], [-1, 0, 0]); } }
  m.add(vaultBay({ w: hx1 - hx0, d: D.zs - D.zn, hs: 3.4, rise: 2.4, sharp: 0.8, web: WEB, rib: TRIM, ribW: 0.26, ribD: 0.28, ribs: { n: true, s: true, e: true, w: true }, seg: 10 }), T((hx0 + hx1) / 2, y, (D.zn + D.zs) / 2));
  for (const [px, pz] of [[hx0, D.zn], [hx0, D.zs], [hx1, D.zn], [hx1, D.zs]]) m.add(colonnette({ r: 0.15, h: 3.45, seg: 10, abacus: 'oct' }), T(px + Math.sign(-44 - px) * 0.15, y, pz + Math.sign(-7.5 - pz) * 0.15));
  const pw = 0.26;
  for (const [x0, z0, x1, z1] of [[sw.head + 0.6, sw.z0 - pw, we, sw.z0], [sw.head + 0.6, sw.z1, we, sw.z1 + pw], [we, sw.z0 - pw, we + pw, sw.z1 + pw]]) {
    m.box(WALLM, [x0, y, z0], [x1, y + 0.92, z1], { skip: 'y' });
    const along = x1 - x0 > z1 - z0, c = along ? (z0 + z1) / 2 : (x0 + x1) / 2;
    m.sweep(TRIM, PR.slabCap(pw + 0.12, 0.09), polyFrames(along ? [[x0 - 0.05, y + 0.92, c], [x1 + 0.05, y + 0.92, c]] : [[c, y + 0.92, z0 - 0.05], [c, y + 0.92, z1 + 0.05]]), { closed: true, caps: true });
  }
  // torches: on the piers between the cells, alternately; one in the hall
  cellsAt.forEach((c, i) => { if (i % 2 === 0) sconce(m, [c + 1.55, y + 2.0, i % 4 === 0 ? D.z0 + 0.02 : D.z1 - 0.02], [0, 0, i % 4 === 0 ? 1 : -1]); });
  sconce(m, [hx0 + 0.02, y + 2.3, -10.4], [1, 0, 0]);
}

/** The back wall of the westernmost north cell, broken through into the secret passage (wall plane z = zw, cell to +z). */
function brokenWall(m, x0, x1, zw, y, H, hx) {
  const rng = RNG(311), top = [], t = 0.4;
  for (let i = 0; i < 14; i++) { const a = PI + i / 13 * PI, rr = 0.62 + rng() * 0.14; top.push([hx + Math.cos(a) * rr * 0.95, i === 0 || i === 13 ? y : y + 0.8 + Math.max(0, -Math.sin(a)) * 1.32 + rng() * 0.1 - 0.05]); }
  // the wall's two faces (the cell's, and the passage's behind it) as horseshoes round the hole, and its ragged reveal
  const outer = [[x0, y], [top[0][0], y], ...top.slice(1, -1), [top[13][0], y], [x1, y], [x1, y + H], [x0, y + H]];
  const tr = triangulate(outer);
  for (const [zz, nz] of [[zw, 1], [zw - t, -1]]) for (const f of tr.faces) { const a = tr.pts[f[0]], b = tr.pts[f[1]], c = tr.pts[f[2]]; face(m, WALLM, [a[0], a[1], zz], [b[0], b[1], zz], [c[0], c[1], zz], [c[0], c[1], zz], [0, 0, nz]); }
  for (let i = 0; i < top.length - 1; i++) { const a = top[i], b = top[i + 1]; face(m, WALLM, [a[0], a[1], zw], [b[0], b[1], zw], [b[0], b[1], zw - t], [a[0], a[1], zw - t], [hx - (a[0] + b[0]) / 2, (y + 0.75) - (a[1] + b[1]) / 2, 0]); }
  rect(m, 'flag', top[0][0] - 0.05, zw - t, top[13][0] + 0.05, zw, y);          // the floor through the gap
  m.add(rubble({ n: 14, seed: 5, r: 1.1 }), T(hx, y, zw + 0.75));
  m.add(rubble({ n: 6, seed: 9, r: 0.6 }), T(hx - 0.3, y, zw - t - 0.45));
}

// ─────────────────────────────────────────────────────────── the door between the guardroom and the cistern

function cisternDoorWall(m) {
  const y = -8, x = DUNGEON.D3.x0;
  // the wall between from z −3 to −12: its west face to the guardroom, its east face to the cistern (z −6 … −12)
  W(m, [x, -3], [x, -12], y, 7.6, x - DUNGEON.D1.x1, [door(-7.5, 2.4, 2.6, 1.6, { orders: 2, step: 0.12 })], { both: true });
}

// ─────────────────────────────────────────────────────────── D3 the cistern

function cistern(m) {
  const D = DUNGEON.D3, y = D.y, hs = D.hs, rise = D.rise, yp = D.pool, [ix0, iz0, ix1, iz1] = D.isl, wk = D.walk;
  const X0 = D.x0, X1 = D.x1, Z0 = D.z0, Z1 = D.z1, gx = D.gx, gz = D.gz, xl = [X0, ...gx, X1], zl = [Z0, ...gz, Z1];
  const bx0 = X0 + wk, bx1 = X1 - wk, bz0 = Z0 + wk, bz1 = Z1 - wk;   // the basin
  const cw = 2.4, cxC = (ix0 + ix1) / 2, czC = (iz0 + iz1) / 2;     // causeways and the island's centre (4, −17)
  const cause = { w: [bx0, czC - cw / 2, ix0, czC + cw / 2], e: [ix1, czC - cw / 2, bx1, czC + cw / 2], n: [cxC - cw / 2, bz0, cxC + cw / 2, iz0], s: [cxC - cw / 2, iz1, cxC + cw / 2, bz1] };
  // floors: the walkway round the walls, the island, the causeways; the pool floor (dark glossy stone, still black water)
  poly(m, 'flag', [[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]], [[[bx0, bz0], [bx1, bz0], [bx1, bz1], [bx0, bz1]]], y);
  rect(m, 'flag', ix0, iz0, ix1, iz1, y);
  for (const c of Object.values(cause)) rect(m, 'flag', c[0], c[1], c[2], c[3], y);
  const pools = [[bx0, bz0, ix0, czC - cw / 2], [bx0, czC + cw / 2, ix0, bz1], [ix1, bz0, bx1, czC - cw / 2], [ix1, czC + cw / 2, bx1, bz1], [ix0, bz0, cxC - cw / 2, iz0], [cxC + cw / 2, bz0, ix1, iz0], [ix0, iz1, cxC - cw / 2, bz1], [cxC + cw / 2, iz1, ix1, bz1]];
  for (const p of pools) rect(m, 'marble_d', p[0], p[1], p[2], p[3], yp);
  // the basin's sides and its kerb: wherever a floor at y stops at the pool, a wall down to the pool floor and a coping
  const kerb = (a, b, n) => {   // a → b along the edge ([x, z]); n: the side the water is on
    face(m, WALLM, [a[0], yp, a[1]], [b[0], yp, b[1]], [b[0], y, b[1]], [a[0], y, a[1]], [n[0], 0, n[1]]);
    const ka = [a[0] - n[0] * 0.17, a[1] - n[1] * 0.17], kb = [b[0] - n[0] * 0.17, b[1] - n[1] * 0.17];
    m.add(new Mesh().box(WALLM, [0, 0, -0.18], [Math.hypot(b[0] - a[0], b[1] - a[1]), 0.36, 0.18], { skip: 'y' }), along([ka[0], y, ka[1]], [kb[0], 0, kb[1]]));
    m.sweep(TRIM, PR.coping(0.46, 0.13), polyFrames([[ka[0], y + 0.355, ka[1]], [kb[0], y + 0.355, kb[1]]]), { closed: true, caps: true });
  };
  // outer edge of the basin (water inside), broken by the four causeways
  kerb([bx0, bz0], [cause.n[0], bz0], [0, 1]); kerb([cause.n[2], bz0], [bx1, bz0], [0, 1]);
  kerb([bx1, bz0], [bx1, cause.e[1]], [-1, 0]); kerb([bx1, cause.e[3]], [bx1, bz1], [-1, 0]);
  kerb([bx1, bz1], [cause.s[2], bz1], [0, -1]); kerb([cause.s[0], bz1], [bx0, bz1], [0, -1]);
  kerb([bx0, bz1], [bx0, cause.w[3]], [1, 0]); kerb([bx0, cause.w[1]], [bx0, bz0], [1, 0]);
  // the island's edge (water outside)
  kerb([ix0, iz0], [ix0, cause.w[1]], [-1, 0]); kerb([ix0, cause.w[3]], [ix0, iz1], [-1, 0]);
  kerb([ix0, iz1], [cause.s[0], iz1], [0, 1]); kerb([cause.s[2], iz1], [ix1, iz1], [0, 1]);
  kerb([ix1, iz1], [ix1, cause.e[3]], [1, 0]); kerb([ix1, cause.e[1]], [ix1, iz0], [1, 0]);
  kerb([ix1, iz0], [cause.n[2], iz0], [0, -1]); kerb([cause.n[0], iz0], [ix0, iz0], [0, -1]);
  // the causeways' sides
  for (const [k, c] of Object.entries(cause)) {
    if (k === 'w' || k === 'e') { kerb([c[0], c[1]], [c[2], c[1]], [0, -1]); kerb([c[2], c[3]], [c[0], c[3]], [0, 1]); }
    else { kerb([c[0], c[3]], [c[0], c[1]], [-1, 0]); kerb([c[2], c[1]], [c[2], c[3]], [1, 0]); }
  }
  // walls (the west wall's south part is the door wall shared with the guardroom)
  const Hw = D.hs + D.rise + 0.6;
  W(m, [X0, Z0], [X1, Z0], y, Hw, 0.8, []);
  W(m, [X1, Z0], [X1, Z1], y, Hw, 0.8, []);
  W(m, [X1, Z1], [X0, Z1], y, Hw, 0.8, []);
  W(m, [X0, -12], [X0, Z0], y, Hw, 0.8, []);
  // the vaults: sixteen bays round the edge, carried by shafts on the walls and by the twelve piers that stand in the pool
  // round the island; over the island one great star vault from those twelve piers
  const ring = new Set(); const C = [];
  for (const x of [gx[0], gx[3]]) for (const z of gz) ring.add(`${x},${z}`);
  for (const z of [gz[0], gz[3]]) for (const x of gx) ring.add(`${x},${z}`);
  // the twelve piers, in order round the island (clockwise seen from above)
  const order = [[gx[0], gz[0]], [gx[1], gz[0]], [gx[2], gz[0]], [gx[3], gz[0]], [gx[3], gz[1]], [gx[3], gz[2]], [gx[3], gz[3]], [gx[2], gz[3]], [gx[1], gz[3]], [gx[0], gz[3]], [gx[0], gz[2]], [gx[0], gz[1]]];
  for (const [px, pz] of order) { m.add(pier({ R: 0.42, h: hs + (y - yp), shafts: 8, rs: 0.12, baseH: 0.75, capH: 0.62 }), T(px, yp, pz)); C.push([px, pz]); }
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
    if (i >= 1 && i <= 3 && j >= 1 && j <= 3) continue;                       // the middle is the star vault
    const x0 = xl[i], x1 = xl[i + 1], z0 = zl[j], z1 = zl[j + 1];
    m.add(vaultBay({ w: x1 - x0, d: z1 - z0, hs, rise, sharp: 0.78, web: WEB, rib: TRIM, ribW: 0.22, ribD: 0.24, seg: 8, ribs: { n: true, w: true, s: j === 4 || (j === 0 && i >= 1 && i <= 3), e: i === 4 || (i === 0 && j >= 1 && j <= 3) } }), T((x0 + x1) / 2, y, (z0 + z1) / 2));
  }
  radialVault(m, C, y + hs, [(gx[0] + gx[3]) / 2, y + hs + 6.2, (gz[0] + gz[3]) / 2], { sharp: 0.78, maxRise: rise, ribW: 0.3, ribD: 0.32, dome: 0.7, arches: false });
  // shafts on the walls under every rib
  for (const x of xl) for (const z of [Z0, Z1]) m.add(colonnette({ r: 0.14, h: hs + 0.03, seg: 8, abacus: 'oct' }), T(x === X0 ? x + 0.14 : x === X1 ? x - 0.14 : x, y, z + (z === Z0 ? 0.14 : -0.14)));
  for (const z of gz) for (const x of [X0, X1]) m.add(colonnette({ r: 0.14, h: hs + 0.03, seg: 8, abacus: 'oct' }), T(x + (x === X0 ? 0.14 : -0.14), y, z));
  // hanging fire baskets over the corners of the island, braziers at the head of the west causeway, torches on the walls
  for (const [px, pz] of [[ix0 + 1.6, iz0 + 1.6], [ix1 - 1.6, iz0 + 1.6], [ix0 + 1.6, iz1 - 1.6], [ix1 - 1.6, iz1 - 1.6]]) {
    const top = y + hs + 3.2;
    m.add(cresset({ chain: top - (y + 4.3) }), T(px, y + 4.3, pz));
  }
  for (const [px, pz] of [[X0 + 0.8, Z0 + 0.8], [X1 - 0.8, Z0 + 0.8], [X1 - 0.8, Z1 - 0.8]]) m.add(P.brazier({ type: 'bowl' }), T(px, y, pz));   // in the far corners of the walk
  for (const [px, pz, dir] of [[X0 + 0.02, -23.6 + 2.2, [1, 0, 0]], [X1 - 0.02, -19.2 + 2.2, [-1, 0, 0]], [X1 - 0.02, -10.4 - 2.2, [-1, 0, 0]], [-0.8, Z0 + 0.02, [0, 0, 1]], [8.8, Z0 + 0.02, [0, 0, 1]], [-0.8, Z1 - 0.02, [0, 0, -1]], [8.8, Z1 - 0.02, [0, 0, -1]]]) sconce(m, [px, y + 2.6, pz], dir);
}

// ─────────────────────────────────────────────────────────── D4 the bone stair

function boneStair(m) {
  const D = DUNGEON.D4, w = D.z1 - D.z0, zc = (D.z0 + D.z1) / 2, y0 = -8, y1 = D.y1, n1 = Math.round((y0 - y1) / RISE), tr1 = (D.x1 - D.head) / n1, WL = D.well;
  // flight 1 goes down east beneath the gaol's corridor from its head in the stair hall
  flight(m, [D.x1, y1, zc], [-1, 0], w, n1, tr1);
  const s1 = (x) => x - D.head;                                    // distance from the head along +x
  const nos1 = (x) => y0 - (s1(x) / tr1) * RISE + RISE;            // nosing line
  const spring1 = (s) => Math.min(-8.35, y0 + RISE - (s / tr1) * RISE + 1.85);
  const segR = (w * w / 4 + 0.3 * 0.3) / (2 * 0.3);                // a low segmental arch: radius for a rise of 0.3
  // its vault: a low segmental barrel, kept under the corridor floor, from the well's edge to the landing
  const segY = (x) => Math.sqrt(Math.max(0, segR * segR - x * x)) - (segR - 0.3);
  surf(m, WEB, 8, 16, (u, v) => { const z = D.z0 + u * w, s = WL + v * (D.x1 - D.head - WL); return [D.head + s, spring1(s) + segY(z - zc), z]; }, [0, -1, 0], { crease: 50 });
  // walls of flight 1, up to the hall's floor along the well and up to the vault beyond
  passWalls(m, [D.head, zc], [D.x1, zc], w, 0, D.x1 - D.head, (s) => nos1(D.head + s) - 1.0, (s) => (s < WL ? y0 : spring1(s) + 0.4));
  // the riser under the head of the stair, and the face where the vault meets the corridor floor over the well's east edge
  face(m, WALLM, [D.head, y0 - 1.0, D.z0], [D.head, y0 - 1.0, D.z1], [D.head, y0, D.z1], [D.head, y0, D.z0], [1, 0, 0]);
  { const xe = D.head + WL, sp = spring1(WL); const pts = []; for (let i = 0; i <= 8; i++) { const z = D.z0 + w * i / 8; pts.push([z, sp + segY(z - zc)]); }
    for (let i = 0; i < 8; i++) face(m, WALLM, [xe, pts[i][1], pts[i][0]], [xe, pts[i + 1][1], pts[i + 1][0]], [xe, y0, pts[i + 1][0]], [xe, y0, pts[i][0]], [-1, 0, 0]); }
  // the landing at the bottom, beneath the corridor: its own little rib vault, as high as the barrel of flight 2
  const xc2 = (D.x1 + D.x2) / 2, w2 = D.x2 - D.x1, r2 = 1.45, rise2 = archRise(w2, r2);
  rect(m, 'flag', D.x1, D.z0, D.x2, D.z1, y1);
  W(m, [D.x2, D.z0], [D.x2, D.z1], y1, 4.2, 0.6, []); W(m, [D.x2, D.z1], [D.x1, D.z1], y1, 4.2, 0.6, []);
  m.add(vaultBay({ w: w2, d: w, hs: 2.25, rise: rise2, sharp: r2 / w2, web: WEB, rib: TRIM, ribW: 0.2, ribD: 0.2, seg: 6 }), T(xc2, y1, zc));
  // over the mouth of flight 1 on the landing's west side: the wall between the two vaults
  { const sp = spring1(D.x1 - D.head), top = y1 + 4.2, out = [[D.z0, top]];
    for (let i = 0; i <= 10; i++) { const z = D.z0 + w * i / 10; out.push([z, sp + segY(z - zc)]); }
    out.push([D.z1, top]);
    const tr = triangulate(out); for (const f of tr.faces) { const a = tr.pts[f[0]], b = tr.pts[f[1]], c = tr.pts[f[2]]; face(m, WALLM, [D.x1, a[1], a[0]], [D.x1, b[1], b[0]], [D.x1, c[1], c[0]], [D.x1, c[1], c[0]], [1, 0, 0]); }
  }
  // flight 2 goes down north beside the crypt, and a level passage runs on to the crypt's east door
  const n2 = Math.round((y1 - D.y) / RISE), tr2 = (D.z0 - D.foot2) / n2;
  flight(m, [xc2, D.y, D.foot2], [0, 1], w2, n2, tr2);
  rect(m, 'flag', D.x1, D.end, D.x2, D.foot2, D.y);
  const s2 = (z) => D.z0 - z, spring2 = pl([[0, y1 + 2.25], [s2(D.foot2), D.y + 3.2], [s2(D.end), D.y + 3.2]]), floor2 = pl([[0, y1], [s2(D.foot2), D.y], [s2(D.end), D.y]]);
  barrel(m, [xc2, D.z0], [xc2, D.end], w2, r2, spring2, [0.15, 2.6, s2(D.foot2), s2(D.foot2) + 3.2, s2(D.foot2) + 6.4, s2(D.end) - 0.15], { ribW: 0.22, ribD: 0.2 });
  // the passage's east wall, the end wall; the west wall south of the crypt (beside the crypt it is the crypt's east wall)
  W(m, [D.x2, D.end], [D.x2, D.z0], D.y - 1.2, 7.4, 0.6, []);
  W(m, [D.x1, D.end], [D.x2, D.end], D.y, 5.0, 0.6, []);
  W(m, [D.x1, D.z0], [D.x1, -14.0], D.y - 1.2, 7.4, 0.6, []);

  // bones: the walls of the lower flight and the passage are stacked with them, the old dead of the castle moved here
  for (const z of [-15.4, -18.8, -22.2]) m.add(ossuary({ w: 1.6, h: 1.4, seed: Math.round(-z * 10) }), X(T(D.x2, D.y + 0.45, z), RY(-PI / 2)));
  m.add(ossuary({ w: 1.4, h: 1.25, seed: 77 }), X(T(D.x2, floor2(s2(-11.3)) + 0.5, -11.3), RY(-PI / 2)));
  sconce(m, [D.x2 - 0.02, y1 + 2.0, zc], [-1, 0, 0]);
  sconce(m, [D.x2 - 0.02, D.y + 2.1, -18.6], [-1, 0, 0]);
  for (const z of [-15.6, -21.2]) { candle(m, [D.x1 + 0.25, D.y + 0.02, z], 2); m.add(skull({ seed: Math.round(-z) }), X(T(D.x1 + 0.3, D.y, z + 0.25), RY(PI / 2))); }
}

// ─────────────────────────────────────────────────────────── D5 the deep crypt

function crypt(m) {
  const D = DUNGEON.D5, y = D.y, sp = D.spring, x0 = D.x0, x1 = D.x1, z0 = D.z0, z1 = D.z1, [cx, cz] = D.c, Hw = 14.2;
  const thx = [x0, x0 + (x1 - x0) / 3, x1 - (x1 - x0) / 3, x1], thz = [z0, z0 + (z1 - z0) / 3, z1 - (z1 - z0) / 3, z1], mid = (a, b) => (a + b) / 2;
  rect(m, 'flag', x0, z0, x1, z1, y);
  // walls: arched tomb recesses (arcosolia) in the middle of each bay on the north and south (shallow on the south, where
  // the secret passage runs behind); the east door from the bone stair; on the west the deep recess of the dais, and high
  // over it the squint from the hidden room
  const arcos = (at, depth) => ({ at, w: 3.1, y0: 0.02, ys: 1.6, r: 2.2, kind: 'niche', depth, orders: 2, step: 0.13, hood: true });
  W(m, [x0, z0], [x1, z0], y, Hw, 0.9, [0, 1, 2].map((i) => arcos(mid(thx[i], thx[i + 1]), 1.15)));
  W(m, [x1, z1], [x0, z1], y, Hw, 0.6, [0, 1, 2].map((i) => arcos(mid(thx[i], thx[i + 1]), 0.55)));
  W(m, [x1, z0], [x1, z1], y, Hw, 0.9, [door(DUNGEON.D4.door, 2.4, 1.7, 1.3, { orders: 2, step: 0.13 })], { both: true });
  W(m, [x0, z1], [x0, z0], y, Hw, 0.6, [{ at: cz, w: 5.4, y0: 0, ys: 4.0, r: 3.6, kind: 'niche', depth: 2.4, orders: 3, step: 0.15, hood: true }, { at: cz, w: 0.36, y0: 8.6, ys: 9.35, r: 0, kind: 'pass' }]);
  // the star vault: twelve springers (the corners and the third-points of each wall), ribs to a boss high in the middle
  const C = [];
  for (let i = 0; i < 3; i++) C.push([thx[i], z0]);
  for (let i = 0; i < 3; i++) C.push([x1, thz[i]]);
  for (let i = 3; i > 0; i--) C.push([thx[i], z1]);
  for (let i = 3; i > 0; i--) C.push([x0, thz[i]]);
  radialVault(m, C, sp, [cx, D.K, cz], { sharp: 0.86, ribW: 0.34, ribD: 0.36, dome: 0.62, boss: 2.4 });
  // clustered shafts under the springers
  for (const [px, pz] of C) {
    const ix = px === x0 ? 1 : px === x1 ? -1 : 0, iz = pz === z0 ? 1 : pz === z1 ? -1 : 0;
    const g = new Mesh(); g.add(colonnette({ r: 0.2, h: sp - y + 0.05, seg: 10, abacus: 'oct', spread: 1.9 }));
    for (const s of [-1, 1]) g.add(colonnette({ r: 0.12, h: sp - y + 0.05, seg: 7, abacus: 'oct', spread: 1.8 }), T(s * 0.3, 0, -0.08));
    m.add(g, X(T(px + ix * 0.22, y, pz + iz * 0.22), RY(Math.atan2(ix, iz))));
  }
  // the tombs: chests with effigies in the six recesses (one has been opened and holds only bones); two more by the door
  let k = 0;
  for (const zw of [z0, z1]) for (let i = 0; i < 3; i++) {
    const tx = mid(thx[i], thx[i + 1]), s = zw === z0 ? 1 : -1, tz = zw === z0 ? z0 - 0.5 : z1 + 0.55 - 0.47;   // set back into the recess
    m.add(P.tombChest(), T(tx, y, tz));
    if (++k === 1 || k === 3 || k === 5) m.add(effigy({ mat: 'statue', seed: k * 3, helm: k % 2 ? 'great' : 'bascinet' }), X(T(tx, y + 0.95, tz), RY(PI / 2)));
    else if (k === 2) m.add(bones({ seed: k, n: 7, skull: true, spread: 0.7 }), T(tx, y + 0.95, tz));
    else m.add(new Mesh().box('marble_d', [-1.08, 0, -0.38], [1.08, 0.07, 0.38], { ch: 0.02 }), T(tx, y + 0.95, tz));      // a black lid, unbroken
    candle(m, [tx - 1.35, y + 0.02, zw + s * 1.25], k); candle(m, [tx + 1.4, y + 0.02, zw + s * 1.3], k + 1);
  }
  for (const tz of [cz - 6.2, cz + 6.2]) { m.add(P.tombChest(), X(T(x1 - 0.6, y, tz), RY(PI / 2))); if (tz < cz) m.add(effigy({ mat: 'statue', seed: Math.round(-tz), helm: 'crown' }), X(T(x1 - 0.6, y + 0.95, tz), RY(0))); else m.add(new Mesh().box('marble_d', [-0.38, 0, -1.08], [0.38, 0.07, 1.08], { ch: 0.02 }), T(x1 - 0.6, y + 0.95, tz)); }
  // the dais in the west recess, its front curving round the clear middle; the first king's tomb on it, the lid pushed off
  const nSt = 3, dz = 6.0, R = (i) => 8.1 + i * 0.32, ys = (i) => y + (i + 1) * RISE, xb = x0 - 2.4;
  for (let i = 0; i < nSt; i++) {
    const out = [], r = R(i);
    for (let k2 = 0; k2 <= 16; k2++) { const zz = cz - dz + 2 * dz * k2 / 16, xx = cx - Math.sqrt(Math.max(0, r * r - (zz - cz) ** 2)); out.push([Math.min(xx, x0 + 3.9 - i * 0.32), zz]); }
    poly(m, 'step', [...out, [x0 - 0.3, cz + dz], [x0 - 0.3, cz + 3.25], [x0 - 0.55, cz + 3.25], [x0 - 0.55, cz + 2.8], [xb, cz + 2.8], [xb, cz - 2.8], [x0 - 0.55, cz - 2.8], [x0 - 0.55, cz - 3.25], [x0 - 0.3, cz - 3.25], [x0 - 0.3, cz - dz]], [], ys(i));   // (back into the recess and its orders only)
    for (let k2 = 0; k2 < 16; k2++) face(m, 'step', [out[k2][0], y, out[k2][1]], [out[k2 + 1][0], y, out[k2 + 1][1]], [out[k2 + 1][0], ys(i), out[k2 + 1][1]], [out[k2][0], ys(i), out[k2][1]], [1, 0, 0]);
    for (const e of [0, 16]) { const p0 = out[e], sg = e === 0 ? -1 : 1; face(m, 'step', [x0, y, p0[1]], [p0[0], y, p0[1]], [p0[0], ys(i), p0[1]], [x0, ys(i), p0[1]], [0, 0, sg]); }
  }
  const ty = ys(nSt - 1);
  m.add(P.tombChest(), X(T(x0 - 1.1, ty, cz), RY(PI / 2)));
  m.add(new Mesh().box('marble_d', [-1.2, 0, -0.5], [1.2, 0.16, 0.5], { ch: 0.03 }), X(T(x0 - 0.12, ty + 0.02, cz + 0.25), RY(-PI / 2 + 0.1), RX(-1.1), T(0, 0, 0.5)));   // the lid, slid off and leaning against the chest   // the lid, slid off and leaning on the chest
  for (const s of [-1, 1]) { m.add(P.brazier({ type: 'bowl' }), T(x0 + 2.9, y, cz + s * 5.3)); m.add(P.candleStand({ n: 7 }), T(x0 + 0.85, ty, cz + s * 2.05)); }
  for (const s of [-1, 1]) m.add(knight({ mat: 'statue', h: 3.3, seed: 21 + s, pose: 'sword', helm: 'crown', lite: true }), X(T(x0 + 0.75, ty, cz + s * 4.35), RY(PI / 2)));
  // a memorial brass let into the floor at the very middle, and torches on the shafts
  m.add(new Mesh().lathe('bronze', [[1.6, 0.004], [0, 0.004]], { seg: 32, noCollide: true }), T(cx, y, cz));
  m.add(new Mesh().lathe('marble_d', [[1.95, 0.003], [1.6, 0.003]], { seg: 32, noCollide: true }), T(cx, y, cz));
  for (const [px, pz] of C) { const ix = px === x0 ? 1 : px === x1 ? -1 : 0, iz = pz === z0 ? 1 : pz === z1 ? -1 : 0; if ((ix && iz) || ix === 1) continue; sconce(m, [px + ix * 0.55, y + 3.2, pz + iz * 0.55], [ix, 0, iz]); }
}

// ─────────────────────────────────────────────────────────── the secret passage and D6 the vault

function secret(m) {
  const S = DUNGEON.SP, D = DUNGEON.D6, y = S.y, H = 3.2, ys = y + 2.3, HD = 4.7, xw = S.x0 + 1.0, cxw = S.x0 + 0.5;
  // west along the back of the cells and of the stair hall, then north along the crypt's west wall, to the hidden room
  rect(m, 'flag', S.x0, S.z0, S.x1, S.z1, y);
  rect(m, 'flag', S.x0, D.z1, xw, S.z0, y);
  W(m, [-40.6, S.z1], [S.x0, S.z1], y, H, 0.4, []);                    // south side (the backs of the hall and of the cell)
  W(m, [xw, S.z0], [S.x1, S.z0], y, H, 0.4, []);                        // north side (the crypt's south wall behind)
  W(m, [S.x1, S.z0], [S.x1, S.z1], y, H, 0.4, []);                      // east end
  W(m, [S.x0, S.z1], [S.x0, D.z1], y, H, 0.4, []);                      // west side of the northward leg
  W(m, [xw, D.z1], [xw, S.z0], y, H, 0.4, []);                          // east side of it (the crypt's west wall behind)
  barrel(m, [S.x1, (S.z0 + S.z1) / 2], [S.x0, (S.z0 + S.z1) / 2], 1.0, 0.72, () => ys, [], { corbels: false });
  barrel(m, [cxw, S.z0], [cxw, D.z1], 1.0, 0.72, () => ys, [], { corbels: false });
  candle(m, [S.x0 + 0.25, y + 0.02, S.z1 - 0.2], 7);
  candle(m, [S.x1 - 0.32, y + 0.02, S.z0 + 0.22], 4);                 // a glimmer behind the broken wall, to be seen from the cell
  // the vault: a small barrel-vaulted room; a squint in its east wall looks down into the crypt over the dais
  rect(m, 'flag', D.x0, D.z0, D.x1, D.z1, y);
  W(m, [D.x0, D.z0], [D.x1, D.z0], y, HD, 0.6, []);
  W(m, [D.x1, D.z0], [D.x1, D.z1], y, HD, 0.6, [{ at: -24, w: 0.36, y0: 0.6, ys: 1.35, r: 0, kind: 'pass' }]);
  W(m, [S.x0, D.z1], [D.x0, D.z1], y, HD, 0.6, []);
  W(m, [D.x0, D.z1], [D.x0, D.z0], y, HD, 0.6, []);
  { // where the passage comes in at the room's south-east corner: the wall over its arch
    const out = [[S.x0, y + HD], [S.x0, ys]]; for (let i = 1; i < 12; i++) { const xx = S.x0 + i / 12; out.push([xx, ys + archY(1.0, 0.72, xx - cxw)]); }
    out.push([xw, ys], [xw, y + HD]);
    const tr = triangulate(out); for (const f of tr.faces) { const a = tr.pts[f[0]], b = tr.pts[f[1]], c = tr.pts[f[2]]; face(m, WALLM, [a[0], a[1], D.z1], [b[0], b[1], D.z1], [c[0], c[1], D.z1], [c[0], c[1], D.z1], [0, 0, -1]); } }
  barrel(m, [(D.x0 + D.x1) / 2, D.z1], [(D.x0 + D.x1) / 2, D.z0], D.x1 - D.x0, 2.0, () => y + 2.45, [0.15, (D.z1 - D.z0) / 2, D.z1 - D.z0 - 0.15], { ribW: 0.2, ribD: 0.18 });
  // the squint's reveal and its bars; candles; a lectern and the things kept here (the middle is left for the treasure)
  { const sx0 = D.x1, sx1 = DUNGEON.D5.x0, zz = -24, w2 = 0.36, yt = y + 1.35, yb = y + 0.6;
    for (const s of [-1, 1]) face(m, TRIM, [sx0, yb, zz + s * w2 / 2], [sx1, yb, zz + s * w2 / 2], [sx1, yt, zz + s * w2 / 2], [sx0, yt, zz + s * w2 / 2], [0, 0, -s]);
    face(m, TRIM, [sx0, yb, zz - w2 / 2], [sx1, yb, zz - w2 / 2], [sx1, yb, zz + w2 / 2], [sx0, yb, zz + w2 / 2], [0, 1, 0]);
    face(m, TRIM, [sx0, yt, zz - w2 / 2], [sx1, yt, zz - w2 / 2], [sx1, yt, zz + w2 / 2], [sx0, yt, zz + w2 / 2], [0, -1, 0]);
    for (let i = 0; i < 3; i++) m.add(new Mesh().box('iron', [-0.015, 0, -0.015], [0.015, 0.75, 0.015]), T(sx0 + 0.3, yb, zz - 0.11 + i * 0.11)); }
  for (const [px, pz] of [[D.x0 + 0.3, D.z0 + 0.35], [D.x1 - 0.35, D.z0 + 0.35], [D.x0 + 0.35, D.z1 - 0.4]]) candle(m, [px, y + 0.02, pz], Math.round(-px));
  m.add(P.candleStand({ n: 3 }), T(D.x0 + 0.5, y, D.z0 + 2.3));
  m.add(P.lectern({ book: true }), X(T(D.x0 + 0.6, y, D.z1 - 1.3), RY(PI / 2)));
  m.add(bones({ seed: 61, n: 4, skull: true, spread: 0.4 }), T(D.x1 - 0.7, y, D.z0 + 0.8));
}

export function dungeon(o = {}) {
  const m = new Mesh();
  for (const [k, f] of [['descent', descent], ['guardroom', guardroom], ['doorwall', cisternDoorWall], ['gaol', gaol], ['cistern', cistern], ['bonestair', boneStair], ['crypt', crypt], ['secret', secret]]) {
    const n0 = m.triCount; f(m); if (o.verbose) console.log('   ', k.padEnd(10), m.triCount - n0);
  }
  m.flag(4);       // (deep in the rock: nothing here can cast a shadow the sun would see)
  return m;
}

// ─────────────────────────────────────────────────────────── where the ambient probes go (gen/probes.js)
// rects: [x0, z0, x1, z1, floor y, also at +2.9?]; lines: [[x, floorY, z]…] sampled along; avoid: [[x, z, r]] (piers)
export const PROBES = {
  rects: [
    [-18.6, -11.6, -8.8, -3.4, -8, false],                  // D1 the guardroom
    [-40.6, -8.6, -20.2, -6.4, -8, false],                  // D2 the corridor
    [-40.2, -11.6, -22.6, -9.9, -8, false], [-40.2, -5.1, -22.6, -3.4, -8, false],    // the cells
    [-47.8, -11.6, -41.4, -3.4, -8, false],                 // the stair hall
    [-7.2, -27.6, 15.6, -6.4, -8, true],                    // D3 the cistern
    [-57.6, -33.6, -38.4, -14.4, -16, true],                // D5 the deep crypt
    [-62.0, -25.6, -59.0, -21.8, -8, false],                // D6 the vault
  ],
  lines: [
    [[-13.36, 0, 12.0], [-13.36, 0, 11.9], [-13.36, -4, 5.54], [-13.36, -4, 4.24], [-13.36, -8, -2.12], [-13.36, -8, -3.0]],   // D0
    [[-47.0, -8, -7.5], [-37.1, -13, -7.5], [-35.8, -13, -7.5], [-35.8, -13, -8.7], [-35.8, -16, -13.92], [-35.8, -16, -25.2]],   // D4
    [[-38.6, -8, -12.9], [-59.1, -8, -12.9], [-59.1, -8, -21.4]],   // the secret passage
  ],
  avoid: [],
};
for (const x of DUNGEON.D3.gx) for (const z of DUNGEON.D3.gz) PROBES.avoid.push([x, z, 1.0]);

// ─────────────────────────────────────────────────────────── the rock cut away round it all
// Boxes [x0, y0, z0, x1, y1, z1] round every space: beyond the faces of its walls, ≥ 0.8 m under its floors and stairs,
// ≥ 1.2 m over its vaults (the rock left between box and masonry is never seen). Checked: no rock vertex hangs inside a
// space, and the rock left outside the boxes is ≥ 2 m thick wherever a box comes near the face of the crag.
export const CARVE = [
  // D0 the descent: the door, the first flight (stepping down under it), the landing, the lower flight
  [-16.4, -1.6, 11.0, -10.3, 5.6, 14.2], [-16.4, -3.9, 7.0, -10.3, 5.6, 11.0], [-16.4, -5.6, 2.0, -10.3, 3.2, 8.4], [-16.4, -9.4, -3.4, -10.3, -0.6, 4.4],
  // D1, D2 (corridor, cells, stair hall), the cistern door wall
  [-20.4, -9.4, -13.4, -6.6, 0.0, -1.6], [-49.8, -9.4, -13.6, -17.6, -0.6, -1.6],
  // D3 the cistern and its star vault
  [-9.4, -9.9, -29.4, 17.4, 0.6, -4.6], [-4.8, -2.0, -25.2, 12.8, 3.8, -8.8],
  // D4: flight 1 under the gaol, the landing, flight 2 and the passage beside the crypt
  [-48.6, -14.6, -10.2, -33.0, -6.6, -4.8], [-38.6, -17.6, -27.0, -33.0, -7.4, -7.0],
  // D5 the crypt: its walls (and the tomb recesses behind the north wall) and the dais recess, then the star vault in
  // steps inward from the walls (its highest point at an inset of 1 m is −1.5, of 2.2 m −0.8, of 4 m +0.1, at the boss +1.3)
  [-58.8, -17.6, -35.6, -37.2, -0.3, -13.2], [-61.9, -17.6, -28.4, -57.0, -7.6, -19.6],
  [-57.1, -1.0, -33.1, -38.9, 0.5, -14.9], [-55.8, 0.0, -31.8, -40.2, 1.5, -16.2], [-54.0, 1.0, -30.0, -42.0, 2.6, -18.0],
  // the secret passage (west along the crypt's south wall, then north beside its west wall) and D6
  [-60.4, -9.4, -14.2, -37.2, -4.2, -11.6], [-60.4, -9.4, -22.2, -57.8, -4.2, -11.6], [-63.4, -9.4, -27.0, -57.8, -2.2, -20.6],
  // the rooms in the two north towers of the lower ward, where the walks come up to the upper ward (walls.js)
  [-44.8, 8.4, 6.7, -38.2, 12.6, 11.3], [-43.8, 8.4, 5.7, -39.2, 12.6, 12.3], [16.5, 10.4, 6.9, 22.5, 12.6, 11.1], [17.4, 10.4, 6.0, 21.6, 12.6, 12.0],
];
// Where the passage turns, close under the west face of the crag, the face is let out a little (≤ 1.4 m, fading over
// 5 m) so that a good thickness of rock stays outside it: [x, y, z, radius, amount].
export const KEEP = [[-60.9, -4.6, -12.0, 5.0, 1.4]];
const smooth01 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How far the face of the crag is let out at (x, y, z). */
export function keep(x, y, z) {
  let s = 0;
  for (const [kx, ky, kz, r, a] of KEEP) { const d = Math.hypot(x - kx, y - ky, z - kz); if (d < r) s += a * (1 - smooth01(0.3 * r, r, d)); }
  return s;
}
/** Signed distance to the union of the CARVE boxes (negative inside). */
export function carve(x, y, z) {
  let d = 1e9;
  for (const b of CARVE) {
    const qx = Math.max(b[0] - x, x - b[3]), qy = Math.max(b[1] - y, y - b[4]), qz = Math.max(b[2] - z, z - b[5]);
    const o = qx > 0 || qy > 0 || qz > 0 ? Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) : Math.max(qx, qy, qz);
    if (o < d) d = o;
  }
  return d;
}
