# Release Checklist · 发布检查清单

The public [repository](https://github.com/NickyLi37/ForeverLens-WoW) starts with the reviewed v1.0.0 tree. This document covers Windows x64, the offline web viewer and the addon. You can build all of them locally. A release takes its files from the [tag's own build](#build-and-provenance-on-github) on GitHub. Upload and platform review are separate steps.

## Publication language and images

**English first, Chinese second.** Lead the repository README, changelog, GitHub release title and notes with English. Keep the Chinese README linked at the top. Put the Chinese release summary after the English instructions and known issues. Check the version, filenames and download URLs in both languages. For an untagged playtest, keep download links on the latest published build and label the difference.

Publish dark screenshots only. Use synthetic data for all README, release and platform pictures. Keep both themes in the visual tests. The platform kit is for the author and stays out of GitHub release assets.

## 1. Prepare the source tree

1. The desktop version comes from `package.json` and its lockfile. In `package.json`, `addonVersion` tracks the addon TOCs and `Core.lua` independently. Check both numbers in release notes and download links. When `addonVersion` changes, put the desktop version into `X-ForeverLens-Desktop` in the TOC: an older desktop app reads it from the installed addon and shows that a newer one exists. Leave that line alone in a desktop patch, because the app reports a changed file under the same addon version. Regenerate shared catalog files if needed (see [Contributing](../CONTRIBUTING.md)).
2. Audit the staged diff, filenames, screenshots, licenses, and asset provenance with `git status --short`, `git diff --cached --check`, and `npm run preflight`, before a tag with `-- --release`. Preflight validates the staged allowlist, PNG metadata/dimensions, local markdown links, and common private-data patterns—treat it as a safety net, not a substitute for manual review.
3. Build from a clean checkout with `art/manifest.json`, `art/checksums.json`, `art/raid-faces.tga`, map indices, and tracked game assets intact. Set `$env:FOREVERLENS_PROFILE = 'full'` for the entire build (no game installation is needed; never zip a dirty working tree).
4. Run the full [test sequence](../TESTING.md), including Lua 5.1 & 5.4 addon tests, [supported languages](LOCALIZATION.md), both themes, packaged smoke/workflow tests, and payload verification. Review `npm audit` output, and re-run affected checks if anything changes.
5. Complete the in-game checks in [TESTING.md](../TESTING.md) and document known limitations honestly in the release notes. If the packaging changed, install and remove a locally built installer under a disposable Windows account before you tag.

Refresh the 24 desktop captures with `npm run screenshots` and the 18 addon renders with `npm run preview:addon -- --docs` from the synthetic Full Art build. Review them before staging. See the [testing instructions](../TESTING.md) for the Lua environment.

For a cross-built draft, isolate the Windows x64 Electron runtime from the host installation, verify its pinned checksum, and compare the unpacked app, embedded NSIS payload, demo and ZIP contents with the staged source. On a Mac the Windows runtime is read from `.cache/electron/win32-x64` or from `FL_ELECTRON_WIN`. Record which smoke tests ran on the host. Leave Windows execution and in-game checks marked pending until performed on those platforms.

`npm run package:mac` builds an ad hoc signed `release/mac-arm64/ForeverLens.app` for the Apple silicon Mac it runs on, and `npm run verify:package:mac` checks it. That app is a local build, not a release artifact: it is not notarized and is not part of the kit below. See [the Mac notes](../TESTING.md#macos-apple-silicon).

## 2. Assemble a release kit

For a desktop patch, run `npm run release:full -- --desktop-only` after building and testing. The `-desktop` folder contains the installer, source archive, build information and checksums. Compare the bundled addon files with the previous Addon ZIP and link to the unchanged downloads from their original tag. If the addon files differ, raise `addonVersion` and make a full release. From the tag's build, publish only the installer, the source archive and `BUILD-INFO.json`: its Addon ZIP has the name of a file that is already public.

From a clean, verified Full Art checkout with Python 3.11+ and 7-Zip available, run in PowerShell:

```powershell
$env:FOREVERLENS_PROFILE = 'full'
npm.cmd run preflight
npm.cmd run release:full
git.exe write-tree
```

`release:full` verifies the demo seed, all 4,139 embedded assets, the addon atlas, the NSIS payload, and ZIP archives, then records the Git tree hash under `release/ForeverLens-<version>-full`. Any untracked source file, unstaged edit, or pre-existing output directory stops the script. Check the [source publication checklist](OPENSOURCE.md) before uploading any artifact.

| Artifact | Contents |
| --- | --- |
| `ForeverLens-Setup-<version>-x64.exe` | Windows x64 installer with Full Art, synthetic demo, and the addon (zero personal config or reports). |
| `ForeverLens-Addon-<version>.zip` | Three folders for `_forever_\Interface\AddOns`: `ForeverLens` and the load-on-demand `ForeverLens_Journal` and `ForeverLens_BiS`. Upload this same file to addon platforms. |
| `ForeverLens-Offline-<version>.zip` | Standalone HTML build with built-in demo, manual log import, and license notices. |
| `ForeverLens-Source-<version>.zip` | Git archive of the verified tree, including reviewed imagery, build instructions, and notices. |
| `ForeverLens-Submission-<version>.zip` | Optional author materials including the addon ZIP. Extract first and open `Start.html`. Keep the complete kit with the author. |
| `BUILD-INFO.json`, `SHA256SUMS` | Git tree ID, art profile, versions, lockfile digest, and SHA-256 hashes (consistency check only; installer is unsigned). |

To include the author materials, run `npm.cmd run release:full -- --submission` in place of `release:full` above in a fresh checkout. It runs the Lua suites against the extracted ZIP, renders 30 labeled previews with a local browser, verifies the offline kit and records the addon digest. Run the [complete locale and layout checks](../TESTING.md) in a separate build before release. See [platform steps and remaining manual checks](SUBMISSION.md). No command here submits a listing.

Verify a release folder against a trusted `SHA256SUMS` with PowerShell. On a Mac, `shasum -a 256 -c SHA256SUMS` does the same.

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
2. Push the commit to a branch named `release-<version>`. [`check.yml`](../.github/workflows/check.yml) and the whole [release build](#build-and-provenance-on-github) run for it, so nothing is tagged that does not build, install and start. Leave `main` alone for now: the new README links to files that do not exist yet.
3. Tag that commit and push the tag alone with `git push <remote> v<version>`. `--tags` would publish every tag of your copy, with the commits behind it. When the [tag's own build](#build-and-provenance-on-github) has finished, download its files and check them against their `SHA256SUMS` as shown above. Publish these files, not the local ones.
4. The build has installed, started and removed the app on a fresh Windows machine. If the packaging changed, repeat that by hand under a disposable Windows account with a game folder. Existing combat logs, addons and settings must stay untouched.
5. Prepare the release with the Windows installer, offline viewer, addon, source and build information. For the public checksum list, take the downloaded `SHA256SUMS` and remove the files you leave out. Keep the author kit and diagnostic Probe local.
6. Publish the release, then move `main` to the same commit with `git push <remote> 'v<version>^{commit}:main'` and delete the release branch.
7. Verify every public asset by size and SHA-256. Test the tag and download links. Enable private vulnerability reports and review the [issue templates](../.github/ISSUE_TEMPLATE).
8. Update the first post of the [NGA thread](https://bbs.nga.cn/read.php?tid=48155549), because the addon and the desktop app send Chinese players there: version, download links and checksums. Keep its section 「获取渠道」 above the changelog. A post has no link to a section, so the app names the section in words.
9. Follow [platform submission steps](SUBMISSION.md). A public GitHub release says nothing about review on CurseForge or 新手盒子. Document the actual platforms tested, including gaps in in-game validation.

### Build and provenance on GitHub

Pushing a branch such as `release-1.1.0` or a tag such as `v1.1.0` starts [`provenance.yml`](../.github/workflows/provenance.yml). A Windows machine at GitHub runs `package`, `verify:desktop`, `release:full` and the installation test. It keeps the installer, the Addon ZIP, the Offline ZIP and the source archive with their `BUILD-INFO.json` and `SHA256SUMS` for 90 days as the run's `ForeverLens` artifact. For a tag, a second job signs a public statement that ties each file to the commit and the workflow. The workflow needs no secret and cannot create or change a release.

The statement covers those exact files. Building the same commit again gives an installer with other bytes. The first command downloads the files. The second checks one of them, and works for anyone who has it from the release:

```bash
gh run download <run id> --repo NickyLi37/ForeverLens-WoW --name ForeverLens
gh attestation verify ForeverLens-Setup-<version>-x64.exe --repo NickyLi37/ForeverLens-WoW
```

With the same Node version from nodejs.org, `dist/ForeverLens.html` is the same on every system. Packages that use the system's zlib, such as Homebrew's, pack the demo differently. [`check.yml`](../.github/workflows/check.yml) compares Linux with Windows on every run. Compare your own build with the page inside the Offline ZIP. `BUILD-INFO.json` names the Node version.

## 中文要点

项目首页、更新记录、GitHub 版本标题和发布正文都以英文为先，中文放在英文之后或单独链接。README 和分发材料只使用深色主题的示例截图，回归测试仍覆盖深浅两套主题。

在干净检出中按[测试说明](../TESTING.md)完成打包和验收。运行 `npm run release:full -- --submission` 后核对 Git 树、插件、安装包、离线版和校验值。公开源码、发布 GitHub 版本、向插件平台提交是三个独立步骤。先把提交推到名为 `release-<版本>` 的分支，让自动检查和整套构建先跑一遍，包括在全新的 Windows 上安装、启动和卸载。再用 `git push <远端> v<版本>` 只推这一个标签，不要用 `--tags`，那会把本机的旧标签和旧提交一起公开。推送版本标签后，GitHub 会自己构建一遍，启动打包好的程序，并签署来源证明。发布用这次构建的文件和校验值，不用本机的。打包方式有变化时，再在一次性 Windows 账号里手动试装。GitHub 版本发布之后，更新 [NGA 主帖](https://bbs.nga.cn/read.php?tid=48155549)首楼的「获取渠道」一节（插件和桌面端都会指到这里，帖子没有段落链接，这一节要放在更新记录前面）。再用 `git push <远端> 'v<版本>^{commit}:main'` 把 main 推到同一个提交，早推的话，首页的下载链接还打不开。只更新桌面端时，不发布这次构建的插件包和离线版。作者工作材料及物品核对插件留给维护者。个人日志、账号、存档和战报不得随包分发。
