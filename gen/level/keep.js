// The Hall of the Throne: a great aisled hall raised on a podium at the north-west of the upper ward, with a twin-towered
// west front. Built in the U frame; the terrace is y = 0, the hall floor is y = F. The rose in the west front faces the
// evening sun squarely, so its light runs the whole length of the nave and lands on the throne.
import { Mesh } from '../lib/mesh.js';
import { T, RY, X } from '../lib/math.js';
import { wall } from '../kit/arch.js';
import { buttress, pinnacle, SIDE, finial } from '../kit/castle.js';
import { stairs, balustrade, newel, blindArcade, along, span, gableRoof, spire } from '../kit/build.js';
import { vaultBay, colonnette, pier } from '../kit/vault.js';
import * as PR from '../kit/profiles.js';
import { polyFrames, archPts, archRise, archY } from '../lib/paths.js';
import { paved } from './upper.js';
import { KEEP_FLOOR as F } from './site.js';

const PI = Math.PI;
const W = (A, B, y, o) => new Mesh().add(wall({ L: span([A[0], 0, A[1]], [B[0], 0, B[1]]), ...o }), along([A[0], y, A[1]], [B[0], 0, B[1]]));
export const KEEP = { xw: -30, xt: -23, xe: 10.5, zn: -56, zs: -34, zc: -45, nave: 9, bays: 6 };

export function keep() {
  const m = new Mesh(), { xw, xt, xe, zn, zs, zc, bays } = KEEP, bay = (xe - xt) / bays, ta = 1.6, tc = 1.0;
  const nN = zc - 4.5, nS = zc + 4.5;                       // nave faces
  const aisleH = F + 11.5, clH = F + 22.5;
  // ── aisle walls: tall two-light windows between deep buttresses
  const aw = (x) => ({ x, w: 2.2, y0: F + 3.2, ys: F + 7.2, r: 2.3, lights: 2, glass: 'stained', orders: 2, hood: true, splay: 0.25 });
  const ao = []; for (let i = 0; i < bays; i++) ao.push(aw(bay * (i + 0.5)));
  const aopt = { H: aisleH, t: ta, plinth: { h: 1.6, p: 0.3 }, strings: [F - 0.2, F + 2.8], intStrings: [F + 2.8], openings: ao, cornice: true, ends: false, int: 'ashlar' };
  m.add(W([xt, zs], [xe, zs], 0, aopt));
  m.add(W([xe, zn], [xt, zn], 0, { ...aopt, openings: ao.map((q) => ({ ...q, x: (xe - xt) - q.x })) }));
  // blind arcade round the podium
  for (let i = 0; i < bays; i++) { m.add(blindArcade(bay - 1.7, { h: 3.4, bench: 0.5, bay: 0.95 }), T(xt + bay * i + 0.85, 1.6, zs + 0.02)); m.add(blindArcade(bay - 1.7, { h: 3.4, bench: 0.5, bay: 0.95 }), X(T(xt + bay * (i + 1) - 0.85, 1.6, zn - 0.02), RY(PI))); }
  // ── clerestory walls: the nave arcade below, triforium band, clerestory windows above
  const co = [];
  for (let i = 0; i < bays; i++) { co.push({ x: bay * (i + 0.5), w: 4.5, y0: 0, ys: 5.6, r: 4.2, orders: 2, step: 0.14, kind: 'door' }); co.push({ x: bay * (i + 0.5), w: 2.8, y0: 13.4, ys: 16.6, r: 2.8, lights: 2, orders: 1, hood: true, splay: 0.2 }); }
  const copt = { H: clH - F, t: tc, strings: [13.0, 22.0], intStrings: [10.0, 12.7], openings: co, cornice: true, ends: false, top: true, int: 'ashlar', sill: 'marble_w' };
  m.add(W([xt, nS + tc], [xe, nS + tc], F, copt));
  m.add(W([xe, nN - tc], [xt, nN - tc], F, { ...copt, openings: co.map((q) => ({ ...q, x: (xe - xt) - q.x })) }));
  for (let i = 0; i < bays; i++) {
    m.add(blindArcade(bay - 1.3, { h: 2.3, bench: 0, bay: 0.86, proj: 0.13 }), T(xt + bay * i + 0.65, F + 10.2, nN));
    m.add(blindArcade(bay - 1.3, { h: 2.3, bench: 0, bay: 0.86, proj: 0.13 }), X(T(xt + bay * (i + 1) - 0.65, F + 10.2, nS), RY(PI)));
  }
  // ── piers, vault shafts, vaults
  for (let k = 0; k <= bays; k++) for (const s of [-1, 1]) {
    const x = xt + bay * k, z = zc + s * (4.5 + tc / 2);
    m.add(pier({ R: 0.62, h: 5.6, rs: 0.17 }), T(x, F, z));
    m.add(colonnette({ r: 0.14, h: 10.0, seg: 10, base: false, plinth: false, abacus: 'oct' }), T(x, F + 5.6, zc + s * 4.42));
    m.add(colonnette({ r: 0.12, h: 7.4, seg: 10, abacus: 'oct' }), T(x, F, s > 0 ? zs - ta - 0.1 + 0.2 : zn + ta - 0.1));
  }
  for (let i = 0; i < bays; i++) {
    const xc = xt + bay * (i + 0.5);
    m.add(vaultBay({ w: bay, d: 9, hs: 15.6, rise: 5.2, sharp: 0.88, ribW: 0.3, ribD: 0.36, seg: 12, ribs: { e: true, w: i === 0, n: true, s: true }, bossMat: 'gold' }), T(xc, F, zc));
    for (const s of [-1, 1]) m.add(vaultBay({ w: bay, d: 3.9, hs: 7.4, rise: 3.0, ribW: 0.22, ribD: 0.26, seg: 8, ribs: { e: true, w: i === 0, n: true, s: true } }), T(xc, F, zc + s * (4.5 + tc + 1.95)));
  }
  // ── east end: flat ends to the aisles, a three-sided apse to the nave
  m.add(W([xe, zs], [xe, nS + tc], 0, { H: aisleH, t: ta, plinth: { h: 1.6, p: 0.3 }, strings: [F - 0.2], cornice: true, ends: true, int: 'ashlar' }));
  m.add(W([xe, nN - tc], [xe, zn], 0, { H: aisleH, t: ta, plinth: { h: 1.6, p: 0.3 }, strings: [F - 0.2], cornice: true, ends: true, int: 'ashlar' }));
  const A = [[xe, nS + tc], [xe + 5.0, zc + 2.7], [xe + 5.0, zc - 2.7], [xe, nN - tc]];
  for (let i = 0; i < 3; i++) {
    const p = A[i], q = A[i + 1], L = span([p[0], 0, p[1]], [q[0], 0, q[1]]);
    m.add(W(p, q, 0, { H: clH, t: 1.3, plinth: { h: 1.6, p: 0.3 }, strings: [F - 0.2, F + 3.6], intStrings: [F + 3.6], cornice: true, ends: true, int: 'ashlar',
      openings: [{ x: L / 2, w: 2.3, y0: F + 4.0, ys: F + 14.6, r: 2.6, lights: 2, glass: 'stained', orders: 2, hood: true, splay: 0.2 }] }));
  }
  for (const c of [A[1], A[2]]) { const dx = c[0] - (xe + 1), dz = c[1] - zc, l = Math.hypot(dx, dz); m.add(buttress({ w: 1.3, d: 2.0, h: clH - 1.5, stages: 4, plinth: { h: 1.6, p: 0.3 }, pinnacle: { s: 0.8, h: 5.5, sink: 0.6 } }), X(T(c[0], 0, c[1]), RY(Math.atan2(dx, dz)))); }
  const Ai = [[xe, nS], [xe + 4.1, zc + 2.1], [xe + 4.1, zc - 2.1], [xe, nN]], K = [xe + 0.9, F + 20.8, zc];
  for (let i = 0; i < 3; i++) {
    const p = Ai[i], q = Ai[i + 1], L = span([p[0], 0, p[1]], [q[0], 0, q[1]]), r = L * 0.95, sc = 4.6 / archRise(L, r);
    const pts = archPts(L, r, 8).map((a) => { const u = (a[0] + L / 2) / L; return [p[0] + (q[0] - p[0]) * u, F + 15.6 + a[1] * sc, p[1] + (q[1] - p[1]) * u]; });
    m.grid('plaster', pts.length - 1, 6, (u, v) => { const a = pts[Math.min(pts.length - 1, Math.round(u * (pts.length - 1)))]; return [a[0] + (K[0] - a[0]) * v, a[1] + (K[1] - a[1]) * v + Math.sin(v * PI) * 0.3, a[2] + (K[2] - a[2]) * v]; }, { crease: 50, flip: true, uvf: (u, v) => [u * L, v * 5] });
  }
  { const sh = 0.88, R0 = archRise(2, 2 * sh), f = (u, v) => { const t = u * 2 - 1, y = F + 15.6 + 5.2 * archY(2, 2 * sh, t) / R0; return [xe + (K[0] - xe) * v, y + (K[1] - y) * v, zc + t * 4.5 * (1 - v)]; };
    m.grid('plaster', 16, 4, f, { crease: 60, uvf: (u, v) => [u * 9, v * 2] }); m.grid('plaster', 16, 4, f, { crease: 60, flip: true, uvf: (u, v) => [u * 9, v * 2] }); }
  const rp = PR.rib(0.26, 0.32);
  for (const c of Ai) { const pts = []; for (let k = 0; k <= 10; k++) { const v = k / 10; pts.push([c[0] + (K[0] - c[0]) * v, F + 15.6 + 5.2 * Math.sin(v * PI / 2) ** 0.9, c[1] + (K[2] - c[1]) * v]); } m.sweep('trim', rp, polyFrames(pts, { up: [0, -1, 0] }).map((f) => ({ ...f, b: [0, -1, 0] })), { closed: true }); }
  for (const c of [Ai[1], Ai[2]]) m.add(colonnette({ r: 0.14, h: 15.6, seg: 10, abacus: 'oct' }), T(c[0] - 0.1, F, c[1] * 0.999 + (c[1] > zc ? -0.08 : 0.08)));

  // ── buttresses and flyers along both flanks
  for (let k = 0; k <= bays; k++) for (const s of [-1, 1]) {
    const x = xt + bay * k, zf = s > 0 ? zs : zn;
    m.add(buttress({ w: 1.35, d: 2.5, h: F + 15.5, stages: 4, taper: 0.12, plinth: { h: 1.6, p: 0.3 }, pinnacle: { s: 0.85, h: 6.2, sink: 0.7 } }), X(T(x, 0, zf), RY(s > 0 ? 0 : PI)));
    // flying buttress: arched below, straight above
    const d0 = 0, d1 = Math.abs(zf - (zc + s * 5.5)) + 1.3, yw = F + 18.0, yp = F + 14.6, fl = [[d0, yw + 1.5], [d1, yp + 1.2], [d1, yp - 0.4]];
    for (let i = 1; i <= 8; i++) { const a = i / 8 * PI / 2; fl.push([d1 - d1 * Math.sin(a), yp - 0.4 + (yw - 1.6 - yp + 0.4) * (1 - Math.cos(a))]); }
    const fm = new Mesh().extrude('ashlar', fl, [], -0.3, 0.3, {});
    fm.sweep('trim', PR.coping(0.76, 0.2), polyFrames([[d0 - 0.1, yw + 1.48, 0], [d1 + 0.1, yp + 1.18, 0]]), { closed: true, caps: true });
    m.add(fm, X(T(x, 0, zc + s * 5.5), RY(s > 0 ? -PI / 2 : PI / 2)));
  }

  // ── west front: twin towers, the portal, the rose
  const TH = F + 34;
  const front = W([xw, zc - 4], [xw, zc + 4], 0, { H: F + 26, t: ta, gable: 4.6, strings: [F - 0.2, F + 9.6, F + 21.5], intStrings: [F + 9.6], plinth: { h: 1.6, p: 0.3 }, ends: false, int: 'ashlar',
    openings: [{ x: 4, w: 3.6, y0: F, ys: F + 4.4, r: 3.5, orders: 5, step: 0.19, kind: 'door' }, { x: 4, w: 7.0, y0: F + 11.2, round: true, orders: 2, step: 0.16, glass: 'stained_rose' }] });
  m.add(front); m.add(finial(1.5), T(xw + 0.8, F + 30.7, zc));
  for (const s of [-1, 1]) {
    const z0 = s > 0 ? zc + 4 : zn, z1 = z0 + 7, tw = new Mesh();
    const lan = (x, y0, ys, w = 1.3) => ({ x, w, y0, ys, r: w * 1.2, kind: 'niche', depth: 0.45, orders: 2 });
    const bel = (x) => ({ x, w: 2.6, y0: F + 24.5, ys: F + 29.5, r: 2.7, lights: 2, glass: null, orders: 2, hood: true });
    const face = (a, b, ext) => W(a, b, 0, { H: TH, t: 1.4, plinth: ext ? { h: 1.6, p: 0.3 } : null, strings: [F - 0.2, F + 9.6, F + 21.5, F + 23.6], ends: true, cornice: 1.2,
      openings: ext ? [lan(3.5, F + 1.5, F + 6.2, 1.5), lan(2.2, F + 11.5, F + 18.4, 1.1), lan(4.8, F + 11.5, F + 18.4, 1.1), bel(3.5)] : [bel(3.5)] });
    tw.add(face([xw, z0], [xw, z1], true));                                   // west
    tw.add(face([xt, z1], [xt, z0], false));                                  // east
    tw.add(face(s > 0 ? [xw, z1] : [xt, z1], s > 0 ? [xt, z1] : [xw, z1], s > 0));        // +z side
    tw.add(face(s > 0 ? [xt, z0] : [xw, z0], s > 0 ? [xw, z0] : [xt, z0], s < 0));        // −z side
    tw.box('dark', [xw + 1.3, F + 23, z0 + 1.3], [xt - 1.3, TH - 0.5, z1 - 1.3], {});
    tw.quad('lead', [xw, TH, z1], [xt, TH, z1], [xt, TH, z0], [xw, TH, z0]);
    // angle buttresses
    for (const [bx, bz, a] of [[xw, z0 + 0.7, -PI / 2], [xw, z1 - 0.7, -PI / 2], [xw + 0.7, s > 0 ? z1 : z0, s > 0 ? 0 : PI], [xt - 0.7, s > 0 ? z1 : z0, s > 0 ? 0 : PI]])
      tw.add(buttress({ w: 1.25, d: 1.7, h: TH - 3, stages: 5, taper: 0.13, plinth: { h: 1.6, p: 0.3 } }), X(T(bx, 0, bz), RY(a)));
    // parapet, corner pinnacles, spire
    const c = [[xw, z0], [xt, z0], [xt, z1], [xw, z1]];
    for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; tw.add(balustrade(7, { h: 1.3 }), X(along([a[0], TH, a[1]], [b[0], 0, b[1]]), T(0, 0, 0.2))); tw.add(pinnacle({ s: 1.0, h: 7.5 }), T(a[0] + (a[0] === xw ? 0.4 : -0.4), TH - 0.4, a[1] + (a[1] === z0 ? 0.4 : -0.4))); }
    tw.add(spire({ R: 3.0, h: 17 }), T((xw + xt) / 2, TH, (z0 + z1) / 2));
    m.add(tw);
  }
  // inner faces of the towers toward the narthex, and the arch into the nave
  for (const s of [-1, 1]) m.add(W(s > 0 ? [xt, zc + 4] : [xw + ta, zc - 4], s > 0 ? [xw + ta, zc + 4] : [xt, zc - 4], F, { H: 22, t: 0.3, ends: false, top: false, intFace: false, strings: [9.6] }));
  m.add(vaultBay({ w: xt - xw - ta, d: 8, hs: 15.6, rise: 5.0, ribs: { w: true, e: true, n: true, s: true } }), T((xw + ta + xt) / 2, F, zc));
  // end walls of the aisles against the towers are the towers' east faces; close the clerestory to the towers
  for (const s of [-1, 1]) m.add(W(s > 0 ? [xt, nS] : [xt, zc - 4], s > 0 ? [xt, zc + 4] : [xt, nN], F + 4, { H: 18.5, t: 0.4, ends: false, top: false, intFace: false }));

  // ── roofs
  m.add(gableRoof({ L: xe - xw - ta + 1.2, W: 9 + 2 * tc, pitch: 56, over: 0.3, under: null }), T(xw + ta - 0.2, clH, zc));
  const rh = (4.5 + tc) * Math.tan(56 * PI / 180), E = [[xe + 0.5, nS + tc + 0.3], [xe + 5.5, zc + 3.1], [xe + 5.5, zc - 3.1], [xe + 0.5, nN - tc - 0.3]], top = [xe + 1.0, clH + rh, zc];
  for (let i = 0; i < 3; i++) m.tri('slate', [E[i][0], clH - 0.2, E[i][1]], [E[i + 1][0], clH - 0.2, E[i + 1][1]], top, { uv: [[0, 0], [6, 0], [3, 10]] });
  for (const s of [-1, 1]) { const zo = s > 0 ? zs + 0.3 : zn - 0.3, zi = zc + s * (4.5 + tc); m.quad('lead', ...(s > 0 ? [[xt, aisleH - 0.1, zo], [xe + 0.2, aisleH - 0.1, zo], [xe + 0.2, F + 12.9, zi], [xt, F + 12.9, zi]] : [[xe + 0.2, aisleH - 0.1, zo], [xt, aisleH - 0.1, zo], [xt, F + 12.9, zi], [xe + 0.2, F + 12.9, zi]])); }
  m.add(spire({ R: 1.5, h: 21 }), T(xt + bay * 3.5, clH + rh - 1.2, zc));

  // ── floor, dais, throne
  paved(m, 'marble_chk', [[xw + ta, zc - 4], [xw + ta, zc + 4], [xt, zc + 4], [xt, zs - ta], [xe, zs - ta], [xe, nS], [xe + 4.1, zc + 2.1], [xe + 4.1, zc - 2.1], [xe, nN], [xe, zn + ta], [xt, zn + ta], [xt, zc - 4]], F + 0.0);
  for (let i = 0; i < 5; i++) m.box('marble_w', [xe - 5.6 + i * 0.42, F + i * 0.17, nN + 0.02 + i * 0.35], [xe + 4.2, F + (i + 1) * 0.17, nS - 0.02 - i * 0.35], { skip: 'y' });
  m.anchor('throne', [xe + 1.2, F + 0.85, zc], { dir: [-1, 0, 0] });
  // only two fires by the throne: the floor before the dais is left to the light of the rose
  for (const s of [-1, 1]) m.anchor('brazier', [xe - 0.9, F + 0.85, zc + s * 3.3], { kind: 'basket' });
  for (let k = 1; k < bays; k++) for (const s of [-1, 1]) {
    const x = xt + bay * k;
    if (k === 2 || k === 4) m.anchor('statue', [x, F, zc + s * 3.45], { kind: 'guard', dir: [0, 0, -s] });
    else m.anchor('candlestand', [x, F, zc + s * 3.5], { n: 3 });
    m.anchor('banner', [x, F + 12.5, zc + s * 4.3], { dir: [0, 0, -s], h: 6.0, w: 1.5, mount: 'hang' });
  }
  for (let k = 1; k < bays; k++) for (const s of [-1, 1]) m.anchor('sconce', [xt + bay * k, F + 2.7, s > 0 ? zs - ta - 0.3 : zn + ta + 0.3], { dir: [0, 0, -s] });
  m.anchor('carpet', [xw + ta + 0.6, F + 0.01, zc], { dir: [1, 0, 0], len: xe - 5.8 - (xw + ta + 0.6), w: 2.6 });
  m.anchor('door', [xw + 0.95, F, zc], { w: 3.6, hs: 4.4, r: 3.5, dir: [-1, 0, 0], kind: 'great' });

  // ── the west stair: a broad flight up to the portal between stepped cheek walls
  const n = 34, rise = F / n, tread = 0.31, run = n * tread, xl = xw - 2.2, x0 = xl - run;
  m.add(stairs({ w: 12, n, rise, tread }), T(x0, 0, zc));
  m.box('step', [xl, 0, zc - 6], [xw, F, zc + 6], { skip: 'yX' });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const xa = x0 - 0.6 + i * run / 3, xb = i === 2 ? xw : xa + run / 3 + 0.02, h = (i + 1) * F / 3 + 1.1, za = zc + s * 6, zb = zc + s * 7.5;
      m.box('ashlar', [xa, 0, Math.min(za, zb)], [xb, h, Math.max(za, zb)], { skip: 'y' });
      m.sweep('trim', PR.slabCap(1.7, 0.16), polyFrames([[xa - 0.1, h - 0.02, (za + zb) / 2], [xb + 0.02, h - 0.02, (za + zb) / 2]]), { closed: true, caps: true });
      if (i === 0) m.anchor('statue', [xa + 1.3, h + 0.14, (za + zb) / 2], { kind: 'guard-big', dir: [-1, 0, 0] });
      if (i === 2) m.anchor('brazier', [xa + 1.6, h + 0.14, (za + zb) / 2], { kind: 'bowl' });
    }
  }
  return m;
}
