// node gen/foes/admiral-check.js [--keys] [--strings] [--blows]          (needs public/assets/foes/admiral.* — node gen/foes/build.js admiral)
// What gen/test/pose.js does not look at for a foe with a free left hand: on the admiral's own rig, at its size (2.0),
//   --keys     every stance: how far each hand falls short of where it is sent, where the lantern's foot and the hanger's point are
//   --strings  every pattern sampled at 240 Hz: the worst reach miss of either hand, the lowest the lantern's foot and the
//              hanger's point go (they may touch the floor only where a blow strikes it), the hardest change of speed of the
//              lantern's foot (pose.js measures the hanger's point)
//   --blows    each blow as it lands: how far its striking point stands from the body (→ `reach`, at a man and a half) and how high
//   --clips    every clip that is not a blow (rise, surge, stagger…): reach of both hands, the lantern's foot's changes of speed
//   --flips    every pair of stances the body passes between (within a blow, from one blow to the next, after a parry, when one
//              pattern runs on into another, into a broken guard): a left hand or a blade that would turn over between them
//              (its frame passes through nothing on the way: the lantern or the hanger spins)
import fs from 'node:fs';
import { Rig } from '../../public/js/game/rig.js';
import { V } from '../../public/js/game/vec.js';
import { framePose, toPose } from '../../public/js/game/stance.js';
import { F, Motion } from '../../public/js/game/motion.js';
import { MOVES } from '../../public/js/game/foes/admiral.js';

const SIZE = 2.0, args = process.argv.slice(2), all = !args.some((a) => ['--keys', '--strings', '--blows', '--flips', '--clips'].includes(a)), on = (k) => all || args.includes(k);
const info = JSON.parse(fs.readFileSync(new URL('../../public/assets/foes/admiral.json', import.meta.url), 'utf8')), desc = info.rigs.admiral;
const rig = new Rig(desc, SIZE / desc.scale), S = rig.d.scale, { KEYS, BLOWS, STRINGS, CLIPS } = MOVES;
const feetOf = (f) => { const o = {}; for (const [s, i, ai] of [['R', F.FEET, F.AIR], ['L', F.FEET + 3, F.AIR + 2]]) o[s] = { pos: [f[i] * S, 0, f[i + 1] * S], yaw: f[i + 2], pitch: f[ai + 1], lift: Math.max(0, f[ai]) * S }; return o; };
const state = () => { const w = rig.w; return { mR: w.miss.R / S, mL: w.miss.L / S, lf: w.offBlade ? w.offBlade.tip : null, tip: w.weapon.tip, root: [0, 0, 0] }; };
const r2 = (v) => v.toFixed(2), r3 = (v) => v.toFixed(3);

if (on('--keys')) {
  console.log('stance            miss R  miss L   lantern foot (x y z, man)    hanger point (x y z)');
  for (const [name, k] of Object.entries(KEYS)) {
    const fe = {}; for (const sd of ['R', 'L']) { const [x, z, yaw] = k.feet[sd]; fe[sd] = { pos: [x * S, 0, z * S], yaw, pitch: 0, lift: 0 }; }
    rig.solve(toPose(k, S, { pos: [0, 0, 0], yaw: 0 }, fe)); const s = state(), lf = s.lf.map((v) => v / S), tp = s.tip.map((v) => v / S);
    const flag = (s.mR > 0.012 ? ' R!' : '') + (s.mL > 0.012 ? ' L!' : '') + (lf[1] < -0.02 ? ' lantern under the floor' : '') + (tp[1] < -0.02 ? ' point under the floor' : '');
    console.log(`${name.padEnd(16)} ${r3(s.mR).padStart(6)}  ${r3(s.mL).padStart(6)}   ${lf.map(r2).join(' ').padEnd(26)} ${tp.map(r2).join(' ')}${flag}`);
  }
}
if (on('--strings') || on('--blows')) {
  const reach = {};
  for (const def of STRINGS) {
    const clip = MOVES.CLIPS && (await import('../../public/js/game/stance.js')).buildString(MOVES, def.blows, { beats: def.beats });
    const m = new Motion().play(CLIPS.guard); m.update(0); m.play(clip, 0.2);
    const H = 1 / 240, dur = clip.dur; let worst = { R: [0, 0], L: [0, 0] }, lowL = [9, 0], lowT = [9, 0], lastL = null, vL = 0, jL = [0, 0];
    const strikes = clip.marks.map((k) => [k.tRelease, k.tDone, k.b]);
    for (let t = 0; t <= dur + 1e-6; t += H) {
      const f = m.update(t === 0 ? 0 : H); rig.solve(framePose(f, m.q, S, { pos: [0, 0, 0], yaw: 0 }, feetOf(f))); const s = state();
      if (s.mR > worst.R[0]) worst.R = [s.mR, t]; if (s.mL > worst.L[0]) worst.L = [s.mL, t];
      const striking = strikes.find(([a, b, bl]) => t >= a && t <= b && (bl.hand === 'L' || bl.slam === 'ground')), kneel = strikes.find(([a, b, bl]) => t >= a - 0.8 && t <= b && ['drown', 'reapL', 'pulse', 'reapR'].includes(bl.name === '溺' ? 'drown' : ''));
      void kneel;
      if (!striking && s.lf[1] / S < lowL[0]) lowL = [s.lf[1] / S, t]; if (!striking && s.tip[1] / S < lowT[0]) lowT = [s.tip[1] / S, t];
      if (lastL) { const v = V.dist(s.lf, lastL) / H; if (t > 2 * H) { const a = Math.abs(v - vL) / H; if (a > jL[0]) jL = [a, t]; } vL = v; } lastL = s.lf.slice();
      for (const k of clip.marks) if (!k._done && t >= k.tHit) { k._done = true; const p = k.b.hand === 'L' ? s.lf : s.tip, d = Math.hypot(p[0], p[2]) / S; (reach[k.name] = reach[k.name] || []).push([d, p[1] / S, def.id]); }
    }
    if (on('--strings')) console.log(`${def.id.padEnd(11)} ${r2(dur)} s · worst miss R ${r3(worst.R[0])} @${r2(worst.R[1])}  L ${r3(worst.L[0])} @${r2(worst.L[1])} · lowest (not striking) lantern foot ${r2(lowL[0])} @${r2(lowL[1])}, point ${r2(lowT[0])} @${r2(lowT[1])} · lantern foot's hardest change of speed ${Math.round(jL[0] / S)} (man-m/s²) @${r2(jL[1])}`
      + (worst.R[0] > 0.012 || worst.L[0] > 0.012 ? '  ← A HAND CANNOT REACH' : ''));
  }
  if (on('--blows')) { console.log('blow        striking point as it lands: distance from the body (man units) · height  →  reach at a man and a half (×1.5)'); for (const [n, list] of Object.entries(reach)) { const d = Math.max(...list.map((q) => q[0])); console.log(`${n.padEnd(8)} ${list.map((q) => `${r2(q[0])}/${r2(q[1])}`).join('  ')}  → ${r2(d * 1.5)} (written ${BLOWS[n].reach})`); } }
}

if (on('--flips')) {
  const fr = (k) => { const f = k.f, g = (i) => [f[i], f[i + 1], f[i + 2]]; return { fing: g(F.LFING), back: g(F.LBACK), blade: g(F.BLADE), edge: g(F.EDGE) }; };
  // (a clip's keys are joined channel by channel: a vector that turns more than about 130° between two of them passes near nothing.
  //  Going over into a new clip the body is handed over by its motion — the blade by its rotation, which cannot turn over; the hand by its vectors, which can)
  const bad = (a, b, handOnly) => { const A = fr(KEYS[a]), B = fr(KEYS[b]), out = []; for (const c of handOnly ? ['fing', 'back'] : ['fing', 'back', 'blade', 'edge']) { const d = V.dot(V.norm(A[c]), V.norm(B[c])); if (d < -0.6) out.push(`${c} ${d.toFixed(2)}`); } return out; };
  const pairs = new Map(), add = (a, b, why) => { if (a && b && a !== b) pairs.set(a + '>' + b, why); };
  const seqOf = (n) => BLOWS[n].keys.filter(Boolean);
  for (const n of Object.keys(BLOWS)) { const s = seqOf(n); for (let i = 1; i < s.length; i++) add(s[i - 1], s[i], 'within ' + n); add(BLOWS[n].thrown, null); }
  for (const d of STRINGS) {
    add('guard', 'gather', 'the breath'); add('gather', seqOf(d.blows[0])[0], d.id + ' begins');
    for (let i = 1; i < d.blows.length; i++) { add(seqOf(d.blows[i - 1]).at(-1), seqOf(d.blows[i])[0], d.id); if (BLOWS[d.blows[i - 1]].parry) add(BLOWS[d.blows[i - 1]].thrown, seqOf(d.blows[i])[0], d.id + ' after a parry'); }
    add(seqOf(d.blows.at(-1)).at(-1), 'haul', d.id + ' ends'); add('haul', 'guard', 'back on guard');
    { const side = BLOWS[d.blows.at(-1)].from; for (const e of STRINGS) if (e !== d && !((side === 'left' || side === 'right') && BLOWS[e.blows[0]].from === side)) add(seqOf(d.blows.at(-1)).at(-1), seqOf(e.blows[0])[0], `${d.id} runs on into ${e.id}`); }      // (foe.js never runs a cut from one side on into another from the same side)
  }
  for (const n of Object.keys(BLOWS)) { const s = seqOf(n); for (const k of s) add(k, 'lurch', 'guard broken in ' + n); add(BLOWS[n].thrown, 'lurch', 'broken after a parry of ' + n); }
  add('lurch', 'broken', 'broken'); add('broken', 'broken2', 'dazed'); add('broken', 'haul', 'recover'); add('buckle', 'broken', 'wrath');
  for (const s of STRINGS) add('guard', seqOf(s.blows[0])[0], 'answered from its guard (no breath)');
  let n = 0; for (const [k, why] of pairs) { const [a, b] = k.split('>'); if (!KEYS[a] || !KEYS[b]) continue; const r = bad(a, b, /^(guard broken|broken after)/.test(why)); if (r.length) { n++; console.log(`FLIP ${a} → ${b} (${why}): ${r.join(', ')}`); } }
  console.log(`${pairs.size} transitions looked at, ${n} that turn over`);
}

if (on('--clips')) {
  for (const [name, clip] of Object.entries(CLIPS)) {
    if (!Number.isFinite(clip.dur) || clip.dur <= 0) continue;
    const m = new Motion().play(CLIPS.guard); m.update(0); m.play(clip, 0.2);
    const H = 1 / 240; let wR = [0, 0], wL = [0, 0], last = null, vL = 0, jL = [0, 0];
    for (let t = 0; t <= clip.dur + 1e-6; t += H) {
      const f = m.update(t === 0 ? 0 : H); rig.solve(framePose(f, m.q, S, { pos: [0, 0, 0], yaw: 0 }, feetOf(f))); const st = state();
      if (st.mR > wR[0]) wR = [st.mR, t]; if (st.mL > wL[0]) wL = [st.mL, t];
      if (last) { const v = V.dist(st.lf, last) / H; if (t > 2 * H) { const a = Math.abs(v - vL) / H; if (a > jL[0]) jL = [a, t]; } vL = v; } last = st.lf.slice();
    }
    console.log(`${name.padEnd(10)} ${r2(clip.dur)} s · worst miss R ${r3(wR[0])} L ${r3(wL[0])} · lantern foot's hardest change of speed ${Math.round(jL[0] / S)} @${r2(jL[1])}${wR[0] > 0.012 || wL[0] > 0.012 ? '  ← A HAND CANNOT REACH' : ''}${jL[0] / S > 262 ? '  ← JOLT' : ''}`);
  }
}
