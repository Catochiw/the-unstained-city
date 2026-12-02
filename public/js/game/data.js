// The growth system's data: items, spells, tables and tunable rules. Pure data — no DOM, no three.js.
//
// The shape follows the classic "duel and master your gear" loop:
//   · five equipment slots (weapon, shield, helm, armour, ring);
//   · four attributes counted in POINTS — health, attack, shield, magic. An attribute is "own points + points from gear";
//     what a point is worth is in RULES (health points × hpPerPoint = life, one attack point = one damage per hit,
//     one shield point = one point of the block meter, magic points scale spells and recharge);
//   · two points for every level gained, one for every item mastered;
//   · a victory's experience is split into five equal shares, one per worn item. An item that is already mastered
//     wastes its share, and the bearer only gains what the items take in — so the way to keep growing is to keep
//     buying and wearing unfamiliar gear;
//   · elements come in opposing pairs (fire/ice, venom/shock, dark/light). A weapon's element is extra damage unless the
//     foe is immune; a shield's element is a yes/no ward: without it a blocked blow still delivers its elemental part.
// Every name, number and description here is our own.

import { HOMAGE } from './items-homage.js';
import { BUILD_ITEMS } from './items-builds.js';
import { EXTRA_ITEMS } from './items-extra.js';
export const SLOTS = ['weapon', 'shield', 'helm', 'armor', 'ring'];
export const SLOT_NAME = { weapon: '武器', shield: '盾', helm: '头盔', armor: '铠甲', ring: '戒指' };
export const STATS = ['health', 'attack', 'shield', 'magic'];
export const STAT_NAME = { health: '生命', attack: '攻击', shield: '护盾', magic: '魔力' };
export const STAT_HELP = {
  health: '每点 +60 生命上限。',
  attack: '每点让砍中的每一刀和怒击的基础伤害 +1，再乘上各自的倍率。',
  shield: '每点是盾牌一场战斗里多挡下的 1 点冲击；耗尽后盾被击碎，本场不能再格挡（法术「补盾」除外）。',
  magic: '每点让伤害法术每级多 10 点伤害、愈合每级多回 20 点生命（补盾不受影响）；魔力槽也回得更快。',
};

export const ELEMENTS = {
  fire: { name: '火', color: '#e9743a', foe: 'ice' },
  ice: { name: '冰', color: '#8fc7e8', foe: 'fire' },
  shock: { name: '雷', color: '#e8dc7a', foe: 'venom' },
  venom: { name: '蚀毒', color: '#8fbf5a', foe: 'shock' },
  light: { name: '圣光', color: '#f4e7b8', foe: 'dark' },
  dark: { name: '蚀影', color: '#9a7fd1', foe: 'light' },
};

/**
 * Spells. `rune` is the stroke order drawn with the swing keys after opening the spell (I ↑, K ↓, J ←, L →), in that order
 * only (halo ↑→↓ and umbra ↓→↑ are each other's reverse). A ring carries its spells at fixed levels: [id, level]. Power scales with the Magic total:
 *   bolt  damage = 10 × Magic × level (ignores the foe's guard and interrupts its blow, but opens nothing)
 *   heal  life   = (60 + 20 × Magic) × level          ward  block meter = +(2 + level) points, and mends a shattered shield
 */
export const SPELLS = {
  mend: { name: '愈合', sub: 'MEND', rune: 'IKI', desc: '恢复生命。', kind: 'heal' },
  ward: { name: '补盾', sub: 'WARD', rune: 'KIK', desc: '补回盾牌的耐久；碎了的盾也能补回来。', kind: 'ward' },
  cinder: { name: '余烬', sub: 'CINDER', rune: 'JIL', desc: '一团火砸向对手，无视架势，打断它正在出的招；对火免疫的对手只受相当于你魔力点数的伤害，除非你穿着毕业法袍。', kind: 'bolt', elem: 'fire' },
  rime: { name: '凝霜', sub: 'RIME', rune: 'LK', desc: '寒霜刺入甲缝，无视架势，打断它正在出的招；对冰免疫的对手只受相当于你魔力点数的伤害，除非你穿着毕业法袍。', kind: 'bolt', elem: 'ice' },
  levin: { name: '落雷', sub: 'LEVIN', rune: 'KJK', desc: '一道雷，无视架势，打断它正在出的招；对雷免疫的对手只受相当于你魔力点数的伤害，除非你穿着毕业法袍。', kind: 'bolt', elem: 'shock' },
  blight: { name: '蚀毒', sub: 'BLIGHT', rune: 'JKL', desc: '蚀毒渗进甲胄，无视架势，打断它正在出的招；对蚀毒免疫的对手只受相当于你魔力点数的伤害，除非你穿着毕业法袍。', kind: 'bolt', elem: 'venom' },
  halo: { name: '圣焰', sub: 'HALO', rune: 'ILK', desc: '一环圣焰，无视架势，打断它正在出的招；对圣光免疫的对手只受相当于你魔力点数的伤害，除非你穿着毕业法袍。', kind: 'bolt', elem: 'light' },
  umbra: { name: '蚀影', sub: 'UMBRA', rune: 'KLI', desc: '黑日的影子，无视架势，打断它正在出的招；对蚀影免疫的对手只受相当于你魔力点数的伤害，除非你穿着毕业法袍。', kind: 'bolt', elem: 'dark' },
};

// model: which mesh in assets/actors.bin shows the item (see gen/actors/items.js). tier only orders the shop.
export const ITEMS = [
  // ── weapons: attack points, sometimes an element (extra damage on every hit unless the foe is immune)
  { id: 'w_warden', slot: 'weapon', tier: 0, name: '旧卫兵剑', sub: "WARDEN'S SWORD", price: 0, xp: 200, bonus: { attack: 5 }, model: 'w_warden',
    aff: { combo: 0.1 }, perk: { id: 'veteran', text: '老兵的手：连击收尾的倍率 +0.1。' }, en: { perk: 'An old soldier’s hand: combo finishers +0.1.' },
    desc: '城门卫兵的制式单手剑。刃口补过三次，仍然笔直。' },
  { id: 'w_ferry', slot: 'weapon', tier: 1, name: '渡桥阔剑', sub: 'BRIDGE-FERRIER', price: 480, xp: 640, bonus: { attack: 9 }, model: 'w_ferry',
    crits: [0.08, 1.5], perk: { id: 'ferry', text: '8% 的机会暴击：这一刀 ×1.5。' }, en: { perk: 'An 8% chance of a critical hit: that cut ×1.5.' },
    desc: '剑身宽而短，护手是一截磨亮的桥钉。' },
  { id: 'w_ember', slot: 'weapon', tier: 2, name: '余烬弯刃', sub: 'EMBER FALCHION', price: 1250, xp: 1200, bonus: { attack: 13 }, elem: { type: 'fire', power: 6 }, model: 'w_ember',
    aff: { elem: 0.15 }, perk: { id: 'ember', text: '元素伤害 +15%。' }, en: { perk: 'Elemental damage +15%.' },
    desc: '单刃，刀背厚重。出鞘后刃上一直留着暗红。' },
  { id: 'w_rime', slot: 'weapon', tier: 3, name: '霜誓长剑', sub: 'RIMEOATH', price: 2900, xp: 2100, bonus: { attack: 18 }, elem: { type: 'ice', power: 9 }, model: 'w_rime',
    aff: { elem: 0.15 }, perk: { id: 'chill', per: 0.02, max: 0.1, text: '元素伤害 +15%；每砍中一刀让它慢 2%，本场最多慢 10%。' }, en: { perk: 'Elemental damage +15%; every cut slows the foe 2% for the rest of the fight, up to 10%.' },
    desc: '守夜人立誓时握过的剑。握久了手会发麻。' },
  { id: 'w_vesper', slot: 'weapon', tier: 4, name: '晚祷仪剑', sub: 'VESPER SWORD OF STATE', price: 6200, xp: 3500, bonus: { attack: 25, magic: 2 }, elem: { type: 'light', power: 12 }, model: 'w_vesper',
    aff: { spell: 0.15, soul: 0.03 }, perk: { id: 'vesper', text: '法术威力 +15%；每砍中一刀回复 3% 魔力。' }, en: { perk: 'Spell power +15%; every cut restores 3% magic.' },
    desc: '礼拜堂在暮钟时请出的仪剑，鎏金剑格，从未沾过血——直到现在。' },
  { id: 'w_eclipse', slot: 'weapon', tier: 5, name: '蚀日', sub: 'ECLIPSE', price: 13500, xp: 6000, bonus: { attack: 36 }, elem: { type: 'dark', power: 18 }, model: 'w_eclipse',
    aff: { leech: 0.03, dmg: 0.05 }, perk: { id: 'eclipseblade', text: '砍中的伤害 +5%，并吸回其中的 3%。' }, en: { perk: 'Your cuts deal +5%, and 3% of what they deal is drunk back.' },
    desc: '黑钢，剑脊上一道不反光的槽。据说是照着那轮黑日打的。' },

  // ── shields: points of the block meter, sometimes an elemental ward (a yes/no: that element is stopped when you block)
  { id: 's_plank', slot: 'shield', tier: 0, name: '旧木盾', sub: 'PLANK SHIELD', price: 0, xp: 200, bonus: { shield: 4 }, model: 's_plank',
    aff: { poise: 0.05 }, perk: { id: 'plank', text: '招架、闪避、格挡让它的破击条多涨 5%。' }, en: { perk: 'Parries, dodges and blocks fill its hidden measure 5% more.' },
    desc: '三块橡木板，铁箍，一道旧劈痕。' },
  { id: 's_kite', slot: 'shield', tier: 1, name: '铁缘鸢盾', sub: 'IRON-RIMMED KITE', price: 420, xp: 560, bonus: { shield: 7 }, model: 's_kite',
    aff: { cut: 0.03 }, perk: { id: 'kiteshield', text: '受到的伤害 -3%。' }, en: { perk: 'Damage taken −3%.' },
    desc: '下端收尖，护得住半条腿。' },
  { id: 's_gate', slot: 'shield', tier: 2, name: '门卫塔盾', sub: 'GATEWARD PAVISE', price: 1150, xp: 1100, bonus: { shield: 10 }, ward: 'fire', model: 's_gate',
    aff: { thorns: 0.1 }, perk: { id: 'gateplank', text: '被击中时，它受到你所受伤害的一成。' }, en: { perk: 'When you are struck, the foe takes a tenth of what you took.' },
    desc: '双塔门守军的方盾，盾面烫着城徽。' },
  { id: 's_rime', slot: 'shield', tier: 3, name: '霜纹圆盾', sub: 'RIMEBOUND TARGE', price: 2700, xp: 1900, bonus: { shield: 14 }, ward: 'ice', model: 's_rime',
    aff: { great: 0.1 }, perk: { id: 'rimeshield', text: '完美招架的时机宽 10%。' }, en: { perk: 'Perfect-parry timing +10%.' },
    desc: '盾心的铜凸钮常年结着白霜。' },
  { id: 's_seal', slot: 'shield', tier: 4, name: '圣徽盾', sub: 'SHIELD OF THE SEAL', price: 5800, xp: 3200, bonus: { shield: 19, health: 2 }, ward: 'light', model: 's_seal',
    aff: { spell: 0.1 }, perk: { id: 'seal', text: '法术威力 +10%。' }, en: { perk: 'Spell power +10%.' },
    desc: '盾面是钟与环的圣徽。礼拜堂只铸过七面。' },
  { id: 's_wheel', slot: 'shield', tier: 5, name: '蚀轮', sub: 'THE DARK WHEEL', price: 12500, xp: 5600, bonus: { shield: 26 }, ward: 'dark', model: 's_wheel',
    aff: { blockHit: 0.25 }, perk: { id: 'wheelrim', text: '每次格挡，盾缘撞回去：它受到挡下这一招四分之一的伤害。' }, en: { perk: 'Every block the rim strikes back: a quarter of the blow it stopped.' },
    desc: '一圈黑钢，中心空着，像被咬掉的太阳。' },

  // ── helms: health, and the odd extra
  { id: 'h_kettle', slot: 'helm', tier: 0, name: '旧铁盔', sub: 'KETTLE HAT', price: 0, xp: 200, bonus: { health: 1 }, model: 'h_kettle',
    aff: { cut: 0.03 }, perk: { id: 'kettle', text: '受到的伤害 -3%。' }, en: { perk: 'Damage taken −3%.' },
    desc: '宽檐，挡雨比挡剑强。' },
  { id: 'h_bascinet', slot: 'helm', tier: 1, name: '尖顶盔', sub: 'BASCINET', price: 520, xp: 620, bonus: { health: 3 }, model: 'h_bascinet',
    aff: { dodgeHit: 0.15 }, perk: { id: 'bascinet', text: '每次闪开一招，顺手还一刀：这一招伤害的一成半。' }, en: { perk: 'Every blow you get out of the way of, you answer: 15% of what it would have done.' },
    desc: '带锁子护颈的尖顶盔。' },
  { id: 'h_great', slot: 'helm', tier: 2, name: '巨盔', sub: 'GREAT HELM', price: 1500, xp: 1250, bonus: { health: 5, shield: 1 }, model: 'h_great',
    aff: { great: 0.08 }, perk: { id: 'greathelm', text: '完美招架的时机宽 8%。' }, en: { perk: 'Perfect-parry timing +8%.' },
    desc: '只留一道视缝。里面很安静。' },
  { id: 'h_crown', slot: 'helm', tier: 4, name: '金冠盔', sub: 'CROWNED HELM', price: 4800, xp: 3000, bonus: { health: 8, magic: 2 }, model: 'h_crown',
    aff: { spell: 0.1, soul: 0.02 }, perk: { id: 'crownplain', text: '法术威力 +10%；每砍中一刀回复 2% 魔力。' }, en: { perk: 'Spell power +10%; every cut restores 2% magic.' },
    desc: '盔顶箍着一圈鎏金百合冠。戴它的人不必自报姓名。' },
  { id: 'h_eclipse', slot: 'helm', tier: 5, name: '蚀冕', sub: 'CORONA', price: 11500, xp: 5400, bonus: { health: 12, attack: 3 }, model: 'h_eclipse',
    aff: { wrath: 0.15 }, perk: { id: 'eclipsehelm', text: '怒气积攒 +15%。' }, en: { perk: 'Wrath fills 15% faster.' },
    desc: '黑钢盔，冠齿向外张开，像日冕。' },

  // ── armour: health
  { id: 'a_gambeson', slot: 'armor', tier: 0, name: '旧棉甲', sub: 'GAMBESON', price: 0, xp: 200, bonus: { health: 2 }, model: 'a_gambeson',
    aff: { evade: 0.02 }, perk: { id: 'gambeson', text: '闪避的无敌时间 +0.02 秒。' }, en: { perk: 'Dodge invulnerability +0.02 s.' },
    desc: '絮了麻的厚棉甲，肩头磨得发亮。' },
  { id: 'a_mail', slot: 'armor', tier: 1, name: '锁子甲', sub: 'HAUBERK', price: 640, xp: 700, bonus: { health: 5 }, model: 'a_mail',
    aff: { cut: 0.04 }, perk: { id: 'hauberk', text: '受到的伤害 -4%。' }, en: { perk: 'Damage taken −4%.' },
    desc: '铆接的铁环，一件要打三万个。' },
  { id: 'a_plate', slot: 'armor', tier: 2, name: '卫兵板甲', sub: "WARDEN'S PLATE", price: 1900, xp: 1400, bonus: { health: 9 }, model: 'a_plate',
    aff: { cut: 0.06, thorns: 0.05 }, perk: { id: 'plate', text: '受到的伤害 -6%；被击中时，它受到你所受伤害的 5%。' }, en: { perk: 'Damage taken −6%; when you are struck, the foe takes 5% of what you took.' },
    desc: '胸甲、肩甲、裙甲俱全，城里的铁匠铺出的最后一批。' },
  { id: 'a_gilt', slot: 'armor', tier: 4, name: '鎏金礼甲', sub: 'GILT HARNESS', price: 5400, xp: 3300, bonus: { health: 14, magic: 1 }, model: 'a_gilt',
    aff: { regen: 0.002 }, perk: { id: 'gilt', text: '战斗中每秒回复 0.2% 的生命。' }, en: { perk: 'In a fight, regain 0.2% of your life a second.' },
    desc: '甲缘走着鎏金的珠线。为加冕礼打的，没等到那一天。' },
  { id: 'a_eclipse', slot: 'armor', tier: 5, name: '蚀甲', sub: 'UMBRAL HARNESS', price: 12000, xp: 5800, bonus: { health: 21, shield: 2 }, model: 'a_eclipse',
    aff: { leech: 0.03 }, perk: { id: 'eclipsearmor', text: '砍中伤害的 3% 吸回为生命。' }, en: { perk: '3% of the damage your cuts deal is drunk back.' },
    desc: '黑钢，不映火光。' },

  // ── rings: magic, and the spells they carry
  { id: 'r_ash', slot: 'ring', tier: 0, name: '灰烬指环', sub: 'ASHEN BAND', price: 0, xp: 200, bonus: { magic: 1 }, spells: [['mend', 1]], model: 'r_ash',
    aff: { soul: 0.02 }, perk: { id: 'ash', text: '每砍中一刀回复 2% 魔力。' }, en: { perk: 'Every cut restores 2% magic.' },
    desc: '一圈熏黑的铁。握拳时微微发热。' },
  { id: 'r_spark', slot: 'ring', tier: 1, name: '火种戒', sub: 'KINDLING RING', price: 700, xp: 760, bonus: { magic: 3 }, spells: [['mend', 1], ['cinder', 1]], model: 'r_spark',
    aff: { elem: 0.1 }, perk: { id: 'spark', text: '元素伤害 +10%。' }, en: { perk: 'Elemental damage +10%.' },
    desc: '戒面嵌着一粒石榴石，里面像有火在转。' },
  { id: 'r_frost', slot: 'ring', tier: 2, name: '霜戒', sub: 'RIME SIGNET', price: 1800, xp: 1500, bonus: { magic: 5 }, spells: [['mend', 2], ['rime', 2], ['ward', 1]], model: 'r_frost',
    aff: { mana: 0.15 }, perk: { id: 'frost', text: '魔力回得快 15%。' }, en: { perk: 'Magic returns 15% faster.' },
    desc: '银戒，蓝石。呵一口气，戒面会起雾。' },
  { id: 'r_storm', slot: 'ring', tier: 4, name: '雷戒', sub: 'LEVIN RING', price: 5000, xp: 3200, bonus: { magic: 8 }, spells: [['mend', 2], ['cinder', 3], ['levin', 3]], model: 'r_storm',
    crits: [0.08, 1.6], perk: { id: 'stormring', text: '8% 的机会暴击：这一刀 ×1.6。' }, en: { perk: 'An 8% chance of a critical hit: that cut ×1.6.' },
    desc: '金戒，黄石里有一道裂纹，据说是被雷劈出来的。' },
  { id: 'r_eclipse', slot: 'ring', tier: 5, name: '蚀戒', sub: 'RING OF THE DARK SUN', price: 11000, xp: 5600, bonus: { magic: 12 }, spells: [['mend', 3], ['ward', 3], ['levin', 4], ['umbra', 4]], model: 'r_eclipse',
    aff: { wrathDmg: 0.15 }, perk: { id: 'eclipsering', text: '怒击伤害 +15%。' }, en: { perk: 'The strike of wrath +15%.' },
    desc: '黑金，紫石。不要长时间盯着它看。' },

  // ── gear with a property of its own (perk: { id, text, … } — what it does is in duel.js; `text` is what the shop says).
  // Each wears its own colours on an existing model (palette: material → overrides) and may tint the sword's streak (fx.trail).
  // Some are named for the catchwords of the day; what they do is meant in earnest.
  { id: 'w_la', slot: 'weapon', tier: 1, name: '拉完了', sub: 'BOTTOM OF THE LIST', price: 260, xp: 420, bonus: { attack: 3 }, model: 'w_warden',
    perk: { id: 'la', k: 3, text: '伤害几乎垫底——但每砍中一刀，怒气涨得是别的剑的三倍。' }, fx: { trail: [1.5, 1.25, 1.0] },
    palette: { blade_worn: { color: [0.5, 0.36, 0.26], rough: 2.6, wear: [1, 0.4, 1], wearColor: [0.62, 0.5, 0.4] }, hiltiron: { color: [0.2, 0.15, 0.12] } },
    desc: '锈到刃口发圆。铁匠把它排在榜单最底下，连价钱都懒得刻。' },
  { id: 'w_bbq', slot: 'weapon', tier: 2, name: '芭比Q了', sub: 'WELL DONE', price: 1650, xp: 1300, bonus: { attack: 12 }, elem: { type: 'fire', power: 7 }, model: 'w_ember',
    perk: { id: 'burn', secs: 3, share: 0.2, text: '砍中后对手灼烧三秒，每秒再掉这一刀伤害的两成；再砍中就续烧，按最重的一刀算。烧不死它。' }, fx: { trail: [4.4, 1.7, 0.45] },
    palette: { ember_vein: { hex: '#ffb028', emit: 3.4 }, blade_ember: { color: [0.44, 0.24, 0.15], wearColor: [1, 0.7, 0.4] } },
    desc: '刀背上的暗红已经烧成了亮橙。被它碰过的东西，多半就这么完了。' },
  { id: 'w_toll', slot: 'weapon', tier: 3, name: '鸣钟', sub: 'THE TOLLING BLADE', price: 3600, xp: 2300, bonus: { attack: 17 }, elem: { type: 'light', power: 8 }, model: 'w_vesper',
    perk: { id: 'toll', every: 5, mult: 1, text: '每第五刀钟鸣一声：一圈钟波，把这一刀的伤害再打一遍。' }, fx: { trail: [3.2, 2.7, 1.6] },
    palette: { blade_bright: { color: [0.98, 0.76, 0.44], rough: 1.3, wearColor: [1, 0.88, 0.58] }, gem_yellow: { hex: '#eef4ff', emit: 1.1 } },
    desc: '用裂了的钟的铜重铸的剑。挥到第五下，它会替那口钟再响一次。' },
  { id: 'w_broke', slot: 'weapon', tier: 3, name: '破防了', sub: 'IT GOT TO ME', price: 3000, xp: 2100, bonus: { attack: 15 }, elem: { type: 'dark', power: 6 }, model: 'w_rime',
    perk: { id: 'broke', more: 0.3, vuln: 3, text: '被它的主人打出的破防，多持续三成的时间；每次破防，它叠上三层易伤。' }, fx: { trail: [3.6, 1.0, 1.3] },
    palette: { blade_rime: { color: [0.5, 0.1, 0.14], rough: 1.5, wearColor: [1, 0.6, 0.62] }, gem_blue: { hex: '#b3122a', emit: 0.7 }, hiltsilver: { color: [0.22, 0.2, 0.22] } },
    desc: '暗红的剑身，像一句戳到痛处的话。被它说中的人，要缓很久。' },
  { id: 'w_hang', slot: 'weapon', tier: 4, name: '夯爆了', sub: 'THE TAMPER', price: 7400, xp: 3900, bonus: { attack: 27 }, model: 'w_ferry',
    perk: { id: 'hang', add: 0.75, text: '连击的最后一击倍率再加 0.75，落下时连地面都震一下。' }, fx: { trail: [3.4, 2.7, 1.3] },
    palette: { blade_river: { color: [0.2, 0.2, 0.23], rough: 1.35, wearColor: [1, 0.92, 0.78] }, blade_fuller: { color: [1.15, 0.92, 0.5], rough: 0.9, wear: [0.5, 0.6, 0.8], wearColor: [1, 0.86, 0.5] }, hiltiron: { color: [0.95, 0.78, 0.46], rough: 0.9 }, gauntsteel: { color: [0.9, 0.74, 0.44] } },
    desc: '宽、短、沉，血槽里灌了金。筑城的人拿它当夯锤的样子打的——排在榜首，没人有异议。' },

  { id: 's_lock', slot: 'shield', tier: 3, name: '硬控', sub: 'HARD LOCK', price: 3100, xp: 2100, bonus: { shield: 13 }, model: 's_seal',
    perk: { id: 'hardlock', gain: 0.5, hold: 0.6, text: '完美招架时，它的破击条多涨五成；由完美招架打出的破防再多定住 0.6 秒。' },
    palette: { hiltgold: { tex: 'gearsteel', color: [1.3, 1.29, 1.24], rough: 0.75, wearColor: [0.98, 0.98, 0.95] }, hiltsilver: { color: [0.42, 0.5, 0.68], rough: 1.1 } },
    desc: '冷蓝的钢面，中心一枚银钉。被它架住的人，会站在原地想一会儿。' },
  { id: 's_corona', slot: 'shield', tier: 4, name: '日冕盾', sub: 'THE CORONA', price: 6600, xp: 3500, bonus: { shield: 18 }, ward: 'light', model: 's_wheel',
    perk: { id: 'corona', secs: 3, share: 0.12, text: '每次格挡（盾没被打碎），日冕的火从盾面迸出：它烧三秒，每秒掉挡下这一招一成二的血；再挡就续烧，按最重的一招算。烧不死它。' },
    palette: { hiltblack: { tex: 'gearbrass', hex: '#c8993f', tile: [0.12, 0.12], color: [1.18, 1.02, 0.72], rough: 0.8, wear: [1, 0.6, 0.95], wearColor: [1, 0.9, 0.6] }, blade_black: { tex: 'gearbrass', hex: '#d2a548', tile: [0.12, 0.12], color: [1.22, 1.04, 0.7], rough: 0.75, wear: [0.9, 0.6, 0.9], wearColor: [1, 0.92, 0.66] } },      // (the brass has no colour map of its own: its gold is the `hex`)
    desc: '把那只被咬掉的太阳翻过来铸：一圈鎏金，中心仍然空着，光从空处往外走。' },

  { id: 'h_ahead', slot: 'helm', tier: 2, name: '遥遥领先', sub: 'FAR AHEAD', price: 1700, xp: 1300, bonus: { health: 4, attack: 1 }, model: 'h_crown',
    perk: { id: 'ahead', wrath: 0.4, text: '每场战斗开始时，怒气至少已有四成。' },
    palette: { silver: { color: [0.2, 0.22, 0.3], rough: 1.3 }, gold: { color: [1.3, 1.1, 0.62] } },
    desc: '黑钢盔上箍着一圈比别人都高的冠。戴上它的人，开口第一句总是那四个字。' },
  { id: 'h_alive', slot: 'helm', tier: 3, name: '活人感', sub: 'STILL BREATHING', price: 3300, xp: 2200, bonus: { health: 6 }, model: 'h_bascinet',
    perk: { id: 'alive', grace: 1.2, text: '每场战斗一次：致命的一击只把你打到剩 1 点生命，并且片刻之内不再受伤。' },
    palette: { steel: { color: [1.05, 0.8, 0.52], rough: 1.2 }, mail: { color: [1.2, 1.0, 0.7] } },
    desc: '面甲里衬着一层旧呢子，带着上一个主人的体温。它最大的本事，是让你还在喘气。' },

  { id: 'a_ox', slot: 'armor', tier: 2, name: '牛马甲', sub: 'BEAST OF BURDEN', price: 2000, xp: 1500, bonus: { health: 7 }, model: 'a_mail',
    perk: { id: 'toil', gold: 0.3, xp: 0.15, text: '战斗所得的金币多三成，历练多一成半。' },
    palette: { mail: { color: [1.2, 1.02, 0.74] }, leather: { hex: '#5a3a1c' }, bronze: { color: [1.2, 1.0, 0.7] } },
    desc: '肩上有两道被扁担磨出来的亮痕。穿它的人干得最多，这一回总算也拿得多些。' },
  { id: 'a_mog', slot: 'armor', tier: 4, name: '碾压', sub: 'OUTCLASSED', price: 6000, xp: 3400, bonus: { health: 13 }, model: 'a_plate',
    perk: { id: 'mog', bonus: 0.25, text: '对等级不高于你的对手，砍中的伤害多两成半。' },
    palette: { steel: { color: [0.16, 0.17, 0.2], rough: 1.3, wearColor: [1, 0.9, 0.62] }, iron: { color: [1.7, 1.35, 0.7] }, mail: { color: [0.7, 0.7, 0.76] } },
    desc: '黑钢，每一道棱都描了金。它不讲道理，只讲高下。' },

  { id: 'r_meek', slot: 'ring', tier: 1, name: '已老实', sub: "I'LL BEHAVE", price: 900, xp: 800, bonus: { magic: 2 }, spells: [['mend', 1]], model: 'r_ash',
    perk: { id: 'meek', secs: 5, cut: 0.4, text: '挨了一下之后的五秒内，受到的伤害减四成。' },
    palette: { iron: { color: [1.7, 1.6, 1.4] } },
    desc: '一圈磨得发白的铁。挨过打的人戴着它，求一个放过。' },
  { id: 'r_self', slot: 'ring', tier: 2, name: '爱你老己', sub: 'KIND TO YOURSELF', price: 2200, xp: 1600, bonus: { magic: 4 }, spells: [['mend', 2], ['ward', 1]], model: 'r_frost',
    perk: { id: 'self', after: 4, rate: 0.02, text: '战斗中四秒既不挥剑也没挨打，就开始缓缓回血（每秒生命上限的 2%）。' },
    palette: { gem_blue: { hex: '#3fae6a', emit: 0.55 } },
    desc: '银戒，绿石。戒圈内侧刻着一行小字，是写给戴它的人自己的。' },
  { id: 'r_ease', slot: 'ring', tier: 3, name: '松弛感', sub: 'AT EASE', price: 3600, xp: 2300, bonus: { magic: 6 }, spells: [['mend', 2], ['ward', 2]], model: 'r_spark',
    perk: { id: 'ease', win: 0.08, text: '招架的判定更宽：来剑落下前再多 0.08 秒，按下都算。' },
    palette: { gem_garnet: { hex: '#e8dcc0', emit: 0.5 }, gold: { color: [0.92, 0.92, 0.98] } },
    desc: '戴得有点松，转起来没有声音。越不着急的人，越架得住。' },

  // ── a second armoury, for players: the catchwords of those who play (here and abroad), of the Souls-likes, and of the
  // machines that talk. Each does what its name says. `shape`: a model of its own in the asset, used when it is there
  // (else `model`, in the colours of `palette`). `en`: its description and property in English (its `sub` is its English
  // name). `secret`: never sold — found somewhere in the citadel (see SECRETS).
  // weapons
  { id: 'w_waster', slot: 'weapon', tier: 1, name: '菜就多练', sub: 'GIT GUD', price: 0, xp: 900, bonus: { attack: 4 }, model: 'w_warden', shape: 'w_waster', secret: true,
    perk: { id: 'gitgud', per: 0.08, max: 1.6, text: '没挨打期间每招架一次，砍中的伤害 +8%（最多 +160%）。挨一下、或这一场打完，就清零。' }, fx: { trail: [1.8, 1.5, 1.1] },
    palette: { blade_worn: { tex: 'shieldwood', hex: '#8a6a40', tile: [0.3, 0.6], color: [0.9, 0.74, 0.5], rough: 1.2, wear: [0.8, 0, 0.8] }, blade_fuller: { tex: 'shieldwood', hex: '#6a5030', tile: [0.3, 0.6], color: [0.6, 0.48, 0.32], rough: 1.2 } },
    desc: '一把练习用的木剑，刃口全是别人留下的豁口。它不替你打，它只记你练了多少。',
    en: { desc: 'A practice sword of ash, its edge all dents left by other people. It will not fight for you. It only keeps count of how much you have practised.', perk: 'Your cuts deal +8% for every parry since you were last struck (up to +160%). One blow taken, or the fight over, and the count is gone.' } },
  { id: 'w_dirk', slot: 'weapon', tier: 1, name: '滚键盘', sub: 'BUTTON MASHER', price: 700, xp: 700, bonus: { attack: 6 }, model: 'w_warden', shape: 'w_dirk',
    perk: { id: 'mash', k: 0.68, text: '收招快三成：下一剑不用等。' }, fx: { trail: [2.2, 2.3, 2.6] },
    palette: { blade_worn: { color: [0.95, 0.97, 1.05], rough: 1.1 } },
    desc: '短，轻，没有任何讲究。握着它的人不看对面出什么，只管按。',
    en: { desc: 'Short, light, and innocent of technique. Whoever holds it does not watch what the other is doing. They just keep pressing.', perk: 'Recovers a third sooner: the next cut need not wait.' } },
  { id: 'w_lag', slot: 'weapon', tier: 2, name: '四百六', sub: 'PING 460', price: 1300, xp: 1200, bonus: { attack: 12 }, model: 'w_warden',
    perk: { id: 'lag', secs: 0.46, now: 0.5, late: 0.95, text: '这一剑先到一半；0.46 秒后，剩下的那部分才追上来——合计 145%。' }, fx: { trail: [1.2, 2.6, 1.6] },
    palette: { blade_worn: { color: [0.55, 0.8, 0.62], rough: 1.4, wearColor: [0.8, 1, 0.86] }, hiltiron: { color: [0.1, 0.16, 0.12] } },
    desc: '剑身泛着信号灯的绿。你砍下去的时候它还在路上。',
    en: { desc: 'The blade has the green of a signal lamp. When your cut lands, most of it is still on its way.', perk: 'Half the blow arrives now. The rest catches up 0.46 seconds later — 145% in all.' } },
  { id: 'w_cleaver', slot: 'weapon', tier: 2, name: '别贪刀', sub: "DON'T GET GREEDY", price: 1500, xp: 1300, bonus: { attack: 13 }, model: 'w_ember', shape: 'w_cleaver',
    perk: { id: 'greedy', early: 0.4, late: 0.5, text: '每次破防的前三刀 +40%；从第五刀起，每一刀只剩一半。' }, fx: { trail: [2.8, 2.4, 1.9] },
    palette: { ember_vein: { hex: '#2a2a2e', emit: 0 }, blade_ember: { color: [0.62, 0.62, 0.66], rough: 1.5 } },
    desc: '刀背上刻着三道，不多不少。砍到第四下的人，通常已经听不见别人喊他了。',
    en: { desc: 'Three notches are cut in its spine, no more. Those who go for a fourth have usually stopped hearing their friends shout.', perk: 'The first three cuts of every opening deal +40%. From the fifth on, each deals half.' } },
  { id: 'w_parrot', slot: 'weapon', tier: 2, name: '随机鹦鹉', sub: 'STOCHASTIC PARROT', price: 1900, xp: 1500, bonus: { attack: 11 }, model: 'w_ferry', shape: 'w_sabre', shapePalette: { blade_bright: { color: [0.36, 0.78, 0.46], rough: 1.2, wearColor: [1, 0.92, 0.45] }, hiltsilver: { color: [0.95, 0.18, 0.12] }, grip_black: { color: [0.6, 0.5, 0.06] } },
    perk: { id: 'parrot', chance: 0.35, share: 0.6, text: '每砍中一刀，有三成半的机会被它原样复述一遍（这一刀伤害的六成）。' }, fx: { trail: [1.4, 2.8, 1.2] },
    palette: { blade_river: { color: [0.3, 0.72, 0.42], rough: 1.3, wearColor: [1, 0.9, 0.4] }, hiltiron: { color: [0.8, 0.14, 0.1] }, gauntsteel: { color: [1.1, 0.9, 0.3] } },
    desc: '护手涂成红黄绿三色。它并不懂自己在砍什么，但常常砍得像懂一样。',
    en: { desc: 'Its guard is enamelled red, yellow and green. It has no idea what it is cutting, and very often cuts as though it had.', perk: 'Each cut has a 35% chance of being said again, word for word, at 60%.' } },
  { id: 'w_cudgel', slot: 'weapon', tier: 2, name: '削弱之棒', sub: 'THE NERF BAT', price: 0, xp: 1400, bonus: { attack: 10 }, model: 'w_warden', shape: 'w_cudgel', secret: true,
    perk: { id: 'nerf', per: 0.03, max: 0.45, text: '每砍中一刀，对手这一场的伤害 -3%（最多 -45%）。' }, fx: { trail: [2.0, 1.6, 1.2] },
    palette: { blade_worn: { tex: 'shieldwood', hex: '#5a4026', tile: [0.3, 0.6], color: [0.55, 0.42, 0.3], rough: 1.3, wear: [0.9, 0, 0.9] } },
    desc: '有人把它落在了兵器架旁边。被它敲过的东西，下个版本都会弱一点。',
    en: { desc: 'Somebody left it by the weapon rack. Whatever it touches is a little weaker in the next patch.', perk: 'Every cut takes 3% off the foe’s damage for the rest of the fight (up to 45%).' } },
  { id: 'w_sabre', slot: 'weapon', tier: 3, name: '打得不错', sub: 'GG EZ', price: 2800, xp: 2000, bonus: { attack: 15 }, model: 'w_rime', shape: 'w_sabre',
    perk: { id: 'ggez', secs: 45, text: '四十五秒之内结束的战斗，金币翻倍。' }, fx: { trail: [2.6, 2.6, 3.0] },
    palette: { blade_rime: { color: [1.0, 1.0, 1.06], rough: 1.0 }, gem_blue: { hex: '#f2f2f2', emit: 0.4 } },
    desc: '一把很客气的弯刀。客气话是它说的，至于是不是真心——看用了多久。',
    en: { desc: 'A very polite sabre. The courtesies are its own. Whether they are meant depends on how long the fight took.', perk: 'A fight ended within 45 seconds pays double gold.' } },
  { id: 'w_flamberge', slot: 'weapon', tier: 3, name: '快慢刀', sub: 'THE DELAYED SWING', price: 3300, xp: 2200, bonus: { attack: 16 }, model: 'w_vesper', shape: 'w_flamberge', shapePalette: { blade_ember: { color: [0.82, 0.8, 0.76], rough: 1.2, wearColor: [0.96, 0.97, 1] } },
    perk: { id: 'delay', mult: 2.2, text: '每次破防里的第三、第六……刀是慢半拍的重击：×2.2。' }, fx: { trail: [3.0, 2.2, 1.4] },
    palette: { blade_bright: { color: [0.8, 0.78, 0.74], rough: 1.3 } },
    desc: '波浪形的刃。举起来的时候你以为它要落了，它偏不。',
    en: { desc: 'A wave-edged blade. It goes up, you are sure it is about to come down, and it declines.', perk: 'Every third cut of an opening is the slow one: ×2.2.' } },
  { id: 'w_broken', slot: 'weapon', tier: 3, name: '回光返照', sub: 'LAST BREATH', price: 0, xp: 2100, bonus: { attack: 12 }, model: 'w_warden', shape: 'w_broken', secret: true,
    perk: { id: 'lastbreath', below: 0.3, bonus: 0.6, heal: 0.04, text: '生命低于三成时：砍中的伤害 +60%，每砍中一刀回复生命上限的 4%。' }, fx: { trail: [3.2, 1.2, 1.0] },
    palette: { blade_worn: { color: [0.6, 0.6, 0.64], rough: 1.8 } },
    desc: '卧像手里的那把剑只剩半截。握它的人越是快倒下，它越不肯松。',
    en: { desc: 'Half of the sword the effigy held. The nearer its bearer is to falling, the less it will let go.', perk: 'Below 30% life: your cuts deal +60%, and every cut restores 4% of your life.' } },
  { id: 'w_wedge', slot: 'weapon', tier: 3, name: '逃课', sub: 'CHEESE', price: 0, xp: 2300, bonus: { attack: 14 }, model: 'w_ferry', shape: 'w_wedge', secret: true, shapePalette: { wedge_plate: { color: [1.35, 1.05, 0.32], rough: 1.3, wearColor: [1, 0.95, 0.6] } },
    perk: { id: 'cheese', gain: 0.5, mult: 2, text: '怒气攒得快五成；怒击的伤害翻倍。机制是什么？不重要。' }, fx: { trail: [3.4, 2.9, 0.8] },
    palette: { blade_river: { color: [1.3, 1.05, 0.3], rough: 1.2, wearColor: [1, 0.95, 0.6] }, blade_fuller: { color: [0.9, 0.62, 0.12] } },
    desc: '一块带洞的楔形厚刃，黄得可疑。它藏在侧廊，等不想按规矩来的人。',
    en: { desc: 'A thick wedge of a blade, full of holes and suspiciously yellow. It waits in the side aisle for those who would rather not learn the fight.', perk: 'Wrath builds 50% faster and its strike deals double. What were the mechanics? Never mind.' } },
  { id: 'w_mirage', slot: 'weapon', tier: 4, name: '幻觉', sub: 'HALLUCINATION', price: 0, xp: 3300, bonus: { attack: 22 }, model: 'w_rime', secret: true,
    perk: { id: 'halluc', big: 0.25, mult: 2.5, zero: 0.12, text: '每一刀：四分之一的机会 ×2.5；一成二的机会是它编的，伤害为 0。它对两种结果同样有把握。' }, fx: { trail: [2.2, 1.6, 3.6] },
    palette: { blade_rime: { color: [0.9, 0.7, 1.2], rough: 0.7, wearColor: [0.7, 1.1, 1.2] }, gem_blue: { hex: '#b06cff', emit: 0.9 }, hiltsilver: { color: [0.9, 0.86, 1.1] } },
    desc: '在黑日下向祭坛祈祷得到的剑。它是不是真的在那里，要砍下去才知道。',
    en: { desc: 'Got by praying at the altar under the black sun. Whether it is really there you will know when it lands.', perk: 'Every cut: a one-in-four chance of ×2.5; about one in eight it made the whole thing up and deals 0. It is equally sure of both.' } },
  { id: 'w_great', slot: 'weapon', tier: 4, name: '大的要来了', sub: 'THE BIG ONE', price: 0, xp: 3600, bonus: { attack: 30 }, model: 'w_eclipse', shape: 'w_great', secret: true,
    perk: { id: 'bigone', secs: 5, max: 2, text: '离上一刀砍中越久，下一刀越重：五秒半蓄满，×3。' }, fx: { trail: [3.4, 3.0, 2.4] },
    palette: { blade_black: { color: [0.5, 0.52, 0.56], rough: 1.3 } },
    desc: '插在望海台尽头，面朝大海。举起它需要时间，等它落下的人需要的时间更长。',
    en: { desc: 'Planted at the far end of the parvis, facing the sea. It takes time to raise, and longer to wait for.', perk: 'The longer since your last cut, the heavier the next: five and a half seconds for the whole of it, ×3.' } },
  { id: 'w_court', slot: 'weapon', tier: 5, name: '氪金', sub: 'PAY TO WIN', price: 6480, xp: 4200, bonus: { attack: 20 }, elem: { type: 'light', power: 8 }, model: 'w_vesper', shape: 'w_court', shapePalette: { gem_yellow: { hex: '#ff4fa0', emit: 1.4 }, gem_garnet: { emit: 0.7 }, gem_blue: { emit: 0.7 } },
    perk: { id: 'p2w', per: 0.01, max: 1.5, text: '钱袋里每有 100 金，砍中的伤害 +1%（最多 +150%）。' }, fx: { trail: [3.6, 3.0, 1.2] },
    palette: { blade_bright: { color: [1.1, 1.0, 0.8], rough: 0.9 }, gem_yellow: { hex: '#ff4fa0', emit: 1.2 } },
    desc: '剑脊上一路嵌着宝石，价钱是个大家都认得的数。它不问你练了多久。',
    en: { desc: 'Stones are set the length of its fuller, and its price is a number everyone knows. It does not ask how long you have practised.', perk: 'Your cuts deal +1% for every 100 gold in your purse (up to +150%).' } },
  { id: 'w_slayer', slot: 'weapon', tier: 5, name: '屠龙宝刀', sub: 'ONE HIT 999', price: 0, xp: 5200, bonus: { attack: 33 }, elem: { type: 'fire', power: 10 }, model: 'w_vesper', shape: 'w_slayer', secret: true, shapePalette: { gem_garnet: { hex: '#ff3a1c', emit: 2.2 }, gem_yellow: { emit: 1.4 }, gem_blue: { emit: 1.0 }, slayer_gilt: { emit: 0.15 } },
    perk: { id: 'nine', mult: 9.99, text: '每场战斗命中的第一刀：×9.99。' }, fx: { trail: [5.0, 3.2, 0.8] },
    palette: { blade_bright: { tex: 'gearbrass', hex: '#e2b24a', tile: [0.12, 0.12], color: [1.3, 1.1, 0.7], rough: 0.7, wearColor: [1, 0.95, 0.7] }, gem_yellow: { hex: '#ff3a1c', emit: 2.2 } },
    desc: '金得过分，翅膀形的护手，剑格上一颗大得离谱的石头。它就立在王座后面，点一下就送——是兄弟，就来拿。',
    en: { desc: 'Gilt past all reason, a guard of spread wings, a stone of absurd size. It stands behind the throne, free to whoever clicks. Brother, come and get it.', perk: 'The first cut of every fight: ×9.99.' } },

  // shields
  { id: 's_buckler', slot: 'shield', tier: 2, name: '技术问题', sub: 'SKILL ISSUE', price: 1200, xp: 1100, bonus: { shield: 3 }, model: 's_rime', shape: 's_buckler',
    perk: { id: 'skillissue', gain: 0.6, text: '招架让对手的破击条多涨六成。至于格挡——它只有巴掌大。' },
    palette: { rimeplate: { color: [0.5, 0.5, 0.55], rough: 1.5 } },
    desc: '拳头大的一面小圆盾。挡不住？那不是盾的问题。',
    en: { desc: 'A buckler the size of a fist. Cannot block with it? That is not the shield’s problem.', perk: 'Parries fill the foe’s hidden measure 60% faster. As for blocking — it is the size of your hand.' } },
  { id: 's_cartwheel', slot: 'shield', tier: 3, name: '轮椅', sub: 'THE WHEELCHAIR', price: 0, xp: 2000, bonus: { shield: 16 }, model: 's_wheel', shape: 's_cartwheel', secret: true,
    perk: { id: 'wheelchair', text: '对手每一套的第一招，它自动替你挡下（能挡的招，盾还没碎）。' },
    palette: { blade_black: { tex: 'shieldwood', hex: '#6a5236', tile: [0.3, 0.6], color: [0.6, 0.5, 0.4], rough: 1.1, wear: [0.9, 0, 0.9] }, hiltblack: { color: [0.16, 0.16, 0.18] } },
    desc: '靠在枯树上的一只车轮，辐条间绑了个把手。坐上去的人都说：这有什么难的。',
    en: { desc: 'A cart wheel leaning on a dead tree, a grip lashed between its spokes. Everyone who has sat in it says the same thing: what was so hard about that?', perk: 'The first blow of every pattern is blocked for you (if it can be blocked, and the shield still holds).' } },
  { id: 's_mirror', slot: 'shield', tier: 3, name: '你说得完全正确', sub: "YOU'RE ABSOLUTELY RIGHT", price: 3400, xp: 2200, bonus: { shield: 12 }, model: 's_seal', shape: 's_mirror',
    perk: { id: 'right', back: 0.5, text: '每次被打中之后，下一次格挡不耗耐久，并把挡下的这一招五成还给它（无视架势）。' },
    palette: { hiltgold: { tex: 'gearsteel', color: [1.5, 1.5, 1.5], rough: 0.4 }, hiltsilver: { color: [1.4, 1.4, 1.45], rough: 0.4 } },
    desc: '镜面一样亮的盾。每挨一下，它都先诚恳地承认你是对的，然后才把事情做对。',
    en: { desc: 'A shield polished like a mirror. Each time you are struck it first agrees, sincerely, that you were right — and only then does the thing properly.', perk: 'After every blow that lands on you, your next block costs no shield and sends half of the blow it stops back at the foe (no guard stops it).' } },
  { id: 's_busy', slot: 'shield', tier: 4, name: '服务器繁忙', sub: 'SERVER BUSY', price: 5200, xp: 3000, bonus: { shield: 15 }, model: 's_rime',
    perk: { id: 'busy', chance: 0.12, text: '对手的每一招有一成二的机会超时：它根本没有到——算你及时闪开了它。请稍后再试。' },
    palette: { rimeplate: { color: [0.36, 0.5, 0.95], rough: 1.0, wearColor: [0.8, 0.9, 1.2] }, gauntbrass: { color: [0.8, 0.86, 1.1] } },
    desc: '盾面上一圈转个不停的浅蓝光。来剑有时会停在半路，像在等什么回话。',
    en: { desc: 'A ring of pale blue light goes round and round its face. Now and then a blow stops half-way, as if waiting for a reply.', perk: 'Every blow against you has a 12% chance of timing out: it never arrives, and counts as a dodge in time. Please try again later.' } },

  // helms
  { id: 'h_goblin', slot: 'helm', tier: 1, name: '捡垃圾', sub: 'LOOT GOBLIN', price: 800, xp: 800, bonus: { health: 2 }, model: 'h_kettle',
    perk: { id: 'goblin', purse: 1, chest: 0.4, text: '路上捡到的钱袋金币翻倍，宝箱里的多四成。' },
    palette: { wardsteel: { color: [0.5, 0.42, 0.2], rough: 1.6 }, leather: { hex: '#6a5a2a' } },
    desc: '帽檐压得很低，方便看地。路过的每一个角落，它都要翻一翻。',
    en: { desc: 'Its brim is pulled low, the better to watch the ground. It cannot pass a corner without turning it over.', perk: 'Purses you pick up hold twice the gold, chests 40% more.' } },
  { id: 'h_first', slot: 'helm', tier: 2, name: '初见杀', sub: 'FIRST-TRY KILLER', price: 1600, xp: 1300, bonus: { health: 4 }, model: 'h_great',
    perk: { id: 'first', text: '每场战斗里第一下本该打中你的攻击，不算。' },
    palette: { steel: { color: [0.6, 0.2, 0.2], rough: 1.4 } },
    desc: '盔顶有一道被劈开又焊上的缝。第一次见的招，它替你吃过了。',
    en: { desc: 'There is a seam in its crown where it was split and welded. The move you have never seen before — it has taken that one for you already.', perk: 'In every fight, the first blow that should have struck you does not count.' } },
  { id: 'h_drake', slot: 'helm', tier: 3, name: '奶黄龙盔', sub: 'THE CUSTARD DRAKE', price: 3000, xp: 2100, bonus: { health: 7 }, model: 'h_crown', shape: 'h_drake',
    perk: { id: 'drake', cut: 0.12, text: '对着它，谁都下不去重手：受到的伤害 -12%。' },
    palette: { silver: { color: [1.5, 1.25, 0.5], rough: 0.9 }, gold: { color: [1.3, 0.9, 0.3] } },
    desc: '圆滚滚的小龙盔，奶黄色。它坚称自己才是真的那一条。',
    en: { desc: 'A round little dragon of a helm, the colour of custard. It insists that it is the real one.', perk: 'Nobody can bring themselves to hit it hard: damage taken −12%.' } },
  { id: 'h_reader', slot: 'helm', tier: 3, name: '读指令', sub: 'INPUT READER', price: 3600, xp: 2300, bonus: { health: 5 }, model: 'h_bascinet',
    perk: { id: 'reader', more: 0.6, text: '这回轮到你读它：完美招架的时机宽六成。' },
    palette: { steel: { color: [0.22, 0.3, 0.42], rough: 1.2 }, mail: { color: [0.9, 1.0, 1.3] } },
    desc: '视缝后面像是有另一双眼睛。它不看剑，它看的是出剑的人按了什么。',
    en: { desc: 'There seems to be a second pair of eyes behind the slit. It does not watch the sword. It watches what the swordsman pressed.', perk: 'Your turn to read the inputs: the timing of a perfect parry is 60% wider.' } },
  { id: 'h_ctx', slot: 'helm', tier: 3, name: '上下文窗口', sub: 'CONTEXT WINDOW', price: 3900, xp: 2400, bonus: { health: 6, magic: 1 }, model: 'h_great',
    perk: { id: 'context', text: '连击的招式不会因为它恢复架势而被忘掉：下一次破防接着上一次打。' },
    palette: { steel: { color: [0.85, 0.9, 1.0], rough: 0.9 } },
    desc: '一顶视缝特别宽的盔。上一次说到哪儿了，它都记得——直到装不下为止。',
    en: { desc: 'A helm with an unusually wide slit. It remembers exactly where you left off — until there is no more room.', perk: 'A pattern of cuts is not forgotten when the foe recovers its guard: the next opening carries on from the last.' } },
  { id: 'h_think', slot: 'helm', tier: 4, name: '深度思考', sub: 'DEEP THOUGHT', price: 5600, xp: 3200, bonus: { health: 8, magic: 2 }, model: 'h_crown',
    perk: { id: 'think', slow: 0.14, text: '来剑飞在半空的那一瞬，时间慢一成四。' },
    palette: { silver: { color: [0.3, 0.34, 0.5], rough: 1.0 }, gold: { color: [0.6, 0.9, 1.6] } },
    desc: '冠齿上各有一点会依次亮起的光。它想得很慢，但都想到了。',
    en: { desc: 'A point of light sits on each tine of its crown, and they come on one after another. It thinks slowly, and misses nothing.', perk: 'While a blow is in the air, time runs 14% slower.' } },

  // armour
  { id: 'a_free', slot: 'armor', tier: 1, name: '白嫖', sub: 'FREELOADER', price: 0, xp: 700, bonus: { health: 3 }, model: 'a_gambeson',
    perk: { id: 'free', chance: 0.25, text: '喝药剂时有四分之一的机会不消耗。' },
    palette: { quilt: { color: [1.3, 1.3, 1.25] } },
    desc: '一件洗得发白的棉甲，标价是零。穿它的人什么都想要，一分都不想出。',
    en: { desc: 'A gambeson washed almost white. Its price is nothing. Its wearer wants everything and means to pay for none of it.', perk: 'A draught has a one-in-four chance of not being used up.' } },
  { id: 'a_afk', slot: 'armor', tier: 2, name: '挂机', sub: 'AFK', price: 1700, xp: 1300, bonus: { health: 6 }, model: 'a_mail',
    perk: { id: 'afk', secs: 1.5, cut: 0.5, text: '站着不动也不挥剑满一秒半后，受到的伤害减半。' },
    palette: { mail: { color: [0.7, 0.72, 0.8] }, leather: { hex: '#30343a' } },
    desc: '穿上它的人看起来像是去倒水了。他其实还在。',
    en: { desc: 'Its wearer looks as if they had stepped away for a glass of water. They are, in fact, still here.', perk: 'After a second and a half of neither moving nor swinging, you take half damage.' } },
  { id: 'a_roll', slot: 'armor', tier: 2, name: '翻滚', sub: 'PANIC ROLL', price: 1800, xp: 1400, bonus: { health: 5 }, model: 'a_gambeson',
    perk: { id: 'roll', iframes: 0.12, bonus: 0.5, text: '闪避的无敌时间多 0.12 秒；闪开一招后的第一刀 +50%。' },
    palette: { quilt: { color: [0.5, 0.42, 0.34] }, leather: { hex: '#2a1c12' } },
    desc: '肘和膝都磨穿了。遇事不决，先滚一个。',
    en: { desc: 'Worn through at the elbows and the knees. When in doubt, roll.', perk: 'The dodge is safe for 0.12 seconds longer, and the first cut after dodging a blow deals +50%.' } },
  { id: 'a_glass', slot: 'armor', tier: 3, name: '玻璃大炮', sub: 'GLASS CANNON', price: 2600, xp: 1900, bonus: { attack: 3 }, model: 'a_plate',
    perk: { id: 'glass', out: 0.4, in: 0.4, text: '砍中的伤害 +40%；受到的伤害也 +40%。' },
    palette: { steel: { color: [1.0, 1.25, 1.4], rough: 0.5, wearColor: [1.2, 1.3, 1.4] }, iron: { color: [1.4, 1.6, 1.8] } },
    desc: '薄得透光的甲。里面的人打得很疼，也很怕疼。',
    en: { desc: 'Armour thin enough to see daylight through. Whoever is inside hits very hard, and would very much rather not be hit.', perk: 'Your cuts deal +40% damage. You take +40% damage.' } },
  { id: 'a_align', slot: 'armor', tier: 3, name: '安全对齐', sub: 'SAFELY ALIGNED', price: 3000, xp: 2100, bonus: { health: 11 }, model: 'a_mail',
    perk: { id: 'align', in: 0.25, out: 0.1, text: '受到的伤害 -25%；砍中的伤害 -10%。它很抱歉，但这是为你好。' },
    palette: { mail: { color: [1.3, 1.25, 1.1] }, leather: { hex: '#c9b28a' }, bronze: { color: [1.4, 1.2, 0.8] } },
    desc: '每一个环都磨圆了，不会刮伤任何人。包括对面。',
    en: { desc: 'Every ring has been rounded off, so that it cannot scratch anybody. That includes the other side.', perk: 'Take 25% less damage. Your cuts deal 10% less. It is sorry, but this is for your own good.' } },
  { id: 'a_suffer', slot: 'armor', tier: 4, name: '受苦', sub: 'THE SUFFERING', price: 5000, xp: 3000, bonus: { health: 10 }, model: 'a_plate',
    perk: { id: 'suffer', max: 0.8, text: '生命越低，砍中的伤害越高：剩一成或更少时 +80%。' },
    palette: { steel: { color: [0.32, 0.1, 0.1], rough: 1.5, wearColor: [0.9, 0.5, 0.45] }, iron: { color: [0.5, 0.2, 0.2] } },
    desc: '暗红的旧甲，内衬早被汗和血浸硬了。穿它的人是自愿的，每一次都是。',
    en: { desc: 'Old harness of a dark red, its lining long since stiff with sweat and blood. Its wearer chose this. Every single time.', perk: 'The less life you have, the harder your cuts: +80% with a tenth of it left, or less.' } },

  // rings
  { id: 'r_grind', slot: 'ring', tier: 1, name: '肝帝', sub: 'THE GRINDER', price: 950, xp: 900, bonus: { magic: 2 }, spells: [['mend', 1]], model: 'r_ash',
    perk: { id: 'grind', xp: 0.3, text: '战斗所得的历练多三成。' },
    palette: { iron: { color: [0.9, 0.4, 0.3] } },
    desc: '戒圈被磨出了一道沟。它的主人不睡觉。',
    en: { desc: 'A groove has been worn right round it. Its owner does not sleep.', perk: '+30% experience from fights.' } },
  { id: 'r_clip', slot: 'ring', tier: 2, name: '回形针', sub: 'PAPERCLIP MAXIMIZER', price: 2100, xp: 1500, bonus: { magic: 3 }, spells: [['mend', 2]], model: 'r_ash',
    perk: { id: 'clip', share: 0.25, text: '每一刀伤害的四分之一变成金币，打赢这一场才到手。它只想要更多。' },
    palette: { iron: { color: [1.8, 1.8, 1.9] } },
    desc: '一根弯成戒指的钢丝。它只有一个目标，而且不会停。',
    en: { desc: 'A length of steel wire bent into a ring. It has one goal, and it will not stop.', perk: 'A quarter of every cut’s damage becomes gold, paid when you win the fight. It only wants more.' } },
  { id: 'r_bonfire', slot: 'ring', tier: 2, name: '篝火', sub: 'THE BONFIRE', price: 2400, xp: 1600, bonus: { magic: 3 }, spells: [['mend', 2], ['cinder', 1]], model: 'r_spark',
    perk: { id: 'bonfire', secs: 3, rate: 0.05, text: '战斗之外，站定三秒后开始回血（每秒 5%）。坐一会儿再走。' },
    palette: { gem_garnet: { hex: '#ff7a1c', emit: 1.2 } },
    desc: '戒面里有一小团火，怎么晃都不灭。走累了的人看着它，就不那么想放弃。',
    en: { desc: 'A small fire sits in the stone and will not go out however you shake it. The weary look at it and are a little less minded to give up.', perk: 'Out of a fight, stand still for three seconds and your life returns (5% a second). Sit a while.' } },
  { id: 'r_nohit', slot: 'ring', tier: 3, name: '无伤', sub: 'NO-HIT RUN', price: 3200, xp: 2200, bonus: { magic: 4 }, spells: [['mend', 2], ['ward', 2]], model: 'r_frost',
    perk: { id: 'nohit', bonus: 0.6, text: '一下都没挨就打赢的战斗：历练和金币 +60%。' },
    palette: { gem_blue: { hex: '#f4f4ff', emit: 0.8 } },
    desc: '一枚没有任何划痕的银戒。它的上一个主人录了像。',
    en: { desc: 'A silver ring without a single scratch. Its last owner recorded the whole thing.', perk: 'A fight won without taking a blow pays +60% experience and gold.' } },
  { id: 'r_prompt', slot: 'ring', tier: 3, name: '提示词', sub: 'THE PROMPT', price: 3500, xp: 2300, bonus: { magic: 9 }, spells: [['mend', 2], ['cinder', 2], ['rime', 2], ['levin', 2]], model: 'r_storm',
    perk: { id: 'prompt', power: 0.4, fast: 0.4, text: '法术威力 +40%，魔力回得快四成。咒语写得好，什么都能要到。' },
    palette: { gem_yellow: { hex: '#7cf0d0', emit: 0.9 }, gold: { color: [0.8, 0.9, 1.0] } },
    desc: '戒圈内侧密密地刻满了字，开头是「你是一位……」。',
    en: { desc: 'The inside of the band is covered in fine writing. It begins: “You are a …”', perk: 'Spells are 40% stronger and magic returns 40% faster. Word the spell well and you may ask for anything.' } },
  { id: 'r_save', slot: 'ring', tier: 4, name: '读档', sub: 'SAVE SCUM', price: 4800, xp: 2900, bonus: { magic: 6 }, spells: [['mend', 3], ['ward', 2]], model: 'r_eclipse',
    perk: { id: 'save', below: 0.5, text: '每场战斗一次：会把你打到半血以下的那一击（按减伤之前的伤害算），当它没发生过。' },
    palette: { gem_violet: { hex: '#48e0ff', emit: 0.9 } },
    desc: '转一下戒面，刚才那一下就不算了。只能转一次，它也有它的底线。',
    en: { desc: 'Turn the stone, and what just happened did not. It turns once only. Even it has standards.', perk: 'Once a fight: the blow that would take you below half your life (reckoned before anything you wear softens it) never happened.' } },
  { id: 'r_rng', slot: 'ring', tier: 4, name: '欧皇', sub: 'BLESSED BY RNG', price: 0, xp: 3000, bonus: { magic: 5 }, spells: [['mend', 2], ['halo', 2]], model: 'r_storm', secret: true,
    crits: [0.2, 1.4], perk: { id: 'rng', gold: 0.5, text: '两成的机会暴击：这一刀 ×1.4；宝箱和钱袋里的金币多五成。' },
    palette: { gem_yellow: { hex: '#ffe36a', emit: 1.6 } },
    desc: '井里捞上来的金戒。有人投了一枚就中，有人投到了保底。',
    en: { desc: 'A gold ring brought up out of the well. Some got it for a single coin. Some had to wait for the pity.', perk: 'A 20% chance of a critical hit: that cut ×1.4; chests and purses hold 50% more gold.' } },
  { id: 'r_sun', slot: 'ring', tier: 4, name: '赞美太阳', sub: 'PRAISE THE SUN', price: 0, xp: 3000, bonus: { magic: 6, health: 2 }, spells: [['mend', 2], ['halo', 3]], model: 'r_spark', secret: true,
    perk: { id: 'sun', heal: 0.04, light: 0.5, text: '每次完美招架回复生命上限的 4%；圣光法术威力 +50%。' },
    palette: { gem_garnet: { hex: '#ffd24a', emit: 1.8 }, gold: { color: [1.3, 1.1, 0.6] } },
    desc: '落日照在祭坛上的时候求来的。戴着它的人常常忍不住举起双手。',
    en: { desc: 'Asked for at the altar while the setting sun lay on it. Its wearers find it hard not to raise both arms.', perk: 'A perfect parry restores 4% of your life; spells of light are 50% stronger.' } },

  // ── the high armoury: what lies beyond the sixth tier, for those who have walked the road many times. Prices run from
  // about twenty thousand to nearly six hundred thousand: a whole run's spoils, then several. fx.motes: what drifts off the
  // blade in the pilgrim's hand ({ col, kind ('ember' rises, 'spark' snaps), rate a second, g (gravity: − rises) }).
  // weapons — the sixth tier
  { id: 'w_rimeheart', slot: 'weapon', tier: 6, name: '霜心', sub: 'HEART OF RIME', price: 19800, xp: 7000, bonus: { attack: 44 }, elem: { type: 'ice', power: 14 }, model: 'w_rime', shape: 'w_flamberge',
    shapePalette: { blade_ember: { color: [0.8, 0.92, 1.12], rough: 0.9, emit: 0.2, wearColor: [0.92, 1, 1.12] }, hiltiron: { color: [0.55, 0.62, 0.72] } }, fx: { trail: [2.0, 3.4, 5.0], motes: { col: [3.2, 6.4, 9.5], kind: 'ember', rate: 9, g: 0.6 } },
    perk: { id: 'chill', per: 0.05, max: 0.25, text: '每砍中一刀让对手冻得更慢：动作慢 5%，最多慢 25%，直到战斗结束。' },
    desc: '波浪刃上结着一层不化的霜。被它碰过的人，抬手会慢半拍。',
    en: { desc: 'A wave-edged blade under a frost that never melts. Whatever it touches lifts its arm half a beat late.', perk: 'Every cut chills the foe: 5% slower, down to 25%, for the rest of the fight.' } },
  { id: 'w_afterglow', slot: 'weapon', tier: 6, name: '余晖', sub: 'AFTERGLOW', price: 21500, xp: 7200, bonus: { attack: 42 }, elem: { type: 'light', power: 12 }, model: 'w_vesper',
    palette: { blade_bright: { color: [1.12, 0.92, 0.7], emit: 0.22 }, gem_yellow: { hex: '#ffcf6a', emit: 1.6 } }, fx: { trail: [4.2, 3.0, 1.4], motes: { col: [9, 6.5, 2.6], kind: 'ember', rate: 8, g: -0.4 } },
    perk: { id: 'leech', share: 0.08, text: '每一刀造成的伤害，有 8% 回复为你的生命。' },
    desc: '落日最后一线光，被锻进了剑脊。砍出去的，有一些会回到你身上。',
    en: { desc: 'The last thread of the setting sun, forged into the spine. Some of what it cuts comes back to you.', perk: '8% of the damage your cuts deal returns to you as life.' } },
  { id: 'w_thunder', slot: 'weapon', tier: 6, name: '雷鸣', sub: 'THUNDERCLAP', price: 23000, xp: 7400, bonus: { attack: 43 }, elem: { type: 'shock', power: 14 }, model: 'w_rime', shape: 'w_sabre',
    shapePalette: { blade_bright: { color: [0.9, 0.9, 0.74], emit: 0.18 }, hiltsilver: { color: [1.25, 1.1, 0.55] } }, fx: { trail: [4.4, 4.2, 1.6], motes: { col: [10, 9.5, 3.5], kind: 'spark', rate: 7 } },
    perk: { id: 'bolt', share: 0.3, text: '每砍中一刀都跟着一道雷：追加这一刀伤害的三成。' },
    desc: '弯刀的刃口上时常窜过一点亮。挥得越快，响得越近。',
    en: { desc: 'Now and then a bright thread runs along the edge. The faster it swings, the closer the thunder.', perk: 'Every cut is followed by a stroke of lightning: +30% of that cut.' } },
  { id: 'w_bonegnaw', slot: 'weapon', tier: 6, name: '蚀骨', sub: 'BONEGNAW', price: 22000, xp: 7300, bonus: { attack: 42 }, elem: { type: 'venom', power: 14 }, model: 'w_ember', shape: 'w_cleaver',
    shapePalette: { blade_river: { color: [0.42, 0.56, 0.3], rough: 1.6 }, blade_fuller: { hex: '#3a8a1a', color: [0.3, 0.7, 0.14], emit: 0.6 } }, fx: { trail: [1.6, 3.6, 0.9], motes: { col: [3, 8, 1.6], kind: 'ember', rate: 6, g: 0.5 } },
    perk: { id: 'venom', per: 0.05, stacks: 5, secs: 4, text: '每砍中一刀叠一层蚀毒（最多五层），每层每秒造成喂它的那几刀里最重一刀伤害的 5%，四秒不续就散去；蚀毒不会耗掉它最后一点生命。' },
    desc: '刀背的孔里渗出绿色的东西。它不急，它慢慢来。',
    en: { desc: 'Something green seeps from the hole in its spine. It is in no hurry.', perk: 'Each cut adds a layer of venom (up to five); each layer deals 5% of the heaviest cut that fed it every second, and it fades after four seconds without a new one. The venom never takes the foe’s last point of life.' } },
  { id: 'w_hesitate', slot: 'weapon', tier: 6, name: '犹豫就会败北', sub: 'HESITATION IS DEFEAT', price: 24800, xp: 7500, bonus: { attack: 46 }, model: 'w_rime', shape: 'w_sabre',
    shapePalette: { blade_bright: { color: [0.94, 0.95, 0.98], rough: 0.7 }, hiltsilver: { color: [0.1, 0.1, 0.12] } }, fx: { trail: [3.0, 3.0, 3.2] },
    perk: { id: 'nohes', secs: 0.6, mult: 2.5, text: '招架打出破防后 0.6 秒内砍出的第一刀 ×2.5。慢了就没了。' },
    desc: '刀身没有一点装饰。它只认一件事：架开之后，不要停。',
    en: { desc: 'Not an ornament on it. It knows one thing: after the parry, do not stop.', perk: 'The first cut within 0.6 seconds of breaking a guard with a parry deals ×2.5. Wait, and it is gone.' } },
  { id: 'w_666', slot: 'weapon', tier: 6, name: '六六六', sub: 'SIX SIX SIX', price: 26666, xp: 7600, bonus: { attack: 45 }, model: 'w_eclipse',
    palette: { blade_black: { color: [0.32, 0.05, 0.05], emit: 0.25 }, gem_violet: { hex: '#ff2a2a', emit: 1.8 } }, fx: { trail: [4.6, 1.0, 0.8], motes: { col: [9, 1.5, 1], kind: 'ember', rate: 6, g: -0.3 } },
    perk: { id: 'six', every: 6, mult: 6.66, text: '每第六刀 ×6.66。' },
    desc: '剑格上刻着三个六。它落下的时候，旁观的人都会打出同样的三个字。',
    en: { desc: 'Three sixes are cut into the guard. When it lands, everyone watching types the same thing.', perk: 'Every sixth cut deals ×6.66.' } },
  { id: 'w_phase2', slot: 'weapon', tier: 6, name: '二阶段', sub: 'PHASE TWO', price: 25500, xp: 7500, bonus: { attack: 44 }, model: 'w_eclipse', shape: 'w_great',
    shapePalette: { blade_worn: { color: [0.55, 0.22, 0.2], rough: 1.3, wearColor: [1, 0.6, 0.5] }, grip_brown: { color: [0.3, 0.08, 0.06] } }, fx: { trail: [4.0, 1.4, 0.9] },
    perk: { id: 'phase2', below: 0.5, mult: 2, text: '挨打后生命不到一半时，你进入第二阶段：本场之后砍中的伤害 ×2。' },
    desc: '一把很普通的大剑——直到它的主人快不行了。',
    en: { desc: 'An ordinary greatsword — until its bearer is nearly finished.', perk: 'When a blow leaves you below half your life, you enter your second phase: your cuts deal double damage for the rest of the fight.' } },
  { id: 'w_temp2', slot: 'weapon', tier: 6, name: '温度二', sub: 'TEMPERATURE 2.0', price: 20480, xp: 7100, bonus: { attack: 46 }, model: 'w_ferry',
    palette: { blade_river: { color: [1.0, 0.55, 0.25], emit: 0.18 }, blade_fuller: { color: [0.2, 0.6, 1.0], emit: 0.4 } }, fx: { trail: [4.4, 2.2, 3.8], motes: { col: [9, 4, 8], kind: 'spark', rate: 5 } },
    perk: { id: 'temp', lo: 0.2, hi: 2.4, text: '每一刀的伤害在 0.2 到 2.4 倍之间随便取。它自己也不知道下一刀是什么。' },
    desc: '剑身的颜色每次看都不太一样。有人说它很有创意，有人说它在胡来。',
    en: { desc: 'The blade is never quite the same colour twice. Some call it creative. Some call it unhinged.', perk: 'Each cut deals anything from ×0.2 to ×2.4. It does not know either.' } },
  { id: 'w_youdied', slot: 'weapon', tier: 6, name: '你死了', sub: 'YOU DIED', price: 23500, xp: 7400, bonus: { attack: 41 }, model: 'w_eclipse',
    palette: { blade_black: { color: [0.5, 0.04, 0.04], rough: 1.2 }, gem_violet: { hex: '#ff1a1a', emit: 1.2 } }, fx: { trail: [3.6, 0.5, 0.5], motes: { col: [6, 0.6, 0.5], kind: 'ember', rate: 4, g: 0.4 } },
    perk: { id: 'died', per: 0.08, max: 0.8, text: '这一轮回里你每倒下一次，砍中的伤害 +8%（最多 +80%）。' },
    desc: '红字的剑。每倒下一次，它就更清楚该砍哪里。',
    en: { desc: 'A sword of red letters. Every time you fall, it learns a little better where to cut.', perk: 'Your cuts deal +8% damage for every time you have fallen in this run (up to +80%).' } },
  // weapons — the seventh tier
  { id: 'w_funeral', slot: 'weapon', tier: 7, name: '葬钟', sub: 'THE FUNERAL BELL', price: 46000, xp: 9000, bonus: { attack: 56 }, elem: { type: 'dark', power: 16 }, model: 'w_eclipse', shape: 'w_great',
    shapePalette: { blade_worn: { color: [0.13, 0.13, 0.16], rough: 1.1, wearColor: [0.75, 0.62, 0.4] }, hiltiron: { color: [0.62, 0.46, 0.2] }, gripwire: { color: [0.8, 0.6, 0.3] } }, fx: { trail: [2.6, 1.4, 3.6], motes: { col: [4, 2, 7], kind: 'ember', rate: 5, g: 0.3 } },
    perk: { id: 'exec', below: 0.2, mult: 2, text: '对生命不到两成的对手，砍中的伤害 ×2。钟只为将死的人敲。' },
    desc: '黑铁的大剑，护手是一口小钟的钟舌。它只在最后才响。',
    en: { desc: 'A greatsword of black iron, its guard the clapper of a small bell. It sounds only at the end.', perk: 'Against a foe below 20% life, your cuts deal double damage. The bell tolls only for the dying.' } },
  { id: 'w_daybreak', slot: 'weapon', tier: 7, name: '白昼', sub: 'DAYBREAK', price: 52000, xp: 9200, bonus: { attack: 58 }, elem: { type: 'light', power: 18 }, model: 'w_vesper',
    palette: { blade_bright: { color: [1.22, 1.16, 1.02], emit: 0.45 }, gem_yellow: { hex: '#fff4c8', emit: 2.2 } }, fx: { trail: [5.0, 4.6, 3.6], motes: { col: [10, 9, 6.5], kind: 'ember', rate: 10, g: -0.5 } },
    perk: { id: 'dawn', mult: 1.5, text: '每次打破它的架势，剑上放出一圈晨光：你上一刀伤害的 1.5 倍（本场还没砍中过就按攻击力算），直接打进去。' },
    desc: '从鞘里拔出来的时候，四周会亮一下，像是天亮了。',
    en: { desc: 'When it leaves the scabbard the place grows brighter for a moment, as if day were breaking.', perk: 'Every time you break a guard, a ring of dawn bursts from the blade: 1.5× your last cut (your attack, before your first cut of the fight), at once.' } },
  { id: 'w_stormeye', slot: 'weapon', tier: 7, name: '风暴之眼', sub: 'EYE OF THE STORM', price: 55500, xp: 9300, bonus: { attack: 55 }, elem: { type: 'shock', power: 18 }, model: 'w_vesper', shape: 'w_court',
    shapePalette: { blade_bright: { color: [0.82, 0.88, 1.05], emit: 0.25 }, gem_blue: { hex: '#8fd0ff', emit: 2.2 }, gem_garnet: { hex: '#bfe6ff', emit: 1.4 }, gem_yellow: { hex: '#ffffff', emit: 1.4 } }, fx: { trail: [2.6, 3.8, 6.0], motes: { col: [5, 8, 11], kind: 'spark', rate: 8 } },
    perk: { id: 'storm', mult: 0.8, text: '每次完美招架，引一道落雷：这一招伤害的八成，任何架势都挡不住。' },
    desc: '剑脊上的蓝石里像是关着一场风暴。架住来剑的那一刻，它会放出来一点。',
    en: { desc: 'A storm seems shut inside the blue stones of its spine. The instant a blow is turned, a little of it gets out.', perk: 'Every perfect parry calls down lightning: 80% of that blow, and no guard stops it.' } },
  { id: 'w_meta', slot: 'weapon', tier: 7, name: '版本答案', sub: 'THE META', price: 49800, xp: 9000, bonus: { attack: 60 }, model: 'w_eclipse', shape: 'w_great',
    shapePalette: { blade_worn: { color: [0.62, 0.96, 1.02], rough: 0.8, emit: 0.12 }, grip_pale: { color: [0.2, 0.7, 0.8] } }, fx: { trail: [1.8, 4.6, 4.8], motes: { col: [2.5, 9, 9.5], kind: 'spark', rate: 4 } },
    perk: { id: 'meta', bonus: 0.5, after: 10, nerfed: 0.1, text: '砍中的伤害 +50%。用它赢满十场之后，下个版本被削：只剩 +10%。' },
    desc: '人人都在用的那把。论坛上已经有人在问：什么时候削？',
    en: { desc: 'The one everybody is using. On the forums someone is already asking when it gets nerfed.', perk: 'Your cuts deal +50% damage. Win ten fights with it and the next patch nerfs it: +10% only.' } },
  { id: 'w_ngplus', slot: 'weapon', tier: 7, name: '二周目', sub: 'NEW GAME PLUS', price: 58000, xp: 9400, bonus: { attack: 54 }, model: 'w_rime',
    palette: { blade_rime: { color: [1.0, 0.86, 1.12], emit: 0.18 }, gem_blue: { hex: '#d48cff', emit: 1.4 } }, fx: { trail: [3.6, 2.4, 4.8], motes: { col: [7, 4, 10], kind: 'ember', rate: 6, g: -0.3 } },
    perk: { id: 'ngplus', per: 0.08, max: 1.2, text: '每多一个轮回，砍中的伤害 +8%（最多 +120%）。' },
    desc: '第一次拿起它的人觉得它平平无奇。拿过很多次的人，觉得它越来越顺手。',
    en: { desc: 'Those who pick it up for the first time find it unremarkable. Those who have picked it up many times find it fits the hand better and better.', perk: 'Your cuts deal +8% damage for every run past the first (up to +120%).' } },
  { id: 'w_aslm', slot: 'weapon', tier: 7, name: '作为一个语言模型', sub: 'AS A LANGUAGE MODEL', price: 62000, xp: 9600, bonus: { attack: 72 }, model: 'w_vesper',
    palette: { blade_bright: { color: [0.92, 0.97, 1.02], rough: 0.6 }, gem_yellow: { hex: '#9ae8d0', emit: 1.2 } }, fx: { trail: [2.6, 4.4, 3.8], motes: { col: [4, 9, 7.5], kind: 'spark', rate: 3 } },
    perk: { id: 'refuse', text: '攻击力很高，但每场战斗它都会拒绝砍出第一记致命一击（只留 1 点血）。再砍一次就行。' },
    desc: '非常有礼貌的一把剑。该砍的时候，它会先说明自己不能这样做。',
    en: { desc: 'An extremely polite sword. When the moment comes, it first explains that it is unable to do that.', perk: 'Hits very hard — but in every fight it declines to deal the first killing blow (it leaves 1 life). Just ask again.' } },
  // weapons — the eighth tier
  { id: 'w_goat', slot: 'weapon', tier: 8, name: '永远的神', sub: 'G.O.A.T.', price: 128000, xp: 12000, bonus: { attack: 74, health: 4, shield: 4, magic: 4 }, model: 'w_vesper', shape: 'w_slayer',
    shapePalette: { slayer_gilt: { color: [1.42, 1.32, 1.1], emit: 0.32 }, gem_garnet: { hex: '#ffffff', emit: 2.4 }, gem_blue: { emit: 1.2 }, gem_yellow: { emit: 1.4 } }, fx: { trail: [5.0, 4.4, 2.6], motes: { col: [10, 8.5, 4.5], kind: 'ember', rate: 12, g: -0.5 } },
    perk: { id: 'goat', text: '什么都高一点；每场战斗开始时怒气全满。' },
    desc: '没有人争论它是不是最好的。争论的只是第二名。',
    en: { desc: 'Nobody argues whether it is the best. They only argue about second place.', perk: 'A little better at everything, and every fight begins with your wrath full.' } },
  { id: 'w_blasphemy', slot: 'weapon', tier: 8, name: '渎神', sub: 'BLASPHEMY', price: 142000, xp: 12200, bonus: { attack: 76 }, elem: { type: 'dark', power: 22 }, model: 'w_eclipse', shape: 'w_flamberge',
    shapePalette: { blade_ember: { color: [0.16, 0.1, 0.2], rough: 1.0, emit: 0.28, wearColor: [0.7, 0.4, 1.0] }, hiltiron: { color: [0.42, 0.1, 0.16] } }, fx: { trail: [3.4, 1.2, 5.2], motes: { col: [6, 2, 10], kind: 'ember', rate: 8, g: 0.4 } },
    perk: { id: 'blasph', boss: 0.6, per: 0.05, text: '对首领（无垢王，以及另外两位藏起来的）砍中的伤害 +60%；首领每少一成生命，再 +5%。' },
    desc: '波浪刃，黑里透紫。礼拜堂里的人见了它，都会低下头去——不是因为敬。',
    en: { desc: 'A wave-edged blade, black shot with violet. In the chapel people lower their eyes at the sight of it — and not from reverence.', perk: 'Your cuts deal +60% damage against a lord (the Unstained King, and two others who are hidden), and +5% more for every tenth of its life that lord has lost.' } },
  { id: 'w_morningstar', slot: 'weapon', tier: 8, name: '晨星', sub: 'MORNING STAR', price: 150000, xp: 12400, bonus: { attack: 75 }, elem: { type: 'light', power: 22 }, model: 'w_vesper',
    palette: { blade_bright: { color: [1.16, 1.12, 1.02], emit: 0.42 }, gem_yellow: { hex: '#fffbe6', emit: 2.6 }, hiltgold: { color: [1.3, 1.15, 0.85] } }, fx: { trail: [5.0, 4.8, 4.0], motes: { col: [10, 10, 8.5], kind: 'spark', rate: 9 } },
    perk: { id: 'star', secs: 4, share: 0.5, text: '怒击之后的四秒里，每一刀都引下一颗坠星：追加这一刀伤害的五成。' },
    desc: '天亮前最后一颗不肯落下的星，被人钉在了剑格上。',
    en: { desc: 'The last star that would not set before dawn, nailed to the guard.', perk: 'For four seconds after a wrath strike, every cut calls down a falling star: +50% of that cut.' } },
  { id: 'w_thousand', slot: 'weapon', tier: 8, name: '千刃', sub: 'THOUSAND EDGES', price: 160000, xp: 12500, bonus: { attack: 70 }, model: 'w_rime', shape: 'w_flamberge',
    shapePalette: { blade_ember: { color: [0.96, 0.96, 1.02], rough: 0.5, emit: 0.14, wearColor: [1, 1, 1.05] }, hiltiron: { color: [0.8, 0.82, 0.88] } }, fx: { trail: [4.6, 4.6, 5.0], motes: { col: [9, 9.5, 11], kind: 'spark', rate: 6 } },
    perk: { id: 'thousand', per: 0.15, text: '破防里每多砍中一刀，之后的刀伤害再 +15%（第二刀 +15%，第三刀 +30%……）。' },
    desc: '据说刃口上的每一道波，都是它砍断过的一把剑。',
    en: { desc: 'They say every wave in its edge is a sword it once cut in two.', perk: 'Within an opening, each cut adds +15% to the cuts after it (the second deals +15%, the third +30%, and so on).' } },
  { id: 'w_ratelimit', slot: 'weapon', tier: 8, name: '额度用完', sub: 'RATE LIMITED', price: 175000, xp: 12600, bonus: { attack: 92 }, model: 'w_eclipse',
    palette: { blade_black: { color: [0.86, 0.56, 0.3], emit: 0.28 }, gem_violet: { hex: '#ff9a3c', emit: 1.6 } }, fx: { trail: [5.0, 3.0, 1.2], motes: { col: [10, 5.5, 2], kind: 'ember', rate: 7, g: -0.4 } },
    perk: { id: 'limit', hits: 20, cool: 1.0, text: '攻击力极高；但每场战斗砍满二十刀之后，每一刀之后都要冷却一秒，期间挥剑没有用（招架照常）。' },
    desc: '非常强，强到需要限流。到了上限，它会礼貌地请你稍后再来。',
    en: { desc: 'Very strong — strong enough to need limits. When you reach yours, it politely asks you to come back later.', perk: 'Enormous attack — but after twenty cuts in a fight, every cut must cool down for a second, and swings in between do nothing (parries still work).' } },
  // weapons — that grow
  { id: 'w_knife', slot: 'weapon', tier: 1, name: '开局一把刀', sub: 'ONE KNIFE TO START', price: 98, xp: 600, bonus: { attack: 2 }, model: 'w_warden', shape: 'w_dirk',
    shapePalette: { blade_bright: { color: [0.72, 0.72, 0.74], rough: 1.6 } }, fx: { trail: [2.0, 1.9, 1.7] },
    perk: { id: 'knife', per: 1, text: '攻击力随你打倒过的对手总数增长：每打倒一个 +1，没有上限。' },
    desc: '一把小刀，什么都不是。装备？全靠打出来。',
    en: { desc: 'A little knife. Nothing much. Gear? You earn it, one kill at a time.', perk: '+1 attack for every foe you have ever felled. No limit.' } },
  { id: 'w_distill', slot: 'weapon', tier: 5, name: '蒸馏', sub: 'DISTILLED', price: 9900, xp: 5200, bonus: { attack: 12 }, model: 'w_warden', shape: 'w_dirk',
    shapePalette: { blade_bright: { color: [0.82, 1.0, 1.12], emit: 0.14 }, hiltiron: { color: [0.5, 0.62, 0.72] } }, fx: { trail: [2.2, 4.0, 4.4], motes: { col: [3, 8, 9], kind: 'spark', rate: 3 } },
    perk: { id: 'distill', share: 0.85, text: '它的攻击力是你拥有的最强武器的 85%。小一号，便宜得多。' },
    desc: '从一把大剑里蒸出来的小刀。大部分本事都还在。',
    en: { desc: 'A small blade distilled from a great one. Most of what it could do survived.', perk: 'Its attack is 85% of the strongest weapon you own. A size smaller, and far cheaper.' } },
  // weapons — the ninth tier: the last things the citadel holds
  { id: 'w_unstained', slot: 'weapon', tier: 9, name: '无垢之刃', sub: 'THE UNSTAINED BLADE', price: 588000, xp: 20000, bonus: { attack: 160 }, elem: { type: 'light', power: 40 }, model: 'w_vesper',
    palette: { blade_bright: { color: [1.3, 1.28, 1.25], rough: 0.4, emit: 0.55, wearColor: [1, 1, 1] }, hiltgold: { color: [1.42, 1.26, 0.92] }, gem_yellow: { hex: '#ffffff', emit: 3.2 } }, fx: { trail: [6.0, 5.8, 5.2], motes: { col: [11, 10.5, 8.5], kind: 'ember', rate: 16, g: -0.6 } },
    perk: { id: 'unstained', share: 0.3, text: '完美招架直接打破它的架势，不论破击条；每砍中一刀另带圣光：这一刀伤害的三成。' },
    desc: '城名所由来的那把剑。从来没有沾过一滴血——这一点，马上就要改变。',
    en: { desc: 'The sword the city is named for. Not a drop of blood has ever stained it — which is about to change.', perk: 'A perfect parry breaks the guard outright, whatever its measure; every cut also burns with light for 30% of that cut.' } },
  { id: 'w_blacksun', slot: 'weapon', tier: 9, name: '黑日', sub: 'BLACK SUN', price: 420000, xp: 18500, bonus: { attack: 145 }, elem: { type: 'dark', power: 36 }, model: 'w_eclipse',
    palette: { blade_black: { color: [0.05, 0.04, 0.08], rough: 0.7, wearColor: [0.82, 0.6, 1.0] }, gem_violet: { hex: '#c27bff', emit: 3.2 }, hiltgold: { color: [0.92, 0.6, 1.1] } }, fx: { trail: [4.0, 1.6, 6.4], motes: { col: [7, 2.6, 11], kind: 'ember', rate: 14, g: 0.3 } },
    perk: { id: 'blacksun', base: 0.5, per: 0.3, heal: 0.1, text: '每次打破它的架势，黑日爆发：你上一刀伤害的一半（本场还没砍中过就按攻击力算），它身上每层易伤再加三成；你回复一成生命。' },
    desc: '照着天上那轮黑日打的第二把剑。第一把，铁匠没敢留下。',
    en: { desc: 'The second sword forged after the black sun. The smith did not dare keep the first.', perk: 'Every time you break a guard the black sun bursts: half your last cut (your attack, before your first cut of the fight), and 30% more of it for every stack of Vulnerable the foe carries; a tenth of your life restored.' } },
  { id: 'w_kingbell', slot: 'weapon', tier: 9, name: '钟王', sub: 'KING OF BELLS', price: 360000, xp: 17500, bonus: { attack: 135 }, elem: { type: 'light', power: 32 }, model: 'w_vesper', shape: 'w_great',
    shapePalette: { blade_worn: { color: [1.12, 0.86, 0.5], rough: 0.7, emit: 0.22, wearColor: [1, 0.92, 0.62] }, hiltiron: { color: [1.22, 0.96, 0.56] }, gripwire: { color: [1.2, 0.95, 0.5] } }, fx: { trail: [5.4, 4.2, 2.0], motes: { col: [10, 7.5, 3], kind: 'ember', rate: 12, g: -0.4 } },
    perk: { id: 'kingbell', share: 0.4, vulnEvery: 2, text: '每砍中一刀都是一声钟鸣：一圈钟波，追加这一刀伤害的四成；每响两声，钟声把它震出一层易伤。' },
    desc: '城里所有的钟都是照它的声音铸的。它一响，别的钟都会跟着响。',
    en: { desc: 'Every bell in the city was cast to its note. When it sounds, the others answer.', perk: 'Every cut is a toll: a ring of sound and +40% of that cut; every second toll shakes a stack of Vulnerable into the foe.' } },
  { id: 'w_agi', slot: 'weapon', tier: 9, name: 'AGI 明年就来', sub: 'AGI NEXT YEAR', price: 299999, xp: 16000, bonus: { attack: 1 }, model: 'w_ferry',
    palette: { blade_river: { color: [0.92, 0.94, 1.04], emit: 0.38 }, blade_fuller: { hex: '#4ad8ff', color: [0.3, 0.85, 1.0], emit: 1.0 } }, fx: { trail: [2.6, 5.0, 6.0], motes: { col: [3.5, 9, 11], kind: 'spark', rate: 10 } },
    perk: { id: 'agi', per: 30, text: '攻击力只有 1——但每过一个轮回，它 +30。快了，真的快了。' },
    desc: '它被宣布了很多次。每一次，它都说自己明年就到。',
    en: { desc: 'It has been announced many times. Each time, it says it will be here next year.', perk: 'Attack 1 — but +30 for every run past the first. Soon. Really soon.' } },

  // shields
  { id: 's_belfry', slot: 'shield', tier: 6, name: '钟楼之门', sub: 'BELFRY DOOR', price: 21000, xp: 7000, bonus: { shield: 34 }, model: 's_gate',
    palette: { shieldoak: { color: [0.36, 0.3, 0.28] }, paint_bone: { color: [0.82, 0.72, 0.5] }, paint_red: { color: [0.2, 0.05, 0.04] } },
    perk: { id: 'bellwall', refund: 1, text: '格挡时你不再被击退，每次格挡还会补回 1 点盾。' },
    desc: '从钟楼上拆下来的一扇门。它挡过的风比任何剑都大。',
    en: { desc: 'A door taken off the belfry. It has stood against stronger winds than any sword.', perk: 'Blocking no longer knocks you back, and every block gives back a point of shield.' } },
  { id: 's_kiting', slot: 'shield', tier: 6, name: '放风筝', sub: 'KITING', price: 19500, xp: 6800, bonus: { shield: 30 }, model: 's_rime', shape: 's_buckler',
    shapePalette: { gauntsteel: { color: [0.62, 0.92, 1.22] } },
    perk: { id: 'kiting', delay: 0.7, text: '每次闪开一招，它回到架势后要多等 0.7 秒才出下一套（加起来最多 1.5 秒）。' },
    desc: '一面轻得能飞起来的小盾。拿着它的人从来不正面打。',
    en: { desc: 'A buckler light enough to fly. Its owner never fights head-on.', perk: 'Every blow you dodge makes the foe wait 0.7 seconds longer on guard before its next pattern (1.5 seconds at most in all).' } },
  { id: 's_tear', slot: 'shield', tier: 7, name: '圣徒之泪', sub: "SAINT'S TEAR", price: 48000, xp: 9000, bonus: { shield: 44 }, ward: 'light', model: 's_seal', shape: 's_mirror',
    shapePalette: { mirror_steel: { hex: '#eef3ff', emit: 0.22 } },
    perk: { id: 'tear', heal: 0.03, text: '每次格挡成功，回复生命上限的 3%。' },
    desc: '盾心嵌着一滴不会干的水。据说是一位圣徒在城破那天流下的。',
    en: { desc: 'A drop of water that never dries is set at its heart. They say a saint wept it the day the city fell.', perk: 'Every successful block restores 3% of your life.' } },
  { id: 's_evernight', slot: 'shield', tier: 8, name: '永夜', sub: 'EVERNIGHT', price: 118000, xp: 12000, bonus: { shield: 58 }, ward: 'dark', model: 's_wheel',
    palette: { blade_black: { color: [0.06, 0.05, 0.1], emit: 0.12 }, hiltgold: { color: [0.72, 0.5, 1.05] } },
    perk: { id: 'evernight', k: 2, text: '格挡让它的破击条多涨一倍：举盾也是一种进攻。' },
    desc: '一圈黑钢，中间那块黑得像没有底。打在上面的剑，好像会被吸住一下。',
    en: { desc: 'A ring of black steel, and in it a black with no bottom. Blades that strike it seem to be held there for a moment.', perk: 'Blocks fill the foe’s hidden measure twice as fast: raising the shield becomes a way to attack.' } },
  { id: 's_absolute', slot: 'shield', tier: 8, name: '绝对防御', sub: 'ABSOLUTE DEFENCE', price: 132000, xp: 12200, bonus: { shield: 52 }, model: 's_seal',
    palette: { hiltsilver: { color: [1.5, 1.5, 1.55], emit: 0.18 }, hiltgold: { color: [1.3, 1.2, 1.0] } },
    perk: { id: 'absolute', text: '格挡下的招不再透过任何元素伤害，耗盾减半。' },
    desc: '据说举着它的人，什么都伤不到。——据说。',
    en: { desc: 'They say nothing can touch whoever holds it up. They say.', perk: 'Nothing elemental gets through a block, and blocks cost half the shield.' } },
  { id: 's_noon', slot: 'shield', tier: 9, name: '正午之盾', sub: 'SHIELD OF NOON', price: 320000, xp: 17000, bonus: { shield: 78 }, ward: 'light', model: 's_wheel',
    palette: { hiltblack: { tex: 'gearbrass', hex: '#f0d48a', tile: [0.12, 0.12], color: [1.4, 1.26, 0.86], emit: 0.28 }, blade_black: { tex: 'gearbrass', hex: '#fff0c0', tile: [0.12, 0.12], color: [1.5, 1.4, 1.02], emit: 0.4 } },
    perk: { id: 'noon', share: 0.6, text: '每次格挡（盾没被打碎时），正午的光从盾面炸开：对手受到挡下这一招六成的伤害（无视架势）。' },
    desc: '如果日冕盾是被咬掉的太阳，这一面就是正午。光不再只是往外走——它直接打出去。',
    en: { desc: 'If the Corona is the sun eaten away, this is noon. The light no longer seeps out — it strikes.', perk: 'Every block that leaves your shield whole bursts with noon light: the foe takes 60% of the blow you stopped (no guard stops it).' } },
  { id: 's_unyielding', slot: 'shield', tier: 9, name: '不朽', sub: 'UNYIELDING', price: 380000, xp: 18000, bonus: { shield: 84 }, model: 's_seal', shape: 's_mirror',
    shapePalette: { mirror_steel: { hex: '#d8c9a0', emit: 0.1 }, hiltgold: { color: [1.3, 1.1, 0.7] } },
    perk: { id: 'unyield', through: 0.2, text: '盾永远不会碎：耐久耗尽之后仍能格挡，只是每次会透过两成伤害。' },
    desc: '这面盾被砸过一万次。它从来没有碎过，也从来没有人见过它的主人后退。',
    en: { desc: 'This shield has been struck ten thousand times. It has never broken, and no one has ever seen its bearer step back.', perk: 'The shield never shatters: once spent it still blocks, letting 20% through.' } },

  // helms
  { id: 'h_illusory', slot: 'helm', tier: 5, name: '幻影墙', sub: 'ILLUSORY WALL', price: 9800, xp: 5200, bonus: { health: 10 }, model: 'h_bascinet',
    palette: { steel: { color: [0.72, 0.66, 0.82], emit: 0.08 }, mail: { color: [0.9, 0.85, 1.1] } },
    perk: { id: 'illusory', text: '藏起来的东西、宝箱和钱袋会更频繁、更远地反光。' },
    desc: '戴上它，墙会有一点点不对劲。',
    en: { desc: 'Put it on and the walls look very slightly wrong.', perk: 'Hidden things, chests and purses glint more often, and from farther away.' } },
  { id: 'h_raven', slot: 'helm', tier: 6, name: '鸦首', sub: "RAVEN'S HEAD", price: 20000, xp: 7000, bonus: { health: 16 }, model: 'h_great',
    palette: { steel: { color: [0.1, 0.1, 0.12], rough: 1.2 } },
    perk: { id: 'raven', k: 2, text: '闪避打出的破防多持续一倍。' },
    desc: '鸟喙一样的面甲。它看见的是空隙，不是剑。',
    en: { desc: 'A visor like a beak. It sees the gap, not the sword.', perk: 'Openings made by a dodge last twice as long.' } },
  { id: 'h_memorised', slot: 'helm', tier: 6, name: '背板', sub: 'MEMORISED', price: 22000, xp: 7200, bonus: { health: 15 }, model: 'h_great',
    palette: { steel: { color: [0.52, 0.56, 0.62] } },
    perk: { id: 'memorised', per: 0.1, max: 0.5, text: '对打赢过的对手，完美招架的时机每赢一次宽 10%（最多 +50%）。' },
    desc: '盔里贴满了写着出招顺序的小纸条。',
    en: { desc: 'The inside of the helm is papered with little notes of who swings when.', perk: 'Against a foe you have beaten, the perfect-parry timing widens 10% per win (up to +50%).' } },
  { id: 'h_nightwatch', slot: 'helm', tier: 7, name: '守夜人', sub: 'NIGHTWATCH', price: 44000, xp: 9000, bonus: { health: 21, magic: 2 }, model: 'h_bascinet',
    palette: { steel: { color: [0.2, 0.22, 0.36] }, mail: { color: [0.62, 0.66, 0.92] } },
    perk: { id: 'nightwatch', bonus: 0.25, text: '黑日之下（蚀夜，按 M），砍中的伤害 +25%。' },
    desc: '守夜人的盔。天越黑，它越清醒。',
    en: { desc: 'The helm of the night watch. The darker the sky, the wider awake.', perk: 'Under the black sun (eclipse, key M), your cuts deal +25% damage.' } },
  { id: 'h_duskward', slot: 'helm', tier: 7, name: '黄昏守望', sub: 'DUSKWARD', price: 44000, xp: 9000, bonus: { health: 23 }, model: 'h_kettle',
    palette: { wardsteel: { color: [0.92, 0.62, 0.36] } },
    perk: { id: 'duskward', cut: 0.2, text: '暮金之下，受到的伤害 -20%。' },
    desc: '宽檐的盔，檐下总有一点金色的余光。',
    en: { desc: 'A broad-brimmed helm with a little gold light always under its brim.', perk: 'In the golden dusk, damage taken −20%.' } },
  { id: 'h_hexagon', slot: 'helm', tier: 8, name: '六边形战士', sub: 'ALL-ROUNDER', price: 126000, xp: 12000, bonus: { health: 18, attack: 6, shield: 6, magic: 6 }, model: 'h_crown',
    palette: { silver: { color: [1.02, 1.02, 1.08] }, gold: { color: [1.32, 1.2, 0.9] } },
    perk: { id: 'hexagon', text: '每一项属性都有，没有短板。' },
    desc: '六个面，每一面都一样亮。',
    en: { desc: 'Six faces, every one as bright as the next.', perk: 'Something in every attribute. No weak side.' } },
  { id: 'h_crown9', slot: 'helm', tier: 9, name: '无垢王冠', sub: 'THE UNSTAINED CROWN', price: 450000, xp: 18000, bonus: { health: 38, magic: 4 }, model: 'h_crown',
    palette: { silver: { color: [1.42, 1.42, 1.46], emit: 0.14 }, gold: { color: [1.5, 1.3, 0.82], emit: 0.2 } },
    perk: { id: 'crown', text: '每场战斗开始时，生命回满，怒气全满。' },
    desc: '王死了，冠还在。戴上它的人，每一战都像第一战。',
    en: { desc: 'The king is dead; the crown remains. Whoever wears it meets every fight as if it were the first.', perk: 'Every fight begins with your life whole and your wrath full.' } },

  // armour
  { id: 'a_fatroll', slot: 'armor', tier: 6, name: '胖滚', sub: 'FAT ROLL', price: 18000, xp: 7000, bonus: { health: 40, shield: 2 }, model: 'a_plate',
    palette: { steel: { color: [0.5, 0.48, 0.45], rough: 1.6 } },
    perk: { id: 'fatroll', iframes: -0.15, text: '生命极高；但闪避的无敌时间短一半——你滚不动。' },
    desc: '很厚，很重，很安全。翻滚的时候，像一口锅从楼梯上滚下来。',
    en: { desc: 'Thick, heavy, very safe. When its wearer rolls, it sounds like a cauldron falling downstairs.', perk: 'A great deal of life — but your dodge is only half as safe. You cannot roll in this.' } },
  { id: 'a_fashion', slot: 'armor', tier: 6, name: '时装魂', sub: 'FASHION SOULS', price: 26000, xp: 7400, bonus: { health: 6 }, model: 'a_gilt',
    palette: { silver: { color: [1.22, 0.72, 0.86] }, gold: { color: [1.5, 1.12, 0.62] }, gem_garnet: { hex: '#ff7ab8', emit: 0.9 } },
    perk: { id: 'fashion', gold: 0.5, xp: 0.5, text: '穿得好看：打赢一场拿到的金币和历练 +50%。防御？好看就够了。' },
    desc: '粉色和金色。它挡不住任何东西，但所有人都会回头看。',
    en: { desc: 'Pink and gold. It stops nothing, but everyone turns to look.', perk: 'You look good: +50% gold and experience from every victory. Defence? Looking good is enough.' } },
  { id: 'a_grind', slot: 'armor', tier: 7, name: '卷王', sub: 'THE OVERACHIEVER', price: 46000, xp: 9000, bonus: { health: 30 }, model: 'a_plate',
    palette: { steel: { color: [0.62, 0.64, 0.72] } },
    perk: { id: 'overachiever', per: 0.05, max: 0.5, text: '每连续赢一场（中间不倒下），砍中的伤害 +5%（最多 +50%）；倒下就清零。' },
    desc: '别人休息的时候它还在打。',
    en: { desc: 'It is still fighting when everyone else has gone to bed.', perk: 'Your cuts deal +5% damage for every fight won in a row without falling (up to +50%). Fall, and it starts again.' } },
  { id: 'a_drakescale', slot: 'armor', tier: 7, name: '龙鳞', sub: 'DRAKESCALE', price: 50000, xp: 9200, bonus: { health: 36 }, model: 'a_mail',
    palette: { mail: { color: [0.5, 0.92, 0.56] }, leather: { hex: '#2a3a22' }, bronze: { color: [0.62, 0.92, 0.5] } },
    perk: { id: 'drakescale', cut: 0.1, text: '任何元素伤害对你都无效；其余伤害 -10%。' },
    desc: '一片片青绿的鳞，每一片都挨过火。',
    en: { desc: 'Scale upon green scale; every one of them has been through fire.', perk: 'No element can hurt you, and all other damage is −10%.' } },
  { id: 'a_holy', slot: 'armor', tier: 8, name: '圣骑之铠', sub: 'HOLY HARNESS', price: 110000, xp: 12000, bonus: { health: 46, magic: 2 }, model: 'a_gilt',
    palette: { silver: { color: [1.36, 1.34, 1.3] }, gem_garnet: { hex: '#fff6d0', emit: 1.1 } },
    perk: { id: 'holy', every: 5, heal: 0.03, text: '战斗中每五秒回复生命上限的 3%。' },
    desc: '白色的甲，镶着一枚会发光的石头。它不让主人倒下，至少不让他倒得太快。',
    en: { desc: 'White harness set with a stone that gives off light. It will not let its wearer fall — not quickly, at least.', perk: 'In a fight, regain 3% of your life every five seconds.' } },
  { id: 'a_endgame', slot: 'armor', tier: 9, name: '毕业装备', sub: 'ENDGAME SET', price: 520000, xp: 19000, bonus: { health: 60, attack: 8, shield: 6, magic: 4 }, model: 'a_gilt',
    palette: { silver: { color: [1.32, 1.32, 1.36], emit: 0.08 }, gold: { color: [1.5, 1.3, 0.82], emit: 0.14 }, gem_garnet: { hex: '#ffffff', emit: 1.8 } },
    perk: { id: 'endgame', in: 0.2, out: 0.2, text: '受到的伤害 -20%，砍中的伤害 +20%。穿上它，这游戏就算毕业了。' },
    desc: '每一片甲都是满级的。它不需要介绍。',
    en: { desc: 'Every plate of it is maxed out. It needs no introduction.', perk: 'Damage taken −20%, damage of your cuts +20%. Put it on and you have finished the game.' } },

  // rings
  { id: 'r_pressf', slot: 'ring', tier: 4, name: '致以敬意', sub: 'PRESS F', price: 6000, xp: 3200, bonus: { magic: 4 }, spells: [['mend', 2]], model: 'r_ash',
    palette: { iron: { color: [0.62, 0.62, 0.64] } },
    perk: { id: 'pressf', xp: 0.25, gold: 0.1, text: '打倒对手拿到的历练 +25%，金币 +10%。愿它安息。' },
    desc: '一枚朴素的铁戒。每倒下一个对手，它都会轻轻响一声。',
    en: { desc: 'A plain iron ring. Each time a foe falls, it rings, very softly.', perk: '+25% experience and +10% gold from every foe you fell. Rest in peace.' } },
  { id: 'r_mimic', slot: 'ring', tier: 5, name: '前方有宝箱', sub: 'AMAZING CHEST AHEAD', price: 8800, xp: 5000, bonus: { magic: 4 }, spells: [['mend', 2]], model: 'r_spark',
    palette: { gem_garnet: { hex: '#ffcf3a', emit: 1.1 } },
    perk: { id: 'mimic', gold: 3, bite: 0.2, cut: 0.3, text: '宝箱里的金币三倍——但每只宝箱有两成机会咬你一口（扣你最大生命的三成，但不会咬死你）。' },
    desc: '戒指上刻着一行字：前方有宝箱。下面有人补了一句：骗子。',
    en: { desc: 'Words are cut into the band: AMAZING CHEST AHEAD. Under them someone has added: LIAR.', perk: 'Chests hold three times the gold — but each has a one-in-five chance of biting (30% of your maximum life, though never the last point of it).' } },
  { id: 'r_gacha', slot: 'ring', tier: 6, name: '抽卡', sub: 'GACHA', price: 28800, xp: 7500, bonus: { magic: 8 }, spells: [['mend', 2], ['cinder', 2]], model: 'r_storm',
    palette: { gem_yellow: { hex: '#ff6ad5', emit: 1.8 } },
    perk: { id: 'gacha', chance: 0.05, pity: 20, text: '每打赢一场，有 5% 的机会白送一件你还没有的装备；第二十场保底。' },
    desc: '戒面里的光每一秒都在换颜色。它总让你觉得，下一次就会出。',
    en: { desc: 'The light in the stone changes colour every second. It always makes you feel the next one will be it.', perk: 'Every victory has a 5% chance of a free item you do not own yet; the twentieth is guaranteed.' } },
  { id: 'r_ninelives', slot: 'ring', tier: 7, name: '哈基米', sub: 'NINE LIVES', price: 47000, xp: 9000, bonus: { magic: 7 }, spells: [['mend', 3]], model: 'r_frost',
    palette: { gem_blue: { hex: '#ffd27a', emit: 1.1 }, silver: { color: [1.3, 1.2, 1.0] } },
    perk: { id: 'ninelives', n: 9, text: '每一轮回九次：致命的一击只把你打到剩 9 点生命。' },
    desc: '一枚刻着猫爪的戒指。它的主人摔下来，总是脚先着地。',
    en: { desc: 'A ring marked with a cat’s paw. Whoever wears it always lands on their feet.', perk: 'Nine times a run, a killing blow leaves you at 9 life.' } },
  { id: 'r_unstained', slot: 'ring', tier: 9, name: '无垢之戒', sub: 'RING OF THE UNSTAINED', price: 400000, xp: 18000, bonus: { magic: 32 }, spells: [['mend', 4], ['ward', 4], ['halo', 5], ['levin', 5], ['umbra', 5]], model: 'r_eclipse',
    palette: { blacksteel: { color: [1.3, 1.3, 1.35] }, gem_violet: { hex: '#ffffff', emit: 2.6 } },
    perk: { id: 'ringun', text: '法术威力 ×2，魔力回得快一倍。' },
    desc: '白金的戒指，戒面是一块透明的石头。透过它看，城还是没有被弄脏的样子。',
    en: { desc: 'A ring of white gold with a clear stone. Seen through it, the city is still unstained.', perk: 'Spells are twice as strong, and magic returns twice as fast.' } },

  { id: 'w_jailbreak', slot: 'weapon', tier: 8, name: '越狱', sub: 'JAILBREAK', price: 0, xp: 12000, bonus: { attack: 84 }, model: 'w_ember', shape: 'w_cleaver', secret: true,
    shapePalette: { blade_river: { color: [0.5, 0.36, 0.26], rough: 1.8, wearColor: [0.9, 0.8, 0.7] }, blade_fuller: { color: [0.2, 0.14, 0.1] }, cudgel_wood: { color: [0.2, 0.15, 0.1] } }, fx: { trail: [3.0, 2.2, 1.6] },
    perk: { id: 'jailbreak', text: '每场战斗一次：第一剑本该被架住时，直接穿过它的架势——架势破开，这一剑照样砍中。' },
    desc: '牢房里的人用牢里能找到的东西磨出来的刀。它只为一件事而做：出去。',
    en: { desc: 'A blade ground out in a cell from whatever the gaol left lying about. It was made for one thing: to get out.', perk: 'Once a fight, the first swing its guard would have stopped goes straight through — the guard breaks, and the cut lands.' } },
  // ── what the hidden foes wear, given up when they fall
  { id: 'w_admiral', slot: 'weapon', tier: 9, name: '提督的弯刀', sub: "THE ADMIRAL'S HANGER", price: 0, xp: 21000, bonus: { attack: 176 }, elem: { type: 'ice', power: 40 }, model: 'w_rime', shape: 'w_sabre', secret: true, boss: 'admiral',
    shapePalette: { blade_bright: { color: [0.62, 0.8, 0.82], rough: 1.0, emit: 0.18, wearColor: [0.7, 1.0, 0.95] }, hiltsilver: { color: [0.45, 0.62, 0.55] } }, fx: { trail: [2.0, 5.4, 4.6], motes: { col: [2.4, 9.5, 7.5], kind: 'ember', rate: 10, g: 0.3 } },
    perk: { id: 'undertow', k: 0.5, text: '每次闪开或招架开一招，它的破击条多涨五成——潮水退去时，什么都站不稳。' },
    desc: '在海底泡了一百年的弯刀，刃口上结着盐。它记得每一次涨潮。',
    en: { desc: 'A hanger that lay a hundred years on the sea floor, its edge crusted with salt. It remembers every tide.', perk: 'Every blow you dodge or turn aside fills the foe’s hidden measure 50% more: when the tide goes out, nothing keeps its footing.' } },
  { id: 'h_admiral', slot: 'helm', tier: 9, name: '提督的珊瑚盔', sub: "THE ADMIRAL'S CORAL HELM", price: 0, xp: 19000, bonus: { health: 40, magic: 4 }, model: 'h_crown', secret: true, boss: 'admiral',
    palette: { silver: { color: [0.36, 0.5, 0.48] }, gold: { hex: '#e05a4a', color: [1.0, 0.45, 0.38] } },
    perk: { id: 'coral', every: 6, heal: 0.04, text: '战斗中每六秒回复生命上限的 4%，潮水一样。' },
    desc: '盔顶长满了红珊瑚。它在水下待得太久，已经分不清哪些是铁哪些是礁。',
    en: { desc: 'Red coral grows all over its crown. It was under the water so long that iron and reef are one thing now.', perk: 'In a fight, regain 4% of your life every six seconds, like a tide coming in.' } },
  { id: 'a_admiral', slot: 'armor', tier: 9, name: '提督的长外套', sub: "THE ADMIRAL'S GREATCOAT", price: 0, xp: 20000, bonus: { health: 66, shield: 6 }, model: 'a_mail', secret: true, boss: 'admiral',
    palette: { mail: { color: [0.4, 0.55, 0.52] }, leather: { hex: '#1e2a30' }, bronze: { color: [0.5, 0.8, 0.7] } },
    perk: { id: 'greatcoat', cut: 0.2, ice: true, text: '受到的伤害 -20%；冰对你无效。' },
    desc: '浸透了海水的厚呢长外套，下摆挂着藤壶。穿着它，人会觉得很重，也很安全。',
    en: { desc: 'A heavy greatcoat soaked through with the sea, barnacles hanging from its skirts. It is very heavy, and very safe.', perk: 'Damage taken −20%; ice cannot hurt you.' } },
  { id: 'r_admiral', slot: 'ring', tier: 9, name: '海火之灯', sub: 'THE SEA-FIRE LANTERN', price: 0, xp: 19000, bonus: { magic: 28 }, spells: [['mend', 4], ['rime', 5], ['ward', 4]], model: 'r_frost', secret: true, boss: 'admiral',
    palette: { gem_blue: { hex: '#5affc8', emit: 2.6 }, silver: { color: [0.5, 0.75, 0.7] } },
    perk: { id: 'seafire', mult: 0.5, per: 0.25, max: 1.5, text: '每次完美招架，海火从你身上涌出：这一招伤害的一半（冰），任何架势都挡不住；之后每次完美招架再多两成半（最多 1.5 倍），挨打就从头算。' },
    desc: '提督左手提着的那盏灯，里面烧着的不是火，是海。',
    en: { desc: 'The lantern the admiral carried in his left hand. What burns in it is not fire. It is the sea.', perk: 'Every perfect parry pours sea-fire out of you: half of that blow as ice, and no guard stops it; each further perfect parry adds another quarter (up to 1.5×), and being struck starts it over.' } },
  // (what the hidden foes wear is never sold: `secret`, and `boss` says whose)
  { id: 'w_eknight', slot: 'weapon', tier: 8, name: '蚀日骑士之剑', sub: 'SWORD OF THE ECLIPSE KNIGHT', price: 0, xp: 13000, bonus: { attack: 88 }, elem: { type: 'dark', power: 24 }, model: 'w_eclipse', secret: true, boss: 'eclipse_knight',
    palette: { blade_black: { color: [0.06, 0.05, 0.09], rough: 0.8, wearColor: [0.7, 0.5, 1.0] }, gem_violet: { hex: '#b070ff', emit: 2.6 }, hiltgold: { color: [0.7, 0.45, 0.95] } }, fx: { trail: [3.4, 1.6, 6.0], motes: { col: [6, 3, 11], kind: 'ember', rate: 10, g: 0.3 } },
    perk: { id: 'umbra', dark: 0.4, dusk: 0.1, text: '黑日之下砍中的伤害 +40%；暮金之下 +10%。' },
    desc: '那个跪在空台上的骑士的剑。它在黑暗里比在光里更清楚自己要砍什么。',
    en: { desc: 'The sword of the knight who knelt on the empty terrace. It knows what it is cutting better in the dark than in the light.', perk: 'Your cuts deal +40% damage under the black sun; +10% in the golden dusk.' } },
  { id: 'h_eknight', slot: 'helm', tier: 8, name: '蚀日骑士盔', sub: 'HELM OF THE ECLIPSE KNIGHT', price: 0, xp: 12000, bonus: { health: 30 }, model: 'h_eclipse', secret: true, boss: 'eclipse_knight',
    palette: { blacksteel: { color: [0.06, 0.05, 0.08] }, gold: { color: [0.7, 0.45, 0.95], emit: 0.2 } },
    perk: { id: 'ekhelm', k: 0.3, text: '怒气攒得快三成。' },
    desc: '冠齿一样的盔顶，缝里透着紫光。戴着它，人会变得没有耐心。',
    en: { desc: 'A crown of tines, violet light in the seams. Wearing it makes a man impatient.', perk: 'Wrath builds 30% faster.' } },
  { id: 'a_eknight', slot: 'armor', tier: 8, name: '蚀日骑士甲', sub: 'HARNESS OF THE ECLIPSE KNIGHT', price: 0, xp: 12500, bonus: { health: 46, shield: 4 }, model: 'a_eclipse', secret: true, boss: 'eclipse_knight',
    palette: { blacksteel: { color: [0.05, 0.05, 0.07] }, gem_violet: { hex: '#b070ff', emit: 1.4 } },
    perk: { id: 'ekarmor', cut: 0.15, vuln: 2, text: '受到的伤害 -15%；每被打中一次，甲上的蚀光烙在它身上：叠两层易伤。' },
    desc: '黑钢的甲，挨过的每一下都会被它记住，再还回去一半。',
    en: { desc: 'Black steel. It remembers every blow it takes, and gives half of it back.', perk: 'Damage taken −15%; every time you are struck, the eclipse on the plate brands the foe: two stacks of Vulnerable.' } },
  { id: 's_gaoler', slot: 'shield', tier: 7, name: '典狱长之门', sub: "THE GAOLER'S DOOR", price: 0, xp: 9500, bonus: { shield: 50 }, model: 's_gate', secret: true, boss: 'gaoler',
    palette: { shieldoak: { color: [0.3, 0.22, 0.18] }, paint_bone: { color: [0.45, 0.3, 0.2] }, hiltiron: { color: [0.45, 0.22, 0.1] } },
    perk: { id: 'gaoldoor', delay: 0.5, text: '每次格挡都把它顶回去：它回到架势后要多等 0.5 秒才出下一套（加起来最多 1.5 秒）。' },
    desc: '牢门拆下来的一扇。门上的锁还在，钥匙不知道去哪了。',
    en: { desc: 'A cell door taken off its hinges. The lock is still on it; nobody knows where the key went.', perk: 'Every block shoves the foe back: it waits half a second longer on guard before its next pattern (1.5 seconds at most in all).' } },
  { id: 'h_gaoler', slot: 'helm', tier: 7, name: '典狱长的铁盔', sub: "THE GAOLER'S HELM", price: 0, xp: 9200, bonus: { health: 24 }, model: 'h_great', secret: true, boss: 'gaoler',
    palette: { steel: { color: [0.42, 0.22, 0.12], rough: 1.6 } },
    perk: { id: 'gaolhelm', cut: 0.1, refund: 1, text: '受到的伤害 -10%，每次格挡补回 1 点盾。' },
    desc: '锈透了的巨盔。里面很安静，也很闷。',
    en: { desc: 'A great helm rusted through. It is quiet inside, and close.', perk: 'Damage taken −10%, and every block gives back a point of shield.' } },
  { id: 'r_gaoler', slot: 'ring', tier: 7, name: '典狱长的钥匙', sub: "THE GAOLER'S KEYS", price: 0, xp: 9000, bonus: { magic: 8 }, spells: [['mend', 3], ['ward', 2]], model: 'r_ash', secret: true, boss: 'gaoler',
    palette: { iron: { color: [0.5, 0.3, 0.16] } },
    perk: { id: 'keys', gold: 0.6, text: '宝箱和钱袋里的金币 +60%。哪把锁都打得开。' },
    desc: '一串钥匙穿成的环。每一把都开过一扇不该开的门。',
    en: { desc: 'A ring of keys. Every one of them has opened a door that should have stayed shut.', perk: 'Chests and purses hold 60% more gold. No lock is closed to it.' } },
  { id: 'w_founder', slot: 'weapon', tier: 8, name: '钟铜大剑', sub: 'BELL-BRONZE GREATSWORD', price: 0, xp: 13500, bonus: { attack: 92 }, elem: { type: 'shock', power: 20 }, model: 'w_vesper', shape: 'w_great', secret: true, boss: 'founder',
    shapePalette: { blade_worn: { color: [0.42, 0.7, 0.55], rough: 1.0, emit: 0.12, wearColor: [0.7, 1.0, 0.8] }, hiltiron: { color: [0.45, 0.7, 0.55] } }, fx: { trail: [2.0, 4.6, 3.4], motes: { col: [3, 9, 6], kind: 'ember', rate: 7, g: 0.4 } },
    perk: { id: 'resonance', k: 0.35, text: '砍在它的架势上也会让它的破击条涨一些——钟铜会一直响下去。' },
    desc: '用沉在水里的钟熔了重铸的大剑。挥起来的时候，剑身里还有水声。',
    en: { desc: 'A greatsword recast from the bells that lay under the water. When it swings, there is still water in it.', perk: 'Even a swing stopped by the guard fills its hidden measure a little: the bronze keeps ringing.' } },
  { id: 'a_founder', slot: 'armor', tier: 8, name: '铸钟匠的围裙', sub: "THE FOUNDER'S APRON", price: 0, xp: 12500, bonus: { health: 52 }, model: 'a_gambeson', secret: true, boss: 'founder',
    palette: { quilt: { color: [0.35, 0.3, 0.22] }, leather: { hex: '#3a2a18' } },
    perk: { id: 'apron', text: '火与雷对你无效。' },
    desc: '厚皮围裙，上面全是烫穿又补上的洞。铸钟的人什么火都见过。',
    en: { desc: 'A thick leather apron, burnt through and patched a hundred times. A bellfounder has seen every kind of fire.', perk: 'Fire and lightning cannot hurt you.' } },
  { id: 'r_founder', slot: 'ring', tier: 8, name: '铸钟匠的音叉', sub: "THE FOUNDER'S TUNING FORK", price: 0, xp: 12000, bonus: { magic: 14 }, spells: [['mend', 3], ['levin', 4]], model: 'r_storm', secret: true, boss: 'founder',
    palette: { gem_yellow: { hex: '#6affc0', emit: 1.6 }, gold: { color: [0.6, 0.85, 0.7] } },
    perk: { id: 'fork', mult: 0.3, vuln: 2, text: '完美招架时钟声震荡：它叠两层易伤，再受这一招三成的伤害，任何架势都挡不住。' },
    desc: '一支弯成环的音叉。轻轻一碰，整个人都在嗡嗡作响。',
    en: { desc: 'A tuning fork bent into a ring. Touch it and your whole body hums.', perk: 'A perfect parry rings out: the foe takes two stacks of Vulnerable and 30% of that blow, and no guard stops it.' } },
  { id: 'w_firstking', slot: 'weapon', tier: 9, name: '初王之剑', sub: 'SWORD OF THE FIRST KING', price: 0, xp: 22000, bonus: { attack: 190 }, elem: { type: 'dark', power: 44 }, model: 'w_eclipse', shape: 'w_great', secret: true, boss: 'firstking',
    shapePalette: { blade_worn: { color: [0.1, 0.09, 0.11], rough: 0.7, emit: 0.1, wearColor: [1.0, 0.5, 0.3] }, hiltiron: { color: [0.7, 0.48, 0.22] }, gripwire: { color: [0.8, 0.5, 0.25] } }, fx: { trail: [5.4, 1.6, 0.8], motes: { col: [11, 3.5, 1.4], kind: 'ember', rate: 14, g: -0.4 } },
    perk: { id: 'sovereign', dur: 0.5, bonus: 0.25, text: '破防持续时间 +50%；破防期间每一刀 +25%。' },
    desc: '第一个坐上那张椅子的人的剑。它比城还老，城里没有一样东西不怕它。',
    en: { desc: 'The sword of the first who sat in that chair. It is older than the city, and there is nothing in the city that does not fear it.', perk: 'Openings last 50% longer, and every cut in them deals +25%.' } },
  { id: 'h_firstking', slot: 'helm', tier: 9, name: '初王之冠', sub: 'CROWN OF THE FIRST KING', price: 0, xp: 20000, bonus: { health: 44, magic: 6 }, model: 'h_crown', secret: true, boss: 'firstking',
    palette: { silver: { color: [0.12, 0.11, 0.13] }, gold: { color: [0.7, 0.45, 0.2], emit: 0.15 } },
    perk: { id: 'firstcrown', heal: 0.4, open: 1.5, text: '每场战斗一次：本该致命的一击之后，你至少回到四成生命，它的架势当场破开——初王从不倒下第二次。' },
    desc: '黑铁的冠，冠齿上缠着金。它的第一个主人死过很多次，每次都站了起来。',
    en: { desc: 'A crown of black iron, its tines wound with gold. Its first wearer died many times, and stood up every time.', perk: 'Once a fight, after a blow that should have killed you, you are back at no less than 40% life and its guard breaks on the spot — the first king never falls twice.' } },
  { id: 'a_firstking', slot: 'armor', tier: 9, name: '初王之铠', sub: 'HARNESS OF THE FIRST KING', price: 0, xp: 21000, bonus: { health: 70, shield: 8 }, model: 'a_gilt', secret: true, boss: 'firstking',
    palette: { silver: { color: [0.12, 0.11, 0.13] }, gold: { color: [0.7, 0.45, 0.2] }, gem_garnet: { hex: '#ff4a1c', emit: 1.6 } },
    perk: { id: 'firstarmor', cut: 0.25, text: '受到的伤害 -25%。' },
    desc: '无垢王那身白甲的原样，只是没有漆白。它见过的血太多，白不起来了。',
    en: { desc: 'The pattern of the Unstained King’s white harness — never painted white. It has seen too much blood to be made white.', perk: 'Damage taken −25%.' } },
  { id: 'r_firstking', slot: 'ring', tier: 9, name: '初王的印戒', sub: 'SIGNET OF THE FIRST KING', price: 0, xp: 20000, bonus: { magic: 30 }, spells: [['mend', 4], ['ward', 4], ['umbra', 5], ['cinder', 5]], model: 'r_eclipse', secret: true, boss: 'firstking',
    palette: { blacksteel: { color: [0.12, 0.11, 0.13] }, gem_violet: { hex: '#ff4a1c', emit: 2.4 } },
    perk: { id: 'firstring', at: 0.7, mult: 1.5, text: '怒气七成就能施放怒击；怒击伤害 ×1.5。' },
    desc: '印面上的纹章已经没有人认得了。按在哪里，哪里就是他的。',
    en: { desc: 'Nobody alive knows the arms on its face any more. Whatever it was pressed into became his.', perk: 'The wrath strike may be struck at 70% wrath, and deals ×1.5.' } },
  // the homage armoury: mechanics other games are loved for, and the legendary arms of many peoples (items-homage.js; what they do: builds.js)
  ...HOMAGE,
  // pieces made to work through other pieces: 易伤, 蓄势, critical hits that multiply, blows turned back (items-builds.js; builds.js)
  ...BUILD_ITEMS,
  // never sold: given for days won in the daily challenge, and for a word (items-extra.js; daily.js, codes.js)
  ...EXTRA_ITEMS,
];
export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

/** What a new pilgrim carries. */
export const START = { gold: 120, potions: 2, equipped: { weapon: 'w_warden', shield: 's_plank', helm: 'h_kettle', armor: 'a_gambeson', ring: 'r_ash' } };

/** Tunable rules. */
export const RULES = {
  startPoints: 1,                       // every attribute starts with one point of its own
  hpPerPoint: 60, pointsPerLevel: 2, pointsPerMastery: 1, maxLevel: 45,
  sellRatio: 0.25, sellRatioMastered: 0.5,
  /** experience needed to go from `lv` to `lv + 1` */
  levelXp: (lv) => Math.round(30 * Math.pow(lv, 1.5)) * 10,
  spellPower: (magic, level) => 10 * magic * level,
  healPower: (magic, level) => (60 + 20 * magic) * level,
  wardPower: (level) => 2 + level,
  /** seconds for the magic meter to refill */
  magicRecharge: (magic) => 45 / (1 + 0.06 * magic),
  /** what the last hit of a pattern of swings is worth (the rest of the string counts once each) */
  combos: [{ id: 'ultra', name: '五连 · 绝', len: 5, mult: 3 }, { id: 'mega', name: '四连 · 重', len: 4, mult: 2.5 }, { id: 'huge', name: '三连 · 破', len: 3, mult: 2 }],
  // life is not given back between fights: a level gained restores it, and so does a draught (out of a fight only).
  // Felled, the pilgrim comes back to the fight with what they brought to it, or this share of their life if that was less.
  potionMax: 5, retryHealth: 0.6,
  /** what a chest of gold holds in a run, before its own worth; a purse */
  chestGold: (blood) => Math.round(22 * Math.pow(1.45, blood - 1)) * 10, purseGold: (blood) => Math.round(4.5 * Math.pow(1.45, blood - 1)) * 10,
  bossStep: 3,                          // ranks the last foe of the run gains each time it is beaten (see RUN) — and only then
  scratch: 0.2, chip: 0.15, wrathHit: 2.5,      // a hit on a foe in mid-blow; a swing stopped by its guard; the strike of wrath (× attack)                         // share of a hit that lands while the foe is in the middle of its own blow
  /** how long the guard stays down after the last blow of a string, by how that blow was met (seconds) */
  // The foe's guard is not opened by any one defence: every blow met fills a measure the pilgrim never sees, and when
  // it is full the guard gives way. A parry fills it most, a dodge less, a block least; being struck empties some of it.
  // need: how much it takes, by the stage of the fight and the foe's rank. breaks: how long the guard then stays down.
  poise: { parry: 1.0, great: 1.3, hasty: 0.7, dodge: 0.7, step: 0.6, block: 0.5, hurt: -0.7, need: (stage, rank) => 1.9 + 0.4 * (stage - 1) + 0.2 * (rank - 1) },
  breaks: { block: 1.2, dodge: 1.6, parry: 2.1, wrath: 2.6 },      // about three, four, five and six swings
};

/** Foes. Each victory over the bridge warden raises its rank; life, damage and rewards scale with rank. */
/**
 * The kinds of foe. Each is a model (rig), a way of moving (moves: the module that holds its stances, blows and
 * patterns), a size against an ordinary man, and what it is worth and how hard it hits, by rank. A kind may be another's
 * harness in other colours (palette) with its own name, size and patterns.
 *   base: { lv, hp (tens), dmg, xp (tens), gold (tens), shield (× on what a blocked blow costs the shield) }
 *   peal: the blast that ends a stage of its fight is a bell struck (it is heard as one)
 *   fire: the colour of what burns in it — its blast between stages and its end take it (default: ember)
 *   unstain: 0–1, how far the colour of the light around it is kept off it (the king stays cold white under torches)
 *   poise: × on how much it takes to break its guard · chip: × on what a swing stopped by its guard still takes · engage: metres at which it comes for the pilgrim
 */
const foe = (o) => ({
  size: 1.46, engage: 11, immune: [], palette: null, weapon: 'sword', ...o,
  level: (rank) => o.base.lv + (rank - 1) * 4,
  hp: (rank) => Math.round(o.base.hp * (rank <= 20 ? Math.pow(1.42, rank - 1) : Math.pow(1.42, 19) * Math.pow(1.35, rank - 20))) * 10,      // (×1.42 a rank up to the twentieth, ×1.35 after: past it, what scales with the foe's own blows — ×1.28 a rank — can still keep up)
  damage: (rank) => Math.round(o.base.dmg * Math.pow(1.28, rank - 1)),
  /** points a blocked blow takes off the block meter (heavier blows take more) */
  shieldDamage: (rank, power) => Math.max(1, Math.round((0.8 + rank * 0.45) * power * (o.base.shield || 1))),
  xp: (rank) => Math.round(o.base.xp * Math.pow(1.5, rank - 1)) * 10,
  gold: (rank) => Math.round(o.base.gold * Math.pow(1.45, rank - 1)) * 10,
  elem: o.elem || (() => null),
});
export const FOES = {
  warden: foe({ name: '守桥人', sub: 'THE WARDEN OF THE BRIDGE', rig: 'guardian', moves: 'warden', size: 1.46, base: { lv: 1, hp: 15, dmg: 40, xp: 50, gold: 22 },
    elem: (rank) => (rank >= 3 ? { type: 'fire', share: 0.25 } : null), immune: ['dark'] }),     // from the third rank its sword carries fire: that part of a blow gets past a shield without the fire ward
  halberdier: foe({ name: '巡桥戟卫', sub: 'THE HALBERDIER OF THE LONG BRIDGE', rig: 'halberdier', moves: 'halberdier', size: 1.4, weapon: 'pole', base: { lv: 2, hp: 17, dmg: 42, xp: 60, gold: 26 }, immune: ['shock'] }),
  gatekeeper: foe({ name: '门卫', sub: 'THE KEEPER OF THE GATE', rig: 'gatekeeper', moves: 'gatekeeper', size: 1.5, weapon: 'mace', poise: 1.2, chip: 0.5, base: { lv: 3, hp: 21, dmg: 44, xp: 72, gold: 30, shield: 1.3 }, immune: ['ice'] }),
  pruner: foe({ name: '修枝人', sub: 'THE PRUNER', rig: 'pruner', moves: 'pruner', size: 1.2, engage: 21, weapon: 'blades', poise: 0.8, base: { lv: 4, hp: 15, dmg: 34, xp: 84, gold: 34, shield: 0.7 }, immune: ['venom'] }),
  ringer: foe({ name: '敲钟人', sub: 'THE BELL-RINGER', rig: 'ringer', moves: 'ringer', size: 2.0, engage: 13, weapon: 'maul', poise: 1.3, chip: 0.7, fire: [10.5, 6.4, 1.9], peal: true, base: { lv: 5, hp: 30, dmg: 60, xp: 110, gold: 44, shield: 1.6 }, immune: ['dark'] }),
  seneschal: foe({ name: '内廷总管', sub: 'THE SENESCHAL OF THE HALL', rig: 'guardian', moves: 'seneschal', size: 1.56, base: { lv: 6, hp: 25, dmg: 50, xp: 130, gold: 50 }, immune: ['fire'],
    // the court's livery on the warden's harness: ivory enamel chipped to the steel at its edges, tarnished gilt, a mantle of the hall's blue
    palette: { wardsteel: { tex: 'kingenamel', hex: '#cfc6b0', tile: [0.5, 0.5], color: [0.8, 0.74, 0.6], rough: 1.25, wear: [1, 0.7, 1], wearColor: [0.4, 0.41, 0.45] },
      wardgold: { tex: 'kinggilt', hex: '#c9a45c', tile: [0.25, 0.25], color: [1.1, 0.92, 0.58], rough: 1.1, wear: [0.6, 0.7, 0.9], wearColor: [1, 0.86, 0.5] },
      wardiron: { color: [0.5, 0.5, 0.56] },
      cloak: { tex: 'kingmantle', color: [0.46, 0.54, 0.82] }, tabard: { tex: 'kingtabard', color: [0.46, 0.54, 0.82] } } }),      // (the king's cloth, in the hall's blue)
  lookout: foe({ name: '观海者', sub: 'THE WATCHER OF THE SEA', rig: 'halberdier', moves: 'lookout', size: 1.5, weapon: 'pole', base: { lv: 7, hp: 24, dmg: 52, xp: 150, gold: 56 }, immune: ['ice'],
    elem: () => ({ type: 'ice', share: 0.25 }),
    // the halberdier's harness in the colours of the sea wall: salt-pale steel, silvered mounts, slate-blue hide and cloth
    palette: { halb_coat: { color: [0.045, 0.07, 0.1] }, halb_cape: { color: [0.34, 0.86, 1.8] }, halb_tabard: { color: [0.36, 0.9, 1.9] },
      wardsteel: { color: [0.3, 0.34, 0.42], rough: 1.3, wearColor: [0.82, 0.9, 1] }, wardgold: { tex: 'steel', color: [0.78, 0.83, 0.92], rough: 1.1, wearColor: [0.95, 0.98, 1] }, blackmatte: { color: [0.36, 0.4, 0.48] } } }),
  king: foe({ name: '无垢王', sub: 'THE UNSTAINED KING', rig: 'king', moves: 'king', size: 1.7, engage: 16, boss: true, poise: 1.25, unstain: 0.9, fire: [8.5, 9.6, 11], peal: true, base: { lv: 10, hp: 44, dmg: 58, xp: 400, gold: 150, shield: 1.4 }, immune: ['light'],
    elem: () => ({ type: 'light', share: 0.3 }) }),
  // ── found off the road: harder than anything on it, and wearing what they give up when they fall (see HIDDEN)
  eclipse_knight: foe({ name: '蚀日骑士', sub: 'THE KNIGHT OF THE ECLIPSE', rig: 'guardian', moves: 'eclipseknight', size: 1.6, engage: 9, poise: 1.45, chip: 0.4,
    base: { lv: 9, hp: 24, dmg: 56, xp: 220, gold: 90 }, immune: ['dark'], elem: () => ({ type: 'dark', share: 0.3 }), fire: [6, 3, 11], hidden: true,
    palette: { wardsteel: { color: [0.05, 0.05, 0.07], rough: 1.25, wearColor: [0.55, 0.45, 0.75] }, wardgold: { color: [0.6, 0.38, 0.85], wearColor: [0.8, 0.6, 1.1] },
      wardiron: { color: [0.25, 0.22, 0.3] }, cloak: { tex: 'kingmantle', color: [0.16, 0.12, 0.26] }, tabard: { tex: 'kingtabard', color: [0.2, 0.14, 0.32] }, glow_ember: { hex: '#b070ff', emit: 3.2 } } }),
  gaoler: foe({ name: '典狱长', sub: 'THE GAOLER', rig: 'gatekeeper', moves: 'gaoler', size: 1.55, weapon: 'mace', engage: 10, poise: 1.4, chip: 0.4,
    base: { lv: 8, hp: 30, dmg: 52, xp: 180, gold: 80, shield: 1.4 }, immune: ['ice'], hidden: true,
    palette: { gateiron: { color: [0.42, 0.2, 0.1], rough: 1.7, wearColor: [0.6, 0.35, 0.2] }, gatebrass: { color: [0.35, 0.28, 0.16] }, gatewash: { hex: '#3a3028', color: [0.5, 0.42, 0.34] }, gateoak: { color: [0.3, 0.24, 0.2] } } }),
  founder: foe({ name: '溺亡的铸钟匠', sub: 'THE DROWNED BELLFOUNDER', rig: 'ringer', moves: 'founder', size: 2.1, weapon: 'maul', engage: 8, poise: 1.5, chip: 0.5,
    base: { lv: 10, hp: 40, dmg: 70, xp: 260, gold: 110, shield: 1.7 }, immune: ['fire', 'shock'], fire: [3, 9, 6], peal: true, hidden: true,
    palette: { ringerbronze: { color: [0.32, 0.62, 0.48], wearColor: [0.5, 0.9, 0.7] }, ringerwool: { color: [0.2, 0.3, 0.28] }, ringerapron: { color: [0.25, 0.32, 0.28] }, ringerleather: { color: [0.2, 0.25, 0.2] }, glow_ember: { hex: '#4dffb0', emit: 2.6 } } }),
  firstking: foe({ name: '初代王', sub: 'THE FIRST KING', rig: 'king', moves: 'firstking', size: 1.8, engage: 14, boss: true, poise: 1.6, chip: 0.35, unstain: 0.4,
    base: { lv: 14, hp: 60, dmg: 72, xp: 600, gold: 260, shield: 1.6 }, immune: ['dark'], elem: () => ({ type: 'dark', share: 0.35 }), fire: [11, 3, 1.5], peal: true, hidden: true,
    palette: { kingenamel: { hex: '#24222a', color: [0.13, 0.12, 0.15], rough: 1.1, wearColor: [0.5, 0.42, 0.35] }, kinggilt: { color: [0.62, 0.42, 0.2], wearColor: [0.9, 0.6, 0.3] },
      kingmantle: { color: [0.16, 0.1, 0.1] }, kingtabard: { color: [0.22, 0.08, 0.08] }, kinglining: { color: [0.4, 0.05, 0.04] }, glow_cold: { hex: '#ff4a1c', emit: 3 } } }),
  // the lord of the harbour in the sea cave under the parvis: a model and moves of its own (gen/foes/admiral.js, foes/admiral.js)
  admiral: foe({ name: '溺海提督', sub: 'THE DROWNED ADMIRAL', rig: 'admiral', moves: 'admiral', size: 2.0, engage: 9.5, blastAt: 'offhand', streakL: [1.6, 7.5, 5.6], boss: true, poise: 1.55, chip: 0.4,
    base: { lv: 13, hp: 54, dmg: 68, xp: 520, gold: 240, shield: 1.5 }, immune: ['ice'], elem: () => ({ type: 'ice', share: 0.3 }), fire: [2.5, 9, 7.5], hidden: true }),
  // the admiral's drowned crew, about the harbour: road foes' harnesses a hundred years under the sea (salt, weed, verdigris)
  bosun: foe({ name: '溺水的水手长', sub: 'THE DROWNED BOSUN', rig: 'pruner', moves: 'pruner', size: 1.25, engage: 7.5, weapon: 'blades', poise: 0.9, chip: 0.5,
    base: { lv: 8, hp: 18, dmg: 44, xp: 160, gold: 70, shield: 0.8 }, immune: ['ice'], elem: () => ({ type: 'ice', share: 0.2 }), fire: [2.5, 9, 7.5], hidden: true,
    palette: { prunerhide: { color: [0.06, 0.09, 0.08], rough: 1.3 }, prunerquilt: { color: [0.12, 0.2, 0.14] }, prunerhose: { color: [0.08, 0.1, 0.1] }, prunerscarf: { color: [0.32, 0.1, 0.08] },
      prunerapron: { color: [0.16, 0.2, 0.17] }, pruneriron: { color: [0.22, 0.32, 0.28], rough: 1.6, wearColor: [0.5, 0.8, 0.7] }, prunerblade: { color: [0.5, 0.58, 0.56], rough: 1.4, wearColor: [0.8, 0.95, 0.9] } } }),
  dockwarden: foe({ name: '码头看守', sub: 'THE DOCK WARDEN', rig: 'gatekeeper', moves: 'gatekeeper', size: 1.55, weapon: 'mace', engage: 7.5, poise: 1.3, chip: 0.45,
    base: { lv: 9, hp: 30, dmg: 54, xp: 190, gold: 80, shield: 1.4 }, immune: ['ice'], fire: [2.5, 9, 7.5], hidden: true,
    palette: { gateiron: { color: [0.2, 0.34, 0.3], rough: 1.7, wearColor: [0.45, 0.75, 0.62] }, gatebrass: { color: [0.25, 0.42, 0.34] }, gatewash: { hex: '#2a3430', color: [0.36, 0.46, 0.42] }, gateoak: { color: [0.1, 0.1, 0.09] } } }),
  tidepike: foe({ name: '潮汐戟卫', sub: 'THE TIDE-PIKE', rig: 'halberdier', moves: 'lookout', size: 1.5, weapon: 'pole', engage: 7.5, poise: 1.2,
    base: { lv: 9, hp: 25, dmg: 52, xp: 180, gold: 76 }, immune: ['ice'], elem: () => ({ type: 'ice', share: 0.3 }), fire: [2.5, 9, 7.5], hidden: true,
    palette: { halb_coat: { color: [0.03, 0.06, 0.05] }, halb_cape: { color: [0.16, 0.42, 0.3] }, halb_tabard: { color: [0.14, 0.38, 0.32] },
      wardsteel: { color: [0.18, 0.28, 0.25], rough: 1.6, wearColor: [0.5, 0.8, 0.7] }, wardgold: { color: [0.3, 0.5, 0.42], rough: 1.3 }, blackmatte: { color: [0.12, 0.16, 0.15] } } }),
};
/** By the name older saves and the interface's test scenes know. */
export const ENEMIES = { bridge_warden: FOES.warden, ...FOES };

/**
 * One run of the citadel, in the order the road takes. Each encounter: where its foe keeps its post and which way it
 * faces (yaw in degrees: 0 looks along +z, toward the headland), the line across the road that nobody passes while it
 * stands (bar: a point on it, the direction the pilgrim comes FROM, its half-width), where the pilgrim is set down again
 * after falling to it (rest: [x, y, z, yaw°]), and `up`: ranks above the run's own. The last one is the end of the run.
 * A foe whose model or moves are missing is simply not there, and bars nothing.
 *
 * The rules of a run (they are the classic ones of the genre this fight belongs to):
 *   · every foe on the road is as strong as the run's number says (rank = run + up), and is worth as much;
 *   · felled, it stays down for the rest of that run. Felled BY it, the pilgrim may fight it again, or walk the run again
 *     from the headland (every foe back at its post, nothing lost, the run's number unchanged);
 *   · the last foe ends the run either way — beaten, or having beaten the pilgrim, the next run begins: everything the
 *     pilgrim has is kept, and the road's foes come back a rank stronger;
 *   · the last foe alone does not follow the run's number: it grows only when it is beaten (RULES.bossStep ranks each time),
 *     so that losing to it costs nothing but the years, and beating it once is not beating it for good.
 */
export const RUN = [
  { id: 'bridgehead', foe: 'warden', at: [0, 0, 151.2], yaw: 0, bar: { p: [0, 148.4], n: [0, 1], w: 7 }, rest: [0, 2.08, 170.8, 0] },
  { id: 'midbridge', foe: 'halberdier', at: [0, 0, 108.6], yaw: 0, bar: { p: [0, 105.6], n: [0, 1], w: 7 }, rest: [0, 0.4, 132, 0] },
  { id: 'gate', foe: 'gatekeeper', at: [0, 0, 62.2], yaw: 0, bar: { p: [0, 59.4], n: [0, 1], w: 4 }, rest: [0, 0.4, 80, 0] },
  { id: 'court', foe: 'pruner', at: [-13.2, 0, 31.5], yaw: 62, bar: { p: [9.4, 11.7], n: [1, 0], w: 4.2 }, rest: [0, 0.4, 50, 0] },
  { id: 'forecourt', foe: 'ringer', at: [-9.5, 12, 5.4], yaw: -90, bar: { p: [-5.4, 5.2], n: [-1, 0], w: 7.5 }, rest: [-21.5, 12.4, 11.2, -90] },
  { id: 'hall', foe: 'seneschal', at: [-22.5, 12, -31.9], yaw: 114, up: 1, bar: { p: [-26.6, -30.1], n: [0.911, -0.413], w: 7.2 }, rest: [-4.4, 12.4, -37.2, 90] },
  { id: 'parvis', foe: 'lookout', at: [-52.4, 12, -22.4], yaw: 61, up: 1, bar: { p: [-56.6, -24.7], n: [0.874, 0.486], w: 9 }, rest: [-38.6, 12.4, -18.6, 90] },
  { id: 'throne', foe: 'king', at: [-27.3, 18, -56.5], yaw: -60.7, up: 2, last: true, rest: [-49.4, 18.4, -44.1, -60] },
];

/**
 * What lies along the road in one run: chests (opened with E) and purses of gold (taken by walking up to them). Each is
 * there once per run. at: [x, y, z] on the ground (y is a hint: the ground under it is found), yaw°: the way a chest
 * faces (0 = +z), open°: how far its lid lifts (80 by default: it stands against a wall; 105 where there is room behind). holds: 'gold' | 'potion' (a healing draught, or gold if no more can be carried) | 'item' (something
 * not yet owned, of a worth that suits the run; else gold). worth: × RULES.chestGold / purseGold.
 */
export const TREASURE = [
  { id: 'c_bridge', kind: 'chest', at: [-3.57, 0, 124], yaw: 90, holds: 'gold', worth: 1 },                 // against the parapet, past the warden
  { id: 'c_court', kind: 'chest', at: [-37.4, 0, 38], yaw: 90, holds: 'potion', worth: 0.5 },              // the lower court's far wall, behind the oak
  { id: 'c_fore', kind: 'chest', at: [12, 12, 7.87], yaw: 180, holds: 'potion', worth: 0.7 },                 // the forecourt's balustrade, past the bell-ringer
  { id: 'c_garth', kind: 'chest', at: [-4.7, 12.05, -20.7], yaw: 200, open: 105, holds: 'item', worth: 2 },           // behind the fountain in the cloister garth (off the road)
  { id: 'c_hall', kind: 'chest', at: [-32.92, 12.34, -27.18], yaw: 135, holds: 'gold', worth: 2 },         // on the dais of the great hall, behind the high table
  { id: 'c_parvis', kind: 'chest', at: [-57.2, 12, -11.3], yaw: 135, holds: 'gold', worth: 2.4 },          // the far corner of the parvis, over the sea
  { id: 'c_throne', kind: 'chest', at: [-47, 18, -41.5], yaw: 225, holds: 'potion', worth: 1 },            // inside the doors of the hall of the throne
  { id: 'p_bridge1', kind: 'purse', at: [3.4, 0, 139] }, { id: 'p_bridge2', kind: 'purse', at: [-3.4, 0, 94] }, { id: 'p_gate', kind: 'purse', at: [2.0, 0, 57.2] },
  { id: 'p_well', kind: 'purse', at: [10.6, 0, 42.4] }, { id: 'p_oak', kind: 'purse', at: [-21, 0.36, 29.6] }, { id: 'p_shed', kind: 'purse', at: [12.9, 0, 24] },
  { id: 'p_fore', kind: 'purse', at: [2, 12, 7.4] },
  // the undercroft
  { id: 'c_guard', kind: 'chest', at: [-17.6, -8, -3.4], yaw: 180, holds: 'potion', worth: 1.5 },          // the guardroom's corner, by the foot of the descent
  { id: 'c_cistern', kind: 'chest', at: [15.35, -8, -17], yaw: -90, holds: 'gold', worth: 3.5 },           // the cistern's far walkway, across the water from the bellfounder
  { id: 'c_crypt', kind: 'chest', at: [-55, -16, -14.75], yaw: 180, holds: 'item', worth: 4 },             // the deep crypt, by the dais of the first king
  { id: 'c_vault', kind: 'chest', at: [-60.5, -8, -25.6], yaw: 0, holds: 'gold', worth: 6 },               // the hidden vault at the end of the secret passage
  { id: 'p_cell', kind: 'purse', at: [-39.2, -8, -11], worth: 2 }, { id: 'p_gaol', kind: 'purse', at: [-21, -8, -7.5], worth: 1.5 }, { id: 'p_cause', kind: 'purse', at: [4, -8, -25], worth: 2 }, { id: 'p_hall', kind: 'purse', at: [-24, 12.8, -27], worth: 1.5 }, { id: 'p_parvis', kind: 'purse', at: [-44, 12, -10], worth: 1.5 },
  // the walls (in the towers: the walks between the parapets are too narrow for a chest)
  { id: 'c_setower', kind: 'chest', at: [20.25, 11, 57.3], yaw: -120, holds: 'gold', worth: 2 },          // the south-east tower's room, off the walk
  { id: 'c_netower', kind: 'chest', at: [20.98, 12, 7.24], yaw: -40, holds: 'item', worth: 3 },           // the north-east tower's upper floor, on the way to the east terrace
  { id: 'c_nwtower', kind: 'chest', at: [-42.32, 12, 6.74], yaw: 20, holds: 'potion', worth: 1.5 },       // the north-west tower's top landing, past the door to the parvis
  { id: 'c_drum', kind: 'chest', at: [-11.05, 11, 66.18], yaw: 140, holds: 'gold', worth: 2.5 },          // the west drum room of the gatehouse
  { id: 'c_swtower', kind: 'chest', at: [-43.77, 9, 54.99], yaw: 75, holds: 'potion', worth: 1 },          // the south-west tower's room
  { id: 'p_ewalk', kind: 'purse', at: [16.45, 11, 30.0], worth: 2 }, { id: 'p_wwalk', kind: 'purse', at: [-38.6, 9, 31.0], worth: 2 },
  // the sea stair and the harbour under the parvis
  { id: 'c_drowned', kind: 'chest', at: [-73.38, -24, -51.6], yaw: 29.4, holds: 'gold', worth: 3 },       // the chapel of the drowned
  { id: 'c_smuggle', kind: 'chest', at: [-83.56, -48, -35.83], yaw: -150.6, holds: 'item', worth: 4 },    // the smugglers' store
  { id: 'c_seagate', kind: 'chest', at: [-63.23, -60, -54.67], yaw: -60.6, holds: 'potion', worth: 2 },   // the guardroom of the sea gate
  { id: 'c_boathouse', kind: 'chest', at: [-72.71, -68, -12.16], yaw: -60.6, holds: 'gold', worth: 5 },   // the boathouse at the north quay's end
  { id: 'c_portal', kind: 'chest', at: [-60.29, -68, -25.46], yaw: 29.4, holds: 'potion', worth: 2.5 },   // the north quay, against the sea gate's portal
  { id: 'c_equay', kind: 'chest', at: [-47.09, -68, -21.99], yaw: -60.6, holds: 'item', worth: 5 },       // the east quay, at the back wall
  { id: 'p_pier', kind: 'purse', at: [-47.05, -68, 1.74], worth: 3 }, { id: 'p_nquay', kind: 'purse', at: [-73.05, -68, -6.12], worth: 3 },
];

/**
 * The citadel's hidden things: places off the road where something waits to be found — once, for good (a later run does
 * not put it back). Each gives an item that is never sold. at: [x, y, z] (y a hint: the ground is found); show: how the
 * thing itself is seen there — 'planted' (a sword point-down in the ground), 'leaned' (a shield on its edge), 'laid' (flat on the ground), or 'none'
 * (the place itself is what is used: an altar, a tomb, a well). do / do_en: what E offers. when: 'dusk' | 'eclipse' — the
 * light it must be done under (key M). cost: gold each time; chance + pity: it is given by luck, and at the latest on the
 * pity-th try. inFight: it may be taken with a foe at the pilgrim's back.
 */
export const SECRETS = [
  { id: 'x_hill', item: 'w_waster', at: [0.5, 7.5, 216], yaw: 20, show: 'planted', do: '拔出来', do_en: 'Draw it' },                          // the rise behind where the pilgrim begins: nobody looks back
  { id: 'x_tree', item: 's_cartwheel', at: [47.9, 3.4, 161.5], yaw: -60, show: 'laid', do: '拿起来', do_en: 'Take it' },                     // against the dead tree on the headland
  { id: 'x_rack', item: 'w_cudgel', at: [13.3, 0, 25.6], yaw: 90, show: 'planted', lean: 0.42, do: '拿起来', do_en: 'Take it' },                // by the weapon rack in the lower court
  { id: 'x_well', item: 'r_rng', at: [8.3, 0, 41.6], reach: 2.6, show: 'none', cost: 100, chance: 0.12, pity: 10, do: '投一枚（100 金）', do_en: 'Throw a coin (100 gold)' },      // the well of the lower court
  { id: 'x_tomb', item: 'w_broken', at: [19.9, 12, -27.8], reach: 2.2, show: 'none', do: '取走卧像手中的断剑', do_en: 'Take the broken sword from the effigy' },                 // the knight's tomb in the chapel
  { id: 'x_altar_sun', item: 'r_sun', at: [25.2, 12.3, -34.4], reach: 2.4, show: 'none', when: 'dusk', do: '祈祷', do_en: 'Pray' },           // the chapel's altar, with the last of the sun on it
  { id: 'x_altar_dark', item: 'w_mirage', at: [25.2, 12.3, -34.4], reach: 2.4, show: 'none', when: 'eclipse', do: '在黑日下祈祷', do_en: 'Pray under the black sun' },         // …and under the eclipse
  { id: 'x_parvis', item: 'w_great', at: [-70, 12, -45], yaw: 115, show: 'planted', do: '拔出来', do_en: 'Draw it' },                        // the far end of the parvis, over the sea
  { id: 'x_vault', item: 'w_jailbreak', at: [-60.5, -8, -23.5], yaw: 90, show: 'planted', do: '拔出来', do_en: 'Draw it' },          // the hidden vault, through the broken wall of the last cell
  { id: 'x_aisle', item: 'w_wedge', at: [-26.7, 18, -46.9], yaw: 30, show: 'planted', do: '拔出来', do_en: 'Draw it' },                      // the north aisle of the hall of the throne
  { id: 'x_throne', item: 'w_slayer', at: [19, 12, -15.5], yaw: 0, show: 'planted', inFight: true, do: '点击就送', do_en: 'Click to claim' },   // planted behind the knight who kneels on the east terrace (it stood behind the throne once)
  // the Four Symbols, each found toward its own quarter: the east and west on the walls, the south at the shrine under the south stair, the north by the sea
  { id: 'x_qinglong', item: 'w_qinglong', at: [14.7, 11, 51.95], yaw: 200, show: 'planted', do: '拔出来', do_en: 'Draw it' },                     // the blind corner at the top of the east stair, against the south-east tower
  { id: 'x_baihu', item: 'h_baihu', at: [-44.0, 9, 9.3], yaw: 70, show: 'laid', do: '拿起来', do_en: 'Take it' },                               // the north-west tower's lower room, opposite the stair
  { id: 'x_zhuque', item: 'r_zhuque', at: [-24.6, 0, 53.25], reach: 2.2, show: 'none', do: '在神龛里摸索', do_en: 'Feel inside the shrine' },        // the wayside shrine under the flying part of the south stair, behind the ivy
  { id: 'x_xuanwu', item: 'a_xuanwu', at: [-77.36, -68, -2.78], yaw: -90, show: 'laid', do: '拿起来', do_en: 'Take it' },                         // the very tip of the north quay, the sea ahead
  // the sword from the lake: upright on the lowest water step under the platform of the drowned admiral, the sea round it
  { id: 'x_excalibur', item: 'w_excalibur', at: [-74.36, -70.14, 14.69], yaw: -90, show: 'planted', lean: 0.04, do: '从水里拔出来', do_en: 'Draw it from the water' },
  // on the way down
  { id: 'x_altar_drowned', item: 'r_ankh', at: [-62.52, -24, -50.94], reach: 2.4, show: 'none', do: '在祭坛后面摸索', do_en: 'Feel behind the altar' },   // behind the altar of the chapel of the drowned
  { id: 'x_stairfoot', item: 'h_unseen', at: [-68.44, -60, -27.3], yaw: 40, show: 'laid', do: '拿起来', do_en: 'Take it' },                       // in the dark under the last flight of the sea stair
  { id: 'x_niche', item: 'r_grail', at: [-71.1, -41.1, -24.49], reach: 2.0, show: 'none', do: '从壁龛里取出来', do_en: 'Take it from the niche' },     // the niche at the landing −42
  // the drowned fleet: six captains' sabres about the harbour, each running away as sea water when it is drawn; the last gives the fleet's ring (GROUPS)
  { id: 'x_cap_boat', shows: 't_captain', group: 'fleet', at: [-65.26, -69.85, -6.15], yaw: 30, show: 'planted', do: '拔出来', do_en: 'Draw it' },      // in the moored boat, down a plank from the north quay
  { id: 'x_cap_shed', shows: 't_captain', group: 'fleet', at: [-78.65, -68, -13.24], yaw: 120, show: 'planted', do: '拔出来', do_en: 'Draw it' },     // under the edge of the upturned boat in the boathouse
  { id: 'x_cap_crates', shows: 't_captain', group: 'fleet', at: [-51.42, -68, -28.16], yaw: 200, show: 'planted', do: '拔出来', do_en: 'Draw it' },  // behind the crates by the sea gate's portal
  { id: 'x_cap_pier', shows: 't_captain', group: 'fleet', at: [-50.65, -68, -0.99], yaw: 300, show: 'planted', do: '拔出来', do_en: 'Draw it' },     // the root of the pier, south corner
  { id: 'x_cap_pots', shows: 't_captain', group: 'fleet', at: [-48.82, -68, -22.62], yaw: 60, show: 'planted', do: '拔出来', do_en: 'Draw it' },     // among the lobster pots in the north-east corner
  { id: 'x_cap_nets', shows: 't_captain', group: 'fleet', at: [-72.36, -68, -7.77], yaw: 160, show: 'planted', do: '拔出来', do_en: 'Draw it' },     // the north quay's edge, by the net heap
];

/**
 * Foes off the road: nobody passes them on the way to the throne, and nobody is told they are there. Each is as strong as
 * the run's number says and `up` more; it bars nothing, stays down for the rest of a run once felled, and gives up what
 * it wears (`reward`: items, given once — what is owned already is not given again). Same fields as RUN otherwise.
 */
/** Sets of tokens hidden about the citadel (SECRETS with `group`): the last one found gives the reward. */
export const GROUPS = { fleet: { reward: 'r_fleet' } };
export const HIDDEN = [
  { id: 'h_terrace', foe: 'eclipse_knight', at: [19, 12, -9], yaw: 0, up: 4, reward: ['w_eknight', 'h_eknight', 'a_eknight'], rest: [16, 12.4, 2, 0] },          // the empty east terrace of the upper ward
  { id: 'h_guard', foe: 'gaoler', at: [-13.7, -8, -7.5], yaw: 0, up: 4, reward: ['s_gaoler', 'h_gaoler', 'r_gaoler'], rest: [-13.4, -7.6, -2.4, 0] },              // the undercroft's guardroom, at the foot of the descent
  { id: 'h_cistern', foe: 'founder', at: [4, -8, -17], yaw: -90, up: 5, reward: ['w_founder', 'a_founder', 'r_founder'], rest: [-6, -7.6, -12, -90] },          // the cistern
  { id: 'h_harbour', foe: 'admiral', at: [-61.85, -68, 7.66], yaw: 119.4, up: 6, reward: ['w_admiral', 'h_admiral', 'a_admiral', 'r_admiral'], rest: [-45.29, -67.6, -1.66, 119.4] },   // the round platform at the cave's mouth, across the pier
  // the admiral's drowned crew: in the rooms off the sea stair, and on the quays
  { id: 'h_chapel', foe: 'tidepike', at: [-68.75, -24, -47.44], yaw: -29.9, up: 3, rest: [-74.32, -23.6, -37.76, -60.6] },       // the chapel of the drowned
  { id: 'h_store', foe: 'bosun', at: [-81.17, -48, -45.04], yaw: 32.5, up: 3, rest: [-75.79, -47.6, -36.59, 29.4] },              // the smugglers' store
  { id: 'h_seagate', foe: 'dockwarden', at: [-68.12, -60, -48.36], yaw: -30.3, up: 3, rest: [-74.32, -59.6, -37.76, -60.6] },     // the guardroom of the sea gate
  { id: 'h_nquay', foe: 'bosun', at: [-66.78, -68, -15.39], yaw: 138.6, up: 4, rest: [-56.98, -67.6, -26.52, -150.6] },           // the north quay
  { id: 'h_crane', foe: 'dockwarden', at: [-49.54, -68, -15.33], yaw: -146.4, up: 4, rest: [-56.98, -67.6, -26.52, -150.6] },     // the east quay, by the crane
  { id: 'h_equay', foe: 'tidepike', at: [-39.24, -68, 2.97], yaw: -149, up: 4, rest: [-56.98, -67.6, -26.52, -150.6] },           // the east quay's south end
  { id: 'h_crypt', foe: 'firstking', at: [-48, -16, -24], yaw: 90, up: 7, reward: ['w_firstking', 'h_firstking', 'a_firstking', 'r_firstking'], rest: [-38.5, -15.6, -22, 90] },   // the deep crypt
];

/**
 * The Proving Ground (试炼场, gen/level/arena.js): where the daily challenge is fought, on a sea stack off the west of the
 * citadel that nobody reaches on foot. The day's foe keeps the heart of the labyrinth laid in its floor (at; yaw°: it faces
 * the mouth); the pilgrim is set down at the mouth (stand: [x, y, z, yaw°], facing the foe, the citadel across the water
 * behind it). clear: metres round `at` with nothing to catch a blow on — the floor is flat and free that far. Nothing of
 * the story is there.
 */
export const ARENA = { id: 'arena', at: [-153.37, -4, 22.42], yaw: -57.3, stand: [-161.11, -3.6, 27.39, -57.3], clear: 10.8 };
