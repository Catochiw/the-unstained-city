// Frame builders for Mesh.sweep and outline helpers for arches.
// A frame is {p, n, b}: profile (x,y) → p + n·x + b·y.  For polylines n = up × tangent (the LEFT of travel seen from above).
import { sub, add, mul, norm, cross, dot, len } from './math.js';

/** Mitred frames along a polyline. o.up (default +Y), o.closed, o.right (put n on the right instead). */
export function polyFrames(pts, o = {}) {
  const up = o.up || [0, 1, 0], n = pts.length, closed = !!o.closed, out = [];
  const dir = (i) => norm(sub(pts[(i + 1) % n], pts[i]));
  for (let i = 0; i < n; i++) {
    let t0, t1;
    if (closed) { t0 = dir((i - 1 + n) % n); t1 = dir(i); }
    else { t0 = i > 0 ? dir(i - 1) : dir(0); t1 = i < n - 1 ? dir(i) : dir(n - 2); }
    let t = add(t0, t1); if (len(t) < 1e-9) t = t1; t = norm(t);
    const c = Math.max(0.2, dot(t, t0));
    let nn = norm(cross(up, t)); if (o.right) nn = mul(nn, -1);
    out.push({ p: pts[i], n: mul(nn, 1 / c), b: up });
  }
  return out;
}

/** Frames along a circular arc: p = c + r(cos a·ax + sin a·ay); n = radial (outward, or inward with o.inward); b = o.b or ax × ay. */
export function arcFrames(c, ax, ay, r, a0, a1, seg, o = {}) {
  const b = o.b || norm(cross(ax, ay)), out = [];
  for (let i = 0; i <= seg; i++) {
    const a = a0 + (a1 - a0) * i / seg, rad = add(mul(ax, Math.cos(a)), mul(ay, Math.sin(a)));
    out.push({ p: add(c, mul(rad, r)), n: o.inward ? mul(rad, -1) : rad, b, u: (o.u0 || 0) + Math.abs(a - a0) * r });
  }
  return out;
}

/** Apex height of a two-centred pointed arch of span w and radius r (r = w/2 is a semicircle, r = w is equilateral). */
export const archRise = (w, r) => Math.sqrt(Math.max(0, r * r - (r - w / 2) ** 2));

/**
 * Outline of a pointed arch, in XY, springing line at y = 0, centred on x = 0.
 * Returns points from the left springing over the apex to the right springing (2·seg + 1 points).
 */
export function archPts(w, r, seg = 10) {
  const a = w / 2, cx = r - a, th = Math.atan2(archRise(w, r), -cx), out = [];
  for (let i = 0; i <= seg; i++) { const t = Math.PI + (th - Math.PI) * i / seg; out.push([cx + r * Math.cos(t), r * Math.sin(t)]); }
  for (let i = seg - 1; i >= 0; i--) { const t = Math.PI + (th - Math.PI) * i / seg; out.push([-(cx + r * Math.cos(t)), r * Math.sin(t)]); }
  out[seg][0] = 0;
  return out;
}

/** Closed outline of an arched opening: sill at y = y0, springing at y = ys, pointed head above. Counter-clockwise. */
export function archOutline(w, y0, ys, r, seg = 10) {
  const top = archPts(w, r, seg).map((q) => [q[0], q[1] + ys]).reverse(); // right springing → apex → left springing
  return [[-w / 2, y0], [w / 2, y0], ...top];
}

/**
 * Frames that run up the left jamb, over the pointed head and down the right jamb, in the XY plane at z = o.z.
 * n points away from the opening (into the wall), b = +Z (out of the wall face). The apex is mitred.
 * o.jamb: height of the straight jambs below the springing (0 = head only).
 */
export function archFrames(w, r, o = {}) {
  const a = w / 2, cx = r - a, h = archRise(w, r), th = Math.atan2(h, -cx), seg = o.seg ?? 10, z = o.z || 0, ys = o.ys || 0, jamb = o.jamb || 0;
  const b = [0, 0, 1], out = [];
  if (jamb > 0) out.push({ p: [-a, ys - jamb, z], n: [-1, 0, 0], b });
  for (let i = 0; i < seg; i++) { const t = Math.PI + (th - Math.PI) * i / seg; out.push({ p: [cx + r * Math.cos(t), ys + r * Math.sin(t), z], n: [Math.cos(t), Math.sin(t), 0], b }); }
  out.push({ p: [0, ys + h, z], n: [0, r / Math.max(h, 1e-6), 0], b });
  for (let i = seg - 1; i >= 0; i--) { const t = Math.PI + (th - Math.PI) * i / seg; out.push({ p: [-(cx + r * Math.cos(t)), ys + r * Math.sin(t), z], n: [-Math.cos(t), Math.sin(t), 0], b }); }
  if (jamb > 0) out.push({ p: [a, ys - jamb, z], n: [1, 0, 0], b });
  return out;
}

/** Sample a pointed-arch height function: y(x) for |x| ≤ w/2 (0 outside). */
export function archY(w, r, x) { const a = w / 2, cx = r - a, ax = Math.abs(x); if (ax >= a) return 0; return Math.sqrt(Math.max(0, r * r - (ax + cx) ** 2)); }

/** Resample a polyline so no segment is longer than maxLen. */
export function densify(pts, maxLen, closed = false) {
  const out = [], n = pts.length, m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % n], d = Math.hypot(...a.map((v, k) => b[k] - v)), k = Math.max(1, Math.ceil(d / maxLen));
    for (let j = 0; j < k; j++) out.push(a.map((v, q) => v + (b[q] - v) * j / k));
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

/** Catmull-Rom through points (3-D), returns `seg` samples per span. */
export function spline(pts, seg = 8, closed = false) {
  const n = pts.length, out = [], g = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    for (let j = 0; j < seg; j++) {
      const t = j / seg, t2 = t * t, t3 = t2 * t;
      out.push(p1.map((_, k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

/** Frames along an arbitrary 3-D curve using a reference up vector (parallel-transport-free; fine for gentle curves). */
export function curveFrames(pts, o = {}) {
  const up = o.up || [0, 1, 0], n = pts.length, out = [];
  let u = 0;
  for (let i = 0; i < n; i++) {
    const t = norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]));
    let nn = cross(up, t); if (len(nn) < 1e-6) nn = cross([1, 0, 0], t); nn = norm(nn);
    const bb = norm(cross(t, nn));
    if (i > 0) u += len(sub(pts[i], pts[i - 1]));
    out.push({ p: pts[i], n: nn, b: bb, u });
  }
  return out;
}
