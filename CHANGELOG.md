# Changelog · 更新记录

## 1.0.2 · 2026-12-23 · Boss results, shields and names / 首领胜负、护盾与姓名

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

### Highlights

- **Addon**: boss kills and wipes are linked again (the client writes "(!) " before boss names), names stay after members leave, deaths show health before each hit and which creature dealt it, ranks are easier to read. It also names patch 1.60.2, so patch day does not mark it as out of date.
- **Desktop**: logs from the Americas and from half-hour time zones can be read. A minus sign in the time zone made earlier versions refuse the whole log. Damage on enemy shields counts for its dealer and every shield is listed. Reports saved or exported with an earlier version keep their old numbers. Import the log again in 1.0.2 to update them. Mechanic hits include boss abilities that the log does not credit to an enemy. Unavoidable hits are no longer put on a member. Falls and hits without a source carry one name everywhere. Leaving a guide card that was opened from a review tip no longer empties the whole page. Trash fights are no longer titled after a mind-controlled member. Rulings survive a new scan. Reports are exported without names, realms, dates and log file names unless you choose otherwise. An older companion addon can be updated from the app. The English interface no longer shows Chinese while a log is imported. The copy buttons and the full-screen replay work.
- **Loot and guides**: 33 vendor patterns removed from 40 dungeon bosses, six raid guides corrected, and each guide shows when it was last checked.

## 1.0.1 · 2026-12-22 · Desktop addon detection / 桌面端插件识别修复

**Update the Windows app only.** Both addon editions and the offline viewer remain at 1.0.0.

**只需更新 Windows 桌面端。** 新手盒子独立插件、桌面配套插件和离线网页版均保持 1.0.0。

- The desktop app recognizes both the standalone and companion addons. It identifies mixed installations and names the first missing, unreadable or changed file. Rechecking leaves the installed files untouched.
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
