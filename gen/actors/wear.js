// Wear data for things that move: how open to the air each vertex is (grime gathers where it is not) and how sharply
// the surface turns there (edges get rubbed back to bare metal). Both are baked per vertex into the actor asset.
//
//   const occ = new Occluder(P, nTris)            // P: Float32Array of triangle corners (n × 9), in one common frame
//   occ.openness(p, n, R, rays)  → 0 (buried) … 1 (open)
//   const curv = curvatureTable(P, nTris)        // → (p) => 0 … 1, 0.5 flat, above = convex edge, below = concave

/** A small bounding-volume hierarchy over a triangle soup, for short occlusion rays. */
export class Occluder {
  constructor(P, n) {
    this.P = P; this.n = n;
    const cx = new Float32Array(n * 3), lo = new Float32Array(n * 3), hi = new Float32Array(n * 3);
    for (let t = 0; t < n; t++) for (let a = 0; a < 3; a++) {
      const v0 = P[t * 9 + a], v1 = P[t * 9 + 3 + a], v2 = P[t * 9 + 6 + a];
      lo[t * 3 + a] = Math.min(v0, v1, v2); hi[t * 3 + a] = Math.max(v0, v1, v2); cx[t * 3 + a] = (v0 + v1 + v2) / 3;
    }
    const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i;
    const nodes = [];                                    // [lox,loy,loz,hix,hiy,hiz, left | -start-1, right | count]
    const build = (s, e) => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (let i = s; i < e; i++) { const t = idx[i]; for (let a = 0; a < 3; a++) { if (lo[t * 3 + a] < b[a]) b[a] = lo[t * 3 + a]; if (hi[t * 3 + a] > b[3 + a]) b[3 + a] = hi[t * 3 + a]; } }
      const id = nodes.length; nodes.push(b);
      if (e - s <= 6) { b.push(-s - 1, e - s); return id; }
      const ax = b[3] - b[0] > b[4] - b[1] ? (b[3] - b[0] > b[5] - b[2] ? 0 : 2) : (b[4] - b[1] > b[5] - b[2] ? 1 : 2);
      const sub = idx.subarray(s, e); sub.sort((p, q) => cx[p * 3 + ax] - cx[q * 3 + ax]);
      const m = (s + e) >> 1; b.push(0, 0);
      b[6] = build(s, m); b[7] = build(m, e); return id;
    };
    if (n) build(0, n);
    this.nodes = nodes; this.idx = idx; this.stack = new Int32Array(128);
  }
  /** Distance to the nearest surface along the ray within tmax (tmax if none). */
  cast(ox, oy, oz, dx, dy, dz, tmax) {
    if (!this.n) return tmax;
    const P = this.P, nodes = this.nodes, st = this.stack, ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12); let sp = 0, best = tmax; st[sp++] = 0;
    while (sp) {
      const b = nodes[st[--sp]];
      let t0 = (b[0] - ox) * ix, t1 = (b[3] - ox) * ix; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; }
      let u0 = (b[1] - oy) * iy, u1 = (b[4] - oy) * iy; if (u0 > u1) { const q = u0; u0 = u1; u1 = q; }
      let v0 = (b[2] - oz) * iz, v1 = (b[5] - oz) * iz; if (v0 > v1) { const q = v0; v0 = v1; v1 = q; }
      const tn = Math.max(t0, u0, v0, 0), tf = Math.min(t1, u1, v1, best); if (tn > tf) continue;
      if (b[6] < 0) {
        const s = -b[6] - 1, e = s + b[7];
        for (let i = s; i < e; i++) {
          const o = this.idx[i] * 9, ax = P[o], ay = P[o + 1], az = P[o + 2], e1x = P[o + 3] - ax, e1y = P[o + 4] - ay, e1z = P[o + 5] - az, e2x = P[o + 6] - ax, e2y = P[o + 7] - ay, e2z = P[o + 8] - az;
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (det > -1e-12 && det < 1e-12) continue;
          const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
          const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
          const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t > 1e-5 && t < best) best = t;
        }
      } else { st[sp++] = b[6]; st[sp++] = b[7]; }
    }
    return best;
  }
  /** Openness at p with unit normal n: cosine-weighted rays over the hemisphere, nearer surfaces closing it more. */
  openness(p, n, R, rays = 40, seed = 1) {
    let a = (seed * 2654435761) >>> 0 || 1; const rnd = () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; };
    const s = n[2] >= 0 ? 1 : -1, k = -1 / (s + n[2]), b = n[0] * n[1] * k, tx = 1 + s * n[0] * n[0] * k, ty = s * b, tz = -s * n[0], bx = b, by = s + n[1] * n[1] * k, bz = -n[1];
    const ox = p[0] + n[0] * R * 0.012, oy = p[1] + n[1] * R * 0.012, oz = p[2] + n[2] * R * 0.012, r1 = rnd(), r2 = rnd(); let occ = 0;
    for (let i = 0; i < rays; i++) {
      const u1 = (i + r1) / rays, u2 = (i * 0.6180339887 + r2) % 1, rr = Math.sqrt(u1), ph = 6.2831853 * u2, lx = rr * Math.cos(ph), ly = rr * Math.sin(ph), lz = Math.sqrt(1 - u1);
      const dx = tx * lx + bx * ly + n[0] * lz, dy = ty * lx + by * ly + n[1] * lz, dz = tz * lx + bz * ly + n[2] * lz;
      const t = this.cast(ox, oy, oz, dx, dy, dz, R); if (t < R) occ += 1 - (t / R) * 0.6;
    }
    return Math.max(0, 1 - occ / rays);
  }
}

/**
 * Curvature by position. For every welded vertex: the sharpest convex and the sharpest concave edge that meet there;
 * small turns (the facets of a rounded surface) count as flat. Returns p → 0 … 1 (0.5 flat).
 */
export function curvatureTable(P, n, o = {}) {
  const q = 1 / (o.eps ?? 2e-4), dead = (o.dead ?? 32) * Math.PI / 180, full = (o.full ?? 80) * Math.PI / 180;   // (below `dead` a bend is only the faceting of a round surface)
  const key = (x, y, z) => `${Math.round(x * q)},${Math.round(y * q)},${Math.round(z * q)}`, ids = new Map(), vid = new Uint32Array(n * 3); let nv = 0;
  for (let i = 0; i < n * 3; i++) { const k = key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); let id = ids.get(k); if (id === undefined) { id = nv++; ids.set(k, id); } vid[i] = id; }
  const FN = new Float32Array(n * 3), FC = new Float32Array(n * 3);
  for (let t = 0; t < n; t++) {
    const o9 = t * 9, e1 = [P[o9 + 3] - P[o9], P[o9 + 4] - P[o9 + 1], P[o9 + 5] - P[o9 + 2]], e2 = [P[o9 + 6] - P[o9], P[o9 + 7] - P[o9 + 1], P[o9 + 8] - P[o9 + 2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; const l = Math.hypot(nx, ny, nz) || 1;
    FN[t * 3] = nx / l; FN[t * 3 + 1] = ny / l; FN[t * 3 + 2] = nz / l;
    for (let a = 0; a < 3; a++) FC[t * 3 + a] = (P[o9 + a] + P[o9 + 3 + a] + P[o9 + 6 + a]) / 3;
  }
  const edges = new Map();
  for (let t = 0; t < n; t++) for (let c = 0; c < 3; c++) { const a = vid[t * 3 + c], b = vid[t * 3 + (c + 1) % 3]; if (a === b) continue; const k = a < b ? a * 4294967296 + b : b * 4294967296 + a; const e = edges.get(k); if (e === undefined) edges.set(k, [t]); else if (e.length < 4) e.push(t); }
  const cvx = new Float32Array(nv), ccv = new Float32Array(nv);
  for (const [k, ts] of edges) {
    if (ts.length < 2) continue;
    const a = Math.floor(k / 4294967296), b = k - a * 4294967296;
    // the two faces that turn most against each other
    let best = 0, sign = 0;
    for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
      const A = ts[i], B = ts[j], d = FN[A * 3] * FN[B * 3] + FN[A * 3 + 1] * FN[B * 3 + 1] + FN[A * 3 + 2] * FN[B * 3 + 2]; if (d < -0.95) continue;   // back-to-back sheets
      const th = Math.acos(Math.max(-1, Math.min(1, d))); if (th <= best) continue;
      const s = FN[A * 3] * (FC[B * 3] - FC[A * 3]) + FN[A * 3 + 1] * (FC[B * 3 + 1] - FC[A * 3 + 1]) + FN[A * 3 + 2] * (FC[B * 3 + 2] - FC[A * 3 + 2]);
      best = th; sign = s < 0 ? 1 : -1;
    }
    if (sign > 0) { if (best > cvx[a]) cvx[a] = best; if (best > cvx[b]) cvx[b] = best; } else if (sign < 0) { if (best > ccv[a]) ccv[a] = best; if (best > ccv[b]) ccv[b] = best; }
  }
  const f = (th) => Math.max(0, Math.min(1, (th - dead) / (full - dead)));
  // rubbing does not stop at the arris: let a sharp edge lend some of itself to the vertices within `spread` of it
  const sp = o.spread ?? 0.014, lend = new Float32Array(nv), pos = new Float32Array(nv * 3);
  for (let i = 0; i < n * 3; i++) { const id = vid[i]; pos[id * 3] = P[i * 3]; pos[id * 3 + 1] = P[i * 3 + 1]; pos[id * 3 + 2] = P[i * 3 + 2]; }
  if (sp > 0) for (const k of edges.keys()) {
    const a = Math.floor(k / 4294967296), b = k - a * 4294967296, l = Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]); if (l >= sp) continue;
    const w = (1 - l / sp) ** 2, fa = f(cvx[a]) * w, fb = f(cvx[b]) * w; if (fb > lend[a]) lend[a] = fb; if (fa > lend[b]) lend[b] = fa;
  }
  return (p) => { const id = ids.get(key(p[0], p[1], p[2])); if (id === undefined) return 0.5; const cv = Math.max(f(cvx[id]), lend[id]), cc = f(ccv[id]); return cv >= cc ? 0.5 + cv * 0.5 : 0.5 - cc * 0.5; };
}

/** Triangle corners of a Mesh as one Float32Array (n × 9), optionally moved by a translation. Skips the named materials. */
export function soupOf(meshes, skip = new Set()) {
  let n = 0; for (const [m] of meshes) for (const [k, p] of m.parts) if (!skip.has(k)) n += p.n;
  const P = new Float32Array(n * 9); let o = 0;
  for (const [m, t] of meshes) for (const [k, p] of m.parts) { if (skip.has(k)) continue; for (let i = 0; i < p.n * 9; i++) P[o++] = p.P[i] + (t ? t[i % 3] : 0); }
  return { P, n };
}
