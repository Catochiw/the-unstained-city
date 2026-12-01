// How a body gets from one stance to the next without ever stopping dead or jumping. Pure math (no three.js, no DOM).
//
// A stance is flattened into a row of numbers (a "frame"); a clip is a list of frames at times, and between them every
// number rides a smooth curve whose speed never jumps: it slows into a turn of direction and runs through everything
// else. The parts of the body are read a few hundredths of a second apart — hips first, then the chest, then the hands,
// the blade last — so a cut uncoils through the body instead of the whole figure moving as one block.
//
// When one clip takes over from another the body does not blend between two poses. It keeps the position AND the speed
// it had, and that difference to the new clip dies away like a damped spring (inertial blending): whatever it was doing,
// however fast, the hand-over is seamless.
import { V, Q } from './vec.js';

/** Layout of a frame. */
export const F = { HIPS: 0, HIPROT: 3, SPINE: 6, HEAD: 9, GDIR: 11, GLEN: 14, BLADE: 15, EDGE: 18, FEET: 21, LW: 27, LAT: 28, LFING: 31, LBACK: 34, AIR: 37, N: 41 };
// [first channel, one past the last, seconds this group runs BEHIND the clip's clock (negative: ahead)]
const GROUPS = [[F.HIPS, F.SPINE, -0.034], [F.SPINE, F.HEAD, -0.014], [F.HEAD, F.GDIR, -0.05], [F.GDIR, F.BLADE, 0], [F.BLADE, F.FEET, 0.024], [F.FEET, F.LW, -0.05], [F.LW, F.AIR, 0], [F.AIR, F.N, 0]];
/** How long after the hands the blade arrives (the clip's clock is the hands'). */
export const BLADE_LAG = 0.024;

/** Rows of numbers at times, read back as a curve with continuous speed and no overshoot (monotone cubic Hermite). */
export class Track {
  /** times: ascending seconds; rows: one Float64Array per time; tans: per-key scale of the speed through it (1 normal, 0 a full stop). */
  constructor(times, rows, tans) {
    this.t = times; this.p = rows; const n = times.length, N = rows[0].length; this.m = [];
    for (let i = 0; i < n; i++) {
      const m = new Float64Array(N), k = tans ? tans[i] ?? 1 : 1;
      if (k !== 0 && i > 0 && i < n - 1) {
        const hp = times[i] - times[i - 1], hn = times[i + 1] - times[i];
        for (let c = 0; c < N; c++) {
          const dp = (rows[i][c] - rows[i - 1][c]) / hp, dn = (rows[i + 1][c] - rows[i][c]) / hn;
          if (dp * dn <= 0) continue;                                          // it turns round here: a moment of rest
          const three = (hn * dp + hp * dn) / (hp + hn), lim = 3 * Math.min(Math.abs(dp), Math.abs(dn));   // never faster than would overshoot
          m[c] = k * Math.sign(dp) * Math.min(Math.abs(three), lim);
        }
      }
      this.m.push(m);
    }
  }
  get end() { return this.t[this.t.length - 1]; }
  /** Write channels [c0, c1) at time t into out. */
  sample(t, out, c0 = 0, c1 = out.length) {
    const T = this.t, n = T.length;
    if (t <= T[0] || n === 1) { const p = this.p[0]; for (let c = c0; c < c1; c++) out[c] = p[c]; return; }
    if (t >= T[n - 1]) { const p = this.p[n - 1]; for (let c = c0; c < c1; c++) out[c] = p[c]; return; }
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (T[mid] <= t) lo = mid; else hi = mid; }
    const h = T[hi] - T[lo], u = (t - T[lo]) / h, u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = (u3 - 2 * u2 + u) * h, c2 = -2 * u3 + 3 * u2, d = (u3 - u2) * h;
    const p0 = this.p[lo], p1 = this.p[hi], m0 = this.m[lo], m1 = this.m[hi];
    for (let c = c0; c < c1; c++) out[c] = a * p0[c] + b * m0[c] + c2 * p1[c] + d * m1[c];
  }
}

/** The sword's orientation (in the chest frame) written in a frame: blade along its Y, edge toward its X. */
export function frameQ(f) { return Q.look([f[F.BLADE], f[F.BLADE + 1], f[F.BLADE + 2]], [f[F.EDGE], f[F.EDGE + 1], f[F.EDGE + 2]]); }

export class Clip {
  /**
   * keys: [{ t, k: stance (it carries .f, its frame), tan }]  ·  o: { name, flow (the body's parts run a little apart), marks, sway: seconds }
   * A clip of two keys with `sway` rocks between them for ever (a body that is dazed, or waiting).
   */
  constructor(keys, o = {}) {
    this.name = o.name || ''; this.marks = o.marks || null; this.flow = !!o.flow; this.sway = o.sway || 0;
    const rows = keys.map((k) => Float64Array.from(k.k.f)), n = rows.length;
    // a hand that is on the sword has no shape of its own: it borrows the nearest one that has, so that letting go and
    // taking hold again are a single movement between the grip and that shape
    for (let i = 0; i < n; i++) if (rows[i][F.LW] > 0.5) {
      let best = -1; for (let j = 0; j < n; j++) if (rows[j][F.LW] < 0.5 && (best < 0 || Math.abs(keys[j].t - keys[i].t) < Math.abs(keys[best].t - keys[i].t))) best = j;
      if (best >= 0) for (let c = F.LAT; c < F.AIR; c++) rows[i][c] = rows[best][c];
    }
    this.track = new Track(keys.map((k) => k.t), rows, keys.map((k, i) => k.tan ?? (i === 0 || i === n - 1 ? 0 : 1)));
    this.dur = this.sway ? Infinity : this.track.end; this.rows = rows;
  }
  /** The frame at clip time t (unit directions are left for the reader to square up). */
  frame(t, out) {
    if (this.sway) { const s = 0.5 - 0.5 * Math.cos(t * 2 * Math.PI / this.sway), a = this.rows[0], b = this.rows[1]; for (let c = 0; c < F.N; c++) out[c] = a[c] + (b[c] - a[c]) * s; return out; }
    if (!this.flow) { this.track.sample(t, out, 0, F.N); return out; }
    for (const [c0, c1, lag] of GROUPS) this.track.sample(t - lag, out, c0, c1);
    return out;
  }
}

const qLog = (q) => { let x = q[0], y = q[1], z = q[2], w = q[3]; if (w < 0) { x = -x; y = -y; z = -z; w = -w; } const s = Math.hypot(x, y, z); if (s < 1e-9) return [2 * x, 2 * y, 2 * z]; const a = 2 * Math.atan2(s, w) / s; return [x * a, y * a, z * a]; };
const qExp = (r) => { const a = Math.hypot(r[0], r[1], r[2]); if (a < 1e-9) return [r[0] / 2, r[1] / 2, r[2] / 2, 1]; const s = Math.sin(a / 2) / a; return [r[0] * s, r[1] * s, r[2] * s, Math.cos(a / 2)]; };
const EPS = 1 / 240, LN2 = 0.6931471805599453;

/** Plays clips, and carries the body smoothly across every change of clip. */
export class Motion {
  constructor() {
    this.clip = null; this.t = 0; this.hl = 0.14;
    this.cur = new Float64Array(F.N); this.out = new Float64Array(F.N); this.prev = new Float64Array(F.N); this.vel = new Float64Array(F.N);
    this.off = new Float64Array(F.N); this.offV = new Float64Array(F.N);
    this.q = Q.ident(); this.prevQ = Q.ident(); this.w = [0, 0, 0]; this.r = [0, 0, 0]; this.rV = [0, 0, 0];
    this._a = new Float64Array(F.N); this._b = new Float64Array(F.N);
  }
  /**
   * Take up a clip. hl: the half-life (s) of what is left over from the motion before — short for something violent,
   * longer for something eased. o: { t: start this far in, stop: the body was stopped dead (its old speed is discarded) }.
   */
  play(clip, hl = 0.14, o = {}) {
    const had = !!this.clip, A = this._a, B = this._b; this.clip = clip; this.t = o.t || 0; this.hl = hl;
    clip.frame(this.t, A); clip.frame(this.t + EPS, B); const qa = frameQ(A), wn = V.mul(qLog(Q.mul(frameQ(B), Q.conj(qa))), 1 / EPS);
    if (!had) { this.off.fill(0); this.offV.fill(0); this.r = [0, 0, 0]; this.rV = [0, 0, 0]; this.cur.set(A); this.out.set(A); this.prev.set(A); this.q = qa; this.prevQ = qa; return this; }
    for (let c = 0; c < F.N; c++) { this.off[c] = this.out[c] - A[c]; this.offV[c] = (o.stop ? 0 : this.vel[c]) - (B[c] - A[c]) / EPS; }
    this.r = qLog(Q.mul(this.q, Q.conj(qa))); this.rV = V.sub(o.stop ? [0, 0, 0] : this.w, wn);
    return this;
  }
  get done() { return !!this.clip && this.t >= this.clip.dur; }
  /** Advance by dt and write the body's frame into `out` and the sword's orientation into `q`. */
  update(dt) {
    const c = this.clip; if (!c) return this.out; this.t += dt; c.frame(this.t, this.cur);
    if (dt > 0) {                                                                // what is left of the old motion dies away (critically damped)
      const y = 2 * LN2 / Math.max(this.hl, 1e-3), e = Math.exp(-y * dt);
      for (let i = 0; i < F.N; i++) { const x = this.off[i], v = this.offV[i]; if (x === 0 && v === 0) continue; const j = v + x * y; this.off[i] = e * (x + j * dt); this.offV[i] = e * (v - j * y * dt); }
      for (let i = 0; i < 3; i++) { const x = this.r[i], v = this.rV[i], j = v + x * y; this.r[i] = e * (x + j * dt); this.rV[i] = e * (v - j * y * dt); }
    }
    const o = this.out; for (let i = 0; i < F.N; i++) o[i] = this.cur[i] + this.off[i];
    o[F.LW] = Math.max(0, Math.min(1, o[F.LW]));
    this.q = Q.norm(Q.mul(qExp(this.r), frameQ(this.cur)));
    const b = Q.rot(this.q, [0, 1, 0]), ed = Q.rot(this.q, [1, 0, 0]); o[F.BLADE] = b[0]; o[F.BLADE + 1] = b[1]; o[F.BLADE + 2] = b[2]; o[F.EDGE] = ed[0]; o[F.EDGE + 1] = ed[1]; o[F.EDGE + 2] = ed[2];
    if (dt > 1e-5) {
      for (let i = 0; i < F.N; i++) { this.vel[i] = (o[i] - this.prev[i]) / dt; this.prev[i] = o[i]; }
      this.w = V.mul(qLog(Q.mul(this.q, Q.conj(this.prevQ))), 1 / dt); this.prevQ = this.q;
    }
    return o;
  }
}
