# 物品核对插件 · ForeverLens Probe

仅用于《魔兽世界：无限》正式服 `1.60.1.71619`。主插件和桌面端可以独立使用。这个小插件按需另装，核对完成后可直接停用。

## 核对物品名

1. 在本地用 `npm run release:full` 生成并解压开发辅助包 `ForeverLens-Probe-1.3.2.zip`，把 `ForeverLensProbe` 文件夹放进 `_forever_/Interface/AddOns/`，确认目录中直接包含 `ForeverLensProbe.toc` 和 `Probe.lua`。在角色选择页面启用「无限战纪 · 物品核对」。
2. 登录简中或繁中游戏客户端。脱战后输入 `/flprobe`，等到聊天窗口显示核对结果，通常需要约 6 至 12 秒。简中会查 1 个待确认物品名，繁中会查 44 个，另外各查 8 件已知装备作语言比对。
3. 输入 `/reload` 或正常退出游戏。找到 `_forever_/WTF/Account/<账号>/SavedVariables/ForeverLensProbe.lua`。只用这个文件。插件目录内的 `Probe.lua` 是程序，不能拿来导入。
4. 在配套桌面端或离线网页切换到相同语言。打开「首领图鉴」，简中搜索 `物品：249523`，繁中搜索 `物品：278990`，点「掉落」，展开「从本机客户端补全物品名」，选择上一步的文件。补齐的物品名可用于列表、搜索和详情浮窗，关闭窗口或重新加载页面后清除。

同一账号在简中和繁中客户端分别查询时，两个语言的结果可以共存在一个文件里。游戏语言决定查询语言，切换网页语言不会向另一种游戏客户端发请求。

配方 `249523` 在这个版本的简中客户端里仍叫 `Formula: Enchant 2H Weapon - Strength`，游戏内查询也会返回英文。图鉴已按中文说明显示「公式：附魔双手武器 - 力量」，无需反复查询。以后客户端提供中文标题时，匹配的记录会优先显示。

其他名称若仍然缺失，可在游戏中先查看对应物品链接，再脱战重试。服务器尚未返回中文名、只返回方括号英文名或当前客户端没有解锁数据时，插件会留下空缺。重试不会用空值覆盖原有结果。

## 核对达拉然城拾取

启用插件后进入达拉然城，按平时方式拾取。离开副本前脱战输入 `/flprobe`，等结果显示后输入 `/reload`。保留上文的 `ForeverLensProbe.lua` 文件，可在源码目录使用下方 `loot:review` 命令读取。图鉴已暂时隐藏法力怨魂，导入核对文件不会解锁它。

即使没人拾取装备，游戏触发的遭遇开始、结束或击败事件也能单独记录。客户端若在结束时附带参战生物编号，本地报告会在 `encounter3312.creatures` 列出这些编号。只有在达拉然城收到该遭遇的成功结束或击败事件时，才会标记 `encounter3312.killed`。恢复图鉴前需人工确认真实击杀，专属掉落还需独立的来源证据。

| 记录 | 归属条件 |
| --- | --- |
| 遭遇拾取 | 地图 2959，遭遇 3312，物品编号与物品链接一致 |
| 队伍拾取历史 | 客户端按遭遇 3312 返回有效物品链接 |
| 游戏内图鉴 | 地图与副本编号相符，遭遇 3312 能对应到图鉴首领编号，物品行也指向该编号 |
| 同名单位拾取 | 地图 2959 且该物品只有一个拾取来源，生物编号为 246931 |

同名单位的物品可能属于普通精英或世界掉落。单凭这一行无法确认首领掉落。多人聊天、同一区域的其他拾取、来源不清的宝箱和混合来源均不用于推断。图鉴或拾取历史接口没有返回数据时，空记录不代表零掉落。本地报告在 `observations` 中单列物品编号与来源。

## 数据与隐私

- 插件单独保存物品名、物品编号、语言、游戏版本、装备元数据和来源类别。它不会存储角色名、账号、服务器、完整物品链接、聊天、战斗日志、单位唯一标识或时间。它不会发送信息或自动拾取。
- 网页只把所选文件当作文本数据，拒绝多余的变量或脚本语句。确认构建号、语言、品质、等级、部位、图标、物品类别和子类后，才允许补充缺失名称。多个来源冲突时保留已导入的值。
- 如不安装插件，仍可从相同版本、相同语言的 `Cache/ADB/zhCN/DBCache.bin` 或 `Cache/ADB/zhTW/DBCache.bin` 在本机补名。请勿上传整份缓存、WTF 目录或账号路径。
- 核对文件只供本地复核。人工确认物品链接或真实拾取来源后再修改共享数据。不要把模拟测试中的名称或编号当作实测结果。

## For maintainers

The optional probe works without the main addon. Run `/flprobe` out of combat, wait for the result, then `/reload`. Use the account-level `SavedVariables/ForeverLensProbe.lua` file. The command reads the active game locale. Only zhCN and zhTW have target name lists. Other locales can still collect loot observations.

Run the following commands from the repository root to inspect a local export. The report contains only item candidates and source types. It never updates the snapshot.

```sh
npm run --silent loot:review -- /path/to/ForeverLensProbe.lua
npm run --silent loot:review -- /path/to/DBCache.bin zh-TW
```

The `FLP1` record is a single SavedVariable. The reader checks at least five distinct controls and requires at least four matches for each mismatch. Treat imports as local observations. File validation does not authenticate the sender or establish a drop rate. Check the source, locale and item link before accepting a change.

Reference the Forever client’s [item API](https://github.com/Gethe/wow-ui-source/blob/forever/Interface/AddOns/Blizzard_APIDocumentationGenerated/ItemDocumentation.lua), [loot events](https://github.com/Gethe/wow-ui-source/blob/forever/Interface/AddOns/Blizzard_APIDocumentationGenerated/LootDocumentation.lua), [loot history](https://github.com/Gethe/wow-ui-source/blob/forever/Interface/AddOns/Blizzard_APIDocumentationGenerated/LootHistoryDocumentation.lua), [journal API](https://warcraft.wiki.gg/wiki/API_C_EncounterJournal.GetLootInfoByIndex) and [loot slot source API](https://warcraft.wiki.gg/wiki/API_GetLootSourceInfo). The presence of an API does not guarantee data for a specific encounter.
