// The sound of the fight. No oscillator is ever left to hum here: every sound is built the way the thing itself makes
// it — a struck blade is a few dozen inharmonic modes that die faster the higher they are, with the crack of the contact
// in front of them; a sword through the air is nothing but noise whose band follows the blade's speed; a body is a thud
// and a crunch; a harness is a scatter of small plates ticking and leather creaking; the hollow thing's voice is breath in
// a helmet and metal groaning against metal.
//
// The sounds are computed once into buffers (a "foundry", a few milliseconds each, done in idle slices after the audio
// starts) in several variants each. Playing one costs three or four nodes: a variant is picked in rotation, its pitch
// and level are nudged at random, it is placed left or right, and it goes out through the bridge's own acoustics — the
// stone underfoot, a parapet either side, the gatehouse a long way off — and a compressor. A parry ducks everything else
// for a moment so that it is never buried.
//
// Recordings can replace any of it: see `assets/sfx/manifest.json` (README, "声音"). Tools: `node tools/sfxcheck.js`.

const TAU = Math.PI * 2;
const rnd = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), bell = (u, p = 1) => Math.pow(Math.sin(Math.PI * clamp01(u)), 2 * p), fn = (v) => (typeof v === 'function' ? v : () => v);

// ───────────────────────────────────────── the foundry: sounds as arithmetic ─────────────────────────────────────────
// A builder B = { o: samples, sr, R: its own random numbers }. Every maker ADDS into B.o.

/** Modes ringing down: [{ f Hz, a, t: seconds to fall 60 dB, ph }]. soft: seconds over which they are let in (a swell rather than a strike). */
function ring(B, modes, at = 0, soft = 0) {
  const { o, sr } = B, i0 = Math.round(at * sr), n = o.length, ns = Math.round(soft * sr);
  for (const m of modes) {
    if (m.f >= sr * 0.45 || m.f < 18) continue;
    const w = TAU * m.f / sr, r = Math.pow(10, -3 / (m.t * sr)), c = 2 * r * Math.cos(w), r2 = r * r, ph = m.ph || 0, end = Math.min(n, i0 + Math.ceil(m.t * 1.3 * sr));
    let y1 = m.a * Math.sin(ph - w) / r, y2 = m.a * Math.sin(ph - 2 * w) / r2;
    if (ns > 0) for (let i = i0; i < end; i++) { const y = c * y1 - r2 * y2; o[i] += y * (i - i0 < ns ? 0.5 - 0.5 * Math.cos(Math.PI * (i - i0) / ns) : 1); y2 = y1; y1 = y; }
    else for (let i = i0; i < end; i++) { const y = c * y1 - r2 * y2; o[i] += y; y2 = y1; y1 = y; }
  }
}
/**
 * A blade: the bending modes of a bar held at one end — in its flat plane and (edge: how many times stiffer) in its stiff
 * one — set going according to where along it the blow lands, each a little out of true, some doubled, a few twisting
 * modes among them. Dozens of them, none much louder than its neighbours: that is what makes it steel and not a chime.
 */
function bar(R, { f1, k0, k1, strike = 0.7, tilt = 2600, t1 = 1.2, tc = 1900, tp = 1.25, twin = 0.4, tors = 0, torsF = 400, jit = 0.014, dull = 0.8, edge = 0, top = 12000 }) {
  const m = [], add = (f, lv, kk) => {
    if (f > top) return; const shape = 0.38 + 0.62 * Math.abs(Math.sin((2 * kk - 1) * Math.PI / 2 * strike - Math.PI / 4)), w = f < tilt ? Math.pow(f / tilt, 0.55) : Math.pow(tilt / f, dull);
    const t = t1 / (1 + Math.pow(f / tc, tp)) * (0.75 + 0.5 * R()), a = lv * shape * w * (0.7 + 0.6 * R()); m.push({ f, a, t, ph: (R() - 0.5) * 1.2 });
    if (R() < twin) m.push({ f: f + 0.5 + 2.4 * R(), a: a * 0.5, t: t * 0.9, ph: R() * TAU });
  };
  for (let k = k0; k <= k1; k++) add(f1 * (2 * k - 1) ** 2 * (1 + (R() - 0.5) * 2 * jit), 1, k);
  if (edge) for (let k = 2; k <= 16; k++) add(f1 * edge * (2 * k - 1) ** 2 * (1 + (R() - 0.5) * 3 * jit), 0.75, k);
  for (let j = 1; j <= tors; j++) { const f = torsF * j * (0.97 + 0.06 * R()); m.push({ f, a: 0.3 / Math.pow(j, 0.4), t: 0.6 / (1 + f / 2600), ph: R() * TAU }); }
  return m;
}
/** A plate (armour, a boss, a gong): many modes, crowding upward, quickly damped when it is worn on a body. */
function plate(R, { f0, f1, n, t0, tc = 1500, tilt = 2200, skew = 1.5, dull = 1.1 }) {
  const m = [];
  for (let i = 0; i < n; i++) { const f = f0 + (f1 - f0) * Math.pow((i + R()) / n, skew), w = f < tilt ? Math.pow(f / tilt, 0.6) : Math.pow(tilt / f, dull); m.push({ f, a: w * (0.35 + R()), t: t0 / (1 + Math.pow(f / tc, 1.1)) * (0.7 + 0.6 * R()), ph: (R() - 0.5) * 1.6 }); }
  return m;
}
// a church bell's partials against its prime: hum, prime, tierce, quint, nominal and the crowd above them [ratio, level, seconds]
const BELL = [[0.5, 0.55, 9], [1, 1, 7], [1.183, 0.7, 5.5], [1.506, 0.45, 3.8], [2, 0.85, 4.6], [2.514, 0.35, 2.8], [2.662, 0.3, 2.5], [3.011, 0.4, 2.3], [3.578, 0.2, 1.7], [4.166, 0.3, 1.6], [4.95, 0.16, 1.2], [5.43, 0.14, 1.0], [6.2, 0.1, 0.85], [6.79, 0.1, 0.8], [8.2, 0.06, 0.6], [9.7, 0.05, 0.45], [11.3, 0.04, 0.35]];
function bellModes(R, prime, long = 1) {
  const m = [];
  for (const [r, a, t] of BELL) { const f = prime * r * (0.996 + 0.008 * R()); m.push({ f, a, t: t * long, ph: (R() - 0.5) }); m.push({ f: f + (0.25 + 0.9 * R()) * (1 + r * 0.2), a: a * 0.6, t: t * long * 0.92, ph: R() * TAU }); }   // every partial is two, a hair apart: the slow warble of a real bell
  return m;
}
/** The crack of contact: noise that is over in a few milliseconds, between hp and lp. */
function burst(B, { at = 0, gain = 1, tau = 0.002, hp = 2000, lp = 10000, atk = 0 }) {
  const { o, sr, R } = B, i0 = Math.round(at * sr), n = Math.min(o.length - i0, Math.ceil(tau * 9 * sr)), ah = Math.exp(-TAU * hp / sr), al = 1 - Math.exp(-TAU * lp / sr), na = atk * sr; let l = 0, l2 = 0, h = 0, xp = 0;
  for (let i = 0; i < n; i++) { const x = (R() * 2 - 1) * Math.exp(-i / (tau * sr)) * (na > 0 && i < na ? i / na : 1); h = ah * (h + x - xp); xp = x; l += al * (h - l); l2 += al * (l - l2); o[i0 + i] += l2 * gain; }
}
/** Noise through one moving band (two state-variable filters in a row, so that what lies outside the band is really gone): air, a scrape, breath. f, q, amp may be functions of 0…1 through the sound. Loudness is held level as the band moves. */
function band(B, { at = 0, dur, f, q = 1.5, amp = 1, gain = 1, flutter = 0 }) {
  const { o, sr, R } = B, i0 = Math.round(at * sr), n = Math.max(0, Math.min(o.length - i0, Math.ceil(dur * sr))), F = fn(f), A = fn(amp), Qf = fn(q); let lo = 0, bd = 0, lo2 = 0, bd2 = 0, fl = 0, ft = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n; if (flutter && (i & 255) === 0) ft = (R() - 0.5) * 2 * flutter; fl += (ft - fl) * 0.004;
    const qq = Qf(u), fc = Math.min(sr * 0.15, Math.max(20, F(u) * (1 + fl))), k = 2 * Math.sin(Math.PI * fc / sr), x = R() * 2 - 1;
    lo += k * bd; const hi = x - lo - bd / qq; bd += k * hi; lo2 += k * bd2; const hi2 = bd / qq - lo2 - bd2 / qq; bd2 += k * hi2;
    o[i0 + i] += bd2 * A(u) * gain / Math.sqrt(fc / 1000 + 0.02);
  }
}
/** Noise under a low-pass that moves: a thud (fixed and low), fire, an explosion closing down. brown: redden the noise first. */
function lpn(B, { at = 0, dur, f = 140, amp, tau = 0.07, gain = 1, atk = 0.002, brown = false }) {
  const { o, sr, R } = B, i0 = Math.round(at * sr), n = Math.max(0, Math.min(o.length - i0, Math.ceil((dur ?? tau * 8) * sr))), F = fn(f), A = amp ? fn(amp) : null; let a1 = 0, a2 = 0, br = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / sr, fc = F(u), al = 1 - Math.exp(-TAU * fc / sr); let x = R() * 2 - 1; if (brown) { br += 0.06 * (x - br * 0.5); x = br * 3; }
    a1 += al * (x - a1); a2 += al * (a1 - a2); o[i0 + i] += a2 * (A ? A(u) : Math.exp(-t / tau)) * Math.min(1, t / atk) * gain * Math.sqrt(sr / (4 * fc));
  }
}
/** The low knock of a weight landing: a pitch that drops as it dies, pushed until it bends. Never used alone: a thud is this under noise. */
function thump(B, { at = 0, f0 = 100, f1 = 42, tau = 0.03, dec = 0.09, gain = 1, drive = 1.8 }) {
  const { o, sr } = B, i0 = Math.round(at * sr), n = Math.min(o.length - i0, Math.ceil(dec * 8 * sr)), nd = Math.tanh(drive); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / sr; ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / tau)) / sr; o[i0 + i] += Math.tanh(drive * Math.min(1, t / 0.0015) * Math.exp(-t / dec) * (Math.sin(ph) + 0.28 * Math.sin(1.5 * ph + 1) + 0.12 * Math.sin(2.7 * ph))) / nd * gain; }
}
/** Stick and slip: the uneven train of little releases that makes a scrape rough and a groan a groan. Returns a function of the sample number. */
function grip(R, sr, r0, r1, n, depth = 0.8) { let ph = R(), amp = 1, pace = 1; return (i) => { ph += (r0 + (r1 - r0) * i / n) / sr * pace; if (ph >= 1) { ph -= 1; amp = 0.35 + 0.65 * R(); pace = 0.55 + 0.9 * R(); } return (1 - depth) + depth * amp * Math.exp(-3.2 * ph); }; }
/** Resonances driven by friction: leather under strain, plate dragging on plate, the hollow thing's voice. modes: [f, q, level]; glide: the resonances climb (or sink) by this factor. */
function fric(B, { at = 0, dur, modes, rate = [24, 40], env = 1, gain = 1, glide = 1, depth = 0.85 }) {
  const { o, sr, R } = B, i0 = Math.round(at * sr), n = Math.max(0, Math.min(o.length - i0, Math.ceil(dur * sr))), E = fn(env), g = grip(R, sr, rate[0], rate[1], n, depth), x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = (R() * 2 - 1) * g(i) * E(i / n);
  for (const [f, q, lv] of modes) { let y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const ff = f * (1 + (glide - 1) * i / n), r = Math.exp(-Math.PI * ff / (q * sr)), y = (1 - r) * x[i] + 2 * r * Math.cos(TAU * ff / sr) * y1 - r * r * y2; o[i0 + i] += y * lv * gain * 6; y2 = y1; y1 = y; } }
}
/** A scatter of tiny cracks: sparks, embers, mail, grit, splinters. */
function crackle(B, { at = 0, dur, n, tau = [0.0004, 0.0015], hp = 2000, lp = 9000, gain = 1, bias = 1 }) { const R = B.R; for (let j = 0; j < n; j++) burst(B, { at: at + dur * Math.pow(R(), bias), gain: gain * (0.3 + 0.7 * R()), tau: tau[0] + (tau[1] - tau[0]) * R(), hp: hp * (0.7 + 0.6 * R()), lp }); }
/** A scatter of small plates knocking: a harness moving. */
function ticks(B, { at = 0, dur, n, f = [1300, 7500], t0 = 0.06, gain = 1, bias = 1.5, modes = 8 }) { const R = B.R; for (let j = 0; j < n; j++) { const t = at + dur * Math.pow((j + R()) / n, bias), lo = f[0] * (0.7 + 0.9 * R()); mix(B, gain * (0.35 + 0.65 * R()) * (1 - 0.5 * j / n), (C) => { ring(C, plate(R, { f0: lo, f1: f[1] * (0.7 + 0.5 * R()), n: modes, t0: t0 * (0.6 + 0.8 * R()), tc: 2500 }), t); burst(C, { at: t, gain: 1.5, tau: 0.0007, hp: 2200, lp: 10000 }); }); } }
/** Put a layer in at a level of its own: it is made apart, brought to full scale, and added. */
function mix(B, level, make) { const t = new Float32Array(B.o.length); make({ o: t, sr: B.sr, R: B.R }); let p = 0; for (let i = 0; i < t.length; i++) { const a = t[i] < 0 ? -t[i] : t[i]; if (a > p) p = a; } if (p > 0) { const k = level / p, o = B.o; for (let i = 0; i < t.length; i++) o[i] += t[i] * k; } }

/** The low end of a weight landing: a knot of low modes that die at once (a body, a floor), no note among them. */
const lows = (R, lo, hi, n, t0) => Array.from({ length: n }, (_, i) => ({ f: lo * Math.pow(hi / lo, (i + R()) / n), a: (0.5 + R()) / (1 + i * 0.2), t: t0 * (0.6 + 0.8 * R()) / (1 + i * 0.15), ph: (R() - 0.5) * 2 }));
const WOOD = [1, 1.59, 2.14, 2.3, 2.65, 2.92, 3.16, 3.5, 3.6, 4.06];
const wood = (R, base, t0) => WOOD.map((r, i) => ({ f: base * r * (0.97 + 0.06 * R()), a: (0.5 + 0.7 * R()) / (1 + i * 0.25), t: t0 / (1 + i * 0.18), ph: (R() - 0.5) }));
const HELM = [[380, 3.2, 1], [1050, 3.8, 0.6], [2300, 4, 0.33]];                     // breath inside a closed helm
const GROAN = [[61, 11, 1], [88, 12, 0.9], [109, 10, 0.85], [147, 12, 0.75], [176, 10, 0.6], [221, 11, 0.55], [262, 9, 0.45], [318, 10, 0.4], [395, 9, 0.3], [470, 9, 0.25], [590, 8, 0.18], [720, 8, 0.12]];
/** A sword through the air: nothing but noise. The band rides the blade's speed s(u) — an edge that sings, the air it shoves, a hiss on top. */
function whoosh(B, { dur, lo, span, peak = 0.8, rise = 0, air = 0.6, hiss = 0.12, q = 1.6, pow = 2.2 }) {
  const R = B.R, k = 0.9 + 0.2 * R(), s = (u) => bell(Math.pow(u, peak));
  mix(B, 1, (C) => band(C, { dur, f: (u) => (lo + span * (rise * u + (1 - rise) * s(u))) * k, q, amp: (u) => Math.pow(s(u), pow), flutter: 0.1 }));
  mix(B, air, (C) => band(C, { dur, f: (u) => (lo * 0.38 + span * 0.3 * s(u)) * k, q: 0.85, amp: (u) => Math.pow(s(u), pow - 0.3), flutter: 0.06 }));
  mix(B, hiss, (C) => band(C, { dur, f: (u) => (lo * 3 + span * 1.6 * s(u)) * k, q: 1.1, amp: (u) => Math.pow(s(u), pow + 0.9), flutter: 0.15 }));
}

// name → [variants, seconds, maker(B, variant)]. Every variant is made with random numbers of its own.
const RECIPES = {
  // ── steel
  blade: [5, 1.25, (B) => { const R = B.R; mix(B, 1, (C) => ring(C, bar(R, { f1: 3.23 * (0.96 + 0.08 * R()), k0: 6, k1: 30, strike: 0.5 + 0.35 * R(), tilt: 3000, t1: 1.25, tc: 2000, tors: 12, torsF: 410, edge: 7.6 }))); mix(B, 1.5, (C) => burst(C, { tau: 0.0013, hp: 2600, lp: 11000 })); mix(B, 0.5, (C) => burst(C, { tau: 0.005, hp: 1200, lp: 6000 })); }],
  great: [4, 1.7, (B) => { const R = B.R; mix(B, 1, (C) => ring(C, bar(R, { f1: 1.19 * (0.95 + 0.1 * R()), k0: 5, k1: 46, strike: 0.45 + 0.4 * R(), tilt: 1500, t1: 1.7, tc: 1500, tp: 1.2, twin: 0.45, tors: 14, torsF: 190, dull: 1.0, edge: 6.3 }))); mix(B, 1.25, (C) => burst(C, { tau: 0.0022, hp: 1500, lp: 9000 })); mix(B, 0.5, (C) => burst(C, { tau: 0.008, hp: 500, lp: 3500 })); }],
  spark: [4, 0.1, (B) => { const R = B.R; mix(B, 1, (C) => burst(C, { tau: 0.001, hp: 3200, lp: 13000 })); mix(B, 0.55, (C) => burst(C, { tau: 0.004, hp: 1200, lp: 6500 })); mix(B, 0.45, (C) => ring(C, plate(R, { f0: 4200, f1: 11500, n: 12, t0: 0.09, tc: 6000, tilt: 7000 }))); }],
  zing: [4, 0.28, (B) => { const R = B.R, up = R() < 0.5, a = 2300 + 500 * R(), b = 4300 + 900 * R(), g = grip(R, B.sr, 34 + 20 * R(), 60 + 30 * R(), B.o.length), e = (u) => Math.min(1, u / 0.03) * Math.exp(-u * 4.2);
    mix(B, 1, (C) => { let i = 0; band(C, { dur: 0.27, f: (u) => (up ? a + (b - a) * u : b - (b - a) * u), q: 3.2, amp: (u) => e(u) * g(i++), flutter: 0.05 }); });
    mix(B, 0.5, (C) => { let i = 0; const g2 = grip(R, B.sr, 50, 85, B.o.length); band(C, { dur: 0.24, f: (u) => (up ? a + (b - a) * u : b - (b - a) * u) * 1.47, q: 4, amp: (u) => e(u) * g2(i++) }); });
    mix(B, 0.45, (C) => ring(C, bar(R, { f1: 3.3, k0: 12, k1: 28, strike: 0.8, tilt: 3500, t1: 0.4, tc: 2500, edge: 7.6 }))); }],
  // ── plate, shield, wood
  plate: [6, 0.42, (B) => { const R = B.R; mix(B, 1, (C) => ring(C, plate(R, { f0: 400 + 140 * R(), f1: 7600, n: 34, t0: 0.27 }))); mix(B, 1.15, (C) => burst(C, { tau: 0.0018, hp: 1500, lp: 9000 })); mix(B, 0.55, (C) => lpn(C, { f: 420, tau: 0.018 })); }],
  boss: [3, 0.34, (B) => { const R = B.R; mix(B, 1, (C) => ring(C, wood(R, 128 + 34 * R(), 0.11))); mix(B, 0.6, (C) => ring(C, plate(R, { f0: 640, f1: 5200, n: 20, t0: 0.15 }))); mix(B, 0.95, (C) => burst(C, { tau: 0.0025, hp: 800, lp: 6000 })); mix(B, 0.8, (C) => lpn(C, { f: 180, tau: 0.035 })); }],
  splinter: [2, 0.55, (B) => { const R = B.R; for (let j = 0; j < 8; j++) { const t = j ? 0.02 + 0.3 * Math.pow(R(), 1.4) : 0; mix(B, (j ? 0.35 + 0.5 * R() : 1), (C) => { burst(C, { at: t, tau: 0.0008 + 0.0014 * R(), hp: 900, lp: 7500 }); ring(C, wood(R, 240 + 500 * R(), 0.04).slice(0, 5), t); }); } mix(B, 0.3, (C) => crackle(C, { at: 0.08, dur: 0.4, n: 16, hp: 1500, lp: 8000, bias: 1.6 })); }],
  // ── weight
  thud: [4, 0.36, (B) => { const R = B.R; mix(B, 1, (C) => lpn(C, { f: 150 + 40 * R(), tau: 0.06 })); mix(B, 0.75, (C) => ring(C, lows(R, 46, 210, 7, 0.16))); mix(B, 0.35, (C) => thump(C, { f0: 100 + 22 * R(), f1: 40 + 6 * R(), tau: 0.028, dec: 0.05 })); mix(B, 0.6, (C) => band(C, { dur: 0.12, f: (u) => 540 - 280 * u, q: 0.8, amp: (u) => Math.exp(-u * 4.5) })); }],
  stomp: [4, 0.32, (B) => { const R = B.R; mix(B, 1, (C) => lpn(C, { f: 92 + 30 * R(), tau: 0.055 })); mix(B, 0.7, (C) => ring(C, lows(R, 40, 170, 6, 0.13))); mix(B, 0.25, (C) => thump(C, { f0: 72, f1: 38, tau: 0.02, dec: 0.04 })); mix(B, 0.42, (C) => { let i = 0; const g = grip(R, B.sr, 60, 120, B.o.length); band(C, { dur: 0.1, f: 900 + 1500 * R(), q: 1.2, amp: (u) => Math.exp(-u * 3.5) * g(i++) }); }); mix(B, 0.22, (C) => ticks(C, { at: 0.016, dur: 0.05, n: 2, t0: 0.05 })); }],
  // ── the harness
  tick: [8, 0.11, (B) => { const R = B.R; mix(B, 1, (C) => ring(C, plate(R, { f0: 1300 + 900 * R(), f1: 6500 + 2000 * R(), n: 9 + (R() * 4 | 0), t0: 0.04 + 0.04 * R(), tc: 2600 }))); mix(B, 0.8, (C) => burst(C, { tau: 0.0007, hp: 2500, lp: 10000 })); }],
  creak: [3, 0.36, (B) => { const R = B.R, k = 0.85 + 0.35 * R(); mix(B, 1, (C) => fric(C, { dur: 0.34, modes: [[360 * k, 9, 1], [710 * k, 8, 0.7], [1290 * k, 7, 0.4]], rate: [24, 56], env: (u) => bell(Math.pow(u, 0.8)), glide: 1.12 })); }],
  rattle: [4, 0.42, (B) => { const R = B.R; mix(B, 1, (C) => ticks(C, { dur: 0.3, n: 5 + (R() * 4 | 0) })); mix(B, 0.28, (C) => crackle(C, { dur: 0.36, n: 14, tau: [0.0003, 0.0007], hp: 5000, lp: 12000 })); mix(B, 0.4, (C) => fric(C, { at: 0.04, dur: 0.28, modes: [[390, 9, 1], [760, 8, 0.6], [1380, 7, 0.35]], rate: [28, 50], env: (u) => bell(u), glide: 1.08 })); }],
  lurch: [3, 0.8, (B) => { const R = B.R; mix(B, 1, (C) => ticks(C, { dur: 0.48, n: 9 + (R() * 4 | 0), f: [500, 6000], t0: 0.13, modes: 12, bias: 1.3 })); mix(B, 0.5, (C) => fric(C, { at: 0.02, dur: 0.46, modes: [[300, 9, 1], [610, 8, 0.7], [1120, 7, 0.4]], rate: [18, 44], env: (u) => bell(Math.pow(u, 0.7)), glide: 1.15 })); mix(B, 0.6, (C) => lpn(C, { at: 0.06, f: 130, tau: 0.07 })); mix(B, 0.25, (C) => crackle(C, { dur: 0.6, n: 24, tau: [0.0003, 0.0007], hp: 5000, lp: 12000 })); }],
  // ── air
  whS: [3, 0.24, (B) => whoosh(B, { dur: 0.23, lo: 520, span: 1450 })],
  whU: [3, 0.24, (B) => whoosh(B, { dur: 0.23, lo: 440, span: 1750, peak: 1.2, rise: 0.4 })],
  whD: [3, 0.26, (B) => whoosh(B, { dur: 0.25, lo: 420, span: 1250, peak: 0.6, air: 0.85 })],
  whG: [3, 0.48, (B) => whoosh(B, { dur: 0.46, lo: 150, span: 540, peak: 0.75, air: 0.95, hiss: 0.16, q: 1.4, pow: 2.4 })],
  whGh: [3, 0.6, (B) => whoosh(B, { dur: 0.58, lo: 115, span: 420, peak: 0.72, air: 1.1, hiss: 0.14, q: 1.3, pow: 2.4 })],
  whDodge: [3, 0.28, (B) => { const R = B.R, s = (u) => bell(Math.pow(u, 0.7)); mix(B, 1, (C) => band(C, { dur: 0.26, f: (u) => 180 + 520 * s(u), q: 0.9, amp: (u) => s(u) ** 2, flutter: 0.1 })); mix(B, 0.4, (C) => { let i = 0; const g = grip(R, B.sr, 90, 160, B.o.length, 0.6); band(C, { dur: 0.24, f: 1900 + 1600 * R(), q: 1.1, amp: (u) => Math.pow(s(u), 1.5) * g(i++) }); }); }],
  heave: [3, 0.56, (B) => { const s = (u) => bell(Math.pow(u, 0.6)); mix(B, 1, (C) => band(C, { dur: 0.5, f: (u) => 85 + 250 * Math.pow(u, 0.7), q: 0.9, amp: (u) => Math.pow(s(u), 1.5), flutter: 0.08 })); mix(B, 0.35, (C) => band(C, { dur: 0.46, f: (u) => 420 + 700 * u, q: 1.2, amp: (u) => s(u) ** 2 })); mix(B, 0.3, (C) => ticks(C, { at: 0.03, dur: 0.36, n: 4, t0: 0.05 })); mix(B, 0.3, (C) => fric(C, { at: 0.05, dur: 0.36, modes: [[330, 9, 1], [680, 8, 0.6], [1200, 7, 0.3]], rate: [20, 46], env: (u) => bell(u), glide: 1.14 })); }],
  // ── the voice of the hollow thing
  breathIn: [3, 0.52, (B) => { const R = B.R, k = 0.9 + 0.2 * R(); for (const [f, q, lv] of HELM) mix(B, lv, (C) => band(C, { dur: 0.5, f: (u) => f * k * (1 + 0.2 * u), q, amp: (u) => Math.pow(u, 1.5) * (u > 0.9 ? (1 - u) * 10 : 1), flutter: 0.05 })); }],
  breathOut: [3, 0.6, (B) => { const R = B.R, k = 0.88 + 0.2 * R(); for (const [f, q, lv] of HELM) mix(B, lv, (C) => band(C, { dur: 0.58, f: (u) => f * k * (1.06 - 0.22 * u), q, amp: (u) => Math.min(1, u / 0.07) * Math.exp(-u * 3.4), flutter: 0.05 })); }],
  moan: [3, 0.8, (B) => { const R = B.R, k = 0.92 + 0.2 * R(); mix(B, 1, (C) => fric(C, { dur: 0.76, modes: GROAN.map(([f, q, lv]) => [f * k * (0.96 + 0.08 * R()), q, lv]), rate: [34, 21], env: (u) => Math.min(1, u / 0.1) * Math.pow(1 - u, 0.8), glide: 0.93 })); for (const [f, q, lv] of HELM) mix(B, lv * 0.3, (C) => band(C, { dur: 0.6, f: f * k * 0.9, q, amp: (u) => Math.min(1, u / 0.1) * Math.exp(-u * 3) })); }],
  moanDeep: [3, 1.25, (B) => { const R = B.R, k = (0.92 + 0.16 * R()) * 0.72; mix(B, 1, (C) => fric(C, { dur: 1.2, modes: GROAN.map(([f, q, lv]) => [f * k * (0.96 + 0.08 * R()), q * 1.15, lv]), rate: [26, 13], env: (u) => Math.min(1, u / 0.12) * Math.pow(1 - u, 0.7), glide: 0.9 })); for (const [f, q, lv] of HELM) mix(B, lv * 0.3, (C) => band(C, { dur: 0.9, f: f * k * 1.1, q, amp: (u) => Math.min(1, u / 0.1) * Math.exp(-u * 2.6) })); mix(B, 0.25, (C) => ticks(C, { at: 0.1, dur: 0.7, n: 4, f: [600, 5000], t0: 0.09 })); }],
  drag: [2, 0.55, (B) => { const R = B.R, e = (u) => Math.min(1, u / 0.07) * Math.pow(1 - u, 0.9); mix(B, 1, (C) => { let i = 0; const g = grip(R, B.sr, 30, 52, B.o.length); band(C, { dur: 0.52, f: (u) => 1350 - 420 * u, q: 2.2, amp: (u) => e(u) * g(i++), flutter: 0.08 }); }); mix(B, 0.45, (C) => { let i = 0; const g = grip(R, B.sr, 30, 52, B.o.length); band(C, { dur: 0.5, f: 2700, q: 3, amp: (u) => e(u) * g(i++) }); }); mix(B, 0.5, (C) => band(C, { dur: 0.5, f: 140, q: 0.8, amp: e })); mix(B, 0.3, (C) => ring(C, bar(R, { f1: 1.19, k0: 10, k1: 26, strike: 0.9, tilt: 1800, t1: 0.3, tc: 1500 }), 0.02)); }],
  crack: [2, 0.6, (B) => { const R = B.R; mix(B, 1, (C) => burst(C, { tau: 0.003, hp: 1000, lp: 9500 })); mix(B, 0.7, (C) => ring(C, bar(R, { f1: 1.19 * (0.95 + 0.1 * R()), k0: 12, k1: 42, strike: 0.6, tilt: 2200, t1: 0.6, tc: 1500, twin: 0.5 }))); mix(B, 0.55, (C) => ring(C, plate(R, { f0: 480, f1: 7000, n: 28, t0: 0.3 }))); mix(B, 0.4, (C) => { let i = 0; const g = grip(R, B.sr, 40, 80, B.o.length); band(C, { at: 0.01, dur: 0.2, f: (u) => 5200 - 2000 * u, q: 3.5, amp: (u) => Math.exp(-u * 4) * g(i++) }); }); }],
  // ── fire, stone, falling
  roarUp: [2, 0.72, (B) => { mix(B, 1, (C) => lpn(C, { dur: 0.7, f: (u) => 200 + 2100 * u * u, amp: (u) => Math.pow(u, 1.8) * (u > 0.96 ? (1 - u) * 25 : 1), brown: true })); mix(B, 0.7, (C) => band(C, { dur: 0.7, f: (u) => 55 + 45 * u, q: 2, amp: (u) => u * u * (u > 0.96 ? (1 - u) * 25 : 1) })); mix(B, 0.3, (C) => crackle(C, { dur: 0.66, n: 26, hp: 1500, lp: 7000, bias: 0.55 })); }],
  boom: [2, 1.6, (B) => { const R = B.R; mix(B, 0.55, (C) => thump(C, { f0: 62, f1: 26, tau: 0.07, dec: 0.28, drive: 2.3 })); mix(B, 1, (C) => lpn(C, { f: 110, tau: 0.26 })); mix(B, 0.8, (C) => ring(C, lows(R, 28, 180, 10, 0.6))); mix(B, 0.9, (C) => lpn(C, { dur: 1.5, f: (u) => 8000 * Math.exp(-14 * u) + 200, amp: (u) => Math.exp(-u * 7) })); mix(B, 0.32, (C) => crackle(C, { at: 0.03, dur: 1.2, n: 46, hp: 1200, lp: 8000, bias: 2 })); mix(B, 0.22, (C) => ticks(C, { at: 0.08, dur: 0.8, n: 9, f: [600, 6000], t0: 0.1 })); }],
  grind: [2, 1.95, (B) => { const R = B.R, e = (u) => bell(Math.pow(u, 0.75), 0.6); mix(B, 1, (C) => { let i = 0; const g = grip(R, B.sr, 12, 26, B.o.length); band(C, { dur: 1.9, f: (u) => 240 + 150 * u, q: 1.2, amp: (u) => e(u) * g(i++), flutter: 0.1 }); }); mix(B, 0.4, (C) => { let i = 0; const g = grip(R, B.sr, 12, 26, B.o.length); band(C, { dur: 1.9, f: (u) => 950 + 450 * u, q: 2, amp: (u) => e(u) * g(i++) }); }); mix(B, 0.6, (C) => band(C, { dur: 1.9, f: 70, q: 0.7, amp: e })); mix(B, 0.4, (C) => ticks(C, { at: 0.15, dur: 1.6, n: 9, f: [500, 6000], t0: 0.1, bias: 1 })); }],
  fallBody: [2, 1.35, (B) => { const R = B.R; mix(B, 0.45, (C) => { thump(C, { f0: 85, f1: 36, tau: 0.035, dec: 0.09, drive: 2.2 }); }); mix(B, 1, (C) => lpn(C, { f: 120, tau: 0.1 })); mix(B, 0.8, (C) => ring(C, lows(R, 38, 190, 8, 0.22))); mix(B, 0.8, (C) => ticks(C, { dur: 0.55, n: 11, f: [450, 6000], t0: 0.14, modes: 12, bias: 1.4 })); mix(B, 0.5, (C) => lpn(C, { dur: 1.3, f: 90, amp: (u) => Math.exp(-u * 4), atk: 0.03 })); mix(B, 0.3, (C) => crackle(C, { at: 0.05, dur: 0.8, n: 22, tau: [0.0003, 0.0008], hp: 4500, lp: 12000, bias: 1.5 })); }],
  hurtBody: [3, 0.8, (B) => { const R = B.R, k = 0.9 + 0.2 * R(); mix(B, 0.45, (C) => thump(C, { f0: 120, f1: 44, tau: 0.03, dec: 0.07, drive: 2.4 })); mix(B, 1, (C) => lpn(C, { f: 170, tau: 0.07 })); mix(B, 0.8, (C) => ring(C, lows(R, 50, 240, 8, 0.17))); mix(B, 0.75, (C) => burst(C, { tau: 0.002, hp: 900, lp: 6000 })); mix(B, 0.62, (C) => ring(C, plate(R, { f0: 380, f1: 3200, n: 24, t0: 0.2, tilt: 1200 })));
    mix(B, 0.09, (C) => ring(C, plate(R, { f0: 2300, f1: 5400, n: 16, t0: 0.9, tc: 9000, tilt: 3500, skew: 1 }), 0.004, 0.02)); for (const [f, q, lv] of [[300, 3, 1], [820, 3, 0.5]]) mix(B, lv * 0.34, (C) => band(C, { at: 0.03, dur: 0.24, f: (u) => f * k * (1.05 - 0.2 * u), q, amp: (u) => Math.min(1, u / 0.1) * Math.exp(-u * 3.5) })); }],
  mega: [2, 1.9, (B) => { const R = B.R; mix(B, 1.2, (C) => burst(C, { tau: 0.0025, hp: 1500, lp: 11500 })); mix(B, 0.6, (C) => thump(C, { f0: 70, f1: 27, tau: 0.06, dec: 0.22, drive: 2.6 })); mix(B, 1, (C) => lpn(C, { f: 120, tau: 0.2 })); mix(B, 0.8, (C) => ring(C, lows(R, 30, 200, 10, 0.5))); mix(B, 0.8, (C) => ring(C, plate(R, { f0: 450, f1: 8000, n: 40, t0: 0.55 }))); mix(B, 0.6, (C) => ring(C, bar(R, { f1: 1.19, k0: 5, k1: 46, strike: 0.55, tilt: 1500, t1: 1.7, tc: 1500, twin: 0.5 }))); mix(B, 0.5, (C) => ring(C, bar(R, { f1: 3.23, k0: 6, k1: 30, strike: 0.7, tilt: 3000, t1: 1.3, tc: 2000 })));
    mix(B, 0.5, (C) => lpn(C, { dur: 1.2, f: (u) => 8000 * Math.exp(-12 * u) + 250, amp: (u) => Math.exp(-u * 6) })); mix(B, 0.3, (C) => ticks(C, { at: 0.1, dur: 0.85, n: 14, f: [600, 6500], t0: 0.1 })); }],
  // ── the pilgrim's own
  hum: [2, 1.35, (B) => { const R = B.R, o = B.o; mix(B, 1, (C) => { ring(C, bar(R, { f1: 3.23 * (0.97 + 0.06 * R()), k0: 6, k1: 22, strike: 0.62, tilt: 1800, t1: 1.8, tc: 2600, twin: 0.6 })); C.o.reverse(); const n = C.o.length, f = Math.round(0.035 * C.sr); for (let i = 0; i < f; i++) C.o[n - 1 - i] *= i / f; }); mix(B, 0.4, (C) => band(C, { dur: 1.3, f: (u) => 300 + 1100 * u * u, q: 1.2, amp: (u) => u * u * (u > 0.97 ? (1 - u) * 33 : 1) })); void o; }],
  dry: [2, 0.09, (B) => { const R = B.R; mix(B, 1, (C) => lpn(C, { f: 520, tau: 0.012, atk: 0.0008 })); mix(B, 0.6, (C) => ring(C, wood(R, 200 + 40 * R(), 0.035).slice(0, 4))); }],
  // ── bells and the ring's small magics
  bell: [1, 8, (B) => { const R = B.R; mix(B, 1, (C) => ring(C, bellModes(R, 98))); mix(B, 0.16, (C) => ring(C, plate(R, { f0: 1200, f1: 5200, n: 14, t0: 0.5, tc: 4000 }))); mix(B, 0.5, (C) => burst(C, { tau: 0.005, hp: 300, lp: 3500 })); mix(B, 0.4, (C) => lpn(C, { f: 200, tau: 0.03 })); }],
  handbell: [2, 1.9, (B) => { const R = B.R; mix(B, 1, (C) => ring(C, bellModes(R, 560 + 110 * R(), 0.24), 0, 0.004)); mix(B, 0.25, (C) => burst(C, { tau: 0.002, hp: 1500, lp: 8000 })); }],
  gong: [2, 1.6, (B) => { const R = B.R; mix(B, 1, (C) => ring(C, plate(R, { f0: 130 + 40 * R(), f1: 2700, n: 32, t0: 1.5, tc: 700, tilt: 500, skew: 1.3 }), 0, 0.008)); mix(B, 0.4, (C) => lpn(C, { f: 260, tau: 0.05 })); }],
  aura: [2, 1.35, (B) => { const s = (u) => bell(Math.pow(u, 0.8)); mix(B, 1, (C) => band(C, { dur: 1.3, f: (u) => 600 + 1600 * u, q: 1.1, amp: (u) => Math.pow(s(u), 1.2), flutter: 0.08 })); mix(B, 0.35, (C) => band(C, { dur: 1.3, f: (u) => 2800 + 1500 * u, q: 2, amp: (u) => s(u) ** 2 })); mix(B, 0.3, (C) => lpn(C, { dur: 1.3, f: 240, amp: s, brown: true, atk: 0.05 })); }],
  rune: [4, 0.14, (B) => { const R = B.R, up = R() < 0.5; mix(B, 1, (C) => band(C, { dur: 0.13, f: (u) => (up ? 2200 + 2100 * u : 4300 - 2100 * u), q: 2.5, amp: (u) => bell(Math.pow(u, 0.7)) })); mix(B, 0.4, (C) => crackle(C, { at: 0.02, dur: 0.09, n: 3, hp: 3000, lp: 9500 })); }],
  puff: [2, 0.34, (B) => { mix(B, 1, (C) => lpn(C, { dur: 0.32, f: (u) => 3000 * Math.exp(-4 * u) + 280, amp: (u) => Math.min(1, u / 0.03) * Math.exp(-u * 5) })); mix(B, 0.35, (C) => crackle(C, { dur: 0.2, n: 5, hp: 1800, lp: 7000 })); }],
  fireball: [2, 1.05, (B) => { mix(B, 0.7, (C) => band(C, { dur: 0.3, f: (u) => 300 + 2300 * u * u, q: 1.2, amp: (u) => u * u, flutter: 0.1 })); mix(B, 0.45, (C) => thump(C, { at: 0.3, f0: 80, f1: 34, tau: 0.04, dec: 0.12, drive: 2 })); mix(B, 0.8, (C) => lpn(C, { at: 0.3, f: 130, tau: 0.12 })); mix(B, 1, (C) => lpn(C, { at: 0.3, dur: 0.72, f: (u) => 6000 * Math.exp(-9 * u) + 300, amp: (u) => Math.exp(-u * 5) })); mix(B, 0.3, (C) => crackle(C, { at: 0.3, dur: 0.6, n: 24, hp: 1500, lp: 7500, bias: 1.8 })); }],
};

const PCM = new Map();     // sample rate | name | variant → samples
/** The samples of one variant, made on the spot if they are not made yet. */
function pcm(sr, name, v) {
  const key = `${sr}|${name}|${v}`; let p = PCM.get(key); if (p) return p;
  const [, dur, make] = RECIPES[name], o = new Float32Array(Math.ceil(dur * sr)); let h = 2166136261; for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  make({ o, sr, R: rnd(h + v * 7919) }, v);
  let pk = 0; for (let i = 0; i < o.length; i++) { const a = o[i] < 0 ? -o[i] : o[i]; if (a > pk) pk = a; }
  const k = pk > 0 ? 0.92 / pk : 0, fo = Math.min(o.length, Math.round(0.006 * sr)), fi = Math.min(o.length, Math.round(0.0003 * sr));
  for (let i = 0; i < o.length; i++) o[i] *= k; for (let i = 0; i < fi; i++) o[i] *= i / fi; for (let i = 0; i < fo; i++) o[o.length - 1 - i] *= i / fo;
  PCM.set(key, o); return o;
}
// the order they are needed in: what a first exchange uses comes first, the victory bell last
const ORDER = ['whS', 'whU', 'whD', 'stomp', 'tick', 'rattle', 'moanDeep', 'grind', 'breathIn', 'heave', 'whG', 'whGh', 'spark', 'blade', 'great', 'zing', 'thud', 'plate', 'boss', 'hurtBody', 'lurch', 'creak', 'moan', 'breathOut', 'whDodge', 'drag', 'crack', 'dry', 'hum', 'mega', 'roarUp', 'boom', 'fallBody', 'splinter', 'rune', 'puff', 'aura', 'handbell', 'gong', 'fireball', 'bell'];
const WARM = new Set();
/**
 * Make everything for this sample rate ahead of need, so that no blow waits on arithmetic. It is done on another thread
 * (this same module, run as a worker); where that is not possible, a variant at a time in idle moments. Anything asked
 * for before it has arrived is simply made on the spot.
 */
function warm(sr) {
  if (WARM.has(sr) || typeof setTimeout === 'undefined') return; WARM.add(sr);
  const jobs = []; for (const name of ORDER) for (let v = 0; v < RECIPES[name][0]; v++) jobs.push([name, v]);
  const slow = () => { const step = () => { const t0 = Date.now(); while (jobs.length && Date.now() - t0 < 4) { const [n, v] = jobs.shift(); pcm(sr, n, v); } if (jobs.length) setTimeout(step, 60); }; setTimeout(step, 300); };
  try {
    const w = new Worker(new URL(import.meta.url), { type: 'module' }); let got = 0;
    w.onmessage = (e) => { const key = `${sr}|${e.data.name}|${e.data.v}`; if (!PCM.has(key)) PCM.set(key, new Float32Array(e.data.buf)); if (++got >= jobs.length) w.terminate(); };
    w.onerror = () => { w.terminate(); slow(); };
    w.postMessage({ sr, jobs });
  } catch (e) { slow(); }
}
if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = (e) => { const { sr, jobs } = e.data; for (const [name, v] of jobs) { const p = pcm(sr, name, v); PCM.delete(`${sr}|${name}|${v}`); self.postMessage({ name, v, buf: p.buffer }, [p.buffer]); } };
const TURN = {};           // name → the variant used last
const SAMPLES = { asked: false, ev: {} };   // event → [AudioBuffer]: recordings that stand in for the synthesis
/** For tools (tools/sfxcheck.js, node): the recipes and the arithmetic, without any audio context. */
export const foundry = { RECIPES, pcm, ORDER };

// ───────────────────────────────────────────────── playing them ─────────────────────────────────────────────────
const dB = (x) => Math.pow(10, x / 20), jit = (d) => 1 + (Math.random() - 0.5) * 2 * d;

export class Sfx {
  constructor(ambience) {
    this.a = ambience; this.mix = null; this.bufs = new Map(); this.vol = 1; this.out = null;
    if (typeof setInterval !== 'undefined') { const t = setInterval(() => { if (this.a && this.a.ctx) { clearInterval(t); void this.ok; } }, 500); }   // start making the sounds as soon as there is audio at all
  }
  /** The fight's sounds against everything else (0…1.5). */
  setVolume(v) { this.vol = v; if (this.out) this.out.gain.setTargetAtTime(1.5 * v, this.a.ctx.currentTime, 0.04); }
  get ok() { if (!(this.a && this.a.ctx)) return false; if (!this.mix) this._build(); return true; }
  _build() {
    const ctx = this.a.ctx, G = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    // four ways in: `hi` (what must be heard: a parry, a wound), `lo` (everything a parry may push down), `near` (the pilgrim's own
    // hands and body: hardly any of the bridge in it), `dry` (none at all)
    this.hi = G(1); this.lo = G(1); this.near = G(1); this.dry = G(1); this.duck = G(1); const mix = this.mix = G(1), er = G(1), comp = ctx.createDynamicsCompressor(), out = G(1.5);
    // quiet things pass untouched; the loud ones are pressed together above −12 dB (3:1), which is what makes a heavy hit sound heavy rather than merely louder
    comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.16;
    this.lo.connect(this.duck); this.duck.connect(mix); this.hi.connect(mix); mix.connect(comp); mix.connect(er); this.near.connect(comp); const nearEr = G(0.3); this.near.connect(nearEr); nearEr.connect(er); this.dry.connect(comp); comp.connect(out); out.connect(this.a.master); this.out = out; out.gain.value = 1.5 * this.vol;
    // the bridge: stone underfoot, a parapet close on either hand, their second bounces, and — late, dull and spread — the gatehouse a long way ahead
    for (const [ms, db, pan, lp] of [[4.6, -10, 0, 5200], [13.1, -11.5, -0.85, 4200], [16.4, -12, 0.85, 4200], [29, -18, -0.5, 3000], [37, -19, 0.55, 3000], [538, -33, -0.2, 1200], [583, -33, 0.3, 1100]]) {
      const d = ctx.createDelay(1), f = ctx.createBiquadFilter(), g = G(dB(db)), p = ctx.createStereoPanner(); d.delayTime.value = ms / 1000; f.type = 'lowpass'; f.frequency.value = lp; p.pan.value = pan; er.connect(d); d.connect(f); f.connect(g); g.connect(p); p.connect(comp);
    }
    this.send = G(0.3); mix.connect(this.send); this.send.connect(this.a.verb);      // what little tail there is in the open
    this.far = G(1); this.far.connect(this.a.verb);                                  // (for the one thing that is far away: the bell)
    warm(ctx.sampleRate); this._samples();
  }
  /** Recordings, if any are listed in assets/sfx/manifest.json: { "parry": ["parry_1.ogg", …], … } beside it. */
  _samples() {
    if (SAMPLES.asked || typeof fetch === 'undefined') return; SAMPLES.asked = true; const ctx = this.a.ctx, base = 'assets/sfx/';
    fetch(base + 'manifest.json').then((r) => (r.ok ? r.json() : {})).then((man) => { for (const [ev, files] of Object.entries(man || {})) for (const file of [].concat(files)) fetch(base + file).then((r) => (r.ok ? r.arrayBuffer() : null)).then((ab) => ab && ctx.decodeAudioData(ab)).then((b) => { if (b) (SAMPLES.ev[ev] = SAMPLES.ev[ev] || []).push(b); }).catch(() => {}); }).catch(() => {});
  }
  _turn(key, n) { const last = TURN[key] ?? -1, k = (last + 1 + (n > 2 && Math.random() < 0.34 ? 1 : 0)) % n; TURN[key] = k; return k; }   // in rotation, sometimes skipping one: never the same twice running
  _buf(name) {
    const ctx = this.a.ctx, sr = ctx.sampleRate, v = this._turn(name, RECIPES[name][0]), key = name + v; let b = this.bufs.get(key);
    if (!b) { const p = pcm(sr, name, v); b = ctx.createBuffer(1, p.length, sr); b.copyToChannel(p, 0); this.bufs.set(key, b); }
    return b;
  }
  /**
   * One voice. o: { g: level, r: pitch (1 = as made), j: how far the pitch may stray, pan, to + over: the pan it travels to and the seconds it takes,
   * at: seconds from now, bus: 'hi' | 'lo' | 'near' | 'dry', hold + fade: let it ring `hold` s then pull it down with this time-constant,
   * in: fade-in seconds, lp / hp: Hz, far: send to the long reverb }
   */
  _v(name, o = {}, buffer = null) {
    const ctx = this.a.ctx, t = ctx.currentTime + (o.at || 0), s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), lv = (o.g ?? 1) * dB((Math.random() - 0.5) * 2.4);
    s.buffer = buffer || this._buf(name); s.playbackRate.value = (o.r ?? 1) * jit(o.j ?? 0.04); let n = s;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; n.connect(f); n = f; }
    if (o.hp) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = o.hp; n.connect(f); n = f; }
    if (o.in) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(lv, t + o.in); } else g.gain.setValueAtTime(lv, t);
    if (o.fade) g.gain.setTargetAtTime(0, t + (o.hold || 0) + (o.in || 0), o.fade);
    const pan = Math.max(-1, Math.min(1, (o.pan || 0) + (Math.random() - 0.5) * 0.12)); p.pan.setValueAtTime(pan, t); if (o.to !== undefined) p.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, o.to)), t + (o.over || 0.2));
    n.connect(g); g.connect(p); p.connect(this[o.bus || 'lo']); if (o.far) { const w = ctx.createGain(); w.gain.value = o.far; p.connect(w); w.connect(this.far); }
    s.start(t);
  }
  /** A recording in place of the synthesis, if the manifest has one for this event. */
  _rec(ev, o = {}) { const list = SAMPLES.ev[ev]; if (!list || !list.length) return false; this._v(null, { j: 0.03, ...o }, list[this._turn('rec:' + ev, list.length)]); return true; }
  /** Push everything else down for a moment. */
  _duck(depth = 0.45, hold = 0.22) { const t = this.a.ctx.currentTime, g = this.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.008); g.setTargetAtTime(1, t + hold, 0.09); }

  // ── the pilgrim's sword and body
  /** The pilgrim's own cut through the air; it crosses the head the way the blade does. */
  swing(dir, pan = 0) {
    if (!this.ok) return; const side = dir === 'J' ? [0.6, -0.6] : dir === 'L' ? [-0.6, 0.6] : [pan + 0.15, pan + 0.05];
    if (this._rec('swing', { g: 0.3, pan: side[0], to: side[1], over: 0.16, bus: 'near' })) return;
    this._v(dir === 'I' ? 'whU' : dir === 'K' ? 'whD' : 'whS', { g: G.swing, j: 0.07, pan: side[0], to: side[1], over: 0.16, bus: 'near' }); this._v('tick', { g: G.swing * 0.1, r: 1.3, pan: 0.3, bus: 'near' });
  }
  /** enemy false: the pilgrim's quick step aside (cloth and air). enemy true: the foe's great blade coming, from `pan` across; heavy: the slower, lower one. */
  whoosh(enemy = false, delay = 0, heavy = false, pan = 0) {
    if (!this.ok) return;
    if (!enemy) { if (this._rec('dodge', { g: 0.3, at: delay, bus: 'near' })) return; this._v('whDodge', { g: G.dodge, j: 0.08, at: delay, pan: pan * 0.5, bus: 'near' }); this._v('rattle', { g: G.dodge * 0.2, r: 1.25, at: delay + 0.03, bus: 'near' }); return; }
    if (this._rec(heavy ? 'whoosh_heavy' : 'whoosh', { g: 0.5, at: delay, pan, to: -pan * 0.3, over: 0.3 })) return;
    const w = WEAPON[this.weapon] || WEAPON.sword;            // what it swings: a pole is longer and lower in the air than a sword, a pair of hooks shorter and higher
    this._v(heavy ? 'whGh' : 'whG', { g: (heavy ? G.whooshHeavy : G.whoosh) * w.g, r: w.r, j: 0.06, at: delay, pan: pan * 0.9, to: -pan * 0.3, over: (heavy ? 0.4 : 0.32) / w.r });
  }
  /** A blow is being gathered: the great sword heaved up, the harness shifting under it. red: no steel in it (the boot): only the body's lurch. heavy: longer and lower. */
  tell(red = false, heavy = false, pan = 0) {
    if (!this.ok) return; if (this._rec(red ? 'tell_body' : heavy ? 'tell_heavy' : 'tell', { g: 0.3, pan })) return;
    if (red) { this._v('lurch', { g: G.tell * 0.9, r: heavy ? 0.85 : 1, pan, hold: 0.3, fade: 0.25 }); this._v('creak', { g: G.tell * 0.6, r: 0.8, at: 0.05, pan }); return; }
    const w = WEAPON[this.weapon] || WEAPON.sword;
    this._v('heave', { g: G.tell * (heavy ? 1.25 : 1) * w.g, r: (heavy ? 0.82 : 1) * w.r, pan }); this._v('rattle', { g: G.tell * 0.2, r: (heavy ? 0.8 : 1) * w.r, at: 0.08, pan });
  }
  /** A string begins: a breath drawn inside the helm, the harness settling into its ward. */
  ready(n = 2, pan = 0) { if (!this.ok) return; if (this._rec('ready', { g: 0.3, pan })) return; this._v('breathIn', { g: G.ready * (1 + 0.06 * n), pan }); this._v('rattle', { g: G.ready * 0.4, at: 0.05, pan }); this._v('creak', { g: G.ready * 0.4, at: 0.14, pan }); }
  /** The hollow harness groans. */
  groan(deep = false, pan = 0) { if (!this.ok) return; if (this._rec(deep ? 'groan_deep' : 'groan', { g: 0.4, pan })) return; this._v(deep ? 'moanDeep' : 'moan', { g: deep ? G.groanDeep : G.groan, j: 0.07, pan }); this._v(deep ? 'lurch' : 'rattle', { g: (deep ? G.groanDeep : G.groan) * 0.2, at: 0.06, pan }); }

  // ── steel meeting steel
  /** The pilgrim's swing stopped dead by the foe's guard. */
  clang(pan = 0) {
    if (!this.ok) return; if (this._rec('clang', { g: 0.6, pan, bus: 'hi' })) return; const k = G.clang;
    this._v('spark', { g: 0.17 * k, pan, bus: 'hi' }); this._v('blade', { g: 0.14 * k, pan: pan + 0.15, bus: 'hi', hold: 0.06, fade: 0.11 }); this._v('great', { g: 0.1 * k, r: 1.06, pan: pan - 0.1, bus: 'hi', hold: 0.05, fade: 0.14 }); this._v('thud', { g: 0.07 * k, r: 1.3, pan, bus: 'hi' });
  }
  /** A swing that glances off the guard and still takes a little: lighter and scratchier than a clang. */
  chip(pan = 0) {
    if (!this.ok) return; if (this._rec('chip', { g: 0.4, pan, bus: 'hi' })) return; const k = G.chip;
    this._v('zing', { g: 0.1 * k, j: 0.1, pan, to: pan + 0.2, over: 0.15, bus: 'hi' }); this._v('blade', { g: 0.05 * k, r: 1.12, pan: pan + 0.15, bus: 'hi', hp: 1400, hold: 0.02, fade: 0.06 }); this._v('plate', { g: 0.05 * k, r: 1.25, at: 0.012, pan, bus: 'hi' }); this._v('spark', { g: 0.05 * k, pan, bus: 'hi' });
  }
  /** A cut that reaches it while it is busy with a blow of its own: the edge raking across plate. */
  scratch(pan = 0) {
    if (!this.ok) return; if (this._rec('scratch', { g: 0.4, pan, bus: 'hi' })) return; const k = G.scratch;
    this._v('plate', { g: 0.1 * k, r: 1.15, pan, bus: 'hi' }); this._v('zing', { g: 0.085 * k, r: 0.85, j: 0.1, at: 0.008, pan, bus: 'hi' }); this._v('spark', { g: 0.06 * k, pan, bus: 'hi' }); this._v('tick', { g: 0.03 * k, at: 0.05, pan });
  }
  /**
   * The parry. fill (0…1): how full the foe's hidden measure now is — both blades ring higher and the edges sing longer as it
   * fills, so the ear learns how close the guard is to giving way. great: the clean one.
   */
  parry(great = false, fill = 0, pan = 0) {
    if (!this.ok) return; const f = clamp01(fill || 0), up = 1 + 0.11 * f + (great ? 0.035 : 0), k = great ? G.parryGreat : G.parry; this._duck(great ? 0.35 : 0.45, great ? 0.34 : 0.24);
    if (this._rec(great ? 'parry_great' : 'parry', { g: 1, r: up, pan, bus: 'hi' })) return;
    this._v('spark', { g: 0.42 * k, r: up, pan, bus: 'hi' });
    this._v('blade', { g: 0.36 * k, r: up, pan: pan + 0.22, bus: 'hi', ...(great ? {} : { hold: 0.28, fade: 0.3 }) });
    this._v('great', { g: 0.3 * k, r: 1 + 0.07 * f, pan: pan - 0.18, bus: 'hi', ...(great ? {} : { hold: 0.2, fade: 0.32 }) });
    this._v('zing', { g: (0.14 + 0.12 * f) * k, r: 1 + 0.16 * f, j: 0.08, at: 0.012, pan: pan - 0.05, to: pan + 0.3, over: 0.2, bus: 'hi' });
    this._v('thud', { g: 0.2 * k, pan, bus: 'hi' });
    if (great) { this._v('blade', { g: 0.13 * k, r: up * 1.5, at: 0.004, pan: pan - 0.3, bus: 'hi' }); this._v('spark', { g: 0.18 * k, r: 0.8, at: 0.006, pan, bus: 'hi' }); }
  }
  /** Steel into plate while its guard is down. heavy: the last hit of a pattern. */
  hit(heavy = false, pan = 0) {
    if (!this.ok) return; if (heavy) this._duck(0.55, 0.2); if (this._rec(heavy ? 'hit_heavy' : 'hit', { g: 0.8, pan, bus: 'hi' })) return; const k = heavy ? G.hitHeavy : G.hit;
    this._v('plate', { g: 0.22 * k, r: heavy ? 0.92 : 1.05, pan, bus: 'hi' }); this._v('thud', { g: 0.17 * k, r: heavy ? 0.82 : 1.05, pan, bus: 'hi' }); this._v('spark', { g: 0.1 * k, pan, bus: 'hi' }); this._v('blade', { g: 0.055 * k, pan: pan + 0.2, bus: 'hi', hold: 0.03, fade: 0.08 });
    if (heavy) { this._v('plate', { g: 0.11 * k, r: 0.68, at: 0.006, pan: pan - 0.15, bus: 'hi' }); this._v('rattle', { g: 0.03 * k, r: 0.85, at: 0.05, pan }); this._v('great', { g: 0.025 * k, at: 0.01, pan, hold: 0.1, fade: 0.2 }); } else this._v('tick', { g: 0.03 * k, at: 0.04, pan });
  }
  /** The foe's blade on the pilgrim's shield. */
  block(heavy = false, pan = 0) {
    if (!this.ok) return; if (this._rec(heavy ? 'block_heavy' : 'block', { g: 0.8, pan, bus: 'hi' })) return; const k = heavy ? G.blockHeavy : G.block;
    this._v('boss', { g: 0.33 * k, r: heavy ? 0.86 : 1, pan: pan - 0.2, bus: 'hi' }); this._v('thud', { g: 0.2 * k, r: heavy ? 0.85 : 1, pan, bus: 'hi' }); this._v('great', { g: 0.09 * k, pan: pan - 0.1, bus: 'hi', hold: 0.06, fade: 0.16 }); this._v('rattle', { g: 0.03 * k, r: 1.2, at: 0.04, pan: 0.1, bus: 'near' });
  }
  shieldBreak(pan = 0) { if (!this.ok) return; this._duck(0.5, 0.3); if (this._rec('shield_break', { g: 1, pan, bus: 'hi' })) return; this.block(true, pan); this._v('splinter', { g: G.shieldBreak, at: 0.012, pan: pan - 0.2, bus: 'hi' }); this._v('boss', { g: G.shieldBreak * 0.5, r: 0.7, at: 0.03, pan: pan - 0.3, bus: 'hi' }); }
  /** The pilgrim is struck: the weight of it, their own plate knocked, breath driven out. */
  hurt(pan = 0) { if (!this.ok) return; this._duck(0.4, 0.3); if (this._rec('hurt', { g: 1, pan: pan * 0.4, bus: 'near' })) return; this._v('hurtBody', { g: G.hurt, pan: pan * 0.4, bus: 'near' }); this._v('great', { g: G.hurt * 0.1, pan, bus: 'hi', hold: 0.05, fade: 0.12 }); this._v('rattle', { g: G.hurt * 0.05, at: 0.06, pan: -0.2, bus: 'near' }); }
  /** A missed blow bites the stones. */
  thud(pan = 0) { if (!this.ok) return; if (this._rec('thud', { g: 0.6, pan })) return; this._v('stomp', { g: G.thud, r: 0.8, pan, bus: 'hi' }); this._v('great', { g: G.thud * 0.45, r: 0.95, pan, bus: 'hi', hold: 0.08, fade: 0.2 }); this._v('zing', { g: G.thud * 0.13, r: 0.6, at: 0.01, pan }); }

  // ── the foe's body
  /** Its footfall: the weight, grit under the sabaton, the harness settling. gain falls with distance. */
  tread(gain = 1, pan = 0) { if (!this.ok || gain < 0.02) return; if (this._rec('tread', { g: 0.4 * gain, pan })) return; this._v('stomp', { g: G.tread * gain, j: 0.08, pan }); this._v('tick', { g: G.tread * 0.14 * gain, at: 0.03 + Math.random() * 0.02, pan }); }
  /** A piece of the fallen harness striking the stones. */
  clatter(gain = 1, delay = 0, pan = 0) { if (!this.ok || gain < 0.02) return; if (this._rec('clatter', { g: 0.4 * gain, at: delay, pan })) return; this._v('plate', { g: G.clatter * gain, r: 0.7 + Math.random() * 0.9, j: 0, at: delay, pan: pan + (Math.random() - 0.5) * 0.5 }); this._v('tick', { g: G.clatter * 0.3 * gain, at: delay + 0.03 + Math.random() * 0.04, pan }); }
  /** It gets up from its knee: stone and iron grinding, plates knocking home one after another, the first breath. */
  rise(pan = 0) {
    if (!this.ok) return; if (this._rec('rise', { g: 0.6, pan })) return; const k = G.rise;
    this._v('grind', { g: 0.2 * k, pan }); this._v('moanDeep', { g: 0.12 * k, at: 0.3, pan }); for (let i = 0; i < 5; i++) this._v(i % 2 ? 'rattle' : 'tick', { g: 0.05 * k, r: 0.8 + Math.random() * 0.4, at: 0.25 + i * 0.32 + Math.random() * 0.1, pan }); this._v('breathIn', { g: 0.07 * k, at: 1.5, pan });
  }
  /** Its guard gives way: the whole harness lurches, the sword's point drags on the stones, breath goes out of it. */
  stagger(pan = 0) { if (!this.ok) return; if (this._rec('stagger', { g: 0.6, pan })) return; const k = G.stagger; this._v('lurch', { g: 0.24 * k, pan, bus: 'hi' }); this._v('drag', { g: 0.1 * k, at: 0.08, pan: pan - 0.15, to: pan - 0.4, over: 0.4 }); this._v('breathOut', { g: 0.1 * k, at: 0.04, pan }); this._v('stomp', { g: 0.14 * k, at: 0.12, pan }); }
  /** The guard breaking: the crack of it, then the stagger. */
  breakGuard(pan = 0) { if (!this.ok) return; this._duck(0.5, 0.3); if (this._rec('break', { g: 1, pan, bus: 'hi' })) return; this._v('crack', { g: G.crack, pan, bus: 'hi' }); this.stagger(pan); }

  // ── wrath
  /** The pilgrim's wrath has just filled: the blade begins to hum. */
  wrathReady() { if (!this.ok) return; if (this._rec('wrath_ready', { g: 0.2, bus: 'near' })) return; this._v('hum', { g: G.wrathReady, pan: 0.25, bus: 'near' }); }
  /** Wrath asked for before it is there: a dull dry knock. */
  deny() { if (!this.ok) return; if (this._rec('deny', { g: 0.2, bus: 'dry' })) return; this._v('dry', { g: G.deny, pan: 0.2, bus: 'dry' }); }
  /** The charged blow lands: the heaviest thing in the fight. */
  wrathStrike(pan = 0, delay = 0) {
    if (!this.ok) return; this._duck(0.3, 0.55); if (this._rec('wrath_strike', { g: 1, at: delay, pan, bus: 'hi' })) return; const k = G.wrathStrike;
    this._v('mega', { g: 1.4 * k, at: delay, pan, bus: 'hi' }); this._v('spark', { g: 0.6 * k, at: delay, pan, bus: 'hi' }); this._v('plate', { g: 0.4 * k, r: 0.7, at: delay + 0.004, pan: pan - 0.2, bus: 'hi' }); this._v('blade', { g: 0.3 * k, at: delay, pan: pan + 0.25, bus: 'hi' }); this._v('lurch', { g: 0.12 * k, at: delay + 0.08, pan });
  }
  /** The pilgrim lets the wrath go: the blade drawn back, its hum rising — and (unless strike is false, when wrathStrike() is to be called at the moment of contact) the blow 0.42 s later. */
  wrath(strike = true, pan = 0) {
    if (!this.ok) return; if (!this._rec('wrath', { g: 0.4, bus: 'near' })) { this._v('hum', { g: G.wrath, r: 2.6, j: 0.03, pan: 0.2, bus: 'near' }); this._v('whU', { g: G.wrath * 1.1, r: 0.62, at: 0.12, pan: 0.3, to: -0.1, over: 0.3, bus: 'near' }); }
    if (strike) this.wrathStrike(pan, 0.42);
  }

  // ── the ring's small magics
  cast(kind, pan = 0) {
    if (!this.ok) return; if (this._rec('cast_' + kind, { g: 0.5, pan })) return; const k = G.cast;
    if (kind === 'heal') { this._v('aura', { g: 0.12 * k, bus: 'near' }); this._v('handbell', { g: 0.1 * k, at: 0.25, pan: 0.15, bus: 'near' }); this._v('breathIn', { g: 0.03 * k, r: 1.3, bus: 'near' }); return; }
    if (kind === 'ward') { this._v('gong', { g: 0.14 * k, pan: -0.25, bus: 'near' }); this._v('aura', { g: 0.07 * k, r: 0.8, bus: 'near' }); return; }
    this._v('fireball', { g: 0.42 * k, pan: 0.2, to: pan, over: 0.3, bus: 'hi' }); this._v('roarUp', { g: 0.08 * k, r: 1.4, pan: 0.2 });
  }
  fizzle() { if (!this.ok) return; if (this._rec('fizzle', { g: 0.2, bus: 'near' })) return; this._v('puff', { g: G.fizzle, bus: 'near' }); }
  /** A stroke of a rune drawn with the sword's point: air, and a spark or two. No note. */
  stroke(i = 0) { if (!this.ok) return; if (this._rec('stroke', { g: 0.2, bus: 'near' })) return; this._v('rune', { g: G.stroke, r: 0.94 + 0.03 * (i % 4), j: 0.06, pan: (Math.random() - 0.5) * 0.5, bus: 'near' }); }

  // ── the stages, the ends
  /** A stage of the fight ends: the fire in it gathers… */
  surge(pan = 0) { if (!this.ok) return; if (this._rec('surge', { g: 0.6, pan })) return; const k = G.surge; this._v('roarUp', { g: 0.26 * k, pan, bus: 'hi' }); this._v('lurch', { g: 0.07 * k, r: 0.85, pan }); this._v('moanDeep', { g: 0.12 * k, at: 0.1, pan }); }
  /** …and bursts out. */
  blast(pan = 0) { if (!this.ok) return; this._duck(0.4, 0.5); if (this._rec('blast', { g: 1, pan, bus: 'hi' })) return; const k = G.blast; this._v('boom', { g: 1.4 * k, pan, bus: 'hi' }); this._v('great', { g: 0.1 * k, r: 0.9, at: 0.03, pan }); this._v('lurch', { g: 0.12 * k, at: 0.1, pan }); }
  /** The bell that had never rung: far off, in the keep. */
  bell() { if (!this.ok) return; if (this._rec('bell', { g: 0.6, far: 0.9 })) return; this._v('bell', { g: G.bell, j: 0, pan: -0.15, lp: 4200, far: 0.9, bus: 'hi' }); }
  /** A bell rung in anger an arm's length away (the king's): the hand-bell struck hard, a deeper one under it, and the air it pushes. */
  toll(pan = 0, deep = false, gain = 1) { if (!this.ok) return; if (gain > 0.8) this._duck(0.45, 0.4); if (this._rec(deep ? 'toll_deep' : 'toll', { g: 0.9 * gain, pan, bus: 'hi' })) return; const k = G.toll * gain;
    if (deep) { this._v('bell', { g: 0.9 * k, r: 1.25, j: 0, pan, lp: 5200, bus: 'hi' }); this._v('boom', { g: 0.8 * k, r: 1.1, pan, bus: 'hi' }); return; }      // (deep: the bell-ringer's own head, a great bell struck at arm's length)
    this._v('handbell', { g: 0.5 * k, r: 0.62, j: 0, pan, bus: 'hi' }); this._v('handbell', { g: 0.3 * k, r: 0.31, j: 0, at: 0.004, pan, bus: 'hi' }); this._v('boom', { g: 0.5 * k, r: 1.6, pan, bus: 'hi' }); }
  /** A chest's lid thrown back: old hinges, the lid's weight against its stay. */
  chest(pan = 0) { if (!this.ok) return; if (this._rec('chest', { g: 0.5, pan, bus: 'near' })) return; const k = G.chest; this._v('creak', { g: 0.5 * k, r: 0.72, pan, bus: 'near' }); this._v('lurch', { g: 0.1 * k, r: 1.2, at: 0.05, pan, bus: 'near' }); this._v('stomp', { g: 0.12 * k, r: 1.5, at: 0.3, pan, bus: 'near' }); }
  /** Gold taken up: a few coins against each other. */
  coins(gain = 1, pan = 0) { if (!this.ok) return; if (this._rec('coins', { g: 0.4 * gain, pan, bus: 'near' })) return; const k = G.coins * gain; for (let i = 0; i < 5; i++) this._v('tick', { g: k * (0.5 + 0.5 * Math.random()), r: 1.5 + Math.random() * 1.1, at: 0.02 + i * 0.045 + Math.random() * 0.02, pan: pan + (Math.random() - 0.5) * 0.3, bus: 'near' }); this._v('handbell', { g: 0.035 * k, r: 2.6, at: 0.03, pan, bus: 'near' }); }
  /** A body in armour going down on stone (the pilgrim's, or the foe's harness coming apart). */
  fall(pan = 0) { if (!this.ok) return; if (this._rec('fall', { g: 0.8, pan })) return; this._v('fallBody', { g: G.fall, pan, bus: 'hi' }); this._v('breathOut', { g: G.fall * 0.14, r: 0.8, at: 0.02, pan }); }
}
// What the foe swings (duel.js sets `sfx.weapon` when a fight begins): how its passage through the air is pitched and weighed.
const WEAPON = { sword: { r: 1, g: 1 }, pole: { r: 0.86, g: 1.1 }, mace: { r: 0.8, g: 1.12 }, blades: { r: 1.3, g: 0.8 }, maul: { r: 0.64, g: 1.3 } };
// Levels, set by measurement (tools/sfxcheck.js) so that what is loud in the fight is loud here and nothing else is:
// a parry and a wound on top, the foe's blade through the air under them, the pilgrim's own sword and all the small sounds well below.
const G = { swing: 0.12, dodge: 0.095, whoosh: 0.22, whooshHeavy: 0.28, tell: 0.1, ready: 0.075, groan: 0.13, groanDeep: 0.17, clang: 1, chip: 1, scratch: 1, parry: 1, parryGreat: 1.75, hit: 1, hitHeavy: 2.1,
  block: 1, blockHeavy: 1.6, shieldBreak: 0.4, hurt: 1.15, thud: 0.22, tread: 0.14, clatter: 0.13, rise: 1, stagger: 1, crack: 0.45, wrathReady: 0.075, deny: 0.065, wrathStrike: 1, wrath: 0.12, cast: 1, fizzle: 0.06, stroke: 0.06, surge: 1, blast: 1, bell: 0.4, toll: 1, fall: 0.45, chest: 1, coins: 1 };
