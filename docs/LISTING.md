# ForeverLens 无限战纪 1.7.0 上架文案

> 1.7.0 仍是测试版，文案在正式发布后使用。

以下文案对应插件包 `ForeverLens-Addon-1.7.0.zip`。CurseForge 填英文，国内平台直接用简体中文。正文没有 Markdown 星号与反引号，可以直接贴进纯文本输入框。

## English

### Project name

ForeverLens - Combat Log & Raid Review

### Summary

Auto combat logging, post-fight reports, death recaps, boss guides, loot drop rates, 3D BiS fitting, and 51-point talent builds for WoW Forever.

### Description

ForeverLens is a free, standalone addon built for World of Warcraft: Forever (1.60.1).

After a pull
- Home (/fl home): opens your latest boss report and the raid/dungeon directory. Click the gold mark at the top left to return anytime.
- Fight reports (/fl review): damage, healing, damage taken, interrupts, dispels, and deaths for dungeon and raid bosses. A wipe opens with the first deaths and advice on what to do about them; a kill opens with the rankings. Groups of up to six get one compact table.
- Death recaps: who dropped first, the last hits with the health left before each, and the healing in between.
- Glance card: the result and the first deaths beside your screen after a boss. After a wipe it stays until you close it or pull again.
- Boss fights (/fl fights): groups attempts by boss with Raid, Dungeon, and Wipe filters. Separate trash fights stay out of the list while boss-fight adds remain available in Enemies.
- Wild Spirits (/fl spirits): shows in-game detonation damage on the Wild King report, and lets you import each spirit's final fixate and players hit from the desktop app or offline viewer (anonymous by default).
- My mana (/fl mana): your own potions, runes, set procs and buffs per boss fight. Where the client lets addons read mana, you also see the curve, the lowest point and how much came back.
- Enemies (/fl enemies): switch between Team → Enemies and Enemies → Team to check who hit a boss or add and who took its damage, by player or ability. Import an exact spawn from the desktop app via /fl enemies import.
- Team import (/fl mana team): paste one fight from the desktop app or the offline viewer to compare the group's mana gains in game.

Before you pull
- Best in Slot (/fl bis): Phase 1 gear and drop/token routes for all 28 specs. Out of combat, previews the full set on your character—drag to rotate, scroll to zoom, and switch between Idle and Combat stances.
- Talent builds (/fl talents): three full trees side by side for PvE and PvP, with step-by-step 51-point order, rank effects, and prerequisites.
- Loot lookup (/fl loot): 267 encounters with estimated per-kill drop chances, plus trash, rare, and chest drops for 29 instances. Search by name or Shift-click an item into the box, hover for native tooltips, and Shift-click drops to link them in chat.
- Boss guides (/fl guide): pull alerts and role notes for Tank, Damage, and Healer. Copy a one-line briefing or click once to send it to party or raid chat.

In the background
- Choose automatic logging separately for raids and dungeons. Both default to on. The addon waits five minutes after ordinary exits and skips battlegrounds and arenas. Advanced Combat Logging changes only when you toggle it.
- Tells the raid who went in first: one line per raid in raid chat, in your name. Choose Just me or Off in the settings (/fl settings). With member names hidden nothing is posted.
- Remembers the boss pulls of the last three weeks per character: boss, result, length and when people started to die. No player names.

Good to know
- Boss fights and the journal show 3D portraits. Click any boss portrait in Guide or Loot to open a larger interactive 3D view (drag to rotate, scroll to zoom, right-click to reset), or switch to 2D icons in settings.
- Supports light/dark themes, 70%–135% window scaling, name hiding, and optional minimap icon.
- Follows your game locale across 10 languages: English, Chinese (Simplified & Traditional), German, French, Spanish, Portuguese, Russian, and Korean.
- Zero required libraries. No account, no network calls, and no player scoring.
- The introduction includes a sample glance card and a link to the optional desktop app.

Type /fl demo outside combat to explore with built-in sample data.

### Changelog

ForeverLens 1.7.0
- First in the raid works in ordinary raids again. One member offline, one in a loading screen or two going in together no longer silence it. It posts one line per raid in raid chat by default, in your name, and tells you so before the first time. Choose Just me or Off in /fl settings.
- Click a name under Damage, Healing or Taken to see every ability with its share. The addon keeps this with the report of each boss fight, also after a change of instance and during the next pull.
- The game's own damage meter, the source of every report, is off by default in the client. It is switched on at login. Switch it off in the game's options and it stays off.
- My pull after a wipe: damage or healing per second with the rank, avoidable damage, when and to what you died, interrupts and dispels.
- The cause of a wipe has a second step when the first deaths share nothing. Reports open again after bosses that send no end of the fight. A pull that is reset at once shows no card.
- The window closes by itself when a boss is pulled and comes back as it was. Search fields give the keyboard back.
- Guides explain each mechanic with a click and cover the dangerous trash of the raids. Loot pages mark pieces from your gear list with a crown.
- Everything from 1.6 is in: the Home directory, the boss fights list, Wild Spirits and the full-page settings.
- Update all three addon folders together and keep your WTF settings intact.

Upgrading from 1.0.0? The Store and companion packages are now one unified ForeverLens-Addon-1.7.0.zip, already tagged for patch 1.60.2 (Interface 16002). The ZIP now includes the core ForeverLens folder plus two native LoadOnDemand sub-addons (ForeverLens_Journal for guides & loot, and ForeverLens_BiS for 3D BiS & talents), all enabled by default. They load only when you open their pages. If you never want them, untick them in WoW's AddOns list. Replace your old ForeverLens folder and keep your WTF settings intact.

New since 1.0.0
- Redesigned UI and reports: cleaner sidebar navigation, lead-with-what-mattered overview, compact single-table view for 5-man groups, missed key interrupt flags, detailed pre-death hit/heal bars, and fight results that survive /reload.
- Phase 1 BiS & 3D fitting (/fl bis): 28 spec profiles with drop/token routes and out-of-combat full-set try-on on your own character (rotate, zoom, Idle and Combat stances).
- 51-point talent builds (/fl talents): full three-tree PvE and PvP plans with step-by-step point order, rank tooltips, and prerequisites.
- Loot drop chances & extra tables (/fl loot): estimated per-kill drop rates, trash/rare/chest tables across 29 instances (2,038 items total), plus Shift-click search and chat linking.
- 3D boss & mob portraits: automatic matching for bosses, packs, and wipes, plus a larger interactive 3D boss viewer in guides and loot (with Ravus/Darlissa toggle for Torment of the Sayaad); switchable to 2D icons in settings.
- One-click guide sharing (/fl guide): copy a short briefing or send one clean line to party, raid, or instance chat.
- Smarter logging & fixes: built-in Advanced Combat Logging switch, 5-minute grace window after leaving an instance, preserved names after teammates leave group, and proper boss matching when the client prefixes boss names.

Earlier improvements
- First steps: an introduction on the first opening, a start page that says what is still missing before a pull, and the way to the optional desktop app (two addresses to copy, nothing opens by itself).
- The report leads with the deaths after a wipe and with the rankings after a kill. The fight list became a page with every attempt of the evening. My mana is a tab of the report with a curve where mana can be read.
- One line of advice against the ability that killed your group, ready to send to the group with one click. It never names a player.
- Audited and refreshed all 23 raid boss guides, pull alerts, one-line briefings, and dungeon guides; confirmed Destructive Bindings on Umbrinoth and updated dungeon drop-rate samples across 242 bosses.
- Mana totals copied from the desktop app carry no names unless you keep them.
- Native LoadOnDemand sub-addons: guides & loot (ForeverLens_Journal) and 3D BiS & talents (ForeverLens_BiS) ship enabled by default and load after the window was first opened, never in combat. Untick them in WoW's AddOns list to keep only reports, personal mana, and automatic combat logging.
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
- 首页（/fl home）：直达最近一次首领战报与副本目录，点击左上角金色标志随时回首页，还没打过的副本可直接进攻略。
- 战报（/fl review）：汇总五人本和团本首领战的伤害、治疗、承伤、打断、驱散和阵亡；未击杀时先看减员和应对建议，击杀时先看排名，六人以内小队自动合并为一张总表。
- 阵亡经过：谁先倒、最后几下各打掉多少、受击前还剩多少血、期间被治疗了多少。
- 战后速览卡：首领战结束后在屏幕右侧弹出结果和最先阵亡的人；未击杀时常驻直到关掉或下次开怪。
- 首领战记录（/fl fights）：按首领整理每次尝试，支持按团本、五人本和未击杀筛选；单独的小怪战斗不再刷屏，首领战内的召唤物和小怪仍可在敌人明细里查看。
- 荒野之灵（/fl spirits）：在荒野之王战报中可直接查看引爆承伤；想查每只荒野之灵最后追了谁、炸到哪些人，在桌面端或离线网页的「机制复盘」（或「战斗总览」）点「复制到插件」，脱战后输入 /fl spirits 粘贴即可，默认匿名。
- 我的回蓝（/fl mana）：每场首领战自动记录自己的药水、符文、套装触发和增益；客户端允许读取蓝量时，还能看蓝量曲线、最低蓝量和法力回升总计。
- 敌人明细（/fl enemies）：在「团队 → 敌人」和「敌人 → 团队」间一键切换，查清谁转火了首领或小怪、哪只怪在打人以及对应技能；也可用 /fl enemies import 导入桌面端选中的单只怪物双向明细。
- 团队导入（/fl mana team）：粘贴桌面端或离线网页的单场回蓝汇总，在游戏里对比全队的有效回蓝和溢出。

开打前
- BiS 配装（/fl bis）：九职业 28 套第一阶段毕业装与获取路线（掉落、凭证、任务、制作）。脱战后直接在自己角色身上 3D 试穿整套，支持拖动旋转、滚轮缩放及普通/战斗待机切换。
- 推荐天赋（/fl talents）：三棵完整天赋树并排展示 PvE 与 PvP 的 51 点点法，悬停看各级效果和前置，按箭头逐步看加点顺序。
- 掉落图鉴（/fl loot）：收录 267 场首领与 29 个副本的小怪、稀有、宝箱掉落（共 2,038 件物品），附每次击杀估算掉率。支持按名搜索或 Shift 点击物品直查，悬停看游戏原生提示，Shift 点击可发链接到聊天框。
- 首领攻略（/fl guide）：开打前的站位和准备、坦克输出治疗各自的职责、特别注意的几条；简明攻略支持复制，也能点一下直接发到小队或团队。

平时自动运行
- 团本和五人本可分别选择是否自动记录，默认都开。普通出本后保留 5 分钟。战场、竞技场不自动记录，不会误关玩家或其他插件开的日志。
- 按角色保存最近三周的首领战：首领、胜负、时长、开始减员的时间，不存任何角色姓名。
- 谁先进团本，自动用你的名字在团队频道发一条，每个团本只发一次。在整页设置（/fl settings）里可以改成「仅自己」或「关闭」，隐藏成员名时不发。

其他特性
- 首领战记录和图鉴自动匹配 3D 头像；在攻略或掉落页点首领头像可放大旋转、缩放查看（右键复位），喜欢静态图标可在设置里切回 2D。
- 支持深浅主题、70%–135% 窗口缩放、隐藏队员姓名与小地图按钮开关。
- 跟随游戏语言，支持简中、繁中、英、德、法、西、葡、俄、韩共 10 个客户端地区。
- 首次打开有使用介绍，可查看示例速览卡、日志设置和桌面端下载入口。
- 零前置库依赖，不联网，不给玩家打分。

脱战后输入 /fl demo 即可用内置示例战报先体验一圈。

### 版本更新

无限战纪 1.7.0
- 谁最先进团本又能通报了：有人离线、有人在读图或两个人一起进，都不会再漏报。默认自动在团队频道发一条，用你的名字，每个团本只发一次，第一次之前会先告诉你。在 /fl settings 里可以改成「仅自己」或「关闭」。
- 在伤害、治疗、承伤里点名字，就能看每个技能的数值和占比。打完就存进战报，换副本或接着开怪也不会丢。
- 登录时自动开启游戏自带的伤害统计。战报的数字来自它，客户端默认关着它。你在游戏选项里关掉，插件就不再开。
- 团灭后多了「我这一场」：秒伤或秒疗和名次、吃到的可躲避伤害、什么时候死于什么、打断和驱散。
- 最先倒下的人没有共同死因时，再往前找一步。客户端不报告结束的首领，脱战后也能看战报。误拉后马上重置的不再弹卡。
- 首领开战时窗口自动收起，再打开还是原来那一页。搜索框不再占着键盘。
- 攻略里点一下机制就能看说明，团本的危险小怪也写了打法。掉落页用皇冠标出你配装单里的部位。
- 1.6 新增的首页、首领战记录、荒野之灵和整页设置都在。
- 更新时请一起替换 ForeverLens、ForeverLens_Journal、ForeverLens_BiS 三个目录，保留 WTF 里的个人设置。

从 1.0.0 升级的朋友注意：原独立版与配套版已合并为同一个 ForeverLens-Addon-1.7.0.zip，并提前标注兼容下个补丁 1.60.2（16002）。压缩包现包含主插件 ForeverLens 及两个 WoW 原生按需加载（LoadOnDemand）子插件 ForeverLens_Journal（首领攻略与掉落图鉴）、ForeverLens_BiS（3D BiS 试穿与推荐天赋），默认全部启用；两个子插件打开对应页面时才加载，用不到就在插件列表取消勾选。退游戏后解压覆盖原 ForeverLens 文件夹即可，WTF 设置完全保留。

相比 1.0.0 的核心升级
- 全新战报与界面：重做侧栏与概览页，未击杀时先看减员经过，五人本自动合并为单表；新增关键读条漏断标示、阵亡前每击血条变化，首领胜负跨 /reload 保留，且队友退组后不再丢名字。
- P1 BiS 配装与 3D 试穿（/fl bis）：补齐九职业 28 套配装与兑换/获取路线，脱战自动在自己角色身上试穿整套，支持拖动旋转、滚轮缩放及普通/战斗待机切换。
- 全职业 51 点推荐天赋（/fl talents）：三系天赋树完整展示 PvE / PvP 方案，悬停看详情与前置，支持按步序查看加点。
- 掉率估算与扩展掉落（/fl loot）：接入公开拾取记录估算每杀掉率，新增 29 个副本的「小怪、稀有与宝箱」掉落（扩充至 2,038 件物品），支持 Shift 点击搜索与发链接。
- 3D 首领与小怪头像：自动匹配首领和小怪，攻略与掉落页点首领头像可放大旋转查看（深穴双萨亚德支持切换拉弗斯与达莉莎），设置可随时切回 2D。
- 攻略一键发队（/fl guide）：开打前可复制简明攻略，或一键发到小队、团队、副本频道。
- 日志与识别改进：内置高级战斗日志开关，出本 5 分钟后再停不切段，修复客户端首领名前缀导致的胜负匹配问题。

此前更新
- 首次打开新增使用介绍，没有战斗记录时首页直接写明还缺哪项开关，并提供可选桌面端的两个可复制网址（NGA 主帖和 GitHub 发布页，不会自动打开网页）。
- 未击杀先看减员，击杀先看排名；战斗列表改成整页，当晚每个首领的所有尝试一目了然；我的回蓝并入战报页签，蓝量可读时直接画出曲线。
- 针对打死人最多的技能给出一句话应对建议，点一下就能发到队里，不带任何成员姓名。
- 全面校对并润色全部 23 个团本首领攻略、一句话攻略与部分五人本攻略，确认毁灭腕带归属翁布里诺斯，并更新 242 个五人本首领的掉率样本。
- 从桌面端复制到插件的回蓝汇总默认不含姓名，需要时可勾选保留。
- WoW 原生按需加载子插件：首领攻略/掉落图鉴（ForeverLens_Journal）与 BiS/天赋（ForeverLens_BiS）默认全部启用，首次打开窗口后才加载，战斗中从不加载，用不到可在插件列表取消勾选。
- 单场战报直接打开我的回蓝，支持炼金石、开战装备的每 5 秒回蓝汇总、法力之潮/法力之泉/水之护盾/生命分流/夜龙之息/百合根记录与来源图标。
- 团本和五人本可独立开启自动记录，进入战场或竞技场只停止插件自己开启的日志。
- 蓝量可读时可查看增益期间回升与扣除已匹配来源后的未归因量，推算的物品来源标有 ≈；不切出游戏就能回看最近 40 场首领战的个人回蓝（重载或下线后清除，客户端隐藏的触发无法准确统计）。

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

- 首頁（/fl home）：直達最近一次首領戰報與副本目錄，點左上角的金色標誌即可隨時回到首頁。
- 戰報（/fl review）：彙整五人副本和團隊副本首領戰的傷害、治療、承傷、中斷、驅散與陣亡；未擊殺時先看減員和應對建議，擊殺時先看排名，六人以內的隊伍使用單一總表。
- 陣亡經過：誰先倒下、最後幾下各打掉多少、受擊前還剩多少生命力、期間得到多少治療。
- 戰後速覽卡：首領戰結束後在畫面右側顯示結果與最先陣亡的人；未擊殺時會留著，直到關閉或下一次開怪。
- 首領戰紀錄（/fl fights）：依首領整理每次嘗試，可依副本類型或未擊殺篩選；獨立的小怪戰鬥會略過，首領戰中的召喚物和小怪仍可在敵人明細查看。
- 荒野之靈（/fl spirits）：在荒野之王戰報可直接檢視引爆傷害；在桌面版或離線網頁複製荒野之靈明細，脫離戰鬥後輸入 /fl spirits 貼上，即可逐次查看最後凝視的目標和實際受傷的成員，預設不含姓名。
- 誰先進團本，自動用你的名字在團隊頻道發一條，每個團本只發一次。在整頁設定（/fl settings）裡可以改成「僅自己」或「關閉」，隱藏成員名時不發。
- 我的回藍（/fl mana）：每場首領戰中自己的藥水、符文、套裝觸發與增益。用戶端允許讀取法力時，還能看曲線、最低法力與法力回升總計。
- 敵人明細（/fl enemies）：在「團隊 → 敵人」與「敵人 → 團隊」間切換，看清誰轉火了首領或小怪、哪隻怪在打人與對應技能；同名攻擊者合併顯示，想查單隻怪物的雙向資料可從桌面版複製，脫戰後敲 /fl enemies import 貼上。
- 團隊匯入（/fl mana team）：貼上桌面版或離線網頁的單場回藍統計，在遊戲裡比較全隊的有效回藍與溢出。小地圖按鈕可用 /fl icon on 恢復。
- 畢業配裝（/fl bis）：九職業 28 套第一階段裝備與取得路線。脫離戰鬥後直接在自己角色上 3D 試穿整套，支援拖曳旋轉、滾輪縮放與一般／戰鬥待機切換。
- 推薦天賦（/fl talents）：並排顯示三棵完整天賦樹的 PvE 與 PvP 51 點配置，滑鼠移上可看各級效果與前置條件，按箭頭可逐步檢視配點順序。
- 掉落圖鑑（/fl loot）：收錄 267 場首領與 29 個副本的小怪、稀有和寶箱掉落（共 2,038 件物品），附每次擊殺的估算掉落機率；支援名稱搜尋、Shift 點擊查詢與傳送物品連結。
- 首領攻略（/fl guide）：開打前重點加坦克、傷害輸出、治療分職責說明，簡明攻略可複製或按一下傳送至隊伍／團隊頻道。
- 團隊副本與地城可分別設定自動記錄，預設都開啟。戰場與競技場不自動記錄。攻略／掉落（ForeverLens_Journal）與 BiS／天賦（ForeverLens_BiS）採用原生按需載入子插件，預設全部啟用，開啟對應頁面時才載入，用不到可在插件清單取消勾選。
- 首次開啟有使用介紹，並附上可選桌面版的可複製網址，不會自動開啟網頁。從桌面版複製到插件的回藍統計預設不含姓名。
- 3D 頭像與大圖預覽：首領戰紀錄與圖鑑預設顯示 3D 模型，點攻略或掉落頁的首領頭像可放大旋轉縮放（右鍵重設），偏好靜態圖示可隨時切回 2D。支援深淺主題、70%–135% 縮放與隱藏隊員姓名。

不需前置插件，不連線，不替玩家評分。脫離戰鬥後輸入 /fl demo 即可先看範例戰報。

## 审核与支持

### Reviewer note

Standalone addon for WoW Forever 1.60.1 (Interface 16001 and 16002). Extract the ZIP into _forever_\Interface\AddOns\. It contains the core ForeverLens folder plus two native LoadOnDemand sub-addons (ForeverLens_Journal for guides/loot and ForeverLens_BiS for BiS/talents), all enabled by default with readable Lua, TGA textures, LICENSE, and NOTICE.

Outside combat, try /fl home, /fl demo, /fl settings, /fl spirits, /fl guide 3349, /fl loot, /fl bis or /fl talents. A click on Send shares one short, nameless guide or report tip. Copy only selects text. By default the addon posts one automatic line per raid in raid chat: the member who entered first and the name of the raid. It says so in the local chat window before the first time. Just me keeps the line local, Off stops checking the roster, and with hidden member names nothing is posted. Clients with the addon use addon messages without a name to settle who posts. Imported fixates are kept in memory only.

No required dependencies (LibStub, LibDataBroker-1.1, and LibDBIcon-1.0 are optional). No binaries. The introduction, the settings and the /fl logs note lead to two addresses for the player to copy, the project's release page and, on Chinese clients, its forum thread (Links.lua); the addon opens nothing. WoW writes the combat log itself—the addon only toggles it on/off and only changes Advanced Combat Logging when clicked by the user. SavedVariables store settings, recent boss pulls and which raids the group has entered, with no player names. Guide and ability tips are sent only when the player clicks Send. The optional arrival notice stays private when member names are hidden. Drop chances are estimated from public loot records credited in NOTICE. AI tools assisted with parts of the code, translations, icon draft, and extended background art. Blizzard game assets and trademarks belong to their respective owners.

### 中文审核备注

适配《魔兽世界：无限》1.60.1（Interface 16001、16002）的独立插件，解压后包含主插件 ForeverLens 与两个原生按需加载（LoadOnDemand）子插件 ForeverLens_Journal、ForeverLens_BiS（默认全部启用，可按需在插件列表单独禁用），内含可读 Lua 源码、TGA 贴图及许可文件。脱战后输入 /fl home 看首页，/fl demo 看示例战报，/fl settings 看整页设置，/fl spirits 看荒野之灵导入，/fl guide 3349 看攻略，/fl loot 看掉落与掉率，/fl bis 与 /fl talents 看配装与天赋，/fl logs 看日志位置。谁最先进团本时，插件默认自动往团队频道发一条（进本者和团本名，每个团本一次，第一次之前先在本地说明），设置里可以改成仅自己或关闭，隐藏成员名时不发。无必装前置库，不含可执行文件。使用介绍、设置页和 /fl logs 里有两个可复制的网址：项目的 GitHub 发布页和 NGA 主帖（在 Links.lua，仅中文客户端显示 NGA），插件不会打开网页。战斗日志由客户端自行写入，插件只负责开关，高级战斗日志仅在玩家手动点击时切换；SavedVariables 只存个人设置、首领战结果和这个团队进过哪些团本，不含角色名。掉落几率基于公开拾取记录估算，出处见 NOTICE。部分代码、翻译、图标初稿和背景延展使用了 AI 辅助，游戏素材与商标归各自权利人所有。简明攻略和针对技能的处理建议仅在点击发送时发出一条队伍消息，不带成员姓名，点复制只选中文字不发言。几个人都装了插件时，插件之间用不含名字的插件消息商量由谁来发。荒野之灵导入明细仅在当前会话内存中保留。

### 问题反馈模板

反馈时请尽量附上：
1. 游戏版本、客户端语言和插件版本
2. 哪个副本、哪个首领（掉落问题请附物品名或编号）
3. 做了什么操作、遇到什么现象
4. 如果有 Lua 报错，贴第一段即可

请勿附上账号信息、完整战斗日志或带队友真实姓名的截图。
