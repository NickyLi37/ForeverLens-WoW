# ForeverLens 1.0.0 上架工作单

核对日期为 2026 年 12 月 22 日。适配《魔兽世界：无限》1.60.1（Camelot，Interface 16001）。本页整理正式版的作者提交步骤，平台上架状态以各自后台为准。先看[上架文案](LISTING.md)、[国内作者流程](CHINA.md)和[语言支持](LOCALIZATION.md)。

## 先选对文件

| 交付物 | 用途 |
| --- | --- |
| `Start.html` | 解压材料包后用浏览器打开。按平台切换申请流程、复制文案和校验值、查看演示图。放大「掉落」后，悬停、聚焦或点按十五件装备中的任意一件可看详情。按 Esc 收起详情，再按一次关闭画面。只有点击官网入口时才会访问外站 |
| `ForeverLens-Store-1.0.0.zip` | 面向两个插件平台的独立安装文件。解压后直接得到 `ForeverLens/ForeverLens.toc` |
| `ForeverLens-512.png` 和 `ForeverLens-400.png` | 1∶1 项目标志，CurseForge 使用 400 × 400 的原创图标，新手盒子可用 512 × 512 版本 |
| `Preview-*.png` | 简中、繁中、英语各八张，共 24 张。使用虚构角色、提交包的 Lua 布局与完整美术。点图可放大，方向键切换，Esc 关闭。每张都标明预览性质。若平台要求游戏实拍，用本包的 /fl demo 和 /fl guide 3349 在客户端重新截图 |
| `LISTING.md` | 英文、简体、繁体介绍，版本更新、图注与审核说明，可直接复制 |
| `SHA256SUMS` | 在上传前校验本地文件。不要把材料文件夹、校验文件或整份材料压缩包当插件上传 |

名称使用 ForeverLens，中文名为无限战纪。作者署名应与实际授权的开发者账号一致。身份、联系方式、条款接受、认领、图片权利和最终提交由账号持有人确认。没有项目 ID 前请勿填写猜测的项目编号。不使用私人账号、下载页或失效的仓库地址充当支持链接。

## 常用字段

- 版本为 `1.0.0`，显示名可用 `ForeverLens 1.0.0 – WoW Forever`。独立插件仅支持 Forever 1.60.1。文件类型为 Release，正式提交前请完成下方的游戏内核对。
- 项目原始代码采用 MIT。平台如提供独立的源码和问题追踪字段，分别填入[代码仓库](https://github.com/NickyLi37/ForeverLens-WoW)和[问题追踪](https://github.com/NickyLi37/ForeverLens-WoW/issues)。不在简介或图片中添加外部下载地址。
- 插件平台只收游戏内插件。战斗地图回放、跨日志分析、HTML 导出和可选模型服务由桌面端或离线网页提供，详细区别见[双端说明](ADDON.md)。

## CurseForge

1. 登录[作者中心的新建项目页](https://authors.curseforge.com/#/projects/create/choose-game)，检索同名作品，核对是否已有自己的项目需要认领。选择 World of Warcraft 的 Addons 类型。若后台将 Forever 作为版本选项，在发布文件时选中。界面步骤以[官方提交说明](https://support.curseforge.com/support/solutions/articles/9000197241-creating-and-submitting-a-project)为准。
2. 建议项目名为 `ForeverLens`，主分类选与战斗统计最接近的条目（如 Combat），候选附加分类以副本、团队为主。按[项目页要求](https://support.curseforge.com/support/solutions/articles/9000199552-project-submission-guide-and-tips)使用原创方形 PNG，本包提供符合[审核规范](https://support.curseforge.com/support/solutions/articles/9000197279-moderation-policies)的 400 × 400 版本。英文名不加版本或渠道后缀。填入英文 Summary 与 Description，第二语言排在英语之后。启用评论或提供能公开访问的反馈入口。
3. 代码、原创图形和自写文字采用 MIT。核实项目许可下拉项与实际权利范围，游戏名称和资料仍归相应权利人。上架版与完整工具使用同一套美术。安装文件只选 Store ZIP，保留包内的 LICENSE 与 NOTICE。项目标志来自 AI 辅助概念后矢量重绘，预览是离线模拟，使用时附上文案中的图注。如后台另问 AI 参与情况，如实说明辅助设计、编码及翻译。参考[审核规范](https://support.curseforge.com/support/solutions/articles/9000197279-moderation-policies)。
4. 在项目的 Files 页上传上表中的 Store ZIP。显示名可用 `ForeverLens 1.0.0 – WoW Forever`。仅选择实际适配的 1.60.1 Forever，核对[平台的 Forever 支持说明](https://blog.curseforge.com/wow-forever-migrate-addons-beta-to-live/)与[在架版本示例](https://www.curseforge.com/wow/addons/forevercore/files/all)。不要勾选正式服、经典旧世或全部版本。没有必装依赖。LibStub、LibDataBroker 和 LibDBIcon 仅在已安装时尝试集成。
5. 填入英文更新说明。核对发布时间与文件类型。需小范围验证时可选 Beta，完成真实客户端验收后再发 Release。按[发布说明](https://support.curseforge.com/support/solutions/articles/9000197241-creating-and-submitting-a-project)，至少一个 Release 文件是项目同步到 CurseForge 客户端的条件。创建空条目不会完成整套上架流程。
6. 查看项目与文件各自的审核状态。被退回时在原项目补正，保留原因、文件 ID、项目 ID 和审核结果。通过后从客户端选择 Forever 分支安装，检查路径、版本、语言与升级是否正常，确认旧设置没有丢失。

[WoW 文件处理器](https://support.curseforge.com/support/solutions/articles/9000210425-curseforge-file-processor-errors-per-game)检查 ZIP 根目录与同名 TOC。本包仅有一个根目录，大小写固定，Lua 源码可读，无嵌套压缩包、外部下载链接和可执行文件。另见[代码与文件安全规范](https://support.curseforge.com/support/solutions/articles/9000305672-code-and-file-safety-policy)。本地预检不能保证审核通过。

## 国内平台

[国内作者流程](CHINA.md)给出入口与可复制的问询模板。新手盒子可先做作者认证和基础信息，再通过「我发布的」上传首个版本。黑盒工坊、网易 DD 暂时只确认公开的插件管理或分发入口。先查询有无同名作品，向官方确认直传、上游收录与认领方式，避免双重维护。

## 发布前逐项验收

- [ ] 核对账号归属、展示名、反馈渠道、版本及许可。查看[暴雪插件政策](https://us.forums.blizzard.com/en/wow/t/ui-add-on-development-policy/24534)与[国服专项治理公告](https://wow.blizzard.cn/news/20260924/43790_1314928.html)。插件免费独立运行，源码可读，无广告、付费解锁或游戏内捐赠入口。
- [ ] 核对[国服无限团本治理总则](https://wow.blizzard.cn/news/20261208/43836_1322233.html)。合规复盘与伤害、治疗统计有明确说明。不要据此推导某个插件已获官方认证。不得用非官方数据筛选、招募或考评团员。未经许可不传输、保存或分享其他玩家的数据。界面隐藏姓名不改变原始文件。
- [ ] 在独立测试目录解压 ZIP。先备份现有同名插件，退出游戏后安装到 `_forever_/Interface/AddOns/ForeverLens/`。检查角色选择页名称和版本。测试简中、繁中、英文以及拟上线地区的实际客户端渲染，先用 /fl lab 核对图标与边线，再确认 /fl demo、/fl guide、/fl logs、/fl settings、速览卡、缩放、小地图和重载。用 /fl guide 3349 查看「掉落」，在 /fl guide 227 切换「装备」和「其他」，确认达拉然城只列出 8 场，最后一位是大法师之影。输入 /fl guide 3312 应回到副本列表。检查物品图标、客户端语言和悬停提示。
- [ ] 检查手动开关、进出本、已在本内登录、重载、其他插件正在记录的情况。实测战斗受限时无报错，脱战后再读战斗统计，缺项有提示。确认插件不上传数据、不持久化成员战报。仅使用获准数据。
- [ ] 用单体版获取游戏内演示截图，关闭聊天、提示与可能含身份信息的其他窗口。不要把私测包或个人复盘截图发给审核。
- [ ] 分平台记录下方信息，保留上一个已实测的 Store ZIP。若新版本有问题，按平台规则撤销或停用相应文件，发布一个带新版本号的修复包。回退时选择已验证的插件单体包。

| 平台 | 状态 | 项目 ID / 作品链接 | 文件版本 / SHA-256 | 更新来源与审核反馈 |
| --- | --- | --- | --- | --- |
| CurseForge | 未提交 | 待创建或认领 | 待上传 | 手动上传 |
| 新手盒子 | 未提交 | 核对认证状态 | 待上传 | 手动上传或作者 CLI |
| 黑盒工坊 | 未提交 | 待核实 | 待定 | 先确认作者入口 |
| 网易 DD | 未提交 | 待核实 | 待定 | 先确认发布权限 |

## 构建与开源准备

在有 Node 22.18+、Python 3.11+、lupa 2.x 和浏览器的仓库中运行 `npm ci` 与 `npm run submission:kit`。预览默认使用本机 Edge，也可通过 `FL_BROWSER` 指定 Chromium 内核浏览器路径。仅打包和测试可用 `npm run submission`。同版本已有输出时请先保留该目录再构建。脚本不会触发上传。

构建目录为 `release/ForeverLens-1.0.0-submission/`。构建器核对完整美术的文件摘要，从原图生成游戏纹理，去掉桌面端引导与对应译文，核对清单、版本、许可与署名文件。随后重新解压 ZIP，运行 Lua 测试并生成展示图。桌面程序、HTML、模型服务、账号设置、原始日志和测试数据文件不进入插件。

完整检查可在新检出中执行 `npm run submission:kit -- --all-locales` 和 `npm run test:submission`。前者在解压出的插件上检查十种客户端语言、三档缩放与深浅主题，后者断网检查本材料页各平台、复制、预览和下载链接。使用 `npm run submission` 快速检查时不生成预览图和 `Start.html`。

参阅[掉落资料和核对方式](LOOT.md)与[开源检查清单](OPENSOURCE.md)。本次准备保留完整美术，[公开仓库](https://github.com/NickyLi37/ForeverLens-WoW)从审核后的 1.0.0 快照开始，历史测试内容单独保留。提交任一平台前，复核展示说明、授权范围与反馈渠道。
