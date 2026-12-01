// The drowned admiral in the game itself, at the east terrace (its own harbour is not built yet). Run INSIDE one turn of the
// machine's browser lock, against the hidden Chrome that tools/session.sh starts:
//   tools/session.sh 9571 '' 'node gen/foes/admiral-session.js look:dusk look:eclipse'
// steps (any number, in order; the first puts the admiral at the terrace with __duel.trial and stands before it):
//   look:<mood>             the figure: front, three-quarter, side, back, and close-ups of the helm, the lantern and the hanger
//                           → out/foes/admiral/<mood>-*.jpg      (mood: dusk | eclipse)
//   pose:<mood>:<stance>[:az:dist:eye:tgt]   one still of one stance → out/foes/admiral/<mood>-pose-<stance>.jpg
//   winds                   every blow's wind-up from the pilgrim's eye             → out/foes/admiral/moves/wind-<blow>.jpg
//   clips[:a,b]             strips of what is not a blow: thrown, broken, rise, surge… → out/foes/admiral/moves/clip-<name>-eye|side.jpg
//   string:<name>:<a,b,…>[:n:dt]  a pattern frame by frame, eye and side            → out/foes/admiral/moves/<name>-eye|side.jpg
//   buff[:health:attack:shield]  points added to the pilgrim of the hidden page's fresh save (a level-one pilgrim does not last)
//   rings[:secs[:n[:mode]]]  a fight against a pilgrim who takes it (bot idle), lantern patterns only, last third of its life: frames
//                           from the pilgrim's eyes as each ring of sea-fire opens   → out/foes/admiral/moves/ring-<i>-<blow>-<k>.jpg
//   bot[:secs[:mode[:flags]]]  tools/bot.js against it (--keep); its report is printed and kept in out/foes/admiral/moves/bot-<n>.txt
// Ends by printing every error the page raised. --port=9571
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import WebSocket from 'ws';
import { sheet } from '../../tools/sheet.js';

const argv = process.argv.slice(2), flags = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const steps = argv.filter((a) => !a.startsWith('--')), PORT = +(flags.port || 9571), root = new URL('../../', import.meta.url).pathname, out = root + 'out/foes/admiral/', mv = out + 'moves/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), t0 = Date.now(), lap = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
fs.mkdirSync(mv, { recursive: true });
let target = null;
for (let i = 0; i < 80 && !target; i++) { try { const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8790')); } catch { /* not up yet */ } if (!target) await sleep(500); }
if (!target) { console.error('no page on port', PORT); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
let seq = 0; const pending = new Map(), errors = [];
ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 500));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 500));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push('log: ' + m.params.entry.text.slice(0, 300) + ' ' + (m.params.entry.url || '')); });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails.text).slice(0, 900)); return r.result && r.result.result ? r.result.result.value : undefined; };
await send('Runtime.enable'); await send('Log.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
for (let i = 0; ; i++) { if (await ev('!!(window.__c && window.__c.state && window.__c.state.world && window.__texReady && window.__duel)').catch(() => false)) break; if (i > 240) { console.error('timeout waiting for the page', await ev('window.__err || null').catch(() => '?')); process.exit(1); } await sleep(500); }
console.log('page ready', lap()); await sleep(800);
const shot = async (q = 88) => (await send('Page.captureScreenshot', { format: 'jpeg', quality: q })).result.data;
const frames3 = 'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))';

// ── the admiral at the terrace, and a stage where its clock is stepped by hand
console.log('trial →', await ev(`(async () => { const r = await __duel.trial('admiral', 'h_terrace'); const g = await __duel.goto('h_terrace'); return r + ' / ' + g + ' / err ' + String(window.__err || 'none'); })()`), lap());
const STAGE = `(async () => {
  window.__adv = async (s) => { for (let k = Math.round(s * 60); k > 0; k--) { window.__step = 1 / 60; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); } };
  const c = __c, d = c.duel; if (window.__bot) clearInterval(window.__bot);
  for (let i = 0; i < 3 && (d.mode === 'dead' || d.mode === 'result'); i++) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true })); await new Promise((r) => setTimeout(r, 700)); }
  const went = await d.goto('h_terrace'); if (went !== 'h_terrace') return 'cannot go to the terrace: ' + went;
  const w = d.warden, p = c.player; window.__slow = 0; window.__freeze = true; window.__step = 0;
  if (d.mode === 'duel') d.disengage(); d.finish = null; d.after2 = null; c.state.tour = null; p.fly = true; p.enabled = true; if (d.vm && d.vm.show) d.vm.show(false);
  const h = w.home, hy = w.homeYaw, DIST = w.tune.pref * w.S; window.__foeTarget = [h[0] + Math.sin(hy) * DIST, h[1], h[2] + Math.cos(hy) * DIST];
  window.__adm = { w, d, DIST,
    fresh: async () => { if (w.state === 'dormant' || !w.alive) { w.reassemble(w.rank); w.wake(); for (let i = 0; i < 120 && w.state !== 'guard'; i++) await __adv(0.05); }
      else { w.def = null; w.string = null; w.blow = null; w.breakAt = null; w.trailOn = false; w.tense = 0; w.root = { pos: w.home.slice(), yaw: w.homeYaw }; w.vel = [0, 0, 0]; w._guard(99, 0.12); w._plantFeet(); for (const cl of w.cloths) cl.sim.reset(); }
      w.wait = 99; w.poise = -99; w.hp = w.hpMax; w.phase = 1; await __adv(0.8); w.wait = 99; return w.state; },
    // a camera round the foe: az degrees from its front, dist metres, eye and target heights above its feet; or aimed at a world point
    cam: (az, dist, eye, tgt, fov) => { const r = (az * Math.PI / 180) + w.root.yaw, P = w.root.pos, x = P[0] + Math.sin(r) * dist, z = P[2] + Math.cos(r) * dist; p.fly = true; p.place(x, P[1] + eye - 1.68, z, r, Math.atan2(tgt - eye, dist)); c.camera.fov = fov; c.camera.updateProjectionMatrix(); d.fov0 = fov; d.fovBase = fov; c.post.mAdapt.uniforms.uInit.value = 1; const el = document.getElementById('area'); if (el) { el.classList.remove('show'); el.style.display = 'none'; } },
    at: (pt, az, dist, dy, fov) => { const r = (az * Math.PI / 180) + w.root.yaw, x = pt[0] + Math.sin(r) * dist, z = pt[2] + Math.cos(r) * dist, y = pt[1] + dy; p.fly = true; p.place(x, y - 1.68, z, r, Math.atan2(-dy, dist)); c.camera.fov = fov; c.camera.updateProjectionMatrix(); d.fov0 = fov; d.fovBase = fov; c.post.mAdapt.uniforms.uInit.value = 1; },
    eye: () => { const P = window.__foeTarget, dx = w.root.pos[0] - P[0], dz = w.root.pos[2] - P[2], yaw = Math.atan2(-dx, -dz), H = w.root.pos[1] + w.S * 1.3; p.fly = true; p.place(P[0], P[1], P[2], yaw, Math.atan2(H - (P[1] + 1.68), Math.hypot(dx, dz))); c.camera.fov = 65; c.camera.updateProjectionMatrix(); d.fov0 = 65; d.fovBase = 65; },
    side: () => { const P = w.root.pos, f = [Math.sin(w.root.yaw), Math.cos(w.root.yaw)], s = [f[1], -f[0]], k = w.S / 1.5, x = P[0] + s[0] * 6.2 * k + f[0] * 1.2 * k, z = P[2] + s[1] * 6.2 * k + f[1] * 1.2 * k, tx = P[0] + f[0] * 1.2 * k, tz = P[2] + f[1] * 1.2 * k; p.fly = true; p.place(x, P[1] + 2.2 * k - 1.68, z, Math.atan2(x - tx, z - tz), -0.05); c.camera.fov = 48; c.camera.updateProjectionMatrix(); d.fov0 = 48; d.fovBase = 48; },
    blow: (names) => w._string({ id: 'demo', blows: names, beats: names.map(() => 1), w: 1, stage: 1 }),
    until: async (cond, max = 8) => { for (let t = 0; t < max; t += 1 / 60) { if (cond()) return true; await __adv(1 / 60); } return false; } };
  return 'staged: ' + await __adm.fresh() + ' · size ' + w.S + ' · rank ' + w.rank + ' · pref ' + DIST.toFixed(2) + ' m';
})()`;
let staged = false; const stage = async () => { if (!staged) { console.log(await ev(STAGE), lap()); staged = true; } };
const unstage = async () => { if (staged) { await ev('window.__freeze = false; window.__foeTarget = null; __c.player.fly = false; __c.camera.fov = 60; __c.camera.updateProjectionMatrix(); 1'); staged = false; } };
let mood = null; const setMood = async (m) => { if (m && m !== mood) { await ev(`__c.mood.set('${m}', true)`); mood = m; await sleep(600); } };
const settle = async (s = 1.2) => { await ev(`__adv(${s})`); await ev(frames3); await sleep(250); };

let botN = 0;
for (const step of steps) {
  const [kind, a, b, c, d5, e6] = step.split(':');
  if (kind === 'look') {
    await stage(); await setMood(a || 'dusk');
    // the figure on guard (its coat hanging), then the lantern lifted before its face
    await ev(`(async () => { await __adm.fresh(); __adm.w.stage('guard'); return 1; })()`); await settle(2.0);
    const S = await ev('__adm.w.S'), H = S * 1.75;
    const views = [['front', -14, 10, 2.0, H * 0.48, 34], ['threequarter', -40, 11, 2.2, H * 0.48, 34], ['side', 90, 11, 2.0, H * 0.48, 34], ['back', 180, 11, 2.4, H * 0.5, 34], ['backthreequarter', 215, 11, 2.4, H * 0.5, 34], ['fight', 0, (await ev('__adm.DIST')), 1.68, H * 0.62, 62]];
    for (const [nm, az, dist, eye, tgt, fov] of views) { await ev(`__adm.cam(${az}, ${dist}, ${eye}, ${tgt}, ${fov})`); await settle(0.05); fs.writeFileSync(`${out}${mood}-${nm}.jpg`, Buffer.from(await shot(), 'base64')); console.log('wrote', `${mood}-${nm}.jpg`, lap()); }
    // close-ups, aimed at the parts themselves
    for (const [nm, part, az, dist, dy, fov] of [['helm', 'head', 8, 2.5, -0.95, 30], ['helm-side', 'head', 62, 2.6, -0.6, 30], ['hanger', 'weapon', 25, 2.8, 0.2, 34], ['lantern', 'lantern', -10, 2.0, 0.1, 32]]) {
      if (part === 'lantern') { await ev(`__adm.w.stage('lift')`); await settle(1.4); }
      const pt = await ev(`(() => { const r = __adm.w.actor.rig.w; return '${part}' === 'head' ? r.head : '${part}' === 'weapon' ? [0.5 * (r.weapon.pos[0] + r.weapon.tip[0]), 0.5 * (r.weapon.pos[1] + r.weapon.tip[1]), 0.5 * (r.weapon.pos[2] + r.weapon.tip[2])] : (r.offBlade ? [0.5 * (r.offBlade.base[0] + r.offBlade.tip[0]), 0.5 * (r.offBlade.base[1] + r.offBlade.tip[1]), 0.5 * (r.offBlade.base[2] + r.offBlade.tip[2])] : r.off.pos); })()`);
      await ev(`__adm.at(${JSON.stringify(pt)}, ${az}, ${dist}, ${dy}, ${fov})`); await settle(0.05); fs.writeFileSync(`${out}${mood}-${nm}.jpg`, Buffer.from(await shot(), 'base64')); console.log('wrote', `${mood}-${nm}.jpg`, lap());
    }
  } else if (kind === 'pose') {
    await stage(); await setMood(a || 'dusk');
    const [az, dist, eye, tgt] = [+(c || 0), +(d5 || 11), +(e6 || 2.0), 0];
    await ev(`(async () => { await __adm.fresh(); __adm.w.stage(${JSON.stringify(b)}); return 1; })()`); await settle(1.6);
    const H = (await ev('__adm.w.S')) * 1.75; await ev(`__adm.cam(${az}, ${dist}, ${eye}, ${tgt || H * 0.48}, 34)`); await settle(0.05);
    fs.writeFileSync(`${out}${mood}-pose-${b}.jpg`, Buffer.from(await shot(), 'base64')); console.log('wrote', `${mood}-pose-${b}.jpg`, lap());
  } else if (kind === 'winds') {
    await stage(); await setMood(a || mood || 'dusk');
    const blows = await ev('Object.keys(__adm.w.M.BLOWS)'), solo = { reapL: ['drown', 'reapL'], pulse: ['drown', 'reapL', 'pulse'], reapR: ['drown', 'reapL', 'pulse', 'reapR'] };
    for (const name of blows) {
      const list = solo[name] || [name], idx = list.length - 1;
      const got = await ev(`(async () => { const w = __adm.w; await __adm.fresh(); __adm.blow(${JSON.stringify(list)}); const ok = await __adm.until(() => w.si === ${idx} && w.threat && w.threat.hold > 0.75, 16); return ok + ' ' + w.blowName; })()`);
      await ev('__adm.eye()'); await ev(frames3); await sleep(200); fs.writeFileSync(`${mv}wind-${name}.jpg`, Buffer.from(await shot(), 'base64')); console.log('wrote', `wind-${name}.jpg`, got, lap());
    }
    await ev('__adm.fresh()'); await ev('__adm.eye()'); await settle(0.05); fs.writeFileSync(`${mv}wind-0guard.jpg`, Buffer.from(await shot(), 'base64'));
  } else if (kind === 'clips') {
    await stage(); await setMood(mood || 'dusk');
    // [name, the blows it is struck out of, what is done at the instant the last of them arrives, frames, seconds between them]
    const CL = [['thrown-cleave', ['cutL'], 'w.recoil()', 6, 0.1], ['broken-cleave', ['cutL'], "w.breakGuard('broken', 2.1)", 10, 0.26], ['broken-wash', ['wash'], "w.breakGuard('open', 1.6, 0.22, 0.5)", 10, 0.24],
      ['wrath', null, 'w.shatter(2.2)', 8, 0.25], ['surge', null, 'w._surge()', 10, 0.27], ['rise', null, "w.reassemble(w.rank); w.wake()", 10, 0.42], ['post', null, "w.reassemble(w.rank)", 2, 0.5]].filter((q) => !a || a.split(',').includes(q[0]));
    for (const [name, blows, act, n, dt] of CL) {
      const got = await ev(`(async () => { const w = __adm.w; await __adm.fresh(); ${blows ? `__adm.blow(${JSON.stringify(blows)}); await __adm.until(() => w.state === 'blow' && w.threat && w.threat.eta < 0.03, 12);` : ''} ${act}; await __adv(0.04); return w.state + ' ' + (w.m.clip && w.m.clip.name); })()`);
      const shots = { eye: [], side: [] };
      for (let i = 0; i < n; i++) { for (const v of ['eye', 'side']) { await ev(`__adm.${v}()`); await ev(frames3); shots[v].push(await shot(84)); } await ev(`__adv(${dt})`); }
      for (const v of ['eye', 'side']) await sheet(`${mv}clip-${name}-${v}.jpg`, shots[v], { cols: Math.ceil(n / 2), tw: 400, th: 225, port: PORT });
      console.log('wrote', `clip-${name}-eye/side.jpg`, got, lap());
    }
  } else if (kind === 'string') {
    await stage(); await setMood(mood || 'dusk');
    const blows = b.split(','), n = Math.max(6, Math.min(24, +(c || 16))), dt = +(d5 || 0.25);
    const got = await ev(`(async () => { const w = __adm.w; await __adm.fresh(); __adm.blow(${JSON.stringify(blows)}); await __adv(0.3); return w.state + ' ' + (w.m.clip && w.m.clip.name) + ' ' + w.m.clip.dur.toFixed(2); })()`);
    const shots = { eye: [], side: [] };
    for (let i = 0; i < n; i++) { for (const v of ['eye', 'side']) { await ev(`__adm.${v}()`); await ev(frames3); shots[v].push(await shot(84)); } await ev(`__adv(${dt})`); }
    for (const v of ['eye', 'side']) await sheet(`${mv}${a}-${v}.jpg`, shots[v], { cols: Math.ceil(n / 2), tw: 400, th: 225, port: PORT });
    console.log('wrote', `${a}-eye/side.jpg`, got, lap());
  } else if (kind === 'buff') {
    // a pilgrim fit to stand before a hidden lord for a while (a fresh save is a level-one pilgrim): buff:<health>:<attack>:<shield> points added
    console.log('buff →', await ev(`(() => { const g = __game; g.p.stats.health += ${+(a || 30)}; g.p.stats.attack += ${+(b || 40)}; g.p.stats.shield += ${+(c || 6)}; g.save(); g.emit('points', g.p.points); return { hp: g.maxHealth, attack: g.attack, shield: g.shieldPoints }; })()`));
  } else if (kind === 'rings') {
    // a fight in earnest against a pilgrim who stands and takes it (the bot, idle), the admiral held in the last third of its life and
    // made to choose only patterns with the lantern in them: every time sea-fire goes out, frames from the pilgrim's eyes as the ring opens
    await unstage();
    const secs = +(a || 40), want = +(b || 3), bot = spawn('node', ['tools/bot.js', '--enc=h_terrace', '--keep', `--mode=${c || 'idle'}`, `--secs=${secs}`, `--port=${PORT}`], { cwd: root, stdio: 'ignore' });
    await sleep(4000);
    console.log('rings →', await ev(`(() => { const d = __duel; window.__rings = []; if (!d.__ringHook) { const ow = d.onWarden.bind(d); d.onWarden = (ev, x) => { if (ev === 'slam' && x.kind === 'seafire') { window.__rings.push({ t: performance.now(), blow: d.warden.blowName }); window.__slow = 0.18; setTimeout(() => { window.__slow = 0; }, 1400); } return ow(ev, x); }; d.__ringHook = true; }
      const w = d.warden, M = w.M; w.M = { ...M, STRINGS: M.STRINGS.filter((q) => q.blows.some((n) => M.BLOWS[n].hand === 'L')) }; w.phase = 3; return w.M.STRINGS.map((q) => q.id).join(','); })()`));
    let got = 0, seen = 0; const t1 = Date.now() + (secs - 6) * 1000;
    while (got < want && Date.now() < t1) {
      const n = await ev('window.__rings.length'); if (n > seen) { seen = n; const blow = await ev('window.__rings[window.__rings.length - 1].blow'); for (const [k, wait] of [[0, 150], [1, 450], [2, 700]]) { await sleep(wait); fs.writeFileSync(`${mv}ring-${got}-${blow}-${k}.jpg`, Buffer.from(await shot(84), 'base64')); } console.log('wrote', `ring-${got}-${blow}-*.jpg`, lap()); got++; }
      await sleep(40);
    }
    console.log('rings seen', seen, '· the fight:', JSON.stringify(await ev(`(() => { const d = __duel, w = d.warden; return { mode: d.mode, w: w.state, whp: Math.round(w.hp), hp: Math.round(d.pl.hp), stats: d.stats }; })()`)));
    bot.kill(); await ev('window.__slow = 0; clearInterval(window.__bot); 1');
  } else if (kind === 'bot') {
    await unstage();
    const secs = +(a || 60), mode = b || 'human', extra = c ? c.split(',') : [];
    const r = spawnSync('node', ['tools/bot.js', '--enc=h_terrace', '--keep', `--mode=${mode}`, `--secs=${secs}`, `--port=${PORT}`, '--lines=30', ...extra], { cwd: root, encoding: 'utf8', timeout: (secs + 40) * 1000 });
    const txt = (r.stdout || '') + (r.stderr || ''); let k = 1; while (fs.existsSync(`${mv}bot-${k}.txt`)) k++; fs.writeFileSync(`${mv}bot-${k}.txt`, `# tools/bot.js --enc=h_terrace --keep --mode=${mode} --secs=${secs} ${extra.join(' ')}\n` + txt); botN++;
    console.log(`── bot ${k} (${mode}, ${secs} s${extra.length ? ', ' + extra.join(' ') : ''})`); console.log(txt.trim().split('\n').filter((l) => /^(ended|events|final|tries|  pressed|ERR|cannot)/.test(l) || /break|victory|defeat/.test(l)).slice(0, 40).join('\n'), lap());
  }
}
await unstage().catch(() => {});
console.log('page error:', await ev("String(window.__err || 'none')").catch(() => '?'));
console.log('errors in the page:', errors.length, errors.slice(0, 8));
ws.close(); process.exit(0);
