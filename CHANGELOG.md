# Changelog · 更新记录

## 1.7.0 · 2026-12-31 · Playtest: the answer right after a wipe / 测试版：团灭后先看到答案

**In-game addon**

- **Who went into the raid first** is announced again. One member offline, one in a loading screen or two going in together used to silence it for the whole raid. The addon now posts one line per raid in raid chat, by default and in your name, however many members run it. Two or three are named together when nobody can tell who was faster. The addon tells you once before it starts. **Just me** and **Off** are in `/fl settings`, and with member names hidden nothing is posted.
- **Every skill of every member.** Click a name under **Damage**, **Healing** or **Taken** for each ability with its share. The addon reads this right after a boss fight and keeps it with the report until you log out. It used to be gone after a change of instance and during the next pull. If the game gives no abilities, the card says why.
- **The game's own damage meter is switched on at login.** Every report takes its numbers from it, and the client has it off by default. If you switch it off in the game's options, the addon leaves it off, on your other characters too. While it is off, the report page says so and turns it on with one click.
- **My pull** stands on the report of a wipe and on the card after it: damage or healing per second with the rank, avoidable damage, when and to what you died, interrupts and dispels. Click a line to open its page. Names have more room, and in a list longer than the page your own line stays at the bottom.
- **The cause of a wipe** has a second step. When the first deaths share nothing, it names what killed the most before half of the group was down. A paladin who sacrifices himself with Divine Intervention no longer counts as the start. Addon and desktop follow the same rule.
- Two bosses whose end the client never reports, Jarien and Sothos in Stratholme and Mor Grayhoof, no longer leave the report locked. The kill counts as **Kill (inferred)** and a full clear of Stratholme reads 20 of 20.
- A pull that is over within seconds, before anybody was hit, is a reset and no attempt. It shows no card and leaves the report you are reading alone. Two bosses pulled at the same time get a result each, also when you leave before the second one ends.
- An open window closes itself when a boss is pulled. The icon or `/fl` brings back the same page, and the settings have a switch for it. Input boxes give the keyboard back when a fight begins.
- **Guides** open on your role. Click a mechanic to read what it does and how to answer it, and **Send to raid** sends that line. Loot pages mark the pieces of your gear list, and the tokens for them, with a small crown and show only the estimated chance per kill. The gear page picks your spec from the points in your three talent trees.
- Data pasted into the wrong import page is named, and one click takes it to the right one.
- While the game refuses chat, **Send to raid** opens a box with the line to copy. A line the client turns down no longer counts as sent.
- `/fl lab` opens with live answers for bug reports. One screenshot after a raid evening is enough, and no member's name is on it.

**Desktop app and offline viewer**

- **One evening, all its logs.** The game writes a new log with every start. The app reads all logs of the evening together, so the daily summary has every pull. The offline viewer takes several files at once. A log that somebody copies into the folder no longer takes the place of the one the game is writing, and the evening says so when one of its logs cannot be read.
- **A wipe opens with its conclusion**: when it began, what killed the most and one line of advice, with ways to the review and the replay.
- **Daily summary.** Every boss opens to one line per pull: when people fell together, lowest health, main cause, deaths and length. Trash has its own table with the most deaths and the longest pulls, and a dungeon run its total time. The page of a boss in the journal draws how far every evening got, also for logs that are no longer open. That record holds no names.
- **The review joins what belongs together**: one Starfall is one line with how many it hit and killed. Five more raid bosses have rules for their avoidable abilities: Bandalar, the Well of Sorrow, Amethrax, the Torment of the Sayaad and Khalith the Dreadspinner.
- **Deaths** say which healthstone, potion or defensive was used in the last ten seconds and what was still active, and the daily summary counts the deaths without any. Tanks get their three hardest five seconds with the defensives of that moment. **Dispels** have one line per debuff with the median time, the slowest and how many stayed until the end. Bosses with known phases have a button per phase in the statistics.
- **Save as a picture**: the evening with one line per boss, the course of a wipe with cause, boss health and every death, and a single death with its last ten seconds. Copy it or save it as PNG. Names are left out unless you ask for them.
- **A boss no guide knows** gets its own page in the journal from your own log: every ability with its first use, interval, number of casts, players hit, damage and deaths. A click opens the replay there. That is for the first nights of a new raid.
- **Guides** cover the dangerous trash of Barrow Deeps, Hyjal Summit and Onyxia's Lair, how the prison fights begin, and five more abilities that kill. **Gear lists**: Arms, Fury and Protection warriors and Protection paladins change three pieces each, Survival hunters six.
- **Updates** continue where a slow or broken download stopped, and an installer from another source can be picked. Its signature is checked either way. Guides, drops, gear lists and talents can now be updated on their own, without a new version of the app, and set back to the built-in ones.
- **Quick review** opens for warriors and rogues too. One setting instead of two: after boss fights, after wipes only, off.
- Two different logs with the same filename now keep separate archive entries. A longer copy of the same log updates its entry. The journal keeps separate runs of a dungeon even when both kills took the same time. A recorded kill takes precedence over an inferred one.
- Pictures of an evening count each interrupt and dispel once across overlapping logs, including evenings with only one boss.
- The review assistant waits up to ten minutes, shows the answer while it is written and can be stopped at any time. Under **Settings → About**, you can preview the exact diagnostics you copy. Errors show their type and where they happened in the app. Names, paths and lines from a log stay out of the copy. Chinese players are led to the NGA thread and 新手盒子 as well as to GitHub.
- Filters, chosen rows, switches and links look the same on every page. In a small window every page shows data on its first screen, and every list of members marks who recorded the log.

**Corrected numbers**

- The cast timeline names the unit that was hit and says self-damage only where the caster was hurt. In our logs 9 of 10 such labels were wrong. Consecration, seals, Holy Shield and traps show the damage they did.
- Deaths the game writes up to three seconds after the end of a wipe count. The quick review counts people, not deaths, when somebody dies twice.
- A pull that was reset at once is called a suspected reset. It no longer takes you away from the page you read or opens a window, and home, the journal and the pages for Sonya and the Wild Spirits leave it out of their counts.
- Trash fights that the recorder was not beside, and short ones in which somebody died, are no longer missing. They count for the trash deaths and the time out of combat.
- A cast that is interrupted right after it began counts as interrupted. **Supplies & mana** recognises the Limited Invulnerability Potion, the Flask of Petrification and eleven more potions and items.
- A raid that is not in the catalogue keeps its own name and no longer counts as Barrow Deeps or Hyjal Summit.

**游戏内插件**

- **谁最先进团本**又能通报了。以前只要有一个人离线、一个人在读图，或者两个人一起进，整团就一直不报。现在每个团本自动往团队频道发一条，用你的名字，默认开启，团里多少人装了插件都只发一条，两三个人分不出先后就一起报。第一次之前会先告诉你。在 `/fl settings` 里可以改成「仅自己」或「关闭」，隐藏成员名时不发。
- **每个人的每个技能**。在「伤害」「治疗」「承伤」里点名字，就能看到各技能的数值和占比。插件在首领战结束后马上读完，和战报一起留到退出登录。以前换过副本或者又开了下一把，明细就没了。读不到时会写明原因。
- **登录时自动开启游戏自带的伤害统计**。战报的数字来自它，客户端默认关着它。你在游戏选项里关掉，插件就不再开，换别的角色也一样。关着时战报页会写明，点一下就能打开。
- **我这一场**：团灭后的概览和速览卡写出你的秒伤或秒疗和名次、吃到的可躲避伤害、几点几分死于什么、打断和驱散，点一行就到那一页。名字的位置也加宽了。名单比页面长时，自己那一行固定在最下面。
- **团灭死因再往前找一步**。最先倒下的几个人没有共同死因时，写出半数人倒下之前杀人最多的技能。圣骑士用神圣干涉牺牲自己，不再算作团灭的开头。插件和桌面端用同一条规则。
- 有两个首领客户端不报告战斗结束：斯坦索姆的亚雷恩和索托斯，以及黑石塔下层的莫尔·灰蹄。以前打完以后战报一直锁着，现在脱战就能看，记作「击杀（推定）」，斯坦索姆全清也能走到 20 / 20。
- 刚开怪就脱离、没有人挨打的重置不算一次尝试：不弹速览卡，也不会顶掉正在看的战报。同时拉到两个首领时，分别记下两场的结果和用时，先倒下的那个中途离开也会报。
- 首领开战时，开着的窗口自己收起，点图标或输入 `/fl` 回到原来那一页，设置里可以关。输入框在开战时交还键盘。
- **攻略**打开就是你的职责。点一个机制，上面的框里写出它是什么、该怎么做，这时点「发到团队」发的就是这一条。掉落页给你当前专精的毕业装和换它的凭证标上小皇冠，只写每次击杀的估算掉率。配装页按三系天赋点数认出你的专精。
- 桌面端复制的数据贴错页面时，会写出这是什么，点一下就带着内容去对的页面。
- 游戏不让插件发言时，点「发到团队」会弹出文字框供你复制，被客户端拦下的不再算作已发送。
- `/fl lab` 第一页改成「实测」，反馈问题时打完一晚截一张图就够，上面没有队友的名字。

**桌面端与离线网页**

- **一晚的几份日志一起读**。游戏每启动一次就新写一份日志，现在同一晚的都会读，今日总结里不会再少场次。离线网页也能一次选几份。拷进目录的日志，队友的或以前的，不再顶掉游戏正在写的那份。当晚有哪份读不了也会写明。
- **团灭先看结论**：什么时候开始倒、死得最多的是什么、一句建议，旁边就是机制复盘和回放。
- **今日总结**：每个首领能展开成每次一行，写着什么时候成片倒下、最低血量、主要死因、阵亡和用时。小怪单独一张表，列出阵亡最多和打得最久的几波，五人本写出一趟的总用时。首领图鉴里能看到每一晚把首领打到多少，旧日志不用再打开，这份记录不含姓名。
- **复盘按事件合并**：一次星辰坠落只占一行，写明命中几人、死了几人。又给 5 个团本首领补上可躲避技能的判定：班达拉尔、悲伤之井、阿梅斯拉克斯、萨亚德的折磨和恐网者卡利斯。
- **阵亡**写出最后 10 秒用过哪些治疗石、药水或减伤，身上还剩什么，今日总结写出每个死因里几次「无自救」。坦克多一行承伤最高的 5 秒，写着当时开着的减伤。**驱散**每种减益一行：中位用时、最慢一次、几次一直没驱散。能分阶段的首领，统计页可以直接点阶段。
- **存成图片**：今日总结每个首领一行，团灭经过带死因、首领血量和每次阵亡，一次阵亡画出最后 10 秒。可以直接复制或存成 PNG，默认不含姓名。
- **图鉴里没有的首领**也有自己的页面，直接从你的日志列出每个技能的首次出现、间隔、次数、命中人数、总伤害和致死，点一下就从那里回放。新团本开荒的头几天用得上。
- **攻略**写了深穴、海加尔峰和奥妮克希亚的巢穴里的危险小怪，监狱的几场怎么开，又补上 5 个致死技能的打法。**配装**跟着攻略换了 18 件：武器、狂怒、防护战和防骑各 3 件，生存猎 6 件。
- **更新**会接着上次断开的地方下载，也可以选用从别处下好的安装包，两种都会核对签名。攻略、掉落、配装和天赋以后可以单独更新，不用再下整个程序，也能改回自带的。
- **战后速览**对战士和盗贼也会自动弹出。两个开关合成一个：首领战后、仅未击杀后、关闭。
- 两份内容不同的同名日志可以分开存档。同一份日志续写后再读会更新原记录。即便两趟副本的击杀用时相同，图鉴也会分别记录。队友记到明确击杀时，优先采用明确结果。
- 导出今日总结图片时，几份日志都记到的同一次打断或驱散只算一次，只打了一场也一样。
- **复盘助手**最多等 10 分钟，边写边显示，随时可以停。「设置 → 关于」能预览要复制的诊断信息。错误保留类型和程序内的位置，复制内容会去掉姓名、路径和日志原文。下载和反馈除了 GitHub，也能去 NGA 主帖和新手盒子。
- 筛选、选中行、开关和链接在每一页都是同一种样子。小窗口里每页第一屏就能看到数据，每张成员表都标出谁是记录者。

**改正的数字**

- 施法时间线写真正被打中的目标，只有打在自己身上的伤害才叫「自伤」，以前这个标记十次有九次是错的。奉献、圣印、神圣之盾和陷阱的伤害算到对应的那次施法上。
- 团灭后 3 秒内才写进日志的阵亡也算进这一场。速览按人数算，同一个人死两次不会算成两人。
- 一开就重置的场次写「疑似重置」，不再打断正在看的页面，也不弹窗。主页、图鉴、索尼娅和荒野之灵专页的次数不含它。
- 记录者不在旁边的小怪战，还有打得很短但有人阵亡的小怪战，以前漏掉了，现在都列出来，也算进小怪阵亡和脱战时间。
- 刚起手就被打断的读条也算打断。「补给与回蓝」多认了有限无敌药水、石化合剂等十几种药水和道具。
- 图鉴里没有的团本用自己的名字，不再算进深穴或海加尔峰。

## 1.6.1 · 2026-12-29 · 1.6.0 copy, Traditional Chinese & documentation polish / 1.6.0 界面文案、繁体本地化与文档润色

**In-game addon, desktop app & docs**

- **UI wording & tooltip polish** — Unified addon empty-state and import copy in **Wild Spirits** (`/fl spirits`), **Introduction**, **Home**, and **First in the raid** tooltips under **Settings** (`/fl settings`); added an explanatory tooltip to the desktop **Cast only** badge in **Wild Spirits** and preserved Traditional Chinese `aria-label` text on the manual-copy field.
- **Traditional Chinese & locale validation** — Fixed `zhTW` conversions for `按 Enter`, `單隻`, and `標誌`, and extended slash-command validation in `scripts/addon-locales.mjs` to cover `/fl fights`, `/fl spirits`, and `/fl enemies import`.
- **Documentation & screenshots** — Added the **Wild Spirits** (`FLW1`) data specification to `docs/DATA.md`, aligned terminology and bullet formatting across `README.md`, `README.zh-CN.md`, `docs/ADDON.md`, `docs/LISTING.md`, `docs/CHINA.md`, `docs/SUBMISSION.md`, and `SECURITY.md`, and refreshed all dark screenshots to `v1.6.1`.
- **Same analysis core as 1.6.0** — Includes the new **Home** directory, boss-focused **Boss fights** list, **Wild Spirits** detonation and fixate review with `/fl spirits` import, full-page **Settings** with opt-in **First in the raid** notices (private by default), and the deep-sapphire brushed-gold icon.

**游戏内插件、桌面端与文档**

- **界面文案与提示语润色**　统一插件「荒野之灵」（`/fl spirits`）、「使用介绍」、「首页」空状态及「设置 → 团本首位进本通报」悬停提示的中文表述（修正旧称「战斗列表」为「首领战记录」）；为桌面端「荒野之灵」的「仅施法」标签补充悬停解释，并修正手动复制框在繁体中文下的无障碍标签。
- **繁体本地化与命令校验加固**　修正繁体中文词表中的「按 Enter」「單隻」「標誌」转换，并在多语言构建校验中补齐 `/fl fights`、`/fl spirits` 与 `/fl enemies import` 的命令保护。
- **文档补齐与新版截图刷新**　在 `docs/DATA.md` 补充「荒野之灵」与 `FLW1` 桌面导入的完整统计口径；润色并统一 `README.md`、`README.zh-CN.md`、`docs/ADDON.md`、`docs/LISTING.md`、`docs/CHINA.md`、`docs/SUBMISSION.md` 与 `SECURITY.md` 的术语、日期与排版，并同步刷新全套深色截图至 `v1.6.1`。
- **完整包含 1.6.0 全部核心能力**　全新插件「首页」与聚焦副本首领的「首领战记录」、荒野之王「荒野之灵」引爆与凝视复盘及 `/fl spirits` 导入、整页「设置」与默认「仅自己」的「团本首位进本通报」，以及深蓝宝石底拉丝金环新图标；Windows 1.5.1 及以上用户可直接在「桌面端更新」中升级。

## 1.6.0 · 2026-12-29 · Boss reports and Wild Spirits / 副本首页与荒野之灵复盘

**In-game addon**

- Click the gold ribbon or use `/fl home` to get back to your last boss report, dungeon directory and guides. A new introduction and empty state include a sample report.
- Dungeon and raid bosses have a grouped attempt list. Outdoor fights and separate trash pulls no longer fill the addon list. Adds within a boss attempt still appear in Enemies.
- The new Settings page puts logging, privacy, modules and appearance together. First raid arrival notices default to **Just me** per character. **Raid** permits one automatic line with the entrant and raid name. **Off** stops monitoring. An incomplete roster, a tie or a raid already occupied on joining does not establish who arrived first.
- The Wild King report lists detonation damage by member. Paste a desktop breakdown with `/fl spirits` after combat to see the last fixates and players hit. Pasted details stay in memory.
- The new icon pairs brushed gold and a blue lens with a deep blue sapphire base. Navigation symbols match across the addon and desktop. The NGA and GitHub links show their site icons. The original gold ribbon now has a blue lens. Both themes keep the earlier violet accent and backgrounds.

**Desktop and offline viewer**

- Open **Wild Spirits** from the Wild King's Overview or Review. Compare attempts, search members, filter multi-hit detonations and rewind five seconds. Each spawn has its own fixate history, damage, fatal hits and misses. Unknown targets remain unknown. Copying to the addon omits names by default.
- Use all three addon folders from the same version when updating. Keep your existing `WTF` settings.

**游戏内插件**

- 点左上角金色飘带或输入 `/fl home` 回到首页。首页可以回看最近的首领战、浏览副本及攻略。首次使用和没有记录时都能直接看示例战报。
- 战斗列表按五人本和团本首领整理尝试，跳过野外战斗和独立小怪。首领战内的召唤物和小怪仍可在「敌人明细」查看。
- 设置改为整页。首位进团本默认「仅自己」，选「团队」会向团队频道自动发送成员名和副本名，选「关闭」停止监测。入团时已有人进本、多人同时进入或信息不全时不推测先后。
- 荒野之王战报可查看引爆伤害。脱战后输入 `/fl spirits` 粘贴桌面端明细，逐次查看荒野之灵最后凝视和实际受伤成员。导入内容只在内存中保留。
- 桌面端和插件统一导航图形。应用和小地图使用深蓝宝石底、拉丝金环和亮蓝镜片的圆形徽章，窗口内沿用原版金色飘带，镜片改成蓝色。两端保留原有紫色强调和底色。NGA 和 GitHub 链接各自带有站点标志。

**桌面端与离线网页**

- 在荒野之王「战斗总览」或「机制复盘」打开「荒野之灵」，按成员搜索、筛选多人受伤的引爆、对比不同尝试或回放引爆前 5 秒。每只灵独立显示换目标、伤害、致命一击和未命中记录。缺少目标证据时标「未确认」。复制到插件默认不含姓名。
- 更新时请一起替换三个插件目录，保留 `WTF` 中的个人设置。

## 1.5.3 · 2026-12-28 · Chinese UI & documentation copy polish / 中文界面与文档文案润色

**In-game addon, desktop app & docs**

- Polished Chinese UI labels, tooltips, empty states, and local Q&A responses added in 1.5.2 across **Enemies** (`/fl enemies` and `/fl enemies import`), **Supplies & mana → Mana**, **Events** mana lookup hints, and the mana curve toggle so wording matches native WoW player phrasing.
- Rewrote the 1.5.2 sections of `README.zh-CN.md`, `CHANGELOG.md`, `docs/ADDON.md`, `docs/DATA.md`, and `docs/LISTING.md` for consistency and readability, and refreshed documentation screenshots to `v1.5.3`.
- No behavior, data schema, or statistical calculation changes relative to 1.5.2.

**游戏内插件、桌面端与文档**

- 全面润色 1.5.2 新增的中文界面文案、按钮提示与本地问答话术：涵盖游戏内「敌人明细」与 `/fl enemies import` 桌面导入页、桌面端「敌人明细」、「回蓝」页精神 5 回与套装/天赋说明、「事件查找」回蓝引导提示，以及「小额回蓝」开关说明，去掉翻译腔、贴合魔兽玩家日常习惯。
- 同步重写 `README.zh-CN.md`、`CHANGELOG.md`、`docs/ADDON.md`、`docs/DATA.md` 与 `docs/LISTING.md` 的 1.5.2 相关章节并刷新新版截图。
- 统计口径与核心功能与 1.5.2 完全一致，无破坏性改动；Windows 1.5.1 / 1.5.2 用户可直接在「桌面端更新」中升级。

## 1.5.2 · 2026-12-28 · Enemy breakdowns, mana and replay / 敌人明细、回蓝细拆与回放防抖

**Desktop and offline viewer**

- **Enemies** shows both sides of a fight: filter bosses or adds, search by name or NPC ID, and inspect a group, a single spawn (ordered by first contact), or the filtered total. Expand players or abilities to check hits and jump straight to events or replay—even for adds the team never hit.
- In **Events**, select a recipient and click **All gains** from the buff filter to clear conflicting filters and pull together potions, runes, talents, set procs, and mana from teammates or totems. Search by item, set, talent, or effect name/ID (for Litany of Light, search `1317006` for the talent or `#1317007` for the exact log event).
- Full mana breakdown across all seven mana classes—separating effective mana, overflow, regen buffs, fixed MP5, and cost-reduction mechanics. Shared procs (like Sudden Insight) only name a set when opening gear identifies it uniquely; unobserved procs and theoretical estimates stay separate from logged totals.
- **Cast timeline** now includes periodic mana ticks, the mana curve adds a **Small gains** toggle, fully wasted procs retain their count and timestamps, and CSV exports and local Q&A use the same recorded figures.
- Fixed crowded class icons jittering in **Replay** at both zoom limits; icons ease back to their recorded coordinates as the group spreads, while Exact positions, rulers, and range rings always use raw coordinates.

**In-game addon**

- Open **Enemies** with `/fl enemies` (or **View by enemy** from Damage / Taken) to switch directions and inspect attackers, victims, or abilities. Separate individual spawns when the game meter distinguishes them; incoming damage combines attackers by name. To inspect both directions for a specific spawn in game, click **Copy to addon** on desktop and paste after combat via `/fl enemies import`.
- **My mana** recognizes more set bonuses, trinkets, class effects, and consumables when exposed by the client, caps estimated buff windows by normal duration and refreshes, and fixes the mana range for Lily Root. Update all three addon folders together.

**桌面端与离线网页**

- **「敌人明细」双向查伤**：支持在「团队 → 敌人」与「敌人 → 团队」间一键切换，同时看清谁在转火哪只怪、哪只怪在打人；可筛选首领/小怪、搜名称或 NPC 编号，支持同类合并、按首次交战时间逐只拆分及筛选结果合计。展开成员或技能可直跳伤害事件和站位回放，连全场没人碰过的远程或召唤小怪也能查到它打了谁。
- **「事件查找」一键查全回蓝**：在「增益」里查自己时若只看得到蓝龙和洞察，选定目标成员后点「查看全部回蓝」即可自动清空冲突条件，把大蓝、符文、套装、天赋以及队友和图腾给的回蓝汇总列出。支持直接搜物品、套装、天赋或关联编号（如输 `1317006` 查圣光连祷，加 `#` 如 `#1317007` 精确匹配日志原始编号）。
- **七个用蓝职业回蓝细拆**：牧师、圣骑士、德鲁伊、法师、萨满、猎人、术士均分开展示有效回蓝、溢出、回蓝增益、固定 5 回与省蓝机制。坚贞 3 件的固定 +8 五回与 4 件「刹那洞见」分别列出；多套装共用触发时，仅在开战装备快照能唯一确认时才标套装名；已点天赋或已穿装备但整场未触发的机制、以及精神回蓝理论区间均单列，绝不混入实收。
- **施法时间线与蓝量曲线补齐**：施法时间线补全周期回蓝（每跳清晰可见），蓝量曲线新增「小额回蓝」开关；满蓝完全溢出的触发照常保留次数与时间点，CSV 导出与本地问答统一采用日志实收口径。
- **修复站位回放拉远视距图标抖动**：人群扎堆抱团或在最远/最近视距播放时，职业图标不再来回互推跳位；人群散开后图标平滑回落到脚下坐标。真实站位模式、测距尺和范围圈继续严格沿用日志原始坐标。

**游戏内插件**

- **「敌人明细」升级为双向查看**：在「伤害」「承伤」页点「按敌人查看」或直接敲 `/fl enemies`，可在「团队 → 敌人」和「敌人 → 团队」间切换，并按成员或技能拆看。客户端能区分同种小怪时可逐只查看对敌伤害，承伤来源按同名合并；想在游戏里查某一只怪的精准双向明细，在桌面端选中后点「复制到插件」，脱战敲 `/fl enemies import` 粘贴即可。
- **「我的回蓝」识别扩充与修正**：补充客户端可见的套装、饰品、职业效果和消耗品，开战装备 5 回与战中实见触发分列；按正常持续时间与刷新限制增益覆盖窗口，修正百合根的回蓝区间（900–1,500）。升级时请将三个插件目录一并替换。

## 1.5.1 · 2026-12-28 · Redesigned addon, cast timelines, mana replay, desktop updates & guide audit / 新版插件、施法断疗、回蓝分析、桌面端更新与攻略掉率校对

**In-game addon**

- The first opening shows an introduction: what appears after a pull, a sample glance card, whether the log will have positions, and where the desktop app is. Every other empty page says what is missing and what to do next. Inside a raid it lists the bosses and your last visit.
- The desktop app now has two clear ways to it, in the introduction, on the start page, in the settings and under **Logs**: the NGA thread (Chinese clients) and the GitHub releases. The addon opens nothing. You copy the address.
- New window: a narrow rail, one head for every page of a fight, and **Mana** as a tab of the report. The report of a wipe opens with the deaths, the report of a kill with the rankings. **Avoidable** is listed by ability.
- One line of advice against the ability that killed most of the group, on the report, the deaths page and the glance card. **Send to raid** posts it without any name.
- The fight list is a page. Every boss of the evening shows all attempts side by side, also after a `/reload`. A pull is compared with the one before it by the time people started to die.
- The deaths page draws the health of a player before each hit, the overkill and the healing in between.
- **My mana** has a curve with lowest mana, mana at death and total mana gained where the client shows mana, and counts with theoretical mana where it does not.
- The glance card stays after a wipe until you close it or pull again. After a kill it closes after 15 seconds.
- Settings carry over to new characters. The log the addon started is recognised after a disconnect. `/flens` always works, also when another addon owns `/fl`.
- Guides & loot (`ForeverLens_Journal`) and BiS & talents (`ForeverLens_BiS`) are load-on-demand addons, on by default. They load after you first open the window, guides and loot also when you enter a raid or dungeon, and never in combat. Untick them in WoW's AddOns list if you do not use them. The addon says when one is disabled, missing or from another version.
- Logging is switched separately for raids and dungeons. Battlegrounds and arenas are never logged.

**Desktop app and offline viewer**

- **Desktop updates** on installed Windows x64 builds can check GitHub Releases and download a verified installer in the background. Checks are manual by default. You decide when to restart. This leaves the game addon alone.
- In **Healing gaps**, select **Ended in death** to go through those gaps from the first death onward. A copied daily summary names the bosses whose kills were inferred.
- **Cast timeline**: every cast of a player or boss on a time axis, with overhealing, cancelled and interrupted casts. **Healing gaps** lists the times when a player stayed below 70% health and no teammate cast a heal on them for 3 seconds, with the casts of every healer meanwhile. Both limits can be changed. Single-hit deaths from full health are no gap.
- **Daily summary**: a head with the evening's numbers, a timeline by the clock with the longest break, the bosses with their best attempts, and **Kill totals** per raid and roster, for kills only or all pulls, with a table of members that sorts, searches and exports CSV. Inferred kills are marked. Short resets can be counted or left out.
- **Supplies & mana → Mana**: effective mana, overflow and lowest mana of the raid, one mana curve per player with potions and larger gains marked on it, every gain of a source once you pick it, and buffs kept apart. The mana before a pull no longer counts, stacked item gains no longer hide each other, and Mana Spring, Mana Tide and similar sources belong to the caster.
- **Quick review** has the tabs Wipe summary (Mechanics after a kill), Team stats and Mana, always opens on the first one, remembers its place and size and does not take the focus from the game.
- The fight page shows the member table without scrolling at 1366 by 700. The raid notes fold away. The chosen tab stays when you go to another pull or boss, and hiding names leaves you where you are.
- **Copy counts** under **Supplies & mana** gives one line with how many had a flask, an elixir and food, without names, ready for raid chat.
- **Every export is without names by default**: HTML, CSV, copied text and **Copy to addon**. **Keep names** writes them. Player codes are the same in every export.
- The app starts with the last evening. The arrows of the daily summary, or **Open** in the settings, bring back older saved logs.
- With two clients writing logs at once the app stays with one of them. **Watch** changes to the other.
- The app repairs an addon with missing folders, offers to remove the folders an update replaced, keeps a short error file for bug reports on your computer and says when the game has not written the end of a fight yet.

**Guides, loot and drop rates**

- Audited and rewrote guides, pull alerts, one-line raid briefs and wipe advice across all 23 raid bosses (including fixing a wrong boss name in Nythus Phase 3, aligning primary ability icons on Onyxia, Sonya and Umbrinoth, and polishing dungeon guide copy).
- Confirmed **Destructive Bindings** (`278948`) on Umbrinoth, refreshed dungeon drop-rate samples (242 bosses / 1,516 rolls / 7,787 loots), and showed the raid token-rate footnote only on bosses that actually drop tokens.

**Fixes**

- Mana from Alchemist's Stone, Dark Rune and Demonic Rune, clipped and delayed gains, and casts that share a moment with a gain.
- Fights whose first swing came before the start of the encounter, deaths of priests in Spirit of Redemption, which no longer counts as time alive, and shields on enemies that die with them.
- The number of a pull is the same on the fight page, in the quick review and in the daily summary: it counts per evening and skips suspected resets. A reset or death that two logs contain counts once.
- The way back from a pull, a member or the boss journal leads to the place you left, with the same tables open, sorted and searched. Older evenings that cannot be read say so.
- In the addon, hidden names now cover players from outside the group in the list of attackers and healers.

### 中文说明

**游戏内插件**

- **首次打开有「使用介绍」**：进门就说清打完一场能看到什么、速览卡长什么样、日志有没有开站位，以及桌面端去哪下。其余空页面也会写明还缺什么、下一步做什么；进团队副本后还会列出本副本首领和上次的进度。
- **桌面端下载入口更清晰**：「使用介绍」、首页、「设置」和左侧「日志」里都提供「NGA 主帖」（中文客户端）和「GitHub 发布页」。插件不会自动跳转网页，点击选中网址手动复制。
- **重做窗口布局**：左侧栏收窄，同一场战斗的所有页面共用一个标题栏，「回蓝」并入战报页签。未击杀先看减员，击杀先看排名；「可躲避」按技能汇总。
- **一句话处理建议**：针对打死人最多的技能，在「概览」、「阵亡」和「战后速览卡」里直接给出应对要点，点「发到团队」就能发到频道，不带任何成员姓名。
- **「战斗列表」改成整页**：当晚每个首领的所有尝试并排成一行，`/reload` 后照样保留，每次尝试都会和上一次对比集中减员的时间点。
- **「阵亡」页新增血量变化**：逐下画出阵亡前的血量、过量伤害与期间治疗。
- **「我的回蓝」**：客户端允许读蓝量时画出蓝量曲线，并列出「最低蓝量」、阵亡时蓝量和「法力回升总计」；客户端隐藏蓝量时改列使用次数、时间点和「理论回蓝」。
- **「战后速览卡」**：未击杀时常驻屏幕，直到手动关掉或下一次开怪；击杀后 15 秒自动收起。
- 新角色自动沿用已有设置；掉线重登后仍认得插件自己开启的日志；`/fl` 被其他插件占用时，`/flens` 始终可用。
- 「首领攻略」和「掉落图鉴」（`ForeverLens_Journal`）、「BiS 配装」和「推荐天赋」（`ForeverLens_BiS`）拆为按需加载子插件，默认启用：首次打开窗口后才加载（攻略掉落进本时也会加载），战斗中从不加载，用不到可在插件列表取消勾选；缺失、停用或版本不匹配时会直接提示。
- 团本和五人本的自动记录独立开关，战场和竞技场不自动记录。

**桌面端与离线网页**

- **「桌面端更新」**：Windows x64 安装版支持从 GitHub Releases 检查更新与后台下载，默认仅手动检查，也可开启自动提醒或自动下载；安装包校验通过后由你决定何时重启安装，不会改动游戏插件。
- **「断疗排查」新增「以阵亡结束」筛选**：按阵亡时间从早到晚定位致命断疗；复制「今日总结」文字时，推定击杀会直接标在对应首领旁。
- **「施法时间线」**：把任意成员或首领的每次施法画在时间轴上，区分过量治疗、取消和被打断。「断疗排查」自动筛选血量低于 70% 且连续 3 秒没有队友施放治疗的时段，并对照当时所有治疗的读条（两个阈值均可调整），满血一击秒杀不算断疗。
- **「今日总结」**：先看整晚核心数字，再看按钟点排布的「时间线」与「最长脱战」，往下是各首领最佳进度。「击杀统计」按副本和团队汇总，支持切换「仅击杀」与「全部场次」，展开可查成员明细、排序、搜索和导出 CSV。「击杀（推定）」单独标记，「疑似重置」支持计入或排除。
- **「补给与回蓝」→「回蓝」**：汇总全队「有效回蓝」、「溢出」和「最低蓝量」，每人配一条蓝量曲线，把药水与大额回蓝直接标在曲线上，选中单个来源可高亮每次触发，增益单独列出。开怪前的回蓝不再计入，同时到账的物品不再互相遮挡，法力之泉、法力之潮等归属施放者。
- **「战后速览」**：分为「团灭经过」（击杀后为「机制回顾」）、「团队统计」和「回蓝」，每次默认先开第一页，记住窗口位置和大小，不抢游戏焦点。
- 战斗页在 1366 × 700 分辨率下无需滚动就能看到成员表，「特别注意」支持折叠。切换场次或首领时停在当前页签，隐藏或恢复姓名也不会跳走。
- 「补给与回蓝」新增「复制统计」：一键生成不含姓名的合剂、药剂、食物人数汇总，方便直接贴进团队频道。
- **所有导出默认不含姓名**：HTML、CSV、「复制文字」和「复制到插件」默认统一用编号代替，勾选「保留姓名」才写入原名，同一成员在各处编号一致。
- 启动时只加载最近一晚；翻看更早存档点「今日总结」的左右箭头，或在「设置」里点「打开」。
- 双开客户端同时写日志时，桌面端稳跟其中一份，点「改为监控」可随时切去另一份。
- 插件缺目录或文件时支持一键「修复」，更新换下来的旧插件支持移到回收站，本机保留简短「错误记录」方便反馈；游戏还没把这场战斗的结尾写入日志时会直接提示。

**首领攻略、掉落与掉率**

- 深度核实并润色全部 23 个团本首领的攻略、「特别注意」、一句话攻略、团灭建议及部分五人本攻略，去除了机翻与模板腔，并修正缚梦者尼苏斯三阶段首领名笔误及奥妮克希亚、索尼娅、翁布里诺斯关键技能图标错位。
- 确认「毁灭腕带」（`278948`）归属翁布里诺斯；更新五人本掉落概率样本至 242 个首领、1,516 场掷骰、7,787 次拾取；团本掉率说明仅在确实掉落兑换凭证的首领页标注凭证算法。

**修正**

- 修正炼金石、黑暗符文、恶魔符文的回蓝统计，以及触顶截断、延迟到账和与施法同刻发生的回蓝归因。
- 修正开怪首击早于开战标记、牧师进入救赎之魂后仍计入存活时间、以及随目标死亡而消失的护盾统计问题。
- 统一战斗页、「战后速览」与「今日总结」的尝试次数编号：按晚从第 1 次起计并跳过「疑似重置」；两份日志重叠记到的同一次重置或阵亡只算一次。
- 从单场尝试、成员页或「首领图鉴」返回时停在离开的位置，展开的表格、排序与搜索条件都会保留；旧存档无法读取时会直接说明原因。
- 插件开启「隐藏成员名」后，攻击者和治疗者名单中来自队伍外的玩家也会一并隐藏姓名。

## 1.5.0 · 2026-12-26 · Playtest / 测试版

- Open **Settings** to hide guides, loot, BiS fitting or talents. The desktop viewer also offers a logs and replay preset. The addon has separate raid and dungeon logging switches. It skips battlegrounds and arenas, leaving manual logs alone.
- Open **My mana** from a boss report, or **Supplies & mana → Mana gains** in the fight viewer. Item and ability icons accompany logged gains, buff windows and gear with passive mana regeneration.
- **Daily Summary** totals damage, damage to bosses, effective healing and consumables across successful pulls. Shared events in overlapping encounters count once. Empty instant resets no longer create wipes.
- **Movement Replay** draws names in precision mode and uses connecting lines to keep crowded points at their recorded coordinates.

### 中文说明

- 插件和桌面端都能隐藏攻略、掉落、BiS 试穿和天赋。桌面端增加「专注日志与复盘」。团本和五人本可分别开启自动记录，战场和竞技场不自动记录，手动日志保持原状。
- 插件战报可直接查看「我的回蓝」。桌面端在「补给与回蓝 → 回蓝排行」按图标查看来源、增益和开战装备的每 5 秒回蓝属性。
- 「今日总结」只汇总击杀场次的伤害、首领本体承伤、有效治疗和消耗品，支持按成员和物品查看。重叠事件只计一次，空白瞬间重置不计入未击杀。
- 「精确落点」可显示姓名和引线，密集站位也保留原始坐标。

## 1.4.3 · 2026-12-26 · Local playtest / 本地测试版

- **My mana** distinguishes a separate, confirmed spell cost from an item gain. If a cast is unavailable, matching a single item loss, a new cooldown and an isolated uncapped rise is marked ≈.
- **Mana gains** shows observed rises throughout the fight and during buffs. Unattributed rises exclude gains already matched in the same interval. This remainder can include passive regeneration and does not count toward the ranking.

### 中文说明

- **我的回蓝**能分辨两次上报的施法扣蓝和物品回蓝。仅凭消耗品数量、冷却和一次独立回升匹配时，用 ≈ 标出推算的来源。
- **回蓝排行**在战后小窗、个人明细和 CSV 分列全场及增益期间的蓝条回升。未归因量逐段扣除同期已知回复，仍可能包含自然回复，不计入实得排行。

## 1.4.2 · 2026-12-26 · Local playtest / 本地测试版

- **My mana** adds up observed rises when the client exposes mana. It matches isolated changes to uses, shows how many uses matched and keeps the rest unattributed. Potential amounts now live in tooltips. The addon still records times and counts when mana is restricted.
- **Quick review** has a Mana tab. Enable **Show mana after each boss fight** under **Logs & shortcuts** while watching the current log to see the recorder's gains and overflow after a kill or wipe. Switch to the team ranking or open the first gain in replay. The setting starts off.
- **Buffs** show positive changes between comparable samples during known windows. These can include other sources. Neither these changes nor estimates are added to recorded gains.

### 中文说明

- **我的回蓝**在蓝量可读时累计蓝条回升，按时间匹配单次变化和触发，显示匹配次数和未归因量。蓝量受限时保留时间和次数，悬停可查看理论值。
- **战后速览**新增「回蓝」。在桌面端「日志与快捷键」开启实时监控和「首领战后自动显示回蓝」，击杀或团灭后自动显示日志实得、溢出及来源。默认选中日志记录者，支持切换团队排行和回放。新开关默认关闭。
- **增益覆盖**单列可比较的蓝量快照在增益期间的回升。该值可能包含其他回复，与耗蓝校正、精神回蓝估算一样，均不计入日志实得。

## 1.4.1 · 2026-12-25 · Local playtest / 本地测试版

- **My mana** automatically records your own identifiable mana sources during boss attempts. After a kill or wipe, click **My mana** on the summary card or type `/fl mana`. Browse up to 40 attempts until you reload or log out. You can leave the desktop app closed.
- **Potential** ranks sources by their upper estimate before overflow. Inspect usage times, buff uptime and the evidence for each row. An equipped trinket or set with no visible proc shows a dash. A visible net rise can include other gains.
- **Team import** remains available at `/fl mana team` for gains and overflow recorded in the combat log. Both views keep their own data.

### 中文说明

- **我的回蓝**会自动记录每一场首领战中可辨认的个人回蓝来源。击杀或团灭后，点速览卡上的「我的回蓝」或输入 `/fl mana`。无需桌面端或粘贴，本次登录保留最近 40 场，重载或退出后清空。
- **理论回蓝**按未扣溢出的估算上限排序，可查看使用时间、增益时长和记录依据。装备了蓝龙或坚贞 4 件但未观察到触发时显示横线。蓝量可读时的「同期净增」可能包含其他回复。
- **团队导入**改用 `/fl mana team`，保留日志里的实得和溢出，与个人自动记录分开。

## 1.4.0 · 2026-12-25 · Local playtest / 本地测试版

- **In-game reports** now include enemy damage taken. Use `/fl enemies` after combat and select a target for the available sources or abilities. New characters start with the minimap launcher enabled. Existing settings are preserved. Use `/fl icon on` to restore it.
- **Mana gains** ranks recipients by recorded gains and shows overflow separately. Select a source, expand its ticks, replay the moment or export CSV. Spirit regeneration estimates for Innervate and Blue Dragon stay outside the totals.
- **Copy to addon** takes the current fight from the desktop or offline report to `/fl mana`. Paste it out of combat. The imported fight is independent of the game meter and is cleared on reload or logout.

### 中文说明

- **怪物承伤**可在战后用 `/fl enemies` 直接查看。桌面端还能拆分同种怪物，按成员展开技能，并追到首次命中的回放。新角色默认显示小地图按钮，老角色沿用原设置，输入 `/fl icon on` 可以找回。
- **回蓝排行**按成员实际获得的法力排序，单列溢出。支持按来源重排、逐次回放和 CSV 导出。激活与蓝龙的精神回蓝估算单列，不加入实测总量。
- **复制到插件**会复制当前整场战斗的回蓝汇总。在游戏里脱战后打开 `/fl mana` 粘贴，重载或退出后清除。旧战报未保存明细时，需要重新导入原日志。

## 1.3.2 · 2026-12-24 · Enlarged 3D boss viewer & full portrait coverage / 首领 3D 大图查看与模型全覆盖

- **Interactive 3D boss viewer**: Journal portraits are now larger across both the addon and desktop. Click the portrait beside any boss’s name to rotate, zoom, and reset with a right-click; closing the preview puts you right back on the same page.
- **All 267 encounters covered**: Verified the final four Barrow Deeps encounters against the live client (`1.60.1.71619`). All 267 journal encounters now have offline 3D models on desktop, and Torment of the Sayaad lets you toggle between Ravus and Darlissa.
- **Better framing & lighter idle rendering**: Reframed Onyxia, Kathris the Haunted, and 157 desktop creature cameras. Both apps pause background portraits while an enlarged model is open, the addon keeps recycled rows and icons steady while scrolling, and desktop caches small idle loops while using WebGL for the enlarged viewer when available.
- **Daily summary & item `249523`**: Renamed **Night** to **Daily summary** (cross-midnight sessions and older links keep working). Item `249523` (*Formula: Enchant 2H Weapon - Strength*) now displays its Enchanting (290) requirement and permanent +25 Strength effect, with both English and translated Chinese titles searchable.
- **Upgrading from 1.0.x?**: Both addon editions are now one unified `ForeverLens-Addon-1.3.2.zip` (tagged for patch 1.60.2 / `16002`). Since 1.0.0, ForeverLens has added a redesigned addon UI, estimated loot drop chances plus trash/rare/chest tables, Phase 1 BiS 3D fitting & 51-point PvE/PvP talent trees, 3D boss & mob portraits, one-click guide sharing, Daily summary, enemy shield damage tracking, multi-log deduplication, and 5× smaller default HTML exports.

### 中文说明

- **首领 3D 大图查看**：插件和桌面端的图鉴列表与详情头像都已放大。点首领名字旁的头像即可打开大图，支持拖动旋转、滚轮缩放和右键复位，关掉后自动回到刚才那页。
- **267 场首领模型补齐**：深穴最后四场首领战的外观已按 `1.60.1.71619` 实机核对，桌面端 267 场首领战现已全部配齐离线 3D 模型；打开「萨亚德的折磨」大图可切换查看拉弗斯和达莉莎。
- **镜头与性能打磨**：修正了奥妮克希亚、鬼影缠身的卡斯里斯及 157 个桌面端生物的取景角度；打开大图时两端自动暂停后台头像，插件滚动列表只加载新进视野的模型（重载期间保留图标不闪白框），桌面端复用小头像待机帧、大图优先走 WebGL 渲染。
- **「今日总结」与配方 `249523`**：原「今晚」更名为「今日总结」，跨午夜活动和旧战报链接照常生效。通灵学院配方 `249523` 补全了附魔 290 要求与双手近战武器永久 +25 力量说明，中英文名称均可搜到。
- **从 1.0.x 直接升级速览**：独立版与配套版插件已合并为同一个 `ForeverLens-Addon-1.3.2.zip`（已标注兼容下个补丁 1.60.2 / `16002`）。相比 1.0.0，1.1–1.3 系列陆续带来了全新插件界面、估算掉率与小怪/稀有/宝箱掉落、九职业 28 套 P1 BiS 3D 试穿、全职业 PvE/PvP 51 点天赋树、3D 敌人头像与大图查看、攻略一键发队、「今日总结」、打盾伤害计入输出、多队员日志去重以及体积缩小约八成的精简导出。

## 1.3.1 · 2026-12-24 · Enemy portraits, BiS and talent builds / 敌人头像、毕业配装和推荐天赋

- Matched bosses, trash packs, and wipes to 3D portraits by default in the fight list and journal (switchable to 2D icons in settings; four Barrow Deeps bosses temporarily kept icons until 1.3.2).
- Added rotatable Phase 1 BiS previews with Idle and Combat Ready stances, source tracking, and dedicated artwork across all 28 spec profiles.
- Added 51-point PvE and PvP talent trees with step-by-step order, rank tooltips, and prerequisites; removed the old My Gear tab (`/fl gear` now opens BiS).
- Kept native Traditional Chinese client spell names across talent tooltips, point order, and screen-reader labels (the earlier `1.3.0` tag was a test build).
- Added one-click Copy and Send for short boss briefings in `/fl guide` (messages only send on explicit click), and fixed sidebar button contrast on hover.

### 中文说明

- 战斗列表和图鉴默认按场次匹配 3D 头像（含首领、小怪和团灭），设置里可切回 2D 图标（深穴四场暂留原图标，已在 1.3.2 补齐）。
- 九职业 28 套 P1 BiS 配装支持旋转试穿和普通/战斗待机切换，点装备直接查掉落与兑换路线，每套专精配有独立原画。
- 插件移除「我的装备」（原命令 `/fl gear` 改为打开 BiS），新增三系完整天赋树展示 PvE / PvP 51 点方案，悬停看详情、按箭头看加点顺序。
- 繁中版天赋提示、加点顺序和读屏标签统一改用客户端原名（`1.3.0` 为测试标签）。
- `/fl guide` 新增复制简明攻略与一键发到小队/团队/副本频道，同时修复侧栏按钮悬停时背景过亮的问题。

## 1.2.2 · 2026-12-24 · Interactive 3D fitting room / 整套试穿

Drag the full BiS outfit on the character sheet in the app or offline HTML. Switch between 18 display models and inspect melee or ranged weapons. In game, the addon fits the set automatically on your own character outside combat. Reset restores the preview. Your equipment stays unchanged.

- 桌面端和离线网页在装备栏中央直接展示所选 BiS。支持九个种族的两种体型、拖动旋转、滚轮缩放和放大查看。点选远程武器可切换手持外观。
- 游戏内脱战后打开 `/fl bis`、切换专精或更改阵营时，插件自动在当前角色模型上试穿整套。可以还原或单独试穿。外观加载期间保留立绘，进入战斗即停止试穿。

## 1.2.1 · 2026-12-24 · Character sheet and spec artwork / 角色面板与专精原画

The app and addon now share a character sheet with distinct banners for 28 builds. Pick a slot to trace the item's source. Desktop retains the searchable list and shows class artwork offline. Use `/fl bis` in game to preview one item or a full set on your character outside combat. Drag to rotate, scroll to zoom and right-click to recenter. The addon sidebar also opens your equipment and talents directly.

- BiS 默认按角色面板排列。防具和饰品分列两侧，武器在下方，选中装备即可查看来源。桌面端可切到列表，跨专精搜索自动列出结果。
- 九职业 28 套配装各有对应的天赋背景，猫、熊分开。桌面端和离线网页展示职业立绘。插件在脱战后可用自己的角色预览单件或整套外观，支持旋转、缩放和还原。进入战斗或模型不可用时显示立绘。
- 插件侧栏、导航、战报和掉落页沿用桌面端的图标、配色和层级。我的装备与天赋可以从侧栏直接打开。

## 1.2.0 · 2026-12-24 · Gear, talents and BiS / 装备、天赋和毕业推荐

Both apps include Phase 1 targets for all nine classes, item sources and rank-by-rank talent previews. The addon compares the local player's gear and supports a dressing room outside combat. Desktop previews separate base stats from enchants at pull. Updated loot estimates retain unknowns and distinguish tokens from rewards. Camping buffs now explain how another buff can suppress their benefit.

- 桌面端和游戏内新增 P1 配装，覆盖 9 个职业的 27 系天赋。野性分猫和熊，另有生存猎、戒律牧的团本前清单。每件装备都能查获取方式，套装从掉落凭证追到任务。
- 战报和回放的装备与天赋可悬停或键盘聚焦。装备区分基础属性、开战时附魔和临时效果。露营光环注明同类增益覆盖规则。
- 插件新增 /fl bis、/fl gear、天赋查看和脱战试穿。增加离线属性提示，优化战报数值和掉落列表。使用当前客户端名称，缺少正式译名的项目标明暂译。
- 刷新地下城掉落样本，区分一张配方和任意配方、凭证和成品。存疑几率留空。同步守望者的储物箱拾取条件和特定生物套装加成的远程说明。

## 1.1.0 · 2026-12-23 · New addon look, drop chances, the evening at a glance / 插件新界面、掉落几率与整晚总结

### Highlights

- **Addon**: a new look that opens every fight with what mattered most and gives small groups one table, drop chances for boss loot, item search by name or by Shift-clicking an item, trash, rares and chests for 29 instances, a switch for advanced logging, results that survive /reload, and a log that keeps running for five minutes after you leave. One file replaces the Store and companion editions.
- **Desktop**: a page for the whole evening with every attempt, the time spent and the five deadliest abilities; the newest logs on the home page; two members' logs of the same pull counted once; boss fights without an end marker kept, with a kill marked as estimated; the boss's health after a wipe and the closest attempt; hits under crowd control no longer held against a member; absorbs in the healing ranking; exports about a fifth of the size; three text sizes; a question before unsaved work is lost; and an app that also works from a path with a small drive letter such as `d:\`, without a 160 MB copy of the installer left behind. Logs saved by 1.1.0 do not show up in 1.0.2. They are back once 1.1.0 is installed again.
- **Loot data**: chances per kill from public loot records (EG Link, Forever Drop Tables), 41 wrong entries removed, missing raid epics, belts, bracers, tribute items and shared recipes added. 2,038 items and 3,744 boss drops in all.

**One addon file for every channel. Update both the addon and the desktop app. / 插件只剩一个文件，插件和桌面端都要更新。**

### 插件

- 界面重做。概览先写这一场最要紧的一件事，再列全队数字和排名，六人以内的小队换成一张总表。阵亡页列出倒地前每一下掉的血和补回来的血。
- 掉落页写明装备的掉落几率。
- 掉落可以按物品名、英文名或编号搜索。按住 Shift 点物品会填进搜索框，`/fl loot` 后面也可以跟物品名或链接。
- 29 个副本的首领列表最后多了「小怪、稀有与宝箱」。
- 高级战斗日志可以直接在插件里打开。离开副本 5 分钟后才停止记录，跑尸不再把日志切成两段。战场和竞技场不记录。
- 首领战的胜负在 `/reload` 之后还在，看过的首领战不再受 30 段上限影响。别人打到的小怪也不会顶掉你正在看的战报。
- 首领的关键读条没断住时，打断页会标出来。
- 解释界面和提醒常识的文字都去掉了。
- 1.0 的独立版和配套版合并，各渠道都用 `ForeverLens-Addon-1.1.0.zip`。

### 桌面端

- 新增「今晚」页：击杀首领、开怪次数、时间花在哪里、每个首领的每次尝试，以及致死最多的五个技能。「复制文字」生成几行总结，不含队员姓名。
- 图鉴写明装备的掉落几率，也列出小怪、稀有和宝箱的掉落。
- 主页列出日志文件夹里最新的六份日志，点一下就读。设好目录后，启动时直接读你自己的日志。
- 两名队员的日志一起导入时，两人都录到的同一把只算一次，电脑时钟不一致也认得出。
- 日志缺少结束标记的首领战算到最后一次交手，首领全部倒下记为「击杀（推定）」。奥妮克希亚巢穴的小怪不再漏掉。夏令时切换的那一夜，场次顺序不再错乱。
- 导入出错时逐份写明原因。
- 未击杀的场次写明首领还剩多少血，标出最接近的一把，可以和上一次对比。
- 被控时吃到的伤害不再记到个人。治疗排名计入护盾。首领名字与战斗名不同时，最后一击也算得出来。
- 从阵亡记录进回放，提前 6 秒开始播，按 Esc 回到原处。
- 启动更快，浅色主题不再先闪一下深色。文字大小可选 100%、110%、125%。窄窗口的图标下有名称。
- 存档按日志分份保存，设置里可以逐份移除。存档换成了新格式，退回 1.0.2 会看不到，装回 1.1.0 就又有了。
- 导出默认「精简」，演示数据从 48.3 MB 降到 10.6 MB。
- 退出前会先问未保存的日志和判定。页面出错时自动恢复，浏览器的后退键也能用。
- 装在小写盘符的路径（如 `d:\ForeverLens`）里也能正常使用。安装后不再留下一份约 160 MB 的安装包，旧版留下的也会清掉。
- 更新插件没成功时，写明接下来怎么做。
- 没启动过游戏也能先装插件。设置里多了「打开发布页」和「反馈问题」。插件里记着更新的桌面端版本时会提示，不联网。
- 复盘助手按系统代理联网。
- 使用帮助和各页说明重写，只留需要知道的。

### 掉落数据

- 掉落几率整理自 [EG Link](https://github.com/JIVESCORP/eg-link-output-wowf)（CC BY 4.0）和 [Forever Drop Tables](https://github.com/valcheffnet/DropTables)（CC BY-SA 4.0）的公开拾取记录。荒野之王、奥普国王、苏斯、塞尔德林、亚雷恩和索托斯，以及践踏者克雷格还没有足够的记录，几率留空。
- 去掉 41 条错误的掉落：世界掉落、商人出售的腰带，以及从未见该首领掉过的物品。补上深穴和海加尔峰的 5 件史诗、军需官兹格雷斯的腰带和护腕、戈多克贡品的 19 件物品，以及失踪的矮人和哈卡的化身的共享配方。和首领一起出场的单位掉的物品标为「随从」。
- 九套 60 级地下城套装的每一件都能查到出处。更正或补上 127 件物品的耐久度。
- 现在共 2,038 种物品、3,744 条首领掉落。

## 1.0.2 · 2026-12-23 · Boss results, shields and names / 首领胜负、护盾与姓名

### Highlights

- **Addon**: boss kills and wipes are linked again (the client writes "(!) " before boss names), names stay after members leave, deaths show health before each hit and which creature dealt it, ranks are easier to read. It also names patch 1.60.2, so patch day does not mark it as out of date.
- **Desktop**: logs from the Americas and from half-hour time zones can be read. A minus sign in the time zone made earlier versions refuse the whole log. Damage on enemy shields counts for its dealer and every shield is listed. Reports saved or exported with an earlier version keep their old numbers. Import the log again in 1.0.2 to update them. Mechanic hits include boss abilities that the log does not credit to an enemy. Unavoidable hits are no longer put on a member. Falls and hits without a source carry one name everywhere. Leaving a guide card that was opened from a review tip no longer empties the whole page. Trash fights are no longer titled after a mind-controlled member. Rulings survive a new scan. Reports are exported without names, realms, dates and log file names unless you choose otherwise. An older companion addon can be updated from the app. The English interface no longer shows Chinese while a log is imported. The copy buttons and the full-screen replay work.
- **Loot and guides**: 33 vendor patterns removed from 40 dungeon bosses, six raid guides corrected, and each guide shows when it was last checked.

**Update both the addon and the desktop app. / 插件和桌面端都要更新。**

### 插件

- 首领战的击杀和未击杀能对上了。客户端会在首领战名字前加「(!) 」，旧版因此认不出首领：只看未击杀的列表是空的，「看掉落」和针对首领的建议也不出现。
- 队友退组后，已经读好的战报不再变成「身份未提供」。
- 阵亡页写的是受击前的生命和百分比，并注明是哪个怪打的。摔死、溺水和岩浆也写明死因。
- 名次更清楚，色条不再穿过数字。
- 插件已标注下一个补丁 1.60.2，更新当天不会被当成过期插件。

### 桌面端

- 美洲和半小时时区的战斗日志能读了，以前会整份拒绝。
- 打在敌方护盾上的伤害计入输出。实测迷时军团，以前全团最多少算 13%，个人最多少算 25%。伤害页列出每个护盾多久打破、谁打得最多。旧版保存或导出的战报仍是旧数字，要在新版里重新导入日志。
- 「机制命中」补上日志没有记在敌方名下的首领技能，例如真菌感染、相位撕裂和投掷巨石。坠落单独列出。
- 躲不开的不再记到个人：坦克带着混沌烙印时踩到的邪能火焰，恶臭瘴气头两跳的波及。没带烙印的人踩到火，看到的是给自己的提醒。投掷巨石开始记到个人。
- 从机制复盘点开技能卡，再离开图鉴，整个页面不再变成空白。
- 小怪战不再拿被精神控制的队员当标题。
- 重新扫描日志后，手工判定不再清零。保存到本机的判定，重启后也还在。
- 导出的复盘文件默认不含姓名、服务器、日期和日志文件名，需要时可以保留姓名。
- 配套版插件较旧时可以直接「更新插件」，旧文件夹留作备份；独立版到原来的网站更新。插件比桌面端新时不再报警。
- 英文和繁体界面里残留的简体文字已补上翻译，例如导入进度和复盘助手的报错。更正一批繁体用字。
- 图鉴、装备和复盘页的复制按钮、「站位回放」的全屏按钮能用了。
- 两场地下城首领战（不死守护者、暴掠龙猎手）补上击杀瞬间的伤害。
- 坠落和没有来源的伤害，各页写法一致，点「相关事件」只列出对应的记录。

### 掉落与攻略

- 去掉 33 张只有商人出售的图纸，涉及 40 个地下城首领。现在共 1,682 种物品、3,720 条掉落关系。
- 按近期热修和实战记录更正 6 篇团本攻略：阿拉罗的复苏、腐朽古树、希尔维斯翠丝与风暴怨灵、深渊者加拉里斯、萨亚德的折磨、德利纳尔·歌木。
- 每篇攻略显示自己的核对日期。

## 1.0.1 · 2026-12-22 · Desktop addon detection / 桌面端插件识别修复

**Update the Windows app only.** Both addon editions and the offline viewer remain at 1.0.0.

- The desktop app recognizes both the standalone and companion addons. It identifies mixed installations and names the first missing, unreadable or changed file. Rechecking leaves the installed files untouched.

**只需更新 Windows 桌面端。** 新手盒子独立插件、桌面配套插件和离线网页版均保持 1.0.0。

- 修复桌面端误报新手盒子等渠道安装的独立插件。设置页会显示独立版或配套版，遇到混装、文件缺失或暂时无法读取时给出具体提示。重新检查不会覆盖插件。

## 1.0.0 · 2026-12-22 · First public release / 首个公开正式版

- **In-game addon**: Automatic dungeon and raid combat logging, post-boss glance card, six-tab `/fl` report panel (Overview, Damage, Healing, Damage Taken, Interrupts & Dispels, Deaths), role guides (`/fl guide`), and boss loot with native tooltips (`/fl loot`).
- **Desktop app & offline viewer**: Live log tracking and manual log import, 2D movement replay with automatic instance maps, multi-pull comparison, pre-pull and in-combat consumable timelines, wipe review, dedicated Sonya Darkhallow breakdown, and boss journal covering 267 encounters and 1,715 items.
- **Unified 1.0.0 distribution**: Windows x64 installer, desktop companion addon, standalone Store addon, and offline HTML viewer released together. Original code is licensed under [MIT](LICENSE); game artwork and third-party materials are documented in [ASSETS.md](licenses/ASSETS.md).
- **简体中文**：《魔兽世界：无限》1.60.1 首个公开正式版，同步发布游戏内独立插件（进本自动记日志、战后速览卡、六页战报、分职责攻略与掉落查询）、Windows x64 桌面端及免安装离线网页版（站位回放、多把对比、消耗品时间轴、机制复盘与深穴索尼娅专项复盘）。详见[中文说明](README.zh-CN.md)与[安全与隐私](SECURITY.md)。

## 0.13.2 · 2026-12-22 · 角色全名与复盘提示

- 成员表、个人明细、站位回放和战后速览显示「名-姓」，省略服务器和地区。可按名或姓查找。全名相同的成员用序号区分，匿名模式仍只显示队员编号。
- 复盘助手能识别两段姓名。发送预览会隐藏姓名及单独提到的姓氏，多人共用的简称不会自动匹配给其中一人。
- 桌面端和插件的改进建议统一为「如何提升」。索尼娅的倒坦、法球和点名记录使用更明确的时间和伤害说明。

## 0.13.1 · 2026-12-22 · 深穴索尼娅复盘

- 战斗总览和机制复盘增加索尼娅专页。按日志实际出现的复仇之魂计数，分开看化身控制、法球命中与免疫、刀扇、渡鸦印记和倒坦前 5 秒。跑线区分点名者和其他承伤，倒坦可逐把对照本体与化身的攻击。
- 游戏插件在客户端较晚返回分段时再次核对本场。名称不一致时，可单独查看时长接近的新分段，保留原有归属。

## 0.13.0 · 2026-12-21 · 插件界面重做与 Mac 本机构建

- 游戏内插件换了新界面。面板缩到 820×520，可缩放到 70%–135%。顶部只留「战报」「掉落」「攻略」，原来的主页、场次和团本页合并成场次列表。
- 战报分为概览、伤害、治疗、承伤、打断与驱散、阵亡六页。概览一屏列出线索、排名、打断、驱散和阵亡，点小标题或成员跳到对应页。
- 首领战结束后弹出战后速览卡，15 秒后收起，小怪不弹。可改成只在未击杀时弹出或关闭。原来的「团灭后自动打开复盘」由它取代。
- 图标改为方形裁切，不再使用遮罩，边线按整像素绘制。0.12 里图片只显示一角的问题由此绕开，仍需在游戏内确认。`/fl lab` 提供一页实机验证画面。
- 掉落改为两栏。客户端提供链接接口时，按住 Shift 点击可把物品发到聊天框。攻略先列开打前要记住的几条，再按职责展开。
- 十种客户端语言重新排版并核对译文，三档缩放下不截字。
- 桌面端与插件统一用词：没打过的一把叫「未击杀」，全队倒下叫「团灭」。统计页签按伤害、治疗、承伤、打断、驱散、阵亡排列。「机制复盘」把减员过程并入结论卡，统计数字移到标签一行。
- Apple 芯片的 Mac 可以用 `npm run package:mac` 在本机构建桌面端：识别 Mac 的游戏目录，快捷键改用 ⌘ 组合，关闭窗口后留在程序坞，带系统菜单栏。不提供 Mac 安装包。
- 预检新增一条：新样式的颜色取自 `src/tokens.css`，旧样式里写死的色值只减不增。

### Highlights

- A redesigned in-game addon: an 820 by 520 panel that scales from 70% to 135%, three entries (Report, Loot, Guides), six report pages and one fight list in place of the old home, history and raid pages.
- A glance card after each boss fight, shown for 15 seconds. It replaces the review that opened after a wipe.
- Square icons without masks and borders drawn on whole pixels. `/fl lab` is a bench page for checks only the live client can answer.
- Two-column loot with a chat link when the client offers one, guides that lead with what to remember before the pull, and all ten locales laid out again.
- Desktop and addon now share their terms and the order of statistics. The review page folds the death sequence into its summary card.
- Apple silicon Macs can build and run the desktop app locally, with ⌘ shortcuts, a menu bar and Dock behaviour. No Mac download is published.

This private candidate has not been submitted to addon platforms. The Windows installer is unsigned. This version was built and tested on a Mac: the Windows installer build, Windows installation and live game validation remain pending.

## 0.12.1 · 2026-12-20 · 首领图鉴与客户端核对

- 图鉴暂时隐藏达拉然城的法力怨魂。等有确切的独立击杀记录再复核。保留原始战斗记录。
- 插件、桌面端与离线版的图鉴均列出 267 场战斗，全部可查掉落。达拉然城列出 8 场，最后一位是大法师之影。
- 可选的[物品核对插件](docs/PROBE.md)可从同版本客户端查询缺失的简繁物品名。导入结果仅在当前窗口生效。独立上架包不含核对插件。

### Highlights

- The addon and companion journal now list eight encounters in the City of Dalaran. Mana Wraith stays hidden pending a verified kill. Combat logs remain available.
- All 267 visible encounters have loot previews. An optional, separate probe can fill missing Chinese item names for the current window from a matching game client.

## 0.12.0 · 2026-12-20 · Boss loot and full artwork

- 首领图鉴新增「掉落」，覆盖 267 场战斗、1,715 种物品和 3,844 条掉落关系。全部 23 位团本首领均有记录。法力怨魂的专属掉落仍待核实。
- 游戏中悬停整行显示原生物品提示。桌面端和离线网页支持三语查询、装备属性、触发效果与 28 套装备的分档加成。支持悬停、点按与键盘查看。
- 图鉴职责统一为「坦克、输出、治疗」。修复繁中搜索、名称缓存、长文本、回放操作和部分中英混排。
- 所有版本使用完整美术，移除临时图像和首领技能替代头像。四个平台的本地上架资料提供 24 张三语预览图，可在放大的掉落页检查装备。
- 插件按需创建面板，优化战斗期间的数据读取和异步物品加载。桌面端改进日志轮换、配置清除和插件安装失败恢复，增加安装包架构与素材校验。

### Highlights

- Browse 1,715 items across 267 encounters, including every raid boss. Check the game tooltip on hover, or search by name or item ID offline. Inspect base stats, effects and set bonuses with a mouse, keyboard or touchscreen. Mana Wraith is marked unverified.
- Full artwork in the standalone addon, companion, offline reports and multilingual submission previews. Review seven interactive loot rows in the expanded local preview.
- Improved role labels, localization, addon panel allocation and item caching. Strengthened log rotation, interrupted installation recovery, private data handling and release checks.

This private candidate has not been submitted to addon platforms. The Windows installer is unsigned. Windows installation and live game validation remain pending.

## 0.11.0 · 2026-12-20 · Localized addon and submission candidate

### 本次更新

- 插件与桌面端统一使用小圆角矩形的导航、筛选、标签和操作按钮。调整了搜索框、选中态、焦点和长标题换行，保留深浅主题。
- 插件跟随十个客户端地区，覆盖 32 个副本分区、268 位首领、三种职责和团本注意事项。两种西语共用攻略，副本与首领名按地区区分。未知语言回退英语。
- 桌面端、离线页面、战后速览与托盘支持简中、繁中和英语，保留旧版手动选择。首领可跨语种查找，合剂按同一法术 ID 核对，简繁中文俗称都可搜索。
- 新增 [Store 候选包与上架资料](docs/SUBMISSION.md)，含独立插件、原创图形、三语文案、项目图标、离线预览和四个平台的申请说明。尚未向任何平台提交。
- 机制复盘强调核对事件与分工。分享个人战报前提示原始身份信息，使用外部模型前需核对本次内容并确认许可。游戏插件不上传日志。

### Highlights

- Compact rectangular controls, clearer selection and focus states, and space for long translated encounter names in both themes.
- Ten addon locales with 268 encounter guides. Desktop, offline reports, recap and tray support English, Simplified Chinese and Traditional Chinese. Search across regional boss names or match consumables by ID.
- A separately built original-art addon for submission review, with a local logging guide, listing copy, logos, and labeled offline previews. No external listing was submitted.
- One-time review before sending a model prompt. Changes to the preview, endpoint, model or language invalidate the confirmation.

The Windows x64 installer is unsigned. Test on Windows and in WoW Forever before public distribution. Translations still need in-game and native-speaker review.

## 0.10.0 · 2026-12-20 · Full Art private preview

### 本次更新

- 插件左侧可以切换主页、战报、场次、团本、图鉴和设置。场次与图鉴支持搜索，成员明细可跨指标查看。调整了深浅主题、窄屏缩放、职业配色和战斗锁定提示。
- 插件按战斗保留正确的时长，稀疏列表不再漏掉后面的成员和技能。缺失的统计与不确定的猎人阵亡单独标明。
- 桌面端增加可收起侧栏、最近战报和窄屏导航。主页和战后速览均可直达消耗品。由光环进入消耗品时保留成员，由回放返回时保留筛选。
- 合剂分开显示开战快照、根据较早记录推定的开场状态和成功施放。补齐战前超过 30 秒的合剂证据，可搜自然侵攻合剂、自然轻功合剂或 `#1293741`。旧存档请重新导入日志。
- 逐次配对近战命中，接收延迟到达的落地记录，修正光环降层、死亡前后事件和不同页面的统计差异。
- 增加 [插件离线预览](tests/addonPreview.mjs)、中英文截图与合成演示用例。安装包未签名，真实 Windows 安装和游戏内行为仍需验收。

### English

- Search fights and guides in the addon, switch between player metrics, and review incomplete summaries without losing later rows or replacing the fight duration. Uncertain hunter deaths are flagged for review.
- Navigate reports with the collapsible desktop sidebar or compact controls. Jump from Home or quick review to supplies and follow an opening effect back to its evidence.
- Separate snapshot evidence, inferred flask coverage and successful casts. Flasks can be traced up to two hours before the pull. Reimport original logs to recover missing evidence in older reports.
- Pair melee hits individually and reconcile late packets during live following. Correct stack decreases, death windows and cross-view totals. Add offline addon previews and synthetic regression cases.
- The unsigned Windows installer and in-game behavior still require live validation.

### Included from the local 0.9.0 preview · 本次一并收录此前的本地预览

**0.9.0 预览 · 副本记录、双端战报、职责攻略与尝试对比**

Member loadouts, reviewed guides for all 23 raid bosses, guide phases on the timeline, replay measuring tools, card-backed review advice, addon alerts, modular stylesheets, a redrawn mark, and a repository-wide copy polish.

### 中文

- 数据分析合并统计明细、事件查找和尝试对比。按目标查看转火，分开统计首领回血和净伤害，从两次尝试的血量曲线回看关键时刻。
- 首页和总览提示日志间隔。混合近战记录按攻击方向补计，修正恶毒、同化和火息术的复盘线索。
- 游戏内面板加入副本封面、首领图集、成员柱形图、技能占比和阵亡时间分布。`/fl desktop` 可复制桌面端下载链接。
- 登录已在副本内、读条结束及脱战后检查日志开关。出本只关闭插件发起的记录。小地图优先注册 LibDBIcon，保留具名原生按钮兼容路径。

- **装备与天赋**：战斗总览新增「装备天赋」页签，成员详情顶部同步展示精简摘要，读取开战快照中的 19 格装备、永久/临时附魔与三系天赋树。离线数据表与图标由 `scripts/gamedata.mjs` 生成。
- **团本首领攻略**：全部 23 个团本首领均补充了「特别注意」、技能卡、开打前准备和阶段说明，并标明是否已结合实录日志核对。战斗总览顶部直接展示本场首领的特别注意。
- **时间轴攻略阶段**：首领时间轴新增「攻略阶段」轨道，依据血量、施法、时间或单位出场自动标记阶段切换点；悬停查看阶段说明，点击直接跳转，仅依攻略估算的时间标注 `≈`。图鉴阶段列表也会同步显示本场实际触发时间。
- **回放测距与范围圈**：站位回放新增测距尺（最多 4 条，端点可锁定并跟随单位）和范围圈（支持预设与 1–100 码自定义半径，实时统计圈内人数，并自动带出技能卡提及的码数）。
- **回放站位辅助**：支持分散检查、成员到首领距离提示，以及播放指针当前敌方施法的技能应对提示。
- **抓战犯联动技能卡**：已识别技能的改进建议直接引用技能卡的应对文本，两处口径完全一致，点击「技能卡」标签可直达图鉴对应卡片；复制提醒、战后速览和复盘助手均复用同一段文字。
- **游戏内插件**：团本首领攻略默认优先显示「特别注意」，可切换到 T、DPS、治疗三种职责。地下城直接展示三种职责。
- **界面样式重构**：统一颜色、圆角与间距至 `src/tokens.css`，浅色主题色值改为显式编写；样式按页面拆分至独立文件，清除无效规则，优化窄屏图鉴封面对比度与成员占比条。
- **新应用标志**：重绘为金色丝带缠绕的无限符号并在右环嵌入镜头，同时为小尺寸图标提供加粗版本。
- **文案与术语统一**：全面润色应用界面、复盘建议、游戏插件、268 篇副本攻略及项目文档的中英文文案，统一魔兽世界无限服专有名词与技能译名，去除生硬的机翻与 AI 口吻。

### English

- Analysis now groups Breakdown, Events and Compare. Review target switches, boss recovery, net damage and health samples, then replay either pull at the selected time.
- Reports flag recording gaps and partially recovered melee events. Review rules handle Malignancy, Assimilation and Flame Breath.
- The addon adds instance artwork, player and ability bars, a death timeline and a copyable desktop link. It rechecks logging on login, zoning and leaving combat, and registers its launcher with LibDBIcon when available.
- The journal and addon use three roles across all 268 encounters. Raid preparation and alerts were rewritten in both languages.

- **Loadouts**: Added a Loadout tab under Fight Overview plus a compact strip in the member report, reading gear, permanent/temporary enchants, and talent trees from the pull snapshot. Offline tables and icons are built by `scripts/gamedata.mjs`.
- **Raid guides**: All 23 raid bosses now include Watch out alerts, ability cards, setup notes, and phase breakdowns, clearly labeled as log-verified or source-based. The fight overview surfaces the current boss's alerts at the top.
- **Guide phases on the timeline**: Added a Guide phases track to the boss timeline derived from boss health, casts, timers, or unit spawns. Hover to read phase notes, click to seek, and check `≈` markers for source-estimated timings. The journal also shows when each phase began in the current pull.
- **Replay ruler & range rings**: Measure up to four distances (with endpoints pinned to moving units or map coordinates) and place preset or custom 1–100 yd range rings that count nearby units and surface distances mentioned on ability cards.
- **Replay positioning helpers**: Added spread checks, distance-to-boss readouts, and live ability hints at the current playhead.
- **Card-backed review advice**: Advice for recognized abilities quotes the guide card verbatim and links straight to it in the journal. Copied reminders, quick review, and the assistant share the exact same text.
- **Companion addon**: Raid boss guides now open on Watch out alerts with a one-click toggle to role tips; dungeon bosses stay on role tips.
- **Stylesheets**: Consolidated design tokens in `src/tokens.css`, moved light-theme values into explicit rules, split page stylesheets cleanly, removed dead CSS, and refined narrow-width journal contrast and share bars.
- **New mark**: Redrawn as a gold ribbon infinity loop framing a lens in the right loop, with a bolder variant for small icons.
- **Copy & terminology pass**: Polished Chinese and English phrasing across the UI, review rules, addon, all 268 boss guides, and documentation for natural readability and consistent WoW Forever terminology.

## 0.8.0 · 2026-12-18 · Private preview / 私测

**Full Art** · 补充完整美术资源与插件团本头像图集，重新生成中英文演示截图。应用与插件版本为 0.8.0。

The Full Art release adds the game artwork library and addon portrait atlas used by the installed 0.8.0 build, along with refreshed synthetic demo screenshots for both READMEs.

### 中文

- **首领图鉴**：补全 23 个团本与 245 个地下城条目的双语职责攻略，支持查看参考资料来源，并能从技能直达当前战报核对。
- **消耗品**：新增开战快照、合剂、药剂、食物、世界与团队增益检查；追踪开怪前 30 秒及战中药水、符文、回蓝溢出、有效治疗和生命消耗，并打通成员详情、事件查找、回放、本地速查和 CSV 导出。
- **抓战犯**：新增「成员复盘」与「团长计划」，自动合并连续地板命中，区分待核实、已确认和已排除，统计跨场重复率、承伤占比、关联阵亡与 6 秒集中掉血时段；漏断与漏驱经团长核实后再指派，结论支持保存到本机。
- **游戏插件**：新增双语攻略与战后机制提示，在客户端允许的接口范围内提供即时速查；完整时间轴与走位回放仍由桌面端承担。
- **工程与分发**：新增独立矢量回退美术、暂存区预检脚本、双语 README、许可清单和安装包校验脚本，确保真实日志与私人存档不进入仓库。
- **升级说明**：兼容旧版战报读取；若需补齐开战快照和资源字段，请重新导入原始战斗日志。升级插件前请退出游戏并备份旧版；本机存档仅在手动点击保存后更新。

### English

- **Boss Journal**: Added bilingual role guides for 23 raid and 245 dungeon encounters with reference links and direct jumps to matching logged spells.
- **Supplies**: Added pull snapshots, pre-pull and in-combat potion/rune timelines, resource recovery and waste tracking, offline quick lookup, filtered CSV export, and replay links.
- **Wipe Review**: Added member history, multi-tick incident grouping, manual ruling controls, team-first interrupt/dispel triage, 6-second damage windows, copyable reminders, and local archive persistence.
- **Addon**: Added in-game bilingual guides and post-combat clues within Blizzard's permitted APIs; full timelines and replay remain in the desktop app.
- **Distribution**: Added vector fallback art, staged-tree preflight checks, bilingual READMEs, license inventories, and release verification scripts.
- **Upgrading**: Older reports remain readable; reimport raw logs to populate opening snapshots and resource fields. Close the game and back up your old addon folder before upgrading, and save explicitly to update a local archive.

## 0.7.0 · Local baseline

Added the home screen, instance progress, unattempted raids, bilingual search, and shared desktop/addon branding. Public Git history begins at 0.8.0.

本地基线版本提供主页、副本进度、未尝试团本展示、双语搜索与双端统一标识；仓库 Git 历史自 0.8.0 起记录。
