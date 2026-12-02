// Words that give a piece (items-extra.js): one posted where the game is followed (关注不迷路), one given to those who support
// its maker (老板大气). Only a digest of each word is kept here — SHA-256 of 'unstained-city:' and the word, its letters
// upper-cased and spaces, dashes and dots dropped — so the words themselves are not in the code. A word can be told to
// anyone; each player's save takes it once (state.js codes). A new word: node tools/code.mjs <word> <id> <item…>.
export const CODES = {
  '91858f54eefddf2266b0d775da4f7579787f2c43132cff045b2da777f8d63b63': { id: 'follow', items: ['h_follow'] },
  'c001492fbf17bcc58b9d0b41e6cb55531fb34a5e72a480eaef9c7f336be51817': { id: 'patron', items: ['r_patron'] },
};
export const norm = (s) => String(s || '').normalize('NFKC').toUpperCase().replace(/[\s\-_·.,，。]/g, '');
export async function digest(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('unstained-city:' + norm(s)));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
/** A word typed in: { ok, items } (given now), { why: 'used', items } (this save has it already), { why: 'bad' } or { why: 'empty' }. */
export async function redeem(game, text) {
  if (!norm(text)) return { why: 'empty' };
  let c = null; try { c = CODES[await digest(text)]; } catch { return { why: 'bad' }; }
  if (!c) return { why: 'bad' };
  return game.editMain((g) => {
    if (g.p.codes[c.id]) return { why: 'used', items: c.items };
    g.p.codes[c.id] = Date.now(); const got = c.items.filter((id) => g.grant(id));
    return { ok: true, items: c.items, got };
  });
}
