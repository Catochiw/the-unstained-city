// Light bake orchestrator. Per bake-vertex: sky irradiance (with bounces), bounced sunlight, torch light (direct + bounced),
// dominant light direction, short-range occlusion and sky visibility. Everything is stored as "radiance of a white surface" (E/π).
import os from 'node:os';
import { Worker } from 'node:worker_threads';
import { buildBVH } from './bvh.js';
import { ATMOS } from './atmos.js';
import { MATS } from '../materials.js';
import { F_NOBAKE, F_COLONLY } from '../lib/mesh.js';

const shared = (Type, n) => new Type(new SharedArrayBuffer(Type.BYTES_PER_ELEMENT * Math.max(1, n)));

export function lightsFromAnchors(anchors = []) {
  const L = [];
  for (const a of anchors) {
    const s = a.s || 1;
    if (a.type === 'fire') { const I = 5.5 * s ** 1.5; L.push(a.p[0], a.p[1] + 0.3 * s, a.p[2], 1.0 * I, 0.50 * I, 0.17 * I, 9 + 9 * s, 0.3 * s); }
    else if (a.type === 'candle') { const I = 0.26; L.push(a.p[0], a.p[1] + 0.05, a.p[2], 1.0 * I, 0.60 * I, 0.26 * I, 5, 0.04); }
    else if (a.type === 'lamp') { const I = 1.3 * s; L.push(a.p[0], a.p[1], a.p[2], 1.0 * I, 0.62 * I, 0.3 * I, 8, 0.12); }
  }
  return new Float32Array(L);
}

export async function bake(prep, o = {}) {
  const log = o.log || console.log, nvReal = prep.nv, probes = o.probes || [], AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const nv = nvReal + probes.length * 6;   // probes ride along as six pseudo-vertices each (one per axis direction)
  const matNames = prep.parts.map((p) => p.mat);
  // occluder soup
  let nt = 0; for (const p of prep.parts) for (let t = 0; t < p.n; t++) if (!(p.F[t] & (F_NOBAKE | F_COLONLY))) nt++;
  const P = new Float32Array(nt * 9), V = new Uint32Array(nt * 3), M = new Uint8Array(nt);
  let k = 0;
  prep.parts.forEach((p, mi) => { for (let t = 0; t < p.n; t++) { if (p.F[t] & (F_NOBAKE | F_COLONLY)) continue; P.set(p.P.subarray(t * 9, t * 9 + 9), k * 9); V[k * 3] = p.vid[t * 3]; V[k * 3 + 1] = p.vid[t * 3 + 1]; V[k * 3 + 2] = p.vid[t * 3 + 2]; M[k++] = mi; } });
  const bvh = buildBVH(P, nt);
  const TV = shared(Uint32Array, nt * 3), TM = shared(Uint8Array, nt);
  for (let i = 0; i < nt; i++) { const s = bvh.order[i]; TV[i * 3] = V[s * 3]; TV[i * 3 + 1] = V[s * 3 + 1]; TV[i * 3 + 2] = V[s * 3 + 2]; TM[i] = M[s]; }
  log(`bake: ${nt} occluder triangles, ${bvh.nodes} BVH nodes, ${nv} vertices`);
  const matAlb = shared(Float32Array, matNames.length * 3), matFlag = shared(Uint8Array, matNames.length);
  matNames.forEach((name, i) => { const d = MATS[name]; matAlb.set(d.albedo.map((c) => Math.min(0.85, c)), i * 3); matFlag[i] = (['cloth', 'cutout', 'glass'].includes(d.kind) ? 1 : 0) | (d.kind === 'cutout' ? 2 : 0); });

  // ray origins: lifted off the surface and nudged toward the inside of the faces that meet at the vertex
  const VP = shared(Float32Array, nv * 3), VN = shared(Float32Array, nv * 3), VO = shared(Float32Array, nv * 3), inw = new Float32Array(nv * 3);
  VP.set(prep.VP.subarray(0, nvReal * 3)); VN.set(prep.VN.subarray(0, nvReal * 3));
  for (const p of prep.parts) for (let t = 0; t < p.n; t++) {
    const o9 = t * 9, cx = (p.P[o9] + p.P[o9 + 3] + p.P[o9 + 6]) / 3, cy = (p.P[o9 + 1] + p.P[o9 + 4] + p.P[o9 + 7]) / 3, cz = (p.P[o9 + 2] + p.P[o9 + 5] + p.P[o9 + 8]) / 3;
    for (let c = 0; c < 3; c++) {
      const v = p.vid[t * 3 + c]; let dx = cx - p.P[o9 + c * 3], dy = cy - p.P[o9 + c * 3 + 1], dz = cz - p.P[o9 + c * 3 + 2]; const l = Math.hypot(dx, dy, dz) || 1;
      inw[v * 3] += dx / l; inw[v * 3 + 1] += dy / l; inw[v * 3 + 2] += dz / l;
    }
  }
  for (let v = 0; v < nvReal; v++) {
    let x = inw[v * 3], y = inw[v * 3 + 1], z = inw[v * 3 + 2]; const nx = VN[v * 3], ny = VN[v * 3 + 1], nz = VN[v * 3 + 2];
    const d = x * nx + y * ny + z * nz; x -= nx * d; y -= ny * d; z -= nz * d;
    const l = Math.hypot(x, y, z), s = l > 0.25 ? 0.028 / l : 0;
    VO[v * 3] = VP[v * 3] + nx * 0.014 + x * s; VO[v * 3 + 1] = VP[v * 3 + 1] + ny * 0.014 + y * s; VO[v * 3 + 2] = VP[v * 3 + 2] + nz * 0.014 + z * s;
  }
  probes.forEach((q, i) => AX.forEach((a, d) => { const v = nvReal + i * 6 + d; VP.set(q, v * 3); VO.set(q, v * 3); VN.set(a, v * 3); }));
  const lights = shared(Float32Array, 0), lsrc = lightsFromAnchors(o.anchors);
  const lightsS = shared(Float32Array, lsrc.length); lightsS.set(lsrc);
  log(`bake: ${lsrc.length / 8} local lights`);

  const E0S = shared(Float32Array, nv * 3), E0T = shared(Float32Array, nv * 3), oSky = shared(Float32Array, nv * 3), oSun = shared(Float32Array, nv * 3), oTor = shared(Float32Array, nv * 3);
  const oDom = shared(Float32Array, nv * 4), oAO = shared(Float32Array, nv), oVis = shared(Float32Array, nv), oFlag = shared(Uint8Array, nv), counter = shared(Int32Array, 1);
  const cfg = { nv, atmos: ATMOS, samples: o.samples ?? (o.draft ? 32 : 224), depth: o.depth ?? 3 };
  const data = { NB: bvh.NB, NL: bvh.NL, NC: bvh.NC, TP: bvh.TP, TV, TM, VP, VN, VO, E0S, E0T, oSky, oSun, oTor, oDom, oAO, oVis, oFlag, counter, matAlb, matFlag, lights: lsrc.length ? lightsS : lights, cfg };
  const nw = Math.max(1, Math.min(o.threads ?? 8, os.availableParallelism()));
  const workers = []; for (let i = 0; i < nw; i++) workers.push(new Worker(new URL('./worker.js', import.meta.url), { workerData: data }));
  const run = (phase, from = 0) => new Promise((res, rej) => {
    Atomics.store(counter, 0, from); let left = nw;
    const tick = setInterval(() => { const c = Math.min(nv, Atomics.load(counter, 0)); process.stdout.write(`\r  ${phase} ${(c / nv * 100).toFixed(0)}%   `); }, 500);
    for (const w of workers) { w.removeAllListeners('message'); w.removeAllListeners('error'); w.on('error', rej); w.on('message', () => { if (--left === 0) { clearInterval(tick); process.stdout.write('\r'); res(); } }); w.postMessage({ phase }); }
  });
  await run('direct'); log('bake: direct light done');
  await run('gather', o.probesOnly ? nvReal : 0); log(`bake: gather done (${cfg.samples} paths/vertex, ${nw} threads)`);
  for (const w of workers) await w.terminate();
  // ambient cubes at the probes: per axis direction, the three channels (torch = direct + bounced) and the sky visibility
  const probeOut = probes.map((q, i) => {
    const r = (arr, c = 3) => { const out = []; for (let d = 0; d < 6; d++) for (let k = 0; k < c; k++) out.push(+arr[(nvReal + i * 6 + d) * c + k].toFixed(4)); return out; };
    const tor = []; for (let d = 0; d < 6; d++) for (let k = 0; k < 3; k++) { const v = (nvReal + i * 6 + d) * 3 + k; tor.push(+(E0T[v] + oTor[v]).toFixed(4)); }
    return { p: q.map((v) => +v.toFixed(2)), sky: r(oSky), sun: r(oSun), torch: tor, vis: r(oVis, 1) };
  });
  if (o.probesOnly) return { probes: probeOut, atmos: ATMOS };
  const nvAll = nv; void nvAll;

  // adjacency over every triangle
  const deg = new Uint32Array(nvReal + 1);
  for (const p of prep.parts) for (let i = 0; i < p.n * 3; i++) deg[p.vid[i] + 1] += 2;
  for (let v = 0; v < nvReal; v++) deg[v + 1] += deg[v];
  const adj = new Uint32Array(deg[nvReal]), fill = deg.slice(0, nvReal);
  for (const p of prep.parts) for (let t = 0; t < p.n; t++) { const a = p.vid[t * 3], b = p.vid[t * 3 + 1], c = p.vid[t * 3 + 2]; adj[fill[a]++] = b; adj[fill[a]++] = c; adj[fill[b]++] = a; adj[fill[b]++] = c; adj[fill[c]++] = a; adj[fill[c]++] = b; }
  const torch = new Float32Array(nvReal * 3); for (let i = 0; i < nvReal * 3; i++) torch[i] = E0T[i] + oTor[i];
  const chans = [[oSky, 3], [oSun, 3], [torch, 3], [oAO, 1], [oVis, 1]];
  // buried vertices take their light from valid neighbours
  let bad = 0; for (let v = 0; v < nvReal; v++) bad += oFlag[v];
  const valid = new Uint8Array(nvReal); for (let v = 0; v < nvReal; v++) valid[v] = oFlag[v] ? 0 : 1;
  for (let it = 0; it < 12; it++) {
    const fixed = [];
    for (let v = 0; v < nvReal; v++) {
      if (valid[v]) continue;
      let n = 0; const acc = new Float32Array(11);
      for (let q = deg[v]; q < deg[v + 1]; q++) { const u = adj[q]; if (!valid[u]) continue; n++; let o2 = 0; for (const [arr, c] of chans) { for (let i = 0; i < c; i++) acc[o2 + i] += arr[u * c + i]; o2 += c; } }
      if (!n) continue;
      let o2 = 0; for (const [arr, c] of chans) { for (let i = 0; i < c; i++) arr[v * c + i] = acc[o2 + i] / n; o2 += c; }
      fixed.push(v);
    }
    if (!fixed.length) break; for (const v of fixed) valid[v] = 1;
  }
  // light smoothing across neighbours that face the same way (kills residual sampling noise)
  const iters = o.smooth ?? (o.draft ? 2 : 1);
  for (let it = 0; it < iters; it++) for (const [arr, c] of chans.slice(0, 3)) {
    const src = arr.slice();
    for (let v = 0; v < nvReal; v++) {
      const nx = VN[v * 3], ny = VN[v * 3 + 1], nz = VN[v * 3 + 2]; let n = 0, r = 0, g = 0, b = 0;
      for (let q = deg[v]; q < deg[v + 1]; q++) { const u = adj[q]; if (nx * VN[u * 3] + ny * VN[u * 3 + 1] + nz * VN[u * 3 + 2] < 0.9) continue; n++; r += src[u * 3]; g += src[u * 3 + 1]; b += src[u * 3 + 2]; }
      if (!n) continue;
      arr[v * 3] = src[v * 3] * 0.55 + r / n * 0.45; arr[v * 3 + 1] = src[v * 3 + 1] * 0.55 + g / n * 0.45; arr[v * 3 + 2] = src[v * 3 + 2] * 0.55 + b / n * 0.45;
    }
  }
  log(`bake: ${bad} buried vertices filled`);
  return { sky: oSky, sun: oSun, torch, dom: oDom, ao: oAO, vis: oVis, atmos: ATMOS, probes: probeOut };
}
