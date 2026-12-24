# Security & Privacy · 安全与隐私

The supported release line is 1.3.x for WoW Forever. We distribute a Windows x64 installer and an offline viewer. Apple silicon builds are local and unnotarized. There is no built-in auto-updater—the desktop app checks locally whether an installed addon’s TOC names a newer desktop version, with zero network requests. Check the [latest release](https://github.com/NickyLi37/ForeverLens-WoW/releases/latest) for fixes.

## Reporting a vulnerability privately

Use [Report a vulnerability](https://github.com/NickyLi37/ForeverLens-WoW/security/advisories/new) for security issues. If the private channel is unavailable, open an issue asking the maintainer for a private contact method without including details of the problem. Include the affected version, operating system and a minimal synthetic example in the private report. Never send combat logs, player identifiers, settings files or API keys. Revoke exposed keys with the provider immediately.

安全问题请通过 [GitHub 私密漏洞报告](https://github.com/NickyLi37/ForeverLens-WoW/security/advisories/new) 提交。若入口暂不可用，请只在 Issues 询问私下联系方式。私下报告时请附版本、环境、影响与合成样例，勿附真实战报、日志、角色标识或密钥。若密钥已泄露，请及时在服务商处撤销。

## What stays on your PC

| Data | How it is handled |
| --- | --- |
| Game files | The addon only asks the game client to toggle combat logging; WoW writes the log file itself. The desktop app reads logs in read-only mode. Installing the addon is an explicit action scoped strictly to a new or empty `_forever_\Interface\AddOns\ForeverLens` folder. Updating first moves the whole old folder to `_forever_\Interface\ForeverLens-<version>` and moves it back if a step fails. If that fails too, the app says where the old folder is. Neither touches `WTF`. |
| Preferences | Desktop settings (including your chosen log directory) live in the current Electron user profile. Addon settings are stored per character in WoW `SavedVariables`. Uninstalling the app leaves preferences, saved logs and original combat logs on the computer. |
| Local archive | Clicking **Save** stores every open log in a compressed IndexedDB archive with raw character names, IDs, events, coordinates, assignments, and review rulings. It is **unencrypted**. The settings list the saved logs with date, number of fights and size, and remove one or all of them. Nothing is stored without a click on Save. Quitting asks first when logs opened by hand or rulings are not saved. A log exported with names counts as saved. When the page fails twice in a row, it starts without the archive and offers to clear it. |
| Exports | HTML reports are exported without names by default. Each player gets one code such as Tank 1, and pet names, realms, character IDs, log file names and dates are left out. Events, positions, gear and fight lengths remain, so someone who was there may still recognize the raid. **With names** keeps the original identities even when names are hidden on screen. Neither version contains manual rulings. CSV files and copied reminders use the currently displayed names. Exported files and clipboard contents are under your control. |
| Finding the game | The desktop app checks the usual folders and the install paths in Battle.net's own list of installed games (`product.db`). It uses nothing else from that file and sends nothing from it anywhere. |
| Recent logs | The page is given the names, sizes and times of the six newest logs in the chosen folder. It can ask for one of these by name, never by path. |
| AI provider config | Optional. By default, the endpoint, model, and API key live in memory only. Choosing **Remember** encrypts `provider.dat` via Electron `safeStorage`. On Windows the key belongs to your current Windows account, which cannot isolate it from other programs running under the same account. On macOS the key is kept in your login keychain, and the system may ask for permission the first time and again after the app is rebuilt. Clear the config in the assistant panel before sharing a profile. |

## What can leave your PC

In the addon, clicking Send in an open boss guide sends one prepared line to your group, raid or instance chat. It contains no combat records or player names. Copy only selects the text locally.

The built-in demo, parser, replay, boss guides, drops, filters and local quick lookup work offline. The optional item cache reader accepts a selected DBCache.bin of up to 64 MiB. It checks the build and language and keeps additional names in memory. Do not share this file in reports. Opening an external guide or database reference, the release page or the problem list visits that site in your default browser. After you check the one-time permission box and click **Send to model**, the optional AI assistant sends the visible preview plus a fixed instruction to your configured Chat Completions endpoint, where provider billing, retention, and privacy policies apply. Non-loopback endpoints must use HTTPS and are reached through the proxy set in the system, which sees the name of the service. Loopback endpoints are reached directly (note that a local HTTP proxy could still forward requests elsewhere). Redirects are rejected, and no cookies are sent or kept.

Before sending, ForeverLens replaces known character names and unit GUIDs in the preview, though boss names, timestamps, spell names, numeric summaries, selected consumable notes, and your own typed text remain. Review the **actual preview** before sending. Rare encounters, custom questions, or crafted logs can still leak context. The permission checkbox is specific to this preview, provider, model and language. It resets after a send and is never saved. Treat untrusted files, links, and model outputs cautiously, and only run installers or standalone HTML reports from sources you trust.

常规复盘、图鉴与本地速查均无需联网；点击参考资料、发布页或反馈问题会通过浏览器打开外部网页。核对本次预览并确认已取得所需许可后，主动点击「发送给模型」，桌面端才会将预览内容和固定指令提交给所配模型服务商（按系统的代理设置连接），发送前请务必检查手写问题与实际预览。**隐藏姓名不会改动本机存档**。导出的 HTML 默认不含姓名，但参加过的人仍可能从时长、装备和事件认出是哪场；选「保留姓名」则原样写入。存档与 HTML 均未加密；CSV 与复制到剪贴板的提醒使用当前界面显示名，外发前请自行复核。

## Maintainer checklist

Keep renderer sandboxing and context isolation enabled, gate IPC calls by sender and frame, restrict navigation, and validate external URLs in the main process. Audit lockfile diffs, packaging inputs, Git history, and release artifacts before expanding access. See [release checks](docs/RELEASE.md) and [Testing](TESTING.md).
