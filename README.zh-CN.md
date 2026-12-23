# ForeverLens 无限战纪 ·《魔兽世界：无限》战斗日志复盘工具

**简体中文** · [English](README.md) · [更新记录](CHANGELOG.md) · [测试说明](TESTING.md) · [参与开发](CONTRIBUTING.md) · [安全与隐私](SECURITY.md)

代码采用 [MIT 许可](LICENSE)，游戏美术素材不在许可范围内，见 [ASSETS.md](licenses/ASSETS.md)。

一套专为《魔兽世界：无限》（1.60.1 / `_forever_`）做的免费开源工具，包含**游戏内插件**和**本地桌面复盘工具**。

进本自动开战斗日志，打完 Boss 直接在游戏里看伤害、治疗、打断、死因，查掉落和掉落几率；需要深挖灭团原因时，打开桌面端或离线网页，就能查全团时间轴、转火分布、合剂药水、机制复盘和站位回放，还有一整晚的总结。纯本地运行，不用注册账号，也不会上传你的战斗日志。

[**下载 Windows 安装包**](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.1.0/ForeverLens-Setup-1.1.0-x64.exe) · [游戏内插件](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.1.0/ForeverLens-Addon-1.1.0.zip) · [免安装离线网页版](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.1.0/ForeverLens-Offline-1.1.0.zip) · [1.1.0 与校验值](https://github.com/NickyLi37/ForeverLens-WoW/releases/tag/v1.1.0) · [问题反馈](https://github.com/NickyLi37/ForeverLens-WoW/issues/new/choose)

**主分支 1.2.2 正在实测。** 上方下载链接指向已发布的 1.1.0。打开 [BiS 配装](docs/BEST.md)，查看九职业 28 套推荐和获取路线。拖动面板中央的 3D 模型看整套外观，滚轮缩放，右键复位。游戏内输入 `/fl bis` 可在脱战后自动为自己的角色试穿整套，`/fl gear` 可查看身上装备。详见[更新记录](CHANGELOG.md)。

![主页界面：深穴、海加尔峰、奥妮克希亚的巢穴与五人地下城](docs/screenshots/home-zh.png)

> 仅支持《魔兽世界：无限》1.60.1（Camelot / Interface 16001 / Combat Log v22），插件已标注下一个补丁 1.60.2（16002），不兼容正式服与经典旧世。Apple 芯片 Mac 可[本机源码构建](#在-mac-上构建)。正文截图均使用内置演示数据。

## 怎么选版本？

| 你想怎么用 | 下载哪个 | 说明 |
| --- | --- | --- |
| 只在游戏里自动记日志、看战报、查 Boss 攻略和掉落 | [`ForeverLens-Addon-1.1.0.zip`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.1.0/ForeverLens-Addon-1.1.0.zip) | 解压到 `_forever_\Interface\AddOns\`，不装桌面端也能用 |
| 实时追踪日志 + 站位回放 + 多把开荒对比复盘 | [`ForeverLens-Setup-1.1.0-x64.exe`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.1.0/ForeverLens-Setup-1.1.0-x64.exe) | Windows x64 桌面端，内置一键安装插件。Windows 拦下未签名的安装包时（智能应用控制），用下面的离线网页版，复盘功能一样，不用安装 |
| 不想装软件，先试手感或偶尔导入旧日志看一眼 | [`ForeverLens-Offline-1.1.0.zip`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.1.0/ForeverLens-Offline-1.1.0.zip) | 解压后用新版 Edge / Chrome 打开 `ForeverLens.html` |

> **插件只有一个版本了**：1.0 的独立版和配套版已经合并，用新的 `ForeverLens` 文件夹替换旧的就行。

## 安装与上手

1. **安装桌面端（可选）**
   从 [Releases 页面](https://github.com/NickyLi37/ForeverLens-WoW/releases/tag/v1.1.0)下载 `ForeverLens-Setup-1.1.0-x64.exe`（或[从源码构建](#windows)）。安装包暂未做代码签名，Windows 可能会弹安全提示，运行前可先对照 `SHA256SUMS` 核对校验值。
2. **安装游戏内插件**
   先退出游戏，在桌面端「日志与快捷键」里点一键安装；或者手动把插件 ZIP 解压到 `_forever_\Interface\AddOns\`，确认目录结构是 `AddOns\ForeverLens\ForeverLens.toc`（别多套一层文件夹）。已装的插件较旧时，同一页可以点「更新插件」，旧文件夹会留在 `_forever_\Interface\` 里。手动升级时直接替换插件目录即可，`WTF` 里的个人设置会自动保留。
3. **打开「高级战斗日志」**
   站位回放要靠它。在游戏里输入 `/fl settings`，打开「高级战斗日志」，或者在魔兽系统设置里勾选。插件进团本和五人本时自动开始记录，离开 5 分钟后停止，不会关掉别人开的日志。进本后可以用 `/fl status` 确认。打本时不用一直开着桌面端，打完再开也一样能读。
4. **导入或实时追踪日志**
   桌面端会自动找到游戏，跟踪最新一份日志。没找到时，手动选游戏目录里的 `_forever_` 文件夹，还没启动过游戏也能选。主页的「最近日志」列出最新六份，点一下就能读以前的；更早的 `WoWCombatLog-*.txt` 可以手动导入。打开后停在最后一场首领战，灭团时点「去机制复盘」就能看原因，其他尝试在标题栏里切换。

**常用快捷键**：桌面端运行时按 `Ctrl+Shift+F9` 呼出战后速览，`Ctrl+Shift+F10` 显隐主窗口（Mac 为 `⌥⌘9` / `⌥⌘0`）。页面内按 `Ctrl+K`（Mac 为 `⌘K`）可搜副本、Boss 或战斗事件；站位回放时按空格播放/暂停，`Shift+方向键` 前后跳 5 秒，`Esc` 回到来处。桌面端按 `Ctrl`（Mac 为 `⌘`）加 `+`、`-`、`0` 调整文字大小。

**多语言**：游戏内插件跟随客户端语言，支持简中、繁中、英语、德语、法语、韩语、俄语、巴西葡语和西语共 10 个地区；桌面端和离线网页默认随系统语言，可在右上角切换简中 / 繁中 / English（见[语言覆盖说明](docs/LOCALIZATION.md)）。

**桌面端提示插件「版本较旧」怎么办？**

退出游戏，在「日志与快捷键」里点「更新插件」。从新手盒子等插件网站装的，到原来的网站更新。

## 游戏内插件：打完就能看

装好后在脱战状态输入 `/fl demo`，可以先拿示例战报逛一圈（再输一次关闭示例）。

- **战报（`/fl`）**：最上面是这一场最要紧的一件事，例如 3 人在 8 秒内阵亡、死于哪个技能，下面是全队数字和排名。六人以内的小队换成一张表，每人一行。点数字或队员的名字看技能明细。
- **阵亡**：倒地前每一下掉了多少血，中间补回来多少。
- **掉落（`/fl loot`）**：每个首领掉什么、几率多少，后面还有小怪、稀有和宝箱。可以搜物品名，可以按住 Shift 点物品填进搜索框，也可以在 `/fl loot` 后面贴物品链接。
- **攻略（`/fl guide`）**：先看开打前要记住的几条，再看坦克、输出、治疗各自要做的事。
- **自动记日志和战后速览卡**：进团本和五人本自动记录。打完首领，右侧弹出结果、最先阵亡的人和排名，15 秒后收起。
- **设置与常用命令**：深色和浅色，70%–135% 缩放，隐藏队员名字（`/fl settings`），`/fl icon` 开关小地图按钮，`/fl status` 看日志状态，`/fl reset` 恢复窗口位置。更多命令见[插件指南](docs/ADDON.md)。

![游戏内插件战报概览](docs/screenshots/addon-zh.png)

![插件 BiS 配装和获取路线，使用演示数据离线渲染](docs/screenshots/addon-best-zh.png)

## 桌面端与离线网页：把灭团看明白

### 1. 一整晚的总结

「今晚」把同一晚的日志合在一起：击杀了几个首领、开了几次怪、时间花在哪里，每个首领的每次尝试打到多少血，以及致死最多的五个技能。点一根柱子就打开那一次。「复制文字」生成几行总结，不含队员姓名。

![一整晚的总结：首领、尝试次数、时间和死因](docs/screenshots/night-zh.png)

### 2. 战斗总览与个人明细

选定副本和 Boss 后，先看整场团队 DPS 曲线和阵亡标记，点进队员还能看技能构成、目标分布（查转火很顺手）、装等、天赋、附魔和套装件数。每次灭团都写明首领最低打到多少血，多首领战写还剩几个，最接近的一把单独标出。支持按角色名、姓氏或全名搜索（无限服「名-姓」格式可连写搜索）；点击曲线或单次施法记录，直接跳到那一秒看站位回放。点阵亡标记，从 6 秒前开始播放并跟着那名队员；挨得近的几次阵亡合成一个带数字的标记，点开选人。

![战斗总览：深穴首领列表、团队曲线与伤害明细](docs/screenshots/overview-zh.png)

<details>
<summary>展开查看：个人技能明细与站位回放截图</summary>

![个人技能明细与目标分布](docs/screenshots/member-zh.png)

![站位回放与首领时间轴](docs/screenshots/replay-zh.png)

*上图演示战报使用战术网格；真实高级战斗日志带有匹配坐标和楼层时，会自动加载对应的副本地图。画布支持测距尺和范围圈，方便量分散距离和统计抱团人数。*
</details>

### 3. 机制复盘与团灭排查

「机制复盘」把首轮集中减员、漏断读条、驱散、踩地板和波及队友按时间线整理出来，连续地板伤害自动合并，点一下时间就能拉回前几秒看回放。

- **成员复盘**：统计跨把反复吃同一个技能的次数、实际掉血和关联阵亡。每条记录都可以手动标记「确认」或「排除」，避免把分工接技能的队友当成失误；被恐惧、击晕、定身时挨的打，以及漏断和漏驱，默认只算团队层。
- **深穴·索尼娅专项复盘**：针对索尼娅单独整理了复仇之魂计数、复仇化身控场时长、暗影法球承伤与冰箱/石化免疫对照、刀扇与渡鸦印记跑线，以及首次倒坦前 5 秒的承伤与治疗明细。
- **团长计划**：自动挑出最多 3 个 6 秒集中掉血窗口，并生成简短的文字提醒（只复制到剪贴板，不会自动往游戏聊天刷屏）。详细判定规则见[机制复盘说明](docs/REVIEW.md)。

![机制复盘：跨场重复中招与原始证据](docs/screenshots/review-zh.png)

### 4. 消耗品与开战准备

「消耗品」把开怪前的合剂、药剂、食物、世界增益和团辅，跟战中喝的爆发药、蓝药、血药和符文分开统计。合剂会自动向前追溯最多 2 小时（普通药水 30 秒），开战快照没抓到但战前有施放记录的会标出「推定」；点开战中用药记录还能直接跳前 2 秒回放，并支持导出当前筛选为 CSV。统计口径见[数据指南](docs/DATA.md)。

![消耗品页面：开战准备与战中用药时间线](docs/screenshots/supplies-zh.png)

### 5. 首领图鉴与掉落查询

不用导入日志也能随时查，收录了无限服 1.60.1 的 **3 个团本（23 个 Boss）和 29 个五人本分区（244 个 Boss），共 267 个 Boss、2,038 件掉落**。

- **分职责攻略**：点「坦克 / 输出 / 治疗」只看自己要干的活，再点恢复全览；团本 Boss 的「特别注意」与游戏内插件保持同步，参考来源见 [sources.json](src/guides/sources.json)。
- **掉落几率**：装备旁写明击杀一次掉它的几率，按公开的拾取记录算出，没有可靠数字的留空。29 个副本的首领列表最后还有「小怪、稀有与宝箱」。算法、来源和缺口见[掉落说明](docs/LOOT.md)。
- **物品反查掉落**：直接搜装备名或编号（如 `物品：17075`），就能反查哪个 Boss 掉、鼠标悬停看属性和套装加成；游戏里用 `/fl loot` 加物品名或链接也一样。
- 达拉然城目前列出 8 场（法力怨魂暂隐藏待独立击杀数据确认）；如有缺失的中文物品名，可用同版本缓存或可选的[物品核对插件](docs/PROBE.md)在当前窗口临时补全。

![浅色模式下的首领职责攻略](docs/screenshots/guide-zh.png)

![首领图鉴掉落查询与装备属性悬浮窗](docs/screenshots/loot-zh.png)

![射击猎 BiS 清单、兑换路线与凭证掉率](docs/screenshots/best-zh.png)

### 6. 多把尝试对比

在「数据分析」里可切换统计明细、事件查找和尝试对比。灭团后，总览和机制复盘里的「和上一次对比」直接拿同一首领的上一把作参照。先按「相同时长」对比两把的 Boss 承伤、回血与净伤害，配合「目标伤害」查转火变化，再切「各自整场」看收尾阶段。单首领有连续血量采样时，还能点「首领血量」跳到最低血量或首次回血前 3 秒回放。

## 隐私与本地数据说明

- **本地分析，不传日志**：桌面端只读取你指定的日志文本，不碰游戏进程；插件只在脱战后读取客户端开放的统计与死亡回顾接口。工具只用于团队复盘，不做玩家打分或招募筛选。
- **存档与导出**：手动「保存到本机」保留原始角色名和战斗事件。设置里列出每份存档的日期、场次和大小，可单独移除或「清除全部」。导出的复盘 HTML 默认不含姓名，服务器、角色编号、日志文件名和日期也不写入；选「保留姓名」才会原样保留。默认的「精简」只带这些战斗用到的图片，「完整」带上全部图鉴图片。存档和导出都**未加密**；「隐藏角色姓名」只改变界面显示和导出的 CSV 列，分享文件前请征得队友同意。
- **可选的 AI 复盘助手**：内置本地速查完全离线。如需接外部模型（兼容 Chat Completions 接口），要在桌面端自己填地址和密钥，并且每次发送前都会展示预览、点确认后才发给对应服务商。密钥默认仅放内存，也可选择存进 Windows 账户加密或 macOS 登录钥匙串。详见[安全与隐私](SECURITY.md)。
- **提 Issue 注意**：复现 Bug 尽量用内置演示或[合成样本](tests/fixture.ts)，别把真实战斗日志、个人复盘 HTML、密钥或未打码的队友信息传到公开 Issue。

## 从源码构建

### Windows

需要 Node.js 24 LTS（`>= 22.18`）和 npm，建议放在较短目录路径下，在 PowerShell 运行：

```powershell
npm.cmd ci
node.exe node_modules/electron/install.js
npm.cmd run build
npm.cmd run desktop
```

- `npm.cmd run addon`：生成 `addon/ForeverLens` 下的语言表、攻略、掉落和纹理。
- `npm.cmd run test:addon`：跑插件 Lua 测试（需 Python 3 及虚拟环境内的 `lupa==2.9`）。
- `npm.cmd run package`：依次运行类型检查、单元测试、离线构建、桌面端测试，并在 `release\` 生成 NSIS 安装包。
- `npm.cmd run submission:kit`：生成平台投稿用的插件包与材料（见[上架说明](docs/SUBMISSION.md)）。

更多步骤见[测试说明](TESTING.md)、[发布检查清单](docs/RELEASE.md)和[开源检查清单](docs/OPENSOURCE.md)。仓库已自带[团本美术](docs/ART.md)、[副本横幅](docs/BANNERS.md)和[副本地图](docs/MAPS.md)等完整美术资源，构建无需额外下载素材。

### 在 Mac 上构建

Apple 芯片的 Mac 可在本机构建桌面端（产出临时签名的 `ForeverLens.app`，仅限本机自用）：

```bash
npm ci
node node_modules/electron/install.js
npm run build
npm run desktop
npm run package:mac
```

构建产物位于 `release/mac-arm64/`，拖入「应用程序」即可运行。关闭主窗口后程序留在程序坞继续监控日志，按 `⌘Q` 退出。浏览器与插件测试所需环境变量见[测试说明](TESTING.md#macos-apple-silicon)。

## 代码结构

- 核心逻辑：[日志解析](src/parser.ts) · [事件模型](src/model.ts) · [站位回放](src/scene.ts) · [战斗统计](src/analysis.ts)
- 复盘与资料：[消耗品](src/supplies.ts) · [复盘规则](src/reviewRules.ts) · [跨场指标与计划](src/reviewMetrics.ts) · [首领攻略](src/guides)
- 外壳与测试：[样式变量](src/tokens.css) · [Electron 桌面端](desktop) · [游戏内插件](addon/ForeverLens) · [测试](tests) · [更新记录](CHANGELOG.md)

## 许可与声明

本项目原创代码采用 [MIT 协议](LICENSE) 开源；游戏美术与第三方数据归属另见 [ASSETS.md](licenses/ASSETS.md) 与 [THIRD_PARTY.md](licenses/THIRD_PARTY.md)。《魔兽世界》及相关商标归暴雪娱乐所有，本项目为玩家开源工具，与暴雪无任何隶属或官方合作关系。
