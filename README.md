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
   Close WoW, then use **Logs & shortcuts** in the desktop app. The updater backs up the old folders under `_forever_\Interface\`. To install manually, move the previous addon folders out of `AddOns` and extract the ZIP directly into `_forever_\Interface\AddOns\`. The published 1.3.2 ZIP contains `ForeverLens`. The 1.5.1 playtest also includes `ForeverLens_Journal` and `ForeverLens_BiS` alongside it. Keep your `WTF` settings.
3. **Turn on Advanced Combat Logging**
   Positioning replay and pull loadouts need it. Type `/fl settings` in game and toggle **Advanced combat logging** (or enable it in WoW’s system settings). The addon starts logging automatically when you zone into a dungeon or raid and stops five minutes after you leave, so corpse runs don’t split your file—and it never stops a log started by something else. Type `/fl status` inside an instance to check. You don’t need the desktop app open while raiding; launch it afterward to review the log.
4. **Watch or import logs**
   The desktop app detects your game folder and follows the latest log automatically. If it misses a custom install path, point it to your `_forever_` folder (this works even before the game’s first launch). The home screen lists your six most recent logs for one-click loading, and you can drag in any older `WoWCombatLog-*.txt` file. Opening a log lands on the latest boss fight; after a wipe, hit **Review wipe** to dig in, or switch pulls from the header.

**Shortcuts**: With the desktop app running, press `Ctrl+Shift+F9` for Quick Review and `Ctrl+Shift+F10` to show/hide the main window (`⌥⌘9` / `⌥⌘0` on macOS). Press `Ctrl+K` (`⌘K`) to search bosses, items, or events; during replay, `Space` plays/pauses, `Shift+Arrow` jumps 5 seconds, and `Esc` returns to where you came from. Adjust desktop text size anytime with `Ctrl` (`⌘`) + `+`, `-`, or `0`.

**Languages**: The addon matches your WoW client across 10 locales. The desktop app and offline viewer follow your OS/browser language by default and switch cleanly between English, Simplified Chinese, and Traditional Chinese (see [localization coverage](docs/LOCALIZATION.md)).

**Desktop says the addon is outdated?**
Close WoW and click **Update addon** in **Logs & shortcuts** (or update via CurseForge / 新手盒子 if you installed it through an addon manager).

## In-Game Addon

**1.5.1 playtest** · The download links above still point to 1.3.2. The minimap button defaults to on. Use `/fl icon on` to restore it and `/fl enemies` to see enemy damage taken after combat. On desktop, **Enemies** can separate repeated spawns and show each attacker's abilities.

In **Supplies & mana → Mana gains**, select a sample or consumable on the mana chart and replay from two seconds earlier. In **Daily Summary**, check inferred kills, totals shared by overlapping encounters and short resets.

In `/fl settings`, choose automatic logging for raids and dungeons independently. Both default to on. The addon skips battlegrounds and arenas, stops only its own recording on entry, and leaves the game’s Advanced Combat Logging setting alone. Boss guides & loot (`ForeverLens_Journal`) and 3D BiS & talents (`ForeverLens_BiS`) now ship as native WoW `LoadOnDemand` sub-addons—enabled by default, loaded lazily when opened, and disableable in WoW’s AddOns list to free memory completely.

**My mana** records your own identifiable mana sources without a log file or desktop app. Click **My mana** after a boss fight or type `/fl mana`. When the client exposes mana, the addon adds up rises and shows which uses coincided with a change. Rises can include passive regen and miss gains offset by spending. When mana is restricted, check times, counts and buff uptime. Hover for potential amounts. The last 40 attempts stay available until reload or logout.

**Show logged gains automatically** by enabling **Watch the latest log at launch** and **Show mana after each boss fight** in **Logs & shortcuts**. Keep combat logging on and the desktop app running. After a kill or wipe, the pinned window shows the recorder's gains and overflow by source. Switch to the team ranking to pick another player. If the recorder is unknown, the team ranking opens first. Rises during Innervate and Blue Dragon stay separate. An optional **Copy to addon** in **Mana gains** still works with `/fl mana team` after combat.

Type `/fl demo` outside combat to explore the interface with built-in sample data (run `/fl demo` again to exit).

- **Fight list & reports** (`/fl`): Matches bosses and trash packs to their portraits. Open any pull for raid totals, per-player rankings, or a compact single table for 5-man groups—click any player or metric for a spell breakdown.
- **Deaths**: Lists the exact sequence of incoming hits and heals leading up to every death.
- **Loot** (`/fl loot`): Shows boss drops with estimated per-kill drop chances, plus trash, rare, and chest tables. Search by name or Shift-click an item into the box, hover for native tooltips, and Shift-click drops to link them in chat.
- **Guides** (`/fl guide`): Pull reminders plus Tank, Damage, and Healer notes. Copy a one-line briefing or send it to party/raid chat with a click.
- **Best in Slot** (`/fl bis`): Full Phase 1 gear and drop/token routes for all 28 specs. Out of combat, previews the complete set on your character—drag to rotate, scroll to zoom, and toggle Idle or Combat stances.
- **Talent builds** (`/fl talents`): Three full trees side by side for PvE and PvP, with step-by-step 51-point order, rank tooltips, and prerequisites.
- **Settings** (`/fl settings`): Switch between 3D portraits and 2D icons, toggle light/dark themes, scale the panel (70%–135%), hide player names, or check `/fl status`. See the [addon guide](docs/ADDON.md) for the full command list.

![In-game addon report overview](docs/screenshots/addon-en.png)

![Marksmanship hunter wearing the 3D BiS set in the addon layout](docs/screenshots/addon-best-en.png)

*This offline preview pairs the addon’s slot layout with the desktop 3D renderer. In game, the fitting room dresses your own character.*

![Addon talent trees with recommended ranks, prerequisites and point order](docs/screenshots/addon-talents-en.png)

<details>
<summary>More addon previews</summary>

![Party report](docs/screenshots/addon-overview-en.png)

![Death recap](docs/screenshots/addon-deaths-en.png)

![Boss guide](docs/screenshots/addon-guide-en.png)

![Loot lookup](docs/screenshots/addon-loot-en.png)

</details>

## Desktop App & Offline Viewer

**Settings → Visible modules** lets you hide guides, loot, BiS fitting, talent builds or the review assistant. **Reports & replay only** hides the first four. The viewer and addon save separate preferences.

### 1. Daily Summary

**Raid totals** switch between **Kills only** and **All pulls (including wipes)**, showing damage, damage to bosses, healing + shields, pre-pull Flask/Elixir/Food coverage, and combat consumables with member search, sorting, and CSV export. Inferred kills are flagged, and overlapping events and deaths count once.

**Daily summary** pulls together every log from a session—even runs that go past midnight—showing bosses cleared, total time split across bosses, trash, and downtime, per-pull progress bars, and the five deadliest spells. Click any pull bar to jump straight into that fight, or copy a name-free summary for guild chat.

![Daily summary with bosses, pulls, time and causes of death](docs/screenshots/night-en.png)

### 2. Fight Overview, Player Breakdown & Movement Replay

Open **Cast timeline** to inspect horizontal cast bars (`start → finish/cancel`) for any player or boss, or switch to **Healing gaps** to view synchronized per-healer swimlanes alongside tank HP drops and jump straight into replay. Open **Supplies & mana → Mana gains** for sources, times and overflow by player. Gear stats and observed rises during Innervate and Blue Dragon stay separate from logged gains. **True positions** shows player names or anonymous labels with connecting lines at crowded positions.

Pick any pull to inspect the raid DPS curve, death clusters, effective damage (including damage into enemy shields), and player breakdowns with target switches, item level, talents, enchants, and set bonuses. Wipes show the lowest boss HP reached (or remaining council bosses) and highlight your closest pull. Characters use WoW Forever’s `First-Last` format and are searchable by either half. Click anywhere on the curve or cast timeline to open 2D movement replay—clicking a death marker starts 6 seconds early and follows that player, while clustered deaths merge into a numbered marker.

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

- **Local by default**: The desktop app only reads combat log text files and never touches the WoW client process. The addon reads the meter and death recap after combat. During boss pulls it tracks your available mana readings and trigger times locally. Built for team review—no player scoring or recruitment filters.
- **Saves & exports**: Local saves keep raw names and events; Settings lists each saved log with date, fight count, and size so you can remove one or clear all. Exported HTML reports strip names, realms, character IDs, log filenames, and dates unless you opt into **With names**. **Slim** (default) bundles only the art needed for those fights; **Full** embeds the whole journal. Saves and exports are **unencrypted**, and hiding player names only masks on-screen labels and CSV columns—check with your group before sharing files.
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

## License & Notice

Original source code is licensed under [MIT](LICENSE). Game artwork and third-party materials remain under their respective rights (see [ASSETS.md](licenses/ASSETS.md) and [THIRD_PARTY.md](licenses/THIRD_PARTY.md)). ForeverLens is an independent fan project; *World of Warcraft* and related marks belong to Blizzard Entertainment.
