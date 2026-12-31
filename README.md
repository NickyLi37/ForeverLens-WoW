# ForeverLens · Combat Log & Raid Review for WoW Forever

**English** · [简体中文](README.zh-CN.md) · [Changelog](CHANGELOG.md) · [Testing](TESTING.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

Original source code is under the [MIT license](LICENSE). Game artwork is excluded and listed separately in [ASSETS.md](licenses/ASSETS.md).

A free, open-source **in-game addon and local combat log analyzer** built specifically for *World of Warcraft: Forever* (`1.60.1` / `_forever_`).

Enter a dungeon or raid and the addon starts logging automatically. After a wipe, check who dropped first, inspect the hits leading up to their death, or send a quick boss refresher to your group. When you want to replay positioning or compare pulls side by side, open that same log in the desktop app or offline viewer—everything stays local on your machine.

[**Windows Installer**](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.6.1/ForeverLens-Setup-1.6.1-x64.exe) · [In-game Addon](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.6.1/ForeverLens-Addon-1.6.1.zip) (also on [CurseForge](https://www.curseforge.com/wow/addons/foreverlens)) · [Offline Web Viewer](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.6.1/ForeverLens-Offline-1.6.1.zip) · [1.6.1 & Checksums](https://github.com/NickyLi37/ForeverLens-WoW/releases/tag/v1.6.1) · [Report a Bug](https://github.com/NickyLi37/ForeverLens-WoW/issues/new/choose)

**New in the 1.7.0 playtest** · This branch holds the 1.7.0 playtest. It is not released yet, and the downloads above are still 1.6.1. [Build from source](#build-on-windows) to try it. The [changelog](CHANGELOG.md) has everything.

- **First in the raid**: one line in raid chat says who went in first. A member offline or in a loading screen, or two going in together, no longer silence it.
- **Every skill**: click a name under Damage, Healing or Taken for each ability with its share. The addon keeps it with the report, and turns the game's own damage meter on.
- **The answer after a wipe**: **My pull** in the addon, and on the desktop when it began, what killed the most and what to change.
- **The whole evening**: all logs of one evening are read together, each boss opens to one line per pull, trash and dungeon runs have a review, and the page of a boss draws how far every evening got.
- **New bosses**: a boss the journal does not know gets a page with all its abilities, from your own log.
- **Pictures**: save the evening, a wipe or one death as a picture, without names by default.

**New in 1.6.1** · Polished Chinese & Traditional Chinese UI wording, **Cast only** tooltip, slash-command locale validation, and documentation across all 1.6.0 additions—the new **Home** and boss-focused **Boss fights** list, **Wild Spirits** detonation and fixate review with `/fl spirits` import, full-page **Settings** with opt-in **First in the raid** notices (private by default), and the refreshed gold-and-sapphire icon.

> **Upgrading from 1.0.x or 1.3.x?** `ForeverLens-Addon-1.6.1.zip` now ships three folders side by side (`ForeverLens`, `ForeverLens_Journal`, and `ForeverLens_BiS`, all enabled by default and tagged for patch 1.60.2 / Interface `16002`). Replace your old `ForeverLens` folder and keep your `WTF` settings. On Windows, install desktop 1.6.1 manually once to get built-in **Desktop updates** for future releases (1.5.1+ users can update in-app).

![Home screen showing The Barrow Deeps, Hyjal Summit, Onyxia’s Lair, and dungeon sections](docs/screenshots/home-en.png)

> **WoW Forever 1.60.1 only** (Camelot, project 18, combat log v22, interface 16001; tagged for 1.60.2 / 16002). Not for Retail or Classic Era. Apple silicon Mac users can [build locally](#build-on-macos). All screenshots below use built-in demo data.

## Choose a Download

| What you want | Download | Notes |
| --- | --- | --- |
| In-game auto-logging, post-fight reports, boss guides, loot, BiS & talents | [`ForeverLens-Addon-1.6.1.zip`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.6.1/ForeverLens-Addon-1.6.1.zip) | Extract `ForeverLens`, `ForeverLens_Journal`, and `ForeverLens_BiS` to `_forever_\Interface\AddOns\`. Works standalone without the desktop app. [CurseForge](https://www.curseforge.com/wow/addons/foreverlens) installs and updates it as well. |
| Live log tracking, 2D positioning replay, cast timelines, and multi-pull wipe review | [`ForeverLens-Setup-1.6.1-x64.exe`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.6.1/ForeverLens-Setup-1.6.1-x64.exe) | Windows x64 app with one-click addon install and opt-in updates. If Smart App Control blocks the unsigned installer, use the offline viewer below for the same reports without installing. |
| No install: try the demo or drop log files into your browser | [`ForeverLens-Offline-1.6.1.zip`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.6.1/ForeverLens-Offline-1.6.1.zip) | Extract and open `ForeverLens.html` in Edge or Chrome. |

> The Windows installer bundles the exact same addon folders as the standalone ZIP. Upgrading from an older version? Replace your old `ForeverLens` folder and keep your `WTF` settings.

## Getting Started

1. **Install the desktop app (optional)**
   Download `ForeverLens-Setup-1.6.1-x64.exe` from [GitHub Releases](https://github.com/NickyLi37/ForeverLens-WoW/releases/tag/v1.6.1) (or [build from source](#build-on-windows)). Because the installer isn’t code-signed yet, Windows SmartScreen may show a warning. Check the file against `SHA256SUMS`, then click **More info** and **Run anyway**.
2. **Install the addon**
   Close WoW, then install or update from **Settings** in the desktop app (old folders are backed up under `_forever_\Interface\`). To install manually, move any old ForeverLens folders out of `AddOns` and extract all three folders (`ForeverLens`, `ForeverLens_Journal`, `ForeverLens_BiS`) directly into `_forever_\Interface\AddOns\`. Keep your `WTF` settings.
3. **Turn on Advanced Combat Logging**
   Positioning replay and pull loadouts need it. Type `/fl settings` in game and toggle **Advanced combat logging** (or enable it in WoW’s system settings). The addon starts logging automatically when you zone into a dungeon or raid and stops five minutes after you leave, so corpse runs don’t split your file—and it never stops a log started by something else. Type `/fl status` inside an instance to check. You don’t need the desktop app open while raiding; launch it afterward to review the log.
4. **Watch or import logs**
   The desktop app detects your game folder and follows the latest log automatically. WoW starts a new log with every launch, so the other logs of the same evening are read along with it. If it misses a custom install path, point it to your `_forever_` folder (this works even before the game’s first launch). The home screen lists your six most recent logs for one-click loading, and you can drag in any older `WoWCombatLog-*.txt` file. The offline viewer takes several files at once, too. Opening a log lands on the latest boss fight; after a wipe, open **Review** to dig in, or switch pulls from the header.

**Shortcuts**: With the desktop app running, press `Ctrl+Shift+F9` for Quick Review and `Ctrl+Shift+F10` to show/hide the main window (`⌥⌘9` / `⌥⌘0` on macOS). Press `Ctrl+K` (`⌘K`) to search bosses, items, or events; during replay, `Space` plays/pauses, `Shift+Arrow` jumps 5 seconds, and `Esc` returns to where you came from. Adjust desktop text size anytime with `Ctrl` (`⌘`) + `+`, `-`, or `0`.

**Languages**: The addon matches your WoW client across 10 locales. The desktop app and offline viewer follow your OS/browser language by default and switch cleanly between English, Simplified Chinese, and Traditional Chinese (see [localization coverage](docs/LOCALIZATION.md)).

**How do I update the desktop app?**
Installed Windows x64 builds starting with 1.5.1 include **Desktop updates** in the top bar (if you are on an older version, install the latest version manually once). Checks stay manual by default; choose **Check and notify** or **Auto-download** to check GitHub Releases on launch and every 24 hours while running. A download can be paused and goes on where it stopped, also after a lost connection or a restart. If GitHub is slow, get the installer elsewhere and use **Pick a downloaded installer**: it is checked against the same signed list. If GitHub cannot be reached at all, put `ForeverLens-windows-x64.json` from the same place beside the installer. Only a verified installer lets you save your review and click **Restart app and install**, leaving your WoW directory untouched. If GitHub is unreachable, you can continue reviewing offline as usual.

**How do I get newer guides, drops and gear lists?**
They have a date of their own, shown at the foot of the page and in **Settings**, and can be updated without a new version. **Check for updates** looks for both, and **Update guide data** loads about 1.5 MB. A guide data file from elsewhere (`.flpack`) works too: **Pick a data file** checks its signature first. Afterwards **Update addon** brings the same data into the game. If the game is running, type `/reload`. **Use built-in data** goes back to the ones that came with the app.

**Desktop says the addon is outdated?**
Close WoW and click **Update addon** in **Settings** (or update it where you got it, on [CurseForge](https://www.curseforge.com/wow/addons/foreverlens) or [新手盒子](https://www.wclbox.com/games/1/PluginItem/48755?version=9)).

**How do I report a problem?**
In the desktop app open **Settings → About**, click **Copy diagnostics**, then **Report a problem**, and paste them into the form. They hold versions, settings and the last few errors, without character names or log lines. Please do not upload combat logs.

## In-Game Addon

Type `/fl demo` outside combat to explore the interface with built-in sample data (run `/fl demo` again to exit).

- **Home** (`/fl home`): Opens your latest boss fight and the raid and dungeon directory. Click the gold mark at the top left to return anytime. First-time openings show a short introduction with a sample glance card and links to the optional desktop app.
- **Settings** (`/fl settings`): Brings logging, privacy, visible modules, and appearance together on one full page. **First in the raid** posts who went in first to raid chat, in your name and once per raid. Two or three are named together when they come in together or during your own loading screen. Choose **Just me** to keep it to yourself or **Off** to stop it. Nothing is posted while member names are hidden, when somebody was inside before you joined, or when more than three went in unseen. Then the addon tells only you.
- **Wild Spirits** (`/fl spirits`): Shows detonation damage directly on the Wild King report. For per-spirit fixate history, open **Review** (or **Overview**) on desktop, click **Copy to addon**, and paste into `/fl spirits` out of combat. Names are omitted by default.
- **Fight reports** (`/fl review`): After a wipe the report leads with deaths—when people started to drop, what killed them, and one line of advice against the deadliest spell (**Send to raid** posts it without any player name). **My pull** adds your own rank, avoidable damage, death, interrupts and dispels. After a kill it leads with damage and healing rankings. Click a name for each ability with its share. The numbers come from the game’s own damage meter, which the addon turns on for you. **Avoidable** summarizes hits by ability, and groups of up to six get one compact table.
- **Deaths**: Draws each hit and heal before a death with the health left before every hit and overkill amounts.
- **Glance card**: Pops up beside your screen after a boss with the result, the first deaths and your own pull. Stays after a wipe until you close it or pull again; closes after 15 seconds on a kill.
- **Boss fights** (`/fl fights`): Groups dungeon and raid attempts by boss, with filters by instance type or wipes only. Separate trash fights stay out of the list while adds within boss encounters remain available in **Enemies**.
- **My mana** (`/fl mana`): Built into the report as a tab, tracking your potions, runes, set procs, and buffs per boss fight. Draws a mana curve with lowest mana and total rises when the client allows reading mana, or counts, times, and theoretical amounts otherwise (cleared on reload/logout). To compare the whole raid in game, use **Copy to addon** on desktop and paste into `/fl mana team`.
- **Enemies** (`/fl enemies`): Switch between **Team → Enemies** and **Enemies → Team** to inspect attackers, victims, and abilities for any boss or add. Separates spawns when the meter distinguishes them (incoming attackers group by name), and accepts exact two-way selections pasted from desktop via `/fl enemies import`.
- **Guides** (`/fl guide`): Pull reminders plus Tank, Damage, and Healer notes. Copy a one-line briefing or send it to party or raid chat with a click.
- **Loot** (`/fl loot`): Boss drops with estimated per-kill drop chances, plus trash, rare, and chest tables. Search by name or Shift-click an item into the box, hover for native tooltips, and Shift-click drops to link them in chat.
- **Best in Slot** (`/fl bis`): Full Phase 1 gear and drop/token routes for all 28 specs. Out of combat, previews the complete set on your character—drag to rotate, scroll to zoom, and toggle Idle or Combat stances.
- **Talent builds** (`/fl talents`): Three full trees side by side for PvE and PvP, with step-by-step 51-point order, rank tooltips, and prerequisites.
- **Settings & load-on-demand modules** (`/fl settings`): Separate auto-logging toggles for raids and dungeons (battlegrounds and arenas are never logged), 3D portraits or 2D icons, light or dark themes, 70%–135% scale, hidden names, and default minimap icon (`/fl icon on` restores it). Guides & loot (`ForeverLens_Journal`) and BiS & talents (`ForeverLens_BiS`) are native load-on-demand sub-addons enabled by default—they load after you first open the window (and guides & loot when entering an instance), never in combat; untick them in WoW’s AddOns list if you do not use them. Settings carry over to new characters, and `/flens` always works if another addon owns `/fl`. See the [addon guide](docs/ADDON.md) for the full command list.

![In-game addon report overview](docs/screenshots/addon-en.png)

![Marksmanship hunter wearing the 3D BiS set in the addon layout](docs/screenshots/addon-best-en.png)

*This offline preview pairs the addon’s slot layout with the desktop 3D renderer. In game, the fitting room dresses your own character.*

![Addon talent trees with recommended ranks, prerequisites and point order](docs/screenshots/addon-talents-en.png)

<details>
<summary>More addon previews</summary>

![Home and the instance directory](docs/screenshots/addon-home-en.png)

![The introduction on the first opening](docs/screenshots/addon-start-en.png)

![Guides and a sample report before the first boss fight](docs/screenshots/addon-empty-en.png)

![Dungeon and raid attempts grouped by boss](docs/screenshots/addon-fights-en.png)

![Wild Spirit fixates and players hit, imported from the desktop app](docs/screenshots/addon-spirits-en.png)

![Full-page addon settings with the first-in-the-raid line](docs/screenshots/addon-settings-en.png)

![Death recap](docs/screenshots/addon-deaths-en.png)

![Separate spawns and inspect the abilities that hit one add](docs/screenshots/addon-enemies-en.png)

![My mana](docs/screenshots/addon-mana-en.png)

![Boss guide](docs/screenshots/addon-guide-en.png)

![Loot lookup](docs/screenshots/addon-loot-en.png)

</details>

## Desktop App & Offline Viewer

**Settings → Visible modules** lets you hide guides, loot, BiS fitting, talent builds, or the review assistant; **Reports & replay only** hides the first four in one click. The desktop viewer and in-game addon save separate preferences.

### 1. Daily Summary

**Daily summary** pulls together every log from a session—even runs that go past midnight—showing bosses cleared, total time split across bosses, trash, and downtime, a timeline by the clock naming the longest break, per-pull progress bars, and the five deadliest spells. Open a boss to read every pull in one line: start, death cluster, lowest health, main cause, and deaths. Trash lists the three packs with the most deaths and the three longest, and each run through a dungeon has its own table with its length and time out of combat. Click any pull bar to jump straight into that fight, or copy a name-free summary (marking inferred kills beside their bosses) for guild chat. **Export picture** draws the evening as one table with a line per boss, ready to copy or to save as PNG.

**Kill totals** add up damage, damage to bosses, healing with shields, preparation before the pull, and consumables per raid and roster. Switch between **Kills** and **All pulls**, and click **Members** to open a sortable, searchable member table with CSV export. Inferred kills are marked, short resets can be counted or excluded, and overlapping events and deaths count once.

![Daily summary with bosses, pulls, time and causes of death](docs/screenshots/night-en.png)

### 2. Fight Overview, Cast Timelines, Mana & Movement Replay

Pick any pull to inspect the raid DPS curve, death clusters, effective damage (including damage into enemy shields), and player breakdowns with target switches, item level, talents, enchants, and set bonuses. Wipes show the lowest boss HP reached (or remaining council bosses) and highlight your closest pull. The page of a wipe starts with its conclusion: when it began, how many fell and to what, what to do about it, and how the previous pull went. Characters use WoW Forever’s `First-Last` format and are searchable by either half. Click anywhere on the curve or cast timeline to open 2D movement replay—clicking a death marker starts 6 seconds early and follows that player, while clustered deaths merge into a numbered marker.

- **Enemies** (**Overview → Enemies**): Filter bosses or adds, inspect the filtered total, or search by name or NPC ID and pick an individual spawn by first contact time. Switch directions, expand players or abilities, and jump straight to events or replay. Click **Copy to addon** and paste after combat with `/fl enemies import` to bring exact two-way spawn numbers into the game (name-free by default, separate from the in-game meter).
- **Cast timeline**: Every cast of a player or boss on a time axis—now including periodic mana ticks—distinguishing cast time, cancelled and interrupted casts, and overhealing. Under **Healing gaps**, surface windows where a player stayed below 70% health with no teammate heal cast for 3 seconds (both thresholds adjustable), filter by **Ended in death** to step from the earliest death onward, inspect every healer’s casts meanwhile, and jump 2 seconds earlier into replay.
- **Supplies & mana → Mana**: Covers all seven mana classes. Select any player and expand a source to inspect every gain and overflow, toggle **Small gains** on the curve for minor procs, and view regen buffs, opening-gear MP5, unobserved procs, and cost reductions separately from totals.
- **Events (mana lookup)**: Switch from buffs to **All gains** for a recipient to include potions, sets, talents, and mana from teammates or totems. Search by item, set, or talent ID (such as `1317006`), or prefix `#` (like `#1317007`) for the exact Litany of Light log event.
- **Replay & Exact positions**: Keeps stacked class icons stable at both zoom limits; **Exact positions** displays names or player codes at recorded coordinates with leader lines where players stack, and flags stale position samples when no new coordinates arrive for over 5 seconds.

![Fight overview for Del’lynar Songwood with boss list, raid DPS curve, and player breakdown](docs/screenshots/overview-en.png)

<details>
<summary>Expand: Player breakdown and movement replay screenshots</summary>

![Damage to players from a group of spirits, with an individual spawn selector](docs/screenshots/enemies-en.png)

![Player damage breakdown, target switches, and cast log](docs/screenshots/member-en.png)

![Movement replay paused at 00:35 alongside the boss timeline](docs/screenshots/replay-en.png)

*The built-in demo uses a tactical grid. Real advanced combat logs with matching coordinates and floor data load the in-game instance map automatically, complete with yard rulers and range rings.*
</details>

### 3. Review & Mechanic Audits

**Review** surfaces the first death cluster, missed interrupts, dispels, avoidable hits, and spread incidents—merging multi-tick ground effects automatically and linking every timestamp straight to replay.

- **Member review**: Tracks repeated mechanic hits across pulls, real damage taken, and linked deaths. Confirm or excuse individual entries so assigned soakers or baiters aren’t flagged unfairly. Hits taken under crowd control, missed interrupts, and missed dispels stay team-level unless a raid lead assigns them.
- **Sonya Darkhallow (The Barrow Deeps)**: Dedicated audit covering Spirit of Vengeance counts, Avatar of Vengeance stun coverage, Shadow Orb damage vs. Ice Block/Petrification immunities, Fan of Knives, Mark of the Raven beams, and the 5 seconds before each tank death.
- **Raid Lead Plan**: Surfaces up to three 6-second raid damage spikes and builds copy-only reminders (never auto-posted to WoW chat). See [review rules & thresholds](docs/REVIEW.md).
- **Export picture**: Turns a wipe into one picture with when it began, what killed, the boss’s health, and the time of every death. Each death under **Overview → Deaths** has one too: the last hit, self-rescue, and the hits and heals of the last 10 seconds. Codes stand in for names by default.

![Review showing repeated mechanic hits and linked replay timestamps](docs/screenshots/review-en.png)

**The Wild King · Wild Spirits** groups simultaneous explosions by the creature that caused them. Search a member, compare attempts, filter hits on multiple players and check when a spirit switched targets. Use **Replay** to start five seconds before detonation. A missing target stays unknown. The last fixate alone does not establish fault.

![Final fixates, target changes and actual detonation damage](docs/screenshots/spirits-en.png)

### 4. Consumables & Pre-Pull Checks

**Supplies** separates pre-pull readiness (flasks, elixirs, food, world buffs, raid buffs) from in-combat potions and runes. Flasks trace back up to 2 hours (30 seconds for standard items), marking pre-pull casts as **Inferred** if missing from the pull snapshot. Click any in-combat use to jump 2 seconds earlier in replay, or export the filtered table to CSV. See [data definitions & limits](docs/DATA.md).

![Team supplies, pre-pull readiness, and in-combat potion timeline](docs/screenshots/supplies-en.png)

![Mana gains, overflow, regeneration buffs and opening gear](docs/screenshots/mana-en.png)

### 5. Boss Journal & Loot Lookup

Works offline before importing any logs. Covers **3 raids (23 bosses) and 29 dungeon sections (244 bosses)—267 encounters and 2,038 items** verified against WoW Forever `1.60.1.71619`.

- **Role guides**: Filter by Tank, Damage, or Healer. Raid "Watch out" alerts stay synced between desktop and the in-game addon (sources in [sources.json](src/guides/sources.json)).
- **Interactive 3D boss models**: Click any boss portrait beside its name to rotate and zoom—close the dialog to pick up right where you left off.
- **Progress by evening**: The page of a boss draws the lowest health and the kill of every evening without opening old logs again. Only boss, time, result, and health are kept, no names.
- **Bosses no guide knows**: On the first nights of a new raid the journal builds a page from your own log: every ability with its first use, interval, casts, players hit, damage, and deaths. Click a row to replay it.
- **Loot with drop chances**: Per-kill drop rates are estimated from public loot records and left blank where data is thin. Twenty-nine instances also list trash, rare, and chest drops (see [LOOT.md](docs/LOOT.md)).
- **Reverse loot search**: Search by item name or ID (e.g. `item:17075`) to trace every source, then hover or click for stats, procs, and set bonuses. In game, `/fl loot` with an item name or link does the same.
- City of Dalaran currently lists 8 encounters (Mana Wraith stays hidden pending a confirmed kill log). Missing localized names on Chinese clients can be filled in memory from a matching client cache or the optional [in-game probe](docs/PROBE.md).

![Role notes and a map for the Priestess of the Eclipse](docs/screenshots/guide-en.png)

Try `/fl guide 1084` in game or search `1084` in the desktop journal, then click Onyxia’s portrait to enlarge her model. Closing the preview drops you right back on the same guide or loot page.

![Onyxia in the enlarged 3D journal preview](docs/screenshots/portrait-en.png)

![Boss journal loot search with item tooltip](docs/screenshots/loot-en.png)

![3D Marksmanship hunter outfit with gear and token hand-ins](docs/screenshots/best-en.png)

### 6. BiS Gear & Talent Builds

Pick a class, spec, and faction to view a full Phase 1 outfit. Click any slot to trace its boss drop, token hand-in, craft, or quest—token drop rates clearly apply to the token itself. Drag the [3D fitting room](docs/FITTING.md) to check the set from any angle or switch display models and stances.

In **Talent builds**, pick PvE or PvP and step through all 51 points with the arrows, or hover/focus any node for rank effects and prerequisites. The [source table](docs/TALENTS.md) covers all 28 profiles, including separate Feral Cat and Bear builds.

![Marksmanship hunter talents and the next recommended point](docs/screenshots/talents-en.png)

### 7. Pull Comparison

Under **Analysis**, switch between Breakdown, Events (`Ctrl+K` / `⌘K`), and Compare. After a wipe, **Compare with previous** in Overview and Review lines the pull up against your previous attempt. Start with equal durations to compare boss damage, boss healing, net damage, and target switches, then switch to full pulls to see how the finish diverged. On single-boss fights with continuous HP samples, jump straight to the lowest HP point or first boss heal in replay.

## Privacy & Local Data

- **Local by default**: On its first start the desktop app looks for the game in the usual places and in Battle.net's list of installed games, then follows the newest combat log. **Settings** turns this off or changes the folder. It only reads logs and never touches the WoW client process. The addon reads the meter and death recap after combat. During boss pulls it tracks your available mana readings and trigger times locally. Built for team review—no player scoring or recruitment filters.
- **Saves & exports**: Local saves keep raw names and events; the app starts with the last evening. Settings lists every saved log with date, fight count, and size to open or remove, one or all. How far each boss pull got (boss, time, result and health, no names) is kept as well, for the evenings in the journal, and goes when you remove all. Every export is without names by default: HTML, CSV, pictures, the copied summary and **Copy to addon** use codes unless you tick **Keep names**. HTML reports also strip realms, character IDs, log filenames, and dates. **Slim** (default) bundles only the art needed for those fights; **Full** embeds the whole journal. Saves and exports are **unencrypted**. Ask your group before sharing files.
- **Optional AI assistant**: Built-in lookup is completely offline. If you connect your own Chat Completions endpoint on desktop, you inspect and confirm the exact payload before each request. API keys stay in memory unless you opt into Windows account encryption or the macOS login keychain. See [SECURITY.md](SECURITY.md).
- **Bug reports**: In the desktop app, **Copy diagnostics** under Settings → About collects versions, settings and the last errors, without names or log lines. **Report a problem** beside it opens the form to paste them into. Reproduce issues with the built-in demo or [synthetic fixtures](tests/fixture.ts). Don’t attach raw combat logs, personal HTML reports, API keys, or unredacted teammate info to public issues.

## Build from Source

### Build on Windows

Requires Node.js 24 LTS (`>= 22.18`) and npm in a short directory path. From PowerShell at the repository root:

```powershell
npm.cmd ci
node.exe node_modules/electron/install.js
npm.cmd run build
npm.cmd run desktop
```

- `npm.cmd run addon` — generates locale tables, guides, loot data, and TGA textures in `addon/ForeverLens`.
- `npm.cmd run test:addon` — runs Lua 5.1 / 5.4 addon tests (requires Python 3 and `lupa==2.9` in a venv).
- `npm.cmd run package` — runs type checks, unit tests, offline build, Electron smoke/workflow tests, and writes the NSIS installer to `release\`.
- `npm.cmd run submission:kit` — builds the addon ZIP and submission kit (see [docs/SUBMISSION.md](docs/SUBMISSION.md)).

See [TESTING.md](TESTING.md), [docs/RELEASE.md](docs/RELEASE.md), and [docs/OPENSOURCE.md](docs/OPENSOURCE.md) for details. Full artwork ([raid art](docs/ART.md), [banners](docs/BANNERS.md), [maps](docs/MAPS.md), portraits, and icons) is bundled right in the repo.

### Build on macOS

Apple silicon Macs can build and run the desktop app locally (ad-hoc signed for local use only, not notarized for distribution):

```bash
npm ci
node node_modules/electron/install.js
npm run build
npm run desktop
npm run package:mac
```

Drag `release/mac-arm64/ForeverLens.app` into Applications. Closing the window keeps the app watching logs in the Dock (`⌘Q` to quit). See [TESTING.md](TESTING.md#macos-apple-silicon) for test env vars.

## Project Map

- Core: [Parser](src/parser.ts) · [Event model](src/model.ts) · [Replay](src/scene.ts) · [Combat stats](src/analysis.ts)
- Review & data: [Supplies](src/supplies.ts) · [Review rules](src/reviewRules.ts) · [Recurrence & planning](src/reviewMetrics.ts) · [Role guides](src/guides)
- Shell & tests: [Design tokens](src/tokens.css) · [Electron host](desktop) · [Addon](addon/ForeverLens) · [Tests](tests) · [Changelog](CHANGELOG.md)
- Design: [Rules, values and words](docs/DESIGN.md) · [Boards of every redesigned page](design/README.md)

## License & Notice

Original source code is licensed under [MIT](LICENSE). Game artwork and third-party materials remain under their respective rights (see [ASSETS.md](licenses/ASSETS.md) and [THIRD_PARTY.md](licenses/THIRD_PARTY.md)). ForeverLens is an independent fan project; *World of Warcraft* and related marks belong to Blizzard Entertainment.
