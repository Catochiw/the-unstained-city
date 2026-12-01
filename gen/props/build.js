// node gen/props/build.js   → public/assets/props/treasure.bin + treasure.json
// The treasure props (gen/props/treasure.js: chest_body, chest_lid, purse), exported in the layout of the foes' assets
// — { version, meshes, mats } and no rig — plus `props`: what the game needs to know to put them together (the lid's
// hinge, the angle it opens to, the name of the material that glows). Each mesh carries the per-vertex wear data the
// actor shader reads (tint, openness, curvature), baked from that mesh alone.
import fs from 'node:fs';
import path from 'node:path';
import { MATS } from '../materials.js';
import { finalizePart } from '../lib/finalize.js';
import { Occluder, curvatureTable, soupOf } from '../actors/wear.js';
import { treasure } from './treasure.js';

const dir = new URL('../../public/assets/props/', import.meta.url).pathname, t0 = Date.now();
const CURV = process.env.WCURV ? JSON.parse(process.env.WCURV) : { dead: 46, full: 78, spread: 0.006 };
const REACH = { chest_body: 0.075, chest_lid: 0.075, purse: 0.03 };            // how far dirt looks for a corner to gather in (metres)
const NEAR = { chest_glow: 0.016, chest_bed: 0.02, purse_gold: 0.012 };         // (among coins it looks no farther than a coin)
const bufs = []; let off = 0;
const push = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength); bufs.push(b); const at = off; off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { bufs.push(Buffer.alloc(pad)); off += pad; } return at; };
const meshes = {}, usedMats = new Set(), isPlain = (mat) => mat === 'dark' || MATS[mat].kind === 'emit';
function emit(name, mesh, R) {
  const { P, n } = soupOf([[mesh, null]], new Set()), occ = new Occluder(P, n), curv = curvatureTable(P, n, CURV);
  const groups = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let tris = 0;
  for (const [mat, part] of mesh.parts) {
    if (!part.n) continue;
    if (!MATS[mat]) throw new Error(`${name}: unknown material ${mat}`);
    usedMats.add(mat);
    const f = finalizePart(part, 0), vmap = new Map(), pos = [], nrm = [], uv = [], misc = [], idx = new Uint32Array(f.n * 3), plain = isPlain(mat);
    for (let i = 0; i < f.n * 3; i++) {
      const t = (i / 3) | 0, x = f.P[i * 3], y = f.P[i * 3 + 1], z = f.P[i * 3 + 2], nx = Math.round(f.N[i * 3] * 127), ny = Math.round(f.N[i * 3 + 1] * 127), nz = Math.round(f.N[i * 3 + 2] * 127), u = f.U[i * 2], v = f.U[i * 2 + 1], k = f.K[t];
      const key = `${Math.round(x * 2e5)},${Math.round(y * 2e5)},${Math.round(z * 2e5)},${nx},${ny},${nz},${Math.round(u * 1e4)},${Math.round(v * 1e4)},${k}`;
      let id = vmap.get(key);
      if (id === undefined) {
        id = pos.length / 3; vmap.set(key, id);
        pos.push(x, y, z); nrm.push(nx, ny, nz, 0); uv.push(u, v);
        const open = plain ? 1 : occ.openness([x, y, z], [f.N[i * 3], f.N[i * 3 + 1], f.N[i * 3 + 2]], NEAR[mat] ?? R, 36, id * 7 + 13);
        let cv = plain ? 0.5 : curv([x, y, z]);
        if (cv > 0.5) cv = 0.5 + (cv - 0.5) * Math.min(1, Math.max(0, (open - 0.3) / 0.35));     // an edge buried under something else is not rubbed bright
        misc.push(k, Math.round(255 * open), Math.round(255 * cv), 0);
        if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z; if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z;
      }
      idx[i] = id;
    }
    const nv = pos.length / 3, g = { mat, nv, ni: idx.length };
    g.pos = push(new Float32Array(pos)); g.nrm = push(new Int8Array(nrm)); g.uv = push(new Float32Array(uv)); g.misc = push(new Uint8Array(misc));
    g.idx = nv < 65536 ? push(new Uint16Array(idx)) : push(idx); g.i16 = nv < 65536 ? 1 : 0;
    groups.push(g); tris += f.n;
  }
  meshes[name] = { groups, lo: lo.map((v) => +v.toFixed(4)), hi: hi.map((v) => +v.toFixed(4)), tris };
  return tris;
}

const w = treasure(); let total = 0;
for (const [name, mesh] of Object.entries(w.meshes)) { const n = emit(name, mesh, REACH[name] ?? 0.05); total += n; console.log(`  ${name.padEnd(14)} ${String(n).padStart(6)} tris   ${meshes[name].lo.join(' ')} … ${meshes[name].hi.join(' ')}`); }
const mats = {};
for (const k of usedMats) { const d = MATS[k], o = { hex: d.hex, tile: d.tile, kind: d.kind }; for (const f of ['tex', 'color', 'rough', 'emit', 'flat', 'metal', 'wear', 'wearColor']) if (d[f] !== undefined && d[f] !== null) o[f] = d[f]; mats[k] = o; }
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'treasure.bin'), Buffer.concat(bufs));
fs.writeFileSync(path.join(dir, 'treasure.json'), JSON.stringify({ version: Date.now(), meshes, mats, props: w.info }));
console.log(`wrote props/treasure.bin ${(off / 1e6).toFixed(2)} MB — ${Object.keys(meshes).length} meshes, ${total} tris, ${usedMats.size} materials, ${Date.now() - t0} ms`);
