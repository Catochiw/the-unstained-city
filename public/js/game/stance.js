// Stances and how they are strung together — the part every foe shares. A foe's own stances, blows, patterns and
// clips live in its moves module (moves.js for the warden, foes/<kind>.js for the others), built with these.
//
// A stance ("key") is written in the units of an ordinary man (the rig multiplies by its scale) and in plain terms:
//   hips  [x, y, z]  shift of the hips in the root frame (y < 0 sinks)        hipYaw / hipPitch / hipRoll   radians
//   spine [yaw, pitch, roll]  chest against the pelvis (yaw > 0 turns toward its left)      head [yaw, pitch]
//   grip  [x, y, z]  where the right hand holds the weapon, measured from the sternum
//   blade [x, y, z]  which way the weapon points                             edge [x, y, z]  which way its edge faces
//   left  'weapon' (the second hand on the same weapon) | { at:[x,y,z], fingers:[x,y,z], back:[x,y,z] } (a free hand,
//         or the hand that carries a shield / a second blade / a bell: what it carries rides in the hand's frame —
//         fingers is where the knuckles point, back where the back of the hand faces)
//   feet  { R:[x, z, yaw], L:[x, z, yaw] }  where the feet want to stand in the root frame (stepping gets them there)
//   air   { R:[lift, pitch], L:[…] }  a foot carried off the ground (a kick): metres up, toes down (+) or up (−)
//   gaze  false: the head is as written (head: [yaw, pitch]); otherwise it is turned to keep facing the pilgrim
// Everything is in the body's own compass: x toward ITS left (the player's right), y up, z toward the player.
// Directions named in the blows are the PLAYER's: a blow "from: 'left'" arrives from the player's left hand side.
import { V, Q } from './vec.js';
import { F, Clip, BLADE_LAG } from './motion.js';

export const D = Math.PI / 180;
const chestQ = (k) => Q.mul(Q.mul(Q.fromAxis([0, 1, 0], k.hipYaw), Q.mul(Q.fromAxis([1, 0, 0], k.hipPitch), Q.fromAxis([0, 0, 1], k.hipRoll))),
  Q.mul(Q.fromAxis([0, 1, 0], k.spine[0]), Q.mul(Q.fromAxis([1, 0, 0], k.spine[1]), Q.fromAxis([0, 0, 1], k.spine[2]))));
/**
 * A stance. The sword is WRITTEN in the body's own compass — x toward the warden's left (the player's right), y up,
 * z toward the player, measured from the sternum — because that is how it is seen; it is KEPT in the chest frame
 * (`grip`, `wq`, and the flat frame `f`), so that between two stances the arms travel with the turning chest.
 */
export const K = (o) => {
  const k = { hips: [0, -0.05, 0], hipYaw: 0, hipPitch: 0, hipRoll: 0, spine: [0, 0.06, 0], head: [0, 0], left: 'weapon', feet: { R: [-0.2, -0.2, -32 * D], L: [0.17, 0.2, 8 * D] }, ...o };
  // its eyes stay on the pilgrim: unless a stance says otherwise (gaze: false — it is hurt, or kneeling), the head is
  // turned back against whatever the hips and chest are doing
  if (o.gaze !== false) k.head = [Math.max(-1.05, Math.min(1.05, -(k.hipYaw + k.spine[0]) * 0.86)), Math.max(-0.5, Math.min(0.5, -(k.hipPitch + k.spine[1]) * 0.72))];
  const inv = Q.conj(chestQ(k));
  k.grip = Q.rot(inv, k.grip); k.wq = Q.mul(inv, Q.look(V.norm(k.blade), k.edge));
  if (k.left !== 'weapon') k.left = { at: Q.rot(inv, k.left.at), fingers: Q.rot(inv, k.left.fingers), back: Q.rot(inv, k.left.back) };
  const f = new Float64Array(F.N), gl = V.len(k.grip);
  f.set(k.hips, F.HIPS); f[F.HIPROT] = k.hipYaw; f[F.HIPROT + 1] = k.hipPitch; f[F.HIPROT + 2] = k.hipRoll; f.set(k.spine, F.SPINE); f.set(k.head, F.HEAD);
  f.set(V.mul(k.grip, 1 / (gl || 1)), F.GDIR); f[F.GLEN] = gl; f.set(Q.rot(k.wq, [0, 1, 0]), F.BLADE); f.set(Q.rot(k.wq, [1, 0, 0]), F.EDGE);
  f.set(k.feet.R, F.FEET); f.set(k.feet.L, F.FEET + 3);
  if (k.left === 'weapon') { f[F.LW] = 1; f.set([0.3, -0.36, 0.2], F.LAT); f.set([0, -1, 0.2], F.LFING); f.set([1, 0, 0.3], F.LBACK); }
  else { f[F.LW] = 0; f.set(k.left.at, F.LAT); f.set(k.left.fingers, F.LFING); f.set(k.left.back, F.LBACK); }
  if (k.air) { const a = k.air; f[F.AIR] = a.R ? a.R[0] : 0; f[F.AIR + 1] = a.R ? a.R[1] : 0; f[F.AIR + 2] = a.L ? a.L[0] : 0; f[F.AIR + 3] = a.L ? a.L[1] : 0; }
  k.f = f;
  return k;
};


/**
 * Lay a string of blows out as one clip. set: the foe's moves ({ KEYS, BLOWS }). o: { from: stance it starts in (default the guard), chained: the first blow is
 * gathered as fast as a later one (it follows a parried blow), beats, tempo: 1 = unhurried; smaller is quicker }.
 * The clip's marks, one per blow: { name, b, tStart, tWind (the wind-up is reached), tRelease (it lets go), tHit, tDone }.
 */
export function buildString(set, blows, o = {}) {
  const { KEYS, BLOWS } = set;
  const tempo = o.tempo ?? 1, quick = o.quick ?? 1, keys = [{ t: 0, k: o.from || KEYS.guard, tan: 0 }], marks = []; let t = 0;      // (quick: a factor on each strike, from letting go to arriving — a foe of high rank lets go faster)
  blows.forEach((name, i) => {
    const b = BLOWS[name], beat = (o.beats && o.beats[i]) || 1, chained = i > 0 || !!o.chained, last = i === blows.length - 1, kk = b.keys.map((n) => (n ? KEYS[n] : null));
    const lead = (chained ? (b.lead2 ?? Math.max(0.4, b.lead - 0.18)) : b.lead) * tempo, hold = (b.hold ?? (chained ? 0.2 : 0.3)) * beat * tempo * (b.heavy ? 1.15 : 1), tStart = t;
    if (!chained && KEYS.gather) keys.push({ t: t + lead * 0.42, k: KEYS.gather });                                   // the breath before: a foot back, the sword off its guard
    const strike = b.strike * quick, tW = t + lead, tR = tW + hold, tH = tR + strike, tT = tH + (b.through ?? 0.15), tS = tT + (last ? (b.rest ?? 0.4) : (b.rest2 ?? 0.13));
    keys.push({ t: tW, k: kk[0] }, { t: tR, k: kk[1] });
    if (kk[2]) keys.push({ t: tR + strike * 0.56, k: kk[2] });
    keys.push({ t: tH, k: kk[3] }, { t: tT, k: kk[4] }, { t: tS, k: kk[5] });
    marks.push({ name, b, tStart, tWind: tW, tRelease: tR, tHit: tH + BLADE_LAG, tDone: tS }); t = tS;
  });
  if (KEYS.haul) keys.push({ t: t + 0.3, k: KEYS.haul }); keys.push({ t: t + 0.66, k: KEYS.guard, tan: 0 });
  return new Clip(keys, { flow: true, marks, name: blows.join(' ') });
}

/** Clip makers over a foe's stances: one(name, key, o) holds a stance, seq(name, [[t, 'key', tan?] …], o) runs through several, still(key) holds one for a look. */
export function clipKit(KEYS) {
  const one = (name, k, o) => new Clip([{ t: 0, k }], { name, ...o });
  return { one, seq: (name, list, o) => new Clip(list.map(([t, k, tan]) => ({ t, k: KEYS[k], tan })), { name, ...o }), still: (key) => (KEYS[key] ? one(key, KEYS[key]) : null), sway: (name, a, b, period) => new Clip([{ t: 0, k: KEYS[a] }, { t: 1, k: KEYS[b] }], { name, sway: period }) };
}



const qOf = (yaw, pitch, roll) => Q.mul(Q.fromAxis([0, 1, 0], yaw), Q.mul(Q.fromAxis([1, 0, 0], pitch), Q.fromAxis([0, 0, 1], roll)));
/**
 * Turn a frame into the rig's pose (see rig.js). `q`: the sword's orientation in the chest frame; `scale`: the rig's;
 * root and feet come from the body's own motion; extra: small additions from breath, sway and knocks.
 */
export function framePose(f, q, scale, root, feet, extra = {}) {
  const s = scale, eh = extra.hips || [0, 0, 0], eg = extra.grip || [0, 0, 0];
  const gd = V.norm([f[F.GDIR], f[F.GDIR + 1], f[F.GDIR + 2]]), gl = f[F.GLEN];
  let left = 'weapon';
  if (f[F.LW] < 0.999) {
    const Y = V.norm([f[F.LFING], f[F.LFING + 1], f[F.LFING + 2]]), bk = [f[F.LBACK], f[F.LBACK + 1], f[F.LBACK + 2]]; let Z = V.sub(bk, V.mul(Y, V.dot(bk, Y))); Z = V.norm(Z); const X = V.cross(Y, Z);
    left = { pos: V.mul([f[F.LAT], f[F.LAT + 1], f[F.LAT + 2]], s), rot: Q.fromM3([X[0], X[1], X[2], Y[0], Y[1], Y[2], Z[0], Z[1], Z[2]]), w: f[F.LW] };
  }
  return { root, hips: { off: V.mul([f[0] + eh[0], f[1] + eh[1], f[2] + eh[2]], s), rot: qOf(f[F.HIPROT] + (extra.hipYaw || 0), f[F.HIPROT + 1] + (extra.hipPitch || 0), f[F.HIPROT + 2] + (extra.hipRoll || 0)) },
    spine: qOf(f[F.SPINE] + (extra.spineYaw || 0), f[F.SPINE + 1] + (extra.breath || 0) + (extra.spinePitch || 0), f[F.SPINE + 2] + (extra.spineRoll || 0)),
    head: Q.mul(Q.fromAxis([0, 1, 0], f[F.HEAD] + (extra.headYaw || 0)), Q.fromAxis([1, 0, 0], f[F.HEAD + 1] + (extra.headPitch || 0))),
    weapon: { pos: V.mul([gd[0] * gl + eg[0], gd[1] * gl + eg[1], gd[2] * gl + eg[2]], s), rot: q }, left, feet };
}
/** A stance as a pose, standing still. */
export function toPose(k, scale, root, feet, extra = {}) { return framePose(k.f, k.wq, scale, root, feet, extra); }
