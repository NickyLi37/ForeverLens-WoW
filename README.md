# ForeverLens · Combat Log & Raid Review for WoW Forever

**English** · [简体中文](README.zh-CN.md) · [Changelog](CHANGELOG.md) · [Testing](TESTING.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

The code is under the [MIT license](LICENSE). The game artwork is not part of that license, see [ASSETS.md](licenses/ASSETS.md).

A free, open-source **in-game addon and local combat log analyzer** built specifically for *World of Warcraft: Forever* (`1.60.1` / `_forever_`).

The addon starts logging when you enter an instance. After a wipe, check who died first, see the last few hits and share a short guide with the group. Open the same log on your desktop to replay the pull or compare attempts. Your logs stay on your computer.

[**Windows Installer**](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Setup-1.3.2-x64.exe) · [In-game Addon](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Addon-1.3.2.zip) · [Offline Web Viewer](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Offline-1.3.2.zip) · [1.3.2 & Checksums](https://github.com/NickyLi37/ForeverLens-WoW/releases/tag/v1.3.2) · [Report a Bug](https://github.com/NickyLi37/ForeverLens-WoW/issues/new/choose)

**New in 1.3.2** · Click a [boss portrait](docs/ENEMIES.md) in the journal to open a larger 3D view. Drag to rotate, scroll to zoom and right-click to reset. All 267 encounters now have an offline model. In the Barrow Deeps, select Torment of the Sayaad to see Ravus and Darlissa separately.

![Home screen showing The Barrow Deeps, Hyjal Summit, Onyxia’s Lair, and dungeon sections](docs/screenshots/home-en.png)

> **WoW Forever 1.60.1 only** (Camelot, project 18, combat log v22, interface 16001). The addon is already marked for patch 1.60.2 (16002). Not for Retail or Classic Era. Apple silicon Mac users can [build locally](#build-on-macos). All screenshots below use built-in demo data.

## Choose a Download

| What you want | Download | Notes |
| --- | --- | --- |
| In-game auto-logging, post-fight reports, boss guides & loot | [`ForeverLens-Addon-1.3.2.zip`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Addon-1.3.2.zip) | Extract to `_forever_\Interface\AddOns\`. Works without the desktop app. |
| Live log tracking, movement replay, and multi-pull wipe review | [`ForeverLens-Setup-1.3.2-x64.exe`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Setup-1.3.2-x64.exe) | Windows x64 app. Includes one-click addon install. If Windows blocks the unsigned installer (Smart App Control), the offline viewer below shows the same reports without installing. |
| No install: try the demo or import log files in your browser | [`ForeverLens-Offline-1.3.2.zip`](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.3.2/ForeverLens-Offline-1.3.2.zip) | Extract and open `ForeverLens.html` in Edge or Chrome. |

> The installer includes the same addon as the standalone ZIP. If you're upgrading from 1.0, either edition can be replaced with this one.

## Getting Started

1. **Install the desktop app (optional)**
   Grab `ForeverLens-Setup-1.3.2-x64.exe` from [GitHub Releases](https://github.com/NickyLi37/ForeverLens-WoW/releases/tag/v1.3.2) (or [build from source](#build-on-windows)). The installer is currently unsigned, so Windows SmartScreen may warn you; verify the hash against `SHA256SUMS` before running.
2. **Install the addon**
   Close WoW, then use **Logs & shortcuts** inside the desktop app, or extract the addon ZIP manually into `_forever_\Interface\AddOns\` so that `ForeverLens\ForeverLens.toc` sits directly inside `AddOns`. The same page updates an older addon and keeps the old folder in `_forever_\Interface\`. When updating by hand, replace the old `ForeverLens` folder and keep your `WTF` settings intact.
3. **Enable Advanced Combat Logging**
   Movement replay needs it. Type `/fl settings` and switch on **Advanced combat logging**, or use WoW's own system settings. The addon starts logging when you enter a dungeon or raid and stops five minutes after you leave. It never stops a log that it did not start. Run `/fl status` inside an instance to double-check. You don't need the desktop app running during raid; open it later to review the log.
4. **Watch or import logs**
   The desktop app finds the game and follows its newest log. If it does not find it, choose the `_forever_` folder in the game folder, even before the game has run for the first time. The home page lists the six newest logs, and one click loads an earlier one. Any other `WoWCombatLog-*.txt` can be imported by hand. The last boss fight opens first. On a wipe, **Review wipe** opens the review. Switch pulls in the header.

**Shortcuts**: While the desktop app is running, press `Ctrl+Shift+F9` for quick review and `Ctrl+Shift+F10` to show/hide the window (`⌥⌘9` / `⌥⌘0` on macOS). Use `Ctrl+K` (`⌘K`) to search bosses or events, `Space` to play/pause replay, `Shift+Arrow` to jump 5 seconds, and `Esc` to return from the replay to where you came from. In the desktop app, `Ctrl` (`⌘`) with `+`, `-` or `0` changes the text size.

**Languages**: The addon follows your WoW client across 10 locales. The desktop app and offline viewer default to your OS/browser language and let you switch between English, Simplified Chinese, and Traditional Chinese at any time (see [localization coverage](docs/LOCALIZATION.md)).

**The desktop app says that the addon is outdated.**

Close the game and select **Update addon** in **Logs & shortcuts**. If you installed it from 新手盒子 or another addon site, update it there.

## In-Game Addon

Type `/fl demo` outside combat to test-drive the interface with sample data (type `/fl demo` again to exit).

- **Fight list and reports** (`/fl`) show the boss or the enemy named in a pull. Open a report to see the result and the team’s numbers. Select a player or a total for a spell breakdown.
- **Deaths** shows the hits and heals leading up to each death, in order.
- **Loot** (`/fl loot`) lists boss drops, estimates per kill, rares and chests. Search by name or paste an item link. Hover over an item to see its stats.
- **Guides** (`/fl guide`) cover the pull and each role. Copy a short briefing or send it to your group with a click.
- **Best in Slot** (`/fl bis`) previews the set on your character outside combat. Drag to rotate, scroll to zoom and switch between idle and combat stances.
- **Talent builds** (`/fl talents`) shows the three trees side by side. Choose PvE or PvP and hover over a talent to see its effects and when to put points into it.
- **Settings** (`/fl settings`) lets you switch from animated portraits to still icons, change the theme, scale the window or hide player names. Check `/fl status` to see whether logging is on. See the [addon guide](docs/ADDON.md) for all commands.

![In-game addon report overview](docs/screenshots/addon-en.png)

![Marksmanship hunter wearing the 3D BiS set in the addon layout](docs/screenshots/addon-best-en.png)

This preview uses the addon's equipment slots and the desktop 3D renderer. In game, the fitting room uses your character.

![Addon talent trees with recommended ranks, prerequisites and point order](docs/screenshots/addon-talents-en.png)

<details>
<summary>More addon previews</summary>

![Party report](docs/screenshots/addon-overview-en.png)

![Death recap](docs/screenshots/addon-deaths-en.png)

![Boss guide](docs/screenshots/addon-guide-en.png)

![Loot lookup](docs/screenshots/addon-loot-en.png)

</details>

## Desktop App & Offline Viewer

### 1. Daily summary

**Daily summary** groups logs from the same session, even if you play past midnight. See which bosses you killed, how you spent your time and which five spells caused the most deaths. Each bar shows how far you got on one pull. Click it to open that fight or copy a short report without player names.

![Daily summary with bosses, pulls, time and causes of death](docs/screenshots/night-en.png)

### 2. Fight Overview, Player Breakdown & Movement Replay

Pick any boss pull to scan the raid DPS curve, death markers, and effective damage. Click a player for their spell breakdown, target switches, item level, talents, enchants, and set bonuses. Every wipe in the pull lists shows the lowest boss health, or how many bosses of a council were left, and the closest pull is marked. Characters display in WoW Forever's `First-Last` format and can be searched by either part or both together. Click any point on the curve or cast timeline to jump straight into movement replay. A death marker starts 6 seconds early and follows that player; deaths close together share one numbered marker that lists the names.

![Fight overview for Del’lynar Songwood with boss list, raid DPS curve, and player breakdown](docs/screenshots/overview-en.png)

<details>
<summary>Expand: Player breakdown and movement replay screenshots</summary>

![Player damage breakdown, target switches, and cast log](docs/screenshots/member-en.png)

![Movement replay paused at 00:35 alongside the boss timeline](docs/screenshots/replay-en.png)

*The built-in demo uses a tactical grid. Real advanced combat logs with matching coordinates and floor data automatically display the in-game instance map, complete with a yard ruler and range rings.*
</details>

### 3. Review & Mechanic Audits

**Review** highlights the first death cluster, missed interrupts, dispels, avoidable hits, and spread incidents, grouping multi-tick ground damage automatically and linking every timestamp back to the exact seconds in replay.

- **Member review**: Track repeated mechanic hits across pulls, actual damage taken, and linked deaths. Confirm or excuse individual entries so assigned soak/bait players aren't flagged unfairly. Hits taken while feared, stunned or rooted, missed interrupts and missed dispels stay team-level until a raid lead rules on them.
- **Sonya Darkhallow (The Barrow Deeps)**: Dedicated breakdown covering Spirit of Vengeance counts, Avatar of Vengeance stun coverage, Shadow Orb hits vs. Ice Block/Petrification immunities, Fan of Knives, Mark of the Raven beams, and the 5 seconds leading into a tank death.
- **Raid Lead Plan**: Highlights up to three 6-second raid damage spikes and builds copy-only reminders (never auto-posted to WoW chat). See [review rules & thresholds](docs/REVIEW.md).

![Review showing repeated mechanic hits and linked replay timestamps](docs/screenshots/review-en.png)

### 4. Consumables & Pre-Pull Checks

**Supplies** separates pre-pull readiness (flasks, elixirs, food, world buffs, raid buffs) from in-combat potions and runes. Flasks look back up to 2 hours (30 seconds for standard items), marking pre-pull casts as **Inferred** when absent from the pull snapshot. Click any in-combat use to jump 2 seconds earlier in replay, or export the filtered table to CSV. See [data definitions & limits](docs/DATA.md).

![Team supplies, pre-pull readiness, and in-combat potion timeline](docs/screenshots/supplies-en.png)

### 5. Boss Journal & Loot Lookup

Available even before importing a log. Covers **3 raids (23 bosses) and 29 dungeon sections (244 bosses), totaling 267 encounters and 2,038 items** verified for WoW Forever `1.60.1.71619`.

- **Role guides**: Filter by Tank, Damage, or Healer. Raid "Watch out" notes stay synced between the desktop app and in-game addon. Sources are listed in [sources.json](src/guides/sources.json).
- **Loot with drop chances**: Gear shows its chance per kill, worked out from public loot records and left blank where they are too few. 29 instances end with a list of what trash, rares and chests drop. [LOOT.md](docs/LOOT.md) explains the method, the sources and the gaps.
- **Reverse loot search**: Search by item name or ID (e.g. `item:17075`) to find where it drops, then hover or click to inspect stats, effects, and set bonuses. In game, `/fl loot` with an item name or link does the same.
- City of Dalaran currently lists 8 encounters (Mana Wraith stays hidden pending a confirmed kill log). Missing localized item names on Chinese clients can be filled in memory from a matching client cache or the optional [in-game probe](docs/PROBE.md).

![Role notes and a map for the Priestess of the Eclipse](docs/screenshots/guide-en.png)

Try `/fl guide 1084` in game or search for `1084` in the desktop journal. Click Onyxia’s portrait beside her name. Closing the preview takes you back to the same guide or page of loot.

![Onyxia in the enlarged 3D journal preview](docs/screenshots/portrait-en.png)

![Boss journal loot search with item tooltip](docs/screenshots/loot-en.png)

![3D Marksmanship hunter outfit with gear and token hand-ins](docs/screenshots/best-en.png)

### 6. BiS gear and talent builds

Pick a class, spec and faction to see a complete Phase 1 outfit. Select an item to trace a boss drop, token exchange, craft or quest. A token's drop rate applies to that token. Drag the [3D preview](docs/FITTING.md) to inspect the set from any angle.

In **Talent builds**, choose PvE or PvP. Use the step controls to plan each point. Hover or focus a node for rank effects and prerequisites. The [source table](docs/TALENTS.md) covers all 28 profiles, including separate feral cat and bear builds.

![Marksmanship hunter talents and the next recommended point](docs/screenshots/talents-en.png)

### 7. Pull Comparison

Under **Analysis**, switch between Breakdown, Events (`Ctrl+K` / `⌘K`), and Compare. After a wipe, **Compare with previous** in the overview and the review opens the pull next to the one before it. Compare equal pull durations first to inspect boss damage, healing received, net damage, and target switches, then compare full pulls to see how the finish played out. On single-boss fights with continuous HP samples, jump straight to the lowest HP point or first boss heal in replay.

## Privacy & Local Data

- **Local by default**: The desktop app only reads combat log files and never touches the WoW client process. The addon pauses collection in combat and only reads post-combat stats permitted by the client. Built for team improvement, with no player scoring or recruitment filters.
- **Saves & exports**: Local saves keep raw names and events. The settings list every saved log with its date, fights and size, and remove one or all. HTML reports are exported without names, realms, character IDs, log file names and dates unless you choose **With names**. The default **Slim** file carries only the pictures of its fights, **Full** the whole journal. Saves and exports are **unencrypted**. Hiding player names only changes on-screen labels and CSV columns, so check with your group before sharing saved files.
- **Optional AI assistant**: Built-in lookup is completely offline. If you connect a Chat Completions endpoint on desktop, you review and confirm the exact preview before anything is sent to your provider. API keys stay in memory unless you opt into Windows account encryption or the macOS login keychain. See [SECURITY.md](SECURITY.md).
- **Bug reports**: Reproduce issues with the built-in demo or [synthetic fixtures](tests/fixture.ts). Don't attach raw combat logs, personal HTML reports, API keys, or unredacted teammate info to public issues.

## Build from Source

### Build on Windows

Requires Node.js 24 LTS (`>= 22.18`) and npm in a short path. From PowerShell at the repository root:

```powershell
npm.cmd ci
node.exe node_modules/electron/install.js
npm.cmd run build
npm.cmd run desktop
```

- `npm.cmd run addon` — generates locale tables, guides, loot data, and TGA textures in `addon/ForeverLens`.
- `npm.cmd run test:addon` — runs Lua 5.1 / 5.4 addon tests (requires Python 3 and `lupa==2.9` in a venv).
- `npm.cmd run package` — runs type checks, unit tests, offline build, Electron smoke/workflow tests, and outputs the NSIS installer to `release\`.
- `npm.cmd run submission:kit` — builds the addon ZIP and the submission assets (see [docs/SUBMISSION.md](docs/SUBMISSION.md)).

See [TESTING.md](TESTING.md), [docs/RELEASE.md](docs/RELEASE.md), and [docs/OPENSOURCE.md](docs/OPENSOURCE.md) for full details. Full artwork ([raid art](docs/ART.md), [banners](docs/BANNERS.md), [maps](docs/MAPS.md), portraits, and icons) is bundled locally in the repo.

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
