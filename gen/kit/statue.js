// Sculpture for the citadel: armoured guardian, tomb effigy, hooded mourner, heraldic shield.
// Hard-surface and drapery only — built from plates, lofts and folds, never from blended blobs.
//
//   knight(o)       standing sentinel, hands on a planted great sword.   origin: base centre, facing +Z
//   effigy(o)       recumbent tomb knight on a slab.                      origin: centre of slab underside, head toward −Z
//   mourner(o)      hooded "pleurant" for niches.                         origin: base centre, facing +Z
//   shieldRelief(o) carved heater shield with the bell-in-ring charge.    origin: centre of back plane, facing +Z
//   gargoyle(o)     faceted waterspout beast on a corbel.                 origin: on the wall plane, projecting +Z
//
// Everything is box-mapped, so the stone grain runs through a statue as through one block and survives any scale.
// Preview: node gen/kit/statue-preview.js knight|effigy|mourner|shieldRelief|gargoyle [key=value …]
// Check:   node gen/kit/statue-check.js      (renders every part from 14 sides and counts back-face pixels)
import { Mesh } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, mix, clamp, smooth, RNG, T, S, RX, RY, RZ, X, xf, PI, TAU, DEG } from '../lib/math.js';
import { BOX, spline1, lin1, secPt, angles, limbFrame, place, limbTube, bentTube, shell, bead, rivet, surfBar, fanPlate, pipeFolds, ik2, surfNormal } from './statue-lib.js';
import { spline } from '../lib/paths.js';

const D = DEG;

/* ───────────────────────────── helms ───────────────────────────── */

// Angular sampling with ring vertices exactly on the keel and on the ends of the sights.
const HELM_DEG = (() => { const h = [0, 5.4, 6.4, 13, 20, 27, 34, 41, 48, 55, 61.6, 62.6, 72, 84, 96, 108, 120, 132, 144, 156, 168, 180]; return [...h, ...h.slice(1, -1).reverse().map((d) => -d)]; })();
const inSight = (d) => Math.abs(d) > 6 && Math.abs(d) < 62;

function greatHelmSurf() {
  const sc = lin1([[0, 1.045], [0.013, 1.0], [0.10, 0.997], [0.195, 0.972], [0.30, 0.86], [0.36, 0.83]]);
  const kf = lin1([[0, 0.027], [0.10, 0.034], [0.195, 0.028], [0.30, 0.016]]);
  return (ph, y, off = 0, shrink = 1) => {
    const s = sc(y)[0], q = secPt(ph, (0.112 * s + off) * shrink, (0.123 * s + off) * shrink, 2.15, kf(y)[0] * s * shrink, 0, 0.8);
    return [q[0], y, q[1] + 0.004];
  };
}

/**
 * Great helm, local origin at the centre of the lower rim, facing +Z, ≈0.33 m tall.
 * mat: plate · trim: reinforcing cross and rivets · o.crown adds an open crown.
 */
function greatHelm(mat, trim, o = {}) {
  const m = new Mesh(), H = greatHelmSurf(), PH = HELM_DEG.map((d) => d * D);
  const ringAt = (y, off = 0, shrink = 1) => PH.map((ph) => H(ph, y, off, shrink));
  const LAP = 0.0035, SIGHT0 = 0.1945, SIGHT1 = 0.2055;
  // lower wall (its top face is the sill of the sights)
  m.loft(mat, [0, 0.013, 0.05, 0.10, 0.15, SIGHT0].map((y) => ringAt(y)), { uv: BOX, capStart: true, capEnd: true, crease: 19 });
  // upper wall: its lower edge laps over the lower wall, except where it lifts to open the two sights
  const lowEdge = PH.map((ph, i) => H(ph, inSight(HELM_DEG[i]) ? SIGHT1 : 0.186, LAP));
  m.loft(mat, [lowEdge, ...[0.2145, 0.24, 0.27, 0.299].map((y) => ringAt(y, LAP))], { uv: BOX, capStart: true, capEnd: true, crease: 19 });
  // darkness behind the sights
  m.loft('dark', [0.16, 0.24].map((y) => ringAt(y, 0, 0.875)), { uv: BOX, capStart: true, capEnd: true });
  // top plate: a lapped rim and a low cone
  const top = (y, k, off) => PH.map((ph) => { const p = H(ph, 0.30, off); return [p[0] * k, y, 0.004 + (p[2] - 0.004) * k]; });
  m.loft(mat, [top(0.2935, 1, 0.0078), top(0.3045, 1, 0.0078), top(0.3095, 0.93, 0.0078), top(0.324, 0.5, 0), top(0.333, 0.1, 0)], { uv: BOX, capStart: true, capEnd: true, crease: 24 });

  // reinforcing cross — vertical bar on the keel, with leaf terminals
  const g = (ph, y) => H(ph, y, LAP);
  const phOfX = (w, y) => { const a = 0.112 * 0.98 + LAP; return Math.sign(w) * Math.asin(Math.min(1, (Math.abs(w) / a) ** (2.15 / 2))); };
  const nasal = (s, w) => { const y = mix(0.03, 0.286, s), ph = phOfX(w, y), p = g(ph, y); return { p, n: surfNormal(g, ph, y, 2e-3, [p[0], 0, p[2] + 0.05]) }; };
  const leaf = (s) => { const e = Math.min(s, 1 - s) / 0.16; return e >= 1 ? 0.0105 : 0.0105 + 0.0125 * Math.sin(Math.PI * Math.min(1, e * 1.25)) ** 1.3 - 0.0105 * Math.max(0, 1 - e * 5); };
  surfBar(m, trim, nasal, 26, leaf, 0.0048, { sink: 0.006 });
  // horizontal arms: a pair of bars framing each sight
  for (const sd of [-1, 1]) {
    const arm = (y0, off, a0, a1) => (s, w) => { const ph = sd * mix(a0, a1, s) * D, gg = (p, y) => H(p, y, off), p = gg(ph, y0 + w); return { p, n: surfNormal(gg, ph, y0 + w, 2e-3, [p[0], 0, p[2]]) }; };
    const tail = (s) => (s < 0.86 ? 0.0056 : 0.0056 + 0.007 * Math.sin(Math.PI * (s - 0.86) / 0.14 * 0.9) - 0.0056 * Math.max(0, (s - 0.965) / 0.035));
    surfBar(m, trim, arm(0.2128, LAP, 4.6, 73), 12, tail, 0.0042, { sink: 0.004 });
    surfBar(m, trim, arm(0.1868, 0, 7.2, 60.8), 8, 0.0052, 0.0042, { sink: 0.004 });
  }
  // rivets
  const riv = (deg, y, off, r = 0.0052) => { if (o.lite) return; const ph = deg * D, gg = (p, yy) => H(p, yy, off), p = gg(ph, y); rivet(m, trim, p, surfNormal(gg, ph, y, 2e-3, [p[0], 0, p[2]]), r, { seg: 6 }); };
  for (let k = 0; k < 10; k++) riv(-162 + k * 36, 0.2992, 0.0078);
  for (const d of [80, 100, 120, 140, 160]) { riv(d, 0.1905, LAP); riv(-d, 0.1905, LAP); } riv(180, 0.1905, LAP);
  for (const d of [32, 68, 104, 142]) { riv(d, 0.024, 0); riv(-d, 0.024, 0); } riv(178, 0.024, 0);
  for (const y of [0.09, 0.15, 0.25]) riv(180, y, y > 0.19 ? LAP : 0, 0.0046);
  // breaths: a lozenge of holes on the right cheek, a small cross on the left
  const hole = (deg, y) => {
    if (o.lite) return;
    const ph = deg * D, gg = (p, yy) => H(p, yy, 0), p = gg(ph, y), n = surfNormal(gg, ph, y, 2e-3, [p[0], 0, p[2]]);
    let x = norm(cross(n, [0, 1, 0])); const u = cross(x, n), r = 0.0036, ring = (h) => Array.from({ length: 6 }, (_, k) => { const a = k / 6 * TAU; return add(add(p, mul(n, h)), add(mul(x, Math.cos(a) * r), mul(u, Math.sin(a) * r))); });
    m.loft('dark', [ring(-0.003), ring(0.0016)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  };
  for (let r = 0; r < 5; r++) { const cnt = [1, 2, 3, 2, 1][r] + 1; for (let c = 0; c < cnt; c++) hole(-(27 + (c - (cnt - 1) / 2) * 7.2), 0.066 + r * 0.019); }
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0, 2], [0, -2]]) hole(27 + dx * 7.2, 0.104 + dy * 0.019);

  if (o.crown) crownOn(m, o.crownMat || trim, (ph, y, off) => H(ph, y, LAP + off), 0.262, 0.118);
  return m;
}

const BASC = spline1([[0, 0.106, 0.118, 0], [0.06, 0.111, 0.124, 0], [0.14, 0.109, 0.123, -0.002], [0.2, 0.099, 0.113, -0.006], [0.26, 0.077, 0.09, -0.013], [0.31, 0.043, 0.052, -0.021], [0.345, 0.01, 0.014, -0.027]]);
const bascPt = (ph, y, off = 0) => { const [a, b, zc] = BASC(y), q = secPt(ph, a + off, b + off, 2.1, 0.0095, 0.006, 0.3); return [q[0], y, q[1] + zc]; };

/**
 * Bascinet with a hounskull visor (closed), local origin at the centre of the lower edge, facing +Z, ≈0.35 m tall.
 */
function bascinet(mat, trim, o = {}) {
  const m = new Mesh(), PH = angles(36);
  m.loft(mat, [0, 0.03, 0.06, 0.1, 0.14, 0.17, 0.2, 0.23, 0.26, 0.285, 0.31, 0.33, 0.345].map((y) => PH.map((ph) => bascPt(ph, y))), { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  // lining band along the lower edge, with the staples that carry the mail
  m.loft(trim, [[0.003, 0.001], [0.003, 0.0048], [0.027, 0.0048], [0.027, 0.001]].map(([y, off]) => PH.map((ph) => bascPt(ph, y, off))), { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  if (!o.lite) for (let k = 0; k < 12; k++) { const d = 62 + k * (236 / 11), ph = d * D, g = (a, y) => bascPt(a, y, 0.0048), p = g(ph, 0.015); rivet(m, trim, p, surfNormal(g, ph, 0.015, 2e-3, [p[0], 0, p[2]]), 0.0048, { seg: 6 }); }
  // visor: a snout drawn out from an oval plate; apex below the centre so the upper slope is long
  const skullZ = (x, y) => { const [a, b, zc] = BASC(clamp(y, 0, 0.3)), sn = Math.min(1, Math.abs(x) / a), ph = Math.asin(sn ** 1.05); return b * Math.cos(ph) ** (2 / 2.1) + zc + 0.0095 * Math.max(0, 1 - Math.abs(x) / (a * 0.3)); };
  const VC = [0, 0.122], VA = 0.094, VB = 0.1, AP = [0, 0.094], HN = 0.122;
  const edgeT = (dx, dy) => { // distance from the apex to the oval's edge along (dx,dy)
    const ox = (AP[0] - VC[0]) / VA, oy = (AP[1] - VC[1]) / VB, ex = dx / VA, ey = dy / VB, A = ex * ex + ey * ey, B = 2 * (ox * ex + oy * ey), C = ox * ox + oy * oy - 1;
    return (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
  };
  const visZ = (x, y) => { const dx = x - AP[0], dy = y - AP[1], dl = Math.hypot(dx, dy); if (dl < 1e-6) return skullZ(x, y) + HN + 0.007; const t = Math.min(1, dl / edgeT(dx / dl, dy / dl)); return skullZ(x, y) + HN * (1 - t ** 1.25) ** 0.88 + 0.007 + 0.0075 * Math.max(0, 1 - Math.abs(x) / 0.015) * (1 - t * t); };
  const NV = 28, vr = (t, sunk) => Array.from({ length: NV }, (_, i) => { const th = i / NV * TAU, dx = Math.cos(th), dy = Math.sin(th), e = edgeT(dx, dy), x = AP[0] + dx * e * t, y = AP[1] + dy * e * t; return [x, y, sunk ? skullZ(x, y) - 0.012 : visZ(x, y)]; });
  m.loft(mat, [vr(1, true), vr(1), vr(0.985), vr(0.82), vr(0.62), vr(0.42), vr(0.25), vr(0.11), vr(0.03)], { uv: BOX, capStart: true, capEnd: true, crease: 24 });
  const vg = (x, y) => [x, y, visZ(x, y)];
  for (const sd of [-1, 1]) {
    const row = (dy) => (s, w) => { const x = sd * mix(0.019, 0.071, s), y = 0.171 + 0.008 * s * s + dy + w; return { p: vg(x, y), n: surfNormal(vg, x, y, 1.5e-3, [0, 0.3, 1]) }; };
    surfBar(m, 'dark', row(0), 8, 0.0042, 0.0028, { sink: 0.003 });
    surfBar(m, trim, row(0.0088), 8, 0.0036, 0.0068, { sink: 0.004 });
    surfBar(m, trim, row(-0.0088), 8, 0.0036, 0.0068, { sink: 0.004 });
    // pivot boss at the temple
    const pv = bascPt(sd * 82 * D, 0.158, 0.002); rivet(m, trim, pv, [sd, 0, 0.2], 0.0135, { h: 0.011 });
  }
  if (!o.lite) for (let r = 0; r < 3; r++) for (let c = 0; c < 4 - (r % 2); c++) {
    const x = -(0.026 + c * 0.0125 + (r % 2) * 0.006), y = 0.078 + r * 0.014, p = vg(x, y), n = surfNormal(vg, x, y, 1.5e-3, [0, 0, 1]);
    const xa = norm(cross(n, [0, 1, 0])), u = cross(xa, n), ring = (h) => Array.from({ length: 6 }, (_, k) => { const a = k / 6 * TAU; return add(add(p, mul(n, h)), add(mul(xa, Math.cos(a) * 0.0034), mul(u, Math.sin(a) * 0.0034))); });
    m.loft('dark', [ring(-0.003), ring(0.0016)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  }
  return m;
}

/** Open crown: a jewelled band with eight fleurons, wrapped on surf(ph, y, off). */
function crownOn(m, mat, surf, y0, rApprox) {
  const N = 48, band = 0.024, th = 0.007;
  const ring = (y, off) => Array.from({ length: N }, (_, i) => surf(i / N * TAU, y, off));
  m.loft(mat, [ring(y0, 0.002), ring(y0, th), ring(y0 + 0.004, th + 0.003), ring(y0 + 0.008, th), ring(y0 + band - 0.008, th), ring(y0 + band - 0.004, th + 0.003), ring(y0 + band, th), ring(y0 + band, 0.002)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  // fleurons: tall trefoils alternating with short points; flat plates that lean slightly outward
  for (let k = 0; k < 8; k++) {
    const ph = (k + 0.5) / 8 * TAU, tall = k % 2 === 0, base = surf(ph, y0 + band - 0.002, th * 0.5), out = norm([base[0], 0, base[2] - 0.004]), side = norm(cross([0, 1, 0], out));
    const hgt = tall ? 0.058 : 0.034, w = tall ? 0.021 : 0.013;
    const outline = tall
      ? [[-0.5, 0], [0.5, 0], [0.36, 0.22], [0.3, 0.36], [0.62, 0.36], [1.0, 0.5], [0.95, 0.68], [0.62, 0.74], [0.3, 0.66], [0.34, 0.84], [0, 1], [-0.34, 0.84], [-0.3, 0.66], [-0.62, 0.74], [-0.95, 0.68], [-1.0, 0.5], [-0.62, 0.36], [-0.3, 0.36], [-0.36, 0.22]]
      : [[-0.6, 0], [0.6, 0], [0.42, 0.3], [0.7, 0.55], [0.36, 0.78], [0, 1], [-0.36, 0.78], [-0.7, 0.55], [-0.42, 0.3]];
    const f = new Mesh().extrude(mat, outline.map((q) => [q[0] * w, q[1] * hgt]), [], -0.0035, 0.0035, { crease: 20 });
    const lean = 0.16;
    const M = new Float64Array([side[0], side[1], side[2], 0, out[0] * lean, 1, out[2] * lean, 0, out[0], out[1], out[2], 0, base[0], base[1], base[2], 1]);
    m.add(f, M);
    // a lozenge stud on the band under every fleuron
    const p = surf(ph, y0 + band / 2, th + 0.001); rivet(m, mat, p, out, tall ? 0.0062 : 0.0045, { seg: 4 });
  }
}


/* ───────────────────────────── sword ───────────────────────────── */

/** Long sword. Local: tip at the origin, running up +Y, flats facing ±Z. Returns {mesh, top (y of pommel top), guardY}. */
function sword(mat, trim, o = {}) {
  const m = new Mesh(), L = o.blade ?? 0.86, w0 = 0.037, t0 = 0.0098;
  const ys = [0, 0.012, 0.045, 0.10, 0.17, 0.30, 0.48, 0.66, L];
  m.loft(mat, ys.map((y) => {
    const hw = y < 0.16 ? mix(0.0012, w0 * 0.66, (y / 0.16) ** 0.75) : mix(w0 * 0.66, w0, (y - 0.16) / (L - 0.16));
    const ht = y < 0.16 ? mix(0.0012, t0 * 0.7, (y / 0.16) ** 0.6) : mix(t0 * 0.7, t0, (y - 0.16) / (L - 0.16));
    const f = hw * 0.3, d = ht * 0.5 * smooth(0.2, 0.34, y);
    return [[hw, y, 0], [f, y, ht], [0, y, ht - d], [-f, y, ht], [-hw, y, 0], [-f, y, -ht], [0, y, -ht + d], [f, y, -ht]];
  }), { uv: BOX, capStart: true, capEnd: true, crease: 12 });
  // cross-guard: diamond-section quillons swelling into knobs, with a block at the centre
  const gy = L + 0.012, GX = [0.158, 0.15, 0.132, 0.11, 0.045, 0], GR = [0.011, 0.0195, 0.0195, 0.012, 0.0148, 0.0165];
  const st = [...GX.map((x, i) => [-x, GR[i]]), ...GX.slice(0, -1).reverse().map((x, i) => [x, GR[GR.length - 2 - i]])];
  m.loft(trim, st.map(([x, r]) => [[x, gy + r, 0], [x, gy, r * 0.9], [x, gy - r, 0], [x, gy, -r * 0.9]]), { uv: BOX, capStart: true, capEnd: true, crease: 24 });
  m.box(trim, [-0.031, gy - 0.025, -0.02], [0.031, gy + 0.019, 0.02], { ch: 0.006 });
  // grip with cord binding
  const g0 = gy + 0.014, GL = 0.185, gp = [[0, g0]], nr = 7;
  for (let i = 0; i <= nr * 2; i++) { const t = i / (nr * 2); gp.push([0.0152 + 0.0036 * Math.sin(Math.PI * t) + (i % 2 ? 0.0024 : 0), g0 + t * GL]); }
  gp.push([0, g0 + GL]);
  m.lathe(mat, gp, { seg: 10, uv: BOX, crease: 55 });
  // wheel pommel
  const py = g0 + GL + 0.034;
  const pm = new Mesh().lathe(trim, [[0, -0.02], [0.018, -0.02], [0.024, -0.015], [0.037, -0.015], [0.042, -0.0105], [0.042, 0.0105], [0.037, 0.015], [0.024, 0.015], [0.018, 0.02], [0, 0.02]], { seg: 20, uv: BOX, crease: 28 });
  m.add(pm, X(T(0, py, 0), RX(PI / 2)));
  m.lathe(trim, [[0, py + 0.037], [0.0095, py + 0.037], [0.008, py + 0.047], [0, py + 0.049]], { seg: 8, uv: BOX });
  return { mesh: m, top: py + 0.042, guardY: gy };
}

/* ───────────────────────────── gauntlet ───────────────────────────── */

/**
 * Mitten gauntlet hand. Local: wrist at the origin, fingers along +Y, back of the hand +Z, thumb on the thumbX side (±1).
 * curls: flexion (deg) of the three finger lames.
 */
function gauntletHand(mat, trim, thumbX, curls = [28, 38, 34], lite = false) {
  const m = new Mesh(), N = 14, ph = angles(N);
  const sec = (c, n, a, b) => ph.map((p) => { const q = secPt(p, a, b, 2.7); return [c[0] + q[0], c[1] + n[1] * q[1], c[2] + n[2] * q[1]]; });
  // back-of-hand plate
  m.loft(mat, [[-0.014, 0.038, 0.024], [0.03, 0.046, 0.0255], [0.068, 0.0495, 0.0235], [0.088, 0.0495, 0.0215]].map(([y, a, b]) => sec([0, y, 0], [0, 0, 1], a, b)), { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  // knuckle bar with four gadlings
  m.box(trim, [-0.047, 0.0775, 0.014], [0.047, 0.0945, 0.0275], { ch: 0.0042 });
  for (const x of [-0.0335, -0.0112, 0.0112, 0.0335]) rivet(m, trim, [x, 0.086, 0.0272], [0, 0, 1], 0.0078, { seg: 4, h: 0.0085 });
  // four fingers, each of three lapped lames
  const order = thumbX > 0 ? [0.8, 0.95, 1, 0.94] : [0.94, 1, 0.95, 0.8], P8 = angles(lite ? 6 : 8);
  [-1.5, -0.5, 0.5, 1.5].forEach((fx, fi) => {
    let c = [fx * 0.0232, 0.09, 0.001], ang = 0; const k0 = order[fi], sp = fx * 0.05;
    [[0.044, 0.0114, 0.0108], [0.03, 0.0106, 0.0098], [0.027, 0.0097, 0.009]].forEach(([L0, a, b], i) => {
      const L = L0 * k0; ang -= (curls[i] + (fi - 1.5) * 2.5 * thumbX) * D;
      const d = [sp * Math.cos(ang), Math.cos(ang), Math.sin(ang)], n = [0, -Math.sin(ang), Math.cos(ang)];
      const ring = (t, k) => { const cc = add(c, mul(d, t * L)); return P8.map((p) => { const q = secPt(p, a * k, b * k, 2.5); return [cc[0] + q[0], cc[1] + n[1] * q[1], cc[2] + n[2] * q[1]]; }); };
      m.loft(mat, i < 2 ? [ring(-0.25, 0.9), ring(0.9, 1.07), ring(1, 1.07)] : [ring(-0.25, 0.9), ring(0.5, 1), ring(0.88, 0.88), ring(1, 0.5)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
      c = add(c, mul(d, L));
    });
  });
  // thumb
  const t0 = [thumbX * 0.04, 0.02, -0.004], t1 = add(t0, mul(norm([thumbX * 0.55, 0.75, -0.3]), 0.042)), t2 = add(t1, mul(norm([thumbX * 0.1, 0.72, -0.68]), 0.034));
  limbTube(m, mat, 8, t0, t1, [0, 0, 1], [[-0.15, 0.0155, 0.0145, 2.4], [1, 0.0142, 0.0132, 2.4]], { crease: 40 });
  limbTube(m, mat, 8, t1, t2, [0, 0, 1], [[-0.15, 0.014, 0.013, 2.4], [0.75, 0.0125, 0.0115, 2.4], [1, 0.007, 0.007, 2.4]], { crease: 40 });
  return m;
}
/** Matrix placing a hand: wrist position, finger direction, approximate back-of-hand direction. */
function handMatrix(wrist, dir, up) {
  const Y = norm(dir), Z = norm(sub(up, mul(Y, dot(up, Y)))), Xa = cross(Y, Z);
  return new Float64Array([Xa[0], Xa[1], Xa[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, wrist[0], wrist[1], wrist[2], 1]);
}

/* ───────────────────────────── body ───────────────────────────── */

const TORSO = spline1([
  [1.07, 0.158, 0.118, 0.004, 0.002], [1.125, 0.150, 0.113, 0.006, 0.007], [1.20, 0.170, 0.132, 0.014, 0.016],
  [1.30, 0.197, 0.151, 0.024, 0.023], [1.38, 0.211, 0.153, 0.024, 0.021], [1.46, 0.213, 0.139, 0.014, 0.012],
  [1.52, 0.198, 0.118, 0.005, 0.004], [1.565, 0.150, 0.100, 0, 0], [1.605, 0.095, 0.088, 0, 0]]);
const torsoPt = (ph, y, off = 0) => { const [a, b, zc, kf] = TORSO(y), q = secPt(ph, a + off, b + off, 2.3, kf, 0, 0.38); return [q[0], y, q[1] + zc]; };
const HIP = lin1([[0.55, 0.27, 0.215, 0], [0.975, 0.208, 0.150, 0.004], [1.05, 0.176, 0.130, 0.004], [1.11, 0.156, 0.117, 0.004]]);
const hipPt = (ph, y, off = 0) => { const [a, b, zc] = HIP(y), q = secPt(ph, a + off, b + off, 2.25, 0.004, 0, 0.5); return [q[0], y, q[1] + zc]; };
const radial = (p, zc = 0) => norm([p[0], 0, p[2] - zc]);
const wrapPh = (ph) => (ph > PI ? ph - TAU : ph);

function cuirass(m, mat, trim) {
  const PH = angles(40);
  m.loft(mat, [1.07, 1.125, 1.2, 1.25, 1.3, 1.345, 1.39, 1.43, 1.47, 1.5, 1.525, 1.55, 1.575, 1.605].map((y) => PH.map((ph) => torsoPt(ph, y))), { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  // plackart: the lower plate, rising to a cusp at the breast and a lower one at the back
  const cusp = (ph) => { const a = Math.abs(wrapPh(ph)); return 0.098 * Math.max(0, 1 - a / (56 * D)) ** 1.5 + 0.052 * Math.max(0, 1 - (PI - a) / (44 * D)) ** 1.5; };
  const pk = (s, off) => PH.map((ph) => torsoPt(ph, mix(1.088, 1.228 + cusp(ph), s), off));
  m.loft(mat, [pk(0, 0.0005), pk(0.02, 0.009), pk(0.35, 0.009), pk(0.7, 0.009), pk(0.9, 0.009), pk(1, 0.009), pk(1, -0.004)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  const front = [...Array.from({ length: 12 }, (_, i) => 28 + i), ...Array.from({ length: 13 }, (_, i) => i)], arc = (r) => front.map((i) => r[i]);   // the back is under the cloak
  const rim = arc(pk(1, 0.0098)); bead(m, trim, rim, rim.map((p) => radial(p, 0.01)), 0.0044, {});
  // a second, lower lame echoing the cusp, and a V-shaped stop-rib under the throat
  const pk2 = (s, off) => PH.map((ph) => torsoPt(ph, mix(1.088, 1.165 + cusp(ph) * 0.72, s), off));
  m.loft(mat, [pk2(0, 0.0095), pk2(0.02, 0.0155), pk2(0.6, 0.0155), pk2(1, 0.0155), pk2(1, 0.006)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  const rim2 = arc(pk2(1, 0.016)); bead(m, trim, rim2, rim2.map((p) => radial(p, 0.01)), 0.0036, {});
  const vr = [], vn = [];
  for (let i = -8; i <= 8; i++) { const ph = i / 8 * 36 * D, y = 1.425 + 0.062 * Math.abs(i / 8) ** 0.9, g = (a, yy) => torsoPt(a, yy, 0.001), p = g(ph, y); vr.push(p); vn.push(surfNormal(g, ph, y, 2e-3, radial(p, 0.01))); }
  bead(m, trim, vr, vn, 0.0046, { seg: 6 });
}

function fauld(m, mat, trim) {
  const PH = angles(32);
  for (let k = 0; k < 4; k++) {
    const yT = 1.108 - k * 0.0335, yB = yT - 0.041;
    const arch = (ph) => (k === 3 ? 0.026 * Math.max(0, 1 - Math.abs(wrapPh(ph)) / (40 * D)) ** 2 : 0);
    const r = (y, off, ar = 1) => PH.map((ph) => hipPt(ph, y + arch(ph) * ar, off));
    m.loft(mat, [r(yT, 0.0008, 0), r(yB + 0.006, 0.0072), r(yB, 0.0072), r(yB, 0.001)], { uv: BOX, capStart: true, capEnd: true, crease: 24 });
  }
  // belt of square plaques
  const by = 1.022;
  m.loft(trim, [[by - 0.014, 0.0072], [by - 0.014, 0.0105], [by + 0.014, 0.0105], [by + 0.014, 0.0072]].map(([y, off]) => PH.map((ph) => hipPt(ph, y, off))), { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  const NP = 22;
  for (let k = 0; k < NP; k++) {
    const ph = (k + 0.5) / NP * TAU; if (Math.abs(wrapPh(ph)) < 0.12) continue;
    const g = (a, y) => hipPt(a, y, 0.0105), p = g(ph, by), n = surfNormal(g, ph, by, 2e-3, radial(p)), t = norm(cross([0, 1, 0], n));
    const sq = (h, w) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [p[0] + t[0] * a * h + n[0] * w, p[1] + b * h, p[2] + t[2] * a * h + n[2] * w]);
    m.loft(trim, [sq(0.0142, -0.002), sq(0.0142, 0.0062), sq(0.0074, 0.0062), sq(0.0052, 0.0112)], { uv: BOX, capStart: true, capEnd: true, crease: 20 });
  }
  const bp = hipPt(0, by, 0.0105);
  fanPlate(m, trim, bp, [0, 0, 1], [0, 1, 0], 0.027, { boss: 0.013, rim: 0.0045, seg: 16 });
  // strap end hanging from the buckle, with a pointed chape
  m.extrude(trim, [[-0.011, 0], [0.011, 0], [0.011, -0.105], [0.014, -0.112], [0.014, -0.14], [0, -0.165], [-0.014, -0.14], [-0.014, -0.112], [-0.011, -0.105]].map((q) => [q[0], q[1] + by - 0.02]), [], bp[2] + 0.001, bp[2] + 0.0075, { crease: 20 });
}

function tassets(m, mat, trim) {
  for (const sx of [-1, 1]) {
    const ph0 = sx * 28 * D, W = 0.078, top = 0.994, Hh = 0.20;
    const wv = (v) => W * (v < 0.3 ? 1 : Math.cos(((v - 0.3) / 0.7) * PI / 2) ** 0.75);
    const f = (u, v) => { const y = top - v * Hh, k = u * 2 - 1; return hipPt(ph0 + k * wv(v) / 0.2, y, 0.012 + 0.036 * v + 0.008 * (1 - Math.abs(k)) * wv(v) / W); };
    const sh = shell(m, mat, 8, 9, f, 0.0065, { flip: true, crease: 24 });
    for (const col of [0, 8]) { const path = []; for (let j = 0; j <= 9; j++) path.push(sh.P[j * sh.w + (j === 9 ? 4 : col)]); bead(m, trim, path, path.map((p) => radial(p)), 0.0034, { seg: 5 }); }
  }
}

function skirt(m, mat, rnd, lite) {
  const F = pipeFolds(rnd, 16, lite ? 4 : 5, { jitter: 0.32, sharp: 0.66, ampJit: 0.25 });
  const ring = (v, off = 0) => F.us.map((u, i) => {
    const ph = u * TAU, vv = v ** 0.9, amp = mix(0.003, 0.028, v) * F.amp[F.k[i]] * F.w[i];
    const q = secPt(ph, mix(0.198, 0.27, vv) + off + amp, mix(0.143, 0.224, vv) + off + amp, 2.2);
    const hem = smooth(0.55, 1, v) * (-0.014 * F.w[i] - 0.02 * Math.max(0, -Math.cos(ph)));
    return [q[0], mix(0.998, 0.578, v) + hem, q[1] + 0.004];
  });
  m.loft(mat, [ring(0), ring(0.14), ring(0.3), ring(0.48), ring(0.66), ring(0.84), ring(0.905), ring(0.915, 0.0045), ring(1, 0.0045), ring(1, -0.014), ring(0.9, -0.014)], { uv: BOX, capStart: true, capEnd: true, crease: 38 });
}

/**
 * One leg for the +X side (mirror it for the other). fwd: how far this foot is advanced.
 * q.split = {thigh, knee, shin, foot} (Meshes) receives the pieces separately instead of the returned mesh — thigh: the
 * cuisse · knee: poleyn, its two lames and the wing · shin: the greave · foot: the sabaton. q.info is filled with the joints.
 */
function leg(mat, trim, fwd = 0, q = {}) {
  const m = new Mesh(), sp = q.split || null, mT = sp ? sp.thigh : m, mK = sp ? sp.knee : m, mS = sp ? sp.shin : m, mF = sp ? sp.foot : m;
  const Hp = [0.094, 0.96, 0], Kn = [q.kx ?? 0.122, 0.515, 0.014 + fwd * 0.5], An = [q.ax ?? 0.146, 0.098, -0.012 + fwd], yaw = (q.yaw ?? 13) * D;
  const front = [Math.sin(yaw * 0.6), 0, Math.cos(yaw * 0.6)];
  if (q.info) Object.assign(q.info, { Hp, Kn, An, yaw, front, heel: 0.084, toe: 0.244 });
  limbTube(mT, mat, 22, lerp(Hp, Kn, 0.1), lerp(Hp, Kn, 0.93), front, [[0, 0.09, 0.096, 2.1, 0.007, 0, 0.45], [0.5, 0.083, 0.09, 2.1, 0.008, 0, 0.45], [1, 0.071, 0.075, 2.1, 0.007, 0, 0.45]], { crease: 22 });
  // poleyn: a ridged cop over the knee
  const PH = angles(18), cy = Math.cos(yaw * 0.6), sy = Math.sin(yaw * 0.6), rings = [];
  for (const t of [-1, -0.86, -0.62, -0.3, 0, 0.3, 0.62, 0.86, 1]) {
    const rr = Math.sqrt(Math.max(0, 1 - (t * 0.985) ** 2)) ** 0.9;
    rings.push(PH.map((ph) => { const q = secPt(ph, 0.074 * rr, 0.078 * rr, 2.1, 0.017 * rr, 0, 0.5); return [Kn[0] + q[0] * cy + q[1] * sy, Kn[1] + t * 0.078, Kn[2] + 0.008 - q[0] * sy + q[1] * cy]; }));
  }
  mK.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 22 });
  // articulating lames above and below the cop
  const up = [0, 1, 0];
  limbTube(mK, mat, 18, add(Kn, [0, 0.036, 0]), add(Kn, [0, 0.094, -0.002]), front, [[0, 0.081, 0.085, 2.1, 0.009, 0, 0.45], [0.12, 0.081, 0.085, 2.1, 0.009, 0, 0.45], [1, 0.0755, 0.0795, 2.1, 0.007, 0, 0.45]], { crease: 22 });
  limbTube(mK, mat, 18, add(Kn, [0.002, -0.094, 0]), add(Kn, [0, -0.036, 0]), front, [[0, 0.074, 0.081, 2.1, 0.009, 0, 0.45], [0.12, 0.074, 0.081, 2.1, 0.009, 0, 0.45], [1, 0.069, 0.074, 2.1, 0.007, 0, 0.45]], { crease: 22 });
  fanPlate(mK, mat, [Kn[0] + 0.07, Kn[1] + 0.002, Kn[2] + 0.004], norm([1, 0, 0.5]), up, 0.064, { egg: -0.14, flutes: 5, boss: 0.018, rim: 0.0055, seg: 20 });
  // greave with a sharp shin ridge
  limbTube(mS, mat, 24, [Kn[0], Kn[1] - 0.06, Kn[2]], An, front, [[0, 0.066, 0.072, 2.1, 0.01, 0, 0.42], [0.04, 0.0685, 0.0745, 2.1, 0.01, 0, 0.42], [0.08, 0.066, 0.072, 2.1, 0.01, 0, 0.42], [0.34, 0.071, 0.082, 2.1, 0.011, 0, 0.42, 0, -0.01], [0.75, 0.052, 0.058, 2.1, 0.01, 0, 0.42], [0.94, 0.047, 0.054, 2.1, 0.009, 0, 0.42], [1.0, 0.054, 0.061, 2.1, 0.009, 0, 0.42]], { crease: 22 });
  // sabaton
  const foot = new Mesh();
  const FP = lin1([[-0.084, 0.038, 0.074], [-0.055, 0.048, 0.1], [-0.012, 0.053, 0.112], [0.03, 0.055, 0.09], [0.08, 0.057, 0.064], [0.14, 0.058, 0.047], [0.185, 0.048, 0.037], [0.218, 0.027, 0.029], [0.244, 0.005, 0.02]]);
  const fr = (z, off = 0) => {
    const [w, h] = FP(z), W = w + off, Hh = h + off, pts = [], n = 11;
    for (let i = 0; i < n; i++) { const a = PI * i / (n - 1), x = W * Math.cos(a); pts.push([x, Math.max(0, Hh * Math.sin(a) ** 0.75 + 0.005 * Math.max(0, 1 - Math.abs(x) / (W * 0.4)) * (Hh / 0.05)), z]); }
    for (const t of [0.25, 0.5, 0.75]) pts.push([-W + 2 * W * t, -0.002, z]);
    return pts;
  };
  foot.loft(mat, [fr(-0.084, -0.012), fr(-0.08), fr(-0.055), fr(-0.012), fr(0.014)], { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  const zE = [0.0, 0.049, 0.095, 0.138, 0.178];
  for (let k = 0; k < 4; k++) { const z0 = zE[k], z1 = zE[k + 1] + 0.011; foot.loft(mat, [fr(z0, 0.0006), fr(z1 - 0.005, 0.0044), fr(z1, 0.0044), fr(z1, 0.0004)], { uv: BOX, capStart: true, capEnd: true, crease: 26 }); }
  foot.loft(mat, [fr(0.178, 0.0006), fr(0.203, 0.0012), fr(0.225, 0.0006), fr(0.244, 0)], { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  mF.add(foot, X(T(An[0], 0, An[2]), RY(yaw)));
  return m;
}

/**
 * Shoulder defence for the +X side: four lapped plates that follow the line neck → shoulder point → upper arm.
 * Each plate is a ridged saddle with hanging wings; its lower edge runs to a point on the ridge.
 */
function pauldron(mat, trim, Sh, El, lite) {
  const m = new Mesh(), dU = norm(sub(El, Sh));
  const C0 = [0.088, 1.548, -0.005], Cc = [Sh[0] + 0.058, Sh[1] + 0.03, -0.005], C2 = add(Sh, mul(dU, 0.215));
  const bez = (t) => [0, 1, 2].map((k) => (1 - t) ** 2 * C0[k] + 2 * t * (1 - t) * Cc[k] + t * t * C2[k]);
  const tan = (t) => norm([0, 1, 2].map((k) => 2 * (1 - t) * (Cc[k] - C0[k]) + 2 * t * (C2[k] - Cc[k])));
  const rn = lin1([[0, 0.062], [0.45, 0.078], [1, 0.067]]), rb = lin1([[0, 0.113], [0.42, 0.118], [0.7, 0.091], [1, 0.079]]);
  const frameAt = (t) => { const T_ = tan(t); let Bf = [0, 0, 1]; Bf = norm(sub(Bf, mul(T_, dot(Bf, T_)))); return { Bf, Nn: cross(Bf, T_) }; };
  // The wings (beyond ±90°) hang parallel to one fixed direction per plate (tw), so they cannot fold over on the inside of the shoulder bend.
  const surf = (t, ph, off, tw) => {
    const c = bez(t), { Bf, Nn } = frameAt(t), a = Math.abs(ph), h = PI / 2, RN = rn(t)[0] + off, RB = rb(t)[0] + off;
    const ridge = 1 + 0.17 * Math.max(0, 1 - a / (20 * D)), bb = RB * Math.sin(Math.min(a, h)) * Math.sign(ph);
    if (a <= h) { const nn = RN * Math.cos(ph) * ridge; return [c[0] + Nn[0] * nn + Bf[0] * bb, c[1] + Nn[1] * nn + Bf[1] * bb, c[2] + Nn[2] * nn + Bf[2] * bb]; }
    const W = frameAt(clamp(t, tw[0], tw[1])).Nn, drop = (a - h) * RB * (1 - 0.5 * smooth(0.12, 0.5, t));
    return [c[0] + Bf[0] * bb - W[0] * drop, c[1] + Bf[1] * bb - W[1] * drop, c[2] + Bf[2] * bb - W[2] * drop];
  };
  const plates = [[0.0, 0.40, 126, 0.05, 0.0062, [0, 0.2]], [0.33, 0.6, 112, 0.07, 0.013, [0.64, 1]], [0.53, 0.79, 104, 0.05, 0.008, [0.64, 1]], [0.72, 0.97, 98, 0.04, 0.0062, [0.72, 1]]];
  plates.forEach(([t0, t1, PhiDeg, lobe, flare, tw], k) => {
    const Phi = PhiDeg * D, nu = lite ? 10 : 14, nv = 3;
    const f = (u, v) => { const ph = (u * 2 - 1) * Phi, te = t1 + lobe * Math.max(0, Math.cos(ph * 0.85)) ** 2.2 - 0.02; return surf(mix(t0, te, v), ph, 0.0005 + flare * v ** 1.5, tw); };
    const sh = shell(m, mat, nu, nv, f, 0.0048, { crease: 24, ne: 0.06 });
    if (k < 3) { const edge = [], en = []; for (let i = 0; i <= nu; i++) { const P = sh.P[nv * sh.w + i], Q = sh.Q[nv * sh.w + i]; edge.push(P); en.push(sub(P, Q)); } if (!lite) bead(m, trim, edge, en, 0.0036, { seg: 5 }); }
  });
  return m;
}

/**
 * Arm harness between the given joints. split = {upper, elbow, fore} (Meshes) receives the pieces separately instead of m —
 * upper: the rerebrace · elbow: the couter and its wing · fore: vambrace and gauntlet cuff.
 */
function arm(m, mat, trim, sx, Sh, El, Wr, split = null) {
  const mU = split ? split.upper : m, mE = split ? split.elbow : m, mF = split ? split.fore : m;
  const dU = norm(sub(El, Sh)), dF = norm(sub(Wr, El)), out = norm([sx, -0.1, -0.25]);
  limbTube(mU, mat, 20, add(Sh, mul(dU, 0.02)), add(El, mul(dU, -0.015)), out, [[0, 0.058, 0.062, 2.1], [1, 0.048, 0.051, 2.1]], { crease: 30 });
  // couter: a ridged cup on the point of the elbow, and a fluted wing in the crook
  const pe = norm(mul(add(norm(sub(Sh, El)), norm(sub(Wr, El))), -1));
  let pn = norm(cross(sub(Sh, El), sub(Wr, El))); if (dot(pn, [sx, 0, 0.7]) < 0) pn = mul(pn, -1);
  const px = norm(cross(pn, pe)), Nc = 16, rings = [];
  for (const t of [-1, -0.8, -0.5, -0.15, 0.2, 0.5, 0.75, 0.92, 1]) {
    const rr = Math.sqrt(Math.max(0, 1 - (t * 0.98) ** 2)) ** 0.9 * (t > 0.5 ? 1 - 0.25 * (t - 0.5) / 0.5 : 1), c = add(El, mul(pe, t * 0.064 + 0.006));
    rings.push(Array.from({ length: Nc }, (_, i) => { const al = i / Nc * TAU, ca = Math.cos(al), sa = Math.sin(al), k = 0.06 * rr * (1 + 0.09 * Math.max(0, 1 - Math.abs(sa) / 0.3)); return add(c, add(mul(px, ca * k), mul(pn, sa * k * 0.95))); }));
  }
  mE.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 24 });
  const inner = mul(pe, -1);
  fanPlate(mE, mat, add(El, add(mul(inner, 0.018), mul(pn, 0.046))), pn, inner, 0.052, { egg: 0.2, flutes: 5, scallop: 0.045, boss: 0.016, rim: 0.005, seg: 20 });
  limbTube(mF, mat, 20, add(El, mul(dF, 0.035)), add(Wr, mul(dF, -0.03)), out, [[0, 0.05, 0.049, 2.1, 0.007, 0, 0.42], [0.5, 0.046, 0.045, 2.1, 0.007, 0, 0.42], [1, 0.039, 0.036, 2.1, 0.005, 0, 0.42]], { crease: 22 });
  // gauntlet cuff: a flared bell with a rolled lip
  limbTube(mF, mat, 20, add(Wr, mul(dF, -0.1)), add(Wr, mul(dF, 0.012)), out, [[0, 0.059, 0.056, 2.1], [0.05, 0.0635, 0.0605, 2.1], [0.11, 0.0635, 0.0605, 2.1], [0.17, 0.059, 0.056, 2.1], [1, 0.041, 0.036, 2.1]], { crease: 26 });
}

function aventail(m, mat) {
  const AV = lin1([[1.46, 0.262, 0.18], [1.5, 0.258, 0.176], [1.525, 0.242, 0.166], [1.55, 0.208, 0.153], [1.575, 0.165, 0.138], [1.6, 0.126, 0.124], [1.63, 0.106, 0.114], [1.7, 0.098, 0.108]]);
  const PH = angles(32), edge = (ph) => 1.497 - 0.022 * Math.max(0, Math.cos(ph)) ** 2 - 0.014 * Math.max(0, -Math.cos(ph)) ** 2;
  const ring = (s, off) => PH.map((ph) => { const y = mix(1.632, edge(ph), s), [a, b] = AV(y), q = secPt(ph, a + off, b + off, 2.2); return [q[0], y, q[1] + 0.002]; });
  const rings = [PH.map((ph) => { const q = secPt(ph, 0.098, 0.108, 2.2); return [q[0], 1.7, q[1] + 0.002]; })], rows = 6;
  for (let r = 0; r < rows; r++) { rings.push(ring(r / rows, 0.0004)); rings.push(ring((r + 1) / rows - 0.02, 0.0052)); }
  rings.push(ring(1, 0.0075), ring(1.035, 0.0075), ring(1.035, -0.008));
  m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 30 });
}

function cloak(m, mat, rnd, lite) {
  const K = lite ? 8 : 9, mPer = lite ? 5 : 6, F = pipeFolds(rnd, K, mPer, { jitter: 0.5, sharp: 0.7, ampJit: 0.3 }), nu = K * mPer, nv = lite ? 12 : 15;
  F.us.push(1); F.w.push(0); F.k.push(K - 1);
  const E = spline1([[0, 0.262, -0.06, -0.15], [0.1, 0.318, -0.086, -0.186], [0.22, 0.352, -0.09, -0.214], [0.4, 0.366, -0.035, -0.244], [0.7, 0.39, 0.018, -0.282], [0.93, 0.405, 0.045, -0.312], [1, 0.408, 0.048, -0.316]]);
  const yOf = (v) => mix(1.55, -0.03, v);
  const f = (u, v) => {
    const x = clamp(u, 0, 1) * nu, i = Math.min(nu - 1, Math.floor(x)), t = x - i;
    const uu = mix(F.us[i], F.us[i + 1], t), w = mix(F.w[i], F.w[i + 1], t), ak = mix(F.amp[F.k[i]], F.amp[F.k[i + 1]], t);
    const [ex, ez, bz] = E(v), psi = (uu * 2 - 1) * PI / 2, sx = Math.sin(psi), cx = Math.cos(psi), ry = ez - bz;
    let nx = sx / ex, nz = -cx / ry; const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
    const env = mix(Math.exp(-(((Math.abs(psi) - 70 * D) / (26 * D)) ** 2)) * smooth(1, 0.8, Math.abs(uu * 2 - 1)), 1, smooth(0.08, 0.5, v));
    const d = 0.06 * smooth(0.02, 0.8, v) ** 0.85 * env * ak * (w - 0.35) + 0.03 * smooth(0.8, 1, v) ** 2;
    return [ex * sx + nx * d, yOf(v), ez - ry * cx + nz * d];
  };
  const sh = shell(m, mat, nu, nv, f, (u, v) => 0.013 * (0.4 + 0.6 * smooth(0.04, 0.32, v)), { crease: 42, ne: 0.03 });
  // a rolled collar along the top edge
  const top = [], tn = []; for (let i = 0; i <= nu; i += 2) { top.push(sh.P[i]); tn.push(sub(sh.P[i], sh.Q[i])); }
  bead(m, mat, top, tn, 0.013, { seg: 6, lift: -0.004 });
  // and a heavy hem down each front edge
  for (const i of [0, nu]) { const pts = [], nn = []; for (let j = 1; j <= nv; j++) { const P = sh.P[j * sh.w + i], Q = sh.Q[j * sh.w + i]; pts.push(lerp(P, Q, 0.5)); nn.push([i ? 1 : -1, 0, 0.35]); } bead(m, mat, pts, nn, 0.0125, { seg: 6 }); }
}

/* ───────────────────────────── heraldic shield ───────────────────────────── */

/**
 * Carved heater shield bearing the city's charge — a bell within a ring — in low relief.
 * o: h (height, default 0.9; width = 0.8·h) · mat ('trim') · chargeMat (default mat) · strap (default true: hung from a nail by a guige).
 * Origin: centre of the flat back plane, facing +Z.
 */
export function shieldRelief(o = {}) {
  const mat = o.mat || 'trim', cm = o.chargeMat || mat, h = o.h ?? 0.9, W = 0.4 * h, m = new Mesh();
  const wv = (v) => W * (v < 0.26 ? 1 : Math.cos(((v - 0.26) / 0.74) * PI / 2) ** 0.82);
  const faceZ = (x, y) => 0.034 * h + 0.058 * h * (1 - Math.min(1, (x / W) ** 2)) + 0.014 * h * (1 - Math.min(1, (y / (h / 2)) ** 2));
  const face = (x, y) => [x, y, faceZ(x, y)];
  // body: curved face, flat back
  const nu = 12, nv = 14, P = [], w = nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, x = (i / nu * 2 - 1) * wv(v); P.push(face(x, h / 2 - v * h)); }
  const g1 = { group: ++m.gseq, crease: 30 }, g2 = { group: ++m.gseq }, g3 = { group: ++m.gseq, crease: 30 }, bk = (p) => [p[0], p[1], 0];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const A = j * w + i, B = A + 1, C = B + w, Dd = A + w; m.quad(mat, P[Dd], P[C], P[B], P[A], g1); m.quad(mat, bk(P[A]), bk(P[B]), bk(P[C]), bk(P[Dd]), g2); }
  const edge = (a, b) => m.quad(mat, P[b], bk(P[b]), bk(P[a]), P[a], g3);
  for (let i = 0; i < nu; i++) edge(i, i + 1);
  for (let j = 0; j < nv; j++) { edge(j * w + nu, (j + 1) * w + nu); edge((j + 1) * w, j * w); }
  // raised border
  const bw = 0.05 * h, bh = 0.011 * h, fn = (x, y) => surfNormal(face, x, y, 1e-3, [0, 0, 1]);
  for (const sd of [-1, 1]) surfBar(m, mat, (s, wl) => { const v = s * 0.995, hw = Math.min(bw / 2, wv(v) / 2), x = sd * (wv(v) - hw) + wl * Math.min(1, wv(v) / bw), y = h / 2 - v * h; return { p: face(x, y), n: fn(x, y) }; }, 18, bw / 2, bh, { sink: 0.004 * h });
  surfBar(m, mat, (s, wl) => { const x = mix(-W + bw, W - bw, s), y = h / 2 - bw / 2 + wl; return { p: face(x, y), n: fn(x, y) }; }, 6, bw / 2, bh, { sink: 0.004 * h });
  // the charge, modelled flat then laid onto the curved face
  const c = new Mesh(), cy = 0.035 * h, rh = 0.019 * h, sink = 0.004 * h;
  const ringOn = (cx, cyy, R, t, hh, seg) => {
    const frames = []; for (let i = 0; i < seg; i++) { const a = i / seg * TAU; frames.push({ p: [cx + R * Math.cos(a), cyy + R * Math.sin(a), 0], n: [Math.cos(a), Math.sin(a), 0], b: [0, 0, 1] }); }
    c.sweep(cm, [[t, -sink], [t, hh * 0.45], [t * 0.55, hh], [-t * 0.55, hh], [-t, hh * 0.45], [-t, -sink]], frames, { closed: true, loop: true, uv: BOX, crease: 34 });
  };
  ringOn(0, cy, 0.268 * h, 0.021 * h, rh, 40);
  // bell: half a lathe, pressed flat
  const Hb = 0.3 * h, Rb = 0.132 * h, by = cy - 0.165 * h;
  const prof = [[0.9, 0], [0.99, 0.02], [1, 0.05], [0.95, 0.082], [0.99, 0.096], [0.94, 0.112], [0.915, 0.13], [0.83, 0.19], [0.71, 0.3], [0.61, 0.44], [0.545, 0.59], [0.5, 0.71], [0.545, 0.732], [0.49, 0.755], [0.485, 0.79], [0.445, 0.85], [0.365, 0.905], [0.25, 0.94], [0.12, 0.955], [0, 0.958]].map(([r, y]) => [r * Rb, y * Hb]);
  const kz = 0.21, half = (profile, x0, y0) => {
    const b = new Mesh().lathe(cm, [[0, profile[0][1]], ...profile], { seg: 14, a0: 0, a1: PI, uv: BOX, crease: 30 });
    b.deform((p) => [p[0], p[1], p[2] * kz]);
    const outline = [...profile.map((q) => [q[0], q[1]]), ...profile.slice(0, -1).reverse().map((q) => [-q[0], q[1]])];
    b.extrude(cm, outline, [], -0.0005, 0, { front: false, side: false });
    c.add(b, T(x0, y0, -sink));
  };
  half(prof, 0, by);
  half([[0.2, -0.2], [0.26, -0.15], [0.2, -0.08], [0.09, -0.04], [0.085, 0.01]].map(([r, y]) => [r * Rb, y * Hb]), 0, by);   // clapper
  ringOn(0, by + Hb * 0.958 + 0.021 * h, 0.024 * h, 0.0085 * h, rh * 0.8, 16);                                                  // crown loop
  c.subdivide(0.05 * h);
  c.deform((p) => [p[0], p[1], p[2] + faceZ(p[0], p[1])]);
  m.add(c);
  if (o.strap !== false) {
    const ax = [0, h / 2 + 0.3 * h], t = 0.012 * h, sw = 0.022 * h;
    for (const sd of [-1, 1]) { const a = [sd * W * 0.62, h / 2 - 0.01 * h], d = norm([ax[0] - a[0], ax[1] - a[1], 0]), nx = [-d[1] * sw, d[0] * sw]; m.extrude(mat, [[a[0] - nx[0], a[1] - nx[1]], [a[0] + nx[0], a[1] + nx[1]], [ax[0] + nx[0], ax[1] + nx[1]], [ax[0] - nx[0], ax[1] - nx[1]]], [], 0, t, { back: true, crease: 20 }); }
    const nail = new Mesh().lathe(mat, [[0, 0], [0.034 * h, 0], [0.034 * h, 0.009 * h], [0.026 * h, 0.018 * h], [0.012 * h, 0.023 * h], [0, 0.024 * h]], { seg: 12, uv: BOX });
    m.add(nail, X(T(ax[0], ax[1], t * 0.5), RX(PI / 2)));
  }
  return m;
}

/** The armoured figure in its own space (soles at y = 0, ≈1.96 tall, facing +Z). pose: 'sword' | 'shield' | 'effigy'. */
function figure(o, pose) {
  const mat = o.mat || 'trim', trim = o.trimMat || mat, swordMat = o.swordMat || mat, cloakMat = o.cloakMat || mat, lite = !!o.lite;
  const rnd = RNG(1000 + (o.seed ?? 1) * 7919), fig = new Mesh(), eff = pose === 'effigy';
  const bow = eff ? 16 * D : (5.5 + rnd() * 3.5) * D, yaw = eff ? 0 : (rnd() * 2 - 1) * 3.5 * D, fwd = eff ? 0 : (rnd() * 2 - 1) * 0.014;

  if (!eff) cloak(fig, cloakMat, rnd, lite);
  cuirass(fig, mat, trim); fauld(fig, mat, trim); tassets(fig, mat, trim); skirt(fig, cloakMat, rnd, lite);
  const lq = eff ? { kx: 0.102, ax: 0.108, yaw: 7 } : {};
  fig.add(leg(mat, trim, fwd, lq)); fig.add(leg(mat, trim, -fwd, lq), S(-1, 1, 1));
  aventail(fig, mat);
  const kind = o.helm || (eff ? 'bascinet' : 'great');
  if (kind === 'bascinet') fig.add(bascinet(mat, trim, { lite }), X(T(0, 1.6, 0), RY(yaw), RX(bow), T(0, -0.008, 0.002), S(1.07)));
  else fig.add(greatHelm(mat, trim, { crown: kind === 'crown', crownMat: o.crownMat, lite }), X(T(0, 1.6, 0), RY(yaw), RX(bow), T(0, 0.012, 0.004), S(1.1)));

  // hands: [side, wrist, finger direction, back-of-hand direction, curls, elbow pole]
  const hands = [], perp = (up0, dir) => norm(sub(up0, mul(dir, dot(up0, dir))));
  if (pose === 'sword') {
    const sw = sword(swordMat, trim, {}), lean = -3.2 * D, tip = [0, -0.02, 0.31];
    fig.add(sw.mesh, X(T(...tip), RX(lean)));
    const top = [0, tip[1] + sw.top * Math.cos(lean), tip[2] + sw.top * Math.sin(lean)];
    for (const [sx, dir, lift, back, curls] of [[1, norm([-0.9, -0.14, 0.3]), 0.027, 0.06, [26, 40, 38]], [-1, norm([0.9, -0.16, 0.26]), 0.07, 0.056, [22, 34, 30]]]) {
      const up = perp([0, 1, 0.12], dir); hands.push([sx, add(add(top, mul(up, lift)), mul(dir, -back)), dir, up, curls, [sx, -0.1, -0.6]]);
    }
  } else if (pose === 'shield') {
    const sw = sword(swordMat, trim, {}), lean = -3.2 * D, tip = [-0.14, -0.02, 0.3];
    fig.add(sw.mesh, X(T(...tip), RX(lean)));
    const top = [tip[0], tip[1] + sw.top * Math.cos(lean), tip[2] + sw.top * Math.sin(lean)];
    const dR = norm([0.42, -0.3, 0.86]), uR = perp([0, 1, 0.1], dR);
    hands.push([-1, add(add(top, mul(uR, 0.027)), mul(dR, -0.058)), dR, uR, [26, 40, 38], [-1, -0.2, -0.5]]);
    const SH = 1.1, Ms = X(T(0.345, 0, 0.21), RY(20 * D), RX(-5 * D), T(0, SH / 2, 0));
    fig.add(shieldRelief({ h: SH, mat, chargeMat: trim, strap: false }), Ms);
    const edge = xf(Ms, [-0.03, SH / 2, 0.035]), dL = norm([0.16, -0.72, 0.66]), uL = perp([0.2, 0.55, 0.8], dL);
    hands.push([1, add(edge, add(mul(dL, -0.05), mul(uL, 0.028))), dL, uL, [30, 46, 40], [1, -0.3, -0.5]]);
  } else {
    // effigy: hands joined in prayer on the breast, the sword laid at the left side
    const sw = sword(swordMat, trim, { blade: 0.8 });
    fig.add(sw.mesh, T(0.305, 0.14, -0.118));
    const dir = norm([0, 0.82, 0.57]);
    for (const sx of [-1, 1]) hands.push([sx, [sx * 0.0225, 1.345, 0.216], dir, [sx, 0, 0], [5, 7, 6], [sx, -0.5, -0.25]]);
  }
  for (const [sx, Wr, dir, up, curls, pole] of hands) {
    const Sh = [sx * 0.232, 1.558, -0.005], El = ik2(Sh, Wr, 0.305, 0.262, pole);
    fig.add(pauldron(mat, trim, [0.232, 1.558, -0.005], [Math.abs(El[0]), El[1], El[2]], lite), sx < 0 ? S(-1, 1, 1) : null);
    arm(fig, mat, trim, sx, Sh, El, Wr);
    fig.add(gauntletHand(mat, trim, sx > 0 ? 1 : -1, curls, lite), handMatrix(Wr, dir, up));
  }
  if (!eff) {
    // cloak brooch at the throat: a quatrefoil with cords running back over the shoulders
    const bp = [0, 1.48, 0.191], bn = norm([0, 0.32, 1]);
    fanPlate(fig, trim, bp, bn, [0, 1, 0], 0.03, { flutes: 4, scallop: 0.2, boss: 0.012, rim: 0.0045, seg: 24 });
    rivet(fig, trim, add(bp, mul(bn, 0.011)), bn, 0.0085, { h: 0.007 });
    for (const sx of [-1, 1]) {
      const pts = [], nn = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([sx * (0.024 + 0.15 * t), 1.484 + 0.058 * t - 0.01 * Math.sin(PI * t), 0.196 - 0.045 * t ** 1.6]); nn.push([sx * 0.3, 0.3, 1]); }
      bead(fig, cloakMat, pts, nn, 0.0062, { seg: 6 });
    }
  }
  return fig;
}

/**
 * Standing sentinel in full armour, cloaked, hands on a planted sword.
 * o: h total height incl. base (2.6) · mat ('trim') · trimMat / swordMat / cloakMat / crownMat (default: mat) ·
 *    helm 'great' | 'bascinet' | 'crown' · pose 'sword' | 'shield' · seed · base (false to omit) · lite (fewer rivets and folds).
 * Origin: centre of the base, facing +Z.
 */
export function knight(o = {}) {
  const mat = o.mat || 'trim', fig = figure(o, o.pose === 'shield' ? 'shield' : 'sword');
  const out = new Mesh(), bh = o.base === false ? 0 : 0.1;
  if (bh) { out.box(mat, [-0.53, 0, -0.5], [0.53, 0.045, 0.46], { ch: 0.012 }); out.box(mat, [-0.49, 0.03, -0.46], [0.49, bh, 0.42], { ch: 0.02 }); }
  out.add(fig, T(0, bh, 0));
  const { hi } = out.bounds();
  return out.transform(S((o.h ?? 2.6) / hi[1]));
}

/**
 * Recumbent tomb knight: armoured, hands joined in prayer, head on two cushions, feet against a block, sword at the left side.
 * o: len slab length (2.15) · mat · trimMat / swordMat · helm ('bascinet' | 'great' | 'crown') · seed · slab (false to omit).
 * Origin: centre of the slab's underside; the head points toward −Z, the figure faces up.
 */
export function effigy(o = {}) {
  const mat = o.mat || 'trim', trim = o.trimMat || mat, fig = figure({ ...o, cloakMat: o.cloakMat || mat }, 'effigy');
  const zs = -0.136;                                    // top of the slab in figure space (the figure's back rests on it)
  // cushions under the head: a square one, and a smaller one set lozenge-wise, each with corner tassels
  const cushion = (cx, cy, half, thick, z0, rot) => {
    const c = new Mesh(), PHc = angles(32);
    const ring = (t, k) => PHc.map((ph) => { const cs = Math.cos(ph), sn = Math.sin(ph), r = half * k / Math.max(Math.abs(cs), Math.abs(sn)) * (0.93 + 0.12 * Math.abs(Math.sin(2 * ph)) ** 3); return [r * sn, r * cs, t * thick]; });
    c.loft(mat, [ring(0, 0.84), ring(0.16, 0.97), ring(0.42, 1), ring(0.7, 0.95), ring(0.9, 0.8), ring(1, 0.55)], { uv: BOX, capStart: true, capEnd: true, crease: 40 });
    // piping along the seam, and a tassel at every corner
    bead(c, trim, ring(0.42, 1.005), PHc.map((ph) => [Math.sin(ph), Math.cos(ph), 0]), 0.006, { loop: true, seg: 5 });
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) c.add(new Mesh().lathe(mat, [[0, -0.008], [0.009, -0.005], [0.015, 0.006], [0.015, 0.012], [0.008, 0.02], [0.012, 0.026], [0.021, 0.052], [0.022, 0.062], [0, 0.064]], { seg: 8, uv: BOX, crease: 40 }), X(T(sx * half * 1.02, sy * half * 1.02, thick * 0.36), RZ(-Math.atan2(sx, sy)), RX(0.45)));
    fig.add(c, X(T(cx, cy, z0), RZ(rot)));
  };
  cushion(0, 1.8, 0.205, 0.062, zs - 0.004, 0);
  cushion(0, 1.805, 0.135, 0.05, zs + 0.036, PI / 4);
  // block under the feet
  fig.box(mat, [-0.215, -0.12, zs - 0.004], [0.215, 0.004, 0.215], { ch: 0.014 });
  // whatever would hang below the figure's back (the skirt's rear pleats) is pressed flat inside the slab
  fig.deform((p) => (p[2] < zs - 0.055 ? [p[0], p[1], zs - 0.055] : p));
  if (o.slab !== false) fig.box(mat, [-0.47, -0.15, zs - 0.07], [0.47, 2.06, zs], { ch: 0.012 });
  const { lo, hi } = fig.bounds(), s = (o.len ?? 2.15) / (hi[1] - lo[1]);
  // stand → lie: figure up (+Y) becomes −Z, figure front (+Z) becomes up
  return new Mesh().add(fig, X(S(s), T(0, o.slab === false ? -zs : -(zs - 0.07), (lo[1] + hi[1]) / 2), RX(-PI / 2)));
}

/* ───────────────────────────── mourner ───────────────────────────── */

/**
 * Hooded mourner ("pleurant"): a bowed figure wrapped in a heavy cloak, face lost in the hood, hands veiled in the sleeves.
 * o: h total height incl. base (1.9) · mat ('trim') · propMat (held object, default mat) · holds 'none' | 'book' | 'bell' | 'lamp' ·
 *    seed (head turn / tilt, sway of the stance, fold layout, optional diagonal drape) · drape 'none' | 'left' | 'right' · base (false to omit).
 * Origin: centre of the base, facing +Z. With holds:'lamp' an anchor {type:'lamp'} marks where a flame could sit.
 */
export function mourner(o = {}) {
  const mat = o.mat || 'trim', prop = o.propMat || mat, holds = o.holds || 'none', rnd = RNG(4000 + (o.seed ?? 1) * 104729), m = new Mesh();
  const sway = (rnd() * 2 - 1) * 0.024, turn = (rnd() * 2 - 1) * 15 * D, tilt = (rnd() * 2 - 1) * 7 * D, bow = rnd() * 10 * D;
  const drape = o.drape ?? (rnd() < 0.45 ? (rnd() < 0.5 ? 'left' : 'right') : 'none');
  const cx = (y) => sway * Math.sin(PI * clamp(y / 1.5, 0, 1)), cz = (y) => 0.03 * smooth(0.9, 1.5, y);
  // half width · back depth · front depth · squareness. The front swells at waist height: the forearms, held together under the cloak.
  const BODY0 = spline1([[-0.03, 0.302, 0.252, 0.282, 2.15], [0.035, 0.288, 0.24, 0.27, 2.15], [0.2, 0.262, 0.208, 0.244, 2.15], [0.55, 0.236, 0.176, 0.222, 2.2], [0.9, 0.232, 0.162, 0.222, 2.4], [1.03, 0.244, 0.164, 0.244, 2.7], [1.105, 0.25, 0.166, 0.25, 2.8], [1.165, 0.244, 0.16, 0.202, 2.5], [1.25, 0.236, 0.152, 0.16, 2.2], [1.38, 0.212, 0.13, 0.134, 2.15], [1.44, 0.16, 0.112, 0.112, 2.15], [1.5, 0.108, 0.098, 0.098, 2.15]]);
  const BODY = (y) => { const v = BODY0(y); return [v[0], v[2], v[1], v[3]]; };          // [a, bFront, bBack, e]
  const bodySec = (ph, y, off = 0) => { const [a, bf, bb, e] = BODY(y); return secPt(ph, a + off, (Math.cos(ph) >= 0 ? bf : bb) + off, e); };

  // the robe: long pipe folds, each dying away at its own height, breaking where they meet the ground
  const K = 12, mPer = 6, F = pipeFolds(rnd, K, mPer, { jitter: 0.6, sharp: 0.68, ampJit: 0.4 });
  const wob = Array.from({ length: K }, () => rnd() * TAU), fc = Array.from({ length: K }, (_, k) => { let s0 = 0, n0 = 0; F.k.forEach((kk, i) => { if (kk === k) { s0 += F.us[i]; n0++; } }); return wrapPh((s0 / n0 + 0.5 / K / 2) * TAU); });
  // folds at the front begin under the forearms; those at the sides and back rise toward the shoulders
  const start = fc.map((c) => (Math.abs(c) < 62 * D ? 1.085 + rnd() * 0.03 : 0.95 + rnd() * 0.5)), fade = fc.map((c) => (Math.abs(c) < 62 * D ? 0.07 : 0.22));
  const robePt = (i, y) => {
    const k = F.k[i], ph = (F.us[i] + 0.55 * sway * (1 - y / 1.5) + 0.006 * Math.sin(2.4 * y + 12.6 * F.us[i] + wob[0])) * TAU, grow = smooth(1.46, 0.4, y);   // (the wander must be continuous across folds, or neighbours cross)
    const amp = (0.008 + 0.036 * grow) * F.amp[k] * (1 - smooth(start[k] - 0.02, start[k] + fade[k], y)) * (y < 0.1 ? 0.55 + 4.5 * Math.max(0, y) : 1) * F.w[i];
    const q = bodySec(ph, y, amp), kick = y < 0.1 ? 0.034 * (1 - Math.max(0, y) / 0.1) ** 2 : 0, rl = Math.hypot(q[0], q[1]) || 1;
    return [cx(y) + q[0] * (1 + kick / rl), y, cz(y) + q[1] * (1 + kick / rl)];
  };
  m.loft(mat, [-0.03, 0.03, 0.11, 0.28, 0.5, 0.74, 0.92, 1.03, 1.1, 1.165, 1.24, 1.32, 1.4, 1.45, 1.5].map((y) => F.us.map((_, i) => robePt(i, y))), { uv: BOX, capStart: true, capEnd: true, crease: 40 });

  // shoulder cape of the hood, its hem dipping to a point on the breast
  const PHC = angles(40), ph0 = rnd() * TAU;
  const hem = (ph) => 1.288 - 0.058 * Math.max(0, Math.cos(ph)) ** 3 - 0.03 * Math.max(0, -Math.cos(ph)) ** 2 + 0.01 * Math.sin(3 * ph + ph0);
  const capePt = (ph, t, off) => { const y = mix(1.52, hem(ph), t), e = 0.016 + 0.017 * t + off + 0.005 * t * Math.cos(9 * ph + ph0), q = bodySec(ph, Math.min(y, 1.5), e); return [cx(y) + q[0], y, cz(y) + q[1]]; };
  m.loft(mat, [[0, 0], [0.3, 0], [0.6, 0], [0.86, 0], [1, 0], [1, -0.018], [0.9, -0.018]].map(([t, off]) => PHC.map((ph) => capePt(ph, t, off))), { uv: BOX, capStart: true, capEnd: true, crease: 34 });

  // hood: a fan of ovals hinged under the chin, ending in a pointed opening that overhangs the face
  const hood = new Mesh(), C = [0, 1.468, 0.095], TH = [0, 20, 42, 64, 84, 100, 112, 121], N = 24, PHH = angles(N);
  const HL = [0.225, 0.243, 0.256, 0.256, 0.246, 0.233, 0.223, 0.216], HA = [0.118, 0.124, 0.128, 0.126, 0.118, 0.107, 0.097, 0.09], HK = [0, 0, 0.004, 0.008, 0.012, 0.016, 0.019, 0.021];
  const fanRing = (i, scale = 1, depth = 0) => {
    const th = TH[i] * D, dir = [0, Math.sin(th), -Math.cos(th)], nrm = [0, Math.cos(th), Math.sin(th)], Np = [0, C[1] - 0.012 * TH[i] / 121, C[2] + 0.032 * TH[i] / 121], L = HL[i];
    return PHH.map((ps) => { const q = secPt(ps, HA[i] * scale, L / 2 * scale, 2.1, HK[i] * scale, 0, 0.55), al = q[1] + L / 2; return [q[0], Np[1] + dir[1] * al - nrm[1] * depth, Np[2] + dir[2] * al - nrm[2] * depth]; });
  };
  hood.loft(mat, [...TH.map((_, i) => fanRing(i)), fanRing(7, 0.87, 0.012), fanRing(7, 0.74, 0.09)], { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  hood.loft('dark', [fanRing(7, 0.855, 0.017), fanRing(7, 0.73, 0.088)], { uv: BOX, capStart: true, capEnd: true });
  const rimR = fanRing(7, 1.0, -0.002), rimC = rimR.reduce((s2, p) => add(s2, p), [0, 0, 0]).map((v) => v / N);
  bead(hood, mat, rimR, rimR.map((p) => sub(p, rimC)), 0.011, { loop: true, seg: 6 });
  m.add(hood, X(T(cx(1.47), 1.47, cz(1.47)), RY(turn), RZ(tilt), RX(bow), T(0, -1.47, 0)));

  const HC = [cx(1.08), 1.085, 0.238 + cz(1.08)], carry = holds === 'bell' || holds === 'lamp';
  const handR = [HC[0] - 0.105, 1.1, HC[2] + 0.012];             // where the right hand comes forward when it carries something
  // the point of the hood, lying on the back of the cape
  { const rings = []; for (const t of [0, 0.3, 0.6, 0.85, 1]) rings.push(angles(10).map((ph) => { const q = secPt(ph, mix(0.062, 0.01, t ** 1.3), mix(0.03, 0.009, t), 2.2); const y = mix(1.5, 1.3, t), b = BODY(Math.min(y, 1.5))[2]; return [cx(y) + q[0], y, cz(y) - b - 0.026 - 0.017 * Math.min(1, (1.52 - y) / 0.23) + q[1]]; })); m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 34 }); }
  // U-shaped folds hanging between the arms, below the cape
  for (let i = 0; i < 2; i++) {
    const pts = [], nn = [], w = 0.172 - 0.03 * i, yS = 1.268 - 0.02 * i, yLow = 1.215 - 0.035 * i;
    for (let j = 0; j <= 14; j++) { const t = j / 14 * 2 - 1, x = w * t, y = yLow + (yS - yLow) * Math.abs(t) ** 1.8, [a, b, , e] = BODY(y); pts.push([cx(y) + x, y, cz(y) + (b + 0.012) * Math.max(0.05, 1 - Math.abs(x / (a + 0.012)) ** e) ** (1 / e)]); nn.push([x * 2, -0.2, 1]); }
    bead(m, mat, pts, nn, 0.0165 - 0.002 * i, { seg: 6, flat: 0.8 });
  }
  // optional: a fold of the cloak thrown across the breast from one shoulder
  if (drape !== 'none') {
    const sd = drape === 'left' ? 1 : -1, path = spline1([[0, 150, 1.4], [0.22, 78, 1.455], [0.45, 30, 1.345], [0.72, -28, 1.2], [1, -78, 1.06]]);
    const g = (ph, y) => { const q = bodySec(ph, y, 0.046); return [cx(y) + q[0], y, cz(y) + q[1]]; };
    surfBar(m, mat, (s2, wl) => { const [deg, y] = path(s2), ph = sd * deg * D, yy = y + wl; const p = g(ph, yy); return { p, n: surfNormal(g, ph, yy, 2e-3, [p[0], 0.1, p[2]]) }; }, 24, (s2) => (0.03 + 0.024 * Math.sin(PI * s2)) * Math.min(1, s2 / 0.1, (1 - s2) / 0.14) ** 0.6 + 0.002, 0.022, { sink: 0.05, crease: 30 });
  }
  // shoes showing under the hem
  for (const sx of [-1, 1]) {
    const c = [sx * 0.088 + cx(0), 0.026, 0.262 + (sx * sway > 0 ? 0.014 : -0.006)], rings = [];
    for (const t of [-1, -0.6, -0.1, 0.4, 0.75, 0.94, 1]) { const rr = Math.sqrt(Math.max(0.0004, 1 - t * t)) ** 0.8; rings.push(angles(12).map((ph) => { const q = secPt(ph, 0.044 * rr, 0.03 * rr, 2.3); return [c[0] + q[0] + sx * 0.02 * t, Math.max(-0.005, c[1] + q[1]), c[2] + t * 0.085]; })); }
    m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 34 });
  }
  // what the veiled hands carry
  const mound = (c, r) => { const rings = []; for (const t of [-1, -0.7, -0.25, 0.25, 0.7, 1]) { const rr = Math.sqrt(Math.max(0.0009, 1 - t * t)); rings.push(angles(12).map((ph) => { const q = secPt(ph, r[0] * rr, r[2] * rr, 2.2); return [c[0] + q[0], c[1] + t * r[1], c[2] + q[1]]; })); } m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 40 }); };
  // the line of the forearms under the cloth: a heavy roll from elbow to elbow, dipping to the joined hands
  { const pts = [], nn = []; for (let j = 0; j <= 16; j++) { const t = j / 16 * 2 - 1, x = 0.215 * t, y = 1.066 + 0.075 * Math.abs(t) ** 1.1, [a, b, , e] = BODY(y); pts.push([cx(y) + x, y, cz(y) + (b - 0.012) * Math.max(0.03, 1 - Math.abs(x / a) ** e) ** (1 / e)]); nn.push([t, 0.35, 1]); }
    bead(m, mat, pts, nn, 0.043, { seg: 8, flat: 0.6 }); }
  if (holds === 'none') { // hands joined under the cloak: one wedge, not two knobs
    const c = [HC[0], HC[1] - 0.022, HC[2] - 0.022], rings = [];
    for (const t of [-1, -0.8, -0.45, 0, 0.45, 0.8, 1]) { const rr = Math.sqrt(Math.max(0.001, 1 - t * t)) ** 0.8; rings.push(angles(14).map((ph) => { const q = secPt(ph, 0.088 * rr, 0.058 * rr, 2.25, 0.011 * rr, 0, 0.35); return [c[0] + q[0], c[1] + t * 0.06 - 0.3 * q[1], c[2] + q[1]]; })); }
    m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: 26 });
  }
  if (holds === 'book') {
    const bk = new Mesh();
    bk.box(prop, [-0.082, -0.112, -0.02], [0.086, 0.112, 0.02], { ch: 0.003 });
    for (const z of [-1, 1]) bk.box(prop, [-0.094, -0.121, z > 0 ? 0.017 : -0.03], [0.094, 0.121, z > 0 ? 0.03 : -0.017], { ch: 0.004 });
    bk.box(prop, [-0.104, -0.121, -0.03], [-0.09, 0.121, 0.03], { ch: 0.005 });
    for (const y of [-0.08, -0.027, 0.027, 0.08]) bk.box(prop, [-0.108, y - 0.007, -0.033], [-0.089, y + 0.007, 0.033], { ch: 0.003 });
    for (const y of [-0.06, 0.06]) bk.box(prop, [0.078, y - 0.012, -0.012], [0.101, y + 0.012, 0.034], { ch: 0.004 });
    for (const [x, y] of [[-0.066, -0.093], [0.066, -0.093], [-0.066, 0.093], [0.066, 0.093], [0, 0]]) rivet(bk, prop, [x, y, 0.03], [0, 0, 1], x === 0 ? 0.013 : 0.0085, { h: 0.007 });
    m.add(bk, X(T(HC[0], 1.215, HC[2] + 0.012), RX(-24 * D), RZ((rnd() * 2 - 1) * 0.08)));
    for (const sx of [-1, 1]) mound([HC[0] + sx * 0.082, 1.1, HC[2] + 0.004], [0.056, 0.04, 0.04]);
  } else if (holds === 'bell' || holds === 'lamp') {
    const hx = handR[0], hz = handR[2] + 0.008, it = new Mesh();
    if (holds === 'bell') {
      it.lathe(prop, [[0, 0.004], [0.05, 0.004], [0.056, 0], [0.058, 0.012], [0.05, 0.022], [0.04, 0.05], [0.033, 0.082], [0.03, 0.098], [0.022, 0.108], [0.011, 0.112], [0.009, 0.118], [0.0115, 0.15], [0.01, 0.18], [0.016, 0.19], [0.016, 0.2], [0, 0.208]], { seg: 16, uv: BOX, crease: 30 });
      it.lathe(prop, [[0, -0.03], [0.01, -0.028], [0.013, -0.018], [0.008, -0.008], [0.005, 0.006], [0, 0.006]], { seg: 8, uv: BOX });
      m.add(it, X(T(hx, 0.905, hz), RZ(0.1), RX(-0.06)));
    } else {
      it.lathe(prop, [[0, 0], [0.048, 0], [0.048, 0.012], [0.04, 0.016], [0.04, 0.021], [0, 0.021]], { seg: 6, uv: BOX, crease: 20 });
      it.lathe('dark', [[0, 0.018], [0.031, 0.018], [0.031, 0.113], [0, 0.113]], { seg: 6, uv: BOX, crease: 20 });
      for (let k = 0; k < 6; k++) { const a = (k + 0.0) / 6 * TAU; it.box(prop, [Math.cos(a) * 0.036 - 0.0045, 0.018, Math.sin(a) * 0.036 - 0.0045], [Math.cos(a) * 0.036 + 0.0045, 0.114, Math.sin(a) * 0.036 + 0.0045]); }
      it.lathe(prop, [[0, 0.109], [0.04, 0.109], [0.052, 0.116], [0.05, 0.124], [0.02, 0.165], [0.008, 0.172], [0.008, 0.18], [0, 0.182]], { seg: 6, uv: BOX, crease: 20 });
      const ring = []; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; ring.push([Math.cos(a) * 0.017, 0.196 + Math.sin(a) * 0.017, 0]); }
      bead(it, prop, ring, ring.map((p) => [p[0], p[1] - 0.196, 0]), 0.0042, { loop: true, seg: 5 });
      m.add(it, T(hx, 0.878, hz));
      m.anchor('lamp', [hx, 0.878 + 0.066, hz], { s: 0.05 });
    }
    mound([hx, 1.1, hz - 0.01], [0.046, 0.05, 0.05]); mound([HC[0] + 0.07, HC[1] - 0.006, HC[2] - 0.02], [0.056, 0.038, 0.04]);
  }

  const out = new Mesh(), bh = o.base === false ? 0 : 0.08;
  if (bh) out.box(mat, [-0.42, 0, -0.37], [0.42, bh, 0.4], { ch: 0.018 });
  out.add(m, T(0, bh, 0));
  const { hi } = out.bounds();
  return out.transform(S((o.h ?? 1.9) / hi[1]));
}

/* ───────────────────────────── gargoyle ───────────────────────────── */

/**
 * Waterspout grotesque: a long-necked beast crouched on a corbel, jaws open around a lead spout. Carved in flat planes.
 * o: len projection from the wall (1.6) · mat ('trim') · spoutMat ('lead') · seed.
 * Origin: on the wall plane at the beast's spine, facing +Z (it leans out and down).
 */
export function gargoyle(o = {}) {
  const mat = o.mat || 'trim', lead = o.spoutMat || 'lead', rnd = RNG(77 + (o.seed ?? 1) * 31), m = new Mesh(), F = { uv: BOX, capStart: true, capEnd: true, crease: 14 };
  const spineY = (z) => -0.02 - 0.15 * (z / 1.2) ** 2;
  // corbel
  const cp = [[0, -0.62], [0.16, -0.62], [0.2, -0.56], [0.2, -0.5], [0.34, -0.42], [0.46, -0.3], [0.52, -0.24], [0.52, -0.17], [0, -0.17]];
  m.add(new Mesh().extrude(mat, cp, [], -0.2, 0.2, { crease: 14 }), RY(-PI / 2));
  m.box(mat, [-0.235, -0.215, 0], [0.235, -0.165, 0.56], { ch: 0.012 });
  // body and neck: octagonal, flat-bellied, with a keel along the back
  const sec = (z, a, b, k = 0.035) => { const y = spineY(z); return [[0, y + b + k, z], [0.62 * a, y + 0.72 * b, z], [a, y + 0.08 * b, z], [0.8 * a, y - 0.7 * b, z], [0.3 * a, y - b, z], [-0.3 * a, y - b, z], [-0.8 * a, y - 0.7 * b, z], [-a, y + 0.08 * b, z], [-0.62 * a, y + 0.72 * b, z]]; };
  m.loft(mat, [[-0.03, 0.2, 0.2], [0.3, 0.19, 0.19], [0.52, 0.215, 0.215], [0.7, 0.16, 0.17], [0.86, 0.118, 0.135], [1.04, 0.108, 0.122], [1.16, 0.13, 0.14]].map(([z, a, b]) => sec(z, a, b)), F);
  // crest of fins down the spine
  for (let i = 0; i < 6; i++) { const z = 0.16 + i * 0.155, y = spineY(z) + (i < 3 ? 0.2 : 0.14) + 0.02, h = 0.085 - i * 0.006; m.loft(mat, [[[-0.017, y - 0.04, z + 0.055], [0.017, y - 0.04, z + 0.055], [0.017, y - 0.04, z - 0.055], [-0.017, y - 0.04, z - 0.055]], [[-0.004, y + h, z - 0.06], [0.004, y + h, z - 0.06], [0.004, y + h, z - 0.075], [-0.004, y + h, z - 0.075]]], F); }
  // head: a wedge of a skull, tilted down
  const head = new Mesh();
  const hs = (z, a, top, bot) => [[0, top + 0.022, z], [0.55 * a, top, z], [a, top * 0.35, z], [0.92 * a, bot, z], [-0.92 * a, bot, z], [-a, top * 0.35, z], [-0.55 * a, top, z]];
  head.loft(mat, [hs(-0.06, 0.15, 0.15, -0.03), hs(0.1, 0.152, 0.15, -0.02), hs(0.2, 0.118, 0.085, -0.012), hs(0.34, 0.085, 0.06, -0.006), hs(0.45, 0.05, 0.036, 0)], F);
  // brows, eyes, horns
  for (const sx of [-1, 1]) {
    head.loft(mat, [[[sx * 0.03, 0.135, 0.07], [sx * 0.15, 0.085, 0.05], [sx * 0.16, 0.06, 0.11], [sx * 0.035, 0.105, 0.15]], [[sx * 0.03, 0.165, 0.09], [sx * 0.165, 0.118, 0.07], [sx * 0.17, 0.1, 0.13], [sx * 0.035, 0.14, 0.16]]], F);
    head.loft('dark', [[[sx * 0.05, 0.1, 0.165], [sx * 0.135, 0.07, 0.142], [sx * 0.1, 0.045, 0.17]], [[sx * 0.058, 0.094, 0.178], [sx * 0.125, 0.07, 0.158], [sx * 0.1, 0.052, 0.181]]], F);
    const hb = [sx * 0.105, 0.12, -0.02], ht = [sx * 0.2, 0.26, -0.3], d = norm(sub(ht, hb)), u1 = norm(cross(d, [0, 0, 1])), u2 = cross(d, u1);
    head.loft(mat, [0, 0.45, 0.85, 1].map((t) => { const c = add(lerp(hb, ht, t), [0, 0.03 * Math.sin(PI * t), 0]), r = 0.042 * (1 - t) ** 0.8 + 0.003; return [add(c, mul(u1, r)), add(c, mul(u2, r)), add(c, mul(u1, -r)), add(c, mul(u2, -r))]; }), F);
  }
  // teeth of the upper jaw
  for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) { const z = 0.2 + i * 0.05, a = mix(0.118, 0.05, (z - 0.2) / 0.25) * 0.86, w = 0.013; head.loft(mat, [[[sx * a - w, -0.004, z - w], [sx * a + w, -0.004, z - w], [sx * a + w, -0.004, z + w], [sx * a - w, -0.004, z + w]], [[sx * a - 0.002, -0.045, z - 0.002], [sx * a + 0.002, -0.045, z - 0.002], [sx * a + 0.002, -0.045, z + 0.002], [sx * a - 0.002, -0.045, z + 0.002]]], F); }
  // lower jaw, dropped open
  const jaw = new Mesh(), js = (z, a, t) => [[0.9 * a, 0, z], [a, -t * 0.5, z], [0.5 * a, -t, z], [-0.5 * a, -t, z], [-a, -t * 0.5, z], [-0.9 * a, 0, z]];
  jaw.loft(mat, [js(-0.04, 0.125, 0.07), js(0.12, 0.105, 0.06), js(0.27, 0.07, 0.04), js(0.37, 0.04, 0.022)], F);
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const z = 0.14 + i * 0.055, a = mix(0.1, 0.045, (z - 0.12) / 0.25) * 0.84, w = 0.012; jaw.loft(mat, [[[sx * a - w, 0.002, z - w], [sx * a + w, 0.002, z - w], [sx * a + w, 0.002, z + w], [sx * a - w, 0.002, z + w]], [[sx * a - 0.002, 0.04, z - 0.002], [sx * a + 0.002, 0.04, z - 0.002], [sx * a + 0.002, 0.04, z + 0.002], [sx * a - 0.002, 0.04, z + 0.002]]], F); }
  head.add(jaw, X(T(0, -0.035, 0.05), RX(24 * D)));
  // the spout itself
  const sp = new Mesh().lathe(lead, [[0, 0], [0.026, 0], [0.026, 0.3], [0.032, 0.3], [0.032, 0.322], [0.02, 0.322], [0.02, 0.3], [0, 0.3]], { seg: 10, uv: BOX, crease: 30 });
  head.add(sp, X(T(0, -0.036, 0.03), RX(100 * D)));
  m.add(head, X(T(0, spineY(1.16) + 0.0, 1.16), RX(14 * D)));
  // forelegs folded, claws over the edge of the corbel
  for (const sx of [-1, 1]) {
    const Sh = [sx * 0.17, spineY(0.52) + 0.02, 0.52], El = [sx * 0.3, -0.13, 0.26], Pw = [sx * 0.2, -0.13, 0.5];
    limbTube(m, mat, 5, Sh, El, [sx, 0.2, 0], [[-0.15, 0.075, 0.085, 2], [1.05, 0.055, 0.06, 2]], { crease: 14 });
    limbTube(m, mat, 5, El, Pw, [0, 1, 0], [[-0.12, 0.055, 0.058, 2], [1, 0.045, 0.04, 2]], { crease: 14 });
    m.box(mat, [Pw[0] - 0.06, -0.166, Pw[2] - 0.03], [Pw[0] + 0.06, -0.1, Pw[2] + 0.07], { ch: 0.012 });
    for (const k of [-1, 0, 1]) { const x = Pw[0] + k * 0.038; m.loft(mat, [[[x - 0.014, -0.11, 0.55], [x + 0.014, -0.11, 0.55], [x + 0.014, -0.16, 0.55], [x - 0.014, -0.16, 0.55]], [[x - 0.01, -0.135, 0.6], [x + 0.01, -0.135, 0.6], [x + 0.01, -0.175, 0.595], [x - 0.01, -0.175, 0.595]], [[x - 0.003, -0.225, 0.602], [x + 0.003, -0.225, 0.602], [x + 0.003, -0.225, 0.59], [x - 0.003, -0.225, 0.59]]], F); }
    // folded wing: a ridged slab laid back along the flank
    const wing = new Mesh(), wo = [[0, 0], [0.18, 0.09], [0.46, 0.24], [0.52, 0.15], [0.41, 0.03], [0.48, -0.08], [0.35, -0.13], [0.4, -0.25], [0.22, -0.22], [0.06, -0.12]];
    wing.extrude(mat, wo, [], -0.016, 0.016, { crease: 14 });
    for (const [tx, ty] of [[0.46, 0.24], [0.48, -0.08], [0.4, -0.25]]) { const pts = [], nn = []; for (let i = 0; i <= 4; i++) { pts.push([0.02 + (tx - 0.04) * i / 4, 0.0 + (ty * 0.97) * i / 4, 0.016]); nn.push([0, 0, 1]); } bead(wing, mat, pts, nn, 0.014, { seg: 4 }); }
    const ax = norm([0.36, 0.02, -0.93]), az = norm(cross(ax, [0.25, 1, 0])), ay = cross(az, ax), og = [0.165, spineY(0.6) + 0.1, 0.66];
    const Mw = new Float64Array([ax[0], ax[1], ax[2], 0, ay[0], ay[1], ay[2], 0, az[0], az[1], az[2], 0, og[0], og[1], og[2], 1]);
    m.add(wing, sx > 0 ? Mw : X(S(-1, 1, 1), Mw));
  }
  const s0 = (o.len ?? 1.6) / 1.62;
  return new Mesh().add(m, S(s0));
}

const wrap = (fn) => (...a) => { const m = new Mesh(); fn(m, ...a); return m; };
export const _parts = { greatHelm, bascinet, sword: (...a) => sword(...a).mesh, gauntletHand, leg, pauldron,
  cuirass: wrap(cuirass), fauld: wrap(fauld), tassets: wrap(tassets), skirt: wrap(skirt), aventail: wrap(aventail), cloak: wrap(cloak), arm: wrap(arm),
  crownOn, handMatrix, torsoPt, hipPt, greatHelmSurf, TORSO, HIP };   // (also used by gen/actors: the rigid parts of living harnesses)
