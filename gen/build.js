// Build the world: node gen/build.js [--scene=test] [--nobake] [--draft] [--samples=N] [--threads=N] [--nopack]
// (the bake uses 8 worker threads unless told otherwise; on a machine someone is using, bake niced with fewer:
//  nice -n 15 node gen/build.js --threads=4)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepare, writeWorld } from './lib/export.js';
import { ATMOS } from './bake/atmos.js';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const root = path.dirname(fileURLToPath(import.meta.url));
const out = args.out ? path.resolve(String(args.out)) : path.join(root, '..', 'public', 'assets');   // --out=dir: write elsewhere (a dry run)
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);

const mod = await import(args.scene === 'test' ? './level/test-scene.js' : './level/world.js');
const { mesh, meta } = mod.buildWorld(args);
log('built', mesh.triCount, 'triangles,', mesh.anchors.length, 'anchors');
const prep = prepare(mesh, console.log);
log('finalized', prep.tris, 'triangles,', prep.nv, 'bake vertices');
let light = null;
if (!args.nobake) {
  const { bake } = await import('./bake/bake.js');
  light = await bake(prep, { ...meta, draft: !!args.draft, samples: args.samples ? +args.samples : undefined, threads: args.threads ? +args.threads : undefined, anchors: mesh.anchors, log });
}
const keep = new Set(['fire', 'candle', 'lamp', 'banner', 'canopy']);
const r = writeWorld(out, prep, light, { ...meta, anchors: mesh.anchors.filter((a) => keep.has(a.type)).map((a) => ({ type: a.type, p: a.p.map((v) => +v.toFixed(3)), s: +(a.s || 1).toFixed(3) })), atmos: ATMOS });
log(`wrote ${r.chunks} chunks, ${r.verts} vertices, ${(r.bytes / 1e6).toFixed(1)} MB, ${r.colTris} collision triangles`);
// the compact copies the page reads (public/assets/pack/, tools/pack.js) — not for a dry run elsewhere (--out), nor with --nopack
if (!args.out && !args.nopack) {
  const { spawnSync } = await import('node:child_process');
  const p = spawnSync(process.execPath, [path.join(root, '..', 'tools', 'pack.js'), '--only=world,collide'], { stdio: 'inherit' });
  if (p.status !== 0) console.warn('pack step failed: the page reads world.bin and collide.bin until node tools/pack.js succeeds');
}
