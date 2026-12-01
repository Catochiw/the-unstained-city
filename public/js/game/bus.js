// What the fight tells the interface. The combat writes `hud` every frame and fires events on `bus`;
// the interface only reads. Nothing here knows about the DOM or three.js.
//
// hud.mode        'explore' | 'duel' | 'result' | 'dead'
// hud.player      { hp, hpMax, shield, shieldMax, shieldBroken, blocking, super (0..1, the wrath meter), magic (0..1),
//                   casting: null | { strokes: 'IK', spells: [{ id, level, name, sub, rune, kind, … }] } }
// hud.enemy       null | { name, sub, level, rank, hp, hpMax, state: 'rising'|'guard'|'windup'|'recover'|'open'|'broken'|'doomed'|…,
//                   open (0..1 of the opening left), elem (its attack element or null), immune: [elements] }
// hud.combo       null | { keys: 'JL', name: '三连 · 破', mult: 2, t }       the swings of the current opening and the last pattern completed
// hud.prompt      null | { key: 'E', text: '……' }                            a contextual prompt
// hud.threat      null | { dir: 'left'|'right'|'up'|'down'|'thrust'|'body', t (0..1 toward impact), parry: bool, block: bool, key, eta }
//
// events (bus.on(name, fn); '*' hears everything as (name, data)):
//   'engage' {enemy, name, sub, level, rank}   'disengage' {}
//   'swing' {dir: 'J'|'L'|'I'|'K'}             'clang' {}                     the swing was stopped by the foe's guard
//   'hit' {amount, elem, combo: null | {id, name, mult}, spell?}             'scratch' {amount}     a weak hit while the foe was mid-blow
//   'hurt' {amount, elem, blocked, guardBroken}
//   'parry' {grade: 'great'|'good'}   'block' {cost, broken}   'dodge' {perfect, how?}
//   'break' {kind: 'block'|'dodge'|'parry'|'wrath', marks: 1..4, dur}        the foe's guard is down
//   'super' {}   'cast' {spell, name, kind, elem?, amount, immune?}   'fizzle' {why?}   'finish' {count, xp}
//   'victory' {tally, enemy: {id, name, sub, rank, level}}   'defeat' {enemy}   'toast' {text, sub}
//   'ui-continue' {from: 'victory'|'defeat'}   (sent BY the interface when a result screen is dismissed)   'icons-ready' {}
export const hud = {
  mode: 'explore',
  player: { hp: 100, hpMax: 100, shield: 0, shieldMax: 0, shieldBroken: false, super: 0, magic: 0, casting: null },
  enemy: null, combo: null, prompt: null, threat: null,
};

const handlers = new Map();
export const bus = {
  on(ev, fn) { if (!handlers.has(ev)) handlers.set(ev, new Set()); handlers.get(ev).add(fn); return () => handlers.get(ev).delete(fn); },
  emit(ev, data = {}) { for (const fn of handlers.get(ev) || []) fn(data); for (const fn of handlers.get('*') || []) fn(ev, data); },
};
if (typeof window !== 'undefined') { window.__hud = hud; window.__bus = bus; }
