// Reading the compact assets that tools/pack.js writes (assets/pack/): a gzip file holding "planes" of small integers —
// what is left of each attribute after it has been predicted from the vertices before it. Pure functions over bytes:
// the same code decodes in the page and in node (tools/pack.js checks every file it writes by decoding it again).
//
// A plane of n values: one byte w (0…4, the bytes per value), then n·w bytes, byte 0 of every value first, then byte 1…
// (values of one size together pack far better). Signed values are zig-zagged (0, -1, 1, -2 … → 0, 1, 2, 3 …).

export const MAGIC = [0x57, 0x43, 0x50, 0x31];     // 'WCP1': the start of every packed file once unzipped
export const POS_Q = 16384, UV_Q = 16384, SET_Q = 65536;   // the grids positions and uvs are kept on (1/16384 m ≈ 0.06 mm; a figure's own parts 1/65536)

const unzz = (u) => (u >>> 1) ^ -(u & 1);
let scratch = new Uint32Array(1 << 16);
/** Read one plane of n values into a scratch array (valid until the next call). Returns the offset after it. */
function plane(u8, p, n) {
  if (scratch.length < n) scratch = new Uint32Array(Math.max(n, scratch.length * 2));
  const w = u8[p++], s = scratch;
  if (w === 0) { s.fill(0, 0, n); return p; }
  if (w === 1) { for (let i = 0; i < n; i++) s[i] = u8[p + i]; return p + n; }
  if (w === 2) { const q = p + n; for (let i = 0; i < n; i++) s[i] = u8[p + i] | (u8[q + i] << 8); return p + 2 * n; }
  if (w === 3) { const q = p + n, r = p + 2 * n; for (let i = 0; i < n; i++) s[i] = u8[p + i] | (u8[q + i] << 8) | (u8[r + i] << 16); return p + 3 * n; }
  const q = p + n, r = p + 2 * n, t = p + 3 * n; for (let i = 0; i < n; i++) s[i] = (u8[p + i] | (u8[q + i] << 8) | (u8[r + i] << 16) | (u8[t + i] << 24)) >>> 0; return p + 4 * n;
}

/** The index list: flags bit 0 clear = each index as "how far below the next new vertex" (vertices numbered in order of first use), set = zig-zagged differences. */
function readIndex(u8, p, ni, nv, flags) {
  const idx = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni);
  p = plane(u8, p, ni); const s = scratch;
  if (flags & 1) { let v = 0; for (let i = 0; i < ni; i++) { v += unzz(s[i]); idx[i] = v; } }
  else { let hw = 0; for (let i = 0; i < ni; i++) { const r = s[i]; idx[i] = hw - r; if (r === 0) hw++; } }
  return [p, idx];
}
/**
 * Which two earlier vertices a vertex is predicted from: the other corners of the first triangle it belongs to, those
 * that come before it (one, or both); else the vertex just before it. → Int32Array pairs (−1: predict zero).
 */
export function predictors(idx, nv) {
  const first = new Int32Array(nv).fill(-1), ni = idx.length;
  for (let i = 0; i < ni; i++) { const v = idx[i]; if (first[v] < 0) first[v] = i; }
  const pr = new Int32Array(nv * 2);
  for (let v = 0; v < nv; v++) {
    const c = first[v]; let a = -1, b = -1;
    if (c >= 0) {
      const t = c - (c % 3), k = c - t, o1 = idx[t + ((k + 1) % 3)], o2 = idx[t + ((k + 2) % 3)];
      if (o1 < v && o2 < v) { a = o1; b = o2; } else if (o1 < v) { a = b = o1; } else if (o2 < v) { a = b = o2; }
    }
    if (a < 0 && v > 0) a = b = v - 1;
    pr[v * 2] = a; pr[v * 2 + 1] = b;
  }
  return pr;
}
// Each reader below takes `ref` (or null): a vertex with ref[i] > 0 is the same as the one ref[i] places before it (a
// world vertex repeated where only its uv or tint differ) and has nothing in the plane; m: how many do (the plane's length).
/** n values on a grid, each the one before plus a zig-zagged step, into out[i·stride + off] (scale: one over the grid). */
function readSteps(u8, p, n, out, stride, off, scale, ref = null, m = n) {
  p = plane(u8, p, m); const s = scratch; let q = 0, j = 0;
  if (!ref) { for (let i = 0; i < n; i++) { q += unzz(s[i]); out[i * stride + off] = q * scale; } return p; }
  const qs = new Int32Array(n);
  for (let i = 0; i < n; i++) { q = ref[i] ? qs[i - ref[i]] : q + unzz(s[j++]); qs[i] = q; out[i * stride + off] = q * scale; }
  return p;
}
/** n bytes, each the one before plus a step (mod 256), into out (a Uint8Array view) at i·stride + off. */
function readBytesPrev(u8, p, n, out, stride, off, ref = null, m = n) {
  p = plane(u8, p, m); const s = scratch; let v = 0, j = 0;
  for (let i = 0; i < n; i++) { v = ref && ref[i] ? out[(i - ref[i]) * stride + off] : (v + s[j++]) & 255; out[i * stride + off] = v; }
  return p;
}
/** n bytes predicted from two earlier vertices (their mean; signed: as -128…127), plus a step mod 256. */
function readBytesTri(u8, p, n, out, stride, off, pr, signed, ref = null, m = n) {
  p = plane(u8, p, m); const s = scratch; let j = 0;
  for (let i = 0; i < n; i++) {
    if (ref && ref[i]) { out[i * stride + off] = out[(i - ref[i]) * stride + off]; continue; }
    const a = pr[i * 2], b = pr[i * 2 + 1]; let pred = 0;
    if (a >= 0) { let x = out[a * stride + off], y = out[b * stride + off]; if (signed) { x = (x << 24) >> 24; y = (y << 24) >> 24; } pred = (x + y) >> 1; }
    out[i * stride + off] = (pred + s[j++]) & 255;
  }
  return p;
}
/** n integers predicted from two earlier vertices, plus a zig-zagged step, into an Int32Array. */
function readIntsTri(u8, p, n, out, pr, ref = null, m = n) {
  p = plane(u8, p, m); const s = scratch; let j = 0;
  for (let i = 0; i < n; i++) { if (ref && ref[i]) { out[i] = out[i - ref[i]]; continue; } const a = pr[i * 2], b = pr[i * 2 + 1]; out[i] = unzz(s[j++]) + (a >= 0 ? (out[a] + out[b]) >> 1 : 0); }
  return p;
}
/**
 * How a light level was kept (the byte after a chunk's flags): 1 as it is (16 bits); 0 its square root, to 12 bits; 2 and 3
 * linear up to 256 (of 65535) and logarithmic above it, in steps of 1/400 or 1/600 of the level. → the table back to 16 bits.
 */
export function lightTable(mode) {
  if (mode === 1) return null;
  if (mode === 0) { const t = new Uint16Array(4096); for (let q = 0; q < 4096; q++) t[q] = Math.round((q / 4095) * (q / 4095) * 65535); return t; }
  const K = mode === 2 ? 400 : 600, n = 256 + Math.ceil(K * Math.log(65535 / 256)) + 1, t = new Uint16Array(n);
  for (let q = 0; q < n; q++) t[q] = q < 256 ? q : Math.min(65535, Math.round(256 * Math.exp((q - 256) / K)));
  return t;
}
const LIGHT = [0, 1, 2, 3].map(lightTable);

/**
 * One chunk of the world (see world.js for what each attribute is). c: its entry in world.json. Returns [offset after it,
 * { position, aN, uv, aM, light, aD, index }] as the typed arrays the meshes take.
 */
export function decodeWorldChunk(u8, p, c) {
  const nv = c.nv, ni = c.ni, flags = u8[p++], lightMode = u8[p++];
  let index; [p, index] = readIndex(u8, p, ni, nv, flags);
  const pr = predictors(index, nv);
  // (flags bit 1) vertices repeated with only their uv or tint different: what is the same is kept once
  let ref = null, m = nv;
  if (flags & 2) { p = plane(u8, p, nv); ref = scratch.slice(0, nv); for (let i = 0; i < nv; i++) if (ref[i]) m--; }
  const position = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  for (let k = 0; k < 3; k++) p = readSteps(u8, p, nv, position, 3, k, 1 / POS_Q, ref, m);
  for (let k = 0; k < 2; k++) p = readSteps(u8, p, nv, uv, 2, k, 1 / UV_Q);
  const aN = new Int8Array(nv * 4), aNb = new Uint8Array(aN.buffer);
  for (let k = 0; k < 4; k++) p = readBytesPrev(u8, p, nv, aNb, 4, k, ref, m);
  const aM = new Uint8Array(nv * 4);      // tint (per vertex as made), then occlusion, openness, (0) — the same for a repeat
  p = readBytesTri(u8, p, nv, aM, 4, 0, pr, false);
  for (let k = 1; k < 4; k++) p = readBytesTri(u8, p, nv, aM, 4, k, pr, false, ref, m);
  // baked light: three triples (sky, bounced sun, fire), each kept as green and the other two against green (on the scale lightTable says)
  const light = new Uint16Array(nv * 12), G = new Int32Array(nv), D = new Int32Array(nv), T = LIGHT[lightMode];
  for (let g = 0; g < 3; g++) {
    p = readIntsTri(u8, p, nv, G, pr, ref, m);
    for (const ch of [0, 2]) {
      p = readIntsTri(u8, p, nv, D, pr, ref, m);
      for (let i = 0; i < nv; i++) { const v = D[i] + G[i]; light[i * 12 + g * 4 + ch] = T ? T[v] : v; }
    }
    for (let i = 0; i < nv; i++) light[i * 12 + g * 4 + 1] = T ? T[G[i]] : G[i];
  }
  // dominant direction: x, y and directionality predicted; z from the unit length, its sign and what is left over
  const aD = new Int8Array(nv * 4), aDb = new Uint8Array(aD.buffer);
  p = readBytesTri(u8, p, nv, aDb, 4, 0, pr, true, ref, m); p = readBytesTri(u8, p, nv, aDb, 4, 1, pr, true, ref, m); p = readBytesTri(u8, p, nv, aDb, 4, 3, pr, true, ref, m);
  p = plane(u8, p, m); const zr = Int8Array.from(scratch.subarray(0, m), (v) => (v << 24) >> 24);
  p = plane(u8, p, m); const sg = scratch;
  for (let i = 0, j = 0; i < nv; i++) {
    if (ref && ref[i]) { aD[i * 4 + 2] = aD[(i - ref[i]) * 4 + 2]; continue; }
    const x = aD[i * 4], y = aD[i * 4 + 1], r = Math.round(Math.sqrt(Math.max(0, 16129 - x * x - y * y))); aD[i * 4 + 2] = (sg[j] ? -r : r) + zr[j]; j++;
  }
  return [p, { position, aN, uv, aM, light, aD, index }];
}

/**
 * A set of moving things' meshes (actors, a foe, the treasure): decoded straight into the layout of the original .bin,
 * so that whoever reads it with its .json finds every array where the .json says. raw: the original's length in bytes.
 */
export function decodeMeshSet(u8, json, raw) {
  const out = new ArrayBuffer(raw), o8 = new Uint8Array(out);
  let p = 8;
  for (const name of Object.keys(json.meshes)) for (const g of json.meshes[name].groups) {
    const nv = g.nv, ni = g.ni, flags = u8[p++];
    let index; [p, index] = readIndex(u8, p, ni, nv, flags);
    const pr = predictors(index, nv);
    (g.i16 ? new Uint16Array(out, g.idx, ni) : new Uint32Array(out, g.idx, ni)).set(index);
    const pos = new Float32Array(out, g.pos, nv * 3), uv = new Float32Array(out, g.uv, nv * 2);
    for (let k = 0; k < 3; k++) p = readSteps(u8, p, nv, pos, 3, k, 1 / SET_Q);
    for (let k = 0; k < 2; k++) p = readSteps(u8, p, nv, uv, 2, k, 1 / SET_Q);
    const nb = new Uint8Array(out, g.nrm, nv * 4); for (let k = 0; k < 4; k++) p = readBytesPrev(u8, p, nv, nb, 4, k);
    if (g.misc !== undefined) { const mb = new Uint8Array(out, g.misc, nv * 4); for (let k = 0; k < 4; k++) p = readBytesTri(u8, p, nv, mb, 4, k, pr, false); }
    else if (g.tint !== undefined) p = readBytesTri(u8, p, nv, new Uint8Array(out, g.tint, nv), 1, 0, pr, false);
  }
  if (p !== u8.length) throw new Error(`packed set: ${u8.length - p} bytes left over`);
  return out;
}

/** The collision soup, decoded into the layout of collide.bin (two counts, positions, indices). */
export function decodeCollide(u8, nv, ni) {
  const out = new ArrayBuffer(8 + nv * 12 + ni * 4); new Uint32Array(out, 0, 2).set([nv, ni]);
  let p = 8; const flags = u8[p++];
  let index; [p, index] = readIndex(u8, p, ni, nv, flags); new Uint32Array(out, 8 + nv * 12, ni).set(index);
  const pos = new Float32Array(out, 8, nv * 3);
  for (let k = 0; k < 3; k++) p = readSteps(u8, p, nv, pos, 3, k, 1 / POS_Q);
  return out;
}

/** Is this the start of a gzip stream (or already unzipped: our own magic)? */
export function isGzip(u8) { return u8.length > 2 && u8[0] === 0x1f && u8[1] === 0x8b; }
export function hasMagic(u8) { return u8.length >= 8 && MAGIC.every((b, i) => u8[i] === b); }

/**
 * Fetch a packed file and unzip it in the browser (DecompressionStream). A host may also have unzipped it on the way
 * (if it labels .gz files Content-Encoding: gzip): that is recognised by the magic and taken as it is.
 * onBytes(n): called with each piece's size as it arrives (for a progress bar). → Uint8Array starting with the magic.
 */
export async function fetchPacked(url, onBytes = () => {}) { return unzip(await fetchBody(url, onBytes), url); }
const early = new Map();
/** Start fetching a packed file now, for whoever asks for it with fetchBody / fetchPacked later (once). */
export function prefetch(url) { if (!early.has(url)) { const p = fetchBodyNow(url); p.catch(() => {}); early.set(url, p); } }
/** The bytes of a file as they came (still zipped), counting them as they arrive. */
export async function fetchBody(url, onBytes = () => {}) {
  const p = early.get(url); if (p) { early.delete(url); const b = await p; onBytes(b.length); return b; }
  return fetchBodyNow(url, onBytes);
}
async function fetchBodyNow(url, onBytes = () => {}) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  if (!(r.body && r.body.getReader)) { const b = new Uint8Array(await r.arrayBuffer()); onBytes(b.length); return b; }
  const parts = [], rd = r.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(value.length); }
  if (parts.length === 1) return parts[0];
  const body = new Uint8Array(n); let o = 0; for (const v of parts) { body.set(v, o); o += v.length; }
  return body;
}
/** Unzip what fetchBody brought (unless the host already did). */
export async function unzip(body, what = 'packed file') {
  if (isGzip(body)) body = new Uint8Array(await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if (!hasMagic(body)) throw new Error(`${what}: not a packed file`);
  return body;
}
/** FNV-1a of a string (what pack.js recorded for the .json a packed file belongs with). */
export function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16); }

let indexP = null;
/**
 * assets/pack/index.json, once per page (null if there is none, or the address says ?pack=0: then everything is read from
 * the original files). Every entry says which file to fetch (file?v=…: the same bytes stay in the browser's cache).
 */
export function packIndex() {
  if (!indexP) {
    const off = typeof location !== 'undefined' && new URLSearchParams(location.search).get('pack') === '0';
    indexP = off ? Promise.resolve(null) : fetch(`assets/pack/index.json?v=${Date.now()}`).then((r) => (r.ok ? r.json() : null)).then((j) => (j && j.format === 1 ? j : null)).catch(() => null);
  }
  return indexP;
}
/** The address of a packed file listed in the index. */
export const packURL = (e) => `assets/pack/${e.file}?v=${e.v}`;

// ── decoding off the page's own thread: a few workers (unpack-worker.js), each given one file at a time
const ZLUT = (() => { const t = new Uint8Array(65536); for (let x = 0; x < 256; x++) for (let y = 0; y < 256; y++) { const a = x / 127.5 - 1, b = y / 127.5 - 1; t[(x << 8) | y] = Math.round((Math.sqrt(Math.max(0, 1 - a * a - b * b)) + 1) * 127.5); } return t; })();
/**
 * A texture kept as grey planes (tools/pack-tex.js) put back together: kind 'xy' (a normal map: x | y, z rebuilt), 'p3'
 * (three planes), 'rgba' (colour image + alpha plane). a, b: { w, h, d } pixels. → { w, h, data } RGBA, rows bottom first
 * (as an image texture is uploaded).
 */
export function composeTexture(kind, a, b) {
  const n = kind === 'xy' ? 2 : kind === 'p3' ? 3 : 1, w = a.w / n, h = a.h, s = a.d, W = a.w, out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const row = (h - 1 - y) * w * 4, src = y * W * 4;
    for (let x = 0; x < w; x++) {
      const o = row + x * 4, i = src + x * 4;
      if (kind === 'xy') { const X = s[i], Y = s[i + w * 4]; out[o] = X; out[o + 1] = Y; out[o + 2] = ZLUT[(X << 8) | Y]; }
      else if (kind === 'p3') { out[o] = s[i]; out[o + 1] = s[i + w * 4]; out[o + 2] = s[i + w * 8]; }
      else { out[o] = s[i]; out[o + 1] = s[i + 1]; out[o + 2] = s[i + 2]; }
      out[o + 3] = b ? b.d[i] : 255;
    }
  }
  return { w, h, data: out };
}
/** The pixels of an encoded image (a Blob), exactly as stored: no colour management, no premultiplied alpha. */
export async function pixelsOf(blob) {
  const bm = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), w = bm.width, h = bm.height;
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0); if (bm.close) bm.close();
  return { w, h, d: g.getImageData(0, 0, w, h).data };
}
let pool = null;
/**
 * Hand a job to a worker: { kind: 'world', body, chunks } → { out: [chunk arrays] }; { kind: 'collide', body, nv, ni } →
 * { buf }; { kind: 'tex', tex, blobs } → { w, h, data }. Resolves null where there are no workers (the caller then does it here).
 */
export function offThread(job, transfer = []) {
  if (pool === null) {
    pool = false;
    try {
      if (typeof Worker !== 'undefined' && typeof window !== 'undefined' && !/[?&]workers=0/.test(location.search)) {
        const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)), url = new URL('./unpack-worker.js', import.meta.url);
        pool = { idle: [], queue: [], all: [], seq: 0, cb: new Map() };
        for (let i = 0; i < n; i++) {
          const w = new Worker(url, { type: 'module' }); pool.all.push(w); pool.idle.push(w);
          w.onmessage = (e) => { const f = pool.cb.get(e.data.id); pool.cb.delete(e.data.id); pool.idle.push(w); next(); if (f) f(e.data); };
          w.onerror = (e) => { console.warn('unpack worker', e.message || e); };
        }
      }
    } catch (err) { console.warn('no workers', err); pool = false; }
  }
  if (!pool) return Promise.resolve(null);
  return new Promise((res) => { const q = { job, transfer, res }; if (job.kind === 'tex') pool.queue.push(q); else { let i = 0; while (i < pool.queue.length && pool.queue[i].job.kind !== 'tex') i++; pool.queue.splice(i, 0, q); } next(); });      // (geometry before textures)
  function next() {
    while (pool.idle.length && pool.queue.length) {
      const w = pool.idle.pop(), q = pool.queue.shift(), id = ++pool.seq;
      pool.cb.set(id, (d) => q.res(d.error ? Promise.reject(new Error(d.error)) : d));
      w.postMessage({ id, ...q.job }, q.transfer);
    }
  }
}
