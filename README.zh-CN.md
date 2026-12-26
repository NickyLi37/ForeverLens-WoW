# ForeverLens 无限战纪 ·《魔兽世界：无限》战斗日志复盘工具

**简体中文** · [English](README.md) · [更新记录](CHANGELOG.md) · [测试说明](TESTING.md) · [参与开发](CONTRIBUTING.md) · [安全与隐私](SECURITY.md)

原创代码采用 [MIT 许可](LICENSE)，游戏美术素材不在许可范围内，详见 [ASSETS.md](licenses/ASSETS.md)。

专为《魔兽世界：无限》（1.60.1 / `_forever_`）做的免费开源工具，包含**游戏内插件**和**本地桌面复盘工具**。

进本自动开战斗日志。灭完团直接在游戏里看谁先倒、倒前吃了哪些技能，顺手还能把简明攻略发到队里。想回放当时的站位或对比几把开荒的差异，再用桌面端或离线网页打开同一份日志就行——所有记录全程留在自己电脑上。

[**下载 Windows 安装包**](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Setup-1.3.2-x64.exe) · [游戏内插件](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Addon-1.3.2.zip) · [免安装离线网页版](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Offline-1.3.2.zip) · [1.3.2 与校验值](https://github.com/NickyLi37/ForeverLens-WoW/releases/tag/v1.3.2) · [问题反馈](https://github.com/NickyLi37/ForeverLens-WoW/issues/new/choose)

**1.3.2 更新** · 点首领图鉴里的[头像](docs/ENEMIES.md)就能放大看 3D 模型，支持拖动旋转、滚轮缩放和右键复位；深穴「萨亚德的折磨」还能切换看拉弗斯和达莉莎。桌面端 267 场首领战现已全部配齐离线模型，连同 1.2–1.3 新增的 P1 BiS 3D 试穿和全职业 51 点推荐天赋，不用导日志也能直接查。

> **从 1.0.x 直接升级？** 原来的独立版和配套版插件现已合并为同一个 `ForeverLens-Addon-1.3.2.zip`（已标注兼容下个补丁 1.60.2 / `16002`）。相比 1.0，这几个版本陆续补齐了新版侧栏战报、估算掉率与小怪/稀有/宝箱掉落、九职业 28 套 P1 BiS 3D 试穿、PvE/PvP 推荐天赋树、267 场首领 3D 头像与放大预览、攻略一键发队、「今日总结」、打盾伤害统计和多份日志自动去重。

![主页界面：深穴、海加尔峰、奥妮克希亚的巢穴与五人地下城](docs/screenshots/home-zh.png)

> 仅支持《魔兽世界：无限》1.60.1（Camelot / Interface 16001 / Combat Log v22，已标注兼容 1.60.2 / 16002），不适用于正式服与经典旧世。Apple 芯片 Mac 可[本机源码构建](#在-mac-上构建)。正文截图均使用内置演示数据。

## 怎么选版本？

| 你想怎么用 | 下载哪个 | 说明 |
| --- | --- | --- |
| 只在游戏里自动记日志、看战报、查攻略掉落和 BiS / 天赋 | [`ForeverLens-Addon-1.3.2.zip`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Addon-1.3.2.zip) | 解压到 `_forever_\Interface\AddOns\`，不装桌面端也能单独用 |
| 实时追踪日志 + 2D 站位回放 + 多把开荒对比复盘 | [`ForeverLens-Setup-1.3.2-x64.exe`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Setup-1.3.2-x64.exe) | Windows x64 桌面端，自带一键装插件。如果系统拦截未签名的安装包（智能应用控制），直接用下面的离线网页版，复盘功能完全一样，无需安装 |
| 不想装软件，先试手感或偶尔拖旧日志看一眼 | [`ForeverLens-Offline-1.3.2.zip`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Offline-1.3.2.zip) | 解压后用新版 Edge / Chrome 打开 `ForeverLens.html` |

> Windows 安装包里带的插件和单独下载的插件包完全一致。之前用 1.0 的话，不管独立版还是配套版，直接换成这一份即可。

## 安装与上手

1. **安装桌面端（可选）**
   去 [Releases 页面](https://github.com/NickyLi37/ForeverLens-WoW/releases/tag/v1.3.2)下载 `ForeverLens-Setup-1.3.2-x64.exe`（或[从源码构建](#windows)）。安装包暂未做代码签名，Windows 可能会弹安全提示，运行前建议对照 `SHA256SUMS` 核对校验值。
2. **安装游戏内插件**
   先退出游戏，在桌面端「日志与快捷键」里点一键安装；或者手动把插件 ZIP 解压到 `_forever_\Interface\AddOns\`，确保路径是 `AddOns\ForeverLens\ForeverLens.toc`（别多套一层文件夹）。如果本地旧版插件需要升级，桌面端同一页可以直接点「更新插件」，旧目录会先备份到 `_forever_\Interface\`。手动覆盖时替换 `ForeverLens` 文件夹即可，`WTF` 里的个人设置不会丢。
3. **打开「高级战斗日志」**
   站位回放和装备快照都靠它。进游戏输入 `/fl settings` 勾上「高级战斗日志」（或在魔兽系统设置里开启）。插件会在进团本/五人本时自动开日志，离开 5 分钟后才停（跑尸不会把日志切段，也不会误关你自己或其他插件开的日志）。进本后敲 `/fl status` 可以随时确认状态。打本时不用一直开着桌面端，打完再开照样能读。
4. **导入或实时追踪日志**
   桌面端会自动定位游戏并追踪最新日志；如果没自动找到，手动选游戏目录里的 `_forever_` 文件夹即可（游戏还没启动过也能选）。主页「最近日志」列出最新六份，点一下就能切换；更早的 `WoWCombatLog-*.txt` 拖进窗口就行。打开后默认停在最后一场首领战，灭团时点「去机制复盘」直达排错，其他尝试在标题栏切换。

**常用快捷键**：桌面端运行时按 `Ctrl+Shift+F9` 呼出战后速览，`Ctrl+Shift+F10` 显隐主窗口（Mac 为 `⌥⌘9` / `⌥⌘0`）。页面内按 `Ctrl+K`（Mac 为 `⌘K`）搜副本、Boss、装备或战斗事件；站位回放里按空格播放/暂停，`Shift+方向键` 跳 5 秒，`Esc` 回到原页面。桌面端按 `Ctrl`（Mac 为 `⌘`）加 `+`、`-`、`0` 可调字号。

**多语言**：游戏内插件随客户端自动切换，支持简中、繁中、英、德、法、韩、俄、巴葡及两种西语共 10 个地区；桌面端和离线网页默认随系统语言，也可随时在右上角切换简中 / 繁中 / English（见[语言覆盖说明](docs/LOCALIZATION.md)）。

**桌面端提示插件「版本较旧」怎么办？**
先退游戏，在桌面端「日志与快捷键」里点「更新插件」；如果是通过新手盒子、CurseForge 等平台装的，直接在对应平台更新即可。

## 游戏内插件：打完就能看

装好后在脱战状态敲 `/fl demo`，可以用内置示例先逛一圈（再输一次退出）。

**1.4.3 本地测试版** · 上方下载链接仍指向 1.3.2。新版输入 `/fl icon on` 可以显示小地图按钮。脱战后用 `/fl enemies` 查看「怪物承伤」，桌面端还可以将同种怪物逐只拆开，展开每位成员打到它身上的技能。

**游戏内查看自己的回蓝**。击杀或团灭后点「我的回蓝」，或输入 `/fl mana`。蓝量可读时显示累计回升、与技能或物品同时发生的净增和匹配次数。自然回复可能混入，同时耗蓝会抵消回升。蓝量受限时只列出可见的时间、次数和覆盖时长。悬停可查看理论值。记录无需桌面端或战斗日志，本次登录保留最近 40 场。

**自动查看日志实得**。在桌面端「日志与快捷键」选择无限服目录，启用「启动时实时监控最新日志」和「首领战后自动显示回蓝」。让游戏记录日志、桌面端留在后台。击杀或团灭后，置顶小窗显示记录者的回蓝来源、实得和溢出，无需粘贴。可切换团队排行。未识别记录者时请选择成员。激活、蓝龙期间的蓝条回升另列，不重复相加。要把团队统计留在游戏里，也可以在「回蓝排行」点「复制到插件」，脱战后粘贴到 `/fl mana team`。详见[数据口径](docs/DATA.md)。

- **战斗列表与战报**（`/fl`）：自动给每场战斗匹配首领或小怪头像。点进战报看整场结果和全队排名（6 人以内自动切一张总表），点队员或统计数字可展开技能构成。
- **阵亡**：按时间列出每个人倒地前的承伤和治疗经过，一眼看清怎么倒的。
- **掉落图鉴**（`/fl loot`）：查首领、小怪、稀有和宝箱掉落，带每杀估算掉率。搜名字、Shift 点击背包物品就能查，悬停看原生属性，Shift 点击掉落行直接发链接到聊天框。
- **首领攻略**（`/fl guide`）：分坦克、输出、治疗写要点，开怪前能一键复制简明攻略，或直接发到小队/团队频道。
- **BiS 配装**（`/fl bis`）：九职业 28 套 P1 毕业装与获取路线，脱战后直接在自己角色身上试穿整套，支持拖动旋转、滚轮缩放及普通/战斗待机切换。
- **推荐天赋**（`/fl talents`）：三系天赋树并排展示 PvE / PvP 51 点方案，悬停看各级效果与前置，按箭头逐步看加点顺序。
- **设置**（`/fl settings`）：支持 3D 头像 / 2D 图标切换、深浅主题、70%–135% 缩放与隐藏姓名。敲 `/fl status` 查日志状态，完整命令见[插件指南](docs/ADDON.md)。

![游戏内插件战报概览](docs/screenshots/addon-zh.png)

![射击猎在插件 BiS 配装页试穿整套装备的 3D 预览](docs/screenshots/addon-best-zh.png)

*上图套用了插件的装备栏布局和桌面端 3D 渲染；进游戏后实际会直接试穿在你自己角色身上。*

![插件里的三棵天赋树和推荐加点顺序](docs/screenshots/addon-talents-zh.png)

<details>
<summary>更多插件截图</summary>

![战斗总览](docs/screenshots/addon-overview-zh.png)

![阵亡经过](docs/screenshots/addon-deaths-zh.png)

![首领攻略](docs/screenshots/addon-guide-zh.png)

![掉落图鉴](docs/screenshots/addon-loot-zh.png)

</details>

## 桌面端与离线网页：把灭团看明白

### 1. 今日总结

「今日总结」把同一次活动的日志串在一起，打过午夜也不会被切开。击杀了几个首领、时间花在首领/小怪/跑尸上各占多少、每把打到多少血、致死最多的五个技能一目了然。点任意一根进度柱直接打开那把战报，点「复制文字」能生成一份不带队员姓名的简报发群里。

![今日总结里的首领、尝试次数、时间和死因](docs/screenshots/night-zh.png)

### 2. 战斗总览与个人明细

选好副本和 Boss 后，先看整场团队 DPS 曲线和阵亡标记（打在敌方护盾上的伤害也会计入输出），点进队员还能看技能构成、目标分布（查转火很顺手）、装等、天赋、附魔和套装件数。每次灭团都会写明首领最低血量（多首领战写剩余数量）并标出最接近的一把。支持按角色名、姓氏或全名搜索（兼容无限服「名-姓」格式）；点曲线或施法记录直接跳到那一秒回放，点阵亡标记会从 6 秒前开始播放并自动跟随该队员，扎堆阵亡则合并为一个带数字的标记方便选人。

![战斗总览：深穴首领列表、团队曲线与伤害明细](docs/screenshots/overview-zh.png)

<details>
<summary>展开查看：个人技能明细与站位回放截图</summary>

![个人技能明细与目标分布](docs/screenshots/member-zh.png)

![站位回放与首领时间轴](docs/screenshots/replay-zh.png)

*上图演示战报使用战术网格；真实高级战斗日志带有匹配坐标和楼层时，会自动加载对应的副本地图。画布支持测距尺和范围圈，方便量分散距离、统计抱团人数。*
</details>

### 3. 机制复盘与团灭排查

「机制复盘」把首轮集中减员、漏断、驱散、踩地板和波及队友按时间线整理出来，连续地板伤害自动合并，点一下时间就能拉回前几秒看回放。

- **成员复盘**：统计跨把反复吃同一个技能的次数、实际掉血和关联阵亡。每条记录都支持手动标「确认」或「排除」，避免把分工接技能的队友误判成失误；被恐惧、击晕、定身时挨的打，以及漏断和漏驱，默认只算团队层。
- **深穴·索尼娅专项复盘**：针对索尼娅单独整理了复仇之魂计数、复仇化身控场时长、暗影法球承伤与冰箱/石化免疫对照、刀扇与渡鸦印记跑线，以及首次倒坦前 5 秒的承伤和治疗明细。
- **团长计划**：自动挑出最多 3 个 6 秒集中掉血窗口，生成简短文字提醒（只复制到剪贴板，绝不自动往游戏聊天刷屏）。判定口径见[机制复盘说明](docs/REVIEW.md)。

![机制复盘：跨场重复中招与原始证据](docs/screenshots/review-zh.png)

### 4. 消耗品与开战准备

「消耗品」把开怪前的合剂、药剂、食物、世界增益和团辅，跟战中喝的爆发药、蓝药、血药和符文分开算。合剂最多向前追溯 2 小时（普通药水 30 秒），开战快照没抓到但战前有记录的会标「推定」；点开战中用药记录还能直接跳前 2 秒回放，并支持导出当前筛选为 CSV。统计口径见[数据指南](docs/DATA.md)。

![消耗品页面：开战准备与战中用药时间线](docs/screenshots/supplies-zh.png)

### 5. 首领图鉴与掉落查询

不用导入日志也能随时翻，收录无限服 `1.60.1.71619` 的 **3 个团本（23 个 Boss）和 29 个五人本分区（244 个 Boss），共 267 个 Boss、2,038 件掉落**。

- **分职责攻略**：点「坦克 / 输出 / 治疗」只看自己要干的活，再点恢复全览；团本「特别注意」与游戏内插件保持同步，参考来源见 [sources.json](src/guides/sources.json)。
- **首领 3D 模型放大看**：点首领名字旁的头像即可打开大图，拖动旋转、滚轮缩放、右键复位，关掉后自动回到刚才的攻略或掉落页。
- **掉落几率**：装备旁标注每次击杀的估算掉率（整理自公开拾取记录，样本不足的留空）。29 个副本末尾还单独整理了「小怪、稀有与宝箱」掉落，口径见[掉落说明](docs/LOOT.md)。
- **物品反查掉落**：直接搜装备名或编号（如 `物品：17075`）就能反查出处，悬停看属性和套装加成；游戏里 `/fl loot` 加物品名或链接一样好用。
- 达拉然城目前列出 8 场（法力怨魂暂隐藏，待独立击杀数据确认）；如有缺失的中文物品名，可用同版本缓存或可选的[物品核对插件](docs/PROBE.md)在当前窗口临时补全。

![月蚀女祭司的职责攻略和场地示意图](docs/screenshots/guide-zh.png)

在游戏里敲 `/fl guide 1084`，或在桌面端首领图鉴搜 `1084`，点奥妮克希亚名字旁的头像就能看大图；关掉后仍停在原来的位置。

![放大查看奥妮克希亚的 3D 模型](docs/screenshots/portrait-zh.png)

![首领图鉴掉落查询与装备属性悬浮窗](docs/screenshots/loot-zh.png)

![射击猎 BiS 整套装备的 3D 预览、兑换路线与凭证掉率](docs/screenshots/best-zh.png)

### 6. BiS 配装与推荐天赋

选好职业、专精和阵营就能看完整 P1 配装，点任意部位可查掉落、兑换、制作或任务路线；需要先打凭证的装备会单独标出凭证掉率。拖动[试衣间](docs/FITTING.md)中央角色可 360° 看整套外观，支持切种族体型和待机动作。

切到「推荐天赋」选 PvE 或 PvP，用上一步/下一步看这 51 点怎么顺序投，悬停或用 Tab 聚焦节点即可看各级效果和前置要求。九职业共 28 组方案（猫德、熊德分开列），详见[加点与来源](docs/TALENTS.md)。

![射击猎的推荐天赋和下一点的位置](docs/screenshots/talents-zh.png)

### 7. 多把尝试对比

在「数据分析」里可切换统计明细、事件查找和尝试对比。灭团后，总览和机制复盘里的「和上一次对比」会直接拉出同一首领的上一把作参照。先按「相同时长」对比 Boss 承伤、回血、净伤害和转火差异，再切「各自整场」看收尾。单首领有连续血量采样时，还能点「首领血量」跳到最低血量或首次回血前 3 秒回放。

## 隐私与本地数据说明

- **本地分析，不传日志**：桌面端只读你指定的日志文本，不碰游戏进程；插件只在脱战后读取客户端开放的统计和死亡摘要接口。工具只用于团队复盘，不做玩家打分或招募筛选。
- **存档与导出**：手动「保存到本机」会保留原始角色名和战斗事件；设置里列出每份存档的日期、场次和大小，可逐份删除或一键清空。导出的复盘 HTML 默认去掉姓名、服务器、角色编号、日志文件名和日期，勾选「保留姓名」才会原样写入；默认「精简」只打包这几场用到的图片，「完整」带全部图鉴图片。存档和导出都**未加密**，「隐藏角色姓名」只改界面显示和 CSV 列，外发前请先征得队友同意。
- **可选的 AI 复盘助手**：内置本地速查完全离线。如需接外部模型（兼容 Chat Completions 接口），要在桌面端自己填地址和密钥，每次发送前都会展示实际内容、点确认后才发给服务商。密钥默认只放内存，也可选存进 Windows 账户加密或 macOS 登录钥匙串，详见[安全与隐私](SECURITY.md)。
- **提 Issue 注意**：复现 Bug 尽量用内置演示或[合成样本](tests/fixture.ts)，别把真实战斗日志、个人复盘 HTML、密钥或未打码的队友信息传到公开 Issue。

## 从源码构建

### Windows

需要 Node.js 24 LTS（`>= 22.18`）和 npm，建议放在较短路径下，在 PowerShell 运行：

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

更多步骤见[测试说明](TESTING.md)、[发布检查清单](docs/RELEASE.md)和[开源检查清单](docs/OPENSOURCE.md)。仓库已自带[团本美术](docs/ART.md)、[副本横幅](docs/BANNERS.md)和[副本地图](docs/MAPS.md)等完整资源，构建无需额外下载素材。

### 在 Mac 上构建

Apple 芯片的 Mac 可在本机构建桌面端（产出临时签名的 `ForeverLens.app`，仅限本机自用）：

```bash
npm ci
node node_modules/electron/install.js
npm run build
npm run desktop
npm run package:mac
```

构建产物位于 `release/mac-arm64/`，拖进「应用程序」即可运行。关闭主窗口后程序会留在程序坞继续监控日志，按 `⌘Q` 退出。浏览器与插件测试所需环境变量见[测试说明](TESTING.md#macos-apple-silicon)。

## 代码结构

- 核心逻辑：[日志解析](src/parser.ts) · [事件模型](src/model.ts) · [站位回放](src/scene.ts) · [战斗统计](src/analysis.ts)
- 复盘与资料：[消耗品](src/supplies.ts) · [复盘规则](src/reviewRules.ts) · [跨场指标与计划](src/reviewMetrics.ts) · [首领攻略](src/guides)
- 外壳与测试：[样式变量](src/tokens.css) · [Electron 桌面端](desktop) · [游戏内插件](addon/ForeverLens) · [测试](tests) · [更新记录](CHANGELOG.md)

## 许可与声明

本项目原创代码采用 [MIT 协议](LICENSE) 开源；游戏美术与第三方数据归属另见 [ASSETS.md](licenses/ASSETS.md) 与 [THIRD_PARTY.md](licenses/THIRD_PARTY.md)。《魔兽世界》及相关商标归暴雪娱乐所有，本项目为玩家开源工具，与暴雪无任何隶属或官方合作关系。
