// The warden's blows, stepped frame by frame and photographed from several sides at once (the real model, the real light).
//   node tools/blow.js <out-prefix> --blows=cutL,cutR [--n=14] [--dt=0.1] [--t0=0.3] [--views=eye,side] [--port=9334] [--clip=stagger] [--tw=420]
// The fight's clock is frozen and advanced by hand, the warden fights a fixed mark, and the camera flies free.
import fs from 'node:fs';
import WebSocket from 'ws';
import { sheet } from './sheet.js';
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const prefix = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'out/shots/blow', PORT = flags.port || 9334;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(), target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8790'));
if (!target) { console.error('open the page first with tools/shot.js --port=' + PORT + ' --reload'); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 }); await new Promise((r) => ws.on('open', r));
let seq = 0; const pending = new Map(); ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails).slice(0, 400)); return r.result.result.value; };
const blows = String(flags.blows || 'cutL').split(','), n = +(flags.n || 14), dt = +(flags.dt || 0.1), t0 = +(flags.t0 || 0.3), views = String(flags.views || 'eye,side').split(',');
// step the frozen clock by `s` seconds in sixtieths, letting each one be drawn
const STEP = `window.__adv = async (s) => { for (let k = Math.round(s * 60); k > 0; k--) { window.__step = 1 / 60; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); } }`;
await ev(`(async () => { const d = __c.duel; if (window.__bot) clearInterval(window.__bot); window.__freeze = false; for (let i = 0; i < 3 && (d.mode === 'dead' || d.mode === 'result'); i++) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true })); await new Promise((r) => setTimeout(r, 700)); } return d.mode; })()`);
if (flags.enc) console.log('encounter →', await ev(`__c.duel.goto(${JSON.stringify(flags.enc)})`));
await ev(`(async () => { ${STEP}; const c = __c, d = c.duel, w = d.warden, p = c.player; if (window.__bot) clearInterval(window.__bot); window.__slow = 0; window.__freeze = true; window.__step = 0;
  if (d.mode === 'duel') d.disengage(); d.finish = null; d.after2 = null; w.reassemble(w.rank); c.state.tour = null; p.fly = true; p.enabled = true;
  const h = w.home, hf = [Math.sin(w.homeYaw), Math.cos(w.homeYaw)], D0 = ${+(flags.dist || 2.7)}; window.__foeTarget = [h[0] + hf[0] * D0, h[1], h[2] + hf[1] * D0];
  w.wake(); for (let i = 0; i < 80 && w.state !== 'guard'; i++) await __adv(0.05); w.wait = 99; await __adv(0.6);
  ${flags.clip ? `w._go('staged'); w._play(w.M.CLIPS[${JSON.stringify(flags.clip)}] || (await import('/js/game/moves.js')).CLIPS[${JSON.stringify(flags.clip)}], 0.1);` : `w.poise = -99; w._string({ id: 'demo', blows: ${JSON.stringify(blows)}, beats: ${JSON.stringify(blows.map(() => 1))}, w: 1, stage: 1 });`}
  await __adv(${t0}); return w.state; })()`);
const CAMS = { eye: [[0, 1.68, 2.7], [0, 2.05, 0], 65], side: [[4.6, 1.9, 0.8], [0, 1.85, 0.8], 46], q: [[-3.3, 2.3, 4.3], [0, 1.8, 0.3], 50], back: [[1.6, 2.6, -4.2], [0, 1.7, 0.6], 52], top: [[0, 8.5, 1.0], [0, 0, 0.9], 42] };
const SC = +(flags.scale || 1);   // --scale=1.4: move the cameras out for a larger foe
const look = (name) => { const [e, t, fov] = CAMS[name]; return `(() => { const c = __c, p = c.player, w = c.duel.warden, h = w.home, cs = Math.cos(w.homeYaw), sn = Math.sin(w.homeYaw), at = (q) => [h[0] + (q[0] * cs + q[2] * sn) * ${SC}, h[1] + q[1] * ${SC}, h[2] + (-q[0] * sn + q[2] * cs) * ${SC}], e = at([${e}]), t = at([${t}]), dx = t[0] - e[0], dy = t[1] - e[1], dz = t[2] - e[2];
  p.fly = true; p.place(e[0], e[1] - 1.68, e[2], Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); c.camera.fov = ${fov}; c.camera.updateProjectionMatrix(); return 1; })()`; };
const shots = Object.fromEntries(views.map((v) => [v, []]));
for (let i = 0; i < n; i++) {
  for (const v of views) { await ev(look(v)); await ev('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))'); const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 84 }); shots[v].push(r.result.data); }
  await ev(`__adv(${dt})`);
}
await ev('window.__freeze = false; window.__foeTarget = null; __c.player.fly = false; __c.camera.fov = 60; __c.camera.updateProjectionMatrix(); 1');
ws.close();
for (const v of views) { const file = `${prefix}-${v}.jpg`; await sheet(file, shots[v], { cols: Math.ceil(n / 2), tw: +(flags.tw || 420), th: Math.round(+(flags.tw || 420) * 720 / 1280), port: PORT }); console.log('wrote', file); }
