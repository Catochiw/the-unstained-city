// Bundled Chinese / Japanese / Korean type for machines without the system serifs the interface asks for first (Windows,
// Linux, Android): Noto Serif SC / TC / JP / KR (SIL Open Font License 1.1), cut down by Google Fonts to exactly the
// characters the game says in that language, in a few files each, declared with the code points each holds (unicode-range)
// so that a page fetches only what it shows — and only where the system fonts before them in the stack are missing.
//   node tools/fonts-cjk.mjs [zh zh-Hant ja ko]       (downloads from fonts.googleapis.com / fonts.gstatic.com)
// Writes public/assets/fonts/noto-serif-<script>-<n>.woff2 and the @font-face rules between /*CJK-FONTS*/ markers in style.css.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), PUB = ROOT + '/public/', FONTS = PUB + 'assets/fonts/';
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} };
const FAMILY = { zh: ['Noto Serif SC', 'UI Serif SC', 'sc'], 'zh-Hant': ['Noto Serif TC', 'UI Serif TC', 'tc'], ja: ['Noto Serif JP', 'UI Serif JP', 'jp'], ko: ['Noto Serif KR', 'UI Serif KR', 'kr'] };
const codes = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(FAMILY);
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const D = await import(PUB + 'js/game/data.js');

/** Every character a language's text uses: its table (interface and content), and for Chinese the data itself. */
async function charsOf(code) {
  const set = new Set(), add = (v) => { if (typeof v === 'string') for (const ch of v) set.add(ch); else if (typeof v === 'function') add(v.toString()); else if (v && typeof v === 'object') Object.values(v).forEach(add); };
  const f = PUB + `js/game/lang/${code}.js`; if (fs.existsSync(f)) { const mod = await import(f); add(Object.values(mod).find((v) => v && v.$name)); }
  if (code === 'zh') { add(D.ITEMS.map((i) => [i.name, i.desc, i.perk && i.perk.text])); add(Object.values(D.FOES).map((x) => x.name)); add(Object.values(D.SPELLS).map((s) => [s.name, s.desc])); add([D.STAT_NAME, D.STAT_HELP, D.SLOT_NAME]); add(Object.values(D.ELEMENTS).map((e) => e.name)); add(D.RULES.combos.map((c) => c.name)); add(fs.readFileSync(PUB + 'index.html', 'utf8')); add(fs.readFileSync(PUB + 'js/game/duel.js', 'utf8')); add(fs.readFileSync(PUB + 'js/game/builds.js', 'utf8')); add(fs.readFileSync(PUB + 'assets/world.json', 'utf8')); }
  return [...set].filter((ch) => ch.codePointAt(0) > 0x2000).sort();      // (Latin, figures and common punctuation come from the Latin serif before it)
}
const css = []; let total = 0;
for (const code of codes) {
  const [family, as, tag] = FAMILY[code]; if (!family) continue;
  const chars = await charsOf(code); if (!chars.length) { console.log(`${code}: nothing to set`); continue; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `font-${tag}-`)), parts = [];
  for (let i = 0; i < chars.length; i += 400) parts.push(chars.slice(i, i + 400));      // (a longer list makes the address too long, and Google answers for only part of it)
  for (const f of fs.readdirSync(FONTS)) if (f.startsWith(`noto-serif-${tag}-`)) fs.unlinkSync(FONTS + f);      // (the last cut of it)
  parts.forEach((part, n) => {
    const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@400&text=${encodeURIComponent(part.join(''))}`;
    const sheet = execFileSync('curl', ['-s', '-A', UA, url], { encoding: 'utf8' }), src = (sheet.match(/url\((https:\/\/fonts\.gstatic\.com[^)]+)\)/) || [])[1];
    if (!src) throw new Error(`${code} part ${n}: no font in the answer: ${sheet.slice(0, 200)}`);
    const file = path.join(tmp, `${n}.woff2`); execFileSync('curl', ['-s', '-o', file, src]);
    if (fs.readFileSync(file).subarray(0, 4).toString('latin1') !== 'wOF2') throw new Error(`${code} part ${n}: not a woff2 font`);
    const name = `noto-serif-${tag}-${n}.woff2`; fs.copyFileSync(file, FONTS + name); const size = fs.statSync(FONTS + name).size; total += size;
    if (size < part.filter((ch) => ch.codePointAt(0) >= 0x3400).length * 60) throw new Error(`${code} part ${n}: ${size} bytes for ${part.length} characters — the request was cut short`);
    const range = part.map((ch) => 'U+' + ch.codePointAt(0).toString(16).toUpperCase()).join(', ');
    css.push(`@font-face { font-family: "${as}"; src: url("assets/fonts/${name}") format("woff2"); font-weight: 400; font-style: normal; font-display: swap; unicode-range: ${range}; }`);
    console.log(`${code}: ${name} ${part.length} characters, ${(size / 1024).toFixed(0)} KB`);
  });
}
let style = fs.readFileSync(PUB + 'style.css', 'utf8');
const block = `/*CJK-FONTS*/\n/* Noto Serif SC / TC / JP / KR (SIL Open Font License 1.1; assets/fonts/LICENSES.md), cut to the game's own characters by\n   tools/fonts-cjk.mjs */\n${css.join('\n')}\n/*/CJK-FONTS*/`;
style = /\/\*CJK-FONTS\*\/[\s\S]*?\/\*\/CJK-FONTS\*\//.test(style) ? style.replace(/\/\*CJK-FONTS\*\/[\s\S]*?\/\*\/CJK-FONTS\*\//, () => block) : style.replace(/(@font-face \{ font-family: "UI Serif";[^\n]*\n)(?![\s\S]*@font-face \{ font-family: "UI Serif";)/, (m) => m + block + '\n');
fs.writeFileSync(PUB + 'style.css', style);
console.log(`${css.length} files, ${(total / 1024 / 1024).toFixed(2)} MB in all`);
