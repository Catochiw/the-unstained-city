// Nobody can listen to a sound from here, so every sound of the fight is rendered offline and measured instead.
//   node tools/sfxcheck.js [--port=9557] [--file=public/js/game/sfx.js] [--only=parry,hit] [--n=10]
//                          [--json=out/sfx/after.json] [--before=out/sfx/before.json] [--wav=out/sfx/wav]
// Needs a headless Chrome with remote debugging on --port and the dev server on :8790 (the module is imported from it;
// --file imports a file from disk instead, which must then have no imports of its own — that is how an old version is measured).
//
// Each sound is triggered n times, each in a fresh OfflineAudioContext wired like the game's (master 0.55, the same
// 3.2 s reverb at its outdoor level), and the stereo render is measured:
//   peak / rms   dBFS (rms over the part above −40 dBFS)                 atk   ms from 10 % to 90 % of the peak
//   len          ms above −40 dBFS                                        cen   spectral centroid at the onset, +100 ms, +300 ms (Hz)
//   flat         spectral flatness 150 Hz–12 kHz (noise ≈ 0.5–0.9, a tone ≈ 0)
//   tone         share of each moment's energy above 400 Hz that sits in its single strongest spectral line (a lone oscillator ≈ 90 %+)
//   low / ljit   share of the energy under 250 Hz, and how irregular its zero crossings are (0 = a clean oscillator sweeping, ≥ 0.2 = a thud made of noise)
//   partials     the three strongest lines after the onset and how far each stands above its neighbourhood (dB); n = lines within 20 dB of the strongest
//   lr           correlation of left and right (1 = dead centre mono)     var   how much ten triggers differ: centroid spread (%) and third-octave bands (dB)
// Flags: CLIP (over 0 dBFS) · TONE (a few lone lines carry it) · PURE (one oscillator carries it: above 250 Hz by its line, below by its regularity) ·
//        SAME (every trigger identical) · MONO (no stereo at all) · ERR.
import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';

const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const PORT = flags.port || 9557, N = +(flags.n || 10), ORIGIN = flags.origin || 'http://localhost:8790';

// name, the call (s is the Sfx), seconds to render, only in the new version?
const SOUNDS = [
  ['swing J', "s.swing('J')", 1.2], ['swing I', "s.swing('I')", 1.2], ['swing K', "s.swing('K')", 1.2],
  ['dodge', 's.whoosh(false)', 1.2], ['foe blade', 's.whoosh(true, 0, false)', 1.6], ['foe heavy', 's.whoosh(true, 0, true)', 1.6],
  ['tell', 's.tell(false, false)', 1.8], ['tell heavy', 's.tell(false, true)', 1.8], ['tell kick', 's.tell(true, true)', 1.8],
  ['ready', 's.ready(3)', 1.8], ['groan', 's.groan(false)', 2], ['groan deep', 's.groan(true)', 2.4],
  ['clang', 's.clang()', 2], ['chip', 's.chip()', 1.6, true], ['scratch', 's.scratch()', 1.6],
  ['parry', 's.parry(false)', 2.6], ['parry fill .9', 's.parry(false, 0.9)', 2.6, true], ['parry great', 's.parry(true)', 3.2],
  ['hit', 's.hit(false)', 1.8], ['hit heavy', 's.hit(true)', 2.2], ['block', 's.block(false)', 1.6], ['block heavy', 's.block(true)', 1.8],
  ['shieldBreak', 's.shieldBreak()', 2], ['hurt', 's.hurt()', 2], ['thud', 's.thud()', 1.6], ['tread', 's.tread(1)', 1.4], ['clatter', 's.clatter(1)', 1.6],
  ['rise', 's.rise()', 4], ['breakGuard', 's.breakGuard()', 2.4], ['stagger', 's.stagger()', 2.4, true],
  ['wrath', 's.wrath()', 3], ['wrathReady', 's.wrathReady()', 2.4, true], ['deny', 's.deny()', 1, true], ['wrathStrike', 's.wrathStrike()', 3.2, true],
  ['cast heal', "s.cast('heal')", 3], ['cast ward', "s.cast('ward')", 2.6], ['cast bolt', "s.cast('bolt')", 2.4], ['fizzle', 's.fizzle()', 1.2],
  ['stroke 1', 's.stroke(1)', 1], ['stroke 4', 's.stroke(4)', 1], ['surge', 's.surge()', 2], ['blast', 's.blast()', 3.4], ['fall', 's.fall()', 3], ['bell', 's.bell()', 9],
].filter((x) => !flags.only || String(flags.only).split(',').some((o) => x[0] === o || x[0].startsWith(o + ' ')));

/** Runs in the page: renders and measures. */
function pageLib() {
  const SR = 48000;
  const fft = (re, im) => {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
      for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < h; k++) { const a = i + k, b = a + h, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
    }
  };
  /** Power spectrum of x[start … start+len) under a Hann window, zero-padded to size (a power of two). */
  const power = (x, start, len, size = len) => {
    const re = new Float64Array(size), im = new Float64Array(size); let ws = 0;
    for (let i = 0; i < len; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (len - 1)), k = start + i; ws += w; re[i] = (k >= 0 && k < x.length ? x[k] : 0) * w; }
    fft(re, im); const out = new Float64Array(size >> 1); for (let i = 0; i < out.length; i++) out[i] = (re[i] * re[i] + im[i] * im[i]) / (ws * ws) * 4;
    return out;
  };
  const centroid = (p, df, lo = 50, hi = 16000) => { let a = 0, b = 0; for (let i = Math.ceil(lo / df); i < Math.min(p.length, hi / df); i++) { const m = Math.sqrt(p[i]); a += m * i * df; b += m; } return b > 0 ? a / b : 0; };
  const db = (v) => 10 * Math.log10(v + 1e-20), median = (a) => { const s = Array.from(a).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  const BANDS = Array.from({ length: 25 }, (_, i) => 63 * Math.pow(2, i / 3));
  let shared = null;
  const sharedData = () => {
    if (shared) return shared; const noise = new Float32Array(SR * 3); for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
    const len = Math.floor(SR * 3.2), ir = [new Float32Array(len), new Float32Array(len)];
    for (const x of ir) for (let i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6) * (i < SR * 0.012 ? i / (SR * 0.012) : 1);
    return (shared = { noise, ir });
  };
  /**
   * One trigger of `call` on a fresh context wired like the game's. Returns [left, right].
   * The sound is set off after PRE seconds of silence, as it is in a game that has been running: Chrome's compressor starts
   * a render shut and takes a tenth of a second to open, which would swallow the front of anything triggered at time zero.
   */
  const PRE = 0.384;
  const renderOne = async (Sfx, call, dur) => {
    const ctx = new OfflineAudioContext(2, Math.ceil(SR * (dur + PRE)), SR), d = sharedData();
    const noise = ctx.createBuffer(1, d.noise.length, SR); noise.copyToChannel(d.noise, 0);
    const ir = ctx.createBuffer(2, d.ir[0].length, SR); ir.copyToChannel(d.ir[0], 0); ir.copyToChannel(d.ir[1], 1);
    const master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    const verb = ctx.createConvolver(); verb.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.05; verb.connect(wet); wet.connect(master);
    const s = new Sfx({ ctx, noise, master, verb, wet, cur: { indoor: 0, fire: 0 }, env: { indoor: 0, fire: 0 } });
    void s.ok; ctx.suspend(PRE).then(() => { try { new Function('s', call)(s); } catch (e) { ctx.__err = e; } ctx.resume(); });
    const buf = await ctx.startRendering(); if (ctx.__err) throw ctx.__err; const k = Math.round(PRE * SR); return [buf.getChannelData(0).subarray(k), buf.getChannelData(1).subarray(k)];
  };
  const measure = (L, R) => {
    const n = L.length, m = new Float32Array(n); let pk = 0, sll = 0, srr = 0, slr = 0;
    for (let i = 0; i < n; i++) { m[i] = (L[i] + R[i]) / 2; const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a > pk) pk = a; sll += L[i] * L[i]; srr += R[i] * R[i]; slr += L[i] * R[i]; }
    if (pk < 1e-6) return { silent: true, peak: -200 };
    // envelope: the largest sample in each half millisecond
    const hop = Math.round(SR / 2000), ne = Math.floor(n / hop), env = new Float32Array(ne); let mp = 0;
    for (let e = 0; e < ne; e++) { let a = 0; for (let i = e * hop; i < (e + 1) * hop; i++) { const v = Math.abs(m[i]); if (v > a) a = v; } env[e] = a; if (a > mp) mp = a; }
    let e10 = 0, e50 = 0; while (e10 < ne && env[e10] < 0.1 * mp) e10++; e50 = e10; while (e50 < ne && env[e50] < 0.5 * mp) e50++;
    // the attack is that of the first peak, not of the loudest moment: a thud that swells 20 ms after the crack is not a slow attack
    let p1 = 0, e1 = e50; for (let e = e50; e < Math.min(ne, e50 + 8); e++) if (env[e] > p1) { p1 = env[e]; e1 = e; }
    let a10 = e1, a90 = e1; while (a10 > 0 && env[a10 - 1] >= 0.1 * p1) a10--; while (a90 > a10 && env[a90 - 1] >= 0.9 * p1) a90--;
    const onset = e10 * hop, atk = Math.max(0.5, (a90 - a10) * hop / SR * 1000), swell = (e50 - e10) * hop / SR * 1000;
    // the part above −40 dBFS (rms over 5 ms)
    const w5 = Math.round(SR * 0.005), nr = Math.floor(n / w5); let first = -1, last = -1, act = 0, actN = 0;
    for (let k = 0; k < nr; k++) { let a = 0; for (let i = k * w5; i < (k + 1) * w5; i++) a += m[i] * m[i]; if (a / w5 > 1e-4) { if (first < 0) first = k; last = k; } }
    if (first < 0) { first = Math.floor(onset / w5); last = first; }
    for (let i = first * w5; i < Math.min(n, (last + 1) * w5); i++) { act += m[i] * m[i]; actN++; }
    const end = (last + 1) * w5, len = (last + 1 - first) * w5 / SR * 1000;
    const cenAt = (ms, size) => { const s0 = onset + Math.round(ms * SR / 1000) - (ms ? size >> 1 : 64); if (ms && s0 + size / 2 > end) return null; return Math.round(centroid(power(m, s0, size), SR / size)); };
    // the body: onset … onset + 0.3 s (or the end), in frames of 2048
    const F = 2048, H = 512, bodyEnd = Math.min(end, onset + Math.round(0.3 * SR)), avg = new Float64Array(F >> 1); let frames = 0, tone = 0, toneW = 0, lowE = 0, allE = 0;
    for (let s0 = onset - 128; s0 + F / 2 < Math.max(bodyEnd, onset + F); s0 += H) {
      const p = power(m, s0, F); let tot = 0, bi = 17, all = 0; for (let i = 3; i < p.length; i++) { avg[i] += p[i]; all += p[i]; if (i >= 17) { tot += p[i]; if (p[i] > p[bi]) bi = i; } else if (i < 11) lowE += p[i]; } allE += all;
      let line = 0; for (let i = Math.max(17, bi - 2); i <= Math.min(p.length - 1, bi + 2); i++) line += p[i]; if (tot > 0) { tone += line; toneW += tot; } frames++;
    }
    const df = SR / F; let lg = 0, ar = 0, cnt = 0; for (let i = Math.ceil(150 / df); i < 12000 / df; i++) { const v = avg[i] / Math.max(1, frames) + 1e-18; lg += Math.log(v); ar += v; cnt++; }
    const flat = Math.exp(lg / cnt) / (ar / cnt), bands = BANDS.map((fc) => { let a = 0; for (let i = Math.max(1, Math.floor(fc / 1.122 / df)); i <= Math.min(avg.length - 1, Math.ceil(fc * 1.122 / df)); i++) a += avg[i]; return db(a / Math.max(1, frames)); });
    // the lows (under 250 Hz): an oscillator crosses zero at smoothly changing intervals, a thud does not. 0 = an oscillator, 0.2 and more = noise
    let lowJit = null; { const al = 1 - Math.exp(-2 * Math.PI * 250 / SR), y = new Float32Array(n); let a = 0, b = 0, c = 0, d = 0, lp = 0; for (let i = 0; i < n; i++) { a += al * (m[i] - a); b += al * (a - b); c += al * (b - c); d += al * (c - d); y[i] = d; if (Math.abs(d) > lp) lp = Math.abs(d); }
      const zc = []; let live = false; for (let i = Math.max(1, onset); i < Math.min(n, end); i++) { if (Math.abs(y[i]) > 0.25 * lp) live = true; if (live && (y[i - 1] < 0) !== (y[i] < 0)) zc.push(i - 1 + y[i - 1] / (y[i - 1] - y[i])); }
      const r = []; for (let k = 2; k < zc.length; k++) { const d1 = zc[k - 1] - zc[k - 2], d2 = zc[k] - zc[k - 1]; if (d1 > 0 && d2 > 0) r.push(Math.abs(Math.log(d2 / d1))); } if (r.length >= 4) lowJit = median(r); }
    // lines: a long look at what rings after the strike itself
    const p0 = onset + Math.round(0.004 * SR), pl = Math.max(4096, Math.min(end, onset + Math.round(0.5 * SR)) - p0); let size = 8192; while (size < pl * 2 && size < 65536) size <<= 1;
    const P = power(m, p0, Math.min(pl, size), size), fd = SR / size, D = new Float64Array(P.length); let top = -300; for (let i = 0; i < P.length; i++) { D[i] = db(P[i]); if (i * fd > 40 && i * fd < 16000 && D[i] > top) top = D[i]; }
    const peaks = [], guard = Math.max(3, Math.round(15 / fd), Math.round(size / Math.min(pl, size) * 2));
    for (let i = Math.ceil(40 / fd); i < Math.min(P.length - 1, 16000 / fd); i++) {
      if (D[i] < top - 50 || D[i] <= D[i - 1] || D[i] < D[i + 1]) continue; let isMax = true; for (let k = i - guard; k <= i + guard && isMax; k++) if (k > 0 && k < P.length && D[k] > D[i]) isMax = false; if (!isMax) continue;
      const f = i * fd, a = Math.floor(f / 1.26 / fd), b = Math.ceil(f * 1.26 / fd), near = []; for (let k = Math.max(1, a); k <= Math.min(P.length - 1, b); k++) if (Math.abs(k - i) > guard) near.push(D[k]);
      peaks.push({ f: Math.round(f), l: D[i], prom: D[i] - median(near) });
    }
    peaks.sort((x, y) => y.l - x.l);
    return { peak: 20 * Math.log10(pk), rms: db(act / Math.max(1, actN)), atk, swell, len, low: allE > 0 ? lowE / allE : 0, lowJit, cen0: cenAt(0, 1024), cen100: cenAt(100, 2048), cen300: cenAt(300, 2048), cen: Math.round(centroid(avg, df)),
      flat, tone: toneW > 0 ? tone / toneW : 0, top: peaks.slice(0, 3).map((q) => [q.f, Math.round(q.prom)]), lines: peaks.filter((q) => q.l >= peaks[0].l - 20 && q.prom >= 8).length, prom: peaks.length ? peaks[0].prom : 0,
      lr: slr / Math.sqrt(sll * srr + 1e-30), bal: db(sll) - db(srr), bands, clip: pk >= 1 };
  };
  const b64 = (L, R) => { const n = L.length, a = new Int16Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))); a[i * 2 + 1] = Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))); } const u = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  let Sfx = null;
  return {
    async load(src, url) { const mod = src ? await import(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))) : await import(url); Sfx = mod.Sfx; return Object.getOwnPropertyNames(Sfx.prototype).length; },
    async sound(call, dur, n, wav) {
      const ms = []; let pcm = null, err = null;
      for (let k = 0; k < n; k++) { try { const [L, R] = await renderOne(Sfx, call, dur); ms.push(measure(L, R)); if (wav && k === 0) pcm = b64(L, R); } catch (e) { err = String(e && e.message || e); break; } }
      if (err || !ms.length) return { err: err || 'nothing' }; if (ms[0].silent) return { err: 'silent' };
      const ok = ms.filter((x) => !x.silent), med = (k) => { const v = ok.map((x) => x[k]).filter((x) => x !== null && x !== undefined).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; }, mean = (k) => ok.reduce((a, x) => a + x[k], 0) / ok.length;
      const sd = (k) => { const mu = mean(k); return Math.sqrt(ok.reduce((a, x) => a + (x[k] - mu) ** 2, 0) / ok.length); };
      let vb = 0, pairs = 0; for (let i = 0; i < ok.length; i++) for (let j = i + 1; j < ok.length; j++) { const a = ok[i].bands, b = ok[j].bands, ma = Math.max(...a), mb = Math.max(...b); let s = 0, c = 0; for (let q = 0; q < a.length; q++) if (a[q] > ma - 35 || b[q] > mb - 35) { s += (a[q] - b[q]) ** 2; c++; } vb += Math.sqrt(s / Math.max(1, c)); pairs++; }
      return { peak: Math.max(...ok.map((x) => x.peak)), rms: mean('rms'), atk: med('atk'), swell: med('swell'), low: mean('low'), lowJit: med('lowJit'), len: med('len'), cen0: med('cen0'), cen100: med('cen100'), cen300: med('cen300'), cen: med('cen'), flat: mean('flat'), tone: mean('tone'), top: ok[0].top, lines: med('lines'), prom: med('prom'),
        lr: mean('lr'), bal: mean('bal'), cenCV: sd('cen') / Math.max(1, mean('cen')) * 100, pkSD: sd('peak'), varBand: pairs ? vb / pairs : 0, clip: ok.some((x) => x.clip), pcm };
    },
  };
}

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
let target = list.find((t) => t.type === 'page' && t.url.includes('__sfxcheck')) || await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(ORIGIN + '/__sfxcheck')}`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 512 * 1024 * 1024 }); await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
let seq = 0; const pending = new Map(); ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails).slice(0, 600)); return r.result.result.value; };
await send('Page.navigate', { url: ORIGIN + '/__sfxcheck?' + Date.now() }); await new Promise((r) => setTimeout(r, 400));
await ev(`window.__sfx = (${pageLib.toString()})(); 1`);
const src = flags.file ? fs.readFileSync(flags.file, 'utf8') : null;
await ev(`__sfx.load(${src ? JSON.stringify(src) : 'null'}, ${JSON.stringify(ORIGIN + '/js/game/sfx.js?v=' + Date.now())})`);

const before = flags.before && fs.existsSync(flags.before) ? JSON.parse(fs.readFileSync(flags.before, 'utf8')) : null, out = {};
const f1 = (v, d = 1) => (v === null || v === undefined || Number.isNaN(v) ? '—' : v.toFixed(d)), pad = (s, n) => String(s).padEnd(n), lp = (s, n) => String(s).padStart(n);
const row = (name, r) => r.err ? `${pad(name, 14)} ${r.err === 'silent' ? 'SILENT' : 'ERR ' + r.err.slice(0, 90)}` :
  `${pad(name, 14)}${lp(f1(r.peak), 6)}${lp(f1(r.rms), 7)}${lp(f1(r.atk), 7)}${lp(Math.round(r.len), 6)}  ${lp(r.cen0 ?? '—', 5)}/${lp(r.cen100 ?? '—', 5)}/${lp(r.cen300 ?? '—', 5)}${lp(f1(r.flat, 2), 6)}${lp(Math.round(r.tone * 100), 5)}%${lp(Math.round(r.low * 100), 4)}%${lp(f1(r.lowJit, 2), 6)}  ${pad(r.top.map(([f, p]) => `${f}+${p}`).join(' '), 30)}${lp(r.lines, 4)}${lp(f1(r.lr, 2), 6)}${lp(f1(r.cenCV), 6)}%${lp(f1(r.varBand), 5)}  ${flagsOf(r).join(' ')}`;
const flagsOf = (r) => [r.clip && 'CLIP', r.prom >= 30 && r.lines <= 4 && r.tone > 0.5 && 'TONE', (r.tone > 0.8 && !(r.prom >= 30 && r.lines <= 4) || (r.low > 0.5 && r.lowJit !== null && r.lowJit !== undefined && r.lowJit < 0.08)) && 'PURE', r.cenCV < 0.05 && r.varBand < 0.05 && 'SAME', r.lr > 0.9995 && 'MONO'].filter(Boolean);
console.log(`${pad('', 14)}${lp('peak', 6)}${lp('rms', 7)}${lp('atk ms', 7)}${lp('len', 6)}  ${pad('cen 0/100/300 ms', 17)}${lp('flat', 6)}${lp('tone', 6)}${lp('low', 5)}${lp('ljit', 6)}  ${pad('strongest lines Hz+dB', 30)}${lp('n', 4)}${lp('lr', 6)}${lp('var%', 7)}${lp('dB', 5)}`);
if (flags.wav) fs.mkdirSync(flags.wav, { recursive: true });
for (const [name, call, dur, isNew] of SOUNDS) {
  const r = await ev(`__sfx.sound(${JSON.stringify(call)}, ${dur}, ${N}, ${flags.wav ? 'true' : 'false'})`);
  if (r.err && isNew && /not a function/.test(r.err)) { console.log(`${pad(name, 14)} (not in this version)`); continue; }
  if (r.pcm && flags.wav) {
    const pcm = Buffer.from(r.pcm, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(48000 * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    fs.writeFileSync(path.join(flags.wav, name.replace(/[^\w.]+/g, '_') + '.wav'), Buffer.concat([h, pcm]));
  }
  delete r.pcm; out[name] = r; console.log(row(name, r));
  if (before && before[name] && !before[name].err && !r.err) { const b = before[name]; console.log(`${pad('   was', 14)}${lp(f1(b.peak), 6)}${lp(f1(b.rms), 7)}${lp(f1(b.atk), 7)}${lp(Math.round(b.len), 6)}  ${lp(b.cen0 ?? '—', 5)}/${lp(b.cen100 ?? '—', 5)}/${lp(b.cen300 ?? '—', 5)}${lp(f1(b.flat, 2), 6)}${lp(Math.round(b.tone * 100), 5)}%${lp(Math.round((b.low || 0) * 100), 4)}%${lp(f1(b.lowJit, 2), 6)}  ${pad(b.top.map(([f, p]) => `${f}+${p}`).join(' '), 30)}${lp(b.lines, 4)}${lp(f1(b.lr, 2), 6)}${lp(f1(b.cenCV), 6)}%${lp(f1(b.varBand), 5)}  ${flagsOf(b).join(' ')}`); }
}
if (flags.json) { fs.mkdirSync(path.dirname(flags.json), { recursive: true }); fs.writeFileSync(flags.json, JSON.stringify(out)); console.log('wrote', flags.json); }
const bad = Object.entries(out).filter(([, r]) => r.err || flagsOf(r).length); console.log(bad.length ? `flagged: ${bad.map(([n, r]) => `${n} (${r.err ? 'ERR' : flagsOf(r).join(',')})`).join(' · ')}` : 'nothing flagged');
await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`).catch(() => {}); ws.close();
