# ForeverLens 无限战纪 1.0.2 上架文案

以下文案对应独立插件包 `ForeverLens-Store-1.0.2.zip`。CurseForge 优先填英文，国内平台（新手盒子等）直接用简体中文。商店正文已去掉 Markdown 星号与反引号，纯文本输入框直接粘贴即可。

## English

### Project name

ForeverLens - Combat Log & Raid Review

### Summary

Auto-log raids and dungeons in WoW Forever, review post-fight meters, deaths, interrupts and dispels, or look up boss guides and loot in game.

### Description

ForeverLens is a lightweight, standalone combat log and post-fight review addon built for World of Warcraft: Forever (1.60.1).

No more realizing after raid night that combat logging was off, or guessing what killed the tank right after a wipe. Open /fl after combat to inspect the pull, or check boss tactics and loot tables without leaving the game.

Key Features
- Auto Combat Logging: Starts logging automatically when you enter a dungeon or raid (and only stops logs it started). Check status anytime with /fl status, or toggle it per character in settings.
- Post-Boss Glance Card: Shows a quick summary on the right side of your screen for 15 seconds after a boss pull. Can be set to wipes only or turned off.
- Full Post-Combat Report (/fl): Browse Damage, Healing, Damage Taken, Interrupts & Dispels, and Deaths across every pull in your session, grouped by instance. Click any player for their spell breakdown and death recap.
- Boss Guides & Loot (/fl guide, /fl loot): Covers 267 raid and dungeon bosses with Tank, DPS, and Healer notes plus 1,682 drops with native game tooltips on hover.
- Customizable UI: Follows your game client language across 10 locales, with Dark/Light themes, 70%-135% scaling, hide-names mode, and an optional minimap icon (/fl icon).

Try It Right Away
Type /fl demo outside combat to load a sample boss report and test the layout (type /fl demo again to exit).

Notes & Compatibility
- Built for WoW Forever 1.60.1 and already marked for 1.60.2 (Interface 16001 and 16002). Standalone, with no external app, account, or required libraries.
- Post-combat stats rely on the data the game client exposes after combat ends. If the client updates late, the addon refreshes automatically without mixing pulls.
- Combat logs stay locally on your PC and are never uploaded. Built for raid review only, with no player scoring or recruitment filters.

### Changelog

1.0.2

- Boss kills and wipes are recognized again. The game client writes "(!) " before the names of boss fights, which hid every result, emptied the wipe list and removed the loot button.
- Names stay in a report after members leave the group.
- Deaths show the health before each hit in numbers and percent, which creature dealt it, and the game's own names for falls and lava.
- Clearer ranks, and bars no longer run through the numbers.
- 33 patterns that only vendors sell were removed from the loot, and six raid guides were corrected.

1.0.0 - First public release for WoW Forever 1.60.1

- Added automatic dungeon and raid combat logging with /fl status and per-character toggle.
- Added post-combat boss glance card and full /fl report panel (Overview, Damage, Healing, Damage Taken, Interrupts & Dispels, Deaths).
- Added /fl guide and /fl loot covering 267 bosses and 1,715 drops with role tips and native tooltips.
- Added /fl demo sample mode, Light/Dark themes, 70%-135% UI scaling, and 10-locale client support.

### Preview caption

Rendered with built-in demo data; in-game fonts and scaling follow your client. Background art extensions and initial icon concept used AI assistance.

## 简体中文

### 插件名

ForeverLens 无限战纪 - 战斗日志复盘工具

### 一句话简介

进本自动开战斗日志，打完 Boss 直接看伤害、治疗、打断与死因，内置全副本分职责攻略和掉落查询。

### 详细介绍

ForeverLens 无限战纪是一款专为《魔兽世界：无限》（1.60.1）做的免费独立插件，把自动记日志、战后复盘、Boss 攻略和掉落查询整合在一个轻量面板里。

装好插件后，脱战输入 /fl demo 可以先用演示数据体验一圈（再输一次退出）。

主要功能
- 进本自动记日志：进入团本或五人本自动开始记录战斗日志（出本只关自己开启的那段），随时可用 /fl status 查看记录状态，也能按角色单独开关。
- 战后速览卡：打完 Boss 屏幕右侧会自动弹出一张简明战报，15 秒后自动收起；不想弹窗可在设置里改成仅灭团弹出或关闭。
- 六页详细战报（/fl）：按副本和场次翻看本次游戏的每一把 Boss 战，包含概览、伤害、治疗、承伤、打断与驱散、阵亡。点队员名字就能直接查技能明细和倒地前 5 秒经过。
- 全副本攻略与掉落（/fl guide / /fl loot）：内置 3 个团本和 29 个五人本共 267 个 Boss 的坦克/输出/治疗分职责要点，以及 1,682 件掉落装备和配方，鼠标移上去直接看游戏原生属性提示。
- 外观与细节：自动跟随客户端语言，支持深色/浅色主题、70%-135% 窗口缩放、隐藏队员姓名和小地图图标开关（/fl icon）。

说明
- 适配《魔兽世界：无限》1.60.1，并已标注 1.60.2（Interface 16001、16002），无必装前置库，免费独立运行。
- 战报数据来自游戏脱战后开放的统计接口，客户端延迟返回时会自动刷新，不会把上一把的数据串进来。
- 日志全部由游戏保存在你本机，插件绝不上传任何数据，也不做个人评分或招募筛选。

### 版本更新

1.0.2

- 首领战的击杀和未击杀恢复正常。客户端会在首领战名字前加「(!) 」，旧版因此认不出来：「只看未击杀」的列表是空的，「看掉落」按钮也不出现。
- 队友退组后，战报里的名字不再丢失。
- 阵亡页写明受击前的生命和百分比、是哪个怪打的，摔死和岩浆也写明死因。
- 名次更清楚，色条不再穿过数字。
- 去掉 33 张只有商人出售的图纸，更正 6 篇团本攻略。

1.0.0 首个公开正式版（适配无限服 1.60.1）

- 支持进团本与五人本自动开启战斗日志，可用 /fl status 检查记录状态。
- 新增打完 Boss 战后速览卡与 /fl 完整战报（伤害、治疗、承伤、打断驱散、死亡详情）。
- 新增 /fl guide 分职责攻略与 /fl loot 掉落查询，覆盖 267 个副本 Boss 与 1,715 件物品。
- 支持 /fl demo 演示模式、深浅主题切换、70%-135% 界面缩放与隐藏队友名字。

### 预览图注

以上预览图使用内置演示数据渲染，游戏内实际字体和缩放以客户端为准。部分背景画幅扩展及标志初稿使用了 AI 辅助。

## 繁體中文

### 外掛名稱

ForeverLens 無限戰紀 - 戰鬥紀錄複盤工具

### 簡介

進副本自動記錄戰鬥日誌，打完首領直接檢視傷害、治療、斷法與死亡回放，並內建全副本職責攻略與掉落查詢。

### 功能說明

專為《魔獸世界：無限》（1.60.1）製作的免費獨立外掛。進團隊副本或地城時自動開啟戰鬥紀錄，輸入 /fl demo 即可在非戰鬥狀態先用示範戰報體驗介面。

- 自動紀錄與戰後速覽：首領戰結束後右側會彈出速覽卡（15 秒自動收起，可於設定關閉），輸入 /fl status 可隨時確認日誌狀態。
- 完整戰報（/fl）：依副本與場次檢視傷害、治療、承傷、斷法、驅散與陣亡細節，點選隊員即可查看技能構成與倒地前 5 秒經過。
- 首領攻略與掉落（/fl guide / /fl loot）：收錄 267 位團本與地城首領的坦克、輸出、治療分工重點，以及 1,682 件裝備、配方與獎勵，游標懸停即可顯示原生裝備提示。
- 介面設定：跟隨遊戲語言，支援深淺色主題、70%-135% 縮放與隱藏角色名稱。

僅適用 World of Warcraft: Forever 1.60.1，免前置外掛、純本機運作不傳送任何紀錄，僅供團隊戰後複盤使用。

## 审核与支持

### Reviewer note

Standalone WoW Forever 1.60.1 addon (Interface: 16001, 16002). Extract the ZIP directly into _forever_\Interface\AddOns\. It contains a single ForeverLens folder with readable Lua, TGA textures, LICENSE, and NOTICE.

To test outside combat: /fl demo (toggle sample report), /fl guide 3349 (boss guide and loot), /fl logs (local logging instructions).

No required dependencies (optional LibStub / LibDataBroker-1.1 / LibDBIcon-1.0 integration if present). No external binaries, download links, or real player logs are bundled; WoW writes its own combat log locally. SavedVariables only stores per-character UI preferences and an auto-log state flag across /reload. AI tools assisted with parts of the code, translations, icon concept, and background art extensions; Blizzard game imagery and trademarks belong to their respective owners.

### 中文审核备注

无限服 1.60.1 独立单体插件，解压后直接为 ForeverLens 目录，包含可读 Lua 源码、TGA 纹理及许可署名文件。脱战输入 /fl demo 可试看演示战报，/fl guide 3349 查首领与掉落，/fl logs 看本地日志说明。无必装前置库，不含桌面可执行文件、外部下载链接或真实玩家战报；战斗日志由游戏客户端本地写入，插件仅保存角色设置。部分代码、翻译及背景延展有 AI 辅助，游戏素材与商标归各自权利人所有。

### 问题反馈模板

反馈问题麻烦提供下面几项（尽量用 /fl demo 复现）：
1. 游戏版本和客户端语言、插件版本
2. 哪个副本 / 首领（掉落问题附物品名或 ID）
3. 怎么操作触发的，以及实际表现
4. 如果有 Lua 报错，贴一下第一段报错内容

注：请勿直接贴账号信息、完整原始战斗日志或未打码的队友截图。
