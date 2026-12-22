# Release Checklist · 发布检查清单

The public [repository](https://github.com/NickyLi37/ForeverLens-WoW) starts with the reviewed v1.0.0 tree. This document covers Windows x64, the offline web viewer and the two addon packages. Building any of them is local. Upload and platform review are separate steps.

## 1. Prepare the source tree

1. The desktop version comes from `package.json` and its lockfile. In `package.json`, `addonVersion` tracks the addon TOCs, `Core.lua` and Store submissions independently. Check both numbers in release notes and download links. Regenerate shared catalog files if needed (see [Contributing](../CONTRIBUTING.md)).
2. Audit the staged diff, filenames, screenshots, licenses, and asset provenance with `git status --short`, `git diff --cached --check`, and `npm run preflight`. Preflight validates the staged allowlist, PNG metadata/dimensions, local markdown links, and common private-data patterns—treat it as a safety net, not a substitute for manual review.
3. Build from a clean checkout with `art/manifest.json`, `art/checksums.json`, `art/raid-faces.tga`, map indices, and tracked game assets intact. Set `$env:FOREVERLENS_PROFILE = 'full'` for the entire build (no game installation is needed; never zip a dirty working tree).
4. Run the full [test sequence](../TESTING.md), including Lua 5.1 & 5.4 addon tests, [supported languages](LOCALIZATION.md), both themes, packaged smoke/workflow tests, and payload verification. Review `npm audit` output, and re-run affected checks if anything changes.
5. Test the NSIS installer under a disposable Windows account to verify existing combat logs and addons stay untouched, complete the in-game checks in [TESTING.md](../TESTING.md), and document known limitations honestly in the release notes.

Refresh the sixteen desktop captures with `npm run screenshots` and the two addon renders with `npm run preview:addon -- --docs` from the synthetic Full Art build. Review the images before staging. Use [the testing instructions](../TESTING.md) for the Lua environment.

For a cross-built draft, isolate the Windows x64 Electron runtime from the host installation, verify its pinned checksum, and compare the unpacked app, embedded NSIS payload, demo and ZIP contents with the staged source. On a Mac the Windows runtime is read from `.cache/electron/win32-x64` or from `FL_ELECTRON_WIN`. Record which smoke tests ran on the host. Leave Windows execution and in-game checks marked pending until performed on those platforms.

`npm run package:mac` builds an ad hoc signed `release/mac-arm64/ForeverLens.app` for the Apple silicon Mac it runs on, and `npm run verify:package:mac` checks it. That app is a local build, not a release artifact: it is not notarized and is not part of the kit below. `release:full` stays a Windows command. See [the Mac notes](../TESTING.md#macos-apple-silicon).

## 2. Assemble a release kit

For a desktop patch, run `npm run release:full -- --desktop-only` after building and testing. The `-desktop` folder contains the installer, source archive, build information and checksums. Compare the bundled addon files with the previous Addon ZIP, test the previous Store ZIP, and link to the unchanged downloads from their original tag. Keep both addon versions visible in the release notes.

From a clean, verified Full Art checkout with Python 3.11+ and 7-Zip available, run in PowerShell:

```powershell
$env:FOREVERLENS_PROFILE = 'full'
npm.cmd run preflight
npm.cmd run release:full -- --submission
git.exe write-tree
```

`release:full` verifies the demo seed, all 4,102 embedded assets, the addon atlas, the NSIS payload, and ZIP archives, then records the Git tree hash under `release/ForeverLens-<version>-full`. Any untracked source file, unstaged edit, or pre-existing output directory stops the script. Check the [source publication checklist](OPENSOURCE.md) before uploading any artifact.

| Artifact | Contents |
| --- | --- |
| `ForeverLens-Setup-<version>-x64.exe` | Windows x64 installer with Full Art, synthetic demo, and companion addon (zero personal config or reports). |
| `ForeverLens-Addon-<version>.zip` | Single top-level `ForeverLens` directory ready to unzip into `_forever_\Interface\AddOns`. |
| `ForeverLens-Offline-<version>.zip` | Standalone HTML build with built-in demo, manual log import, and license notices. |
| `ForeverLens-Source-<version>.zip` | Git archive of the verified tree, including reviewed imagery, build instructions, and notices. |
| `ForeverLens-Store-<version>.zip` | Standalone addon with local logging instructions. All 38 TGA files, including the minimap icon, match the companion package byte for byte. Upload this file alone to addon platforms. |
| `ForeverLens-Submission-<version>.zip` | Optional author materials including the Store ZIP. Extract first and open `Start.html`. Keep the complete kit with the author. |
| `BUILD-INFO.json`, `SHA256SUMS` | Git tree ID, art profile, versions, lockfile digest, and SHA-256 hashes (consistency check only; installer is unsigned). |

`--submission` makes the Store ZIP, which the README links to, and the author kit. Leave it out only for a release without a new addon. It builds and checks a separate addon, runs the Lua suites against the extracted ZIP, renders 24 labeled previews with a local browser, verifies the offline kit and records the Store digest. Run the [complete locale and layout checks](../TESTING.md) in a separate build before release. See [platform steps and remaining manual checks](SUBMISSION.md). No command here submits a listing.

Verify a release folder against a trusted `SHA256SUMS` with PowerShell.

```powershell
Get-Content -LiteralPath SHA256SUMS | ForEach-Object {
  if ($_ -notmatch '^([0-9a-f]{64})  ([A-Za-z0-9._-]+)$') { throw 'Bad checksum line' }
  $expected = $Matches[1]
  $file = $Matches[2]
  if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $expected) {
    throw "Unexpected file contents in $file"
  }
}
```

## 3. Publish the reviewed files

1. Compare `git rev-parse 'HEAD^{tree}'` with `sourceGitTree` in `BUILD-INFO.json`. Confirm the release version, tag, licence notices, synthetic screenshots, new commits and contact links. Keep personal addresses, raw logs, reports and settings out of all refs and attachments.
2. Tag that commit. Prepare the release with the Windows installer, offline viewer, standalone Store addon, desktop companion addon, source and build information. Put only the hashes of the selected files in the public checksum list. Keep the author kit and diagnostic Probe local.
3. Verify every public asset by size and SHA-256. Test the tag and download links. Enable private vulnerability reports and review the [issue templates](../.github/ISSUE_TEMPLATE).
4. Follow [platform submission steps](SUBMISSION.md). A public GitHub release says nothing about review on CurseForge or 新手盒子. Document the actual platforms tested, including gaps in in-game validation.

## 中文要点

在干净检出中按[测试说明](../TESTING.md)完成打包和验收。运行 `npm run release:full -- --submission` 后核对 Git 树、独立插件、安装包、离线版和校验值。公开源码、发布 GitHub 版本、向插件平台提交是三个独立步骤。作者工作材料及物品核对插件留给维护者。个人日志、账号、存档和战报不得随包分发。
