# A foe's moves

Every kind of foe has a module here, `foes/<kind>.js`, exporting `MOVES` — its body language. The warden's is
`../moves.js` (read it first: it is the worked example); `seneschal.js` shows a kind that borrows another's stances.
`../stance.js` explains how a stance is written and holds the builders; `../motion.js` is what carries the body between
stances (continuous curves, the body's parts a few hundredths apart, inertial hand-over between clips); `../foe.js` is
the body and mind that plays them; `../data.js` says which kind stands where (`FOES`, `RUN`).

```js
import { K, D, buildString, clipKit } from '../stance.js';
export const KEYS = { guard: K({ … }), … };                 // stances
export const BLOWS = { … };                                  // blows built from them
export const STRINGS = [ … ];                                // the patterns it fights in
const { seq, sway, one } = clipKit(KEYS);
export const CLIPS = { … };                                  // everything else it does
export const MOVES = { KEYS, BLOWS, STRINGS, CLIPS, tune: { … } };
```

## What the fight needs from it

**KEYS** — stances, in the units of an ordinary man, in the body's own compass (x toward ITS left, y up, z toward the
pilgrim; `grip` measured from the sternum). `guard` is required. `gather` (the breath before a string) and `haul`
(coming back to guard) are used if present. A hand that carries something (a shield, a second blade, a bell — the
rig's `offhand` part) is a free left hand: `left: { at, fingers, back }`; what it carries rides in the hand's frame.
A two-handed weapon is `left: 'weapon'` (the default). The head keeps facing the pilgrim unless `gaze: false`.

**BLOWS** — `{ name, from, keys: [reached, coiled, middle | null, arrival, carried through, spent], thrown, strike,
lead, lunge, step, reach, arc, band, parry, block, power }` and optionally `heavy, shove, stagger, lead2, hold,
through, rest, rest2, hand, slam, slamAt, gap`.
- `from` is where it comes from on the PLAYER's screen and picks the pilgrim's parry stance and the camera's whip:
  `'left' | 'right' | 'up' | 'thrust' | 'down' | 'body'`.
- `parry`: the swing keys that turn it aside, the head-on one first (`['J', 'I']`; J = the pilgrim swings left, L right,
  I up, K down) — never the direction the blow itself travels; `null` = nothing to meet (a kick, a slam, a shield): dodge.
- `block`: can the pilgrim's shield stop it. `band: [lo, hi]` metres above the ground it passes through (a leap clears a
  low band). `arc`: half-angle in front (under 0.5 it is a lane). `reach`: metres at a man-and-a-half (scaled by size).
- Timing: `lead` seconds to gather it from guard (a chained blow uses `lead2`, default `max(0.4, lead − 0.18)`), then the
  pause at the top (`hold`, default 0.3 / 0.2 chained, × the pattern's beat), then `strike` seconds from letting go to
  arriving — the pilgrim's parry window is that flight (keep it 0.26–0.45 s: under 0.26 nobody can answer it), then
  `through` (0.15), then `rest` (0.4 after the last blow, `rest2` 0.13 between blows).
- `hand: 'L'`: the blow is struck with what the LEFT hand carries (a second blade, a door, a bell): the streak, the clash
  and a slam are taken from there. `slam: 'ground' | 'toll'`: as it arrives the ground answers (grit, a tremor) or a pale
  ring goes out and a bell sounds; `slamAt: 'footL' | 'footR'` puts it under a foot instead of the weapon's end (a stamp).
  An `arc` of 3 or more is a ring: it reaches a pilgrim behind the foe too. `gap`: how near this blow's own lunge may
  bring it (metres at a man and a half; default `tune.gap`) — a short blow may step in where the long ones keep away.
- `thrown`: the clip it is knocked into when parried. `stagger`: the clip when that parry breaks its guard (default:
  `staggerL/R/Up` by `thrown`, else `stagger`).
- Wind-ups are the only tell the player gets (there are no on-screen cues): each blow's `reached`/`coiled` stance must
  have a silhouette of its own, readable from the front at fight distance, and must differ from every other blow's.

**STRINGS** — `{ id, blows: [...], beats: [...], w (weight), stage (1–3: the least third of its life it uses it in),
rank? }`. Never a single blow. Each pattern has a rhythm (`beats` scale the pause before each blow) that the player can
learn. Stage 1: two-blow patterns, measured. Stage 2: three, and its second kind of blow. Stage 3: four and more, quicker.

**CLIPS** — required names: `guard`, the three named by `tune.post` / `tune.rise` / `tune.down` (waiting at its post,
coming to guard from it, going back to it), `blockL`, `blockR`, `blockHigh`, `blockLow` (it stops the pilgrim's swing
at its left / right / from above / from below), every `BLOWS[].thrown`, `stagger` (and `staggerL/R/Up` or whatever
`BLOWS[].stagger` names), `buckle` (its guard shattered outright by the strike of wrath), `dazed` (a slow sway while its guard is down: `sway('dazed', a, b, seconds)`), `recover`,
`surge` (a stage of the fight ends: about 2.5 s, the blast is at 1.5 s), `flinch` (struck by a spell), `doomed`.
A broken guard is a body that has lost its balance and sags with its own weight — forward and down, weapon dragging,
head hanging — never a stiff lean backwards (the user's ruling).

**tune** — `{ pref (fighting distance, × its size, metres: 1.85 for the warden), back (the pace given up as the first blow
is gathered), walk: [closing, from far] m/s, turn (rad/s on guard), gap (how close a lunge may bring it, m at a man
and a half: 2.1), radius, reachBody (× size), post, rise, down }` and optionally `retreat` (metres it springs back after a
pattern), `gazeMax` (radians its head may turn from straight ahead), `ring` (the second of its rise at which it rings a
bell). While it gathers a blow it turns after the pilgrim in proportion to `turn`: a slow one can be stepped round.

## Checking it

```bash
node gen/test/pose.js guard cutL_w2 --rig=<kind> --moves=<kind> --quiet      # hands that cannot reach the weapon
node gen/test/pose.js --rig=<kind> --moves=<kind> --string=a,b --quiet       # jolts in the weapon point's speed, reach, timings
node gen/test/pose.js --moves=<kind> --string=a,b --proxy --view=front,side --n=10 --cols=10 --w=300 --h=400 --out=x   # a quick strip (box figure)
node tools/blow.js out/shots/x --enc=<encounter id> --blows=a,b --views=eye,side --n=12 --dt=0.12   # the real model, in the engine, frame by frame
node tools/moments.js out/shots/x --enc=<encounter id> --demo=a,b,c          # each blow's wind-up, release and arrival as stills
node tools/bot.js --enc=<encounter id> --mode=human --secs=150               # a whole fight with human timing; also parry | block | dodge | idle
```

A foe is ready when: every pattern reports no jolt and no unreachable hand; each wind-up reads from the eye view and
is unlike the others; the human bot can win and can lose; and a fight with it feels like nobody else's.
