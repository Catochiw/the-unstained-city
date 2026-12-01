// Lit previews for judging a texture set the way the engine will show it: normal-mapped, raking warm sun,
// cool sky fill, GGX specular. Left: top-down 2×2 tiles. Right: grazing perspective toward the sun.
import { F, clamp, l2s, mod } from './img.js';
import { writePNG } from '../lib/png.js';

const n3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
// tangent space: x = +u (image right), y = +v (image top), z = surface normal
export const SUN = n3([-0.664, 0.664, 0.342]);            // 20° above the surface, from the upper left
const SUNE = [4.6, 3.65, 2.5];                             // sun irradiance (white Lambert at normal incidence → /π)
const SKYE = [0.19, 0.24, 0.33];                            // sky fill (already divided by π)
const ZEN = [0.22, 0.33, 0.55], HOR = [0.62, 0.58, 0.52], GND = [0.10, 0.09, 0.08];

/** Shade one sample. Writes linear RGB into out[o..o+2]. */
function shade(out, o, ar, ag, ab, nx, ny, nz, rough, metal, ao, vx, vy, vz) {
  const nl = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= nl; ny *= nl; nz *= nl;
  const NdL = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]), NdV = Math.max(1e-3, nx * vx + ny * vy + nz * vz);
  let hx = SUN[0] + vx, hy = SUN[1] + vy, hz = SUN[2] + vz; const hl = 1 / (Math.hypot(hx, hy, hz) || 1); hx *= hl; hy *= hl; hz *= hl;
  const NdH = Math.max(0, nx * hx + ny * hy + nz * hz), VdH = Math.max(0, vx * hx + vy * hy + vz * hz);
  const a = Math.max(0.02, rough * rough), a2 = a * a, dd = NdH * NdH * (a2 - 1) + 1, D = a2 / (Math.PI * dd * dd);
  const k = (rough + 1) * (rough + 1) / 8, G = (NdL / (NdL * (1 - k) + k)) * (NdV / (NdV * (1 - k) + k));
  const fw = (1 - VdH) ** 5, specK = D * G / Math.max(4 * NdL * NdV, 1e-4);
  // reflection of a simple sky for ambient specular
  const rx = 2 * NdV * nx - vx, ry = 2 * NdV * ny - vy, rz = 2 * NdV * nz - vz;
  const up = clamp(rz), dn = clamp(-rz * 3);
  // Karis' mobile env BRDF
  const r0 = -rough + 1, r1 = -0.0275 * rough + 0.0425, r2 = -0.572 * rough + 1.04, r3 = 0.022 * rough - 0.04;
  const a004 = Math.min(r0 * r0, 2 ** (-9.28 * NdV)) * r0 + r1, eA = -1.04 * a004 + r2, eB = 1.04 * a004 + r3;
  const amb = (0.62 + 0.38 * nz) * ao, kd = 1 - metal, alb = [ar, ag, ab];
  for (let c = 0; c < 3; c++) {
    const F0 = 0.04 + (alb[c] - 0.04) * metal, Fr = F0 + (1 - F0) * fw;
    let env = HOR[c] + (ZEN[c] - HOR[c]) * Math.sqrt(up); env += (GND[c] - env) * dn;
    env += ((HOR[c] + ZEN[c]) * 0.4 - env) * rough * 0.8;          // rough surfaces see a blurred sky
    out[o + c] = (kd * alb[c] / Math.PI + specK * Fr) * SUNE[c] * NdL + kd * alb[c] * SKYE[c] * amb + env * (F0 * eA + eB) * ao;
  }
}
const tone = (v) => { v *= 0.78; v = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14); return clamp(Math.round(l2s(clamp(v)) * 255), 0, 255); };

/** Shade a whole tile seen from straight above. Returns Float32Array(w·h·3). */
function shadeTile(s) {
  const { w, h } = s, out = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) shade(out, i * 3, s.alb[i * 3], s.alb[i * 3 + 1], s.alb[i * 3 + 2], s.nrm[i * 3], s.nrm[i * 3 + 1], s.nrm[i * 3 + 2], s.rough.d[i], s.metal.d[i], s.ao.d[i], 0, 0, 1);
  return out;
}

function buildPyr(s) {
  // 9 interleaved channels: albedo, normal, rough, metal, ao. Level 0 is half resolution for 2048² sets (enough for the view).
  let w = s.w, h = s.h, c = new Float32Array(w * h * 9);
  for (let i = 0; i < w * h; i++) { const o = i * 9; c[o] = s.alb[i * 3]; c[o + 1] = s.alb[i * 3 + 1]; c[o + 2] = s.alb[i * 3 + 2]; c[o + 3] = s.nrm[i * 3]; c[o + 4] = s.nrm[i * 3 + 1]; c[o + 5] = s.nrm[i * 3 + 2]; c[o + 6] = s.rough.d[i]; c[o + 7] = s.metal.d[i]; c[o + 8] = s.ao.d[i]; }
  const levels = [{ w, h, c }];
  while (w > 4 && h > 4) {
    const W = w >> 1, H = h >> 1, d = new Float32Array(W * H * 9);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 9; k++) { const i = ((y * 2) * w + x * 2) * 9 + k; d[(y * W + x) * 9 + k] = (c[i] + c[i + 9] + c[i + w * 9] + c[i + w * 9 + 9]) * 0.25; }
    levels.push({ w: W, h: H, c: d }); w = W; h = H; c = d;
  }
  return levels;
}
const tmp = new Float32Array(18);
function bil(L, u, v, o) {
  const x = u * L.w - 0.5, y = v * L.h - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0;
  const X0 = mod(x0, L.w), X1 = (X0 + 1) % L.w, Y0 = mod(y0, L.h), Y1 = (Y0 + 1) % L.h, c = L.c;
  const a = (Y0 * L.w + X0) * 9, b = (Y0 * L.w + X1) * 9, d = (Y1 * L.w + X0) * 9, e = (Y1 * L.w + X1) * 9;
  for (let k = 0; k < 9; k++) { const t = c[a + k] + (c[b + k] - c[a + k]) * tx, q = c[d + k] + (c[e + k] - c[d + k]) * tx; tmp[o + k] = t + (q - t) * ty; }
}

/** Grazing view of an infinite plane covered with the tile, looking toward the sun. */
function perspective(s, W, Hh, wall) {
  const levels = buildPyr(s), img = new Uint8Array(W * Hh * 3);
  const camH = wall ? 2.2 : 1.6, pitch = (wall ? -16 : -15) * Math.PI / 180, th = Math.tan((wall ? 44 : 50) * Math.PI / 360);
  const lxy = n3([SUN[0], SUN[1], 0]), f = [lxy[0] * Math.cos(pitch), lxy[1] * Math.cos(pitch), Math.sin(pitch)];
  const r = n3([f[1], -f[0], 0]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const texel = s.tile[0] / s.w, pixA = 2 * th / Hh, col = [0, 0, 0];
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const sx = ((x + 0.5) / W * 2 - 1) * th * W / Hh, sy = (1 - (y + 0.5) / Hh * 2) * th;
    const d = n3([f[0] + r[0] * sx + u[0] * sy, f[1] + r[1] * sx + u[1] * sy, f[2] + r[2] * sx + u[2] * sy]), o = (y * W + x) * 3;
    if (d[2] > -2e-3) { const g = clamp(d[2] * 3 + 0.1); for (let c = 0; c < 3; c++) img[o + c] = tone(HOR[c] * 1.5 + (ZEN[c] * 1.3 - HOR[c] * 1.5) * Math.sqrt(g)); continue; }
    const t = camH / -d[2], px = d[0] * t, py = d[1] * t;
    const fpP = t * pixA, fpA = fpP / -d[2], lod = Math.log2(Math.max(1e-9, Math.sqrt(fpP * fpA) / texel));
    const l = clamp(lod, 0, levels.length - 1.001), l0 = Math.floor(l), lf = l - l0;
    const uu = px / s.tile[0], vv = 1 - py / s.tile[1];
    bil(levels[l0], uu, vv, 0); bil(levels[l0 + 1], uu, vv, 9);
    for (let k = 0; k < 9; k++) tmp[k] += (tmp[9 + k] - tmp[k]) * lf;
    const nlen = Math.min(1, Math.hypot(tmp[3], tmp[4], tmp[5])), a = tmp[6] * tmp[6];
    const rough = Math.sqrt(Math.min(1, Math.sqrt(a * a + (1 - nlen) / Math.max(nlen, 0.05) * 0.5)));   // Toksvig-style widening
    shade(col, 0, tmp[0], tmp[1], tmp[2], tmp[3], tmp[4], tmp[5], rough, tmp[7], tmp[8], -d[0], -d[1], -d[2]);
    const haze = 1 - Math.exp(-t / 90);
    for (let c = 0; c < 3; c++) img[o + c] = tone(col[c] + (HOR[c] * 1.4 - col[c]) * haze);
  }
  return img;
}

/**
 * Write `<file>_lit.png` (top-down + grazing) and `<file>_crop.png` (1:1 texel crop of the lit tile).
 * o.tiles (default 2), o.persp (default true), o.wall (grazing view tuned for a wall), o.transmit (backlit glass: show albedo as light).
 */
export function litPreview(s, base, o = {}) {
  const { w, h } = s, tiles = o.tiles ?? 2;
  let sh;
  if (o.transmit) { sh = new Float32Array(w * h * 3); for (let i = 0; i < w * h * 3; i++) sh[i] = s.alb[i] * 1.9; }
  else sh = shadeTile(s);
  // top-down panel
  const k = Math.max(1, Math.round(Math.max(w, h) * tiles / 1024)), pw = Math.floor(w * tiles / k), ph = Math.floor(h * tiles / k);
  const top = new Uint8Array(pw * ph * 3);
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const q = (((y * k + j) % h) * w + (x * k + i) % w) * 3; r += sh[q]; g += sh[q + 1]; b += sh[q + 2]; }
    const q = (y * pw + x) * 3, n = 1 / (k * k); top[q] = tone(r * n); top[q + 1] = tone(g * n); top[q + 2] = tone(b * n);
  }
  const doP = o.persp !== false && !o.transmit, PW = 1024, PH = 640, per = doP ? perspective(s, PW, PH, o.wall) : null;
  const gap = 12, W = pw + (doP ? gap + PW : 0), H = Math.max(ph, doP ? PH : 0), sheet = new Uint8Array(W * H * 3).fill(24);
  for (let y = 0; y < ph; y++) sheet.set(top.subarray(y * pw * 3, (y + 1) * pw * 3), (y * W) * 3);
  if (doP) for (let y = 0; y < PH; y++) sheet.set(per.subarray(y * PW * 3, (y + 1) * PW * 3), (y * W + pw + gap) * 3);
  writePNG(`${base}_lit.png`, W, H, sheet, 3);
  // 1:1 crop
  const cw = Math.min(w, 768), chh = Math.min(h, 768), ox = o.cropX ?? Math.floor(w * 0.13), oy = o.cropY ?? Math.floor(h * 0.21), crop = new Uint8Array(cw * chh * 3);
  for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) { const q = (((y + oy) % h) * w + (x + ox) % w) * 3, p = (y * cw + x) * 3; crop[p] = tone(sh[q]); crop[p + 1] = tone(sh[q + 1]); crop[p + 2] = tone(sh[q + 2]); }
  writePNG(`${base}_crop.png`, cw, chh, crop, 3);
}

/** Flat sheet of the raw maps side by side (albedo | normal | AO | roughness), downsampled, for sanity checks. */
export function mapSheet(s, file) {
  const k = Math.max(1, Math.round(Math.max(s.w, s.h) / 512)), pw = Math.floor(s.w / k), ph = Math.floor(s.h / k), W = pw * 4 + 36, sheet = new Uint8Array(W * ph * 3).fill(24);
  const put = (col, fn) => { for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { const i = (y * k) * s.w + x * k, c = fn(i), q = (y * W + col * (pw + 12) + x) * 3; sheet[q] = c[0]; sheet[q + 1] = c[1]; sheet[q + 2] = c[2]; } };
  const b = (v) => clamp(Math.round(v * 255), 0, 255);
  put(0, (i) => [b(l2s(clamp(s.alb[i * 3]))), b(l2s(clamp(s.alb[i * 3 + 1]))), b(l2s(clamp(s.alb[i * 3 + 2])))]);
  put(1, (i) => [b(s.nrm[i * 3] * 0.5 + 0.5), b(s.nrm[i * 3 + 1] * 0.5 + 0.5), b(s.nrm[i * 3 + 2] * 0.5 + 0.5)]);
  put(2, (i) => { const v = b(s.ao.d[i]); return [v, v, v]; });
  put(3, (i) => { const v = b(s.rough.d[i]); return [v, v, b(s.metal.d[i])]; });
  writePNG(file, W, ph, sheet, 3);
}
