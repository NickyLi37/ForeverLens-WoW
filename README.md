# ForeverLens · 无限战纪

[简体中文](README.zh-CN.md) · **English** · [Testing](TESTING.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

**A local combat-log review tool for World of Warcraft: Forever.** Pick a pull, click any damage spike, potion use, or missed interrupt, and jump straight to the exact seconds around it. You can review pulls and browse boss drops offline without an account. Logs stay local unless you choose to share data.

[**Windows installer**](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.0.0/ForeverLens-Setup-1.0.0-x64.exe) · [Standalone addon](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.0.0/ForeverLens-Store-1.0.0.zip) · [Offline viewer](https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v1.0.0/ForeverLens-Offline-1.0.0.zip) · [Downloads & checksums](https://github.com/NickyLi37/ForeverLens-WoW/releases/tag/v1.0.0) · [Report a bug](https://github.com/NickyLi37/ForeverLens-WoW/issues/new/choose)

![The Barrow Deeps, Hyjal Summit and Onyxia’s Lair, with dungeon art and recent pulls](docs/screenshots/home-en.png)

*Screenshots use the Full Art build and the built-in synthetic demo. All characters and events are fictional.*

**1.0.0 · Windows x64 and offline web.** For WoW Forever only (1.60.1, Camelot, project 18, combat log v22, interface 16001). On Apple silicon you can [build locally](#build-on-macos). The project code uses the [MIT license](LICENSE). [Game artwork and data](licenses/ASSETS.md) retain their own rights.

**Languages.** The addon follows the WoW client across ten locales. Desktop and offline reports follow the system or browser, with a globe menu for Simplified Chinese, Traditional Chinese and English. Switching languages preserves player names, original events and timestamps. See [language coverage](docs/LOCALIZATION.md).

**Playing without the desktop app?** Install the standalone addon and type `/fl demo` outside combat. Type it again to return to your own fights. Enable Advanced Combat Logging and check `/fl status` before your first pull. You can open ForeverLens hours later to review the log.

## Getting started

1. Download `ForeverLens-Setup-1.0.0-x64.exe` from [GitHub Releases](https://github.com/NickyLi37/ForeverLens-WoW/releases/tag/v1.0.0) or [build from source](#build-on-windows). The installer is unsigned. Compare the file hash with `SHA256SUMS` before running it.
2. Close the game, then install the addon from **Logs & shortcuts**, or extract `ForeverLens-Addon-1.0.0.zip` to `_forever_\Interface\AddOns\`. The standalone Store ZIP includes logging instructions instead of a desktop download panel. Use only one addon at a time. For upgrades, move the old `ForeverLens` folder outside `AddOns` as a backup before copying the new folder. Keep the character settings in `WTF`.
3. Enable **Advanced Combat Logging** in WoW. By default, the addon starts logging when you enter a dungeon or raid, including when you log in inside one. It only stops logs it started. Check with `/fl status`. Use `/fl log on` if you previously disabled auto logging on that character. Open the desktop app whenever you want to review the log.
4. **Follow or import logs**: Point the desktop app to `_forever_\Logs`. Live following watches the newest log file automatically, while older `WoWCombatLog-*.txt` files can be imported manually. Pick a raid or dungeon on the home screen, then choose a boss and pull—kills are opened first by default, and guides remain accessible even for bosses you haven't pulled yet.
5. **Try the offline build.** Extract `ForeverLens-Offline-1.0.0.zip` and open `ForeverLens.html` in a recent version of Edge or Chrome. Explore the built-in demo or import your own logs. Live log following and encrypted AI key storage require the desktop app.

| Surface | What you can do |
| --- | --- |
| In-game addon | Use `/fl` for the report: overview, damage, healing, damage taken, interrupts and dispels, and deaths. A glance card appears after each boss fight. `/fl loot` lists drops and `/fl guide` opens tactics. Toggle the minimap launcher with `/fl icon` and check `/fl logs` for logging instructions (the companion addon shows a download link). See the [companion guide](docs/ADDON.md). |
| Desktop app | Watch the active combat log, combine multiple files, replay movement, compare pulls, and save a local archive. Press `Ctrl+Shift+F9` for quick review and `Ctrl+Shift+F10` to toggle the main window. On a Mac these are `⌥⌘9` and `⌥⌘0`. |
| Offline HTML | Inspect a portable report or import log files directly. Press `Ctrl+K` (`⌘K` on a Mac) to search, `Space` to play or pause replay, and `Shift+Arrow` to jump five seconds. |

## Start in game

Type `/fl demo` and start on **Overview**: one line of clues, then damage, healing, avoidable damage, interrupts, dispels and deaths. Select any heading or player to open that tab with the ability breakdown. **Loot** and **Guides** at the top list drops and role notes by boss. The settings button at the top right changes the theme, scale and minimap icon. Type `/fl demo` again to exit. Once you have recorded fights, use **All fights** to move between them. After a boss fight, a glance card stays at the right of the screen for 15 seconds.

![The in-game report overview rendered from the addon in a mock client](docs/screenshots/addon-en.png)

*This preview renders the addon's Lua layout and synthetic data offline. Fonts and scaling may differ in the game client.*

## Reviewing a kill

The roster shows both parts of a character's name, without the realm or region. Search by either part or type both together. Identical full names get a number. When names are hidden, search by the displayed player number. Personal archives and portable HTML still contain the original data.

From Home, resume your review, open replay or check supplies. Collapse the sidebar for extra space. On small screens, use the top bar or **More actions** for the fight list and **Save report**. Press `Ctrl+K` (`⌘K` on a Mac) on Home to find a boss or instance, or inside a report to search events.

Open any boss to scan the raid DPS curve, death markers, and per-player damage on the encounter. Click a player for their ability breakdown, or click any moment on the curve to jump into the movement replay. When coordinates match a floor, ForeverLens renders the in-game map; the built-in demo uses a tactical grid. Guide phases appear along the boss timeline, and the replay canvas includes a **ruler** (measured in yards) plus **range rings** that count everyone standing within a chosen radius around a player or point.

![Del’lynar Songwood kill with the boss list, class icons, damage curve and DPS breakdown](docs/screenshots/overview-en.png)

<details>
<summary>See a player's breakdown and the position replay</summary>

![Player damage, targets and spell details](docs/screenshots/member-en.png)

![A synthetic pull paused at 35 seconds, with the team and timeline visible](docs/screenshots/replay-en.png)

This synthetic example uses a tactical grid. Advanced combat logs with matching coordinates and floor data show the corresponding instance map.
</details>

**Reviewing Sonya in the Barrow Deeps** · Open the encounter in the overview or wipe review. Select a time to replay Avatar stuns, sphere hits during Ice Block or Petrification, shared knife hits, repeated beams or the five seconds before a tank death. Compare pulls before the first tank loss to see whether the opening plan worked.

## Five common review questions

### 1. Were buffs and consumables ready? When did potions go out?

Open **Supplies** and check the flask count. In the demo, six of ten members have a flask in the pull snapshot, one has a prior aura and three have no recorded flask. Filter by **Inferred** and search for `#1293741` or *Flask of Natural Aggression* to find the hunter’s pre-pull use at −47 seconds. Select **Flask casts** to count actual uses. One cast may cover several pulls. A blank cell cannot prove that someone skipped a flask.

The pre-pull window is 30 seconds for ordinary items and up to two hours for flasks. Recording breaks stop carry-over. Replay an in-combat use from two seconds before it happened, or export the filtered list to CSV. Reimport raw logs to recover evidence absent from older saves. See [data & limits](docs/DATA.md).

![Team supplies, use times and recovery details](docs/screenshots/supplies-en.png)

### 2. Why did we wipe, and how can we improve?

**Wipe Review** gathers the first death cluster, cast outcomes, dispels, hits, and spread incidents. Switch to **Members** to see how often a player was hit by the same mechanic across pulls, how much actual damage they took, and whether it tied to a death. Multi-tick ground damage is grouped into single incidents, and every timestamp links back to raw evidence so you can confirm or excuse a case. Missed interrupts and dispels remain team-level until a raid lead assigns and confirms responsibility. **Plan** surfaces up to three 6-second raid-damage windows and builds concise reminders you can copy—nothing is ever posted to game chat automatically. Advice for recognized abilities quotes the boss guide card directly and links straight to it in the journal. See [review rules & thresholds](docs/REVIEW.md).

![Repeated incidents, evidence and coaching](docs/screenshots/review-en.png)

### 3. What is my job on this boss?

Search the **Boss Journal** by instance, boss, spell or encounter ID. Choose **Tank**, **Damage** or **Healer** to focus on one role. Select it again to restore all three. All 23 raid bosses share their Watch out notes with Fight Overview and the addon. The journal also covers 244 encounters across 29 dungeon sections, with labels for summoned and legacy entries. Each guide links to its [sources](src/guides/sources.json) and the corresponding hostile abilities in your pull.

![Role guidance in the light theme](docs/screenshots/guide-en.png)

### 4. Where does an item drop?

Open **Loot** on a boss or search the journal for an item such as `item:278427`. You can do this before importing a log. Matching items appear first. Long mixed lists include gear and recipe filters.

Hover over a row or focus it with Tab to inspect stats, item effects and set bonuses. Click or tap to pin the details. Press Esc to close them. In game, use `/fl guide 3349` and hover over a drop for the native tooltip.

The [loot snapshot](docs/LOOT.md) covers 1,715 items across 267 encounters, including all 23 raid bosses on WoW Forever 1.60.1.71542. The journal lists eight encounters in the City of Dalaran. Mana Wraith stays hidden pending a confirmed encounter kill. The offline tool can fill [missing Chinese names](docs/LOCALIZATION.md) from a matching client cache or an [optional in-game probe](docs/PROBE.md). Imported records stay in memory.

![The loot tab with an item search, matching boss and other drops](docs/screenshots/loot-en.png)

### 5. What changed between two pulls?

Choose **Analysis** to switch between Breakdown, Events and Compare. Press `Ctrl+K` or `⌘K` in a report to search events directly.

Compare equal durations first. Check boss damage, healing received and net damage, then search by target name or NPC ID to review switches. Full pulls show how the fights ended. For single bosses with continuous samples, select **Boss HP** and jump to a low point or first heal. Replay starts three seconds before your selection. See the [data guide](docs/DATA.md) for definitions and limits.

## Privacy

- **Local by default**: The desktop app only reads combat logs and never touches the game executable. The companion addon pauses stats during combat and only reads post-combat meter and death-recap APIs permitted by the client.
- **Saves & exports**: Explicit local saves store raw names, identifiers, events, coordinates, assignments, and review rulings (save again after edits). Portable personal HTML also keeps raw identities and events, while excluding manual assignments and rulings. **Neither file is encrypted.** Hiding character names only changes on-screen labels and relevant CSV columns—it does not anonymize saved reports.
- **Optional AI assistant**: Built-in quick lookup needs no API key and runs completely offline. On desktop, you may optionally connect a Chat Completions compatible endpoint; review the exact preview, confirm permission to share the data, then click **Send to model** to send that preview and a fixed prompt. Editing the preview, destination, model or language requires confirmation again. Provider charges may apply. API keys stay in memory unless you opt into the system key store: Windows account encryption, or the login keychain on macOS. See [security & privacy](SECURITY.md).
- **Reporting issues**: Reproduce bugs with [synthetic fixtures](tests/fixture.ts)—never attach real combat logs, saved reports, character names, API keys, or identifying screenshots.

## Build on Windows

Use Node.js 24 LTS and npm in a short directory path from a clean checkout. The first build downloads dependencies, Electron, and packaging tools. Run from PowerShell at the repository root:

```powershell
npm.cmd ci
node.exe node_modules/electron/install.js
npm.cmd run build
npm.cmd run desktop
```

- Run `npm.cmd run art:audit` and `npm.cmd run loot:audit` to verify the assets and data. Run `npm.cmd run addon` to generate role guides, loot and textures under `addon/ForeverLens`.
- For addon tests across Lua 5.1 and 5.4, install Python 3 and `lupa==2.9` in a virtual environment, then run `npm.cmd run test:addon`.
- Run `npm.cmd run package` to execute type checking, unit tests, the offline build, Electron smoke/workflow tests, and produce the NSIS installer under `release\`.

See [the full test sequence](TESTING.md), [release checklist](docs/RELEASE.md) and [source publication checklist](docs/OPENSOURCE.md).

This repository includes the [raid artwork](docs/ART.md), [instance banners](docs/BANNERS.md), [floor maps](docs/MAPS.md), portraits, and spell icons used by the Full Art build, so builds read them locally with no external asset downloads. Game artwork and third-party data fall outside the MIT license—see [asset provenance](licenses/ASSETS.md) and [third-party notices](licenses/THIRD_PARTY.md).

## Build on macOS

An Apple silicon Mac can build and run the desktop app locally. The result is a `ForeverLens.app` for that machine only. It carries an ad hoc signature, is not notarized and is not meant for distribution.

```bash
npm ci
node node_modules/electron/install.js
npm run build
npm run desktop
npm run package:mac
```

`package:mac` runs type checking, unit tests, the offline build and the Electron smoke and workflow tests, writes the app under `release/mac-arm64/` and verifies its contents. Drag it into Applications. Closing the main window keeps the app in the Dock, still watching logs. Press `⌘Q` to quit. Point the log folder at `World of Warcraft/_forever_/Logs`. See [the test notes](TESTING.md#macos-apple-silicon) for the environment variables the browser and addon tests need.

## Project map

- [Parser](src/parser.ts) · [Event model](src/model.ts) · [Replay](src/scene.ts) · [Combat stats](src/analysis.ts)
- [Supplies](src/supplies.ts) · [Review rules](src/reviewRules.ts) · [Recurrence & planning](src/reviewMetrics.ts) · [Role guides](src/guides)
- [Design tokens](src/tokens.css) · [Electron host](desktop) · [Companion addon](addon/ForeverLens) · [Tests](tests) · [Changelog](CHANGELOG.md)

ForeverLens is an independent fan project. *World of Warcraft* and related marks belong to Blizzard Entertainment; no affiliation or endorsement is implied.
