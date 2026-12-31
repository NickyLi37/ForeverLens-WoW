-- CASE Log ownership, manual stops and instance transitions
setup()
assert(F.db.auto and F.db.notify and F.db.glance=="boss" and not F.db.popup and F.db.button and F.ui.mini.shown)
assert(#LogWrites==0)
Zone,InstanceID="raid",2981
fire("ZONE_CHANGED_NEW_AREA"); advance(8)
assert(Logging and #LogWrites==1 and F.ownLog)
Logging=false
fire("PLAYER_ENTERING_WORLD"); advance(7)
assert(not Logging and #LogWrites==1)
SlashCmdList.FOREVERLENS("log on")
assert(Logging and #LogWrites==2)
Zone="none"
fire("ZONE_CHANGED_NEW_AREA"); advance(299)
assert(Logging and F.ownLog and #LogWrites==2)
advance(2)
assert(not Logging and not F.ownLog and #LogWrites==3)
Zone,InstanceID="party",33
Logging=true
fire("ZONE_CHANGED_NEW_AREA")
assert(not F.ownLog)
Zone="none"; fire("ZONE_CHANGED_NEW_AREA"); advance(400)
assert(Logging and #LogWrites==3)
Zone="pvp"; Logging=false; fire("ZONE_CHANGED_NEW_AREA")
assert(not Logging and #LogWrites==3)

-- CASE A corpse run neither stops nor restarts our log, and each departure has its own five minutes
ForeverLensAccount={seen=true}
local function pendingStops()
    local n=0
    for _,job in ipairs(Queued) do if job.t-Clock>100 then n=n+1 end end
    return n
end
Zone,InstanceID="raid",2981
setup()
assert(Logging and F.ownLog and #LogWrites==1 and #Chats==1 and pendingStops()==0)
-- One departure arrives as several notices. They share one timer.
Zone,InstanceID="none",0
fire("PLAYER_ENTERING_WORLD");fire("ZONE_CHANGED_NEW_AREA");fire("LOADING_SCREEN_DISABLED")
advance(100);fire("ZONE_CHANGED_NEW_AREA");advance(8)
assert(Logging and F.ownLog and #LogWrites==1 and pendingStops()==1)
Zone,InstanceID="raid",2981
fire("PLAYER_ENTERING_WORLD");fire("ZONE_CHANGED_NEW_AREA");advance(92)
assert(Logging and F.ownLog and #LogWrites==1 and F.logLabel()=="记录中")
-- Out again after 200 seconds. The first timer comes due 100 seconds later and must not count for this one.
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(110)
assert(Logging and #LogWrites==1 and pendingStops()==1)
-- Straight into another instance: still the same file.
Zone,InstanceID="party",329
fire("ZONE_CHANGED_NEW_AREA");advance(300)
assert(Logging and F.ownLog and #LogWrites==1)
F.open("settings")
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(299)
assert(Logging and #LogWrites==1 and F.ui.log.text=="记录中")
advance(2)
assert(not Logging and not F.ownLog and #LogWrites==2 and pendingStops()==0)
-- Nothing is said about it in chat. An open window shows it at once.
assert(#Chats==1 and F.ui.log.text=="等待进本" and F.ui.settings.state.text=="等待进本")
Zone,InstanceID="raid",2981
fire("ZONE_CHANGED_NEW_AREA")
assert(Logging and F.ownLog and #LogWrites==3)

-- CASE Five minutes that end in a fight or without a known zone still stop our log
Zone,InstanceID="raid",2981
setup()
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(290)
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(60)
assert(Logging and F.ownLog and #LogWrites==1)
Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(not Logging and not F.ownLog and #LogWrites==2)
Zone,InstanceID="raid",2981
fire("ZONE_CHANGED_NEW_AREA");advance(8)
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(295)
Zone,InstanceID=SECRET,SECRET;advance(10)
assert(Logging and #LogWrites==3)
Zone,InstanceID="none",0;advance(12)
assert(not Logging and #LogWrites==4)

-- CASE Our log never records a battleground or an arena, not even within the five minutes
Zone,InstanceID="raid",2981
setup()
local function go(kind,id,seconds)
    Zone,InstanceID=kind,id
    fire("ZONE_CHANGED_NEW_AREA");advance(seconds)
end
-- Straight from the raid, and by way of the city.
go("pvp",30,1)
assert(not Logging and not F.ownLog and #LogWrites==2)
go("raid",2981,8);go("none",0,60)
assert(Logging and F.ownLog and #LogWrites==3)
go("arena",559,1)
assert(not Logging and not F.ownLog and #LogWrites==4)
go("none",0,400)
assert(not Logging and #LogWrites==4)
-- A log the player started is theirs, there as well.
LoggingCombat(true)
go("pvp",30,400);go("none",0,400)
assert(Logging and not F.ownLog and #LogWrites==5)

-- CASE Outside, turning auto logging off or logging out stops our log at once
Zone,InstanceID="raid",2981
setup()
local function leaveFor(seconds)
    Zone,InstanceID="none",0
    fire("ZONE_CHANGED_NEW_AREA");advance(seconds)
end
local function enter()
    Zone,InstanceID="raid",2981
    fire("ZONE_CHANGED_NEW_AREA");advance(8)
end
leaveFor(20)
SlashCmdList.FOREVERLENS("log off")
assert(not Logging and not F.ownLog and #LogWrites==2 and F.logLabel()=="未在记录")
SlashCmdList.FOREVERLENS("log on");advance(400)
assert(not Logging and #LogWrites==2)
enter();leaveFor(20)
assert(Logging and F.ownLog and #LogWrites==3)
F.open("settings")
local switch=F.ui.settings.switches.auto
click(switch)
assert(not switch.on and not Logging and not F.ownLog and #LogWrites==4)
click(switch)
-- In a fight the switch is remembered and the log stops after it.
enter();leaveFor(20)
Combat=true;fire("PLAYER_REGEN_DISABLED");click(switch)
assert(Logging and #LogWrites==5)
Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(not Logging and #LogWrites==6)
click(switch)
-- Inside, a reload keeps our log and its owner. Outside, the next character must not inherit it.
enter();fire("PLAYER_LOGOUT")
assert(Logging and F.account.log and #LogWrites==7)
leaveFor(20);fire("PLAYER_LOGOUT")
assert(not Logging and not F.ownLog and not F.account.log and #LogWrites==8)
-- An interface reload in a fight cannot stop it. The new session takes it over instead.
enter();leaveFor(20)
Combat=true;fire("PLAYER_REGEN_DISABLED");fire("PLAYER_LOGOUT")
assert(Logging and F.account.log and #LogWrites==9)

-- CASE A log the player started outlives the addon's rules, even when ours ran before it
Zone,InstanceID,Logging="raid",2981,true
setup()
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(400)
SlashCmdList.FOREVERLENS("log off");SlashCmdList.FOREVERLENS("log on")
fire("PLAYER_LOGOUT")
assert(Logging and not F.ownLog and not F.account.log and #LogWrites==0)
-- Ours runs on outside. /combatlog stops it, and typed again it starts the player's own.
Logging=false
Zone,InstanceID="raid",2981
fire("ZONE_CHANGED_NEW_AREA");advance(8)
assert(Logging and F.ownLog and #LogWrites==1)
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(60)
LoggingCombat(false);advance(5);LoggingCombat(true)
advance(400);fire("PLAYER_LOGOUT")
assert(Logging and not F.ownLog and #LogWrites==3)

-- CASE Instance logging delayed by combat and disabled by user
Zone,InstanceID,Combat="party",33,true
setup()
assert(#LogWrites==0)
Combat=false; fire("PLAYER_REGEN_ENABLED"); advance(1)
assert(Logging)
SlashCmdList.FOREVERLENS("log off")
assert(not Logging and not F.db.auto)
fire("ZONE_CHANGED_NEW_AREA"); advance(9)
assert(not Logging)
Advanced="0"
SlashCmdList.FOREVERLENS("log on")
assert(Logging and not F.advanced())

-- CASE Advanced logging changes only by a click, never in combat, and restarts our own log
Advanced="0"
local sets,set=0,C_CVar.SetCVar
C_CVar.SetCVar=function(...) sets=sets+1;return set(...) end
Zone,InstanceID="raid",2981
setup()
-- The addon says what the log lacks and changes nothing by itself.
assert(Logging and F.ownLog and #LogWrites==1 and Chats[#Chats]:find("不含站位") and F.logLabel()=="记录中 · 无站位")
F.open("report");F.open("settings")
local ui=F.ui
local switch,check=ui.settings.switches.advanced,F.sections.Start.frame.checks[3]
assert(not switch.on and switch.enabled and check.value.text=="未开启" and check.fix.shown)
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(not switch.enabled and not switch.row.enabled)
click(ui.nav.report);assert(not check.fix.enabled);click(ui.nav.settings)
for _,b in ipairs({switch,switch.row,check.fix}) do b.scripts.OnClick(b,"LeftButton") end
assert(sets==0 and #LogWrites==1)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(100);SlashCmdList.FOREVERLENS("status")
assert(sets==0 and Advanced=="0" and #LogWrites==1)
-- A file keeps the format it was started with, so ours begins again.
click(switch);click(ui.nav.report)
assert(sets==1 and Advanced=="1" and switch.on and check.value.text=="已开启" and not check.fix.shown)
assert(Logging and F.ownLog and #LogWrites==3 and not LogWrites[2] and F.logLabel()=="记录中")
assert(Chats[#Chats]:find("战斗日志已开启") and not Chats[#Chats]:find("站位"))
-- Switched off in the game's own options, then on again here: this file has positions all along.
Advanced="0";F.draw();click(ui.nav.settings);click(ui.nav.report)
assert(not switch.on and check.fix.shown and F.advanced())
click(check.fix)
assert(sets==2 and Advanced=="1" and Logging and #LogWrites==3 and not check.fix.shown)
click(ui.nav.settings);click(switch.row)
assert(Advanced=="0" and not switch.on and Logging and F.ownLog and #LogWrites==5 and F.logLabel()=="记录中 · 无站位")
-- Outside there is nothing to begin again. The next instance starts a file with positions.
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(60);click(switch)
assert(Advanced=="1" and not Logging and not F.ownLog and #LogWrites==6)
Zone,InstanceID="raid",2981
fire("ZONE_CHANGED_NEW_AREA")
assert(Logging and F.ownLog and F.advanced() and #LogWrites==7)

-- CASE The advanced switch leaves the player's own log alone and says so when the client refuses
Advanced="0"
LoggingCombat(true)
Zone,InstanceID="raid",2981
setup()
F.open("report")
local check=F.sections.Start.frame.checks[3]
assert(not F.ownLog and F.logLabel()=="记录中 · 无站位" and check.fix.shown)
click(check.fix)
-- The setting counts from the next file on. This one runs on as it is, and its label still says so.
assert(Advanced=="1" and Logging and not F.ownLog and #LogWrites==1 and F.logLabel()=="记录中 · 无站位")
assert(check.value.text=="已开启" and not check.fix.shown)
-- Without a log there is only the setting.
LoggingCombat(false);advance(46)
F.open("settings")
local switch,said=F.ui.settings.switches.advanced,#Chats
click(switch)
assert(Advanced=="0" and not Logging and #LogWrites==2 and #Chats==said)
-- Refused in silence, refused with an error, or no such call at all.
for _,refuse in ipairs({function() return false end,function() error("blocked") end,false}) do
    C_CVar.SetCVar=refuse or nil
    click(switch)
    said=said+1
    assert(Advanced=="0" and not switch.on and #Chats==said and Chats[said]:find("没能改动") and #LogWrites==2)
end

-- CASE Demo, settings, privacy, reset and minimap actions
setup()
local cmd=SlashCmdList.FOREVERLENS
cmd("demo")
local ui=F.ui
assert(F.current.demo and #F.history==0 and F.tab=="Overview" and ui.root.shown)
assert(F.current.review.count==3 and #F.current.review.group==3)
local o=F.sections.Overview.frame
local w=o.layouts.wipe
assert(o.shown and w.shown and words(w.strip.line)=="01:17–01:21 · 3 人阵亡 · 3 人死于 星辰坠落" and w.more.shown)
assert(ui.state.shown and not ui.report.all.shown and not ui.report.older.shown)
click(w.more)
local d=F.sections.Deaths.frame
assert(F.tab=="Deaths" and d.shown and not o.shown and d.detail.answer.advice.text:find("星辰坠落"))
tab("DamageDone")
local r=F.sections.Ranking.frame
assert(r.rows[3].name.text=="雾行")
click(r.rows[3])
assert(r.detail.rows[1].icon.tex.iconID==132223 and r.detail.rows[1].name.text=="近战攻击")
click(ui.nav.settings)
assert(ui.view=="settings" and ui.settings:IsVisible())
click(ui.settings.switches.hideNames); click(ui.settings.switches.button)
assert(not ui.mini.shown and F.db.iconHinted)
click(ui.settings.switches.button)
assert(ui.mini.shown and F.db.hideNames and ui.settings.switches.hideNames.on)
click(ui.nav.report)
assert(not ui.menu and not ui.settings:IsVisible())
assert(not r.rows[3].name.text:find("雾行") and not r.rows[3].tip:find("雾行"))
assert(not words(r.detail.who):find("雾行"))
click(ui.mini,"RightButton")
assert(ui.view=="settings" and ui.root.shown)
click(ui.nav.report)
tab("Overview")
cmd("reset"); assert(ui.root.scale==1)
cmd("demo")
assert(not F.demo and not F.current and #F.history==0)
assert(F.ui.view=="home" and F.pages.home.frame:IsVisible() and not o:IsVisible() and not r:IsVisible() and not ui.report.shown)
cmd("");assert(not ui.root.shown)
ForeverLens_CompartmentClick(nil,"RightButton")
assert(ui.root.shown and ui.view=="settings")
assert(not ForeverLensDB.history and not ForeverLensDB.cache and not ForeverLensDB.current)
-- The sample is a wipe, but nobody fought it. It never enters the saved results.
assert(#ForeverLensDB.fights==0 and not next(F.results))
assert(not Subscriptions.COMBAT_LOG_EVENT_UNFILTERED and not Subscriptions.COMBAT_LOG_EVENT)

-- CASE English locale, all tabs and small screen
UIParent:SetSize(768,480)
setup()
SlashCmdList.FOREVERLENS("demo")
local ui=F.ui
assert(F.title=="ForeverLens" and ui.root.scale<1)
assert(ui.root.w*ui.root.scale<=768 and ui.root.h*ui.root.scale<=480)
for _,key in ipairs(F.tabs) do
    tab(key)
    local name=F.sections[key] and key or "Ranking"
    assert(F.tab==key and F.sections[name].frame.shown)
    for other,section in pairs(F.sections) do
        assert(other==name or not section.frame or not section.frame.shown)
    end
end
local r=F.sections.Ranking.frame
for _,key in ipairs({"DamageDone","HealingDone","DamageTaken"}) do
    tab(key)
    assert(r.rows[1].shown and r.detail.rows[1].shown and words(r.detail.who)~="")
    assert(ui.report.variants.HealingDone.shown==(key=="HealingDone"))
    assert(ui.report.variants.DamageTaken.shown==(key=="DamageTaken"))
end
variant("DamageTaken",2)
assert(F.ui.variant.DamageTaken=="AvoidableDamageTaken" and r.rows[1].shown and r.detail.answer.advice.text:find("Starfall"))
tab("HealingDone"); variant("HealingDone",2)
assert(F.ui.variant.HealingDone=="Absorbs" and r.rows[1].shown)
tab("Overview")
assert(words(F.sections.Overview.frame.layouts.wipe.strip.line)=="01:17–01:21 · 3 died · 3 to Starfall")
tab("Deaths")
assert(F.sections.Deaths.frame.detail.answer.advice.text:find("Starfall"))
SlashCmdList.FOREVERLENS("settings")
assert(ui.view=="settings" and ui.settings.state.text=="Waiting for instance")
SlashCmdList.FOREVERLENS("help"); SlashCmdList.FOREVERLENS("status")
assert(Chats[#Chats]:find("Segments: 0",1,true))

-- CASE Wipe, matching ID zero, death evidence, asynchronous deaths and next kill
setup();F.db.foldAway=false
start("Eclipse")
local calls=ApiCalls
for i=1,80 do fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,0) end
advance(104)
assert(calls==ApiCalls)
finish("Eclipse",0)
Restriction=true; advance(1)
assert(not F.current and calls==ApiCalls)
Restriction=false; fire("ADDON_RESTRICTION_STATE_CHANGED",1,0)
advance(.9)
assert(F.current and F.current.result=="wipe" and not F.current.stats)
session(0,"Eclipse",104,20)
fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,0);advance(7)
assert(F.current.id==0 and F.current.result=="wipe" and F.tab=="Overview")
-- The card reports the pull. The panel stays closed until it is asked for.
local card=F.ui.glance
assert(F.current.review.count==3 and card.shown and not F.ui.root)
assert(words(card.box.cause):find("Starfall") and words(card.box.head):find("3 人阵亡") and card.falls.shown)
assert(not card.rows[1].shown and not card.modes.shown and not card.loot.shown)
local row=F.current.stats.Deaths.rows[1]
assert(row.lastHit.name=="Starfall" and row.entries[2].heal and row.entries[3].icon==132223)
assert(math.abs(row.entries[3].delta-4.7)<.01)
assert(F.current.stats.DamageDone.rows[1].rate>190)
click(card.open)
assert(F.ui.root.shown and not card.shown and F.tab=="Overview")
start("Eclipse")
local before=ApiCalls
tab("HealingDone")
assert(F.current.id==0 and ApiCalls==before)
advance(120);session(1,"Eclipse",120,20);finish("Eclipse",1)
advance(1)
assert(F.current.id==1 and F.current.result=="kill" and F.tab=="Overview" and not card.shown)
assert(#F.current.review.group==0 and not F.current.review.common)
click(F.ui.report.older); assert(F.current.id==0 and F.current.result=="wipe")
click(F.ui.report.newer); assert(F.current.id==1 and F.current.result=="kill")

-- CASE Same-boss stale segment, ambiguous pair, changed name and duration mismatch
raidSession(12,104,10)
setup()
assert(F.current.id==12)
start(F.encounters[3341].name); advance(104); finish(F.encounters[3341].name,0); advance(8)
assert(F.current.result=="wipe" and not F.current.id and not F.current.stats)
F.open("report"); click(F.ui.report.all)
-- Two attempts at the same boss. Only the new attempt has a result.
assert(F.ui.view=="evening" and listed()=="月蚀女祭司 未击杀 XW")
pick(2)
assert(F.current.id==12 and not F.current.result and F.ui.view=="report")
local p={name="Eclipse",duration=104,before={[12]=true}}
assert(not F.correlate(p,{{id=1,name="Other",duration=104}}))
assert(not F.correlate(p,{{id=1,name="Eclipse",duration=10}}))
assert(not F.correlate(p,{{id=1,name="Eclipse",duration=104},{id=2,name="Eclipse",duration=106}}))
assert(F.correlate(p,{{id=13,name="Eclipse (2)",duration=104}}).id==13)
assert(not F.correlate(p,{{id=13,name="Eclipse guardian",duration=104}}))
assert(F.correlate(p,{{id=13,name="Eclipse （2）",duration=104}}).id==13)
local b=F.encounters[3341]
p.name,p.encounter=b.name,b.encounter
for name,item in pairs(F.named) do
    if item==b and name~=F.nameKey(b.name) then
        assert(F.correlate(p,{{id=13,name=name.." (2)",duration=104}}).id==13)
    end
end
p.encounter=3349
assert(not F.correlate(p,{{id=13,name=p.name,duration=104}}))

-- CASE Restriction lift without an event, a late first readable list and stale timers
setup()
start("Eclipse");advance(50);finish("Eclipse",1)
local calls=ApiCalls
Restriction=true;advance(8)
assert(not F.current and calls==ApiCalls)
Restriction=false;advance(1.2)
assert(F.current.result=="kill" and not F.current.id and F.pending)
session(0,"Eclipse",50,20)
advance(5)
assert(F.current.id==0 and F.current.result=="kill" and not F.pending)
start("Eclipse");advance(45);finish("Eclipse",0)
Restriction=true;advance(3);Restriction=false;advance(4)
assert(F.pending and F.current.result=="wipe")
advance(5)
assert(not F.pending and not F.current.id)
start("Eclipse");advance(60);finish("Eclipse",1)
Restriction=true;advance(7);Restriction=false
start("Eclipse")
calls=ApiCalls
advance(20)
assert(ApiCalls==calls and not F.pending and F.encounter)

-- CASE Hidden and missing fields, unavailable API, partial rows, digest safety
setup()
raidSession(1,104,3)
local person=Data[1][0].combatSources[1]
person.totalAmount,person.name,person.sourceGUID=SECRET,SECRET,SECRET
local d=Data[1][9].combatSources[1]
d.sourceGUID,d.name,d.deathTimeSeconds=SECRET,SECRET,SECRET
Recaps[1][2].spellName, Recaps[1][2].amount=SECRET,SECRET
BrokenMetric=6
F.refresh(true)
assert(F.current.stats.DamageDone.partial and #F.current.stats.DamageDone.rows==2)
assert(not F.current.stats.Dispels.known)
assert(not F.current.stats.Deaths.rows[3].time)
F.open("Deaths")
local v=F.sections.Deaths.frame
click(v.roll.rows[3])
assert(words(v.detail.who)=="身份未提供 — 阵亡" and v.roll.rows[3].time.text=="—")
tab("Overview")
local o=F.sections.Overview.frame
-- A party shares one table. What the game did not say is a dash there, never a zero.
local party=o.layouts.party.table
assert(party:IsVisible() and not o.layouts.kill and party.heads[6].key=="Dispels" and party.heads[5].key=="Interrupts")
assert(party.rows[1].cells[6].text.text=="—" and party.rows[1].cells[5].text.text=="2,000")
-- This member's damage is hidden and the healing is not. That is no zero either.
assert(party.rows[3].name.text=="Test1" and party.rows[3].cells[1].text.text=="—" and party.rows[3].cells[2].text.text=="29")
assert(party.totals[1].text=="—" and party.totals[6].text=="—" and party.totals[5].text=="6,000")
local flag=F.ui.report.flag
assert(flag.shown and flag.caption.text=="数据不全")
assert(flag.tip=="伤害  ·  部分数据\n驱散  ·  无数据\n阵亡  ·  部分数据")
-- A larger group has a column for each metric.
raidSession(2,104,9)
Data[2][0].combatSources[1].totalAmount=SECRET
F.refresh(true)
assert(F.current.id==2 and not party:IsVisible() and flag.shown)
local k=o.layouts.kill
assert(k.shown and words(k.dispels.head.figures)=="—" and k.dispels.note.text=="无数据" and not k.dispels.rows[1].shown)
assert(words(k.damage.head.figures)=="—" and k.damage.rows[1].name.text=="Test2" and k.damage.rows[8].shown and not k.damage.rows[9].shown)
assert(words(k.healing.head.figures)=="45.0k 秒疗 433")
Available=false; F.refresh(true)
assert(F.hint=="Unavailable")
C_DamageMeter=nil; F.refresh(true)
assert(F.hint)
C_DeathRecap=nil; assert(not F.plain(SECRET))
SlashCmdList.FOREVERLENS("status")
assert(Chats[#Chats]:find("读不到伤害统计"))

-- CASE The party table never gives a member somebody else's figure
setup()
raidSession(1,100,5)
-- Two rows of damage taken carry the first member's identity. The larger one is not theirs for certain.
Data[1][7].combatSources[4].sourceGUID="A1"
Data[1][7].combatSources[4].totalAmount=9000
F.refresh(true);F.open("report")
local t=F.sections.Overview.frame.layouts.party.table
local function cell(row,n) return t.rows[row].cells[n].text.text end
assert(t:IsVisible() and t.rows[1].name.text=="Test1" and cell(1,1)=="50" and cell(1,3)=="—" and cell(2,3)=="4,000")
tab("DamageDone")
assert(words(F.sections.Ranking.frame.detail.figures.DamageTaken.value)=="—")
-- Somebody left before this fight was read. Nothing ties their figures together any more.
raidSession(2,100,5);leave("A3")
F.refresh(true);tab("Overview")
assert(t.rows[3].name.text=="身份未提供" and cell(3,1)=="30" and cell(3,2)=="—" and cell(3,7)=="—" and not t.rows[6].shown)
assert(cell(4,1)=="20" and cell(4,7)=="0" and t.rows[2].me.shown)
-- A click opens that very row, not the first member of the list.
click(t.rows[3])
local r=F.sections.Ranking.frame
assert(F.tab=="DamageDone" and F.ui.selected==3 and words(r.detail.who)=="身份未提供" and words(r.detail.sum):find("秒伤 30$"))

-- CASE First cluster counts distinct members, skips ties and ignores late cleanup
setup()
local function death(p,t,id)
    return {person=p,time=t,lastHit={spell=id,name="hit"..id}}
end
local s={result="wipe",size=20,stats={Deaths={rows={death("a",1,1),death("a",2,1),death("b",3,1),
    death("a",11,16),death("b",14,16),death("c",16,18),death("d",17,18),death("e",30,5),death("f",31,5),death("g",32,5)}},
    AvoidableDamageTaken={rows={}}}}
F.review(s)
assert(#s.review.group==4 and s.review.group[1].time==11 and not s.review.common)
s.stats.Deaths.rows[7].lastHit.spell=16
F.review(s);assert(s.review.count==3)
s.result="kill";F.review(s); assert(not s.review.common and #s.review.group==0)
s.encounter=3341
assert(F.advice(s,1294728) and not F.advice(s,1269546))

-- CASE Forty-person roster scrolls, long spell list and reset clearing data
raidSession(11,150,40)
for i=1,15 do Details[11][0].A1.combatSpells[i]={spellID=1234+i,totalAmount=200-i} end
setup(); F.open("DamageDone")
assert(#F.current.stats.DamageDone.rows==40)
local r=F.sections.Ranking.frame
assert(#r.rows==20 and r.rows[20].name.text=="Test20" and r.thumb.bar.shown)
-- The same member's other figures stand below the spells.
assert(words(r.detail.who)=="Test1" and r.detail.rest.shown and r.detail.rows[8].shown and not r.detail.rows[9].shown and r.detail.thumb.bar.shown)
wheel(r.detail,-1)
assert(F.ui.offsetR==2 and r.detail.rows[1].name.text=="Spell 1237")
for i=1,9 do wheel(r.detail,-1) end
-- The fifteen spells are far less than this member's total. The last line says how much is left.
assert(F.ui.offsetR==8 and r.detail.rows[7].name.text=="Spell 1249")
assert(r.detail.rows[8].name.text=="其他" and r.detail.rows[8].total.text=="37.1k" and r.detail.rows[8].share.text=="92.8%")
wheel(r,-1)
assert(F.ui.offset==3 and r.rows[1].name.text=="Test4" and F.ui.selected==1)
click(r.rows[6])
assert(F.ui.selected==9 and F.ui.offsetR==0 and words(r.detail.who)=="Test9")
for i=1,12 do wheel(r,-1) end
assert(F.ui.offset==20 and r.rows[20].name.text=="Test40")
click(r.rows[20]);assert(words(r.detail.who)=="Test40" and r.rows[20].chosen.shown)
wheel(r,1)
assert(F.ui.offset==17 and r.rows[20].name.text=="Test37" and not r.rows[20].chosen.shown)
-- Nobody marked this fight as a boss. A reset of the meter takes it away.
Sessions={};fire("DAMAGE_METER_RESET");advance(7)
assert(not F.current and not next(F.cache) and #F.history==0 and not r:IsVisible() and F.sections.Start.frame.shown)
raidSession(11,120,5)
F.refresh()
assert(F.current.name==F.encounters[3341].name and not F.current.result and #F.current.stats.DamageDone.rows==5)
assert(r.shown and r.rows[5].shown and not r.rows[6].shown)

-- CASE Many historical sessions and repeated UI opening
for i=1,35 do raidSession(i,90,2) end
setup();F.open("report")
assert(#F.history==30 and F.current.id==35)
click(F.ui.report.all)
local v=F.pages.evening.frame
-- One boss with thirty attempts. The table reaches attempts that no longer fit in the left row.
assert(listed()=="月蚀女祭司 — +18XXXXXXXXXXXX" and v.count.text=="共 30 场" and v.scroll.bar.shown)
for i=1,32 do wheel(v.card,-1) end
pick(30)
assert(F.current.id==6 and F.ui.view=="report" and F.ui.report.count.text:find("1 / 30"))
F.open("home")
local objects=#UIObjects
for i=1,35 do F.toggle(); F.toggle(); F.refresh() end
assert(F.ui.view=="home" and #UIObjects==objects and #UISpecialFrames==1 and F.current.id==6)
click(F.ui.nav.report);click(F.ui.report.all);click(F.ui.nav.report)
assert(#UIObjects==objects and F.ui.view=="report")

-- CASE A key cast raises an alarm only with evidence, and member labels stay anonymous
setup()
session(12,"Shriek",104,8)
F.results[12]={encounter=3346,result="wipe",size=8}
Data[12][9].combatSources={}
Data[12][8].combatSources={}
Data[12][5].combatSources={}
F.refresh(true)
-- The old name of the page still opens it.
F.open("Review")
local ui=F.ui
local o=F.sections.Overview.frame
local k=o.layouts.kill
-- A failed pull that nobody died in has no order of deaths to lead with.
assert(F.tab=="Overview" and k.shown and not o.layouts.wipe and words(k.head.figures)=="0 / 8 人")
assert(k.none.text=="" and not k.falls[1].shown and not k.more.shown)
-- No interrupt is no proof that a cast got through, and somebody did dispel.
assert(words(k.interrupts.head.figures)=="0" and words(k.dispels.head.figures)=="36,000" and not k.alarms[1].shown)
click(k.interrupts.head)
local a=F.sections.Actions.frame
assert(F.tab=="Actions" and a.shown and not o.shown)
local kicks,cleanses=a.Interrupts,a.Dispels
assert(words(kicks.head.figures)=="0" and kicks.empty.text=="" and not kicks.card.shown and not kicks.rows[1].shown)
assert(words(cleanses.head.figures)=="36,000" and cleanses.empty.text=="" and not cleanses.card.shown)
assert(cleanses.rows[1].name.text=="Test1" and cleanses.rows[1].cells[1].text=="8,000")
-- The spell shows in the damage this player took, so that cast was not stopped.
Details[12][7].A2.combatSpells[1].spellID=1269546
F.refresh(true)
assert(kicks.card.shown and words(kicks.card.line)=="尖啸" and words(kicks.card.note)=="没有断住" and kicks.card.advice.text:find("补断"))
assert(words(kicks.head.figures)=="0" and not cleanses.card.shown)
F.db.hideNames=true; F.draw()
assert(cleanses.rows[1].name.text=="成员 1" and cleanses.rows[1].tip:find("^成员 1\n") and not cleanses.rows[1].tip:find("Test"))
assert(words(kicks.card.line)=="尖啸")
-- Nobody dispelled in more than a minute of a fight that asks for it.
Data[12][6].combatSources={}
F.refresh(true)
assert(cleanses.card.shown and words(cleanses.card.line)=="解诅咒" and words(cleanses.card.note)=="驱散 0 次")
tab("Overview")
assert(words(k.alarms[1].line)=="尖啸" and k.alarms[1].tip:find("补断") and k.alarms[2].shown and words(k.alarms[2].line)=="解诅咒")
-- A count is all the game reports: nobody is named as having missed anything.
for _,item in ipairs(UIObjects) do
    local text=item.shown and item.text or ""
    assert(not text:find("漏断") and not text:find("漏驱"), text)
end
-- A short fight may not have asked for it, and an unread list proves nothing.
Sessions[1].durationSeconds=59; F.refresh(true)
assert(k.alarms[1].shown and not k.alarms[2].shown)
Sessions[1].durationSeconds=104; BrokenMetric=6; F.refresh(true)
assert(words(k.dispels.head.figures)=="—" and k.dispels.note.text=="无数据" and not k.alarms[2].shown)
BrokenMetric=5; F.refresh(true)
assert(words(k.interrupts.head.figures)=="—" and k.alarms[1].shown and k.alarms[2].shown)
tab("Actions")
assert(words(kicks.head.figures)=="—" and kicks.empty.text=="无数据" and kicks.card.shown)
-- Somebody's death proves it too, but only as a hit.
session(13,"Shriek",104,8)
F.results[13]={encounter=3346,result="wipe",size=8}
Recaps[3][2].spellId=1269546
F.refresh(true)
assert(F.current.id==13 and not kicks.card.shown)
Recaps[3][3]={event="SPELL_DAMAGE",timestamp=95.3,spellId=1269546,amount=130,overkill=-1,currentHP=160,sourceName="Shriek"}
F.refresh(true)
assert(kicks.card.shown)

-- CASE Missing death recap IDs, duplicated rows and missing timestamps
setup()
raidSession(13,104,5)
local list=Data[13][9].combatSources
list[1].deathRecapID=0
list[2].deathRecapID=nil
list[3].deathTimeSeconds=SECRET
list[4]=list[1]
list[5]=list[3]
F.refresh(true)
F.open("Deaths")
local d=F.current.stats.Deaths
assert(d.partial and #d.rows==3)
assert(d.rows[1].time==62 and #d.rows[1].entries==0 and not d.rows[1].lastHit)
assert(d.rows[2].time==64 and not d.rows[3].time)
local v=F.sections.Deaths.frame
local rows=v.roll.rows
assert(rows[1].time.text=="01:02" and rows[3].time.text=="—" and not rows[4].shown)
assert(v.detail.missing.text=="无明细" and not v.detail.rows[1].shown and not v.detail.answer.shown)
-- Without a recap a record stays unconfirmed. It is counted apart and names no cause.
assert(words(v.strip.line)=="2 条阵亡记录待核实" and F.ui.report.tabs.Deaths.count.text=="1")
assert(rows[1].hit.text=="待核实" and rows[3].hit.text=="Starfall" and words(v.causes[1].line)=="Starfall 1" and not v.causes[2].shown)
-- An undated record has no place on the timeline.
local marks=0
for _,mark in ipairs(v.lane.marks) do if mark.shown then marks=marks+1 end end
assert(marks==2)
-- Nobody knows when this member fell, so nothing says it was the first.
assert(not words(v.strip.line):find("最先"))

-- CASE Debounced refresh and lazy per-member spell fetches
raidSession(0,120,40)
setup()
local before=ApiCalls
for i=1,100 do fire("DAMAGE_METER_CURRENT_SESSION_UPDATED") end
Data[0][0].combatSources[1].totalAmount=444000
advance(1)
assert(ApiCalls-before<=2 and F.current.dirty)
assert(not F.current.stats and not next(F.cache))
SlashCmdList.FOREVERLENS("")
assert(F.ui.view=="home" and not F.current.stats and not next(F.cache))
click(F.ui.nav.report)
assert(F.current.stats.DamageDone.rows[1].amount==444000 and not F.current.dirty)
-- What could have been avoided is read with the fight, for everyone. Any other spells wait for a click.
for _,row in ipairs(F.current.stats.AvoidableDamageTaken.rows) do assert(#row.entries==2) end
assert(not F.current.stats.DamageDone.rows[1].entries and not F.current.stats.DamageTaken.rows[2].entries)
local old=ApiCalls
F.draw();F.draw()
assert(F.tab=="Overview" and ApiCalls==old)
tab("DamageTaken")
assert(ApiCalls-old==1)
variant("DamageTaken",2)
local r=F.sections.Ranking.frame
click(r.rows[1]);click(r.rows[2]); assert(ApiCalls-old==1 and r.detail.rows[1].shown)
variant("DamageTaken",1); assert(ApiCalls-old==1)
click(r.rows[2]); assert(ApiCalls-old==2)
tab("Actions")
local a=F.sections.Actions.frame
-- What a member interrupted with stands in the row. The rows on the page are read, each of them once.
assert(ApiCalls-old==42 and a.Interrupts.rows[20].shown and words(a.Interrupts.rows[1].with)~="" and not a.Interrupts.card.shown)
wheel(a.Interrupts.zone,-1)
assert(ApiCalls-old==45)
tab("Deaths"); tab("Overview"); tab("Actions")
assert(ApiCalls-old==45)

-- CASE A report that was read survives a later read that finds nothing
setup()
start("Eclipse");advance(104);session(0,"Eclipse",104,8);finish("Eclipse",0);advance(15)
assert(#F.current.stats.DamageDone.rows==8)
click(F.ui.glance.close)
-- Late news arrive while nobody is looking, so the report is read again when it is opened.
fire("DAMAGE_METER_COMBAT_SESSION_UPDATED");advance(1)
assert(F.current.dirty)
local held=Data[0]
Data[0]={}
F.open("report")
assert(F.current.result=="wipe" and #F.current.stats.DamageDone.rows==8 and F.current.stats.DamageDone.total==36000)
click(F.ui.report.reload)
assert(#F.current.stats.DamageDone.rows==8 and #F.current.stats.Deaths.rows==3 and not F.ui.report.flag.shown)
-- With the numbers back it takes the new ones.
Data[0]=held
Data[0][0].combatSources[1].totalAmount=444000
click(F.ui.report.reload)
assert(F.current.stats.DamageDone.rows[1].amount==444000 and F.current.stats.DamageDone.total==472000)

-- CASE First visit builds only the visible page and reuses controls and art
setup()
local u=F.ui
assert(not u.root and not u.glance)
F.open("report")
local first=F.sections.Start.frame
assert(first.shown and u.report and not u.journal and not u.settings and not F.pages.evening.frame and not u.desktop)
assert(not u.zones and not u.loot and not u.tactics and not u.lab)
for _,name in ipairs({"Overview","Ranking","Actions","Deaths"}) do assert(not F.sections[name].frame) end
local function scenes()
    local seen,count={},0
    for _,o in ipairs(UIObjects) do
        if type(o.iconID)=="string" and o.iconID:find("Scene",1,true) and not seen[o.iconID] then
            seen[o.iconID],count=true,count+1
        end
    end
    return count
end
-- One picture stands behind the start page. Without a fight there is nothing to read again.
assert(scenes()==1 and first.scene.tex.iconID==F.zones["2981"].texture)
assert(first.try.shown and first.guide.shown and not first.reload.shown and not first.browse.shown and not first.segment.shown)
click(u.close)
F.openGuide("3341")
assert(u.journal.shown and u.tactics.shown and not u.loot and not F.pages.evening.frame and not u.desktop and not u.zones)
assert(scenes()==1 and u.journal.scene.tex.iconID==F.zones["2981"].texture)
click(u.journal.zones)
-- The list of instances is text. Only the instance on screen loads its picture.
assert(u.menu=="zones" and #u.zones.items==#F.guideZones and scenes()==1)
click(u.zones.items[#u.zones.items])
assert(not u.menu and u.book.zone==F.guideZones[#F.guideZones] and scenes()==2)
assert(u.journal.scene.tex.iconID==u.book.zone.texture)
click(u.nav.loot)
assert(u.loot.shown and not u.tactics.shown)
click(u.nav.report)
click(first.try)
assert(F.demo and F.sections.Overview.frame.shown and not first.shown)
click(u.state)
assert(first.shown and not F.sections.Overview.frame:IsVisible())
click(u.nav.settings); click(u.nav.settings)
click(first.guide)
assert(u.view=="guide" and u.journal.shown and not u.report.shown)
click(u.nav.report)
local n=#UIObjects
for i=1,4 do
    F.openGuide("3341");click(u.journal.zones);click(u.zones.items[i]);click(u.nav.loot);click(u.nav.report)
    click(first.try);click(u.state);click(u.nav.settings);click(u.nav.settings);click(u.close);F.open("report")
end
assert(n==#UIObjects and #UISpecialFrames==1)

-- CASE Timer updates only load the active report, including a transition from the journal
local metrics,deaths=0,0
local get,recap=C_DamageMeter.GetCombatSessionFromID,C_DeathRecap.GetRecapEvents
C_DamageMeter.GetCombatSessionFromID=function(...) metrics=metrics+1;return get(...) end
C_DeathRecap.GetRecapEvents=function(...) deaths=deaths+1;return recap(...) end
raidSession(1,90,40)
setup()
F.openGuide("3341");F.openJournal("loot");F.toggleMenu("zones")
assert(metrics==0 and deaths==0 and F.current.dirty and not F.current.stats)
raidSession(2,120,40)
fire("DAMAGE_METER_COMBAT_SESSION_UPDATED");advance(1)
assert(F.current.id==2 and metrics==0 and deaths==0)
Combat=true;fire("PLAYER_REGEN_DISABLED")
click(F.ui.nav.report)
local first=F.sections.Start.frame
assert(first.shown and F.ui.report.name.text==F.encounters[3341].name and first.caption.text=="战斗中" and first.note.text=="战斗中没有数字，脱战后更新")
assert(metrics==0 and deaths==0)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(.6)
assert(metrics==8 and deaths==3 and F.current.stats and not F.current.dirty and not first.shown)
click(F.ui.nav.guide)
Data[2][0].combatSources[1].totalAmount=444000
advance(7)
assert(metrics==8 and deaths==3 and F.current.dirty)
click(F.ui.nav.report)
assert(metrics==16 and deaths==6 and F.current.stats.DamageDone.rows[1].amount==444000)
for i=1,15 do F.draw();F.toggle();F.toggle() end
assert(metrics==16 and deaths==6 and not F.current.dirty)
-- Opening settings over the home page does not pay for a hidden report.
F.toggle()
Data[2][0].combatSources[1].totalAmount=555000
fire("DAMAGE_METER_COMBAT_SESSION_UPDATED");advance(1)
assert(metrics==16 and F.current.dirty)
F.open("settings")
assert(metrics==16 and F.ui.view=="settings" and F.ui.settings:IsVisible() and F.current.dirty)
click(F.ui.nav.settings);click(F.ui.nav.report)
assert(metrics==24 and F.current.stats.DamageDone.rows[1].amount==555000)
F.open("desktop");F.open("picker");F.open("settings")
assert(metrics==24 and deaths==9)

-- CASE A disabled meter still permits instance logging and allows local demo
Zone,InstanceID="raid",2981
C_DamageMeter=nil
setup()
assert(F.hint and Logging and #LogWrites==1)
start("Eclipse"); advance(15); finish("Eclipse",0);advance(8)
-- The result is known without the meter. The card says why it has no numbers.
local card=F.ui.glance
assert(card.shown and words(card.box.head)=="读不到伤害统计" and not card.box.advice.shown and not card.rows[1].shown)
SlashCmdList.FOREVERLENS("review")
assert(F.current.result=="wipe" and not F.current.stats and not card.shown)
local first=F.sections.Start.frame
assert(first.shown and F.ui.report.name.text=="Eclipse" and first.caption.text=="读不到伤害统计" and first.note.text=="")
assert(F.ui.report.badge.caption.text=="未击杀" and not F.ui.report.tabs.DamageDone.shown and F.ui.report.mana.shown)
SlashCmdList.FOREVERLENS("demo")
assert(F.current.demo)
SlashCmdList.FOREVERLENS("demo")
assert(not F.demo and F.current.result=="wipe" and not F.current.stats)
assert(#LogWrites==1)

-- CASE Do not reopen an externally stopped log until re-entry
Zone,InstanceID,Logging="party",329,true
setup()
assert(not F.ownLog and #LogWrites==0)
Logging=false
fire("ZONE_CHANGED_NEW_AREA"); advance(8)
fire("PLAYER_REGEN_ENABLED"); advance(8)
assert(#LogWrites==0)
Zone="none"; fire("ZONE_CHANGED_NEW_AREA")
Zone="party"; fire("ZONE_CHANGED_NEW_AREA")
assert(Logging and F.ownLog and #LogWrites==1)
Logging=false;F.syncLog()
Logging=true; F.syncLog()
Zone="none";fire("ZONE_CHANGED_NEW_AREA");advance(400)
assert(Logging and not F.ownLog and #LogWrites==1)

-- CASE An apparent Feign Death cannot seed the wipe cluster
setup()
session(8,"Boss",104,20)
F.results[8]={encounter=3341,result="wipe",size=20}
Data[8][9].combatSources[1].classFilename="HUNTER"
Recaps[1][1].currentHP,Recaps[1][1].overkill=400,-1
F.refresh(true);F.open("Deaths")
assert(F.current.stats.Deaths.pending==1 and #F.current.review.group==0)
local v=F.sections.Deaths.frame
assert(words(v.detail.who)=="Test1 01:02 待核实 · 可能是假死" and v.roll.rows[1].hit.text=="待核实")
assert(words(v.strip.line)=="01:04 · 最先阵亡 · Test2 · Starfall" and not v.lane.band.shown and not v.roll.frame.bed[1].shown)
-- No advice for a death that may be none, and no cause counted for it.
assert(not v.detail.answer.shown and v.causes[1].tip=="Starfall\nTest2、Test3" and not v.causes[2].shown)
assert(F.current.review.first.time==64 and F.ui.report.tabs.Deaths.count.text=="2")
tab("Overview")
local o=F.sections.Overview.frame
local w=o.layouts.wipe
assert(words(w.head.figures)=="2 / 20 人 · 1 待核实" and w.roll.rows[1].hit.text=="待核实")
assert(words(w.strip.line)=="01:04 · 最先阵亡 · Test2 · Starfall")
Recaps[1][1].currentHP=90
F.refresh(true)
assert(not F.current.stats.Deaths.pending and #F.current.review.group==3 and F.current.review.count==3)
assert(words(w.strip.line)=="01:02–01:06 · 3 人阵亡 · 3 人死于 Starfall" and w.roll.rows[1].hit.text=="Starfall")
tab("Deaths")
assert(v.lane.band.shown and v.roll.frame.bed[1].shown and v.detail.answer.shown and v.detail.answer.advice.text:find("星辰坠落"))

-- CASE Logging API is not polled by panel redraws or repeated area notifications
-- A client without C_ChatInfo has one call for reading and switching, with one quota for both.
C_ChatInfo=nil
local logCalls, base = 0, LoggingCombat
function LoggingCombat(...) logCalls=logCalls+1;return base(...) end
Zone,InstanceID="raid",2981
session(1,"Raid",60,5)
setup()
assert(logCalls==2 and Logging and F.logging())
F.open("report")
for i=1,80 do
    F.draw(); F.logLabel()
    tab("HealingDone"); tab("DamageDone")
    click(F.ui.nav.settings); click(F.ui.logButton)
    fire("ZONE_CHANGED_NEW_AREA")
end
advance(7)
assert(logCalls==2 and not F.ui.menu)
for i=1,80 do SlashCmdList.FOREVERLENS("status") end
assert(logCalls==3)
Logging=false
advance(2);SlashCmdList.FOREVERLENS("status")
assert(not F.logging() and not F.ownLog and not Logging)
advance(25);fire("PLAYER_REGEN_ENABLED");advance(7)
assert(not Logging and #LogWrites==1)

-- CASE The log state is read without a quota, and by LoggingCombat when that answer is missing
local asked,base,info=0,LoggingCombat,C_ChatInfo
function LoggingCombat(...)
    if select("#",...)==0 then asked=asked+1 end
    return base(...)
end
Zone,InstanceID="raid",2981
setup()
local cmd=SlashCmdList.FOREVERLENS
for i=1,5 do advance(46);cmd("status") end
assert(Logging and F.ownLog and #LogWrites==1 and asked==0 and F.logLabel()=="记录中")
Logging=false;advance(46)
assert(asked==0 and F.suppressed and F.logLabel()=="已暂停记录")
cmd("log on")
assert(Logging and #LogWrites==2 and asked==0)
-- No answer, a hidden one and an error are not a state.
for i,answer in ipairs({function() end,function() return SECRET,SECRET end,function() error("restricted") end}) do
    C_ChatInfo={IsLoggingCombat=answer}
    advance(2);cmd("status")
    assert(asked==i and F.logging()==true and F.ownLog and F.advanced())
end
C_ChatInfo=nil
advance(2);cmd("status")
assert(asked==4 and F.logging()==true)
-- The running file knows its format. The setting only counts while the client does not tell.
C_ChatInfo={IsLoggingCombat=function() return true,false end}
advance(2);cmd("status")
assert(asked==4 and F.advancedOn() and not F.advanced() and F.logLabel()=="记录中 · 无站位")
C_ChatInfo={IsLoggingCombat=function() return true,SECRET end}
advance(2);cmd("status")
assert(asked==4 and F.advanced() and #LogWrites==2)
-- Switching still has the quota. A start that was refused is tried again.
C_ChatInfo=info
local switch,refused=LoggingCombat,0
function LoggingCombat(...)
    if select("#",...)>0 and refused==0 then refused=1;return nil end
    return switch(...)
end
Logging=false;advance(46);cmd("log on")
assert(not Logging and refused==1 and F.logging()==false and F.logLabel()=="未在记录" and #LogWrites==2)
advance(12)
assert(Logging and F.ownLog and #LogWrites==3 and asked==4)

-- CASE Without C_ChatInfo the format of our own log is still known
C_ChatInfo=nil
Advanced="0"
Zone,InstanceID="raid",2981
setup()
F.open("report")
local check=F.sections.Start.frame.checks[3]
assert(Logging and F.ownLog and F.logLabel()=="记录中 · 无站位" and check.fix.shown)
-- Switched on in the game's own options. The file that is already running stays as it was.
Advanced="1";advance(46)
assert(F.advancedOn() and not F.advanced() and F.logLabel()=="记录中 · 无站位" and check.fix.shown)
click(check.fix)
assert(Logging and F.ownLog and LogFormat=="1" and #LogWrites==3 and F.logLabel()=="记录中" and not check.fix.shown)
Advanced="0";advance(46)
assert(F.logLabel()=="记录中" and #LogWrites==3)

-- CASE Shared logging quota misses a setter then recovers without duplicate writes
C_ChatInfo=nil
local attempts, base = 0, LoggingCombat
function LoggingCombat(...)
    attempts=attempts+1
    if attempts==2 then return nil end
    return base(...)
end
Zone,InstanceID="party",329
setup()
assert(attempts==2 and not Logging and F.logging()==nil and #LogWrites==0)
advance(6)
assert(Logging and F.ownLog and attempts==4 and #LogWrites==1)
advance(20)
assert(attempts==4 and #LogWrites==1)

-- CASE Cancel stale recording retry after leaving instance
C_ChatInfo=nil
local attempts, base = 0, LoggingCombat
function LoggingCombat(...)
    attempts=attempts+1
    if attempts==1 then return nil end
    return base(...)
end
Zone,InstanceID="party",329
setup()
assert(not Logging and attempts==1)
Zone="none";fire("ZONE_CHANGED_NEW_AREA");advance(20)
assert(attempts==2 and not Logging and #LogWrites==0)

-- CASE Complete raid directory without combat data and stability on theme switches
Zone, InstanceID="raid",2981
setup()
local ui,cmd=F.ui,SlashCmdList.FOREVERLENS
-- The raid page became the fight list. With no fights it offers the sample.
cmd("raids")
local v=F.pages.evening.frame
assert(ui.root.shown and ui.view=="evening" and not ui.menu)
assert(v.blank.title.text=="还没有首领战记录" and v.blank.main:IsVisible() and listed()=="" and not v.card.shown and not ui.settings)
cmd("攻略")
local j=ui.journal
assert(j.shown and not ui.menu and ui.book.zone==F.zones["2981"] and #j.raids==#F.raids)
local ids,faces,objects={},{},#UIObjects
for n,total in ipairs({9,13,1}) do
    local raid=F.raids[n]
    for _,b in ipairs(j.raids) do
        if b.zone==raid then click(b) end
    end
    assert(ui.book.zone==raid and #raid.guide==total and j.name.text==raid.name and j.scene.tex.iconID==raid.texture)
    assert(j.sub.text:find(total.." 个首领",1,true))
    local uv=j.scene.tex.uv
    assert(uv[1]>=0 and uv[1]<uv[2] and uv[2]<=1 and uv[3]>=0 and uv[3]<uv[4] and uv[4]<=1)
    local seen,closed=0,false
    repeat
        local before=ui.book.offset
        for i,b in ipairs(j.rows) do
            local index=before+i
            -- The dangerous trash of the raid closes the list.
            assert(b.shown==(index<=total+1))
            if b.shown and index>total then
                assert(b.boss.trash==raid.trash and #raid.trash>0 and b.caption.text=="危险小怪")
                closed=true
            elseif b.shown and index>seen then
                assert(index==seen+1 and b.boss==raid.guide[index])
                seen=index
                local id,face=b.boss.encounter,b.boss.face
                assert(not ids[id] and not faces[face] and face>=1 and face<=23)
                ids[id],faces[face]=true,true
                assert(b.enabled and b.caption.text==b.boss.name and b.face.size>=36)
                assert(b.caption.wrap and b.caption.maxLines==2 and b.h>=b.face.size)
                local clipped=F.kit.measure(b.boss.name,12)>b.caption:GetWidth()
                assert(b.tip==(clipped and b.boss.name.."\n"..raid.name or nil))
                local uv=b.face.tex.uv
                assert(uv[1]>=0 and uv[2]<=1 and uv[3]>=0 and uv[4]<=1 and b.face.tex.iconID:find("RaidFaces",1,true))
            end
        end
        wheel(j.rows[1],-1)
    until before==ui.book.offset
    assert(seen==total and closed)
end
assert(ids[1084] and ids[3488] and ids[3341] and #faces==23)
assert(#F.history==0 and not F.current and not F.db.progress)
local prior=j.name.color[1]
cmd("主题")
assert(F.db.light and ui.book.zone==F.raids[3] and j.shown and j.name.color[1]<prior)
assert(#UIObjects==objects)
click(ui.nav.settings)
objects=#UIObjects
local theme=ui.settings.theme
assert(theme.items[2].bg.shown and not theme.items[1].bg.shown)
click(theme.items[1])
assert(not F.db.light and theme.items[1].bg.shown and j.name.color[1]==prior)
for i=1,15 do
    cmd("团本"); cmd("theme"); cmd("攻略")
    for _,b in ipairs(j.raids) do click(b) end
    click(ui.nav.settings); click(theme.items[i%2+1]); click(ui.nav.settings)
end
assert(#UIObjects==objects and #LogWrites==1 and ForeverLensDB.light==F.db.light)

-- CASE Linked wipe, subsequent kill, every attempt listed and restricted playback
setup();F.db.foldAway=false
local name="月蚀女祭司"
start(name); advance(75); session(0,name,75,20); finish(name,0);advance(7)
SlashCmdList.FOREVERLENS("raids")
local ui=F.ui
local v=F.pages.evening.frame
assert(ui.view=="evening" and listed()==name.." 未击杀 W" and v.count.text=="共 1 场")
assert(v.bosses[1].tries.text=="开怪 1 次" and v.bosses[1].face.tex.iconID:find("RaidFaces",1,true))
assert(v.fight.index==1 and entry(1).tip=="第 1 次  ·  21:42\n未击杀  ·  01:15" and v.open.caption.text=="查看第 1 次的战报")
click(v.open)
assert(ui.view=="report" and F.current.id==0 and F.tab=="Overview" and F.sections.Overview.frame.shown)
click(ui.report.all)
local count=ApiCalls
start(name)
-- The list stays readable in combat. Nothing in it can be opened.
assert(ui.view=="evening" and not v.open.enabled and not v.deaths.enabled and not v.reload.enabled)
v.open.scripts.OnClick(v.open,"LeftButton")
advance(100); assert(ui.view=="evening" and ApiCalls==count and F.current.id==0)
session(1,name.." (2)",100,20);finish(name,1);advance(7)
assert(F.current.id==1 and F.current.result=="kill" and F.tab=="Overview")
assert(listed()==name.." 击杀 01:40 WK" and v.fight.index==1 and v.fight.r.result=="kill" and v.open.enabled)
pick(1)
assert(ui.report.count.text:find("2 / 2") and ui.report.older.enabled and not ui.report.newer.enabled)
click(ui.report.all)
start(name);advance(29);session(2,name,29,20);finish(name,0);advance(7)
assert(F.current.id==2 and #F.history==3 and listed()==name.." 击杀 01:40 WKW" and v.count.text=="共 3 场")
click(v.filter.items[4])
assert(listed()==name.." 未击杀 WW" and v.bosses[1].tries.text=="未击杀 2 次" and v.count.text=="共 2 场")
click(v.filter.items[2])
assert(listed()==name.." 击杀 01:40 WKW")
pick(2)
assert(F.current.id==1 and F.current.result=="kill" and ui.view=="report" and ui.report.badge.caption.text=="击杀")
assert(ui.report.sub.text:find(F.zones["2981"].name,1,true) and ui.report.sub.text:find("20 人"))
click(ui.report.all)
-- Only the outcome of a pull is saved: no member and none of their numbers.
assert(#F.db.fights==3 and F.db.fights[2].result=="kill" and F.db.fights[2].length==100)
local saved={id=true,name=true,length=true,result=true,map=true,kind=true,encounter=true,size=true,at=true,when=true,pull=true}
for _,f in ipairs(F.db.fights) do for key in pairs(f) do assert(saved[key],key) end end
-- The evening's list of pulls holds numbers and outcomes. The name is there for unknown bosses only.
saved={n=true,encounter=true,result=true,map=true,kind=true,size=true,length=true,when=true,at=true,name=true,fell=true,first=true,spell=true,deaths=true,
    till=true,group=true,cause=true,hits=true,before=true}
assert(#F.db.pulls==3)
for _,f in ipairs(F.db.pulls) do for key,value in pairs(f) do assert(saved[key],key);assert(key~="name" or not F.encounters[f.encounter]);assert(type(value)~="string" or not value:find("Test")) end end
assert(not F.db.progress and not F.db.results and not F.db.history and not F.progress)
-- A reset empties the client's list. Boss fights that were read stay, and the open one stays open.
Sessions={}; fire("DAMAGE_METER_RESET")
assert(#F.history==3 and F.index==2 and F.current.result=="kill" and F.current.duration==100)
local rows=v.rows
assert(listed()==name.." 击杀 01:40 WKW" and rows[1].cells[3].text=="未击杀" and rows[1].cells[4].text=="00:29" and rows[3].cells[4].text=="01:15")
assert(rows[2].chosen.shown and rows[2].cells[3].text=="击杀" and rows[2].cells[2].text=="21:42" and not rows[4].shown)
pick(3)
assert(F.current.result=="wipe" and F.current.duration==75 and #F.current.stats.DamageDone.rows==20 and ui.report.count.text=="第 1 / 3 场")

-- CASE Never open an older matching result when the most recent wipe has no segment
setup();F.db.foldAway=false
local name="月蚀女祭司"
start(name);advance(90);session(14,name,90,10);finish(name,0);advance(8)
start(name);advance(99);finish(name,0);advance(8)
SlashCmdList.FOREVERLENS("raids")
local v=F.pages.evening.frame
assert(not F.current.stats and not F.current.id and F.history[2].id==14)
assert(listed()==name.." 未击杀 WW" and v.fight.index==1 and v.rows[1].cells[4].text=="01:39" and v.rows[2].cells[4].text=="01:30")
-- Without numbers there is no page of the deaths to open.
assert(v.open.shown and not v.deaths.shown)
click(v.open)
local first=F.sections.Start.frame
assert(not F.current.id and not F.current.stats and first.shown and first.caption.text=="这一场没有统计" and first.note.text=="")
assert(F.ui.report.badge.caption.text=="未击杀" and not F.ui.report.tabs.DamageDone.shown and F.ui.report.mana.shown)
start(name);advance(72);finish(name,0);advance(1)
assert(not F.current.id and F.pending)
session(17,name,72,10);fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,17);advance(8)
assert(F.tab=="Overview" and F.current.id==17 and F.current.result=="wipe" and F.history[2].id==14)
assert(not first.shown and F.sections.Overview.frame.shown)

-- CASE A reset of the meter keeps the boss fights that were read and drops everything else
setup();F.db.foldAway=false
start("Eclipse");advance(104);session(0,"Eclipse",104,8);finish("Eclipse",0);advance(7)
session(1,"Trash",30,5);F.refresh(true)
WallClock="21:50"
start("月蚀女祭司");advance(90);session(2,"月蚀女祭司",90,10);finish("月蚀女祭司",1);advance(7)
session(3,"More trash",25,5);F.refresh(true)
F.open("report")
local ui=F.ui
local head=ui.report
assert(#F.history==2 and F.current.id==2 and head.name.text=="月蚀女祭司" and not F.cache[1] and not F.cache[3])
-- The client empties its list when a new instance begins. The report stays on the last boss.
Sessions,Data,Details={},{},{}
fire("DAMAGE_METER_RESET");advance(7)
assert(#F.history==2 and F.history[1].id=="kept2" and F.history[2].id=="kept1" and F.current.id=="kept2")
assert(head.badge.caption.text=="击杀" and head.sub.text=="海加尔峰  ·  20 人  ·  用时 01:30  ·  21:50  ·  第 2 次" and head.count.text=="第 2 / 2 场")
assert(#F.current.stats.DamageDone.rows==10 and F.current.stats.DamageDone.total==55000)
-- The next pull gets number 0 again. It is a different fight.
WallClock="22:10"
start("Eclipse");advance(104);session(0,"Eclipse",104,20);finish("Eclipse",1);advance(7)
assert(#F.history==3 and F.current.id==0 and F.current.result=="kill" and #F.current.stats.DamageDone.rows==20)
click(head.older)
assert(F.current.id=="kept2" and F.current.result=="kill" and #F.current.stats.DamageDone.rows==10)
click(head.older)
assert(F.current.id=="kept1" and F.current.result=="wipe" and #F.current.stats.DamageDone.rows==8 and head.count.text=="第 1 / 3 场")
-- Every page of a kept fight comes from memory. Its number means another fight to the client now.
local calls=ApiCalls
for _,key in ipairs(F.tabs) do tab(key) end
click(F.sections.Deaths.frame.roll.rows[2]);tab("DamageDone");click(F.sections.Ranking.frame.rows[4])
assert(ApiCalls==calls and F.current.id=="kept1" and words(F.sections.Ranking.frame.detail.who)=="Test4")
-- A refresh and more fights leave it open and unchanged.
click(head.reload)
session(1,"Trash",30,5);F.refresh(true,true)
assert(F.current.id=="kept1" and #F.history==3 and F.index==3 and head.count.text=="第 1 / 3 场" and #F.current.stats.DamageDone.rows==8)
click(head.all)
local v=F.pages.evening.frame
assert(listed()=="月蚀女祭司 击杀 01:44 WKK" and v.count.text=="共 3 场")
assert(v.rows[1].cells[2].text=="22:10" and v.rows[2].cells[2].text=="21:50" and v.rows[3].cells[2].text=="21:42" and v.rows[3].chosen.shown)
click(v.filter.items[4])
assert(listed()=="月蚀女祭司 未击杀 W")
-- Another reset puts the newer fight on top of the older ones.
pick(3)
Sessions,Data,Details={},{},{}
fire("DAMAGE_METER_RESET");advance(7)
assert(#F.history==3 and F.history[1].id=="kept3" and F.history[1].result=="kill" and F.history[3].id=="kept1")
assert(F.current.id=="kept1" and F.index==3 and head.count.text=="第 1 / 3 场")

-- CASE A member of a kept fight whose spells were never read says so when opened
setup()
start("Eclipse");advance(104);session(0,"Eclipse",104,20);finish("Eclipse",0)
-- The client has no spells yet, and drops the fight before it has.
Lag=GetTime()+60;advance(7)
F.open("DamageDone")
Sessions,Data,Details={},{},{}
fire("DAMAGE_METER_RESET");advance(7)
local r,calls=F.sections.Ranking.frame,ApiCalls
local gone="游戏已清掉这一场，技能没来得及读取"
assert(F.current.id=="kept1" and words(r.detail.who)=="Test1" and not r.detail.rows[1].shown and r.detail.empty.text==gone)
click(r.rows[2])
assert(words(r.detail.who)=="Test2 我" and not r.detail.rows[1].shown and r.detail.empty.text==gone and not r.detail.again.shown)
tab("Actions")
local rows=F.sections.Actions.frame.Interrupts.rows
assert(rows[1].name.text=="Test1" and words(rows[1].with)=="" and rows[1].tip=="Test1\n"..gone)
assert(rows[2].name.text=="Test2" and rows[2].cells[1].text=="19,000" and rows[2].icon.tex.shown)
assert(ApiCalls==calls)

-- CASE A segment number that starts again never takes over an older result
setup()
local name="月蚀女祭司"
start(name);advance(104);session(0,name,104,8);finish(name,0);advance(7)
assert(F.current.result=="wipe" and #F.db.fights==1)
Sessions,Data,Details={},{},{}
fire("DAMAGE_METER_RESET");advance(7)
-- The same boss, number and length, but this time nobody saw how the pull ended.
WallClock="22:10"
session(0,name,104,20);F.refresh(true)
assert(F.history[1].id==0 and not F.history[1].result and F.history[1].encounter==3341 and F.seen[0]=="22:10")
assert(F.current.id==0 and not F.current.result and #F.current.stats.DamageDone.rows==20)
assert(F.history[2].id=="kept1" and F.history[2].result=="wipe" and F.seen.kept1=="21:42")
-- A segment that comes late still finds its own pull, not one of the two before.
start(name);advance(104);finish(name,1);advance(1)
assert(F.current.result=="kill" and not F.current.id and F.pending)
session(1,name,104,12);advance(7)
assert(F.current.id==1 and F.current.result=="kill" and #F.current.stats.DamageDone.rows==12)
assert(#F.history==3 and not F.history[2].result and F.history[3].result=="wipe" and #F.db.fights==1)

-- CASE A kept fight never stands in for a later pull
setup()
local name="月蚀女祭司"
-- A boss fight that was read, but nobody saw how it ended.
Pulled[name]=true
Zone,InstanceID="raid",2981
session(0,name,104,8);F.refresh(true)
Sessions,Data,Details={},{},{}
fire("DAMAGE_METER_RESET");advance(7)
assert(#F.history==1 and F.history[1].id=="kept1" and not F.history[1].result and F.history[1].encounter==3341)
-- The next pull of that boss takes as long and gets no segment. The kept one is not offered for it.
start(name);advance(104);finish(name,0);advance(7)
assert(F.current==F.unlinked and F.current.result=="wipe" and not F.unlinked.candidate and not F.unlinked.preview)
assert(#F.history==2 and F.history[2].id=="kept1" and not F.history[2].result)
-- An unmarked, unidentified segment cannot stand in for it either.
start(name);advance(104);session(0,"Unknown",104,10);finish(name,0);advance(7)
assert(not F.unlinked.candidate and not F.unlinked.preview and not F.cache[0])
click(F.ui.glance.open)
assert(F.current==F.unlinked and not F.current.stats and F.history[2].id=="kept1" and not F.history[2].result)

-- CASE A reset in the middle of a pull keeps the open report and the result of that pull
setup()
start("Eclipse");advance(104);session(0,"Eclipse",104,8);finish("Eclipse",0);advance(7)
start("Eclipse");advance(80);session(1,"Eclipse",80,9);finish("Eclipse",0);advance(7)
F.open("report");click(F.ui.report.older)
assert(F.current.id==0 and F.index==2)
start("Eclipse");advance(30)
local calls=ApiCalls
Sessions,Data,Details={},{},{}
fire("DAMAGE_METER_RESET");advance(40)
assert(ApiCalls==calls and F.encounter and F.current.id=="kept1" and F.index==2 and #F.history==2)
assert(F.current.duration==104 and F.sections.Overview.frame.shown and F.ui.report.count.text=="第 1 / 2 场")
session(0,"Eclipse",40,20);finish("Eclipse",1);advance(7)
assert(F.current.id==0 and F.current.result=="kill" and #F.current.stats.DamageDone.rows==20 and #F.history==3)
assert(F.history[2].id=="kept2" and F.history[2].duration==80 and F.history[3].id=="kept1" and F.history[3].duration==104)
-- The addon watched this pull, so the list has its time.
assert(F.seen[0]=="21:42")
-- The sample or an unmatched result does not survive a reset. What was read does.
F.showDemo()
fire("DAMAGE_METER_RESET")
assert(not F.demo and #F.history==3)
Sessions,Data,Details={},{},{}
start("Eclipse");advance(50);finish("Eclipse",0);advance(7)
assert(F.unlinked and F.current==F.unlinked and #F.history==4)
fire("DAMAGE_METER_RESET");advance(7)
assert(not F.unlinked and #F.history==3 and F.current.id=="kept3" and F.current.result=="kill")

-- CASE A reset right after a pull takes its numbers but not its result
ForeverLensAccount={seen=true,settings={auto=false}}
setup()
start("Eclipse");advance(104);session(0,"Eclipse",104,8);finish("Eclipse",0);advance(7)
start("Eclipse");advance(80);session(1,"Eclipse",80,9)
fire("ENCOUNTER_END",3341,"Eclipse",242,20,1)
-- The boss is dead, the player still fights and empties the meter. Nothing was read yet.
advance(3)
Sessions,Data,Details={},{},{}
fire("DAMAGE_METER_RESET");advance(2)
assert(#Chats==1 and F.current.id=="kept1")
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(9)
assert(#Chats==2 and Chats[2]:find("击杀 01:20") and not F.pending)
assert(F.current==F.unlinked and F.current.result=="kill" and not F.current.stats and #F.history==2)
assert(F.ui.glance.shown and words(F.ui.glance.box.head)=="这一场没有统计" and not F.ui.glance.box.advice.shown)
-- The next segment is not this pull, whatever its name and length.
session(0,"Eclipse",80,5);F.refresh(true)
assert(F.current.id==0 and not F.current.result and #F.history==2 and F.history[2].id=="kept1")

-- CASE A pull during a reset or right after one gets its time, and its result from a segment listed late
setup()
start("Eclipse");advance(60)
fire("DAMAGE_METER_RESET");advance(40)
finish("Eclipse",1);advance(1)
assert(F.current.result=="kill" and not F.current.id and F.pending)
-- The meter only has what came after the reset. The pull itself took longer.
session(0,"Eclipse",40,20);advance(6)
assert(#F.history==1 and F.current.id==0 and F.current.result=="kill" and #F.current.stats.DamageDone.rows==20)
assert(Chats[#Chats]:find("击杀 01:40") and F.history[1].duration==40 and F.seen[0]=="21:42")
-- Emptied by a macro at the pull, before the addon could look at the empty list.
Sessions,Data,Details={},{},{}
WallClock="22:10"
fire("DAMAGE_METER_RESET")
start("Eclipse");advance(70);finish("Eclipse",0);advance(1)
session(0,"Eclipse",70,9);advance(6)
assert(F.current.id==0 and F.current.result=="wipe" and F.seen[0]=="22:10" and #F.current.stats.DamageDone.rows==9)
assert(#F.history==2 and F.history[2].id=="kept1" and F.history[2].result=="kill" and F.seen.kept1=="21:42")

-- CASE The header shows when a fight was, not when its numbers were read
raidSession(0,104,8)
setup();F.db.foldAway=false
F.open("report")
local head=F.ui.report
-- Nobody knows when a fight from before the login was. The list leaves its time out, and so does the header.
assert(F.current.id==0 and not F.seen[0] and head.sub.text=="海加尔峰  ·  用时 01:44")
WallClock="21:50"
start("Eclipse");advance(80);session(1,"Eclipse",80,9);finish("Eclipse",0);advance(7)
assert(F.current.id==1 and head.sub.text=="海加尔峰  ·  20 人  ·  用时 01:20  ·  21:50  ·  第 1 次")
WallClock="22:30"
click(head.reload)
assert(#F.current.stats.DamageDone.rows==9 and head.sub.text=="海加尔峰  ·  20 人  ·  用时 01:20  ·  21:50  ·  第 1 次")
-- A reset keeps the fight and its time.
fire("DAMAGE_METER_RESET")
assert(F.current.id=="kept1" and head.sub.text=="海加尔峰  ·  20 人  ·  用时 01:20  ·  21:50  ·  第 1 次")

-- CASE The time of a boss fight is its end, even when the player fights on for minutes
setup()
start("Eclipse");advance(104);session(0,"Eclipse",104,8)
fire("ENCOUNTER_END",3341,"Eclipse",242,20,1)
-- Nothing is read before this fight is over, and by then the clock has moved on.
WallClock="21:49"
advance(420);session(1,"Trash",424,8)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(7)
assert(F.history[1].id==0 and F.history[1].result=="kill" and F.seen[0]=="21:42" and F.db.fights[1].at=="21:42")
-- The same for a segment that is listed late.
WallClock="22:05"
start("Eclipse");advance(60);fire("ENCOUNTER_END",3341,"Eclipse",242,20,0)
WallClock="22:06"
advance(30);Combat=false;fire("PLAYER_REGEN_ENABLED");advance(1)
session(2,"Eclipse",60,8);advance(6)
assert(F.current.id==2 and F.current.result=="wipe" and F.seen[2]=="22:05")

-- CASE A segment listed late never takes the result of the pull after it
setup()
local name="月蚀女祭司"
-- The boss is reset and pulled again at once. The client lists the first attempt just before the second begins.
start(name);advance(30);finish(name,0);advance(1)
session(0,name,30,8)
start(name);advance(90);finish(name,1);advance(7)
assert(F.current==F.unlinked and F.current.result=="kill" and F.history[2].id==0 and not F.history[2].result)
session(1,name,90,9);fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,1);advance(1)
assert(F.current.id==1 and F.current.result=="kill" and #F.current.stats.DamageDone.rows==9)
assert(#F.history==2 and F.history[2].id==0 and not F.history[2].result)
-- With its own segment in the list the next pull is linked as ever.
start(name);advance(31);session(2,name,31,10);finish(name,0);advance(7)
assert(F.current.id==2 and F.current.result=="wipe" and F.history[2].result=="kill" and #F.history==3)

-- CASE A pull without the meter leaves the fights that were read in the list
setup()
start("Eclipse");advance(104);session(0,"Eclipse",104,8);finish("Eclipse",0);advance(7)
Sessions,Data,Details={},{},{}
fire("DAMAGE_METER_RESET");advance(7)
start("Eclipse");advance(80);session(0,"Eclipse",80,9);finish("Eclipse",0);advance(7)
-- The meter is switched off. The result is known, and so is everything read before.
Available=false
start("Eclipse");advance(50);finish("Eclipse",1);advance(9)
F.open("picker")
local v=F.pages.evening.frame
assert(F.hint and v.count.text=="Unavailable" and #F.history==3 and F.current==F.unlinked and F.current.result=="kill")
assert(listed()=="月蚀女祭司 击杀 00:50 WWK" and v.rows[2].cells[4].text=="01:20" and v.rows[3].cells[4].text=="01:44" and not v.rows[4].shown)
pick(3)
assert(F.current.id=="kept1" and F.current.result=="wipe" and #F.current.stats.DamageDone.rows==8 and F.ui.report.count.text=="第 1 / 3 场")
Available=true;click(F.ui.report.reload)
assert(not F.hint and #F.history==3 and F.current.id=="kept1" and F.history[1].result=="kill" and F.history[2].id==0)

-- CASE A pull that ends after an interface reload never gives its result to the pull before
local name="月蚀女祭司"
Pulled[name]=true
session(0,name,104,8)
ForeverLensDB={fights={{id=0,name=name,length=104,result="wipe",encounter=3341,size=20,at="21:30"}}}
Zone,InstanceID,Combat="raid",2981,true
fire("ADDON_LOADED","ForeverLens");fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",false,true)
advance(50)
-- The client lists this pull only after its end. The one before still has its own result.
fire("ENCOUNTER_END",3341,name,242,20,1)
session(1,name,120,9)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(7)
assert(F.history[1].result=="kill" and not F.history[1].id and F.history[2].id==1 and not F.history[2].result)
assert(F.history[3].id==0 and F.history[3].result=="wipe" and F.seen[0]=="21:30")
assert(#F.db.fights==1 and F.db.fights[1].result=="wipe")
start(name);advance(60);session(2,name,60,10);finish(name,0);advance(7)
assert(F.current.id==2 and F.current.result=="wipe" and #F.history==3 and F.history[3].result=="wipe" and not F.history[2].result)

-- CASE A pull that ends after an interface reload gives its result to its own segment when that is listed
local name="月蚀女祭司"
Pulled[name]=true
session(0,name,104,8)
ForeverLensDB={fights={{id=0,name=name,length=104,result="wipe",encounter=3341,size=20,at="21:30"}}}
Zone,InstanceID,Combat="raid",2981,true
fire("ADDON_LOADED","ForeverLens");fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",false,true)
advance(50);session(1,name,120,9)
fire("ENCOUNTER_END",3341,name,242,20,1)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(7)
assert(#F.history==2 and F.current.id==1 and F.current.result=="kill" and #F.current.stats.DamageDone.rows==9)
assert(F.history[2].id==0 and F.history[2].result=="wipe" and F.seen[0]=="21:30" and #F.db.fights==2)

-- CASE A pull that ends after an interface reload never gives its result to another boss
local name="月蚀女祭司"
-- A boss the catalogue does not list, and nobody saw how that fight ended.
Pulled["Unlisted boss"]=true
session(0,"Unlisted boss",130,8)
Zone,InstanceID,Combat="raid",2981,true
fire("ADDON_LOADED","ForeverLens");fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",false,true)
advance(50);fire("ENCOUNTER_END",3341,name,242,20,0)
Pulled[name]=true;session(1,name,120,9)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(7)
assert(F.history[1].result=="wipe" and not F.history[1].id and #F.history==2)
assert(F.history[2].id==1 and not F.history[2].result and not F.cache[0] and #F.db.fights==0)

-- CASE The client's limit of thirty segments drops no boss fight that was read, up to forty
setup()
for n=1,75 do
    start("Eclipse");advance(20);session(n,"Eclipse",20+n,2);finish("Eclipse",n%5==0 and 1 or 0);advance(7)
end
assert(#Sessions==30 and #F.history==70 and F.current.id==75)
-- Thirty are still the client's, forty are kept, and the five oldest are gone for good.
for i=1,70 do
    local item=F.history[i]
    assert((type(item.id)=="number")==(i<=30) and item.duration==96-i and item.result==((76-i)%5==0 and "kill" or "wipe"),i)
    assert(F.seen[item.id]=="21:42" and F.cache[item.id].duration==item.duration)
end
local held=0
for _ in pairs(F.cache) do held=held+1 end
for _ in pairs(F.seen) do held=held+1 end
assert(held==140 and #F.db.fights==40)
F.open("report");F.select(70)
assert(F.current.duration==26 and F.ui.report.count.text=="第 1 / 70 场")
-- The open one is the next to go. The report moves on to the newest.
start("Eclipse");advance(20);session(76,"Eclipse",96,2);finish("Eclipse",0);advance(7)
assert(#F.history==70 and F.current.id==76 and F.index==1)

-- CASE Native meter disabled, delayed re-enable, and a demo that never joins the list
Zone,InstanceID="raid",2981
Available=false
setup()
start("月蚀女祭司");advance(69);finish("月蚀女祭司",1);advance(9)
local cmd,ui=SlashCmdList.FOREVERLENS,F.ui
cmd("raids")
local v=F.pages.evening.frame
assert(#F.history==1 and listed()=="月蚀女祭司 击杀 01:09 K" and not F.pending)
assert(v.open.enabled and v.count.text=="Unavailable" and v.demo.shown)
click(v.demo)
assert(F.demo and F.current.demo and ui.view=="report" and #F.history==1 and not F.history[1].demo)
assert(not ui.report.all.shown and ui.state.shown)
cmd("raids")
assert(F.demo and ui.view=="evening" and listed()=="月蚀女祭司 击杀 01:09 K" and not v.demo.shown)
pick(1)
assert(not F.demo and F.current.result=="kill" and not F.current.id and ui.view=="report")
cmd("demo");cmd("demo")
assert(not F.demo and F.current.result=="kill" and not F.current.stats)
Available=true
session(42,"月蚀女祭司",69,10)
F.refresh(true)
-- A segment that turns up later is not evidence about the earlier kill.
assert(not F.results[42] and F.history[1].result=="kill" and not F.history[1].id and F.history[2].id==42)
assert(not F.history[2].result)
assert(Logging and #LogWrites==1)

-- CASE English unconfirmed segment, instance from the name and unrecognized sessions
Zone,InstanceID="raid",2981
setup()
local cmd,ui=SlashCmdList.FOREVERLENS,F.ui
session(100,"Priestess of the Eclipse (3)",104,20)
F.refresh(true)
cmd("raids")
assert(listed()=="Priestess of the Eclipse — X")
pick(1);assert(F.current.id==100 and F.tab=="Overview" and not F.current.result)
local head=ui.report
assert(not head.badge.shown and head.sub.text:find("Hyjal Summit",1,true))
assert(head.face.tex.iconID:find("RaidFaces",1,true) and not head.sub.text:find("player"))
Zone,InstanceID="party",329
session(101,"Hearthsinger Forresten",48,5);F.refresh(true)
assert(F.current.id==101 and head.sub.text:find(F.zones["329"].name,1,true) and head.face.tex.iconID:find("DungeonFaces",1,true))
session(102,"Other",48,5);F.refresh(true)
-- Nothing identifies the new segment as a boss. Leave the last boss selected.
assert(F.current.id==101 and #F.history==2 and not F.cache[102])
assert(F.bossFor({name="Anara Chillwind"}).encounter==3341)
assert(not F.bossFor({name="Elune"}))
-- An unknown encounter is not given to a boss that merely shares its name.
assert(not F.bossFor({name="Baron Rivendare",encounter=99900}) and F.bossFor({name="Baron Rivendare"}))
tab("DamageDone")
local r=F.sections.Ranking.frame
local dark=r.rows[1].name.color[1]
cmd("theme");assert(F.db.light and r.rows[1].name.color[1]<.2 and dark>.8)
cmd("settings")
local theme=ui.settings.theme
assert(theme.items[2].bg.shown and theme.items[1].caption.text=="Dark")
click(theme.items[1]);assert(not F.db.light and r.rows[1].name.color[1]==dark)

-- CASE Keep manual logging decisions through unavailable zones and delayed stop acknowledgements
Zone,InstanceID="raid",2981
setup()
assert(Logging and F.ownLog and #LogWrites==1)
Zone,InstanceID=SECRET,SECRET
fire("ZONE_CHANGED_NEW_AREA");advance(8)
assert(Logging and F.ownLog and #LogWrites==1)
Zone,InstanceID="raid",2981
advance(4)
assert(Logging and #LogWrites==1)
local fn,failed=LoggingCombat,false
function LoggingCombat(...)
    if select("#",...)==1 and not failed then failed=true; return true end
    return fn(...)
end
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(299)
assert(Logging and F.ownLog and #LogWrites==1 and not failed)
-- The client acknowledges the first stop with the old state. It is asked again.
advance(8)
assert(Logging and F.ownLog and #LogWrites==1 and failed)
advance(5)
assert(not Logging and not F.ownLog and #LogWrites==2)

-- CASE Onyxia kill and each of the four earlier attempts remain selectable
Zone,InstanceID="raid",249
setup()
for n=1,5 do
    Combat=true;fire("PLAYER_REGEN_DISABLED")
    fire("ENCOUNTER_START",1084,"奥妮克希亚",9,40)
    advance(50+n)
    session(n,"奥妮克希亚",50+n,40)
    fire("ENCOUNTER_END",1084,"奥妮克希亚",9,40,n==5 and 1 or 0)
    Combat=false;fire("PLAYER_REGEN_ENABLED")
    advance(7)
end
SlashCmdList.FOREVERLENS("raids")
local ui=F.ui
local v=F.pages.evening.frame
assert(listed()=="奥妮克希亚 击杀 00:55 WWWWK" and v.count.text=="共 5 场" and F.current.id==5 and F.current.result=="kill")
for i=1,5 do
    local b=v.rows[i]
    assert(b.fight.index==i and F.history[i].id==6-i and b.cells[1].text==tostring(6-i) and b.cells[3].text==(i==1 and "击杀" or "未击杀"))
    assert(b.cells[4].text==string.format("00:%02d",56-i) and b.chosen.shown==(i==1))
end
pick(3)
assert(F.current.id==3 and F.current.result=="wipe" and F.tab=="Overview" and ui.report.count.text:find("3 / 5"))
assert(ui.report.sub.text:find(F.zones["249"].name,1,true) and ui.report.sub.text:find("40 人"))
click(ui.report.all);click(v.filter.items[4])
assert(listed()=="奥妮克希亚 未击杀 WWWW" and v.fight.index==3)
pick(5)
assert(F.current.id==1 and ui.report.count.text:find("1 / 5") and not ui.report.older.enabled)
click(ui.report.newer);click(ui.report.newer);click(ui.report.newer);click(ui.report.newer)
assert(F.current.id==5 and F.current.result=="kill" and not ui.report.newer.enabled)

-- CASE Brand, slash aliases, pages and popovers keep one set of frames
setup()
local ui,cmd=F.ui,SlashCmdList.FOREVERLENS
-- Other addons use /fl as well, so there is a second short name.
assert(SLASH_FOREVERLENS1=="/fl" and SLASH_FOREVERLENS2=="/foreverlens" and SLASH_FOREVERLENS3=="/flens")
local lines=#Chats
cmd("nonsense")
assert(Chats[lines+1]:find("没有命令 /fl nonsense。",1,true) and #Chats>lines+15 and not ui.root)
cmd("")
local home=F.pages.home.frame
assert(ui.root.shown and ui.view=="home" and home.shown and F.tab=="Overview")
assert(ui.mark.tip:find("无限战纪",1,true) and ui.nav.home.line.shown and not ui.pageSub.shown)
local marks=0
for _,o in ipairs(UIObjects) do
    if o.parent==ui.mark and o.iconID==F.art.."Skin" and o==ui.brand then marks=marks+1 end
end
assert(marks==1 and not F.current and #F.history==0)
assert(not ui.nav.report.line.shown and not ui.nav.loot.line.shown and not ui.nav.guide.line.shown)
assert(not ui.report.shown and ui.pageTitle.shown and ui.pageTitle.text=="首页" and not ui.recent.shown)
for _,word in ipairs({"  HoMe   ","主页","首页","主頁","首頁"}) do
    cmd(word)
    assert(ui.view=="home" and home:IsVisible() and ui.nav.home.line.shown and not ui.menu)
end
for _,word in ipairs({"团本","列表","raids","场次","fights"}) do
    cmd(word)
    assert(ui.view=="evening" and ui.nav.evening.line.shown and not ui.menu and F.pages.evening.frame.blank.title.text=="还没有首领战记录")
    click(ui.nav.report)
    assert(ui.view=="report" and F.sections.Start.frame:IsVisible() and not F.pages.evening.frame:IsVisible())
end
local first=F.sections.Start.frame
click(ui.nav.guide)
assert(ui.view=="guide" and ui.journal.shown and ui.tactics.shown and not ui.report.shown and ui.nav.guide.line.shown)
click(ui.nav.loot)
assert(ui.view=="loot" and ui.loot.shown and not ui.tactics.shown)
-- Settings open over whichever page is showing and leave it in place.
click(ui.nav.settings)
assert(ui.view=="settings" and not ui.journal.shown)
click(ui.settings.theme.items[2]);click(ui.nav.loot)
assert(F.db.light and not ui.menu and ui.journal.name.color[1]<.2)
cmd("home")
assert(ui.view=="home" and not ui.menu and not first:IsVisible() and not ui.journal.shown)
cmd("掉落");assert(ui.view=="loot" and not ui.menu)
cmd("loot");assert(ui.view=="loot" and ui.root.shown)
cmd("");assert(not ui.root.shown)
cmd("");assert(ui.root.shown and ui.view=="home" and home.shown)
cmd("settings");cmd("logs");cmd("settings")
local objects=#UIObjects
for i=1,15 do
    click(ui.nav.loot);click(ui.nav.guide);click(ui.nav.settings);click(ui.nav.settings);click(ui.nav.report)
    cmd("home");click(ui.logButton);cmd("logs");cmd("home");click(ui.close);cmd("")
end
assert(#UIObjects==objects and #UISpecialFrames==1 and not next(F.history) and #LogWrites==0)

-- CASE Fight list assigns only known encounters, separates Spire wings and preserves ID zero
Zone,InstanceID="party",229
setup()
assert(not F.instFor(nil))
session(0,"盖斯",55,5)
session(1,"欧莫克大王 (3)",48,5)
session(2,"未知小怪",12,5)
session(3,"月蚀女祭司",102,20)
session(4,"瑞文戴尔男爵",82,5)
session(5,"Baron Rivendare (2)",71,5)
session(6,"盖斯",53,5)
F.results[6]={encounter=99900,result="kill",kind="party",map=229}
Sessions[#Sessions+1]={sessionID=7,name=SECRET,durationSeconds=SECRET}
Sessions[#Sessions+1]={sessionID=SECRET,name="盖斯",durationSeconds=2}
F.refresh(true)
local ui,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("fights")
local v,reads=F.pages.evening.frame,ApiCalls
assert(#F.history==6 and F.history[1].id==6 and F.history[6].id==0 and not F.cache[7] and not F.cache[2])
-- The kill reported an encounter the catalogue does not list. It is a boss pull, but nobody's by name.
local bosses="[其他首领战]\n盖斯 击杀 00:53 K\n[斯坦索姆]\n瑞文戴尔男爵 — XX\n[海加尔峰]\n月蚀女祭司 — X\n[黑石塔下层]\n欧莫克大王 — X"
assert(listed()==bosses and v.bosses[1].face.tex.iconID==F.icon and v.fight.index==1 and v.thumb.bar.shown)
assert(entry(1) and entry(2) and entry(3) and entry(4) and entry(5) and not entry(6))
wheel(v.list,-1)
assert(listed()==bosses:gsub("^.-\n","").."\n[黑石塔上层]\n大酋长雷德·黑手 — X",listed())
local lower,upper=v.bosses[4].face.tex.uv,v.bosses[5].face.tex.uv
assert(lower[1]~=upper[1] or lower[3]~=upper[3])
click(v.filter.items[2])
assert(listed()=="月蚀女祭司 — X" and v.count.text=="共 1 场")
click(v.filter.items[3])
for i=1,3 do wheel(v.list,-1) end
assert(listed():find("%[黑石塔上层%]\n大酋长雷德·黑手 — X$") and v.count.text=="共 5 场")
assert(ApiCalls==reads and ui.view=="evening")
pick(6)
assert(F.current.id==0 and F.current.stats and F.current.stats.DamageDone.known and ui.view=="report")
assert(ui.report.sub.text:find(F.zones["229-upper"].name,1,true))
assert(not F.db.home and not F.db.history and not F.db.cache)

-- CASE Dungeon post-combat results select the specific kill or wipe and skip unlinked entries
Zone,InstanceID="party",329
setup()
local name="巴纳扎尔"
for i=1,3 do
    Combat=true;fire("PLAYER_REGEN_DISABLED");fire("ENCOUNTER_START",478,name,1,5)
    advance(53+i)
    if i<3 then session(i,name.." ("..i..")",53+i,5) end
    fire("ENCOUNTER_END",478,name,1,5,i==1 and 1 or 0)
    Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
end
local ui=F.ui
SlashCmdList.FOREVERLENS("fights")
local v=F.pages.evening.frame
assert(#F.history==3 and not F.history[1].id and not F.current.id)
assert(listed()==name.." 击杀 00:54 KWW" and v.fight.index==1)
click(v.open)
-- The last pull has no segment. The page says so and offers the list, never one of the two older segments.
local first=F.sections.Start.frame
assert(first.shown and F.ui.report.name.text==name and first.note.text=="")
assert(first.browse.shown and not first.segment.shown and not F.current.candidate and not F.pending)
click(first.browse)
assert(ui.view=="evening")
pick(2)
assert(F.current.id==2 and F.current.result=="wipe" and F.tab=="Overview" and F.sections.Overview.frame.shown)
click(ui.report.all);pick(3)
assert(F.current.id==1 and F.current.result=="kill" and F.current.encounter==478)
assert(ui.report.face.tex.iconID:find("DungeonFaces",1,true))

-- CASE The list scrolls a fixed pool and keeps the selected fight through refresh
setup()
Zone,InstanceID="party",329
for id,name in ipairs({"重拳先生","黑暗院长加丁","盖斯","欧莫克大王"}) do session(id,name,50,5) end
for i=5,19 do session(i,"巴纳扎尔 ("..i..")",42+i,5) end
F.refresh(true);F.open("evening")
local v,reads=F.pages.evening.frame,ApiCalls
assert(v.count.text=="共 19 场" and v.thumb.bar.shown and v.fight.index==1 and v.rows[1].chosen.shown)
-- Fifteen looks at one boss are one row. The newest twelve have a block, the rest a number.
assert(listed()=="[斯坦索姆]\n巴纳扎尔 — +3XXXXXXXXXXXX\n[黑石塔下层]\n欧莫克大王 — X\n[黑石塔上层]\n大酋长雷德·黑手 — X\n[通灵学院]\n黑暗院长加丁 — X")
for i=1,6 do wheel(v.list,-1) end
assert(listed()=="巴纳扎尔 — +3XXXXXXXXXXXX\n[黑石塔下层]\n欧莫克大王 — X\n[黑石塔上层]\n大酋长雷德·黑手 — X\n[通灵学院]\n黑暗院长加丁 — X\n[死亡矿井]\n重拳先生 — X" and ApiCalls==reads)
wheel(v.list,1)
pick(16)
assert(F.current.id==4 and F.index==16 and F.ui.view=="report")
session(21,"安娜科德拉",95,5);F.refresh()
assert(F.current.id==4 and F.index==17 and F.history[1].id==21)
click(F.ui.report.all)
click(v.filter.items[4]);click(v.filter.items[1])
local objects=#UIObjects
-- The page opens where the open fight stands.
assert(v.fight.index==17 and v.boss.name=="欧莫克大王" and entry(17) and v.count.text=="共 20 场")
for i=1,12 do wheel(v.list,1);wheel(v.list,-1);click(v.filter.items[i%4+1]) end
click(F.ui.nav.report);click(F.ui.report.all)
assert(objects==#UIObjects)
Sessions={};fire("DAMAGE_METER_RESET")
assert(v.blank.title.text=="还没有首领战记录" and not v.thumb.bar.shown and listed()=="" and #F.history==0)

-- CASE Empty results offer context, a sample and a way to clear a filter
setup()
F.open("picker")
local v=F.pages.evening.frame
local function said(n,text)
    click(v.filter.items[n])
    assert(v.blank:IsVisible() and v.blank.title.text==text and listed()=="" and not v.thumb.bar.shown and not v.card.shown and not v.count.shown)
end
said(1,"还没有首领战记录")
session(1,"小怪",12,5);F.refresh()
said(2,"还没有团本记录");said(3,"还没有五人本记录");said(4,"没有未击杀的场次")
click(v.filter.items[1])
assert(v.blank.main.caption.text=="看示例战报" and not F.current and not F.cache[1])
local name="月蚀女祭司"
start(name);advance(51);session(2,name,51,5);finish(name,1);advance(8)
F.open("picker")
said(4,"没有未击杀的场次")
assert(v.blank.main.caption.text=="显示全部")
click(v.blank.main)
assert(not v.blank.shown and listed()==name.." 击杀 00:51 K")
start(name);advance(51);session(3,name,51,5);finish(name,0);advance(8)
F.open("picker");click(v.filter.items[4])
assert(listed()==name.." 未击杀 W" and v.count.text=="共 1 场")

-- CASE Boss fights stay when the client drops them, trash does not, and the pager and the list open them
setup()
local name="月蚀女祭司"
WallClock="20:05";start(name);advance(51);session(1,name,51,20);finish(name,0);advance(8)
WallClock="20:20";start(name);advance(61);session(2,name,61,20);finish(name,1);advance(8)
F.open("report");F.select(2,"DamageDone")
local ui=F.ui
local rep,r=ui.report,F.sections.Ranking.frame
WallClock="22:30";click(rep.reload)
click(r.rows[3])
-- The clock is the time of the fight, however late it is read again.
assert(F.current.id==1 and rep.sub.text=="海加尔峰  ·  20 人  ·  用时 00:51  ·  20:05  ·  第 1 次")
assert(words(r.detail.who)=="Test3" and r.detail.rows[1].shown)
for id=3,31 do session(id,"小怪",12,5) end
F.refresh()
-- The client keeps 30 segments and dropped the wipe. The open report did not move.
assert(#Sessions==30 and Sessions[1].sessionID==2 and #F.history==2 and F.index==2 and F.current.result=="wipe")
assert(rep.count.text=="第 1 / 2 场" and not rep.older.enabled and rep.name.text==name and rep.badge.caption.text=="未击杀")
assert(rep.sub.text=="海加尔峰  ·  20 人  ·  用时 00:51  ·  20:05  ·  第 1 次" and r.rows[1].name.text=="Test1" and r.rows[1].cells[2].text=="20.0k")
-- Everybody's spells were read right after the fight. They stay when the segment goes.
assert(words(r.detail.who)=="Test3" and r.detail.rows[1].shown and r.detail.empty.text=="")
click(r.rows[2])
assert(r.detail.rows[1].shown and r.detail.rows[1].share.text=="60.0%" and r.detail.empty.text=="")
F.select(1)
assert(F.current.id==2 and F.current.name==name)
session(32,"小怪",12,5);session(33,"小怪",12,5);F.refresh()
-- Only both cached boss fights remain. The intervening thirty-one pulls never entered the pager.
assert(#F.history==2 and F.current.id=="kept2" and F.index==1)
assert(F.history[1].result=="kill" and F.history[2].result=="wipe")
local calls=ApiCalls
click(rep.all)
local v=F.pages.evening.frame
assert(v.count.text=="共 2 场")
click(v.filter.items[2])
assert(listed()==name.." 击杀 01:01 WK" and entry(1).tip=="第 2 次  ·  20:20\n击杀  ·  01:01" and entry(2).tip=="第 1 次  ·  20:05\n未击杀  ·  00:51")
pick(2)
assert(ui.view=="report" and F.index==2 and F.current.result=="wipe" and #F.current.stats.DamageDone.rows==20 and not rep.older.enabled)
click(rep.newer)
assert(F.index==1 and rep.badge.caption.text=="击杀" and ApiCalls==calls)
click(rep.reload)
assert(F.index==1 and rep.badge.caption.text=="击杀" and #F.current.stats.DamageDone.rows==20 and rep.sub.text:find("20:20"))
assert(not rep.newer.enabled and F.current.id=="kept2" and rep.count.text=="第 2 / 2 场")

-- CASE At most 40 dropped boss fights stay, newest first, and each of them opens with its own numbers
setup()
for id=1,75 do
    local name="Boss "..id
    start(name);advance(40+id%20);session(id,name,40+id%20,3+id%4);finish(name,id%2);advance(8)
end
assert(#Sessions==30 and #F.history==70 and F.history[1].id==75 and F.history[30].id==46 and #F.db.fights==40)
local kept=0
for _ in pairs(F.cache) do kept=kept+1 end
assert(kept==70)
F.open("report")
local rep=F.ui.report
local function same(id)
    local rows=F.current.stats.DamageDone.rows
    return F.current.name=="Boss "..id and rep.name.text=="Boss "..id and #rows==3+id%4 and F.current.duration==40+id%20
        and F.current.result==(id%2==1 and "kill" or "wipe") and rep.count.text=="第 "..(id-5).." / 70 场"
end
for id=75,6,-1 do
    assert(same(id))
    if id>6 then click(rep.older) end
end
assert(not rep.older.enabled and F.index==70)
click(rep.all)
local v=F.pages.evening.frame
-- One boss for the client, whatever it calls it. The newest attempts have a block, all of them stand in the table.
assert(listed()=="月蚀女祭司 击杀 00:55 +63WKWKWKWKWKWK" and v.bosses[1].tries.text=="开怪 75 次")
assert(v.rows[6].fight.index==70 and v.rows[6].chosen.shown and v.rows[6].cells[1].text=="6" and not v.rows[7].shown)
wheel(v.card,-1)
assert(v.rows[6].cells[1].text=="5" and not v.rows[6].fight.index)
for i=1,8 do wheel(v.card,1) end
pick(61)
assert(same(15) and F.index==61)

-- CASE A meter reset keeps the boss fights and new fights with the same numbers do not mix with them
setup();F.db.foldAway=false
local name="月蚀女祭司"
start(name);advance(51);session(1,name,51,20);finish(name,1);advance(8)
session(2,"小怪",12,5);F.refresh()
F.open("report")
local rep=F.ui.report
assert(F.current.id==1 and F.index==1 and not F.ui.report.older.enabled and F.current.stats.DamageDone.total==210000)
Sessions={};fire("DAMAGE_METER_RESET")
assert(#F.history==1 and F.index==1 and rep.name.text==name and rep.badge.caption.text=="击杀" and not rep.count.shown)
advance(8)
assert(#F.history==1 and F.current.stats.DamageDone.total==210000)
-- The client counts from one again: the same boss for the same time, but another pull.
start(name);advance(51);session(1,name,51,5);finish(name,0);advance(8)
assert(#F.history==2 and F.current.id==1 and F.current.result=="wipe" and F.current.stats.DamageDone.total==15000)
click(rep.older)
assert(F.index==2 and F.current.result=="kill" and F.current.stats.DamageDone.total==210000 and rep.badge.caption.text=="击杀")
-- A reset in the middle of a pull costs neither the older fights nor the result of this one. Number, name
-- and length can be the same as before, and the client can list the segment after the end. It holds the rest
-- of the pull.
start(name);advance(20);Sessions={};fire("DAMAGE_METER_RESET")
advance(31);session(1,name,31,6);finish(name,1);advance(8)
assert(#F.history==3 and F.current.id==1 and F.current.result=="kill" and #F.current.stats.DamageDone.rows==6)
assert(F.history[2].result=="wipe" and F.history[3].result=="kill")
start(name);advance(20);Sessions={};fire("DAMAGE_METER_RESET")
advance(31);finish(name,0);advance(1);session(1,name,31,7);advance(8)
assert(#F.history==4 and F.current.id==1 and F.current.result=="wipe" and #F.current.stats.DamageDone.rows==7)
assert(F.history[2].result=="kill" and F.history[3].result=="wipe" and F.history[4].result=="kill")

-- CASE A segment list that is empty for a moment brings no fight back twice
setup()
local name="月蚀女祭司"
WallClock="20:05";start(name);advance(51);session(1,name,51,20);finish(name,0);advance(8)
WallClock="20:20";start(name);advance(61);session(2,name,61,20);finish(name,1);advance(8)
F.open("report");click(F.ui.report.older)
local list=Sessions
Sessions={};F.refresh(true)
assert(#F.history==2 and F.index==2 and F.current.result=="wipe" and F.current.duration==51)
WallClock="20:40"
Sessions=list;F.refresh(true)
assert(#F.history==2 and F.history[1].id==2 and F.history[2].id==1 and F.index==2 and F.current.id==1)
assert(F.current.result=="wipe" and F.ui.report.sub.text:find("20:05") and F.history[1].result=="kill")
-- Its segment is there again, so the spells of everyone can be read.
tab("DamageDone")
local r=F.sections.Ranking.frame
click(r.rows[4])
assert(words(r.detail.who)=="Test4" and r.detail.rows[1].shown)
-- A list that is short by one fight counts as well.
Sessions={list[2]};F.refresh()
assert(#F.history==2 and F.history[2].result=="wipe" and F.current.duration==51)
Sessions=list;F.refresh()
assert(#F.history==2 and F.history[2].id==1 and F.current.id==1)
-- Should the client start over without a word, the same number with another length is another fight.
Sessions={};F.refresh()
start(name);advance(40);session(1,name,40,5);finish(name,0);advance(8)
assert(#F.history==3 and F.current.id==1 and F.current.duration==40 and #F.current.stats.DamageDone.rows==5)
assert(F.history[2].duration==61 and F.history[2].result=="kill" and F.history[3].duration==51)

-- CASE A kept fight has numbers to show, needs no meter and never stands in for a later pull
setup()
local name="月蚀女祭司"
start(name);advance(51);session(1,name,51,20);finish(name,1);advance(8)
-- The client listed this pull but gave no numbers for it, then or later.
start(name);advance(61);session(2,name,61,20);Data[2]=nil;finish(name,0);advance(8)
F.open("report")
assert(F.current.id==2 and F.current.result=="wipe" and F.ui.report.flag.shown)
click(F.ui.report.older)
F.showDemo()
for id=3,32 do session(id,"小怪",12,5) end
F.refresh()
-- Leaving the sample returns to the fight that was open, even though its segment went away meanwhile.
F.leaveDemo()
assert(#F.history==1 and F.index==1 and F.current.result=="kill" and F.current.duration==51)
Available=false
start(name);advance(70);finish(name,0);advance(8)
assert(#F.history==2 and not F.current.id and F.current.result=="wipe" and F.hint=="Unavailable")
F.open("picker")
-- The wipe in between was never read. Its result is known, a report of it is not.
local v=F.pages.evening.frame
assert(listed()==name.." 击杀 00:51 KwW" and v.fight.index==1)
click(v.bosses[1].blocks[2])
assert(v.fight.r.result=="wipe" and v.gone.shown and not v.open.shown and not v.deaths.shown)
pick(2)
assert(F.current.result=="kill" and #F.current.stats.DamageDone.rows==20 and F.ui.view=="report")

-- CASE An unmarked unknown target cannot be linked to a boss by duration
local name="月蚀女祭司"
Pulled[name]=true
session(1,name,90,20)
setup();F.db.foldAway=false;F.open("report")
for id=2,31 do session(id,"小怪",12,5) end
F.refresh()
assert(#F.history==1 and F.history[1].name==name and not F.history[1].result)
start(name);advance(91);session(40,"未知目标",91,20);finish(name,0);advance(8)
local v=F.sections.Start.frame
assert(not F.current.id and not F.current.candidate and not v.segment.shown and not F.cache[40])
assert(F.history[1].result=="wipe" and F.history[2].name==name and #F.history==2)

-- CASE A reload in the middle of a pull never gives its result to the pull before
local name="月蚀女祭司"
Pulled[name]=true
session(5,name,90,20)
ForeverLensDB={fights={{id=5,name=name,result="wipe",encounter=3341,length=90,size=20,at="21:30"}}}
Zone,InstanceID,Combat="raid",2981,true
setup()
advance(40)
-- The client lists the new segment only after the fight.
fire("ENCOUNTER_END",3341,name,242,20,1)
session(6,name,120,20)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
F.open("picker")
assert(#F.db.fights==1 and F.db.fights[1].result=="wipe" and #F.history==3)
assert(F.history[1].result=="kill" and not F.history[1].id and F.history[2].id==6 and not F.history[2].result)
assert(F.history[3].id==5 and F.history[3].result=="wipe")
assert(listed()==name.." 击杀 — WXK" and entry(3).tip=="21:30\n未击杀  ·  01:30" and entry(2).tip:find("\n—  ·  02:00$"))

-- CASE English list in combat, a demo outside the list and an unavailable meter
session(10,"Hearthsinger Forresten",48,5)
session(11,"Timmy the Cruel",51,5)
setup()
local ui,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("fights")
local v=F.pages.evening.frame
local both="Timmy the Cruel — X\nHearthsinger Forresten — X"
assert(listed()==both and v.fight.index==1 and v.count.text=="Fights: 2" and ui.mark.tip:find("ForeverLens",1,true) and not F.cache[11] and not F.cache[10])
click(v.open)
assert(ui.view=="report" and F.cache[11] and not F.cache[10])
cmd("fights")
local calls=ApiCalls
Combat=true;fire("PLAYER_REGEN_DISABLED")
cmd("fights");cmd("theme")
assert(ui.view=="evening" and listed()==both and not v.open.enabled and not v.deaths.enabled)
assert(not v.reload.enabled and ui.lock.text:find("In combat"))
-- Another fight can be looked at. Nothing is read for it and nothing opens.
pick(2);v.open.scripts.OnClick(v.open,"LeftButton")
assert(v.fight.index==2 and ui.view=="evening" and F.current.id==11 and ApiCalls==calls)
Combat=false;Restriction=true;fire("PLAYER_REGEN_ENABLED");advance(7)
cmd("fights");assert(ApiCalls==calls and not v.open.enabled)
Restriction=false;fire("ADDON_RESTRICTION_STATE_CHANGED");advance(2)
assert(v.open.enabled and v.reload.enabled)
cmd("demo")
assert(F.demo and ui.view=="report" and not ui.report.all.shown and ui.lock.text=="Sample data")
cmd("fights")
assert(F.demo and listed()==both and not v.demo.shown)
cmd("demo");cmd("fights");assert(not F.demo and F.current.id==11 and v.fight.index==1)
Available=false;F.refresh(true)
-- What was already read can still be opened. The rest waits for the meter.
assert(F.hint=="Unavailable" and v.count.text=="Unavailable" and v.open.enabled)
pick(2)
assert(v.fight.index==2 and not v.open.enabled and F.current.id==11 and ui.view=="evening")
Available=true;click(v.reload)
assert(not F.hint and v.open.enabled and v.count.text=="Fights: 2")
click(v.open);assert(F.current.id==10 and ui.view=="report")

-- CASE Unreadable sessions never replace the report and may recover after a refresh
session(2,"盖斯",35,5)
session(3,"巴纳扎尔",37,5)
session(4,"黑暗院长加丁",41,5)
Zone,InstanceID="party",329
setup()
local ui,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("fights")
local v=F.pages.evening.frame
assert(entry(2) and F.history[2].id==3 and not F.cache[3] and F.current.id==4)
local backup=Data[3]
Data[3]=nil
click(entry(2))
assert(ui.view=="evening" and F.current.id==4 and v.fight.index==2 and not v.open.enabled)
assert(v.count.text:find("刷新统计") and not F.cache[3])
Data[3]=backup
click(v.reload)
assert(v.open.enabled and F.current.id==4 and v.fight.index==2 and v.count.text=="共 3 场" and v.demo.shown)
session(5,"欧莫克大王",40,5);F.refresh()
assert(F.current.id==5 and v.fight.index==3 and F.history[3].id==3)
click(v.open)
assert(F.current.id==3 and ui.view=="report" and F.current.stats.DamageDone.known)
assert(ui.report.sub.text:find(F.zones["329"].name,1,true))

-- CASE A fight with one missing table still opens and later pulls reuse the rows
session(0,"瑞文戴尔男爵",45,5)
Data[0][0]=nil
Zone,InstanceID="party",329
setup()
local ui,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("fights")
local v=F.pages.evening.frame
local frames=#UIObjects
assert(listed()=="瑞文戴尔男爵 — X" and v.fight.index==1 and v.open.enabled)
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(not v.open.enabled)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(2.1)
assert(v.open.enabled and frames==#UIObjects)
click(v.open)
local o=F.sections.Overview.frame
assert(F.current.id==0 and F.tab=="Overview" and o.shown and not F.current.stats.DamageDone.known)
local k=o.layouts.kill
assert(k.shown and words(k.damage.head.figures)=="—" and k.damage.note.text=="无数据" and not k.damage.rows[1].shown)
assert(k.healing.rows[1].shown and words(k.healing.head.figures)=="15.0k 秒疗 333" and k.healing.note.text=="")
-- The header names the table that is missing, and only that one.
local flag=ui.report.flag
assert(flag.shown and flag.caption.text=="数据不全" and flag.tip=="伤害  ·  无数据")
tab("DamageDone")
local r=F.sections.Ranking.frame
assert(not r.rows[1].shown and r.empty.text=="无数据" and not r.detail.shown)
session(1,"瑞文戴尔男爵 (2)",51,5)
cmd("fights");assert(listed()=="瑞文戴尔男爵 — XX" and F.current.id==1)
pick(1);tab("DamageDone");assert(F.current.id==1 and r.rows[1].shown and r.empty.text=="" and not flag.shown and not flag.tip)
frames=#UIObjects
session(2,"盖斯",89,5);cmd("fights")
assert(listed()=="[黑石塔上层]\n大酋长雷德·黑手 — X\n[斯坦索姆]\n瑞文戴尔男爵 — XX")
assert(frames==#UIObjects)

-- CASE English list covers all 29 dungeons without mixing raids or map variants
local first,keys={},{}
for id,b in pairs(F.encounters) do
    if not b.face and not first[b.zone] then
        local index=#keys+1
        session(index,b.name,60,5)
        F.results[index]={encounter=id,result="kill"}
        first[b.zone],keys[index]=index,b.zone.key
    end
end
assert(#keys==29 and first[F.zones["229"]] and first[F.zones["229-upper"]])
setup();SlashCmdList.FOREVERLENS("fights")
local v=F.pages.evening.frame
assert(v.count.text=="Fights: 29")
local seen,heads,count={},{},0
for page=1,30 do
    local rows,zone={},nil
    for _,pool in ipairs({v.bosses,v.small}) do for _,b in ipairs(pool) do if b.shown then rows[#rows+1]=b end end end
    table.sort(rows,function(a,b) return a.y<b.y end)
    for _,b in ipairs(rows) do
        if b.line then
            zone=b.name.text
        else
            local item=F.history[b.boss.fights[1].index]
            local boss=F.bossFor(item)
            assert(boss and not boss.face and first[boss.zone]==item.id and words(b.outcome)=="Kill 01:00")
            assert(b.name.text==boss.name and b.face.tex.iconID:find("DungeonFaces",1,true))
            if zone then assert(zone==boss.zone.name) end
            if not seen[boss.zone] then seen[boss.zone],count=true,count+1 end
            heads[boss.zone.name]=true
        end
    end
    wheel(v.list,-1)
end
local names=0
for _ in pairs(heads) do names=names+1 end
for z in pairs(first) do assert(seen[z]) end
assert(count==29 and names==29 and not listed():find(F.bossFor(F.history[1]).name,1,true))

-- CASE Guides open without combat data and reach every encounter of every instance
setup()
SlashCmdList.FOREVERLENS("guide")
local ui=F.ui
local j,p,book=ui.journal,ui.tactics,ui.book
assert(ui.view=="guide" and j.shown and p.shown and ui.nav.guide.line.shown and not ui.loot)
assert(book.zone==F.raids[1] and book.boss==F.raids[1].guide[1] and j.rows[1].chosen.shown)
click(j.zones)
assert(ui.menu=="zones" and #ui.zones.items==32 and ui.zones.catcher.shown)
click(ui.zones.catcher)
-- Only a guide that is not certain says so beside its date.
local notes={route="稀有目标",legacy="经典旧世打法，未在无限服核实",unverified="技能未核实",summon="需要召唤"}
local n,visited,objects=0,{},#UIObjects
for index,zone in ipairs(F.guideZones) do
    click(j.zones)
    local item=ui.zones.items[index]
    assert(item.zone==zone and item.caption.text==zone.name)
    click(item)
    assert(not ui.menu and book.zone==zone and book.boss==zone.guide[1] and j.name.text==zone.name)
    assert(j.scene.tex.shown and j.scene.tex.iconID==zone.texture and j.sub.text:find(tostring(#zone.guide)) and book.offset==0)
    assert(j.sub.text:find(zone.raid and "团队副本" or "地下城") and j.thumb.bar.shown==(#zone.pages>#j.rows))
    local seen=0
    repeat
        for _,row in ipairs(j.rows) do
            if row.shown and row.boss.guide and not visited[row.boss.encounter] then
                click(row)
                local boss=book.boss
                assert(row.boss==boss and boss.zone==zone and row.chosen.shown and row.side.shown)
                visited[boss.encounter]=true
                n,seen=n+1,seen+1
                local face,own=p.face.tex,row.face.tex
                assert(p.title.text==boss.name and face.iconID==own.iconID and face.uv[1]==own.uv[1] and face.uv[3]==own.uv[3])
                assert((row.tip~=nil)==(F.kit.measure(boss.name,12)>row.caption:GetWidth()))
                assert(#boss.guide==3 and dated(p)=="更新于 "..(boss.checked or F.guideDate)..(boss.note and "  ·  "..notes[boss.note] or ""))
                if boss.alerts then
                    assert(p.roles.shown and p.alertsTitle.shown and p.alertsTitle.text=="特别注意")
                    for i,line in ipairs(p.alerts) do
                        assert(line.body.shown==(i<=#boss.alerts) and line.badge.shown==line.body.shown)
                        if line.body.shown then assert(line.body.text==boss.alerts[i]) end
                    end
                    for i=1,3 do
                        click(p.roles.items[i])
                        assert(ui.role==i and p.lines[i].body.shown and p.lines[i].body.text==boss.guide[i] and #boss.guide[i]>3)
                        assert(not p.lines[i%3+1].body.shown and not p.lines[i].role.shown)
                    end
                else
                    assert(not p.roles.shown and not p.alertsTitle.shown and not p.alerts[1].body.shown)
                    for i=1,3 do
                        assert(p.lines[i].body.shown and p.lines[i].role.shown and p.lines[i].body.text==boss.guide[i] and #boss.guide[i]>3)
                    end
                end
            end
        end
        local before=book.offset
        wheel(j.rows[1],-1)
    until book.offset==before
    assert(seen==#zone.guide)
end
assert(n==267 and not F.current and #F.history==0 and #UIObjects==objects)
SlashCmdList.FOREVERLENS("攻略 月蚀女祭司")
assert(book.boss.encounter==3341 and p.alerts[1].body.text:find("月光印记"))
click(p.roles.items[2])
assert(p.lines[2].body.text:find("星辰"))
assert(not F.encounters[3312])
local said=#Chats
for _,key in ipairs({"#3312","法力怨魂","法力怨靈","Mana Wraith","000000"}) do
    assert(not F.named[F.nameKey(key)])
    SlashCmdList.FOREVERLENS("guide "..key)
    said=said+1
    -- An unknown name says so and leaves the page where it was.
    assert(#Chats==said and Chats[said]:find("未找到首领") and book.boss.encounter==3341 and ui.view=="guide")
end
for _,zone in ipairs(F.guideZones) do
    for _,boss in ipairs(zone.guide) do assert(boss.encounter~=3312 and not boss.name:find("法力怨")) end
end

-- CASE Read-only loot pages keep unverified drops distinct from an empty result
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local cmd=SlashCmdList.FOREVERLENS
F.loot,F.items={[3341]={},[3311]={}},{}
for i=1,44 do
    F.loot[3341][i]=60000+i
    F.items[60000+i]={70000+i,i%6,"装备"..i,"Gear "..i,"裝備"..i}
end
F.items[60001][7]="chest"
F.items[60002][7]="token"
F.items[60003][7]="tribute"
F.items[60004][7]="event"
F.items[60005][7]="token"
F.lootSource={[3341]={[60005]="chest"}}
for i,source in ipairs({"quest","alliance","horde","hunter","hordeOnly"}) do
    F.lootSource[3341][60020+i]=source
end
-- Percentages known for three items. The others stay blank.
F.odds={[3341]={gear=50,[60001]=14.4,[60002]=.42,[60003]=99.6}}
F.showDemo()
local session,chosen,calls=F.current,F.tab,ApiCalls
cmd("loot")
local ui=F.ui
local p,n=ui.loot,#UIObjects
assert(ui.view=="loot" and p:IsVisible() and ui.nav.loot.line.shown and not ui.tactics and ui.book.boss.encounter==3341)
assert(p.title.text=="月蚀女祭司" and p.total==44 and not p.filter.shown and not p.empty.shown)
assert(p.position.text=="1 / 3" and p.position.shown and not p.prev.enabled and p.next.enabled)
local b=p.rows[1]
assert(b.itemID==60001 and b.caption.text=="装备1" and b.icon.tex.iconID==70001)
assert(b.tip:find("#60001",1,true) and #p.rows==20 and p.rows[20].itemID==60020 and p.rows[20].shown)
for i,rate in ipairs({"14%","0.4%","99.6%","",""}) do assert(p.rows[i].rate.text==rate) end
-- Two columns: the second item sits beside the first, the third below it.
assert(p.rows[2].x>b.x+b.w and p.rows[2].y==b.y and p.rows[3].x==b.x and p.rows[3].y==b.y+b.h)
assert(b.icon.x+b.icon.size<b.caption.x and b.caption.x+b.caption.w<=b.rate.x and b.rate.x+b.rate.w<=b.w)
assert(p.rows[19].y+p.rows[19].h<=p.next.y and p.next.y+p.next.h<=p.h and not b.found.shown and not b.side.shown)
for i,tag in ipairs({"宝箱","兑换凭证","贡品","事件奖励","宝箱"}) do
    local row=p.rows[i]
    assert(row.detail.shown and row.detail.text==tag and row.tip:find(tag))
    assert(row.caption.y+row.caption.h<=row.detail.y and row.detail.y+row.detail.h<=row.h)
end
assert(p.rows[6].detail.text=="" and p.rows[6].caption.h==p.rows[6].h)
b.scripts.OnEnter(b)
assert(GameTooltip:IsOwned(b) and GameTooltip.text:find("装备1"))
wheel(p,-1)
assert(p.position.text=="2 / 3" and b.itemID==60021 and GameTooltip.text:find("装备21") and b.rate.text=="")
for i,label in ipairs({"任务物品","联盟任务","部落任务","猎人任务","仅限部落"}) do
    assert(p.rows[i].detail.text==label and p.rows[i].tip:find(label))
end
assert(p.rows[6].detail.text=="" and not p.rows[6].tip:find("宝箱"))
click(p.next)
assert(p.position.text=="3 / 3" and not p.next.enabled and b.itemID==60041)
assert(not p.rows[5].shown and not p.rows[5].itemID and not p.rows[5].tip)
wheel(p,-1)
assert(p.position.text=="3 / 3" and b.itemID==60041)
click(p.prev)
cmd("theme")
assert(F.db.light and b.itemID==60021 and p.position.text=="2 / 3")
F.openJournal("loot",F.encounters[3311])
assert(ui.book.boss.encounter==3311 and p.page==0 and p.empty.shown and p.empty.text=="还没有这个首领的掉落资料。")
assert(not p.next.shown and not p.prev.shown and not p.position.shown and not b.shown and not GameTooltip.shown)
assert(p.total==0)
F.openJournal("loot",F.encounters[3355])
assert(p.empty.shown and ui.book.zone==F.encounters[3355].zone)
click(ui.nav.guide)
assert(ui.view=="guide" and not p.shown and ui.tactics.shown and ui.tactics.title.text==F.encounters[3355].name)
n=#UIObjects
for i=1,9 do
    F.openJournal("loot",F.encounters[3341]);click(p.next);click(p.prev);click(ui.nav.guide);click(ui.nav.loot)
end
assert(n==#UIObjects and ApiCalls==calls and F.current==session and F.tab==chosen and #LogWrites==0)

-- CASE Localized equipment metadata keeps conditional sources and long item names intact
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot={[3341]={401,402,403,404,405,406,407,408}}
F.items={}
for id=401,408 do F.items[id]={10000+id,4,"测试装备","Test equipment","測試裝備",nil,nil,72,1} end
F.items[402][7]="chest"
F.items[403][8]=0
F.items[404][8]=nil
F.items[405][3]=string.rep("示例",11)
F.items[406][9]=20
F.items[407][9]=999
F.items[408][8]=0
F.openJournal("loot",F.encounters[3341])
local p=F.ui.loot
local rows=p.rows
-- With levels on some and not on others, the filter separates gear from the rest.
assert(p.filter.shown and p.total==8)
assert(rows[1].detail.text=="72" and rows[1].tip:find("物品等级 72"))
assert(rows[2].detail.text=="宝箱  ·  72" and rows[2].tip:find("宝箱"))
for i=3,4 do
    assert(rows[i].detail.text=="" and rows[i].caption.h==rows[i].h)
    assert(not rows[i].tip:find("物品等级"))
end
INVTYPE_HEAD="头部"
INVTYPE_CHEST="胸部"
F.draw()
assert(rows[1].detail.text=="头部  ·  72" and rows[1].tip:find("头部"))
assert(rows[1].caption.y+rows[1].caption.h<=rows[1].detail.y and rows[1].detail.x+rows[1].detail.w<=rows[1].rate.x)
assert(rows[2].detail.text=="宝箱  ·  头部  ·  72" and rows[2].tip:find("物品等级 72"))
-- A long name is cut on its line. The tooltip has all of it, and the slot stays readable below.
assert(rows[5].caption.elide and not rows[5].caption.wrap and rows[5].tip:find(string.rep("示例",11),1,true)==1)
assert(rows[5].detail.text=="头部  ·  72" and rows[5].caption.x+rows[5].caption.w<=rows[5].rate.x)
assert(rows[6].detail.text=="胸部  ·  72" and rows[7].detail.text=="72")
assert(rows[8].detail.text=="" and not rows[8].tip:find("头部"))
click(p.filter.items[2])
assert(p.mode=="gear" and p.total==5 and rows[3].itemID==405 and not rows[6].shown)
click(p.filter.items[3])
assert(p.mode=="other" and p.total==3 and rows[1].itemID==403 and rows[3].itemID==408 and not rows[4].shown)
click(p.filter.items[1])
assert(not p.mode and p.total==8 and rows[8].itemID==408)

-- CASE Loot search finds an item by either name or its number, marks it and opens its page
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot,F.items={[3337]={},[3341]={},[3349]={}},{}
local function add(boss,id,name,english)
    F.items[id]={70000,4,name,english,nil,nil,nil,72}
    table.insert(F.loot[boss],id)
end
for i=1,24 do add(3341,8000+i,"法袍"..i,"Robe "..i) end
for _,boss in ipairs({3341,3349}) do add(boss,8100,"月影法杖","Staff of the Moonshadow") end
add(3349,8200,"荒野护符","Charm of the Wilds")
add(3337,8300,"月蚀女祭司的面纱","Veil of the Priestess")
add(3337,8301,"设计图：千变之枝·左","Plans: Ra'keth's Bough")
local calls=ApiCalls
local cmd=SlashCmdList.FOREVERLENS
cmd("loot")
local ui=F.ui
local j,p,book=ui.journal,ui.loot,ui.book
local box=j.search.search
local objects=#UIObjects
local function marked()
    local ids=""
    for _,row in ipairs(p.rows) do
        assert(row.found.shown==row.side.shown)
        if row.found.shown then assert(row.shown);ids=ids.." "..row.itemID end
    end
    return ids
end
-- Either name in any case and spacing, or the number with and without its sign.
for _,text in ipairs({"月影法杖","影法","staff of THE moonshadow"," Moon Shadow ","8100","#8100"}) do
    F.openJournal("loot",F.encounters[3491])
    assert(box:GetText()=="" and marked()=="")
    box:SetText(text)
    -- Two bosses drop it. The first one opens, on the page that has it.
    assert(#book.matches==2 and j.rows[1].boss.encounter==3341 and j.rows[2].boss.encounter==3349 and not j.rows[3].shown)
    assert(book.boss.encounter==3341 and j.rows[1].chosen.shown and p.title.text=="月蚀女祭司")
    assert(p.position.text=="2 / 2" and marked()==" 8100" and p.rows[5].itemID==8100)
end
assert(j.rows[2].tip=="荒野之王\n海加尔峰")
click(j.rows[2])
assert(book.boss.encounter==3349 and not p.position.shown and marked()==" 8100")
-- A boss that has it keeps its place, and the page turns freely afterwards.
box:SetText("Moonshadow")
assert(book.boss.encounter==3349 and j.rows[2].chosen.shown)
click(j.rows[1]);click(p.prev);F.draw()
assert(p.page==0 and p.rows[1].itemID==8001 and marked()=="")
-- Asked for once more, the item is shown again, although its name is already in the box.
for _,ask in ipairs({function() cmd("loot 8100") end,
    function() box:SetFocus();ChatFrameUtil.InsertLink("|Hitem:8100:0|h[月影法杖]|h") end}) do
    for _=1,2 do
        ask()
        assert(book.boss.encounter==3341 and p.page==1 and marked()==" 8100")
        click(p.prev)
        assert(p.page==0 and marked()=="")
    end
end
-- Bosses found by name come before those that only drop something by that name.
for _,text in ipairs({"月蚀女祭司","月蚀女"}) do
    box:SetText(text)
    assert(#book.matches==2 and book.matches[1].encounter==3341 and book.matches[2].encounter==3337)
end
click(j.rows[2])
assert(marked()==" 8300")
-- Nobody types the dot of a name, and a colon or an apostrophe has two forms.
for _,text in ipairs({"设计图:千变之枝左","设计图：千变之枝·左","plans ra’keths bough"}) do
    box:SetText(text)
    assert(#book.matches==1 and marked()==" 8301")
end
box:SetText("杜根挽锤")
assert(#book.matches==1 and book.boss.name=="杜根·挽锤" and p.title.text=="杜根·挽锤")
box:SetText("·")
assert(j.none.shown and not book.items and marked()=="")
-- One letter or digit would mark half the catalogue.
box:SetText("8")
assert(not book.items and marked()=="")
box:SetText("荒野护符")
assert(book.boss.encounter==3349 and marked()==" 8200")
box:SetText("不存在的装备")
assert(j.none.shown and j.none.text=="没有找到。" and not j.rows[1].shown and marked()=="")
assert(book.boss.encounter==3349 and p.title.text=="荒野之王" and p.rows[1].shown)
box:SetText("月影法杖")
click(j.rows[1]);click(j.search.clear)
assert(box.text=="" and box.focused and not j.none.shown and not book.items and marked()=="" and p.page==0)
assert(j.rows[5].boss.encounter==3341 and j.rows[5].chosen.shown and book.boss.encounter==3341)
-- In a long instance the chosen boss stays in view when the whole list comes back.
box:SetText(F.encounters[2790].name);box:SetText("")
local inView=false
for _,row in ipairs(j.rows) do inView=inView or row.shown and row.chosen.shown and row.boss.encounter==2790 end
assert(inView and book.offset>0 and #UIObjects==objects and ApiCalls==calls)

-- CASE Searching a shared recipe opens the folded list on its page and clearing folds it again
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot,F.items,F.lootSource={[1084]={301,302},[3341]={},[3349]={303}},{},{[1084]={},[3341]={},[3349]={}}
for id=301,303 do F.items[id]={70000+id,4,"护甲"..id,"Armor "..id,nil,nil,nil,72} end
-- Two bosses share 26 recipes, one of them drops nothing else. The third has too few to fold.
for id=401,426 do
    F.items[id]={70000+id,3,"图样"..id,"Pattern "..id}
    for _,boss in ipairs({1084,3341,id<406 and 3349 or nil}) do
        table.insert(F.loot[boss],id)
        F.lootSource[boss][id]="recipe"
    end
end
F.odds={[1084]={gear=50,recipe=15}}
SlashCmdList.FOREVERLENS("loot 奥妮克希亚")
local ui=F.ui
local j,p,book=ui.journal,ui.loot,ui.book
local box=j.search.search
local rows=p.rows
local fold=rows[3]
assert(p.total==3 and not p.position.shown and rows[1].rate.text=="50%" and not rows[4].shown)
assert(fold.fold and fold.caption.text=="共享配方 26 种" and fold.rate.text=="15%" and not fold.itemID and not fold.tip)
click(fold)
assert(p.mode=="other" and p.total==26 and p.filter.items[3].bg.shown and rows[1].itemID==401 and rows[1].detail.text=="配方")
click(p.filter.items[1])
assert(not p.mode and fold.fold)
-- The recipe is inside the folded row: its list opens instead, on the page with the recipe.
box:SetText("图样425")
assert(#book.matches==2 and book.boss.encounter==1084 and p.mode=="other" and p.position.text=="2 / 2")
assert(rows[5].itemID==425 and rows[5].found.shown and not rows[4].found.shown and not rows[6].found.shown)
-- A filter chosen by hand stays, even though it hides the match.
click(p.filter.items[1]);F.draw()
assert(not p.mode and fold.fold and not fold.found.shown and #book.matches==2)
click(fold)
assert(p.mode=="other" and p.page==0)
-- A piece of gear on the same boss needs no filter.
box:SetText("#302")
assert(not p.mode and p.page==0 and rows[2].itemID==302 and rows[2].found.shown and fold.fold)
-- Without gear there is no filter and nothing is folded away.
box:SetText("Pattern 426")
click(j.rows[1].boss.encounter==3341 and j.rows[1] or j.rows[2])
assert(book.boss.encounter==3341 and not p.filter.shown and p.total==26 and p.position.text=="2 / 2")
assert(rows[6].itemID==426 and rows[6].found.shown and not rows[7].shown)
box:SetText("图样403")
assert(#book.matches==3)
F.openJournal("loot",F.encounters[3349])
assert(p.total==6 and rows[6].itemID==405 and not rows[6].fold and not rows[4].found.shown)
box:SetText("图样403")
assert(book.boss.encounter==3349 and not p.mode and rows[4].itemID==403 and rows[4].found.shown)
F.openJournal("loot",F.encounters[1084])
box:SetText("图样425");box:SetText("")
assert(not p.mode and p.page==0 and fold.fold and not rows[1].found.shown)

-- CASE An item search belongs to the loot page, so each tab answers the same text for itself
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot={[3341]={8100},[3349]={8200}}
F.items={[8100]={70000,4,"月影法杖","Staff of the Moonshadow"},[8200]={70001,4,"荒野护符","Charm of the Wilds"}}
local cmd=SlashCmdList.FOREVERLENS
cmd("loot")
local ui=F.ui
local j,p,book=ui.journal,ui.loot,ui.book
local box=j.search.search
box:SetText("月影法杖")
assert(book.boss.encounter==3341 and j.rows[1].boss.encounter==3341 and p.rows[1].found.shown)
-- The guide of that boss is open. The list beside it does not claim a match.
click(ui.nav.guide)
local g=ui.tactics
assert(ui.view=="guide" and box.text=="月影法杖" and g.shown and g.title.text=="月蚀女祭司")
assert(j.none.shown and not j.rows[1].shown and #book.matches==0 and not book.items)
click(ui.nav.loot)
assert(not j.none.shown and j.rows[1].boss.encounter==3341 and p.rows[1].found.shown)
-- Typed on the guide page and not found there, then looked for on the loot page.
click(ui.nav.guide)
box:SetText("charm of the wilds")
assert(j.none.shown and g.title.text=="月蚀女祭司")
click(ui.nav.loot)
assert(book.boss.encounter==3349 and p.title.text=="荒野之王" and p.rows[1].itemID==8200 and p.rows[1].found.shown)
click(ui.nav.guide)
assert(j.none.shown and g.title.text=="荒野之王")
cmd("loot Charm of the Wilds")
assert(ui.view=="loot" and not j.none.shown and p.rows[1].found.shown)
-- The name of a boss finds it on both pages.
box:SetText("onyxia")
assert(book.boss.encounter==1084 and j.rows[1].chosen.shown)
click(ui.nav.guide)
assert(g.title.text=="奥妮克希亚" and j.rows[1].boss.encounter==1084 and j.rows[1].chosen.shown and not j.none.shown)
-- The report ends the visit, and the search with it.
click(ui.nav.loot)
box:SetText("荒野护符")
click(ui.nav.report)
assert(box.text=="" and not book.items and #book.matches==0)
click(ui.nav.loot)
assert(book.boss.encounter==3349 and p.rows[1].itemID==8200 and not p.rows[1].found.shown and j.rows[2].shown)
-- Closing the window ends it as well. Not even a space stays behind, which would hide the hint.
for _,text in ipairs({"荒野护符"," "}) do
    box:SetText(text)
    assert(not j.search.prompt.shown)
    click(ui.close);cmd("loot")
    assert(box.text=="" and j.search.prompt.shown and not j.search.clear.shown and not p.rows[1].found.shown)
end

-- CASE Item search in combat reads the bundled names only and stays in place afterwards
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot={[3341]={8100},[3349]={8200}}
F.items={[8100]={70000,4,"月影法杖","Staff of the Moonshadow"},[8200]={70001,4,"荒野护符","Charm of the Wilds"}}
local asked=0
local function safe()
    asked=asked+1
    if Combat or Restriction then Violations=Violations+1;error("in combat") end
end
C_Item={GetItemNameByID=function(id) safe();return "客户端"..id end,RequestLoadItemDataByID=safe}
Combat=true;fire("PLAYER_REGEN_DISABLED")
local calls=ApiCalls
SlashCmdList.FOREVERLENS("loot moonshadow")
local ui=F.ui
local j,p,book=ui.journal,ui.loot,ui.book
local box=j.search.search
local row=p.rows[1]
assert(ui.lock.text=="战斗中" and book.boss.encounter==3341 and row.itemID==8100 and row.found.shown and row.caption.text=="月影法杖")
box:SetText("荒野护符")
assert(book.boss.encounter==3349 and row.itemID==8200 and row.found.shown)
row.scripts.OnEnter(row)
assert(GameTooltip.text:find("荒野护符") and GameTooltip.text:find("#8200",1,true))
click(ui.nav.guide);click(ui.nav.loot);box:SetText("没有的东西");box:SetText("8200")
assert(row.found.shown and asked==0 and ApiCalls==calls)
Combat=false;Restriction=true;fire("PLAYER_REGEN_ENABLED");F.draw()
assert(asked==0 and row.caption.text=="荒野护符")
Restriction=false;fire("ADDON_RESTRICTION_STATE_CHANGED");advance(3)
assert(asked==1 and row.caption.text=="客户端8200" and row.found.shown and box.text=="8200" and #book.matches==1)

-- CASE The loot command opens a boss, looks up an item or its link and without a word leaves the page alone
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot={[3341]={8100},[3349]={8200}}
F.items={[8100]={70000,4,"月影法杖","Staff of the Moonshadow"},[8200]={70001,4,"荒野护符","Charm of the Wilds"}}
local cmd=SlashCmdList.FOREVERLENS
cmd("loot")
local ui=F.ui
local j,p,book=ui.journal,ui.loot,ui.book
local box=j.search.search
local said=#Chats
-- Nothing fought yet: the first raid.
assert(ui.view=="loot" and ui.root.shown and book.boss==F.raids[1].guide[1] and box:GetText()=="")
for _,text in ipairs({"loot 月蚀女祭司","掉落 月蚀女祭司","  LOOT   Priestess of the Eclipse  ","loot 3341","loot #3341"}) do
    F.openJournal("loot",F.encounters[3491])
    cmd(text)
    assert(book.boss.encounter==3341 and p.title.text=="月蚀女祭司" and box:GetText()=="" and j.rows[2].shown)
    assert(not p.rows[1].found.shown and p.rows[1].itemID==8100)
end
for _,text in ipairs({"loot 荒野护符","掉落 charm of THE wilds","loot 8200","loot #8200",
    "loot |cffa335ee|Hitem:8200:0:0:0:0|h[荒野护符]|h|r"}) do
    F.openJournal("loot",F.encounters[3341])
    cmd(text)
    assert(book.boss.encounter==3349 and #book.matches==1 and p.rows[1].itemID==8200 and p.rows[1].found.shown)
    -- The command leaves the keyboard to the game.
    assert(not box.focused)
end
cmd("loot")
assert(book.boss.encounter==3349 and p.rows[1].found.shown)
-- A part of a boss name goes to the search box as well.
cmd("loot 月蚀女")
assert(book.boss.encounter==3341 and box.text=="月蚀女" and #book.matches==1)
cmd("loot 没有的东西")
assert(j.none.shown and box.text=="没有的东西" and book.boss.encounter==3341 and p.title.text=="月蚀女祭司")
-- The number of an item that drops here from nobody can be the number of a boss. It is not that boss.
cmd("loot |cffffffff|Hitem:3349:0:0:0:0|h[食人魔力量护手]|h|r")
assert(j.none.shown and box.text=="食人魔力量护手" and book.boss.encounter==3341)
cmd("loot |cff71d5ff|Hspell:3349|h[寒冰箭]|h|r")
assert(j.none.shown and box.text=="寒冰箭" and book.boss.encounter==3341)
cmd("loot 荒野之王")
assert(book.boss.encounter==3349 and box.text=="" and not j.none.shown and not book.items and #Chats==said)
-- Coming from a report, it opens the boss that was just fought.
Zone,InstanceID="raid",2981
session(4,"奥妮克希亚",200,20);F.refresh(true)
click(ui.nav.report);cmd("loot")
assert(book.boss.encounter==1084 and p.title.text=="奥妮克希亚" and p.empty.shown)
click(ui.close);cmd("loot 月影法杖")
assert(ui.root.shown and ui.view=="loot" and book.boss.encounter==3341 and p.rows[1].found.shown and #Chats==said)

-- CASE English item search reads English names in any case and writes them for a link
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot={[3341]={8100},[3349]={8200}}
F.items={[8100]={70000,4,"月影法杖","Staff of the Moonshadow"},[8200]={70001,4,"荒野护符","Charm of the Wilds"}}
SlashCmdList.FOREVERLENS("loot Staff of the moonSHADOW")
local ui=F.ui
local j,p,book=ui.journal,ui.loot,ui.book
local box=j.search.search
assert(book.boss.encounter==3341 and p.rows[1].found.shown and p.rows[1].caption.text=="Staff of the Moonshadow")
box:SetText("CHARM ofthe")
assert(#book.matches==1 and book.boss.encounter==3349 and p.rows[1].itemID==8200 and p.rows[1].found.shown)
-- This page shows no Chinese name, so none is searched.
box:SetText("月影法杖")
assert(j.none.shown and j.none.text=="No matches." and book.boss.encounter==3349)
box:SetFocus()
ChatFrameUtil.InsertLink("|cnIQ4:|Hitem:8100:0:0|h[Staff of the Moonshadow]|h|r")
assert(box.text=="Staff of the Moonshadow" and book.boss.encounter==3341 and p.rows[1].found.shown)
ChatFrameUtil.InsertLink("|cnIQ1:|Hitem:2770:0:0|h[Copper Ore]|h|r")
assert(box.text=="Copper Ore" and j.none.shown and book.boss.encounter==3341)

-- CASE English loot cache updates, tooltip fallback, synchronous replies and combat lockdown
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local requests,names,lookups,inspections={},{},0,0
F.loot={[3341]={}}
F.items={}
for id=101,121 do
    F.loot[3341][id-100]=id
    F.items[id]={5000+id,4,"中文","Gear "..id,"繁體","Other locale"}
end
local function safe()
    if Combat or Restriction then Violations=Violations+1;error("in combat") end
end
C_Item={
    GetItemNameByID=function(id)
        safe()
        lookups=lookups+1
        if id==103 then return SECRET end
        if id==104 then error("not available") end
        return names[id]
    end,
    GetItemIconByID=function(id)
        safe()
        if id==102 then return SECRET end
        return 8000+id
    end,
    RequestLoadItemDataByID=function(id)
        safe()
        requests[id]=(requests[id] or 0)+1
        if id==104 then error("unsupported") end
        if id==105 then
            names[id]="Cached now"
            fire("ITEM_DATA_LOAD_RESULT",id,true)
        end
    end
}
function GameTooltip:SetItemByID(id)
    safe()
    inspections=inspections+1
    if id==102 then error("unsupported tooltip") end
    self:SetText("Native "..id)
end
names[102]="Local item"
F.openGuide("3341")
local ui=F.ui
Combat=true;fire("PLAYER_REGEN_DISABLED")
click(ui.nav.loot)
local p=ui.loot
local b=p.rows[1]
b.scripts.OnEnter(b)
assert(lookups==0 and inspections==0 and not next(requests) and b.caption.text=="Gear 101")
assert(GameTooltip.text:find("Gear 101") and b.icon.tex.iconID==5101)
Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(lookups==20 and requests[101]==1 and not requests[102] and not requests[121])
assert(p.rows[2].caption.text=="Local item" and p.rows[2].icon.tex.iconID==5102)
assert(p.rows[3].caption.text=="Gear 103" and p.rows[4].caption.text=="Gear 104")
assert(Subscriptions.ITEM_DATA_LOAD_RESULT==p)
fire("ITEM_DATA_LOAD_RESULT",SECRET,SECRET)
fire("ITEM_DATA_LOAD_RESULT",121,true)
fire("ITEM_DATA_LOAD_RESULT",103,false)
names[101]="Loaded later"
fire("ITEM_DATA_LOAD_RESULT",101,true)
advance(.1)
assert(p.rows[5].caption.text=="Cached now" and b.caption.text=="Loaded later")
assert(b.icon.tex.iconID==8101 and GameTooltip.text=="Native 101" and inspections==1)
for i=1,20 do F.draw() end
assert(lookups==22 and requests[103]==1 and requests[104]==1 and inspections==1)
Restriction=true
F.draw()
assert(GameTooltip.text:find("Loaded later") and inspections==1)
Restriction=false
b.scripts.OnLeave(b)
local lower=p.rows[2]
lower.scripts.OnEnter(lower)
assert(GameTooltip.text:find("Local item") and inspections==2)
click(p.next)
assert(lookups==23 and requests[121]==1 and not lower.shown and not GameTooltip.shown)
fire("ITEM_DATA_LOAD_RESULT",106,true)
assert(p.rows[1].itemID==121)
click(ui.nav.guide)
assert(not Subscriptions.ITEM_DATA_LOAD_RESULT)
names[121]="Page two"
advance(.5)
click(ui.nav.loot)
assert(p.rows[1].caption.text=="Page two" and p.rows[1].itemID==121)

-- CASE Every part of a loot row opens the native item and follows the wheel, filter and boss
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot={[3341]={},[3311]={230}}
F.lootSource={[3341]={[222]="recipe"}}
F.items={}
for id=201,222 do F.loot[3341][id-200]=id end
for id=201,230 do F.items[id]={6000+id,4,"装备"..id,nil,nil,nil,nil,72,1} end
INVTYPE_HEAD="头部"
local tip,links=GameTooltip,{}
-- Name lookup and tooltip support are independent on older clients.
function GetItemInfo() return nil end
function tip:ClearLines() self.item,self.lines,self.text=nil,0,nil end
function tip:NumLines() return self.lines end
function tip:GetItem()
    if self.item then return "装备","|Hitem:"..self.item..":0|h[装备]|h",self.wrong end
end
local function details(id)
    tip.item,tip.lines,tip.wrong=id,3,nil
    tip:SetText("装备"..id.."\n头部\n+12 耐力")
end
function tip:SetItemByID(id)
    if id==202 then error("unsupported ID setter") end
    if id==203 then return false end
    if id==204 then self.lines=1;self:SetText("加载中");return end
    if id==205 then details(201);return end
    if id==206 then return end
    details(id)
    if id==207 then self.wrong=201 end
end
function tip:SetHyperlink(link)
    links[#links+1]=link
    details(tonumber(link:match("^item:(%d+)$")))
end
F.openJournal("loot",F.encounters[3341])
local ui=F.ui
local p=ui.loot
local b=p.rows[1]
assert(b.w==293 and b.h==34 and b.icon.tex.parent==b and p.filter.shown and p.position.text=="1 / 2" and p.total==22)
for _,region in ipairs({b.icon.tex,b.icon.edge,b.caption,b.detail,b.rate}) do
    assert(region.parent==b and not region.mouseEnabled and not region.scripts.OnEnter)
    b.scripts.OnEnter(b)
    assert(tip:IsOwned(b) and tip.item==201 and tip.text:find("耐力"))
    b.scripts.OnLeave(b)
    assert(not tip.shown)
end
for i=2,7 do
    local row=p.rows[i]
    row.scripts.OnEnter(row)
    assert(tip:IsOwned(row) and tip.item==row.itemID and tip.text:find("耐力"))
    assert(#links==i-1 and links[i-1]=="item:"..row.itemID)
    row.scripts.OnLeave(row)
end
b.scripts.OnEnter(b)
wheel(p,-1)
assert(p.position.text=="2 / 2" and tip:IsOwned(b) and tip.item==221)
click(p.filter.items[2])
assert(p.page==0 and tip.item==201 and p.position.text=="1 / 2" and p.total==21)
click(p.filter.items[3])
assert(tip.item==222 and not p.position.shown and p.total==1 and not p.rows[2].shown and b.detail.text:find("配方"))
F.openJournal("loot",F.encounters[3311])
assert(tip.item==230 and tip:IsOwned(b) and not p.filter.shown and not p.mode)
local hide=tip.Hide
function tip:Hide() error("tooltip hook failed") end
b.scripts.OnLeave(b)
assert(not tip.shown)
b.scripts.OnEnter(b)
function tip:Hide()
    self:SetOwner(Minimap)
    error("another frame took ownership")
end
b.scripts.OnLeave(b)
assert(tip.shown and tip:IsOwned(Minimap))
tip.Hide=hide
b.scripts.OnEnter(b)
click(ui.nav.guide)
assert(not tip.shown)

-- CASE Shift-click links the row's own item in chat, never in combat and never a mismatched link
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot={[3341]={501,502,503}}
F.items={}
for id=501,503 do F.items[id]={9000+id,4,"装备"..id} end
local shift,shared,asked=false,{},0
function IsShiftKeyDown() return shift end
F.openJournal("loot",F.encounters[3341])
local ui=F.ui
local p=ui.loot
-- A client that cannot make the link sends nothing.
shift=true
click(p.rows[1])
assert(#Linked==0)
-- An older client only has the global call.
ChatFrameUtil=nil
function GetItemInfo(id)
    asked=asked+1
    if id==502 then return "装备502","|Hitem:501:0|h[装备501]|h" end
    if id==503 then return "装备503",SECRET end
    return "装备"..id,"|cffa335ee|Hitem:"..id..":0:0|h[装备"..id.."]|h|r"
end
function ChatEdit_InsertLink(link) shared[#shared+1]=link end
shift=false
click(p.rows[1])
assert(#shared==0)
shift=true
click(p.rows[1])
assert(#shared==1 and shared[1]:find("|Hitem:501:",1,true))
click(p.rows[2]);click(p.rows[3])
assert(#shared==1)
Combat=true;fire("PLAYER_REGEN_DISABLED")
local n=asked
click(p.rows[1])
assert(#shared==1 and asked==n)
Combat=false;fire("PLAYER_REGEN_ENABLED")
ChatFrameUtil={InsertLink=function(link) shared[#shared+1]="util "..link end}
click(p.rows[1])
assert(#shared==2 and shared[2]:find("^util "))
ChatFrameUtil=nil
function ChatEdit_InsertLink() error("chat is busy") end
click(p.rows[1])
function IsShiftKeyDown() error("restricted") end
click(p.rows[1])
assert(#shared==2 and ui.view=="loot" and p.rows[1].itemID==501)

-- CASE Shift-click on an item writes its name into the focused search box and nowhere else
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot={[3341]={8100,8102},[3349]={8101}}
F.items={[8100]={70000,4,"月影法杖","Staff of the Moonshadow"},[8101]={70001,4,nil,"Left Tusk of Umbrinoth"},[8102]={70002,4,"荒野","Wilds"}}
local function link(id,name) return "|cffa335ee|Hitem:"..id..":0:0:0:0|h["..name.."]|h|r" end
ChatFrameUtil.InsertLink(link(8100,"月影法杖"))
assert(not F.ui.journal and #Linked==1)
SlashCmdList.FOREVERLENS("loot")
local ui=F.ui
local j,p,book=ui.journal,ui.loot,ui.book
local box=j.search.search
local start=book.boss
-- The longest item name in any language has 68 letters.
assert(box.limit>=68)
ChatFrameUtil.InsertLink(link(8100,"月影法杖"))
assert(box:GetText()=="" and book.boss==start and #Linked==2)
box:SetFocus()
ChatFrameUtil.InsertLink(link(8100,"月影法杖"))
assert(box.text=="月影法杖" and box.focused and book.boss.encounter==3341 and p.rows[1].found.shown and #Linked==3)
-- What cannot be read, is no item or has no name changes nothing.
for _,odd in ipairs({SECRET,8101,true,"月影","|Hitem:|h[月影]|h","|Hitem:x|h[月影]|h","|Hspell:8101|h[月影]|h","|Hitem:99"}) do
    ChatFrameUtil.InsertLink(odd)
    assert(box.text=="月影法杖" and book.boss.encounter==3341)
end
ChatFrameUtil.InsertLink()
assert(box.text=="月影法杖" and p.rows[1].found.shown)
-- Without a Chinese name the catalogue is searched by the English one.
ChatFrameUtil.InsertLink(link(8101,"安布里诺斯的左牙"))
assert(box.text=="Left Tusk of Umbrinoth" and book.boss.encounter==3349 and p.rows[1].found.shown)
-- This name is part of a boss's name. The link still means the item.
ChatFrameUtil.InsertLink(link(8102,"荒野"))
assert(box.text=="荒野" and #book.matches==2 and book.boss.encounter==3341 and p.rows[2].itemID==8102 and p.rows[2].found.shown)
ChatFrameUtil.InsertLink(link(8101,"安布里诺斯的左牙"))
-- Copper ore is item 2770, and so is a boss in Gnomeregan. The ore is not looked up as that boss.
assert(F.encounters[2770] and not F.items[2770])
ChatFrameUtil.InsertLink(link(2770,"铜矿石"))
assert(box.text=="铜矿石" and j.none.shown and #book.matches==0 and book.boss.encounter==3349)
-- A row of this page is an item like any other.
function IsShiftKeyDown() return true end
function GetItemInfo(id) return "物品"..id,link(id,"物品"..id) end
click(p.rows[1])
assert(box.text=="Left Tusk of Umbrinoth" and p.rows[1].found.shown)
box:ClearFocus()
ChatFrameUtil.InsertLink(link(8100,"月影法杖"))
assert(box.text=="Left Tusk of Umbrinoth" and book.boss.encounter==3349)
-- Many addons still call the older name. It is a copy of the call from before any hook.
box:SetFocus();ChatEdit_InsertLink(link(8100,"月影法杖"))
assert(box.text=="月影法杖" and book.boss.encounter==3341 and p.rows[1].found.shown)
-- A closed window has no search box to write to.
box:SetFocus();click(ui.close)
ChatFrameUtil.InsertLink(link(8100,"月影法杖"));ChatEdit_InsertLink(link(8100,"月影法杖"))
assert(box.text=="" and not box.focused and book.query=="")

-- CASE Another addon can pass the older link call on to the newer one, and the item is still the one that was clicked
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
Late={}
-- Both calls are hooked, so one click runs the hook twice before the client tells of the changed text.
function ChatEdit_InsertLink(link) return ChatFrameUtil.InsertLink(link) end
setup()
F.loot={[3341]={8100},[3349]={8200}}
F.items={[8100]={70000,4,"月影","Moonshadow"},[8200]={70001,4,"月影护符","Moonshadow Charm"}}
SlashCmdList.FOREVERLENS("loot 月影护符");frame()
local p,book=F.ui.loot,F.ui.book
local box=F.ui.journal.search.search
assert(book.boss.encounter==3349 and #book.matches==1)
box:SetFocus()
ChatEdit_InsertLink("|cffa335ee|Hitem:8100:0:0:0:0|h[月影]|h|r")
for _=1,3 do
    assert(#Linked==1 and box.text=="月影" and book.boss.encounter==3341 and p.rows[1].itemID==8100 and p.rows[1].found.shown)
    frame()
end

-- CASE Shift-click search works on a client that only has the older global call
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
F.loot={[3341]={8100}}
F.items={[8100]={70000,4,"月影法杖","Staff of the Moonshadow"}}
ChatFrameUtil=nil
setup()
SlashCmdList.FOREVERLENS("loot")
local ui=F.ui
local box=ui.journal.search.search
box:SetFocus()
ChatEdit_InsertLink("|Hitem:8100:0|h[月影法杖]|h")
assert(#Linked==1 and box.text=="月影法杖" and ui.book.boss.encounter==3341)

-- CASE Item details load separately from cached names without stealing a tooltip or crossing combat
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot={[3341]={}}
F.items={}
for id=301,321 do F.loot[3341][id-300]=id end
local tip,ready,sent,ids,links=GameTooltip,{[321]=true},{},0,0
local function check()
    if Combat or Restriction then Violations=Violations+1 end
end
C_Item={
    GetItemNameByID=function(id) return "装备"..id end,
    RequestLoadItemDataByID=function(id)
        check()
        sent[id]=(sent[id] or 0)+1
        if id==302 then ready[id]=true;fire("ITEM_DATA_LOAD_RESULT",id,true) end
    end
}
function tip:ClearLines() self.lines=0 end
function tip:NumLines() return self.lines end
function tip:SetItemByID(id)
    check()
    ids=ids+1
    if not ready[id] then return false end
    self.lines=3
    self:SetText("属性 "..id)
end
function tip:SetHyperlink()
    check()
    links=links+1
    error("not cached")
end
F.openJournal("loot",F.encounters[3341])
local p=F.ui.loot
local function enter(i) local b=p.rows[i];b.scripts.OnEnter(b);return b end
assert(not next(sent))
local b=enter(1)
assert(tip.text:find("#301") and sent[301]==1 and ids==1 and links==1)
for i=1,15 do b.scripts.OnLeave(b);enter(1) end
assert(sent[301]==1 and ids==1 and links==1)
ready[301]=true
fire("ITEM_DATA_LOAD_RESULT",301,true)
advance(.1)
assert(tip.text=="属性 301" and ids==2 and b.caption.text=="装备301")
b.scripts.OnLeave(b)
local second=enter(2)
advance(.1)
assert(sent[302]==1 and tip.text=="属性 302")
second.scripts.OnLeave(second)
local third=enter(3)
third.scripts.OnLeave(third)
ready[303]=true
fire("ITEM_DATA_LOAD_RESULT",303,true)
advance(.1)
assert(not tip.shown)
local fourth=enter(4)
ready[304]=true
fire("ITEM_DATA_LOAD_RESULT",304,true)
tip:SetOwner(Minimap)
tip:SetText("other owner")
advance(.1)
fourth.scripts.OnLeave(fourth)
assert(tip:IsOwned(Minimap) and tip.text=="other owner")
local fifth=enter(5)
Combat=true;fire("PLAYER_REGEN_DISABLED")
ready[305]=true
fire("ITEM_DATA_LOAD_RESULT",305,true)
advance(.1)
assert(tip.text:find("#305"))
Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(tip.text=="属性 305")
fifth.scripts.OnLeave(fifth)
enter(6)
ready[306]=true
fire("ITEM_DATA_LOAD_RESULT",306,true)
click(p.next)
enter(1)
advance(.1)
assert(tip.text=="属性 321" and p.rows[1].itemID==321)
click(p.prev)
enter(7)
assert(Subscriptions.ITEM_DATA_LOAD_RESULT==p)
F.ui.root:Hide()
advance(6)
assert(not tip.shown and not Subscriptions.ITEM_DATA_LOAD_RESULT)

-- CASE Regional language changes and failing tooltip hooks do not leak stale item descriptions
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local tip,calls=GameTooltip,0
F.loot,F.items={[3341]={401}},{}
F.locale,LOCALE="esMX","esMX"
function tip:SetItemByID(id)
    calls=calls+1
    self:SetText(LOCALE.." "..id)
end
F.openJournal("loot",F.encounters[3341])
local b=F.ui.loot.rows[1]
b.scripts.OnEnter(b)
assert(tip.text=="esMX 401")
LOCALE="esES"
F.draw()
assert(calls==1 and tip.text:find("#401") and not tip.text:find("esMX"))
F.locale="esES"
F.draw()
assert(calls==2 and tip.text=="esES 401")
function tip:IsOwned() error("restricted") end
b.scripts.OnLeave(b)
assert(not tip.shown)
b.scripts.OnEnter(b)
function tip:Hide() error("blocked by another addon") end
b.scripts.OnLeave(b)
local n=calls
F.draw()
assert(calls==n and not b.hover.shown)
function tip:SetOwner() error("restricted") end
b.scripts.OnEnter(b)
b.scripts.OnLeave(b)
assert(calls==n)

-- CASE Item names prefer the client locale, then bundled data without guessing translations
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot={[3341]={901,902,903}}
F.items={
    [901]={201,3,"简体","English name","繁體","Local fallback"},
    [902]={202,2,"提示","English fallback","提示",""},
    [903]={203,1,"提示","English fallback","提示"},
}
F.locale="zhTW"
F.openJournal("loot",F.encounters[3341])
local rows=F.ui.loot.rows
assert(rows[1].caption.text=="繁體")
for _,locale in ipairs({"esMX","ptBR"}) do
    F.locale=locale
    F.draw()
    assert(rows[1].caption.text=="物品名称暂不可用" and not rows[1].tip:find("Local fallback"))
    assert(rows[2].caption.text=="物品名称暂不可用" and rows[3].caption.text=="物品名称暂不可用")
    assert(rows[2].tip:find("#902",1,true) and not rows[2].tip:find("English fallback"))
end
LOCALE="ptBR"
function GetItemInfo(id) return "Client "..id end
function GetItemIcon(id) return id==902 and 134400 or (11000+id) end
F.draw()
assert(rows[1].caption.text=="Client 901" and rows[1].icon.tex.iconID==11901)
assert(rows[2].caption.text=="Client 902" and rows[2].icon.tex.iconID==202)
function GameTooltip:SetHyperlink(link) self:SetText("native "..link) end
rows[1].scripts.OnEnter(rows[1])
assert(GameTooltip.text=="native item:901")

-- CASE An unresolved client name must not override a verified localized label
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot={[3341]={22345,278990,278459,278488}}
F.items={
    [22345]={134920,3,"潮汐图腾","Totem of Tides"},
    [278990]={237378,4,nil,"Left Tusk of Umbrinoth"},
    [278459]={132587,4,"恐爪护胫","Direclaw Greaves"},
    [278488]={7813852,4,"头盔","Crown"},
}
local names={[22345]="重生图腾",[278990]="[Left Tusk of Umbrinoth]",[278459]="Direclaw Greaves",[278488]="客户端头盔"}
C_Item={GetItemNameByID=function(id) return names[id] end}
F.openJournal("loot",F.encounters[3341])
local p=F.ui.loot
assert(p.rows[1].caption.text=="潮汐图腾" and p.rows[2].caption.text=="物品名称暂不可用")
assert(p.rows[3].caption.text=="恐爪护胫" and p.rows[4].caption.text=="客户端头盔")
assert(not p.cache[22345] and not p.cache[278990] and not p.cache[278459] and p.cache[278488])

-- CASE A real English zhCN recipe title uses the complete translated summary without a request loop
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local calls,requests=0,0
F.loot={[3341]={249523}}
C_Item={
    GetItemNameByID=function(id) assert(id==249523);calls=calls+1;return F.items[id][4] end,
    RequestLoadItemDataByID=function() requests=requests+1 end,
}
F.openJournal("loot",F.encounters[3341])
local b=F.ui.loot.rows[1]
assert(b.caption.text=="公式：附魔双手武器 - 力量" and not b.inspect)
for i=1,3 do
    b.scripts.OnEnter(b)
    assert(GameTooltip.text:find("Formula: Enchant 2H Weapon - Strength",1,true))
    assert(GameTooltip.text:find("需要附魔 (290)",1,true) and GameTooltip.text:find("力量提高 25 点",1,true))
    b.scripts.OnLeave(b)
    advance(6);F.draw()
end
assert(calls==1 and requests==0)
F.ui.loot.cache[249523]=nil
C_Item.GetItemNameByID=function() return "客户端新名称" end
b.scripts.OnEnter(b)
assert(b.caption.text=="客户端新名称" and b.inspect)

-- CASE Ignore stale client names, slot text and tooltips when the UI language differs
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local reads,requests,tips=0,0,0
local names={[41]="客户端甲",[42]="客户端乙",[43]="客户端丙"}
F.loot={[3341]={41,42,43}}
F.items={
    [41]={741,3,"甲","Gear A",nil,nil,"chest",65,1},
    [42]={742,4,"乙","Gear B","乙繁",nil,nil,72,1},
    [43]={743,2,"丙","Gear C",nil,nil,nil,60,1},
}
C_Item={
    GetItemNameByID=function(id) reads=reads+1;return names[id] end,
    RequestLoadItemDataByID=function() requests=requests+1 end,
}
function GameTooltip:SetItemByID(id) tips=tips+1;self:SetText(names[id]) end
INVTYPE_HEAD="头部"
F.openJournal("loot",F.encounters[3341])
local rows=F.ui.loot.rows
local first=rows[1]
first.scripts.OnEnter(first)
assert(reads==3 and tips==1 and GameTooltip.text=="客户端甲" and first.detail.text:find("头部") and first.detail.text:find("宝箱"))
F.locale="zhTW"
F.draw()
assert(reads==3 and requests==0 and tips==1 and not GameTooltip.text:find("客户端"))
assert(first.caption.text=="物品名称暂不可用" and first.tip:find("#41",1,true) and first.icon.tex.iconID==741)
assert(first.detail.text=="宝箱  ·  65" and first.tip:find("物品等级 65"))
assert(rows[2].caption.text=="乙繁" and rows[2].detail.text=="72")
assert(rows[3].caption.text=="物品名称暂不可用" and rows[3].detail.text=="60")
assert(not first.tip:find("Gear A") and not first.tip:find("头部"))
LOCALE="zhTW"
names={}
INVTYPE_HEAD="頭部"
F.draw()
assert(requests==3 and first.caption.text=="正在读取物品名称…")
assert(first.detail.text=="宝箱  ·  頭部  ·  65" and first.icon.tex.iconID==741)
assert(rows[2].caption.text=="乙繁" and rows[3].caption.text=="正在读取物品名称…")
names[41]="用戶端甲"
fire("ITEM_DATA_LOAD_RESULT",41,true)
advance(.1)
assert(first.caption.text=="用戶端甲" and tips==2 and GameTooltip.text=="用戶端甲")
assert(rows[3].caption.text=="正在读取物品名称…")
LOCALE="enGB"
first.scripts.OnEnter(first)
assert(not Subscriptions.ITEM_DATA_LOAD_RESULT and first.caption.text=="物品名称暂不可用" and tips==2)
F.locale="enUS"
names[41]="Client A"
F.draw()
assert(first.caption.text=="Client A" and rows[2].caption.text=="Gear B" and tips==3)

-- CASE Missing regional names have bounded item requests, timeout and hover recovery
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local names,sent,queries={},0,0
F.locale,LOCALE="ptBR","ptBR"
F.loot,F.items={[3341]={}},{}
for id=1,110 do
    F.loot[3341][id]=id
    F.items[id]={70000+id,3,"示例","English item","範例"}
end
C_Item={
    GetItemNameByID=function(id)
        if Combat or Restriction then Violations=Violations+1 end
        queries=queries+1
        return names[id]
    end,
    RequestLoadItemDataByID=function(id)
        if Combat or Restriction then Violations=Violations+1 end
        sent=sent+1
    end,
}
F.openJournal("loot",F.encounters[3341])
local ui=F.ui
local p=ui.loot
local b=p.rows[1]
assert(sent==20 and b.caption.text=="正在读取物品名称…" and b.tip:find("#1",1,true))
for i=1,50 do F.draw(); b.scripts.OnEnter(b);b.scripts.OnLeave(b) end
assert(sent==20 and queries==20)
fire("ITEM_DATA_LOAD_RESULT",1,false)
advance(.1)
assert(b.caption.text=="物品名称暂不可用" and not b.tip:find("English"))
advance(4)
assert(not Subscriptions.ITEM_DATA_LOAD_RESULT and p.rows[2].caption.text=="物品名称暂不可用")
advance(2)
assert(sent==20)
b.scripts.OnEnter(b)
assert(sent==21 and GameTooltip.text:find("正在读取") and b.caption.text=="正在读取物品名称…")
names[1]="Nome local"
fire("ITEM_DATA_LOAD_RESULT",1,true)
advance(.1)
assert(b.caption.text=="Nome local" and GameTooltip.text:find("Nome local"))
-- Fast paging may ask for two pages a second, however many it crosses.
for i=1,5 do click(p.next) end
assert(sent<=21+40 and sent>21 and not p.next.enabled and p.position.text=="6 / 6" and b.itemID==101)
local count,probes=sent,queries
for i=1,20 do click(p.prev);click(p.next) end
assert(sent==count and queries==probes)
advance(5)
Combat=true;fire("PLAYER_REGEN_DISABLED")
click(p.prev);b.scripts.OnEnter(b)
assert(sent==count and b.caption.text=="物品名称暂不可用" and b.itemID==81)
Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(sent==count+20 and b.caption.text=="正在读取物品名称…")
click(ui.nav.guide)
advance(10)
assert(sent==count+20 and not Subscriptions.ITEM_DATA_LOAD_RESULT and not p:IsVisible())

-- CASE Observe native cache readiness and defer replies received in combat
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local ready,queries,requests=false,0,0
F.loot,F.items={[3341]={55,56,57}},{}
C_Item={
    IsItemDataCachedByID=function(id)
        if id==56 then return SECRET end
        if id==57 then error("restricted") end
        return ready
    end,
    GetItemNameByID=function(id)
        queries=queries+1
        if not ready or Combat or id~=55 then Violations=Violations+1 end
        return "客户端名称"
    end,
    RequestLoadItemDataByID=function(id)
        if id~=55 then Violations=Violations+1 end
        requests=requests+1
    end
}
F.openJournal("loot",F.encounters[3341])
local rows=F.ui.loot.rows
assert(queries==0 and requests==1 and rows[1].caption.text=="正在读取物品名称…")
assert(rows[2].caption.text=="物品名称暂不可用" and rows[3].caption.text=="物品名称暂不可用")
Combat=true;fire("PLAYER_REGEN_DISABLED")
ready=true
fire("ITEM_DATA_LOAD_RESULT",55,true)
advance(.1)
assert(queries==0 and requests==1 and not Subscriptions.ITEM_DATA_LOAD_RESULT)
Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(queries==1 and rows[1].caption.text=="客户端名称")

-- CASE Unreadable cache probes stay blocked through immediate hover and repaging, then recover
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot,F.items={[3341]={}},{}
for id=51,71 do F.loot[3341][id-50]=id end
local allowed,reads,requests,inspections=false,0,0,0
C_Item={
    IsItemDataCachedByID=function(id)
        if id==51 or id==52 then
            reads=reads+1
            if not allowed then
                if id==51 then return SECRET end
                error("unavailable")
            end
        end
        return true
    end,
    GetItemNameByID=function(id) return "装备"..id end,
    RequestLoadItemDataByID=function() requests=requests+1 end,
}
function GameTooltip:SetItemByID(id)
    inspections=inspections+1
    if not allowed and id<53 then return false end
    self:SetText("属性 "..id)
end
F.openJournal("loot",F.encounters[3341])
local p=F.ui.loot
for i=1,5 do
    for _,b in ipairs({p.rows[1],p.rows[2]}) do
        b.scripts.OnEnter(b)
        assert(GameTooltip.text:find("#"..b.itemID))
        b.scripts.OnLeave(b)
    end
    click(p.next);click(p.prev)
end
assert(inspections==0 and requests==0 and reads==2)
local healthy=p.rows[3]
healthy.scripts.OnEnter(healthy)
assert(inspections==1 and GameTooltip.text=="属性 53")
healthy.scripts.OnLeave(healthy)
allowed=true
advance(.5)
local b=p.rows[1]
b.scripts.OnEnter(b)
assert(inspections==2 and requests==0 and reads==4 and GameTooltip.text=="属性 51")
assert(p.rows[2].caption.text=="装备52")

-- CASE Loot filters reset the page and a new boss leaves no old rows
setup()
F.showDemo()
F.openJournal("loot",F.encounters[1084])
local ui=F.ui
local p=ui.loot
assert(p.total==24 and p.filter.shown and p.filter.items[1].bg.shown and p.next.enabled and not p.prev.enabled)
assert(p.position.shown and p.position.text=="1 / 2" and p.rows[20].shown and not p.rows[21])
click(p.next)
assert(p.page==1 and p.rows[4].shown and not p.rows[5].shown and p.position.text=="2 / 2" and not p.next.enabled and p.prev.enabled)
click(p.filter.items[2])
assert(p.page==0 and p.total==20 and p.mode=="gear" and p.filter.items[2].bg.shown and p.rows[20].shown)
assert(not p.next.shown and not p.prev.shown and not p.position.shown)
click(p.filter.items[3])
assert(p.page==0 and p.total==4 and p.mode=="other" and p.filter.items[3].bg.shown and not p.next.shown and not p.rows[5].shown)
click(p.filter.items[1])
assert(p.page==0 and p.total==24 and p.next.enabled and not p.mode and p.filter.items[1].bg.shown)
-- Three pieces of gear and forty recipes, which take one row together.
F.openJournal("loot",F.encounters[598])
assert(p.total==4 and p.page==0 and not p.mode and not p.next.shown and p.rows[4].shown and not p.rows[5].shown)
click(p.filter.items[3])
click(p.next)
assert(p.page==1 and p.total==40 and p.position.text=="2 / 2" and p.rows[20].shown and not p.next.enabled)
click(p.filter.items[2])
assert(p.page==0 and p.total==3 and not p.next.shown and not p.rows[4].shown)
click(p.filter.items[3])
click(p.next)
F.openJournal("loot",F.encounters[3349])
assert(p.total==23 and p.page==0 and not p.mode and p.filter.items[1].bg.shown and ui.book.boss.encounter==3349)
-- The boss list names the bosses and counts nothing, neither beside the loot nor beside the guide.
local function names()
    local rows,named={},0
    for _,row in ipairs(ui.journal.rows) do rows[row]=true end
    for _,region in ipairs(UIObjects) do
        if region.kind=="text" and rows[region.parent] and region:IsVisible() and region:GetText()~="" then
            named=named+1
            assert(region==region.parent.caption and region.text==region.parent.boss.name)
        end
    end
    return named
end
assert(names()==math.min(#ui.journal.rows,#F.encounters[3349].zone.shelf))
F.loot[3311]={} -- Synthetic empty table to check that changing bosses clears prior rows.
F.openJournal("loot",F.encounters[3311])
assert(p.total==0 and p.empty.shown and not p.filter.shown and not p.next.shown and not p.prev.shown and not p.position.shown)
for _,row in ipairs(p.rows) do assert(not row.shown and not row.itemID and not row.fold and not row.tip) end
click(ui.nav.guide)
assert(names()==math.min(#ui.journal.rows,#F.encounters[3311].zone.guide))

-- CASE A loot row shows its own chance, the one all gear shares or nothing, with an estimate label in the footer
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local list,origin=F.loot[3349],F.lootSource[3349]
assert(#list==23 and origin[list[1]]=="token" and origin[list[2]]=="token" and origin[list[4]]=="mount" and not origin[list[5]] and origin[list[23]]=="quest")
F.odds[3349]={gear=14.4,[list[1]]=33.3,[list[5]]=.36,[list[6]]=false,[list[7]]=100,[list[23]]=2.5}
F.openJournal("loot",F.encounters[3349])
local ui=F.ui
local p=ui.loot
local function rates(from,...)
    for i,want in ipairs({...}) do
        local row=p.rows[from+i-1]
        assert(row.shown and row.rate.text==want,(from+i-1)..": "..row.rate.text)
    end
end
-- Tokens and mounts never borrow the figure of the gear. False means that this very item has none.
rates(1,"33%","","","","0.4%","","100%","14%","14%")
click(p.next)
rates(1,"14%","14%","3%")
assert(p.rows[3].itemID==list[23] and not p.rows[4].shown)
-- What is not known stays blank. Nothing is left over from the figures before.
F.odds[3349]={gear=14.5}
F.draw()
rates(1,"15%","15%","")
click(p.prev)
rates(1,"","","","","15%","15%","15%")
-- One decimal below one percent, and never "1.0%".
F.odds[3349]={[list[1]]=.94,[list[2]]=.95,[list[4]]=99.6}
F.draw()
rates(1,"0.9%","1%","","99.6%")
F.odds[3349]={}
F.draw()
for _,row in ipairs(p.rows) do assert(row.rate.text=="") end
F.odds[3349]=nil
F.draw()
for _,row in ipairs(p.rows) do assert(row.shown and row.rate.text=="") end
-- Another boss brings its own figures or none.
F.odds[3341],F.odds[3337]={gear=8},nil
F.openJournal("loot",F.encounters[3341]);rates(1,"8%")
F.openJournal("loot",F.encounters[3337]);rates(1,"")
-- Names, kinds, item levels, chances and the page number. The estimate method stays in the footer.
F.odds[3349]={gear=14.4,[list[1]]=33.3}
for _,id in ipairs({3349,598}) do
    F.openJournal("loot",F.encounters[id])
    assert(p.method:GetText():find("估算",1,true))
    local known={[p.title]=F.encounters[id].name,[p.position]="1 / 2",[p.method]=p.method:GetText()}
    for i,label in ipairs({"全部","装备","其他"}) do known[p.filter.items[i].caption]=label end
    for _,row in ipairs(p.rows) do
        if row.shown and not row.fold then
            local item=F.items[row.itemID]
            local tag=F.lootSource[id][row.itemID]=="token" and "兑换凭证" or F.lootSource[id][row.itemID]=="quest" and "任务物品" or F.lootSource[id][row.itemID]=="mount" and "坐骑" or ""
            known[row.caption],known[row.detail]=item[3] or "物品名称暂不可用",(item[8] or 0)>0 and tostring(item[8]) or tag
            known[row.rate]=row.rate.text:match("^%d+%%$") or ""
            assert(not row.tip:find("%",1,true) and not row.tip:find("\n"))
        elseif row.fold then known[row.caption],known[row.rate]="共享配方 40 种",row.rate.text:match("^%d+%%$") or "" end
    end
    for _,region in ipairs(UIObjects) do
        local up=region.parent
        while up and up~=p do up=up.parent end
        if up and region.kind=="text" and region:IsVisible() and region:GetText()~="" then assert(region.text==known[region],region.text) end
    end
end

-- CASE What no boss drops stands behind the bosses of the loot page, with the creature it comes from
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.zoneLoot["229"]={
    {kind="rare",npc=9217,name="尖石首席法师",en="Spirestone Lord Magus",items={13282,13283},recipes={601,602,603,604,605,606}},
    {kind="elite",npc=1,en="Nameless Guard",items={13284},recipes={601}},
    {kind="elite",npc=2,name="暗影军马",en="Shadow Charger",items={},recipes={601,602}},
    {kind="trash",items={16673}},
    {kind="unconfirmed",items={16680}},
}
local zone=F.zones["229"]
local entry=zone.shelf[#zone.shelf]
-- The list was made when the addon loaded, so the scenario fills the entry itself.
entry.stock,entry.from,entry.origin={},{},{}
for _,field in ipairs({"items","recipes"}) do
    for _,row in ipairs(F.zoneLoot["229"]) do
        for _,id in ipairs(row[field] or {}) do
            if not entry.from[id] then entry.stock[#entry.stock+1],entry.from[id]=id,{} end
            table.insert(entry.from[id],row)
            F.items[id]=F.items[id] or {132594,3,"物品"..id,"Item "..id,nil,nil,nil,field=="items" and 58 or 0}
            if field=="recipes" then entry.origin[id]="recipe" end
        end
    end
end
assert(#zone.shelf==#zone.guide+1 and not entry.guide and entry.zone==zone)
F.openJournal("loot",zone.guide[1])
local ui=F.ui
local j,p=ui.journal,ui.loot
for _=1,#zone.shelf do
    if ui.book.offset+#j.rows>=#zone.shelf then break end
    wheel(j.rows[1],-1)
end
local last=j.rows[#zone.shelf-ui.book.offset]
assert(last.shown and last.caption.text=="小怪、稀有与宝箱" and last.boss==entry)
click(last)
assert(ui.book.boss==entry and last.chosen.shown and p.title.text=="小怪、稀有与宝箱" and p.total==6)
-- The creature with a verified name, the kind without one, and never a chance.
for i,want in ipairs({"尖石首席法师","尖石首席法师","精英怪","小怪","首领待确认"}) do
    local row=p.rows[i]
    assert(row.shown and row.detail.text:sub(1,#want)==want and row.rate.text=="",i..": "..row.detail.text)
end
assert(p.rows[1].tip:find("稀有怪",1,true) and p.rows[1].tip:find("尖石首席法师",1,true))
-- The recipes they share with the bosses fold into one row. Each names whoever has it.
assert(p.rows[6].fold and p.rows[6].caption.text=="共享配方 6 种" and p.rows[6].rate.text=="")
click(p.rows[6])
assert(p.total==6 and p.rows[1].detail.text=="尖石首席法师、精英怪、暗影军马" and p.rows[2].detail.text=="尖石首席法师、暗影军马" and p.rows[3].detail.text=="尖石首席法师")
assert(p.rows[3].tip:find("   ·   稀有怪   ·   尖石首席法师",1,true) and not p.rows[2].tip:find("稀有",1,true))
click(p.filter.items[1])
-- Its creatures and its items are found, also by the English name.
local box=j.search.search
for _,text in ipairs({"首席法师","spirestone lord magus","nameless"}) do
    F.openJournal("loot",zone.guide[1])
    box:SetText(text)
    assert(#ui.book.matches==1 and ui.book.boss==entry,text)
end
-- A creature's name marks what it drops, and opens the recipes if it has nothing else.
box:SetText("首席法师")
assert(p.rows[1].found.shown and p.rows[2].found.shown and not p.rows[3].found.shown and not p.mode)
box:SetText("shadow charger")
assert(p.mode=="other" and p.rows[1].found.shown and p.rows[2].found.shown and not p.rows[3].found.shown)
box:SetText("#13284")
local found=false
for _,match in ipairs(ui.book.matches) do found=found or match==entry end
assert(found)
-- The guide knows bosses only, and leads from this entry to the first of them.
box:SetText("")
F.openJournal("loot",entry)
assert(ui.book.boss==entry)
F.browse("guide")
assert(ui.view=="guide" and ui.book.boss==zone.guide[1] and ui.book.total==#zone.guide)
for _,b in ipairs(j.rows) do assert(not b.shown or not b.boss.stock) end
box:SetText("nameless")
assert(#ui.book.matches==0)
box:SetText("")
-- An instance without such loot has no entry.
local plain
for _,other in ipairs(F.guideZones) do if not F.zoneLoot[other.key] then plain=other end end
F.openJournal("loot",plain.guide[1])
assert(plain.shelf==plain.guide and ui.book.total==#plain.guide)

-- CASE A search names the instance of every trash entry
setup()
F.openJournal("loot",F.encounters[3341])
local j,book=F.ui.journal,F.ui.book
local box=j.search.search
box:SetText("小怪、稀有与宝箱")
local seen,rows={},0
for _,zone in ipairs(F.guideZones) do if zone.shelf~=zone.guide then rows=rows+1 end end
assert(#book.matches==rows and rows>16)
for _,b in ipairs(j.rows) do
    assert(b.shown and b.boss.stock and b.caption.text==b.boss.zone.name and not seen[b.caption.text])
    assert(b.tip==b.boss.name.."\n"..b.boss.zone.name)
    seen[b.caption.text]=true
end
box:SetText("")
for _,b in ipairs(j.rows) do assert(not b.shown or b.caption.text==b.boss.name) end

-- CASE An item search keeps the open boss in view, unless that would hide a boss found by name
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
-- Thirty bosses share an item. The open one is the last of them. One of its other items has the name of the first.
local bosses={}
for _,zone in ipairs(F.guideZones) do for _,boss in ipairs(zone.guide) do bosses[#bosses+1]=boss end end
F.items={[9001]={70000,3,"月光护腕","Moonlit Bracers",nil,nil,nil,40},[9002]={70001,3,bosses[1].name.."之戒","Ring",nil,nil,nil,40}}
F.loot={}
for i=1,30 do F.loot[bosses[i].encounter]={9001,i>10 and 9002 or nil} end
local open=bosses[30]
F.openJournal("loot",open)
local j,book=F.ui.journal,F.ui.book
local box=j.search.search
local function inView() for _,b in ipairs(j.rows) do if b.shown and b.boss==open then return b.chosen.shown end end return false end
box:SetText("月光护腕")
assert(#book.matches==30 and book.boss==open and inView())
-- The open boss drops a ring of that name, but whoever types the name of a boss looks for the boss.
box:SetText(bosses[1].name)
assert(#book.matches==21 and book.boss==open and j.rows[1].boss==bosses[1] and book.offset==0 and not inView())
-- Without the search the whole instance is back, with the open boss in view.
box:SetText("")
assert(inView())

-- CASE Closing the sample puts the refresh button beside the list button, wherever the two headers end
setup()
F.showDemo()
local p=F.ui.report
assert(F.ui.state.shown and not p.reload.shown)
Zone,InstanceID="raid",2981
session(1,"月蚀女祭司",100,5)
F.leaveDemo();F.refresh(true);F.open("report")
assert(not F.ui.state.shown and p.reload.shown and not p.count.shown)
assert(p.reload.x==p.single and p.reload.x+26==p.all.x)
session(2,"月蚀女祭司",90,5)
F.refresh(true)
assert(p.count.shown and p.reload.x==p.paged)

-- CASE English mechanic rows cut no tag, and those without room for all have them in the tooltip
setup()
F.openGuide("",true)
local ui,K=F.ui,F.kit
local cut,whole=0,0
for _,zone in ipairs(F.guideZones) do
    for _,boss in ipairs(zone.guide) do
        if boss.mechanics then
            F.openGuide(tostring(boss.encounter))
            for _,b in ipairs(ui.tactics.mechs) do
                if b.shown then
                    -- After the name and the id of the spell. The answer follows as before.
                    local id,all=tonumber(b.tip:match("#(%d+)")),nil
                    for _,m in ipairs(boss.mechanics) do if m.spell==id then all=table.concat(m.labels," · ") end end
                    assert(K.measure(b.tags.text,12)<=b.tags.w and all:sub(1,#b.tags.text)==b.tags.text)
                    local head=b.name.text.."   #"..id
                    if b.tags.text~=all then cut,head=cut+1,head.."\n"..all
                    else whole=whole+1 end
                    assert(b.tip==head or b.tip:sub(1,#head+2)==head.."\n\n",b.tip)
                end
            end
        end
    end
end
assert(cut>0 and whole>0)

-- CASE The list of dungeons carries the mark of the open instance, like the raids beside it
setup()
F.openJournal("loot",F.encounters[3341])
local j=F.ui.journal
local function edge(b) local e=b.rim.vertex;return string.format("%.2f %.2f %.2f",e[1],e[2],e[3]) end
local on,off
for _,b in ipairs(j.raids) do if b.zone.key=="2981" then on=edge(b) else off=edge(b) end end
assert(on~=off and edge(j.zones)==off)
F.openJournal("loot",F.zones["329"].guide[1])
assert(edge(j.zones)==on)
for _,b in ipairs(j.raids) do assert(edge(b)==off) end
F.openJournal("guide",F.encounters[1084])
assert(edge(j.zones)==off)

-- CASE Rows without a chance use the whole width, and the row of recipes shows that it opens
setup()
F.openJournal("loot",F.encounters[3349])
local ui=F.ui
local p=ui.loot
local row=p.rows[1]
assert(row.rate.text=="" and row.caption.w==246 and row.detail.w==246 and not row.arrow.shown)
local zone=F.zones["229"]
F.openJournal("loot",zone.shelf[#zone.shelf])
assert(ui.book.boss.stock and row.caption.w==246 and row.detail.w==246 and row.detail.x+row.detail.w<=row.w and row.rate.text=="")
F.openJournal("loot",F.encounters[1084])
assert(row.rate.text=="80%" and row.caption.w>190 and row.caption.x+row.caption.w<row.rate.x and row.rate.x+row.rate.w<=row.w)
assert(row.detail.x+row.detail.w<=row.track.x)
-- In this list the colour of a name means quality. The recipes together have none.
F.loot[3349],F.lootSource[3349]={},{}
for id=901,906 do F.items[id]={70000+id,4,"图样"..id,"Pattern "..id};F.loot[3349][#F.loot[3349]+1]=id;F.lootSource[3349][id]="recipe" end
F.items[900]={70000,4,"护甲","Armor",nil,nil,nil,72};table.insert(F.loot[3349],1,900)
F.openJournal("loot",F.encounters[3341]);F.openJournal("loot",F.encounters[3349])
local fold=p.rows[2]
local function same(a,b) return a[1]==b[1] and a[2]==b[2] and a[3]==b[3] end
assert(fold.fold and fold.arrow.shown and same(fold.caption.color,p.title.color) and not same(fold.caption.color,row.caption.color))
assert(fold.arrow.x>=fold.caption.x+F.kit.measure(fold.caption.text,13) and fold.arrow.x+fold.arrow.w<=fold.rate.x)
click(fold)
for _,b in ipairs(p.rows) do assert(not b.shown or not b.arrow.shown) end

-- CASE While searching, the trash entries carry the name of their instance, since they all share their own
setup()
SlashCmdList.FOREVERLENS("loot")
local ui=F.ui
local j,p,book=ui.journal,ui.loot,ui.book
local box=j.search.search
-- A belt that the trash of several dungeons drops.
box:SetText(F.items[16685][3])
local seen={}
for i,match in ipairs(book.matches) do
    local row=j.rows[i]
    assert(row.boss==match and match.stock and row.caption.text==match.zone.name and not seen[match.zone.name])
    assert(row.tip==match.name.."\n"..match.zone.name)
    click(row)
    assert(book.boss==match and p.title.text=="小怪、稀有与宝箱" and j.name.text==match.zone.name)
    seen[match.zone.name]=true
end
assert(#book.matches>1)
-- A boss keeps its name, and so does the entry in the plain list of its instance.
box:SetText("瑞文戴尔")
assert(book.boss.encounter==484 and j.rows[1].caption.text==book.boss.name)
box:SetText("")
F.openJournal("loot",F.zones["209"].shelf[#F.zones["209"].shelf])
for i,boss in ipairs(F.zones["209"].shelf) do assert(j.rows[i].boss==boss and j.rows[i].caption.text==boss.name) end

-- CASE The name of a boss opens the first page of its loot, the name of an item the page that holds it
setup()
SlashCmdList.FOREVERLENS("loot")
local ui=F.ui
local p,book=ui.loot,ui.book
local box=ui.journal.search.search
local onyxia,bag=F.encounters[1084],F.items[17966][3]
local function marked()
    for _,row in ipairs(p.rows) do if row.shown and row.found.shown then return row.itemID end end
end
-- The bag on her second page carries her name.
assert(bag:find(onyxia.name,1,true))
box:SetText(onyxia.name)
assert(book.boss==onyxia and p.position.text=="1 / 2" and not marked())
click(p.next)
assert(marked())
box:SetText(bag)
assert(book.boss==onyxia and p.position.text=="2 / 2" and marked()==17966)
box:SetText("Onyxia")
assert(book.boss==onyxia and p.position.text=="1 / 2")
SlashCmdList.FOREVERLENS("loot #17966")
assert(book.boss==onyxia and p.position.text=="2 / 2" and marked()==17966)

-- CASE The English name of an instance finds its bosses on a client in another language
setup()
for _,view in ipairs({"loot","guide"}) do
    SlashCmdList.FOREVERLENS(view)
    local ui=F.ui
    local box,book=ui.journal.search.search,ui.book
    for _,zone in ipairs(F.guideZones) do
        assert(zone.en~=zone.name)
        box:SetText(zone.en)
        local listed={}
        for _,boss in ipairs(book.matches) do listed[boss]=true end
        for _,boss in ipairs(view=="loot" and zone.shelf or zone.guide) do assert(listed[boss],zone.en) end
    end
    box:SetText("strathOLME")
    assert(book.zone.name=="斯坦索姆" and book.matches[1]==book.zone.guide[1])
    box:SetText("")
end

-- CASE Six shared recipes fold into one last row that opens their filter, five do not and blueprints stay outside
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.items,F.loot,F.lootSource={},{},{}
-- Mixed on purpose: recipes 601 to 606, a blueprint, a book and two pieces of gear.
local order={601,701,602,801,603,604,802,605,702,606}
for _,id in ipairs(order) do F.items[id]={id,4,"物品"..id,"Item "..id,"物品"..id,nil,nil,id>700 and id<800 and 60 or 0,1} end
F.loot[3341]=order
F.lootSource[3341]={[801]="blueprint",[802]="book"}
for id=601,606 do F.lootSource[3341][id]="recipe" end
F.odds[3341]={gear=20,recipe=12,pattern=2,[601]=3}
F.openJournal("loot",F.encounters[3341])
local ui=F.ui
local p=ui.loot
local function listed(...)
    local want={...}
    for i,row in ipairs(p.rows) do assert(row.shown==(want[i]~=nil) and (row.fold and "fold" or row.itemID)==want[i],i) end
    assert(p.total==#want)
end
listed(701,801,802,702,"fold")
local fold=p.rows[5]
assert(fold.caption.text=="共享配方 6 种" and fold.rate.text=="12%" and fold.detail.text=="" and fold.icon.tex.iconID==601)
-- It is no item: no tooltip, no request and nothing to put into the chat.
fold.scripts.OnEnter(fold)
assert(fold.hover.shown and not fold.tip and not fold.inspect and not GameTooltip:IsOwned(fold))
fold.scripts.OnLeave(fold)
function GetItemInfo(id) return "物品"..id,"|Hitem:"..id..":0|h[物品]|h" end
function IsShiftKeyDown() return true end
click(p.filter.items[2])
listed(701,702)
click(p.filter.items[1])
click(fold)
assert(p.mode=="other" and p.page==0 and p.filter.items[3].bg.shown and #Linked==0)
listed(601,602,801,603,604,802,605,606)
-- Each has an equal part of the figure for all of them, unless its own is known.
assert(p.rows[1].rate.text=="3%" and p.rows[2].rate.text=="2%" and p.rows[1].detail.text=="配方")
assert(p.rows[3].rate.text=="" and p.rows[3].detail.text=="图纸")
click(p.rows[1])
assert(#Linked==1 and Linked[1]:find("|Hitem:601:",1,true) and p.mode=="other")
click(p.filter.items[1])
listed(701,801,802,702,"fold")
F.odds[3341]={gear=20}
F.draw()
assert(fold.rate.text=="" and p.rows[1].rate.text=="20%")
-- The fold works in combat too. It reads nothing.
Combat=true;fire("PLAYER_REGEN_DISABLED")
local calls=ApiCalls
click(fold)
listed(601,602,801,603,604,802,605,606)
Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(ApiCalls==calls)
-- Five recipes are few enough to read. They stay where the catalogue lists them.
F.loot[3341]={601,701,602,801,603,604,802,605,702}
F.draw()
listed(601,701,602,801,603,604,802,605,702)
assert(not p.mode and p.rows[1].caption.text=="物品601" and p.rows[5].caption.text=="物品603")
for _,row in ipairs(p.rows) do assert(not row.fold) end
click(p.filter.items[3])
listed(601,602,801,603,604,802,605)

-- CASE Generated loot preserves catalog order for every boss and shows gaps explicitly
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local calls=ApiCalls
local ui=F.ui
local total,gaps,folds=0,0,0
for _,zone in ipairs(F.guideZones) do
    for _,boss in ipairs(zone.guide) do
        F.openJournal("loot",boss)
        local p=ui.loot
        local list,origin=F.loot[boss.encounter] or {},F.lootSource[boss.encounter] or {}
        assert(ui.book.boss==boss and p.empty.shown==(#list==0) and p.title.text==boss.name)
        if #list==0 then gaps=gaps+1 end
        -- Walk every page and compare it with the items expected there, in catalogue order.
        local function walk(want,fold)
            assert(p.page==0 and p.total==#want+(fold and 1 or 0))
            local seen=0
            repeat
                for _,row in ipairs(p.rows) do
                    if row.shown and row.fold then
                        assert(fold and seen==#want and not row.itemID and row.caption.text=="共享配方 "..fold.." 种")
                        fold=nil
                    elseif row.shown then
                        seen=seen+1
                        local id=want[seen]
                        local item=assert(F.items[id])
                        assert(row.itemID==id and row.tip:find("#"..id,1,true))
                        assert(row.caption.text==(F.text(item[3]) or "物品名称暂不可用"))
                        assert(row.icon.tex.iconID and row.icon.tex.iconID>0)
                    end
                end
                if not p.next.shown or not p.next.enabled then break end
                click(p.next)
            until false
            assert(seen==#want and not fold)
        end
        local recipes,rest,other={},{},{}
        for _,id in ipairs(list) do
            local group=origin[id]=="recipe" and recipes or rest
            group[#group+1]=id
            if origin[id]~="token" and (origin[id]=="recipe" or origin[id]=="blueprint" or (F.items[id][8] or 0)==0) then other[#other+1]=id end
        end
        -- One boss drops no gear. Without a filter there is nothing to fold the recipes into.
        if #recipes<6 or #other==#list then walk(list)
        else
            -- The long list of recipes takes one row. The filter behind it still lists each of them.
            folds=folds+1
            walk(rest,#recipes)
            click(p.filter.items[3])
            walk(other)
        end
        total=total+#list
    end
end
assert(total>1500 and gaps<267 and folds>50 and not F.current and ApiCalls==calls and #LogWrites==0)

-- CASE The dangerous trash of a raid has a page behind its bosses, with the answer to each creature
setup()
F.openGuide("3491")
local ui,zone=F.ui,F.zones["3052"]
local j,book=ui.journal,ui.book
for _=1,#zone.pages do wheel(j.rows[1],-1) end
local last=j.rows[#zone.pages-book.offset]
assert(#zone.pages==#zone.guide+1 and last.shown and last.caption.text=="危险小怪")
click(last)
local p=ui.trash
assert(p.shown and not ui.tactics.shown and last.chosen.shown and p.title.text=="危险小怪" and p.code.text=="更新于 "..zone.trash.checked)
-- Every creature is reached, in order, and no text leaves its box or the page.
local seen,at=0,-1
repeat
    at=p.offset
    for i,row in ipairs(p.rows) do
        if row.shown then
            local m=zone.trash[p.offset+i]
            assert(row.name.text==m.name and row.what.text==m.what and row.how.text==m.how)
            assert(row.y+row.h<=440 and row.how.y+row.how.h<=row.h and row.what.y+row.what.h<=row.how.y)
            seen=math.max(seen,p.offset+i)
        end
    end
    wheel(p,-1)
until p.offset==at
assert(seen==#zone.trash and #zone.trash>=3 and #zone.trash<=7)
-- The loot page keeps its own entry with its own name, and each leads to the other.
click(ui.nav.loot)
assert(ui.view=="loot" and ui.loot.shown and not p.shown and book.boss.stock and ui.loot.title.text=="小怪、稀有与宝箱")
click(ui.nav.guide)
assert(p.shown and not ui.loot.shown and book.boss.trash)
-- Onyxia's Lair has nothing to loot on the way. There the loot page opens with her.
F.browse("guide",nil,F.zones["249"])
click(j.rows[2])
assert(p.shown and book.boss.trash==F.zones["249"].trash and p.rows[1].name.text=="奥妮克希亚守卫" and not p.rows[2].shown)
click(ui.nav.loot)
assert(ui.loot.shown and book.boss.encounter==1084 and not p.shown)
-- A creature is found by its name, in the guide and not among the drops.
click(ui.nav.guide)
local box=j.search.search
box:SetText("巨熊怪")
assert(#book.matches==1 and book.boss.trash==zone.trash and j.rows[1].caption.text==zone.name and p.shown)
box:SetText("")

-- CASE A death to dangerous trash is answered by its instance, also inside a boss fight
setup()
local warder,ursa=F.zones["249"].advice[20203],F.zones["3052"].advice[1299778]
assert(warder and ursa and F.advice({map=249},20203)==warder and F.advice({map=3052},1299778)==ursa)
assert(F.advice({encounter=1084,map=249},20203)==warder)
-- The same Cleave belongs to other creatures elsewhere, and the card of a boss comes first.
assert(not F.advice({map=2981},20203) and not F.advice({encounter=3341,map=2981},1299778))
assert(F.advice({encounter=1084},1298428)==F.encounters[1084].advice[1298428])
-- A plain hit has no spell of its own. The creature that dealt it tells, under each of its numbers.
local function struck(npc,map,encounter)
    local e={hit=true,fatal=true,melee=true,amount=900,hp=900,delta=0,from="Creature-0-1-"..map.."-1-"..npc.."-0000000001"}
    return F.lesson({map=map,encounter=encounter},{lastHit=e,entries={e},top=1000})
end
assert(struck(267535,3052)==ursa and struck(12129,249)==warder and struck(12129,249,1084)==warder)
-- So does the conclusion of a wipe that such hits decided.
local swing={hit=true,melee=true,name="近战攻击",from="Creature-0-1-249-1-12129-0000000001"}
local fell={encounter=1084,map=249,result="wipe",stats={Deaths={rows={},known=true}},
    review={deaths=3,before=0,group={{time=30},{time=31},{time=32}},common=swing,count=3}}
assert(F.verdict(fell).cause=="3 人死于 近战攻击" and F.verdict(fell).advice==warder)
swing.from="Creature-0-1-249-1-10184-0000000001"
assert(not F.verdict(fell).advice)
local brute=struck(266598,3052)
assert(brute and brute==struck(274258,3052) and brute==F.zones["3052"].advice[1300625])
-- Everybody else's plain hits, and those of the same number in another raid, leave the facts.
for _,case in ipairs({{267967,3052},{267535,2981},{12129,3052}}) do
    local text,own=struck(case[1],case[2])
    assert(text=="最后一击 900，占生命上限的 90%。" and own,tostring(text))
end

-- CASE How one gets to a fight stands behind its setup
setup()
F.openGuide("3488")
local p,boss=F.ui.tactics,F.encounters[3488]
click(p.roles.items[5])
local text=p.lines[5].body.text
assert(#boss.start==2 and text==boss.prep.."\n"..boss.start[1].."\n"..boss.start[2])
assert(text:find("复活术",1,true) and boss.start[2]:find("^可选"))
-- Its page makes room for it. The pages of the roles keep theirs for the mechanics.
local long=p.card.h
click(p.roles.items[1])
assert(p.card.h<long)
click(p.roles.items[5])
-- The line for the chat begins with the setup and has no stray space between its sentences.
assert(p.brief:find("开打前 · 常规",1,true) and not p.brief:find("。 ",1,true) and #p.brief<=255)
F.openGuide("3487")
assert(p.lines[5].body.text:find("守望者胸针",1,true) and p.lines[5].body.text:find("精致的花丝饰物",1,true))

-- CASE English guide aliases in combat do not trigger meter or aura reads
setup()
F.open()
local u=F.ui
local before=ApiCalls
Combat,Restriction=true,true
click(u.nav.guide)
local j,p,book=u.journal,u.tactics,u.book
assert(u.view=="guide" and book.zone==F.raids[1] and j.rows[1].chosen.shown and not u.report.shown)
click(j.zones)
for _,item in ipairs(u.zones.items) do
    if item.zone==F.zones["249"] then click(item) break end
end
assert(not u.menu and book.boss.encounter==1084 and j.name.text==F.zones["249"].name)
local scene=j.scene.tex
assert(j.sub.text=="Raid  ·  Bosses: 1" and scene.shown and scene.iconID==F.zones["249"].texture)
-- The boss, and what stands on the way to her.
assert(j.rows[2].caption.text=="Dangerous trash" and not j.rows[3].shown)
assert(scene.uv[1]>=0 and scene.uv[2]<=1 and scene.uv[3]>=0 and scene.uv[4]<=1 and scene.uv[2]>scene.uv[1] and scene.uv[4]>scene.uv[3])
SlashCmdList.FOREVERLENS("guide the baron")
assert(book.boss.encounter==3355 and p.lines[1].body.text:find("Baron") and j.sub.text:find("Dungeon"))
click(u.nav.report)
local first=F.sections.Start.frame
assert(u.view=="report" and first.shown and first.caption.text=="In combat" and first.note.text:find("update right after") and ApiCalls==before)
click(first.guide)
assert(u.view=="guide" and book.boss.encounter==3355 and ApiCalls==before)
Combat,Restriction=false,false
F.showDemo()
local snap=F.current
click(u.nav.guide)
assert(book.boss.encounter==3341 and u.view=="guide")
click(u.nav.loot)
assert(u.view=="loot" and book.boss.encounter==3341 and u.loot.title.text=="Priestess of the Eclipse")
click(u.nav.report)
assert(u.report.shown and F.current==snap and F.demo and F.sections.Overview.frame.shown)

-- CASE Guide alerts lead on raid bosses, one role line follows the chosen role and the choice persists
setup()
local ui,cmd=F.ui,SlashCmdList.FOREVERLENS
local reads=ApiCalls
cmd("攻略 月蚀女祭司")
local j,p,book=ui.journal,ui.tactics,ui.book
local function alertRows()
    local boss=book.boss
    local list=boss.alerts
    assert(#list>=2 and #list<=4 and p.alertsTitle.shown and p.alertsTitle.text=="特别注意")
    assert(p.title.y+p.title.h<=p.code.y and p.code.y+p.code.h<=p.alertsTitle.y and p.code.text=="更新于 "..(boss.checked or F.guideDate))
    local y=p.alertsTitle.y+p.alertsTitle.h
    for i,line in ipairs(p.alerts) do
        local used=i<=#list
        assert(line.body.shown==used and line.badge.shown==used)
        if used then
            assert(line.body.text==list[i] and line.body.wrap and line.body.y>=y and line.badge.x+line.badge.w<line.body.x)
            assert(line.badge.y>=y and line.badge.y+line.badge.h<=line.body.y+line.body.h)
            y=line.body.y+line.body.h
        end
    end
    -- One role at a time under the alerts. The choice sits on the card it changes.
    assert(p.roles.shown and p.roles.y>=y and p.roles.x==p.card.x and p.roles.y+p.roles.h==p.card.y+1)
    assert(p.roles.x+p.roles.width<=p.card.x+p.card.w and p.card.x+p.card.w<=p.w)
    local shown=0
    for i=1,3 do
        local row=p.lines[i]
        assert(not row.role.shown and row.body.shown==(i==ui.role) and p.roles.items[i].bg.shown==(i==ui.role))
        if row.body.shown then shown=shown+1; assert(row.body.text==boss.guide[i] and row.body.y+row.body.h<p.card.h) end
    end
    assert(shown==1)
end
local function roleRows()
    local boss=book.boss
    assert(not boss.alerts and not p.roles.shown and not p.alertsTitle.shown and p.card.y>=p.code.y+p.code.h)
    local names={"坦克","输出","治疗"}
    for i=1,3 do
        local row=p.lines[i]
        assert(row.body.shown and row.role.shown and row.role.text==names[i] and row.body.text==boss.guide[i])
        assert(row.role.x+row.role.w<row.body.x and (i==1 or row.body.y>=p.lines[i-1].body.y+p.lines[i-1].body.h))
    end
    for _,line in ipairs(p.alerts) do assert(not line.body.shown and not line.badge.shown) end
    assert(not p.mechTitle.shown and not p.mechRange.shown and not p.mechs[1].shown)
end
assert(ui.view=="guide" and book.boss.encounter==3341 and #book.boss.alerts==4 and ui.role==2)
alertRows()
assert(p.alerts[1].body.text:find("月光印记") and p.title.text=="月蚀女祭司" and p.face.tex.iconID==F.art.."RaidFaces")
local objects=#UIObjects
local four=book.boss.alerts
book.boss.alerts={four[1],four[2]}
F.draw()
alertRows()
assert(not p.alerts[3].body.shown and not p.alerts[4].badge.shown and p.alerts[2].body.text==four[2])
book.boss.alerts=four
F.draw()
alertRows()
click(p.roles.items[3])
assert(ui.role==3 and p.lines[3].body.text==book.boss.guide[3])
alertRows()
click(j.rows[2])
assert(book.boss.encounter~=3341 and book.boss.alerts and ui.role==3)
alertRows()
cmd("guide #3311")
assert(book.boss.encounter==3311 and not book.boss.alerts)
roleRows()
cmd("guide 3341")
assert(ui.role==3)
alertRows()
for _,row in ipairs(j.rows) do
    if row.shown then click(row); alertRows() end
end
cmd("guide 1084")
assert(book.boss.encounter==1084 and book.zone==F.zones["249"])
alertRows()
click(p.roles.items[1])
assert(#UIObjects==objects)
cmd("theme")
assert(F.db.light and p.alerts[1].body.color[1]<.3)
alertRows()
cmd("theme")
click(ui.nav.report)
assert(ui.view=="report" and not j.shown)
objects=#UIObjects
click(ui.nav.guide)
assert(ui.view=="guide" and book.boss.encounter==1084 and ui.role==1)
alertRows()
assert(#UIObjects==objects and ApiCalls==reads and not F.current and #F.history==0)
local function chars(text) return select(2,text:gsub("[^\128-\191]","")) end
for _,zone in ipairs(F.raids) do
    assert(#zone.bosses>0)
    for _,boss in ipairs(zone.bosses) do
        assert(boss.guide and #boss.alerts>=2 and #boss.alerts<=#p.alerts)
        for _,text in ipairs(boss.alerts) do
            assert(chars(text)>=6 and chars(text)<=48 and not text:find("[|%c]"),boss.encounter)
            assert(text:find("[\228-\233][\128-\191][\128-\191]"),boss.encounter)
        end
    end
end
-- A guide that is not certain says so beside its date, or below it where the line is too short.
-- All others show the date alone.
local doubts,labels=0,{route="稀有目标",legacy="经典旧世打法，未在无限服核实",unverified="技能未核实",summon="需要召唤"}
for _,zone in ipairs(F.guideZones) do
    for _,boss in ipairs(zone.guide) do
        F.openJournal("guide",boss)
        local note=boss.note and assert(labels[boss.note])
        assert(dated(p)=="更新于 "..(boss.checked or F.guideDate)..(note and "  ·  "..note or ""))
        if note then doubts=doubts+1 end
    end
end
assert(doubts>=8 and #UIObjects==objects)

-- CASE English guide alerts use the English copy and start on the player's group role
setup()
function UnitGroupRolesAssigned(unit) assert(unit=="player"); return "HEALER" end
local cmd=SlashCmdList.FOREVERLENS
cmd("guide priestess of the eclipse")
local ui=F.ui
local p,book=ui.tactics,ui.book
assert(book.boss.encounter==3341 and ui.role==3 and p.roles.items[3].bg.shown and not p.roles.items[2].bg.shown)
assert(p.roles.items[1].caption.text=="Tank" and p.roles.items[2].caption.text=="Damage" and p.roles.items[3].caption.text=="Healer")
assert(p.alerts[1].body.text:find("Lunar Mark") and #p.alerts==4 and p.alertsTitle.text=="Watch out")
assert(p.code.text=="Updated "..(book.boss.checked or F.guideDate) and p.mechTitle.shown and p.mechTitle.text=="Mechanics")
assert(p.lines[3].body.text==book.boss.guide[3] and not p.lines[1].body.shown)
function UnitGroupRolesAssigned() return "TANK" end
F.draw()
assert(ui.role==3)
cmd("guide the baron")
assert(book.boss.encounter==3355 and not p.roles.shown and not p.alertsTitle.shown and p.lines[1].body.text:find("Baron"))
assert(p.lines[1].role.text=="Tank" and p.lines[2].role.text=="Damage" and p.lines[3].role.text=="Healer")
local function chars(text) return select(2,text:gsub("[^\128-\191]","")) end
local bosses,lines=0,0
for _,zone in ipairs(F.guideZones) do
    for _,boss in ipairs(zone.guide) do
        if boss.alerts then
            bosses=bosses+1
            assert(#boss.alerts>=2 and #boss.alerts<=4 and #boss.alerts<=#p.alerts)
            for _,text in ipairs(boss.alerts) do
                lines=lines+1
                assert(chars(text)>=8 and chars(text)<=150 and not text:find("[|%c]"))
                assert(not text:find("[\228-\233][\128-\191][\128-\191]"),boss.encounter)
            end
        end
    end
end
assert(bosses>=23 and lines>=2*bosses)

-- CASE Mechanics at a glance list bundled spells with tags, audience and the answer in the tooltip
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local ui=F.ui
local calls=ApiCalls
-- Every visible row shows the mechanic that belongs there and keeps its parts apart.
local function rows(list,skip)
    local p,shown=ui.tactics,0
    for i,b in ipairs(p.mechs) do
        if b.shown then
            shown=shown+1
            local m,tags=list[skip+i],0
            assert(b.name.text==m.name and b.tip:find("#"..m.spell,1,true) and b.tip:find(m.what,1,true) and b.tip:find(m.how,1,true))
            for _ in m.tags:gmatch("%a+") do tags=tags+1 end
            assert(b.icon.tex.iconID==12000+m.spell and #m.labels==tags and tags>=1 and b.tags.text==table.concat(m.labels," · "))
            assert(b.who.caption.text~="" and b.who.x+b.who.w<=b.w and b.who.y+b.who.h<=b.h)
            assert(b.icon.x+b.icon.size<b.name.x and b.name.x+b.name.w<=b.who.x and b.tags.x+b.tags.w<=b.who.x)
            -- Two lines when there is room, one line when there is not.
            if b.h>=30 then assert(b.name.y+b.name.h<=b.tags.y and b.tags.y+b.tags.h<=b.h)
            else assert(b.name.x+b.name.w<=b.tags.x and b.name.h<=b.h and b.tags.w>0) end
            assert(b.y+b.h<=p.h and b.y>=p.mechTitle.y+p.mechTitle.h)
            assert(i%2==1 or b.x>=p.mechs[i-1].x+p.mechs[i-1].w)
            assert(i<3 or b.y>=p.mechs[i-2].y+p.mechs[i-2].h)
        end
    end
    return shown
end
local bosses,total=0,0
for _,zone in ipairs(F.guideZones) do
    for _,boss in ipairs(zone.guide) do
        F.openJournal("guide",boss)
        local p=ui.tactics
        local list=boss.mechanics
        if not list then
            assert(not p.mechTitle.shown and not p.mechRange.shown and not p.mechs[1].shown)
        else
            bosses=bosses+1
            assert(boss.alerts and p.mechTitle.shown and p.mechTitle.text=="机制" and #list>=1 and p.mechTitle.y>=p.card.y+p.card.h)
            assert(rows(list,0)==#list and not p.mechRange.shown and not p.thumb.bar.shown)
            total=total+#list
        end
    end
end
assert(bosses==23 and total>=150 and ApiCalls==calls and not F.current)
-- Longer texts above leave less room. First the rows move together, then the list scrolls and says so.
local boss=F.encounters[3349]
local alerts,list,p=boss.alerts,boss.mechanics,ui.tactics
local function lengthen(times)
    boss.alerts={}
    for i=1,4 do boss.alerts[i]=string.rep("离开水池，坦克带首领挪开。",times) end
    F.openJournal("guide",boss)
end
assert(#list==8)
lengthen(6)
assert(p.mechs[1].h<30 and rows(list,0)==8 and not p.mechRange.shown)
lengthen(8)
assert(p.mechRange.shown and p.mechRange.text=="1–4 / 8" and p.thumb.bar.shown and rows(list,0)==4)
wheel(p,-1)
assert(p.mechRange.text=="3–6 / 8" and rows(list,2)==4)
for i=1,9 do wheel(p,-1) end
assert(p.mechRange.text=="5–8 / 8" and rows(list,4)==4)
wheel(p,1)
assert(p.mechRange.text=="3–6 / 8" and rows(list,2)==4)
-- Another boss starts at its first mechanic, and with the short texts all of them are back.
F.openJournal("guide",F.encounters[3341])
assert(ui.mechOffset==0 and rows(F.encounters[3341].mechanics,0)==#F.encounters[3341].mechanics)
boss.alerts=alerts
F.openJournal("guide",boss)
assert(not p.mechRange.shown and rows(list,0)==8)
-- Another client language shows the game's own spell name and leaves the bundled prose out.
F.zh,F.locale=false,"deDE"
F.openJournal("guide",F.encounters[3341])
local b=p.mechs[1]
local m=F.encounters[3341].mechanics[1]
assert(b.shown and b.name.text=="Spell "..m.spell and not b.tip:find(m.what,1,true) and b.tip:find("#"..m.spell,1,true))
C_Spell.GetSpellName=function() return SECRET end
F.draw()
assert(b.name.text==m.name)

-- CASE Avoidable shares and causes of death require complete evidence and preserve privacy
setup()
F.showDemo()
local ui,s=F.ui,F.current
local avoid,taken=s.stats.AvoidableDamageTaken,s.stats.DamageTaken
local a=avoid.rows[1]
tab("DamageTaken");variant("DamageTaken",2)
local r=F.sections.Ranking.frame
local d=r.detail
local share=string.format("%.1f%%",a.amount/avoid.total*100)
assert(avoid.total>a.amount and r.rows[1].row==a and r.rows[1].cells[1].text==share and words(d.sum)==share.." · "..F.fmt(a.amount) and r.rows[1].rank.text=="")
-- The same member's whole damage taken stands beside it, one click away.
local cell=d.figures.DamageTaken
assert(cell.row.person==a.person and cell.row.amount>=a.amount and words(cell.value)==F.fmt(cell.row.amount) and cell.enabled)
-- A part of the total is no basis for a share. The member's own amount stays.
avoid.partial=true;F.draw()
for _,b in ipairs(r.rows) do assert(not b.shown or b.cells[1].text=="—") end
assert(words(d.sum)==F.fmt(a.amount) and r.rows[1].cells[2].text==F.fmt(a.amount))
avoid.partial=nil
taken.partial=true;F.draw()
assert(words(d.sum)==share.." · "..F.fmt(a.amount) and words(cell.value)==F.fmt(cell.row.amount) and cell.enabled)
taken.partial=nil
F.db.hideNames=true;F.draw()
local seen=0
for _,region in ipairs(UIObjects) do
    if region:IsVisible() then
        for _,text in ipairs({region.text or "",region.tip or ""}) do
            assert(not text:find(a.name,1,true),text)
            if text:find("成员 "..s.alias[a.person],1,true) then seen=seen+1 end
        end
    end
end
assert(seen>=2)
F.db.hideNames=false
-- Every confirmed death counts for its last hit. One that may be false counts for nothing and gets no advice.
tab("Deaths")
local v,fallen=F.sections.Deaths.frame,s.stats.Deaths.rows
assert(#fallen==17 and words(v.causes[1].line)=="星辰坠落 14" and words(v.causes[2].line)=="近战攻击 3" and not v.causes[3].shown)
assert(v.causes[1].tip:find(fallen[1].name,1,true) and v.detail.answer.shown and v.detail.answer.advice.text:find("星辰坠落"))
fallen[1].unconfirmed=true;F.draw()
assert(words(v.causes[1].line)=="星辰坠落 13" and not v.causes[1].tip:find(fallen[1].name,1,true))
assert(v.roll.rows[1].hit.text=="待核实" and words(v.detail.who):find("待核实") and not v.detail.answer.shown)
fallen[1].unconfirmed=nil;F.draw()
assert(words(v.causes[1].line)=="星辰坠落 14" and v.detail.answer.shown)
assert(F.advice({encounter=3487},1297898):find("对面"))
assert(not F.advice({encounter=3341},1297898))
assert(F.advice({encounter=3410},8398):find("连发寒冰箭"))

-- CASE Advice for a spell is our own answer, then the guide's for that spell in that fight, or nothing at all
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local function guide(encounter,spell)
    for _,m in ipairs(F.encounters[encounter].mechanics) do if m.spell==spell then return m.how end end
end
-- Both explain Dire Laceration and ours wins. Only the guide explains Moonfire.
local ours,moonfire=F.advice({encounter=3349},1269603),guide(3341,1270650)
assert(ours:find("治疗效果减半") and ours~=guide(3349,1269603))
assert(#moonfire>0 and F.advice({encounter=3341},1270650)==moonfire)
-- No answer for the spell of another boss, for melee, for a spell nobody explains or for a boss we do not know.
assert(not F.advice({encounter=3349},1270650) and not F.advice({encounter=477},1270650))
assert(not F.advice({encounter=3341},0) and not F.advice({encounter=3341}) and not F.advice({encounter=3341},5))
assert(not F.advice({encounter=99999,name="月蚀女祭司"},1270650) and not F.advice({name="暮光信徒"},1270650) and not F.advice({},1270650))
-- A fight whose result was missed is still known by its name.
assert(F.advice({name="月蚀女祭司"},1270650)==moonfire)
local answers=0
for id,boss in pairs(F.encounters) do
    for _,m in ipairs(boss.mechanics or {}) do
        if m.spell then
            local text=F.advice({encounter=id},m.spell)
            assert(type(text)=="string" and #text>0,m.name)
            answers=answers+1
        end
    end
end
assert(answers>100)
-- The guide speaks Chinese and English. In any other language its answer stays away, ours is translated.
F.zh,F.locale=false,"deDE"
assert(not F.advice({encounter=3341},1270650) and not F.advice({name="月蚀女祭司"},1270650) and F.advice({encounter=3349},1269603)==ours)
F.locale="zhTW"
assert(not F.advice({encounter=3341},1270650))
F.zh,F.locale=true,"zhCN"

-- On the pages it stands beside the hit it answers and nowhere else.
session(8,"月蚀女祭司",100,10)
F.results[8]={encounter=3341,result="kill",size=10}
Recaps[1][1].spellId,Recaps[2][1].spellId=1270650,5
Details[8][8].A1.combatSpells[1].spellID=1270650
Details[8][8].A2.combatSpells[1].spellID=5
F.refresh(true);F.open("AvoidableDamageTaken")
local r=F.sections.Ranking.frame
-- A long sentence breaks behind a comma. Nothing else is done to it.
local function said(card) return card.answer.shown and card.answer.advice.text:gsub("\n","") end
assert(said(r.detail)==moonfire and r.detail.rows[1].name.text=="Spell 1270650")
click(r.rows[2])
assert(not r.detail.answer.shown)
click(r.rows[1]);tab("DamageTaken");variant("DamageTaken",1)
assert(not r.detail.answer.shown)
tab("Deaths")
local v=F.sections.Deaths.frame
local d=v.detail
assert(words(d.who):find("^Test1 ") and said(d)==moonfire)
click(v.roll.rows[2])
assert(words(d.who):find("^Test2 ") and not d.answer.shown)
click(v.roll.rows[3])
assert(words(d.who):find("^Test3 ") and d.answer.shown and d.answer.advice.text:find("星辰坠落"))

-- CASE English advice is the guide's English text and never cut, however long it is
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local moonfire="The other tank taunts at once. The debuffed tank gets more than 20 yards from the raid, is dispelled there, then returns as the off-tank."
assert(F.advice({encounter=3341},1270650)==moonfire and F.advice({encounter=3349},1269603):find("Swap tanks"))
session(8,"Priestess of the Eclipse",100,10)
F.results[8]={encounter=3341,result="kill",size=10}
for i=4,12 do Recaps[1][i]={event="SPELL_DAMAGE",timestamp=100-i,spellId=5,amount=i,currentHP=300} end
F.refresh(true);F.open("Deaths")
local v=F.sections.Deaths.frame
local d=v.detail
local scale=F.kit.text(UIParent,0,0,10,10,"",13)
local answers=0
for id,boss in pairs(F.encounters) do
    for _,m in ipairs(boss.mechanics or {}) do
        if m.spell then
            F.results[8].encounter,Recaps[1][1].spellId=id,m.spell
            F.refresh(true)
            local text=F.advice(F.current,m.spell)
            local a=d.answer
            assert(a.shown and a.advice.text:gsub("\n","")==text and a.advice.h>=F.kit.fit(scale,a.advice.text,a.advice.w,12),m.name)
            assert(a.advice.y+a.advice.h<=a.h and a.y+a.h<=d.h,m.name)
            -- The list above makes room. All of it can still be reached.
            local last
            for _,b in ipairs(d.rows) do if b.shown then last=b end end
            assert(last.y+last.h<=d.answer.y and d.rows[1].when.text=="0.0 s")
            for _=1,6 do wheel(d,-1) end
            assert(last.shown and last.when.text=="12.0 s")
            for _=1,6 do wheel(d,1) end
            answers=answers+1
        end
    end
end
assert(answers>100)
-- A short answer gives the list its rows back.
F.results[8].encounter,Recaps[1][1].spellId=3341,1294728
F.refresh(true)
assert(d.answer.advice.text:find("same side") and d.rows[3].shown and d.rows[3].y+d.rows[3].h<=d.answer.y)
-- An alarm and its answer are in English as well.
Data[8][6].combatSources={}
F.refresh(true);tab("Overview")
local alarm=F.sections.Overview.frame.layouts.kill.alarms[1]
assert(alarm.shown and words(alarm.line)=="Lunar / Umbral Mark" and words(alarm.note)=="0 dispels" and alarm.tip:find("Dispel marks in position"))

-- CASE Logging starts at login inside PvE, catches late instance information with no meter events
Zone,InstanceID="raid",2981
fire("ADDON_LOADED","ForeverLens")
assert(not Logging)
fire("PLAYER_LOGIN")
assert(Logging and #LogWrites==1 and F.ownLog)
fire("PLAYER_ENTERING_WORLD",true,false)
fire("LOADING_SCREEN_DISABLED")
advance(3)
assert(#LogWrites==1)
-- A corpse run leaves the instance as well. Whoever is back within five minutes finds the same file running.
Zone="none"; fire("ZONE_CHANGED_NEW_AREA")
advance(290)
assert(Logging and F.ownLog and #LogWrites==1)
Zone="raid"; fire("ZONE_CHANGED_NEW_AREA")
advance(600)
assert(Logging and #LogWrites==1)
Zone="none"; fire("ZONE_CHANGED_NEW_AREA")
advance(299)
assert(Logging and #LogWrites==1)
advance(2)
assert(not Logging and not F.ownLog and #LogWrites==2)
fire("PLAYER_ENTERING_WORLD")
Zone,InstanceID="party",229
advance(2.1)
assert(Logging and F.ownLog and #LogWrites==3)
Logging=false
advance(47)
assert(F.suppressed and not Logging and not F.ownLog and #LogWrites==3)
assert(F.logLabel():find("暂停") and Chats[#Chats]:find("/fl log on"))
fire("LOADING_SCREEN_DISABLED");advance(3)
assert(not Logging)
Zone="none";fire("ZONE_CHANGED_NEW_AREA")
Zone="raid";fire("ZONE_CHANGED_NEW_AREA")
assert(Logging and #LogWrites==4)

-- CASE No outdoor or PvP auto-log, status cannot consume an entry, disabled preferences persist
setup()
for _,where in ipairs({"none","pvp","arena","scenario"}) do
    Zone=where;fire("PLAYER_ENTERING_WORLD");advance(3)
end
assert(not Logging and #LogWrites==0)
Zone,InstanceID="raid",2981
SlashCmdList.FOREVERLENS("status")
assert(not Logging)
fire("PLAYER_ENTERING_WORLD")
assert(Logging and F.ownLog)
SlashCmdList.FOREVERLENS("log off")
assert(not Logging and #LogWrites==2)
fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD");advance(60)
assert(not Logging and #LogWrites==2)

-- CASE Do not stop pre-existing logs, retry unavailable zone API, including combat lock
Zone,InstanceID="raid",2981
local original=GetInstanceInfo
function GetInstanceInfo() return nil end
function IsInInstance() return true,"raid" end
Logging=true
setup()
assert(not F.ownLog and Logging and #LogWrites==0)
GetInstanceInfo=original
Zone="none";function IsInInstance() return false,"none" end
fire("ZONE_CHANGED_NEW_AREA");advance(400)
assert(Logging and #LogWrites==0)
Logging=false;Zone="party";function IsInInstance() return true,"party" end
Combat=true;fire("PLAYER_REGEN_DISABLED");fire("LOADING_SCREEN_DISABLED");advance(60)
assert(not Logging and #LogWrites==0)
Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(Logging and #LogWrites==1)
GetInstanceInfo=nil;IsInInstance=nil;fire("ZONE_CHANGED_NEW_AREA")
assert(Logging and F.ownLog and #LogWrites==1)
GetInstanceInfo=original
Zone="none";advance(12)
-- The five minutes count from the moment the client says that we are outside.
assert(Logging and #LogWrites==1)
advance(280)
-- They may end in a fight out in the world. The stop waits until it is over.
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(60)
assert(Logging and F.ownLog and #LogWrites==1)
Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(not Logging and #LogWrites==2)

-- CASE Native drawer can discover the hidden button before first enable and controls it after grouping
ForeverLensDB={button=false}
fire("ADDON_LOADED","ForeverLens")
local b=F.ui.mini
assert(b and not b.shown and b.parent==Minimap and b.icon.iconID==F.icon)
assert(b.w>=20 and b.nameID and not b.nameID:match("%d+$"))
local shows,show=0,b.Show
b.Show=function(self) shows=shows+1;show(self) end
SlashCmdList.FOREVERLENS("icon")
assert(shows==1 and F.db.button)
local drawer=CreateFrame("Frame",nil,UIParent)
b.parent=drawer;b:Hide()
fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD");advance(7);F.minimap()
assert(not b.shown and shows==1 and b.parent==drawer)
clickable=b.scripts.OnClick
clickable(b,"LeftButton")
assert(F.ui.root.shown and F.ui.view=="home")
clickable(b,"RightButton")
assert(F.ui.view=="settings" and F.ui.root.shown)
b.scripts.OnEnter(b)
assert(GameTooltip:IsOwned(b) and GameTooltip.text:find("无限战纪"))
b.scripts.OnLeave(b)
assert(not GameTooltip.shown)

-- CASE Register LibDBIcon launcher once, including late libraries and visibility switches
ForeverLensDB={button=true}
setup()
local old=F.ui.mini
assert(old and old.shown)
local registrations,shows,hides=0,0,0
local ldb,icon={},{}
LibStub={GetLibrary=function(self,k)
    if k=="LibDataBroker-1.1" then return ldb end
    if k=="LibDBIcon-1.0" then return icon end
end}
function ldb:NewDataObject(key,data)
    assert(key=="ForeverLens" and data.type=="launcher" and data.icon==F.icon)
    self.broker=data
    return data
end
function icon:Register(key,broker,opts)
    registrations=registrations+1
    assert(broker==ldb.broker and opts==F.db.minimap and not opts.hide)
    self.button=CreateFrame("Button","LibDBIcon10_"..key,Minimap)
    self.button:SetScript("OnClick",broker.OnClick)
    self.button:SetSize(31,31)
end
function icon:GetMinimapButton() return self.button end
function icon:Show(key) shows=shows+1; self.button:Show() end
function icon:Hide(key) hides=hides+1; self.button:Hide() end
fire("ADDON_LOADED","OtherAddon")
assert(registrations==1 and icon.button==F.ui.mini and not old.shown)
assert(F.iconLibrary)
icon.button:Hide()
F.minimap()
assert(registrations==1 and shows==0 and not icon.button.shown)
SlashCmdList.FOREVERLENS("icon");assert(hides==1 and F.db.minimap.hide)
SlashCmdList.FOREVERLENS("icon");assert(shows==1 and not F.db.minimap.hide)
click(icon.button,"RightButton")
assert(F.ui.root.shown and F.ui.view=="settings")
click(icon.button,"LeftButton")
assert(not F.ui.root.shown)
-- The settings switch drives the same launcher.
SlashCmdList.FOREVERLENS("settings")
local switch=F.ui.settings.switches.button
assert(switch.on and F.ui.view=="settings")
click(switch)
assert(not F.db.button and hides==2 and not switch.on and not icon.button.shown)
click(switch)
assert(F.db.button and shows==2 and switch.on and registrations==1)

-- CASE Drawer scan can discover a disabled, deferred LibDBIcon launcher before it is first enabled
ForeverLensDB={button=false}
local ldb,icons={},{}
LibStub={GetLibrary=function(self,key)
    if key=="LibDataBroker-1.1" then return ldb end
    if key=="LibDBIcon-1.0" then return icons end
end}
function ldb:NewDataObject(_,data) return data end
function icons:Register(name,object,db)
    if db.hide then return end -- Older LibDBIcon defers allocation until Show.
    self.b=CreateFrame("Button","LibDBIcon10_"..name,Minimap)
    self.b:SetSize(31,31)
    self.b:SetScript("OnClick",object.OnClick)
    function self.b:GetParent() return self.parent end
end
function icons:GetMinimapButton() return self.b end
function icons:Show() self.b:Show();self.b.parent=Minimap end
function icons:Hide() self.b:Hide() end
setup()
local b=assert(F.ui.mini)
assert(b.nameID=="LibDBIcon10_ForeverLens" and b.w>=20 and not b.shown and F.db.minimap.hide)
local drawer=CreateFrame("Frame","Drawer",UIParent)
b.parent=drawer
SlashCmdList.FOREVERLENS("icon")
assert(b.shown and b.parent==drawer and not F.db.minimap.hide)
b:Hide();fire("ADDON_LOADED","LateAddon");F.minimap()
assert(not b.shown and b.parent==drawer)

-- CASE A late map ID is not re-entry and a stale raid name cannot start logging in PvP
Zone,InstanceID="raid",2981
function IsInInstance() return true,"arena" end
setup()
assert(not Logging and #LogWrites==0)
function IsInInstance() return true,"party" end
Zone="none";fire("PLAYER_ENTERING_WORLD")
assert(Logging and #LogWrites==1)
Logging=false
advance(2);SlashCmdList.FOREVERLENS("status")
assert(F.suppressed)
Zone,InstanceID="party",229
fire("LOADING_SCREEN_DISABLED");advance(47)
assert(not Logging and #LogWrites==1)
InstanceID=329;fire("ZONE_CHANGED_NEW_AREA")
assert(Logging and #LogWrites==2)
function IsInInstance() return true,"pvp" end
fire("PLAYER_ENTERING_WORLD")
assert(not Logging and #LogWrites==3)
-- The five minutes for a corpse run do not carry our log into a battleground, not even by way of the city.
function IsInInstance() return true,"party" end
fire("PLAYER_ENTERING_WORLD")
assert(Logging and #LogWrites==4)
Zone="none"
function IsInInstance() return false,"none" end
fire("ZONE_CHANGED_NEW_AREA");advance(30)
assert(Logging and #LogWrites==4)
Zone="pvp"
function IsInInstance() return true,"pvp" end
fire("PLAYER_ENTERING_WORLD")
assert(not Logging and #LogWrites==5)
advance(400)
assert(#LogWrites==5)

-- CASE Reload preserves responsibility for stopping our instance log
Zone,InstanceID,Logging="raid",2981,true
ForeverLensAccount={log={}}
fire("ADDON_LOADED","ForeverLens")
fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",false,true)
assert(F.ownLog and not F.account.log and #LogWrites==0)
fire("PLAYER_LOGOUT")
assert(F.account.log)
Zone="none"; fire("ZONE_CHANGED_NEW_AREA")
advance(60)
assert(Logging and F.ownLog and #LogWrites==0)
-- Outside nobody may come back for it. Logging out stops it at once, before the five minutes are over.
fire("PLAYER_LOGOUT")
assert(not Logging and not F.ownLog and #LogWrites==1)
assert(not F.account.log)
advance(400)
assert(#LogWrites==1)

-- CASE A second reload in the same fight still leaves us responsible for our log
Zone,InstanceID,Logging,Combat="raid",2981,true,true
ForeverLensAccount={log={}}
fire("ADDON_LOADED","ForeverLens")
fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",false,true)
-- Nobody asks in combat whether the log runs.
assert(F.ownLog and F.logging()==nil)
fire("PLAYER_LOGOUT")
assert(F.account.log)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(10)
assert(F.ownLog and F.logging())
Zone="none";fire("ZONE_CHANGED_NEW_AREA");advance(310)
assert(not Logging and #LogWrites==1)
-- Known to be off, there is nothing to answer for.
F.ownLog=true
fire("PLAYER_LOGOUT")
assert(not F.account.log)

-- CASE A login never takes over a log that was not left behind by this addon
Zone,InstanceID,Logging="raid",2981,true
fire("ADDON_LOADED","ForeverLens")
fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",true,false)
assert(not F.ownLog and not F.account.log and #LogWrites==0)
Zone="none";fire("PLAYER_ENTERING_WORLD",false,false)
advance(400)
assert(Logging and #LogWrites==0)

-- CASE Rankings report actual rates, shares, the selected member, key casts and refreshed privacy
setup()
session(8,"荒野之王",100,40)
F.results[8]={encounter=3349,result="kill",size=40}
F.refresh(true);F.open("DamageDone")
local ui=F.ui
local head,r=ui.report,F.sections.Ranking.frame
local d=r.detail
assert(head.name.text=="荒野之王" and head.badge.caption.text=="击杀" and head.face.tex.iconID==F.art.."RaidFaces")
assert(head.sub.text=="海加尔峰  ·  40 人  ·  用时 01:40  ·  21:42" and head.badge.x>=head.name.x+head.name.w and not head.flag.shown)
assert(r.per.text=="秒伤" and r.rows[20].shown and r.thumb.bar.shown and not r.rows[21])
assert(r.rows[1].cells[1].text=="4.9%" and r.rows[1].cells[2].text=="40.0k" and r.rows[1].cells[3].text=="400")
local reach=r.rows[1].reach
assert(r.rows[1].bar.w==reach and r.rows[1].bar.x+reach<=r.rows[1].cells[1].x and math.abs(r.rows[2].bar.w-reach*39/40)<.001 and r.rows[1].chosen.shown and not r.rows[2].chosen.shown)
assert(r.rows[2].me.shown and not r.rows[1].me.shown and r.rows[2].tip:find("Test2",1,true) and r.rows[2].tip:find("39,000"))
assert(words(d.who)=="Test1" and words(d.sum)=="4.9% · 40.0k · 秒伤 400")
assert(d.rows[1].name.text=="近战攻击" and d.rows[1].share.text=="60.0%" and d.rows[1].total.text=="24.0k")
assert(math.abs(d.rows[1].bar.w-d.rows[1].track.w*.6)<.001 and d.rows[1].icon.tex.iconID==132223 and d.rows[2].share.text=="40.0%" and not d.rows[3].shown)
assert(d.rows[2].tip:find("#123",1,true) and d.rows[2].tip:find("16,000"))
-- The same member elsewhere, one click away. The figure of this page leads nowhere.
local n=d.figures
assert(n.DamageDone.label.text=="秒伤" and words(n.DamageDone.value)=="400" and not n.DamageDone.enabled and not n.DamageDone.arrow.shown)
assert(n.HealingDone.label.text=="秒疗" and n.HealingDone.enabled and n.HealingDone.arrow.shown and words(n.DamageTaken.value)=="40.0k")
assert(words(n.AvoidableDamageTaken.value)=="星辰坠落 +1 40.0k" and words(n.Deaths.value)=="Starfall 01:02" and n.Deaths.enabled)
tab("HealingDone")
assert(r.per.text=="秒疗" and head.variants.HealingDone.shown and not head.variants.DamageTaken.shown and not n.HealingDone.enabled and n.DamageDone.enabled)
variant("HealingDone",2)
assert(ui.variant.HealingDone=="Absorbs" and r.per.text=="" and r.rows[1].cells[3].text=="" and words(d.sum)=="4.9% · 40.0k")
tab("DamageDone")
for i=1,7 do wheel(r,-1) end
assert(ui.offset==20 and r.rows[1].index==21 and r.rows[17].index==37 and not r.rows[1].chosen.shown)
click(r.rows[17])
assert(ui.selected==37 and words(d.who)=="Test37" and r.rows[17].rank.text=="37" and r.rows[17].chosen.shown)
assert(words(d.sum)=="0.5% · 4,000 · 秒伤 40" and words(n.Deaths.value)=="0" and not n.Deaths.enabled)
for i=1,3 do wheel(r,-1) end
assert(ui.offset==20 and r.rows[20].index==40 and r.rows[17].chosen.shown)
wheel(r,1);wheel(r,1)
assert(ui.offset==14)
-- A late update that changes nothing keeps the member, not the position.
F.refresh(true)
assert(ui.selected==37 and words(d.who)=="Test37")
click(ui.nav.settings);click(ui.settings.switches.hideNames);click(ui.nav.report)
assert(words(d.who)=="成员 37")
for _,b in ipairs(r.rows) do assert(not b.name.text:find("Test") and not b.tip:find("Test") and not b.me.shown) end
for i=1,10 do wheel(r,1) end
assert(ui.offset==0 and r.rows[2].name.text=="我" and r.rows[1].name.text=="成员 1")
tab("Overview")
local o=F.sections.Overview.frame
local k=o.layouts.kill
local function count(rows) local n=0;for _,b in ipairs(rows) do if b.shown then n=n+1 end end;return n end
assert(k.shown and not o.layouts.wipe and k.damage.head.caption.text=="伤害" and words(k.damage.head.figures)=="820.0k 秒伤 8,200")
assert(count(k.damage.rows)==20 and k.thumb.bar.shown and k.damage.rows[1].rank.text=="1" and k.damage.rows[2].name.text=="我")
assert(k.damage.rows[1].cells[1].text=="40.0k" and k.damage.rows[1].cells[2].text=="400")
assert(words(k.healing.head.figures)=="820.0k 秒疗 8,200" and count(k.healing.rows)==12 and k.healing.more.shown and k.healing.more.caption.text=="全部 40 人")
assert(k.absorbs.head.caption.text=="吸收" and count(k.absorbs.rows)==2 and k.absorbs.head.y>=k.healing.more.y+k.healing.more.h)
-- What could have been avoided stands there by ability. Who took it is on the page behind it.
assert(k.avoid.head.caption.text=="可躲避" and words(k.avoid.head.figures)=="820.0k" and count(k.avoid.rows)==2)
assert(k.avoid.rows[1].name.text=="星辰坠落" and k.avoid.rows[1].cells[1].text=="40 人" and k.avoid.rows[1].cells[2].text=="492.0k")
assert(words(k.interrupts.head.figures)=="820,000" and k.interrupts.rows[1].cells[1].text=="40,000" and count(k.interrupts.rows)==4)
assert(words(k.dispels.head.figures)=="820,000" and count(k.dispels.rows)==2 and k.dispels.rows[2].y+k.dispels.rows[2].h<=k.h)
assert(k.head.caption.text=="阵亡" and words(k.head.figures)=="3 / 40 人" and k.falls[1].time.text=="01:02" and k.falls[1].name.text=="成员 1")
assert(k.falls[1].hit.text=="Starfall" and count(k.falls)==3 and not k.more.shown)
-- Somebody dispelled, so nothing is said about the key debuff of this boss.
assert(not k.alarms[1].shown)
wheel(k,-1)
assert(ui.overviewOffset==3 and k.damage.rows[1].rank.text=="4")
for i=1,12 do wheel(k,-1) end
assert(ui.overviewOffset==20 and k.damage.rows[20].rank.text=="40")
-- Every heading and row leads to the page that explains it.
click(k.healing.rows[3])
assert(F.tab=="HealingDone" and not ui.variant.HealingDone and ui.selected==3 and words(d.who)=="成员 3")
tab("Overview");click(k.absorbs.rows[2])
assert(F.tab=="HealingDone" and ui.variant.HealingDone=="Absorbs" and words(d.who)=="我")
tab("Overview");click(k.avoid.head)
assert(F.tab=="DamageTaken" and ui.variant.DamageTaken=="AvoidableDamageTaken" and head.variants.DamageTaken.items[2].bg.shown)
tab("Overview");click(k.dispels.head)
local a=F.sections.Actions.frame
assert(F.tab=="Actions" and a.shown and not a.Dispels.card.shown and not a.Interrupts.card.shown)
assert(a.Interrupts.head.caption.text=="打断" and words(a.Interrupts.head.figures)=="820,000" and a.Dispels.head.caption.text=="驱散" and words(a.Dispels.head.figures)=="820,000")
assert(a.Interrupts.rows[1].y==a.Dispels.rows[1].y)
-- Nobody did in this one: the overview says so and leads to the card with the answer.
Data[8][6].combatSources={}
F.refresh(true);tab("Overview")
assert(k.alarms[1].shown and words(k.alarms[1].line)=="恶毒" and words(k.alarms[1].note)=="驱散 0 次" and not k.alarms[2].shown)
assert(k.alarms[1].tip:find("恶毒约每 3 秒跳一次") and words(k.dispels.head.figures)=="0")
click(k.alarms[1])
assert(F.tab=="Actions" and a.Dispels.card.shown and words(a.Dispels.card.line)=="恶毒" and not a.Interrupts.card.shown)
assert(words(a.Dispels.head.figures)=="0" and not a.Dispels.rows[1].shown and a.Dispels.empty.y>=a.Dispels.card.y+a.Dispels.card.h)
tab("Overview");click(k.falls[2])
local dd=F.sections.Deaths.frame
assert(F.tab=="Deaths" and ui.selected==2 and dd.roll.rows[2].chosen.shown and words(dd.detail.who):find("^我 "))
assert(head.tabs.Deaths.count.text=="3" and head.tabs.Deaths.w>head.tabs.Deaths.words+2*head.pad+2)
click(ui.nav.settings);click(ui.settings.switches.hideNames);click(ui.nav.report)
assert(words(dd.detail.who):find("^Test2 我 ") and words(dd.strip.line)=="01:02 · 最先阵亡 · Test1 · Starfall" and dd.lane.to.text=="01:40")

-- CASE Two pets and two attackers with the same spell keep their own lines, and hidden names stay hidden there
setup()
session(8,"荒野之王",100,10)
F.results[8]={encounter=3349,result="kill",size=10}
-- The client answers with one line for each pet and for each attacker. Unreadable or empty names say nothing.
Details[8][0].A1.combatSpells={
    {spellID=0,totalAmount=4000,creatureName="",combatSpellDetails={unitName=""}},
    {spellID=0,totalAmount=3000,creatureName="Gravepaw",combatSpellDetails=SECRET},
    {spellID=0,totalAmount=2000,creatureName="Duskmaw"},
    {spellID=123,totalAmount=1000,creatureName=SECRET,combatSpellDetails={unitName=SECRET}},
}
Details[8][7].A1.combatSpells={
    {spellID=0,totalAmount=5000,combatSpellDetails={unitName="Night Elf Ghoul"}},
    {spellID=0,totalAmount=3000,combatSpellDetails={unitName="Eclipse"}},
    {spellID=123,totalAmount=2000,combatSpellDetails={unitName="Test4"}},
}
F.refresh(true);F.open("DamageDone")
local d=F.sections.Ranking.frame.detail
local function lines()
    local list={}
    for i,b in ipairs(d.rows) do if b.shown then list[i]=b.name.text.." "..b.share.text end end
    return table.concat(list,", ")
end
assert(lines()=="近战攻击 40.0%, 近战攻击 · Gravepaw 30.0%, 近战攻击 · Duskmaw 20.0%, Spell 123 10.0%")
assert(d.rows[2].tip:find("Gravepaw",1,true) and d.rows[3].tip:find("Duskmaw",1,true) and d.rows[4].tip=="Spell 123  #123\n1,000")
tab("DamageTaken")
assert(lines()=="近战攻击 · Night Elf Ghoul 50.0%, 近战攻击 · Eclipse 30.0%, Spell 123 · Test4 20.0%")
-- A warlock can call a second felhunter during a fight.
Details[8][5].A1.combatSpells={{spellID=19647,totalAmount=6000,creatureName="Zhaarom"},{spellID=19647,totalAmount=4000,creatureName="Grelkin"}}
F.refresh(true);tab("Actions")
local kicks=F.sections.Actions.frame.Interrupts
-- Two names of that length have no room in the row. The tooltip has them.
assert(words(kicks.rows[1].with)=="6,000 · +1" and kicks.rows[1].tip=="Test1\nSpell 19647 · Zhaarom  6,000\nSpell 19647 · Grelkin  4,000")
-- A member under a hostile spell is an attacker too, and a recap names who healed. The setting covers both.
tab("DamageTaken")
F.db.hideNames=true;F.draw()
assert(lines()=="近战攻击 · Night Elf Ghoul 50.0%, 近战攻击 · Eclipse 30.0%, Spell 123 · 成员 4 20.0%")
-- So is somebody from outside the group. The class tells a player from a creature.
Details[8][7].A1.combatSpells={
    {spellID=133,totalAmount=5000,combatSpellDetails={unitName="Passerby",unitClassFilename="MAGE"}},
    {spellID=17253,totalAmount=3000,combatSpellDetails={unitName="Ripper",unitClassFilename="HUNTER",isPet=true}},
    {spellID=0,totalAmount=2000,combatSpellDetails={unitName="Eclipse",unitClassFilename="WARRIOR",isMob=true}},
}
F.refresh(true);F.draw()
assert(lines()=="Spell 133 50.0%, Spell 17253 · Ripper 30.0%, 近战攻击 · Eclipse 20.0%",lines())
Recaps[1][2].sourceName="Test4-Farshore"
Recaps[2][2].sourceName="Passerby"
F.refresh(true);tab("Deaths")
local v=F.sections.Deaths.frame
local e=v.detail.rows
assert(words(e[2].what)=="Heal" and e[2].tip:find("成员 4",1,true) and words(e[3].what)=="近战攻击 · Night Elf Ghoul")
click(v.roll.rows[2])
assert(words(e[2].what)=="Heal" and v.detail.rows[1].tip:find("Eclipse",1,true))
for _,region in ipairs(UIObjects) do
    for _,text in ipairs({region.text or "",region.tip or ""}) do
        assert(not region:IsVisible() or not text:find("Test%d") and not text:find("Passerby") and not text:find("Farshore"),text)
    end
end
F.db.hideNames=false;F.draw()
assert(v.detail.rows[2].tip:find("Passerby",1,true))
click(v.roll.rows[1])
assert(v.detail.rows[2].tip:find("Test4-Farshore",1,true))

-- CASE Death records show the whole recap, the timeline, the causes and an answer for the next pull
setup()
session(9,"月蚀女祭司",200,20)
F.results[9]={encounter=3341,result="wipe",size=20}
local fallen=Data[9][9].combatSources
fallen[1].deathTimeSeconds=100
fallen[2].deathTimeSeconds=103
fallen[3].deathTimeSeconds=106
fallen[4]={sourceGUID="A4",name="Test4",classFilename="MAGE",totalAmount=1,deathRecapID=4,deathTimeSeconds=190}
-- Zero health means that the client does not know it.
Recaps[4]={{event="SPELL_DAMAGE",timestamp=100,spellId=123,spellName="Other",amount=70,overkill=0,currentHP=0}}
for i=4,12 do
    Recaps[1][i]={event="SPELL_DAMAGE",timestamp=100-(i-3)*.9,spellId=1294728,spellName="Starfall",amount=10*i,currentHP=500+i}
end
Recaps[1][1].overkill=40
F.refresh(true);F.open("Deaths")
local ui=F.ui
local v=F.sections.Deaths.frame
local d,line,rows=v.detail,v.lane,v.roll.rows
assert(F.current.result=="wipe" and ui.report.badge.caption.text=="未击杀" and ui.report.tabs.Deaths.count.text=="4")
assert(words(v.strip.line)=="01:40–01:46 · 3 人阵亡 · 3 人死于 Starfall" and line.to.text=="03:20" and line.from.text=="00:00" and line.band.shown)
-- Marks sit where the deaths happened. The selected one stands taller.
local marks={}
for i,mark in ipairs(line.marks) do if mark.shown then marks[#marks+1]=mark end end
assert(#marks==4 and marks[1].x<marks[2].x and marks[3].x<marks[4].x and marks[1].h>marks[2].h)
local from,long=line.line.x,line.line.w
assert(math.abs(marks[1].x+marks[1].w/2-(from+long*100/200))<=1 and math.abs(marks[4].x+marks[4].w/2-(from+long*190/200))<=1)
assert(line.from.x+line.from.w<=from and line.to.x>=from+long)
assert(line.band.x<=marks[1].x and line.band.x+line.band.w>=marks[3].x+marks[3].w and line.band.x+line.band.w<marks[4].x)
assert(rows[1].time.text=="01:40" and rows[1].hit.text=="Starfall" and rows[1].share.text=="20%" and rows[1].gauge.w==8 and rows[1].chosen.shown)
assert(rows[4].time.text=="03:10" and rows[4].hit.text=="Other" and rows[4].share.text=="" and not rows[5].shown and not v.thumb.bar.shown)
-- What killed them, most deaths first.
assert(v.why.shown and words(v.causes[1].line)=="Starfall 3" and v.causes[1].tip=="Starfall\nTest1、Test2、Test3")
assert(words(v.causes[2].line)=="Other 1" and not v.causes[3].shown and v.causes[1].y>=rows[4].y+rows[4].h)
assert(words(d.who)=="Test1 01:40 阵亡" and words(d.full)=="生命上限 400")
-- The last six seconds as steps. The blow that killed took 80 of 400 and left nothing, the rest is overkill.
local steps=d.track.steps
assert(d.track.shown and steps[1].drop.shown and steps[1].drop.x+1==38+218 and steps[1].drop.y+steps[1].drop.h>=20+84 and math.abs(steps[1].drop.h-84*80/400)<=3)
assert(words(d.track.last)=="Starfall 90" and words(d.track.most)=="近战攻击 130")
-- All twelve records of the recap can be reached, the newest first.
assert(d.total==12 and d.rows[1].when.text=="0.0 秒" and d.rows[1].share.text=="20%" and d.rows[1].amount.text=="90" and words(d.rows[1].what)=="Starfall 过量 40")
assert(d.rows[2].when.text=="0.8 秒" and d.rows[2].amount.text=="+50" and d.thumb.bar.shown)
assert(d.rows[3].when.text=="0.9 秒" and d.rows[3].amount.text=="40" and d.rows[3].share.text=="100%")
assert(d.rows[1].tip:find("过量 40") and d.rows[1].tip:find("#1294728",1,true) and d.rows[1].tip:find("Eclipse") and d.rows[1].tip:find("受击前生命  80 / 400",1,true))
local last=d.visible
wheel(d,-1)
assert(ui.offsetR==2 and d.rows[1].when.text=="0.9 秒")
for i=1,2 do wheel(d,-1) end
assert(ui.offsetR==6 and d.rows[1].when.text=="4.5 秒" and d.rows[1].amount.text=="80")
assert(d.rows[2].when.text=="4.7 秒" and words(d.rows[2].what)=="近战攻击 · Night Elf Ghoul" and d.rows[2].amount.text=="130")
for i=1,4 do wheel(d,-1) end
assert(ui.offsetR==12-last and d.rows[last].when.text=="8.1 秒" and d.rows[last].amount.text=="120")
for i=1,6 do wheel(d,1) end
assert(ui.offsetR==0 and d.answer.shown and d.answer.advice.text:find("星辰坠落") and d.answer.y>=d.rows[last].y+d.rows[last].h and d.answer.y+d.answer.h<=d.h)
click(rows[4])
assert(ui.selected==4 and words(d.who)=="Test4 03:10 阵亡" and d.total==1 and not d.rows[2].shown and not d.thumb.bar.shown)
-- Without known health there is no share and no track. Without advice for that very spell the space stays empty.
assert(marks[4].h>marks[1].h and rows[4].tip:find("03:10") and words(d.rows[1].what)=="Other" and d.rows[1].share.text=="" and d.rows[1].y<steps[1].drop.y+d.track.y)
assert(not d.track.shown and not rows[4].gauge.shown and not rows[4].track.shown and not d.answer.shown)
-- From the member's own line, the death link returns here.
tab("DamageDone")
local r=F.sections.Ranking.frame
click(r.rows[1])
assert(words(r.detail.figures.Deaths.value)=="Starfall 01:40")
click(r.detail.figures.Deaths)
assert(F.tab=="Deaths" and ui.selected==1 and words(d.who)=="Test1 01:40 阵亡" and d.total==12)
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(ui.lock.text=="战斗中" and rows[1].enabled and d.rows[1].shown)
click(rows[2])
assert(words(d.who)=="Test2 我 01:43 阵亡" and d.rows[1].shown)
Combat=false;fire("PLAYER_REGEN_ENABLED")

-- CASE Interrupt and dispel columns name the spells of everyone on the page and scroll on their own
setup()
session(3,"月蚀女祭司",100,30)
F.results[3]={encounter=3341,result="kill",size=30}
F.refresh(true)
local calls=ApiCalls
F.open("Interrupts")
local ui=F.ui
local a=F.sections.Actions.frame
local left,right=a.Interrupts,a.Dispels
assert(F.tab=="Actions" and a.shown and ui.report.tabs.Actions.line.shown and ui.report.tabs.Actions.caption.text=="打断与驱散")
assert(left.head.caption.text=="打断" and words(left.head.figures)=="465,000" and right.head.caption.text=="驱散" and words(right.head.figures)=="465,000" and left.x+left.zone.w<=right.x)
local visible=left.visible
assert(left.total==30 and visible<30 and left.rows[visible].shown and (visible==#left.rows or not left.rows[visible+1].shown))
-- Only the members on the page are asked for, and each of them once.
assert(ApiCalls==calls+2*visible)
F.draw();F.draw()
assert(ApiCalls==calls+2*visible)
assert(left.rows[1].name.text=="Test1" and left.rows[1].cells[1].text=="30,000" and words(left.rows[1].with)=="18,000 · +1")
assert(left.rows[1].tip=="Test1\n星辰坠落  18,000\nSpell 123  12,000" and left.rows[1].rank.text=="")
assert(left.rows[1].bar.w==left.rows[1].reach and left.rows[2].me.shown and left.thumb.bar.shown)
-- A refresh replaces every row table. The row says the same afterwards.
local before=left.rows[1].row
F.refresh(true)
assert(left.rows[1].row~=before and left.total==30 and words(left.rows[1].with)=="18,000 · +1")
wheel(left.zone,-1)
assert(ui.actionOffset.Interrupts==3 and left.rows[1].name.text=="Test4" and ui.actionOffset.Dispels==0)
wheel(right.rows[1],-1)
assert(ui.actionOffset.Dispels==3 and right.rows[1].name.text=="Test4" and ui.actionOffset.Interrupts==3)
for i=1,20 do wheel(left.rows[1],-1) end
assert(ui.actionOffset.Interrupts==30-visible and left.rows[visible].name.text=="Test30")
for i=1,20 do wheel(left.zone,1) end
assert(ui.actionOffset.Interrupts==0)
tab("DamageDone");tab("Actions")
assert(left.total==30 and ui.actionOffset.Dispels==0 and right.rows[1].name.text=="Test1")
-- A long name leaves the spells their part of the row. The tooltip has all of it.
local long=string.rep("很长的名字",5)
Data[3][5].combatSources[1].name=long
F.refresh(true)
local b=left.rows[1]
assert(b.name.text==long and b.tip:find("^"..long.."\n") and b.name.x+b.name.w<=b.with.x and b.with.x+b.with.total<=b.cells[1].x)
-- Counts of a real raid leave room for the first three spells of a member.
local list=Data[3][5].combatSources
list[1].name,list[1].totalAmount="Test1",7
Details[3][5].A1.combatSpells={{spellID=2139,totalAmount=3},{spellID=123,totalAmount=2},{spellID=5,totalAmount=1},{spellID=6,totalAmount=1}}
for i=2,30 do list[i].totalAmount=1 end
F.refresh(true)
assert(b.name.text=="Test1" and b.cells[1].text=="7" and words(b.with)=="3 · 2 · 1 · +1" and b.with.x+b.with.total<=b.start)
-- A small group has taller rows. One spell has its name there and needs no number of its own.
Zone,InstanceID="raid",2981
session(4,"月蚀女祭司",100,4)
Details[4][5].A3.combatSpells={{spellID=2139,totalAmount=2000}}
F.refresh(true);F.select(1);F.open("Actions")
assert(F.current.id==4 and left.total==4 and left.visible>=4 and not left.thumb.bar.shown and left.rows[1].h==40)
assert(words(left.rows[1].with)=="2,400 · 1,600" and words(left.rows[3].with)=="Spell 2139" and left.rows[3].tip=="Test3\nSpell 2139  2,000")
assert(left.rows[4].shown and not left.rows[5].shown and left.rows[4].y+left.rows[4].h<=a.h)
-- The old page names still open the shared page.
SlashCmdList.FOREVERLENS("")
F.open("Dispels")
assert(F.tab=="Actions" and a.shown)
F.open("Absorbs")
assert(F.tab=="HealingDone" and ui.variant.HealingDone=="Absorbs")
F.open("AvoidableDamageTaken")
assert(F.tab=="DamageTaken" and ui.variant.DamageTaken=="AvoidableDamageTaken")
F.open("Review")
assert(F.tab=="Overview" and F.sections.Overview.frame.shown)
F.open("HealingDone")
assert(F.tab=="HealingDone" and not ui.variant.HealingDone)

-- CASE An alarm needs proof: a key cast that hit someone or a long fight without a single dispel
setup()
local function fight(sid,encounter,size,seconds)
    session(sid,F.encounters[encounter].name,seconds,size)
    F.results[sid]={encounter=encounter,result="kill",size=size}
    F.refresh(true);F.select(1);F.open("Overview")
    assert(F.current.id==sid and F.current.encounter==encounter)
end
local function alarms()
    F.refresh(true)
    local list={}
    for i,alarm in ipairs(F.alarms(F.current)) do list[i]=alarm.name.." "..alarm.note end
    return table.concat(list,", ")
end
-- Pyroblast has to be interrupted. A count of zero does not say that one was cast.
fight(1,477,5,100)
Data[1][5].combatSources={}
assert(alarms()=="")
-- It hurt somebody else, it healed, it was your own: none of that shows a cast that got through.
Details[1][7].A1.combatSpells[1].spellID=17274
Details[1][0].A2.combatSpells[1].spellID=17274
Recaps[1][2].spellId=17274
tab("DamageTaken");assert(F.sections.Ranking.frame.detail.rows[1].name.text=="Spell 17274")
assert(alarms()=="")
local taken=Details[1][7].A2.combatSpells
taken[3]={spellID=17274,totalAmount=900}
assert(alarms()=="炎爆术 没有断住")
taken[3]=nil
assert(alarms()=="")
Recaps[3][3]={event="SPELL_DAMAGE",timestamp=95.3,spellId=17274,spellName="Pyroblast",amount=130,currentHP=160,sourceName="Eclipse"}
assert(alarms()=="炎爆术 没有断住")
-- The same cast in another fight is not a key cast.
F.results[1].encounter=476
assert(alarms()=="")
F.results[1].encounter=477
assert(alarms()=="炎爆术 没有断住")
-- Below the table of a party the overview names it. The page behind it has the answer.
tab("Overview")
local o=F.sections.Overview.frame
local party=o.layouts.party
local b,row=party.alarms[1],party.table.rows[5]
assert(party.shown and b.shown and words(b.line)=="炎爆术" and words(b.note)=="没有断住" and b.icon.tex.iconID==29274)
assert(b.y>=party.table.y+row.y+row.h and b.y+b.h<=o.h)
assert(b.tip:find("留打断给炎爆术",1,true) and not party.alarms[2].shown)
click(b)
local a=F.sections.Actions.frame
local left,right=a.Interrupts,a.Dispels
assert(F.tab=="Actions" and left.card.shown and words(left.card.line)=="炎爆术" and words(left.card.note)=="没有断住" and left.card.icon.tex.iconID==29274)
assert(left.card.advice.text:find("留打断给炎爆术",1,true) and left.empty.text=="")
assert(not right.card.shown and right.rows[1].y<left.empty.y)
-- In a fight nothing is read, and what was known stays.
Combat=true;fire("PLAYER_REGEN_DISABLED")
local reads=ApiCalls
tab("Overview")
assert(b.shown and ApiCalls==reads)
Combat=false;fire("PLAYER_REGEN_ENABLED")

-- Malignancy has to be cured. Only a complete list of a fight that took a minute can prove that nobody did.
fight(2,3349,20,60)
local kill=o.layouts.kill
assert(alarms()=="" and not kill.alarms[1].shown)
local dispels=Data[2][6]
local one=dispels.combatSources[1]
dispels.combatSources={}
assert(alarms()=="恶毒 驱散 0 次" and kill.alarms[1].shown and kill.dispels.note.text=="")
dispels.combatSources={one}
assert(alarms()=="" and not kill.alarms[1].shown)
one.totalAmount=SECRET
assert(alarms()=="")
dispels.combatSources,dispels.totalAmount={},3
assert(alarms()=="")
dispels.totalAmount=nil
BrokenMetric=6
assert(alarms()=="" and kill.dispels.note.text=="无数据")
BrokenMetric=nil
assert(alarms()=="恶毒 驱散 0 次")
Sessions[#Sessions].durationSeconds=59
assert(alarms()=="")
Sessions[#Sessions].durationSeconds=nil
for _,metric in pairs(Data[2]) do metric.durationSeconds=nil end
assert(alarms()=="" and not F.current.duration)
Sessions[#Sessions].durationSeconds=100
assert(alarms()=="恶毒 驱散 0 次")
-- A segment that never had a single number proves nothing either.
session(6,F.encounters[3349].name,100,20)
for _,metric in pairs(Data[6]) do metric.combatSources={} end
F.results[6]={encounter=3349,result="kill",size=20}
F.refresh(true);F.select(1)
assert(F.current.id==6 and alarms()=="" and not kill.alarms[1].shown)
table.remove(Sessions)

-- Both at once, in a raid and in a small group.
for i,size in ipairs({40,5,6}) do
    local sid=2+i
    fight(sid,3346,size,200)
    Data[sid][6].combatSources={}
    Recaps[2][1].spellId=1269546
    assert(alarms()=="尖啸 没有断住, 解诅咒 驱散 0 次")
    local layout=size<=6 and party or kill
    local first,second=layout.alarms[1],layout.alarms[2]
    assert(layout.shown and first.shown and second.shown and words(second.line)=="解诅咒" and words(second.note)=="驱散 0 次")
    assert(second.y+second.h<=o.h and (second.y>=first.y+first.h or second.x>=first.x+first.w))
    click(second)
    assert(left.card.shown and right.card.shown and left.rows[1].y>=left.card.y+left.card.h)
end

-- CASE The proof of a key cast is read while the client still has the fight, not when somebody looks
Zone,InstanceID="party",329
setup()
local name=F.encounters[477].name
Combat=true;fire("PLAYER_REGEN_DISABLED")
fire("ENCOUNTER_START",477,name,1,5)
advance(100)
session(1,name,100,5)
Details[1][7].A2.combatSpells[3]={spellID=17274,totalAmount=900}
fire("ENCOUNTER_END",477,name,1,5,1)
Combat=false;fire("PLAYER_REGEN_ENABLED")
advance(10)
assert(F.history[1].id==1 and F.history[1].result=="kill" and not (F.ui.root and F.ui.root.shown))
-- The next instance clears the meter before the report was opened.
Sessions,Data,Details={},{},{}
fire("DAMAGE_METER_RESET");advance(7)
F.open("Overview")
local alarm=F.sections.Overview.frame.layouts.party.alarms[1]
assert(F.current.id=="kept1" and alarm.shown and words(alarm.line)=="炎爆术" and words(alarm.note)=="没有断住")
click(alarm)
assert(F.sections.Actions.frame.Interrupts.card.shown)
-- Both sides of the enemy view were saved, including other members' hits.
tab("DamageTaken")
local d=F.sections.Ranking.frame.detail
assert(words(d.who)=="Test1" and d.rows[1].shown and d.rows[1].name.text=="星辰坠落" and not d.rows[3].shown)
click(F.sections.Ranking.frame.rows[2])
assert(words(d.who)=="Test2 我" and d.rows[3].name.text=="Spell 17274")

-- CASE Partial or absent data never becomes a fabricated figure, bar, timestamp or member name
setup()
raidSession(1,100,5)
Data[1][0].combatSources[4].totalAmount=SECRET
Data[1][9].combatSources[1].deathTimeSeconds=SECRET
Data[1][9].combatSources[2].deathRecapID=nil
Data[1][9].combatSources[3].deathTimeSeconds=nil
BrokenMetric=2
F.refresh(true);F.open("DamageDone")
local u=F.ui
local r=F.sections.Ranking.frame
assert(F.current.stats.DamageDone.partial and r.rows[4].shown and not r.rows[5].shown)
assert(r.rows[1].cells[1].text=="—" and r.rows[1].cells[2].text=="5,000" and words(r.detail.sum)=="5,000 · 秒伤 50" and r.rows[1].bar.shown)
-- One mark in the header says that something is missing. Its tooltip says what.
local head=u.report
assert(head.flag.shown and head.flag.caption.text=="数据不全" and head.flag.tip=="伤害  ·  部分数据\n治疗  ·  无数据\n阵亡  ·  部分数据" and head.flag.x>=head.name.x+head.name.w)
assert(not head.badge.shown and head.face.tex.iconID:find("RaidFaces") and not head.sub.text:find("人"))
head.flag.scripts.OnEnter(head.flag)
assert(GameTooltip.owner==head.flag and GameTooltip.shown and GameTooltip.text==head.flag.tip)
head.flag.scripts.OnLeave(head.flag)
assert(not GameTooltip.shown)
tab("HealingDone")
assert(not r.rows[1].shown and r.empty.text=="无数据" and not r.detail.shown)
tab("Actions")
assert(F.sections.Actions.frame.Interrupts.rows[1].shown and words(F.sections.Actions.frame.Interrupts.head.figures)=="15,000")
tab("Deaths")
local v=F.sections.Deaths.frame
local stats=F.current.stats.Deaths
assert(stats.partial and words(v.strip.line)==stats.pending.." 条阵亡记录待核实" and head.tabs.Deaths.count.text==tostring(stats.total))
for i,row in ipairs(stats.rows) do
    local b=v.roll.rows[i]
    assert(b.shown and b.time.text==(row.time and F.time(row.time) or "—"))
    if row.unconfirmed then assert(b.hit.text=="待核实" and b.share.text=="" and not b.track.shown and not b.gauge.shown) end
end
local marks=0
for _,mark in ipairs(v.lane.marks) do if mark.shown then marks=marks+1 end end
local timed=0
for _,row in ipairs(stats.rows) do if row.time then timed=timed+1 end end
assert(marks==timed and marks<#stats.rows and not v.lane.band.shown)
-- The table of a small group: a dash for what is unknown, for the member whose damage was withheld too.
tab("Overview")
local o=F.sections.Overview.frame
local t=o.layouts.party.table
local function unknown(cell) return cell.text.text=="—" and not cell.bar.shown and not cell.track.shown end
assert(o.layouts.party.shown and t.rows[5].name.text=="Test4" and unknown(t.rows[5].cells[1]) and t.rows[1].cells[1].text.text=="50")
for _,b in ipairs(t.rows) do assert(not b.shown or unknown(b.cells[2])) end
assert(t.rows[5].cells[7].text.text=="—" and t.rows[1].cells[7].note.text=="" and t.rows[2].cells[7].note.text=="待核实")
assert(t.totals[1].text=="—" and t.totals[2].text=="—" and t.totals[5].text=="15,000")
-- Two deaths have no time and one no recap. None of them is called the first, and nothing looks fine.
local function told() local r=F.verdict(F.current);return r.count,r.tone,r.when,r.who and r.who.name end
local count,tone,when,who=told()
assert(count=="1 条阵亡记录待核实" and tone=="gold" and not when and not who and not F.current.review.first)
Data[1][9].combatSources[2].deathRecapID=2
F.refresh(true)
count,tone,when,who=told()
assert(count=="最先阵亡" and tone=="gold" and when=="01:04" and who=="Test2")
Data[1][9].combatSources[2]=nil
Data[1][9].combatSources[3]=nil
F.refresh(true)
count,tone,when,who=told()
assert(#F.current.stats.Deaths.rows==1 and count=="阵亡记录不完整" and tone=="gold" and not when and not who)
-- The columns of a raid follow the same rule, and an empty list tells unknown from none.
raidSession(2,100,9)
Data[2][0].combatSources[4].totalAmount=SECRET
Data[2][9].combatSources[1].deathRecapID=nil
Data[2][6].combatSources={}
F.refresh(true);F.select(1);tab("Overview")
local k=o.layouts.kill
assert(F.current.id==2 and not o.layouts.party.shown and words(k.damage.head.figures)=="—" and k.damage.rows[8].shown and not k.damage.rows[9].shown)
assert(words(k.healing.head.figures)=="—" and not k.healing.rows[1].shown and k.healing.note.text=="无数据")
assert(words(k.dispels.head.figures)=="0" and not k.dispels.rows[1].shown and k.dispels.note.text=="")
assert(words(k.head.figures)=="2 / 9 人 · 1 待核实" and k.falls[1].hit.text=="待核实")
F.current=nil;F.draw()
local first=F.sections.Start.frame
assert(first:IsVisible() and u.pageSub.text==F.zones["2981"].name and not o:IsVisible() and not head.shown)

-- CASE The log note opens over any page by either command, holds the only two addresses and changes nothing
setup()
local u,cmd=F.ui,SlashCmdList.FOREVERLENS
F.open("report")
local first=F.sections.Start.frame
click(first.guide)
assert(u.view=="guide" and u.journal.shown)
click(u.nav.settings)
assert(u.view=="settings" and u.settings.more.caption.text=="日志文件" and not u.settings.more.tip)
click(u.settings.more)
local note=u.desktop
assert(u.menu=="desktop" and note.catcher.shown and u.view=="settings" and not u.journal.shown and u.settings:IsVisible())
assert(note.state.text==F.logLabel())
-- Where the file is, how it starts and stops, whose names are in it, and what can read it.
local wanted={"_forever_/Logs/WoWCombatLog*.txt","离开 5 分钟后停止","/combatlog 开始，再输一次停止","角色名","站位回放","国内网盘","Windows 安装包"}
local found,bottom=0,0
for _,region in ipairs(UIObjects) do
    if region.parent==note and region.kind=="text" and region.shown then
        assert(region.x>=0 and region.x+region.w<=note.w and region.y+region.h<=note.h,region.text)
        for _,text in ipairs(wanted) do
            if region.text:find(text,1,true) then found=found+1; assert(region.y>=bottom,text); bottom=region.y+region.h end
        end
    end
end
assert(found==#wanted and #note.links==2)
-- Opened this way it only informs: no field has the keyboard and nothing is marked.
for i,link in ipairs(F.links) do
    local row=note.links[i]
    assert(row.name.text==link.name and row.edit.kind=="EditBox" and row.edit.text==link.url and not row.edit:HasFocus() and not row.edit.selected)
    assert(row.field.y+row.field.h<=note.h and row.edit.w>=#link.url*6)
end
assert(not note.hint.shown)
click(note.catcher)
assert(not u.menu and u.view=="settings")
cmd("guide 3349")
cmd("desktop");cmd("desktop")
assert(u.menu=="desktop")
click(note.catcher)
assert(u.view=="guide" and u.book.boss.encounter==3349 and not u.menu)
click(u.nav.report);assert(F.sections.Start.frame.shown)
for _,name in ipairs({"桌面端","logs","日志","LOGS"}) do
    cmd(name);assert(u.menu=="desktop" and u.view=="report")
    click(note.catcher);assert(not u.menu)
end
cmd("logs")
click(u.close)
assert(not u.root.shown and not u.menu)
cmd("desktop")
assert(u.root.shown and u.menu=="desktop" and u.view=="home")
click(note.catcher)
-- It opens in a fight as well and only repeats the state of the log.
Combat=true;fire("PLAYER_REGEN_DISABLED")
local objects,reads=#UIObjects,ApiCalls
cmd("logs")
assert(u.menu=="desktop" and note.state.text==F.logLabel())
cmd("theme");cmd("theme");click(u.close)
assert(ApiCalls==reads and #UIObjects==objects and not Logging and #LogWrites==0)
Combat=false;fire("PLAYER_REGEN_ENABLED")
Zone,InstanceID="raid",2981
fire("ZONE_CHANGED_NEW_AREA")
cmd("logs")
assert(Logging and note.state.text=="记录中" and #LogWrites==1)
-- No other page, tooltip or chat line of the whole addon has an address. The words GitHub and NGA
-- stand on the buttons and in the two rows, and nowhere else.
F.showDemo()
for _,key in ipairs(F.tabs) do tab(key) end
click(u.nav.loot);click(u.nav.guide)
cmd("home");cmd("settings");F.pages.intro.open(true);cmd("help")
local fields,named={[note.links[1].edit]=true,[note.links[2].edit]=true},{}
for _,link in ipairs(F.links) do named[link.name]=true end
for _,region in ipairs(UIObjects) do
    local text=((region.text or "").." "..(region.tip or "")):lower()
    if not fields[region] then
        assert(not text:find("http",1,true) and not text:find("www.",1,true) and not text:find("下载",1,true),text)
        assert(named[region.text or ""] or not text:find("github",1,true) and not text:find("nga",1,true),text)
    end
end
local logs=0
for _,line in ipairs(Chats) do
    assert(not line:lower():find("http",1,true) and not line:lower():find("github",1,true))
    if line:find("/fl logs",1,true) then logs=logs+1 end
end
assert(logs==1)

-- CASE English log note is complete, fits its box and holds one address
setup()
local u,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("desktop")
local note=u.desktop
assert(u.menu=="desktop" and note.state.text=="Waiting for instance")
local wanted={"_forever_/Logs/WoWCombatLog*.txt","stops 5 minutes after you leave","/combatlog to start and again to stop","names everyone in the group","position replay","Windows installer"}
local found,bottom=0,0
for _,region in ipairs(UIObjects) do
    if region.parent==note and region.kind=="text" and region.shown then
        assert(region.x>=0 and region.x+region.w<=note.w and region.y+region.h<=note.h,region.text)
        for _,text in ipairs(wanted) do
            if region.text:find(text,1,true) then found=found+1; assert(region.y>=bottom,text); bottom=region.y+region.h end
        end
    end
end
-- The thread is in Chinese, so nobody here is sent to it.
assert(found==#wanted and #note.links==1 and note.links[1].edit.text==F.links[1].url)
cmd("settings")
assert(u.settings.more.caption.text=="Log files" and not u.settings.more.tip)
F.showDemo()
for _,key in ipairs(F.tabs) do tab(key) end
click(u.nav.loot);click(u.nav.guide)
cmd("guide 3341")
cmd("home");F.pages.intro.open(true);cmd("logs");cmd("help")
assert(u.menu=="desktop" and #LogWrites==0)
for _,region in ipairs(UIObjects) do
    local text=((region.text or "").." "..(region.tip or "")):lower()
    if region~=note.links[1].edit then
        for _,word in ipairs({"http","www.","nga ","download"}) do assert(not text:find(word,1,true),text) end
        assert(region.text=="GitHub releases" or not text:find("github",1,true),text)
    end
end
for _,line in ipairs(Chats) do
    for _,word in ipairs({"http","github"}) do assert(not line:lower():find(word,1,true)) end
end

-- CASE Header controls keep their places at every fight count and nothing outside the bench is masked
raidSession(1,90,15)
setup()
F.openGuide("",true)
F.open("home")
F.open("raids")
F.open("settings")
F.open("desktop")
F.open("lab")
F.open("report")
local u=F.ui
local head=u.report
click(head.all)
click(u.nav.loot);click(u.nav.guide);click(u.nav.report)
for _,key in ipairs(F.tabs) do tab(key) end
-- The ribbon and curved surfaces share a sheet. No texture masks, even on the bench.
for _,obj in ipairs(UIObjects) do assert(obj.kind~="mask" and not obj.mask) end
assert(u.close.x+u.close.w==u.root.w-16 and u.theme.x+u.theme.w+4==u.close.x)
assert(u.logButton.x+u.logButton.w+4==u.theme.x and u.logDot.w==6 and u.logDot.h==6)
assert(u.stage.x==u.mark.x+u.mark.w+20 and u.stage.x+u.stage.w==u.root.w-16 and u.desk.y+u.desk.h<u.root.h)
assert(head.x==52 and head.y==0 and u.desk.y>=head.y+head.h and u.desk.x==u.stage.x)
local y=u.mark.y+u.mark.h
for _,id in ipairs({"evening","report","guide","loot","best","talents","desktop","settings"}) do
    local b=u.nav[id]
    assert(b.y>y and b.x+b.w<u.stage.x and b.glyph and b.caption.text~="")
    y=b.y+b.h
end
assert(u.nav.report.line.shown and not u.nav.loot.line.shown and not u.state.shown and not u.pageTitle.shown)
local x
for _,key in ipairs(F.tabs) do
    local b=head.tabs[key]
    assert(b.x==math.floor(b.x) and b.w==math.floor(b.w) and (not x or x+2==b.x) and b.y==74 and b.h==30)
    x=b.x+b.w
end
-- The mana page is the last tab. The word of the first one stands on the edge of the page.
assert(head.mana.x==x+2 and head.mana.caption.text=="回蓝")
x=head.mana.x+head.mana.w
assert(head.tabs.Overview.x+head.tabs.Overview.caption.x==16 and x<head.variants.HealingDone.x and x<head.variants.DamageTaken.x)
assert(head.variants.DamageTaken.x+head.variants.DamageTaken.width==head.w-16)
-- One fight: nothing to page through, so the pager leaves and refresh moves beside the list.
assert(not head.newer.shown and not head.older.shown and not head.count.shown and head.reload.shown)
assert(head.all.x+head.all.w==head.w-16 and head.reload.x+head.reload.w+4==head.all.x)
local room=head.sub.w
raidSession(2,90,15)
F.refresh(true)
assert(head.newer.shown and head.older.shown and head.count.text=="第 2 / 2 场" and head.sub.w<room)
assert(head.reload.x+head.reload.w<head.older.x and head.older.x+head.older.w<=head.count.x)
assert(head.count.x+head.count.w<=head.newer.x and head.newer.x+head.newer.w+4==head.all.x)
assert(head.name.x+head.name.w<head.badge.x and head.x+head.badge.x+head.badge.w<=u.logButton.x)
assert(not head.newer.enabled and head.older.enabled)
click(head.older)
assert(head.count.text=="第 1 / 2 场" and head.newer.enabled and not head.older.enabled and F.current.id==1)
F.showDemo()
assert(not head.newer.shown and not head.older.shown and not head.all.shown and not head.reload.shown and u.state.shown)
assert(u.state.x+u.state.w+6==u.logButton.x and head.sub.w>room and u.lock.text=="示例数据")
click(u.state)
assert(head.newer.shown and head.older.shown and head.all.shown and not u.state.shown and F.current.id==1 and u.lock.text=="")

-- CASE Consistent duration, reported totals and unreadable middle rows
setup()
raidSession(52,90,5)
local metrics=Data[52]
for _,r in ipairs(metrics[0].combatSources) do r.amountPerSecond=nil end
metrics[0].durationSeconds=120
metrics[9].durationSeconds=40
metrics[8].durationSeconds=50
metrics[0].combatSources[2]=SECRET
metrics[0].totalAmount=15000
metrics[8].totalAmount=5000
metrics[2].totalAmount=15000
F.refresh(true)
local s=F.current
assert(s.duration==90, "a supplementary metric changed the session duration")
local damage=s.stats.DamageDone
assert(damage.partial and #damage.rows==4 and damage.rows[2].name=="Test3")
assert(math.abs(damage.rows[1].rate-5000/90)<.001)
assert(damage.total==11000 and damage.reported==15000)
-- An incomplete metric has no team total, so nobody gets a share of it.
assert(s.stats.AvoidableDamageTaken.partial and not F.kit.total(s,"AvoidableDamageTaken") and not F.kit.total(s,"DamageDone"))
assert(not s.stats.HealingDone.partial and s.stats.HealingDone.total==15000 and F.kit.total(s,"HealingDone")==15000)
F.open("DamageDone")
local ui=F.ui
local head,r=ui.report,F.sections.Ranking.frame
assert(r.rows[1].cells[1].text=="—" and r.rows[4].shown and not r.rows[5].shown and r.rows[1].cells[3].text=="56")
-- One tag says that numbers are missing. Its tooltip puts what is listed beside what the game reported.
assert(head.flag.shown and head.flag.caption.text=="数据不全")
head.flag.scripts.OnEnter(head.flag)
assert(GameTooltip:IsOwned(head.flag) and GameTooltip.text=="伤害  ·  11.0k / 15.0k\n可躲避  ·  15.0k / 5,000")
head.flag.scripts.OnLeave(head.flag)
assert(not GameTooltip.shown)
assert(words(r.detail.sum)=="5,000 · 秒伤 56" and not r.detail.figures.DamageDone.enabled and r.detail.figures.HealingDone.enabled)
variant("DamageTaken",1)
tab("DamageTaken")
assert(r.rows[1].cells[1].text=="33.3%" and words(r.detail.sum)=="33.3% · 5,000")
variant("DamageTaken",2)
assert(r.rows[1].cells[1].text=="—" and words(r.detail.sum)=="5,000" and not r.rows[1].tip:find("%",1,true))
tab("Overview")
-- Five people share one table. What the client did not say about a member is unknown there, not zero.
local o=F.sections.Overview.frame
local t=o.layouts.party.table
assert(t:IsVisible() and t.rows[1].cells[1].text.text=="56" and t.rows[5].name.text=="Test2" and not t.rows[6].shown)
assert(t.rows[5].cells[1].text.text=="—" and not t.rows[5].cells[1].track.shown and t.rows[5].cells[2].text.text=="44")
for n,b in ipairs(t.heads) do assert((b.caption.color[3]==head.flag.caption.color[3])==(n==1 or n==4)) end
assert(t.heads[1].caption.text=="秒伤" and t.totals[1].text=="—" and t.heads[2].caption.text=="秒疗" and t.totals[2].text=="167" and head.flag.shown)

-- CASE Sparse source and spell lists keep visible results after a hole
raidSession(53,100,6)
Data[53][0].combatSources[4]=nil
local spells=Details[53][0].A1.combatSpells
for i=1,6 do spells[i]={spellID=i,totalAmount=i*100} end
spells[4]=nil
setup()
F.open("DamageDone")
local metric=F.current.stats.DamageDone
local r=F.sections.Ranking.frame
local d=r.detail
assert(metric.partial and #metric.rows==5 and metric.rows[5].name=="Test6")
assert(metric.total==18000 and r.rows[1].cells[1].text=="—" and r.rows[5].name.text=="Test6" and not r.rows[6].shown)
assert(d.rows[1].name.text=="Spell 6" and d.rows[1].share.text=="10.0%" and d.rows[1].total.text=="600")
assert(d.rows[5].name.text=="Spell 1" and d.rows[5].share.text=="1.7%" and math.abs(d.rows[1].bar.w-d.rows[1].track.w*.1)<.001)
-- What the five spells leave open is one line at the end. It is never added to a spell.
assert(d.rows[6].name.text=="其他" and d.rows[6].total.text=="4,300" and d.rows[6].share.text=="71.7%")
assert(d.total==6 and not d.rows[7].shown and not d.rows[6].icon.tex.shown and not d.rows[6].tip:find("#",1,true))

-- CASE English no mixed units for rates, late fallback duration or conflicting spells
setup()
raidSession(12,90,5)
Sessions[1].durationSeconds=nil
for _,data in pairs(Data[12]) do data.durationSeconds=nil end
local rows=Data[12][0].combatSources
rows[1].amountPerSecond=nil
rows[2].amountPerSecond=90
rows[3].amountPerSecond=0
Details[12][0].A2.combatSpells[1].totalAmount=8000
F.refresh(true)
F.open("DamageDone")
local ui=F.ui
local r=F.sections.Ranking.frame
local d=r.detail
assert(r.rows[1].name.text=="Test2" and r.rows[1].cells[3].text=="90" and r.rows[1].cells[2].text=="4,000" and r.per.text=="DPS")
assert(r.rows[1].cells[1].text=="26.7%" and r.rows[1].bar.shown and r.rows[3].bar.shown)
-- Two members have no rate at all. They are listed last, with no bar and no invented figure.
assert(r.rows[4].name.text=="Test1" and r.rows[4].cells[3].text=="—" and not r.rows[4].bar.shown and r.rows[4].cells[2].text=="5,000")
assert(r.rows[5].name.text=="Test3" and r.rows[5].cells[3].text=="—" and not r.rows[5].bar.shown)
assert(words(d.who)=="Test2 Me" and words(d.sum)=="26.7% · 4,000 · DPS 90")
-- Her spells add up to more than her total. Each is a share of what they add up to.
assert(d.rows[1].share.text=="83.3%" and d.rows[1].bar.shown and math.abs(d.rows[1].bar.w-d.rows[1].track.w*8/9.6)<.001 and d.rows[1].total.text=="8,000")
assert(not d.answer.shown and d.figures.HealingDone.label.text=="HPS" and d.column.text=="Ability  ·  Partial")
tab("Overview")
local o=F.sections.Overview.frame
local t=o.layouts.party.table
-- Without a length the team has a total and no rate. Nothing calls one the other.
assert(t.totals[1].text=="—" and t.totals[2].text=="—" and t.totals[3].text=="15.0k" and ui.report.sub.text=="Hyjal Summit  ·  Length —  ·  21:42")
assert(t.heads[1].caption.text=="DPS" and t.rows[1].name.text=="Test2" and t.rows[1].cells[1].text.text=="90")
assert(t.rows[4].name.text=="Test1" and t.rows[4].cells[1].text.text=="—" and not t.rows[4].cells[1].bar.shown)
tab("DamageDone")
for _,row in ipairs(rows) do row.amountPerSecond=nil end
F.refresh(true)
assert(r.rows[1].name.text=="Test1" and r.rows[1].cells[2].text=="5,000" and r.rows[1].cells[3].text=="" and r.per.text=="")
assert(words(d.who)=="Test1" and words(d.sum)=="33.3% · 5,000" and r.rows[1].bar.w==r.rows[1].reach)
assert(d.figures.DamageDone.label.text=="Damage" and words(d.figures.DamageDone.value)=="5,000")
Data[12][2].durationSeconds=100
F.refresh(true)
assert(F.current.duration==100 and F.current.stats.DamageDone.rows[1].rate==50)
assert(r.per.text=="DPS" and r.rows[1].cells[3].text=="50" and words(d.sum)=="33.3% · 5,000 · DPS 50")
tab("Overview")
assert(t.totals[1].text=="150" and t.totals[2].text=="150" and t.heads[2].caption.text=="HPS")
assert(ui.report.sub.text=="Hyjal Summit  ·  Length 01:40  ·  21:42" and t.rows[1].name.text=="Test1" and t.rows[1].cells[1].text.text=="50")

-- CASE Unconfirmed death rows never inflate confirmed totals
setup()
raidSession(14,100,10)
Data[14][9].combatSources[2].classFilename="HUNTER"
Recaps[2][1].currentHP,Recaps[2][1].overkill=250,-1
F.refresh(true);F.open("Deaths")
local ui=F.ui
local data=F.current.stats.Deaths
assert(data.partial and data.pending==1 and #data.rows==3 and data.total==2)
local v=F.sections.Deaths.frame
local rows=v.roll.rows
assert(rows[2].hit.text=="待核实" and rows[1].hit.text=="Starfall" and rows[3].shown)
-- What killed people is counted from confirmed deaths only.
assert(words(v.causes[1].line)=="Starfall 2" and v.causes[1].tip=="Starfall\nTest1、Test3" and not v.causes[2].shown)
click(rows[2])
assert(words(v.detail.who)=="Test2 我 01:04 待核实 · 可能是假死" and not v.detail.answer.shown)
local gold,red=0,0
for i,mark in ipairs(v.lane.marks) do
    if mark.shown and i~=ui.selected then
        if F.current.stats.Deaths.rows[i].unconfirmed then gold=gold+1 else red=red+1 end
    end
end
assert(gold==0 and red==2 and ui.report.tabs.Deaths.count.text=="2")
tab("Overview")
local k=F.sections.Overview.frame.layouts.kill
assert(k.head.caption.text=="阵亡" and words(k.head.figures)=="2 / 10 人 · 1 待核实")
assert(k.falls[2].hit.text=="待核实" and k.falls[2].name.text=="Test2")
-- The record is marked where it is listed. It does not make the whole report incomplete.
assert(not ui.report.flag.shown)
tab("DamageDone")
local d=F.sections.Ranking.frame.detail
click(F.sections.Ranking.frame.rows[2])
-- The count of deaths is unknown while a record is unconfirmed. The link to the record remains.
assert(words(d.who)=="Test2 我" and words(d.figures.Deaths.value)=="01:04 待核实" and d.figures.Deaths.enabled)
-- None at all needs a complete list: not with a Feign Death alone, and not with a record that cannot be read.
local list=Data[14][9].combatSources
for _,case in ipairs({{{list[2]},"1 待核实","1 条阵亡记录待核实"},{{SECRET},"—","阵亡记录不完整"},{{},"0 / 10 人","无人阵亡"}}) do
    Data[14][9].combatSources=case[1]
    F.refresh(true);tab("Overview")
    assert(words(k.head.figures)==case[2],words(k.head.figures))
    tab("Deaths")
    assert(words(v.strip.line)==case[3],words(v.strip.line))
end
click(ui.close)
start("月蚀女祭司");advance(60);session(15,"月蚀女祭司",60,10)
Data[15][9].combatSources[2].classFilename="HUNTER"
Recaps[2][1].currentHP,Recaps[2][1].overkill=250,-1
finish("月蚀女祭司",1);advance(1)
assert(ui.glance.tiles[3].label.text=="阵亡" and ui.glance.tiles[3].value.text=="2")

-- CASE The card of a member reads the same figures as the table of a small group and never calls a feigned death a death
setup()
Zone,InstanceID="raid",2981
session(1,"月蚀女祭司",100,5)
local list=Data[1][9].combatSources
-- The hunter feigns at one minute. The recap shows a hit that left health.
list[3]=nil
list[1].classFilename="HUNTER"
Recaps[1][1].overkill,Recaps[1][1].currentHP=-1,250
F.refresh(true);F.open("report")
local ui=F.ui
local t=F.sections.Overview.frame.layouts.party.table
local function table_(i,n) return t.rows[i].cells[n].text.text end
assert(t:IsVisible() and table_(1,7)=="—" and table_(2,7)=="1" and table_(3,7)=="0")
assert(ui.report.tabs.Deaths.count.text=="1")
tab("DamageDone")
local r=F.sections.Ranking.frame
local d=r.detail
local n=d.figures
local function tone(region) return string.format("%.2f %.2f %.2f",region[1],region[2],region[3]) end
-- The time of a death has its own colour, and one that waits for confirmation another.
local function when() local word;for _,w in ipairs(n.Deaths.value.words) do if w.shown and w.text:find("^%d%d:") then word=w end end;return tone(word.color) end
click(r.rows[2])
assert(words(n.Deaths.value)=="Starfall 01:04" and n.Deaths.enabled)
local red=when()
click(r.rows[1])
assert(words(n.Deaths.value)=="01:02 待核实" and n.Deaths.enabled and when()~=red)
-- The link leads to that record.
click(n.Deaths)
assert(F.tab=="Deaths" and words(F.sections.Deaths.frame.detail.who)=="Test1 01:02 待核实 · 可能是假死")
tab("DamageDone")
click(r.rows[3])
assert(words(n.Deaths.value)=="0" and not n.Deaths.enabled)
-- Later the hunter really falls. That record counts, wherever it stands in the list.
list[3]={sourceGUID="A1",name="Test1",classFilename="HUNTER",totalAmount=1,deathRecapID=77,deathTimeSeconds=80}
Recaps[77]={{event="SPELL_DAMAGE",timestamp=100,spellId=5,spellName="Smash",amount=90,overkill=10,currentHP=80}}
F.refresh(true);click(r.rows[1])
assert(words(n.Deaths.value)=="Smash 01:20" and when()==red and n.Deaths.enabled and ui.report.tabs.Deaths.count.text=="2")
-- Someone who healed nobody has 0, as in the table. An amount that was withheld leaves only its owner unknown.
Data[1][2].combatSources={Data[1][2].combatSources[1],Data[1][2].combatSources[2]}
F.refresh(true);click(r.rows[4])
assert(words(d.who)=="Test4" and words(n.HealingDone.value)=="0" and not n.HealingDone.enabled)
Data[1][2].combatSources[2].totalAmount=SECRET
F.refresh(true);tab("Overview")
assert(table_(1,2)=="50" and table_(2,2)=="—" and table_(4,2)=="—")
tab("DamageDone")
for i,want in ipairs({"50","—","—","—"}) do
    click(r.rows[i])
    assert(words(n.HealingDone.value)==want and n.HealingDone.enabled==(want=="50"),i..words(n.HealingDone.value))
end
-- The page's own figure is never missing from its card.
Data[1][0].combatSources[4].totalAmount=SECRET
F.refresh(true);click(r.rows[1])
assert(F.current.stats.DamageDone.partial and words(d.sum)=="5,000 · 秒伤 50" and words(n.DamageDone.value)=="50" and not n.DamageDone.enabled)

-- CASE An empty list of avoidable damage is unknown, because the game does not track it everywhere
setup()
Zone,InstanceID="raid",2981
session(1,"月蚀女祭司",100,9)
local empty=Data[1][8].combatSources
Data[1][8].combatSources={}
F.refresh(true);F.open("report")
local ui=F.ui
local o=F.sections.Overview.frame
local k=o.layouts.kill
assert(words(k.avoid.head.figures)=="—" and k.avoid.note.text=="无数据" and not k.avoid.rows[1].shown)
-- Nothing of this fight is missing, so the header does not say so. The other empty lists stay a certain 0.
assert(not ui.report.flag.shown)
Data[1][5].combatSources={}
F.refresh(true)
assert(words(k.interrupts.head.figures)=="0" and k.interrupts.note.text=="" and not ui.report.flag.shown)
F.open("AvoidableDamageTaken")
assert(F.sections.Ranking.frame.empty.text=="无数据" and not F.sections.Ranking.frame.detail.shown)
-- One hit proves that this fight is tracked. Then nobody else was hit.
session(2,"月蚀女祭司",100,4)
Data[2][8].combatSources={}
F.refresh(true);F.select(1);tab("Overview")
local t=o.layouts.party.table
for i=1,4 do assert(t.rows[i].cells[4].text.text=="—" and not t.rows[i].cells[4].track.shown) end
Data[2][8].combatSources={empty[2]}
F.refresh(true)
for i,want in ipairs({"0","8,000","0","0"}) do assert(t.rows[i].cells[4].text.text==want) end
-- The glance card follows the same rule.
click(ui.close)
start("月蚀女祭司");advance(60);session(3,"月蚀女祭司",60,9);Data[3][8].combatSources={};finish("月蚀女祭司",1);advance(1)
assert(ui.glance.shown and ui.glance.tiles[4].label.text=="可躲避" and ui.glance.tiles[4].value.text=="—" and ui.glance.tiles[1].value.text=="45,000")

-- CASE One death is a death, and only among several is there a first
setup()
Zone,InstanceID="raid",2981
session(1,"月蚀女祭司",100,9)
local list=Data[1][9].combatSources
local second=table.remove(list,2)
table.remove(list,2)
F.refresh(true);F.open("report")
local k=F.sections.Overview.frame.layouts.kill
local function told() local r=F.verdict(F.current);return r.when.." "..r.count.." "..r.who.name.." "..r.hit.name end
assert(told()=="01:02 1 人阵亡 Test1 Starfall")
-- A record that may be a feigned death is no second death.
second.classFilename="HUNTER";Recaps[2][1].overkill,Recaps[2][1].currentHP=-1,250
list[2]=second
F.refresh(true)
assert(told()=="01:02 1 人阵亡 Test1 Starfall" and words(k.head.figures)=="1 / 9 人 · 1 待核实")
Recaps[2][1].overkill,Recaps[2][1].currentHP=10,80
F.refresh(true)
assert(told()=="01:02 最先阵亡 Test1 Starfall" and words(k.head.figures)=="2 / 9 人")

-- CASE English counts of one read as well as counts of many
setup()
Zone,InstanceID="raid",2981
session(1,"Priestess of the Eclipse",100,9)
local list=Data[1][9].combatSources
list[2],list[3]=nil,nil
F.refresh(true);F.open("report")
local k=F.sections.Overview.frame.layouts.kill
local r=F.verdict(F.current)
assert(r.when=="01:02" and r.count=="1 died" and words(k.head.figures)=="1 / 9")
list[1].deathRecapID=nil
F.refresh(true)
assert(F.verdict(F.current).count=="Unconfirmed deaths: 1" and words(k.head.figures)=="1 unconfirmed")
SlashCmdList.FOREVERLENS("status")
assert(Chats[#Chats]:find("Segments: 1",1,true))

-- CASE Resuming a paused log requires a deliberate action outside combat
Zone,InstanceID,Advanced="raid",2981,"0"
setup()
F.open("report")
local ui=F.ui
assert(Logging and F.ownLog and #LogWrites==1)
assert(ui.log.text=="记录中 · 无站位")
-- The start page says the same three times: it records, but without positions.
local first=F.sections.Start.frame
local auto,advanced=first.checks[2],first.checks[3]
assert(first.caption.text=="高级战斗日志未开启" and first.note.text=="日志里没有站位，桌面端回放不了")
assert(auto.value.text=="记录中 · 无站位" and not auto.fix.shown and advanced.value.text=="未开启" and advanced.fix.shown)
Logging=false
advance(2);SlashCmdList.FOREVERLENS("status")
assert(F.suppressed and not Logging and #LogWrites==1)
assert(ui.log.text=="已暂停记录" and auto.value.text=="已暂停记录" and auto.fix.shown and first.caption.text=="已暂停记录")
click(ui.logButton)
local box=ui.settings
assert(ui.view=="settings" and box.resume.shown and box.state.text=="" and box.switches.auto.on)
assert(not box.dot.shown and box.resume.y<box.switches.auto.y and box.resume.x+box.resume.w==box.switches.auto.x+box.switches.auto.w)
Combat=true; fire("PLAYER_REGEN_DISABLED")
assert(not box.resume.shown and box.state.text=="已暂停记录" and ui.view=="settings")
click(ui.nav.report);assert(not auto.fix.enabled and not advanced.fix.enabled);click(ui.nav.settings)
box.resume.scripts.OnClick(box.resume)
assert(not Logging and #LogWrites==1)
Combat=false; fire("PLAYER_REGEN_ENABLED");advance(2)
assert(box.resume.shown and not Logging and #LogWrites==1)
Advanced="1"
click(box.resume)
assert(Logging and F.ownLog and not F.suppressed and #LogWrites==2)
assert(not box.resume.shown and ui.log.text=="记录中" and box.state.text=="记录中")
click(ui.nav.report)
assert(auto.value.text=="记录中" and advanced.value.text=="已开启" and not auto.fix.shown and not advanced.fix.shown and first.caption.text=="记录中")
-- Outside, the log waits five minutes for a corpse run and then stops.
Zone="none";fire("ZONE_CHANGED_NEW_AREA")
assert(Logging and #LogWrites==2)
advance(299);assert(Logging)
advance(2)
assert(not Logging and #LogWrites==3)

-- CASE Search the journal by alternate name, ID or instance, including during combat
setup()
Combat,Restriction=true,true
local calls=ApiCalls
F.openGuide("",true)
local ui=F.ui
local j,book=ui.journal,ui.book
local field=j.search
local box=field.search
local objects=#UIObjects
assert(field.prompt.shown and not field.clear.shown and book.query=="" and j.rows[1].shown and not j.none.shown)
assert(field.x+field.w==ui.stage.w-12 and j.zones.x+j.zones.w+8==field.x)
box:SetText(" PriesTESS   of the Eclipse ")
assert(not field.prompt.shown and field.clear.shown and #book.matches==1 and j.rows[1].boss.encounter==3341 and not j.rows[2].shown)
-- Typed text takes the theme's text colour, and the field stops where its clear button starts.
assert(box.color[1]>.9 and box.x+box.w<=field.clear.x)
F.db.light=true;F.draw()
assert(box.color[1]<.3)
F.db.light=false;F.draw()
-- The list has no room for the instance, so a search result names it in the tooltip.
assert(j.rows[1].tip==j.rows[1].boss.name.."\n"..F.encounters[3341].zone.name)
-- The page beside the list never shows a boss that the search has left behind.
assert(book.boss.encounter==3341 and j.rows[1].chosen.shown and ui.tactics.title.text=="月蚀女祭司")
box:SetText("3349")
assert(j.rows[1].boss.encounter==3349 and not j.rows[2].shown and book.boss.encounter==3349 and ui.tactics.title.text=="荒野之王")
-- A wider search that still holds the chosen boss leaves it chosen.
box:SetText("海加尔峰")
assert(book.total==#F.zones["2981"].pages and j.rows[1].boss.encounter~=3349 and not j.rows[1].chosen.shown and book.boss.encounter==3349)
click(j.rows[1])
assert(book.boss==j.rows[1].boss and book.boss.encounter~=3349)
box:SetText("3349")
box:SetFocus()
box.scripts.OnEnterPressed(box)
assert(not box.focused and book.boss.encounter==3349 and j.rows[1].chosen.shown and ui.tactics.title.text=="荒野之王")
box:SetText("#2916")
assert(j.rows[1].boss.encounter==2916)
box:SetText("2761")
assert(j.rows[1].boss.encounter==2916)
box:SetText("The Baron")
assert(j.rows[1].boss.encounter==3355)
box:SetText("黑石深渊")
local depths=j.rows[1].boss.zone
assert(book.total==#depths.guide and book.total>#j.rows+3 and j.thumb.bar.shown and j.rows[#j.rows].shown)
for _,b in ipairs(j.rows) do assert(b.boss.zone==depths and b.tip:find("黑石深渊")) end
wheel(j.list,-1)
assert(book.offset==3)
local boss=j.rows[1].boss
click(j.rows[1])
assert(book.boss==boss and book.zone==depths and book.offset==3 and j.rows[1].chosen.shown and j.name.text==depths.name)
wheel(j.rows[4],-1);wheel(j.rows[4],-1);wheel(j.rows[4],-1)
assert(book.offset==book.total-#j.rows and j.rows[#j.rows].boss==depths.guide[#depths.guide])
box:SetText("%[")
assert(j.none.shown and not j.rows[1].shown and not j.thumb.bar.shown and book.boss==boss)
click(field.clear)
assert(box.focused and field.prompt.shown and not j.none.shown and j.rows[1].boss==depths.guide[1] and book.query=="")
box:SetText("寒嚎")
assert(book.total>=1 and j.rows[1].boss.zone~=depths)
-- Escape ends the search, and the list is that of the boss it found.
box.scripts.OnEscapePressed(box)
local barrow=F.encounters[3491].zone
assert(not box.focused and box.text=="" and book.boss.encounter==3491 and j.name.text==barrow.name and j.rows[1].boss==barrow.guide[1])
box:SetText("#")
assert(j.rows[1].boss==barrow.guide[1] and not j.none.shown)
-- The instance list starts a fresh visit: the query goes with it.
box:SetText("3341")
click(j.zones)
click(ui.zones.items[1])
assert(book.query=="" and box.text=="" and book.zone==F.guideZones[1] and book.boss==F.guideZones[1].guide[1])
assert(#UIObjects>objects and ApiCalls==calls)
click(ui.nav.loot);click(ui.nav.guide)
objects=#UIObjects
box:SetText("nothing matches this");box:SetText("");click(j.zones);click(ui.zones.items[2]);click(ui.nav.loot);click(ui.nav.guide)
assert(#UIObjects==objects and ApiCalls==calls and book.zone==F.guideZones[2])

-- CASE English journal matches Chinese names and clears queries on a fresh visit
setup()
F.openGuide("",true)
local ui=F.ui
local j,book=ui.journal,ui.book
local box=j.search.search
box:SetText("月蚀女祭司")
assert(j.rows[1].caption.text=="Priestess of the Eclipse" and j.rows[1].boss.encounter==3341)
click(j.rows[1])
assert(book.boss.encounter==3341 and book.query~="")
-- Loot and guides are one visit; the report is another.
click(ui.nav.loot)
assert(book.query~="" and not j.rows[2].shown and j.search.clear.shown)
click(ui.nav.report)
assert(book.query=="" and box.text=="")
click(ui.nav.guide)
assert(book.boss.encounter==3341 and j.rows[2].shown and j.search.prompt.shown and j.rows[book.boss.zone.guide[1]==book.boss and 1 or 2].shown)
box:SetText("eclipse")
click(ui.close)
assert(book.query=="" and not box.focused)
SlashCmdList.FOREVERLENS("guide")
assert(j.rows[2].shown and j.search.prompt.shown)
box:SetText("Shadowfang Keep")
assert(j.rows[1].boss.zone.key=="33" and book.total==#F.zones["33"].guide)
SlashCmdList.FOREVERLENS("guide 3349")
assert(book.query=="" and book.boss.encounter==3349 and j.rows[2].shown)

-- CASE A search that was left behind opens no other boss, although the client tells of a changed text a frame late
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
Late={}
setup()
F.loot={[3341]={8100},[3349]={8200}}
F.items={[8100]={70000,4,"月影法杖","Staff of the Moonshadow"},[8200]={70001,4,"荒野护符","Charm of the Wilds"}}
local cmd=SlashCmdList.FOREVERLENS
cmd("loot");frame()
local ui=F.ui
local j,p,book=ui.journal,ui.loot,ui.book
local box=j.search.search
local function look(page,text)
    if ui.view~=page then click(ui.nav[page]);frame() end
    box:SetText(text);frame()
    assert(#book.matches==1 and book.boss.encounter==3349 and not j.rows[2].shown)
end
-- The boss that was asked for beside the whole list, in the first frame and in every later one.
local function opened(page,encounter)
    for _=1,3 do
        assert(ui.view==page and book.boss.encounter==(encounter or 3341) and box:GetText()=="" and j.rows[2].shown)
        if page=="loot" then assert(p.title.text=="月蚀女祭司" and p.rows[1].itemID==8100 and not p.rows[1].found.shown) end
        frame()
    end
end
-- Asked for by name while the other page is being searched.
look("loot","荒野护符");cmd("guide 3341");opened("guide")
look("guide","荒野之王");cmd("loot 3341");opened("loot")
-- Asked for after the window was closed on a search: by the card of a kill, and from its report by either tab.
-- The guide of a boss that has just died goes on to the one ahead.
for i,way in ipairs({
    function(card) click(card.loot);opened("loot") end,
    function(card) click(card.open);frame();click(ui.nav.loot);opened("loot") end,
    function(card) click(card.open);frame();click(ui.nav.guide);opened("guide",3342) end,
}) do
    for n,left in ipairs({{"loot","荒野护符"},{"guide","荒野之王"}}) do
        look(left[1],left[2])
        click(ui.close);frame()
        local id=2*i+n
        start("月蚀女祭司");advance(60);session(id,"月蚀女祭司",60,20);finish("月蚀女祭司",1);advance(1);frame()
        assert(ui.glance.shown and F.current.id==id)
        way(ui.glance)
    end
end
-- Left for the report without closing the window.
look("loot","荒野护符");click(ui.nav.report);frame();click(ui.nav.loot);opened("loot")
-- Between the two pages the words stay, and each page answers them.
look("loot","荒野之王");click(ui.nav.guide)
for _=1,2 do assert(#book.matches==1 and book.boss.encounter==3349 and box:GetText()=="荒野之王" and not j.rows[2].shown);frame() end
-- A list that nobody searched stays where it was scrolled to.
local depths=F.zones["230"].shelf
F.openJournal("loot",depths[10]);frame()
wheel(j.list,-1);wheel(j.list,-1)
assert(book.offset==6)
click(ui.close);frame();cmd("loot");frame()
assert(book.offset==6 and book.boss==depths[10])

-- CASE Fight list in combat, a window that fits any screen and the scale controls
setup()
Zone,InstanceID="raid",2981
for id=1,14 do session(id,id%2==0 and "巴纳扎尔" or "荒野之王",90,12) end
F.refresh(true)
F.open("evening")
local ui=F.ui
local v,head=F.pages.evening.frame,ui.report
local all="[斯坦索姆]\n巴纳扎尔 — XXXXXXX\n[海加尔峰]\n荒野之王 — XXXXXXX"
assert(ui.view=="evening" and listed()==all and v.open.enabled and v.reload.enabled)
local reads=ApiCalls
Combat=true;fire("PLAYER_REGEN_DISABLED")
-- The list stays readable. Nothing opens and nothing is read before the fight is over.
click(entry(3))
assert(listed()==all and not v.open.enabled and not v.deaths.enabled and not v.reload.enabled and ApiCalls==reads and ui.view=="evening")
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(1)
assert(v.fight.index==3 and v.title.text=="巴纳扎尔" and v.open.enabled)
click(v.open)
assert(F.current.id==12 and ui.view=="report" and head.count.text=="第 12 / 14 场" and head.older.enabled and head.all.enabled)
click(ui.logButton)
local set=ui.settings
assert(ui.view=="settings" and set.zoom.text=="100%" and set.larger.enabled and set.smaller.enabled)
F.db.x,F.db.y=270,-170
UIParent:SetSize(512,310)
fire("DISPLAY_SIZE_CHANGED")
assert(ui.root.scale*ui.root.w<=490.01 and ui.root.scale*ui.root.h<=288.01)
assert((2*math.abs(ui.root.x)+ui.root.w)*ui.root.scale<=512)
assert((2*math.abs(ui.root.y)+ui.root.h)*ui.root.scale<=310)
assert(not set.larger.enabled and not set.smaller.enabled and set.zoom.text=="51%")
UIParent:SetSize(2048,1400)
fire("UI_SCALE_CHANGED")
assert(ui.root.scale==1 and set.larger.enabled and set.zoom.text=="100%")
assert(ui.root.x==270 and ui.root.y==170)
for i=1,7 do click(set.larger) end
assert(not set.larger.enabled and ui.root.scale==1.35 and set.zoom.text=="135%" and F.db.scale==1.35)
for i=1,13 do click(set.smaller) end
assert(not set.smaller.enabled and math.abs(ui.root.scale-.7)<.0001 and set.zoom.text=="70%")
click(set.reset)
assert(ui.root.scale==1 and set.larger.enabled and set.smaller.enabled and ui.root.x==0 and ui.root.y==0 and not F.db.x)
click(set.theme.items[2])
assert(F.db.light and set.theme.items[2].bg.shown and ui.view=="settings")
click(set.theme.items[1])
assert(not F.db.light and set.version.text:find("v"..F.version,1,true) and set.version.text:find("/flens",1,true))
-- A row that only names a control leaves the pointer to it. A row that does what its control does keeps it.
-- Two of them tell what their name does not: where nothing is recorded, and what the meter is for.
local taking,resting,told=0,0,0
for _,obj in ipairs(UIObjects) do
    if (obj.parent==set or obj.parent and obj.parent.parent==set) and obj.kind=="Button" and obj.w==set.log.w-8 then
        if obj.tip then told=told+1 end
        if obj.mouseEnabled==false then resting=resting+1; assert(not obj.enabled and not obj.scripts.OnClick)
        else taking=taking+1; assert(obj.enabled and obj.scripts.OnClick) end
    end
end
assert(resting==4 and taking==14 and told==2, resting.." "..taking.." "..told)
assert(set.switches.auto.tip==set.switches.auto.row.tip and set.switches.gameMeter.tip==set.switches.gameMeter.row.tip)
-- Like any page, Settings gives up its highlight when the user leaves.
local accent=ui.nav.settings.glyph.vertex[1]
click(ui.nav.report)
assert(not ui.menu and not set:IsVisible() and ui.nav.settings.glyph.vertex[1]~=accent)
click(ui.nav.settings)
assert(ui.view=="settings" and ui.nav.settings.glyph.vertex[1]==accent)
click(ui.nav.report);click(head.all)
assert(ui.view=="evening" and not ui.menu and ui.nav.settings.glyph.vertex[1]~=accent and ui.nav.evening.line.shown)

-- CASE English member shortcuts preserve identity after ranking changes and across the demo
Zone,InstanceID="raid",2981
session(0,"Priestess of the Eclipse",120,20)
session(1,"The Wild King",90,20)
setup();F.open("DamageDone")
local ui=F.ui
local head,r=ui.report,F.sections.Ranking.frame
local d=r.detail
click(head.older);click(r.rows[2])
local n=d.figures
assert(F.current.id==0 and words(d.who)=="Test2 Me" and F.tab=="DamageDone")
assert(n.DamageTaken.enabled and n.Deaths.enabled and words(n.DamageTaken.value)=="19.0k")
assert(n.DamageTaken.label.text==F.metric.DamageTaken.label)
click(n.DamageTaken)
assert(F.tab=="DamageTaken" and words(d.who)=="Test2 Me" and ui.selected==2 and not n.DamageTaken.enabled)
assert(not ui.variant.DamageTaken and head.variants.DamageTaken.items[1].bg.shown)
local person=Data[0][7].combatSources[2]
person.totalAmount=1
Details[0][7].A2.combatSpells={{spellID=123,totalAmount=1}}
F.refresh(true)
-- The member fell to the bottom of the table. The selection follows and stays in view.
assert(F.current.id==0 and ui.offset==0 and ui.selected==20 and words(d.who)=="Test2 Me" and r.rows[20].chosen.shown)
F.showDemo()
assert(F.demo and not head.all.shown and F.current.demo and F.tab=="Overview")
click(ui.state)
assert(not F.demo and head.all.shown and F.current.id==0 and F.tab=="DamageTaken")
assert(ui.offset==0 and ui.selected==20 and words(d.who)=="Test2 Me")
click(n.Deaths)
local v=F.sections.Deaths.frame
assert(F.tab=="Deaths" and ui.selected==2 and words(v.detail.who):find("^Test2 Me ") and v.detail.rows[1].share.text=="20%")
assert(v.detail.rows[1].tip:find("HP before  80 / 400",1,true))
tab("Overview")
click(F.sections.Overview.frame.layouts.kill.healing.head)
assert(F.tab=="HealingDone" and ui.selected==1 and not ui.focus)
F.showDemo()
Sessions={};F.refresh(true)
click(ui.state)
assert(not F.current and F.sections.Start.frame.shown and not r:IsVisible() and not head.shown)
assert(not F.db.focus and not F.db.selected and not F.db.demoReturn)

-- CASE Clear unavailable rows without presenting an ambiguous player shortcut
raidSession(4,100,10)
setup()
F.open("DamageDone")
local ui=F.ui
local r=F.sections.Ranking.frame
local d=r.detail
local other=Data[4][7].combatSources[6]
other.sourceGUID="A1"
F.refresh(true)
-- Two damage-taken rows carry the first member's identity. Neither is offered as theirs.
local n=d.figures
assert(words(d.who)=="Test1" and not n.DamageTaken.enabled and words(n.DamageTaken.value)=="—")
assert(n.HealingDone.enabled and words(n.HealingDone.value)=="100")
click(r.rows[2]); assert(n.DamageTaken.enabled and words(n.DamageTaken.value)=="9,000")
local before=ApiCalls
Combat=true;fire("PLAYER_REGEN_DISABLED")
click(n.DamageTaken)
assert(F.tab=="DamageTaken" and words(d.who)=="Test2 我" and ApiCalls==before)
assert(d.empty.text:find("脱战") and not d.rows[1].shown)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(.5)
assert(words(d.who)=="Test2 我" and d.rows[1].shown and d.empty.text=="")
click(r.rows[3])
Data[4][7].combatSources[3].totalAmount=nil
F.refresh(true)
assert(ui.selected==1 and not ui.focus)

-- CASE A party shares one table: alone, with three, five and six people, and a seventh brings the lists back
setup()
local function group(id,size)
Zone,InstanceID="raid",2981
    session(id,"月蚀女祭司",100,size)
    local fallen=Data[id][9].combatSources
    for i=#fallen,size,-1 do table.remove(fallen) end
    F.refresh(true)
end
group(1,1);F.open("report")
local ui=F.ui
local o=F.sections.Overview.frame
local party=o.layouts.party
local t=party.table
local columns={"DamageDone","HealingDone","DamageTaken","AvoidableDamageTaken","Interrupts","Dispels","Deaths"}
for n,key in ipairs(columns) do assert(t.heads[n].key==key) end
assert(t.heads[1].caption.text=="秒伤" and t.heads[2].caption.text=="秒疗" and t.heads[3].caption.text=="承伤" and t.heads[7].caption.text=="阵亡")
local fits=o.h-t.y
assert(not o.layouts.kill and not o.layouts.wipe)
for _,size in ipairs({1,3,5,6}) do
    if size>1 then group(size,size) end
    assert(#F.current.stats.DamageDone.rows==size and party.shown and not o.layouts.kill)
    for i,b in ipairs(t.rows) do
        assert(b.shown==(i<=size))
        if b.shown then
            -- Each row belongs to one person from end to end.
            local amount=(size-i+1)*1000
            assert(b.name.text=="Test"..i and b.me.shown==(i==2) and b.cells[1].text.text==F.fmt(amount/100) and b.cells[2].text.text==F.fmt(amount/100))
            for n=3,6 do assert(b.cells[n].text.text==F.whole(amount)) end
            for n,cell in ipairs(b.cells) do assert(b.pad.x+cell.text.x+cell.text.w==t.heads[n].x+t.heads[n].w-6) end
            assert(b.cells[7].text.text==(i<size and i<=3 and "1" or "0") and b.cells[7].note.text==(i<size and i<=3 and F.time(60+i*2) or ""))
            assert(math.abs(b.cells[1].bar.w-72*amount/(size*1000))<.001 and b.main[1].share.text=="60%" and b.main[2].share.text=="40%" and not b.main[3].icon.tex.shown)
            assert(b.y==24+(i-1)*b.h and b.y+b.h<=t.totals[1].y)
        end
    end
    -- What everybody did together stands below them, in the same columns.
    local sum=size*(size+1)/2*1000
    assert(t.totals[1].text==F.whole(sum/100) and t.totals[3].text==F.fmt(sum) and t.totals[5].text==F.whole(sum) and t.totals[7].text==tostring(math.min(3,size-1)))
    assert(t.totals[1].y+t.totals[1].h<=fits)
end
assert(t.rows[1].h==63 and not ui.report.badge.shown)
group(7,7)
local k=o.layouts.kill
assert(not party.shown and k.shown and k.damage.rows[7].shown and k.falls[3].shown and k.healing.rows[1].name.text=="Test1")
F.db.hideNames=true
group(8,5)
assert(party.shown and not k.shown and t.rows[1].name.text=="成员 1" and t.rows[2].name.text=="我" and not t.rows[2].me.shown and not t.rows[6].shown)

-- CASE The party table leaves unknown figures open and never turns them into zero
setup()
Zone,InstanceID="raid",2981
session(1,"月蚀女祭司",100,5)
local d=Data[1]
-- One member did not heal and the client says so. Another one's damage cannot be read. Dispels are missing altogether.
table.remove(d[2].combatSources,5)
d[0].combatSources[4]=SECRET
d[7].totalAmount=99000
d[6]=nil
F.refresh(true);F.open("report")
local ui=F.ui
local o=F.sections.Overview.frame
local t=o.layouts.party.table
local function row(name)
    for _,b in ipairs(t.rows) do if b.shown and b.name.text==name then return b end end
end
local function said(name,n) return row(name).cells[n].text.text end
assert(said("Test5",2)=="0" and said("Test4",1)=="—" and said("Test4",2)=="20" and said("Test5",1)=="10")
for i=1,5 do assert(said("Test"..i,6)=="—" and not row("Test"..i).cells[6].bar) end
assert(row("Test5").cells[2].track.shown and not row("Test5").cells[2].bar.shown and not row("Test4").cells[1].track.shown)
-- Damage taken lacks somebody, yet everyone listed has a figure of their own.
assert(said("Test1",3)=="5,000" and t.totals[1].text=="—" and t.totals[3].text=="—" and t.totals[2].text=="140" and t.totals[6].text=="—")
assert(ui.report.flag.shown and ui.report.flag.tip=="伤害  ·  部分数据\n承伤  ·  15.0k / 99.0k\n驱散  ·  无数据")
-- Two rows with one identity: neither is taken for the member.
d[8].combatSources[2].sourceGUID="A1"
F.refresh(true)
assert(said("Test1",4)=="—" and not row("Test1").cells[4].bar.shown and said("Test3",4)=="3,000")
-- A Feign Death is not a death, and it says nothing about the others.
d[9].combatSources[1].classFilename="HUNTER"
Recaps[1]={{event="SWING_DAMAGE",timestamp=100,amount=20,overkill=-1,currentHP=250}}
F.refresh(true)
assert(said("Test1",7)=="—" and row("Test1").cells[7].note.text=="待核实" and said("Test2",7)=="1" and row("Test2").cells[7].note.text=="01:04")
assert(said("Test4",7)=="0" and said("Test5",7)=="0" and not ui.report.flag.tip:find("阵亡"))
-- With a record missing as well, nobody's zero is certain any more.
d[9].combatSources[3]=SECRET
F.refresh(true)
assert(said("Test4",7)=="—" and said("Test2",7)=="1" and ui.report.flag.tip:find("阵亡  ·  部分数据",1,true))
-- The page behind a column of dashes says the same: not zero interrupts, but none that can be read.
d[5].combatSources={SECRET}
F.refresh(true)
for i=1,5 do assert(said("Test"..i,5)=="—") end
click(t.heads[5])
local a=F.sections.Actions.frame
assert(t.totals[5].text=="—" and F.tab=="Actions" and words(a.Interrupts.head.figures)=="—" and not a.Interrupts.rows[1].shown and words(a.Dispels.head.figures)=="—")
tab("Overview")
-- Without a length there are no rates. The totals stay and go by their own name.
Sessions[1].durationSeconds=nil
for _,metric in pairs(d) do
    metric.durationSeconds=nil
    for _,source in ipairs(metric.combatSources) do
        if not issecretvalue(source) then source.amountPerSecond=nil end
    end
end
F.refresh(true)
assert(t.heads[1].caption.text=="伤害" and said("Test1",1)=="5,000" and said("Test4",1)=="—" and said("Test5",1)=="1,000")
assert(t.heads[2].caption.text=="治疗" and t.totals[2].text=="14.0k" and said("Test5",2)=="0")

-- CASE A click in the party table opens that very member on the page of their main work
setup()
Zone,InstanceID="raid",2981
session(1,"月蚀女祭司",100,5)
local d=Data[1]
local function only(k,...)
    local keep={}
    for _,i in ipairs({...}) do keep[i]=true end
    for i=#d[k].combatSources,1,-1 do if not keep[i] then table.remove(d[k].combatSources,i) end end
end
-- Two deal damage, one of them heals more. The tank only took hits, one only stopped casts, one only died.
only(0,1,2);only(2,2);only(7,4);only(8);only(5,5);only(6);only(9,3)
d[2].combatSources[1].totalAmount,d[2].combatSources[1].amountPerSecond=9000,90
F.refresh(true);F.open("report")
local ui=F.ui
local o=F.sections.Overview.frame
local t=o.layouts.party.table
local order={"Test1","Test2","Test4","Test5","Test3"}
for i,name in ipairs(order) do assert(t.rows[i].name.text==name) end
assert(not t.rows[6].shown and t.rows[5].cells[7].text.text=="1" and t.rows[5].cells[1].text.text=="0")
click(t.rows[1])
local r=F.sections.Ranking.frame
assert(F.tab=="DamageDone" and words(r.detail.who)=="Test1" and words(r.detail.sum):find("秒伤 50$"))
tab("Overview");click(t.rows[2])
assert(F.tab=="HealingDone" and words(r.detail.who)=="Test2 我" and words(r.detail.sum):find("秒疗 90$"))
tab("Overview");click(t.rows[3])
assert(F.tab=="DamageTaken" and not ui.variant.DamageTaken and words(r.detail.who)=="Test4")
tab("Overview");click(t.rows[4])
local a=F.sections.Actions.frame
assert(F.tab=="Actions" and a.Interrupts.rows[1].name.text=="Test5" and not a.Dispels.rows[1].shown)
tab("Overview");click(t.rows[5])
assert(F.tab=="Deaths" and words(F.sections.Deaths.frame.detail.who):find("^Test3 "))
-- Without the table of damage taken, its avoidable part leads to its own page.
d[7],d[8]=nil,{durationSeconds=100,combatSources={{sourceGUID="A5",name="Test5",classFilename="MAGE",totalAmount=2000},
    {sourceGUID="A4",name="Test4",classFilename="MAGE",totalAmount=1000}}}
F.refresh(true);tab("Overview")
assert(t.rows[3].name.text=="Test5" and t.rows[4].name.text=="Test4" and t.rows[4].cells[3].text.text=="—" and t.rows[4].cells[4].text.text=="1,000")
click(t.rows[4])
assert(F.tab=="DamageTaken" and ui.variant.DamageTaken=="AvoidableDamageTaken" and words(r.detail.who)=="Test4" and ui.selected==2)
-- Every head opens its own page.
for i,target in ipairs({"DamageDone","HealingDone","DamageTaken","DamageTaken","Actions","Actions","Deaths"}) do
    tab("Overview");click(t.heads[i])
    assert(F.tab==target and ui.selected==1 and (target~="DamageTaken" or ui.variant.DamageTaken==(i==4 and "AvoidableDamageTaken" or nil)))
end
-- Four have left before the fight was read. They keep the figure they came with, and a click still finds them.
session(2,"月蚀女祭司",100,5);leave("A1","A3","A4","A5")
F.refresh(true);tab("Overview")
for i=1,5 do
    local b=t.rows[i]
    assert(b.shown and b.name.text==(i==2 and "Test2" or "身份未提供") and b.cells[1].text.text==tostring(60-i*10) and b.cells[2].text.text==(i==2 and "40" or "—"))
    assert(b.cells[7].text.text==(i==2 and "1" or "—") and b.main[1].icon.tex.shown==(i==2))
    click(b)
    assert(F.tab=="DamageDone" and ui.selected==i and r.rows[i].chosen.shown and words(r.detail.sum):find("秒伤 "..(60-i*10).."$"))
    tab("Overview")
end

-- CASE Reused rows refresh hover data after scrolling and respect privacy
raidSession(4,100,22)
setup()
F.open("DamageDone")
local ui=F.ui
local r=F.sections.Ranking.frame
local b=r.rows[1]
b.scripts.OnEnter(b)
assert(GameTooltip:IsOwned(b) and GameTooltip.text:find("Test1") and b.hover.shown)
wheel(r,-1)
assert(ui.offset==2 and GameTooltip.text:find("Test3") and not GameTooltip.text:find("Test1"))
F.db.hideNames=true;F.draw()
assert(not GameTooltip.text:find("Test") and GameTooltip.text:find("成员 3"))
click(ui.nav.settings)
assert(not GameTooltip.shown and not b.hover.shown and ui.view=="settings")
click(ui.nav.report)
b.scripts.OnEnter(b)
assert(GameTooltip:IsOwned(b))
GameTooltip:SetOwner(Minimap)
GameTooltip:SetText("Other control")
F.db.hideNames=false;F.draw()
b.scripts.OnLeave(b)
assert(GameTooltip:IsOwned(Minimap) and GameTooltip.text=="Other control")
-- A spell line under the pointer follows the member that is selected.
local line=r.detail.rows[2]
line.scripts.OnEnter(line)
assert(GameTooltip:IsOwned(line) and GameTooltip.text:find("#123",1,true) and GameTooltip.text:find("8,800"))
click(r.rows[2])
assert(GameTooltip.text:find("7,600") and words(r.detail.who)=="Test4")
tab("Overview")
assert(not GameTooltip.shown)

-- CASE Every page draws without texture masks and controls keep one set of frames
local oldFrame=CreateFrame
function CreateFrame(...)
    local box=oldFrame(...)
    box.CreateMaskTexture=false
    return box
end
setup()
F.showDemo()
local ui=F.ui
local head=ui.report
for _,key in ipairs(F.tabs) do tab(key) end
click(ui.nav.loot);click(ui.nav.guide);click(ui.nav.report);tab("Overview")
assert(head.tabs.Overview.line.shown and head.face.tex.iconID==F.art.."RaidFaces")
assert(head.face.edge.shown and head.face.tex.w==head.face.size-2 and not head.face.tex.mask)
local n=#UIObjects
-- A row says more under the pointer. A control whose sign says it all only lights up.
local b=F.sections.Overview.frame.layouts.wipe.damage.rows[1]
b.scripts.OnEnter(b)
assert(b.hover.shown and GameTooltip:IsOwned(b) and GameTooltip.text==b.name.text.."\n伤害  84,380")
b.scripts.OnLeave(b)
assert(not b.hover.shown and not GameTooltip.shown and #UIObjects==n)
b=ui.close
b.scripts.OnEnter(b)
assert(b.hover.shown and not b.tip and not GameTooltip.shown)
b.scripts.OnLeave(b)
b=ui.nav.settings
b.scripts.OnEnter(b)
assert(b.hover.shown and b.tip=="设置" and GameTooltip:IsOwned(b))
b.scripts.OnLeave(b)
assert(not b.hover.shown and #UIObjects==n)
click(b)
n=#UIObjects
local switch=ui.settings.switches.hideNames
local x=switch.knob.x
click(switch)
assert(F.db.hideNames and switch.on and switch.knob.x>x)
click(ui.settings.theme.items[2]);click(ui.settings.theme.items[1])
click(ui.settings.glance);click(ui.settings.glance);click(ui.settings.glance)
assert(#UIObjects==n and F.db.glance=="boss" and not F.db.light)
-- A click takes the next value, so no arrow promises a list. The way from the head to all fights has one.
local function arrows(parent)
    local found=0
    for _,obj in ipairs(UIObjects) do if obj.parent==parent and obj.iconID==F.art.."Glyphs" then found=found+1 end end
    return found
end
assert(arrows(ui.settings.glance)==0 and arrows(ui.report.all)==1)
SlashCmdList.FOREVERLENS("lab")
click(ui.lab.sides.items[2])
local bench=ui.lab.bench
assert(ui.lab.shown and bench:IsVisible() and bench.bars[1] and bench.bars[2] and bench.bars[3] and bench.rows[13].state.text~="")
for _,obj in ipairs(UIObjects) do assert(obj.kind~="mask" and not obj.mask) end

-- CASE The bench compares drawing methods, lists what this client offers and changes nothing
PixelUtil={GetNearestPixelSize=function(size,scale,least)
    assert(size==1 and scale==.8 and least==1)
    return 1.25
end}
local make=CreateFrame
function CreateFrame(...)
    local box=make(...)
    box.GetEffectiveScale=function() return .8 end
    return box
end
setup()
local ui=F.ui
local cmd=SlashCmdList.FOREVERLENS
local writes,calls=#LogWrites,ApiCalls
cmd("lab")
-- The open questions come first. The bench is one click away.
assert(ui.lab.live.shown and not ui.lab.bench.shown)
-- Those ask the damage meter. The bench does not.
calls=ApiCalls
click(ui.lab.sides.items[2])
local p=ui.lab.bench
assert(ui.root.shown and ui.view=="lab" and p.shown and not ui.lab.live.shown and not ui.report.shown and not ui.journal)
assert(not ui.nav.report.line.shown and not ui.nav.loot.line.shown and not ui.nav.guide.line.shown)
local names={}
for _,row in ipairs(p.rows) do names[row.name.text]=row.state.text end
assert(#p.rows==13 and names["PixelUtil.GetNearestPixelSize"]=="1.2500" and names["Frame:GetEffectiveScale"]=="0.8000")
assert(names["CreateFontFamily"]=="OK" and names["GetFontObjectForAlphabet"]=="有" and names["UnitGroupRolesAssigned"]=="没有")
assert(names["C_ChatInfo.IsLoggingCombat"]=="false / false" and names["C_CVar.SetCVar"]=="advancedCombatLogging 1")
assert(names["C_DamageMeter.GetCombatSessionSourceFromID"]=="有" and names["C_Item.GetItemNameByID"]=="没有")
-- The page names itself in the head of the window, like every other.
assert(ui.pageTitle.text=="实机验证" and ui.pageSub.text=="v"..F.version.."  ·  zhCN  ·  21:42 起")
-- Which file draws each size in use, and how large. A height this client does not measure stays open.
assert(#p.faces==6)
for i,size in ipairs({11,13,14,16,19,26}) do
    local row=p.faces[i]
    assert(row.sample.size==size and row.cells[1].text==size..".0" and row.cells[2].text=="—" and row.file.text=="roman.ttf")
end
assert(p.bars[1] and p.bars[2] and p.bars[3] and p.names[2].size==16)
for _,name in ipairs({"Thrall","萨尔","薩爾","스랄","Тралл"}) do assert(p.names[1].text:find(name,1,true)) end
-- Borders are sized to whole screen pixels when the client says how big one is.
assert(F.kit.px()==1.25 and F.kit.snapped and ui.root.edges[1].h==1.25 and ui.root.edges[3].w==1.25)
assert(p.lineNote.text:find("1.250",1,true) and p.taken.text=="—" and p.recap.text=="—" and p.listNote.text=="战斗分段 0")
assert(ApiCalls==calls and #LogWrites==writes)
-- Segments keep their raw names here, so the client's own mark on a boss fight can be seen.
Zone,InstanceID="raid",2981
session(5,"小怪",80,10);Pulled["月蚀女祭司"]=true;session(6,"月蚀女祭司",90,10)
F.refresh(true);F.draw()
assert(p.listNote.text=="战斗分段 2" and p.list[1].id.text=="#6" and p.list[1].name.text=="(!) 月蚀女祭司" and p.list[1].length.text=="01:30")
assert(p.list[2].id.text=="#5" and p.list[2].name.text=="小怪" and p.list[3].id.text=="" and p.list[3].name.text=="")
assert(p.taken.text=="星辰坠落 #1294728   Spell 123 #123" and #LogWrites==writes)
-- Creatures of the recap with the names the client gives them, and no member.
assert(p.recap.text:find("Eclipse Nub #250000/0A   Night Elf Ghoul Bubble #1002/0B   Eclipse Moss #250000/0A",1,true))
assert(not p.recap.text:find("Test",1,true))
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(p.taken.text=="—" and p.shown)
Combat=false;fire("PLAYER_REGEN_ENABLED")
-- However often the bench is drawn, it makes nothing new.
local made=#UIObjects
F.draw();F.draw();F.draw()
assert(#UIObjects==made)
click(ui.nav.report)
assert(ui.view=="report" and not p:IsVisible() and ui.report.shown and ui.report.face.tex.x==ui.report.face.x+1.25)
cmd("lab");cmd("")
assert(not ui.root.shown)
-- The bench is a detour. Opening the panel again starts on the home page.
cmd("")
assert(ui.root.shown and ui.view=="home" and not p:IsVisible())

-- CASE Text uses one font family for all five alphabets and falls back to a single file
local made={}
local create=CreateFontFamily
function CreateFontFamily(name,members)
    made[#made+1]=members
    return create(name,members)
end
setup();F.open()
local K,ui=F.kit,F.ui
local alphabets={"roman","korean","simplifiedchinese","traditionalchinese","russian"}
local sizes={}
for _,members in ipairs(made) do
    assert(#members==5 and not sizes[members[1].height])
    sizes[members[1].height]=true
    for i,m in ipairs(members) do
        assert(m.alphabet==alphabets[i] and m.file=="Fonts\\"..alphabets[i]..".ttf" and m.height==members[1].height and m.flags=="")
    end
end
-- In Chinese the smallest text is drawn at 13. Every size has one family, however much text uses it.
assert(sizes[13] and sizes[19] and not sizes[12] and K.size(12)==13 and K.size(15)==15 and K.families()[13].size==13)
assert(ui.report.sub.size==13 and ui.report.name.size==19 and ui.report.sub.face=="Fonts\\roman.ttf")
-- The game's font object is gold. The text keeps the colour of the page, also when its size changes.
local r,b=ui.report.name.color[1],ui.report.name.color[3]
assert(r>.9 and b>.9)
K.font(ui.report.name,15)
assert(ui.report.name.size==15 and ui.report.name.color[1]==r and ui.report.name.color[3]==b)
-- Not one is made twice, however many pages are drawn.
SlashCmdList.FOREVERLENS("demo")
for _,key in ipairs(F.tabs) do tab(key) end
local once={}
for _,members in ipairs(made) do assert(not once[members[1].height]);once[members[1].height]=true end
-- A client that lacks a call, or answers it with nothing, still draws every text, at the same sizes.
local by=GameTooltipText.GetFontObjectForAlphabet
local function plain()
    local families=K.families()
    for size in pairs(families) do families[size]=nil;_G["ForeverLensText"..size]=nil end
    local small,large=K.text(UIParent,0,0,100,20,"Тралл",12,"text"),K.text(UIParent,0,0,100,20,"스랄",24,"red")
    assert(small.size==13 and large.size==24 and small.text=="Тралл" and large.text=="스랄")
    for i=1,3 do assert(small.color[i]==ui.report.name.color[i]) end
    assert(large.color[1]>large.color[2]+.4 and small.face==large.face and not families[13]==(small.face=="Font"))
    return small.face=="Font"
end
assert(not plain())
for _,broken in ipairs({
    function() CreateFontFamily=nil end,
    function() CreateFontFamily=function() end end,
    function() CreateFontFamily=function() error("not here") end end,
    function() GameTooltipText.GetFontObjectForAlphabet=false end,
    function() GameTooltipText.GetFontObjectForAlphabet=function() end end,
    -- One alphabet without a file would leave the names in it blank, so the family is not used at all.
    function() GameTooltipText.GetFontObjectForAlphabet=function(self,name) if name~="korean" then return by(self,name) end end end,
    function() GameTooltipText.GetFontObjectForAlphabet=function(self,name) local font=by(self,name);font.GetFont=function() end;return font end end,
}) do
    CreateFontFamily,GameTooltipText.GetFontObjectForAlphabet=create,by
    broken()
    assert(plain())
    F.db.light=not F.db.light;F.draw()
end
CreateFontFamily,GameTooltipText.GetFontObjectForAlphabet=create,by
assert(not plain())
-- The tooltip's font is missing on the oldest clients. The one of the interface stands in.
GameTooltipText=nil
assert(not plain())

-- CASE The bench opens on a client that has none of the optional calls
PixelUtil,CreateFontFamily,C_ChatInfo,C_CVar,C_Item,ChatFrameUtil,ChatEdit_InsertLink,hooksecurefunc=nil
C_DamageMeter,C_DeathRecap,C_Spell,UnitGroupRolesAssigned,GameTooltip,GameTooltipText,C_RestrictedActions,Enum=nil
local make=CreateFrame
function CreateFrame(...)
    local box=make(...)
    local texture,text=box.CreateTexture,box.CreateFontString
    box.GetEffectiveScale=false
    box.CreateTexture=function(...) local t=texture(...);t.SetAtlas=false;return t end
    box.CreateFontString=function(...)
        local t=text(...)
        t.GetFont,t.SetFontObject,t.SetShadowOffset,t.SetShadowColor=false,false,false,false
        return t
    end
    return box
end
setup()
SlashCmdList.FOREVERLENS("lab")
local ui=F.ui
click(ui.lab.sides.items[2])
local p=ui.lab.bench
assert(ui.root.shown and p:IsVisible() and ui.view=="lab" and F.kit.px()==1)
for _,row in ipairs(p.rows) do assert(row.name.text~="" and row.state.text=="没有") end
for _,row in ipairs(p.faces) do
    assert(row.sample.text=="战报 Ab" and row.file.text=="—")
    for _,cell in ipairs(row.cells) do assert(cell.text=="—") end
end
-- What cannot be drawn is left out. What the client cannot list is not made up.
assert(p.bars[1] and not p.bars[2] and p.bars[3] and p.listNote.text=="战斗分段 0" and p.taken.text=="—")
for _,row in ipairs(p.list) do assert(row.id.text=="" and row.name.text=="" and row.length.text=="") end
click(ui.nav.report)
assert(ui.view=="report" and F.sections.Start.frame.shown and F.sections.Start.frame.checks[1].value.text=="不可用")
SlashCmdList.FOREVERLENS("demo")
for _,key in ipairs(F.tabs) do tab(key);assert(ui.report.name.text=="月蚀女祭司") end
SlashCmdList.FOREVERLENS("lab")
assert(p:IsVisible() and not ui.report.shown)
-- A call that is there and fails, or hides its answer, is no different.
C_DamageMeter={GetAvailableCombatSessions=function() return {SECRET,{sessionID=SECRET,name=SECRET,durationSeconds=SECRET}} end}
C_ChatInfo={IsLoggingCombat=function() error("not now") end}
PixelUtil={GetNearestPixelSize=function() return SECRET end}
F.draw()
assert(p.rows[1].state.text=="有" and p.rows[5].state.text=="有" and p.listNote.text=="战斗分段 2")
assert(p.list[1].id.text=="#?" and p.list[1].name.text=="?" and p.list[1].length.text=="—" and p.list[2].name.text=="")

-- CASE The glance card reports a boss pull, waits while it is read and closes by itself
setup()
local ui=F.ui
start("月蚀女祭司");advance(60)
session(2,"月蚀女祭司",60,20)
Data[2][0].combatSources[2].isLocalPlayer=false
Data[2][0].combatSources[9].isLocalPlayer=true
finish("月蚀女祭司",1);advance(1)
local card=ui.glance
assert(card and card.shown and card.nameID=="ForeverLensGlance" and not ui.root and F.current.id==2)
assert(card.name.text=="月蚀女祭司" and card.facts.text=="01:00  ·  第 1 次" and card.result.caption.text=="击杀")
assert(card.face.tex.iconID==F.art.."RaidFaces" and card.w==300 and card.x==464 and card.y==-40)
-- Three fell in this kill. The line names the first of them and what killed her.
assert(card.fall.shown and words(card.fall.who)=="最先阵亡 01:02 Test1" and words(card.fall.hit)=="Starfall")
assert(card.modes.items[1].bg.shown and words(card.figure)=="团队秒伤 3,500")
assert(card.rows[1].name.text=="Test1" and card.rows[1].cells[1].text=="20.0k" and card.rows[1].cells[2].text=="333")
-- You are ninth. Your line takes the fifth place and keeps its real rank.
assert(card.rows[4].rank.text=="4" and card.rows[5].rank.text=="9" and card.rows[5].me.shown and card.rows[5].name.text=="Test9")
for i,part in ipairs({"打断 210,000","驱散 210,000","阵亡 3","可躲避 210.0k"}) do
    assert(card.tiles[i].shown and card.tiles[i].label.text.." "..card.tiles[i].value.text==part and card.tiles[i].y+card.tiles[i].h<=card.fall.y)
end
assert(not card.waiting.shown and not card.box.shown and not card.falls.shown and card.loot.shown and card.open.x+card.open.w<=card.loot.x)
assert(card.loot.x+card.loot.w<=card.w and card.rows[5].y+card.rows[5].h<=card.tiles[1].y and card.fall.y+card.fall.h<=card.open.y)
click(card.modes.items[2])
assert(ui.glanceMode=="HealingDone" and words(card.figure)=="团队秒疗 3,500" and card.rows[2].me.shown and card.rows[5].rank.text=="5")
-- Fourteen seconds have not closed it. The fifteenth does, unless the pointer rests on it.
advance(13.5)
assert(card.shown and card.left.shown)
card.IsMouseOver=function() return true end
advance(1)
assert(card.shown)
advance(4.9)
assert(card.shown)
card.IsMouseOver=function() return false end
advance(5.2)
assert(not card.shown and not ui.root)
fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,2);advance(30)
assert(not card.shown)
-- A wipe whose numbers arrive late: the card says so and waits for them, however long that takes.
start("月蚀女祭司");advance(90);finish("月蚀女祭司",0);advance(1.9)
assert(card.shown and card.box.shown and not card.rows[1].shown and card.result.caption.text=="未击杀" and card.facts.text=="01:30  ·  第 2 次")
assert(words(card.box.head)=="正在读取统计…" and not card.box.advice.shown and not card.modes.shown and not card.tiles[1].shown)
-- Nobody loots a wipe. The report button takes the whole foot.
assert(not card.loot.shown and card.open.x==12 and card.open.w==card.w-24)
advance(40)
assert(card.shown and not card.left.shown and words(card.box.head)=="这一场没有统计")
session(3,"月蚀女祭司",90,20)
fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,3);advance(7)
assert(card.shown and F.current.id==3 and words(card.box.head)=="01:02–01:06 · 3 人阵亡")
assert(words(card.box.cause)=="3 人死于 Starfall" and card.box.advice.shown)
assert(card.falls.shown and card.count.text=="共 3 人" and card.order[1].name.text=="Test1" and card.order[3].name.text=="Test3")
-- It is talked about, so it stays. The next pull takes it away.
advance(120)
assert(card.shown and not card.left.shown)
start("月蚀女祭司")
assert(not card.shown)
-- A third pull: a row opens the report on that member, and the card steps aside.
advance(45);session(4,"月蚀女祭司",45,20);finish("月蚀女祭司",1);advance(1)
assert(card.shown and F.current.id==4 and ui.glanceMode=="DamageDone")
click(card.rows[3])
assert(ui.root.shown and not card.shown and F.tab=="DamageDone" and ui.selected==3 and ui.focus.person==F.current.stats.DamageDone.rows[3].person)
advance(30)
assert(not card.shown and ui.root.shown)
click(ui.close)
start("月蚀女祭司");advance(40);session(5,"月蚀女祭司",40,20);finish("月蚀女祭司",1);advance(1)
assert(card.shown and card.loot.shown)
click(card.loot)
assert(not card.shown and ui.root.shown and ui.view=="loot" and ui.book.boss.encounter==3341 and ui.loot.title.text=="月蚀女祭司")
click(ui.close)
start("月蚀女祭司");advance(30);session(6,"月蚀女祭司",30,20);finish("月蚀女祭司",0);advance(1)
click(card.open)
assert(ui.root.shown and ui.view=="report" and F.tab=="Overview" and F.sections.Overview.frame.shown and not card.shown and F.current.id==6)

-- CASE The glance card leaves by itself although the whole interface was hidden for a picture
setup()
start("月蚀女祭司");advance(60);session(2,"月蚀女祭司",60,20);finish("月蚀女祭司",1);advance(1)
local card=F.ui.glance
assert(card.shown)
-- The client then tells every frame on screen that it is hidden. The card itself stays shown.
UIParent:Hide();card.scripts.OnHide(card);advance(4);UIParent:Show()
assert(card.shown)
advance(9)
assert(card.shown)
advance(2)
assert(not card.shown)
-- The time that a closed card had left is not the time of the next one.
start("月蚀女祭司");advance(60);session(3,"月蚀女祭司",60,20);finish("月蚀女祭司",1);advance(1)
click(card.close);card.scripts.OnHide(card)
start("月蚀女祭司");advance(5);session(4,"月蚀女祭司",5,20);finish("月蚀女祭司",1);advance(1)
assert(card.shown and F.current.id==4)
advance(13)
assert(card.shown)
advance(2)
assert(not card.shown)

-- CASE The glance card follows its setting and stays away for trash, in combat and over the panel
setup();F.db.foldAway=false
local ui=F.ui
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(20)
session(1,"小怪",20,5)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
assert(not ui.glance and #F.history==0 and not F.cache[1] and not ui.root)
F.db.glance="wipe"
start("月蚀女祭司");advance(60);session(2,"月蚀女祭司",60,20);finish("月蚀女祭司",1);advance(8)
assert(not ui.glance and F.history[1].result=="kill" and Chats[#Chats]:find("击杀 01:00"))
start("月蚀女祭司");advance(50);session(3,"月蚀女祭司",50,20);finish("月蚀女祭司",0);advance(1)
local card=ui.glance
assert(card and card.shown and card.result.caption.text=="未击杀" and not card.loot.shown)
-- Combat takes it away at once, and it does not come back on its own.
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(not card.shown)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
assert(not card.shown)
F.db.glance="off"
start("月蚀女祭司");advance(40);session(4,"月蚀女祭司",40,20);finish("月蚀女祭司",0);advance(8)
assert(not card.shown and F.history[1].result=="wipe" and F.history[1].id==4)
-- The setting has three positions and says which one it is in.
SlashCmdList.FOREVERLENS("settings")
local set=ui.settings
assert(set.glance.caption.text=="不弹出")
click(set.glance)
assert(F.db.glance=="boss" and set.glance.caption.text=="首领战后弹出")
click(set.glance)
assert(F.db.glance=="wipe" and set.glance.caption.text=="仅未击杀时弹出")
click(set.glance);click(set.glance)
assert(F.db.glance=="boss")
-- With the panel open the report itself updates. No card is laid over it.
start("月蚀女祭司");advance(35);session(5,"月蚀女祭司",35,20);finish("月蚀女祭司",0);advance(1)
assert(not card.shown and ui.root.shown and F.current.id==5)
click(ui.close)
start("月蚀女祭司");advance(25);session(6,"月蚀女祭司",25,20);finish("月蚀女祭司",0);advance(1)
assert(card.shown and F.current.id==6)
-- It scales with the window setting, fits a small screen and remembers where it was dragged.
UIParent:SetSize(300,200)
fire("DISPLAY_SIZE_CHANGED")
assert(card.scale<.7 and card.scale*card.h<=178.01 and (2*math.abs(card.x)+card.w)*card.scale<=300.01)
UIParent:SetSize(1280,720)
fire("DISPLAY_SIZE_CHANGED")
assert(card.scale==1 and card.x==464 and card.y==-40)
card.scripts.OnDragStop(card)
assert(F.db.glanceX and F.db.glanceY)
F.db.glanceX,F.db.glanceY=-200,100
F.position()
assert(card.x==-200 and card.y==-100 and card.shown)
F.showDemo()
assert(not card.shown and ui.root.shown and F.demo)
SlashCmdList.FOREVERLENS("reset")
assert(not F.db.glanceX and not F.db.glanceY and card.x==464 and card.y==-40)

-- CASE The glance card distinguishes reading, an absent boss segment and a meter that is off
setup()
local ui=F.ui
local name="月蚀女祭司"
local card
-- Without numbers the card keeps to what is known: the boss, the length, the attempt and the outcome.
local function bare(result,facts,head,note)
    card=ui.glance
    assert(card.shown and card.name.text==name and card.facts.text==facts and card.result.caption.text==result)
    assert(card.box.shown and words(card.box.head)==head and card.box.advice.shown==(note~=nil) and (not note or card.box.advice.text:gsub("\n","")==note))
    assert(not card.box.icon.edge.shown and words(card.box.cause)=="" and not card.falls.shown and not card.mana.shown and words(card.since)=="")
    assert(not card.modes.shown and words(card.figure)=="" and not card.waiting.shown and not card.band.shown and not card.fall.shown)
    for _,b in ipairs(card.rows) do assert(not b.shown) end
    for _,b in ipairs(card.tiles) do assert(not b.shown) end
    assert(not card.loot.shown and card.open.x==12 and card.open.w==card.w-24 and card.open.y+card.open.h<card.h)
end
-- Reading, then nothing that matches. With an empty list the button opens the report page, which says the same.
start(name);advance(90);finish(name,1);advance(1)
bare("击杀","01:30  ·  第 1 次","正在读取统计…")
advance(7)
bare("击杀","01:30  ·  第 1 次","这一场没有统计");assert(not F.pending)
click(card.open)
local first=F.sections.Start.frame
assert(not card.shown and first.shown and ui.report.name.text==name and first.caption.text=="这一场没有统计" and first.note.text=="" and not ui.menu)
click(ui.close)
-- Trash leaves the list of available boss reports empty.
session(1,"小怪",20,5);F.refresh(true)
start(name);advance(80);finish(name,0);advance(8)
bare("未击杀","01:20  ·  第 2 次","这一场没有统计")
click(card.open)
assert(ui.view=="report" and not card.shown and not first.browse.shown and not F.cache[1])
click(ui.close)
-- Unmarked fights are never offered, even if they match the elapsed time exactly.
start(name);advance(70);session(2,"没见过",70,5);finish(name,1);advance(1)
bare("击杀","01:10  ·  第 3 次","正在读取统计…")
assert(F.unlinked.result=="kill" and not F.results[2] and ForeverLensDB.fights[1]==nil)
start(name);advance(60);session(3,"没见过",60,5);Data[3]={};finish(name,0);advance(8)
bare("未击杀","01:00  ·  第 4 次","这一场没有统计")
click(card.open)
assert(ui.root.shown and not F.current.id and F.current.result=="wipe" and not F.cache[3] and not card.shown)
click(ui.close)
-- The meter is off: the card says why there is nothing, and neither reads nor searches for it.
Available=false
start(name);advance(50);finish(name,1);advance(1)
bare("击杀","00:50  ·  第 5 次","读不到伤害统计","Unavailable")
advance(7)
bare("击杀","00:50  ·  第 5 次","读不到伤害统计","Unavailable");assert(Chats[#Chats]:find("击杀 00:50"))
click(card.open)
assert(first.shown and ui.report.name.text==name and first.caption.text=="读不到伤害统计" and first.note.text=="Unavailable")
assert(first.checks[1].value.text=="不可用" and first.checks[1].fix.shown)
click(ui.close)
Available=true
-- Numbers again: loot after a kill, and never after a wipe or for a boss that the catalogue does not list.
start(name);advance(40);session(4,name,40,5);finish(name,1);advance(1)
assert(card.shown and card.name.text==name and card.result.caption.text=="击杀" and card.loot.shown and card.open.w<card.w/2)
start(name);advance(45);session(5,name,45,5);finish(name,0);advance(1)
assert(card.shown and card.result.caption.text=="未击杀" and card.falls.shown and not card.rows[1].shown and not card.loot.shown and card.open.w==card.w-24)
Combat=true;fire("PLAYER_REGEN_DISABLED");fire("ENCOUNTER_START",9999,"Azuregos",243,40);advance(55);Pulled["Azuregos"]=true;session(6,"Azuregos",55,5)
fire("ENCOUNTER_END",9999,"Azuregos",243,40,1);Combat=false;fire("PLAYER_REGEN_ENABLED");advance(1)
assert(card.shown and card.name.text=="Azuregos" and card.result.caption.text=="击杀" and card.facts.text:find("^00:55") and card.rows[1].shown and not card.loot.shown)

-- CASE The status command says why a pull has no numbers, in the words of the card
setup()
local name="没见过"
local function status()
    SlashCmdList.FOREVERLENS("status")
    return Chats[#Chats]
end
start(name);advance(90);finish(name,1);advance(1)
assert(status():find("01:30 · 正在读取统计…",1,true))
advance(8)
assert(status():find("01:30 · 没有匹配到这一场的统计。",1,true))
start(name);advance(60);session(3,"别的",60,5);Data[3]={};finish(name,0);advance(1)
assert(status():find("01:00 · 正在读取统计…",1,true))
advance(8)
assert(status():find("01:00 · 没有匹配到这一场的统计。",1,true) and not F.unlinked.candidate)

-- CASE A late named meter segment restores a previously blank wipe without attaching the old pull
local name="索尼娅·暗影之谷"
session(20,name,345,10)
Zone,InstanceID="raid",3052
setup()
fire("ENCOUNTER_START",3490,name,243,10)
advance(345)
fire("ENCOUNTER_END",3490,name,243,10,0)
advance(8)
assert(not F.pending and F.current==F.unlinked and not F.current.id and not F.unlinked.candidate)
session(21,"索尼娅暗影之谷 [5]",344,10)
advance(3)
assert(F.current.id==21 and F.current.result=="wipe" and F.current.encounter==3490)
assert(not F.results[20] and F.current.stats.DamageDone.total>0 and not F.unlinked)
assert(F.ui.glance.shown and F.ui.glance.falls.shown and F.ui.glance.name.text=="索尼娅暗影之谷 [5]")

-- CASE Unknown targets cannot lend their data to an observed boss or appear in the picker
setup()
start("Eclipse");advance(311);session(7,"Unlabelled fight",310,10);finish("Eclipse",0)
advance(8)
assert(F.ui.glance.shown and not F.ui.glance.rows[1].shown)
assert(not F.current.preview and not F.current.candidate and not F.results[7])
F.open("report")
local v=F.sections.Start.frame
assert(not v.segment.shown and not v.try.shown and v.caption.text=="这一场没有统计" and not v.browse.shown)
assert(F.history[1].result=="wipe" and not F.history[1].id)
start("Eclipse");advance(311);session(8,"A",310,10);session(9,"B",311,10);finish("Eclipse",0)
advance(7)
assert(not F.unlinked.candidate and not v.segment.shown and not v.browse.shown)
F.open("evening")
assert(listed()=="月蚀女祭司 未击杀 wW" and not next(F.cache))

-- CASE A previous filter cannot hide the last verified boss when a later attempt is unmatched
setup()
local name=F.encounters[3341].name
start(name);advance(83);session(1,name,83,10);finish(name,1);advance(8)
F.open("evening")
click(F.pages.evening.frame.filter.items[3])
assert(F.pages.evening.frame.blank.shown)
F.ui.root:Hide()
start(name);advance(345);session(13,"A",345,10);session(14,"B",345,10);finish(name,0);advance(2.5)
assert(F.pending and words(F.ui.glance.box.head)=="正在读取统计…")
click(F.ui.glance.open)
assert(F.ui.view=="evening" and listed()==name.." 击杀 01:23 KW")
pick(2);advance(12)
assert(F.current.id==1 and F.current.stats and F.current.result=="kill" and not F.results[13] and not F.results[14])

-- CASE A late replacement of the placeholder leaves its original encounter on the card
setup()
start("Eclipse");advance(310);session(51,"Unknown",310,10);finish("Eclipse",1);advance(2.5)
assert(F.ui.glance.shown and not F.ui.glance.rows[1].shown and not F.cache[51])
Sessions[1].name="(!) Eclipse"
advance(5)
assert(F.ui.glance.shown and F.ui.glance.rows[1].shown)
click(F.ui.glance.rows[1])
assert(F.current.id==51 and F.tab=="DamageDone" and F.current.result=="kill")
assert(F.ui.focus and F.results[51])
advance(10)
assert(F.current.id==51 and F.current.result=="kill")

-- CASE A late refresh recovers a renamed segment but never crosses into another combat
setup()
start("Eclipse");advance(108);session(1,"Unknown",108,10);finish("Eclipse",0);advance(12)
assert(not F.unlinked.candidate and not F.cache[1])
Sessions[1].name="Eclipse #3"
F.refresh(true)
assert(F.current.id==1 and F.current.result=="wipe")
start("Eclipse");advance(108);finish("Eclipse",0);advance(8)
fire("PLAYER_REGEN_DISABLED");advance(12);fire("PLAYER_REGEN_ENABLED")
session(2,"Eclipse #4",108,10);advance(6)
assert(not F.results[2])

-- CASE Current-only meter has an explicitly unlinked preview, never overall or a saved boss result
session(30,"Prior",345,10)
Sessions={}
Enum.DamageMeterSessionType={Current=1,Overall=0}
local api=C_DamageMeter
api.GetCombatSessionFromType=function(which,k)
    assert(which==1)
    return api.GetCombatSessionFromID(30,k)
end
api.GetCombatSessionSourceFromType=function(which,k,g,c)
    assert(which==1)
    return api.GetCombatSessionSourceFromID(30,k,g,c)
end
setup()
start("Eclipse");advance(345);finish("Eclipse",0);advance(2.5)
assert(F.current.result=="wipe" and not F.current.stats and F.unlinked.preview)
assert(F.ui.glance.shown and F.ui.glance.name.text=="未对上的分段" and F.ui.glance.rows[1].shown)
click(F.ui.glance.open)
local s=F.current
assert(not s.result and not s.encounter and not s.id and s.currentType==1)
assert(s.stats.DamageDone.total>0 and not next(F.results) and #F.history==1)
assert(#F.details(s,"DamageDone",s.stats.DamageDone.rows[1])>0)
advance(8)
assert(F.current.currentType and not F.current.result)
local active=F.current
start("Eclipse")
assert(active.expired)
advance(50);finish("Eclipse",0);advance(7)
assert(not F.current.stats and not F.current.preview)

-- CASE Never read Current when locked, unavailable, wrong duration or fields are restricted
setup()
Enum.DamageMeterSessionType={Current=1,Overall=0}
local reads=0
C_DamageMeter.GetCombatSessionFromType=function(_,k)
    reads=reads+1
    return {durationSeconds=SECRET,combatSources={{name=SECRET,totalAmount=SECRET}}}
end
start("Eclipse");advance(80);finish("Eclipse",0)
Restriction=true;advance(6);assert(reads==0)
Restriction=false;Available=false;advance(4);assert(reads==0)
Available=true;F.refresh(true)
assert(reads>0 and not F.current.preview and not F.current.stats)

-- CASE Boss fights keep the client's own mark, so results, filters and advice find them
setup()
start("Eclipse");advance(104)
session(0,"Eclipse",104,20)
assert(Sessions[1].name=="(!) Eclipse")
finish("Eclipse",0);advance(7)
assert(F.current.id==0 and F.current.result=="wipe" and F.current.name=="Eclipse" and F.current.encounter==3341)
assert(F.ui.glance.shown and F.ui.glance.result.caption.text=="未击杀" and words(F.ui.glance.box.head)=="01:02–01:06 · 3 人阵亡")
start("月蚀女祭司");advance(90);session(1,"月蚀女祭司",90,20);finish("月蚀女祭司",1);advance(7)
assert(F.current.id==1 and F.current.result=="kill" and F.bossFor(F.current)==F.encounters[3341] and F.ui.glance.loot.shown)
session(2,"Restless Shade",31,5)
F.refresh();F.open("picker")
assert(listed()=="月蚀女祭司 击杀 01:30 WK")
click(F.pages.evening.frame.filter.items[4])
assert(listed()=="月蚀女祭司 未击杀 W" and F.pages.evening.frame.fight.index==2)

-- CASE A marked fight under an unlisted name takes the result, a marked boss of another name does not
setup()
start("Eclipse");advance(60)
Sessions[1]={sessionID=4,name="(!) Someone Else",durationSeconds=61}
session(5,"Trash",60,5)
Data[4],Details[4]=Data[5],Details[5]
finish("Eclipse",0);advance(7)
assert(F.current.id==4 and F.current.result=="wipe" and F.current.name=="Someone Else")
local p={name="月蚀女祭司",encounter=3341,duration=60,before={}}
assert(not F.correlate(p,{{id=6,name="荒野之王",duration=60,boss=true}}))
assert(not F.correlate(p,{{id=6,name="Someone Else",duration=60}}))
assert(not F.correlate(p,{{id=6,name="Someone Else",duration=90,boss=true}}))
assert(not F.correlate(p,{{id=6,name="Someone Else",duration=60,boss=true},{id=7,name="Another",duration=61,boss=true}}))
-- An unlisted boss marked by the client inside a raid belongs to that map.
F.resetSessions();Sessions={{sessionID=9,name="(!) Unlisted",durationSeconds=200}}
F.refresh();F.open("picker")
assert(listed():find("^%[海加尔峰%]\nUnlisted — X\n"))

-- CASE A result keeps its segment when the next boss is pulled at once
setup()
start("Eclipse");advance(104);session(1,"Eclipse",104,10)
local calls=ApiCalls
fire("ENCOUNTER_END",3341,"Eclipse",242,20,1)
-- Still in combat: the number of the segment is all that is read, and the outcome is saved with it.
assert(F.pending.segment==1 and F.results[1].result=="kill" and ForeverLensDB.fights[1].id==1 and ApiCalls==calls)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(.3)
Combat=true;fire("PLAYER_REGEN_DISABLED");fire("ENCOUNTER_START",3349,"荒野之王",242,20)
WallClock="21:50"
advance(90);session(2,"荒野之王",90,10)
fire("ENCOUNTER_END",3349,"荒野之王",242,20,0);Combat=false;fire("PLAYER_REGEN_ENABLED");advance(7)
assert(#F.history==2 and F.current.id==2 and F.current.result=="wipe" and F.current.encounter==3349)
local first=F.history[2]
assert(first.id==1 and first.result=="kill" and first.encounter==3341 and first.size==20)
-- The list shows when each fight ended, not when the meter could be read again.
assert(F.seen[1]=="21:42" and F.seen[2]=="21:50")
-- Trash that follows at once does not take the kill's report, its chat line or its card.
start("Eclipse");advance(60);session(3,"Eclipse",60,10);finish("Eclipse",1);advance(.2)
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(40);session(4,"小怪",40,10)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(1)
assert(F.current.id==3 and F.current.result=="kill" and F.index==1 and #F.history==3 and not F.cache[4])
assert(F.ui.glance.shown and F.ui.glance.name.text=="Eclipse" and Chats[#Chats]:find("Eclipse · 击杀 01:00",1,true))

-- CASE A boss pulled out of a running trash fight keeps the segment that ran on
Zone,InstanceID="raid",2981
setup()
-- The others have fought for ten seconds when this player joins in, and the boss comes with the trash.
session(1,"小怪",10,10)
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(2);Sessions[1].durationSeconds=12
fire("ENCOUNTER_START",3341,"Eclipse",242,20);advance(60)
Sessions[1].name,Sessions[1].durationSeconds="(!) Eclipse",72
fire("ENCOUNTER_END",3341,"Eclipse",242,20,1)
assert(F.pending.segment==1 and F.results[1].result=="kill")
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(1)
assert(#F.history==1 and F.current.id==1 and F.current.result=="kill")
-- One that ended a moment before this pull has not grown and stays without its result.
session(2,"Eclipse",90,10);start("Eclipse");advance(40);finish("Eclipse",0)
assert(not F.pending.segment and not F.results[2])
session(3,"Eclipse",40,10);advance(7)
assert(F.current.id==3 and F.current.result=="wipe" and not F.results[2])

-- CASE Two wipes of one length back to back are two results and no earlier pull is ever credited
setup()
for id=1,2 do
    start("Eclipse");advance(100);session(id,"Eclipse",100,10);finish("Eclipse",0);advance(.3)
    assert(F.results[id].result=="wipe" and F.pending.segment==id)
end
advance(7)
assert(F.current.id==2 and F.history[1].result=="wipe" and F.history[2].result=="wipe")
-- The meter may list a fight only after it is over. The next pull is then on, its own segment
-- is missing, and the newest one of this boss is the earlier wipe.
start("Eclipse");advance(100);finish("Eclipse",0)
session(3,"Eclipse",100,10);advance(.3)
start("Eclipse");advance(100);finish("Eclipse",1)
assert(not F.pending.segment and not F.results[3])
session(4,"Eclipse",100,10);advance(7)
assert(F.current.id==4 and F.current.result=="kill" and F.results[4].result=="kill")
-- What nobody saw stays open: the wipe is a segment without a result, never a kill.
assert(F.history[2].id==3 and not F.history[2].result and not F.results[3])
-- A boss the catalogue does not know gets no credit for the last boss either.
start("Eclipse");advance(80);finish("Eclipse",1)
session(5,"Eclipse",80,10);advance(.3)
Combat=true;fire("PLAYER_REGEN_DISABLED");fire("ENCOUNTER_START",9999,"Unlisted",242,20);advance(40)
fire("ENCOUNTER_END",9999,"Unlisted",242,20,0)
assert(not F.pending.segment and not F.results[5])
Combat=false;fire("PLAYER_REGEN_ENABLED");session(6,"Unlisted",40,10);advance(7)
assert(F.current.id==6 and F.current.encounter==9999 and F.current.result=="wipe" and not F.history[2].result)

-- CASE A segment that is listed late is never taken for the next pull
setup()
-- The kill shows up in the list when the next pull is already on. That one waits for its own segment.
start("Eclipse");advance(70);finish("Eclipse",1);advance(.2)
start("Eclipse");advance(.5);session(1,"Eclipse",70,10);advance(39.5);finish("Eclipse",0)
assert(not F.pending.segment and not next(F.results))
advance(1);session(2,"Eclipse",40,10);advance(7)
assert(F.current.id==2 and F.current.result=="wipe" and F.history[2].id==1 and not F.history[2].result)
-- With two of one length the first one listed is never taken for the second pull.
start("Eclipse");advance(60);finish("Eclipse",1);advance(.2)
start("Eclipse");advance(.5);session(3,"Eclipse",60,10);advance(59.5);finish("Eclipse",0);advance(1)
assert(not F.current.id and F.current.result=="wipe" and not F.results[3])
session(4,"Eclipse",60,10);advance(8)
assert(F.current.id==4 and F.current.result=="wipe" and not F.results[3])
-- Trash that runs into the boss is one combat. An older segment in it is still the pull before.
start("Eclipse");advance(30);finish("Eclipse",1);advance(.2)
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(1)
session(5,"Eclipse",30,10);session(6,"小怪",40,10);advance(39)
fire("ENCOUNTER_START",3341,"Eclipse",242,20);advance(50);finish("Eclipse",0)
assert(not F.pending.segment and not F.results[5])
session(7,"Eclipse",50,10);advance(7)
assert(F.current.id==7 and F.current.result=="wipe" and #ForeverLensDB.fights==3)
-- From then on everything is listed, and the number is enough again.
start("Eclipse");advance(25);session(8,"Eclipse",25,10);finish("Eclipse",1)
assert(F.pending.segment==8 and F.results[8].result=="kill")

-- CASE A reload in the middle of a boss fight keeps its result and never gives it to an earlier pull
setup()
-- What a reload forgets. Only the saved table comes back.
local function reload()
    F.encounter,F.pending,F.unlinked,F.fight,F.baseline,F.current,F.selected,F.index=nil
    F.history,F.cache,F.kept,F.known,F.results,F.seen={},{},{},{},{},{}
    ForeverLensDB=F.setup(ForeverLensDB)
    fire("PLAYER_ENTERING_WORLD",false,true)
end
start("月蚀女祭司");advance(100);session(1,"月蚀女祭司",100,10);finish("月蚀女祭司",0);advance(8)
start("月蚀女祭司");advance(50);reload();advance(30)
assert(#F.history==0 and not F.encounter and not next(F.results))
WallClock="21:50"
session(2,"月蚀女祭司",80,10);finish("月蚀女祭司",1)
assert(F.pending.segment==2 and not F.pending.duration)
advance(7)
assert(F.current.id==2 and F.current.result=="kill" and F.current.encounter==3341 and F.history[2].result=="wipe")
-- Nobody saw this pull begin, so its length is that of the segment.
assert(Chats[#Chats]:find("击杀 01:20") and F.seen[1]=="21:42" and F.seen[2]=="21:50")
-- Its own segment is late, and the newest one listed is a wipe with an outcome of its own.
start("月蚀女祭司");advance(60);session(3,"月蚀女祭司",60,10);finish("月蚀女祭司",0);advance(8)
start("月蚀女祭司");advance(50);reload();advance(10);finish("月蚀女祭司",1)
assert(not F.pending.segment)
session(4,"月蚀女祭司",60,10);advance(8)
assert(F.current==F.unlinked and F.current.result=="kill" and not F.current.stats)
assert(F.history[2].id==4 and not F.history[2].result and F.history[3].id==3 and F.history[3].result=="wipe")
for _,f in ipairs(ForeverLensDB.fights) do assert((f.result=="kill")==(f.id==2)) end
-- Number 4 has no outcome at all. It has not grown since the interface loaded, so it is over too.
start("月蚀女祭司");advance(50);reload();advance(10);finish("月蚀女祭司",1)
assert(not F.pending.segment and not F.results[4])
advance(8)
-- A client that lists the running fight shows it growing.
start("月蚀女祭司");advance(50);session(5,"月蚀女祭司",50,10);reload();advance(20)
Sessions[#Sessions].durationSeconds=70
finish("月蚀女祭司",1)
assert(F.pending.segment==5 and F.results[5].result=="kill" and not F.results[4])

-- CASE A meter reset in the middle of a boss fight keeps the result and the fights already read
setup();F.db.foldAway=false
start("Eclipse");advance(100);session(1,"Eclipse",100,10);finish("Eclipse",0);advance(8)
session(2,"小怪",30,10);F.refresh(true)
F.open("report");assert(not F.ui.report.older.enabled and #F.history==1)
assert(F.current.id==1)
start("Eclipse");advance(60)
Sessions,Data,Details={},{},{}
fire("DAMAGE_METER_RESET")
-- The wipe on screen stays, trash does not.
assert(#F.history==1 and F.current.result=="wipe" and F.index==1 and F.ui.report.name.text=="Eclipse" and F.sections.Overview.frame.shown)
advance(40)
-- The numbers start again. This is the first segment once more, with what was left of the fight.
session(1,"Eclipse",40,10);finish("Eclipse",1)
assert(F.pending.segment==1)
advance(7)
assert(F.current.id==1 and F.current.result=="kill" and F.current.duration==40 and #F.history==2)
click(F.ui.report.older)
assert(F.current.result=="wipe" and F.current.duration==100 and #F.current.stats.DamageDone.rows==10 and F.current.stats.DamageDone.rows[1].name=="Test1")
click(F.ui.report.reload)
assert(F.current.result=="wipe" and F.current.duration==100 and F.ui.report.count.text=="第 1 / 2 场")
-- One segment number, two fights. Only the later one is saved under it.
assert(#ForeverLensDB.fights==1 and ForeverLensDB.fights[1].result=="kill")
-- The same when the interface was reloaded earlier in that fight and has read no list since.
start("Eclipse");advance(20)
F.encounter,F.baseline=nil
fire("PLAYER_ENTERING_WORLD",false,true)
Sessions,Data,Details={},{},{}
fire("DAMAGE_METER_RESET")
assert(#ForeverLensDB.fights==0)

-- CASE An unreadable segment list at the end of a fight falls back to name and length
session(1,"Eclipse",60,10)
setup()
local list,off=C_DamageMeter.GetAvailableCombatSessions
C_DamageMeter.GetAvailableCombatSessions=function() if off then return off~=true and off or nil end return list() end
for id,blind in ipairs({true,true,SECRET,{SECRET,{sessionID=SECRET,name=SECRET}}}) do
    if id>1 then
        start("Eclipse");advance(50+id*20)
        session(id,"Eclipse",50+id*20,10);off=blind;finish("Eclipse",0)
        assert(not F.pending.segment and not F.results[id])
        off=nil;advance(7)
        assert(F.current.id==id and F.current.result=="wipe" and F.results[id].result=="wipe")
    end
end
-- A guess never outlives the next pull, and never reaches back to the fight from before the login.
start("Eclipse");advance(60);session(5,"Eclipse",60,10);off=true;finish("Eclipse",1);off=nil;advance(.3)
start("Eclipse");advance(30);session(6,"Eclipse",30,10);finish("Eclipse",0);advance(7)
assert(F.current.id==6 and F.current.result=="wipe" and not F.results[5] and not F.results[1])

-- CASE Saved results return after a reload only for the same segment and name no player
ForeverLensDB={fights={
    {id=1,name="月蚀女祭司",length=100,result="wipe",encounter=3341,size=20,at="20:15"},
    {id=2,name="月蚀女祭司",length=100,result="kill",encounter=3341,size=20,at="20:20"},
    {id=3,name="Other",length=80,result="kill",encounter=3341,size=20,at="20:30"},
    {id=9,name="月蚀女祭司",length=70,result="kill",encounter=3341,size=20,at="20:40"},
}}
Pulled["月蚀女祭司"]=true
session(1,"月蚀女祭司",100.8,10)
session(2,"月蚀女祭司",101.2,10)
session(3,"月蚀女祭司",80,10)
session(4,"月蚀女祭司",70,10)
setup()
-- Only the first one is the same segment. The others differ in length, in name or in number.
assert(#F.history==4 and F.history[4].result=="wipe" and F.history[4].encounter==3341 and F.history[4].size==20 and F.seen[1]=="20:15")
for i=1,3 do assert(F.history[i].boss and not F.history[i].result and not F.seen[F.history[i].id]) end
assert(not next(F.results,next(F.results)))
F.open("picker")
assert(listed()=="月蚀女祭司 未击杀 WXXX")
assert(entry(3).tip=="\n—  ·  01:41" and entry(4).tip=="20:15\n未击杀  ·  01:40")
pick(4)
assert(F.current.result=="wipe" and F.ui.report.badge.caption.text=="未击杀" and #F.current.review.group==3)
-- Forty results are kept, the oldest go first, and a fight that is read again is not saved twice.
for id=11,55 do
    start("Eclipse");advance(50+id);session(id,"Eclipse",50+id,5);finish("Eclipse",id%2);advance(7)
end
local list=ForeverLensDB.fights
assert(#list==40 and list[1].id==16 and list[40].id==55 and list[40].result=="kill" and list[39].result=="wipe")
F.refresh(true);F.refresh(true)
assert(#list==40 and list[40].id==55 and list[40].length==105)
-- The members of those fights are on screen and nowhere in the saved table.
assert(F.current.stats.DamageDone.rows[1].name=="Test1")
local fields={id=1,name=1,length=1,result=1,encounter=1,size=1,at=1,when=1,pull=1,map=1,kind=1}
for _,f in ipairs(list) do
    for key in pairs(f) do assert(fields[key], key) end
end
local function names(t)
    for key,value in pairs(t) do
        assert(type(key)~="string" or not key:find("Test%d"))
        assert(type(value)~="string" or not value:find("Test%d"))
        if type(value)=="table" then names(value) end
    end
end
names(ForeverLensDB)
-- A meter reset takes along the outcomes of the segments that are gone, and no others.
while #Sessions>2 do table.remove(Sessions,1) end
fire("DAMAGE_METER_RESET")
list=ForeverLensDB.fights
assert(#list==2 and list[1].id==54 and list[2].id==55 and list[2].result=="kill")

-- CASE Damaged saved results are dropped and never break the list
ForeverLensDB={fights={
    {id=1,name="月蚀女祭司",length=100,result="wipe",encounter=3341,size=20,at="20:15",player="Test1"},
    {id="1",name="月蚀女祭司",length=100,result="wipe",encounter=3341},
    {id=2,name=7,length=100,result="wipe",encounter=3341},
    {id=3,name="月蚀女祭司",length=100,result="draw",encounter=3341},
    {id=4,name="月蚀女祭司",length=100,result="kill"},
    "月蚀女祭司",
    {id=5,name="月蚀女祭司",length="100",result="kill",encounter=3341,size=-5,at=2015},
    {id=6,name="月蚀女祭司",length=0/0,result="kill",encounter=3341},
}}
Pulled["月蚀女祭司"]=true
for id=1,6 do session(id,"月蚀女祭司",100,5) end
setup()
local list=ForeverLensDB.fights
assert(#list==3 and list[1].id==1 and list[2].id==5 and list[3].id==6)
assert(not list[1].player and not list[2].length and not list[2].size and not list[2].at and not list[3].length)
-- A result that has lost its length fits no segment.
assert(#F.history==6 and F.history[6].result=="wipe")
for i=1,5 do assert(not F.history[i].result) end
F.open("picker")
assert(listed()=="月蚀女祭司 未击杀 WXXXXX")
start("Eclipse");advance(60);session(7,"Eclipse",60,5);finish("Eclipse",1);advance(7)
assert(#list==4 and list[4].id==7 and F.current.result=="kill")
for _,odd in ipairs({"none",5,true,{a=1},{[3]={id=1}}}) do
    assert(#F.setup({fights=odd}).fights==0)
end
assert(#F.setup().fights==0 and #F.setup("x").fights==0)
-- A list that grew too long elsewhere is back at its limit with the next result.
local long={}
for id=1,60 do long[id]={id=1000+id,name="Eclipse",length=50,result="kill",encounter=3341} end
ForeverLensDB=F.setup({fights=long})
start("Eclipse");advance(70);session(8,"Eclipse",70,5);finish("Eclipse",0);advance(7)
assert(#F.db.fights==40 and F.db.fights[40].id==8 and F.db.fights[1].id==1022 and F.current.result=="wipe")

-- CASE Members keep their names after leaving, even if nothing was open when the fight ended
setup()
F.db.glance="off"
start("Eclipse");advance(104)
session(0,"Eclipse",104,5)
finish("Eclipse",1);advance(7)
assert(not F.ui.root and not (F.ui.glance and F.ui.glance.shown))
leave("A1","A3")
Zone="none";fire("ZONE_CHANGED_NEW_AREA");advance(30)
SlashCmdList.FOREVERLENS("")
F.open("DamageDone")
local r=F.sections.Ranking.frame
assert(F.current.result=="kill" and r.rows[1].name.text=="Test1" and r.rows[3].name.text=="Test3")
click(F.ui.report.reload)
assert(r.rows[1].name.text=="Test1" and r.rows[3].name.text=="Test3" and r.rows[1].cells[2].text=="5,000")
tab("Deaths")
assert(words(F.sections.Deaths.frame.detail.who):find("^Test1 "))
-- A fight that was never read shows the numbers without inventing names.
raidSession(1,30,3);leave("A2")
F.refresh(true);F.select(1);F.open("DamageDone")
assert(F.current.id==1 and r.rows[2].name.text=="我")
click(F.ui.report.older)
assert(F.current.id==0 and r.rows[1].name.text=="Test1")

-- CASE Late rows of a boss fight are read without a viewer, then the segment is left alone
setup()
F.db.glance="off"
start("Eclipse");advance(60)
session(0,"Eclipse",60,2)
finish("Eclipse",0);advance(1)
assert(F.cache[0] and #F.cache[0].stats.DamageDone.rows==2)
session(0,"Eclipse",60,20);table.remove(Sessions,1)
advance(6)
assert(#F.cache[0].stats.DamageDone.rows==20 and F.current==F.cache[0])
local calls=ApiCalls
advance(40)
assert(ApiCalls==calls)
-- A segment that is recognized late gets its second read too.
start("Eclipse");advance(50);finish("Eclipse",1)
advance(5.5);session(1,"Eclipse",50,3);advance(1)
assert(F.current.id==1 and F.current.result=="kill")
session(1,"Eclipse",50,20);table.remove(Sessions)
advance(5)
assert(#F.cache[1].stats.DamageDone.rows==20)

-- CASE A recap shows the health before each event, falls and lava by name, and who dealt the hit
setup()
session(3,"月蚀女祭司",200,5)
F.results[3]={encounter=3341,result="wipe",size=5}
Recaps[1]={
    {event="SWING_DAMAGE",timestamp=100,amount=27,overkill=14,currentHP=13,sourceName="Molten Elemental Smitecrust",
        sourceGUID="Creature-0-4170-389-12345-11321-0000000A01",hideCaster=false},
    {event="SWING_DAMAGE",timestamp=98,amount=300,overkill=-1,currentHP=313,sourceName="Molten Elemental Flashs",
        sourceGUID="Creature-0-4170-389-12345-11321-0000000A01"},
}
Recaps[2]={{event="ENVIRONMENTAL_DAMAGE",timestamp=100,amount=5200,overkill=1700,currentHP=3500,environmentalType="Falling",hideCaster=true,sourceName="?"}}
Recaps[3]={
    {event="ENVIRONMENTAL_DAMAGE",timestamp=100,amount=600,overkill=0,currentHP=600,environmentalType="Lava"},
    {event="ENVIRONMENTAL_DAMAGE",timestamp=99,amount=50,overkill=-1,currentHP=0,environmentalType="Unheard"},
}
F.refresh(true);F.open("Deaths")
local v=F.sections.Deaths.frame
local d,rows=v.detail,v.roll.rows
assert(rows[1].hit.text=="近战攻击" and rows[1].share.text=="3%" and rows[1].tip:find("Molten Elemental"))
assert(words(d.rows[1].what)=="近战攻击 · Molten Elemental" and d.rows[1].share.text=="3%" and d.rows[1].when.text=="0.0 秒")
assert(d.rows[1].tip:find("27  ·  过量 14",1,true) and d.rows[1].tip:find("受击前生命  13 / 400",1,true))
assert(d.rows[2].share.text=="78%" and d.rows[2].tip:find("Molten Elemental") and d.rows[2].tip:find("313 / 400",1,true))
assert(not d.rows[2].tip:find("过量"))
click(rows[2])
assert(rows[2].hit.text=="坠落" and words(d.rows[1].what):find("^坠落") and d.rows[1].share.text=="100%")
-- A fall has no attacker. The placeholder the client puts there is not a name.
assert(d.rows[1].what.icons[1].tex.iconID:find("quickrecovery") and not d.rows[1].tip:find("?",1,true) and d.rows[1].tip:find("过量 1,700"))
click(rows[3])
assert(rows[3].hit.text=="Lava" and not d.rows[1].tip:find("过量"))
assert(words(d.rows[2].what)=="环境伤害" and d.rows[2].share.text=="")
for _,row in ipairs(F.current.stats.Deaths.rows) do assert(not row.unconfirmed) end
for _,o in ipairs(UIObjects) do assert(not (o.tip or ""):find("Smitecrust") and not (o.text or ""):find("Flashs")) end

-- CASE A creature is named by what its hits have in common, or not at all
setup()
local function by(name,kind,unit) return {event="SWING_DAMAGE",timestamp=100-#name/100,amount=5,overkill=-1,currentHP=50,sourceName=name,
    sourceGUID="Creature-0-1-1-1-"..kind.."-"..unit} end
Zone,InstanceID="raid",2981
session(3,"月蚀女祭司",200,5)
Recaps[1]={by("熔火元素 甲乙",11321,"A"),by("Snow Leopard Nub",1201,"B"),by("Snow Leopard Nub",1201,"B"),by("Shield Guard",888,"C"),
    by("Molten Elemental",777,"D"),by("Kathris Shade Nub",901,"E"),by("月蚀女祭司 丙",250000,"F"),{event="SWING_DAMAGE",timestamp=1,amount=5,sourceName="Fluffy Moss",sourceGUID="Player-1-0A"},
    by("影牙督军-沙昆达",555,"H"),by("Night-Elf Ghoul Nub",444,"I"),by("月蚀女祭司-丁",250001,"J")}
Recaps[2]={by("熔火元素 丙丁",11321,"A"),by("Shield Guard",888,"G"),by("Molten Elemental Aaa",777,"D"),by("影牙督军-史密斯",555,"H"),
    by("Night-Elf Ghoul Moss",444,"I")}
Recaps[3]={}
F.refresh(true)
local got={}
for _,row in ipairs(F.current.stats.Deaths.rows) do
    for _,e in ipairs(row.entries) do got[(e.from or ""):match("%-(%d+)%-%u$") or "player"]=e.by or "none" end
end
assert(got["11321"]=="熔火元素" and got["888"]=="Shield Guard" and got["777"]=="Molten Elemental" and got["250000"]=="月蚀女祭司")
assert(got["1201"]=="none" and got["901"]=="none" and got.player=="none")
assert(got["555"]=="影牙督军" and got["444"]=="Night-Elf Ghoul" and got["250001"]=="月蚀女祭司")

-- CASE A member is never named as the dealer, so hidden names stay hidden
setup()
Zone,InstanceID="raid",2981
session(3,"月蚀女祭司",200,5)
Recaps[1]={{event="SPELL_DAMAGE",timestamp=100,spellId=1258971,spellName="Mycosis",amount=900,overkill=20,currentHP=880,sourceName="Test1",sourceGUID="Player-1-0A"},
    {event="SWING_DAMAGE",timestamp=99,amount=300,overkill=-1,currentHP=1180,sourceName="Test4",sourceGUID="Player-1-0B"},
    {event="SWING_DAMAGE",timestamp=98,amount=300,overkill=-1,currentHP=1480,sourceName="月蚀女祭司 甲",sourceGUID="Creature-0-1-1-1-3341-0A"}}
local function seen() for _,o in ipairs(UIObjects) do if o:IsVisible() and ((o.text or ""):find("Test%d") or (o.tip or ""):find("Test%d")) then return true end end end
F.refresh(true);F.open("Deaths")
assert(seen() and words(F.sections.Deaths.frame.detail.rows[2].what)=="近战攻击")
F.db.hideNames=true;F.draw()
local d=F.sections.Deaths.frame.detail
assert(not seen() and words(d.rows[2].what)=="近战攻击" and words(d.rows[3].what)=="近战攻击 · 月蚀女祭司")

-- CASE A report that keeps its names gives way once the fight went on
setup()
raidSession(1,20,5)
F.refresh(true);F.open("DamageDone")
assert(F.current.stats.DamageDone.total==15000)
F.ui.root:Hide()
raidSession(1,50,5);table.remove(Sessions,1)
for _,src in ipairs(Data[1][0].combatSources) do src.totalAmount=src.totalAmount*2 end
leave("A4");F.refresh(true)
assert(F.current.stats.DamageDone.total==30000 and F.current.duration==50)
-- The length alone may still be corrected after the end. Names are kept then.
raidSession(2,20,5);F.refresh(true);leave("A5")
Sessions[#Sessions].durationSeconds=22;F.refresh(true)
assert(F.current.id==2 and F.current.stats.DamageDone.rows[5].name=="Test5")

-- CASE A kill followed at once by the next pull is read again after it
setup()
start("Eclipse");advance(60);session(0,"Eclipse",60,2);finish("Eclipse",1);advance(1)
assert(#F.cache[0].stats.DamageDone.rows==2)
Combat=true;fire("PLAYER_REGEN_DISABLED");session(0,"Eclipse",60,20);table.remove(Sessions,1)
advance(35);session(1,"Trash",35,20);Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
assert(#F.cache[0].stats.DamageDone.rows==20 and F.cache[0].result=="kill" and F.current.id==0 and #F.history==1)
local calls=ApiCalls
advance(40)
assert(ApiCalls==calls)

-- CASE A loot row keeps its text when the client has no data for the item
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.loot[3341]={901,902,903}
F.items={}
for i=901,903 do F.items[i]={6000+i,4,"装备"..i,"Gear"..i,nil,nil,nil,72,1} end
local ready={}
C_Item={
    IsItemDataCachedByID=function(id) return ready[id]==true end,
    GetItemNameByID=function(id) return ready[id] and "客户端"..id or nil end,
    GetItemIconByID=function(id) return 7000+id end,
    RequestLoadItemDataByID=function() end,
}
-- An item without data hides the tooltip, and a hidden tooltip has no owner.
local tip=GameTooltip
function tip:Hide() self.shown,self.owner=false,nil end
function tip:SetOwner(owner) self:Hide();self.owner=owner end
function tip:ClearLines() self.text,self.lines=nil,0 end
function tip:NumLines() return self.lines or 0 end
function tip:Show() self.shown=self.owner~=nil and (self.lines or 0)>0 end
function tip:SetText(text) self.text,self.lines=text,1;self:Show() end
function tip:GetOwner() return self.owner end
function tip:IsOwned(frame) return self.owner==frame end
function tip:GetItem() if self.item then return "x","|Hitem:"..self.item..":0|h[x]|h",self.item end end
local function show(self,id)
    self.item=nil
    if not ready[id] then self:Hide();return false end
    self.item,self.text,self.lines=id,"native "..id,3;self:Show()
    return true
end
function tip:SetItemByID(id) return show(self,id) end
function tip:SetHyperlink(link) return show(self,tonumber(link:match("%d+"))) end
F.openJournal("loot",F.encounters[3341])
local rows=F.ui.loot.rows
rows[1].scripts.OnEnter(rows[1])
assert(tip.shown and tip.text:find("装备901"))
fire("ITEM_DATA_LOAD_RESULT",901,false);advance(.1)
assert(tip.shown and tip:IsOwned(rows[1]) and tip.text:find("装备901"))
rows[1].scripts.OnLeave(rows[1]);rows[1].scripts.OnEnter(rows[1])
assert(tip.shown and tip.text:find("装备901"))
-- No answer at all is the same, and data that comes later still replaces our text.
rows[1].scripts.OnLeave(rows[1]);rows[2].scripts.OnEnter(rows[2]);advance(5)
assert(tip.shown and tip:IsOwned(rows[2]) and tip.text:find("装备902"))
rows[2].scripts.OnLeave(rows[2]);rows[3].scripts.OnEnter(rows[3])
ready[903]=true;fire("ITEM_DATA_LOAD_RESULT",903,true);advance(.1)
assert(tip.shown and tip.text=="native 903")

-- CASE The guide takes the role that a raid assigns after the first look
setup()
local role="NONE"
function UnitGroupRolesAssigned() return role end
F.openGuide("3341")
assert(F.ui.role==2)
F.ui.root:Hide()
role="TANK"
F.openGuide("3341")
assert(F.ui.role==1)
-- A role the player picked stays, whatever the raid says.
click(F.ui.tactics.roles.items[3])
role="DAMAGER"
F.openGuide("3341")
assert(F.ui.role==3)

-- CASE A loading screen during a boss fight does not lose the pull
setup()
Zone,InstanceID="raid",2959
local fighting=false
-- The global of the same name is only a fallback, and a client may leave it out.
IsEncounterInProgress=nil
C_InstanceEncounter={IsEncounterInProgress=function() return fighting end}
fire("ZONE_CHANGED_NEW_AREA");advance(5)
fighting=true;start("Eclipse");advance(60)
fire("PLAYER_ENTERING_WORLD",false,false);advance(60)
assert(F.locked())
fighting=false;finish("Eclipse",1);advance(1)
session(7,"Eclipse",120,20);fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,7);advance(8)
F.open("Overview")
assert(F.current.id==7 and F.current.result=="kill")
-- The fight ended while the loading screen was up.
fighting=true;start("Eclipse");advance(20);Combat=false;fighting=false
fire("PLAYER_ENTERING_WORLD",false,false);advance(1)
assert(not F.locked())

-- CASE A re-pull whose first hit falls on the reread six seconds after the wipe keeps its result
setup()
start("Eclipse");advance(60);session(1,"Eclipse",60,10);finish("Eclipse",0)
advance(5.9);session(2,"Eclipse",0,10)
advance(.3)
fire("ENCOUNTER_START",3341,"Eclipse",242,20)
advance(1);Combat=true;fire("PLAYER_REGEN_DISABLED")
advance(50);Sessions[2].durationSeconds=51
finish("Eclipse",1);advance(7)
assert(F.results[2] and F.results[2].result=="kill")

-- CASE A boss dragged into the others' trash fight keeps its result for a player who was not in combat
Zone,InstanceID="raid",2981
setup()
session(1,"小怪",10,10);fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,1);advance(1)
Pulled["Eclipse"]=true;Sessions[1].name,Sessions[1].durationSeconds="(!) Eclipse",12
fire("ENCOUNTER_START",3341,"Eclipse",242,20)
advance(1);Combat=true;fire("PLAYER_REGEN_DISABLED")
advance(60);Sessions[1].durationSeconds=73
finish("Eclipse",1);advance(7)
assert(F.results[1] and F.results[1].result=="kill")

-- CASE The next pull does not take over a kill that found no segment
Zone,InstanceID="raid",2981
setup()
session(1,"Eclipse",0,10);fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,1);advance(1)
fire("ENCOUNTER_START",3341,"Eclipse",242,20);Combat=true;fire("PLAYER_REGEN_DISABLED")
advance(40);Sessions[1].name,Sessions[1].durationSeconds="(!) Eclipse",41
finish("Eclipse",1);advance(.3)
session(2,"Eclipse",0,10);advance(.2)
fire("ENCOUNTER_START",3341,"Eclipse",242,20);Combat=true;fire("PLAYER_REGEN_DISABLED")
advance(70);Sessions[2].durationSeconds=70
finish("Eclipse",0);advance(7)
assert(not F.results[2] or F.results[2].result=="wipe")
assert(F.results[1] and F.results[1].result=="kill")

-- CASE A reset during a pull with the rest of it already listed keeps the result
setup()
start("Eclipse");advance(40)
session(1,"Eclipse",1,10);fire("DAMAGE_METER_RESET")
advance(60);Sessions[1].durationSeconds=61
finish("Eclipse",1);advance(7)
assert(F.results[1] and F.results[1].result=="kill")

-- CASE Others who hit something do not take the card or the report away
setup()
start("Eclipse");advance(60);session(1,"Eclipse",60,10);finish("Eclipse",1);advance(3)
local card=F.ui.glance
assert(card.shown and card.name.text=="Eclipse")
advance(3);session(2,"老鼠",0,2)
local began=GetTime()
local function blow()
    advance(2);Sessions[2].durationSeconds=GetTime()-began
    fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,2);advance(1)
end
blow()
assert(card.shown and card.name.text=="Eclipse" and card.loot.shown)
-- The same with the report. Opening it, the refresh button and a command stay with the kill.
for _=1,5 do blow() end
SlashCmdList.FOREVERLENS("")
assert(F.ui.root.shown and F.ui.view=="home" and F.current.id==1 and #F.history==1)
click(F.ui.nav.report)
click(F.ui.report.reload);SlashCmdList.FOREVERLENS("status");SlashCmdList.FOREVERLENS("review")
assert(F.current.id==1)
-- What is over is not read again for every blow of the others.
advance(1)
local calls=ApiCalls
for _=1,20 do blow() end
assert(F.current.id==1 and ApiCalls-calls<=20)
-- Even the player's own trash fight cannot replace the selected report.
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(20)
session(3,"小怪",20,5);Combat=false;fire("PLAYER_REGEN_ENABLED");advance(3)
assert(F.current.id==1 and F.index==1 and #F.history==1)
F.select(2)
assert(F.current.id==1 and not F.cache[2] and not F.cache[3])

-- CASE After a reload the others' fight does not replace the report either
Pulled["月蚀女祭司"]=true;session(1,"月蚀女祭司",60,10)
setup()
F.open("Overview")
assert(F.current.id==1)
session(2,"老鼠",3,2);fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,2);advance(1)
assert(F.current.id==1 and #F.history==1 and not F.cache[2])

-- CASE Logging out inside an instance stops our log, a reload does not
Zone,InstanceID="raid",2959
setup();advance(3)
assert(Logging and F.ownLog and #LogWrites==1)
-- A countdown that was cancelled changes nothing.
fire("PLAYER_CAMPING");advance(5);fire("LOGOUT_CANCEL")
fire("PLAYER_LOGOUT")
assert(Logging and F.account.log)
fire("PLAYER_CAMPING");advance(20);fire("PLAYER_LOGOUT")
assert(not Logging and not F.ownLog and not F.account.log and #LogWrites==2)

-- CASE A logout while the others still fight the boss stops our log too, a reload leaves it running
Zone,InstanceID="raid",2981
local fighting=false
IsEncounterInProgress=nil
C_InstanceEncounter={IsEncounterInProgress=function() return fighting end}
setup();advance(3)
assert(Logging and F.ownLog and #LogWrites==1)
-- The player dies early. That ends combat for this player, not for the group that fights on.
for _,m in ipairs(squad(20,true)) do m.combat=true end
fighting=true;start("月蚀女祭司");advance(40)
Combat,Dead=false,true;fire("PLAYER_REGEN_ENABLED");advance(15)
assert(F.locked())
fire("PLAYER_LOGOUT")
assert(Logging and F.account.log and #LogWrites==1)
fire("PLAYER_CAMPING");advance(20);fire("PLAYER_LOGOUT")
assert(not Logging and not F.ownLog and not F.account.log and #LogWrites==2)

-- CASE A logout in the same fight as a reload stops our log as well
Zone,InstanceID,Logging="raid",2981,true
IsEncounterInProgress=nil
C_InstanceEncounter={IsEncounterInProgress=function() return true end}
ForeverLensAccount={log={}}
fire("ADDON_LOADED","ForeverLens")
fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",false,true);advance(8)
-- The player is dead and the others fight on, so nobody has asked yet whether the log runs.
assert(F.ownLog and F.logging()==nil and F.locked() and #LogWrites==0)
fire("PLAYER_CAMPING");advance(20);fire("PLAYER_LOGOUT")
assert(not Logging and not F.ownLog and not F.account.log and #LogWrites==1)

-- CASE A quit from inside an instance stops our log and leaves the player's own alone
Zone,InstanceID="raid",2959
setup();advance(3)
fire("PLAYER_QUITING");advance(20);fire("PLAYER_LOGOUT")
assert(not Logging and not F.ownLog and #LogWrites==2)
LoggingCombat(true)
fire("PLAYER_QUITING");advance(20);fire("PLAYER_LOGOUT")
assert(Logging and #LogWrites==3)

-- CASE A login keeps the results of listed segments and drops those of an earlier evening
local function record(id,length,result,at,when)
    return {id=id,name="Eclipse",length=length,result=result,encounter=3341,size=20,at=at,when=when}
end
local now=1000000
function time() return now end
Pulled["Eclipse"]=true
ForeverLensDB={fights={record(1,60,"wipe","20:15",now-600),record(2,70,"kill","20:20",now-80000),
    record(3,40,"wipe","20:31",now-80000),record(7,50,"kill","20:40",now-80000)}}
fire("ADDON_LOADED","ForeverLens");fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",true,false)
-- The list of the client may come a moment after the login.
advance(3)
session(1,"Eclipse",60,5);session(3,"Eclipse",40,5);session(4,"小怪",20,5)
fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,4);advance(5)
local fights=ForeverLensDB.fights
assert(#fights==2 and fights[1].id==1 and fights[2].id==3)
assert(#F.history==2 and F.history[1].result=="wipe" and F.history[2].result=="wipe")
-- The time of another evening would read as tonight's.
assert(F.seen[1]=="20:15" and F.seen[3]~="20:31")
-- Others pull the same boss while this player is outside. It runs past the length of an old kill.
session(7,"Eclipse",50,5);fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,7);advance(1)
assert(#F.history==2 and F.history[1].id==3 and not F.results[7] and not F.cache[7])

-- CASE A pull without an announced end does not keep the addon in combat
setup()
local fighting=true
C_InstanceEncounter={IsEncounterInProgress=function() return fighting end}
start("Eclipse");advance(30)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(7)
-- The player is dead or away, the others still fight.
assert(F.encounter)
fighting=false;fire("PLAYER_REGEN_ENABLED");advance(7)
assert(not F.encounter and not F.locked())

-- CASE BiS links real tokens, supports both factions for each list and remembers the selected item
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local ui=F.ui
SlashCmdList.FOREVERLENS("bis")
local p=ui.best
assert(ui.view=="best" and p.shown and ui.nav.best.line.shown and not F.watching() and #F.bis.classes==9)
assert(not p.ready and not p.poses[1].shown and p.badge.tex.shown)
local profiles,talents,unique=0,0,{}
for index,c in ipairs(F.bis.classes) do
    click(p.class);click(F.menus.classes.frame.buttons[index])
    assert(p.class.caption.text==c.name and not ui.menu)
    for j,spec in ipairs(c.specs) do
        click(p.specs[j])
        for phase=1,spec.prep and 2 or 1 do
            if phase==2 then click(p.phase) end
            profiles=profiles+1
            local ids=phase==2 and spec.prep or spec.ids
            assert(#ids==17)
            for _,horde in ipairs({false,true}) do
                if horde then click(p.faction) end
                for slot,id in ipairs(ids) do
                    local row=p.rows[slot]
                    if horde then id=F.bis.horde[id] or id end
                    click(row)
                    if id>0 then
                        unique[id]=true
                        assert(row.itemID==id and row.shown and row.caption.text==F.bis.items[id][3])
                        assert(row.origin==p.path.text and p.path.text~="" and p.active==id)
                        assert(F.itemSummary(id):find("\n") and not F.itemSummary(id):find("暂缺"))
                        assert(not p.drop or F.items[p.drop])
                    else
                        assert(slot==16 and not row.itemID and not p.drop and row.caption.text=="双手武器占用")
                    end
                end
                if horde then click(p.faction) end
            end
        end
    end
    click(p.modes.talents)
    for t,tree in ipairs(c.talents) do
        assert(#tree.nodes<=#p.trees[t].nodes)
        for i,n in ipairs(tree.nodes) do
            talents=talents+1
            local b=p.trees[t].nodes[i]
            assert(b.shown and b.tip:find(n.name,1,true) and b.tip:find(n.ranks[1],1,true))
            assert(b.rankBg.shown and b.rank.text:match("^%d/%d$") and not b.tip:find("$",1,true))
        end
    end
    assert(p.talentGrid.w==820 and not p.hero.shown and not p.rows[1].shown)
    for j in ipairs(c.specs) do
        click(p.specs[j])
        for mode=1,2 do
            click(p.styles[mode])
            local plan=c.plans[j][mode]
            assert(p.plan==plan and p.step==1 and not p.backStep.enabled)
            local spent,byTree=0,{0,0,0}
            for k,s in ipairs(plan.steps) do
                local b=p.byId[s.id]
                assert(b.step==s and b.order==k and b.rank.text==s.rank.."/"..#b.node.ranks)
                assert(s.first==spent+1 and s.last==spent+s.rank and s.rank<=#b.node.ranks)
                assert(b.tip:find(b.node.ranks[#b.node.ranks],1,true))
                for _,parent in ipairs(b.node.requires) do
                    local prev=p.byId[parent]
                    assert(prev.order<k and prev.step.rank==#prev.node.ranks and b.tip:find(prev.node.name,1,true))
                end
                assert(byTree[s.tab]>=(b.node.tier-1)*5)
                byTree[s.tab]=byTree[s.tab]+s.rank
                spent=s.last
                click(b);assert(p.step==k and b.focus.shown and p.name.text:find(b.node.name,1,true))
            end
            assert(spent==51 and not p.nextStep.enabled and table.concat(byTree,"/")==table.concat(plan.points,"/"))
            click(p.backStep);assert(p.step==#plan.steps-1);click(p.nextStep)
        end
    end
    click(p.modes.best)
end
local n=0
for _ in pairs(unique) do n=n+1 end
assert(profiles==30 and n==252 and talents==467)
click(p.class);click(F.menus.classes.frame.buttons[3]);click(p.specs[2]);click(p.rows[3])
assert(p.drop==279028 and p.active==280897 and p.path.text:find("斯坦索姆"))
click(p.jump)
assert(ui.view=="loot" and ui.book.query=="#279028" and not p.shown)
click(ui.nav.best)
assert(ui.best==p and p.rows[3].selected and not p.rows[2].selected and p.active==280897 and p.drop==279028)
assert(not Subscriptions.ITEM_DATA_LOAD_RESULT)

-- CASE BiS local gear, ranks and outfit previews never touch restricted combat data
setup()
local make=CreateFrame
local models,dressed,views,angle,read,hover=0,0,0,0,0,0
local function safe()
    if Combat or Restriction then Violations=Violations+1 end
end
function CreateFrame(kind,...)
    local frame=make(kind,...)
    if kind=="DressUpModel" then
        safe()
        models=models+1
        function frame:SetUnit(unit) safe();assert(unit=="player");return true end
        function frame:Dress() safe();dressed=dressed+1 end
        function frame:TryOn(item)
            safe();views=views+1
            assert(item:match("^item:%d+$"))
            return 0
        end
        function frame:SetAnimation(id) safe();self.pose=id end
        function frame:SetRotation(value) safe();angle=value end
    end
    return frame
end
function UnitClass() safe();return "猎人","HUNTER" end
function UnitFactionGroup() safe();return "Horde" end
local inventory={[3]=280897,[11]=280212,[12]=278433,[16]=279910}
function GetInventoryItemID(unit,slot)
    safe();read=read+1
    assert(unit=="player")
    return inventory[slot]
end
function GetInventoryItemLink(_,slot)
    safe()
    return slot==16 and "|cff1111ff|Hitem:279910:2564::::::0:0:60|h[abc]|h|r" or SECRET
end
C_SpecializationInfo={
    GetSpecializationInfo=function(index)
        safe()
        return index,nil,nil,nil,nil,nil,({5,41,5})[index]
    end,
    GetTalentInfo=function(q)
        safe()
        if q.specializationIndex==1 and q.talentIndex==1 then return {rank=2,maxRank=5,tier=1,column=2} end
        if q.talentIndex==2 then return {rank=SECRET,maxRank=SECRET,tier=SECRET,column=SECRET} end
        return SECRET
    end
}
function GameTooltip:SetHyperlink(link) safe();hover=hover+1;self:SetText(link) end
F.open()
assert(models==0 and read==0)
click(F.ui.nav.best)
local p=F.ui.best
assert(models==1 and dressed==1 and read==17 and p.ready and not p.badge.tex.shown)
assert(p.specs[2].line.shown and p.class.caption.text=="猎人" and p.faction.caption.text=="部落")
assert(p.progress.text=="3 / 16" and p.rows[11].check.shown and p.rows[12].check.shown)
click(p.next);assert(angle>0);click(p.prev);assert(angle==0)
assert(not F.ui.nav.gear and p.outfit and p.model.pose==0)
click(p.rows[3]);click(p.poses[2])
assert(views==10 and p.model.pose==27 and p.outfit)
click(p.poses[1]);assert(p.model.pose==0 and dressed==1 and models==1)
click(p.modes.talents)
local b=p.trees[1].nodes[1]
assert(p.pointsLabel.text:find("7/39/5") and b.rank.text~="2" and b.tip:find("等级 3") and b.rankBg.shown)
b.scripts.OnEnter(b);assert(GameTooltip.text:find("致命守护"));b.scripts.OnLeave(b)
click(p.styles[2]);assert(p.pointsLabel.text:find("0/40/11") and b.rank.text=="0/5")
SlashCmdList.FOREVERLENS("gear")
assert(p.hero.shown and p.outfit and not p.talentGrid.shown and models==1)
inventory[16]=p.rows[15].itemID
function GetInventoryItemLink(_,slot)
    safe()
    if slot==16 then return "|Hitem:"..inventory[16]..":2564::::::0:0:60|h[abc]|h" end
    return SECRET
end
fire("PLAYER_EQUIPMENT_CHANGED");advance(.2)
b=p.rows[15]
b.scripts.OnEnter(b)
assert(b.check.shown and hover==1 and GameTooltip.text=="item:"..inventory[16]..":2564::::::0:0:60")
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(not p.model.shown and hover==1 and not p.poses[2].shown)
click(p.modes.talents)
fire("PLAYER_EQUIPMENT_CHANGED")
advance(1)
assert(read==34 and models==1 and p.pointsLabel.text:find("0/40/11"))
inventory[3]=nil
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(3)
assert(not p.hero.shown and models==1)
click(p.modes.best)
assert(read==51 and p.progress.text=="3 / 16" and p.model.shown)
inventory[3]=280897
fire("PLAYER_EQUIPMENT_CHANGED");fire("PLAYER_TALENT_UPDATE");advance(.2)
assert(read==68 and p.progress.text=="4 / 16")
click(p.class);click(F.menus.classes.frame.buttons[1])
assert(not p.pointsLabel.text:find("41 /"))
click(p.class);click(F.menus.classes.frame.buttons[3]);click(p.specs[2])
inventory[3]=SECRET
fire("PLAYER_EQUIPMENT_CHANGED");advance(.2)
assert(not p.rows[3].check.shown and p.progress.text=="BiS")
F.ui.root:Hide()
assert(not Subscriptions.PLAYER_EQUIPMENT_CHANGED and not Subscriptions.PLAYER_TALENT_UPDATE)

-- CASE BiS cold combat visit uses offline facts, progressive cache updates and no-model fallback
setup()
local requests,reads,ready=0,0,false
local old=CreateFrame
function CreateFrame(kind,...)
    if kind=="DressUpModel" then assert(not Combat);reads=reads+1;error("no model") end
    return old(kind,...)
end
C_Item={
    IsItemDataCachedByID=function(id) if Combat then Violations=Violations+1 end;return ready end,
    GetItemNameByID=function(id) return "缓存"..id end,
    RequestLoadItemDataByID=function(id) if Combat then Violations=Violations+1 end;requests=requests+1 end
}
Combat=true;fire("PLAYER_REGEN_DISABLED")
F.showBest(false)
local p=F.ui.best
local row=p.rows[1]
row.scripts.OnEnter(row)
assert(requests==0 and reads==0 and not p.model and GameTooltip.text:find("耐力"))
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(1)
assert(reads==1 and requests>0 and requests<=17 and p.badge.tex.shown)
ready=true
fire("ITEM_DATA_LOAD_RESULT",row.itemID,true);advance(.1)
assert(row.caption.text=="缓存"..row.itemID and GameTooltip.text:find("缓存"))
click(F.ui.nav.report)
assert(not Subscriptions.ITEM_DATA_LOAD_RESULT and not GameTooltip.shown)
click(F.ui.nav.best);assert(reads==1)
click(p.modes.talents)
assert(not p.hero.shown and p.talentGrid.shown)

-- CASE BiS dressing room waits for geometry, rotates only during a drag and fits weapons to the correct hands
setup()
local make=CreateFrame
local models,binds,dresses,x,rotation,distance,calls=0,0,0,200,0,1,{}
local geo=false
local later,failed,clears=false,false,0
local function safe() assert(not Combat and not Restriction) end
function GetCursorPosition() safe();return x,300 end
function UnitClass() return "Warrior","WARRIOR" end
function CreateFrame(kind,...)
    local f=make(kind,...)
    if kind=="DressUpModel" then
        safe()
        models=models+1
        function f:SetUnit(token,blend,native)
            safe();assert(token=="player" and not blend and native)
            binds=binds+1
            return binds>1
        end
        function f:Dress() safe();dresses=dresses+1 end
        function f:IsGeoReady() safe();return geo end
        function f:Undress() safe();clears=clears+1 end
        function f:SetRotation(r,animate) safe();assert(not animate);rotation=r end
        function f:SetCamDistanceScale(n) safe();distance=n end
        function f:HasAnimation(id) safe();return id~=29 end
        function f:SetAnimation(id) safe();self.pose=id;self.changes=(self.changes or 0)+1 end
        function f:SetSheathed(v) safe();self.sheathed=v end
        function f:TryOn(link,hand)
            safe()
            calls[#calls+1]={link,hand}
            if later then return 3 end
            if failed then return 2 end
            return 0
        end
    end
    return f
end
F.showBest(false)
local p=F.ui.best
local m=p.model
assert(p.loading and p.figure.shown and not p.poses[1].shown and m.alpha==0)
advance(.2)
assert(p.loading and binds==2 and dresses==1 and not p.ready)
geo=true;advance(.5)
assert(p.ready and m.alpha==1 and p.liveLabel.shown and not p.figure.shown and models==1)
assert(#calls==10 and p.outfit and not p.partial and clears==1 and p.liveText.text=="BiS · 3D")
calls={}
click(p.specs[2])
assert(not m.scripts.OnUpdate and not p.pending and p.ready and clears==2)
assert(#calls==11 and p.outfit and not p.partial and not m.sheathed)
assert(calls[10][1]=="item:"..p.rows[15].itemID and calls[10][2]=="MAINHANDSLOT")
assert(calls[11][1]=="item:"..p.rows[16].itemID and calls[11][2]=="SECONDARYHANDSLOT")
m.scripts.OnMouseDown(m,"LeftButton")
x=280;m.scripts.OnUpdate()
assert(rotation>0)
m.scripts.OnMouseUp()
assert(not m.scripts.OnUpdate)
wheel(m,1);assert(distance<1)
wheel(m,40);assert(distance==.55)
wheel(m,-50);assert(distance==1.45)
m.scripts.OnMouseDown(m,"RightButton")
assert(distance==1 and rotation==0)
click(p.rows[2]);F.draw();advance(2)
assert(#calls==11)
click(p.rows[17])
assert(#calls==21 and calls[21][1]=="item:"..p.rows[17].itemID and not calls[21][2] and p.ranged)
click(p.rows[16])
assert(#calls==32 and not p.ranged and p.outfit and clears==4)
local before=m.changes
assert(m.pose==0)
click(p.poses[2])
F.draw();advance(2)
assert(m.pose==26 and m.changes==before+1 and p.outfit and #calls==32 and models==1)
click(p.poses[1]);assert(m.pose==0 and m.changes==before+2)
calls={}
later=true;click(p.specs[1]);assert(p.pending and not p.poses[1].enabled and #calls==10)
later=false;advance(.3)
assert(p.outfit and #calls==20 and not p.pending)
failed=true;click(p.specs[2])
assert(not p.outfit and p.failed and m.sheathed)
failed=false;later=true;click(p.faction)
local prior=#calls
later=false;click(p.specs[1]);advance(6)
assert(#calls==prior+10 and not p.pending and p.outfit)
later=true;click(p.specs[2]);assert(p.pending)
prior=#calls
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(6)
assert(not p.ready and not m.shown and not p.pending and p.figure.shown and #calls==prior)
later=false;Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(p.ready and m.shown and p.outfit and #calls==prior+11)
later=true;click(p.specs[1]);prior=#calls
click(F.ui.nav.loot);advance(7)
assert(not p.pending and #calls==prior and models==1)
click(F.ui.nav.best)
assert(p.pending and m.alpha==0 and p.figure.shown)
advance(6)
assert(#calls==prior+60 and not p.pending and p.failed and m.sheathed)
later=false;click(p.faction)
assert(p.outfit and not p.failed and #calls==prior+70)
geo=false;click(p.specs[2]);advance(7)
assert(not p.ready and not p.loading and p.figure.shown and not m.shown and models==1)

-- CASE BiS automatically fits every spec, stage and faction without equipping or mixing a relic into the hands
setup()
local make=CreateFrame
local attempts,clears,fail={},0,nil
local function safe() assert(not Combat and not Restriction) end
function CreateFrame(kind,...)
    local f=make(kind,...)
    if kind=="DressUpModel" then
        function f:SetUnit() safe();return true end
        function f:Dress() safe() end
        function f:Undress() safe();attempts={};clears=clears+1 end
        function f:TryOn(link,hand)
            safe()
            attempts[#attempts+1]={link,hand}
            if link==fail then return 1 end
            return 0
        end
    end
    return f
end
F.showBest(false)
local p=F.ui.best
local function verify(weapons)
    local unpack=unpack or table.unpack
    local count=0
    for _,i in ipairs({1,3,4,5,6,7,8,9,10,unpack(weapons)}) do
        local id=p.rows[i].itemID
        if id then
            count=count+1
            local hand=i==15 and "MAINHANDSLOT" or i==16 and "SECONDARYHANDSLOT" or nil
            assert(attempts[count][1]=="item:"..id and attempts[count][2]==hand)
        end
    end
    assert(count==#attempts and p.outfit and p.ready and not p.partial and not p.figure.shown)
end
local sets=0
for i,c in ipairs(F.bis.classes) do
    click(p.class);click(F.menus.classes.frame.buttons[i])
    for j,set in ipairs(c.specs) do
        click(p.specs[j])
        for stage=1,set.prep and 2 or 1 do
            if stage==2 then click(p.phase) end
            for side=1,2 do
                click(p.faction)
                verify({15,16})
                local prior=clears
                click(p.rows[17])
                if c.class=="DRUID" or c.class=="SHAMAN" or c.class=="PALADIN" then
                    assert(not p.poses[1].shown and not p.ranged and clears==prior)
                else
                    assert(p.ranged and clears==prior+1)
                    verify({17})
                end
                click(p.rows[1]);verify({15,16})
                sets=sets+1
            end
        end
    end
end
assert(sets==60)
fail="item:"..p.rows[1].itemID
click(p.faction)
assert(p.outfit and p.partial and p.pointsLabel.text=="部分装备无法预览")
fail=nil
click(F.ui.nav.talents);assert(not p.outfit)
click(F.ui.nav.best);verify({15,16})

-- CASE BiS paper doll aligns every slot around the model and follows all 28 subjects in both themes
setup()
F.showBest(false)
local p=F.ui.best
local art={}
local count=0
for i,c in ipairs(F.bis.classes) do
    click(p.class);click(F.menus.classes.frame.buttons[i])
    for j,set in ipairs(c.specs) do
        click(p.specs[j])
        assert(set.art==p.banner.iconID and set.art==p.scene.iconID and not art[set.art])
        art[set.art]=true
        count=count+1
        assert(p.figure.iconID==F.art.."Hero"..i and p.figure.shown and p.place.text=="职业立绘")
        assert(p.banner.uv[3]<set.focus and p.banner.uv[4]>set.focus and p.banner.uv[4]<1)
        assert(p.banner.x+p.banner.w+F.ui.stage.x<F.ui.logButton.x)
        for k,b in ipairs(p.rows) do
            if k<=7 then
                assert(b.x+b.w<p.hero.x and b.icon.x>b.caption.x and b.y==p.rows[k+7].y)
            elseif k<=14 then
                assert(b.x>p.hero.x+p.hero.w and b.icon.x<b.caption.x)
            else
                assert(b.y>p.hero.y+p.hero.h and b.y+b.h<p.footer.y)
            end
            assert(b.x>=0 and b.x+b.w<=p.w)
            if b.itemID then assert(b.method.text~="" and b.origin==F.bis.items[b.itemID].path) end
        end
    end
end
assert(count==28)
local mark=F.ui.brand.uv[1]
click(F.ui.theme)
assert(F.db.light and F.ui.brand.uv[1]~=mark)
click(F.ui.theme)
assert(not F.db.light and F.ui.brand.uv[1]==mark)
click(F.ui.nav.talents);assert(not p.hero.shown and p.talentGrid.shown and F.ui.nav.talents.line.shown)
click(F.ui.nav.best);assert(p.hero.shown and not p.talentGrid.shown and not F.ui.nav.gear)

-- CASE The brief guide goes to one explicit group channel on one click, or to a selected edit box
setup()
local group,sent=nil,{}
LE_PARTY_CATEGORY_INSTANCE=2
function IsInRaid() return group=="RAID" end
function IsInGroup(n)
    if n==2 then return group=="INSTANCE_CHAT" end
    return group~=nil
end
function C_ChatInfo.SendChatMessage(text,channel)
    assert(not Combat and group and group==channel)
    sent[#sent+1]={text,channel}
end
F.open();click(F.ui.nav.guide)
local p=F.ui.tactics
assert(not p.send.enabled and p.copy.enabled and not p.clip.shown)
click(p.copy)
assert(p.clip.shown and p.clip.edit.selected==p.brief and #sent==0)
p.clip.edit.scripts.OnEscapePressed();assert(not p.clip.shown and not p.clip.edit.focused)
for i,v in ipairs({"RAID","PARTY","INSTANCE_CHAT"}) do
    group=v;fire("GROUP_ROSTER_UPDATE")
    assert(p.send.enabled and #sent==i-1)
    click(p.send)
    assert(sent[i][1]==p.brief and sent[i][2]==v and not p.send.enabled)
    p.send.scripts.OnClick(p.send);F.draw();advance(3.1)
    assert(#sent==i and p.send.enabled)
end
group="RAID";click(p.send)
assert(#sent==3 and p.clip.shown)
C_ChatInfo.SendChatMessage=function() error("restricted") end
click(p.send);assert(#sent==3 and p.clip.shown)
Combat=true;fire("PLAYER_REGEN_DISABLED");p.send.scripts.OnClick(p.send)
assert(not p.send.enabled and #sent==3)
Combat=false;fire("PLAYER_REGEN_ENABLED")
SendChatMessage,C_ChatInfo.SendChatMessage=function(text,target) sent[#sent+1]={text,target} end,nil
click(p.send);assert(sent[4][2]=="RAID" and #sent==4)
local count=0
for id,boss in pairs(F.encounters) do
    if boss.guide and id==boss.encounter then
        for page=1,boss.alerts and 5 or 1 do
            F.ui.role,F.ui.settled=page,true
            F.guidePane.render(p,boss)
            assert(p.brief:find(boss.name,1,true) and #p.brief<=245 and not p.brief:find("[|%c]"))
            if page==4 then assert(boss.brief and p.brief:find(boss.brief,1,true)) end
        end
        count=count+1
    end
end
assert(count==267 and #sent==4)

-- CASE The hover tint remains translucent in both palettes and the navigation stays readable
setup();F.open()
for _,theme in ipairs({false,true}) do
    if theme then click(F.ui.theme) end
    for key,b in pairs(F.ui.nav) do
        b.scripts.OnEnter(b)
        assert(b.hover.alpha<=.08 and b.hover.vertex[4]<=.08,key)
        b.scripts.OnLeave(b)
        assert(not b.hover.shown)
    end
end

-- CASE Enemy portraits match the session even with multiple creatures, no death and unknown NPCs
setup()
local reads,targets=0,{}
Enum.DamageMeterType.EnemyDamageTaken=10
function C_DamageMeter.GetCombatSessionFromID(id, kind)
    assert(not Combat and kind==10)
    reads=reads+1
    return {combatSources=targets}
end
local function add(n,name,dmg)
    targets[#targets+1]={sourceGUID="Creature-0-1-2-3-"..n.."-1",name=name,totalAmount=dmg}
end
add(10470,"通灵学院新学徒",200)
add(10472,"通灵学院神秘学者",90)
add(10472,"通灵学院神秘学者",130)
targets[#targets+1]={sourceCreatureID=SECRET,sourceGUID=SECRET,name=SECRET,totalAmount=SECRET}
targets[#targets+1]={sourceCreatureID=22,sourceGUID="Player-1-9",name="Player",totalAmount=1000}
local pull={name="通灵学院新学徒 (2)",id=2}
assert(F.portraitID(nil,pull)==10470 and reads==1)
assert(F.portraitID(nil,pull)==10470 and reads==1)
assert(F.portraitID(nil,{name="一群敌人",id=3})==10472)
assert(F.portraitID(nil,{name="?",id=4,boss=true})==nil)
add(10470,"通灵学院新学徒",20)
assert(F.portraitID(nil,{name="一群敌人",id=5})==nil)
targets={{name="新怪",sourceCreatureID=999123,totalAmount=200}}
assert(F.portraitID(nil,{name="新怪",id=6})==999123)
Enum.DamageMeterSourceDisplayType = {None=0, Ally=1, Enemy=2}
targets={
    {sourceCreatureID=22, isLocalPlayer=true, totalAmount=400},
    {sourceCreatureID=23, sourceDisplayType=1, totalAmount=500},
    {name="New enemy",sourceCreatureID=900124,sourceDisplayType=0,specIconID=135555,totalAmount=40},
}
local noGuid={name="Group",id=10}
assert(F.portraitID(nil,noGuid)==900124 and noGuid.enemyIcon==135555)
targets={{name="黑手精英",sourceDisplayType=2,totalAmount=120}}
assert(F.portraitID(nil,{name="Group",id=11})==10317)
targets={{name="New caster",sourceDisplayType=2,specIconID=137001,totalAmount=100}}
add(10470,"通灵学院新学徒",500)
local iconOnly={name="New caster",id=21}
assert(not F.portraitID(nil,iconOnly) and iconOnly.enemyIcon==137001)
local knownSource={name="New caster",id=22,stats={Deaths={rows={{entries={
    {hit=true,from="Creature-0-2-3-4-999876-6",by="New caster",amount=20},
}}}}}}
assert(F.portraitID(nil,knownSource)==999876)
targets={{name="A",specIconID=137001},{name="B",specIconID=137002}}
iconOnly={name="Pack",id=23}
assert(not F.portraitID(nil,iconOnly) and not iconOnly.enemyIcon)
targets={{name="A",specIconID=134400},{name="B",specIconID=137002},{name="B",specIconID=90010,sourceDisplayType=1}}
iconOnly={name="Pack",id=24}
assert(not F.portraitID(nil,iconOnly) and iconOnly.enemyIcon==137002)
assert(F.creatureIcons[268252]=="Interface\\Icons\\ability_hunter_pet_cat")
assert(F.creatureIcons[10470]=="Interface\\Icons\\ability_tracking")
targets={}
assert(F.portraitID(nil,{name="联盟弓箭手 #8",id=7})==13358)
assert(F.portraitID(nil,{name="Frostwolf Bowman",id=8})==13359)
assert(not F.portraitID(nil,{name="Frostwolf Bowman",id=8,encounter=999900}))
add(13359,"Frostwolf Bowman",500)
assert(F.portraitID(nil,{name="Frostwolf Bowman",id=8,encounter=999900})==13359)
targets={}
local incoming={rows={{entries={{hit=true,by="新怪",from="Vehicle-0-2-3-4-999000-6",amount=77}}}}}
assert(F.portraitID(nil,{name="新怪",stats={Deaths=incoming}})==999000)
local count=reads
Combat=true
assert(F.portraitID(nil,{name="?",id=12})==nil and reads==count)
assert(F.portraitID(F.encounters[3491],pull)==259867)
for id,b in pairs(F.encounters) do if b.guide then assert(b.npc and b.npc>0) end end

-- CASE Native portraits reuse a frame and fall back to a matching still in icon mode or lockdown
setup()
local old=CreateFrame
local function safe() assert(not Combat) end
function CreateFrame(kind,...)
    local m=old(kind,...)
    if kind=="PlayerModel" then
        safe()
        function m:SetDisplayInfo(id) safe();self.display=id end
        function m:SetCreature(npc) safe();self.npc=npc end
        function m:SetAnimation(id) safe();self.idle=id end
        function m:GetModelFileID() safe();return self.ready and 42 or nil end
    end
    return m
end
function SetPortraitTextureFromCreatureDisplayID(tex,id) safe();tex:SetTexture(id) end
F.open()
local icon=F.kit.icon(F.ui.root,0,0,30)
local s={npc=13358,name="联盟弓箭手"}
icon:Boss(nil,s)
local m=icon.model
assert(m.shown and m.alpha==0 and icon.tex.shown and m.display==13390)
m.ready=true;m.scripts.OnModelLoaded()
assert(m.idle==0 and m.alpha==1 and not icon.tex.shown)
icon:Boss(nil,{npc=900001,name="Test"})
assert(m==icon.model and m.npc==900001)
icon:Boss(F.encounters[3491])
assert(m.display==F.displays[259867] and m.shown)
click(F.ui.nav.settings);click(F.ui.settings.faces.items[2])
assert(F.db.iconsOnly)
icon:Boss(nil,s)
assert(not m.shown and icon.tex.shown and icon.tex.iconID==13390)
-- Lookup a new creature in 2D, without showing an animated frame.
function m:GetDisplayInfo() safe();return self.npc==900002 and 720021 or self.display end
icon:Boss(nil,{npc=900002,name="Future enemy"})
assert(not m.shown and icon.tex.shown and icon.tex.iconID==720021)
icon:Boss(nil,s)
icon:Boss(nil,{npc=900002,name="Future enemy"})
assert(not m.shown and icon.tex.iconID==720021)
icon:Boss(nil,{npc=264006,name="Invisible trigger"})
assert(not m.shown and icon.tex.shown and icon.tex.iconID==F.creatureIcons[264006])
m.GetDisplayInfo=nil
click(F.ui.settings.faces.items[1]);assert(not F.db.iconsOnly)
icon:Boss(nil,s);assert(m.shown)
Combat=true
icon:Boss(nil,s)
assert(not m.shown and icon.tex.shown)
m.scripts.OnModelLoaded();assert(icon.tex.shown)

-- CASE Journal thumbnails keep the right camera across reused rows and offer a larger view of both Sayaad
setup()
local old=CreateFrame
local cursor=90
function GetCursorPosition() return cursor,200 end
function CreateFrame(kind,...)
    local m=old(kind,...)
    if kind=="PlayerModel" then
        function m:SetDisplayInfo(id) assert(not Combat);self.display,self.file=id,42 end
        function m:GetDisplayInfo() assert(not Combat);return self.display end
        function m:GetModelFileID() assert(not Combat);return self.file end
        function m:SetRotation(a) assert(not Combat);self.angle=a end
        function m:SetPortraitZoom(z) assert(not Combat);self.zoom=z end
        function m:SetCamDistanceScale(d) assert(not Combat);self.distance=d end
        function m:SetAnimation(i) assert(not Combat);self.anim=i end
    end
    return m
end
local ui=F.ui
local function open(view,id)
    F.openJournal(view,F.encounters[id])
    local p=view=="loot" and ui.loot or ui.tactics
    local row
    for _,r in ipairs(ui.journal.rows) do if r.boss==F.encounters[id] then row=r end end
    assert(row and row.chosen.shown and row.face.loaded and p.face.loaded and row.face.model~=p.face.model)
    assert(row.face.model.display==p.face.model.display and not row.face.tex.shown and not p.face.tex.shown)
    assert(row.face.size>=36 and p.face.size>=54 and p.enlarge.shown)
    return row.face,p
end
local ic,p=open("loot",3346)
assert(ic.model.display==136184 and ic.model.zoom<.8 and ic.model.angle==0)
ic.model.file=nil
advance(.12)
assert(ic.tex.shown and not ic.loaded)
ic.model.file=42
ic.model.scripts.OnModelLoaded()
assert(ic.loaded and not ic.tex.shown and ic.model.alpha==1)
ic.model.file=nil
F.draw()
assert(ic.loaded and ic.model.file==42)
ic,p=open("guide",1084)
advance(.2)
assert(ic.model.display==8570 and ic.model.angle==0 and ic.model.zoom<.6)
click(p.enlarge)
local v=ui.viewer
assert(v.face.size>=320 and v.face.model.display==8570 and not v.choice.shown)
click(v.catcher)
assert(not ui.menu and ui.book.boss.encounter==1084)
ic,p=open("loot",3485)
local offset,page=ui.book.offset,p.page
click(p.enlarge)
local m=v.face.model
assert(m.display==105317 and v.choice.shown and m.anim==0)
click(v.choice.items[2])
assert(m.display==2834 and p.face.model.display==105317 and ui.book.boss.encounter==3485)
m.scripts.OnMouseDown(m,"LeftButton")
cursor=130;m.scripts.OnUpdate()
m.scripts.OnMouseUp()
wheel(m,1)
assert(m.angle>0 and m.distance<1)
m.scripts.OnMouseDown(m,"RightButton")
assert(m.angle==0 and m.distance==1)
click(v.catcher)
assert(not ui.menu and ui.book.offset==offset and p.page==page)
click(p.enlarge)
assert(m.display==105317 and v.index==1)
Combat=true
F.draw();advance(.3)
assert(not ui.menu and not p.enlarge.shown and not p.face.model.shown and p.face.tex.shown)
Combat=false;F.db.iconsOnly=true;F.draw()
assert(not p.enlarge.shown and p.face.tex.shown and ic.tex.shown)
assert(F.displays[259911]==142070 and F.displays[259912]==142071 and F.displays[259913]==144614)

-- CASE Scrolling a journal reuses models and one camera timer, and a modal draws only its own model
setup()
local create,binds=CreateFrame,0
function CreateFrame(kind,...)
    local m=create(kind,...)
    if kind=="PlayerModel" then
        function m:SetDisplayInfo(id)
            assert(not Combat)
            self.display=id
            binds=binds+1
            self.scripts.OnModelLoaded()
        end
        function m:GetDisplayInfo() assert(not Combat);return self.display end
        function m:GetModelFileID() assert(not Combat);return self.display and 42 end
    end
    return m
end
local ui=F.ui
F.openJournal("loot", F.encounters[3346])
local j=ui.journal
advance(.2)
assert(#j.rows==10 and ui.book.total>=13)
ui.book.offset=0;F.draw();advance(.2)
local before,scheduled,kept=binds,#Queued,j.rows[4]
wheel(j.list,-1)
assert(ui.book.offset==3 and j.rows[1]==kept and j.rows[1].boss==ui.book.zone.shelf[4])
assert(binds-before==3 and #Queued-scheduled==1)
wheel(j.list,1)
assert(j.rows[4]==kept and ui.book.offset==0 and #Queued-scheduled==1)
advance(.2)
for i,b in ipairs(j.rows) do
    assert(b.boss==ui.book.zone.shelf[i] and b.face.model:IsVisible() and b.face.loaded)
    assert(b.face.model.display==F.displays[b.boss.npc])
end
click(ui.loot.enlarge)
assert(ui.viewer.face.model:IsVisible() and not ui.loot.face.model:IsVisible())
for _,b in ipairs(j.rows) do assert(not b.face.model:IsVisible() and b.face.tex:IsVisible()) end
local opened=binds
F.draw();advance(.2)
click(ui.viewer.catcher)
assert(binds==opened and ui.loot.face.model:IsVisible())
for _,b in ipairs(j.rows) do assert(b.face.model:IsVisible() and not b.face.tex:IsVisible()) end
Combat=true;F.draw();advance(.2)
for _,b in ipairs(j.rows) do assert(not b.face.model:IsVisible()) end

-- CASE A hidden launcher has a one-time recovery hint and explicit idempotent commands
ForeverLensDB={button=false}
setup()
local cmd=SlashCmdList.FOREVERLENS
local function hints()
    local count=0
    for _,s in ipairs(Chats) do if s:find("/fl icon on",1,true) then count=count+1 end end
    return count
end
assert(hints()==1 and not F.ui.mini.shown)
fire("PLAYER_ENTERING_WORLD",false,false)
assert(hints()==1)
cmd("icon on");cmd("icon on")
assert(F.db.button and F.ui.mini.shown)
cmd("icon off");cmd("icon off")
assert(not F.db.button and not F.ui.mini.shown)
cmd("status");assert(Chats[#Chats]:find("小地图按钮已关闭",1,true))
Combat=true
cmd("icon on")
assert(F.iconPending and not F.ui.mini.shown)
Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(F.ui.mini.shown and not F.iconPending)
cmd("icon");assert(not F.ui.mini.shown)
assert(not Subscriptions.COMBAT_LOG_EVENT_UNFILTERED)

-- CASE Enemy damage has an independent denominator and lazily shows contributors once
setup()
raidSession(7,75,5)
Enum.DamageMeterType.EnemyDamageTaken=10
local mob="Creature-0-1-2-3-90001-0001"
Data[7][10]={totalAmount=1400,combatSources={
    {name="Add",sourceCreatureID=90002,totalAmount=400},
    {name="Boss",sourceGUID=mob,totalAmount=1000,sourceDisplayType=2},
}}
local read=C_DamageMeter.GetCombatSessionSourceFromID
local requests=0
function C_DamageMeter.GetCombatSessionSourceFromID(s,k,g,c)
    if k~=10 then return read(s,k,g,c) end
    requests=requests+1
    assert(not Combat and s==7)
    if g==mob then
        return {combatSpells={
            {spellID=133,totalAmount=150,combatSpellDetails={unitName="Test1",unitClassFilename="MAGE",amount=150}},
            {spellID=116,totalAmount=350,combatSpellDetails={unitName="Test1",unitClassFilename="MAGE",amount=350}},
            {spellID=116,totalAmount=280,combatSpellDetails={unitName="Test2",amount=280}},
            {spellID=75,totalAmount=170,combatSpellDetails={unitName="Test1",amount=170,isPet=true}},
            {spellID=301,totalAmount=50,combatSpellDetails={unitName=SECRET,amount=SECRET}},
        }}
    end
    if c==90002 and not g then return {combatSpells={{spellID=133,totalAmount=400,
        combatSpellDetails={unitName="Add",isMob=true,amount=400}}}} end
end
F.refresh(true)
local s=assert(F.current)
local stats=s.stats.EnemyDamageTaken
assert(s.people==5 and stats.known and stats.total==1400 and not stats.partial and #stats.rows==2)
assert(s.stats.DamageDone.total==15000 and requests==0)
SlashCmdList.FOREVERLENS("enemies")
local v=F.sections.Ranking.frame
assert(F.tab=="EnemyDamageTaken" and v.shown and v.rows[1].name.text=="Boss" and requests==1)
assert(v.rows[1].cells[1].text=="71.4%" and v.rows[2].cells[2].text=="400")
local d=v.detail
assert(not d.rest.shown and d.members.shown and d.skills.shown and d.column.text=="输出成员" and v.heading.text=="怪物承伤  ·  1,400")
assert(d.rows[1].name.text=="Test1" and d.rows[1].total.text=="500")
assert(d.rows[2].name.text=="Test2" and d.rows[3].total.text=="170")
assert(d.rows[4].total.text=="50" and d.rows[4].name.text=="其他")
F.db.hideNames=true;F.draw()
assert(requests==1 and d.rows[1].name.text=="成员 1" and d.rows[2].name.text==F.me)
assert(d.rows[3].name.text=="来源 3" and not d.rows[3].tip:find("Test1") and v.rows[1].name.text=="Boss")
click(v.rows[2])
assert(requests==2 and d.rows[1].name.text=="Spell 133" and d.rows[1].total.text=="400")
tab("DamageDone");assert(d.rest.shown and v.heading.text=="成员")
SlashCmdList.FOREVERLENS("怪物承伤")
assert(F.tab=="EnemyDamageTaken" and requests==2)

-- CASE Enemy rows reject allies, secrets, conflicting IDs and misleading complete shares
setup()
session(12,"Wave",35,5)
Enum.DamageMeterType.EnemyDamageTaken=10
local id="Vehicle-0-1-2-3-441-0001"
Data[12][10]={combatSources={
    {name="Tank",sourceCreatureID=999,sourceGUID=id,totalAmount=200},
    {name="Friendly",sourceDisplayType=1,totalAmount=300},
    {name="Other",sourceGUID="Player-1-22",totalAmount=550},
    {name="Test1",totalAmount=550},
    {name=SECRET,sourceGUID=SECRET,totalAmount=SECRET},
    {name="Driver",sourceGUID=id,totalAmount=100}, [8]={name="New add",totalAmount=250},
}}
local s=F.snapshot({id=12,name="Wave",duration=35})
local stat=s.stats.EnemyDamageTaken
assert(stat.known and stat.partial and not F.kit.total(s,"EnemyDamageTaken"))
assert(#stat.rows==2 and stat.total==350 and stat.rows[2].name=="Driver")
assert(#F.details(s,"EnemyDamageTaken",stat.rows[1])==0)
Combat=true
assert(not F.snapshot({id=12,name="Wave"}))
assert(#F.details(s,"EnemyDamageTaken",stat.rows[2])==0 and not stat.rows[2].entries)
Combat=false
s.expired=true
assert(#F.details(s,"EnemyDamageTaken",stat.rows[2])==0 and not stat.rows[2].entries)
s.expired=nil
BrokenMetric=10
local kept=F.snapshot({id=12,name="Wave"})
assert(kept.stats.EnemyDamageTaken==stat)
Enum.DamageMeterType.EnemyDamageTaken=nil
session(13,"Next wave",30,5)
local other=F.snapshot({id=13,name="Next wave"})
assert(not other.stats.EnemyDamageTaken.known and #other.stats.EnemyDamageTaken.rows==0)

-- CASE Mana import is independent of meter sessions and ranks a selected source without changing totals
setup()
local cmd=SlashCmdList.FOREVERLENS
cmd("mana team")
local v=F.pages.mana.frame.team
assert(F.ui.view=="mana" and v.guide.shown and v.load.shown and not v.clear.shown and not v.board.shown)
local text="FLM1,Hyjal,21:05:06,54,0,3;P,Heal,1487,4;S,17531,大蓝,1610,190,1;S,450554,刹那洞见,200,0,1;B,29166,激活,20.0,1,0,2300,3000;B,23684,蓝龙光环,15.0,1,0,100,281;P,Mage,1482,1;S,17531,大蓝,1750,0,1;P,Other,1484,1;B,29166,激活,4.0,0,1,-,-;END"
v.input:SetText(text);click(v.load)
local data=v.data
assert(data==v.imported and v.total==3560 and v.waste==190 and v.input.text=="" and not v.guide.shown)
assert(v.sum.name.text=="团队合计" and v.sum.amount.text=="3,560" and v.sum.waste.text=="190")
assert(not F.current and not F.db.mana and not F.db.imported and not F.db.data)
assert(v.rows[1].name.text=="Heal" and v.rows[1].cells[2].text=="190" and v.rows[1].rank.text=="")
assert(v.rows[3].cells[1].text=="—" and v.rows[3].rank.text=="")
local d=v.detail
-- The buffs stand below a line of their own. Neither can be a filter.
assert(d.rows[3].title.shown and not d.rows[3].name.shown and not d.rows[3].icon.edge.shown and not d.rows[3].tip)
assert(d.rows[4].name.text=="激活" and d.rows[4].note.text=="20 秒 · ≈2,300–3,000" and not d.rows[4].amount.shown)
click(d.rows[3]);click(d.rows[4]);assert(not v.filter)
click(d.rows[1])
assert(v.filter.id==17531 and v.sum.name.text=="大蓝" and v.sum.cross.shown and #v.ranks==2 and v.total==3360)
assert(v.rows[1].name.text=="Mage" and d.amount.text=="1,750" and d.rows[1].chosen.shown)
click(v.rows[2])
assert(d.amount.text=="1,810" and v.rows[2].cells[1].text=="1,610")
click(v.sum)
assert(not v.filter and not v.sum.cross.shown and v.total==3560 and d.name.text=="Heal")
v.input:SetText(text:sub(1,-4));v.input.scripts.OnEnterPressed()
assert(v.error=="cut" and v.data==data and v.input.text=="" and v.prompt.text:find("不完整",1,true))
F.db.hideNames=true;F.draw()
assert(d.name.text=="成员 1" and v.rows[1].tip=="成员 1")
cmd("demo");cmd("回蓝")
assert(v.data.demo and v.imported==data and not v.box.shown and not v.load.shown and not v.clear.shown)
click(F.ui.state);cmd("mana")
assert(not F.demo and v.data==data)
v.input:SetText("unfinished")
F.open("Overview");assert(v.input.text=="")
F.open("mana")
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(not v.box.shown and not v.load.shown and not v.clear.shown and v.later.shown and v.data==data)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(3)
assert(v.box.shown and not v.later.shown and v.data==data)
click(v.clear)
assert(v.guide.shown and not v.data and not v.imported and not v.board.shown)

-- CASE Strict mana reports reject untrusted markup, invalid numbers, oversize and trailing input
setup()
local h="FLM1,Demo,08:01:02,55,1,1;P,A,1482,1;"
local s="S,17531,Potion,1511,12,1"
local b="B,29166,Innervate,20.0,1,0,800,1050"
local text=h..s..";END"
assert(F.parseMana(text).demo and F.parseMana(h..b..";END").rows[1].amount==0)
assert(not F.parseMana(nil) and not F.parseMana(SECRET))
for _,bad in ipairs({
    "",text.."extra",text..";END",text..";",text:gsub("Potion","Po\ntion"),h..s..";",
    text:gsub("Potion","|cff00ffaa"),text:gsub("Potion","|Hitem:123|h"),
    text:gsub("1511","-1"),text:gsub("1511","nan"),text:gsub("1511","1e60"),
    text:gsub("08:01","30:61"),text:gsub("FLM1","FLM2"),
    text:gsub("55,1,1","55,1,41"),text:gsub("1482,1","1482,81"),
    text:gsub("1482,1","1482,2")..";END",string.rep("A",32001),
    h.."B,29166,A,19.0,0,1,400,500;END",h.."B,29166,A,20.0,1,0,900,500;END",
    h:gsub("1482,1","1482,2")..s..";"..s..";END",
}) do assert(not F.parseMana(bad),bad:sub(1,64)) end

-- CASE A deferred library cannot swallow the minimap button or undo a drawer's ownership
local ldb,icons,registrations={},{},0
LibStub={GetLibrary=function(_,name) return name=="LibDBIcon-1.0" and icons or ldb end}
function ldb:NewDataObject(_,data) return data end
function icons:Register() registrations=registrations+1 end
function icons:GetMinimapButton() return self.b end
function icons:Show() self.b:Show() end
function icons:Hide() self.b:Hide() end
setup()
local native=F.ui.mini
assert(registrations==1 and native and native.shown and not F.iconLibrary)
function native:GetParent() return self.parent end
native:Hide(); F.minimap(); assert(not native.shown)
SlashCmdList.FOREVERLENS("icon on")
assert(native.shown)
icons.b=CreateFrame("Button","LibDBIcon10_ForeverLens",Minimap)
function icons.b:GetParent() return self.parent end
fire("ADDON_LOADED","Other")
assert(registrations==1 and not native.shown and F.ui.mini==icons.b and icons.b.shown)
icons.b:Hide()
SlashCmdList.FOREVERLENS("icon on")
assert(icons.b.shown)
icons.b.parent=CreateFrame("Frame",nil,UIParent)
icons.b:Hide()
SlashCmdList.FOREVERLENS("icon on")
assert(not icons.b.shown)

-- CASE Personal mana uses self spells without reading restricted power, no log or meter needed
local m=manaSurface()
setup()
Available=false
F.db.auto=false
assert(not Subscriptions.UNIT_SPELLCAST_SUCCEEDED and not Subscriptions.COMBAT_LOG_EVENT_UNFILTERED)
start("Hydra")
fire("UNIT_SPELLCAST_SUCCEEDED","party2","other",17531)
fire("UNIT_SPELLCAST_SUCCEEDED",SECRET,SECRET,SECRET)
fire("UNIT_SPELLCAST_SUCCEEDED","player",SECRET,SECRET)
fire("UNIT_POWER_UPDATE","player",SECRET)
fire("UNIT_AURA","player",SECRET)
advance(2);manaCast(17531,"first");manaCast(17531,"first");manaCast(17531,"duplicate")
advance(4);manaCast(27869)
advance(120);manaCast(17531,"second")
finish("Hydra",0)
assert(not Subscriptions.UNIT_SPELLCAST_SUCCEEDED and not Subscriptions.UNIT_AURA)
Restriction=true;advance(1)
assert(not F.personalMana.latest)
Restriction=false;advance(1.2)
local f=F.personalMana.latest
assert(f.name=="Hydra" and f.result=="wipe" and f.duration==126 and #f.rows==2 and f.hidden)
assert(f.rows[1].id==17531 and f.rows[1].count==2 and f.rows[1].low==2700 and f.rows[1].high==4500 and not f.rows[1].net)
assert(f.rows[2].id==27869 and f.rows[2].low==900 and f.rows[2].high==1500)
assert(not f.changes and not f.uses and not f.guid and not F.db.mana and not F.db.personal)
local c=F.ui.glance
assert(c and c.shown and c.mana.shown and c.personal==f)
click(c.mana)
local v=F.pages.mana.frame
assert(F.ui.view=="mana" and v.mine.shown and v.mine.fight==f and not c.shown and not v.team)
local row=v.mine.sheet.rows[1]
assert(row.last.text=="2,700–4,500" and row.time.text=="00:02 · 02:06" and row.tip:find("施法",1,true))
assert(v.mine.veiled.shown and not v.mine.live and not row.net.shown and not f.rise)
assert(not Logging)

-- CASE Personal mana requires a new cooldown with a bag loss and never doubles casts
local m=manaSurface()
m.items={[13444]=5,[20520]=5,[12662]=4,[8008]=1,[13443]=2}
setup();start("Warden");advance(2)
m.items[20520]=4 -- loss, no cooldown
m.cooldowns[12662]=Clock -- cooldown, no loss
m.cooldowns[13444]=Clock;m.items[13444]=4
m.items[8008]=0;m.cooldowns[8008]=Clock
m.items[13443]=SECRET;m.cooldowns[13443]=SECRET
fire("BAG_UPDATE_DELAYED")
advance(.15);manaCast(17531)
advance(3);manaCast(16666)
m.items[12662]=3;m.cooldowns[12662]=Clock
fire("BAG_UPDATE_DELAYED")
advance(2)
finish("Warden",1);advance(1)
assert(#F.personalMana.latest.rows==3)
assert(manaRow(17531).count==1 and not manaRow(17531).inferred)
assert(manaRow(10058).inferred and manaRow(10058).high==1200)
assert(manaRow(16666).count==1 and not manaRow(16666).inferred)
assert(not manaRow(27869) and not manaRow(17530))

-- CASE Personal mana accepts a delayed cooldown once but rejects a returned or stale item
local m=manaSurface()
m.items={[13444]=2,[20520]=2,[8008]=1}
C_Container=nil
C_Item.GetItemCooldown=function(id) return m.cooldowns[id] or 0,120,true end
setup();start("Hydra");advance(2)
m.items[13444]=1;m.items[20520]=1;m.items[8008]=0
fire("BAG_UPDATE_DELAYED")
m.items[20520]=2
fire("BAG_UPDATE_DELAYED")
advance(.2)
m.cooldowns[13444]=Clock;m.cooldowns[20520]=Clock
fire("BAG_UPDATE_COOLDOWN")
fire("BAG_UPDATE_COOLDOWN")
advance(3);m.cooldowns[8008]=Clock;fire("BAG_UPDATE_COOLDOWN")
advance(1);finish("Hydra",1);advance(.6)
assert(#F.personalMana.latest.rows==1 and manaRow(17531).count==1 and manaRow(17531).inferred)
assert(not Subscriptions.BAG_UPDATE_COOLDOWN)

-- CASE Personal mana never mistakes an outgoing Innervate or a secret target for a self buff
local m=manaSurface()
setup();start("Hydra");advance(1)
fire("UNIT_SPELLCAST_SENT","player","Other","d1",29166)
manaCast(29166,"d1")
fire("UNIT_SPELLCAST_SENT","player",SECRET,"d2",29166)
manaCast(29166,"d2")
fire("UNIT_SPELLCAST_SENT","player","Caster","d3",29166)
manaCast(29166,"wrong")
advance(5);finish("Hydra",1);advance(1)
assert(not manaRow(29166))
start("Hydra");advance(1)
fire("UNIT_SPELLCAST_SENT","player","Caster","d4",29166)
manaCast(29166,"d4")
advance(5);fire("PLAYER_DEAD")
advance(15);finish("Hydra",0);advance(1)
local inn=manaRow(29166)
assert(inn.count==1 and inn.expected and inn.seconds==5 and inn.low==750 and inn.high==938)

-- CASE Personal mana reads public buff windows, clips to each pull and excludes overlapping models
local m=manaSurface()
m.allowBuffs=true
setup();start("Warden")
advance(2)
m.buffs[29166]={spellId=29166,duration=20,expirationTime=Clock+20}
fire("UNIT_AURA","player",SECRET)
fire("UNIT_AURA","player",SECRET)
advance(20);m.buffs[29166]=nil;fire("UNIT_AURA","player")
advance(2)
m.buffs[23684]={spellId=23684,duration=15,expirationTime=Clock+15}
fire("UNIT_AURA","player");manaCast(23684)
advance(15)
m.buffs[23684]=nil;fire("UNIT_AURA","player")
advance(2)
manaCast(12051);advance(2);fire("UNIT_SPELLCAST_CHANNEL_STOP","player","channel",12051)
advance(3);finish("Warden",1);advance(1)
local inn,blue=manaRow(29166),manaRow(23684)
assert(inn.count==1 and not inn.expected and inn.seconds==20 and inn.low==3000 and inn.high==3750)
assert(blue.count==1 and blue.seconds==15 and blue.low==0 and blue.high==281)
assert(manaRow(12051).seconds==2 and not manaRow(12051).low)
start("Warden");advance(2)
m.buffs[29166]={spellId=29166,duration=20,expirationTime=Clock+20}
m.buffs[23684]={spellId=23684,duration=15,expirationTime=Clock+15}
fire("UNIT_AURA","player");advance(6);finish("Warden",1);advance(1)
assert(manaRow(29166).seconds==6 and manaRow(23684).seconds==6)
assert(not manaRow(29166).low and not manaRow(23684).high)

-- CASE Personal mana can observe public post-fight buffs without counting an earlier or a later cast
local m=manaSurface()
setup()
m.buffs[25894]={spellId=25894,duration=3600,expirationTime=Clock+3560}
start("Hydra");advance(24)
m.buffs[29166]={spellId=29166,duration=20,expirationTime=Clock+14}
finish("Hydra",1)
m.buffs[23684]={spellId=23684,duration=15,expirationTime=Clock+15.25}
advance(1)
local w=manaRow(25894)
assert(w and w.count==0 and w.seconds==24 and w.low==144 and w.high==180)
assert(manaRow(29166).seconds==6 and manaRow(29166).count==1)
assert(not manaRow(23684))

-- CASE Personal mana requires actual signals for a set or Blue Dragon and never retains actor identity
local m=manaSurface()
m.gear={[1]=226947,[3]=226951,[5]=226945,[7]=226946,[13]=19288}
setup();start("Warden");advance(16);finish("Warden",0);advance(1)
local f=F.personalMana.latest
assert(f.set and #f.rows==3 and manaRow(450554).count==0 and not manaRow(450554).low and not manaRow(23684).low)
assert(f.rows[3].fixed=="坚贞 3 件" and f.rows[3].mp5==8)
assert(F.personalMana.label(manaRow(450554),f):find("坚贞 4",1,true))
start("Warden");advance(2)
manaCast(450554,"same");manaCast(450554,"same")
advance(3);manaCast(450554,"new")
advance(1);finish("Warden",1);advance(1)
assert(manaRow(450554).low==400 and manaRow(450554).count==2)
assert(f~=F.personalMana.latest and #F.personalMana.fights==2)
m.gear[7]=nil;start("Warden");advance(3);manaCast(450554)
advance(1);finish("Warden",1);advance(1)
assert(not F.personalMana.latest.set and F.personalMana.label(manaRow(450554),F.personalMana.latest)=="刹那洞见")
assert(not F.db.personalMana and not F.db.fights[1])

-- CASE Personal mana only shows an isolated public net rise and never calls it effective gain
local m=manaSurface()
m.allowPower=true
setup();start("Warden"); advance(1)
m.power=3000;fire("UNIT_POWER_UPDATE","player","MANA")
advance(.05);manaCast(17531)
advance(2);manaCast(27869)
m.power=4200;fire("UNIT_POWER_UPDATE","player","MANA")
m.power=4236;fire("UNIT_POWER_UPDATE","player","MANA")
advance(2);manaCast(10058)
m.power=5000;fire("UNIT_POWER_UPDATE","player","MANA")
advance(3);manaCast(1312702)
advance(1);finish("Warden",1);advance(1)
assert(not F.personalMana.latest.hidden and manaRow(17531).net==1800)
assert(manaRow(10058).net==764 and manaRow(27869).net==1200)
assert(manaRow(1312702).low==1000 and not manaRow(1312702).net)
SlashCmdList.FOREVERLENS("mana")
local v=F.pages.mana.frame
assert(v.mine.sheet.net.text=="同期净增" and v.mine.sheet.rows[1].net.text=="1,800" and not v.team)
m.power=1200
start("Warden");advance(2)
manaCast(17531); m.power=2900;fire("UNIT_POWER_UPDATE","player","MANA")
advance(2);m.power=SECRET;fire("UNIT_POWER_UPDATE","player","MANA")
advance(1);finish("Warden",1);advance(1)
assert(F.personalMana.latest.hidden and not manaRow(17531).net)
assert(F.personalMana.latest.rise==nil and F.personalMana.latest.other==nil)

-- CASE Personal mana samples frequent, classic and normal updates only once with both cast orders
local m=manaSurface()
m.allowPower=true
setup();start("Warden");advance(1)
m.power=1250;fire("UNIT_POWER_FREQUENT","player","MANA")
fire("UNIT_POWER_UPDATE","player","MANA");fire("UNIT_MANA","player")
advance(1);m.power=3010;fire("UNIT_MANA","player")
advance(.04);manaCast(17531)
advance(1);m.power=2500;fire("UNIT_POWER_UPDATE","player","MANA")
advance(1);manaCast(27869);advance(.02);m.power=3700
fire("UNIT_POWER_FREQUENT","player","MANA");fire("UNIT_POWER_UPDATE","player","MANA")
advance(1);m.power=3730;finish("Warden",1);advance(1)
local p=F.personalMana.latest
assert(p.rise==3040 and p.other==80 and manaRow(17531).net==1760 and manaRow(27869).net==1200)
assert(not p.changes and not p.spending and not p.pre and not Subscriptions.UNIT_POWER_FREQUENT)
SlashCmdList.FOREVERLENS("mana")
local v=F.pages.mana.frame
assert(v.mine.live.sum.value.text=="3,040" and v.mine.sheet.rows[1].last.text=="1/1")

-- CASE Personal mana corrects only one public pre-cast cost, never adds a price to measured rises
local m=manaSurface()
m.allowPower=true;m.power=1000
local price=350
C_Spell.GetSpellPowerCost=function(id)
    assert(id==2061)
    return {{type=0,cost=price,minCost=price,costPerSec=0,costPercent=0,requiredAuraID=0}}
end
setup();start("Warden");advance(1)
fire("UNIT_SPELLCAST_SENT","player","target","cost",2061)
advance(1);price=600;manaCast(2061,"cost");manaCast(17531,"potion")
m.power=2200;fire("UNIT_POWER_FREQUENT","player","MANA")
advance(1);manaCast(27869,"rune")
m.power=3250;fire("UNIT_POWER_UPDATE","player","MANA")
advance(1);finish("Warden",1);advance(1)
local s=manaRow(17531)
assert(s.net==1200 and s.charge==350 and s.matched==1)
local p=F.personalMana.latest
assert(p.rise==2250 and p.other==0)
SlashCmdList.FOREVERLENS("mana")
local v=F.pages.mana.frame.mine.sheet
assert(v.rows[1].net.text=="1,200" and v.rows[1].last.text=="1/1" and v.last.text=="匹配次数")
assert(v.rows[1].note.shown and v.rows[1].note.text=="耗蓝校正 ≈1,550")
assert(v.rows[2].last.text=="1/1" and v.rows[2].net.text=="1,050" and not v.rows[2].note.shown)

-- CASE Personal mana cannot correct variable, secret, unmatched or already charged costs or capped ticks
local m=manaSurface()
m.allowPower=true
setup()
for _,kind in ipairs({"rate","multi","secret","guid","after","cap","inrange","two","unknown","aura","minimum","percent","secretField"}) do
    C_Spell.GetSpellPowerCost=function()
        if kind=="secret" then return SECRET end
        if kind=="unknown" then error("unreadable") end
        local cost={type=0,cost=350,minCost=kind=="minimum" and 100 or 350,
            costPercent=kind=="percent" and 10 or kind=="secretField" and SECRET or 0,
            costPerSec=kind=="rate" and 10 or 0,requiredAuraID=kind=="aura" and 10 or 0}
        return {cost,kind=="multi" and cost or nil}
    end
    m.power=kind=="cap" and 3800 or 1000
    start("Warden");advance(1)
    fire("UNIT_SPELLCAST_SENT","player","target","cast",2061)
    advance(.6);manaCast(2061,kind=="guid" and "other" or "cast");manaCast(17531,"item")
    if kind=="two" then manaCast(133,"second") end
    local rise=kind=="inrange" and 1560 or 1200
    m.power=m.power+rise;fire("UNIT_MANA","player")
    if kind=="after" then advance(.28);m.power=m.power-350;fire("UNIT_MANA","player") end
    advance(1);finish("Warden",0);advance(1)
    assert(not manaRow(17531).net and not manaRow(17531).charge,kind)
    assert(F.personalMana.latest.other==rise and F.personalMana.latest.rise==rise,kind)
end

-- CASE Personal mana separates an ambiguous overlap, a full cap and one successful use from three attempts
local m=manaSurface()
m.allowPower=true;m.power=3000
setup();start("Warden");advance(1)
manaCast(17531,"first");manaCast(450554,"proc")
m.power=4600;fire("UNIT_POWER_UPDATE","player","MANA")
advance(120);manaCast(17531,"second");m.power=5000;fire("UNIT_MANA","player")
advance(120);manaCast(17531,"third")
advance(1);finish("Warden",1);advance(1)
local s=manaRow(17531)
assert(s.count==3 and s.matched==1 and s.net==400 and not manaRow(450554).net)
assert(F.personalMana.latest.rise==2000 and F.personalMana.latest.other==1600)
SlashCmdList.FOREVERLENS("mana")
assert(F.pages.mana.frame.mine.sheet.rows[1].last.text=="1/3")

-- CASE Personal mana does not bridge death, resurrection, cap changes or hidden life states
local m=manaSurface()
m.allowPower=true
local alive=true
function UnitIsDeadOrGhost() return not alive end
setup();start("Warden");advance(1)
m.power=1450;fire("UNIT_MANA","player");advance(1);alive=false;fire("PLAYER_DEAD")
m.power=0;fire("UNIT_MANA","player");fire("PLAYER_ALIVE")
advance(1);m.power=3100;fire("UNIT_POWER_FREQUENT","player","MANA")
alive=true;fire("PLAYER_UNGHOST");advance(1)
manaCast(17531);m.power=4650;fire("UNIT_MANA","player")
advance(1);finish("Warden",1);advance(1)
assert(F.personalMana.latest.rise==1800 and F.personalMana.latest.other==250 and manaRow(17531).net==1550)
start("Warden");advance(14)
m.max=5300;fire("UNIT_MAXPOWER","player","MANA")
m.max=5000;advance(1);m.power=4990;fire("UNIT_MANA","player")
advance(1);finish("Warden",0);advance(1)
assert(F.personalMana.latest.gaps[1].why=="max" and not F.personalMana.latest.rise)

-- CASE Personal mana keeps clean samples on both sides of max changes regardless of event order
local m=manaSurface()
m.allowPower=true
setup();start("Warden");advance(2)
manaCast(17531,"potion");m.power=2800;fire("UNIT_MANA","player")
advance(2);m.power=3100;fire("UNIT_MANA","player")
advance(.04);m.max=5300;fire("UNIT_MAXPOWER","player","MANA")
advance(2);m.power=3220;fire("UNIT_MANA","player")
advance(1);m.max=5700;fire("UNIT_MAXPOWER","player","MANA")
advance(.04);m.power=3620;fire("UNIT_POWER_FREQUENT","player","MANA")
advance(2);manaCast(27869,"rune");m.power=4720;fire("UNIT_MANA","player")
advance(2);m.max=4200;fire("UNIT_MAXPOWER","player","MANA")
advance(.04);m.power=2800;fire("UNIT_MANA","player")
advance(1);m.power=2870;fire("UNIT_MANA","player")
advance(1);finish("Warden",1);advance(1)
local p=F.personalMana.latest
assert(#p.gaps==3 and p.gaps[1].why=="max" and not p.hidden and p.rise==2890 and p.other==190)
assert(manaRow(17531).net==1600 and manaRow(27869).net==1100)
SlashCmdList.FOREVERLENS("mana")
assert(F.pages.mana.frame.aside.caption.text:find("00:04 · 00:07 · 00:11 法力上限变化",1,true))
start("Warden");advance(1);m.power=3000;fire("UNIT_MANA","player")
advance(1);m.max=SECRET;fire("UNIT_MAXPOWER","player","MANA")
advance(1);m.max=4200;finish("Warden",1);advance(1)
assert(F.personalMana.latest.hidden and not F.personalMana.latest.rise)

-- CASE Personal mana reports rises during readable aura coverage separately from attributed uses
local m=manaSurface()
m.allowPower=true;m.allowBuffs=true
setup();start("Warden");advance(3)
m.buffs[29166]={spellId=29166,expirationTime=Clock+20,duration=20};fire("UNIT_AURA","player")
advance(1);manaCast(17531);m.power=2700;fire("UNIT_MANA","player")
advance(3);m.power=3000;fire("UNIT_MANA","player")
advance(18);m.buffs[29166]=nil;fire("UNIT_AURA","player")
advance(1);m.power=3080;fire("UNIT_MANA","player")
advance(1);finish("Warden",1);advance(1)
assert(manaRow(29166).during==1800 and manaRow(29166).spans[1].from==3 and not manaRow(29166).net)
assert(manaRow(29166).duringOther==300)
assert(F.personalMana.latest.rise==1880 and F.personalMana.latest.other==380)
SlashCmdList.FOREVERLENS("mana")
local row=F.pages.mana.frame.mine.sheet.rows[2]
assert(row.time.text=="00:03 起 20 秒" and row.note.text=="期间回升 1,800 · 未归因 300")

-- CASE Personal mana accepts separate cost and item updates in either order only with a matching paid cast
local m=manaSurface()
m.allowPower=true
setup()
C_Spell.GetSpellPowerCost=function()
    return {{type=0,cost=350,minCost=350,costPerSec=0,costPercent=0,requiredAuraID=0}}
end
for _,mode in ipairs({"early","late","wrong","missing","twice","stale"}) do
    m.power=1200
    start("Warden");advance(1)
    if mode~="missing" then fire("UNIT_SPELLCAST_SENT","player","target","cost",2061) end
    advance(.8);manaCast(2061,"cost")
    local function debit()
        m.power=m.power-(mode=="wrong" and 340 or 350)
        fire("UNIT_POWER_FREQUENT","player","MANA")
    end
    if mode=="early" then debit() end
    advance(.12);manaCast(17531,"potion")
    m.power=m.power+1740;fire("UNIT_POWER_UPDATE","player","MANA")
    if mode=="stale" then advance(.14) end
    if mode~="early" then debit() end
    if mode=="twice" then debit() end
    advance(1);finish("Warden",1);advance(1)
    local s=manaRow(17531)
    assert(not s.charge and F.personalMana.latest.rise==1740,mode)
    if mode=="early" or mode=="late" then
        assert(s.net==1740 and F.personalMana.latest.other==0,mode)
    else assert(not s.net and F.personalMana.latest.other==1740,mode) end
end

-- CASE Personal mana uses a single item loss and new cooldown only for an inferred uncapped isolated rise
local m=manaSurface()
m.allowPower=true
setup()
for _,mode in ipairs({"clean","cap","low","double","spend","conflict","late","cast"}) do
    m.power=mode=="cap" and 3200 or 1200
    m.items={[13444]=2,[13443]=2};m.cooldowns={}
    start("Warden");advance(1)
    m.items[13444]=1;m.cooldowns[13444]=Clock
    if mode=="conflict" then m.items[13443]=1;m.cooldowns[13443]=Clock end
    if mode=="spend" then manaCast(2061,"cost") end
    if mode=="late" then advance(.4) end
    m.power=m.power+(mode=="low" and 1300 or 1800);fire("UNIT_POWER_UPDATE","player","MANA")
    if mode=="double" then m.power=m.power+36;fire("UNIT_MANA","player") end
    advance(.05);fire("BAG_UPDATE_DELAYED")
    if mode=="cast" then manaCast(17531,"a") end
    advance(1);finish("Warden",0);advance(1)
    local s=manaRow(17531)
    if mode=="conflict" then assert(not s and F.personalMana.latest.gaps[1].why=="twin")
    elseif mode=="clean" or mode=="cast" then
        assert(s.count==1 and s.matched==1 and s.net==1800 and F.personalMana.latest.other==0,mode)
        assert((s.inferredNet==true)==(mode=="clean"))
        SlashCmdList.FOREVERLENS("mana")
        assert(F.pages.mana.frame.mine.sheet.rows[1].net.text==(mode=="clean" and "≈1,800" or "1,800"))
    else assert(s.count==1 and s.inferred and not s.net,mode) end
end

-- CASE Personal mana subtracts matched rises inside overlapping buffs once and never estimates a hidden amount
local m=manaSurface()
m.allowPower=true;m.allowBuffs=true
setup()
for _,secret in ipairs({false,true}) do
    m.power=1200;m.buffs={}
    start("Warden");advance(1)
    m.buffs[23684]={spellId=23684,expirationTime=Clock+15,duration=15}
    m.buffs[29166]={spellId=29166,expirationTime=Clock+20,duration=20}
    fire("UNIT_AURA","player")
    advance(1);manaCast(17531);m.power=3000;fire("UNIT_POWER_FREQUENT","player","MANA")
    advance(2);m.power=3275;fire("UNIT_MANA","player")
    advance(1);m.allowPower=not secret;fire("UNIT_MANA","player")
    advance(20);m.buffs={};fire("UNIT_AURA","player")
    advance(1);finish("Warden",1);advance(1)
    for _,id in ipairs({23684,29166}) do
        local s=manaRow(id)
        if secret then assert(not s.during and not s.duringOther)
        else assert(s.during==2075 and s.duringOther==275 and not s.net) end
    end
    local p=F.personalMana.latest
    if secret then assert(p.hidden and not p.rise and not p.other)
    else assert(p.rise==2075 and p.other==275 and manaRow(17531).net==1800) end
end

-- CASE Personal mana isolates import, demo, consecutive attempts and unpaired endings
local m=manaSurface()
setup();F.db.foldAway=false
local cmd=SlashCmdList.FOREVERLENS
cmd("mana")
local v=F.pages.mana.frame
assert(v.mine.none.shown and not v.team)
cmd("mana team")
local t=v.team
t.input:SetText("FLM1,Sample,01:23:45,120,0,1;P,Recipient,1487,1;S,17531,Potion,1999,20,1;END")
click(t.load)
local manual=t.imported
assert(manual and t.total==1999 and t.board.shown)
start("Warden");advance(3);manaCast(17531);finish("Warden",0)
start("Warden");advance(3);manaCast(16666);finish("Warden",1)
advance(2)
assert(v.mine.shown and not t.shown and t.imported==manual and #F.personalMana.fights==2)
assert(v.mine.fight.result=="kill" and v.mine.sheet.rows[1].last.text=="900–1,500")
assert(F.personalMana.fights[2].result=="wipe" and F.personalMana.fights[2].rows[1].high==2250)
click(v.modes.items[2]);assert(t.data==manual and t.board.shown and not v.mine.shown)
cmd("demo");cmd("mana")
assert(t.data.demo)
click(v.modes.items[1])
assert(v.mine.fight.set and v.mine.fight~=F.personalMana.latest)
click(F.ui.state);cmd("mana me")
assert(not F.demo and v.mine.fight.result=="kill" and t.imported==manual)
start("Warden");advance(1);manaCast(17531)
-- The end of another boss is not the end of this one. That never comes, so nothing is kept of it.
fire("ENCOUNTER_END",9001,"Other",242,20,0);Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
assert(#F.personalMana.fights==2 and not Subscriptions.UNIT_SPELLCAST_SUCCEEDED)

-- CASE Personal mana never registers per-unit watchers for a non-mana character
local m=manaSurface()
m.max=0;m.class="WARRIOR"
setup();start("Warden")
assert(not Subscriptions.UNIT_AURA and not Subscriptions.BAG_UPDATE_DELAYED)
advance(2);finish("Warden",1);advance(1)
assert(not F.personalMana.latest and not F.ui.glance.mana.shown)
for _,class in ipairs({"WARRIOR","ROGUE"}) do
    m.class=class
    F.open("Overview");click(F.ui.report.mana)
    local v=F.pages.mana.frame
    assert(v.team.box.shown and F.personalMana.auto==nil)
    SlashCmdList.FOREVERLENS("mana me")
    assert(v.mine.none.shown and v.mine.none.text:find("当前职业不使用法力",1,true) and not v.team.shown)
    assert(v.aside.caption.text=="")
    SlashCmdList.FOREVERLENS("mana")
    assert(v.team.shown and v.team.box.shown and not v.mine.shown)
end

-- CASE Empty instant wipes do not replace real mana records or claim the next meter segment
local m=manaSurface()
m.gear[13]=19288
setup()
start("Warden");advance(4);manaCast(17531);session(31,"Warden",4,20);finish("Warden",0);advance(1)
local history=F.personalMana.fights
local first=history[1]
assert(first and first.record.id==31)
for i=1,2 do
    start("Warden");advance(.001);finish("Warden",0)
    SlashCmdList.FOREVERLENS("mana");advance(2)
    assert(#history==1 and F.personalMana.latest==first and F.pages.mana.frame.mine.fight==first)
end
start("Warden");advance(.001);session(32,"Warden",.001,20);finish("Warden",0);advance(1)
assert(#history==2 and history[1].record.id==32)
start("Warden");advance(.001);finish("Warden",1);advance(1)
assert(#history==3 and history[1].result=="kill")
start("Warden");advance(.001);manaCast(2061);finish("Warden",0);advance(1)
assert(#history==4 and history[1].duration<.05)
start("Warden");advance(.001);fire("PLAYER_DEAD");finish("Warden",0);advance(1)
assert(#history==5 and history[1].result=="wipe")
-- Nothing was done in a pull of a few seconds, and nobody was hurt: it was none.
start("Warden");advance(.4);finish("Warden",0);advance(9)
assert(#history==5 and F.personalMana.latest==history[1])
start("Warden");advance(.4);session(33,"Warden",.4,20);finish("Warden",0);advance(1)
assert(#history==6 and history[1].duration>.39 and history[1].record.id==33)
start("Warden");advance(16);finish("Warden",0);advance(1)
assert(#history==7 and history[1].duration>15.9)

-- CASE Personal mana separates simultaneous procs, repeated cast IDs and ambiguous stack losses
local m=manaSurface()
m.items={[13444]=5,[13443]=5,[12662]=2,[20520]=2}
setup();start("Warden");advance(4)
for item,n in pairs(m.items) do
    m.items[item],m.cooldowns[item]=n-1,Clock
end
fire("BAG_UPDATE_DELAYED")
advance(.1);manaCast(17531)
advance(2);manaCast(450554,"d1");manaCast(450554,"d2");manaCast(450554,"d1")
advance(1);finish("Warden",0);advance(.6)
assert(F.personalMana.latest.gaps[1].why=="twin" and #F.personalMana.latest.rows==2)
assert(not manaRow(17530) and not manaRow(16666) and not manaRow(27869))
assert(manaRow(17531).count==1 and not manaRow(17531).inferred and math.abs(manaRow(17531).times[1]-4.1)<.001)
assert(manaRow(450554).count==2 and manaRow(450554).low==400 and not manaRow(450554).last)
SlashCmdList.FOREVERLENS("mana")
assert(F.pages.mana.frame.mine.sheet.rows[1].tip:find("00:04",1,true))

-- CASE Personal mana remembers forty pulls and names the latest one when no meter fills the header
local m=manaSurface()
setup();F.db.foldAway=false;Available=false;F.db.notify=false;F.db.glance="off"
for i=1,42 do
    start("Pull "..i);advance(1);manaCast(17531)
    finish("Pull "..i,i%2);advance(.6)
end
local history=F.personalMana.fights
assert(#history==40 and history[1].name=="Pull 42" and history[40].name=="Pull 3")
local cmd=SlashCmdList.FOREVERLENS
F.current=nil;cmd("mana")
local v=F.pages.mana.frame
assert(v.mine.fight==history[1] and v.aside.caption.text=="Pull 42  ·  21:42  ·  00:01")
cmd("mana team");assert(v.team.box.shown and not v.mine.shown)
cmd("mana me");assert(v.mine.shown and not v.team.shown)
cmd("demo");cmd("mana me");assert(v.mine.shown and v.mine.fight==F.current.personal and v.aside.caption.text=="")
cmd("mana team");assert(v.team.board.shown and v.team.data.demo)
click(F.ui.state);cmd("mana team")
start("Next");advance(4);finish("Next",1);advance(1)
assert(#history==40 and v.mine.shown and not v.team.shown)
assert(v.mine.fight==history[1] and history[1].name=="Next" and not F.db.personalMana)

-- CASE Personal mana clips equipment effects, handles shape changes and uses fresh public Spirit
local m=manaSurface()
m.class="DRUID";m.max=0
setup();advance(150)
m.spirit=300
fire("UNIT_STATS","player")
start("Hydra");advance(1)
fire("UNIT_SPELLCAST_SENT","player","Caster","d1",29166)
manaCast(29166,"d1");manaCast(15604)
advance(5);manaCast(18385)
advance(3);finish("Hydra",1);advance(.6)
assert(manaRow(29166).low==1400 and manaRow(29166).high==1750)
assert(manaRow(15604).seconds==8 and manaRow(15604).low==504 and manaRow(15604).high==1008)
assert(manaRow(18385).count==1 and manaRow(18385).low==375 and manaRow(18385).high==625)
assert(not manaRow(15604).overlap)
UnitPowerMax=nil
start("Hydra");advance(2);manaCast(1312702);manaCast(17531)
advance(2);finish("Hydra",1);advance(1)
assert(manaRow(1312702).count==1 and not manaRow(1312702).low and manaRow(17531).count==1)

-- CASE Personal mana missing APIs and restricted data do not create spurious numbers
local m=manaSurface()
setup()
C_Secrets.ShouldUnitPowerMaxBeSecret=function() return true end
function UnitPowerMax() error("restricted") end
C_Item.GetItemCount=function() return SECRET end
C_Item.GetItemNameByID=function() return SECRET end
C_UnitAuras.GetPlayerAuraBySpellID=function(id)
    if id==29166 then return {spellId=id,duration=SECRET,expirationTime=Clock+10} end
    if id==23684 then return SECRET end
    if id==25894 then error("unavailable") end
end
m.allowBuffs=true
start("Warden");advance(1);fire("UNIT_AURA","player")
manaCast(1312702);manaCast(17531);fire("UNIT_MAXPOWER","player","MANA")
advance(1);finish("Warden",1);advance(1)
local f=F.personalMana.latest
assert(f.hidden and #f.rows==2 and f.rows[1].id==17531 and not f.rows[2].low)
assert(F.personalMana.label(f.rows[1],f)=="特效法力药水")
assert(not manaRow(29166) and not manaRow(23684) and not manaRow(25894))

-- CASE Logging scopes migrate independently, never include PvP, and preserve manual stops
Zone,InstanceID="party",289
ForeverLensDB={autoParty=false}
setup();F.open("settings")
local b=F.ui.settings.switches
assert(F.db.auto and b.autoRaid.on and not b.autoParty.on and b.button.on and not Logging)
click(b.autoParty);assert(Logging and F.ownLog)
click(b.autoParty);assert(not Logging and not F.ownLog)
Zone,InstanceID="raid",3052;fire("ZONE_CHANGED_NEW_AREA")
assert(Logging)
LoggingCombat(false);advance(46)
assert(F.suppressed)
click(b.autoParty);assert(not Logging and F.suppressed)
click(b.autoRaid);assert(not Logging and not F.suppressed)
click(b.autoRaid);assert(Logging)
Zone="pvp"
function IsInInstance() return true,"raid" end
fire("ZONE_CHANGED_NEW_AREA");advance(46)
assert(not Logging and F.logLabel()=="PvP 不自动记录")
Zone="arena";fire("ZONE_CHANGED_NEW_AREA");advance(46)
assert(not Logging and #LogWrites==6)
LoggingCombat(true);advance(46);click(b.auto);click(b.auto)
assert(Logging and not F.ownLog and #LogWrites==7)

-- CASE Actual and permitted log states differ in an excluded instance, even after a manual toggle
Zone,InstanceID="party",289
ForeverLensDB={autoParty=false}
setup();F.open("Overview")
local auto=F.sections.Start.frame.checks[2]
local cmd=SlashCmdList.FOREVERLENS
assert(auto.title.text:find("仅团本",1,true) and auto.value.text=="当前五人本未记录")
assert(auto.fix.shown and auto.fix.caption.text=="设置")
click(auto.fix);assert(F.ui.view=="settings" and not Logging)
cmd("log on")
assert(Chats[#Chats]:find("仅团本 · 当前五人本未记录",1,true) and #LogWrites==0)
F.open("report");cmd("logs")
local note=F.ui.desktop
assert(note.auto.text=="进入团队副本时开始，离开 5 分钟后停止" and note.state.text=="当前五人本未记录")
LoggingCombat(true);advance(2)
assert(note.state.text=="记录中 · 手动" and auto.value.text:find("^记录中") and not F.ownLog and #LogWrites==1)
LoggingCombat(false);advance(2)
assert(note.state.text=="当前五人本未记录" and not F.ownLog and #LogWrites==2)
-- Simulate a change with no Lua hook. Opening the panel refreshes it.
Logging=true;advance(2);cmd("logs")
assert(note.state.text=="记录中 · 手动" and #LogWrites==2 and not F.ownLog)
Logging=false;advance(2);cmd("logs")
assert(note.state.text=="当前五人本未记录" and #LogWrites==2)
cmd("settings")
click(F.ui.settings.switches.autoRaid);cmd("log on")
assert(Chats[#Chats]:find("团队副本和五人副本都没有勾选",1,true) and F.ui.view=="settings" and #LogWrites==2)
Zone,InstanceID="raid",3052;fire("ZONE_CHANGED_NEW_AREA")
cmd("settings");click(F.ui.settings.switches.autoParty);cmd("logs")
assert(note.auto.text=="进入五人副本时开始，离开 5 分钟后停止" and note.state.text=="当前团本未记录" and #LogWrites==2)

-- CASE Manual logging switches share a read and do not start automated writes during a status check
Zone,InstanceID="party",289
ForeverLensDB={autoParty=false}
C_ChatInfo=nil
local reads,base=0,LoggingCombat
function LoggingCombat(...)
    if select("#",...)==0 then reads=reads+1 end
    return base(...)
end
setup();F.open("logs")
local seen=reads
LoggingCombat(true);LoggingCombat(false);LoggingCombat(true)
for i=1,10 do F.open("logs") end
advance(2)
assert(reads==seen+1 and F.logging() and not F.ownLog and #LogWrites==3)
LoggingCombat(false);Combat=true;fire("PLAYER_REGEN_DISABLED");advance(3)
assert(reads==seen+1)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(2)
assert(not F.logging() and not F.ownLog and #LogWrites==4)

-- CASE Leaving a raid and disabling only raids cancels that log's five-minute grace
Zone,InstanceID="raid",3052
setup();F.open("settings")
local b=F.ui.settings.switches
Zone="none";fire("ZONE_CHANGED_NEW_AREA")
click(b.autoParty);click(b.autoParty)
assert(F.ownLog and Logging and #LogWrites==1)
click(b.autoRaid)
assert(not Logging and not F.ownLog and #LogWrites==2 and b.autoParty.on)
Zone="party";fire("ZONE_CHANGED_NEW_AREA")
assert(Logging and #LogWrites==3)
Zone="raid"
function IsInInstance() return true,"pvp" end
fire("ZONE_CHANGED_NEW_AREA");advance(301)
assert(not Logging and #LogWrites==4 and F.logLabel()=="PvP 不自动记录")

-- CASE Optional modules reflow and can all be hidden while keeping a way back
setup();F.openGuide("",true)
local u=F.ui
click(u.nav.settings)
local switches=u.settings.switches
click(switches.guide)
assert(u.settings:IsVisible() and u.view=="settings" and not u.nav.guide.shown and u.nav.loot.y==201)
click(switches.loot);click(switches.best);click(switches.talents)
assert(not u.booksLine.shown and not u.buildsLine.shown and not u.nav.talents.shown)
click(u.nav.home)
assert(not F.pages.home.frame.raids[1].enabled and u.nav.report.shown and u.nav.settings.shown)
for _,name in ipairs({"guide","loot","bis","talents"}) do
    SlashCmdList.FOREVERLENS(name)
    assert(u.view=="settings" and u.settings:IsVisible())
end
click(switches.talents);click(u.nav.settings);click(u.nav.talents)
assert(u.view=="best" and F.bestMode()=="talents" and u.nav.talents.y==201)
click(u.nav.settings);click(switches.talents)
assert(u.settings:IsVisible() and u.view=="settings")

-- CASE Hidden loot opens Settings without loading a journal or replacing the selected boss
setup()
local u,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("settings");click(u.settings.switches.loot)
local queries={"loot","loot #19364","loot 雷霆之怒","loot |Hitem:19364|h[Item]|h","loot 1084"}
for _,query in ipairs(queries) do
    cmd(query)
    assert(u.view=="settings" and not u.journal)
end
cmd("guide 1084")
u.journal.search.search:SetText("奥妮克希亚")
local original=u.book.boss
assert(u.book.query~="")
for _,query in ipairs(queries) do
    cmd(query)
    assert(u.view=="settings" and not u.journal.shown and u.book.query=="" and u.book.boss==original)
end

-- CASE Battle report opens only its linked mana record and shows item icons
local m=manaSurface()
C_Item.GetItemIconByID=function(id) if id==13444 then return 9922 end end
setup(); F.db.glance="off"
for i=1,2 do
    start("Hydra");advance(1);manaCast(i==1 and 17531 or 27869)
    advance(20);session(100+i,"Hydra",21,20);finish("Hydra",i-1);advance(5)
end
F.open("Overview")
local u=F.ui
assert(not u.nav.mana and u.report.mana.shown and F.current.id==102)
click(u.report.older)
assert(F.current.id==101 and not u.report.mana.line.shown)
click(u.report.mana)
local p=F.pages.mana.frame
assert(u.view=="mana" and u.nav.report.line.shown and u.report.mana.line.shown and not u.report.tabs.Overview.line.shown and p.mine.fight==F.personalMana.fights[2])
local row=p.mine.sheet.rows[1]
assert(row.icon.tex.iconID==9922 and not F.db.fights[1].personal)
tab("Overview");assert(u.view=="report" and F.current.id==101)
click(u.report.newer);click(u.report.mana)
assert(p.mine.fight==F.personalMana.fights[1] and row.icon.tex.iconID==136192)
-- The pager in the header is the only way through the fights. The page follows it.
click(u.report.older)
assert(u.view=="mana" and p.mine.fight==F.personalMana.fights[2] and row.icon.tex.iconID==9922)

-- CASE Dark and Demonic Runes use different item icons despite a shared combat spell texture
manaSurface()
setup()
C_Spell.GetSpellTexture=function() return 134417 end
local files={[20520]=136192,[12662]=134417}
for _,cached in ipairs({false,true}) do
    C_Item.GetItemIconByID=cached and function(id) return assert(files[id]) end or nil
    for spell,item in pairs({[27869]=20520,[16666]=12662}) do
        local _,icon=F.spell(spell)
        assert(icon==files[item] and F.personalMana.icon(spell)==files[item])
    end
end

-- CASE Passive weapon and trinket stats describe opening gear without inventing gains
local m=manaSurface()
m.gear[16]=11932
m.gear[13]=19288
C_Item.GetItemNameByID=function(id) if id==11932 then return "智慧手杖" end end
C_Item.GetItemIconByID=function(id) return id==19288 and 2001 or id==11932 and 2002 end
setup();start("Hydra");advance(30);finish("Hydra",1);advance(1)
SlashCmdList.FOREVERLENS("mana")
local rows=F.pages.mana.frame.mine.sheet.rows
assert(rows[1].name.text=="蓝龙光环" and rows[1].icon.tex.iconID==2001)
assert(rows[2].name.text=="智慧手杖" and rows[2].icon.tex.iconID==2002)
assert(rows[2].time.text=="每 5 秒恢复 6 点法力" and rows[2].count.text=="—" and rows[2].last.text=="—")
assert(not F.personalMana.latest.rise and not F.personalMana.latest.rows[2].net)

-- CASE LoadOnDemand sub-addons stay unloaded until opened and work independently
setup()
local cold = F.advice({encounter=3341},1270650)
assert(cold and cold:find("20 码",1,true) and not F.advice({encounter=3349},1270650))
assert(F.advice({encounter=3349},1269603):find("治疗效果减半",1,true))
assert(not C_AddOns.IsAddOnLoaded("ForeverLens_Journal") and not C_AddOns.IsAddOnLoaded("ForeverLens_BiS"))
F.open(); F.showDemo()
for _,key in ipairs(F.tabs) do F.open(key) end
SlashCmdList.FOREVERLENS("mana")
assert(not C_AddOns.IsAddOnLoaded("ForeverLens_Journal") and not C_AddOns.IsAddOnLoaded("ForeverLens_BiS"))
SlashCmdList.FOREVERLENS("guide 3341")
assert(C_AddOns.IsAddOnLoaded("ForeverLens_Journal") and not C_AddOns.IsAddOnLoaded("ForeverLens_BiS"))
assert(F.ui.journal.shown and F.ui.book.boss.encounter==3341)
assert(F.advice({encounter=3341},1270650)==cold)
SlashCmdList.FOREVERLENS("talents")
assert(C_AddOns.IsAddOnLoaded("ForeverLens_BiS") and F.ui.view=="best" and F.bestMode()=="talents")

-- CASE Disabled sub-addons hide navigation, lock setting switches and keep reports and logging intact
DisabledAddOns = { ForeverLens_Journal = true, ForeverLens_BiS = true }
Zone, InstanceID = "raid", 2981
setup()
assert(Logging and F.ownLog)
F.open("report")
local u = F.ui
assert(not u.nav.guide.shown and not u.nav.loot.shown and not u.nav.best.shown and not u.nav.talents.shown)
assert(not u.booksLine.shown and not u.buildsLine.shown and not F.sections.Start.frame.guide.shown)
F.open("settings")
-- The state stands where the switch would be. The row still answers the pointer, because only
-- an enabled button does, and says how to turn the module on.
for _,key in ipairs({"guide","loot","best","talents"}) do
    local sw = u.settings.switches[key]
    assert(not sw.shown and sw.lock.shown and sw.lock.text=="角色界面已禁用" and sw.lock.x+sw.lock.w==sw.x+sw.w)
    assert(sw.row.enabled and sw.row.mouseEnabled~=false and sw.row.caption.x+sw.row.caption.w<=sw.lock.x)
    sw.row.scripts.OnEnter(sw.row)
    assert(GameTooltip.shown and GameTooltip.text==F.moduleNote(key) and GameTooltip.text:find("插件",1,true))
    sw.row.scripts.OnLeave(sw.row)
    click(sw.row)
    assert(F.db[key] and not F.moduleEnabled(key))
end
local before = #Chats
for _,cmd in ipairs({"guide","loot","bis","talents"}) do
    SlashCmdList.FOREVERLENS(cmd)
end
assert(#Chats == before + 4)
assert(Chats[#Chats-3]:find("首领攻略与掉落图鉴",1,true) and Chats[#Chats]:find("BiS 配装与推荐天赋",1,true))
assert(not C_AddOns.IsAddOnLoaded("ForeverLens_Journal") and not C_AddOns.IsAddOnLoaded("ForeverLens_BiS"))
u.root:Hide()
start("Eclipse"); advance(30); session(41,"Eclipse",30,20); finish("Eclipse",1); advance(2)
assert(u.glance.shown and not u.glance.loot.shown)

-- CASE A disabled or missing sub-addon is never requested and saved visibility survives re-enabling
ForeverLensDB={guide=false,loot=true,best=false,talents=true,autoParty=false}
DisabledAddOns.ForeverLens_BiS=true
local calls,load=0,C_AddOns.LoadAddOn
C_AddOns.DoesAddOnExist=function(name) return name~="ForeverLens_Journal" end
C_AddOns.LoadAddOn=function(name) calls=calls+1;return load(name) end
setup();F.open("settings")
local u=F.ui
local cmd=SlashCmdList.FOREVERLENS
cmd("loot #19364");cmd("talents")
assert(calls==0 and F.db.loot and F.db.talents and not F.db.best and not F.db.guide and not F.db.autoParty)
assert(not u.nav.loot.shown and not u.nav.talents.shown)
C_AddOns.DoesAddOnExist=function() return true end
DisabledAddOns.ForeverLens_BiS=nil
F.draw()
assert(u.nav.loot.shown and u.nav.talents.shown and not u.nav.guide.shown and not u.nav.best.shown)
cmd("bis");cmd("guide 3341")
assert(calls==0 and u.view=="settings")
cmd("talents");cmd("loot 1084")
assert(calls==2 and u.view=="loot" and u.book.boss.encounter==1084)

-- CASE Info-only and loader-only clients open the requested module on their first command
GetAddOnEnableState,GetAddOnInfo,IsAddOnLoaded,LoadAddOn=nil,nil,nil,nil
C_AddOns.GetAddOnEnableState=nil
C_AddOns.GetAddOnInfo=function(name) return name,name,"",true end
setup();F.open()
assert(F.ui.nav.guide.shown and F.ui.nav.best.shown)
SlashCmdList.FOREVERLENS("bis")
local p=F.ui.best
assert(p.jump.shown and p.drop and not F.journalImpl)
C_AddOns.GetAddOnInfo=nil
local query="#"..p.drop
click(p.jump)
assert(F.ui.view=="loot" and F.ui.book.query==query and F.journalImpl)

-- CASE Combat load refusal can be retried and broken module files never replace a working report
setup();F.open("Overview")
local cmd,load=SlashCmdList.FOREVERLENS,C_AddOns.LoadAddOn
C_AddOns.LoadAddOn=function(name)
    if Combat then return false,"IN_COMBAT" end
    local ok=load(name)
    if name=="ForeverLens_Journal" then F.lootPane=nil else F.bis.classes[1].plans=nil end
    return ok
end
Combat=true;fire("PLAYER_REGEN_DISABLED")
cmd("guide 3341");cmd("talents")
assert(F.ui.view=="report" and not F.journalImpl and not F.bisImpl)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(2)
cmd("guide 3341");cmd("talents");cmd("loot");cmd("bis")
assert(F.journalImpl and F.bisImpl and F.ui.view=="report" and F.sections.Start.frame.shown)
assert(Chats[#Chats]:find("ForeverLens_BiS",1,true))

-- CASE ForeverLens_BiS runs standalone when ForeverLens_Journal is disabled
DisabledAddOns = { ForeverLens_Journal = true }
setup()
F.open()
local u = F.ui
assert(not u.nav.guide.shown and not u.nav.loot.shown and u.nav.best.shown and u.nav.talents.shown)
SlashCmdList.FOREVERLENS("bis")
assert(C_AddOns.IsAddOnLoaded("ForeverLens_BiS") and not C_AddOns.IsAddOnLoaded("ForeverLens_Journal"))
assert(u.best.shown and not u.best.jump.shown)
local id = F.bis.classes[1].specs[1].ids[1]
assert(F.itemSummary(id):find("\n"))

-- CASE Personal mana folds multiple MP5 items, respects Alchemist's Stone, free spells and interleaved Innervate
local m = manaSurface()
m.allowPower = true
m.gear = {[13]=13503, [16]=11932, [17]=11932}
C_Item.GetItemNameByID = function(id) return id==11932 and "智慧手杖" or ("#"..id) end
C_Spell.GetSpellPowerCost = function(id) return id==9999 and {} or nil end
setup()
start("Warden"); advance(1)
fire("UNIT_SPELLCAST_SENT","player","","inn1",29166)
fire("UNIT_SPELLCAST_SENT","player","target","free1",9999)
manaCast(9999,"free1")
manaCast(29166,"inn1")
m.buffs[29166]={spellId=29166,duration=20,expirationTime=Clock+20}
advance(1)
manaCast(17531,"pot1")
m.power = m.power + 2600; fire("UNIT_POWER_UPDATE","player","MANA")
advance(2); finish("Warden",1); advance(1)
local pot, inn = manaRow(17531), manaRow(29166)
assert(pot and pot.net == 2600 and pot.low == 1350*1.2 and pot.high == 2250*1.2)
assert(inn and inn.count == 1 and not inn.expected)
SlashCmdList.FOREVERLENS("mana")
local mp5Row
for _,r in ipairs(F.personalMana.latest.rows) do if r.items then mp5Row = r end end
assert(mp5Row and #mp5Row.items == 2 and mp5Row.mp5 == 12)
assert(F.parseMana("  FLM1,Demo,08:01:02,55,1,1;P,A,1482,1;S,17531,Potion,1511,12,1;END  ") ~= nil)
assert(F.parseMana("FLM1,Demo,08:01:02,55,1,1;P,A,1482,1;S,17531,Potion,1511,12,1;END\r\n") ~= nil)

-- CASE Non-mana classes skip 1ms empty wipes and enemy contributors match realm names and aggregate skills
local m = manaSurface()
m.class = "WARRIOR"; m.max = 0
setup()
start("Warden"); advance(.001); finish("Warden",0)
assert(not F.pending and not F.unlinked)
Enum.DamageMeterType.EnemyDamageTaken = 10
raidSession(50,60,2)
Data[50][10] = {totalAmount=500, combatSources={{name="Boss", sourceCreatureID=10184, totalAmount=500}}}
Details[50][10] = {["Creature-0-1-1-1-10184-01"] = nil}
Data[50][10].combatSources[1].sourceGUID = "Creature-0-1-1-1-10184-01"
Details[50][10]["Creature-0-1-1-1-10184-01"] = {combatSpells={
    {spellID=133, totalAmount=200, combatSpellDetails={unitName="Test1-Realm", amount=200, unitClassFilename="MAGE"}},
    {spellID=133, totalAmount=300, combatSpellDetails={unitName="Test1", amount=300, unitClassFilename="MAGE"}},
}}
F.refresh(true)
local enemies = F.current.stats.EnemyDamageTaken
local list = F.details(F.current, "EnemyDamageTaken", enemies.rows[1])
assert(#list == 1 and list[1].name == "Test1" and list[1].amount == 500 and list[1].person == "A1")

-- CASE Same-name attackers from different realms stay separate even when the roster lacks realm suffixes
setup()
Enum.DamageMeterType.EnemyDamageTaken=10
local guid="Creature-0-1-1-1-10184-01"
for i,roster in ipairs({"Test1","Test1-East","Other"}) do
    raidSession(i,60,2)
    Data[i][0].combatSources[1].name=roster
    Data[i][10]={totalAmount=500,combatSources={{name="Boss",sourceGUID=guid,sourceCreatureID=10184,totalAmount=500}}}
    Details[i][10]={[guid]={combatSpells={
        {spellID=133,totalAmount=200,combatSpellDetails={unitName="Test1-East",amount=200,unitClassFilename="MAGE"}},
        {spellID=133,totalAmount=300,combatSpellDetails={unitName="Test1-West",amount=300,unitClassFilename="MAGE"}},
    }}}
    F.refresh(true)
    local enemies=F.current.stats.EnemyDamageTaken
    local list=F.details(F.current,"EnemyDamageTaken",enemies.rows[1])
    assert(#list==2 and list[1].name=="Test1-West" and list[1].amount==300 and not list[1].person)
    assert(list[2].name=="Test1-East" and list[2].amount==200 and list[2].person==(i==2 and "A1" or nil))
end

-- CASE Whoever never opened the window still gets the introduction, whoever used the addon before does not
Newcomer=true
setup()
assert(not F.account.seen and type(F.db.pulls)=="table")
-- The next login finds what this one has saved.
F.setup(F.db,F.account);assert(not F.account.seen)
F.setup({light=true},nil);assert(F.account.seen and F.db.light)

-- CASE The mana page keeps every tab when a fight without a boss ends while it is open
setup();F.db.glance="off"
start("月蚀女祭司");advance(100);session(1,"月蚀女祭司",100,20);finish("月蚀女祭司",0);advance(12)
F.open("mana")
local head=F.ui.report
local function tabs()
    local n=0
    for _,key in ipairs(F.tabs) do if head.tabs[key].shown then n=n+1 end end
    return n
end
assert(tabs()==#F.tabs and head.mana.line.shown)
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(20)
session(2,"哨兵",20,20)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(30)
assert(F.current.id==1 and not F.cache[2] and F.current.stats and tabs()==#F.tabs and F.ui.view=="mana")
click(F.ui.close)
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(20)
session(3,"哨兵",20,20)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(30)
SlashCmdList.FOREVERLENS("mana")
assert(F.current.id==1 and not F.cache[3] and F.current.stats and tabs()==#F.tabs and F.ui.view=="mana")
