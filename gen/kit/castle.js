// Military vocabulary: battlements, machicolations, round towers, buttresses, pinnacles, crockets.
import { Mesh, F_UV, F_NOCOL } from '../lib/mesh.js';
import { T, RY, X, basis, RNG } from '../lib/math.js';
import { polyFrames, curveFrames, archFrames, archPts } from '../lib/paths.js';
import * as PR from './profiles.js';
import { wall } from './arch.js';

const TAU = Math.PI * 2;
/** Local-frame matrix that maps an XY-plane shape to the ZY plane (x → +z, z → −x): for extruding side profiles across X. */
export const SIDE = basis([0, 0, 1], [0, 1, 0], [-1, 0, 0]);

/** Give every box-mapped triangle explicit planar UVs from its current position (call on flat geometry before bending it). */
export function bakeBoxUV(m) {
  for (const p of m.parts.values()) for (let t = 0; t < p.n; t++) {
    if (p.F[t] & F_UV) continue;
    const P = p.P, o = t * 9;
    const nx = Math.abs((P[o + 4] - P[o + 1]) * (P[o + 8] - P[o + 2]) - (P[o + 5] - P[o + 2]) * (P[o + 7] - P[o + 1]));
    const ny = Math.abs((P[o + 5] - P[o + 2]) * (P[o + 6] - P[o]) - (P[o + 3] - P[o]) * (P[o + 8] - P[o + 2]));
    const nz = Math.abs((P[o + 3] - P[o]) * (P[o + 7] - P[o + 1]) - (P[o + 4] - P[o + 1]) * (P[o + 6] - P[o]));
    const ax = ny > 1.0 * Math.hypot(nx, nz) ? 1 : nx > nz ? 0 : 2;
    for (let c = 0; c < 3; c++) {
      const x = P[o + c * 3], y = P[o + c * 3 + 1], z = P[o + c * 3 + 2];
      p.U[t * 6 + c * 2] = ax === 0 ? z : x; p.U[t * 6 + c * 2 + 1] = ax === 1 ? z : y;
    }
    p.F[t] |= F_UV;
  }
  return m;
}

/** Wrap a straight run (x along, z outward) round the Y axis: x → angle = x / R0, z → radius R0 + z. Subdivides first. */
export function bend(m, R0, maxEdge) {
  bakeBoxUV(m);
  m.subdivide(maxEdge ?? Math.min(0.9, R0 * 0.2));
  return m.deform(([x, y, z]) => { const a = x / R0, r = R0 + z; return [r * Math.sin(a), y, r * Math.cos(a)]; });
}

/**
 * Crenellated parapet. Runs along +X from 0 to L, outer face at z = 0 (looking +Z), thickness o.t behind it, base (wall-walk level) at y = 0.
 * o: {t = 0.5, sill = 1.05, merlon = 0.95, mw = 1.5, cw = 0.8, loop (pattern closes on itself), slits = true}
 */
export function battlement(L, o = {}) {
  const m = new Mesh(), pt = o.t ?? 0.5, hs = o.sill ?? 1.05, hm = o.merlon ?? 0.95, mat = o.mat || 'ashlar', trim = o.trim || 'trim', loop = !!o.loop;
  let mw = o.mw ?? 1.5, cw = o.cw ?? 0.8;
  const n = Math.max(1, Math.round((L + (loop ? 0 : cw)) / (mw + cw))), k = L / (n * (mw + cw) - (loop ? 0 : cw)); mw *= k; cw *= k;
  m.box(mat, [0, 0, -pt], [L, hs, 0], { skip: 'y' + (loop || o.ends === false ? 'xX' : '') });
  const cop = PR.coping(pt + 0.1, 0.2), cap = PR.slabCap(pt + 0.08, 0.07);
  for (let i = 0; i < n; i++) {
    const x0 = loop ? i * (mw + cw) + cw / 2 : i * (mw + cw), x1 = x0 + mw, sx = (x0 + x1) / 2;
    if (o.slits !== false && i % 2 === 1 && mw > 1.2)
      m.extrude(mat, [[x0, hs], [x1, hs], [x1, hs + hm], [x0, hs + hm]], [[[sx - 0.045, hs + 0.16], [sx + 0.045, hs + 0.16], [sx + 0.045, hs + hm - 0.2], [sx - 0.045, hs + hm - 0.2]]], -pt, 0, { tint: 'rand' });
    else m.box(mat, [x0, hs, -pt], [x1, hs + hm, 0], { skip: 'y', tint: 'rand' });
    m.sweep(trim, cop, polyFrames([[x0 - 0.04, hs + hm - 0.01, -pt / 2], [x1 + 0.04, hs + hm - 0.01, -pt / 2]]), { closed: true, caps: true, tint: 'rand' });
    const c0 = x1, c1 = loop ? x1 + cw : (i < n - 1 ? x1 + cw : -1);
    if (c1 > 0) m.sweep(trim, cap, polyFrames([[c0 - 0.01, hs - 0.01, -pt / 2], [Math.min(c1, loop ? 1e9 : L) + 0.01, hs - 0.01, -pt / 2]]), { closed: true, caps: true });
  }
  if (loop) m.sweep(trim, cap, polyFrames([[0, hs - 0.01, -pt / 2], [cw / 2 + 0.01, hs - 0.01, -pt / 2]]), { closed: true });
  return m;
}

/**
 * Machicolated corbel table carrying a projecting parapet. Runs along +X from 0 to L; wall face at z = 0; TOP (walk level) at y = 0.
 * o: {p = 0.5 projection, s = 0.95 spacing, cw = 0.3 corbel width, loop}
 */
export function corbelTable(L, o = {}) {
  const m = new Mesh(), p = o.p ?? 0.5, mat = o.mat || 'ashlar', trim = o.trim || 'trim', cw = o.cw ?? 0.3, loop = !!o.loop;
  const n = Math.max(1, Math.round(L / (o.s ?? 0.95))), s = L / n, fh = 0.44, sl = 0.14;
  m.box(mat, [0, -sl, 0], [L, 0, p], { skip: 'zY' + (loop ? 'xX' : '') });
  m.sweep(trim, PR.dripMould(1.2), polyFrames([[L, -0.05, p], [0, -0.05, p]]), { caps: !loop });
  // fascia with a little arch between each pair of corbels (one small polygon per bay)
  const ar = (s - cw) / 2, ap = archPts(2 * ar, ar * 0.62 * 2, 4).map((q) => [q[0], -sl - fh + q[1] * 0.75]);
  const fb = new Mesh().extrude(mat, [[-s / 2, -sl], [-s / 2, -sl - fh], ...ap, [s / 2, -sl - fh], [s / 2, -sl]], [], p - 0.2, p, { back: false });
  for (let i = 0; i < n; i++) m.add(fb, T((i + 0.5) * s, 0, 0));
  // corbels: three quarter-round steps
  const zmax = p - 0.02, st = zmax / 3, cp = new PR.Prof().to(0, -sl - fh + 0.02).to(zmax, -sl - fh + 0.02).to(zmax, -sl - fh - 0.05);
  for (let k = 0, y = -sl - fh - 0.05; k < 3; k++) { const zx = zmax - k * st; cp.arc(zx - st, y, st, 0, -90, 4); y -= st + 0.05; if (k < 2) cp.to(zx - st, y); }
  const corb = new Mesh().extrude(trim, cp.get(), [], -cw / 2, cw / 2, {});
  for (let i = 0; i <= n; i++) { if (loop && i === n) break; m.add(corb, X(T(i * s, 0, 0), SIDE), { tintJitter: 30 }); }
  return m.flag(F_NOCOL);
}

/** A curled leaf hook. Local: grows up +Y and curls toward +X. size ≈ overall height. */
export function crocket(size = 0.3, mat = 'trim') {
  const pts = [[0, 0, 0], [0.1, 0.32, 0], [0.3, 0.62, 0], [0.62, 0.78, 0], [0.9, 0.66, 0], [0.98, 0.42, 0], [0.84, 0.26, 0], [0.7, 0.3, 0]].map((q) => [q[0] * size, q[1] * size, 0]);
  const rad = [0.2, 0.2, 0.19, 0.18, 0.17, 0.19, 0.2, 0.1].map((v) => v * size);
  const fr = curveFrames(pts, { up: [0, 0, 1] }).map((f, i) => ({ p: f.p, n: f.n.map((v) => v * rad[i]), b: f.b.map((v) => v * rad[i] * 1.7) }));
  const circ = []; for (let i = 0; i < 5; i++) circ.push([Math.cos(TAU * i / 5), Math.sin(TAU * i / 5)]);
  return new Mesh().sweep(mat, circ, fr.filter((_, i) => i !== 1 && i !== 6), { closed: true, caps: true, crease: 60 });
}

/** Finial: a knop with four crockets and a bud. Height ≈ h. */
export function finial(h = 0.5, mat = 'trim') {
  const m = new Mesh(), r = h * 0.16;
  m.lathe(mat, [[0, 0], [r * 0.55, 0], [r * 0.5, h * 0.3], [r * 1.1, h * 0.36], [r * 1.25, h * 0.44], [r * 0.7, h * 0.52], [r * 0.45, h * 0.62], [r * 0.9, h * 0.74], [r * 0.95, h * 0.84], [r * 0.5, h * 0.95], [0, h]], { seg: 8 });
  const c = crocket(h * 0.34, mat);
  for (let k = 0; k < 4; k++) m.add(c, X(RY(k * Math.PI / 2 + Math.PI / 4), T(r * 0.4, h * 0.3, 0)));
  return m;
}

/**
 * Pinnacle: panelled square shaft, four gablets, crocketed spirelet, finial. Origin at centre of its base.
 * o: {s = 0.7 (shaft width), h = 4.6 (total height)}
 */
export function pinnacle(o = {}) {
  const s = o.s ?? 0.7, h = o.h ?? 4.6, mat = o.mat || 'trim', m = new Mesh(), a = s / 2;
  const hs = h * 0.36, hg = s * 0.72, hf = Math.min(0.55, h * 0.12);
  m.box(mat, [-a, 0, -a], [a, hs, a], { ch: s * 0.05, skip: 'y' });
  m.sweep(mat, PR.plinthCap(s * 0.1, s * 0.3), polyFrames([[a, 0, a], [-a, 0, a], [-a, 0, -a], [a, 0, -a]], { closed: true }), { loop: true });
  const roll = [[0.05, 0], [0.05, 0.03], [0.0, 0.03], [0, 0]].map((q) => [q[0] * s * 1.4, q[1] * s * 1.4]);
  for (let k = 0; k < 4; k++) {
    const M = X(RY(k * Math.PI / 2), T(0, 0, a));
    // sunk trefoil-ish panel suggested by a thin arch roll on each face
    m.add(new Mesh().sweep(mat, roll, archFrames(s * 0.5, s * 0.52, { ys: hs * 0.62, jamb: hs * 0.5, seg: 5 })), M);
    // gablet
    const g = new Mesh().extrude(mat, [[-a * 1.08, hs], [a * 1.08, hs], [0, hs + hg]], [], -0.06 * s - s * 0.12, s * 0.06, {});
    g.sweep(mat, PR.dripMould(s * 1.1).map(([px, py]) => [py + 0.02 * s, px]).reverse(), polyFrames([[a * 1.12, hs - 0.02, s * 0.06], [0, hs + hg + 0.03, s * 0.06], [-a * 1.12, hs - 0.02, s * 0.06]], { up: [0, 0, 1], right: true }), { caps: true, closed: true });
    m.add(g, M);
  }
  // spirelet
  const y0 = hs + hg * 0.35, y1 = h - hf, b = a * 0.86;
  const ring = (w, y) => [[w, y, w], [-w, y, w], [-w, y, -w], [w, y, -w]];
  m.loft(mat, [ring(b, y0), ring(b * 0.62, y0 + (y1 - y0) * 0.4), ring(0.035 * s + 0.02, y1)], { capEnd: true, crease: 20 });
  const cr = crocket(s * 0.28, mat), nC = Math.max(3, Math.round((y1 - y0) / (s * 0.72)));
  for (let k = 0; k < 4; k++) for (let i = 0; i < nC; i++) {
    const t = (i + 0.6) / (nC + 0.4), w = b + (0.05 * s - b) * t;
    m.add(cr, X(RY(-(k * Math.PI / 2 + Math.PI / 4)), T(w * Math.SQRT2 * 0.98, y0 + (y1 - y0) * t, 0)));
  }
  m.add(finial(hf, mat), T(0, y1 - 0.02, 0));
  return m.flag(F_NOCOL);
}

/**
 * Stepped buttress against a wall. Local: wall face at z = 0, projecting +Z, centred on x = 0, base at y = 0.
 * o: {w = 1.4, d = 2.2, h = 12, stages = 3, plinth: {h,p}, pinnacle: {s,h} | null, taper = 0.24}
 */
export function buttress(o = {}) {
  const w = o.w ?? 1.4, d0 = o.d ?? 2.2, h = o.h ?? 12, n = o.stages ?? 3, mat = o.mat || 'ashlar', trim = o.trim || 'trim', m = new Mesh();
  const tp = o.taper ?? 0.24, ds = [], ys = [];
  for (let k = 0; k < n; k++) ds.push(d0 * (1 - k * tp));
  const run = 1.5, topW = ds[n - 1] * 1.25;
  let free = h - topW; for (let k = 0; k < n - 1; k++) free -= (ds[k] - ds[k + 1]) * run;
  let y = 0; const poly = [[0, 0], [ds[0], 0]];
  for (let k = 0; k < n; k++) {
    y += free * (k === 0 ? 0.42 : (0.58 / (n - 1 || 1)));
    if (n === 1) y = free;
    poly.push([ds[k], y]); ys.push(y);
    if (k < n - 1) { y += (ds[k] - ds[k + 1]) * run; poly.push([ds[k + 1], y]); }
  }
  poly.push([0, h]);
  // o.from: build only what stands above this height (the same buttress, its foot buried in something built round it)
  const from = o.from ?? null, clip = (pl, y0) => { const out = []; for (let i = 0; i < pl.length; i++) { const a = pl[i], b = pl[(i + 1) % pl.length], ia = a[1] >= y0, ib = b[1] >= y0; if (ia) out.push(a); if (ia !== ib) { const t = (y0 - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, y0]); } } return out; };
  m.extrude(mat, from === null ? poly : clip(poly, from), [], -w / 2, w / 2, { back: true });
  m.transform(SIDE);
  const wrap = (yy, dd) => polyFrames([[w / 2, yy, 0], [w / 2, yy, dd], [-w / 2, yy, dd], [-w / 2, yy, 0]]);
  for (let k = 0; k < n; k++) if (from === null || ys[k] - 0.08 > from) m.sweep(trim, PR.dripMould(1.3), wrap(ys[k] - 0.02, ds[k]));
  if (o.plinth && (from === null || from <= 0)) {
    const { h: ph, p } = o.plinth, ch = Math.min(0.3, ph * 0.5);
    m.box(mat, [-w / 2 - p, 0, 0], [w / 2 + p, ph - ch, d0 + p], { skip: 'yz' });
    m.sweep(trim, PR.plinthCap(p, ch), wrap(ph - ch, d0));
  }
  if (o.pinnacle) m.add(pinnacle(o.pinnacle), T(0, h - (o.pinnacle.sink ?? 0.4), Math.max(ds[n - 1] * 0.5, (o.pinnacle.s ?? 0.7) / 2)));
  return m;
}

/** Conical roof with a bell-cast eave, slated, lead finial and iron vane. Origin at the centre of the eave plane. */
export function coneRoof(R, h, o = {}) {
  const m = new Mesh(), ov = o.over ?? 0.35, n = o.seg ?? 32;
  const prof = [[R + ov, -0.1], [R + ov, 0], [R + ov * 0.2, ov * 0.55], [R * 0.72, h * 0.3], [R * 0.4, h * 0.62], [R * 0.13, h * 0.9], [0.09, h]];
  m.lathe('slate', prof, { seg: n, swapUV: false, uvR: R, crease: 50 });
  m.lathe('oak', [[0, -0.1], [R + ov, -0.1]], { seg: n });                       // boarded soffit
  m.lathe('lead', [[0.09, h - 0.05], [0.16, h], [0.2, h + 0.12], [0.11, h + 0.24], [0.07, h + 0.5], [0.15, h + 0.62], [0.17, h + 0.74], [0.08, h + 0.86], [0.03, h + 1.0], [0, h + 1.0]], { seg: 10 });
  if (o.vane !== false) {
    m.box('iron', [-0.018, h + 0.95, -0.018], [0.018, h + 2.3, 0.018]);
    m.extrude('iron', [[0.04, h + 1.75], [0.75, h + 1.86], [0.55, h + 1.98], [0.78, h + 2.1], [0.04, h + 2.18]], [], -0.008, 0.008, {});
  }
  return m;
}

/**
 * Round tower. Origin on the axis at the base. Angles in degrees: 0° faces +Z, 90° faces +X.
 * o: {
 *   R, H, t = 1.6, batter: {h, d} (flared base), plinth, strings: [y…],
 *   openings: [{a (deg), w, y0, ys, r, kind, splay, lights, glass, orders…}],
 *   top: 'machicolated' | 'battlement' | 'plain',  parapet opts,  roof: {h, inset = 0.25, drum = 1.6} | null,
 *   a0, a1 (deg): build only this arc of the wall (for towers engaged in a curtain) — default full circle
 * }
 */
export function tower(o) {
  const { R, H } = o, t = o.t ?? 1.6, m = new Mesh(), full = o.a0 === undefined;
  const A0 = (o.a0 ?? 0) * Math.PI / 180, A1 = (o.a1 ?? 360) * Math.PI / 180, L = (A1 - A0) * R;
  const ops = (o.openings || []).map((q) => { let a = q.a * Math.PI / 180 - A0; while (a < 0) a += TAU; return { ...q, x: a * R }; });
  const w = wall({ L, H, t, openings: ops, strings: o.strings, ends: !full, top: false, ext: o.ext, int: o.int, stringScale: 1.2 });
  bend(w, R);
  m.add(w, RY(A0));
  if (o.batter) {
    const { h, d } = o.batter;
    m.lathe(o.ext || 'ashlar', [[R + d, -0.5], [R + d, 0], [R + d * 0.45, h * 0.45], [R + 0.1, h * 0.9], [R + 0.1, h]], { seg: Math.round(R * 6), a0: A0, a1: A1, swapUV: false, uvR: R, crease: 30 });
    m.lathe(o.trim || 'trim', PR.stringCourse(1.3).map((q) => [R + 0.08 + q[0], h + q[1]]), { seg: Math.round(R * 6), a0: A0, a1: A1 });
  }
  let topY = H;
  if (o.top === 'machicolated' || o.top === undefined) {
    const p = o.proj ?? 0.55;
    m.add(bend(corbelTable(TAU * R, { p, loop: true }), R), T(0, H, 0));
    m.add(bend(battlement(TAU * (R + p), { loop: true, ...(o.parapet || {}) }), R + p), T(0, H, 0));
    m.lathe('flag', [[R + p - 0.3, H], [0, H]], { seg: Math.round(R * 6), swapUV: false, uv: 'box' });
  } else if (o.top === 'battlement') {
    m.add(bend(battlement(TAU * R, { loop: true, ...(o.parapet || {}) }), R), T(0, H, 0));
    m.lathe('flag', [[R - 0.3, H], [0, H]], { seg: Math.round(R * 6), uv: 'box' });
  } else {
    m.lathe(o.trim || 'trim', PR.cornice(1.2).map((q) => [R + q[0], H - 0.43 + q[1]]), { seg: Math.round(R * 6) });
    m.lathe('flag', [[R + 0.2, H], [0, H]], { seg: Math.round(R * 6), uv: 'box' });
  }
  if (o.roof) {
    const inset = o.roof.inset ?? (o.top === 'plain' ? -0.1 : 0.9), drum = o.roof.drum ?? (o.top === 'plain' ? 0 : 1.9), rr = R - inset;
    if (drum > 0) {
      m.lathe(o.ext || 'ashlar', [[rr, topY], [rr, topY + drum]], { seg: Math.round(R * 6), swapUV: false, uvR: rr });
      m.lathe(o.trim || 'trim', PR.cornice(0.8).map((q) => [rr + q[0], topY + drum - 0.29 + q[1]]), { seg: Math.round(R * 6) });
    }
    m.add(coneRoof(rr + 0.12, o.roof.h ?? R * 2.3), T(0, topY + drum, 0));
  }
  return m;
}
