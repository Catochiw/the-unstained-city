// Turns builder parts into renderable data: subdivide → crease normals → box-mapped UVs.
import { subdividePart, F_UV } from './mesh.js';

/** Weld points on a grid of size `eps`. Returns { ids: Int32Array(count), unique }. */
export function weldPoints(P, count, eps = 1e-4) {
  const inv = 1 / eps, ids = new Int32Array(count), Q = new Int32Array(count * 3);
  let size = 1; while (size < count * 2) size <<= 1; const mask = size - 1;
  const head = new Int32Array(size).fill(-1), next = new Int32Array(count), rep = new Int32Array(count);
  let unique = 0;
  for (let i = 0; i < count; i++) {
    const x = Math.round(P[i * 3] * inv), y = Math.round(P[i * 3 + 1] * inv), z = Math.round(P[i * 3 + 2] * inv);
    Q[i * 3] = x; Q[i * 3 + 1] = y; Q[i * 3 + 2] = z;
    const h = ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0) & mask;
    let j = head[h], found = -1;
    while (j >= 0) { if (Q[j * 3] === x && Q[j * 3 + 1] === y && Q[j * 3 + 2] === z) { found = j; break; } j = next[j]; }
    if (found >= 0) ids[i] = ids[found]; else { ids[i] = unique; rep[unique++] = i; next[i] = head[h]; head[h] = i; }
  }
  return { ids, unique, rep };
}

/** Angle-weighted normals with per-triangle crease angle and smoothing group. Returns Float32Array(n·9). */
export function creaseNormals(part) {
  const n = part.n, P = part.P, FN = new Float32Array(n * 3), ANG = new Float32Array(n * 3);
  for (let t = 0; t < n; t++) {
    const o = t * 9;
    const ax = P[o], ay = P[o + 1], az = P[o + 2], bx = P[o + 3], by = P[o + 4], bz = P[o + 5], cx = P[o + 6], cy = P[o + 7], cz = P[o + 8];
    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const l = Math.hypot(nx, ny, nz) || 1; FN[t * 3] = nx / l; FN[t * 3 + 1] = ny / l; FN[t * 3 + 2] = nz / l;
    const ang = (ux, uy, uz, vx, vy, vz) => { const d = (ux * vx + uy * vy + uz * vz) / ((Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz)) || 1); return Math.acos(Math.max(-1, Math.min(1, d))); };
    ANG[t * 3] = ang(bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az);
    ANG[t * 3 + 1] = ang(cx - bx, cy - by, cz - bz, ax - bx, ay - by, az - bz);
    ANG[t * 3 + 2] = Math.PI - ANG[t * 3] - ANG[t * 3 + 1];
  }
  const { ids, unique } = weldPoints(P, n * 3, 2e-4);
  const start = new Int32Array(unique + 1);
  for (let i = 0; i < n * 3; i++) start[ids[i] + 1]++;
  for (let i = 0; i < unique; i++) start[i + 1] += start[i];
  const fill = start.slice(0, unique), list = new Int32Array(n * 3);
  for (let i = 0; i < n * 3; i++) list[fill[ids[i]]++] = i;
  const N = new Float32Array(n * 9), cosT = new Float32Array(181);
  for (let d = 0; d <= 180; d++) cosT[d] = Math.cos(d * Math.PI / 180) - 1e-4;
  for (let i = 0; i < n * 3; i++) {
    const t = (i / 3) | 0, id = ids[i], g = part.G[t], ct = cosT[part.C[t]];
    const fx = FN[t * 3], fy = FN[t * 3 + 1], fz = FN[t * 3 + 2];
    let sx = 0, sy = 0, sz = 0;
    for (let q = start[id]; q < start[id + 1]; q++) {
      const j = list[q], t2 = (j / 3) | 0;
      if (part.G[t2] !== g) continue;
      const gx = FN[t2 * 3], gy = FN[t2 * 3 + 1], gz = FN[t2 * 3 + 2];
      if (t2 !== t && fx * gx + fy * gy + fz * gz < ct) continue;
      const w = ANG[j]; sx += gx * w; sy += gy * w; sz += gz * w;
    }
    const l = Math.hypot(sx, sy, sz);
    if (l > 1e-9) { N[i * 3] = sx / l; N[i * 3 + 1] = sy / l; N[i * 3 + 2] = sz / l; } else { N[i * 3] = fx; N[i * 3 + 1] = fy; N[i * 3 + 2] = fz; }
  }
  return { N, FN };
}

/** Fill UVs for triangles that did not bring their own: world-space box projection in metres. */
export function boxUVs(part, FN) {
  const P = part.P, U = part.U;
  for (let t = 0; t < part.n; t++) {
    if (part.F[t] & F_UV) continue;
    const nx = Math.abs(FN[t * 3]), ny = Math.abs(FN[t * 3 + 1]), nz = Math.abs(FN[t * 3 + 2]);
    const ax = ny > 0.7 ? 1 : nx > nz ? 0 : 2;
    for (let c = 0; c < 3; c++) {
      const x = P[t * 9 + c * 3], y = P[t * 9 + c * 3 + 1], z = P[t * 9 + c * 3 + 2];
      if (ax === 1) { U[t * 6 + c * 2] = x; U[t * 6 + c * 2 + 1] = z; }
      else if (ax === 0) { U[t * 6 + c * 2] = z; U[t * 6 + c * 2 + 1] = y; }
      else { U[t * 6 + c * 2] = x; U[t * 6 + c * 2 + 1] = y; }
    }
  }
}

/** Full finalize of one part. Returns {n, P, N, U, K, F, FN}. */
export function finalizePart(part, tess = 0) {
  const p = tess > 0 ? subdividePart(part, tess) : part;
  const { N, FN } = creaseNormals(p);
  boxUVs(p, FN);
  return { n: p.n, P: p.P.subarray(0, p.n * 9), N, U: p.U.subarray(0, p.n * 6), K: p.K.subarray(0, p.n), F: p.F.subarray(0, p.n), FN };
}
