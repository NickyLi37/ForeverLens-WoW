# Contributing · 参与开发

Write the README, changelog and GitHub release notes in English first. Put Chinese summaries below the English or in the linked Chinese README. Publish dark screenshots with sample data. Follow the [release checklist](docs/RELEASE.md#publication-language-and-images).

ForeverLens is open for contributions. Report bugs with the built-in demo or synthetic fixtures. Contributions should keep the app genuinely local-first—no web account, no game-client modification, and no required cloud backend. Everything targets **World of Warcraft: Forever (project 18)** only. Keep evidence transparent, guidance short and actionable, and make sure real player identities, ratings, and personal data stay out of the repository. The one line the addon posts by itself is who entered a raid first. Everything else in chat needs a click.

1. Start from a clean checkout and follow the [Windows build steps](README.md#build-on-windows) or the [Mac steps](README.md#build-on-macos) (see [Testing](TESTING.md) for the full verification flow).
2. Reproduce bugs with the smallest synthetic fixture you can write. [`tests/fixture.ts`](tests/fixture.ts) generates 20- and 40-player raid logs—include edge cases such as truncated logs, missing snapshots, or excused incidents.
3. Keep all [supported locales](docs/LOCALIZATION.md) in sync, and check both light and dark themes down to the smallest supported desktop width. Refresh README screenshots from the Full Art demo via `npm run screenshots`, and check [`docs/ART.md`](docs/ART.md) when touching artwork. New styles take their colours from [`src/tokens.css`](src/tokens.css): preflight holds each older style sheet to the number of colours it already spells out, and that number only goes down. The addon's `Theme.lua` is generated from the same file. Before you change a page, read [the design rules](docs/DESIGN.md) and compare it with [its board](design/README.md).
4. Add or update tests for every behavior change. Run type checks and unit tests; also run the addon harness for Lua/catalog changes and Electron tests for desktop changes. [`check.yml`](.github/workflows/check.yml) repeats the quick ones on every pull request. Follow [`docs/RELEASE.md`](docs/RELEASE.md) before cutting binaries.
5. Stage only intentional files and run `npm run preflight`. The staged-file allowlist is intentionally strict—review paths, privacy, and redistribution rights before expanding it. Keep commits focused and note both observed behavior and known limitations.

## Correcting loot or art

Use the [loot issue template](.github/ISSUE_TEMPLATE/loot.md) and [source guide](docs/LOOT.md). Check the exact item and encounter IDs on the live Forever build. Keep regional names separate and mark gaps explicitly. Preserve source credits. Do not attach a game cache, personal log or unredacted image. Run `npm run loot:audit` and `npm run art:audit`, rebuild the addon, and test item lookup in the desktop report and in the addon.

For asset changes, record the source and file ID in the [art manifest](art/manifest.json). Review every changed file before refreshing the hash list with `node scripts/media.mjs --write`. A missing image must fail the build. The [source publication checklist](docs/OPENSOURCE.md) covers release privacy and handoff.

## Editing boss guides

Use encounter IDs from [`src/catalog.ts`](src/catalog.ts) and pair every entry in [`src/guides/raids.json`](src/guides/raids.json) or [`src/guides/dungeons.json`](src/guides/dungeons.json) with keys in [`src/guides/sources.json`](src/guides/sources.json). Link only stable HTTPS pages without personal report, session, or tracking parameters. Verify mechanics against the Forever client and recent hotfixes, and flag uncertain details clearly. Give a guide you changed its own `checked` date, and set `evidence` to `log` only when its timings and spell IDs match recorded pulls. A value that an official hotfix changed after the recording follows the hotfix. Write concise, original, role-specific tips—where to stand, what to kick, and when to swap—without copying third-party prose, images, or screenshots.

How a fight is opened, where that takes a key or a conversation, goes into `start` of its guide, optional steps last. Notes on dangerous trash live in [`src/guides/trash.json`](src/guides/trash.json), keyed by map: one line for what the creature does, one for the answer, the spell IDs that kill, and the sources. A plain hit has no spell ID, so it is answered by the number of the creature in `npc`; further numbers of the same creature in that instance go into `also`. Translations of both lines are in [`src/locales/trash.json`](src/locales/trash.json) and must repeat every number.

Texts and numbers about bosses, drops, gear and talents live in the JSON files under `src/guides` and `src/gear`. They are [guide data](docs/RELEASE.md#guide-data), which players can update without a new version. Keep them out of the code, and name a new table or field in [`desktop/content-shape.cjs`](desktop/content-shape.cjs).

Whenever shared catalog data changes, run `node addon-catalog.mjs --write` (the generated `Catalog.lua` and `Theme.lua` are tracked, whereas `Guides.lua`, `Loot.lua`, `Locales.lua`, the gear and talent tables and generated textures are build outputs). Verify source links, bilingual parity, addon string lengths, and spell matching with [`tests/guides.test.ts`](tests/guides.test.ts).

## 参与约定

- **先复现，再改规则**：保留时间戳、受影响人数与原始证据，清楚区分日志事实和需要团长人工核对的事项，对漏断、驱散、主动分摊和收尾减员保留判断余地。
- **按遭遇编号维护攻略**：先写全员最核心的应对，再分别给出指挥、坦克、治疗和输出职责。附上无限服公开资料链接及核对日期，尚待确认的机制如实标明，严禁直接照搬攻略原文或未经核对的素材。
- **多语言与双主题同步检查**：所有界面改动需同时核对[支持的语言](docs/LOCALIZATION.md)与浅色/深色主题。测试一律使用合成样本，提交前务必执行 `npm run preflight`。只提交已核对的素材与演示截图，切勿在仓库、Issue 或 PR 中贴入真实战斗日志、个人战报、密钥或未脱敏截图。
- 完整的构建、测试与发布步骤请参阅[中文 README](README.zh-CN.md)、[测试说明](TESTING.md)和[发布检查清单](docs/RELEASE.md)。

By submitting original contributions, you agree to license them under this repository's [MIT license](LICENSE). Identify any third-party work and its license separately, and report sensitive issues through [the security policy](SECURITY.md).
