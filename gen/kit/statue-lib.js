// Sculpting helpers shared by the statue generators: sections, limbs, thick shells, drapery, rims, rivets.
// Everything is box-mapped (uv:'box') so a statue reads as carved from one block and survives any scale.
import { Mesh } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, clamp, TAU } from '../lib/math.js';

export const BOX = 'box';

/** Cubic Hermite through keys [[t, v0, v1, …], …] (sorted by t). Returns f(t) → [v0, v1, …]. */
export function spline1(keys) {
  const n = keys.length;
  const tan = keys.map((k, i) => { const p = keys[Math.max(0, i - 1)], q = keys[Math.min(n - 1, i + 1)], dt = q[0] - p[0] || 1; return k.slice(1).map((_, j) => (q[j + 1] - p[j + 1]) / dt); });
  return (t) => {
    if (t <= keys[0][0]) return keys[0].slice(1); if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
    let i = 0; while (i < n - 2 && t > keys[i + 1][0]) i++;
    const k0 = keys[i], k1 = keys[i + 1], h = k1[0] - k0[0], s = (t - k0[0]) / h, s2 = s * s, s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
    return k0.slice(1).map((_, j) => h00 * k0[j + 1] + h10 * h * tan[i][j] + h01 * k1[j + 1] + h11 * h * tan[i + 1][j]);
  };
}
/** Piecewise-linear version (no overshoot) for profiles that must keep their corners. */
export function lin1(keys) {
  const n = keys.length;
  return (t) => {
    if (t <= keys[0][0]) return keys[0].slice(1); if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
    let i = 0; while (i < n - 2 && t > keys[i + 1][0]) i++;
    const k0 = keys[i], k1 = keys[i + 1], s = (t - k0[0]) / (k1[0] - k0[0]);
    return k0.slice(1).map((v, j) => v + (k1[j + 1] - v) * s);
  };
}

/**
 * One point of a super-elliptic section, [x, z]. ph = angle from the front (+z) toward +x.
 * a, b half extents · e exponent (2 ellipse, >2 boxier) · kf / kb front / back keel (a sharp ridge) · kw keel half width as a fraction of a.
 */
export function secPt(ph, a, b, e = 2, kf = 0, kb = 0, kw = 0.8) {
  const s = Math.sin(ph), c = Math.cos(ph);
  const x = a * Math.sign(s) * Math.abs(s) ** (2 / e);
  let z = b * Math.sign(c) * Math.abs(c) ** (2 / e);
  const t = Math.max(0, 1 - Math.abs(x) / (a * kw));
  if (c > 1e-9) z += kf * t; else if (c < -1e-9) z -= kb * t;
  return [x, z];
}
export const angles = (N) => Array.from({ length: N }, (_, i) => (i / N) * TAU);

/** Orthonormal frame for a limb running along `dir` with its section front pointing roughly at `front`. Returns {X, Y, Z}. */
export function limbFrame(dir, front) {
  const Y = norm(dir); let Xa = cross(Y, front); if (len(Xa) < 1e-6) Xa = cross(Y, [1, 0, 0]); Xa = norm(Xa);
  return { X: Xa, Y, Z: cross(Xa, Y) };
}
export const place = (c, fr, x, z, y = 0) => [c[0] + fr.X[0] * x + fr.Y[0] * y + fr.Z[0] * z, c[1] + fr.X[1] * x + fr.Y[1] * y + fr.Z[1] * z, c[2] + fr.X[2] * x + fr.Y[2] * y + fr.Z[2] * z];

/**
 * Lofted tube along A→B. secs: [[t, a, b, e, kf, kb, kw, dx, dz], …] with t the fraction along the limb (may exceed 0..1),
 * a across (frame X), b front/back (frame Z), optional centre offsets dx, dz. Capped at both ends unless o.capStart/capEnd === false.
 */
export function limbTube(m, mat, N, A, B, front, secs, o = {}) {
  const fr = limbFrame(sub(B, A), front), L = len(sub(B, A)), phs = o.phs || angles(N);
  const rings = secs.map((s) => {
    const c = add(A, mul(fr.Y, s[0] * L));
    return phs.map((ph) => { const q = secPt(ph, s[1], s[2], s[3] ?? 2, s[4] || 0, s[5] || 0, s[6] ?? 0.8); return place(c, fr, q[0] + (s[7] || 0), q[1] + (s[8] || 0)); });
  });
  m.loft(mat, rings, { uv: BOX, capStart: o.capStart !== false, capEnd: o.capEnd !== false, crease: o.crease ?? 30 });
  return { fr, rings };
}

/**
 * Thick shell from a parametric surface f(u,v) → [x,y,z], u,v ∈ 0..1. The outer face is on the side of ∂u × ∂v
 * (o.flip swaps it); the inner face is offset by `t` (number or function (u,v)) against that normal. Edge strips close it.
 */
export function shell(m, mat, nu, nv, f, t, o = {}) {
  const P = [], Q = [], w = nu + 1, e = o.ne ?? 1e-3, sgn = o.flip ? -1 : 1, tf = typeof t === 'function' ? t : () => t;   // o.ne: wider normal sampling = smoother inner face
  let lastN = [0, 0, 1];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, p = f(u, v);
    const du = sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)), dv = sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e)));
    let n = cross(du, dv); if (len(n) < 1e-12) n = lastN; else n = mul(norm(n), sgn); lastN = n;
    P.push(p); Q.push(sub(p, mul(n, tf(u, v))));
  }
  // (quad() box-maps by default — do not pass uv:'box' to quad/tri, it expects UV arrays)
  const g1 = { crease: o.crease ?? 30 }, go = { ...g1, group: m.gseq + 1 }, gi = { ...g1, group: m.gseq + 2 }, ge = { ...g1, group: m.gseq + 3, crease: 20 };
  m.gseq += 3;
  const q = (a, b, c, d, oo) => (o.flip ? m.quad(mat, d, c, b, a, oo) : m.quad(mat, a, b, c, d, oo));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const A = j * w + i, B = A + 1, C = B + w, D = A + w;
    q(P[A], P[B], P[C], P[D], go); q(Q[D], Q[C], Q[B], Q[A], gi);
    if (shell.debug) { // report quads whose offset copy is folded over
      const fnrm = (a, b, c) => cross(sub(b, a), sub(c, a)), th = sub(P[A], Q[A]);
      for (const [a, b, c, tag] of [[P[A], P[B], P[C], 'outer1'], [P[A], P[C], P[D], 'outer2'], [Q[A], Q[B], Q[C], 'inner1'], [Q[A], Q[C], Q[D], 'inner2']]) { const nn = fnrm(a, b, c); if (len(nn) > 1e-12 && dot(nn, th) * sgn < 0) shell.debug.push({ i, j, tag }); }
    }
  }
  const edge = (a, b) => {
    q(P[a], Q[a], Q[b], P[b], ge);
    if (shell.debug) { const n1 = cross(sub(Q[a], P[a]), sub(Q[b], P[a])), n2 = cross(sub(Q[b], P[a]), sub(P[b], P[a])); if (len(n1) > 1e-12 && len(n2) > 1e-12 && dot(n1, n2) < 0) shell.debug.push({ a, b, tag: 'edge-twist' }); }
  };
  for (let i = 0; i < nu; i++) { edge(i, i + 1); edge(nv * w + i + 1, nv * w + i); }
  for (let j = 0; j < nv; j++) { edge(j * w + nu, (j + 1) * w + nu); edge((j + 1) * w, j * w); }
  return { P, Q, w };
}

/** A rolled bead along a polyline: pts with per-point surface normals nrm. r bead radius, seg sides. o.loop closes the path. */
export function bead(m, mat, pts, nrm, r, o = {}) {
  const n = pts.length, loop = !!o.loop, seg = o.seg ?? 6, frames = [];
  for (let i = 0; i < n; i++) {
    const a = pts[loop ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[loop ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const t = norm(sub(b, a)), nn = norm(nrm[i]);
    let bi = cross(t, nn); bi = len(bi) < 1e-6 ? [0, 1, 0] : norm(bi);
    // mitre: at a corner the section lies in the bisecting plane, stretched so the tube keeps its width and cannot fold
    const din = sub(pts[i], a), dl = len(din);
    if (dl > 1e-9) { const c = Math.max(0.42, Math.abs(dot(t, din)) / dl); bi = mul(bi, 1 / c); }
    frames.push({ p: add(pts[i], mul(nn, o.lift || 0)), n: nn, b: bi });
  }
  const prof = []; const sx = o.flat ?? 1;
  for (let k = 0; k < seg; k++) { const a = (k / seg) * TAU; prof.push([Math.cos(a) * r * sx, Math.sin(a) * r]); }
  m.sweep(mat, prof, frames, { closed: true, loop, caps: !loop, uv: BOX, crease: 50 });
}

/** Dome-headed rivet at p with outward normal n. */
export function rivet(m, mat, p, n, r, o = {}) {
  n = norm(n); let x = cross(n, [0, 1, 0]); if (len(x) < 1e-3) x = cross(n, [1, 0, 0]); x = norm(x); const z = cross(x, n);
  const seg = o.seg ?? 8, h = o.h ?? r * 0.72, rings = [];
  for (const [rr, hh] of [[1, -0.35], [1, 0.2], [0.6, 0.86]]) {
    const ring = []; for (let k = 0; k < seg; k++) { const a = (k / seg) * TAU, c = Math.cos(a) * r * rr, s = Math.sin(a) * r * rr; ring.push([p[0] + x[0] * c + z[0] * s + n[0] * h * hh, p[1] + x[1] * c + z[1] * s + n[1] * h * hh, p[2] + x[2] * c + z[2] * s + n[2] * h * hh]); }
    rings.push(ring);
  }
  m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 62 });
}

/**
 * A raised bar that follows a surface. surf(s, w) → {p, n}: position and outward normal at path parameter s (0..1) and lateral
 * offset w (metres, signed). hw(s) half width, h height above the surface, sink depth below it. Bevelled edges.
 */
export function surfBar(m, mat, surf, ns, hw, h, o = {}) {
  const sink = o.sink ?? 0.004, hwf = typeof hw === 'function' ? hw : () => hw, rings = [];
  const lat = [-1, -0.62, 0, 0.62, 1], hgt = [0.3, 1, 1, 1, 0.3];
  for (let i = 0; i <= ns; i++) {
    const s = i / ns, w = Math.max(1e-4, hwf(s)), top = [], bot = [];
    for (let k = 0; k < 5; k++) { const q = surf(s, lat[k] * w); top.push(add(q.p, mul(q.n, h * hgt[k]))); if (k !== 1 && k !== 3) bot.push(sub(q.p, mul(q.n, sink))); }
    rings.push([...top, ...bot.reverse()]);
  }
  m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: o.crease ?? 28 });
}

/**
 * Fan-shaped plate (couter / poleyn wing, roundel): centre c, facing `nrm`, `up` fixes the angle origin.
 * R radius · o.egg elongation toward `up` · o.flutes radial ribs · o.boss central height · o.rim edge thickness.
 */
export function fanPlate(m, mat, c, nrm, up, R, o = {}) {
  const n = norm(nrm); let x = cross(up, n); x = len(x) < 1e-6 ? cross([1, 0, 0], n) : x; x = norm(x); const y = cross(n, x);
  const N = o.seg ?? 28, fl = o.flutes ?? 0, egg = o.egg ?? 0, boss = o.boss ?? R * 0.22, rim = o.rim ?? R * 0.1, sc = o.scallop ?? 0.06;
  const at = (a, rr, h) => { const ca = Math.cos(a), sa = Math.sin(a); const rad = R * rr * (1 + egg * sa) * (1 + (fl ? sc * Math.cos(fl * a) * rr : 0)); return [c[0] + (x[0] * ca + y[0] * sa) * rad + n[0] * h, c[1] + (x[1] * ca + y[1] * sa) * rad + n[1] * h, c[2] + (x[2] * ca + y[2] * sa) * rad + n[2] * h]; };
  const rings = [];
  const prof = [[1, -rim * 0.6], [1, rim * 0.45], [0.9, rim], [0.55, rim + (boss - rim) * 0.45], [0.2, boss * 0.92], [0.07, boss]];
  for (const [rr, h] of prof) {
    const ring = []; for (let k = 0; k < N; k++) { const a = (k / N) * TAU; const rib = fl ? Math.max(0, Math.cos(fl * a)) ** 2 * R * 0.045 * Math.sin(Math.PI * Math.min(1, rr)) : 0; ring.push(at(a, rr, h + rib)); }
    rings.push(ring);
  }
  m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 34 });
}

/**
 * Pipe-fold layout for drapery: K folds of random relative width across 0..1, m samples per fold (the valley is a ring vertex,
 * so valleys stay crisp). Returns {us: sample positions, w: fold weight 0..1 at each sample, k: fold index, amp: per-fold amplitude}.
 */
export function pipeFolds(rnd, K, mPer, o = {}) {
  const jit = o.jitter ?? 0.45, sharp = o.sharp ?? 0.62, wd = [];
  let sum = 0; for (let k = 0; k < K; k++) { const w = 1 + (rnd() * 2 - 1) * jit; wd.push(w); sum += w; }
  const us = [], w = [], kk = [], amp = [];
  let u0 = 0;
  for (let k = 0; k < K; k++) {
    const wk = wd[k] / sum; amp.push((0.2 + 0.8 * wd[k]) * (o.ampJit ? 1 + (rnd() * 2 - 1) * o.ampJit : 1));   // narrow folds are shallow folds
    for (let j = 0; j < mPer; j++) { const s = j / mPer; us.push(u0 + wk * s); w.push(Math.sin(Math.PI * s) ** sharp); kk.push(k); }
    u0 += wk;
  }
  return { us, w, k: kk, amp, K, mPer };
}

/** Two-bone IK: joint position given root S, target W, bone lengths l1, l2 and a pole direction the joint should lean toward. */
export function ik2(S, W, l1, l2, pole) {
  let d = sub(W, S), D = len(d); const dn = norm(d);
  D = clamp(D, Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);
  const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  let p = sub(pole, mul(dn, dot(pole, dn))); p = len(p) < 1e-6 ? [0, -1, 0] : norm(p);
  return add(add(S, mul(dn, a)), mul(p, h));
}

/**
 * Smoothly bent tube through `pts` (3-D polyline). sec(t) → [a, b, e, kf, kb, kw] for t = 0..1 along the path; the section's
 * +Z ("front") is `zEnd` at the last point and is carried back along the path without twisting. Capped at both ends.
 */
export function bentTube(m, mat, N, pts, sec, zEnd, o = {}) {
  const n = pts.length, T_ = pts.map((_, i) => norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]))), Z = new Array(n);
  Z[n - 1] = norm(sub(zEnd, mul(T_[n - 1], dot(zEnd, T_[n - 1]))));
  for (let j = n - 2; j >= 0; j--) Z[j] = norm(sub(Z[j + 1], mul(T_[j], dot(Z[j + 1], T_[j]))));
  let L = 0; const acc = [0]; for (let i = 1; i < n; i++) { L += len(sub(pts[i], pts[i - 1])); acc.push(L); }
  const phs = angles(N), rings = pts.map((p, i) => { const s = sec(acc[i] / L), Xa = cross(T_[i], Z[i]); return phs.map((ph) => { const q = secPt(ph, s[0], s[1], s[2] ?? 2, s[3] || 0, s[4] || 0, s[5] ?? 0.8); return [p[0] + Xa[0] * q[0] + Z[i][0] * q[1], p[1] + Xa[1] * q[0] + Z[i][1] * q[1], p[2] + Xa[2] * q[0] + Z[i][2] * q[1]]; }); });
  m.loft(mat, rings, { uv: BOX, capStart: o.capStart !== false, capEnd: o.capEnd !== false, crease: o.crease ?? 34 });
}

/** Numerical outward normal of a parametric surface g(u,v) → point; `hint` picks the side. */
export function surfNormal(g, u, v, e = 1e-3, hint = null) {
  let n = cross(sub(g(u + e, v), g(u - e, v)), sub(g(u, v + e), g(u, v - e)));
  n = norm(n); if (hint && dot(n, hint) < 0) n = mul(n, -1);
  return n;
}
export { Mesh, lerp };
