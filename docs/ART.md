# 无限战纪的标志与团本美术

![完整美术版的团本和地下城入口](screenshots/home-zh.png)

窗口左上角沿用金色飘带。左环开口，丝带在中央交叠，右环里嵌着蓝色镜片。桌面端、网页和插件共用[扁平标志](../desktop/mark.svg)，[浅色主题](../desktop/identity.mjs)使用更深的金色与蓝色。桌面应用和插件的控件仍以紫色表示主要操作与选中状态。

应用、小地图和插件平台使用[圆形徽章](../desktop/emblem.png)。深蓝色宝石衬托金色无限环和右侧的亮蓝镜片。金环和银框保留拉丝与倒角，并减弱分段反光，让小图标也能看清金环的轮廓。徽章使用生成式图像工具辅助绘制，两版标志均为项目原创。

构建时，[图标缩放脚本](../desktop/emblem.mjs)按透明度加权缩小同一份 1024 × 1024 原图。[桌面图标脚本](../icon.mjs)生成从 16 到 256 像素的多尺寸 Windows ICO，[插件脚本](../addon-icon.mjs)生成 128 × 128 的透明 TGA。

## 双端界面

插件与桌面端共用暖白和墨黑底色，紫色表示当前位置或主要操作。职业色只标成员，金色用于品牌、首领与强调值。战报把成员和技能分栏，标题下保留本场结果与统计范围。窄屏优先保留正在看的数据，将次要入口收进菜单。

![插件演示数据的离线渲染](screenshots/addon-zh.png)

## BiS 专精横幅与角色预览

28 张横幅采用暴雪的职业天赋插画，来自 Wowhead 天赋计算器的暴雪素材目录，例如[圣骑士 · 惩戒](https://wow.zamimg.com/images/tools/dragonflight-talent-calc/blizzard/talentbg-paladin-retribution.jpg)。[专精映射](../src/specArt.ts)为每张图单独指定裁切焦点。野性猫和熊分别对应野性与守护，战斗贼采用狂徒插画。配装和数值仍以无限服为准。

九张职业立绘取自魔兽世界官网的职业页，例如[猎人](https://worldofwarcraft.blizzard.com/en-us/game/classes/hunter)。桌面端和网页使用[离线 3D 试衣间](FITTING.md)。插件脱战后使用游戏客户端的角色模型。无法显示模型时以及插件的离线截图中保留职业立绘。所有图片的来源地址均记录在[素材清单](../art/manifest.json)中，使用时不需要联网。

## 美术资源与校验

仓库内置完整美术资源。构建时会将 4,111 张图片和 28 张副本地图直接打包进桌面端与离线网页，附带 32 张副本目录缩略图。运行[截图脚本](../tests/screenshots.mjs)可在完全断网的浏览器中基于合成演示数据刷新中英文截图，脚本会自动拒绝个人战报或缺图页面。

构建只接受完整美术库，缺图或文件摘要不一致时会提示具体文件并停止。共 4,172 份图像资源，包含 4,111 张界面图片、28 张地图、32 张源缩略图和一份团本头像图集。`npm run art:audit` 逐一核对[清单](../art/checksums.json)。有意更新资源时先核对来源，运行 `node scripts/media.mjs --write`，复查摘要变化，再测试离线页面、插件和上架包。

个别法术记录的客户端图标为临时材质，例如初级法力药水的效果 437。可从 ItemEffect 与 ItemXItemEffect 关联到具体物品，再用 Item 的文件编号取原图。野性印记等同名效果共用其法术图标。站位回放依据日志坐标匹配副本楼层，内置演示使用战术网格。装饰性横幅不参与坐标计算。

## 插件纹理

`npm run addon` 调用[纹理构建脚本](../addon-art.mjs)，将副本封面、团本横幅、职业和统计图标转为游戏能读取的 TGA。`Glyphs.tga` 包含 9 枚职业图标、52 枚界面符号及 NGA 和 GitHub 两枚站点图标，`Skin.tga` 提供圆角面板和两种主题的标志。专精背景和职业立绘分别生成 28 张 512 × 256 的 `Spec` 纹理和 9 张 512 × 512 的透明 `Hero` 纹理。23 个团本头像和 244 个可见地下城头像使用分块图集。法力怨魂的源图保留在素材目录，生成插件图集时跳过这一格，后续头像顺序与图鉴一致。游戏内按页面读取所需纹理，技能图标优先使用客户端资源。插件用游戏的物品编号与纹理编号获取图标，离线预览按相同的编号找到原图。

[安装文件清单](../desktop/addon.cjs)供安装器与插件压缩包共用。修改纹理文件名时，同时检查清单和[图集验证](../tests/art.test.mjs)。

## 团本封面来源

桌面端主页的三张团本封面来自[暴雪国服团本介绍](https://wow.blizzard.cn/news/24303009/)和[英文团本介绍](https://worldofwarcraft.blizzard.com/en-us/news/24320506/)（原图均为 `1280 × 720` JPEG），界面通过 CSS 调整裁剪与压暗，不作地图使用；地下城卡片沿用客户端原版加载图。权利归属见[美术与数据来源](../licenses/ASSETS.md)。

| 团本 | 本地文件 | 暴雪原图 |
| --- | --- | --- |
| 深穴 | `3052.jpg` | [冰洞](https://bnetcmsus-a.akamaihd.net/cms/content_entry_media/GDL98CW02PR11792099110823.png) |
| 海加尔峰 | `2981.jpg` | [霞光遗迹](https://bnetcmsus-a.akamaihd.net/cms/content_entry_media/3NTG3SPS5EZS1792099110937.png) |
| 奥妮克希亚的巢穴 | `249.jpg` | [龙巢](https://bnetcmsus-a.akamaihd.net/cms/content_entry_media/yx/YXLZY2IB88LB1792099381075.png) |
