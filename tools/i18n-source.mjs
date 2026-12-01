// Everything the game says, in Chinese and English side by side, for translating into another language:
//   node tools/i18n-source.mjs            → out/i18n/source.json
// A language is then lang/<code>.js (see game/lang.js); tools/i18n-check.mjs <code> tells what it still lacks.
// The interface strings come from lang/en.js and lang/zh.js; the content (items, foes, spells, places, the words worn gear
// says) from the data — so the source is complete even where English falls back on an item's own `sub` or `en`.
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), G = ROOT + '/public/js/game/';
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} };
const D = await import(G + 'data.js');
const { EN } = await import(G + 'lang/en.js');
const { ZH } = await import(G + 'lang/zh.js');
const { WORDS } = await import(G + 'builds.js');
const { titled } = await import(G + 'lang.js');

// what worn gear says in a fight: duel.js SAY (not exported: read from the source) and builds.js WORDS
const duel = fs.readFileSync(G + 'duel.js', 'utf8'), m = duel.match(/const SAY = (\{[\s\S]*?\});\n/);
const SAY = m ? Function('return ' + m[1])() : {};
const world = JSON.parse(fs.readFileSync(ROOT + '/public/assets/world.json', 'utf8'));
const findAreas = (o, d = 0) => { if (!o || typeof o !== 'object' || d > 4) return null; if (Array.isArray(o.areas)) return o.areas; for (const v of Object.values(o)) { const r = findAreas(v, d + 1); if (r) return r; } return null; };

const ui = {};
for (const [k, v] of Object.entries(EN)) {
  if (k === '$name' || (v && typeof v === 'object')) continue;
  const z = ZH[k];
  ui[k] = typeof v === 'function' || typeof z === 'function'
    ? { fn: true, zh: typeof z === 'function' ? z.toString() : z, en: typeof v === 'function' ? v.toString() : v }
    : { zh: z, en: v };
}
const pair = (zhTable, enTable, ids) => Object.fromEntries(ids.map((id) => [id, { zh: zhTable[id], en: enTable[id] }]));
const src = {
  ui,
  stats: pair(D.STAT_NAME, EN.stats, Object.keys(D.STAT_NAME)),
  statHelp: pair(D.STAT_HELP, EN.statHelp, Object.keys(D.STAT_HELP)),
  slots: pair(D.SLOT_NAME, EN.slots, Object.keys(D.SLOT_NAME)),
  slotsMany: Object.fromEntries(Object.keys(D.SLOT_NAME).map((id) => [id, { zh: D.SLOT_NAME[id], en: EN.slotsMany[id] }])),
  elements: Object.fromEntries(Object.entries(D.ELEMENTS).map(([id, e]) => [id, { zh: e.name, en: EN.elements[id] }])),
  combos: Object.fromEntries([...D.RULES.combos.map((c) => [c.id, { zh: c.name, en: EN.combos[c.id] }]), ...Object.keys(EN.combos).filter((k) => !D.RULES.combos.some((c) => c.id === k)).map((k) => [k, { zh: ZH.combos ? ZH.combos[k] : undefined, en: EN.combos[k] }])]),
  foes: Object.fromEntries(Object.entries(D.FOES).map(([kind, f]) => [kind, { zh: f.name, en: EN.foes[kind] || titled(f.sub) }])),
  places: Object.fromEntries((findAreas(world) || []).map((a) => [a.sub, { zh: a.name, en: EN.places[a.sub] || titled(a.sub) }])),
  spells: Object.fromEntries(Object.entries(D.SPELLS).map(([id, s]) => [id, { zh: { name: s.name, desc: s.desc }, en: { name: (EN.spells[id] || {}).name || titled(s.sub), desc: (EN.spells[id] || {}).desc } }])),
  items: Object.fromEntries(D.ITEMS.map((it) => { const e = EN.items[it.id] || {}, own = it.en || {};
    return [it.id, { zh: { name: it.name, desc: it.desc || '', perk: (it.perk && it.perk.text) || '' }, en: { name: own.name || e.name || titled(it.sub), desc: own.desc || e.desc || '', perk: own.perk || e.perk || '' } }]; })),
  said: Object.fromEntries([...Object.entries(SAY), ...Object.entries(WORDS)].map(([id, [z, e]]) => [id, { zh: z, en: e }])),
};
const out = ROOT + '/out/i18n/source.json'; fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(src, null, 1));
const n = (o) => Object.keys(o).length;
console.log(`${out}: ui ${n(src.ui)} (functions ${Object.values(src.ui).filter((x) => x.fn).length}), items ${n(src.items)}, foes ${n(src.foes)}, places ${n(src.places)}, spells ${n(src.spells)}, said ${n(src.said)}, combos ${n(src.combos)}`);
