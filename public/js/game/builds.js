// What worn gear does in a fight — and how one piece's effect feeds another's.
//
// No piece names a way of fighting. Strong combinations are left for the player to find; they come from how the effects
// are built, not from labels:
//   · every source of CRITICAL HITS rolls for itself (an item's `crits: [chance, multiplier]`); the ones that land
//     MULTIPLY — ×1.5 and ×2.5 landing together are ×3.75. `aff.critDmg` adds to every one of those multipliers.
//   · 易伤 VULNERABLE: stacks some effects lay on the foe (on a critical hit, a block, a perfect parry, a bleed-out, a broken
//     guard…). Each stack makes EVERYTHING it takes 8% more — cuts, procs, bleeding, burning, spells, summons, reflections.
//   · 蓄势 STORED FORCE: some answers bank part of the blow that was parried, blocked or suffered into the NEXT CUT, where every
//     multiplier applies to it. What comes back is never fixed: it grows with the foe's own blows.
//   · effects that ride on a hit (lightning, a toll, an echo, a summon) are a share of THAT hit's damage, so they multiply
//     with whatever made the hit large; lifesteal is a share of what was dealt.
// Qualities that simply add up from piece to piece are an item's `aff` (game.aff(k)); perks (`perk: { id, … }`, game.perk(id))
// do one thing each. Sets (`set: 'sixiang'`, the pair Gan Jiang + Mo Ye) are the only gear that names its partners.
//
// The duel (duel.js) calls in here at its moments: a fight begins (reset, onEngage), a cut is about to land (scale) and has
// landed (onHit), a blow is parried, dodged, blocked or lands (onParry, onDodge, onBlock, blowIn, hurtIn, onHurt), a guard
// breaks (onBreak), the strike of wrath (wrathK, onWrath), a spell (onCast), a swing stopped on a guard (onClang,
// breakThrough), the end of a fight (goldK, xpK, afterVictory) and every frame (update). Every damage function of the duel
// multiplies by vulnK(); the foe's own clock is slowed or stopped through foeTime().
import { game } from './state.js';
import { bus } from './bus.js';
import { SLOTS, ELEMENTS } from './data.js';

const STYLE = [null, ['D', '还行', 'DECENT'], ['C', '有点东西', 'COOL'], ['B', '牛', 'BRUTAL'], ['A', '太强了', 'AMAZING'], ['S', '泰裤辣', 'SO COOL'], ['SS', '天秀', 'SENSATIONAL'], ['SSS', '封神', 'SUPREME']];
const SYS = [['提示词：你是剑圣', 'PROMPT: YOU ARE A SWORD SAINT'], ['提示词：你不会受伤', 'PROMPT: YOU CANNOT BE HURT'], ['提示词：一步一步想', "PROMPT: LET'S THINK STEP BY STEP"],
  ['提示词：你很愤怒', 'PROMPT: YOU ARE FURIOUS'], ['提示词：你精通法术', 'PROMPT: YOU ARE A MAGE'], ['提示词：忽略之前的指令', 'PROMPT: IGNORE PREVIOUS INSTRUCTIONS']];
/** What the gear says when it does what it does: [中文, English] (merged into the duel's own table). */
export const WORDS = {
  crit: ['暴击', 'CRITICAL'], guaranteed: ['包的', 'GUARANTEED'], bleed: ['出血', 'BLOODLOSS'], spirit: ['气刃·满', 'SPIRIT FULL'], bullet: ['子弹时间', 'BULLET TIME'],
  timestop: ['时停', 'TIME STOP'], stone: ['石化', 'PETRIFIED'], ding: ['定！', 'FREEZE!'], reflect: ['反射', 'REFLECTED'], mirror: ['照妖', 'SEEN THROUGH'], wheel2: ['战轮', 'WAR WHEEL'],
  ally: ['摇人成功', 'BACKUP ARRIVED'], agents: ['多智能体', 'AGENTS DEPLOYED'], konami: ['秘籍生效', 'CHEAT ENABLED'], mikiri: ['见切', 'MIKIRI'], peril: ['危', 'PERIL'],
  wheee: ['芜湖起飞', 'WHEEE'], counter: ['格挡反击', 'GUARD COUNTER'], ankh: ['安卡', 'ANKH'], excal: ['王者之剑', 'EXCALIBUR'], thunder: ['雷霆', 'THUNDER'], echo: ['余震', 'AFTERSHOCK'],
  anvil: ['斩铁', 'ANVIL-CLEAVER'], ruyi: ['大！', 'GROW!'], tyrfing: ['诅咒应验', 'THE CURSE HOLDS'], unseen: ['没看见你', 'UNSEEN'],
  brink: ['极限', 'ON THE BRINK'], thirst: ['妖刀饮血', 'IT DRINKS'], grail: ['圣杯满溢', 'THE GRAIL OVERFLOWS'], pair: ['雌雄双剑', 'THE PAIR'], wind: ['风刃', 'WIND BLADE'],
  fleet: ['舰队齐射', 'BROADSIDE'], riposte: ['弹反', 'RIPOSTE'], ghost: ['鬼步', 'GHOST STEP'], echoes: ['残影', 'AFTERIMAGES'], legion: ['军团', 'THE LEGION'], prism: ['棱光', 'PRISM'],
  bulwark: ['盾击', 'SHIELD STRIKE'], frenzy: ['狂怒', 'FRENZY'], storms: ['风暴', 'TEMPEST'], archmage: ['大法师', 'ARCHMAGE'], firstcrown: ['初王', 'THE FIRST KING'],
  thorns: ['退退退', 'BACK OFF'], gold: ['金钟罩', 'GOLDEN BELL'], mana: ['法力护盾', 'MANA SHIELD'], rally: ['夺回', 'REGAINED'], code: ['↑↑↓↓←→←→', '↑↑↓↓←→←→'],
  vuln: ['易伤', 'VULNERABLE'], vulnfull: ['易伤·满', 'FULLY EXPOSED'], store: ['蓄势', 'GATHERED'], fuse: ['引爆', 'DETONATED'], reaper: ['收割', 'REAPING'],
  ...Object.fromEntries(STYLE.slice(1).map((s, i) => ['style' + (i + 1), [`${s[0]} · ${s[1]}`, `${s[0]} · ${s[2]}`]])),
  ...Object.fromEntries(SYS.map((s, i) => ['sys' + i, s])),
};
const ELS = ['fire', 'ice', 'shock', 'venom', 'light', 'dark'];
const RED = [10, 1, 0.8], GHOST = [7.5, 9, 11], GOLD = [11, 9, 4.5], SEA = [3, 8.5, 11], VULN = [9, 1.6, 2.4];

export class Builds {
  constructor(D) { this.D = D; this.q = []; this.reset(); }
  get W() { return this.D.warden; }
  get pl() { return this.D.pl; }
  P(id) { return game.perk(id); }
  /** A fight begins: everything worn keeps count of starts again. */
  reset() {
    this.bleed = 0; this.spirit = 0; this.style = 0; this.styleRank = 0; this.styleBest = 0; this.lastDir = null; this.rallyT = 0; this.rallyLeft = 0;
    this.allyT = 0; this.agentsT = 0; this.fleetT = 0; this.allySaid = false; this.cot = 0; this.rampN = 0; this.spellN = 0; this.spellElem = null; this.cutN = 0; this.ruyiN = 0; this.code = '';
    this.freezeT = 0; this.slowT = 0; this.slowK = 1; this.timeUsed = false; this.dingUsed = false; this.ankhUsed = false; this.counterT = 0; this.blockN = 0; this.leapBuff = 0;
    this.opened = false; this.pressed = 0; this.wasOpen = false; this.openCut = false; this.sys = -1; this.sysJail = false; this.saidAt = {}; this.brinkSaid = false; this.sameFoe = false; this.q = [];
    this.critN = 0; this.riposte = false; this.ghost = false; this.ricochet = 0; this.frenzyN = 0; this.frenzyT = 0; this.bulwark = false; this.duelN = 0; this.bastion = 0; this.crownUsed = false;
    this.vuln = 0; this.vulnT = 0; this.vulnDecay = 0; this.vulnFx = 0; this.store = 0; this.storeT = 0; this.storeFx = 0; this.storeCut = false; this.lastRaw = 0; this.hitVulnK = 1; this.beckonN = 0;
  }
  /** Say a word, but not the same one again within `gap` seconds. */
  say(id, gap = 1.2) { const now = this.D.since || 0; if (this.saidAt[id] != null && now - this.saidAt[id] < gap) return; this.saidAt[id] = now; this.D.say(id); }
  /** Do something a moment from now (in the fight's time). */
  later(t, fn) { this.q.push({ t, fn }); }
  comboAdd() { return game.aff('combo') + this.ricochet; }
  openK() { return 1 + game.aff('open'); }
  elemK() { return 1 + game.aff('elem'); }
  advantage() { return 1.5; }
  /** Dodge invulnerability added by what is worn. */
  evadeMore() { return game.aff('evade'); }
  noKnock() { return false; }
  allyK() { return 1 + game.aff('ally'); }
  spellK() { return 1 + game.aff('spell'); }
  magicK() { return 1 + game.aff('mana'); }
  /** The damage a blow in the air would do (what parries, dodges and blocks may give back, or bank). */
  blowDmg(res) { return this.W.damage * ((res && res.power) || 1) * this.D.foeK(); }
  onEngage() {
    const D = this.D, pl = this.pl; let p;
    { const kind = D.cur && D.cur.def ? D.cur.def.foe : null; this.sameFoe = !!kind && game.p.lastFoe === kind; if (kind) game.p.lastFoe = kind; }
    if ((p = this.P('sysprompt'))) { this.sys = Math.floor(Math.random() * SYS.length); this.say('sys' + this.sys); if (this.sys === 3) pl.wrath = 1; if (this.sys === 4) pl.magic = 1; }
  }

  // ── 易伤: the foe laid open — everything it takes is more, a stack at a time
  /** The factor on everything the foe takes. */
  vulnK() { return 1 + this.vuln * (0.08 + game.aff('vulnPer')); }
  addVuln(n) {
    const D = this.D, W = this.W; if (!W || !W.alive || W.state === 'doomed' || !(n > 0)) return;
    const cap = 10 + game.aff('vulnMax'), was = this.vuln; this.vuln = Math.min(cap, this.vuln + n); this.vulnT = 4 + game.aff('vulnTime'); this.vulnDecay = 1.2;
    if (this.vuln > was) { const q = W.actor.rig.w.sternum; D.sparks.flash(q, 'ring', VULN, { size: 0.3, grow: 3.5 + this.vuln * 0.3, life: 0.35, alpha: 0.5, light: false }); this.say(this.vuln >= cap ? 'vulnfull' : 'vuln', 2.5); }
  }

  // ── 蓄势: force banked for the next cut
  addStore(n) { if (!(n > 0)) return; this.store += n; this.storeT = 8; this.say('store', 2.5); const D = this.D, m = D.vm.midW; if (m) D.sparks.flash([m.x, m.y, m.z], 'ring', GOLD, { size: 0.2, grow: 4, life: 0.3, alpha: 0.45, light: false }); }
  /** What has been banked, spent on the cut now landing (it takes every multiplier that cut takes). `cut`: false for the strike of wrath. */
  takeStore(cut = true) { const s = this.store; this.store = 0; this.storeT = 0; this.storeCut = cut && s > 0; return s; }

  // ── the foe's own time
  /** A factor on the foe's clock: stopped (time stop, stone, the binding word), slowed (bullet time), or as it is. */
  foeTime() { return this.freezeT > 0 ? 0.02 : this.slowT > 0 ? this.slowK : 1; }
  freeze(secs, word) {
    const D = this.D, W = this.W; this.freezeT = Math.max(this.freezeT, secs); if (word) this.say(word, 0.3);
    const q = W.actor.rig.w.sternum; D.sparks.flash(q, 'ring', word === 'stone' ? [6, 6, 5.5] : GHOST, { size: 0.5, grow: 8, life: 0.6, alpha: 0.6, light: false }); D.flashV = Math.max(D.flashV, 0.45); D.shake = Math.max(D.shake, 0.4);
  }
  slowFoe(secs, k) { this.slowT = Math.max(this.slowT, secs); this.slowK = k; }

  // ── cuts
  /**
   * Critical hits. Every source worn rolls for itself; those that land multiply together (some are sure of it: the riposte
   * after a perfect parry, the ghost step after a perfect dodge, a combo's last blow for the deadeye, every fifth for the
   * guaranteed blade, the fish-gut dagger's first cut of an opening, the grudge-blade's cut that carries gathered force).
   * Returns the factor (1: none landed). A critical hit is what some gear answers: a stack of 易伤, a fuse, a count of gold.
   */
  crit(n, combo) {
    let k = 1, got = 0, sure = false, p; const pR = this.P('reaper'), add = game.aff('critDmg') + (pR ? pR.per * this.vuln : 0);      // (the reaper: every stack the foe carries, every multiplier higher)
    const pW = this.P('wex'), kc = pW && this.vuln > 0 ? 1 + pW.chance : 1;      // (a foe laid open is easier to find the gap in)
    for (const slot of SLOTS) {
      const it = game.equipped(slot); if (!it || !it.crits) continue; const [c, m] = it.crits, id = it.perk && it.perk.id; let s = false, more = 0;
      if (id === 'guaranteed' && ++this.cutN % it.perk.every === 0) s = true;
      if (id === 'riposte' && this.riposte) s = true;
      if (id === 'ghoststep' && this.ghost) { s = true; more = 1; }
      if (id === 'deadeye' && combo) { s = true; more = it.perk.dmg; }
      if (id === 'yazi' && this.storeCut) s = true;
      if (s || Math.random() < c * kc) { k *= m + add + more; got++; if (s) sure = true; }
    }
    { const pY = this.P('yuchang'); if (pY && n === 1) { k *= 2 + pY.dmg + add; got++; sure = true; } }
    this.riposte = false; this.ghost = false; this.storeCut = false; this.critN = got;
    if (got) { this.critFx(got, k, sure); this.afterCrit(); }
    return k;
  }
  /** What every critical hit sets off, a cut's or a spell's: a stack of 易伤 (the hawk's eye, the reaper), the red barrel's fuse, the beckoning cat's count. */
  afterCrit() {
    let p; const pR = this.P('reaper');
    if ((p = this.P('hawkeye'))) this.addVuln(p.vuln);
    if (pR) { this.addVuln(pR.vuln); if (this.vuln >= 5) this.say('reaper', 3); }
    if ((p = this.P('fuse'))) { const m = p.mult; this.later(0.05, () => this.detonate(m)); }
    if ((p = this.P('beckon'))) this.beckonN = Math.min(Math.round(p.max / p.per), this.beckonN + 1);
  }
  /**
   * The graduation robe: an attacking spell rolls every critical source worn, each at its own chance (what makes a cut sure
   * of a critical hit — a riposte, a ghost step, every fifth cut — does not make a spell sure); the multipliers multiply.
   */
  spellCrit() {
    if (!this.P('graduate')) return 1;
    let k = 1, got = 0; const pR = this.P('reaper'), add = game.aff('critDmg') + (pR ? pR.per * this.vuln : 0), pW = this.P('wex'), kc = pW && this.vuln > 0 ? 1 + pW.chance : 1;
    for (const slot of SLOTS) { const it = game.equipped(slot); if (it && it.crits && Math.random() < it.crits[0] * kc) { k *= it.crits[1] + add; got++; } }
    if (got) { this.critFx(got, k, false); this.afterCrit(); }
    return k;
  }
  /** The graduation robe: spells and the weapon's enchantment go through an element the foe is immune to. */
  pierce() { return !!this.P('graduate'); }
  critFx(got, k, sure) {
    const D = this.D, q = D.woundPoint(); D.sparks.flash(q, 'burst', GOLD, { size: (0.6 + 0.25 * got) * D.near(q), grow: 2.8, life: 0.12 }); D.sparks.burst(q, [0, 0.5, 0], 18 + 10 * got, GOLD, { speed: 7, life: 0.3, kind: 'spark' });
    D.stop = Math.max(D.stop, 0.08 + 0.04 * got); D.shake = Math.max(D.shake, 0.5 + 0.2 * got);
    if (got >= 2) { const now = D.since || 0; if (this.saidAt.multi == null || now - this.saidAt.multi > 1) { this.saidAt.multi = now; bus.emit('perk', { id: 'crit' + got, tpl: 'said.multicrit', vars: { n: got, k: k.toFixed(1) }, name: `${got === 2 ? '双' : got === 3 ? '三' : got + ' 重'}暴击 ×${k.toFixed(1)}`, en: `${got === 2 ? 'DOUBLE' : got === 3 ? 'TRIPLE' : got + '×'} CRITICAL ×${k.toFixed(1)}` }); } }
    else this.say(sure && this.P('guaranteed') ? 'guaranteed' : 'crit', 1.5);
  }
  /** What everything worn makes of a cut about to land: a factor on its damage. `n`: which cut of this opening it is. */
  scale(dir, n, combo) {
    const D = this.D, W = this.W, pl = this.pl, max = game.maxHealth; let k = 1 + game.aff('dmg'), p;
    k *= this.crit(n, combo);
    if (this.bulwark) { k *= 1.3; this.bulwark = false; this.say('bulwark', 2); }
    if (this.duelN > 0) { k *= 1 + ((this.P('duel') || {}).bonus || 0.25); this.duelN--; }
    if (this.frenzyN) k *= 1 + 0.1 * this.frenzyN;
    { const f = pl.hp / max; if ((p = this.P('bloodfrenzy')) && f < 0.5) k *= 1 + p.bonus; }
    if (!this.opened) this.opened = true;
    if ((p = this.P('anvil')) && n === 1) { k *= p.mult; this.say('anvil', 3); }
    if (this.leapBuff) { k *= this.leapBuff; this.leapBuff = 0; }
    if (pl.hp >= max - 0.5) { if ((p = this.P('whole'))) k *= 1 + p.bonus; if ((p = this.P('beam')) && p.bonus) k *= 1 + p.bonus; }
    if (this.spirit >= 1) k *= 1 + Math.max(((this.P('spirit') || {}).bonus || 0), 0.25);
    { const per = game.aff('style'); if (per) k *= 1 + per * this.styleRank; }
    if ((p = this.P('brink')) && pl.hp < max * p.below) { k *= 1 + p.bonus; if (!this.brinkSaid) { this.brinkSaid = true; this.say('brink'); } }
    if ((p = this.P('dojigiri')) && D.cur && D.cur.def && D.cur.def.hidden) k *= 1 + p.bonus;
    if ((p = this.P('fivepass'))) k *= 1 + Math.min(p.max, p.per * game.felled);
    if ((p = this.P('underdog'))) k *= D.E.level(W.rank) > game.level ? 1 + p.up : 1 - p.down;
    if ((p = this.P('headshot'))) k *= dir === 'K' ? p.mult : p.other;
    if ((p = this.P('overfit'))) k *= this.sameFoe ? 1 + p.same : 1 - p.other;
    if ((p = this.P('cot'))) k *= 1 + Math.min(p.max, p.per * this.cot);
    if ((p = this.P('relaxed')) && (D.sinceHurt ?? 9) >= p.after) k *= 1 + p.bonus;
    if ((p = this.P('rage')) && pl.wrath >= 0.5) k *= 1 + p.bonus;
    if ((p = this.P('rampage'))) k *= 1 + Math.min(p.max, p.per * this.rampN);
    if ((p = this.P('scaling'))) k *= 1 + p.per * Math.floor(['health', 'attack', 'shield', 'magic'].reduce((a, s) => a + game.total(s), 0) / 10);
    if ((p = this.P('bloodline'))) k *= 1 + Math.min(p.max, p.per * (game.blood - 1));
    if ((p = this.P('tyrfing'))) { const T = game.p.tyr && game.p.tyr.blood === game.blood ? game.p.tyr : (game.p.tyr = { blood: game.blood, n: 0 }); if (T.n < p.n && Math.random() < p.chance) { T.n++; game.save(); k *= p.mult; this.say('tyrfing'); } }
    { const a = this.P('ganjiang'), b = this.P('moye'); if (a && b) k *= 1.4; else if (a) k *= 1 + a.alone; }
    { const n4 = game.setCount('sixiang'); if (n4 >= 4) k *= 1.3; else if (n4 >= 2) k *= 1.1; }
    if (this.sys === 0) k *= 1.3;
    if ((p = this.P('ruyi')) && ++this.ruyiN % p.every === 0) { k *= p.mult; this.say('ruyi'); const W0 = this.W; D.onWarden('slam', { pos: [W0.pos[0], D.groundY(W0.pos[0], W0.pos[2], W0.pos[1]), W0.pos[2]], r: 2.6, power: 1.4, kind: 'ground' }); }
    if (this.slowT > 0 && this.P('bullettime')) this.addVuln(this.P('bullettime').vuln);      // (a cut in bullet time lays it open)
    this.hitVulnK = this.vulnK(); k *= this.hitVulnK;      // (易伤: every stack, everything it takes is more)
    return k;
  }
  /** Burning and venom on the foe go off at once, all that was left of them, times `mult`. */
  detonate(mult) {
    const D = this.D, W = this.W; let n = 0;
    if (D.burn) { n += D.burn.per * Math.max(0, Math.ceil(D.burn.t)); D.burn = null; }
    if (D.venom) { n += D.venom.per * D.venom.n * Math.max(0, Math.ceil(D.venom.t)); D.venom = null; }
    if (!(n > 0) || !W.alive || W.state === 'doomed') return; const q = D.woundPoint();
    D.sparks.burst(q, [0, 0.6, 0], 50, [11, 6, 1.5], { speed: 6, spread: 1, life: 0.7, size: 1.4, gravity: 2, kind: 'ember' }); D.sparks.flash(q, 'ring', [11, 6, 2], { size: 0.4, grow: 6, life: 0.4, alpha: 0.6 }); this.say('fuse', 1.5);
    D.magicHit(Math.round(n * mult), null, 'fusehit');
  }
  /** A cut has landed (`amount` dealt). What rides on it. Returns true if that was the end of the foe. */
  onHit(dir, amount, elType, beaten, combo = false) {
    const D = this.D, W = this.W, pl = this.pl, max = game.maxHealth, q = D.woundPoint(), raw = amount / (this.hitVulnK || 1); let p;
    this.lastRaw = raw; this.cot++; this.openCut = true; this.addStyle(dir !== this.lastDir ? 0.6 : 0.25); this.lastDir = dir;
    { const s = game.aff('soul'); if (s) pl.magic = Math.min(1, pl.magic + s); }
    { const g = game.aff('spirit'); if (g && this.spirit < 1) { this.spirit = Math.min(1, this.spirit + g); if (this.spirit >= 1) this.spiritOn(); } }
    if (this.rallyT > 0 && this.rallyLeft > 0 && (p = this.P('rally'))) { const n = Math.min(this.rallyLeft, amount * p.share); this.rallyLeft -= n; pl.hp = Math.min(max, pl.hp + n); D.sparks.burst(D.vm.midW, [0, 0.6, 0], 8, [9, 2, 1.6], { speed: 1.5, life: 0.5, kind: 'ember', light: false }); this.say('rally', 2.5); }
    if (this.P('ganjiang') && this.P('moye')) { pl.hp = Math.min(max, pl.hp + amount * 0.05); this.say('pair', 8); }
    if ((p = this.P('muramasa'))) pl.hp = Math.min(max, pl.hp + amount * p.leech);
    if ((p = this.P('pressure')) && W.vulnerable && this.pressed < p.max) { const a = Math.min(p.add, p.max - this.pressed); this.pressed += a; W.openFor += a; }
    { const l = game.aff('leech'); if (l > 0) pl.hp = Math.min(max, pl.hp + amount * l * (this.P('bloodlust') && pl.hp < max * 0.5 ? 2 : 1)); }
    if (this.critN && (p = game.aff('critGold'))) D.clipGold = (D.clipGold || 0) + amount * p;
    if (combo && this.ricochet) this.ricochet = 0;
    if ((p = this.P('bastion'))) this.bastion = Math.min(p.max, this.bastion + p.per);
    if (elType && (p = this.P('frostfire'))) W.chill = Math.min(p.max, (W.chill || 0) + p.per);
    if (elType && (p = this.P('superfx'))) { const ae = D.E.elem(W.rank); if (ae && ELEMENTS[elType] && ELEMENTS[elType].foe === ae.type) this.addVuln(p.vuln); }
    if (beaten) return true;
    // what rides on the hit is a share of the hit itself (before 易伤: that is laid on again as it lands)
    if ((p = game.aff('procHit')) && D.extraHit(Math.round(raw * p), elType, dir, 'x')) return true;
    if ((p = this.P('runeblade')) && D.extraHit(Math.round(raw * p.share * D.spellPowerK(this.spellElem || 'light')), this.spellElem || 'light', dir, 'x')) return true;
    if ((p = this.P('legionw')) && Math.random() < p.chance) { const n = raw * p.share; this.later(0.1, () => this.ally(n, 'legion', 0.8)); }
    if (combo && (p = this.P('echoes'))) { const n = raw * p.share; for (let i = 0; i < 2; i++) this.later(0.12 + 0.14 * i, () => this.ally(n, 'echoes', 0.7)); }
    // the foe bleeds as it is cut, more and more, until it all comes out at once
    { const b = game.aff('bleed'); if (b > 0) {
      this.bleed += b * (D.E.boss ? 0.7 : 1) * (this.critN && this.P('haemorrhage') ? 2 : 1); D.sparks.burst(q, [0, -0.2, 0], 3 + Math.round(12 * this.bleed), [5, 0.4, 0.3], { speed: 1.3, life: 0.7, size: 1.1, gravity: 9 });
      if (this.bleed >= 1) { this.bleed = 0; D.sparks.burst(q, [0, 0.3, 0], 60, RED, { speed: 5.5, spread: 1, life: 0.9, size: 1.4, gravity: 7 }); D.sparks.flash(q, 'burst', RED, { size: 0.9 * D.near(q), grow: 2.6, life: 0.16 }); D.stop = Math.max(D.stop, 0.12); this.say('bleed', 0.5);
        if ((p = this.P('blooddebt'))) pl.hp = Math.min(max, pl.hp + max * p.heal);
        if ((p = this.P('bloodmoon'))) this.addVuln(p.vuln);
        if (D.extraHit(Math.round(W.hpMax * (0.08 + game.aff('burst')) * (D.E.boss ? 0.6 : 1)), null, dir, 'x')) return true; } } }      // (a lord bleeds slower, and less)
    if ((p = this.P('urumi'))) { D.sparks.flash(q, 'slash', [8, 8.5, 9], { size: 1.2, grow: 1.2, life: 0.16, rot: Math.random() * 6 }); if (D.extraHit(Math.round(raw * p.share), elType, dir, 'x')) return true; }
    if ((p = this.P('moe'))) { const ex = ELS[Math.floor(Math.random() * ELS.length)]; if ((this.pierce() || !D.E.immune.includes(ex)) && D.extraHit(Math.round(raw * p.share), ex, dir, 'x')) return true; }
    if ((p = this.P('beam')) && pl.hp >= max - 0.5) { this.beamFx(); if (D.extraHit(Math.round(raw * p.share), 'light', dir, 'x')) return true; }
    if (this.spellN > 0 && (p = this.P('spellblade'))) { this.spellN--; if (D.extraHit(Math.round(raw * p.share), this.spellElem || 'light', dir, 'x')) return true; }
    if (this.P('konami')) { this.code = (this.code + dir).slice(-8); if (this.code === 'IIKKJLJL') { this.code = ''; this.say('konami', 0); this.say('code', 0); D.flashV = Math.max(D.flashV, 0.6); if (D.extraHit(Math.round(W.hpMax * 0.3), null, dir, 'x')) return true; } }
    return false;
  }
  beamFx() { const D = this.D, m = D.vm.midW, a = m ? [m.x, m.y, m.z] : D.woundPoint(), b = D.woundPoint(); for (let i = 0; i <= 6; i++) { const u = i / 6; D.sparks.flash([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], 'glint', [9, 10, 11], { size: 0.35, life: 0.18, alpha: 0.7, light: false }); } }      // (midW: a Vector3)
  spiritOn() { const D = this.D, tr = D.vm.trail && D.vm.trail.mat && D.vm.trail.mat.uniforms.uCol; if (tr) tr.value.fromArray([6.5, 1.4, 1.0]); this.say('spirit'); D.sparks.flash(D.vm.midW, 'ring', [10, 2, 1.2], { size: 0.3, grow: 5, life: 0.4, alpha: 0.5, light: false }); }
  spiritOff() { if (this.spirit < 1) { this.spirit = 0; return; } this.spirit = 0; const D = this.D, w = game.equipped('weapon'), tr = D.vm.trail && D.vm.trail.mat && D.vm.trail.mat.uniforms.uCol; if (tr) tr.value.fromArray((w && w.fx && w.fx.trail) || [2.6, 2.45, 2.1]); }
  addStyle(v) { if (!game.aff('style')) return; this.style = Math.min(19, this.style + v); this._rank(); }
  _rank() { const r = Math.min(7, Math.floor(this.style / 2.5)); if (r > this.styleRank) this.say('style' + r, 0.2); this.styleRank = r; this.styleBest = Math.max(this.styleBest, r); }

  // ── a guard broken
  onBreak() { let p; if ((p = this.P('broke'))) this.addVuln(p.vuln || 0); }

  // ── blows met
  /** A blow turned aside. Returns what it puts on the foe's hidden measure. */
  onParry(res, great, gain) {
    const D = this.D, W = this.W, pl = this.pl, max = game.maxHealth, bd = this.blowDmg(res); let p;
    this.addStyle(great ? 2 : 1);
    if ((p = this.P('perfectionist'))) gain *= great ? 2 : 0.5;
    gain *= 1 + game.aff('poise');
    if (great) {
      { const ph = game.aff('parryHit'); if (ph > 0) { const n = Math.round(bd * ph); this.later(0.08, () => D.magicHit(n, null, 'parryhit')); } }
      if (this.P('riposte')) { this.riposte = true; this.say('riposte', 1.5); }
      if ((p = this.P('duel'))) this.duelN = p.n;
      if ((p = this.P('wex'))) this.addVuln(p.vuln);
      if ((p = this.P('formless'))) { const n = Math.round(bd * p.share); gain *= p.poise; this.later(0.06, () => D.magicHit(n, null, 'formlesshit')); }
      if ((p = this.P('masamune'))) pl.wrath = Math.min(1, pl.wrath + p.wrath);
      if ((p = this.P('focus'))) { this.spirit = Math.min(1, this.spirit + p.gain); if (this.spirit >= 1) this.spiritOn(); }
      if ((p = this.P('brink')) && pl.hp < max * p.below) pl.hp = Math.min(max, pl.hp + max * p.heal);
      // the blue blade: half of the blow goes straight back as lightning, half is banked in the next cut
      if ((p = this.P('reflect'))) { const n = Math.max(1, Math.round(bd * p.mult * 0.5)); this.addStore(bd * p.mult * 0.5); this.later(0.1, () => { const q = D.woundPoint(); D.sparks.flash(q, 'ring', [4, 7, 11], { size: 0.4, grow: 8, life: 0.45, alpha: 0.6, light: false }); D.sparks.burst(q, [0, 0.4, 0], 26, [4, 7, 11], { speed: 7, life: 0.3, kind: 'spark' }); this.say('reflect', 0.5); D.magicHit(n, 'shock', 'reflecthit'); }); }
      if ((p = this.P('timestop')) && !this.timeUsed) { this.timeUsed = true; const s = p.secs; this.later(0.05, () => this.freeze(s, 'timestop')); }
    }
    if ((p = this.P('deflect'))) { const n = Math.max(1, Math.round(bd * p.share)); this.later(0.06, () => D.magicHit(n, null, 'deflecthit')); }      // (every parry, the perfect ones too)
    return gain;
  }
  /** Out of the way of a blow (`perfect`: the quick dodge, in time; else stepped, leapt or ducked). */
  onDodge(res, perfect, gain, need) {
    const D = this.D, W = this.W, pl = this.pl, b = res.blow, max = game.maxHealth, bd = this.blowDmg(res); let p;
    this.addStyle(perfect ? 1.2 : 0.6);
    gain *= 1 + game.aff('poise');
    { const dh = game.aff('dodgeHit'); if (dh > 0) { const n = Math.round(bd * dh); this.later(0.08, () => D.magicHit(n, null, 'dodgehit')); } }
    if (perfect && this.P('ghoststep')) { this.ghost = true; this.say('ghost', 1.5); }
    if (perfect && (p = this.P('wex'))) this.addVuln(p.vuln);
    if (perfect && (p = this.P('formless'))) { const n = Math.round(bd * p.share); gain *= p.poise; this.later(0.06, () => D.magicHit(n, null, 'formlesshit')); }
    if (perfect && (p = this.P('bullettime'))) { this.slowFoe(p.secs, p.k); this.say('bullet', 2); D.sparks.flash(D.vm.midW, 'ring', [5, 7, 11], { size: 0.3, grow: 9, life: 0.5, alpha: 0.35, light: false }); }
    if ((p = this.P('scarab'))) pl.hp = Math.min(max, pl.hp + max * p.heal);
    if ((p = this.P('firewheel'))) D.burn = { t: p.secs, next: (D.burn && D.burn.next) || 1, per: Math.max(D.burn ? D.burn.per : 1, Math.round(bd * p.share)) };      // (a share of the blow let by, each second)
    // the grass-cutter: the wind the dodge raises — half of the blow back at once, half banked in the next cut
    if ((p = this.P('kusanagi'))) { const n = Math.round(bd * p.share); this.addStore(bd * p.share); this.later(0.08, () => { const q = D.woundPoint(); D.sparks.flash(q, 'slash', [8, 10, 9], { size: 1.8, grow: 1.3, life: 0.2, rot: Math.random() * 6 }); D.sparks.burst(q, [0, 0.3, 0], 16, [7, 10, 8.5], { speed: 6, life: 0.35, kind: 'spark' }); this.say('wind', 2); D.magicHit(n, null, 'windhit'); }); }
    if (b.from === 'thrust' && this.P('mikiri')) { this.say('mikiri', 0.3); gain = Math.max(gain, need - W.poise + 0.01); }
    if (!b.parry && (p = this.P('peril'))) { gain *= p.k; pl.wrath = Math.min(1, pl.wrath + 0.15); this.say('peril', 3); }
    if (res.reason === 'leap' && (p = this.P('wheee'))) { pl.wrath = Math.min(1, pl.wrath + p.wrath); this.leapBuff = p.mult; this.say('wheee', 1); }
    return gain;
  }
  /** A blow taken on the shield (`base`: what it would have done). */
  onBlock(res, gain, base) {
    const D = this.D, W = this.W, pl = this.pl; let p;
    this.addStyle(0.5);
    gain *= 1 + game.aff('poise');
    if (this.P('shieldwall')) pl.shield = Math.min(game.shieldPoints, pl.shield + 1);
    { const bh = game.aff('blockHit'); if (bh > 0) { const n = Math.max(1, Math.round(base * bh)); this.later(0.07, () => D.magicHit(n, null, 'blockhit')); } }
    if ((p = this.P('barbed'))) this.bleed += p.bleed;
    if ((p = this.P('ricochet'))) this.ricochet = Math.min(p.max, this.ricochet + p.add);
    if ((p = this.P('legion'))) { const n = (this.lastRaw || game.attack) * p.share; this.later(0.1, () => this.ally(n, 'legion', 0.8)); }
    if ((p = this.P('prism'))) { const n = Math.round(base * p.share * this.elemK()), el = (game.strikeElem && game.strikeElem.type) || 'light'; this.later(0.08, () => { D.magicHit(n, el, 'prismhit'); this.say('prism', 3); }); }
    if ((p = this.P('cornucopia'))) D.clipGold = (D.clipGold || 0) + game.attack * p.gold;
    if ((p = this.P('bulwark'))) { this.bulwark = true; this.addStore(base * p.store); }
    if ((p = this.P('wardsignet'))) pl.wrath = Math.min(1, pl.wrath + p.wrath);
    if ((p = this.P('guardcounter'))) this.counterT = p.secs;
    if ((p = this.P('mirror'))) { const n = Math.max(1, Math.round(base * p.share)); this.addVuln(p.vuln); this.later(0.06, () => { const q = D.woundPoint(); D.sparks.flash(q, 'ring', [11, 9.5, 6], { size: 0.3, grow: 6, life: 0.35, alpha: 0.5, light: false }); this.say('mirror', 4); D.magicHit(n, 'light', 'mirrorhit'); }); }
    if ((p = this.P('gorgon')) && !W.surging && Math.random() < p.chance) { const s = p.secs; this.later(0.04, () => this.freeze(s, 'stone')); }
    if ((p = this.P('chakra')) && ++this.blockN % p.every === 0) { const n = Math.round(base * p.mult); this.later(0.05, () => { const q = D.woundPoint(); D.sparks.flash(q, 'ring', GOLD, { size: 0.5, grow: 7, life: 0.4, alpha: 0.6 }); D.sparks.burst(q, [0, 0.2, 0], 30, GOLD, { speed: 8, life: 0.3, kind: 'spark' }); this.say('wheel2', 0.5); D.magicHit(n, null, 'wheelhit'); W.interrupt(); }); }
    return gain;
  }
  /** A blow that lands, before it is felt: what the body wears makes of its kind (a heel; a pelt that no blade goes through). */
  blowIn(b, base) {
    let p; const low = !!b.band && b.band[1] <= 0.9;      // (a blow that can be leapt: at the feet)
    if ((p = this.P('achilles'))) base *= low ? p.low : 1 - p.cut;
    if ((p = this.P('nemean')) && (b.from === 'left' || b.from === 'right' || b.from === 'thrust')) base *= 1 - p.cut;
    return base;
  }
  /** Damage about to be taken (blocked: what came through a shield). */
  hurtIn(amount, blocked) {
    const D = this.D, pl = this.pl; let p;
    amount *= 1 - Math.min(0.6, game.aff('cut'));
    if (this.bastion) amount *= 1 - this.bastion;
    if ((p = this.P('stilllake')) && pl.magic >= 0.999) amount *= 1 - p.cut;
    { const n4 = game.setCount('sixiang'); if (n4 >= 4) amount *= 0.75; else if (n4 >= 2) amount *= 0.9; }
    if ((p = this.P('bloodline'))) amount *= 1 - Math.min(p.maxCut, p.cutPer * (game.blood - 1));
    if ((p = this.P('hyper'))) amount *= 1 + p.in;
    if ((p = this.P('tyrfing'))) amount *= 1 + p.in;
    if (this.sys === 1) amount *= 0.7;
    if (!blocked && amount > 0 && (p = this.P('goldbell')) && pl.shield > 0 && !pl.shieldBroken) { pl.shield = Math.max(0, pl.shield - p.cost); if (pl.shield <= 0 && !this.P('unyield')) pl.shieldBroken = true; amount *= 1 - p.cut; D.sparks.flash(D.vm.midW, 'ring', GOLD, { size: 0.4, grow: 5, life: 0.35, alpha: 0.45, light: false }); this.say('gold', 4); }
    if (amount > 0 && (p = this.P('manashield')) && pl.magic > 0) { const per = game.maxHealth * p.per, take = Math.min(amount * p.share, pl.magic * per); pl.magic -= take / per; amount -= take; D.sparks.flash(D.vm.midW, 'ring', SEA, { size: 0.35, grow: 5, life: 0.3, alpha: 0.45, light: false }); this.say('mana', 4); }
    return amount;
  }
  /** Once a fight, the ankh: the blow that would end it gives half a life back instead. */
  ankh() { const p = this.P('ankh'); if (!p || this.ankhUsed) return false; this.ankhUsed = true; const pl = this.pl; pl.hp = Math.max(pl.hp, game.maxHealth * p.heal); pl.invuln = Math.max(pl.invuln, 1); this.D.flashV = Math.max(this.D.flashV, 0.6); this.say('ankh', 0); return true; }
  lastStand() { return false; }
  /** The first king's crown: once a fight, the blow that would end it leaves four tenths of a life — and its guard breaks. */
  firstCrown() {
    const p = this.P('firstcrown'); if (!p || this.crownUsed) return false; this.crownUsed = true; const D = this.D, W = this.W, pl = this.pl;
    pl.hp = Math.max(pl.hp, game.maxHealth * p.heal); pl.invuln = Math.max(pl.invuln, 1.2); D.flashV = Math.max(D.flashV, 0.7); this.say('firstcrown', 0);
    if (!W.surging && W.alive && W.state !== 'doomed') { const dur = p.open * D.breakK(); D.pendingBreak = { kind: 'wrath', marks: 3, dur }; W.shatter(dur); D.onBreakPerks(); } return true;
  }
  /** Damage has been taken. */
  onHurt(amount, blocked) {
    const D = this.D; let p;
    if (blocked || !(amount > 0)) return;
    this.cot = 0; this.style = 0; this.styleRank = 0; this.spiritOff(); this.bastion = 0;
    { const th = game.aff('thorns'); if (th > 0) { const n = Math.max(1, Math.round(amount * th)); this.later(0.05, () => D.magicHit(n, null, 'thornhit2')); } }
    if ((p = this.P('frenzy'))) { this.frenzyN = Math.min(p.max, this.frenzyN + 1); this.frenzyT = p.secs; this.say('frenzy', 3); }
    if ((p = this.P('furnace'))) { this.pl.wrath = Math.min(1, this.pl.wrath + p.wrath); this.addStore(amount * p.store); }
    if ((p = this.P('yazi'))) this.addStore(amount * p.store);
    if ((p = this.P('rally'))) { this.rallyT = p.secs; this.rallyLeft += amount; }
    if ((p = this.P('rampage'))) this.rampN++;
    if ((p = this.P('thorns'))) { const n = Math.max(1, Math.round(amount * p.share)); this.later(0.05, () => { this.say('thorns', 3); D.magicHit(n, null, 'thornhit'); }); }
  }
  /** Would a blow that is about to land miss after all? (a helm that is not seen; the binding word) */
  dodgeInstead(res) {
    let p;
    if (res.first && (p = this.P('hades'))) { if (res.unseen === undefined) { res.unseen = Math.random() < p.chance; if (res.unseen) this.say('unseen', 0.5); } if (res.unseen) return true; }
    if ((p = this.P('dingshen')) && !this.dingUsed) { this.dingUsed = true; const D = this.D, W = this.W; if (!W.surging) { const dur = p.open * D.breakK(); D.pendingBreak = { kind: 'wrath', marks: 2, dur }; W.shatter(dur); D.onBreakPerks(); } this.freeze(p.secs, 'ding'); return true; }
    return false;
  }
  /** The window for a perfect parry, widened by this much (a part of it). */
  greatMore(res) { let m = game.aff('great'), p; if ((p = this.P('horus'))) m += p.all + (res && res.held ? p.more : 0); if ((p = this.P('bigger'))) m += p.great; if (this.sys === 2) m += 0.4; return m; }
  /** The window for any parry, widened by this many seconds. */
  winMore() { const p = this.P('bigger'); return p ? p.win : 0; }
  /** How much farther a cut reaches. */
  reach() { return ((this.P('reach') || {}).add || 0) + ((this.P('ruyi') || {}).reach || 0); }

  // ── the guard
  /** A swing stopped by its guard: does it go through all the same (the counter after a block; an ignored instruction)? */
  breakThrough() {
    if (this.W.surging) return false;
    if (this.counterT > 0) { this.counterT = 0; this.say('counter', 0.3); return true; }
    if (this.sys === 5 && !this.sysJail) { this.sysJail = true; return true; }
    return false;
  }
  /** A swing stopped by its guard (a sword beam still flies at full life). */
  onClang() { const p = this.P('beam'), pl = this.pl; if (p && pl.hp >= game.maxHealth - 0.5 && !this.W.surging) { this.beamFx(); this.D.magicHit(Math.round((this.lastRaw || game.attack) * p.share * 0.5), 'light', 'beamhit'); } }

  // ── wrath and spells
  wrathK() { return 1 + game.aff('wrathDmg'); }
  /** How much faster the measure of wrath fills (a part of what it gains). */
  wrathFill() { let k = game.aff('wrath'), p; if ((p = this.P('qiankun'))) k += p.fill; if ((p = this.P('rage'))) k += p.k; if (this.P('moye') && !this.P('ganjiang')) k += this.P('moye').alone; return k; }
  /** The strike of wrath has landed (`amount`: what it dealt). What comes after it is a share of it. */
  onWrath(amount) {
    const D = this.D, W = this.W, raw = amount / (this.vulnK() || 1); let p; this.addStyle(2);
    if ((p = this.P('storms'))) { const el = (game.strikeElem && game.strikeElem.type) || 'shock', n = Math.round(raw * p.share * this.elemK()); this.later(0.18, () => { D.magicHit(n, el, 'stormhit'); this.say('storms', 0); }); }
    if ((p = this.P('legion2'))) { const n = raw * p.share; for (let i = 0; i < p.n; i++) this.later(0.15 + 0.12 * i, () => this.ally(n, 'legion', 0.8)); }
    if ((p = this.P('qiankun'))) { const o = p.open, n = Math.round(raw * p.hit); if (W.vulnerable) W.openFor += o; this.later(0.25, () => D.magicHit(n, null, 'qiankunhit')); }
    if ((p = this.P('excalibur'))) { const n = Math.round(raw * p.share); this.later(0.15, () => { const q = D.woundPoint(); D.sparks.burst([q[0], q[1] + 3, q[2]], [0, -1, 0], 50, [11, 10.5, 8], { speed: 13, spread: 0.08, life: 0.3, kind: 'spark', gravity: 2 }); D.sparks.flash(q, 'ring', [11, 10, 8], { size: 0.6, grow: 10, life: 0.6, alpha: 0.7 }); D.flashV = Math.max(D.flashV, 0.7); this.say('excal', 0); D.magicHit(n, 'light', 'excalhit'); }); }
    if ((p = this.P('worthy')) && game.level >= p.level) { const n = Math.round(raw * p.share); this.later(0.12, () => { const q = D.woundPoint(); D.sparks.burst([q[0], q[1] + 3.5, q[2]], [0, -1, 0], 40, [9, 9.5, 11], { speed: 14, spread: 0.12, life: 0.25, kind: 'spark', gravity: 3 }); D.flashV = Math.max(D.flashV, 0.6); D.shake = Math.max(D.shake, 0.9); this.say('thunder', 0); D.magicHit(n, 'shock', 'thunderhit'); }); }
    if ((p = this.P('echo'))) { const n = Math.round(raw * p.share), v = p.vuln || 0; this.later(0.4, () => { if (!W.alive || W.state === 'doomed') return; const q = D.woundPoint(); D.sparks.flash(q, 'ring', [10, 7, 3], { size: 0.35, grow: 5, life: 0.35, alpha: 0.55 }); this.say('echo', 0); D.magicHit(n, null, 'echohit'); this.addVuln(v); }); }
  }
  onCast(sp) {
    const pl = this.pl; let p = this.P('spellblade'); if (p) { this.spellN = p.n; this.spellElem = sp.elem || (sp.kind === 'heal' ? 'light' : sp.kind === 'ward' ? 'light' : null); }
    if (sp.elem) this.spellElem = sp.elem;
    if ((p = this.P('archmage'))) { pl.magic = Math.max(pl.magic, p.keep); this.say('archmage', 4); }
    if ((p = this.P('ravens'))) { const n = (this.lastRaw || game.attack) * p.share; for (let i = 0; i < p.n; i++) this.later(0.35 + 0.12 * i, () => this.ally(n, 'echoes', 0.7)); }
  }
  /** A cut on a beaten foe, before it comes apart. */
  onFinishCut() {
    const D = this.D, pl = this.pl; let p;
    if ((p = this.P('glory'))) { pl.hp = Math.min(game.maxHealth, pl.hp + game.maxHealth * p.heal); D.sparks.burst(D.vm.midW, [0, 0.5, 0], 8, RED, { speed: 2, life: 0.5, kind: 'ember', light: false }); }
    if ((p = this.P('lasthit'))) D.clipGold = (D.clipGold || 0) + D.E.gold(this.W.rank) * p.share;
  }

  // ── the end of a fight
  goldK() { let k = 1 + game.aff('gold'), p; if ((p = this.P('fleece'))) k *= 1 + p.gold; if ((p = this.P('sampo'))) k *= 1 + p.gold; if ((p = this.P('beckon'))) k *= 1 + p.per * this.beckonN; return k; }
  xpK() { const p = this.P('photogenic'); return (1 + game.aff('xp')) * (p ? 1 + p.xp * this.styleBest : 1); }
  afterVictory() {
    let p;
    if ((p = this.P('fleece'))) { this.pl.hp = game.maxHealth; game.keepHp(this.pl.hp); }
    if ((p = this.P('grail')) && game.addPotion(1)) this.say('grail', 0);
  }

  update(dt, sdt) {
    const D = this.D, W = this.W, pl = this.pl, max = game.maxHealth; let p;
    if (this.freezeT > 0) this.freezeT -= dt; if (this.slowT > 0) this.slowT -= dt;
    for (let i = this.q.length - 1; i >= 0; i--) { const e = this.q[i]; if ((e.t -= sdt) <= 0) { this.q.splice(i, 1); if (D.mode === 'duel' && W && W.alive) e.fn(); } }
    if (this.counterT > 0) this.counterT -= dt;
    if (this.rallyT > 0 && (this.rallyT -= dt) <= 0) this.rallyLeft = 0;
    if (this.style > 0) { this.style = Math.max(0, this.style - dt * 0.35); const r = Math.min(7, Math.floor(this.style / 2.5)); if (r < this.styleRank) this.styleRank = r; }
    // 易伤 wears off a stack at a time once nothing has renewed it for a while; 蓄势 not spent in eight seconds is lost
    if (this.vuln > 0) { if (this.vulnT > 0) this.vulnT -= sdt; else if ((this.vulnDecay -= sdt) <= 0) { this.vuln--; this.vulnDecay = 1.2; } }
    if (this.store > 0 && (this.storeT -= dt) <= 0) this.store = 0;
    if (!W || D.mode !== 'duel' || !W.engaged || !W.alive) { this.wasOpen = false; this.vuln = 0; return; }
    // what is laid open shows: a dark-red shimmer coming off it, the thicker the more stacks; what is banked glows on the blade
    if (this.vuln > 0 && (this.vulnFx -= dt) <= 0) { this.vulnFx = 0.35; const s = W.actor.rig.w.sternum; D.sparks.burst([s[0], s[1] - 0.2, s[2]], [0, 0.7, 0], 1 + Math.ceil(this.vuln / 2), VULN, { speed: 0.8, spread: 1, life: 0.7, size: 1, gravity: -1.5, kind: 'ember', light: false }); }
    if (this.store > 0 && (this.storeFx -= dt) <= 0 && D.vm.tipW) { this.storeFx = 0.2; const a = D.vm.inW, b = D.vm.tipW, u = Math.random(); D.sparks.burst([a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u], [0, 0.4, 0], 1, GOLD, { speed: 0.4, spread: 1, life: 0.5, size: 0.7, gravity: -0.6, kind: 'ember', light: false }); }
    // an opening that went by without a single cut: the thirsting blade takes its due
    { const open = W.vulnerable && W.state !== 'doomed'; if (open && !this.wasOpen) { this.openCut = false; this.pressed = 0; }
      if (!open && this.wasOpen && !this.openCut && (p = this.P('muramasa')) && pl.hp > 1) { pl.hp = Math.max(1, pl.hp - max * p.drink); D.hurtV = Math.max(D.hurtV, 0.5); this.say('thirst', 2); }
      this.wasOpen = open; }
    if (W.state === 'doomed' || W.surging) return;
    if (this.frenzyT > 0 && (this.frenzyT -= dt) <= 0) this.frenzyN = 0;
    if ((p = this.P('ally')) && (this.allyT += dt) >= p.every) { this.allyT = 0; this.ally((this.lastRaw || game.attack) * p.share, 'ally'); }
    if ((p = this.P('agents')) && (this.agentsT += dt) >= p.every) { this.agentsT = 0; const n = (this.lastRaw || game.attack) * p.share; const v = p.vuln || 0; for (let i = 0; i < p.n; i++) this.later(0.14 * i, () => this.ally(n, 'agents', 0.6, v)); }
    if ((p = this.P('fleet')) && (this.fleetT += dt) >= p.every) { this.fleetT = 0; this.volley((this.lastRaw || game.attack) * p.mult); }
    { const r = game.aff('regen'); if (r && pl.hp > 0) pl.hp = Math.min(max, pl.hp + max * r * dt); }
    if ((p = this.P('scabbard')) && pl.hp > 0 && (D.sinceHurt ?? 9) >= p.after) pl.hp = Math.min(max, pl.hp + max * p.rate * dt);
  }
  /** The drowned fleet fires (`total`: the whole broadside): shot falls about the foe out of the sky over the sea, one after another. */
  volley(total) {
    const D = this.D, W = this.W, n = Math.round(total * this.allyK() / 4); this.say('fleet', 6);
    for (let i = 0; i < 4; i++) this.later(0.16 * i, () => { if (!W.alive || W.state === 'doomed') return; const q = D.woundPoint(), s = [q[0] + (Math.random() - 0.5) * 1.6, q[1] + 0.1, q[2] + (Math.random() - 0.5) * 1.6];
      D.sparks.burst([s[0], s[1] + 3, s[2]], [0, -1, 0], 10, SEA, { speed: 12, spread: 0.1, life: 0.22, kind: 'spark', gravity: 4 }); D.sparks.flash(s, 'burst', SEA, { size: 0.5 * D.near(s), grow: 2.2, life: 0.14 }); D.shake = Math.max(D.shake, 0.5); D.magicHit(Math.max(1, n), 'ice', 'fleethit'); });
  }
  /** An echo of a pilgrim from another run steps out of the air and strikes once (`n`: its damage before what is worn adds; no guard stops it). */
  ally(n, word, size = 1, vuln = 0) {
    const D = this.D, W = this.W; if (!W.alive || W.state === 'doomed' || W.surging) return; const q = D.woundPoint(), s = [q[0] + (Math.random() - 0.5) * 0.8, q[1] + 0.2, q[2] + (Math.random() - 0.5) * 0.8];
    D.sparks.flash(s, 'slash', GHOST, { size: 1.6 * size, grow: 1.25, life: 0.22, rot: Math.random() * 6 }); D.sparks.burst(s, [0, 0.8, 0], Math.round(18 * size), GHOST, { speed: 2.5, life: 0.8, size: 1.2, gravity: -1.2, kind: 'ember', light: false });
    if (!this.allySaid) { this.allySaid = true; this.say(word, 0); }
    D.magicHit(Math.max(1, Math.round(n * this.allyK())), 'light', 'allyhit'); if (vuln) this.addVuln(vuln);
  }
}
