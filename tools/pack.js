// Compact copies of the baked assets, for playing in a web page (public/assets/pack/, described by pack/index.json).
// The originals stay as they are; the game reads a packed file when index.json lists it as fresh, the original otherwise.
//
//   node tools/pack.js                  world (world.bin → pack/world-*.gz), collision, every set of moving things
//                                       (actors, foes/*, props/*); keeps the texture entries that are still fresh
//   node tools/pack.js --only=sets      just the moving things (after gen/actors or gen/foes): world | collide | sets
//   tools/session.sh 9577 '' 'node tools/pack.js --tex --port=9577'
//                                       the textures (they need a browser's own image encoders: run it in a session)
//   node tools/pack.js --site=out/site  the folder a static host needs: the page, its scripts, three.js and the packed
//                                       assets only (nothing is uploaded anywhere)
//   --start=8 --part=6 --near=30        the world's parts: the start part about 8 MB (zipped), the rest about 6 MB each;
//                                       everything within 30 m of the start goes in the start part (tools/pack-plan.js);
//                                       the daily challenge's arena is a part of its own right after it (index: arenaPart)
//   --light=linlog400                   how the baked light is kept: linlog400 (default: exact up to 256 of 65535, then within
//                                       0.13 %), linlog600 (0.08 %), sqrt12 (√ to 12 bits), lossless
//
// What a packed file is: see public/js/unpack.js (the same code decodes it there and, to check every file written, here).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as U from '../public/js/unpack.js';
import { planWorld } from './pack-plan.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A = path.join(root, 'public', 'assets'), OUT = path.join(A, 'pack');
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
const LEVEL = +(args.level || 9);
const LIGHT_MODE = { sqrt12: 0, lossless: 1, linlog400: 2, linlog600: 3 }[args.light || 'linlog400'];
if (LIGHT_MODE === undefined) throw new Error('--light=sqrt12|lossless|linlog400|linlog600');
const LIGHT_LOSSLESS = LIGHT_MODE === 1;

// ── writing planes (the inverse of unpack.js)
const zz = (v) => ((v << 1) ^ (v >> 31)) >>> 0;
class Out {
  constructor() { this.bufs = []; this.len = 0; }
  push(u8) { this.bufs.push(u8); this.len += u8.length; }
  byte(b) { this.push(Uint8Array.of(b)); }
  buffer() { return Buffer.concat(this.bufs.map((b) => Buffer.from(b.buffer, b.byteOffset, b.byteLength))); }
}
function plane(out, vals, n) {
  let mx = 0; for (let i = 0; i < n; i++) if (vals[i] > mx) mx = vals[i];
  const w = mx === 0 ? 0 : mx < 256 ? 1 : mx < 65536 ? 2 : mx < 16777216 ? 3 : 4, b = new Uint8Array(1 + n * w); b[0] = w;
  for (let k = 0; k < w; k++) { const o = 1 + k * n, sh = 8 * k; for (let i = 0; i < n; i++) b[o + i] = (vals[i] >>> sh) & 255; }
  out.push(b);
}
function indexCode(idx) {      // vertices numbered in order of first use (as the exporters do): "how far below the next new one"; else plain steps
  const ni = idx.length, r = new Uint32Array(ni); let hw = 0, first = true;
  for (let i = 0; i < ni; i++) { const v = idx[i]; if (v > hw) { first = false; break; } r[i] = hw - v; if (v === hw) hw++; }
  if (!first) { let prev = 0; for (let i = 0; i < ni; i++) { r[i] = zz(idx[i] - prev); prev = idx[i]; } }
  return { flags: first ? 0 : 1, r };
}
function writeIndex(out, idx) { const c = indexCode(idx); out.byte(c.flags); plane(out, c.r, idx.length); }      // flags byte, then the plane
// (ref: as in unpack.js — a vertex with ref[i] > 0 repeats an earlier one and puts nothing in the plane)
function steps(out, src, stride, off, n, Q, ref = null) {      // values on a grid → zig-zagged steps; returns the largest error
  const r = new Uint32Array(n); let prev = 0, err = 0, j = 0;
  for (let i = 0; i < n; i++) { const x = src[i * stride + off], q = Math.round(x * Q); if (!(ref && ref[i])) r[j++] = zz(q - prev); prev = q; err = Math.max(err, Math.abs(Math.fround(q / Q) - x)); }
  plane(out, r, j); return err;
}
function bytesPrev(out, b, stride, off, n, ref = null) { const r = new Uint32Array(n); let prev = 0, j = 0; for (let i = 0; i < n; i++) { const v = b[i * stride + off]; if (!(ref && ref[i])) r[j++] = (v - prev) & 255; prev = v; } plane(out, r, j); }
function bytesTri(out, b, stride, off, n, pr, signed, ref = null) {
  const r = new Uint32Array(n); let j = 0;
  for (let i = 0; i < n; i++) {
    if (ref && ref[i]) continue;
    const a = pr[i * 2], c = pr[i * 2 + 1]; let pred = 0;
    if (a >= 0) { let x = b[a * stride + off], y = b[c * stride + off]; if (signed) { x = (x << 24) >> 24; y = (y << 24) >> 24; } pred = (x + y) >> 1; }
    r[j++] = (b[i * stride + off] - pred) & 255;
  }
  plane(out, r, j);
}
function intsTri(out, vals, n, pr, ref = null) { const r = new Uint32Array(n); let j = 0; for (let i = 0; i < n; i++) { if (ref && ref[i]) continue; const a = pr[i * 2], c = pr[i * 2 + 1]; r[j++] = zz(vals[i] - (a >= 0 ? (vals[a] + vals[c]) >> 1 : 0)); } plane(out, r, j); }
// a light level → the nearest of the levels unpack.js decodes to (its table is increasing)
const INV = (() => { const T = U.lightTable(LIGHT_MODE), t = new Uint16Array(65536); if (!T) { for (let v = 0; v < 65536; v++) t[v] = v; return t; } let q = 0; for (let v = 0; v < 65536; v++) { while (q < T.length - 1 && Math.abs(T[q + 1] - v) <= Math.abs(T[q] - v)) q++; t[v] = q; } return t; })();

const header = () => { const h = new Uint8Array(8); h.set(U.MAGIC); new DataView(h.buffer).setUint32(4, 1, true); return h; };
const gz = (buf) => zlib.gzipSync(buf, { level: LEVEL });
const hash = (buf) => crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10);
const srcOf = (...rel) => rel.map((r) => { const st = fs.statSync(path.join(A, r)); return [r, st.size, Math.round(st.mtimeMs)]; });
const fnvFile = (rel) => U.fnv(fs.readFileSync(path.join(A, rel), 'utf8'));
const mb = (n) => (n / 1e6).toFixed(2) + ' MB';
function writeOut(rel, payload) {
  const z = gz(payload), file = path.join(OUT, rel); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, z);
  return { file: rel, v: hash(z), size: z.length, raw: payload.length };
}

// ── the world
function encodeChunk(out, buf, c, stats) {
  const nv = c.nv, ni = c.ni;
  const P = new Float32Array(buf, c.pos, nv * 3), N = new Uint8Array(buf, c.nrm, nv * 4), UV = new Float32Array(buf, c.uv, nv * 2), M = new Uint8Array(buf, c.misc, nv * 4), L = new Uint16Array(buf, c.light, nv * 12), D = new Uint8Array(buf, c.dom, nv * 4);
  const I = c.i16 ? new Uint16Array(buf, c.idx, ni) : new Uint32Array(buf, c.idx, ni);
  const at = () => out.len;
  // a vertex repeated with only its uv or tint different (a seam in the uv; the same baked point): the rest is kept once
  const B = Buffer.from(buf), seen = new Map(), ref = new Uint32Array(nv); let reps = 0;
  for (let i = 0; i < nv; i++) {
    const k = B.toString('latin1', c.pos + i * 12, c.pos + i * 12 + 12) + B.toString('latin1', c.nrm + i * 4, c.nrm + i * 4 + 4) + B.toString('latin1', c.light + i * 24, c.light + i * 24 + 24) + B.toString('latin1', c.dom + i * 4, c.dom + i * 4 + 4) + B.toString('latin1', c.misc + i * 4 + 1, c.misc + i * 4 + 4);
    const j = seen.get(k); if (j === undefined) seen.set(k, i); else { ref[i] = i - j; reps++; }
  }
  const R = reps ? ref : null; stats.reps += reps;
  let k0 = at(); const ic = indexCode(I); out.byte(ic.flags | (R ? 2 : 0)); out.byte(LIGHT_MODE); plane(out, ic.r, ni); if (R) plane(out, ref, nv); stats.idx += at() - k0;
  const pr = U.predictors(I, nv);
  k0 = at(); for (let k = 0; k < 3; k++) stats.posErr = Math.max(stats.posErr, steps(out, P, 3, k, nv, U.POS_Q, R)); stats.pos += at() - k0;
  k0 = at(); for (let k = 0; k < 2; k++) stats.uvErr = Math.max(stats.uvErr, steps(out, UV, 2, k, nv, U.UV_Q)); stats.uv += at() - k0;
  k0 = at(); for (let k = 0; k < 4; k++) bytesPrev(out, N, 4, k, nv, R); stats.nrm += at() - k0;
  k0 = at(); bytesTri(out, M, 4, 0, nv, pr, false); for (let k = 1; k < 4; k++) bytesTri(out, M, 4, k, nv, pr, false, R); stats.misc += at() - k0;
  k0 = at();
  const S = new Int32Array(nv * 12); for (let i = 0; i < nv * 12; i++) S[i] = INV[L[i]];
  const G = new Int32Array(nv), Dd = new Int32Array(nv);
  for (let g = 0; g < 3; g++) {
    for (let i = 0; i < nv; i++) G[i] = S[i * 12 + g * 4 + 1];
    intsTri(out, G, nv, pr, R);
    for (const ch of [0, 2]) { for (let i = 0; i < nv; i++) Dd[i] = S[i * 12 + g * 4 + ch] - G[i]; intsTri(out, Dd, nv, pr, R); }
  }
  for (let i = 0; i < nv; i++) for (const ch of [3, 7, 11]) if (L[i * 12 + ch]) throw new Error('light padding is not zero in ' + c.mat);
  stats.light += at() - k0;
  k0 = at();
  bytesTri(out, D, 4, 0, nv, pr, true, R); bytesTri(out, D, 4, 1, nv, pr, true, R); bytesTri(out, D, 4, 3, nv, pr, true, R);
  const zr = new Uint32Array(nv), sg = new Uint32Array(nv), Ds = new Int8Array(D.buffer, D.byteOffset, nv * 4); let j = 0;
  for (let i = 0; i < nv; i++) { if (R && R[i]) continue; const x = Ds[i * 4], y = Ds[i * 4 + 1], z = Ds[i * 4 + 2], r = Math.round(Math.sqrt(Math.max(0, 16129 - x * x - y * y))); sg[j] = z < 0 ? 1 : 0; zr[j] = (z - (sg[j] ? -r : r)) & 255; j++; }
  plane(out, zr, j); plane(out, sg, j);
  stats.dom += at() - k0;
}
function packWorld(index) {
  const jsonText = fs.readFileSync(path.join(A, 'world.json'), 'utf8'), info = JSON.parse(jsonText);
  const bin = fs.readFileSync(path.join(A, 'world.bin')), buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
  const stats = { idx: 0, pos: 0, uv: 0, nrm: 0, misc: 0, light: 0, dom: 0, posErr: 0, uvErr: 0, reps: 0 };
  // every chunk on its own first (what it costs zipped decides which part it can go in), then the parts in the order
  // tools/pack-plan.js gives: the start part (what is seen and walked around the start), the daily challenge's arena, then
  // outward
  const enc = info.chunks.map((c) => { const out = new Out(); encodeChunk(out, buf, c, stats); return out.buffer(); });
  const bytes = enc.map((b) => zlib.gzipSync(b, { level: 1 }).length * 0.93);
  const plan = planWorld(info, buf, bytes, { near: +(args.near || 30), budget0: (+args.start || 8) * 1e6, budget: (+args.part || 6) * 1e6 }, log);
  const parts = plan.parts.map((list, i) => {
    const payload = Buffer.concat([Buffer.from(header()), ...list.map((ci) => enc[ci])]), w = writeOut(`world-${i}.gz`, payload);
    const near = Math.min(...list.map((ci) => plan.dist[ci])), far = Math.max(...list.map((ci) => plan.dist[ci]));
    log(`  world-${i}.gz: ${list.length} chunks, ${near.toFixed(0)}–${far.toFixed(0)} m from the start, ${mb(w.raw)} → ${mb(w.size)}${i === 0 ? ' (the start part)' : i === plan.arena ? ' (the daily challenge\'s arena)' : ''}`);
    return { ...w, chunks: list };
  });
  const total = parts.reduce((s, p) => s + p.size, 0);
  log(`world: ${info.chunks.length} chunks (${stats.reps} repeated vertices kept once), ${mb(bin.length)} → ${mb(total)} in ${parts.length} files · largest position error ${(stats.posErr * 1000).toFixed(3)} mm, uv ${stats.uvErr.toExponential(2)}`);
  log(`  the start part covers ${(plan.stats.titleCovered * 100).toFixed(1)} % of what the title screen sees of the world, ${(plan.stats.seenCovered * 100).toFixed(1)} % of what is seen from the start in any direction`);
  if (plan.arena > 0) log(`  a story visit starts on world-0 (${mb(parts[0].size)}); a daily link on world-0 and world-${plan.arena} (${mb(parts[0].size + parts[plan.arena].size)}); a story visit takes world-${plan.arena} in the background just before world-${plan.arenaTurn}`);
  log(`  before zipping: index ${mb(stats.idx)}, position ${mb(stats.pos)}, uv ${mb(stats.uv)}, normal ${mb(stats.nrm)}, misc ${mb(stats.misc)}, light ${mb(stats.light)}, direction ${mb(stats.dom)}`);
  index.world = { src: U.fnv(jsonText), from: srcOf('world.json', 'world.bin'), light: args.light || 'linlog400', order: 'start', eye: plan.eye.map((x) => +x.toFixed(2)), parts };
  if (plan.arena > 0) Object.assign(index.world, { arenaPart: plan.arena, arenaTurn: plan.arenaTurn });      // (world.js: loadWorld's arena option; the background order)
}

// ── the collision soup
function packCollide(index) {
  const bin = fs.readFileSync(path.join(A, 'collide.bin')), buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
  const [nv, ni] = new Uint32Array(buf, 0, 2), P = new Float32Array(buf, 8, nv * 3), I = new Uint32Array(buf, 8 + nv * 12, ni);
  const out = new Out(); out.push(header()); writeIndex(out, I); let err = 0; for (let k = 0; k < 3; k++) err = Math.max(err, steps(out, P, 3, k, nv, U.POS_Q));
  const w = writeOut('collide.gz', out.buffer());
  log(`collide: ${nv} vertices, ${ni / 3} triangles, ${mb(bin.length)} → ${mb(w.size)} · largest position error ${(err * 1000).toFixed(3)} mm`);
  index.collide = { ...w, nv, ni, src: fnvFile('world.json'), from: srcOf('world.json', 'collide.bin') };
}

// ── sets of moving things: actors, actors_proxy, foes/*, props/*
function packSet(name) {
  const jsonText = fs.readFileSync(path.join(A, name + '.json'), 'utf8'), json = JSON.parse(jsonText);
  const bin = fs.readFileSync(path.join(A, name + '.bin')), buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
  const out = new Out(); out.push(header()); let err = 0;
  for (const m of Object.keys(json.meshes)) for (const g of json.meshes[m].groups) {
    const nv = g.nv, ni = g.ni, I = g.i16 ? new Uint16Array(buf, g.idx, ni) : new Uint32Array(buf, g.idx, ni);
    writeIndex(out, I); const pr = U.predictors(I, nv);
    const P = new Float32Array(buf, g.pos, nv * 3), UV = new Float32Array(buf, g.uv, nv * 2);
    for (let k = 0; k < 3; k++) err = Math.max(err, steps(out, P, 3, k, nv, U.SET_Q));
    for (let k = 0; k < 2; k++) err = Math.max(err, steps(out, UV, 2, k, nv, U.SET_Q));
    const N = new Uint8Array(buf, g.nrm, nv * 4); for (let k = 0; k < 4; k++) bytesPrev(out, N, 4, k, nv);
    if (g.misc !== undefined) { const M = new Uint8Array(buf, g.misc, nv * 4); for (let k = 0; k < 4; k++) bytesTri(out, M, 4, k, nv, pr, false); }
    else if (g.tint !== undefined) bytesTri(out, new Uint8Array(buf, g.tint, nv), 1, 0, nv, pr, false);
  }
  const w = writeOut(name + '.gz', out.buffer());
  return { ...w, rawBin: bin.length, src: U.fnv(jsonText), from: srcOf(name + '.json', name + '.bin'), err };
}
function packSets(index) {
  const names = ['actors', 'actors_proxy', ...fs.readdirSync(path.join(A, 'foes')).filter((f) => f.endsWith('.json')).map((f) => 'foes/' + f.slice(0, -5)), ...fs.readdirSync(path.join(A, 'props')).filter((f) => f.endsWith('.json')).map((f) => 'props/' + f.slice(0, -5))]
    .filter((n) => fs.existsSync(path.join(A, n + '.bin')));
  index.sets = {};
  for (const n of names) { const s = packSet(n); index.sets[n] = { file: s.file, v: s.v, size: s.size, raw: s.raw, bin: s.rawBin, src: s.src, from: s.from }; log(`${n}: ${mb(s.rawBin)} → ${mb(s.size)} · largest position/uv error ${s.err.toExponential(2)}`); }
}

// ── checking: decode every file again with unpack.js and hold it against its source
function unz(rel) { return new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(OUT, rel)))); }
function check(index) {
  let bad = 0; const fail = (...m) => { bad++; console.error('  MISMATCH', ...m); };
  if (index.world) {
    const info = JSON.parse(fs.readFileSync(path.join(A, 'world.json'), 'utf8'));
    const bin = fs.readFileSync(path.join(A, 'world.bin')), buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
    let posErr = 0, uvErr = 0, lightAbs = 0, lightRel = 0, n = 0, nLight = 0, td = 0;
    for (const part of index.world.parts) {
      const u8 = unz(part.file); let p = 8;
      for (const ci of part.chunks) {
        const c = info.chunks[ci], ta = performance.now(); let d; [p, d] = U.decodeWorldChunk(u8, p, c); td += performance.now() - ta; n++;
        const P = new Float32Array(buf, c.pos, c.nv * 3), UV = new Float32Array(buf, c.uv, c.nv * 2), L = new Uint16Array(buf, c.light, c.nv * 12);
        const I = c.i16 ? new Uint16Array(buf, c.idx, c.ni) : new Uint32Array(buf, c.idx, c.ni);
        const same = (a, b, what) => { if (a.length !== b.length) return fail(ci, what, 'length'); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return fail(ci, c.mat, what, 'at', i, a[i], b[i]); };
        same(d.index, I, 'index'); same(new Uint8Array(d.aN.buffer), new Uint8Array(buf, c.nrm, c.nv * 4), 'normal'); same(d.aM, new Uint8Array(buf, c.misc, c.nv * 4), 'misc'); same(new Uint8Array(d.aD.buffer), new Uint8Array(buf, c.dom, c.nv * 4), 'direction');
        if (index.world.light === 'lossless') same(d.light, L, 'light');
        for (let i = 0; i < P.length; i++) posErr = Math.max(posErr, Math.abs(P[i] - d.position[i]));
        for (let i = 0; i < UV.length; i++) uvErr = Math.max(uvErr, Math.abs(UV[i] - d.uv[i]));
        for (let i = 0; i < L.length; i++) { const e = Math.abs(L[i] - d.light[i]); lightAbs = Math.max(lightAbs, e); if (L[i] >= 16) { lightRel = Math.max(lightRel, e / L[i]); nLight++; } }
      }
      if (p !== u8.length) fail(part.file, 'bytes left over', u8.length - p);
    }
    log(`check world: ${n} chunks decoded in ${(td / 1000).toFixed(2)} s · index, normals, misc, direction exact · position ≤ ${(posErr * 1000).toFixed(3)} mm · uv ≤ ${uvErr.toExponential(2)} · light ≤ ${lightAbs} of 65535, ≤ ${(lightRel * 100).toFixed(2)} % (of values ≥ 16)`);
  }
  if (index.collide) {
    const bin = fs.readFileSync(path.join(A, 'collide.bin')), c = index.collide, back = new Uint8Array(U.decodeCollide(unz(c.file), c.nv, c.ni));
    const nb = 8 + c.nv * 12; for (let i = 0; i < 8; i++) if (bin[i] !== back[i]) fail('collide header');
    if (Buffer.compare(bin.subarray(nb), Buffer.from(back.buffer, nb)) !== 0) fail('collide indices');
    const P = new Float32Array(bin.buffer.slice(bin.byteOffset + 8, bin.byteOffset + nb)), Q = new Float32Array(back.buffer, 8, c.nv * 3); let e = 0; for (let i = 0; i < P.length; i++) e = Math.max(e, Math.abs(P[i] - Q[i]));
    log(`check collide: indices exact · position ≤ ${(e * 1000).toFixed(3)} mm`);
  }
  for (const [name, s] of Object.entries(index.sets || {})) {
    const json = JSON.parse(fs.readFileSync(path.join(A, name + '.json'), 'utf8')), bin = fs.readFileSync(path.join(A, name + '.bin')), back = new Uint8Array(U.decodeMeshSet(unz(s.file), json, s.bin));
    let e = 0;
    for (const m of Object.keys(json.meshes)) for (const g of json.meshes[m].groups) {
      const exact = [[g.idx, g.ni * (g.i16 ? 2 : 4)], [g.nrm, g.nv * 4], g.misc !== undefined ? [g.misc, g.nv * 4] : [g.tint, g.nv]];
      for (const [o, len] of exact) if (Buffer.compare(bin.subarray(o, o + len), Buffer.from(back.buffer, o, len)) !== 0) fail(name, m, 'bytes at', o);
      for (const [o, len] of [[g.pos, g.nv * 3], [g.uv, g.nv * 2]]) { const a = new Float32Array(bin.buffer.slice(bin.byteOffset + o, bin.byteOffset + o + len * 4)), b = new Float32Array(back.buffer, o, len); for (let i = 0; i < len; i++) e = Math.max(e, Math.abs(a[i] - b[i])); }
    }
    log(`check ${name}: exact but for position/uv ≤ ${e.toExponential(2)}`);
  }
  return bad;
}

// ── main
const indexFile = path.join(OUT, 'index.json');
let idx = {}; try { idx = JSON.parse(fs.readFileSync(indexFile, 'utf8')); } catch { /* none yet */ }
const was = JSON.stringify({ ...idx, made: null });
fs.mkdirSync(OUT, { recursive: true });
if (args.tex) { const { packTextures } = await import('./pack-tex.js'); await packTextures(idx, { A, OUT, args, log, hash, srcOf }); }
else if (!args.site && !args['check-only']) {
  const only = args.only ? new Set(String(args.only).split(',')) : null, want = (k) => !only || only.has(k);
  if (want('world')) packWorld(idx);
  if (want('collide')) packCollide(idx);
  if (want('sets')) packSets(idx);
}
// textures listed before and since rebuilt: drop them (the page then reads the .png until --tex is run again). One whose .png
// is not here at all — a copy without the bake's big files, as on GitHub, where every date is the day it was copied — keeps its pack.
if (idx.tex) for (const [k, t] of Object.entries(idx.tex)) { const st = t.from.map(([r]) => { try { return fs.statSync(path.join(A, r)); } catch { return null; } }), ok = st.some((x) => !x) || t.from.every(([, size, mt], i) => st[i].size === size && Math.round(st[i].mtimeMs) === mt); if (!ok) { delete idx.tex[k]; log(`texture ${k}: rebuilt since it was packed — dropped (run the --tex step again)`); } }
idx.format = 1;
if (JSON.stringify({ ...idx, made: null }) !== was) { idx.made = new Date().toISOString(); fs.writeFileSync(indexFile, JSON.stringify(idx)); }      // (nothing changed — a site build, say: the file is left as it was)
// files in pack/ the index no longer names (a texture now kept another way, a world cut into fewer parts): gone
{
  const named = new Set(['index.json', ...(idx.world ? idx.world.parts : []).map((p) => p.file), ...(idx.collide ? [idx.collide.file] : []), ...Object.values(idx.sets || {}).map((s) => s.file), ...Object.values(idx.tex || {}).flatMap((t) => [...t.f, ...(t.l || [])].map((f) => f.file))]);
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of walk(OUT)) { const rel = path.relative(OUT, f).split(path.sep).join('/'); if (!named.has(rel)) { fs.unlinkSync(f); log('removed', rel, '(no longer in the index)'); } }
}
if (!args.tex && !args.site) { const bad = check(idx); if (bad) { console.error(`${bad} mismatches`); process.exitCode = 1; } }
if (args.site) { const { buildSite } = await import('./pack-site.js'); await buildSite(idx, { root, A, OUT, dir: path.resolve(String(args.site)), log }); }
const sum = (o) => Object.values(o || {}).reduce((s, x) => s + (x.size || 0), 0);
log(`pack/index.json: world ${mb((idx.world ? idx.world.parts : []).reduce((s, p) => s + p.size, 0))}, collide ${mb(idx.collide ? idx.collide.size : 0)}, sets ${mb(sum(idx.sets))}, textures ${mb(Object.values(idx.tex || {}).reduce((s, t) => s + (t.size || 0), 0))}`);
