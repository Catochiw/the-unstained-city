// Interface of the fight and the growth system: the duel HUD, the small mark while walking, the pack (equipment, store,
// attributes) and the screens after a fight. It only reads `hud` / `game` and listens to `bus`; the one thing it says back is
// bus.emit('ui-continue', { from: 'victory' | 'defeat' }) when a result screen is dismissed.
//
//   initUI(ctx)    ctx: { game, hud, bus, data, icons: { get(id) → Promise<string|null> }, canOpenMenu() → bool, onMenu(open: bool) }
//   updateUI(dt)   once a frame
//   refreshIcons() forget cached pictures (call when the icon renderer becomes available)
//
// The duel HUD is deliberately bare — the foe's own motion is the tell, the interface does not explain the fight:
// the pilgrim's name, level and life top-left with the strike of wrath (Q) under it · the foe's name, level and life
// top-right with the magic meter (O) under it · the shield and its remaining points bottom-centre · numbers over the foe ·
// one short heavy word for what just happened, set in the band between the two plates so that it never covers the foe ·
// a small legend of the keys that fades a few seconds into a fight (and is there again while walking) · the runes of the
// ring while a spell is being drawn. Notices sent during a fight (bus 'toast') sit low on the left, out of the way.
// `hud.threat`, `hud.combo`, `hud.enemy.string / phase / open` and bus 'string' | 'stage' | 'clang' | 'fizzle' | 'finish' are not shown.
// Keys: Tab opens / closes the pack (Esc closes). Inside: Q / E change leaf · A D or ← → change slot (1–5 jump) ·
// W S or ↑ ↓ choose · Enter / Space act (equip, buy, spend a point) · X sell. After a fight: Enter / Space to go on.
// A game controller presses the same keys (gamepad.js); while one is in use, every key cap shows its button instead (keycaps).
// Test views: ?uitest=hud|menu|shop|stats|road|sys (&uipage=settings|keys)|victory|defeat|blood|explore (+ &uit=<seconds> to freeze the HUD mock at a moment,
// &uislot=0..4, &uisel=n). They run on a throw-away profile and never write to localStorage.

import { L, t, LANGS } from './lang.js';
import { pad, padCap } from '../gamepad.js';
import { site, share as shareTo, postX, copy, open as openUrl, shareImage, copyImage, download, home } from './share.js';
import { redeem } from './codes.js';
import { LINKS } from './links.js';
import { dailyConfig, dateKey, mmss, squares, MILESTONES, dayIndex, shiftKey, winsOf, streakOf } from './daily.js';

let C = null, R = null, T = 0, TEST = null, dirty = false;
const E = {};
const M = { open: false, leaf: 'gear', slot: 0, sel: { gear: [0, 0, 0, 0, 0], shop: [0, 0, 0, 0, 0] }, stat: 0, road: 0, arm: null };
const S = { result: null, fallen: false, pending: [], bars: {}, last: {}, lit: {}, lastMode: null, lastEnemy: null, slot: 0, duelAt: 0, wrathAt: -9, mute: false };
// (everything the player reads is said through lang.js: the strings below are keys of its tables, not text)
const LEAVES = [['gear', 'leaf.gear'], ['shop', 'leaf.shop'], ['stats', 'leaf.stats'], ['road', 'leaf.road']];
// the system menu (Esc): everything stops while it is open. Y: is it open, which page, which row.
const Y = { open: false, page: 'main', i: 0, j: 0, locked: false };
const SYS = [
  { id: 'resume', name: 'sys.resume', sub: 'sys.resume.sub' },
  { id: 'daily', name: 'sys.daily', sub: 'sys.daily.sub' },                         // (in the daily challenge itself: back to the city)
  { id: 'settings', name: 'sys.settings', sub: 'sys.settings.sub' },
  { id: 'keys', name: 'sys.keys', sub: 'sys.keys.sub' },
  { id: 'support', name: 'sys.support', sub: 'sys.support.sub' },                  // (passing the game on, its maker, a word for a piece)
  { id: 'pack', name: 'sys.pack', sub: 'sys.pack.sub', walk: true, story: true },     // (walk: not in the middle of a fight)
  { id: 'unstuck', name: 'sys.unstuck', sub: 'sys.unstuck.sub', walk: true, story: true },      // (stuck somewhere: back to the nearest resting place)
  { id: 'road', name: 'sys.road', sub: 'sys.road.sub', walk: true, story: true },      // (story: not while the daily challenge's borrowed pilgrim is played)
];
const sysRows = () => SYS.filter((a) => !(C.daily && a.story));
const pct = (x) => Math.round(x * 100) + '%';
const SETTINGS = [
  { k: 'lang', name: 'set.lang', opts: LANGS, raw: true },                                  // (raw: each language is named in itself, not translated)
  { k: 'volume', name: 'set.volume', min: 0, max: 1, step: 0.1, fmt: pct },
  { k: 'sfx', name: 'set.sfx', min: 0, max: 1.5, step: 0.1, fmt: pct },
  { k: 'ambience', name: 'set.ambience', min: 0, max: 1.5, step: 0.1, fmt: pct },
  { k: 'quality', name: 'set.quality', opts: [['auto', 'set.quality.auto'], ['low', 'set.quality.low'], ['mid', 'set.quality.mid'], ['high', 'set.quality.high']], help: 'set.quality.help' },
  { k: 'mood', name: 'set.mood', opts: [['dusk', 'mood.dusk'], ['eclipse', 'mood.eclipse']] },
  { k: 'sens', name: 'set.sens', min: 0.4, max: 2, step: 0.1, fmt: (x) => x.toFixed(1) + '×' },
  { k: 'fov', name: 'set.fov', min: 50, max: 80, step: 2, fmt: (x) => Math.round(x) + '°' },
  { k: 'shake', name: 'set.shake', min: 0, max: 1.5, step: 0.1, fmt: pct },
  { k: 'legend', name: 'set.legend', opts: [[true, 'set.shown'], [false, 'set.hidden']] },
  { k: 'debug', name: 'set.debug', opts: [[false, 'set.hidden'], [true, 'set.shown']] },
  { act: 'fullscreen', name: 'set.fullscreen' },
  { act: 'defaults', name: 'set.defaults' },
];
const KEYS_HELP = [
  ['keys.walk', ['W', 'A', 'S', 'D']], ['keys.look', ['@key.mouse']], ['keys.run', ['Shift']], ['keys.leap', ['@key.space']], ['keys.step', ['@key.space', '+', 'A / D / S']],      // (@: a key named in the language)
  ['keys.swing', ['J', 'L', 'I', 'K']], ['keys.flick', ['RS'], 'pad'], ['keys.shield', ['U']], ['keys.wrath', ['Q']], ['keys.spell', ['O']], ['keys.lock', ['F']],      // ('pad': a line only a controller has)
  ['keys.chest', ['E']], ['keys.draught', ['H']], ['keys.pack', ['Tab']], ['keys.menu', ['Esc']], ['keys.mood', ['M']], ['keys.tour', ['T']],
  ['keys.daily', ['C']], ['keys.support', ['P']],
];
// …and on a phone or a tablet (html.touch: touch.js): what the thumbs do — [what is touched, what it does]
const TOUCH_HELP = [['touch.g.left', 'touch.d.left'], ['touch.g.right', 'touch.d.right'], ['touch.g.swipe', 'touch.d.swipe'], ['hud.dodge', 'touch.d.dodge'],
  ['hud.shield', 'touch.d.shield'], ['@wrathmagic', 'touch.d.gauges'], ['touch.g.prompt', 'touch.d.prompt']];
const isTouch = () => document.documentElement.classList.contains('touch');
// what the pilgrim may do about the road itself (each asks to be confirmed: Enter twice)
const ROAD_ACTS = [
  { id: 'restart', name: 'road.restart', help: 'road.restart.help' },
  { id: 'export', name: 'road.export', help: 'road.export.help', now: true },
  { id: 'import', name: 'road.import', help: 'road.import.help' },
  { id: 'reset', name: 'road.reset', help: 'road.reset.help', danger: true },
];
const KEY_OF = { left: 'J', right: 'L', up: 'I', down: 'K', J: 'J', K: 'K', L: 'L', I: 'I' };
const DIR_OF = { I: 0, L: 90, K: 180, J: 270 };
const NUM_AT = [[-118, 6], [112, -10], [-58, -44], [150, 34], [-160, 44], [64, -52]];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const LEGEND_FOR = 8;                                   // seconds into a fight the legend of the keys stays

// ───────────────────────────────────────────────────────────── engraved glyphs (48 × 48, hairline)
const svg = (inner, cls = '') => `<svg class="g ${cls}" viewBox="0 0 48 48" aria-hidden="true">${inner}</svg>`;
const SWORD = '<path d="M24 3.5 27.2 10v20.5h-6.4V10z"/><path d="M24 11v18"/><path d="M13.5 30.5h21M13.5 28.6v3.8M34.5 28.6v3.8"/><path d="M22.4 31v8.6M25.6 31v8.6"/><circle cx="24" cy="42.3" r="2.6"/>';
const HEATER = 'M9.5 7h29v15.5c0 9.6-6.600 16.400-14.5 20.5C16.100 38.900 9.500 32.100 9.500 22.500z';
const CRACK = 'M27 7l-5.500 11 6 6.500-5.500 10.500 2 7.600';
const P = {
  weapon: SWORD,
  shield: `<path d="${HEATER}"/><path d="M9.5 15.500h29M24 15.500v27"/>`,
  helm: '<path d="M12.5 41V17C12.500 9.500 17.500 5.500 24 5.500S35.500 9.500 35.500 17v24z"/><path d="M12.5 19.500h23M10.5 41h27M24 5.500v14M24 27v14"/><path d="M15.300 23.400h6.900M25.800 23.400h6.900"/><circle class="f" cx="28.500" cy="30.500" r=".8"/><circle class="f" cx="31.500" cy="30.500" r=".8"/><circle class="f" cx="28.500" cy="34.500" r=".8"/><circle class="f" cx="31.500" cy="34.500" r=".8"/>',
  armor: '<path d="M16.500 7c2.500 3.400 12.500 3.400 15 0l7.500 4-3.200 8.500c.2 7.500-1 14.500-2.300 21.500h-19c-1.300-7-2.500-14-2.300-21.500L9 11z"/><path d="M24 9.800V41M13.300 31.500h21.400M14.500 36.200h19"/>',
  ring: '<ellipse cx="24" cy="30.500" rx="11" ry="12"/><ellipse cx="24" cy="31" rx="7.800" ry="8.800"/><path d="M24 5.500l5.500 6.500-5.500 6.500-5.500-6.500z"/><path d="M20.500 18.500h7"/>',
  health: '<path d="M24 41C13 32.500 7.500 26 7.500 18.500c0-6 4.100-10 8.900-10 3.600 0 6.400 2.300 7.600 5.500 1.200-3.200 4-5.500 7.600-5.500 4.800 0 8.900 4 8.900 10C40.500 26 35 32.500 24 41z"/>',
  attack: `<g transform="rotate(45 24 24)">${SWORD}</g>`,
  magic: '<path d="M24 4l3.500 16.500L44 24l-16.500 3.500L24 44l-3.500-16.500L4 24l16.500-3.500z"/><path d="M11.500 11.500l3.500 3.500M36.500 11.500 33 15M11.500 36.500 15 33M36.500 36.500 33 33"/>',
  coin: '<circle cx="24" cy="24" r="16"/><path d="M24 14.500l9.500 9.500-9.500 9.500-9.500-9.500z"/>',
  flask: '<path d="M19.500 5.500h9M21.500 6v9.500a13.500 13.500 0 1 0 5 0V6"/><path d="M12 30h24"/>',
  plus: '<path d="M24 11v26M11 24h26"/>',
  tri: '<path class="f" d="M24 9l17 30H7z"/>',
  arrow: '<path d="M24 41V8M12.500 19.500 24 7.500l11.500 12"/>',
  fire: '<path d="M24 5c0 8 10 13 10 24a10 10 0 0 1-20 0c0-5 3-7.500 4-12 3 2.500 5.500 0 6-12z"/>',
  ice: '<path d="M24 5v38M7.500 14.500l33 19M40.500 14.500l-33 19M20 9l4 4 4-4M20 39l4-4 4 4"/>',
  shock: '<path d="M28 4 13 27h10l-4 17 16-24H25z"/>',
  venom: '<path d="M24 5c7 11 11 17.500 11 24.500a11 11 0 0 1-22 0C13 22.500 17 16 24 5z"/><path d="M19 30a5 5 0 0 0 5 5"/>',
  light: '<circle cx="24" cy="24" r="7"/><path d="M24 4v7M24 37v7M4 24h7M37 24h7M10 10l5 5M33 33l5 5M38 10l-5 5M15 33l-5 5"/>',
  dark: '<circle cx="24" cy="24" r="16"/><path d="M24 8a16 16 0 1 0 0 32 11 11 0 1 1 0-32z"/>',
};
const glyph = (name, cls = '') => svg(P[name] || P.weapon, cls);
const arrow = (key) => `<svg class="g" viewBox="0 0 48 48" aria-hidden="true"><g transform="rotate(${DIR_OF[key] ?? 0} 24 24)">${P.arrow}</g></svg>`;
const tri = (up) => `<svg class="g ar" viewBox="0 0 48 48" aria-hidden="true"><g transform="rotate(${up ? 0 : 180} 24 24)">${P.tri}</g></svg>`;
const arrowR = () => `<svg class="g ar" style="font-size:11px" viewBox="0 0 48 48" aria-hidden="true"><path d="M6 24h34M28 12l12 12-12 12"/></svg>`;
const coin = () => glyph('coin', 'coin');
const sigil = (id) => { const e = C.data.ELEMENTS[id]; return e ? `<span style="color:${e.color}">${glyph(id)}</span>` : ''; };

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const clamp01 = (v) => Math.max(0, Math.min(1, v || 0));
const cls = (el, name, on) => { if (el && el.classList.contains(name) !== !!on) el.classList.toggle(name, !!on); };
/** Write a value into the DOM only when it changed. */
const put = (key, v, fn) => { if (S.last[key] !== v) { S.last[key] = v; fn(v); } };
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

// ───────────────────────────────────────────────────────────── spells
/** [[id, level], …] | ['id', …] | [{…}] → [{ id, level, name, sub, rune, desc, kind, elem }] */
function spellList(src) {
  return (src || []).map((s) => { const id = Array.isArray(s) ? s[0] : typeof s === 'string' ? s : s && s.id, level = Array.isArray(s) ? s[1] || 1 : (s && s.level) || 1, d = C.data.SPELLS[id]; return d ? { id, level, ...d } : null; }).filter(Boolean);
}
/** What a spell comes to at a given Magic total: [label, number text]. */
function spellWorth(sp, magic) {
  const RU = C.data.RULES;
  try {
    if (sp.kind === 'heal') return [t('spell.heals'), fmt(RU.healPower(magic, sp.level))];
    if (sp.kind === 'ward') return [t('spell.shield'), '+' + fmt(RU.wardPower(sp.level))];
    return [t('spell.damage'), fmt(RU.spellPower(magic, sp.level))];
  } catch { return ['', '']; }
}
const spellName = (sp) => `${esc(L.spell(sp).name)}<i>${ROMAN[sp.level] || sp.level}</i>`;
/** How far the strokes drawn so far go along a rune — in its own order only (a rune drawn backwards is another rune). → { ok, n, rev } */
function runeState(rune, strokes) {
  const n = strokes.length; if (!n) return { ok: true, n: 0, rev: false };
  if (rune.startsWith(strokes)) return { ok: true, n, rev: false };
  return { ok: false, n: 0, rev: false };
}
const rune = (strokes, st = null) => [...strokes].map((k, i) => `<span class="${st && st.ok && (st.rev ? i >= strokes.length - st.n : i < st.n) ? 'hit' : ''}">${arrow(k)}</span>`).join('');

// ───────────────────────────────────────────────────────────── pictures
const icons = new Map();
function ico(id) { const it = C.data.ITEM[id]; return `<span class="u-ico" data-ico="${id}">${glyph(it ? it.slot : 'weapon')}</span>`; }
function hydrate(root) {
  for (const n of root.querySelectorAll('[data-ico]')) {
    const id = n.dataset.ico, have = icons.get(id);
    if (have) { n.style.backgroundImage = `url("${have}")`; n.classList.add('img'); continue; }
    if (have === undefined && C.icons && C.icons.get) {
      icons.set(id, null);
      Promise.resolve(C.icons.get(id)).then((url) => {
        if (!url) { icons.delete(id); return; }
        icons.set(id, url);
        for (const m of R.querySelectorAll(`[data-ico="${id}"]`)) { m.style.backgroundImage = `url("${url}")`; m.classList.add('img'); }
      }).catch(() => icons.delete(id));
    }
  }
}
export function refreshIcons() { icons.clear(); if (R) hydrate(R); }

// ───────────────────────────────────────────────────────────── scaffold
function build() {
  if (!document.getElementById('ui-css')) { const l = document.createElement('link'); l.id = 'ui-css'; l.rel = 'stylesheet'; l.href = 'js/game/ui.css'; document.head.appendChild(l); }
  R = document.getElementById('ui') || document.body.appendChild(el('<div id="ui"></div>'));
  const LOZ = 'M24 3 45 24 24 45 3 24z';
  const gauge = (kind, key, name) => `<div class="u-gauge ${kind}" data-g="${kind}"><svg viewBox="0 0 48 48"><defs><clipPath id="u-clip-${kind}"><rect x="0" y="45" width="48" height="48"/></clipPath></defs>
      <path class="bg" d="${LOZ}"/><path class="fl" d="${LOZ}" clip-path="url(#u-clip-${kind})"/><path class="in" d="M24 10 38 24 24 38 10 24z"/><path class="rim" d="${LOZ}"/></svg>
      <div class="lab"><span class="kc">${key}</span><span class="t" data-t="${name}"></span></div></div>`;
  R.innerHTML = `
    <div class="u-corner"><span class="u-loz"><b class="num" data-e="cLv">1</b></span><span class="sep"></span><span class="purse">${coin()}<b class="num" data-e="cGold">0</b></span><span class="sep"></span><span class="flask" data-e="cPot" data-tt="hud.draught">${glyph('flask', 'fl')}<b class="num" data-e="cPotN">0</b></span><span class="sep" data-e="cPotSep"></span><span class="blood" data-tt="hud.life"><span data-t="hud.life"></span> <b class="num" data-e="cBlood">1</b></span><span class="pts" data-e="cPts"><span data-t="hud.toSpend"></span> <b class="num"></b></span></div>
    <div class="u-toasts" data-e="toasts"></div>
    <div class="u-tips" data-e="tips"></div>
    <div class="u-life" data-e="life"><div class="u-bar"><i class="fill" data-e="lFill"></i></div><span class="num hpn" data-e="lNum"></span><span class="pot" data-e="lPot"><span class="kc">H</span><em data-t="hud.draught"></em></span></div>
    <div class="u-badges" data-e="badges">
      <div class="bd daily" data-bd="daily"><span class="ic">${glyph('light')}</span><span class="t"><b data-t="badge.daily"></b><em data-e="bdDaily"></em></span><span class="kc">C</span></div>
      <div class="bd" data-bd="support"><span class="ic">${glyph('health')}</span><span class="t"><b data-t="badge.support"></b><em data-t="badge.support.sub"></em></span><span class="kc">P</span></div></div>
    <div class="u-duel" data-e="duel">
      <div class="u-hurt" data-e="hurt"></div>
      <div class="u-plate self" data-e="self">
        <div class="who"><span class="u-loz big"><b class="num" data-e="sLv">1</b></span><div class="t"><div class="nm" data-t="hud.pilgrim"></div><div class="sc" data-t="hud.pilgrim.sub"></div></div></div>
        <div class="u-bar"><i class="ghost" data-e="hGhost"></i><i class="fill" data-e="hFill"></i></div>
        <div class="under">${gauge('wrath', 'Q', 'hud.wrath')}<span class="num hpn" data-e="hNum"></span></div></div>
      <div class="u-plate foe" data-e="foe">
        <div class="who"><span class="u-loz big"><b class="num" data-e="fLv">1</b></span><div class="t"><div class="nm" data-e="fName"></div><div class="sc" data-e="fSub"></div></div></div>
        <div class="u-bar"><i class="ghost" data-e="fGhost"></i><i class="fill" data-e="fFill"></i></div>
        <div class="under">${gauge('mana', 'O', 'hud.magic')}</div></div>
      <div class="u-float" data-e="float"></div>
      <div class="u-cast" data-e="cast"></div>
      <div class="u-shield" data-e="shield"><svg class="sh" viewBox="0 0 48 48"><defs><clipPath id="u-clip-sh"><rect x="0" y="7" width="48" height="48"/></clipPath></defs>
          <path class="bg" d="${HEATER}"/><path class="fl" d="${HEATER}" clip-path="url(#u-clip-sh)"/><path class="eng" d="M9.5 15.500h29M24 15.500v27"/><path class="rim" d="${HEATER}"/><path class="crack" d="${CRACK}"/></svg>
        <div class="n num" data-e="shNum"></div></div>
    </div>
    <div class="u-legend" data-e="legend">
      <div class="u-move"><span class="r"><span class="kc">W</span><span class="kc">A</span><span class="kc">S</span><span class="kc">D</span><em data-t="hud.move"></em></span><span class="r"><span class="kc zh" data-k="Space" data-t="hud.space"></span><em data-e="spaceLab"></em></span></div>
      <div class="u-block"><span class="kc" data-k="U">U</span><em data-t="hud.shield"></em></div>
      <div class="u-keys"><div class="dia"><span class="kc" data-k="I">I</span><span class="kc" data-k="J">J</span><span class="mid">${glyph('attack')}</span><span class="kc" data-k="L">L</span><span class="kc" data-k="K">K</span></div><span class="cap" data-t="hud.swing"></span></div>
    </div>
    <div class="u-prompt" data-e="prompt"></div>
    <div class="u-menu" data-e="menu"></div>
    <div class="u-result" data-e="result"></div>
    <div class="u-fallen" data-e="fallen"></div>
    <div class="u-blood" data-e="bloodCard"></div>
    <div class="u-dclock" data-e="dclock"></div>
    <div class="u-daily" data-e="daily"></div>
    <div class="u-sys" data-e="sys"></div>`;
  for (const n of R.querySelectorAll('[data-e]')) E[n.dataset.e] = n;
  E.corner = R.querySelector('.u-corner'); E.cPtsN = E.cPts.querySelector('b');
  for (const n of R.querySelectorAll('.u-legend [data-k]')) E['k' + n.dataset.k] = n;
  for (const n of R.querySelectorAll('.u-gauge')) { E['g' + n.dataset.g] = n; E['gr' + n.dataset.g] = n.querySelector('clipPath rect'); }
  E.shRect = E.shield.querySelector('clipPath rect');
  E.hint = document.getElementById('hint');
  if (C.daily) R.dataset.mode = 'daily';
  relabel();
}
/** Write the scaffold's fixed texts in the current language, and forget what the HUD last wrote so that it writes it afresh. */
function relabel() {
  if (!R) return; R.dataset.lang = L.lang; R.dataset.script = L.script;
  for (const n of R.querySelectorAll('[data-t]')) n.textContent = t(n.dataset.t);
  for (const n of R.querySelectorAll('[data-tt]')) n.title = t(n.dataset.tt);
  S.last = {};
}
/** The language has been changed: everything on the screen is said again. */
function relang() { relabel(); if (Y.open) renderSys(); if (M.open) renderMenu(); if (S.daily === 'intro') showDailyIntro(); else if (S.daily === 'result') renderDailyResult(); titleDaily(); }
// A key cap is told, as it appears, which button of a controller does what its key does there (gamepad.js padCap: in play,
// in the pack, in the system menu, on a result screen); while a controller is the thing in use (#ui[data-input="pad"]),
// ui.css shows that button in the key's place. Nothing of this runs before a controller has been picked up.
const capPlace = (n) => (n.closest('.klist') ? 'game' : n.closest('.u-menu') ? 'pack' : n.closest('.u-sys') ? 'sys' : n.closest('.u-result, .u-fallen') ? 'result' : 'game');
function keycaps(root) {
  for (const n of root.classList.contains('kc') ? [root] : root.querySelectorAll('.kc')) {
    const c = padCap(n.dataset.k || n.textContent, capPlace(n)); if (!c) continue;
    n.dataset.pad = c.label; n.dataset.pb = c.shape; if (c.dir) n.dataset.pd = c.dir;
  }
}
let capsKind = null, capsWatch = null;
/** The device in use has changed (bus 'input'), or the kind of controller. */
function padMode() {
  if (!R || !pad.seen) return;
  if (!capsWatch) { capsWatch = new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) if (n.nodeType === 1) keycaps(n); }); capsWatch.observe(R, { childList: true, subtree: true }); }
  if (capsKind !== pad.kind) { capsKind = pad.kind; keycaps(R); }      // (a cap names the button as that kind of controller prints it)
  R.dataset.input = pad.active ? 'pad' : 'keys';
}

// ───────────────────────────────────────────────────────────── floating words, numbers, notices
/** One short heavy word for what just happened; a new word takes the place of the one before. */
function word(text, kind = '') {
  if (S.mute || !text) return;
  E.float.querySelectorAll('.w').forEach((o) => o.remove());
  const n = el(`<span class="w ${kind}">${esc(String(text).replace(/\s*·\s*/g, '·'))}</span>`);
  n.addEventListener('animationend', (e) => { if (e.target === n) n.remove(); }); E.float.appendChild(n);
}
/** A number over the foe (or by the pilgrim's life when it is the pilgrim who bleeds). o: { elem, crit, big, weak, hurt } */
function number(amount, o = {}) {
  if (S.mute) return;
  const e = o.elem && C.data.ELEMENTS[o.elem];
  const n = el(`<span class="n num ${o.big ? 'big' : o.crit ? 'crit' : ''} ${o.weak ? 'weak' : ''} ${o.hurt ? 'hurt' : ''}">${o.hurt ? '−' : ''}${fmt(amount)}</span>`);
  if (!o.hurt) { const k = S.slot = (S.slot + 1) % NUM_AT.length, at = o.big ? [0, -18] : NUM_AT[k]; n.style.setProperty('--dx', `${at[0] + (o.big ? 0 : Math.round((Math.random() - 0.5) * 16))}px`); n.style.setProperty('--dy', `${at[1]}px`); }   // successive numbers take different places
  if (e && !o.big && !o.crit) n.style.color = e.color;
  n.addEventListener('animationend', (ev) => { if (ev.target === n) n.remove(); }); E.float.appendChild(n);
  while (E.float.querySelectorAll('.n').length > 6) E.float.querySelector('.n').remove();
}
/** A notice. Walking, it sits under the corner mark; in a fight it sits low on the left, clear of the foe, the word and the numbers. */
function toast(text, sub = '') {
  const low = C.hud.mode === 'duel', box = low ? E.tips : E.toasts;
  const n = el(`<div class="u-toast"><b>${esc(text)}</b>${sub ? `<em>${esc(sub)}</em>` : ''}</div>`);
  n.addEventListener('animationend', () => n.remove()); box.appendChild(n);
  while (box.children.length > 3) box.firstElementChild.remove();
}
function light(key, ms = 190) { const n = E['k' + key]; if (!n) return; n.classList.add('lit'); clearTimeout(S.lit[key]); S.lit[key] = setTimeout(() => n.classList.remove('lit'), ms); }
const again = (n, c) => { n.classList.remove(c); void n.offsetWidth; n.classList.add(c); };
/** The red at the edge of the view when the pilgrim is wounded: 'soft' (what got through a block), 'hard' (guard broken), or plain. */
function flashHurt(how = '') { if (S.mute) return; cls(E.hurt, 'soft', how === 'soft'); cls(E.hurt, 'hard', how === 'hard'); again(E.hurt, 'go'); again(E.self, 'struck'); }

function bind() {
  const { bus, game, data } = C;
  bus.on('swing', (e) => { const d = String(e.dir || ''); light(KEY_OF[d.toLowerCase()] || KEY_OF[d.toUpperCase()] || ''); });
  // the share card's picture: the foe come close, on guard, the whole of it in the place — without the pilgrim's own arm (a parry's
  // frame was tried: blades, sparks and shake hide the foe more often than they show it)
  bus.on('engage', () => { E.float.innerHTML = '';
    if (!C.daily || !C.snap) return; S.dShot = null;
    const near = (n) => { if (C.hud.mode !== 'duel' || S.dShot) return; const d = C.daily.duel; if (n >= 12 || (d && d.distTo() < 5)) C.snap((cv) => { S.dShot = grabShot(cv); }, { bare: true }); else setTimeout(() => near(n + 1), 300); };
    setTimeout(() => near(0), 900); });
  // one word each, nothing explained: the foe's own motion is the tell
  bus.on('parry', (e) => (e.grade === 'great' || e.perfect ? word(t('word.great'), 'gold strong') : word(t('word.parry'), 'gold')));
  bus.on('block', (e) => (e.broken ? word(t('word.shieldBreak'), 'warn strong') : word(t('word.block'), 'steel')));
  bus.on('dodge', () => word(t('word.dodge'), ''));
  bus.on('break', () => { if (T - S.wrathAt > 1.2) word(t('word.break'), 'gold big'); });   // (the strike of wrath opens the guard too: its own word stands for both)
  bus.on('super', () => { S.wrathAt = T; word(t('word.wrath'), 'gold big'); });
  bus.on('deny', () => { if (E.gwrath) again(E.gwrath, 'deny'); });                 // Q before its measure is full: the gauge shakes its head
  bus.on('wrath-ready', () => { if (E.gwrath) again(E.gwrath, 'ready'); });
  bus.on('cast', (e) => { const sp = spellList([e.spell])[0] || (e.name ? e : null); if (sp) word(sp.id ? L.spell(sp).name : L.bridge(sp.name), 'gold'); });
  bus.on('hit', (e) => { number(e.amount || 0, { elem: e.elem, crit: !!e.crit, big: !!e.combo }); if (e.combo && e.combo.name) word(L.combo(e.combo), 'gold strong'); });   // a pattern's last blow is named
  bus.on('scratch', (e) => number(e.amount || 0, { weak: true }));
  bus.on('hurt', (e) => { number(e.amount || 0, { hurt: true }); flashHurt(e.blocked ? 'soft' : e.guardBroken ? 'hard' : ''); });
  bus.on('perk', (e) => word(e && e.en ? L.said(e) : L.perkName(e), 'gold strong'));                       // something worn has done what it does (said in one word, like everything else)
  bus.on('icons-ready', () => refreshIcons());
  bus.on('input', () => padMode());                                                        // a controller taken up or put down: the key caps follow
  bus.on('toast', (e) => toast(L.bridge(e.text), L.bridge(e.sub)));                        // (the fight and the treasure still compose their notices in Chinese: lang.js knows them by it)
  bus.on('victory', (e) => showVictory(e));
  bus.on('defeat', (e) => showFallen(e));
  bus.on('blood', (e) => { S.pending.length = 0; showBlood(e); });
  game.on('mastery', (id) => S.pending.push({ t: T, text: t('toast.mastered', { name: data.ITEM[id] ? L.item(data.ITEM[id]).name : id }), sub: t('toast.points', { n: data.RULES.pointsPerMastery }) }));
  game.on('level', (lv) => S.pending.push({ t: T, text: t('toast.level', { n: lv }), sub: t('toast.points', { n: data.RULES.pointsPerLevel }) }));
  game.on('change', () => { dirty = true; });
  L.on(() => relang());

  // keys: taken in the capture phase so that an open pack or result screen keeps them from the walk.
  // Browser shortcuts (anything with ⌘ / Ctrl / Alt) are left alone, and only the keys we use are kept from the page.
  const OURS = /^(Tab|Escape|Enter|NumpadEnter|Space|Backspace|Delete|Arrow(Up|Down|Left|Right))$/;
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tg = e.target;
    if (tg && tg.tagName === 'INPUT' && tg.matches('[data-code]')) {      // a word being typed: every key is the box's (Enter redeems it, Esc leaves the box)
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); if (!e.repeat) supportRedeem(); } else if (e.code === 'Escape') { e.preventDefault(); tg.blur(); }
      e.stopImmediatePropagation(); return;
    }
    if (S.daily === 'result') {
      if (e.code === 'Escape') { if (!e.repeat) dailyAct('leave'); } else if (!e.repeat || /Arrow|Key[WASD]/.test(e.code)) navKey(E.daily, e.code);
      if (OURS.test(e.code) || /Key[WASD]/.test(e.code)) e.preventDefault(); e.stopImmediatePropagation(); return;
    }
    if (S.daily === 'intro' && (e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) { e.preventDefault(); dispatchEvent(new PointerEvent('pointerdown')); return; }      // (Enter, as a click: the day begins)
    if (S.result || S.fallen) {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { e.preventDefault(); if (!e.repeat) { const n = S.result && navCur(E.result); if (n && n.matches('[data-share]') && S.result.done) shareWin(); else dismiss(); } } else if (e.code === 'KeyR' && S.fallen && !e.repeat) dismiss(true); else if (S.result && S.result.share && /Arrow(Up|Down|Left|Right)|Key[WASD]/.test(e.code)) { e.preventDefault(); navKey(E.result, e.code); } else if (e.code === 'Tab') e.preventDefault();
      e.stopImmediatePropagation(); return;
    }
    if (Y.open) { if (OURS.test(e.code)) e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat || /Arrow|Key[WASD]/.test(e.code)) sysKey(e.code); return; }
    if (M.open) { if (OURS.test(e.code)) e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat || /Arrow|Key[WASD]/.test(e.code)) menuKey(e.code); return; }
    if ((e.code === 'KeyC' || e.code === 'KeyP') && !e.repeat && !C.daily && C.hud.mode === 'explore' && C.canOpenMenu() && C.canSys && C.canSys()) { e.preventDefault(); e.stopImmediatePropagation(); openSys(e.code === 'KeyC' ? 'dailyhub' : 'support'); return; }      // (the two badges at the top left)
    if (e.code === 'Escape' && !e.repeat && C.canSys && C.canSys()) { e.preventDefault(); e.stopImmediatePropagation(); openSys(); return; }
    if (e.code === 'Tab') { e.preventDefault(); if (C.canOpenMenu()) { e.stopImmediatePropagation(); openMenu(); } return; }
    if (C.hud.mode === 'duel' || C.hud.mode === 'explore') { if (e.code === 'KeyU') light('U', 260); else if (e.code === 'Space') light('Space', 260); }
  }, true);
  addEventListener('keyup', (e) => { if (Y.open || M.open || S.result || S.fallen || S.daily === 'result') e.stopImmediatePropagation(); }, true);
  // the pointer let go while walking or fighting (Esc does that before the page ever sees the key; so does leaving the window): the game waits
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement) { Y.locked = true; return; }
    const was = Y.locked; Y.locked = false;
    if (was && !Y.open && !M.open && !S.result && !S.fallen && !S.daily && C.canSys && C.canSys() && (C.hud.mode === 'explore' || C.hud.mode === 'duel')) openSys();
  });
  E.sys.addEventListener('click', (e) => {
    const at = (sel) => e.target.closest(sel); let n;
    if ((n = at('[data-dh]'))) { location.href = site() + '?daily'; return; }
    if ((n = at('[data-day]'))) { location.href = site() + '?daily=' + n.dataset.day; return; }      // (a past day: played again, as it was)
    if ((n = at('[data-sup]'))) { const w = n.dataset.sup; if (w === 'open') openUrl(n.dataset.url); else if (w === 'redeem') supportRedeem(); else shareGame(w); return; }
    if ((n = at('[data-supr]'))) { const j = +n.dataset.supr; if (j !== Y.j) { Y.j = j; for (const r of E.sys.querySelectorAll('[data-supr]')) cls(r, 'on', +r.dataset.supr === j); } return; }      // (no redraw: a word half typed stays)
    if ((n = at('[data-sys]'))) { Y.i = +n.dataset.sys; sysAct(); }
    else if ((n = at('[data-adj]'))) { Y.j = +n.closest('[data-set]').dataset.set; sysAdjust(+n.dataset.adj); }
    else if ((n = at('[data-opt]'))) { Y.j = +n.closest('[data-set]').dataset.set; const d = SETTINGS[Y.j], v = d.opts[+n.dataset.opt][0]; if (d.k === 'lang') L.choose(v); else C.settings.set(d.k, v); renderSys(); }
    else if ((n = at('[data-bar]'))) { Y.j = +n.closest('[data-set]').dataset.set; const d = SETTINGS[Y.j], r = n.getBoundingClientRect(), f = clamp01((e.clientX - r.left) / Math.max(1, r.width)); C.settings.set(d.k, +(Math.round((d.min + f * (d.max - d.min)) / d.step) * d.step).toFixed(3)); renderSys(); }
    else if ((n = at('[data-set]'))) { Y.j = +n.dataset.set; if (SETTINGS[Y.j].act) sysAdjust(1); else renderSys(); }
    else if (at('[data-back]')) { if (Y.page === 'main') closeSys(true); else { Y.page = 'main'; renderSys(); } }
  });

  E.menu.addEventListener('click', (e) => {
    const at = (sel) => e.target.closest(sel);
    let n;
    if ((n = at('[data-tab]'))) setLeaf(n.dataset.tab);
    else if ((n = at('[data-slot]'))) setSlot(+n.dataset.slot);
    else if ((n = at('[data-act]'))) (n.dataset.act === 'sell' ? sell() : act());
    else if ((n = at('[data-row]'))) { M.sel[M.leaf][M.slot] = +n.dataset.row; renderMenu(); }
    else if ((n = at('[data-plus]'))) { M.stat = +n.dataset.plus; act(); }
    else if (at('[data-respec]')) respec();
    else if ((n = at('[data-stat]'))) { M.stat = +n.dataset.stat; renderMenu(); }
    else if ((n = at('[data-road]'))) { const i = +n.dataset.road; if (i !== M.road) { M.road = i; M.arm = null; renderMenu(); } else roadAct(); }
    else if (at('.close')) closeMenu();
  });
  E.menu.addEventListener('dblclick', (e) => { if (e.target.closest('[data-row]')) act(); });
  E.sys.addEventListener('input', (e) => { if (e.target.matches && e.target.matches('[data-code]')) Y.code = e.target.value; });
  E.daily.addEventListener('click', (e) => { const n = e.target.closest('[data-d]'); if (n) dailyAct(n.dataset.d); });
  for (const root of [E.daily, E.sys, E.result]) root.addEventListener('mouseover', (e) => { const n = e.target.closest && e.target.closest('[data-nav]'); if (n && root.contains(n)) navSet(root, n); });
  E.prompt.addEventListener('click', () => { for (const ty of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(ty, { code: 'KeyE', key: 'e', bubbles: true, cancelable: true })); });      // (a phone: the prompt is the button)
  E.badges.addEventListener('click', (e) => { const b = e.target.closest('[data-bd]'); if (b && C.canOpenMenu()) openSys(b.dataset.bd === 'daily' ? 'dailyhub' : 'support'); });
  E.result.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-share]')) return shareWin(); dismiss(); }); E.fallen.addEventListener('click', (e) => dismiss(!!(e.target.closest && e.target.closest('[data-again]'))));
}

// ───────────────────────────────────────────────────────────── every frame: mirror `hud`
function bar(key, frac, dt, fill, ghost, reset) {
  const st = S.bars[key] || (S.bars[key] = { v: frac, g: frac, hold: 0 });
  if (reset) { st.v = st.g = frac; st.hold = 0; }
  if (frac < st.v - 1e-4) st.hold = 0.42;
  st.v = frac;
  if (st.g > st.v) { st.hold -= dt; if (st.hold <= 0) st.g = Math.max(st.v, st.g - dt * 0.75); } else st.g = st.v;
  put(key + 'f', Math.round(st.v * 1000), (v) => { fill.style.width = v / 10 + '%'; });
  if (ghost) put(key + 'g', Math.round(st.g * 1000), (v) => { ghost.style.width = v / 10 + '%'; });
}
function syncHud(dt) {
  const H = C.hud, g = C.game, over = M.open || S.result || S.fallen, duel = H.mode === 'duel' && !S.fallen && !S.result;
  cls(E.duel, 'on', duel); cls(R, 'duel', duel);
  // walking about
  const walk = !over && H.mode === 'explore' && (TEST ? true : C.canOpenMenu());
  cls(E.corner, 'on', walk);
  cls(E.badges, 'on', walk && !C.daily && !TEST);
  if (walk && !C.daily && !TEST) { const [bt, done] = badgeDaily(); put('bdD', bt, (v) => { E.bdDaily.textContent = v; }); cls(E.badges.querySelector('.daily'), 'done', done); }
  put('cLv', g.level, (v) => { E.cLv.textContent = v; });
  put('cGold', g.gold, (v) => { E.cGold.textContent = fmt(v); });
  put('cBlood', g.blood || 1, (v) => { if (E.cBlood) E.cBlood.textContent = v; });
  put('cPts', g.points, (v) => { cls(E.cPts, 'on', v > 0); E.cPtsN.textContent = v; });
  // what the pilgrim carries against the road: draughts; and, while walking wounded, their life (whole, it is not shown)
  const pots = H.potions ?? g.potions ?? 0, me = H.player, hurt = walk && me && me.hpMax > 0 && me.hp < me.hpMax - 0.5;
  put('cPot', pots, (v) => { cls(E.cPot, 'on', v > 0); cls(E.cPotSep, 'on', v > 0); E.cPotN.textContent = v; });
  cls(E.life, 'on', !!hurt);
  if (hurt) {
    const f = clamp01(me.hp / me.hpMax);
    put('lFill', Math.round(f * 500), (q) => { E.lFill.style.width = (q / 5).toFixed(1) + '%'; }); put('lNum', `${Math.ceil(me.hp)}/${me.hpMax}`, () => { E.lNum.innerHTML = `${fmt(Math.max(0, Math.ceil(me.hp)))}<s> / ${fmt(me.hpMax)}</s>`; });
    cls(E.lPot, 'on', pots > 0); cls(E.life, 'low', f < 0.3);
  }
  const pr = !over && H.prompt ? `${H.prompt.key || ''}|${H.prompt.text || ''}` : '';
  put('prompt', pr, (v) => { cls(E.prompt, 'on', !!v); if (v) E.prompt.innerHTML = `${H.prompt.key ? `<span class="kc">${esc(H.prompt.key)}</span>` : ''}<span>${esc(L.said(H.prompt))}</span>`; });
  // queued notices: shown after a beat, unless a result screen (which lists them itself) has opened meanwhile
  if (S.pending.length && (S.result || S.fallen)) S.pending.length = 0;
  while (S.pending.length && T - S.pending[0].t > 0.5) { const p = S.pending.shift(); toast(p.text, p.sub); }
  // the legend of the keys: there while walking, and for the first seconds of a fight; then the view is left clean
  const foe = (H.enemy && H.enemy.name) || null, fresh = duel && (S.lastMode !== 'duel' || (foe && foe !== S.lastEnemy));   // (a fallen foe leaves `hud.enemy` empty: that is not a new fight)
  if (fresh) S.duelAt = T;
  const into = TEST && TEST.mock ? (TEST.frozen ? TEST.at : TEST.t) : T - S.duelAt;
  cls(E.legend, 'on', !(C.settings && C.settings.get('legend') === false) && ((walk && !(E.hint && E.hint.classList.contains('show'))) || (duel && into < LEGEND_FOR)));   // (the page's own walking hint goes first)
  put('space', duel ? t('hud.dodge') : t('hud.leap'), (v) => { E.spaceLab.textContent = v; });                                  // the same key leaps on a walk and slips a blow in a fight
  S.lastMode = H.mode; if (foe || !duel) S.lastEnemy = foe;
  if (!duel) return;

  const en = H.enemy, pl = H.player, cast = pl.casting;
  // the foe, top-right: its name, its level, its life
  if (en) {
    const fo = L.foe(en); put('fName', fo.name, (v) => { E.fName.textContent = v || ''; }); put('fSub', fo.sub, (v) => { E.fSub.textContent = v || ''; }); put('fLv', en.level, (v) => { E.fLv.textContent = v ?? ''; });
    bar('foe', clamp01(en.hp / (en.hpMax || 1)), dt, E.fFill, E.fGhost, fresh);
  }
  // the pilgrim, top-left
  put('sLv', g.level, (v) => { E.sLv.textContent = v; });
  const hf = clamp01(pl.hp / (pl.hpMax || 1));
  bar('hp', hf, dt, E.hFill, E.hGhost, fresh);
  put('hNum', `${Math.ceil(pl.hp)}/${pl.hpMax}`, () => { E.hNum.innerHTML = `${fmt(Math.max(0, Math.ceil(pl.hp)))}<s> / ${fmt(pl.hpMax)}</s>`; });
  cls(E.self, 'low', hf > 0 && hf < 0.3);
  for (const [k, v] of [['wrath', pl.super], ['mana', pl.magic]]) {
    const f = clamp01(v);
    put('g' + k, Math.round(f * 200), (q) => { E['gr' + k].setAttribute('y', (45 - 42 * q / 200).toFixed(2)); cls(E['g' + k], 'full', q >= 200); });
  }
  // the shield, bottom-centre
  const sf = pl.shieldBroken ? 0 : clamp01(pl.shield / (pl.shieldMax || 1));
  put('shF', Math.round(sf * 200), (q) => { E.shRect.setAttribute('y', (43 - 36 * q / 200).toFixed(2)); });
  put('shNum', `${pl.shieldBroken ? 'x' : Math.ceil(pl.shield)}/${pl.shieldMax}`, () => { E.shNum.innerHTML = pl.shieldBroken ? t('hud.shieldBroken') : `${fmt(Math.max(0, Math.ceil(pl.shield)))}<s> / ${fmt(pl.shieldMax)}</s>`; });
  cls(E.shield, 'broken', pl.shieldBroken); cls(E.shield, 'up', !!pl.blocking && !pl.shieldBroken);
  // casting: the runes the ring carries, and the strokes drawn so far
  cls(E.cast, 'on', !!cast);
  if (cast) put('cast', `${cast.strokes || ''}|${JSON.stringify(cast.spells || '')}`, () => {
    const strokes = cast.strokes || '', list = spellList(cast.spells && cast.spells.length ? cast.spells : g.spells);
    E.cast.innerHTML = list.map((s) => { const st = runeState(s.rune, strokes); return `<div class="sp ${st.ok ? '' : 'off'}"><b>${spellName(s)}</b><span class="rune">${rune(s.rune, st)}</span></div>`; }).join('');
  });
}

// ───────────────────────────────────────────────────────────── the pack
function openMenu(leaf) { if (M.open || Y.open) return; M.open = true; if (leaf) M.leaf = leaf; focusWorn(); C.onMenu(true); renderMenu(); cls(E.menu, 'on', true); }
function closeMenu() { if (!M.open) return; M.open = false; cls(E.menu, 'on', false); C.onMenu(false); }
function setLeaf(l) { if (M.leaf !== l) { M.leaf = l; M.arm = null; focusWorn(); renderMenu(); } }
function setSlot(i) { M.slot = (i + 5) % 5; focusWorn(); renderMenu(); }
/** On the gear leaf a slot opens on the piece worn in it: the pack, the leaf or a slot chosen, the list lands on what is worn. */
function focusWorn() { if (M.leaf !== 'gear') return; const i = rows().findIndex((r) => r.equipped); if (i >= 0) M.sel.gear[M.slot] = i; }
function rows() { const all = C.game.list(C.data.SLOTS[M.slot]); return M.leaf === 'gear' ? all.filter((r) => r.owned) : all; }
function current() { const r = rows(), i = Math.max(0, Math.min(r.length - 1, M.sel[M.leaf][M.slot])); M.sel[M.leaf][M.slot] = i; return r[i] || null; }
function note(text) { const n = E.menu.querySelector('.u-note'); if (!n) return; n.textContent = text; n.classList.remove('go'); void n.offsetWidth; n.classList.add('go'); }
function menuKey(k) {
  const stats = M.leaf === 'stats', road = M.leaf === 'road';
  if (k === 'Tab' || k === 'Escape') return closeMenu();
  if (k === 'KeyQ' || k === 'KeyE') { const i = LEAVES.findIndex((l) => l[0] === M.leaf); return setLeaf(LEAVES[(i + (k === 'KeyE' ? 1 : LEAVES.length - 1)) % LEAVES.length][0]); }
  if (/^(Digit|Numpad)[1-5]$/.test(k)) { const i = +k.slice(-1) - 1; if (road) return; if (stats) { if (i < 4) { M.stat = i; renderMenu(); } } else setSlot(i); return; }
  const dy = k === 'ArrowUp' || k === 'KeyW' ? -1 : k === 'ArrowDown' || k === 'KeyS' ? 1 : 0, dx = k === 'ArrowLeft' || k === 'KeyA' ? -1 : k === 'ArrowRight' || k === 'KeyD' ? 1 : 0;
  if (dy) { if (road) { M.road = (M.road + dy + ROAD_ACTS.length) % ROAD_ACTS.length; M.arm = null; } else if (stats) M.stat = (M.stat + dy + 4) % 4; else { const n = rows().length; if (n) M.sel[M.leaf][M.slot] = (M.sel[M.leaf][M.slot] + dy + n) % n; } return renderMenu(); }
  if (dx) { if (road) return; if (stats) { if (dx > 0) act(); } else setSlot(M.slot + dx); return; }
  if (k === 'Enter' || k === 'NumpadEnter' || k === 'Space') return act();
  if (k === 'KeyX' || k === 'Backspace' || k === 'Delete') return sell();
}
/** What Enter does to an item right now: { kind: 'buy' | 'equip' | 'worn', ok, why } */
function verdict(r) {
  if (!r) return { kind: 'none', ok: false };
  if (!r.owned) { const c = C.game.canBuy(r.item.id); return { kind: 'buy', ok: c.ok, why: c.why }; }
  if (r.equipped) return { kind: 'worn', ok: false };
  return { kind: 'equip', ok: true };
}
function act() {
  const g = C.game;
  if (M.leaf === 'road') return roadAct();
  if (M.leaf === 'stats') { const s = C.data.STATS[M.stat], r = g.allocate(s); renderMenu(); dirty = false; note(r.ok ? t('note.stat', { name: L.stat(s) }) : L.sentence(L.bridge(r.why))); return; }
  const r = current(), v = verdict(r); if (!r) return;
  let msg = '';
  const nm = L.item(r.item).name;
  if (v.kind === 'buy') { const q = g.buy(r.item.id); msg = q.ok ? t('note.bought', { name: nm }) : L.sentence(L.bridge(q.why)); } else if (v.kind === 'equip') { g.equip(r.item.id); msg = t('note.equipped', { name: nm }); } else if (v.kind === 'worn') msg = t('note.worn');
  renderMenu(); dirty = false; note(msg);   // (the profile's own change event would redraw once more and drop the note)
}
function sell() {
  if (M.leaf === 'stats' || M.leaf === 'road') return;
  const r = current(); if (!r || !r.owned) return;
  const c = C.game.canSell(r.item.id); if (!c.ok) { note(L.sentence(L.bridge(c.why))); return; }
  const price = C.game.sellPrice(r.item.id); C.game.sell(r.item.id); renderMenu(); dirty = false; note(t('note.sold', { name: L.item(r.item).name, n: fmt(price) }));
}

function renderMenu() {
  if (!M.open) return;
  const g = C.game, keep = E.menu.querySelector('.u-list') ? E.menu.querySelector('.u-list').scrollTop : 0, stats = M.leaf === 'stats', road = M.leaf === 'road';
  const tabs = LEAVES.map(([id, key]) => `<span class="tab ${M.leaf === id ? 'on' : ''}" data-tab="${id}">${t(key)}${id === 'stats' && g.points > 0 ? '<i class="dot"></i>' : ''}</span>`).join('');
  const k = (key, text) => `<span><span class="kc">${key}</span>${text}</span>`;
  const foot = road ? k('W', '') + k('S', t('foot.choose')) + k('Enter', t('foot.confirm')) + k('Q', '') + k('E', t('foot.page')) : stats ? k('W', '') + k('S', t('foot.choose')) + k('Enter', t('foot.point')) + k('Q', '') + k('E', t('foot.page')) : k('W', '') + k('S', t('foot.choose')) + k('A', '') + k('D', t('foot.slot')) + k('Enter', t('foot.confirm')) + k('X', t('foot.sell')) + k('Q', '') + k('E', t('foot.page'));
  E.menu.innerHTML = `<div class="u-sheet">
    <div class="u-head"><div class="ttl"><b>${t('pack.title')}</b><span class="sc">${t('pack.title.sub')}</span></div>
      <div class="u-tabs"><span class="kc">Q</span>${tabs}<span class="kc">E</span></div>
      <div class="purse"><span class="u-loz"><b class="num">${g.level}</b></span><span class="sep"></span>${coin()}<b class="num">${fmt(g.gold)}</b></div><div class="close hx">${t('foot.close')}</div></div>
    ${road ? roadBody() : stats ? statsBody() : gearBody()}
    <div class="u-foot"><div class="ks">${foot}</div><div class="close"><span class="kc">Tab</span>${t('foot.close')}</div></div>
    <div class="u-note"></div></div>`;
  hydrate(E.menu);
  const list = E.menu.querySelector('.u-list'); if (list) { list.scrollTop = keep; const on = list.querySelector('.u-row.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); }
  { const ra = E.menu.querySelector('.u-attr.ract.on'); if (ra && ra.scrollIntoView) ra.scrollIntoView({ block: 'nearest' }); }      // (the road's acts: the chosen one in view on a short window)
}
function gearBody() {
  const g = C.game, D = C.data, list = rows(), cur = current(), slot = D.SLOTS[M.slot];
  const slots = D.SLOTS.map((s, i) => { const it = g.equipped(s); return `<div class="u-slot ${i === M.slot ? 'on' : ''}" data-slot="${i}">${glyph(s)}<div><div class="sl">${L.slot(s)}</div><div class="it">${it ? esc(L.item(it).name) : '—'}</div></div><span class="n num">${i + 1}</span></div>`; }).join('');
  const body = list.length ? list.map((r, i) => {
    const it = r.item, li = L.item(it), st = r.equipped ? `<span class="worn">${t('pack.worn')}</span>` : '';
    const right = r.owned ? `${st}${r.mastered ? `<span class="mast">${t('pack.mastered')}</span>` : ''}` : `<span class="price num ${r.affordable ? '' : 'no'}">${coin()}${fmt(it.price)}</span>`;
    return `<div class="u-row ${i === M.sel[M.leaf][M.slot] ? 'on' : ''} ${r.equipped ? 'worn' : ''} ${!r.owned && !r.affordable ? 'lack' : ''}" data-row="${i}">${ico(it.id)}
      <div><div class="nm">${esc(li.name)}${it.perk ? `<i class="pk" title="${esc(t('pack.perkMark'))}"></i>` : ''}</div><div class="sc">${esc(li.sub)}</div>${r.owned && !r.mastered ? `<div class="xp"><i style="width:${(r.frac * 100).toFixed(1)}%"></i></div>` : ''}</div><div class="st">${right}</div></div>`;
  }).join('') : `<div class="none">${t('pack.empty')}</div>`;
  const all = g.list(slot), cap = `<div class="u-cap"><span>${M.leaf === 'shop' ? t('pack.cap.shop') : t('pack.cap.own')} · ${L.slotMany(slot)}</span><span class="sc">${t('slots.' + slot)}</span><span class="cnt"><b class="num">${all.filter((r) => r.owned).length}</b> / <b class="num">${all.length}</b></span></div>`;
  return `<div class="u-body"><div class="u-slots">${slots}</div><div class="u-mid2">${cap}<div class="u-list">${body}</div></div><div class="u-detail">${cur ? detail(cur) : ''}</div></div>`;
}
function detail(r) {
  const g = C.game, D = C.data, it = r.item, li = L.item(it), worn = g.equipped(it.slot), v = verdict(r);
  // attributes are counted in points: what the item adds, and what the total (own + gear) would become
  const stats = D.STATS.filter((s) => (it.bonus && it.bonus[s]) || (worn && worn.bonus && worn.bonus[s]));
  let lines = stats.map((s) => {
    const b = (it.bonus && it.bonus[s]) || 0, now = g.total(s), w = g.totalWith(s, it.id), d = w - now;
    const cmp = d === 0 ? `<i>${t('detail.total')}</i><b class="num">${fmt(now)}</b>` : `<i>${t('detail.total')}</i><b class="num">${fmt(now)}</b>${arrowR()}<b class="num ${d > 0 ? 'up' : 'dn'}">${fmt(w)}</b><span class="dl ${d > 0 ? 'up' : 'dn'}">${tri(d > 0)}<b class="num">${fmt(Math.abs(d))}</b></span>`;
    return `<span class="k">${glyph(s)}${L.stat(s)}</span><span class="v num">${b ? '+' + fmt(b) : '—'}</span><span class="d">${cmp}</span>`;
  }).join('');
  if (it.elem) { const e = D.ELEMENTS[it.elem.type] || { name: it.elem.type, color: '#d8c597' }; lines += `<span class="k">${sigil(it.elem.type)}${t('detail.enchant')}</span><span class="el"><b class="num">+${fmt(it.elem.power)}</b><span style="color:${e.color}">${L.element(it.elem.type)}</span><i>${t('detail.enchant.note')}</i></span>`; }
  if (it.perk && it.perk.text) lines += `<span class="k perk">${glyph('magic')}${t('detail.perk')}</span><span class="el perk"><i>${esc(li.perk)}</i></span>`;
  { const ks = keywords(it); if (ks.length) lines += `<span class="k perk"></span><span class="el perk kw">${ks.map((k) => `<i>${esc(t('kw.' + k))}</i>`).join('')}</span>`; }      // (the rules its effect is written in: one line each)
  if (it.ward) { const id = it.ward.type || it.ward, e = D.ELEMENTS[id] || { name: id, color: '#d8c597' }; lines += `<span class="k">${sigil(id)}${t('detail.ward')}</span><span class="el"><span style="color:${e.color}">${L.element(id)}</span><i>${t('detail.ward.note')}</i></span>`; }
  const magicW = g.totalWith('magic', it.id);
  const spells = it.spells ? `<div class="u-rule"></div><div class="u-spells">${spellList(it.spells).map((s) => { const [lab, val] = spellWorth(s, magicW); return `<div class="u-spell"><b>${spellName(s)}</b><span class="rune">${rune(s.rune)}</span><span class="ds">${esc(L.spell(s).desc)}</span><span class="wo">${lab}<b class="num">${val}</b></span></div>`; }).join('')}</div>` : '';
  const xp = r.mastered ? '' : r.owned ? `<div class="u-xp"><span>${t('detail.mastery')}</span><div class="u-bar thin gold plain"><i class="fill" style="width:${(r.frac * 100).toFixed(1)}%"></i></div><span class="num">${fmt(r.xp)} / ${fmt(it.xp)}</span></div>`
    : `<div class="u-xp"><span>${t('detail.toMaster')}</span><span></span><span class="num">${fmt(it.xp)}</span></div>`;
  const seal = r.mastered ? `<span class="u-seal seal">${t('pack.mastered')}</span>` : r.equipped ? `<span class="u-seal worn seal">${t('pack.worn')}</span>` : '';
  const kc = '<span class="kc">Enter</span>';
  let acts = v.kind === 'buy' ? `<span class="u-btn ${v.ok ? '' : 'off'}" data-act="go">${kc}${t('detail.buy')}</span>${v.ok ? '' : `<span class="why">${esc(L.sentence(L.bridge(v.why)))}</span>`}<span class="cost">${t('detail.price')}${coin()}<span class="num">${fmt(it.price)}</span></span>`
    : v.kind === 'equip' ? `<span class="u-btn" data-act="go">${kc}${t('detail.equip')}</span>` : `<span class="u-btn off" data-act="go">${kc}${t('detail.isWorn')}</span>`;
  let fine = '';
  if (r.owned && it.price > 0) {
    const can = g.canSell(it.id);
    if (can.ok) acts += `<span class="u-btn second" data-act="sell"><span class="kc">X</span>${t('detail.sell')}</span><span class="cost">${t('detail.sellsFor')}${coin()}<span class="num">${fmt(g.sellPrice(it.id))}</span></span>`;
    fine = `<div class="u-fine">${r.mastered ? t('detail.fine.mastered') : t('detail.fine.unmastered')}${can.ok ? '' : (L.lang === 'zh' ? '' : ' ') + t('detail.fine.but', { n: fmt(g.sellPrice(it.id)), why: esc(L.bridge(can.why)) })}</div>`;
  }
  const pips = Array.from({ length: 6 }, (_, i) => `<i class="${i <= (it.tier || 0) ? 'on' : ''}"></i>`).join('');
  return `<div class="u-pic"><span class="c"></span><svg class="cart" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path d="M100 6 194 100 100 194 6 100z"/><path d="M100 22 178 100 100 178 22 100z"/><path d="M100 0v12M100 188v12M0 100h12M188 100h12"/></svg>${ico(it.id)}<div class="pips">${pips}</div>${seal}</div>
    <h3>${esc(li.name)}</h3><div class="sc sub">${esc(li.sub)}</div><p class="desc">${esc(li.desc)}</p>
    <div class="u-rule"></div><div class="u-lines">${lines}</div>${spells}<div class="u-rule"></div>${xp}
    <div class="u-acts">${acts}</div>${fine}`;
}
/** The rules an item's effect is written in, by the words of its (Chinese) text: what a cut is, critical hits, 易伤, 蓄势. */
function keywords(it) {
  const tx = (it.perk && it.perk.text) || '', ks = [];
  if (tx.includes('砍中的伤害')) ks.push('cut');
  if (it.crits || tx.includes('暴击')) ks.push('crit');
  if (tx.includes('易伤')) ks.push('vuln');
  if (tx.includes('蓄')) ks.push('store');
  return ks;
}
/** 洗点: every point spent on the attributes comes back, to be spent again — on a second press, within four seconds of the first. */
function respec() {
  const g = C.game, now = performance.now();
  if (!M.respecAt || now - M.respecAt > 4000) { M.respecAt = now; renderMenu(); note(t('note.respec.confirm')); return; }
  M.respecAt = 0; const n = g.respec(); renderMenu(); note(n ? t('note.respec', { n }) : t('note.respec.none'));
}
/** The attribute leaf reads like a ledger: own + gear = total, and what the total comes to in a fight. */
function statsBody() {
  const g = C.game, D = C.data, RU = D.RULES, lp = g.levelProgress(), max = g.level >= RU.maxLevel, wins = Object.values(g.p.wins || {}).reduce((a, b) => a + b, 0), se = g.strikeElem;
  const comes = {
    health: () => [fmt(g.maxHealth), t('stats.comes.health')],
    attack: () => [`${fmt(g.attack)}${se ? `<small style="color:${(D.ELEMENTS[se.type] || {}).color || 'inherit'}">+${fmt(se.power)} ${D.ELEMENTS[se.type] ? L.element(se.type) : ''}</small>` : ''}`, t('stats.comes.attack')],
    shield: () => [fmt(g.shieldPoints), t('stats.comes.shield')],
    magic: () => [`${(+RU.magicRecharge(g.magic)).toFixed(0)}<small>${t('stats.sec')}</small>`, t('stats.comes.magic')],
  };
  const attrs = D.STATS.map((s, i) => {
    let de = ['', '']; try { de = comes[s](); } catch { /* a rule is missing: leave the cell empty */ }
    return `<div class="u-attr ${i === M.stat ? 'on' : ''}" data-stat="${i}">${glyph(s)}
      <div><div class="nm">${L.stat(s)}<span class="sc">${t('stat.en.' + s)}</span></div><div class="hp">${esc(L.statHelp(s))}</div></div>
      <div class="lg"><b class="num own" data-l="${t('stats.own')}">${fmt(g.own(s))}</b><i>+</i><b class="num" data-l="${t('stats.gear')}">${fmt(g.gear(s))}</b><i>=</i><b class="num tot" data-l="">${fmt(g.total(s))}</b></div>
      <div class="de"><b class="num">${de[0]}</b><i>${de[1]}</i></div>
      <div class="u-plus ${g.points > 0 ? '' : 'off'}" data-plus="${i}">${glyph('plus')}</div></div>`;
  }).join('');
  return `<div class="u-body stats"><div class="u-me"><span class="u-loz huge"><b class="num">${g.level}</b></span>
      <div class="col"><div class="lv">${t('stats.level', { n: g.level })}</div><div class="u-bar gold"><i class="fill" style="width:${(lp.frac * 100).toFixed(1)}%"></i></div><div class="xpn num">${max ? t('stats.top') : `${fmt(lp.xp)} / ${fmt(lp.need)}`}</div></div>
      <div class="pts ${g.points > 0 ? 'has' : ''}">${t('stats.points')}<b class="num">${g.points}</b><small>${t('stats.pointsHow', { a: RU.pointsPerLevel, b: RU.pointsPerMastery })}</small><span class="u-btn second respec" data-respec>${M.respecAt && performance.now() - M.respecAt < 4000 ? t('stats.respec.confirm') : t('stats.respec')}</span></div>
      <div class="rec"><span>${t('stats.wins')}<b class="num">${fmt(wins)}</b></span><span>${t('stats.falls')}<b class="num">${fmt(g.p.deaths || 0)}</b></span></div></div>
    <div class="u-attrs"><div class="hd"><span></span><span></span><span class="lg"><span>${t('stats.own')}</span><span></span><span>${t('stats.gear')}</span><span></span><span>${t('stats.total')}</span></span><span class="de">${t('stats.inFight')}</span><span></span></div>${attrs}</div></div>`;
}

// ───────────────────────────────────────────────────────────── the system menu
function openSys(page = 'main') {
  if (Y.open || !C.canSys || !C.canSys() || S.result || S.fallen) return;
  if (M.open) closeMenu();
  Y.open = true; Y.page = page; Y.i = 0; Y.j = 0; Y.codeMsg = ''; Y.at = performance.now(); C.onSys(true); renderSys(); cls(E.sys, 'on', true);
}
/** relock: take the pointer again if the browser allows it now (it does after a click or Enter, not after Esc). */
function closeSys(relock = false) { if (!Y.open) return; Y.open = false; E.sys._navPage = null; cls(E.sys, 'on', false); C.onSys(false, relock); }
function sysAllowed(a) { return !a.walk || C.hud.mode === 'explore'; }
function sysAct() {
  const a = sysRows()[Y.i]; if (!a || !sysAllowed(a)) return;
  if (a.id === 'resume') return closeSys(true);
  if (a.id === 'daily') { if (C.daily) { location.href = site(); return; } Y.page = 'dailyhub'; return renderSys(); }      // (in the challenge itself: back to the city — a page of its own: the borrowed pilgrim comes and goes with it)
  if (a.id === 'support') { Y.page = 'support'; Y.j = 0; Y.codeMsg = ''; return renderSys(); }
  if (a.id === 'settings' || a.id === 'keys') { Y.page = a.id; Y.j = 0; return renderSys(); }
  if (a.id === 'pack' || a.id === 'road') { closeSys(false); if (C.canOpenMenu()) openMenu(a.id === 'road' ? 'road' : 'gear'); }
  if (a.id === 'unstuck') { closeSys(true); C.bus.emit('ui-run', { what: 'unstuck' }); }
}
function sysAdjust(dir) {
  const d = SETTINGS[Y.j], st = C.settings; if (!d) return;
  if (d.act === 'defaults') { st.defaults(); return renderSys(); }
  if (d.act === 'fullscreen') {            // (the browser may refuse: then nothing changes)
    try { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (p && p.then) p.then(() => renderSys(), () => {}); } catch { /* not allowed here */ }
    return;
  }
  if (d.opts) { const now = d.k === 'lang' ? L.lang : st.get(d.k), i = d.opts.findIndex((o) => o[0] === now), v = d.opts[(Math.max(0, i) + (dir >= 0 ? 1 : d.opts.length - 1)) % d.opts.length][0]; if (d.k === 'lang') L.choose(v); else st.set(d.k, v); }
  else st.set(d.k, +Math.max(d.min, Math.min(d.max, st.get(d.k) + dir * d.step)).toFixed(3));
  renderSys();
}
function sysKey(k) {
  const dy = k === 'ArrowUp' || k === 'KeyW' ? -1 : k === 'ArrowDown' || k === 'KeyS' ? 1 : 0, dx = k === 'ArrowLeft' || k === 'KeyA' ? -1 : k === 'ArrowRight' || k === 'KeyD' ? 1 : 0, go = k === 'Enter' || k === 'NumpadEnter' || k === 'Space';
  if (k === 'Escape' && performance.now() - (Y.at || 0) < 350) return;      // (the very press that let the pointer go and opened this must not close it again)
  if (k === 'Escape' || k === 'Backspace') { if (Y.page === 'main') return closeSys(true); Y.page = 'main'; return renderSys(); }
  if (Y.page === 'main') { const rs = sysRows(); if (dy) { const n = rs.length; do { Y.i = (Y.i + dy + n) % n; } while (!sysAllowed(rs[Y.i])); return renderSys(); } if (go) return sysAct(); return; }
  if (Y.page === 'dailyhub' || Y.page === 'support') { navKey(E.sys, k); return; }      // (buttons, days, a box: the nearest one that way)
  if (Y.page === 'settings') { if (dy) { Y.j = (Y.j + dy + SETTINGS.length) % SETTINGS.length; return renderSys(); } if (dx) return sysAdjust(dx); if (go) return sysAdjust(1); return; }
  if (go) { Y.page = 'main'; renderSys(); }
}
function renderSys() {
  if (!Y.open) return; const st = C.settings, kc = (x, k) => `<span class="kc"${k ? ` data-k="${esc(k)}"` : ''}>${x}</span>`;      // (k: the key, when the cap says it in words)
  let body, foot, head = [t('sys.paused'), t('sys.paused.sub')];
  if (Y.page === 'settings') {
    head = [t('sys.settings'), t('sys.settings.sub')];
    body = SETTINGS.map((d, j) => {
      const on = j === Y.j ? 'on' : ''; if (d.act) return `<div class="row act ${on}" data-set="${j}"><span class="nm">${t(d.name)}</span><span class="opts">${d.act === 'fullscreen' ? `<b class="${document.fullscreenElement ? 'on' : ''}">${t('set.on')}</b><b class="${document.fullscreenElement ? '' : 'on'}">${t('set.off')}</b>` : ''}</span><span class="val">${kc('Enter')}</span></div>`;
      const v = d.k === 'lang' ? L.lang : st.get(d.k);                    // (the language shown as chosen is the one in use: an address may be holding it)
      if (d.opts && d.opts.length > 3) { const i = d.opts.findIndex((o) => o[0] === v); return `<div class="row ${on}" data-set="${j}"><span class="nm">${t(d.name)}${d.help ? `<small>${t(d.help)}</small>` : ''}</span><span class="ctl pick"><i class="ar" data-adj="-1">‹</i><b class="on">${esc(d.raw ? d.opts[Math.max(0, i)][1] : t(d.opts[Math.max(0, i)][1]))}</b><i class="ar" data-adj="1">›</i></span><span class="val">${Math.max(0, i) + 1} / ${d.opts.length}</span></div>`; }      // (many choices — the languages: one at a time, ‹ ›)
      if (d.opts) return `<div class="row ${on}" data-set="${j}"><span class="nm">${t(d.name)}${d.help ? `<small>${t(d.help)}</small>` : ''}</span><span class="opts">${d.opts.map((o, i) => `<b class="${o[0] === v ? 'on' : ''}" data-opt="${i}">${d.raw ? esc(o[1]) : t(o[1])}</b>`).join('')}</span><span class="val"></span></div>`;
      return `<div class="row ${on}" data-set="${j}"><span class="nm">${t(d.name)}</span><span class="ctl"><i class="ar" data-adj="-1">‹</i><span class="u-bar plain" data-bar><i class="fill" style="width:${(clamp01((v - d.min) / (d.max - d.min)) * 100).toFixed(1)}%"></i></span><i class="ar" data-adj="1">›</i></span><span class="val num">${d.fmt(v)}</span></div>`;
    }).join('');
    foot = `<span>${kc('W')}${kc('S')}${t('foot.choose')}</span><span>${kc('A')}${kc('D')}${t('sys.foot.adjust')}</span><span data-back>${kc('Esc')}${t('sys.foot.back')}</span>`;
  } else if (Y.page === 'keys') {
    head = [t('sys.keys'), t('sys.keys.sub')];
    if (isTouch()) body = `<div class="klist tl">${TOUCH_HELP.map(([g, d]) => `<div><span class="ks"><b class="tg">${g === '@wrathmagic' ? `${t('hud.wrath')} · ${t('hud.magic')}` : t(g)}</b></span><span>${t(d)}</span></div>`).join('')}</div>`;
    else body = `<div class="klist">${KEYS_HELP.map(([what, ks, only]) => `<div${only ? ` class="${only}only"` : ''}><span class="ks">${ks.map((x) => (x === '+' ? '<i>+</i>' : kc(x[0] === '@' ? t(x.slice(1)) : x, x))).join('')}</span><span>${t(what)}</span></div>`).join('')}</div>
      <p class="fine">${t('keys.fine')}</p>`;
    foot = `<span data-back>${kc('Esc')}${t('sys.foot.back')}</span>`;
  } else if (Y.page === 'dailyhub') {
    head = [t('sys.daily'), t('sys.daily.sub')];
    body = renderHub();
    foot = `<span>${kc('W')}${kc('A')}${kc('S')}${kc('D')}${t('foot.choose')}</span><span>${kc('Enter')}${t('foot.confirm')}</span><span data-back>${kc('Esc')}${t('sys.foot.back')}</span>`;
  } else if (Y.page === 'support') {
    head = [t('sup.title'), t('sup.title.sub')];
    body = renderSupport();
    foot = `<span>${kc('W')}${kc('A')}${kc('S')}${kc('D')}${t('foot.choose')}</span><span>${kc('Enter')}${t('foot.confirm')}</span><span data-back>${kc('Esc')}${t('sys.foot.back')}</span>`;
  } else {
    body = sysRows().map((a, i) => { const lv = C.daily && a.id === 'daily';      // (in the daily challenge, its row leads back to the city)
      return `<div class="row main ${i === Y.i ? 'on' : ''} ${sysAllowed(a) ? '' : 'off'}" data-sys="${i}"><span class="nm">${t(lv ? 'sys.leave' : a.name)}</span><span class="sc">${t(lv ? 'sys.leave.sub' : a.sub)}${sysAllowed(a) ? '' : t('sys.notNow')}</span></div>`; }).join('');
    foot = `<span>${kc('W')}${kc('S')}${t('foot.choose')}</span><span>${kc('Enter')}${t('foot.confirm')}</span><span data-back>${kc('Esc')}${t('sys.foot.resume')}</span>`;
  }
  E.sys.innerHTML = `<div class="panel ${Y.page}"><div class="ttl"><div class="rule"></div><h2>${head[0]}</h2><div class="sc">${head[1]}</div></div><div class="rows">${body}</div><div class="foot">${foot}</div></div>`;
  const on = E.sys.querySelector('.row.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  if (Y.page === 'dailyhub') hydrate(E.sys);
  if (Y.page === 'dailyhub' || Y.page === 'support') navInit(E.sys, E.sys._navPage !== Y.page);
  E.sys._navPage = Y.page;
}

/** The road leaf: which run this is, who along the road has fallen in it, and the two things that can be done about it. */
function roadBody() {
  const g = C.game, D = C.data, RU = D.RULES, n = g.blood || 1, wins = Object.values(g.p.wins || {}).reduce((a, b) => a + b, 0);
  let down = 0;
  const stations = D.RUN.map((r, i) => {
    const cfg = D.FOES[r.foe] || {}, fell = g.isBeaten(r.id), known = fell || g.wins(r.id) > 0; if (fell) down++;      // a foe never yet beaten keeps its name to itself
    const fo = L.foe(r.foe);
    return `<div class="st ${fell ? 'down' : ''} ${known ? '' : 'unk'}"><span class="u-loz"><b class="num">${i + 1}</b></span><div><div class="nm">${known ? esc(fo.name) : t('road.unknown')}</div><div class="sc">${known ? esc(fo.sub) : ''}</div></div><span class="s">${fell ? t('road.fallen') : ''}</span></div>`;
  }).join('');
  const acts = ROAD_ACTS.map((a, i) => { const armed = M.arm && M.arm.i === i && T - M.arm.t < 4;
    return `<div class="u-attr ract ${i === M.road ? 'on' : ''} ${a.danger ? 'danger' : ''} ${armed ? 'armed' : ''}" data-road="${i}"><div><div class="nm">${t(a.name)}</div><div class="hp">${t(a.help)}</div></div><span class="u-btn ${i === M.road ? '' : 'second'}"><span class="kc">Enter</span>${armed ? t('road.again') : t('road.confirm')}</span></div>`; }).join('');
  return `<div class="u-body stats road"><div class="u-me"><span class="u-loz huge"><b class="num">${n}</b></span>
      <div class="col"><div class="lv">${t('road.life', { n })}</div><div class="xpn sc">${t('road.life.sub', { n })}</div></div>
      <div class="pts">${t('road.draughts')}<b class="num">${g.potions}<small> / ${RU.potionMax}</small></b><small>${t('road.draughts.how')}</small></div>
      <div class="rec"><span>${t('stats.wins')}<b class="num">${fmt(wins)}</b></span><span>${t('stats.falls')}<b class="num">${fmt(g.p.deaths || 0)}</b></span></div></div>
    <div class="u-road"><div class="u-cap"><span>${t('road.cap')}</span><span class="sc">${t('road.cap.sub')}</span><span class="cnt"><b class="num">${down}</b> / <b class="num">${D.RUN.length}</b></span></div>
      <div class="u-way">${stations}</div><div class="u-racts">${acts}</div>
      <div class="u-fine">${t('road.fine')}</div></div></div>`;
}
function roadAct() {
  const a = ROAD_ACTS[M.road]; if (!a) return;
  if (a.now) return a.id === 'export' ? exportSave() : null;      // (nothing is lost by it: no second press)
  if (!M.arm || M.arm.i !== M.road || T - M.arm.t > 4) { M.arm = { i: M.road, t: T }; renderMenu(); dirty = false; note(a.danger ? t('road.note.reset') : a.id === 'import' ? t('road.note.import') : t('road.note.confirm')); return; }
  M.arm = null;
  if (a.id === 'import') return importSave();
  closeMenu(); C.bus.emit('ui-run', { what: a.id });
}
/** The save, out as a file (and onto the clipboard too: a page in a frame may not be let download). */
function exportSave() {
  const text = C.game.exportSave(), name = `unstained-city-save-${new Date().toISOString().slice(0, 10)}.json`; let file = false;
  try { const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); file = true; } catch { /* no download here */ }
  const done = (clip) => note(t(file ? (clip ? 'note.export.both' : 'note.export') : clip ? 'note.export.clip' : 'note.export.fail'));
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => done(true), () => done(false)); else done(false);
}
/** A save brought back from a file: it replaces the progress there is, and the page starts again on it. */
function importSave() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json,text/plain';
  inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; if (!f) return;
    f.text().then((text) => { const why = C.game.importSave(text); if (why) { note(t('note.import.bad')); return; } note(t('note.import.ok')); setTimeout(() => location.reload(), 900); }, () => note(t('note.import.bad'))); });
  inp.click();
}

// ───────────────────────────────────────────────────────────── after the fight
function foeOf(enemy) { const D = C.data; if (typeof enemy === 'string') return { id: enemy, ...(D.ENEMIES[enemy] || { name: enemy }) }; return enemy || C.hud.enemy || {}; }
function showVictory({ tally, enemy } = {}) {
  if (C.daily && !TEST) return showDailyResult(C.daily.finish(true));
  if (!tally) return;
  closeMenu(); S.pending.length = 0; E.tips.innerHTML = '';
  const D = C.data, foe = foeOf(enemy), big = !!foe.id && (D.RUN.some((x) => x.id === foe.id && x.last) || (D.HIDDEN || []).some((x) => x.id === foe.id)), bonuses = tally.bonuses || [], fight = tally.xpFight ?? (tally.xpBase + bonuses.reduce((a, b) => a + (b.xp || 0), 0)), share = tally.share ?? tally.xpEach ?? 0;
  const items = tally.items.map((it) => { const d = D.ITEM[it.id] ? L.item(D.ITEM[it.id]) : { name: it.id };
    const right = it.wasMastered ? `<span class="was">${t('win.wasted')}</span>` : `<span class="num">+${fmt(it.gained)}</span>${it.mastered ? `<span class="u-seal" data-seal>${t('win.seal')}</span>` : ''}`;
    return `<div class="itm ${it.wasMastered ? 'waste' : ''}" data-i>${ico(it.id)}<div class="nm">${esc(d.name)}</div><div class="u-bar thin gold plain"><i class="ghost" style="width:${(it.after / it.max * 100).toFixed(1)}%"></i><i class="fill" style="width:${(it.before / it.max * 100).toFixed(1)}%" data-to="${(it.after / it.max * 100).toFixed(1)}"></i></div><div class="r">${right}</div></div>`; }).join('');
  E.result.innerHTML = `<div class="u-tally"><div class="c1"><div class="top"><div class="sc">${t('win.title.sub')}</div><h2>${t('win.title')}</h2>${foe.name ? `<div class="who">${esc(t('win.who', { name: L.foe(foe).name }))}</div>` : ''}</div><div class="rl"></div>
    <div class="bon ${bonuses.length >= 3 ? 'two' : ''}"><div class="ln" data-l><span>${t('win.fight')}</span><span class="num">+${fmt(tally.xpBase)}</span></div>
    ${bonuses.map((b) => `<div class="ln" data-l><span>${esc(L.bridge(b.label, 'bonus'))}</span><span class="num">+${fmt(b.xp)}</span></div>`).join('')}</div>
    <div class="ln sum" data-l><span>${t('win.sum')}</span><span class="num">${fmt(fight)}</span></div>
    </div><div class="c2"><div class="part" data-p>${t('win.split')}<b class="num">${fmt(share)}</b></div>
    <div class="its">${items}</div>
    <div class="net" data-net><span>${t('win.net')}<b class="num">${fmt(tally.xpTotal)}</b></span></div>
    <div class="lvl" data-lv><span class="u-loz"><b class="num" data-lvn>${tally.levelBefore}</b></span><div class="u-bar gold"><i class="fill" data-lvf style="width:${(tally.levelFrac.before * 100).toFixed(1)}%"></i></div><span class="t">${t('win.xp')}<span class="num" style="color:var(--paper);font-size:14px">+${fmt(tally.xpHero ?? tally.xpTotal)}</span></span></div>
    <div class="gains" data-g>${tally.pointsGained ? `<div>${t('win.points')}<span class="num">+${tally.pointsGained}</span></div>` : ''}<div>${coin()}${t('win.gold')}<span class="num" data-gold>+0</span></div></div>
    ${big ? `<div class="u-share" data-share data-nav><span class="u-btn second">${t('win.share')}</span></div>` : ''}
    <div class="u-go" data-go data-nav data-nav-default><span class="kc">Enter</span>${t('win.go')}${tally.pointsGained ? `<small>${t('win.go.points')}</small>` : ''}</div></div></div>`;
  hydrate(E.result); navInit(E.result, true);
  S.result = { t: TEST && TEST.frozen ? 99 : 0, tally, done: false, share: big ? { text: t('share.win', { foe: L.foe(foe).name, n: C.game.blood }) } : null, lv: tally.levelFrac.before, lvTarget: (tally.levelAfter - tally.levelBefore) + tally.levelFrac.after };
  cls(E.result, 'on', true);
}
function stepResult(dt) {
  const r = S.result; if (!r || r.done) return;
  r.t += dt;
  const q = (s) => [...E.result.querySelectorAll(s)], one = (s) => E.result.querySelector(s), lines = q('[data-l]'), items = q('[data-i]'), tl = r.tally;
  lines.forEach((n, i) => cls(n, 'in', r.t > 0.5 + i * 0.22));
  const t1 = 0.75 + lines.length * 0.22;
  cls(one('[data-p]'), 'in', r.t > t1);
  items.forEach((n, i) => { const on = r.t > t1 + 0.4 + i * 0.16; cls(n, 'in', on); if (on) { const f = n.querySelector('.fill'); if (f.dataset.to) { f.style.width = f.dataset.to + '%'; delete f.dataset.to; } const s = n.querySelector('[data-seal]'); if (s) cls(s, 'in', r.t > t1 + 0.4 + i * 0.16 + 1.15); } });
  const t2 = t1 + 0.4 + items.length * 0.16 + 1.0;
  cls(one('[data-net]'), 'in', r.t > t2); cls(one('[data-lv]'), 'in', r.t > t2 + 0.15);
  if (r.t > t2 + 0.4) {
    r.lv = Math.min(r.lvTarget, r.lv + dt * Math.max(1.1, (r.lvTarget - tl.levelFrac.before) / 1.6));
    const whole = Math.min(tl.levelAfter - tl.levelBefore, Math.floor(r.lv + 1e-6)), frac = r.lv >= r.lvTarget ? tl.levelFrac.after : r.lv - whole;
    one('[data-lvf]').style.width = (frac * 100).toFixed(1) + '%'; one('[data-lvn]').textContent = tl.levelBefore + whole;
  }
  const t3 = t2 + 1.3;
  cls(one('[data-g]'), 'in', r.t > t3);
  const gold = one('[data-gold]'); if (gold) gold.textContent = '+' + fmt(tl.gold * clamp01((r.t - t3) / 0.9));
  if (r.t > t3 + 1.0) { cls(one('[data-go]'), 'in', true); if (r.lv >= r.lvTarget) r.done = true; }
}
function showFallen({ enemy, last, blood } = {}) {
  if (C.daily && !TEST) return showDailyResult(C.daily.finish(false));
  closeMenu(); S.pending.length = 0; E.tips.innerHTML = '';
  const foe = foeOf(enemy);
  // felled on the road: fight it again, or walk this run again from the headland. Felled by the last of them: the run is over, and the next begins.
  const n = blood || C.game.blood || 1;
  const who = foe.name ? L.foe(foe).name : '';
  E.fallen.innerHTML = last
    ? `<div class="rule"></div><h2>${t('fall.title')}</h2><div class="sc">${t('fall.sub.last', { n })}</div><p>${esc(t('fall.p.last', { name: who || t('fall.it') }))}</p><div class="u-go in" data-go><span class="kc">Enter</span>${t('fall.next')}</div>`
    : `<div class="rule"></div><h2>${t('fall.title')}</h2><div class="sc">${esc(t('fall.sub', { n }))}</div><p>${who ? esc(t('fall.p', { name: who })) : t('fall.p.none')}</p><div class="u-go in" data-go><span class="kc">Enter</span>${t('fall.again')}</div><div class="u-go in alt" data-again><span class="kc">R</span>${t('fall.restart')}</div>`;
  S.fallen = last ? 'last' : true; cls(E.fallen, 'on', true);
}
/** Between two runs: years pass. A dark card with the run's number, lifting by itself onto the headland. */
function showBlood({ n = 2, how = 'fell', years = 20 } = {}) {
  if (!E.bloodCard) return;
  E.bloodCard.innerHTML = `<div class="yr">${t('blood.years', { n: years })}</div><div class="rule"></div><h2>${t('blood.title', { n })}</h2><div class="sc">${t('blood.sub', { n })}</div><p>${how === 'won' ? t('blood.won') : t('blood.fell')}</p>`;
  again(E.bloodCard, 'go');
}
function dismiss(restart = false) {
  if (S.result) {
    if (!S.result.done && S.result.t < 90) { S.result.t = 90; stepResult(5); stepResult(5); return; }   // first press: skip the count-up
    S.result = null; cls(E.result, 'on', false); C.bus.emit('ui-continue', { from: 'victory' });
    if (C.game.points > 0) S.pending.push({ t: T + 0.4, text: t('toast.toSpend', { n: C.game.points }), sub: t('toast.toSpend.sub') });
  } else if (S.fallen) { const again = restart === true && S.fallen !== 'last'; S.fallen = false; cls(E.fallen, 'on', false); C.bus.emit('ui-continue', { from: 'defeat', restart: again }); }
}

// ───────────────────────────────────────────────────────────── test views (a throw-away profile; nothing is saved)
function startTest(kind, q) {
  const g = C.game, H = C.hud, D = C.data;
  g.save = () => {};                                            // the test profile never reaches localStorage
  g.p = g.fresh();
  Object.assign(g.p, { level: 4, xp: 900, gold: 2380, points: 3, deaths: 2, wins: { bridge_warden: 3 } });
  g.p.stats = { health: 2, attack: 3, shield: 1, magic: 0 };
  Object.assign(g.p.inv, { w_warden: { xp: 200 }, w_ferry: { xp: 470 }, s_plank: { xp: 200 }, s_kite: { xp: 190 }, h_kettle: { xp: 90 }, h_bascinet: { xp: 0 }, a_gambeson: { xp: 150 }, r_ash: { xp: 200 }, r_spark: { xp: 300 } });
  g.p.equipped = { weapon: 'w_ferry', shield: 's_kite', helm: 'h_kettle', armor: 'a_gambeson', ring: 'r_spark' };
  TEST = { kind, frozen: q.has('uit'), at: +q.get('uit') || 0, t: 0 };
  if (TEST.frozen) R.classList.add('fz');
  if (q.has('uislot')) M.slot = Math.max(0, Math.min(4, +q.get('uislot') || 0));
  if (q.has('uisel')) { M.sel.gear[M.slot] = +q.get('uisel') || 0; M.sel.shop[M.slot] = +q.get('uisel') || 0; }
  const open = (leaf) => { M.open = true; M.leaf = leaf; C.onMenu(true); renderMenu(); cls(E.menu, 'on', true); };
  if (kind === 'menu') open('gear');
  else if (kind === 'shop') { if (!q.has('uisel')) M.sel.shop[M.slot] = 2; open('shop'); }
  else if (kind === 'stats') { M.stat = 1; open('stats'); }
  else if (kind === 'sys') { Y.open = true; Y.page = q.get('uipage') || 'main'; Y.i = +q.get('uisel') || 0; Y.j = +q.get('uisel') || 0; renderSys(); cls(E.sys, 'on', true); }
  else if (kind === 'road') { g.p.blood = 2; g.p.beaten = { bridgehead: 2, midbridge: 2 }; g.p.wins = { bridgehead: 3, midbridge: 2, gate: 1, court: 1, throne: 1 }; g.p.potions = 3; M.road = q.has('uisel') ? +q.get('uisel') : 0; open('road'); }
  else if (kind === 'victory') {
    const en = D.ENEMIES.bridge_warden;   // one item about to be mastered, one already mastered (its share is wasted), the level about to turn
    Object.assign(g.p, { level: 2, xp: 600, points: 0 }); g.p.inv.w_ferry.xp = 560; g.p.inv.h_kettle.xp = 200; g.p.inv.a_gambeson.xp = 60;
    const tally = g.reward({ xp: en.xp(1), gold: en.gold(1), bonuses: [{ label: '招架 × 3', xp: 30 }, { label: '完美闪避', xp: 20 }], enemy: 'bridge_warden' });
    S.pending.length = 0; showVictory({ tally, enemy: 'bridge_warden' });
  } else if (kind === 'defeat') showFallen({ enemy: q.get('uienemy') || 'bridge_warden', last: q.has('uilast'), blood: +q.get('uiblood') || 1 });
  else if (kind === 'blood') showBlood({ n: +q.get('uiblood') || 2, how: q.get('uihow') || 'fell', years: 21 });
  else if (kind === 'explore') { TEST.mock = () => { H.mode = 'explore'; H.prompt = { key: 'E', text: t('test.inscription') }; }; setTimeout(() => { toast(t('toast.mastered', { name: L.item(D.ITEM.w_warden).name }), t('toast.points', { n: 1 })); toast(t('toast.level', { n: 5 }), t('toast.points', { n: 2 })); }, 300); }
  else if (kind === 'hud') { H.mode = 'duel'; TEST.mock = hudMock(); if (TEST.frozen) { S.mute = true; TEST.mock(0); TEST.mock(Math.max(0, TEST.at - 0.45)); syncHud(0); S.mute = false; TEST.mock(TEST.at); } }   // replay to the moment; only the last instants speak
}
/**
 * A believable fight on an 18-second loop: t → writes `hud`, fires `bus` events as their moments pass.
 * A parry and the guard breaking, swings and a pattern; a wound; a block; a dodge; a spell; the strike of wrath and a
 * longer pattern; the foe beaten.
 */
function hudMock(rank = 3) {
  const H = C.hud, bus = C.bus, g = C.game, en = C.data.ENEMIES.bridge_warden, RU = C.data.RULES, hpMax = en.hp(rank), dmg = en.damage(rank), LOOP = 18;
  const fire = Math.round(dmg * 0.25), CO = (id) => { const c = RU.combos.find((q) => q.id === id); return { id, name: c.name, mult: c.mult }; };
  // the pilgrim's swings that land: [time, key, times the attack, pattern completed]
  const swings = [[2.3, 'J', 1], [2.62, 'L', 1], [2.94, 'J', 2, 'huge'], [3.26, 'I', 1], [3.58, 'K', 1], [13.3, 'J', 1], [13.6, 'L', 1], [13.9, 'I', 1], [14.2, 'K', 1], [14.5, 'J', 3, 'ultra']];
  const unit = (at) => (at < 8 ? 0.06 : 0.045), amt = (at, m) => Math.round(unit(at) * m * hpMax);
  const ev = [[0.02, () => bus.emit('engage', { enemy: 'bridge_warden', rank })],
    [1.2, () => bus.emit('parry', { grade: 'good' })], [2.0, () => bus.emit('parry', { grade: 'great' })], [2.05, () => bus.emit('break', { kind: 'parry' })],
    [5.6, () => bus.emit('hurt', { amount: dmg, elem: null, blocked: false, guardBroken: false })],
    [7.2, () => { bus.emit('block', { cost: 2, broken: false }); bus.emit('hurt', { amount: fire, elem: 'fire', blocked: true }); }],
    [8.6, () => bus.emit('dodge', { perfect: true })],
    [11.6, () => { bus.emit('cast', { spell: 'cinder', name: '余烬', kind: 'bolt', elem: 'fire', amount: amt(11.6, 2) }); bus.emit('hit', { amount: amt(11.6, 2), elem: 'fire', spell: true, combo: null }); }],
    [13.0, () => { bus.emit('super', {}); bus.emit('break', { kind: 'wrath' }); }],
    [15.6, () => { bus.emit('swing', { dir: 'L' }); bus.emit('hit', { amount: amt(15.6, 1), elem: null, combo: null }); }]];
  for (const [t, k, m, c] of swings) ev.push([t, () => { bus.emit('swing', { dir: k }); bus.emit('hit', { amount: amt(t, m), elem: null, combo: c ? CO(c) : null }); }]);
  ev.sort((x, y) => x[0] - y[0]);
  const seg = (t, a, b) => clamp01((t - a) / (b - a)), hp0 = Math.round(g.maxHealth * 0.5);
  let last = -1;
  return (t) => {
    const u = t % LOOP;
    if (last >= 0) { const pu = last % LOOP; for (const [at, fn] of ev) if (u >= pu ? at > pu && at <= u : at > pu || at <= u) fn(); }   // the moments passed since the last call
    last = t;
    let f = 1; for (const [at, , m] of swings) if (u > at) f -= unit(at) * m; if (u > 11.6) f -= unit(11.6) * 2; if (u > 15.6) f = 0;
    H.mode = 'duel';
    H.enemy = { name: en.name, sub: en.sub, level: en.level(rank), rank, hp: Math.max(0, Math.round(f * hpMax)), hpMax, state: u > 15.6 ? 'doomed' : (u > 2.05 && u < 4) || (u > 13 && u < 15.4) ? 'broken' : 'guard', open: 0 };
    const shMax = g.shieldPoints;
    H.player = { hp: hp0 - (u > 5.6 ? dmg : 0) - (u > 7.2 ? fire : 0), hpMax: g.maxHealth, shield: shMax - (u > 7.2 ? 2 : 0), shieldMax: shMax, shieldBroken: false, blocking: u > 6.8 && u < 7.3,
      super: u < 13 ? clamp01(0.2 + u / 13 * 0.8) : seg(u, 13, 50), magic: u < 11.6 ? clamp01(0.4 + u / 11 * 0.6) : seg(u, 11.6, 60),
      casting: u >= 10.4 && u < 11.6 ? { strokes: u < 10.8 ? '' : u < 11.1 ? 'J' : u < 11.4 ? 'JI' : 'JIL', spells: g.spells } : null };
    H.threat = null; H.combo = null; H.prompt = null;
  };
}

// ───────────────────────────────────────────────────────────── entry points
// ───────────────────────────────────────────────────────────── choosing with the keys, wherever the choices are buttons
// (the daily page, the maker's page, a try's result, a victory worth telling of): the chosen one glows; the arrows or W A S D move
// to the nearest one that way, Enter takes it — and a controller's d-pad and A do the same (gamepad.js presses these keys).
// The pointer, passing over one, chooses it too, so the keys and the mouse never disagree.
const navItems = (root) => [...root.querySelectorAll('[data-nav]')].filter((n) => n.offsetParent);
const navCur = (root) => root.querySelector('.navon');
const navId = (n) => n.dataset.d || n.dataset.dh || n.dataset.day || (n.dataset.sup ? n.dataset.sup + (n.dataset.url || '') : '') || (n.matches('[data-code]') ? 'code' : n.matches('[data-share]') ? 'share' : n.matches('[data-go]') ? 'go' : '');
function navSet(root, n) {
  for (const m of root.querySelectorAll('.navon')) if (m !== n) m.classList.remove('navon');
  if (!n) return; n.classList.add('navon'); root._nav = navId(n);
  const row = n.closest('[data-supr]'); if (row) { Y.j = +row.dataset.supr; for (const r of root.querySelectorAll('[data-supr]')) cls(r, 'on', r === row); }
  if (n.scrollIntoView) n.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function navInit(root, fresh = false) {
  if (fresh) root._nav = null; else if (navCur(root) && navCur(root).offsetParent) return;
  const items = navItems(root), was = root._nav && items.find((n) => navId(n) === root._nav);
  navSet(root, was || root.querySelector('[data-nav-default]') || items[0]);
}
function navMove(root, dx, dy) {
  const cur = navCur(root); if (!cur) return navInit(root);
  const items = navItems(root), box = (n) => n.getBoundingClientRect(), a = box(cur), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  const row = cur.closest('[data-navrow]');
  if (row) {      // a page of rows (the maker's): W S from row to row, onto the one nearest across; A D along the row
    if (dy) {
      const rows = [...root.querySelectorAll('[data-navrow]')].filter((r) => items.some((n) => r.contains(n))), to = rows[rows.indexOf(row) + dy]; if (!to) return;
      let best = null, bd = 1e9; for (const n of items) if (to.contains(n)) { const b = box(n), d = Math.abs(b.left + b.width / 2 - ax); if (d < bd) { bd = d; best = n; } }
      return navSet(root, best);
    }
    const mine = items.filter((n) => row.contains(n)).sort((p, q) => box(p).left - box(q).left), to = mine[mine.indexOf(cur) + dx]; if (to) navSet(root, to); return;
  }
  let best = null, bs = 1e9;      // elsewhere: the nearest one that way, within a fair cone of it (right at the edge stays put)
  for (const n of items) {
    if (n === cur) continue; const b = box(n), bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const along = (bx - ax) * dx + (by - ay) * dy, across = Math.abs((bx - ax) * dy) + Math.abs((by - ay) * dx);
    if (along <= 4 || across > along * 1.2) continue; const score = along + across * 2.4; if (score < bs) { bs = score; best = n; }
  }
  if (best) navSet(root, best);
}
function navKey(root, code) {
  const dx = code === 'ArrowLeft' || code === 'KeyA' ? -1 : code === 'ArrowRight' || code === 'KeyD' ? 1 : 0, dy = code === 'ArrowUp' || code === 'KeyW' ? -1 : code === 'ArrowDown' || code === 'KeyS' ? 1 : 0;
  if (dx || dy) { navMove(root, dx, dy); return true; }
  if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') { const n = navCur(root) || (navInit(root), navCur(root)); if (n) { if (n.tagName === 'INPUT') n.focus(); else n.click(); } return true; }
  return false;
}
const navFoot = (back) => { const kc = (x) => `<span class="kc">${x}</span>`; return `<span>${kc('W')}${kc('A')}${kc('S')}${kc('D')}${t('foot.choose')}</span><span>${kc('Enter')}${t('foot.confirm')}</span><span>${kc('Esc')}${t(back)}</span>`; };

// ───────────────────────────────────────────────────────────── the daily challenge (daily.js), and passing the game on (share.js)
function dayDate(key) { const [y, m, d] = key.split('-').map(Number); try { return new Date(y, m - 1, d).toLocaleDateString(document.documentElement.lang || undefined, { month: 'long', day: 'numeric', weekday: 'short' }); } catch { return key; } }
const dayFoe = (cfg) => L.foe(cfg.foe).name;
/** Before the day's fight, over the title until the walk begins: the foe and its rank, the rule of the day, the five pieces. */
function showDailyIntro() {
  const D = C.daily, cfg = D.cfg, today = D.today;
  const gear = (C.data.SLOTS || []).map((sl) => { const id = cfg.equipped[sl.id || sl], it = C.data.ITEM[id]; return it ? `<div class="gi">${ico(id)}<span>${esc(L.item(it).name)}</span></div>` : ''; }).join('');
  E.daily.innerHTML = `<div class="card intro"><div class="sc">${esc(t('daily.kicker', { n: cfg.n }))}</div><h2>${esc(dayDate(cfg.key))}</h2>
    <div class="foe"><span class="u-loz big"><b class="num">${cfg.rank}</b></span><div><div class="nm">${esc(dayFoe(cfg))}</div><div class="sc">${esc(t('daily.rank', { n: cfg.rank }))}</div></div></div>
    <div class="rl"><span class="k">${esc(t('daily.rule'))}</span><b>${esc(t('rule.' + cfg.rule))}</b><span class="h">${esc(t('rule.' + cfg.rule + '.help'))}</span></div>
    <div class="gk">${esc(t('daily.gear'))}</div><div class="gear">${gear}</div>
    ${D.vs ? `<div class="vs">${esc(t('daily.vs', { time: mmss(D.vs) }))}</div>` : ''}${today && today.won ? `<div class="done">${esc(t('daily.done', { time: mmss(today.best) }))}</div>` : ''}</div>`;
  hydrate(E.daily); S.daily = 'intro'; E.daily.className = 'u-daily on intro';
}
function showDailyResult(rec) {
  closeMenu(); S.pending.length = 0; E.tips.innerHTML = ''; S.dRec = rec; S.daily = 'result'; S.dCard = null;
  renderDailyResult(); E.daily.className = 'u-daily on result';
  makeCard(rec).then((blob) => { if (S.dRec !== rec || !blob) return; S.dCard = blob; const img = E.daily.querySelector('[data-card]'); if (img) { if (S.dCardUrl) URL.revokeObjectURL(S.dCardUrl); S.dCardUrl = URL.createObjectURL(blob); img.src = S.dCardUrl; img.closest('.pic').classList.add('ready'); } }).catch((e) => console.warn('card', e));
}
/**
 * How the try went. The picture is the share itself — a frame of this fight with the result set on it (makeCard) — and
 * beside it what the picture does not say: what the day gave, the days in a row, and how to send it or go again.
 */
function renderDailyResult() {
  const D = C.daily, cfg = D.cfg, rec = S.dRec; if (!rec) return;
  const head = rec.won ? t('daily.won') : rec.timeUp ? t('daily.timeup') : t('daily.lost');
  const vs = D.vs && rec.won ? (rec.time <= D.vs ? t('daily.faster', { s: Math.round(D.vs - rec.time) }) : t('daily.slower', { s: Math.round(rec.time - D.vs) })) : '';
  const next = MILESTONES.find(([n]) => n > (rec.wins || 0));
  const reward = rec.first ? `<div class="rw"><b>${esc(t('daily.first'))}</b><span class="g">${coin()}${esc(t('daily.gold', { n: fmt(rec.gold) }))}</span>${rec.items.map((id) => `<span class="it">${ico(id)}<span>${esc(t('daily.item', { name: L.item(C.data.ITEM[id]).name }))}</span></span>`).join('')}</div>` : '';
  const streak = [rec.streak > 0 ? t('daily.streak', { n: rec.streak }) : '', rec.wins > 0 ? t('daily.wins', { n: rec.wins }) : '', next ? t('daily.next', { n: next[0] - (rec.wins || 0) }) : ''].filter(Boolean).map(esc).join(' · ');
  E.daily.innerHTML = `<div class="res2 ${rec.won ? 'won' : 'lost'}">
    <div class="pic"><img data-card alt=""><div class="wait"><i></i></div></div>
    <div class="side"><div class="sc">${esc(t('daily.kicker', { n: cfg.n }))}</div><div class="rule"></div><h2>${esc(head)}</h2>
      <div class="big"><span class="num">${mmss(rec.time)}</span><small>${esc(t('daily.try', { n: rec.tries }))}</small></div>
      ${vs ? `<div class="vs">${esc(vs)}</div>` : ''}
      <div class="nums">${esc(t('daily.stats', { p: rec.parries, g: rec.great, d: rec.dodges, b: rec.blocks, h: rec.hurts }))}</div>
      ${reward}${streak ? `<div class="streak">${streak}</div>` : ''}
      <div class="acts"><span class="u-btn" data-d="share" data-nav>${esc(t('daily.share'))}</span><span class="u-btn second" data-d="x" data-nav>${esc(t('daily.x'))}</span></div>
      <div class="acts small"><span class="u-btn second" data-d="save" data-nav>${esc(t('daily.save'))}</span><span class="u-btn second" data-d="copy" data-nav>${esc(t('daily.copy'))}</span></div>
      <div class="msg" data-dmsg></div>
      <div class="acts2"><span class="u-btn" data-d="retry" data-nav data-nav-default>${esc(t('daily.retry'))}</span><span class="u-btn second" data-d="leave" data-nav>${esc(t('daily.leave'))}</span></div>
      <div class="foot">${navFoot('daily.leave')}</div></div></div>`;
  hydrate(E.daily); navInit(E.daily, true);
  if (S.dCard && S.dCardUrl) { const img = E.daily.querySelector('[data-card]'); img.src = S.dCardUrl; img.closest('.pic').classList.add('ready'); }
}
/** What a shared result says: the day, the foe and its rule, the time and the tries, the squares, and the day's address (with this time to beat). */
function dailyShare() {
  const D = C.daily, cfg = D.cfg, rec = S.dRec || D.last || {};
  const lines = [t('share.daily.head', { n: cfg.n, date: dayDate(cfg.key) }), t('share.daily.foe', { foe: dayFoe(cfg), rank: cfg.rank, rule: t('rule.' + cfg.rule) }),
    rec.won ? t('share.daily.won', { time: mmss(rec.time), n: rec.tries || 1 }) : t('share.daily.lost', { n: rec.tries || 1 }),
    t('share.daily.stats', { p: rec.parries || 0, g: rec.great || 0, h: rec.hurts || 0 }), ...squares(rec.strip), t('share.daily.call')];
  return { text: lines.filter(Boolean).join('\n'), url: D.url(home(), rec) };
}
const VIA = (LINKS.x.match(/(?:x|twitter)\.com\/([A-Za-z0-9_]+)/) || [])[1] || '';
async function dailyAct(what) {
  const D = C.daily; if (!D) return;
  if (what === 'retry') return dailyRetry();
  if (what === 'leave') { location.href = site(); return; }
  const { text, url } = dailyShare(), msg = E.daily.querySelector('[data-dmsg]'), say = (k) => { if (msg) { msg.textContent = t(k); again(msg, 'go'); } }, name = `unstained-city-daily-${D.cfg.key}.png`;
  if (what === 'x') { if (S.dCard) copyImage(S.dCard).then((ok) => { if (ok) say('daily.xhint'); }); return postX(text, url, VIA); }      // (the picture onto the clipboard first: pasted into the post, it goes with it)
  if (what === 'copy') return say((await copy(url)) ? 'daily.copied' : 'daily.failed');
  if (what === 'save') { if (S.dCard) { download(S.dCard, name); say('daily.saved'); } return; }
  if (S.dCard) { const r = await shareImage({ blob: S.dCard, name, title: t('share.title'), text, url }); if (r === 'copied') say('daily.imgcopied'); else if (r === 'saved') say('daily.saved'); return; }
  const r = await shareTo({ title: t('share.title'), text, url }); if (r === 'copied') say('daily.copied'); else if (r === 'failed') say('daily.failed');
}
/** A frame of the fight as drawn (main.js snap), cut to the card's shape around its middle, for the card's background. */
function grabShot(cv) {
  const W = 1200, H = 675, o = document.createElement('canvas'); o.width = W; o.height = H; const g = o.getContext('2d');
  const k = Math.max(W / cv.width, H / cv.height) * 1.16, w = cv.width * k, h = cv.height * k;      // (a little closer, and the foe set right of the middle: the words take the left)
  g.drawImage(cv, W * 0.62 - w / 2, H * 0.5 - h / 2, w, h); return o;
}
const SQ_COLOR = { G: '#e9c14a', P: '#5dbb62', D: '#4f94e3', B: '#ddd6c6', H: '#d4493c' };
/**
 * The share card (1200 × 675, for X and anywhere a picture goes): the fight's own frame, darkened where the words stand;
 * a gold hairline frame; the day, the foe and its rank and rule, the result and the time set large, the blows met as
 * lozenges, and the address. In the player's language and the page's own type.
 */
async function makeCard(rec) {
  const D = C.daily, cfg = D.cfg, W = 1200, H = 675, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const fam = getComputedStyle(document.body).fontFamily, F = (px) => `400 ${px}px ${fam}`, ls = (v) => { if ('letterSpacing' in g) g.letterSpacing = v; };
  const kicker = t('daily.kicker', { n: cfg.n }), date = dayDate(cfg.key), foe = dayFoe(cfg), sub = `${t('daily.rank', { n: cfg.rank })} · ${t('rule.' + cfg.rule)}`;
  const head = rec.won ? t('daily.won') : rec.timeUp ? t('daily.timeup') : t('daily.lost'), time = mmss(rec.time), tries = t('daily.try', { n: rec.tries || 1 });
  const stats = t('share.daily.stats', { p: rec.parries || 0, g: rec.great || 0, h: rec.hurts || 0 }), call = t('share.daily.call'), host = home().replace(/^https?:\/\//, '').replace(/\/$/, '');
  try { await Promise.all([16, 21, 30, 58, 124].map((px) => document.fonts.load(F(px), kicker + date + foe + sub + head + time + tries + stats + call))); } catch { /* the stack's next face */ }
  const gold = '#d8c597', goldB = '#f1d99c', paper = '#f0e8d6', muted = '#b9b09a', dim = '#8d8573';
  if (S.dShot) g.drawImage(S.dShot, 0, 0, W, H);
  else { const b = g.createLinearGradient(0, 0, W, H); b.addColorStop(0, '#231c14'); b.addColorStop(1, '#070605'); g.fillStyle = b; g.fillRect(0, 0, W, H); }
  let gr = g.createLinearGradient(0, 0, W * 0.7, 0); gr.addColorStop(0, 'rgba(9,8,6,0.92)'); gr.addColorStop(0.55, 'rgba(9,8,6,0.66)'); gr.addColorStop(1, 'rgba(9,8,6,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  gr = g.createLinearGradient(0, H * 0.45, 0, H); gr.addColorStop(0, 'rgba(9,8,6,0)'); gr.addColorStop(1, 'rgba(9,8,6,0.78)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const vg = g.createRadialGradient(W * 0.62, H * 0.46, H * 0.3, W * 0.62, H * 0.46, W * 0.78); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  const loz = (x, y, r, fill) => { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } else g.stroke(); };
  g.lineWidth = 1; g.strokeStyle = 'rgba(216,197,151,0.6)'; g.strokeRect(24.5, 24.5, W - 49, H - 49); g.strokeStyle = 'rgba(216,197,151,0.2)'; g.strokeRect(31.5, 31.5, W - 63, H - 63);
  for (const [x, y] of [[24.5, 24.5], [W - 24.5, 24.5], [24.5, H - 24.5], [W - 24.5, H - 24.5]]) loz(x, y, 6, gold);
  const fit = (text, px, maxW) => { let s = px; g.font = F(s); while (s > 18 && g.measureText(text).width > maxW) { s -= 2; g.font = F(s); } return s; };
  const X0 = 78; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.fillStyle = gold; g.font = F(16); ls('4px'); g.fillText(kicker, X0, 92); ls('0px');
  g.fillStyle = muted; g.font = F(21); g.fillText(date, X0, 126);
  g.strokeStyle = 'rgba(216,197,151,0.45)'; g.beginPath(); g.moveTo(X0, 150.5); g.lineTo(X0 + 64, 150.5); g.stroke(); loz(X0 + 72, 150.5, 3.5, gold);
  g.fillStyle = paper; fit(foe, 58, 600); g.fillText(foe, X0, 222);
  g.fillStyle = muted; fit(sub, 22, 600); g.fillText(sub, X0, 260);
  g.fillStyle = rec.won ? goldB : '#e3a48f'; g.font = F(30); ls('6px'); g.fillText(head, X0, 352); ls('0px');
  g.fillStyle = paper; g.font = F(124); g.fillText(time, X0 - 4, 470); const tw = g.measureText(time).width;
  g.fillStyle = dim; g.font = F(21); g.fillText(tries, X0 + tw + 18, 468);
  const strip = [...String(rec.strip || '')].slice(0, 48); let sx = X0 + 9, sy = 514;
  strip.forEach((c, i) => { if (i && i % 24 === 0) { sx = X0 + 9; sy += 24; } loz(sx, sy, 8, SQ_COLOR[c] || '#666'); sx += 22; });
  g.fillStyle = muted; g.font = F(18); g.fillText(stats, X0, strip.length > 24 ? 584 : 562);
  g.textAlign = 'right'; g.fillStyle = goldB; fit(call, 24, 420); g.fillText(call, W - 70, H - 84); g.fillStyle = dim; g.font = F(17); ls('2px'); g.fillText(host, W - 70, H - 56); ls('0px');
  return new Promise((ok) => cv.toBlob((b) => ok(b), 'image/png'));
}
/**
 * The page of the daily challenge (C, the badge, or Esc → 每日挑战): today's fight and how it went, the last four weeks
 * (a day won, a day tried, a day missed — any of them can be played again), and the pieces this place gives and whether
 * the player has them.
 */
function renderHub() {
  const D = C.data, home = C.game.home, days = home.daily || {}, today = dateKey(), cfg = S.todayCfg || (S.todayCfg = dailyConfig(today)), rec = days[today] || {};
  const gear = SLOTS_OF(cfg).map((id) => `<span class="gi" title="${esc(L.item(D.ITEM[id]).name)}">${ico(id)}</span>`).join('');
  const st = rec.won ? t('dh.won', { time: mmss(rec.best), n: rec.tries || 1 }) : rec.tries ? t('dh.tried', { n: rec.tries }) : t('dh.none');
  const mon = (() => { const d = new Date(); const back = (d.getDay() + 6) % 7; return shiftKey(today, -(21 + back)); })();
  const lang = document.documentElement.lang || undefined, wd = [...Array(7)].map((_, i) => { try { return new Date(2026, 10, 30 + i).toLocaleDateString(lang, { weekday: 'narrow' }); } catch { return ''; } });
  const cells = [...Array(28)].map((_, i) => {
    const k = shiftKey(mon, i), r = days[k] || {}, off = k > today || dayIndex(k) < 0, c = off ? 'off' : r.won ? 'won' : r.tries ? 'tried' : 'none';
    return `<i class="${c}${k === today ? ' today' : ''}"${off ? '' : ` data-day="${k}" data-nav`} title="${esc(dayDate(k))}${r.won ? ' · ' + mmss(r.best) : ''}"><span class="num">${+k.slice(8)}</span></i>`;
  }).join('');
  const wins = winsOf(days), streak = streakOf(days, today);
  const piece = (id, note) => { const got = !!home.inv[id]; return `<div class="pc ${got ? 'got' : ''}">${ico(id)}<div><div class="nm">${esc(L.item(D.ITEM[id]).name)}</div><div class="sc">${esc(got ? t('dh.got') : note)}</div></div>${got ? '<span class="ck"></span>' : ''}</div>`; };
  return `<div class="dh"><div class="today">
      <div class="k">${esc(t('dh.today', { date: dayDate(today), n: cfg.n }))}</div>
      <div class="foe"><span class="u-loz big"><b class="num">${cfg.rank}</b></span><div><div class="nm">${esc(dayFoe(cfg))}</div><div class="sc">${esc(t('daily.rank', { n: cfg.rank }))}</div></div></div>
      <div class="rl"><b>${esc(t('rule.' + cfg.rule))}</b><span>${esc(t('rule.' + cfg.rule + '.help'))}</span></div>
      <div class="gear">${gear}</div>
      <div class="st ${rec.won ? 'won' : ''}">${esc(st)}</div>
      <span class="u-btn" data-dh="go" data-nav data-nav-default>${esc(t('dh.go'))}</span></div>
    <div class="rec">
      <div class="k">${esc(t('dh.rec'))}<span class="v">${esc([streak > 0 ? t('daily.streak', { n: streak }) : '', t('daily.wins', { n: wins })].filter(Boolean).join(' · '))}</span></div>
      <div class="cal"><div class="wd">${wd.map((x) => `<span>${esc(x)}</span>`).join('')}</div><div class="days">${cells}</div></div>
      <div class="lg"><span><i class="won"></i>${esc(t('dh.lg.won'))}</span><span><i class="tried"></i>${esc(t('dh.lg.tried'))}</span><span><i class="none"></i>${esc(t('dh.lg.none'))}</span><span class="hint">${esc(t('dh.past'))}</span></div>
      <div class="k">${esc(t('dh.rewards'))}</div>
      <div class="pcs">${MILESTONES.map(([n, id]) => piece(id, t('dh.need', { n, have: Math.min(wins, n) }))).join('')}</div>
      <div class="k">${esc(t('dh.supp'))}</div>
      <div class="pcs">${piece('h_follow', t('dh.code.follow'))}${piece('r_patron', t('dh.code.patron'))}</div></div></div>`;
}
const SLOTS_OF = (cfg) => ['weapon', 'shield', 'helm', 'armor', 'ring'].map((sl) => cfg.equipped[sl]).filter(Boolean);
/** The badge's second line: today's foe, or that today is won (and how fast). */
function badgeDaily() { const today = dateKey(), r = (C.game.home.daily || {})[today], cfg = S.todayCfg || (S.todayCfg = dailyConfig(today)); return r && r.won ? [t('badge.daily.done', { time: mmss(r.best) }), true] : [t('badge.daily.todo', { foe: dayFoe(cfg) }), false]; }

/** Again: the foe up at its post at the day's rank, the pilgrim before it, whole, and the walk (and the pointer) taken up again. */
async function dailyRetry() {
  const D = C.daily, d = D && D.duel; if (!d) return;
  S.daily = null; S.dRec = null; E.daily.className = 'u-daily'; E.daily.innerHTML = '';
  d.fall = null; d.slowT = 0; d.slowK = 1; d.endRun = null; d.gearPending = null; d.pl.stun = 0; d.vm.lower(false); d.vm.block(false);
  if (d.mode === 'duel') d.disengage(); d.mode = 'explore'; C.hud.mode = 'explore';
  await d.goto(D.cfg.enc);
  C.onSys(false, true);
}
/** The day's clock over the fight: the seconds it has taken, or those left when the rule of the day is the clock. */
function dailyHud() {
  if (S.daily === 'intro') { const tt = document.getElementById('title'); if (!tt || tt.classList.contains('gone')) { S.daily = null; E.daily.className = 'u-daily'; E.daily.innerHTML = ''; } }
  const d = C.daily.duel, on = !!d && C.hud.mode === 'duel'; cls(E.dclock, 'on', on); if (!on) return;
  const left = C.daily.left, txt = left != null ? mmss(Math.ceil(left)) : mmss(d.stats.t);
  if (txt !== S.dclock) { S.dclock = txt; E.dclock.textContent = txt; cls(E.dclock, 'low', left != null && left < 15); }
}
/** On the title, out of the challenge: today's, and who it is against, one click away. */
function titleDaily() {
  const tt = document.getElementById('title'); if (!tt || !C || C.daily || TEST) return;
  let a = document.getElementById('tdaily');
  if (!a) { a = document.createElement('a'); a.id = 'tdaily'; a.href = site() + '?daily'; a.addEventListener('pointerdown', (e) => e.stopPropagation()); tt.appendChild(a); }      // (not a click into the city)
  const cfg = S.todayCfg || (S.todayCfg = dailyConfig(dateKey()));
  a.textContent = t('daily.title.link', { foe: dayFoe(cfg) });
}
/** A victory over the last foe of the road, or over one of the hidden: told in a line, with the game's address. */
async function shareWin() { const r = S.result; if (!r || !r.share) return; const x = await shareTo({ title: t('share.title'), text: r.share.text, url: home() }); if (x === 'copied') toast(t('daily.copied')); }

// the system menu's page for the maker: pass the game on, follow, tip, and a word typed in for a piece (codes.js)
function supportRows() { const rows = [{ id: 'share' }]; if (LINKS.x) rows.push({ id: 'x', url: LINKS.x }); for (const tp of LINKS.tips || []) if (tp && tp.url) rows.push({ id: 'tip', url: tp.url, name: tp.name || '' }); rows.push({ id: 'code' }); return rows; }
function renderSupport() {
  return supportRows().map((r, j) => { const on = j === Y.j ? 'on' : '';
    if (r.id === 'share') return `<div class="row sup ${on}" data-supr="${j}" data-navrow><span class="nm">${t('sup.share')}<small>${t('sup.share.help')}</small></span><span class="opts"><b data-sup="share" data-nav data-nav-default>${t('sup.btn.share')}</b><b data-sup="postx" data-nav>X</b><b data-sup="copy" data-nav>${t('sup.btn.copy')}</b></span></div>`;
    if (r.id === 'code') return `<div class="row sup code ${on}" data-supr="${j}" data-navrow><span class="nm">${t('sup.code')}<small>${t('sup.code.help')}</small></span><span class="ctl code"><input data-code data-nav type="text" maxlength="40" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${esc(t('sup.code.ph'))}" value="${esc(Y.code || '')}"><b data-sup="redeem" data-nav>${t('sup.code.go')}</b></span></div><div class="supmsg" data-codemsg>${esc(Y.codeMsg || '')}</div>`;
    return `<div class="row sup ${on}" data-supr="${j}" data-navrow><span class="nm">${r.id === 'x' ? t('sup.x') : esc(t('sup.tip', { name: r.name }))}<small>${t(r.id === 'x' ? 'sup.x.help' : 'sup.tip.help')}</small></span><span class="opts"><b data-sup="open" data-url="${esc(r.url)}" data-nav>${t('sup.open')}</b></span></div>`;
  }).join('');
}
function supportAct() { const r = supportRows()[Y.j]; if (!r) return; if (r.id === 'share') return shareGame('share'); if (r.id === 'code') { const i = E.sys.querySelector('[data-code]'); if (i) { navSet(E.sys, i); i.focus(); } return; } openUrl(r.url); }
function supMsg(s) { Y.codeMsg = s; const n = E.sys.querySelector('[data-codemsg]'); if (n) { n.textContent = s; again(n, 'go'); } }
async function shareGame(how = 'share') {
  const text = t('share.game'), url = home();
  if (how === 'postx') return postX(text, url);
  if (how === 'copy') return supMsg(t((await copy(url)) ? 'daily.copied' : 'daily.failed'));
  const r = await shareTo({ title: t('share.title'), text, url }); if (r === 'copied') supMsg(t('daily.copied')); else if (r === 'failed') supMsg(t('daily.failed'));
}
async function supportRedeem() {
  const i = E.sys.querySelector('[data-code]'); if (!i) return; Y.code = i.value;
  const r = await redeem(C.game, i.value); if (r.why === 'empty') { navSet(E.sys, i); i.focus(); return; }      // (nothing typed yet: the box, to type in)
  const names = (r.items || []).map((id) => (C.data.ITEM[id] ? L.item(C.data.ITEM[id]).name : id)).join(L.script === 'cjk' ? '、' : ', ');
  if (r.ok) { Y.code = ''; i.value = ''; supMsg(t('sup.code.ok', { name: names }) + (C.daily ? ' · ' + t('sup.code.daily') : '')); refreshIcons(); }
  else supMsg(t(r.why === 'used' ? 'sup.code.used' : 'sup.code.bad', { name: names }));
}

/**
 * ctx: { game, hud, bus, data, icons: { get(id) → Promise<string|null> }, canOpenMenu() → bool, onMenu(open: bool) }
 */
export function initUI(ctx) {
  C = ctx; L.use(ctx.data); build(); bind(); padMode();      // (a controller may have been picked up while the world was loading)
  const q = new URLSearchParams(location.search), t = q.get('uitest');
  if (t) startTest(t, q);
  if (C.daily && !TEST) showDailyIntro(); else titleDaily();
  if (typeof window !== 'undefined') window.__ui = { M, S, Y, openMenu, closeMenu, openSys, closeSys, toast, word, number, refreshIcons, dailyShare, dailyAct };
}
export function updateUI(dt) {
  if (!C) return;
  if (!(TEST && TEST.frozen)) T += dt;                       // (a frozen test view also holds the interface's own clock)
  if (TEST && TEST.mock) TEST.mock(TEST.frozen ? TEST.at : (TEST.t += dt));   // (re-applied every frame: the real combat may be writing `hud` too)
  syncHud(dt);
  if (dirty) { dirty = false; if (M.open) renderMenu(); }
  if (S.result) stepResult(dt);
  if (C.daily) dailyHud();
}
