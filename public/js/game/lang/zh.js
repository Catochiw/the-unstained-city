// 简体中文 — the language the game was written in. Every string the player reads, by key.
// A value is a string (with {name} places for what is put into it) or a function of those values. The content of the
// game — items, foes, spells — keeps its Chinese in data.js; this table holds the interface, and the strings other files
// say (the b.* and bonus.* keys: the fight's notices, the treasure's, the reasons the save gives).
const CN = '零一二三四五六七八九';
/** 21 → 二十一 */
export const cn = (n) => (n < 10 ? CN[n] : n < 20 ? '十' + (n % 10 ? CN[n % 10] : '') : n < 100 ? CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : '') : String(n));
const ORD = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];
const ord = (n) => ORD[n] || n + 'th';

export const ZH = {
  $name: '简体中文',

  // ── the page: title, loading, the walking hint
  'page.title': '无垢城', 'page.sub': 'THE UNSTAINED CITY', 'page.doc': '无垢城',
  'page.laying': '正在砌石……', 'page.layingPct': '正在砌石 {n}%', 'page.lamps': '正在点灯……', 'page.enter': '点击 · 入城',
  'page.run': '第 {blood} 轮回 · 第 {level} 级 · 继续',
  'page.tip': 'Esc · 菜单与设置　　Tab · 行囊',
  'page.hint': 'W A S D 行走 · 鼠标环顾 · Shift 疾行 · Tab 行囊 · Esc 菜单 · T 巡礼 · M 换天光',
  // (the same three while a game controller is in use: {a} is its confirm button — A, ✕ …)
  'page.enter.pad': '按 {a} · 入城', 'page.tip.pad': '☰ · 菜单与设置　　⧉ · 行囊',
  'page.hint.pad': '左摇杆 行走 · 右摇杆 环顾 · 按下左摇杆 疾行 · ⧉ 行囊 · ☰ 菜单 · 十字键 ↑ 巡礼 · → 换天光',
  'page.failed': '载入失败：{why}',
  'page.file': '需要通过本地服务打开：在 white-city/citadel 下运行 node serve.js，再访问 http://localhost:8790',
  'mood.dusk': '暮金', 'mood.dusk.sub': 'GOLDEN DUSK', 'mood.eclipse': '蚀夜', 'mood.eclipse.sub': 'ECLIPSE',

  // ── the fight's interface
  'hud.pilgrim': '朝圣者', 'hud.pilgrim.sub': 'The Pilgrim',
  'hud.wrath': '怒击', 'hud.magic': '魔力',
  'hud.move': '移动', 'hud.space': '空格', 'hud.leap': '跳跃', 'hud.dodge': '闪避', 'hud.shield': '举盾', 'hud.swing': '挥剑',
  'hud.life': '轮回', 'hud.toSpend': '可分配', 'hud.draught': '药剂', 'hud.shieldBroken': '盾碎',
  'word.great': '完美招架', 'word.parry': '招架', 'word.shieldBreak': '盾碎', 'word.block': '格挡', 'word.dodge': '闪避', 'word.break': '破防', 'word.wrath': '怒击',

  // ── notices the interface raises itself
  'toast.mastered': '已精通 · {name}', 'toast.points': '属性点 +{n}', 'toast.level': '第 {n} 级',
  'toast.toSpend': '有 {n} 点属性可分配', 'toast.toSpend.sub': 'Tab · 行囊 · 属性',
  'toast.bossGear': '得到它身上的装备 · Tab · 行囊',
  'toast.gacha': '抽卡出货 · Tab · 行囊',
  'toast.padOn': '手柄已连接', 'toast.padOff': '手柄已断开',

  // ── the pack
  'pack.title': '行囊', 'pack.title.sub': 'The Pack',
  'leaf.gear': '装备', 'leaf.shop': '商店', 'leaf.stats': '属性', 'leaf.road': '旅程',
  'foot.choose': '选择', 'foot.slot': '换栏', 'foot.confirm': '确认', 'foot.sell': '卖出', 'foot.page': '换页', 'foot.point': '加一点', 'foot.close': '合上',
  'pack.worn': '已装备', 'pack.mastered': '已精通', 'pack.empty': '这一栏还空着。<br>去商店看看。',
  'pack.cap.shop': '商店', 'pack.cap.own': '持有', 'pack.perkMark': '特效',
  'slots.weapon': 'Blades', 'slots.shield': 'Shields', 'slots.helm': 'Helms', 'slots.armor': 'Harness', 'slots.ring': 'Rings',      // (the small line beside the slot's name)
  'detail.total': '合计', 'detail.enchant': '附魔', 'detail.enchant.note': '每一击另加，除非对手免疫', 'kw.cut': '砍中的伤害：破防时你砍中的每一刀（连击收尾也算）；不含怒击、法术、反击和爆血。按这一刀算的追加、灼烧、毒和召唤，会跟着一起变大。', 'kw.crit': '暴击：砍中的刀才会暴击（穿着毕业法袍时攻击法术也会；怒击和反击不会）；每件会暴击的装备各自判定，几件同时暴击，倍率相乘。', 'kw.vuln': '易伤：每层让它受到的一切伤害 +8%（刀、追加、爆血、灼烧、毒、法术、怒击、召唤、反击都算），最多 10 层；四秒没有叠上新的一层，就每 1.2 秒褪去一层。', 'kw.store': '蓄势：存进你下一刀的力量，加在攻击力上，再吃那一刀所有的倍率（怒击也算）；八秒不用就散了。', 'detail.perk': '特效',
  'detail.ward': '抵御', 'detail.ward.note': '格挡时，这一系不会透过盾',
  'detail.mastery': '精通', 'detail.toMaster': '精通所需',
  'detail.buy': '购买', 'detail.equip': '装备', 'detail.isWorn': '已装备', 'detail.sell': '卖出', 'detail.price': '价', 'detail.sellsFor': '可售',
  'detail.fine.mastered': '已精通之物按半价回收。', 'detail.fine.unmastered': '未精通之物只按四分之一价回收；精通之后是半价。',
  'detail.fine.but': '现在可售 {n} 金，但{why}。',
  'note.bought': '购入 · {name}', 'note.equipped': '已装备 · {name}', 'note.worn': '正穿戴着', 'note.sold': '售出 · {name} · +{n} 金', 'note.stat': '{name} +1',
  'spell.heals': '恢复', 'spell.shield': '盾', 'spell.damage': '伤害',

  // ── attributes
  'stats.level': '第 {n} 级', 'stats.top': '已至顶', 'stats.points': '可分配属性点', 'stats.pointsHow': '每升一级 +{a} · 每精通一件装备 +{b}',
  'stats.wins': '得胜', 'stats.falls': '倒下', 'stats.own': '自身', 'stats.gear': '装备', 'stats.total': '合计', 'stats.inFight': '在战斗里',
  'stats.comes.health': '生命上限', 'stats.comes.attack': '每击伤害', 'stats.comes.shield': '可挡冲击', 'stats.comes.magic': '魔力回满', 'stats.sec': '秒',
  'stat.en.health': 'Health', 'stat.en.attack': 'Attack', 'stat.en.shield': 'Shield', 'stat.en.magic': 'Magic',      // (the small line beside the attribute's name)

  // ── the road
  'road.life': ({ n }) => `第${cn(n)}轮回`, 'road.life.sub': ({ n }) => `The ${ord(n)} Life`,
  'road.draughts': '药剂', 'road.draughts.how': 'H · 战斗之外饮用，回满生命',
  'road.cap': '这一轮回的路', 'road.cap.sub': 'The Road', 'road.fallen': '已倒下', 'road.unknown': '· · ·',
  'road.restart': '从头再走这一轮回', 'road.restart.help': '所有对手回到原位，宝箱和钱袋复原，生命回满。等级、装备、金币都留着，轮回数不变。',
  'road.export': '导出存档', 'road.export.help': '把进度存成一个文件（也会复制到剪贴板），换浏览器、换电脑都能接着玩。', 'road.import': '导入存档', 'road.import.help': '从导出的文件读回进度。现在的进度会被替换。', 'road.note.import': '再按一次 Enter：选择存档文件（会替换现在的进度）', 'note.export': '存档文件已下载。', 'note.export.both': '存档文件已下载，也复制到了剪贴板。', 'note.export.clip': '没法下载文件，存档已复制到剪贴板：粘贴到一个文本文件里保存。', 'note.export.fail': '这个页面既不能下载，也不能写剪贴板。', 'note.import.ok': '存档已读回，马上重新载入。', 'note.import.bad': '这不是这个游戏的存档文件。',
  'road.reset': '重置存档', 'road.reset.help': '一切回到最初：等级、装备、金币、药剂、轮回数全部清零。无法撤销。',
  'road.confirm': '确认', 'road.again': '再按一次',
  'road.fine': '进度自动存在这台电脑的浏览器里：等级、装备、金币、药剂、轮回数，以及这一轮回里倒下的对手和开过的宝箱。想换个地方玩，就导出存档。',
  'road.note.reset': '再按一次 Enter：存档将被清空', 'road.note.confirm': '再按一次 Enter 确认',

  // ── the system menu
  'sys.paused': '暂停', 'sys.paused.sub': 'Paused',
  'sys.resume': '继续', 'sys.resume.sub': 'Resume', 'sys.settings': '设置', 'sys.settings.sub': 'Settings', 'sys.keys': '操作说明', 'sys.keys.sub': 'Controls',
  'sys.unstuck': '脱困', 'sys.unstuck.sub': '卡住了？回到最近的歇脚处',
  'b.unstuck': '回到了安全的地方', 'b.unstuck.sub': '最近的歇脚处', 'b.stuck': '好像卡住了？', 'b.stuck.sub': '按 Esc → 脱困',
  'b.resumed': '回到了上次离开的地方', 'b.resumed.sub': '这一轮回，从这里接着走',
  'stats.respec': '洗点', 'stats.respec.confirm': '再点一次：退回全部属性点', 'note.respec.confirm': '再点一次「洗点」，所有分配过的属性点都会退回来', 'note.respec': '退回了 {n} 点，可以重新分配', 'note.respec.none': '还没有分配过属性点',
  'sys.pack': '行囊', 'sys.pack.sub': '装备 · 商店 · 属性', 'sys.road': '旅程与存档', 'sys.road.sub': '重走这一轮回 · 重置存档',
  'sys.notNow': ' · 战斗中不可用', 'sys.foot.resume': '继续', 'sys.foot.back': '返回', 'sys.foot.adjust': '调整',
  'set.volume': '总音量', 'set.sfx': '战斗音效', 'set.ambience': '环境声',
  'set.quality': '画质', 'set.quality.auto': '自动', 'set.quality.low': '低', 'set.quality.mid': '中', 'set.quality.high': '高', 'set.quality.help': '自动：机器吃紧时让出清晰度，保住帧率',
  'set.mood': '天光', 'set.sens': '视角灵敏度', 'set.fov': '视野', 'set.shake': '镜头震动',
  'set.legend': '按键提示', 'set.debug': '帧率与坐标', 'set.shown': '显示', 'set.hidden': '隐藏',
  'set.fullscreen': '全屏', 'set.on': '开', 'set.off': '关', 'set.defaults': '恢复默认设置', 'set.lang': '语言',
  'keys.walk': '行走', 'keys.look': '环顾', 'keys.run': '疾行', 'keys.leap': '跳跃 · 战斗中闪避', 'keys.step': '闪避步',
  'keys.swing': '挥剑 · 招架', 'keys.flick': '战斗中一拨：挥剑 · 招架', 'keys.shield': '举盾', 'keys.wrath': '怒击（槽满）', 'keys.spell': '法术（槽满），再画符文', 'keys.lock': '锁定 / 放开视线',
  'keys.chest': '打开宝箱', 'keys.draught': '饮下药剂（战斗之外）', 'keys.pack': '行囊', 'keys.menu': '菜单 · 暂停', 'keys.mood': '换天光', 'keys.tour': '巡礼',
  'key.mouse': '鼠标', 'key.space': '空格',
  'keys.fine': '直接砍会被架住。迎着来剑的方向挥剑是招架，接下它的招直到它失衡，才砍得动它。没有钢可架的招（门撞、踢、钟鸣、震地）只能闪。',

  // ── after a fight
  'win.title': '得胜', 'win.title.sub': 'Victory', 'win.who': '{name} 已倒下',
  'said.multicrit': ({ n, k }) => `${n === 2 ? '双' : n === 3 ? '三' : n + ' 重'}暴击 ×${k}`, 'win.fight': '战斗所得', 'win.sum': '此战历练', 'win.split': '分作五份，每件装备一份',
  'win.wasted': '已精通', 'win.seal': '精通', 'win.net': '装备所得', 'win.xp': '历练 ',
  'win.points': '属性点', 'win.gold': '金', 'win.go': '继续', 'win.go.points': 'Tab · 在行囊里分配属性点',
  // the daily challenge (daily.js; ui.js), the page for the maker, and what a share says (share.js)
  'daily.enter': '点击 · 开始今日挑战', 'daily.kicker': '每日挑战 · 第 {n} 期', 'daily.rank': '第 {n} 阶', 'daily.rule': '今日规则', 'daily.gear': '今天的装备',
  'daily.vs': '有人用 {time} 打赢了这一关。你呢？', 'daily.done': '今天已通关 · 最好 {time}', 'daily.won': '通关', 'daily.lost': '倒下了', 'daily.timeup': '时间到',
  'daily.try': '第 {n} 次', 'daily.stats': '招架 {p}（完美 {g}）· 闪避 {d} · 格挡 {b} · 挨打 {h}', 'daily.faster': '比朋友快 {s} 秒', 'daily.slower': '比朋友慢 {s} 秒',
  'daily.first': '今日首胜', 'daily.gold': '+{n} 金，放进你自己的行囊', 'daily.item': '新装备：{name}', 'daily.streak': '连续 {n} 天', 'daily.wins': '共通关 {n} 天', 'daily.next': '再通关 {n} 天得下一件装备',
  'daily.share': '分享战报', 'daily.x': '发到 X', 'daily.copy': '复制链接', 'daily.retry': '再来一次', 'daily.leave': '回到城里',
  'daily.copied': '已复制，贴到哪里都行', 'daily.failed': '这里复制不了，换一个按钮试试', 'daily.title.link': '今日挑战：{foe} →',
  'rule.wrath': '满怒开局', 'rule.wrath.help': '每场战斗开始时，怒气全满。', 'rule.mana': '法力充盈', 'rule.mana.help': '每场战斗开始时，魔力全满。',
  'rule.ease': '宽厚', 'rule.ease.help': '招架的判定更宽：来剑落下前再多 0.1 秒，按下都算。', 'rule.leech': '嗜血', 'rule.leech.help': '每一刀造成的伤害，有 10% 回复为你的生命。',
  'rule.broke': '破绽', 'rule.broke.help': '你打出的破防多持续五成的时间。', 'rule.roll': '身轻', 'rule.roll.help': '闪避的无敌时间多 0.12 秒；闪开一招后的第一刀 +50%。',
  'rule.clock': '限时', 'rule.clock.help': '九十秒之内打赢，否则算输。', 'rule.half': '背水', 'rule.half.help': '每次开战时只有一半的生命。',
  'sys.daily': '每日挑战', 'sys.daily.sub': '今天的一场，所有人都一样', 'sys.leave': '回到城里', 'sys.leave.sub': '离开今日挑战，回到你自己的旅程',
  'sys.support': '支持作者', 'sys.support.sub': '分享 · 关注 · 打赏 · 口令',
  'sup.title': '支持作者', 'sup.title.sub': '谢谢你玩到这里', 'sup.share': '分享给朋友', 'sup.share.help': '把游戏的网址发给朋友，点开就能玩',
  'sup.btn.share': '分享', 'sup.btn.copy': '复制链接', 'sup.x': '在 X 上关注', 'sup.x.help': '那里会发口令，可以换装备', 'sup.tip': '打赏 · {name}', 'sup.tip.help': '打赏后会收到一句口令，能换支持者装备', 'sup.open': '打开',
  'sup.code': '口令', 'sup.code.help': '输入口令，领取对应的装备', 'sup.code.ph': '在这里输入', 'sup.code.go': '兑换',
  'sup.code.ok': '已放进行囊：{name}', 'sup.code.daily': '回到城里就能穿上。', 'sup.code.used': '这句口令你已经用过了', 'sup.code.bad': '没有这句口令',
  'share.title': '无垢城', 'share.game': '《无垢城》：打开网页就能玩的第一人称哥特决斗。', 'share.win': '我在《无垢城》第 {n} 轮回打倒了{foe}。', 'win.share': '分享这场胜利',
  'share.daily.head': '《无垢城》每日挑战 #{n} · {date}', 'share.daily.foe': '⚔️ {foe} · 第 {rank} 阶 · {rule}', 'share.daily.won': '✅ {time} · 第 {n} 次', 'share.daily.lost': '❌ 试了 {n} 次，还没打过',
  'share.daily.stats': '招架 {p} · 完美 {g} · 挨打 {h}', 'share.daily.call': '你能更快吗？',
  // the badges at the top left, the page of the daily challenge, the share card (ui.js)
  'badge.daily': '每日挑战', 'badge.daily.todo': '今日：{foe}', 'badge.daily.done': '今日已通关 · {time}', 'badge.support': '支持作者', 'badge.support.sub': '关注 · 打赏 · 口令',
  'dh.today': '今天 · {date} · 第 {n} 期', 'dh.go': '开始今日挑战', 'dh.won': '今天已通关 · 最好 {time} · 试了 {n} 次', 'dh.tried': '今天还没打赢 · 试了 {n} 次', 'dh.none': '今天还没打',
  'dh.rec': '你的记录', 'dh.lg.won': '通关', 'dh.lg.tried': '没打赢', 'dh.lg.none': '没打', 'dh.past': '点一天，可以补打那一天',
  'dh.rewards': '挑战奖励', 'dh.need': '通关 {n} 天可得 · {have} / {n}', 'dh.got': '已获得', 'dh.supp': '支持者装备', 'dh.code.follow': '在 X 上关注作者，用那里发的口令领取', 'dh.code.patron': '打赏作者后，用收到的口令领取',
  'daily.save': '保存图片', 'daily.saved': '图片已保存', 'daily.imgcopied': '图片已复制，可以直接粘贴', 'daily.xhint': '图片已复制：在 X 的输入框里粘贴，就能附上',
  'keys.daily': '每日挑战', 'keys.support': '支持作者',
  'touch.menu': '菜单',
  'touch.hint': '左边拖动行走 · 右边拖动环顾 · 战斗中划动挥剑，迎着来剑的方向划就是招架',
  'touch.g.left': '左半边拖动',
  'touch.d.left': '行走；推到边上就是疾行',
  'touch.g.right': '右半边拖动',
  'touch.d.right': '环顾四周',
  'touch.g.swipe': '战斗中划动',
  'touch.d.swipe': '朝那个方向挥剑；迎着来剑的方向划，就是招架',
  'touch.d.dodge': '朝摇杆推的方向闪开；不推摇杆就往后撤',
  'touch.d.shield': '按住举盾，松开放下',
  'touch.d.gauges': '槽满后点按：怒击立刻出手；魔力点开后划动，画出符文施法',
  'touch.g.prompt': '点下方的提示',
  'touch.d.prompt': '做提示上说的事（打开宝箱等）',
  'page.touch.note': '整座城约 130 MB，建议连 Wi‑Fi',
  'fall.title': '你倒下了', 'fall.sub': ({ n }) => `Fallen · 第 ${n} 轮回`, 'fall.sub.last': ({ n }) => `The ${ord(n)} Life Ends`,
  'fall.p': '{name}还站在原处。', 'fall.p.none': '路还在那里。', 'fall.p.last': '{name}还站在王座前。这一世到此为止。', 'fall.it': '它',
  'fall.again': '再战', 'fall.restart': '从头再走这一轮回', 'fall.next': '下一个轮回',
  'blood.years': ({ n }) => `${cn(n)}年后`, 'blood.title': ({ n }) => `第${cn(n)}轮回`, 'blood.sub': ({ n }) => `The ${ord(n)} Life`,
  'blood.won': '王座不会空着。', 'blood.fell': '又一个朝圣者走上了长桥。',
  'test.inscription': '查看铭文',

  // ── said by other files (duel.js, treasure.js, state.js). Until those files ask for them by key, the interface turns their
  // Chinese into the current language by looking it up here (see `bridge` in lang.js).
  'b.noHand': '腾不出手', 'b.noHand.sub': '药剂只能在战斗之外饮用', 'b.drunk': '饮下药剂', 'b.left': '余 {n}',
  'b.viewLocked': '视线锁定', 'b.viewFree': '自由视线',
  'b.guardHolds': '它的架势打不穿', 'b.guardHolds.sub': '招架、闪避、格挡它的攻击，直到它失衡',
  'b.howToParry': '迎着来剑的方向挥剑，就是招架',
  'b.life': '第 {n} 轮回', 'b.walkedAgain': '从头再走一遍', 'b.saveErased': '存档已重置',
  'b.bars': '{name}拦着去路', 'b.bars.sub': '不倒下它，过不去', 'b.noSuch': '没有这一场',
  'b.open': '打开', 'b.gold': '{n} 金', 'b.chest': '宝箱', 'b.purse': '钱袋', 'b.draught': '药剂', 'b.draught.sub': 'H · 战斗之外饮用 · 持有 {n}', 'b.toPack': 'Tab · 行囊',
  'b.noThing': '没有这件东西', 'b.owned': '已经拥有', 'b.short': '还差 {n} 金', 'b.beingWorn': '正穿戴着', 'b.worthless': '不值钱', 'b.noPoints': '没有可用的点数',
  'bonus.parries': '招架 × {n}', 'bonus.untouched': '毫发无伤', 'bonus.swift': '速胜', 'bonus.shield': '盾未破', 'bonus.finish': '终结 × {n}', 'bonus.wrath': '怒击', 'bonus.spell': '法术', 'bonus.cleanDodge': '完美闪避',
  'well.short': '金币不够', 'well.cost': '一枚要 {n} 金', 'well.say.0': '扑通。', 'well.say.1': '井里没有回音。', 'well.say.2': '水面晃了一下。', 'well.say.3': '好像有什么在下面动。', 'well.pity': '保底还差 {n} 枚',
  'token.fleet': '舰长的佩刀 · {n} / {of}', 'token.fleet.sub': '刀一离开石头就化成了海水。还有别的舰长在等。', 'token.fleet.done': '最后一把也化成了水——沉没的舰队回应了你',
  'found.item': '得到 · {name}', 'found.item.sub': 'Tab · 行囊 · 这是藏起来的东西，哪里都买不到',
  'combo.toll': '钟鸣', 'combo.wrath': '怒击',
};
