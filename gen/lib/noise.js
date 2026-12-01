// Deterministic noise: value, gradient (Perlin), fBm, ridged, Worley. All 2-D functions take an optional
// integer period so textures can tile; pass period 0 for none.
const lerp = (a, b, t) => a + (b - a) * t;
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const mod = (a, n) => ((a % n) + n) % n;

export function h2(ix, iy, seed = 0) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function h3(ix, iy, iz, seed = 0) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 1103515245) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Value noise in 0..1. */
export function value2(x, y, seed = 0, px = 0, py = px) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = fade(x - x0), fy = fade(y - y0);
  const X0 = px ? mod(x0, px) : x0, X1 = px ? mod(x0 + 1, px) : x0 + 1, Y0 = py ? mod(y0, py) : y0, Y1 = py ? mod(y0 + 1, py) : y0 + 1;
  return lerp(lerp(h2(X0, Y0, seed), h2(X1, Y0, seed), fx), lerp(h2(X0, Y1, seed), h2(X1, Y1, seed), fx), fy);
}

const g2 = (ix, iy, seed, dx, dy) => { const a = h2(ix, iy, seed) * 6.283185307; return Math.cos(a) * dx + Math.sin(a) * dy; };
/** Gradient noise, roughly −1..1. */
export function perlin2(x, y, seed = 0, px = 0, py = px) {
  const x0 = Math.floor(x), y0 = Math.floor(y), dx = x - x0, dy = y - y0, fx = fade(dx), fy = fade(dy);
  const X0 = px ? mod(x0, px) : x0, X1 = px ? mod(x0 + 1, px) : x0 + 1, Y0 = py ? mod(y0, py) : y0, Y1 = py ? mod(y0 + 1, py) : y0 + 1;
  return 1.414 * lerp(lerp(g2(X0, Y0, seed, dx, dy), g2(X1, Y0, seed, dx - 1, dy), fx), lerp(g2(X0, Y1, seed, dx, dy - 1), g2(X1, Y1, seed, dx - 1, dy - 1), fx), fy);
}

const G3 = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];
const g3 = (ix, iy, iz, seed, dx, dy, dz) => { const g = G3[Math.floor(h3(ix, iy, iz, seed) * 12)]; return g[0] * dx + g[1] * dy + g[2] * dz; };
/** 3-D gradient noise, roughly −1..1. */
export function perlin3(x, y, z, seed = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z), dx = x - x0, dy = y - y0, dz = z - z0, fx = fade(dx), fy = fade(dy), fz = fade(dz);
  const a = lerp(lerp(g3(x0, y0, z0, seed, dx, dy, dz), g3(x0 + 1, y0, z0, seed, dx - 1, dy, dz), fx), lerp(g3(x0, y0 + 1, z0, seed, dx, dy - 1, dz), g3(x0 + 1, y0 + 1, z0, seed, dx - 1, dy - 1, dz), fx), fy);
  const b = lerp(lerp(g3(x0, y0, z0 + 1, seed, dx, dy, dz - 1), g3(x0 + 1, y0, z0 + 1, seed, dx - 1, dy, dz - 1), fx), lerp(g3(x0, y0 + 1, z0 + 1, seed, dx, dy - 1, dz - 1), g3(x0 + 1, y0 + 1, z0 + 1, seed, dx - 1, dy - 1, dz - 1), fx), fy);
  return lerp(a, b, fz);
}

/** fBm of perlin2. o: {oct=5, lac=2, gain=0.5, seed=0, period=0}. Output roughly −1..1. */
export function fbm2(x, y, o = {}) {
  const oct = o.oct ?? 5, lac = o.lac ?? 2, gain = o.gain ?? 0.5, seed = o.seed ?? 0, per = o.period ?? 0;
  let a = 1, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * perlin2(x * f, y * f, seed + i * 17, per ? Math.round(per * f) : 0); n += a; a *= gain; f *= lac; }
  return s / n;
}
export function fbm3(x, y, z, o = {}) {
  const oct = o.oct ?? 5, lac = o.lac ?? 2, gain = o.gain ?? 0.5, seed = o.seed ?? 0;
  let a = 1, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * perlin3(x * f, y * f, z * f, seed + i * 17); n += a; a *= gain; f *= lac; }
  return s / n;
}
/** Ridged multifractal, 0..1 (sharp crests). */
export function ridged2(x, y, o = {}) {
  const oct = o.oct ?? 5, lac = o.lac ?? 2, gain = o.gain ?? 0.5, seed = o.seed ?? 0, per = o.period ?? 0;
  let a = 1, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(perlin2(x * f, y * f, seed + i * 31, per ? Math.round(per * f) : 0)); s += a * v * v; n += a; a *= gain; f *= lac; }
  return s / n;
}
export function ridged3(x, y, z, o = {}) {
  const oct = o.oct ?? 5, lac = o.lac ?? 2, gain = o.gain ?? 0.5, seed = o.seed ?? 0;
  let a = 1, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(perlin3(x * f, y * f, z * f, seed + i * 31)); s += a * v * v; n += a; a *= gain; f *= lac; }
  return s / n;
}

/** Worley / cellular noise. Returns {f1, f2, id (0..1 hash of nearest cell), cx, cy (nearest feature point)}. */
export function worley2(x, y, seed = 0, period = 0, jitter = 1) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  let f1 = 1e9, f2 = 1e9, id = 0, cx = 0, cy = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const ix = x0 + i, iy = y0 + j, hx = period ? mod(ix, period) : ix, hy = period ? mod(iy, period) : iy;
    const px = ix + 0.5 + (h2(hx, hy, seed) - 0.5) * jitter, py = iy + 0.5 + (h2(hx, hy, seed + 101) - 0.5) * jitter;
    const d = Math.hypot(px - x, py - y);
    if (d < f1) { f2 = f1; f1 = d; id = h2(hx, hy, seed + 202); cx = px; cy = py; } else if (d < f2) f2 = d;
  }
  return { f1, f2, id, cx, cy };
}
export function worley3(x, y, z, seed = 0, jitter = 1) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  let f1 = 1e9, f2 = 1e9, id = 0;
  for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const ix = x0 + i, iy = y0 + j, iz = z0 + k;
    const px = ix + 0.5 + (h3(ix, iy, iz, seed) - 0.5) * jitter, py = iy + 0.5 + (h3(ix, iy, iz, seed + 101) - 0.5) * jitter, pz = iz + 0.5 + (h3(ix, iy, iz, seed + 303) - 0.5) * jitter;
    const d = Math.hypot(px - x, py - y, pz - z);
    if (d < f1) { f2 = f1; f1 = d; id = h3(ix, iy, iz, seed + 202); } else if (d < f2) f2 = d;
  }
  return { f1, f2, id };
}
