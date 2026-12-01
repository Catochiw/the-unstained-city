// Float image fields for texture synthesis. Everything wraps, so every result tiles.
import { writePNG } from '../lib/png.js';

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const l2s = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
/** '#rrggbb' → linear [r,g,b]. */
export const hex = (h) => { const n = parseInt(h.slice(1), 16); return [s2l(((n >> 16) & 255) / 255), s2l(((n >> 8) & 255) / 255), s2l((n & 255) / 255)]; };
export const mod = (a, n) => ((a % n) + n) % n;
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export function ihash(x, y, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Scalar field. */
export class F {
  constructor(w, h, d) { this.w = w; this.h = h; this.d = d || new Float32Array(w * h); }
  static gen(w, h, fn) { const f = new F(w, h), d = f.d; let i = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[i++] = fn(x, y); return f; }
  static fill(w, h, v) { const f = new F(w, h); f.d.fill(v); return f; }
  clone() { return new F(this.w, this.h, this.d.slice()); }
  map(fn) { const d = this.d; for (let i = 0; i < d.length; i++) d[i] = fn(d[i], i); return this; }
  add(o, k = 1) { const d = this.d; if (typeof o === 'number') for (let i = 0; i < d.length; i++) d[i] += o; else for (let i = 0; i < d.length; i++) d[i] += o.d[i] * k; return this; }
  mul(o) { const d = this.d; if (typeof o === 'number') for (let i = 0; i < d.length; i++) d[i] *= o; else for (let i = 0; i < d.length; i++) d[i] *= o.d[i]; return this; }
  at(x, y) { return this.d[mod(y, this.h) * this.w + mod(x, this.w)]; }
  /** Bilinear, wrapping; x,y in pixel units (pixel centres at integer + 0.5). */
  sample(x, y) {
    const w = this.w, h = this.h, d = this.d; x -= 0.5; y -= 0.5;
    const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0;
    const X0 = mod(x0, w), X1 = (X0 + 1) % w, Y0 = mod(y0, h) * w, Y1 = ((mod(y0, h) + 1) % h) * w;
    const a = d[Y0 + X0], b = d[Y0 + X1], c = d[Y1 + X0], e = d[Y1 + X1];
    return a + (b - a) * tx + (c - a + (a - b - c + e) * tx) * ty;
  }
  range() { let lo = Infinity, hi = -Infinity; const d = this.d; for (let i = 0; i < d.length; i++) { const v = d[i]; if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; }
  norm01() { const [lo, hi] = this.range(), k = 1 / ((hi - lo) || 1), d = this.d; for (let i = 0; i < d.length; i++) d[i] = (d[i] - lo) * k; return this; }
  mean() { let s = 0; const d = this.d; for (let i = 0; i < d.length; i++) s += d[i]; return s / d.length; }
}

/** One octave of tileable gradient noise, `cx`×`cy` lattice cells across the image, added into `out` (≈ ±amp). */
export function perlinField(w, h, cx, cy, seed = 0, out = null, amp = 1) {
  const f = out || new F(w, h), d = f.d;
  cx = Math.max(1, Math.round(cx)); cy = Math.max(1, Math.round(cy));
  const gx = new Float32Array(cx * cy), gy = new Float32Array(cx * cy);
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) { const a = ihash(i, j, seed) * 6.283185307; gx[j * cx + i] = Math.cos(a); gy[j * cx + i] = Math.sin(a); }
  const sx = cx / w, sy = cy / h, X0 = new Int32Array(w), X1 = new Int32Array(w), TX = new Float32Array(w), FX = new Float32Array(w);
  for (let x = 0; x < w; x++) { const fx = (x + 0.5) * sx, x0 = Math.floor(fx); TX[x] = fx - x0; X0[x] = x0 % cx; X1[x] = (x0 + 1) % cx; FX[x] = fade(TX[x]); }
  const k = amp * 1.414;
  for (let y = 0; y < h; y++) {
    const fy = (y + 0.5) * sy, y0 = Math.floor(fy), ty = fy - y0, r0 = (y0 % cy) * cx, r1 = ((y0 + 1) % cy) * cx, wy = fade(ty), o = y * w;
    for (let x = 0; x < w; x++) {
      const tx = TX[x], i0 = X0[x], i1 = X1[x], u = FX[x];
      const a = gx[r0 + i0] * tx + gy[r0 + i0] * ty, b = gx[r0 + i1] * (tx - 1) + gy[r0 + i1] * ty;
      const c = gx[r1 + i0] * tx + gy[r1 + i0] * (ty - 1), e = gx[r1 + i1] * (tx - 1) + gy[r1 + i1] * (ty - 1);
      const top = a + (b - a) * u, bot = c + (e - c) * u;
      d[o + x] += k * (top + (bot - top) * wy);
    }
  }
  return f;
}

/** Tileable fBm, roughly −1..1. `cells` = lattice cells across the width at the first octave. o: {oct, gain, lac, seed, cy (cells down), ridged} */
export function fbmField(w, h, cells, o = {}) {
  const oct = o.oct ?? 5, gain = o.gain ?? 0.5, lac = o.lac ?? 2, seed = o.seed ?? 0;
  let cx = cells, cy = o.cy ?? cells * h / w, amp = 1, n = 0;
  const f = new F(w, h);
  for (let i = 0; i < oct; i++) {
    if (cx > w / 2 || cy > h / 2) break;
    if (o.ridged) { const t = perlinField(w, h, cx, cy, seed + i * 131), d = t.d, D = f.d; for (let q = 0; q < d.length; q++) { const v = 1 - Math.abs(d[q]); D[q] += amp * v * v; } }
    else perlinField(w, h, cx, cy, seed + i * 131, f, amp);
    n += amp; amp *= gain; cx *= lac; cy *= lac;
  }
  return f.mul(1 / (n || 1));
}

/** Tileable white noise 0..1. */
export const whiteField = (w, h, seed = 0) => F.gen(w, h, (x, y) => ihash(x, y, seed));

/**
 * Tileable Worley noise on a cx×cy lattice. Distances are in units of one cell width.
 * Returns {f1, id (0..1 per cell)} plus, when asked via want.{f2,cell,offset}: f2, cell (Int32 index j·cx+i), dx/dy (offset from the
 * nearest feature point, cell-width units).
 */
export function worleyField(w, h, cx, cy, seed = 0, jitter = 1, want = {}) {
  cx = Math.max(1, Math.round(cx)); cy = Math.max(1, Math.round(cy));
  const px = new Float32Array(cx * cy), py = new Float32Array(cx * cy), pid = new Float32Array(cx * cy);
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) { const q = j * cx + i; px[q] = i + 0.5 + (ihash(i, j, seed) - 0.5) * jitter; py[q] = j + 0.5 + (ihash(i, j, seed + 101) - 0.5) * jitter; pid[q] = ihash(i, j, seed + 202); }
  const f1 = new F(w, h), id = new F(w, h), f2 = want.f2 ? new F(w, h) : null, cell = want.cell ? new Int32Array(w * h) : null;
  const dxF = want.offset ? new F(w, h) : null, dyF = want.offset ? new F(w, h) : null;
  const sx = cx / w, sy = cy / h, asp = (h / cy) / (w / cx); // y distances rescaled so cells may be non-square in pixels
  for (let y = 0; y < h; y++) {
    const fy = (y + 0.5) * sy, j0 = Math.floor(fy);
    for (let x = 0; x < w; x++) {
      const fx = (x + 0.5) * sx, i0 = Math.floor(fx);
      let a = 1e9, b = 1e9, best = 0, bdx = 0, bdy = 0;
      for (let j = j0 - 1; j <= j0 + 1; j++) {
        const jj = mod(j, cy), oy = j - jj;
        for (let i = i0 - 1; i <= i0 + 1; i++) {
          const ii = mod(i, cx), q = jj * cx + ii, ddx = px[q] + (i - ii) - fx, ddy = (py[q] + oy - fy) * asp, dd = ddx * ddx + ddy * ddy;
          if (dd < a) { b = a; a = dd; best = q; bdx = ddx; bdy = ddy; } else if (dd < b) b = dd;
        }
      }
      const o = y * w + x; f1.d[o] = Math.sqrt(a); id.d[o] = pid[best];
      if (f2) f2.d[o] = Math.sqrt(b); if (cell) cell[o] = best;
      if (dxF) { dxF.d[o] = -bdx; dyF.d[o] = -bdy; }
    }
  }
  return { f1, f2, id, cell, dx: dxF, dy: dyF, cx, cy };
}

// ---------- filtering ----------
function boxPass(src, dst, w, h, r, horiz) {
  const n = horiz ? w : h, m = horiz ? h : w, inv = 1 / (2 * r + 1);
  for (let j = 0; j < m; j++) {
    let s = 0;
    const idx = horiz ? (i) => j * w + mod(i, w) : (i) => mod(i, h) * w + j;
    for (let i = -r; i <= r; i++) s += src[idx(i)];
    for (let i = 0; i < n; i++) { dst[idx(i)] = s * inv; s += src[idx(i + r + 1)] - src[idx(i - r)]; }
  }
}
/** Gaussian blur (wrapping). Small sigmas use a true kernel, large ones three box passes. sy defaults to sx. */
export function blur(f, sx, sy = sx) {
  const { w, h } = f; let a = f.d.slice(), b = new Float32Array(w * h);
  const one = (sig, horiz) => {
    if (sig <= 0.01) return;
    if (sig < 2.5) {
      const r = Math.ceil(sig * 3), k = []; let s = 0;
      for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * sig * sig)); k.push(v); s += v; }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let acc = 0;
        if (horiz) for (let i = -r; i <= r; i++) acc += a[y * w + mod(x + i, w)] * k[i + r];
        else for (let i = -r; i <= r; i++) acc += a[mod(y + i, h) * w + x] * k[i + r];
        b[y * w + x] = acc / s;
      }
      [a, b] = [b, a];
    } else {
      const r = Math.max(1, Math.round((Math.sqrt(4 * sig * sig + 1) - 1) / 2));
      for (let p = 0; p < 3; p++) { boxPass(a, b, w, h, r, horiz); [a, b] = [b, a]; }
    }
  };
  one(sx, true); one(sy, false);
  return new F(w, h, a);
}

/** Half-resolution (box). */
export function down2(f) {
  const w = f.w >> 1, h = f.h >> 1, o = new F(w, h), s = f.d, W = f.w;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * 2) * W + x * 2; o.d[y * w + x] = (s[i] + s[i + 1] + s[i + W] + s[i + W + 1]) * 0.25; }
  return o;
}

/**
 * Height (metres) → tangent-space normal, OpenGL convention: +x = image right (+u), +y = image TOP (+v), +z out.
 * texelU / texelV = metres per pixel. Returns Float32Array(w·h·3), unit length.
 */
export function normalFromHeight(H, texelU, texelV = texelU, scale = 1) {
  const { w, h, d } = H, n = new Float32Array(w * h * 3), kx = scale / (2 * texelU), ky = scale / (2 * texelV);
  for (let y = 0; y < h; y++) {
    const ym = mod(y - 1, h) * w, yp = ((y + 1) % h) * w, yo = y * w;
    for (let x = 0; x < w; x++) {
      const xm = mod(x - 1, w), xp = (x + 1) % w;
      const dx = (d[yo + xp] - d[yo + xm]) * kx;          // ∂h/∂u
      const dy = (d[ym + x] - d[yp + x]) * ky;            // ∂h/∂v  (row −1 is up = +v)
      const l = 1 / Math.sqrt(dx * dx + dy * dy + 1), o = (yo + x) * 3;
      n[o] = -dx * l; n[o + 1] = -dy * l; n[o + 2] = l;
    }
  }
  return n;
}

/** Cavity-style ambient occlusion from a height field: how far a point sits below its blurred surroundings, at two radii. */
export function aoFromHeight(H, texel, o = {}) {
  const r1 = (o.r1 ?? 0.006) / texel, d1 = o.d1 ?? 0.004, r2 = (o.r2 ?? 0.03) / texel, d2 = o.d2 ?? 0.012, k1 = o.k1 ?? 0.55, k2 = o.k2 ?? 0.45;
  const b1 = blur(H, r1), b2 = blur(H, r2), ao = new F(H.w, H.h), d = H.d;
  for (let i = 0; i < d.length; i++) {
    const c1 = clamp((b1.d[i] - d[i]) / d1), c2 = clamp((b2.d[i] - d[i]) / d2);
    ao.d[i] = clamp(1 - k1 * c1 - k2 * c2, 0.15, 1);
  }
  return ao;
}

// ---------- output ----------
const dither = (x, y, c) => (ihash(x, y, 9000 + c) + ihash(x, y, 9100 + c) - 1) * 0.5; // triangular, ±0.5 LSB
/** Linear RGB Float32Array(w·h·3) → sRGB PNG. Optional alpha field. */
export function writeAlbedo(file, w, h, rgb, alpha = null) {
  const ch = alpha ? 4 : 3, out = new Uint8Array(w * h * ch);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    for (let c = 0; c < 3; c++) out[i * ch + c] = clamp(Math.round(l2s(clamp(rgb[i * 3 + c])) * 255 + dither(x, y, c)), 0, 255);
    if (alpha) out[i * ch + 3] = clamp(Math.round(alpha.d[i] * 255), 0, 255);
  }
  writePNG(file, w, h, out, ch);
}
export function writeNormal(file, w, h, n) {
  const out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3; for (let c = 0; c < 3; c++) out[i + c] = clamp(Math.round((n[i + c] * 0.5 + 0.5) * 255 + dither(x, y, c + 3)), 0, 255); }
  writePNG(file, w, h, out, 3);
}
/** Three linear fields → RGB PNG (no gamma). */
export function writeLinear3(file, w, h, r, g, b) {
  const out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    out[i * 3] = clamp(Math.round(r.d[i] * 255 + dither(x, y, 6)), 0, 255); out[i * 3 + 1] = clamp(Math.round(g.d[i] * 255 + dither(x, y, 7)), 0, 255); out[i * 3 + 2] = clamp(Math.round(b.d[i] * 255), 0, 255);
  }
  writePNG(file, w, h, out, 3);
}
export function writeGrey(file, w, h, f) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; out[i] = clamp(Math.round(f.d[i] * 255 + dither(x, y, 8)), 0, 255); }
  writePNG(file, w, h, out, 1);
}

export const writePNGRaw = (file, w, h, data, ch) => writePNG(file, w, h, data, ch);

// ---------- small drawing helpers ----------
/** Distance from point to segment. */
export function segDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay, t = clamp((wx * vx + wy * vy) / ((vx * vx + vy * vy) || 1));
  return Math.hypot(wx - vx * t, wy - vy * t);
}
/** Signed distance to a closed polygon (negative inside). pts: [[x,y],…]. */
export function polySDF(px, py, pts) {
  let d = 1e18, inside = false; const n = pts.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = pts[j][0], ay = pts[j][1], bx = pts[i][0], by = pts[i][1];
    const dd = segDist(px, py, ax, ay, bx, by); if (dd < d) d = dd;
    if ((ay > py) !== (by > py) && px < (bx - ax) * (py - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -d : d;
}
/** Rounded-box inside distance: >0 inside, measured from the (rounded) border. hx, hy half sizes; r corner radius. */
export function rboxInside(x, y, hx, hy, r) {
  const qx = Math.abs(x) - (hx - r), qy = Math.abs(y) - (hy - r);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  return -outside;
}
