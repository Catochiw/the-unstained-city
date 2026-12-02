// A phone or a tablet, held either way: the thumbs play. (Only on a screen with nothing but touch — index.html marks the page
// html.touch — or with ?touch, to try it at a desk with the browser's touch emulation.)
//   left half    a stick where the thumb lands: the walk, as far as it leans; pushed to its rim, a run
//   right half   drag to look about. In a fight, with the view held on the foe, a quick swipe is a cut that way, as in
//                Infinity Blade (parries are cuts: against the blow's way); while a spell is being drawn, every turn of the
//                finger is a stroke of its rune
//   buttons      the big one leaps on a walk and slips a blow in a fight — the way the stick leans, else back; the shield
//                (held), wrath and magic (lit once full), a draught (on a walk, when hurt); at the top the pack and the menu.
//                What is within reach (a chest…) is pressed where its prompt shows (ui.js), the badges where they are.
// Like gamepad.js it only presses the keys the game already knows (and sets player.stick, as a controller's stick does), so
// the walk, the fight and the menus need not know a finger exists.
//   initTouch({ state })   once, from main.js        pollTouch(dt)   every frame
import { hud } from './game/bus.js';
import { game } from './game/state.js';
import { L, t } from './game/lang.js';

export const touch = { on: false };
const S = { held: new Map(), stick: null, look: null, act: null };
const KEYNAME = { Space: ' ', ShiftLeft: 'Shift', Escape: 'Escape', Tab: 'Tab' };
const DZ = 0.14, RUN = 0.93;      // the stick: no walk under DZ of its reach, a run past RUN
let O = null, root = null, B = {}, base = null, knob = null, ghost = null;

// ── keys, each held by whoever holds it (the stick, a button); down when the first takes it, up when the last lets go
function key(type, code) { (document.body || window).dispatchEvent(new KeyboardEvent(type, { code, key: KEYNAME[code] || (code.startsWith('Key') ? code.slice(3).toLowerCase() : code), bubbles: true, cancelable: true })); }
function down(src, code) { let s = S.held.get(code); if (!s) S.held.set(code, (s = new Set())); if (s.has(src)) return; s.add(src); if (s.size === 1) key('keydown', code); }
function up(src, code) { const s = S.held.get(code); if (!s || !s.delete(src)) return; if (!s.size) { S.held.delete(code); key('keyup', code); } }
const tap = (code) => { key('keydown', code); key('keyup', code); };
const HEAL = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'KeyU'];      // held again if the walk dropped them (a menu opened and shut)

/** Where things stand: 'off' (the title, a menu, a result…), 'walk' or 'duel'. */
function place() {
  const s = O.state; if (!s.started || s.paused || s.menu) return 'off';
  if (document.querySelector('#ui .u-daily.on, #ui .u-result.on, #ui .u-fallen.on, #ui .u-blood.on')) return 'off';
  return hud.mode === 'duel' ? 'duel' : hud.mode === 'explore' ? 'walk' : 'off';
}
const el = (cls, html = '') => { const n = document.createElement('div'); n.className = cls; n.innerHTML = html; return n; };

export function initTouch({ state }) {
  O = { state }; touch.on = true;
  root = el('', ''); root.id = 'touch'; root.className = 'off';
  const zl = el('zone zl'), zr = el('zone zr');
  ghost = el('stick ghost', '<i></i>'); base = el('stick', '<i></i>'); knob = base.firstChild;
  root.append(zl, zr, ghost, base);
  const tops = el('tops'); root.appendChild(tops);
  const btn = (id, cls, at = root) => { const b = el('tb ' + cls, `<span class="fill"></span><span class="lab"></span>`); b.dataset.b = id; at.appendChild(b); B[id] = b; return b; };
  btn('act', 'big'); btn('shield', 'mid'); btn('wrath', 'small gauge'); btn('magic', 'small gauge'); btn('draught', 'small');
  btn('pack', 'top', tops); btn('menu', 'top', tops);
  const ui = document.getElementById('ui'); if (ui) ui.before(root); else document.body.appendChild(root);
  relabel(); L.on(relabel);

  // the stick: where the thumb lands, and it follows the thumb past its rim
  zl.addEventListener('pointerdown', (e) => {
    if (S.stick) return; e.preventDefault(); try { zl.setPointerCapture(e.pointerId); } catch { /* an old browser */ }
    S.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 }; base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px'; base.classList.add('on'); ghost.classList.add('hid'); stickAt(e);
  });
  zl.addEventListener('pointermove', (e) => { if (S.stick && e.pointerId === S.stick.id) stickAt(e); });
  const stickEnd = (e) => { if (!S.stick || e.pointerId !== S.stick.id) return; S.stick = null; base.classList.remove('on'); ghost.classList.remove('hid'); knob.style.transform = ''; };
  zl.addEventListener('pointerup', stickEnd); zl.addEventListener('pointercancel', stickEnd);

  // the right half: looking, cutting, drawing
  zr.addEventListener('pointerdown', (e) => {
    if (S.look) return; e.preventDefault(); try { zr.setPointerCapture(e.pointerId); } catch { /* an old browser */ }
    S.look = { id: e.pointerId, x: e.clientX, y: e.clientY, ax: e.clientX, ay: e.clientY, t0: performance.now(), cut: false, dir: '', looked: false };
  });
  zr.addEventListener('pointermove', (e) => {      // (every point the finger passed since the last frame: a quick zigzag of a rune is not lost in a slow frame)
    if (!S.look || e.pointerId !== S.look.id) return; const all = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    if (all && all.length) for (const c of all) lookAt(c); else lookAt(e);
  });
  const lookEnd = (e) => { if (S.look && e.pointerId === S.look.id) S.look = null; };
  zr.addEventListener('pointerup', lookEnd); zr.addEventListener('pointercancel', lookEnd);

  // the buttons: pressed the moment the finger lands
  for (const [id, b] of Object.entries(B)) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch { /* none */ } b.classList.add('down'); press(id, true); });
    const lift = (e) => { if (!b.classList.contains('down')) return; e.preventDefault(); b.classList.remove('down'); press(id, false); };
    b.addEventListener('pointerup', lift); b.addEventListener('pointercancel', lift);
  }
  // the page never moves under a finger: a drag anywhere but in a list that scrolls is the game's, not the browser's (no sliding,
  // no bounce, no pull-to-refresh), and two fingers never zoom (iPhones' Safari pinches unless told not to)
  const SCROLLS = '.u-list, .u-detail, .u-attrs, .u-road, .u-me, .u-sys .rows, .u-sys .dh, .u-daily .res2, .u-daily .card, .u-tally, .u-tabs';
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || !(e.target && e.target.closest && e.target.closest(SCROLLS))) e.preventDefault(); }, { passive: false });
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  addEventListener('contextmenu', (e) => { if (!(e.target && e.target.closest && e.target.closest('input'))) e.preventDefault(); });
  // a phone's browser: the whole screen, and held sideways, where the system allows it (Android; an iPhone's Safari does not)
  const full = () => { const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen; if (!f || document.fullscreenElement || document.webkitFullscreenElement) return; try { const p = f.call(d, { navigationUI: 'hide' }); if (p && p.then) p.then(() => { try { const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch { /* none */ } }).catch(() => {}); } catch { /* none */ } };
  addEventListener('pointerup', full, { once: true });
  if (typeof window !== 'undefined') window.__touch = { S, B, root };
}
function relabel() {
  const lab = (id, text) => { const n = B[id] && B[id].querySelector('.lab'); if (n) n.textContent = text; };
  lab('act', S.mode === 'duel' ? t('hud.dodge') : t('hud.leap')); lab('shield', t('hud.shield')); lab('wrath', t('hud.wrath')); lab('magic', t('hud.magic'));
  lab('draught', t('hud.draught')); lab('pack', t('keys.pack')); lab('menu', t('touch.menu'));
  if (S.mode && S.mode !== 'off') fit();
}
/** A round button's word, made small enough to sit inside the round (a long word in some language: 방패 들기, Снадобье). */
function fit() {
  for (const b of Object.values(B)) {
    if (b.classList.contains('top')) continue; const n = b.querySelector('.lab'); n.style.fontSize = '';
    const room = b.clientWidth * 0.8, w = n.scrollWidth; if (!room || w <= room) continue;
    n.style.fontSize = Math.max(8.5, parseFloat(getComputedStyle(n).fontSize) * room / w).toFixed(1) + 'px';
  }
}
function stickAt(e) {
  const s = S.stick, R = stickR(); let dx = e.clientX - s.ox, dy = e.clientY - s.oy; const m = Math.hypot(dx, dy);
  if (m > R) { s.ox += dx * (1 - R / m); s.oy += dy * (1 - R / m); dx = e.clientX - s.ox; dy = e.clientY - s.oy; base.style.left = s.ox + 'px'; base.style.top = s.oy + 'px'; }      // (dragged past the rim: the stick follows)
  s.x = dx / R; s.y = dy / R; knob.style.transform = `translate(${dx}px, ${dy}px)`;
}
const stickR = () => Math.max(40, Math.min(64, Math.min(innerWidth, innerHeight) * 0.14));
const swipeD = () => Math.max(22, Math.min(40, Math.min(innerWidth, innerHeight) * 0.065));
function lookAt(e) {
  const l = S.look, dx = e.clientX - l.x, dy = e.clientY - l.y; l.x = e.clientX; l.y = e.clientY;
  const w = place(), pl = O.state.player, duel = w === 'duel', d = O.state.duel, held = duel && d && d.lock, casting = duel && hud.player && hud.player.casting;
  if (duel) {
    const ddx = l.x - l.ax, ddy = l.y - l.ay, far = Math.hypot(ddx, ddy) > swipeD();
    const dir = Math.abs(ddx) > Math.abs(ddy) ? (ddx < 0 ? 'J' : 'L') : ddy < 0 ? 'I' : 'K';
    if (casting && far) { if (dir !== l.dir) { tap('Key' + dir); l.dir = dir; } l.ax = l.x; l.ay = l.y; return; }      // a rune: each turn of the finger a stroke
    if (!l.cut && !l.looked && far && (held || performance.now() - l.t0 < 180)) { l.cut = true; tap('Key' + dir); return; }      // a cut: once a swipe
    if (held || l.cut) return;
    l.looked = true;
  }
  if (w === 'off' || !pl || !pl.enabled) return;
  const k = 0.0042 * (pl.sens ?? 1); pl.yaw -= dx * k; pl.pitch = Math.max(-1.45, Math.min(1.45, pl.pitch - dy * k));
}
function press(id, isDown) {
  const pl = O.state.player;
  if (id === 'act') {
    if (!isDown) { up('act', 'Space'); return; }
    if (S.mode === 'duel' && pl && pl.dashOn) {      // a step out of the blow's way: the way the stick leans, else back
      const sx = S.stick ? S.stick.x : 0, side = Math.abs(sx) > 0.35 ? Math.sign(sx) : 0;
      pl.tryDash({ sx: side, back: side ? (S.stick.y > 0.35 ? 1 : 0) : 1 }); return;
    }
    down('act', 'Space'); return;
  }
  if (id === 'shield') { if (isDown) down('shield', 'KeyU'); else up('shield', 'KeyU'); return; }
  if (!isDown) return;
  ({ wrath: () => tap('KeyQ'), magic: () => tap('KeyO'), draught: () => tap('KeyH'), pack: () => tap('Tab'), menu: () => tap('Escape') })[id]?.();
}

/** Every frame. */
export function pollTouch() {
  if (!O) return;
  const st = O.state, pl = st.player, w = place();
  if (w !== S.mode) { S.mode = w; root.className = w; relabel(); if (w === 'off') letGo(); }
  if (w === 'off') return;
  // the stick: the walk, as far as it leans, and the keys of its way (the quick step and the run read them)
  const s = S.stick, m0 = s ? Math.hypot(s.x, s.y) : 0, m = m0 > DZ ? Math.min(1, (m0 - DZ) / (1 - DZ)) : 0;
  if (pl) pl.stick = m ? { f: -s.y / m0 * m, s: s.x / m0 * m } : null;
  for (const [code, v] of [['KeyW', -(s ? s.y : 0)], ['KeyS', s ? s.y : 0], ['KeyA', -(s ? s.x : 0)], ['KeyD', s ? s.x : 0]]) {
    const has = S.held.has(code) && S.held.get(code).has('stick'), want = m > 0 && v / m0 > (has ? 0.38 : 0.5);
    if (want && !has) down('stick', code); else if (!want && has) up('stick', code);
  }
  if (m >= RUN) down('stick', 'ShiftLeft'); else if (m < RUN - 0.12) up('stick', 'ShiftLeft');
  if (pl && pl.enabled) for (const code of HEAL) if (S.held.has(code) && !pl.keys.has(code)) key('keydown', code);
  // what the buttons show: the fight's in a fight, the walk's on a walk; wrath and magic lit once full
  const hp = hud.player || {}, duel = w === 'duel';
  vis('shield', duel); vis('wrath', duel); vis('magic', duel); vis('pack', !duel); vis('menu', true);
  vis('draught', !duel && game.potions > 0 && hp.hpMax > 0 && hp.hp < hp.hpMax - 0.5);
  if (duel) { gauge('wrath', hp.super || 0); gauge('magic', hp.casting ? 1 : hp.magic || 0); B.magic.classList.toggle('casting', !!hp.casting); }
}
function vis(id, on) { const b = B[id]; if (b && b.classList.contains('hid') === on) b.classList.toggle('hid', !on); }
function gauge(id, f) { const b = B[id], v = Math.max(0, Math.min(1, f)), full = v >= 0.999, k = Math.round(v * 100) * 2 + (full ? 1 : 0); if (b._f !== k) { b._f = k; b.style.setProperty('--f', v.toFixed(3)); b.classList.toggle('ready', full); } }      // (k: the fill and whether it is full — 0.996 and 1 draw alike, but only one is full)
function letGo() {
  for (const code of [...S.held.keys()]) { S.held.delete(code); key('keyup', code); }
  S.stick = null; S.look = null; if (base) { base.classList.remove('on'); ghost.classList.remove('hid'); }
  if (O.state.player) O.state.player.stick = null; for (const b of Object.values(B)) b.classList.remove('down');
}
