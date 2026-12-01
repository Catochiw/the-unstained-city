// What a language file still lacks, against everything the game says (out/i18n/source.json — tools/i18n-source.mjs):
//   node tools/i18n-check.mjs ja          (checks public/js/game/lang/ja.js)
// Missing interface keys and content entries, placeholders ({n}, {name} …) that went missing or appeared, values that are
// empty or still English/Chinese where they should not be, functions that throw. Exit code 1 when anything is wrong.
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), code = process.argv[2];
if (!code) { console.log('usage: node tools/i18n-check.mjs <code>'); process.exit(2); }
const src = JSON.parse(fs.readFileSync(ROOT + '/out/i18n/source.json', 'utf8'));
const mod = await import(ROOT + `/public/js/game/lang/${code}.js`), T = Object.values(mod).find((v) => v && typeof v === 'object' && v.$name);
if (!T) { console.log('no exported table with a $name'); process.exit(1); }
const bad = [], warn = [];
const holes = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(' ');
const str = (v) => typeof v === 'string' && v.trim().length > 0;
for (const [k, s] of Object.entries(src.ui)) {
  const v = T[k];
  if (v === undefined) { bad.push(`ui "${k}" missing`); continue; }
  if (s.fn) {
    if (typeof v !== 'function' && typeof v !== 'string') { bad.push(`ui "${k}" should be a function (or a string)`); continue; }
    if (typeof v === 'function') for (const n of [1, 2, 3, 5, 11, 21, 100]) { try { const r = v({ n, name: 'X', years: n, why: 'Y' }); if (!str(r)) bad.push(`ui "${k}"(${n}) gives nothing`); } catch (e) { bad.push(`ui "${k}"(${n}) throws: ${e.message}`); } }
    continue;
  }
  if (!str(v) && str(s.en)) { bad.push(`ui "${k}" empty`); continue; }
  if (typeof v === 'string' && holes(v) !== holes(s.en) && holes(v) !== holes(s.zh)) bad.push(`ui "${k}" placeholders ${holes(v) || '(none)'} ≠ ${holes(s.en) || '(none)'}`);
}
const flat = (name) => { const t = T[name] || {}; for (const id of Object.keys(src[name])) if (!str(t[id])) bad.push(`${name}.${id} missing`); };
['stats', 'statHelp', 'slots', 'slotsMany', 'elements', 'combos', 'foes', 'places', 'said'].forEach(flat);
for (const id of Object.keys(src.spells)) { const s = (T.spells || {})[id]; if (!s || !str(s.name) || !str(s.desc)) bad.push(`spells.${id} incomplete`); }
let same = 0;
for (const [id, s] of Object.entries(src.items)) {
  const t = (T.items || {})[id]; if (!t) { bad.push(`items.${id} missing`); continue; }
  for (const f of ['name', 'desc', 'perk']) { if (str(s.zh[f]) && !str(t[f])) bad.push(`items.${id}.${f} missing`); else if (str(t[f]) && (t[f] === s.en[f] && /[a-z]{4}/.test(t[f]) && !['en'].includes(code))) same++; }
}
if (same > 25) warn.push(`${same} item texts are word for word the English: untranslated?`);
const extra = Object.keys(T).filter((k) => !k.startsWith('$') && typeof T[k] !== 'object' && !(k in src.ui)); if (extra.length) warn.push(`keys the game does not use: ${extra.slice(0, 8).join(', ')}${extra.length > 8 ? ' …' : ''}`);
console.log(`${code} (${T.$name}): ${bad.length ? bad.length + ' problems' : 'complete'}${warn.length ? ' · ' + warn.join(' · ') : ''}`);
for (const b of bad.slice(0, 60)) console.log('  ' + b); if (bad.length > 60) console.log(`  … and ${bad.length - 60} more`);
process.exit(bad.length ? 1 : 0);
