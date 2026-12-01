// node gen/foes/gatekeeper-shots.js [--only=name,name] [--keep]  → out/foes/gatekeeper/*.jpg
// Every still of the keeper of the gate in ONE visit: starts its own headless Chrome (port 9562), stands the foe on the
// bridge and in the gate passage in its stances, takes the pictures in both moods, runs the studio sheets, and stops Chrome.
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import WebSocket from 'ws';

const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const PORT = 9562, URL0 = 'http://localhost:8790/?cam=0,3,171,0,0&px=1000000&shot=1', root = new URL('../../', import.meta.url).pathname, out = root + 'out/foes/gatekeeper/';
const prof = '/private/tmp/claude-501/-Users-catochiw-dev-tasting-room/7d1585c0-74fa-48af-a19d-b064e480a04e/scratchpad/chrome-gate';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), only = flags.only ? String(flags.only).split(',') : null, t0 = Date.now(), lap = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
fs.mkdirSync(out, { recursive: true });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--window-size=1280,720', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion', '--autoplay-policy=no-user-gesture-required', URL0], { stdio: 'ignore' });
const stop = () => { try { chrome.kill('SIGTERM'); } catch { /* gone */ } spawnSync('pkill', ['-f', `remote-debugging-port=${PORT}`]); };
process.on('exit', stop); process.on('SIGINT', () => process.exit(1)); process.on('uncaughtException', (e) => { console.error(e); process.exit(1); }); process.on('unhandledRejection', (e) => { console.error(e); process.exit(1); });

// the stances it is shown in (units of an ordinary man, the body's own compass): see public/js/game/stance.js
const feet = { R: [-0.24, -0.15, -0.45], L: [0.22, 0.2, 0.15] };
const POSES = {
  guard: { hips: [0, -0.06, 0], hipYaw: 0.2, spine: [0.08, 0.05, 0], grip: [-0.41, -0.47, 0.2], blade: [-0.3, 0.72, 0.62], edge: [1, 0, 0], left: { at: [0.14, -0.35, 0.36], fingers: [-1, 0.04, 0.12], back: [0.12, 0.04, 1] }, feet },
  raised: { hips: [0, -0.1, 0.02], hipYaw: 0.26, spine: [0.1, 0.09, 0], grip: [-0.43, -0.4, 0.06], blade: [-0.55, 0.25, 0.3], edge: [1, 0, 0], left: { at: [0.04, -0.07, 0.42], fingers: [-1, 0, 0.04], back: [0.04, 0, 1] }, feet },
  wind: { hips: [0, -0.08, -0.04], hipYaw: -0.22, spine: [-0.28, 0.02, 0], grip: [-0.44, 0.27, -0.1], blade: [-0.25, 0.85, -0.45], edge: [1, 0, 0], left: { at: [0.2, -0.32, 0.34], fingers: [-1, 0, 0.3], back: [0.3, 0.04, 1] }, feet },
  open: { hips: [0, -0.04, 0], hipYaw: 0, spine: [0, 0.03, 0], grip: [-0.44, -0.44, 0.16], blade: [-0.2, 0.9, 0.35], edge: [1, 0, 0], left: { at: [0.5, -0.36, 0.1], fingers: [-0.25, 0.05, 1], back: [1, 0.03, 0.25] }, feet: { R: [-0.24, -0.02, -0.25], L: [0.24, 0.04, 0.25] } },
};
// stills: [name, pose, mood, place, az (deg round the foe from its front), dist, eye height, target height, fov]
const B = 'bridge', G = 'gate';
const SHOTS = [
  ['dusk-front', 'open', 'dusk', B, 6, 7.2, 1.5, 1.26, 30], ['dusk-front-guard', 'guard', 'dusk', B, 0, 7.2, 1.5, 1.26, 30], ['dusk-threequarter', 'guard', 'dusk', B, 38, 7.2, 1.6, 1.26, 30], ['dusk-maceside', 'guard', 'dusk', B, -44, 7.2, 1.6, 1.26, 30], ['dusk-back', 'guard', 'dusk', B, 180, 7.2, 1.6, 1.26, 30],
  ['dusk-helm', 'open', 'dusk', B, -12, 3.6, 2.25, 2.2, 28], ['dusk-shield-back', 'open', 'dusk', B, 118, 4.6, 1.5, 1.25, 30],
  ['dusk-fight-lowered', 'guard', 'dusk', B, 0, 2.8, 1.68, 2.0, 0], ['dusk-fight-raised', 'raised', 'dusk', B, 0, 2.8, 1.68, 2.0, 0], ['dusk-fight-wind', 'wind', 'dusk', B, 0, 2.8, 1.68, 2.0, 0],
  ['eclipse-front', 'open', 'eclipse', B, 6, 7.2, 1.5, 1.26, 30], ['eclipse-threequarter', 'guard', 'eclipse', B, 38, 7.2, 1.6, 1.26, 30], ['eclipse-helm', 'open', 'eclipse', B, -12, 3.6, 2.25, 2.2, 28],
  ['eclipse-fight-lowered', 'guard', 'eclipse', B, 0, 2.8, 1.68, 2.0, 0], ['eclipse-fight-raised', 'raised', 'eclipse', B, 0, 2.8, 1.68, 2.0, 0],
  ['gate-eclipse-fight', 'guard', 'eclipse', G, 0, 2.8, 1.68, 2.0, 0], ['gate-eclipse-raised', 'raised', 'eclipse', G, 0, 2.8, 1.68, 2.0, 0], ['gate-eclipse-wide', 'guard', 'eclipse', G, 8, 7.5, 1.68, 1.3, 34],
  ['gate-dusk-fight', 'guard', 'dusk', G, 0, 2.8, 1.68, 2.0, 0], ['gate-dusk-wide', 'guard', 'dusk', G, 8, 7.5, 1.68, 1.3, 34],
].filter((s) => !only || only.some((o) => s[0].includes(o)));
const STUDIO = [
  ['studio-helm.jpg', ['gatekeeper/head@0,0,0', 'gatekeeper/head@8,-34,0', 'gatekeeper/head@0,-150,0', 'gatekeeper/torso@0,-26,0', 'gatekeeper/torso@0,160,0', 'gatekeeper/pelvis@0,-26,0'], 3],
  ['studio-door.jpg', ['gatekeeper/offhand@-14,0,90', 'gatekeeper/offhand@166,0,90', 'gatekeeper/offhand@-24,0,90@0.02,0.02,0.2', 'gatekeeper/offhand@-20,0,90@-0.12,0.42,0.17'], 4],
  ['studio-mace.jpg', ['gatekeeper/weapon@0,-30,0', 'gatekeeper/weapon@0,-30,0@0,0.27,0.16', 'gatekeeper/keys@0,-20,0', 'gatekeeper/footL@0,-40,0'], 4],
].filter((s) => !only || only.some((o) => s[0].includes(o)));

let target = null;
for (let i = 0; i < 80 && !target; i++) { await sleep(500); try { const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8790')); } catch { /* not up yet */ } }
if (!target) { console.error('Chrome did not come up'); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
let seq = 0; const pending = new Map(), errors = [];
ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 400));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 400));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push('log: ' + m.params.entry.text.slice(0, 300) + ' ' + (m.params.entry.url || '')); });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails.text).slice(0, 800)); return r.result && r.result.result ? r.result.result.value : undefined; };
await send('Runtime.enable'); await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
for (let i = 0; ; i++) { await sleep(500); if (await ev('!!(window.__c && window.__c.state && window.__c.state.world && window.__texReady && window.__duel)').catch(() => false)) break; if (i > 480) { console.error('timeout waiting for the page', await ev('window.__err || null').catch(() => '?')); process.exit(1); } }
console.log('page ready', lap()); await sleep(1200);
const errBefore = errors.length;
console.log('setup →', await ev(`(async () => {
  const d = __duel, st = await import('/js/game/stance.js'), THREE = await import('three');
  if (!(await d.lib.loadFoe('gatekeeper'))) return 'no asset';
  const y0 = d.warden.home[1], P = { bridge: [0, d.groundY(0, 138, y0), 138], gate: [0, d.groundY(0, 62.2, y0), 62.2] };
  const a = await d.showFoe('gatekeeper', P.bridge, 'rest', 1.5); if (typeof a === 'string') return a;
  const g = window.__gk = { a, st, THREE, P, at: P.bridge, fov0: d.fov0, POSES: ${JSON.stringify(POSES)} };
  const dd = (a.desc.dangles || [])[0]; if (dd) { const mesh = d.lib.build(dd.mesh, a.set, true); if (mesh) { d.ctx.scene.add(mesh); g.keys = { mesh, dd }; } }
  g.pose = (name, place) => { const { K, toPose } = st, S = a.desc.scale, k = K(g.POSES[name]), at = g.at = P[place], feet = {};
    for (const sd of ['R', 'L']) { const [x, z, yaw] = k.feet[sd]; feet[sd] = { pos: [at[0] + x * S, at[1], at[2] + z * S], yaw, pitch: 0, lift: 0 }; }
    a.pose(toPose(k, S, { pos: at.slice(), yaw: 0 }, feet)); a.lightT = 0; a.update(1);
    if (g.keys) { const p = a.point(g.keys.dd.part, g.keys.dd.pivot), Kk = a.rig.K, m = new THREE.Matrix4().makeScale(Kk, Kk, Kk).setPosition(p[0], p[1], p[2]), q = g.keys.mesh; q.matrix.copy(m); q.matrixWorld.copy(m); q.matrixWorldNeedsUpdate = true; for (const ch of q.children) ch.matrixWorld.copy(m); for (const ch of (q.userData.casters || [])) ch.matrixWorld.copy(m); }
    const w = a.rig.w; return 'miss R ' + w.miss.R.toFixed(3) + ' L ' + w.miss.L.toFixed(3); };
  g.cam = (az, dist, eye, tgt, fov) => { const c = __c, p = c.player, at = g.at, r = az * Math.PI / 180, x = at[0] + Math.sin(r) * dist, z = at[2] + Math.cos(r) * dist; const f = fov || g.fov0; p.fly = true; p.place(x, at[1] + eye - 1.68, z, r, Math.atan2(tgt - eye, dist)); d.fov0 = f; d.fovBase = f; c.camera.fov = f; c.camera.updateProjectionMatrix(); c.post.mAdapt.uniforms.uInit.value = 1; const el = document.getElementById('area'); if (el) el.classList.remove('show'); };
  if (d.vm && d.vm.show) d.vm.show(false);
  return 'ok scale ' + a.desc.scale + ' K ' + a.rig.K.toFixed(4) + ' parts ' + a.parts.filter(Boolean).length + '/' + a.parts.length + ' bridge y ' + P.bridge[1].toFixed(2) + ' gate y ' + P.gate[1].toFixed(2) + ' offhand ' + JSON.stringify(a.desc.offhand || null);
})()`));
let mood = null, last = '';
for (const [name, pose, md, place, az, dist, eye, tgt, fov] of SHOTS) {
  if (md !== mood) { await ev(`__c.mood.set('${md}', true)`); mood = md; await sleep(700); }
  const key = pose + '@' + place; let note = '';
  if (key !== last) { note = await ev(`__gk.pose('${pose}', '${place}')`); last = key; }
  await ev(`__gk.cam(${az}, ${dist}, ${eye}, ${tgt}, ${fov})`); await sleep(1100);
  await ev("__gk.a.lightT = 0, __gk.a.update(1), (document.getElementById('area') || { classList: { remove() {} } }).classList.remove('show'), 1"); await sleep(250);
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
  fs.writeFileSync(out + name + '.jpg', Buffer.from(r.result.data, 'base64')); console.log('wrote', name + '.jpg', note, lap());
}
console.log('console errors while it was shown:', errors.length - errBefore, errors.slice(errBefore, errBefore + 6));
if (errBefore) console.log('(errors before it was shown:', errBefore, errors.slice(0, 3), ')');
ws.close();
for (const [file, views, cols] of STUDIO) { const r = spawnSync('node', ['gen/actors/studio.js', 'out/foes/gatekeeper/' + file, ...views, `--port=${PORT}`, '--size=760', `--cols=${cols}`], { cwd: root, encoding: 'utf8' }); console.log((r.stdout || '').trim().split('\n').pop(), (r.stderr || '').trim().slice(0, 300), lap()); }
stop(); console.log('Chrome stopped', lap());
process.exit(0);
