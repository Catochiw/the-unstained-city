// The knight of the eclipse, who kneels on the empty east terrace: the warden's harness blackened, and everything the
// warden learnt in three stages known from the first. It opens with the warden's late patterns, closes and turns faster,
// gives almost no ground — and it has two patterns of its own: five blows without a breath between them, and a feint
// (the kick that is not a cut) folded into a cross of cuts.
import { MOVES as WARDEN } from '../moves.js';

export const MOVES = {
  ...WARDEN,
  STRINGS: [
    ...WARDEN.STRINGS.map((s) => ({ ...s, stage: Math.max(1, s.stage - 1), rank: 1 })),
    { id: 'umbra', blows: ['cutL', 'cutR', 'thrust', 'sweep', 'chop'], beats: [1, 0.6, 0.7, 0.8, 1.3], w: 4, stage: 2 },
    { id: 'feint', blows: ['cutR', 'kick', 'cutL', 'cutR'], beats: [1, 0.7, 0.6, 0.6], w: 3, stage: 1 },
  ],
  tune: { ...WARDEN.tune, pref: 1.75, back: 0.2, walk: [2.2, 3.6], turn: 3.4 },
};
