-- A directory of instances and a history of their bosses. All inputs below
-- go through the same controls, encounter events and client API as the game.

-- CASE Thirty unrelated segments open on the directory and never request a single member row
local reads=0
for _,key in ipairs({"GetCombatSessionFromID","GetCombatSessionSourceFromID","GetCombatSessionFromType"}) do
    C_DamageMeter[key]=function() reads=reads+1; return {} end
end
local names={"未知目标","黑棘邪教徒","黑棘专家","战斗","野息奇美洛克","夜刃豹守卫","(!) Azuregos"}
for id=1,30 do session(id,names[id%#names+1],8+id,2) end
setup();advance(35)
local cmd,u=SlashCmdList.FOREVERLENS,F.ui
cmd("")
local h=F.pages.home.frame
assert(u.view=="home" and h:IsVisible() and u.nav.home.line.shown and not u.recent.shown)
assert(h.hero.title.text=="你的副本战报" and h.hero.main.caption.text=="看示例战报" and not h.hero.badge.shown)
assert(not F.current and #F.history==0 and not next(F.cache) and not next(F.db.fights) and not next(F.db.pulls))
assert(F.known[1] and F.known[30])
click(u.nav.evening)
local l=F.pages.evening.frame
assert(l.blank:IsVisible() and l.blank.title.text=="还没有首领战记录" and not l.card.shown)
click(l.reload);click(l.blank.home);click(u.nav.report)
assert(F.sections.Start.frame:IsVisible() and not u.report.shown)
click(u.mark);cmd("review");cmd("fights");advance(30)
assert(not F.current and reads==0 and not u.glance)
for _,o in ipairs(UIObjects) do
    if o:IsVisible() and o.text then
        assert(not o.text:find("未知目标") and not o.text:find("黑棘") and not o.text:find("这一场暂时读不出来"))
    end
end

-- CASE World bosses, arenas, battlegrounds and scenarios leave neither pulls nor analysis
setup()
local reads=0
local before=F.snapshot
F.snapshot=function(...) reads=reads+1;return before(...) end
local name=F.encounters[3341].name
for i,zone in ipairs({"none","pvp","arena","scenario","none"}) do
    Zone,InstanceID=zone,i
    local id=i==1 and 9999 or 3341
    local who=i==1 and "Azuregos" or name
    Combat=true;fire("PLAYER_REGEN_DISABLED")
    fire("ENCOUNTER_START",id,who,1,20)
    assert(not F.encounter)
    advance(51);session(i,who,51,20)
    fire("ENCOUNTER_END",id,who,1,20,1)
    Combat=false;fire("PLAYER_REGEN_ENABLED");advance(12)
    assert(not F.pending and not F.unlinked and not F.current and not F.ui.glance)
end
Zone,InstanceID="raid",2981
fire("ZONE_CHANGED_NEW_AREA");advance(9);F.refresh(true);F.open("evening")
assert(#F.db.fights==0 and #F.db.pulls==0 and #F.history==0 and not next(F.cache) and reads==0)
assert(F.pages.evening.frame.blank:IsVisible())

-- CASE An encounter belongs to its starting zone even when the player ports before the end event
setup()
local id,name=9998,"Archivist"
fire("ENCOUNTER_START",id,name,1,5)
advance(50);Zone,InstanceID="party",329
fire("ENCOUNTER_END",id,name,1,5,1);advance(8)
assert(not F.pending and #F.db.pulls==0)
fire("ENCOUNTER_START",id,name,1,5)
advance(50);session(1,name,50,5);Zone,InstanceID="none",0
fire("ENCOUNTER_END",id,name,1,5,1);advance(8)
assert(F.current.result=="kill" and F.current.kind=="party" and F.current.map==329)
assert(F.db.pulls[1].map==329 and F.db.fights[1].kind=="party")
F.open()
local h=F.pages.home.frame
assert(h.tiles[1].zone==F.zones["329"] and h.hero.title.text==name)
click(h.tiles[1])
local v=F.pages.evening.frame
assert(v.fight.index==1 and v.scope.shown and v.boss.zone==F.zones["329"])
click(v.filter.items[2]);assert(v.blank.shown and not v.scope.shown)
click(v.blank.main);assert(not v.blank.shown and v.fight.index==1)

-- CASE Trash in an instance is never inspected, including a segment of exactly the boss duration
Zone,InstanceID="party",329
local ids={}
for _,api in ipairs({"GetCombatSessionFromID","GetCombatSessionSourceFromID"}) do
    local old=C_DamageMeter[api]
    C_DamageMeter[api]=function(id,...) ids[id]=true;return old(id,...) end
end
setup()
local name=F.encounters[478].name
for i=1,4 do
    Combat=true;fire("PLAYER_REGEN_DISABLED")
    if i==2 then fire("ENCOUNTER_START",478,name,1,5) end
    advance(72);session(i,i==2 and name or i==3 and "未知目标" or "看守",72,5)
    if i==2 then fire("ENCOUNTER_END",478,name,1,5,0) end
    Combat=false;fire("PLAYER_REGEN_ENABLED");advance(10)
end
F.open("home")
local h=F.pages.home.frame
assert(#F.history==1 and F.current.id==2 and F.current.kind=="party" and F.current.result=="wipe")
assert(h.tiles[1].progress.pulls==1 and h.tiles[1].progress.kills==0 and h.hero.main.index==1)
click(h.hero.main);assert(F.ui.view=="report" and F.current.id==2 and F.tab=="Overview")
assert(not F.ui.report.count.shown and not F.ui.report.older.enabled and not F.ui.report.newer.enabled)
assert(ids[2] and not ids[1] and not ids[3] and not ids[4])

-- CASE The gold mark and the first-use help return to the directory without entering a sample into history
Newcomer=true;setup()
local cmd,u=SlashCmdList.FOREVERLENS,F.ui
cmd("")
assert(u.view=="intro" and u.nav.home.here.shown)
click(u.mark)
local h=F.pages.home.frame
assert(u.view=="home" and u.intro.shown and F.account.seen and not F.pages.intro.frame.shown)
click(u.intro);click(F.pages.intro.frame.done)
assert(h:IsVisible())
click(h.hero.main);assert(F.demo and u.view=="report" and F.current.stats)
click(u.state);assert(not F.demo and u.view=="home" and not F.current)
click(h.hero.more);assert(u.view=="settings" and not h:IsVisible() and u.settings:IsVisible())
click(u.mark);assert(not u.menu and h:IsVisible())
click(u.nav.evening)
local l=F.pages.evening.frame
click(l.blank.main);click(u.state)
assert(u.view=="evening" and l.blank:IsVisible() and not F.demo)
click(l.blank.main);click(u.mark)
assert(u.view=="home" and not F.demo and not next(F.db.pulls) and not next(F.db.fights))
click(u.nav.report);click(u.close);click(u.mini)
assert(u.view=="home" and not u.recent.shown)
for _,alias in ipairs({"home","首页","首頁","主页","主頁"}) do
    cmd("场次");assert(u.view=="evening")
    cmd(alias);assert(u.view=="home" and u.nav.home.line.shown)
end

-- CASE All 29 dungeons are reachable once, both wings are distinct, and navigation reuses its frames
setup();F.open()
local h=F.pages.home.frame
assert(#h.raids==3 and h.raids[2].zone==F.zones["2981"] and not h.prev.enabled)
assert(h.tiles[2].zone==F.zones["229"] and h.tiles[3].zone==F.zones["229-upper"])
local n,seen,made=0,{},#UIObjects
for i=1,5 do
    assert(h.number==i and h.count.text==i.." / 5")
    for _,b in ipairs(h.tiles) do
        if b.shown then
            assert(b.enabled and not b.zone.raid and not seen[b.zone] and not b.progress and b.name.text==b.zone.name)
            seen[b.zone],n=true,n+1
            assert(b.scene.tex.iconID==b.zone.texture)
        end
    end
    wheel(h.grid,-1)
end
assert(n==29 and not h.next.enabled and h.number==5 and not h.tiles[6].shown)
for i=1,4 do click(h.prev) end
assert(not h.prev.enabled and h.tiles[6].shown)
for i=1,15 do
    click(h.next);click(F.ui.theme);click(h.prev);click(F.ui.theme)
end
assert(#UIObjects==made and not F.db.light)
click(h.tiles[3]);assert(F.ui.view=="guide" and F.ui.book.zone==F.zones["229-upper"])
click(F.ui.mark);F.db.guide=false;F.draw()
click(h.raids[2]);assert(F.ui.view=="loot" and F.ui.book.zone==F.zones["2981"])
click(F.ui.mark);F.db.loot=false;F.draw()
assert(not h.tiles[1].enabled and not h.tiles[1].arrow.shown and h.hero.main.enabled)

-- CASE The latest boss, not the previous selection, determines the banner and progress never double counts
Zone,InstanceID="raid",2981
setup()
local name=F.encounters[3341].name
for id=1,3 do
    start(name);advance(71);session(id,name,71,20);finish(name,id==1 and 0 or 1);advance(8)
end
local id,other=3349,F.encounters[3349].name
Combat=true;fire("PLAYER_REGEN_DISABLED");fire("ENCOUNTER_START",id,other,1,20)
advance(81);session(4,other,81,20)
fire("ENCOUNTER_END",id,other,1,20,0);Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
F.open("Overview");F.select(4)
click(F.ui.mark)
local h=F.pages.home.frame
assert(F.current.id==1 and h.hero.title.text==other and h.hero.badge.caption.text=="未击杀")
assert(h.raids[2].progress.kills==1 and h.raids[2].progress.pulls==4 and h.raids[2].track[13].shown)
assert(not h.raids[1].track[1].shown and h.hero.main.index==1)
click(h.hero.main);assert(F.current.id==4 and F.ui.view=="report")
click(F.ui.mark);click(h.raids[2])
local l=F.pages.evening.frame
assert(l.scope.shown and l.count.text=="共 4 场" and l.fight.index==1)
click(l.filter.items[4])
assert(l.count.text=="共 2 场" and not l.scope.shown and not listed():find("击杀 01:11",1,true))
assert(words(l.summary):find("已击杀 0",1,true) and words(l.summary):find("开怪 2 次",1,true),words(l.summary))
click(F.ui.nav.evening);assert(l.count.text=="共 4 场" and not l.scope.shown)

-- CASE Entering another dungeon prioritises its guide, leaving restores the recent raid
Zone,InstanceID="raid",2981
setup()
local name=F.encounters[3341].name
start(name);advance(95);session(1,name,95,20);finish(name,1);advance(7)
F.open("home")
local h=F.pages.home.frame
assert(h.hero.title.text==name and h.hero.badge.shown)
Zone,InstanceID="party",289
fire("ZONE_CHANGED_NEW_AREA");advance(8)
assert(h.hero.title.text==F.zones["289"].name and h.tiles[1].zone==F.zones["289"])
assert(not h.hero.badge.shown and h.hero.main.caption.text=="首领攻略" and h.raids[2].progress.kills==1)
click(h.hero.main);assert(F.ui.view=="guide" and F.ui.book.zone==F.zones["289"])
click(F.ui.mark);click(h.raids[2])
local l=F.pages.evening.frame
click(l.filter.items[3])
assert(l.blank.shown and l.blank.tiles[1].zone==F.zones["289"] and not F.pages.evening.subtitle())
click(l.blank.main);assert(not l.blank.shown and l.fight.index==1)
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(8);click(F.ui.mark)
assert(h.hero.title.text==name and h.hero.main.caption.text=="查看战报" and F.current.id==1)

-- CASE The sparse list previews only the selected cached boss and respects privacy and combat
setup()
local name=F.encounters[3341].name
for i=1,2 do
    start(name);advance(68);session(i,name,68,5+i);finish(name,i-1);advance(8)
end
F.open("evening")
local v=F.pages.evening.frame
assert(v.preview:IsVisible() and v.area.shown and v.preview.DamageDone.rows[1].name.text=="Test1")
click(v.rows[2])
assert(v.fight.index==2 and v.preview.DamageDone.rows[1].row.amount==6000 and F.current.id==2)
F.db.hideNames=true;F.draw()
assert(not v.preview.DamageDone.rows[1].name.text:find("Test") and not v.preview.HealingDone.rows[1].tip:find("Test"))
local reads=ApiCalls
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(not v.preview:IsVisible() and not v.open.enabled and ApiCalls==reads)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(7)
click(v.preview.DamageDone.rows[1])
assert(F.ui.view=="report" and F.current.id==1 and F.tab=="DamageDone" and F.ui.focus)

-- CASE A generic client label stays raw for matching but never replaces an identified boss in the header
Zone,InstanceID="raid",2981
setup()
local name=F.encounters[3341].name
start(name);advance(60);session(0,"(!) 未知目标",60,20);finish(name,1);advance(8)
assert(F.db.fights[1].name=="未知目标" and F.db.fights[1].id==0 and F.ui.glance.name.text==name)
F.open("report")
assert(F.current.id==0 and F.ui.report.name.text==name and F.ui.report.badge.shown)
session(1,"(!) 未知目标",15,2);F.refresh(true);click(F.ui.mark)
assert(#F.history==1 and not F.cache[1] and F.pages.home.frame.hero.title.text==name and F.ui.recent.tip:find(name,1,true))

-- CASE The directory derives old raid and dungeon fights from known maps and encounters, without mutating legacy data
local now=1798340400
function time() return now end
ForeverLensDB={pulls={
    {n=1,encounter=3341,result="kill",when=now-240,length=93,at="21:38"},
    {n=2,encounter=9601,name="Unknown keeper",result="wipe",map=329,when=now-180,length=66,at="21:39"},
    {n=3,encounter=9602,name="Azuregos",result="kill",map=1,when=now-120,length=81,at="21:40"},
    {n=4,encounter=3341,result="wipe",reset=true,map=2981,when=now-60,length=1,at="21:41"},
}}
setup();F.open()
local h=F.pages.home.frame
assert(#F.db.pulls==4 and not F.current and h.hero.title.text=="Unknown keeper")
assert(h.raids[2].progress.pulls==1 and h.raids[2].progress.kills==1 and h.tiles[1].progress.pulls==1)
click(h.hero.main)
local l=F.pages.evening.frame
assert(l.scope.shown and l.gone.shown and not l.open.shown and l.count.text=="共 1 场")
click(l.scope)
assert(not l.scope.shown and l.count.text=="共 2 场" and not listed():find("Azuregos"))
assert(#F.db.pulls==4 and F.db.pulls[3].name=="Azuregos")

-- CASE A later world boss or a reset cannot bury the last archived dungeon
local now=1798340400
function time() return now end
ForeverLensDB={pulls={
    {n=1,encounter=478,result="kill",map=329,when=now-36000,length=81,size=5},
    {n=2,encounter=9601,name="Azuregos",result="kill",map=1,when=now-180,length=55},
    {n=3,encounter=3341,result="wipe",reset=true,map=2981,when=now-60,length=1},
}}
setup();F.open()
local h=F.pages.home.frame
local boss=F.encounters[478]
assert(h.hero.title.text==boss.name and h.hero.main.caption.text=="首领战记录")
click(h.hero.main)
local v=F.pages.evening.frame
assert(v.boss.boss==boss and v.gone.shown and v.guide:IsVisible() and v.loot:IsVisible())
assert(not v.preview:IsVisible() and #F.db.pulls==3 and not F.current)
click(v.guide);assert(F.ui.view=="guide" and F.ui.book.boss==boss)
click(F.ui.mark);click(h.hero.main);click(v.loot)
assert(F.ui.view=="loot" and F.ui.book.boss==boss)
click(F.ui.mark);F.db.loot=false;click(h.hero.main)
assert(v.guide:IsVisible() and v.guide:GetWidth()==392 and not v.loot:IsVisible())

-- CASE Home keeps an unreadable segment in the list, with a way to refresh and recover
Zone,InstanceID="raid",2981
setup()
local name=F.encounters[3341].name
session(1,name,57,0);Data[1][9].combatSources={}
F.refresh(true);F.open("home")
local h=F.pages.home.frame
click(h.hero.main)
local v=F.pages.evening.frame
assert(F.ui.view=="evening" and v.scope.shown and not v.open.enabled and v.count.text:find("暂时读不出来"))
assert(v.guide:IsVisible() and v.loot:IsVisible() and not v.preview:IsVisible())
click(F.ui.mark)
assert(h.hero.main.caption.text=="首领战记录" and h.hero.more.caption.text=="刷新统计")
Sessions={};session(1,name,57,5);click(h.hero.more)
assert(h.hero.main.caption.text=="查看战报")
click(h.hero.main)
assert(F.ui.view=="report" and F.current.id==1 and F.current.people==5)

-- CASE A meter outage in a dungeon takes priority over the normal guide shortcut
Zone,InstanceID="party",329
local old=C_DamageMeter.GetAvailableCombatSessions
C_DamageMeter.GetAvailableCombatSessions=function() end
setup();F.open()
local h=F.pages.home.frame
assert(F.hint and h.hero.main.caption.text=="刷新统计" and h.hero.more.caption.text=="看示例战报")
C_DamageMeter.GetAvailableCombatSessions=old
click(h.hero.main)
assert(not F.hint and h.hero.title.text==F.zones["329"].name and h.hero.main.caption.text=="首领攻略")

-- CASE There is no secret or combat data read when going home and leaving a sample
setup();F.open()
local h=F.pages.home.frame
click(h.hero.main)
local reads=ApiCalls
Combat=true;fire("PLAYER_REGEN_DISABLED")
click(F.ui.mark)
assert(not F.demo and F.ui.view=="home" and not h.hero.main.enabled and ApiCalls==reads)
click(F.ui.nav.evening)
assert(not F.pages.evening.frame.blank.main.enabled and ApiCalls==reads)
click(F.ui.mark)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
assert(h.hero.main.enabled and not F.current and not F.demo and Violations==0)
