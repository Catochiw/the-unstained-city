// The language the game speaks.
//
//   import { L, t } from './lang.js';
//   t('pack.title')                      an interface string, by key (tables: lang/zh.js, lang/en.js)
//   t('toast.level', { n: 5 })           with what is put into it ({n} in the string; a table value may also be a function)
//   L.item(item) → { name, sub, desc, perk }      the game's content in the current language; likewise L.foe, L.spell,
//   L.stat, L.statHelp, L.slot, L.element, L.place, L.combo, L.mood
//   L.bridge('腾不出手')                  a string another file still says in Chinese, turned into the current language
//   L.lang · L.set('en') · L.on(fn)      which language, changing it (the setting `lang` does), being told of a change
//
// The game was written in Chinese: that is the base. A key missing from another language is said in Chinese, and the
// console is told once. The content keeps its Chinese in data.js; another language supplies it by id in its table
// (items, foes, spells…) — or an item may carry it itself: `sub` is its English name, `en: { desc, perk }` the rest.
//
// To add a string: give it a key in lang/zh.js and in lang/en.js, and say t('the.key').
// To add a language: write lang/<code>.js with the keys of lang/en.js (interface and content), import it below and put it
// in TABLES. It then appears in the settings; what it lacks is said in Chinese.
import { settings } from '../settings.js';
import { ZH } from './lang/zh.js';
import { EN } from './lang/en.js';
import { ZHT } from './lang/zh-Hant.js';
import { JA } from './lang/ja.js';
import { KO } from './lang/ko.js';
import { ES } from './lang/es.js';
import { FR } from './lang/fr.js';
import { DE } from './lang/de.js';
import { PT } from './lang/pt.js';
import { RU } from './lang/ru.js';

export const TABLES = { zh: ZH, 'zh-Hant': ZHT, en: EN, ja: JA, ko: KO, es: ES, fr: FR, de: DE, pt: PT, ru: RU };
export const LANGS = Object.keys(TABLES).map((code) => [code, TABLES[code].$name]);
const BASE = 'zh';

const url = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const forced = url && TABLES[url.get('lang')] ? url.get('lang') : null;                 // ?lang=en — for this visit; the setting is left as it is
// the tools' stills (?shot=1, ?uitest=…) are in the base language whatever the machine speaks, unless ?lang says otherwise
const tooling = url && !forced && (url.has('shot') || url.has('uitest')) ? BASE : null;
let held = forced || tooling;                                                           // a language the address holds for this visit — until the player chooses one themself
let lang = held || (TABLES[settings.get('lang')] ? settings.get('lang') : String(settings.get('lang') || '').startsWith('zh') ? BASE : TABLES.en ? 'en' : BASE);      // (a language the game does not have: English, unless it was Chinese)
const fns = new Set(), missed = new Set();
let D = null;                                                                          // the game's data (data.js), once the interface has handed it over

const miss = (what, say) => { if (!missed.has(lang + what)) { missed.add(lang + what); if (typeof console !== 'undefined') console.warn(`[lang] ${lang} has no ${what}: said in ${BASE}`); } return say; };
const fill = (str, vars) => (vars ? str.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)) : str);
/** The script a language is written in: the interface sets type by it (CJK: wide tracking, no capitals; Latin and Cyrillic: small capitals, tight tracking). */
export const SCRIPT = { zh: 'cjk', 'zh-Hant': 'cjk', ja: 'cjk', ko: 'cjk' };
const HTML_LANG = { zh: 'zh-Hans', pt: 'pt-BR' };
const stamp = () => { if (typeof document !== 'undefined') { const h = document.documentElement; h.lang = HTML_LANG[lang] || lang; h.dataset.lang = lang; h.dataset.script = SCRIPT[lang] || 'latin'; } };
stamp();

/** An interface string in the current language. */
export function t(key, vars) {
  let v = TABLES[lang][key];
  if (v === undefined) { v = TABLES[BASE][key]; if (v === undefined) return miss(`key "${key}" (nor has ${BASE})`, key); if (lang !== BASE) miss(`key "${key}"`, 0); }
  return typeof v === 'function' ? v(vars || {}) : fill(v, vars);
}

const SMALL = new Set(['of', 'the', 'a', 'an', 'and', 'in', 'to', 'for', 'on', 'at', 'by']);
/** 'THE WARDEN OF THE BRIDGE' → 'The Warden of the Bridge' (what the data calls `sub`, as a name). */
// (words that are said as letters stay capitals: AFK, GG EZ, AGI, G.O.A.T., RNG …)
const KEEP = new Set(['AFK', 'GG', 'EZ', 'AGI', 'RNG', 'G.O.A.T.', 'NPC', 'AI', 'NG+', 'OP', 'DPS', 'SS', 'SSS']);      // (the style ranks too)
export const titled = (s) => String(s || '').split(' ').map((W, i) => { if (KEEP.has(W)) return W; const w = W.toLowerCase(); return i && SMALL.has(w) ? w : w.replace(/(^|-)([a-z])/g, (m, a, b) => a + b.toUpperCase()); }).join(' ');
const table = (name) => TABLES[lang][name] || {};

// ── what other files still say in Chinese: looked up by the Chinese itself
let BR = null;
function bridges() {
  if (BR) return BR; BR = { exact: {}, pats: [] };
  for (const [key, v] of Object.entries(ZH)) {
    const scope = key.split('.')[0]; if (!['b', 'bonus', 'combo'].includes(scope) || typeof v !== 'string') continue;
    if (!v.includes('{')) { (BR.exact[scope] = BR.exact[scope] || {})[v] = key; continue; }
    const names = []; const re = new RegExp('^' + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{(\w+)\\\}/g, (m, k) => { names.push(k); return k === 'n' ? '([\\d,.]+)' : '(.+?)'; }) + '$');
    BR.pats.push({ re, names, key, scope, fixed: v.replace(/\{\w+\}/g, '').length });
  }
  BR.pats.sort((a, b) => b.fixed - a.fixed);                              // the most particular first ('还差 {n} 金' before '{n} 金')
  return BR;
}

export const L = {
  get lang() { return lang; },
  /** 'cjk' or 'latin' (Latin and Cyrillic alike): how the interface sets type in the current language. */
  get script() { return SCRIPT[lang] || 'latin'; },
  /** Change the language now (the setting `lang` does this; a ?lang= in the address holds its own for the visit). */
  set(code) { if (!TABLES[code] || code === lang || held) return; lang = code; stamp(); for (const f of fns) f(lang); },
  /** The player picks a language (the settings page): it is kept, and it is spoken from now on whatever the address said. */
  choose(code) { if (!TABLES[code]) return; held = null; settings.set('lang', code); L.set(code); },
  on(fn) { fns.add(fn); return () => fns.delete(fn); },
  /** The game's data tables (data.js): the interface hands them over once, for the lookups below. */
  use(data) { D = data; },
  t,
  /** Capital first letter, where the language has capitals (a reason shown on its own rather than inside a sentence). */
  sentence(s) { s = String(s ?? ''); return lang === BASE ? s : s.charAt(0).toUpperCase() + s.slice(1); },

  /** { name, sub, desc, perk } of an item (an entry of data.js ITEMS). In Chinese `sub` is its small English line; in another language the name is that language's and `sub` is empty. */
  item(it) {
    if (!it) return { name: '', sub: '', desc: '', perk: '' };
    if (lang === BASE) return { name: it.name, sub: it.sub || '', desc: it.desc || '', perk: (it.perk && it.perk.text) || '' };
    const e = table('items')[it.id] || {}, own = it[lang] || {};
    return { name: own.name || e.name || (lang === 'en' && it.sub ? titled(it.sub) : miss(`item ${it.id}.name`, it.name)), sub: '',
      desc: own.desc || e.desc || (it.desc ? miss(`item ${it.id}.desc`, it.desc) : ''),
      perk: it.perk && it.perk.text ? own.perk || e.perk || miss(`item ${it.id}.perk`, it.perk.text) : '' };
  },
  /** { name, sub } of a foe: by its kind ('warden'), its entry in FOES, or anything carrying its Chinese `name` (what the fight writes into `hud.enemy`). */
  foe(x) {
    if (!x) return { name: '', sub: '' };
    let kind = typeof x === 'string' ? x : null, cfg = typeof x === 'string' ? D && (D.FOES[x] || D.ENEMIES[x]) : x;
    if (D && cfg) for (const [k, v] of Object.entries(D.FOES)) if (v === cfg || (!kind && v.name === cfg.name)) { kind = k; break; }
    if (!cfg) return { name: String(x), sub: '' };
    if (lang === BASE) return { name: cfg.name || '', sub: cfg.sub || '' };
    return { name: table('foes')[kind] || (lang === 'en' && cfg.sub ? titled(cfg.sub) : miss(`foe ${kind || cfg.name}`, cfg.name || '')), sub: '' };
  },
  /** { name, sub, desc } of a spell ({ id, name, sub, desc } as the interface lists them). */
  spell(sp) {
    if (!sp) return { name: '', sub: '', desc: '' };
    if (lang === BASE) return { name: sp.name, sub: sp.sub || '', desc: sp.desc || '' };
    const e = table('spells')[sp.id] || {};
    return { name: e.name || (lang === 'en' && sp.sub ? titled(sp.sub) : miss(`spell ${sp.id}.name`, sp.name)), sub: '', desc: e.desc || miss(`spell ${sp.id}.desc`, sp.desc || '') };
  },
  stat(id) { return lang === BASE ? (D ? D.STAT_NAME[id] : id) : table('stats')[id] || miss(`stat ${id}`, D ? D.STAT_NAME[id] : id); },
  statHelp(id) { return lang === BASE ? (D ? D.STAT_HELP[id] || '' : '') : table('statHelp')[id] || miss(`statHelp ${id}`, D ? D.STAT_HELP[id] || '' : ''); },
  slot(id) { return lang === BASE ? (D ? D.SLOT_NAME[id] : id) : table('slots')[id] || miss(`slot ${id}`, D ? D.SLOT_NAME[id] : id); },
  /** The slot as a heading over a list ("Blades"); in Chinese the same word as the slot. */
  slotMany(id) { return lang === BASE ? (D ? D.SLOT_NAME[id] : id) : table('slotsMany')[id] || L.slot(id); },
  element(id) { const e = D && D.ELEMENTS[id]; return lang === BASE ? (e ? e.name : id) : table('elements')[id] || miss(`element ${id}`, e ? e.name : id); },
  /** { name, sub } of a place (an entry of the world's `areas`: { name, sub }). */
  place(a) { if (!a) return { name: '', sub: '' }; if (lang === BASE) return { name: a.name, sub: a.sub || '' }; return { name: table('places')[a.sub] || (lang === 'en' && a.sub ? titled(a.sub) : miss(`place ${a.sub || a.name}`, a.name)), sub: '' }; },
  mood(name) { return { name: t('mood.' + name), sub: t('mood.' + name + '.sub') }; },
  /** The name of a pattern of swings, or of what else a hit may be called ({ id, name } as the fight sends it). */
  combo(c) { if (!c) return ''; if (lang === BASE) return c.name || ''; return table('combos')[c.id] || L.bridge(c.name || '', 'combo'); },
  /** Something said that carries its own English beside its Chinese ({ name | text, en }: a word from worn gear, a prompt): in the current language. */
  said(e) {
    if (!e) return ''; if (e.tpl && (TABLES[lang][e.tpl] !== undefined || TABLES[BASE][e.tpl] !== undefined)) return t(e.tpl, e.vars);      // (a word made of numbers: a template of each language)
    const zh = e.name ?? e.text ?? ''; if (lang === BASE) return zh; const own = e[lang];      // (an English word the gear carries itself is in capitals: given title case here)
    if (own) return own === own.toUpperCase() ? titled(own) : own;
    return (e.id && table('said')[e.id]) || L.bridge(zh);
  },
  /** What an item's property is called when it acts (the fight says { id, name }: the name of the item that has it). */
  perkName(e) { if (!e) return ''; if (lang === BASE || !D) return e.name || ''; const it = D.ITEMS.find((i) => i.perk && i.perk.id === e.id); return it ? L.item(it).name : L.bridge(e.name || ''); },

  /**
   * A string another file composed in Chinese (a notice from the fight or the treasure, a reason the save gives, the label
   * of a bonus), in the current language. It is recognised by its Chinese — the b.*, bonus.* and combo.* entries of
   * lang/zh.js, and the names of items, foes, patterns and spells. scope: which family to try first. What is not
   * recognised is returned as it came.
   */
  bridge(text, scope = 'b') {
    if (lang === BASE || text == null || text === '') return text ?? '';
    const s = String(text), B = bridges();
    for (const sc of [scope, 'b', 'bonus', 'combo']) { const k = B.exact[sc] && B.exact[sc][s]; if (k) return t(k); }
    if (D) {
      const it = D.ITEMS.find((i) => i.name === s); if (it) return L.item(it).name;
      for (const [k, v] of Object.entries(D.FOES)) if (v.name === s) return L.foe(k).name;
      const c = (D.RULES.combos || []).find((q) => q.name === s); if (c) return L.combo(c);
      for (const [id, sp] of Object.entries(D.SPELLS)) if (sp.name === s) return L.spell({ id, ...sp }).name;
    }
    for (const p of [...B.pats.filter((q) => q.scope === scope), ...B.pats.filter((q) => q.scope !== scope)]) {
      const m = p.re.exec(s); if (!m) continue;
      const vars = {}; p.names.forEach((n, i) => { vars[n] = n === 'name' || n === 'why' ? L.bridge(m[i + 1], scope) : m[i + 1]; });
      return t(p.key, vars);
    }
    return s;
  },
};

// the setting is the player's choice of language; choosing it takes effect at once
settings.on((k, v) => { if (k === 'lang') L.set(v); });
if (typeof window !== 'undefined') window.__lang = L;
