// Studio pictures of actor meshes, rendered by the game's own shader in a headless page (the light of the item icons).
//   node gen/actors/studio.js <out.jpg> <mesh>[@rx,ry,rz[@cx,cy,half]] … [--port=9556] [--size=900] [--cols=4] [--bg=#2b2724] [--reload]
//   mesh: a name in actors.json (item/w_warden, vm/handR, guardian/weapon). rx,ry,rz: how the piece is turned (degrees).
//   cx,cy,half: frame a square of half-size `half` centred at (cx, cy) of the turned piece (metres) instead of the whole of it.
// The page must be the game (run tools/shot.js --port=… --reload first, or pass --reload here to load the assets afresh).
import fs from 'node:fs';
import WebSocket from 'ws';
import { sheet } from '../../tools/sheet.js';

const args = process.argv.slice(2), flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const pos = args.filter((a) => !a.startsWith('--')), out = pos[0], PORT = +(flags.port || 9556), size = +(flags.size || 900);
const views = pos.slice(1).map((s) => { const [name, rot, win] = s.split('@'); return { name, rot: rot ? rot.split(',').map(Number) : [0, -24, 0], win: win ? win.split(',').map(Number) : null }; });
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8790'));
if (!target) { console.error('open the game in the headless page first: node tools/shot.js out/x --port=' + PORT + ' --reload'); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 512 * 1024 * 1024 });
await new Promise((r) => ws.on('open', r));
let seq = 0; const pending = new Map();
ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails).slice(0, 600)); return r.result.result.value; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (flags.reload) {
  await send('Page.navigate', { url: 'http://localhost:8790/?cam=0,3,171,0,0&px=1000000&shot=1' });
  for (let i = 0; i < 240; i++) { await sleep(500); if (await ev('!!(window.__c && window.__c.duel && window.__texReady)').catch(() => false)) break; }
  await sleep(1200);
}
const fresh = !!flags.reload;
const shots = await ev(`(async () => {
  const THREE = await import('three'), d = __c.duel, lib = d.lib, ic = d.icons, r = ic.r, size = ${size}, D = Math.PI / 180, views = ${JSON.stringify(views)}, out = [];
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, samples: 4 }), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50);
  const px = new Uint8Array(size * size * 4), tmp = document.createElement('canvas'), cv = document.createElement('canvas'); tmp.width = tmp.height = cv.width = cv.height = size; const tctx = tmp.getContext('2d'), ctx = cv.getContext('2d');
  // every texture has to be in before the picture is taken
  for (const v of views) {
    const grp = lib.build(v.name, ic.set), m = lib.mesh(v.name); if (!grp || !m) { out.push(null); continue; }
    const c = new THREE.Vector3((m.lo[0] + m.hi[0]) / 2, (m.lo[1] + m.hi[1]) / 2, (m.lo[2] + m.hi[2]) / 2);
    const R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(v.rot[0] * D, v.rot[1] * D, v.rot[2] * D, 'ZYX')), M = R.clone().multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    let ex = 0, ey = 0; const p = new THREE.Vector3();
    for (let i = 0; i < 8; i++) { p.set(i & 1 ? m.hi[0] : m.lo[0], i & 2 ? m.hi[1] : m.lo[1], i & 4 ? m.hi[2] : m.lo[2]).applyMatrix4(M); ex = Math.max(ex, Math.abs(p.x)); ey = Math.max(ey, Math.abs(p.y)); }
    let h = Math.max(ex, ey) * 1.06, cx = 0, cy = 0; if (v.win) { cx = v.win[0]; cy = v.win[1]; h = v.win[2]; }
    grp.matrix.copy(M); grp.matrixWorld.copy(M); for (const ch of grp.children) ch.matrixWorld.copy(M); grp.matrixWorldNeedsUpdate = true; scene.add(grp);
    cam.left = cx - h; cam.right = cx + h; cam.top = cy + h; cam.bottom = cy - h; cam.position.set(0, 0, 20); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    const prev = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha();
    r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.render(scene, cam); r.setRenderTarget(prev); await new Promise((q) => setTimeout(q, ${fresh} ? 1500 : 400)); r.setRenderTarget(rt); r.clear(); r.render(scene, cam);   // (the first pass asks for the textures; the second has them)
    r.readRenderTargetPixels(rt, 0, 0, size, size, px); r.setClearColor(col, al); r.setRenderTarget(prev); scene.remove(grp);
    const img = tctx.createImageData(size, size), row = size * 4; for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * row, (size - y) * row), y * row);
    tctx.clearRect(0, 0, size, size); tctx.putImageData(img, 0, 0); ctx.fillStyle = '${flags.bg || '#2b2724'}'; ctx.fillRect(0, 0, size, size); ctx.drawImage(tmp, 0, 0);
    out.push(cv.toDataURL('image/jpeg', 0.93).split(',')[1]);
  }
  rt.dispose(); return out;
})()`);
const ok = shots.filter(Boolean); if (ok.length < shots.length) console.log('missing:', views.filter((_, i) => !shots[i]).map((v) => v.name).join(', '));
fs.mkdirSync(out.replace(/\/[^/]*$/, ''), { recursive: true });
await sheet(out, ok, { cols: +(flags.cols || Math.min(4, ok.length)), tw: +(flags.tw || size), th: +(flags.tw || size), port: PORT });
console.log('wrote', out, ok.length, 'views'); ws.close();
