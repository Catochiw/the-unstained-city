// Cut-out foliage atlases: oak leaf clusters, ivy clusters, grass clumps.
// Leaves are drawn as real shapes (lobed outlines, midrib, lateral veins, petioles) at 3–8× supersampling,
// composited back-to-front with contact shadows, then the colour is dilated under the transparent area so
// mip-mapping never pulls in a dark fringe.
//
//   node gen/tex/flora-tex.js [leaf] [ivy] [grass] [hedge] [--ss=4]
//
// Atlas layout (all three): 2×2 cells. Cell index c = col + 2·row, row 0 is the TOP of the image.
// With three.js' default flipY the UV rectangle of cell (col,row) is  u ∈ [col/2,(col+1)/2],  v ∈ [1−(row+1)/2, 1−row/2].
// Inside a cell the sprig is drawn "growing up": its stem enters at the bottom centre (cell-local 0.5, 0.0).
import { writePNG } from '../lib/png.js';
import { RNG, smooth, DEG } from '../lib/math.js';
import { fbm2 } from '../lib/noise.js';
import { fileURLToPath } from 'node:url';

const TEX = fileURLToPath(new URL('../../public/assets/tex/', import.meta.url));
const OUT = fileURLToPath(new URL('../../out/flora/', import.meta.url));
const PI = Math.PI, TAU = PI * 2;
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toS = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const L3 = (r, g, b) => [lin(r), lin(g), lin(b)];           // colours are authored in sRGB, kept linear
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

// ───────────────────────────── supersampled cell ─────────────────────────────
function newCell(S) { const n = new Float32Array(S * S * 3); for (let i = 2; i < n.length; i += 3) n[i] = 1; return { S, rgb: new Float32Array(S * S * 3), a: new Uint8Array(S * S), n }; }
const o6 = new Float64Array(6);
/** shade(u, v, out) → true when covered; out = [r,g,b (linear), nx,ny,nz (tangent space, +y = image up)]. v runs UP. */
function paint(cell, box, shade) {
  const S = cell.S, i0 = Math.max(0, Math.floor(box[0] * S)), i1 = Math.min(S - 1, Math.ceil(box[2] * S));
  const j0 = Math.max(0, Math.floor((1 - box[3]) * S)), j1 = Math.min(S - 1, Math.ceil((1 - box[1]) * S));
  for (let j = j0; j <= j1; j++) {
    const v = 1 - (j + 0.5) / S;
    for (let i = i0; i <= i1; i++) {
      if (!shade((i + 0.5) / S, v, o6)) continue;
      const q = j * S + i, q3 = q * 3; cell.a[q] = 1;
      cell.rgb[q3] = o6[0]; cell.rgb[q3 + 1] = o6[1]; cell.rgb[q3 + 2] = o6[2];
      const l = Math.hypot(o6[3], o6[4], o6[5]) || 1; cell.n[q3] = o6[3] / l; cell.n[q3 + 1] = o6[4] / l; cell.n[q3 + 2] = o6[5] / l;
    }
  }
}
/** Darken what is already painted where the (offset) shape will sit: a cheap contact shadow between overlapping leaves. */
function shadowUnder(cell, box, shade, du, dv, k) {
  const S = cell.S, i0 = Math.max(0, Math.floor((box[0] + Math.min(0, du)) * S)), i1 = Math.min(S - 1, Math.ceil((box[2] + Math.max(0, du)) * S));
  const j0 = Math.max(0, Math.floor((1 - box[3] - Math.max(0, dv)) * S)), j1 = Math.min(S - 1, Math.ceil((1 - box[1] - Math.min(0, dv)) * S));
  for (let j = j0; j <= j1; j++) {
    const v = 1 - (j + 0.5) / S;
    for (let i = i0; i <= i1; i++) {
      const q = j * S + i; if (!cell.a[q]) continue;
      if (!shade((i + 0.5) / S - du, v - dv, o6)) continue;
      cell.rgb[q * 3] *= k; cell.rgb[q * 3 + 1] *= k; cell.rgb[q * 3 + 2] *= k;
    }
  }
}
/** A tapered round stroke through pts = [[u, v, radius], …]. colFn(t, across) → linear rgb; t = 0..1 along, across = −1..1. */
function stroke(cell, pts, colFn) {
  const n = pts.length - 1;
  for (let s = 0; s < n; s++) {
    const a = pts[s], b = pts[s + 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-12, rm = Math.max(a[2], b[2]);
    const il = 1 / Math.sqrt(l2), px = -dy * il, py = dx * il;
    paint(cell, [Math.min(a[0], b[0]) - rm, Math.min(a[1], b[1]) - rm, Math.max(a[0], b[0]) + rm, Math.max(a[1], b[1]) + rm], (u, v, o) => {
      let t = ((u - a[0]) * dx + (v - a[1]) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = a[0] + dx * t, cy = a[1] + dy * t, r = a[2] + (b[2] - a[2]) * t, d = Math.hypot(u - cx, v - cy);
      if (d >= r) return false;
      const ac = ((u - cx) * px + (v - cy) * py) / r, c = colFn((s + t) / n, ac);
      o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = px * ac * 0.9; o[4] = py * ac * 0.9; o[5] = Math.sqrt(Math.max(0.05, 1 - ac * ac * 0.81));
      return true;
    });
  }
}
const bez = (p0, p1, p2, t) => [(1 - t) * (1 - t) * p0[0] + 2 * t * (1 - t) * p1[0] + t * t * p2[0], (1 - t) * (1 - t) * p0[1] + 2 * t * (1 - t) * p1[1] + t * t * p2[1]];

// ───────────────────────────── oak leaf ─────────────────────────────
const OAK_BASE = L3(0.60, 0.63, 0.27), OAK_VEIN = L3(0.82, 0.80, 0.54), OAK_BROWN = L3(0.40, 0.31, 0.16), TWIG = L3(0.29, 0.24, 0.185);
/**
 * One pedunculate-oak leaf. B = base point (cell coords), ang = direction of the midrib, L = length (cell units).
 * Returns {box, shade}. Outline: obovate envelope, 4–6 rounded lobes per side that sweep forward, wedge base, short stalk.
 */
function oakLeaf(rnd, { B, ang, L, val = 1, mir = 1 }) {
  const ex = Math.cos(ang), ey = Math.sin(ang);
  const n = rnd.range(4.3, 5.5), D = rnd.range(0.44, 0.62), k = rnd.range(0.3, 0.48), W = rnd.range(0.235, 0.29), p = rnd.range(1.3, 2.1);
  const ph0 = 0.5 - 0.955 * n, phL = ph0 + rnd.range(0.04, 0.2), phR = ph0 - rnd.range(0.04, 0.2);
  const bend = rnd.range(-0.075, 0.075), tu = rnd.range(-0.32, 0.32), tv = rnd.range(-0.32, 0.32), ns = rnd() * 97;
  const brown = rnd() < 0.3 ? rnd.range(0.2, 0.5) : rnd.range(0, 0.14);
  const base = mul3([OAK_BASE[0] * (1 + rnd.range(-0.08, 0.1)), OAK_BASE[1] * (1 + rnd.range(-0.07, 0.05)), OAK_BASE[2] * (1 + rnd.range(-0.15, 0.15))], val);
  let xs = 0, hw = 0, cosv = 0;
  const margin = (x, y) => {
    const ay = Math.abs(y);
    if (x < 0.035) return x > -0.075 && ay < 0.0105 ? 2 : 0;                 // stalk
    xs = x - k * ay; if (xs <= 0 || xs >= 1) return 0;
    const E = W * Math.pow(Math.sin(PI * Math.pow(xs, 1.45)), 0.8);
    cosv = Math.cos(TAU * (n * xs + (y >= 0 ? phL : phR)));
    hw = E * (1 - D * Math.pow(0.5 + 0.5 * cosv, p) * smooth(0.08, 0.26, xs));
    return ay < hw ? 1 - ay / hw : 0;
  };
  const hgt = (x, y) => {
    const ay = Math.abs(y); margin(x, y);
    const mid = Math.exp(-((ay / (0.012 * (1.25 - x))) ** 2)), lat = xs > 0.1 ? Math.pow(0.5 - 0.5 * cosv, 50) : 0;
    return 0.11 * ay - 0.12 * (x - 0.45) ** 2 + 0.013 * cosv * (ay / W) - 0.007 * mid - 0.0035 * lat;
  };
  const shade = (u, v, o) => {
    const dx = u - B[0], dy = v - B[1], x = (dx * ex + dy * ey) / L;
    if (x < -0.08 || x > 1.01) return false;
    let y = ((-dx * ey + dy * ex) / L) * mir; y -= bend * 4 * x * (1 - x);
    const m = margin(x, y); if (!m) return false;
    if (m === 2) { o[0] = TWIG[0] * 1.5; o[1] = TWIG[1] * 1.7; o[2] = TWIG[2] * 1.2; o[3] = 0; o[4] = 0; o[5] = 1; return true; }
    const ay = Math.abs(y), sxs = xs, scos = cosv, shw = hw;
    const mid = 1 - smooth(0.45, 1, ay / (0.017 * (1.15 - x)));
    const lat = Math.pow(0.5 - 0.5 * scos, 50) * smooth(0.1, 0.2, sxs) * (1 - smooth(0.7, 0.96, ay / shw));
    const mott = fbm2(x * 7 + ns, y * 7 + ns * 0.7, { oct: 3 });
    const spot = smooth(0.2, 0.55, fbm2(x * 12 + ns * 1.3, y * 12 - ns, { oct: 2 }) + (1 - m) * 0.55 - 0.3);
    let c = mul3(base, (0.84 + 0.16 * smooth(0, 0.3, m)) * (1 + 0.11 * mott) * (0.93 + 0.14 * x));
    c = mix3(c, mul3(OAK_BROWN, val), spot * brown);
    c = mix3(c, mul3(OAK_VEIN, Math.min(1.05, val)), 0.55 * mid + 0.3 * lat);
    const e = 0.004, h0 = hgt(x, y), hx = (hgt(x + e, y) - h0) / e, hy = (hgt(x, y + e) - h0) / e;
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
    o[3] = -(hx * ex - hy * ey * mir) - tu; o[4] = -(hx * ey + hy * ex * mir) - tv; o[5] = 1;
    return true;
  };
  const cx = B[0] + ex * L * 0.5, cy = B[1] + ey * L * 0.5, r = L * 0.66;
  return { box: [cx - r, cy - r, cx + r, cy + r], shade };
}

/** Lay leaves along a twig polyline and return draw items. tw = [[u,v],…] from base to tip. */
function oakSprig(rnd, tw, o) {
  const items = [], segL = [], n = tw.length - 1; let tot = 0;
  for (let i = 0; i < n; i++) { const l = Math.hypot(tw[i + 1][0] - tw[i][0], tw[i + 1][1] - tw[i][1]); segL.push(l); tot += l; }
  const at = (t) => { let d = t * tot; for (let i = 0; i < n; i++) { if (d <= segL[i] || i === n - 1) { const f = Math.min(1, d / segL[i]); return { p: [tw[i][0] + (tw[i + 1][0] - tw[i][0]) * f, tw[i][1] + (tw[i + 1][1] - tw[i][1]) * f], a: Math.atan2(tw[i + 1][1] - tw[i][1], tw[i + 1][0] - tw[i][0]) }; } d -= segL[i]; } };
  const tip = at(1);
  let sideSign = rnd.sign();
  for (let i = 0; i < o.side; i++) {                                        // alternate leaves along the shoot
    const t = o.from + (0.93 - o.from) * (i + rnd.range(0.2, 0.8)) / o.side, q = at(t);
    const dev = rnd.range(o.dev[0], o.dev[1]) * DEG * sideSign; sideSign = -sideSign;
    items.push({ z: t * 0.6 + rnd() * 0.15, B: q.p, ang: q.a + dev, L: rnd.range(o.len[0], o.len[1]) * (0.82 + 0.18 * t) });
  }
  for (let i = 0; i < o.fan; i++) {                                         // terminal whorl: bases stagger down the last stretch of the shoot
    const f = o.fan > 1 ? i / (o.fan - 1) : 0.5, q = at(1 - rnd() * rnd() * 0.16), dev = (f - 0.5) * 2 * o.spread * DEG + rnd.range(-11, 11) * DEG;
    const young = rnd() < 0.2 ? rnd.range(0.62, 0.8) : 1;
    items.push({ z: 0.7 + 0.3 * (1 - Math.abs(f - 0.5) * 1.4) + rnd() * 0.14, B: [q.p[0] + rnd.range(-0.008, 0.008), q.p[1] + rnd.range(-0.008, 0.008)], ang: tip.a + dev, L: rnd.range(o.len[0], o.len[1]) * (1.08 - 0.22 * Math.abs(f - 0.5)) * young });
  }
  return { tw, r0: o.r0 ?? 0.013, r1: o.r1 ?? 0.006, items };
}

/** Scale a set of sprigs about the stem foot (0.5, 0) so the leaves fill the cell without touching its sides or top. */
function fitSprigs(sprigs) {
  let hx = 0.01, hy = 0.01;
  for (const s of sprigs) for (const it of s.items) {
    const c = Math.cos(it.ang), sn = Math.sin(it.ang);
    for (const [a, b] of [[1.0, 0], [0.62, 0.3], [0.62, -0.3], [0.3, 0.2], [0.3, -0.2]]) { const u = it.B[0] + (c * a - sn * b) * it.L, v = it.B[1] + (sn * a + c * b) * it.L; hx = Math.max(hx, Math.abs(u - 0.5)); hy = Math.max(hy, v); }
  }
  const k = Math.min(0.465 / hx, 0.955 / hy); fitSprigs.last = k;
  for (const s of sprigs) { s.tw = s.tw.map((p) => [0.5 + (p[0] - 0.5) * k, p[1] * k]); s.r0 *= k; s.r1 *= k; for (const it of s.items) { it.B = [0.5 + (it.B[0] - 0.5) * k, it.B[1] * k]; it.L *= k; } }
  return sprigs;
}
function drawOakCell(cell, rnd, sprigs) {
  fitSprigs(sprigs); console.log('  oak cell fit ×' + fitSprigs.last.toFixed(2), 'leaves', sprigs.reduce((a, s) => a + s.items.length, 0));
  for (const s of sprigs) {
    const pts = s.tw.map((p, i) => [p[0], p[1], s.r0 + (s.r1 - s.r0) * i / (s.tw.length - 1)]);
    stroke(cell, pts, (t, ac) => mul3(TWIG, (0.75 + 0.45 * Math.sqrt(Math.max(0, 1 - ac * ac))) * (0.9 + 0.2 * t)));
  }
  const all = sprigs.flatMap((s) => s.items).sort((a, b) => a.z - b.z);
  all.forEach((it, i) => {
    const leaf = oakLeaf(rnd, { B: it.B, ang: it.ang, L: it.L, val: 0.72 + 0.36 * (i / Math.max(1, all.length - 1)) + rnd.range(-0.05, 0.05), mir: rnd.sign() });
    shadowUnder(cell, leaf.box, leaf.shade, 0.012, -0.016, 0.74);
    paint(cell, leaf.box, leaf.shade);
  });
}

function oakCells(S, seed = 11) {
  const cells = [];
  const LEN = [0.235, 0.3];                                                 // the same leaf scale in every cluster cell
  { // A — an upright shoot: terminal whorl plus two short side shoots
    const rnd = RNG(seed + 1), c = newCell(S);
    drawOakCell(c, rnd, [
      oakSprig(rnd, [[0.5, -0.02], [0.495, 0.1], [0.47, 0.2], [0.36, 0.32], [0.27, 0.38]], { side: 2, from: 0.55, dev: [45, 80], len: LEN, fan: 5, spread: 86, r0: 0.011, r1: 0.005 }),
      oakSprig(rnd, [[0.5, -0.02], [0.5, 0.14], [0.53, 0.27], [0.65, 0.4], [0.74, 0.46]], { side: 2, from: 0.6, dev: [45, 80], len: LEN, fan: 5, spread: 86, r0: 0.011, r1: 0.005 }),
      oakSprig(rnd, [[0.5, -0.02], [0.492, 0.16], [0.512, 0.36], [0.5, 0.52], [0.492, 0.63]], { side: 5, from: 0.42, dev: [50, 86], len: LEN, fan: 8, spread: 102 }),
    ]);
    cells.push(c);
  }
  { // B — a spray: two shoots of unequal length leaning apart
    const rnd = RNG(seed + 2), c = newCell(S);
    drawOakCell(c, rnd, [
      oakSprig(rnd, [[0.5, -0.02], [0.505, 0.13], [0.46, 0.27], [0.36, 0.44], [0.27, 0.6]], { side: 5, from: 0.4, dev: [45, 78], len: LEN, fan: 7, spread: 96, r0: 0.012, r1: 0.005 }),
      oakSprig(rnd, [[0.5, -0.02], [0.515, 0.14], [0.56, 0.3], [0.66, 0.5], [0.71, 0.7]], { side: 6, from: 0.28, dev: [46, 80], len: LEN, fan: 7, spread: 98 }),
    ]);
    cells.push(c);
  }
  { // C — a forked twig, three loose bunches
    const rnd = RNG(seed + 3), c = newCell(S);
    drawOakCell(c, rnd, [
      oakSprig(rnd, [[0.5, -0.02], [0.49, 0.12], [0.43, 0.26], [0.33, 0.42], [0.25, 0.52]], { side: 4, from: 0.38, dev: [44, 78], len: LEN, fan: 6, spread: 100, r0: 0.012, r1: 0.005 }),
      oakSprig(rnd, [[0.5, -0.02], [0.5, 0.12], [0.56, 0.27], [0.67, 0.44], [0.74, 0.58]], { side: 4, from: 0.38, dev: [44, 78], len: LEN, fan: 6, spread: 98, r0: 0.012, r1: 0.005 }),
      oakSprig(rnd, [[0.5, -0.02], [0.495, 0.22], [0.505, 0.44], [0.5, 0.62]], { side: 2, from: 0.6, dev: [44, 74], len: LEN, fan: 6, spread: 84, r0: 0.01, r1: 0.005 }),
    ]);
    cells.push(c);
  }
  { // D — a single leaf, base at the bottom centre
    const rnd = RNG(seed + 4), c = newCell(S);
    const leaf = oakLeaf(rnd, { B: [0.5, 0.085], ang: 91.5 * DEG, L: 0.885, val: 1 });
    paint(c, leaf.box, leaf.shade);
    cells.push(c);
  }
  return cells;
}

// ───────────────────────────── ivy leaf ─────────────────────────────
const IVY_VEIN = L3(0.63, 0.71, 0.46), IVY_STEM = L3(0.27, 0.215, 0.16), IVY_PET = L3(0.38, 0.39, 0.2);
/** One ivy leaf. J = where the petiole meets the blade, ang = direction of the main lobe, R = J→main tip. */
function ivyLeaf(rnd, { J, ang, R, val = 1, mir = 1, juv = 0 }) {
  const ex = Math.cos(ang), ey = Math.sin(ang), j = () => rnd.range(-1, 1);
  const wide = juv * 6;                                                    // juvenile leaves are rounder, lobes less cut
  const sA = 56 + j() * 6, bA = 118 + j() * 7, sR = 0.72 + j() * 0.06 - juv * 0.05, bR = 0.44 + j() * 0.06;
  const lobes = [
    { th: j() * 0.05, R: 1, be: (27 + wide + j() * 4) * DEG, ext: 72 * DEG },
    { th: sA * DEG, R: sR, be: (30 + wide + j() * 4) * DEG, ext: 62 * DEG }, { th: -(sA + j() * 5) * DEG, R: sR + j() * 0.05, be: (30 + wide + j() * 4) * DEG, ext: 62 * DEG },
    { th: bA * DEG, R: bR, be: (40 + wide * 0.5 + j() * 5) * DEG, ext: 52 * DEG }, { th: -(bA + j() * 6) * DEG, R: bR + j() * 0.05, be: (40 + wide * 0.5 + j() * 5) * DEG, ext: 52 * DEG },
  ];
  const outline = (th) => {
    let s = 0;
    for (const l of lobes) { let d = Math.abs(th - l.th); if (d > PI) d = TAU - d; if (d >= l.ext) continue; const r = (l.R * Math.sin(l.be)) / Math.sin(l.be + d) * (1 - smooth(l.ext - 0.24, l.ext, d)); s += r ** 9; }
    return s ** (1 / 9);
  };
  // secondary veins: short side branches off each main vein
  const sec = [];
  lobes.forEach((l, li) => { const cnt = li === 0 ? 3 : li < 3 ? 2 : 1; for (let q = 0; q < cnt; q++) for (const sg of [-1, 1]) { const a = (0.26 + 0.2 * q + j() * 0.03) * l.R, ax = Math.cos(l.th) * a, ay = Math.sin(l.th) * a, d = l.th + sg * (0.74 + j() * 0.08), len = 0.3 * l.R * (1 - a / l.R * 0.6); sec.push([ax, ay, ax + Math.cos(d) * len, ay + Math.sin(d) * len]); } });
  const tu = rnd.range(-0.3, 0.3), tv = rnd.range(-0.3, 0.3), ns = rnd() * 91;
  const tone = rnd(), yellow = rnd() < 0.022 ? rnd.range(0.35, 0.6) : 0;
  const base = mul3(juv ? mix3(L3(0.3, 0.43, 0.17), L3(0.39, 0.5, 0.21), tone) : mix3(L3(0.2, 0.31, 0.145), L3(0.155, 0.26, 0.165), tone), val);
  let vm = 0, vs = 0;
  const veins = (X, Y, rho) => {
    vm = 0; vs = 0;
    for (const l of lobes) { const cx = Math.cos(l.th), cy = Math.sin(l.th), al = X * cx + Y * cy; if (al < 0 || al > l.R * 0.94) continue; const dp = Math.abs(-X * cy + Y * cx), w = 0.021 - 0.014 * (al / l.R); const m = 1 - smooth(0.4 * w, w, dp); if (m > vm) vm = m; }
    for (const s of sec) { const dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy; let t = ((X - s[0]) * dx + (Y - s[1]) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(X - s[0] - dx * t, Y - s[1] - dy * t), w = 0.009 * (1 - 0.6 * t); const m = 1 - smooth(0.3 * w, w, d); if (m > vs) vs = m; }
  };
  const hgt = (X, Y) => { const rho2 = X * X + Y * Y; veins(X, Y, Math.sqrt(rho2)); return -0.11 * rho2 + 0.05 * Math.abs(Y) + 0.011 * vm + 0.004 * vs; };
  const shade = (u, v, o) => {
    const dx = u - J[0], dy = v - J[1], X = (dx * ex + dy * ey) / R, Y = ((-dx * ey + dy * ex) / R) * mir, rho = Math.hypot(X, Y);
    if (rho > 1.05) return false;
    const r = outline(Math.atan2(Y, X)); if (rho >= r) return false;
    const m = 1 - rho / r; veins(X, Y, rho);
    const mott = fbm2(X * 5 + ns, Y * 5 - ns, { oct: 3 });
    let c = mul3(base, (0.8 + 0.2 * smooth(0, 0.28, m)) * (1 + 0.09 * mott) * (1 + 0.1 * (1 - vm) * smooth(0.0, 0.5, rho)));
    if (yellow) c = mix3(c, mul3(L3(0.6, 0.56, 0.22), val), yellow * smooth(0.15, 0.75, (1 - m) + 0.25 * mott) * (1 - 0.8 * vm));
    c = mix3(c, mul3(IVY_VEIN, Math.min(1, val * (juv ? 1.1 : 1))), 0.8 * vm + 0.33 * vs * (1 - vm));
    const e = 0.006, h0 = hgt(X, Y), hx = (hgt(X + e, Y) - h0) / e, hy = (hgt(X, Y + e) - h0) / e;
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
    o[3] = -(hx * ex - hy * ey * mir) - tu; o[4] = -(hx * ey + hy * ex * mir) - tv; o[5] = 1;
    return true;
  };
  const r = R * 1.08;
  return { box: [J[0] - r, J[1] - r, J[0] + r, J[1] + r], shade };
}

/** leaves = [{J, ang (deg), R, juv?, from?: [u,v] point on the vine the petiole comes from}], vines = [[ [u,v,r], … ], …] */
function smoothVine(v, seg = 6) {
  const n = v.length, out = [], g = (i) => v[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) { const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2); for (let j = 0; j < seg; j++) { const t = j / seg, t2 = t * t, t3 = t2 * t; out.push(p1.map((_, k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3))); } }
  out.push(v[n - 1]); return out;
}
/** Nudge a leaf so all five lobe tips stay inside the cell (only stems may cross the cell edge). */
function keepInside(l) {
  const a = l.ang * DEG; let u0 = 1, u1 = 0, v0 = 1, v1 = 0;
  for (const [r, th] of [[1.0, 0], [0.78, 0.98], [0.78, -0.98], [0.5, 2.06], [0.5, -2.06]]) { const u = l.J[0] + Math.cos(a + th) * r * l.R, v = l.J[1] + Math.sin(a + th) * r * l.R; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const m = 0.028; l.J = [l.J[0] + Math.max(0, m - u0) - Math.max(0, u1 - (1 - m)), l.J[1] + Math.max(0, m - v0) - Math.max(0, v1 - (1 - m))];
  return l;
}
function drawIvyCell(cell, rnd, vines, leaves) {
  leaves.forEach(keepInside);
  for (const v of vines) stroke(cell, smoothVine(v), (t, ac) => mul3(IVY_STEM, 0.7 + 0.5 * Math.sqrt(Math.max(0, 1 - ac * ac))));
  for (const l of leaves) if (l.from) {
    const mid = [(l.from[0] + l.J[0]) / 2 + rnd.range(-0.012, 0.012), (l.from[1] + l.J[1]) / 2 + 0.012], pts = [];
    for (let i = 0; i <= 6; i++) { const p = bez(l.from, mid, l.J, i / 6); pts.push([p[0], p[1], 0.0052 - 0.0012 * i / 6]); }
    stroke(cell, pts, (t, ac) => mul3(IVY_PET, 0.75 + 0.4 * Math.sqrt(Math.max(0, 1 - ac * ac))));
  }
  leaves.forEach((l, i) => {
    const leaf = ivyLeaf(rnd, { J: l.J, ang: l.ang * DEG, R: l.R, juv: l.juv || 0, mir: rnd.sign(), val: (l.juv ? 0.95 : 0.74 + 0.36 * (i / Math.max(1, leaves.length - 1))) + rnd.range(-0.06, 0.06) });
    shadowUnder(cell, leaf.box, leaf.shade, 0.011, -0.016, 0.66);
    paint(cell, leaf.box, leaf.shade);
  });
}

function ivyCells(S, seed = 23) {
  const cells = [];
  { // 0 — dense shingled mass: staggered rows, tips down
    const rnd = RNG(seed + 1), c = newCell(S), leaves = [];
    const rows = [[0.86, [0.19, 0.5, 0.81]], [0.71, [0.35, 0.66]], [0.565, [0.17, 0.5, 0.83]], [0.42, [0.33, 0.68]], [0.275, [0.18, 0.5, 0.82]], [0.2, [0.35, 0.65]]];   // drawn bottom rows first so upper rows overlap them
    for (const [v, us] of rows.slice().reverse()) for (const u of us) leaves.push({ J: [u + rnd.range(-0.035, 0.035), v + rnd.range(-0.03, 0.03)], ang: -90 + rnd.range(-28, 28), R: rnd.range(0.185, 0.225) });
    const vine = [[0.5, -0.02, 0.011], [0.46, 0.2, 0.01], [0.55, 0.42, 0.009], [0.47, 0.64, 0.008], [0.52, 0.86, 0.007]];
    drawIvyCell(c, rnd, [vine], leaves); cells.push(c);
  }
  { // 1 — medium: leaves on an S-curved runner
    const rnd = RNG(seed + 2), c = newCell(S), leaves = [], vp = [[0.5, -0.02], [0.44, 0.16], [0.56, 0.34], [0.42, 0.54], [0.55, 0.72], [0.49, 0.9]];
    const vine = vp.map((p, i) => [p[0], p[1], 0.0105 - 0.0008 * i]);
    for (let i = 0; i < 10; i++) { const t = 0.08 + 0.9 * i / 9, k = Math.min(vp.length - 2, Math.floor(t * (vp.length - 1))), f = t * (vp.length - 1) - k, from = [vp[k][0] + (vp[k + 1][0] - vp[k][0]) * f, vp[k][1] + (vp[k + 1][1] - vp[k][1]) * f], sd = i % 2 ? 1 : -1; leaves.push({ from, J: [from[0] + sd * rnd.range(0.1, 0.19), from[1] + rnd.range(0.0, 0.06)], ang: -90 + sd * rnd.range(8, 48), R: rnd.range(0.155, 0.2) }); }
    leaves.sort((a, b) => a.J[1] - b.J[1]);
    drawIvyCell(c, rnd, [vine], leaves); cells.push(c);
  }
  { // 2 — hanging strand: runs TOP → bottom, leaves shrink and pale toward the growing tip (bottom)
    const rnd = RNG(seed + 3), c = newCell(S), leaves = [], vp = [[0.5, 1.02], [0.53, 0.84], [0.47, 0.66], [0.52, 0.48], [0.48, 0.3], [0.51, 0.14], [0.5, 0.05]];
    const vine = vp.map((p, i) => [p[0], p[1], 0.0095 - 0.001 * i]);
    for (let i = 0; i < 9; i++) { const t = 0.05 + 0.88 * i / 8, k = Math.min(vp.length - 2, Math.floor(t * (vp.length - 1))), f = t * (vp.length - 1) - k, from = [vp[k][0] + (vp[k + 1][0] - vp[k][0]) * f, vp[k][1] + (vp[k + 1][1] - vp[k][1]) * f], sd = i % 2 ? 1 : -1; leaves.push({ from, J: [from[0] + sd * rnd.range(0.07, 0.15) * (1 - 0.3 * t), from[1] - rnd.range(0.0, 0.04)], ang: -90 + sd * rnd.range(10, 42), R: rnd.range(0.15, 0.185) * (1 - 0.42 * t), juv: t > 0.72 ? 1 : 0 }); }
    leaves.sort((a, b) => a.J[1] - b.J[1]);
    drawIvyCell(c, rnd, [vine], leaves); cells.push(c);
  }
  { // 3 — sparse juvenile sprig for the growing frontier
    const rnd = RNG(seed + 4), c = newCell(S), leaves = [], vp = [[0.5, -0.02], [0.47, 0.2], [0.55, 0.4], [0.5, 0.6], [0.58, 0.78], [0.56, 0.9]];
    const vine = vp.map((p, i) => [p[0], p[1], 0.0075 - 0.0008 * i]);
    for (let i = 0; i < 7; i++) { const t = 0.12 + 0.86 * i / 6, k = Math.min(vp.length - 2, Math.floor(t * (vp.length - 1))), f = t * (vp.length - 1) - k, from = [vp[k][0] + (vp[k + 1][0] - vp[k][0]) * f, vp[k][1] + (vp[k + 1][1] - vp[k][1]) * f], sd = i % 2 ? 1 : -1; leaves.push({ from, J: [from[0] + sd * rnd.range(0.09, 0.17), from[1] + rnd.range(-0.01, 0.05)], ang: (t > 0.9 ? 90 : -90 + sd * rnd.range(20, 70)), R: rnd.range(0.115, 0.16) * (1 - 0.25 * t), juv: i > 3 ? 1 : 0 }); }
    drawIvyCell(c, rnd, [vine], leaves); cells.push(c);
  }
  return cells;
}

// ───────────────────────────── grass ─────────────────────────────
function blade(cell, rnd, { bu, h, lean, w, c0, c1, droop = 0 }) {
  const p0 = [bu, -0.02], p2 = [bu + lean, h - droop * h], p1 = [bu + lean * 0.25, h * (0.62 + droop * 0.5)], pts = [];
  for (let i = 0; i <= 18; i++) { const t = i / 18, p = bez(p0, p1, p2, t); pts.push([p[0], p[1], Math.max(0.0012, w * 0.5 * Math.pow(1 - t, 0.75) * (0.75 + 0.5 * Math.sin(Math.min(1, t * 5) * PI * 0.5)))]); }
  stroke(cell, pts, (t, ac) => mul3(mix3(c0, c1, t), 0.86 + 0.2 * (1 - Math.abs(ac))));
  return p2;
}
function seedHead(cell, rnd, { bu, h, lean, kind = 0 }) {
  const stem = L3(0.58, 0.55, 0.33), ear = kind ? L3(0.34, 0.27, 0.17) : L3(0.72, 0.64, 0.4);
  const p0 = [bu, -0.02], p2 = [bu + lean, h], p1 = [bu + lean * 0.2, h * 0.6], pts = [];
  for (let i = 0; i <= 16; i++) { const p = bez(p0, p1, p2, i / 16); pts.push([p[0], p[1], 0.0034 - 0.0014 * i / 16]); }
  stroke(cell, pts, () => stem);
  if (kind) { // plantain: a tight dark oval spike
    const q = []; for (let i = 0; i <= 6; i++) { const p = bez(p0, p1, p2, 0.86 + 0.14 * i / 6); q.push([p[0], p[1], 0.011 * Math.sin((0.12 + 0.88 * i / 6) * PI) + 0.003]); }
    stroke(cell, q, (t, ac) => mul3(ear, 0.8 + 0.5 * (1 - Math.abs(ac))));
  } else { // rye-like ear: spikelets alternating up the top fifth of the stalk
    for (let i = 0; i < 11; i++) { const t = 0.76 + 0.24 * i / 10, p = bez(p0, p1, p2, t), sd = i % 2 ? 1 : -1, a = PI / 2 + sd * 0.55 + lean * 1.5, l = 0.03 * (1 - 0.4 * (i / 10)); stroke(cell, [[p[0], p[1], 0.0052], [p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l, 0.0014]], (tt) => mul3(ear, 0.85 + 0.3 * tt)); }
  }
}
function broadLeaf(cell, rnd, { B, ang, L }) {
  const ex = Math.cos(ang), ey = Math.sin(ang), W = rnd.range(0.085, 0.125), bend = -Math.sign(Math.cos(ang) || 1) * rnd.range(0.02, 0.2), val = rnd.range(0.8, 1.1), base = mul3(L3(0.3, 0.42, 0.17), val), rib = mul3(L3(0.55, 0.63, 0.36), val);
  paint(cell, [B[0] - L, B[1] - L * 0.2, B[0] + L, B[1] + L], (u, v, o) => {
    const dx = u - B[0], dy = v - B[1], x = (dx * ex + dy * ey) / L; if (x <= 0 || x >= 1) return false;
    const y = (-dx * ey + dy * ex) / L - bend * 4 * x * (1 - x), hw = W * Math.pow(Math.sin(PI * Math.pow(x, 0.85)), 1.15) + 0.006; if (Math.abs(y) >= hw) return false;
    const f = y / hw, ribs = Math.pow(Math.abs(Math.cos(f * PI * 2.5)), 14);              // parallel ribs of a plantain leaf
    const c = mix3(mul3(base, 0.82 + 0.25 * (1 - Math.abs(f)) + 0.1 * x), rib, 0.5 * ribs + 0.3 * Math.exp(-((f / 0.08) ** 2)));
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 0; o[5] = 1; return true;
  });
}
function grassCells(S, seed = 37) {
  const G = [L3(0.27, 0.38, 0.14), L3(0.33, 0.43, 0.16), L3(0.22, 0.33, 0.13), L3(0.38, 0.45, 0.2)], G1 = [L3(0.45, 0.54, 0.22), L3(0.52, 0.58, 0.26), L3(0.4, 0.5, 0.2)];
  const ST = [L3(0.66, 0.6, 0.38), L3(0.72, 0.65, 0.42), L3(0.58, 0.5, 0.3)], ST1 = [L3(0.8, 0.74, 0.5), L3(0.74, 0.68, 0.46)];
  const tuft = (cell, rnd, { n, hMin, hMax, dry, spread = 0.07, fan = 0.36, w = [0.012, 0.022] }) => {
    const bl = [];
    for (let i = 0; i < n; i++) { const f = rnd.range(-1, 1), isDry = rnd() < dry; bl.push({ bu: 0.5 + f * spread + rnd.range(-0.015, 0.015), h: rnd.range(hMin, hMax) * (1 - 0.3 * Math.abs(f) * rnd()), lean: f * fan * rnd.range(0.5, 1.15) + rnd.range(-0.05, 0.05), w: rnd.range(w[0], w[1]), c0: mul3(isDry ? rnd.pick(ST) : rnd.pick(G), rnd.range(0.62, 0.8)), c1: mul3(isDry ? rnd.pick(ST1) : rnd.pick(G1), rnd.range(0.9, 1.1)), droop: rnd() < 0.25 ? rnd.range(0.1, 0.3) : 0, k: rnd() }); }
    bl.sort((a, b) => a.k - b.k);                                                         // interleave so dry and green overlap
    for (const b of bl) blade(cell, rnd, b);
  };
  const cells = [];
  { const rnd = RNG(seed + 1), c = newCell(S); tuft(c, rnd, { n: 26, hMin: 0.45, hMax: 0.8, dry: 0.3 }); for (let i = 0; i < 4; i++) seedHead(c, rnd, { bu: 0.5 + rnd.range(-0.05, 0.05), h: rnd.range(0.8, 0.95), lean: rnd.range(-0.22, 0.22) }); tuft(c, rnd, { n: 14, hMin: 0.3, hMax: 0.6, dry: 0.2 }); cells.push(c); }     // tall, with ears
  { const rnd = RNG(seed + 2), c = newCell(S); tuft(c, rnd, { n: 44, hMin: 0.4, hMax: 0.86, dry: 0.12, spread: 0.1, fan: 0.34 }); cells.push(c); }                                                                                                                                              // dense green
  { const rnd = RNG(seed + 3), c = newCell(S); tuft(c, rnd, { n: 34, hMin: 0.4, hMax: 0.9, dry: 0.72, spread: 0.08, fan: 0.38, w: [0.01, 0.018] }); for (let i = 0; i < 2; i++) seedHead(c, rnd, { bu: 0.5 + rnd.range(-0.05, 0.05), h: rnd.range(0.82, 0.94), lean: rnd.range(-0.2, 0.2) }); cells.push(c); }   // dry straw
  { // low weed clump: plantain leaves and a few spikes
    const rnd = RNG(seed + 4), c = newCell(S);
    tuft(c, rnd, { n: 12, hMin: 0.25, hMax: 0.5, dry: 0.3, fan: 0.4 });
    const lv = []; for (let i = 0; i < 8; i++) { const f = -1 + 2 * (i + rnd.range(0.1, 0.9)) / 8; lv.push({ B: [0.5 + f * 0.05, -0.01], ang: (90 - f * rnd.range(48, 78)) * DEG, L: rnd.range(0.26, 0.5) * (1 - 0.2 * Math.abs(f)), k: Math.abs(f) + rnd() * 0.5 }); }
    lv.sort((a, b) => b.k - a.k); for (const l of lv) broadLeaf(c, rnd, l);
    for (let i = 0; i < 3; i++) seedHead(c, rnd, { bu: 0.5 + rnd.range(-0.03, 0.03), h: rnd.range(0.62, 0.9), lean: rnd.range(-0.2, 0.2), kind: 1 });
    cells.push(c);
  }
  return cells;
}

// ───────────────────────────── clipped-hedge surface (opaque, tiles) ─────────────────────────────
/** paint() with wrap-around so the texture tiles. */
function paintWrap(cell, box, shade) {
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    if (box[2] + ox <= 0 || box[0] + ox >= 1 || box[3] + oy <= 0 || box[1] + oy >= 1) continue;
    paint(cell, [box[0] + ox, box[1] + oy, box[2] + ox, box[3] + oy], ox || oy ? (u, v, o) => shade(u - ox, v - oy, o) : shade);
  }
}
/**
 * One square metre of a clipped small-leaved hedge seen face on: thousands of little box leaves in opposite pairs on
 * short shoots, painted from the shadowed interior outward. Returns {S, rgb, n, depth} at S×S.
 */
function hedgeSurface(S, seed = 51) {
  const rnd = RNG(seed), c = newCell(S), depth = new Float32Array(S * S);
  const deep = L3(0.035, 0.06, 0.035);
  for (let i = 0; i < S * S; i++) { c.rgb[i * 3] = deep[0]; c.rgb[i * 3 + 1] = deep[1]; c.rgb[i * 3 + 2] = deep[2]; c.a[i] = 1; }
  const D0 = L3(0.09, 0.16, 0.08), D1 = L3(0.2, 0.31, 0.125), TOP = L3(0.32, 0.42, 0.17), RIB = L3(0.42, 0.5, 0.26), TW = L3(0.2, 0.17, 0.1);
  const sprigs = []; for (let i = 0; i < 2300; i++) sprigs.push({ d: Math.pow(rnd(), 0.75), x: rnd(), y: rnd(), a: rnd() * TAU, L: rnd.range(0.05, 0.095) });
  sprigs.sort((p, q) => p.d - q.d);
  for (const sp of sprigs) {
    const ex = Math.cos(sp.a), ey = Math.sin(sp.a), lum = 0.3 + 0.8 * Math.pow(sp.d, 1.25);
    const leaf = (bx, by, ang, len) => {
      const lx = Math.cos(ang), ly = Math.sin(ang), W = rnd.range(0.24, 0.31), val = lum * rnd.range(0.8, 1.2), tu = rnd.range(-0.45, 0.45), tv = rnd.range(-0.45, 0.45), bend = rnd.range(-0.08, 0.08);
      const base = mul3(sp.d > 0.72 && rnd() < 0.5 ? mix3(D1, TOP, rnd()) : mix3(D0, D1, sp.d * rnd.range(0.7, 1.1)), val), gl = rnd.range(0.2, 0.7), dd = sp.d;
      paintWrap(c, [bx + lx * len / 2 - len * 0.6, by + ly * len / 2 - len * 0.6, bx + lx * len / 2 + len * 0.6, by + ly * len / 2 + len * 0.6], (u, v, o) => {
        const dx = u - bx, dy = v - by, x = (dx * lx + dy * ly) / len; if (x <= 0 || x >= 1) return false;
        const y = (-dx * ly + dy * lx) / len - bend * 4 * x * (1 - x), hw = W * Math.pow(Math.sin(PI * Math.pow(x, 0.8)), 0.9); if (Math.abs(y) >= hw) return false;
        const f = y / hw, rib = Math.exp(-((f / 0.13) ** 2)), gloss = Math.exp(-(((f - 0.45) / 0.22) ** 2)) * gl * (0.6 + 0.4 * Math.sin(x * PI));
        const col = mix3(mul3(base, 0.78 + 0.22 * (1 - f * f) + 0.5 * gloss), mul3(RIB, val), 0.35 * rib);
        o[0] = col[0]; o[1] = col[1]; o[2] = col[2];
        const gx = -0.5 * (x - 0.5), gy = -0.9 * f;                                // dome across the blade, slight arch along it
        o[3] = -(gx * lx - gy * ly) - tu; o[4] = -(gx * ly + gy * lx) - tv; o[5] = 1;
        return true;
      });
      // record how far out this leaf sits (for occlusion); cheap: stamp its footprint centre region
      const S0 = c.S, i0 = Math.floor((((bx + lx * len / 2) % 1) + 1) % 1 * S0), j0 = Math.floor((1 - ((((by + ly * len / 2) % 1) + 1) % 1)) * S0), rr = Math.max(1, Math.round(len * 0.33 * S0));
      for (let j = -rr; j <= rr; j++) for (let i = -rr; i <= rr; i++) { if (i * i + j * j > rr * rr) continue; const q = (((j0 + j) % S0) + S0) % S0 * S0 + (((i0 + i) % S0) + S0) % S0; depth[q] = dd; }
    };
    const tw = [[sp.x, sp.y, 0.0022], [sp.x + ex * sp.L, sp.y + ey * sp.L, 0.0012]];
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) stroke(c, tw.map((q) => [q[0] + ox, q[1] + oy, q[2]]), () => mul3(TW, lum));
    const pairs = Math.round(sp.L / 0.0115);
    for (let k = 1; k <= pairs; k++) { const t = k / pairs, bx = sp.x + ex * sp.L * t, by = sp.y + ey * sp.L * t, len = rnd.range(0.016, 0.0225) * (0.8 + 0.2 * t); for (const sd of [-1, 1]) leaf(bx, by, sp.a + sd * rnd.range(0.75, 1.2), len); }
    leaf(sp.x + ex * sp.L, sp.y + ey * sp.L, sp.a + rnd.range(-0.25, 0.25), rnd.range(0.017, 0.022));
  }
  return { S, rgb: c.rgb, n: c.n, depth };
}
export function buildHedge(ss = 2, px = 1024) {
  const H = hedgeSurface(px * ss), S = H.S, rgb = new Uint8Array(px * px * 3), nrm = new Uint8Array(px * px * 3), orm = new Uint8Array(px * px * 3);
  // soften the occlusion term: blurred "how far out" minus local
  const dep = new Float32Array(px * px);
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) { let d = 0; for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) d += H.depth[(y * ss + j) * S + x * ss + i]; dep[y * px + x] = d / (ss * ss); }
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    let r = 0, g = 0, b = 0, nx = 0, ny = 0, nz = 0;
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) { const q = ((y * ss + j) * S + x * ss + i) * 3; r += H.rgb[q]; g += H.rgb[q + 1]; b += H.rgb[q + 2]; nx += H.n[q]; ny += H.n[q + 1]; nz += H.n[q + 2]; }
    const k = ss * ss, o = (y * px + x) * 3, l = Math.hypot(nx, ny, nz) || 1;
    rgb[o] = b8(toS(r / k)); rgb[o + 1] = b8(toS(g / k)); rgb[o + 2] = b8(toS(b / k));
    nrm[o] = b8(nx / l * 0.5 + 0.5); nrm[o + 1] = b8(ny / l * 0.5 + 0.5); nrm[o + 2] = b8(nz / l * 0.5 + 0.5);
    orm[o] = b8(0.4 + 0.6 * dep[y * px + x]); orm[o + 1] = b8(0.42 + 0.2 * (1 - dep[y * px + x])); orm[o + 2] = 0;
  }
  return { px, rgb, nrm, orm };
}

// ───────────────────────────── resolve, dilate, write ─────────────────────────────
function assemble(cells, cellPx, ss) {
  const W = cellPx * 2, rgb = new Float32Array(W * W * 3), al = new Float32Array(W * W), nr = new Float32Array(W * W * 3);
  cells.forEach((c, ci) => {
    const ox = (ci % 2) * cellPx, oy = Math.floor(ci / 2) * cellPx, S = c.S;
    for (let y = 0; y < cellPx; y++) for (let x = 0; x < cellPx; x++) {
      let r = 0, g = 0, b = 0, a = 0, nx = 0, ny = 0, nz = 0;
      for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) { const q = (y * ss + j) * S + x * ss + i; if (!c.a[q]) continue; a++; r += c.rgb[q * 3]; g += c.rgb[q * 3 + 1]; b += c.rgb[q * 3 + 2]; nx += c.n[q * 3]; ny += c.n[q * 3 + 1]; nz += c.n[q * 3 + 2]; }
      const o = (oy + y) * W + ox + x;
      if (a) { rgb[o * 3] = r / a; rgb[o * 3 + 1] = g / a; rgb[o * 3 + 2] = b / a; const l = Math.hypot(nx, ny, nz) || 1; nr[o * 3] = nx / l; nr[o * 3 + 1] = ny / l; nr[o * 3 + 2] = nz / l; } else nr[o * 3 + 2] = 1;
      al[o] = a / (ss * ss);
    }
  });
  return { W, rgb, al, nr };
}
/** Grow colour (and normals) outward from covered texels, breadth first, so filtering never sees undefined colour. */
function dilate(A, reach = 40) {
  const { W, rgb, al, nr } = A, N = W * W, done = new Uint8Array(N); let front = [];
  let mr = 0, mg = 0, mb = 0, mc = 0;
  for (let i = 0; i < N; i++) if (al[i] > 0.02) { done[i] = 1; mr += rgb[i * 3]; mg += rgb[i * 3 + 1]; mb += rgb[i * 3 + 2]; mc++; }
  for (let i = 0; i < N; i++) if (!done[i]) { const x = i % W, y = (i / W) | 0; if ((x > 0 && done[i - 1]) || (x < W - 1 && done[i + 1]) || (y > 0 && done[i - W]) || (y < W - 1 && done[i + W])) front.push(i); }
  for (let it = 0; it < reach && front.length; it++) {
    const vals = new Float32Array(front.length * 6);
    front.forEach((i, k) => {
      const x = i % W, y = (i / W) | 0; let r = 0, g = 0, b = 0, nx = 0, ny = 0, nz = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= W) continue; const q = yy * W + xx; if (done[q] !== 1) continue; r += rgb[q * 3]; g += rgb[q * 3 + 1]; b += rgb[q * 3 + 2]; nx += nr[q * 3]; ny += nr[q * 3 + 1]; nz += nr[q * 3 + 2]; c++; }
      vals.set([r / c, g / c, b / c, nx / c, ny / c, nz / c], k * 6);
    });
    const next = [];
    front.forEach((i, k) => { rgb[i * 3] = vals[k * 6]; rgb[i * 3 + 1] = vals[k * 6 + 1]; rgb[i * 3 + 2] = vals[k * 6 + 2]; const l = Math.hypot(vals[k * 6 + 3], vals[k * 6 + 4], vals[k * 6 + 5]) || 1; nr[i * 3] = vals[k * 6 + 3] / l; nr[i * 3 + 1] = vals[k * 6 + 4] / l; nr[i * 3 + 2] = vals[k * 6 + 5] / l; done[i] = 2; });
    for (const i of front) { done[i] = 1; }
    for (const i of front) { const x = i % W, y = (i / W) | 0; for (const q of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < W - 1 ? i + W : -1]) if (q >= 0 && !done[q]) { done[q] = 3; next.push(q); } }
    for (const q of next) done[q] = 0;
    front = next;
  }
  if (mc) for (let i = 0; i < N; i++) if (!done[i]) { rgb[i * 3] = mr / mc; rgb[i * 3 + 1] = mg / mc; rgb[i * 3 + 2] = mb / mc; }   // far field: mean colour
}
const b8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
function toRGBA(A) { const { W, rgb, al } = A, o = new Uint8Array(W * W * 4); for (let i = 0; i < W * W; i++) { o[i * 4] = b8(toS(rgb[i * 3])); o[i * 4 + 1] = b8(toS(rgb[i * 3 + 1])); o[i * 4 + 2] = b8(toS(rgb[i * 3 + 2])); o[i * 4 + 3] = b8(al[i]); } return o; }
function toNormal(A) { const { W, nr } = A, o = new Uint8Array(W * W * 3); for (let i = 0; i < W * W * 3; i++) o[i] = b8(nr[i] * 0.5 + 0.5); return o; }
/** Contact sheet: the atlas over a dark and a light backdrop, to judge silhouettes and fringes. */
function sheet(file, A) {
  const { W, rgb, al } = A, o = new Uint8Array(W * 2 * W * 3), bg = [L3(0.13, 0.15, 0.19), L3(0.78, 0.82, 0.88)];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x, a = al[i]; for (let s = 0; s < 2; s++) { const edge = (x % (W / 2) === 0 || y % (W / 2) === 0) ? 0.5 : 1; for (let c = 0; c < 3; c++) o[(y * W * 2 + x + s * W) * 3 + c] = b8(toS((rgb[i * 3 + c] * a + bg[s][c] * (1 - a)) * edge)); } }
  writePNG(file, W * 2, W, o, 3);
}
function report(name, A, cellPx) {
  const { W, al } = A; const cov = [0, 0, 0, 0], edge = [0, 0, 0, 0], m = Math.max(3, Math.round(cellPx * 0.012));
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const c = (x >= cellPx ? 1 : 0) + (y >= cellPx ? 2 : 0), a = al[y * W + x]; cov[c] += a; const lx = x % cellPx, ly = y % cellPx; if (a > 0.3 && (lx < m || lx >= cellPx - m || ly < m)) edge[c]++; }   // the bottom edge is where the stem enters
  console.log(name, 'coverage', cov.map((v) => (v / (cellPx * cellPx)).toFixed(2)).join(' '), ' texels touching side/top borders', edge.join(' '));
}

export function buildLeaf(ss = 4, cellPx = 512) { const A = assemble(oakCells(cellPx * ss), cellPx, ss); report('leaf', A, cellPx); dilate(A); return A; }
export function buildIvy(ss = 4, cellPx = 512) { const A = assemble(ivyCells(cellPx * ss), cellPx, ss); report('ivy ', A, cellPx); dilate(A); return A; }
export function buildGrass(ss = 6, cellPx = 256) { const A = assemble(grassCells(cellPx * ss), cellPx, ss); report('grass', A, cellPx); dilate(A, 24); return A; }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), ssArg = args.find((a) => a.startsWith('--ss=')), ss = ssArg ? +ssArg.slice(5) : 0;
  const want = (n) => !args.some((a) => !a.startsWith('--')) || args.includes(n);
  const t0 = Date.now();
  if (want('leaf')) { const A = buildLeaf(ss || 4); writePNG(TEX + 'leaf_a.png', A.W, A.W, toRGBA(A), 4); writePNG(TEX + 'leaf_n.png', A.W, A.W, toNormal(A), 3); sheet(OUT + 'atlas_leaf.png', A); }
  if (want('ivy')) { const A = buildIvy(ss || 4); writePNG(TEX + 'ivy_a.png', A.W, A.W, toRGBA(A), 4); writePNG(TEX + 'ivy_n.png', A.W, A.W, toNormal(A), 3); sheet(OUT + 'atlas_ivy.png', A); }
  if (want('grass')) { const A = buildGrass(ss || 6); writePNG(TEX + 'grasscard_a.png', A.W, A.W, toRGBA(A), 4); sheet(OUT + 'atlas_grass.png', A); }
  if (want('hedge')) { const A = buildHedge(Math.min(ss || 2, 2)); writePNG(TEX + 'ivy_hedge_a.png', A.px, A.px, A.rgb, 3); writePNG(TEX + 'ivy_hedge_n.png', A.px, A.px, A.nrm, 3); writePNG(TEX + 'ivy_hedge_orm.png', A.px, A.px, A.orm, 3); }
  console.log('flora textures', Date.now() - t0, 'ms');
}
