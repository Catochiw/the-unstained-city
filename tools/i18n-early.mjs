// The first screen, before the game's modules have loaded, in every language: writes the EARLY and TOUCH tables inside
// public/index.html from game/lang/*.js ('page.title', 'page.laying', 'page.tip', 'page.hint'; 'page.touch.note').
//   node tools/i18n-early.mjs
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), LANG = ROOT + '/public/js/game/lang/', HTML = ROOT + '/public/index.html';
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} };
const early = {}, touch = {};
for (const f of fs.readdirSync(LANG).filter((f) => f.endsWith('.js')).sort()) {
  const code = f.slice(0, -3), mod = await import(LANG + f), T = Object.values(mod).find((v) => v && typeof v === 'object' && v.$name);
  if (!T) continue;
  if (code !== 'zh') early[code] = [T['page.title'], T['page.laying'], T['page.tip'], T['page.hint']].map((s) => String(s || ''));
  if (T['page.touch.note']) touch[code] = [T['page.touch.note']];      // (a phone or a tablet: a word on what the city weighs)
}
let html = fs.readFileSync(HTML, 'utf8');
const put = (name, obj) => { const re = new RegExp(`/\\*${name}\\*/[\\s\\S]*?/\\*/${name}\\*/`); if (!re.test(html)) throw new Error(`index.html: no /*${name}*/ table`); html = html.replace(re, () => `/*${name}*/${JSON.stringify(obj)}/*/${name}*/`); };
put('EARLY', early); put('TOUCH', touch);
fs.writeFileSync(HTML, html);
console.log(`index.html: first-screen words for ${Object.keys(early).length + 1} languages; phone words for ${Object.keys(touch).length}`);
