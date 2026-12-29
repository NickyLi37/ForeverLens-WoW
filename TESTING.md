# Testing · 测试说明

Run tests from a clean Windows x64 checkout in a short directory path—no real combat logs, game installation, external AI service, or GitHub token are required. Never point automated tests at a personal game, Electron, or browser profile. Desktop suites launch with a temporary user-data directory and hidden windows. On Windows they need a free screen area of at least 1316 by 840 pixels. Model tests talk to a local loopback mock, and browser checks default to Microsoft Edge (set `FL_BROWSER` to use another local Chromium binary).

建议在 Windows x64 的短路径下使用全新检出执行测试。所有常规测试均使用合成日志与独立临时目录，模型测试仅访问本地模拟服务，切勿将真实日志放进测试目录。桌面测试要求 Windows 屏幕的可用区域不小于 1316 × 840 像素。以下命令基于 PowerShell、Node.js 24 LTS、npm、Python 3.11+ 和 Git。

The same suites run on an Apple silicon Mac. See [macOS (Apple silicon)](#macos-apple-silicon) for the commands and for what a Mac cannot check. 同一套测试也能在 Apple 芯片的 Mac 上运行，命令和限制见下文。

## Standard sequence · 常规测试顺序

**1.6.0.** `tests/wildSpirits.test.ts` sends a synthetic two-pull log through the parser. `tests/spirits.mjs` checks both entry points, filters, name privacy, copy fallback, attempt navigation and replay. The Lua suite checks FLW1 decoding, the meter drill-down, first-arrival detection and opt-in raid chat. No live chat is sent.

实机时，先点左上角标志回首页，核对五人本、团本和无记录时的引导。进入副本后分别检查独立小怪、首领战和首领战内召唤物。组团且所有人都在外面时测试首位进本提示，依次试仅自己、团队和关闭。请事先征得队友同意再测试团队通报。另测多人同时进入、重载、多端安装和隐藏姓名。海加尔峰荒野之王结束后，核对战报「荒野之灵」本场承伤，导入本场日志的凝视明细，再逐条比对原始记录和回放。

Starting with 1.5.1, `tests/mana.test.ts` checks mana accounting, Spirit estimates, encounter boundaries, anonymization, archive upgrades and per-spawn damage. The addon suite simulates personal tracking with and without public mana, buffs or a meter. It checks item cooldowns, competing uses, clipped buffs, self vs. outgoing Innervate, unknown procs, a 40-pull history and isolation from imports. Desktop smoke exercises a real clipboard round trip with the sample and restores the clipboard. All fixtures are synthetic.

实机验收时，分别用新角色和保留旧设置的角色测试小地图按钮、收纳栏和 `/fl icon on`。打完一场带有召唤物的海山首领战后，将 `/fl enemies` 的总量和明细与同分段游戏统计对照。回蓝还需以下实机检查。

1. 不开桌面端，用有蓝条的角色打一场首领，中途喝大蓝。脱战后点速览卡「我的回蓝」，核对使用时间与次数。关掉速览后再试 `/fl mana`。不应要求粘贴或开战斗日志。
2. 连续打两场同名首领，分别试符文、法力宝石、自用激活和给他人激活。核对记录分场，后者不应算给自己。蓝量可读时，检查法力回升总计等于各来源同期净增加未归因。满蓝和施法同刻测试时，检查是否误加耗蓝。蓝量受限时只显示时间、次数和依据，理论回蓝单独一列。看不到蓝龙或坚贞 4 件的触发时，应标「已装备」并留空。
3. 另录一场日志，对照同一场的 `SPELL_CAST_SUCCESS`、`SPELL_ENERGIZE`、增益覆盖和溢出。记录客户端版本、可读来源和缺项。内置示例和模拟施法都不能证明实机可见性。
4. 从桌面端导入到 `/fl mana team`，核对单项排名、匿名和溢出。切换到 `/fl mana me` 确认个人页独立。重载后两页均应清空。
5. 桌面端新开关默认关闭。在「设置」开启实时监控、战后速览置顶和「首领战后自动弹出速览」。在窗口化、无边框及全屏下分别检查击杀、团灭后的小窗可见性及游戏焦点。没开置顶时，小窗也要在游戏上方出现，点过一次后退到普通层级。Windows 上再试一次小窗最小化后的自动弹出。团队最高回蓝由其他人获得时应选中记录者。打开历史日志、重新扫描或击杀小怪不应自动弹出。关闭自动回蓝后复查原有团灭速览。

6. 在 `/fl settings` 只开启团本自动记录。野外组团、进入五人本、战场或竞技场均不应开日志。进团本后应开启。普通出本跑尸保留 5 分钟，期间转入战场或关闭团本开关应停止插件开的日志。重复操作验证手动日志和高级日志选项保持原状。
7. 分别隐藏攻略、掉落、BiS 和天赋，重启后确认保留。桌面端试「仅留战报与回放」和「全部显示」。站位回放开启「真实站位」，切换姓名、匿名和缩放，检查点位不偏移。点重叠角色的姓名，核对选中对象。
8. 在「施法时间线」切换个人和首领，核对取消的读条与瞬发技能。在「断疗排查」中选择坦克，核对治疗、血量、死亡和复活，点时间跳回放。
9. 在「今日总结」切换仅击杀和全部场次，核对复制结果、护盾吸收和战前覆盖。搜索成员，按列排序后导出 CSV，核对筛选结果和匿名名称。
10. 在游戏插件列表分别禁用攻略掉落、BiS 天赋两个子插件，验证主插件的战报和日志开关仍可用。重新启用后，先看战报再打开图鉴，核对机制提示一致。
11. 用一个从没装过插件的角色（或移走 `WTF` 里的 `ForeverLens.lua`）第一次输入 `/fl`，应出现使用介绍。点「知道了」后进首页，换另一个角色不再出现。逐项打开未开启的开关，核对首页文字随之变化。进团队副本、战斗中、PvP 各看一次首页。
12. 在首页、设置和「日志」分别打开「日志与桌面端」，点两个地址，`Ctrl+C`（Mac 为 `Cmd+C`）复制后能在浏览器打开。英文客户端只有 GitHub 一行。
13. 同一首领连续打三次：第 N 次、和上一次的集中减员对比、战斗列表的方块都应正确，`/reload` 和进另一个副本后仍在。空心方块对应统计已清空的场次。
14. 未击杀后速览卡一直留着，下一次开怪时消失。击杀后 15 秒收起。在战报、阵亡页点「发到团队」，核对只发一条且不含姓名，换队伍或进战斗后不补发。
15. 蓝量可读和被隐藏时各打一场，核对回蓝页签的曲线、最低蓝量、匹配次数和理论回蓝。给别人激活不算自己。
16. 与其他复盘类整合插件同装时（例如 NCL），检查 `/fl` 归属、日志开关是否互相打断、插件目录内有无同名文件。
17. 核对战后的专精图标、离队成员的名字，以及团本内 `/fl enemies` 的怪物名。缺失时应显示空缺而不是报错。
18. 今日总结点开四项击杀统计，核对成员与团队合计。重复导入、重叠首领和小怪不得重复贡献。战斗总览的「补给与回蓝」中检查来源图标、装备每 5 秒回蓝与有效回蓝分列。
19. 在副本里小退或断线，一小时内重新登录，插件应接管自己开的日志，离开副本 5 分钟后停止。换用 `/combatlog` 手动开启时应显示「记录中 · 手动」，插件不去关它。
20. 弹窗打开时按 `Esc` 应先关弹窗，再关窗口。拖动滚动条、小地图按钮时窗口不动。在韩文或俄文客户端点一次「发到团队」，核对整句没有被截断。
21. 看过几场战报后离开副本再进，记下游戏自带的统计有没有被清空，战斗列表里的结果应仍在。

```powershell
$env:FOREVERLENS_PROFILE = 'full'
npm.cmd ci
node.exe node_modules/electron/install.js
npm.cmd audit
npm.cmd run check
npm.cmd test
npm.cmd run build
npm.cmd run smoke
npm.cmd run workflow
npm.cmd run appearance
node.exe tests/appearance.mjs --dark
node.exe tests/appearance.mjs --en
node.exe tests/appearance.mjs --tw
node.exe tests/appearance.mjs --tw --dark
npm.cmd run test:languages
npm.cmd run screenshots -- --tw
```

Verify each step exits cleanly before continuing. `.npmrc` keeps packaging scoped to the Windows NSIS toolchain—avoid editing `package-lock.json` by hand. Tests rely on Node's built-in TypeScript stripping (`--experimental-strip-types`).

| Command | What it verifies |
| --- | --- |
| `check`, `test` | TypeScript types, parser edge cases and malformed lines, localized catalog, boss/alias matching, pet attribution, score-free stats, deaths, auras, search, replay, timeline phases, guide constraints, consumable tracking, recurrence metrics, manual rulings, privacy redaction, and in a Git checkout what `preflight` says about the staged files. `pretest` also regenerates addon data and textures. |
| `loot:audit`, `test:languages` | Check item references, the loot lists per instance, the three offline tooltip languages, all 28 sets, native name cache validation, hover, keyboard, touch, and the last visible line in a short viewport. |
| `smoke` | Launches the offline build, navigates fights, counts the members in view at 1366 by 700 in the desktop app, filters events, inspects player reports and supplies, runs local quick answers, confirms/undoes a ruling, seeks in replay, compares pulls, clicks the four copy buttons (your clipboard is put back afterwards), switches languages, tests a mock AI endpoint and a local proxy, reads the reasons given for unusable files, and checks save/export/restore. The report without names is unpacked and searched for names, IDs, file names and dates, then opened and used on its own, with the browser's back button. |
| `workflow` | Starts before the mock client has made its log folder, simulates an append-only combat log, installs the addon into a mock client folder, leaves a newer addon alone, updates an older one, shows the newer desktop version that its TOC names, watches a live pull arrive, inspects deaths and casts, pauses/rescans, changes the text size, keeps a saved ruling when the same log is read again, loads an earlier log from the list on the home page, warns about a log without positions, and verifies zero unexpected network calls. On a Mac it also checks the menu bar, the Dock note and the ⌘ shortcut list. A second part quits with unsaved logs, also after a cancelled export, saves, restarts and removes them, keeps a ruling while the watched log is read again, reads archives of 1.0.2 and of a newer version and damaged ones, reads the rest of a log that was saved halfway, and crashes the page three times. Set `FL_KEY_TEST=1` to register both global shortcuts with the system for real. |
| `appearance` | Checks all three interface languages and both themes with the extra commands above across 1500, 1024, 768, and 412 px widths—validating image loads, item counts, layout overflow, names in the narrow sidebar, members in view at 1366 by 700, and banner text contrast. Full accessibility testing remains a separate pass. |

After a clean Full Art build, run `npm.cmd run screenshots` to refresh the [desktop screenshots](docs/screenshots) in Simplified Chinese and English. The script runs completely offline in a fresh browser profile and verifies every image, the art profile, and the exact synthetic demo before capturing.

`appearance` without options also clicks through the Night page with two invented evenings and measures them in every language and theme from 1600 down to 320 px.

## On GitHub · 自动检查

[`check.yml`](.github/workflows/check.yml) runs on every push to main or a release branch and on pull requests, with read access only. Linux: type check, unit tests, build, addon scenarios and both audits. Windows: build and the smoke test. A last job fails when `dist/ForeverLens.html` differs between the two systems by a single byte. The other suites on this page run on your own computer. A release branch and a version tag also run `package`, `verify:desktop`, `release:full` and the installation test on Windows, see the [release checklist](docs/RELEASE.md#build-and-provenance-on-github).

## Totals of a real log · 用真实日志核对

```powershell
npm.cmd run reconcile -- "<combat log file>"
```

The script adds up every boss pull with a line reader of its own and compares damage, damage on enemy shields, healing, damage taken and deaths with the app. The client writes the last hits on a boss after the end of the pull. They count for the units the app calls boss, the only answer the script takes from it. Empty resets are listed as such. A priest's death counts at the killing hit, also when the log writes it after the pull. A pull without an end marker is compared up to the end that the app gives it. What pets without a named owner do is counted too. It fails when a total is off by more than 0.1 %, when the deaths differ at all, or when the file holds no boss pull. It prints no player names, and the log stays on your computer. 只输出每场首领战的总数，不输出角色名。

## Addon harness · 游戏插件测试

```powershell
python.exe -m venv .venv
& .\.venv\Scripts\python.exe -m pip install "lupa==2.9"
$env:PATH = "$PWD\.venv\Scripts;$env:PATH"
$env:PYTHONUTF8 = '1'
npm.cmd run test:addon
npm.cmd run preview:addon -- --docs
node.exe tests/addonPreview.mjs --locales
npm.cmd run test:addon:layout
```

The harness builds the addon and runs [`tests/addon/spec.lua`](tests/addon/spec.lua) under both Lua 5.1 and Lua 5.4, testing the client/project gate, mock frames, login inside an instance, log ownership across UI reloads, throttling, minimap drawers and delayed libraries, the six report pages, the fight list, the glance card and its three modes, loot paging and the gated chat link, the desktop link, combat lockdown rules, encounter matching, themes, guides/alerts, post-combat stats, incomplete death recaps, and rejection of three unsupported project IDs. It forces `LC_CTYPE=C` so Lua's `%c` pattern operates byte-wise instead of tripping over UTF-8 Chinese characters on macOS. Keep in mind that mocked APIs cannot replace testing Blizzard's protected fields, font rendering, or live client event ordering in game.

The [addon preview](tests/addonPreview.mjs) collects real Lua frame positions from the [mock client](tests/addon/preview.py), reads the generated TGA files, and renders 71 scenes in Simplified Chinese and English in both themes, or 1,420 views across ten locales with `--locales`, under `test-results/addon/`. Set `PYTHON` to the interpreter containing Lupa and `FL_BROWSER` to your local Chromium executable if needed. The optional `--docs` flag refreshes the 28 addon pictures of the guides, as `npm run screenshots` does with the 30 of the desktop app. All use synthetic fixtures. Real WoW typography, protected APIs, minimap drawers and combat behavior require in-game checks.

## Submission kit · 上架材料

In a clean working copy with the Lua and browser dependencies above, run the following once per version. The script refuses to overwrite an existing kit. Keep this run separate from the combined release build.

```powershell
npm.cmd run submission:kit -- --all-locales
npm.cmd run test:submission
```

- The addon ZIP is unpacked and tested under Lua 5.1 and 5.4. The tests verify the displayed role and alert text against the six complete translation tables plus Latin American Spanish fallback, and verify three unsupported locale aliases or fallbacks.
- `test:addon:layout` exercises every guide, long names, restricted states, history, roster and empty context at 70%, 100% and 135%. Before any text is measured it checks three rules on every view: a text box stays inside the window, no two text boxes share space, and no click target shares space with another frame of its own level that takes the pointer. The mock calls a button's script directly, so only this last rule can tell when a control sits under a row that would take its click in the game. The full submission check repeats it against the packed ZIP and renders all 460 scenes with an offline preview caption. Font measurements approximate the client.
- `test:submission` checks four platform panels, copy with and without clipboard access, three languages, 30 images, nine viewport widths, local links, the addon checksum and absence of network requests. No real account or clipboard is used.

## Packaged installer · 安装包验证

```powershell
npm.cmd run preflight
npm.cmd run package
npm.cmd run verify:desktop
python.exe scripts/release.py --verify-only
```

`package` re-runs type, unit, smoke, and workflow suites, builds the NSIS installer, and verifies packaged files, demo data, notices, and version strings. `verify:desktop` runs smoke and workflow checks against the unpacked executable. `release.py --verify-only` inspects the embedded 7z payload against unpacked files (pass `--sevenzip <path>` if needed). On GitHub, `tests/installer.mjs` also installs the result over the previous version and into a folder of its own, starts the app and removes it again. See [`docs/RELEASE.md`](docs/RELEASE.md).

For a desktop patch, use `python scripts/release.py --desktop-only`. The packaged app and home page must display the desktop version. The game TOC and addon status must display `addonVersion`. Verify the previously published addon ZIP in a temporary Forever client. For a full kit, `python scripts/release.py --submission` also builds and verifies the author materials and the optional name checker. Only the addon ZIP goes to addon platforms.

## macOS (Apple silicon)

A Mac runs the unit, browser, addon and desktop suites and builds a local app. Given the [Windows runtime](docs/RELEASE.md#1-prepare-the-source-tree), it also builds the Windows installer and the release kit, but it cannot run them. Only Apple silicon is supported.

```bash
python3 -m venv .venv
.venv/bin/python -m pip install "lupa==2.9"
export PYTHON="$PWD/.venv/bin/python"
export FL_BROWSER="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
npm ci
node node_modules/electron/install.js
npm run check
npm test
npm run build
npm run smoke
npm run workflow
npm run appearance
npm run test:addon
npm run test:addon:layout
npm run preview:addon
npm run package:mac
npm run verify:desktop:mac
```

- `PYTHON` names the interpreter that has Lupa. Every script that needs Python reads it, and falls back to `python` when it is unset.
- `FL_BROWSER` names a local Chromium for the browser suites, which otherwise look for Microsoft Edge.
- `package:mac` builds `release/mac-arm64/ForeverLens.app` from the Electron runtime under `node_modules` and signs it ad hoc. `verify:package:mac` checks the bundle layout, identity, version, icon, locked runtime version, arm64 binaries, the exact resource list and the signature. The app is for the machine that built it. It is not notarized.
- A Windows build on a Mac needs a Windows x64 Electron runtime in `.cache/electron/win32-x64`, or wherever `FL_ELECTRON_WIN` points. Fetch and verify it yourself. Nothing here downloads it.

Check these by hand on a Mac, because no script can:

- Close the main window: the app stays in the Dock and keeps watching logs. Click the Dock icon to bring the window back. `⌘Q` quits.
- Import a log, close the main window, bring another app to the front and choose Quit in the Dock's menu: the window comes back with the question whether to save.
- Press `⌘+`, `⌘-` and `⌘0`: the text of the main window changes in three steps, and nothing changes while the quick window has the focus.
- Press `⌥⌘9` and `⌥⌘0` from another app, including the game. Hiding the last window hands focus back to the app you were in.
- Open the quick review over the game in windowed, borderless and full-screen modes. Note whether it stays above a full-screen game.
- Save an AI key with the keychain option. macOS may ask to allow access once.
- Start the app with a fresh profile: it finds the game by itself, even before the game has run once. Install the addon from **Settings** and confirm the files land in `_forever_/Interface/AddOns/ForeverLens`.
- Start the game client on the Mac and run the in-game checks below. `/fl lab` lists what that client offers.

## Release regression checks · 公开发布验收

- In a temporary Forever client, extract the addon ZIP. The desktop app should report it as installed at startup and after **Recheck**, with no installation prompt. Change one file to see the warning about mixed files, restore it and recheck without restarting the desktop app.
- With an older addon in the real client, choose **Update addon** once with the game running and once after closing it. Check the message, the old folder in `_forever_\Interface\ForeverLens-<version>`, the version `/fl status` reports and that the addon settings are unchanged.
- Check `/fl logs` for the local instructions and the two addresses in `Links.lua`. Press each address button once: the field must be selected, `Ctrl+C` (`⌘C` on a Mac) must copy it, and both pages must open in a browser.
- Check each README download against its own version and tag. Match the installer to the desktop version and the TOC to the published game addon. Rebuild previews from the synthetic seed. Check the public source archive against the release tree and verify the hashes of downloaded assets.
- Test a real boss encounter with logging enabled and the desktop closed. After combat, verify the encounter selection and missing-data messages, then import the file locally. Mark this as pending until tested in WoW.
- Open a replay in the desktop app and press the full-screen button. The button and `Esc` both lead back to the window as it was. `smoke` only checks the page, because its window stays hidden.
- Check the public landing page, the installation instructions, the issue tracker and the private vulnerability channel without publishing any player data.

## Regression checks for 1.1 · 复测要点

In the real client:

- Open `/fl lab`, then `/fl demo` at 70%, 100% and 135% in both themes. Text, icons, bars and thin lines are sharp and nothing is cut. Send a screenshot of the lab page when something looks wrong.
- Before the first fight `/fl` shows three states. Compare them with the game. Switch on advanced combat logging there while our own log is running: the log starts again with positions, a log somebody else started stays as it is.
- Finish a boss fight. The chat line and the glance card name the result, and the loot button only appears after a kill. Pull again at once, `/reload` in the middle of a pull, and leave the group afterwards: the results and the names stay.
- Leave the instance and return within five minutes: the log goes on. Stay outside longer: it stops. It never starts in a city, a battleground or an arena.
- In a party of five the overview is one table with every metric. In a raid the damage column scrolls, and no bar runs through a number.
- After more than 30 fights the boss fights from the start of the evening are still in the list and open with their numbers.
- A key cast is called missed only if its hit shows in a death recap or in your own damage taken. Compare with the desktop report of the same fight.
- On the loot page, search a boss and an item, then `/fl loot` with a name and with a link. Shift-click an item in the bags while the search box has the cursor, and Shift-click a loot row while the chat box is open.
- Click every switch in the settings once, then outside each open list: each one closes. Type in the search box in the light theme: the text is dark.

## Regression checks for 0.13.2 · 复测要点

- Run `node --experimental-strip-types --test tests/playerNames.test.ts` for two-part names, duplicate names, hidden labels, localization and assistant redaction. Check the roster, member details, replay and quick review with long names. Search by either part, then repeat with names hidden.
- 检查成员表和战后速览中的完整姓名，确认中英文切换保持原字。隐藏角色姓名后，姓名搜索不得暴露成员。

## Regression checks for 0.13.1 · 复测要点

- Run `node --experimental-strip-types --test tests/sonya.test.ts` for the dedicated encounter rules. Compare a full import with incremental parsing of the same file. Each pull should have matching spirit counts, sphere damage and immunities, control windows, tank recaps and mechanic flags.
- In the overview and the review, check the pre-death filter, replay and return, player anonymity, light/dark themes and all three desktop languages. Check a pull that never reaches the Avatar phase as well as a long wipe.
- In the addon harness, check a late session, a previous attempt with the same duration, ambiguous names, a current-only snapshot and restricted fields. In game, compare the Blizzard meter with `/fl status` after leaving combat and open a row in the glance card.

## Regression checks for 0.13.0 · 复测要点

- Desktop: the fight list, the quick review and the results say 未击杀 for a pull that was not a kill and 团灭 for a full wipe. The statistics tabs read damage, healing, damage taken, interrupts, dispels, deaths. The review page keeps the death sequence inside the summary card and the counts beside the tabs.

- Run `npm run art:audit` and `npm run loot:audit`. Verify 4,172 source files, 2,038 items, 843 icons, 3,744 boss links, 29 instance lists with 398 links and 341 shared recipes, and no worn raid epic without a source. Verify the hidden client row and the language coverage in [the journal notes](docs/LOOT.md).
- Check filters with `/fl guide 227` and page through `/fl guide 3349`. Confirm `/fl guide 3312` returns to the instance grid. Search for Mana Wraith in all supported locales and check that City of Dalaran ends with Shade of the Archmage at 8/8. Change boss during a slow item request. Test cold and warm client caches, hover tooltips, locale changes and closing in combat.
- Open the last entry of Zul'Farrak and of Blackmaw Hold in all three languages. A creature without a verified name shows its kind. In Zul'Farrak four creatures have 20 shared recipes behind one line each. Search `item:16696`: Quartermaster Zigris and the lists of both halves of Blackrock Spire come up. Search 吉尔 in Chinese: the list of the Drowned City opens and the Stockade stays in reach.
- Search the installed app and offline build by item name and `item:278427`. Exercise all three languages at narrow and wide widths. Test a mismatched cache, missing translations and a matching `ForeverLensProbe.lua` export. Check that even a simulated 3312 kill never changes the journal or unlocks a guide. Close and reopen to check the imported names are gone.
- Check [BiS](docs/BEST.md) before importing anything. Switch factions, open both Feral roles and compare pre-raid with raid gear where available. Search for `#279028` and follow `280897` to the token. Return to the list and verify the filter and selection. A quest reward, crafted item or unknown roll should have no percentage.
- In a report, move from a weapon to a talent while scrolling. Check the base damage, permanent and temporary enchants, current and next talent ranks, keyboard focus and Escape. Open BiS from a member and confirm the count uses that pull. Change the fight and verify the old character is no longer compared.
- Switch through all 28 profiles in both themes. Verify distinct talent art, a centered and rotatable 3D outfit, mirrored slot columns and a separate weapon row. Test the character and list toggles, narrow layouts and keyboard access. Select a shoulder, visit its token and return to the same slot.
- In WoW Forever, open `/fl bis` outside combat and check that the outfit appears automatically. Switch Idle and Combat ready. Check both hands, ranged weapons, relics, drag, wheel and right-click. Gear must stay unchanged. Change specs while loading. Check fallback art in combat, then refresh after combat. `/fl gear` is an alias.
- Open `/fl talents`. Check all three trees, both modes, hover text and step order. Compare Hunter Marksmanship (7/39/5 and 0/40/11) with the desktop. Check that the last step ends at 51. No action should spend talent points.
- Review a boss wipe, a named pack and a pull with no deaths. Switch portraits from 3D to 2D, scroll until the same row represents a different fight and check the displayed enemy. Navigate during model loading, resize, and verify that no model obscures a caption or intercepts clicks. Hover each sidebar button in both themes.
- With `/fl guide`, open Copy guide and inspect the selected text. Verify that copying sends nothing. Test Send only with a consenting test group. Verify the target, one short line per click and no retry after changing groups or entering combat.
- Check all 30 dark listing previews from the extracted addon. Verify the image dialog, keyboard focus, arrow keys, Escape, copy and download behavior.

- `test:languages` covers fresh browser settings, script and region fallback, old overrides, inaccessible storage and retaining a filtered selection when switching languages. Verify that `自然侵攻合剂`, `自然侵略精煉藥劑`, `自然轻功合剂` and `Flask of Natural Aggression` find the same `#1293741` evidence. Inspect raw player names separately.
- Run smoke and workflow against a local mock. Changing a preview or model must clear permission to send. Confirm no request before review and no retained permission after it. Verify the desktop tray and post-combat window follow a manual language change.


- Open the demo hunter in Supplies. Expect ten members, six direct flask snapshots, one inference and three unobserved. Verify `#1293741` matches the same evidence in Supplies, Auras, the offline assistant and a filtered CSV. The single pre-pull flask cast occurred at −47 seconds. Hiding pre-pull uses retains the opening evidence.
- Exercise dual-wield swings, delayed landed packets, amount corrections without a new kill alert, stack decreases, incomplete sources and same-millisecond deaths. See [parser](tests/parser.test.ts), [supplies](tests/supplies.test.ts), [live follow](tests/live.test.ts) and [insights](tests/insights.test.ts).
- Check both keyboard and pointer navigation across the sidebar, compact layout, top bar, phone menu and replay return. Open the fight list, Loot and Guides in the addon. Verify search, page changes, tooltips, sparse data, per-character options and combat restrictions.

## Manual acceptance · 真机验收清单

- Open the demo from the start page of a fresh profile, check both themes and the supported locales, open boss guide `#3341` without a recorded pull, and walk through the consumable examples in [`docs/DATA.md`](docs/DATA.md).
- Inside WoW Forever, enable Advanced Combat Logging, enter a dungeon, check `/fl status`, and confirm that a manually started log stays active when leaving. Test a login inside a raid, `/reload` and an exit. Verify the addon never starts logging in a city or battleground. Check `/fl icon` with and without a drawer, then `/fl desktop`, `/fl demo`, `/fl guide 3341`, `/fl review`, `/fl home` and `/fl lab`, then exit demo mode and confirm protected stats remain locked during combat.
- Play a real pull with group consent, reopen the raw log locally, and compare recorded outcomes, deaths, and pull snapshots against what happened in game—covering a missing snapshot, death, resurrection, intentional soak, and interrupted cast. Never commit real logs, saved reviews, personal HTML, or real-team screenshots.
- On Windows, install the game outside the usual folders and start the app with a fresh profile. It finds the game through Battle.net's list, also before the game has run once, and starts following by itself once the game has made its `Logs` folder.
- If the packaging changed, test install and uninstall of the very file you will publish under a disposable Windows account, confirming original combat logs, other addons, `SavedVariables`, and user preferences survive intact.

0.12.1 一轮另在本机读取 6 份原始日志，共 148 场战斗，包含 49 次首领战与 99 场小怪。逐场交叉核对总览、目标、成员与分析汇总，并独立复算首领战的伤害、承伤、有效治疗和吸收。原始记录、角色信息与个人战报均留在本机。自动化与离线预览无法替代 Windows 安装和游戏内验收，也没有覆盖所有首领、分支、难度与后续热修。
