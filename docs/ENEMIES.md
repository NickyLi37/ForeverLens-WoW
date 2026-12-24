# Enemy portraits · 首领和小怪头像

The fight list and boss journal display 3D portraits by default, and both the addon and desktop app let you switch independently to **2D** icons in settings. A portrait only identifies the enemy shown on that row—it never changes whether a pull counts as a boss kill, wipe, or trash pack.

Click the portrait beside a boss’s name in **Guide** or **Loot** to inspect it up close: drag to rotate, scroll to zoom, and right-click to reset (on desktop, arrow keys, `+`/`−`, and `Home` work too). Close the preview to return right where you left off. In game, the enlarged viewer opens outside combat.

## How the match works

1. Use the encounter ID for a known boss. For a council or a group, the journal may show one representative boss. The same match applies to a wipe.
2. For a named pack, match the title to an enemy in that pull. Read the creature ID from the session or a Creature or Vehicle GUID. Ignore player and pet GUIDs. A name such as “Blackhand Elite (2)” can refer to the second pull.
3. For an unnamed pack, add up the damage taken by each NPC type across spawns. Use the leading type when the result is clear. A tie without a matching name stays unresolved. An unknown boss never gets the portrait of its highest-damage add just because that add took more damage.
4. If the game withholds identifiers, use a unique known name or a texture the client supplied. For a new encounter ID, require evidence from that pull before borrowing a known creature's face.

**In game**, [Meter.lua](../addon/ForeverLens/Meter.lua) reads an available [post-combat session](https://wowaddons.gg/forever-api/C_DamageMeter). It can use Enemy Damage Taken even if nobody died, then try an attacker from a death recap. It never consults the player's current target. [Widgets.lua](../addon/ForeverLens/Widgets.lua) can request a creature from the client by ID even when it has no directory entry. In combat, restricted or missing data stays unavailable. The addon can keep showing an icon until it is safe to load the model.

**On desktop**, the [resolver](../src/enemies.ts) reads only the selected fight. The [directory](../src/gear/units.json) maps 10,164 NPC IDs to display IDs. A display can be shared by several creatures. The offline build includes 561 visual variants covering 1,035 of those IDs, including all 267 journal encounters. It makes no network requests for missing models. Hidden triggers and effects may have only a symbol. The viewer pauses offscreen portraits and respects reduced motion.

**Fallbacks** include an encounter portrait, a matching still from the model, a client icon, or the creature's associated ability or family. A family icon indicates the kind of creature. The generic encounter icon is the last resort.

## Rendering

Desktop portraits can use custom starting angles—Khalith the Dreadspinner faces straight ahead so its legs don’t block its face, and Impaan gets extra vertical room for its jump. Right-click or press `Home` in the enlarged view to snap back to that creature’s default angle and zoom.

Opening the enlarged viewer pauses background portraits behind it. While scrolling, the addon keeps recycled rows steady and checks newly loaded cameras together; during combat it falls back to icons.

On desktop, small portraits reuse up to 6 MiB of cached idle loops and free each strip as soon as its last visible row scrolls offscreen. The enlarged view uses a single WebGL context (falling back to software rendering if lost), and both the fitting room and journal stop drawing in hidden tabs. Even with reduced motion enabled, manual rotation and zoom still work.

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

战斗列表和首领图鉴默认显示 3D 头像，桌面端和插件各自都能在设置里切成 2D 图标。头像只用来认怪，战斗胜负仍以原始记录为准。

桌面端会按怪物的体型和动作调好取景——比如恐网者卡利斯正对镜头避免前腿挡脸，狱牢头鬼也留出了跳跃空间；在大图里右键或按 `Home` 会回到该怪物各自的默认视角。打开大图时后台头像会自动暂停；插件滚动列表时会尽量复用屏幕内已有模型，进战斗则切回图标。桌面端最多用 6 MiB 缓存小头像的待机帧，滚出视野即释放；大图优先走 WebGL，显卡不可用时自动切软件渲染。即使系统开启「减少动态效果」，手动旋转和缩放照样可用。

匹配规则方面：首领战直接按遭遇编号匹配（团灭也一样）；小怪优先找本场和标题同名的目标；混合怪群没写明目标时，把同编号怪物的承伤加总，平手分不清就留空，绝不会因为某个小怪挨打最多就顶掉首领头像。游戏内脱战后先读本场敌方承伤，必要时参考死亡摘要，拿到新怪编号后还会直接向客户端查询；桌面端全程离线运行，未收录的模型依次回退到首领头像、技能图标或生物类别图标。

目前图鉴全部 267 场首领战均已配齐离线模型。深穴的拉弗斯、达莉莎、德利纳尔·歌木、索尼娅·暗影之谷和翁布里诺斯均已在 `1.60.1.71619` 实机核对，外观编号见上表。脱战后输入 `/fl guide 3485`（或在桌面图鉴搜 `3485`），点「萨亚德的折磨」名字旁的头像放大即可分别查看拉弗斯和达莉莎，拖动旋转、滚轮缩放、右键复位。
