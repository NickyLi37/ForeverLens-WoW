# ForeverLens 无限战纪 1.5.1 上架文案

以下文案对应插件包 `ForeverLens-Addon-1.5.1.zip`。CurseForge 填英文，国内平台直接用简体中文。正文没有 Markdown 星号与反引号，可以直接贴进纯文本输入框。

## English

### Project name

ForeverLens - Combat Log & Raid Review

### Summary

Auto combat logging, post-fight reports, death recaps, boss guides, loot drop rates, 3D BiS fitting, and 51-point talent builds for WoW Forever.

### Description

ForeverLens is a free, standalone addon built for World of Warcraft: Forever (1.60.1).

After a pull
- Enemy damage taken (/fl enemies) lists targets and the attackers or abilities available from the game meter.
- My mana (/fl mana) tracks visible sources, times and buff uptime during boss fights. Where mana is readable, compare rises with individual uses. Hover for potential values. The optional desktop window can automatically show logged gains and overflow.
- Team import (/fl mana team) accepts one fight from the desktop app or offline report. Choose a source to rank players by recorded gains and check overflow.
- Fight reports (/fl): damage, healing, damage taken, interrupts, dispels, and deaths for every pull, with a compact single-table layout for 5-man groups. Click any player for their spell breakdown.
- Death recaps: see who dropped first, what killed them, and the hits and heals leading up to the death.
- Glance card: a brief post-boss summary on the right of your screen showing result, first deaths, and top numbers, fading out after 15 seconds.

Before you pull
- Best in Slot (/fl bis): Phase 1 gear and drop/token routes for all 28 specs. Out of combat, previews the full set on your character—drag to rotate, scroll to zoom, and switch between Idle and Combat stances.
- Talent builds (/fl talents): three full trees side by side for PvE and PvP, with step-by-step 51-point order, rank effects, and prerequisites.
- Loot lookup (/fl loot): 267 encounters with estimated per-kill drop chances, plus trash, rare, and chest drops for 29 instances. Search by name or Shift-click an item into the box, hover for native tooltips, and Shift-click drops to link them in chat.
- Boss guides (/fl guide): pull alerts and role notes for Tank, Damage, and Healer. Copy a one-line briefing or click once to send it to party or raid chat.

In the background
- Choose automatic logging separately for raids and dungeons. Both default to on. The addon waits five minutes after ordinary exits and skips battlegrounds and arenas. Advanced Combat Logging changes only when you toggle it.
- Saves results from your last 40 boss fights per character without storing player names.

Good to know
- Fight lists and the journal match bosses and mobs to 3D portraits. Click any boss portrait in Guide or Loot to open a larger interactive 3D view (drag to rotate, scroll to zoom, right-click to reset), or switch to 2D icons in settings.
- Supports light/dark themes, 70%–135% window scaling, name hiding, and optional minimap icon.
- Follows your game locale across 10 languages: English, Chinese (Simplified & Traditional), German, French, Spanish, Portuguese, Russian, and Korean.
- Zero required libraries. No account, no network calls, and no player scoring.

Type /fl demo outside combat to explore with built-in sample data.

### Changelog

1.5.1 (Major update from 1.0.0)

Upgrading from 1.0.0? The Store and companion packages are now one unified ForeverLens-Addon-1.5.1.zip, already tagged for patch 1.60.2 (Interface 16002). The ZIP now includes the core ForeverLens folder plus two native LoadOnDemand sub-addons (ForeverLens_Journal for guides & loot, and ForeverLens_BiS for 3D BiS & talents), all enabled by default—players who only want reports and auto-logging can disable either sub-addon in WoW's AddOns list to free memory completely. Replace your old ForeverLens folder and keep your WTF settings intact.

New since 1.0.0
- Redesigned UI and reports: cleaner sidebar navigation, lead-with-what-mattered overview, compact single-table view for 5-man groups, missed key interrupt flags, detailed pre-death hit/heal bars, and fight results that survive /reload.
- Phase 1 BiS & 3D fitting (/fl bis): 28 spec profiles with drop/token routes and out-of-combat full-set try-on on your own character (rotate, zoom, Idle and Combat stances).
- 51-point talent builds (/fl talents): full three-tree PvE and PvP plans with step-by-step point order, rank tooltips, and prerequisites.
- Loot drop chances & extra tables (/fl loot): estimated per-kill drop rates, trash/rare/chest tables across 29 instances (2,038 items total), plus Shift-click search and chat linking.
- 3D boss & mob portraits: automatic matching for bosses, packs, and wipes, plus a larger interactive 3D boss viewer in guides and loot (with Ravus/Darlissa toggle for Torment of the Sayaad); switchable to 2D icons in settings.
- One-click guide sharing (/fl guide): copy a short briefing or send one clean line to party, raid, or instance chat.
- Smarter logging & fixes: built-in Advanced Combat Logging switch, 5-minute grace window after leaving an instance, preserved names after teammates leave group, and proper boss matching when the client prefixes boss names.

Latest in 1.5.1
- Native LoadOnDemand sub-addons: guides & loot (ForeverLens_Journal) and 3D BiS & talents (ForeverLens_BiS) ship enabled by default and load only when opened. Disable them in WoW's AddOns screen to keep only reports, personal mana, and auto combat logging loaded.
- Open My mana from the fight report to see source icons, Alchemist's Stone support, folded MP5 opening-gear summary, and broader mana source tracking (Mana Tide, Mana Spring, Water Shield, Life Tap, Night Dragon's Breath, Lily Root).
- Control raid and dungeon logging separately. Entering a battleground or arena stops only a log the addon started.
- Check how much mana rose during a visible buff and how much remains after excluding matched sources. An inferred item match is marked ≈.
- Check your own mana sources after a boss without leaving the game. The addon keeps up to 40 attempts until you reload or log out. Hidden procs cannot be counted reliably.

In 1.4.0
- See damage taken by each enemy and import one fight's mana rankings. Overflow and estimated regeneration stay separate from recorded gains.
- The minimap button is on by default for new characters. Use /fl icon on to restore it on an existing character.

In 1.3.2
- Larger boss portraits with click-to-enlarge 3D rotation and zoom; verified the final four Barrow Deeps boss models against the live client.
- Reframed Onyxia and Kathris the Haunted, paused background portraits while the large viewer is open, and reduced model reloads when scrolling.
- Fixed tooltip details and Chinese search for Formula: Enchant 2H Weapon - Strength (item 249523, Enchanting 290, +25 Strength).

### Preview caption

Rendered outside the game with built-in sample data. Fonts and scale follow your client. AI tools helped extend some background art and draft the icon.

## 简体中文

### 插件名

ForeverLens 无限战纪 - 战斗日志复盘工具

### 一句话简介

进本自动记日志，打完直接看伤害、治疗、打断和死因；内置首领攻略、估算掉率、3D 毕业试穿与全职业 51 点推荐天赋。

### 详细介绍

ForeverLens 无限战纪是专为《魔兽世界：无限》（1.60.1）打造的免费独立插件，不装桌面端也能直接用。

打完首领
- 怪物承伤（/fl enemies）按目标统计受到的伤害。点选首领或小怪可看游戏提供的攻击者或技能。
- 我的回蓝（/fl mana）自动记录本人可辨认的来源、时间和次数。蓝量可读时显示累计回升和匹配到的净增，悬停查看理论值。桌面端可在首领战后自动显示日志实得和溢出。
- 团队导入（/fl mana team）支持粘贴桌面端或离线网页的单场汇总，选中来源可按实际回蓝量排名并核对溢出。
- 战报（/fl）：每场战斗的伤害、治疗、承伤、打断、驱散和阵亡一目了然，五人本自动切为紧凑总表；点任意队员可看技能占比。
- 阵亡经过：按时间列出谁先倒、死于什么，以及倒地前每一击的掉血与治疗恢复。
- 战后速览卡：首领战结束后在屏幕右侧弹出结果、首轮减员和前排排名，15 秒后自动收起。

开打前
- BiS 配装（/fl bis）：九职业 28 套第一阶段毕业装与获取路线（掉落、凭证、任务、制作）。脱战后直接在自己角色身上 3D 试穿整套，支持拖动旋转、滚轮缩放及普通/战斗待机切换。
- 推荐天赋（/fl talents）：三棵完整天赋树并排展示 PvE 与 PvP 的 51 点点法，悬停看各级效果和前置，按箭头逐步看加点顺序。
- 掉落图鉴（/fl loot）：收录 267 场首领与 29 个副本的小怪、稀有、宝箱掉落（共 2,038 件物品），附每次击杀估算掉率。支持按名搜索或 Shift 点击物品直查，悬停看游戏原生提示，Shift 点击可发链接到聊天框。
- 首领攻略（/fl guide）：开打前提醒加坦克、输出、治疗分职责要点；简明攻略支持复制，也能点一下直接发到小队或团队。

平时自动运行
- 团本和五人本可分别选择是否自动记录，默认都开。普通出本后保留 5 分钟。战场、竞技场不自动记录，不会误关玩家或其他插件开的日志。
- 按角色保存最近 40 场首领战结果，不存任何角色姓名。

其他特性
- 战斗列表和图鉴自动匹配 3D 首领与小怪头像；在攻略或掉落页点首领头像可放大旋转、缩放查看（右键复位），喜欢静态图标可在设置里切回 2D。
- 支持深浅主题、70%–135% 窗口缩放、隐藏队员姓名与小地图按钮开关。
- 跟随游戏语言，支持简中、繁中、英、德、法、西、葡、俄、韩共 10 个客户端地区。
- 零前置库依赖，不联网，不给玩家打分。

脱战后输入 /fl demo 即可用内置示例战报先体验一圈。

### 版本更新

1.5.1（从 1.0.0 跨版本大更新）

从 1.0.0 升级的朋友注意：原独立版与配套版已合并为同一个 ForeverLens-Addon-1.5.1.zip，并提前标注兼容下个补丁 1.60.2（16002）。压缩包现包含主插件 ForeverLens 及两个 WoW 原生按需加载（LoadOnDemand）子插件 ForeverLens_Journal（首领攻略与掉落图鉴）、ForeverLens_BiS（3D BiS 试穿与推荐天赋），默认全部启用；只想保留战报与自动日志的玩家可在角色选择界面直接勾选禁用子插件，彻底释放内存。退游戏后解压覆盖原 ForeverLens 文件夹即可，WTF 设置完全保留。

相比 1.0.0 的核心升级
- 全新战报与界面：重做侧栏与概览页，优先提示本场最关键减员，五人本自动合并为单表；新增关键读条漏断标示、阵亡前每击血条变化，首领胜负跨 /reload 保留，且队友退组后不再丢名字。
- P1 BiS 配装与 3D 试穿（/fl bis）：补齐九职业 28 套配装与兑换/获取路线，脱战自动在自己角色身上试穿整套，支持拖动旋转、滚轮缩放及普通/战斗待机切换。
- 全职业 51 点推荐天赋（/fl talents）：三系天赋树完整展示 PvE / PvP 方案，悬停看详情与前置，支持按步序查看加点。
- 掉率估算与扩展掉落（/fl loot）：接入公开拾取记录估算每杀掉率，新增 29 个副本的「小怪、稀有与宝箱」掉落（扩充至 2,038 件物品），支持 Shift 点击搜索与发链接。
- 3D 首领与小怪头像：自动匹配首领、小怪和团灭场次，攻略与掉落页点首领头像可放大旋转查看（深穴双萨亚德支持切换拉弗斯与达莉莎），设置可随时切回 2D。
- 攻略一键发队（/fl guide）：开打前可复制简明攻略，或一键发到小队、团队、副本频道。
- 日志与识别改进：内置高级战斗日志开关，出本 5 分钟后再停不切段，修复客户端首领名前缀导致的胜负匹配问题。

1.5.1 最新打磨
- WoW 原生按需加载子插件：首领攻略/掉落图鉴（ForeverLens_Journal）与 BiS/天赋（ForeverLens_BiS）默认全部启用、打开时才加载；只想用复盘与日志的玩家可在游戏插件列表彻底禁用。
- 单场战报直接打开「我的回蓝」，支持炼金石上限、多件五回装备合并汇总、法力之潮/法力之泉/水之护盾/生命分流/夜龙之息/百合根记录与来源图标。
- 团本和五人本可独立自动记录，进入战场或竞技场只停插件自己开启的日志。
- 蓝量可读时，查看增益期间的回升和扣除已匹配来源后的未归因量。推算的物品来源标有 ≈。
- 不用切出游戏就能看自己每场首领战的回蓝来源。本次登录保留最近 40 场，重载或退出后清除。客户端隐藏的触发无法准确统计。

1.4.0 更新
- 增加怪物承伤和单场回蓝排行。溢出与精神回蓝估算单独显示，不计入实测回蓝。
- 新角色默认显示小地图按钮，老角色可用 /fl icon on 找回。

1.3.2 更新
- 放大图鉴与详情页首领头像，补齐深穴最后 4 场首领实机外观核对，修正奥妮克希亚与卡斯里斯取景。
- 打开大图时暂停后台头像，滚动列表复用已有模型减少重载开销。
- 补全通灵学院配方 249523（附魔 290，双手武器永久 +25 力量）的中文名称与效果说明，中英文都能搜到。

### 预览图注

预览图在游戏外用示例数据渲染，游戏里的字体和缩放以客户端为准。部分背景画幅的延伸和图标初稿使用了 AI 辅助。

## 繁體中文

### 插件名稱

ForeverLens 無限戰紀 - 戰鬥紀錄複盤工具

### 簡介

進副本自動開啟戰鬥紀錄，打完直接看傷害、治療、中斷與死因；內建首領攻略、掉落機率估算、3D 畢業試穿與全職業 51 點推薦天賦。

### 功能說明

專為《魔獸世界：無限》（1.60.1）打造的免費獨立插件，不裝桌面版也能單獨使用。

- 怪物承傷（/fl enemies）列出首領與小怪受到的傷害，可點選目標查看遊戲提供的攻擊者或技能。
- 我的回藍（/fl mana）自動記錄自己可辨認的來源、時間和次數。法力可讀時顯示累計回升與同期淨增，滑鼠移入可看理論值。桌面版可在首領戰後自動顯示記錄檔中的實得與溢出。
- 團隊匯入（/fl mana team）可在脫離戰鬥後貼上桌面版或離線網頁的單場統計，選取來源即可重新排名。小地圖按鈕可用 /fl icon on 恢復。
- 戰報（/fl）：每場首領戰的傷害、治療、承傷、中斷、驅散與陣亡一目了然，五人地城自動切換為單一總表；點選隊員可看技能明細，陣亡頁按時間列出倒地前的承傷與治療經過。
- 畢業配裝（/fl bis）：九職業 28 套第一階段裝備與取得路線。脫離戰鬥後直接在自己角色上 3D 試穿整套，支援拖曳旋轉、滾輪縮放與一般／戰鬥待機切換。
- 推薦天賦（/fl talents）：並排顯示三棵完整天賦樹的 PvE 與 PvP 51 點配置，滑鼠移上可看各級效果與前置條件，按箭頭可逐步檢視配點順序。
- 掉落圖鑑（/fl loot）：收錄 267 場首領與 29 個副本的小怪、稀有和寶箱掉落（共 2,038 件物品），附每次擊殺的估算掉落機率；支援名稱搜尋、Shift 點擊查詢與傳送物品連結。
- 首領攻略（/fl guide）：開打前重點加坦克、傷害輸出、治療分職責說明，簡明攻略可複製或按一下傳送至隊伍／團隊頻道。
- 團隊副本與地城可分別設定自動記錄，預設都開啟。戰場與競技場不自動記錄。攻略／掉落（ForeverLens_Journal）與 BiS／天賦（ForeverLens_BiS）採用原生按需載入子插件，預設全部啟用，也可在角色選擇畫面徹底停用。
- 在戰報中開啟「我的回藍」查看來源圖示、可讀的法力變化與裝備屬性。
- 3D 頭像與大圖預覽：戰鬥列表與圖鑑預設顯示 3D 模型，點攻略或掉落頁的首領頭像可放大旋轉縮放（右鍵重設），偏好靜態圖示可隨時切回 2D。支援深淺主題、70%–135% 縮放與隱藏隊員姓名。

不需前置插件，不連線，不替玩家評分。脫離戰鬥後輸入 /fl demo 即可先看範例戰報。

## 审核与支持

### Reviewer note

Standalone addon for WoW Forever 1.60.1 (Interface 16001 and 16002). Extract the ZIP into _forever_\Interface\AddOns\. It contains the core ForeverLens folder plus two native LoadOnDemand sub-addons (ForeverLens_Journal for guides/loot and ForeverLens_BiS for BiS/talents), all enabled by default with readable Lua, TGA textures, LICENSE, and NOTICE.

To test outside combat, run /fl demo, /fl guide 3349, /fl loot, /fl bis, or /fl talents. The guide only sends one short group message when the player clicks Send; Copy simply opens a selectable text box.

No required dependencies (LibStub, LibDataBroker-1.1, and LibDBIcon-1.0 are optional). No binaries and no external download links. WoW writes the combat log itself—the addon only toggles it on/off and only changes Advanced Combat Logging when clicked by the user. SavedVariables store settings and recent boss results with no player names. Drop chances are estimated from public loot records credited in NOTICE. AI tools assisted with parts of the code, translations, icon draft, and extended background art. Blizzard game assets and trademarks belong to their respective owners.

### 中文审核备注

适配《魔兽世界：无限》1.60.1（Interface 16001、16002）的独立插件，解压后包含主插件 ForeverLens 与两个原生按需加载（LoadOnDemand）子插件 ForeverLens_Journal、ForeverLens_BiS（默认全部启用，可按需在插件列表单独禁用），内含可读 Lua 源码、TGA 贴图及许可文件。脱战后输入 /fl demo 看示例战报，/fl guide 3349 看攻略，/fl loot 看掉落与掉率，/fl bis 与 /fl talents 看配装与天赋，/fl logs 看日志位置。无必装前置库，不含可执行文件和外链。战斗日志由客户端自行写入，插件只负责开关，高级战斗日志仅在玩家手动点击时切换；SavedVariables 只存个人设置和首领战结果，不含角色名。掉落几率基于公开拾取记录估算，出处见 NOTICE。部分代码、翻译、图标初稿和背景延展使用了 AI 辅助，游戏素材与商标归各自权利人所有。简明攻略仅在点击发送时发出一条队伍消息，点复制只选中文字不发言。

### 问题反馈模板

反馈时请尽量附上：
1. 游戏版本、客户端语言和插件版本
2. 哪个副本、哪个首领（掉落问题请附物品名或编号）
3. 做了什么操作、遇到什么现象
4. 如果有 Lua 报错，贴第一段即可

请勿附上账号信息、完整战斗日志或带队友真实姓名的截图。
