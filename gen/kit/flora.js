// Flora: the courtyard oak, a wind-broken snag, wall ivy, grass, hedges, fallen leaves.
//
// Trees are grown, not modelled: a hand-tuned scaffold (short bole, great limbs in three tiers that fork
// unequally and zig-zag, sag in the middle and lift at the ends) carries foliage "clouds" at its ends; the fine
// branching inside each cloud is grown by space colonisation, two shoots per node at most, so twigs spread
// toward free space and avoid each other. Radii follow a pipe model; bark tubes use parallel-transport frames.
//
//   oak(o)           ancient autumn oak            deadTree(o)     wind-bent bleached snag
//   ivy(o)           climbing / hanging wall ivy   hedge(o)        clipped box hedge
//   grassTuft(o)     one clump of grass / weeds    grassPatch(o)   tufts scattered in a rectangle
//   fallenLeaves(o)  single leaves on the ground   cellUV(c, mirror)  atlas cell → quad UVs
//
// Materials: 'bark' (u around, v along, metres) · 'leaf' / 'ivy' / 'grasscard' (cut-out cards, one quad each,
// own 0..1 atlas UVs — cell layout in gen/tex/flora-tex.js) · 'ivy_hedge' (opaque tiling hedge surface,
// box-mapped, 1 m tile) · 'oak_pale' (dead wood, u along the limb).
// Card tint byte (per card):  leaf: 0 = lingering green … 128 = gold … 255 = rust-brown.
//                             ivy / grasscard: 128 = as painted, lower = darker/older, higher = lighter/younger/drier.
// Cards and thin branches are flagged noCollide; everything is deterministic in `seed`.
import { Mesh } from '../lib/mesh.js';
import { RNG, add, sub, mul, dot, cross, len, norm, lerp, clamp, smooth, DEG } from '../lib/math.js';
import { perlin3, fbm3, perlin2 } from '../lib/noise.js';

const UP = [0, 1, 0], TAU = Math.PI * 2;
const rotAbout = (v, ax, a) => { const c = Math.cos(a), s = Math.sin(a), d = dot(ax, v), cr = cross(ax, v); return [v[0] * c + cr[0] * s + ax[0] * d * (1 - c), v[1] * c + cr[1] * s + ax[1] * d * (1 - c), v[2] * c + cr[2] * s + ax[2] * d * (1 - c)]; };
const perp = (t) => { let n = cross(t, Math.abs(t[1]) < 0.95 ? UP : [1, 0, 0]); return norm(n); };
/** Atlas cell → [bl, br, tr, tl] UVs (row 0 = top of the image). */
export const cellUV = (c, mirror = false) => { const col = c % 2, row = c >> 1, u0 = col / 2, u1 = u0 + 0.5, v1 = 1 - row / 2, v0 = v1 - 0.5; return mirror ? [[u1, v0], [u0, v0], [u0, v1], [u1, v1]] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; };

// ───────────────────────────── tubes ─────────────────────────────
const ringCount = (r) => (r > 0.42 ? 24 : r > 0.26 ? 14 : r > 0.15 ? 10 : r > 0.085 ? 8 : r > 0.05 ? 6 : r > 0.03 ? 5 : r > 0.016 ? 4 : 3);

/** Catmull-Rom resample of a polyline with radii. sub(r) → samples per span. */
function smoothPath(pts, rad, sub) {
  const n = pts.length, P = [], R = [], g = (i) => pts[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) {
    const k = sub(rad[i]), p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t;
      P.push(p1.map((_, c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
      R.push(rad[i] + (rad[i + 1] - rad[i]) * t);
    }
  }
  P.push(pts[n - 1]); R.push(rad[n - 1]);
  return [P, R];
}

/**
 * One closed tube section. pts/rad same length. o: {mat, K, rf(j, dir, p) radial factor, v0, along (u along / v around,
 * for wood materials), capStart, capEnd, tint, n0 (first ring's reference normal), jag (ragged broken end)}.
 * Returns the last ring's reference normal so the next section continues the same parallel-transport frame.
 */
function tube(mesh, pts, rad, o) {
  const m = pts.length, K = o.K, rings = [], V = [o.v0 || 0];
  let n = o.n0 || null, rsum = 0;
  for (let j = 0; j < m; j++) {
    const t = norm(sub(pts[Math.min(m - 1, j + 1)], pts[Math.max(0, j - 1)]));
    if (!n) n = perp(t); else { n = sub(n, mul(t, dot(n, t))); n = len(n) < 1e-6 ? perp(t) : norm(n); }
    const b = cross(t, n), ring = [];
    for (let k = 0; k < K; k++) {
      const a = (k / K) * TAU, d = [n[0] * Math.cos(a) + b[0] * Math.sin(a), n[1] * Math.cos(a) + b[1] * Math.sin(a), n[2] * Math.cos(a) + b[2] * Math.sin(a)];
      let r = rad[j]; if (o.rf) r *= o.rf(j, d, pts[j], a);
      let q = [pts[j][0] + d[0] * r, pts[j][1] + d[1] * r, pts[j][2] + d[2] * r];
      if (o.jag && j === m - 1) q = add(q, mul(t, o.jag[k % o.jag.length] * rad[j]));
      ring.push(q);
    }
    rings.push(ring); rsum += rad[j];
    if (j > 0) V.push(V[j - 1] + len(sub(pts[j], pts[j - 1])));
  }
  const circ = TAU * rsum / m, uRep = circ >= 0.75 ? Math.round(circ) : Math.max(0.25, Math.round(circ * 4) / 4);
  mesh.loft(o.mat, rings, {
    closed: true, capStart: o.capStart, capEnd: o.capEnd, crease: 150, tint: o.tint, noCollide: o.noCollide,
    uvf: o.along ? (j, k) => [V[j], (k / K) * uRep] : (j, k) => [(k / K) * uRep, V[j]],
  });
  return { n, v: V[m - 1] };
}

/** A whole chain (thick → thin): split where the ring count changes, every section closed. */
function emitChain(mesh, pts, rad, o = {}) {
  let a = 0, n0 = o.n0 || null, v0 = 0, prevK = 0;
  const cls = rad.map(o.ring || (o.K ? () => o.K : ringCount));
  while (a < pts.length - 1) {
    let b = a + 1; while (b < pts.length - 1 && cls[b] === cls[a]) b++;
    const last = b === pts.length - 1, thick = cls[a] >= 8, R = rad.slice(a, b + 1);
    // a thinner section starts sunk into the cap of the thicker one before it, so no slit opens at the joint;
    // thin twigs are left open where they change ring count (the slits are millimetres)
    if (prevK >= 8) R[0] *= Math.cos(Math.PI / prevK) * 0.98;
    const r = tube(mesh, pts.slice(a, b + 1), R, { ...o, K: cls[a], n0, v0, capStart: a === 0 && !!o.capStart, capEnd: last ? !!o.capEnd || !!o.jag : thick, jag: last ? o.jag : null, rf: o.rf ? (j, d, p, ang) => o.rf(a + j, d, p, ang) : null });
    n0 = r.n; v0 = r.v; prevK = cls[a]; a = b;
  }
}

// ───────────────────────────── skeleton ─────────────────────────────
class Skel {
  constructor() { this.P = []; this.par = []; this.rad = []; this.kind = []; }
  add(p, par, r, kind) { this.P.push(p); this.par.push(par); this.rad.push(r); this.kind.push(kind); return this.P.length - 1; }
  get n() { return this.P.length; }
  kids() { const k = this.P.map(() => []); for (let i = 0; i < this.n; i++) if (this.par[i] >= 0) k[this.par[i]].push(i); return k; }
}

/**
 * Space colonisation. Grows `sk` toward `pts` (array of [x,y,z]) from the nodes for which canGrow(i) is true.
 * D step, dk kill distance. New nodes get kind 2. Returns number of nodes added.
 */
function colonise(sk, pts, o) {
  const D = o.D ?? 0.4, dk2 = (o.dk ?? 0.5) ** 2, maxNodes = o.maxNodes ?? 6000, bias = o.bias || [0, 0.05, 0], inertia = o.inertia ?? 0.3, maxKids = o.maxKids ?? 2;
  const np = pts.length, alive = new Uint8Array(np).fill(1), near = new Int32Array(np).fill(-1), nd2 = new Float64Array(np).fill(Infinity);
  const nk = []; for (let i = 0; i < sk.n; i++) nk.push(0); for (let i = 0; i < sk.n; i++) if (sk.par[i] >= 0) nk[sk.par[i]]++;
  const open = (i) => o.canGrow(i) && nk[i] < (sk.kind[i] === 2 ? maxKids : maxKids + 1);
  const consider = (lo, hi) => {
    for (let i = lo; i < hi; i++) { if (!open(i)) continue; const q = sk.P[i]; for (let p = 0; p < np; p++) { if (!alive[p]) continue; const a = pts[p], d = (a[0] - q[0]) ** 2 + (a[1] - q[1]) ** 2 + (a[2] - q[2]) ** 2; if (d < nd2[p]) { nd2[p] = d; near[p] = i; } } }
    for (let p = 0; p < np; p++) if (alive[p] && nd2[p] < dk2) alive[p] = 0;
  };
  const reassign = () => {                       // points whose nearest node can no longer shoot look for another
    for (let p = 0; p < np; p++) {
      if (!alive[p] || near[p] < 0 || open(near[p])) continue;
      const a = pts[p]; let best = -1, bd = Infinity;
      for (let i = 0; i < sk.n; i++) { if (!open(i)) continue; const q = sk.P[i], d = (a[0] - q[0]) ** 2 + (a[1] - q[1]) ** 2 + (a[2] - q[2]) ** 2; if (d < bd) { bd = d; best = i; } }
      near[p] = best; nd2[p] = bd;
    }
  };
  consider(0, sk.n);
  const start = sk.n, childPos = new Map();
  for (let it = 0; it < (o.maxIter ?? 90) && sk.n - start < maxNodes; it++) {
    const acc = new Map();
    for (let p = 0; p < np; p++) { if (!alive[p] || near[p] < 0) continue; const i = near[p], q = sk.P[i], a = pts[p], l = Math.sqrt(nd2[p]) || 1; let s = acc.get(i); if (!s) { s = [0, 0, 0]; acc.set(i, s); } s[0] += (a[0] - q[0]) / l; s[1] += (a[1] - q[1]) / l; s[2] += (a[2] - q[2]) / l; }
    if (!acc.size) break;
    const first = sk.n;
    for (const [i, s] of acc) {
      let d = norm(s); const pi = sk.par[i];
      if (pi >= 0) { const inc = norm(sub(sk.P[i], sk.P[pi])); d = norm([d[0] + inc[0] * inertia + bias[0], d[1] + inc[1] * inertia + bias[1], d[2] + inc[2] * inertia + bias[2]]); }
      const q = add(sk.P[i], mul(d, D));
      const prev = childPos.get(i); let dup = false;
      if (prev) for (const c of prev) if ((c[0] - q[0]) ** 2 + (c[1] - q[1]) ** 2 + (c[2] - q[2]) ** 2 < (0.6 * D) ** 2) { dup = true; break; }
      if (dup) continue;
      if (prev) prev.push(q); else childPos.set(i, [q]);
      sk.add(q, i, 0, 2); nk.push(0); nk[i]++;
      if (sk.n - start >= maxNodes) break;
    }
    if (sk.n === first) { let moved = false; for (let p = 0; p < np; p++) if (alive[p] && near[p] >= 0 && !open(near[p])) { moved = true; break; } if (!moved) break; }
    consider(first, sk.n); reassign();
  }
  return sk.n - start;
}

/** Radii for grown nodes from how much twig they carry; scaffold radii stay as designed (but never thinner than a child). */
function assignRadii(sk, rTip = 0.01) {
  const n = sk.n, reach = new Float64Array(n), tips = new Float64Array(n), kids = sk.kids();
  for (let i = n - 1; i >= 0; i--) {            // children always have larger indices than parents
    if (!kids[i].length) { tips[i] = 1; reach[i] = 0; }
    if (sk.kind[i] === 2) sk.rad[i] = Math.max(rTip + 0.0115 * Math.pow(reach[i], 1.25), rTip * Math.pow(tips[i], 1 / 2.4));
    const p = sk.par[i]; if (p < 0) continue;
    tips[p] += tips[i]; reach[p] = Math.max(reach[p], reach[i] + len(sub(sk.P[i], sk.P[p])));
  }
  for (let i = n - 1; i > 0; i--) { const p = sk.par[i]; if (sk.rad[p] < sk.rad[i]) sk.rad[p] = sk.rad[i]; }
  return { kids, reach, tips };
}

/** Turn the skeleton into bark tubes: one chain per branch, following the thickest child at every fork. */
function skin(mesh, sk, kids, o) {
  const main = new Int32Array(sk.n).fill(-1);
  for (let i = 0; i < sk.n; i++) { let best = -1; for (const c of kids[i]) if (best < 0 || sk.rad[c] > sk.rad[best] + 1e-9 || (Math.abs(sk.rad[c] - sk.rad[best]) < 1e-9 && sk.kind[c] < sk.kind[best])) best = c; main[i] = best; }
  const starts = [];
  for (let i = 0; i < sk.n; i++) { if (sk.par[i] < 0) { starts.push([i, -1]); continue; } if (main[sk.par[i]] !== i) starts.push([i, sk.par[i]]); }
  for (const [s, from] of starts) {
    if (o.skip && o.skip(s)) continue;
    let pts = [], rad = [], end = s;
    if (from >= 0) { pts.push(sk.P[from]); rad.push(Math.min(sk.rad[from] * 0.7, sk.rad[s] * 1.3)); }   // start on the parent's axis with a small collar swell
    for (let i = s; i >= 0; i = main[i]) { pts.push(sk.P[i]); rad.push(sk.rad[i]); end = i; }
    if (pts.length < 2) continue;
    const tipR = rad[rad.length - 1], jag = o.jagAt ? o.jagAt(end, tipR) : null;
    if (!jag) rad[rad.length - 1] = Math.min(tipR, Math.max(0.003, tipR * 0.45));   // twigs end fine
    if (rad[0] > 0.1) [pts, rad] = smoothPath(pts, rad, (r) => (r > 0.16 ? 2 : 1));
    emitChain(mesh, pts, rad, { mat: o.mat, along: o.along, tint: o.tint, ring: o.ring, noCollide: rad[0] < (o.solidAbove ?? 0.12), capStart: from < 0 || rad[0] > 0.085, capEnd: rad[rad.length - 1] > 0.006, rf: o.rf ? (j, d, p, a) => o.rf(rad[j], d, p, a) : null, jag });
  }
}

// ───────────────────────────── oak ─────────────────────────────
/**
 * The ancient courtyard oak. Origin at the centre of the trunk base (y = 0 is the ground).
 * o: seed, height (≈14), spread (crown diameter ≈17), leaves (0..1 foliage density; 0 = bare), trunk (radius above the flare, 0.7),
 *    detail (0..1, scales fine branching; default 1).
 */
export function oak(o = {}) {
  const seed = o.seed ?? 5, H = o.height ?? 14, SPREAD = o.spread ?? 17, leafAmt = o.leaves ?? 1, rBH = o.trunk ?? 0.7, detail = o.detail ?? 1;
  const rnd = RNG(seed * 7919 + 13), sk = new Skel(), S = H / 14, STEP = 0.4;
  const yFork = 3.0 * S;

  // trunk: a short, slightly leaning bole
  const leanAz = rnd() * TAU, lean = rnd.range(0.025, 0.06), wob = rnd() * 9;
  const trunkAxis = (y) => [Math.cos(leanAz) * lean * y + 0.07 * Math.sin(y * 1.3 + wob), y, Math.sin(leanAz) * lean * y + 0.07 * Math.cos(y * 1.05 + wob * 1.7)];
  const rTrunk = (y) => rBH * (1 + 0.42 * Math.exp(-Math.max(0, y) / 0.5)) * (1 - 0.03 * Math.max(0, y)) * (1 + 0.16 * smooth(yFork - 1.1, yFork, y));
  let cur = -1; const trunkNodes = [];
  for (let y = -0.4; y < yFork + 1e-6; y += 0.3) { cur = sk.add(trunkAxis(y), cur, rTrunk(y), 0); trunkNodes.push(cur); }
  const top = cur, rTop = sk.rad[top], axisAt = (y) => trunkAxis(Math.min(y, yFork));
  const outOf = (p) => { const a = axisAt(p[1]), d = [p[0] - a[0], 0, p[2] - a[2]], l = Math.hypot(d[0], d[2]); return l > 1e-6 ? [d[0] / l, 0, d[2] / l] : [1, 0, 0]; };

  // great limbs: recursive unequal forking. Each limb has a preferred elevation it keeps returning to after
  // every elbow, so the lower limbs run out level (and sag), the upper ones rise and then flatten into the dome.
  const tipsList = [], RSTOP = 0.07, snapped = new Set();
  const limb = (node, dir, r, depth, zig, el0, budget) => {
    const L = (0.45 + 1.8 * r) * rnd.range(0.8, 1.25) * S * (el0 > 0.95 ? 1.9 : el0 > 0.5 ? 1.3 : 1), steps = Math.max(2, Math.round(L / STEP));
    const up0 = el0 > 0.8, elPref = up0 ? el0 + (0.4 - el0) * Math.min(1, Math.max(0, depth - 2) / 6) : el0 * (1 - 0.45 * Math.min(1, depth / 3));
    let h = dir.slice(), p = sk.P[node].slice(), rr = r, c = node;
    for (let s = 0; s < steps; s++) {
      const out = outOf(p), horiz = Math.hypot(h[0], h[2]);
      if (s > 0 && rnd() < 0.16) { let ax = rotAbout(perp(h), h, rnd() * TAU); h = rotAbout(h, ax, rnd.range(14, 30) * DEG); }       // an elbow: a lost leader
      const sag = rr > 0.12 ? 0.1 * horiz : 0, lift = rr < 0.105 ? 0.16 * (1 - h[1]) : 0, level = 0.5 * (Math.sin(elPref) - h[1]);
      const j = [rnd.gauss() * 0.06, rnd.gauss() * 0.05, rnd.gauss() * 0.06];
      const od = Math.max(0, 0.35 - dot(h, out));                                      // do not grow back toward the trunk
      h = norm([h[0] + (out[0] * od * 0.9 + j[0]) * STEP * 2, h[1] + (level + lift - sag + j[1]) * STEP * 2, h[2] + (out[2] * od * 0.9 + j[2]) * STEP * 2]);
      if (p[1] < yFork * 0.84 && h[1] < 0.12) h = norm([h[0], h[1] + 0.3, h[2]]);       // keep the limbs above head height
      p = add(p, mul(h, STEP)); rr *= 0.978; c = sk.add(p.slice(), c, rr, 1);
    }
    budget -= steps * STEP;
    if (rr < RSTOP || depth > 10 || budget <= 0) { tipsList.push({ node: c, dir: h }); return; }
    const a = rnd.range(0.46, 0.66), rc = rr * Math.pow(a * 1.04, 1 / 2.3), rl = rr * Math.pow((1 - a) * 1.04, 1 / 2.3);
    // fork plane: mostly sideways, rolled a little
    let side = cross(h, UP); side = len(side) < 0.2 ? perp(h) : norm(side); side = rotAbout(side, h, rnd.range(-0.8, 0.8));
    const sgn = zig * (rnd() < 0.8 ? 1 : -1);
    const dc = rotAbout(h, cross(h, side), sgn * rnd.range(12, 28) * DEG); let dl = rotAbout(h, cross(h, side), -sgn * rnd.range(38, 64) * DEG);
    dl = norm([dl[0], dl[1] + 0.1, dl[2]]);
    limb(c, dc, rc, depth + 1, -sgn, el0, budget);
    if (rl > 0.085 && rl < 0.2 && rnd() < 0.08) {                                         // a limb lost long ago: a short snapped stub
      let q = sk.P[c].slice(), cur = c; const n = rnd.int(2, 3);
      for (let i = 0; i < n; i++) { q = add(q, mul(dl, STEP * rnd.range(0.7, 1))); cur = sk.add(q.slice(), cur, rl * (1 - 0.07 * i), 1); }
      snapped.add(cur);
    } else limb(c, dl, rl, depth + 1, sgn, el0 > 0.8 ? el0 * 0.58 : el0, budget * 0.9);
    // a vertical "sun shoot" off the top of a heavy horizontal limb — very oak
    if (rr > 0.12 && depth > 0 && Math.hypot(h[0], h[2]) > 0.8 && rnd() < 0.32) limb(c, norm([h[0] * 0.25 + rnd.gauss() * 0.15, 1, h[2] * 0.25 + rnd.gauss() * 0.15]), rr * 0.42, depth + 2, sgn, 1.25, Math.min(budget, 2.6 * S));
  };
  const tiers = [[3, 6, 24, 1.25], [3, 28, 46, 0.95], [2, 60, 80, 1.0]], prim = [];        // [count, min elevation, max elevation, weight]
  tiers.forEach(([cnt, e0, e1, wt], ti) => { const a0 = rnd() * TAU; for (let i = 0; i < cnt; i++) prim.push({ az: a0 + i * TAU / cnt + rnd.range(-0.4, 0.4), el: rnd.range(e0, e1) * DEG, w: wt * rnd.range(0.85, 1.15), tier: ti }); });
  const wsum = prim.reduce((a, q) => a + q.w, 0);
  for (const q of prim) {
    const r = rTop * Math.pow(1.3 * q.w / wsum, 1 / 2.3);
    const from = q.tier === 2 ? top : trunkNodes[trunkNodes.length - (q.tier === 1 ? 1 : 2) - rnd.int(0, q.tier === 1 ? 1 : 2)];
    limb(from, [Math.cos(q.az) * Math.cos(q.el), Math.sin(q.el), Math.sin(q.az) * Math.cos(q.el)], r, 0, rnd.sign(), q.el, [5.6, 6.4, 7.8][q.tier] * S * rnd.range(0.9, 1.1));
  }
  const scaffoldEnd = sk.n;

  // foliage clouds beyond the limb ends, merged where they crowd
  let clouds = [];
  for (const t of tipsList) {
    const p = sk.P[t.node], out = outOf(p), d = norm([t.dir[0] * 0.6 + out[0] * 0.5, t.dir[1] * 0.5 + 0.28, t.dir[2] * 0.6 + out[2] * 0.5]);
    clouds.push({ c: add(p, mul(d, rnd.range(1.0, 1.7) * S)), r: rnd.range(1.15, 1.7) * S, n: 1 });
  }
  for (let pass = 0; pass < 3; pass++) {
    const merged = [];
    for (const c of clouds) { const m = merged.find((q) => len(sub(q.c, c.c)) < 1.25 * S); if (m) { m.c = lerp(m.c, c.c, 1 / (m.n + 1)); m.r = Math.min(2.1 * S, Math.max(m.r, c.r) * 1.05); m.n++; } else merged.push({ ...c }); }
    clouds = merged;
  }
  // attraction points
  const pts = [], perCloud = Math.round(64 * detail);
  for (const c of clouds) {
    const cnt = Math.round(perCloud * (c.r / (1.6 * S)) ** 2.2);
    for (let i = 0; i < cnt; i++) { let v; do { v = [rnd.range(-1, 1), rnd.range(-1, 1), rnd.range(-1, 1)]; } while (dot(v, v) > 1); pts.push([c.c[0] + v[0] * c.r, Math.max(3.0 * S, c.c[1] + v[1] * c.r * 0.72), c.c[2] + v[2] * c.r]); }
  }
  colonise(sk, pts, { D: 0.4 * S, dk: 0.5 * S, maxNodes: Math.round(5200 * detail), canGrow: (i) => sk.kind[i] === 2 || (sk.kind[i] === 1 && sk.rad[i] < 0.15), bias: [0, 0.05, 0], inertia: 0.3 });

  // organic irregularity for the grown part: wander + droop away from the limb that carries it
  { const root = new Int32Array(sk.n);
    for (let i = 0; i < sk.n; i++) root[i] = sk.kind[i] === 2 ? (sk.kind[sk.par[i]] === 2 ? root[sk.par[i]] : sk.par[i]) : i;
    const orig = sk.P.map((p) => p.slice());
    for (let i = scaffoldEnd; i < sk.n; i++) {
      const p = orig[i], a = orig[root[i]], dh = Math.hypot(p[0] - a[0], p[2] - a[2]), dd = len(sub(p, a)), amp = Math.min(0.3, 0.09 * dd);
      sk.P[i] = [p[0] + amp * perlin3(p[0] * 0.7, p[1] * 0.7, p[2] * 0.7, seed) + 0.1 * perlin3(p[0] * 2.9, p[1] * 2.9, p[2] * 2.9, seed + 3),
        p[1] + amp * perlin3(p[0] * 0.7 + 31, p[1] * 0.7, p[2] * 0.7, seed + 1) + 0.08 * perlin3(p[0] * 2.9, p[1] * 2.9 + 5, p[2] * 2.9, seed + 5) - 0.05 * dh * dh / S,
        p[2] + amp * perlin3(p[0] * 0.7, p[1] * 0.7 + 17, p[2] * 0.7, seed + 2) + 0.1 * perlin3(p[0] * 2.9 + 9, p[1] * 2.9, p[2] * 2.9, seed + 4)];
      const floor = (2.75 + 0.9 * perlin2(p[0] * 0.23 + seed, p[2] * 0.23)) * S; if (sk.P[i][1] < floor) sk.P[i][1] = floor - (floor - sk.P[i][1]) * 0.35;   // an uneven skirt, clear of heads
    }
  }
  // fit to the requested height and spread (gentle anisotropic scale of everything above the bole)
  { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, hy = 0; for (let i = scaffoldEnd; i < sk.n; i++) { const p = sk.P[i]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); hy = Math.max(hy, p[1]); }
    const leafPad = 0.4 * S, dia = (x1 - x0 + z1 - z0) / 2, sx = clamp((SPREAD - 2 * leafPad) / dia, 0.75, 1.3), sy = clamp((H - leafPad - yFork) / (hy - yFork), 0.75, 1.3);
    o.debug && console.log('  oak natural diameter', dia.toFixed(2), 'top', hy.toFixed(2), 'scale', sx.toFixed(2), sy.toFixed(2));
    for (let i = 0; i < sk.n; i++) { const p = sk.P[i], f = smooth(yFork * 0.7, yFork + 1.5, p[1]); sk.P[i] = [p[0] * (1 + (sx - 1) * f), p[1] <= yFork ? p[1] : yFork + (p[1] - yFork) * sy, p[2] * (1 + (sx - 1) * f)]; } }

  const { kids } = assignRadii(sk, 0.01);
  const mesh = new Mesh();

  // roots: buttresses that grip the ground and dive under it
  const nRoots = 6 + (rnd() < 0.5 ? 1 : 0), rootAz = [];
  for (let i = 0; i < nRoots; i++) rootAz.push(rnd() * 0.5 + i * TAU / nRoots + rnd.range(-0.25, 0.25));
  const lobe = (az) => { let s = 0; for (const a of rootAz) { let d = Math.abs(az - a) % TAU; if (d > Math.PI) d = TAU - d; s += Math.pow(Math.max(0, Math.cos(d)), 10); } return s; };
  const burls = []; for (let i = 0; i < 4; i++) { const a = rnd() * TAU, y = rnd.range(0.7, yFork * 0.92), q = trunkAxis(y), rr = rTrunk(y); burls.push([q[0] + Math.cos(a) * rr, y, q[2] + Math.sin(a) * rr, rnd.range(0.22, 0.4), rnd.range(0.12, 0.22)]); }
  const burl = (p, d, r) => { let s = 0; for (const b of burls) { const dx = p[0] + d[0] * r - b[0], dy = p[1] + d[1] * r - b[1], dz = p[2] + d[2] * r - b[2]; s += b[4] * Math.exp(-(dx * dx + dy * dy + dz * dz) / (b[3] * b[3])); } return s; };
  const barkBump = (r, d, p) => (r > 0.1 ? 1 + 0.095 * fbm3(p[0] * 1.2 + d[0] * r * 1.2, p[1] * 0.7, p[2] * 1.2 + d[2] * r * 1.2, { oct: 3, seed }) + 0.03 * perlin3((p[0] + d[0] * r) * 5, p[1] * 1.6, (p[2] + d[2] * r) * 5, seed + 9) : 1);
  for (const az of rootAz) {
    const fork = rnd() < 0.4, reachR = rnd.range(2.3, 3.5) * S * (rBH / 0.7), snake = rnd() * 9, amp = rnd.range(0.1, 0.24);
    const mk = (az2, r0, d0, reach, y0) => {
      const P = [], R = [], n = 9;
      for (let i = 0; i <= n; i++) {
        const t = i / n, d = d0 + (reach - d0) * t, a = az2 + amp * Math.sin(t * 3.4 + snake) * t;
        const y = y0 * Math.pow(1 - t, 2.1) - 0.34 * t * t - 0.06 + 0.035 * Math.sin(t * 9 + snake);
        P.push([Math.cos(a) * d, y, Math.sin(a) * d]); R.push(r0 * Math.pow(1 - t, 1.15) + 0.022);
      }
      emitChain(mesh, P, R, { mat: 'bark', capStart: true, capEnd: true, rf: (j, dir, p) => (1 + 0.55 * Math.abs(dir[1]) * (1 - j / n)) * barkBump(R[j], dir, p) });   // taller than wide near the trunk
      return P;
    };
    const P = mk(az, rnd.range(0.2, 0.3) * (rBH / 0.7), 0.25 * rBH, reachR, rnd.range(0.55, 0.95) * (rBH / 0.7));
    if (fork) { const q = P[4], a2 = Math.atan2(q[2], q[0]); const P2 = [], R2 = []; const sd = rnd.sign(); for (let i = 0; i <= 6; i++) { const t = i / 6, d = Math.hypot(q[0], q[2]) + 1.5 * t * S, a = a2 + sd * (0.12 + 0.35 * t); P2.push([Math.cos(a) * d, q[1] - 0.05 - 0.3 * t * t, Math.sin(a) * d]); R2.push(0.11 * (1 - t) + 0.02); } emitChain(mesh, P2, R2, { mat: 'bark', capStart: true, capEnd: true }); }
  }

  // bark: trunk (fluted toward the roots), limbs, twigs
  skin(mesh, sk, kids, {
    mat: 'bark',
    jagAt: (end, r) => (snapped.has(end) ? Array.from({ length: 16 }, () => (rnd() < 0.2 ? rnd.range(1.2, 2.4) : rnd.range(0, 0.9))) : null),
    rf: (r, d, p) => { const fl = p[1] < 1.6 * (rBH / 0.7) ? 0.34 * Math.exp(-Math.max(0, p[1]) / 0.55) * lobe(Math.atan2(d[2], d[0])) : 0; return barkBump(r, d, p) + (r > 0.5 ? fl + burl(p, d, r) : 0); },
  });

  // foliage
  let cards = 0;
  if (leafAmt > 0) {
    const cand = []; for (let i = scaffoldEnd; i < sk.n; i++) if (sk.rad[i] < 0.03) cand.push(i);
    const sizeAt = (y) => 0.44 + 0.4 * smooth(3.6 * S, 9.5 * S, y);                    // metres (before S): small where a visitor stands close under them
    const wgt = (i) => Math.pow(0.62 / sizeAt(sk.P[i][1]), 1.5);
    const target = Math.min(9000, Math.round(8600 * leafAmt * Math.min(1, detail))), wsum = cand.reduce((a, i) => a + wgt(i), 0);
    const C0 = [0, yFork + (H - yFork) * 0.3, 0];
    for (const i of cand) {
      const p = sk.P[i], par = sk.P[sk.par[i]], g = norm(sub(p, par)), tip = kids[i].length === 0, low = p[1] < 3.7 * S;
      const per = Math.min(4.5, target * wgt(i) / wsum);
      const cnt = Math.floor(per) + (rnd() < per % 1 ? 1 : 0);
      const o3 = norm([p[0] - C0[0], (p[1] - C0[1]) * 0.8, p[2] - C0[2]]);
      // colour comes in patches: low-frequency noise through the crown, sunnier (outer, upper) leaves turn first
      const expo = clamp(0.5 + 0.5 * o3[1] + 0.25 * (Math.hypot(p[0], p[2]) / (SPREAD / 2) - 0.6));
      const base = 128 + 215 * fbm3(p[0] * 0.2, p[1] * 0.2, p[2] * 0.2, { oct: 2, seed: seed + 40 }) + 64 * (expo - 0.5);
      for (let c = 0; c < cnt; c++) {
        const type = rnd(), jit = [rnd.gauss() * 0.45, rnd.gauss() * 0.45, rnd.gauss() * 0.45];
        let nrm = type < 0.45 ? [o3[0] + jit[0], o3[1] + 0.5 + jit[1], o3[2] + jit[2]] : type < 0.8 ? [jit[0], 1 + jit[1] * 0.4, jit[2]] : [rnd.gauss(), rnd.gauss(), rnd.gauss()];
        nrm = norm(nrm);
        let upv = type < 0.8 ? [g[0] + rnd.gauss() * 0.35, g[1] + rnd.gauss() * 0.3 + (tip ? 0.1 : 0.25), g[2] + rnd.gauss() * 0.35] : [rnd.gauss(), rnd.gauss() + 0.5, rnd.gauss()];
        if (low) upv[1] = Math.abs(upv[1]) + 0.35;                                       // the lowest sprigs reach up, not down into the path
        upv = sub(upv, mul(nrm, dot(upv, nrm))); if (len(upv) < 0.05) upv = perp(nrm); upv = norm(upv);
        const rt = cross(upv, nrm), size = sizeAt(p[1]) * rnd.range(0.85, 1.18) * S, b0 = add(lerp(p, par, tip ? 0 : rnd() * 0.9), mul(upv, -0.05 * size));
        const hw = mul(rt, size * 0.5), uu = mul(upv, size), uv = cellUV(rnd.int(0, 2), rnd() < 0.5);
        mesh.quad('leaf', sub(b0, hw), add(b0, hw), add(add(b0, hw), uu), add(sub(b0, hw), uu), { uv, tint: clamp(Math.round(base + rnd.gauss() * 16), 0, 255), noCollide: true });
        cards++;
      }
    }
  }
  let hx = 0, hy = 0; for (const p of sk.P) { hx = Math.max(hx, Math.hypot(p[0], p[2])); hy = Math.max(hy, p[1]); }
  mesh.anchor('canopy', [0, (yFork + hy) / 2, 0], { r: hx, h: hy, cards });
  mesh.stats = { nodes: sk.n, scaffold: scaffoldEnd, clouds: clouds.length, cards, crownR: hx, top: hy };
  return mesh;
}

// ───────────────────────────── dead tree ─────────────────────────────
/**
 * A wind-bent, bark-stripped snag for the cliff top. Origin at the trunk base. Leans and streams toward `wind`.
 * o: seed, height (≈7, top of the highest limb), wind ([x,y,z] the wind blows TOWARD; default +X), mat ('oak_pale').
 * UVs: u along the limb for wood materials, u around for 'bark'. Tint byte 200 (bleached).
 */
export function deadTree(o = {}) {
  const seed = o.seed ?? 3, H = o.height ?? 7, mat = o.mat ?? 'oak_pale', along = mat !== 'bark';
  let wind = o.wind || [1, 0, 0.3]; wind = norm([wind[0], 0, wind[2]]);
  const rnd = RNG(seed * 4409 + 7), sk = new Skel(), S = H / 7, STEP = 0.28 * S, snapped = new Set(), mesh = new Mesh();
  const crossW = cross(UP, wind);
  // trunk: rises, then gives way to the wind in a series of old elbows; snapped where the crown used to be
  let h = norm([wind[0] * 0.1 + rnd.gauss() * 0.03, 1, wind[2] * 0.1 + rnd.gauss() * 0.03]), p = [0, -0.35 * S, 0], c = -1;
  const trunk = [], nT = Math.round(5.6 * S / STEP), r0 = 0.3 * S;
  for (let i = 0; i <= nT; i++) {
    const t = i / nT, r = r0 * (1 + 0.5 * Math.exp(-Math.max(0, p[1]) / (0.4 * S))) * (1 - 0.6 * t);
    c = sk.add(p.slice(), c, r, 0); trunk.push(c);
    const k = 0.012 + 0.075 * t * t;                                                        // bends more the higher (thinner) it gets
    h = norm([h[0] + wind[0] * k + rnd.gauss() * 0.03, h[1] - 0.012 * t, h[2] + wind[2] * k + rnd.gauss() * 0.03]);
    if (i > 2 && rnd() < 0.2) h = rotAbout(h, rotAbout(crossW, wind, rnd.range(-0.7, 0.7)), rnd.range(-15, 11) * DEG);
    p = add(p, mul(h, STEP));
  }
  snapped.add(c);
  // limbs: long on the lee side, stubs to windward; dead twigs survive in the lee
  const limb = (node, dir, r, depth, life) => {
    let d = dir.slice(), q = sk.P[node].slice(), rr = r, cur = node; const steps = Math.max(2, Math.round(life / STEP));
    for (let s = 0; s < steps; s++) {
      if (s > 0 && rnd() < 0.24) d = rotAbout(d, rotAbout(perp(d), d, rnd() * TAU), rnd.range(12, 30) * DEG);
      const lee = 0.1 + 0.12 * (1 - rr / r);
      d = norm([d[0] + wind[0] * lee + rnd.gauss() * 0.05, d[1] + (rr < 0.035 * S ? 0.06 : -0.02) + rnd.gauss() * 0.04, d[2] + wind[2] * lee + rnd.gauss() * 0.05]);
      q = add(q, mul(d, STEP)); rr *= 0.95; cur = sk.add(q.slice(), cur, rr, 1);
      if (rr > 0.014 * S && rnd() < 0.3 && depth < 5) {                                       // a side branch, often broken short
        const side = rotAbout(d, rotAbout(perp(d), d, rnd() * TAU), rnd.range(32, 70) * DEG), brk = rr > 0.04 * S && rnd() < 0.3;
        limb(cur, norm([side[0] + wind[0] * 0.2, side[1] + 0.14, side[2] + wind[2] * 0.2]), rr * rnd.range(0.45, 0.72), depth + 1, brk ? rnd.range(0.3, 0.7) * S : life * rnd.range(0.4, 0.8));
      }
    }
    if (rr > 0.03 * S && rnd() < 0.7) snapped.add(cur);
  };
  // a second prong where the top split: the taller splinter of the old leader
  { const node = trunk[Math.round(nT * 0.8)]; limb(node, norm([wind[0] * 0.25 + rnd.gauss() * 0.1, 1, wind[2] * 0.25 + rnd.gauss() * 0.1]), sk.rad[node] * 0.62, 4, 1.5 * S); }
  const nL = 9;
  for (let i = 0; i < nL; i++) {
    const t = 0.3 + 0.64 * (i + rnd.range(0.15, 0.85)) / nL, node = trunk[Math.min(trunk.length - 2, Math.round(t * nT))], windward = i % 3 === 1;
    const az = (windward ? Math.PI : 0) + rnd.range(-1.2, 1.2), el = rnd.range(6, 48) * DEG;
    const dir = norm(add(add(mul(wind, Math.cos(az) * Math.cos(el)), mul(crossW, Math.sin(az) * Math.cos(el))), [0, Math.sin(el), 0]));
    limb(node, dir, sk.rad[node] * rnd.range(0.4, 0.62), 1, windward ? rnd.range(0.3, 0.9) * S : rnd.range(1.8, 3.6) * S * (1.1 - 0.4 * t));
  }
  { let top = 0; for (const q of sk.P) top = Math.max(top, q[1]); const f = H / top; for (let i = 0; i < sk.n; i++) { sk.P[i] = mul(sk.P[i], f); sk.rad[i] *= Math.sqrt(f); } }   // reach the requested height
  const { kids } = assignRadii(sk, 0.008 * S);
  const jags = (n) => { const a = []; for (let i = 0; i < n; i++) a.push(rnd() < 0.22 ? rnd.range(1.8, 3.6) : rnd.range(0, 1.3)); return a; };
  skin(mesh, sk, kids, {
    mat, along, tint: 200, ring: (r) => ringCount(r * 2.1), solidAbove: 0.07,
    jagAt: (end, r) => (snapped.has(end) && r > 0.02 * S ? jags(24) : null),
    rf: (r, d, q, ang) => (r > 0.04 * S ? 1 + (0.1 * Math.sin(ang * 4 + q[1] * 1.6 / S + seed) + 0.05 * Math.sin(ang * 9 - q[1] * 2.3 / S)) * Math.min(1, r / (0.18 * S)) + 0.13 * fbm3((q[0] + d[0] * r) * 2.4 / S, q[1] * 1.0 / S, (q[2] + d[2] * r) * 2.4 / S, { oct: 3, seed }) : 1),
  });
  // roots clawing the rock
  for (let i = 0; i < 5; i++) {
    const az = i * TAU / 5 + rnd.range(-0.4, 0.4), reach = rnd.range(1.1, 1.9) * S, P = [], R = [], n = 7, sn = rnd() * 9;
    for (let j = 0; j <= n; j++) { const t = j / n, dd = 0.08 * S + reach * t, a = az + 0.3 * Math.sin(t * 3 + sn) * t; P.push([Math.cos(a) * dd, 0.42 * S * Math.pow(1 - t, 2) - 0.2 * S * t * t - 0.05, Math.sin(a) * dd]); R.push(0.13 * S * Math.pow(1 - t, 1.1) + 0.02 * S); }
    emitChain(mesh, P, R, { mat, along, tint: 200, capStart: true, capEnd: true, ring: (r) => ringCount(r * 2.1), rf: (j, d) => 1 + 0.5 * Math.abs(d[1]) * (1 - j / n) });
  }
  return mesh;
}

// ───────────────────────────── ivy ─────────────────────────────
function leafCard(mesh, mat, c, size, tilt, yaw, roll, cell, tint, rnd) {
  const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll), cy = Math.cos(yaw), sy = Math.sin(yaw);
  // card frame before yaw: R = +X, U = (0, cos t, −sin t): the bottom edge stands off the wall, the face looks up and out
  let R = [cr, sr * ct, -sr * st], U = [-sr, cr * ct, -cr * st];
  const yw = (v) => [v[0] * cy + v[2] * sy, v[1], -v[0] * sy + v[2] * cy];
  R = mul(yw(R), size / 2); U = mul(yw(U), size / 2);
  mesh.quad(mat, sub(sub(c, R), U), sub(add(c, R), U), add(add(c, R), U), add(sub(c, R), U), { uv: cellUV(cell, rnd() < 0.5), tint, noCollide: true });
}

/**
 * Ivy on a flat wall. Local frame: the wall is the XY plane at z = 0, leaves face +Z.
 *   climbing (default): rooted around the origin, grows up to y ≈ h within x ∈ [−w/2, w/2].
 *   hang: true — for parapets and ledges: the origin is the TOP edge; a leafy lip sits on it and tendrils of very
 *   unequal length trail down to y ≈ −h.
 * o: w, h, seed, density (default 1), hang.
 */
export function ivy(o = {}) {
  const w = o.w ?? 6, h = o.h ?? 8, seed = o.seed ?? 1, dens = o.density ?? 1, rnd = RNG(seed * 2671 + 5), mesh = new Mesh();
  const ring = (r) => (r > 0.014 ? 5 : r > 0.009 ? 4 : 3);
  const emitStem = (pts3, rad) => emitChain(mesh, pts3, rad, { mat: 'bark', ring, n0: [0, 0, 1], noCollide: true });
  if (o.hang) {
    const n = Math.max(2, Math.round(w * 4.2 * dens));
    for (let i = 0; i < n; i++) {
      const x0 = (rnd() - 0.5) * w, L = h * (0.16 + 0.84 * Math.pow(rnd(), 2.4)), ph = rnd() * 9, sway = rnd.range(0.04, 0.12), slant = rnd.range(-0.12, 0.12);
      const at = (s) => [x0 + slant * s + sway * Math.sin(s * 2.1 + ph) * Math.min(1, s), -s, 0.035 + 0.075 * smooth(0, 0.45, s) + 0.02 * Math.sin(s * 3.3 + ph)];
      const P = [[x0, 0.05, 0.02]], R = [0.008]; for (let s = 0.0; s < L; s += 0.14) { P.push(at(s)); R.push(0.0075 - 0.0035 * (s / L)); } P.push(at(L)); R.push(0.003);
      emitStem(P, R);
      for (let s = 0.02; s < L - 0.06; s += rnd.range(0.2, 0.3)) {
        const last = s > L - 0.45, size = (last ? rnd.range(0.2, 0.27) : rnd.range(0.27, 0.36)), a = at(s), b = at(Math.min(L, s + size)), dx = b[0] - a[0], dy = b[1] - a[1];
        const cen = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + rnd.range(0.0, 0.03)];
        leafCard(mesh, 'ivy', cen, size, rnd.range(-0.12, 0.2), rnd.range(-0.6, 0.6), Math.atan2(-dx, -dy), last ? 3 : 2, clamp(Math.round(120 + 50 * (s / L) + rnd.gauss() * 14), 0, 255), rnd);
      }
    }
    const lip = Math.round(w * 22 * dens);
    for (let i = 0; i < lip; i++) leafCard(mesh, 'ivy', [(rnd() - 0.5) * w, -0.5 * Math.pow(rnd(), 1.6) + 0.1, rnd.range(0.04, 0.16)], rnd.range(0.26, 0.38), rnd.range(0.35, 0.9), rnd.range(-0.5, 0.5), rnd.range(-0.5, 0.5), rnd.int(0, 1), clamp(Math.round(112 + rnd.gauss() * 16), 0, 255), rnd);
    return mesh;
  }
  // envelope: an organic flame shape; the frontier is soft, runners die at random as they leave it
  const prof = (t) => (0.3 + 0.7 * smooth(0, 0.4, t)) * (1 - 0.7 * smooth(0.7, 1.05, t));
  const cxAt = (y) => w * 0.2 * perlin2(y * 0.3 + 40, seed * 0.9) * smooth(0, 0.3, y / h);
  const hwAt = (y) => (w / 2 - Math.abs(cxAt(y))) * prof(y / h) * (0.8 + 0.2 * perlin2(y * 0.55, seed * 1.7));
  const inside = (x, y) => (y > h ? -1 : 1 - Math.abs(x - cxAt(y)) / Math.max(0.05, hwAt(y)));
  const G = 0.11, gw = Math.ceil(w * 1.4 / G) + 2, gh = Math.ceil(h * 1.05 / G) + 2, occ = new Uint8Array(gw * gh);
  const gi = (x, y) => { const ix = Math.floor((x + w * 0.7) / G), iy = Math.floor(y / G); return ix < 0 || iy < 0 || ix >= gw || iy >= gh ? -1 : iy * gw + ix; };
  const oc = (x, y) => { const i = gi(x, y); return i < 0 ? 9 : occ[i]; };
  const N = [], SL = 0.085, scale = clamp(Math.min(w, h) / 6, 0.72, 1.3);            // nodes: [x, y, parent, order, born]
  let agents = [];
  const nMain = clamp(Math.round(1.5 + w * 0.5), 2, 6);
  for (let i = 0; i < nMain; i++) { const f = nMain > 1 ? i / (nMain - 1) - 0.5 : 0, x0 = f * Math.min(w * 0.3, 1.3) + rnd.range(-0.08, 0.08); N.push([x0, 0, -1, 0, 0]); agents.push({ x: x0, y: 0, a: Math.PI / 2 - f * rnd.range(0.5, 1.1), node: N.length - 1, order: 0, life: h * 1.5, id: rnd() * 99, t: 0, cell: -1 }); }
  const maxNodes = Math.round(5200 * (w * h / 48) * Math.sqrt(dens));
  let round = 0;
  while (agents.length && N.length < maxNodes && round < 4000) {
    round++; const next = [];
    for (const A of agents) {
      A.t += 1;
      const la = A.a + 0.6, ra = A.a - 0.6, ol = oc(A.x + Math.cos(la) * 0.26, A.y + Math.sin(la) * 0.26), or = oc(A.x + Math.cos(ra) * 0.26, A.y + Math.sin(ra) * 0.26);
      A.a += 0.3 * perlin2(A.t * 0.1, A.id * 7.3) + rnd.gauss() * 0.06 + (ol > or ? -0.11 : ol < or ? 0.11 : 0) + (Math.PI / 2 - A.a) * (A.order === 0 ? 0.07 : 0.04);
      A.a = clamp(A.a, 0.1, Math.PI - 0.1);                                               // ivy does not turn back down the wall
      let nx = A.x + Math.cos(A.a) * SL, ny = A.y + Math.sin(A.a) * SL;
      const e = inside(nx, ny);
      if (e < 0.15) A.a += (cxAt(ny) > nx ? -1 : 1) * 0.16 * (Math.sin(A.a) > 0 ? 1 : -1) * (A.order === 0 ? 1 : 0.4);
      if (e < -0.12 || (e < 0 && rnd() < 0.15)) continue;                                     // lost beyond the frontier
      const cell = gi(nx, ny);
      if (cell !== A.cell) { if (cell < 0 || occ[cell] >= (A.order === 0 ? 6 : A.order === 1 ? 3 : 2)) { if (A.order > 0 || cell < 0) continue; } else occ[cell]++; A.cell = cell; }
      N.push([nx, ny, A.node, A.order, round]); A.node = N.length - 1; A.x = nx; A.y = ny; A.life -= SL;
      if (A.life <= 0) continue;
      next.push(A);
      const pb = [0.13, 0.095, 0.05, 0][A.order] * Math.sqrt(dens);
      if (rnd() < pb && A.order < 3) {
        const sd = ol > or ? -1 : ol < or ? 1 : rnd.sign(), ord = A.order + 1;
        next.push({ x: nx, y: ny, a: A.a + sd * rnd.range(0.65, 1.35), node: A.node, order: ord, life: [0, rnd.range(1.4, 4.4), rnd.range(0.55, 2.0), rnd.range(0.25, 0.85)][ord] * scale, id: rnd() * 99, t: 0, cell });
      }
    }
    agents = next;
  }
  // subtree length → radius; reach to the farthest tip → how young a stretch is
  const n = N.length, sub2 = new Float64Array(n), reach = new Float64Array(n), kidsN = N.map(() => []);
  for (let i = n - 1; i >= 0; i--) { const pa = N[i][2]; if (pa < 0) continue; kidsN[pa].push(i); const l = Math.hypot(N[i][0] - N[pa][0], N[i][1] - N[pa][1]); sub2[pa] += sub2[i] + l; reach[pa] = Math.max(reach[pa], reach[i] + l); }
  const radOf = (i) => clamp(0.0055 + 0.0026 * Math.sqrt(sub2[i]), 0.0055, 0.022);
  const mainK = N.map((_, i) => { let b = -1; for (const k of kidsN[i]) if (b < 0 || sub2[k] > sub2[b]) b = k; return b; });
  // leaves first (oldest wood first) so we know where stems are hidden: a shingled blanket two or three cards
  // deep over old wood, one over young wood, small pale sprigs toward the frontier, the last hand-span bare
  const LG = 0.2, lw = Math.ceil(w * 1.4 / LG) + 2, lh = Math.ceil(h * 1.1 / LG) + 2, lgrid = new Uint8Array(lw * lh);
  const li = (x, y) => { const ix = Math.floor((x + w * 0.7) / LG), iy = Math.floor(y / LG); return ix < 0 || iy < 0 || ix >= lw || iy >= lh ? -1 : iy * lw + ix; };
  const maxCards = Math.round(3000 * (w * h / 48) * Math.min(1.2, dens)); let cards = 0;
  const order = N.map((_, i) => i).filter((i) => N[i][2] >= 0).sort((a, b) => reach[b] - reach[a]);
  for (const i of order) {
    if (cards >= maxCards) break;
    const q = N[i], pa = N[q[2]], rc = reach[i];
    if (rc < 0.2) continue;                                                                   // the growing tip is bare
    const juv = rc < 0.8, age = clamp((rc - 0.8) / 2.6), cap = juv ? 1 : age > 0.7 ? 3 : age > 0.2 ? 2 : 1;
    if (rnd() > (juv ? 0.5 : 0.95) * Math.min(1, dens)) continue;
    const dx = q[0] - pa[0], dy = q[1] - pa[1], dl = Math.hypot(dx, dy) || 1, sd = rnd.sign(), off = juv ? rnd.range(0.02, 0.09) : rnd.range(0.0, 0.16);
    const cx = q[0] - dy / dl * off * sd + rnd.range(-0.03, 0.03), cy = q[1] + dx / dl * off * sd + rnd.range(-0.05, 0.03), g = li(cx, cy);
    if (g < 0) continue;
    const layer = lgrid[g]; if (layer >= cap || (dens < 1 && layer >= 1 && rnd() > dens)) continue; lgrid[g]++;
    const size = juv ? rnd.range(0.2, 0.28) : rnd.range(0.27, 0.4), tint = clamp(Math.round((juv ? 158 : 124 - 26 * age) + 26 * perlin2(cx * 0.9 + seed, cy * 0.9) + rnd.gauss() * 12), 0, 255);
    leafCard(mesh, 'ivy', [cx, Math.max(size * 0.3, cy), 0.035 + 0.03 * layer + rnd.range(0, 0.03)], size, rnd.range(0.14, 0.55), rnd.range(-0.45, 0.45), juv ? Math.atan2(-dx, dy) + rnd.range(-0.3, 0.3) : rnd.range(-0.55, 0.55), juv ? 3 : rnd() < 0.7 ? 0 : 1, tint, rnd);
    cards++;
  }
  // stems: every runner, except thin ones buried under the blanket
  for (let i = 0; i < n; i++) {
    const pa = N[i][2]; if (pa >= 0 && mainK[pa] === i) continue;                              // chains start at roots and at side shoots
    let P = [], R = [];
    const flush = () => { if (P.length >= 2) { R[R.length - 1] *= 0.6; emitStem(P, R); } P = []; R = []; };
    if (pa >= 0) { P.push([N[pa][0], N[pa][1], radOf(pa) * 0.6 + 0.004]); R.push(radOf(i)); }
    for (let k = i, c = 0; k >= 0; k = mainK[k], c++) {
      const r = radOf(k), g = li(N[k][0], N[k][1]), buried = r < 0.009 && g >= 0 && lgrid[g] >= (r < 0.006 ? 1 : 2);
      if (buried) { flush(); continue; }
      if (c % (r > 0.012 ? 2 : r > 0.008 ? 3 : 4) === 0 || mainK[k] < 0 || !P.length) { P.push([N[k][0], N[k][1], r * 0.9 + 0.004 + 0.004 * perlin2(N[k][0] * 3, N[k][1] * 3 + seed)]); R.push(r); }
    }
    flush();
  }
  mesh.stats = { nodes: n, cards };
  return mesh;
}

// ───────────────────────────── grass, hedge, fallen leaves ─────────────────────────────
/**
 * One clump of long grass / weeds: 3–5 crossed 'grasscard' quads. Origin at the root, on y = 0.
 * o: seed, h (0.35–0.6), w (≈ h), cards, kind (atlas cell 0 tall with ears · 1 dense green · 2 dry straw · 3 plantain weeds), tint.
 */
export function grassTuft(o = {}) {
  const rnd = RNG((o.seed ?? 1) * 911 + 3), kind = o.kind ?? rnd.int(0, 3), hgt = o.h ?? rnd.range(0.35, 0.6), wid = o.w ?? hgt * rnd.range(0.95, 1.25);
  const n = o.cards ?? rnd.int(3, 5), tint = o.tint ?? clamp(Math.round(128 + rnd.gauss() * 28), 0, 255), mesh = new Mesh(), a0 = rnd() * Math.PI;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI + rnd.range(-0.2, 0.2), c = Math.cos(a), s = Math.sin(a), off = rnd.range(-0.07, 0.07) * wid, lean = rnd.range(-0.2, 0.2) * hgt, hw = wid / 2 * rnd.range(0.85, 1.1);
    const bx = -s * off, bz = c * off, tx = -s * (off + lean), tz = c * (off + lean), cell = i === 0 || rnd() < 0.6 ? kind : rnd.int(0, 2);
    mesh.quad('grasscard', [bx - c * hw, -0.03, bz - s * hw], [bx + c * hw, -0.03, bz + s * hw], [tx + c * hw, hgt, tz + s * hw], [tx - c * hw, hgt, tz - s * hw], { uv: cellUV(cell, rnd() < 0.5), tint, noCollide: true });
  }
  return mesh;
}

/**
 * Tufts scattered in a w × d rectangle centred on the origin (y = 0), in loose drifts. o: w, d, count, seed, hMin, hMax, kinds,
 * skip(x, z) → true to leave out a tuft (local coordinates; the others stay exactly where they were).
 */
export function grassPatch(o = {}) {
  const w = o.w ?? 4, d = o.d ?? 2, count = o.count ?? 30, rnd = RNG((o.seed ?? 1) * 577 + 11), mesh = new Mesh(), kinds = o.kinds || [0, 1, 1, 2, 3];
  const cl = []; for (let i = 0; i < Math.max(2, Math.round(count / 7)); i++) cl.push([rnd.range(-w / 2, w / 2), rnd.range(-d / 2, d / 2), rnd.pick(kinds)]);
  for (let i = 0; i < count; i++) {
    let x, z, kind;
    if (rnd() < 0.68) { const c = rnd.pick(cl); x = c[0] + rnd.gauss() * 0.45; z = c[1] + rnd.gauss() * 0.45; kind = rnd() < 0.75 ? c[2] : rnd.pick(kinds); } else { x = rnd.range(-w / 2, w / 2); z = rnd.range(-d / 2, d / 2); kind = rnd.pick(kinds); }
    if (Math.abs(x) > w / 2 || Math.abs(z) > d / 2) continue;
    const h = rnd.range(o.hMin ?? 0.25, o.hMax ?? 0.6) * (kind === 3 ? 0.75 : 1);
    const tint = clamp(Math.round(128 + 40 * perlin2(x * 0.5, z * 0.5 + 3) + rnd.gauss() * 16), 0, 255);
    if (o.skip && o.skip(x, z)) continue;   // (after every draw from rnd, so the tufts that stay are the same as without it)
    const t = grassTuft({ seed: i * 31 + (o.seed ?? 1) * 7, kind, h, tint });
    for (const p of t.parts.values()) for (let k = 0; k < p.n * 3; k++) { p.P[k * 3] += x; p.P[k * 3 + 2] += z; }
    mesh.add(t);
  }
  return mesh;
}

/**
 * Clipped box hedge. Origin at the centre of its footprint, y = 0 at the ground; spans x ±w/2, z ±d/2, y 0..h.
 * A closed, slightly lumpy core carrying an opaque small-leaf texture (material 'ivy_hedge', box-mapped, 1 m tile),
 * with small 'ivy' sprig cards standing proud of it — thickest along the top edges — so the outline is leaf, not box.
 * o: w, h, d, seed, density (card density, default 1), coreMat (default 'ivy_hedge'; pass 'grass' to avoid the extra material).
 */
export function hedge(o = {}) {
  const w = o.w ?? 4, h = o.h ?? 1, d = o.d ?? 0.8, seed = o.seed ?? 1, dens = o.density ?? 1, rnd = RNG(seed * 3301 + 9), mesh = new Mesh();
  const inset = 0.05, rr = Math.min(0.14, d * 0.25, h * 0.25), lo = [-w / 2 + inset, 0, -d / 2 + inset], hi = [w / 2 - inset, h - inset, d / 2 - inset];
  const lump = (p) => 0.04 * fbm3(p[0] * 1.9 + seed, p[1] * 1.9, p[2] * 1.9, { oct: 3 }) + 0.025 * perlin3(p[0] * 0.6, 3 + seed, p[2] * 0.6);
  const shape = (p) => {
    if (p[1] < 0.02) return [p[0], -0.03, p[2]];
    const q = [clamp(p[0], lo[0] + rr, hi[0] - rr), Math.min(p[1], hi[1] - rr), clamp(p[2], lo[2] + rr, hi[2] - rr)], dv = sub(p, q), l = len(dv);
    if (l < 1e-6) return p;
    return add(q, mul(dv, (rr + lump(p)) / l));
  };
  mesh.add(new Mesh().box(o.coreMat || 'ivy_hedge', lo, hi).subdivide(0.2).deform(shape));
  const card = (p0, nrm, proud) => {
    const p = shape([p0[0] - nrm[0] * inset, Math.max(0.04, p0[1] - nrm[1] * inset), p0[2] - nrm[2] * inset]);
    const nn = norm([nrm[0] + rnd.gauss() * 0.45, nrm[1] + rnd.gauss() * 0.45 + 0.2, nrm[2] + rnd.gauss() * 0.45]);
    let up = [rnd.gauss() * 0.5, 1, rnd.gauss() * 0.5]; up = sub(up, mul(nn, dot(up, nn))); up = len(up) < 0.1 ? perp(nn) : norm(up); up = rotAbout(up, nn, rnd.range(-1.3, 1.3));
    const rt = cross(up, nn), size = rnd.range(0.085, 0.14), c = add(p, mul(nrm, proud * rnd.range(0.3, 1))), R = mul(rt, size / 2), U = mul(up, size / 2);   // small enough that the ivy leaves read as box leaves
    mesh.quad('ivy', sub(sub(c, R), U), sub(add(c, R), U), add(add(c, R), U), add(sub(c, R), U), { uv: cellUV(0, rnd() < 0.5), tint: clamp(Math.round(128 + 30 * perlin2(p[0] * 1.3 + seed, p[2] * 1.3 + p[1]) + rnd.gauss() * 14), 0, 255), noCollide: true });
  };
  const faces = [[w, h, (u, v) => [[(u - 0.5) * w, v * h, d / 2], [0, 0, 1]]], [w, h, (u, v) => [[(u - 0.5) * w, v * h, -d / 2], [0, 0, -1]]], [d, h, (u, v) => [[w / 2, v * h, (u - 0.5) * d], [1, 0, 0]]], [d, h, (u, v) => [[-w / 2, v * h, (u - 0.5) * d], [-1, 0, 0]]], [w, d, (u, v) => [[(u - 0.5) * w, h, (v - 0.5) * d], [0, 1, 0]]]];
  faces.forEach(([a, b, f], fi) => {
    for (let i = 0, n = Math.round(a * b * 30 * dens); i < n; i++) { const [p0, nrm] = f(rnd(), rnd()); card(p0, nrm, 0.03); }                 // scattered sprigs on the faces
    if (fi < 4) for (let i = 0, n = Math.round(a * 42 * dens); i < n; i++) { const [p0, nrm] = f(rnd(), 1 - 0.09 * rnd() * rnd()); card(p0, norm([nrm[0], 0.8, nrm[2]]), 0.04); }   // the top arris, where the shears miss
  });
  return mesh;
}

/**
 * Single oak leaves lying on the ground in a w × d rectangle centred on the origin (y ≈ 0.01).
 * o: w, d, count, seed, size [min, max] metres (default 0.09–0.15), drift 0..1 (pile toward the −Z edge, e.g. against a wall),
 *    tint [min, max] (default 120–255: gold to brown).
 */
export function fallenLeaves(o = {}) {
  const w = o.w ?? 4, d = o.d ?? 4, count = o.count ?? 200, rnd = RNG((o.seed ?? 1) * 1213 + 17), mesh = new Mesh(), sz = o.size || [0.09, 0.15], tr = o.tint || [120, 255], drift = o.drift ?? 0;
  const uv0 = cellUV(3), uv1 = cellUV(3, true);
  for (let i = 0; i < count; i++) {
    const x = rnd.range(-w / 2, w / 2), z = -d / 2 + d * Math.pow(rnd(), 1 + 2.2 * drift), s = rnd.range(sz[0], sz[1]), yaw = rnd() * TAU, c = Math.cos(yaw), sn = Math.sin(yaw);
    const tiltA = rnd.range(-0.22, 0.22), tiltB = rnd.range(-0.22, 0.22), y = 0.01 + rnd() * 0.012 + drift * 0.03 * Math.max(0, 1 - (z + d / 2) / (d * 0.3));
    const R = [c * s / 2, tiltA * s / 2, sn * s / 2], U = [-sn * s / 2, tiltB * s / 2, c * s / 2], p = [x, y + Math.abs(tiltA) * s / 2 + Math.abs(tiltB) * s / 2, z];
    mesh.quad('leaf', sub(sub(p, R), U), sub(add(p, R), U), add(add(p, R), U), add(sub(p, R), U), { uv: rnd() < 0.5 ? uv0 : uv1, tint: Math.round(rnd.range(tr[0], tr[1])), noCollide: true, noShadow: true });
  }
  return mesh;
}
