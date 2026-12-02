// The order tools/pack.js packs the world's chunks in, so that a first visit can start on the first part alone: what is
// seen from where the pilgrim starts (info.spawn — the title screen looks at the city from there too) and what is walked
// around it, then outward. What is seen is found by casting rays from the eye into every direction against the chunks
// themselves (three-mesh-bvh, as the game uses for its floors): a chunk counts by how much of the view it covers.
// The daily challenge's arena (world.json `arena`, gen/level/arena.js) is a part of its own, packed right after the first:
// a daily link loads the two together (world.js loadWorld, option arena), a story visit only the first, the arena's part
// coming later in the background in the turn its distance from the start gives it (arenaTurn).
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

/**
 * info, buf: world.json and world.bin. bytes[ci]: about how many bytes a chunk packs to. o: { near (m), budget0, budget (bytes) }
 * → { parts: [[chunk index…] …] (the first is the start part), arena: the arena's part (1) or −1, arenaTurn: the part before
 * which a story visit should take the arena's in the background, eye, stats }
 */
export function planWorld(info, buf, bytes, o = {}, log = () => {}) {
  const NEAR = o.near ?? 30, B0 = o.budget0 ?? 7e6, B = o.budget ?? 6e6, n = info.chunks.length;
  const sp = info.spawn || [0, 2, 12, 0, 0], eye = new THREE.Vector3(sp[0], sp[1] + 1.68, sp[2]);
  const yaw = (sp[3] || 0) * Math.PI / 180, pitch = (sp[4] || 0) * Math.PI / 180;
  // distance from the eye to each chunk's box
  const dist = info.chunks.map((c) => Math.hypot(...[0, 1, 2].map((k) => Math.max(c.lo[k] - eye.getComponent(k), 0, eye.getComponent(k) - c.hi[k]))));
  // what is seen from the eye: one geometry of every chunk, rays over the whole sphere
  const t0 = Date.now(); let nv = 0, ni = 0; for (const c of info.chunks) { nv += c.nv; ni += c.ni; }
  const P = new Float32Array(nv * 3), I = new Uint32Array(ni), vStart = new Uint32Array(n + 1); let v = 0, k = 0;
  info.chunks.forEach((c, ci) => {
    vStart[ci] = v; P.set(new Float32Array(buf, c.pos, c.nv * 3), v * 3);
    const src = c.i16 ? new Uint16Array(buf, c.idx, c.ni) : new Uint32Array(buf, c.idx, c.ni);
    for (let i = 0; i < c.ni; i++) I[k + i] = src[i] + v;
    v += c.nv; k += c.ni;
  });
  vStart[n] = v;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
  const bvh = new MeshBVH(g, { maxLeafTris: 10, maxDepth: 64 });
  const chunkOf = (vi) => { let a = 0, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (vStart[m] <= vi) a = m; else b = m - 1; } return a; };
  const W = o.w || 1440, H = o.h || 720, seen = new Float64Array(n), view = new Float64Array(n), ray = new THREE.Ray(eye.clone(), new THREE.Vector3());
  // the title screen's view: 60° high, 16:9, with a little room for its slow sway
  const f = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), u = new THREE.Vector3().crossVectors(r, f);
  const tv = Math.tan(32 * Math.PI / 180), th = tv * 16 / 9 + 0.1;
  let viewAll = 0;
  for (let y = 0; y < H; y++) {
    const lat = (0.5 - (y + 0.5) / H) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let x = 0; x < W; x++) {
      const lon = ((x + 0.5) / W) * 2 * Math.PI, d = ray.direction.set(cl * Math.sin(lon), sl, cl * Math.cos(lon));
      const z = d.dot(f), inView = z > 0 && Math.abs(d.dot(r) / z) < th && Math.abs(d.dot(u) / z) < tv; if (inView) viewAll += cl;
      const hit = bvh.raycastFirst(ray, THREE.DoubleSide); if (!hit) continue;
      const ci = chunkOf(I[hit.faceIndex * 3]); seen[ci] += cl; if (inView) view[ci] += cl;
    }
  }
  log(`plan: rays from the start (${eye.toArray().map((x) => x.toFixed(1)).join(', ')}) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // the start part: everything within reach of the start, then what covers most of the title view for its bytes, then
  // what is seen in any other direction from there, while the budget lasts
  // the arena of the daily challenge: everything within its reach is kept for a part of its own, never the start's
  const ar = info.arena, inArena = new Uint8Array(n);
  if (ar && ar.at) info.chunks.forEach((c, ci) => { const d = Math.hypot(...[0, 1, 2].map((k) => Math.max(c.lo[k] - ar.at[k], 0, ar.at[k] - c.hi[k]))); if (d <= (ar.r ?? 30)) inArena[ci] = 1; });
  const inStart = new Uint8Array(n); let start = 0;
  const take = (ci) => { if (!inStart[ci]) { inStart[ci] = 1; start += bytes[ci]; } };
  for (let ci = 0; ci < n; ci++) if (dist[ci] <= NEAR && !inArena[ci]) take(ci);
  const byView = [...Array(n).keys()].filter((ci) => view[ci] > 0 && !inStart[ci] && !inArena[ci]).sort((a, b) => view[b] / bytes[b] - view[a] / bytes[a]);
  for (const ci of byView) { if (start + bytes[ci] > B0) continue; take(ci); }
  const bySeen = [...Array(n).keys()].filter((ci) => seen[ci] > 0 && !inStart[ci] && !inArena[ci]).sort((a, b) => seen[b] / bytes[b] - seen[a] / bytes[a]);
  for (const ci of bySeen) { if (start + bytes[ci] > B0) continue; take(ci); }
  // then outward: nearest first, what is seen from the start counting as half as far
  const key = (ci) => dist[ci] * (seen[ci] > 0 ? 0.5 : 1);
  const startList = [...Array(n).keys()].filter((ci) => inStart[ci]).sort((a, b) => key(a) - key(b));
  const arenaList = [...Array(n).keys()].filter((ci) => inArena[ci]).sort((a, b) => key(a) - key(b));
  const rest = [...Array(n).keys()].filter((ci) => !inStart[ci] && !inArena[ci]).sort((a, b) => key(a) - key(b));
  const parts = [startList]; let cur = [], acc = 0;
  if (arenaList.length) parts.push(arenaList);                                  // (second: a daily link takes it with the first)
  for (const ci of rest) { cur.push(ci); acc += bytes[ci]; if (acc >= B) { parts.push(cur); cur = []; acc = 0; } }
  if (cur.length) parts.push(cur);
  // a story visit takes the arena's part in the background where the outward order would have put it: before the first
  // part that reaches as far out as the arena's nearest chunk
  let arenaTurn = parts.length;
  if (arenaList.length) { const k0 = Math.min(...arenaList.map(key)); for (let j = 2; j < parts.length; j++) if (Math.max(...parts[j].map(key)) >= k0) { arenaTurn = j; break; } }
  const sum = (list, w) => list.reduce((s, ci) => s + w[ci], 0), seenAll = sum([...Array(n).keys()], seen);
  const stats = { startBytes: start, arenaBytes: sum(arenaList, bytes), arenaChunks: arenaList.length, arenaTurn, startChunks: startList.length, titleCovered: +(sum(startList, view) / Math.max(1e-9, sum([...Array(n).keys()], view))).toFixed(3), seenCovered: +(sum(startList, seen) / seenAll).toFixed(3), skyInView: +(1 - sum([...Array(n).keys()], view) / viewAll).toFixed(3), seenChunks: [...seen].filter((x) => x > 0).length };
  return { parts, arena: arenaList.length ? 1 : -1, arenaTurn, eye: eye.toArray(), dist, seen, view, stats };
}
