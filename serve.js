// Static server for the citadel build. PORT env or 8790.
// The page reads the compact assets (public/assets/pack/, made by tools/pack.js) where pack/index.json lists them. An entry
// whose source has been rebuilt since it was packed (a new bake, a foe re-exported, a texture regenerated) is left out of
// the index served here, so that the page reads that source itself until tools/pack.js is run again.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const pub = path.join(root, 'public'), nm = fs.existsSync(path.join(root, 'node_modules')) ? path.join(root, 'node_modules') : path.join(root, '..', 'node_modules');      // (its own after npm install, else the folder above it)
const PORT = +process.env.PORT || 8790;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.bin': 'application/octet-stream', '.gz': 'application/octet-stream', '.svg': 'image/svg+xml', '.map': 'application/json' };
const packIndex = path.join(pub, 'assets', 'pack', 'index.json'), warned = new Set();

/** pack/index.json without the entries whose sources changed since they were packed (each entry lists them: [file, size, mtime]).
 * A source that is not here at all — a copy of the project without the bake's big originals, as on GitHub — leaves the packed
 * copy as the one to read. */
function freshIndex() {
  const idx = JSON.parse(fs.readFileSync(packIndex, 'utf8'));
  const fresh = (e) => {
    if (!e || !e.from) return true;
    const st = e.from.map(([rel]) => { try { return fs.statSync(path.join(pub, 'assets', rel)); } catch { return null; } });
    if (st.some((s) => !s)) return true;      // (an original is not here: a copy without the bake's big files, where every date is the day it was copied)
    return e.from.every(([, size, mt], i) => st[i].size === size && Math.round(st[i].mtimeMs) === mt);
  };
  const drop = (what) => { if (!warned.has(what)) { warned.add(what); console.warn(`pack: ${what} has been rebuilt since it was packed — the page reads the original (run node tools/pack.js${what.startsWith('tex') ? ' --tex inside tools/session.sh' : ''})`); } };
  if (idx.world && !fresh(idx.world)) { drop('world'); delete idx.world; }
  if (idx.collide && !fresh(idx.collide)) { drop('collide'); delete idx.collide; }
  for (const k of Object.keys(idx.sets || {})) if (!fresh(idx.sets[k])) { drop(k); delete idx.sets[k]; }
  for (const k of Object.keys(idx.tex || {})) if (!fresh(idx.tex[k])) { drop('tex/' + k); delete idx.tex[k]; }
  return Buffer.from(JSON.stringify(idx));
}

http.createServer((req, res) => {
  let u;
  try { u = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (u === '/') u = '/index.html';
  let base = pub, rel = u;
  if (u.startsWith('/vendor/three/')) { base = path.join(nm, 'three'); rel = u.slice(13); }
  else if (u.startsWith('/vendor/three-mesh-bvh/')) { base = path.join(nm, 'three-mesh-bvh'); rel = u.slice(22); }
  const file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base)) { res.writeHead(403).end(); return; }
  if (file === packIndex) {
    let body; try { body = freshIndex(); } catch { res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); return; }
    res.writeHead(200, { 'content-type': 'application/json', 'content-length': body.length, 'cache-control': 'no-store' }).end(body); return;
  }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); return; }
    // (.gz: the packed assets, unzipped by the page itself — sent as they are, never with Content-Encoding)
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
}).listen(PORT, () => console.log(`citadel → http://localhost:${PORT}`));
