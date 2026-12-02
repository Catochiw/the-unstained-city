// A new word that gives a piece: prints the line to add to CODES in public/js/game/codes.js (only the word's digest goes there).
//   node tools/code.mjs <word> <id> <item> [item…]      e.g. node tools/code.mjs BIRD-7K2Q follow h_follow
// The same word, typed in the game in any case, with or without spaces or dashes, gives the same digest. An id is what a save
// remembers as taken: a new word with an id already used gives nothing to a player who took the old one.
import crypto from 'node:crypto';
const [word, id, ...items] = process.argv.slice(2);
if (!word || !id || !items.length) { console.error('node tools/code.mjs <word> <id> <item> [item…]'); process.exit(1); }
const norm = (s) => String(s).normalize('NFKC').toUpperCase().replace(/[\s\-_·.,，。]/g, '');
const hex = crypto.createHash('sha256').update('unstained-city:' + norm(word)).digest('hex');
console.log(`  '${hex}': { id: '${id}', items: [${items.map((i) => `'${i}'`).join(', ')}] },`);
