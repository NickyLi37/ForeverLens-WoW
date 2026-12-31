# BiS 配装 · Best in Slot

面向《魔兽世界：无限》正式服第一阶段，覆盖 9 个职业、27 棵天赋树（野性拆为猫、熊两套），共 28 套团本毕业目标，另附生存猎、戒律牧两套团本前参考（计入阵营差异共 252 件装备）。清单适合规划打本和兑换优先级；实际单件收益仍会受命中、武器技能、战斗时长、团队配置及已有套装件数影响。

## 看配装与试穿

- **桌面端与离线网页**：打开「BiS 配装」选好职业、专精和阵营，防具饰品排在左右两列，武器在下方。悬停或用 Tab 聚焦看属性（Esc 关闭），点中部位后在模型下方看获取途径，带箭头的来源可直接跳去掉落图鉴。从战报里的成员装备点进来，还能对照开战时身上已穿了几件。
- **跨专精反查装备**：切到「列表」视图，搜中英文物品名、首领名、物品 ID 或凭证 ID（比如搜 `279028`），就能直接看哪些专精用得到。
- **游戏内插件**：敲 `/fl bis`（旧命令 `/fl gear` 也会跳到这里）查毕业推荐与获取路线，有对应首领掉落的可一键进图鉴；敲 `/fl talents` 可看同专精的 PvE / PvP 推荐天赋。
- **桌面 3D 试衣间**：在装备栏中央直接拖动旋转、滚轮对准部位缩放、双击或右键复位（也可按 Tab 聚焦后用方向键和 `Home` 控制）；左下角切换 9 种族 × 2 体型，右上角放大。近战与远程武器共用握持展示，点武器栏或弓箭按钮即可切换。桌面采用[离线展示模型](FITTING.md)，不读取个人捏脸。
- **游戏内试穿**：脱战后打开 BiS 会自动给你当前角色试穿整套，切专精、阵营或阶段都会跟着换装，不会改动身上真实装备。支持拖动旋转、滚轮缩放、右键复位，以及「普通待机」「战斗待机」切换；进战斗或模型暂不可用时自动显示职业立绘。

![射击猎配装与凭证来源](screenshots/best-zh.png)

## 装备来源和选择
- **获取**按实际掉落物追踪。比如 `280897` 的首领给的是 `279028`，后续需要交任务。百分比只对应掉落或凭证本身。[掉率说明](LOOT.md#掉落几率--drop-chances)中列出样本和例外。未标概率的制作、声望、货币、任务、稀有或世界掉落等按文字指引获取。
- **选择依据**为下列对应专精攻略及游戏数据。每个部位选一个目标，取舍和短评由项目整理。生存猎和戒律牧在核对时的 Wowhead 推荐分别偏团本前和初步方案，因此分栏保留，并用各自的补充来源交叉核对第一阶段目标。2026 年 12 月 31 日又逐件核对了来源页面有更新的 17 套：只有可读取的攻略也支持、客户端里也有的装备才换。武器、狂怒、防护战和防骑各换 3 件，生存猎按它的补充来源换 6 件，其余 12 套没有换。还要人工对照的页面和部位由 `npm run data:check` 列出。阵营替代不能跨阵营混穿。插件打开时停在你点数最多的那棵天赋。野性按队伍分配的职责，或你在攻略里上次选的职责打开：坦克是熊，其余是猫，也可以手动换。桌面端默认打开猫。

## Guides by specialization

Open **Best in Slot** on desktop or type `/fl bis` in game, then pick a class, spec, and faction. Select any slot to trace its boss drop, token exchange, craft, or quest, and hover or focus an item for stats. Desktop also lets you search across every spec, swap display models, and compare against what a player wore on pull. In game, the fitting room dresses your own character outside combat—drag to rotate, scroll to zoom, right-click to reset, and switch between Idle and Combat stances without touching your real gear. Type `/fl talents` for matching PvE and PvP builds.

| 职业 | 专精 · Wowhead Forever | Guide revision | Additional P1 check |
| --- | --- | --- | --- |
| 法师 | [奥术 · Arcane](https://www.wowhead.com/forever/guide/classes/mage/arcane/bis-gear) | 2026-12-18 | — |
| 法师 | [火焰 · Fire](https://www.wowhead.com/forever/guide/classes/mage/fire/bis-gear) | 2026-12-19 | — |
| 法师 | [冰霜 · Frost](https://www.wowhead.com/forever/guide/classes/mage/frost/bis-gear) | 2026-12-19 | — |
| 德鲁伊 | [平衡 · Balance](https://www.wowhead.com/forever/guide/classes/druid/balance/bis-gear) | 2026-12-17 | — |
| 德鲁伊 | [野性（猫） · Feral Cat](https://www.wowhead.com/forever/guide/classes/druid/feral/bis-gear-dps) | 2026-12-18 | — |
| 德鲁伊 | [野性（熊） · Feral Bear](https://www.wowhead.com/forever/guide/classes/druid/feral/bis-gear-tank) | 2026-12-23 | — |
| 德鲁伊 | [恢复 · Restoration](https://www.wowhead.com/forever/guide/classes/druid/restoration/bis-gear) | 2026-12-22 | — |
| 猎人 | [野兽控制 · Beast Mastery](https://www.wowhead.com/forever/guide/classes/hunter/beast-mastery/bis-gear) | 2026-12-22 | — |
| 猎人 | [射击 · Marksmanship](https://www.wowhead.com/forever/guide/classes/hunter/marksmanship/bis-gear) | 2026-12-20 | — |
| 猎人 | [生存 · Survival](https://www.wowhead.com/forever/guide/classes/hunter/survival/bis-gear) | 2026-12-18 | [BisBeard](https://forever.bisbeard.com/guides/survival-hunter-phase-1-bis) 2026-12-31 |
| 圣骑士 | [神圣 · Holy](https://www.wowhead.com/forever/guide/classes/paladin/holy/bis-gear) | 2026-12-21 | — |
| 圣骑士 | [防护 · Protection](https://www.wowhead.com/forever/guide/classes/paladin/protection/bis-gear) | 2026-12-19 | [Method](https://www.method.gg/wow-forever/class-guides/protection-paladin/bis-gear-and-stats) 2026-12-19 |
| 圣骑士 | [惩戒 · Retribution](https://www.wowhead.com/forever/guide/classes/paladin/retribution/bis-gear) | 2026-12-21 | — |
| 牧师 | [戒律 · Discipline](https://www.wowhead.com/forever/guide/classes/priest/discipline/bis-gear) | 2026-12-20 | [Method](https://www.method.gg/wow-forever/class-guides/discipline-priest/bis-gear-and-stats) |
| 牧师 | [神圣 · Holy](https://www.wowhead.com/forever/guide/classes/priest/holy/bis-gear) | 2026-12-16 | — |
| 牧师 | [暗影 · Shadow](https://www.wowhead.com/forever/guide/classes/priest/shadow/bis-gear) | 2026-12-17 | — |
| 潜行者 | [刺杀 · Assassination](https://www.wowhead.com/forever/guide/classes/rogue/assassination/bis-gear) | 2026-12-20 | — |
| 潜行者 | [战斗 · Combat](https://www.wowhead.com/forever/guide/classes/rogue/combat/bis-gear) | 2026-12-20 | — |
| 潜行者 | [敏锐 · Subtlety](https://www.wowhead.com/forever/guide/classes/rogue/subtlety/bis-gear) | 2026-12-20 | — |
| 萨满祭司 | [元素 · Elemental](https://www.wowhead.com/forever/guide/classes/shaman/elemental/bis-gear) | 2026-12-22 | — |
| 萨满祭司 | [增强 · Enhancement](https://www.wowhead.com/forever/guide/classes/shaman/enhancement/bis-gear) | 2026-12-16 | — |
| 萨满祭司 | [恢复 · Restoration](https://www.wowhead.com/forever/guide/classes/shaman/restoration/bis-gear) | 2026-12-21 | — |
| 术士 | [痛苦 · Affliction](https://www.wowhead.com/forever/guide/classes/warlock/affliction/bis-gear) | 2026-12-22 | — |
| 术士 | [恶魔学识 · Demonology](https://www.wowhead.com/forever/guide/classes/warlock/demonology/bis-gear) | 2026-12-22 | — |
| 术士 | [毁灭 · Destruction](https://www.wowhead.com/forever/guide/classes/warlock/destruction/bis-gear) | 2026-12-22 | — |
| 战士 | [武器 · Arms](https://www.wowhead.com/forever/guide/classes/warrior/arms/bis-gear) | 2026-12-18 | [Method](https://www.method.gg/wow-forever/class-guides/arms-warrior/bis-gear-and-stats) 2026-12-26 |
| 战士 | [狂怒 · Fury](https://www.wowhead.com/forever/guide/classes/warrior/fury/bis-gear) | 2026-12-16 | [Method](https://www.method.gg/wow-forever/class-guides/fury-warrior/bis-gear-and-stats) 2026-12-26 |
| 战士 | [防护 · Protection](https://www.wowhead.com/forever/guide/classes/warrior/protection/bis-gear) | 2026-12-20 | [Method](https://www.method.gg/wow-forever/class-guides/protection-warrior/bis-gear-and-stats) 2026-12-26 |

## Checks and updates

- [Phase 1 recommendations](../src/gear/best.json) store item IDs, original short notes, guide links and revision dates. A zero off-hand represents a two-handed weapon. Check the final item, actual loot, faction and slot separately. [Tier quests and destinations](https://www.method.gg/wow-forever/all-wow-forever-tier-one-raid-sets-sources-and-quests), [dungeon set upgrades](https://www.wowhead.com/forever/guide/tier-05-dungeon-set-2-quest-locations-rewards) and [currency rewards](https://www.method.gg/wow-forever/tarnished-undermine-reals-in-wow-forever-how-to-farm-them-and-all-items) supplement the class guides.
- Live changes checked against the [Chinese hotfixes](https://wow.blizzard.cn/news/24315281/index.html) and [Blizzard forum updates](https://us.forums.blizzard.com/en/wow/t/2403040). The Cache of the Wardens depends on participation. Shared quest credit does not supply a per-player equipment drop rate. Keep [1.60.2 PTR changes](https://us.forums.blizzard.com/en/wow/c/in-development/wow-forever-patch-1602-ptr/355) separate until live.
- [Source dates](../scripts/gear-sources.json) hold the last date seen on each guide page and the readable guides a list was compared with. `npm run data:check` names the lists that are older than their page or than a class hotfix, oldest first, with the slots to compare. Wowhead does not allow scripts, so a person opens those pages. A slot changes only when a readable guide supports the item and the client has it for that slot and class. Two readable guides that agree outweigh the older page. A difference below half a percent in a simulation is no reason to change.
- Run `node addon-catalog.mjs --write` after changing a list or route, then `npm test`, `npm run test:addon` and `npm run test:addon:layout`. [Data checks](../tests/best.test.mjs) validate both factions, slots, item details and acquisition routes. The addon embeds estimates under the same terms as the [loot data](LOOT.md). No web request is needed to display the recommendations.
