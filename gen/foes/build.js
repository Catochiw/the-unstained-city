// node gen/foes/build.js <kind>   → public/assets/foes/<kind>.bin + <kind>.json
// One foe, exported on its own so that several can be worked on at once without treading on each other (the warden,
// the items and the first-person pieces stay in public/assets/actors.*, built by gen/actors/build.js).
//
// A foe is a module gen/foes/<kind>.js exporting foeRig(), which returns what gen/actors/rig.js's wardenRig() returns:
//   { parts: { name: Mesh … }, rig, J, clothMats?: [material names], scale?: number }
//     parts   one Mesh per rig part, at kit size (an ordinary man), body parts with their pivot joint at the origin;
//             'handR' / 'handL' in the hand frame, 'weapon' in the weapon frame (blade +Y from the grip, edges ±X),
//             'offhand' (optional: a shield or a second blade) in the LEFT hand frame; hanging pieces by their name
//     rig     the description the runtime poses (see the head of gen/actors/build.js for every field). parts[].mesh
//             must be '<kind>/<part>'; dangles[].mesh likewise. Part names the runtime moves: pelvis, torso, head,
//             pauldronR/L, upperR/L, elbowR/L, foreR/L, handR/L, thighR/L, kneeR/L, shinR/L, footR/L, weapon, offhand.
//     J       the rest joints at kit size (hips, waist, neck, shR/L, elR/L, wrR/L, hipR/L, knR/L, anR/L)
//     scale   the size it is built at against a man (the warden: 1.28); the runtime may scale it further
// The file written has the same shape as actors.json: { version, meshes, mats, rigs: { <kind>: rig } }.
//   --tess=0.03   subdivide so no edge is longer (wear needs vertices near edges)      WCURV / WREACH env: wear knobs
import fs from 'node:fs';
import path from 'node:path';
import { MATS } from '../materials.js';
import { finalizePart } from '../lib/finalize.js';
import { S } from '../lib/math.js';
import { scaleRig, restPlacement } from '../actors/rig.js';
import { Occluder, curvatureTable, soupOf } from '../actors/wear.js';

const kind = process.argv.slice(2).find((a) => !a.startsWith('--')); if (!kind) { console.error('usage: node gen/foes/build.js <kind>'); process.exit(1); }
const dir = new URL('../../public/assets/foes/', import.meta.url).pathname, t0 = Date.now();
const mod = await import(`./${kind}.js`), w = mod.foeRig(), SC = w.scale || 1.28, TESS = +(process.argv.find((a) => a.startsWith('--tess=')) || '--tess=0').slice(7);
const CURV = process.env.WCURV ? JSON.parse(process.env.WCURV) : { dead: 46, full: 78, spread: 0.006 };
const bufs = []; let off = 0;
const push = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength); bufs.push(b); const at = off; off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { bufs.push(Buffer.alloc(pad)); off += pad; } return at; };
const meshes = {}, usedMats = new Set();
function wearOf(list, R, skip = new Set(['glow_ember']), copt = {}) { const { P, n } = soupOf(list, skip); return { occ: new Occluder(P, n), curv: curvatureTable(P, n, copt), R }; }
function emit(name, mesh, wear = null, at = null, wo = {}) {
  const groups = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let tris = 0;
  if (!wear) wear = wearOf([[mesh, null]], wo.R ?? Math.max(0.004, Math.hypot(...mesh.bounds().hi.map((v, i) => v - mesh.bounds().lo[i])) * 0.12), wo.skip, wo.curv);
  const ox = at ? at[0] : 0, oy = at ? at[1] : 0, oz = at ? at[2] : 0;
  for (const [mat, part] of mesh.parts) {
    if (!part.n) continue;
    if (!MATS[mat]) throw new Error(`${name}: unknown material ${mat}`);
    usedMats.add(mat);
    const f = finalizePart(part, 0), vmap = new Map(), pos = [], nrm = [], uv = [], misc = [], idx = new Uint32Array(f.n * 3), plain = mat === 'glow_ember' || mat === 'dark' || MATS[mat].kind === 'emit';
    for (let i = 0; i < f.n * 3; i++) {
      const t = (i / 3) | 0, x = f.P[i * 3], y = f.P[i * 3 + 1], z = f.P[i * 3 + 2], nx = Math.round(f.N[i * 3] * 127), ny = Math.round(f.N[i * 3 + 1] * 127), nz = Math.round(f.N[i * 3 + 2] * 127), u = f.U[i * 2], v = f.U[i * 2 + 1], k = f.K[t];
      const key = `${Math.round(x * 2e5)},${Math.round(y * 2e5)},${Math.round(z * 2e5)},${nx},${ny},${nz},${Math.round(u * 1e4)},${Math.round(v * 1e4)},${k}`;
      let id = vmap.get(key);
      if (id === undefined) {
        id = pos.length / 3; vmap.set(key, id);
        pos.push(x, y, z); nrm.push(nx, ny, nz, 0); uv.push(u, v);
        const wp = [x + ox, y + oy, z + oz];
        const open = plain ? 1 : wear.occ.openness(wp, [f.N[i * 3], f.N[i * 3 + 1], f.N[i * 3 + 2]], wear.R, 36, id * 7 + 13);
        let cv = plain ? 0.5 : wear.curv(wp);
        if (cv > 0.5) cv = 0.5 + (cv - 0.5) * Math.min(1, Math.max(0, (open - 0.3) / 0.35));     // an edge buried under another plate is not rubbed bright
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
const sized = (mesh, k, L) => { const m = mesh.clone(); if (k !== 1) m.transform(S(k)); if (L > 0) m.subdivide(L); return m; };
const line = (name, n) => console.log(`  ${name.padEnd(26)} ${String(n).padStart(6)} tris`);

console.log(`${kind} (scale ${SC}${TESS ? ', edges ≤ ' + TESS + ' m' : ''})`);
for (const p of [...w.rig.parts, ...(w.rig.dangles || [])]) { if (p.mesh !== `${kind}/${p.name}`) throw new Error(`part ${p.name}: mesh must be '${kind}/${p.name}', not '${p.mesh}'`); if (!w.parts[p.name]) throw new Error(`no mesh built for part ${p.name}`); }
const built = {}, place = restPlacement(w); let total = 0;
for (const [name, mesh] of Object.entries(w.parts)) built[name] = sized(mesh, SC, TESS);
const body = Object.keys(built).filter((n) => place[n]);
const bodyWear = wearOf(body.map((n) => [built[n], place[n].map((v) => v * SC)]), +(process.env.WREACH || 0.25), undefined, CURV);
for (const p of w.rig.parts) { const n = emit(p.mesh, built[p.name], place[p.name] ? bodyWear : null, place[p.name] ? place[p.name].map((v) => v * SC) : null); total += n; line(p.mesh, n); }
for (const d of w.rig.dangles || []) { const n = emit(d.mesh, built[d.name]); total += n; line(d.mesh, n); }
console.log(`  ${'total'.padEnd(26)} ${String(total).padStart(6)} tris`);
const rig = scaleRig(w.rig, SC);
if (w.rig.offhand) rig.offhand = w.rig.offhand;
const mats = {};
for (const k of usedMats) { const d = MATS[k], o = { hex: d.hex, tile: d.tile, kind: d.kind }; for (const f of ['tex', 'color', 'rough', 'emit', 'flat', 'metal', 'wear', 'wearColor']) if (d[f] !== undefined && d[f] !== null) o[f] = d[f]; mats[k] = o; }
for (const k of w.clothMats || []) { const d = MATS[k]; if (!d) throw new Error('no cloth material ' + k); mats[k] = { hex: d.hex, tile: d.tile, kind: d.kind, ...(d.tex ? { tex: d.tex } : {}), ...(d.color ? { color: d.color } : {}), ...(d.wear ? { wear: d.wear } : {}) }; }
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, `${kind}.bin`), Buffer.concat(bufs));
fs.writeFileSync(path.join(dir, `${kind}.json`), JSON.stringify({ version: Date.now(), meshes, mats, rigs: { [kind]: rig } }));
console.log(`wrote foes/${kind}.bin ${(off / 1e6).toFixed(2)} MB — ${Object.keys(meshes).length} meshes, ${usedMats.size} materials, ${Date.now() - t0} ms`);
