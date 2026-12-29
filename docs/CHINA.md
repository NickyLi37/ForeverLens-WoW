# ForeverLens 无限战纪 国内插件平台投稿指南

对应正式版本 `1.6.1`（整理日期：2026-12-29）。公开入口已核实，作者后台实际菜单与审核权限以登录后的页面为准。

| 平台 | 现状 | 下一步 |
| --- | --- | --- |
| 新手盒子 | [创作者中心](https://www.wclbox.com/creator)支持作者自传，[魔兽插件库](https://www.wclbox.com/games/1?version=9)已有「无限」分类 | 完成作者认证后建条目并传包 |
| 黑盒工坊（小黑盒） | [官网](https://workshop.xiaoheihe.cn/)支持无限服插件管理 | 在客户端查作者入口及是否有同名条目 |
| 网易 DD | [魔兽插件库](https://dd.163.com/wow/plugin)可筛选「无限服 → 用户发布」 | 在客户端确认新作者发布入口 |

## 提交材料速查

- **名称与简介**：名称填「ForeverLens 无限战纪 - 战斗日志复盘工具」，简介可直接从[上架文案](LISTING.md)复制。
- **版本与分类**：选「魔兽世界 → 无限」，分类建议选「副本&团队」或「职业战斗」。版本号填 `1.6.1`，目标客户端为无限服 1.60.1（Interface 16001、16002），与 [ForeverLens.toc](../addon/ForeverLens/ForeverLens.toc) 和[更新记录](../CHANGELOG.md)一致。
- **上传文件**：只传[上架工作单](SUBMISSION.md)里的 `ForeverLens-Addon-1.6.1.zip`，解压后直接得到 `ForeverLens/` 及按需加载子插件 `ForeverLens_Journal/`、`ForeverLens_BiS/`。别把桌面安装包、离线网页或整个作者资料包传上去。
- **预览图**：打开 `Start.html` 切换平台和语言挑图，也可直接选 `Preview-*.png`。如平台要求游戏实拍图，进游戏敲 `/fl demo` 和 `/fl guide 3349` 截就行（命令见[使用指南](ADDON.md)）。
- **审核时可以说明的事实**：免费，原创代码按 [MIT](../LICENSE) 开源，没有广告和付费内容。插件不联网，不给玩家打分，不做招募筛选，不公布个人排名以外的评价。日志只写在玩家自己的电脑上，导出的文件默认不含姓名。设置页有两个可复制的网址（NGA 主帖和 GitHub 发布页），插件不会打开网页。
- **上传前自己先读**：[国服插件公告](https://wow.blizzard.cn/news/20260924/43790_1314928.html)和[无限团本治理总则](https://wow.blizzard.cn/news/20261208/43836_1322233.html)。是否允许以官方解释为准，本项目不替官方下结论。
- **游戏内与桌面端的边界**：游戏内展示客户端统计和玩家手动导入的明细。点击发送的战斗建议不带姓名。首位进团本默认仅自己可见，只有选「团队」且未隐藏成员名时，才会自动向团队频道发送进本者姓名和副本名。按人统计失误、跨场累计和手工判定只在桌面端，默认不含姓名。两边都没有分数、等级或及格线。改动界面时保持这条边界。

## 新手盒子

官方[创作者指南](https://icn20h1p5kg6.feishu.cn/wiki/Xd1SwSGKuix8FTkiHT7cVAlfnNh?from=from_copylink#AHhkdrnlOoVfVvx7ZLkcgCJUnGb)里有专门的「魔兽世界发布流程」。

1. 先看[创作者协议](https://www.wclbox.com/creator-agreement)，登录[创作者中心](https://www.wclbox.com/creator)，按[认证说明](https://icn20h1p5kg6.feishu.cn/wiki/Xd1SwSGKuix8FTkiHT7cVAlfnNh?from=from_copylink#NTP7d935AoJlLlxkPnQctZatnNc)点头像完成「作者认证」。
2. 参考[发布插件示例](https://icn20h1p5kg6.feishu.cn/wiki/Xd1SwSGKuix8FTkiHT7cVAlfnNh?from=from_copylink#D8TJd4VyOohJ3cx1BTXcqxJvnKb)，在客户端「魔兽世界 → 插件库」点「发布」建作品页。要是看不到发布按钮，去[联系与反馈](https://www.wclbox.com/contact)申请开通上传权限。
3. 参考[上传新版示例](https://icn20h1p5kg6.feishu.cn/wiki/Xd1SwSGKuix8FTkiHT7cVAlfnNh?from=from_copylink#N09FdNUEloKBbrx3X3BcTQOhnbg)，进「我发布的 → 对应作品 → … → 发布新版」，填 `1.6.1`、选无限服 1.60.1 并上传 `ForeverLens-Addon-1.6.1.zip`。
4. 过审后在[无限插件库](https://www.wclbox.com/games/1?version=9)搜一下名称，从客户端装一遍确认目录和版本号都对。

后续更新也可用官方 [CLI 工具](https://www.npmjs.com/package/%40newbeebox/newbeebox-creator-center-cli?activeTab=readme)（`ncc wow addons init --id <项目ID>`、`ncc wow addons push --dry-run`），注意别把令牌提交进仓库。

> 你好，我是「ForeverLens 无限战纪」插件的作者，打算在新手盒子发布一款免费开源的魔兽世界无限服单体插件。请问怎么开通插件上传权限？另外「发布新版」里如果还没列无限 1.60.1 该选哪一项，图标和安装包有什么规格要求？插件设置里有两个可复制的网址（NGA 主帖和 GitHub 发布页），不会自动打开网页，这样可以上架吗？谢谢！

## 小黑盒与黑盒工坊

[黑盒工坊](https://workshop.xiaoheihe.cn/)支持无限服插件管理（注意[开放平台工坊小程序文档](https://docs.xiaoheihe.cn/hb_sdk/guide/)不是魔兽单体插件流程，别看混了）。

1. 在工坊客户端切到魔兽世界无限服，搜 `ForeverLens` 和「无限战纪」，确认没有被人抢先收录或建重。
2. 看看客户端里有没有原创作者上传入口（[无限服作者发布参考](https://wx-wow.com/index.html?v=572)）。
3. 找不到上传入口的话，走客户端客服或反馈询问（见[小黑盒客服说明](https://api.xiaoheihe.cn/account/heybox_pc_privacy_introduce/?page_type=1)），问清楚是直接传 ZIP 还是认领/同步已有项目。

> 你好，我想在黑盒工坊的魔兽世界无限服上架一款免费原创插件「ForeverLens 无限战纪」。请问个人作者可以直接上传 ZIP 包吗，还是需要先认领或绑定同步？插件设置里有两个可复制的网址（NGA 主帖和 GitHub 发布页），不会自动打开网页，是否接受？方便给一下发布入口和版本选择说明吗，谢谢！

## 网易 DD

1. 打开[网易 DD 官网](https://dd.163.com/)或[魔兽插件库](https://dd.163.com/wow/plugin)，切到「无限服 → 用户发布」看看同类 1.60.1 插件。
2. 搜一下 `ForeverLens` 和「无限战纪」，确认无重复条目（注意「字符串库」「配置分享」不是单体插件入口）。
3. 客户端内找作者发布入口；目前[帮助中心](https://dd.163.com/faq)没有普通作者的详细文档（[BGLite 活动](https://wow.blizzard.cn/news/20260825/40565_1312084.html)仅限指定项目），找不到就直接通过 DD 反馈询问。

> 你好，我在网易 DD「魔兽插件 → 插件库 → 无限服 → 用户发布」看到有玩家插件。请问免费原创插件「ForeverLens 无限战纪」怎么申请作者权限并上传首个版本？支持直接传 ZIP 包吗？插件设置里有两个可复制的网址（NGA 主帖和 GitHub 发布页），不会自动打开网页，是否接受？谢谢！

## NGA 主帖

插件和桌面端都把国内玩家指到[主帖](https://bbs.nga.cn/read.php?tid=48155549)，文字里写的是「获取渠道」一节。NGA 的帖子没有可以定位到段落的链接，所以：

1. 首楼保留名为「获取渠道」的小节，放在更新记录前面，让人一打开就能看到。
2. 发布新版后先更新首楼的版本号、下载链接和校验值，再改其他平台。
3. 帖子换地址时，改 `addon/ForeverLens/Links.lua` 和 `scripts/preflight.mjs`、`scripts/submission.py` 里的同一条，重新打包。

## 上架后自检

记一下各平台的项目 ID、公开链接、版本号和审核状态。过审后建议从平台客户端下载装一次，确认 `_forever_/Interface/AddOns/` 下并列放着 `ForeverLens`、`ForeverLens_Journal` 和 `ForeverLens_BiS`。进游戏运行 `/fl status` 和 `/fl demo`，再按[测试清单](../TESTING.md)核对实机表现。
