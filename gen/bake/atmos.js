// Lighting constants shared by the bake and (via world.json) the runtime sky.
const n = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
export const ATMOS = {
  sunDir: n([-0.80, 0.40, 0.45]),            // direction TO the sun (west-south-west, 23.5° up)
  sunColor: [3.7, 2.42, 1.26],              // radiance of a white surface facing the sun
  zenith: [0.12, 0.205, 0.43],
  horizon: [0.56, 0.58, 0.60],
  glow: [1.0, 0.56, 0.26],
  ground: [0.10, 0.13, 0.17],
};

/** JS port of skyColor() in public/js/sky.js (blur = 0, no sun disc). Writes rgb into out. */
export function skyColor(dx, dy, dz, out, A = ATMOS) {
  const h = Math.min(1, Math.max(0, dy)), t = (1 - h) ** 3.2;
  let r = A.zenith[0] + (A.horizon[0] - A.zenith[0]) * t, g = A.zenith[1] + (A.horizon[1] - A.zenith[1]) * t, b = A.zenith[2] + (A.horizon[2] - A.zenith[2]) * t;
  const dl = Math.hypot(dx, dz) || 1e-5, sl = Math.hypot(A.sunDir[0], A.sunDir[2]);
  const az = ((dx * A.sunDir[0] + dz * A.sunDir[2]) / (dl * sl)) * 0.5 + 0.5;
  const k = az ** 3 * (1 - h) ** 6 * 0.85 + az ** 14 * (1 - h) ** 2.2 * 0.35;
  r += A.glow[0] * k; g += A.glow[1] * k; b += A.glow[2] * k;
  const m = 0.78 + (1 - 0.78) * (az * 0.6 + 0.4 * h); r *= m; g *= m; b *= m;
  const mu = dx * A.sunDir[0] + dy * A.sunDir[1] + dz * A.sunDir[2], gg = 0.86;
  const mie = (1 - gg * gg) / Math.pow(1 + gg * gg - 2 * gg * mu, 1.5) * 0.012;
  r += A.sunColor[0] * mie; g += A.sunColor[1] * mie; b += A.sunColor[2] * mie;
  if (dy < 0) {
    const s = Math.min(1, Math.max(0, -dy / 0.22)), w = s * s * (3 - 2 * s), q = az ** 6 * 0.12;
    r += (A.ground[0] + A.glow[0] * q - r) * w; g += (A.ground[1] + A.glow[1] * q - g) * w; b += (A.ground[2] + A.glow[2] * q - b) * w;
  }
  out[0] = r; out[1] = g; out[2] = b;
}
