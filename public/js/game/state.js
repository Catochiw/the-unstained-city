// The pilgrim's profile: attributes, purse, inventory and worn gear, with every rule that changes them.
// Pure logic — no DOM, no three.js — so the interface and the combat only ever go through this object.
//
//   import { game } from './state.js';
//   game.on('change', () => redraw());        // any change at all (also: 'gold', 'equip', 'level', 'mastery', 'points')
//   game.total('attack')                      // attribute including gear
//   game.buy('w_ferry'); game.equip('w_ferry'); game.allocate('health');
//   const tally = game.reward({ xp: 150, gold: 260, bonuses: [...] });   // after a victory; returns what to show
import { ITEM, ITEMS, RULES, START, SLOTS, STATS } from './data.js';
import { t } from './lang.js';      // (only for the reasons given below: the interface shows them as they are)

const KEY = 'unstained-city.citadel.save.v1';

class Game {
  constructor() { this.handlers = new Map(); this.p = this.fresh(); this.load(); }

  fresh() {
    const inv = {}; for (const id of Object.values(START.equipped)) inv[id] = { xp: 0 };
    return { v: 1, level: 1, xp: 0, gold: START.gold, points: 0, stats: { health: 0, attack: 0, shield: 0, magic: 0 }, inv, equipped: { ...START.equipped },
      wins: {}, deaths: 0, seen: {}, blood: 1, beaten: {},        // blood: which run of the citadel this is; beaten: the foes felled in it (id → that run's number)
      potions: START.potions || 0, taken: {}, hp: null,
      found: {}, wishes: 0,
      runDeaths: 0, streak: 0, lives: 0, gachaN: 0,
      daily: {}, codes: {} };      // the daily challenge, day by day ({ tries, won, best }); words redeemed for a piece (codes.js)          // falls in this run; fights won in a row without falling; lives a charm has spent this run; victories since a charm last gave                                   // the citadel's hidden things that have been found (for good: they are not there again in a later run); coins thrown in the well          // draughts carried; what has been found along the road in this run (id → the run's number); life between fights (null: whole)
  }

  // ── events
  on(ev, fn) { if (!this.handlers.has(ev)) this.handlers.set(ev, new Set()); this.handlers.get(ev).add(fn); return () => this.handlers.get(ev).delete(fn); }
  emit(ev, data) { for (const fn of this.handlers.get(ev) || []) fn(data); if (ev !== 'change') for (const fn of this.handlers.get('change') || []) fn({ ev, data }); }

  // ── reading
  get level() { return this.p.level; }
  get gold() { return this.p.gold; }
  get points() { return this.p.points; }
  item(id) { return ITEM[id]; }
  owned(id) { return !!this.p.inv[id]; }
  itemXp(id) { return this.p.inv[id] ? this.p.inv[id].xp : 0; }
  mastered(id) { return this.owned(id) && this.p.inv[id].xp >= ITEM[id].xp; }
  equippedId(slot) { return this.p.equipped[slot] || null; }
  equipped(slot) { return ITEM[this.p.equipped[slot]] || null; }
  isEquipped(id) { return this.p.equipped[ITEM[id].slot] === id; }
  /** Points the worn gear adds to an attribute. */
  gear(stat) { let s = 0; for (const slot of SLOTS) { const it = this.equipped(slot); if (it) s += this.bonusOf(it, stat); } return s; }
  /**
   * What an item adds to an attribute — its bonus, and for the few that grow, what they have grown to: a knife that
   * gains with every foe ever felled, a blade that gains with every run, a small blade that is most of your best one.
   */
  bonusOf(it, stat) {
    let b = (it.bonus && it.bonus[stat]) || 0; const pk = it.perk; if (!pk || stat !== 'attack') return b;
    if (pk.id === 'knife') b += pk.per * Object.values(this.p.wins || {}).reduce((a, n) => a + n, 0);
    else if (pk.id === 'agi') b += pk.per * (this.blood - 1);
    else if (pk.id === 'worthy' && this.p.level < pk.level) b = 1;      // (only whoever is worthy lifts it: below its level it is a lump of iron)
    else if (pk.id === 'distill') { let best = 0; for (const id of Object.keys(this.p.inv)) { const o = ITEM[id]; if (o && o.slot === 'weapon' && !(o.perk && o.perk.id === 'distill')) best = Math.max(best, this.bonusOf(o, 'attack')); } b = Math.max(b, Math.round(best * pk.share)); }
    return b;
  }
  /** The pilgrim's own points in an attribute (the one everyone starts with, plus what has been spent). */
  own(stat) { return RULES.startPoints + (this.p.stats[stat] || 0); }
  /** The attribute in points: own + gear. (Life is points × RULES.hpPerPoint — see maxHealth.) */
  total(stat) { return this.own(stat) + this.gear(stat); }
  /** What `total(stat)` would be with `id` worn in its slot (for the comparison arrows in the shop). */
  totalWith(stat, id) { const it = ITEM[id], cur = this.equipped(it.slot); return this.total(stat) - (cur ? this.bonusOf(cur, stat) : 0) + this.bonusOf(it, stat); }
  /** The special property `id` of something worn (an item's `perk: { id, … }`), or null if nothing worn has it. */
  perk(id) { for (const slot of SLOTS) { const it = this.equipped(slot); if (it && it.perk && it.perk.id === id) return it.perk; } if (this.extra) for (const p of this.extra) if (p.id === id) return p; return null; }      // (extra: the daily challenge's rule of the day, worn by no piece)
  /**
   * The sum, over everything worn, of one of the qualities that add up from piece to piece — an item's
   * `aff: { critDmg, bleed, burst, vulnPer, soul, spirit, dmg, cut, regen, … }` (see builds.js): three pieces that each
   * give a little of the same thing give all of it together.
   */
  aff(k) { let s = 0; for (const slot of SLOTS) { const it = this.equipped(slot); if (it && it.aff && it.aff[k]) s += it.aff[k]; } return s; }
  /** How many pieces of one set (`set: 'sixiang'`) are worn. */
  setCount(set) { let n = 0; for (const slot of SLOTS) { const it = this.equipped(slot); if (it && it.set === set) n++; } return n; }
  /** How many foes have been felled in this run. */
  get felled() { return Object.keys(this.p.beaten || {}).length; }
  /** What the points come to in a fight. */
  get maxHealth() { return this.total('health') * RULES.hpPerPoint; }
  get attack() { return this.total('attack'); }
  get shieldPoints() { return this.total('shield'); }
  get magic() { return this.total('magic'); }
  /** Element carried by the weapon ({type, power}) or null; wards carried by the shield. */
  get strikeElem() { const w = this.equipped('weapon'); return (w && w.elem) || null; }
  /** The element the worn shield stops when blocking (an element id) or null. */
  get wardElem() { const s = this.equipped('shield'); return (s && s.ward) || null; }
  /** Spells of the worn ring: [[id, level], …]. */
  get spells() { const r = this.equipped('ring'); return (r && r.spells) || []; }
  /** { level, xp, need, frac } toward the next level. */
  levelProgress() { const need = RULES.levelXp(this.p.level); return { level: this.p.level, xp: this.p.xp, need, frac: this.p.level >= RULES.maxLevel ? 1 : Math.min(1, this.p.xp / need) }; }
  /** Items of a slot, shop order, each with its standing. */
  list(slot) {
    return ITEMS.filter((i) => i.slot === slot && (!i.secret || this.owned(i.id))).sort((a, b) => a.tier - b.tier || a.price - b.price).map((i) => ({ item: i, owned: this.owned(i.id), equipped: this.isEquipped(i.id), mastered: this.mastered(i.id),
      xp: this.itemXp(i.id), frac: this.owned(i.id) ? Math.min(1, this.itemXp(i.id) / i.xp) : 0, affordable: this.p.gold >= i.price }));
  }
  /** A quarter of the price; half once the item is mastered. */
  sellPrice(id) { return Math.floor(ITEM[id].price * (this.mastered(id) ? RULES.sellRatioMastered : RULES.sellRatio)); }

  // ── changing
  canBuy(id) { const it = ITEM[id]; if (!it) return { ok: false, why: t('b.noThing') }; if (this.owned(id)) return { ok: false, why: t('b.owned') }; if (this.p.gold < it.price) return { ok: false, why: t('b.short', { n: it.price - this.p.gold }) }; return { ok: true }; }
  buy(id) {
    const c = this.canBuy(id); if (!c.ok) return c;
    this.p.gold -= ITEM[id].price; this.p.inv[id] = { xp: (this.p.sold && this.p.sold[id]) || 0 };   // what an item taught you is not forgotten by selling it
    this.save(); this.emit('gold', this.p.gold); this.emit('buy', id); return { ok: true };
  }
  canSell(id) { if (!this.owned(id)) return { ok: false, why: t('b.noThing') }; if (this.isEquipped(id)) return { ok: false, why: t('b.beingWorn') }; if (ITEM[id].price <= 0) return { ok: false, why: t('b.worthless') }; return { ok: true }; }
  /** Selling keeps what the item taught you: it stays mastered if bought back, but its experience bar is kept, not refunded. */
  sell(id) {
    const c = this.canSell(id); if (!c.ok) return c;
    this.p.gold += this.sellPrice(id); this.p.sold = this.p.sold || {}; this.p.sold[id] = this.p.inv[id].xp; delete this.p.inv[id];
    this.save(); this.emit('gold', this.p.gold); this.emit('sell', id); return { ok: true };
  }
  equip(id) {
    if (!this.owned(id)) return { ok: false, why: t('b.noThing') };
    const slot = ITEM[id].slot; if (this.p.equipped[slot] === id) return { ok: true };
    this.p.equipped[slot] = id; this.save(); this.emit('equip', { slot, id }); return { ok: true };
  }
  allocate(stat, n = 1) {
    if (!STATS.includes(stat) || this.p.points < n) return { ok: false, why: t('b.noPoints') };
    this.p.stats[stat] += n; this.p.points -= n; this.save(); this.emit('points', this.p.points); return { ok: true };
  }
  /** Every point put into the attributes, taken back to be spent again (洗点). Returns how many came back. */
  respec() {
    const s = this.p.stats, n = STATS.reduce((a, k) => a + (s[k] || 0), 0); if (!n) return 0;
    for (const k of STATS) s[k] = 0; this.p.points += n; this.save(); this.emit('points', this.p.points); return n;
  }
  /**
   * Where the pilgrim last stood on solid ground in this run ([x, y, z, yaw]), so that the next visit begins there and not
   * at the headland. Forgotten when the run ends or is walked again from the start.
   */
  keepAt(a) {
    const at = a.map((v) => +(+v).toFixed(2)), o = this.p.at;
    if (o && o.blood === this.blood && Math.abs(o.at[0] - at[0]) < 0.05 && Math.abs(o.at[1] - at[1]) < 0.05 && Math.abs(o.at[2] - at[2]) < 0.05) return;
    this.p.at = { at, blood: this.blood }; this.save();
  }
  get resumeAt() { const o = this.p.at; return o && o.blood === this.blood && Array.isArray(o.at) ? o.at : null; }

  /**
   * Pay out a victory. `xp` is the fight's worth and each bonus adds to it; the total is split into five equal shares,
   * one per worn item. A mastered item wastes its share; the bearer gains exactly what the items took in.
   * Returns the tally for the result screen:
   *   { xpBase, bonuses:[{label, xp}], xpFight (base + bonuses), share, items:[{id, slot, before, after, max, gained, mastered, wasMastered}],
   *     xpTotal (what the bearer gained), gold, levelBefore, levelAfter, pointsGained, levelFrac:{before, after} }
   */
  reward({ xp = 0, gold = 0, bonuses = [], enemy = null } = {}) {
    const p = this.p, xpFight = Math.round(xp + bonuses.reduce((s, b) => s + (b.xp || 0), 0)), share = Math.round(xpFight / SLOTS.length);
    const items = []; let xpTotal = 0, points = 0;
    for (const slot of SLOTS) {
      const id = p.equipped[slot], it = ITEM[id]; if (!it) continue;
      const before = p.inv[id].xp, room = Math.max(0, it.xp - before), gained = Math.min(room, share), after = before + gained, done = room > 0 && after >= it.xp;
      p.inv[id].xp = after; xpTotal += gained; if (done) points += RULES.pointsPerMastery;
      items.push({ id, slot, before, after, max: it.xp, gained, mastered: done, wasMastered: room === 0 });
    }
    const levelBefore = p.level, fracBefore = this.levelProgress().frac;
    p.xp += xpFight;      // the pilgrim takes the whole of what the fight was worth; each piece worn takes its share too, until it is mastered
    while (p.level < RULES.maxLevel && p.xp >= RULES.levelXp(p.level)) { p.xp -= RULES.levelXp(p.level); p.level++; points += RULES.pointsPerLevel; }
    p.points += points; p.gold += gold;
    if (enemy) p.wins[enemy] = (p.wins[enemy] || 0) + 1;
    { const w = p.equipped.weapon; if (p.inv[w]) p.inv[w].wins = (p.inv[w].wins || 0) + 1; } p.streak = (p.streak || 0) + 1;      // (what the blade in hand has won; the run of victories without a fall)
    this.save();
    const tally = { xpBase: xp, bonuses, xpFight, xpEach: share, share, items, xpTotal, xpHero: xpFight, gold, levelBefore, levelAfter: p.level, pointsGained: points, levelFrac: { before: fracBefore, after: this.levelProgress().frac } };
    if (gold) this.emit('gold', p.gold);
    for (const it of items) if (it.mastered) this.emit('mastery', it.id);
    if (p.level > levelBefore) this.emit('level', p.level);
    if (points) this.emit('points', p.points);
    this.emit('reward', tally);
    return tally;
  }
  addGold(n) { this.p.gold += n; this.save(); this.emit('gold', this.p.gold); }
  died() { this.p.deaths++; this.p.runDeaths = (this.p.runDeaths || 0) + 1; this.p.streak = 0; this.save(); this.emit('death', this.p.deaths); }
  /** Fights the blade with this id has won. */
  itemWins(id) { return (this.p.inv[id] && this.p.inv[id].wins) || 0; }
  wins(enemy) { return this.p.wins[enemy] || 0; }
  /** Which run of the citadel this is (1 at first): every foe's rank follows it. */
  get blood() { return this.p.blood || 1; }
  /** A foe of this run has been felled (it stays down until the next run). */
  beat(id) { this.p.beaten[id] = this.blood; this.save(); this.emit('beat', id); }
  isBeaten(id) { return this.p.beaten[id] === this.blood; }
  /** The run is over (the last foe felled, or the pilgrim felled by it): the next begins, with everything kept but the foes back at their posts, stronger. */
  /** Walk this run again from the start: its foes return to their posts (the run's number, and everything the pilgrim has, stay). */
  restartBlood() { this.p.beaten = {}; this.p.taken = {}; this.p.hp = null; this.p.lives = 0; this.p.at = null; this.save(); this.emit('blood', this.blood); }
  nextBlood() { this.p.blood = this.blood + 1; this.p.beaten = {}; this.p.taken = {}; this.p.hp = null; this.p.runDeaths = 0; this.p.lives = 0; this.p.at = null; this.save(); this.emit('blood', this.p.blood); return this.p.blood; }
  // ── what is carried along the road
  get potions() { return this.p.potions || 0; }
  /** A healing draught found. No more than RULES.potionMax are carried: returns false if there is no room. */
  addPotion(n = 1) { if (this.potions >= RULES.potionMax) return false; this.p.potions = Math.min(RULES.potionMax, this.potions + n); this.save(); this.emit('potions', this.p.potions); return true; }
  usePotion() { if (this.potions <= 0) return false; this.p.potions--; this.save(); this.emit('potions', this.p.potions); return true; }
  /** Something along the road has been taken in this run (a chest opened, a purse picked up): it is gone until the next. */
  take(id) { this.p.taken[id] = this.blood; this.save(); }
  isTaken(id) { return this.p.taken[id] === this.blood; }
  /** An item found rather than bought. Returns false if it is already owned. */
  grant(id) { if (!ITEM[id] || this.owned(id)) return false; this.p.inv[id] = { xp: (this.p.sold && this.p.sold[id]) || 0 }; this.save(); this.emit('buy', id); return true; }
  /** One of the citadel's hidden things has been found (once and for all). */
  find(id) { this.p.found[id] = 1; this.save(); this.emit('found', id); }
  isFound(id) { return !!this.p.found[id]; }
  /** A coin for the well. Returns how many have been thrown in all. */
  wish() { this.p.wishes = (this.p.wishes || 0) + 1; this.save(); return this.p.wishes; }
  /** The pilgrim's life as it stands between fights (it is not given back for nothing): null when whole. */
  get hp() { return this.p.hp == null ? null : Math.min(this.p.hp, this.maxHealth); }
  keepHp(v) { const w = v >= this.maxHealth - 0.5 ? null : Math.max(1, Math.round(v)); if (w !== this.p.hp) { this.p.hp = w; this.save(); } }
  /** One-time notices ("seen" flags for tutorials). Returns true the first time. */
  first(flag) { if (this.p.seen[flag]) return false; this.p.seen[flag] = 1; this.save(); return true; }

  // ── keeping
  save() { if (this.borrowed) return; try { localStorage.setItem(KEY, JSON.stringify(this.p)); } catch { /* private mode: play on without saving */ } }
  /**
   * Play as another pilgrim for a while — the daily challenge's, with the day's gear and points: nothing of it is kept, and the
   * player's own save is set aside untouched. extra: properties worn by no piece (the rule of the day: perk() finds them too).
   */
  borrow(p, extra = null) { this.main = this.p; this.p = p; this.borrowed = true; this.extra = extra; }
  /** The player's own save, changed and kept now — also while another pilgrim is borrowed: fn(game) runs on it. */
  editMain(fn) {
    if (!this.borrowed) { const r = fn(this); this.save(); return r; }
    const was = this.p, ex = this.extra; this.p = this.main; this.borrowed = false; this.extra = null;
    try { const r = fn(this); this.save(); return r; } finally { this.main = this.p; this.p = was; this.borrowed = true; this.extra = ex; }
  }
  /** The player's own profile, to read (the borrowed one is this.p). */
  get home() { return this.borrowed ? this.main : this.p; }
  load() {
    try {
      const raw = localStorage.getItem(KEY); if (!raw) return false;
      const q = JSON.parse(raw); if (!q || q.v !== 1) return false;
      const f = this.fresh();
      this.p = { ...f, ...q, stats: { ...f.stats, ...q.stats }, equipped: { ...f.equipped, ...q.equipped }, inv: { ...q.inv }, wins: { ...q.wins }, seen: { ...q.seen }, blood: q.blood || 1, beaten: { ...(q.beaten || {}) }, taken: { ...(q.taken || {}) }, potions: q.potions ?? f.potions, hp: q.hp ?? null, found: { ...(q.found || {}) }, wishes: q.wishes || 0, daily: { ...(q.daily || {}) }, codes: { ...(q.codes || {}) } };
      // drop anything a later version no longer knows
      for (const id of Object.keys(this.p.inv)) if (!ITEM[id]) delete this.p.inv[id];
      for (const slot of SLOTS) if (!ITEM[this.p.equipped[slot]] || !this.p.inv[this.p.equipped[slot]]) { this.p.equipped[slot] = f.equipped[slot]; this.p.inv[f.equipped[slot]] = this.p.inv[f.equipped[slot]] || { xp: 0 }; }
      return true;
    } catch { return false; }
  }
  reset() { this.p = this.fresh(); this.save(); this.emit('reset'); }
  /** The save as the text of a file: everything kept, marked as what it is. */
  exportSave() { return JSON.stringify({ game: 'unstained-city.citadel', saved: new Date().toISOString(), save: this.p }); }
  /** A save brought back (exportSave's text, or a bare save): checked, kept, and read in. Returns '' or why it was refused. */
  importSave(text) {
    let q; try { q = JSON.parse(String(text || '').trim()); } catch { return 'parse'; }
    if (q && q.game === 'unstained-city.citadel' && q.save) q = q.save;
    if (!q || q.v !== 1 || typeof q.level !== 'number' || typeof q.inv !== 'object' || typeof q.equipped !== 'object') return 'format';
    const was = (() => { try { return localStorage.getItem(KEY); } catch { return null; } })();
    try { localStorage.setItem(KEY, JSON.stringify(q)); } catch { return 'storage'; }
    if (this.load()) return '';
    try { if (was) localStorage.setItem(KEY, was); } catch { /* as it was */ } this.load(); return 'format';
  }
}

export const game = new Game();
if (typeof window !== 'undefined') window.__game = game;
// opening the page with ?reset=1 starts the pilgrim over (level, gear, gold, the foes beaten); the mark is then taken off
// the address so that a later reload does not do it again
if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('reset') === '1') { game.reset(); const u = new URL(location.href); u.searchParams.delete('reset'); history.replaceState(null, '', u); }
