// The warden's body language: its stances, the blows built from them, and the patterns it strings them into.
// (How stances are written and strung together is in stance.js; how a body moves between them, in motion.js.)
//
// A blow is read before it is felt, and it is read from the body alone. Each one gathers into a wind-up with a
// silhouette of its own (two keys: reached, then coiled a little deeper — it never quite stops), lets go through a
// middle key that bends the sword's path into an arc, arrives, carries on through, and hangs there spent. In a string
// the place one blow ends is where the next one is gathered from.
import { K, D, buildString as build, clipKit, framePose, toPose } from './stance.js';
export { framePose, toPose };

export const KEYS = {
  // the long guard: hands low by the right hip, the point up toward the pilgrim's face
  guard: K({ hips: [0, -0.07, 0], spine: [-4 * D, 0.1, 0], grip: [-0.24, -0.42, 0.22], blade: [0.02, 0.44, 0.9], edge: [0, -1, 0.3] }),   // (held to its right: the blade must not cross its face)
  // a foot drawn back, the sword lifted off the guard: the breath before a string
  gather: K({ hips: [0, -0.1, -0.1], spine: [-8 * D, 0.06, 0], head: [8 * D, 0.03], grip: [-0.26, -0.32, 0.2], blade: [-0.04, 0.64, 0.77], edge: [0, -1, 0.3],
    feet: { R: [-0.24, -0.3, -38 * D], L: [0.17, 0.18, 8 * D] } }),
  // standing at ease, point on the ground, both hands on the grip — the statue it was
  rest: K({ hips: [0, 0, 0], spine: [0, 0, 0], grip: [0, -0.34, 0.33], blade: [0, -1, 0.02], edge: [1, 0, 0], feet: { R: [-0.16, 0, -14 * D], L: [0.16, 0, 14 * D] } }),
  // on one knee, leaning on the sword; and half way up from it
  kneel: K({ gaze: false, hips: [0, -0.5, -0.06], spine: [0, 0.3, 0], head: [0, 0.34], grip: [0.02, -0.3, 0.36], blade: [0, -1, 0.04], edge: [1, 0, 0], feet: { R: [-0.2, -0.42, -20 * D], L: [0.18, 0.2, 6 * D] } }),
  push: K({ gaze: false, hips: [0, -0.26, -0.02], spine: [0, 0.24, 0], head: [0, 0.08], grip: [0.01, -0.31, 0.37], blade: [0, -1, 0.05], edge: [1, 0, 0], feet: { R: [-0.2, -0.3, -24 * D], L: [0.18, 0.18, 6 * D] } }),

  // ── from the player's left: lifted over its right shoulder, the flat of the blade turned to the pilgrim
  cutL_w1: K({ hips: [-0.05, -0.09, -0.1], hipYaw: -14 * D, spine: [-24 * D, -0.02, -0.04], head: [30 * D, 0.04], grip: [-0.3, 0.1, 0.02], blade: [-0.38, 0.84, -0.38], edge: [0.9, 0.4, 0],
    feet: { R: [-0.28, -0.3, -46 * D], L: [0.16, 0.2, 4 * D] } }),
  cutL_w2: K({ hips: [-0.07, -0.11, -0.14], hipYaw: -18 * D, spine: [-32 * D, -0.05, -0.06], head: [38 * D, 0.04], grip: [-0.36, 0.16, -0.06], blade: [-0.52, 0.74, -0.42], edge: [0.85, 0.5, 0],
    feet: { R: [-0.28, -0.3, -46 * D], L: [0.16, 0.2, 4 * D] } }),
  cutL_via: K({ hips: [0, -0.13, 0.04], hipYaw: -4 * D, spine: [-8 * D, 0.1, 0], head: [8 * D, 0.06], grip: [-0.22, 0.06, 0.4], blade: [-0.5, 0.55, 0.67], edge: [0.6, -0.5, 0.62],
    feet: { R: [-0.24, -0.24, -36 * D], L: [0.19, 0.42, 6 * D] } }),
  cutL_hit: K({ hips: [0.04, -0.16, 0.18], hipYaw: 8 * D, spine: [10 * D, 0.22, 0.04], head: [-6 * D, 0.08], grip: [-0.04, -0.16, 0.5], blade: [-0.42, -0.34, 0.84], edge: [0.8, -0.5, 0.2],
    feet: { R: [-0.22, -0.2, -30 * D], L: [0.2, 0.52, 6 * D] } }),
  cutL_through: K({ hips: [0.1, -0.2, 0.2], hipYaw: 18 * D, spine: [32 * D, 0.28, 0.1], head: [-26 * D, 0.12], grip: [0.26, -0.4, 0.34], blade: [0.74, -0.6, 0.3], edge: [0.3, -0.2, -0.93],
    feet: { R: [-0.22, -0.2, -30 * D], L: [0.2, 0.52, 6 * D] } }),
  cutL_settle: K({ hips: [0.12, -0.22, 0.18], hipYaw: 20 * D, spine: [36 * D, 0.3, 0.1], head: [-28 * D, 0.12], grip: [0.28, -0.44, 0.28], blade: [0.8, -0.56, 0.02], edge: [0.2, -0.2, -0.96],
    feet: { R: [-0.22, -0.2, -30 * D], L: [0.2, 0.52, 6 * D] } }),

  // ── from the player's right: lifted over its left shoulder, the arms crossing the chest
  cutR_w1: K({ hips: [0.05, -0.09, -0.1], hipYaw: 14 * D, spine: [24 * D, -0.02, 0.04], head: [-30 * D, 0.04], grip: [0.24, 0.1, 0.04], blade: [0.38, 0.84, -0.38], edge: [-0.9, 0.4, 0],
    feet: { R: [-0.2, -0.16, -22 * D], L: [0.26, 0.2, 22 * D] } }),
  cutR_w2: K({ hips: [0.07, -0.11, -0.14], hipYaw: 18 * D, spine: [32 * D, -0.05, 0.06], head: [-38 * D, 0.04], grip: [0.28, 0.16, -0.02], blade: [0.52, 0.74, -0.42], edge: [-0.85, 0.5, 0],
    feet: { R: [-0.2, -0.16, -22 * D], L: [0.26, 0.2, 22 * D] } }),
  cutR_via: K({ hips: [0, -0.13, 0.04], hipYaw: 4 * D, spine: [8 * D, 0.1, 0], head: [-8 * D, 0.06], grip: [0.12, 0.06, 0.38], blade: [0.5, 0.55, 0.67], edge: [-0.6, -0.5, 0.62],
    feet: { R: [-0.18, 0.26, -14 * D], L: [0.24, 0.16, 20 * D] } }),
  cutR_hit: K({ hips: [-0.04, -0.16, 0.18], hipYaw: -8 * D, spine: [-10 * D, 0.22, -0.04], head: [6 * D, 0.08], grip: [-0.11, -0.16, 0.44], blade: [0.42, -0.34, 0.84], edge: [-0.8, -0.5, 0.2],
    feet: { R: [-0.16, 0.38, -10 * D], L: [0.22, 0.12, 20 * D] } }),
  cutR_through: K({ hips: [-0.1, -0.2, 0.2], hipYaw: -18 * D, spine: [-32 * D, 0.28, -0.1], head: [26 * D, 0.12], grip: [-0.3, -0.4, 0.32], blade: [-0.74, -0.6, 0.3], edge: [-0.3, -0.2, -0.93],
    feet: { R: [-0.16, 0.38, -10 * D], L: [0.22, 0.12, 20 * D] } }),
  cutR_settle: K({ hips: [-0.12, -0.22, 0.18], hipYaw: -20 * D, spine: [-36 * D, 0.3, -0.1], head: [28 * D, 0.12], grip: [-0.32, -0.44, 0.26], blade: [-0.8, -0.56, 0.02], edge: [-0.2, -0.2, -0.96],
    feet: { R: [-0.16, 0.38, -10 * D], L: [0.22, 0.12, 20 * D] } }),

  // ── from above: heaved up over the helm, the back arched, the flat toward the pilgrim
  chop_w1: K({ hips: [0, 0, -0.1], spine: [0, -0.18, 0], head: [0, 0.02], grip: [-0.04, 0.54, 0.1], blade: [0, 0.9, -0.44], edge: [1, 0, 0],
    feet: { R: [-0.22, -0.26, -30 * D], L: [0.18, 0.18, 10 * D] } }),
  chop_w2: K({ hips: [0, 0.02, -0.15], spine: [0, -0.26, 0], head: [0, 0.06], grip: [-0.04, 0.58, 0.04], blade: [0, 0.72, -0.69], edge: [1, 0, 0],
    feet: { R: [-0.22, -0.26, -30 * D], L: [0.18, 0.18, 10 * D] } }),
  chop_via: K({ hips: [0, -0.08, 0.04], spine: [0, 0.06, 0], head: [0, 0], grip: [-0.03, 0.44, 0.36], blade: [0, 0.82, 0.57], edge: [0, -0.6, 0.8],
    feet: { R: [-0.21, -0.22, -29 * D], L: [0.18, 0.44, 8 * D] } }),
  chop_hit: K({ hips: [0, -0.22, 0.22], spine: [0, 0.42, 0], head: [0, -0.18], grip: [-0.06, -0.16, 0.5], blade: [0, -0.36, 0.93], edge: [0, -0.93, -0.36],
    feet: { R: [-0.2, -0.2, -28 * D], L: [0.18, 0.56, 6 * D] } }),
  chop_through: K({ hips: [0, -0.3, 0.24], spine: [0, 0.58, 0], head: [0, -0.24], grip: [-0.08, -0.42, 0.36], blade: [0, -0.74, 0.67], edge: [0, -0.67, -0.74],
    feet: { R: [-0.2, -0.2, -28 * D], L: [0.18, 0.56, 6 * D] } }),
  chop_settle: K({ hips: [0, -0.34, 0.22], spine: [0, 0.62, 0], head: [0, -0.2], grip: [-0.08, -0.44, 0.32], blade: [0.04, -0.8, 0.6], edge: [0, -0.6, -0.8],
    feet: { R: [-0.2, -0.2, -28 * D], L: [0.18, 0.56, 6 * D] } }),

  // ── thrust: drawn back along its right side, the whole body coiled behind the point
  thrust_w1: K({ hips: [-0.06, -0.18, -0.16], hipYaw: -14 * D, spine: [-16 * D, 0.12, 0], head: [28 * D, -0.02], grip: [-0.26, -0.22, 0.02], blade: [0.2, 0.06, 0.98], edge: [0, -1, 0],
    feet: { R: [-0.28, -0.36, -50 * D], L: [0.14, 0.22, 2 * D] } }),
  thrust_w2: K({ hips: [-0.07, -0.2, -0.2], hipYaw: -16 * D, spine: [-18 * D, 0.14, 0], head: [32 * D, -0.02], grip: [-0.28, -0.22, -0.02], blade: [0.22, 0.04, 0.975], edge: [0, -1, 0],
    feet: { R: [-0.28, -0.36, -50 * D], L: [0.14, 0.22, 2 * D] } }),
  thrust_hit: K({ hips: [0.04, -0.18, 0.28], hipYaw: 6 * D, spine: [10 * D, 0.26, 0], head: [-8 * D, -0.04], grip: [-0.06, -0.16, 0.56], blade: [0.04, -0.16, 0.99], edge: [0, -1, 0],
    feet: { R: [-0.22, -0.24, -36 * D], L: [0.16, 0.7, 2 * D] } }),
  thrust_through: K({ hips: [0.04, -0.2, 0.3], hipYaw: 7 * D, spine: [11 * D, 0.28, 0], head: [-8 * D, -0.04], grip: [-0.06, -0.18, 0.58], blade: [0.05, -0.2, 0.98], edge: [0, -1, 0],
    feet: { R: [-0.22, -0.24, -36 * D], L: [0.16, 0.7, 2 * D] } }),
  thrust_settle: K({ hips: [0.03, -0.18, 0.22], hipYaw: 4 * D, spine: [6 * D, 0.22, 0], head: [-5 * D, 0], grip: [-0.1, -0.24, 0.46], blade: [0.06, -0.1, 0.99], edge: [0, -1, 0],
    feet: { R: [-0.22, -0.24, -36 * D], L: [0.16, 0.7, 2 * D] } }),

  // ── low sweep at the legs: sunk deep, the blade trailing low behind its right side
  sweep_w1: K({ hips: [-0.08, -0.3, -0.06], hipYaw: -14 * D, spine: [-28 * D, 0.3, -0.1], head: [34 * D, -0.16], grip: [-0.4, -0.44, 0], blade: [-0.78, -0.3, -0.55], edge: [0.5, 0, -0.86],
    feet: { R: [-0.32, -0.28, -48 * D], L: [0.2, 0.28, 4 * D] } }),
  sweep_w2: K({ hips: [-0.1, -0.34, -0.08], hipYaw: -16 * D, spine: [-34 * D, 0.32, -0.12], head: [40 * D, -0.16], grip: [-0.44, -0.44, -0.06], blade: [-0.7, -0.28, -0.66], edge: [0.6, 0, -0.8],
    feet: { R: [-0.32, -0.28, -48 * D], L: [0.2, 0.28, 4 * D] } }),
  sweep_via: K({ hips: [-0.02, -0.36, 0.04], hipYaw: -4 * D, spine: [-10 * D, 0.42, -0.04], head: [12 * D, -0.24], grip: [-0.3, -0.48, 0.24], blade: [-0.8, -0.3, 0.52], edge: [0.5, 0, 0.86],
    feet: { R: [-0.28, -0.24, -40 * D], L: [0.2, 0.42, 5 * D] } }),
  sweep_hit: K({ hips: [0.04, -0.38, 0.14], hipYaw: 8 * D, spine: [10 * D, 0.5, 0.04], head: [-6 * D, -0.3], grip: [0, -0.5, 0.36], blade: [-0.22, -0.32, 0.92], edge: [0.95, 0, 0.3],
    feet: { R: [-0.24, -0.2, -32 * D], L: [0.2, 0.52, 6 * D] } }),
  sweep_through: K({ hips: [0.12, -0.38, 0.16], hipYaw: 20 * D, spine: [34 * D, 0.5, 0.1], head: [-26 * D, -0.3], grip: [0.26, -0.46, 0.24], blade: [0.88, -0.3, 0.36], edge: [0.4, 0, -0.9],
    feet: { R: [-0.24, -0.2, -32 * D], L: [0.2, 0.52, 6 * D] } }),
  sweep_settle: K({ hips: [0.13, -0.36, 0.14], hipYaw: 22 * D, spine: [38 * D, 0.46, 0.1], head: [-28 * D, -0.26], grip: [0.28, -0.46, 0.18], blade: [0.93, -0.3, 0.08], edge: [0.2, 0, -0.98],
    feet: { R: [-0.24, -0.2, -32 * D], L: [0.2, 0.52, 6 * D] } }),

  // ── the boot: no steel to turn aside — get out of the way. The knee comes up, the sword is carried wide for balance
  kick_w1: K({ hips: [0.08, -0.03, -0.06], hipYaw: 6 * D, spine: [8 * D, -0.1, 0.04], head: [-4 * D, 0.08], grip: [0.2, -0.4, 0.16], blade: [0.5, -0.82, 0.28], edge: [0, -0.3, -0.95],
    feet: { R: [-0.12, 0.2, -4 * D], L: [0.14, 0, 14 * D] }, air: { R: [0.5, 0.55] } }),
  kick_w2: K({ hips: [0.09, -0.02, -0.1], hipYaw: 7 * D, spine: [9 * D, -0.15, 0.04], head: [-4 * D, 0.1], grip: [0.22, -0.4, 0.12], blade: [0.56, -0.8, 0.2], edge: [0, -0.3, -0.95],
    feet: { R: [-0.12, 0.24, -4 * D], L: [0.14, 0, 14 * D] }, air: { R: [0.6, 0.6] } }),
  kick_hit: K({ hips: [0.08, -0.07, 0.2], hipYaw: 4 * D, spine: [6 * D, -0.24, 0.02], head: [-2 * D, 0.2], grip: [0.26, -0.4, 0.04], blade: [0.7, -0.68, -0.2], edge: [0, -0.3, -0.95],
    feet: { R: [-0.1, 0.98, -4 * D], L: [0.14, 0.02, 14 * D] }, air: { R: [0.78, -0.55] } }),
  kick_through: K({ hips: [0.05, -0.1, 0.26], hipYaw: 2 * D, spine: [3 * D, -0.06, 0], head: [0, 0.08], grip: [0.18, -0.42, 0.14], blade: [0.56, -0.78, 0.28], edge: [0, -0.4, -0.9],
    feet: { R: [-0.14, 0.66, -6 * D], L: [0.14, 0.04, 14 * D] }, air: { R: [0.24, -0.1] } }),
  kick_settle: K({ hips: [0, -0.12, 0.26], spine: [-2 * D, 0.1, 0], head: [0, 0.04], grip: [-0.02, -0.44, 0.24], blade: [0.3, -0.2, 0.93], edge: [0, -0.9, 0.3],
    feet: { R: [-0.16, 0.52, -8 * D], L: [0.15, 0.06, 12 * D] } }),

  // ── the false cut (a rank's craft): the sword lifted toward its right shoulder as a cut from the player's left begins — but
  //    only the arms go; the chest stays square to the pilgrim, the hips do not draw back, no weight goes onto the back foot.
  //    Then the blade is turned over before its visor to the LEFT shoulder (the true wind-up, cutR's) and it comes from there.
  feint_w1: K({ hips: [0, -0.09, -0.04], hipYaw: -3 * D, spine: [-9 * D, 0.06, -0.01], grip: [-0.29, 0.05, 0.18], blade: [-0.42, 0.8, -0.42], edge: [0.88, 0.46, 0],
    feet: { R: [-0.24, -0.3, -38 * D], L: [0.17, 0.18, 8 * D] } }),

  // ── answers to the pilgrim's swings: the sword set in their way (at its right, its left, above, below)
  blockR: K({ hips: [0, -0.1, -0.04], spine: [-8 * D, 0.04, 0], grip: [-0.3, -0.22, 0.36], blade: [-0.1, 0.96, 0.26], edge: [-0.9, 0, 0.4] }),
  blockL: K({ hips: [0, -0.1, -0.04], spine: [8 * D, 0.04, 0], grip: [0.08, -0.24, 0.4], blade: [0.22, 0.94, 0.26], edge: [0.9, 0, 0.4] }),
  blockHigh: K({ hips: [0, -0.12, -0.04], spine: [0, -0.04, 0], grip: [0.14, 0.1, 0.42], blade: [-0.95, 0.24, 0.2], edge: [0, 0.9, 0.4] }),
  blockLow: K({ hips: [0, -0.16, -0.04], spine: [0, 0.16, 0], grip: [0.08, -0.28, 0.4], blade: [-0.8, -0.56, 0.2], edge: [0, -0.8, 0.5] }),
  // its blow has been beaten aside: the sword thrown wide and high, the chest open, a step lost
  thrownL: K({ gaze: false, hips: [-0.06, -0.14, -0.2], hipYaw: -14 * D, spine: [-26 * D, -0.2, -0.12], head: [12 * D, -0.24], grip: [-0.44, 0.14, -0.04], blade: [-0.62, 0.7, -0.36], edge: [0, -0.4, 0.9],
    feet: { R: [-0.3, -0.36, -40 * D], L: [0.2, 0.06, 12 * D] } }),
  thrownR: K({ gaze: false, hips: [0.06, -0.14, -0.2], hipYaw: 14 * D, spine: [26 * D, -0.2, 0.12], head: [-12 * D, -0.24], grip: [0.3, 0.14, 0], blade: [0.66, 0.66, -0.36], edge: [0, -0.4, 0.9],
    feet: { R: [-0.22, -0.3, -30 * D], L: [0.26, 0.02, 20 * D] } }),
  thrownUp: K({ gaze: false, hips: [0, -0.1, -0.22], spine: [0, -0.34, 0], head: [0, -0.3], grip: [-0.06, 0.42, -0.08], blade: [-0.1, 0.8, -0.59], edge: [1, 0, 0],
    feet: { R: [-0.24, -0.36, -32 * D], L: [0.2, 0.04, 12 * D] } }),
  // its guard is broken. Nothing holds it up but its legs: the weight of the sword drags it forward and down, the point
  // on the paving, the head hanging — and there it sways, slowly, from one foot to the other (these two), wide open.
  // (Forward and down: a body that has lost its balance goes where its weight takes it, never back against it.)
  lurch: K({ gaze: false, hips: [0.03, -0.2, 0.2], hipYaw: 6 * D, hipPitch: 0.08, spine: [8 * D, 0.32, 0.06], head: [-4 * D, 0.22], grip: [-0.22, -0.46, 0.34], blade: [0.18, -0.62, 0.76], edge: [0, -1, 0],
    left: { at: [0.34, -0.4, 0.3], fingers: [0.2, -0.7, 0.68], back: [0.8, 0.3, 0.5] }, feet: { R: [-0.26, -0.12, -28 * D], L: [0.22, 0.5, 10 * D] } }),
  broken: K({ gaze: false, hips: [0.07, -0.3, 0.1], hipYaw: 10 * D, hipPitch: 0.1, spine: [14 * D, 0.42, 0.1], head: [-8 * D, 0.34], grip: [-0.4, -0.42, 0.1], blade: [-0.62, -0.455, 0.64], edge: [0, -1, 0],
    left: { at: [0.3, -0.5, 0.3], fingers: [0.1, -0.9, 0.4], back: [0.8, 0.2, 0.5] }, feet: { R: [-0.3, -0.2, -30 * D], L: [0.24, 0.36, 14 * D] } }),
  broken2: K({ gaze: false, hips: [-0.08, -0.26, 0.03], hipYaw: -6 * D, hipPitch: 0.06, spine: [-10 * D, 0.32, -0.1], head: [10 * D, 0.4], grip: [-0.44, -0.36, 0.18], blade: [-0.55, -0.52, 0.65], edge: [0, -1, 0],
    left: { at: [0.36, -0.42, 0.24], fingers: [0.3, -0.8, 0.5], back: [0.7, 0.4, 0.6] }, feet: { R: [-0.3, -0.2, -30 * D], L: [0.24, 0.36, 14 * D] } }),
  // driven down by the strike of wrath: knees buckled, folded over the blow
  buckle: K({ gaze: false, hips: [0, -0.4, 0.04], hipPitch: 0.14, spine: [4 * D, 0.5, 0.04], head: [0, 0.36], grip: [-0.3, -0.4, 0.26], blade: [-0.3, -0.5, 0.81], edge: [0, -1, 0],
    left: { at: [0.3, -0.46, 0.34], fingers: [0.1, -0.9, 0.42], back: [0.8, 0.2, 0.56] }, feet: { R: [-0.28, -0.16, -30 * D], L: [0.24, 0.3, 14 * D] } }),
  // coming back to itself: the sword hauled in across the body
  haul: K({ hips: [0, -0.16, -0.08], spine: [-8 * D, 0.2, 0], head: [6 * D, 0.16], grip: [-0.22, -0.4, 0.26], blade: [0.3, 0.06, 0.95], edge: [0, -1, 0.2], feet: { R: [-0.24, -0.26, -34 * D], L: [0.2, 0.1, 12 * D] } }),
  // a stage of the fight ends: down on the sword, the fire inside flaring — then thrown open with a roar
  surge: K({ gaze: false, hips: [0, -0.42, -0.04], spine: [0, 0.38, 0], head: [0, 0.4], grip: [0, -0.34, 0.36], blade: [0, -1, 0.06], edge: [1, 0, 0], feet: { R: [-0.24, -0.34, -26 * D], L: [0.2, 0.18, 8 * D] } }),
  roar: K({ gaze: false, hips: [0, -0.04, -0.08], spine: [0, -0.28, 0], head: [0, -0.32], grip: [-0.4, -0.16, 0.16], blade: [-0.8, 0.5, 0.33], edge: [0, -1, 0],
    left: { at: [0.44, -0.2, 0.16], fingers: [0.7, -0.1, 0.7], back: [0.5, 0.2, -0.84] }, feet: { R: [-0.26, -0.2, -34 * D], L: [0.24, 0.12, 20 * D] } }),
  // struck by something it could not ward (a spell): doubled over it for an instant
  flinch: K({ gaze: false, hips: [0, -0.16, -0.16], spine: [6 * D, 0.26, 0.04], head: [0, 0.3], grip: [-0.1, -0.36, 0.3], blade: [0.5, 0.5, 0.7], edge: [0, -1, 0.2], feet: { R: [-0.24, -0.32, -36 * D], L: [0.2, 0.06, 12 * D] } }),
};
// old names, still used to stand it up in one stance for a look
KEYS.cutL_wind = KEYS.cutL_w2; KEYS.cutR_wind = KEYS.cutR_w2; KEYS.chop_wind = KEYS.chop_w2; KEYS.thrust_wind = KEYS.thrust_w2; KEYS.sweep_wind = KEYS.sweep_w2; KEYS.kick_wind = KEYS.kick_w2; KEYS.ready = KEYS.gather;

/**
 * Blows. keys: [reached, coiled, middle of the strike (or null: a straight line), arrival, carried through, spent].
 *   strike: seconds from letting go to arriving · lead: seconds to gather it from a guard (chained blows gather faster)
 *   reach (m at the size of a man and a half; scaled by the rig) · arc (half-angle in front; under 0.5 it is a lane, not a sweep)
 *   band [yLow, yHigh] metres above the ground that it passes through (a leap clears a low band)
 *   parry: the swings that turn it aside, the one that meets it head-on first (['J', 'I']; null = no steel to meet). A swing
 *     the way the blow itself is travelling never does · block: can a shield stop it
 *   from: where it comes from on the player's screen · thrown: the stance it is knocked into when parried
 *   heavy: slower to gather, harder to stop · lunge: metres the body is carried forward · step: the foot that goes with it
 */
export const BLOWS = {
  cutL: { name: '左斩', from: 'left', keys: ['cutL_w1', 'cutL_w2', 'cutL_via', 'cutL_hit', 'cutL_through', 'cutL_settle'], thrown: 'thrownL', strike: 0.38, lead: 0.64, lunge: 0.7, step: 'L',
    reach: 3.6, arc: 1.15, band: [0.9, 2.6], parry: ['J', 'I'], block: true, power: 1.0 },
  cutR: { name: '右斩', from: 'right', keys: ['cutR_w1', 'cutR_w2', 'cutR_via', 'cutR_hit', 'cutR_through', 'cutR_settle'], thrown: 'thrownR', strike: 0.38, lead: 0.64, lunge: 0.7, step: 'R',
    reach: 3.6, arc: 1.15, band: [0.9, 2.6], parry: ['L', 'I'], block: true, power: 1.0 },
  chop: { name: '劈', from: 'up', keys: ['chop_w1', 'chop_w2', 'chop_via', 'chop_hit', 'chop_through', 'chop_settle'], thrown: 'thrownUp', strike: 0.42, lead: 0.74, lunge: 0.8, step: 'L', heavy: true,
    reach: 3.9, arc: 0.34, band: [0, 3.2], parry: ['I', 'J', 'L'], block: true, power: 1.3 },
  thrust: { name: '刺', from: 'thrust', keys: ['thrust_w1', 'thrust_w2', null, 'thrust_hit', 'thrust_through', 'thrust_settle'], thrown: 'thrownL', strike: 0.3, lead: 0.62, lunge: 1.1, step: 'L',
    reach: 4.3, arc: 0.22, band: [0.6, 2.4], parry: ['K', 'I', 'J', 'L'], block: true, power: 1.1 },
  sweep: { name: '扫', from: 'down', keys: ['sweep_w1', 'sweep_w2', 'sweep_via', 'sweep_hit', 'sweep_through', 'sweep_settle'], thrown: 'thrownL', strike: 0.4, lead: 0.7, lunge: 0.6, step: 'L',
    reach: 3.7, arc: 1.2, band: [0, 0.42], parry: ['K', 'J'], block: false, power: 0.9 },
  kick: { name: '踢', from: 'body', keys: ['kick_w1', 'kick_w2', null, 'kick_hit', 'kick_through', 'kick_settle'], thrown: 'thrownR', strike: 0.26, lead: 0.6, lunge: 1.0, step: null, heavy: true,
    reach: 2.7, arc: 0.5, band: [0, 3], parry: null, block: false, power: 0.8, shove: 7.5 },
  // the false cut: shown at the right shoulder (arms only), turned over to the left one during the hold, struck from there — a cut
  // from the player's RIGHT. The hold is longer than a cut's so the turning-over can be seen; what meets it is what meets cutR.
  feint: { name: '虚斩', from: 'right', noRush: true, keys: ['feint_w1', 'cutR_w2', 'cutR_via', 'cutR_hit', 'cutR_through', 'cutR_settle'], thrown: 'thrownR', strike: 0.38, lead: 0.56, lead2: 0.56, hold: 0.42, lunge: 0.7, step: 'R',
    reach: 3.6, arc: 1.15, band: [0.9, 2.6], parry: ['L', 'I'], block: true, power: 1.0 },
};

/**
 * The warden's patterns. It never throws a single blow and never improvises: each string is one of these, with its own
 * rhythm (beats: how long each blow is held before it is let go, against the usual). stage: the least stage of the
 * fight (1–3, by thirds of its life) that it will use it in; rank: the least rank.
 */
export const STRINGS = [
  { id: 'cross', blows: ['cutL', 'cutR'], beats: [1, 1], w: 3, stage: 1 },
  { id: 'cross2', blows: ['cutR', 'cutL'], beats: [1, 1], w: 3, stage: 1 },
  { id: 'fell', blows: ['cutL', 'chop'], beats: [1, 1.5], w: 2, stage: 1 },
  { id: 'fell2', blows: ['cutR', 'chop'], beats: [1, 1.5], w: 2, stage: 1 },
  { id: 'drop', blows: ['chop', 'cutL'], beats: [1.3, 0.8], w: 2, stage: 1 },
  { id: 'three', blows: ['cutL', 'cutR', 'chop'], beats: [1, 0.8, 1.6], w: 3, stage: 2 },
  { id: 'lance', blows: ['cutR', 'cutL', 'thrust'], beats: [1, 0.8, 1.2], w: 2, stage: 2 },
  { id: 'reap', blows: ['cutL', 'sweep'], beats: [1, 1.2], w: 2, stage: 2 },
  { id: 'reap2', blows: ['sweep', 'cutR', 'chop'], beats: [1.2, 0.8, 1.4], w: 2, stage: 2 },
  { id: 'prick', blows: ['thrust', 'cutR'], beats: [1.4, 0.7], w: 2, stage: 2 },
  { id: 'boot', blows: ['kick', 'cutR', 'cutL'], beats: [1, 1, 0.8], w: 2, stage: 2 },
  { id: 'mill', blows: ['cutL', 'cutR', 'cutL', 'chop'], beats: [1, 0.7, 0.7, 1.7], w: 3, stage: 3 },
  { id: 'storm', blows: ['cutR', 'chop', 'sweep', 'cutL'], beats: [1, 1.2, 0.8, 0.8], w: 2, stage: 3 },
  { id: 'gate', blows: ['thrust', 'cutL', 'kick', 'chop'], beats: [1.2, 0.8, 1, 1.5], w: 2, stage: 3 },
  { id: 'doom', blows: ['kick', 'chop'], beats: [1, 2.0], w: 2, stage: 3 },
  { id: 'flail', blows: ['cutL', 'cutR', 'thrust', 'chop', 'cutR'], beats: [1, 0.7, 1.1, 1.5, 0.7], w: 3, stage: 3, rank: 3 },
  { id: 'ruin', blows: ['chop', 'sweep', 'cutL', 'cutR', 'chop'], beats: [1.3, 0.8, 0.7, 0.7, 1.8], w: 2, stage: 3, rank: 3 },
  // What it has learnt by the time the road has been walked again. Rank 2: the chop held long, and the point snapped out of
  // its low end (BOOM — tak). Rank 3: the false cut — after a cut from the right the next should come from the left, and its
  // sword goes there; it does not come from there. Rank 5: every answer in one breath — the point, the cut, the false cut,
  // the boot, the sweep at the shins, and the chop held over whoever is still in front of it.
  // (The false cut never opens a pattern: from the far side, where a cut from the left is spent, its false start is too far
  // to reach in the time a chained blow has.)
  { id: 'nail', blows: ['chop', 'thrust'], beats: [1.4, 0.55], w: 2, stage: 1, rank: 2 },
  { id: 'lure', blows: ['cutR', 'feint', 'thrust'], beats: [1, 0.9, 1.1], w: 3, stage: 2, rank: 3 },
  { id: 'reckoning', blows: ['thrust', 'cutR', 'feint', 'kick', 'sweep', 'chop'], beats: [1.1, 0.7, 0.9, 0.7, 0.6, 1.6], w: 2, stage: 3, rank: 5 },
];

const { one, seq, still: stillOf, sway } = clipKit(KEYS);
/** Everything else it does. */
export const CLIPS = {
  guard: one('guard', KEYS.guard), kneel: one('kneel', KEYS.kneel), rest: one('rest', KEYS.rest),
  rise: seq('rise', [[0, 'kneel'], [0.9, 'push'], [1.7, 'rest'], [2.5, 'guard']]),
  kneelDown: seq('kneelDown', [[0, 'guard'], [0.7, 'rest'], [1.3, 'push'], [1.9, 'kneel']]),
  blockR: seq('blockR', [[0, 'blockR'], [0.3, 'blockR'], [0.62, 'guard']]), blockL: seq('blockL', [[0, 'blockL'], [0.3, 'blockL'], [0.62, 'guard']]),
  blockHigh: seq('blockHigh', [[0, 'blockHigh'], [0.3, 'blockHigh'], [0.62, 'guard']]), blockLow: seq('blockLow', [[0, 'blockLow'], [0.3, 'blockLow'], [0.62, 'guard']]),
  thrownL: seq('thrownL', [[0, 'thrownL'], [0.5, 'thrownL']]), thrownR: seq('thrownR', [[0, 'thrownR'], [0.5, 'thrownR']]), thrownUp: seq('thrownUp', [[0, 'thrownUp'], [0.5, 'thrownUp']]),
  // the guard gives way. From a parried blow the sword is first flung where the parry sent it, and its weight then
  // hauls the body over; from a blow that missed or was stopped, the body simply follows it down
  staggerL: seq('staggerL', [[0, 'thrownL'], [0.16, 'thrownL'], [0.54, 'lurch'], [0.96, 'broken']]),
  staggerR: seq('staggerR', [[0, 'thrownR'], [0.16, 'thrownR'], [0.54, 'lurch'], [0.96, 'broken']]),
  staggerUp: seq('staggerUp', [[0, 'thrownUp'], [0.16, 'thrownUp'], [0.7, 'lurch'], [1.1, 'broken']]),
  stagger: seq('stagger', [[0, 'lurch'], [0.24, 'lurch'], [0.66, 'broken']]),
  buckle: seq('buckle', [[0, 'buckle'], [0.2, 'buckle'], [0.62, 'broken']]),
  dazed: sway('dazed', 'broken', 'broken2', 2.2),
  recover: seq('recover', [[0, 'broken'], [0.3, 'haul'], [0.64, 'guard']]),
  surge: seq('surge', [[0, 'surge'], [1.15, 'surge'], [1.55, 'roar'], [1.95, 'roar'], [2.5, 'guard']]),
  flinch: seq('flinch', [[0, 'flinch'], [0.2, 'flinch'], [0.6, 'guard']]),
  doomed: sway('doomed', 'broken', 'broken2', 1.25),
};
/** The clip that stands it in one stance (for a look). */
export const still = stillOf;
/** Lay a string of the warden's blows out as one clip (see stance.js). */
export const buildString = (blows, o) => build(MOVES, blows, o);
/**
 * Everything a foe of this kind is, as the fight sees it. tune: how it carries itself —
 *   pref   how far from the pilgrim it likes to fight, in its own heights/1.85… (× its size, metres)
 *   back   the pace it gives up as it gathers the first blow of a string (m at a man and a half)
 *   walk   [closing in, from far off] m/s · turn: rad/s while on guard · post: the clip it waits in before the fight
 */
export const MOVES = { KEYS, BLOWS, STRINGS, CLIPS, tune: { pref: 1.85, back: 0.42, walk: [1.5, 2.6], turn: 2.6, post: 'kneel', rise: 'rise', down: 'kneelDown' } };
