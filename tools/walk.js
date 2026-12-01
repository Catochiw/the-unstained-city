// Walk test: drives the first-person controller in the headless page and reports where it ends up.
//   node tools/walk.js            (needs the page already open in the headless Chrome on port 9333; run tools/shot.js first)
import WebSocket from 'ws';
const PORT = (process.argv.find((a) => a.startsWith('--port=')) || '--port=9333').slice(7), list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8790'));
if (!target) { console.error('open the page first with tools/shot.js'); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((r) => ws.on('open', r));
let seq = 0; const pending = new Map();
ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
// each leg: [name, start x, y(feet), z, yaw°, keys, seconds, frame ('w' | 'u')]
const legs = [
  ['road → bridgehead', 0, null, 'spawn', 0, ['KeyW'], 6, 'w'],
  ['bridge → gate passage', 0, 0.1, 100, 0, ['KeyW', 'ShiftLeft'], 7, 'w'],
  ['court', 0, 0.1, 52, 0, ['KeyW'], 4, 'w'],
  ['great stair, lower flight', 10.2, 0.1, 11.7, 90, ['KeyW'], 5.5, 'w'],
  ['great stair, upper flight', -5.6, 6.05, 11.7, 90, ['KeyW'], 6.5, 'w'],
  ['forecourt → cloister → garth', 0, 0.05, 20, 0, ['KeyW'], 6, 'u'],
  ['hall, screen to dais', 4, 0.1, -21.2, 90, ['KeyW'], 9, 'u'],
  ['keep stair', -46.5, 0.05, -45, -90, ['KeyW'], 7, 'u'],
  ['nave → throne', -27, 6.05, -45, -90, ['KeyW', 'ShiftLeft'], 7, 'u'],
  ['cloister → chapel', 9.5, 0.05, 0, -90, ['KeyW'], 8, 'u'],
  ['north walk → hall', 10.85, 0.05, -11, 0, ['KeyW'], 3, 'u'],
  ['cloister → parvis', -9.5, 0.05, 0, 90, ['KeyW'], 4, 'u'],
  ['hall → parvis', -20, 0.4, -16.1, 90, ['KeyW'], 4, 'u'],
  ['great stair, going down', -21, 12.05, 11.7, -90, ['KeyW'], 9, 'w'],
  ['keep stair, going down', -31.5, 6.05, -45, 90, ['KeyW'], 6, 'u'],
  ['road, back uphill', 0, 0.1, 152, 180, ['KeyW'], 6, 'w'],
];
for (const [name, x, y, z, yaw, keys, secs, fr] of legs) {
  const r = await ev(`(async () => {
    const c = __c, p = c.player, u = c.world.info.u, sp = c.world.info.spawn;
    let X = ${x}, Y = ${y === null ? 'sp[1]' : y}, Z = ${z === 'spawn' ? 'sp[2]' : z}, yaw = ${yaw};
    if ('${fr}' === 'u') { const cs = Math.cos(u.phi), sn = Math.sin(u.phi), xu = X, zu = Z; X = u.o[0] + xu * cs + zu * sn; Z = u.o[2] - xu * sn + zu * cs; Y += u.o[1]; yaw += u.phi * 180 / Math.PI; }
    c.state.tour = null; p.fly = false; p.enabled = true; p.keys.clear(); p.place(X, Y, Z, yaw * Math.PI / 180, 0); if (c.duel) c.duel.prevZ = Z;   // (being set down past the bridge head is not walking through the warden's bar)
    await new Promise((r) => setTimeout(r, 400));
    const a = p.pos.clone(); ${JSON.stringify(keys)}.forEach((k) => p.keys.add(k));
    await new Promise((r) => setTimeout(r, ${secs * 1000})); p.keys.clear();
    await new Promise((r) => setTimeout(r, 300));
    const b = p.pos; return { from: [a.x, a.y, a.z].map((v) => +v.toFixed(1)), to: [b.x, b.y, b.z].map((v) => +v.toFixed(1)), moved: +Math.hypot(b.x - a.x, b.z - a.z).toFixed(1), rise: +(b.y - a.y).toFixed(2), ground: p.onGround };
  })()`);
  console.log(name.padEnd(28), JSON.stringify(r));
}
ws.close();
