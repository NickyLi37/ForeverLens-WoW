# 设计稿

**English** · 25 boards show the pages that version 1.5.1 redesigned, at their real size: 15 of the addon, 9 of the desktop app and one sheet with type, colours, controls and words. A board is a small Node module that returns HTML. It can be changed and drawn again from a clean checkout, without a network. The rules behind the boards are in [docs/DESIGN.md](../docs/DESIGN.md) (Chinese). Where a board and the product disagree, the product is right. People, fights and numbers are invented. The game art in the pictures belongs to Blizzard Entertainment and is not covered by the MIT license, see [ASSETS.md](../licenses/ASSETS.md).

1.5.1 重做的页面都在这里，按实际尺寸画，深色主题。规则和数值见[设计规范](../docs/DESIGN.md)。画板和产品不一致时以产品为准。

1.6.0 和 1.7.0 的新页面没有画板，直接看程序画出来的图：[插件首页](../docs/screenshots/addon-home-zh.png)、[整页设置](../docs/screenshots/addon-settings-zh.png)、[插件荒野之灵](../docs/screenshots/addon-spirits-zh.png)、[未击杀的概览](../docs/screenshots/addon-zh.png)、[桌面端凝视明细](../docs/screenshots/spirits-zh.png)、[今日总结](../docs/screenshots/night-zh.png)、[战斗总览](../docs/screenshots/overview-zh.png)和[机制复盘](../docs/screenshots/review-zh.png)。下方画板保留设计当时的样子，之后改了什么写在状态一列。

## 全部画板

点图看原图。状态一列写的是和产品差在哪里。

| 画面 | 画板 | 代码 | 状态 |
|---|---|---|---|
| [<img src="shots/a0-start.webp" width="240" alt="插件的使用介绍">](shots/a0-start.webp) | `a0-start`<br>使用介绍，第一次打开时出现 | [Intro.lua](../addon/ForeverLens/Intro.lua)<br>[Glance.lua](../addon/ForeverLens/Glance.lua)<br>[Copy.lua](../addon/ForeverLens/Copy.lua) | 已实现 |
| [<img src="shots/a0-start-again.webp" width="240" alt="没有战斗记录的首页">](shots/a0-start-again.webp) | `a0-start-again`<br>首页，还没有战斗记录 | [Start.lua](../addon/ForeverLens/Start.lua)<br>[Copy.lua](../addon/ForeverLens/Copy.lua) | 已实现 |
| [<img src="shots/a0-start-zone.webp" width="240" alt="进本后、开打前的首页">](shots/a0-start-zone.webp) | `a0-start-zone`<br>首页，进本后、开打前 | [Start.lua](../addon/ForeverLens/Start.lua)<br>[Pulls.lua](../addon/ForeverLens/Pulls.lua) | 已实现 |
| [<img src="shots/a0-start-states.webp" width="240" alt="首页的十二种状态">](shots/a0-start-states.webp) | `a0-start-states`<br>首页的十二种状态 | [Start.lua](../addon/ForeverLens/Start.lua)<br>[Meter.lua](../addon/ForeverLens/Meter.lua) | 已实现。<br>产品里每种状态都是整页 |
| [<img src="shots/a1-overview.webp" width="240" alt="未击杀的概览">](shots/a1-overview.webp) | `a1-overview`<br>战报概览，未击杀 | [Overview.lua](../addon/ForeverLens/Overview.lua)<br>[Header.lua](../addon/ForeverLens/Header.lua)<br>[Parts.lua](../addon/ForeverLens/Parts.lua)<br>[Review.lua](../addon/ForeverLens/Review.lua) | 已实现。<br>1.7.0 多了「我这一场」，<br>排行去掉了「总量」一列 |
| [<img src="shots/a1-overview-kill.webp" width="240" alt="击杀的概览">](shots/a1-overview-kill.webp) | `a1-overview-kill`<br>战报概览，击杀 | [Overview.lua](../addon/ForeverLens/Overview.lua)<br>[Header.lua](../addon/ForeverLens/Header.lua)<br>[Parts.lua](../addon/ForeverLens/Parts.lua) | 已实现 |
| [<img src="shots/a2-glance-wipe.webp" width="150" alt="未击杀的速览卡">](shots/a2-glance-wipe.webp) | `a2-glance-wipe`<br>战后速览卡，未击杀 | [Glance.lua](../addon/ForeverLens/Glance.lua) | 已实现。<br>1.7.0 多了「我这一场」 |
| [<img src="shots/a2-glance-kill.webp" width="150" alt="击杀的速览卡">](shots/a2-glance-kill.webp) | `a2-glance-kill`<br>战后速览卡，击杀 | [Glance.lua](../addon/ForeverLens/Glance.lua) | 已实现 |
| [<img src="shots/a3-tonight.webp" width="240" alt="插件的战斗列表">](shots/a3-tonight.webp) | `a3-tonight`<br>战斗列表，今晚的每次尝试 | [Evening.lua](../addon/ForeverLens/Evening.lua)<br>[Pulls.lua](../addon/ForeverLens/Pulls.lua) | 已实现 |
| [<img src="shots/a4-mana-live.webp" width="240" alt="能读到蓝量的我的回蓝">](shots/a4-mana-live.webp) | `a4-mana-live`<br>我的回蓝，能读到蓝量 | [MyMana.lua](../addon/ForeverLens/MyMana.lua)<br>[PersonalMana.lua](../addon/ForeverLens/PersonalMana.lua) | 已实现 |
| [<img src="shots/a5-mana-locked.webp" width="240" alt="蓝条被隐藏的我的回蓝">](shots/a5-mana-locked.webp) | `a5-mana-locked`<br>我的回蓝，蓝条被隐藏 | [MyMana.lua](../addon/ForeverLens/MyMana.lua)<br>[PersonalMana.lua](../addon/ForeverLens/PersonalMana.lua) | 已实现 |
| [<img src="shots/a6-deaths.webp" width="240" alt="插件的阵亡经过">](shots/a6-deaths.webp) | `a6-deaths`<br>阵亡经过 | [Deaths.lua](../addon/ForeverLens/Deaths.lua)<br>[Parts.lua](../addon/ForeverLens/Parts.lua)<br>[Share.lua](../addon/ForeverLens/Share.lua) | 已实现 |
| [<img src="shots/a7-settings.webp" width="240" alt="插件的设置">](shots/a7-settings.webp) | `a7-settings`<br>设置，盖在战报上面 | [Menus.lua](../addon/ForeverLens/Menus.lua) | 1.6.0 改成了整页 |
| [<img src="shots/a7-linkbox.webp" width="240" alt="日志与桌面端">](shots/a7-linkbox.webp) | `a7-linkbox`<br>日志与桌面端，网址已选中 | [Copy.lua](../addon/ForeverLens/Copy.lua)<br>[Links.lua](../addon/ForeverLens/Links.lua) | 已实现 |
| [<img src="shots/a7-linkbox-mac.webp" width="240" alt="Mac 上的日志与桌面端">](shots/a7-linkbox-mac.webp) | `a7-linkbox-mac`<br>同一个弹层，Mac 客户端 | [Copy.lua](../addon/ForeverLens/Copy.lua)<br>[Links.lua](../addon/ForeverLens/Links.lua) | 已实现 |
| [<img src="shots/d1-night.webp" width="240" alt="今日总结">](shots/d1-night.webp) | `d1-night`<br>今日总结，展开了成员 | [Night.tsx](../src/Night.tsx)<br>[NightLane.tsx](../src/NightLane.tsx)<br>[NightMark.tsx](../src/NightMark.tsx)<br>[NightMembers.tsx](../src/NightMembers.tsx)<br>[night.css](../src/night.css) | 已实现。<br>这一晚是编的，演示里没有<br>推定、未结束和无记录。<br>1.7.0 多了逐次表、小怪、<br>无自救次数和导出图片 |
| [<img src="shots/d2-mana.webp" width="240" alt="桌面端的回蓝">](shots/d2-mana.webp) | `d2-mana`<br>回蓝，选中一名成员 | [Resources.tsx](../src/Resources.tsx)<br>[ManaTeam.tsx](../src/ManaTeam.tsx)<br>[MemberMana.tsx](../src/MemberMana.tsx)<br>[ManaCurve.tsx](../src/ManaCurve.tsx)<br>[resources.css](../src/resources.css) | 已实现。<br>展开了药水，刚点过复制 |
| [<img src="shots/d3-brief-wipe.webp" width="200" alt="速览窗口的团灭经过">](shots/d3-brief-wipe.webp) | `d3-brief-wipe`<br>战后速览窗口，团灭经过 | [Brief.tsx](../src/Brief.tsx)<br>[brief.ts](../src/brief.ts)<br>[brief.css](../src/brief.css) | 已实现 |
| [<img src="shots/d3-brief-team.webp" width="200" alt="速览窗口的团队统计">](shots/d3-brief-team.webp) | `d3-brief-team`<br>战后速览窗口，团队统计 | [Brief.tsx](../src/Brief.tsx)<br>[brief.css](../src/brief.css) | 已实现 |
| [<img src="shots/d3-brief-mana.webp" width="200" alt="速览窗口的回蓝">](shots/d3-brief-mana.webp) | `d3-brief-mana`<br>战后速览窗口，回蓝 | [Brief.tsx](../src/Brief.tsx)<br>[brief.css](../src/brief.css) | 已实现 |
| [<img src="shots/d4-battle.webp" width="240" alt="战斗总览">](shots/d4-battle.webp) | `d4-battle`<br>战斗总览，伤害输出 | [FightHead.tsx](../src/FightHead.tsx)<br>[InstanceBook.tsx](../src/InstanceBook.tsx)<br>[Raid.tsx](../src/Raid.tsx)<br>[raid.css](../src/raid.css)<br>[directory.css](../src/directory.css) | 已实现。<br>1.7.0 未击杀时先写结论，<br>统计能按阶段看 |
| [<img src="shots/d5-casts.webp" width="240" alt="施法时间线">](shots/d5-casts.webp) | `d5-casts`<br>施法时间线，选中一次施法 | [CastTimeline.tsx](../src/CastTimeline.tsx)<br>[CastLanes.tsx](../src/CastLanes.tsx)<br>[CastList.tsx](../src/CastList.tsx)<br>[castTimeline.css](../src/castTimeline.css) | 已实现 |
| [<img src="shots/d5-gaps.webp" width="240" alt="断疗排查">](shots/d5-gaps.webp) | `d5-gaps`<br>断疗排查，选中一段 | [HealingCheck.tsx](../src/HealingCheck.tsx)<br>[healingGaps.ts](../src/healingGaps.ts)<br>[healingCheck.css](../src/healingCheck.css) | 已实现 |
| [<img src="shots/d5-gaps-states.webp" width="240" alt="断疗排查的另外三种情况">](shots/d5-gaps-states.webp) | `d5-gaps-states`<br>断疗排查的另外三种情况 | [HealingCheck.tsx](../src/HealingCheck.tsx) | 已实现。<br>产品里各占一页 |
| [<img src="shots/s1-spec.webp" width="240" alt="规范总表">](shots/s1-spec.webp) | `s1-spec`<br>规范总表 | [tokens.css](../src/tokens.css)<br>[Theme.lua](../addon/ForeverLens/Theme.lua)<br>[Widgets.lua](../addon/ForeverLens/Widgets.lua) | 没有对应的页面 |

所有画板共同的出入：

- 首领头像画的是 2D 图标。产品默认是会动的模型，设置里能换成 2D。
- 桌面端侧栏的最近战斗固定画四场。产品按窗口高度显示。
- 桌面端各画板的切换、筛选、选中的一行和链接还是 1.7.0 以前的样子，也没有「记录者」标签。现在的样子以[设计规范](../docs/DESIGN.md)和产品为准。
- 只有简体中文和深色主题。浅色和其他语言要在产品里看。

没有画板的页面用同样的组件，改动时照[设计规范](../docs/DESIGN.md)。插件有各项排行、六人及以下的概览（[Party.lua](../addon/ForeverLens/Party.lua)）、攻略、掉落、配装和天赋，桌面端有主页、站位回放、机制复盘、数据分析、首领图鉴和总览的其他页签。

## 重新画

需要 Node 22.18 以上和一个 Chromium 内核的浏览器，不需要网络，也不用先构建产品。

```bash
npm ci
node design/build.mjs              # 全部
node design/build.mjs a1 d5-gaps   # 编号以这些开头的
```

默认用 Microsoft Edge，其他浏览器写在 `FL_BROWSER` 里（例子见[测试说明](../TESTING.md)）。图写进 `design/shots/`。网页留在 `test-results/design/`，不提交，可以用浏览器打开量尺寸。

少了图片，或者内容放不进画板，画图会停下来报错。一张图超过 250 KB 时，从 2 倍改存 1.5 倍。

同一台电脑上重画，没有改过的画板得到同样的文件。文字用的是系统字体，仓库里的图在 Mac 上画。换了电脑或浏览器版本会有细小的差别，只提交改过的图。

## 修改和新增

| 文件 | 内容 |
|---|---|
| `boards/*.mjs` | 画板，一个文件是一个页面的几张 |
| `kit.mjs` | 两端共用：颜色、图片、图标、文字、按钮、表格 |
| `addon-kit.mjs` `addon-data.mjs` | 插件的窗口和部件 · 示例战斗 |
| `desk-kit.mjs` | 桌面端的框架、场次条、卡片和示例团队 |
| `lane-kit.mjs` `mana-kit.mjs` `link-kit.mjs` | 施法和断疗的时间轴 · 蓝量曲线 · 日志与桌面端的弹层 |
| `index.mjs` `build.mjs` | 画板清单 · 画图 |

1. 先在[设计规范](../docs/DESIGN.md)里找现成的颜色、尺寸、组件和用词。
2. 改 `boards/` 里的文件，或者新建一个。文件名和编号的第一个字母是 `a`（插件）、`d`（桌面端）或 `s`（规范）。每个文件导出一个数组：

   ```js
   import { addonWindow, pageHead } from '../addon-kit.mjs'

   const page = () => addonWindow('战报', [pageHead('战报', '一句说明')])
   export default [{ id: 'a8-example', title: '插件 · 示例', w: 904, h: 568, body: page }]
   ```

   整页很长时不写 `h`，高度随内容。
3. 颜色用 `C` 里的名字，它们读自 `src/tokens.css`。图片用 `art/` 里已有的文件，在 `kit.mjs` 的 `PICTURES` 里取一个短名字。
4. 画出来，在 100% 下看一遍原图。
5. 在上面的表里加一行。
6. 运行 `node --test tests/design.test.mjs`。提交前的 `npm run preflight` 会检查图片的格式和大小。

产品改了而画板没有跟上时，在「状态」里写明差在哪里。

## 数据和版权

插件的画板用插件自带的示例战斗（`/fl demo`，[Sample.lua](../addon/ForeverLens/Sample.lua)），桌面端用自带的演示日志（[demo.mjs](../demo.mjs)）。今日总结的那一晚和战斗列表里的其他首领是照着界面需要编的。人名、伤害和时间都是虚构的，不要放进真实战报或游戏截图。

代码按 [MIT](../LICENSE) 授权。图里的游戏图标、头像和场景归暴雪娱乐所有，不在 MIT 范围内，来源见[美术与数据来源](../licenses/ASSETS.md)。
