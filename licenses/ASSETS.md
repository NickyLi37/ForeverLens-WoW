# Art, game references and data · 美术与数据来源

The MIT license covers the project's code, original illustrations and original writing. It does not grant rights to third-party works, names, game data or trademarks. This independent fan project is unaffiliated with Blizzard Entertainment, Warcraft Logs and the sites cited in the journal. The repository and Full Art builds include game imagery and synthetic screenshots. World of Warcraft, Warcraft and the associated artwork and marks belong to Blizzard Entertainment, Inc. Other artwork and data belong to their respective rights holders. This project's MIT license does not relicense those materials. Consult the sources below before reusing them.

## Identity and navigation · 标志与导航

The frameless gold ribbon in `desktop/mark.svg` uses a blue lens in both themes. The original deep blue sapphire badge with a gold infinity symbol and a blue lens in `desktop/emblem.png` was made with generative image assistance for ForeverLens. It supplies the launchers, minimap and store icons. Navigation glyphs use [Lucide](https://lucide.dev/), with its license in the [addon notice](../addon/ForeverLens/NOTICE). The [NGA site icon](https://bbs.nga.cn/favicon.ico) and [GitHub Invertocat](https://brand.github.com/foundations/logo) identify their respective copyable links. Their owners retain their rights. These marks do not imply sponsorship.

## Addon and regional names · 插件与地区名称

The addon ZIP and the copy inside the desktop app are the same files, LICENSE and NOTICE included. The offline previews are rendered using the extracted addon, demo data and the matching item and spell icons. The desktop installer, source archive, offline report and author materials are separate artifacts.

[语言表生成脚本](../scripts/locales.mjs)读取无限服 1.60.1.71542 的 [Map](https://wago.tools/db2/Map?build=1.60.1.71542)、[DungeonEncounter](https://wago.tools/db2/DungeonEncounter?build=1.60.1.71542) 与 [SpellName](https://wago.tools/db2/SpellName?build=1.60.1.71542) 的相关编号及名称。界面和战术译文为项目编写，部分由 AI 辅助翻译，繁中使用项目词汇与字形映射。详见[地区与校验范围](../docs/LOCALIZATION.md)。分发前需另行核实游戏资料和商标的使用条件。

## Code and references · 代码和资料

- [原创应用标记](../desktop/mark.svg)不代表官方身份。它的候选图由 Sumi Studio 的图像模型按本项目的文字描述生成，再在本地描成矢量，过程见[标志说明](../docs/ART.md)。演示使用虚构角色和生成事件，站位使用战术网格。
- The [offline BiS fitting room](../docs/FITTING.md) and [enemy portraits](../docs/ENEMIES.md) use quantized surfaces, joint weights, sampled motion and texture atlases derived from World of Warcraft artwork. Display IDs refer to [WoW Forever 1.60.1.71619](https://wago.tools/db2/ItemAppearance?build=1.60.1.71619) and [Wowhead Forever](https://www.wowhead.com/forever/dressing-room). Data is compiled for the viewer under [fitting](../art/fitting), [motion](../art/motion) and [portraits](../art/portraits). Game artwork © Blizzard Entertainment, Inc. The MIT license covers our code only.
- The [NPC directory](../src/gear/units.json) and [addon lookup](../addon/ForeverLens/Catalog.lua) adapt NPC names, display IDs, types and families from [EG Link by Efficient Games](https://github.com/JIVESCORP/eg-link-output-wowf/tree/ae3e0bd6a490924fc550dc2e6e4ec3224945d630) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We selected representative displays, merged the encounter catalog and client names and omitted ambiguous aliases. See [WoWSims Forever](https://github.com/wowsims/forever) for additional encounter references.
- [Talent builds](../docs/TALENTS.md) links to the WoW Forever Wowhead guides used for the selected end builds. The point order and annotations are our own.
- BiS uses 28 Blizzard talent paintings from the [Wowhead talent calculator art collection](https://wow.zamimg.com/images/tools/dragonflight-talent-calc/blizzard/talentbg-paladin-retribution.jpg) and nine class illustrations from [Blizzard’s class pages](https://worldofwarcraft.blizzard.com/en-us/game/classes). The [art manifest](../art/manifest.json) identifies every source under `specs/` and `heroes/`. The addon resizes the images to TGA and crops them at display time. Artwork © Blizzard Entertainment, Inc.
- 插件可按材质编号调用用户已安装客户端里的副本横幅和技能图标。插件携带团本和地下城首领图集。
- 名称、别名、技能、物品关联和遭遇编号参考无限服 1.60.1.71427 的 [SpellName](https://wago.tools/db2/SpellName?build=1.60.1.71427)、[Map](https://wago.tools/db2/Map?build=1.60.1.71427)、[DungeonEncounter](https://wago.tools/db2/DungeonEncounter?build=1.60.1.71427) 等资料。保留中英文查询用的名称和编号。物品与技能关系参考 [WoWSims Forever](https://github.com/wowsims/forever/tree/b5a16fa7d8f154067a53ccdb80f39df89bb38708)，保留其 [MIT 声明](WoWSims-MIT)。
- 成员装备、附魔和天赋的离线表由[生成脚本](../scripts/gamedata.mjs)整理自无限服 1.60.1.71542 与经典怀旧服 1.15.9.71313 的 [wago.tools 资料表](https://wago.tools/db2)和 [WoWSims Forever 物品库](https://github.com/wowsims/forever/tree/a7ab36f97602f194a3e91378d6ad7e82f8ed7527)。只保留编号、中英文名称、品质、部位、套装和图标名。图鉴内物品使用同一份[版本快照与来源说明](../docs/LOOT.md)。名称和数值属于游戏资料，不在 MIT 授权范围内。详见[装备与天赋说明](../docs/LOADOUT.md)。
- 地图方向和楼层曾参考 Checkov23 的 [Forever Dungeon Routes](https://github.com/Checkov23/ForeverDungeonRoutes/tree/f28f0b57b5178129a0d9d6b82053ed8ad109d6b6/ForeverDungeonRoutes/Data)（GPL-3.0）。项目不分发该插件、Lua 程序、原始资料表或地图素材。坐标换算由本项目实现。详见[地图说明](../docs/MAPS.md)。
- 首领攻略是按角色重新编写的简明提示，附有[逐条来源](../src/guides/sources.json)。引用网站的文章、原画及视频归其各自权利人所有。项目不包含抓取缓存、文章全文或战报页面。

## Full Art builds · 完整美术版

仓库收录游戏图标、肖像、原版及扩展横幅、回放底图和演示截图。游戏素材及以其为基础的衍生图片不在 MIT 授权范围内。真实日志、个人战报、账户资料与凭据不进入仓库、截图或发布包。《魔兽世界》及相关游戏美术、名称和商标归 Blizzard Entertainment, Inc. 所有，其他第三方内容归各自权利人所有。项目与暴雪及各资料站无隶属关系。

- 技能、装备、物品和天赋共用 `art/spell` 下的原图。按图标名称从 Wowhead 图片服务核对，缺少的客户端原图按文件编号从 [Wago CASC](https://wago.tools/apis/) 获取，详见[文件清单](../art/manifest.json)和[内容摘要](../art/checksums.json)。
- 掉落与语言核对参考 [WoWSims Forever](https://github.com/wowsims/forever)、[QuestieDB Forever](https://github.com/Questie/QuestieDB/tree/05524aea41ad5189ea65738efa94297ecd2dbf87/l10n/Forever)、Raidbots 的游戏客户端缓存及[各攻略和数据库](../docs/LOOT.md)。仅整理物品和首领的相关事实。原始数据库、个人缓存及站点页面不随包发布。
- 小怪、稀有、随从和宝箱的掉落对照公开数据整理，只保留物品与来源的对应关系和一个来源代码。Data from [Efficient Games](https://efficient.games) ([EG Link](https://github.com/JIVESCORP/eg-link-output-wowf)), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), reduced to which item came from which creature, plus item durability. [Forever Drop Tables contributors](https://github.com/valcheffnet/DropTables) and [Everloot contributors](https://github.com/Everloot/everloot), both [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), used to check these pairs, and the only source of three of them. [AllTheThings](https://github.com/ATTWoWAddon/AllTheThings), MIT, Copyright (c) 2026 AllTheThings WoW Addon. 首领和稀有怪的共享配方大多只见于 QuestieDB 的客户端观察，一部分任务物品和图纸，以及 38 条小怪和稀有的掉落也是。其余用它核对，见其[许可说明](https://github.com/Questie/QuestieDB/blob/05524aea41ad5189ea65738efa94297ecd2dbf87/LICENSE.md)。 [AzerothCore](https://github.com/azerothcore/azerothcore-wotlk) 仅用于核对旧译名和耐久度。
- 首领掉落几率（`src/gear/odds.json` 和插件的 `Odds.lua`）整理自 [Forever Drop Tables contributors](https://github.com/valcheffnet/DropTables)（[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)，含 [Everloot](https://everloot.app) 的数据）和 [Efficient Games](https://efficient.games)（EG Link，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）的拾取记录，4 件装备的份额另计入 [Forever-guiden](https://guide.wow4ever.se)（CC BY 4.0）的击杀。计数按首领合并，换算成每次击杀的几率。这张表按 CC BY-SA 4.0 授权，不在 MIT 范围内。The drop chances are adapted from these records: counts merged per boss and turned into chances per kill. The table is licensed under CC BY-SA 4.0, not MIT.
- 地下城肖像包括 [无限图鉴](https://wuxianwow.com/) 的 20 张模型图，以及用 [1.60.1.71542 生物外观](https://wago.tools/db2/CreatureDisplayInfo?build=1.60.1.71542)和客户端网格、材质、装备渲染的 19 张静态肖像。归属与文件编号见[首领图鉴](../docs/CATALOG.md)。构建与运行无需下载模型。
- 主页团本图片来自暴雪介绍，来源与原图链接见[美术说明](../docs/ART.md)。游戏资料图涉及客户端、Wowhead、Warcraft Logs 和其他来源，见[图鉴说明](../docs/CATALOG.md)。图标清单为 `art/manifest.json`。
- 32 张加载画面和 21 张基于原图扩展的场景见[横幅清单](../docs/BANNERS.md)。部分宽屏场景用 OpenAI 图像工具拓展，装饰性内容不用于计算站位。团本插件图集包含 23 张首领图。
- 本地游戏地图由客户端资源或 Wago 的 CASC 文件整理。部分室内层由模型及材质制作俯视投影。[来源清单](../art/maps/sources.json)保存参考编号和图片摘要。
- 有权访问某项资料并非已获得再分发授权。公开发布前请核查当时的[游戏插件政策](https://eu.forums.blizzard.com/en/wow/t/wow-user-interface-add-on-development-policy/1642/1)、商标、第三方条款和数据许可。无法确认可分发的内容应删去或替换。

See also [runtime license notices](THIRD_PARTY.md) and the [release checklist](../docs/RELEASE.md).
