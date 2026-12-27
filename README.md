# ForeverLens · Combat Log & Raid Review for WoW Forever

**English** · [简体中文](README.zh-CN.md) · [Changelog](CHANGELOG.md) · [Testing](TESTING.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

Original source code is under the [MIT license](LICENSE). Game artwork is excluded and listed separately in [ASSETS.md](licenses/ASSETS.md).

A free, open-source **in-game addon and local combat log analyzer** built specifically for *World of Warcraft: Forever* (`1.60.1` / `_forever_`).

Enter a dungeon or raid and the addon starts logging automatically. After a wipe, check who dropped first, inspect the hits leading up to their death, or send a quick boss refresher to your group. When you want to replay positioning or compare pulls side by side, open that same log in the desktop app or offline viewer—everything stays local on your machine.

[**Windows Installer**](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Setup-1.3.2-x64.exe) · [In-game Addon](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Addon-1.3.2.zip) · [Offline Web Viewer](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Offline-1.3.2.zip) · [1.3.2 & Checksums](https://github.com/NickyLi37/ForeverLens-WoW/releases/tag/v1.3.2) · [Report a Bug](https://github.com/NickyLi37/ForeverLens-WoW/issues/new/choose)

**New in 1.3.2** · Click any [boss portrait](docs/ENEMIES.md) in the journal to inspect a larger 3D model—drag to rotate, scroll to zoom, and right-click to reset (for Torment of the Sayaad in Barrow Deeps, you can switch between Ravus and Darlissa). All 267 encounters now ship with offline 3D models on desktop, alongside Phase 1 [BiS 3D previews](docs/BEST.md) and 51-point [talent builds](docs/TALENTS.md) that work before you import a single log.

> **Upgrading from 1.0.x?** Both addon editions have been merged into one `ForeverLens-Addon-1.3.2.zip` (already marked for patch 1.60.2 / Interface `16002`). Since 1.0, ForeverLens has added a redesigned addon UI, estimated loot drop chances plus trash/rare/chest tables, 3D BiS fitting & PvE/PvP talent trees, interactive 3D boss & mob portraits, one-click guide sharing, Daily Summary, enemy shield damage tracking, and multi-log deduplication.

![Home screen showing The Barrow Deeps, Hyjal Summit, Onyxia’s Lair, and dungeon sections](docs/screenshots/home-en.png)

> **WoW Forever 1.60.1 only** (Camelot, project 18, combat log v22, interface 16001; tagged for 1.60.2 / 16002). Not for Retail or Classic Era. Apple silicon Mac users can [build locally](#build-on-macos). All screenshots below use built-in demo data.

## Choose a Download

| What you want | Download | Notes |
| --- | --- | --- |
| In-game auto-logging, post-fight reports, boss guides, loot, BiS & talents | [`ForeverLens-Addon-1.3.2.zip`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Addon-1.3.2.zip) | Extract to `_forever_\Interface\AddOns\`. Works standalone without the desktop app. |
| Live log tracking, 2D positioning replay, and multi-pull wipe review | [`ForeverLens-Setup-1.3.2-x64.exe`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Setup-1.3.2-x64.exe) | Windows x64 app with one-click addon install. If Smart App Control blocks the unsigned installer, use the offline viewer below for the same reports without installing. |
| No install: try the demo or drop log files into your browser | [`ForeverLens-Offline-1.3.2.zip`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Offline-1.3.2.zip) | Extract and open `ForeverLens.html` in Edge or Chrome. |

> The Windows installer bundles the exact same addon as the standalone ZIP. Upgrading from 1.0? Just replace your old `ForeverLens` folder—either edition swaps over cleanly.

## Getting Started

1. **Install the desktop app (optional)**
   Download `ForeverLens-Setup-1.3.2-x64.exe` from [GitHub Releases](https://github.com/NickyLi37/ForeverLens-WoW/releases/tag/v1.3.2) (or [build from source](#build-on-windows)). Because the installer isn’t code-signed yet, Windows SmartScreen may show a warning; check the file against `SHA256SUMS` before running.
2. **Install the addon**
   Close WoW, then use **Settings** in the desktop app (called **Logs & shortcuts** in 1.3.2). The updater backs up the old folders under `_forever_\Interface\`. To install manually, move the previous addon folders out of `AddOns` and extract the ZIP directly into `_forever_\Interface\AddOns\`. The published 1.3.2 ZIP contains `ForeverLens`. The 1.5.1 playtest also includes `ForeverLens_Journal` and `ForeverLens_BiS` alongside it. Keep your `WTF` settings.
3. **Turn on Advanced Combat Logging**
   Positioning replay and pull loadouts need it. Type `/fl settings` in game and toggle **Advanced combat logging** (or enable it in WoW’s system settings). The addon starts logging automatically when you zone into a dungeon or raid and stops five minutes after you leave, so corpse runs don’t split your file—and it never stops a log started by something else. Type `/fl status` inside an instance to check. You don’t need the desktop app open while raiding; launch it afterward to review the log.
4. **Watch or import logs**
   The desktop app detects your game folder and follows the latest log automatically. If it misses a custom install path, point it to your `_forever_` folder (this works even before the game’s first launch). The home screen lists your six most recent logs for one-click loading, and you can drag in any older `WoWCombatLog-*.txt` file. Opening a log lands on the latest boss fight; after a wipe, open **Review** to dig in, or switch pulls from the header.

**Shortcuts**: With the desktop app running, press `Ctrl+Shift+F9` for Quick Review and `Ctrl+Shift+F10` to show/hide the main window (`⌥⌘9` / `⌥⌘0` on macOS). Press `Ctrl+K` (`⌘K`) to search bosses, items, or events; during replay, `Space` plays/pauses, `Shift+Arrow` jumps 5 seconds, and `Esc` returns to where you came from. Adjust desktop text size anytime with `Ctrl` (`⌘`) + `+`, `-`, or `0`.

**Languages**: The addon matches your WoW client across 10 locales. The desktop app and offline viewer follow your OS/browser language by default and switch cleanly between English, Simplified Chinese, and Traditional Chinese (see [localization coverage](docs/LOCALIZATION.md)).

**How do I update the desktop app?**
The new installed Windows x64 build has **Desktop updates** in its toolbar. Install the first build with this control manually. Checks are manual by default. Choose **Check and notify** or **Auto-download** for GitHub checks on launch and every 24 hours while running. The app verifies a full installer and waits for you to save your review and click **Restart app and install**. It leaves the game directory untouched. You can keep reviewing offline if GitHub is unavailable or the latest release has no signed manifest yet.

**Desktop says the addon is outdated?**
Close WoW and click **Update addon** in **Settings** (or update via CurseForge / 新手盒子 if you installed it through an addon manager).

## In-Game Addon

Type `/fl demo` outside combat to explore the interface with built-in sample data (run `/fl demo` again to exit).

- **Fight reports** (`/fl`): After a wipe the report opens with the deaths: when people started to drop, what killed them and what to do about it. After a kill it opens with damage and healing. Click any player or number for a spell breakdown. Groups of up to six get one compact table.
- **Deaths**: The exact hits and heals before each death, with the health left before every hit.
- **Glance card**: The result and the first deaths beside your screen after a boss, one click away from the full report.
- **Fight list** (`/fl home`): Matches bosses and trash packs to their portraits and lists every attempt by instance and boss.
- **Guides** (`/fl guide`): Pull reminders plus Tank, Damage, and Healer notes. Copy a one-line briefing or send it to party or raid chat with a click.
- **Loot** (`/fl loot`): Boss drops with estimated per-kill drop chances, plus trash, rare, and chest tables. Search by name or Shift-click an item into the box, hover for native tooltips, and Shift-click drops to link them in chat.
- **Best in Slot** (`/fl bis`): Full Phase 1 gear and drop/token routes for all 28 specs. Out of combat, previews the complete set on your character—drag to rotate, scroll to zoom, and toggle Idle or Combat stances.
- **Talent builds** (`/fl talents`): Three full trees side by side for PvE and PvP, with step-by-step 51-point order, rank tooltips, and prerequisites.
- **Settings** (`/fl settings`): 3D portraits or 2D icons, light or dark, 70%–135% scale, hidden player names. `/fl status` shows whether a log is being written. See the [addon guide](docs/ADDON.md) for the full command list.

### New in the 1.5.1 playtest

Not released yet. The download links above still point to 1.3.2.

- **A first look around**: an introduction on the first opening, and a start page that says what is still missing before a pull. Two addresses lead to the desktop app, ready to copy.
- **The evening at a glance**: the fight list lines up every attempt at each boss and survives `/reload`. Click one to see when people started to die.
- **One line of advice** against the ability that killed most of the group. **Send to raid** posts it, without any player name.
- **My mana** (`/fl mana`): a tab in the report with your own potions, runes, set procs and buffs per boss fight. Where the client lets addons read mana you also get a curve, otherwise counts, times and theoretical amounts. Cleared by a reload or logout. To compare the group in game, use **Copy to addon** in the desktop app and paste into `/fl mana team`.
- **Enemies** (`/fl enemies`): damage taken by each boss and add, and who dealt it.
- **Separate logging switches** for raids and dungeons. Battlegrounds and arenas are never logged.
- **Guides & loot and gear & talents are two load-on-demand addons** (`ForeverLens_Journal`, `ForeverLens_BiS`). They load after you first open the window, guides and loot also when you enter a raid or dungeon, and never in combat. Untick them in WoW's AddOns list if you do not use them. The minimap button is on by default; `/fl icon on` brings it back.

![In-game addon report overview](docs/screenshots/addon-en.png)

![Marksmanship hunter wearing the 3D BiS set in the addon layout](docs/screenshots/addon-best-en.png)

*This offline preview pairs the addon’s slot layout with the desktop 3D renderer. In game, the fitting room dresses your own character.*

![Addon talent trees with recommended ranks, prerequisites and point order](docs/screenshots/addon-talents-en.png)

<details>
<summary>More addon previews</summary>

![The introduction on the first opening](docs/screenshots/addon-start-en.png)

![Every attempt of the evening in the fight list](docs/screenshots/addon-fights-en.png)

![Death recap](docs/screenshots/addon-deaths-en.png)

![My mana](docs/screenshots/addon-mana-en.png)

![Boss guide](docs/screenshots/addon-guide-en.png)

![Loot lookup](docs/screenshots/addon-loot-en.png)

</details>

## Desktop App & Offline Viewer

**Settings → Visible modules** lets you hide guides, loot, BiS fitting, talent builds or the review assistant. **Reports & replay only** hides the first four (1.5.1 playtest). The viewer and addon save separate preferences.

### 1. Daily Summary

**Daily summary** pulls together every log from a session—even runs that go past midnight—showing bosses cleared, total time split across bosses, trash, and downtime, per-pull progress bars, and the five deadliest spells. Click any pull bar to jump straight into that fight, or copy a name-free summary for guild chat.

**New in the 1.5.1 playtest**: **Kill totals** add up damage, damage to bosses, healing with shields, preparation before the pull and consumables per raid and roster. One switch turns them into **All boss pulls**, and the button **Members** opens a table of everybody with sorting, search and CSV export. The **timeline** draws the evening by the clock and names the longest break. Inferred kills are marked, and overlapping events and deaths count once.

![Daily summary with bosses, pulls, time and causes of death](docs/screenshots/night-en.png)

### 2. Fight Overview, Player Breakdown & Movement Replay

Pick any pull to inspect the raid DPS curve, death clusters, effective damage (including damage into enemy shields), and player breakdowns with target switches, item level, talents, enchants, and set bonuses. Wipes show the lowest boss HP reached (or remaining council bosses) and highlight your closest pull. Characters use WoW Forever’s `First-Last` format and are searchable by either half. Click anywhere on the curve or cast timeline to open 2D movement replay—clicking a death marker starts 6 seconds early and follows that player, while clustered deaths merge into a numbered marker.

**New in the 1.5.1 playtest**

- **Cast timeline**: every cast of a player or boss on a time axis, with cast time, cancelled and interrupted casts and overhealing told apart. **Healing gaps** finds the times when a player was below 70% health and no teammate cast a heal on them for 3 seconds, shows what each healer was casting meanwhile, and starts the replay two seconds earlier. Both limits can be changed.
- **Supplies & mana → Mana**: effective mana, overflow and lowest mana of the whole raid side by side. Pick a player for the mana curve with every potion, rune, trinket and set proc on it. Rises during buffs are listed apart and never counted as effective mana.
- **Replay → Exact positions**: names or codes at the recorded positions, with leader lines where people stack.

![Fight overview for Del’lynar Songwood with boss list, raid DPS curve, and player breakdown](docs/screenshots/overview-en.png)

<details>
<summary>Expand: Player breakdown and movement replay screenshots</summary>

![Player damage breakdown, target switches, and cast log](docs/screenshots/member-en.png)

![Movement replay paused at 00:35 alongside the boss timeline](docs/screenshots/replay-en.png)

*The built-in demo uses a tactical grid. Real advanced combat logs with matching coordinates and floor data load the in-game instance map automatically, complete with yard rulers and range rings.*
</details>

### 3. Review & Mechanic Audits

**Review** surfaces the first death cluster, missed interrupts, dispels, avoidable hits, and spread incidents—merging multi-tick ground effects automatically and linking every timestamp straight to replay.

- **Member review**: Tracks repeated mechanic hits across pulls, real damage taken, and linked deaths. Confirm or excuse individual entries so assigned soakers or baiters aren’t flagged unfairly. Hits taken under crowd control, missed interrupts, and missed dispels stay team-level unless a raid lead assigns them.
- **Sonya Darkhallow (The Barrow Deeps)**: Dedicated audit covering Spirit of Vengeance counts, Avatar of Vengeance stun coverage, Shadow Orb damage vs. Ice Block/Petrification immunities, Fan of Knives, Mark of the Raven beams, and the 5 seconds before each tank death.
- **Raid Lead Plan**: Surfaces up to three 6-second raid damage spikes and builds copy-only reminders (never auto-posted to WoW chat). See [review rules & thresholds](docs/REVIEW.md).

![Review showing repeated mechanic hits and linked replay timestamps](docs/screenshots/review-en.png)

### 4. Consumables & Pre-Pull Checks

**Supplies** separates pre-pull readiness (flasks, elixirs, food, world buffs, raid buffs) from in-combat potions and runes. Flasks trace back up to 2 hours (30 seconds for standard items), marking pre-pull casts as **Inferred** if missing from the pull snapshot. Click any in-combat use to jump 2 seconds earlier in replay, or export the filtered table to CSV. See [data definitions & limits](docs/DATA.md).

![Team supplies, pre-pull readiness, and in-combat potion timeline](docs/screenshots/supplies-en.png)

### 5. Boss Journal & Loot Lookup

Works offline before importing any logs. Covers **3 raids (23 bosses) and 29 dungeon sections (244 bosses)—267 encounters and 2,038 items** verified against WoW Forever `1.60.1.71619`.

- **Role guides**: Filter by Tank, Damage, or Healer. Raid "Watch out" alerts stay synced between desktop and the in-game addon (sources in [sources.json](src/guides/sources.json)).
- **Interactive 3D boss models**: Click any boss portrait beside its name to rotate and zoom—close the dialog to pick up right where you left off.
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
- **Saves & exports**: Local saves keep raw names and events; The app starts with the last evening. Settings lists every saved log with date, fight count, and size to open or remove, one or all. Every export is without names by default: HTML, CSV, the copied summary and **Copy to addon** use codes unless you tick **Keep names**. HTML reports also strip realms, character IDs, log filenames, and dates. **Slim** (default) bundles only the art needed for those fights; **Full** embeds the whole journal. Saves and exports are **unencrypted**. Ask your group before sharing files.
- **Optional AI assistant**: Built-in lookup is completely offline. If you connect your own Chat Completions endpoint on desktop, you inspect and confirm the exact payload before each request. API keys stay in memory unless you opt into Windows account encryption or the macOS login keychain. See [SECURITY.md](SECURITY.md).
- **Bug reports**: Reproduce issues with the built-in demo or [synthetic fixtures](tests/fixture.ts). Don’t attach raw combat logs, personal HTML reports, API keys, or unredacted teammate info to public issues.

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
