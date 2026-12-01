// Rock: signed-distance fields meshed with surface nets. The crag under the citadel, the mainland headland, sea stacks.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Mesh } from '../lib/mesh.js';
import { fbm3, ridged3, fbm2, ridged2, worley2, perlin3 } from '../lib/noise.js';
import { LOWER_POLY, UPPER_POLY, SEA, UP, sdPoly, BRIDGE } from './site.js';
import { CARVE, carve, KEEP, keep } from './dungeon.js';
import { carveH, HCARVE, HCARVE_BOUNDS, caveSDF, HKEEP, hkeep } from './harbour.js';

const CACHE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'out', 'cache');
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Surface-nets mesher. f(x,y,z) < 0 inside. Returns a Mesh in material `mat`; tint byte = grassFn(x,y,z) (0..1) if given. */
export function surfaceNets(f, lo, hi, cell, mat = 'rock', grassFn = null) {
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const S = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) S[(k * ny + j) * nx + i] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const at = (i, j, k) => S[(k * ny + j) * nx + i];
  const cx = nx - 1, cy = ny - 1, cz = nz - 1, vid = new Int32Array(cx * cy * cz).fill(-1), V = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    const c = [], p = [];
    for (let q = 0; q < 8; q++) { const di = q & 1, dj = (q >> 1) & 1, dk = (q >> 2) & 1; c.push(at(i + di, j + dj, k + dk)); p.push([i + di, j + dj, k + dk]); }
    let neg = 0; for (let q = 0; q < 8; q++) if (c[q] < 0) neg++;
    if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) { if ((c[a] < 0) === (c[b] < 0)) continue; const t = c[a] / (c[a] - c[b]); sx += p[a][0] + (p[b][0] - p[a][0]) * t; sy += p[a][1] + (p[b][1] - p[a][1]) * t; sz += p[a][2] + (p[b][2] - p[a][2]) * t; n++; }
    vid[(k * cy + j) * cx + i] = V.length; V.push([lo[0] + sx / n * cell, lo[1] + sy / n * cell, lo[2] + sz / n * cell]);
  }
  const m = new Mesh(), g = m.group(), cv = (i, j, k) => V[vid[(k * cy + j) * cx + i]];
  const quad = (a, b, c, d, flip) => {
    if (!a || !b || !c || !d) return;
    const tint = grassFn ? Math.round(255 * Math.max(0, Math.min(1, grassFn((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2)))) : 0;
    if (flip) m.quad(mat, d, c, b, a, { group: g, crease: 46, tint, grid: false }); else m.quad(mat, a, b, c, d, { group: g, crease: 46, tint, grid: false });
  };
  for (let k = 1; k < cz; k++) for (let j = 1; j < cy; j++) for (let i = 0; i < cx; i++) { const s0 = at(i, j, k) < 0, s1 = at(i + 1, j, k) < 0; if (s0 !== s1) quad(cv(i, j - 1, k - 1), cv(i, j, k - 1), cv(i, j, k), cv(i, j - 1, k), !s0); }
  for (let k = 1; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 1; i < cx; i++) { const s0 = at(i, j, k) < 0, s1 = at(i, j + 1, k) < 0; if (s0 !== s1) quad(cv(i - 1, j, k - 1), cv(i - 1, j, k), cv(i, j, k), cv(i, j, k - 1), !s0); }
  for (let k = 0; k < cz; k++) for (let j = 1; j < cy; j++) for (let i = 1; i < cx; i++) { const s0 = at(i, j, k) < 0, s1 = at(i, j, k + 1) < 0; if (s0 !== s1) quad(cv(i - 1, j - 1, k), cv(i, j - 1, k), cv(i, j, k), cv(i - 1, j, k), !s0); }
  return m;
}

/** Cliff-face relief: big masses, ridges, stepped strata and vertical joints. Positive pushes the face outward. */
function cliffNoise(x, y, z, seed) {
  const big = fbm3(x * 0.028, y * 0.022, z * 0.028, { oct: 4, seed }) * 7.5;
  const mid = (ridged3(x * 0.09, y * 0.05, z * 0.09, { oct: 3, seed: seed + 5 }) - 0.5) * 3.2;
  const warp = perlin3(x * 0.03, y * 0.02, z * 0.03, seed + 9) * 2.0;
  const st = ((y + warp) / 4.2) % 1, sf = (st < 0 ? st + 1 : st), strata = (smooth(0.0, 0.16, sf) - smooth(0.78, 1.0, sf)) * 1.1 - 0.5;
  const w = worley2(x * 0.085 + warp * 0.05, z * 0.085, seed + 3), joints = -Math.max(0, 0.16 - (w.f2 - w.f1)) * 7.0;
  return big + mid + strata + joints;
}

function buildCrag() {
  const lo = [-112, SEA - 6, -112], hi = [64, UP + 1, 100];
  const col = (poly, top, x, y, z, tight) => {
    const depth = top - y, fade = smooth(0.5, 11, depth);
    const flare = 1.4 + depth * 0.2 + Math.max(0, depth - 30) * 0.16;
    // where the upper ward stands over the lower court the rock keeps behind the retaining wall
    const d = tight > 0 ? sdPoly(poly, x, z) + 1.6 * tight - (flare + cliffNoise(x, y, z, 11) * fade) * (1 - tight) : sdPoly(poly, x, z) - flare - cliffNoise(x, y, z, 11) * fade;
    return Math.max(d, y - (top - 0.7));
  };
  const f = (x, y, z) => {
    const inLower = 1 - smooth(-1.2, 0.6, sdPoly(LOWER_POLY, x, z));
    let v = Math.min(col(LOWER_POLY, 0, x, y, z, 0), col(UPPER_POLY, UP, x, y, z, y > -1.5 ? inLower : 0));
    // spur of rock carrying the bridge abutment
    const ab = Math.max(Math.abs(x) - 6.5 - (0 - y) * 0.12, z - 76 - (0 - y) * 0.1, 66 - z, y + 0.9) - cliffNoise(x, y, z, 23) * 0.5 * smooth(1, 9, -y);
    v = Math.min(v, ab);
    // the undercroft is cut out of the rock (dungeon.js): its rock skin lies behind its own masonry, never across a space
    if (x > cx0 && x < cx1 && y > cy0 && y < cy1 && z > cz0 && z < cz1) v = Math.max(v - keep(x, y, z), -carve(x, y, z));
    // and the sea stair, its chambers and the harbour's cave (harbour.js)
    if (x > HB0[0] && x < HB0[3] && y > HB0[1] && y < HB0[4] && z > HB0[2] && z < HB0[5]) v = Math.max(v - hkeep(x, y, z), -carveH(x, y, z));
    return v;
  };
  const HB0 = HCARVE_BOUNDS;
  const BX = [...CARVE, ...KEEP.map(([x, y, z, r]) => [x - r, y - r, z - r, x + r, y + r, z + r])];
  const cx0 = Math.min(...BX.map((b) => b[0])) - 2, cy0 = Math.min(...BX.map((b) => b[1])) - 2, cz0 = Math.min(...BX.map((b) => b[2])) - 2;
  const cx1 = Math.max(...BX.map((b) => b[3])) + 2, cy1 = Math.max(...BX.map((b) => b[4])) + 2, cz1 = Math.max(...BX.map((b) => b[5])) + 2;
  return surfaceNets(f, lo, hi, 1.3, 'rock', (x, y, z) => smooth(0.2, 0.55, fbm2(x * 0.04, z * 0.04, { seed: 4 }) * 0.5 + 0.5) * 0.9);
}

const Z1 = BRIDGE.z1;
/** Height of the mainland surface. */
export function landHeight(x, z) {
  const road = Math.exp(-(x * x) / 90) * smooth(Z1 - 2, Z1 + 37, z);
  const base = 0.3 + smooth(Z1 + 2, Z1 + 47, z) * 3.2 + smooth(Z1 + 22, Z1 + 132, z) * 9 + Math.max(0, x - 30) * 0.12 + Math.max(0, -x - 40) * 0.05;
  const hills = (fbm2(x * 0.012, z * 0.012, { oct: 4, seed: 31 }) * 0.5 + 0.5) * 9 * smooth(Z1 + 8, Z1 + 72, z);
  const rough = fbm2(x * 0.08, z * 0.08, { oct: 3, seed: 37 }) * 0.5 * smooth(Z1 + 4, Z1 + 22, z + Math.abs(x) * 0.6);
  // rocky knolls break the skyline away from the road
  const knoll = Math.max(0, ridged2(x * 0.045, z * 0.045, { oct: 3, seed: 61 }) - 0.6) * 15 * smooth(9, 26, Math.abs(x)) * smooth(Z1 - 4, Z1 + 10, z + Math.abs(x) * 0.35);
  return base + hills * (1 - road * 0.85) + rough * (1 - road) + knoll;
}
function buildHeadland() {
  const lo = [-170, SEA - 6, Z1 - 18], hi = [200, 34, Z1 + 152];
  const f = (x, y, z) => {
    const h = landHeight(x, z), depth = h - y;
    // the coast: a north-facing cliff just behind the bridgehead that swings south on the west side
    const coast = Z1 - 0.5 + Math.max(0, -x - 46) * 0.85 + Math.max(0, x - 70) * 0.25 + fbm2(x * 0.02, 7.7, { oct: 3, seed: 51 }) * 9 * smooth(8, 40, Math.abs(x));
    const face = (coast - z) - (1 + depth * 0.22) - cliffNoise(x, y, z, 41) * smooth(1, 12, depth) * (0.25 + 0.75 * smooth(5, 22, Math.abs(x)));
    return Math.max(face, y - h);
  };
  return surfaceNets(f, lo, hi, 2.2, 'rock', (x, y, z) => smooth(4, 16, Math.abs(x) + (z - Z1 - 2) * 0.25) * (0.75 + 0.25 * fbm2(x * 0.05, z * 0.05, { seed: 8 })));
}
function buildStacks() {
  const m = new Mesh();
  const stacks = [[-176, -30, 17, 46], [-232, 74, 13, 30], [-138, -186, 22, 60], [-290, -110, 26, 38], [150, -210, 30, 52], [-96, 232, 11, 22]];
  stacks.forEach(([cx, cz, r, h], i) => {
    const top = SEA + h;
    const f = (x, y, z) => {
      const depth = top - y, d = Math.hypot((x - cx) * (1 + 0.25 * Math.sin(i * 2.1)), z - cz) - r * (0.55 + 0.45 * smooth(0, h, depth)) - cliffNoise(x, y, z, 60 + i * 7) * 0.8 * smooth(0, 6, depth + 2);
      return Math.max(d, y - top - fbm2(x * 0.08, z * 0.08, { seed: i }) * 3);
    };
    m.add(surfaceNets(f, [cx - r * 2.2, SEA - 5, cz - r * 2.2], [cx + r * 2.2, top + 5, cz + r * 2.2], 2.0, 'rock', () => 0.35));
  });
  return m;
}
/** Far ridges on the mainland horizon: simple noisy walls that the haze turns into silhouettes. */
function buildFar() {
  const m = new Mesh();
  const ridge = (pts, h, seed) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], n = 14;
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n, x0 = a[0] + (b[0] - a[0]) * t0, z0 = a[1] + (b[1] - a[1]) * t0, x1 = a[0] + (b[0] - a[0]) * t1, z1 = a[1] + (b[1] - a[1]) * t1;
        const h0 = h * (0.45 + 0.75 * (fbm2(x0 * 0.004 + seed, z0 * 0.004, { oct: 4, seed }) * 0.5 + 0.5)), h1 = h * (0.45 + 0.75 * (fbm2(x1 * 0.004 + seed, z1 * 0.004, { oct: 4, seed }) * 0.5 + 0.5));
        const g = m.group();
        m.quad('rock_far', [x0, SEA - 4, z0], [x1, SEA - 4, z1], [x1, SEA + h1, z1], [x0, SEA + h0, z0], { group: g, noCollide: true, noShadow: true, noBake: true, tint: 120, grid: false });
        m.quad('rock_far', [x1, SEA - 4, z1], [x0, SEA - 4, z0], [x0, SEA + h0, z0], [x1, SEA + h1, z1], { group: g, noCollide: true, noShadow: true, noBake: true, tint: 120, grid: false });
      }
    }
  };
  ridge([[230, 150], [420, 60], [560, -120], [640, -360], [600, -620]], 150, 3);
  ridge([[380, 330], [640, 180], [820, -80], [900, -420]], 230, 9);
  ridge([[-170, 330], [-360, 420], [-640, 460]], 120, 5);
  return m;
}

function cached(name, version, build) {
  const key = crypto.createHash('sha1').update(name + JSON.stringify(version) + fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex').slice(0, 12);
  const file = path.join(CACHE, `${name}-${key}.bin`);
  if (fs.existsSync(file)) {
    const buf = fs.readFileSync(file), n = buf.readUInt32LE(0), m = new Mesh(), p = m.part('rock');
    p.grow(n); p.n = n;
    p.P.set(new Float32Array(buf.buffer.slice(buf.byteOffset + 4, buf.byteOffset + 4 + n * 36))); p.K.set(new Uint8Array(buf.buffer.slice(buf.byteOffset + 4 + n * 36, buf.byteOffset + 4 + n * 37)));
    p.F.set(new Uint8Array(buf.buffer.slice(buf.byteOffset + 4 + n * 37, buf.byteOffset + 4 + n * 38)));
    p.G.fill(1); p.C.fill(46); m.gseq = 1;
    return m;
  }
  const m = build(), p = m.part('rock');
  fs.mkdirSync(CACHE, { recursive: true });
  const head = Buffer.alloc(4); head.writeUInt32LE(p.n);
  fs.writeFileSync(file, Buffer.concat([head, Buffer.from(p.P.buffer, 0, p.n * 36), Buffer.from(p.K.buffer, 0, p.n), Buffer.from(p.F.buffer, 0, p.n)]));
  return m;
}

export function terrain() {
  const m = new Mesh();
  m.add(cached('crag', [LOWER_POLY, UPPER_POLY, BRIDGE, CARVE, KEEP, HCARVE, HKEEP, caveSDF.toString()], buildCrag));
  m.add(cached('headland', [BRIDGE], buildHeadland));
  m.add(cached('stacks', 1, buildStacks));
  return m;
}
