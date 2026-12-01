// The first king, in the deep crypt under the citadel: the unstained king's harness gone black, and all of his strokes
// known at once. Bell and blade come mixed from the first breath, and in the last third of his life nothing is held back.
import { MOVES as KING } from './king.js';

export const MOVES = {
  ...KING,
  STRINGS: [
    ...KING.STRINGS.map((s) => ({ ...s, stage: Math.max(1, s.stage - 1) })),
    { id: 'coronation', blows: ['toll', 'cutL', 'cutR', 'toll', 'doom'], beats: [1, 0.7, 0.6, 0.9, 1.3], w: 4, stage: 2 },
    { id: 'abdication', blows: ['thrust', 'rise', 'doom', 'toll', 'reap', 'doom'], beats: [0.9, 0.5, 0.9, 0.8, 0.6, 1.2], w: 5, stage: 3 },
  ],
  tune: { ...KING.tune, walk: [1.4, 2.2], turn: 2.8 },
};
