// The --site step of tools/pack.js: a folder holding exactly what a static web host needs to serve the game — nothing is
// uploaded anywhere; what to do with the folder is the owner's choice.
//   node tools/pack.js --site=out/site        (run node tools/pack.js, and the --tex step, first: it refuses stale packs)
// In it: index.html (its import map pointed at ./vendor/, so the folder works at any address, also below a sub-path),
// style.css, js/, the two libraries under vendor/, the small .json files the page reads, and assets/pack/ (every file its
// index.json lists, both texture sizes). The big originals (world.bin, collide.bin, the .bin of every set, the .png
// textures) are left out wherever a packed copy stands in for them; any that has none is copied as it is.
import fs from 'node:fs';
import path from 'node:path';

export async function buildSite(idx, { root, A, OUT, dir, log }) {
  const pub = path.join(root, 'public'), nm = fs.existsSync(path.join(root, 'node_modules')) ? path.join(root, 'node_modules') : path.join(root, '..', 'node_modules');
  const fresh = (e) => {
    if (!e || !e.from) return false;
    const st = e.from.map(([rel]) => { try { return fs.statSync(path.join(A, rel)); } catch { return null; } });
    if (st.some((s) => !s)) return true;      // (an original is not here — a copy without the bake's big files, as on GitHub: the pack is the copy)
    return e.from.every(([, size, mt], i) => st[i].size === size && Math.round(st[i].mtimeMs) === mt);
  };
  const stale = [];
  if (!fresh(idx.world)) stale.push('world'); if (!fresh(idx.collide)) stale.push('collide');
  for (const [k, e] of Object.entries(idx.sets || {})) if (!fresh(e)) stale.push(k);
  for (const [k, e] of Object.entries(idx.tex || {})) if (!fresh(e)) stale.push('tex/' + k);
  if (stale.length) throw new Error(`these were rebuilt since they were packed: ${stale.join(', ')} — run node tools/pack.js (and the --tex step) first`);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true });
  let files = 0, bytes = 0, biggest = ['', 0];
  const put = (rel, src, data) => {
    const out = path.join(dir, rel); fs.mkdirSync(path.dirname(out), { recursive: true });
    if (data !== undefined) fs.writeFileSync(out, data); else fs.copyFileSync(src, out);
    const n = fs.statSync(out).size; files++; bytes += n; if (n > biggest[1]) biggest = [rel, n];
  };
  // the page: the import map goes to ./vendor/ (the minified three.js: the same build)
  const html = fs.readFileSync(path.join(pub, 'index.html'), 'utf8')
    .replace('"/vendor/three/build/three.module.js"', '"./vendor/three/build/three.module.min.js"')
    .replace('"/vendor/three/examples/jsm/"', '"./vendor/three/examples/jsm/"')
    .replace('"/vendor/three-mesh-bvh/build/index.module.js"', '"./vendor/three-mesh-bvh/build/index.module.js"');
  if (/"\/vendor\//.test(html)) throw new Error('index.html: an import map entry this step does not know');
  put('index.html', null, html);
  put('style.css', path.join(pub, 'style.css'));
  if (fs.existsSync(path.join(pub, 'og.jpg'))) put('og.jpg', path.join(pub, 'og.jpg'));      // (the picture a shared link shows)
  // a missing file answers 404, not the page (Cloudflare Pages serves index.html for any unknown address when there is no 404.html)
  put('404.html', null, '<!doctype html><meta charset="utf-8"><title>无垢城 · 404</title><body style="background:#0b0a09;color:#d8c597;font:16px Georgia,serif;display:grid;place-items:center;height:100vh;margin:0"><p>这里什么也没有 · Nothing here — <a style="color:#f0dfb0" href="./">回到无垢城 · back to the city</a></p>');
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of walk(path.join(pub, 'js'))) if (/\.(js|css)$/.test(f)) put(path.relative(pub, f), f);
  put('vendor/three/build/three.module.min.js', path.join(nm, 'three', 'build', 'three.module.min.js'));
  put('vendor/three/LICENSE', path.join(nm, 'three', 'LICENSE'));
  put('vendor/three-mesh-bvh/build/index.module.js', path.join(nm, 'three-mesh-bvh', 'build', 'index.module.js'));
  put('vendor/three-mesh-bvh/LICENSE', path.join(nm, 'three-mesh-bvh', 'LICENSE'));
  // the assets: small .json read as they are; every .bin and .png only if no packed copy stands in for it
  const packed = new Set(['world.bin', 'collide.bin', ...Object.keys(idx.sets || {}).map((k) => k + '.bin'), ...Object.keys(idx.tex || {}).map((k) => 'tex/' + k)]);
  const textureNeeded = (rel) => /^tex\/.*\.png$/.test(rel) && !/_h\.png$/.test(rel);      // (height maps: only the generator reads them)
  for (const f of walk(A)) {
    const rel = path.relative(A, f).split(path.sep).join('/');
    if (rel.startsWith('pack/')) continue;
    if (rel.endsWith('.json') || (rel.startsWith('sfx/') && !rel.endsWith('.json'))) { put('assets/' + rel, f); continue; }
    if ((rel.endsWith('.bin') || textureNeeded(rel)) && !packed.has(rel)) { put('assets/' + rel, f); log(`site: no packed copy of ${rel} — copied as it is`); }
  }
  put('assets/pack/index.json', path.join(OUT, 'index.json'));
  const listed = [...(idx.world ? idx.world.parts : []), idx.collide, ...Object.values(idx.sets || {}), ...Object.values(idx.tex || {}).flatMap((t) => [...t.f, ...(t.l || [])])].filter(Boolean);
  for (const e of listed) put('assets/pack/' + e.file, path.join(OUT, e.file));
  log(`site: ${files} files, ${(bytes / 1e6).toFixed(1)} MB in ${dir} — the largest ${biggest[0]} (${(biggest[1] / 1e6).toFixed(1)} MB)`);
  if (biggest[1] > 25 * 1024 * 1024) log('site: WARNING — a file over 25 MiB: some hosts refuse those');
}
