// The keeper of the gate: its body language. (How a stance is written: ../stance.js. The worked example: ../moves.js.)
//
// It is the wall, and it is its door the pilgrim fights. On guard the gate is SHUT: the leaf it carries stands square
// before it, high enough to hide the helm, and all that looks out is the fire behind the bars of the wicket. The mace
// hangs out of sight behind its right hip. Everything it does begins from that picture, and breaks it one of two ways:
//
//   · the gate OPENS — the leaf swings aside on its hinge edge, to the keeper's left, and the ember grille and the lock
//     on its breast are suddenly bare. Steel is coming: the mace, from its right, back from its left, or hauled up over
//     the turret and brought down. Steel can be met with steel.
//   · the gate stays shut and MOVES — drawn back to the left shoulder (it will be punched out flat), sunk and tilted
//     with the shoe forward (it will be driven through where the pilgrim stands), or heaved up off the ground (it will
//     come down like a portcullis). No steel shows, and nothing meets a door: step out of its way, or take it on a shield.
//
// It is slow to gather and heavy when it lands; a string of its blows is a tread — boom … boom-boom.
//
// The left hand carries the door (the rig's `offhand`). In the hand's frame the leaf stands up along the thumb, its
// face where the back of the hand faces, its hinge edge toward the elbow: so with the knuckles toward the keeper's
// right and the back of the hand toward the pilgrim it stands upright and square. door() below writes that hand.
// Units are an ordinary man's (the rig multiplies by its size, 1.5); x toward ITS left, y up, z toward the pilgrim.
// The arms are short for its bulk: a wrist must lie within 0.60 of its shoulder (±0.335 either side of the sternum).
import { K, D, buildString as build, clipKit } from '../stance.js';

const rotY = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
/**
 * The left hand on the door's handle. at: the wrist, from the sternum. open: how far the leaf is swung on its hinge
 * edge toward the keeper's left (degrees: 0 square to the pilgrim, 90 edge-on). tilt: its head leant back toward the
 * keeper (+) or thrown forward (−). roll: its head leant toward the keeper's left (+).
 */
function door(at, open = 0, tilt = 0, roll = 0) {
  const cr = Math.cos(roll * D), sr = Math.sin(roll * D), ct = Math.cos(tilt * D), st = Math.sin(tilt * D);
  const fingers = [-cr, sr, 0], back = [sr * st, cr * st, ct];
  return { at, fingers: rotY(fingers, open * D), back: rotY(back, open * D) };
}
/** The mace: where the right hand holds it (from the sternum) and where its head points. (Six flanges: it has no edge to lead with.) */
function mace(grip, blade) {
  const l = Math.hypot(...blade), b = blade.map((v) => v / l); let e = [1 - b[0] * b[0], -b[0] * b[1], -b[0] * b[2]];
  if (Math.hypot(...e) < 0.3) e = [-b[2] * b[0], -b[2] * b[1], 1 - b[2] * b[2]];
  return { grip, blade: b, edge: e };
}
// where the mace waits while the door does the work: low behind the right hip, its head down and back
const HID = mace([-0.4, -0.47, -0.02], [-0.28, -0.6, -0.75]);
// Its legs are short for its bulk: a planted foot more than half a pace behind the hips would drag the whole body down.
// So it never strides through a blow with a foot left planted behind it. As it gathers a blow the leading foot comes up off
// the paving and hangs there (a bull pawing: it is part of every wind-up); as it lets go the other foot pushes off and
// rides with the body; the leading foot comes down WITH the blow, the other a moment after. Every blow lands as a stamp —
// boom — and that is its tread. (A foot in the air goes where the stance holds it, however far the body is carried.)
const STAND = { R: [-0.21, -0.11, -26 * D], L: [0.2, 0.13, 6 * D] }, SET = { R: [-0.23, -0.17, -32 * D], L: [0.2, 0.12, 6 * D] };
const RAISE1 = { L: [0.09, 0.12] }, RAISE2 = { L: [0.18, 0.22] }, MID = { R: [-0.22, -0.04, -24 * D], L: [0.2, 0.3, 4 * D] }, UP = { L: [0.1, 0.1], R: [0.165, 0.3] };
const LAND = { R: [-0.22, -0.08, -24 * D], L: [0.2, 0.34, 4 * D] }, LATE = { R: [0.07, 0.12] };
// the same with the right foot leading (the backhand)
const SET_R = { R: [-0.21, -0.1, -18 * D], L: [0.23, 0.12, 16 * D] }, RAISE1_R = { R: [0.09, 0.12] }, RAISE2_R = { R: [0.18, 0.22] }, MID_R = { R: [-0.2, 0.26, -10 * D], L: [0.21, 0.02, 12 * D] }, UP_R = { R: [0.1, 0.1], L: [0.165, 0.3] };
const LAND_R = { R: [-0.2, 0.3, -8 * D], L: [0.21, -0.02, 12 * D] }, LATE_R = { L: [0.07, 0.12] };

export const KEYS = {
  // ── the gate shut: the leaf square before it, the wicket on the line from the pilgrim's eye to the grille (the fire shows
  //    through its bars); the mace out of sight
  guard: K({ hips: [0, -0.1, 0], hipYaw: -8 * D, spine: [-4 * D, 0.06, 0], ...HID, left: door([0.06, -0.15, 0.4], 3), feet: STAND }),
  // the breath before a string: it settles a hand lower behind the leaf
  gather: K({ hips: [0, -0.14, -0.05], hipYaw: -8 * D, spine: [-5 * D, 0.08, 0], ...mace([-0.41, -0.45, -0.04], [-0.28, -0.6, -0.75]), left: door([0.07, -0.17, 0.37], 3, 3), feet: SET }),
  // coming back to itself: the leaf hauled across again
  haul: K({ hips: [0, -0.15, -0.03], hipYaw: -4 * D, spine: [-2 * D, 0.16, 0], ...mace([-0.4, -0.45, 0.04], [-0.3, -0.62, -0.72]), left: door([0.14, -0.19, 0.36], 16, 2), feet: STAND }),
  // ── at its post: square in the way, the leaf planted on the paving before it, the mace on its shoulder
  post: K({ hips: [-0.1, -0.17, 0], hipYaw: -24 * D, spine: [-8 * D, 0.05, 0], ...mace([-0.36, -0.06, 0.16], [-0.3, 0.7, -0.65]), left: door([0.2, -0.56, 0.3], 0), feet: { R: [-0.3, -0.1, -40 * D], L: [0.14, 0.14, -6 * D] } }),
  // the leaf heaved up off the stones
  heave: K({ hips: [-0.05, -0.14, -0.02], hipYaw: -16 * D, spine: [-6 * D, 0.14, 0], ...mace([-0.4, -0.3, 0.08], [-0.34, 0.1, -0.93]), left: door([0.16, -0.35, 0.36], 2, 7), feet: { R: [-0.26, -0.11, -34 * D], L: [0.17, 0.13, 0] } }),

  // ── the mace from its right (the pilgrim's left). The gate opens; the mace is cocked beside the right turret
  swing_w1: K({ hips: [-0.03, -0.12, -0.06], hipYaw: -16 * D, spine: [-22 * D, 0, -0.03], ...mace([-0.5, -0.02, -0.14], [-0.7, 0.5, -0.5]), left: door([0.4, -0.22, 0.22], 62), feet: SET, air: RAISE1 }),
  swing_w2: K({ hips: [-0.04, -0.13, -0.09], hipYaw: -20 * D, spine: [-30 * D, -0.03, -0.05], ...mace([-0.54, 0.02, -0.2], [-0.62, 0.55, -0.56]), left: door([0.42, -0.22, 0.16], 70), feet: SET, air: RAISE2 }),
  swing_via: K({ hips: [0, -0.15, 0.02], hipYaw: -4 * D, spine: [-6 * D, 0.1, 0], ...mace([-0.42, -0.06, 0.34], [-0.9, 0.1, 0.42]), left: door([0.44, -0.24, 0.1], 76), feet: MID, air: UP }),
  swing_hit: K({ hips: [0.03, -0.17, 0.1], hipYaw: 8 * D, spine: [12 * D, 0.2, 0.04], ...mace([-0.1, -0.12, 0.56], [-0.25, -0.06, 0.97]), left: door([0.44, -0.26, 0.02], 84), feet: LAND, air: LATE }),
  swing_through: K({ hips: [0.06, -0.2, 0.12], hipYaw: 18 * D, spine: [30 * D, 0.24, 0.08], ...mace([0.22, -0.2, 0.44], [0.82, -0.2, 0.53]), left: door([0.46, -0.28, -0.1], 100), feet: LAND }),
  swing_settle: K({ hips: [0.07, -0.21, 0.11], hipYaw: 20 * D, spine: [34 * D, 0.26, 0.08], ...mace([0.2, -0.28, 0.42], [0.8, -0.34, 0.5]), left: door([0.46, -0.28, -0.1], 100), feet: LAND }),

  // ── the return, from its left (the pilgrim's right): the mace carried up across the breast to the left shoulder, the leaf still wide
  back_w1: K({ hips: [0.05, -0.13, -0.03], hipYaw: 16 * D, spine: [24 * D, 0.02, 0.03], ...mace([0.14, 0.04, 0.2], [0.66, 0.62, -0.42]), left: door([0.46, -0.27, -0.08], 98), feet: SET_R, air: RAISE1_R }),
  back_w2: K({ hips: [0.05, -0.14, -0.05], hipYaw: 20 * D, spine: [30 * D, 0, 0.04], ...mace([0.18, 0.08, 0.16], [0.72, 0.56, -0.4]), left: door([0.46, -0.27, -0.1], 100), feet: SET_R, air: RAISE2_R }),
  back_via: K({ hips: [0, -0.15, 0.02], hipYaw: 4 * D, spine: [6 * D, 0.1, 0], ...mace([0.04, 0, 0.44], [0.85, 0.15, 0.5]), left: door([0.42, -0.25, 0.12], 76), feet: MID_R, air: UP_R }),
  back_hit: K({ hips: [-0.03, -0.17, 0.1], hipYaw: -8 * D, spine: [-12 * D, 0.2, -0.04], ...mace([-0.21, -0.12, 0.46], [0.25, -0.06, 0.97]), left: door([0.38, -0.24, 0.24], 60), feet: LAND_R, air: LATE_R }),
  back_through: K({ hips: [-0.06, -0.2, 0.11], hipYaw: -18 * D, spine: [-30 * D, 0.24, -0.08], ...mace([-0.44, -0.2, 0.24], [-0.82, -0.2, 0.53]), left: door([0.34, -0.22, 0.32], 44), feet: LAND_R }),
  back_settle: K({ hips: [-0.07, -0.21, 0.1], hipYaw: -20 * D, spine: [-32 * D, 0.24, -0.08], ...mace([-0.48, -0.28, 0.2], [-0.9, -0.32, 0.28]), left: door([0.3, -0.2, 0.36], 34), feet: LAND_R }),

  // ── from above: the mace hauled up over the right turret, the back arched, the leaf swung low and wide
  smash_w1: K({ hips: [0, -0.06, -0.07], hipYaw: -8 * D, spine: [-10 * D, -0.12, 0], ...mace([-0.36, 0.4, -0.02], [-0.12, 0.88, -0.46]), left: door([0.42, -0.3, 0.18], 66), feet: SET, air: RAISE1 }),
  smash_w2: K({ hips: [0, -0.04, -0.1], hipYaw: -8 * D, spine: [-12 * D, -0.2, 0], ...mace([-0.36, 0.44, -0.08], [-0.14, 0.72, -0.68]), left: door([0.43, -0.31, 0.14], 70), feet: SET, air: RAISE2 }),
  smash_via: K({ hips: [0, -0.12, 0.02], hipYaw: -4 * D, spine: [-2 * D, 0.1, 0], ...mace([-0.3, 0.3, 0.38], [-0.05, 0.8, 0.6]), left: door([0.42, -0.34, 0.16], 66), feet: MID, air: UP }),
  smash_hit: K({ hips: [0, -0.27, 0.12], spine: [4 * D, 0.5, 0], ...mace([-0.2, -0.3, 0.5], [0.05, -0.72, 0.69]), left: door([0.4, -0.34, 0.2], 60, 0, 4), feet: LAND, air: LATE }),
  smash_through: K({ hips: [0, -0.33, 0.14], spine: [4 * D, 0.6, 0], ...mace([-0.2, -0.41, 0.42], [0.05, -0.86, 0.5]), left: door([0.4, -0.25, 0.2], 58, 0, 8), feet: LAND }),
  smash_settle: K({ hips: [0, -0.34, 0.13], spine: [4 * D, 0.6, 0], ...mace([-0.2, -0.41, 0.38], [0.08, -0.88, 0.46]), left: door([0.4, -0.24, 0.2], 56, 0, 8), feet: LAND }),

  // ── the door punched out flat: drawn back against the left shoulder first, its head tipping back, the whole body coiled
  //    behind it — and still shut: no fire shows, and no mace
  bash_w1: K({ hips: [-0.02, -0.12, -0.07], hipYaw: 14 * D, spine: [20 * D, 0.02, 0.02], ...HID, left: door([0.09, -0.06, 0.31], 6, 4), feet: SET_R, air: RAISE1 }),
  bash_w2: K({ hips: [-0.02, -0.13, -0.1], hipYaw: 18 * D, spine: [28 * D, 0, 0.03], ...HID, left: door([0.1, -0.05, 0.28], 8, 6), feet: SET_R, air: RAISE2 }),
  bash_via: K({ hips: [0, -0.14, 0.01], hipYaw: 2 * D, spine: [4 * D, 0.08, 0], ...HID, left: door([0.09, -0.1, 0.48], 3, 1), feet: MID, air: UP }),
  bash_hit: K({ hips: [-0.02, -0.15, 0.12], hipYaw: -14 * D, spine: [-20 * D, 0.16, -0.02], ...mace([-0.44, -0.42, -0.12], [-0.4, -0.5, -0.77]), left: door([0.08, -0.16, 0.66], -2, -3), feet: LAND, air: LATE }),
  bash_through: K({ hips: [-0.03, -0.18, 0.15], hipYaw: -16 * D, spine: [-24 * D, 0.22, -0.03], ...mace([-0.44, -0.42, -0.14], [-0.42, -0.48, -0.77]), left: door([0.06, -0.2, 0.68], -2, -6), feet: LAND }),
  bash_settle: K({ hips: [-0.02, -0.16, 0.12], hipYaw: -12 * D, spine: [-16 * D, 0.16, -0.02], ...HID, left: door([0.08, -0.18, 0.52], 0), feet: LAND }),

  // ── the ram: it sinks behind the leaf, sets the iron shoe forward, and drives through where the pilgrim stood — one great bound
  ram_w1: K({ hips: [0, -0.2, -0.07], hipYaw: -6 * D, spine: [-8 * D, 0.26, 0], ...mace([-0.38, -0.36, -0.06], [-0.3, -0.3, -0.9]), left: door([0.08, -0.4, 0.33], 0, 15), feet: SET }),
  ram_w2: K({ hips: [0, -0.24, -0.11], hipYaw: -6 * D, spine: [-8 * D, 0.32, 0], ...mace([-0.38, -0.36, -0.08], [-0.3, -0.3, -0.9]), left: door([0.08, -0.42, 0.32], 0, 18), feet: SET }),
  ram_via: K({ hips: [0, -0.2, 0.02], hipYaw: -8 * D, spine: [-10 * D, 0.38, 0], ...mace([-0.4, -0.36, -0.1], [-0.3, -0.36, -0.88]), left: door([0.09, -0.34, 0.42], 0, 13), feet: MID, air: { L: [0.24, 0.3], R: [0.2, 0.4] } }),
  ram_hit: K({ hips: [0, -0.2, 0.13], hipYaw: -8 * D, spine: [-10 * D, 0.42, 0], ...mace([-0.4, -0.36, -0.1], [-0.3, -0.4, -0.86]), left: door([0.1, -0.28, 0.5], 0, 10), feet: LAND, air: LATE }),
  ram_through: K({ hips: [0, -0.22, 0.15], hipYaw: -8 * D, spine: [-10 * D, 0.46, 0], ...mace([-0.4, -0.37, -0.02], [-0.3, -0.85, -0.42]), left: door([0.1, -0.22, 0.52], 0, 4), feet: LAND }),
  ram_settle: K({ hips: [0, -0.18, 0.1], hipYaw: -6 * D, spine: [-6 * D, 0.32, 0], ...mace([-0.39, -0.37, 0.08], [-0.25, -0.9, 0.36]), left: door([0.14, -0.24, 0.42], 20, 0), feet: LAND }),

  // ── the portcullis: the leaf heaved up off the ground, hung there, and dropped on its shod edge
  drop_w1: K({ hips: [0, -0.04, -0.06], hipYaw: -4 * D, spine: [0, -0.1, 0], ...HID, left: door([0.14, 0.26, 0.3], 0, 6), feet: SET, air: RAISE1 }),
  drop_w2: K({ hips: [0, -0.02, -0.09], hipYaw: -4 * D, spine: [0, -0.16, 0], ...HID, left: door([0.14, 0.32, 0.26], 0, 10), feet: SET, air: RAISE2 }),
  drop_via: K({ hips: [0, -0.1, 0.01], hipYaw: -4 * D, spine: [0, 0.08, 0], ...HID, left: door([0.12, 0.02, 0.36], 0, 3), feet: MID, air: UP }),
  drop_hit: K({ hips: [0, -0.25, 0.1], hipYaw: -4 * D, spine: [0, 0.4, 0], ...mace([-0.42, -0.4, -0.1], [-0.36, -0.5, -0.79]), left: door([0.1, -0.41, 0.3], 0, -2), feet: LAND, air: LATE }),
  drop_through: K({ hips: [0, -0.29, 0.12], hipYaw: -4 * D, spine: [0, 0.46, 0], ...mace([-0.42, -0.4, -0.1], [-0.36, -0.5, -0.79]), left: door([0.1, -0.38, 0.32], 0, -4), feet: LAND }),
  drop_settle: K({ hips: [0, -0.28, 0.11], hipYaw: -4 * D, spine: [0, 0.44, 0], ...HID, left: door([0.1, -0.38, 0.32], 0, -3), feet: LAND }),

  // ── over the gate (a rank's craft): the one blow that breaks its own grammar. The gate stays SHUT — and the mace comes up behind
  //    its right edge and stands there over the turret, the head above the top of the leaf. Steel shows over a shut gate: it is
  //    the smash, without the gate's opening to give it away. As it comes down the leaf is flung aside on its hinge out of its road.
  over_w1: K({ hips: [0, -0.08, -0.06], hipYaw: -10 * D, spine: [-12 * D, -0.06, 0], ...mace([-0.4, 0.3, -0.04], [-0.18, 0.92, -0.34]), left: door([0.05, -0.13, 0.42], 2, 2), feet: SET, air: RAISE1 }),
  over_w2: K({ hips: [0, -0.06, -0.1], hipYaw: -10 * D, spine: [-14 * D, -0.14, 0], ...mace([-0.38, 0.4, -0.1], [-0.12, 0.8, -0.59]), left: door([0.05, -0.12, 0.4], 2, 4), feet: SET, air: RAISE2 }),

  // ── it stops the pilgrim's swings with the door: swung to its left, hauled across to its right, lifted like a roof, dropped to the stones
  blockL: K({ hips: [0.02, -0.12, -0.03], hipYaw: 4 * D, spine: [8 * D, 0.05, 0], ...HID, left: door([0.26, -0.15, 0.38], 26), feet: STAND }),
  blockR: K({ hips: [-0.02, -0.12, -0.03], hipYaw: -18 * D, spine: [-14 * D, 0.05, 0], ...HID, left: door([-0.06, -0.15, 0.44], -16), feet: STAND }),
  blockHigh: K({ hips: [0, -0.13, -0.04], hipYaw: -8 * D, spine: [-4 * D, -0.02, 0], ...HID, left: door([0.06, 0.09, 0.36], 3, 24), feet: STAND }),
  blockLow: K({ hips: [0, -0.24, -0.02], hipYaw: -8 * D, spine: [-4 * D, 0.2, 0], ...HID, left: door([0.12, -0.42, 0.3], 3, -4), feet: STAND }),

  // ── its mace has been beaten aside: the arm flung wide open, the breast bare, the leaf still out on its hinges
  thrownL: K({ gaze: false, hips: [-0.04, -0.14, -0.1], hipYaw: -14 * D, spine: [-24 * D, -0.16, -0.1], head: [10 * D, -0.2], ...mace([-0.56, 0.16, -0.1], [-0.7, 0.62, -0.36]), left: door([0.44, -0.3, 0.06], 80), feet: { R: [-0.24, -0.2, -34 * D], L: [0.2, 0.2, 8 * D] } }),
  // (the backhand is turned DOWN and past: the mace carries on wide of the pilgrim, out beyond its own right hip, and takes the shoulder with it)
  thrownR: K({ gaze: false, hips: [-0.05, -0.15, -0.08], hipYaw: -18 * D, spine: [-30 * D, -0.06, -0.1], head: [14 * D, -0.16], ...mace([-0.56, -0.26, 0], [-0.8, -0.45, -0.4]), left: door([0.2, -0.2, 0.46], 24), feet: { R: [-0.2, 0.2, -10 * D], L: [0.22, -0.06, 14 * D] } }),
  thrownUp: K({ gaze: false, hips: [0, -0.1, -0.12], hipYaw: -6 * D, spine: [-6 * D, -0.3, 0], head: [0, -0.26], ...mace([-0.34, 0.44, -0.12], [-0.14, 0.78, -0.6]), left: door([0.44, -0.32, 0.08], 76), feet: { R: [-0.23, -0.2, -30 * D], L: [0.2, 0.2, 8 * D] } }),

  // ── its guard is broken. The door's own weight takes its arm down: the shod edge bites the paving, and it sags over
  //    the leaf with the mace hanging — and there it sways, slowly, from one foot to the other. (Forward and down:
  //    a body that has lost its balance goes where its weight takes it, never back against it.)
  lurch: K({ gaze: false, hips: [0.02, -0.2, 0.08], hipYaw: 4 * D, hipPitch: 0.08, spine: [6 * D, 0.32, 0.05], head: [-4 * D, 0.2], ...mace([-0.36, -0.46, 0.2], [0.1, -0.9, 0.42]), left: door([0.22, -0.34, 0.3], 20, -8, 6), feet: { R: [-0.23, -0.1, -26 * D], L: [0.21, 0.28, 8 * D] } }),
  broken: K({ gaze: false, hips: [0.04, -0.3, 0.07], hipYaw: 8 * D, hipPitch: 0.1, spine: [12 * D, 0.46, 0.1], head: [-8 * D, 0.34], ...mace([-0.34, -0.44, 0.14], [-0.25, -0.92, 0.3]), left: door([0.22, -0.29, 0.24], 24, -6, 8), feet: { R: [-0.25, -0.12, -28 * D], L: [0.22, 0.26, 12 * D] } }),
  broken2: K({ gaze: false, hips: [-0.05, -0.27, 0.03], hipYaw: -5 * D, hipPitch: 0.06, spine: [-8 * D, 0.38, -0.08], head: [8 * D, 0.4], ...mace([-0.38, -0.44, 0.18], [-0.3, -0.9, 0.3]), left: door([0.24, -0.4, 0.22], 28, -3, 3), feet: { R: [-0.25, -0.12, -28 * D], L: [0.22, 0.26, 12 * D] } }),
  // driven down by the strike of wrath: its knees give, and it folds over the leaf
  buckle: K({ gaze: false, hips: [0, -0.38, 0.02], hipPitch: 0.14, spine: [4 * D, 0.5, 0.04], head: [0, 0.36], ...mace([-0.3, -0.34, 0.2], [-0.2, -0.9, 0.38]), left: door([0.2, -0.23, 0.31], 18, -4, 4), feet: { R: [-0.25, -0.1, -28 * D], L: [0.22, 0.22, 12 * D] } }),
  // a stage of the fight ends: it goes down behind the planted leaf, the fire inside flaring — then it is thrown open with a roar
  surge: K({ gaze: false, hips: [0, -0.3, -0.03], hipYaw: -6 * D, spine: [-4 * D, 0.4, 0], head: [0, 0.36], ...mace([-0.3, -0.42, 0.2], [-0.1, -0.95, 0.3]), left: door([0.12, -0.4, 0.28], 0, 0), feet: SET }),
  roar: K({ gaze: false, hips: [0, -0.06, -0.06], spine: [0, -0.26, 0], head: [0, -0.3], ...mace([-0.56, 0, 0.08], [-0.85, 0.45, 0.3]), left: door([0.5, -0.14, 0.02], 100), feet: { R: [-0.25, -0.14, -32 * D], L: [0.24, 0.1, 18 * D] } }),
  // struck by something it could not ward (a spell): it draws in behind the leaf for an instant
  flinch: K({ gaze: false, hips: [0, -0.17, -0.09], hipYaw: -6 * D, spine: [2 * D, 0.24, 0.04], head: [0, 0.28], ...mace([-0.38, -0.44, 0.04], [-0.3, -0.7, -0.65]), left: door([0.1, -0.16, 0.32], 6, 4), feet: { R: [-0.23, -0.19, -32 * D], L: [0.2, 0.1, 8 * D] } }),
};

/**
 * Blows. keys: [reached, coiled, middle of the strike, arrival, carried through, spent].
 * (What every field means: ../moves.js and README.md.) `hand: 'L'`: it is the door that strikes, not the mace.
 * No `step`: its feet are in the stances themselves (see above).
 */
export const BLOWS = {
  bash: { name: '门撞', from: 'body', hand: 'L', keys: ['bash_w1', 'bash_w2', 'bash_via', 'bash_hit', 'bash_through', 'bash_settle'], thrown: 'thrownL', strike: 0.38, lead: 0.86, lead2: 0.6, lunge: 0.6, step: null,
    reach: 2.25, arc: 0.45, band: [0.2, 2.6], parry: null, block: true, power: 1.0, shove: 9.5 },
  swing: { name: '横锤', from: 'left', keys: ['swing_w1', 'swing_w2', 'swing_via', 'swing_hit', 'swing_through', 'swing_settle'], thrown: 'thrownL', strike: 0.4, lead: 0.82, lead2: 0.58, lunge: 0.6, step: null,
    reach: 2.45, arc: 1.05, band: [0.9, 2.4], parry: ['J', 'I'], block: true, power: 1.15 },
  backhand: { name: '回锤', from: 'right', keys: ['back_w1', 'back_w2', 'back_via', 'back_hit', 'back_through', 'back_settle'], thrown: 'thrownR', strike: 0.38, lead: 0.8, lead2: 0.42, lunge: 0.5, step: null,
    reach: 2.45, arc: 1.05, band: [0.9, 2.4], parry: ['L', 'I'], block: true, power: 1.1 },
  smash: { name: '砸', from: 'up', keys: ['smash_w1', 'smash_w2', 'smash_via', 'smash_hit', 'smash_through', 'smash_settle'], thrown: 'thrownUp', strike: 0.44, lead: 0.96, lead2: 0.7, lunge: 0.6, step: null, heavy: true,
    reach: 2.6, arc: 0.34, band: [0, 3.2], parry: ['I', 'J', 'L'], block: true, power: 1.6, slam: 'ground' },
  ram: { name: '冲门', from: 'body', hand: 'L', keys: ['ram_w1', 'ram_w2', 'ram_via', 'ram_hit', 'ram_through', 'ram_settle'], thrown: 'thrownL', strike: 0.46, lead: 1.05, lead2: 0.8, lunge: 2.0, gap: 0.5, step: null, heavy: true,
    reach: 2.3, arc: 0.3, band: [0, 2.5], parry: null, block: false, power: 1.5, shove: 11 },
  drop: { name: '落闸', from: 'up', hand: 'L', keys: ['drop_w1', 'drop_w2', 'drop_via', 'drop_hit', 'drop_through', 'drop_settle'], thrown: 'thrownUp', strike: 0.42, lead: 0.95, lead2: 0.7, lunge: 0.8, step: null, heavy: true,
    reach: 2.15, arc: 0.4, band: [0, 3.2], parry: null, block: true, power: 1.35, shove: 6, slam: 'ground' },
  // over the gate: the smash, gathered behind the shut leaf (its own wind-up), the leaf flung open as it falls (the smash's own
  // arrival). Steel, from above: what meets a smash meets it. Held a little longer at the top than a smash — the mace standing over
  // the gate is the whole of its tell.
  over: { name: '越门', from: 'up', keys: ['over_w1', 'over_w2', 'smash_via', 'smash_hit', 'smash_through', 'smash_settle'], thrown: 'thrownUp', strike: 0.44, lead: 0.92, lead2: 0.7, hold: 0.36, lunge: 0.6, step: null, heavy: true,
    reach: 2.6, arc: 0.34, band: [0, 3.2], parry: ['I', 'J', 'L'], block: true, power: 1.5, slam: 'ground' },
};

/**
 * Its patterns: a tread. beats: how long each blow is hung before it is let go, against the usual — the long one is
 * the boom that stands alone, the short ones run together. It never throws a single blow.
 */
export const STRINGS = [
  { id: 'knock', blows: ['bash', 'swing'], beats: [1.3, 0.8], w: 3, stage: 1 },                  // boom … boom
  { id: 'fell', blows: ['swing', 'smash'], beats: [1, 1.6], w: 3, stage: 1 },                     // boom … … BOOM
  { id: 'toll', blows: ['bash', 'swing', 'smash'], beats: [1.3, 0.7, 1.6], w: 3, stage: 2 },      // boom … boom-BOOM
  { id: 'breach', blows: ['ram', 'backhand'], beats: [1.4, 0.8], w: 3, stage: 2 },
  { id: 'mill', blows: ['swing', 'backhand', 'bash', 'smash'], beats: [1, 0.6, 1.1, 1.6], w: 3, stage: 3 },
  { id: 'storm', blows: ['ram', 'bash', 'smash'], beats: [1.3, 0.8, 1.5], w: 2, stage: 3 },
  { id: 'portcullis', blows: ['drop', 'swing', 'backhand'], beats: [1.5, 0.8, 0.6], w: 2, stage: 3 },
  // What it has learnt by the time the road has been walked again. Rank 2: the door punched out, and the mace straight down
  // after it (boom … BOOM, the second sooner than the first). Rank 3: the gate stays shut and the mace stands up over it — then
  // the backhand, and the door. Rank 5: the siege — the mace both ways, the mace over the shut gate, the ram, and the smash.
  { id: 'latch', blows: ['bash', 'smash'], beats: [1.4, 0.7], w: 2, stage: 1, rank: 2 },
  { id: 'wicket', blows: ['over', 'backhand', 'bash'], beats: [1, 0.7, 1.2], w: 3, stage: 2, rank: 3 },
  { id: 'siege', blows: ['swing', 'backhand', 'over', 'ram', 'smash'], beats: [1, 0.6, 1.3, 1.0, 1.5], w: 2, stage: 3, rank: 5 },
];

const { one, seq, still: stillOf, sway } = clipKit(KEYS);
export const CLIPS = {
  guard: one('guard', KEYS.guard), post: one('post', KEYS.post),
  // the leaf heaved up off the stones; and planted again
  rise: seq('rise', [[0, 'post'], [0.5, 'post'], [1.35, 'heave'], [2.2, 'guard']]),
  plant: seq('plant', [[0, 'guard'], [0.8, 'heave'], [1.5, 'post']]),
  blockL: seq('blockL', [[0, 'blockL'], [0.3, 'blockL'], [0.66, 'guard']]), blockR: seq('blockR', [[0, 'blockR'], [0.3, 'blockR'], [0.66, 'guard']]),
  blockHigh: seq('blockHigh', [[0, 'blockHigh'], [0.3, 'blockHigh'], [0.66, 'guard']]), blockLow: seq('blockLow', [[0, 'blockLow'], [0.3, 'blockLow'], [0.7, 'guard']]),
  thrownL: seq('thrownL', [[0, 'thrownL'], [0.5, 'thrownL']]), thrownR: seq('thrownR', [[0, 'thrownR'], [0.5, 'thrownR']]), thrownUp: seq('thrownUp', [[0, 'thrownUp'], [0.5, 'thrownUp']]),
  // the guard gives way. From a parried blow the mace is first flung where the parry sent it; then the door's weight
  // takes the left arm down and the body after it. From a blow that missed or was stopped, the body just follows the door.
  // (While its guard is down its own clock runs at less than half speed: these are over in about a second and a half.)
  staggerL: seq('staggerL', [[0, 'thrownL'], [0.14, 'thrownL'], [0.46, 'lurch'], [0.84, 'broken']]),
  staggerR: seq('staggerR', [[0, 'thrownR'], [0.14, 'thrownR'], [0.5, 'lurch'], [0.88, 'broken']]),
  staggerUp: seq('staggerUp', [[0, 'thrownUp'], [0.14, 'thrownUp'], [0.54, 'lurch'], [0.92, 'broken']]),
  stagger: seq('stagger', [[0, 'lurch'], [0.2, 'lurch'], [0.6, 'broken']]),
  buckle: seq('buckle', [[0, 'buckle'], [0.2, 'buckle'], [0.6, 'broken']]),
  dazed: sway('dazed', 'broken', 'broken2', 2.6),
  recover: seq('recover', [[0, 'broken'], [0.36, 'haul'], [0.74, 'guard']]),
  surge: seq('surge', [[0, 'surge'], [1.15, 'surge'], [1.55, 'roar'], [1.95, 'roar'], [2.5, 'guard']]),
  flinch: seq('flinch', [[0, 'flinch'], [0.2, 'flinch'], [0.6, 'guard']]),
  doomed: sway('doomed', 'broken', 'broken2', 1.4),
};
/** The clip that stands it in one stance (for a look). */
export const still = stillOf;
export const buildString = (blows, o) => build(MOVES, blows, o);
/**
 * How it carries itself: it fights close (the mace is short: it fills the pilgrim's sight), comes on slowly, turns
 * slowly, and a lunge may bring the leaf right up to the pilgrim's face.
 */
export const MOVES = { KEYS, BLOWS, STRINGS, CLIPS, tune: { pref: 1.4, back: 0.2, walk: [1.0, 1.7], turn: 1.9, gap: 1.3, radius: 0.6, reachBody: 0.7, post: 'post', rise: 'rise', down: 'plant' } };
