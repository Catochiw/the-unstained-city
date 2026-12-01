// The pruner of the lower court: the fast one. Slight, low, a hooked blade in each hand, in and out.
//
// It does not stand and trade. It rushes in from the oak, throws a rattle of three to five light blows with either hand —
// tap-tap—TAP — and springs back out of reach before it comes again. Each blow is small; what has to be learned is the
// rhythm. Its guard is the open shears: a low crouch, the mask between two hooks. Either hook may cut forehand (it is
// lifted wide on that side: the blow comes from there) or backhand (the arm is folded across the breast, the hook behind
// the far shoulder: it comes from that far side). Both hooks drawn wide and high is the scissor; both pointed at the
// pilgrim's eye from a deep coil is the lunge; the body sunk to its left with a hook trailing on the paving is the rake at
// the shins; and when both hooks are swept away behind it and a shoulder is all that comes, there is no steel to meet.
//
// Stances are written as stance.js says, with one addition: both hands are given the same way — where the fist is (from
// the sternum), where its blade points, where its edge faces — as `r` and `l`, and the left one is turned into the free
// hand the rig wants (the rig's second blade lies along that hand's +X, its edge toward the knuckles). An edge is written
// to lead the hook where it is going, and never more than a quarter turn from the stance before: the left hand IS the
// hook's roll, and a hand cannot spin about its haft.
import { K, D, buildString as build, clipKit } from '../stance.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const GRIP = [0.085, -0.036];                                             // the middle of a fist from its wrist: along the fingers, off the back of the hand (a man's)
/** The left hand about its blade: g where the fist is, b where the blade points, e where its edge (its knuckles) faces. */
const leftHand = (g, b, e) => { const X = norm(b), Y = norm(sub(e, mul(X, dot(e, X)))), Z = cross(X, Y); return { at: [g[0] - Y[0] * GRIP[0] - Z[0] * GRIP[1], g[1] - Y[1] * GRIP[0] - Z[1] * GRIP[1], g[2] - Y[2] * GRIP[0] - Z[2] * GRIP[1]], fingers: Y, back: Z }; };
/** A stance of the two hooks. r, l: [fist, blade, edge] for the right and the left hand. */
const P = (o) => K({ ...o, grip: o.r[0], blade: o.r[1], edge: o.r[2], left: leftHand(o.l[0], o.l[1], o.l[2]) });
const mx = (v) => [-v[0], v[1], v[2]];
/** The same stance seen in a mirror: what the right hand did the left now does. */
const mirror = (o) => ({ ...o, hips: mx(o.hips || [0, -0.05, 0]), hipYaw: -(o.hipYaw || 0), hipRoll: -(o.hipRoll || 0), spine: o.spine ? [-o.spine[0], o.spine[1], -o.spine[2]] : undefined, head: o.head ? [-o.head[0], o.head[1]] : undefined, r: o.l.map(mx), l: o.r.map(mx) });
// Its feet. It fights like a fencer, the left foot always before the right: with each blow the left foot goes forward and
// the right follows. (Its legs are short: a foot left behind a long spring, or before a spring back, would pull it down.)
const FEET = { wind: { R: [-0.27, -0.26, -40 * D], L: [0.2, 0.2, 10 * D] }, via: { R: [-0.25, -0.22, -34 * D], L: [0.2, 0.38, 8 * D] }, hit: { R: [-0.24, -0.2, -32 * D], L: [0.2, 0.5, 8 * D] } };
/** A hook held as it is on guard (the hand that is not striking keeps near this): sg −1 the right, +1 the left; dy, dz: shifted so much. */
const hold = (sg, dy = 0, dz = 0) => [[sg * 0.35, -0.06 + dy, 0.3 + dz], [sg * 0.32, 0.88, 0.34], [-sg * 0.3, -0.1, 0.95]];

// ── what it is written from (plain objects: the left-handed blows are the right-handed ones in a mirror)
const S = {};
// the open shears: a low crouch, a hook upright either side of the mask, their beaks turned toward the pilgrim
S.guard = { hips: [0, -0.24, 0.02], hipPitch: 0.1, spine: [0, 0.12, 0], feet: { R: [-0.25, -0.18, -30 * D], L: [0.23, 0.2, 20 * D] }, r: hold(-1), l: hold(1, -0.02, 0.02) };
// the breath before a string: it sinks, and the hooks are drawn in
S.gather = { hips: [0, -0.32, -0.06], hipPitch: 0.14, spine: [0, 0.18, 0], feet: { R: [-0.27, -0.24, -34 * D], L: [0.23, 0.18, 20 * D] },
  r: [[-0.3, -0.1, 0.26], [-0.24, 0.9, 0.36], [0.3, -0.1, 0.95]], l: [[0.3, -0.12, 0.28], [0.24, 0.9, 0.36], [-0.3, -0.1, 0.95]] };
// coming back out of a string: half risen, the hooks carried low and wide
S.haul = { hips: [0, -0.2, -0.06], hipPitch: 0.08, spine: [0, 0.1, 0], feet: { R: [-0.24, -0.2, -32 * D], L: [0.2, 0.5, 8 * D] },
  r: [[-0.4, -0.3, 0.24], [-0.55, 0.36, 0.75], [0.3, -0.5, 0.8]], l: [[0.4, -0.32, 0.26], [0.55, 0.36, 0.75], [-0.3, -0.5, 0.8]] };
// at its post under the oak: down on its heels, the hooks planted point-down either side, the mask lowered
S.squat = { gaze: false, head: [0, 0.3], hips: [0, -0.52, -0.08], hipPitch: 0.22, spine: [0, 0.34, 0], feet: { R: [-0.2, 0.04, -26 * D], L: [0.2, 0.08, 24 * D] },
  r: [[-0.36, -0.4, 0.22], [-0.2, -0.96, 0.2], [0.4, 0.1, 0.9]], l: [[0.36, -0.4, 0.24], [0.2, -0.96, 0.2], [-0.4, 0.1, 0.9]] };
// uncoiling from it: the head comes up first, the hooks leave the ground
S.uncoil = { hips: [0, -0.38, -0.04], hipPitch: 0.16, spine: [0, 0.2, 0], feet: { R: [-0.23, -0.1, -28 * D], L: [0.22, 0.14, 22 * D] },
  r: [[-0.4, -0.34, 0.26], [-0.5, -0.3, 0.8], [0.4, 0.4, 0.8]], l: [[0.4, -0.34, 0.28], [0.5, -0.3, 0.8], [-0.4, 0.4, 0.8]] };

// ── forehand with the right hook (from the player's left): lifted wide and high on its right, the left one put out low before it as a ward
S.cutR_w1 = { hips: [-0.04, -0.24, -0.06], hipYaw: -16 * D, hipPitch: 0.08, spine: [-22 * D, 0.06, -0.04], feet: { R: [-0.27, -0.26, -40 * D], L: [0.2, 0.2, 10 * D] },
  r: [[-0.44, 0.2, -0.02], [-0.42, 0.84, -0.34], [0.4, 0.1, 0.9]], l: [[0.26, -0.2, 0.4], [-0.2, 0.5, 0.84], [-0.6, -0.75, 0.3]] };
S.cutR_w2 = { hips: [-0.05, -0.26, -0.1], hipYaw: -20 * D, hipPitch: 0.08, spine: [-28 * D, 0.04, -0.06], feet: { R: [-0.27, -0.26, -40 * D], L: [0.2, 0.2, 10 * D] },
  r: [[-0.47, 0.25, -0.08], [-0.52, 0.76, -0.4], [0.4, 0.1, 0.9]], l: [[0.25, -0.2, 0.42], [-0.24, 0.46, 0.86], [-0.6, -0.75, 0.3]] };
S.cutR_via = { hips: [0, -0.26, 0.03], hipYaw: -4 * D, hipPitch: 0.1, spine: [-8 * D, 0.12, 0], feet: { R: [-0.22, 0.12, -20 * D], L: [0.21, 0.14, 14 * D] },
  r: [[-0.28, 0.14, 0.4], [-0.46, 0.6, 0.66], [0.5, -0.55, 0.67]], l: [[0.29, -0.16, 0.34], [-0.05, 0.7, 0.7], [-0.55, -0.5, 0.67]] };
S.cutR_hit = { hips: [0.03, -0.28, 0.12], hipYaw: 10 * D, hipPitch: 0.1, spine: [12 * D, 0.18, 0.04], feet: { R: [-0.2, 0.46, -8 * D], L: [0.24, -0.14, 26 * D] },
  r: [[-0.02, -0.12, 0.56], [-0.36, -0.26, 0.9], [0.8, -0.5, 0.3]], l: [[0.33, -0.1, 0.26], [0.16, 0.86, 0.48], [-0.42, -0.25, 0.87]] };
S.cutR_through = { hips: [0.06, -0.3, 0.13], hipYaw: 20 * D, hipPitch: 0.1, spine: [30 * D, 0.22, 0.1], feet: { R: [-0.2, 0.46, -8 * D], L: [0.24, -0.14, 26 * D] },
  r: [[0.2, -0.34, 0.44], [0.55, -0.52, 0.65], [0.4, -0.85, -0.2]], l: [[0.35, -0.07, 0.2], [0.26, 0.9, 0.36], [-0.3, -0.15, 0.94]] };
S.cutR_settle = { hips: [0.07, -0.31, 0.12], hipYaw: 22 * D, hipPitch: 0.1, spine: [34 * D, 0.22, 0.1], feet: { R: [-0.2, 0.46, -8 * D], L: [0.24, -0.14, 26 * D] },
  r: [[0.24, -0.38, 0.4], [0.68, -0.52, 0.5], [0.3, -0.9, -0.3]], l: [[0.36, -0.06, 0.18], [0.3, 0.9, 0.32], [-0.3, -0.1, 0.95]] };

// ── backhand with the right hook (from the player's right): the arm folded across the breast, the fist at its left shoulder and the hook gone behind it
S.backR_w1 = { hips: [0.05, -0.24, -0.04], hipYaw: 14 * D, hipPitch: 0.08, spine: [26 * D, 0.08, 0.04], feet: { R: [-0.2, 0.3, -10 * D], L: [0.25, -0.18, 26 * D] },
  r: [[0.2, 0.04, 0.12], [0.62, 0.2, -0.76], [0.75, 0.05, 0.62]], l: [[0.36, -0.14, 0.28], [0.34, 0.86, 0.38], [-0.3, -0.2, 0.93]] };
S.backR_w2 = { hips: [0.06, -0.26, -0.07], hipYaw: 18 * D, hipPitch: 0.08, spine: [32 * D, 0.08, 0.06], feet: { R: [-0.2, 0.3, -10 * D], L: [0.25, -0.18, 26 * D] },
  r: [[0.25, 0.07, 0.07], [0.7, 0.14, -0.7], [0.7, 0.05, 0.71]], l: [[0.37, -0.15, 0.26], [0.36, 0.86, 0.36], [-0.3, -0.2, 0.93]] };
S.backR_via = { hips: [0, -0.26, 0.03], hipYaw: 4 * D, hipPitch: 0.1, spine: [8 * D, 0.12, 0], feet: { R: [-0.19, 0.38, -10 * D], L: [0.25, -0.18, 26 * D] },
  r: [[0.05, 0.02, 0.44], [0.75, 0.2, 0.63], [-0.62, -0.1, 0.78]], l: [[0.35, -0.12, 0.26], [0.32, 0.88, 0.34], [-0.3, -0.15, 0.94]] };
S.backR_hit = { hips: [-0.03, -0.28, 0.12], hipYaw: -8 * D, hipPitch: 0.12, spine: [-12 * D, 0.2, -0.04], feet: { R: [-0.18, 0.46, -10 * D], L: [0.25, -0.16, 26 * D] },
  r: [[-0.2, -0.02, 0.54], [0.3, 0.1, 0.95], [-0.95, 0, 0.3]], l: [[0.34, -0.1, 0.26], [0.3, 0.9, 0.32], [-0.3, -0.1, 0.95]] };
S.backR_through = { hips: [-0.08, -0.3, 0.13], hipYaw: -18 * D, hipPitch: 0.12, spine: [-30 * D, 0.16, -0.1], feet: { R: [-0.18, 0.46, -10 * D], L: [0.25, -0.16, 26 * D] },
  r: [[-0.44, 0.02, 0.32], [-0.55, 0.22, 0.8], [-0.5, -0.8, -0.2]], l: [[0.32, -0.09, 0.28], [0.26, 0.9, 0.34], [-0.3, -0.1, 0.95]] };
S.backR_settle = { hips: [-0.09, -0.31, 0.12], hipYaw: -20 * D, hipPitch: 0.12, spine: [-34 * D, 0.16, -0.1], feet: { R: [-0.18, 0.46, -10 * D], L: [0.25, -0.16, 26 * D] },
  r: [[-0.48, 0.05, 0.26], [-0.7, 0.26, 0.66], [-0.4, -0.85, -0.3]], l: [[0.31, -0.08, 0.29], [0.24, 0.9, 0.35], [-0.3, -0.1, 0.95]] };
// the left hook's forehand (from the player's right) and backhand (from the player's left): the same in a mirror
for (const n of ['w1', 'w2', 'via', 'hit', 'through', 'settle']) { S['cutL_' + n] = mirror(S['cutR_' + n]); S['backL_' + n] = mirror(S['backR_' + n]); }
for (const b of ['cutR', 'cutL', 'backR', 'backL']) for (const [n, f] of [['w1', 'wind'], ['w2', 'wind'], ['via', 'via'], ['hit', 'hit'], ['through', 'hit'], ['settle', 'hit']]) S[b + '_' + n].feet = FEET[f];

// ── the turning backhand (a rank's craft): the right-hand backhand wound on round — the body turned until its right flank and
//    shoulder are toward the pilgrim and the mask looks back at them over it, the right arm hugged across the breast with the hook
//    gone behind the far shoulder, and the left hook stood straight up over its head like a sting. Then it unwinds all at once and
//    the right hook comes round out of the turn: a backhand from the player's right, the whole body behind it.
const rotY = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
/** A stance's two hooks carried round with the chest by `a` more (about the upright through the sternum). */
const turned = (o, a) => ({ ...o, r: o.r.map((v) => rotY(v, a)), l: o.l.map((v) => rotY(v, a)) });
const STING = (lift = 0) => [[0.04, 0.5 + lift, -0.02], [0.08, 0.99, 0.1], [-0.05, -0.1, 0.99]];       // the left hook stood up over its head
S.spin_w1 = { ...turned(S.backR_w1, 40 * D), hips: [0.08, -0.3, -0.06], hipYaw: 36 * D, hipPitch: 0.1, spine: [44 * D, 0.1, 0.06], feet: { R: [-0.12, 0.18, 26 * D], L: [0.24, -0.16, 60 * D] } };
S.spin_w1.l = STING();
S.spin_w2 = { ...turned(S.backR_w2, 44 * D), hips: [0.09, -0.32, -0.09], hipYaw: 40 * D, hipPitch: 0.1, spine: [50 * D, 0.1, 0.07], feet: { R: [-0.12, 0.18, 26 * D], L: [0.24, -0.16, 60 * D] } };
S.spin_w2.l = STING(0.03);

// ── the scissor: it rises out of its crouch, both hooks drawn wide and high, the breast open — and they snap shut across the pilgrim
S.shear_w1 = { hips: [0, -0.12, -0.1], hipPitch: 0, spine: [0, -0.1, 0], feet: { R: [-0.25, -0.22, -32 * D], L: [0.24, 0.16, 22 * D] },
  r: [[-0.5, 0.16, -0.02], [-0.62, 0.74, -0.25], [0.4, 0.2, 0.9]], l: [[0.5, 0.16, -0.02], [0.62, 0.74, -0.25], [-0.4, 0.2, 0.9]] };
S.shear_w2 = { hips: [0, -0.1, -0.14], hipPitch: -0.02, spine: [0, -0.16, 0], feet: { R: [-0.25, -0.22, -32 * D], L: [0.24, 0.16, 22 * D] },
  r: [[-0.53, 0.22, -0.08], [-0.72, 0.64, -0.28], [0.4, 0.25, 0.88]], l: [[0.53, 0.22, -0.08], [0.72, 0.64, -0.28], [-0.4, 0.25, 0.88]] };
S.shear_via = { hips: [0, -0.18, 0.06], hipPitch: 0.08, spine: [0, 0.1, 0], feet: { R: [-0.24, -0.2, -30 * D], L: [0.22, 0.38, 14 * D] },
  r: [[-0.36, 0.16, 0.36], [-0.55, 0.6, 0.58], [0.6, -0.2, 0.77]], l: [[0.36, 0.14, 0.36], [0.55, 0.6, 0.58], [-0.6, -0.2, 0.77]] };
S.shear_hit = { hips: [0, -0.26, 0.14], hipPitch: 0.12, spine: [0, 0.24, 0], feet: { R: [-0.24, -0.2, -30 * D], L: [0.2, 0.52, 8 * D] },
  r: [[-0.1, 0, 0.56], [0.36, 0.12, 0.92], [0.85, -0.45, -0.25]], l: [[0.1, -0.06, 0.56], [-0.36, 0.1, 0.92], [-0.85, -0.45, -0.25]] };
S.shear_through = { hips: [0, -0.3, 0.15], hipPitch: 0.14, spine: [0, 0.3, 0], feet: { R: [-0.24, -0.2, -30 * D], L: [0.2, 0.52, 8 * D] },
  r: [[0.08, -0.2, 0.46], [0.7, -0.2, 0.68], [0.45, -0.75, -0.5]], l: [[-0.04, -0.27, 0.45], [-0.7, -0.2, 0.68], [-0.45, -0.75, -0.5]] };
S.shear_settle = { hips: [0, -0.31, 0.14], hipPitch: 0.14, spine: [0, 0.3, 0], feet: { R: [-0.24, -0.2, -30 * D], L: [0.2, 0.52, 8 * D] },
  r: [[0.1, -0.24, 0.42], [0.76, -0.26, 0.6], [0.4, -0.8, -0.45]], l: [[-0.06, -0.3, 0.41], [-0.76, -0.26, 0.6], [-0.4, -0.8, -0.45]] };

// ── the lunge: coiled deep on its right leg, the right hook drawn back at the hip, the left laid out along it — both points at the pilgrim's eye — then one long low spring
S.lunge_w1 = { hips: [-0.04, -0.38, -0.2], hipYaw: -18 * D, hipPitch: 0.18, spine: [-14 * D, 0.24, 0], feet: { R: [-0.26, -0.4, -50 * D], L: [0.16, 0.2, 4 * D] },
  r: [[-0.3, -0.3, -0.06], [0.12, 0.08, 0.99], [0, -1, 0.1]], l: [[0.14, -0.26, 0.48], [-0.2, 0.26, 0.94], [0, -0.95, 0.3]] };
S.lunge_w2 = { hips: [-0.05, -0.42, -0.24], hipYaw: -20 * D, hipPitch: 0.2, spine: [-16 * D, 0.26, 0], feet: { R: [-0.26, -0.4, -50 * D], L: [0.16, 0.2, 4 * D] },
  r: [[-0.32, -0.3, -0.1], [0.14, 0.06, 0.99], [0, -1, 0.1]], l: [[0.12, -0.26, 0.5], [-0.22, 0.24, 0.945], [0, -0.95, 0.3]] };
S.lunge_hit = { hips: [0.02, -0.34, 0.2], hipYaw: 8 * D, hipPitch: 0.14, spine: [12 * D, 0.3, 0], feet: { R: [-0.24, -0.3, -40 * D], L: [0.16, 0.6, 2 * D] }, air: { R: [0.18, 0.5] },
  r: [[-0.04, -0.14, 0.62], [0.02, -0.1, 0.99], [0, -1, -0.1]], l: [[0.36, -0.3, 0.02], [0.2, 0.12, 0.97], [0, -0.95, 0.3]] };
S.lunge_through = { hips: [0.02, -0.35, 0.22], hipYaw: 9 * D, hipPitch: 0.14, spine: [13 * D, 0.32, 0], feet: { R: [-0.24, -0.3, -40 * D], L: [0.16, 0.6, 2 * D] }, air: { R: [0.04, 0.2] },
  r: [[-0.03, -0.17, 0.66], [0.03, -0.16, 0.99], [0, -1, -0.16]], l: [[0.37, -0.3, 0], [0.22, 0.14, 0.965], [0, -0.95, 0.3]] };
S.lunge_settle = { hips: [0.02, -0.34, 0.2], hipYaw: 8 * D, hipPitch: 0.14, spine: [11 * D, 0.3, 0], feet: { R: [-0.24, -0.3, -40 * D], L: [0.16, 0.6, 2 * D] },
  r: [[-0.05, -0.19, 0.62], [0.04, -0.14, 0.99], [0, -1, -0.14]], l: [[0.37, -0.28, 0.02], [0.24, 0.2, 0.95], [-0.05, -0.93, 0.36]] };

// ── the rake at the shins (with the left hook, from the player's right): sunk to its left, the hook trailing on the paving behind it, the other held upright before the mask
S.rake_w1 = { hips: [0.1, -0.4, -0.04], hipYaw: 16 * D, hipPitch: 0.14, spine: [26 * D, 0.3, 0.1], feet: { R: [-0.27, -0.2, -36 * D], L: [0.27, 0.1, 30 * D] },
  r: [[-0.1, -0.08, 0.36], [0.25, 0.92, 0.3], [-0.3, -0.1, 0.95]], l: [[0.45, -0.4, 0.02], [0.76, -0.28, -0.59], [0.1, -0.95, 0.3]] };
S.rake_w2 = { hips: [0.12, -0.44, -0.06], hipYaw: 18 * D, hipPitch: 0.14, spine: [32 * D, 0.32, 0.12], feet: { R: [-0.27, -0.2, -36 * D], L: [0.27, 0.1, 30 * D] },
  r: [[-0.08, -0.06, 0.36], [0.3, 0.9, 0.3], [-0.3, -0.1, 0.95]], l: [[0.46, -0.4, -0.02], [0.7, -0.26, -0.67], [0.1, -0.95, 0.3]] };
S.rake_via = { hips: [0.04, -0.46, 0.04], hipYaw: 6 * D, hipPitch: 0.16, spine: [10 * D, 0.4, 0.04], feet: { R: [-0.26, -0.18, -34 * D], L: [0.26, 0.24, 24 * D] },
  r: [[-0.16, -0.12, 0.34], [0.1, 0.9, 0.42], [-0.2, -0.2, 0.95]], l: [[0.4, -0.5, 0.22], [0.82, -0.26, 0.5], [-0.4, -0.6, 0.7]] };
S.rake_hit = { hips: [-0.03, -0.46, 0.1], hipYaw: -8 * D, hipPitch: 0.18, spine: [-10 * D, 0.44, -0.04], feet: { R: [-0.24, -0.16, -30 * D], L: [0.24, 0.4, 16 * D] },
  r: [[-0.26, -0.16, 0.26], [-0.2, 0.86, 0.46], [0.1, -0.2, 0.97]], l: [[0.04, -0.5, 0.38], [-0.2, -0.2, 0.96], [-0.9, -0.3, -0.2]] };
S.rake_through = { hips: [-0.08, -0.46, 0.1], hipYaw: -18 * D, hipPitch: 0.18, spine: [-30 * D, 0.44, -0.1], feet: { R: [-0.24, -0.16, -30 * D], L: [0.24, 0.4, 16 * D] },
  r: [[-0.4, -0.16, 0.14], [-0.5, 0.8, 0.3], [0.2, -0.2, 0.96]], l: [[-0.2, -0.44, 0.3], [-0.85, -0.25, 0.45], [-0.3, -0.9, -0.3]] };
S.rake_settle = { hips: [-0.09, -0.44, 0.09], hipYaw: -20 * D, hipPitch: 0.16, spine: [-34 * D, 0.42, -0.1], feet: { R: [-0.24, -0.16, -30 * D], L: [0.24, 0.4, 16 * D] },
  r: [[-0.42, -0.14, 0.1], [-0.55, 0.78, 0.26], [0.2, -0.2, 0.96]], l: [[-0.22, -0.42, 0.24], [-0.9, -0.28, 0.3], [-0.25, -0.9, -0.35]] };

// ── the shoulder: no steel to meet. Both hooks are swept away behind it, it turns its left shoulder to the pilgrim, drops, and drives
S.ram_w1 = { hips: [0, -0.32, -0.14], hipYaw: -26 * D, hipPitch: 0.12, spine: [-20 * D, 0.26, 0.08], feet: { R: [-0.24, -0.36, -56 * D], L: [0.16, 0.16, -16 * D] },
  r: [[-0.42, -0.3, -0.12], [-0.85, -0.05, -0.52], [-0.5, 0.4, 0.8]], l: [[0.36, -0.34, 0.04], [0.85, -0.05, -0.52], [0.5, 0.4, 0.8]] };
S.ram_w2 = { hips: [-0.02, -0.36, -0.22], hipYaw: -34 * D, hipPitch: 0.14, spine: [-28 * D, 0.32, 0.12], feet: { R: [-0.24, -0.36, -56 * D], L: [0.16, 0.16, -16 * D] },
  r: [[-0.32, -0.38, -0.34], [-0.3, -0.3, -0.9], [-0.95, 0.25, 0.2]], l: [[0.18, -0.42, -0.1], [0.25, -0.3, -0.92], [0.95, 0.25, 0.2]] };
S.ram_hit = { hips: [0.06, -0.28, 0.3], hipYaw: -36 * D, hipPitch: 0.1, spine: [-20 * D, 0.2, 0.14], feet: { R: [-0.22, -0.2, -50 * D], L: [0.14, 0.6, -20 * D] }, air: { R: [0.18, 0.5] },
  r: [[-0.34, -0.3, -0.26], [-0.4, -0.4, -0.82], [-0.95, 0.25, 0.2]], l: [[0.24, -0.38, -0.02], [0.35, -0.5, -0.8], [0.95, 0.25, 0.2]] };
S.ram_through = { hips: [0.06, -0.26, 0.34], hipYaw: -34 * D, hipPitch: 0.08, spine: [-16 * D, 0.14, 0.12], feet: { R: [-0.22, -0.2, -50 * D], L: [0.14, 0.6, -20 * D] }, air: { R: [0.18, 0.5] },
  r: [[-0.36, -0.3, -0.2], [-0.5, -0.5, -0.7], [-0.95, 0.25, 0.2]], l: [[0.26, -0.38, 0.02], [0.45, -0.55, -0.7], [0.95, 0.25, 0.2]] };
S.ram_settle = { hips: [0.04, -0.26, 0.28], hipYaw: -26 * D, hipPitch: 0.08, spine: [-12 * D, 0.14, 0.08], feet: { R: [-0.22, -0.2, -50 * D], L: [0.14, 0.6, -20 * D] },
  r: [[-0.44, -0.24, 0.1], [-0.8, 0.2, 0.45], [0.3, -0.2, 0.93]], l: [[0.38, -0.28, 0.18], [0.8, 0.2, 0.45], [-0.3, -0.2, 0.93]] };

// ── answers to the pilgrim's swings: a hook set upright at that side, the two crossed above, the two crossed low
S.blockR = { hips: [0, -0.24, -0.02], hipPitch: 0.1, spine: [-8 * D, 0.1, 0], feet: S.guard.feet, r: [[-0.36, -0.14, 0.38], [-0.12, 0.96, 0.24], [-0.3, 0, 0.95]], l: hold(1, -0.04, -0.02) };
S.blockL = mirror(S.blockR); S.blockL.feet = S.guard.feet;
S.blockHigh = { hips: [0, -0.26, -0.02], hipPitch: 0.08, spine: [0, 0.04, 0], feet: S.guard.feet, r: [[-0.14, 0.18, 0.36], [0.76, 0.6, 0.24], [-0.2, 0.2, 0.95]], l: [[0.14, 0.13, 0.4], [-0.76, 0.6, 0.24], [0.2, 0.2, 0.95]] };
S.blockLow = { hips: [0, -0.32, -0.02], hipPitch: 0.14, spine: [0, 0.22, 0], feet: S.guard.feet, r: [[-0.14, -0.36, 0.4], [0.7, -0.6, 0.38], [-0.4, -0.2, 0.9]], l: [[0.14, -0.41, 0.43], [-0.7, -0.6, 0.38], [0.4, -0.2, 0.9]] };

// ── its blow has been turned aside: the struck hook is flung wide and the body turns after it
S.thrownL = { gaze: false, head: [10 * D, -0.2], hips: [-0.06, -0.22, -0.16], hipYaw: -16 * D, hipPitch: 0.02, spine: [-28 * D, -0.14, -0.12], feet: { R: [-0.3, -0.34, -44 * D], L: [0.2, 0.08, 12 * D] },
  r: [[-0.5, 0.1, -0.08], [-0.66, 0.66, -0.36], [0.3, 0.2, 0.93]], l: hold(1, -0.08, -0.04) };
S.thrownR = mirror(S.thrownL);
// a backhand turned aside is knocked back up over the shoulder it came from
S.thrownRb = { gaze: false, head: [-8 * D, -0.2], hips: [0.06, -0.22, -0.16], hipYaw: 14 * D, hipPitch: 0.02, spine: [24 * D, -0.14, 0.1], feet: { R: [-0.22, -0.3, -30 * D], L: [0.26, 0.04, 22 * D] },
  r: [[0.14, 0.3, -0.04], [0.5, 0.78, -0.38], [0.6, 0, 0.8]], l: hold(1, -0.14, -0.08) };
S.thrownLb = mirror(S.thrownRb);
S.thrownUp = { gaze: false, head: [0, -0.3], hips: [0, -0.16, -0.2], hipPitch: -0.04, spine: [0, -0.3, 0], feet: { R: [-0.26, -0.34, -34 * D], L: [0.22, 0.04, 16 * D] },
  r: [[-0.46, 0.34, -0.12], [-0.6, 0.68, -0.42], [0.4, 0.2, 0.9]], l: [[0.46, 0.3, -0.12], [0.6, 0.68, -0.42], [-0.4, 0.2, 0.9]] };

// ── its guard is broken. Nothing holds it up but its legs: it pitches forward and down, the hooks trailing on the paving,
//    the mask hanging — and there it sways from one foot to the other, wide open. (Forward and down, never back.)
S.lurch = { gaze: false, head: [-4 * D, 0.26], hips: [0.03, -0.3, 0.22], hipYaw: 6 * D, hipPitch: 0.12, spine: [8 * D, 0.36, 0.06], feet: { R: [-0.27, -0.12, -28 * D], L: [0.22, 0.48, 10 * D] },
  r: [[-0.3, -0.44, 0.3], [-0.12, -0.74, 0.66], [0.5, 0.4, 0.75]], l: [[0.33, -0.44, 0.26], [0.2, -0.8, 0.56], [-0.5, 0.4, 0.75]] };
S.broken = { gaze: false, head: [-8 * D, 0.38], hips: [0.07, -0.4, 0.12], hipYaw: 10 * D, hipPitch: 0.16, spine: [14 * D, 0.46, 0.1], feet: { R: [-0.3, -0.2, -30 * D], L: [0.24, 0.36, 14 * D] },
  r: [[-0.44, -0.42, 0.1], [-0.56, -0.62, 0.55], [0.5, 0.3, 0.8]], l: [[0.3, -0.44, 0.26], [0.36, -0.76, 0.54], [-0.5, 0.4, 0.77]] };
S.broken2 = { gaze: false, head: [10 * D, 0.42], hips: [-0.08, -0.36, 0.05], hipYaw: -6 * D, hipPitch: 0.12, spine: [-10 * D, 0.38, -0.1], feet: { R: [-0.3, -0.2, -30 * D], L: [0.24, 0.36, 14 * D] },
  r: [[-0.46, -0.4, 0.16], [-0.5, -0.66, 0.56], [0.5, 0.3, 0.8]], l: [[0.36, -0.42, 0.22], [0.44, -0.72, 0.53], [-0.5, 0.4, 0.77]] };
// driven down by the strike of wrath: the knees go
S.buckle = { gaze: false, head: [0, 0.4], hips: [0, -0.52, 0.04], hipPitch: 0.2, spine: [4 * D, 0.5, 0.04], feet: { R: [-0.28, -0.14, -30 * D], L: [0.24, 0.3, 14 * D] },
  r: [[-0.36, -0.34, 0.26], [-0.4, -0.7, 0.6], [0.5, 0.3, 0.8]], l: [[0.33, -0.34, 0.26], [0.4, -0.7, 0.6], [-0.5, 0.3, 0.8]] };
// a stage of the fight ends: down on its heels over the planted hooks — then it tears them free and throws them wide
S.surge = { gaze: false, head: [0, 0.34], hips: [0, -0.5, -0.04], hipPitch: 0.2, spine: [0, 0.34, 0], feet: { R: [-0.24, -0.1, -28 * D], L: [0.22, 0.16, 22 * D] },
  r: [[-0.34, -0.38, 0.26], [-0.16, -0.97, 0.2], [0.4, 0.1, 0.9]], l: [[0.34, -0.38, 0.28], [0.16, -0.97, 0.2], [-0.4, 0.1, 0.9]] };
S.roar = { gaze: false, head: [0, -0.3], hips: [0, -0.1, -0.08], hipPitch: -0.02, spine: [0, -0.24, 0], feet: { R: [-0.28, -0.2, -36 * D], L: [0.26, 0.12, 24 * D] },
  r: [[-0.52, -0.02, 0.04], [-0.84, 0.4, 0.36], [0.4, 0.3, 0.87]], l: [[0.52, -0.02, 0.04], [0.84, 0.4, 0.36], [-0.4, 0.3, 0.87]] };
// struck by something it could not ward (a spell): doubled over it, the hooks clutched in
S.flinch = { gaze: false, head: [0, 0.3], hips: [0, -0.3, -0.16], hipPitch: 0.1, spine: [6 * D, 0.3, 0.04], feet: { R: [-0.25, -0.3, -36 * D], L: [0.22, 0.06, 16 * D] },
  r: [[-0.24, -0.26, 0.28], [0.1, 0.8, 0.6], [0.3, -0.3, 0.9]], l: [[0.24, -0.28, 0.3], [-0.1, 0.8, 0.6], [-0.3, -0.3, 0.9]] };

export const KEYS = Object.fromEntries(Object.entries(S).map(([n, o]) => [n, P(o)]));
// names a look may ask for
for (const b of ['cutR', 'cutL', 'backR', 'backL', 'shear', 'lunge', 'rake', 'ram', 'spin']) KEYS[b + '_wind'] = KEYS[b + '_w2'];
KEYS.ready = KEYS.gather; KEYS.rest = KEYS.squat; KEYS.kneel = KEYS.squat;

/**
 * Blows (see ../moves.js for every field). They are light and quick: a short pause at the top, a quarter of a second and
 * a little more in the air, and the next is gathered almost before this one is spent. hand: 'L' — it is the left hook
 * that strikes (the trail and the clash follow that blade).
 * Every blow steps with the left foot. `lunge` is 0.65 for the light ones on purpose: that carries it a good quarter of a
 * metre with each, which is far enough that the right foot follows at once (and is down again before it springs back) and
 * not so far that the leg behind runs out. The two long springs (lunge, ram) take the right foot off the ground (`air`).
 * The bigger a blow, the longer it is gathered in a string (lead2): those are the held beats of its rhythm.
 */
const quick = { strike: 0.27, lead: 0.46, lead2: 0.25, hold: 0.14, through: 0.1, rest: 0.26, rest2: 0.05 };
export const BLOWS = {
  cutR: { ...quick, name: '右钩斩', from: 'left', keys: ['cutR_w1', 'cutR_w2', 'cutR_via', 'cutR_hit', 'cutR_through', 'cutR_settle'], thrown: 'thrownL', lunge: 0.65, step: 'L',
    reach: 2.85, arc: 1.1, band: [0.8, 2.4], parry: ['J', 'I'], block: true, power: 0.8 },
  cutL: { ...quick, name: '左钩斩', hand: 'L', from: 'right', keys: ['cutL_w1', 'cutL_w2', 'cutL_via', 'cutL_hit', 'cutL_through', 'cutL_settle'], thrown: 'thrownR', lunge: 0.65, step: 'L',
    reach: 2.85, arc: 1.1, band: [0.8, 2.4], parry: ['L', 'I'], block: true, power: 0.8 },
  backR: { ...quick, name: '右反手', from: 'right', keys: ['backR_w1', 'backR_w2', 'backR_via', 'backR_hit', 'backR_through', 'backR_settle'], thrown: 'thrownRb', stagger: 'staggerR', lead2: 0.37, lunge: 0.65, step: 'L',
    reach: 2.9, arc: 1.1, band: [0.9, 2.4], parry: ['L', 'I'], block: true, power: 0.75 },
  backL: { ...quick, name: '左反手', hand: 'L', from: 'left', keys: ['backL_w1', 'backL_w2', 'backL_via', 'backL_hit', 'backL_through', 'backL_settle'], thrown: 'thrownLb', stagger: 'staggerL', lead2: 0.37, lunge: 0.65, step: 'L',
    reach: 2.9, arc: 1.1, band: [0.9, 2.4], parry: ['J', 'I'], block: true, power: 0.75 },
  shear: { ...quick, name: '合剪', from: 'up', keys: ['shear_w1', 'shear_w2', 'shear_via', 'shear_hit', 'shear_through', 'shear_settle'], thrown: 'thrownUp', strike: 0.32, lead: 0.56, lead2: 0.34, hold: 0.2, lunge: 0.5, step: 'L', heavy: true,
    reach: 2.9, arc: 0.6, band: [0.6, 2.8], parry: ['I', 'J', 'L'], block: true, power: 1.25 },
  lunge: { ...quick, name: '突钩', from: 'thrust', keys: ['lunge_w1', 'lunge_w2', null, 'lunge_hit', 'lunge_through', 'lunge_settle'], thrown: 'thrownL', strike: 0.3, lead: 0.54, lead2: 0.32, hold: 0.18, through: 0.13, rest2: 0.1, lunge: 0.6, step: 'L',
    reach: 3.2, arc: 0.24, band: [0.5, 2.2], parry: ['K', 'I', 'J', 'L'], block: true, power: 1.0 },
  rake: { ...quick, name: '扫胫', hand: 'L', from: 'down', keys: ['rake_w1', 'rake_w2', 'rake_via', 'rake_hit', 'rake_through', 'rake_settle'], thrown: 'thrownR', strike: 0.3, lead: 0.52, lead2: 0.4, hold: 0.18, lunge: 0.65, step: 'L',
    reach: 2.85, arc: 1.15, band: [0, 0.42], parry: ['K', 'L'], block: false, power: 0.8 },
  ram: { ...quick, name: '肩撞', from: 'body', keys: ['ram_w1', 'ram_w2', null, 'ram_hit', 'ram_through', 'ram_settle'], thrown: 'thrownR', strike: 0.28, lead: 0.52, lead2: 0.5, hold: 0.2, through: 0.14, rest2: 0.3, lunge: 1.0, gap: 1.15, step: 'L', heavy: true,
    reach: 2.3, arc: 0.5, band: [0, 3], parry: null, block: false, power: 0.7, shove: 6.5 },
  // the turning backhand: wound further and held longer than any light blow (the turned flank and the sting over its head are
  // the tell), then unwound faster than it was wound — it arrives as the backhand does, from the player's right, and harder.
  spin: { ...quick, name: '回旋', from: 'right', keys: ['spin_w1', 'spin_w2', 'backR_via', 'backR_hit', 'backR_through', 'backR_settle'], thrown: 'thrownRb', stagger: 'staggerR', strike: 0.3, lead: 0.58, lead2: 0.48, hold: 0.24, lunge: 0.8, step: 'L',
    reach: 2.9, arc: 1.1, band: [0.9, 2.4], parry: ['L', 'I'], block: true, power: 1.0 },
};

/**
 * Its patterns: rattles of light blows, each with a beat of its own (beats: how long each is held at the top, against
 * the usual). Stage 1: threes, hand to hand. Stage 2: the lunge, the rake and the shoulder come in, and fours with one
 * beat held back. Stage 3: fives, and the scissor to close them.
 * (One thing the patterns avoid: the left hook's own backhand straight after its own forehand or rake — the left hand's
 * roll is carried from stance to stance and cannot turn over that fast. The right hook may: forehand, then backhand.)
 */
export const STRINGS = [
  { id: 'snip', blows: ['cutR', 'cutL', 'cutR'], beats: [1, 0.8, 0.8], w: 3, stage: 1 },
  { id: 'snip2', blows: ['cutL', 'cutR', 'cutL'], beats: [1, 0.8, 0.8], w: 3, stage: 1 },
  { id: 'weave', blows: ['cutR', 'backR', 'cutL'], beats: [1, 0.7, 1.3], w: 2, stage: 1 },
  { id: 'weave2', blows: ['cutL', 'cutR', 'backL'], beats: [1, 0.7, 1.3], w: 2, stage: 1 },
  { id: 'thorn', blows: ['cutR', 'cutL', 'lunge'], beats: [1, 0.8, 1.6], w: 3, stage: 2 },
  { id: 'reap', blows: ['cutL', 'rake', 'cutR'], beats: [1, 1.2, 0.8], w: 2, stage: 2 },
  { id: 'hedge', blows: ['cutL', 'cutR', 'backR', 'cutL'], beats: [1, 0.7, 1.9, 0.7], w: 3, stage: 2 },
  { id: 'briar', blows: ['cutL', 'cutR', 'rake', 'lunge'], beats: [1, 0.7, 1.1, 1.7], w: 2, stage: 2 },
  { id: 'check', blows: ['ram', 'cutR', 'cutL'], beats: [1, 0.9, 0.8], w: 2, stage: 2 },
  { id: 'shear', blows: ['cutR', 'cutL', 'cutR', 'cutL', 'shear'], beats: [1, 0.7, 0.7, 0.7, 1.7], w: 3, stage: 3 },
  { id: 'topiary', blows: ['cutR', 'backR', 'cutL', 'rake', 'shear'], beats: [1, 0.7, 0.8, 1.1, 1.6], w: 2, stage: 3 },
  { id: 'graft', blows: ['lunge', 'cutL', 'cutR', 'ram', 'shear'], beats: [1.2, 0.7, 0.7, 1, 1.6], w: 2, stage: 3 },
  { id: 'coppice', blows: ['backR', 'backL', 'cutR', 'cutL', 'lunge'], beats: [1, 0.7, 0.7, 0.7, 1.6], w: 2, stage: 3 },
  { id: 'close', blows: ['ram', 'shear'], beats: [1, 1.8], w: 1, stage: 3 },
  // What it has learnt by the time the road has been walked again. Rank 2: it opens with the backhand, and HOLDS the second blow —
  // then the third right on its heels (TAP … tap-TAP). Rank 3: the turning backhand, out of the follow-through of a cut, and the
  // lunge straight after it. Rank 5: six — the lunge, a cut, the turn, the rake at the shins, a cut, and the scissor to close.
  { id: 'snag', blows: ['backR', 'cutL', 'cutR'], beats: [1.2, 1.5, 0.5], w: 2, stage: 1, rank: 2 },
  { id: 'whirl', blows: ['cutL', 'cutR', 'spin', 'lunge'], beats: [1, 0.7, 1.4, 0.6], w: 3, stage: 2, rank: 3 },
  { id: 'harvest', blows: ['lunge', 'cutR', 'spin', 'rake', 'cutR', 'shear'], beats: [1.1, 0.6, 1.2, 0.8, 0.5, 1.6], w: 2, stage: 3, rank: 5 },
];

const { one, seq, still: stillOf, sway } = clipKit(KEYS);
const block = (n) => seq(n, [[0, n], [0.24, n], [0.6, 'guard']]);
/** Everything else it does. */
export const CLIPS = {
  guard: one('guard', KEYS.guard), squat: one('squat', KEYS.squat),
  uncoil: seq('uncoil', [[0, 'squat'], [0.5, 'uncoil'], [1.05, 'guard']]),
  squatDown: seq('squatDown', [[0, 'guard'], [0.45, 'uncoil'], [1.0, 'squat']]),
  blockR: block('blockR'), blockL: block('blockL'), blockHigh: block('blockHigh'), blockLow: block('blockLow'),
  thrownL: seq('thrownL', [[0, 'thrownL'], [0.5, 'thrownL']]), thrownR: seq('thrownR', [[0, 'thrownR'], [0.5, 'thrownR']]),
  thrownLb: seq('thrownLb', [[0, 'thrownLb'], [0.5, 'thrownLb']]), thrownRb: seq('thrownRb', [[0, 'thrownRb'], [0.5, 'thrownRb']]), thrownUp: seq('thrownUp', [[0, 'thrownUp'], [0.5, 'thrownUp']]),
  // the guard gives way: the hook is first flung where the parry sent it, and then the body goes after its own weight
  staggerL: seq('staggerL', [[0, 'thrownL'], [0.14, 'thrownL'], [0.5, 'lurch'], [0.9, 'broken']]),
  staggerR: seq('staggerR', [[0, 'thrownR'], [0.14, 'thrownR'], [0.5, 'lurch'], [0.9, 'broken']]),
  staggerUp: seq('staggerUp', [[0, 'thrownUp'], [0.14, 'thrownUp'], [0.6, 'lurch'], [1.0, 'broken']]),
  stagger: seq('stagger', [[0, 'lurch'], [0.22, 'lurch'], [0.62, 'broken']]),
  buckle: seq('buckle', [[0, 'buckle'], [0.2, 'buckle'], [0.62, 'broken']]),
  dazed: sway('dazed', 'broken', 'broken2', 2.0),
  recover: seq('recover', [[0, 'broken'], [0.26, 'haul'], [0.56, 'guard']]),
  surge: seq('surge', [[0, 'surge'], [1.15, 'surge'], [1.55, 'roar'], [1.95, 'roar'], [2.5, 'guard']]),
  flinch: seq('flinch', [[0, 'flinch'], [0.2, 'flinch'], [0.56, 'guard']]),
  doomed: sway('doomed', 'broken', 'broken2', 1.2),
};
/** The clip that stands it in one stance (for a look). */
export const still = stillOf;
/** Lay a string of its blows out as one clip (see stance.js). */
export const buildString = (blows, o) => build(MOVES, blows, o);
/**
 * How it carries itself: it fights close (a pace and a half of its own height), gives up almost nothing as it gathers,
 * comes in quickly, turns quickly, comes nearer in a lunge than a big foe may, and springs back when a string is spent.
 * walk: it runs in ([3.0, 5.2] m/s). The body's stepping (foe.js) has a running gait for this: the faster it goes the
 * shorter a step lasts, a foot left behind farther than the leg will stretch comes off the ground though the other is
 * still in the air, and a foot in the air does not drag the hips down. Measured in the engine over its run from the oak:
 * the hips hold 0.86–0.88 m at 5.2 m/s; the first stride from the post still dips them once, to about 0.5 m.
 */
export const MOVES = { KEYS, BLOWS, STRINGS, CLIPS, tune: { pref: 1.6, back: 0.16, walk: [3.0, 5.2], turn: 4.2, gap: 1.65, radius: 0.42, reachBody: 0.56, retreat: 1.5, post: 'squat', rise: 'uncoil', down: 'squatDown' } };
