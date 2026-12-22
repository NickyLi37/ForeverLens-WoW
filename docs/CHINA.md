# 无限战纪 ForeverLens 国内插件上架指南

核实日期为 2026 年 12 月 22 日。公开页面已核对。作者后台需要登录，按钮位置、审核和上传权限以账号实际显示为准。

| 渠道 | 已核实 | 建议下一步 |
| --- | --- | --- |
| 新手盒子 | [创作者中心](https://www.wclbox.com/creator)支持作者发布，[魔兽世界插件库](https://www.wclbox.com/games/1?version=9)有「无限」分类 | 核对作者认证，再建条目并上传版本 |
| 小黑盒 · 黑盒工坊 | [黑盒工坊官网](https://workshop.xiaoheihe.cn/)明确支持无限服，客户端可以管理插件 | 在工坊内确认作者入口及已有条目的认领方式 |
| 网易 DD | [魔兽插件库](https://dd.163.com/wow/plugin)已可筛选「无限服 → 用户发布」 | 在客户端核实作者权限和首次发布入口 |

## 准备安装文件和展示资料

- **名称与简介**可填「无限战纪 ForeverLens」和「进本自动记录，脱战后看战报和阵亡经过。输入 /fl guide 查首领掉落、打法和职责。」
- **版本与分类**建议选「魔兽世界 → 无限」，按可选项选择「副本&团队」或「职业战斗」。插件版本填 `1.0.0`，目标为游戏 1.60.1、Interface 16001、Camelot。插件版本另取自 [ForeverLens.toc](../addon/ForeverLens/ForeverLens.toc) 的 `Version`，与文件名、[更新说明](../CHANGELOG.md)对齐。若版本选项缺失，先询问平台。
- **文件**仅使用[上架工作单](SUBMISSION.md)所列的 `ForeverLens-Store-1.0.0.zip`，解压后应直接得到 `ForeverLens/ForeverLens.toc`。用独立目录试解压。排除桌面安装器、离线网页、原始素材目录、个人日志、账号配置和开发凭据。
- **展示素材**打开 `Start.html`，切到平台与语言后选图。概览、伤害、打断与驱散、阵亡、场次、攻略、掉落、本地日志均由同一份插件安装包离线渲染。选「查看原图」核对后保存。实拍可用 `/fl demo` 和 `/fl guide 3349`，保留[操作指南](ADDON.md)备查。只填写外部可访问的项目、说明或反馈链接。
- **作者与权利**备好作者名、可公开的联系方式、项目归属证明和[自有代码许可](../LICENSE)。单独核对第三方素材的分发范围。遵循[国服运营团队的插件公告](https://wow.blizzard.cn/news/20260924/43790_1314928.html)，免费提供插件，不绑定付费权限，不在插件中放广告或引导捐赠，保护玩家隐私。

- **数据边界**参照[国服无限团本治理总则](https://wow.blizzard.cn/news/20261208/43836_1322233.html)。只用于合规的战后复盘，不做玩家评级、招募筛选或未经许可的数据传输及存储。可直接复制[中英文上架文案](LISTING.md)。

## 新手盒子

官网的[创作者指南](https://icn20h1p5kg6.feishu.cn/wiki/Xd1SwSGKuix8FTkiHT7cVAlfnNh?from=from_copylink#AHhkdrnlOoVfVvx7ZLkcgCJUnGb)单列「魔兽世界发布流程」。其他游戏的模组打包步骤可跳过。

1. 阅读[创作者协议](https://www.wclbox.com/creator-agreement)，进入[创作者中心](https://www.wclbox.com/creator)。按[作者认证说明](https://icn20h1p5kg6.feishu.cn/wiki/Xd1SwSGKuix8FTkiHT7cVAlfnNh?from=from_copylink#NTP7d935AoJlLlxkPnQctZatnNc)从头像进入「作者认证」，按页面要求填写真实资料。有自营媒体时可附主页。
2. 按[发布插件示例](https://icn20h1p5kg6.feishu.cn/wiki/Xd1SwSGKuix8FTkiHT7cVAlfnNh?from=from_copylink#D8TJd4VyOohJ3cx1BTXcqxJvnKb)，在客户端「魔兽世界 → 插件库」打开「发布」，先提交作品基本信息。看不到发布入口时，通过[联系与反馈](https://www.wclbox.com/contact)请求开通插件上传权限。
3. 按[上传插件示例](https://icn20h1p5kg6.feishu.cn/wiki/Xd1SwSGKuix8FTkiHT7cVAlfnNh?from=from_copylink#N09FdNUEloKBbrx3X3BcTQOhnbg)，进入「我发布的 → 对应作品 → … → 发布新版」，填写插件版本、选择支持的游戏版本、选择文件，再核对并提交。首个文件和后续更新都走这一步。
4. 在[无限插件库](https://www.wclbox.com/games/1?version=9)按中英文名查找并核对版本。指南里的旧版截图没有展示无限服选项，提交时以作者后台为准。包大小、图片规格、审核时间仍需现场核实。

可选的命令行方式见 [新手盒子创作者中心 CLI 文档](https://www.npmjs.com/package/%40newbeebox/newbeebox-creator-center-cli?activeTab=readme)。已有条目可在专用插件副本中用 `ncc wow addons init --id <项目ID>` 关联，随后用 `ncc wow addons push --dry-run` 预检待发文件。只对已获授权的账号和条目操作。切勿把令牌放入仓库、安装包或反馈消息。

> 你好，我是「无限战纪 ForeverLens」的开发者，准备在魔兽世界无限服发布免费单体插件。请问如何开通插件上传权限？若「发布新版」中没有无限 1.60.1，应该选择哪个选项？也请告知文件和图片规格，谢谢。

## 小黑盒与黑盒工坊

[黑盒工坊](https://workshop.xiaoheihe.cn/)是小黑盒出品的魔兽插件工具。官网展示了插件、WA、配置同步和备份功能。[小黑盒开放平台的工坊小程序](https://docs.xiaoheihe.cn/hb_sdk/guide/)面向 Web 应用，不能据此套用小程序的上架规则。小黑盒社区攻略可用于介绍插件，投稿后仍需单独核实插件库收录状态。

1. 从官网进入工坊客户端，选择魔兽世界无限服，分别搜索 `ForeverLens` 与「无限战纪」。如有同名条目，记录页面和现有作者，先核实归属。
2. 在客户端核实原创单体插件的作者管理入口。[其他无限服插件作者的发布记录](https://wx-wow.com/index.html?v=572)可佐证存在作品分发。官网公开页未列出完整的新作者申请流程、可直接上传的包格式、审核周期或第三方项目同步规则。
3. 若找不到作者入口，通过客户端的在线客服或意见反馈询问（[小黑盒公开说明](https://api.xiaoheihe.cn/account/heybox_pc_privacy_introduce/?page_type=1)可定位客服渠道）。若支持直接上传，按工坊提示提供插件包。若要求认领或同步，先核对上游项目 ID、同步范围、更新方式与取消授权方式。配置备份只用于保存玩家设置。

> 你好，想在黑盒工坊的魔兽世界无限服发布免费原创单体插件「无限战纪 ForeverLens」。请问作者能否直接上传 ZIP，还是需要认领或授权同步已有项目？烦请提供入口、版本选择和后续更新方式，谢谢。

## 网易 DD

1. 从[网易 DD 官网](https://dd.163.com/)进入「魔兽插件」，或者直接打开[魔兽世界插件库](https://dd.163.com/wow/plugin)。本次在公开页面实际从「正式服」切到「无限服」，再选「用户发布」，可以看到玩家作品。无限服列表也有适配 1.60.1 的插件。
2. 在「插件库」查询 `ForeverLens` 和「无限战纪」，记录是否已有同名条目。「用户发布」是结果筛选项。「字符串库」「配置分享」是其他资源类型，均无法代替单体插件发布。
3. 从官网获取客户端，在魔兽插件区核实有无作者管理入口。核查时[帮助中心](https://dd.163.com/faq)未见普通作者完整上架说明。国服曾有 [BGLite 专项开发活动](https://wow.blizzard.cn/news/20260825/40565_1312084.html)，该活动只涉及指定插件，不能据此确定普通作者的报名入口。
4. 若客户端没有发布入口，通过 DD 内的帮助或反馈渠道询问。首次上传权限、网页或客户端提交流程、第三方同步授权、文件与图片规格、审核时间均待平台确认。

> 你好，我在网易 DD「魔兽插件 → 插件库 → 无限服 → 用户发布」看到了作者作品。请问免费原创单体插件「无限战纪 ForeverLens」如何申请作者权限并发布首个版本？可以直接上传插件包吗？若已收录其他来源的版本，如何认领、更新并避免重复条目？谢谢。

## 每次发布后核对

保存平台、项目 ID、作品地址、发布账号、版本号、上传文件校验值、上游来源和审核状态。若使用平台同步，记录授权范围并核实是否还需手动更新。暂未查到三家都能自动同步 GitHub Release 或 CurseForge 的官方依据。

从玩家端按「无限服」查找作品，在干净环境验证首次安装和覆盖升级。确认安装路径是 `_forever_/Interface/AddOns/ForeverLens/`，用 `/fl status` 读版本，用 `/fl demo` 看战报。退出演示后按[测试清单](../TESTING.md)验证实机记录、脱战更新和原有设置保留。
