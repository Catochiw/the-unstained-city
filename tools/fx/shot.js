// Screenshot tool: drives a headless Chrome over the DevTools protocol so renders can be checked without a visible window.
//   node tools/shot.js <out-prefix> "x,y,z,yaw,pitch[,fov]" ["x,y,z,yaw,pitch" ...] [--reload] [--w=1280 --h=720] [--js="expr"] [--wait=1500]
import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';
const FXB = process.env.FX_BASE || 'http://localhost:8791';

const args = process.argv.slice(2), flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const pos = args.filter((a) => !a.startsWith('--')), prefix = pos[0], cams = pos.slice(1);
const PORT = flags.port || 9558, URL0 = flags.url || FXB + '/?cam=0,3,171,0,0&px=1000000&shot=1' + (flags.q ? '&' + flags.q : '');
const W = +flags.w || 1280, H = +flags.h || 720;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
let target = list.find((t) => t.type === 'page' && t.url.startsWith(FXB));
if (!target) target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(URL0)}`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
let seq = 0; const pending = new Map();
ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails.text)); return r.result && r.result.result ? r.result.result.value : undefined; };

await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
const loaded = await ev('!!(window.__c && window.__c.state && window.__c.state.world)').catch(() => false);
if (flags.reload || !loaded) {
  await send('Page.navigate', { url: URL0 });
  const t0 = Date.now();
  for (;;) { await sleep(500); const ok = await ev('!!(window.__c && window.__c.state && window.__c.state.world && window.__texReady)').catch(() => false); if (ok) break; if (Date.now() - t0 > 120000) { console.error('timeout waiting for the page; errors:', await ev('window.__err || null').catch(() => '?')); process.exit(1); } }
  console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's');
  await sleep(1500);
}
if (flags.js) console.log('js →', JSON.stringify(await ev(flags.js)));
if (flags.tour) {
  const n = +flags.tour || 12;
  for (let k = 0; k < n; k++) {
    await ev(`(() => { const c = __c; if (!c.tourAt) return; c.tourAt(${(k + 0.5) / n}); c.post.mAdapt.uniforms.uInit.value = 1; })()`);
    await sleep(+flags.wait || 900);
    const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
    (globalThis.__shots ||= []).push(r.result.data);
  }
  if (!flags.sheet) flags.sheet = 4;
}
// --snap=N [--every=ms]: N captures of the view as it is (no camera placement), e.g. to watch something play out
if (flags.snap) {
  const n = +flags.snap || 6, every = +flags.every || 400;
  for (let k = 0; k < n; k++) {
    if (flags.each) await ev(flags.each.replace(/\$k/g, String(k)));
    await sleep(every);
    const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    (globalThis.__shots ||= []).push(r.result.data);
    if (flags.log) console.log(k, JSON.stringify(await ev(flags.log)));
  }
  if (!flags.sheet) flags.sheet = 4;
}
let i = 0;
const uf = await ev('JSON.stringify(__c.world.info.u || null)').then((t) => JSON.parse(t)).catch(() => null);
for (const cam0 of cams) {
  // "u:xu,y,zu,yaw,pitch" = a view given in the upper-ward frame (y above the upper ward, yaw 0 looks "north" there)
  let v = cam0.replace(/^u:/, '').split(',').map(Number);
  if (cam0.startsWith('u:') && uf) { const c = Math.cos(uf.phi), s = Math.sin(uf.phi), xu = v[0], zu = v[2]; v = [uf.o[0] + xu * c + zu * s, uf.o[1] + v[1], uf.o[2] - xu * s + zu * c, (v[3] || 0) + uf.phi * 180 / Math.PI, v[4] || 0, v[5]]; }
  await ev(`(() => { const c = __c, p = c.player; p.fly = true; p.place(${v[0]}, ${v[1]} - 1.68, ${v[2]}, ${(v[3] || 0) * Math.PI / 180}, ${(v[4] || 0) * Math.PI / 180}); c.camera.fov = ${v[5] || 60}; c.camera.updateProjectionMatrix(); c.post.mAdapt.uniforms.uInit.value = 1; })()`);
  await sleep(+flags.wait || 1400);
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
  const file = `${prefix}${cams.length > 1 ? '-' + (++i) : ''}.jpg`;
  if (flags.sheet) { (globalThis.__shots ||= []).push(r.result.data); }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  console.log('wrote', file, (await ev('document.getElementById("dbg").textContent')).split('\n')[0]);
}
// --sheet=N: tile every capture into one contact sheet (N columns) so a whole walk can be judged at a glance
if (flags.sheet && globalThis.__shots && globalThis.__shots.length) {
  const cols = +flags.sheet || 3, shots = globalThis.__shots, tw = +flags.tw || 640, th = Math.round(tw * H / W), rows = Math.ceil(shots.length / cols);
  const t2 = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const w2 = new WebSocket(t2.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
  await new Promise((r) => w2.on('open', r));
  let q = 0; const pend = new Map(); w2.on('message', (d) => { const m = JSON.parse(d); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
  const send2 = (method, params = {}) => new Promise((res) => { const id = ++q; pend.set(id, res); w2.send(JSON.stringify({ id, method, params })); });
  await send2('Emulation.setDeviceMetricsOverride', { width: tw * cols, height: th * rows, deviceScaleFactor: 1, mobile: false });
  const html = `<body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(${cols},${tw}px)">` + shots.map((b) => `<img width=${tw} height=${th} src="data:image/jpeg;base64,${b}">`).join('') + '</body>';
  await send2('Runtime.evaluate', { expression: `document.open(); document.write(${JSON.stringify(html)}); document.close(); new Promise((r) => setTimeout(r, 600))`, awaitPromise: true });
  const r2 = await send2('Page.captureScreenshot', { format: 'jpeg', quality: 86 });
  fs.writeFileSync(`${prefix}-sheet.jpg`, Buffer.from(r2.result.data, 'base64')); console.log('wrote', `${prefix}-sheet.jpg`);
  await fetch(`http://127.0.0.1:${PORT}/json/close/${t2.id}`); w2.close();
}
ws.close();
