// 无垢王 · The Unstained King — how he fights. (How stances are written: ../stance.js; the worked example: ../moves.js.)
//
// Majesty and stillness. He does not hurry, crouch or give ground: he walks, upright, and between his blows he is as
// still as the statues of his hall. The sword is in the right hand alone, carried low — the arm hanging, the hand by
// his hip, the long blade levelled at the pilgrim — and every cut is lifted out of that stillness, shown, and
// delivered long and exact, with a straight arm, like a scythe's stroke. The bell in the left hand is his second weapon: a toll is a wave through the
// air that no steel can meet. So the lesson of this fight is the whole game at once: steel and bell alternate, and the
// pilgrim must parry and dodge by turns. Each wind-up is a shape nothing else of his has:
//   forehand (cutL)  the sword arm carried out wide to his right at the height of the shoulder, the blade trailing out and back
//   backhand (cutR)  the sword arm folded across the breast, the hilt before his left shoulder, the blade back over it
//   sentence (doom)  the sword arm straight up and the sword straight up from it, point to the vault, the bell at his hip
//   thrust           the hilt drawn back by his hip, the point levelled at the pilgrim under the outstretched bell arm
//   reap             the sword arm let straight down, the point trailing on the floor behind his right heel
//   toll             the bell lifted high beside the helm, its mouth to the pilgrim — the sword does not move
//   rise             (the last third of his life) the point on the floor at his LEFT, where a forehand or a reap ends: the cut that comes back
// The left hand is never on the sword: it carries the bell (the rig's `offhand`), so every stance says where it is.
import { K, D, buildString as build, clipKit } from '../stance.js';

const FEET = { R: [-0.15, -0.06, -14 * D], L: [0.14, 0.08, 8 * D] };
/** The bell hand: wrist at `at`, the knuckles toward `fingers`, the back of the hand toward `back` (the bell hangs away from the thumb: with the thumb up, mouth down). */
const hand = (at, fingers = [-0.12, -0.05, 1], back = [1, 0, 0.12]) => ({ at, fingers, back });
const HIP = hand([0.3, -0.46, 0.2]);                                    // the bell hanging still at his left hip
/** A stance of the king's: upright, feet close, the bell at his hip unless it says otherwise. */
const k = (o) => K({ hips: [0, -0.02, 0], spine: [0, 0, 0], feet: FEET, left: HIP, ...o });

export const KEYS = {
  // the low ward: the sword arm hanging, the hand by the right hip, the long blade levelled from it — its point before the pilgrim's breast
  guard: k({ spine: [-4 * D, 0, 0], grip: [-0.32, -0.5, 0.22], blade: [0.1, -0.3, 0.95], edge: [0.2, -0.93, -0.3] }),
  // the breath before a string: the arm straightens forward and the point comes up to the pilgrim's face — every blow is lifted from here
  gather: k({ hips: [0, -0.02, -0.02], spine: [-3 * D, -0.01, 0], grip: [-0.32, -0.22, 0.52], blade: [0.05, 0.22, 0.975], edge: [0.2, -0.95, 0.2] }),
  // coming back to it after a string
  haul: k({ hips: [0, -0.03, 0.02], spine: [0, 0.06, 0], grip: [-0.3, -0.5, 0.26], blade: [0.12, -0.38, 0.92], edge: [0.2, -0.9, -0.38], feet: { R: [-0.16, -0.08, -16 * D], L: [0.14, 0.12, 8 * D] } }),
  // ── at his post, before the throne: the sword's point on the floor at his right, the hand on it at the breast; the bell at his hip, the head bowed
  post: k({ gaze: false, hips: [0, 0, 0], spine: [0, 0.03, 0], head: [0, 0.34], grip: [-0.3, -0.245, 0.24], blade: [0, -1, 0], edge: [1, 0, 0], left: hand([0.3, -0.46, 0.16]), feet: { R: [-0.13, 0, -12 * D], L: [0.13, 0, 12 * D] } }),
  // he lifts his head …
  wake: k({ hips: [0, 0, 0], grip: [-0.3, -0.245, 0.24], blade: [0, -1, 0], edge: [1, 0, 0], left: hand([0.3, -0.46, 0.16]), feet: { R: [-0.13, 0, -12 * D], L: [0.13, 0, 12 * D] } }),
  // … rings the bell once, slowly …
  ringUp: k({ hips: [0, 0, 0], grip: [-0.3, -0.245, 0.24], blade: [0, -1, 0], edge: [1, 0, 0], left: hand([0.3, -0.14, 0.34], [0, 0.5, 0.87], [1, 0, 0]), feet: { R: [-0.13, 0, -12 * D], L: [0.13, 0, 12 * D] } }),
  ringDown: k({ hips: [0, -0.01, 0.01], spine: [0, 0.03, 0], grip: [-0.3, -0.235, 0.24], blade: [0, -1, 0], edge: [1, 0, 0], left: hand([0.3, -0.36, 0.42], [0, -0.22, 0.975], [1, 0, 0]), feet: { R: [-0.13, 0, -12 * D], L: [0.13, 0, 12 * D] } }),
  // … and the point comes off the floor as the hand goes down to his hip
  draw: k({ hips: [0, -0.01, 0], grip: [-0.3, -0.36, 0.26], blade: [0.05, -0.8, 0.6], edge: [0.4, -0.55, -0.73], feet: { R: [-0.14, -0.03, -13 * D], L: [0.135, 0.04, 10 * D] } }),

  // ── forehand, from the player's left: the sword arm carried out wide at the height of the shoulder, the blade trailing back
  //    behind the shoulder plate; the bell hand before him. The arm comes down and round like a scythe's, straight, the blade
  //    level at the pilgrim's breast, and ends before his left side — the bell hand gone back to his hip out of its way
  cutL_w1: k({ hips: [-0.02, -0.03, -0.04], hipYaw: -10 * D, spine: [-24 * D, -0.02, -0.03], grip: [-0.72, 0.06, -0.3], blade: [-0.8, 0.05, -0.6], edge: [-0.6, 0, 0.8],
    left: hand([0.14, -0.3, 0.44], [-0.35, 0.05, 0.93], [0.93, 0, 0.35]), feet: { R: [-0.2, -0.2, -30 * D], L: [0.14, 0.1, 6 * D] } }),
  cutL_w2: k({ hips: [-0.03, -0.03, -0.06], hipYaw: -12 * D, spine: [-30 * D, -0.04, -0.04], grip: [-0.7, 0.08, -0.38], blade: [-0.45, -0.02, -0.89], edge: [-0.89, 0, 0.45],
    left: hand([0.16, -0.3, 0.46], [-0.4, 0.05, 0.91], [0.91, 0, 0.4]), feet: { R: [-0.2, -0.2, -30 * D], L: [0.14, 0.1, 6 * D] } }),
  cutL_via: k({ hips: [0, -0.03, 0.04], hipYaw: -2 * D, spine: [-8 * D, 0.06, 0], grip: [-0.49, -0.42, 0.26], blade: [-0.86, -0.1, 0.5], edge: [0.5, -0.2, 0.84],
    left: hand([0.28, -0.38, 0.26], [-0.05, -0.1, 0.99], [1, 0, 0.05]), feet: { R: [-0.19, -0.18, -27 * D], L: [0.145, 0.28, 6 * D] } }),
  cutL_hit: k({ hips: [0.03, -0.04, 0.12], hipYaw: 6 * D, spine: [12 * D, 0.14, 0.03], grip: [-0.15, -0.54, 0.28], blade: [-0.2, -0.14, 0.97], edge: [0.95, -0.2, 0.2],
    left: hand([0.38, -0.46, 0.04], [0.15, -0.2, 0.97], [0.98, 0, -0.18]), feet: { R: [-0.18, -0.16, -24 * D], L: [0.15, 0.4, 6 * D] } }),
  cutL_through: k({ hips: [0.06, -0.05, 0.14], hipYaw: 12 * D, spine: [26 * D, 0.16, 0.06], grip: [0.1, -0.5, 0.25], blade: [0.95, -0.15, 0.27], edge: [0.27, -0.1, -0.96],
    left: hand([0.38, -0.48, -0.02], [0.2, -0.25, 0.95], [0.97, 0, -0.24]), feet: { R: [-0.18, -0.16, -24 * D], L: [0.15, 0.4, 6 * D] } }),
  cutL_settle: k({ hips: [0.07, -0.05, 0.13], hipYaw: 14 * D, spine: [30 * D, 0.16, 0.06], grip: [0.15, -0.46, 0.19], blade: [0.92, -0.2, 0.33], edge: [0.33, -0.1, -0.94],
    left: hand([0.38, -0.48, -0.02], [0.2, -0.25, 0.95], [0.97, 0, -0.24]), feet: { R: [-0.18, -0.16, -24 * D], L: [0.15, 0.4, 6 * D] } }),

  // ── backhand, from the player's right: the sword arm folded across the breast, the hilt before the left shoulder, the blade back
  //    over it; the bell hand let down. It comes down and round the other way, and ends before his right side — where a forehand is lifted from
  cutR_w1: k({ hips: [0.02, -0.03, -0.03], hipYaw: 8 * D, spine: [22 * D, -0.02, 0.03], grip: [0.26, 0.05, 0.3], blade: [0.52, 0.4, -0.755], edge: [0.8, -0.15, 0.58],
    left: hand([0.36, -0.5, -0.02], [0.1, -0.4, 0.91], [1, 0, -0.1]), feet: { R: [-0.14, -0.02, -10 * D], L: [0.2, -0.14, 24 * D] } }),
  cutR_w2: k({ hips: [0.03, -0.03, -0.05], hipYaw: 10 * D, spine: [28 * D, -0.03, 0.04], grip: [0.3, 0.07, 0.26], blade: [0.6, 0.36, -0.715], edge: [0.76, -0.15, 0.63],
    left: hand([0.36, -0.5, -0.06], [0.12, -0.42, 0.9], [1, 0, -0.12]), feet: { R: [-0.14, -0.02, -10 * D], L: [0.2, -0.14, 24 * D] } }),
  cutR_via: k({ hips: [0, -0.03, 0.04], hipYaw: 2 * D, spine: [8 * D, 0.06, 0], grip: [0, -0.3, 0.4], blade: [0.9, -0.05, 0.43], edge: [-0.43, -0.2, 0.88],
    left: hand([0.36, -0.48, 0.06], [0.05, -0.3, 0.95], [1, 0, -0.05]), feet: { R: [-0.15, 0.16, -9 * D], L: [0.19, -0.1, 21 * D] } }),
  cutR_hit: k({ hips: [-0.03, -0.04, 0.12], hipYaw: -6 * D, spine: [-12 * D, 0.14, -0.03], grip: [-0.28, -0.52, 0.2], blade: [0.2, -0.14, 0.97], edge: [-0.95, -0.2, 0.2],
    left: hand([0.34, -0.46, 0.2]), feet: { R: [-0.16, 0.34, -8 * D], L: [0.18, -0.04, 18 * D] } }),
  cutR_through: k({ hips: [-0.06, -0.05, 0.14], hipYaw: -12 * D, spine: [-26 * D, 0.16, -0.06], grip: [-0.48, -0.46, 0.04], blade: [-0.95, -0.15, 0.27], edge: [-0.27, -0.1, -0.96],
    left: hand([0.26, -0.4, 0.34], [-0.3, -0.05, 0.95], [0.95, 0, 0.3]), feet: { R: [-0.16, 0.34, -8 * D], L: [0.18, -0.04, 18 * D] } }),
  cutR_settle: k({ hips: [-0.07, -0.05, 0.13], hipYaw: -14 * D, spine: [-30 * D, 0.16, -0.06], grip: [-0.5, -0.44, -0.04], blade: [-0.92, -0.2, 0.33], edge: [-0.33, -0.1, -0.94],
    left: hand([0.24, -0.4, 0.36], [-0.34, -0.05, 0.94], [0.94, 0, 0.34]), feet: { R: [-0.16, 0.34, -8 * D], L: [0.18, -0.04, 18 * D] } }),

  // ── the sentence, from above: the sword arm raised straight up beside the crown and the sword on up from it, point to the
  //    vault — and brought straight down with the arm straight, the blade a little behind the arm all the way; its point ends in the floor
  doom_w1: k({ hips: [0, -0.01, -0.03], spine: [0, -0.05, 0], grip: [-0.2, 0.57, 0.02], blade: [-0.03, 0.92, -0.39], edge: [0.5, 0.2, 0.84],
    left: hand([0.32, -0.44, 0.22]), feet: { R: [-0.15, -0.08, -14 * D], L: [0.14, 0.06, 8 * D] } }),
  doom_w2: k({ hips: [0, 0, -0.05], spine: [0, -0.09, 0], grip: [-0.2, 0.575, -0.02], blade: [-0.03, 0.87, -0.49], edge: [0.5, 0.3, 0.81],
    left: hand([0.32, -0.44, 0.22]), feet: { R: [-0.15, -0.08, -14 * D], L: [0.14, 0.06, 8 * D] } }),
  doom_via: k({ hips: [0, -0.03, 0.03], spine: [0, 0.05, 0], grip: [-0.215, 0.3, 0.495], blade: [0, 0.99, 0.15], edge: [0.35, -0.14, 0.93],
    left: hand([0.34, -0.44, 0.16]), feet: { R: [-0.16, -0.1, -16 * D], L: [0.14, 0.22, 7 * D] } }),
  doom_hit: k({ hips: [0, -0.06, 0.12], spine: [0, 0.2, 0], grip: [-0.19, -0.52, 0.255], blade: [0.04, -0.26, 0.965], edge: [0.3, -0.92, -0.26],
    left: hand([0.38, -0.42, 0.08], [0.15, -0.2, 0.97], [0.98, 0, -0.18]), feet: { R: [-0.17, -0.12, -18 * D], L: [0.14, 0.38, 6 * D] } }),
  doom_through: k({ hips: [0, -0.1, 0.14], spine: [0, 0.3, 0], grip: [-0.19, -0.54, 0.24], blade: [0.04, -0.6, 0.8], edge: [0.3, -0.76, -0.57],
    left: hand([0.4, -0.42, 0.04], [0.2, -0.25, 0.95], [0.97, 0, -0.24]), feet: { R: [-0.17, -0.12, -18 * D], L: [0.14, 0.38, 6 * D] } }),
  doom_settle: k({ hips: [0, -0.1, 0.13], spine: [0, 0.3, 0], grip: [-0.2, -0.52, 0.26], blade: [0.04, -0.7, 0.713], edge: [0.3, -0.68, -0.67],
    left: hand([0.4, -0.42, 0.04], [0.2, -0.25, 0.95], [0.97, 0, -0.24]), feet: { R: [-0.17, -0.12, -18 * D], L: [0.14, 0.38, 6 * D] } }),

  // ── thrust: the hilt drawn back by the right hip, the point levelled at the pilgrim under the outstretched bell arm
  thrust_w1: k({ hips: [-0.02, -0.02, -0.06], hipYaw: -10 * D, spine: [-20 * D, 0.02, 0], grip: [-0.42, -0.3, -0.14], blade: [0.198, -0.198, 0.96], edge: [0.2, -0.95, -0.24],
    left: hand([-0.06, -0.06, 0.6], [-0.3, -0.05, 0.95], [0.95, 0, 0.3]), feet: { R: [-0.2, -0.22, -32 * D], L: [0.13, 0.12, 4 * D] } }),
  thrust_w2: k({ hips: [-0.03, -0.02, -0.08], hipYaw: -12 * D, spine: [-24 * D, 0.02, 0], grip: [-0.44, -0.3, -0.2], blade: [0.2, -0.2, 0.96], edge: [0.2, -0.95, -0.24],
    left: hand([-0.07, -0.06, 0.62], [-0.33, -0.05, 0.94], [0.94, 0, 0.33]), feet: { R: [-0.2, -0.22, -32 * D], L: [0.13, 0.12, 4 * D] } }),
  thrust_hit: k({ hips: [0.03, -0.05, 0.16], hipYaw: 6 * D, spine: [10 * D, 0.12, 0], grip: [-0.14, -0.42, 0.44], blade: [0.05, -0.16, 0.985], edge: [0.2, -0.95, -0.16],
    left: hand([0.36, -0.44, 0.04], [0.1, -0.2, 0.97], [1, 0, -0.1]), feet: { R: [-0.18, -0.14, -24 * D], L: [0.13, 0.5, 2 * D] } }),
  thrust_through: k({ hips: [0.03, -0.06, 0.17], hipYaw: 7 * D, spine: [11 * D, 0.13, 0], grip: [-0.14, -0.43, 0.46], blade: [0.05, -0.17, 0.984], edge: [0.2, -0.95, -0.17],
    left: hand([0.36, -0.44, 0.02], [0.1, -0.2, 0.97], [1, 0, -0.1]), feet: { R: [-0.18, -0.14, -24 * D], L: [0.13, 0.5, 2 * D] } }),
  thrust_settle: k({ hips: [0.02, -0.04, 0.12], hipYaw: 3 * D, spine: [5 * D, 0.08, 0], grip: [-0.22, -0.46, 0.34], blade: [0.08, -0.24, 0.967], edge: [0.2, -0.93, -0.25],
    left: hand([0.34, -0.44, 0.08]), feet: { R: [-0.18, -0.14, -24 * D], L: [0.13, 0.5, 2 * D] } }),

  // ── reap, low: the sword arm let straight down, the point trailing on the floor behind his right heel — then he bows to it and the
  //    blade goes round at the height of the ankle like a scythe, to his left side
  reap_w1: k({ hips: [-0.02, -0.04, -0.03], hipYaw: -10 * D, spine: [-22 * D, 0.08, -0.04], grip: [-0.4, -0.56, -0.12], blade: [-0.8, -0.45, -0.4], edge: [-0.45, 0, 0.89],
    left: hand([0.12, -0.28, 0.44], [-0.35, 0.05, 0.93], [0.93, 0, 0.35]), feet: { R: [-0.22, -0.2, -32 * D], L: [0.14, 0.12, 6 * D] } }),
  reap_w2: k({ hips: [-0.03, -0.04, -0.05], hipYaw: -12 * D, spine: [-28 * D, 0.1, -0.05], grip: [-0.4, -0.56, -0.16], blade: [-0.5, -0.66, -0.56], edge: [-0.6, -0.05, 0.8],
    left: hand([0.14, -0.28, 0.46], [-0.4, 0.05, 0.91], [0.91, 0, 0.4]), feet: { R: [-0.22, -0.2, -32 * D], L: [0.14, 0.12, 6 * D] } }),
  reap_via: k({ hips: [0, -0.06, 0.04], hipYaw: -2 * D, spine: [-8 * D, 0.2, -0.02], grip: [-0.38, -0.56, 0.12], blade: [-0.62, -0.68, 0.39], edge: [0.5, -0.1, 0.86],
    left: hand([0.28, -0.38, 0.26], [-0.05, -0.1, 0.99], [1, 0, 0.05]), feet: { R: [-0.2, -0.17, -29 * D], L: [0.145, 0.3, 6 * D] } }),
  reap_hit: k({ hips: [0.03, -0.09, 0.14], hipYaw: 6 * D, spine: [10 * D, 0.28, 0.03], grip: [-0.14, -0.56, 0.24], blade: [-0.12, -0.64, 0.76], edge: [0.95, -0.1, 0.25],
    left: hand([0.38, -0.46, 0.04], [0.15, -0.2, 0.97], [0.98, 0, -0.18]), feet: { R: [-0.19, -0.14, -26 * D], L: [0.15, 0.44, 6 * D] } }),
  reap_through: k({ hips: [0.06, -0.09, 0.15], hipYaw: 12 * D, spine: [26 * D, 0.26, 0.06], grip: [0.06, -0.54, 0.24], blade: [0.74, -0.62, 0.26], edge: [0.3, -0.05, -0.95],
    left: hand([0.38, -0.48, -0.02], [0.2, -0.25, 0.95], [0.97, 0, -0.24]), feet: { R: [-0.19, -0.14, -26 * D], L: [0.15, 0.44, 6 * D] } }),
  reap_settle: k({ hips: [0.07, -0.08, 0.14], hipYaw: 14 * D, spine: [30 * D, 0.22, 0.06], grip: [0.12, -0.5, 0.2], blade: [0.84, -0.46, 0.29], edge: [0.3, -0.05, -0.95],
    left: hand([0.38, -0.48, -0.02], [0.2, -0.25, 0.95], [0.97, 0, -0.24]), feet: { R: [-0.19, -0.14, -26 * D], L: [0.15, 0.44, 6 * D] } }),

  // ── the cut that comes back (the last third of his life): from where a forehand or a reap ends — the sword at his left side,
  //    its point low — it returns rising across the pilgrim, a stride with it, and stands high at his right
  rise_w1: k({ hips: [0.07, -0.06, 0.1], hipYaw: 14 * D, spine: [30 * D, 0.16, 0.06], grip: [0.14, -0.48, 0.2], blade: [0.92, -0.26, 0.29], edge: [-0.3, 0, 0.95],
    left: hand([0.38, -0.48, -0.02], [0.2, -0.25, 0.95], [0.97, 0, -0.24]), feet: { R: [-0.18, -0.16, -24 * D], L: [0.15, 0.4, 6 * D] } }),
  rise_w2: k({ hips: [0.08, -0.06, 0.08], hipYaw: 16 * D, spine: [34 * D, 0.18, 0.07], grip: [0.16, -0.48, 0.16], blade: [0.94, -0.3, 0.16], edge: [-0.16, 0, 0.99],
    left: hand([0.38, -0.48, -0.04], [0.2, -0.25, 0.95], [0.97, 0, -0.24]), feet: { R: [-0.18, -0.16, -24 * D], L: [0.15, 0.4, 6 * D] } }),
  rise_via: k({ hips: [0.02, -0.05, 0.1], hipYaw: 6 * D, spine: [12 * D, 0.12, 0.02], grip: [-0.04, -0.52, 0.3], blade: [0.68, -0.42, 0.6], edge: [-0.6, 0.1, 0.79],
    left: hand([0.38, -0.46, 0.04], [0.15, -0.2, 0.97], [0.98, 0, -0.18]), feet: { R: [-0.17, 0.06, -16 * D], L: [0.155, 0.36, 8 * D] } }),
  rise_hit: k({ hips: [-0.02, -0.04, 0.14], hipYaw: -4 * D, spine: [-8 * D, 0.08, -0.02], grip: [-0.3, -0.5, 0.26], blade: [0.12, -0.08, 0.99], edge: [-0.8, 0.55, 0.2],
    left: hand([0.34, -0.44, 0.16]), feet: { R: [-0.16, 0.36, -8 * D], L: [0.16, 0.2, 10 * D] } }),
  rise_through: k({ hips: [-0.05, -0.02, 0.12], hipYaw: -10 * D, spine: [-22 * D, -0.02, -0.05], grip: [-0.52, -0.1, 0.22], blade: [-0.6, 0.55, 0.58], edge: [-0.6, 0.3, -0.74],
    left: hand([0.3, -0.42, 0.26], [-0.2, -0.05, 0.98], [0.98, 0, 0.2]), feet: { R: [-0.16, 0.36, -8 * D], L: [0.16, 0.2, 10 * D] } }),
  rise_settle: k({ hips: [-0.05, -0.02, 0.1], hipYaw: -12 * D, spine: [-24 * D, -0.03, -0.05], grip: [-0.58, 0.26, 0.12], blade: [-0.7, 0.7, 0.1], edge: [-0.5, -0.3, -0.81],
    left: hand([0.28, -0.42, 0.28], [-0.25, -0.05, 0.97], [0.97, 0, 0.25]), feet: { R: [-0.16, 0.36, -8 * D], L: [0.16, 0.2, 10 * D] } }),

  // ── the stoop (a rank's craft): the sword arm lifted high before him, the hand above the crown, and the blade let hang from it point
  //    DOWN at the pilgrim's face — the sword held as a judge holds it over the one kneeling. Then it is driven down and in, the arm
  //    straightening, a stride with it. (The sentence stands the sword straight up; the thrust lies by the hip, level: nothing else of
  //    his hangs the point from above.)
  smite_w1: k({ hips: [0, -0.01, -0.04], spine: [-6 * D, -0.06, 0], grip: [-0.24, 0.42, 0.24], blade: [0.08, -0.38, 0.92], edge: [0.15, -0.9, -0.38],
    left: hand([0.32, -0.44, 0.2]), feet: { R: [-0.17, -0.14, -18 * D], L: [0.14, 0.08, 8 * D] } }),
  smite_w2: k({ hips: [0, 0, -0.06], spine: [-8 * D, -0.09, 0], grip: [-0.22, 0.48, 0.18], blade: [0.08, -0.42, 0.9], edge: [0.15, -0.88, -0.42],
    left: hand([0.32, -0.44, 0.2]), feet: { R: [-0.17, -0.14, -18 * D], L: [0.14, 0.08, 8 * D] } }),
  smite_hit: k({ hips: [0.03, -0.05, 0.16], hipYaw: 6 * D, spine: [8 * D, 0.14, 0], grip: [-0.18, -0.06, 0.6], blade: [0.05, -0.34, 0.94], edge: [0.15, -0.9, -0.33],
    left: hand([0.36, -0.44, 0.04], [0.1, -0.2, 0.97], [1, 0, -0.1]), feet: { R: [-0.18, -0.14, -24 * D], L: [0.13, 0.5, 2 * D] } }),
  smite_through: k({ hips: [0.03, -0.06, 0.17], hipYaw: 7 * D, spine: [9 * D, 0.15, 0], grip: [-0.18, -0.1, 0.62], blade: [0.05, -0.38, 0.92], edge: [0.15, -0.88, -0.37],
    left: hand([0.36, -0.44, 0.02], [0.1, -0.2, 0.97], [1, 0, -0.1]), feet: { R: [-0.18, -0.14, -24 * D], L: [0.13, 0.5, 2 * D] } }),
  smite_settle: k({ hips: [0.02, -0.04, 0.12], hipYaw: 3 * D, spine: [5 * D, 0.08, 0], grip: [-0.22, -0.4, 0.36], blade: [0.08, -0.3, 0.95], edge: [0.2, -0.92, -0.3],
    left: hand([0.34, -0.44, 0.08]), feet: { R: [-0.18, -0.14, -24 * D], L: [0.13, 0.5, 2 * D] } }),

  // ── the toll: the bell lifted high beside the helm, its mouth to the pilgrim — a shape no sword blow has — then swung
  //    down and out. The sword keeps its ward and does not move.
  toll_w1: k({ hips: [0, -0.01, -0.02], spine: [-8 * D, -0.02, 0.02], grip: [-0.33, -0.5, 0.2], blade: [0.08, -0.31, 0.947], edge: [0.2, -0.93, -0.3],
    left: hand([0.38, 0.28, 0.08], [0, 0.95, -0.3], [1, 0, 0]) }),
  toll_w2: k({ hips: [0, 0, -0.03], spine: [-12 * D, -0.05, 0.03], grip: [-0.34, -0.5, 0.18], blade: [0.06, -0.32, 0.945], edge: [0.2, -0.93, -0.3],
    left: hand([0.4, 0.36, 0], [0.05, 0.99, -0.12], [0.99, -0.05, 0.02]) }),
  toll_via: k({ hips: [0, -0.02, 0.02], spine: [-4 * D, 0.03, 0], grip: [-0.34, -0.5, 0.18], blade: [0.05, -0.33, 0.943], edge: [0.2, -0.93, -0.3],
    left: hand([0.36, 0.14, 0.38], [0, 0.55, 0.835], [1, 0, 0]) }),
  toll_hit: k({ hips: [0, -0.04, 0.08], spine: [4 * D, 0.12, 0], grip: [-0.35, -0.5, 0.14], blade: [0.03, -0.36, 0.932], edge: [0.2, -0.92, -0.34],
    left: hand([0.3, -0.24, 0.5], [0.05, -0.12, 0.99], [1, 0, -0.05]), feet: { R: [-0.16, -0.08, -16 * D], L: [0.14, 0.14, 8 * D] } }),
  toll_through: k({ hips: [0, -0.04, 0.08], spine: [5 * D, 0.13, 0], grip: [-0.35, -0.5, 0.14], blade: [0.03, -0.36, 0.932], edge: [0.2, -0.92, -0.34],
    left: hand([0.34, -0.38, 0.42], [0.1, -0.45, 0.89], [1, 0, -0.1]), feet: { R: [-0.16, -0.08, -16 * D], L: [0.14, 0.14, 8 * D] } }),
  toll_settle: k({ hips: [0, -0.03, 0.05], spine: [2 * D, 0.08, 0], grip: [-0.33, -0.5, 0.2], blade: [0.08, -0.32, 0.944], edge: [0.2, -0.93, -0.3],
    left: hand([0.32, -0.44, 0.26], [-0.08, -0.1, 0.99], [1, 0, 0.1]), feet: { R: [-0.16, -0.08, -16 * D], L: [0.14, 0.14, 8 * D] } }),

  // ── he stops the pilgrim's swings with the levelled blade, a hand's breadth moved: carried to his right, to his left, lifted across (a cut from above), dropped (one from below)
  blockR: k({ spine: [-6 * D, 0.02, 0], grip: [-0.36, -0.5, 0.22], blade: [-0.22, -0.4, 0.89], edge: [-0.3, -0.85, -0.44] }),
  blockL: k({ spine: [6 * D, 0.02, 0], grip: [-0.26, -0.5, 0.26], blade: [0.42, -0.38, 0.82], edge: [0.4, -0.86, -0.3] }),
  blockHigh: k({ spine: [0, 0.02, 0], grip: [-0.32, -0.42, 0.3], blade: [0.6, -0.05, 0.8], edge: [0.1, 0.99, 0] }),
  blockLow: k({ spine: [0, 0.04, 0], grip: [-0.3, -0.5, 0.24], blade: [0.15, -0.62, 0.77], edge: [0.2, -0.75, -0.63] }),

  // ── his blow has been turned: the sword arm carried wide, the body turned after it, the bell swinging
  thrownL: k({ gaze: false, hips: [-0.04, -0.04, -0.08], hipYaw: -10 * D, spine: [-24 * D, -0.08, -0.06], head: [10 * D, -0.1], grip: [-0.68, 0.04, -0.2], blade: [-0.72, 0.66, 0.2], edge: [-0.5, -0.3, -0.81],
    left: hand([0.36, -0.3, 0.36], [0.3, 0.2, 0.93], [0.9, 0, -0.4]), feet: { R: [-0.24, -0.26, -34 * D], L: [0.15, 0.04, 8 * D] } }),
  thrownR: k({ gaze: false, hips: [0.04, -0.04, -0.08], hipYaw: 10 * D, spine: [22 * D, -0.08, 0.06], head: [-10 * D, -0.1], grip: [0.18, 0.1, 0.3], blade: [0.6, 0.66, -0.45], edge: [0.7, -0.2, 0.69],
    left: hand([0.44, -0.4, -0.1], [0.3, -0.5, 0.81], [0.9, 0, -0.4]), feet: { R: [-0.16, -0.06, -14 * D], L: [0.22, -0.2, 26 * D] } }),
  thrownUp: k({ gaze: false, hips: [0, -0.02, -0.1], spine: [0, -0.2, 0], head: [0, -0.2], grip: [-0.2, 0.5, -0.06], blade: [-0.08, 0.9, -0.43], edge: [0.5, 0.2, 0.84],
    left: hand([0.34, -0.34, 0.34], [0, 0.2, 0.98], [1, 0, 0]), feet: { R: [-0.2, -0.24, -24 * D], L: [0.15, 0, 10 * D] } }),
  thrownLow: k({ gaze: false, hips: [-0.04, -0.05, -0.08], hipYaw: -10 * D, spine: [-22 * D, 0.06, -0.05], head: [10 * D, 0], grip: [-0.5, -0.5, -0.14], blade: [-0.7, -0.4, -0.59], edge: [0.5, -0.2, -0.84],
    left: hand([0.36, -0.3, 0.36], [0.3, 0.2, 0.93], [0.9, 0, -0.4]), feet: { R: [-0.24, -0.26, -34 * D], L: [0.15, 0.04, 8 * D] } }),

  // ── his guard is broken. A king does not sprawl: the sword's point drops to the floor before him and stays there, both arms
  //    hang, the head bows — a statue that has lost its plumb, sagging forward over its sword. (lurch: the point on its way
  //    down; broken / broken2: the two ends of the slow sway he hangs in.)
  lurch: k({ gaze: false, hips: [0.02, -0.05, 0.1], hipPitch: 0.05, spine: [4 * D, 0.18, 0.03], head: [0, 0.15], grip: [-0.3, -0.52, 0.22], blade: [0.1, -0.5, 0.86], edge: [0.2, -0.85, -0.5],
    left: hand([0.34, -0.5, 0.14], [0.05, -0.6, 0.8], [1, 0, 0]), feet: { R: [-0.2, -0.12, -22 * D], L: [0.17, 0.3, 8 * D] } }),
  broken: k({ gaze: false, hips: [0.04, -0.1, 0.14], hipYaw: 5 * D, hipPitch: 0.08, spine: [8 * D, 0.3, 0.06], head: [-4 * D, 0.36], grip: [-0.3, -0.56, 0.18], blade: [0.1, -0.668, 0.737], edge: [0.2, -0.74, -0.65],
    left: hand([0.32, -0.56, 0.12], [0.02, -0.72, 0.69], [1, 0, 0.05]), feet: { R: [-0.22, -0.14, -24 * D], L: [0.18, 0.28, 10 * D] } }),
  broken2: k({ gaze: false, hips: [-0.03, -0.08, 0.1], hipYaw: -4 * D, hipPitch: 0.06, spine: [-6 * D, 0.26, -0.05], head: [6 * D, 0.4], grip: [-0.34, -0.56, 0.14], blade: [0.14, -0.66, 0.74], edge: [0.2, -0.74, -0.65],
    left: hand([0.36, -0.54, 0.06], [0.05, -0.76, 0.65], [1, 0, 0]), feet: { R: [-0.22, -0.14, -24 * D], L: [0.18, 0.28, 10 * D] } }),
  // driven down by the strike of wrath: lower over it, the knees giving
  buckle: k({ gaze: false, hips: [0, -0.2, 0.08], hipPitch: 0.1, spine: [3 * D, 0.36, 0.03], head: [0, 0.4], grip: [-0.3, -0.54, 0.2], blade: [0.1, -0.598, 0.795], edge: [0.2, -0.8, -0.57],
    left: hand([0.32, -0.54, 0.12], [0.02, -0.72, 0.69], [1, 0, 0.05]), feet: { R: [-0.24, -0.16, -26 * D], L: [0.2, 0.26, 12 * D] } }),
  // struck by something he could not ward (a spell): the bell drawn in, the head turned from it — no more than that
  flinch: k({ gaze: false, hips: [0, -0.04, -0.08], spine: [4 * D, 0.1, 0.03], head: [-8 * D, 0.15], grip: [-0.3, -0.48, 0.2], blade: [0.2, -0.4, 0.9], edge: [0.2, -0.9, -0.4],
    left: hand([0.24, -0.32, 0.3], [-0.3, 0.1, 0.95], [0.95, 0, 0.3]), feet: { R: [-0.18, -0.16, -20 * D], L: [0.15, 0.02, 10 * D] } }),

  // ── a third of his life is gone: he lets the sword's point down to the floor, lifts the bell over the crown and tolls it — the blast is the toll
  bellHigh: k({ gaze: false, hips: [0, 0, -0.02], spine: [0, -0.06, 0], head: [0, -0.1], grip: [-0.3, -0.54, 0.18], blade: [0.06, -0.775, 0.63], edge: [0.2, -0.62, -0.76],
    left: hand([0.3, 0.56, 0.02], [0, 0.98, -0.2], [1, 0, 0]) }),
  bellHigh2: k({ gaze: false, hips: [0, 0.005, -0.03], spine: [0, -0.09, 0], head: [0, -0.14], grip: [-0.3, -0.54, 0.17], blade: [0.06, -0.778, 0.626], edge: [0.2, -0.62, -0.76],
    left: hand([0.31, 0.58, -0.03], [0, 0.95, -0.31], [1, 0, 0]) }),
  bellStruck: k({ hips: [0, -0.03, 0.06], spine: [0, 0.12, 0], grip: [-0.3, -0.54, 0.16], blade: [0.06, -0.75, 0.66], edge: [0.2, -0.64, -0.74],
    left: hand([0.3, -0.2, 0.5], [0.05, -0.1, 0.99], [1, 0, -0.05]) }),
  bellAfter: k({ hips: [0, -0.03, 0.05], spine: [0, 0.1, 0], grip: [-0.31, -0.52, 0.18], blade: [0.07, -0.62, 0.78], edge: [0.2, -0.75, -0.63],
    left: hand([0.33, -0.4, 0.38], [0.1, -0.45, 0.89], [1, 0, -0.1]) }),
};

/**
 * Blows (see ../moves.js for the fields). hand: 'L' — the striking point is the bell's mouth, not the sword's; slam: 'toll' — a ring
 * goes out from it as it arrives. He does not lunge: he strides (lunge), and the toll he delivers where he stands.
 * hold: every blow, chained or not, is shown as long as the first of a string — it is the patterns' beats that take the stillness away.
 * reach is what the point really reaches when the blow lands (measured on his own rig at his size, then written at a man and a half).
 */
export const BLOWS = {
  cutL: { name: '正手斩', from: 'left', keys: ['cutL_w1', 'cutL_w2', 'cutL_via', 'cutL_hit', 'cutL_through', 'cutL_settle'], thrown: 'thrownL', hold: 0.3, strike: 0.36, lead: 0.8, lead2: 0.52, rest2: 0.16, lunge: 0.7, step: 'L',
    reach: 2.88, arc: 1.1, band: [0.7, 3.0], parry: ['J', 'I'], block: true, power: 1.0 },
  cutR: { name: '反手斩', from: 'right', keys: ['cutR_w1', 'cutR_w2', 'cutR_via', 'cutR_hit', 'cutR_through', 'cutR_settle'], thrown: 'thrownR', hold: 0.3, strike: 0.36, lead: 0.8, lead2: 0.52, rest2: 0.16, lunge: 0.7, step: 'R',
    reach: 2.72, arc: 1.1, band: [0.7, 3.0], parry: ['L', 'I'], block: true, power: 1.0 },
  doom: { name: '裁决', from: 'up', keys: ['doom_w1', 'doom_w2', 'doom_via', 'doom_hit', 'doom_through', 'doom_settle'], thrown: 'thrownUp', hold: 0.3, strike: 0.4, lead: 0.92, lead2: 0.62, rest2: 0.2, lunge: 0.7, step: 'L', heavy: true, slam: 'ground',
    reach: 2.8, arc: 0.32, band: [0, 3.6], parry: ['I', 'J', 'L'], block: true, power: 1.35 },
  thrust: { name: '直刺', from: 'thrust', keys: ['thrust_w1', 'thrust_w2', null, 'thrust_hit', 'thrust_through', 'thrust_settle'], thrown: 'thrownL', hold: 0.3, strike: 0.32, lead: 0.78, lead2: 0.54, rest2: 0.18, lunge: 0.8, step: 'L',
    reach: 3.12, arc: 0.2, band: [0.6, 2.8], parry: ['K', 'I', 'J', 'L'], block: true, power: 1.1 },
  reap: { name: '刈', from: 'down', keys: ['reap_w1', 'reap_w2', 'reap_via', 'reap_hit', 'reap_through', 'reap_settle'], thrown: 'thrownLow', stagger: 'staggerLow', hold: 0.3, strike: 0.4, lead: 0.84, lead2: 0.56, rest2: 0.16, lunge: 1.0, step: 'L',
    reach: 2.45, arc: 1.2, band: [0, 0.5], parry: ['K', 'J'], block: false, power: 0.9 },
  toll: { name: '钟鸣', from: 'body', hand: 'L', slam: 'toll', keys: ['toll_w1', 'toll_w2', 'toll_via', 'toll_hit', 'toll_through', 'toll_settle'], thrown: 'thrownL', stagger: 'stagger', hold: 0.34, strike: 0.42, lead: 0.86, lead2: 0.6, rest2: 0.22, lunge: 0, step: null,
    reach: 5.5, arc: 3.14, band: [0, 3], parry: null, block: false, power: 0.85, shove: 8 },
  rise: { name: '回锋', from: 'down', keys: ['rise_w1', 'rise_w2', 'rise_via', 'rise_hit', 'rise_through', 'rise_settle'], thrown: 'thrownR', hold: 0.3, strike: 0.34, lead: 0.72, lead2: 0.36, rest2: 0.14, lunge: 0.7, step: 'R',
    reach: 2.82, arc: 1.0, band: [0.3, 2.8], parry: ['K', 'L'], block: true, power: 1.15 },
  // the stoop: a thrust that comes from above — met as what comes from above is met (a swing up into it, or across it), never by a
  // swing down along it. A lane: a step aside lets it by.
  smite: { name: '垂刺', from: 'up', keys: ['smite_w1', 'smite_w2', null, 'smite_hit', 'smite_through', 'smite_settle'], thrown: 'thrownUp', hold: 0.32, strike: 0.34, lead: 0.86, lead2: 0.58, rest2: 0.18, lunge: 0.8, step: 'L',
    reach: 3.28, arc: 0.22, band: [0.8, 3.0], parry: ['I', 'J', 'L'], block: true, power: 1.2 },
};

/**
 * His patterns. Stage 1 (above two thirds of his life): two blows, each shown a long time — steel, steel; the sentence and
 * the point; the bell, then steel. Stage 2: three, the bell in the middle of the steel. Stage 3: the stillness is gone —
 * four and five, the bell anywhere in them, and the cut that comes back.
 */
export const STRINGS = [
  { id: 'decree', blows: ['cutL', 'cutR'], beats: [2.0, 1.8], w: 3, stage: 1 },
  { id: 'verdict', blows: ['doom', 'thrust'], beats: [2.1, 1.6], w: 3, stage: 1 },
  { id: 'matins', blows: ['toll', 'cutL'], beats: [1.9, 1.5], w: 3, stage: 1 },
  { id: 'office', blows: ['cutL', 'toll', 'cutR'], beats: [1.4, 1.6, 0.9], w: 3, stage: 2 },
  { id: 'assize', blows: ['thrust', 'reap', 'doom'], beats: [1.3, 1.0, 1.7], w: 3, stage: 2 },
  { id: 'requiem', blows: ['cutL', 'cutR', 'toll', 'doom'], beats: [0.9, 0.7, 1.2, 1.6], w: 3, stage: 3 },
  { id: 'interdict', blows: ['thrust', 'toll', 'reap', 'cutR', 'doom'], beats: [0.9, 0.7, 0.8, 0.7, 1.5], w: 3, stage: 3 },
  { id: 'harrow', blows: ['reap', 'rise', 'doom'], beats: [0.9, 0.5, 1.3], w: 2, stage: 3 },
  { id: 'return', blows: ['cutL', 'rise', 'toll', 'thrust'], beats: [0.9, 0.5, 1.1, 0.8], w: 2, stage: 3 },
  // What a higher rank has taught him (he is first met at rank 3, and rises three ranks with each defeat — so the first two of these
  // are part of him from the first meeting, and the last is what a pilgrim who has beaten him once meets next). Rank 2: the backhand,
  // and the bell after it. Rank 3: the bell; the stoop — the point hung over his crown, at the pilgrim's face; the reap at the feet.
  // Rank 5: the whole of the law at once — the thrust, the stoop, the bell, the reap, the cut that comes back, and the sentence.
  { id: 'vespers', blows: ['cutR', 'toll'], beats: [1.9, 1.2], w: 2, stage: 1, rank: 3 },      // (the king's rank: 3 when first met, 6 and 9 after each defeat — one new pattern each time)
  { id: 'edict', blows: ['toll', 'smite', 'reap'], beats: [1.4, 1.0, 0.7], w: 3, stage: 2, rank: 6 },
  { id: 'judgement', blows: ['thrust', 'smite', 'toll', 'reap', 'rise', 'doom'], beats: [0.9, 0.8, 1.0, 0.7, 0.5, 1.4], w: 2, stage: 3, rank: 9 },
];

const { one, seq, still: stillOf, sway } = clipKit(KEYS);
/** Everything else he does. */
export const CLIPS = {
  guard: one('guard', KEYS.guard), post: one('post', KEYS.post),
  // he lifts his head, rings the bell once — slowly: the first sound in the hall (the bell is struck at tune.ring seconds) — and the point comes off the floor
  rise: seq('rise', [[0, 'post'], [1.0, 'wake'], [1.9, 'ringUp'], [2.35, 'ringDown'], [3.0, 'wake'], [3.5, 'draw'], [4.0, 'guard']]),
  down: seq('down', [[0, 'guard'], [0.8, 'draw'], [1.5, 'wake'], [2.3, 'post']]),
  blockR: seq('blockR', [[0, 'blockR'], [0.3, 'blockR'], [0.66, 'guard']]), blockL: seq('blockL', [[0, 'blockL'], [0.3, 'blockL'], [0.66, 'guard']]),
  blockHigh: seq('blockHigh', [[0, 'blockHigh'], [0.3, 'blockHigh'], [0.66, 'guard']]), blockLow: seq('blockLow', [[0, 'blockLow'], [0.3, 'blockLow'], [0.66, 'guard']]),
  thrownL: seq('thrownL', [[0, 'thrownL'], [0.5, 'thrownL']]), thrownR: seq('thrownR', [[0, 'thrownR'], [0.5, 'thrownR']]), thrownUp: seq('thrownUp', [[0, 'thrownUp'], [0.5, 'thrownUp']]), thrownLow: seq('thrownLow', [[0, 'thrownLow'], [0.5, 'thrownLow']]),
  // the guard gives way: from a turned blow the sword is first carried where the parry sent it, then its point drops and he comes down on it
  staggerL: seq('staggerL', [[0, 'thrownL'], [0.18, 'thrownL'], [0.62, 'lurch'], [1.1, 'broken']]),
  staggerR: seq('staggerR', [[0, 'thrownR'], [0.18, 'thrownR'], [0.66, 'lurch'], [1.14, 'broken']]),
  staggerUp: seq('staggerUp', [[0, 'thrownUp'], [0.18, 'thrownUp'], [0.74, 'lurch'], [1.2, 'broken']]),
  staggerLow: seq('staggerLow', [[0, 'thrownLow'], [0.18, 'thrownLow'], [0.6, 'lurch'], [1.06, 'broken']]),
  stagger: seq('stagger', [[0, 'lurch'], [0.26, 'lurch'], [0.74, 'broken']]),
  buckle: seq('buckle', [[0, 'buckle'], [0.24, 'buckle'], [0.8, 'broken']]),
  dazed: sway('dazed', 'broken', 'broken2', 2.8),
  recover: seq('recover', [[0, 'broken'], [0.42, 'haul'], [0.9, 'guard']]),
  surge: seq('surge', [[0, 'guard'], [0.85, 'bellHigh'], [1.18, 'bellHigh2'], [1.5, 'bellStruck'], [1.85, 'bellAfter'], [2.5, 'guard']]),
  flinch: seq('flinch', [[0, 'flinch'], [0.22, 'flinch'], [0.66, 'guard']]),
  doomed: sway('doomed', 'broken', 'broken2', 1.5),
};
/** The clip that stands him in one stance (for a look). */
export const still = stillOf;
/** Lay a string of his blows out as one clip. */
export const buildString = (blows, o) => build(MOVES, blows, o);
/**
 * tune: he fights at the length of his sword and comes no nearer; gives no ground when he begins (back: 0); walks, and
 * turns without haste. ring: seconds into `rise` at which the bell is struck (for whoever makes the sound).
 */
export const MOVES = { KEYS, BLOWS, STRINGS, CLIPS, tune: { pref: 1.8, back: 0, walk: [1.05, 1.6], turn: 2.2, gap: 1.95, post: 'post', rise: 'rise', down: 'down', ring: 2.35 } };
