// Dumps the item pictures the page makes (for looking at them): node tools/icons-dump.js out/shots/icons.jpg
import fs from 'node:fs';
import WebSocket from 'ws';
import { sheet } from './sheet.js';
const PORT = 9334, list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8790'));
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
await new Promise((r) => ws.on('open', r));
let seq = 0; const pending = new Map();
ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const r = await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: `(async () => { const out = []; const d = await import('./js/game/data.js'); for (const it of d.ITEMS) { const u = await __c.state.icons.get(it.id); if (!u) { out.push(null); continue; } const img = new Image(); img.src = u; await img.decode(); const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#16130f'; x.fillRect(0, 0, 256, 256); x.drawImage(img, 0, 0, 256, 256); out.push(c.toDataURL('image/jpeg', 0.9).split(',')[1]); } return out; })()` });
const shots = r.result.result.value.filter(Boolean);
await sheet(process.argv[2] || 'out/shots/icons.jpg', shots, { cols: 7, tw: 256, th: 256 });
console.log('wrote', shots.length, 'icons'); ws.close();
