# Enemy portraits · 首领和小怪头像

The fight list and boss journal use 3D portraits by default. Choose **2D** in settings for still images. The addon and desktop keep their own preferences. A picture identifies the enemy shown on the row. It does not decide whether the fight counts as a boss kill, wipe or trash pack.

## How the match works

1. Use the encounter ID for a known boss. For a council or a group, the journal may show one representative boss. The same match applies to a wipe.
2. For a named pack, match the title to an enemy in that pull. Read the creature ID from the session or a Creature or Vehicle GUID. Ignore player and pet GUIDs. A name such as “Blackhand Elite (2)” can refer to the second pull.
3. For an unnamed pack, add up the damage taken by each NPC type across spawns. Use the leading type when the result is clear. A tie without a matching name stays unresolved. An unknown boss never gets the portrait of its highest-damage add just because that add took more damage.
4. If the game withholds identifiers, use a unique known name or a texture the client supplied. For a new encounter ID, require evidence from that pull before borrowing a known creature's face.

**In game**, [Meter.lua](../addon/ForeverLens/Meter.lua) reads an available [post-combat session](https://wowaddons.gg/forever-api/C_DamageMeter). It can use Enemy Damage Taken even if nobody died, then try an attacker from a death recap. It never consults the player's current target. [Widgets.lua](../addon/ForeverLens/Widgets.lua) can request a creature from the client by ID even when it has no directory entry. In combat, restricted or missing data stays unavailable. The addon can keep showing an icon until it is safe to load the model.

**On desktop**, the [resolver](../src/enemies.ts) reads only the selected fight. The [directory](../src/gear/units.json) maps 10,159 NPC IDs to display IDs. A display can be shared by several creatures. The offline build includes 556 visual variants covering 1,025 of those IDs. It makes no network requests for missing models. Hidden triggers and effects may have only a symbol. The viewer pauses offscreen portraits and respects reduced motion.

**Fallbacks** include an encounter portrait, a matching still from the model, a client icon, or the creature's associated ability or family. A family icon indicates the kind of creature, not a unique likeness. The generic encounter icon is the last resort. In version 1.3.1, 263 of 267 journal entries have an offline model. Four Barrow Deeps entries (NPCs 259905, 259911, 259912 and 259913) keep their journal icons until a display ID can be confirmed.

See [tests](../tests/portraits.test.mjs), [asset credits](../licenses/ASSETS.md) and the [build steps](FITTING.md#updating-the-artwork). To report a mismatch, include the zone, enemy name, client language, encounter or NPC number if available, and whether it was a kill, wipe or pack. Please leave player names and full logs out of public issues.

## 中文说明

战斗列表和首领图鉴默认显示 3D 头像。桌面端和插件都能在设置里改成 2D。头像只用来认怪，战斗结果仍以原始记录为准。

首领战先看遭遇编号，团灭也能匹配。小怪优先找本场和标题同名的目标。混合怪群没有明确标题时，把同一编号的怪物受到的伤害加起来。并列又分不清时，不随便挑一只。首领战也不会因为某个小怪挨打最多就显示小怪。

游戏里脱战后读这一场的敌方承伤，必要时参考死亡摘要。拿到新怪编号后，插件还会向游戏客户端查询。桌面端离线运行，未收录的模型会依次尝试对应头像、技能或生物类别图标。深穴有四场暂时保留原图标，分别为萨亚德的折磨、德利纳尔·歌木、索尼娅·暗影之谷和翁布里诺斯。
