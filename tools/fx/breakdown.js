// Where a frame's time goes at the fight's viewpoint: the page is measured with the frame-rate cap off while parts are switched off one at a time.
//   node tools/fx/breakdown.js [--port=9558]      (needs the uncapped headless Chrome; reloads the page)
import WebSocket from 'ws';
const FXB = process.env.FX_BASE || 'http://localhost:8791';
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const PORT = flags.port || 9558, BASE = flags.base || FXB, URL0 = BASE + '/?cam=0,1.75,158,0,3&shot=1&px=1600000';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
let target = list.find((t) => t.type === 'page' && t.url.startsWith(BASE));
if (!target) target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(URL0)}`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 64 * 1024 * 1024 }); await new Promise((r) => ws.on('open', r));
let seq = 0; const pending = new Map(); ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails).slice(0, 600)); return r.result.result.value; };
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: URL0 });
for (let i = 0; ; i++) { await sleep(400); if (await ev('!!(window.__c && __c.state && __c.state.world && window.__texReady && __c.duel)').catch(() => false)) break; if (i > 300) throw new Error('load timeout'); }
await sleep(2500);
await ev(`(() => { const c = __c; window.__m = async (n = 140) => { let last = 0, js = 0; const d = []; const jsT = []; await new Promise((res) => { const tick = (t) => { if (last) d.push(t - last); last = t; if (d.length >= n) return res(); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); d.sort((a, b) => a - b); return { med: +d[d.length >> 1].toFixed(2), mean: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(2), p95: +d[Math.floor(d.length * 0.95)].toFixed(2) }; };
  window.__size = (px) => { const w = 1600, h = 1000, s = Math.sqrt(px / (w * h)); c.renderer.setSize(Math.round(w * s), Math.round(h * s), false); c.post.setSize(Math.round(w * s), Math.round(h * s)); };
  window.__orig = { shadows: c.shadows.update.bind(c.shadows), post: c.post.render.bind(c.post), pass: c.post.pass.bind(c.post) }; return 1; })()`);
const run = async (label, setup, teardown = '') => { await ev(`(() => { ${setup}; return 1; })()`); await sleep(500); const r = await ev('__m()'); console.log(label.padEnd(54), `median ${String(r.med).padStart(6)} ms   mean ${String(r.mean).padStart(6)}   p95 ${String(r.p95).padStart(6)}`); if (teardown) await ev(`(() => { ${teardown}; return 1; })()`); return r; };
console.log('viewpoint: bridge head looking at the castle, 1600×1000, frame-rate cap off; ' + await ev('(() => { const i = __c.renderer.info.render; return i.calls + " calls, " + (i.triangles / 1e6).toFixed(2) + "M triangles"; })()'));
await run('as shipped (1.60 Mpx)', '__size(1.6e6)');
const variant = (label, from, to) => run(label, `window.__saved = []; for (const m of __c.materials.mats.values()) { if (!m.fragmentShader.includes(${JSON.stringify(from)})) continue; __saved.push([m, m.fragmentShader]); m.fragmentShader = m.fragmentShader.split(${JSON.stringify(from)}).join(${JSON.stringify(to)}); m.needsUpdate = true; }`, 'for (const [m, f] of __saved) { m.fragmentShader = f; m.needsUpdate = true; }');
await sleep(300);
await variant('1.60 Mpx, surface shader without sun shadows', 'float sh = sunShadow(vW, Ng, gl_FragCoord.xy);', 'float sh = 1.0;');
await variant('1.60 Mpx, shadows only where the face is toward the sun', 'float sh = sunShadow(vW, Ng, gl_FragCoord.xy);', 'float sh = dot(Ng, uSunDir) > -0.05 ? sunShadow(vW, Ng, gl_FragCoord.xy) : 0.0;');
await variant('1.60 Mpx, surface shader without glass tint', 'vec3 sun = uSunColor * sh * glassTint(vW + Ng * 0.04);', 'vec3 sun = uSunColor * sh;');
await variant('1.60 Mpx, surface shader without sky reflection', 'vec3 env = mix(irr * 1.1, skyColor(R, rough), skyVis * smoothstep(-0.25, 0.1, R.y + sky * 0.2));', 'vec3 env = irr * 1.1;');
await variant('1.60 Mpx, surface shader without weathering noise', '#ifdef WEATHER', '#ifdef WEATHER_OFF');
await variant('1.60 Mpx, surface shader without detail normal', '#ifdef DETAIL', '#ifdef DETAIL_OFF');
await run('1.60 Mpx, as shipped again', '');
await run('1.60 Mpx, sky hidden', '__c.sky.mesh.visible = false', '__c.sky.mesh.visible = true');
await run('1.60 Mpx, world hidden (sky, sea, fighters, post only)', '__c.world.group.visible = false', '__c.world.group.visible = true');
ws.close();
