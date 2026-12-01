// Offline preview for foliage: the same idea as lib/raster.js, plus alpha-tested cut-out cards read from the
// generated atlases (in the camera pass AND the shadow pass), two-sided card lighting with a little
// translucency, and a stand-in for the runtime tint ramp. Only used to judge flora; not part of the build.
import { writePNG } from '../lib/png.js';
import { finalizePart } from '../lib/finalize.js';
import { norm, sub, cross } from '../lib/math.js';
import { MATS } from '../materials.js';
import zlib from 'node:zlib';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const TEX = fileURLToPath(new URL('../../public/assets/tex/', import.meta.url));
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const LUT = new Float32Array(256); for (let i = 0; i < 256; i++) LUT[i] = lin(i / 255);

/** Reads PNGs written by lib/png.js (8-bit, filter 0 on every row). */
export function readPNG(file) {
  const b = fs.readFileSync(file); let o = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (o < b.length) { const len = b.readUInt32BE(o), type = b.toString('ascii', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + len); if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } else if (type === 'IDAT') idat.push(d); o += 12 + len; }
  const ch = ct === 0 ? 1 : ct === 2 ? 3 : 4, raw = zlib.inflateSync(Buffer.concat(idat)), data = new Uint8Array(w * h * ch), st = w * ch + 1;
  for (let y = 0; y < h; y++) { if (raw[y * st] !== 0) throw new Error('readPNG: only filter 0 is supported'); data.set(raw.subarray(y * st + 1, (y + 1) * st), y * w * ch); }
  return { w, h, ch, data };
}
const texCache = new Map();
function tex(name) { if (!texCache.has(name)) { const f = TEX + name + '_a.png'; texCache.set(name, fs.existsSync(f) ? readPNG(f) : null); } return texCache.get(name); }

/** Stand-in for the runtime autumn ramp. tint 0 = lingering green … 128 = gold … 255 = rust-brown. */
const RAMP = [[0, [0.135, 0.2, 0.025]], [0.3, [0.36, 0.36, 0.035]], [0.5, [0.62, 0.38, 0.03]], [0.72, [0.6, 0.22, 0.022]], [0.9, [0.36, 0.085, 0.016]], [1, [0.2, 0.07, 0.025]]];
export function leafTint(k) { const t = k / 255; for (let i = 1; i < RAMP.length; i++) if (t <= RAMP[i][0]) { const a = RAMP[i - 1], b = RAMP[i], f = (t - a[0]) / (b[0] - a[0]); return [a[1][0] + (b[1][0] - a[1][0]) * f, a[1][1] + (b[1][1] - a[1][1]) * f, a[1][2] + (b[1][2] - a[1][2]) * f]; } return RAMP[RAMP.length - 1][1]; }
const NEUTRAL = [lin(0.6), lin(0.63), lin(0.27)];
const CUT = { leaf: 1, ivy: 2, grasscard: 3, ivy_hedge: 4 };   // 1–3 alpha-tested cards, 4 an opaque tiling texture

function gather(mesh, colors) {
  const parts = []; let total = 0;
  for (const [mat, part] of mesh.parts) { if (!part.n) continue; const f = finalizePart(part, 0); parts.push({ mat, f }); total += f.n; }
  const G = { n: total, P: new Float32Array(total * 9), N: new Float32Array(total * 9), U: new Float32Array(total * 6), K: new Uint8Array(total), M: new Uint8Array(total), C: new Float32Array(total * 3), tex: [null, tex('leaf'), tex('ivy'), tex('grasscard'), tex('ivy_hedge')] };
  let o = 0;
  for (const { mat, f } of parts) {
    const col = (colors && colors[mat]) || (MATS[mat] && MATS[mat].albedo) || [0.12, 0.2, 0.08], kind = CUT[mat] && G.tex[CUT[mat]] ? CUT[mat] : 0;
    G.P.set(f.P, o * 9); G.N.set(f.N, o * 9); G.U.set(f.U, o * 6); G.K.set(f.K, o);
    for (let i = 0; i < f.n; i++) { G.M[o + i] = kind; G.C[(o + i) * 3] = col[0]; G.C[(o + i) * 3 + 1] = col[1]; G.C[(o + i) * 3 + 2] = col[2]; }
    o += f.n;
  }
  return G;
}

const mkBuf = (W, H, ids) => ({ W, H, z: new Float32Array(W * H).fill(-Infinity), id: ids ? new Int32Array(W * H).fill(-1) : null, b0: ids ? new Float32Array(W * H) : null, b1: ids ? new Float32Array(W * H) : null });
function drawTri(B, G, t, x0, y0, k0, x1, y1, k1, x2, y2, k2, a0, b0, a1, b1, a2, b2, persp) {
  const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (area === 0) return;
  const minx = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxx = Math.min(B.W - 1, Math.ceil(Math.max(x0, x1, x2)));
  const miny = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxy = Math.min(B.H - 1, Math.ceil(Math.max(y0, y1, y2)));
  if (minx > maxx || miny > maxy) return;
  const ia = 1 / area, Z = B.z, tx = G.M[t] && G.M[t] < 4 ? G.tex[G.M[t]] : null, U = G.U, u6 = t * 6;
  for (let y = miny; y <= maxy; y++) {
    const py = y + 0.5, row = y * B.W;
    for (let x = minx; x <= maxx; x++) {
      const px = x + 0.5;
      const w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) * ia, w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) * ia, w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const k = w0 * k0 + w1 * k1 + w2 * k2, i = row + x; if (k <= Z[i]) continue;
      let c0 = w0, c1 = w1, c2 = w2; if (persp) { c0 *= k0 / k; c1 *= k1 / k; c2 *= k2 / k; }
      const q0 = c0 * a0 + c1 * a1 + c2 * a2, q1 = c0 * b0 + c1 * b1 + c2 * b2;
      if (tx) {
        const q2 = 1 - q0 - q1, u = U[u6] * q0 + U[u6 + 2] * q1 + U[u6 + 4] * q2, v = U[u6 + 1] * q0 + U[u6 + 3] * q1 + U[u6 + 5] * q2;
        const ix = Math.min(tx.w - 1, Math.max(0, Math.floor(u * tx.w))), iy = Math.min(tx.h - 1, Math.max(0, Math.floor((1 - v) * tx.h)));
        if (tx.data[(iy * tx.w + ix) * 4 + 3] < 128) continue;
      }
      Z[i] = k; if (B.id) { B.id[i] = t; B.b0[i] = q0; B.b1[i] = q1; }
    }
  }
}

function renderView(G, cam, o) {
  const ss = o.ss ?? 2, W = (o.w ?? 1100) * ss, H = (o.h ?? 800) * ss, asp = W / H;
  const eye = cam.eye, fwd = norm(sub(cam.target, eye)), rt = norm(cross(fwd, cam.up || [0, 1, 0])), up = cross(rt, fwd);
  const ortho = cam.ortho || 0, th = Math.tan(((cam.fov ?? 45) * Math.PI / 180) / 2), near = 0.05, B = mkBuf(W, H, true), P = G.P;
  const proj = (x, y, z) => (ortho ? [(x / (ortho * 0.5 * asp) * 0.5 + 0.5) * W, (0.5 - y / (ortho * 0.5) * 0.5) * H, -z] : [(x / (z * th * asp) * 0.5 + 0.5) * W, (0.5 - y / (z * th) * 0.5) * H, 1 / z]);
  const v = [[0, 0, 0, 1, 0], [0, 0, 0, 0, 1], [0, 0, 0, 0, 0]];
  for (let t = 0; t < G.n; t++) {
    let behind = 0;
    for (let c = 0; c < 3; c++) { const dx = P[t * 9 + c * 3] - eye[0], dy = P[t * 9 + c * 3 + 1] - eye[1], dz = P[t * 9 + c * 3 + 2] - eye[2]; v[c][0] = dx * rt[0] + dy * rt[1] + dz * rt[2]; v[c][1] = dx * up[0] + dy * up[1] + dz * up[2]; v[c][2] = dx * fwd[0] + dy * fwd[1] + dz * fwd[2]; if (!ortho && v[c][2] < near) behind++; }
    if (behind === 3) continue;
    if (behind === 0) { const a = proj(v[0][0], v[0][1], v[0][2]), b = proj(v[1][0], v[1][1], v[1][2]), c = proj(v[2][0], v[2][1], v[2][2]); drawTri(B, G, t, a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], 1, 0, 0, 1, 0, 0, !ortho); }
    else {
      const poly = [];
      for (let c = 0; c < 3; c++) { const p = v[c], q = v[(c + 1) % 3], pin = p[2] >= near, qin = q[2] >= near; if (pin) poly.push(p.slice()); if (pin !== qin) { const s = (near - p[2]) / (q[2] - p[2]); poly.push(p.map((val, i) => val + (q[i] - val) * s)); } }
      const pr = poly.map((p) => proj(p[0], p[1], Math.max(p[2], near)));
      for (let i = 1; i + 1 < poly.length; i++) drawTri(B, G, t, pr[0][0], pr[0][1], pr[0][2], pr[i][0], pr[i][1], pr[i][2], pr[i + 1][0], pr[i + 1][1], pr[i + 1][2], poly[0][3], poly[0][4], poly[i][3], poly[i][4], poly[i + 1][3], poly[i + 1][4], true);
    }
  }
  const L = norm(o.sun || [-0.72, 0.42, 0.55]); let lr = norm(cross(L, [0, 1, 0])); const lu = cross(lr, L);
  const SM = o.shadows === false ? 0 : (o.sm ?? 3072); let S = null, sx0 = 0, sy0 = 0, sxs = 1, sys = 1;
  if (SM) {
    let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
    for (let i = 0; i < G.n * 3; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = x * lr[0] + y * lr[1] + z * lr[2], b = x * lu[0] + y * lu[1] + z * lu[2]; if (a < mnx) mnx = a; if (a > mxx) mxx = a; if (b < mny) mny = b; if (b > mxy) mxy = b; }
    if (o.shadowBox) { mnx = Math.max(mnx, -o.shadowBox); mxx = Math.min(mxx, o.shadowBox); mny = Math.max(mny, -o.shadowBox); mxy = Math.min(mxy, o.shadowBox); }
    sx0 = mnx; sy0 = mny; sxs = SM / (mxx - mnx + 1e-6); sys = SM / (mxy - mny + 1e-6); S = mkBuf(SM, SM, false);
    for (let t = 0; t < G.n; t++) { const q = []; for (let c = 0; c < 3; c++) { const x = P[t * 9 + c * 3], y = P[t * 9 + c * 3 + 1], z = P[t * 9 + c * 3 + 2]; q.push((x * lr[0] + y * lr[1] + z * lr[2] - sx0) * sxs, (x * lu[0] + y * lu[1] + z * lu[2] - sy0) * sys, x * L[0] + y * L[1] + z * L[2]); } drawTri(S, G, t, q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8], 1, 0, 0, 1, 0, 0, false); }
  }
  const out = new Float32Array(W * H * 3), N = G.N, C = G.C, U = G.U;
  const sunC = o.sunColor || [2.5, 1.95, 1.3], skyC = [0.3, 0.42, 0.68], gndC = [0.28, 0.24, 0.19], amb = o.ambient ?? 0.55, bg = o.bg;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, t = B.id[i];
    if (t < 0) { const g = y / H; if (bg) { out[i * 3] = bg[0]; out[i * 3 + 1] = bg[1]; out[i * 3 + 2] = bg[2]; } else { out[i * 3] = 0.5 + 0.28 * g; out[i * 3 + 1] = 0.6 + 0.2 * g; out[i * 3 + 2] = 0.75 + 0.08 * g; } continue; }
    const b0 = B.b0[i], b1 = B.b1[i], b2 = 1 - b0 - b1, o9 = t * 9, mk = G.M[t], kind = mk === 4 ? 0 : mk;
    const px = P[o9] * b0 + P[o9 + 3] * b1 + P[o9 + 6] * b2, py = P[o9 + 1] * b0 + P[o9 + 4] * b1 + P[o9 + 7] * b2, pz = P[o9 + 2] * b0 + P[o9 + 5] * b1 + P[o9 + 8] * b2;
    let nx = N[o9] * b0 + N[o9 + 3] * b1 + N[o9 + 6] * b2, ny = N[o9 + 1] * b0 + N[o9 + 4] * b1 + N[o9 + 7] * b2, nz = N[o9 + 2] * b0 + N[o9 + 5] * b1 + N[o9 + 8] * b2;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const ex = P[o9 + 3] - P[o9], ey = P[o9 + 4] - P[o9 + 1], ez = P[o9 + 5] - P[o9 + 2], fx = P[o9 + 6] - P[o9], fy = P[o9 + 7] - P[o9 + 1], fz = P[o9 + 8] - P[o9 + 2];
    const gx = ey * fz - ez * fy, gy = ez * fx - ex * fz, gz = ex * fy - ey * fx;
    const vx = ortho ? -fwd[0] : eye[0] - px, vy = ortho ? -fwd[1] : eye[1] - py, vz = ortho ? -fwd[2] : eye[2] - pz;
    let back = gx * vx + gy * vy + gz * vz < 0;
    if (kind && back) { nx = -nx; ny = -ny; nz = -nz; back = false; }
    let sh = 1;
    if (S) {
      const bo = kind ? 0.1 : 0.03, bx = px + nx * bo, by = py + ny * bo, bz = pz + nz * bo;
      const u = (bx * lr[0] + by * lr[1] + bz * lr[2] - sx0) * sxs, w = (bx * lu[0] + by * lu[1] + bz * lu[2] - sy0) * sys, d = bx * L[0] + by * L[1] + bz * L[2];
      let lit = 0, cnt = 0;
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const ux = Math.floor(u + k * 0.75), uy = Math.floor(w + j * 0.75); cnt++; if (ux < 0 || uy < 0 || ux >= SM || uy >= SM) { lit++; continue; } if (S.z[uy * SM + ux] <= d + (kind ? 0.12 : 0.04)) lit++; }
      sh = lit / cnt;
    }
    const d = nx * L[0] + ny * L[1] + nz * L[2], h = ny * 0.5 + 0.5;
    let ar = C[t * 3], ag = C[t * 3 + 1], ab = C[t * 3 + 2], trans = 0;
    if (mk === 4) {
      const tx = G.tex[4], u6 = t * 6, u = U[u6] * b0 + U[u6 + 2] * b1 + U[u6 + 4] * b2, vv = U[u6 + 1] * b0 + U[u6 + 3] * b1 + U[u6 + 5] * b2;
      const ix = Math.floor((u - Math.floor(u)) * tx.w) % tx.w, iy = Math.floor((1 - (vv - Math.floor(vv))) * tx.h) % tx.h, q = (iy * tx.w + ix) * tx.ch;
      ar = LUT[tx.data[q]]; ag = LUT[tx.data[q + 1]]; ab = LUT[tx.data[q + 2]];
    }
    if (kind) {
      const tx = G.tex[kind], u6 = t * 6, u = U[u6] * b0 + U[u6 + 2] * b1 + U[u6 + 4] * b2, vv = U[u6 + 1] * b0 + U[u6 + 3] * b1 + U[u6 + 5] * b2;
      const ix = Math.min(tx.w - 1, Math.max(0, Math.floor(u * tx.w))), iy = Math.min(tx.h - 1, Math.max(0, Math.floor((1 - vv) * tx.h))), q = (iy * tx.w + ix) * 4;
      ar = LUT[tx.data[q]]; ag = LUT[tx.data[q + 1]]; ab = LUT[tx.data[q + 2]]; trans = 0.55;
      if (kind === 1) { const tc = leafTint(G.K[t]), lum = (ar / NEUTRAL[0] + ag / NEUTRAL[1] + ab / NEUTRAL[2]) / 3; ar = tc[0] * (0.35 * lum + 0.65 * ar / NEUTRAL[0]); ag = tc[1] * (0.35 * lum + 0.65 * ag / NEUTRAL[1]); ab = tc[2] * (0.35 * lum + 0.65 * ab / NEUTRAL[2]); }
      else { const f = 0.75 + 0.5 * G.K[t] / 255; ar *= f; ag *= f; ab *= f; }
    }
    const dif = Math.max(0, d) * sh + trans * Math.max(0, -d) * sh;
    const alb = [ar, ag, ab];
    for (let c = 0; c < 3; c++) { let col = alb[c] * (sunC[c] * dif + (gndC[c] + (skyC[c] - gndC[c]) * h) * amb * (kind ? 0.8 : 1)); if (back) col = c === 1 ? col * 0.15 : 0.6 + col * 0.4; out[i * 3 + c] = col; }
  }
  const w = W / ss, hgt = H / ss, img = new Uint8Array(w * hgt * 4);
  for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < ss; j++) for (let k = 0; k < ss; k++) { const i = ((y * ss + j) * W + x * ss + k) * 3; r += out[i]; g += out[i + 1]; b += out[i + 2]; }
    const tm = (val) => { val /= ss * ss; val = (val * (2.51 * val + 0.03)) / (val * (2.43 * val + 0.59) + 0.14); return Math.round(255 * Math.min(1, Math.max(0, val)) ** (1 / 2.2)); };
    const q = (y * w + x) * 4; img[q] = tm(r); img[q + 1] = tm(g); img[q + 2] = tm(b); img[q + 3] = 255;
  }
  return { img, w, h: hgt };
}

/** Same signature as lib/raster.js preview(): one camera or an array (tiled into a contact sheet). */
export function fpreview(file, mesh, cams, o = {}) {
  const G = gather(mesh, o.colors), list = Array.isArray(cams) ? cams : [cams], views = list.map((c) => renderView(G, c, o));
  const cols = o.cols ?? Math.min(list.length, 3), rows = Math.ceil(list.length / cols), w = views[0].w, h = views[0].h;
  const sheet = new Uint8Array(w * cols * h * rows * 4).fill(255);
  views.forEach((v, i) => { const cx = (i % cols) * w, cy = Math.floor(i / cols) * h; for (let y = 0; y < h; y++) sheet.set(v.img.subarray(y * w * 4, (y + 1) * w * 4), ((cy + y) * w * cols + cx) * 4); });
  writePNG(file, w * cols, h * rows, sheet, 4);
  return { tris: G.n };
}
