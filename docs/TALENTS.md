# Talent builds · 推荐天赋

Open **Talent builds** on desktop or use `/fl talents` in game. Pick a class, spec and mode to see all three trees at level 60. A counter such as **2/5** means the build spends two of the five possible ranks there. Grey nodes receive no points. Hover a talent for its effect, prerequisites and where it fits in the build. The arrows move through groups of consecutive points. The guide does not spend points on your character.

## How to read the table

The numbers follow the three trees from left to right. For example, Marksmanship PvE puts **7** points into Beast Mastery, **39** into Marksmanship and **5** into Survival. Each spec links to the WoW Forever guide used to select the two builds. Some guides include PvP in a page with `pve` in its URL. The links open Wowhead only when selected.

| Class | Spec and source | PvE | PvP |
| --- | --- | --- | --- |
| Mage | [Arcane](https://www.wowhead.com/forever/guide/classes/mage/arcane/talent-builds-pve-dps) | 32/16/3 | 32/19/0 |
| Mage | [Fire](https://www.wowhead.com/forever/guide/classes/mage/fire/talent-builds-pve-dps) | 16/32/3 | 21/28/2 |
| Mage | [Frost](https://www.wowhead.com/forever/guide/classes/mage/frost/talent-builds-pve-dps) | 18/0/33 | 17/0/34 |
| Druid | [Balance](https://www.wowhead.com/forever/guide/classes/druid/balance/talent-builds-pve-dps) | 35/0/16 | 33/0/18 |
| Druid | [Feral (cat)](https://www.wowhead.com/forever/guide/classes/druid/feral/talent-builds-pve-dps) | 9/32/10 | 0/35/16 |
| Druid | [Feral (bear)](https://www.wowhead.com/forever/guide/classes/druid/feral/talent-builds-pve-tank) | 9/32/10 | 16/11/24 |
| Druid | [Restoration](https://www.wowhead.com/forever/guide/classes/druid/restoration/talent-builds-pve-healer) | 13/0/38 | 16/11/24 |
| Hunter | [Beast Mastery](https://www.wowhead.com/forever/guide/classes/hunter/beast-mastery/talent-builds-pve-dps) | 31/20/0 | 31/16/4 |
| Hunter | [Marksmanship](https://www.wowhead.com/forever/guide/classes/hunter/marksmanship/talent-builds-pve-dps) | 7/39/5 | 0/40/11 |
| Hunter | [Survival](https://www.wowhead.com/forever/guide/classes/hunter/survival/talent-builds-pve-dps) | 16/10/25 | 22/0/29 |
| Paladin | [Holy](https://www.wowhead.com/forever/guide/classes/paladin/holy/talent-builds-pve-healer) | 31/7/13 | 32/7/12 |
| Paladin | [Protection](https://www.wowhead.com/forever/guide/classes/paladin/protection/talent-builds-pve-tank) | 0/35/16 | 23/28/0 |
| Paladin | [Retribution](https://www.wowhead.com/forever/guide/classes/paladin/retribution/talent-builds-pve-dps) | 12/8/31 | 12/8/31 |
| Priest | [Discipline](https://www.wowhead.com/forever/guide/classes/priest/discipline/talent-builds-pve-healer) | 31/20/0 | 29/17/5 |
| Priest | [Holy](https://www.wowhead.com/forever/guide/classes/priest/holy/talent-builds-pve-healer) | 20/31/0 | 34/17/0 |
| Priest | [Shadow](https://www.wowhead.com/forever/guide/classes/priest/shadow/talent-builds-pve-dps) | 14/3/34 | 16/3/32 |
| Rogue | [Assassination](https://www.wowhead.com/forever/guide/classes/rogue/assassination/talent-builds-pve-dps) | 31/19/1 | 31/8/12 |
| Rogue | [Combat](https://www.wowhead.com/forever/guide/classes/rogue/combat/talent-builds-pve-dps) | 16/35/0 | 16/14/21 |
| Rogue | [Subtlety](https://www.wowhead.com/forever/guide/classes/rogue/subtlety/talent-builds-pve-dps) | 12/8/31 | 16/14/21 |
| Shaman | [Elemental](https://www.wowhead.com/forever/guide/classes/shaman/elemental/talent-builds-pve-dps) | 31/4/16 | 33/18/0 |
| Shaman | [Enhancement](https://www.wowhead.com/forever/guide/classes/shaman/enhancement/talent-builds-pve-dps) | 17/33/1 | 18/26/7 |
| Shaman | [Restoration](https://www.wowhead.com/forever/guide/classes/shaman/restoration/talent-builds-pve-healer) | 0/10/41 | 0/17/34 |
| Warlock | [Affliction](https://www.wowhead.com/forever/guide/classes/warlock/affliction/talent-builds-pve-dps) | 35/11/5 | 31/7/13 |
| Warlock | [Demonology](https://www.wowhead.com/forever/guide/classes/warlock/demonology/talent-builds-pve-dps) | 2/31/18 | 20/31/0 |
| Warlock | [Destruction](https://www.wowhead.com/forever/guide/classes/warlock/destruction/talent-builds-pve-dps) | 14/4/33 | 0/21/30 |
| Warrior | [Arms](https://www.wowhead.com/forever/guide/classes/warrior/arms/talent-builds-pve-dps) | 32/18/1 | 35/16/0 |
| Warrior | [Fury](https://www.wowhead.com/forever/guide/classes/warrior/fury/talent-builds-pve-dps) | 17/34/0 | 17/34/0 |
| Warrior | [Protection](https://www.wowhead.com/forever/guide/classes/warrior/protection/talent-builds-pve-tank) | 4/15/32 | 0/19/32 |

## Selection and checks

These are level 60 examples for WoW Forever 1.60.1, reviewed on 24 December 2026. Group composition, gear and individual matchups can change the right choice. The [rank strings](../src/gear/plans.json) specify the end result. ForeverLens [orders the steps](../src/plans.ts), starting with the selected branch and checking each unlock. This is one valid route for spending your points. It is not a leveling guide.

- Balance uses the complete area damage build with threat reduction. Survival uses the melee build. Restoration shaman uses the raid healing totem option.
- Protection warrior PvP had five points in Iron Will in the linked calculator. The Forever tree caps it at three. The other two go into Improved Bloodrage on the same tier. The resulting build remains 0/19/32.
- Both Combat and Subtlety recommend the same 16/14/21 PvP hybrid. Holy priest PvP spends more in Discipline, and the bear PvP example uses all three trees.

The desktop, offline page and addon use the same [tree data](../src/gear/talents.json). [Tests](../tests/plans.test.mjs) cover all 467 talents, 72 prerequisite links and every point in each of the 56 builds. Rank text gives base effects. Character stats can change values in the game.

## 中文说明

在插件里输入 `/fl talents`，或在桌面端打开「推荐天赋」。选好职业、专精和 PvE 或 PvP 后，三棵树会列出每个天赋的推荐等级。比如 2/5 表示最多能点 5 级，这套方案投 2 点。鼠标悬停能看效果和前置要求，底部箭头可以逐步查看加点顺序。插件不会替你加点。

上表依照游戏里三系从左到右的顺序统计，点专精名可看对应的 Wowhead《无限》攻略。方案按 60 级整理，顺序由工具按解锁条件排出。防战 PvP 的「钢铁意志」只能点 3 级，原链接多出的两点改投同层的「强化血性狂暴」。战斗和敏锐在 PvP 下共用一套混合点法。野性分猫和熊两栏。
