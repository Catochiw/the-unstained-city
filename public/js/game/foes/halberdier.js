// The halberdier of the long bridge: its body language. (How stances are written: ../stance.js; the worked example: ../moves.js.)
//
// The long one. It fights from the end of its haft and no nearer, and the haft never stops turning: as the head goes
// back the butt comes forward, a mow carries round into the next one from the other side and up into a chop. It is a
// left-handed spearman — right foot and right fist forward, the left fist back at the butt — and the butt's home is its
// left hip: everything it does keeps the haft's long tail on that side of its body or out in front of it, never
// through it. It has two holds. The long one, fists three spans apart (guard, thrust, the mow from its right, chop,
// the stroke of the butt, every ward); and the couch, the left fist slid up to lie behind the right and the haft locked
// under the left arm like a lance (the mow from its left, the reap): then it does not swing the halberd, it turns, and
// the whole length of it comes across with the turning.
//
// What the pilgrim reads, before each blow lets go:
//   thrust   the body turned side-on and sunk, the haft drawn back level along the left hip, the spike at their face
//   mow      from its right: the body turned away, the haft carried back LEVEL behind the right shoulder, the butt toward them;
//            from its left: the body wound round the other way, the haft couched level under the arm, the crescent out wide
//   chop     the haft stood upright at its left shoulder, the crescent against the sky
//   reap     a deep crouch, the haft couched and sloping down past their feet
//   butt     both fists low at the right hip, the head gone behind him: no steel in sight, the shoe end pointing at them
import { K, D, buildString as build, clipKit } from '../stance.js';
import { V, Q } from '../vec.js';

// the rig's fist and left shoulder (units of an ordinary man), for the short hold
const FIST = [0, 0.0952, -0.0403], SHOULDER = 0.232;
const chestOf = (o) => { const sp = o.spine || [0, 0.06, 0], ax = (a, r) => Q.fromAxis(a, r || 0); return Q.mul(Q.mul(ax([0, 1, 0], o.hipYaw), Q.mul(ax([1, 0, 0], o.hipPitch), ax([0, 0, 1], o.hipRoll))), Q.mul(ax([0, 1, 0], sp[0]), Q.mul(ax([1, 0, 0], sp[1]), ax([0, 0, 1], sp[2])))); };
/**
 * A stance in the short hold: the left fist closed on the haft `s` from the right fist (negative: toward the butt; the
 * long hold, the rig's own, is 0.6 toward the butt). It is written the way a free hand is written, and computed the way
 * the rig closes a fist on a haft, so the hand lies on the wood. (Exported, with the feet below, for the lookout's own stances.)
 */
export const KS = (o, s = -0.22) => {
  const X = V.norm(o.blade), c = V.add(o.grip, V.mul(X, s)), sh = Q.rot(chestOf(o), [SHOULDER, 0, 0]);
  let d = V.sub(sh, c); d = V.norm(V.sub(d, V.mul(X, V.dot(d, X)))); const w = V.cross(X, d), n = Math.hypot(FIST[1], FIST[2]);
  const Y = V.add(V.mul(d, -FIST[1] / n), V.mul(w, FIST[2] / n)), Z = V.cross(X, Y);
  return K({ ...o, left: { at: V.sub(c, V.add(V.mul(Y, FIST[1]), V.mul(Z, FIST[2]))), fingers: Y, back: Z } });
};
/** The haft couched like a lance under the left arm: `along` is where it points in the CHEST's own frame, the right fist `d` along it from the armpit; the body's turning does the rest. */
const ARMPIT = [0.27, -0.14, -0.02], couch = (o, along, d = 0.5) => { const q = chestOf(o), b = V.norm(along); return KS({ ...o, blade: Q.rot(q, b), grip: Q.rot(q, V.add(ARMPIT, V.mul(b, d))) }); };
// where the feet stand: on guard (right foot forward), and after each kind of step
export const F_GUARD = { R: [-0.13, 0.24, -6 * D], L: [0.2, -0.22, 40 * D] }, F_BACK = { R: [-0.1, 0.16, -2 * D], L: [0.22, -0.36, 42 * D] }, F_LUNGE = { R: [-0.13, 0.76, -2 * D], L: [0.2, -0.3, 46 * D] };
const F_TURNR = { R: [-0.27, -0.3, -46 * D], L: [0.15, 0.2, 4 * D] }, F_STEPL = { R: [-0.23, -0.2, -32 * D], L: [0.2, 0.56, 6 * D] };            // turned to its right, the left foot leading; that foot gone in
const F_WOUND = { R: [-0.13, 0.2, -4 * D], L: [0.24, -0.26, 44 * D] };                                                                            // wound round to its left, the right foot leading
const F_HALF = { R: [-0.14, 0.08, -8 * D], L: [0.2, -0.24, 40 * D] }, F_CHOP = { R: [-0.14, 0.62, -4 * D], L: [0.2, -0.26, 42 * D] }, F_LOW = { R: [-0.16, 0.4, -6 * D], L: [0.24, -0.24, 40 * D] };

export const KEYS = {
  // the guard: the haft across the body from the left hip, the spike toward the pilgrim's face (held to its right: it must not cross its own face)
  guard: K({ hips: [0, -0.07, 0], hipYaw: 12 * D, spine: [8 * D, 0.08, 0], grip: [-0.02, -0.24, 0.48], blade: [-0.42, 0.42, 0.8], edge: [0.35, -0.85, 0.4], feet: F_GUARD }),
  // the breath before a string: the spike lifts off its line, the right foot comes back
  gather: K({ hips: [0, -0.1, -0.08], hipYaw: 14 * D, spine: [10 * D, 0.06, 0], grip: [-0.03, -0.22, 0.42], blade: [-0.4, 0.58, 0.71], edge: [0.35, -0.75, 0.55], feet: { R: [-0.14, 0.06, -8 * D], L: [0.2, -0.28, 42 * D] } }),
  // the sentry at port arms, the crescent flat against the sky; a breath of it; and the haft coming down off the shoulder
  port: K({ hips: [0, 0, 0], spine: [0, 0, 0], grip: [-0.22, -0.05, 0.28], blade: [-0.629, 0.765, 0.136], edge: [-1, 0, 0.25], feet: { R: [-0.15, 0, -14 * D], L: [0.15, 0, 14 * D] } }),
  port2: K({ hips: [0.012, -0.004, 0], spine: [1.5 * D, 0.012, 0], grip: [-0.215, -0.056, 0.282], blade: [-0.61, 0.78, 0.13], edge: [-1, 0, 0.25], feet: { R: [-0.15, 0, -14 * D], L: [0.15, 0, 14 * D] } }),
  lower: K({ hips: [0, -0.04, 0.04], hipYaw: 6 * D, spine: [4 * D, 0.04, 0], grip: [-0.14, -0.14, 0.4], blade: [-0.56, 0.62, 0.55], edge: [-0.3, -0.6, 0.74], feet: { R: [-0.14, 0.14, -8 * D], L: [0.18, -0.1, 26 * D] } }),

  // ── thrust: side-on and sunk, the haft drawn back level along the left hip; then the whole body behind the spike
  thrust_w1: K({ hips: [0.03, -0.15, -0.12], hipYaw: 18 * D, spine: [14 * D, 0.1, 0], grip: [0.2, -0.4, 0.2], blade: [-0.17, 0.16, 0.972], edge: [-1, 0, 0.1], feet: F_BACK }),
  thrust_w2: K({ hips: [0.04, -0.18, -0.17], hipYaw: 22 * D, spine: [18 * D, 0.12, 0], grip: [0.22, -0.4, 0.14], blade: [-0.18, 0.16, 0.97], edge: [-1, 0, 0.1], feet: F_BACK }),
  thrust_hit: K({ hips: [-0.02, -0.2, 0.24], hipYaw: 16 * D, spine: [26 * D, 0.3, 0], grip: [0.12, -0.31, 0.61], blade: [-0.2, 0.08, 0.977], edge: [-1, 0, 0.1], feet: F_LUNGE }),
  thrust_through: K({ hips: [-0.02, -0.21, 0.26], hipYaw: 17 * D, spine: [27 * D, 0.32, 0], grip: [0.11, -0.32, 0.64], blade: [-0.2, 0.06, 0.978], edge: [-1, 0, 0.1], feet: F_LUNGE }),
  thrust_settle: K({ hips: [0, -0.17, 0.16], hipYaw: 14 * D, spine: [16 * D, 0.2, 0], grip: [0.08, -0.3, 0.5], blade: [-0.3, 0.16, 0.94], edge: [-0.9, -0.4, 0.1], feet: F_LUNGE }),

  // ── mow from the player's left: the long hold. Carried back level behind its right shoulder, the body turned away, the butt
  //    toward the pilgrim; it comes round wide and lands on the middle, along the same line the thrust ends on
  mowL_w1: K({ hips: [-0.05, -0.08, -0.1], hipYaw: -16 * D, spine: [-26 * D, 0.02, -0.03], grip: [-0.34, 0.02, -0.02], blade: [-0.72, 0.1, -0.68], edge: [-0.68, 0, 0.72], feet: F_TURNR }),
  mowL_w2: K({ hips: [-0.07, -0.1, -0.14], hipYaw: -20 * D, spine: [-32 * D, 0, -0.05], grip: [-0.38, 0.04, -0.1], blade: [-0.62, 0.1, -0.78], edge: [-0.78, 0, 0.62], feet: F_TURNR }),
  mowL_via: K({ hips: [-0.01, -0.13, 0.05], hipYaw: -2 * D, spine: [-4 * D, 0.14, 0], grip: [-0.32, -0.12, 0.36], blade: [-0.93, 0.02, 0.37], edge: [0.37, 0, 0.93], feet: { R: [-0.25, -0.24, -38 * D], L: [0.18, 0.42, 6 * D] } }),
  mowL_hit: K({ hips: [0.03, -0.18, 0.22], hipYaw: 10 * D, spine: [16 * D, 0.3, 0.03], grip: [0, -0.38, 0.56], blade: [-0.36, 0, 0.93], edge: [0.93, 0, 0.36], feet: F_STEPL }),
  mowL_through: K({ hips: [0.05, -0.2, 0.24], hipYaw: 14 * D, spine: [24 * D, 0.34, 0.05], grip: [0.15, -0.36, 0.6], blade: [-0.12, 0.02, 0.99], edge: [0.99, 0, 0.12], feet: F_STEPL }),
  mowL_settle: K({ hips: [0.04, -0.19, 0.18], hipYaw: 14 * D, spine: [18 * D, 0.24, 0.03], grip: [0.12, -0.36, 0.54], blade: [-0.22, 0.06, 0.974], edge: [0.97, 0, 0.22], feet: F_STEPL }),

  // ── mow from the player's right: the haft couched level under the left arm, the body wound far round to its left;
  //    it does not swing it — it turns, and the whole length of the halberd comes across with the turning
  mowR_w1: couch({ hips: [0.05, -0.1, -0.08], hipYaw: 28 * D, spine: [38 * D, 0.04, 0.03], edge: [-1, 0, 0.3], feet: F_WOUND }, [-0.3, 0, 0.954], 0.5),
  mowR_w2: couch({ hips: [0.07, -0.12, -0.12], hipYaw: 30 * D, spine: [42 * D, 0.02, 0.04], edge: [-1, 0, 0.3], feet: F_WOUND }, [-0.28, 0, 0.96], 0.48),
  mowR_via: couch({ hips: [0.02, -0.14, 0.08], hipYaw: 20 * D, spine: [30 * D, 0.14, 0.02], edge: [-1, 0, 0.3], feet: { R: [-0.18, 0.12, -14 * D], L: [0.22, 0.2, 20 * D] } }, [-0.3, 0, 0.954], 0.54),
  mowR_hit: couch({ hips: [0, -0.17, 0.28], hipYaw: 10 * D, spine: [16 * D, 0.24, 0], edge: [-1, 0, 0.3], feet: F_STEPL }, [-0.3, 0.02, 0.954], 0.62),
  mowR_through: couch({ hips: [-0.03, -0.19, 0.3], hipYaw: 2 * D, spine: [6 * D, 0.28, -0.03], edge: [-1, 0, 0.3], feet: F_STEPL }, [-0.3, 0, 0.954], 0.6),
  mowR_settle: couch({ hips: [-0.04, -0.19, 0.24], hipYaw: -4 * D, spine: [-4 * D, 0.24, -0.04], edge: [-1, 0, 0.3], feet: F_STEPL }, [-0.3, -0.04, 0.953], 0.54),

  // ── chop: the haft stood upright at its left shoulder (outside the brim), the crescent against the sky; then down to the paving
  chop_w1: KS({ hips: [0, -0.02, -0.08], hipYaw: 8 * D, spine: [12 * D, -0.08, 0], grip: [0.3, 0.14, 0.04], blade: [-0.04, 0.985, -0.17], edge: [0, 0.17, 1], feet: F_HALF }),
  chop_w2: KS({ hips: [0, 0, -0.13], hipYaw: 10 * D, spine: [14 * D, -0.16, 0], grip: [0.31, 0.18, -0.02], blade: [-0.03, 0.95, -0.31], edge: [0, 0.31, 0.95], feet: F_HALF }),
  chop_via: KS({ hips: [0, -0.08, 0.05], hipYaw: 10 * D, spine: [16 * D, 0.08, 0], grip: [0.3, 0.2, 0.34], blade: [-0.1, 0.78, 0.61], edge: [0, -0.61, 0.78], feet: { R: [-0.14, 0.4, -6 * D], L: [0.2, -0.24, 40 * D] } }),
  chop_hit: KS({ hips: [0, -0.22, 0.22], hipYaw: 12 * D, spine: [18 * D, 0.4, 0], grip: [0.26, -0.2, 0.48], blade: [-0.2, -0.3, 0.93], edge: [0, -0.95, -0.3], feet: F_CHOP }),
  chop_through: KS({ hips: [0, -0.34, 0.28], hipYaw: 12 * D, spine: [18 * D, 0.62, 0], grip: [0.201, -0.483, 0.314], blade: [-0.209, -0.605, 0.768], edge: [0, -0.78, -0.62], feet: F_CHOP }),
  chop_settle: KS({ hips: [0, -0.36, 0.26], hipYaw: 12 * D, spine: [18 * D, 0.64, 0], grip: [0.206, -0.471, 0.292], blade: [-0.224, -0.595, 0.772], edge: [0, -0.79, -0.61], feet: F_CHOP }),

  // ── reap: a deep crouch turned to its right, the haft couched under the left arm and laid out low past the pilgrim's feet;
  //    then the body turns back and rakes it across, the beak leading
  reap_w1: couch({ hips: [-0.03, -0.34, 0.06], hipYaw: -12 * D, spine: [-16 * D, 0.44, -0.03], edge: [-1, 0, 0], feet: F_LOW }, [-0.3, -0.16, 0.94]),
  reap_w2: couch({ hips: [-0.04, -0.38, 0.1], hipYaw: -14 * D, spine: [-20 * D, 0.48, -0.04], edge: [-1, 0, 0], feet: F_LOW }, [-0.3, -0.16, 0.94]),
  reap_via: couch({ hips: [0, -0.38, 0.14], hipYaw: -2 * D, spine: [-4 * D, 0.5, 0], edge: [-1, 0, 0], feet: F_LOW }, [-0.3, -0.16, 0.94]),
  reap_hit: couch({ hips: [0.03, -0.38, 0.16], hipYaw: 6 * D, spine: [10 * D, 0.5, 0.02], edge: [-1, 0, 0], feet: F_LOW }, [-0.3, -0.16, 0.94]),
  reap_through: couch({ hips: [0.06, -0.36, 0.12], hipYaw: 12 * D, spine: [20 * D, 0.46, 0.05], edge: [-1, 0, 0], feet: F_LOW }, [-0.28, -0.14, 0.95]),
  reap_settle: couch({ hips: [0.07, -0.33, 0.08], hipYaw: 14 * D, spine: [24 * D, 0.42, 0.06], edge: [-1, 0, 0], feet: F_LOW }, [-0.28, -0.12, 0.953]),

  // ── the stroke of the butt: the haft level at the right hip, the head gone back behind him as the shoe end comes forward — not the blade
  butt_w1: K({ hips: [-0.02, -0.12, -0.08], hipYaw: -10 * D, spine: [-10 * D, 0.06, 0], grip: [-0.3, -0.42, -0.2], blade: [-0.34, 0.03, -0.94], edge: [0.2, -0.95, 0], feet: { R: [-0.22, -0.16, -30 * D], L: [0.16, 0.18, 6 * D] } }),
  butt_w2: K({ hips: [-0.03, -0.14, -0.12], hipYaw: -12 * D, spine: [-12 * D, 0.06, 0], grip: [-0.32, -0.42, -0.27], blade: [-0.32, 0.03, -0.95], edge: [0.2, -0.95, 0], feet: { R: [-0.22, -0.16, -30 * D], L: [0.16, 0.18, 6 * D] } }),
  butt_hit: K({ hips: [0.02, -0.18, 0.34], hipYaw: -14 * D, spine: [-18 * D, 0.24, 0], grip: [-0.22, -0.37, 0.07], blade: [-0.4, 0.05, -0.915], edge: [0.2, -0.95, 0], feet: { R: [-0.22, -0.2, -30 * D], L: [0.18, 0.72, 4 * D] } }),
  butt_through: K({ hips: [0.02, -0.19, 0.36], hipYaw: -15 * D, spine: [-19 * D, 0.26, 0], grip: [-0.21, -0.37, 0.1], blade: [-0.4, 0.05, -0.915], edge: [0.2, -0.95, 0], feet: { R: [-0.22, -0.2, -30 * D], L: [0.18, 0.72, 4 * D] } }),
  butt_settle: K({ hips: [0, -0.14, 0.22], hipYaw: -10 * D, spine: [-14 * D, 0.14, 0], grip: [-0.3, -0.36, -0.08], blade: [-0.45, 0.2, -0.87], edge: [0.2, -0.9, -0.3], feet: { R: [-0.22, -0.2, -30 * D], L: [0.18, 0.72, 4 * D] } }),

  // ── the rising cut (a rank's craft): turned to its right, the head of the halberd dragged back along the paving until it lies
  //    behind its right heel, the haft sloping steeply up across its body to the butt before its left shoulder — the chop stood on
  //    its head. Then the head comes up off the stones, forward and up across the pilgrim from their lower left, and on up to
  //    stand high at its left; the hands turn the haft as it rises, so the crescent ends facing its right, where every next blow wants it
  rise_w1: K({ hips: [-0.04, -0.14, -0.08], hipYaw: -14 * D, spine: [-18 * D, 0.14, -0.03], grip: [-0.3, -0.34, 0.04], blade: [-0.32, -0.6, -0.73], edge: [0, -0.73, 0.69], feet: F_TURNR }),
  rise_w2: K({ hips: [-0.05, -0.18, -0.1], hipYaw: -18 * D, spine: [-24 * D, 0.18, -0.04], grip: [-0.32, -0.38, 0], blade: [-0.28, -0.66, -0.7], edge: [0, -0.72, 0.69], feet: F_TURNR }),
  rise_via: K({ hips: [-0.01, -0.16, 0.06], hipYaw: -4 * D, spine: [-6 * D, 0.16, -0.01], grip: [-0.26, -0.34, 0.32], blade: [-0.42, -0.52, 0.74], edge: [0.2, 0.85, 0.5], feet: { R: [-0.25, -0.24, -38 * D], L: [0.18, 0.42, 6 * D] } }),
  rise_hit: K({ hips: [0.03, -0.18, 0.2], hipYaw: 8 * D, spine: [12 * D, 0.24, 0.03], grip: [-0.06, -0.28, 0.56], blade: [0.02, -0.3, 0.95], edge: [0.15, 0.93, 0.3], feet: F_STEPL }),
  rise_through: K({ hips: [0.05, -0.16, 0.22], hipYaw: 14 * D, spine: [22 * D, 0.12, 0.04], grip: [0.1, -0.12, 0.5], blade: [0.38, 0.62, 0.69], edge: [-0.5, 0.65, -0.2], feet: F_STEPL }),
  rise_settle: K({ hips: [0.04, -0.15, 0.18], hipYaw: 14 * D, spine: [18 * D, 0.1, 0.03], grip: [0.12, -0.08, 0.44], blade: [0.3, 0.8, 0.52], edge: [-0.9, 0.3, 0.1], feet: F_STEPL }),

  // ── answers to the pilgrim's swings: the haft set in their way — sloped upright at its right, at its left, across high, across low
  blockR: K({ hips: [0, -0.1, -0.04], hipYaw: 8 * D, spine: [-4 * D, 0.04, 0], grip: [-0.3, 0.12, 0.38], blade: [-0.45, 0.85, 0.27], edge: [-0.6, -0.5, 0.6], feet: F_GUARD }),
  blockL: K({ hips: [0, -0.1, -0.04], hipYaw: 12 * D, spine: [12 * D, 0.04, 0], grip: [0.2, 0.2, 0.36], blade: [-0.04, 0.886, 0.462], edge: [0.6, -0.3, 0.6], feet: F_GUARD }),
  blockHigh: K({ hips: [0, -0.12, -0.04], hipYaw: 10 * D, spine: [4 * D, -0.04, 0], grip: [-0.28, 0.3, 0.42], blade: [-0.9, 0.3, 0.3], edge: [0.2, 0.9, 0.4], feet: F_GUARD }),
  blockLow: K({ hips: [0, -0.16, -0.04], hipYaw: 10 * D, spine: [4 * D, 0.16, 0], grip: [-0.3, -0.5, 0.42], blade: [-0.8, -0.25, 0.55], edge: [0.1, -0.9, 0.4], feet: F_GUARD }),

  // its blow has been beaten aside: the haft knocked wide and both arms dragged after it, the chest open, a step lost
  thrownL: K({ gaze: false, hips: [-0.06, -0.14, -0.2], hipYaw: -14 * D, spine: [-26 * D, -0.18, -0.12], head: [12 * D, -0.2], grip: [-0.46, 0.06, 0], blade: [-0.8, 0.5, -0.33], edge: [0.3, 0, 0.95], feet: { R: [-0.3, -0.36, -40 * D], L: [0.2, 0.06, 12 * D] } }),
  thrownR: couch({ gaze: false, hips: [0.06, -0.14, -0.2], hipYaw: 22 * D, spine: [30 * D, -0.18, 0.1], head: [-14 * D, -0.2], edge: [-1, 0, 0.3], feet: { R: [-0.22, -0.3, -30 * D], L: [0.26, 0.02, 20 * D] } }, [-0.12, 0.42, 0.9]),
  thrownUp: K({ gaze: false, hips: [0, -0.1, -0.22], hipYaw: 8 * D, spine: [10 * D, -0.3, 0], head: [0, -0.28], grip: [0.28, 0.32, -0.06], blade: [0.1, 0.8, -0.59], edge: [0, 0.6, 0.8], feet: { R: [-0.2, -0.2, -24 * D], L: [0.22, -0.3, 40 * D] } }),
  thrownT: K({ gaze: false, hips: [-0.04, -0.14, -0.14], hipYaw: 4 * D, spine: [-10 * D, -0.1, -0.08], head: [8 * D, -0.16], grip: [-0.3, -0.26, 0.4], blade: [-0.75, 0.3, 0.59], edge: [0.3, -0.8, 0.5], feet: { R: [-0.16, 0.2, -10 * D], L: [0.2, -0.3, 44 * D] } }),

  // its guard is broken. The head of the halberd drops to the paving and its weight pulls him forward; he hangs on the
  // haft like a man on a staff — it runs up past his left shoulder, his head hanging beside it — and sways there from
  // one foot to the other. (Forward and down — never back.)
  lurch: K({ gaze: false, hips: [0, -0.18, 0.16], hipYaw: 12 * D, hipPitch: 0.08, spine: [8 * D, 0.34, -0.03], head: [-6 * D, 0.2], grip: [0.2, -0.22, 0.42], blade: [-0.15, -0.63, 0.76], edge: [0, -0.77, -0.63], feet: { R: [-0.2, 0.34, -8 * D], L: [0.22, -0.2, 36 * D] } }),
  broken: K({ gaze: false, hips: [-0.02, -0.28, 0.14], hipYaw: 12 * D, hipPitch: 0.1, spine: [8 * D, 0.5, -0.06], head: [-10 * D, 0.36], grip: [0.2, -0.3, 0.42], blade: [-0.15, -0.79, 0.59], edge: [0, -0.6, -0.8], feet: { R: [-0.2, 0.34, -8 * D], L: [0.22, -0.2, 36 * D] } }),
  broken2: K({ gaze: false, hips: [0.06, -0.3, 0.2], hipYaw: 16 * D, hipPitch: 0.09, spine: [12 * D, 0.5, 0.04], head: [4 * D, 0.42], grip: [0.14, -0.3, 0.38], blade: [-0.15, -0.79, 0.59], edge: [0, -0.6, -0.8], feet: { R: [-0.2, 0.34, -8 * D], L: [0.22, -0.2, 36 * D] } }),
  // driven down by the strike of wrath: knees gone, folded over the haft
  buckle: K({ gaze: false, hips: [0, -0.42, 0.06], hipYaw: 12 * D, hipPitch: 0.14, spine: [8 * D, 0.5, -0.03], head: [0, 0.38], grip: [0.18, -0.22, 0.37], blade: [-0.16, -0.74, 0.65], edge: [0, -0.66, -0.74], feet: { R: [-0.22, 0.28, -10 * D], L: [0.24, -0.16, 34 * D] } }),
  // coming back to itself: the haft hauled in across the body
  haul: K({ hips: [0, -0.14, -0.04], hipYaw: 12 * D, spine: [8 * D, 0.16, 0], grip: [-0.02, -0.3, 0.42], blade: [-0.27, 0.2, 0.42], edge: [0.2, -0.95, 0.2], feet: F_GUARD }),
  // a stage of the fight ends: the butt grounded, both fists on the haft, bowed over it while the fire gathers — then the halberd shaken at the sky in both fists
  surge: KS({ gaze: false, hips: [0, -0.42, 0], spine: [0, 0.34, 0], head: [0, 0.4], grip: [-0.04, -0.46, 0.42], blade: [0, 1, 0.02], edge: [1, 0, 0], feet: { R: [-0.22, 0.14, -14 * D], L: [0.22, -0.16, 30 * D] } }, 0.24),
  roar: K({ gaze: false, hips: [0, -0.02, -0.06], hipYaw: 6 * D, spine: [8 * D, -0.26, 0], head: [0, -0.3], grip: [0.2, 0.4, 0.2], blade: [0.1, 0.98, -0.16], edge: [0, 0.16, 1], feet: { R: [-0.2, 0.1, -14 * D], L: [0.22, -0.16, 34 * D] } }),
  // struck by something it could not ward (a spell): doubled over it for an instant
  flinch: K({ gaze: false, hips: [0, -0.16, -0.14], hipYaw: 8 * D, spine: [6 * D, 0.26, 0.04], head: [0, 0.3], grip: [-0.06, -0.3, 0.4], blade: [-0.5, 0.5, 0.7], edge: [0.3, -0.8, 0.5], feet: F_GUARD }),
};

/**
 * Blows (see ../moves.js for every field). Reach is measured to where the steel truly is when it arrives: the spike of
 * a thrust goes a pace farther than the crescent of a mow. It never lunges nearer than `tune.gap`: it keeps the pilgrim
 * at the end of the haft, and what the pilgrim does inside the haft is answered with the butt.
 */
export const BLOWS = {
  thrust: { name: '刺', from: 'thrust', keys: ['thrust_w1', 'thrust_w2', null, 'thrust_hit', 'thrust_through', 'thrust_settle'], thrown: 'thrownT', stagger: 'staggerT', strike: 0.34, lead: 0.7, lunge: 1.3, step: 'R',
    reach: 3.75, arc: 0.3, band: [0.7, 2.6], parry: ['K', 'I', 'J', 'L'], block: true, power: 1.1 },
  mowL: { name: '左扫', from: 'left', keys: ['mowL_w1', 'mowL_w2', 'mowL_via', 'mowL_hit', 'mowL_through', 'mowL_settle'], thrown: 'thrownL', stagger: 'staggerL', strike: 0.4, lead: 0.76, lunge: 1.0, step: 'L',
    reach: 3.4, arc: 1.2, band: [0.9, 2.4], parry: ['J', 'I'], block: true, power: 1.0 },
  mowR: { name: '右扫', from: 'right', keys: ['mowR_w1', 'mowR_w2', 'mowR_via', 'mowR_hit', 'mowR_through', 'mowR_settle'], thrown: 'thrownR', stagger: 'staggerR', strike: 0.42, lead: 0.8, lunge: 1.0, step: 'L',
    reach: 3.2, arc: 1.2, band: [0.9, 2.4], parry: ['L', 'I'], block: true, power: 1.0 },
  chop: { name: '劈', from: 'up', keys: ['chop_w1', 'chop_w2', 'chop_via', 'chop_hit', 'chop_through', 'chop_settle'], thrown: 'thrownUp', stagger: 'staggerUp', strike: 0.44, lead: 0.82, lunge: 0.9, step: 'R', heavy: true, slam: 'ground',
    reach: 3.4, arc: 0.36, band: [0, 3.4], parry: ['I', 'J', 'L'], block: true, power: 1.35 },
  reap: { name: '钩', from: 'down', keys: ['reap_w1', 'reap_w2', 'reap_via', 'reap_hit', 'reap_through', 'reap_settle'], thrown: 'thrownL', stagger: 'staggerL', strike: 0.4, lead: 0.74, lunge: 0.8, step: 'R',
    reach: 3.2, arc: 1.1, band: [0, 0.45], parry: ['K', 'J'], block: false, power: 0.9 },
  butt: { name: '鐏', from: 'body', keys: ['butt_w1', 'butt_w2', null, 'butt_hit', 'butt_through', 'butt_settle'], thrown: 'thrownL', stagger: 'stagger', strike: 0.3, lead: 0.46, hold: 0.16, lunge: 0.7, gap: 1.75, step: 'L',
    reach: 2.63, arc: 0.5, band: [0.5, 2.2], parry: null, block: true, power: 0.6, shove: 8.5 },
  // the rising cut: from the pilgrim's lower left, up across them — met by a swing down onto it (K) or toward where it comes from (J).
  // It rises through the body's middle, so it is no use leaping it: that is what the reap is for, and the two do not look alike
  // (the reap is a deep crouch behind a level couched haft; this is a steep diagonal of wood, the head on the paving behind it).
  rise: { name: '撩', from: 'down', keys: ['rise_w1', 'rise_w2', 'rise_via', 'rise_hit', 'rise_through', 'rise_settle'], thrown: 'thrownT', stagger: 'staggerT', strike: 0.4, lead: 0.8, lead2: 0.62, lunge: 0.9, step: 'L',
    reach: 3.3, arc: 1.0, band: [0.35, 2.4], parry: ['K', 'J'], block: true, power: 1.1 },
};

/**
 * Its patterns, each with a rhythm of its own. Stage 1 teaches the two lanes (the point, then the edge); stage 2 strings
 * three and brings the hook and the butt; stage 3 is the windmill. (`shoe` begins with the short stroke of the butt, so
 * it is only ever chosen when the pilgrim stands inside the haft.)
 */
export const STRINGS = [
  { id: 'twin', blows: ['thrust', 'thrust'], beats: [1, 1.7], w: 3, stage: 1 },
  { id: 'fell', blows: ['mowL', 'chop'], beats: [1, 1.4], w: 3, stage: 1 },
  { id: 'fell2', blows: ['mowR', 'chop'], beats: [1, 1.4], w: 2, stage: 1 },
  { id: 'hook', blows: ['thrust', 'reap', 'chop'], beats: [1, 1.1, 1.5], w: 3, stage: 2 },
  { id: 'turn', blows: ['mowL', 'mowR', 'thrust'], beats: [1, 0.8, 1.3], w: 3, stage: 2 },
  { id: 'turn2', blows: ['mowR', 'mowL', 'thrust'], beats: [1, 0.8, 1.3], w: 2, stage: 2 },
  { id: 'shoe', blows: ['butt', 'mowL'], beats: [0.7, 1.1], w: 6, stage: 2 },
  { id: 'mill', blows: ['mowL', 'mowR', 'mowL', 'chop'], beats: [1, 0.6, 0.6, 1.25], w: 4, stage: 3 },
  { id: 'mill2', blows: ['mowR', 'mowL', 'mowR', 'chop'], beats: [1, 0.6, 0.6, 1.25], w: 3, stage: 3 },
  { id: 'drive', blows: ['thrust', 'thrust', 'reap', 'chop'], beats: [1, 0.7, 1.0, 1.4], w: 3, stage: 3 },
  { id: 'shoe2', blows: ['butt', 'mowL', 'chop'], beats: [0.7, 1.0, 1.3], w: 5, stage: 3 },
  // What it has learnt by the time the road has been walked again. Rank 2: the chop bites the paving and is raked straight back
  // across the shins (CHOP — snap). Rank 3: the point; then the head is let down and dragged back along the stones behind it, and
  // comes UP across the pilgrim — and from where it rose to, the chop. Rank 5: the long tide — point-point, the couched sweep at
  // the neck, the rake at the shins, the head back up off the paving at whoever leapt it, and the chop.
  // (The rising cut is never gathered from a parried chop — from the haft thrown up at its left the hands cannot get to the right
  // hip without the haft passing through the body — and never runs on into the stroke of the butt, which no pattern of these ends
  // with: the left hand cannot get from where the rise is spent to the butt's hold in the time.)
  { id: 'bite', blows: ['chop', 'reap'], beats: [1.2, 0.55], w: 2, stage: 1, rank: 2 },
  { id: 'sickle', blows: ['thrust', 'rise', 'chop'], beats: [1, 0.8, 0.9], w: 3, stage: 2, rank: 3 },
  { id: 'tempest', blows: ['thrust', 'thrust', 'mowR', 'reap', 'rise', 'chop'], beats: [1, 0.6, 0.9, 0.6, 0.5, 1.4], w: 2, stage: 3, rank: 5 },
];

const { one, seq, still: stillOf, sway } = clipKit(KEYS);
/** Everything else it does. */
export const CLIPS = {
  guard: one('guard', KEYS.guard),
  // the sentry breathes at port arms; the haft comes down to guard with a half step; and goes back up
  post: sway('post', 'port', 'port2', 6.5),
  rise: seq('rise', [[0, 'port'], [0.6, 'lower'], [1.25, 'guard']]),
  down: seq('down', [[0, 'guard'], [0.6, 'lower'], [1.3, 'port']]),
  blockR: seq('blockR', [[0, 'blockR'], [0.3, 'blockR'], [0.64, 'guard']]), blockL: seq('blockL', [[0, 'blockL'], [0.3, 'blockL'], [0.64, 'guard']]),
  blockHigh: seq('blockHigh', [[0, 'blockHigh'], [0.3, 'blockHigh'], [0.64, 'guard']]), blockLow: seq('blockLow', [[0, 'blockLow'], [0.3, 'blockLow'], [0.64, 'guard']]),
  thrownL: seq('thrownL', [[0, 'thrownL'], [0.5, 'thrownL']]), thrownR: seq('thrownR', [[0, 'thrownR'], [0.5, 'thrownR']]), thrownUp: seq('thrownUp', [[0, 'thrownUp'], [0.5, 'thrownUp']]), thrownT: seq('thrownT', [[0, 'thrownT'], [0.5, 'thrownT']]),
  // the guard gives way: the haft is first flung where the parry sent it, then its head drops and hauls the body after it
  staggerL: seq('staggerL', [[0, 'thrownL'], [0.16, 'thrownL'], [0.6, 'lurch'], [1.04, 'broken']]),
  staggerR: seq('staggerR', [[0, 'thrownR'], [0.16, 'thrownR'], [0.6, 'lurch'], [1.04, 'broken']]),
  staggerUp: seq('staggerUp', [[0, 'thrownUp'], [0.16, 'thrownUp'], [0.72, 'lurch'], [1.14, 'broken']]),
  staggerT: seq('staggerT', [[0, 'thrownT'], [0.16, 'thrownT'], [0.56, 'lurch'], [1.0, 'broken']]),
  stagger: seq('stagger', [[0, 'lurch'], [0.24, 'lurch'], [0.7, 'broken']]),
  buckle: seq('buckle', [[0, 'buckle'], [0.2, 'buckle'], [0.66, 'broken']]),
  dazed: sway('dazed', 'broken', 'broken2', 2.4),
  recover: seq('recover', [[0, 'broken'], [0.34, 'haul'], [0.7, 'guard']]),
  surge: seq('surge', [[0, 'surge'], [1.15, 'surge'], [1.55, 'roar'], [1.95, 'roar'], [2.5, 'guard']]),
  flinch: seq('flinch', [[0, 'flinch'], [0.2, 'flinch'], [0.6, 'guard']]),
  doomed: sway('doomed', 'broken', 'broken2', 1.3),
};
/** The clip that stands it in one stance (for a look). */
export const still = stillOf;
export const buildString = (blows, o) => build(MOVES, blows, o);
/**
 * tune: it fights from farther off than anyone (pref × its size: just inside what the pilgrim's own cut can reach), gives
 * up a long pace as it gathers, walks and turns deliberately, and no lunge of its own brings it nearer than `gap`.
 */
export const MOVES = { KEYS, BLOWS, STRINGS, CLIPS, tune: { pref: 2.25, back: 0.5, walk: [1.2, 2.2], turn: 2.0, gap: 2.72, post: 'post', rise: 'rise', down: 'down' } };
