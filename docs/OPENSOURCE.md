# 公开源码与素材归属 · Open source

[ForeverLens-WoW](https://github.com/NickyLi37/ForeverLens-WoW) 从 1.0.0 的完整源码快照开始。此前内部版本的提交历史、标签、测试附件和个人资料均不在公开仓库中。

## 代码、素材和贡献

- 原创代码、原创插画和文字采用 [MIT](../LICENSE)。请保留版权和许可声明。[第三方许可](../licenses/THIRD_PARTY.md)、[插件署名](../addon/ForeverLens/NOTICE)与 [WoWSims 许可](../licenses/WoWSims-MIT)单独列出。
- 《魔兽世界》游戏美术、角色肖像、地图、图标、名称和商标保留原权利归属。源码的 MIT 授权不覆盖第三方素材。请看[素材来源](../licenses/ASSETS.md)、[原版及扩展横幅](BANNERS.md)、[楼层地图](MAPS.md)与[掉落资料](LOOT.md)。
- 仓库包含可离线构建的素材和虚构战斗样例。提交修复时请使用合成样例，按[贡献指南](../CONTRIBUTING.md)复现。安全问题请用[私密报告渠道](../SECURITY.md)。

## 每次发布

1. 检查当前仓库、待推送的所有提交和标签。作者与提交邮箱只用 GitHub 提供的 [noreply 地址](https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-personal-account-on-github/managing-email-preferences/setting-your-commit-email-address)，`npm run preflight` 会检查本机设置，以及公开仓库 main 分支上还没有的提交，并给出改正命令。只推已审核的分支和对应标签。
2. 执行 `npm run preflight` 核对暂存快照，再检查源码压缩包、演示数据、图片和附件。检查安装包的签名状态与校验值。不要将本地导出的 HTML、原始日志、插件设置文件、账号、凭据和未脱敏截图放入仓库或附件。
3. 在干净目录复现[构建与测试](../TESTING.md)。按[发行说明](RELEASE.md)核对各文件，再按[上架工作单](SUBMISSION.md)分别检查平台文案、图标与单体包。

## Distribution

The public repository begins with a reviewed 1.0.0 snapshot. MIT applies to the project's original code, graphics and writing. Game imagery, names, trademarks and third-party references remain with their respective owners. See [asset attribution](../licenses/ASSETS.md) and [third-party notices](../licenses/THIRD_PARTY.md) before reuse. Share only synthetic examples in public reports.
