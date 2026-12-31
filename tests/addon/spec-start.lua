-- The first opening, the start page, the glance card, the settings and the two addresses.
-- CASE Two addresses, one file: Chinese clients see both
setup()
assert(#F.links==2 and F.links[1].key=="nga" and F.links[1].url=="https://bbs.nga.cn/read.php?tid=48155549")
assert(F.links[2].url=="https://github.com/NickyLi37/ForeverLens-WoW/releases")
assert(F.fmt(9870)=="9,870" and F.fmt(999)=="999" and F.fmt(12340)=="12.3k" and F.fmt(1234567)=="1.23M" and F.fmt(999949)=="999.9k" and F.fmt(999950)=="1.00M" and F.whole(1234567)=="1,234,567" and F.fmt(12.34)=="12.3")

-- CASE English clients get the download page only, the thread is in Chinese
setup()
assert(#F.links==1 and F.links[1].key=="releases" and F.links[1].name=="GitHub releases")

-- CASE A new character starts with the choices of the one before, and an account that knows the addon is not introduced again
Newcomer=true
setup()
assert(not F.account.seen and F.db.light==false and F.db.auto and F.db.scale==1)
F.db.light,F.db.hideNames,F.db.loot,F.db.scale,F.db.glance=true,true,false,1.15,"wipe"
fire("PLAYER_LOGOUT")
local kept=ForeverLensAccount
assert(kept.settings.light and kept.settings.hideNames and kept.settings.loot==false and kept.settings.scale==1.15 and kept.settings.glance=="wipe")
-- Only choices are shared. Fights, places on the screen and names stay with the character.
for key,value in pairs(kept.settings) do assert(type(value)=="boolean" or key=="scale" or key=="glance" or key=="arrival",key) end
for key in pairs(kept) do assert(key=="seen" or key=="settings",key) end
local fresh=F.setup(nil,kept)
assert(fresh.light and fresh.hideNames and fresh.loot==false and fresh.best and fresh.scale==1.15 and fresh.glance=="wipe" and #fresh.pulls==0 and not fresh.x)
assert(not F.account.seen)
-- A character with a table of its own keeps it, and its account has met the addon. Only a switch that
-- is not in it yet comes from the other one.
local old=F.setup({light=false,hideNames=false},kept)
assert(old.light==false and old.hideNames==false and old.loot==false and old.best and old.scale==1 and old.glance=="boss" and F.account.seen)
F.setup(nil,F.account);assert(F.account.seen)
F.setup(nil,"broken");assert(not F.account.seen and F.db.auto and not F.db.light)

-- CASE The first opening explains the addon, once for the whole account
Newcomer,Advanced=true,"0"
setup()
local u=F.ui
F.open()
local v=F.pages.intro.frame
assert(u.view=="intro" and v:IsVisible() and u.pageTitle.text=="使用介绍" and not u.pageSub.shown and u.nav.home.here.shown)
assert(v.eyebrow.text=="第一次使用" and v.headline.text=="从第一场首领战开始" and v.done.caption.text=="进入首页")
-- What to do, where to look, and both ways to the desktop app. No sentence about anything else.
assert(v.steps[1].body.text:find("五人本和团本",1,true) and v.steps[2].body.text:find("/fl",1,true) and v.steps[2].body.text:find("小地图按钮",1,true) and v.steps[2].title.text=="脱战后查看战报")
assert(v.app.text=="桌面端" and v.optional.text=="·  可选" and v.offer.offered.text=="获取桌面端" and v.offer.offer.nga.shown and v.offer.offer.releases.shown)
assert(not F.account.seen)
click(v.done)
assert(F.account.seen and u.view=="home" and not v.shown and F.pages.home.frame:IsVisible())
click(u.close);F.open()
assert(u.view=="home" and not v.shown)
-- The next character of this account goes straight to the page.
F.setup(nil,F.account);click(u.close);F.open()
assert(u.view=="home")

-- CASE Every button of the introduction leads somewhere, and every way out counts as read
Newcomer,Advanced=true,"0"
setup();F.open()
local u,v=F.ui,F.pages.intro.frame
local function again()
    Advanced="0";F.leaveDemo();F.current=nil
    if u.root.shown then u.root:Hide() end
    u.view,F.account.seen="report",nil
    F.open()
    assert(u.view=="intro" and not F.account.seen)
end
assert(press(v,again)==[[
NGA 主帖 > desktop
GitHub 发布页 > desktop
开启 > intro
进入首页 > home
看示例战报 > sample
首领攻略 > guide
掉落图鉴 > loot
BiS 配装 > best
推荐天赋 > best]])
for _,way in ipairs({
    function() click(v.done) end,
    function() click(v.try);assert(F.demo and u.report.shown) end,
    function() click(u.close) end,
    function() click(u.nav.evening) end,
    function() SlashCmdList.FOREVERLENS("") end,
    function() _G[UISpecialFrames[1]]:Hide() end,
}) do
    again()
    way()
    assert(F.account.seen and not v:IsVisible())
end
-- Addresses are overlays. Settings leaves the introduction like other full pages.
again()
click(v.offer.offer.nga);assert(u.menu=="desktop" and u.view=="intro" and v.shown and not F.account.seen)
click(u.desktop.catcher);assert(not u.menu and v:IsVisible())
click(u.nav.settings);assert(u.view=="settings" and not v.shown and F.account.seen)

-- CASE The introduction waits for a plain opening out of combat
Newcomer=true
setup()
local u,cmd=F.ui,SlashCmdList.FOREVERLENS
-- Whoever asks for something gets it.
for _,name in ipairs({"review","settings","logs","demo"}) do
    cmd(name)
    local view=name=="settings" and "settings" or name=="logs" and "home" or "report"
    assert(u.root.shown and u.view==view and not F.account.seen,name)
    F.leaveDemo();u.root:Hide()
end
cmd("guide");assert(u.view=="guide" and not F.account.seen)
u.root:Hide()
-- In a fight the page says why there are no numbers, and nothing else.
start("月蚀女祭司");F.open()
assert(u.view=="home" and F.pages.home.frame.hero.title.text=="战斗中" and not F.account.seen)
u.root:Hide()
advance(60);session(1,"月蚀女祭司",60,5);finish("月蚀女祭司",0);advance(3)
-- The card leads to its report, not away from it.
click(u.glance.open);assert(u.view=="report" and F.current.id==1 and not F.account.seen)
u.root:Hide();F.open()
assert(u.view=="intro")

-- CASE The settings open the introduction again and it leads back to where the player was
setup()
local u=F.ui
F.openGuide("3349")
local boss=u.book.boss
F.open("settings")
click(u.settings.intro)
local v=F.pages.intro.frame
assert(u.view=="intro" and not u.menu and v.eyebrow.text=="使用介绍" and v.done.caption.text=="关闭")
click(v.done)
assert(u.view=="settings" and u.book.boss==boss and not u.journal.shown)
-- The row does the same as its button. Read twice in a row, it still knows the way back.
F.open("settings");click(u.settings.intro);F.open("settings");click(u.settings.intro)
assert(u.view=="intro");click(v.done);assert(u.view=="settings")
-- With the window closed meanwhile it opens on the home page like any other day.
F.open("settings");click(u.settings.intro);click(u.close);F.open()
assert(u.view=="home" and not v.shown)

-- CASE The introduction offers the setting a replay needs, and only while it is off
Newcomer,Advanced=true,"0"
setup();F.open()
local v=F.pages.intro.frame
assert(v.note.shown and v.note.words.text=="高级战斗日志未开启，日志里没有站位" and v.note.fix.enabled)
-- What stands below the note keeps clear of it.
assert(v.note.y>=v.offer.y+v.offer.h and v.note.y+v.note.h<=v.done.y)
-- A client setting cannot be changed in a fight.
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(v.shown and not v.note.fix.enabled and not v.try.enabled and v.done.enabled)
Combat=false;fire("PLAYER_REGEN_ENABLED")
click(v.note.fix)
assert(Advanced=="1" and not v.note.shown and #LogWrites==0 and Violations==0)

-- CASE The card on the introduction is the glance card with the sample pull and takes no clicks
Newcomer=true
setup();F.open()
local v=F.pages.intro.frame
local c,s=v.card,F.sample()
local verdict=F.verdict(s)
assert(c.name.text==s.name and c.result.caption.text=="未击杀" and c.tag.caption.text=="示例" and v.label.text=="速览卡  ·  示例")
assert(c.tag.x>=c.result.x+c.result.w and c.tag.x+c.tag.w==c.w-12)
assert(words(c.box.head)==verdict.when.." · "..verdict.count and words(c.box.cause):find(verdict.hit.name,1,true))
assert(c.box.advice.text:gsub("\n","")==verdict.advice)
for _,b in ipairs(UIObjects) do
    local on=b
    while on and on~=c do on=on.parent end
    if on and b.scripts.OnClick then assert(b.mouseEnabled==false) end
end
assert(not c.close and not c.open and not c.mana and not c.leaves)
-- It is nobody's fight: neither the list nor the attempts know it, and no card is on the screen.
assert(#F.history==0 and #F.db.pulls==0 and not F.current and not F.demo and not F.ui.glance)

-- CASE Tiles of hidden modules leave the introduction and the others share the line
Newcomer=true
setup();F.open()
local u,v=F.ui,F.pages.intro.frame
local function row()
    local list,right={},0
    for _,item in ipairs(v.entries) do
        local b=item.tile
        if b.shown then
            assert(b.x>=right and b.name.x+b.name.w<=b.arrow.x);right=b.x+b.w
            list[#list+1]=b.name.text..(b.class.shown and " "..b.class.text or "")
        end
    end
    assert(#list==0 or math.abs(right-F.kit.width)<.01)
    return table.concat(list," / ")
end
assert(row()=="首领攻略 / 掉落图鉴 / BiS 配装 / 推荐天赋" and v.now.text=="现在就能用")
-- The two class pages open on the class of this character.
function UnitClass() return "牧师","PRIEST",5 end
F.draw();assert(row()=="首领攻略 / 掉落图鉴 / BiS 配装 牧师 / 推荐天赋 牧师")
F.db.loot=false;F.draw();assert(row()=="首领攻略 / BiS 配装 牧师 / 推荐天赋 牧师")
function UnitClass() return SECRET,SECRET end
F.db.guide=false;F.draw();assert(row()=="BiS 配装 / 推荐天赋")
F.db.best,F.db.talents=false,false;F.draw()
assert(row()=="" and not v.now.shown)

-- CASE English introduction has no Chinese on it and offers the one address
Newcomer,Advanced=true,"0"
function UnitClass() return "Mage","MAGE",8 end
setup();F.open()
local v=F.pages.intro.frame
-- One of the two class tiles is too short for the name of the class. Then both keep to its icon.
local best,talents=v.entries[3].tile,v.entries[4].tile
assert(best.badge.tex.shown and talents.badge.tex.shown and not best.class.shown and not talents.class.shown)
F.db.guide=false;F.draw()
assert(best.class.shown and talents.class.text=="Mage" and talents.class.x+talents.class.w<=talents.arrow.x)
F.db.guide=true;F.draw()
assert(v.eyebrow.text=="First time here" and v.headline.text=="Your first boss fight" and v.done.caption.text=="Go to home")
assert(v.offer.offer.releases.caption.text=="GitHub releases" and not v.offer.offer.nga)
for _,region in ipairs(UIObjects) do
    if region.text and region:IsVisible() then assert(not region.text:find("[\228-\233][\128-\191][\128-\191]"),region.text) end
end

-- CASE The page without fights says what is recorded and leads to what can be read before the first pull
setup();F.open("report")
local u,v=F.ui,F.sections.Start.frame
local function again() F.leaveDemo();F.current=nil;F.refresh(true);F.open("Overview") end
assert(u.pageTitle.text=="战报" and u.pageSub.text=="还没有首领战记录")
assert(started()==[[
(green check)
已就绪
五人本和团本自动写入日志。脱战后可查看首领战报。
> 看示例战报 / 回蓝记录 / 首领攻略
伤害统计: 已开启
副本自动记录: 等待进本
高级战斗日志: 已开启]])
assert(press(v,again)==[[
看示例战报 > sample
回蓝记录 > mana
首领攻略 > guide
BiS 配装 > best
推荐天赋 > best
NGA 主帖 > desktop
GitHub 发布页 > desktop
日志文件 > desktop
团队回蓝导入 > mana]])
-- The import link opens the half of the page that takes the text.
again();click(v.desktop.import)
assert(F.pages.mana.frame.team.shown)
-- The two class pages name the class they open on, and an unreadable one is left out.
function UnitClass() return "牧师","PRIEST",5 end
again();assert(v.best.class.text=="牧师" and v.best.badge.tex.shown and v.best.more.text=="·  毕业推荐" and v.talents.class.text=="牧师")
function UnitClass() return SECRET,SECRET end
again();assert(not v.best.class.shown and v.best.more.text=="毕业推荐")
-- Without them the desktop app has the whole line.
assert(v.desktop.x==416 and v.desktop.w==404)
F.db.best=false;F.draw();assert(not v.best.shown and v.talents.h==v.desktop.h)
F.db.talents,F.db.guide=false,false;F.draw()
assert(v.desktop.x==0 and v.desktop.w==F.kit.width and not v.talents.shown and not v.guide.shown)
local made=#UIObjects
F.draw();F.draw()
assert(#UIObjects==made and Violations==0)

-- CASE In a fight the start page has no numbers and reads none
Zone,InstanceID="raid",2981
setup();start("Test");F.open("report")
local v,reads=F.sections.Start.frame,ApiCalls
assert(started()==[[
(gold swords)
战斗中
战斗中没有数字，脱战后更新
> 回蓝记录 / 首领攻略
伤害统计: 已开启
副本自动记录: 记录中
高级战斗日志: 已开启]])
assert(press(v.hero,function() F.open("Overview") end)=="回蓝记录 > mana\n首领攻略 > guide")
assert(ApiCalls==reads and Violations==0)

-- CASE A meter that cannot be read is gold, says why and offers another try
local reads,list=0,C_DamageMeter.GetAvailableCombatSessions
C_DamageMeter.GetAvailableCombatSessions=function() reads=reads+1 end
setup();F.db.foldAway=false;F.open("report")
local v=F.sections.Start.frame
assert(started()==[[
(gold alert)
读不到伤害统计
暂时读不到战斗分段
> 看示例战报 / 回蓝记录 / 首领攻略
伤害统计: 不可用 > 刷新统计
副本自动记录: 等待进本
高级战斗日志: 已开启]])
local before=reads
click(v.checks[1].fix)
assert(reads>before and v.caption.text=="读不到伤害统计")
C_DamageMeter.GetAvailableCombatSessions=list
click(v.checks[1].fix)
assert(v.caption.text=="已就绪" and not v.checks[1].fix.shown)
-- The page of a fight says the same, and its one button for it is the one in the row below.
Available=false
start("月蚀女祭司");advance(60);finish("月蚀女祭司",0);advance(12)
assert(F.ui.report.name.text=="月蚀女祭司" and started():find("(gold alert)\n读不到伤害统计\nUnavailable\n> \n伤害统计: 不可用 > 刷新统计\n",1,true))

-- CASE A fight without a segment never offers an unrelated fight of similar length
setup()
local boss=F.encounters[3341]
start(boss.name);advance(104)
session(1,"Unknown",41,20);session(2,"Unknown",38,20)
finish(boss.name,0);advance(12)
F.open("report")
local u,v,s=F.ui,F.sections.Start.frame,F.current
assert(started()==[[
(muted help)
这一场没有统计
> 刷新统计
伤害统计: 已开启
副本自动记录: 记录中
高级战斗日志: 已开启]])
assert(u.report.name.text==boss.name and u.report.badge.caption.text=="未击杀" and v.y==0)
assert(press(v.hero,function() F.current=s;F.open("Overview") end)=="刷新统计 > -")
click(u.close)
-- No amount of waiting makes an unnamed, unmarked segment a boss fight.
start(boss.name);advance(60);session(3,"Unknown",60,5);Data[3]={}
finish(boss.name,0);advance(1);F.open("report")
assert(F.pending and not v.segment.shown and not F.cache[3])
advance(12);F.open("report")
assert(not F.pending and not v.segment.shown and not F.unlinked.candidate)
click(u.close)
-- Until something turns up the page only waits, and there is nothing to choose.
start(boss.name);advance(90);finish(boss.name,0);advance(1);F.open("report")
assert(started():find("(muted refresh)\n正在读取统计…\n> 刷新统计\n",1,true))

-- CASE Only raids or only dungeons: the page says which, and the place decides what is waited for
ForeverLensDB={autoParty=false}
setup();F.open("report")
local v=F.sections.Start.frame
assert(started()==[[
(green check)
已就绪
仅团本自动写入日志。脱战后可查看首领战报。
> 看示例战报 / 回蓝记录 / 首领攻略
伤害统计: 已开启
副本自动记录  ·  仅团本: 等待进本
高级战斗日志: 已开启]])
F.db.autoRaid,F.db.autoParty=false,true;F.draw()
assert(v.note.text=="仅五人本自动写入日志。脱战后可查看首领战报。" and v.checks[2].title.text=="副本自动记录  ·  仅五人本")
-- In the other kind of instance nothing is wrong. The choice is the player's, and a click leads to it.
F.db.autoRaid,F.db.autoParty=true,false
Zone,InstanceID="party",36;fire("ZONE_CHANGED_NEW_AREA");advance(1)
assert(started()==[[
(green check)
已就绪
仅团本自动写入日志。脱战后可查看首领战报。
> 日志文件 / 回蓝记录
伤害统计: 已开启
副本自动记录  ·  仅团本: 当前五人本未记录 > 设置
高级战斗日志: 已开启]])
click(v.checks[2].fix);assert(F.ui.view=="settings" and not Logging and #LogWrites==0)

-- CASE In a raid the page is green while it is recorded and lists the bosses there
Zone,InstanceID="raid",2981
setup();F.open("report")
local u,v=F.ui,F.sections.Start.frame
assert(u.pageSub.text=="海加尔峰" and v.title.text=="海加尔峰的首领" and not v.desktop.shown and not v.best.shown)
assert(started()==[[
(green dot)
记录中
脱战后可在这里查看首领战报。
> 日志文件 / 回蓝记录
伤害统计: 已开启
副本自动记录: 记录中
高级战斗日志: 已开启]])
assert(press(v.hero,function() F.open("Overview") end)=="日志文件 > desktop\n回蓝记录 > mana")
-- A click on a face opens its guide. Without the guides it does nothing, and nothing promises it.
local list=F.zones["2981"].bosses
local right=0
for i,b in ipairs(v.bosses.faces) do
    assert(b.shown==(i<=#list))
    if b.shown then
        assert(b.x>=right and b.x+b.w<=v.bosses.w and b.tip==list[i].name and b.boss==list[i]);right=b.x+b.w
        F.open("Overview");click(b);assert(u.view=="guide" and u.book.boss==list[i])
    end
end
F.open("Overview")
local face=v.bosses.faces[1]
face.scripts.OnEnter(face);assert(marked(face.icon.edge,"accent line")=="accent" and GameTooltip:IsShown() and GameTooltip.text==list[1].name)
face.scripts.OnLeave(face);assert(marked(face.icon.edge,"accent line")=="line" and not GameTooltip:IsShown())
F.db.guide=false;F.draw()
click(face);assert(u.view=="report" and not u.menu)
face.scripts.OnEnter(face);assert(marked(face.icon.edge,"accent line")=="line" and GameTooltip:IsShown())

-- CASE A log without positions is gold, and turning the setting on starts a new file at once
Zone,InstanceID,Advanced="raid",2981,"0"
setup();F.open("report")
local v=F.sections.Start.frame
assert(started()==[[
(gold alert)
高级战斗日志未开启
日志里没有站位，桌面端回放不了
开启后另起一份日志
> 日志文件 / 回蓝记录
伤害统计: 已开启
副本自动记录: 记录中 · 无站位
高级战斗日志: 未开启 > 开启]])
assert(Logging and #LogWrites==1)
click(v.checks[3].fix);advance(2)
assert(Advanced=="1" and Logging and #LogWrites==3 and LogFormat=="1")
assert(started():find("(green dot)\n记录中\n",1,true) and not v.checks[3].fix.shown)

-- CASE A log the player started without positions says how to get them, and is left alone
Logging,LogFormat=true,"0"
setup();F.open("report")
local v=F.sections.Start.frame
assert(started()==[[
(gold dot)
记录中 · 无站位
这份日志是手动开始的，停止后重新开始才有站位
> 看示例战报 / 回蓝记录 / 首领攻略
伤害统计: 已开启
副本自动记录: 记录中 · 无站位
高级战斗日志: 已开启]])
assert(Logging and #LogWrites==0)

-- CASE Automatic logging switched off is a choice: green, no warning, and one click turns it on
ForeverLensDB={auto=false}
setup();F.open("report")
local v=F.sections.Start.frame
assert(started()==[[
(green check)
已就绪
游戏内战报照常，不写战斗日志
> 看示例战报 / 回蓝记录 / 首领攻略
伤害统计: 已开启
副本自动记录  ·  已关闭: 未在记录 > 开启
高级战斗日志: 已开启]])
click(v.checks[2].fix)
assert(F.db.auto and v.note.text:find("自动写入日志",1,true) and v.checks[2].value.text=="等待进本" and not v.checks[2].fix.shown)
-- With both kinds of instances switched off there is nothing to turn on here, so the settings open.
F.db.autoRaid,F.db.autoParty=false,false;F.draw()
assert(v.checks[2].fix.caption.text=="设置")
click(v.checks[2].fix);assert(F.ui.view=="settings")

-- CASE A log the player started runs although automatic logging is off, and nothing beside it says turn on
ForeverLensDB={auto=false}
Logging,LogFormat=true,"1"
setup();F.open("report")
local v=F.sections.Start.frame
assert(started()==[[
(green dot)
记录中 · 手动
脱战后可在这里查看首领战报。
> 看示例战报 / 回蓝记录 / 首领攻略
伤害统计: 已开启
副本自动记录  ·  已关闭: 记录中 · 手动
高级战斗日志: 已开启]],started())
assert(marked(v.checks[2].dot,"green gold faint")=="green")

-- CASE A log stopped in the instance is gold and goes on with one click
Zone,InstanceID="raid",2981
setup();Logging=false;advance(2);SlashCmdList.FOREVERLENS("status");F.open("report")
local v=F.sections.Start.frame
assert(started()==[[
(gold pause)
已暂停记录
副本内的日志已停止
> 日志文件 / 回蓝记录
伤害统计: 已开启
副本自动记录: 已暂停记录 > 开启
高级战斗日志: 已开启]])
click(v.checks[2].fix);advance(2)
assert(Logging and v.caption.text=="记录中")

-- CASE A battleground is grey, because nothing is missing there
Zone,InstanceID="pvp",489
setup();F.open("report")
assert(started()==[[
(muted ban)
战场和竞技场
PvP 不自动记录
> 看示例战报 / 回蓝记录 / 首领攻略
伤害统计: 已开启
副本自动记录: PvP 不自动记录
高级战斗日志: 已开启]])
assert(#LogWrites==0)

-- CASE The last visit to an instance is remembered with its kills and the boss that did not fall
local now=1798340400
function time() return now end
-- Asked about no time at all, the client answers with today.
function date(form,at) return form and os.date("!"..form,at or now) or WallClock end
local pulls={}
for i,one in ipairs({{3337,"kill"},{3338,"wipe"},{3338,"kill"},{3341,"wipe"},{3341,"wipe"},{3341,"wipe"}}) do
    pulls[i]={n=i,encounter=one[1],result=one[2],map=2981,length=200,when=now-86400+i*300,size=20}
end
ForeverLensDB={pulls=pulls}
Zone,InstanceID="raid",2981
setup();F.open("report")
local v=F.sections.Start.frame
local day=os.date("!*t",pulls[1].when)
assert(v.last.text=="上次 "..day.month.." 月 "..day.day.." 日：击杀 2，月蚀女祭司 3 次未击杀",v.last.text)
assert(v.quiet.shown and v.quiet.y==v.last.y+22 and v.logs.y>v.quiet.y)
-- Below the faces: who fell, and how often the others did not. A boss that fell in the end is no wipe.
local function below(i) local b=v.bosses.faces[i];return (b.done.shown and "+" or "")..b.left.text end
assert(below(1)=="+" and below(2)=="+" and below(3)=="" and below(5)=="3 次")
assert(v.bosses.faces[1].tip:find("上次已击杀",1,true) and v.bosses.faces[5].tip:find("上次 3 次未击杀",1,true) and not v.bosses.faces[3].tip:find("上次",1,true))
-- A client without a clock knows the pulls but no day, and never takes today for it.
for _,r in ipairs(F.db.pulls) do r.when=nil end
F.draw()
assert(v.last.text=="上次：月蚀女祭司 1 次未击杀",v.last.text)
-- Another instance knows nothing of it.
Zone,InstanceID="party",36;fire("ZONE_CHANGED_NEW_AREA");advance(8)
assert(v.last.text=="" and not v.quiet.shown and v.bosses.shown and not v.bosses.faces[1].done.shown and v.bosses.faces[1].left.text=="")
-- Outside there is no strip at all.
Zone,InstanceID="none",0;fire("ZONE_CHANGED_NEW_AREA");advance(8)
assert(not v.bosses.shown and not v.title.shown and v.desktop.shown)

-- CASE English start page says the same in its own words, and the date follows the client
function FormatShortDate(day,month) return month.."/"..day end
local now=1798340400
function time() return now end
function date(form,at) return at and os.date("!"..form,at) or WallClock end
ForeverLensDB={pulls={{n=1,encounter=3341,result="wipe",map=2981,length=200,when=now-86400,size=20}}}
Zone,InstanceID,Advanced="raid",2981,"0"
setup();F.open("report")
local v=F.sections.Start.frame
local day=os.date("!*t",now-86400)
assert(v.last.text=="Last visit "..day.month.."/"..day.day..": no kills, wipes on Priestess of the Eclipse: 1",v.last.text)
assert(started()==[[
(gold alert)
Advanced combat logging is off
The log has no positions, so the desktop app cannot replay it.
Turning it on starts a new log file.
]]..v.last.text..[[

> Log files / Mana history
Damage meter: On
Auto logging: Recording, no positions
Advanced combat logging: Off > Turn on]],started())
for _,region in ipairs(UIObjects) do
    if region.text and region:IsVisible() then assert(not region.text:find("[\228-\233][\128-\191][\128-\191]"),region.text) end
end

-- CASE Escape closes a popover before the window, and one entry in the client's list is enough for both
setup();F.open("report")
local u=F.ui
-- The client hides every shown frame of its list and stops there.
local function escape()
    local hidden
    for _,name in ipairs(UISpecialFrames) do
        local frame=_G[name]
        if frame and frame:IsShown() then frame:Hide();hidden=true end
    end
    return hidden
end
for _,name in ipairs({"settings","report","best"}) do
    F.open(name)
    local view=u.view
    assert(not u.menu and #UISpecialFrames==1)
    F.open("desktop")
    assert(escape() and u.root:IsShown() and not u.menu and u.view==view)
    assert(#UISpecialFrames==1 and escape() and not u.root:IsShown())
    assert(not escape())
end
-- Opening Settings from Logs dismisses its overlay. Escape closes the page directly.
F.open("settings");F.open("desktop");click(u.nav.settings)
assert(u.view=="settings" and not u.menu and #UISpecialFrames==1)
escape();assert(not u.root:IsShown())
F.open("settings");click(u.close);F.open("report")
assert(not u.menu and not u.settings:IsVisible());escape();assert(not u.root:IsShown())

-- CASE A click beside a popover only closes it, and the very next one reaches the page
setup();F.open("report")
local u,v=F.ui,F.sections.Start.frame
-- What the pointer rested on is covered, so its tooltip goes.
u.nav.guide.scripts.OnEnter(u.nav.guide);assert(GameTooltip:IsShown())
F.open("desktop");assert(not GameTooltip:IsShown())
local catcher=u.desktop.catcher
-- It covers the whole window, so nothing below can be hit by accident.
assert(catcher.shown and catcher.w==u.root.w and catcher.h==u.root.h and catcher.level>u.root:GetFrameLevel()+20)
click(catcher)
assert(not u.menu and not catcher.shown and not catcher:IsVisible())
click(v.guide);assert(u.view=="guide")
-- Logs can open over Settings, too.
click(u.nav.settings);click(u.nav.desktop)
assert(u.menu=="desktop" and u.desktop.catcher.shown and u.settings:IsVisible())
-- The same entry opens and closes.
click(u.nav.desktop);assert(not u.menu)

-- CASE The rail marks one page as current and an open popover in another way
setup();F.open("report")
local u=F.ui
local function rail()
    local here,up={},{}
    for key,b in pairs(u.nav) do
        if b.here.shown then here[#here+1]=key end
        if b.rim.shown then up[#up+1]=key;assert(b.bed.shown) end
    end
    table.sort(here);table.sort(up)
    return table.concat(here," ").."|"..table.concat(up," ")
end
assert(rail()=="report|")
click(u.nav.settings);assert(rail()=="settings|")
click(u.nav.desktop);assert(rail()=="settings|desktop")
click(u.desktop.catcher);assert(rail()=="settings|")
for _,key in ipairs({"evening","guide","loot","best","talents"}) do
    click(u.nav[key]);assert(rail()==key.."|",rail())
    click(u.nav.settings);assert(rail()=="settings|");click(u.nav[key])
end
-- Mana belongs to the report. The introduction belongs to the home page.
F.personalMana.openReport();assert(rail()=="report|")
F.pages.intro.open(true);assert(rail()=="home|" and u.nav.home.here.shown)

-- CASE An address button opens the note with that address selected, ready for the keys of the system
setup();F.open("report")
local u,v=F.ui,F.sections.Start.frame
click(v.desktop.offer.nga)
local box=u.desktop
local nga,git=box.links[1],box.links[2]
assert(u.menu=="desktop" and nga.edit:HasFocus() and nga.edit.selected==F.links[1].url and not git.edit:HasFocus() and not git.edit.selected)
assert(not git.mac and box.hint.shown and box.hint.text=="按 Ctrl+C 复制，再粘贴到浏览器地址栏" and box.hint.y>=nga.field.y+nga.field.h and box.hint.y<git.field.y)
-- What is selected can be seen in both themes, and it is not the white of the client.
local first=nga.edit.marker
assert(first and first[4]>.2 and first[1]~=1)
F.db.light=true;F.draw()
assert(nga.edit.marker[1]~=first[1] and nga.edit.marker[4]>.2)
F.db.light=false;F.draw()
-- Typing changes nothing: the address is there again and selected as a whole.
nga.edit.text="x";nga.edit.selected=nil
nga.edit.scripts.OnTextChanged(nga.edit,true)
assert(nga.edit.text==F.links[1].url and nga.edit.selected==F.links[1].url)
-- A click on the other field, also beside its text, moves the selection and the hint.
git.field.scripts.OnMouseUp(git.field)
assert(git.edit:HasFocus() and git.edit.selected==F.links[2].url and not nga.edit:HasFocus() and not nga.edit.selected)
assert(box.hint.y>=git.field.y+git.field.h and box.hint.y+box.hint.h<=box.h)
-- Escape in the field closes the note and not the window. The keys belong to the game again.
git.edit.scripts.OnEscapePressed(git.edit)
assert(not u.menu and u.root.shown and not git.edit:HasFocus())
-- So does everything else that closes it.
for _,close in ipairs({function() click(box.catcher) end,function() click(box.close) end,function() click(u.close);F.open("report") end}) do
    click(v.desktop.offer.releases);assert(git.edit:HasFocus() and git.edit.selected)
    close();assert(not git.edit:HasFocus() and not u.menu)
end
-- Enter leaves the field and the note stays.
click(v.desktop.offer.nga);nga.edit.scripts.OnEnterPressed(nga.edit)
assert(not nga.edit:HasFocus() and u.menu=="desktop")
-- From the rail or a command nobody asked for an address, so nothing is selected.
click(box.close);click(u.nav.desktop)
assert(not nga.edit:HasFocus() and not git.edit:HasFocus() and not box.hint.shown)
assert(Violations==0)

-- CASE In a fight the keys belong to the game, so an address waits for a click
setup();F.open("report")
local u,v=F.ui,F.sections.Start.frame
start("Test")
click(v.desktop.offer.nga)
local row=u.desktop.links[1]
assert(u.menu=="desktop" and not row.edit:HasFocus() and u.desktop.hint.shown)
click(u.desktop.catcher);click(v.desktop.offer.nga)
assert(not row.edit:HasFocus())
-- Asked for by a click it does take them.
row.edit.scripts.OnMouseUp(row.edit);assert(row.edit:HasFocus() and row.edit.selected)
click(u.desktop.catcher)
advance(20);finish("Test",0);advance(12);F.current=nil
-- A fight that begins while an address is selected takes the keys back at once.
F.open("Overview");F.copy.show("nga");assert(row.edit:HasFocus())
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(not row.edit:HasFocus() and u.menu=="desktop" and row.edit.text==F.links[1].url)

-- CASE On a Mac the note names the Command key and what is there for a Mac
function IsMacClient() return true end
setup();F.open()
F.copy.show("releases")
local box=F.ui.desktop
local nga,git=box.links[1],box.links[2]
assert(box.hint.text=="按 Cmd+C 复制，再粘贴到浏览器地址栏" and not nga.mac)
assert(git.mac.text=="Mac 用离线网页，安装包只有 Windows" and git.mac.y>=box.hint.y+box.hint.h and git.mac.y+git.mac.h<=box.h)
F.copy.show("nga")
assert(box.hint.y<git.field.y and git.mac.shown and git.mac.y>=git.field.y+git.field.h)

-- CASE Without an address nothing in the addon speaks of the desktop app as something to get
Newcomer=true
setup()
F.links={}
F.open()
local u=F.ui
local v=F.pages.intro.frame
assert(u.view=="intro" and not v.offer.offered and v.done.shown)
click(v.done);F.open("settings");F.open("desktop")
local box=u.desktop
assert(#box.links==0 and box.auto.text~="" and box.privacy.y+box.privacy.h<=box.h and not u.settings.offer)
assert(u.nav.desktop.tip=="日志文件")
for _,region in ipairs(UIObjects) do
    local text=(region.text or "").." "..(region.tip or "")
    assert(not text:find("获取桌面端",1,true) and not text:find("NGA",1,true) and not text:find("GitHub",1,true),text)
end
assert(not pcall(function() click(F.sections.Start.frame.desktop.offer.nga) end))

-- CASE The state of the log in the settings and in the note is the same word in the same colour
Zone,InstanceID="raid",2981
setup();F.open("settings")
local u=F.ui
local function tone(dot) return marked(dot,"green gold faint") end
local function same(text,colour)
    F.open("settings");assert(u.settings.state.text==text and tone(u.settings.dot)==colour,text)
    F.open("desktop");assert(u.desktop.state.text==text and tone(u.desktop.dot)==colour)
    assert(u.desktop.dot.x+u.desktop.dot.w<=u.desktop.state.x and u.settings.dot.x+u.settings.dot.w<=u.settings.state.x)
end
same("记录中","green")
LoggingCombat(false);LogFormat="0";Advanced="0";F.syncLog(true);F.checkInstance();advance(2)
same("记录中 · 无站位","gold")
Zone,InstanceID="none",0;fire("ZONE_CHANGED_NEW_AREA");advance(310)
same("等待进本","faint")

-- CASE A folder that is not installed and one that is switched off say so where the switch would be
C_AddOns.DoesAddOnExist=function(name) return name~="ForeverLens_Journal" end
DisabledAddOns.ForeverLens_BiS=true
setup();F.open("settings")
local box=F.ui.settings
for key,text in pairs({guide="未安装",loot="未安装",best="角色界面已禁用",talents="角色界面已禁用"}) do
    local sw=box.switches[key]
    assert(sw.lock.text==text and sw.lock.shown and not sw.shown and sw.locked,key)
    -- The row answers the pointer: only an enabled button does.
    assert(sw.row.enabled and sw.row.mouseEnabled~=false)
    sw.row.scripts.OnEnter(sw.row)
    assert(GameTooltip:IsShown() and GameTooltip.text==F.moduleNote(key) and GameTooltip.owner==sw.row)
    -- It does not light up as something to press.
    assert(sw.row.hover.alpha==0 and box.switches.notify.row.hover.alpha~=0)
    sw.row.scripts.OnLeave(sw.row)
    assert(not GameTooltip:IsShown())
    -- A click changes nothing. What the player chose before is still there when the folder is.
    local before=F.db[key]
    click(sw.row);assert(F.db[key]==before)
end
assert(F.moduleNote("guide")~=F.moduleNote("best"))
C_AddOns.DoesAddOnExist=function() return true end
DisabledAddOns.ForeverLens_BiS=nil
F.draw()
for _,key in ipairs({"guide","loot","best","talents"}) do
    local sw=box.switches[key]
    assert(sw.shown and not sw.locked and sw.lock.text=="" and not sw.row.tip and sw.on)
end
click(box.switches.guide);assert(not F.db.guide and not F.moduleEnabled("guide") and not box.switches.guide.on)
click(box.switches.guide.row);assert(F.db.guide)

-- CASE A client that does not tell which folders are there keeps every switch
C_AddOns.DoesAddOnExist,C_AddOns.GetAddOnEnableState,C_AddOns.GetAddOnInfo=nil,nil,nil
GetAddOnEnableState,GetAddOnInfo=nil,nil
setup();F.open("settings")
for _,key in ipairs({"guide","loot","best","talents"}) do
    local sw=F.ui.settings.switches[key]
    assert(sw.shown and not sw.locked and sw.lock.text=="" and sw.on)
    click(sw);assert(not F.db[key]);click(sw);assert(F.db[key])
end

-- CASE The two kinds of instances stand under their switch and follow it
setup();F.open("settings")
local box=F.ui.settings
local s=box.switches
for _,key in ipairs({"autoRaid","autoParty"}) do
    assert(s[key].row.caption.x>s.auto.row.caption.x+16 and s[key].row.enabled and s[key].enabled)
end
click(s.auto)
for _,key in ipairs({"autoRaid","autoParty"}) do
    assert(F.db[key] and s[key].on and not s[key].enabled and not s[key].row.enabled and s[key].row.mouseEnabled==false)
end
click(s.auto.row)
assert(F.db.auto and s.autoRaid.enabled and s.autoParty.row.mouseEnabled)
-- The client's own setting cannot be changed in a fight.
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(not s.advanced.enabled and not s.advanced.row.enabled and s.auto.enabled)
Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(s.advanced.enabled)

-- CASE Every row of the settings does what its control does, and the last line opens help and log
setup();F.open("settings")
local u,box=F.ui,F.ui.settings
for key,sw in pairs(box.switches) do
    local function value() if key=="advanced" then return Advanced=="1" end return F.db[key] end
    local before=value()
    if sw.row.enabled then
        click(sw.row);assert(value()~=before and sw.on==value(),key)
        click(sw);assert(value()==before and sw.on==value(),key)
    end
end
-- The glance card has three answers, and each click takes the next one.
local seen={box.glance.caption.text}
for i=1,3 do click(box.glance);seen[#seen+1]=box.glance.caption.text end
assert(table.concat(seen," / ")=="首领战后弹出 / 仅未击杀时弹出 / 不弹出 / 首领战后弹出")
click(box.theme.items[2]);assert(F.db.light);click(box.theme.items[1]);assert(not F.db.light)
click(box.faces.items[2]);assert(F.db.iconsOnly);click(box.faces.items[1]);assert(not F.db.iconsOnly)
local said=#Chats
click(box.help)
assert(#Chats>said+5 and u.view=="settings")
click(box.more);assert(u.menu=="desktop")
F.open("settings");click(box.offer.nga)
assert(u.menu=="desktop" and u.desktop.links[1].edit:HasFocus())
assert(box.version.text=="v"..F.version.."  ·  /fl  /flens")

-- CASE A card that is on the screen goes when the settings switch it off
setup()
start("月蚀女祭司");advance(60);session(1,"月蚀女祭司",60,5);finish("月蚀女祭司",0);advance(3)
local card=F.ui.glance
assert(card.shown)
F.db.glance="wipe";F.open("settings")
card:Show();click(F.ui.settings.glance)
assert(F.db.glance=="off" and not card.shown)

-- CASE Every button of the glance card leads to the page that has more of the same
setup()
local boss=F.encounters[3341]
local function after(sid,result)
    if F.ui.root then F.ui.root:Hide() end
    start(boss.name);advance(271);feed(sid,boss.name,F.sample());finish(boss.name,result);advance(3)
    local c,s=F.ui.glance,F.current
    assert(c.shown and s.id==sid and s.stats)
    return press(c,function()
        if F.ui.root then F.ui.root:Hide() end
        F.leaveDemo();F.current,F.ui.view,F.ui.glanceMode=s,"report","DamageDone"
        c:Show();F.draw()
    end)
end
-- The line of the fallen, the cross, the player's own fight and the report.
assert(after(21,0)==[[
? > Deaths
? > closed
? > DamageDone
? > DamageDone
? > DamageTaken
? > Deaths
查看战报 > Overview]])
-- The cross, both rankings, five members, the four figures, the first death, the report and the loot.
assert(after(22,1)==[[
? > closed
伤害 > closed
治疗 > closed
流光 > DamageDone
凝霜 > DamageDone
雾行 > DamageDone
渡鸦 > DamageDone
余烬 > DamageDone
? > Actions
? > Actions
? > Deaths
? > DamageTaken
? > Deaths
查看战报 > Overview
看掉落 > loot]])
assert(Violations==0)

-- CASE A wipe is measured against the attempt before it, by the moment the raid began to fall
setup()
local boss=F.encounters[3341]
start(boss.name);advance(60);session(1,boss.name,60,20);finish(boss.name,0);advance(3)
local c=F.ui.glance
-- The first attempt has nothing to be measured against, and the box stands higher.
assert(c.shown and words(c.since)=="" and c.box.y==58)
start(boss.name);advance(90);session(2,boss.name,90,20)
for i,row in ipairs(Data[2][9].combatSources) do row.deathTimeSeconds=75+i end
finish(boss.name,0);advance(3)
assert(words(c.since)=="集中减员 01:16 · 上一次 01:02" and c.box.y==84 and c.facts.text=="01:30  ·  第 2 次")
assert(words(c.box.head)=="01:16–01:18 · 3 人阵亡")
-- A kill is not compared. It is over.
start(boss.name);advance(90);session(3,boss.name,90,20);finish(boss.name,1);advance(3)
assert(words(c.since)=="" and c.result.caption.text=="击杀")

-- CASE The fallen stand in their order on one line, on a second one when it is too short
setup()
local boss=F.encounters[3341]
local c
local function wipe(sid,names,mine)
    start(boss.name);advance(100);session(sid,boss.name,100,20)
    local list=Data[sid][9].combatSources
    while #list>#names do table.remove(list) end
    for i,row in ipairs(list) do row.name,row.isLocalPlayer=names[i],i==mine end
    finish(boss.name,0);advance(3)
    c=F.ui.glance
    assert(c.shown and F.current.id==sid)
    local out,right={},0
    for i,part in ipairs(c.order) do
        assert(part.name:IsVisible()==(i<=#names) and part.arrow:IsVisible()==(i>1 and i<=#names))
        if part.name:IsVisible() then
            assert(part.name.x>=right and part.name.x+part.name.w<=c.falls.w and part.name.y==c.order[1].name.y)
            right=part.name.x+part.name.w
            out[i]=part.name.text
        end
    end
    -- Beside the label, or below it. The number of all is never covered.
    if #names>0 then assert(c.order[1].name.y==4 and right<=c.count.x or c.order[1].name.y==24) end
    return c.falls.shown and c.lead.text.." "..table.concat(out," ").." "..c.count.text..(c.me.shown and " +" or "") or "",c.falls.h,right
end
local line,tall=wipe(1,{"流光","凝霜","余烬"})
assert(line=="最先阵亡 流光 凝霜 余烬 共 3 人" and tall==28)
line,tall=wipe(2,{"流光","凝霜","余烬"},2)
assert(line=="最先阵亡 流光 凝霜 余烬 共 3 人 +" and c.me.x>c.order[2].name.x and c.me.x<c.order[3].name.x)
line,tall=wipe(3,{"奥术光辉守护者","永恒之井的牧师","月光林地的德鲁伊"})
assert(line=="最先阵亡 奥术光辉守护者 永恒之井的牧师 月光林地的德鲁伊 共 3 人" and tall==48,line..tall)
-- Names that fill more than a whole line give way evenly instead of pushing the last one out.
local long=("王"):rep(16)
line,tall=wipe(4,{long,long,long})
assert(tall==48 and math.abs(c.order[1].name.w-c.order[3].name.w)<.01 and c.order[3].name.x+c.order[3].name.w<=c.falls.w-11)
assert(wipe(5,{"流光"})=="最先阵亡 流光 共 1 人" and words(c.box.head):find("流光",1,true)==nil)
-- Nobody died: no line about them, and nothing below the box is left hanging.
line=wipe(6,{})
assert(line=="" and words(c.box.head)=="无人阵亡" and c.open.y-c.mine.lines[4][1].y<40 and c.mine.head.y-c.box.y-c.box.h<20)

-- CASE Hidden names stay hidden on both cards
setup()
F.db.hideNames=true
local boss=F.encounters[3341]
local function clean()
    for _,region in ipairs(UIObjects) do
        if region:IsVisible() then assert(not ((region.text or "").." "..(region.tip or "")):find("Test",1,true),region.text) end
    end
end
start(boss.name);advance(60);session(1,boss.name,60,20);finish(boss.name,0);advance(3)
local c=F.ui.glance
assert(c.shown and c.falls.shown and c.order[1].name.text~="" and not c.me.shown);clean()
start(boss.name);advance(60);session(2,boss.name,60,20);finish(boss.name,1);advance(3)
assert(c.shown and c.rows[1].name.text~="" and words(c.fall.who):find("最先阵亡",1,true));clean()

-- CASE The card has the way to the player's own mana, and none for a class without a mana bar
setup()
local m=manaPull("Hydra")
finish("Hydra",0);advance(3)
local c=F.ui.glance
assert(c.shown and F.personalMana.latest)
-- After a wipe a line of its own with every use, after a kill a short link beside the length.
assert(c.mana.shown and c.mana.w==298 and c.mana.label.text=="我的回蓝" and c.mana.next.shown)
assert(words(c.uses)=="2 1 4 1 1",words(c.uses))
click(c.mana)
assert(F.ui.view=="mana" and F.pages.mana.frame.mine.shown and not c.shown)
F.ui.root:Hide()

-- CASE The line about the own mana has up to six uses, and the last ones go where it is too short
setup()
local boss=F.encounters[3341]
start(boss.name);advance(60);session(1,boss.name,60,20);finish(boss.name,0);advance(3)
local c=F.ui.glance
local function line(rows)
    c.personal={rows=rows};F.draw()
    local shown=0
    for _,ic in ipairs(c.uses.icons) do
        if ic.tex.shown then
            shown=shown+1
            assert(ic.tex.x>c.mana.label.x+c.mana.label.w,"the uses run into the label")
        end
    end
    return shown..": "..words(c.uses)
end
local record=F.sample().personal
assert(line((record[1] or record).rows)=="5: 1 1 ≈1 3 1")
local rows={}
for i=1,8 do rows[i]={id=17531,count=100+i} end
assert(line(rows)=="3: 101 102 103",line(rows))
F.kit.measure=function(text) return #text*3 end
assert(line(rows)=="6: 101 102 103 104 105 106",line(rows))

-- CASE After a kill the way to the own mana stands beside the length of the fight
setup()
local m=manaSurface()
start("月蚀女祭司");advance(2);manaCast(17531,"a");advance(58)
session(1,"月蚀女祭司",60,20);finish("月蚀女祭司",1);advance(3)
local c=F.ui.glance
assert(c.shown and c.result.caption.text=="击杀" and c.mana.shown and not c.mana.next.shown and words(c.uses)=="")
assert(c.mana.x+c.mana.w<=c.w and c.mana.x>=c.facts.x+c.facts.w and c.mana.y==27)
click(c.mana);assert(F.ui.view=="mana")

-- CASE The spell on a kill's card is cut only where the name before it needs the room
setup()
local boss,spell=F.encounters[3341],"Lluvia estelar"
local function line(n,name)
    start(boss.name);advance(80);session(n,boss.name,80,20)
    for _,recap in pairs(Recaps) do for _,e in ipairs(recap) do e.spellName=spell end end
    local list=Data[n][9].combatSources
    list[1].name=name
    for i=#list,2,-1 do list[i]=nil end
    finish(boss.name,1);advance(3)
    local b=F.ui.glance.fall
    local function part(flow)
        local last
        for _,w in ipairs(flow.words) do if w.shown and w.text~="" then last=w end end
        return last
    end
    local who,hit=part(b.who),part(b.hit)
    assert(who.text==name and hit.text==spell and who.x+who.w<b.hit.icons[1].tex.x,name)
    return F.kit.measure(name,12)<=who.w,F.kit.measure(spell,12)<=hit.w
end
local name,whole=line(1,"Bruma")
assert(name and whole,"room for both")
-- A long name gets what the spell leaves above its share.
name,whole=line(2,"Escarchadora")
assert(not whole and F.ui.glance.fall.hit.total<=110.5)

-- CASE The bars on a kill's card begin after the longest name it shows
setup()
local boss,K=F.encounters[3341],F.kit
local function card(n,place)
    start(boss.name);advance(80);session(n,boss.name,80,20)
    Data[n][0].combatSources[place].name="Escarchadora"
    finish(boss.name,1);advance(3)
    local rows=F.ui.glance.rows
    for _,b in ipairs(rows) do
        assert(b.start==rows[1].start and b.bar.x==b.start and b.name.x+b.name.w<b.start and b.track.x+b.track.w<=b.cells[1].x)
        assert(b.name.w>=K.measure(b.name.text,12),b.name.text)
    end
    return rows[1].start
end
local near=card(1,8)
assert(F.ui.glance.rows[5].name.text=="Test5" and card(2,3)>near and F.ui.glance.rows[3].name.text=="Escarchadora")

-- CASE A warrior sees nothing about mana on the card, the start page or the introduction
Newcomer=true
UnitPowerMax=function() return 0 end
function UnitClass() return "战士","WARRIOR",1 end
function UnitClassBase() return "WARRIOR" end
setup();F.open()
assert(F.personalMana.noMana())
local u=F.ui
local function silent()
    for _,region in ipairs(UIObjects) do
        if region.text and region:IsVisible() then assert(not region.text:find("我的回蓝",1,true) and not region.text:find("回蓝记录",1,true),region.text) end
    end
end
silent();click(F.pages.intro.frame.done);silent()
u.root:Hide()
start("月蚀女祭司");advance(60);session(1,"月蚀女祭司",60,20);finish("月蚀女祭司",0);advance(3)
assert(u.glance.shown and not u.glance.mana.shown);silent()

-- CASE The line at the foot of a kill's card shows how long it stays
setup()
start("月蚀女祭司");advance(60);session(1,"月蚀女祭司",60,20);finish("月蚀女祭司",1);advance(1)
local c=F.ui.glance
local function left() c.scripts.OnUpdate(c);return c.left.w end
local whole=left()
assert(c.track.shown and c.left.shown and whole>c.track.w*.9 and c.left.y+c.left.h<=c.h and c.left.y==c.track.y)
advance(7);local half=left()
assert(half<whole*.6 and half>whole*.3)
-- Under the pointer it never falls below five seconds.
c.IsMouseOver=function() return true end
advance(6);assert(left()>=c.track.w*5/15-.01)
c.IsMouseOver=nil
advance(5.2);assert(not c.shown)
-- A wipe has no such line: its card stays.
start("月蚀女祭司");advance(60);session(2,"月蚀女祭司",60,20);finish("月蚀女祭司",0);advance(1)
assert(c.shown and not c.left.shown and not c.track.shown)
advance(600);assert(c.shown)
click(c.close);assert(not c.shown)

-- CASE A sentence that is too long for its line breaks where the thought ends
setup()
local K=F.kit
local cut=K.clauses
local function lines(text,width) return (cut(text,width,12):gsub("\n","|")) end
local wide=K.measure("甲乙丙丁戊己庚，",12)
assert(lines("甲乙丙",wide)=="甲乙丙")
assert(lines("甲乙丙丁戊，己庚辛壬",wide)=="甲乙丙丁戊，|己庚辛壬")
-- The last comma at which both parts fit, so that the first line is the fuller one.
assert(lines("甲乙，丙丁，戊己庚辛",wide)=="甲乙，丙丁，|戊己庚辛")
-- No place at which both fit: the text stays whole and the client breaks it.
local long=("甲"):rep(30)
assert(lines(long.."，乙",wide)==long.."，乙")
assert(lines("Move away at once. Then heal the tank.",K.measure("Move away at once. Then",12))=="Move away at once. |Then heal the tank.")

-- CASE English glance cards have no Chinese on them
setup()
local boss=F.encounters[3341]
local c
local function plain()
    c=F.ui.glance
    assert(c.shown)
    for _,region in ipairs(UIObjects) do
        if region.text and region:IsVisible() and region.text~="Starfall" then assert(not region.text:find("[\228-\233][\128-\191][\128-\191]"),region.text) end
    end
end
start(boss.name);advance(60);session(1,boss.name,60,20);finish(boss.name,0);advance(3)
plain()
assert(c.result.caption.text=="Wipe" and c.lead.text=="First deaths" and c.count.text=="3 in all" and c.open.caption.text=="View report")
start(boss.name);advance(60);session(2,boss.name,60,20)
Data[2][9].combatSources[1].deathTimeSeconds=70
finish(boss.name,0);advance(3)
plain();assert(words(c.since):find("^Death cluster") and words(c.since):find("Previous",1,true))
start(boss.name);advance(60);session(3,boss.name,60,20);finish(boss.name,1);advance(3)
plain();assert(c.result.caption.text=="Kill" and c.loot.caption.text=="See loot" and words(c.fall.who):find("First",1,true))
