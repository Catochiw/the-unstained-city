// Stills of chosen moments of a fight, at full size: the page is frozen at each one and photographed.
//   node tools/moments.js <out-prefix> [--bot=parry] [--port=9333] [--only=a,b]     (run tools/shot.js --reload first)
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const prefix = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'out/shots/moment', PORT = flags.port || 9333;
const MOMENTS = [
  ['guard', "w.state === 'guard' && w.t > 0.25"],
  ['ready', "w.state === 'stepback' && w.t > 0.5"],
  ['wind', "w.state === 'blow' && w.threat && w.threat.hold > 0.55"],
  ['strike', "w.state === 'blow' && w.threat && w.threat.eta < 0.05"],
  ['parried', "w.state === 'thrown' && w.t > 0.03"],
  ['wind2', "w.state === 'blow' && w.si > 0 && w.threat && w.threat.hold > 0.55"],
  ['open', "w.vulnerable && w.t > 0.12"],
  ['cut', "w.vulnerable && d.hitV > 0.75"],
  ['cut+', "w.vulnerable && d.hitV > 0.02 && d.hitV < 0.3"],
  ['surge', "w.state === 'surge' && w.t > 0.8"],
  ['blast', "w.state === 'surge' && w.t > 1.58"],
  ['risen', "w.state === 'surge' && w.t > 2.2"],
  ['hurt', "d.pl.stun > 0.36"],
  ['hurt+', "d.pl.stun > 0.2 && d.pl.stun < 0.3"],
  ['blocked', "d.vig > 0.4 && d.pl.blocking"],
  ['clang', "w.state === 'parrying' && w.t > 0.07"],
].filter((m) => !flags.only || flags.only.split(',').includes(m[0]));
// --demo=cutL,chop,…: have the warden throw exactly these blows (its guard never gives way), and photograph each one's wind-up, release and arrival
if (flags.demo) {
  const blows = flags.demo.split(','); MOMENTS.length = 0;
  if (flags.met) blows.forEach((b, i) => MOMENTS.push([`${i}${b}-met`, `(w.state === 'thrown' || w.vulnerable) && w.si === ${i} && w.t > 0.015 && w.t < 0.25`], [`${i}${b}-after`, `w.state === 'thrown' && w.si === ${i} && w.t > 0.2`]));
  else blows.forEach((b, i) => MOMENTS.push([`${i}${b}-wind`, `w.state === 'blow' && w.si === ${i} && w.threat && w.threat.hold > 0.7`], [`${i}${b}-go`, `w.state === 'blow' && w.si === ${i} && w.threat && w.threat.eta < 0.2 && w.threat.eta > 0.1`], [`${i}${b}-land`, `w.state === 'blow' && w.si === ${i} && w.threat && w.threat.eta < 0.045`]));
  flags.pre = `w.poise = -99; w._string({ id: 'demo', blows: ${JSON.stringify(blows)}, beats: ${JSON.stringify(blows.map(() => 1))}, w: 1, stage: 1 })`;
}
const bot = spawn('node', ['tools/bot.js', `--mode=${flags.bot || 'parry'}`, '--secs=400', `--port=${PORT}`, ...(flags.enc ? [`--enc=${flags.enc}`] : []), ...(flags.keep ? ['--keep'] : [])], { stdio: 'ignore' });   // --enc=<id>: which encounter of the run (default the bridge head)
await new Promise((r) => setTimeout(r, 2500));
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(), target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8790'));
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 }); await new Promise((r) => ws.on('open', r));
let seq = 0; const pending = new Map(); ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); return r.result.result ? r.result.result.value : null; };
if (flags.pre) console.log('pre →', await ev(`(async () => { const d = __c.duel, w = d.warden; const t0 = performance.now(); while (w.state !== 'guard') { if (performance.now() - t0 > 30000) return 'timeout'; await new Promise((r) => setTimeout(r, 30)); } ${flags.pre}; return 'ok'; })()`));
for (const [name, cond] of MOMENTS) {
  const got = await ev(`(async () => { const d = __c.duel, w = d.warden; window.__slow = 0; const t0 = performance.now(); while (!(${cond})) { if (performance.now() - t0 > 60000) return 'timeout'; await new Promise((r) => requestAnimationFrame(r)); } window.__slow = 1e-5; await new Promise((r) => setTimeout(r, 120)); return w.state + ' ' + (w.blowName || ''); })()`);
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90 }); fs.writeFileSync(`${prefix}-${name}.jpg`, Buffer.from(r.result.data, 'base64')); console.log(name, '→', got);
}
await ev('window.__slow = 0; clearInterval(window.__bot); 1'); bot.kill(); ws.close();
