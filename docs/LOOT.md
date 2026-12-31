# 首领掉落 · Encounter loot

在游戏里输入 `/fl guide 3349`，或从桌面端打开「首领图鉴」，选中首领后切到「掉落」。无需先导入战斗日志。两端显示同一份资料，供查找物品和出处。物品按目录顺序排列，右侧写出[掉落几率](#掉落几率--drop-chances)。按专精规划获取顺序可看[BiS 配装](BEST.md)。

- **在游戏里**，鼠标移到图标、名称或物品编号上均可查看游戏原生提示。物品尚未缓存时会先显示摘要，收到资料后更新当前悬停项。战斗限制期间先看离线记录，脱战后再查看。
- **桌面端和离线网页**支持简体、繁体和英文物品名，也可输入 `物品：278427` 反查首领。搜索时匹配的物品排在前面。副本里不归首领的掉落在首领列表最后一项，搜物品名或怪物名也能找到。名称输全时直接打开那一项，其余匹配留在列表里。选择其他首领会重置分类。将鼠标移到物品上或用 Tab 键聚焦可查看详情。点按可固定，按 Esc 关闭。小窗口内可用滚轮、触控滑动或翻页键读完较长的说明。
- **皇冠**标在图标角上，表示这件是你的[毕业装](BEST.md)，或换它的凭证。插件看你当前的职业和天赋，桌面端看写日志的人在首领战开始时的天赋。读不到天赋，或者隐藏了 BiS 模块，就没有皇冠。
- **语言**跟随当前界面。插件优先用游戏客户端同语言的物品名。遇到缺少正式译名的物品，仍可用英文名搜索。可自行选择同版本的 `Cache/ADB/zhCN/DBCache.bin` 或 `Cache/ADB/zhTW/DBCache.bin` 补全。只在当前窗口使用，关闭后清除。文件不上传。英国英语使用英语物品名。
- 桌面搜索还可匹配套装和部分[客户端效果名](https://wago.tools/db2/SpellName/csv?build=1.60.1.71542&locale=zhCN)。例如，输入「翁布里诺斯的左牙」可找到 `278990`。物品译名仍待核实时，浮窗单独标明效果名。

## 什么列在哪里

- **首领**：首领自己掉的装备、兑换凭证、配方、图纸、坐骑和其他特殊奖励。限职业或限阵营的另加说明。
- **随从**：和首领一起出场的单位掉的，列在这位首领下面，标「随从」。例如维雷克掉的 `11755` 列在典狱官斯迪尔基斯下面，盖斯掉的 `12952` 列在大酋长雷德·黑手下面。
- **宝箱、贡品和事件奖励**：打完首领才拿得到，列在首领下面，并标明是哪一种。
- **小怪、稀有与宝箱**：其余掉落按副本各列一份，排在首领后面。先分种类，再写明是谁掉的，没有可靠译名时只写种类。也掉首领共享配方的稀有和精英，配方收成一行。首领和小怪都会掉的，两边都列。
- **首领待确认**：只知道出自哪个团本，还没有来源写明是哪位首领，也放在这一份里。
- **任务物品和钥匙**：只选收一部分，不求齐全。
- **不收**：世界掉落、随机属性的绿装、常规消耗品、节日物品、金币、商人卖的图纸和装备、任务后续升级品和兑换成品。

## 范围与缺口

基础资料来自无限正式服 `1.60.1.71542`，12 月 24 日按 `1.60.1.71619` 补核名称、热修和掉落估算，12 月 27 日刷新地下城掉率样本并确认翁布里诺斯的 `278948`。全表核对于 2026 年 12 月 20 日，之后增删的条目、小怪和稀有的掉落以及耐久度核对于 12 月 23 日。图鉴展示的 267 场遭遇均已关联掉落，含全部 23 位团本首领和 244 场地下城遭遇。共 2,038 种物品、3,745 条首领与物品的对应关系、843 个不同的物品图标。另有 29 个副本列出小怪、稀有与宝箱的掉落，共 397 条，包括 48 个有名字的精英和稀有怪、1 个宝箱、28 个副本的小怪，以及深穴 2 件待确认首领的装备。其中 18 个精英和稀有怪还掉首领的共享配方，共 341 条。多位首领可掉落同一物品，多个物品也会使用同一图标。基础物品等级和实际获得的版本可能不同，最新变化以客户端为准。

- `npm run loot:audit` 会拦下只由商人出售的 33 张图纸和 1 条腰带，以及 39 种已知的世界掉落，最后列出还没有出处的团本史诗装备。制造、任务奖励、PvP 和用凭证兑换的装备不算在内。这份名单只作提示，目前是空的，也不查配方。
- 奥妮克希亚的拾取记录中，`2564、13006、13008、13013、13053、13066、13118、13130` 在 [WoWSims Forever 物品库](https://github.com/wowsims/forever/blob/21793274c3355ca58c41c7288b7c29d277e79f45/assets/database/db.json) 均标为 `World Drop`。候选检查和掉落审计共用 `scripts/world-drops.mjs`，同一首领多次出现这些物品也不会把它们列为专属掉落候选。
- 深穴的小怪掉 28 种史诗配方，即 `279295` 至 `279322`，海加尔峰的小怪掉其中 15 种。`18257`、`18259`、`18260` 和 `18291` 只在 Zockify 或 AllTheThings 的名单里，没有拾取记录，没有收。
- 翁布里诺斯的 `278989`、索尼娅的 `278987` 和尼苏斯的 `278452` 各有两到三个来源。翁布里诺斯的 `278685` 和 `278915` 只有 [WoWSims 的一次提交](https://github.com/wowsims/forever/commit/ab47d17759bcdf67e1763aa9857cbb4a1c2668cf)写明首领；`278948` 于 12 月 23 日经 [WoWSims 提交](https://github.com/wowsims/forever/commit/ae9b19a) 与 Forever Changes 确认归属翁布里诺斯。[Forever Changes](https://foreverchanges.pro/item/278915/pauldrons-of-shattered-summits) 仍把 `278685`、`278915` 列为首领未知，[WoWTBC](https://wowtbc.gg/warcraftforever/loot-tables/raids/barrow-deeps/) 的 `278915` 也是。`278972`、`278974` 见于 WoWTBC 的深穴掉落表，其中 `278974` 在 Forever Changes 也有，都还没有确认首领。
- `278408` 在多份名单里归荆棘议会，AllTheThings 归尼苏斯，还没有公开的拾取记录。它的物品等级 72 与尼苏斯的其他护甲一致，荆棘议会的都是 70，所以列在尼苏斯。
- 荒野之王的坐骑 `280603` 有[一次公开的拾取](https://wowforever.be/news/the-wild-king-drops-the-gray-druid-moose/)，[Zockify](https://www.zockify.com/forever/raids/hyjal-summit/) 和 AllTheThings 也记在他名下。它原名 Gray Druid Moose Mount，热修后改为 Mossmane Groverunner。现已核实简中客户端名「苔鬃林行者」。
- 奥妮克希亚有 7 次公开的击杀记录，每次都有一本职业技能书，其中两次是 `17413`。这些书也从 8 至 18 种别的怪物身上掉，按世界掉落处理，不列在她下面。
- 12 月 24 日复核时，[Drop Tables](https://github.com/valcheffnet/DropTables) 在奥妮克希亚名下记录了两次 [Serpentine Sash · 13118](https://www.wowhead.com/forever/item=13118/serpentine-sash)。这件装备绑定腰带有大量其他怪物来源，保留为世界掉落，不据此给奥妮克希亚标专属掉率。
- 小怪掉落至少要有一次公开拾取或客户端观察。AllTheThings 还列了一百多件没有人记录过的，多在奥达曼、血色修道院、影牙城堡和黑石深渊，没有收。套装手套 `16684`、`16705` 和 `16717` 因此只列在首领下面。
- 死亡矿井的被洗脑的贵族、玛里莎·杜派格和工头希斯耐特，奥达曼的舒尔弗拉格，剃刀高地的布拉德雷大使都在传送门外面，也列在对应的副本里。前四个的掉落只有 AllTheThings 一个来源。
- [客户端遭遇表](https://wago.tools/db2/DungeonEncounter/csv?version=1.60.1.71542&locale=zhCN)保留了达拉然城的法力怨魂（地图 2959，遭遇 3312）。[同名精英](https://www.wowhead.com/forever/npc=246931/mana-wraith)的编号为 246931。[Dungeon Maps Navigation](https://www.curseforge.com/wow/addons/dungeon-maps-navigation/files/9955741/additional-files) 已将它移出首领列表。[副本掉落记录](https://wowfdb.com/zones/city-of-dalaran/loot/)和[达拉然城攻略](https://wofwforever.com/en/dungeons/city-of-dalaran/)均未列出它的专属掉落。图鉴暂时隐藏这条记录，达拉然城只显示 8 场。恢复前需核实同一地图下的独立击杀记录，专属掉落另行核对。
- 可选的[物品核对插件](PROBE.md)可在游戏中查询简中 1 个、繁中 44 个缺失名称，记录达拉然城拾取来源。两端只把有物品名证据的结果用于补名。效果名、同名单位拾取或模拟记录都不能直接补入共享数据。旧版 `22345` 的「重生圖騰」[已与当前物品不符](https://foreverchanges.pro/zh-tw/item/22345/totem-of-tides)。
- 通灵学院的 `249523` 在简中客户端 `1.60.1.71619` 的 `ItemSparse` 表和登录后的 `C_Item.GetItemInfo` 中都叫 `Formula: Enchant 2H Weapon - Strength`。法术 `1248668` 的名称也是英文。中文说明确认这是永久给双手近战武器增加 25 点力量的附魔，要求附魔技能 290 点。参照同类配方 `16249`、`16255`，图鉴使用「公式：附魔双手武器 - 力量」。中文名、英文名和物品编号均可搜索。
- [语言覆盖表](LOCALIZATION.md)列出各地区的客户端名称数量，项目译名独立保存。客户端本地缓存仅接受匹配的版本、语言、品质、等级和适用的部位字段。
- `278990` 已依照简中客户端物品名采用「翁布里诺斯的左牙」。`279910`「屠兽者三叉戟」为任务奖励，可在玩家装备详情里查看。

## 掉落几率 · Drop chances

两端只显示每次击杀的估算几率，不代表个人拿到物品的概率。样本数不写在页面上，只在这里和[资料](../src/gear/odds.json)里，分队伍掷骰和开尸体两种记录，同一具尸体可能被多人打开。没有可靠数字的留空，空白不等于零，例如任务物品、坐骑、贡品、小怪掉落和荒野之王的掉落。

- **样本和方法**。242 个地下城遭遇有 1,516 份队伍掷骰记录、7,787 次开尸体记录。后者在有对照的掉落池中可见约 87.5% 的物品。按每组的平均件数及相对权重估计单件几率。排除两个开箱场次及三具尸体的场次后，1,506 份掷骰记录有 1,775 件，按模型为 1,774.8 件。这是样本内的总量检查，不能证明单件权重准确。
- **通灵学院**。六场遭遇有共享装备池。`2803`、`2806`、`2808` 和 `2812` 单独估计职业装备和共享池的份额，按掷骰数及修正后的开尸体数平滑。`2807` 的 `16722` 证据不足，暂不写掉率。
- **其他例外**。保留随从的独立掉落、多个独立池及五件装备的特别权重。`429` 第二组和 `3479` 主组的记录与等概率假设差异较大，`243`、`2791` 的宝箱记录不完整，只隐藏对应组的估计。没有记录的地下城首领也不套用通用值。[计算脚本](../scripts/odds.mjs)输出其余偏差供复核。
- **团本**：193 场不重复的完整击杀，件数没有例外。深穴的首领掉 1 件，翁布里诺斯掉 3 件，海加尔峰掉 2 件，奥妮克希亚掉 2 件加 4 个兑换凭证。追踪者静风和鬼影缠身的卡斯里斯掉 1 件加 2 个兑换凭证，萨亚德的折磨和索尼娅·暗影之谷掉 1 件加 1 个。每名首领有一件物品等级 75 的史诗，约五十次击杀出一次。翁布里诺斯只有一篇首杀报道，索尼娅来自玩家描述，荆棘议会按海加尔峰的其他首领推算。兑换凭证写的是至少掉一个的几率。尼苏斯的 `266151` 开启传说法杖的任务，几率还没有人公布，留空。
- **配方**。同级首领共享的 17 至 20 种配方，每次约 17.2% 掉其中一种。大检察官怀特迈恩和乌克兹·沙顶各有另一名首领同场，两次独立机会合起来约 32%。若单次出任一配方几率为 p，候选有 n 种，单种至少掉一次的几率按 `1 − (1 − p/n)²` 计算。建造图纸约 6%，地下城额外史诗约 1.4%。首领自己的配方按计数，次数太少时留空。
- **记录**：地下城计数整理自 [EG Link](https://github.com/JIVESCORP/eg-link-output-wowf/tree/90987a8)（Data from [Efficient Games](https://efficient.games)，CC BY 4.0）和 [Forever Drop Tables](https://github.com/valcheffnet/DropTables/tree/13f6f0a)（贡献者，CC BY-SA 4.0，含 [Everloot](https://everloot.app) 的数据，截至 2026 年 12 月 27 日）。测试服的击杀不计。整理后的 [odds-counts.json](../scripts/odds-counts.json)、[odds.json](../src/gear/odds.json)、插件的 `Odds.lua` 及 `BestData.lua` 中的估算值按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 授权。其中 4 件少见的装备还计入 [Forever-guiden](https://guide.wow4ever.se)（CC BY 4.0）的 38 次击杀。分组和团本件数另用 [forever-db](https://github.com/foreverfraddons/forever-db)、PatchVault、[Forever Changes](https://foreverchanges.pro/)、LootTracker Forever 和 EverlookDB 核对过，没有收录它们的数字。
- **更新**：克隆上面两个仓库，依次运行 `node scripts/odds-counts.mjs <eg-link-output-wowf> <DropTables>`、`node scripts/odds.mjs` 和 `node addon-catalog.mjs --write`。

Wowhead 的条款不允许程序读取和改编它的数据，这里没有使用它的掉率。

## 物品属性和装备效果

- 1,701 件可装备物品中有 411 件武器、44 面盾牌、157 件套装物品。28 套装备共 109 行分档加成。预览列出激活条件，未假定玩家已经穿齐。40 件物品有随机词缀，只列基础属性和随机提示。
- 武器的每秒伤害一般由平均伤害除以速度得到。`7682`、`13952`、`17780` 还保留了伤害修正值的小数部分，分别为 19.63、20.33、26.07。盾牌的基础格挡和额外格挡值分别列示。命中、爆击等按等级换算为百分比。`278427` 显示 187–282 伤害、速度 3.50、每秒伤害 67.00 与 1% 爆击几率。
- 详情为基础版本，不含个人附魔、角色加成、随机词缀与实际耐久损耗。三语效果为按当前资料整理的摘要。物品名与法术数值分别核对，译名未收录的物品仍能查看属性。装备唯一限制按客户端物品组显示。两件不同名称的物品也可能属于同一组。
- 耐久度只由品质、部位、材质和等级决定。数值取自 [EG Link](https://github.com/JIVESCORP/eg-link-output-wowf/tree/36695d3301cdd49d4787ae2cca20547ae95e7a7e) 收集的客户端记录，没有记录的按同类装备推出，两者都有时与 [AzerothCore](https://github.com/azerothcore/azerothcore-wotlk/blob/4d9d1d4b5723e819c5c390f6ca1177283dbfb8e3/data/sql/base/db_world/item_template.sql) 的旧版物品表一致。
- 客户端属性使用 [ItemSparse](https://wago.tools/db2/ItemSparse/csv?build=1.60.1.71542) 与同版本热修、[RandPropPoints](https://wago.tools/db2/RandPropPoints/csv?build=1.60.1.71542)、[武器伤害](https://wago.tools/db2/ItemDamageTwoHand/csv?build=1.60.1.71542)、[护甲](https://wago.tools/db2/ItemArmorTotal/csv?build=1.60.1.71542)、[法术效果](https://wago.tools/db2/SpellEffect/csv?build=1.60.1.71542)、[套装](https://wago.tools/db2/ItemSet/csv?build=1.60.1.71542)、[评级换算](https://github.com/wowsims/forever/blob/a7ab36f97602f194a3e91378d6ad7e82f8ed7527/assets/db_inputs/basestats-forever/CombatRatings.txt)、[物品计算规则](https://github.com/wowsims/forever/blob/a7ab36f97602f194a3e91378d6ad7e82f8ed7527/tools/database/dbc/item.go)、[冷却时间](https://wago.tools/db2/SpellCooldowns/csv?build=1.60.1.71542)与[触发几率](https://wago.tools/db2/SpellAuraOptions/csv?build=1.60.1.71542)交叉核对。
- 提示交叉参考 [Wowhead Forever](https://www.wowhead.com/forever/item=278427/worldspine-maul)、[Forever Changes](https://foreverchanges.pro/sets/163/chain-of-the-scarlet-crusade) 与 Icy Veins。版本变更时优先核对热修。例见 [278975](https://db.icy-veins.com/wow-forever/items/278975) 的后退加速 200%、持续 12 秒，和 [278970](https://db.icy-veins.com/wow-forever/items/278970) 的治疗 44、法术伤害 15。不同站点的缓存可能滞后。部分技能的实际触发与说明取决于客户端状态，请以游戏内信息为准。

## 核对资料

- [正式服版本索引](https://wago.tools/api/builds/wowf/latest)、[国服更新公告](https://wow.blizzard.cn/news/24315281/index.html)与[美服修正记录](https://us.forums.blizzard.com/en/wow/t/wow-forever-hotfixes-december-18-2026/2403040/29)用于区分发布分支和测试分支。新构建须重新核对，不能直接沿用旧版或测试服名单。
- [客户端表](https://wago.tools/db2/ItemSparse/csv?build=1.60.1.71542&locale=zhCN)、[物品热修记录示例](https://wago.tools/hotfixes?search=71542+itemsearchname+%5B278427%2C)、[英文客户端缓存](https://storage.googleapis.com/raidbots-static/wow/forever/enUS/DBCache.bin)和 [QuestieDB Forever 地区名称](https://github.com/Questie/QuestieDB/tree/05524aea41ad5189ea65738efa94297ecd2dbf87/l10n/Forever)用于核对物品身份、类型及名称。缓存地址指向滚动版本。重查时先核对内部构建号和来源清单的 SHA-256。图标取自 `Item`、`ItemModifiedAppearance`、`ItemAppearance` 和对应热修的客户端文件编号。
- 小怪、稀有、随从和宝箱的掉落依据 [EG Link](https://github.com/JIVESCORP/eg-link-output-wowf/tree/36695d3301cdd49d4787ae2cca20547ae95e7a7e) 和 [Forever Drop Tables](https://github.com/valcheffnet/DropTables/tree/147a1d0b7ba16c1d59dccb9c3a11beb1f8d23537) 的公开拾取记录，后者含 Everloot 的记录，以及 QuestieDB 汇总的[客户端观察](https://github.com/Questie/QuestieDB/tree/05524aea41ad5189ea65738efa94297ecd2dbf87/src/corrections/Forever/traces)，再与 [AllTheThings](https://github.com/ATTWoWAddon/AllTheThings/tree/b2d3cb26f328fc6e10ab9eb21a5098d0b1130e03) 对照。有些只有 AllTheThings 一个来源，例如 21 件戈多克贡品中的 13 件、厄运之槌的储物箱和一部分稀有的掉落。祖尔法拉克的 11 件稀有装备别的怪偶尔也会掉，AllTheThings 归给杉达尔·沙掠者，这里照列。
- 首领共享的配方只依据拾取记录和客户端观察。AllTheThings 的共享配方名单注明取自 Wowhead，没有采用。
- 怪物和宝箱的中文名取自[无限图鉴](https://wuxianwow.com/)和 QuestieDB。QuestieDB 的旧译名与 [AzerothCore](https://github.com/azerothcore/azerothcore-wotlk/blob/4d9d1d4b5723e819c5c390f6ca1177283dbfb8e3/data/sql/base/db_world/creature_template_locale.sql) 一致时才采用。克罗多克要塞的 Bossman Toof 没有查到中文名。
- 掉落归属交叉参考 [WoWSims Forever](https://github.com/wowsims/forever/blob/a7ab36f97602f194a3e91378d6ad7e82f8ed7527/tools/database/overrides/raid_boss_drops.go)、[WoWTBC Forever](https://wowtbc.gg/warcraftforever/loot-tables/raids/barrow-deeps/)、[Method](https://www.method.gg/wow-forever/all-wow-forever-phase-1-raid-loot-hyjal-summit-the-barrow-deeps-and-onyxias-lair)、[国服副本资料](https://wowkp.com/wowdb/forever.php?tab=raids)、[无限服数据库](https://www.fengshen.cn/wxfsjk/index.html)、[Zockify](https://www.zockify.com/forever/raids/barrow-deeps/)和客户端观察。不同资料的收录范围不同，无法据此保证服务端隐藏掉落齐全。
- 例如 [278411](https://www.wowhead.com/forever/item=278411/legplates-of-predatory-instinct) 采用[修订后的来源](https://github.com/wowsims/forever/commit/640a4bc3d15d1b8ac68165bca16db6e1b9070be7)。[277172](https://www.wowhead.com/forever/item=277172/corrupted-chillhowl-shard) 保留碎片标注。任务物品与完成任务后取得的装备分别核对。

## Maintaining the snapshot

Open the journal, select an encounter and choose Loot. To report a correction include the client build, locale, encounter ID, item ID and source. Crop or hide player information. Do not attach logs or cache files.

- [Shared data](../src/gear/loot.json) stores item ID, three display names, quality, base item level, inventory type, icon file ID, texture key, class and subclass. Each encounter refers to ordered item IDs and may add per-item source labels. `zones` holds the lists per instance, keyed like the instance artwork. A row has a `kind` (`rare`, `elite`, `chest`, `trash` or `unconfirmed`), ordered item IDs and, for a creature or a chest, its `npc` or `object` ID and three names. `null` means that no name was verified, never fill it with a translation of your own. `recipes` holds the recipes that a creature shares with bosses. Several creatures of an instance may have the same ones, and `items` may be empty then. The addon gets the rows as `F.zoneLoot`, keyed like `F.zones`.
- [Item details](../src/gear/lootDetails.json) keep base facts by item ID, effects by spell ID, unique groups by limit ID, and thresholds by set ID. Locale triples are Simplified Chinese, English and Traditional Chinese. Verify the build before replacing rows. Numeric stat keys are client stat IDs. Named percentage fields store the displayed percentage points. Effect tuples hold trigger (0 use, 1 equip, 2 chance on hit), spell ID, cooldown in milliseconds and optional charge count. Do not count hidden helper auras twice.
- The weapon tuple lists minimum damage, maximum damage, speed in seconds and displayed damage per second. Preserve `weaponModifier` from ItemSparse when present. Check the displayed DPS before rounding, including the three exceptions above. `ammoDps` is the extra damage per second granted by an arrow or bullet.
- [Additional names](../src/gear/lootLocales.json) supply seven more addon locales. [Source records](../scripts/loot-sources.json) store three name references per item in zhCN, enUS, zhTW order. Each additional locale has a string of letters in ascending item ID order. `zones` repeats the rows of the shared data in the same order: first the letters of the three names, then the evidence per item. [The tables below](#source-letters) explain the letters.
- Each item of an encounter carries the letters of the sources that name it there. They are references, not chances or a ranking. `notes` says in words where a link rests on a single source.
- `npm run data:check` asks public sources what changed since the snapshot: the live client build, the entries of [Blizzard's hotfix topic](https://us.forums.blizzard.com/en/wow/t/2403040) that name an instance, a boss or loot, and items that [EG Link](https://github.com/JIVESCORP/eg-link-output-wowf) (CC BY 4.0) or [Forever Drop Tables](https://github.com/valcheffnet/DropTables) (CC BY-SA 4.0) recorded at least twice on a boss whose list lacks them. Two players who open the same corpse count as two. It also lists our epics without a boss and the [gear lists](BEST.md#checks-and-updates) whose source changed after our revision. Look up each hint before changing the data. The command follows robots.txt, waits a second between requests and changes no file. `npm run data:check -- --offline` skips the network.
- Run `npm run loot:audit`, `npm run art:audit` and `npm run addon`, then test both clients. The audit ends with the worn raid epics that no list has. It knows no recipes. Add the drop, or its number to the exceptions in [loot.mjs](../scripts/loot.mjs). The builds read local files only. Changes to item IDs, names, evidence and icon digests should be reviewed together. Never bundle a player's cache.

### Source letters

Letters of the drops, `bosses` and `zones` in the source records:

| Letter | Source | Read | Licence |
| --- | --- | --- | --- |
| `F` | [WoWSims Forever](https://github.com/wowsims/forever/tree/a7ab36f97602f194a3e91378d6ad7e82f8ed7527): its item database names the boss | 2026-12-20 | MIT |
| `R` | [raid_boss_drops.go](https://github.com/wowsims/forever/blob/a7ab36f97602f194a3e91378d6ad7e82f8ed7527/tools/database/overrides/raid_boss_drops.go), a raid list in the same project | 2026-12-20 | MIT |
| `W` | [WoWTBC Forever](https://wowtbc.gg/warcraftforever/loot-tables/raids/barrow-deeps/), loot tables | 2026-12-20 | None stated, © WOWTBC.GG |
| `M` | [Method](https://www.method.gg/wow-forever/all-wow-forever-phase-1-raid-loot-hyjal-summit-the-barrow-deeps-and-onyxias-lair), raid loot of phase 1 | 2026-12-20 | © Method, all rights reserved |
| `C` | [wowkp 国服副本资料](https://wowkp.com/wowdb/forever.php?tab=raids) | 2026-12-20 | © 卡速腾, all rights reserved |
| `D` | [无限服 · 副本装备数据库](https://www.fengshen.cn/wxfsjk/index.html) | 2026-12-20 | None stated, © 一梦风神 |
| `Q` | [foreverItemTraces.lua](https://github.com/Questie/QuestieDB/blob/05524aea41ad5189ea65738efa94297ecd2dbf87/src/corrections/Forever/traces/foreverItemTraces.lua): drops that Questie's users recorded, as of 2026-12-19 | 2026-12-20 | [Unclear](https://github.com/Questie/QuestieDB/blob/05524aea41ad5189ea65738efa94297ecd2dbf87/LICENSE.md), all rights reserved when in doubt |
| `S` | Reviewed by hand: 14 dungeon encounters, mostly against the [Icy Veins database](https://db.icy-veins.com/wow-forever/npcs/9027), and single items, for which the records name no page | 2026-12-20 | Not checked |
| `E` | [EG Link](https://github.com/JIVESCORP/eg-link-output-wowf/tree/36695d3301cdd49d4787ae2cca20547ae95e7a7e): drops that its users picked up | 2026-12-23 | CC BY 4.0 |
| `T` | [Forever Drop Tables](https://github.com/valcheffnet/DropTables/tree/147a1d0b7ba16c1d59dccb9c3a11beb1f8d23537), with the records of Everloot | 2026-12-23 | CC BY-SA 4.0 |
| `A` | [AllTheThings](https://github.com/ATTWoWAddon/AllTheThings/tree/b2d3cb26f328fc6e10ab9eb21a5098d0b1130e03) | 2026-12-23 | MIT |

Letters of the names, `items` and `locales`. In `items` a number follows the letter:

| Letter | Source | Number | Read | Licence |
| --- | --- | --- | --- | --- |
| `b` | Client table [ItemSparse](https://wago.tools/db2/ItemSparse/csv?build=1.60.1.71542&locale=zhCN) of build 71542 | 0 | 2026-12-20 | Game data of Blizzard |
| `n` | [ItemSearchName hotfix](https://wago.tools/hotfixes?search=71542+itemsearchname+%5B278427%2C) of build 71542 | Record | 2026-12-20 | Game data of Blizzard |
| `s` | [ItemSparse hotfix](https://wago.tools/hotfixes?search=71542+itemsparse+%5B279034%2C) of build 71542 | Record | 2026-12-20 | Game data of Blizzard |
| `r` | ItemSparse hotfix of build 71427 or 71346 with the same push, quality and item level | Record | 2026-12-20 | Game data of Blizzard |
| `d` | Hotfix in the [English client cache](https://storage.googleapis.com/raidbots-static/wow/forever/enUS/DBCache.bin) from Raidbots. `cache` is the file's SHA-256 | Push | 2026-12-20 | Game data of Blizzard |
| `t` | [QuestieDB](https://github.com/Questie/QuestieDB/tree/05524aea41ad5189ea65738efa94297ecd2dbf87/l10n/Forever/traces/lookupItems): names that Questie's users saw in their client | Item | 2026-12-20 | Unclear, as for `Q` |
| `c` | [ItemSparse](https://wago.tools/db2/ItemSparse/csv?build=1.15.9.71313&locale=zhCN) of Classic Era 1.15.9.71313 for an item whose English name is the same. QuestieDB agrees | Item | 2026-12-20 | Game data of Blizzard |
| `w` | Chinese client name shown by [无限图鉴](https://wuxianwow.com/) | Item | 2026-12-23 | Not checked |
| `E` | English name of a creature in EG Link, only in `zones` | | 2026-12-23 | CC BY 4.0 |
| `g` | zhCN item names cross-checked against live client hotfixes and the English item for 1.60.1.71619 | Push | 2026-12-24 | Game data of Blizzard |
| `u` | No verified name | 0 | | |
