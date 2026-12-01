// The gaoler of the undercroft: the keeper of the gate's harness and door, rusted through below the earth. It keeps the
// gate-keeper's patterns a stage early and drives harder: its ram comes again before the pilgrim is on their feet.
import { MOVES as KEEPER } from './gatekeeper.js';

export const MOVES = {
  ...KEEPER,
  STRINGS: [
    ...KEEPER.STRINGS.map((s) => ({ ...s, stage: Math.max(1, s.stage - 1) })),
    { id: 'lockdown', blows: ['ram', 'bash', 'swing', 'smash'], beats: [1, 0.8, 0.7, 1.4], w: 4, stage: 2 },
  ],
  tune: { ...KEEPER.tune, walk: [1.3, 2.2], turn: 2.3 },
};
