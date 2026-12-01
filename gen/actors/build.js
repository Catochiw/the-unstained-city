// node gen/actors/build.js   → public/assets/actors.bin + actors.json
// The actor asset: the Warden of the Bridge as rigid parts with its rig description, a model for every item in
// public/js/game/data.js, and the first-person arm pieces. No bake is involved; the world build is not touched.
//
// actors.json
//   meshes  { name: { groups: [{mat, nv, ni, pos, nrm, uv, misc, idx, i16}], lo, hi, tris } }   byte offsets into actors.bin
//           pos Float32×3 · nrm Int8×4 (normalised) · uv Float32×2 (metres, like the world) · idx Uint16|Uint32
//           misc Uint8×4 per vertex: [tint, openness (255 open … 0 buried in a recess), curvature (128 flat, above = convex edge), 0]
//   mats    { name: {hex, tile, kind, tex?, color?, rough?, emit?, flat?, metal?, wear? [grime, edge, occlusion], wearColor?} }
//   rigs    { guardian: {scale, height, joints, len, frames, parts, footYaw, hand, weapon, cloth, dangles} }   (built in gen/actors/rig.js)
//             joints   rest positions in the figure frame (stands on y = 0, faces +Z, right hand on −X), already scaled
//             len      upper, fore, thigh, shin, ankle (ankle joint above the sole), footLen, footHeel (ankle back to the heel)
//             frames   rest limb frames, row-major 3×3 whose columns are X, Y, Z: Y along the bone, Z the bend direction
//                      (arms: where the elbow points; legs: where the knee points), X = Y × Z
//             parts    [{name, mesh, pivot (joint) | frame ('hand' | 'weapon'), parent}] — body parts are stored with their pivot at the origin
//             footYaw  rest toe-out baked into each foot (radians about +Y)
//             hand     grip (centre of the closed fist), axis / axisR / axisL (a gripped haft toward the thumb side), knuckle, back — hand frame
//             weapon   length (origin → tip), guard, pommel, grip2 (origin → where the second hand closes, toward the pommel)
//             cloth    { cape: {part, anchors [[x,y,z]…] in that part's frame, length, width (at the hem)}, tabard: {…} } — simulated by the runtime
//             dangles  [{name, mesh, part, pivot (part frame), length}] — hanging pieces swung as pendulums (mesh: fixing point at the origin, hanging −Y)
//   items   { id: {mesh, slot, …} }  weapons: length / guard / pommel / bladeLen from the grip centre; shields: grip, strap (points on the back), w, h
//   vm      first-person pieces: grip (fist centre, hand frame), axisR / axisL, armLen
// Mesh names: guardian/<part>, item/<model id>, vm/handR, vm/handL, vm/armR, vm/armL.
//
//   --only=a,b   rebuild only the meshes whose name contains one of these (e.g. --only=item/w_,vm/); every other mesh is
//                carried over byte for byte from the last export. The warden's wear bake is most of a full build.
import fs from 'node:fs';
import path from 'node:path';
import { MATS } from '../materials.js';
import { finalizePart } from '../lib/finalize.js';
import { S } from '../lib/math.js';
import { wardenRig, scaleRig, RIG_SCALE, assembleRest, restPlacement } from './rig.js';
import { Occluder, curvatureTable, soupOf } from './wear.js';
import { itemModel, gripHand, foreArm, VM_GRIP, VM_WEAR, VM_INFO, MODEL_IDS } from './items.js';
import { item3, MODEL_IDS_3 } from './arms3.js';
const ARMS3 = new Set(MODEL_IDS_3), modelOf = (id) => (ARMS3.has(id) ? item3(id) : itemModel(id));   // the homage arms (arms3.js) beside the rest
import { ITEMS } from '../../public/js/game/data.js';

const dir = new URL('../../public/assets/', import.meta.url).pathname, t0 = Date.now();
const bufs = []; let off = 0;
const push = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength); bufs.push(b); const at = off; off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { bufs.push(Buffer.alloc(pad)); off += pad; } return at; };
const meshes = {}, usedMats = new Set();
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const WARDEN_CURV = process.env.WCURV ? JSON.parse(process.env.WCURV) : { dead: 46, full: 78, spread: 0.006 };   // a tight band: a looser one put a milky frost on the rounded plates   // (for trying other wear settings on the warden)
const old = ONLY.length ? { json: JSON.parse(fs.readFileSync(path.join(dir, 'actors.json'), 'utf8')), bin: fs.readFileSync(path.join(dir, 'actors.bin')) } : null;
const keep = (name) => !!old && !!old.json.meshes[name] && !ONLY.some((k) => name.includes(k));
/** Carry a mesh over from the last export unchanged. */
function carry(name) {
  const m = old.json.meshes[name];
  const groups = m.groups.map((g) => { const o = { ...g }; for (const [f, n] of [['pos', g.nv * 12], ['nrm', g.nv * 4], ['uv', g.nv * 8], ['misc', g.nv * 4], ['idx', g.ni * (g.i16 ? 2 : 4)]]) o[f] = push(old.bin.subarray(g[f], g[f] + n)); usedMats.add(g.mat); return o; });
  meshes[name] = { ...m, groups }; return m.tris;
}

/**
 * Wear context for a set of meshes that sit together: an occluder and a curvature table over their common frame.
 * list: [[mesh, translation | null], …] (meshes already at their final size and subdivision). R: reach of the occlusion rays.
 */
function wearOf(list, R, skip = new Set(['glow_ember']), copt = {}) { const { P, n } = soupOf(list, skip); return { occ: new Occluder(P, n), curv: curvatureTable(P, n, copt), R }; }

/**
 * Finalize a Mesh (crease normals, box UVs), index it, append it to the binary. The mesh is at its final size.
 * wear: context from wearOf; off: where the mesh's origin sits in that context's frame.
 * wo (when no context is given): { R: reach of the occlusion rays, curv: options for the curvature table (spread, dead, full) } —
 * things held in the hand are worn at the scale of millimetres, not of a harness.
 */
function emit(name, mesh, wear = null, off = null, wo = {}) {
  const groups = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let tris = 0;
  if (!wear) wear = wearOf([[mesh, null]], wo.R ?? Math.max(0.004, Math.hypot(...mesh.bounds().hi.map((v, i) => v - mesh.bounds().lo[i])) * 0.12), wo.skip, wo.curv);
  const ox = off ? off[0] : 0, oy = off ? off[1] : 0, oz = off ? off[2] : 0;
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
/** A copy at its final size, subdivided so no edge is longer than L (wear needs vertices near the edges). */
const sized = (mesh, k, L) => { const m = mesh.clone(); if (k !== 1) m.transform(S(k)); if (L > 0) m.subdivide(L); return m; };
const line = (name, n) => console.log(`  ${name.padEnd(26)} ${String(n).padStart(6)} tris`);

// ── the warden: every part at its final size, then wear computed on the harness as it stands at rest
const w = wardenRig(), SC = RIG_SCALE, TESS = +(process.argv.find((a) => a.startsWith('--tess=')) || '--tess=0').slice(7); let total = 0;
console.log('guardian (scale ' + SC + (TESS ? ', edges ≤ ' + TESS + ' m' : '') + ')');
const built = {}, place = restPlacement(w);                       // place[name]: where the part's origin sits in the rest pose (kit size), or null for hand / weapon / dangles
const wardenKept = [...w.rig.parts, ...(w.rig.dangles || [])].every((p) => keep(p.mesh));
if (wardenKept) { for (const p of [...w.rig.parts, ...(w.rig.dangles || [])]) total += carry(p.mesh); console.log('  (carried over from the last export)'); }
else {
  for (const [name, mesh] of Object.entries(w.parts)) built[name] = sized(mesh, SC, TESS);
  const body = Object.keys(built).filter((n) => place[n]);
  const bodyWear = wearOf(body.map((n) => [built[n], place[n].map((v) => v * SC)]), +(process.env.WREACH || 0.25), undefined, WARDEN_CURV);
  for (const p of w.rig.parts) { const n = emit(p.mesh, built[p.name], place[p.name] ? bodyWear : null, place[p.name] ? place[p.name].map((v) => v * SC) : null); total += n; line(p.mesh, n); }
  for (const d of w.rig.dangles || []) { const n = emit(d.mesh, built[d.name]); total += n; line(d.mesh, n); }
}
console.log(`  ${'total'.padEnd(26)} ${String(total).padStart(6)} tris`);
const rig = scaleRig(w.rig, SC);

// ── items
const items = {}; let itemTris = 0;
console.log('items');
for (const it of ITEMS) {
  if (meshes['item/' + it.model]) { items[it.id] = { ...items[it.model], mesh: 'item/' + it.model }; continue; }
  if (keep('item/' + it.model)) { itemTris += carry('item/' + it.model); items[it.id] = old.json.items[it.id]; continue; }
  const q = modelOf(it.model), post = q.post || 1, n = emit('item/' + it.model, sized(q.mesh, post, 0), null, null, q.wear || {}); itemTris += n; line('item/' + it.model, n);
  const info = {}; for (const [k, v] of Object.entries(q.info || {})) info[k] = Array.isArray(v) ? v.map((x) => +x.toFixed(4)) : typeof v === 'number' ? +v.toFixed(4) : v;
  items[it.id] = { mesh: 'item/' + it.model, slot: it.slot, ...info };
}
// Models that no item of the data file wears yet (the rest of MODEL_IDS) are exported all the same, under their own name —
// and whatever a model's items are called, what the asset says about it can also be asked for by the model's name (the
// runtime does: it knows a worn thing by its model).
const SLOT = { w: 'weapon', s: 'shield', h: 'helm', a: 'armor', r: 'ring' };
for (const id of [...MODEL_IDS, ...MODEL_IDS_3]) {
  if (!meshes['item/' + id]) {
    if (keep('item/' + id)) { itemTris += carry('item/' + id); items[id] = old.json.items[id]; continue; }
    const q = modelOf(id), post = q.post || 1, n = emit('item/' + id, sized(q.mesh, post, 0), null, null, q.wear || {}); itemTris += n; line('item/' + id, n);
    const info = {}; for (const [k, v] of Object.entries(q.info || {})) info[k] = Array.isArray(v) ? v.map((x) => +x.toFixed(4)) : typeof v === 'number' ? +v.toFixed(4) : v;
    items[id] = { mesh: 'item/' + id, slot: SLOT[id[0]], ...info };
  } else if (!items[id]) { const first = ITEMS.find((it) => it.model === id); if (first && items[first.id]) items[id] = { ...items[first.id] }; }
}
console.log(`  ${'total'.padEnd(26)} ${String(itemTris).padStart(6)} tris`);

// ── first-person pieces (human scale)
console.log('first person');
for (const sd of ['R', 'L']) for (const [nm, make] of [['vm/hand' + sd, () => gripHand(sd)], ['vm/arm' + sd, () => foreArm(sd)]]) {
  if (keep(nm)) { carry(nm); continue; }
  line(nm, emit(nm, sized(make(), 1, 0), null, null, VM_WEAR));
}

const mats = {};
for (const k of usedMats) { const d = MATS[k], o = { hex: d.hex, tile: d.tile, kind: d.kind }; for (const f of ['tex', 'color', 'rough', 'emit', 'flat', 'metal', 'wear', 'wearColor']) if (d[f] !== undefined && d[f] !== null) o[f] = d[f]; mats[k] = o; }
for (const k of w.clothMats || []) { const d = MATS[k]; if (!d) throw new Error('no cloth material ' + k); mats[k] = { hex: d.hex, tile: d.tile, kind: d.kind, ...(d.tex ? { tex: d.tex } : {}), ...(d.color ? { color: d.color } : {}), ...(d.wear ? { wear: d.wear } : {}) }; }
const json = { version: Date.now(), meshes, mats, rigs: { guardian: rig }, items, vm: { grip: VM_GRIP, axisR: [-1, 0, 0], axisL: [1, 0, 0], armLen: 0.262, ...VM_INFO } };
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'actors.bin'), Buffer.concat(bufs));
fs.writeFileSync(path.join(dir, 'actors.json'), JSON.stringify(json));

// ── read it back: every offset in range, every index in range, every item of the data file present
const bin = fs.readFileSync(path.join(dir, 'actors.bin')), back = JSON.parse(fs.readFileSync(path.join(dir, 'actors.json'), 'utf8'));
let checked = 0;
for (const [name, m] of Object.entries(back.meshes)) for (const g of m.groups) {
  const idx = g.i16 ? new Uint16Array(bin.buffer, bin.byteOffset + g.idx, g.ni) : new Uint32Array(bin.buffer, bin.byteOffset + g.idx, g.ni);
  let mx = 0; for (let i = 0; i < idx.length; i++) if (idx[i] > mx) mx = idx[i];
  if (mx >= g.nv || g.pos + g.nv * 12 > bin.length || g.idx + g.ni * (g.i16 ? 2 : 4) > bin.length) throw new Error('bad group in ' + name);
  const P = new Float32Array(bin.buffer, bin.byteOffset + g.pos, g.nv * 3); for (let i = 0; i < P.length; i++) if (!Number.isFinite(P[i])) throw new Error('non-finite position in ' + name);
  checked++;
}
for (const it of ITEMS) if (!back.meshes['item/' + it.model]) throw new Error('no mesh for item ' + it.id);
for (const p of back.rigs.guardian.parts) if (!back.meshes[p.mesh]) throw new Error('no mesh for part ' + p.name);
for (const d of back.rigs.guardian.dangles || []) if (!back.meshes[d.mesh]) throw new Error('no mesh for dangle ' + d.name);
console.log(`wrote actors.bin ${(bin.length / 1e6).toFixed(2)} MB, actors.json ${(fs.statSync(path.join(dir, 'actors.json')).size / 1e3).toFixed(1)} kB — ${Object.keys(meshes).length} meshes, ${checked} groups, ${usedMats.size} materials, ${Date.now() - t0} ms`);
