// The texture step of tools/pack.js: every map the game loads from assets/tex/, re-encoded with the browser's own
// encoders (a hidden Chrome: run it inside tools/session.sh), in two sizes — as made, and half (for quality 'low', and
// for the 2048 maps at 'mid'). What each kind becomes (public/js/materials.js puts them back together):
//   img   colour maps: WebP (lossy; colour at half resolution, as photos are kept)
//   p3    maps whose three channels are separate data (ORM: occlusion, roughness, metal) — or a colour map whose colours
//         lose too much at half resolution (stained glass): three grey planes side by side in one WebP, nothing halved
//   xy    normal maps: x and y as two grey planes in one WebP; z is rebuilt from them (they are unit vectors)
//   rgba  colour maps with a cut-out alpha: the colour as img, the alpha as a lossless grey WebP
// noise_rgba.png (four channels of data) and the height maps (_h, not loaded by the game) are left alone.
//   tools/session.sh 9577 '' 'node tools/pack.js --tex --port=9577'   [--force] [--only=ashlar_n,…] [--qa=0.95 --qn=0.95 --qo=0.95]
import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';

const PAGE = /* js */`(() => {
  if (window.__packTex) return 'ready';
  // PNG → straight RGBA (a canvas would premultiply the alpha and lose the colour under it)
  async function decodePNG(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf), idat = []; let p = 8, w = 0, h = 0, depth = 0, ct = 0;
    while (p < u8.length) { const len = dv.getUint32(p), type = String.fromCharCode(u8[p + 4], u8[p + 5], u8[p + 6], u8[p + 7]);
      if (type === 'IHDR') { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); depth = u8[p + 16]; ct = u8[p + 17]; } else if (type === 'IDAT') idat.push(u8.subarray(p + 8, p + 8 + len)); p += 12 + len; }
    if (depth !== 8) throw new Error('only 8-bit PNG');
    const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[ct], raw = new Uint8Array(await new Response(new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    const stride = w * ch, out = new Uint8Array(w * h * 4); let prev = new Uint8Array(stride), cur = new Uint8Array(stride), q = 0;
    for (let y = 0; y < h; y++) {
      const ft = raw[q++];
      for (let x = 0; x < stride; x++) { const a = x >= ch ? cur[x - ch] : 0, b = prev[x], c = x >= ch ? prev[x - ch] : 0; let v = raw[q + x];
        if (ft === 1) v += a; else if (ft === 2) v += b; else if (ft === 3) v += (a + b) >> 1; else if (ft === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
        cur[x] = v & 255; }
      q += stride;
      for (let x = 0; x < w; x++) { const o = (y * w + x) * 4, s = x * ch;
        if (ch === 1) { out[o] = out[o + 1] = out[o + 2] = cur[s]; out[o + 3] = 255; } else if (ch === 2) { out[o] = out[o + 1] = out[o + 2] = cur[s]; out[o + 3] = cur[s + 1]; }
        else { out[o] = cur[s]; out[o + 1] = cur[s + 1]; out[o + 2] = cur[s + 2]; out[o + 3] = ch === 4 ? cur[s + 3] : 255; } }
      const t = prev; prev = cur; cur = t;
    }
    return { w, h, d: out };
  }
  const toLin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const toSrgb = (l) => Math.max(0, Math.min(255, Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055))));
  // half size: the mean of each 2×2 (of light, for colour in sRGB; of the values, for data) — what the GPU's own next mip level holds
  function half(img, srgb) {
    const w = img.w >> 1, h = img.h >> 1, d = new Uint8Array(w * h * 4), s = img.d, W = img.w;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) {
      const i0 = ((2 * y) * W + 2 * x) * 4 + k, i1 = i0 + 4, i2 = i0 + W * 4, i3 = i2 + 4, o = (y * w + x) * 4 + k;
      d[o] = srgb && k < 3 ? toSrgb((toLin[s[i0]] + toLin[s[i1]] + toLin[s[i2]] + toLin[s[i3]]) / 4) : (s[i0] + s[i1] + s[i2] + s[i3] + 2) >> 2;
    }
    return { w, h, d };
  }
  function canvasOf(w, h, fill) { const c = new OffscreenCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h); fill(im.data); g.putImageData(im, 0, 0); return c; }
  const planes = (img, chans) => canvasOf(img.w * chans.length, img.h, (o) => { const n = chans.length, W = img.w * n;
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) for (let k = 0; k < n; k++) { const v = img.d[(y * img.w + x) * 4 + chans[k]], j = (y * W + k * img.w + x) * 4; o[j] = o[j + 1] = o[j + 2] = v; o[j + 3] = 255; } });
  const opaque = (img) => canvasOf(img.w, img.h, (o) => { for (let i = 0; i < img.w * img.h; i++) { o[i * 4] = img.d[i * 4]; o[i * 4 + 1] = img.d[i * 4 + 1]; o[i * 4 + 2] = img.d[i * 4 + 2]; o[i * 4 + 3] = 255; } });
  async function back(blob) { const bm = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const c = new OffscreenCanvas(bm.width, bm.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0); return g.getImageData(0, 0, bm.width, bm.height).data; }
  async function b64(blob) { const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }
  const psnr = (se, n) => +(10 * Math.log10(65025 / Math.max(1e-9, se / n))).toFixed(1);
  // one size of one map → { files: [{ suffix, b64, size }], err }
  async function encode(img, kind, o) {
    const n = img.w * img.h, files = [];
    if (kind === 'img' || kind === 'rgba') {
      const blob = await opaque(img).convertToBlob({ type: 'image/webp', quality: o.qa }), d = await back(blob), se = [0, 0, 0];
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const e = d[i * 4 + k] - img.d[i * 4 + k]; se[k] += e * e; }
      files.push({ suffix: kind === 'rgba' ? '.rgb.webp' : '.webp', blob });
      const err = { psnr: se.map((s) => psnr(s, n)) };
      if (kind === 'rgba') { const ab = await planes(img, [3]).convertToBlob({ type: 'image/webp', quality: 1 }), ad = await back(ab); let bad = 0; for (let i = 0; i < n; i++) if (ad[i * 4] !== img.d[i * 4 + 3]) bad++; files.push({ suffix: '.a.webp', blob: ab }); err.alphaWrong = bad; }
      return { files, err };
    }
    if (kind === 'p3') {
      const blob = await planes(img, [0, 1, 2]).convertToBlob({ type: 'image/webp', quality: o.qo }), d = await back(blob), se = [0, 0, 0], mx = [0, 0, 0];
      for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) for (let k = 0; k < 3; k++) { const e = d[(y * img.w * 3 + k * img.w + x) * 4] - img.d[(y * img.w + x) * 4 + k]; se[k] += e * e; mx[k] = Math.max(mx[k], Math.abs(e)); }
      files.push({ suffix: '.p3.webp', blob }); return { files, err: { psnr: se.map((s) => psnr(s, n)), max: mx } };
    }
    if (kind === 'xy') {
      const blob = await planes(img, [0, 1]).convertToBlob({ type: 'image/webp', quality: o.qn }), d = await back(blob); let s = 0; const all = [];
      for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
        const i = y * img.w + x, X = d[(y * img.w * 2 + x) * 4], Y = d[(y * img.w * 2 + img.w + x) * 4], a = X / 127.5 - 1, b = Y / 127.5 - 1, c = Math.sqrt(Math.max(0, 1 - a * a - b * b));
        const p = img.d[i * 4] / 127.5 - 1, q = img.d[i * 4 + 1] / 127.5 - 1, r = img.d[i * 4 + 2] / 127.5 - 1, t = Math.acos(Math.min(1, (a * p + b * q + c * r) / (Math.hypot(p, q, r) || 1))) * 180 / Math.PI; s += t; if ((i & 7) === 0) all.push(t);
      }
      all.sort((u, v) => u - v);
      files.push({ suffix: '.xy.webp', blob }); return { files, err: { ang: +(s / n).toFixed(2), ang99: +all[Math.floor(all.length * 0.99)].toFixed(2) } };
    }
    throw new Error('kind ' + kind);
  }
  window.__packTex = async (name, kind, o) => {
    const img = await decodePNG(await (await fetch('/assets/tex/' + name + '.png', { cache: 'no-store' })).arrayBuffer());
    let k = kind;
    if (k === 'auto') {      // a colour map: with a cut-out alpha, or not
      let minA = 255; for (let i = 3; i < img.d.length; i += 4) if (img.d[i] < minA) minA = img.d[i];
      k = minA < 255 ? 'rgba' : 'img';
    }
    let full = await encode(img, k, o);
    // colour that suffers at half resolution (a stained-glass window): keep it in three planes instead
    if (k === 'img' && Math.min(...full.err.psnr) < o.minPsnr) { k = 'p3'; full = await encode(img, k, o); }
    const low = img.w >= 64 && img.h >= 64 ? await encode(half(img, o.srgb), k, o) : null;
    const pack = async (r) => r && Promise.all(r.files.map(async (f) => ({ suffix: f.suffix, b64: await b64(f.blob), size: f.blob.size })));
    return { kind: k, w: img.w, h: img.h, full: { files: await pack(full), err: full.err }, low: low && { files: await pack(low), err: low.err } };
  };
  return 'installed';
})()`;

export async function packTextures(idx, { A, OUT, args, log, hash, srcOf }) {
  const PORT = args.port || 9577, force = !!args.force, only = args.only ? new Set(String(args.only).split(',')) : null;
  const o = { qa: +(args.qa || 0.95), qn: +(args.qn || 0.95), qo: +(args.qo || 0.95), minPsnr: +(args.minpsnr || 38) };
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(), target = list.find((t) => t.type === 'page');
  if (!target) throw new Error('no page in the browser on port ' + PORT + ': run this inside tools/session.sh');
  const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 1024 * 1024 * 1024 });
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  let seq = 0; const pending = new Map();
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails).slice(0, 400)); return r.result.result.value; };
  // a light page of the same origin as the textures (not the game: that would load the whole world)
  await send('Page.navigate', { url: 'http://localhost:8790/assets/tex/manifest.json' });
  for (let i = 0; i < 50; i++) { await new Promise((r) => setTimeout(r, 200)); if (await ev('document.readyState').catch(() => '') === 'complete') break; }
  log('page:', await ev(PAGE));
  const names = fs.readdirSync(path.join(A, 'tex')).filter((f) => f.endsWith('.png') && !/_h\.png$/.test(f) && f !== 'noise_rgba.png').map((f) => f.slice(0, -4)).filter((n) => !only || only.has(n)).sort();
  idx.tex = idx.tex || {};
  const budget = (+args.secs || 250) * 1000, t0 = Date.now(); let done = 0, left = 0;
  for (const n of names) {
    const key = n + '.png', from = srcOf('tex/' + key), cur = idx.tex[key];
    if (!force && cur && JSON.stringify(cur.from) === JSON.stringify(from)) continue;
    if (Date.now() - t0 > budget) { left++; continue; }
    const kind = /_n$/.test(n) ? 'xy' : /_orm$/.test(n) ? 'p3' : 'auto', srgb = !(kind === 'xy' || kind === 'p3');
    const r = await ev(`__packTex(${JSON.stringify(n)}, ${JSON.stringify(kind)}, ${JSON.stringify({ ...o, srgb })})`);
    const write = (files, sub) => files.map((f) => { const rel = `tex/${sub}${n}${f.suffix}`, buf = Buffer.from(f.b64, 'base64'); fs.mkdirSync(path.dirname(path.join(OUT, rel)), { recursive: true }); fs.writeFileSync(path.join(OUT, rel), buf); return { file: rel, v: hash(buf), size: buf.length }; });
    const e = { k: r.kind, w: r.w, h: r.h, f: write(r.full.files, ''), l: r.low ? write(r.low.files, 'low/') : null, err: r.full.err, from };
    e.size = e.f.reduce((s, x) => s + x.size, 0); e.lowSize = e.l ? e.l.reduce((s, x) => s + x.size, 0) : 0;
    idx.tex[key] = e; done++;
    log(`${key.padEnd(24)} ${r.kind.padEnd(4)} ${r.w}×${r.h} ${(from[0][1] / 1e6).toFixed(2)} MB → ${(e.size / 1e6).toFixed(2)} MB (half: ${(e.lowSize / 1e6).toFixed(2)} MB) ${JSON.stringify(r.full.err)}`);
  }
  ws.close();
  for (const k of Object.keys(idx.tex)) if (!fs.existsSync(path.join(A, 'tex', k))) delete idx.tex[k];
  log(`textures: ${done} packed${left ? `, ${left} left for another run (time)` : ''}; ${Object.keys(idx.tex).length} in the index`);
}
