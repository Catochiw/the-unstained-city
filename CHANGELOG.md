# 更新记录 · Changelog

版本号写成「主版本.次版本.修订号」（[语义化版本](https://semver.org/lang/zh-CN/)）：只修 bug 加修订号（0.1.0 → 0.1.1），
加了内容加次版本号（0.1.x → 0.2.0）；1.0.0 留给「完整版」。还在 0.x 的时候，表示游戏仍在开发，规则和存档格式都可能再变。

Versions read MAJOR.MINOR.PATCH ([Semantic Versioning](https://semver.org/)): a fix bumps the patch, new content the minor;
1.0.0 is kept for the finished game. While it is 0.x, the rules and the save format may still change.

## [0.2.2] — 2026-12-03 · 存档跟着搬家 · Your save comes along

**中文**
- **旧地址的存档自动搬到 unstained.io**：存档是跟着网址和浏览器存的。以前打开 www.unstained.io 会直接跳到 unstained.io，存档却留在原地，
  所以在 www 或 the-unstained-city.pages.dev 上玩过的人，到了新地址又从第一级打起。现在从这两个旧地址打开，存档随跳转一起带过去；
  两边都有存档时保留进度更高的那份（先比等级，再比轮回、胜场、经验），每日挑战的记录和兑换过的口令两边合并。
  只接受从这两个地址带来的存档，别处的链接塞不进来。pages.dev 上没有存档的话，照常在原地玩。
- 存档在别的设备上，或者想换一台机器接着玩：Esc →「旅程与存档」→「导出存档」，到另一边选「导入存档」。

**English**
- **A save on an old address now comes along to unstained.io**: a save lives with its address and its browser, so opening www.unstained.io sent you on to unstained.io but left the save behind — anyone who had played on www or on the-unstained-city.pages.dev started over at level one.
  Now opening either old address carries the save with you; when both places have one, the further is kept (level, then run, then victories, then experience) and the daily records and redeemed words of both are merged.
  Only a save carried from those two addresses is taken: a link from anywhere else cannot slip one in. With no save on the Pages address, it plays on there as before.
- For another device or another machine: Esc → The Road and the Save → Export the save, then Import a save on the other side.

## [0.2.1] — 2026-12-02 · 对峙与手机修正 · The duelling pace, and phone fixes

**中文**
- **对峙步法**：战斗中走路只有平时的 40%，不能疾行；躲刀要靠招架、格挡和闪避。1.6 秒内第三次闪避要多等一会儿（冷却 0.9 秒）。
- **怪会追**：蓄力时你退出它的攻击范围，它会跟上来；出手后你再往后退，它会继续往前冲，最多比招式本身多追约一步半；
  一直被拉开、所有招式都够不着超过两秒，它会冲上来直接出招。它追得远了，招架的判定也跟着放宽。
- **闪避的声音和镜头反馈**：以前一直没有触发，现在有了。
- **手机**：页面不再被拖动、回弹或缩放（只有背包、菜单里的列表能滑）；背包和各个菜单按浏览器实际看得到的区域排版，
  不会被工具栏挡住，也会避开刘海和底部横条；竖着拿、屏幕又矮时，列表更长。
- **手机更流畅**：不再用 4 倍抗锯齿，环境光遮蔽隔一帧算一次，泛光少两层；自动画质最多可以降到原来的约 40%，实在跟不上时稳定在每秒 30 帧。

**English**
- **A duelling pace**: in a fight you walk at 40% of your usual speed and cannot run; blows are met with a parry, a block or a quick step. A third quick step within 1.6 s waits longer (0.9 s).
- **Foes follow**: gathering a blow, a foe keeps you within its reach; striking, it comes after you if you back away (up to about a stride and a half beyond the blow's own lunge);
  kept out of reach of everything it has for more than two seconds, it rushes in swinging. The parry window reaches as far as it follows.
- **The quick step's sound and jolt**: they never played before; now they do.
- **Phones**: the page no longer drags, bounces or zooms (only the lists in the pack and the menus scroll); the pack and the menus fit what the browser actually shows, clear of its toolbars, the notch and the home bar; upright on a short screen the list is longer.
- **Smoother on phones**: no 4× multisampling, ambient occlusion every other frame, a shorter bloom; 'auto' may go down to about 40% of the pixels and, if even that is too much, holds a steady 30 frames a second.

## [0.2.0] — 2026-12-02 · 每日挑战、手机版与分享 · Daily challenge, phones and sharing

**中文**
- **每日挑战**：每天一场，所有人都一样。日期决定对手、它的阶数、你固定穿的五件装备和点数，以及一条「今日规则」（八种：满怒开局、法力充盈、宽厚、嗜血、破绽、身轻、限时、背水）。
  一周里越往后越难：周一 2 阶，周日 6 阶；装备按对手配好，大约三十刀打倒它、挨七八下才倒。不需要服务器，链接里带着日期，发出去对方打的就是同一关。
  挑战时你自己的存档放在一边不动；每天第一次通关，给你自己的行囊加金币（按你现在的轮回算），通关满 1、5、15 天各得一件只在这里给的装备（打卡、全勤、爆肝）。
- **一键分享**：结算画面一个按钮把战报发出去：一行行文字加一排彩色方块（金：完美招架，绿：招架，蓝：闪避，白：格挡，红：挨打），附上带你用时的链接；朋友打开会看到「有人用 1:42 打赢了这一关。你呢？」。
  也可以直接发到 X，或只复制链接。打倒王或隐藏首领时，结算里也能分享这场胜利。
- **试炼场**：每日挑战在一个专门的场地里打，不在主线的路上：城塞西边海里一座孤立的岩柱，顶上是一圈哥特尖拱回廊、八尊冠军骑士像、火盆和旗帜，地面是沙特尔式的十一圈迷宫，对手站在中心的白色玫瑰上；西面的「日门」正对夕阳（蚀夜里是黑日），敞开的一面对着王座厅。
  从望海台能远远看见它，但走不过去。只有每日挑战的链接会先下载它，主线的首次下载不变。
- **战报图片**：结算画面的主角是一张自动生成的分享图（1200×675）：这一场里对手站定时的一帧（不带你自己的剑），配上金色细框、对手、阶数、今日规则、用时和一排菱形战报。
  手机上可以直接分享图片；电脑上一键复制图片、保存图片，发到 X 时图片已在剪贴板，粘贴就能附上。
- **支持作者**（Esc 菜单，或按 `P`）：分享游戏、在 X 上关注、打赏，以及输入口令领装备（关注不迷路、老板大气）。口令只以摘要存在代码里。
- **入口**：走路时画面左上角两个标记——「每日挑战」（按 `C`，显示今天的对手，没打完时有个小金点）和「支持作者」（按 `P`）；标题画面下方「今日挑战」。
- **每日挑战页**（`C`）：今天的一场（对手、规则、五件装备、开始按钮）、最近四周哪天通关 / 没打赢 / 没打（点哪天就补打哪天），以及五件特殊装备拿到了没有、还差几天、怎么领。
- **手机和平板**：可以玩了，横着竖着拿都行。左边按住拖动是摇杆（推到边上就是疾行），右边拖动环顾；战斗中在右边划一下就是挥剑，迎着来剑的方向划就是招架；点「魔力」后划动画出符文。
  右下角是闪避（朝摇杆的方向，不推摇杆就后撤）、举盾（按住）、怒击、魔力，右边还有行囊和菜单；眼前能做的事（开宝箱等）点屏幕下方的提示。手机上默认画质更省；行囊、商店、属性、结算在手机上换成紧凑的排版。
- **键盘就能选**：每日挑战页、结算页、支持作者页和胜利后的分享，都能用方向键或 WASD 移动、Enter 确定；手柄的十字键同样可以。
- **新网址 [unstained.io](https://unstained.io/)**：分享出去的链接和链接预览图都指向它。
- 支持作者页接上了 [Ko-fi](https://ko-fi.com/xotox01) 打赏。
- 十种语言都加上了新文字。

**English**
- **Daily challenge**: one fight a day, the same for everyone. The date decides the foe, its rank, the five pieces and points you fight with, and a rule of the day (eight of them). Harder towards the end of the week (rank 2 on Monday, 6 on Sunday); the gear is fitted to the foe. No server: the link carries the day. Your own save is set aside while you play; a day's first win adds gold to your own pack, and 1, 5 and 15 days won each give a piece found nowhere else.
- **One-click sharing**: the result goes out as a few lines and a row of coloured squares (gold: perfect parry, green: parry, blue: dodge, white: block, red: struck), with a link that carries your time for a friend to beat. Or post it straight to X, or copy the link. Victories over the king or a hidden foe can be shared too.
- **The Proving Ground**: the daily challenge is fought in a place of its own, off the road — a sea stack west of the citadel crowned by a ring of pointed Gothic arches, eight champions on shafts, braziers and banners, over an eleven-circuit Chartres labyrinth; the west arch is a sun gate, the open side faces the throne hall. Seen from the parvis, never reached on foot. Only a daily link downloads it first; the story's first download is unchanged.
- **A share image**: the result screen is led by a generated card (1200×675): a frame of the fight with the foe on guard, a gold hairline frame, the foe, rank, rule, time and a row of lozenges. Share the image on phones; copy or save it on a computer — it is on the clipboard when the X post opens, so pasting attaches it.
- **Support the maker** (Esc menu, or `P`): share the game, follow on X, tip, and type a word to receive a piece.
- **Entry points**: two badges at the top left while walking — Daily Challenge (`C`, with today's foe and a small gold dot until it is won) and Support the Maker (`P`); a link under the title.
- **The daily page** (`C`): today's fight with a start button, the last four weeks (won / tried / missed — pick a day to play it again), and the five special pieces: which you have, how many days are left, how to get the rest.
- **Phones and tablets**: playable now, held either way. Drag on the left for a stick (push it to the rim to run), drag on the right to look; in a fight a swipe on the right is a cut, and a swipe against an incoming blow parries it; tap Magic, then swipe the rune.
  Bottom right: dodge (the way the stick leans, else back), shield (hold), wrath, magic; on the right edge the pack and the menu; tap a prompt to do what it says (open a chest…). Lighter graphics by default on phones, and compact layouts for the pack, the shop, the attributes and the tally.
- **Choose with the keys**: the daily page, a try's result, Support the Maker and the victory share move with the arrows or WASD and take Enter; a gamepad's d-pad works too.
- **A new address, [unstained.io](https://unstained.io/)**: shared links and link previews point there.
- [Ko-fi](https://ko-fi.com/xotox01) on the Support the Maker page.
- New text in all ten languages.

## [0.1.0] — 2026-12-02 · 第一个公开版本 · First public release

**中文**
- 从望城崖到王座厅的一整条路：八场决斗、一个完整的「轮回」。打倒王或被王打倒都进入下一个轮回，等级、装备、金币保留；路上的对手随轮回变强，还会学会新的连招。
- 决斗：招架、格挡、闪避、看不见的破击条、怒击、八道符文法术；每个对手有自己的模型、架势、套路和破防时的样子。
- 280 件装备，很多带独有特效；暴击各自判定、相乘，易伤与蓄势让特效之间能联动。精通装备给属性点，可以洗点。
- 藏起来的东西：十件隐藏装备、宝箱、钱袋，还有几个不拦路的对手。
- 两种天光（暮金、蚀夜），十种语言，手柄，存档导出 / 导入。
- 打开网页就能玩：第一次约下载 25 MB 就进标题画面，其余边玩边加载；再次打开只要几秒。

**English**
- The whole road from the headland to the throne hall: eight duels and a full *run*. Beat the king or fall to him and a new run begins, keeping your level, gear and gold; the foes on the road grow stronger each run and learn new combos.
- Duels: parry, block, dodge, a hidden break meter, the wrath strike and eight rune spells; every foe has its own model, stances, patterns and way of breaking.
- 280 pieces of gear, many with an effect of their own; crits roll separately and multiply, and vulnerability and stored force let effects work together. Mastering gear gives attribute points, which can be reassigned.
- Hidden things: ten hidden pieces of gear, chests, purses, and a few foes who never block the road.
- Two lights (golden dusk, eclipse), ten languages, gamepad support, save export / import.
- Open the page and play: about 25 MB before the title screen, the rest streams in while you play; later visits start in seconds.

### 已知问题 · Known issues
- 只在电脑版 Chrome 上完整测过；Firefox、Safari 应该能玩，还没完整测。· Fully tested in desktop Chrome only.
- 手机、平板不能玩。· No phones or tablets yet.
- 手柄只在模拟手柄上测过，拨动力度和视角速度可能还要调。· The gamepad has only been tested with a simulated one.
- 后加的几个对手和新装备还没经过大量实战，数值可能不平衡。· Later foes and gear have seen little real play; balance may be off.
- 声音全部是合成的。· All sound is synthesized.

## 0.1.0 之前的开发记录

第一个公开版本以前、按批次记下的改动，原样保留。

### 第一批：十四件带特效的装备

除了按阶排列的基础装备，商店里还有十四件各带一个独有特效的装备（列表里名字旁有一枚金色小菱形，详情里有"特效"一行）。
它们共用现有的模型，各有自己的材质配色，剑还有自己的剑光颜色。其中一些以当下的流行语为名，效果是认真的。

| 装备 | 栏位 | 特效 |
|---|---|---|
| 拉完了 | 武器 | 伤害垫底，但每次命中怒气涨三倍 |
| 芭比Q了 | 武器（火） | 命中后对手灼烧三秒，每秒再受攻击力两成 |
| 破防了 | 武器（蚀影） | 打出的破防多持续三成 |
| 鸣钟 | 武器（圣光） | 每第五击钟鸣：一圈钟波，追加一次等同攻击力的伤害 |
| 夯爆了 | 武器 | 连击最后一击倍率 +0.75，落下时地面震动 |
| 硬控 | 盾 | 完美招架时破击条多涨五成；这样打出的破防多定住 0.6 秒 |
| 日冕盾 | 盾（抵御圣光） | 每次格挡成功，对手受到护盾值两倍的伤害 |
| 遥遥领先 | 头盔 | 每场战斗开始时怒气至少四成 |
| 活人感 | 头盔 | 每场一次，致命一击只把你打到剩 1 点生命，片刻无敌 |
| 牛马甲 | 铠甲 | 战斗所得金币 +30%，历练 +15% |
| 碾压 | 铠甲 | 对等级不高于你的对手，伤害 +25% |
| 已老实 | 戒指 | 挨打后五秒内受到的伤害减四成 |
| 爱你老己 | 戒指 | 战斗中四秒不挥剑也没挨打，就缓缓回血 |
| 松弛感 | 戒指 | 招架判定多 0.08 秒 |

### 第二批：玩家的军械库（38 件）

名字是玩家圈、魂系和 AI 圈的梗（中外都有），效果照着名字来。每件都有中英两种说明（`en`），`sub` 就是它的英文名。
带 🔒 的不在商店里卖，要在城里找（见下一节）。部分武器和盾有自己的模型（`shape`，由 `gen/actors/gear.js` 导出）；模型没到位时用现有造型加配色顶替。

| 装备 | 英文名 | 栏位 | 效果 |
|---|---|---|---|
| 菜就多练 🔒 | GIT GUD | 武器 | 没挨打期间每招架一次伤害 +8%（最多 +160%），挨打清零 |
| 滚键盘 | BUTTON MASHER | 武器 | 收招快三成 |
| 四百六 | PING 460 | 武器 | 伤害先到一半，0.46 秒后剩下的追上来（合计 145%） |
| 别贪刀 | DON'T GET GREEDY | 武器 | 每次破防前三刀 +40%，第五刀起只剩一半 |
| 随机鹦鹉 | STOCHASTIC PARROT | 武器 | 每击 35% 机会复读一次（60%） |
| 削弱之棒 🔒 | THE NERF BAT | 武器 | 每命中一次，对手本场伤害 -3%（最多 -45%） |
| 打得不错 | GG EZ | 武器 | 45 秒内打完，金币翻倍 |
| 快慢刀 | THE DELAYED SWING | 武器 | 每次破防的第三刀 ×2.2 |
| 回光返照 🔒 | LAST BREATH | 武器 | 生命低于三成：伤害 +60%，命中回血 |
| 逃课 🔒 | CHEESE | 武器 | 怒气快五成，怒击伤害翻倍 |
| 幻觉 🔒 | HALLUCINATION | 武器 | 25% ×2.5，12% 伤害为 0 |
| 大的要来了 🔒 | THE BIG ONE | 武器 | 离上次命中越久越重，五秒蓄满 ×3 |
| 氪金 | PAY TO WIN | 武器 | 价 6,480；每 100 金伤害 +1%（最多 +150%） |
| 屠龙宝刀 🔒 | ONE HIT 999 | 武器 | 每场战斗第一刀 ×9.99 |
| 技术问题 | SKILL ISSUE | 盾 | 招架多涨六成破击条；盾只有巴掌大 |
| 轮椅 🔒 | THE WHEELCHAIR | 盾 | 对手每套的第一招自动格挡 |
| 你说得完全正确 | YOU'RE ABSOLUTELY RIGHT | 盾 | 挨打后下一次格挡不耗耐久，并反弹五成 |
| 服务器繁忙 | SERVER BUSY | 盾 | 对手每招 12% 机会"超时"，根本没到 |
| 捡垃圾 | LOOT GOBLIN | 头盔 | 钱袋翻倍，宝箱 +40% |
| 初见杀 | FIRST-TRY KILLER | 头盔 | 每场第一下本该打中你的攻击不算 |
| 奶黄龙盔 | THE CUSTARD DRAKE | 头盔 | 受到的伤害 -12% |
| 读指令 | INPUT READER | 头盔 | 完美招架的时机宽六成 |
| 上下文窗口 | CONTEXT WINDOW | 头盔 | 连击不会因为它恢复架势而被忘掉 |
| 深度思考 | DEEP THOUGHT | 头盔 | 来剑在半空时，时间慢 14% |
| 白嫖 | FREELOADER | 铠甲 | 价 0；喝药 25% 不消耗 |
| 挂机 | AFK | 铠甲 | 站定 1.5 秒后受伤减半 |
| 翻滚 | PANIC ROLL | 铠甲 | 闪避无敌多 0.12 秒；闪后第一刀 +50% |
| 玻璃大炮 | GLASS CANNON | 铠甲 | 伤害 +40%，受伤 +40% |
| 安全对齐 | SAFELY ALIGNED | 铠甲 | 受伤 -25%，伤害 -10% |
| 受苦 | THE SUFFERING | 铠甲 | 生命越低伤害越高（最多 +80%） |
| 肝帝 | THE GRINDER | 戒指 | 历练 +30% |
| 回形针 | PAPERCLIP MAXIMIZER | 戒指 | 每击伤害的 25% 变金币 |
| 篝火 | THE BONFIRE | 戒指 | 战斗外站定三秒回血 |
| 无伤 | NO-HIT RUN | 戒指 | 无伤获胜：历练和金币 +60% |
| 提示词 | THE PROMPT | 戒指 | 法术 +40%，魔力回得快四成 |
| 读档 | SAVE SCUM | 戒指 | 每场一次：把你打到半血以下的那一击作废 |
| 欧皇 🔒 | BLESSED BY RNG | 戒指 | 每击 20% 翻倍；宝箱钱袋 +50% |
| 赞美太阳 🔒 | PRAISE THE SUN | 戒指 | 完美招架回血 4%；圣光法术 +50% |

（"奶黄龙盔"是对那条黄色小龙的致意——没有用它的名字和形象，那是别人的角色。）

### 第三批：高阶军械库（51 件，大多是 6–9 阶）

在原来最高 5 阶（13,500 金）之上加了 6–9 阶：6 阶约两万，7 阶五六万，8 阶十几万，9 阶三十万到近六十万——
要攒好几个轮回的钱，和《无尽之剑》里攒那把剑的节奏一样。高阶武器的剑身会发光、有自己颜色的剑光，握在手里时会飘出火星、霜屑或电花。

| 阶 | 武器 | 效果 |
|---|---|---|
| 9 | **无垢之刃** THE UNSTAINED BLADE（588,000） | 完美招架直接破防，不论破击条；每击另带圣光 |
| 9 | **黑日** BLACK SUN（420,000） | 每次破防黑日爆发：三倍伤害并回血一成 |
| 9 | **钟王** KING OF BELLS（360,000） | 每一击都是钟鸣，追加五成伤害 |
| 9 | **AGI 明年就来** AGI NEXT YEAR（299,999） | 攻击力只有 1，但每过一个轮回 +30 |
| 8 | 永远的神 G.O.A.T. / 渎神 BLASPHEMY / 晨星 MORNING STAR / 千刃 THOUSAND EDGES / 额度用完 RATE LIMITED | 全属性 + 开局满怒 / 对首领 +60% 起 / 怒击后坠星 / 每刀递增 15% / 攻击极高但二十刀后要冷却 |
| 7 | 葬钟 / 白昼 / 风暴之眼 / 版本答案 / 二周目 / 作为一个语言模型 | 斩杀 / 破防放晨光 / 完美招架引雷 / +50%、赢十场后被削 / 每轮回 +8% / 拒绝第一记致命一击 |
| 6 | 霜心 / 余晖 / 雷鸣 / 蚀骨 / 犹豫就会败北 / 六六六 / 二阶段 / 温度二 / 你死了 | 减速 / 吸血 / 追加雷击 / 叠毒 / 破防后第一刀 ×2.5 / 第六刀 ×6.66 / 半血后伤害翻倍 / 伤害 0.2–2.4 倍随机 / 每倒下一次 +8% |
| 成长 | 开局一把刀（98 金）/ 蒸馏 | 每打倒一个对手攻击 +1，无上限 / 攻击力 = 你最强武器的 85% |

| 栏位 | 装备 |
|---|---|
| 盾 | 不朽（永不碎）、正午之盾（格挡反伤三倍护盾值）、永夜（格挡也能破防）、绝对防御、圣徒之泪（格挡回血）、钟楼之门（格挡不被击退）、放风筝（闪避推迟它出招） |
| 头盔 | 无垢王冠（开局满血满怒）、六边形战士、守夜人（蚀夜 +25%）、黄昏守望（暮金 -20% 受伤）、背板、鸦首、幻影墙（隐藏物更显眼） |
| 铠甲 | 毕业装备（受伤 -20%、伤害 +20%）、圣骑之铠（持续回血）、龙鳞（元素免疫）、卷王（连胜叠伤害）、时装魂（金币历练 +50%）、胖滚 |
| 戒指 | 无垢之戒（法术 ×2）、哈基米（每轮回九次免死）、抽卡（打赢有几率白送装备，20 场保底）、前方有宝箱（宝箱金币三倍，但会咬人）、致以敬意 |

### 第四批：致敬军械库（91 件，5–10 阶）

向很多游戏的玩法、很多民族的传说兵器致敬——**只借玩法和故事，不借别家作品的名字、角色和造型**。新增第 10 阶（约一百一十万到一百六十万金），
轮回往上怪变强了，装备也跟得上。数据在 `items-homage.js`，效果在 `builds.js`。

装备的效果分三种：`perk` 是一件装备独有的；`aff`（暴击倍率加成、出血、爆血、汲魔、气刃、华丽度、增伤、减伤、回血……）**会在几件之间相加**；
`crits: [机会, 倍率]` 是这件装备自己的一个暴击来源（见第六批）。下表按玩法列出致敬的东西——这只是给人看的目录，游戏里不写流派。

| 玩法 | 代表装备 | 说明 |
|---|---|---|
| 暴击 | 会心一击、鹰眼、影袍、欧皇之戒、白虎、**包的**（10 阶，每第五刀必暴） | 每件各自判定，同时暴击的倍率相乘（第六批） |
| 出血 | 放血锯、黑曜石棍、克力士、血债、血月 | 每刀积累出血，满了一次性掉最大生命的 8%（首领出血慢三成）；血债爆血回血 |
| 招架 | 蓝光剑（完美招架：这一招一半反射、一半蓄进下一刀）、强迫症、荷鲁斯之眼、格局打开、紧箍、正宗（完美招架攒怒气）、**时停**（10 阶） | 完美招架越准越赚 |
| 闪避 | 子弹时间（及时闪避让它慢到三成）、见切（闪开突刺当场破防）、危（闪开红招破击条 ×2.5）、圣甲虫、风火轮、草薙（闪避放风刃）、冥府之盔 | 躲开就是进攻 |
| 格挡 | 格挡反击（格挡后下一刀砸穿架势）、照妖镜（叠两层易伤、照回四分之一）、战轮（每三次格挡飞轮打断它）、**神盾**（三成几率石化）、金钟罩 | 举盾也是进攻 |
| 气刃 | 气刃、练气 | 砍中攒气，满了刀光变红、伤害提升，被打中清零 |
| 华丽 | 泰裤辣、出片 | 招架、闪避、换方向砍抬评价 D→SSS（还行 / 有点东西 / 牛 / 太强了 / 泰裤辣 / 天秀 / 封神），每级加伤；挨打清零 |
| 满血 | 满血剑气、光之剑、满血复活 | 生命全满时每一刀放剑气，砍在架势上也放 |
| 怒气 | 红光剑、乾坤圈、余震（怒击后余震）、莫邪之簪、**王者之剑**、**雷神之锤**（40 级以下举不起来） | 怒击越打越频、越打越重 |
| 法术 | 紫光剑（施法后三刀带元素）、汲魂、法力护盾 | 砍中回魔，魔力替你挨打 |
| 狂战 | 霸体（挨打不硬直）、狂战士熊皮（越挨打越疼）、极限、村正（吸血，但一次破防一刀没砍中就被它喝血） | 用血换伤害 |
| 召唤 | 摇人（每四秒一个别的轮回的你出来砍一刀）、多智能体（三个影子） | 无视架势的持续伤害 |
| 双剑 / 四象 | 干将 + 莫邪之簪（凑齐：+40% 伤害、吸血）；青龙、白虎、朱雀、玄武（**找到的，不卖**） | 套装：两件、四件各有加成 |
| 其他 | 鱼肠（每场第一刀 ×4）、格拉墨（每次破防第一刀 ×2）、提尔锋（每轮回三次 ×3，代价是受伤 +15%）、青龙偃月（本轮回每杀一个 +8%）、湛卢（打比你强的 +40%）、童子切（打隐藏 Boss +60%）、如意金箍棒（够得远，每第四刀变大）、牛首锤（压制：砍中延长破防）、撕裂、效果拔群、爆头、混合专家、乌鲁米、哈耳珀 / 克赫帕什（钩过架势）、秘籍（↑↑↓↓←→←→）、补刀、系统提示词、过拟合、思维链、轮回之冠、大力出奇迹、三宝磨、圣杯、安卡、冈格尼尔之誓、定身、金羊毛、王者之鞘、阿喀琉斯之铠、涅墨亚狮皮、退退退 | |

光剑有五把（蓝、红、绿、紫、白），剑身是光，各有各的效果。七个新模型（`gen/actors/arms3.js`）：光剑、太刀（正宗、村正、草薙、童子切、气刃）、中国剑（干将、湛卢、青龙，剑上嵌北斗七星）、克赫帕什 / 哈耳珀、战锤（雷神之锤、牛首锤，锤面刻结纹和卢恩字母）、如意金箍棒、蛇发女妖头的圆盾（神盾）。

### 第五批：补全与旧装备特效（33 件新装备）

- **旧的 27 件基础装备都加了小特效**（初始装备也有）。
- **重复的特效改掉了**：初王之冠（原来和「活人感」一模一样）现在是"倒下后回到四成生命并当场破防"；乾坤圈（原来和「机制是什么」几乎一样）现在是怒击时圈飞出去追加伤害并延长破防；
  鱼肠（原来和「屠龙宝刀」一样是首刀倍率）现在是每次破防的第一刀必定暴击；风暴之眼和钟铜音叉的完美招架效果能叠加。
- **33 件新装备**（`items-builds.js`），比如鹰隼之盾（完美招架后下一刀必暴）、棘刺圆盾（格挡积累出血）、召灵之盾（格挡时影子替你还手）、刺客之衣（及时闪避后下一刀必暴，10 阶）、
  无相之盾（完美招架或及时闪避把这一招六成还回去，10 阶）、大法师之冠、残影之冠、奥术之刃、天眼之戒（连击收尾必暴，10 阶）。
- 这一批原本还有「流派共鸣」（同流派穿几件给加成、三件起按最大生命百分比伤害），第六批整个撤掉了，原因见下。

### 第六批：伤害结构重做——装备之间的联动，不写流派

**为什么重做**：怪的生命每升一级轮回 ×1.42，伤害只 ×1.28；按攻击力算的效果追不上，只有按百分比掉血的出血一直有效。流派共鸣给每个流派都补了百分比伤害，
等于把所有流派都变成了出血，还让人先认流派再配装，四象、双剑这种套装也显不出特别。所以撤掉共鸣和所有流派标签（`tags.js` 删了，详情里的「流派」行、属性页的共鸣表、
物品文字里的「（暴击流）」全部去掉），改成**装备效果之间互相放大**：

1. **暴击各自判定、同时触发就相乘**。会暴击的装备各带自己的 `crits: [机会, 倍率]`：会心一击 15% ×2、包的 25% ×2.5（每第五刀必暴）、影袍 12% ×2.4、欧皇 25% ×1.3……
   同一刀里 ×1.5 和 ×2.5 一起触发就是 ×3.75，三件一起是三重暴击。必暴的：完美招架后（鹰隼之盾）、及时闪避后（刺客之衣 ×3）、连击收尾（天眼之戒）、破防第一刀（鱼肠 ×3）、
   带蓄势的一刀（睚眦）。欧皇之戒、鹰隼之盾、刺客之衣、天眼之戒的 `critDmg` 加在**每一种**暴击倍率上。
2. **易伤**：叠在对手身上，每层让它受到的**一切**伤害 +8%（刀、追加、灼烧、毒、法术、召唤、反击、怒击都算），最多 10 层，几秒不续就一层层褪。
   来源分散在各种玩法里：暴击（鹰眼、收割者）、破防（破防了 3 层）、完美招架（铸钟匠的音叉 2 层、弱点特效 2 层）、及时闪避（弱点特效）、格挡（照妖镜 2 层）、
   挨打（蚀日骑士甲 2 层）、爆血（血月 3 层）、子弹时间里的每一刀、克制元素的每一刀（效果拔群）、钟鸣（钟王每两声一层）、影子（多智能体每一击）、余震（3 层）。
   破甲之戒：每层 12%、最多 15 层。黑日破防时按层数加伤；收割者每层易伤让所有暴击倍率 +0.15。
3. **蓄势**：把敌人这一招的伤害存进你的下一刀，加在攻击力上再吃那一刀**所有**倍率（暴击、易伤、连击都算；怒击也能带）。来源：蓝光剑（完美招架一半）、草薙（闪避四成）、
   盾剑（格挡一半，再 ×1.3）、怒火之铠（挨打一半）、睚眦（挨打全部，且那一刀必暴）。王者之剑让怒击带的蓄势翻倍。敌人越强，蓄得越多——这是唯一跟着怪的伤害一起长的东西。
4. **追加伤害按"这一刀"算**：雷鸣、钟王、无垢之刃、晨星、鸣钟、乌鲁米、混合专家、满血剑气、光之剑、紫光剑、奥术之刃、唤灵剑、残影之冠、灼烧、蚀毒（取喂它的最重一击）——
   这一刀暴击了，追加的也跟着大。召唤（摇人、多智能体、沉没舰队、万灵之袍、召灵之盾）按**你上一刀**的伤害算；破防时的白昼、黑日也是。
5. **反击按敌人这一招算**：风暴之眼、铸钟匠的音叉、海火之灯（连续完美招架越来越重）、无相之盾、守望者之甲、正午之盾、照妖镜、三棱镜之盾、战轮、蚀轮和壁垒之戒的盾缘还击、尖顶盔的闪避还击，日冕盾让它按这一招烧三秒。
6. 怒击相关的（风暴之冠、乾坤圈、王者之剑、雷神之锤、余震、军团之戒）都按**那一击**的伤害算。

**只剩出血按最大生命百分比**（它的特点就是这个），加上一个彩蛋：秘籍 ↑↑↓↓←→←→。

**新装备 5 件**（`items-builds.js` 末尾）：收割者（9 阶刀，暴击叠易伤、每层易伤让所有暴击更狠）、睚眦（8 阶剑，挨打的伤害全蓄进下一刀，那一刀必暴；龙生九子，睚眦刻在刀柄上）、
弱点特效（8 阶盔，完美招架或及时闪避叠两层易伤，有易伤时所有暴击机会 ×1.5）、破甲之戒（8 阶，易伤每层 12%、上限 15 层）、红桶（7 阶戒，暴击时把灼烧和毒剩下的伤害一次引爆 ×3）。

物品详情里，凡是写到暴击、易伤、蓄势的，下面会多一行小字讲清这条规则（不是流派，是规则）。

**策划自己知道、游戏里不说的强搭配**（离线模拟：20 级轮回守卫，11.7 万生命、一招 4356，同样的属性点）：

| 搭配 | 击倒用时 | 主要伤害 |
|---|---|---|
| 睚眦 + 鹰隼之盾 + 鹰眼 + 刺客之衣 + 天眼之戒（挨打换必暴的蓄势刀） | 约 11 秒 | 带蓄势的刀 96% |
| 出血（放血锯、棘刺圆盾、血猎面具、血祭之铠、血月） | 约 13 秒 | 爆血 98% |
| 蓝光剑 + 鹰隼之盾 + 弱点特效 + 刺客之衣 + 破甲之戒 | 约 17 秒 | 蓄势刀、反射 |
| 蓝光剑 + 无相之盾 + 弱点特效 + 守望者之甲 + 海火之灯（纯招架） | 约 17 秒 | 海火、无相、反射 |
| 草薙 + 无相之盾 + 弱点特效 + 刺客之衣 + 风火轮（闪避） | 约 18 秒 | 风刃的蓄势、无相 |
| 包的 + 鹰隼之盾 + 多智能体 + 刺客之衣 + 天眼之戒（影子叠易伤） | 约 21 秒 | 暴击刀、影子 |
| 纯暴击五件 | 约 23 秒 | 暴击刀 |
| 盾剑 + 照妖镜 + 鹰眼 + 蚀日骑士甲 + 壁垒之戒（格挡） | 约 24 秒 | 蓄势刀、盾缘、照妖镜 |
| 纯召唤五件 / 红桶五件 / 怒击五件 | 80–130 秒 | 没有伤害引擎，单独穿不行，要配上面那些 |

轮回再往上（26 级）：出血约 13 秒，睚眦暴击约 16 秒，招架、闪避约 30 秒，格挡约 46 秒；只靠攻击力的纯暴击会落到两分多钟——指数涨的血量下，跟得上的只有百分比和"借敌人的力"。
模拟脚本是一次性的（不在项目里），数值都在 `builds.js` 和各件装备的 `perk` 上。

### 第七批：描述全部对准代码，毕业法袍

**每件装备的描述都和代码逐条核对过**（280 件，加上属性说明、法术说明和规则小字），改了 100 多条：
- 统一了用词：「**砍中的伤害**」= 破防时砍中的每一刀（连击收尾也算），不含怒击、法术、反击和爆血；按这一刀算的追加、灼烧、毒、召唤会跟着变大。
  以前写成「伤害 +X%」的，凡是只加刀的都改成了这个说法，物品详情里会多一行小字解释。「这一刀伤害的 X%」「你上一刀伤害的 X%」「这一招伤害的 X%」「你受到的伤害」各有固定意思。
- 补上漏写的上限、触发条件和时长：放风筝、典狱长的门最多推迟 1.5 秒；灼烧、蚀毒不会烧死对手；首领出血慢、爆得少；
  回形针的金币要打赢才到手；超时、没看见你、定身这几种打空都算你及时闪开……
- 顺带修掉核对时发现的代码问题：
  - 元素加成和克制 ×1.5 现在也作用在怒击带的元素上。
  - 「破防多持续」对所有破防都有效，包括怒击和装备打出的破防。
  - 格挡反击、忽略之前的指令、初王之冠、定身打出的破防，也会触发晨光、黑日、破防了这些「破防时」效果。
  - 你说得完全正确、正午之盾还回去的伤害吃易伤，也能打死对手。
  - 守望者之甲完美招架时也弹回伤害；奥术之刃追加的法术吃戒指的法术威力。
  - 金钟罩不会再打碎永不破碎的盾；上下文终于有效果了；旧棉甲的闪避加成在每次读档后也生效。
  - 硬锁真的多涨五成；乾坤圈、莫邪之簪这类「怒气积攒更快」，对一下涨很多怒气的时候也有效。
  - 被「初次」「存档点」免掉的那一下，不再让对手的破击条回落。

**法术**只认正序：箭头要按顺序画，倒着画不算（圣焰 ↑→↓ 和蚀影 ↓→↑ 是两道法术）。

**毕业法袍**（10 阶盔甲，约 131 万金）：
- 你的法术和武器附魔都无视对手的元素免疫（法穿）。以前用对手免疫的元素放法术，只打出相当于你魔力点数的伤害。
- 攻击法术也会暴击：身上每件会暴击的装备都按自己的机会替法术判定，倍率相乘，暴击后的效果（鹰眼叠易伤、红桶引爆等）照样触发。
- 法术威力 +50%，魔力回得快 50%。
- 实测免疫暗的守卫：不穿法袍，蚀影每发只打 67 点（等于当时的魔力点数）；穿上法袍、对 16 轮回的守卫，每发 6290，暴击那一发 11322。

**行囊**：在装备页打开、切页或点某个栏位时，列表直接停在你正在穿的那件上。

### 第八批：排版、投影、结算画面

- **英文排版**：正文、标签、数字改用 Iowan Old Style（比 Hoefler Text 笔画结实、x 高度大，小字号在深色背景上好认多了），大标题仍用 Hoefler Text；
  Windows / Linux 没有这两个字体时，依次用 Palatino Linotype、Book Antiqua、Georgia。小字号普遍大了约 1px，大写标签的字距从中文用的 0.3–0.6em 收到 0.12–0.2em，
  属性说明的英文也写短了。
- **数字一律用齐线数字**：以前 Hoefler 在正文里默认是旧式数字（"Level 5""+1"会往下沉、显得小），和表格里的数字对不齐。
- **中文**：句子里的英文字母和数字改用同一款西文衬线，汉字仍用宋体（Mac 上是 Songti，别的系统依次用思源宋体 / Noto Serif、华文宋体、SimSun）；
  中文里的直引号改成了「」。
- **按键框**统一大写：ENTER、TAB、ESC、SPACE。
- **属性页**内容比窗口高时，从顶部开始滚动，不会再钻到标签页下面。
- **叶子、草、旗子终于有影子了**：以前投影用的材质拿不到贴图，three.js 用一张透明的占位图代替，于是所有镂空的东西都不投影。
  现在影子按贴图的形状投下，草丛落在地上，不再像浮着。
- **结算画面放得下了**：打首领时奖励行多，在 650px 高的窗口里金币和「继续」会掉到屏幕外。现在奖励超过三行就排成两栏，
  窗口矮于 720px 时用紧凑排版，实在放不下就在框里滚动。

### 第九批：打开网页就能玩

- **经验**：一场战斗的历练现在**全部归角色**（升级、拿属性点），身上五件装备也各分一份去精通，精通了就不再涨。
  以前角色只拿到装备还吸收得下的那部分，五件全精通时整场经验落空，后期会卡级。
- **后期成长**：怪的生命到 20 轮回以前还是每级 ×1.42，20 轮回以后改成每级 ×1.35（28 轮回的守卫从 194 万降到 129 万），
  让借敌人之力的打法（蓄势、反击，每级 ×1.28）能多撑很多轮回。
- **存档导出 / 导入**（旅程页）：导出会下载一个存档文件，同时复制到剪贴板（有些网页嵌在别的网站里不让下载）；导入要按两次确认，
  选好文件后用它替换当前进度并重新载入。不是这个游戏的文件会被拒绝，原来的进度不受影响。
- **只有触屏的设备**先看到说明，点「仍然载入」才下载。
- **打开就能玩**：世界按离出生点的远近重新打包（`tools/pack-plan.js` 从出生点的视线算出先要哪些块），第一次打开只下载约 25 MB
  （出生点附近的世界、整份碰撞、这部分用到的半尺寸贴图）就能进标题画面：100 Mbit/s 约 4 秒、20 Mbit/s 约 12 秒（原来要下完 117 MB，
  分别 12 秒、49 秒）。其余部分在玩的时候从近到远加进来，每帧只加一点、不卡；世界齐了以后，高清贴图自动换上。老玩家的浏览器里已经有缓存的，
  照旧一次全部读入。截图工具（`?cam`、`?shot`、`?enc`、`?uitest`）和 `?full=1` 也一次读全。
- **十种语言**：简体中文、繁體中文、English、日本語、한국어、Español、Français、Deutsch、Português (Brasil)、Русский。设置里用「‹ 名称 ›」切换，
  第一次打开按浏览器语言自动选。每种语言一个文件（`public/js/game/lang/<代码>.js`）：界面、280 件装备、怪物、地名、法术、战斗用语都在里面。
  - 加新语言：`node tools/i18n-source.mjs` 把所有要翻的东西（中英对照）导出到 `out/i18n/source.json`；写好 `lang/<代码>.js` 后，
    `node tools/i18n-check.mjs <代码>` 会列出缺的条目、对不上的占位符；在 `game/lang.js` 的 `TABLES` 里登记；`node tools/i18n-early.mjs`
    把首屏文字写进 `index.html`；日文、韩文、中文还要 `node tools/fonts-cjk.mjs <代码>` 截取字体。
  - 加新文字：在所有语言文件里都加上同一个键（缺的会显示中文，控制台会提示）。
  - 排版按文字分两类：拉丁和西里尔字母（小号大写标签、字距收紧）、中日韩（字距放宽）；日文、韩文、繁体各有自己的宋体 / 明朝体，
    Windows 等系统上用打包的 Noto Serif（各约 0.3 MB，只含游戏用到的字）。
- **手柄**（Xbox、PlayStation、其他标准手柄）：从标题画面到战斗、行囊、菜单、结算都能只用手柄玩。
  - 左摇杆走（推多少走多快，按下疾行），右摇杆看；战斗中右摇杆一拨就是挥剑 / 招架，Y X B A 和十字键也可以；
  - LB 举盾，RB 跳跃 / 配合左摇杆闪避，LT 怒击，RT 开法术（再拨或按十字键画符文），R3 解开 / 锁定视角；
  - ⧉ 行囊，☰ 菜单；菜单里十字键或左摇杆选，A 确认，B 返回，X 卖出，LB / RB 翻页；
  - 用手柄时，屏幕上的按键提示都换成手柄按钮（索尼手柄显示 ✕ ○ □ △）；碰一下键盘或鼠标就换回来。
  - 只在模拟手柄上测过，还没在真手柄上试；拨动的力度和视角速度可能还要按手感调。

- **打包的字体**：系统里没有 Iowan / 宋体的机器（Windows、Linux、安卓）改用随游戏附带的开源字体：西文 Source Serif 4（约 360 KB，
  按语言只下载用到的部分），中文 Noto Serif SC，只截取了游戏用到的约 1300 个字，一共 0.26 MB（`tools/fonts-cjk.mjs`）。
  Mac 上照旧用系统字体，不会下载这些文件。许可见 `public/assets/fonts/LICENSES.md`。
- **长名字不再被截断**：日文的片假名、韩文、德文、西班牙文、俄文的装备名比中文长，以前在侧栏、列表和结算里会变成「鉄縁のカイトシ…」。
  现在最多排成两行（韩文只在词与词之间换行，日文尽量在词组处换行，西文必要时加连字符）；属性页和设置里较长的西文标签也在自己的栏里换行。
  十种语言、280 件装备、16 个敌人的名字逐一放进每个会出现的位置量过，全部放得下。中文界面里装备名下那行英文小字太长时，在行尾淡出，不再出现省略号。
