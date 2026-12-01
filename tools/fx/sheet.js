// Tiles images (files or base64 JPEGs) into one contact sheet using the headless Chrome.
//   node tools/sheet.js out.jpg --cols=4 --tw=480 a.jpg b.jpg …
import fs from 'node:fs';
import WebSocket from 'ws';
const FXB = process.env.FX_BASE || 'http://localhost:8791';
export async function sheet(file, shots, { cols = 4, tw = 480, th = 270, port = 9558 } = {}) {
  const rows = Math.ceil(shots.length / cols);
  const t2 = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const w2 = new WebSocket(t2.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
  await new Promise((r) => w2.on('open', r));
  let q = 0; const pend = new Map(); w2.on('message', (d) => { const m = JSON.parse(d); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
  const send2 = (method, params = {}) => new Promise((res) => { const id = ++q; pend.set(id, res); w2.send(JSON.stringify({ id, method, params })); });
  await send2('Emulation.setDeviceMetricsOverride', { width: tw * cols, height: th * rows, deviceScaleFactor: 1, mobile: false });
  const html = `<body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(${cols},${tw}px)">` + shots.map((b) => `<img width=${tw} height=${th} src="data:image/jpeg;base64,${b}">`).join('') + '</body>';
  await send2('Runtime.evaluate', { expression: `document.open(); document.write(${JSON.stringify(html)}); document.close(); new Promise((r) => setTimeout(r, 700))`, awaitPromise: true });
  const r2 = await send2('Page.captureScreenshot', { format: 'jpeg', quality: 86 });
  fs.writeFileSync(file, Buffer.from(r2.result.data, 'base64'));
  await fetch(`http://127.0.0.1:${port}/json/close/${t2.id}`); w2.close();
}
if (process.argv[1] && process.argv[1].endsWith('sheet.js')) {
  const a = process.argv.slice(2), flags = Object.fromEntries(a.filter((x) => x.startsWith('--')).map((x) => { const [k, v] = x.slice(2).split('='); return [k, v ?? true]; })), files = a.filter((x) => !x.startsWith('--'));
  const tw = +(flags.tw || 480); await sheet(files[0], files.slice(1).map((f) => fs.readFileSync(f).toString('base64')), { cols: +(flags.cols || 4), tw, th: Math.round(tw * (+(flags.ar || 0.5625))) });
  console.log('wrote', files[0]);
}
