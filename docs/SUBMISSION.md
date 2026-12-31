# ForeverLens 无限战纪 1.7.0 上架工作单

> 1.7.0 仍是测试版，本页在正式发布后使用。

整理日期：2026-12-31，目标版本《魔兽世界：无限》1.60.1（Camelot / Interface 16001、16002）。先对照[上架文案](LISTING.md)、[国内平台流程](CHINA.md)和[语言支持](LOCALIZATION.md)。

## 提交包文件说明

| 文件 | 用途 |
| --- | --- |
| `Start.html` | 浏览器打开就能按平台复制文案、核对 SHA-256、放大查看预览图（掉落页支持悬停看装备属性） |
| `ForeverLens-Addon-1.7.0.zip` | 各平台都传这一份，解压得到 `ForeverLens/`、`ForeverLens_Journal/`、`ForeverLens_BiS/` 三个目录（两个子插件为原生按需加载，默认全部启用） |
| `ForeverLens-400.png` / `ForeverLens-512.png` | 方形项目图标：CurseForge 用 400×400，新手盒子用 512×512 |
| `Preview-*.png` | 简中、繁中、英文各 14 张离线渲染预览图，包含首页、无记录引导、荒野之灵、设置、BiS 和天赋。如平台要求游戏实拍，进游戏用 `/fl demo` 和 `/fl guide 3349` 截即可 |
| `LISTING.md` | 中英文及繁体全套上架文案、更新说明、图注与审核备注 |
| `BEST.md` / `LOOT.md` | 配装、获取路线、掉率依据与保留意见 |
| `SHA256SUMS` | 上传前核对文件完整性的校验表（别把整个资料文件夹当插件传上去） |

## 通用填写项

- **项目名称**：CurseForge 填 `ForeverLens - Combat Log & Raid Review`，新手盒子填 `ForeverLens 无限战纪 - 战斗日志复盘工具`。
- **版本信息**：版本号 `1.7.0`，显示名可用 `ForeverLens 1.7.0 - WoW Forever`，只选 **WoW Forever 1.60.1**，不要勾选正式服或怀旧服。
- **源码与反馈**：原创代码采用 MIT。如果平台有专门的源码和反馈字段，填[代码仓库](https://github.com/NickyLi37/ForeverLens-WoW)和[问题反馈](https://github.com/NickyLi37/ForeverLens-WoW/issues)；商店介绍正文里不贴外部 `.exe` 下载地址。
- **范围**：插件平台只发游戏内插件。桌面端和离线网页在 GitHub 发布（见[使用指南](ADDON.md)）。

## CurseForge 投稿步骤

项目已经有了，更新从第 4 步开始。

1. 登录[作者中心新建项目](https://authors.curseforge.com/#/projects/create/choose-game)，先确认没重名项目，选择 `World of Warcraft → Addons`（参考[官方提交流程](https://support.curseforge.com/support/solutions/articles/9000197241-creating-and-submitting-a-project)）。
2. 项目名填 `ForeverLens - Combat Log & Raid Review`，主分类选 `Combat`，附加分类可选团本/副本相关。图标用 `ForeverLens-400.png`（参考[图标与项目页指南](https://support.curseforge.com/support/solutions/articles/9000199552-project-submission-guide-and-tips)），文案先填英文 Summary 与 Description。
3. 开源协议选 MIT，保留包内的 `LICENSE` 和 `NOTICE`。如审核后台询问 AI 参与情况，如实说明代码、翻译、图标初稿和部分背景延展使用了 AI 辅助（参考[审核政策](https://support.curseforge.com/support/solutions/articles/9000197279-moderation-policies)）。
4. 到项目的 `Files` 页上传 `ForeverLens-Addon-1.7.0.zip`，显示名填 `ForeverLens 1.7.0 - WoW Forever`，游戏版本**只勾选 Forever 1.60.1**（参考[Forever 支持公告](https://blog.curseforge.com/wow-forever-migrate-addons-beta-to-live/)与[在架示例](https://www.curseforge.com/wow/addons/forevercore/files/all)）。无必装依赖，LibStub / LibDataBroker / LibDBIcon 均为可选。
5. 填英文更新说明。注意按[官方说明](https://support.curseforge.com/support/solutions/articles/9000197241-creating-and-submitting-a-project)，项目至少要有一个 `Release` 类型文件才会同步到 CurseForge 客户端；想先小范围测可先发 Beta，测完改发 Release。
6. 过审后从 CurseForge 客户端切 Forever 分支安装实测一遍，确认路径、语言和设置都正常。

说明：`ForeverLens-Addon-1.7.0.zip` 已按 [WoW 文件处理器规则](https://support.curseforge.com/support/solutions/articles/9000210425-curseforge-file-processor-errors-per-game)与[文件安全规范](https://support.curseforge.com/support/solutions/articles/9000305672-code-and-file-safety-policy)打好标准顶层插件目录（主插件 `ForeverLens/` + 按需加载子插件 `ForeverLens_Journal/`、`ForeverLens_BiS/`），Lua 可读，无嵌套压缩包。插件内有两个可复制的网址（NGA 主帖和 GitHub 发布页，都在 `Links.lua`），不会自动打开网页。上传前按[国内平台指南](CHINA.md)里的模板向各平台确认是否接受；不接受的平台，删掉 `Links.lua` 里的对应条目后重新打包，界面会自动隐藏那一行和入口按钮。

## 国内平台

具体步骤和客服问询模板见[国内平台指南](CHINA.md)。新手盒子已有条目，在「我发布的」里传新版；黑盒工坊与网易 DD 建议先查同名条目并向官方确认直传或认领流程。

## 发布前自检清单

- [ ] 核对作者账号、项目名、版本号和 MIT 许可；重读[暴雪插件政策](https://us.forums.blizzard.com/en/wow/t/ui-add-on-development-policy/24534)、[国服插件公告](https://wow.blizzard.cn/news/20260924/43790_1314928.html)和[无限团本治理总则](https://wow.blizzard.cn/news/20261208/43836_1322233.html)，看有没有新要求。
- [ ] 将 `ForeverLens-Addon-1.7.0.zip` 解压到 `_forever_/Interface/AddOns/`，确认三个插件目录并列，每个目录中都有同名 TOC。进游戏核对版本，试 `/fl home`、`/fl demo`、`/fl settings`、`/fl spirits`、`/fl guide 3349`、`/fl bis`、`/fl talents`、`/fl loot` 和 `/fl logs`。检查两种待机动作、头像切换、天赋悬停、复制攻略、速览卡、团本首位进本通报（默认「团队」，发第一条之前要先在自己的聊天框里说明一次）和日志开关。
- [ ] 确认新角色的小地图按钮可见，老角色能用 `/fl icon on` 找回。脱战后在 `/fl enemies` 对照游戏统计核对首领、小怪的双向伤害，检查同种合计、逐只查看、按技能查看和未归属来源。
- [ ] 在桌面端选中单只小怪，复制到 `/fl enemies import`。核对两侧合计、匿名与关闭重开。切回游戏统计后仍应保留原记录。
- [ ] 关闭桌面端，用有法力的角色打一场首领。检查速览卡的「我的回蓝」和 `/fl mana` 能否直接看见本次使用的药水、符文。连续两次尝试应分列，未确认的触发应为横线。
- [ ] 蓝量可读时检查累计回升与未归因，受限时检查时间、次数和悬停提示。在桌面端打开实时监控、置顶和自动回蓝，击杀与团灭后分别核对日志实得、溢出、成员切换和游戏键盘焦点。检查窗口化与全屏。
- [ ] 在桌面端或离线网页复制单场回蓝汇总，脱战后在 `/fl mana team` 粘贴。核对战斗时间、成员排序、来源筛选和溢出。确认个人记录独立，重新载入后两份数据都已清除。
- [ ] 开高级战斗日志进本用 `/fl status` 检查记录，打一场验证脱战后战报刷新、连续几次未击杀不串场、重载后设置和胜负保留、队友退组后名字还在、出本 5 分钟后停止记录。
- [ ] 宣传截图统一用深色主题。补拍游戏画面时关掉聊天框，隐藏队员姓名，优先用 `/fl demo`。
- [ ] 记好各平台项目 ID、链接和文件校验值，保留上一个稳定版 ZIP 备用。
- [ ] CurseForge 项目页还没有问题反馈的链接，在项目设置里填上[问题反馈](https://github.com/NickyLi37/ForeverLens-WoW/issues)。GitHub 仓库首页的网站一栏也空着，可以填 CurseForge 的地址。

| 平台 | 状态 | 项目 ID / 链接 | 版本 / SHA-256 | 备注 |
| --- | --- | --- | --- | --- |
| CurseForge | 已上架 | [foreverlens](https://www.curseforge.com/wow/addons/foreverlens) | 1.6.1 / 见发布页 | 手动上传。2026-12-31 查看 |
| 新手盒子 | 已上架 | [48755](https://www.wclbox.com/games/1/PluginItem/48755?version=9) | 1.6.1 / 见发布页 | 手动上传或 CLI。2026-12-31 查看 |
| 黑盒工坊 | 未提交 | 待核实 | 待定 | 先问上传入口 |
| 网易 DD | 未提交 | 待核实 | 待定 | 先问上传入口 |

## 本地重新打包材料

在有 Node 22.18+、Python 3.11+、lupa 2.x 和浏览器的环境下执行 `npm ci && npm run submission:kit` 即可生成 `release/ForeverLens-1.7.0-submission/`（全语言布局与材料页检查用 `npm run submission:kit -- --all-locales` 和 `npm run test:submission`）。更多资料见[掉落说明](LOOT.md)和[开源检查清单](OPENSOURCE.md)。
