// Ask the headless page one thing:  node tools/q.js <port> "<expression>"   (prints the JSON of its value; gives up after 8 s)
import WebSocket from 'ws';
const FXB = process.env.FX_BASE || 'http://localhost:8791';
const PORT = process.argv[2] || 9558, expr = process.argv[3];
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(), target = list.find((t) => t.type === 'page' && t.url.startsWith(FXB));
if (!target) { console.log('no page'); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 }); await new Promise((r) => ws.on('open', r));
const t = setTimeout(() => { console.log('TIMEOUT (page not answering)'); process.exit(2); }, +(process.argv[4] || 8000));
ws.on('message', (d) => { const m = JSON.parse(d); if (m.id === 1) { clearTimeout(t); const r = m.result; console.log(JSON.stringify(r.exceptionDetails ? { exception: (r.exceptionDetails.exception && r.exceptionDetails.exception.description || '').slice(0, 500) } : r.result.value)); ws.close(); } });
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } }));
