# Art, game references and data · 美术与数据来源

The MIT license covers the project's code, original illustrations and original writing. It does not grant rights to third-party works, names, game data or trademarks. This independent fan project is unaffiliated with Blizzard Entertainment, Warcraft Logs and the sites cited in the journal. The repository and Full Art builds include game imagery and synthetic screenshots. World of Warcraft, Warcraft and the associated artwork and marks belong to Blizzard Entertainment, Inc. Other artwork and data belong to their respective rights holders. This project's MIT license does not relicense those materials. Consult the sources below before reusing them.

## Store addon and regional names · 独立上架包与地区名称

The standalone Store ZIP uses the same game scenes, portraits and interface textures as the bundled addon. Both contain LICENSE and NOTICE. The offline previews are rendered using the extracted addon, demo data and the matching item and spell icons. The desktop installer, source archive, offline report and author materials are separate artifacts.

[语言表生成脚本](../scripts/locales.mjs)读取无限服 1.60.1.71542 的 [Map](https://wago.tools/db2/Map?build=1.60.1.71542)、[DungeonEncounter](https://wago.tools/db2/DungeonEncounter?build=1.60.1.71542) 与 [SpellName](https://wago.tools/db2/SpellName?build=1.60.1.71542) 的相关编号及名称。界面和战术译文为项目编写，部分由 AI 辅助翻译，繁中使用项目词汇与字形映射。详见[地区与校验范围](../docs/LOCALIZATION.md)。分发前需另行核实游戏资料和商标的使用条件。

## Code and references · 代码和资料

- [原创应用标记](../desktop/mark.svg)不代表官方身份。它的候选图由 Sumi Studio 的图像模型按本项目的文字描述生成，再在本地描成矢量，过程见[标志说明](../docs/ART.md)。演示使用虚构角色和生成事件，站位使用战术网格。
- 插件可按材质编号调用用户已安装客户端里的副本横幅和技能图标。两个版本均携带团本和地下城首领图集。
- 名称、别名、技能、物品关联和遭遇编号参考无限服 1.60.1.71427 的 [SpellName](https://wago.tools/db2/SpellName?build=1.60.1.71427)、[Map](https://wago.tools/db2/Map?build=1.60.1.71427)、[DungeonEncounter](https://wago.tools/db2/DungeonEncounter?build=1.60.1.71427) 等资料。保留中英文查询用的名称和编号。物品与技能关系参考 [WoWSims Forever](https://github.com/wowsims/forever/tree/b5a16fa7d8f154067a53ccdb80f39df89bb38708)，保留其 [MIT 声明](WoWSims-MIT)。
- 成员装备、附魔和天赋的离线表由[生成脚本](../scripts/gamedata.mjs)整理自无限服 1.60.1.71542 与经典怀旧服 1.15.9.71313 的 [wago.tools 资料表](https://wago.tools/db2)和 [WoWSims Forever 物品库](https://github.com/wowsims/forever/tree/a7ab36f97602f194a3e91378d6ad7e82f8ed7527)。只保留编号、中英文名称、品质、部位、套装和图标名。图鉴内物品使用同一份[版本快照与来源说明](../docs/LOOT.md)。名称和数值属于游戏资料，不在 MIT 授权范围内。详见[装备与天赋说明](../docs/LOADOUT.md)。
- 地图方向和楼层曾参考 Checkov23 的 [Forever Dungeon Routes](https://github.com/Checkov23/ForeverDungeonRoutes/tree/f28f0b57b5178129a0d9d6b82053ed8ad109d6b6/ForeverDungeonRoutes/Data)（GPL-3.0）。项目不分发该插件、Lua 程序、原始资料表或地图素材。坐标换算由本项目实现。详见[地图说明](../docs/MAPS.md)。
- 首领攻略是按角色重新编写的简明提示，附有[逐条来源](../src/guides/sources.json)。引用网站的文章、原画及视频归其各自权利人所有。项目不包含抓取缓存、文章全文或战报页面。

## Full Art builds · 完整美术版

仓库收录游戏图标、肖像、原版及扩展横幅、回放底图和演示截图。游戏素材及以其为基础的衍生图片不在 MIT 授权范围内。真实日志、个人战报、账户资料与凭据不进入仓库、截图或发布包。《魔兽世界》及相关游戏美术、名称和商标归 Blizzard Entertainment, Inc. 所有，其他第三方内容归各自权利人所有。项目与暴雪及各资料站无隶属关系。

- 技能、装备、物品和天赋共用 `art/spell` 下的原图。按图标名称从 Wowhead 图片服务核对，缺少的客户端原图按文件编号从 [Wago CASC](https://wago.tools/apis/) 获取，详见[文件清单](../art/manifest.json)和[内容摘要](../art/checksums.json)。
- 掉落与语言核对参考 [WoWSims Forever](https://github.com/wowsims/forever)、[QuestieDB Forever](https://github.com/Questie/QuestieDB/tree/05524aea41ad5189ea65738efa94297ecd2dbf87/l10n/Forever)、Raidbots 的游戏客户端缓存及[各攻略和数据库](../docs/LOOT.md)。仅整理物品和首领的相关事实。原始数据库、个人缓存及站点页面不随包发布。
- 地下城肖像包括 [无限图鉴](https://wuxianwow.com/) 的 20 张模型图，以及用 [1.60.1.71542 生物外观](https://wago.tools/db2/CreatureDisplayInfo?build=1.60.1.71542)和客户端网格、材质、装备渲染的 19 张静态肖像。归属与文件编号见[首领图鉴](../docs/CATALOG.md)。构建与运行无需下载模型。
- 主页团本图片来自暴雪介绍，来源与原图链接见[美术说明](../docs/ART.md)。游戏资料图涉及客户端、Wowhead、Warcraft Logs 和其他来源，见[图鉴说明](../docs/CATALOG.md)。图标清单为 `art/manifest.json`。
- 32 张加载画面和 21 张基于原图扩展的场景见[横幅清单](../docs/BANNERS.md)。部分宽屏场景用 OpenAI 图像工具拓展，装饰性内容不用于计算站位。团本插件图集包含 23 张首领图。
- 本地游戏地图由客户端资源或 Wago 的 CASC 文件整理。部分室内层由模型及材质制作俯视投影。[来源清单](../art/maps/sources.json)保存参考编号和图片摘要。
- 有权访问某项资料并非已获得再分发授权。公开发布前请核查当时的[游戏插件政策](https://eu.forums.blizzard.com/en/wow/t/wow-user-interface-add-on-development-policy/1642/1)、商标、第三方条款和数据许可。无法确认可分发的内容应删去或替换。

See also [runtime license notices](THIRD_PARTY.md) and the [release checklist](../docs/RELEASE.md).
