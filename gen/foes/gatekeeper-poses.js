// Offline look at the keeper of the gate's stances and blows with its TRUE proportions, its door and its mace, as a box
// figure (fast: the real model is 58k triangles), and a report of what the eye cannot judge in a strip.
//   node gen/foes/gatekeeper-poses.js keys [name …] [--strip]        every stance (or the named ones): how far each hand falls short
//                                                                     of its hold, where the door's foot and the mace's head are, what passes through what
//   node gen/foes/gatekeeper-poses.js string bash,swing [--n=12]     the same along a string, sampled sixty times a second (worst cases and
//   node gen/foes/gatekeeper-poses.js clip staggerL [--n=10]          when), and a strip of n frames: eye view over side view
//   node gen/foes/gatekeeper-poses.js all                             every pattern and every clip, reports only
//   options: --from=key (a string taken up from a stance, as after a parry)  --out=name (out/pose/gk-name.png)  --w= --h=  --views=eye,side,front
//            --t0= --t1= (the stretch of a string or clip the strip covers)  --strip (keys: draw them)  --real (the model itself instead of boxes)  --marks (when each blow is reached, let go, lands)
// Sizes are those of the fight (a man and a half); "cm" for the hands are at a man's size, as gen/test/pose.js gives them.
import fs from 'node:fs';
import { Mesh } from '../lib/mesh.js';
import { preview } from '../lib/raster.js';
import { Rig } from '../../public/js/game/rig.js';
import { V, M3 } from '../../public/js/game/vec.js';
import { framePose, toPose, buildString as buildWith } from '../../public/js/game/stance.js';
import { F, Motion, Clip } from '../../public/js/game/motion.js';


const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const words = process.argv.slice(2).filter((a) => !a.startsWith('--')), mode = words[0] || 'keys', root = new URL('../../', import.meta.url).pathname;
const { MOVES } = await import('../../public/js/game/foes/' + (args.mod || 'gatekeeper') + '.js');      // --mod=<name>: a trial copy of the moves beside the real one
const { KEYS, BLOWS, STRINGS, CLIPS } = MOVES, info = JSON.parse(fs.readFileSync(root + 'public/assets/foes/gatekeeper.json', 'utf8')), desc = info.rigs.gatekeeper;
const SIZE = 1.5, rig = new Rig(desc, SIZE / desc.scale), S = rig.d.scale, B = desc.scale, oh = desc.offhand, idx = Object.fromEntries(desc.parts.map((p, i) => [p.name, i]));
const mat = (name) => { const o = rig.out, k = idx[name] * 16; return Array.from(o.subarray(k, k + 16)); };
const xf = (M, p) => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
/** A world point in a part's own frame (the part matrices are a rotation times a uniform scale). */
const inv = (M, p) => { const k2 = M[0] * M[0] + M[1] * M[1] + M[2] * M[2], d = [p[0] - M[12], p[1] - M[13], p[2] - M[14]]; return [(M[0] * d[0] + M[1] * d[1] + M[2] * d[2]) / k2, (M[4] * d[0] + M[5] * d[1] + M[6] * d[2]) / k2, (M[8] * d[0] + M[9] * d[1] + M[10] * d[2]) / k2]; };
const kit = (v) => v.map((x) => x * B);                              // kit units → the units the parts are built in

// ── what the eye cannot judge: reach, the door against the body and the ground, the mace against the door
const DOOR = { c: oh.centre, h: oh.h, hLow: oh.hLow, w: oh.w, t: oh.thick };
const doorCorners = (M) => { const { c, h, hLow, w } = DOOR, at = (u, s) => xf(M, [c[0] + u, c[1] + s, c[2]]); return { footMeet: at(-h / 2, w / 2), footHinge: at(-h / 2, -w / 2), topMeet: at(h / 2, w / 2), topHinge: at(hLow - h / 2, -w / 2), mid: at(0, 0) }; };
// spheres standing for the body, in their parts' frames (kit units): the helm, the cask (two), the turrets
const BODY = [['head', [0, 0.2, 0.02], 0.185, 'helm'], ['head', [0, 0.3, 0.08], 0.13, 'brow'], ['head', [0, 0.1, 0.08], 0.13, 'chin'], ['pauldronL', [0.06, -0.02, 0.02], 0.15, 'left shoulder'], ['torso', [0, 0.12, 0.03], 0.25, 'belly'], ['torso', [0, 0.34, 0.03], 0.245, 'breast'], ['torso', [0.283, 0.6, 0.04], 0.1, 'left turret'], ['torso', [-0.283, 0.6, 0.04], 0.1, 'right turret'], ['pelvis', [0, -0.08, 0], 0.27, 'skirt']];
function measure() {
  const w = rig.w, Mo = mat('offhand'), Mw = mat('weapon'), cs = doorCorners(Mo), r = { missR: w.miss.R / S * 100, missL: w.miss.L / S * 100 };
  r.foot = Math.min(cs.footMeet[1], cs.footHinge[1]); r.top = cs.topMeet[1];
  const head = xf(Mw, kit([0, 0.39, 0])), tip = xf(Mw, kit([0, 0.5, 0])), grip = xf(Mw, [0, 0, 0]); r.head = head; r.headY = head[1] - 0.0855 * S;
  // the body against the back of the door
  r.through = []; const zBack = DOOR.c[2] - DOOR.t;
  for (const [part, c, rad, name] of BODY) {
    const P = xf(mat(part), kit(c)), q = inv(Mo, P), R = rad * B;
    { const dx = Math.max(0, Math.abs(q[0] - DOOR.c[0]) - DOOR.h / 2), dy = Math.max(0, Math.abs(q[1] - DOOR.c[1]) - DOOR.w / 2), d2 = R * R - dx * dx - dy * dy;      // the cap of the sphere that stands proud of the door's back
      if (d2 > 0) { const pen = (q[2] + Math.sqrt(d2) - zBack) / B * SIZE; if (pen > 0.04) r.through.push(`${name} ${Math.round(pen * 100)}cm`); } }
    const d = V.dist(P, head) - (rad + 0.0855) * S; if (!['skirt', 'belly', 'left shoulder'].includes(name) && d < -0.03) r.through.push(`mace in ${name} ${Math.round(-d * 100)}cm`);
  }
  // the mace against the door: does the haft or the head cross the leaf
  const a = inv(Mo, grip), b = inv(Mo, tip), za = a[2] - (zBack + DOOR.t / 2), zb = b[2] - (zBack + DOOR.t / 2);
  if (za * zb < 0) { const t = za / (za - zb), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (Math.abs(p[0] - DOOR.c[0]) < DOOR.h / 2 && Math.abs(p[1] - DOOR.c[1]) < DOOR.w / 2) r.through.push('mace through the door'); }
  return r;
}

// ── the box figure
const col = { trim: [0.42, 0.4, 0.37], iron: [0.1, 0.1, 0.11], oak: [0.3, 0.2, 0.12], plaster: [0.8, 0.76, 0.66], bronze: [0.6, 0.42, 0.16], ember: [2.2, 0.6, 0.12], dark: [0.02, 0.02, 0.02], steel: [0.3, 0.3, 0.32], flag: [0.5, 0.48, 0.44] };
const bx = (m, mt, lo, hi) => m.box(mt, kit(lo), kit(hi), {});
const PARTS = (() => {
  const P = {}, bounds = (n, mt = 'trim') => { const b = info.meshes['gatekeeper/' + n]; return new Mesh().box(mt, b.lo, b.hi, {}); };
  for (const n of ['upperR', 'upperL', 'foreR', 'foreL', 'handR', 'handL', 'thighR', 'thighL', 'shinR', 'shinL', 'footR', 'footL']) P[n] = bounds(n, 'trim');
  for (const [n, sx] of [['pauldronR', -1], ['pauldronL', 1]]) { const m = new Mesh(); bx(m, 'steel', [sx > 0 ? -0.12 : -0.2, -0.16, -0.15], [sx > 0 ? 0.2 : 0.12, 0.08, 0.15]); P[n] = m; }
  { const m = new Mesh(); bx(m, 'trim', [-0.27, -0.09, -0.2], [0.27, 0.42, 0.24]); bx(m, 'ember', [-0.04, 0.2, 0.24], [0.04, 0.3, 0.25]); for (const sx of [-1, 1]) bx(m, 'steel', [sx * 0.283 - 0.09, 0.42, -0.06], [sx * 0.283 + 0.09, 0.68, 0.13]); P.torso = m; }
  { const m = new Mesh(); bx(m, 'iron', [-0.167, 0.02, -0.17], [0.167, 0.37, 0.18]); bx(m, 'ember', [-0.1, 0.11, 0.18], [0.1, 0.29, 0.19]); P.head = m; }
  { const m = new Mesh(); bx(m, 'trim', [-0.3, -0.17, -0.25], [0.3, 0.08, 0.27]); P.pelvis = m; }
  { const m = new Mesh(); bx(m, 'iron', [-0.014, -0.13, -0.014], [0.014, 0.31, 0.014]); bx(m, 'bronze', [-0.075, 0.33, -0.075], [0.075, 0.47, 0.075]); bx(m, 'bronze', [-0.02, 0.47, -0.02], [0.02, 0.5, 0.02]); P.weapon = m; }
  { const m = new Mesh(), { c, h, hLow, w, t } = DOOR, x0 = c[0] - h / 2, y0 = c[1] - w / 2, y1 = c[1] + w / 2;
    m.box('oak', [x0, y0, c[2] - t], [c[0] + hLow - h / 2, y1, c[2] - 0.004], {}); m.box('plaster', [x0, y0, c[2] - 0.004], [c[0] + hLow - h / 2, y1, c[2]], {});
    m.box('plaster', [x0, c[1], c[2] - t], [c[0] + h / 2, y1, c[2]], {});                                                        // (the head climbs toward the meeting edge)
    m.box('iron', [x0, y0 - 0.004, c[2] - t - 0.004], [x0 + 0.07, y1 + 0.004, c[2] + 0.006], {});                                 // the shoe
    const wk = oh.wicket, ws = oh.wicketSize; m.box('dark', [wk[0] - ws[1] / 2, wk[1] - ws[0] / 2, c[2] - 0.001], [wk[0] + ws[1] / 2, wk[1] + ws[0] / 2, c[2] + 0.004], {});
    for (const u of [0.16, -0.1, -0.36]) m.box('iron', [c[0] + u * B - 0.03, y0, c[2]], [c[0] + u * B + 0.03, c[1] + 0.2, c[2] + 0.008], {}); P.offhand = m; }
  return P;
})();
// --real: the model itself (slow: use it for a handful of frames)
if (args.real) {
  const bin = fs.readFileSync(root + 'public/assets/foes/gatekeeper.bin'), ab = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
  for (const p of desc.parts) { const im = info.meshes[p.mesh], m = new Mesh(); if (!im) continue;
    for (const g of im.groups) { const pos = new Float32Array(ab, g.pos, g.nv * 3), ix = g.i16 ? new Uint16Array(ab, g.idx, g.ni) : new Uint32Array(ab, g.idx, g.ni), P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]; for (let i = 0; i < g.ni; i += 3) m.tri(g.mat, P(ix[i]), P(ix[i + 1]), P(ix[i + 2])); }
    PARTS[p.name] = m; }
  Object.assign(col, { gateiron: [0.2, 0.17, 0.15], gatestrap: [0.05, 0.05, 0.05], gatebrass: [0.5, 0.38, 0.17], gateoak: [0.22, 0.16, 0.1], gatewash: [0.74, 0.7, 0.6], wardmail: [0.09, 0.09, 0.1], gauntleather: [0.13, 0.08, 0.05], grip_brown: [0.14, 0.09, 0.06], blackmatte: [0.02, 0.02, 0.02], glow_ember: [2.4, 0.7, 0.12] });
}
function figure(at = [0, 0, 0]) { const m = new Mesh(); for (const p of desc.parts) { if (!PARTS[p.name]) continue; const M = mat(p.name); M[12] += at[0]; M[13] += at[1]; M[14] += at[2]; m.add(PARTS[p.name], M); } return m; }

const feetOf = (k) => { const f = {}; for (const sd of ['R', 'L']) { const [x, z, a] = k.feet[sd]; f[sd] = { pos: [x * S, 0, z * S], yaw: a, pitch: 0, lift: 0 }; } return f; };
const poseKey = (k) => rig.solve(toPose(k, S, { pos: [0, 0, 0], yaw: 0 }, feetOf(k)));
const poseFrame = (f, q) => { const feet = {}; for (const [side, i, ai] of [['R', F.FEET, F.AIR], ['L', F.FEET + 3, F.AIR + 2]]) feet[side] = { pos: [f[i] * S, 0, f[i + 1] * S], yaw: f[i + 2], pitch: f[ai + 1], lift: Math.max(0, f[ai]) * S }; return rig.solve(framePose(f, q, S, { pos: [0, 0, 0], yaw: 0 }, feet)); };
const line = (name, r) => `${name.padEnd(15)} hands short R ${r.missR.toFixed(1)} L ${r.missL.toFixed(1)} cm · door foot ${r.foot.toFixed(2)} top ${r.top.toFixed(2)} m · mace head ${r.head.map((v) => v.toFixed(2)).join(',')} (low ${r.headY.toFixed(2)})${r.through.length ? ' · THROUGH: ' + r.through.join('; ') : ''}`;

const shots = [];   // [label, Mesh]
function strip(name) {
  if (!shots.length) return; const views = String(args.views || 'eye,side').split(','), world = new Mesh(), cams = [], gap = 30;
  shots.forEach(([, m], i) => { const x = i * gap; world.add(m, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1]); world.box('flag', [x - 3.4, -0.05, -2.4], [x + 3.4, 0, 4.2], {}); world.box('plaster', [x - 3.4, 0, -2.5], [x + 3.4, 4.6, -2.4], {}); world.box('plaster', [x - 3.5, 0, -2.4], [x - 3.4, 4.6, 4.2], {}); });
  for (const v of views) shots.forEach((_, i) => { const x = i * gap; cams.push(v === 'eye' ? { eye: [x, 1.68, 2.1], target: [x, 1.95, 0], fov: 66 } : v === 'side' ? { eye: [x + 6.6, 1.7, 0.6], target: [x, 1.25, 0.6], fov: 40 } : v === 'top' ? { eye: [x, 9, 0.5], target: [x, 0, 0.45], fov: 38 } : { eye: [x, 1.6, 6.2], target: [x, 1.3, 0], fov: 40 }); });
  const file = `${root}out/pose/gk-${args.out || name}.png`; fs.mkdirSync(`${root}out/pose`, { recursive: true });
  preview(file, world, cams, { w: +(args.w || 300), h: +(args.h || 340), cols: shots.length, ss: 1, colors: col, sm: 1024 });
  console.log('wrote', file, shots.map((s) => s[0]).join(' | '));
}

function runClip(clip, label, from = null, n = 0) {
  const m = new Motion().play(from ? new Clip([{ t: 0, k: from }]) : CLIPS.guard); m.update(0); m.play(clip, 0.2);
  const dur = Number.isFinite(clip.dur) ? clip.dur : clip.sway * 1.5, H = 1 / 60, T0 = +(args.t0 || 0), T1 = +(args.t1 || dur), caps = n ? Array.from({ length: n }, (_, i) => T0 + (T1 - T0) * i / (n - 1)) : [], worst = { missR: [0, 0], missL: [0, 0], foot: [9, 0], headY: [9, 0] }, thru = new Map(); let ci = 0;
  for (let t = 0; t <= dur + 1e-6; t += H) {
    const f = m.update(t === 0 ? 0 : H); poseFrame(f, m.q); const r = measure();
    for (const k of ['missR', 'missL']) if (r[k] > worst[k][0]) worst[k] = [r[k], t];
    for (const k of ['foot', 'headY']) if (r[k] < worst[k][0]) worst[k] = [r[k], t];
    for (const s of r.through) { const key = s.replace(/ \d+cm$/, ''), depth = +(s.match(/(\d+)cm$/) || [0, 0])[1], o = thru.get(key); if (!o) thru.set(key, { a: t, b: t, d: depth }); else { o.b = t; o.d = Math.max(o.d, depth); } }
    if (ci < n && t >= caps[ci] - 1e-6) { shots.push([t.toFixed(2), figure()]); ci++; }
  }
  const bad = worst.missR[0] > 1.2 || worst.missL[0] > 1.2 || worst.foot[0] < -0.03 || worst.headY[0] < -0.05 || thru.size;
  console.log(`${label.padEnd(26)} ${dur.toFixed(2)} s · hands short R ${worst.missR[0].toFixed(1)} cm${worst.missR[0] > 1.2 ? ' @' + worst.missR[1].toFixed(2) : ''}, L ${worst.missL[0].toFixed(1)} cm${worst.missL[0] > 1.2 ? ' @' + worst.missL[1].toFixed(2) : ''} · door foot ≥ ${worst.foot[0].toFixed(2)} m${worst.foot[0] < -0.03 ? ' @' + worst.foot[1].toFixed(2) : ''} · mace ≥ ${worst.headY[0].toFixed(2)} m${[...thru].map(([k, o]) => ` · ${k} ≤${o.d}cm ${o.a.toFixed(2)}–${o.b.toFixed(2)}`).join('')}${bad ? '' : ' · clean'}`);
  if (clip.marks && args.marks) console.log('   ' + clip.marks.map((k) => `${k.name}: reached ${k.tWind.toFixed(2)} · let go ${k.tRelease.toFixed(2)} · lands ${k.tHit.toFixed(2)} · spent ${k.tDone.toFixed(2)}`).join('\n   '));
}
const stringClip = (blows, beats, from) => buildWith(MOVES, blows, { from, chained: !!from, beats });

if (mode === 'keys') {
  const names = words.slice(1).length ? words.slice(1) : Object.keys(KEYS);
  for (const n of names) { if (!KEYS[n]) { console.error('no stance', n); process.exit(1); } poseKey(KEYS[n]); console.log(line(n, measure())); if (args.strip) shots.push([n, figure()]); }
  strip('keys');
} else if (mode === 'string') {
  const blows = words[1].split(','); runClip(stringClip(blows, null, args.from ? KEYS[args.from] : null), blows.join(' '), args.from ? KEYS[args.from] : null, +(args.n || 12)); strip(blows.join('-'));
} else if (mode === 'clip') {
  for (const c of words.slice(1)) { if (!CLIPS[c]) { console.error('no clip', c); process.exit(1); } runClip(CLIPS[c], c, null, +(args.n || 8)); } strip(words.slice(1).join('-'));
} else if (mode === 'all') {
  for (const s of STRINGS) runClip(stringClip(s.blows, s.beats, null), `${s.id} (${s.blows.join(' ')})`);
  // after a parry the next blow is gathered from where the mace was thrown
  for (const s of STRINGS) s.blows.forEach((b, i) => { if (i < s.blows.length - 1 && BLOWS[b].parry) runClip(stringClip(s.blows.slice(i + 1), s.beats.slice(i + 1), KEYS[BLOWS[b].thrown]), `${s.id}: after ${b} is parried`, KEYS[BLOWS[b].thrown]); });
  // (a clip is taken up from where the body would be: a thrown mace from its blow's arrival, the rest from the guard)
  const FROM = { thrownL: 'swing_hit', thrownR: 'back_hit', thrownUp: 'smash_hit', staggerL: 'swing_hit', staggerR: 'back_hit', staggerUp: 'smash_hit', stagger: 'bash_through', dazed: 'broken', doomed: 'broken', recover: 'broken', rise: 'post', buckle: 'guard' };
  for (const [n, c] of Object.entries(CLIPS)) runClip(c, 'clip ' + n, FROM[n] ? KEYS[FROM[n]] : null);
}
