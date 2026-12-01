// Offline software renderer for look-checking generated geometry without a browser.
// Smooth shading, sun shadows, sky ambient. Back faces are painted magenta so winding mistakes are obvious.
import { writePNG } from './png.js';
import { finalizePart } from './finalize.js';
import { norm, sub, cross, dot } from './math.js';
import { MATS } from '../materials.js';

const mkBuf = (W, H, ids) => ({ W, H, z: new Float32Array(W * H).fill(-Infinity), id: ids ? new Int32Array(W * H).fill(-1) : null, b0: ids ? new Float32Array(W * H) : null, b1: ids ? new Float32Array(W * H) : null });

function drawTri(B, x0, y0, k0, x1, y1, k1, x2, y2, k2, id, a0, b0, a1, b1, a2, b2, persp) {
  const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (area === 0) return;
  const minx = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxx = Math.min(B.W - 1, Math.ceil(Math.max(x0, x1, x2)));
  const miny = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxy = Math.min(B.H - 1, Math.ceil(Math.max(y0, y1, y2)));
  if (minx > maxx || miny > maxy) return;
  const ia = 1 / area, Z = B.z;
  for (let y = miny; y <= maxy; y++) {
    const py = y + 0.5, row = y * B.W;
    for (let x = minx; x <= maxx; x++) {
      const px = x + 0.5;
      const w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) * ia, w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) * ia, w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const k = w0 * k0 + w1 * k1 + w2 * k2, i = row + x;
      if (k <= Z[i]) continue;
      Z[i] = k;
      if (B.id) {
        let c0 = w0, c1 = w1, c2 = w2;
        if (persp) { c0 *= k0 / k; c1 *= k1 / k; c2 *= k2 / k; }
        B.id[i] = id; B.b0[i] = c0 * a0 + c1 * a1 + c2 * a2; B.b1[i] = c0 * b0 + c1 * b1 + c2 * b2;
      }
    }
  }
}

/** Gather a Mesh (or already-finalized soups) into flat arrays. */
function gather(mesh, colors) {
  const soups = [];
  let total = 0;
  for (const [mat, part] of mesh.parts) {
    if (!part.n) continue;
    const f = finalizePart(part, 0);
    const col = (colors && colors[mat]) || (MATS[mat] && MATS[mat].albedo) || [0.6, 0.6, 0.6];
    // drop collide-only triangles
    let keep = 0; for (let i = 0; i < f.n; i++) if (!(f.F[i] & 16)) { if (keep !== i) { f.P.copyWithin(keep * 9, i * 9, i * 9 + 9); f.N.copyWithin(keep * 9, i * 9, i * 9 + 9); } keep++; }
    soups.push({ P: f.P.subarray(0, keep * 9), N: f.N.subarray(0, keep * 9), n: keep, col }); total += keep;
  }
  const P = new Float32Array(total * 9), N = new Float32Array(total * 9), C = new Float32Array(total * 3);
  let o = 0;
  for (const s of soups) { P.set(s.P, o * 9); N.set(s.N, o * 9); for (let i = 0; i < s.n; i++) { C[(o + i) * 3] = s.col[0]; C[(o + i) * 3 + 1] = s.col[1]; C[(o + i) * 3 + 2] = s.col[2]; } o += s.n; }
  return { P, N, C, n: total };
}

function renderView(G, cam, o) {
  const ss = o.ss ?? 2, W = (o.w ?? 1280) * ss, H = (o.h ?? 800) * ss, asp = W / H;
  const eye = cam.eye, fwd = norm(sub(cam.target, eye)), rt = norm(cross(fwd, cam.up || [0, 1, 0])), up = cross(rt, fwd);
  const ortho = cam.ortho || 0, th = Math.tan(((cam.fov ?? 50) * Math.PI / 180) / 2), near = 0.05;
  const B = mkBuf(W, H, true), P = G.P;
  const proj = (x, y, z) => (ortho ? [(x / (ortho * 0.5 * asp) * 0.5 + 0.5) * W, (0.5 - y / (ortho * 0.5) * 0.5) * H, -z] : [(x / (z * th * asp) * 0.5 + 0.5) * W, (0.5 - y / (z * th) * 0.5) * H, 1 / z]);
  const v = [[0, 0, 0, 1, 0], [0, 0, 0, 0, 1], [0, 0, 0, 0, 0]];
  for (let t = 0; t < G.n; t++) {
    let behind = 0;
    for (let c = 0; c < 3; c++) {
      const dx = P[t * 9 + c * 3] - eye[0], dy = P[t * 9 + c * 3 + 1] - eye[1], dz = P[t * 9 + c * 3 + 2] - eye[2];
      v[c][0] = dx * rt[0] + dy * rt[1] + dz * rt[2]; v[c][1] = dx * up[0] + dy * up[1] + dz * up[2]; v[c][2] = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
      if (!ortho && v[c][2] < near) behind++;
    }
    if (behind === 3) continue;
    if (behind === 0) {
      const a = proj(v[0][0], v[0][1], v[0][2]), b = proj(v[1][0], v[1][1], v[1][2]), c = proj(v[2][0], v[2][1], v[2][2]);
      drawTri(B, a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], t, 1, 0, 0, 1, 0, 0, !ortho);
    } else { // clip against the near plane
      const poly = [];
      for (let c = 0; c < 3; c++) {
        const p = v[c], q = v[(c + 1) % 3], pin = p[2] >= near, qin = q[2] >= near;
        if (pin) poly.push(p.slice());
        if (pin !== qin) { const s = (near - p[2]) / (q[2] - p[2]); poly.push(p.map((val, i) => val + (q[i] - val) * s)); }
      }
      const pr = poly.map((p) => proj(p[0], p[1], Math.max(p[2], near)));
      for (let i = 1; i + 1 < poly.length; i++) drawTri(B, pr[0][0], pr[0][1], pr[0][2], pr[i][0], pr[i][1], pr[i][2], pr[i + 1][0], pr[i + 1][1], pr[i + 1][2], t, poly[0][3], poly[0][4], poly[i][3], poly[i][4], poly[i + 1][3], poly[i + 1][4], true);
    }
  }
  // shadow map
  const L = norm(o.sun || [-0.72, 0.42, 0.55]);
  let lr = cross(L, [0, 1, 0]); lr = norm(lr); const lu = cross(lr, L);
  const SM = o.shadows === false ? 0 : (o.sm ?? 3072);
  let S = null, sx0 = 0, sy0 = 0, sxs = 1, sys = 1;
  if (SM) {
    let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
    for (let i = 0; i < G.n * 3; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; const a = x * lr[0] + y * lr[1] + z * lr[2], b = x * lu[0] + y * lu[1] + z * lu[2]; if (a < mnx) mnx = a; if (a > mxx) mxx = a; if (b < mny) mny = b; if (b > mxy) mxy = b; }
    sx0 = mnx; sy0 = mny; sxs = SM / (mxx - mnx + 1e-6); sys = SM / (mxy - mny + 1e-6);
    S = mkBuf(SM, SM, false);
    for (let t = 0; t < G.n; t++) {
      const q = [];
      for (let c = 0; c < 3; c++) { const x = P[t * 9 + c * 3], y = P[t * 9 + c * 3 + 1], z = P[t * 9 + c * 3 + 2]; q.push((x * lr[0] + y * lr[1] + z * lr[2] - sx0) * sxs, (x * lu[0] + y * lu[1] + z * lu[2] - sy0) * sys, x * L[0] + y * L[1] + z * L[2]); }
      drawTri(S, q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8], 0, 0, 0, 0, 0, 0, 0, false);
    }
  }
  // shade
  const out = new Float32Array(W * H * 3), N = G.N, C = G.C;
  const sunC = o.sunColor || [2.3, 1.85, 1.3], skyC = [0.32, 0.44, 0.7], gndC = [0.3, 0.25, 0.2], amb = o.ambient ?? 0.5;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, t = B.id[i];
    if (t < 0) { const g = y / H; out[i * 3] = 0.52 + 0.25 * g; out[i * 3 + 1] = 0.6 + 0.2 * g; out[i * 3 + 2] = 0.72 + 0.1 * g; continue; }
    const b0 = B.b0[i], b1 = B.b1[i], b2 = 1 - b0 - b1, o9 = t * 9;
    const px = P[o9] * b0 + P[o9 + 3] * b1 + P[o9 + 6] * b2, py = P[o9 + 1] * b0 + P[o9 + 4] * b1 + P[o9 + 7] * b2, pz = P[o9 + 2] * b0 + P[o9 + 5] * b1 + P[o9 + 8] * b2;
    let nx = N[o9] * b0 + N[o9 + 3] * b1 + N[o9 + 6] * b2, ny = N[o9 + 1] * b0 + N[o9 + 4] * b1 + N[o9 + 7] * b2, nz = N[o9 + 2] * b0 + N[o9 + 5] * b1 + N[o9 + 8] * b2;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    // geometric normal for the back-face test
    const ex = P[o9 + 3] - P[o9], ey = P[o9 + 4] - P[o9 + 1], ez = P[o9 + 5] - P[o9 + 2], fx = P[o9 + 6] - P[o9], fy = P[o9 + 7] - P[o9 + 1], fz = P[o9 + 8] - P[o9 + 2];
    const gx = ey * fz - ez * fy, gy = ez * fx - ex * fz, gz = ex * fy - ey * fx;
    const vx = ortho ? -fwd[0] : eye[0] - px, vy = ortho ? -fwd[1] : eye[1] - py, vz = ortho ? -fwd[2] : eye[2] - pz;
    const back = gx * vx + gy * vy + gz * vz < 0;
    let sh = 1;
    if (S) {
      const bx = px + nx * 0.03, by = py + ny * 0.03, bz = pz + nz * 0.03;
      const u = (bx * lr[0] + by * lr[1] + bz * lr[2] - sx0) * sxs, w = (bx * lu[0] + by * lu[1] + bz * lu[2] - sy0) * sys, d = bx * L[0] + by * L[1] + bz * L[2];
      let lit = 0, cnt = 0;
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const ux = Math.floor(u + k * 0.75), uy = Math.floor(w + j * 0.75); cnt++;
        if (ux < 0 || uy < 0 || ux >= SM || uy >= SM) { lit++; continue; }
        if (S.z[uy * SM + ux] <= d + 0.04) lit++;
      }
      sh = lit / cnt;
    }
    const ndl = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]) * sh, h = ny * 0.5 + 0.5;
    for (let c = 0; c < 3; c++) {
      let col = C[t * 3 + c] * (sunC[c] * ndl + (gndC[c] + (skyC[c] - gndC[c]) * h) * amb);
      if (back) col = c === 1 ? col * 0.15 : 0.6 + col * 0.4;
      out[i * 3 + c] = col;
    }
  }
  // resolve
  const w = W / ss, hgt = H / ss, img = new Uint8Array(w * hgt * 4);
  for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < ss; j++) for (let k = 0; k < ss; k++) { const i = ((y * ss + j) * W + x * ss + k) * 3; r += out[i]; g += out[i + 1]; b += out[i + 2]; }
    const tm = (v) => { v /= ss * ss; v = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14); return Math.round(255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2)); };
    const q = (y * w + x) * 4; img[q] = tm(r); img[q + 1] = tm(g); img[q + 2] = tm(b); img[q + 3] = 255;
  }
  return { img, w, h: hgt };
}

/**
 * Render one or several views of a Mesh to a PNG (several views are tiled into a contact sheet).
 * cams: {eye, target, fov=50, ortho?} or an array of them.  o: {w, h, ss, sun, colors, cols, shadows}
 */
export function preview(file, mesh, cams, o = {}) {
  const G = gather(mesh, o.colors), list = Array.isArray(cams) ? cams : [cams];
  const views = list.map((c) => renderView(G, c, o));
  const cols = o.cols ?? Math.min(list.length, 3), rows = Math.ceil(list.length / cols), w = views[0].w, h = views[0].h;
  const sheet = new Uint8Array(w * cols * h * rows * 4).fill(255);
  views.forEach((v, i) => { const cx = (i % cols) * w, cy = Math.floor(i / cols) * h; for (let y = 0; y < h; y++) sheet.set(v.img.subarray(y * w * 4, (y + 1) * w * 4), ((cy + y) * w * cols + cx) * 4); });
  writePNG(file, w * cols, h * rows, sheet, 4);
  return { tris: G.n };
}

/** Convenience: orbit camera looking at the mesh centre. az (deg, 0 = from +Z), el (deg), dist as a multiple of the bounding radius. */
export function orbit(mesh, az = 30, el = 15, k = 2.2, fov = 40) {
  const { lo, hi } = mesh.bounds(), c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const r = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, a = az * Math.PI / 180, e = el * Math.PI / 180;
  return { eye: [c[0] + Math.sin(a) * Math.cos(e) * r * k, c[1] + Math.sin(e) * r * k, c[2] + Math.cos(a) * Math.cos(e) * r * k], target: c, fov };
}
