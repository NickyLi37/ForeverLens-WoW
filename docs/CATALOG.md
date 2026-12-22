# 无限战纪 · 首领图鉴与离线资源

图鉴中的「掉落」与桌面搜索、游戏内插件共用[一份掉落表](LOOT.md)。按物品编号反查首领时会保留共享掉落和特殊来源。

图鉴的地图和遭遇资料最初取自《魔兽世界：无限》`1.60.1.71427`，本轮按 `1.60.1.71542` 核对名称、肖像与掉落。所有战斗统计均只来自导入的 v22 战斗日志，尚未打过的首领仅展示资料与攻略，不包含虚假击杀或站位。

团本进度按完整遭遇清单计算：深穴包含 8 个常规首领及第 9 个隐藏首领「翁布里诺斯」（`3488`，单独标有「隐藏」），参考[暴雪官方团本介绍](https://worldofwarcraft.blizzard.com/en-us/news/24320506/)、[深穴首领指南](https://www.zockify.com/forever/raids/barrow-deeps/)及[九首领总览](https://www.icy-veins.com/wow-forever/barrow-deeps-overview/)。同一首领多次尝试只占一个进度格；未收录的首领归入「其他日志遭遇」，小怪保留在战斗列表中。

## 首领识别规则

1. **优先匹配遭遇编号**：读取日志 `ENCOUNTER_START` 中的遭遇 ID（注意与生物 ID、地图 ID 属于三类独立编号；多目标首领的 NPC 字段仅作代表单位查阅）。
2. **名称与别名兜底**：未命中编号时，在同地图内核对[各客户端名称](LOCALIZATION.md)及已核实别名（无地图编号时仅接受完整名称），小怪战不启用名称兜底；图鉴外记录按日志原文展示。
3. **黑石塔上下层拆分**：黑石塔上下层共用地图 229——欧莫克大王、维姆萨拉克、莫尔·灰蹄等归入黑下，雷德·黑手（含盖斯）、达基萨斯将军、瓦塔拉克公爵等归入黑上；缺楼层信息的小怪归为「黑石塔」。参考[莫尔·灰蹄任务资料](https://warcraft.wiki.gg/wiki/The_Left_Piece_of_Lord_Valthalak%27s_Amulet_%28Lower_Blackrock_Spire%29)。
4. **同地图多翼合并**：血色修道院、厄运之槌与斯坦索姆各合并为一个副本入口。标注的等级为常规进本区间，实际团队人数与难度以日志记录为准。

## 数据来源与收录范围

| 分类 | 收录条目 | 数据来源与说明 |
| --- | ---: | --- |
| 三大团本（深穴、海加尔峰、奥妮克希亚的巢穴） | 9 + 13 + 1 | [Warcraft Logs 无限服团本目录](https://forever.warcraftlogs.com/character/id/114473166?metric=dps&mode=detailed&partition=1&zone=3002)与[暴雪团本介绍](https://worldofwarcraft.blizzard.com/en-us/news/24320506/) |
| 地下城首领 | 244 | [DungeonEncounter](https://wago.tools/db2/DungeonEncounter?build=1.60.1.71427)、[Map](https://wago.tools/db2/Map?build=1.60.1.71427)、[官方新增九座地下城介绍](https://worldofwarcraft.blizzard.com/en-us/news/24301455/)与[等级清单](https://raventome.com/en/dungeons/) |
| 地下城分区 | 29 | 覆盖 28 张地下城地图（黑石塔拆分为上下两层）；含斯坦索姆 20 条、黑上 5 条、黑下 10 条（包括有遭遇编号的召唤首领），不为普通击杀的常规稀有怪凭空建首领战 |
| 生物编号与别名 | 按需 | [BigWigs Forever](https://github.com/BigWigsMods/BigWigs_Forever)、[WoWSims Forever](https://github.com/wowsims/forever)、[Wowhead 无限服](https://www.wowhead.com/forever)及本机日志核对（如月蚀女祭司兼容 `Anara Chillwind`，阿拉罗的复苏兼容 `Elder Minderel`） |

图鉴仅收录当前无限服副本及常规难度条目，剔除了其他版本的遗留团本和测试地图。黑暗深渊与沉没的神庙存在的旧版遭遇编号已映射到当前首领，不重复计入总数。本项目不抓取外部网站的玩家战报，也不承诺与 Warcraft Logs 的 5 人本日志切分逐事件一致。

## 首领攻略

达拉然城显示 8 场，最后一位是大法师之影。客户端数据保留法力怨魂（地图 `2959`、遭遇 `3312`），图鉴、攻略搜索和进度暂时排除这一条。原始战斗记录会保留。取得同一地图下可核实的独立击杀记录后，先[复核来源](PROBE.md)，再手动更新[图鉴目录](../src/catalog.ts)，重新生成插件与头像图集。

[团本攻略](../src/guides/raids.json)与[地下城攻略](../src/guides/dungeons.json)按遭遇编号组织，每条均提供坦克、输出、治疗三种职责的中英文提示，其他地区的插件译文保存在[语言目录](../src/locales)及[参考资料链接](../src/guides/sources.json)，对照无限服客户端条目、公开攻略与[国服在线修正](https://wow.blizzard.cn/news/24315281/index.html)整理。全部攻略统一核对于 `2026-12-19`，之后单独改过的另记日期，界面显示各篇自己的日期。召唤首领、路线稀有、历史条目及待实测项均单独标明（例如达拉然城的 `#3312` 目前不凭空补写技能循环）。

23 个团本首领共收录 92 条特别注意、152 张机制卡和 53 段阶段说明。点一下职责只看对应建议和相关机制，再点一次恢复三种职责。

所有已确认的技能名均可在图鉴中检索；打开战报时，页面仅关联该遭遇中确认发生的敌方技能及对其进行的打断、驱散，点击带编号的技能即可直达事件查找（同名不同 ID 独立保留，不强行合并）。攻略正文完全离线可用，仅点击外部参考来源时才会打开浏览器。

## 美术与图标资产

默认检出内置以下静态资源（详见[标志与美术](ART.md)和 `art/manifest.json`，应用运行时无需联网）：

- **23 个团本首领头像**：按遭遇编号取自 Warcraft Logs 首领图像库。
- 源文件保留的 **245 个地下城首领头像**中有 147 张冒险指南头像和 98 张生物模型肖像。后者包括 59 张模型缩略图、[无限图鉴](https://wuxianwow.com/)的 20 张同版本肖像，以及 19 张从正式服模型、肤色、服饰和材质渲染的静态头像。所有遭遇均已移除技能图标代替的头像。
- 用[单位与外观记录](https://github.com/superjsal/jsal-ui/blob/10715f8aa198a460cf516c02553ea8bf28976319/data/dungeons/wowhead-faces.json)、[CreatureDisplayInfo](https://wago.tools/db2/CreatureDisplayInfo?build=1.60.1.71542) 和 [CreatureModelData](https://wago.tools/db2/CreatureModelData?build=1.60.1.71542)核对编号。多目标或多形态战斗选取一名代表单位。遭遇 3478 和 3479 分别使用 260213、260274 的形象。生物显示编号可以不同，实际引用的模型与纹理可能相同。[美术清单](../art/manifest.json)保留本轮核对的外观编号和模型来源。
- **32 组副本横幅**：取自 [LoadingScreens](https://wago.tools/db2/LoadingScreens?build=1.60.1.71427) 加载原画，详见[横幅清单](BANNERS.md)。
- **职业与技能图标**包含 9 个职业和 2,491 个技能图标。不同等级和变体按编号复用，映射 26,385 个技能编号。参考 [SpellMisc](https://wago.tools/db2/SpellMisc/csv?build=1.60.1.71542)、[wow-listfile](https://github.com/wowdev/wow-listfile) 与 WoWSims Forever。未收录的技能保留名称与编号。
- **装备、掉落与天赋**共用技能资源目录，合计 3,741 张图。其中掉落物品对应 786 个文件编号。详见[成员装备与天赋](LOADOUT.md)和[首领掉落](LOOT.md)。

游戏图像与第三方数据归原权利人所有，不在项目 MIT 授权范围内，详见[美术与数据来源](../licenses/ASSETS.md)。

## 自动化与实录验证

执行 `node --experimental-strip-types --test tests/catalog.test.ts` 可校验双语映射、副本分组、旧编号兼容与多目标识别（完整美术环境还会校验图片文件头与清单）。本地已用 8 份真实战斗日志回归验证 84 次首领尝试（覆盖海加尔峰、深穴、斯坦索姆、玛拉顿、祖尔法拉克、奥卡兹监狱与克罗多克要塞）；此后另用两份日志复核了海加尔峰尾王、奥妮克希亚和黑石塔的 7 次尝试。其余首领的资料或合成日志验证不等于逐一进本实测。
