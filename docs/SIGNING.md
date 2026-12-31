# Windows 安装包签名

安装包现在没有签名。开了「智能应用控制」的 Windows 11 会直接拦下，而且[不能只放行一个程序](https://support.microsoft.com/en-us/windows/smart-app-control-frequently-asked-questions-285ea03d-fa88-4d56-882e-6698afdb7003)。其他电脑会弹 SmartScreen 警告，玩家要点「更多信息」再点「仍要运行」。不签名的话，[每个新版本的信誉都从零攒起](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)。

这份文件写给作者。价格和条件都在 2026-12-31 看过原页面。注册、付款和寄信都没有做。

## 建议

1. 先写信问 SignPath 和微软：安装包里带着游戏的图标、首领头像、地图和模型行不行。
2. 微软同意就上商店：不花钱，不弹警告，更新也归商店管。
3. 商店不行、SignPath 同意，就走 SignPath。
4. 都不行再买证书。个人最便宜的是 Certum 的开源证书，代价是签名里有你的真名。

## 三条路

| | 微软商店 | SignPath 基金会 | 自己的证书 |
| --- | --- | --- | --- |
| 费用 | [注册](https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account)和[上架](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options)都免费 | [开源项目免费](https://signpath.org/) | [普通 OV 证书每年约 150–300 美元](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options)。Certum 开源证书[云端版 49 欧元](https://shop.certum.eu/open-source-code-signing-on-simplysign.html)，[有效期一年](https://www.certum.eu/en/cert_offer_code_signing/) |
| 玩家看到的发布者 | 你在商店的发布者名称 | [SignPath Foundation](https://signpath.org/terms) | 你的真名。Certum 开源证书前面还有 [Open Source Developer](https://support.certum.eu/en/code-signing-required-documents/) |
| 智能应用控制 | 放行 | 主程序和安装包[放行](https://learn.microsoft.com/en-us/windows/apps/develop/smart-app-control/overview)，Electron 的 DLL 不一定 | 放行 |
| SmartScreen | 不弹 | 开始可能还会弹，下载多了才停 | 同左 |
| 要准备什么 | 个人微软账号、证件和自拍 | GitHub 和 SignPath 都开两步验证，每次发布手动批准 | 证件、一张写着你名字的水电或电话账单、公开的项目网址 |
| 还不确定 | [内容要有版权方许可](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies#112-content-including-names-logos-original-and-third-party) | [不收非开源的组成部分](https://signpath.org/terms)，没写美术算不算。Electron 有五个 DLL 没签名，[也不能替它签](https://signpath.org/terms)，智能应用控制可能会拦 | 无 |

另外两种不用考虑：EV 证书每年 400 美元起，[2024 年起照样弹警告](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options)。微软的 Artifact Signing 每月 9.99 美元起，个人只开放美国和加拿大。

## 仓库里准备好的

打包时看环境变量，不用改代码。什么都不设就和以前一样，不签名。

| 变量 | 填什么 |
| --- | --- |
| `FL_SIGN_THUMBPRINT` | 证书指纹，40 位。USB 令牌和云端证书的软件都把证书放进 Windows 证书库，靠指纹找到它 |
| `WIN_CSC_LINK`、`WIN_CSC_KEY_PASSWORD` | `.pfx` 文件和密码，两种只能选一种 |

- 设了以后，主程序、卸载程序、安装包和 Electron 自带的五个没签名的 DLL 都会签上，带时间戳。有一个签不上，就不出安装包。
- `npm run verify:package` 会写明 signed 或 unsigned，并核对 DLL 除了签名没有别的变化。`BUILD-INFO.json` 的 `installerSigned` 跟着变。
- 微软商店的包里，自带的更新器不启动，攻略数据照样能单独更新。
- 代码在 [`scripts/signing.mjs`](../scripts/signing.mjs)。参数和配置有测试，**还没有在 Windows 上真的签过一次**。

更新清单的签名是另一回事，[照旧](RELEASE.md#windows-update-signing)。

买证书之前可以先用自己做的证书排练。别人的电脑不认它，打出来的文件不要发布。

```powershell
$cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=ForeverLens test' -CertStoreLocation Cert:\CurrentUser\My
$env:FOREVERLENS_PROFILE = 'full'
$env:FL_SIGN_THUMBPRINT = $cert.Thumbprint
npm.cmd run package
Get-AuthenticodeSignature release\ForeverLens-Setup-*.exe
Remove-Item $cert.PSPath
Remove-Item Env:FL_SIGN_THUMBPRINT
```

## 选定以后还要改什么

**微软商店**

1. 从 [storedeveloper.microsoft.com](https://storedeveloper.microsoft.com) 注册，保留 ForeverLens 这个名字，记下 Partner Center 给的包名称和发布者。
2. `package.mjs` 加 `appx` 目标，填 `identityName`、`publisher`、`publisherDisplayName`、`applicationId`。[四张图标](https://www.electron.build/docs/appx/)放进 `build/appx`。只能在 Windows 上打包。
3. 「关于」里的下载链接改成商店页，免得玩家又装一份。
4. 提交时写明三件事：[要先有《魔兽世界》](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies#102-security)、[隐私说明的网址](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies#105-personal-information)（日志里有角色名）、[复盘助手是生成式 AI](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies#1116-live-generative-ai-content)。
5. 先在真机上装一遍，看装插件、跟随日志、快捷键和托盘。商店的包[先读自己的文件夹，没有再读原来的](https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-behind-the-scenes)，旧设置和存档应该还在，要看一眼。

**SignPath**

1. README 和下载页加一节 Code signing policy：写上 “Free code signing provided by SignPath.io, certificate by SignPath Foundation.”、作者、批准人和隐私说明。
2. 仓库加密钥 `SIGNPATH_API_TOKEN`，[`provenance.yml`](../.github/workflows/provenance.yml) 用[它的动作](https://docs.signpath.io/trusted-build-systems/github)送签两次：先送主程序和卸载程序，用签好的文件做安装包，再送安装包。[它不会替安装包里面的文件签名](https://docs.signpath.io/artifact-configuration/reference)。同样用 Electron 的 [Sync-in](https://signpath.org/projects/sync-in/) 就[这样送](https://github.com/Sync-in/desktop/blob/main/.github/workflows/release.yml)，可以照着做。
3. **别送 Electron 的 DLL**。[条款](https://signpath.org/terms)只许签自己的源码做出来的文件，别的项目的只能原样放进安装包。违反了，他们可以立刻吊销证书。`npm run verify:package` 现在要求主程序签了名时 DLL 也签上，那时改成必须和 Electron 原来的一样。
4. 发布前在开着智能应用控制的电脑上[装一遍、每个功能走一遍](https://learn.microsoft.com/en-us/windows/apps/develop/smart-app-control/test-your-app-with-smart-app-control)，看那五个 DLL 会不会被拦。
5. 校验值和来源证明都要在签名之后再算。

**自己的证书**

1. 装好令牌或云端证书的软件，从证书的「详细信息」里复制指纹。
2. GitHub 的构建拿不到证书，所以在 Windows 发布机上打包：

```powershell
$env:FOREVERLENS_PROFILE = 'full'
$env:FL_SIGN_THUMBPRINT = '证书指纹'
npm.cmd run package
npm.cmd run release:full
npm.cmd run update:sign -- release/ForeverLens-<版本>-full
```

3. 发布的是这一套文件，GitHub 的来源证明不再管安装包。[发布清单](RELEASE.md#3-publish-the-reviewed-files)第 3 步和核对来源那一节跟着改。
