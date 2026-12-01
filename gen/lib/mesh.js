// Triangle-soup mesh builder. Generators only emit positions (+ optional own UVs);
// subdivision, normals, box-mapped UVs and welding happen later in finalize.js.
//
// Conventions
//   · metres, Y up, right-handed. Triangles are counter-clockwise seen from outside.
//   · sweep / lathe profiles are [x,y] lists with the SOLID ON THE LEFT of the drawing direction
//     (i.e. counter-clockwise around the material). For lathe: x = radius, y = height, drawn bottom→top.
//   · UVs, when a generator supplies them, are in metres; the material decides the tile size.
import { ShapeUtils, Vector2 } from 'three';
import { RNG, det3, cross, sub, dot, xf, xfDir, norm } from './math.js';

export const F_UV = 1, F_NOCOL = 2, F_NOSHADOW = 4, F_NOBAKE = 8, F_COLONLY = 16;
const trng = RNG(90210);

export class Part {
  constructor(cap = 64) {
    this.n = 0; this.cap = cap;
    this.P = new Float32Array(cap * 9); this.U = new Float32Array(cap * 6);
    this.G = new Uint32Array(cap); this.F = new Uint8Array(cap); this.C = new Uint8Array(cap); this.K = new Uint8Array(cap);
  }
  grow(need) {
    if (this.n + need <= this.cap) return;
    let c = this.cap; while (c < this.n + need) c *= 2;
    const re = (old, A, k) => { const a = new A(c * k); a.set(old.subarray(0, this.n * k)); return a; };
    this.P = re(this.P, Float32Array, 9); this.U = re(this.U, Float32Array, 6); this.G = re(this.G, Uint32Array, 1);
    this.F = re(this.F, Uint8Array, 1); this.C = re(this.C, Uint8Array, 1); this.K = re(this.K, Uint8Array, 1); this.cap = c;
  }
}

/** Target cell size for pre-gridded faces. finalize() then only bisects edges longer than 1.5 × the material's tess. */
export const GRID = 0.9;
export const cdiv = (len) => Math.max(1, Math.ceil(len / GRID - 1e-6));
const polyArea = (pts) => { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
export const ccw = (pts) => (polyArea(pts) < 0 ? pts.slice().reverse() : pts);
export const cw = (pts) => (polyArea(pts) > 0 ? pts.slice().reverse() : pts);

export function triangulate(outer, holes = []) {
  const all = outer.concat(...holes);
  const faces = ShapeUtils.triangulateShape(outer.map((p) => new Vector2(p[0], p[1])), holes.map((h) => h.map((p) => new Vector2(p[0], p[1]))));
  const out = [];
  for (const f of faces) {
    const a = all[f[0]], b = all[f[1]], c = all[f[2]];
    const s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(s) < 1e-12) continue;
    out.push(s > 0 ? [f[0], f[1], f[2]] : [f[0], f[2], f[1]]);
  }
  return { pts: all, faces: out };
}

export class Mesh {
  constructor() { this.parts = new Map(); this.gseq = 0; this.anchors = []; }
  /** Attach a named point that survives add()/transform(): fires, candles, banners, labels… a.p is a position, a.dir an optional direction, a.s a size. */
  anchor(type, p, data = {}) { this.anchors.push({ type, p, s: 1, ...data }); return this; }
  part(mat) { let p = this.parts.get(mat); if (!p) { p = new Part(); this.parts.set(mat, p); } return p; }
  /** Allocate a smoothing-group id to share between several primitives (pass as o.group). */
  group() { return ++this.gseq; }
  get triCount() { let n = 0; for (const p of this.parts.values()) n += p.n; return n; }

  /** Resolve per-primitive options: smoothing group, flags, crease angle (deg), tint byte. */
  _o(o) {
    let f = o.flags | 0;
    if (o.noCollide) f |= F_NOCOL; if (o.noShadow) f |= F_NOSHADOW; if (o.noBake) f |= F_NOBAKE; if (o.colOnly) f |= F_COLONLY | F_NOSHADOW | F_NOBAKE;
    const k = o.tint === undefined ? 128 : o.tint === 'rand' ? Math.floor(trng() * 256) : o.tint;
    return { g: o.group ?? ++this.gseq, f, cr: o.crease ?? 40, k };
  }
  _t(p, a, b, c, ua, ub, uc, st) {
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], fx = c[0] - a[0], fy = c[1] - a[1], fz = c[2] - a[2];
    const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
    if (nx * nx + ny * ny + nz * nz < 1e-16) return;
    p.grow(1); const i = p.n++, P = p.P, o = i * 9;
    P[o] = a[0]; P[o + 1] = a[1]; P[o + 2] = a[2]; P[o + 3] = b[0]; P[o + 4] = b[1]; P[o + 5] = b[2]; P[o + 6] = c[0]; P[o + 7] = c[1]; P[o + 8] = c[2];
    if (ua) { const U = p.U, q = i * 6; U[q] = ua[0]; U[q + 1] = ua[1]; U[q + 2] = ub[0]; U[q + 3] = ub[1]; U[q + 4] = uc[0]; U[q + 5] = uc[1]; }
    p.G[i] = st.g; p.F[i] = st.f | (ua ? F_UV : 0); p.C[i] = st.cr; p.K[i] = st.k;
  }
  _q(p, a, b, c, d, ua, ub, uc, ud, st) { this._t(p, a, b, c, ua, ub, uc, st); this._t(p, a, c, d, ua, uc, ud, st); }

  /** Bilinear nu × nv grid over the quad a,b,c,d (optional corner UVs). Used so big flat faces arrive pre-tessellated. */
  _gq(p, a, b, c, d, ua, ub, uc, ud, st, nu, nv) {
    if (nu <= 1 && nv <= 1) return this._q(p, a, b, c, d, ua, ub, uc, ud, st);
    const P = (u, v) => [(a[0] * (1 - u) + b[0] * u) * (1 - v) + (d[0] * (1 - u) + c[0] * u) * v, (a[1] * (1 - u) + b[1] * u) * (1 - v) + (d[1] * (1 - u) + c[1] * u) * v, (a[2] * (1 - u) + b[2] * u) * (1 - v) + (d[2] * (1 - u) + c[2] * u) * v];
    const Q = ua ? (u, v) => [(ua[0] * (1 - u) + ub[0] * u) * (1 - v) + (ud[0] * (1 - u) + uc[0] * u) * v, (ua[1] * (1 - u) + ub[1] * u) * (1 - v) + (ud[1] * (1 - u) + uc[1] * u) * v] : () => null;
    let row = [], uvr = [];
    for (let i = 0; i <= nu; i++) { row.push(P(i / nu, 0)); uvr.push(Q(i / nu, 0)); }
    for (let j = 1; j <= nv; j++) {
      const nr = [], nq = [];
      for (let i = 0; i <= nu; i++) { nr.push(P(i / nu, j / nv)); nq.push(Q(i / nu, j / nv)); }
      for (let i = 0; i < nu; i++) {
        if ((i + j) & 1) this._q(p, row[i], row[i + 1], nr[i + 1], nr[i], uvr[i], uvr[i + 1], nq[i + 1], nq[i], st);
        else { this._t(p, row[i], row[i + 1], nr[i], uvr[i], uvr[i + 1], nq[i], st); this._t(p, row[i + 1], nr[i + 1], nr[i], uvr[i + 1], nq[i + 1], nq[i], st); }
      }
      row = nr; uvr = nq;
    }
  }
  tri(mat, a, b, c, o = {}) { const u = o.uv; this._t(this.part(mat), a, b, c, u && u[0], u && u[1], u && u[2], this._o(o)); return this; }
  /** a,b,c,d counter-clockwise seen from outside. o.uv = [ua,ub,uc,ud] in metres (else box-mapped). */
  quad(mat, a, b, c, d, o = {}) {
    const u = o.uv, lab = dist3(a, b), ldc = dist3(d, c), lbc = dist3(b, c), lad = dist3(a, d);
    const para = o.grid !== false && Math.abs(lab - ldc) < 0.02 * (lab + ldc) && Math.abs(lbc - lad) < 0.02 * (lbc + lad);
    this._gq(this.part(mat), a, b, c, d, u && u[0], u && u[1], u && u[2], u && u[3], this._o(o), para ? cdiv(lab) : 1, para ? cdiv(lbc) : 1);
    return this;
  }

  /**
   * Axis-aligned box from corner a to corner b.
   * o.skip: string of faces to omit — x X y Y z Z = −x +x −y +y −z +z.   o.ch: chamfer width on every edge.
   */
  box(mat, a, b, o = {}) {
    const p = this.part(mat), st = this._o(o), sk = o.skip || '', c = o.ch || 0;
    const [x0, y0, z0] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])];
    const [x1, y1, z1] = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
    const q = (A, B, C, D) => this._gq(p, A, B, C, D, null, null, null, null, st, cdiv(dist3(A, B)), cdiv(dist3(B, C)));
    if (!c) {
      if (!sk.includes('x')) q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
      if (!sk.includes('X')) q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
      if (!sk.includes('y')) q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
      if (!sk.includes('Y')) q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
      if (!sk.includes('z')) q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
      if (!sk.includes('Z')) q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
      return this;
    }
    // Chamfered: 6 inset faces, 12 edge strips, 8 corner triangles.
    const X = [x0, x0 + c, x1 - c, x1], Y = [y0, y0 + c, y1 - c, y1], Z = [z0, z0 + c, z1 - c, z1];
    const P = (i, j, k) => [X[i], Y[j], Z[k]];
    if (!sk.includes('x')) q(P(0, 1, 1), P(0, 1, 2), P(0, 2, 2), P(0, 2, 1));
    if (!sk.includes('X')) q(P(3, 1, 2), P(3, 1, 1), P(3, 2, 1), P(3, 2, 2));
    if (!sk.includes('y')) q(P(1, 0, 1), P(2, 0, 1), P(2, 0, 2), P(1, 0, 2));
    if (!sk.includes('Y')) q(P(1, 3, 2), P(2, 3, 2), P(2, 3, 1), P(1, 3, 1));
    if (!sk.includes('z')) q(P(2, 1, 0), P(1, 1, 0), P(1, 2, 0), P(2, 2, 0));
    if (!sk.includes('Z')) q(P(1, 1, 3), P(2, 1, 3), P(2, 2, 3), P(1, 2, 3));
    // edges parallel to Y
    q(P(0, 1, 2), P(1, 1, 3), P(1, 2, 3), P(0, 2, 2)); q(P(2, 1, 3), P(3, 1, 2), P(3, 2, 2), P(2, 2, 3));
    q(P(3, 1, 1), P(2, 1, 0), P(2, 2, 0), P(3, 2, 1)); q(P(1, 1, 0), P(0, 1, 1), P(0, 2, 1), P(1, 2, 0));
    // edges parallel to X (top then bottom)
    q(P(1, 2, 3), P(2, 2, 3), P(2, 3, 2), P(1, 3, 2)); q(P(2, 2, 0), P(1, 2, 0), P(1, 3, 1), P(2, 3, 1));
    q(P(2, 1, 3), P(1, 1, 3), P(1, 0, 2), P(2, 0, 2)); q(P(1, 1, 0), P(2, 1, 0), P(2, 0, 1), P(1, 0, 1));
    // edges parallel to Z (top then bottom)
    q(P(0, 2, 2), P(1, 3, 2), P(1, 3, 1), P(0, 2, 1)); q(P(2, 3, 2), P(3, 2, 2), P(3, 2, 1), P(2, 3, 1));
    q(P(1, 0, 2), P(0, 1, 2), P(0, 1, 1), P(1, 0, 1)); q(P(3, 1, 2), P(2, 0, 2), P(2, 0, 1), P(3, 1, 1));
    const t = (A, B, C) => this._t(p, A, B, C, null, null, null, st);
    t(P(0, 2, 2), P(1, 2, 3), P(1, 3, 2)); t(P(2, 2, 3), P(3, 2, 2), P(2, 3, 2)); t(P(3, 2, 1), P(2, 2, 0), P(2, 3, 1)); t(P(1, 2, 0), P(0, 2, 1), P(1, 3, 1));
    t(P(1, 1, 3), P(0, 1, 2), P(1, 0, 2)); t(P(3, 1, 2), P(2, 1, 3), P(2, 0, 2)); t(P(2, 1, 0), P(3, 1, 1), P(2, 0, 1)); t(P(0, 1, 1), P(1, 1, 0), P(1, 0, 1));
    return this;
  }

  /**
   * Parametric surface. f(u,v) → [x,y,z] for u,v in 0..1. Front face is ∂u × ∂v.
   * o.uvf(u,v) → [U,V] metres (else box-mapped); o.flip.
   */
  grid(mat, nu, nv, f, o = {}) {
    const p = this.part(mat), st = this._o(o), pts = [], uvs = o.uvf ? [] : null;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pts.push(f(i / nu, j / nv)); if (uvs) uvs.push(o.uvf(i / nu, j / nv)); }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const A = j * w + i, B = A + 1, C = B + w, D = A + w;
      if (o.flip) this._q(p, pts[D], pts[C], pts[B], pts[A], uvs && uvs[D], uvs && uvs[C], uvs && uvs[B], uvs && uvs[A], st);
      else this._q(p, pts[A], pts[B], pts[C], pts[D], uvs && uvs[A], uvs && uvs[B], uvs && uvs[C], uvs && uvs[D], st);
    }
    return this;
  }

  /**
   * Sweep a 2-D profile along frames. Frame = {p:[x,y,z], n:[..], b:[..], u?}: a profile point (x,y) lands at p + n·x + b·y.
   * n and b need not be unit length (mitres stretch n). Winding is fixed automatically from frame handedness.
   * o.closed: profile is a loop · o.loop: path is a loop · o.caps: close both ends of the sweep ·
   * o.uv:'box' to box-map instead of path/profile UVs · o.us/o.vs UV scale · o.v0 offset · o.swapUV.
   * Default UVs: u = distance along the path, v = distance along the profile (metres).
   */
  sweep(mat, prof, frames, o = {}) {
    const p = this.part(mat), st = this._o(o);
    if (o.closed && polyArea(prof) < 0) prof = prof.slice().reverse();   // closed profiles are always taken counter-clockwise
    const np = prof.length;
    if (np < 2 || frames.length < 2) return this;
    // long straight runs are cut into GRID-sized pieces so no long slivers reach the subdivider
    if (o.dense !== false) {
      const F = [], n0 = frames.length, m0 = o.loop ? n0 : n0 - 1;
      for (let j = 0; j < m0; j++) {
        const a = frames[j], b = frames[(j + 1) % n0], d = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]), k = d > GRID * 1.3 ? cdiv(d) : 1;
        F.push(a);
        for (let q = 1; q < k; q++) { const t = q / k, L = (x, y) => [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]; F.push({ p: L(a.p, b.p), n: L(a.n, b.n), b: L(a.b, b.b), u: a.u !== undefined && b.u !== undefined && j + 1 < n0 ? a.u + (b.u - a.u) * t : undefined }); }
      }
      if (!o.loop) F.push(frames[n0 - 1]);
      frames = F;
    }
    const nf = frames.length;
    const segP = o.closed ? np : np - 1, segF = o.loop ? nf : nf - 1;
    const own = o.uv !== 'box', us = o.us ?? 1, vs = o.vs ?? 1;
    const V = [o.v0 ?? 0]; for (let k = 1; k <= segP; k++) { const a = prof[k - 1], b = prof[k % np]; V.push(V[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]) * vs); }
    const Uc = [frames[0].u ?? 0];
    for (let j = 1; j <= segF; j++) {
      const f0 = frames[j - 1], f1 = frames[j % nf];
      Uc.push(f1.u !== undefined && j < nf ? f1.u : Uc[j - 1] + Math.hypot(f1.p[0] - f0.p[0], f1.p[1] - f0.p[1], f1.p[2] - f0.p[2]));
    }
    const pts = frames.map((fr) => prof.map((q) => [
      fr.p[0] + fr.n[0] * q[0] + fr.b[0] * q[1], fr.p[1] + fr.n[1] * q[0] + fr.b[1] * q[1], fr.p[2] + fr.n[2] * q[0] + fr.b[2] * q[1]]));
    // handedness: (n × b)·t > 0 means the default winding faces outward
    let tdir = null;
    for (let j = 0; j < segF && !tdir; j++) { const d = sub(frames[(j + 1) % nf].p, frames[j].p); if (dot(d, d) > 1e-12) tdir = d; }
    if (!tdir) { // pure rotation (lathe): use motion of an off-axis profile point
      let far = 0; for (let k = 1; k < np; k++) if (Math.abs(prof[k][0]) > Math.abs(prof[far][0])) far = k;
      tdir = sub(pts[1][far], pts[0][far]); if (prof[far][0] < 0) tdir = [-tdir[0], -tdir[1], -tdir[2]];
    }
    let flip = dot(cross(frames[0].n, frames[0].b), tdir) < 0; if (o.flip) flip = !flip;
    for (let j = 0; j < segF; j++) {
      const j1 = (j + 1) % nf;
      for (let k = 0; k < segP; k++) {
        const k1 = (k + 1) % np;
        const A = pts[j][k], B = pts[j][k1], C = pts[j1][k1], D = pts[j1][k];
        const uvq = (jj, kk) => (o.swapUV ? [V[kk], Uc[jj] * us] : [Uc[jj] * us, V[kk]]);
        const ua = own && uvq(j, k), ub = own && uvq(j, k + 1), uc = own && uvq(j + 1, k + 1), ud = own && uvq(j + 1, k);
        if (flip) this._q(p, D, C, B, A, ud, uc, ub, ua, st); else this._q(p, A, B, C, D, ua, ub, uc, ud, st);
      }
    }
    if (o.caps && !o.loop) {   // open profiles are closed by the chord from their last point back to the first
      const tr = triangulate(prof); const cs = this._o({ ...o, group: undefined });
      const idx = (i) => i;
      for (const f of tr.faces) {
        const a = idx(f[0]), b = idx(f[1]), c = idx(f[2]);
        // start cap faces against the path, end cap along it
        if (flip) { this._t(p, pts[0][a], pts[0][b], pts[0][c], null, null, null, cs); this._t(p, pts[nf - 1][a], pts[nf - 1][c], pts[nf - 1][b], null, null, null, cs); }
        else { this._t(p, pts[0][a], pts[0][c], pts[0][b], null, null, null, cs); this._t(p, pts[nf - 1][a], pts[nf - 1][b], pts[nf - 1][c], null, null, null, cs); }
      }
    }
    return this;
  }

  /**
   * Revolve [r,y] profile (bottom→top, outside at +r) about the Y axis. o.seg, o.a0, o.a1, o.uvR (radius used for the around-axis UV).
   * UVs: u runs ALONG THE AXIS (profile length), v around — so "u = along the member" holds for shafts as it does for sweeps.
   */
  lathe(mat, prof, o = {}) {
    const n = o.seg ?? 24, a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2;
    let rr = o.uvR; if (rr === undefined) { rr = 0; for (const q of prof) rr = Math.max(rr, q[0]); }
    const frames = [];
    for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; frames.push({ p: [0, 0, 0], n: [Math.cos(t), 0, Math.sin(t)], b: [0, 1, 0], u: t * rr }); }
    return this.sweep(mat, prof, frames, { swapUV: true, ...o });
  }

  /**
   * Skin a sequence of rings (each an array of [x,y,z], same count). o.closed (rings are loops, default true),
   * o.capStart / o.capEnd (fan caps), o.uvf(j,k) → [U,V].
   */
  loft(mat, rings, o = {}) {
    const p = this.part(mat), st = this._o(o), closed = o.closed !== false;
    const nr = rings.length, np = rings[0].length, segP = closed ? np : np - 1;
    const cen = (r) => { const c = [0, 0, 0]; for (const q of r) { c[0] += q[0]; c[1] += q[1]; c[2] += q[2]; } return [c[0] / r.length, c[1] / r.length, c[2] / r.length]; };
    // orientation: ring's Newell normal vs. direction of travel
    let flip = false;
    if (closed) {
      const r = rings[0], nn = [0, 0, 0];
      for (let k = 0; k < np; k++) { const a = r[k], b = r[(k + 1) % np]; nn[0] += (a[1] - b[1]) * (a[2] + b[2]); nn[1] += (a[2] - b[2]) * (a[0] + b[0]); nn[2] += (a[0] - b[0]) * (a[1] + b[1]); }
      let d = null; for (let j = 1; j < nr && !d; j++) { const v = sub(cen(rings[j]), cen(r)); if (dot(v, v) > 1e-12) d = v; }
      if (d) flip = dot(nn, d) < 0;
    }
    if (o.flip) flip = !flip;
    let uv = null;
    if (o.uvf) uv = (j, k) => o.uvf(j, k);
    else if (o.uv !== 'box') {
      const V = [0]; for (let j = 1; j < nr; j++) V.push(V[j - 1] + dist3(cen(rings[j]), cen(rings[j - 1])));
      const Us = rings.map((r) => { const u = [0]; for (let k = 1; k <= segP; k++) u.push(u[k - 1] + dist3(r[k % np], r[k - 1])); return u; });
      const umax = Math.max(...Us.map((u) => u[segP]));
      uv = (j, k) => [Us[j][segP] > 1e-9 ? Us[j][k] / Us[j][segP] * umax : 0, V[j]];
    }
    for (let j = 0; j < nr - 1; j++) for (let k = 0; k < segP; k++) {
      const k1 = (k + 1) % np, A = rings[j][k], B = rings[j][k1], C = rings[j + 1][k1], D = rings[j + 1][k];
      const ua = uv && uv(j, k), ub = uv && uv(j, k + 1), uc = uv && uv(j + 1, k + 1), ud = uv && uv(j + 1, k);
      if (flip) this._q(p, D, C, B, A, ud, uc, ub, ua, st); else this._q(p, A, B, C, D, ua, ub, uc, ud, st);
    }
    const cap = (r, front) => {
      const c = cen(r), cs = this._o({ ...o, group: undefined });
      for (let k = 0; k < np; k++) { const a = r[k], b = r[(k + 1) % np]; if (front) this._t(p, c, a, b, null, null, null, cs); else this._t(p, c, b, a, null, null, null, cs); }
    };
    if (o.capStart) cap(rings[0], flip); if (o.capEnd) cap(rings[nr - 1], !flip);
    return this;
  }

  /**
   * Extrude a polygon (with holes) lying in local XY from z0 to z1. Front (+z) at z1, back at z0.
   * o.front/back/side/holeSide (default true) · o.matSide / o.matHole (other materials for the walls) ·
   * o.holesBack: alternative hole outlines at z0 (same point counts) for splayed reveals.
   */
  extrude(mat, outer, holes, z0, z1, o = {}) {
    outer = ccw(outer); holes = (holes || []).map(cw);
    const hb = o.holesBack ? o.holesBack.map(cw) : holes;
    const st = this._o(o), p = this.part(mat);
    const at = (q, z) => [q[0], q[1], z];
    if (o.front !== false) { const s2 = this._o({ ...o, group: undefined }); const tr = triangulate(outer, holes); for (const f of tr.faces) this._t(p, at(tr.pts[f[0]], z1), at(tr.pts[f[1]], z1), at(tr.pts[f[2]], z1), null, null, null, s2); }
    if (o.back !== false) { const s2 = this._o({ ...o, group: undefined }); const tr = triangulate(outer, hb); for (const f of tr.faces) this._t(p, at(tr.pts[f[0]], z0), at(tr.pts[f[2]], z0), at(tr.pts[f[1]], z0), null, null, null, s2); }
    if (o.side !== false) {
      const ps = this.part(o.matSide || mat);
      const nd = cdiv(Math.abs(z1 - z0));
      for (let i = 0; i < outer.length; i++) { const a = outer[i], b = outer[(i + 1) % outer.length]; this._gq(ps, at(a, z0), at(b, z0), at(b, z1), at(a, z1), null, null, null, null, st, 1, nd); }
    }
    if (o.holeSide !== false) {
      const ph = this.part(o.matHole || mat);
      holes.forEach((h, hi) => {
        const g = this._o({ ...o, group: undefined }), hbk = hb[hi];
        const nd = cdiv(Math.abs(z1 - z0));
        for (let i = 0; i < h.length; i++) { const i1 = (i + 1) % h.length; this._gq(ph, at(hbk[i], z0), at(hbk[i1], z0), at(h[i1], z1), at(h[i], z1), null, null, null, null, g, 1, nd); }
      });
    }
    return this;
  }

  /** Append another mesh, transformed. o.tintJitter: ± random offset applied to the whole instance. o.remap: {fromMat: toMat}. */
  add(other, M = null, o = {}) {
    const flip = M ? det3(M) < 0 : false, goff = this.gseq; this.gseq += other.gseq;
    const dk = o.tintJitter ? Math.round((trng() * 2 - 1) * o.tintJitter) : 0;
    for (const [mat, src] of other.parts) {
      const dst = this.part((o.remap && o.remap[mat]) || mat); dst.grow(src.n);
      const P = dst.P, U = dst.U, b = dst.n, S = src.P, SU = src.U;
      for (let i = 0; i < src.n; i++) {
        const o9 = (b + i) * 9, s9 = i * 9, o6 = (b + i) * 6, s6 = i * 6;
        for (let c = 0; c < 3; c++) {
          const cc = flip && c > 0 ? 3 - c : c; // swap corners 1 and 2 when mirrored
          const x = S[s9 + cc * 3], y = S[s9 + cc * 3 + 1], z = S[s9 + cc * 3 + 2];
          if (M) { P[o9 + c * 3] = M[0] * x + M[4] * y + M[8] * z + M[12]; P[o9 + c * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; P[o9 + c * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14]; }
          else { P[o9 + c * 3] = x; P[o9 + c * 3 + 1] = y; P[o9 + c * 3 + 2] = z; }
          U[o6 + c * 2] = SU[s6 + cc * 2]; U[o6 + c * 2 + 1] = SU[s6 + cc * 2 + 1];
        }
        dst.G[b + i] = src.G[i] + goff; dst.F[b + i] = src.F[i] | (o.flags | 0); dst.C[b + i] = src.C[i];
        dst.K[b + i] = dk ? Math.max(0, Math.min(255, src.K[i] + dk)) : src.K[i];
      }
      dst.n += src.n;
    }
    const sc = M ? Math.cbrt(Math.abs(det3(M))) : 1;
    for (const a of other.anchors) this.anchors.push({ ...a, p: M ? xf(M, a.p) : a.p.slice(), dir: a.dir ? (M ? norm(xfDir(M, a.dir)) : a.dir.slice()) : undefined, s: (a.s || 1) * sc });
    return this;
  }
  /** OR flag bits (F_NOCOL…) into every triangle. */
  flag(f) { for (const p of this.parts.values()) for (let i = 0; i < p.n; i++) p.F[i] |= f; return this; }
  /** Rename materials: {from: to}. */
  remat(map) { for (const [k, v] of Object.entries(map)) { const p = this.parts.get(k); if (!p) continue; this.parts.delete(k); const d = this.parts.get(v); if (d) { const t = new Mesh(); t.parts.set(v, p); t.gseq = this.gseq; const keep = this.gseq; this.add(t); this.gseq = keep + t.gseq; } else this.parts.set(v, p); } return this; }
  transform(M) { const m = new Mesh(); m.add(this, M); this.parts = m.parts; this.anchors = m.anchors; return this; }
  /** Move every vertex through fn([x,y,z]) → [x,y,z] (bend, taper, noise…). Subdivide first if the mesh is coarse. */
  deform(fn) {
    for (const p of this.parts.values()) for (let i = 0; i < p.n * 3; i++) { const q = fn([p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]]); p.P[i * 3] = q[0]; p.P[i * 3 + 1] = q[1]; p.P[i * 3 + 2] = q[2]; }
    return this;
  }
  /** Split every edge longer than L (conforming: neighbours agree, no cracks). */
  subdivide(L) { for (const [k, p] of this.parts) this.parts.set(k, subdividePart(p, L)); return this; }
  bounds() {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of this.parts.values()) for (let i = 0; i < p.n * 9; i++) { const a = i % 3, v = p.P[i]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    return { lo, hi };
  }
  clone() { return new Mesh().add(this); }
}
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Conforming edge-length subdivision of one part (no edge longer than L afterwards). */
export function subdividePart(src, L) {
  const dst = new Part(Math.max(64, src.n)), L2 = L * L;
  let g = 0, f = 0, cr = 0, k = 0, own = false;
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const mid = (a, b) => [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
  const mu = (a, b) => (own ? [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5] : null);
  const emit = (a, b, c, ua, ub, uc) => {
    dst.grow(1); const i = dst.n++, P = dst.P, o = i * 9;
    P[o] = a[0]; P[o + 1] = a[1]; P[o + 2] = a[2]; P[o + 3] = b[0]; P[o + 4] = b[1]; P[o + 5] = b[2]; P[o + 6] = c[0]; P[o + 7] = c[1]; P[o + 8] = c[2];
    if (own) { const U = dst.U, q = i * 6; U[q] = ua[0]; U[q + 1] = ua[1]; U[q + 2] = ub[0]; U[q + 3] = ub[1]; U[q + 4] = uc[0]; U[q + 5] = uc[1]; }
    dst.G[i] = g; dst.F[i] = f; dst.C[i] = cr; dst.K[i] = k;
  };
  // Longest-edge bisection. An edge is cut at its midpoint exactly when it is longer than L, whichever triangle asks,
  // so neighbours always agree and no cracks open; thin slivers cost O(length) instead of exploding.
  const rec = (a, b, c, ua, ub, uc) => {
    const lab = d2(a, b), lbc = d2(b, c), lca = d2(c, a), mx = lab > lbc ? (lab > lca ? lab : lca) : (lbc > lca ? lbc : lca);
    if (mx <= L2) return emit(a, b, c, ua, ub, uc);
    if (mx === lab) { const p = mid(a, b), u = mu(ua, ub); rec(a, p, c, ua, u, uc); rec(p, b, c, u, ub, uc); }
    else if (mx === lbc) { const p = mid(b, c), u = mu(ub, uc); rec(a, b, p, ua, ub, u); rec(a, p, c, ua, u, uc); }
    else { const p = mid(c, a), u = mu(uc, ua); rec(a, b, p, ua, ub, u); rec(p, b, c, u, ub, uc); }
  };
  const P = src.P, U = src.U;
  for (let i = 0; i < src.n; i++) {
    g = src.G[i]; f = src.F[i]; cr = src.C[i]; k = src.K[i]; own = !!(f & F_UV);
    const o = i * 9, q = i * 6;
    rec([P[o], P[o + 1], P[o + 2]], [P[o + 3], P[o + 4], P[o + 5]], [P[o + 6], P[o + 7], P[o + 8]],
      own ? [U[q], U[q + 1]] : null, own ? [U[q + 2], U[q + 3]] : null, own ? [U[q + 4], U[q + 5]] : null);
  }
  return dst;
}
