// Offline look at the warden's stances and blows, without a browser.
//   node gen/test/pose.js guard cutL_wind cutL_hit            stances (KEYS in public/js/game/moves.js), front and side
//   node gen/test/pose.js --string=cutL,cutR [--n=12]         a string of blows as a strip of frames, with the path of the sword's point,
//                         [--t0= --t1=] [--clip=stagger]      and a report: how fast the point moves, any jolt in it, any moment a hand cannot reach the grip
//                         [--from=thrownL] [--tempo=1]
//   options: --out=name (out/pose/name.png)  --proxy (box figure even if the real parts exist)  --view=front,side,top,q
//            --rig=<kind> (a foe's own model: public/assets/foes/<kind>.*)  --moves=<kind> (its stances: public/js/game/foes/<kind>.js)
import fs from 'node:fs';
import { Mesh } from '../lib/mesh.js';
import { preview } from '../lib/raster.js';
import { Rig } from '../../public/js/game/rig.js';
import { V } from '../../public/js/game/vec.js';
import { framePose, toPose, buildString as buildWith } from '../../public/js/game/stance.js';
import { F, Motion } from '../../public/js/game/motion.js';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
// --moves=<kind>: whose stances and blows (public/js/game/foes/<kind>.js; default the warden's, moves.js)
const MV = (await import(args.moves ? `../../public/js/game/foes/${args.moves}.js` : '../../public/js/game/moves.js')).MOVES, { KEYS, CLIPS } = MV, buildString = (blows, o) => buildWith(MV, blows, o);
const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const root = new URL('../../', import.meta.url).pathname;

/** A box figure with the kit's proportions, for working on motion before (or without) the real armour. */
function proxy(S = 1.5) {
  const sc = (p) => p.map((v) => v * S), J = {
    hips: [0, 0.96, 0], waist: [0, 1.08, 0], neck: [0, 1.56, 0], shR: [-0.232, 1.558, -0.005], shL: [0.232, 1.558, -0.005],
    hipR: [-0.094, 0.96, 0], hipL: [0.094, 0.96, 0], knR: [-0.122, 0.515, 0.014], knL: [0.122, 0.515, 0.014], anR: [-0.146, 0.098, -0.012], anL: [0.146, 0.098, -0.012] };
  const frames = {}, parts = [], meshes = {};
  for (const [s, sg] of [['R', -1], ['L', 1]]) {
    const sh = J['sh' + s], wr = V.add(sh, [sg * 0.07, -0.53, 0.09]), k = Rig.ik(sh, wr, 0.305, 0.262, [sg, -0.2, -0.6]);
    J['el' + s] = k.mid; J['wr' + s] = k.end;
    const rows = (F) => [F[0], F[3], F[6], F[1], F[4], F[7], F[2], F[5], F[8]];
    frames['upper' + s] = rows(Rig.frame(sh, k.mid, k.bend)); frames['fore' + s] = rows(Rig.frame(k.mid, k.end, k.bend));
    const front = [sg * Math.sin(13 * 0.6 * Math.PI / 180), 0, Math.cos(13 * 0.6 * Math.PI / 180)];
    frames['thigh' + s] = rows(Rig.frame(J['hip' + s], J['kn' + s], front)); frames['shin' + s] = rows(Rig.frame(J['kn' + s], J['an' + s], front));
  }
  for (const k of Object.keys(J)) J[k] = sc(J[k]);
  const bone = (name, a, b, w, mat = 'trim') => { const m = new Mesh(), d = V.sub(J[b], J[a]), l = V.len(d), Y = V.norm(d); let Z = V.cross([1, 0, 0], Y); Z = V.norm(Z); const X = V.cross(Y, Z);
    const P = (x, y, z) => [X[0] * x + Y[0] * y + Z[0] * z, X[1] * x + Y[1] * y + Z[1] * z, X[2] * x + Y[2] * y + Z[2] * z], h = w * S / 2;
    const c = [P(-h, 0, -h), P(h, 0, -h), P(h, 0, h), P(-h, 0, h), P(-h * 0.8, l, -h * 0.8), P(h * 0.8, l, -h * 0.8), P(h * 0.8, l, h * 0.8), P(-h * 0.8, l, h * 0.8)];
    for (const [i, j, k2, n] of [[4, 5, 1, 0], [5, 6, 2, 1], [6, 7, 3, 2], [7, 4, 0, 3], [0, 1, 2, 3], [7, 6, 5, 4]]) m.quad(mat, c[i], c[j], c[k2], c[n], { grid: false });
    meshes[name] = m; parts.push({ name, pivot: a }); };
  const box = (name, pivot, lo, hi, mat = 'trim', frame) => { const m = new Mesh(); m.box(mat, sc(lo), sc(hi), {}); meshes[name] = m; parts.push(frame ? { name, frame } : { name, pivot }); };
  box('pelvis', 'hips', [-0.17, -0.2, -0.11], [0.17, 0.12, 0.12]);
  box('torso', 'waist', [-0.21, 0, -0.12], [0.21, 0.5, 0.14]);
  box('head', 'neck', [-0.1, 0.02, -0.11], [0.1, 0.28, 0.12]); meshes.head.box('bronze', sc([-0.02, 0.1, 0.12]), sc([0.02, 0.2, 0.17]), {});
  for (const s of ['R', 'L']) {
    const sg = s === 'R' ? -1 : 1;
    box('pauldron' + s, 'sh' + s, [-0.09, -0.04, -0.09], [0.09, 0.08, 0.09], 'bronze');
    bone('upper' + s, 'sh' + s, 'el' + s, 0.11); bone('fore' + s, 'el' + s, 'wr' + s, 0.095); box('elbow' + s, 'el' + s, [-0.06, -0.06, -0.06], [0.06, 0.06, 0.06], 'bronze');
    box('hand' + s, null, [-0.045, 0, -0.04], [0.045, 0.15, 0.03], 'bronze', 'hand');
    bone('thigh' + s, 'hip' + s, 'kn' + s, 0.16); bone('shin' + s, 'kn' + s, 'an' + s, 0.13); box('knee' + s, 'kn' + s, [-0.07, -0.07, -0.05], [0.07, 0.07, 0.09], 'bronze');
    box('foot' + s, 'an' + s, [-0.06, -0.098, -0.084], [0.06, 0.0, 0.244]); void sg;
  }
  { const m = new Mesh(); m.box('steel', sc([-0.045, 0.12, -0.008]), sc([0.045, 1.42, 0.008]), {}); m.box('bronze', sc([-0.2, 0.09, -0.02]), sc([0.2, 0.125, 0.02]), {}); m.box('oak', sc([-0.018, -0.3, -0.018]), sc([0.018, 0.1, 0.018]), {}); meshes.weapon = m; parts.push({ name: 'weapon', frame: 'weapon' }); }
  const L = (a, b) => V.dist(J[a], J[b]);
  return { desc: { scale: S, joints: J, frames, parts, len: { upper: L('shR', 'elR'), fore: L('elR', 'wrR'), thigh: L('hipR', 'knR'), shin: L('knR', 'anR'), ankle: 0.098 * S, footLen: 0.328 * S, footHeel: 0.084 * S },
    hand: { grip: sc([0, 0.085, -0.035]), axis: [-1, 0, 0] }, weapon: { length: 1.42 * S, grip2: 0.2 * S, pommel: 0.3 * S, guard: 0.11 * S } }, meshes };
}

/** The real parts, if the actor asset has been built. */
function real() {
  const kind = args.rig || 'guardian', base = root + (kind === 'guardian' ? 'public/assets/actors' : `public/assets/foes/${kind}`), jf = base + '.json'; if (!fs.existsSync(jf) || args.proxy) return null;
  const info = JSON.parse(fs.readFileSync(jf, 'utf8')), desc = info.rigs && info.rigs[kind]; if (!desc) return null;
  const bin = fs.readFileSync(base + '.bin'), ab = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength), meshes = {};
  for (const p of desc.parts) {
    const im = info.meshes[p.mesh], m = new Mesh(); if (!im) continue;
    for (const g of im.groups) {
      const pos = new Float32Array(ab, g.pos, g.nv * 3), idx = g.i16 ? new Uint16Array(ab, g.idx, g.ni) : new Uint32Array(ab, g.idx, g.ni), P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      for (let i = 0; i < g.ni; i += 3) m.tri(g.mat, P(idx[i]), P(idx[i + 1]), P(idx[i + 2]));
    }
    meshes[p.name] = m;
  }
  return { desc, meshes };
}

// --export-proxy: write the box figure as an actor asset (public/assets/actors_proxy.*), so the runtime can be worked on
// before the real armour exists, and has something to show if it is ever missing.
if (args['export-proxy']) {
  const { desc: d, meshes: ms } = proxy(), chunks = [], info = { meshes: {}, mats: {}, rigs: { guardian: d } }; let off = 0;
  const push = (arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), o = off; chunks.push(b); off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return o; };
  const { MATS } = await import('../materials.js');
  for (const p of d.parts) {
    const m = ms[p.name], name = `guardian/${p.name}`, groups = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; p.mesh = name;
    for (const [mat, part] of m.parts) {
      const n = part.n, pos = part.P.slice(0, n * 9), nrm = new Int8Array(n * 12), uv = new Float32Array(n * 6), tint = new Uint8Array(n * 3).fill(128), idx = new Uint16Array(n * 3);
      for (let t = 0; t < n; t++) {
        const o = t * 9, e1 = [pos[o + 3] - pos[o], pos[o + 4] - pos[o + 1], pos[o + 5] - pos[o + 2]], e2 = [pos[o + 6] - pos[o], pos[o + 7] - pos[o + 1], pos[o + 8] - pos[o + 2]], nn = V.norm(V.cross(e1, e2));
        for (let c = 0; c < 3; c++) { nrm.set(nn.map((v) => Math.round(v * 127)), (t * 3 + c) * 4); idx[t * 3 + c] = t * 3 + c; uv[(t * 3 + c) * 2] = pos[o + c * 3] + pos[o + c * 3 + 2]; uv[(t * 3 + c) * 2 + 1] = pos[o + c * 3 + 1];
          for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[o + c * 3 + k]); hi[k] = Math.max(hi[k], pos[o + c * 3 + k]); } }
      }
      groups.push({ mat, nv: n * 3, ni: n * 3, pos: push(pos), nrm: push(nrm), uv: push(uv), tint: push(tint), idx: push(idx), i16: true });
      const md = MATS[mat]; info.mats[mat] = { hex: md.hex, tile: md.tile, kind: md.kind, tex: md.tex };
    }
    info.meshes[name] = { groups, lo, hi };
  }
  fs.writeFileSync(root + 'public/assets/actors_proxy.bin', Buffer.concat(chunks)); fs.writeFileSync(root + 'public/assets/actors_proxy.json', JSON.stringify(info));
  console.log('wrote actors_proxy', off, 'bytes'); process.exit(0);
}
const { desc, meshes } = real() || proxy();
const rig = new Rig(desc), S = desc.scale || 1;
/** Feet where the stance wants them, straight from the key (no stepping here). */
const feetOf = (k, rootPos, yaw) => { const f = {}, c = Math.cos(yaw), s = Math.sin(yaw); for (const side of ['R', 'L']) { const [x, z, a] = k.feet[side]; f[side] = { pos: [rootPos[0] + (x * c + z * s) * S, rootPos[1], rootPos[2] + (-x * s + z * c) * S], yaw: yaw + a, pitch: 0, lift: 0 }; } return f; };
function posed(k, at = [0, 0, 0], yaw = 0) {
  const out = rig.solve(toPose(k, S, { pos: at, yaw }, feetOf(k, at, yaw))), m = new Mesh();
  desc.parts.forEach((p, i) => { if (meshes[p.name]) m.add(meshes[p.name], Array.from(out.subarray(i * 16, i * 16 + 16))); });
  return m;
}

const frames = [];
/** A frame of motion as a posed figure (feet straight from the frame: no stepping here). */
function posedFrame(f, q, at = [0, 0, 0]) {
  const feet = {}; for (const [side, i, ai] of [['R', F.FEET, F.AIR], ['L', F.FEET + 3, F.AIR + 2]]) feet[side] = { pos: [at[0] + f[i] * S, at[1], at[2] + f[i + 1] * S], yaw: f[i + 2], pitch: f[ai + 1], lift: Math.max(0, f[ai]) * S };
  const out = rig.solve(framePose(f, q, S, { pos: at, yaw: 0 }, feet)), m = new Mesh();
  desc.parts.forEach((p, i) => { if (meshes[p.name]) m.add(meshes[p.name], Array.from(out.subarray(i * 16, i * 16 + 16))); });
  return m;
}
const motion = args.string || args.blow || args.clip;
let beads = null;
if (motion) {
  const clip = args.clip ? CLIPS[args.clip] : buildString(String(args.string || args.blow).split(','), { from: args.from ? KEYS[args.from] : null, chained: !!args.from, tempo: +(args.tempo || 1) });
  const m = new Motion().play(args.from ? new (clip.constructor)([{ t: 0, k: KEYS[args.from] }]) : CLIPS.guard); m.update(0); m.play(clip, 0.2);
  const dur = Number.isFinite(clip.dur) ? clip.dur : 4, n = +(args.n || 12), t0 = +(args.t0 || 0), t1 = +(args.t1 || dur), H = 1 / 240, caps = Array.from({ length: n }, (_, i) => t0 + (t1 - t0) * i / (n - 1));
  const tip = [], spd = [], miss = { R: [], L: [] }; let ci = 0, last = null; beads = caps.map(() => []);
  for (let t = 0; t <= t1 + 1e-6; t += H) {
    const f = m.update(t === 0 ? 0 : H); posedFrame(f, m.q); const p = rig.w.weapon.tip.slice(); tip.push(p); spd.push(last ? V.dist(p, last) / H : 0); last = p;
    for (const sd of ['R', 'L']) if (rig.w.miss[sd] > 0.012 * S && (sd === 'R' || f[F.LW] > 0.9)) miss[sd].push(t);
    if (ci < n) beads[ci].push(p);
    if (ci < n && t >= caps[ci] - 1e-6) { frames.push([`${t.toFixed(2)}`, [Float64Array.from(f), m.q.slice()]]); ci++; }
  }
  // the report
  const acc = spd.map((v, i) => (i ? Math.abs(v - spd[i - 1]) / H : 0)), top = Math.max(...spd), cols = 96, bar = ' ▁▂▃▄▅▆▇█';
  let line = ''; for (let c = 0; c < cols; c++) { const a = Math.floor(c * spd.length / cols), b2 = Math.floor((c + 1) * spd.length / cols); let v = 0; for (let i = a; i < b2; i++) v = Math.max(v, spd[i]); line += bar[Math.min(8, Math.round(v / top * 8))]; }
  console.log(`${clip.name}: ${dur.toFixed(2)} s · point of the sword: top speed ${top.toFixed(1)} m/s`); console.log(line);
  if (clip.marks) console.log(clip.marks.map((k) => `${k.name}: reached ${k.tWind.toFixed(2)} · let go ${k.tRelease.toFixed(2)} · lands ${k.tHit.toFixed(2)} · spent ${k.tDone.toFixed(2)}`).join('\n'));
  const jolts = []; acc.forEach((a, i) => { if (i > 2 && a > 420) jolts.push([(i * H).toFixed(3), Math.round(a)]); });
  console.log(jolts.length ? `JOLTS (m/s² over 420): ${jolts.slice(0, 12).map((j) => j.join(':')).join('  ')}${jolts.length > 12 ? ` … ${jolts.length} in all` : ''}` : 'no jolt in the point\'s speed');
  const span = (a) => { const o = []; for (const t of a) { const l = o[o.length - 1]; if (l && t - l[1] < H * 1.5) l[1] = t; else o.push([t, t]); } return o.map(([x, y]) => `${x.toFixed(2)}–${y.toFixed(2)}`).join(', '); };
  for (const sd of ['R', 'L']) if (miss[sd].length) console.log(`the ${sd === 'R' ? 'right' : 'left'} hand cannot reach the grip at ${span(miss[sd])}`);
}
for (const n of names) { if (!KEYS[n]) { console.error('no stance', n); process.exit(1); } frames.push([n, KEYS[n]]); }
if (!frames.length) frames.push(['guard', KEYS.guard], ['rest', KEYS.rest]);
if (!motion) for (const [n, k] of frames) { posed(k); for (const sd of ['R', 'L']) if (rig.w.miss[sd] > 0.012 * S && (sd === 'R' || k.left === 'weapon')) console.log(`${n}: the ${sd === 'R' ? 'right' : 'left'} hand falls ${(rig.w.miss[sd] / S * 100).toFixed(0)} cm short of the grip`); }

const views = String(args.view || 'front,side').split(','), world = new Mesh(), cams = [], gap = 40, H = (desc.joints.neck[1]) * 0.62;
// a little ground and a man-high post where the pilgrim would stand, for scale
frames.forEach(([, k], i) => {
  const x = i * gap; world.add(Array.isArray(k) ? posedFrame(k[0], k[1], [x, 0, 0]) : posed(k, [x, 0, 0], 0));
  if (beads && beads[i]) for (const p of beads[i]) world.box('bronze', [x + p[0] - 0.02, p[1] - 0.02, p[2] - 0.02], [x + p[0] + 0.02, p[1] + 0.02, p[2] + 0.02], {});   // where the point has just been
  world.box('flag', [x - 3.6, -0.05, -2.6], [x + 3.6, 0, 4.6], {}); world.box('oak', [x - 0.03, 0, 3.0], [x + 0.03, 1.7, 3.06], {});
  world.box('plaster', [x - 3.6, 0, -2.7], [x + 3.6, 5, -2.6], {}); world.box('plaster', [x - 3.7, 0, -2.6], [x - 3.6, 5, 4.6], {});   // backdrops
  for (const v of views) {
    if (v === 'front') cams.push({ eye: [x, 1.7, 5.6], target: [x, H, 0], fov: 46 });
    else if (v === 'side') cams.push({ eye: [x + 6.4, 1.9, 0.8], target: [x, H, 0.8], fov: 46 });
    else if (v === 'top') cams.push({ eye: [x, 9, 0.6], target: [x, 0, 0.5], fov: 40 });
    else cams.push({ eye: [x - 3.6, 2.2, 4.6], target: [x, H, 0.2], fov: 46 });
  }
});
if (args.quiet) process.exit(0);
const file = `${root}out/pose/${args.out || 'pose'}.png`; fs.mkdirSync(`${root}out/pose`, { recursive: true });
preview(file, world, cams, { w: +(args.w || 420), h: +(args.h || 520), cols: Math.min(cams.length, args.cols ? +args.cols : (motion ? views.length * Math.min(8, Math.ceil(+(args.n || 12) / 2)) : views.length > 1 ? views.length * Math.min(4, frames.length) : Math.min(6, frames.length))), sm: 2048, ss: 1 });
console.log('wrote', file, frames.map((f) => f[0]).join(' | '));
