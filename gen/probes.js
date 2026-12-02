// Ambient probes for things that move (the warden, the pilgrim's own sword and shield): at points along the walk and
// over the duelling ground, the three baked light channels are gathered for six directions (an "ambient cube").
//   node gen/probes.js [--samples=192] [--threads=N]      → public/assets/probes.json      (does not touch the world files)
//   --out=dir: write dir/probes.json instead (a dry run, to look at a draft)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepare } from './lib/export.js';
import { buildWorld } from './level/world.js';
import { bake } from './bake/bake.js';
import { BRIDGE } from './level/site.js';
import { PROBES as UNDER } from './level/dungeon.js';
import { WALK_PROBES } from './level/walls.js';
import { ARENA_PROBES } from './level/east.js';
import { HPROBES } from './level/harbour.js';
import { PG_PROBES } from './level/arena.js';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const root = path.dirname(fileURLToPath(import.meta.url)), t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
const { mesh, meta } = buildWorld(args);
const prep = prepare(mesh, () => {});
log('world ready:', prep.tris, 'triangles');

const pts = [], near = (p) => pts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 1.6), put = (p) => { if (!near(p)) pts.push(p); };
// the duelling ground: the bridgehead and the first stretch of the bridge, at the height of a man's chest and of the warden's
const Z1 = BRIDGE.z1;
for (let x = -12; x <= 12; x += 3) for (let z = Z1 - 1; z <= Z1 + 13; z += 3.5) put([x, 1.5, z]);
for (let x = -6; x <= 6; x += 4) for (let z = Z1 + 1; z <= Z1 + 11; z += 5) put([x, 2.9, z]);
for (let z = Z1 - 4; z >= 74; z -= 5) for (const x of [-2.6, 2.6]) put([x, 1.5, z]);
// the whole walk, every few metres (tour points are eye positions)
const tour = meta.tour;
for (let i = 0; i + 1 < tour.length; i++) {
  const a = tour[i], b = tour[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(d / 3.5));
  for (let k = 0; k <= n; k++) { const t = k / n; put([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 0.25, a[2] + (b[2] - a[2]) * t]); }
}
// the walls: along the middle of each wall-walk and up the two stairs, at chest height
const along = (line, h, step) => { for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1], d = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(d / step)); for (let k = 0; k <= n; k++) { const t = k / n; put([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + h, a[2] + (b[2] - a[2]) * t]); } } };
for (const l of WALK_PROBES) along(l, 1.5, 3.5);
// under the citadel: a grid every 3.3 m through every space at floor + 1.5 (and + 2.9 in the cistern and the crypt), and
// along the stairs and passages
const avoid = (x, z) => UNDER.avoid.some(([ax, az, r]) => Math.hypot(x - ax, z - az) < r);
for (const [x0, z0, x1, z1, y, high] of UNDER.rects) {
  const nx = Math.max(1, Math.round((x1 - x0) / 3.3)), nz = Math.max(1, Math.round((z1 - z0) / 3.3));
  for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * k / nz; if (avoid(x, z)) continue; put([x, y + 1.5, z]); if (high) put([x, y + 2.9, z]); }
}
for (const l of UNDER.lines) along(l, 1.5, 3.0);
// the east terrace's circle
for (const p of ARENA_PROBES) put(p);
// the sea stair, its chambers and the harbour in the sea cave
for (const p of HPROBES) put(p);
// the floor of the Proving Ground, the daily challenge's arena on its sea stack
for (const p of PG_PROBES) put(p);
log(pts.length, 'probes');
const r = await bake(prep, { ...meta, samples: args.samples ? +args.samples : 192, threads: args.threads ? +args.threads : undefined, anchors: mesh.anchors, probes: pts, probesOnly: true, log });
const file = args.out ? path.join(path.resolve(String(args.out)), 'probes.json') : path.join(root, '..', 'public', 'assets', 'probes.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ probes: r.probes }));
log('wrote', file, (fs.statSync(file).size / 1024).toFixed(0), 'kB');
