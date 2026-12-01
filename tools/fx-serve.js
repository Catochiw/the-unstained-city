// A second static server (PORT env or 8791) for working on effects while the fight's own code is being rewritten:
// the scripts frozen in out/fx/snap/js are served from there, everything else (the effect modules, assets) from public/.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), pub = path.join(root, 'public'), nm = fs.existsSync(path.join(root, 'node_modules')) ? path.join(root, 'node_modules') : path.join(root, '..', 'node_modules'), snap = path.join(root, 'out', 'fx', 'snap');
const PORT = +process.env.PORT || 8791;
// what is NOT frozen: the modules this work changes (and anything new, which the snapshot does not have)
const LIVE = process.env.ALL_FROZEN ? new Set() : new Set(['/js/game/sparks.js', '/js/game/trail.js', '/js/post.js', '/js/materials.js', '/js/shadows.js', '/js/main.js', '/js/game/icons.js']);   // ALL_FROZEN=1: the build exactly as it was when the snapshot was taken (the "before")
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
http.createServer((req, res) => {
  let u; try { u = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (u === '/') u = '/index.html';
  let base = pub, rel = u;
  if (u.startsWith('/vendor/three/')) { base = path.join(nm, 'three'); rel = u.slice(13); }
  else if (u.startsWith('/vendor/three-mesh-bvh/')) { base = path.join(nm, 'three-mesh-bvh'); rel = u.slice(22); }
  else if (u.startsWith('/js/') && !LIVE.has(u) && fs.existsSync(path.join(snap, u))) base = snap;
  const file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base)) { res.writeHead(403).end(); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
}).listen(PORT, () => console.log(`fx snapshot server → http://localhost:${PORT}`));
