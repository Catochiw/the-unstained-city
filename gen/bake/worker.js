// Bake worker: traces rays against the shared BVH. Two phases: 'direct' (sun + local lights at every vertex),
// then 'gather' (hemisphere paths → sky light, bounced sun, bounced torch light, occlusion).
import { workerData as D, parentPort } from 'node:worker_threads';
import { skyColor } from './atmos.js';

const { NB, NL, NC, TP, TV, TM, VP, VN, VO, E0S, E0T, oSky, oSun, oTor, oDom, oAO, oVis, oFlag, counter, matAlb, matFlag, lights, cfg } = D;
const nv = cfg.nv, A = cfg.atmos, SUN = A.sunDir, SC = A.sunColor;
const stack = new Int32Array(256);
let hT = 0, hTri = -1, hU = 0, hV = 0, hBack = false, hNx = 0, hNy = 0, hNz = 0;

function trace(ox, oy, oz, dx, dy, dz, tmax) {
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  let best = tmax, sp = 0; hTri = -1; stack[sp++] = 0;
  while (sp > 0) {
    const node = stack[--sp], cnt = NC[node];
    if (cnt > 0) {
      const first = NL[node];
      for (let t = first; t < first + cnt; t++) {
        const o = t * 9, ax = TP[o], ay = TP[o + 1], az = TP[o + 2];
        const e1x = TP[o + 3] - ax, e1y = TP[o + 4] - ay, e1z = TP[o + 5] - az, e2x = TP[o + 6] - ax, e2y = TP[o + 7] - ay, e2z = TP[o + 8] - az;
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-12 && det < 1e-12) continue;
        const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az;
        const u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
        const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (tt > 1e-5 && tt < best) { best = tt; hTri = t; hU = u; hV = v; hBack = det < 0; }
      }
      continue;
    }
    const l = NL[node], r = l + 1;
    let o = l * 6, t1 = (NB[o] - ox) * ix, t2 = (NB[o + 3] - ox) * ix, ln = t1 < t2 ? t1 : t2, lf = t1 < t2 ? t2 : t1;
    t1 = (NB[o + 1] - oy) * iy; t2 = (NB[o + 4] - oy) * iy; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; } if (t1 > ln) ln = t1; if (t2 < lf) lf = t2;
    t1 = (NB[o + 2] - oz) * iz; t2 = (NB[o + 5] - oz) * iz; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; } if (t1 > ln) ln = t1; if (t2 < lf) lf = t2;
    const hl = lf >= ln && lf >= 0 && ln < best;
    o = r * 6; t1 = (NB[o] - ox) * ix; t2 = (NB[o + 3] - ox) * ix; let rn = t1 < t2 ? t1 : t2, rf = t1 < t2 ? t2 : t1;
    t1 = (NB[o + 1] - oy) * iy; t2 = (NB[o + 4] - oy) * iy; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; } if (t1 > rn) rn = t1; if (t2 < rf) rf = t2;
    t1 = (NB[o + 2] - oz) * iz; t2 = (NB[o + 5] - oz) * iz; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; } if (t1 > rn) rn = t1; if (t2 < rf) rf = t2;
    const hr = rf >= rn && rf >= 0 && rn < best;
    if (hl && hr) { if (ln < rn) { stack[sp++] = r; stack[sp++] = l; } else { stack[sp++] = l; stack[sp++] = r; } }
    else if (hl) stack[sp++] = l; else if (hr) stack[sp++] = r;
  }
  hT = best;
  return hTri >= 0;
}
/** Is anything solid between o and o + d·tmax? Cut-out materials let half the rays through. */
function occluded(ox, oy, oz, dx, dy, dz, tmax, rnd) {
  for (let k = 0; k < 6; k++) {
    if (!trace(ox, oy, oz, dx, dy, dz, tmax)) return false;
    if ((matFlag[TM[hTri]] & 2) && rnd() < 0.5) { const s = hT + 0.02; ox += dx * s; oy += dy * s; oz += dz * s; tmax -= s; continue; }
    return true;
  }
  return true;
}
function rng(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; }
function basis(nx, ny, nz, out) { // Duff et al. orthonormal basis
  const s = nz >= 0 ? 1 : -1, a = -1 / (s + nz), b = nx * ny * a;
  out[0] = 1 + s * nx * nx * a; out[1] = s * b; out[2] = -s * nx; out[3] = b; out[4] = s + ny * ny * a; out[5] = -ny;
}
function hitNormal() {
  const o = hTri * 9, e1x = TP[o + 3] - TP[o], e1y = TP[o + 4] - TP[o + 1], e1z = TP[o + 5] - TP[o + 2], e2x = TP[o + 6] - TP[o], e2y = TP[o + 7] - TP[o + 1], e2z = TP[o + 8] - TP[o + 2];
  let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const l = Math.hypot(nx, ny, nz) || 1;
  if (hBack) { nx = -nx; ny = -ny; nz = -nz; }
  hNx = nx / l; hNy = ny / l; hNz = nz / l;
}

function direct(v0, v1) {
  const tb = new Float64Array(6), nL = lights.length / 8;
  for (let v = v0; v < v1; v++) {
    const rnd = rng(v + 17), ox = VO[v * 3], oy = VO[v * 3 + 1], oz = VO[v * 3 + 2], nx = VN[v * 3], ny = VN[v * 3 + 1], nz = VN[v * 3 + 2];
    const ndl = nx * SUN[0] + ny * SUN[1] + nz * SUN[2];
    let s = 0;
    if (ndl > 0) {
      basis(SUN[0], SUN[1], SUN[2], tb);
      for (let k = 0; k < 4; k++) {
        const a = rnd() * 6.2831853, r = Math.sqrt(rnd()) * 0.018;
        let dx = SUN[0] + (tb[0] * Math.cos(a) + tb[3] * Math.sin(a)) * r, dy = SUN[1] + (tb[1] * Math.cos(a) + tb[4] * Math.sin(a)) * r, dz = SUN[2] + (tb[2] * Math.cos(a) + tb[5] * Math.sin(a)) * r;
        if (!occluded(ox, oy, oz, dx, dy, dz, 1e4, rnd)) s += 0.25;
      }
    }
    E0S[v * 3] = SC[0] * Math.max(0, ndl) * s; E0S[v * 3 + 1] = SC[1] * Math.max(0, ndl) * s; E0S[v * 3 + 2] = SC[2] * Math.max(0, ndl) * s;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < nL; i++) {
      const lx = lights[i * 8], ly = lights[i * 8 + 1], lz = lights[i * 8 + 2], rad = lights[i * 8 + 6], src = lights[i * 8 + 7];
      let dx = lx - ox, dy = ly - oy, dz = lz - oz; const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > rad * rad) continue;
      let lit = 0;
      for (let k = 0; k < 3; k++) {
        const jx = lx + (rnd() - 0.5) * src, jy = ly + (rnd() - 0.5) * src, jz = lz + (rnd() - 0.5) * src;
        dx = jx - ox; dy = jy - oy; dz = jz - oz; const d = Math.hypot(dx, dy, dz); dx /= d; dy /= d; dz /= d;
        const nl = nx * dx + ny * dy + nz * dz; if (nl <= 0) continue;
        if (!occluded(ox, oy, oz, dx, dy, dz, d - 0.04, rnd)) lit += nl / 3;
      }
      if (lit <= 0) continue;
      const d = Math.sqrt(d2), win = Math.max(0, 1 - (d / rad) ** 4), att = win * win / (d2 + 0.3) * lit;
      r += lights[i * 8 + 3] * att; g += lights[i * 8 + 4] * att; b += lights[i * 8 + 5] * att;
    }
    E0T[v * 3] = r; E0T[v * 3 + 1] = g; E0T[v * 3 + 2] = b;
  }
}

function gather(v0, v1) {
  const N = cfg.samples, depth = cfg.depth, AOR = 3.2, tb = new Float64Array(6), hb = new Float64Array(6), sk = [0, 0, 0];
  for (let v = v0; v < v1; v++) {
    const rnd = rng(v * 3 + 1), ox = VO[v * 3], oy = VO[v * 3 + 1], oz = VO[v * 3 + 2], nx = VN[v * 3], ny = VN[v * 3 + 1], nz = VN[v * 3 + 2];
    basis(nx, ny, nz, tb);
    const r1 = rnd(), r2 = rnd();
    let sR = 0, sG = 0, sB = 0, uR = 0, uG = 0, uB = 0, tR = 0, tG = 0, tB = 0, dX = 0, dY = 0, dZ = 0, lum = 0, ao = 0, vis = 0, back = 0;
    for (let i = 0; i < N; i++) {
      const u1 = (i + r1) / N, u2 = (i * 0.6180339887 + r2) % 1, rr = Math.sqrt(u1), ph = 6.2831853 * u2, lx = rr * Math.cos(ph), ly = rr * Math.sin(ph), lz = Math.sqrt(1 - u1);
      let dx = tb[0] * lx + tb[3] * ly + nx * lz, dy = tb[1] * lx + tb[4] * ly + ny * lz, dz = tb[2] * lx + tb[5] * ly + nz * lz;
      const d0x = dx, d0y = dy, d0z = dz;
      let px = ox, py = oy, pz = oz, thR = 1, thG = 1, thB = 1, cS0 = 0, cS1 = 0, cS2 = 0, cU0 = 0, cU1 = 0, cU2 = 0, cT0 = 0, cT1 = 0, cT2 = 0;
      for (let b = 0, guard = 0; b <= depth && guard < 12; guard++) {
        if (!trace(px, py, pz, dx, dy, dz, 1e5)) {
          skyColor(dx, dy, dz, sk, A); cS0 += thR * sk[0]; cS1 += thG * sk[1]; cS2 += thB * sk[2];
          if (b === 0) vis++;
          break;
        }
        const mat = TM[hTri], fl = matFlag[mat];
        if ((fl & 2) && rnd() < 0.5) { const s = hT + 0.02; px += dx * s; py += dy * s; pz += dz * s; continue; }
        if (b === 0 && hT < AOR) ao += 1 - hT / AOR;
        if (hBack && !(fl & 1)) { if (b === 0 && hT < 1.5) back++; break; }
        const w0 = 1 - hU - hV, i0 = TV[hTri * 3] * 3, i1 = TV[hTri * 3 + 1] * 3, i2 = TV[hTri * 3 + 2] * 3;
        const aR = matAlb[mat * 3], aG = matAlb[mat * 3 + 1], aB = matAlb[mat * 3 + 2];
        thR *= aR; thG *= aG; thB *= aB;
        cU0 += thR * (w0 * E0S[i0] + hU * E0S[i1] + hV * E0S[i2]); cU1 += thG * (w0 * E0S[i0 + 1] + hU * E0S[i1 + 1] + hV * E0S[i2 + 1]); cU2 += thB * (w0 * E0S[i0 + 2] + hU * E0S[i1 + 2] + hV * E0S[i2 + 2]);
        cT0 += thR * (w0 * E0T[i0] + hU * E0T[i1] + hV * E0T[i2]); cT1 += thG * (w0 * E0T[i0 + 1] + hU * E0T[i1 + 1] + hV * E0T[i2 + 1]); cT2 += thB * (w0 * E0T[i0 + 2] + hU * E0T[i1 + 2] + hV * E0T[i2 + 2]);
        if (b === depth) break;
        // bounce: cosine-distributed about the surface normal at the hit
        hitNormal();
        px += dx * hT + hNx * 0.004; py += dy * hT + hNy * 0.004; pz += dz * hT + hNz * 0.004;
        basis(hNx, hNy, hNz, hb);
        const q1 = rnd(), q2 = rnd() * 6.2831853, qr = Math.sqrt(q1), qx = qr * Math.cos(q2), qy = qr * Math.sin(q2), qz = Math.sqrt(1 - q1);
        dx = hb[0] * qx + hb[3] * qy + hNx * qz; dy = hb[1] * qx + hb[4] * qy + hNy * qz; dz = hb[2] * qx + hb[5] * qy + hNz * qz;
        b++;
      }
      sR += cS0; sG += cS1; sB += cS2; uR += cU0; uG += cU1; uB += cU2; tR += cT0; tG += cT1; tB += cT2;
      const l = (cS0 + cU0) * 0.3 + (cS1 + cU1) * 0.6 + (cS2 + cU2) * 0.1 + (cT0 + cT1) * 0.2;
      dX += d0x * l; dY += d0y * l; dZ += d0z * l; lum += l;
    }
    const k = 1 / N, o3 = v * 3;
    oSky[o3] = sR * k; oSky[o3 + 1] = sG * k; oSky[o3 + 2] = sB * k;
    oSun[o3] = uR * k; oSun[o3 + 1] = uG * k; oSun[o3 + 2] = uB * k;
    oTor[o3] = tR * k; oTor[o3 + 1] = tG * k; oTor[o3 + 2] = tB * k;
    const dl = Math.hypot(dX, dY, dZ);
    if (dl > 1e-9 && lum > 1e-9) { oDom[v * 4] = dX / dl; oDom[v * 4 + 1] = dY / dl; oDom[v * 4 + 2] = dZ / dl; oDom[v * 4 + 3] = Math.min(1, dl / lum); }
    else { oDom[v * 4] = nx; oDom[v * 4 + 1] = ny; oDom[v * 4 + 2] = nz; oDom[v * 4 + 3] = 0; }
    oAO[v] = 1 - ao * k; oVis[v] = vis * k; oFlag[v] = back * k > 0.3 ? 1 : 0;
  }
}

parentPort.on('message', (msg) => {
  const fn = msg.phase === 'direct' ? direct : gather, B = msg.phase === 'direct' ? 4096 : 512;
  for (;;) { const s = Atomics.add(counter, 0, B); if (s >= nv) break; fn(s, Math.min(nv, s + B)); }
  parentPort.postMessage('done');
});
