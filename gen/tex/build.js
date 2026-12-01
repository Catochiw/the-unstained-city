// node gen/tex/build.js [name ...]   — no names = everything. One worker per material.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// name → [module, export]
export const REG = {
  ashlar: ['./stone.js', 'ashlar'], trim: ['./stone.js', 'trim'], flag: ['./stone.js', 'flag'], cobble: ['./stone.js', 'cobble'], step: ['./stone.js', 'step'], rubble: ['./stone.js', 'rubble'], plaster: ['./stone.js', 'plaster'], rock: ['./stone.js', 'rock'],
  slate: ['./hard.js', 'slate'], lead: ['./hard.js', 'lead'], iron: ['./hard.js', 'iron'], bronze: ['./hard.js', 'bronze'], gold: ['./hard.js', 'gold'], steel: ['./hard.js', 'steel'],
  oak: ['./hard.js', 'oak'], oak_pale: ['./hard.js', 'oak_pale'],
  cloak: ['./wardencloth.js', 'cloak'], tabard: ['./wardencloth.js', 'tabard'],
  gearsteel: ['./gear.js', 'gearsteel'], bladesteel: ['./gear.js', 'bladesteel'], gearbrass: ['./gear.js', 'gearbrass'], gearleather: ['./gear.js', 'gearleather'], shieldwood: ['./gear.js', 'shieldwood'], gearpaint: ['./gear.js', 'gearpaint'],
  cloth_red: ['./cloth.js', 'cloth_red'], cloth_blue: ['./cloth.js', 'cloth_blue'], carpet: ['./cloth.js', 'carpet'],
  glass: ['./glass.js', 'glass'], stained: ['./glass.js', 'stained'], stained_rose: ['./glass.js', 'stained_rose'],
  grass: ['./ground.js', 'grass'], dirt: ['./ground.js', 'dirt'], bark: ['./ground.js', 'bark'], rope: ['./ground.js', 'rope'], hay: ['./ground.js', 'hay'], wax: ['./ground.js', 'wax'], ember: ['./ground.js', 'ember'],
  helpers: ['./ground.js', 'helpers'],
  marble_w: ['./stone.js', 'marble_w'], marble_d: ['./stone.js', 'marble_d'], marble_chk: ['./stone.js', 'marble_chk'],
};

if (!isMainThread) {
  const [mod, fn] = REG[workerData.name];
  const t0 = Date.now();
  const m = await import(mod);
  const meta = await m[fn]();
  parentPort.postMessage({ name: workerData.name, meta, ms: Date.now() - t0 });
} else {
  const { TEX } = await import('./finish.js');
  const want = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const names = want.length ? want : Object.keys(REG);
  for (const n of names) if (!REG[n]) { console.error('unknown texture:', n); process.exit(1); }
  const queue = names.slice(), results = {}, max = Math.max(1, Math.min(os.cpus().length - 2, 6));
  const t0 = Date.now();
  await new Promise((done) => {
    let running = 0;
    const next = () => {
      if (!queue.length && !running) return done();
      while (running < max && queue.length) {
        const name = queue.shift(); running++;
        const w = new Worker(fileURLToPath(import.meta.url), { workerData: { name } });
        w.on('message', (r) => { results[r.name] = r.meta; console.log(`${r.name.padEnd(13)} ${String(r.meta.w).padStart(4)}×${String(r.meta.h).padEnd(4)} mean ${r.meta.mean} rough ${r.meta.roughMean}  ${(r.ms / 1000).toFixed(1)}s`); });
        w.on('error', (e) => { console.error(`${name}: FAILED`, e); process.exitCode = 1; });
        w.on('exit', () => { running--; next(); });
      }
    };
    next();
  });
  const mf = path.join(TEX, 'manifest.json');
  let all = {}; try { all = JSON.parse(fs.readFileSync(mf, 'utf8')); } catch { /* first run */ }
  Object.assign(all, results);
  fs.mkdirSync(TEX, { recursive: true });
  fs.writeFileSync(mf, JSON.stringify(Object.fromEntries(Object.entries(all).sort()), null, 1));
  console.log(`done ${names.length} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
