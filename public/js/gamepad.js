// A game controller: the browser's Gamepad API, read once a frame (the "standard" mapping — an Xbox pad, a PlayStation
// one, a Switch Pro, most others).
//
// It plays the game through the paths the keyboard already takes. A button pressed becomes the key that does the same
// thing where the pilgrim is — a KeyboardEvent with that key's code, down when the button goes down and up when it comes
// up (the key is chosen when the button goes down, so a button held while a menu opens lets go of what it held) — and the
// walk, the fight, the pack and the menus need not know a controller exists. Only the sticks reach further: the left one
// also tells the walk how far it leans (player.stick: a slow walk is possible), the right one turns the view; and in a
// fight, while the view is held on the foe, a flick of the right stick is a cut that way, as a swipe was in Infinity Blade.
//
//   initPad({ state })   once; state: main.js's own (started, paused, menu, player, duel, uiReady, and begin() once the
//                        title can be passed)
//   pollPad(dt)          every frame, the paused ones too (the system menu is worked with it)
//   pad                  { active: a controller was the last thing used, seen, kind: 'xbox' | 'ps' | 'nin', name, label(button) }
//   padCap(key, where)   what a key cap says while a controller is in use: the button that does what `key` does in
//                        `where` ('game' | 'pack' | 'sys' | 'result') → { label, shape, dir } (ui.js keycaps), or null
//   bus 'input' {}       the device in use, or the kind of controller, has changed (the interface and the page say their keys again)
//
// The layout (the controls page of the system menu shows it while a controller is in use):
//   walking    left stick walk (pressed in: run, until the stick comes to rest) · right stick look · A open / take ·
//              X a draught · RB leap · LB shield · d-pad ↑ the guided walk, → change the light · View the pack · Menu the menu
//   fighting   Y X B A the cuts up, left, right and down — parries are cuts — and so are the d-pad and a flick of the right
//              stick (with a spell open: the strokes of its rune) · LB shield, held · RB dodge, with the left stick to a side
//              or back (alone: a leap) · LT the strike of wrath · RT the spell · R3 holds or frees the view (free, the right
//              stick looks about) · A takes what a prompt offers, when one does
//   menus      d-pad or left stick choose and adjust · A confirm · B back · X sell · LB / RB change the leaf · View closes the pack
//   results    A go on · Y walk this life again (fallen on the road)
//   title      A or Menu enters
import { hud, bus } from './game/bus.js';
import { t } from './game/lang.js';

// the standard mapping's buttons, by index
const BTN = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'L3', 'R3', 'UP', 'DOWN', 'LEFT', 'RIGHT'];
// what a button does in each place: the key it presses (the first button listed for a key is the one a cap names)
const PLAY = [['LB', 'KeyU'], ['RB', 'Space'], ['LT', 'KeyQ'], ['RT', 'KeyO'], ['R3', 'KeyF'], ['VIEW', 'Tab'], ['MENU', 'Escape']];
const NAV = [['UP', 'ArrowUp'], ['DOWN', 'ArrowDown'], ['LEFT', 'ArrowLeft'], ['RIGHT', 'ArrowRight']];
const LAYOUT = {
  walk: [['A', 'KeyE'], ['X', 'KeyH'], ['UP', 'KeyT'], ['RIGHT', 'KeyM'], ...PLAY],
  duel: [['Y', 'KeyI'], ['X', 'KeyJ'], ['B', 'KeyL'], ['A', 'KeyK'], ['UP', 'KeyI'], ['LEFT', 'KeyJ'], ['RIGHT', 'KeyL'], ['DOWN', 'KeyK'], ...PLAY],
  pack: [...NAV, ['A', 'Enter'], ['B', 'Escape'], ['X', 'KeyX'], ['LB', 'KeyQ'], ['RB', 'KeyE'], ['VIEW', 'Tab'], ['MENU', 'Escape']],
  sys: [...NAV, ['A', 'Enter'], ['B', 'Escape'], ['MENU', 'Escape']],
  result: [...NAV, ['A', 'Enter'], ['B', 'Escape'], ['Y', 'KeyR']],      // (a try's result, a victory worth telling of: their buttons are chosen like a menu's)
};
const PRESS = {}, CAP = {};       // place → { button: key code } (what a press sends) and { key code: button } (what a cap reads)
for (const [w, list] of Object.entries(LAYOUT)) { PRESS[w] = Object.fromEntries(list); CAP[w] = {}; for (const [b, c] of list) if (!(c in CAP[w])) CAP[w][c] = b; }
// in play (the legend, the gauges, a prompt, the controls page) the walk's and the fight's buttons together, and the sticks
// for what the keyboard does with several keys or with the mouse ('' — nothing: W already stands for the whole stick)
CAP.game = { ...CAP.walk, ...CAP.duel, KeyW: 'LS', KeyA: '', KeyS: '', KeyD: '', move: 'LS', look: 'RS', ShiftLeft: 'L3' };
// a cap's text → a key code ('@…': a key named in the language, on the controls page)
const ALIAS = { Esc: 'Escape', Shift: 'ShiftLeft', '@key.space': 'Space', '@key.mouse': 'look', 'A / D / S': 'move', RS: 'look' };
const ARROW = { KeyW: 'ArrowUp', KeyS: 'ArrowDown', KeyA: 'ArrowLeft', KeyD: 'ArrowRight' };      // (in a menu the letters that move a choice are the d-pad)
// what each kind of controller prints on its buttons; the shapes ui.css draws them in
const LABEL = {
  xbox: { A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT' },
  ps: { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2' },
  nin: { A: 'B', B: 'A', X: 'Y', Y: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR' },      // (the standard mapping goes by place: the bottom button is Nintendo's B)
};
const ANY = { L3: 'L3', R3: 'R3', LS: 'LS', RS: 'RS', VIEW: '⧉', MENU: '☰', UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→' };
const SHAPE = { A: 'face', B: 'face', X: 'face', Y: 'face', LB: 'bump', RB: 'bump', LT: 'trig', RT: 'trig', L3: 'stick', R3: 'stick', LS: 'stick', RS: 'stick', VIEW: 'view', MENU: 'menu', UP: 'dpad', DOWN: 'dpad', LEFT: 'dpad', RIGHT: 'dpad' };
const KEYNAME = { Space: ' ', ShiftLeft: 'Shift' };
const HEAL = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'KeyU'];      // keys the walk keeps in its set: held again if it dropped them (a menu, a lost focus)
const DZ = 0.2, FULL = 0.92;          // the sticks: no lean below DZ (worn sticks drift), all of it from FULL
const FLICK = 0.62, REST = 0.3;       // a flick: out past FLICK from rest; the next one once back under REST
const TURN = 2.9, TILT = 1.8;         // the view, radians a second at full lean (the sensitivity setting scales both)
const REPEAT0 = 0.38, REPEAT = 0.085; // a direction held in a menu: again after REPEAT0, then every REPEAT seconds
const CALM = 0.9;                     // a result screen ignores the controller this long (the cut still being mashed as the fight ended)

export const pad = { active: false, seen: false, kind: 'xbox', name: '', label: (b) => (LABEL[pad.kind] || LABEL.xbox)[b] || ANY[b] || b };

/** What a key cap says while a controller is in use: the button that does what `key` does in `where`, or null (the cap keeps its key). */
export function padCap(key, where = 'game') {
  const k = String(key ?? '').trim(); let code = ALIAS[k] || (/^[A-Z]$/.test(k) ? 'Key' + k : k);
  if (where !== 'game') code = ARROW[code] || code;
  const map = CAP[where] || CAP.game; if (!(code in map)) return null;
  const b = map[code]; if (!b) return { label: '', shape: 'none' };
  return { label: pad.label(b), shape: SHAPE[b], dir: /^(UP|DOWN|LEFT|RIGHT)$/.test(b) ? b.toLowerCase() : undefined };
}

let O = null;
const S = { index: -1, id: '', on: [], latch: [], held: new Map(), run: false, rest: 0, nav: null, rep: null, armed: true, where: null, calm: 0, mm: 0, toast: null };

/** Once: main.js's state. The keyboard or the mouse, really used, hands the hints back to the keyboard. */
export function initPad(o) {
  O = o;
  const back = (e) => { if (e.isTrusted) use(false); };      // (a key this module sends is not trusted: it does not count)
  addEventListener('keydown', back, true); addEventListener('mousedown', back, true); addEventListener('wheel', back, { capture: true, passive: true });
  addEventListener('mousemove', (e) => { if (!pad.active || !e.isTrusted) return; S.mm += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); if (S.mm > 28) use(false); }, true);      // (a nudge of the desk is not the mouse taken up)
  if (typeof window !== 'undefined') window.__pad = { pad, S, padCap };
}

/** Every frame. */
export function pollPad(dt) {
  if (!O) return;
  const now = performance.now(), st = O.state, pl = st.player;
  S.mm *= 0.85;
  const gp = find();
  if (!gp) { if (S.index >= 0) lost(); } else if (gp.index !== S.index || gp.id !== S.id) found(gp);
  if (S.toast && st.uiReady) { bus.emit('toast', S.toast); S.toast = null; }      // (said once the interface is there to say it)
  if (!gp) return;
  const w = place(); if (w !== S.where) { if (w === 'result') S.calm = now + CALM * 1000; S.where = w; }
  const play = w === 'walk' || w === 'duel', menu = w === 'pack' || w === 'sys' || w === 'result';
  const ax = gp.axes || [], lx = ax[0] || 0, ly = ax[1] || 0, rx = ax[2] || 0, ry = ax[3] || 0, lm = Math.hypot(lx, ly), rm = Math.hypot(rx, ry);
  if (lm > 0.5 || rm > 0.5) use(true);
  // the left stick: the walk — how far it leans, and the keys of the way it leans (a quick step reads them) — or a choice in a menu
  const m = play && lm > DZ ? Math.min(1, (lm - DZ) / (FULL - DZ)) : 0;
  if (pl) pl.stick = m ? { f: -ly / lm * m, s: lx / lm * m } : null;
  for (const [code, x] of [['KeyW', -ly], ['KeyS', ly], ['KeyA', -lx], ['KeyD', lx]]) {
    const has = held(code, 'ls'), want = m > 0 && x / lm > (has ? 0.38 : 0.5);
    if (want && !has) down('ls', code); else if (!want && has) up('ls', code);
  }
  if (!play) S.run = false; else if (m) S.rest = 0; else if ((S.rest += dt) > 0.35) S.run = false;      // running lasts until the stick rests
  { const has = held('ShiftLeft', 'run'), want = S.run && m > 0; if (want && !has) down('run', 'ShiftLeft'); else if (!want && has) up('run', 'ShiftLeft'); }
  { const nav = !menu ? null : lm > 0.55 ? (Math.abs(lx) > Math.abs(ly) ? (lx < 0 ? 'ArrowLeft' : 'ArrowRight') : ly < 0 ? 'ArrowUp' : 'ArrowDown') : lm > 0.35 ? S.nav : null;
    if (nav !== S.nav) { if (S.nav) up('lsnav', S.nav); S.nav = nav; if (nav) { down('lsnav', nav); S.rep = { src: 'lsnav', code: nav, t: REPEAT0 }; } } }
  // the right stick: in a fight with the view held on the foe, a flick is a cut that way; anywhere else in play it looks about
  if (w === 'duel' && st.duel && st.duel.lock) {
    if (S.armed && rm > FLICK) { S.armed = false; const c = Math.abs(rx) > Math.abs(ry) ? (rx < 0 ? 'KeyJ' : 'KeyL') : ry < 0 ? 'KeyI' : 'KeyK'; down('flick', c); up('flick', c); }
    else if (!S.armed && rm < REST) S.armed = true;
  } else {
    S.armed = rm < REST;                // (the view comes to be held with the stick leaning: that is not a flick)
    if (play && pl && pl.enabled && !pl.lock && !st.tour && rm > DZ) {
      const k = Math.min(1, (rm - DZ) / (FULL - DZ)), c = k * (0.3 + 0.7 * k), s = pl.sens ?? 1;      // (gentle near the middle, for aiming)
      pl.yaw -= rx / rm * c * TURN * s * dt; pl.pitch = Math.max(-1.45, Math.min(1.45, pl.pitch - ry / rm * c * TILT * s * dt));
    }
  }
  // the buttons: a press is the key of that place, kept until the button comes up (the triggers: past half their travel)
  const bs = gp.buttons || [];
  for (let i = 0; i < BTN.length; i++) {
    const b = bs[i]; if (b == null) continue;
    const v = typeof b === 'number' ? b : b.value || 0, was = !!S.on[i], on = i === 6 || i === 7 ? v > (was ? 0.3 : 0.55) : !!b.pressed || v > 0.5;
    if (on === was) continue; S.on[i] = on;
    if (on) press(i, now); else release(i);
  }
  // a direction held in a menu goes on choosing, like a key held down
  if (S.rep) { const r = S.rep, p = place(); if (!held(r.code, r.src) || (p !== 'pack' && p !== 'sys')) S.rep = null; else if ((r.t -= dt) <= 0) { r.t += REPEAT; key('keydown', r.code, true); } }
  if (pl && pl.enabled) for (const code of HEAL) if (S.held.has(code) && !pl.keys.has(code)) key('keydown', code);
}

// ── where the pilgrim is, as far as a button is concerned
function place() {
  const s = O.state; if (!s.started) return 'title';
  if (s.paused) return 'sys'; if (s.menu) return 'pack';
  if (hud.mode === 'result' || hud.mode === 'dead') return 'result';
  return hud.mode === 'duel' ? 'duel' : 'walk';
}
function press(i, now) {
  const b = BTN[i], w = place(); use(true);
  if (w === 'title') { if ((b === 'A' || b === 'MENU') && O.state.begin) O.state.begin(); return; }
  if (w === 'result' && now < S.calm) return;
  if (b === 'L3' && (w === 'walk' || w === 'duel')) { S.run = !S.run; S.rest = 0; return; }
  let code = PRESS[w] && PRESS[w][b];
  if (w === 'duel' && b === 'A' && hud.prompt && hud.prompt.key === 'E') code = 'KeyE';      // something within reach in a fight (behind the throne): A takes it
  if (!code) return;
  S.latch[i] = code; down('b' + i, code);
  if (code.startsWith('Arrow')) S.rep = { src: 'b' + i, code, t: REPEAT0 };
}
function release(i) { const code = S.latch[i]; if (!code) return; S.latch[i] = null; up('b' + i, code); }

// ── keys: each held by whoever holds it (a button, the stick, the run); down when the first takes it, up when the last lets go
function key(type, code, repeat = false) {
  const e = new KeyboardEvent(type, { code, key: KEYNAME[code] || (code.startsWith('Key') ? code.slice(3).toLowerCase() : code), bubbles: true, cancelable: true, repeat });
  (document.body || window).dispatchEvent(e);      // (where a real key goes: the window hears it in its capture phase first, as the interface needs)
}
const held = (code, src) => { const s = S.held.get(code); return !!s && s.has(src); };
function down(src, code) { let s = S.held.get(code); if (!s) S.held.set(code, (s = new Set())); if (s.has(src)) return; s.add(src); if (s.size === 1) key('keydown', code); }
function up(src, code) { const s = S.held.get(code); if (!s || !s.delete(src)) return; if (!s.size) { S.held.delete(code); key('keyup', code); } }
function letGo() { for (const code of [...S.held.keys()]) { S.held.delete(code); key('keyup', code); } S.on = []; S.latch = []; S.nav = null; S.rep = null; S.run = false; if (O.state.player) O.state.player.stick = null; }

// ── which device, which controller
function use(p) { if (pad.active === p) return; pad.active = p; if (p) pad.seen = true; bus.emit('input', {}); }
function find() {
  let all = null; try { all = navigator.getGamepads ? navigator.getGamepads() : null; } catch { /* not allowed here */ }
  if (!all) return null;
  let best = null;
  for (const g of all) {
    if (!g || g.connected === false) continue;
    if (g.index === S.index && g.id === S.id) return g;                      // the one in hand, while it is there
    if (!best || (g.mapping === 'standard' && best.mapping !== 'standard')) best = g;
  }
  return best;
}
function found(g) {
  if (S.index >= 0) letGo();
  S.index = g.index; S.id = g.id; S.on = []; S.latch = [];
  const id = String(g.id || '');
  pad.kind = /054c|playstation|dualsense|dualshock/i.test(id) ? 'ps' : /057e|nintendo|joy-con|pro controller/i.test(id) ? 'nin' : 'xbox';
  pad.name = id.replace(/^[0-9a-f]{3,4}-[0-9a-f]{3,4}-/i, '').replace(/\s*\(.*$/, '').trim(); pad.seen = true;
  S.toast = { text: t('toast.padOn'), sub: pad.name };
  bus.emit('input', {});
}
function lost() {
  letGo(); S.index = -1; S.id = '';
  S.toast = { text: t('toast.padOff'), sub: pad.name };
  if (pad.active) use(false); else bus.emit('input', {});
}
