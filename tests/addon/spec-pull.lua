-- The course of a boss fight as the client tells it: what happens at the start, without an end,
-- with two at once, and after a pull that was none. All fights here are invented.

-- CASE Every input box gives the keys back when a fight begins
assert(C_AddOns.LoadAddOn("ForeverLens_Journal") and C_AddOns.LoadAddOn("ForeverLens_BiS"))
setup()
raidSession(1,104,3);F.refresh(true)
local u=F.ui
-- Every page and every popover once, so that no box is missing here that a player can meet.
local cmd=SlashCmdList.FOREVERLENS
for _,word in ipairs({"home","fights","review","enemies import","mana me","mana team","spirits","guide","loot","bis","talents","settings","lab"}) do
    cmd(word);if u.menu then F.closeMenu() end
end
F.pages.intro.open(true)
F.openGuide("3341")
for name in pairs(F.menus) do u.clip="x";F.toggleMenu(name);F.closeMenu() end
for name,page in pairs(F.pages) do assert(page.frame or name=="start",name) end
local boxes={}
for _,o in ipairs(UIObjects) do if o.kind=="EditBox" then boxes[#boxes+1]=o end end
-- The search, the brief guide, two imports, wild spirits, the line for the chat and the addresses.
assert(#boxes>=6+#F.links,#boxes)
for i,box in ipairs(boxes) do
    box:SetFocus();assert(box.focused)
    if i%2==0 then Combat=true;fire("PLAYER_REGEN_DISABLED") else fire("ENCOUNTER_START",3341,"Eclipse",242,20) end
    assert(not box.focused,"box "..i)
    fire("ENCOUNTER_END",3341,"Eclipse",242,20,0);Combat=false;fire("PLAYER_REGEN_ENABLED");advance(9)
end

-- CASE A choice with the mouse gives the keys back, and what was searched for stays
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot={[3341]={8100}}
F.items={[8100]={70000,4,"月影法杖","Staff of the Moonshadow"}}
SlashCmdList.FOREVERLENS("loot")
local j,p,book=F.ui.journal,F.ui.loot,F.ui.book
local box=j.search.search
box:SetFocus();box:SetText("月蚀")
click(j.rows[1])
assert(not box.focused and box.text=="月蚀" and book.boss.encounter==3341)
box:SetFocus();click(p.rows[1]);assert(not box.focused)
-- A shift-click writes into the box, so that keeps them.
function IsShiftKeyDown() return true end
function GetItemInfo(id) return "物品"..id,"|cffa335ee|Hitem:"..id..":0:0:0:0|h[月影法杖]|h|r" end
box:SetFocus();click(p.rows[1])
assert(box.focused and box.text=="月影法杖")
IsShiftKeyDown=nil
click(j.zones);click(F.ui.zones.items[2])
assert(not box.focused and box.text=="" and book.zone==F.guideZones[2])

-- CASE A boss that never reports its end gives the pages back and counts as a kill
Zone,InstanceID="party",329
setup()
local boss=F.encounters[3760]
squad(5)
session(1,"看守",40,5);fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,1);advance(4)
engage(3760,boss.name,5)
assert(F.locked() and #F.db.pulls==0)
advance(54);session(2,boss.name,54,5);combat(false)
-- No end event comes, and both restrictions stay on. The result is known at once, not after minutes.
advance(4)
local r=F.db.pulls[1]
assert(#F.db.pulls==1 and r.result=="kill" and r.inferred and r.encounter==3760 and r.length==54 and not r.reset)
assert(Held[1] and Underway and not F.locked() and F.locked(true))
assert(told(boss.name)=="亚雷恩和索托斯 · 击杀（推定） 00:54",told(boss.name))
local c=F.ui.glance
assert(c.shown and c.result.caption.text=="击杀（推定）" and F.current.id==2 and F.current.inferred and #F.current.stats.DamageDone.rows==5)
assert(F.db.fights[1].inferred and F.db.fights[1].result=="kill" and F.db.fights[1].pull==r.n)
F.open()
assert(not F.ui.state.shown and F.ui.lock.text=="")
-- Trash locks the pages while it is fought, and not ten seconds longer.
combat(true);assert(F.locked() and F.ui.lock.text=="战斗中")
advance(20);combat(false);advance(.5);assert(not F.locked())
-- The next boss is a fight again, with an end like any other.
local next=F.encounters[479]
engage(479,next.name,5);assert(F.locked());advance(40)
combat(false);advance(4);assert(F.locked() and #F.db.pulls==1)
conclude(479,next.name,5,1);advance(1)
assert(#F.db.pulls==2 and F.db.pulls[2].result=="kill" and not F.db.pulls[2].inferred and F.db.pulls[2].length==47 and not F.locked())
-- What is saved is the same after the next login.
local list=F.pulls.load(F.db.pulls)
assert(list[1].inferred and list[1].result=="kill" and not list[2].inferred)
ForeverLensDB=F.setup(ForeverLensDB)
assert(F.db.fights[1].inferred and F.db.fights[1].result=="kill")

-- CASE Whoever runs back after a wipe makes no kill of it, and a member who died earlier is no reason against one
Zone,InstanceID="party",329
setup()
local boss=F.encounters[3760]
local team=squad(5)
engage(3760,boss.name,5);advance(60);session(1,boss.name,60,5)
for _,m in ipairs(team) do m.dead=true end
Dead=true;combat(false);advance(3)
local r=F.db.pulls[1]
assert(#F.db.pulls==1 and not r.result and not r.inferred and not F.locked())
-- Everybody is back and alive. The pull stays without a result, and no line and no card tells of it.
for _,m in ipairs(team) do m.dead=false end
Dead=false;advance(60)
assert(#F.db.pulls==1 and not r.result and told(boss.name)=="" and not (F.ui.glance and F.ui.glance.shown))
assert(#F.history==1 and not F.history[1].result and F.history[1].pull==r.n)
-- The player dies first and the others finish it. As long as they fight, nothing is decided.
engage(3760,boss.name,5);advance(20);Dead=true;Combat=false;fire("PLAYER_REGEN_ENABLED");advance(30)
assert(F.encounter and F.locked() and #F.db.pulls==1)
session(2,boss.name,50,5)
for _,m in ipairs(team) do m.combat=false end
advance(4)
r=F.db.pulls[2]
assert(r.result=="kill" and r.inferred and r.length>=50 and r.length<=57 and F.pulls.attempt(2)==2 and not F.locked())
assert(told(boss.name):find("^亚雷恩和索托斯 · 击杀（推定） 00:%d%d$"))
-- Released and out of sight of the others, nobody can say how it ended.
engage(3760,boss.name,5);advance(30);Dead=true;Combat=false;fire("PLAYER_REGEN_ENABLED")
for _,m in ipairs(team) do m.away=true end
advance(15)
assert(#F.db.pulls==3 and not F.db.pulls[3].result and not told(boss.name):find("\n") and not F.locked())

-- CASE The end of another boss that is not reported leaves a pull without a result, and a late end adds it
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local team=squad(20,true)
engage(3341,name,20);advance(120);session(1,name,120,20);combat(false)
-- The client may tell of the end some seconds after combat, so nobody decides before that.
advance(9);assert(F.encounter and F.locked() and #F.db.pulls==0)
advance(4)
assert(not F.encounter and not F.locked() and #F.db.pulls==1 and not F.db.pulls[1].result and F.db.pulls[1].length==123)
advance(3)
assert(F.current.id==1 and not F.current.result and F.current.stats and told(name)=="" and not F.ui.glance)
local cmd=SlashCmdList.FOREVERLENS
cmd("fights")
assert(listed()=="月蚀女祭司 — X",listed())
assert(F.pages.evening.frame.rows[1].cells[3].text=="—")
-- It is no wipe either, and it counts as an attempt.
local b=F.pulls.bosses(F.pulls.tonight())[1]
assert(b.kills==0 and b.wipes==0 and #b.pulls==1 and F.pulls.attempt(1)==1)
F.ui.root:Hide()
conclude(3341,name,20,0);advance(3)
assert(#F.db.pulls==1 and F.db.pulls[1].result=="wipe" and F.db.pulls[1].length>123)
assert(F.current.id==1 and F.current.result=="wipe" and #F.history==1 and F.db.fights[1].result=="wipe" and #F.db.fights==1)
assert(told(name):find("^月蚀女祭司 · 未击杀 02:%d%d$") and F.ui.glance.shown)
cmd("fights");assert(listed()=="月蚀女祭司 未击杀 W",listed())
-- Its segment gone, the pull is still there without a result.
engage(3341,name,20);advance(40);combat(false);advance(20)
assert(#F.db.pulls==2 and not F.db.pulls[2].result and not told(name):find("\n"))
local saved=F.pulls.load(F.db.pulls)
assert(#saved==2 and saved[2].result==nil and saved[1].result=="wipe")
assert(#F.pulls.load({{n=1,encounter=3341,result="won",when=time()}})==0)

-- CASE What the client still hides after a fight without an end stays unread and breaks nothing
Zone,InstanceID="party",229
setup()
local boss=F.encounters[3761]
squad(5)
engage(3761,boss.name,5);advance(60);session(1,boss.name,60,5)
for _,metric in pairs(Data[1]) do
    metric.durationSeconds=SECRET
    for _,row in ipairs(metric.combatSources) do for key in pairs(row) do row[key]=SECRET end end
end
combat(false);advance(12)
assert(F.db.pulls[1].inferred and F.db.pulls[1].result=="kill" and not F.db.pulls[1].reset and F.db.pulls[1].length==60)
F.open("Overview");tab("DamageDone");tab("Deaths")
F.open("evening");assert(listed()=="莫尔·灰蹄 击杀（推定） 01:00 K",listed())
-- After a reload nobody remembers the fight, but the restriction is still there.
F.encounter,F.calm,F.pending,F.unlinked=nil,nil,nil,nil
fire("PLAYER_ENTERING_WORLD",false,true);assert(F.locked());advance(9);assert(F.locked())
advance(4);assert(not F.locked() and #F.db.pulls==1)
-- Outside it is lifted, and nothing is left of it.
Zone,InstanceID="none",0;lift();fire("PLAYER_ENTERING_WORLD",false,false);advance(3)
assert(not F.locked(true))

-- CASE All bosses of Stratholme are 20 of 20, with the one whose end nobody reports
Zone,InstanceID="party",329
setup()
squad(5)
for i,boss in ipairs(F.zones["329"].guide) do
    engage(boss.encounter,boss.name,5);advance(40);session(i,boss.name,40,5);combat(false)
    if boss.encounter~=3760 then conclude(boss.encounter,boss.name,5,1) end
    advance(20)
end
F.open("home")
local text={}
for _,o in ipairs(UIObjects) do if o.kind=="text" and o.text and o:IsVisible() then text[#text+1]=o.text end end
text=table.concat(text,"\n")
assert(#F.zones["329"].guide==20 and text:find("20 / 20",1,true),text)

-- CASE A pull by mistake half a minute before the real one says nothing, counts nothing and hides nothing
setup()
Zone,InstanceID="raid",3052
local name=F.encounters[3490].name
squad(20,true)
local cmd=SlashCmdList.FOREVERLENS
engage(3490,name,20);advance(325);session(1,name,328,20);conclude(3490,name,20,0);combat(false);advance(8)
assert(F.current.id==1 and F.current.result=="wipe" and F.ui.glance.shown and told(name)==name.." · 未击杀 05:28")
F.open("Overview")
-- Two minutes later somebody pulls and is out again within a second. Only a shot was fired.
local function mistake(id,seconds)
    Held[1],Held[5],Underway=true,true,true
    fire("ENCOUNTER_START",3490,name,242,20);advance(seconds)
    if id then
        session(id,name,seconds,20)
        for _,meta in ipairs(F.metrics) do Data[id][meta.index].combatSources=meta.key=="DamageDone" and {Data[id][0].combatSources[1]} or {} end
    end
    conclude(3490,name,20,0);advance(9)
end
advance(129)
for i,id in ipairs({2,false}) do
    mistake(id,.818)
    assert(F.ui.root.shown and F.current.id==1 and F.index==1 and #F.history==1 and not F.unlinked and not F.pending and not F.doubt)
    assert(told(name)==name.." · 未击杀 05:28" and not F.ui.glance.shown)
    assert(#F.db.pulls==1+i and F.db.pulls[1+i].reset and not F.pulls.attempt(1+i))
end
-- The real pull thirty-one seconds later is the second attempt, with the segment of its own.
advance(22)
F.ui.root:Hide()
engage(3490,name,20);advance(200);session(3,name,203,20);conclude(3490,name,20,1);combat(false);advance(8)
assert(F.current.id==3 and F.current.result=="kill" and F.pulls.attempt(4)==2 and F.ui.glance.shown)
assert(told(name)==name.." · 未击杀 05:28\n"..name.." · 击杀 03:23",told(name))
cmd("fights");assert(listed()==name.." 击杀 03:23 WK",listed())
assert(F.db.fights[#F.db.fights].id==3 and F.results[2].result=="wipe" and F.results[3].result=="kill")
-- As short, but somebody was hurt: an attempt like any other, and it is told a moment later.
F.ui.root:Hide()
Held[1]=true;fire("ENCOUNTER_START",3490,name,242,20);advance(7);combat(true);advance(.6)
session(4,name,7.6,20);conclude(3490,name,20,0);combat(false);advance(8)
assert(F.current.id==4 and F.current.result=="wipe" and F.pulls.attempt(5)==3 and F.ui.glance.shown)
assert(told(name):find("未击杀 00:07$"))

-- CASE A short pull is an attempt when somebody was hit or fell, whatever the raid did to the boss
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
squad(20,true)
-- Eight seconds, and which tables of the meter have a line afterwards. The desktop's suite holds the
-- same pulls (tests/analysis.test.ts), so that an attempt has one number on both ends.
local count=0
for i,case in ipairs({
    {false,"DamageDone"}, -- a shot at the boss
    {false,"DamageDone","HealingDone","Interrupts","Dispels"}, -- everything else a raid can do
    {true,"DamageDone","DamageTaken"},
    {true,"DamageDone","Absorbs"}, -- a shield took the hit
    {true,"DamageDone","Deaths"},
}) do
    engage(3341,name,20);advance(5);session(i,name,8,20)
    local has={}
    for n=2,#case do has[case[n]]=true end
    for _,meta in ipairs(F.metrics) do if not has[meta.key] then Data[i][meta.index].combatSources={} end end
    conclude(3341,name,20,0);combat(false);advance(9)
    if case[1] then count=count+1 end
    assert((F.db.pulls[i].reset==nil)==case[1] and F.pulls.attempt(i)==(case[1] and count or nil),"pull "..i)
    assert(select(2,told(name):gsub("未击杀",""))==count and #F.history==count,"told "..i)
end

-- CASE A raid that falls within seconds is a wipe, also when the meter has no numbers for it
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local team=squad(20,true)
-- Twelve seconds, everybody on their feet before. "fall" says who lies dead at the end.
local function short(id,fall)
    for _,m in ipairs(team) do m.dead,m.away,m.feigned=nil,nil,nil end
    Dead=false
    engage(3341,name,20);advance(9);fall()
    if id then session(id,"没见过的名字",12,20) end
    conclude(3341,name,20,0);combat(false)
end
local function lines() return select(2,told(name):gsub("未击杀 00:12","")) end
local function all() for _,m in ipairs(team) do m.dead=true end;Dead=true end
-- The meter is not there, its segment has a name nobody knows, or it comes seven seconds late.
for i,why in ipairs({"off","unknown","late"}) do
    Available=why~="off"
    short(why=="unknown" and i,all);advance(7)
    if why=="late" then session(i,name,12,20);fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,i) end
    advance(12)
    assert(#F.db.pulls==i and not F.db.pulls[i].reset and F.pulls.attempt(i)==i,why)
    assert(lines()==i and F.ui.glance.shown and F.history[1].result=="wipe" and F.current.result=="wipe",why)
    assert((F.current.id==i)==(why=="late"),why)
end
-- After the next login they are attempts as well.
for _,r in ipairs(F.pulls.load(F.db.pulls)) do assert(not r.reset) end
-- One member is enough. Nobody fell when somebody lay dead before that or lies dead somewhere else, and
-- when the hunter who shot by mistake only plays dead.
short(false,function() team[3].dead=true end);advance(20)
assert(F.pulls.attempt(4)==4 and lines()==4)
for i,fall in ipairs({function() end,function() team[5].dead,team[5].away=true,true end,function() team[6].dead,team[6].feigned=true,true end}) do
    short(false,fall);advance(20)
    assert(F.db.pulls[4+i].reset and not F.pulls.attempt(4+i) and lines()==4,"reset "..i)
end
team[6].feigned=nil
fire("ENCOUNTER_START",3341,name,242,20);advance(8);conclude(3341,name,20,0);advance(20)
assert(F.db.pulls[8].reset and lines()==4)

-- CASE The wipe that is still being read outlives a pull by mistake right after it
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
start(name);advance(100);finish(name,0)
advance(.1)
local p=F.pending
assert(p and not p.announced)
-- Its numbers are not listed yet when somebody pulls again and runs out at once.
for _,order in ipairs({"start","combat"}) do
    if order=="combat" then Combat=true;fire("PLAYER_REGEN_DISABLED") end
    fire("ENCOUNTER_START",3341,name,242,20)
    if order=="start" then Combat=true;fire("PLAYER_REGEN_DISABLED") end
    assert(not F.pending)
    advance(order=="start" and .2 or 1.1);finish(name,0)
    assert(F.pending==p,order)
end
session(1,name,100,20);advance(3)
assert(F.current.id==1 and F.current.result=="wipe" and #F.history==1 and F.ui.glance.shown)
assert(told(name)==name.." · 未击杀 01:40" and F.pulls.attempt(1)==1 and F.db.pulls[2].reset and #F.db.pulls==2)
-- A real pull four seconds after a mistake gets its own numbers, whatever is listed late.
advance(9)
fire("ENCOUNTER_START",3341,name,242,20);advance(1);conclude(3341,name,20,0);advance(4)
engage(3341,name,20);advance(2);session(2,name,1,20)
advance(60);session(3,name,65,20);conclude(3341,name,20,0);combat(false);advance(8)
assert(F.current.id==3 and F.current.result=="wipe" and F.results[3] and not F.results[2] and not F.unlinked)

-- CASE Two bosses pulled at once are two results with their own times, whether they share a segment or not
local m=manaSurface()
Zone,InstanceID="party",289
setup()
local one,two=F.encounters[2813],F.encounters[2809]
assert(one and two)
squad(5)
for i,shared in ipairs({false,one.name,two.name}) do
    local at,count=#F.db.pulls,#F.personalMana.fights
    fire("ENCOUNTER_START",2813,one.name,1,5);advance(2.4)
    fire("ENCOUNTER_START",2809,two.name,1,5);advance(.6);combat(true);manaCast(17531)
    advance(23.9)
    if not shared then session(i*10,one.name,24,5) else session(i*10,shared,24,5) end
    Sessions[#Sessions].name="(!) "..(shared or one.name)
    fire("ENCOUNTER_END",2813,one.name,1,5,1)
    assert(F.locked() and F.encounter.encounter==2809 and #F.db.pulls==at+1)
    advance(15.7)
    if not shared then session(i*10+1,two.name,39.6,5) else Sessions[#Sessions].durationSeconds=42.8 end
    fire("ENCOUNTER_END",2809,two.name,1,5,1);combat(false);advance(9)
    local a,b=F.db.pulls[at+1],F.db.pulls[at+2]
    assert(#F.db.pulls==at+2 and a.encounter==2813 and b.encounter==2809 and a.result=="kill" and b.result=="kill")
    assert(math.abs(a.length-26.9)<.1 and math.abs(b.length-40.2)<.1,a.length.." "..b.length)
    -- The report is that of the later one. The other has one only with a segment of its own.
    assert(F.current.result=="kill" and F.current.encounter==2809 and F.current.id==(shared and i*10 or i*10+1),tostring(F.current.id))
    assert(not F.unlinked and (F.results[i*10].encounter==2813)==not shared)
    assert(#F.personalMana.fights==count+1 and F.personalMana.latest.encounter==2809 and F.personalMana.latest.duration>42)
end
assert(told(one.name):gsub("[^\n]","")=="\n\n" and told(two.name):gsub("[^\n]","")=="\n\n")
assert(told(one.name):find("击杀 00:26",1,true) and told(two.name):find("击杀 00:40",1,true))
-- The first one runs back at once. The record of the mana is that of the one that is fought.
local count=#F.personalMana.fights
fire("ENCOUNTER_START",2813,one.name,1,5);advance(.05);fire("ENCOUNTER_START",2809,two.name,1,5);advance(.1)
fire("ENCOUNTER_END",2813,one.name,1,5,0);combat(true);manaCast(17531);advance(40)
session(40,two.name,40,5);fire("ENCOUNTER_END",2809,two.name,1,5,1);combat(false);advance(9)
assert(#F.db.pulls==7 and #F.personalMana.fights==count+1 and F.personalMana.latest.encounter==2809 and F.current.result=="kill")

-- CASE Of several bosses at once every end is told once, and a pull by mistake beside them neither hides nor adds one
Zone,InstanceID="raid",2981
setup()
squad(20,true)
local ids={3340,3341,3339}
local function name(i) return F.encounters[ids[tonumber(i)]].name end
-- "+" pulls a boss, "=" kills it and "-" is its wipe, each after so many seconds. What follows are the
-- pulls that count, in the order in which they are told, and how many are kept as resets.
for _,case in ipairs({
    {"0+1 0+2 2+3 40=3 60=2 80=1","3=00:38 2=01:00 1=01:20"},
    {"0+1 0+2 2+3 40=1 60=2 80=3","1=00:40 2=01:00 3=01:18"},
    -- Runs back while the other one is fought, or right after that one has fallen. Somebody was hit.
    {"0+1 30+2 35-2 90=1","2-00:05 1=01:30"},
    {"0+1 55+2 60=1 65-2","1=01:00 2-00:10"},
    -- Both pulled by mistake.
    {"0+1 3+2 10-1 10.2-2","",2},
    -- An empty, instant reset is no pull, whenever it comes.
    {"0+1 30+2 30-2 90=1","1=01:30"},
    {"0+1 60+2 60.05=1 60.1-2","1=01:00"},
    -- One after the other in the same combat.
    {"0+1 60=1 65+2 135=2","1=01:00 2=01:10"},
}) do
    local at,pulls,lines=0,#F.db.pulls,#Chats
    combat(true)
    for time,what,i in case[1]:gmatch("([%d.]+)([-+=])(%d)") do
        advance(tonumber(time)-at);at=tonumber(time)
        if what=="+" then fire("ENCOUNTER_START",ids[tonumber(i)],name(i),242,20)
        else fire("ENCOUNTER_END",ids[tonumber(i)],name(i),242,20,what=="=" and 1 or 0) end
    end
    combat(false);advance(12)
    local count,resets=0,0
    for i,what,length in case[2]:gmatch("(%d)([-=])([%d:]+)") do
        count=count+1
        local line=Chats[lines+count] or ""
        assert(line:find(name(i).." · "..(what=="=" and "击杀 " or "未击杀 ")..length,1,true),case[1].." "..line)
    end
    for i=pulls+1,#F.db.pulls do if F.db.pulls[i].reset then resets=resets+1 end end
    assert(#Chats==lines+count and resets==(case[3] or 0) and #F.db.pulls==pulls+count+resets,case[1])
end
-- A login changes nothing about what counts.
for i,r in ipairs(F.pulls.load(F.db.pulls)) do assert(r.reset==F.db.pulls[i].reset) end

-- CASE A boss that fell beside another one is told and kept when the player leaves or reloads before the other's end
setup()
Zone,InstanceID="raid",2981
local one,two=F.encounters[3340].name,F.encounters[3341].name
local function both(id)
    squad(20,true);engage(3340,one,20);advance(10);fire("ENCOUNTER_START",3341,two,242,20);advance(50)
    session(id,one,63,20);fire("ENCOUNTER_END",3340,one,242,20,1);advance(10)
end
local function leave()
    Dead,Combat=true,false;fire("PLAYER_REGEN_ENABLED");advance(8)
    fire("PLAYER_LEAVING_WORLD");Zone,InstanceID="none",0;lift();advance(4)
    fire("PLAYER_ENTERING_WORLD",false,false);advance(1)
end
both(1)
-- What a reload would find, before anybody was told.
local saved=F.db.fights[#F.db.fights]
assert(F.locked() and told(one)=="" and saved.id==1 and saved.name==one and saved.length==63 and saved.encounter==3340 and saved.result=="kill")
leave()
assert(told(one)==one.." · 击杀 01:03" and told(two)=="" and #F.db.pulls==1 and F.pulls.attempt(1)==1)
assert(F.ui.glance.shown and F.current.id==1 and F.current.result=="kill" and F.current.encounter==3340 and #F.history==1)
advance(25)
assert(told(one)==one.." · 击杀 01:03" and #F.db.fights==1)
-- Back inside he sees the end of the second. The first keeps its report.
Zone,InstanceID="raid",2981;fire("PLAYER_ENTERING_WORLD",false,false);advance(5)
session(2,two,100,20);conclude(3341,two,20,1);advance(12)
assert(told(two)==two.." · 击杀 01:40" and F.current.id==2 and F.history[2].id==1 and F.history[2].result=="kill")
-- The one before is told as well when he leaves during a pull that followed in the same combat.
Zone,InstanceID="raid",2981
squad(20,true);engage(3340,one,20);advance(70);session(3,one,73,20);fire("ENCOUNTER_END",3340,one,242,20,1);advance(5)
fire("ENCOUNTER_START",3341,two,242,20);advance(20);leave()
assert(told(one)==one.." · 击杀 01:03\n"..one.." · 击杀 01:13" and F.current.id==3 and F.current.result=="kill")

-- CASE When the first deaths share nothing, all of them before half of the group was down say what killed the most
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local number=0
-- A wipe of "size" members. Each letter is a death by an ability of its own, "times" or nine seconds
-- after the one before, too far apart for a cluster. "+" gives his life with Divine Intervention, "-"
-- is a death without any detail and "?" a hunter who may only play dead.
local function fell(letters,size,times,who)
    number=number+1
    local rows,hit={},{A={1294728,"星辰坠落"},M={6603,"近战攻击"},["+"]={19752,"神圣干涉"}}
    engage(3341,name,size or 2*#letters);advance(200)
    session(number,name,200,size or 2*#letters)
    for i=1,#letters do
        local letter=letters:sub(i,i)
        local spell=hit[letter] or {900+letter:byte(),"技能"..letter}
        local id,by=1000*number+i,who and who[i] or i
        rows[i]={sourceGUID="A"..by,name="Test"..by,classFilename=letter=="?" and "HUNTER" or "MAGE",isLocalPlayer=by==2,totalAmount=1,amountPerSecond=0,
            deathRecapID=id,deathTimeSeconds=times and times[i] or 9*i}
        Recaps[id]=letter=="-" and {} or letter=="+" and {{event="SPELL_INSTAKILL",timestamp=100,spellId=19752,spellName="Divine Intervention",
                sourceName="Test"..by,sourceGUID="Player-1-"..by},{event="SPELL_DAMAGE",timestamp=99.5,spellId=1294728,spellName="Starfall",amount=20,overkill=-1,currentHP=300}}
            or {{event=letter=="M" and "SWING_DAMAGE" or "SPELL_DAMAGE",timestamp=100,spellId=letter~="M" and spell[1] or nil,spellName=spell[2],
                amount=letter=="?" and 5 or 90,overkill=letter=="?" and -1 or 10,currentHP=80,sourceName="Eclipse Nub",sourceGUID="Creature-0-1-1-1-250000-0A"}}
    end
    Data[number][9].combatSources=rows
    conclude(3341,name,size or 2*#letters,0);combat(false);advance(9)
    assert(F.current.id==number and F.current.result=="wipe")
    return F.verdict(F.current),F.recall(F.pulls.find(F.current.pull))
end
-- The desktop goes by the same rule. Its suite holds the same six lines (tests/review.test.ts).
for _,case in ipairs({{"AAABC",3,5},{"AABB"},{"AAB"},{"AAABBB"},{"AAABCDEF"},{"AAAABBBCCC",4,10}}) do
    local v,saved=fell(case[1])
    local words=case[2] and "半数倒下前 "..case[3].." 次阵亡，"..case[2].." 次死于 星辰坠落"
    assert(v.long==(words and true or nil) and (words and v.cause==words or not words and v.cause=="星辰坠落"),case[1].." "..tostring(v.cause))
    assert(v.count=="最先阵亡" and v.when=="00:09" and v.advice=="星辰坠落锁定落点后，全团朝同一侧挪开。")
    -- What is saved about the pull says the same, also after a login.
    local again=F.recall(F.pulls.load(F.db.pulls)[#F.db.pulls])
    for _,key in ipairs({"cause","count","when","advice","tone","long","lead","tail"}) do
        assert(saved[key]==v[key] and again[key]==v[key],case[1].." "..key.." "..tostring(saved[key]).." "..tostring(v[key]))
    end
end
-- What comes after half of the group is down belongs to the end of the wipe. A melee hit counts like
-- an ability, a death without details counts in the total, and one that may be feigned does not count.
assert(fell("BACAABBBB",10).cause=="半数倒下前 5 次阵亡，3 次死于 星辰坠落")
assert(fell("BMCMMAAAA",10).cause=="半数倒下前 5 次阵亡，3 次死于 近战攻击")
assert(fell("AAA-----",16).cause=="星辰坠落" and fell("AAA----",14).cause=="半数倒下前 7 次阵亡，3 次死于 星辰坠落")
assert(fell("AA?B",8).cause=="星辰坠落" and fell("AA?ABB",10).cause=="半数倒下前 5 次阵亡，3 次死于 星辰坠落")
-- One member who fell three times to it counts three times. Then half of the group never lay dead.
assert(fell("AAABC",10,nil,{1,1,1,4,5}).cause=="全场 5 次阵亡，3 次死于 星辰坠落")
-- Nobody tells the addon of a raise, but who falls again was up before that. The fifth to lie dead at
-- once is the first one, the third time he falls. The desktop's suite holds the same wipe.
assert(fell("AABMCMAAA",10,nil,{1,1,2,3,4,5,1,6,7}).cause=="半数倒下前 7 次阵亡，3 次死于 星辰坠落")
-- The others who fall within half a second of that moment belong to it.
local late={9,18,27,36,45,54,63,72,81,90,90.4}
assert(fell("BCDAAAEFGAA",20,late).cause=="半数倒下前 11 次阵亡，5 次死于 星辰坠落")
late[11]=90.6
assert(fell("BCDAAAEFGAA",20,late).cause=="半数倒下前 10 次阵亡，4 次死于 星辰坠落")
-- The first two fell together and shared nothing. It is one step further back, never "2 人死于".
local v=fell("BCAAA",10,{10,11,40,60,80})
assert(v.count=="2 人阵亡" and v.when=="00:10–00:11" and v.tone=="red" and v.cause=="半数倒下前 5 次阵亡，3 次死于 星辰坠落")
assert(fell("BCAAA",20,{10,11,40,60,80}).cause=="全场 5 次阵亡，3 次死于 星辰坠落")
-- A first cluster with something in common stands for the wipe, whatever killed more later on.
v=fell("BBAAA",10,{10,11,40,60,80})
assert(v.cause=="2 人死于 技能B" and not v.long and not v.advice)
v=fell("BCA",10,{10,11,40})
assert(v.count=="2 人阵亡" and not v.cause and not v.hit and not v.advice)
-- Melee is one of the things the first to fall can have in common. The desktop's suite holds the same
-- lines: who fell a second after the other, and what most of them fell to.
for _,case in ipairs({{"MMM",20,3,"近战攻击"},{"MAMABM",40,3,"近战攻击"},{"MAA",10,2,"星辰坠落"},{"MMAAAB",20,3,"星辰坠落"},{"MMAA",20},{"MA",10}}) do
    local times={}
    for i=1,#case[1] do times[i]=9+i end
    local told,saved=fell(case[1],case[2],times)
    local words=case[3] and case[3].." 人死于 "..case[4] or nil
    assert(told.count==#case[1].." 人阵亡" and told.cause==words and not told.long and saved.cause==words,case[1].." "..tostring(told.cause))
    assert(told.advice==(case[4]=="星辰坠落" and "星辰坠落锁定落点后，全团朝同一侧挪开。" or nil) and saved.advice==told.advice)
end
-- A kill has no cause, and neither has a pull whose end nobody reported.
local last=F.current
for _,result in ipairs({"kill",false}) do
    last.result=result or nil;F.review(last)
    assert(not last.review.most and not F.verdict(last).long)
end

-- CASE The longer cause has room on the card, in the report, on the page of the deaths and in the list of pulls
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local function flow(f)
    local list={}
    for _,w in ipairs(f.words) do if w.shown and w.text~="" then list[#list+1]=w.text end end
    return table.concat(list," ")
end
-- Three fell together to three different hits. From then on it was always the same one.
engage(3341,name,20);advance(200);session(1,name,200,20)
local rows={}
for i,at in ipairs({12,14,16,40,52,64,76,88,100,112,124}) do
    local spell=({123,6603,1294728})[i] or 1294728
    rows[i]={sourceGUID="A"..i,name="Test"..i,classFilename="MAGE",isLocalPlayer=i==2,totalAmount=1,amountPerSecond=0,deathRecapID=100+i,deathTimeSeconds=at}
    Recaps[100+i]={{event=spell==6603 and "SWING_DAMAGE" or "SPELL_DAMAGE",timestamp=100,spellId=spell,spellName=spell==1294728 and "星辰坠落" or "其他",amount=90,overkill=10,currentHP=80}}
end
Data[1][9].combatSources=rows
conclude(3341,name,20,0);combat(false);advance(9)
local c=F.ui.glance
local words,advice="半数倒下前 10 次阵亡，8 次死于","星辰坠落锁定落点后，全团朝同一侧挪开。"
assert(c.shown and flow(c.box.head)=="00:12 – 00:16" or flow(c.box.head)=="00:12–00:16 · 3 人阵亡",flow(c.box.head))
assert(c.box.long.shown and c.box.long.text:gsub("\n","")==words and flow(c.box.cause)=="星辰坠落" and c.box.advice.text:gsub("\n","")==advice)
-- Nothing lies over anything else, and the box ends below its last line.
assert(c.box.cause.y>=c.box.long.y+c.box.long.h and c.box.advice.y>=c.box.cause.y+18 and c.box.h>=c.box.advice.y+c.box.advice.h)
F.open("Overview")
local strip=F.sections.Overview.frame.layouts.wipe.strip
assert(flow(strip.line)=="00:12–00:16 · 3 人阵亡 · "..words.." 星辰坠落" and strip.advice.text==advice,flow(strip.line))
F.open("Deaths")
strip=F.sections.Deaths.frame.strip
assert(flow(strip.line):find(words.." 星辰坠落",1,true) and strip.line.total<=480,flow(strip.line))
SlashCmdList.FOREVERLENS("fights")
local v=F.pages.evening.frame
assert(flow(v.told)=="00:12–00:16 · 3 人阵亡" and flow(v.cause)==words.." 星辰坠落" and v.advice.text:gsub("\n","")==advice and v.toll.text=="共阵亡 11 次",flow(v.told).."/"..flow(v.cause))
assert(v.advice.y>=v.cause.y+18 and v.box.h>=v.advice.y+v.advice.h)
-- The next one has a cause in its first deaths. Then the line of its own is empty again.
engage(3341,name,20);advance(100);session(2,name,100,20)
for i=#rows,4,-1 do rows[i]=nil end
for i=1,3 do Recaps[100+i][1].event,Recaps[100+i][1].spellId="SPELL_DAMAGE",1294728 end
Data[2][9].combatSources=rows
F.ui.root:Hide();conclude(3341,name,20,0);combat(false);advance(9)
assert(not c.box.long.shown and flow(c.box.cause)=="3 人死于 星辰坠落",flow(c.box.cause))
SlashCmdList.FOREVERLENS("fights")
assert(flow(v.told)=="00:12–00:16 · 3 人阵亡 · 3 人死于 星辰坠落" and flow(v.cause)=="" and v.box.h>=v.advice.y+v.advice.h,flow(v.told))

-- CASE Who gives his life with Divine Intervention stays among the dead and is no part of the cause
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
-- Each entry is when, the ability and whether the ability itself killed. The paladin is the source of
-- his own death, and so is the victim of several boss abilities.
local function fell(id,size,...)
    engage(3341,name,size);advance(120);session(id,name,120,size)
    local rows={}
    for i,d in ipairs({...}) do
        rows[i]={sourceGUID="A"..i,name="Test"..i,classFilename="PALADIN",isLocalPlayer=i==2,totalAmount=1,amountPerSecond=0,deathRecapID=100*id+i,deathTimeSeconds=d[1]}
        Recaps[100*id+i]={d[3] and {event="SPELL_INSTAKILL",timestamp=100,spellId=d[2],spellName="Own",sourceName="Test"..i,sourceGUID="Player-1-"..i}
            or {event="SPELL_DAMAGE",timestamp=100,spellId=d[2],spellName="星辰坠落",amount=90,overkill=10,currentHP=80},
            {event="SPELL_DAMAGE",timestamp=99.4,spellId=1294728,spellName="星辰坠落",amount=30,overkill=-1,currentHP=110}}
    end
    Data[id][9].combatSources=rows
    conclude(3341,name,size,0);combat(false);advance(9)
    assert(F.current.id==id)
    return F.current,F.verdict(F.current),F.recall(F.pulls.load(F.db.pulls)[#F.db.pulls])
end
local s,v,saved=fell(1,10,{20,19752,true},{24,1294728},{27,1294728})
local rows=s.stats.Deaths.rows
assert(rows[1].sacrifice and rows[1].lastHit.spell==19752 and not rows[2].sacrifice and s.stats.Deaths.total==3)
assert(v.when=="00:24–00:27" and v.count=="2 人阵亡" and v.cause=="2 人死于 星辰坠落" and not v.earlier and s.review.first==rows[2],tostring(v.when)..tostring(v.count)..tostring(v.cause)..tostring(v.earlier))
assert(saved.when==v.when and saved.count==v.count and saved.cause==v.cause and not saved.earlier)
-- The card names who fell first without him, and counts him among the dead.
local c=F.ui.glance
assert(c.falls.shown and c.order[1].name.text=="Test2" and c.order[2].name.text=="Test3" and not c.order[3].name.shown and c.count.text=="共 3 人")
-- In the list he keeps his place, in grey, with the word instead of a last hit and without its health.
F.open("Deaths")
local d=F.sections.Deaths.frame
local row,other=d.roll.rows[1],d.roll.rows[2]
assert(row.row==rows[1] and row.hit.text=="主动牺牲" and row.pic.shown~=false and row.share.text=="" and not row.gauge.shown and other.hit.text=="星辰坠落")
assert(row.tip=="Test1\n00:20  ·  主动牺牲  ·  Own",row.tip)
local causes={}
for _,b in ipairs(d.causes) do if b.shown then causes[#causes+1]=b.tip:gsub("\n.*","") end end
assert(table.concat(causes)=="星辰坠落",table.concat(causes))
click(row)
local text={}
for _,w in ipairs(d.detail.who.words) do if w.shown then text[#text+1]=w.text end end
text=table.concat(text," ")
assert(text:find("Test1",1,true) and text:find("00:20  ·  主动牺牲",1,true) and not text:find("阵亡"),text)
-- Only the number of the spell tells. An ability that lets the victim kill itself is a death like any other.
s,v=fell(2,10,{20,1258971,true},{24,1294728},{27,1294728})
assert(not s.stats.Deaths.rows[1].sacrifice and s.stats.Deaths.rows[1].lastHit.lethal and v.when=="00:20–00:27" and v.count=="3 人阵亡")
-- He lies on the ground like the others when it comes to half of the group.
s,v=fell(3,8,{10,1294728},{25,19752,true},{40,1294728},{55,1294728},{70,1294728})
assert(v.cause=="半数倒下前 3 次阵亡，3 次死于 星辰坠落",v.cause)
-- When only he died, nobody says that nobody did, and nothing is there to answer.
F.ui.root:Hide()
s,v,saved=fell(4,10,{30,19752,true})
assert(v.count=="1 人主动牺牲" and not v.when and not v.cause and not v.advice and v.tone=="gold")
assert(saved.count==v.count and saved.tone=="gold" and not saved.cause and c.shown and not c.falls.shown and not c.box.icon.edge.shown)
F.open("Overview")

-- CASE An open window makes room when a boss is pulled and comes back as it was
assert(C_AddOns.LoadAddOn("ForeverLens_Journal") and C_AddOns.LoadAddOn("ForeverLens_BiS"))
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
squad(20,true)
local function open() return F.ui.root.shown end
local function start(id) Held[1],Held[5],Underway=true,true,true;fire("ENCOUNTER_START",id or 3341,id and F.encounters[id].name or name,242,20) end
local function over(id,seconds,success)
    advance(seconds);session(id,name,seconds,20);conclude(3341,name,20,success);combat(false);advance(9)
end
start();advance(3);combat(true);over(1,100,0)
-- The loot page with a search. It is there until the pull cannot be a mistake any more.
F.openJournal("loot",F.encounters[3341])
local box=F.pages.loot.frame.search.search
box:SetText("月");box.scripts.OnTextChanged(box,true)
start();advance(1.4);assert(open())
advance(.2);assert(not open() and box.text=="月")
advance(1.4);combat(true);over(2,120,0)
-- The card comes as ever, and the icon leads back to the page with the search.
local c=F.ui.glance
assert(c.shown and F.current.id==2 and not open())
F.launch()
assert(open() and F.ui.view=="loot" and box.text=="月" and not c.shown)
-- Closed by hand and opened again, it begins from the start.
F.launch();assert(not open() and box.text=="")
F.launch();assert(open() and F.ui.view=="home")
-- The list keeps its filter, and the report shows the pull that has just been fought.
SlashCmdList.FOREVERLENS("fights")
local v=F.pages.evening.frame
click(v.filter.items[4]);assert(listed()==name.." 未击杀 WW",listed())
start();advance(3);combat(true);assert(not open());over(3,90,0)
SlashCmdList.FOREVERLENS("")
assert(open() and F.ui.view=="evening" and listed()==name.." 未击杀 WWW",listed())
F.open("Deaths");start();advance(3);combat(true);assert(not open());over(4,80,1)
F.launch();assert(open() and F.ui.view=="report" and F.current.id==4 and #F.current.stats.DamageDone.rows==20)
-- Something else is asked for: the other pages have forgotten what was chosen before the boss.
SlashCmdList.FOREVERLENS("fights");click(v.filter.items[4])
start();advance(3);combat(true);over(5,70,0)
click(c.open);assert(open() and F.ui.view=="report" and F.tab=="Overview" and F.current.id==5)
click(F.ui.nav.evening);assert(listed():find("K",1,true))
-- The guide keeps the tab and the mechanic that was open on it, also those that are no role.
F.openGuide("3341")
local g=F.ui.tactics
local function tab() for i,l in ipairs(g.lines) do if l.body.shown then return i end end end
local own=tab()
for i,at in ipairs({5,4,1}) do
    click(g.roles.items[at]);assert(tab()==at)
    start();advance(3);combat(true);assert(not open());over(5+i,60,0);F.launch()
    assert(open() and F.ui.view=="guide" and tab()==at,at)
end
click(g.mechs[2]);local what=g.mechs[2].mech
start();advance(3);combat(true);over(9,60,0);F.launch()
assert(g.page==what and g.how.shown and not tab())
-- Asked for from another page it begins with the role again.
start();advance(3);combat(true);over(10,60,0)
click(c.open);F.openGuide("3341");assert(F.ui.view=="guide" and g.page~=what and tab()==1)
F.db.role=own;click(g.roles.items[5]);F.launch();F.openGuide("3341");assert(tab()==own)

-- CASE The window stays for a pull by mistake, for trash, for whoever opens it during the fight and with the switch off
setup()
Zone,InstanceID="raid",2981
local name,other="月蚀女祭司",F.encounters[3340].name
squad(20,true)
local function open() return F.ui.root.shown end
local function start(id) Held[1],Held[5],Underway=true,true,true;fire("ENCOUNTER_START",id or 3341,id and other or name,242,20) end
F.open("home")
start();advance(1.18);conclude(3341,name,20,0);advance(3);assert(open())
-- Trash never closes it.
combat(true);advance(30);combat(false);advance(5);assert(open())
-- Closed by hand and opened again right after the pull: that is a wish.
start();advance(.5);F.launch();assert(not open());F.launch();advance(3);combat(true);assert(open())
advance(40);assert(open())
-- A second boss joins in while it is open.
start(3340);advance(10);assert(open())
session(1,name,60,20);conclude(3340,other,20,1);Held[1],Held[5],Underway=true,true,true;conclude(3341,name,20,1);combat(false);advance(9)
-- It was open when the fight ended, so no card lies over it.
assert(open() and F.current.result=="kill" and not (F.ui.glance and F.ui.glance.shown))
-- Closed before the pull and opened during the fight.
F.launch();start();advance(3);combat(true);F.launch();advance(20);assert(open())
session(2,name,20,20);conclude(3341,name,20,0);combat(false);advance(9);assert(open())
-- The switch on the settings page counts at once, also for a pull that has just begun.
F.open("settings")
start();advance(1);F.db.foldAway=false;advance(5);combat(true);assert(open())
session(3,name,20,20);conclude(3341,name,20,0);combat(false);advance(9)
start();advance(5);assert(open());conclude(3341,name,20,0)
F.db.foldAway=true;advance(9)
start();advance(5);assert(not open())

-- CASE A boss closes the introduction, and it is there again afterwards
Advanced,Newcomer="0",true
setup()
Zone,InstanceID="raid",2981
F.open();assert(F.ui.view=="intro" and F.ui.root.shown)
start("月蚀女祭司");advance(5)
assert(not F.ui.root.shown and not F.account.seen)
session(1,"月蚀女祭司",5,20);finish("月蚀女祭司",0);advance(8)
F.launch();assert(F.ui.root.shown and F.ui.view=="intro" and not F.account.seen)
F.launch();assert(not F.ui.root.shown and F.account.seen)

-- CASE The lab page tells how the last boss ended, how long the restrictions stayed and what leaving early cost
setup()
local function row(order) for _,r in ipairs(F.lab.rows) do if r.order==order then local text,tone=r.fn();return text.." ("..tostring(tone)..")" end end end
assert(row(300)=="还没有打过 (muted)" and row(310)=="没有记录 (muted)" and row(311)=="没有记录 (muted)" and row(320)=="没有发生过 (muted)" and row(330)=="没打过 · 没打过 (muted)")
-- An end like any other: the restrictions go with it.
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
squad(20,true)
engage(3341,name,20);assert(row(310)=="首领战进行中 (muted)");advance(60);session(1,name,60,20)
conclude(3341,name,20,0);combat(false);advance(8)
assert(row(300)=="#3341 · 收到结束事件 (green)" and row(310)=="战斗结束后 0.0 秒解除 (green)" and row(311)==row(310),row(310))
-- Left with the boss alive: the report of this pull is lost, and nothing breaks when its end is told outside.
engage(3341,name,20);advance(50);session(2,name,50,20)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(1)
fire("PLAYER_LEAVING_WORLD");Zone,InstanceID,Underway="none",0,false;Held[1],Held[5]=nil,nil
fire("ADDON_RESTRICTION_STATE_CHANGED",1,0);fire("ADDON_RESTRICTION_STATE_CHANGED",5,0)
fire("PLAYER_ENTERING_WORLD",false,false);advance(6)
assert(not F.encounter and not F.locked() and #F.db.pulls==1 and row(300)=="#3341 · 没打完就离开了副本 (gold)")
assert(row(310)=="战斗结束后 0.0 秒解除，离开副本时 (gold)" and row(320)=="丢了 1 场，其中 0 场后来收到结束事件 · 仍算进行中 0 场 (gold)",row(320))
advance(20);fire("ENCOUNTER_END",3341,name,242,20,0);advance(8)
assert(#F.db.pulls==1 and row(320)=="丢了 1 场，其中 1 场后来收到结束事件 · 仍算进行中 0 场 (gold)" and row(300)=="#3341 · 没打完就离开了副本 (gold)")
-- The boss that reports nothing: both restrictions stay on until the instance is left.
Zone,InstanceID="party",329
fire("PLAYER_ENTERING_WORLD",false,false);advance(6)
squad(5)
engage(3760,F.encounters[3760].name,5);advance(54);session(3,F.encounters[3760].name,54,5);combat(false);advance(30)
assert(row(300)=="#3760 · 没有结束事件 (gold)" and row(330)=="没有结束事件 · 没打过 (gold)")
assert(row(310)=="还开着，战斗结束后 30 秒 (gold)" and row(311)==row(310),row(310))
fire("PLAYER_LEAVING_WORLD");Zone,InstanceID="none",0;lift();fire("PLAYER_ENTERING_WORLD",false,false);advance(6)
assert(row(310)=="战斗结束后 30.0 秒解除，离开副本时 (gold)" and row(320):find("丢了 1 场"),row(310))
-- Every row fits its line, and none of them names a member.
F.open("lab")
for _,r in ipairs(F.lab.rows) do
    local text=r.fn() or ""
    assert(F.kit.measure(text,12)<=F.kit.width-222 and not text:find("Test"),text)
end

-- CASE While the client still holds the chat after a boss without an end, a sentence is offered to copy and never sent
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local sent={}
function SendChatMessage(text,channel) sent[#sent+1]=channel..":"..text end
squad(20,true)
engage(3341,name,20);advance(100);session(1,name,103,20);combat(false);advance(15)
assert(not F.encounter and not F.locked() and Held[5] and F.share.locked() and #F.db.pulls==1 and not F.db.pulls[1].result)
F.open("Deaths")
local b=F.sections.Deaths.frame.detail.answer.send
local text=b.sentence
assert(b.shown and b.enabled and b.caption.text=="发到团队" and text=="星辰坠落锁定落点后，全团朝同一侧挪开。",tostring(text))
click(b)
assert(#sent==0 and not F.share.resting and F.ui.menu=="clip" and F.ui.clip==text and b.caption.text=="发到团队")
F.closeMenu()
-- Once the instance is left the same button sends, a single line.
lift();advance(1);F.draw();click(b)
assert(#sent==1 and sent[1]=="RAID:"..text and not F.ui.menu and not b.enabled)
