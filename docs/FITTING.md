# BiS 3D 试衣间 · Offline fitting room

## 两种预览

桌面程序和单文件网页都在装备栏中央显示立体模型。点右上角放大，Esc 返回。左右拖动旋转，上下拖动改变俯视角度。滚轮以指针为中心缩放，放大后按住 Shift 拖动可平移。触屏支持单指拖动、双指缩放。双击、右键或 Home 恢复初始视角。也可以用左右键旋转、上下键缩放。

左下角可切换九个种族的两种体型。选「跟随职业」恢复默认模特。模特用来比较外观，允许跨阵营预览，不代表该种族能选这个职业。战斗日志里的装备记录用于标记已穿戴的物品，不用于推断玩家相貌。

游戏内输入 `/fl bis`。插件使用[无限服的 DressUpModel](https://wowaddons.gg/forever-api/FrameAPIDressUpModel)，在当前角色上预览。仅在页面可见且脱战时读取角色资料。单件试穿以当前实装为底，整套预览先清理试衣间里的旧外观。右键仅复位镜头，「还原」恢复原穿戴外观。模型暂不可用时保留职业立绘，载入请求随页面、配装和战斗状态失效。插件包不含桌面端的模型数据。

## 覆盖和差异

- 28 套第一阶段团本配装和两套团本前配装，各有联盟、部落选择。按外观栏位的物品编号去重后有 32 组。每组可选 18 种展示模型。
- 头、肩、背、胸、手腕、手、腰、腿、脚和武器按装备栏里的目标物品组合。兑换装备显示交任务后的成品。项链、戒指和饰品保留在装备栏。圣契、神像和图腾没有独立武器模型。点远程武器查看手持效果，选择主副手或其他部位回到常规姿势。
- 200 个涉及这些栏位的物品中，191 个有外观映射，9 个是圣契、神像和图腾。外观 744535 的天嚎肩甲只指定一侧，按表中指定的位置佩戴。
- 桌面端采用固定站姿。附魔粒子、动作、玩家捏脸、幻化和隐藏头盔等个人选项不在预览范围内。长袍会遮住腿甲，头盔可能隐藏发型。少数装备的交叠、发光或握持姿势可能和客户端不同。以游戏内显示为准。

## 数据与验证

使用 1.60.1.71619 的 [ItemModifiedAppearance](https://wago.tools/db2/ItemModifiedAppearance?build=1.60.1.71619)、[ItemAppearance](https://wago.tools/db2/ItemAppearance?build=1.60.1.71619) 和 [ItemDisplayInfo](https://wago.tools/db2/ItemDisplayInfo?build=1.60.1.71619) 核对默认外观。角色和物品外观参考 [Wowhead Forever 试衣间](https://www.wowhead.com/forever/dressing-room)。来源和权利说明见[美术与数据](../licenses/ASSETS.md)。

[生成器](../scripts/fitting.py)选取站立姿态，按握拳骨骼、肩甲、头盔和手部挂点组合静态表面。每个表面以两个小端无符号 16 位计数开始，依次是顶点数和索引数。每个顶点含位置、法线、纹理坐标八个有符号 16 位分量，除以 4096 还原。三角形使用表面内的 16 位索引。[材质脚本](../scripts/bake-fitting.mjs)整理重复部件和贴图，输出[编译索引](../art/fitting/index.json)。[构建校验](../scripts/fitting.mjs)检查文件摘要、索引边界、材质范围和各套装备的覆盖。

WebGL 2 和软件光栅化共用顶点、材质和深度。按需解码，空闲时停止绘制。程序不依赖远程脚本，不上传角色数据，也不读取游戏安装目录中的模型。普通开发、构建和运行使用仓库内已整理的资源。验证可运行以下命令。

```sh
npm run art:audit
node --experimental-strip-types --test tests/fitting.test.mjs
npm run build
npm run appearance
npm run test:addon
```

## Updating the artwork

Only maintainers changing the catalog need this optional step. Use a scratch directory outside Git. The compiler expects Python 3 with NumPy, and the atlas tool uses the project's Playwright installation with Edge. Set `FOREVERLENS_BROWSER` to a different installed Chromium channel if needed. Review the game art and applicable terms before distribution. The source services can update individual resources independently of the DB2 build.

```sh
python scripts/fitting.py ../fitting-work --fetch
node scripts/bake-fitting.mjs ../fitting-work ../fitting-result
```

Omit `--fetch` for a fully cached run. Compare the output with `art/fitting/` and review both orientations and every weapon type before replacing the checked assets. Keep source caches and intermediate files out of the repository. The offline report contains only the fitted surfaces, texture atlas and lookup data. The addon relies on the client's own models.
