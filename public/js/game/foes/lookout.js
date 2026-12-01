// The watcher of the sea, on the upper terrace: the halberdier's harness and the halberdier's stances, and none of its
// patience. It opens with the patterns the halberdier keeps for later, walks and turns quicker, gives up less ground —
// and it has one pattern of its own, the tide: the point, then the couched haft swept across at the neck, sunk without
// a pause and raked back across at the shins, and the chop down on whoever leapt it.
//
// And, from rank 3 (the second time it is met), one blow of its own: the long reach. The halberd is lifted OVERHAND to its right ear, the
// spike aimed down at the pilgrim's face over the left fist that guides it — the halberdier only ever thrusts from the hip,
// level — and then the left hand lets the haft go, and it is driven out one-handed at the full length of the arm on a lunge
// deeper than any of the halberdier's: it finds a pilgrim who has stepped back to where a thrust could not.
import { K, D } from '../stance.js';
import { MOVES as HALBERDIER, KS, F_BACK, F_LUNGE } from './halberdier.js';

const F_REACH = { R: [-0.13, 0.92, -2 * D], L: [0.2, -0.36, 48 * D] };                                    // the right foot a long stride out
const FLUNG = { at: [0.42, -0.2, -0.28], fingers: [0.4, -0.85, -0.3], back: [0.85, 0.3, 0.4] };        // the left hand let go, thrown back for balance
const KEYS = {
  ...HALBERDIER.KEYS,
  // the overhand aim: the right fist at its ear, the spike down at the pilgrim's face, the left fist forward on the haft to guide it
  lance_w1: KS({ hips: [0.02, -0.12, -0.12], hipYaw: 18 * D, spine: [16 * D, -0.02, 0.02], grip: [-0.26, 0.18, -0.06], blade: [0.12, -0.18, 0.976], edge: [-1, 0, 0.12], feet: F_BACK }, 0.3),
  lance_w2: KS({ hips: [0.03, -0.14, -0.17], hipYaw: 22 * D, spine: [20 * D, -0.04, 0.02], grip: [-0.28, 0.2, -0.12], blade: [0.12, -0.2, 0.972], edge: [-1, 0, 0.12], feet: F_BACK }, 0.32),
  // one-handed, the body turned side-on behind the arm like a fencer's, the left hand flung back
  lance_hit: K({ hips: [-0.02, -0.24, 0.32], hipYaw: 22 * D, spine: [32 * D, 0.28, 0], grip: [-0.08, -0.06, 0.74], blade: [0.02, -0.1, 0.995], edge: [-1, 0, 0.02], left: FLUNG, feet: F_REACH }),
  lance_through: K({ hips: [-0.02, -0.25, 0.34], hipYaw: 23 * D, spine: [33 * D, 0.3, 0], grip: [-0.07, -0.08, 0.76], blade: [0.02, -0.12, 0.993], edge: [-1, 0, 0.02], left: FLUNG, feet: F_REACH }),
  // drawn back, and the left fist takes the haft again
  lance_settle: KS({ hips: [0, -0.2, 0.22], hipYaw: 16 * D, spine: [20 * D, 0.2, 0], grip: [0.06, -0.26, 0.56], blade: [-0.22, 0.12, 0.97], edge: [-0.95, -0.3, 0.1], feet: F_LUNGE }),
};
const BLOWS = {
  ...HALBERDIER.BLOWS,
  // the long reach: a thrust (what meets a thrust meets it, and a step aside lets it by) that arrives from farther off than the thrust
  lance: { name: '长刺', from: 'thrust', keys: ['lance_w1', 'lance_w2', null, 'lance_hit', 'lance_through', 'lance_settle'], thrown: 'thrownT', stagger: 'staggerT', strike: 0.36, lead: 0.74, lead2: 0.56, hold: 0.34, lunge: 1.8, step: 'R',
    reach: 4.05, arc: 0.24, band: [0.7, 2.6], parry: ['K', 'I', 'J', 'L'], block: true, power: 1.2 },
};

export const MOVES = {
  ...HALBERDIER,
  KEYS, BLOWS,
  STRINGS: [
    ...HALBERDIER.STRINGS.map((s) => ({ ...s, stage: Math.max(1, s.stage - 1) })),
    { id: 'tide', blows: ['thrust', 'mowR', 'reap', 'chop'], beats: [1, 0.9, 0.6, 1.4], w: 4, stage: 2 },
    // its own, by rank (it is first met at rank 2, one above the run's number). Rank 2: the couched sweep, the point snapped out of
    // its end, and the long mow back the other way. Rank 3: the sweep at the neck, the rake at the shins — and as the pilgrim lands
    // or backs off, the long reach. Rank 5: the whole sea wall — point, both mows, the rake, the long reach, and the chop.
    { id: 'swell', blows: ['mowR', 'thrust', 'mowL'], beats: [1, 0.6, 1.2], w: 2, stage: 1, rank: 2 },
    { id: 'spindrift', blows: ['mowR', 'reap', 'lance'], beats: [1, 0.6, 1.4], w: 3, stage: 2, rank: 3 },
    { id: 'riptide', blows: ['thrust', 'mowL', 'mowR', 'reap', 'lance', 'chop'], beats: [1, 0.7, 0.6, 0.6, 1.2, 1.3], w: 2, stage: 3, rank: 5 },
  ],
  tune: { ...HALBERDIER.tune, pref: 2.18, back: 0.36, walk: [1.5, 2.6], turn: 2.35 },
};
