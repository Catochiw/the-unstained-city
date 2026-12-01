// Frame-time probe: how smoothly a whole fight runs, where the time goes, and what each effect costs the first time it is used.
//   node tools/perf.js [--port=9558] [--secs=60] [--mode=parry] [--w=1600 --h=1000] [--reload] [--label=before] [--q=mood=eclipse]
// The page is opened WITHOUT px= so that its own resolution governor is at work, as it is for a player.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const PORT = flags.port || 9558, W = +flags.w || 1600, H = +flags.h || 1000, secs = +(flags.secs || 60), mode = flags.mode || 'parry';
const URL0 = 'http://localhost:8790/?cam=0,3,171,0,0&shot=1' + (flags.q ? '&' + flags.q : '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
let target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8790'));
if (!target) target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(URL0)}`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 }); await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
let seq = 0; const pending = new Map(); ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails).slice(0, 600)); return r.result.result.value; };
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
const loaded = await ev('!!(window.__c && __c.state && __c.state.world && __c.duel) && !/px=/.test(location.search)').catch(() => false);
if (flags.reload || !loaded) {
  await send('Page.navigate', { url: URL0 }); const t0 = Date.now();
  for (;;) { await sleep(400); const ok = await ev('!!(window.__c && __c.state && __c.state.world && window.__texReady && __c.duel)').catch(() => false); if (ok) break; if (Date.now() - t0 > 120000) { console.error('timeout loading; err:', await ev('window.__err').catch(() => '?')); process.exit(1); } }
  console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's'); await sleep(1500);
}
// the probe: frame intervals, script time per frame and per part, GPU time per part where the driver will say, and when things happened
await ev(`(() => {
  if (window.__perf) { const P = window.__perf; P.t = []; P.dt = []; P.js = []; P.part = { player: [], duel: [], shadows: [], world: [], post: [] }; P.gpu = { shadows: [], world: [], post: [] }; P.ev = []; P.size = []; P.tris = []; return 'reset'; }
  const c = __c, P = window.__perf = { t: [], dt: [], js: [], part: { player: [], duel: [], shadows: [], world: [], post: [] }, gpu: { shadows: [], world: [], post: [] }, ev: [], size: [], tris: [], acc: null };
  const gl = c.renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); P.hasGpu = !!ext; const waiting = []; let active = false;
  const timed = (obj, name, key, test) => { const f = obj[name]; obj[name] = function (...a) {
    if (test && !test(a)) return f.apply(this, a);
    let q = null; if (ext && !active && P.acc && P.gpu[key]) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); active = true; }
    const t = performance.now(), r = f.apply(this, a); if (P.acc) P.acc[key] += performance.now() - t;
    if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); active = false; waiting.push([q, key]); }
    if (key === 'shadows' && P.acc) P.acc.trS = c.renderer.info.render.triangles; if (key === 'world' && P.acc) P.acc.trW = c.renderer.info.render.triangles;
    return r; }; };
  timed(c.shadows, 'update', 'shadows'); timed(c.post, 'render', 'post'); timed(c.renderer, 'render', 'world', (a) => a[0] === c.scene); timed(c.duel, 'update', 'duel'); timed(c.player, 'update', 'player');
  const raf = window.requestAnimationFrame.bind(window); let last = 0;
  window.requestAnimationFrame = (cb) => raf((t) => {
    const t0 = performance.now(); if (last) { P.t.push(t0); P.dt.push(t - last); } last = t;
    P.acc = { player: 0, duel: 0, shadows: 0, world: 0, post: 0, trS: 0, trW: 0 }; cb(t);
    if (P.t.length > P.js.length) { P.js.push(performance.now() - t0); for (const k of ['player', 'duel', 'shadows', 'world', 'post']) P.part[k].push(P.acc[k]); if (P.js.length % 30 === 0) { P.size.push(c.post.w * c.post.h); P.tris.push([P.acc.trS, P.acc.trW - P.acc.trS]); } }
    if (ext) for (let i = waiting.length - 1; i >= 0; i--) { const [q, key] = waiting[i]; if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) P.gpu[key].push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); waiting.splice(i, 1); } }
  });
  __bus.on('*', (name) => { if (name !== 'swing') P.ev.push([performance.now(), name]); });
  return 'on' + (ext ? ' (gpu timers)' : ' (no gpu timers)');
})()`).then((r) => console.log('probe', r));
for (let i = 0; i < 100; i++) { if (await ev('!!(window.__warm && window.__warm.done) || !("__warm" in window) && performance.now() > 9000').catch(() => false)) break; await sleep(200); }
const bot = spawn('node', ['tools/bot.js', `--mode=${mode}`, `--secs=${secs}`, `--port=${PORT}`, '--lines=0'], { stdio: ['ignore', 'pipe', 'inherit'] });
let botOut = ''; bot.stdout.on('data', (d) => { botOut += d; });
await sleep(3500); await ev('(() => { const P = window.__perf; P.t = []; P.dt = []; P.js = []; for (const k in P.part) P.part[k] = []; for (const k in P.gpu) P.gpu[k] = []; P.ev = []; P.size = []; P.tris = []; return 1; })()');   // (the bot has set the fight up: measure from here)
await Promise.race([new Promise((r) => bot.on('exit', r)), sleep((secs + 25) * 1000).then(() => bot.kill())]);
const P = await ev('(() => { const P = window.__perf; return { t: P.t, dt: P.dt, js: P.js, part: P.part, gpu: P.gpu, ev: P.ev, size: P.size, tris: P.tris, hasGpu: P.hasGpu, mood: __c.mood && __c.mood.name }; })()');
ws.close();
const pct = (a, p) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; }, f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : ' n/a'), mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const dt = P.dt, out = [], total = dt.reduce((a, b) => a + b, 0), over = (ms) => dt.filter((x) => x > ms).length;
out.push(`${flags.label || 'run'} · ${mode} fight, ${W}×${H}, mood ${P.mood} · ${dt.length} frames in ${(total / 1000).toFixed(1)} s (${(dt.length / total * 1000).toFixed(1)} fps)`);
out.push(`frame interval ms: mean ${f1(mean(dt))} · p50 ${f1(pct(dt, 0.5))} · p95 ${f1(pct(dt, 0.95))} · p99 ${f1(pct(dt, 0.99))} · max ${f1(Math.max(...dt))} · frames over 20 ms: ${over(20)} · over 33 ms: ${over(33)} · over 50 ms: ${over(50)}`);
out.push(`render size Mpx: ${P.size.length ? `${(Math.min(...P.size) / 1e6).toFixed(2)}–${(Math.max(...P.size) / 1e6).toFixed(2)} (last ${(P.size[P.size.length - 1] / 1e6).toFixed(2)})` : 'n/a'} · triangles: shadows ${P.tris.length ? (mean(P.tris.map((x) => x[0])) / 1e6).toFixed(2) : '?'}M, world ${P.tris.length ? (mean(P.tris.map((x) => x[1])) / 1e6).toFixed(2) : '?'}M`);
out.push(`script ms per frame: mean ${f1(mean(P.js))} · p50 ${f1(pct(P.js, 0.5))} · p95 ${f1(pct(P.js, 0.95))} · p99 ${f1(pct(P.js, 0.99))} · max ${f1(Math.max(...P.js))} · over 8 ms: ${P.js.filter((x) => x > 8).length}`);
const rest = P.js.map((v, i) => v - ['player', 'duel', 'shadows', 'world', 'post'].reduce((a, k) => a + P.part[k][i], 0));
for (const [k, a] of [...Object.entries(P.part), ['ui + rest', rest]]) out.push(`  ${k.padEnd(10)} mean ${f1(mean(a))}  p95 ${f1(pct(a, 0.95))}  max ${f1(Math.max(...a))}`);
if (P.hasGpu && flags.gpu) for (const [k, a] of Object.entries(P.gpu)) out.push(`  gpu ${k.padEnd(8)} mean ${f1(mean(a))}  p95 ${f1(pct(a, 0.95))}  (${a.length} samples; on this driver the parts are not told apart reliably)`);
// what each kind of event cost the first time against later times: the longest frame within 150 ms after it
const by = {}; for (const [t, name] of P.ev) (by[name] = by[name] || []).push(t);
const worst = (t) => { let m = 0; for (let i = 0; i < P.t.length; i++) if (P.t[i] >= t - 2 && P.t[i] <= t + 150) m = Math.max(m, P.dt[i], P.js[i] || 0); return m; };
out.push('longest frame within 150 ms of an event — first time / median of later times (ms):');
for (const [name, ts] of Object.entries(by)) { const w = ts.map(worst), later = w.slice(1); out.push(`  ${name.padEnd(11)} ${f1(w[0]).padStart(6)} / ${later.length ? f1(pct(later, 0.5)) : ' n/a'}   (${ts.length}×)`); }
// the worst frames, and what was going on
const idx = dt.map((v, i) => i).sort((a, b) => dt[b] - dt[a]).slice(0, 6).filter((i) => dt[i] > 20);
if (idx.length) { out.push('worst frames (ms): interval · script (duel / world / rest) · the event before it'); for (const i of idx) { let e = null; for (const [t, name] of P.ev) if (t <= P.t[i] + 2) e = [name, P.t[i] - t]; out.push(`  ${f1(dt[i]).padStart(6)} · ${f1(P.js[i])} (${f1(P.part.duel[i])} / ${f1(P.part.world[i])} / ${f1(rest[i])}) · ${e ? `${e[0]} +${Math.round(e[1])} ms` : '—'}`); } }
out.push('bot: ' + (botOut.split('\n').find((l) => l.startsWith('events')) || '').slice(0, 220));
console.log(out.join('\n'));
fs.mkdirSync('out/fx', { recursive: true }); fs.appendFileSync('out/fx/perf.log', out.join('\n') + '\n\n');
