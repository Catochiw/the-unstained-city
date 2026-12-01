// node gen/actors/preview.js [weapons|shields|helms|armours|rings|vm|warden|all]  → out/actors/*.png
// Offline contact sheets of the actor meshes (back faces show magenta).
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Mesh } from '../lib/mesh.js';
import { preview, orbit } from '../lib/raster.js';
import { T, S, RX, RY, RZ, X, PI } from '../lib/math.js';
import * as IT from './items.js';
import { wardenRig, assembleRest } from './rig.js';

const out = (n) => new URL(`../../out/actors/${n}.png`, import.meta.url).pathname;
const what = process.argv[2] || 'all', only = process.argv[3] || null, t0 = Date.now();
const colors = { gauntsteel: [0.46, 0.47, 0.5], gauntbrass: [0.6, 0.43, 0.18], gauntleather: [0.13, 0.08, 0.05], blade_worn: [0.5, 0.51, 0.54], blade_river: [0.4, 0.42, 0.45], blade_bright: [0.7, 0.7, 0.7], blade_rime: [0.55, 0.62, 0.72], blade_ember: [0.14, 0.12, 0.12],
  blade_black: [0.03, 0.03, 0.04], blade_fuller: [0.03, 0.03, 0.035], ember_vein: [2.0, 0.5, 0.1], hiltiron: [0.09, 0.09, 0.1], hiltblack: [0.03, 0.03, 0.035], hiltsilver: [0.7, 0.7, 0.68], hiltgold: [0.78, 0.56, 0.2], gripwire: [0.3, 0.3, 0.32], gripwire_gold: [0.7, 0.52, 0.2],
  grip_brown: [0.14, 0.08, 0.05], grip_black: [0.03, 0.028, 0.027], grip_pale: [0.55, 0.53, 0.5], shieldoak: [0.22, 0.17, 0.12], shieldhide: [0.5, 0.42, 0.3], shieldhide_red: [0.16, 0.04, 0.035], shieldpad: [0.2, 0.13, 0.08], paint_bone: [0.62, 0.57, 0.46], paint_red: [0.42, 0.07, 0.05], rimeplate: [0.6, 0.66, 0.74], dark: [0.012, 0.012, 0.014], glow_ember: [2.2, 0.6, 0.12], gold: [0.82, 0.6, 0.2], bronze: [0.45, 0.31, 0.15], steel: [0.52, 0.53, 0.55], silver: [0.72, 0.72, 0.7], iron: [0.07, 0.07, 0.08],
  wardsteel: [0.105, 0.11, 0.125], wardgold: [0.5, 0.36, 0.13], wardiron: [0.045, 0.045, 0.05], wardblade: [0.34, 0.35, 0.37], mail: [0.16, 0.16, 0.17], wardmail: [0.07, 0.07, 0.08], cloak: [0.2, 0.035, 0.04], tabard: [0.24, 0.04, 0.045] };
const sheet = (name, m, cams, o = {}) => { const r = preview(out(name), m, cams, { w: 420, h: 560, ss: 2, cols: 4, colors, ...o }); console.log(name.padEnd(22), String(r.tris).padStart(7), 'tris', Date.now() - t0, 'ms'); };
const look = (eye, target, fov = 30) => ({ eye, target, fov });
const want = (k) => what === 'all' || what === k;
/** Lay several meshes side by side along X; returns {mesh, xs}. */
function row(list, dx) { const m = new Mesh(), xs = []; list.forEach((q, i) => { const x = (i - (list.length - 1) / 2) * dx; xs.push(x); m.add(q, T(x, 0, 0)); }); return { mesh: m, xs }; }
const ids = (prefix) => IT.MODEL_IDS.filter((id) => id.startsWith(prefix) && (!only || id === only));

if (want('weapons')) {
  const W = ids('w_').map((id) => IT.weapon(id)), r = row(W.map((w) => w.mesh), 0.34), n = W.length;
  console.log(ids('w_').map((id, i) => `${id}: ${W[i].mesh.triCount} tris, length ${W[i].info.length}, pommel ${W[i].info.pommel}`).join('\n'));
  sheet('weapons', r.mesh, [{ eye: [0, 0.38, 6], target: [0, 0.38, 0], ortho: 1.26 }, { eye: [3.2, 0.9, 5], target: [0, 0.38, 0], ortho: 1.26 }, { eye: [0, 0.38, -6], target: [0, 0.38, 0], ortho: 1.26 }], { w: Math.round(760 * 0.34 * Math.max(2, n) / 1.2), h: 760, cols: 1 });
  sheet('weapons-hilts', r.mesh, r.xs.flatMap((x) => [look([x + 0.02, 0.06, 0.62], [x, 0.03, 0], 26), look([x + 0.36, 0.22, 0.42], [x, 0.03, 0], 26)]), { w: 420, h: 420, cols: 4 });
  const g = IT.greatSword();
  console.log('greatSword', g.mesh.triCount, 'tris', JSON.stringify(g.info));
  sheet('greatsword', g.mesh, [{ eye: [0, 0.55, 6], target: [0, 0.55, 0], ortho: 1.7 }, { eye: [3, 1.2, 5], target: [0, 0.55, 0], ortho: 1.7 }, look([0.05, 0.1, 0.9], [0, 0, 0], 30), look([0.5, 0.3, 0.6], [0, 0.02, 0], 30)], { w: 360, h: 760, cols: 4 });
}

if (want('shields')) {
  const L = ids('s_').map((id) => IT.shield(id));
  console.log(ids('s_').map((id, i) => `${id}: ${L[i].mesh.triCount} tris ${JSON.stringify(L[i].info)}`).join('\n'));
  L.forEach((q, i) => { const id = ids('s_')[i], m = q.mesh; sheet('shield-' + id, m, [orbit(m, 0, 4, 4.4, 30), orbit(m, 38, 12, 4.4, 30), orbit(m, 180, 6, 4.4, 30), orbit(m, 215, 18, 4.4, 30), orbit(m, 90, 4, 4.4, 30), orbit(m, 22, 10, 2.0, 30)], { w: 380, h: 520, cols: 6 }); });
}

if (want('helms')) {
  ids('h_').forEach((id) => { const m = IT.helm(id).mesh; sheet('helm-' + id, m, [orbit(m, 0, 6, 4.2, 30), orbit(m, 38, 14, 4.2, 30), orbit(m, 90, 6, 4.2, 30), orbit(m, 180, 10, 4.2, 30), orbit(m, 25, 50, 4.2, 30), orbit(m, -30, -28, 4.2, 30)], { w: 380, h: 460, cols: 6 }); });
}
if (want('armours')) {
  ids('a_').forEach((id) => { const m = IT.armor(id).mesh; sheet('armour-' + id, m, [orbit(m, 0, 6, 4.2, 30), orbit(m, 38, 14, 4.2, 30), orbit(m, 90, 6, 4.2, 30), orbit(m, 180, 10, 4.2, 30), orbit(m, 25, 50, 4.2, 30), orbit(m, 14, 6, 2.0, 30)], { w: 380, h: 460, cols: 6 }); });
}

if (want('rings')) {
  const L = ids('r_').map((id) => IT.ring(id).mesh), r = row(L, 0.42);
  console.log(ids('r_').map((id, i) => `${id}: ${L[i].triCount} tris`).join('\n'));
  sheet('rings', r.mesh, r.xs.flatMap((x) => [look([x + 0.12, 0.42, 0.62], [x, 0.03, 0], 26), look([x + 0.5, 0.3, 0.2], [x, 0.04, 0], 26), look([x, 0.75, 0.05], [x, 0.1, 0], 24)]), { w: 400, h: 400, cols: 6 });
}
if (want('vm')) {
  const m = new Mesh();
  for (const [side, x] of [['R', -0.16], ['L', 0.16]]) { m.add(IT.gripHand(side), T(x, 0, 0)); m.add(IT.foreArm(side), T(x, 0, 0)); }
  m.add(new Mesh().lathe('leather', [[0, -0.2], [0.0145, -0.2], [0.0145, 0.2], [0, 0.2]], { seg: 12 }), X(T(-0.16, IT.VM_GRIP[1], IT.VM_GRIP[2]), RZ(PI / 2)));   // a haft, to judge the grip
  sheet('vm', m, [orbit(m, 0, 10, 4, 30), orbit(m, 180, 10, 4, 30), orbit(m, 90, 0, 4, 30), orbit(m, -60, 30, 4, 30), look([-0.5, 0.25, 0.1], [-0.16, 0.07, 0], 24), look([-0.16, 0.5, -0.35], [-0.16, 0.06, 0], 24)], { w: 420, h: 520, cols: 6 });
}

/**
 * For the offline look only: the simulated cloth as flat stand-ins hanging straight from its anchors (drawn on both sides).
 * rig: the description from wardenRig() (kit size); at(part, p) → the point in the figure frame.
 */
function clothStandIn(w) {
  const m = new Mesh(), piv = (part) => w.J[w.rig.parts.find((p) => p.name === part).pivot];
  for (const [name, c] of Object.entries(w.rig.cloth || {})) {
    const A = c.anchors.map((p) => p.map((v, i) => v + piv(c.part)[i])), n = A.length, mat = name === 'cape' ? 'cloak' : name, back = name === 'cape' ? -1 : 1;
    let top = 0; for (let i = 1; i < n; i++) top += Math.hypot(A[i][0] - A[i - 1][0], A[i][2] - A[i - 1][2]);
    const cx = A.reduce((s2, p) => s2 + p[0], 0) / n, k = c.width / top, rows = 6;
    const P = (i, j) => { const v = j / rows, sp = 1 + (k - 1) * v; return [cx + (A[i][0] - cx) * sp, A[i][1] - c.length * v, A[i][2] + back * 0.06 * v + (A[i][2] - A[(n - 1) >> 1][2]) * (sp - 1) * 0.5]; };
    for (let j = 0; j < rows; j++) for (let i = 0; i < n - 1; i++) { const a = P(i, j), b = P(i + 1, j), cc = P(i + 1, j + 1), d = P(i, j + 1); const o = [0, 0, back * 0.004], q = (p) => [p[0] + o[0], p[1], p[2] + o[2]]; if (back < 0) { m.quad(mat, q(b), q(a), q(d), q(cc), { grid: false }); m.quad(mat, a, b, cc, d, { grid: false }); } else { m.quad(mat, q(b), q(a), q(d), q(cc), { grid: false }); m.quad(mat, a, b, cc, d, { grid: false }); } }
  }
  return m;
}
if (want('warden')) {
  const w = wardenRig(), m = assembleRest(w); if (!process.argv.includes('--bare')) m.add(clothStandIn(w));
  const counts = Object.entries(w.parts).map(([k, v]) => `${k} ${v.triCount}`);
  console.log(counts.join(', ')); console.log('total', Object.values(w.parts).reduce((s2, v) => s2 + v.triCount, 0), 'tris; height', w.rig.height.toFixed(3));
  const h = w.rig.height, cy = h * 0.5, R = h * 2.0;
  const ob = (az, el, k = 1, ty = cy, fov = 30) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return { eye: [Math.sin(a) * Math.cos(e) * R * k, ty + Math.sin(e) * R * k, Math.cos(a) * Math.cos(e) * R * k], target: [0, ty, 0], fov }; };
  sheet('warden', m, [ob(0, 3), ob(35, 8), ob(90, 3), ob(180, 5), ob(-40, 20), ob(215, 12)], { w: 520, h: 720, cols: 6 });
  if (process.argv.includes('--quick')) process.exit(0);
  { // the sword hand: is the fist closed round the grip?
    const g = w.rig.hand.grip, Jw = w.J.wrR, c = [Jw[0], Jw[1] - 0.06, Jw[2] + 0.06];
    sheet('warden-hand', m, [look([c[0] - 0.55, c[1] + 0.1, c[2] + 0.35], c, 26), look([c[0] - 0.1, c[1] + 0.05, c[2] + 0.7], c, 26), look([c[0] + 0.45, c[1] + 0.3, c[2] + 0.3], c, 26), look([c[0] - 0.3, c[1] - 0.45, c[2] + 0.4], c, 26)], { w: 520, h: 520, cols: 4 }); void g; }
  sheet('warden-close', m, [look([0.12, h * 0.93, 0.85], [0, h * 0.9, 0], 30), look([-0.6, h * 0.92, 0.6], [0, h * 0.89, 0], 30), look([0.05, h * 0.74, 0.95], [0, h * 0.7, 0.1], 30), look([-0.9, h * 0.6, 0.75], [-0.3, h * 0.5, 0.25], 30),
    look([0.15, h * 0.48, 1.1], [0, h * 0.42, 0.1], 34), look([0.3, h * 0.2, 1.0], [0.08, h * 0.14, 0], 34), look([0.6, h * 0.95, -0.75], [0, h * 0.82, 0], 32), look([0.2, h * 0.45, -1.15], [0, h * 0.42, 0], 34)], { w: 560, h: 560, cols: 4 });
}

// overview sheets: every item of a kind side by side, from the front, three-quarter and behind
function overview(name, list, dx, cy, ortho, wPer = 250) {
  const r = row(list, dx), W = Math.round(wPer * list.length), H = Math.round(W * ortho / (dx * list.length + dx * 0.2));
  sheet(name, r.mesh, [{ eye: [0, cy, 8], target: [0, cy, 0], ortho }, { eye: [4.5, cy + 1.6, 6.5], target: [0, cy, 0], ortho }, { eye: [0, cy + 0.6, -8], target: [0, cy, 0], ortho }], { w: W, h: H, cols: 1 });
}
if (want('overview')) {
  overview('all-shields', ids('s_').map((id) => IT.shield(id).mesh), 0.78, 0, 1.12);
  overview('all-helms', ids('h_').map((id) => IT.helm(id).mesh), 0.52, 0.2, 0.72);
  overview('all-armours', ids('a_').map((id) => IT.armor(id).mesh), 0.8, 0.2, 0.96);
}

// node gen/actors/preview.js check — every mesh from 14 directions, counting back-face (magenta) pixels, as gen/kit/statue-check.js does
if (what === 'check') {
  const tmp = out('_check');
  const magenta = (file) => {
    const b = fs.readFileSync(file); let o = 8, w = 0, h = 0; const idat = [];
    while (o < b.length) { const ln = b.readUInt32BE(o), type = b.toString('ascii', o + 4, o + 8); if (type === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); } if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + ln)); o += 12 + ln; }
    const raw = zlib.inflateSync(Buffer.concat(idat)); let n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * (w * 4 + 1) + 1 + x * 4, r = raw[i], g = raw[i + 1], bl = raw[i + 2]; if (r > 150 && bl > 150 && g < r * 0.6) n++; }
    return n;
  };
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0.01], [0, -1, 0.01], [0, 0, 1], [0, 0, -1], [1, 1, 1], [-1, 1, 1], [1, -1, 1], [-1, -1, 1], [1, 1, -1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1]];
  let bad = 0;
  const check = (name, m) => {
    const { lo, hi } = m.bounds(), c = lo.map((v, i) => (v + hi[i]) / 2), r = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, k = r < 0.03 ? 0.2 / r : 1, mm = k === 1 ? m : new Mesh().add(m, S(k));
    const cams = dirs.map((d) => { const l = Math.hypot(...d); return { eye: c.map((v, i) => (v + d[i] / l * r * 3) * k), target: c.map((v) => v * k), ortho: r * 2.1 * k }; });
    preview(tmp, mm, cams, { w: 260, h: 260, ss: 1, cols: 7, shadows: false, colors: { ...colors, gem_violet: [0.1, 0.12, 0.5] } });   // (violet would read as magenta)
    const n = magenta(tmp); bad += n;
    console.log((n ? 'BACKFACES ' : 'ok        ') + name.padEnd(24), String(m.triCount).padStart(6), 'tris', n ? n + ' px' : '');
    if (n) fs.copyFileSync(tmp, out('_bad_' + name.replace(/\W+/g, '_')));
  };
  const w = wardenRig();
  const noCloth = (m) => m;
  for (const [name, m] of Object.entries(w.parts)) if (!only || name.startsWith(only)) check('guardian/' + name, noCloth(m.clone()));
  check('guardian (assembled)', noCloth(assembleRest(w)));
  for (const id of IT.MODEL_IDS) if (!only || id.startsWith(only)) check('item/' + id, IT.itemModel(id).mesh);
  for (const sd of ['R', 'L']) { check('vm/hand' + sd, IT.gripHand(sd)); check('vm/arm' + sd, IT.foreArm(sd)); }
  fs.rmSync(tmp, { force: true });
  console.log(bad ? `\n${bad} back-face pixels in total` : '\nall clean');
}
