// Is there room for something on the ground at a spot? For each "x,z[,yHint]" (or name=x,z,yHint): the ground's height
// there, the free distance in eight directions at shin and at knee height, and which way an object backed against the
// nearest wall should face (yaw°, 0 = +z).   node tools/probe.js --port=9334 "name=x,z,y" …      (page must be open)
import WebSocket from 'ws';
const args = process.argv.slice(2), flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const pts = args.filter((a) => !a.startsWith('--')).map((a) => { const [n, r] = a.includes('=') ? a.split('=') : ['', a]; const v = r.split(',').map(Number); return { n, x: v[0], z: v[1], y: v[2] ?? 0.5 }; });
const PORT = flags.port || 9334, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(), target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8790'));
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false }); await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
let seq = 0; const pending = new Map(); ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result.result.value; };
for (let i = 0; i < 240; i++) { if (await ev('!!(window.__duel && window.__c && window.__c.state && window.__c.state.world && window.__texReady)').catch(() => false)) break; await sleep(500); }
const out = await ev(`(() => { const D = __duel, bvh = D.ctx.player.bvh, ray = D._ray, o0 = ray.origin.clone(), d0 = ray.direction.clone(), res = [];
  for (const p of ${JSON.stringify(pts)}) {
    const G = (x, z, y) => { ray.direction.set(0, -1, 0); ray.origin.set(x, y + 1.6, z); const h = bvh.raycastFirst(ray, 2); return h && h.distance < 8 ? ray.origin.y - h.distance : NaN; };
    const gy = G(p.x, p.z, p.y), free = [];
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; let m = 9;
      for (const h of [0.25, 0.7]) { ray.origin.set(p.x, gy + h, p.z); ray.direction.set(Math.sin(a), 0, Math.cos(a)); const hit = bvh.raycastFirst(ray, 2); if (hit && hit.distance < m) m = hit.distance; }
      free.push(+m.toFixed(2)); }
    let near = 0; for (let k = 1; k < 8; k++) if (free[k] < free[near]) near = k;
    // the ground a pace away on each side: is this a ledge?
    const rim = [0, 2, 4, 6].map((k) => +(G(p.x + Math.sin(k * Math.PI / 4) * 0.6, p.z + Math.cos(k * Math.PI / 4) * 0.6, gy + 0.3) - gy).toFixed(2));
    res.push({ n: p.n, x: p.x, z: p.z, gy: +gy.toFixed(3), free, wallAt: near * 45, face: (near * 45 + 180) % 360, rim });
  }
  ray.origin.copy(o0); ray.direction.copy(d0); return res; })()`);
for (const r of out) console.log(`${(r.n || '').padEnd(10)} ${String(r.x).padStart(7)} ${String(r.z).padStart(7)}  ground ${String(r.gy).padStart(7)}  free[N NE E SE S SW W NW→+z,+x…] ${r.free.join(' ')}  wall at ${r.wallAt}° → face ${r.face}°  rim ${r.rim.join(' ')}`);
ws.close();
