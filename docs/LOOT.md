# 首领掉落 · Encounter loot

在游戏里输入 `/fl guide 3349`，或从桌面端打开「首领图鉴」，选中首领后切到「掉落」。无需先导入战斗日志。两端显示同一份资料，供查找物品和出处。物品按目录顺序排列，不提供排名、装备推荐或掉率估算。

- **在游戏里**，鼠标移到图标、名称或物品编号上均可查看游戏原生提示。物品尚未缓存时会先显示摘要，收到资料后更新当前悬停项。战斗限制期间先看离线记录，脱战后再查看。
- **桌面端和离线网页**支持简体、繁体和英文物品名，也可输入 `物品：278427` 反查首领。搜索时匹配的物品排在前面。选择其他首领会重置分类。将鼠标移到物品上或用 Tab 键聚焦可查看详情。点按可固定，按 Esc 关闭。小窗口内可用滚轮、触控滑动或翻页键读完较长的说明。
- **语言**跟随当前界面。插件优先用游戏客户端同语言的物品名。桌面端在没有可靠译名时保留图标、编号与「查看英文原名」入口。可自行选择同版本的 `Cache/ADB/zhCN/DBCache.bin` 或 `Cache/ADB/zhTW/DBCache.bin` 补全。只在当前窗口使用，关闭后清除。文件不上传。英国英语使用英语物品名。
- 桌面搜索还可匹配套装和部分[客户端效果名](https://wago.tools/db2/SpellName/csv?build=1.60.1.71542&locale=zhCN)。例如，输入「翁布里诺斯的左牙」可找到 `278990`。物品译名仍待核实时，浮窗单独标明效果名。

## 范围与缺口

按无限正式服 `1.60.1.71542` 于 2026 年 12 月 20 日核对。图鉴展示的 267 场遭遇均已关联掉落，含全部 23 位团本首领和 244 场地下城遭遇。共 1,682 种物品、3,720 条首领与物品的对应关系、786 个不同的物品图标。多位首领可掉落同一物品，多个物品也会使用同一图标。基础物品等级和实际获得的版本可能不同，最新变化以客户端为准。

- 收录有来源的装备、兑换凭证、配方、坐骑、特殊奖励及部分任务物品。宝箱、贡品、事件、职业和阵营限定等奖励另加说明。世界掉落、金币、常规消耗品、任务后续升级品和兑换成品不直接归给首领。33 张只由商人出售的设计图和图样不收录，`npm run loot:audit` 会拦下它们。
- [客户端遭遇表](https://wago.tools/db2/DungeonEncounter/csv?version=1.60.1.71542&locale=zhCN)保留了达拉然城的法力怨魂（地图 2959，遭遇 3312）。[同名精英](https://www.wowhead.com/forever/npc=246931/mana-wraith)的编号为 246931。[Dungeon Maps Navigation](https://www.curseforge.com/wow/addons/dungeon-maps-navigation/files/9955741/additional-files) 已将它移出首领列表。[副本掉落记录](https://wowfdb.com/zones/city-of-dalaran/loot/)和[达拉然城攻略](https://wofwforever.com/en/dungeons/city-of-dalaran/)均未列出它的专属掉落。图鉴暂时隐藏这条记录，达拉然城只显示 8 场。恢复前需核实同一地图下的独立击杀记录，专属掉落另行核对。
- 可选的[物品核对插件](PROBE.md)可在游戏中查询简中 1 个、繁中 24 个缺失名称，记录达拉然城拾取来源。两端只把有物品名证据的结果用于补名。效果名、同名单位拾取或模拟记录都不能直接补入共享数据。旧版 `22345` 的「重生圖騰」[已与当前物品不符](https://foreverchanges.pro/zh-tw/item/22345/totem-of-tides)。
- [语言覆盖表](LOCALIZATION.md)列出各地区离线名称数量。简中目前缺 `278990` 的当期确切名称，繁中缺 24 条。客户端本地缓存仅接受匹配的版本、语言、品质、等级和适用的部位字段。缓存未包含对应物品时仍会标明缺失。
- `278990` 的简中物品名存在分歧。[新手盒子](https://wowforever.wclbox.com/wupin/278990)列作「暗影巨兽的左獠牙」，[魔兽人生](https://wowwuxian.com/blue/wh-384295.html)列作「翁布里诺斯的左牙」。后者与当前版本的效果名一致。核实物品名时请对照同一构建、同一语言的客户端物品链接，单看效果名无法确定物品名。

## 物品属性和装备效果

- 1,430 件可装备物品中有 331 件武器、42 面盾牌、120 件套装物品。28 套装备共 109 行分档加成。预览列出激活条件，未假定玩家已经穿齐。49 件物品有随机词缀，只列基础属性和随机提示。
- 武器的每秒伤害一般由平均伤害除以速度得到。`7682`、`13952`、`17780` 还保留了伤害修正值的小数部分，分别为 19.63、20.33、26.07。盾牌的基础格挡和额外格挡值分别列示。命中、爆击等按等级换算为百分比。`278427` 显示 187–282 伤害、速度 3.50、每秒伤害 67.00 与 1% 爆击几率。
- 详情为基础版本，不含个人附魔、角色加成、随机词缀与实际耐久损耗。三语效果为按当前资料整理的摘要。物品名与法术数值分别核对，译名未收录的物品仍能查看属性。装备唯一限制按客户端物品组显示。两件不同名称的物品也可能属于同一组。
- 客户端属性使用 [ItemSparse](https://wago.tools/db2/ItemSparse/csv?build=1.60.1.71542) 与同版本热修、[RandPropPoints](https://wago.tools/db2/RandPropPoints/csv?build=1.60.1.71542)、[武器伤害](https://wago.tools/db2/ItemDamageTwoHand/csv?build=1.60.1.71542)、[护甲](https://wago.tools/db2/ItemArmorTotal/csv?build=1.60.1.71542)、[法术效果](https://wago.tools/db2/SpellEffect/csv?build=1.60.1.71542)、[套装](https://wago.tools/db2/ItemSet/csv?build=1.60.1.71542)、[评级换算](https://github.com/wowsims/forever/blob/a7ab36f97602f194a3e91378d6ad7e82f8ed7527/assets/db_inputs/basestats-forever/CombatRatings.txt)、[物品计算规则](https://github.com/wowsims/forever/blob/a7ab36f97602f194a3e91378d6ad7e82f8ed7527/tools/database/dbc/item.go)、[冷却时间](https://wago.tools/db2/SpellCooldowns/csv?build=1.60.1.71542)与[触发几率](https://wago.tools/db2/SpellAuraOptions/csv?build=1.60.1.71542)交叉核对。
- 提示交叉参考 [Wowhead Forever](https://www.wowhead.com/forever/item=278427/worldspine-maul)、[Forever Changes](https://foreverchanges.pro/sets/163/chain-of-the-scarlet-crusade) 与 Icy Veins。版本变更时优先核对热修。例见 [278975](https://db.icy-veins.com/wow-forever/items/278975) 的后退加速 200%、持续 12 秒，和 [278970](https://db.icy-veins.com/wow-forever/items/278970) 的治疗 44、法术伤害 15。不同站点的缓存可能滞后。部分技能的实际触发与说明取决于客户端状态，请以游戏内信息为准。

## 核对资料

- [正式服版本索引](https://wago.tools/api/builds/wowf/latest)、[国服更新公告](https://wow.blizzard.cn/news/24315281/index.html)与[美服修正记录](https://us.forums.blizzard.com/en/wow/t/wow-forever-hotfixes-december-18-2026/2403040/29)用于区分发布分支和测试分支。新构建须重新核对，不能直接沿用旧版或测试服名单。
- [客户端表](https://wago.tools/db2/ItemSparse/csv?build=1.60.1.71542&locale=zhCN)、[物品热修记录示例](https://wago.tools/hotfixes?search=71542+itemsearchname+%5B278427%2C)、[英文客户端缓存](https://storage.googleapis.com/raidbots-static/wow/forever/enUS/DBCache.bin)和 [QuestieDB Forever 地区名称](https://github.com/Questie/QuestieDB/tree/05524aea41ad5189ea65738efa94297ecd2dbf87/l10n/Forever)用于核对物品身份、类型及名称。缓存地址指向滚动版本。重查时先核对内部构建号和来源清单的 SHA-256。图标取自 `Item`、`ItemModifiedAppearance`、`ItemAppearance` 和对应热修的客户端文件编号。
- 掉落归属交叉参考 [WoWSims Forever](https://github.com/wowsims/forever/blob/a7ab36f97602f194a3e91378d6ad7e82f8ed7527/tools/database/overrides/raid_boss_drops.go)、[WoWTBC Forever](https://wowtbc.gg/warcraftforever/loot-tables/raids/barrow-deeps/)、[Method](https://www.method.gg/wow-forever/all-wow-forever-phase-1-raid-loot-hyjal-summit-the-barrow-deeps-and-onyxias-lair)、[国服副本资料](https://wowkp.com/wowdb/forever.php?tab=raids)、[无限服数据库](https://www.fengshen.cn/wxfsjk/index.html)、[Zockify](https://www.zockify.com/forever/raids/barrow-deeps/)和客户端观察。不同资料的收录范围不同，无法据此保证服务端隐藏掉落齐全。
- 例如 [278411](https://www.wowhead.com/forever/item=278411/legplates-of-predatory-instinct) 采用[修订后的来源](https://github.com/wowsims/forever/commit/640a4bc3d15d1b8ac68165bca16db6e1b9070be7)。[277172](https://www.wowhead.com/forever/item=277172/corrupted-chillhowl-shard) 保留碎片标注。任务物品与完成任务后取得的装备分别核对。

## Maintaining the snapshot

Open the journal, select an encounter and choose Loot. To report a correction include the client build, locale, encounter ID, item ID and source. Crop or hide player information. Do not attach logs or cache files.

- [Shared data](../src/gear/loot.json) stores item ID, three display names, quality, base item level, inventory type, icon file ID, texture key, class and subclass. Each encounter refers to ordered item IDs and may add per-item source labels.
- [Item details](../src/gear/lootDetails.json) keep base facts by item ID, effects by spell ID, unique groups by limit ID, and thresholds by set ID. Locale triples are Simplified Chinese, English and Traditional Chinese. Verify the build before replacing rows. Numeric stat keys are client stat IDs. Named percentage fields store the displayed percentage points. Effect tuples hold trigger (0 use, 1 equip, 2 chance on hit), spell ID, cooldown in milliseconds and optional charge count. Do not count hidden helper auras twice.
- The weapon tuple lists minimum damage, maximum damage, speed in seconds and displayed damage per second. Preserve `weaponModifier` from ItemSparse when present. Check the displayed DPS before rounding, including the three exceptions above. `ammoDps` is the extra damage per second granted by an arrow or bullet.
- [Additional names](../src/gear/lootLocales.json) supply seven more addon locales. [Source records](../scripts/loot-sources.json) store three name references per item in zhCN, enUS, zhTW order. Each additional locale has a string of codes in ascending item ID order. `b` denotes a client table, `n` and `s` a localized ItemSearchName or ItemSparse record, `d` a cache hotfix push, `r` an earlier record with the same push and matching metadata, `c` a corroborated legacy name for an unchanged item, `t` an observed client name and `u` an unresolved translation.
- Encounter codes identify evidence. `F` is a WoWSims NPC link, `R` a raid override, `W` WoWTBC, `M` Method, `C` wowkp, `D` the Chinese Forever database, `Q` a client NPC observation and `S` an individually reviewed source. These are source references, not chances or a ranking.
- Run `npm run loot:audit`, `npm run art:audit` and `npm run addon`, then test both clients. The builds read local files only. Changes to item IDs, names, evidence and icon digests should be reviewed together. Never bundle a player's cache.
