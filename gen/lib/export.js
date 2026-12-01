// World export: finalize every material part, weld a global set of bake vertices, (bake), split into chunks, write binaries.
import fs from 'node:fs';
import path from 'node:path';
import { MATS } from '../materials.js';
import { finalizePart, weldPoints } from './finalize.js';
import { F_NOCOL, F_NOSHADOW, F_NOBAKE, F_COLONLY } from './mesh.js';

export const CELL = 36;          // chunk size in metres (XZ)
export const R_SKY = 4, R_SUN = 4, R_TORCH = 8;   // HDR ranges of the 16-bit baked channels

/**
 * Step 1: finalize + weld. Returns a flat description of the whole world:
 *   tris: per material {mat, n, P, N, U, K, F, vid (Uint32 3/tri → bake vertex)}
 *   bake vertices: VP (xyz), VN (xyz), count
 */
export function prepare(world, log = () => {}) {
  const parts = [];
  let corners = 0;
  for (const [mat, part] of world.parts) {
    if (!part.n) continue;
    const def = MATS[mat]; if (!def) throw new Error('unknown material ' + mat);
    const f = finalizePart(part, (def.tess || 0) * 1.5);
    parts.push({ mat, ...f }); corners += f.n * 3;
    log(`  ${mat.padEnd(12)} ${String(part.n).padStart(8)} → ${String(f.n).padStart(8)} tris`);
  }
  // global weld on (position, normal)
  const allP = new Float32Array(corners * 3); let o = 0;
  for (const p of parts) { allP.set(p.P, o * 3); p.c0 = o; o += p.n * 3; }
  const { ids } = weldPoints(allP, corners, 5e-4);
  const map = new Map(); let nv = 0;
  const vid = new Uint32Array(corners);
  for (const p of parts) {
    for (let i = 0; i < p.n * 3; i++) {
      const nx = Math.round(p.N[i * 3] * 15) + 16, ny = Math.round(p.N[i * 3 + 1] * 15) + 16, nz = Math.round(p.N[i * 3 + 2] * 15) + 16;
      const key = ids[p.c0 + i] * 32768 + ((nx << 10) | (ny << 5) | nz);
      let v = map.get(key); if (v === undefined) { v = nv++; map.set(key, v); }
      vid[p.c0 + i] = v;
    }
  }
  const VP = new Float32Array(nv * 3), VN = new Float32Array(nv * 3);
  for (const p of parts) {
    p.vid = vid.subarray(p.c0, p.c0 + p.n * 3);
    for (let i = 0; i < p.n * 3; i++) { const v = p.vid[i]; VP[v * 3] = p.P[i * 3]; VP[v * 3 + 1] = p.P[i * 3 + 1]; VP[v * 3 + 2] = p.P[i * 3 + 2]; VN[v * 3] += p.N[i * 3]; VN[v * 3 + 1] += p.N[i * 3 + 1]; VN[v * 3 + 2] += p.N[i * 3 + 2]; }
  }
  for (let v = 0; v < nv; v++) { const l = Math.hypot(VN[v * 3], VN[v * 3 + 1], VN[v * 3 + 2]) || 1; VN[v * 3] /= l; VN[v * 3 + 1] /= l; VN[v * 3 + 2] /= l; }
  return { parts, VP, VN, nv, tris: corners / 3 };
}

const clamp16 = (v, range) => Math.max(0, Math.min(65535, Math.round(v / range * 65535)));

/**
 * Step 2: write world.bin / world.json / collide.bin.
 * light: {sky, sun, torch (Float32Array nv·3 each), dom (nv·4: xyz + directionality), ao (nv)} or null (unbaked).
 */
export function writeWorld(dir, prep, light, extra = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const bufs = []; let off = 0;
  const push = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength); bufs.push(b); const at = off; off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { bufs.push(Buffer.alloc(pad)); off += pad; } return at; };
  const chunks = [];
  const colP = [], colI = []; let colN = 0; const colMap = new Map();
  for (const p of prep.parts) {
    const def = MATS[p.mat];
    // group triangles by (cell, shadow)
    const groups = new Map();
    for (let t = 0; t < p.n; t++) {
      const f = p.F[t];
      // collision soup (welded on bake vertex id)
      if (!(f & F_NOCOL) && def.kind !== 'cutout') {
        for (let c = 0; c < 3; c++) { const v = p.vid[t * 3 + c]; let ci = colMap.get(v); if (ci === undefined) { ci = colN++; colMap.set(v, ci); colP.push(prep.VP[v * 3], prep.VP[v * 3 + 1], prep.VP[v * 3 + 2]); } colI.push(ci); }
      }
      if (f & F_COLONLY) continue;
      const cx = (p.P[t * 9] + p.P[t * 9 + 3] + p.P[t * 9 + 6]) / 3, cz = (p.P[t * 9 + 2] + p.P[t * 9 + 5] + p.P[t * 9 + 8]) / 3;
      const key = `${Math.floor(cx / CELL)},${Math.floor(cz / CELL)},${f & F_NOSHADOW ? 0 : 1}`;
      let g = groups.get(key); if (!g) groups.set(key, g = []); g.push(t);
    }
    for (const [key, list] of groups) {
      const vmap = new Map(), pos = [], nrm = [], uv = [], misc = [], vids = [], idx = new Uint32Array(list.length * 3);
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      list.forEach((t, k) => {
        for (let c = 0; c < 3; c++) {
          const i = t * 3 + c, v = p.vid[i], u0 = p.U[t * 6 + c * 2], u1 = p.U[t * 6 + c * 2 + 1];
          const vk = `${v}|${Math.round(u0 * 2048)}|${Math.round(u1 * 2048)}|${p.K[t]}`;
          let id = vmap.get(vk);
          if (id === undefined) {
            id = pos.length / 3; vmap.set(vk, id);
            const x = p.P[i * 3], y = p.P[i * 3 + 1], z = p.P[i * 3 + 2];
            pos.push(x, y, z); nrm.push(p.N[i * 3], p.N[i * 3 + 1], p.N[i * 3 + 2]); uv.push(u0, u1); misc.push(p.K[t]); vids.push(v);
            if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z; if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z;
          }
          idx[k * 3 + c] = id;
        }
      });
      const nv = pos.length / 3;
      const N8 = new Int8Array(nv * 4), M8 = new Uint8Array(nv * 4), L = new Uint16Array(nv * 12), D8 = new Int8Array(nv * 4);
      for (let i = 0; i < nv; i++) {
        N8[i * 4] = Math.round(nrm[i * 3] * 127); N8[i * 4 + 1] = Math.round(nrm[i * 3 + 1] * 127); N8[i * 4 + 2] = Math.round(nrm[i * 3 + 2] * 127);
        const v = vids[i];
        M8[i * 4] = misc[i]; M8[i * 4 + 1] = light ? Math.round(Math.max(0, Math.min(1, light.ao[v])) * 255) : 255; M8[i * 4 + 2] = light ? Math.round(Math.max(0, Math.min(1, light.vis[v])) * 255) : 255;
        if (light) {
          for (let c = 0; c < 3; c++) { L[i * 12 + c] = clamp16(light.sky[v * 3 + c], R_SKY); L[i * 12 + 4 + c] = clamp16(light.sun[v * 3 + c], R_SUN); L[i * 12 + 8 + c] = clamp16(light.torch[v * 3 + c], R_TORCH); }
          D8[i * 4] = Math.round(light.dom[v * 4] * 127); D8[i * 4 + 1] = Math.round(light.dom[v * 4 + 1] * 127); D8[i * 4 + 2] = Math.round(light.dom[v * 4 + 2] * 127); D8[i * 4 + 3] = Math.round(Math.min(1, light.dom[v * 4 + 3]) * 127);
        }
      }
      const ch = { mat: p.mat, shadow: key.endsWith(',1') ? 1 : 0, nv, ni: idx.length, lo: lo.map((v) => +v.toFixed(2)), hi: hi.map((v) => +v.toFixed(2)) };
      ch.pos = push(new Float32Array(pos)); ch.nrm = push(N8); ch.uv = push(new Float32Array(uv)); ch.misc = push(M8); ch.light = push(L); ch.dom = push(D8);
      ch.idx = nv < 65536 ? push(new Uint16Array(idx)) : push(idx); ch.i16 = nv < 65536 ? 1 : 0;
      chunks.push(ch);
    }
  }
  fs.writeFileSync(path.join(dir, 'world.bin'), Buffer.concat(bufs));
  const cp = new Float32Array(colP), ci = new Uint32Array(colI);
  fs.writeFileSync(path.join(dir, 'collide.bin'), Buffer.concat([Buffer.from(new Uint32Array([colN, ci.length]).buffer), Buffer.from(cp.buffer), Buffer.from(ci.buffer)]));
  const mats = {}; for (const c of chunks) if (!mats[c.mat]) { const d = MATS[c.mat]; mats[c.mat] = { kind: d.kind, tile: d.tile, hex: d.hex, tex: d.tex || undefined }; }
  fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify({ version: Date.now(), baked: !!light, ranges: [R_SKY, R_SUN, R_TORCH], mats, chunks, ...extra }));
  return { chunks: chunks.length, bytes: off, colTris: ci.length / 3, verts: chunks.reduce((s, c) => s + c.nv, 0) };
}
