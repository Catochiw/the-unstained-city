// Pieces that are never sold. Three are given for coming back to the daily challenge (daily.js): 打卡 on the first day won,
// 全勤 on the fifth, 爆肝 on the fifteenth. Two are given for a word (codes.js): 关注不迷路 to those who follow the game where
// its words are posted, 老板大气 to those who support its maker. What each does is what a piece already in the game does
// (the same property, read by duel.js / builds.js); its text says exactly that, with its own numbers.
const X = (o) => o;      // (nothing but a marker for the eye: one piece per entry)
export const EXTRA_ITEMS = [
  X({ id: 'r_checkin', slot: 'ring', tier: 3, name: '打卡', sub: 'CHECKED IN', price: 0, xp: 2300, bonus: { magic: 6, attack: 2 }, spells: [['mend', 2], ['ward', 2]], model: 'r_spark', secret: true, daily: 1,
    perk: { id: 'ahead', wrath: 0.3, text: '每场战斗开始时，怒气至少已有三成。' },
    palette: { gem_garnet: { hex: '#e2b84a', emit: 0.6 }, gold: { color: [0.78, 0.5, 0.3] } },
    desc: '一枚铜戒，戒面上刻着一个小小的勾。每天来一次，它就亮一点。' }),
  X({ id: 'h_attend', slot: 'helm', tier: 5, name: '全勤', sub: 'PERFECT ATTENDANCE', price: 0, xp: 5300, bonus: { health: 11, shield: 2 }, model: 'h_bascinet', secret: true, daily: 5,
    perk: { id: 'ease', win: 0.05, text: '招架的判定更宽：来剑落下前再多 0.05 秒，按下都算。' },
    palette: { steel: { color: [1.25, 1.22, 1.18], rough: 0.7 }, mail: { color: [1.1, 1.08, 1.02] } },
    desc: '擦得锃亮的尖顶盔。内衬上缝着一排小记号，一天一个，一天不落。' }),
  X({ id: 'w_allnight', slot: 'weapon', tier: 6, name: '爆肝', sub: 'ALL-NIGHTER', price: 0, xp: 7250, bonus: { attack: 42 }, model: 'w_rime', secret: true, daily: 15,
    perk: { id: 'leech', share: 0.06, text: '每一刀造成的伤害，有 6% 回复为你的生命。' },
    palette: { blade_rime: { color: [0.32, 0.62, 0.58], rough: 1.1, wearColor: [0.7, 1, 0.95] }, gem_blue: { hex: '#3fe0c8', emit: 0.8 } }, fx: { trail: [1.2, 2.8, 2.5] },
    desc: '刃上泛着熬夜的青色。用它的人睡得很少，伤却好得很快。' }),
  X({ id: 'h_follow', slot: 'helm', tier: 4, name: '关注不迷路', sub: 'FOLLOW FOR MORE', price: 0, xp: 3100, bonus: { health: 8, magic: 2 }, model: 'h_crown', secret: true, code: 'follow',
    perk: { id: 'calm', text: '慌忙之中紧跟着上一次挥出的招架，也按正常的招架算。手不会乱。' },
    palette: { silver: { color: [0.16, 0.42, 0.95], rough: 0.9 }, gold: { color: [1.25, 1.22, 1.15] } },
    desc: '盔顶立着一只展翅的小鸟。跟着它走的人，不会迷路。' }),
  X({ id: 'r_patron', slot: 'ring', tier: 4, name: '老板大气', sub: 'BIG SPENDER', price: 0, xp: 3100, bonus: { magic: 6 }, spells: [['mend', 3], ['ward', 2]], model: 'r_eclipse', secret: true, code: 'patron',
    perk: { id: 'pressf', xp: 0.25, gold: 0.25, text: '打赢一场拿到的历练和金币都多两成半。' },
    palette: { gem_violet: { hex: '#ffcf4a', emit: 0.9 } },
    desc: '一枚金戒，沉得有点过分。戴着它走进店里，掌柜会先鞠一躬。' }),
];
