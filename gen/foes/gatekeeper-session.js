// One visit to the game for the keeper of the gate's MOTION: starts its own headless Chrome (port 9562), does the steps
// named on the command line, and stops Chrome — always inside one turn of the machine's browser lock:
//   tools/chrome-lock.sh node gen/foes/gatekeeper-session.js winds clips blow:knock:bash,swing bot:120
// steps:  winds                  a still of every blow's wind-up from the pilgrim's eye          → out/foes/gatekeeper/moves/wind-<blow>.jpg
//         clips                  strips of its mace thrown aside and of its guard breaking      → …/moves/clip-<name>-eye.jpg, -side.jpg
//         blow:<name>:<a,b,…>[:t0[:dt[:n]]]  tools/blow.js on those blows, frame by frame (from t0 s, every dt s, n frames)  → …/moves/<name>-eye.jpg, -side.jpg
//         bot[:secs[:mode[:flags]]]  tools/bot.js --enc=gate (default 120 s, mode human; flags: --rank=3,--react=0.3 …); its report is printed and kept in …/moves/bot-<n>.txt
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import WebSocket from 'ws';
import { sheet } from '../../tools/sheet.js';

const steps = process.argv.slice(2), PORT = 9562, URL0 = 'http://localhost:8790/?cam=0,3,171,0,0&px=1000000&shot=1', root = new URL('../../', import.meta.url).pathname, out = root + 'out/foes/gatekeeper/moves/';
const prof = '/private/tmp/claude-501/-Users-catochiw-dev-tasting-room/7d1585c0-74fa-48af-a19d-b064e480a04e/scratchpad/chrome-gate';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), t0 = Date.now(), lap = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
fs.mkdirSync(out, { recursive: true }); fs.rmSync(prof, { recursive: true, force: true });                     // (a fresh profile: no stale copy of the moves module)
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--window-size=1280,720', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion', '--autoplay-policy=no-user-gesture-required', URL0], { stdio: 'ignore' });
const stop = () => { try { chrome.kill('SIGTERM'); } catch { /* gone */ } spawnSync('pkill', ['-f', `remote-debugging-port=${PORT}`]); };
process.on('exit', stop); process.on('SIGINT', () => process.exit(1)); process.on('SIGTERM', () => process.exit(1)); process.on('uncaughtException', (e) => { console.error(e); process.exit(1); }); process.on('unhandledRejection', (e) => { console.error(e); process.exit(1); });
setTimeout(() => { console.error('watchdog: four and a half minutes are up'); process.exit(2); }, 270000).unref();

let target = null;
for (let i = 0; i < 80 && !target; i++) { await sleep(500); try { const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8790')); } catch { /* not up yet */ } }
if (!target) { console.error('Chrome did not come up'); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
let seq = 0; const pending = new Map(), errors = [];
ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 500));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 500));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/foes\/(?!gatekeeper)\w+\.js/.test(m.params.entry.url || '')) errors.push('log: ' + m.params.entry.text.slice(0, 300) + ' ' + (m.params.entry.url || '')); });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails.text).slice(0, 900)); return r.result && r.result.result ? r.result.result.value : undefined; };
await send('Runtime.enable'); await send('Log.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
for (let i = 0; ; i++) { await sleep(500); if (await ev('!!(window.__c && window.__c.state && window.__c.state.world && window.__texReady && window.__c.duel)').catch(() => false)) break; if (i > 300) { console.error('timeout waiting for the page', await ev('window.__err || null').catch(() => '?')); process.exit(1); } }
console.log('page ready', lap()); await sleep(1000);
const shot = async () => (await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).result.data;
const frames3 = 'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))';

// ── the frozen stage: the fight's clock is stepped by hand, the keeper fights a fixed mark where the pilgrim would stand
const DIST = 2.1;
const STAGE = `(async () => {
  window.__adv = async (s) => { for (let k = Math.round(s * 60); k > 0; k--) { window.__step = 1 / 60; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); } };
  const c = __c, d = c.duel; if (window.__bot) clearInterval(window.__bot);
  for (let i = 0; i < 3 && (d.mode === 'dead' || d.mode === 'result'); i++) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true })); await new Promise((r) => setTimeout(r, 700)); }
  const went = await d.goto('gate'); if (went !== 'gate') return 'cannot go to the gate: ' + went;
  const w = d.warden, p = c.player; window.__slow = 0; window.__freeze = true; window.__step = 0;
  if (d.mode === 'duel') d.disengage(); d.finish = null; d.after2 = null; c.state.tour = null; p.fly = true; p.enabled = true;
  const h = w.home, hf = [Math.sin(w.homeYaw), Math.cos(w.homeYaw)]; window.__foeTarget = [h[0] + hf[0] * ${DIST}, h[1], h[2] + hf[1] * ${DIST}];
  window.__gk = { w, d,
    // back on guard at its post, as if nothing had happened
    fresh: async () => { if (w.state === 'dormant' || !w.alive) { w.reassemble(w.rank); w.wake(); for (let i = 0; i < 90 && w.state !== 'guard'; i++) await __adv(0.05); }
      else { w.def = null; w.string = null; w.blow = null; w.breakAt = null; w.trailOn = false; w.tense = 0; w.root = { pos: w.home.slice(), yaw: w.homeYaw }; w.vel = [0, 0, 0]; w._guard(99, 0.12); w._plantFeet(); }
      w.wait = 99; w.poise = -99; w.hp = w.hpMax; w.phase = 1; await __adv(0.6); w.wait = 99; return w.state; },
    cam: (e, t, fov) => { const cs = Math.cos(w.homeYaw), sn = Math.sin(w.homeYaw), at = (q) => [h[0] + q[0] * cs + q[2] * sn, h[1] + q[1], h[2] - q[0] * sn + q[2] * cs], E = at(e), T = at(t), dx = T[0] - E[0], dy = T[1] - E[1], dz = T[2] - E[2];
      p.fly = true; p.place(E[0], E[1] - 1.68, E[2], Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); c.camera.fov = fov; c.camera.updateProjectionMatrix(); d.fov0 = fov; d.fovBase = fov; const el = document.getElementById('area'); if (el) el.style.display = 'none'; },
    blow: (names) => w._string({ id: 'demo', blows: names, beats: names.map(() => 1), w: 1, stage: 1 }),
    until: async (cond, max = 6) => { for (let t = 0; t < max; t += 1 / 60) { if (cond()) return true; await __adv(1 / 60); } return false; } };
  return 'staged: ' + await __gk.fresh() + ' size ' + w.S + ' pref ' + (w.tune.pref * w.S).toFixed(2) + ' m';
})()`;
const CAMS = { eye: [[0, 1.68, DIST], [0, 2.0, 0], 65], side: [[5.2, 1.7, 0.7], [0, 1.45, 0.7], 44] };
const look = async (v) => { const [e, t, fov] = CAMS[v]; await ev(`__gk.cam([${e}], [${t}], ${fov})`); await ev(frames3); };
let staged = false; const stage = async () => { if (!staged) { console.log(await ev(STAGE), lap()); staged = true; } };

let botN = 0;
for (const step of steps) {
  const [kind, a, b, c, d5, e6] = step.split(':');
  if (kind === 'winds') {
    await stage();
    const blows = await ev('Object.keys(__gk.w.M.BLOWS)');
    for (const name of blows) {
      await ev(`(async () => { await __gk.fresh(); __gk.blow([${JSON.stringify(name)}]); await __gk.until(() => __gk.w.threat && __gk.w.threat.hold > 0.8); return 1; })()`);
      await look('eye'); fs.writeFileSync(`${out}wind-${name}.jpg`, Buffer.from(await shot(), 'base64')); console.log('wrote', `wind-${name}.jpg`, lap());
    }
    await ev('__gk.fresh()'); await look('eye'); fs.writeFileSync(`${out}wind-0guard.jpg`, Buffer.from(await shot(), 'base64'));
  } else if (kind === 'clips') {
    await stage();
    // [name, the blow it is knocked out of, what is done at the instant the blow arrives, frames, seconds between them]
    const CL = [['thrown-swing', 'swing', 'w.recoil()', 6, 0.1], ['thrown-backhand', 'backhand', 'w.recoil()', 6, 0.1], ['thrown-smash', 'smash', 'w.recoil()', 6, 0.1],
      ['broken-swing', 'swing', "w.breakGuard('broken', 2.1)", 10, 0.26], ['broken-smash', 'smash', "w.breakGuard('broken', 2.1)", 10, 0.26], ['open-bash', 'bash', "w.breakGuard('open', 1.6, 0.22, 0.5)", 10, 0.22], ['wrath', null, 'w.shatter(2.2)', 8, 0.25], ['surge', null, 'w._surge()', 10, 0.28]];
    for (const [name, blow, act, n, dt] of CL) {
      const got = await ev(`(async () => { const w = __gk.w; await __gk.fresh(); ${blow ? `__gk.blow([${JSON.stringify(blow)}]); await __gk.until(() => w.state === 'blow' && w.threat && w.threat.eta < 0.03);` : ''} ${act}; await __adv(0.04); return w.state + ' ' + (w.m.clip && w.m.clip.name); })()`);
      const shots = { eye: [], side: [] };
      for (let i = 0; i < n; i++) { for (const v of ['eye', 'side']) { await look(v); shots[v].push(await shot()); } await ev(`__adv(${dt})`); }
      for (const v of ['eye', 'side']) await sheet(`${out}clip-${name}-${v}.jpg`, shots[v], { cols: Math.ceil(n / 2), tw: 400, th: 225, port: PORT });
      console.log('wrote', `clip-${name}-eye/side.jpg`, got, lap());
    }
  } else if (kind === 'blow') {
    if (staged) { await ev('window.__freeze = false; window.__foeTarget = null; 1'); staged = false; }
    const n = Math.max(6, Math.min(18, +(e6 || 14)));                                    // blow:<name>:<blows>[:t0[:dt[:n]]]
    const r = spawnSync('node', ['tools/blow.js', 'out/foes/gatekeeper/moves/' + a, '--enc=gate', `--blows=${b}`, '--views=eye,side', `--n=${n}`, `--dt=${+(d5 || 0.3)}`, `--t0=${+(c || 0.3)}`, `--dist=${DIST}`, `--port=${PORT}`, '--tw=400'], { cwd: root, encoding: 'utf8', timeout: 120000 });
    console.log((r.stdout || '').trim(), (r.stderr || '').trim().slice(0, 400), lap());
  } else if (kind === 'bot') {
    if (staged) { await ev('window.__freeze = false; window.__foeTarget = null; __c.player.fly = false; 1'); staged = false; }
    const secs = +(a || 120), mode = b || 'human', r = spawnSync('node', ['tools/bot.js', '--enc=gate', `--mode=${mode}`, `--secs=${secs}`, `--port=${PORT}`, '--lines=14', ...(c ? c.split(',') : [])], { cwd: root, encoding: 'utf8', timeout: (secs + 40) * 1000 });
    const txt = (r.stdout || '') + (r.stderr || ''); let k = 1; while (fs.existsSync(`${out}bot-${k}.txt`)) k++; fs.writeFileSync(`${out}bot-${k}.txt`, `# tools/bot.js --enc=gate --mode=${mode} --secs=${secs} ${c ? c.split(',').join(' ') : ''}\n` + txt); botN++;
    console.log(`── bot ${k} (${mode}, ${secs} s${c ? ', ' + c : ''})`); console.log(txt.trim().split('\n').filter((l) => /^(ended|events|final|tries|  pressed|ERR|cannot)/.test(l)).join('\n'), lap());
  }
}
console.log('errors in the page:', errors.length, errors.slice(0, 6));
ws.close(); stop(); console.log('Chrome stopped', lap()); process.exit(0);
