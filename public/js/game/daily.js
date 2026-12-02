// The daily challenge (每日挑战): one fight a day, the same for everyone. The date alone decides it — which foe of the road,
// at what rank, the five pieces the pilgrim wears and how their points are spent, and one rule for the day — so nothing is
// asked of a server and a link carries it whole:
//   ?daily              today, by the player's own calendar
//   ?daily=2026-12-03   that day (what a shared link carries)       &vs=<seconds>: a friend's time to beat
// While it is played the player's own save is set aside (state.js borrow) and nothing of the borrowed pilgrim is kept. A day's
// first win is written back to it: the day, some gold (as much as that foe gives in the player's own run), and on the 1st,
// 5th and 15th day won a piece made for it (items-extra.js). The fight is told as a row of squares (the blows met, in order),
// which a result can be shared with: no names, nothing given away.
import { RUN, ITEMS, ITEM, FOES, RULES, SLOTS, ARENA } from './data.js';

export const EPOCH = [2026, 12, 1];                      // daily #1
export const MILESTONES = [[1, 'r_checkin'], [5, 'h_attend'], [15, 'w_allnight']];
/** The rule of the day. perk: a property worn by no piece (state.js extra); engage(duel, game): done as each try begins; limit: seconds. */
export const DAY_RULES = [
  { id: 'wrath', perk: { id: 'ahead', wrath: 1 } },
  { id: 'mana', engage: (d) => { d.pl.magic = 1; } },
  { id: 'ease', perk: { id: 'ease', win: 0.1 } },
  { id: 'leech', perk: { id: 'leech', share: 0.1 } },
  { id: 'broke', perk: { id: 'broke', more: 0.5, vuln: 0 } },
  { id: 'roll', perk: { id: 'roll', iframes: 0.12, bonus: 0.5 } },
  { id: 'clock', hard: true, limit: 90 },
  { id: 'half', hard: true, engage: (d, g) => { d.pl.hp = Math.ceil(g.maxHealth * 0.5); } },
];
// pieces that would make a fixed fight dull or reach outside it (gold and experience it does not keep, gifts of other pieces)
const DULL = new Set(['toil', 'grind', 'fashion', 'pressf', 'ggez', 'nohit', 'gacha']);
// how strong the foe is by the day of the week (Sunday first): its rank also decides which of its patterns and tricks it has
const RANK_BY_DAY = [6, 2, 3, 3, 4, 4, 5];
const SQUARE = { G: '🟨', P: '🟩', D: '🟦', B: '⬜', H: '🟥' };

// ── days
const pad2 = (n) => String(n).padStart(2, '0');
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export function parseKey(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return dateKey(d) === s ? s : null; }
const ymd = (key) => key.split('-').map(Number);
const utc = (key) => { const [y, m, d] = ymd(key); return Date.UTC(y, m - 1, d); };
export const dayIndex = (key) => Math.round((utc(key) - Date.UTC(EPOCH[0], EPOCH[1] - 1, EPOCH[2])) / 86400000);
export const dayNumber = (key) => dayIndex(key) + 1;
export const shiftKey = (key, n) => { const d = new Date(utc(key) + n * 86400000); return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`; };
export const mmss = (s) => { const v = Math.max(0, Math.round(s || 0)); return `${Math.floor(v / 60)}:${pad2(v % 60)}`; };

// ── chance, the same everywhere
function hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = hash(seed); return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
function shuffle(r, xs) { const a = xs.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/** A piece for a slot at a tier: one of the shop's, a property of its own more often than not, none at odds with the day's rule. */
function pickItem(key, slot, T, rule) {
  const r = rng(`${key}:${slot}:${T}`), ok = (i) => i.slot === slot && !i.secret && !i.token && i.price > 0 && (!i.perk || (!DULL.has(i.perk.id) && !(rule.perk && i.perk.id === rule.perk.id)));
  let pool = []; for (let d = 0; d < 10 && !pool.length; d++) pool = ITEMS.filter((i) => ok(i) && Math.abs(i.tier - T) === d);
  if (slot === 'ring') { const sp = pool.filter((i) => i.spells && i.spells.length); if (sp.length && (rule.id === 'mana' || r() < 0.7)) pool = sp; }
  const withPerk = pool.filter((i) => i.perk); if (withPerk.length && r() < 0.65) pool = withPerk;
  return pick(r, pool).id;
}
/** Points spent as a pilgrim of that level would: life and the blade, some to the shield; magic where the ring has spells. lean: 0–2, more to the blade. */
function alloc(pts, spells, lean = 0) {
  const k = spells ? { health: 0.36, attack: 0.32, shield: 0.12, magic: 0.2 } : { health: 0.42, attack: 0.38, shield: 0.15, magic: 0.05 }; k.health -= 0.12 * lean; k.attack += 0.12 * lean;
  const s = { health: Math.round(pts * k.health), attack: Math.round(pts * k.attack), shield: Math.round(pts * k.shield), magic: 0 }; s.magic = Math.max(0, pts - s.health - s.attack - s.shield); return s;
}
const bonus = (ids, stat) => ids.reduce((a, id) => a + ((ITEM[id].bonus || {})[stat] || 0), 0);

/**
 * The day's fight. Its gear is fitted to its foe: of every tier, the five pieces chosen for that tier and the level that goes
 * with them, the set whose numbers come nearest to some thirty cuts to fell the foe and seven or eight of its blows to fall
 * (patterns, guard breaks and crits make it go quicker than that; a rule that makes the day harder leaves more life).
 */
export function dailyConfig(key) {
  const i = dayIndex(key), week = Math.floor(i / 7), order = shuffle(rng('week:' + week), RUN.map((x) => x.id));
  const enc = order[((i % 7) + 7) % 7], def = RUN.find((x) => x.id === enc), E = FOES[def.foe], [y, m, d] = ymd(key);
  const r = rng('day:' + key), wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay(), base = RANK_BY_DAY[wd], rank = base + (def.up || 0);
  const rule = base <= 3 && r() < 0.35 ? pick(r, DAY_RULES.filter((x) => x.hard)) : pick(r, DAY_RULES.filter((x) => !x.hard));      // (a harder rule only on the easier days)
  // each tier's five pieces, and around the level that goes with them a few levels either way (its points spent alike); the
  // set kept is the one whose fight comes nearest to 22–36 cuts and 6–11 of the foe's blows (a harder rule: a little more life)
  const hpFoe = E.hp(rank), dmgFoe = E.damage(rank), lo = rule.hard ? 7 : 6, hi = rule.hard ? 12 : 11;
  let best = null;
  for (let T = 1; T <= 10; T++) {
    const eq = {}; for (const slot of SLOTS) eq[slot] = pickItem(key, slot, T, rule);
    const ids = Object.values(eq), spells = !!(ITEM[eq.ring].spells || []).length;
    for (let level = Math.max(1, 4 * T - 6); level <= Math.min(RULES.maxLevel, 4 * T + 14); level += 2) for (let lean = 0; lean <= 2; lean++) {
      const pts = (level - 1) * RULES.pointsPerLevel + 4, stats = alloc(pts, spells, lean);
      const atk = RULES.startPoints + stats.attack + bonus(ids, 'attack'), hp = (RULES.startPoints + stats.health + bonus(ids, 'health')) * RULES.hpPerPoint;
      const cuts = hpFoe / atk, blows = hp / dmgFoe;
      const score = 1.5 * (cuts < 22 ? Math.log(22 / cuts) : cuts > 36 ? Math.log(cuts / 36) : 0) + (blows < lo ? Math.log(lo / blows) : blows > hi ? 0.6 * Math.log(blows / hi) : 0) + 0.004 * Math.abs(level - (4 * T + 2));
      if (!best || score < best.score) best = { T, level, stats, equipped: eq, cuts, blows, score };
    }
  }
  return { key, n: dayNumber(key), weekday: wd, enc, foe: def.foe, last: !!def.last, rank, rule: rule.id, level: best.level, stats: best.stats, equipped: best.equipped, tier: best.T, est: { cuts: Math.round(best.cuts), blows: +best.blows.toFixed(1) } };
}
export const ruleOf = (cfg) => DAY_RULES.find((x) => x.id === cfg.rule);

/** The borrowed pilgrim of the day: fresh, then the day's level, points and gear; the player's own tutorial notices stay seen. */
export function profileFor(cfg, p, seen = {}) {
  Object.assign(p, { level: cfg.level, xp: 0, gold: 0, points: 0, stats: { ...cfg.stats }, inv: {}, equipped: { ...cfg.equipped }, potions: 0, hp: null, seen: { ...seen }, daily: {}, codes: {} });
  for (const id of Object.values(cfg.equipped)) p.inv[id] = { xp: 0 };
  return p;
}
/** Days won in a row, ending with this one (or the day before it, if this one is not won yet). */
export function streakOf(days, key) { let n = 0, k = days[key] && days[key].won ? key : shiftKey(key, -1); while (days[k] && days[k].won) { n++; k = shiftKey(k, -1); } return n; }
export const winsOf = (days) => Object.values(days || {}).filter((x) => x && x.won).length;

/** The fight told as squares, ten to a row (no more than four rows): perfect parry, parry, dodge, block, struck. */
export function squares(strip, max = 40) { const s = [...String(strip || '')].slice(0, max).map((c) => SQUARE[c] || ''), rows = []; for (let i = 0; i < s.length; i += 10) rows.push(s.slice(i, i + 10).join('')); return rows; }

/**
 * The day being played: counts each try, writes down the blows met as squares, keeps the rule's clock, and at the end of a
 * try writes what is to be kept into the player's own save.
 */
export class Daily {
  /** From the address (?daily[=date][&vs=seconds]): the day, the borrowed pilgrim (put on at once), and the friend's time. */
  static fromQuery(Q, game) {
    const key = parseKey(Q.get('daily')) || dateKey(), cfg = dailyConfig(key), rule = ruleOf(cfg), vs = +Q.get('vs');
    game.borrow(profileFor(cfg, game.fresh(), game.p.seen), rule.perk ? [rule.perk] : null);
    return new Daily(cfg, game, vs > 0 && vs < 36000 ? vs : null);
  }
  constructor(cfg, game, vs = null) { this.cfg = cfg; this.rule = ruleOf(cfg); this.game = game; this.vs = vs; this.duel = null; this.strip = ''; this.tries = 0; this.last = null; this.today = key2day(game, cfg.key); }
  /** The fight is ready: the day's foe and rank, and the blows met. */
  attach(duel, bus) {
    this.duel = duel; duel.fixRank = this.cfg.rank; duel._want = this.cfg.enc;
    // the day's foe in the Proving Ground, a place of its own off the road (data.js ARENA; gen/level/arena.js) — where the
    // world loaded has it: until it is baked in, at the foe's own post on the road
    if (ARENA && duel.ctx.world && duel.ctx.world.info && duel.ctx.world.info.arena) {
      const def = { id: ARENA.id, foe: this.cfg.foe, at: ARENA.at, yaw: ARENA.yaw, rest: ARENA.stand, arena: true }, e = { def, cfg: FOES[def.foe], foe: null, state: 'none', dist: 1e9, blocker: { x: def.at[0], z: def.at[2], r: -1, y: -99, top: -99 }, glowMats: [], glowBase: [] };
      duel.encs.push(e); duel.ctx.player.blockers.push(e.blocker); duel._want = this.cfg.enc = ARENA.id;
    }
    bus.on('engage', () => this.onEngage());
    bus.on('parry', (e) => this.mark(e.grade === 'great' ? 'G' : 'P')); bus.on('evade', () => this.mark('D'));
    bus.on('block', () => this.mark('B')); bus.on('hurt', (e) => { if (!e.blocked) this.mark('H'); });
  }
  mark(c) { if (this.duel && this.duel.mode === 'duel' && this.strip.length < 120) this.strip += c; }
  onEngage() {
    const d = this.duel, g = this.game; this.strip = ''; this.tries++; this.last = null;
    if (this.rule.engage) this.rule.engage(d, g);
    g.editMain((m) => { const day = m.p.daily[this.cfg.key] || (m.p.daily[this.cfg.key] = {}); day.tries = (day.tries || 0) + 1; });
    this.today = key2day(g, this.cfg.key);
  }
  /** Each frame: the rule's clock (when there is one), as the fight's own count of seconds. Seconds left, or null. */
  update() {
    const d = this.duel; if (!d || !this.rule.limit) return null;
    const left = this.rule.limit - (d.stats ? d.stats.t : 0);
    if (d.mode === 'duel' && left <= 0 && d.warden && d.warden.alive) { this.timeUp = true; d.defeat(); }
    return left;
  }
  get left() { return this.rule.limit && this.duel ? Math.max(0, this.rule.limit - this.duel.stats.t) : null; }
  /**
   * A try is over. Won: the day is written into the player's own save; the first time, with its gold and the pieces its
   * count of days brings. Returns what the result shows and what a share says.
   */
  finish(won) {
    const d = this.duel, s = d.stats, key = this.cfg.key, time = s.t, up = (RUN.find((x) => x.id === this.cfg.enc) || {}).up || 0, timeUp = !!this.timeUp; this.timeUp = false;
    const rec = { won, time, timeUp, tries: (this.today && this.today.tries) || this.tries, strip: this.strip, parries: s.parries, great: s.great, dodges: s.dodges, blocks: s.blocks, hurts: s.hurts, first: false, gold: 0, items: [] };
    if (won) Object.assign(rec, this.game.editMain((m) => {
      const day = m.p.daily[key] || (m.p.daily[key] = {}), first = !day.won; day.won = true; day.best = Math.min(day.best ?? 1e9, Math.round(time * 10) / 10);
      if (!first) return { first: false, best: day.best };
      const gold = Math.round(FOES[this.cfg.foe].gold(m.blood + up) / 10) * 10; m.addGold(gold);
      const wins = winsOf(m.p.daily), items = MILESTONES.filter(([n, id]) => wins >= n && m.grant(id)).map(([, id]) => id);
      return { first: true, gold, items, best: day.best };
    }));
    this.today = key2day(this.game, key); const days = this.game.home.daily || {};
    rec.streak = streakOf(days, key); rec.wins = winsOf(days); rec.best = this.today && this.today.best;
    this.last = rec; return rec;
  }
  /** The address of this day (a won try carries its time, for whoever opens it to beat). */
  url(site, rec = this.last) { return `${site}?daily=${this.cfg.key}${rec && rec.won ? `&vs=${Math.round(rec.time)}` : ''}`; }
}
function key2day(game, key) { const o = game.home.daily || {}; return o[key] ? { ...o[key] } : null; }
