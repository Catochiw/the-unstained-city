// The bell-ringer of the forecourt: the slow giant. Twice a man's height, a hill of cloth with a bell for a head, and
// what it rang in its hands — a bronze ball the size of a barrel on an iron-bound beam.
//
// Every blow is an event. The ball lies on the paving, and it has to be heaved off it before anything can happen: the
// whole body sinks and takes the weight (that is the breath before every string), and then the arcs are enormous. The
// ground answers when it lands, and after each blow the thing is spent for a moment, folded over its beam. It turns
// slowly and walks slowly; a pilgrim who steps round it makes its blows fall on empty paving. Its trap is patience:
// the ball climbs, and then goes on climbing — the moment of letting go comes later than a nervous hand expects.
//
//   the slam     the ball swung out and up at its right side, back over the hump, and down in front of it (one hand lets go: it lands braced on a knee)
//   the sweep    the whole beam swung level from its right, the body turning with it; the return, from its left
//   the drag     the ball hauled along the paving in a wide arc at the shins (a leap clears it)
//   the stamp    a foot lifted high and brought down, the ball dropped with it: the shock runs out along the ground
//   the swat     its left hand comes off the beam, is cocked beside its shoulder, and the splinted forearm is driven into whoever has come in close
//   the toll     its left hand comes off the beam and the right swings the ball up against its own head: the peal
//
// How these stances are written. The body is far from a man's (arms to the knees, a bell hanging before the breast, a
// beam 1.6 long of which 0.71 is BEHIND the right hand), so a stance here says where things ARE, in the body's own
// compass from the ground point under its hips (x toward its left, y up from the paving, z toward the pilgrim, in the
// units of an ordinary man): `R` where the right fist is, `to` any point the beam runs on to beyond it (or `dir`),
// (or `dir`; or `ball: [x, z]` — the ball lies on the paving in that direction from the fist, `lift` above it), and for
// a left hand that has let go, `L: { at: where its wrist is, fingers, back }`. P() works out where the breastbone is in that
// stance and hands stance.js what it wants. `swing: ψ` turns R and the beam about the body's upright by ψ — a hold
// that goes round with the body. The rules the model sets (gen/foes/ringer.js): hands cross the body under the bell
// (at or below the girdle) or over the shoulders; the belly stands out to z 0.33; the butt end may not point at the body.
import { K, D, buildString as build, clipKit } from '../stance.js';
import { V, Q } from '../vec.js';

// the body, in the units of a man: hips above the paving, the waist above them, the breastbone from the waist, the hip joints, the legs
const HIP_Y = 0.73, WAIST = [0, 0.13, 0], STERN = [0, 0.568, 0.198], HIPJ = 0.138, LEG = (0.345 + 0.335) * 0.992, ANKLE = 0.098, TOE = 0.31;
const BALL = 0.57, BALL_Y = 0.183;                                                        // the middle of the ball from the right fist, along the beam (its end: 0.889; the butt: 0.711 the other way)
const qOf = (yaw, pitch, roll) => Q.mul(Q.fromAxis([0, 1, 0], yaw), Q.mul(Q.fromAxis([1, 0, 0], pitch), Q.fromAxis([0, 0, 1], roll)));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), turn = (p, c, a) => { const x = p[0] - c[0], z = p[2] - c[2], cs = Math.cos(a), sn = Math.sin(a); return [c[0] + x * cs + z * sn, p[1], c[2] - x * sn + z * cs]; };
const WIDE = { R: [-0.3, -0.1, -26 * D], L: [0.27, 0.1, 12 * D] };
const EDGE = [0.25, 0.15, -1];                                            // one way of rolling the beam about itself for every stance, so it never spins in the hands
/** Where the breastbone is in a stance (as rig.js has it: the hips sink until the legs reach the feet). */
function breast(o) {
  const qp = qOf(o.hipYaw, o.hipPitch, o.hipRoll), qc = Q.mul(qp, qOf(o.spine[0], o.spine[1], o.spine[2])); let h = [o.hips[0], HIP_Y + o.hips[1], o.hips[2]];
  for (let it = 0; it < 3; it++) {
    let drop = 0;
    for (const [s, sg] of [['R', -1], ['L', 1]]) {
      const f = o.feet[s], air = o.air && o.air[s], an = [f[0], ANKLE + (air ? air[0] + Math.sin(Math.max(0, air[1])) * TOE * 0.9 : 0), f[1]], hj = V.add(h, Q.rot(qp, [sg * HIPJ, 0, 0])), d = V.sub(an, hj);
      if (V.len(d) > LEG) drop = Math.max(drop, -d[1] - Math.sqrt(Math.max(0, LEG * LEG - d[0] * d[0] - d[2] * d[2])));
    }
    if (drop <= 1e-4) break; h = [h[0], h[1] - drop, h[2]];
  }
  return V.add(V.add(h, Q.rot(qp, WAIST)), Q.rot(qc, STERN));
}
/** A stance from where things are (see the head of this file). */
export const P = (o) => {
  const b = { hips: o.hips || [0, 0, 0], hipYaw: o.hipYaw || 0, hipPitch: o.hipPitch || 0, hipRoll: o.hipRoll || 0, spine: o.spine || [0, 0, 0], feet: o.feet || WIDE, air: o.air }, st = breast(b);
  const yaw = b.hipYaw + b.spine[0], pitch = b.hipPitch + b.spine[1], c = [b.hips[0], 0, b.hips[2]], sw = o.swing || 0;
  let d0 = o.dir || (o.to && V.sub(o.to, o.R));
  if (o.ball) { const sn = clamp((o.R[1] - BALL_Y - (o.lift || 0)) / BALL, -0.95, 0.95), cs = Math.sqrt(1 - sn * sn), h = Math.hypot(o.ball[0], o.ball[1]); d0 = [o.ball[0] / h * cs, -sn, o.ball[1] / h * cs]; }   // the ball lies on the paving (or `lift` above it) in that direction from the fist
  const R = sw ? turn(o.R, c, sw) : o.R, dir = V.norm(d0), k = { gaze: false, hips: b.hips, hipYaw: b.hipYaw, hipPitch: b.hipPitch, hipRoll: b.hipRoll, spine: b.spine, feet: b.feet,
    head: o.head || [clamp(-yaw * 0.7, -0.55, 0.55), clamp(-pitch * 0.6, -0.2, 0.3)], grip: V.sub(R, st), blade: sw ? turn(dir, [0, 0, 0], sw) : dir, edge: o.edge || EDGE };
  if (o.air) k.air = o.air;
  if (o.L) k.left = { at: V.sub(sw ? turn(o.L.at, c, sw) : o.L.at, st), fingers: sw ? turn(o.L.fingers, [0, 0, 0], sw) : o.L.fingers, back: sw ? turn(o.L.back, [0, 0, 0], sw) : o.L.back };
  return K(k);
};

// the holds that go round with the body: the beam level across its front with the ball out to its right (there is no crossing
// the arms over for the other side: the right arm does not go round the belly) — and the same let down until the ball lies on the paving
const LEVEL = { R: [-0.45, 0.6, 0.8], dir: [-0.8, 0, 0.6] }, LOW = { R: [-0.45, 0.34, 0.78], ball: [-0.8, 0.6] };
const AHEAD = [-0.8, 0.6];                                               // where the ball lies from the fist on guard: out to its right and forward
// (the beam's roll for the ram: EDGE runs nearly back along a beam aimed straight ahead, so the ram is given the roll the guard's beam
//  has, laid square to its own line — the least turn of the beam in the hands on the way in and out)
const RAM_EDGE = [-0.9, -0.4, 0.05];

export const KEYS = {
  // ── the guard: stooped over the beam, the ball on the paving before its right foot, the left hand at the left groin
  guard: P({ hips: [0, -0.06, 0], spine: [0, 0.12, 0], head: [0, -0.08], R: [-0.45, 0.424, 0.686], ball: AHEAD }),
  // the breath before every string: it sinks and takes the weight, and the ball leaves the ground
  gather: P({ hips: [0, -0.12, -0.02], spine: [-4 * D, 0.16, 0], R: [-0.46, 0.38, 0.66], ball: AHEAD, lift: 0.06, feet: { R: [-0.32, -0.12, -30 * D], L: [0.27, 0.1, 12 * D] } }),
  // and letting it down again at the end of one
  haul: P({ hips: [0, -0.12, 0.04], spine: [2 * D, 0.16, 0], R: [-0.47, 0.36, 0.84], ball: AHEAD, lift: 0.03 }),
  // waiting in the forecourt: sunk on its heels, hanging on the beam, the bell hanging between its knees; and half way up from it
  squat: P({ hips: [0, -0.3, -0.08], spine: [0, 0.3, 0], head: [0, 0.3], R: [-0.44, 0.25, 0.7], ball: AHEAD, feet: { R: [-0.33, -0.02, -34 * D], L: [0.33, 0.02, 34 * D] } }),
  heave: P({ hips: [0, -0.2, -0.04], spine: [0, 0.24, 0], head: [0, 0.16], R: [-0.45, 0.32, 0.7], ball: AHEAD, feet: { R: [-0.32, -0.06, -30 * D], L: [0.3, 0.06, 22 * D] } }),

  // ── the slam: the ball swung out and up at its right side…
  slam_w1: P({ hips: [0.03, -0.05, -0.02], hipYaw: -8 * D, spine: [-16 * D, 0.02, -0.03], R: [-0.6, 1.3, 0.85], dir: [-0.6, 0.76, 0.25], feet: { R: [-0.32, -0.16, -36 * D], L: [0.27, 0.12, 6 * D] } }),
  // …and on, back over the hump: it never quite stops (this is the top, and it is from here that it lets go — and as the ball comes
  // over, the left hand lets the beam go: the right arm throws it down alone)
  slam_w2: P({ hips: [0, -0.01, -0.08], hipYaw: -5 * D, spine: [-9 * D, -0.14, 0], R: [-0.4, 2.02, 0.22], dir: [-0.14, 0.62, -0.77], feet: { R: [-0.32, -0.18, -36 * D], L: [0.27, 0.12, 6 * D] } }),
  slam_via: P({ hips: [0, -0.06, 0.06], spine: [-6 * D, 0.1, 0], head: [0.06, -0.14], R: [-0.44, 1.25, 1.1], dir: [0.1, 0.35, 0.93],
    L: { at: [0.52, 1.0, 0.6], fingers: [0.2, -0.6, 0.77], back: [0.8, 0.5, 0.3] }, feet: { R: [-0.31, -0.16, -32 * D], L: [0.27, 0.2, 6 * D] } }),
  // down, at the full stretch of its right arm — the left hand has let the beam go as it fell, and comes down on its own knee: there
  // it hangs, spent, braced on that knee, until it can lift again
  slam_hit: P({ hips: [0, -0.22, 0.12], spine: [8 * D, 0.22, -0.04], head: [-0.06, -0.12], R: [-0.3, 0.38, 1.0], ball: [0.3, 0.95],
    L: { at: [0.3, 0.52, 0.4], fingers: [0, -0.7, 0.7], back: [0.2, 0.7, 0.68] }, feet: { R: [-0.3, -0.14, -30 * D], L: [0.27, 0.26, 6 * D] } }),
  slam_through: P({ hips: [0, -0.26, 0.13], spine: [8 * D, 0.24, -0.04], head: [-0.06, -0.08], R: [-0.3, 0.35, 1.02], ball: [0.3, 0.95],
    L: { at: [0.3, 0.5, 0.42], fingers: [0, -0.7, 0.7], back: [0.2, 0.7, 0.68] }, feet: { R: [-0.3, -0.14, -30 * D], L: [0.27, 0.26, 6 * D] } }),
  slam_settle: P({ hips: [0, -0.16, 0.1], spine: [4 * D, 0.18, -0.02], R: [-0.34, 0.38, 0.97], ball: [0.16, 0.99],
    L: { at: [0.3, 0.58, 0.36], fingers: [0, -0.7, 0.7], back: [0.2, 0.7, 0.68] }, feet: { R: [-0.3, -0.14, -30 * D], L: [0.27, 0.22, 6 * D] } }),

  // ── the sweep, from its right: the beam level, the ball drawn round behind its right hip, the body coiled after it
  sweep_w1: P({ hips: [-0.03, -0.05, -0.03], hipYaw: -22 * D, spine: [-30 * D, 0.05, -0.03], ...LEVEL, swing: -52 * D, feet: { R: [-0.32, -0.16, -46 * D], L: [0.24, 0.12, -6 * D] } }),
  sweep_w2: P({ hips: [-0.04, -0.05, -0.05], hipYaw: -26 * D, spine: [-38 * D, 0.04, -0.05], R: [-0.45, 0.66, 0.8], dir: [-0.8, 0.08, 0.6], swing: -64 * D, feet: { R: [-0.32, -0.16, -46 * D], L: [0.24, 0.12, -6 * D] } }),
  sweep_via: P({ hips: [0, -0.06, 0.02], hipYaw: -6 * D, spine: [-8 * D, 0.07, 0], ...LEVEL, swing: -14 * D, feet: { R: [-0.31, -0.08, -30 * D], L: [0.27, 0.12, 10 * D] } }),
  sweep_hit: P({ hips: [0.03, -0.06, 0.05], hipYaw: 12 * D, spine: [18 * D, 0.08, 0.02], ...LEVEL, swing: 30 * D, feet: { R: [-0.28, 0.1, -8 * D], L: [0.3, 0.02, 30 * D] } }),
  sweep_through: P({ hips: [0.05, -0.07, 0.03], hipYaw: 26 * D, spine: [36 * D, 0.08, 0.04], ...LEVEL, swing: 62 * D, feet: { R: [-0.24, 0.16, 10 * D], L: [0.31, -0.08, 44 * D] } }),
  sweep_settle: P({ hips: [0.06, -0.08, 0.02], hipYaw: 28 * D, spine: [42 * D, 0.1, 0.05], R: [-0.45, 0.54, 0.8], dir: [-0.8, -0.12, 0.6], swing: 70 * D, feet: { R: [-0.24, 0.16, 10 * D], L: [0.31, -0.08, 44 * D] } }),

  // ── the return, from its left: the same hold, but the whole body wound round until its back and the plated shoulder are to the
  //    pilgrim and the ball hangs out beyond its left side — then unwound, the ball crossing before it and coming down where it lay on guard
  return_w1: P({ hips: [0.03, -0.05, -0.02], hipYaw: 46 * D, spine: [48 * D, 0.05, 0.03], ...LEVEL, swing: 94 * D, feet: { R: [-0.12, 0.2, 36 * D], L: [0.3, -0.18, 78 * D] } }),
  return_w2: P({ hips: [0.04, -0.05, -0.04], hipYaw: 52 * D, spine: [56 * D, 0.04, 0.05], R: [-0.45, 0.66, 0.8], dir: [-0.8, 0.08, 0.6], swing: 108 * D, feet: { R: [-0.12, 0.2, 36 * D], L: [0.3, -0.18, 78 * D] } }),
  return_via: P({ hips: [0.02, -0.06, 0.02], hipYaw: 34 * D, spine: [38 * D, 0.07, 0.02], ...LEVEL, swing: 72 * D, feet: { R: [-0.2, 0.12, 14 * D], L: [0.3, -0.1, 56 * D] } }),
  return_hit: P({ hips: [0, -0.06, 0.05], hipYaw: 16 * D, spine: [22 * D, 0.08, 0], ...LEVEL, swing: 38 * D, feet: { R: [-0.28, 0.02, -6 * D], L: [0.3, 0.04, 30 * D] } }),
  return_through: P({ hips: [-0.02, -0.07, 0.03], hipYaw: 2 * D, spine: [6 * D, 0.1, -0.02], R: [-0.45, 0.52, 0.8], dir: [-0.8, -0.14, 0.6], swing: 8 * D }),
  return_settle: P({ hips: [-0.02, -0.08, 0], spine: [-3 * D, 0.14, -0.02], R: [-0.45, 0.44, 0.7], ball: AHEAD, lift: 0.03 }),

  // ── the drag: bent double sideways over the beam, the ball on the paving wide at its right — and hauled round along the ground
  drag_w1: P({ hips: [-0.06, -0.14, -0.02], hipYaw: -14 * D, spine: [-22 * D, 0.24, 0.1], head: [0.3, 0.1], ...LOW, swing: -36 * D, feet: { R: [-0.33, -0.12, -40 * D], L: [0.24, 0.1, 0] } }),
  drag_w2: P({ hips: [-0.08, -0.17, -0.03], hipYaw: -18 * D, spine: [-28 * D, 0.27, 0.14], head: [0.36, 0.12], ...LOW, swing: -46 * D, feet: { R: [-0.33, -0.12, -40 * D], L: [0.24, 0.1, 0] } }),
  drag_via: P({ hips: [0, -0.17, 0.02], hipYaw: -6 * D, spine: [-8 * D, 0.27, 0], ...LOW, swing: -14 * D, feet: { R: [-0.31, -0.08, -30 * D], L: [0.27, 0.12, 10 * D] } }),
  drag_hit: P({ hips: [0.03, -0.17, 0.05], hipYaw: 12 * D, spine: [18 * D, 0.27, 0.02], ...LOW, swing: 30 * D, feet: { R: [-0.28, 0.1, -8 * D], L: [0.3, 0.02, 30 * D] } }),
  drag_through: P({ hips: [0.05, -0.16, 0.03], hipYaw: 24 * D, spine: [34 * D, 0.25, 0.04], ...LOW, swing: 58 * D, feet: { R: [-0.24, 0.16, 10 * D], L: [0.31, -0.08, 44 * D] } }),
  drag_settle: P({ hips: [0.06, -0.15, 0.02], hipYaw: 26 * D, spine: [38 * D, 0.24, 0.05], ...LOW, swing: 64 * D, feet: { R: [-0.24, 0.16, 10 * D], L: [0.31, -0.08, 44 * D] } }),

  // ── the stamp: its weight goes over the right foot, the left knee comes up to the belly, the ball is hoisted a hand off the paving — and both come down
  stamp_w1: P({ hips: [-0.12, -0.02, 0.0], hipRoll: 0.06, spine: [0, 0.06, 0.07], head: [0, 0], R: [-0.56, 0.46, 0.76], ball: [-0.85, 0.53], lift: 0.08, feet: { R: [-0.27, 0.0, -16 * D], L: [0.28, 0.04, 18 * D] }, air: { L: [0.3, 0.3] } }),
  stamp_w2: P({ hips: [-0.15, -0.01, 0.0], hipRoll: 0.09, spine: [0, 0.04, 0.1], head: [0, 0.02], R: [-0.58, 0.49, 0.76], ball: [-0.85, 0.53], lift: 0.12, feet: { R: [-0.27, 0.0, -16 * D], L: [0.3, 0.08, 22 * D] }, air: { L: [0.42, 0.36] } }),
  stamp_hit: P({ hips: [0.02, -0.12, 0.05], spine: [0, 0.16, 0.02], R: [-0.5, 0.38, 0.76], ball: AHEAD, feet: { R: [-0.27, 0.0, -16 * D], L: [0.3, 0.14, 18 * D] } }),
  stamp_through: P({ hips: [0.03, -0.16, 0.06], spine: [0, 0.18, 0.02], R: [-0.5, 0.35, 0.77], ball: AHEAD, feet: { R: [-0.27, 0.0, -16 * D], L: [0.3, 0.14, 18 * D] } }),
  stamp_settle: P({ hips: [0.02, -0.11, 0.04], spine: [0, 0.15, 0], R: [-0.49, 0.39, 0.75], ball: AHEAD, feet: { R: [-0.27, 0.0, -16 * D], L: [0.3, 0.14, 18 * D] } }),

  // ── the swat: the left hand comes off the beam and is drawn up and back beside its left shoulder, the elbow high…
  swat_w1: P({ hips: [0.0, -0.07, 0.02], hipYaw: 4 * D, spine: [8 * D, 0.08, 0.02], head: [-0.08, -0.04], R: [-0.47, 0.38, 0.72], ball: AHEAD, lift: 0.01,
    L: { at: [0.64, 1.28, 0.56], fingers: [0.2, 0.9, 0.4], back: [0.9, -0.2, 0.3] }, feet: { R: [-0.3, -0.1, -26 * D], L: [0.28, 0.04, 20 * D] } }),
  swat_w2: P({ hips: [0.01, -0.08, 0.01], hipYaw: 6 * D, spine: [12 * D, 0.08, 0.03], head: [-0.12, -0.04], R: [-0.47, 0.38, 0.72], ball: AHEAD, lift: 0.01,
    L: { at: [0.7, 1.38, 0.36], fingers: [0.3, 0.9, 0.3], back: [0.9, -0.3, 0.2] }, feet: { R: [-0.3, -0.1, -26 * D], L: [0.28, 0.04, 20 * D] } }),
  // …and driven forward and across at the height of a man's head
  swat_hit: P({ hips: [-0.02, -0.09, 0.08], hipYaw: -4 * D, spine: [-10 * D, 0.14, -0.03], head: [0.1, -0.08], R: [-0.47, 0.38, 0.7], ball: AHEAD, lift: 0.02,
    L: { at: [0.16, 1.0, 1.08], fingers: [-0.5, 0.1, 0.86], back: [0.6, 0.5, 0.6] }, feet: { R: [-0.3, -0.1, -26 * D], L: [0.28, 0.24, 8 * D] } }),
  swat_through: P({ hips: [-0.03, -0.1, 0.08], hipYaw: -8 * D, spine: [-16 * D, 0.14, -0.05], head: [0.16, -0.06], R: [-0.47, 0.38, 0.7], ball: AHEAD, lift: 0.02,
    L: { at: [-0.3, 0.9, 0.98], fingers: [-0.9, 0, 0.44], back: [0.3, 0.6, 0.74] }, feet: { R: [-0.3, -0.1, -26 * D], L: [0.28, 0.24, 8 * D] } }),
  swat_settle: P({ hips: [-0.02, -0.1, 0.06], hipYaw: -6 * D, spine: [-12 * D, 0.14, -0.04], head: [0.12, -0.04], R: [-0.47, 0.38, 0.7], ball: AHEAD, lift: 0.01,
    L: { at: [-0.22, 0.8, 0.92], fingers: [-0.7, -0.4, 0.6], back: [0.4, 0.5, 0.77] }, feet: { R: [-0.3, -0.1, -26 * D], L: [0.28, 0.24, 8 * D] } }),

  // ── the toll: the left hand lets go and hangs wide; the right swings the ball up and out beside its own head…
  toll_w1: P({ hips: [0.02, -0.06, -0.02], spine: [-10 * D, 0.04, -0.06], head: [0.1, 0], R: [-0.66, 0.92, 0.6], dir: [-0.72, 0.62, 0.3],
    L: { at: [0.62, 0.62, 0.4], fingers: [0.2, -0.9, 0.4], back: [0.8, 0.2, 0.5] }, feet: { R: [-0.32, -0.12, -30 * D], L: [0.28, 0.1, 14 * D] } }),
  toll_w2: P({ hips: [0.03, -0.05, -0.03], spine: [-14 * D, 0.0, -0.1], head: [0.14, 0.04], R: [-0.7, 1.04, 0.52], dir: [-0.6, 0.78, 0.18],
    L: { at: [0.66, 0.66, 0.36], fingers: [0.3, -0.9, 0.3], back: [0.8, 0.2, 0.5] }, feet: { R: [-0.32, -0.12, -30 * D], L: [0.28, 0.1, 14 * D] } }),
  // …and in against it: the peal
  toll_hit: P({ hips: [0, -0.08, 0], spine: [0, 0.08, 0.02], head: [-0.06, 0.06], R: [-0.444, 0.79, 0.637], dir: [0.34, 0.86, -0.38],
    L: { at: [0.6, 0.6, 0.42], fingers: [0.2, -0.9, 0.4], back: [0.8, 0.2, 0.5] }, feet: { R: [-0.3, -0.1, -26 * D], L: [0.28, 0.1, 14 * D] } }),
  toll_through: P({ hips: [0.03, -0.1, -0.02], spine: [8 * D, 0.1, 0.1], head: [-0.3, 0.16], R: [-0.6, 0.84, 0.62], dir: [-0.1, 0.94, -0.3],
    L: { at: [0.64, 0.56, 0.38], fingers: [0.2, -0.9, 0.4], back: [0.8, 0.2, 0.5] }, feet: { R: [-0.3, -0.1, -26 * D], L: [0.28, 0.1, 14 * D] } }),
  toll_settle: P({ hips: [0.02, -0.1, 0], spine: [4 * D, 0.12, 0.06], head: [-0.16, 0.12], R: [-0.66, 0.64, 0.8], dir: [-0.62, 0.22, 0.75],
    L: { at: [0.6, 0.58, 0.42], fingers: [0.2, -0.9, 0.4], back: [0.8, 0.2, 0.5] }, feet: { R: [-0.3, -0.1, -26 * D], L: [0.28, 0.1, 14 * D] } }),

  // ── the ram (a rank's craft): the beam struck as a bell is struck from outside — the way a log is driven into it. The ball lifted
  //    off the paving and held level before its belly at the height of its girdle, the beam aimed straight at the pilgrim along its
  //    right flank (the butt behind the hip), the left palm laid on it before the right fist to aim it — crossing under the bell — and
  //    the whole hill of it leant back on the rear foot. Nothing else it does points the ball AT the pilgrim. Then it lurches a
  //    stride and drives it in, and lets it down, spent.
  ram_w1: P({ hips: [-0.02, -0.06, -0.1], hipYaw: -10 * D, spine: [-12 * D, 0.04, -0.02], R: [-0.36, 0.92, 0.6], dir: [0.04, 0.04, 0.998], edge: RAM_EDGE,
    L: { at: [-0.22, 1.0, 0.82], fingers: [-0.2, -0.5, 0.84], back: [0.15, 0.85, 0.5] }, feet: { R: [-0.32, -0.22, -32 * D], L: [0.27, 0.14, 10 * D] } }),
  ram_w2: P({ hips: [-0.03, -0.08, -0.14], hipYaw: -12 * D, spine: [-14 * D, 0.02, -0.03], R: [-0.37, 0.93, 0.56], dir: [0.04, 0.05, 0.998], edge: RAM_EDGE,
    L: { at: [-0.23, 1.01, 0.78], fingers: [-0.2, -0.5, 0.84], back: [0.15, 0.85, 0.5] }, feet: { R: [-0.32, -0.22, -32 * D], L: [0.27, 0.14, 10 * D] } }),
  ram_hit: P({ hips: [0.02, -0.12, 0.14], spine: [-2 * D, 0.18, 0], R: [-0.32, 0.8, 1.06], dir: [0.06, -0.2, 0.978], edge: RAM_EDGE,
    L: { at: [-0.14, 0.9, 1.04], fingers: [-0.2, -0.6, 0.77], back: [0.15, 0.78, 0.6] }, feet: { R: [-0.3, -0.12, -28 * D], L: [0.27, 0.36, 8 * D] } }),
  ram_through: P({ hips: [0.02, -0.14, 0.16], spine: [-2 * D, 0.2, 0], R: [-0.32, 0.74, 1.1], dir: [0.06, -0.26, 0.964], edge: RAM_EDGE,
    L: { at: [-0.14, 0.85, 1.06], fingers: [-0.2, -0.65, 0.73], back: [0.15, 0.74, 0.65] }, feet: { R: [-0.3, -0.12, -28 * D], L: [0.27, 0.36, 8 * D] } }),
  ram_settle: P({ hips: [0.02, -0.12, 0.1], spine: [0, 0.18, 0], R: [-0.4, 0.5, 0.98], ball: [-0.3, 0.95],
    L: { at: [0.3, 0.58, 0.42], fingers: [0, -0.7, 0.7], back: [0.2, 0.7, 0.68] }, feet: { R: [-0.3, -0.12, -28 * D], L: [0.27, 0.36, 8 * D] } }),

  // ── it stops the pilgrim's swings, and not nimbly. At its left: the splinted forearm, raised from the beam
  blockL: P({ hips: [0.02, -0.08, -0.02], spine: [8 * D, 0.1, 0.04], head: [-0.1, -0.06], R: [-0.45, 0.42, 0.7], ball: AHEAD,
    L: { at: [0.42, 1.2, 0.86], fingers: [-0.1, 0.98, 0.15], back: [0.5, 0, 0.87] } }),
  // at its right: the plated shoulder turned into the cut
  blockR: P({ hips: [-0.02, -0.08, 0.02], hipYaw: 8 * D, spine: [16 * D, 0.08, -0.06], head: [-0.22, -0.04], R: [-0.45, 0.4, 0.75], ball: AHEAD, swing: 8 * D }),
  // from above: it ducks under its own shoulder — the hump and the plate's flange take the cut, the bell bowed out of the way
  blockHigh: P({ hips: [-0.02, -0.15, 0.0], hipYaw: 4 * D, spine: [10 * D, 0.24, 0.08], head: [-0.1, 0.3], R: [-0.46, 0.36, 0.76], ball: AHEAD, swing: 5 * D }),
  // from below: the haft pressed down across its shins
  blockLow: P({ hips: [0, -0.14, 0], spine: [0, 0.22, 0], head: [0, -0.06], R: [-0.42, 0.3, 0.82], ball: [-0.85, 0.53] }),

  // ── its blow has been beaten aside: the ball is knocked back the way it came, and the body is dragged a step after it
  thrownL: P({ hips: [-0.08, -0.08, -0.06], hipYaw: -24 * D, spine: [-32 * D, 0.08, -0.1], head: [0.3, 0.16], R: [-0.45, 0.52, 0.8], dir: [-0.8, -0.16, 0.58], swing: -72 * D, feet: { R: [-0.36, -0.2, -52 * D], L: [0.2, 0.06, -8 * D] } }),
  thrownR: P({ hips: [0.08, -0.08, -0.04], hipYaw: 50 * D, spine: [54 * D, 0.08, 0.08], head: [-0.3, 0.16], R: [-0.45, 0.52, 0.8], dir: [-0.8, -0.16, 0.58], swing: 104 * D, feet: { R: [-0.08, 0.2, 40 * D], L: [0.34, -0.22, 84 * D] } }),
  // the slam turned aside: the ball buries itself in the paving wide of the pilgrim, and it is hauled forward after it
  thrownUp: P({ hips: [-0.04, -0.2, 0.1], spine: [-6 * D, 0.2, -0.06], head: [0.14, 0.2], R: [-0.54, 0.36, 0.92], ball: [-0.62, 0.78],
    L: { at: [0.5, 0.7, 0.56], fingers: [0.3, -0.5, 0.8], back: [0.6, 0.6, 0.5] }, feet: { R: [-0.33, 0.02, -34 * D], L: [0.24, 0.22, 2 * D] } }),
  // the drag stopped dead on the paving
  thrownLow: P({ hips: [-0.06, -0.15, -0.04], hipYaw: -20 * D, spine: [-28 * D, 0.24, -0.08], head: [0.3, 0.16], ...LOW, swing: -60 * D, feet: { R: [-0.36, -0.2, -52 * D], L: [0.2, 0.08, -8 * D] } }),

  // ── its guard is broken. The ball's weight takes it down: it is pulled forward after the beam, at the stretch of its arms…
  lurch: P({ hips: [0.02, -0.18, 0.14], spine: [4 * D, 0.3, 0.04], head: [0, 0.22], R: [-0.44, 0.34, 1.0], ball: [-0.55, 0.835], feet: { R: [-0.3, -0.08, -24 * D], L: [0.27, 0.22, 10 * D] } }),
  // …and sinks onto one knee, hanging on it, the bell hanging forward (and there it sways, from one side to the other)
  broken: P({ hips: [0.04, -0.3, 0.1], hipRoll: 0.04, spine: [6 * D, 0.3, 0.05], head: [-0.06, 0.32], R: [-0.44, 0.27, 0.98], ball: [-0.5, 0.866], feet: { R: [-0.28, -0.22, -24 * D], L: [0.3, 0.24, 14 * D] } }),
  broken2: P({ hips: [-0.04, -0.28, 0.07], hipRoll: -0.04, spine: [-6 * D, 0.27, -0.06], head: [0.08, 0.34], R: [-0.46, 0.28, 0.95], ball: [-0.55, 0.835], feet: { R: [-0.28, -0.22, -24 * D], L: [0.3, 0.24, 14 * D] } }),
  // driven down by the strike of wrath: both knees give
  buckle: P({ hips: [0, -0.34, 0.04], spine: [0, 0.32, 0], head: [0, 0.34], R: [-0.44, 0.24, 0.96], ball: [-0.52, 0.854], feet: { R: [-0.32, -0.18, -28 * D], L: [0.3, -0.14, 20 * D] } }),
  // struck by something it could not ward: doubled over for an instant
  flinch: P({ hips: [0, -0.12, -0.06], spine: [4 * D, 0.24, 0.04], head: [0, 0.3], R: [-0.46, 0.38, 0.68], ball: AHEAD, feet: { R: [-0.32, -0.14, -30 * D], L: [0.27, 0.06, 12 * D] } }),
};

const big = { heavy: true, block: true };
/**
 * Its blows (stance.js and the README say what the fields are). Never a quick one: the ball has to be lifted (`lead`), it
 * hangs at the top and goes on winding (`hold`), and the fall itself is slow enough to be met (`strike`) — but late.
 */
export const BLOWS = {
  slam: { ...big, name: '落钟', from: 'up', keys: ['slam_w1', 'slam_w2', 'slam_via', 'slam_hit', 'slam_through', 'slam_settle'], thrown: 'thrownUp', slam: 'ground',
    lead: 1.45, lead2: 1.15, hold: 0.52, strike: 0.46, through: 0.2, rest: 1.0, rest2: 0.5, lunge: 0.6, step: 'L', reach: 2.75, arc: 0.4, band: [0, 3.6], parry: ['I', 'J', 'L'], power: 1.5 },
  sweep: { ...big, name: '横荡', from: 'left', keys: ['sweep_w1', 'sweep_w2', 'sweep_via', 'sweep_hit', 'sweep_through', 'sweep_settle'], thrown: 'thrownL',
    lead: 1.3, lead2: 0.95, hold: 0.44, strike: 0.44, through: 0.24, rest: 0.9, rest2: 0.2, lunge: 0.5, step: 'R', reach: 2.75, arc: 1.25, band: [0.9, 2.1], parry: ['J', 'I'], power: 1.25 },
  return: { ...big, name: '回荡', from: 'right', keys: ['return_w1', 'return_w2', 'return_via', 'return_hit', 'return_through', 'return_settle'], thrown: 'thrownR',
    lead: 1.4, lead2: 0.7, hold: 0.4, strike: 0.44, through: 0.24, rest: 0.9, rest2: 0.3, lunge: 0.5, step: 'L', reach: 2.75, arc: 1.25, band: [0.9, 2.1], parry: ['L', 'I'], power: 1.25 },
  drag: { name: '拖地', from: 'down', keys: ['drag_w1', 'drag_w2', 'drag_via', 'drag_hit', 'drag_through', 'drag_settle'], thrown: 'thrownLow', stagger: 'staggerL',
    lead: 1.25, lead2: 0.95, hold: 0.46, strike: 0.44, through: 0.24, rest: 0.8, rest2: 0.3, lunge: 0.5, step: 'R', reach: 2.75, arc: 1.25, band: [0, 0.55], parry: ['K', 'J'], block: false, power: 1.1 },
  stamp: { name: '顿足', from: 'body', keys: ['stamp_w1', 'stamp_w2', null, 'stamp_hit', 'stamp_through', 'stamp_settle'], thrown: 'thrownL', slam: 'ground', slamAt: 'footL', heavy: true,
    lead: 1.0, lead2: 0.85, hold: 0.5, strike: 0.36, through: 0.2, rest: 0.7, rest2: 0.4, lunge: 0, step: null, reach: 3.5, arc: 3.14, band: [0, 0.6], parry: null, block: false, power: 1.0 },
  swat: { name: '臂扫', from: 'body', keys: ['swat_w1', 'swat_w2', null, 'swat_hit', 'swat_through', 'swat_settle'], thrown: 'thrownL', heavy: true,
    lead: 0.72, lead2: 0.6, hold: 0.32, strike: 0.34, through: 0.18, rest: 0.6, rest2: 0.36, lunge: 0.5, step: 'L', reach: 1.9, arc: 1.1, band: [0.8, 2.6], parry: null, block: true, power: 0.7, shove: 9.5 },
  toll: { name: '自鸣', from: 'body', keys: ['toll_w1', 'toll_w2', null, 'toll_hit', 'toll_through', 'toll_settle'], thrown: 'thrownL', slam: 'toll', heavy: true,
    lead: 1.15, lead2: 0.95, hold: 0.56, strike: 0.4, through: 0.2, rest: 0.9, rest2: 0.5, lunge: 0, step: null, reach: 3.0, arc: 3.14, band: [0, 3.6], parry: null, block: true, power: 0.8, shove: 8 },
  // the ram: its one thrust — the ball levelled at the pilgrim and driven in on a lurching stride. A lane, not a sweep (a step aside lets
  // it by); steel and bronze can turn it, a shield can take it (and is shoved back with it).
  ram: { ...big, name: '撞钟', from: 'thrust', keys: ['ram_w1', 'ram_w2', null, 'ram_hit', 'ram_through', 'ram_settle'], thrown: 'thrownL', stagger: 'staggerL',
    lead: 1.2, lead2: 0.9, hold: 0.46, strike: 0.36, through: 0.2, rest: 0.9, rest2: 0.4, lunge: 0.7, step: 'L', reach: 3.0, arc: 0.3, band: [0.6, 2.3], parry: ['K', 'I', 'J', 'L'], power: 1.3, shove: 7 },
};

/**
 * Its patterns: few blows, every one heavy, each with beats of its own (how long each hangs at the top, against the
 * usual). Stage 1: two, with all the time in the world between them. Stage 2: three, and the ground comes into it.
 * Stage 3: the peal — three slams, a stride between each, each nearer and sooner than the last — and its own head rung.
 * The swat opens a pattern only when the pilgrim stands closer than it likes (its reach is short).
 */
export const STRINGS = [
  { id: 'knock', blows: ['slam', 'sweep'], beats: [1, 2.1], w: 3, stage: 1 },
  { id: 'swing', blows: ['sweep', 'return'], beats: [1, 0.8], w: 3, stage: 1 },
  { id: 'clear', blows: ['swat', 'sweep'], beats: [1, 1.3], w: 4, stage: 1 },
  { id: 'round', blows: ['sweep', 'return', 'slam'], beats: [1, 0.8, 1.6], w: 3, stage: 2 },
  { id: 'quake', blows: ['stamp', 'slam'], beats: [1, 1.3], w: 2, stage: 2 },
  { id: 'plough', blows: ['drag', 'slam'], beats: [1.1, 1.2], w: 2, stage: 2 },
  { id: 'peal', blows: ['slam', 'slam', 'slam'], beats: [1, 0.75, 0.5], w: 3, stage: 3 },
  { id: 'storm', blows: ['stamp', 'sweep', 'return', 'slam'], beats: [1, 1, 0.8, 1.5], w: 2, stage: 3 },
  { id: 'knell', blows: ['toll', 'slam'], beats: [1, 1.4], w: 2, stage: 3 },
  // What it has learnt by the time the road has been walked again. Rank 2: the slam, and the ball never leaves the paving after it —
  // it is hauled straight round at the shins (BOOM … grind). Rank 3: the ram — the ball levelled and driven in — then the drag and the
  // slam. Rank 5: the alarm — the stamp, the ram on top of it, the sweep and the return, and the slam to end it.
  { id: 'furrow', blows: ['slam', 'drag'], beats: [1.1, 0.6], w: 2, stage: 1, rank: 2 },
  { id: 'bellow', blows: ['ram', 'drag', 'slam'], beats: [1, 0.9, 1.3], w: 3, stage: 2, rank: 3 },
  { id: 'tocsin', blows: ['stamp', 'ram', 'sweep', 'return', 'slam'], beats: [1, 0.6, 1.1, 0.7, 1.6], w: 2, stage: 3, rank: 5 },
];

const { one, seq, still: stillOf, sway } = clipKit(KEYS);
const block = (n, hold = 0.34) => seq(n, [[0, n], [hold, n], [hold + 0.46, 'guard']]);
/** Everything else it does. */
export const CLIPS = {
  guard: one('guard', KEYS.guard), squat: one('squat', KEYS.squat),
  // it heaves itself up; and sinks again
  rise: seq('rise', [[0, 'squat'], [1.2, 'heave'], [2.3, 'guard']]),
  sink: seq('sink', [[0, 'guard'], [0.9, 'heave'], [1.9, 'squat']]),
  blockL: block('blockL'), blockR: block('blockR'), blockHigh: block('blockHigh'), blockLow: block('blockLow'),
  thrownL: seq('thrownL', [[0, 'thrownL'], [0.5, 'thrownL']]), thrownR: seq('thrownR', [[0, 'thrownR'], [0.5, 'thrownR']]),
  thrownUp: seq('thrownUp', [[0, 'thrownUp'], [0.5, 'thrownUp']]), thrownLow: seq('thrownLow', [[0, 'thrownLow'], [0.5, 'thrownLow']]),
  // the guard gives way: the ball goes where the parry sent it, and then its weight has the body — forward, and down onto a knee
  // (while its guard is down its own clock runs at less than half: these are quick so that it is on its knee well before the opening is over)
  staggerL: seq('staggerL', [[0, 'thrownL'], [0.18, 'thrownL'], [0.6, 'lurch'], [1.0, 'broken']]),
  staggerR: seq('staggerR', [[0, 'thrownR'], [0.18, 'thrownR'], [0.62, 'lurch'], [1.02, 'broken']]),
  staggerUp: seq('staggerUp', [[0, 'thrownUp'], [0.18, 'thrownUp'], [0.56, 'lurch'], [0.96, 'broken']]),
  stagger: seq('stagger', [[0, 'lurch'], [0.26, 'lurch'], [0.72, 'broken']]),
  buckle: seq('buckle', [[0, 'buckle'], [0.22, 'buckle'], [0.68, 'broken']]),
  dazed: sway('dazed', 'broken', 'broken2', 2.6),
  recover: seq('recover', [[0, 'broken'], [0.5, 'heave'], [1.05, 'guard']]),
  // a third of its life is gone: it rings its own head. The ball is swung up beside the bell, hangs — and at a second and a half it is in against it
  surge: seq('surge', [[0, 'gather'], [0.5, 'toll_w1'], [1.14, 'toll_w2'], [1.5, 'toll_hit'], [1.72, 'toll_through'], [2.1, 'toll_settle'], [2.6, 'guard']]),
  flinch: seq('flinch', [[0, 'flinch'], [0.26, 'flinch'], [0.8, 'guard']]),
  doomed: sway('doomed', 'broken', 'broken2', 1.4),
};
/** The clip that stands it in one stance (for a look). */
export const still = stillOf;
/** Lay a string of its blows out as one clip (see stance.js). */
export const buildString = (blows, o) => build(MOVES, blows, o);
/**
 * How it carries itself: it fights from a pace and a half of its own height, gives up next to nothing as it gathers
 * (it has only to sink), walks and turns slowly, and a stride with a blow brings it a little nearer each time — never close.
 */
export const MOVES = { KEYS, BLOWS, STRINGS, CLIPS, tune: { pref: 1.6, back: 0.14, walk: [1.0, 1.7], turn: 1.5, gap: 1.9, radius: 0.5, reachBody: 0.62, gazeMax: 0.6, post: 'squat', rise: 'rise', down: 'sink' } };
