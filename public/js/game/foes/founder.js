// The drowned bellfounder, in the cistern: the bell-ringer's body, green with the water it lay in. It strikes in the
// ringer's late patterns from the start, and its own: the ground stamped twice and the beam brought round and down.
import { MOVES as RINGER } from './ringer.js';

export const MOVES = {
  ...RINGER,
  STRINGS: [
    ...RINGER.STRINGS.map((s) => ({ ...s, stage: Math.max(1, s.stage - 1) })),
    { id: 'undertow', blows: ['stamp', 'sweep', 'return', 'slam', 'slam'], beats: [1, 0.9, 0.7, 1.1, 0.7], w: 4, stage: 2 },
  ],
  tune: { ...RINGER.tune, walk: [1.3, 2.1], turn: 1.9 },
};
