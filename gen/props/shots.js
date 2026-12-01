// node gen/props/shots.js [--port=9566] [--only=name,name] [--studio]   → out/props/treasure-*.jpg
// Stills of the treasure props in the engine: the coffer shut and open and the purse, on the long bridge, at about one
// metre and about five from the pilgrim's eye, in both moods; then (with --studio) studio sheets of each mesh.
// It talks to a headless Chrome that is ALREADY running with the game as its first tab — run it through the session
// tool, which takes the machine-wide browser lock and starts and stops the browser:
//   tools/session.sh 9566 '' 'node gen/props/shots.js --studio'
// The page's library does not know the asset yet (the game does not load it): it is handed over here, by hand.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import WebSocket from 'ws';

const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const PORT = +(flags.port || 9566), root = new URL('../../', import.meta.url).pathname, out = root + 'out/props/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), only = flags.only ? String(flags.only).split(',') : null, t0 = Date.now(), lap = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
fs.mkdirSync(out, { recursive: true });
process.on('uncaughtException', (e) => { console.error(e); process.exit(1); }); process.on('unhandledRejection', (e) => { console.error(e); process.exit(1); });

// stills: [name, what ('shut' | 'open' | 'purse'), mood, az (deg round it from its front), dist (m), eye height, target height, fov (0: the game's own)]
const SHOTS = [];
for (const mood of ['dusk', 'eclipse']) {
  SHOTS.push([`${mood}-chest-shut-5m`, 'shut', mood, 6, 5, 1.68, 0.5, 0], [`${mood}-chest-shut-1m`, 'shut', mood, 14, 1.15, 1.68, 0.36, 0], [`${mood}-chest-shut-close`, 'shut', mood, 24, 1.5, 1.2, 0.33, 32],
    [`${mood}-chest-open-5m`, 'open', mood, 6, 5, 1.68, 0.5, 0], [`${mood}-chest-open-1m`, 'open', mood, 10, 1.15, 1.68, 0.42, 0], [`${mood}-chest-open-close`, 'open', mood, -22, 1.5, 1.3, 0.42, 32],
    [`${mood}-purse-5m`, 'purse', mood, 8, 5, 1.68, 0.3, 0], [`${mood}-purse-1m`, 'purse', mood, 18, 1.1, 1.68, 0.05, 0], [`${mood}-purse-close`, 'purse', mood, 30, 0.75, 0.55, 0.05, 30]);
}
const shots = SHOTS.filter((s) => !only || only.some((o) => s[0].includes(o)));

let target = null;
for (let i = 0; i < 60 && !target; i++) { try { const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8790')); } catch { /* not up yet */ } if (!target) await sleep(500); }
if (!target) { console.error(`no game page on port ${PORT}: run this through tools/session.sh ${PORT} '' '…'`); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
let seq = 0; const pending = new Map(), errors = [];
ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 400));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 400)); });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails.text).slice(0, 800)); return r.result && r.result.result ? r.result.result.value : undefined; };
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
for (let i = 0; ; i++) { if (await ev('!!(window.__c && window.__c.state && window.__c.state.world && window.__texReady && window.__duel)').catch(() => false)) break; if (i > 240) { console.error('timeout waiting for the page', await ev('window.__err || null').catch(() => '?')); process.exit(1); } await sleep(500); }
console.log('page ready', lap()); await sleep(1000);
const errBefore = errors.length;
console.log('setup →', await ev(`(async () => {
  const d = __duel, lib = d.lib, THREE = await import('three'), bust = '?v=' + Date.now();
  if (!lib.sets.some((s) => s.info.meshes.chest_body)) {
    const j = await fetch('assets/props/treasure.json' + bust).then((r) => (r.ok ? r.json() : null)); if (!j) return 'no asset';
    lib.sets.push({ info: j, bin: await fetch('assets/props/treasure.bin' + bust).then((r) => r.arrayBuffer()) });
  }
  const info = lib.sets.find((s) => s.info.meshes.chest_body).info.props, y0 = d.warden.home[1];
  const high = (x, z, r) => { let y = -1e9; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7]]) y = Math.max(y, d.groundY(x + dx, z + dz, y0)); return y; };
  const P = { chest: [0, d.groundY(0, 116, y0), 116], purse: [1.2, high(1.2, 117.25, 0.13), 117.25] };
  const g = window.__tr = { THREE, P, info, at: P.chest, fov0: d.fov0, sets: {} };
  const put = (grp, M) => { grp.matrix.copy(M); grp.matrixWorld.copy(M); grp.matrixWorldNeedsUpdate = true; for (const ch of grp.children) ch.matrixWorld.copy(M); for (const ch of (grp.userData.casters || [])) { ch.matrix.copy(M); ch.matrixWorld.copy(M); } };
  const make = (name, set) => { const grp = lib.build(name, set, true); if (!grp) throw new Error('no mesh ' + name); d.ctx.scene.add(grp); return grp; };
  const cs = g.sets.chest = lib.lightSet(false), ps = g.sets.purse = lib.lightSet(false);
  g.body = make('chest_body', cs); g.lid = make('chest_lid', cs); g.purse = make('purse', ps);
  g.glow = g.body.children.filter((c) => c.material.name === info.chest.glow).map((c) => c.material); g.emit0 = g.glow.length ? g.glow[0].uniforms.uEmit.value : null;
  g.light = () => { lib.light(cs, new THREE.Vector3(P.chest[0], P.chest[1] + 0.35, P.chest[2]), 1); lib.light(ps, new THREE.Vector3(P.purse[0], P.purse[1] + 0.1, P.purse[2]), 1); };
  /** The lid at an angle (degrees open), the hoard's light with it. */
  g.open = (deg) => {
    const c = P.chest, h = info.chest.hinge;
    put(g.body, new THREE.Matrix4().makeTranslation(c[0], c[1], c[2]));
    put(g.lid, new THREE.Matrix4().makeTranslation(c[0] + h[0], c[1] + h[1], c[2] + h[2]).multiply(new THREE.Matrix4().makeRotationX(-deg * Math.PI / 180)));
    for (const m of g.glow) m.uniforms.uEmit.value = g.emit0 * Math.min(1, deg / 60);
    return deg;
  };
  put(g.purse, new THREE.Matrix4().makeTranslation(P.purse[0], P.purse[1], P.purse[2]).multiply(new THREE.Matrix4().makeRotationY(0.5)));
  g.open(0); g.light();
  g.cam = (what, az, dist, eye, tgt, fov) => { const c = __c, p = c.player, at = g.at = what === 'purse' ? P.purse : P.chest, r = az * Math.PI / 180, x = at[0] + Math.sin(r) * dist, z = at[2] + Math.cos(r) * dist, f = fov || g.fov0;
    p.fly = true; p.place(x, at[1] + eye - 1.68, z, r, Math.atan2(tgt - eye, dist)); d.fov0 = f; d.fovBase = f; c.camera.fov = f; c.camera.updateProjectionMatrix(); c.post.mAdapt.uniforms.uInit.value = 1; };
  if (d.vm && d.vm.show) d.vm.show(false);
  for (const id of ['ui', 'hint', 'area', 'stats', 'hud']) { const el = document.getElementById(id); if (el) el.style.display = 'none'; }
  return 'ok — chest at ' + P.chest.map((v) => v.toFixed(2)).join(', ') + ' · glow materials ' + g.glow.length + ' (uEmit ' + g.emit0 + ') · casters ' + (g.body.userData.casters || []).length + '+' + (g.lid.userData.casters || []).length + ' · info ' + JSON.stringify(info.chest);
})()`));
let mood = null, state = null;
for (const [name, what, md, az, dist, eye, tgt, fov] of shots) {
  if (md !== mood) { await ev(`__c.mood.set('${md}', true)`); mood = md; await sleep(900); await ev('__tr.light(), 1'); }
  const want = what === 'open' ? 105 : 0; if (want !== state) { await ev(`__tr.open(${want})`); state = want; }
  await ev(`__tr.cam('${what}', ${az}, ${dist}, ${eye}, ${tgt}, ${fov})`); await sleep(1200);
  await ev('__tr.light(), 1'); await sleep(200);
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
  fs.writeFileSync(out + 'treasure-' + name + '.jpg', Buffer.from(r.result.data, 'base64')); console.log('wrote', 'treasure-' + name + '.jpg', lap());
}
console.log('console errors while they were shown:', errors.length - errBefore, errors.slice(errBefore, errBefore + 6));
if (errBefore) console.log('(errors before:', errBefore, errors.slice(0, 3), ')');
await ev("__c.mood.set('dusk', true)").catch(() => {});
ws.close();
if (flags.studio) {
  const STUDIO = [
    ['treasure-studio-body.jpg', ['chest_body@8,-26,0', 'chest_body@42,-22,0', 'chest_body@0,-90,0', 'chest_body@6,0,0@0,0.1,0.14', 'chest_body@62,-12,0@-0.1,0.05,0.2', 'chest_body@10,154,0'], 3],
    ['treasure-studio-lid.jpg', ['chest_lid@28,-24,0', 'chest_lid@70,-10,0', 'chest_lid@-60,-20,0', 'chest_lid@40,-24,0@0.22,0.1,0.16'], 4],
    ['treasure-studio-purse.jpg', ['purse@14,-30,0', 'purse@50,40,0', 'purse@14,150,0', 'purse@24,-30,0@-0.03,0.0,0.07'], 4],
  ].filter((s) => !only || only.some((o) => s[0].includes(o) || o === 'studio'));
  for (const [file, views, cols] of STUDIO) { const r = spawnSync('node', ['gen/actors/studio.js', 'out/props/' + file, ...views, `--port=${PORT}`, '--size=720', `--cols=${cols}`], { cwd: root, encoding: 'utf8' }); console.log((r.stdout || '').trim().split('\n').pop(), (r.stderr || '').trim().slice(0, 300), lap()); }
}
process.exit(0);
