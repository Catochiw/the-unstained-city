// 溺海提督 · The Drowned Admiral — how it fights. (How stances are written: ../stance.js; the worked example: ../moves.js.)
//
// A ship in a swell. It never stands upright: it leans into the pilgrim with its head carried forward, the hanger hanging
// low at its right hip, the lantern held out before its left like a light over the side — and on guard it rolls, slowly,
// from one foot to the other, as a deck does. Its blows are not cut, they are thrown: the whole broad body heaves after the
// hanger, the coat flying, and each one is spent at the end, the body hung over it as a hull hangs in the trough.
// The hanger is steel, and is parried. The lantern is the sea, and nothing turns it: what it throws is fire that runs on
// the ground (leap it) or goes out round it in a ring (be out of its way, or in the step, on the instant). Each wind-up
// is a shape nothing else of its has:
//   cleave (cutL)    the hanger cocked high over its right shoulder, the blade back behind its head, the body wound away
//   backstroke (cutR) the hanger arm folded across its breast, the blade back over its LEFT shoulder, the lantern let down wide
//   overboard (chop) it rears up out of its stoop — the only time it stands tall — the hanger straight up over the crest
//   boarding (board) turned side-on like a fencer, its right shoulder to the pilgrim, sunk low, the hanger drawn back at its
//                    hip with the point aimed, the lantern swung back out of sight behind it: from far off it comes the whole
//                    length of a boarding plank, the right foot first
//   the wash         crouched and leaning, the lantern swung out low at its left near the floor and the hanger held out wide at
//                    its right — a see-saw: the fire is swept across the floor at the pilgrim's feet
//   the beacon       the lantern cocked back over its left shoulder like a stone to be thrown, the hanger held low and wide:
//                    dashed down on the floor — a ring of sea-fire goes out all round
//   the drowning     (the last third of its life) the lantern lifted straight up before it and the hanger held out wide, a
//                    cross: plunged into the floor as it goes down on one knee — a ring; and from the knee, the hanger
//                    sweeping between more rings: the kneeling sweep from its right, the lantern heaved up and slammed down
//                    again (a ring), the kneeling sweep back, and it rises into the beacon (the third ring).
// The left hand never comes to the hanger: it carries the lantern (the rig's `offhand`), and every stance says where.
import { K, D, buildString as build, clipKit } from '../stance.js';
import { V, Q } from '../vec.js';

// ── the body, in the units of a man (gen/foes/admiral.js): the hips above the floor, the waist above them, the breastbone
// (the middle of the shoulders) from the waist, the left shoulder from the breastbone, the hip joints, the legs, the arm at full
// stretch; the lantern's foot from the fist; the fist's centre in the hand; the hanger from the fist to its point
const HIP_Y = 0.96, WAIST = [0, 0.125, 0.004], STERN = [0, 0.473, -0.011], SHO = [0.2738, 0, 0], HIPJ = 0.1034, LEG = 0.858, ANKLE = 0.098, TOE = 0.268;
const LANT = 0.37, GRIP = [0, 0.1025, -0.0366], BLADE = 1.036, SWING = 0.985;
const qOf = (yaw, pitch, roll) => Q.mul(Q.fromAxis([0, 1, 0], yaw), Q.mul(Q.fromAxis([1, 0, 0], pitch), Q.fromAxis([0, 0, 1], roll)));
/** Where the breastbone is in a stance, and how the chest is turned (as rig.js has it: the hips sink until the legs reach the feet). */
function breast(o) {
  const qp = qOf(o.hipYaw || 0, o.hipPitch || 0, o.hipRoll || 0), sp = o.spine || [0, 0.06, 0], qc = Q.mul(qp, qOf(sp[0], sp[1], sp[2])), hp = o.hips || [0, -0.05, 0]; let h = [hp[0], HIP_Y + hp[1], hp[2]];
  for (let it = 0; it < 3; it++) {
    let drop = 0;
    for (const [s, sg] of [['R', -1], ['L', 1]]) {
      const f = o.feet[s], air = o.air && o.air[s], an = [f[0], ANKLE + (air ? air[0] + Math.sin(Math.max(0, air[1])) * TOE * 0.9 : 0), f[1]], hj = V.add(h, Q.rot(qp, [sg * HIPJ, 0, 0])), d = V.sub(an, hj);
      if (V.len(d) > LEG) drop = Math.max(drop, -d[1] - Math.sqrt(Math.max(0, LEG * LEG - d[0] * d[0] - d[2] * d[2])));
    }
    if (drop <= 1e-4) break; h = [h[0], h[1] - drop, h[2]];
  }
  const st = V.add(V.add(h, Q.rot(qp, WAIST)), Q.rot(qc, STERN));
  return { st, qc, shL: V.add(st, Q.rot(qc, SHO)), shR: V.add(st, Q.rot(qc, [-SHO[0], SHO[1], SHO[2]])) };
}
/**
 * The frame of the left hand that carries the lantern: `dir` the way the lantern lies from the fist. Unless `fingers` says
 * otherwise the hand is turned as little as it can be from how it holds the lantern on guard (thumb up, knuckles toward the
 * pilgrim, the back of the hand outward) — so that from one stance to the next the hand never turns over.
 */
function lanternHand(dir, fingers) {
  const X = V.norm(V.mul(dir, -1)), ref = fingers || [0, 0, 1]; let Y = V.sub(ref, V.mul(X, V.dot(ref, X)));
  if (V.len(Y) < 0.3) { const o = V.sub([1, 0, 0], V.mul(X, X[0])); Y = V.cross(o, X); }
  Y = V.norm(Y); return { X, Y, Z: V.cross(X, Y) };
}
const STANCE = { feet: { R: [-0.2, -0.24, -30 * D], L: [0.2, 0.2, 6 * D] } };
/**
 * A stance of the admiral's. Fields as K's (stance.js), and:
 *   R: [x, y, z]     where the right fist is, from the floor under its hips (instead of `grip`, which is from the breastbone)
 *   point: [x, z]    the hanger points that way and down, its point resting on the floor (instead of `blade`)
 *   L: the left hand and the lantern it carries —
 *      { at: the wrist from the breastbone, dir: the way the lantern hangs from the fist (default straight down), fingers }
 *      { foot: where the lantern's foot is, from the floor under its hips; dir; fingers }
 *      { swing: where the lantern's foot is sent, at the end of the arm — the arm and the lantern in one line from the shoulder
 *        (if that is farther than they reach, as far as they reach toward it); fingers }
 */
export const P = (o) => {
  const k = { ...STANCE, ...o }, b = breast(k), st = b.st;
  if (o.R) k.grip = V.sub(o.R, st);
  if (o.point) { const g = V.add(st, k.grip), h = V.norm([o.point[0], 0, o.point[1]]), down = Math.min(g[1] - 0.012, BLADE * 0.999), across = Math.sqrt(Math.max(0, BLADE * BLADE - down * down)); k.blade = V.norm([h[0] * across, -down, h[2] * across]); }
  if (o.L) {
    let dir = o.L.dir || [0, -1, 0.04], foot = o.L.foot;
    if (o.L.swing) { const d = V.sub(o.L.swing, b.shL), l = V.len(d); dir = V.mul(d, 1 / l); foot = V.add(b.shL, V.mul(dir, Math.min(l, SWING))); }
    const { Y, Z } = lanternHand(dir, o.L.fingers);
    let at = o.L.at;
    if (foot) { const fist = V.sub(foot, V.mul(V.norm(dir), LANT)); at = V.sub(V.sub(V.sub(fist, V.mul(Y, GRIP[1])), V.mul(Z, GRIP[2])), st); }
    k.left = { at, fingers: Y, back: Z };
  }
  delete k.R; delete k.L; delete k.point;
  return K(k);
};
const hang = (at, dir = [0, -1, 0.04], fingers) => ({ at, dir, fingers });

// the ground the drowning is fought from: on its right knee, the lantern standing on the floor before its left knee, the left hand on it
const KNEEL = { hips: [0.02, -0.46, 0.08], hipPitch: 0.16, feet: { R: [-0.19, -0.46, -18 * D], L: [0.2, 0.3, 8 * D] } };
const FLOOR_LANT = { swing: [0.27, 0.0, 0.6] };

export const KEYS = {
  // ── the guard: stooped forward over the left foot, the hanger hanging low at the right hip with its point toward the pilgrim's
  //    knees, the lantern held out before its left hip; and the other end of the slow roll it stands in
  guard: P({ hips: [0, -0.09, 0.02], hipPitch: 0.08, spine: [-6 * D, 0.2, 0], grip: [-0.36, -0.6, 0.24], blade: [0.08, -0.44, 0.9], edge: [0.1, -0.88, -0.45], L: hang([0.3, -0.44, 0.38]) }),
  guard2: P({ hips: [0.035, -0.1, 0], hipPitch: 0.07, hipRoll: -0.035, spine: [-2 * D, 0.22, 0.03], grip: [-0.34, -0.6, 0.26], blade: [0.1, -0.42, 0.9], edge: [0.1, -0.89, -0.44], L: hang([0.31, -0.46, 0.33], [0.08, -1, -0.02]),
    feet: { R: [-0.2, -0.24, -30 * D], L: [0.2, 0.2, 6 * D] } }),
  // the breath before a string: it sinks, the hanger comes off its low guard, the lantern drawn in
  gather: P({ hips: [0, -0.14, -0.03], hipPitch: 0.1, spine: [-8 * D, 0.24, 0], grip: [-0.38, -0.52, 0.18], blade: [0.04, -0.2, 0.98], edge: [0.1, -0.98, -0.2], L: hang([0.33, -0.42, 0.3]),
    feet: { R: [-0.22, -0.3, -34 * D], L: [0.2, 0.18, 6 * D] } }),
  // coming back to it after a string
  haul: P({ hips: [0, -0.12, 0.04], hipPitch: 0.1, spine: [-4 * D, 0.26, 0], grip: [-0.34, -0.62, 0.26], blade: [0.1, -0.5, 0.86], edge: [0.1, -0.85, -0.5], L: hang([0.3, -0.48, 0.36]) }),
  // ── at its post in the harbour: the lantern let down by its knee, the hanger's point on the floor, the head bowed as the water runs off it
  post: P({ gaze: false, hips: [0, -0.04, 0], hipPitch: 0.06, spine: [0, 0.24, 0], head: [0, 0.42], grip: [-0.3, -0.56, 0.2], point: [-0.12, 1], edge: [1, 0, 0.1], L: hang([0.3, -0.58, 0.16], [0, -1, 0]),
    feet: { R: [-0.16, -0.04, -14 * D], L: [0.16, 0.04, 12 * D] } }),
  // it lifts its head …
  wake: P({ hips: [0, -0.05, 0], hipPitch: 0.06, spine: [0, 0.2, 0], grip: [-0.3, -0.56, 0.2], point: [-0.12, 1], edge: [1, 0, 0.1], L: hang([0.3, -0.58, 0.16], [0, -1, 0]),
    feet: { R: [-0.16, -0.04, -14 * D], L: [0.16, 0.04, 12 * D] } }),
  // … lifts the lantern before its face, and the fire in it wakes
  lift: P({ hips: [0, -0.05, 0], hipPitch: 0.04, spine: [4 * D, 0.1, 0], grip: [-0.32, -0.56, 0.22], blade: [0.0, -0.92, 0.4], edge: [1, 0, 0], L: hang([0.14, 0.1, 0.42], [0, -1, 0.1]),
    feet: { R: [-0.18, -0.12, -20 * D], L: [0.17, 0.1, 10 * D] } }),

  // ── cleave, from the player's left: wound away to its right, the hanger cocked high over its right shoulder and the blade
  //    laid back behind its head; the lantern swung out before it as a counterweight. It comes over and down across the body.
  cutL_w1: P({ hips: [-0.04, -0.1, -0.08], hipPitch: 0.04, hipYaw: -14 * D, spine: [-26 * D, 0.1, -0.04], grip: [-0.4, 0.28, -0.1], blade: [-0.4, 0.68, -0.62], edge: [0.86, 0.5, 0.0],
    L: hang([0.26, -0.3, 0.46], [0.15, -1, 0.15]), feet: { R: [-0.25, -0.3, -42 * D], L: [0.17, 0.2, 4 * D] } }),
  cutL_w2: P({ hips: [-0.06, -0.12, -0.12], hipPitch: 0.03, hipYaw: -18 * D, spine: [-34 * D, 0.08, -0.06], grip: [-0.46, 0.34, -0.18], blade: [-0.46, 0.66, -0.6], edge: [0.82, 0.57, 0.0],
    L: hang([0.28, -0.3, 0.46], [0.2, -1, 0.2]), feet: { R: [-0.25, -0.3, -42 * D], L: [0.17, 0.2, 4 * D] } }),
  cutL_via: P({ hips: [0, -0.14, 0.06], hipPitch: 0.08, hipYaw: -4 * D, spine: [-8 * D, 0.18, 0], grip: [-0.3, 0.12, 0.4], blade: [-0.52, 0.46, 0.72], edge: [0.6, -0.6, 0.53],
    L: hang([0.34, -0.38, 0.3], [0.1, -1, 0]), feet: { R: [-0.23, -0.26, -36 * D], L: [0.19, 0.4, 6 * D] } }),
  cutL_hit: P({ hips: [0.04, -0.18, 0.2], hipPitch: 0.12, hipYaw: 8 * D, spine: [12 * D, 0.28, 0.04], grip: [-0.06, -0.18, 0.56], blade: [-0.42, -0.36, 0.83], edge: [0.82, -0.55, 0.15],
    L: hang([0.42, -0.42, 0.06], [0.2, -1, -0.2]), feet: { R: [-0.22, -0.22, -30 * D], L: [0.2, 0.52, 6 * D] } }),
  cutL_through: P({ hips: [0.1, -0.22, 0.22], hipPitch: 0.14, hipYaw: 18 * D, spine: [32 * D, 0.32, 0.1], grip: [0.24, -0.44, 0.36], blade: [0.74, -0.58, 0.34], edge: [0.38, -0.08, -0.92],
    L: hang([0.44, -0.46, -0.06], [0.25, -1, -0.25]), feet: { R: [-0.22, -0.22, -30 * D], L: [0.2, 0.52, 6 * D] } }),
  cutL_settle: P({ hips: [0.12, -0.24, 0.2], hipPitch: 0.15, hipYaw: 20 * D, spine: [36 * D, 0.34, 0.1], grip: [0.28, -0.5, 0.28], blade: [0.8, -0.58, 0.12], edge: [0.3, -0.1, -0.95],
    L: hang([0.44, -0.48, -0.08], [0.2, -1, -0.2]), feet: { R: [-0.22, -0.22, -30 * D], L: [0.2, 0.52, 6 * D] } }),

  // ── backstroke, from the player's right: the hanger arm folded across its breast, the hilt at its left shoulder and the blade
  //    back over it; the lantern let down wide and behind its left hip, out of the way. It comes across the other way, flat.
  cutR_w1: P({ hips: [0.04, -0.1, -0.08], hipPitch: 0.04, hipYaw: 14 * D, spine: [26 * D, 0.1, 0.04], grip: [0.22, 0.14, 0.14], blade: [0.44, 0.68, -0.58], edge: [-0.86, 0.48, -0.17],
    L: hang([0.5, -0.5, -0.14], [0.2, -1, -0.15]), feet: { R: [-0.17, 0.08, -10 * D], L: [0.25, -0.2, 26 * D] } }),
  cutR_w2: P({ hips: [0.06, -0.12, -0.12], hipPitch: 0.03, hipYaw: 18 * D, spine: [34 * D, 0.08, 0.06], grip: [0.26, 0.2, 0.08], blade: [0.5, 0.66, -0.56], edge: [-0.84, 0.47, -0.27],
    L: hang([0.52, -0.5, -0.18], [0.25, -1, -0.2]), feet: { R: [-0.17, 0.08, -10 * D], L: [0.25, -0.2, 26 * D] } }),
  cutR_via: P({ hips: [0, -0.14, 0.06], hipPitch: 0.08, hipYaw: 4 * D, spine: [8 * D, 0.18, 0], grip: [0.14, 0.04, 0.44], blade: [0.62, 0.32, 0.71], edge: [-0.7, -0.4, 0.6],
    L: hang([0.48, -0.48, 0.04], [0.15, -1, 0]), feet: { R: [-0.18, 0.18, -10 * D], L: [0.24, -0.14, 22 * D] } }),
  cutR_hit: P({ hips: [-0.04, -0.18, 0.18], hipPitch: 0.12, hipYaw: -8 * D, spine: [-12 * D, 0.28, -0.04], grip: [-0.2, -0.2, 0.5], blade: [0.42, -0.34, 0.84], edge: [-0.83, -0.53, 0.2],
    L: hang([0.38, -0.44, 0.26], [0.05, -1, 0.1]), feet: { R: [-0.18, 0.36, -8 * D], L: [0.24, -0.06, 18 * D] } }),
  cutR_through: P({ hips: [-0.08, -0.22, 0.2], hipPitch: 0.14, hipYaw: -16 * D, spine: [-30 * D, 0.32, -0.08], grip: [-0.42, -0.4, 0.24], blade: [-0.78, -0.52, 0.34], edge: [-0.3, -0.12, -0.95],
    L: hang([0.3, -0.42, 0.4], [-0.1, -1, 0.15]), feet: { R: [-0.18, 0.36, -8 * D], L: [0.24, -0.06, 18 * D] } }),
  cutR_settle: P({ hips: [-0.1, -0.24, 0.18], hipPitch: 0.15, hipYaw: -18 * D, spine: [-34 * D, 0.34, -0.08], grip: [-0.46, -0.46, 0.12], blade: [-0.82, -0.56, 0.1], edge: [-0.25, -0.1, -0.96],
    L: hang([0.28, -0.42, 0.42], [-0.1, -1, 0.15]), feet: { R: [-0.18, 0.36, -8 * D], L: [0.24, -0.06, 18 * D] } }),

  // ── overboard, from above: it rears up out of its stoop, upright for once, the hanger straight up over the crest and the blade
  //    laid back behind its head; the lantern swung down behind its left hip. Then all of it comes down at once.
  chop_w1: P({ hips: [0, -0.03, -0.06], hipPitch: -0.04, spine: [0, -0.14, 0], grip: [-0.2, 0.6, 0.0], blade: [-0.05, 0.92, -0.38], edge: [0.0, 0.38, 0.92],
    L: hang([0.4, -0.52, -0.14], [0.2, -1, -0.25]), feet: { R: [-0.2, -0.26, -28 * D], L: [0.18, 0.16, 6 * D] } }),
  chop_w2: P({ hips: [0, -0.02, -0.08], hipPitch: -0.05, spine: [0, -0.19, 0], grip: [-0.2, 0.64, -0.06], blade: [-0.05, 0.85, -0.52], edge: [0.0, 0.52, 0.85],
    L: hang([0.42, -0.52, -0.18], [0.25, -1, -0.3]), feet: { R: [-0.2, -0.26, -28 * D], L: [0.18, 0.16, 6 * D] } }),
  chop_via: P({ hips: [0, -0.08, 0.04], hipPitch: 0.04, spine: [0, 0.08, 0], grip: [-0.18, 0.42, 0.42], blade: [0.0, 0.96, 0.28], edge: [0.0, -0.28, 0.96],
    L: hang([0.4, -0.5, 0.0], [0.1, -1, 0]), feet: { R: [-0.2, -0.26, -28 * D], L: [0.18, 0.3, 6 * D] } }),
  chop_hit: P({ hips: [0, -0.2, 0.16], hipPitch: 0.14, spine: [0, 0.36, 0], grip: [-0.17, -0.46, 0.44], blade: [0.04, -0.42, 0.91], edge: [0.0, -0.91, -0.42],
    L: hang([0.38, -0.46, 0.18], [0.1, -1, 0.15]), feet: { R: [-0.2, -0.24, -26 * D], L: [0.18, 0.46, 6 * D] } }),
  chop_through: P({ hips: [0, -0.24, 0.18], hipPitch: 0.16, spine: [0, 0.42, 0], grip: [-0.17, -0.5, 0.4], point: [0.04, 1], edge: [0.0, -0.67, -0.74],
    L: hang([0.38, -0.46, 0.2], [0.1, -1, 0.15]), feet: { R: [-0.2, -0.24, -26 * D], L: [0.18, 0.46, 6 * D] } }),
  chop_settle: P({ hips: [0, -0.24, 0.16], hipPitch: 0.15, spine: [0, 0.4, 0], grip: [-0.18, -0.5, 0.38], point: [0.06, 1], edge: [0.0, -0.6, -0.8],
    L: hang([0.36, -0.46, 0.22], [0.1, -1, 0.15]), feet: { R: [-0.2, -0.24, -26 * D], L: [0.18, 0.46, 6 * D] } }),

  // ── boarding: turned side-on, its right shoulder to the pilgrim, sunk low and coiled, the hanger drawn back at its right hip with
  //    the point at the pilgrim, the lantern let down behind it — then the whole length of a boarding plank in one stride
  board_w1: P({ hips: [0.02, -0.2, -0.08], hipPitch: 0.06, hipYaw: 30 * D, spine: [28 * D, 0.14, 0], grip: [-0.22, -0.4, -0.06], blade: [0.08, 0.22, 0.97], edge: [0.0, -0.97, 0.22],
    L: hang([0.36, -0.44, -0.4], [0.15, -1, -0.25]), feet: { R: [-0.1, 0.24, -6 * D], L: [0.22, -0.32, 50 * D] } }),
  board_w2: P({ hips: [0.02, -0.24, -0.12], hipPitch: 0.05, hipYaw: 34 * D, spine: [32 * D, 0.12, 0], grip: [-0.24, -0.42, -0.12], blade: [0.09, 0.24, 0.97], edge: [0.0, -0.97, 0.24],
    L: hang([0.36, -0.44, -0.44], [0.2, -1, -0.3]), feet: { R: [-0.1, 0.24, -6 * D], L: [0.22, -0.32, 50 * D] } }),
  board_hit: P({ hips: [-0.02, -0.24, 0.32], hipPitch: 0.1, hipYaw: 26 * D, spine: [24 * D, 0.24, 0], grip: [-0.12, -0.2, 0.7], blade: [0.03, -0.06, 1], edge: [0.05, -1, -0.06],
    L: hang([0.38, -0.4, -0.36], [0.2, -1, -0.3]), feet: { R: [-0.12, 0.78, -4 * D], L: [0.22, -0.32, 46 * D] } }),
  board_through: P({ hips: [-0.02, -0.26, 0.34], hipPitch: 0.12, hipYaw: 26 * D, spine: [24 * D, 0.26, 0], grip: [-0.11, -0.22, 0.73], blade: [0.03, -0.08, 1], edge: [0.05, -1, -0.08],
    L: hang([0.38, -0.42, -0.34], [0.2, -1, -0.3]), feet: { R: [-0.12, 0.78, -4 * D], L: [0.22, -0.32, 46 * D] } }),
  board_settle: P({ hips: [-0.02, -0.26, 0.28], hipPitch: 0.12, hipYaw: 20 * D, spine: [18 * D, 0.3, 0], grip: [-0.16, -0.34, 0.56], blade: [0.05, -0.3, 0.95], edge: [0.05, -0.95, -0.3],
    L: hang([0.38, -0.44, -0.26], [0.15, -1, -0.2]), feet: { R: [-0.12, 0.78, -4 * D], L: [0.22, -0.32, 46 * D] } }),

  // ── the wash: crouched and leaning to its left, the lantern swung out low at its left side near the floor, the hanger held out
  //    wide at its right as the counterweight — then the lantern sweeps across the floor before it, at the pilgrim's feet, and
  //    the hanger comes up at its right as it goes
  wash_w1: P({ hips: [0.06, -0.28, -0.04], hipPitch: 0.14, hipYaw: 10 * D, spine: [12 * D, 0.34, 0.1], grip: [-0.56, -0.1, 0.12], blade: [-0.86, 0.12, 0.5], edge: [0.1, -0.98, 0.12],
    L: { swing: [0.8, 0.22, -0.12] }, feet: { R: [-0.25, -0.12, -22 * D], L: [0.28, 0.02, 28 * D] } }),
  wash_w2: P({ hips: [0.07, -0.31, -0.06], hipPitch: 0.15, hipYaw: 14 * D, spine: [16 * D, 0.36, 0.12], grip: [-0.58, -0.08, 0.1], blade: [-0.88, 0.14, 0.45], edge: [0.12, -0.98, 0.1],
    L: { swing: [0.82, 0.18, -0.22] }, feet: { R: [-0.25, -0.12, -22 * D], L: [0.28, 0.02, 28 * D] } }),
  wash_via: P({ hips: [0.04, -0.32, 0.02], hipPitch: 0.16, hipYaw: 4 * D, spine: [4 * D, 0.38, 0.04], grip: [-0.5, -0.16, 0.2], blade: [-0.8, 0.0, 0.6], edge: [0.05, -1, 0.05],
    L: { swing: [0.58, 0.14, 0.45] }, feet: { R: [-0.25, -0.1, -18 * D], L: [0.27, 0.08, 22 * D] } }),
  wash_hit: P({ hips: [0, -0.34, 0.12], hipPitch: 0.18, hipYaw: -8 * D, spine: [-14 * D, 0.42, -0.03], grip: [-0.48, -0.2, 0.2], blade: [-0.75, -0.1, 0.65], edge: [0.05, -1, -0.08],
    L: { swing: [0.1, 0.12, 0.94] }, feet: { R: [-0.24, -0.06, -16 * D], L: [0.25, 0.24, 14 * D] } }),
  wash_through: P({ hips: [-0.03, -0.34, 0.14], hipPitch: 0.18, hipYaw: -18 * D, spine: [-28 * D, 0.42, -0.06], grip: [-0.46, -0.26, 0.14], blade: [-0.5, 0.28, 0.82], edge: [0.1, -0.6, 0.8],
    L: { swing: [-0.32, 0.16, 0.8] }, feet: { R: [-0.24, -0.06, -16 * D], L: [0.25, 0.24, 14 * D] } }),
  wash_settle: P({ hips: [-0.03, -0.32, 0.12], hipPitch: 0.17, hipYaw: -20 * D, spine: [-30 * D, 0.4, -0.06], grip: [-0.44, -0.08, 0.04], blade: [-0.58, 0.8, -0.13], edge: [0.15, 0.2, 0.97],
    L: { swing: [-0.36, 0.26, 0.72] }, feet: { R: [-0.24, -0.06, -16 * D], L: [0.25, 0.24, 14 * D] } }),

  // ── the beacon: the lantern cocked back over its left shoulder like a stone to be thrown, the body leaning back from it, the
  //    hanger held low and wide at its right — then over and down onto the floor before its left foot: a ring of fire all round
  beacon_w1: P({ hips: [0.02, -0.06, -0.06], hipPitch: -0.02, hipYaw: 10 * D, spine: [16 * D, -0.08, 0.05], grip: [-0.5, -0.46, 0.1], blade: [-0.36, -0.58, 0.73], edge: [-0.2, -0.75, -0.63],
    L: hang([0.3, 0.42, -0.12], [0.05, -1, -0.15]), feet: { R: [-0.21, 0.02, -18 * D], L: [0.22, -0.16, 18 * D] } }),
  beacon_w2: P({ hips: [0.03, -0.05, -0.08], hipPitch: -0.04, hipYaw: 14 * D, spine: [22 * D, -0.12, 0.06], grip: [-0.52, -0.46, 0.08], blade: [-0.38, -0.58, 0.72], edge: [-0.2, -0.75, -0.63],
    L: hang([0.3, 0.48, -0.18], [0.05, -1, -0.2]), feet: { R: [-0.21, 0.02, -18 * D], L: [0.22, -0.16, 18 * D] } }),
  beacon_via: P({ hips: [0.02, -0.16, 0.06], hipPitch: 0.06, hipYaw: 4 * D, spine: [6 * D, 0.2, 0.02], grip: [-0.5, -0.44, 0.1], blade: [-0.36, -0.5, 0.79], edge: [-0.2, -0.75, -0.63],
    L: hang([0.3, 0.26, 0.4], [0, -1, 0.3]), feet: { R: [-0.21, -0.04, -18 * D], L: [0.22, 0.1, 14 * D] } }),
  beacon_hit: P({ hips: [0.02, -0.38, 0.14], hipPitch: 0.2, hipYaw: -2 * D, spine: [-4 * D, 0.62, 0], grip: [-0.48, -0.42, 0.14], blade: [-0.36, -0.42, 0.83], edge: [-0.2, -0.75, -0.63],
    L: { swing: [0.3, 0.0, 0.74] }, feet: { R: [-0.21, -0.1, -18 * D], L: [0.22, 0.32, 10 * D] } }),
  beacon_through: P({ hips: [0.02, -0.42, 0.14], hipPitch: 0.21, hipYaw: -2 * D, spine: [-4 * D, 0.66, 0], grip: [-0.48, -0.44, 0.14], blade: [-0.36, -0.44, 0.82], edge: [-0.2, -0.75, -0.63],
    L: { swing: [0.3, 0.0, 0.72] }, feet: { R: [-0.21, -0.1, -18 * D], L: [0.22, 0.32, 10 * D] } }),
  beacon_settle: P({ hips: [0.02, -0.34, 0.12], hipPitch: 0.18, spine: [-2 * D, 0.56, 0], grip: [-0.46, -0.48, 0.16], blade: [-0.3, -0.5, 0.81], edge: [-0.2, -0.75, -0.63],
    L: { swing: [0.3, 0.04, 0.7] }, feet: { R: [-0.21, -0.1, -18 * D], L: [0.22, 0.32, 10 * D] } }),

  // ── the drowning: the lantern lifted straight up before it, the hanger held out wide at its right — a cross — then the lantern
  //    is plunged into the floor as it goes down on its right knee …
  drown_w1: P({ hips: [0, -0.02, 0], hipPitch: -0.02, spine: [0, -0.06, 0], grip: [-0.66, 0.02, 0.06], blade: [-0.97, 0.18, 0.16], edge: [0.12, -0.98, 0.15],
    L: hang([0.16, 0.52, 0.2], [0, -1, 0.05]), feet: { R: [-0.19, -0.14, -20 * D], L: [0.19, 0.12, 8 * D] } }),
  drown_w2: P({ hips: [0, 0.0, -0.02], hipPitch: -0.03, spine: [0, -0.1, 0], grip: [-0.68, 0.06, 0.04], blade: [-0.96, 0.26, 0.1], edge: [0.2, -0.97, 0.12],
    L: hang([0.15, 0.55, 0.16], [0, -1, 0.03]), feet: { R: [-0.19, -0.14, -20 * D], L: [0.19, 0.12, 8 * D] } }),
  drown_via: P({ hips: [0.01, -0.22, 0.04], hipPitch: 0.06, spine: [0, 0.2, 0], grip: [-0.64, -0.14, 0.1], blade: [-0.94, -0.1, 0.32], edge: [-0.05, -0.99, 0.0],
    L: hang([0.2, 0.1, 0.46], [0, -1, 0.1]), feet: { R: [-0.19, -0.3, -20 * D], L: [0.2, 0.24, 8 * D] } }),
  drown_hit: P({ ...KNEEL, spine: [0, 0.54, 0], grip: [-0.6, -0.32, 0.16], blade: [-0.9, -0.3, 0.32], edge: [0.28, -0.95, 0.0], L: FLOOR_LANT }),
  drown_through: P({ ...KNEEL, hips: [0.02, -0.48, 0.08], spine: [0, 0.58, 0], grip: [-0.6, -0.36, 0.14], blade: [-0.9, -0.34, 0.27], edge: [0.3, -0.94, 0.0], L: FLOOR_LANT }),
  drown_settle: P({ ...KNEEL, spine: [0, 0.52, 0], grip: [-0.58, -0.32, 0.12], blade: [-0.9, -0.3, 0.3], edge: [0.28, -0.95, 0.0], L: FLOOR_LANT }),
  // … and from the knee the hanger sweeps, flat, from its right (the lantern held to the floor all the while) …
  reapL_w1: P({ ...KNEEL, spine: [-24 * D, 0.5, -0.04], grip: [-0.5, -0.06, -0.16], blade: [-0.66, 0.12, -0.74], edge: [0.74, 0.04, -0.67], L: FLOOR_LANT }),
  reapL_w2: P({ ...KNEEL, spine: [-30 * D, 0.48, -0.05], grip: [-0.52, -0.04, -0.2], blade: [-0.6, 0.14, -0.79], edge: [0.79, 0.04, -0.6], L: FLOOR_LANT }),
  reapL_via: P({ ...KNEEL, spine: [-14 * D, 0.52, -0.02], grip: [-0.42, -0.12, 0.34], blade: [-0.78, 0.02, 0.62], edge: [0.62, -0.05, 0.78], L: FLOOR_LANT }),
  reapL_hit: P({ ...KNEEL, spine: [2 * D, 0.54, 0], grip: [-0.06, -0.2, 0.52], blade: [-0.26, -0.08, 0.96], edge: [0.96, -0.04, 0.26], L: FLOOR_LANT }),
  reapL_through: P({ ...KNEEL, spine: [12 * D, 0.56, 0.03], grip: [0.22, -0.26, 0.38], blade: [0.8, -0.14, 0.58], edge: [0.58, -0.06, -0.81], L: FLOOR_LANT }),
  reapL_settle: P({ ...KNEEL, spine: [14 * D, 0.56, 0.03], grip: [0.24, -0.3, 0.3], blade: [0.88, -0.16, 0.45], edge: [0.45, -0.06, -0.89], L: FLOOR_LANT }),
  // … the lantern heaved up off the floor as the body rears back on its knee — and slammed down again: another ring …
  pulse_w1: P({ ...KNEEL, hips: [0.02, -0.42, 0.04], spine: [0, 0.16, 0], grip: [-0.46, 0.28, -0.04], blade: [-0.34, 0.9, -0.27], edge: [0.92, 0.35, 0.0],
    L: { foot: [0.26, 0.3, 0.58], dir: [0, -1, 0.1] } }),
  pulse_w2: P({ ...KNEEL, hips: [0.02, -0.4, 0.02], spine: [0, 0.1, 0], grip: [-0.48, 0.34, -0.08], blade: [-0.32, 0.92, -0.25], edge: [0.93, 0.34, 0.0],
    L: { foot: [0.26, 0.36, 0.56], dir: [0, -1, 0.1] } }),
  pulse_hit: P({ ...KNEEL, hips: [0.02, -0.48, 0.1], spine: [0, 0.6, 0], grip: [-0.5, 0.02, 0.06], blade: [-0.5, 0.82, -0.27], edge: [0.86, 0.5, 0.0], L: FLOOR_LANT }),
  pulse_through: P({ ...KNEEL, hips: [0.02, -0.49, 0.1], spine: [0, 0.62, 0], grip: [-0.5, -0.02, 0.06], blade: [-0.52, 0.8, -0.3], edge: [0.85, 0.53, 0.0], L: FLOOR_LANT }),
  pulse_settle: P({ ...KNEEL, spine: [0, 0.54, 0], grip: [-0.5, -0.06, 0.04], blade: [-0.56, 0.76, -0.33], edge: [0.83, 0.56, 0.0], L: FLOOR_LANT }),
  // … the hanger drawn across to its left shoulder on the knee, and swept back the other way
  reapR_w1: P({ ...KNEEL, spine: [14 * D, 0.52, 0.04], grip: [0.2, 0.0, 0.14], blade: [0.66, 0.16, -0.73], edge: [-0.74, 0.04, -0.67], L: FLOOR_LANT }),
  reapR_w2: P({ ...KNEEL, spine: [18 * D, 0.5, 0.05], grip: [0.24, 0.02, 0.1], blade: [0.6, 0.18, -0.78], edge: [-0.79, 0.04, -0.61], L: FLOOR_LANT }),
  reapR_via: P({ ...KNEEL, spine: [8 * D, 0.54, 0.02], grip: [0.12, -0.1, 0.42], blade: [0.78, 0.02, 0.62], edge: [-0.62, -0.05, 0.78], L: FLOOR_LANT }),
  reapR_hit: P({ ...KNEEL, spine: [-6 * D, 0.54, 0], grip: [-0.16, -0.2, 0.52], blade: [0.26, -0.08, 0.96], edge: [-0.96, -0.04, 0.26], L: FLOOR_LANT }),
  reapR_through: P({ ...KNEEL, spine: [-18 * D, 0.56, -0.03], grip: [-0.44, -0.26, 0.32], blade: [-0.8, -0.14, 0.58], edge: [-0.58, -0.06, -0.81], L: FLOOR_LANT }),
  reapR_settle: P({ ...KNEEL, spine: [-20 * D, 0.56, -0.03], grip: [-0.46, -0.3, 0.26], blade: [-0.88, -0.16, 0.45], edge: [-0.45, -0.06, -0.89], L: FLOOR_LANT }),

  // ── it stops the pilgrim's swings with the hanger, its broad blade set across: at its left, its right, over its head, low
  blockL: P({ hips: [0, -0.1, 0.02], hipPitch: 0.08, spine: [8 * D, 0.2, 0.02], grip: [-0.2, -0.32, 0.4], blade: [0.5, 0.62, 0.6], edge: [0.6, -0.76, -0.24], L: hang([0.36, -0.48, 0.24]) }),
  blockR: P({ hips: [0, -0.1, 0.02], hipPitch: 0.08, spine: [-8 * D, 0.2, -0.02], grip: [-0.46, -0.3, 0.34], blade: [-0.3, 0.72, 0.62], edge: [-0.82, -0.12, -0.55], L: hang([0.32, -0.46, 0.36]) }),
  blockHigh: P({ hips: [0, -0.12, 0.02], hipPitch: 0.06, spine: [0, 0.12, 0], grip: [-0.34, 0.1, 0.42], blade: [0.94, 0.2, 0.28], edge: [0.1, 0.98, -0.16], L: hang([0.34, -0.48, 0.3]) }),
  blockLow: P({ hips: [0, -0.16, 0.02], hipPitch: 0.1, spine: [0, 0.28, 0], grip: [-0.32, -0.6, 0.3], blade: [0.58, -0.62, 0.53], edge: [0.2, -0.55, -0.81], L: hang([0.36, -0.46, 0.3]) }),

  // ── its blow turned: the hanger flung back the way it came, the body hauled round after it, the lantern swinging
  thrownL: P({ gaze: false, hips: [-0.05, -0.08, -0.1], hipYaw: -12 * D, spine: [-28 * D, -0.02, -0.08], head: [14 * D, -0.06], grip: [-0.62, 0.16, -0.14], blade: [-0.62, 0.72, 0.3], edge: [-0.5, -0.1, -0.86],
    L: hang([0.36, -0.28, 0.42], [0.3, -1, 0.3]), feet: { R: [-0.27, -0.32, -46 * D], L: [0.16, 0.06, 6 * D] } }),
  thrownR: P({ gaze: false, hips: [0.05, -0.08, -0.1], hipYaw: 12 * D, spine: [26 * D, -0.02, 0.08], head: [-14 * D, -0.06], grip: [0.22, 0.18, 0.28], blade: [0.6, 0.7, -0.38], edge: [0.74, -0.3, 0.6],
    L: hang([0.52, -0.42, -0.12], [0.3, -1, -0.2]), feet: { R: [-0.17, -0.08, -14 * D], L: [0.24, -0.22, 26 * D] } }),
  thrownUp: P({ gaze: false, hips: [0, -0.04, -0.12], hipPitch: -0.04, spine: [0, -0.22, 0], head: [0, -0.22], grip: [-0.22, 0.56, -0.04], blade: [-0.1, 0.88, -0.46], edge: [0.05, 0.46, 0.89],
    L: hang([0.4, -0.36, 0.3], [0.2, -1, 0.2]), feet: { R: [-0.22, -0.3, -26 * D], L: [0.16, 0, 10 * D] } }),
  thrownLow: P({ gaze: false, ...KNEEL, hips: [-0.02, -0.44, 0.02], spine: [-30 * D, 0.4, -0.06], head: [16 * D, 0.06], grip: [-0.6, 0.06, -0.18], blade: [-0.74, 0.3, -0.6], edge: [0.5, 0.1, -0.86], L: FLOOR_LANT }),

  // ── its guard broken. The admiral does not rock back: its weight takes it forward and down — the hanger's point falls to the
  //    floor and drags, and it sags onto the lantern, its foot planted on the floor like a stick, the body hung over it, the head
  //    down, the fire in it guttering. (lurch: on the way down; broken / broken2: the two ends of the slow sway it hangs in.)
  lurch: P({ gaze: false, hips: [0.03, -0.26, 0.14], hipPitch: 0.16, spine: [4 * D, 0.46, 0.03], head: [0, 0.2], grip: [-0.3, -0.52, 0.3], point: [0.15, 1], edge: [0.2, -0.66, -0.72],
    L: { swing: [0.32, 0.08, 0.66] }, feet: { R: [-0.22, -0.18, -24 * D], L: [0.2, 0.34, 8 * D] } }),
  broken: P({ gaze: false, hips: [0.05, -0.38, 0.16], hipPitch: 0.2, hipYaw: 4 * D, spine: [8 * D, 0.62, 0.06], head: [-4 * D, 0.42], grip: [-0.28, -0.5, 0.28], point: [0.2, 1], edge: [0.2, -0.5, -0.84],
    L: { swing: [0.32, 0.0, 0.66] }, feet: { R: [-0.24, -0.2, -26 * D], L: [0.2, 0.32, 10 * D] } }),
  broken2: P({ gaze: false, hips: [-0.02, -0.36, 0.13], hipPitch: 0.18, hipYaw: -3 * D, spine: [-6 * D, 0.58, -0.05], head: [6 * D, 0.46], grip: [-0.3, -0.52, 0.24], point: [0.1, 1], edge: [0.2, -0.5, -0.84],
    L: { swing: [0.3, 0.0, 0.66] }, feet: { R: [-0.24, -0.2, -26 * D], L: [0.2, 0.32, 10 * D] } }),
  // driven down by the strike of wrath: lower over the lantern, a knee giving
  buckle: P({ gaze: false, hips: [0.03, -0.46, 0.1], hipPitch: 0.2, spine: [3 * D, 0.64, 0.03], head: [0, 0.44], grip: [-0.28, -0.5, 0.28], point: [0.15, 1], edge: [0.2, -0.56, -0.8],
    L: { swing: [0.3, 0.0, 0.6] }, feet: { R: [-0.25, -0.24, -28 * D], L: [0.22, 0.28, 12 * D] } }),
  // struck by something it could not ward (a spell): the lantern drawn in to its breast, the head turned from it
  flinch: P({ gaze: false, hips: [0, -0.12, -0.08], hipPitch: 0.04, spine: [4 * D, 0.16, 0.03], head: [-10 * D, 0.16], grip: [-0.34, -0.5, 0.22], blade: [0.2, -0.4, 0.9], edge: [0.2, -0.9, -0.4],
    L: hang([0.2, -0.24, 0.3], [0, -1, 0.05]), feet: { R: [-0.22, -0.32, -30 * D], L: [0.18, 0.06, 8 * D] } }),

  // ── a third of its life gone: it straightens, lifts the lantern high over its crest and lets the fire in it flare — and at the
  //    height of it thrusts it out before its breast: the blast goes out of the lantern
  surge1: P({ hips: [0, -0.04, -0.02], spine: [0, 0.0, 0], head: [0, -0.12], grip: [-0.4, -0.56, 0.16], point: [-0.25, 1], edge: [1, 0, 0],
    L: hang([0.12, 0.54, 0.1], [0, -1, 0.05]), feet: { R: [-0.19, -0.12, -20 * D], L: [0.18, 0.12, 10 * D] } }),
  surge2: P({ hips: [0, -0.02, -0.04], spine: [0, -0.08, 0], head: [0, -0.2], grip: [-0.4, -0.56, 0.14], point: [-0.25, 1], edge: [1, 0, 0],
    L: hang([0.1, 0.58, 0.06], [0, -1, 0.04]), feet: { R: [-0.19, -0.12, -20 * D], L: [0.18, 0.12, 10 * D] } }),
  surge3: P({ hips: [0, -0.16, 0.08], hipPitch: 0.08, spine: [0, 0.22, 0], grip: [-0.42, -0.56, 0.2], point: [-0.2, 1], edge: [1, 0, 0],
    L: hang([0.16, -0.12, 0.58], [0, -1, 0.15]), feet: { R: [-0.21, -0.2, -24 * D], L: [0.19, 0.22, 8 * D] } }),
};

const big = { heavy: true, block: true };
/**
 * Its blows (stance.js and the README say what the fields are). hand: 'L' — struck with the lantern: the streak, the clash and
 * the ring come from its foot. slam: 'seafire' — as it arrives a ring of green fire goes out (unless the blow was turned or
 * caught, which a lantern's never is); 'ground' — the hanger bites the floor. Kneeling blows do not stride.
 * reach is what the point really reaches when the blow lands, measured on its own rig at its size, written at a man and a half.
 */
export const BLOWS = {
  cutL: { name: '劈舷', from: 'left', keys: ['cutL_w1', 'cutL_w2', 'cutL_via', 'cutL_hit', 'cutL_through', 'cutL_settle'], thrown: 'thrownL', hold: 0.32, strike: 0.38, lead: 0.92, lead2: 0.6, rest2: 0.16, lunge: 0.8, step: 'L',
    reach: 2.75, arc: 1.15, band: [0.7, 3.2], parry: ['J', 'I'], block: true, power: 1.1 },
  cutR: { name: '回浪', from: 'right', keys: ['cutR_w1', 'cutR_w2', 'cutR_via', 'cutR_hit', 'cutR_through', 'cutR_settle'], thrown: 'thrownR', hold: 0.3, strike: 0.38, lead: 0.92, lead2: 0.58, rest2: 0.16, lunge: 0.8, step: 'R',
    reach: 2.65, arc: 1.15, band: [0.7, 3.2], parry: ['L', 'I'], block: true, power: 1.05 },
  chop: { ...big, name: '落舷', from: 'up', keys: ['chop_w1', 'chop_w2', 'chop_via', 'chop_hit', 'chop_through', 'chop_settle'], thrown: 'thrownUp', slam: 'ground', hold: 0.34, strike: 0.42, lead: 1.0, lead2: 0.66, rest2: 0.22, lunge: 0.8, step: 'L',
    reach: 2.75, arc: 0.34, band: [0, 3.6], parry: ['I', 'J', 'L'], power: 1.4 },
  board: { name: '接舷', from: 'thrust', keys: ['board_w1', 'board_w2', null, 'board_hit', 'board_through', 'board_settle'], thrown: 'thrownL', hold: 0.36, strike: 0.36, lead: 1.0, lead2: 0.7, rest2: 0.2, lunge: 1.7, step: 'R', gap: 1.8,
    reach: 3.2, arc: 0.22, band: [0.6, 2.8], parry: ['K', 'I', 'J', 'L'], block: true, power: 1.2 },
  wash: { name: '海火', from: 'down', hand: 'L', slam: 'seafire', keys: ['wash_w1', 'wash_w2', 'wash_via', 'wash_hit', 'wash_through', 'wash_settle'], thrown: 'thrownL', stagger: 'stagger', hold: 0.34, strike: 0.4, lead: 0.96, lead2: 0.64, rest2: 0.2, lunge: 0.6, step: 'L',
    reach: 2.4, arc: 1.3, band: [0, 0.45], parry: null, block: false, power: 0.9 },
  beacon: { name: '灯塔', from: 'body', hand: 'L', slam: 'seafire', heavy: true, keys: ['beacon_w1', 'beacon_w2', 'beacon_via', 'beacon_hit', 'beacon_through', 'beacon_settle'], thrown: 'thrownL', stagger: 'stagger', hold: 0.38, strike: 0.42, lead: 1.0, lead2: 0.72, rest2: 0.24, lunge: 0.3, step: null,
    reach: 4.6, arc: 3.14, band: [0, 3.0], parry: null, block: false, power: 0.9, shove: 8 },
  drown: { name: '溺', from: 'body', hand: 'L', slam: 'seafire', heavy: true, keys: ['drown_w1', 'drown_w2', 'drown_via', 'drown_hit', 'drown_through', 'drown_settle'], thrown: 'thrownLow', stagger: 'stagger', hold: 0.4, strike: 0.44, lead: 1.05, lead2: 0.76, rest2: 0.2, lunge: 0.3, step: null,
    reach: 4.8, arc: 3.14, band: [0, 3.0], parry: null, block: false, power: 1.0, shove: 7 },
  reapL: { pin: true, name: '跪斩', from: 'left', keys: ['reapL_w1', 'reapL_w2', 'reapL_via', 'reapL_hit', 'reapL_through', 'reapL_settle'], thrown: 'thrownLow', stagger: 'stagger', hold: 0.26, strike: 0.34, lead: 0.7, lead2: 0.5, rest2: 0.14, lunge: 0, step: null,
    reach: 2.85, arc: 1.2, band: [0.3, 2.2], parry: ['J', 'K'], block: true, power: 1.0 },
  pulse: { pin: true, name: '潮', from: 'body', hand: 'L', slam: 'seafire', keys: ['pulse_w1', 'pulse_w2', null, 'pulse_hit', 'pulse_through', 'pulse_settle'], thrown: 'thrownLow', stagger: 'stagger', hold: 0.3, strike: 0.36, lead: 0.7, lead2: 0.56, rest2: 0.16, lunge: 0, step: null,
    reach: 4.2, arc: 3.14, band: [0, 3.0], parry: null, block: false, power: 0.8, shove: 7 },
  reapR: { pin: true, name: '跪回', from: 'right', keys: ['reapR_w1', 'reapR_w2', 'reapR_via', 'reapR_hit', 'reapR_through', 'reapR_settle'], thrown: 'thrownLow', stagger: 'stagger', hold: 0.26, strike: 0.34, lead: 0.7, lead2: 0.5, rest2: 0.14, lunge: 0, step: null,
    reach: 2.85, arc: 1.2, band: [0.3, 2.2], parry: ['L', 'K'], block: true, power: 1.0 },
};

/**
 * Its patterns, with the rhythm of a swell: a long pull, short ones on top of it, a long one to finish. Stage 1 (above two
 * thirds of its life): steel both ways; the fire on the floor and the overhead after it; the boarding stride and a backstroke.
 * Stage 2: three, and the ring among them. Stage 3: four and five, quicker — and the drowning.
 */
export const STRINGS = [
  { id: 'broadside', blows: ['cutL', 'cutR'], beats: [1.6, 1.2], w: 3, stage: 1 },
  { id: 'firewash', blows: ['wash', 'chop'], beats: [1.5, 1.4], w: 3, stage: 1 },
  { id: 'boarding', blows: ['board', 'cutR'], beats: [1.4, 1.1], w: 3, stage: 1 },
  { id: 'gunwale', blows: ['cutL', 'wash', 'cutR'], beats: [1.3, 0.9, 1.0], w: 3, stage: 2 },
  { id: 'lighthouse', blows: ['beacon', 'cutL', 'chop'], beats: [1.4, 0.9, 1.3], w: 3, stage: 2 },
  { id: 'boarders', blows: ['board', 'chop', 'wash'], beats: [1.3, 1.0, 0.9], w: 2, stage: 2 },
  { id: 'drowning', blows: ['drown', 'reapL', 'pulse', 'reapR', 'beacon'], beats: [1.3, 0.8, 0.9, 0.8, 1.1], w: 3, stage: 3 },
  { id: 'swell', blows: ['cutR', 'cutL', 'beacon', 'chop'], beats: [1.0, 0.7, 1.0, 1.4], w: 3, stage: 3 },
  { id: 'storm', blows: ['wash', 'cutL', 'cutR', 'board'], beats: [1.0, 0.8, 0.7, 1.2], w: 2, stage: 3 },
];

const { one, seq, still: stillOf, sway } = clipKit(KEYS);
const block = (n, hold = 0.3) => seq(n, [[0, n], [hold, n], [hold + 0.4, 'guard']]);
/** Everything else it does. */
export const CLIPS = {
  // on guard it rolls, slowly, from one foot to the other: a deck in a swell
  guard: sway('guard', 'guard', 'guard2', 3.4), post: one('post', KEYS.post),
  // it lifts its head, then the lantern, and the fire in it wakes; and lets them down again
  rise: seq('rise', [[0, 'post'], [1.0, 'wake'], [1.9, 'lift'], [2.6, 'lift'], [3.3, 'gather'], [3.8, 'guard']]),
  down: seq('down', [[0, 'guard'], [0.8, 'lift'], [1.6, 'wake'], [2.4, 'post']]),
  blockL: block('blockL'), blockR: block('blockR'), blockHigh: block('blockHigh'), blockLow: block('blockLow'),
  thrownL: seq('thrownL', [[0, 'thrownL'], [0.5, 'thrownL']]), thrownR: seq('thrownR', [[0, 'thrownR'], [0.5, 'thrownR']]), thrownUp: seq('thrownUp', [[0, 'thrownUp'], [0.5, 'thrownUp']]), thrownLow: seq('thrownLow', [[0, 'thrownLow'], [0.5, 'thrownLow']]),
  // the guard gives way: the hanger goes where the parry sent it, and then the body's weight takes it forward and down onto the lantern
  // (while its guard is down its own clock runs at less than half: these are quick so that it is down well before the opening is over)
  staggerL: seq('staggerL', [[0, 'thrownL'], [0.16, 'thrownL'], [0.58, 'lurch'], [1.04, 'broken']]),
  staggerR: seq('staggerR', [[0, 'thrownR'], [0.16, 'thrownR'], [0.6, 'lurch'], [1.06, 'broken']]),
  staggerUp: seq('staggerUp', [[0, 'thrownUp'], [0.16, 'thrownUp'], [0.68, 'lurch'], [1.14, 'broken']]),
  stagger: seq('stagger', [[0, 'lurch'], [0.26, 'lurch'], [0.74, 'broken']]),
  buckle: seq('buckle', [[0, 'buckle'], [0.24, 'buckle'], [0.8, 'broken']]),
  dazed: sway('dazed', 'broken', 'broken2', 2.9),
  recover: seq('recover', [[0, 'broken'], [0.46, 'haul'], [0.96, 'guard']]),
  // a stage of the fight ends: the lantern up over the crest, flaring (the blast at 1.5 s, as it is thrust out before the breast)
  surge: seq('surge', [[0, 'guard'], [0.62, 'surge1'], [1.2, 'surge2'], [1.5, 'surge3'], [1.9, 'surge3'], [2.5, 'guard']]),
  flinch: seq('flinch', [[0, 'flinch'], [0.22, 'flinch'], [0.66, 'guard']]),
  doomed: sway('doomed', 'broken', 'broken2', 1.5),
};
/** The clip that stands it in one stance (for a look). */
export const still = stillOf;
/** Lay a string of its blows out as one clip. */
export const buildString = (blows, o) => build(MOVES, blows, o);
/**
 * How it carries itself: it fights at the length of its hanger and a little more, gives up a short pace as it gathers, walks
 * heavily and turns like a hull (slowly: it can be stepped round while it gathers). The boarding stride carries it in from far off.
 */
export const MOVES = { KEYS, BLOWS, STRINGS, CLIPS, tune: { pref: 1.65, back: 0.22, walk: [1.1, 1.8], turn: 1.7, gap: 2.0, radius: 0.55, reachBody: 0.62, gazeMax: 0.8, post: 'post', rise: 'rise', down: 'down' } };
