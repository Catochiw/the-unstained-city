// The seneschal of the hall: the warden's harness in white and gilt, and none of its patience. It has the warden's
// stances and blows, but opens with the patterns the warden keeps for later, closes faster and gives less ground.
import { MOVES as WARDEN } from '../moves.js';

export const MOVES = {
  ...WARDEN,
  STRINGS: WARDEN.STRINGS.map((s) => ({ ...s, stage: Math.max(1, s.stage - 1), rank: Math.max(1, (s.rank || 1) - 2) })),
  tune: { ...WARDEN.tune, pref: 1.8, back: 0.3, walk: [1.9, 3.2], turn: 3.0 },
};
