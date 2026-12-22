# ForeverLens 1.0.0 上架文案

以下文案对应单体版 `ForeverLens-Store-1.0.0.zip`。CurseForge 先放英语，中文按需附在后面。国内平台可直接复制简体中文。图注用于明确离线预览与游戏截图的区别。

## English

### Project name

ForeverLens

### Summary

Auto-log raids and dungeons in WoW Forever. Review deaths, interrupts and healing after combat, or look up boss loot.

### Description

Who took the last hit? Which spell got interrupted? Open /fl after a boss pull, pick a fight and click a player. You can also type /fl demo outside combat to try a sample report. Type it again to leave the demo.

- Before a run, check /fl status. Automatic logging can start when you enter a raid or dungeon. You can turn it off in settings.
- After a boss fight, a short summary stays on screen for 15 seconds. Turn it off if you prefer to open reports yourself.
- Switch between damage, healing, damage taken, interrupts, dispels and deaths. Open a player's row for the breakdown. Fights are grouped by instance for the current session.
- Browse 267 encounters with /fl guide. Read the tank, healer or damage tips, then open /fl loot to see drops and item tooltips.
- Choose a light or dark theme, adjust the panel scale and hide player names. The addon follows your game language.

For World of Warcraft: Forever 1.60.1 only. No extra app, library or account is required. Reports use the combat segments and details the game exposes after combat. If a segment cannot be matched reliably, the addon keeps the result and identifies the missing statistics.

The game saves combat logs on your computer. The addon does not upload them. Hiding names on screen leaves the original log unchanged. Ask your group before sharing player data. This tool is for reviewing a fight, with no player scores or recruiting filters.

### Changelog

1.0.0 · First public release for WoW Forever 1.60.1

- Start logging automatically in dungeons and raids. Check the current state with /fl status.
- Review boss fights by instance, open a player's spell breakdown and inspect deaths after combat.
- Retry delayed combat segments and keep unmatched results separate.
- Browse boss strategies by role and look up loot with /fl guide and /fl loot.

### Preview caption

Offline preview of the actual addon layout using fictional data. Fonts and spacing may differ in the game. Some scenery was extended with AI. The project mark was redrawn as a vector from an AI-assisted concept.

## 简体中文

### 插件名

无限战纪 ForeverLens

### 一句话简介

进本自动记日志，脱战看伤害、治疗和阵亡经过。输入 /fl guide 查首领打法，/fl loot 查掉落。

### 详细介绍

刚才谁先倒下？最后一下中了什么技能？那次读条有没有人打断？脱战后输入 /fl，选中刚打的那一场，点队员名字就能看明细。想先试试，输入 /fl demo 打开示例，再输一次退出。

- 开打前用 /fl status 检查记录状态。进入团本或地下城时可自动开始记录，也可以在设置里关闭。
- 首领战结束后，屏幕右侧会显示一张战报，15 秒后收起。不想弹窗可以单独关掉。
- 打开「全部场次」，按副本翻看本次游戏里的首领战。伤害、治疗、承伤、打断与驱散、阵亡都能单独查。
- /fl guide 收录 267 场遭遇，按坦克、治疗和输出查看分工。/fl loot 查装备、配方和特殊奖励，鼠标移到物品上看属性。
- 界面跟随游戏语言，支持深浅主题、隐藏队员姓名和 70% 到 135% 的窗口缩放。

仅适用《魔兽世界：无限》1.60.1，免费，可独立运行。战报取决于游戏在脱战后提供的统计。遇到延迟会重试，无法确认场次时保留战斗结果并提示缺项。

日志由游戏写在本机，插件不会上传。界面隐藏姓名后，原始日志仍包含角色信息。分享前请征得队友同意。仅供战术复盘，不提供个人评分或招募筛选。

### 版本更新

1.0.0 · 首个公开正式版，适配无限服 1.60.1

- 进本可自动记录战斗，/fl status 查看当前状态。
- 首领战后按副本和场次查战报，点成员看技能明细和阵亡经过。
- 客户端统计延迟时自动重试，无法确定归属的分段单独提示。
- /fl guide 查职责攻略，/fl loot 查掉落和物品属性。

### 预览图注

插件界面按实际 Lua 布局离线渲染，角色和战斗数据均为虚构。字体和缩放以游戏内为准。部分场景用 AI 拓展画幅，项目标志由 AI 辅助构思后手工矢量重绘。

## 繁體中文

### 外掛名稱

無限戰紀 ForeverLens

### 簡介

進入副本時自動記錄戰鬥，脫戰後檢視戰報與陣亡經過。輸入 /fl guide 查詢首領掉落、攻略與職責。

### 功能說明

首領戰結束後會彈出速覽卡，15 秒後自動收起。選一場戰鬥，點選隊員，檢視用戶端提供的傷害、治療、承傷、斷法、驅散與陣亡紀錄。輸入 /fl guide 查詢坦克、傷害輸出與治療的分工，切到「掉落」查看裝備、配方與特殊獎勵。收錄 267 場首領戰的 1,715 種物品，涵蓋所有 23 位團隊副本首領。達拉然城列出 8 場首領戰。將游標移到物品上即可檢視詳細資訊。輸入 /fl logs 查看本機紀錄檔的位置。

適用於 World of Warcraft: Forever 1.60.1。可免費獨立使用。介面跟隨遊戲語言，支援深淺色主題。戰鬥期間受遊戲限制，脫戰後更新。外掛不會上傳戰鬥紀錄。隱藏姓名只影響介面，分享前請先取得所需許可，請勿用戰報篩選或考評團員。

## 审核与支持

### Reviewer note

Extract the ZIP directly into Interface/AddOns for WoW Forever. It contains one ForeverLens folder with readable Lua, artwork and notices. Outside combat use /fl demo, /fl guide 3349 and /fl logs. The game writes its own combat logs. Per-character settings keep preferences and a logging flag for UI reloads. LibStub, LibDataBroker and LibDBIcon integrations are optional. No desktop program, external download link or player log is included. Code, translations and some artwork used AI assistance. Game imagery and trademarks remain with their respective owners.

### 中文审核备注

单体版解压后只有 ForeverLens 文件夹，内含可读 Lua、图像与署名。脱战后输入 /fl demo 查看示例，/fl guide 3349 查首领，/fl logs 查记录说明。日志由游戏客户端写入本机。插件仅保存角色设置与界面重载时的日志开关标记。无必装前置库，包内不含桌面程序、外部下载链接或个人战报。代码、翻译和部分图像有 AI 辅助，游戏素材与商标归各自权利人。

### 问题反馈模板

请提供游戏版本与语言、插件版本、触发步骤、期望结果和实际现象。掉落问题请注明首领和物品编号。若有 Lua 报错，请附第一段报错文字。可先用 /fl status 核对日志状态。请勿公开账号、完整战斗日志、SavedVariables、角色标识或未遮挡的队友信息。
