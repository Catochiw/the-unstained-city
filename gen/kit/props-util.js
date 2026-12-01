// Shared helpers for the prop generators: bars and tubes along curves, scrolls, turned-profile pieces,
// nails, timber with grain-aligned UVs, thin cloth solids, lumpy mounds.
import { Mesh, F_UV } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, len, norm, basis, xf, RNG, TAU, PI, T, X, RX, RY } from '../lib/math.js';

export const circ = (n, r = 1, a0 = 0) => Array.from({ length: n }, (_, i) => [Math.cos(a0 + i / n * TAU) * r, Math.sin(a0 + i / n * TAU) * r]);
export const rectP = (w, h, ch = 0) => (ch > 0
  ? [[-w / 2 + ch, -h / 2], [w / 2 - ch, -h / 2], [w / 2, -h / 2 + ch], [w / 2, h / 2 - ch], [w / 2 - ch, h / 2], [-w / 2 + ch, h / 2], [-w / 2, h / 2 - ch], [-w / 2, -h / 2 + ch]]
  : [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]);

/** Rotation-minimising frames along a 3-D polyline ({p,n,b,t,u}, n × b = t). o.closed, o.up, o.n0 (first normal). */
export function rmFrames(pts, o = {}) {
  const n = pts.length, closed = !!o.closed;
  const tan = (i) => norm(sub(pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]));
  let t = tan(0), r;
  if (o.n0) r = norm(sub(o.n0, mul(t, dot(o.n0, t))));
  else { let up = o.up || [0, 1, 0]; if (Math.abs(dot(up, t)) > 0.95) up = Math.abs(t[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]; r = norm(cross(up, t)); }
  const step = (p0, p1, t0, t1, r0) => {
    const v1 = sub(p1, p0), c1 = dot(v1, v1); if (c1 < 1e-18) return r0;
    const rL = sub(r0, mul(v1, 2 / c1 * dot(v1, r0))), tL = sub(t0, mul(v1, 2 / c1 * dot(v1, t0)));
    const v2 = sub(t1, tL), c2 = dot(v2, v2);
    const r1 = c2 > 1e-18 ? sub(rL, mul(v2, 2 / c2 * dot(v2, rL))) : rL;
    return norm(sub(r1, mul(t1, dot(r1, t1))));
  };
  const out = []; let u = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) { const t1 = tan(i); r = step(pts[i - 1], pts[i], t, t1, r); t = t1; u += len(sub(pts[i], pts[i - 1])); }
    out.push({ p: pts[i], n: r, b: cross(t, r), t, u });
  }
  if (closed) { // spread the closing twist over the loop so the seam matches
    const t0 = out[0].t, rEnd = step(pts[n - 1], pts[0], t, t0, r), r0 = out[0].n;
    const a = Math.atan2(dot(cross(rEnd, r0), t0), dot(rEnd, r0));
    for (let i = 0; i < n; i++) { const ph = a * i / n, c = Math.cos(ph), s = Math.sin(ph), f = out[i]; const nn = add(mul(f.n, c), mul(f.b, s)), bb = add(mul(f.n, -s), mul(f.b, c)); f.n = nn; f.b = bb; }
  }
  return out;
}

/** Frames for a curve lying in a plane with normal nrm: b = nrm, n = in-plane perpendicular. */
export function planarFrames(pts, nrm, closed = false) {
  const n = pts.length, out = [], b = norm(nrm); let u = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], c = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const t = norm(sub(c, a)); if (i > 0) u += len(sub(pts[i], pts[i - 1]));
    out.push({ p: pts[i], n: norm(cross(b, t)), b, t, u });
  }
  return out;
}

/** Matrix taking +Y to direction d (origin o). */
export function alignY(d, o = [0, 0, 0]) {
  const y = norm(d), ref = Math.abs(y[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0], x = norm(cross(ref, y)), z = cross(x, y);
  return basis(x, y, z, o);
}
/** Matrix with +Y along (b − a), origin a — for placing unit-length members built along Y. */
export const along = (a, b) => alignY(sub(b, a), a);

const val = (f, t) => (typeof f === 'function' ? f(t) : f);

/** Round bar along a polyline. r may be a function of t ∈ 0..1. o: seg (sides), closed, caps, frames, plane, up, n0, opt (mesh options). */
export function tube(m, mat, pts, r, o = {}) {
  const seg = o.seg ?? 8, closed = !!o.closed;
  const base = o.frames || (o.plane ? planarFrames(pts, o.plane, closed) : rmFrames(pts, { closed, up: o.up, n0: o.n0 }));
  const N = base.length, fr = base.map((f, i) => { const k = val(r, N > 1 ? i / (N - 1) : 0); return { p: f.p, n: mul(f.n, k), b: mul(f.b, k), u: f.u }; });
  m.sweep(mat, circ(seg), fr, { closed: true, loop: closed, caps: !closed && o.caps !== false, vs: val(r, 0.5), crease: 50, ...(o.opt || {}) });
  return m;
}

/**
 * Rectangular bar w (along frame n) × h (along frame b) following a polyline. w, h may be functions of t (taper).
 * o: sit (profile sits on the path: b from 0..h), ch (chamfer, constant sizes only), twist (rad per metre), closed, caps, frames, plane, up, n0, opt.
 */
export function bar(m, mat, pts, w, h, o = {}) {
  const closed = !!o.closed;
  const base = o.frames || (o.plane ? planarFrames(pts, o.plane, closed) : rmFrames(pts, { closed, up: o.up, n0: o.n0 }));
  const N = base.length, fn = typeof w === 'function' || typeof h === 'function';
  const fr = base.map((f, i) => {
    const t = N > 1 ? i / (N - 1) : 0, ww = fn ? val(w, t) : 1, hh = fn ? val(h, t) : 1;
    let n = f.n, b = f.b;
    if (o.twist) { const a = typeof o.twist === 'function' ? o.twist(f.u) : o.twist * f.u, c = Math.cos(a), s = Math.sin(a); n = add(mul(f.n, c), mul(f.b, s)); b = add(mul(f.n, -s), mul(f.b, c)); }
    return { p: f.p, n: mul(n, ww), b: mul(b, hh), u: f.u };
  });
  let prof = fn ? rectP(1, 1) : rectP(w, h, o.ch || 0);
  if (o.sit) { const dy = fn ? 0.5 : h / 2; prof = prof.map((q) => [q[0], q[1] + dy]); }
  m.sweep(mat, prof, fr, { closed: true, loop: closed, caps: !closed && o.caps !== false, vs: fn ? (val(w, 0.5) + val(h, 0.5)) / 2 : 1, ...(o.opt || {}) });
  return m;
}

/**
 * 2-D scroll by curvature integration: leaves (0,0) at heading a0, runs a stem (bending by `bend` rad over its length),
 * then winds a spiral whose radius shrinks r0 → r1 over `turns` turns. dir = +1 curls left (CCW), −1 right.
 */
export function scroll2(o = {}) {
  const { stem = 0.2, r0 = 0.08, r1 = 0.02, turns = 1.25, dir = 1, step = 0.015, bend = 0, da = 0.32 } = o;
  const pts = [[0, 0]]; let x = 0, y = 0, th = o.a0 || 0;
  const nS = stem > 0 ? Math.max(1, Math.ceil(stem / step)) : 0;
  for (let i = 0; i < nS; i++) { th += bend / nS / 2; x += Math.cos(th) * stem / nS; y += Math.sin(th) * stem / nS; th += bend / nS / 2; pts.push([x, y]); }
  const Phi = turns * TAU, nA = Math.ceil(Phi / da), d = Phi / nA;
  for (let i = 0; i < nA; i++) {
    const r = r0 + (r1 - r0) * (i + 0.5) / nA, ch = 2 * r * Math.sin(d / 2);
    x += Math.cos(th + dir * d / 2) * ch; y += Math.sin(th + dir * d / 2) * ch; th += dir * d; pts.push([x, y]);
  }
  return pts;
}
/** Symmetric C-scroll centred on the origin, back along X, both ends curling toward +Y. */
export function cScroll(o = {}) {
  const half = scroll2({ ...o, stem: (o.len ?? 0.3) / 2, dir: 1, a0: 0 });
  return half.slice(1).reverse().map((q) => [-q[0], q[1]]).concat(half);
}
export const to3 = (pts2, M) => pts2.map((q) => xf(M, [q[0], q[1], 0]));

/** Quarter-ellipse between A and B ([r,y]); convex bulges toward larger r, otherwise it is a cove. Includes both ends. */
export function qarc(A, B, convex = true, n = 4) {
  const C = convex ? [Math.max(A[0], B[0]), A[0] < B[0] ? A[1] : B[1]] : [Math.min(A[0], B[0]), A[0] > B[0] ? A[1] : B[1]];
  const O = [A[0] + B[0] - C[0], A[1] + B[1] - C[1]], out = [];
  for (let i = 0; i <= n; i++) { const t = i / n * PI / 2, c = Math.cos(t), s = Math.sin(t); out.push([O[0] + (A[0] - O[0]) * c + (B[0] - O[0]) * s, O[1] + (A[1] - O[1]) * c + (B[1] - O[1]) * s]); }
  return out;
}
/** Half-round bead on a vertical run at radius r from y0 to y1, standing out by `bulge`. */
export function bead(r, y0, y1, bulge, n = 5) {
  const out = [], yc = (y0 + y1) / 2, hh = (y1 - y0) / 2;
  for (let i = 0; i <= n; i++) { const t = i / n * PI; out.push([r + bulge * Math.sin(t), yc - hh * Math.cos(t)]); }
  return out;
}
/** Concatenate profile runs, dropping repeated points. */
export function P(...runs) {
  const out = [];
  for (const run of runs) for (const q of (typeof run[0] === 'number' ? [run] : run)) { const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 1e-6) out.push(q); }
  return out;
}

/** Torus about the Y axis at the origin: major R, minor r. */
export function ring(m, mat, R, r, o = {}) {
  m.lathe(mat, circ(o.sides ?? 6, r).map((q) => [q[0] + R, q[1]]), { closed: true, seg: o.seg ?? 16, crease: 60, ...(o.opt || {}) });
  return m;
}
/** A ring as its own mesh, centred on `c`, lying in the plane perpendicular to `axis`. */
export function ringAt(mat, c, axis, R, r, o = {}) { return new Mesh().add(ring(new Mesh(), mat, R, r, o), alignY(axis, c)); }

/** Forged nail head: four-sided pyramid of width w, height h on a surface point p with outward normal d. o.rot (rad). */
export function nail(m, mat, p, d, w = 0.022, h = 0.012, o = {}) {
  const M = alignY(d, p), a0 = o.rot ?? PI / 4, q = [], top = xf(M, [0, h, 0]), st = { tint: o.tint, crease: 0, noCollide: true };
  for (let i = 0; i < 4; i++) { const a = a0 + i * PI / 2; q.push(xf(M, [Math.cos(a) * w * 0.707, 0, Math.sin(a) * w * 0.707])); }
  for (let i = 0; i < 4; i++) m.tri(mat, q[(i + 1) % 4], q[i], top, st);
  return m;
}
/** Domed rivet. */
export function rivet(m, mat, p, d, r = 0.012, h = 0.007, seg = 6) {
  m.add(new Mesh().lathe(mat, [[r, 0], [r * 0.82, h * 0.6], [r * 0.45, h * 0.93], [0, h]], { seg, noCollide: true }), alignY(d, p));
  return m;
}

/** Give every triangle of a mesh UVs with u along `axis` (timber grain). Call on a piece before placing it. */
export function grain(mesh, axis = [0, 1, 0]) {
  const ax = norm(axis), e1 = norm(cross(Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], ax)), e2 = cross(ax, e1);
  for (const p of mesh.parts.values()) for (let t = 0; t < p.n; t++) {
    const o = t * 9, P9 = p.P;
    const nx = (P9[o + 4] - P9[o + 1]) * (P9[o + 8] - P9[o + 2]) - (P9[o + 5] - P9[o + 2]) * (P9[o + 7] - P9[o + 1]);
    const ny = (P9[o + 5] - P9[o + 2]) * (P9[o + 6] - P9[o]) - (P9[o + 3] - P9[o]) * (P9[o + 8] - P9[o + 2]);
    const nz = (P9[o + 3] - P9[o]) * (P9[o + 7] - P9[o + 1]) - (P9[o + 4] - P9[o + 1]) * (P9[o + 6] - P9[o]);
    const nn = norm([nx, ny, nz]); let w = cross(ax, nn); const end = len(w) < 0.35; w = end ? e2 : norm(w);
    for (let c = 0; c < 3; c++) {
      const q = [P9[o + c * 3], P9[o + c * 3 + 1], P9[o + c * 3 + 2]];
      p.U[t * 6 + c * 2] = end ? dot(q, e1) : dot(q, ax); p.U[t * 6 + c * 2 + 1] = dot(q, w);
    }
    p.F[t] |= F_UV;
  }
  return mesh;
}
/** A squared timber from corner a to corner b with eased edges, per-piece tint and grain along `axis` ('x'|'y'|'z'). */
export function wood(mat, a, b, axis = 'x', o = {}) {
  const ext = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])], ch = o.ch ?? Math.min(0.006, Math.min(...ext) * 0.2);
  const m = new Mesh().box(mat, a, b, { ch, tint: o.tint ?? 'rand', skip: o.skip });
  return grain(m, axis === 'x' ? [1, 0, 0] : axis === 'y' ? [0, 1, 0] : [0, 0, 1]);
}
/** Timber of section w × h running from p0 to p1 (any direction), grain along it. o.ch chamfer, o.up section orientation. */
export function beam(m, mat, p0, p1, w, h, o = {}) {
  return bar(m, mat, [p0, p1], w, h, { ch: o.ch ?? Math.min(0.006, Math.min(w, h) * 0.2), up: o.up, n0: o.n0, opt: { tint: o.tint ?? 'rand', ...(o.opt || {}) } });
}
/** Round wooden peg head standing proud of a surface. */
export function peg(m, mat, p, d, r = 0.011, h = 0.006) {
  m.add(new Mesh().lathe(mat, [[r, 0], [r, h * 0.6], [r * 0.7, h], [0, h]], { seg: 6, tint: 'rand', noCollide: true }), alignY(d, p));
  return m;
}

/**
 * Thin two-sided solid from a parametric surface f(u,v) (u,v in 0..1): front, back and rim.
 * o.uvf(u,v) → [U,V]; o.th thickness; mesh options in o.opt.
 */
export function sheet(m, mat, nu, nv, f, o = {}) {
  const th = o.th ?? 0.004, pts = [], nrm = [], e = 1e-3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, p = f(u, v);
    const du = sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)), dv = sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e)));
    pts.push(p); nrm.push(norm(cross(du, dv)));
  }
  const w = nu + 1, F = pts.map((p, i) => add(p, mul(nrm[i], th / 2))), B = pts.map((p, i) => sub(p, mul(nrm[i], th / 2)));
  const uv = o.uvf ? (i, j) => o.uvf(i / nu, j / nv) : null, g1 = ++m.gseq, g2 = ++m.gseq, g3 = ++m.gseq, opt = o.opt || {};
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * w + i, b = a + 1, c = b + w, d = a + w;
    const U = uv && [uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1)];
    m.quad(mat, F[a], F[b], F[c], F[d], { ...opt, group: g1, uv: U });
    m.quad(mat, B[d], B[c], B[b], B[a], { ...opt, group: g2, uv: U && [U[3], U[2], U[1], U[0]] });
  }
  const edge = (i0, j0, i1, j1) => { const a = j0 * w + i0, b = j1 * w + i1; const U = uv && [uv(i0, j0), uv(i1, j1), uv(i1, j1), uv(i0, j0)]; m.quad(mat, F[a], B[a], B[b], F[b], { ...opt, group: g3, uv: U }); };
  for (let i = 0; i < nu; i++) { edge(i, 0, i + 1, 0); edge(i + 1, nv, i, nv); }
  for (let j = 0; j < nv; j++) { edge(0, j + 1, 0, j); edge(nu, j, nu, j + 1); }
  return m;
}

/** Lumpy mound sitting on y = 0: coals, hay, loaves, sacks. o: seg, rings, rough, seed, crease, pow, tint, cap. */
export function mound(m, mat, rx, rz, h, o = {}) {
  const seg = o.seg ?? 10, rings = o.rings ?? 4, rg = RNG(o.seed ?? 1), rough = o.rough ?? 0.25, R = [];
  for (let j = 0; j < rings; j++) {
    const a = j / rings * PI / 2, rr = Math.cos(a) ** (o.sq ?? 1), yy = Math.sin(a) ** (o.pow ?? 1);
    R.push(Array.from({ length: seg }, (_, i) => { const t = i / seg * TAU, k = 1 + (rg() - 0.5) * 2 * rough; return [Math.cos(t) * rx * rr * k, j === 0 ? 0 : yy * h * (1 + (rg() - 0.5) * rough), Math.sin(t) * rz * rr * k]; }));
  }
  R.push(Array.from({ length: seg }, () => [0, h, 0]));
  m.loft(mat, R, { crease: o.crease ?? 40, tint: o.tint, capStart: !!o.cap, uv: 'box', ...(o.opt || {}) });
  return m;
}

/** A heap of faceted lumps (coal, rubble, bread…) filling a dome of radius R, height H on y = 0. mats: name or list to pick from. */
export function lumps(m, mats, R, H, n, size, seed, o = {}) {
  const rg = RNG(seed);
  for (let i = 0; i < n; i++) {
    const a = rg() * TAU, s = size * (0.7 + rg() * 0.7); let rho = R * Math.sqrt(rg()) * 0.92; const top = H * (1 - (rho / R) ** 2), y = top * (0.3 + 0.7 * rg());
    if (o.fit) rho = Math.min(rho, Math.max(0, o.fit(y) - s * 0.75));
    const mat = typeof mats === 'string' ? mats : mats[Math.floor(rg() * mats.length)], ph = rg() * TAU, sq = 0.55 + rg() * 0.35, rings = [];
    for (const [rr, yy] of [[0.55, -0.5], [1, -0.08], [0.72, 0.42]]) rings.push(Array.from({ length: 5 }, (_, k) => { const t = ph + k / 5 * TAU, q = rr * (0.8 + rg() * 0.4) * s; return [Math.cos(t) * q, yy * s * sq * (0.85 + rg() * 0.3), Math.sin(t) * q]; }));
    m.add(new Mesh().loft(mat, rings, { capStart: true, capEnd: true, crease: o.crease ?? 0, tint: 'rand', uv: 'box', noCollide: true }), X(T(Math.cos(a) * rho, y, Math.sin(a) * rho), RY(rg() * TAU), RX((rg() - 0.5) * 0.9)));
  }
  return m;
}

/** A board cut to an outline (XY polygon), z0 = hidden face, z1 = show face with eased edges. */
export function boardSolid(mat, poly, z0, z1, bev = 0.004, o = {}) {
  const s = Math.sign(z1 - z0), at = (pl, z) => pl.map((q) => [q[0], q[1], z]);
  return new Mesh().loft(mat, [at(poly, z0), at(poly, z1 - s * bev), at(inset(poly, bev), z1)], { capStart: true, capEnd: true, tint: 'rand', crease: 30, ...o });
}

/** Points of a helix about the Y axis. */
export function helix(r, y0, y1, turns, n, a0 = 0) {
  const out = []; for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + t * turns * TAU; out.push([Math.cos(a) * val(r, t), y0 + (y1 - y0) * t, Math.sin(a) * val(r, t)]); } return out;
}

/** Sweep a moulding profile ([out, up], drawn bottom→top with the exposed side at +out) round a w × d rectangle centred on the origin. */
export function mouldRect(m, mat, w, d, prof, o = {}) {
  const hw = w / 2, hd = d / 2, y = o.y || 0;
  const fr = [[hw, y, hd], [-hw, y, hd], [-hw, y, -hd], [hw, y, -hd]];
  // polyFrames inline (closed, mitred, n = up × t = outward for this winding)
  const frames = fr.map((p, i) => {
    const a = fr[(i + 3) % 4], b = fr[(i + 1) % 4], t0 = norm(sub(p, a)), t1 = norm(sub(b, p)), t = norm(add(t0, t1)), c = dot(t, t0);
    return { p, n: mul(norm(cross([0, 1, 0], t)), 1 / c), b: [0, 1, 0] };
  });
  m.sweep(mat, prof, frames, { loop: true, ...(o.opt || {}) });
  const cap = (q, up) => { const ex = hw + q[0], ez = hd + q[0], yy = y + q[1]; if (up) m.quad(mat, [-ex, yy, ez], [ex, yy, ez], [ex, yy, -ez], [-ex, yy, -ez], o.opt || {}); else m.quad(mat, [-ex, yy, -ez], [ex, yy, -ez], [ex, yy, ez], [-ex, yy, ez], o.opt || {}); };
  if (o.top) cap(prof[prof.length - 1], true);
  if (o.bottom) cap(prof[0], false);
  return m;
}

/** Offset a closed 2-D polygon inward by d (mitred; fine for convex / mildly concave shapes). Input any winding. */
export function inset(poly, d) {
  let s = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a[0] * b[1] - b[0] * a[1]; }
  const sg = s > 0 ? 1 : -1, n = poly.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = poly[(i + n - 1) % n], p = poly[i], b = poly[(i + 1) % n];
    const e0 = [p[0] - a[0], p[1] - a[1]], e1 = [b[0] - p[0], b[1] - p[1]], l0 = Math.hypot(...e0) || 1, l1 = Math.hypot(...e1) || 1;
    const n0 = [-e0[1] / l0 * sg, e0[0] / l0 * sg], n1 = [-e1[1] / l1 * sg, e1[0] / l1 * sg];
    let mx = n0[0] + n1[0], my = n0[1] + n1[1]; const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
    const k = d / Math.max(0.35, mx * n0[0] + my * n0[1]);
    out.push([p[0] + mx * k, p[1] + my * k]);
  }
  return out;
}

/**
 * Outline of an opening whose head is a trefoil (three lobes), for blind panels and pierced tracery.
 * Half-width a, sill y0, springing ys. o.point > 0 sharpens the top lobe. Counter-clockwise, ~n points round the head.
 */
export function trefoilOutline(a, y0, ys, o = {}) {
  const c = a * (o.c ?? 0.5), rho = a - c, e = a * (o.point ?? 0.26), yt = ys + a * (o.rise ?? 0.68), rt = a * (o.rt ?? 0.7), n = o.n ?? 28;
  const cs = [[-c, ys, rho], [c, ys, rho], [e, yt, rt], [-e, yt, rt]]; // two side lobes; top-left arc is centred right of the axis and vice versa
  const O = [0, ys + a * 0.3];
  const R = (ph) => {
    const dx = Math.cos(ph), dy = Math.sin(ph); let best = 0;
    for (let i = 0; i < 4; i++) {
      if (i === 2 && dx > 0) continue; if (i === 3 && dx < 0) continue; // each top arc only serves its own half
      const [cx, cy, r] = cs[i], ox = O[0] - cx, oy = O[1] - cy, bq = ox * dx + oy * dy, cq = ox * ox + oy * oy - r * r, disc = bq * bq - cq;
      if (disc < 0) continue; const t = -bq + Math.sqrt(disc); if (t > best) best = t;
    }
    return best;
  };
  const a0 = Math.atan2(ys - O[1], a), a1 = PI - a0, head = [];
  for (let i = 0; i <= n; i++) { const ph = a0 + (a1 - a0) * i / n, r = R(ph); head.push([O[0] + Math.cos(ph) * r, O[1] + Math.sin(ph) * r]); }
  head[0] = [a, ys]; head[n] = [-a, ys];
  return [[-a, y0], [a, y0], ...head];
}
/** Outline of an n-foil (quatrefoil for n = 4) of overall radius R centred at c. Counter-clockwise. */
export function foilOutline(c, R, nf = 4, o = {}) {
  const k = o.k ?? 0.5, d = R * k, r = R - d, n = o.n ?? nf * 9, rot = o.rot ?? PI / 2, out = [];
  for (let i = 0; i < n; i++) {
    const ph = i / n * TAU, dx = Math.cos(ph), dy = Math.sin(ph); let best = 0;
    for (let j = 0; j < nf; j++) { const a = rot + j / nf * TAU, ox = -Math.cos(a) * d, oy = -Math.sin(a) * d, bq = ox * dx + oy * dy, cq = ox * ox + oy * oy - r * r, disc = bq * bq - cq; if (disc < 0) continue; const t = -bq + Math.sqrt(disc); if (t > best) best = t; }
    out.push([c[0] + dx * best, c[1] + dy * best]);
  }
  return out;
}

export { Mesh, T, X, RNG, TAU, PI };
