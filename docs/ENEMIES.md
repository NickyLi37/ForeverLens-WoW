# Enemy portraits · 首领和小怪头像

The fight list and boss journal use 3D portraits by default. Choose **2D** in settings for still images. The addon and desktop keep their own preferences. A picture identifies the enemy shown on the row. It does not decide whether the fight counts as a boss kill, wipe or trash pack.

Click the portrait beside a boss's name in **Guide** or **Loot**. Drag the model to turn it, scroll to zoom and right-click to reset. On desktop you can also use the left and right arrows, + and −, and Home. Close the preview to resume browsing the same page. In game, open the preview out of combat.

## How the match works

1. Use the encounter ID for a known boss. For a council or a group, the journal may show one representative boss. The same match applies to a wipe.
2. For a named pack, match the title to an enemy in that pull. Read the creature ID from the session or a Creature or Vehicle GUID. Ignore player and pet GUIDs. A name such as “Blackhand Elite (2)” can refer to the second pull.
3. For an unnamed pack, add up the damage taken by each NPC type across spawns. Use the leading type when the result is clear. A tie without a matching name stays unresolved. An unknown boss never gets the portrait of its highest-damage add just because that add took more damage.
4. If the game withholds identifiers, use a unique known name or a texture the client supplied. For a new encounter ID, require evidence from that pull before borrowing a known creature's face.

**In game**, [Meter.lua](../addon/ForeverLens/Meter.lua) reads an available [post-combat session](https://wowaddons.gg/forever-api/C_DamageMeter). It can use Enemy Damage Taken even if nobody died, then try an attacker from a death recap. It never consults the player's current target. [Widgets.lua](../addon/ForeverLens/Widgets.lua) can request a creature from the client by ID even when it has no directory entry. In combat, restricted or missing data stays unavailable. The addon can keep showing an icon until it is safe to load the model.

**On desktop**, the [resolver](../src/enemies.ts) reads only the selected fight. The [directory](../src/gear/units.json) maps 10,164 NPC IDs to display IDs. A display can be shared by several creatures. The offline build includes 561 visual variants covering 1,035 of those IDs, including all 267 journal encounters. It makes no network requests for missing models. Hidden triggers and effects may have only a symbol. The viewer pauses offscreen portraits and respects reduced motion.

**Fallbacks** include an encounter portrait, a matching still from the model, a client icon, or the creature's associated ability or family. A family icon indicates the kind of creature. The generic encounter icon is the last resort.

## Rendering

Desktop portraits can have their own starting angle. Khalith the Dreadspinner faces the camera so you can see past the spider's legs. Impaan has room to jump. Right-click or press Home in the enlarged view to return to that creature's starting angle and zoom.

Opening a model pauses the portraits behind it. The addon reuses the existing rows when you scroll and checks new cameras together. In combat it shows icons.

The desktop viewer keeps up to 6 MiB of repeating idle frames for small portraits. It releases each strip when its last visible row leaves the screen. The enlarged view uses one WebGL context and falls back to software if the context is lost. The fitting room and journal stop drawing in hidden tabs. With reduced motion enabled, you can still turn or zoom the model by hand.

## Barrow Deeps checks

On build `1.60.1.71619`, the [client model widget](https://braden1996.github.io/wow-forever-luau-types/api/widgets/PlayerModel/) loaded each creature by NPC ID. We checked the reported display and model file against the local `CreatureDisplayInfo` and `CreatureModelData` tables. Two known entries, 259907 and 259904, matched their existing display IDs 144670 and 145087. Combat logs supply creature IDs, so you can use these mappings on older pulls too.

| Encounter | Creature | NPC | Display | Model file |
| --- | --- | ---: | ---: | ---: |
| 3485 | Ravus | 259905 | 105317 | 4382565 |
| 3485 | Darlissa | 259906 | 2834 | 126081 |
| 3487 | Del'lynar Songwood | 259911 | 142070 | 974343 |
| 3490 | Sonya Darkhallow | 259912 | 142071 | 7581814 |
| 3488 | Umbrinoth | 259913 | 144614 | 125427 |

The journal uses Ravus for Torment of the Sayaad. Open the larger view to choose either boss. Del'lynar uses a shared night elf skeleton. His appearance depends on customization choices, skin and shoulder pieces. The offline viewer draws the visible portrait geometry and samples the stand animation. The client renders its own models and effects.

See [tests](../tests/portraits.test.mjs), [asset credits](../licenses/ASSETS.md) and the [build steps](FITTING.md#updating-the-artwork). To report a mismatch, include the zone, enemy name, client language, encounter or NPC number if available, and whether it was a kill, wipe or pack. Please leave player names and full logs out of public issues.

## 中文说明

桌面端会根据怪物的体型和动作调整取景。恐网者卡利斯正对镜头，前腿不会挡住脸。狱牢头鬼跳起来时也留有空间。放大后点右键或按 Home，就能恢复这只怪物原来的角度和大小。

战斗列表和首领图鉴默认显示 3D 头像。桌面端和插件都能在设置里改成 2D。头像只用来认怪，战斗结果仍以原始记录为准。

打开大图后，后面的头像会暂停。插件滚动列表时会保留仍在屏幕上的模型，进战斗后改用图标。桌面端最多用 6 MiB 缓存小头像的待机画面，滚出视野后释放。放大时优先使用 WebGL，显卡不可用时自动切到软件渲染。系统开启「减少动态效果」后仍可手动旋转和缩放。

首领战先看遭遇编号，团灭也能匹配。小怪优先找本场和标题同名的目标。混合怪群没有明确标题时，把同一编号的怪物受到的伤害加起来。并列又分不清时，不随便挑一只。首领战也不会因为某个小怪挨打最多就显示小怪。

游戏里脱战后读这一场的敌方承伤，必要时参考死亡摘要。拿到新怪编号后，插件还会向游戏客户端查询。桌面端离线运行，未收录的模型会依次尝试对应头像、技能或生物类别图标。

图鉴里的 267 场首领战都配有离线模型。深穴的拉弗斯、达莉莎、德利纳尔·歌木、索尼娅·暗影之谷和翁布里诺斯已用 `1.60.1.71619` 客户端核对，外观编号见上表。游戏内脱战后输入 `/fl guide 3485`，或在桌面图鉴搜 `3485`。点「萨亚德的折磨」名字旁的头像放大，可分别查看拉弗斯和达莉莎。拖动旋转，滚轮缩放，右键复位。
