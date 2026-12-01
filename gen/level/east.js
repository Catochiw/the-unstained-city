// The east terrace of the upper ward, between the cloister, the chapel and the sea wall: once a place of vigil. An old sun
// circle is let into the paving round a black stone — black disc, bronze corona, dark rays — inside a low broken kerb, ringed
// by the plinths of statues that have mostly fallen. A figure kneels on the black stone (the game puts it there: centre
// world (19, 12, −9), the paving flat and clear for 7 m round it, except where the cloister's corner stands 5.3 m off to the
// north-west). The bell that fell from somewhere lies cracked at the edge; a dead tree leans by the sea wall.
// Built in the U frame (x_u, y above the terrace, z_u); world.js places it with MU.
import { Mesh } from '../lib/mesh.js';
import { T, RX, RY, RZ, X, S, RNG, PI, TAU, sub, cross, dot } from '../lib/math.js';
import * as P from '../kit/props.js';
import { knight, mourner } from '../kit/statue.js';
import { deadTree, grassPatch, fallenLeaves, ivy } from '../kit/flora.js';
import { polyFrames } from '../lib/paths.js';
import { MU } from './site.js';
import { plinth } from './dress.js';
import { rubble } from './dungeon-props.js';

const DEG = PI / 180;
/** World [x, z] → U frame [x_u, z_u]. */
const toU = (x, z) => { const dx = x - MU[12], dz = z - MU[14]; return [MU[0] * dx + MU[2] * dz, MU[8] * dx + MU[10] * dz]; };
export const ARENA = { world: [19, 12, -9], c: toU(19, -9), clear: 7 };
/** Probe points over the circle (world): a grid every 3 m within 9 m of the centre at chest height, and some at 2.9. */
export const ARENA_PROBES = (() => {
  const out = [], free = (x, z) => { const [u, w] = toU(x, z); return !(u < 14.9 && w < 14.9) && !(w < 8.0 && u > 13.3); };   // not in the cloister or the chapel
  for (let dx = -9; dx <= 9; dx += 3) for (let dz = -9; dz <= 9; dz += 3) {
    const x = 19 + dx, z = -9 + dz; if (Math.hypot(dx, dz) > 9.2 || !free(x, z)) continue;
    out.push([x, 13.5, z]); if (Math.hypot(dx, dz) <= 6.5 && (dx + dz) % 6 === 0) out.push([x, 14.9, z]);
  }
  return out;
})();
const face = (m, mat, a, b, c, d, n, o = {}) => { if (dot(cross(sub(b, a), sub(c, a)), n) < 0) m.quad(mat, d, c, b, a, o); else m.quad(mat, a, b, c, d, o); };

/** A flat ring sector inlaid in the paving: radii r0..r1, angles a0..a1 (radians, from +x_u toward +z_u). */
function inlayRing(m, mat, cx, cz, r0, r1, a0, a1, y, n = 48) {
  for (let i = 0; i < n; i++) {
    const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n, p = (r, t) => [cx + r * Math.cos(t), y, cz + r * Math.sin(t)];
    if (r0 < 1e-6) m.tri(mat, p(0, 0), p(r1, t1), p(r1, t0), { noCollide: true }); else face(m, mat, p(r0, t0), p(r1, t0), p(r1, t1), p(r0, t1), [0, 1, 0], { noCollide: true });
  }
}

/** A stretch of the low kerb round the circle (a moulded ring, rounded on top), with its ends closed. */
function kerb(m, cx, cz, r, a0, a1) {
  const prof = [[r - 0.24, 0], [r + 0.24, 0], [r + 0.24, 0.07], [r + 0.2, 0.09], [r + 0.2, 0.22], [r + 0.13, 0.29], [r - 0.13, 0.29], [r - 0.2, 0.22], [r - 0.2, 0.09], [r - 0.24, 0.07]];
  const k = new Mesh().lathe('trim', prof, { closed: true, seg: Math.max(4, Math.round((a1 - a0) / DEG / 3)), a0, a1, uvR: r });
  for (const a of [a0, a1]) {
    const c = Math.cos(a), s = Math.sin(a), pts = prof.map(([rr, yy]) => [rr * c, yy, rr * s]);
    for (let i = 1; i < pts.length - 1; i++) face(k, 'trim', pts[0], pts[i], pts[i + 1], pts[i + 1], a === a0 ? [s, 0, -c] : [-s, 0, c]);
  }
  m.add(k, T(cx, 0, cz));
}

export function eastTerrace() {
  const m = new Mesh(), [cx, cz] = ARENA.c, rg = RNG(919), y = 0.006;
  const at = (r, deg, h = 0) => [cx + r * Math.cos(deg * DEG), h, cz + r * Math.sin(deg * DEG)];
  const facing = (deg) => Math.atan2(-Math.cos(deg * DEG), -Math.sin(deg * DEG));   // RY that turns +Z toward the centre from angle deg

  // ── the sun circle in the paving (flush: the duelling ground stays flat)
  inlayRing(m, 'marble_d', cx, cz, 0, 1.6, 0, TAU, y + 0.001, 40);
  inlayRing(m, 'bronze', cx, cz, 1.6, 1.78, 0, TAU, y + 0.001, 48);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU + PI / 16, long = i % 2 === 0, r0 = 1.95, r1 = long ? 5.3 : 3.7, w0 = long ? 0.13 : 0.09;
    const p = (r, d) => [cx + r * Math.cos(a) - d * Math.sin(a), y, cz + r * Math.sin(a) + d * Math.cos(a)];
    face(m, 'marble_d', p(r0, -w0), p(r0, w0), p(r1, 0.012), p(r1, -0.012), [0, 1, 0], { noCollide: true });
  }
  inlayRing(m, 'marble_d', cx, cz, 6.0, 6.32, 0, TAU, y, 72);
  // ── the low kerb, broken where the way comes in from the forecourt and where the cloister was built over it
  const R = 7.25;
  for (const [a0, a1] of [[-75, 106], [162, 207]]) kerb(m, cx, cz, R, a0 * DEG, a1 * DEG);
  for (const [a, n] of [[110, 3], [158, 2], [212, 3]]) m.add(rubble({ n, seed: a, r: 0.45 }), T(...at(R + 0.75, a)));   // the broken ends lie where they fell

  // ── the ring of plinths: most of the statues are gone; two lie where they fell; one mourner still stands
  const PL = [[15, 'stump'], [55, 'mourner'], [95, 'fallen'], [170, 'stump'], [200, 'fallen'], [300, 'stump'], [335, 'stump']];
  PL.forEach(([deg, kind], i) => {
    const p = at(8.75, deg), ry = facing(deg), M = X(T(...p), RY(ry));
    m.add(plinth(1.15, 0.95, 1.05, 'trim'), M);
    m.add(new Mesh().box('dark', [-0.575, 0, -0.525], [0.575, 2.2, 0.525], { colOnly: true }), M);
    if (kind === 'mourner') m.add(mourner({ mat: 'statue', h: 1.95, seed: 71, holds: 'lamp' }), X(M, T(0, 0.95, 0)));
    else {
      // the feet of the statue, broken off at the ankle, and chips of it on the plinth
      for (const s of [-1, 1]) m.add(new Mesh().lathe('statue', [[0, 0], [0.11, 0], [0.1, 0.12], [0.085, 0.2 + rg() * 0.12], [0, 0.26]], { seg: 9, crease: 40 }), X(M, T(s * 0.15, 0.95, 0.06 * s)));
      m.add(rubble({ n: 3, seed: i * 7, r: 0.35 }), X(M, T(0, 0.95, 0.15)));
    }
    if (kind === 'fallen') {
      // its statue lies on its back on the paving beyond the plinth, head away from the circle
      const dd = deg + (i % 2 ? 5 : -5), q = at(9.55, dd), qc = at(11.0, dd), rq = facing(dd) + (i % 2 ? 0.12 : -0.1);
      m.add(knight({ mat: 'statue', h: 3.0, seed: 40 + i, pose: i % 2 ? 'shield' : 'sword', helm: i % 2 ? 'bascinet' : 'great', lite: true, base: false }), X(T(q[0], 0.36, q[2]), RY(rq), RX(-PI / 2)));
      m.add(new Mesh().box('dark', [-0.6, 0, -1.55], [0.6, 0.8, 1.55], { colOnly: true }), X(T(qc[0], 0, qc[2]), RY(rq)));
      m.add(rubble({ n: 6, seed: 50 + i, r: 1.2 }), T(...at(10.4, dd + (i % 2 ? -9 : 9))));
    }
  });

  // ── the bell that fell: on its side by the sea wall, cracked, its headstock split from it; the flags broken under it
  { const p = at(10.9, 42), a = 42 * DEG, b = new Mesh().add(P.bell({ d: 1.45 }));
    m.add(b, X(T(p[0], 0.73, p[2]), RY(-a + 0.35), RX(PI / 2 - 0.1), T(0, 1.25, 0)));
    for (let i = 0; i < 7; i++) { const t = rg() * TAU, rr = 0.9 + rg() * 1.4, q = [p[0] + Math.cos(t) * rr, p[2] + Math.sin(t) * rr];
      m.add(new Mesh().box('flag', [-0.35, -0.08, -0.25], [0.35, 0.05, 0.25], { ch: 0.02, tint: 'rand' }), X(T(q[0], 0.0, q[1]), RY(rg() * TAU), RX((rg() - 0.5) * 0.25), RZ((rg() - 0.5) * 0.3))); }
    for (let i = 0; i < 9; i++) { const t = rg() * TAU, l = 0.6 + rg() * 1.5, q0 = [p[0] + Math.cos(t) * 0.7, p[2] + Math.sin(t) * 0.7], q1 = [q0[0] + Math.cos(t + (rg() - 0.5)) * l, q0[1] + Math.sin(t + (rg() - 0.5)) * l];
      const n = [-(q1[1] - q0[1]), q1[0] - q0[0]], nl = Math.hypot(...n) * 50; face(m, 'dark', [q0[0] - n[0] / nl, 0.004, q0[1] - n[1] / nl], [q1[0], 0.004, q1[1]], [q0[0] + n[0] / nl, 0.004, q0[1] + n[1] / nl], [q0[0] + n[0] / nl, 0.004, q0[1] + n[1] / nl], [0, 1, 0], { noCollide: true }); }
    m.add(new Mesh().box('dark', [-1.0, 0, -0.8], [1.0, 1.4, 0.8], { colOnly: true }), X(T(p[0], 0, p[2]), RY(-a)));
    // a length of the frame it hung in, split, beside it
    m.add(new Mesh().box('oak', [-1.6, 0, -0.14], [1.6, 0.26, 0.14], { ch: 0.02, tint: 'rand' }), X(T(...at(12.7, 50)), RY(-a - 0.5)));
    m.add(new Mesh().box('oak', [-1.1, 0, -0.13], [1.1, 0.24, 0.13], { ch: 0.02, tint: 'rand' }), X(T(...at(12.1, 31)), RY(-a + 1.2), RZ(0.06)));
  }

  // ── a dead tree in a ring of stones by the sea wall, leaves drifted round it
  { const p = at(12.3, 14), bed = new Mesh();
    bed.lathe('trim', [[1.45, 0], [1.45, 0.26], [1.36, 0.34], [1.2, 0.34], [1.2, 0.22]], { seg: 22 });
    bed.lathe('dirt', [[1.21, 0.26], [0, 0.3]], { seg: 22, uv: 'box' });
    m.add(bed, T(p[0], 0, p[2]));
    m.add(deadTree({ seed: 12, height: 7.2, wind: [-0.6, 0, -0.8] }), T(p[0], 0.28, p[2]));
    m.add(new Mesh().box('dark', [-0.45, 0, -0.45], [0.45, 3, 0.45], { colOnly: true }), T(p[0], 0, p[2]));
    m.add(grassPatch({ w: 2.2, d: 2.2, count: 22, seed: 41, hMax: 0.45 }), T(p[0], 0.3, p[2]));
    m.add(fallenLeaves({ w: 6, d: 5, count: 180, seed: 42, drift: 0.3 }), T(p[0] - 1, 0, p[2] + 1));
  }

  // ── braziers at the four quarters, just outside the kerb (the circle is lit at night)
  for (const deg of [124, 146, 352, 76]) { const p = at(8.4, deg); m.add(P.brazier({ type: 'bowl' }), T(p[0], 0.02, p[2])); m.add(new Mesh().box('dark', [-0.45, 0, -0.45], [0.45, 1.3, 0.45], { colOnly: true }), T(p[0], 0, p[2])); }

  // ── the rest of the terrace: stone benches between the chapel's buttresses, ivy on its wall, weeds in the joints,
  // leaves blown against the kerb and into the corner by the cloister, fragments of an older column
  for (const xu of [21.6, 26.2, 30.75]) {
    const bz = 6.2 + 0.42, b = new Mesh();
    for (const s of [-1, 1]) b.box('trim', [s * 0.95 - 0.16, 0, -0.18], [s * 0.95 + 0.16, 0.4, 0.18], { ch: 0.02 });
    b.box('trim', [-1.2, 0.4, -0.24], [1.2, 0.5, 0.26], { ch: 0.03 });
    m.add(b, T(xu, 0, bz));
  }
  m.add(ivy({ w: 3.0, h: 5.2, seed: 61, density: 1.0 }), T(24.0, 0, 6.21));
  m.add(ivy({ w: 2.4, h: 3.6, seed: 62, density: 0.8 }), T(33.5, 0, 6.21));
  for (const [r, deg, w, d, n, s] of [[9.8, 75, 3, 2, 24, 71], [10.2, 300, 3, 2.5, 26, 72], [9.6, 190, 2.4, 2, 18, 73], [8.0, 330, 1.6, 1.4, 12, 74], [11.5, 110, 3, 2, 20, 75]]) m.add(grassPatch({ w, d, count: n, seed: s, hMax: 0.42 }), T(...at(r, deg)));
  m.add(fallenLeaves({ w: 5, d: 3, count: 120, seed: 81, drift: 0.8 }), X(T(...at(7.9, 300)), RY(-30 * DEG)));
  m.add(fallenLeaves({ w: 4, d: 3.4, count: 110, seed: 82, drift: 0.9 }), X(T(14.6, 0, 9.6), RY(PI / 2)));
  // drums of a fallen column, lying across the paving by the plinths on the south side
  for (const [r, deg, rot] of [[10.6, 95, 0.4], [11.3, 84, 1.2], [10.0, 160, -0.6]]) {
    const p = at(r, deg), d = new Mesh().lathe('trim', [[0, -0.42], [0.36, -0.42], [0.38, -0.36], [0.38, 0.36], [0.36, 0.42], [0, 0.42]], { seg: 16 });
    m.add(d, X(T(p[0], 0.38, p[2]), RY(rot), RZ(PI / 2)));
  }
  return m;
}
