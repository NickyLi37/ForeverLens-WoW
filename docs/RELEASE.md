# Release Checklist · 发布检查清单

The public [repository](https://github.com/NickyLi37/ForeverLens-WoW) starts with the reviewed v1.0.0 tree. This document covers Windows x64, the offline web viewer and the addon. You can build all of them locally. A release takes its files from the [tag's own build](#build-and-provenance-on-github) on GitHub. Upload and platform review are separate steps.

## Publication language and images

**English first, Chinese second.** Lead the repository README, changelog, GitHub release title and notes with English. Keep the Chinese README linked at the top. Put the Chinese release summary after the English instructions and known issues. Check the version, filenames and download URLs in both languages. For an untagged playtest, keep download links on the latest published build and label the difference.

Publish dark screenshots only. Use synthetic data for all README, release and platform pictures. Keep both themes in the visual tests. The platform kit is for the author and stays out of GitHub release assets.

## 1. Prepare the source tree

1. The desktop version comes from `package.json` and its lockfile. In `package.json`, `addonVersion` tracks the addon TOCs and the version written in `Core.lua`, `Journal.lua` and `Best.lua` independently. Check both numbers in release notes and download links. When `addonVersion` changes, put the desktop version into `X-ForeverLens-Desktop` in the TOC: an older desktop app reads it from the installed addon and shows that a newer one exists. Leave that line alone in a desktop patch, because the app reports a changed file under the same addon version. Regenerate shared catalog files if needed (see [Contributing](../CONTRIBUTING.md)). After the last change to a version or a table run `npm run content`, which gives the [guide data](#guide-data) their number.
2. Audit the staged diff, filenames, screenshots, licenses, and asset provenance with `git status --short`, `git diff --cached --check`, and `npm run preflight`, before a tag with `-- --release`. Preflight validates the staged allowlist, PNG metadata/dimensions, local markdown links, and common private-data patterns—treat it as a safety net, not a substitute for manual review.
3. Build from a clean checkout with `art/manifest.json`, `art/checksums.json`, `art/raid-faces.tga`, map indices, and tracked game assets intact. Set `$env:FOREVERLENS_PROFILE = 'full'` for the entire build (no game installation is needed; never zip a dirty working tree).
4. Run the full [test sequence](../TESTING.md), including Lua 5.1 & 5.4 addon tests, [supported languages](LOCALIZATION.md), both themes, packaged smoke/workflow tests, and payload verification. Review `npm audit` output, and re-run affected checks if anything changes.
5. Complete the in-game checks in [TESTING.md](../TESTING.md) and document known limitations honestly in the release notes. If the packaging changed, install and remove a locally built installer under a disposable Windows account before you tag.

Refresh the 30 desktop captures with `npm run screenshots` and the 28 addon renders with `npm run preview:addon -- --docs` from the synthetic Full Art build. Review them before staging. See the [testing instructions](../TESTING.md) for the Lua environment.

For a cross-built draft, isolate the Windows x64 Electron runtime from the host installation, verify its pinned checksum, and compare the unpacked app, embedded NSIS payload, demo and ZIP contents with the staged source. On a Mac the Windows runtime is read from `.cache/electron/win32-x64` or from `FL_ELECTRON_WIN`. Record which smoke tests ran on the host. Leave Windows execution and in-game checks marked pending until performed on those platforms.

`npm run package:mac` builds an ad hoc signed `release/mac-arm64/ForeverLens.app` for the Apple silicon Mac it runs on, and `npm run verify:package:mac` checks it. That app is a local build, not a release artifact: it is not notarized and is not part of the kit below. See [the Mac notes](../TESTING.md#macos-apple-silicon).

## 2. Assemble a release kit

For a desktop patch, run `npm run release:full -- --desktop-only` after building and testing. The `-desktop` folder contains the installer, source archive, build information and checksums. Compare the bundled addon files with the previous Addon ZIP and link to the unchanged downloads from their original tag. If the addon files differ, raise `addonVersion` and make a full release. Publish the tag build's installer, source archive and `BUILD-INFO.json` together with the signed update manifest and public checksums.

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
| `ForeverLens-windows-x64.json` | Signed update manifest, created locally from the verified Windows tag build. |
| `ForeverLens-Addon-<version>.zip` | Three folders for `_forever_\Interface\AddOns`: `ForeverLens` and the load-on-demand `ForeverLens_Journal` and `ForeverLens_BiS`. Upload this same file to addon platforms. |
| `ForeverLens-Offline-<version>.zip` | Standalone HTML build with built-in demo, manual log import, and license notices. |
| `ForeverLens-Source-<version>.zip` | Git archive of the verified tree, including reviewed imagery, build instructions, and notices. |
| `ForeverLens-Submission-<version>.zip` | Optional author materials including the addon ZIP. Extract first and open `Start.html`. Keep the complete kit with the author. |
| `BUILD-INFO.json`, `SHA256SUMS` | Git tree ID, art profile, versions, lockfile digest, and SHA-256 hashes (consistency check only). `installerSigned` says whether the installer has a [code signature](SIGNING.md). So far it has none. |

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
5. Follow [Windows update signing](#windows-update-signing) for every stable desktop release. Use only the files in the verified upload directory. Keep the author kit and diagnostic Probe local.
6. Publish the release, then move `main` to the same commit with `git push <remote> 'v<version>^{commit}:main'` and delete the release branch.
7. Verify every public asset by size and SHA-256. Test the tag and download links. Enable private vulnerability reports and review the [issue templates](../.github/ISSUE_TEMPLATE).
8. Update the first post of the [NGA thread](https://bbs.nga.cn/read.php?tid=48155549), because the addon and the desktop app send Chinese players there: version, download links and checksums. Keep its section 「获取渠道」 above the changelog. A post has no link to a section, so the app names the section in words.
9. Follow [platform submission steps](SUBMISSION.md). A public GitHub release says nothing about review on CurseForge or 新手盒子. Document the actual platforms tested, including gaps in in-game validation.

### Windows update signing

Users install the first updater-capable version manually. Publish a stable desktop release under `v<version>` and mark it latest only with both the correct installer and its signed manifest attached. Keep prereleases and addon-only releases out of the latest desktop feed. The app checks [the latest manifest](https://github.com/NickyLi37/ForeverLens-WoW/releases/latest/download/ForeverLens-windows-x64.json) and downloads the matching version's complete installer. A download has no total time limit, only 45 seconds without data. What has arrived stays in the profile and continues with a range request. The app starts again when the server sends another file or cannot continue, and checks size and SHA-256 at the end in every case. The game addon, HTML viewer and macOS builds do not use this feed.

1. On the release machine check out the reviewed tag, download its CI artifact into a separate folder such as `release/kit`, verify the checksums and installer provenance as described below and inspect the installer. The CI job has no update key.
2. Run `npm.cmd run update:sign -- release/kit`. This checks the tag, Git tree, versions, platform, expected files and their SHA-256 hashes. It writes a new sibling folder, `release/kit-github`, leaving the original artifact intact. The Ed25519 signature covers product, platform, version, byte count and installer SHA-256. A locally signed manifest and the updated public checksum list are outside the tag build attestation. The Windows installer has no Authenticode signature yet. [SIGNING.md](SIGNING.md) compares the ways to one.
3. Run `npm.cmd run update:verify -- release/kit-github` for an offline check. Attach the **contents** of that directory to the matching GitHub release before publishing. The full release has seven files. For a desktop patch append `--desktop-only` to the signing and verification commands. The five-file upload omits the addon and offline ZIPs. Check that the addon matches the previous distribution first.
4. After publishing, run `npm.cmd run update:verify -- release/kit-github --latest`. This downloads the public manifest and streams the installer through a hash check, without executing it. It verifies both against the staged files. A playtest ahead of a release without a manifest can display the older tag. A tag alone never authorizes a download.
5. Wherever else you offer the installer, for example on a Chinese net disk, put `ForeverLens-windows-x64.json` beside it. **Pick a downloaded installer** needs that list when GitHub cannot be reached. The file itself stays as it is, because one changed byte fails the check.
6. Check the update from a previous installed build under a disposable account. Confirm that a manual mode restart stays offline, a failed download leaves the old version usable, and explicit installation keeps the chosen install directory, logs, saved reports, preferences and game addon. The Windows CI installation test uses a one-time test key, local streams and the real installer. It starts its own test profile in place of automatic relaunch.

The private key lives outside the app and repository at `%LOCALAPPDATA%\ForeverLens-Release\windows-x64.dpapi`. Windows DPAPI protects it under the release account. Keep that account secure. Other processes running as the same user may be able to use the key. Compare `npm.cmd run update:sign -- --public-key` with the key in `desktop/update-manifest.cjs`. For a new independent distribution only, create a key with `--init` and pin its printed public key before shipping the first installer. Replacing a lost key requires a new manual install for existing users.

Before shipping, use PowerShell 7 to make an encrypted backup on a private offline drive. Substitute a real path outside the project and use a unique random passphrase of at least 20 characters from a password manager. Keep it separate from the backup. Run the restore command only on a replacement release account without an existing key. Never upload either key file.

```powershell
Read-Host -MaskInput "Backup passphrase" | node.exe scripts/update-sign.mjs --backup "X:\Private\ForeverLens-update.pem"
Read-Host -MaskInput "Backup passphrase" | node.exe scripts/update-sign.mjs --restore "X:\Private\ForeverLens-update.pem"
```

### Guide data

Guides, notes on trash and hotfixes, drops, drop chances, BiS lists, builds, talents and the item tables behind them can be published without a new program. One signed file carries them for both ends: the tables of the desktop app, and the generated Lua data of `ForeverLens_Journal` and `ForeverLens_BiS`. The guides bring their translations along. Consumables, abilities, the words of the interface and pictures belong to the program.

**The file.** `ForeverLens-Guides-<number>.flpack`, about 1.5 MB. Its first line is a signed JSON header, the rest is one Brotli stream. `ForeverLens-Guides.json` is that first line on its own.

| Header | Meaning |
| --- | --- |
| `product`, `kind`, `format` | `ForeverLens`, `guides` and the layout of the file. The signature covers `kind`, so an installer list never counts as guide data. |
| `number`, `date` | `src/content.json` holds both. The number grows with every pack and decides which data are newer. Players see the date. |
| `program` | The oldest desktop version that the data fit. |
| `size`, `unpacked`, `sha256` | Bytes of the Brotli stream before and after unpacking, and its digest. |
| `signature` | Ed25519, with the key of the [update list](#windows-update-signing). |

**What the app checks.** Signature, `program`, number, size and digest, then the unpacked size, the exact list of names, the shape of every table ([`content-shape.cjs`](../desktop/content-shape.cjs)) and the Lua files ([`lua-data.cjs`](../desktop/lua-data.cjs)). Those may hold only literals, tables and calls of the helper functions that the installed program's own copy has word for word. Every gear list, build, source and drop that the page asks for has to be there. The app checks when it stores a pack, and again at every start. It runs nothing from a pack.

New data may name bosses, instances, items and spells that the installed version does not know. A new item or spell shows a plain icon, a new boss waits for the next version. A gear list with another visible piece has no 3D figure until then, because pictures and models come with the program.

| Case | What happens |
| --- | --- |
| Damaged, changed, incomplete, or a table without the expected shape | Not used. The built-in data stay. |
| Number not above the data in use | Refused, so an old pack cannot be played back. An app update with the same or newer data removes the stored pack. |
| Made for a newer program | Refused, and the app names the version it needs. |
| The app stops while it writes | The pack becomes valid by renaming a complete file. Before that the old data stay. |
| The page fails with the new data before it has started, in the 15 seconds after that, or twice in a row | It opens again with the built-in data and says so. The file stays for a second try at the next start. If that fails too, the number is given up and only comes back when the player looks for updates or picks the file. While something is not saved, the page goes on without opening again. |

**How it reaches the player.** The app looks for new data together with a new version, by hand unless the player has chosen otherwise, or takes a file that the player picks. New data count from the next start, or at once with a click. Then the settings offer to update the addon in the game folder. That replaces the two folders with the data together and keeps the old ones in `Interface`, like every addon update. If one step fails, both old folders come back. `ForeverLens` itself stays as it is. **Use built-in data** goes back to the data of the program, and the addon can follow in the same way. An automatic check leaves the number alone that was given back. The offline HTML file always uses its own data.

**How to publish.**

1. Change the tables, then run `npm run content`. It writes the addon data again. If a table or anything in the addon data has changed, a translation for example, it raises number and date in `src/content.json`. If the shapes or helper functions have changed, only the version in `package.json` can use the data, and `program` names it. The command stops while that version is already released, because the installed program would refuse the data. Then it builds the pack and opens it with the app's own checks. Run the tests and commit. A new table or field has to be named in `content-shape.cjs` first.
2. On the release machine check out the reviewed commit and run `npm.cmd run content:sign`. The new folder `release/ForeverLens-Guides-<number>` holds the pack and the list. `npm run content:verify -- <folder>` checks both again on any computer with a checkout of the project.
3. Attach both files to the **prerelease** with the tag `guides`. It must never be the latest release, because the app looks there for the program. Add the pack first and replace the list last. Until that release exists, the app finds no newer data.
4. The pack alone is enough for a net disk or a forum. Players take it with **Pick a data file**.

A release of the program contains the data of its commit. `npm run preflight -- --release` fails if the tables, the addon data or the code around them have changed since the last `npm run content`.

### Build and provenance on GitHub

Pushing a branch such as `release-1.1.0` or a tag such as `v1.1.0` starts [`provenance.yml`](../.github/workflows/provenance.yml). A Windows machine at GitHub runs `package`, `verify:desktop`, `release:full` and the installation test. It keeps the installer, the Addon ZIP, the Offline ZIP and the source archive with their `BUILD-INFO.json` and `SHA256SUMS` for 90 days as the run's `ForeverLens` artifact. For a tag, a second job signs a public statement that ties each file to the commit and the workflow. The workflow needs no secret and cannot create or change a release.

The statement covers those exact files. Building the same commit again gives an installer with other bytes. The first command downloads the files. The second checks one of them, and works for anyone who has it from the release:

```bash
gh run download <run id> --repo NickyLi37/ForeverLens-WoW --name ForeverLens
gh attestation verify ForeverLens-Setup-<version>-x64.exe --repo NickyLi37/ForeverLens-WoW
```

With the same Node version from nodejs.org, `dist/ForeverLens.html` is the same on every system. Packages that use the system's zlib, such as Homebrew's, pack the demo differently. [`check.yml`](../.github/workflows/check.yml) compares Linux with Windows on every run. Compare your own build with the page inside the Offline ZIP. `BUILD-INFO.json` names the Node version.

## 中文要点

**桌面端自动更新**　用户首次需手动安装含更新入口的版本。每次发布稳定版时，先在发布机检出对应标签，核对 GitHub 构建产物、校验值和来源证明。签名私钥只在发布机保存，首次发布前按上方方法加密备份。换机时恢复原密钥，不能直接生成新密钥替代。

1. 将对应标签的构建产物解压到 `release/kit`，运行 `npm.cmd run update:sign -- release/kit`。原始目录保持不变，新建的 `release/kit-github` 里已有签名清单和更新后的校验表。
2. 运行 `npm.cmd run update:verify -- release/kit-github` 做离线校验。把该目录里的文件逐个作为附件上传到对应版本的 GitHub Release。完整发布有 7 个文件。只更新桌面端时，确认插件与上版一致，在签名和校验命令末尾都加 `--desktop-only`，上传 5 个文件。
3. 只有带同版安装包和 `ForeverLens-windows-x64.json` 的正式版才标为 Latest。发布后运行 `npm.cmd run update:verify -- release/kit-github --latest` 校验实际下载地址和内容。这个命令不会运行安装包。再用独立测试账号从旧版走一遍重启安装。
4. 安装包另外放到国内网盘时，把 `ForeverLens-windows-x64.json` 放在同一个文件夹里。连不上 GitHub 的人点「选择已下载的安装包」，程序就用旁边这份清单核对。

**攻略数据单独更新**　攻略、热修说明、掉落、掉率、BiS、天赋和相关物品资料可以不发新版程序，单独发布。一个签名文件同时带着桌面端的数据和插件两个模块的数据，两边内容一致。

1. 改完资料或译文后运行 `npm run content`。它会重新生成插件数据，有变化就提高 `src/content.json` 里的编号和日期，再用程序自己的检查打开一遍。数据格式或辅助函数也变了时，旧版程序用不了这份数据，要先提高 `package.json` 里的版本号，不然命令会停下。跑完测试后提交。
2. 在发布机检出审核过的提交，运行 `npm.cmd run content:sign`。新文件夹 `release/ForeverLens-Guides-<编号>` 里有数据文件和清单。
3. 把两个文件上传到标签为 `guides` 的**预发布版**，先传数据文件，最后替换清单。它不能标为 Latest，否则程序会找不到自己的更新。
4. 网盘和论坛只放 `.flpack` 一个文件就够，玩家点「选择数据文件」导入。

文件损坏、被改动、比正在用的旧，或者需要更新版本的程序时，都不会启用，程序继续用自带数据。启用后页面打不开或接连出错时，程序先改用自带数据并说明，下次启动再试一次；还是出错就停用这一份，玩家手动检查更新或重新选择文件后才再启用。有内容没保存时不会自动重开页面。插件里的数据要玩家点「更新插件」才会换，两个文件夹一起换，中途出错就一起恢复。玩家随时可以点「改回自带数据」，插件那边点「换成桌面端的数据」跟着换回去。换回去的那一份不会自动再下载。

项目首页、更新记录、GitHub 版本标题和发布正文都以英文为先，中文放在英文之后或单独链接。README 和分发材料只使用深色主题的示例截图，回归测试仍覆盖深浅两套主题。

在干净检出中按[测试说明](../TESTING.md)完成打包和验收。运行 `npm run release:full -- --submission` 后核对 Git 树、插件、安装包、离线版和校验值。公开源码、发布 GitHub 版本、向插件平台提交是三个独立步骤。先把提交推到名为 `release-<版本>` 的分支，让自动检查和整套构建先跑一遍，包括在全新的 Windows 上安装、启动和卸载。再用 `git push <远端> v<版本>` 只推这一个标签，不要用 `--tags`，那会把本机的旧标签和旧提交一起公开。推送版本标签后，GitHub 会自己构建一遍，启动打包好的程序，并签署来源证明。发布用这次构建的文件和校验值，不用本机的。打包方式有变化时，再在一次性 Windows 账号里手动试装。GitHub 版本发布之后，更新 [NGA 主帖](https://bbs.nga.cn/read.php?tid=48155549)首楼的「获取渠道」一节（插件和桌面端都会指到这里，帖子没有段落链接，这一节要放在更新记录前面）。再用 `git push <远端> 'v<版本>^{commit}:main'` 把 main 推到同一个提交，早推的话，首页的下载链接还打不开。只更新桌面端时，不发布这次构建的插件包和离线版。作者工作材料及物品核对插件留给维护者。个人日志、账号、存档和战报不得随包分发。
