// Walls with moulded openings, bar tracery, rose windows.
import { Mesh, triangulate, cdiv, F_NOCOL } from '../lib/mesh.js';
import { T } from '../lib/math.js';
import { archFrames, archOutline, archRise, polyFrames, arcFrames } from '../lib/paths.js';
import * as PR from './profiles.js';

const TAU = Math.PI * 2;

/** Flat polygon (XY at height z) with its own UVs. uvf(x,y) → [u,v]. Faces +Z (flip for −Z). */
export function flatPoly(m, mat, pts, z, uvf, o = {}) {
  const tr = triangulate(pts);
  for (const f of tr.faces) {
    const a = tr.pts[f[0]], b = tr.pts[f[o.flip ? 2 : 1]], c = tr.pts[f[o.flip ? 1 : 2]];
    m.tri(mat, [a[0], a[1], z], [b[0], b[1], z], [c[0], c[1], z], { ...o, uv: uvf ? [uvf(a[0], a[1]), uvf(b[0], b[1]), uvf(c[0], c[1])] : undefined });
  }
  return m;
}

/** Frames round a square-headed opening (w wide, from y = 0 up to h): left jamb, lintel, right jamb, mitred. n away from the opening. */
export function rectFrames(w, h, o = {}) {
  const a = w / 2, z = o.z || 0, b = [0, 0, 1], y0 = o.y0 ?? 0;
  return [{ p: [-a, y0, z], n: [-1, 0, 0], b }, { p: [-a, h, z], n: [-1, 1, 0], b }, { p: [a, h, z], n: [1, 1, 0], b }, { p: [a, y0, z], n: [1, 0, 0], b }];
}

// ───────────────────────────────────────────────────────────── tracery

/** Signed distance (positive inside) from p to a pointed arch region of span w, radius r, springing at ys, centred on x = cx. */
function insideArch(px, py, cx, w, r, ys) {
  const a = w / 2, c = r - a;
  if (py < ys) return Math.min(a - Math.abs(px - cx), 1e9);
  return Math.min(r - Math.hypot(px - (cx + c), py - ys), r - Math.hypot(px - (cx - c), py - ys));
}
/** Distance (positive outside) from p to the pointed arch (lens) of span w, radius r, springing ys at cx; exact near the apex. */
function outsideArch(px, py, cx, w, r, ys) {
  const a = w / 2, c = r - a, h = archRise(w, r);
  if (py < ys) { const dx = Math.abs(px - cx) - a; return dx > 0 ? Math.hypot(dx, 0) : -1; }
  const ax = cx + c, bx = cx - c;                       // centres of the left-hand and right-hand arcs
  const dA = Math.hypot(px - ax, py - ys), dB = Math.hypot(px - bx, py - ys);
  if (dA <= r && dB <= r) return -Math.min(r - dA, r - dB);
  let best = Math.hypot(px - cx, py - (ys + h));         // apex
  if (dA > r) { const qx = ax + (px - ax) / dA * r, qy = ys + (py - ys) / dA * r; if (Math.hypot(qx - bx, qy - ys) <= r + 1e-9 && qy >= ys) best = Math.min(best, dA - r); }
  if (dB > r) { const qx = bx + (px - bx) / dB * r, qy = ys + (py - ys) / dB * r; if (Math.hypot(qx - ax, qy - ys) <= r + 1e-9 && qy >= ys) best = Math.min(best, dB - r); }
  return best;
}

/** Greedy largest-circle packing: score(x,y) → clearance. Returns circles [{x,y,r}] with mirror symmetry about x = 0 when sym. */
function packCircles(score, box, rmin, maxN, sym = true) {
  const out = [];
  const sc = (x, y) => { let s = score(x, y); for (const c of out) s = Math.min(s, Math.hypot(x - c.x, y - c.y) - c.r); return s; };
  while (out.length < maxN) {
    let bx = 0, by = 0, bs = -1e9;
    const nx = 90, ny = 90;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const x = box[0] + (box[2] - box[0]) * i / nx, y = box[1] + (box[3] - box[1]) * j / ny;
      if (sym && x > 1e-6) continue;
      const s = sc(x, y) + (sym && Math.abs(x) < 1e-6 ? 1e-4 : 0);
      if (s > bs) { bs = s; bx = x; by = y; }
    }
    let st = Math.max(box[2] - box[0], box[3] - box[1]) / 90;
    for (let it = 0; it < 22; it++) {
      let moved = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const x = bx + dx * st, y = by + dy * st; if (sym && x > 1e-6) continue;
        const s = sc(x, y); if (s > bs + 1e-7) { bs = s; bx = x; by = y; moved = true; }
      }
      if (!moved) st *= 0.5;
    }
    if (sym && Math.abs(bx) < st * 4 + 0.004) { bx = 0; bs = sc(0, by); }
    if (bs < rmin) break;
    out.push({ x: bx, y: by, r: bs });
    if (sym && Math.abs(bx) > 1e-6) out.push({ x: -bx, y: by, r: bs });
  }
  return out;
}

/** Cusped foil inside a circle: n lobes as thin bars. */
function foil(m, mat, cx, cy, rho, n, phi0, bar) {
  // lobes are (almost) tangent circles; the cusps are their outer meeting points
  const q = 1.03, s = Math.sin(Math.PI / n), dl = rho / (1 + q * s), rl = rho - dl;
  const dc = dl * Math.cos(Math.PI / n) + Math.sqrt(Math.max(0, rl * rl - dl * dl * s * s));
  for (let k = 0; k < n; k++) {
    const ph = phi0 + TAU * k / n, lx = cx + dl * Math.cos(ph), ly = cy + dl * Math.sin(ph);
    const qx = cx + dc * Math.cos(ph + Math.PI / n), qy = cy + dc * Math.sin(ph + Math.PI / n);
    let al = Math.atan2(qy - ly, qx - lx) - ph; while (al < 0) al += TAU; while (al > Math.PI) al -= TAU; al = Math.abs(al);
    m.sweep(mat, bar, arcFrames([lx, ly, 0], [1, 0, 0], [0, 1, 0], rl, ph - al, ph + al, Math.max(5, Math.round(al * 3.2 + rl * 4)), { b: [0, 0, 1] }), { closed: true, caps: true });
  }
}

/**
 * Bar tracery for a pointed opening. Local frame: opening centred on x = 0, sill at y = 0, springing at y = hs, glazing plane z = 0.
 * o: {w, hs, r, lights = 2, bar = 0.13, depth = 0.24, glass: 'glass' | 'stained' | null, mat = 'trim', sub = 1 (sub-arch radius / light width), foils = true}
 */
export function tracery(o) {
  const { w, hs, r } = o, n = o.lights ?? 2, bw = o.bar ?? 0.13, bd = o.depth ?? 0.24, mat = o.mat || 'trim';
  const m = new Mesh(), a = w / 2, mull = PR.mullion(bw, bd), lite = PR.mullionLite(bw, bd), thin = PR.cuspBar(bw * 0.55, bd * 0.6);
  const seg = Math.max(8, Math.round(r * 5));
  // outer frame, hugging the reveal
  m.sweep(mat, mull, archFrames(w - bw, r - bw / 2, { ys: hs, jamb: hs, seg }), { closed: true });
  m.sweep(mat, mull, polyFrames([[-a + bw / 2, bw * 0.4, 0], [a - bw / 2, bw * 0.4, 0]], { up: [0, 0, 1] }), { closed: true });
  const lw = (w - bw) / n, rs = lw * (o.sub ?? 1), ysub = o.ysub ?? hs;
  const cxs = []; for (let i = 0; i < n; i++) cxs.push(-a + bw / 2 + lw * (i + 0.5));
  if (n > 1) {
    for (let i = 1; i < n; i++) { const x = -a + bw / 2 + lw * i; m.sweep(mat, lite, polyFrames([[x, 0, 0], [x, ysub + 0.02, 0]], { up: [0, 0, 1] }), { closed: true }); }
    for (const cx of cxs) m.sweep(mat, lite, archFrames(lw, rs, { ys: ysub, seg: Math.max(5, Math.round(rs * 4)) }).map((f) => ({ ...f, p: [f.p[0] + cx, f.p[1], 0] })), { closed: true });
    // pack circles into the head
    const top = hs + archRise(w - bw, r - bw / 2);
    const score = (x, y) => {
      let s = insideArch(x, y, 0, w - bw, r - bw / 2, hs);
      for (const cx of cxs) s = Math.min(s, outsideArch(x, y, cx, lw, rs, ysub));
      return Math.min(s, y - ysub + 0.2);
    };
    const circles = packCircles(score, [-a, ysub, a, top], Math.max(0.11, w * 0.055), o.maxCircles ?? 5);
    for (const c of circles) {
      m.sweep(mat, lite, arcFrames([c.x, c.y, 0], [1, 0, 0], [0, 1, 0], c.r, 0, TAU, Math.max(12, Math.round(c.r * 22)), { b: [0, 0, 1] }), { closed: true });
      if (o.foils !== false && c.r > 0.2) {
        const nf = c.r > 0.9 ? 6 : c.r > 0.42 ? 4 : 3;
        foil(m, mat, c.x, c.y, c.r - bw * 0.42, nf, nf === 4 ? Math.PI / 4 : Math.PI / 2, thin);
      }
    }
  }
  // cusps in the head of each light: a trefoiled lancet
  if (o.cusps !== false) {
    for (const cx of n > 1 ? cxs : [0]) {
      const lwi = n > 1 ? lw : w - bw, rsi = n > 1 ? rs : r - bw / 2, ys0 = n > 1 ? ysub : hs, rise = archRise(lwi, rsi);
      const ha = lwi / 2 - bw * 0.3;
      for (const sx of [-1, 1]) {
        // lower lobe: from the jamb at the springing, bulging toward the jamb, to a cusp point; then the upper lobe on to the apex
        const cusp = [cx + sx * ha * 0.46, ys0 + rise * 0.42], apex = [cx, ys0 + rise - bw * 0.75], foot = [cx + sx * ha, ys0 - lwi * 0.12];
        const bez = (p0, p1, p2, k) => { const out = []; for (let i = 0; i <= k; i++) { const t = i / k, u = 1 - t; out.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1], 0]); } return out; };
        const lower = bez(foot, [cx + sx * ha * 1.02, ys0 + rise * 0.36], cusp, 7), upper = bez(cusp, [cx + sx * ha * 0.74, ys0 + rise * 0.86], apex, 7);
        m.sweep(mat, thin, polyFrames(lower, { up: [0, 0, 1] }), { closed: true, caps: true });
        m.sweep(mat, thin, polyFrames(upper, { up: [0, 0, 1] }), { closed: true, caps: true });
      }
    }
  }
  if (o.glass) {
    const pane = archOutline(w - 0.03, 0.02, hs, r - 0.015, seg);
    const uvf = o.glass === 'stained' ? (x, y) => [(x + a - bw / 2) / lw, y / (2 * lw)] : (x, y) => [x, y];
    flatPoly(m, o.glass, pane, 0, uvf, { noCollide: true, noShadow: true, noBake: true });
  }
  return m.flag(F_NOCOL);
}

/**
 * Rose window tracery for a circular opening of radius R, in XY at z = 0. o: {R, n = 12, bar, depth, glass = 'stained_rose', mat}
 */
export function rose(o) {
  const R = o.R, N = o.n ?? 12, bw = o.bar ?? Math.max(0.12, R * 0.045), bd = o.depth ?? bw * 1.9, mat = o.mat || 'trim';
  const m = new Mesh(), mull = PR.mullionLite(bw, bd), thin = PR.cuspBar(bw * 0.55, bd * 0.6), heavy = PR.mullion(bw * 1.5, bd * 1.25);
  const ring = (cx, cy, rr, prof) => m.sweep(mat, prof, arcFrames([cx, cy, 0], [1, 0, 0], [0, 1, 0], rr, 0, TAU, Math.max(12, Math.min(48, Math.round(rr * 16))), { b: [0, 0, 1] }), { closed: true });
  const Rf = R - bw * 0.7;
  ring(0, 0, Rf, heavy);
  const r0 = R * 0.17, r1 = R * 0.6, sa = Math.PI / N;
  ring(0, 0, r0, mull);
  foil(m, mat, 0, 0, r0 - bw * 0.42, 6, Math.PI / 2, thin);
  const hh = r1 * Math.sin(sa), rm = r1 * Math.cos(sa);
  for (let k = 0; k < N; k++) {
    const t = TAU * k / N + Math.PI / 2, c = Math.cos(t), s = Math.sin(t);
    m.sweep(mat, mull, polyFrames([[c * r0, s * r0, 0], [c * (r1 + 0.02), s * (r1 + 0.02), 0]], { up: [0, 0, 1] }), { closed: true });
    // little capital where the spoke meets the arcs
    m.add(new Mesh().lathe(mat, [[0, -bw * 0.5], [bw * 0.62, -bw * 0.5], [bw * 0.85, -bw * 0.1], [bw * 0.85, bw * 0.25], [0, bw * 0.25]], { seg: 6 }), new Float64Array([-s, c, 0, 0, c, s, 0, 0, 0, 0, -1, 0, c * (r1 - bw * 0.3), s * (r1 - bw * 0.3), 0, 1]));
    // semicircular arch to the next spoke, bulging outward
    const tb = t + sa, mx = Math.cos(tb) * rm, my = Math.sin(tb) * rm;
    m.sweep(mat, mull, arcFrames([mx, my, 0], [1, 0, 0], [0, 1, 0], hh, tb - Math.PI / 2, tb + Math.PI / 2, 8, { b: [0, 0, 1] }), { closed: true });
    // trefoil cusp inside each petal
    foil(m, mat, Math.cos(tb) * (rm + hh * 0.05), Math.sin(tb) * (rm + hh * 0.05), hh * 0.78, 3, tb, thin);
  }
  // pack the outer zone of one sector (centred on a spoke) and replicate
  const score = (x, y) => {
    const rad = Math.hypot(x, y); let ang = Math.atan2(y, x) - Math.PI / 2; let s = Rf - rad;
    for (const d of [-1, 1]) { const tb = Math.PI / 2 + d * sa; s = Math.min(s, Math.hypot(x - Math.cos(tb) * rm, y - Math.sin(tb) * rm) - hh); }
    s = Math.min(s, sa * 1.001 - Math.abs(ang) > 0 ? 1e9 : -1); // stay inside this sector
    return s;
  };
  const cs = packCircles(score, [-R * 0.3, r1, R * 0.3, R], R * 0.035, 3);
  for (let k = 0; k < N; k++) {
    const t = TAU * k / N, c = Math.cos(t), s = Math.sin(t);
    for (const q of cs) {
      const x = q.x * c - q.y * s, y = q.x * s + q.y * c;
      ring(x, y, q.r, mull);
      if (q.r > R * 0.08) foil(m, mat, x, y, q.r - bw * 0.42, q.r > R * 0.13 ? 4 : 3, t + Math.PI / 2 + (q.r > R * 0.13 ? Math.PI / 4 : 0), thin);
    }
  }
  if (o.glass !== null) {
    const pts = []; for (let i = 0; i < 64; i++) pts.push([Math.cos(TAU * i / 64) * (R - 0.02), Math.sin(TAU * i / 64) * (R - 0.02)]);
    flatPoly(m, o.glass || 'stained_rose', pts, 0, (x, y) => [0.5 + x / (2 * R), 0.5 + y / (2 * R)], { noShadow: true, noBake: true });
  }
  return m.flag(F_NOCOL);
}

// ───────────────────────────────────────────────────────────── walls

const opOutline = (op, grow, seg) => {
  const w = op.w + 2 * grow;
  if (op.round) { const pts = []; const R = op.w / 2 + grow; for (let i = 0; i < 48; i++) pts.push([op.x + Math.cos(TAU * i / 48) * R, op.y0 + op.w / 2 + Math.sin(TAU * i / 48) * R]); return pts; }
  if (op.r > 0) return archOutline(w, op.y0, op.ys, op.r + grow, seg).map((q) => [q[0] + op.x, q[1]]);
  return [[op.x - w / 2, op.y0], [op.x + w / 2, op.y0], [op.x + w / 2, op.ys + grow], [op.x - w / 2, op.ys + grow]];
};

/** Intervals of [0,L] not covered by openings that cross height y (with margin). */
function freeRuns(L, ops, y, margin = 0.02) {
  const cuts = [];
  for (const op of ops) {
    const top = op.round ? op.y0 + op.w + op.X : op.r > 0 ? op.ys + archRise(op.w + 2 * op.X, op.r + op.X) : op.ys + op.X;
    if (y > op.y0 - 0.02 && y < top + 0.02) {
      let half = op.w / 2 + op.X + margin;
      if (op.r > 0 && y > op.ys) { // narrower up in the arch head
        const rr = op.r + op.X, c = rr - (op.w / 2 + op.X), dy = y - op.ys; half = Math.max(0, Math.sqrt(Math.max(0, rr * rr - dy * dy)) - c) + margin;
      }
      cuts.push([op.x - half, op.x + half]);
    }
  }
  cuts.sort((p, q) => p[0] - q[0]);
  const runs = []; let x = 0;
  for (const c of cuts) { if (c[0] > x + 0.05) runs.push([x, c[0]]); x = Math.max(x, c[1]); }
  if (L > x + 0.05) runs.push([x, L]);
  return runs;
}

/** Triangulate the band between two chains of 2-D points that run the same way round `c` (a ring if closed). */
function zip(O, I, closed, c, emit) {
  const ang = (P) => { const out = [0]; let prev = Math.atan2(P[0][1] - c[1], P[0][0] - c[0]), acc = 0; for (let k = 1; k <= P.length; k++) { const q = P[k % P.length], a = Math.atan2(q[1] - c[1], q[0] - c[0]); let d = a - prev; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; acc += Math.abs(d); out.push(acc); prev = a; } return out; };
  const no = O.length, ni = I.length, NO = closed ? no : no - 1, NI = closed ? ni : ni - 1, ao = ang(O), ai = ang(I);
  const so = ao[NO] || 1, si = ai[NI] || 1;
  let i = 0, j = 0;
  while (i < NO || j < NI) {
    const advO = i >= NO ? false : j >= NI ? true : ao[i + 1] / so <= ai[j + 1] / si + 1e-9;
    if (advO) { emit(O[i % no], O[(i + 1) % no], I[j % ni]); i++; } else { emit(O[i % no], I[(j + 1) % ni], I[j % ni]); j++; }
  }
}

/**
 * One face of a wall as a regular lattice of cells with the openings stitched in, so the face arrives evenly tessellated.
 * outlines: closed [x,y] loops of the openings on this face. The face lies at depth z; front = faces +Z.
 */
function latticeFace(m, mat, L, H, gable, outlines, z, front, o) {
  const nx = cdiv(L), ny = cdiv(H), sx = L / nx, sy = H / ny, used = new Uint8Array(nx * ny), opt = { ...o, group: m.group() };
  const emit = (a, b, c) => {
    const s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(s) < 1e-9) return;
    if ((s > 0) === front) m.tri(mat, [a[0], a[1], z], [b[0], b[1], z], [c[0], c[1], z], opt); else m.tri(mat, [a[0], a[1], z], [c[0], c[1], z], [b[0], b[1], z], opt);
  };
  // lattice boxes round each opening; boxes that touch are merged
  let boxes = outlines.map((pts) => {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    const mg = 0.14, notch = y0 < 1e-4;
    return { i0: Math.max(0, Math.floor((x0 - mg) / sx)), i1: Math.min(nx, Math.ceil((x1 + mg) / sx)), j0: notch ? 0 : Math.max(0, Math.floor((y0 - mg) / sy)), j1: Math.min(ny, Math.ceil((y1 + mg) / sy)), ops: [pts], notch };
  });
  for (let merged = true; merged;) {
    merged = false;
    outer: for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
      const A = boxes[a], B = boxes[b];
      if (A.i0 < B.i1 && B.i0 < A.i1 && A.j0 < B.j1 && B.j0 < A.j1) { boxes[a] = { i0: Math.min(A.i0, B.i0), i1: Math.max(A.i1, B.i1), j0: Math.min(A.j0, B.j0), j1: Math.max(A.j1, B.j1), ops: A.ops.concat(B.ops), notch: false }; boxes.splice(b, 1); merged = true; break outer; }
    }
  }
  for (const B of boxes) {
    for (let j = B.j0; j < B.j1; j++) for (let i = B.i0; i < B.i1; i++) used[j * nx + i] = 1;
    const X0 = B.i0 * sx, X1 = B.i1 * sx, Y0 = B.j0 * sy, Y1 = B.j1 * sy;
    if (B.ops.length > 1) { // several openings in one box: plain ear-clipping
      const tr = triangulate([[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]], B.ops.map((h) => (polyA(h) > 0 ? h.slice().reverse() : h)));
      for (const f of tr.faces) emit(tr.pts[f[0]], tr.pts[f[1]], tr.pts[f[2]]);
      continue;
    }
    let I = B.ops[0]; if (polyA(I) < 0) I = I.slice().reverse();          // counter-clockwise
    const c = [0, 0]; for (const q of I) { c[0] += q[0] / I.length; c[1] += q[1] / I.length; }
    if (B.notch) {
      // doorway: both chains run from the left foot, over the head, to the right foot
      const O = []; for (let j = B.j0; j <= B.j1; j++) O.push([X0, j * sy]); for (let i = B.i0 + 1; i <= B.i1; i++) O.push([i * sx, Y1]); for (let j = B.j1 - 1; j >= B.j0; j--) O.push([X1, j * sy]);
      let s0 = 0; for (let k = 1; k < I.length; k++) if (I[k][1] < 1e-4 && I[k][0] < I[s0][0] || I[s0][1] > 1e-4) s0 = k;
      const R = I.slice().reverse(), r0 = R.findIndex((q) => q === I[s0]), In = R.slice(r0).concat(R.slice(0, r0));
      zip(O, In, false, c, emit);
    } else {
      const O = []; for (let i = B.i0; i < B.i1; i++) O.push([i * sx, Y0]); for (let j = B.j0; j < B.j1; j++) O.push([X1, j * sy]); for (let i = B.i1; i > B.i0; i--) O.push([i * sx, Y1]); for (let j = B.j1; j > B.j0; j--) O.push([X0, j * sy]);
      // start the inner ring at the point that looks toward the box's first corner
      const a0 = Math.atan2(O[0][1] - c[1], O[0][0] - c[0]); let s0 = 0, best = 1e9;
      for (let k = 0; k < I.length; k++) { let d = Math.abs(Math.atan2(I[k][1] - c[1], I[k][0] - c[0]) - a0); if (d > Math.PI) d = 2 * Math.PI - d; if (d < best) { best = d; s0 = k; } }
      zip(O, I.slice(s0).concat(I.slice(0, s0)), true, c, emit);
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (used[j * nx + i]) continue;
    const a = [i * sx, j * sy], b = [(i + 1) * sx, j * sy], cc = [(i + 1) * sx, (j + 1) * sy], d = [i * sx, (j + 1) * sy];
    if ((i + j) & 1) { emit(a, b, cc); emit(a, cc, d); } else { emit(a, b, d); emit(b, cc, d); }
  }
  if (gable) {
    const nr = cdiv(gable), row = (k) => { const y = H + gable * k / nr, xl = L / 2 * (k / nr), xr = L - xl, pts = [[xl, y]]; for (let i = 1; i < nx; i++) { const x = i * sx; if (x > xl + sx * 0.3 && x < xr - sx * 0.3) pts.push([x, y]); } if (k < nr) pts.push([xr, y]); return pts; };
    for (let k = 0; k < nr; k++) {
      const A = row(k), Bq = row(k + 1); let i = 0, j = 0;
      while (i < A.length - 1 || j < Bq.length - 1) {
        const advA = i >= A.length - 1 ? false : j >= Bq.length - 1 ? true : A[i + 1][0] <= Bq[j + 1][0];
        if (advA) { emit(A[i], A[i + 1], Bq[j]); i++; } else { emit(A[i], Bq[j + 1], Bq[j]); j++; }
      }
    }
  }
}
const polyA = (pts) => { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/**
 * A straight wall. Local frame: runs along +X from 0 to L, base at y = 0, EXTERIOR FACE at z = 0 looking +Z, interior face at z = −t.
 * o: {
 *   L, H, t = 1.2, ext = 'ashlar', int = 'ashlar', trim = 'trim',
 *   gable: extra apex height (symmetric gable on top),
 *   openings: [{ x, w, y0 = 0 (sill), ys (springing height, or top if flat), r (arch radius; 0 = flat head), round (circular, centre at y0 + w/2),
 *               orders = 1, step = 0.15, splay = 0 (interior widening per side), kind: 'window' | 'door' | 'slit',
 *               lights (tracery lights; 0 = none), glass: 'glass' | 'stained' | null, hood: bool, traceryOpts }],
 *   plinth: {h, p} | null, strings: [y…] (exterior), intStrings: [y…], cornice: bool (exterior, at the top),
 *   ends: true (close x = 0 and x = L), top: true
 * }
 */
export function wall(o) {
  const { L, H } = o, t = o.t ?? 1.2, ext = o.ext || 'ashlar', int = o.int || 'ashlar', trim = o.trim || 'trim', m = new Mesh();
  // kind 'pass': a plain hole through both faces (no surround, no sill, no threshold) for a passage that brings its own lining
  const ops = (o.openings || []).map((q) => {
    const kind = q.kind || (q.y0 > 0.3 ? 'window' : 'door'), orders = kind === 'pass' ? 0 : q.orders ?? (kind === 'slit' ? 0 : 1), step = q.step ?? 0.15;
    return { y0: 0, r: 0, splay: 0, ...q, kind, orders, step, X: orders > 0 ? orders * step : kind === 'pass' ? 0 : (q.chamfer ?? 0.08) };
  });
  const seg = (op) => Math.max(8, Math.round(op.r * 4));
  const outer = o.gable ? [[0, 0], [L, 0], [L, H], [L / 2, H + o.gable], [0, H]] : [[0, 0], [L, 0], [L, H], [0, H]];
  const holesE = ops.map((op) => opOutline(op, op.X, seg(op))), holesI = ops.filter((op) => op.kind !== 'niche').map((op) => opOutline(op, op.splay, seg(op)));
  if (o.extFace !== false) latticeFace(m, ext, L, H, o.gable || 0, holesE, 0, true, {});
  if (o.intFace !== false) latticeFace(m, int, L, H, o.gable || 0, holesI, -t, false, {});
  // top and ends
  for (let i = 1; i < outer.length; i++) {
    const a = outer[i], b = outer[(i + 1) % outer.length];
    const vertical = Math.abs(a[0] - b[0]) < 1e-6;
    if (vertical ? o.ends === false : o.top === false) continue;
    m.quad(ext, [a[0], a[1], -t], [b[0], b[1], -t], [b[0], b[1], 0], [a[0], a[1], 0]);
  }
  for (const op of ops) {
    if (op.kind === 'pass') continue;
    if (op.round) {
      const R = op.w / 2, cy = op.y0 + R;
      const prof = op.orders > 0 ? PR.surround(op.orders, op.step, t, 0.05, op.splay) : PR.chamferSurround(op.X, t, 0.04, op.splay);
      m.sweep(trim, prof, arcFrames([op.x, cy, 0], [1, 0, 0], [0, 1, 0], R, 0, TAU, 48, { b: [0, 0, 1] }));
      if (op.rose !== false) m.add(rose({ R: R - 0.02, glass: op.glass, ...(op.roseOpts || {}) }), T(op.x, cy, -(op.X + 0.16)));
      continue;
    }
    const back = op.kind === 'niche' ? (op.depth ?? 0.5) : t;
    const prof = op.orders > 0 ? PR.surround(op.orders, op.step, back, 0.05, op.splay) : PR.chamferSurround(op.X, back, 0.04, op.splay);
    const drop = op.kind === 'door' ? 0 : 0.03;
    if (op.kind === 'niche') {
      const pane = op.r > 0 ? archOutline(op.w + 0.02, op.y0, op.ys, op.r + 0.01, seg(op)) : [[-op.w / 2, op.y0], [op.w / 2, op.y0], [op.w / 2, op.ys], [-op.w / 2, op.ys]];
      if (op.door) {
        // a doorway through the back of the niche (op.door: {w, hs, r} above the niche's sill): the back is a frame round it
        const d = op.door, dh = archOutline(d.w, op.y0, op.y0 + d.hs, d.r, Math.max(8, Math.round(d.r * 4)));
        const P2 = pane.map((q) => [q[0] + op.x, q[1]]), z = -back + 0.005;
        // the door's sill sits on the niche's floor: open the outline along the bottom so the back becomes a horseshoe of stone
        const out = [P2[0], [op.x - d.w / 2, op.y0], ...dh.slice(2).reverse().map((q) => [q[0] + op.x, q[1]]), [op.x + d.w / 2, op.y0], ...P2.slice(1)];
        const tr = triangulate(out);
        for (const f of tr.faces) { const a = tr.pts[f[0]], b = tr.pts[f[1]], c = tr.pts[f[2]]; m.tri(ext, [a[0], a[1], z], [b[0], b[1], z], [c[0], c[1], z]); }
      } else flatPoly(m, ext, pane.map((q) => [q[0] + op.x, q[1]]), -back + 0.005);
      m.sweep(trim, prof, (op.r > 0 ? archFrames(op.w, op.r, { ys: op.ys, jamb: op.ys - op.y0 + drop, seg: seg(op) }) : rectFrames(op.w, op.ys, { y0: op.y0 - drop })).map((f) => ({ ...f, p: [f.p[0] + op.x, f.p[1], f.p[2]] })));
      const hw = op.w / 2 + op.X + 0.06, y = op.y0;   // moulded bracket sill
      m.sweep(trim, [[-0.16, y - 0.26], [-0.16, y - 0.2], [-0.2, y - 0.16], [-0.2, y - 0.06], [-0.16, y], [back, y], [back, y - 0.26]], polyFrames([[op.x - hw, 0, 0], [op.x + hw, 0, 0]]), { closed: true, caps: true });
      if (op.hood) { const hp = PR.dripMould(1.15).map(([px, py]) => [py + 0.07, px]).reverse(); m.sweep(trim, hp, archFrames(op.w + 2 * op.X + 0.1, op.r + op.X + 0.05, { ys: op.ys, jamb: 0.12, seg: seg(op) }).map((f) => ({ ...f, p: [f.p[0] + op.x, f.p[1], 0] })), { caps: true }); }
      continue;
    }
    const fr = op.r > 0 ? archFrames(op.w, op.r, { ys: op.ys, jamb: op.ys - op.y0 + drop, seg: seg(op) }) : rectFrames(op.w, op.ys, { y0: op.y0 - drop });
    m.sweep(trim, prof, fr.map((f) => ({ ...f, p: [f.p[0] + op.x, f.p[1], f.p[2]] })));
    const half = op.w / 2 + op.X;
    if (op.kind === 'door') {
      m.box(o.sill || 'step', [op.x - half - 0.02, op.y0 - 0.3, -t - 0.03], [op.x + half + 0.02, op.y0 + 0.012, 0.05], {});   // the floor of the doorway (collides)
    } else {
      // weathered sill running through the wall
      const s = op.kind === 'slit' ? 0.04 : 0.07, y = op.y0;
      const pr = [[-s, y - 0.2], [-s, y - 0.05], [-s + 0.015, y - 0.035], [t * 0.4, y + 0.045], [t + 0.03, y + 0.045], [t + 0.03, y - 0.2]];
      const hw = Math.max(half, op.w / 2 + op.splay) + 0.07;
      m.sweep(trim, pr, polyFrames([[op.x - hw, 0, 0], [op.x + hw, 0, 0]]), { closed: true, caps: true });
    }
    if (op.lights && op.r > 0) {
      m.add(tracery({ w: op.w, hs: op.ys - op.y0, r: op.r, lights: op.lights, glass: op.glass === undefined ? 'glass' : op.glass, ...(op.traceryOpts || {}) }), T(op.x, op.y0 + 0.02, -(op.X + 0.15)));
    } else if (op.glass) {
      const pane = op.r > 0 ? archOutline(op.w + 0.04, op.y0, op.ys, op.r + 0.02, seg(op)) : [[-op.w / 2 - 0.02, op.y0], [op.w / 2 + 0.02, op.y0], [op.w / 2 + 0.02, op.ys + 0.02], [-op.w / 2 - 0.02, op.ys + 0.02]];
      flatPoly(m, op.glass, pane.map((q) => [q[0] + op.x, q[1]]), -(op.X + 0.1), (x, y) => [x, y], { noShadow: true, noBake: true });
    }
    if (op.hood && op.r > 0) {
      const hp = PR.dripMould(1.15).map(([px, py]) => [py + 0.07, px]).reverse();
      const hf = archFrames(op.w + 2 * op.X + 0.1, op.r + op.X + 0.05, { ys: op.ys, jamb: 0.12, seg: seg(op) }).map((f) => ({ ...f, p: [f.p[0] + op.x, f.p[1], 0] }));
      m.sweep(trim, hp, hf);
      for (const sx of [-1, 1]) m.box(trim, [op.x + sx * (half + 0.05) - 0.09, op.ys - 0.3, 0], [op.x + sx * (half + 0.05) + 0.09, op.ys - 0.1, 0.12], { ch: 0.025 });
    }
  }
  // exterior dressings
  if (o.plinth) {
    const { h, p } = o.plinth, cap = PR.plinthCap(p, Math.min(0.3, h * 0.5)), body = h - Math.min(0.3, h * 0.5);
    for (const [x0, x1] of freeRuns(L, ops.filter((q) => q.kind === 'door' || q.kind === 'pass'), 0.05, 0)) {
      m.box(ext, [x0, 0, 0], [x1, body, p], { skip: 'yz' });
      m.sweep(trim, cap, polyFrames([[x1, body, 0], [x0, body, 0]]));
      m.quad(trim, [x0, body, 0], [x0, body, p], [x0, body + 0.04, p], [x0, h, 0]); m.quad(trim, [x1, body, p], [x1, body, 0], [x1, h, 0], [x1, body + 0.04, p]);
    }
  }
  for (const y of o.strings || []) for (const [x0, x1] of freeRuns(L, ops, y, 0.06)) m.sweep(trim, PR.stringCourse(o.stringScale ?? 1), polyFrames([[x1, y, 0], [x0, y, 0]]), { caps: o.ends !== false || x0 > 0.01 || x1 < L - 0.01 });
  for (const y of o.intStrings || []) for (const [x0, x1] of freeRuns(L, ops.map((q) => ({ ...q, X: q.splay })), y, 0.06)) m.sweep(trim, PR.stringCourse(o.stringScale ?? 1), polyFrames([[x0, y, -t], [x1, y, -t]]), { caps: true });
  if (o.gable && o.gableCoping !== false) {
    const cp = PR.coping(t + 0.14, 0.24).map(([x, y]) => [y, x]);
    m.sweep(trim, cp, polyFrames([[-0.12, H - 0.08, -t / 2], [L / 2, H + o.gable + 0.02, -t / 2], [L + 0.12, H - 0.08, -t / 2]], { up: [0, 0, 1] }), { closed: true, caps: true });
    for (const x of [0, L]) m.box(trim, [x - 0.28, H - 0.5, -t - 0.1], [x + 0.28, H - 0.05, 0.1], { ch: 0.05 });   // kneelers
  }
  if (o.cornice) m.sweep(trim, PR.cornice(o.cornice === true ? 1 : o.cornice), polyFrames([[L, H - 0.36 * (o.cornice === true ? 1 : o.cornice), 0], [0, H - 0.36 * (o.cornice === true ? 1 : o.cornice), 0]]));
  return m;
}

/**
 * A deep moulded portal surround on its own (use when the wall itself is built elsewhere, e.g. in a tower).
 * Local frame as wall(): opening centred on x = 0, threshold y = 0, wall face z = 0. o: {w, hs, r, orders = 4, step = 0.2, t}
 */
export function portal(o) {
  const m = new Mesh(), orders = o.orders ?? 4, step = o.step ?? 0.2, X = orders * step;
  m.sweep(o.mat || 'trim', PR.surround(orders, step, o.t ?? X + 0.6, 0.08), archFrames(o.w, o.r, { ys: o.hs, jamb: o.hs, seg: Math.max(10, Math.round(o.r * 4)) }));
  // moulded impost band at the springing and a base block on each jamb
  for (const sx of [-1, 1]) {
    const pl = [[sx * (o.w / 2 + X + 0.08), 0, 0.03]];
    for (let k = orders; k >= 1; k--) pl.push([sx * (o.w / 2 + k * step), 0, -(orders - k) * step + 0.03], [sx * (o.w / 2 + (k - 1) * step), 0, -(orders - k + 1) * step + 0.03]);
    const path = sx < 0 ? pl : pl.slice().reverse();
    m.sweep(o.mat || 'trim', PR.stringCourse(0.85), polyFrames(path.map((q) => [q[0], o.hs, q[2]])));
    m.sweep(o.mat || 'trim', PR.plinthCap(0.07, 0.5), polyFrames(path.map((q) => [q[0], 0.25, q[2] - 0.03])));
    m.sweep(o.mat || 'trim', [[0.07, 0], [0.07, 0.25]], polyFrames(path.map((q) => [q[0], 0, q[2] - 0.03])));
  }
  return m;
}
