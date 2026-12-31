# BiS 3D 试衣间 · Offline fitting room

## 两种预览

桌面端和离线网页都在装备栏中央嵌入了 3D 模特（点右上角放大，按 `Esc` 返回）：左右拖动旋转、上下拖动调俯仰、滚轮按指针位置缩放，放大后按住 `Shift` 拖动还能平移；双击、右键或按 `Home` 复位，键盘方向键和触屏单指/双指手势同样支持。

左下角可在 9 个种族的两种体型间自由切换（选「跟随职业」恢复默认），跨阵营试看外观也没问题，不代表该种族能建对应职业。战斗日志里的装备快照只用来勾出你已经穿上的件数，不会推算玩家捏脸。左上角可切「普通待机」与「战斗待机」，握持姿势会随选中的武器部位自动切换。

游戏里敲 `/fl bis`，插件会调用[无限服的 DressUpModel](https://wowaddons.gg/forever-api/FrameAPIDressUpModel) 在页面可见且脱战时直接给你当前角色试穿整套，同样支持旋转、缩放、右键复位和待机动作切换。模型暂不可用或进战斗时会切回职业立绘，切页或切专精时旧的加载请求自动作废，插件也不依赖桌面端的离线模型包。

## 覆盖和差异

- 28 套第一阶段团本配装和两套团本前配装，各有联盟、部落选择。按外观栏位的物品编号去重后有 32 组。每组可选 18 种展示模型。
- 头、肩、背、胸、手腕、手、腰、腿、脚和武器按装备栏里的目标物品组合。兑换装备显示交任务后的成品。项链、戒指和饰品保留在装备栏。圣契、神像和图腾没有独立武器模型。点远程武器查看手持效果，选择主副手或其他部位回到常规姿势。
- 202 个涉及这些栏位的物品中，193 个有外观映射，9 个是圣契、神像和图腾。外观 744535 的天嚎肩甲只指定一侧，按表中指定的位置佩戴。
- 桌面端和离线网页提供两种待机动作。附魔粒子、玩家捏脸、幻化和隐藏头盔等个人选项不在预览范围内。长袍会遮住腿甲，头盔可能隐藏发型。部分装备的交叠、发光和握持姿势以游戏内显示为准。

## 数据与验证

使用 1.60.1.71619 的 [ItemModifiedAppearance](https://wago.tools/db2/ItemModifiedAppearance?build=1.60.1.71619)、[ItemAppearance](https://wago.tools/db2/ItemAppearance?build=1.60.1.71619) 和 [ItemDisplayInfo](https://wago.tools/db2/ItemDisplayInfo?build=1.60.1.71619) 核对默认外观。角色和物品外观参考 [Wowhead Forever 试衣间](https://www.wowhead.com/forever/dressing-room)。来源和权利说明见[美术与数据](../licenses/ASSETS.md)。

[装备生成器](../scripts/fitting.py)整理人物、握拳、肩甲、头盔和武器的几何表面。[材质脚本](../scripts/bake-fitting.mjs)合并重复部件和贴图，输出[编译索引](../art/fitting/index.json)。[动作生成器](../scripts/motion.py)按种族和体型记录关节权重与循环姿势。浏览器会插值计算每一帧，并让武器和肩甲跟随各自的挂点。切换动作时从原始顶点重新计算，避免重复变形。

WebGL 2 和软件绘制共用顶点、材质和深度。模型用到时才解码。查看装备不依赖远程脚本，不上传角色数据，也不用读取游戏目录。普通开发、构建和运行使用仓库内已整理的资源。验证可运行以下命令。

```sh
npm run art:audit
node --experimental-strip-types --test tests/fitting.test.mjs
npm run build
npm run appearance
npm run test:addon
```

## Updating the artwork

The build stops when a gear list names a piece without a look. For armor textures, shoulders and weapons, add it from the client's own files.

```sh
node scripts/fitting-add.mjs ../fitting-files --fetch
node --experimental-strip-types --test tests/fitting.test.mjs
```

[The script](../scripts/fitting-add.mjs) takes the closest look of the pack, exchanges the pieces and writes one more sheet of textures. Tables and files come from [wago.tools](https://wago.tools/apis/) by number, one each second. It stops at a helm, a cloak, gloves of another shape and pieces with one file for each race. Those need the whole bake below. [Guide data](RELEASE.md#guide-data) published without a new program bring no models: a changed list shows the class picture there until the next version.

Only maintainers changing the catalog need this optional step. Use a scratch directory outside Git. The compiler expects Python 3 with NumPy, and the atlas tool uses the project's Playwright installation with Edge. Set `FOREVERLENS_BROWSER` to a different installed Chromium channel if needed. Review the game art and applicable terms before distribution. The source services can update individual resources independently of the DB2 build.

```sh
python scripts/fitting.py ../fitting-work --fetch
node scripts/bake-fitting.mjs ../fitting-work ../fitting-result
```

Omit `--fetch` for a fully cached run. Compare the output with `art/fitting/` and review both orientations and every weapon type before replacing the checked assets. Keep source caches and intermediate files out of the repository. The addon relies on the client's own models. To update the offline animation and portrait packs, use the same cache with the NPC metadata and associated models, skins and textures for every selected display. Work in a disposable checkout since the motion script writes into `art/motion`. The portrait output can be compared in a separate directory.

```sh
python scripts/motion.py ../fitting-work
python scripts/portraits.py ../fitting-work
node scripts/bake-portraits.mjs ../fitting-work ../portrait-result
node --experimental-strip-types --test tests/fitting.test.mjs tests/portraits.test.mjs
```

Inspect both stances on every character body, especially off-hands and long weapons. Confirm the framing and motion of the new portraits, then review the [coverage limits](ENEMIES.md).
