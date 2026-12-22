-- CASE Log ownership, manual stops and instance transitions
setup()
assert(F.db.auto and F.db.notify and F.db.glance=="boss" and not F.db.popup and not F.db.button)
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
fire("ZONE_CHANGED_NEW_AREA")
assert(not Logging and #LogWrites==3)
Zone,InstanceID="party",33
Logging=true
fire("ZONE_CHANGED_NEW_AREA")
assert(not F.ownLog)
Zone="none"; fire("ZONE_CHANGED_NEW_AREA")
assert(Logging and #LogWrites==3)
Zone="pvp"; Logging=false; fire("ZONE_CHANGED_NEW_AREA")
assert(not Logging)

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

-- CASE Demo, settings, privacy, reset and minimap actions
setup()
local cmd=SlashCmdList.FOREVERLENS
cmd("demo")
local ui=F.ui
assert(F.current.demo and #F.history==0 and F.tab=="Overview" and ui.root.shown)
assert(F.current.review.count==3 and #F.current.review.group==3)
local o=F.sections.Overview.frame
assert(o.shown and o.headline.text:find("星辰坠落") and o.more.shown)
assert(ui.report.leave.shown and not ui.report.all.shown and not ui.report.older.shown)
click(o.more)
local d=F.sections.Deaths.frame
assert(F.tab=="Deaths" and d.shown and not o.shown and d.detail.advice.text:find("星辰坠落"))
tab("DamageDone")
local r=F.sections.Ranking.frame
assert(r.rows[3].name.text=="雾行")
click(r.rows[3])
assert(r.detail.rows[1].icon.tex.iconID==132223 and r.detail.rows[1].name.text=="近战攻击")
click(ui.config)
assert(ui.menu=="settings" and ui.settings.catcher.shown)
click(ui.settings.switches.hideNames); click(ui.settings.switches.button)
assert(ui.mini.shown and F.db.hideNames and ui.settings.switches.hideNames.on)
click(ui.config)
assert(not ui.menu and not ui.settings.catcher.shown)
assert(not r.rows[3].name.text:find("雾行") and not r.rows[3].tip:find("雾行"))
assert(not r.detail.name.text:find("雾行"))
click(ui.mini,"RightButton")
assert(F.tab=="Overview" and o.shown)
cmd("reset"); assert(ui.root.scale==1)
cmd("demo")
assert(not F.demo and not F.current and #F.history==0)
assert(F.sections.Start.frame.shown and not o.shown and not r.shown and not ui.report.tabs.Overview.shown)
cmd("");assert(not ui.root.shown)
ForeverLens_CompartmentClick(nil,"RightButton")
assert(ui.root.shown and ui.menu=="settings")
assert(not ForeverLensDB.history and not ForeverLensDB.cache and not ForeverLensDB.current)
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
    assert(r.rows[1].shown and r.detail.rows[1].shown and r.detail.name.text~="")
    assert(ui.report.variants.HealingDone.shown==(key=="HealingDone"))
    assert(ui.report.variants.DamageTaken.shown==(key=="DamageTaken"))
end
variant("DamageTaken",2)
assert(F.ui.variant.DamageTaken=="AvoidableDamageTaken" and r.rows[1].shown and r.detail.note.text:find("Starfall"))
tab("HealingDone"); variant("HealingDone",2)
assert(F.ui.variant.HealingDone=="Absorbs" and r.rows[1].shown)
tab("Overview")
assert(F.sections.Overview.frame.headline.text:find("Starfall"))
tab("Deaths")
assert(F.sections.Deaths.frame.detail.advice.text:find("Starfall"))
SlashCmdList.FOREVERLENS("settings")
assert(ui.menu=="settings" and ui.settings.state.text=="Waiting for instance")
SlashCmdList.FOREVERLENS("help"); SlashCmdList.FOREVERLENS("status")
assert(Chats[#Chats]:find("sessions"))

-- CASE Wipe, matching ID zero, death evidence, asynchronous deaths and next kill
setup()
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
assert(card.headline.text:find("Starfall") and card.rows[1].shown and not card.loot.shown)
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
session(12,"Eclipse",104,10)
setup()
assert(F.current.id==12)
start("Eclipse"); advance(104); finish("Eclipse",0); advance(8)
assert(F.current.result=="wipe" and not F.current.id and not F.current.stats)
F.open(); click(F.ui.report.all)
local box=F.ui.picker
-- The unmatched result sits under its instance. The stale segment is not a boss pull.
assert(F.ui.menu=="picker" and not box.rows[1].enabled and box.rows[2].index==1 and box.rows[3].fold==1)
assert(not box.rows[4].shown)
click(box.rows[3]); click(box.rows[4])
assert(F.current.id==12 and not F.current.result and not F.ui.menu)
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
session(1,"Boss",104,3)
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
click(v.rows[3])
assert(v.detail.name.text=="身份未提供" and v.rows[3].time.text=="—")
tab("Overview")
local o=F.sections.Overview.frame
assert(o.dispels.head.figure.text=="—" and o.dispels.head.note.text~="" and not o.dispels.rows[1].shown)
assert(o.damage.head.caption.text:find("部分数据") and o.damage.head.figure.text=="—")
Available=false; F.refresh(true)
assert(F.hint=="Unavailable")
C_DamageMeter=nil; F.refresh(true)
assert(F.hint)
C_DeathRecap=nil; assert(not F.plain(SECRET))
SlashCmdList.FOREVERLENS("status")
assert(Chats[#Chats]:find("接口"))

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
session(11,"Raid",150,40)
for i=1,15 do Details[11][0].A1.combatSpells[i]={spellID=1234+i,totalAmount=200-i} end
setup(); F.open("DamageDone")
assert(#F.current.stats.DamageDone.rows==40)
local r=F.sections.Ranking.frame
assert(#r.rows==17 and r.rows[17].name.text=="Test17" and r.thumb.bar.shown)
assert(r.detail.name.text=="Test1" and #r.detail.rows==6 and r.detail.thumb.bar.shown)
wheel(r.detail,-1)
assert(F.ui.offsetR==2 and r.detail.rows[1].name.text=="Spell 1237")
for i=1,9 do wheel(r.detail,-1) end
assert(F.ui.offsetR==9 and r.detail.rows[6].name.text=="Spell 1249")
wheel(r,-1)
assert(F.ui.offset==3 and r.rows[1].name.text=="Test4" and F.ui.selected==1)
click(r.rows[6])
assert(F.ui.selected==9 and F.ui.offsetR==0 and r.detail.name.text=="Test9")
for i=1,12 do wheel(r,-1) end
assert(F.ui.offset==23 and r.rows[17].name.text=="Test40")
click(r.rows[17]);assert(r.detail.name.text=="Test40" and r.rows[17].chosen.shown)
wheel(r,1)
assert(F.ui.offset==20 and r.rows[17].name.text=="Test37" and not r.rows[17].chosen.shown)
Sessions={};fire("DAMAGE_METER_RESET");advance(7)
assert(not F.current and not next(F.cache) and not r.shown and F.sections.Start.frame.shown)
session(11,"Other",120,5)
F.refresh()
assert(F.current.name=="Other" and not F.current.result and #F.current.stats.DamageDone.rows==5)
assert(r.shown and r.rows[5].shown and not r.rows[6].shown)

-- CASE Many historical sessions and repeated UI opening
for i=1,35 do session(i,"Fight "..i,90,2) end
setup();F.open()
assert(#F.history==30 and F.current.id==35)
click(F.ui.report.all)
local box=F.ui.picker
-- None of these is a boss pull, so they sit behind one line until it is opened.
assert(box.rows[1].fold==30 and not box.rows[2].shown and box.note.text:find("30"))
click(box.rows[1])
assert(box.rows[2].index==1 and box.rows[11].index==10 and box.thumb.bar.shown)
for i=1,8 do wheel(box,-1) end
assert(box.offset==20 and box.rows[11].index==30)
click(box.rows[11])
assert(F.current.id==6 and not F.ui.menu and F.ui.report.count.text:find("1 / 30"))
local objects=#UIObjects
for i=1,35 do F.toggle(); F.toggle(); F.refresh() end
assert(#UIObjects==objects and #UISpecialFrames==1 and F.current.id==6)
click(F.ui.report.all); click(F.ui.report.all)
assert(#UIObjects==objects and not F.ui.menu)

-- CASE Mechanic checklist stays distinct from failures and uses anonymous labels
setup()
session(12,"Shriek",104,5)
F.results[12]={encounter=3346,result="wipe",size=5}
Data[12][9].combatSources={}
Data[12][8].combatSources={}
Data[12][5].combatSources={}
F.refresh(true)
-- The old name of the page still opens it.
F.open("Review")
local ui=F.ui
local o=F.sections.Overview.frame
assert(F.tab=="Overview" and F.current.review.checkIndex==1 and #F.current.review.rows==2)
assert(o.headline.text:find("暂无减员") and o.checks.head.shown and not o.more.shown)
assert(o.checks.rows[1].name.text=="尖啸" and o.checks.rows[1].count.text=="0")
assert(o.checks.rows[1].tip:find("复核打断") and o.checks.rows[1].tip:find("#1269546"))
assert(o.checks.rows[2].name.text=="解诅咒" and o.checks.rows[2].count.text=="15000")
assert(o.checks.rows[2].tip:find("复核驱散") and o.checks.rows[2].tip:find("#1289435"))
assert(o.deaths.head.figure.text=="0" and o.deaths.head.note.text~="" and not o.deaths.rows[1].shown)
click(o.checks.rows[1])
local a=F.sections.Actions.frame
assert(F.tab=="Actions" and a.shown and not o.shown)
local kicks,cleanses=a.Interrupts,a.Dispels
assert(kicks.card.shown and kicks.card.name.text=="尖啸" and kicks.card.ids.text=="#1269546")
assert(kicks.card.number.text=="0" and kicks.card.unit.text:find("成功打断") and kicks.empty.text:find("未见成功"))
assert(kicks.card.advice.text:find("补断") and not kicks.rows[1].shown)
assert(cleanses.card.shown and cleanses.card.name.text=="解诅咒" and cleanses.card.ids.text=="#1289435")
assert(cleanses.card.number.text=="15000" and cleanses.card.unit.text:find("成功驱散"))
assert(cleanses.rows[1].name.text=="Test1" and cleanses.rows[1].cells[1].text=="5000" and cleanses.empty.text=="")
-- A count is all the game reports: nobody is named as having missed anything.
for _,item in ipairs(UIObjects) do
    local text=item.shown and item.text or ""
    assert(not text:find("漏断") or item==ui.hint, text)
end
F.db.hideNames=true; F.draw()
assert(cleanses.rows[1].name.text=="成员 1" and not cleanses.rows[1].tip:find("Test"))
assert(kicks.card.name.text=="尖啸")
BrokenMetric=5;F.refresh(true)
assert(kicks.card.number.text=="—" and kicks.card.unit.text:find("没有完整") and kicks.title.text:find("未提供"))
assert(kicks.empty.text:find("未提供") and not kicks.card.unit.text:find("0"))
tab("Overview")
assert(o.checks.rows[1].count.text=="—" and o.interrupts.head.figure.text=="—")

-- CASE Missing death recap IDs, duplicated rows and missing timestamps
setup()
session(13,"Boss",104,5)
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
assert(v.rows[1].time.text=="01:02" and v.rows[3].time.text=="—" and not v.rows[4].shown)
assert(v.detail.note.text:find("明细") and not v.detail.rows[1].shown)
assert(F.ui.status.text:find("不完整") and v.line.title.text:find("已确认阵亡"))
-- An undated record has no place on the timeline.
local marks=0
for _,mark in ipairs(v.line.marks) do if mark.shown then marks=marks+1 end end
assert(marks==2)

-- CASE Debounced refresh and lazy per-member spell fetches
session(0,"Boss",120,40)
setup()
local before=ApiCalls
for i=1,100 do fire("DAMAGE_METER_CURRENT_SESSION_UPDATED") end
Data[0][0].combatSources[1].totalAmount=444000
advance(1)
assert(ApiCalls-before<=2 and F.current.dirty)
assert(not F.current.stats and not next(F.cache))
SlashCmdList.FOREVERLENS("")
assert(F.current.stats.DamageDone.rows[1].amount==444000 and not F.current.dirty)
assert(not F.current.stats.AvoidableDamageTaken.rows[1].entries)
-- The overview lists every table and asks for nobody's spells.
local old=ApiCalls
F.draw();F.draw()
assert(F.tab=="Overview" and ApiCalls==old)
tab("DamageTaken")
assert(ApiCalls-old==1)
variant("DamageTaken",2)
assert(ApiCalls-old==2 and F.current.stats.AvoidableDamageTaken.rows[1].entries)
local r=F.sections.Ranking.frame
click(r.rows[1]); assert(ApiCalls-old==2)
click(r.rows[2]); assert(ApiCalls-old==3)
variant("DamageTaken",1); assert(ApiCalls-old==3)
tab("Actions")
local a=F.sections.Actions.frame
assert(ApiCalls-old==3 and a.Interrupts.rows[1].shown and not a.Interrupts.card.shown)
click(a.Interrupts.rows[1])
assert(ApiCalls-old==4 and a.Interrupts.rows[2].spell and a.Interrupts.rows[2].name.text~="")
click(a.Interrupts.rows[1]); click(a.Interrupts.rows[1])
assert(ApiCalls-old==4)
tab("Deaths"); tab("Overview")
assert(ApiCalls-old==4)

-- CASE First visit builds only the visible page and reuses controls and art
setup()
local u=F.ui
assert(not u.root and not u.glance)
F.open()
local first=F.sections.Start.frame
assert(first.shown and u.report and not u.journal and not u.settings and not u.picker and not u.desktop)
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
assert(scenes()==0)
click(first.reload)
click(u.close)
F.openGuide("3341")
assert(u.journal.shown and u.tactics.shown and not u.loot and not u.picker and not u.desktop and not u.zones)
assert(scenes()==1 and u.journal.scene.iconID==F.zones["2981"].texture)
click(u.journal.zones)
-- The list of instances is text. Only the instance on screen loads its picture.
assert(u.menu=="zones" and #u.zones.items==#F.guideZones and scenes()==1)
click(u.zones.items[#u.zones.items])
assert(not u.menu and u.book.zone==F.guideZones[#F.guideZones] and scenes()==1)
click(u.nav.loot)
assert(u.loot.shown and not u.tactics.shown)
click(u.nav.report)
click(first.try)
assert(F.demo and F.sections.Overview.frame.shown and not first.shown)
click(u.report.leave)
assert(first.shown and not F.sections.Overview.frame.shown)
click(first.settings); click(u.config)
click(first.guide)
assert(u.view=="guide" and u.journal.shown and not u.report.shown)
click(u.nav.report)
local n=#UIObjects
for i=1,4 do
    F.openGuide("3341");click(u.journal.zones);click(u.zones.items[i]);click(u.nav.loot);click(u.nav.report)
    click(first.try);click(u.report.leave);click(first.settings);click(u.config);click(u.close);F.open()
end
assert(n==#UIObjects and #UISpecialFrames==1)

-- CASE Timer updates only load the active report, including a transition from the journal
local metrics,deaths=0,0
local get,recap=C_DamageMeter.GetCombatSessionFromID,C_DeathRecap.GetRecapEvents
C_DamageMeter.GetCombatSessionFromID=function(...) metrics=metrics+1;return get(...) end
C_DeathRecap.GetRecapEvents=function(...) deaths=deaths+1;return recap(...) end
session(1,"Boss",90,40)
setup()
F.openGuide("3341");F.openJournal("loot");F.toggleMenu("zones")
assert(metrics==0 and deaths==0 and F.current.dirty and not F.current.stats)
session(2,"Boss",120,40)
fire("DAMAGE_METER_COMBAT_SESSION_UPDATED");advance(1)
assert(F.current.id==2 and metrics==0 and deaths==0)
Combat=true;fire("PLAYER_REGEN_DISABLED")
click(F.ui.nav.report)
local first=F.sections.Start.frame
assert(first.shown and first.caption.text=="Boss" and first.note.text=="脱战后更新" and metrics==0 and deaths==0)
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
-- Settings open over the report, so a closed panel reads the report first.
F.toggle()
Data[2][0].combatSources[1].totalAmount=555000
fire("DAMAGE_METER_COMBAT_SESSION_UPDATED");advance(1)
assert(metrics==16 and F.current.dirty)
F.open("settings")
assert(metrics==24 and F.ui.menu=="settings" and F.current.stats.DamageDone.rows[1].amount==555000)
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
assert(card.shown and card.waiting.shown and card.waiting.text:find("统计接口") and not card.rows[1].shown)
SlashCmdList.FOREVERLENS("review")
assert(F.current.result=="wipe" and not F.current.stats and not card.shown)
local first=F.sections.Start.frame
assert(first.shown and first.caption.text=="Eclipse" and first.note.text:find("统计接口"))
assert(F.ui.report.badge.caption.text=="未击杀" and not F.ui.report.tabs.Overview.shown)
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
Zone="none";fire("ZONE_CHANGED_NEW_AREA")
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
assert(v.detail.advice.text:find("假死") and v.line.title.text:find("1 待核") and v.rows[1].cause.text=="待核实")
assert(v.detail.sub.text:find("待核实") and v.line.cluster.text=="" and not v.line.band.shown)
assert(F.current.review.first.time==64 and F.ui.report.tabs.Deaths.count.text=="3")
tab("Overview")
local o=F.sections.Overview.frame
assert(o.deaths.head.figure.text:find("1 待核") and o.deaths.rows[1].cause.text=="待核实")
assert(o.headline.text:find("01:04") and not o.headline.text:find("8 秒"))
Recaps[1][1].currentHP=90
F.refresh(true)
assert(not F.current.stats.Deaths.pending and #F.current.review.group==3 and F.current.review.count==3)
assert(o.headline.text:find("8 秒") and o.deaths.rows[1].cause.text=="Starfall")

-- CASE Logging API is not polled by panel redraws or repeated area notifications
local logCalls, base = 0, LoggingCombat
function LoggingCombat(...) logCalls=logCalls+1;return base(...) end
Zone,InstanceID="raid",2981
session(1,"Raid",60,5)
setup()
assert(logCalls==2 and Logging and F.logging())
F.open()
for i=1,80 do
    F.draw(); F.logLabel()
    tab("HealingDone"); tab("DamageDone")
    click(F.ui.config); click(F.ui.logButton)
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

-- CASE Shared logging quota misses a setter then recovers without duplicate writes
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
assert(ui.root.shown and ui.menu=="picker" and ui.view=="report")
assert(ui.picker.empty.shown and ui.picker.demo.shown and not ui.picker.rows[1].shown and not ui.settings)
cmd("攻略")
local j=ui.journal
assert(j.shown and not ui.menu and ui.book.zone==F.zones["2981"] and #j.raids==#F.raids)
local ids,faces,objects={},{},#UIObjects
for n,total in ipairs({9,13,1}) do
    local raid=F.raids[n]
    for _,b in ipairs(j.raids) do
        if b.zone==raid then click(b) end
    end
    assert(ui.book.zone==raid and #raid.guide==total and j.name.text==raid.name and j.scene.iconID==raid.texture)
    local uv=j.scene.uv
    assert(uv[1]>=0 and uv[1]<uv[2] and uv[2]<=1 and uv[3]>=0 and uv[3]<uv[4] and uv[4]<=1)
    for i,b in ipairs(j.rows) do
        assert(b.shown==(i<=total))
        if b.shown then
            local id,face=b.boss.encounter,b.boss.face
            assert(not ids[id] and not faces[face] and face>=1 and face<=23)
            ids[id],faces[face]=true,true
            assert(b.enabled and b.caption.text==b.boss.name and b.tip:find("#"..id,1,true))
            local uv=b.face.tex.uv
            assert(uv[1]>=0 and uv[2]<=1 and uv[3]>=0 and uv[4]<=1 and b.face.tex.iconID:find("RaidFaces",1,true))
            assert((b.tip:find("隐藏")~=nil)==(id==3488))
        end
    end
end
assert(ids[1084] and ids[3488] and ids[3341] and #faces==23)
assert(#F.history==0 and not F.current and not F.db.progress)
local prior=j.name.color[1]
cmd("主题")
assert(F.db.light and ui.book.zone==F.raids[3] and j.shown and j.name.color[1]<prior)
assert(#UIObjects==objects)
click(ui.config)
objects=#UIObjects
local theme=ui.settings.theme
assert(theme.items[2].bg.shown and not theme.items[1].bg.shown)
click(theme.items[1])
assert(not F.db.light and theme.items[1].bg.shown and j.name.color[1]==prior)
for i=1,15 do
    cmd("团本"); cmd("theme"); cmd("攻略")
    for _,b in ipairs(j.raids) do click(b) end
    click(ui.config); click(theme.items[i%2+1]); click(ui.config)
end
assert(#UIObjects==objects and #LogWrites==1 and ForeverLensDB.light==F.db.light)

-- CASE Linked wipe, subsequent kill, every attempt listed and restricted playback
setup()
local name="月蚀女祭司"
start(name); advance(75); session(0,name,75,20); finish(name,0);advance(7)
SlashCmdList.FOREVERLENS("raids")
local ui=F.ui
local box=ui.picker
assert(ui.menu=="picker" and not box.rows[1].enabled and box.rows[1].group.text==F.zones["2981"].name)
local row=box.rows[2]
assert(row.enabled and row.index==1 and row.title.text==name and row.result.text=="未击杀")
assert(row.length.text=="01:15" and row.clock.text=="21:42" and row.chosen.shown and not box.rows[3].shown)
assert(row.face.tex.iconID:find("RaidFaces",1,true) and box.note.text:find("1"))
click(row)
assert(not ui.menu and F.current.id==0 and F.tab=="Overview" and F.sections.Overview.frame.shown)
click(ui.report.all)
local count=ApiCalls
start(name)
-- The list stays readable in combat. Nothing in it can be opened.
assert(ui.menu=="picker" and not row.enabled and not ui.report.all.enabled and not ui.report.reload.enabled)
row.scripts.OnClick(row,"LeftButton")
advance(100); assert(ApiCalls==count and F.current.id==0)
session(1,name.." (2)",100,20);finish(name,1);advance(7)
assert(F.current.id==1 and F.current.result=="kill" and F.tab=="Overview")
assert(row.index==1 and row.result.text=="击杀" and row.chosen.shown and row.enabled)
assert(box.rows[3].index==2 and box.rows[3].result.text=="未击杀" and not box.rows[3].chosen.shown)
assert(ui.report.count.text:find("2 / 2") and ui.report.older.enabled and not ui.report.newer.enabled)
start(name);advance(29);session(2,name,29,20);finish(name,0);advance(7)
assert(F.current.id==2 and #F.history==3 and box.rows[4].index==3 and not box.rows[5].shown)
click(box.filter.items[3])
assert(box.rows[2].index==1 and box.rows[3].index==3 and not box.rows[4].shown)
click(box.filter.items[2])
assert(box.rows[3].index==2 and box.rows[4].index==3)
click(box.rows[3])
assert(F.current.id==1 and F.current.result=="kill" and not ui.menu and ui.report.badge.caption.text=="击杀")
assert(ui.report.sub.text:find(F.zones["2981"].name,1,true) and ui.report.sub.text:find("20 人"))
click(ui.report.all)
Sessions={}; fire("DAMAGE_METER_RESET")
assert(not F.current and #F.history==0 and box.empty.shown and not box.rows[1].shown)
assert(not F.db.progress and not F.db.results and not F.db.history and not F.progress)

-- CASE Never open an older matching result when the most recent wipe has no segment
setup()
local name="月蚀女祭司"
start(name);advance(90);session(14,name,90,10);finish(name,0);advance(8)
start(name);advance(99);finish(name,0);advance(8)
SlashCmdList.FOREVERLENS("raids")
local box=F.ui.picker
assert(not F.current.stats and not F.current.id and F.history[2].id==14)
assert(box.rows[2].index==1 and box.rows[2].chosen.shown and box.rows[2].clock.text=="" and box.rows[2].length.text=="01:39")
assert(box.rows[3].index==2 and box.rows[3].length.text=="01:30")
click(box.rows[2])
local first=F.sections.Start.frame
assert(not F.current.id and not F.current.stats and first.shown and first.note.text:find("暂未可靠匹配"))
assert(F.ui.report.badge.caption.text=="未击杀" and not F.ui.report.tabs.Overview.shown)
start(name);advance(72);finish(name,0);advance(1)
assert(not F.current.id and F.pending)
session(17,name,72,10);fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,17);advance(8)
assert(F.tab=="Overview" and F.current.id==17 and F.current.result=="wipe" and F.history[2].id==14)
assert(not first.shown and F.sections.Overview.frame.shown)

-- CASE Native meter disabled, delayed re-enable, and a demo that never joins the list
Zone,InstanceID="raid",2981
Available=false
setup()
start("月蚀女祭司");advance(69);finish("月蚀女祭司",1);advance(9)
local cmd,ui=SlashCmdList.FOREVERLENS,F.ui
cmd("raids")
local box=ui.picker
assert(#F.history==1 and box.rows[2].index==1 and box.rows[2].result.text=="击杀" and not F.pending)
assert(box.rows[2].enabled and box.note.text=="Unavailable" and box.demo.shown)
click(box.demo)
assert(F.demo and F.current.demo and not ui.menu and #F.history==1 and not F.history[1].demo)
assert(not ui.report.all.shown and ui.report.leave.shown)
cmd("raids")
assert(F.demo and ui.menu=="picker" and box.rows[2].index==1 and not box.rows[2].chosen.shown and not box.demo.shown)
click(box.rows[2])
assert(not F.demo and F.current.result=="kill" and not F.current.id and not ui.menu)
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
setup()
local cmd,ui=SlashCmdList.FOREVERLENS,F.ui
session(100,"Priestess of the Eclipse (3)",104,20)
F.refresh(true)
cmd("raids")
local box=ui.picker
assert(box.rows[1].group.text=="Hyjal Summit" and box.rows[2].result.text=="Segment" and box.rows[2].enabled)
click(box.rows[2]);assert(F.current.id==100 and F.tab=="Overview" and not F.current.result)
local head=ui.report
assert(head.badge.caption.text=="Segment" and head.sub.text:find("Hyjal Summit",1,true))
assert(head.face.tex.iconID:find("RaidFaces",1,true) and not head.sub.text:find("player"))
session(101,"Hearthsinger Forresten",48,5);F.refresh(true)
assert(F.current.id==101 and head.sub.text:find(F.zones["329"].name,1,true) and head.face.tex.iconID:find("DungeonFaces",1,true))
session(102,"Other",48,5);F.refresh(true)
assert(F.current.id==102 and head.face.tex.iconID==F.icon and head.sub.text:find("ForeverLens",1,true))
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
fire("ZONE_CHANGED_NEW_AREA");advance(8)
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
local box=ui.picker
assert(box.rows[1].group.text==F.zones["249"].name and F.current.id==5 and F.current.result=="kill")
for i=1,5 do
    local b=box.rows[i+1]
    assert(b.index==i and F.history[i].id==6-i and b.result.text==(i==1 and "击杀" or "未击杀"))
    assert(b.length.text==string.format("00:%02d",56-i) and b.chosen.shown==(i==1))
end
assert(not box.rows[7].shown and box.note.text:find("5"))
click(box.rows[4])
assert(F.current.id==3 and F.current.result=="wipe" and F.tab=="Overview" and ui.report.count.text:find("3 / 5"))
assert(ui.report.sub.text:find(F.zones["249"].name,1,true) and ui.report.sub.text:find("40 人"))
click(ui.report.all);click(box.filter.items[3])
assert(box.rows[2].index==2 and box.rows[5].index==5 and not box.rows[6].shown and box.rows[3].chosen.shown)
click(box.rows[5])
assert(F.current.id==1 and ui.report.count.text:find("1 / 5") and not ui.report.older.enabled)
click(ui.report.newer);click(ui.report.newer);click(ui.report.newer);click(ui.report.newer)
assert(F.current.id==5 and F.current.result=="kill" and not ui.report.newer.enabled)

-- CASE Brand, slash aliases, pages and popovers keep one set of frames
setup()
local ui,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("")
local first=F.sections.Start.frame
assert(ui.root.shown and ui.view=="report" and first.shown and F.tab=="Overview")
assert(ui.title.text=="无限战纪" and ui.status.text:find("/fl status") and first.caption.text:find("等待第一场"))
local marks=0
for _,o in ipairs(UIObjects) do
    if o.parent==ui.root and o.iconID==F.icon then marks=marks+1 end
end
assert(marks==1 and not F.current and #F.history==0)
assert(ui.nav.report.line.shown and not ui.nav.loot.line.shown and not ui.nav.guide.line.shown)
assert(not ui.report.older.shown and not ui.report.count.shown and ui.report.all.enabled and ui.report.reload.enabled)
for _,word in ipairs({"  HoMe   ","团本","主页","raids","场次","fights"}) do
    cmd(word)
    assert(ui.menu=="picker" and ui.picker.catcher.shown and ui.view=="report" and ui.picker.empty.shown)
    click(ui.picker.catcher)
    assert(not ui.menu and not ui.picker.catcher.shown)
end
click(ui.nav.guide)
assert(ui.view=="guide" and ui.journal.shown and ui.tactics.shown and not ui.report.shown and ui.nav.guide.line.shown)
click(ui.nav.loot)
assert(ui.view=="loot" and ui.loot.shown and not ui.tactics.shown)
-- Settings open over whichever page is showing and leave it in place.
click(ui.config)
assert(ui.menu=="settings" and ui.view=="loot" and ui.journal.shown)
click(ui.settings.theme.items[2]);click(ui.settings.catcher)
assert(F.db.light and not ui.menu and ui.journal.name.color[1]<.2)
cmd("home")
assert(ui.view=="report" and ui.menu=="picker" and first.shown and not ui.journal.shown)
cmd("掉落");assert(ui.view=="loot" and not ui.menu)
cmd("loot");assert(ui.view=="loot" and ui.root.shown)
cmd("");assert(not ui.root.shown)
cmd("");assert(ui.root.shown and ui.view=="report" and first.shown)
cmd("settings");cmd("logs");cmd("settings")
local objects=#UIObjects
for i=1,15 do
    click(ui.nav.loot);click(ui.nav.guide);click(ui.config);click(ui.config);click(ui.nav.report)
    click(ui.report.all);click(ui.logButton);cmd("logs");cmd("home");click(ui.close);cmd("")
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
F.results[6]={encounter=99900,result="kill"}
Sessions[#Sessions+1]={sessionID=7,name=SECRET,durationSeconds=SECRET}
Sessions[#Sessions+1]={sessionID=SECRET,name="盖斯",durationSeconds=2}
F.refresh(true)
local ui,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("home")
local box,reads=ui.picker,ApiCalls
assert(#F.history==8 and F.history[1].id==7 and F.history[8].id==0)
local function heads(b,text) return b.shown and not b.enabled and not b.index and b.group.text==text end
-- The kill reported an encounter the catalogue does not list. It is a boss pull, but nobody's by name.
assert(heads(box.rows[1],"其他首领战") and box.rows[2].index==2 and box.rows[2].result.text=="击杀")
assert(box.rows[2].title.text=="盖斯" and box.rows[2].face.tex.iconID==F.icon)
assert(heads(box.rows[3],F.zones["329"].name) and box.rows[4].index==3 and box.rows[5].index==4)
assert(box.rows[4].result.text=="分段" and box.rows[4].title.text=="Baron Rivendare (2)")
assert(heads(box.rows[6],F.zones["2981"].name) and box.rows[7].index==5)
assert(heads(box.rows[8],F.zones["229"].name) and box.rows[9].index==7)
assert(heads(box.rows[10],F.zones["229-upper"].name) and box.rows[11].index==8)
assert(F.zones["229"].name~=F.zones["229-upper"].name and box.thumb.bar.shown)
assert(box.rows[9].face.tex.uv[1]~=box.rows[11].face.tex.uv[1] or box.rows[9].face.tex.uv[3]~=box.rows[11].face.tex.uv[3])
wheel(box,-1)
assert(box.offset==1 and box.rows[11].fold==2 and box.rows[11].group.text:find("2"))
click(box.rows[11])
assert(box.total==14 and box.rows[11].fold==2)
wheel(box,-1)
assert(box.rows[10].index==1 and box.rows[11].index==6 and box.rows[11].title.text=="未知小怪")
click(box.filter.items[2])
assert(box.total==11 and box.offset==0 and not box.thumb.bar.shown and box.rows[11].index==8)
assert(ApiCalls==reads and ui.menu=="picker")
click(box.rows[11])
assert(F.current.id==0 and F.current.stats and F.current.stats.DamageDone.known and not ui.menu)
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
SlashCmdList.FOREVERLENS("home")
local box=ui.picker
assert(#F.history==3 and not F.history[1].id and not F.current.id)
assert(F.sections.Start.frame.note.text:find("暂未可靠匹配"))
assert(box.rows[1].group.text==F.zones["329"].name and box.rows[2].index==1 and box.rows[2].result.text=="未击杀")
assert(box.rows[3].index==2 and box.rows[3].result.text=="未击杀" and box.rows[3].title.text==name.." (2)")
assert(box.rows[4].index==3 and box.rows[4].result.text=="击杀" and not box.rows[5].shown)
click(box.rows[3])
assert(F.current.id==2 and F.current.result=="wipe" and F.tab=="Overview" and F.sections.Overview.frame.shown)
click(ui.report.all);click(box.rows[4])
assert(F.current.id==1 and F.current.result=="kill" and F.current.encounter==478)
assert(ui.report.face.tex.iconID:find("DungeonFaces",1,true))

-- CASE The list scrolls a fixed pool and keeps the selected fight through refresh
setup()
for id,name in ipairs({"重拳先生","黑暗院长加丁","盖斯","欧莫克大王"}) do session(id,name,50,5) end
for i=5,19 do session(i,"巴纳扎尔 ("..i..")",42+i,5) end
F.refresh(true);F.open("home")
local box,objects,reads=F.ui.picker,#UIObjects,ApiCalls
assert(#box.rows==11 and box.total==24 and box.thumb.bar.shown and box.offset==0)
assert(not box.rows[1].enabled and box.rows[2].index==1 and box.rows[2].chosen.shown and box.rows[11].index==10)
wheel(box,-1)
assert(box.offset==3 and box.rows[1].index==3 and box.rows[11].index==13)
for i=1,6 do wheel(box,-1) end
assert(box.offset==13 and box.rows[11].index==19 and box.rows[11].title.text=="重拳先生")
wheel(box,1)
assert(box.offset==10 and box.rows[8].index==16 and box.rows[8].title.text=="欧莫克大王" and ApiCalls==reads)
click(box.rows[8])
assert(F.current.id==4 and F.index==16 and not F.ui.menu)
session(21,"安娜科德拉",95,5);F.refresh()
assert(F.current.id==4 and F.index==17 and F.history[1].id==21)
click(F.ui.report.all)
assert(box.offset==0 and box.total==26 and not box.rows[2].chosen.shown)
for i=1,5 do wheel(box,-1) end
assert(box.offset==15 and box.rows[5].index==17 and box.rows[5].chosen.shown and box.rows[11].index==20)
for i=1,12 do wheel(box,1);wheel(box,-1);click(box.filter.items[i%3+1]) end
click(F.ui.picker.catcher);click(F.ui.report.all)
assert(objects==#UIObjects)
Sessions={};fire("DAMAGE_METER_RESET")
assert(box.empty.shown and not box.thumb.bar.shown and not box.rows[1].shown and #F.history==0)

-- CASE English list in combat, a demo outside the list and an unavailable meter
session(10,"Hearthsinger Forresten",48,5)
session(11,"Timmy the Cruel",51,5)
setup()
local ui,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("home")
local box=ui.picker
assert(box.rows[1].group.text=="Stratholme" and box.rows[2].title.text=="Timmy the Cruel" and box.rows[2].result.text=="Segment")
assert(box.note.text:find("Fights: 2",1,true) and ui.title.text=="ForeverLens" and F.cache[11] and not F.cache[10])
local calls=ApiCalls
Combat=true;fire("PLAYER_REGEN_DISABLED")
cmd("home");cmd("theme")
assert(ui.menu=="picker" and not ui.report.all.enabled and not box.rows[2].enabled and not box.rows[3].enabled)
assert(not ui.report.reload.enabled and ui.lock.text:find("In combat"))
box.rows[3].scripts.OnClick(box.rows[3],"LeftButton")
assert(F.current.id==11 and ApiCalls==calls)
Combat=false;Restriction=true;fire("PLAYER_REGEN_ENABLED");advance(7)
cmd("home");assert(ApiCalls==calls and not box.rows[3].enabled)
Restriction=false;fire("ADDON_RESTRICTION_STATE_CHANGED");advance(2)
assert(box.rows[3].enabled and ui.report.all.enabled)
cmd("demo")
assert(F.demo and not ui.menu and not ui.report.all.shown and ui.lock.text=="Demo data")
cmd("home")
assert(F.demo and box.rows[2].index==1 and not box.rows[2].chosen.shown and not box.demo.shown)
cmd("demo");cmd("home");assert(not F.demo and F.current.id==11 and box.rows[2].chosen.shown)
Available=false;F.refresh(true)
-- What was already read can still be opened. The rest waits for the meter.
assert(F.hint=="Unavailable" and box.note.text=="Unavailable" and box.rows[2].enabled and not box.rows[3].enabled)
box.rows[3].scripts.OnClick(box.rows[3],"LeftButton")
assert(F.current.id==11 and ui.menu=="picker" and box.note.text:find("Refresh"))
Available=true;click(ui.report.reload)
assert(not F.hint and box.rows[3].enabled and box.note.text:find("Fights: 2",1,true))
click(box.rows[3]);assert(F.current.id==10 and not ui.menu)

-- CASE Unreadable sessions never replace the report and may recover after a refresh
session(2,"盖斯",35,5)
session(3,"巴纳扎尔",37,5)
session(4,"黑暗院长加丁",41,5)
setup()
local ui,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("home")
local box=ui.picker
assert(box.rows[4].index==2 and F.history[2].id==3 and not F.cache[3] and F.current.id==4)
local backup=Data[3]
Data[3]=nil
click(box.rows[4])
assert(ui.menu=="picker" and F.current.id==4 and box.warning and not box.rows[4].enabled)
assert(box.note.text:find("刷新统计") and not F.cache[3])
Data[3]=backup
click(ui.report.reload)
assert(box.rows[4].enabled and F.current.id==4)
click(ui.picker.catcher);click(ui.report.all)
assert(not box.warning and box.note.text:find("3") and box.demo.shown)
session(5,"欧莫克大王",40,5);F.refresh()
assert(F.current.id==5 and box.rows[6].index==3 and F.history[3].id==3)
click(box.rows[6])
assert(F.current.id==3 and not ui.menu and F.current.stats.DamageDone.known)
assert(ui.report.sub.text:find(F.zones["329"].name,1,true))

-- CASE A fight with one missing table still opens and later pulls reuse the rows
session(0,"瑞文戴尔男爵",45,5)
Data[0][0]=nil
setup()
local ui,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("home")
local box=ui.picker
local frames=#UIObjects
assert(box.rows[1].group.text==F.zones["329"].name and box.rows[2].index==1 and not box.rows[3].shown)
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(not box.rows[2].enabled)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(2.1)
assert(box.rows[2].enabled and frames==#UIObjects)
click(box.rows[2])
local o=F.sections.Overview.frame
assert(F.current.id==0 and F.tab=="Overview" and o.shown and not F.current.stats.DamageDone.known)
assert(o.damage.head.figure.text=="—" and o.damage.head.note.text:find("未提供") and not o.damage.rows[1].shown)
assert(o.healing.rows[1].shown and o.healing.head.figure.text:find("秒疗"))
tab("DamageDone")
local r=F.sections.Ranking.frame
assert(not r.rows[1].shown and r.empty.text:find("未提供") and F.ui.status.text:find("未提供"))
frames=#UIObjects
session(1,"瑞文戴尔男爵 (2)",51,5)
cmd("home");assert(box.rows[2].index==1 and box.rows[3].index==2 and F.current.id==1)
click(box.rows[2]);assert(F.current.id==1 and r.rows[1].shown and r.empty.text=="")
session(2,"盖斯",89,5);cmd("home")
assert(box.rows[1].group.text==F.zones["229-upper"].name and box.rows[3].group.text==F.zones["329"].name)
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
setup();SlashCmdList.FOREVERLENS("home")
local box=F.ui.picker
assert(box.total==58)
local seen,heads,count={},{},0
for page=1,20 do
    local zone
    for _,b in ipairs(box.rows) do
        if b.shown and not b.index then
            zone=b.group.text
        elseif b.shown then
            local item=F.history[b.index]
            local boss=F.bossFor(item)
            assert(boss and not boss.face and first[boss.zone]==item.id and b.result.text=="Kill")
            assert(b.title.text==item.name and b.face.tex.iconID:find("DungeonFaces",1,true))
            if zone then assert(zone==boss.zone.name) end
            if not seen[boss.zone] then seen[boss.zone],count=true,count+1 end
            heads[boss.zone.name]=true
        end
    end
    wheel(box,-1)
end
local names=0
for _ in pairs(heads) do names=names+1 end
for z in pairs(first) do assert(seen[z]) end
assert(count==29 and names==29 and box.offset==47)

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
local n,visited,objects=0,{},#UIObjects
for index,zone in ipairs(F.guideZones) do
    click(j.zones)
    local item=ui.zones.items[index]
    assert(item.zone==zone and item.caption.text==zone.name)
    click(item)
    assert(not ui.menu and book.zone==zone and book.boss==zone.guide[1] and j.name.text==zone.name)
    assert(j.scene.iconID==zone.texture and j.sub.text:find(tostring(#zone.guide)) and book.offset==0)
    assert(j.sub.text:find(zone.raid and "团本" or "地下城") and j.thumb.bar.shown==(#zone.guide>15))
    local seen=0
    repeat
        for _,row in ipairs(j.rows) do
            if row.shown and not visited[row.boss.encounter] then
                click(row)
                local boss=book.boss
                assert(row.boss==boss and boss.zone==zone and row.chosen.shown and row.side.shown)
                visited[boss.encounter]=true
                n,seen=n+1,seen+1
                assert(p.title.text==boss.name and p.code.text=="#"..boss.encounter and row.tip:find("#"..boss.encounter,1,true))
                assert(#boss.guide==3 and p.note.text:find(boss.checked,1,true))
                if boss.alerts then
                    assert(p.roles.shown and p.by.shown and p.alertsTitle.text:find(tostring(#boss.alerts)))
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
                    assert(not p.roles.shown and not p.by.shown and not p.alertsTitle.shown and not p.alerts[1].body.shown)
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
setup()
local cmd=SlashCmdList.FOREVERLENS
F.loot,F.items={[3341]={},[3311]={}},{}
for i=1,40 do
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
    F.lootSource[3341][60018+i]=source
end
F.showDemo()
local session,chosen,calls=F.current,F.tab,ApiCalls
cmd("loot")
local ui=F.ui
local p,n=ui.loot,#UIObjects
assert(ui.view=="loot" and p:IsVisible() and ui.nav.loot.line.shown and not ui.tactics and ui.book.boss.encounter==3341)
assert(p.title.text=="月蚀女祭司" and p.count.text:find("40") and not p.filter.shown and not p.empty.shown)
assert(p.position.text=="1–18 / 40" and not p.prev.enabled and p.next.enabled)
assert(ui.status.text:find("悬停") and ui.hint.text:find("内置图鉴"))
local b=p.rows[1]
assert(b.itemID==60001 and b.caption.text=="装备1" and b.icon.tex.iconID==70001)
assert(b.tip:find("#60001",1,true) and b.grade.text=="" and #p.rows==18)
-- Two columns: the second item sits beside the first, the third below it.
assert(p.rows[2].x>b.x+b.w and p.rows[2].y==b.y and p.rows[3].x==b.x and p.rows[3].y==b.y+b.h)
assert(b.icon.x+b.icon.size<b.caption.x and b.caption.x+b.caption.w<=b.w)
for i,tag in ipairs({"宝箱","兑换凭证","贡品","事件奖励","宝箱"}) do
    local row=p.rows[i]
    assert(row.detail.shown and row.detail.text==tag and row.tip:find(tag))
    assert(row.caption.y+row.caption.h<=row.detail.y and row.detail.y+row.detail.h<=row.h)
end
assert(not p.rows[6].detail.shown and p.rows[6].caption.h==p.rows[6].h)
b.scripts.OnEnter(b)
assert(GameTooltip:IsOwned(b) and GameTooltip.text:find("装备1"))
wheel(p,-1)
assert(p.position.text=="19–36 / 40" and b.itemID==60019 and GameTooltip.text:find("装备19"))
for i,label in ipairs({"任务物品","联盟任务","部落任务","猎人任务","仅限部落"}) do
    assert(p.rows[i].detail.text==label and p.rows[i].tip:find(label))
end
assert(not p.rows[6].detail.shown and not p.rows[6].tip:find("宝箱"))
click(p.next)
assert(p.position.text=="37–40 / 40" and not p.next.enabled and b.itemID==60037)
assert(not p.rows[5].shown and not p.rows[5].itemID and not p.rows[5].tip)
wheel(p,-1)
assert(p.position.text=="37–40 / 40")
click(p.prev)
cmd("theme")
assert(F.db.light and b.itemID==60019 and p.position.text=="19–36 / 40")
F.openJournal("loot",F.encounters[3311])
assert(ui.book.boss.encounter==3311 and p.page==0 and p.empty.shown and p.empty.text:find("尚未核实"))
assert(not p.next.shown and not p.prev.shown and not b.shown and not GameTooltip.shown and p.count.text=="")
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
assert(p.filter.shown and p.count.text:find("8"))
assert(rows[1].grade.text=="物品等级 72" and not rows[1].detail.shown)
assert(rows[2].grade.text=="物品等级 72" and rows[2].detail.shown and rows[2].detail.text=="宝箱")
for i=3,4 do
    assert(rows[i].grade.text=="" and not rows[i].detail.shown and rows[i].caption.h==rows[i].h)
    assert(not rows[i].tip:find("物品等级"))
end
INVTYPE_HEAD="头部"
INVTYPE_CHEST="胸部"
F.draw()
assert(rows[1].detail.text=="头部" and rows[1].detail.shown and rows[1].grade.text=="物品等级 72")
assert(rows[1].caption.y+rows[1].caption.h<=rows[1].detail.y and rows[1].caption.x+rows[1].caption.w<=rows[1].grade.x)
assert(rows[2].detail.text:find("宝箱") and rows[2].detail.text:find("头部") and rows[2].tip:find("物品等级 72"))
-- A long name takes both lines; what it hides stays in the tooltip.
assert(not rows[5].detail.shown and rows[5].caption.h==rows[5].h and rows[5].tip:find("头部") and rows[5].caption.wrap)
assert(rows[6].detail.text=="胸部" and rows[7].grade.text=="物品等级 72" and not rows[7].detail.shown)
assert(not rows[8].detail.shown and rows[8].grade.text=="" and not rows[8].tip:find("头部"))
click(p.filter.items[2])
assert(p.mode=="gear" and p.count.text:find("5") and rows[3].itemID==405 and not rows[6].shown)
click(p.filter.items[3])
assert(p.mode=="other" and rows[1].itemID==403 and rows[3].itemID==408 and not rows[4].shown)
click(p.filter.items[1])
assert(not p.mode and rows[8].itemID==408)

-- CASE English loot cache updates, tooltip fallback, synchronous replies and combat lockdown
setup()
local requests,names,lookups,inspections={},{},0,0
F.loot={[3341]={}}
F.items={}
for id=101,119 do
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
assert(GameTooltip.text:find("Gear 101") and b.icon.tex.iconID==5101 and ui.status.text:find("Hover") and not ui.status.text:find("Shift"))
Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(lookups==18 and requests[101]==1 and not requests[102] and not requests[119])
assert(p.rows[2].caption.text=="Local item" and p.rows[2].icon.tex.iconID==5102)
assert(p.rows[3].caption.text=="Gear 103" and p.rows[4].caption.text=="Gear 104")
assert(Subscriptions.ITEM_DATA_LOAD_RESULT==p)
fire("ITEM_DATA_LOAD_RESULT",SECRET,SECRET)
fire("ITEM_DATA_LOAD_RESULT",119,true)
fire("ITEM_DATA_LOAD_RESULT",103,false)
names[101]="Loaded later"
fire("ITEM_DATA_LOAD_RESULT",101,true)
advance(.1)
assert(p.rows[5].caption.text=="Cached now" and b.caption.text=="Loaded later")
assert(b.icon.tex.iconID==8101 and GameTooltip.text=="Native 101" and inspections==1)
for i=1,20 do F.draw() end
assert(lookups==20 and requests[103]==1 and requests[104]==1 and inspections==1)
Restriction=true
F.draw()
assert(GameTooltip.text:find("Loaded later") and inspections==1)
Restriction=false
b.scripts.OnLeave(b)
local lower=p.rows[2]
lower.scripts.OnEnter(lower)
assert(GameTooltip.text:find("Local item") and inspections==2)
click(p.next)
assert(lookups==21 and requests[119]==1 and not lower.shown and not GameTooltip.shown)
fire("ITEM_DATA_LOAD_RESULT",106,true)
assert(p.rows[1].itemID==119)
click(ui.nav.guide)
assert(not Subscriptions.ITEM_DATA_LOAD_RESULT)
names[119]="Page two"
advance(.5)
click(ui.nav.loot)
assert(p.rows[1].caption.text=="Page two" and p.rows[1].itemID==119)

-- CASE Every part of a loot row opens the native item and follows the wheel, filter and boss
setup()
F.loot={[3341]={},[3311]={230}}
F.lootSource={[3341]={[220]="recipe"}}
F.items={}
for id=201,220 do F.loot[3341][id-200]=id end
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
assert(b.w==293 and b.h==36 and b.icon.tex.parent==b and p.filter.shown and p.position.text=="1–18 / 20")
for _,region in ipairs({b.icon.tex,b.icon.edge,b.caption,b.detail,b.grade}) do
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
assert(p.position.text=="19–20 / 20" and tip:IsOwned(b) and tip.item==219)
click(p.filter.items[2])
assert(p.page==0 and tip.item==201 and p.position.text=="1–18 / 19")
click(p.filter.items[3])
assert(tip.item==220 and p.position.text=="" and not p.rows[2].shown and b.detail.text:find("配方"))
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
setup()
F.loot={[3341]={501,502,503}}
F.items={}
for id=501,503 do F.items[id]={9000+id,4,"装备"..id} end
local shift,shared,asked=false,{},0
function IsShiftKeyDown() return shift end
F.openJournal("loot",F.encounters[3341])
local ui=F.ui
local p=ui.loot
-- A client that cannot make the link is not promised one.
assert(ui.status.text:find("悬停") and not ui.status.text:find("Shift"))
shift=true
click(p.rows[1])
function GetItemInfo(id)
    asked=asked+1
    if id==502 then return "装备502","|Hitem:501:0|h[装备501]|h" end
    if id==503 then return "装备503",SECRET end
    return "装备"..id,"|cffa335ee|Hitem:"..id..":0:0|h[装备"..id.."]|h|r"
end
function ChatEdit_InsertLink(link) shared[#shared+1]=link end
shift=false
F.draw()
assert(ui.status.text:find("Shift"))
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

-- CASE Item details load separately from cached names without stealing a tooltip or crossing combat
setup()
F.loot={[3341]={}}
F.items={}
for id=301,319 do F.loot[3341][id-300]=id end
local tip,ready,sent,ids,links=GameTooltip,{[319]=true},{},0,0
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
assert(tip.text=="属性 319" and p.rows[1].itemID==319)
click(p.prev)
enter(7)
assert(Subscriptions.ITEM_DATA_LOAD_RESULT==p)
F.ui.root:Hide()
advance(6)
assert(not tip.shown and not Subscriptions.ITEM_DATA_LOAD_RESULT)

-- CASE Regional language changes and failing tooltip hooks do not leak stale item descriptions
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

-- CASE Ignore stale client names, slot text and tooltips when the UI language differs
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
assert(first.detail.text=="宝箱" and first.detail.shown and first.grade.text=="物品等级 65")
assert(rows[2].caption.text=="乙繁" and rows[2].grade.text=="物品等级 72" and not rows[2].detail.shown)
assert(rows[3].caption.text=="物品名称暂不可用" and rows[3].grade.text=="物品等级 60")
assert(not first.tip:find("Gear A") and not first.tip:find("头部"))
LOCALE="zhTW"
names={}
INVTYPE_HEAD="頭部"
F.draw()
assert(requests==3 and first.caption.text=="正在读取物品名称…" and first.detail.text:find("宝箱"))
assert(first.grade.text=="物品等级 65" and first.detail.text:find("頭部") and first.icon.tex.iconID==741)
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
setup()
local names,sent,queries={},0,0
F.locale,LOCALE="ptBR","ptBR"
F.loot,F.items={[3341]={}},{}
for id=1,100 do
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
assert(sent==18 and b.caption.text=="正在读取物品名称…" and b.tip:find("#1",1,true))
for i=1,50 do F.draw(); b.scripts.OnEnter(b);b.scripts.OnLeave(b) end
assert(sent==18 and queries==18)
fire("ITEM_DATA_LOAD_RESULT",1,false)
advance(.1)
assert(b.caption.text=="物品名称暂不可用" and not b.tip:find("English"))
advance(4)
assert(not Subscriptions.ITEM_DATA_LOAD_RESULT and p.rows[2].caption.text=="物品名称暂不可用")
advance(2)
assert(sent==18)
b.scripts.OnEnter(b)
assert(sent==19 and GameTooltip.text:find("正在读取") and b.caption.text=="正在读取物品名称…")
names[1]="Nome local"
fire("ITEM_DATA_LOAD_RESULT",1,true)
advance(.1)
assert(b.caption.text=="Nome local" and GameTooltip.text:find("Nome local"))
-- Fast paging may ask for two pages a second, however many it crosses.
for i=1,5 do click(p.next) end
assert(sent<=19+36 and sent>19 and not p.next.enabled and p.position.text=="91–100 / 100")
local count,probes=sent,queries
for i=1,20 do click(p.prev);click(p.next) end
assert(sent==count and queries==probes)
advance(5)
Combat=true;fire("PLAYER_REGEN_DISABLED")
click(p.prev);b.scripts.OnEnter(b)
assert(sent==count and b.caption.text=="物品名称暂不可用" and b.itemID==73)
Combat=false;fire("PLAYER_REGEN_ENABLED")
assert(sent==count+18 and b.caption.text=="正在读取物品名称…")
click(ui.nav.guide)
advance(10)
assert(sent==count+18 and not Subscriptions.ITEM_DATA_LOAD_RESULT and not p:IsVisible())

-- CASE Observe native cache readiness and defer replies received in combat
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
setup()
F.loot,F.items={[3341]={}},{}
for id=51,69 do F.loot[3341][id-50]=id end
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
local cmd=SlashCmdList.FOREVERLENS
F.showDemo()
F.openJournal("loot",F.encounters[227])
local ui=F.ui
local p=ui.loot
assert(p.total==24 and p.filter.shown and p.filter.items[1].bg.shown and p.next.enabled and p.position.text=="1–18 / 24")
click(p.next)
assert(p.page==1 and p.rows[6].shown and not p.rows[7].shown)
click(p.filter.items[3])
assert(p.page==0 and p.total==20 and p.next.enabled and p.mode=="other" and p.filter.items[3].bg.shown)
click(p.next)
click(p.filter.items[2])
assert(p.page==0 and p.total==4 and not p.next.shown and not p.rows[5].shown and p.count.text:find("4"))
click(p.filter.items[1])
assert(p.page==0 and p.total==24 and p.next.enabled and not p.mode)
click(p.filter.items[3])
click(p.next)
F.openJournal("loot",F.encounters[3349])
assert(p.total==22 and p.page==0 and not p.mode and ui.book.boss.encounter==3349)
-- The boss list counts drops beside each name, and the count gives way to a long name.
local j=ui.journal
local counted=0
for _,row in ipairs(j.rows) do
    if row.shown then
        local list=F.loot[row.boss.encounter]
        if row.count.text~="" then
            counted=counted+1
            assert(list and row.count.text==tostring(#list) and row.caption.x+row.caption.w<=row.count.x)
        end
    end
end
assert(counted>0)
F.loot[3311]={} -- Synthetic empty table to check that changing bosses clears prior rows.
F.openJournal("loot",F.encounters[3311])
assert(p.total==0 and p.empty.shown and not p.filter.shown and not p.next.shown and p.position.text=="")
for _,row in ipairs(p.rows) do assert(not row.shown and not row.itemID) end
click(ui.nav.guide)
for _,row in ipairs(ui.journal.rows) do assert(not row.shown or row.count.text=="") end

-- CASE Generated loot preserves catalog order for every boss and shows gaps explicitly
setup()
local calls=ApiCalls
local ui=F.ui
local total,gaps=0,0
for _,zone in ipairs(F.guideZones) do
    for _,boss in ipairs(zone.guide) do
        F.openJournal("loot",boss)
        local p=ui.loot
        local list=F.loot[boss.encounter] or {}
        assert(ui.book.boss==boss and p.total==#list and p.empty.shown==(#list==0) and p.title.text==boss.name)
        if #list==0 then gaps=gaps+1 end
        local seen=0
        repeat
            for _,row in ipairs(p.rows) do
                if row.shown then
                    seen=seen+1
                    local id=list[seen]
                    local item=assert(F.items[id])
                    assert(row.itemID==id and row.tip:find("#"..id,1,true))
                    assert(row.caption.text==(F.text(item[3]) or "物品名称暂不可用"))
                    assert(row.icon.tex.iconID and row.icon.tex.iconID>0)
                end
            end
            if not p.next.shown or not p.next.enabled then break end
            click(p.next)
        until false
        assert(seen==#list)
        total=total+seen
    end
end
assert(total>1500 and gaps<267 and not F.current and ApiCalls==calls and #LogWrites==0)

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
assert(j.sub.text=="Raids  ·  Bosses: 1" and j.scene.iconID==F.zones["249"].texture and not j.rows[2].shown)
assert(j.scene.uv[1]>=0 and j.scene.uv[2]<=1 and j.scene.uv[3]>=0 and j.scene.uv[4]<=1 and j.scene.uv[2]>j.scene.uv[1])
SlashCmdList.FOREVERLENS("guide the baron")
assert(book.boss.encounter==3355 and p.lines[1].body.text:find("Baron") and j.sub.text:find("Dungeons"))
click(u.nav.report)
local first=F.sections.Start.frame
assert(u.view=="report" and first.shown and first.caption.text:find("after combat") and ApiCalls==before)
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
    assert(#list>=2 and #list<=4 and p.alertsTitle.shown and p.alertsTitle.text:find(tostring(#list)))
    assert(p.title.x+p.title.w<=p.code.x and p.code.x+p.code.w<=p.by.x and p.by.x+p.by.w<=p.roles.x)
    assert(p.roles.x+p.roles.width<=p.w and p.roles.shown and p.by.shown)
    local y=p.alertsTitle.y+p.alertsTitle.h
    for i,line in ipairs(p.alerts) do
        local used=i<=#list
        assert(line.body.shown==used and line.badge.shown==used)
        if used then
            assert(line.body.text==list[i] and line.body.wrap and line.body.y>=y and line.badge.x+line.badge.w<line.body.x)
            y=line.body.y+line.body.h
        end
    end
    -- One role at a time under the alerts, inside the card.
    local shown=0
    for i=1,3 do
        local row=p.lines[i]
        assert(not row.role.shown and row.body.shown==(i==ui.role))
        if row.body.shown then shown=shown+1; assert(row.body.text==boss.guide[i] and p.card.y>=y) end
    end
    assert(shown==1 and p.roleTitle.text=="本职责要点" and p.roles.items[ui.role].bg.shown)
    assert(p.note.text:find("先看这几条") and p.note.text:find(boss.checked,1,true))
end
local function roleRows()
    local boss=book.boss
    assert(not boss.alerts and not p.roles.shown and not p.by.shown and not p.alertsTitle.shown)
    local names={"坦克","输出","治疗"}
    for i=1,3 do
        local row=p.lines[i]
        assert(row.body.shown and row.role.shown and row.role.text==names[i] and row.body.text==boss.guide[i])
        assert(row.role.x+row.role.w<row.body.x and (i==1 or row.body.y>=p.lines[i-1].body.y+p.lines[i-1].body.h))
    end
    for _,line in ipairs(p.alerts) do assert(not line.body.shown and not line.badge.shown) end
    assert(p.roleTitle.text=="三个职责的要点" and not p.note.text:find("先看这几条") and not p.mechTitle.shown)
end
assert(ui.view=="guide" and book.boss.encounter==3341 and #book.boss.alerts==4 and ui.role==2)
alertRows()
assert(p.alerts[1].body.text:find("月光印记") and p.code.text=="#3341" and p.title.text=="月蚀女祭司")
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

-- CASE English guide alerts use the English copy and start on the player's group role
setup()
function UnitGroupRolesAssigned(unit) assert(unit=="player"); return "HEALER" end
local cmd=SlashCmdList.FOREVERLENS
cmd("guide priestess of the eclipse")
local ui=F.ui
local p,book=ui.tactics,ui.book
assert(book.boss.encounter==3341 and ui.role==3 and p.roles.items[3].bg.shown and not p.roles.items[2].bg.shown)
assert(p.roles.items[1].caption.text=="Tank" and p.roles.items[2].caption.text=="Damage" and p.roles.items[3].caption.text=="Healer")
assert(p.alerts[1].body.text:find("Lunar Mark") and #p.alerts==4 and p.alertsTitle.text=="Remember these 4 before the pull")
assert(p.note.text:find("Read these first") and p.by.text=="By role" and p.roleTitle.text=="For your role")
assert(p.lines[3].body.text==book.boss.guide[3] and not p.lines[1].body.shown)
function UnitGroupRolesAssigned() return "TANK" end
F.draw()
assert(ui.role==3)
cmd("guide the baron")
assert(book.boss.encounter==3355 and not p.roles.shown and p.lines[1].body.text:find("Baron"))
assert(p.lines[1].role.text=="Tank" and p.lines[2].role.text=="Damage" and p.lines[3].role.text=="Healer")
assert(p.note.text:find("Check your assignments") and p.roleTitle.text=="Notes for each role")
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
setup()
local ui=F.ui
local calls=ApiCalls
local bosses,total,cut=0,0,0
for _,zone in ipairs(F.guideZones) do
    for _,boss in ipairs(zone.guide) do
        F.openJournal("guide",boss)
        local p=ui.tactics
        local list=boss.mechanics
        if not list then
            assert(not p.mechTitle.shown and not p.mechs[1].shown)
        else
            bosses=bosses+1
            assert(boss.alerts and p.mechTitle.shown and p.mechTitle.text=="机制速查" and #list>=1)
            assert(p.mechTitle.y>=p.card.y+p.card.h and p.mechs[1].y>=p.mechTitle.y+p.mechTitle.h)
            local shown=0
            for i,b in ipairs(p.mechs) do
                if b.shown then
                    shown=shown+1
                    local m=list[i]
                    assert(b.name.text==m.name and b.tip:find("#"..m.spell,1,true) and b.tip:find(m.what,1,true) and b.tip:find(m.how,1,true))
                    assert(b.icon.tex.iconID==12000+m.spell and b.who.text~="" and b.tags.text~="" and #m.labels>=1)
                    assert(b.tags.text:find(m.labels[1],1,true) and b.tip:find(b.who.text,1,true))
                    -- Name, tags and audience keep to their own columns inside the row.
                    assert(b.name.x+b.name.w<=b.tags.x and b.tags.x+b.tags.w<=b.who.x and b.who.x+b.who.w<=b.w)
                    assert(b.y+b.h<=p.note.y and (i%2==1 or b.x>p.mechs[i-1].x))
                    for tag in m.tags:gmatch("%a+") do assert(b.tip:find(m.labels[1],1,true)) end
                end
            end
            assert(shown==math.min(#list,8,shown) and shown>=math.min(#list,2))
            total=total+shown
            if shown<#list then cut=cut+1 end
        end
    end
end
assert(bosses==23 and total>=100 and ApiCalls==calls and not F.current)
-- Another client language shows the game's own spell name and leaves the bundled prose out.
F.zh,F.locale=false,"deDE"
F.openJournal("guide",F.encounters[3341])
local b=ui.tactics.mechs[1]
local m=F.encounters[3341].mechanics[1]
assert(b.shown and b.name.text=="Spell "..m.spell and not b.tip:find(m.what,1,true) and b.tip:find("#"..m.spell,1,true))
C_Spell.GetSpellName=function() return SECRET end
F.draw()
assert(b.name.text==m.name)

-- CASE Avoidable share and recent ticks require comparable evidence and preserve privacy
setup()
F.showDemo()
local s=F.current
local avoid=s.stats.AvoidableDamageTaken
local a=avoid.rows[1]
local text,small=F.impact(s,"AvoidableDamageTaken",a)
local taken
for _,r in ipairs(s.stats.DamageTaken.rows) do
    if r.person==a.person then assert(not taken);taken=r.amount end
end
assert(taken>=a.amount and avoid.total>a.amount)
assert(text:find("全队可规避伤害 "..string.format("%.1f%%",a.amount/avoid.total*100),1,true))
assert(text:find("个人承伤 "..string.format("%.1f%%",a.amount/taken*100),1,true) and small:find("全队占比"))
assert(not text:find(a.name,1,true))
avoid.partial=true
assert(not F.impact(s,"AvoidableDamageTaken",a))
avoid.partial=nil
s.stats.DamageTaken.partial=true
assert(not F.impact(s,"AvoidableDamageTaken",a):find("个人承伤"))
local d=s.stats.Deaths.rows[1]
assert(F.impact(s,"Deaths",d):find("2 次"))
d.unconfirmed=true
assert(not F.impact(s,"Deaths",d))
d.unconfirmed=nil
d.lastHit.fatal=false
assert(not F.impact(s,"Deaths",d))
assert(F.advice({encounter=3487},1297898):find("对面"))
assert(not F.advice({encounter=3341},1297898))
assert(F.advice({encounter=3410},8398):find("连发寒冰箭"))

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
Zone="none"; fire("ZONE_CHANGED_NEW_AREA")
assert(not Logging and #LogWrites==2)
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
fire("ZONE_CHANGED_NEW_AREA");advance(4)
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
assert(not Logging and #LogWrites==2)

-- CASE Native drawer can discover the hidden button before first enable and controls it after grouping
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
assert(F.ui.root.shown and F.ui.view=="report")
clickable(b,"RightButton")
assert(F.tab=="Overview" and F.ui.root.shown)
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
assert(F.iconStatus():find("LibDBIcon"))
icon.button:Hide()
F.minimap()
assert(registrations==1 and shows==0 and not icon.button.shown)
SlashCmdList.FOREVERLENS("icon");assert(hides==1 and F.db.minimap.hide)
SlashCmdList.FOREVERLENS("icon");assert(shows==1 and not F.db.minimap.hide)
click(icon.button,"RightButton")
assert(F.ui.root.shown and F.tab=="Overview")
click(icon.button,"LeftButton")
assert(not F.ui.root.shown)
-- The settings switch drives the same launcher.
SlashCmdList.FOREVERLENS("settings")
local switch=F.ui.settings.switches.button
assert(switch.on and F.ui.menu=="settings")
click(switch)
assert(not F.db.button and hides==2 and not switch.on and not icon.button.shown)
click(switch)
assert(F.db.button and shows==2 and switch.on and registrations==1)

-- CASE Drawer scan can discover a disabled, deferred LibDBIcon launcher before it is first enabled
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

-- CASE Reload preserves responsibility for stopping our instance log
Zone,InstanceID,Logging="raid",2981,true
ForeverLensDB={startedBeforeReload=true}
fire("ADDON_LOADED","ForeverLens")
fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",false,true)
assert(F.ownLog and not F.db.startedBeforeReload and #LogWrites==0)
fire("PLAYER_LOGOUT")
assert(F.db.startedBeforeReload)
Zone="none"; fire("ZONE_CHANGED_NEW_AREA")
assert(not Logging and #LogWrites==1)
fire("PLAYER_LOGOUT")
assert(not F.db.startedBeforeReload)

-- CASE A fresh login never inherits ownership of an existing log
Zone,InstanceID,Logging="raid",2981,true
ForeverLensDB={startedBeforeReload=true}
fire("ADDON_LOADED","ForeverLens")
fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",true,false)
assert(not F.ownLog and not F.db.startedBeforeReload and #LogWrites==0)
Zone="none";fire("PLAYER_ENTERING_WORLD",false,false)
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
assert(head.sub.text=="海加尔峰  ·  40 人  ·  01:40" and head.badge.x>=head.name.x+head.name.w)
assert(r.per.text=="秒伤" and r.rows[17].shown and r.thumb.bar.shown and not r.rows[18])
assert(r.rows[1].cells[1].text=="4.9%" and r.rows[1].cells[2].text=="40.0k" and r.rows[1].cells[3].text=="400")
assert(r.rows[1].bar.w==282 and r.rows[1].bar.w<r.rows[1].cells[1].x and math.abs(r.rows[2].bar.w-282*39/40)<.001 and r.rows[1].chosen.shown and not r.rows[2].chosen.shown)
assert(r.rows[2].me.shown and not r.rows[1].me.shown and r.rows[2].tip:find("我  ·  Test2",1,true) and r.rows[2].tip:find("39000"))
assert(d.name.text=="Test1" and d.figure.text=="400" and d.unit.text=="秒伤  ·  总量 40.0k" and d.sub.text=="第 1 名  ·  全队占比 4.9%")
assert(d.rows[1].name.text=="近战攻击" and d.rows[1].share.text=="60.0%" and d.rows[1].total.text=="24.0k")
assert(math.abs(d.rows[1].bar.w-196*.6)<.001 and d.rows[1].icon.tex.iconID==132223 and d.rows[2].share.text=="40.0%" and not d.rows[3].shown)
assert(d.rows[2].tip:find("#123",1,true) and d.rows[2].tip:find("16000"))
-- The same member elsewhere: the page you are on is marked, the others are one click away.
assert(d.cells.DamageDone.heading.text=="秒伤" and d.cells.DamageDone.caption.text=="400" and not d.cells.DamageDone.enabled)
assert(d.cells.HealingDone.heading.text=="秒疗" and d.cells.HealingDone.enabled and d.cells.DamageTaken.caption.text=="40.0k")
assert(d.cells.Deaths.caption.text=="1" and d.death.shown and d.death.caption.text=="01:02 阵亡  ·  Starfall")
assert(ui.status.text=="客户端战后统计  ·  21:42 更新  ·  40 人数据完整" and ui.hint.text==F.copy.reportHint)
assert(ui.hint.text:find(F.store and "战斗日志" or "桌面端") and (not F.store or not ui.hint.text:find("桌面")))
tab("HealingDone")
assert(r.per.text=="秒疗" and head.variants.HealingDone.shown and not head.variants.DamageTaken.shown and d.cells.HealingDone.caption.color[1]~=d.cells.DamageDone.caption.color[1])
variant("HealingDone",2)
assert(ui.variant.HealingDone=="Absorbs" and r.per.text=="" and r.rows[1].cells[3].text=="" and d.unit.text=="吸收")
tab("DamageDone")
for i=1,7 do wheel(r,-1) end
assert(ui.offset==21 and r.rows[1].index==22 and r.rows[16].index==37 and not r.rows[1].chosen.shown)
click(r.rows[16])
assert(ui.selected==37 and d.name.text=="Test37" and r.rows[16].rank.text=="37" and r.rows[16].chosen.shown)
assert(d.sub.text:find("第 37 名") and d.figure.text=="40" and not d.death.shown and d.cells.Deaths.caption.text=="—" and not d.cells.Deaths.enabled)
for i=1,3 do wheel(r,-1) end
assert(ui.offset==23 and r.rows[17].index==40 and r.rows[14].chosen.shown)
wheel(r,1);wheel(r,1)
assert(ui.offset==17)
-- A late update that changes nothing keeps the member, not the position.
F.refresh(true)
assert(ui.selected==37 and d.name.text=="Test37")
click(ui.config);click(ui.settings.switches.hideNames);click(ui.config)
assert(d.name.text=="成员 37" and not d.name.text:find("Test"))
for _,b in ipairs(r.rows) do assert(not b.name.text:find("Test") and not b.tip:find("Test") and not b.me.shown) end
for i=1,10 do wheel(r,1) end
assert(ui.offset==0 and r.rows[2].name.text=="我" and r.rows[1].name.text=="成员 1")
tab("Overview")
local o=F.sections.Overview.frame
assert(o.headline.text=="01:02 首条阵亡记录 · 成员 1 · Starfall" and o.more.shown)
assert(o.damage.head.caption.text=="伤害" and o.damage.head.figure.text=="团队秒伤  8200" and o.damage.rows[15].shown)
assert(o.damage.rows[1].cells[1].text=="40.0k" and o.damage.rows[1].cells[2].text=="400" and o.damage.rows[2].name.text=="我")
assert(o.healing.head.figure.text=="团队秒疗  8200" and o.healing.rows[7].shown and not o.healing.rows[8])
assert(o.avoid.head.caption.text=="可规避" and o.avoid.head.figure.text=="820.0k" and o.avoid.head.tip:find("可规避"))
assert(o.interrupts.head.figure.text=="成功 820000 次" and o.interrupts.rows[1].cells[1].text=="40000" and o.interrupts.rows[3].shown)
assert(o.dispels.head.figure.text=="成功 820000 次" and o.remaining.text=="共 40 人，滚动查看其余成员")
assert(o.checks.head.shown and o.checks.rows[1].shown and o.checks.rows[1].name.text=="恶毒" and not o.checks.rows[2].shown)
assert(o.checks.rows[1].tip:find("驱散") and o.checks.rows[1].count.text=="820000")
assert(o.deaths.head.caption.text=="阵亡" and o.deaths.head.figure.text=="3" and o.deaths.rows[1].time.text=="01:02")
assert(o.deaths.rows[1].cause.text=="Starfall" and o.deaths.rows[3].shown and not o.deaths.rows[4].shown)
assert(o.deaths.head.y>=o.checks.rows[1].y+o.checks.rows[1].h and o.deaths.rows[3].y+o.deaths.rows[3].h<=373)
wheel(o,-1)
assert(ui.overviewOffset==3 and o.damage.rows[1].rank.text=="4")
for i=1,12 do wheel(o,-1) end
assert(ui.overviewOffset==25 and o.damage.rows[15].rank.text=="40")
-- Every heading and row leads to the page that explains it.
click(o.healing.rows[3])
assert(F.tab=="HealingDone" and not ui.variant.HealingDone and ui.selected==3 and d.name.text=="成员 3")
tab("Overview");click(o.avoid.head)
assert(F.tab=="DamageTaken" and ui.variant.DamageTaken=="AvoidableDamageTaken" and head.variants.DamageTaken.items[2].bg.shown)
tab("Overview");click(o.checks.rows[1])
local a=F.sections.Actions.frame
assert(F.tab=="Actions" and a.shown and a.Dispels.card.shown and a.Dispels.card.name.text=="恶毒" and not a.Interrupts.card.shown)
assert(a.Interrupts.title.text=="打断  ·  成功 820000 次  ·  40 人出手" and a.Dispels.card.number.text=="820000")
assert(a.Dispels.rows[1].y>=a.Dispels.card.y+a.Dispels.card.h and a.Interrupts.rows[1].y<a.Dispels.rows[1].y)
tab("Overview");click(o.deaths.rows[2])
local dd=F.sections.Deaths.frame
assert(F.tab=="Deaths" and ui.selected==2 and dd.rows[2].chosen.shown and dd.detail.name.text=="我")
assert(head.tabs.Deaths.count.text=="3" and head.tabs.Deaths.w>head.tabs.Deaths.base)
click(ui.config);click(ui.settings.switches.hideNames);click(ui.config)
assert(dd.detail.name.text=="Test2" and dd.line.title.text=="已确认阵亡  3    00:00 – 01:40")

-- CASE Death records show the last five seconds, the timeline and an answer for the next pull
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
local d,line=v.detail,v.line
assert(F.current.result=="wipe" and ui.report.badge.caption.text=="未击杀" and ui.report.tabs.Deaths.count.text=="4")
assert(line.title.text=="已确认阵亡  4    00:00 – 03:20" and line.to.text=="03:20" and line.from.text=="00:00")
assert(line.cluster.text=="01:40   3 人在 8 秒内阵亡" and line.band.shown)
-- Marks sit where the deaths happened. The selected one stands taller.
local marks={}
for i,mark in ipairs(line.marks) do if mark.shown then marks[#marks+1]=mark end end
assert(#marks==4 and marks[1].x<marks[2].x and marks[3].x<marks[4].x and marks[1].h>marks[2].h)
assert(math.abs(marks[1].x-(12+772*100/200-1))<.01 and math.abs(marks[4].x-(12+772*190/200-1))<.01)
assert(line.band.x<=marks[1].x and line.band.x+line.band.w>=marks[3].x+marks[3].w and line.band.x+line.band.w<marks[4].x)
assert(v.rows[1].time.text=="01:40" and v.rows[1].cause.text=="Starfall" and v.rows[1].over.text=="40" and v.rows[1].chosen.shown)
assert(v.rows[4].time.text=="03:10" and v.rows[4].cause.text=="Other" and not v.rows[5].shown and not v.thumb.bar.shown)
assert(d.name.text=="Test1" and d.sub.text:find("01:40 阵亡") and #d.rows==5)
-- Twelve records in the recap; only those inside five seconds are listed.
assert(d.total==8 and d.rows[1].when.text=="0.0s" and d.rows[1].fatal.shown and d.rows[1].hp.text=="80  20%" and d.rows[1].amount.text=="-90")
assert(d.rows[2].when.text=="-0.8s" and d.rows[2].amount.text=="+50" and not d.rows[2].fatal.shown and d.thumb.bar.shown)
assert(d.rows[3].when.text=="-0.9s" and d.rows[3].amount.text=="-40" and d.rows[3].hp.text=="504  100%")
assert(d.note.text=="只列出倒地前 5 秒，另有 4 条更早的记录。" and d.rows[1].tip:find("过杀 40") and d.rows[1].tip:find("#1294728",1,true)
    and d.rows[1].tip:find("来自 Eclipse") and d.rows[1].tip:find("受击前生命 80  20%%"))
wheel(d,-1)
assert(ui.offsetR==2 and d.rows[1].when.text=="-0.9s" and d.rows[5].when.text=="-4.5s" and d.rows[5].amount.text=="-80")
wheel(d,-1)
assert(ui.offsetR==3 and d.rows[5].when.text=="-4.7s" and d.rows[5].name.text=="近战攻击 · Night Elf Ghoul" and d.rows[5].amount.text=="-130")
wheel(d,1);wheel(d,1)
assert(ui.offsetR==0 and d.heading.text=="如何提升" and d.advice.text~="" and d.heading.y>=d.note.y+d.note.h and d.advice.y>=d.heading.y+d.heading.h)
assert(d.advice.y+d.advice.h<=d.h and d.note.y>=d.rows[5].y+d.rows[5].h)
click(v.rows[4])
assert(ui.selected==4 and d.name.text=="Test4" and d.total==1 and not d.rows[2].shown and not d.thumb.bar.shown)
assert(marks[4].h>marks[1].h and d.note.text:find("向前回看") and v.rows[4].tip:find("03:10") and d.rows[1].name.text=="Other" and d.rows[1].hp.text=="" and d.rows[1].fatal.shown)
-- From the member's own line, the death link returns here.
tab("DamageDone")
local r=F.sections.Ranking.frame
click(r.rows[1])
assert(r.detail.death.shown and r.detail.death.caption.text:find("01:40"))
click(r.detail.death)
assert(F.tab=="Deaths" and ui.selected==1 and d.name.text=="Test1" and d.total==8)
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(ui.status.text:find("战斗期间暂停刷新") and v.rows[1].enabled and d.rows[1].shown)
click(v.rows[2])
assert(d.name.text=="Test2" and d.rows[1].shown)
Combat=false;fire("PLAYER_REGEN_ENABLED")

-- CASE Interrupt and dispel columns unfold one member's spells and scroll on their own
setup()
session(3,"月蚀女祭司",100,30)
F.results[3]={encounter=3341,result="kill",size=30}
F.refresh(true);F.open("Interrupts")
local ui=F.ui
local a=F.sections.Actions.frame
local left,right=a.Interrupts,a.Dispels
assert(F.tab=="Actions" and a.shown and ui.report.tabs.Actions.bg.shown and ui.report.tabs.Actions.caption.text=="打断与驱散")
assert(left.title.text:find("30 人出手") and right.title.text:find("驱散") and left.x<right.x)
local calls=ApiCalls
local visible=left.visible
assert(left.total==30 and visible<=17 and left.rows[visible].shown and (visible==17 or not left.rows[visible+1].shown))
assert(left.rows[1].name.text=="Test1" and left.rows[1].cells[1].text=="30000" and left.rows[1].fold.shown and not left.rows[1].spell)
assert(left.rows[1].bar.w==left.rows[1].cells[1].x-6 and left.rows[2].me.shown and left.thumb.bar.shown)
click(left.rows[1])
assert(ApiCalls==calls+1 and left.total==32 and left.rows[2].spell and left.rows[3].spell and not left.rows[4].spell)
assert(left.rows[2].name.text=="星辰坠落" and left.rows[2].cells[1].text=="18000" and left.rows[2].tip:find("#1294728",1,true))
assert(left.rows[3].name.text=="Spell 123" and left.rows[3].cells[1].text=="12000" and not left.rows[2].fold.shown and left.rows[2].rank.text=="")
assert(left.rows[4].name.text=="Test2" and left.rows[4].rank.text=="2" and right.total==30 and not right.rows[2].spell)
-- A spell line is not a button to fold; the member line is.
click(left.rows[2])
assert(left.total==32)
F.draw();F.draw()
assert(ApiCalls==calls+1)
-- A refresh replaces every row table. The open member stays open, in its own column only.
local before=left.rows[1].row
F.refresh(true)
assert(left.rows[1].row~=before and left.total==32 and left.rows[2].spell and left.rows[2].name.text=="星辰坠落")
assert(not left.rows[4].spell and right.total==30 and not right.rows[2].spell)
wheel(left.zone,-1)
assert(ui.actionOffset.Interrupts==3 and left.rows[1].name.text=="Test2" and ui.actionOffset.Dispels==0)
wheel(right.rows[1],-1)
assert(ui.actionOffset.Dispels==3 and right.rows[1].name.text=="Test4" and ui.actionOffset.Interrupts==3)
for i=1,20 do wheel(left.rows[1],-1) end
assert(ui.actionOffset.Interrupts==32-visible and left.rows[visible].name.text=="Test30")
for i=1,20 do wheel(left.zone,1) end
click(left.rows[1])
assert(left.total==30 and left.rows[2].name.text=="Test2" and ui.actionOffset.Interrupts==0)
tab("DamageDone");tab("Actions")
assert(left.total==30 and ui.actionOffset.Dispels==0 and right.rows[1].name.text=="Test1")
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

-- CASE Partial or absent data never becomes a fabricated figure, bar, timestamp or member name
setup()
session(1,"Unknown",100,5)
Data[1][0].combatSources[4].totalAmount=SECRET
Data[1][9].combatSources[1].deathTimeSeconds=SECRET
Data[1][9].combatSources[2].deathRecapID=nil
Data[1][9].combatSources[3].deathTimeSeconds=nil
BrokenMetric=2
F.refresh(true);F.open("DamageDone")
local u=F.ui
local r=F.sections.Ranking.frame
assert(F.current.stats.DamageDone.partial and r.rows[4].shown and not r.rows[5].shown)
assert(r.rows[1].cells[1].text=="—" and r.rows[1].cells[2].text=="5000" and r.detail.sub.text=="第 1 名")
assert(u.status.text:find("可见小计") and u.status.text:find("暂不计算团队占比") and r.rows[1].bar.shown)
assert(u.report.badge.caption.text=="分段" and u.report.face.tex.iconID==F.icon and not u.report.sub.text:find("人"))
tab("HealingDone")
assert(not r.rows[1].shown and r.empty.text:find("未提供") and r.detail.name.text=="如何查看" and r.detail.figure.text=="")
assert(not r.detail.cells.DamageDone.shown and not r.detail.death.shown and not r.detail.rows[1].shown and u.status.text:find("未提供"))
tab("Deaths")
local v=F.sections.Deaths.frame
local stats=F.current.stats.Deaths
assert(stats.partial and v.line.title.text:find("已确认阵亡  "..stats.total) and u.status.text:find("阵亡记录不完整"))
for i,row in ipairs(stats.rows) do
    local b=v.rows[i]
    assert(b.shown and b.time.text==(row.time and F.time(row.time) or "—"))
    if row.unconfirmed then assert(b.cause.text=="待核实" and b.tip:find("不参与集中减员")) end
end
local marks=0
for _,mark in ipairs(v.line.marks) do if mark.shown then marks=marks+1 end end
local timed=0
for _,row in ipairs(stats.rows) do if row.time then timed=timed+1 end end
assert(marks==timed and marks<#stats.rows and v.line.cluster.text=="" and not v.line.band.shown)
tab("Overview")
local o=F.sections.Overview.frame
assert(o.damage.head.caption.text=="伤害  部分数据" and o.damage.head.figure.text=="—" and o.damage.rows[4].shown)
assert(o.healing.head.figure.text=="—" and not o.healing.rows[1].shown and o.healing.head.note.text:find("未提供"))
assert(o.deaths.head.caption.text:find("部分数据") and o.deaths.head.figure.text:find("待核"))
F.current=nil;F.draw()
local first=F.sections.Start.frame
assert(first.shown and not o.shown and not u.report.badge.shown and u.report.face.tex.iconID==F.icon)
assert(u.report.name.text=="等待战斗" and not u.report.tabs.Overview.shown and not u.report.variants.HealingDone.shown)

-- CASE Desktop link stays selectable over any page and works through slash commands
function IsMacClient() return true end
setup()
local u,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("home")
assert(u.menu=="picker" and u.picker.empty.shown)
click(u.picker.catcher)
local first=F.sections.Start.frame
click(first.guide)
assert(u.view=="guide" and u.journal.shown)
click(u.config)
assert(u.menu=="settings" and u.settings.more.caption.text=="桌面端  ·  GitHub" and u.settings.more.tip:find("下载桌面端"))
click(u.settings.more)
local box=u.desktop
local link=box.link
local url="https://github.com/NickyLi37/ForeverLens-WoW/releases"
assert(u.menu=="desktop" and box.catcher.shown and u.view=="guide" and u.journal.shown and not u.settings.catcher.shown)
assert(link.text==url and link.selected==url and link.focused)
-- The game's macOS client copies with Command, and the hint says so.
local keys=0
for _,region in ipairs(UIObjects) do
    local text=region.text or ""
    assert(not text:find("Ctrl+C",1,true))
    if text:find("Cmd+C",1,true) then keys=keys+1; assert(region.parent==box) end
end
assert(keys==1)
link.text="accidental edit";link.scripts.OnTextChanged(link,true)
assert(link.text==url)
link.scripts.OnEscapePressed(link);assert(not link.focused)
click(box.select);assert(link.focused and link.selected==url)
click(box.catcher);assert(not u.menu and not link.focused and u.view=="guide")
cmd("guide 3349")
assert(u.journal.scene.iconID==F.zones["2981"].texture and u.journal.rows[3].face.tex.iconID==F.art.."RaidFaces")
cmd("desktop");cmd("desktop");click(box.catcher)
assert(u.view=="guide" and u.book.boss.encounter==3349 and not u.menu)
click(u.nav.report);assert(u.report.shown)
cmd("桌面端");assert(u.menu=="desktop" and link.focused and u.view=="report")
click(u.close)
assert(not u.root.shown and not u.menu and not link.focused)
cmd("desktop")
assert(u.root.shown and u.menu=="desktop" and u.view=="report" and link.focused)
-- In a fight the note opens without taking the keyboard. A deliberate click still selects the link.
click(box.catcher)
Combat=true;fire("PLAYER_REGEN_DISABLED")
cmd("desktop")
assert(u.menu=="desktop" and not link.focused and link.text==url)
click(box.select);assert(link.focused and link.selected==url)
Combat=false;fire("PLAYER_REGEN_ENABLED")
-- The link is typed in the theme's text colour, so the light theme can show it.
local ink=link.color[1]
F.db.light=true;F.draw()
assert(link.color[1]<.3 and ink>.9)
F.db.light=false;F.draw()
assert(link.color[1]==ink)

-- CASE Store log guide is local, read-only and reachable by either command
assert(F.store)
setup()
local u,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("settings")
local more=u.settings.more
assert(more.caption.text=="本地日志" and more.tip:find("日志文件") and not more.tip:find("桌面"))
click(more)
local guide=u.desktop
assert(u.menu=="desktop" and guide.catcher.shown and not guide.link and not guide.focusLink and not guide.select)
assert(guide.path.text:find("Logs/WoWCombatLog*.txt",1,true) and guide.state.text==F.logLabel())
local privacy,manual=false,false
for _,region in ipairs(UIObjects) do
    local text=region.text or ""
    privacy=privacy or (text:find("角色名") and region.parent==guide)
    manual=manual or (text:find("/combatlog 开始") and region.parent==guide)
end
assert(privacy and manual)
click(guide.catcher)
assert(not u.menu and F.sections.Start.frame.shown and u.status.text:find("/fl status"))
assert(F.sections.Start.frame.logging.text:find("本地日志") and not F.sections.Start.frame.logging.text:find("桌面"))
cmd("desktop"); assert(u.menu=="desktop")
click(guide.catcher)
cmd("logs"); assert(u.menu=="desktop")
cmd("logs");click(guide.catcher);assert(not u.menu and u.view=="report")
Combat=true;fire("PLAYER_REGEN_DISABLED")
local count,reads=#UIObjects,ApiCalls
cmd("logs");assert(u.menu=="desktop" and guide.state.text==F.logLabel())
cmd("theme");click(u.close)
assert(not u.root.shown and not Logging and #LogWrites==0 and ApiCalls==reads and #UIObjects==count)
Combat=false;fire("PLAYER_REGEN_ENABLED")
cmd("help")
assert(Chats[#Chats]:find("/fl logs") and not Chats[#Chats]:find("desktop") and not Chats[#Chats]:find("桌面"))

-- CASE English store build has no download link, copy field or promotional UI
assert(F.store)
setup()
local u,cmd=F.ui,SlashCmdList.FOREVERLENS
cmd("desktop")
assert(u.menu=="desktop" and not u.desktop.link and not u.desktop.select)
cmd("settings")
assert(u.settings.more.caption.text=="Log files")
F.showDemo()
for _,key in ipairs(F.tabs) do tab(key) end
click(u.nav.loot);click(u.nav.guide)
cmd("guide 3341")
cmd("home");cmd("logs")
local manual,stop,files,names=false,false,false,false
for _,region in ipairs(UIObjects) do
    local value=(region.text or "") .. " " .. (region.tip or "")
    assert(not value:lower():find("github") and not value:lower():find("download"))
    assert(not value:find("https://",1,true) and not value:lower():find("desktop"))
    manual=manual or value:find("/combatlog to start",1,true)
    stop=stop or value:find("/combatlog again to stop",1,true)
    files=files or value:find("Logs/WoWCombatLog*.txt",1,true)
    names=names or value:find("character names",1,true)
end
assert(manual and stop and files and names)
assert(u.menu=="desktop" and #LogWrites==0)
for _,line in ipairs(Chats) do assert(not line:lower():find("desktop") and not line:lower():find("github")) end

-- CASE Header controls keep their places at every fight count and nothing outside the bench is masked
session(1,"首领",90,15)
setup()
F.openGuide("",true)
F.open("home")
F.open("raids")
F.open("settings")
F.open("desktop")
F.open()
local u=F.ui
local head=u.report
click(head.all);click(u.picker.catcher)
click(u.nav.loot);click(u.nav.guide);click(u.nav.report)
for _,key in ipairs(F.tabs) do tab(key) end
-- Squares, lines and cropped icons only. The one place that builds a mask is /fl lab.
for _,obj in ipairs(UIObjects) do assert(obj.kind~="mask" and not obj.mask) end
assert(u.close.x+u.close.w==u.root.w-8 and u.config.x+u.config.w+4==u.close.x)
assert(u.logButton.x+u.logButton.w+8==u.config.x and u.logDot.w==6 and u.logDot.h==6)
assert(u.title.text=="无限战纪" and u.title.x+u.title.w<=u.nav.report.x)
assert(u.nav.report.x+u.nav.report.w==u.nav.loot.x and u.nav.loot.x+u.nav.loot.w==u.nav.guide.x)
assert(u.nav.report.line.shown and not u.nav.loot.line.shown and u.lock.x>=u.nav.guide.x+u.nav.guide.w)
assert(u.lock.x+u.lock.w<=u.logButton.x)
local x
for _,key in ipairs(F.tabs) do
    local b=head.tabs[key]
    assert(b.x==math.floor(b.x) and b.w==math.floor(b.w) and (not x or x+2==b.x) and b.y==49 and b.h==20)
    x=b.x+b.w
end
assert(head.tabs.Overview.x==12 and x<head.variants.HealingDone.x and x<head.variants.DamageTaken.x)
assert(head.variants.DamageTaken.x+head.variants.DamageTaken.width==u.root.w-12)
-- One fight: nothing to page through, so the pager leaves and refresh moves beside the list.
assert(not head.newer.shown and not head.older.shown and not head.count.shown and head.reload.shown)
assert(head.all.x+head.all.w==u.root.w-12 and head.reload.x+head.reload.w+8==head.all.x)
local room=head.sub.w
session(2,"首领",90,15)
F.refresh(true)
assert(head.newer.shown and head.older.shown and head.count.text=="场次 2 / 2" and head.sub.w<room)
assert(head.reload.x+head.reload.w<head.older.x and head.older.x+head.older.w<=head.count.x)
assert(head.count.x+head.count.w<=head.newer.x and head.newer.x+head.newer.w+8==head.all.x)
assert(head.name.x+head.name.w<head.badge.x and head.badge.x+head.badge.w<=head.reload.x)
assert(not head.newer.enabled and head.older.enabled)
click(head.older)
assert(head.count.text=="场次 1 / 2" and head.newer.enabled and not head.older.enabled and F.current.id==1)
F.showDemo()
assert(not head.newer.shown and not head.older.shown and not head.all.shown and not head.reload.shown and head.leave.shown)
assert(head.leave.x+head.leave.w==u.root.w-12 and head.sub.w>room and u.lock.text=="演示数据")
click(head.leave)
assert(head.newer.shown and head.older.shown and head.all.shown and not head.leave.shown and F.current.id==1 and u.lock.text=="")

-- CASE Consistent duration, reported totals and unreadable middle rows
setup()
session(52,"首领",90,5)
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
assert(s.stats.AvoidableDamageTaken.partial and not F.impact(s,"AvoidableDamageTaken",s.stats.AvoidableDamageTaken.rows[1]))
assert(not s.stats.HealingDone.partial and s.stats.HealingDone.total==15000)
F.open("DamageDone")
local ui=F.ui
local r=F.sections.Ranking.frame
assert(r.rows[1].cells[1].text=="—" and r.rows[4].shown and not r.rows[5].shown and r.rows[1].cells[3].text=="55.6")
assert(ui.status.text=="伤害  ·  可见小计 11.0k  ·  客户端合计 15.0k  ·  暂不计算团队占比")
assert(r.detail.sub.text=="第 1 名" and not r.detail.cells.DamageDone.enabled and r.detail.cells.HealingDone.enabled)
variant("DamageTaken",1)
tab("DamageTaken");variant("DamageTaken",2)
assert(r.rows[1].cells[1].text=="—" and ui.status.text:find("客户端合计 5000") and not r.rows[1].tip:find("全队"))
tab("Overview")
local o=F.sections.Overview.frame
assert(o.damage.head.caption.text=="伤害  部分数据" and o.damage.head.figure.text=="—" and o.damage.rows[4].shown)
assert(o.healing.head.caption.text=="治疗" and o.healing.head.figure.text=="团队秒疗  166.7")
assert(o.avoid.head.caption.text=="可规避  部分数据" and o.avoid.head.figure.text=="—")
assert(ui.status.text:find("部分统计不完整") and not ui.status.text:find("人数据完整"))

-- CASE Sparse source and spell lists keep visible results after a hole
session(53,"首领",100,6)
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
assert(d.rows[1].name.text=="Spell 6" and d.rows[5].shown and not d.rows[6].shown and d.total==5)
assert(d.note.text:find("1700 / 6000") and d.rows[1].share.text=="10.0%" and d.rows[1].total.text=="600")
assert(d.rows[5].name.text=="Spell 1" and d.rows[5].share.text=="1.7%" and math.abs(d.rows[1].bar.w-19.6)<.001)

-- CASE English no mixed units for rates, late fallback duration or conflicting spells
setup()
session(12,"Unknown",90,5)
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
assert(r.rows[1].name.text=="Test2" and r.rows[1].cells[3].text=="90" and r.rows[1].cells[2].text=="4000" and r.per.text=="DPS")
assert(r.rows[1].cells[1].text=="26.7%" and r.rows[1].bar.shown and r.rows[3].bar.shown)
-- Two members have no rate at all. They are listed last, with no bar and no invented figure.
assert(r.rows[4].name.text=="Test1" and r.rows[4].cells[3].text=="—" and not r.rows[4].bar.shown and r.rows[4].cells[2].text=="5000")
assert(r.rows[5].name.text=="Test3" and r.rows[5].cells[3].text=="—" and not r.rows[5].bar.shown)
assert(d.name.text=="Test2" and d.figure.text=="90" and d.unit.text=="DPS  ·  Total 4000")
assert(d.rows[1].share.text=="" and not d.rows[1].bar.shown and not d.rows[1].track.shown and d.rows[1].total.text=="8000")
assert(d.note.text:find("Spell totals exceed") and d.cells.HealingDone.heading.text=="HPS")
tab("Overview")
local o=F.sections.Overview.frame
assert(o.damage.head.figure.text=="15.0k" and o.damage.head.caption.text=="Damage" and o.damage.rows[4].cells[2].text=="—")
assert(o.healing.head.figure.text=="15.0k" and ui.report.sub.text=="ForeverLens  ·  —")
tab("DamageDone")
for _,row in ipairs(rows) do row.amountPerSecond=nil end
F.refresh(true)
assert(r.rows[1].name.text=="Test1" and r.rows[1].cells[2].text=="5000" and r.rows[1].cells[3].text=="" and r.per.text=="")
assert(d.name.text=="Test1" and d.figure.text=="5000" and d.unit.text=="Damage" and r.rows[1].bar.w==282)
assert(d.cells.DamageDone.heading.text=="Damage" and d.cells.DamageDone.caption.text=="5000")
Data[12][2].durationSeconds=100
F.refresh(true)
assert(F.current.duration==100 and F.current.stats.DamageDone.rows[1].rate==50)
assert(r.per.text=="DPS" and r.rows[1].cells[3].text=="50" and d.figure.text=="50" and d.unit.text=="DPS  ·  Total 5000")
tab("Overview")
assert(o.damage.head.figure.text=="Team DPS  150" and o.healing.head.figure.text=="Team HPS  150")
assert(ui.report.sub.text=="ForeverLens  ·  01:40")

-- CASE Unconfirmed death rows never inflate confirmed totals
setup()
session(14,"Boss",100,10)
Data[14][9].combatSources[2].classFilename="HUNTER"
Recaps[2][1].currentHP,Recaps[2][1].overkill=250,-1
F.refresh(true);F.open("Deaths")
local ui=F.ui
local data=F.current.stats.Deaths
assert(data.partial and data.pending==1 and #data.rows==3 and data.total==2)
local v=F.sections.Deaths.frame
assert(ui.status.text=="已确认 2  ·  待核 1  ·  阵亡记录不完整" and v.line.title.text:find("已确认阵亡  2  ·  1 待核",1,true))
assert(v.rows[2].cause.text=="待核实" and v.rows[1].cause.text=="Starfall" and v.rows[3].shown)
click(v.rows[2])
assert(v.detail.sub.text:find("待核实") and v.detail.advice.text:find("假死") and v.detail.name.text=="Test2")
local gold,red=0,0
for i,mark in ipairs(v.line.marks) do
    if mark.shown and i~=ui.selected then
        if F.current.stats.Deaths.rows[i].unconfirmed then gold=gold+1 else red=red+1 end
    end
end
assert(gold==0 and red==2 and ui.report.tabs.Deaths.count.text=="3")
tab("Overview")
local o=F.sections.Overview.frame
assert(o.deaths.head.caption.text=="阵亡  部分数据" and o.deaths.head.figure.text=="3  ·  1 待核")
assert(o.deaths.rows[2].cause.text=="待核实" and o.deaths.rows[2].name.text=="Test2")
tab("DamageDone")
local d=F.sections.Ranking.frame.detail
click(F.sections.Ranking.frame.rows[2])
-- The count of deaths is unknown while a record is unconfirmed. The link to the record remains.
assert(d.name.text=="Test2" and d.cells.Deaths.caption.text=="—" and not d.cells.Deaths.enabled and d.death.shown)

-- CASE Resuming a paused log requires a deliberate action outside combat
Zone,InstanceID,Advanced="raid",2981,"0"
setup()
F.open()
local ui=F.ui
assert(Logging and F.ownLog and #LogWrites==1)
assert(ui.log.text=="基础日志中" and ui.logButton.tip:find("高级战斗日志"))
local first=F.sections.Start.frame
assert(first.logging.text:find("基础日志") and first.state.text=="基础日志中")
Logging=false
advance(2);SlashCmdList.FOREVERLENS("status")
assert(F.suppressed and not Logging and #LogWrites==1)
assert(first.logging.text:find("已暂停") and ui.logButton.tip:find("可恢复"))
click(ui.logButton)
local box=ui.settings
assert(ui.menu=="settings" and box.resume.shown and box.state.text=="" and box.switches.auto.on)
assert(box.log.caption.x+box.log.caption.w<=box.resume.x)
Combat=true; fire("PLAYER_REGEN_DISABLED")
assert(not box.resume.shown and box.state.text~="" and ui.menu=="settings")
box.resume.scripts.OnClick(box.resume)
assert(not Logging and #LogWrites==1)
Combat=false; fire("PLAYER_REGEN_ENABLED");advance(2)
assert(box.resume.shown and not Logging and #LogWrites==1)
Advanced="1"
click(box.resume)
assert(Logging and F.ownLog and not F.suppressed and #LogWrites==2)
assert(not box.resume.shown and ui.log.text=="高级日志中" and box.state.text=="高级日志中")
Zone="none";fire("ZONE_CHANGED_NEW_AREA")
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
assert(field.x+field.w==ui.root.w-12 and j.zones.x+j.zones.w+8==field.x)
box:SetText(" PriesTESS   of the Eclipse ")
assert(not field.prompt.shown and field.clear.shown and #book.matches==1 and j.rows[1].boss.encounter==3341 and not j.rows[2].shown)
-- Typed text takes the theme's text colour, and the field stops where its clear button starts.
assert(box.color[1]>.9 and box.x+box.w<=field.clear.x)
F.db.light=true;F.draw()
assert(box.color[1]<.3)
F.db.light=false;F.draw()
assert(j.rows[1].tip:find(F.encounters[3341].zone.name,1,true) and j.rows[1].tip:find("#3341",1,true))
click(j.rows[1])
box:SetText("3349")
assert(j.rows[1].boss.encounter==3349 and book.boss.encounter==3341 and not j.rows[1].chosen.shown)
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
assert(book.total==#depths.guide and book.total>15 and j.thumb.bar.shown and j.rows[15].shown)
for _,b in ipairs(j.rows) do assert(b.boss.zone==depths and b.tip:find("黑石深渊")) end
wheel(j.list,-1)
assert(book.offset==3)
local boss=j.rows[1].boss
click(j.rows[1])
assert(book.boss==boss and book.zone==depths and book.offset==3 and j.rows[1].chosen.shown and j.name.text==depths.name)
wheel(j.rows[4],-1);wheel(j.rows[4],-1);wheel(j.rows[4],-1)
assert(book.offset==book.total-15 and j.rows[15].boss==depths.guide[#depths.guide])
box:SetText("%[")
assert(j.none.shown and not j.rows[1].shown and not j.thumb.bar.shown and book.boss==boss)
click(field.clear)
assert(box.focused and field.prompt.shown and not j.none.shown and j.rows[1].boss==depths.guide[1] and book.query=="")
box:SetText("寒嚎")
assert(book.total>=1 and j.rows[1].boss.zone~=depths)
box.scripts.OnEscapePressed(box)
assert(not box.focused and box.text=="" and j.rows[1].boss==depths.guide[1])
box:SetText("#")
assert(j.rows[1].boss==depths.guide[1] and not j.none.shown)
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

-- CASE Fight list in combat, a window that fits any screen and the scale controls
setup()
for id=1,14 do session(id,id%2==0 and "巴纳扎尔" or "荒野之王",90,12) end
F.refresh(true)
F.open("home")
local ui=F.ui
local box,head=ui.picker,ui.report
assert(ui.menu=="picker" and box.rows[1].shown and box.total>11 and box.thumb.bar.shown and head.all.enabled)
local reads=ApiCalls
Combat=true;fire("PLAYER_REGEN_DISABLED")
for _,b in ipairs(box.rows) do assert(not b.shown or not b.index or not b.enabled) end
assert(not head.reload.enabled and not head.all.enabled and not head.older.enabled and ApiCalls==reads and ui.menu=="picker")
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(1)
local target
for _,b in ipairs(box.rows) do
    if b.shown and b.index==3 then target=b end
end
assert(target and target.enabled and target.title.text=="巴纳扎尔")
click(target)
assert(F.current.id==12 and not ui.menu and ui.view=="report" and head.count.text=="场次 12 / 14")
click(ui.logButton)
local set=ui.settings
assert(ui.menu=="settings" and set.zoom.text=="100%" and set.larger.enabled and set.smaller.enabled)
F.db.x,F.db.y=270,-170
UIParent:SetSize(512,310)
fire("DISPLAY_SIZE_CHANGED")
assert(ui.root.scale*ui.root.w<=490.01 and ui.root.scale*ui.root.h<=288.01)
assert((2*math.abs(ui.root.x)+ui.root.w)*ui.root.scale<=512)
assert((2*math.abs(ui.root.y)+ui.root.h)*ui.root.scale<=310)
assert(not set.larger.enabled and not set.smaller.enabled and set.larger.tip=="已适配当前屏幕" and set.zoom.text=="55%")
UIParent:SetSize(2048,1400)
fire("UI_SCALE_CHANGED")
assert(ui.root.scale==1 and set.larger.enabled and set.larger.tip=="放大" and set.zoom.text=="100%")
assert(ui.root.x==270 and ui.root.y==170)
for i=1,7 do click(set.larger) end
assert(not set.larger.enabled and ui.root.scale==1.35 and set.zoom.text=="135%" and F.db.scale==1.35)
for i=1,13 do click(set.smaller) end
assert(not set.smaller.enabled and math.abs(ui.root.scale-.7)<.0001 and set.zoom.text=="70%")
click(set.reset)
assert(ui.root.scale==1 and set.larger.enabled and set.smaller.enabled and ui.root.x==0 and ui.root.y==0 and not F.db.x)
click(set.theme.items[2])
assert(F.db.light and set.theme.items[2].bg.shown and ui.menu=="settings")
click(set.theme.items[1])
assert(not F.db.light and set.version.text=="版本 "..F.version)
-- A row that only names a control leaves the pointer to it. A row that does what its control does keeps it.
local taking,resting=0,0
for _,obj in ipairs(UIObjects) do
    if obj.parent==set and obj.kind=="Button" and obj.w==332 then
        if obj.mouseEnabled==false then resting=resting+1; assert(not obj.enabled and not obj.scripts.OnClick)
        else taking=taking+1; assert(obj.enabled and obj.scripts.OnClick) end
    end
end
assert(resting==4 and taking==5 and set.log.mouseEnabled==false)
-- A click outside the popover closes it and draws again, so the gear lets go of its accent.
local accent=ui.config.glyph.vertex[1]
click(set.catcher)
assert(not ui.menu and not set.catcher.shown and ui.config.glyph.vertex[1]~=accent)
click(ui.config)
assert(ui.menu=="settings" and ui.config.glyph.vertex[1]==accent)
click(head.all)
assert(ui.menu=="picker" and ui.config.glyph.vertex[1]~=accent)
local caret=head.all.glyph.vertex[1]
click(box.catcher)
assert(not ui.menu and head.all.glyph.vertex[1]~=caret)

-- CASE English member shortcuts preserve identity after ranking changes and across the demo
session(0,"Priestess of the Eclipse",120,20)
session(1,"The Wild King",90,20)
setup();F.open("DamageDone")
local ui=F.ui
local head,r=ui.report,F.sections.Ranking.frame
local d=r.detail
click(head.older);click(r.rows[2])
assert(F.current.id==0 and d.name.text=="Test2" and F.tab=="DamageDone")
assert(d.cells.DamageTaken.enabled and d.cells.Deaths.enabled and d.cells.DamageTaken.caption.text=="19.0k")
assert(d.cells.DamageTaken.tip:find("Test2") and d.cells.DamageTaken.tip:find(F.metric.DamageTaken.label,1,true))
click(d.cells.DamageTaken)
assert(F.tab=="DamageTaken" and d.name.text=="Test2" and ui.selected==2 and not d.cells.DamageTaken.enabled)
assert(not ui.variant.DamageTaken and head.variants.DamageTaken.items[1].bg.shown)
local person=Data[0][7].combatSources[2]
person.totalAmount=1
Details[0][7].A2.combatSpells={{spellID=123,totalAmount=1}}
F.refresh(true)
-- The member fell to the bottom of the table. The selection follows and stays in view.
assert(F.current.id==0 and ui.offset==3 and ui.selected==20 and d.name.text=="Test2" and r.rows[17].chosen.shown)
F.showDemo()
assert(F.demo and not head.all.shown and F.current.demo and F.tab=="Overview")
click(head.leave)
assert(not F.demo and head.all.shown and F.current.id==0 and F.tab=="DamageTaken")
assert(ui.offset==3 and ui.selected==20 and d.name.text=="Test2")
click(d.cells.Deaths)
local v=F.sections.Deaths.frame
assert(F.tab=="Deaths" and ui.selected==2 and v.detail.name.text=="Test2" and v.detail.rows[1].hp.text=="80  20%")
tab("Overview")
click(F.sections.Overview.frame.healing.head)
assert(F.tab=="HealingDone" and ui.selected==1 and not ui.focus)
F.showDemo()
Sessions={};F.refresh(true)
click(head.leave)
assert(not F.current and F.sections.Start.frame.shown and not r.shown and not head.tabs.Overview.shown)
assert(not F.db.focus and not F.db.selected and not F.db.demoReturn)

-- CASE Clear unavailable rows without presenting an ambiguous player shortcut
session(4,"首领",100,10)
setup()
F.open("DamageDone")
local ui=F.ui
local r=F.sections.Ranking.frame
local d=r.detail
local other=Data[4][7].combatSources[6]
other.sourceGUID="A1"
F.refresh(true)
-- Two damage-taken rows carry the first member's identity. Neither is offered as theirs.
assert(d.name.text=="Test1" and not d.cells.DamageTaken.enabled and d.cells.DamageTaken.caption.text=="—")
assert(d.cells.HealingDone.enabled and d.cells.HealingDone.caption.text=="100")
click(r.rows[2]); assert(d.cells.DamageTaken.enabled and d.cells.DamageTaken.caption.text=="9000")
local before=ApiCalls
Combat=true;fire("PLAYER_REGEN_DISABLED")
click(d.cells.DamageTaken)
assert(F.tab=="DamageTaken" and d.name.text=="Test2" and ApiCalls==before)
assert(d.empty.text:find("脱战") and not d.rows[1].shown)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(.5)
assert(d.name.text=="Test2" and d.rows[1].shown and d.empty.text=="")
click(r.rows[3])
Data[4][7].combatSources[3].totalAmount=nil
F.refresh(true)
assert(ui.selected==1 and not ui.focus)

-- CASE Reused rows refresh hover data after scrolling and respect privacy
session(4,"首领",100,20)
setup()
F.open("DamageDone")
local ui=F.ui
local r=F.sections.Ranking.frame
local b=r.rows[1]
b.scripts.OnEnter(b)
assert(GameTooltip:IsOwned(b) and GameTooltip.text:find("Test1") and b.hover.shown)
wheel(r,-1)
assert(ui.offset==3 and GameTooltip.text:find("Test4") and not GameTooltip.text:find("Test1"))
F.db.hideNames=true;F.draw()
assert(not GameTooltip.text:find("Test") and GameTooltip.text:find("成员 4"))
click(ui.config)
assert(not GameTooltip.shown and not b.hover.shown and ui.menu=="settings")
click(ui.config)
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
assert(GameTooltip:IsOwned(line) and GameTooltip.text:find("#123",1,true) and GameTooltip.text:find("8000"))
click(r.rows[2])
assert(GameTooltip.text:find("6400") and r.detail.name.text=="Test5")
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
assert(head.tabs.Overview.bg.shown and not head.tabs.Overview.bg.iconID and head.face.tex.iconID==F.art.."RaidFaces")
assert(head.face.edge.shown and head.face.tex.w==head.face.size-2 and not head.face.tex.mask)
local n=#UIObjects
local b=ui.config
b.scripts.OnEnter(b)
assert(b.hover.shown and GameTooltip:IsOwned(b) and GameTooltip.text=="设置")
b.scripts.OnLeave(b)
assert(not b.hover.shown and not GameTooltip.shown and #UIObjects==n)
click(b)
n=#UIObjects
local switch=ui.settings.switches.hideNames
local x=switch.knob.x
click(switch)
assert(F.db.hideNames and switch.on and switch.knob.x>x)
click(ui.settings.theme.items[2]);click(ui.settings.theme.items[1])
click(ui.settings.glance);click(ui.settings.glance);click(ui.settings.glance)
assert(#UIObjects==n and F.db.glance=="boss" and not F.db.light)
SlashCmdList.FOREVERLENS("lab")
local p=ui.lab
for _,ok in ipairs(p.masks) do assert(ok==false) end
assert(#p.masks==8 and p.maskNote.text=="有 8 个遮罩没能创建。")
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
local p=ui.lab
assert(ui.root.shown and ui.view=="lab" and p.shown and not ui.report and not ui.journal)
assert(not ui.nav.report.line.shown and not ui.nav.loot.line.shown and not ui.nav.guide.line.shown)
local masks=0
for _,obj in ipairs(UIObjects) do
    if obj.kind=="mask" then masks=masks+1; assert(obj.parent==p) end
end
assert(masks==8 and #p.masks==8 and p.maskNote.text:find("0.12",1,true))
for _,ok in ipairs(p.masks) do assert(ok) end
local names={}
for _,row in ipairs(p.rows) do names[row.name.text]=row.state.text end
assert(#p.rows==19 and names["PixelUtil.GetNearestPixelSize"]=="1.2500" and names["Frame:GetEffectiveScale"]=="0.8000")
assert(names["Frame:CreateMaskTexture"]=="有" and names["FontString:GetStringHeight"]=="没有")
assert(names["date"]=="21:42" and names["C_Spell.GetSpellName"]=="有" and names["UnitGroupRolesAssigned"]=="没有")
assert(names["C_DamageMeter.GetCombatSessionSourceFromID"]=="有" and names["C_Item.GetItemInfo"]=="没有")
-- Borders are sized to whole screen pixels when the client says how big one is.
assert(F.kit.px()==1.25 and F.kit.snapped and ui.root.edges[1].h==1.25 and ui.root.edges[3].w==1.25)
assert(p.lineNote.text:find("1.250",1,true) and p.taken.text:find("打完一场首领战"))
assert(ui.status.text:find("仅供验证") and ui.hint.text=="/fl lab" and ApiCalls==calls and #LogWrites==writes)
session(5,"月蚀女祭司",80,10)
F.refresh(true);F.draw()
assert(p.taken.text=="星辰坠落 #1294728   Spell 123 #123" and #LogWrites==writes)
Combat=true;fire("PLAYER_REGEN_DISABLED")
assert(p.taken.text:find("打完一场首领战") and p.shown)
Combat=false;fire("PLAYER_REGEN_ENABLED")
-- However often the bench is drawn, it makes nothing new.
local made=#UIObjects
F.draw();F.draw();F.draw()
assert(#UIObjects==made)
click(p.back)
assert(ui.view=="report" and not p.shown and ui.report.shown and ui.report.face.tex.x==ui.report.face.x+1.25)
cmd("lab");cmd("")
assert(not ui.root.shown)
-- The bench is a detour. Opening the panel again starts on the report.
cmd("")
assert(ui.root.shown and ui.view=="report" and not p.shown)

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
assert(card.name.text=="月蚀女祭司" and card.zone.text==F.encounters[3341].zone.name and card.result.text=="击杀" and card.length.text=="01:00")
assert(card.face.tex.iconID==F.art.."RaidFaces" and card.w==300 and card.h==258 and card.x==464 and card.y==-40)
assert(card.headline.text:find("首条阵亡记录") and card.modes.items[1].bg.shown and card.figure.text=="团队秒伤  3500")
assert(card.rows[1].name.text=="Test1" and card.rows[1].cells[1].text=="20.0k" and card.rows[1].cells[2].text=="333.3")
-- You are ninth. Your line takes the fifth place and keeps its real rank.
assert(card.rows[4].rank.text=="4" and card.rows[5].rank.text=="9" and card.rows[5].me.shown and card.rows[5].name.text=="Test9")
for _,part in ipairs({"打断 210000","驱散 210000","阵亡 3","可规避 210.0k"}) do assert(card.counts.text:find(part,1,true)) end
assert(not card.waiting.shown and card.loot.shown and not card.fade.shown and card.open.x+card.open.w<card.loot.x)
assert(card.loot.x+card.loot.w<=card.w and card.counts.y+card.counts.h<=card.open.y)
click(card.modes.items[2])
assert(ui.glanceMode=="HealingDone" and card.figure.text=="团队秒疗  3500" and card.rows[2].me.shown and card.rows[5].rank.text=="5")
-- Fourteen seconds have not closed it. The fifteenth does, unless the pointer rests on it.
advance(13.5)
assert(card.shown)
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
-- A wipe whose numbers arrive late: the card says so, then counts its fifteen seconds from their arrival.
start("月蚀女祭司");advance(90);finish("月蚀女祭司",0);advance(1.9)
assert(card.shown and card.waiting.shown and not card.rows[1].shown and card.result.text=="未击杀" and card.length.text=="01:30")
assert(card.headline.text=="正在等客户端给出战后统计" and not card.loot.shown and card.fade.shown==card.roomy and not card.modes.shown)
assert(ui.glanceMode=="DamageDone")
session(3,"月蚀女祭司",90,20)
fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,3);advance(7)
assert(card.shown and F.current.id==3 and card.rows[5].shown and not card.waiting.shown and card.modes.shown)
assert(card.headline.text:find("3 人在 8 秒内阵亡") and card.figure.text=="团队秒伤  2333.3")
advance(7.5)
assert(card.shown)
advance(8)
assert(not card.shown)
-- A third pull: a row opens the report on that member, and the card steps aside.
start("月蚀女祭司");advance(45);session(4,"月蚀女祭司",45,20);finish("月蚀女祭司",1);advance(1)
assert(card.shown and F.current.id==4)
click(card.rows[3])
local r=F.sections.Ranking.frame
assert(ui.root.shown and not card.shown and F.tab=="DamageDone" and ui.selected==3 and r.detail.name.text=="Test3")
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

-- CASE The glance card follows its setting and stays away for trash, in combat and over the panel
setup()
local ui=F.ui
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(20)
session(1,"小怪",20,5)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
assert(not ui.glance and #F.history==1 and not ui.root)
F.db.glance="wipe"
start("月蚀女祭司");advance(60);session(2,"月蚀女祭司",60,20);finish("月蚀女祭司",1);advance(8)
assert(not ui.glance and F.history[1].result=="kill" and Chats[#Chats]:find("击杀 01:00"))
start("月蚀女祭司");advance(50);session(3,"月蚀女祭司",50,20);finish("月蚀女祭司",0);advance(1)
local card=ui.glance
assert(card and card.shown and card.result.text=="未击杀" and not card.loot.shown)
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

-- CASE A late named meter segment restores a previously blank wipe without attaching the old pull
local name="索尼娅·暗影之谷"
session(20,name,345,10)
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
assert(F.ui.glance.shown and F.ui.glanceReady)

-- CASE Only a unique new similar segment has an unlinked preview and never receives a kill credit
setup()
start("Eclipse");advance(311);session(7,"Unlabelled fight",310,10);finish("Eclipse",0)
advance(8)
assert(F.ui.glanceReady and F.ui.glance.name.text:find("未关联") and F.ui.glance.rows[1].shown)
assert(F.current.preview.id==7 and not F.current.preview.result and not F.current.preview.encounter)
F.open()
local v=F.sections.Start.frame
assert(v.segment.shown and not v.try.shown and v.note.text:find("05:10") and v.note.text:find("伤害"))
click(v.segment)
assert(F.current.id==7 and F.current.stats.DamageDone.total>0 and not F.current.result and not F.results[7])
assert(F.history[1].result=="wipe" and not F.history[1].id)
start("Eclipse");advance(311);session(8,"A",310,10);session(9,"B",311,10);finish("Eclipse",0)
advance(7)
assert(not F.unlinked.candidate and not v.segment.shown)
assert(v.browse.shown and not v.try.shown)
click(v.browse)
local box=F.ui.picker
assert(F.ui.menu=="picker" and box.mode==1 and box.native)
assert(box.rows[1].title.text=="B" and box.rows[2].title.text=="A" and box.note.text:find("05:11"))
click(box.rows[2])
assert(F.current.id==8 and not F.current.result and F.current.stats.DamageDone.total>0)
F.open("picker")
assert(not box.native and box.rows[1].index==nil)

-- CASE A previous wipes-only filter never hides the latest native segments in an ambiguous glance
setup()
F.open("picker")
F.ui.picker.mode=3
F.ui.root:Hide()
start("Eclipse");advance(345);session(13,"A",345,10);session(14,"B",345,10);finish("Eclipse",0);advance(2.5)
assert(F.pending and not F.ui.glanceReady)
click(F.ui.glance.open)
local box=F.ui.picker
assert(box.mode==1 and box.native and box.rows[1].title.text=="B" and box.rows[2].title.text=="A")
click(box.rows[1]);advance(12)
assert(F.current.id==14 and F.current.stats and not F.current.result and not next(F.results))

-- CASE A member on the unlinked card opens that exact native session, not the previous boss
setup()
start("Eclipse");advance(310);session(51,"Unknown",310,10);finish("Eclipse",0);advance(2.5)
assert(F.ui.glanceReady and F.ui.glance.rows[1].shown)
click(F.ui.glance.rows[1])
assert(F.current.id==51 and F.tab=="DamageDone" and not F.current.result)
assert(F.ui.focus and not F.results[51])
advance(10)
assert(F.current.id==51 and not F.current.result)

-- CASE A late refresh recovers a renamed segment but never crosses into another combat
setup()
start("Eclipse");advance(108);session(1,"Unknown",108,10);finish("Eclipse",0);advance(12)
assert(F.unlinked.candidate.id==1)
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
assert(F.ui.glanceReady and F.ui.glance.name.text:find("未关联") and F.ui.glance.rows[1].shown)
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
assert(F.ui.glance.shown and F.ui.glance.result.text=="未击杀" and F.ui.glance.headline.text:find("8 秒"))
start("月蚀女祭司");advance(90);session(1,"月蚀女祭司",90,20);finish("月蚀女祭司",1);advance(7)
assert(F.current.id==1 and F.current.result=="kill" and F.bossFor(F.current)==F.encounters[3341] and F.ui.glance.loot.shown)
session(2,"Restless Shade",31,5)
F.refresh();F.open("picker")
local box=F.ui.picker
assert(box.rows[1].group.text=="海加尔峰" and box.rows[2].title.text=="月蚀女祭司" and box.rows[3].title.text=="Eclipse" and box.rows[4].fold==1)
click(box.filter.items[3])
assert(box.rows[2].title.text=="Eclipse" and box.rows[2].result.text=="未击杀" and not box.rows[3].shown)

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
-- A boss the catalogue does not list is still a boss fight, with or without a result.
F.resetSessions();Sessions={{sessionID=9,name="(!) Azuregos",durationSeconds=200}}
F.refresh();F.open("picker")
assert(F.ui.picker.rows[1].group.text=="其他首领战" and F.ui.picker.rows[2].title.text=="Azuregos")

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
assert(r.rows[1].name.text=="Test1" and r.rows[3].name.text=="Test3" and r.rows[1].cells[2].text=="5000")
tab("Deaths")
assert(F.sections.Deaths.frame.detail.name.text=="Test1")
-- A fight that was never read shows the numbers without inventing names.
session(1,"Trash",30,3);leave("A2")
F.refresh(true);F.open("DamageDone")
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
local d=v.detail
assert(v.rows[1].cause.text=="近战攻击" and v.rows[1].over.text=="14" and v.rows[1].tip:find("Molten Elemental"))
assert(d.rows[1].name.text=="近战攻击 · Molten Elemental" and d.rows[1].hp.text=="13  3%" and d.rows[1].fatal.shown)
assert(d.rows[2].hp.text=="313  78%" and not d.rows[2].fatal.shown and d.rows[2].tip:find("来自 Molten Elemental"))
click(v.rows[2])
assert(v.rows[2].cause.text=="坠落" and d.rows[1].name.text=="坠落" and d.rows[1].fatal.shown and d.rows[1].hp.text=="3500  100%")
assert(d.rows[1].icon.tex.iconID:find("quickrecovery") and not d.rows[1].tip:find("来自"))
click(v.rows[3])
assert(v.rows[3].cause.text=="Lava" and d.rows[1].fatal.shown and v.rows[3].over.text=="")
assert(d.rows[2].name.text=="环境伤害" and d.rows[2].hp.text=="" and not d.rows[2].fatal.shown)
for _,row in ipairs(F.current.stats.Deaths.rows) do assert(not row.unconfirmed) end

-- CASE A fight whose second read was cut short by the next pull is read again when it is opened
setup()
start("Eclipse");advance(50);session(1,"Eclipse",50,2);finish("Eclipse",1);advance(.7)
assert(F.fight.id==1 and #F.cache[1].stats.DamageDone.rows==2)
-- Trash follows at once, and the other rows arrive meanwhile.
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(1)
session(1,"Eclipse",50,20);table.remove(Sessions);advance(20)
session(2,"Trash",22,20);Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
F.open("Overview")
for i,item in ipairs(F.history) do if item.id==1 then F.select(i) end end
assert(F.current.id==1 and F.current.result=="kill" and #F.current.stats.DamageDone.rows==20)

-- CASE A report that knows more names does not stand for a fight that went on
setup()
session(1,"Trash",20,5);F.refresh(true);F.open("Overview");F.select(1)
assert(F.current.duration==20)
session(1,"Trash",50,5);table.remove(Sessions,1);leave("A4")
click(F.ui.report.reload)
assert(F.current.duration==50 and #F.current.stats.DamageDone.rows==5)
-- The same fight read again still keeps the names.
session(2,"Trash",30,5);F.refresh(true);F.select(1)
leave("A3");click(F.ui.report.reload)
assert(F.current.id==2 and F.current.duration==30)
for _,row in ipairs(F.current.stats.DamageDone.rows) do assert(row.name) end

-- CASE A creature is named by what its made-up names share, and not at all when that is unknown
setup()
session(3,"月蚀女祭司",200,5)
F.results[3]={encounter=3341,result="wipe",size=5}
local function hit(t,name,id,unit)
    return {event="SWING_DAMAGE",timestamp=t,amount=10,overkill=t==100 and 5 or -1,currentHP=t==100 and 5 or 50,
        sourceName=name,sourceGUID=id and "Creature-0-4170-2894-12345-"..id.."-0000000A0"..(unit or 1) or nil}
end
Recaps[1]={hit(100,"月蚀女祭司-沙昆达",249787),hit(99,"熔岩元素-沙昆达",11321),hit(98,"熔岩元素-史密斯",11321)}
Recaps[2]={hit(100,"夜刃潜伏者-麦克纳格",253001),hit(99,"夜刃潜伏者-麦克纳格",253001),hit(98,"影牙 督军",253002,1),hit(97,"影牙 督军",253002,2)}
Recaps[3]={hit(100,"无名之物",nil),hit(99,"史密斯",253003),hit(98,"沙昆达",253003)}
F.refresh(true);F.open("Deaths")
local v=F.sections.Deaths.frame
local d=v.detail
local function says(n,...)
    click(v.rows[n])
    for i=1,select("#",...) do
        local want=select(i,...)
        assert(d.rows[i].name.text==(want and "近战攻击 · "..want or "近战攻击"),n.."/"..i.." "..d.rows[i].name.text)
        assert((d.rows[i].tip:find("来自 ",1,true)~=nil)==(want and true or false))
    end
end
says(1,"月蚀女祭司","熔岩元素","熔岩元素")
says(2,false,false,"影牙 督军","影牙 督军")
says(3,"无名之物",false,false)
assert(v.rows[1].tip:find("月蚀女祭司",1,true) and not v.rows[1].tip:find("沙昆达",1,true))
assert(not v.rows[2].tip:find("潜伏者",1,true))

-- CASE Hide names covers members who dealt the hits of a recap
setup()
session(3,"月蚀女祭司",200,5)
F.results[3]={encounter=3341,result="wipe",size=5}
local boss={sourceName="月蚀女祭司",sourceGUID="Creature-0-4170-2894-12345-249999-0000000A01"}
local function swing(t,from) return {event="SWING_DAMAGE",timestamp=t,amount=10,overkill=t==100 and 5 or -1,currentHP=5,
    sourceName=from.sourceName,sourceGUID=from.sourceGUID} end
Recaps[1]={swing(100,{sourceName="Test1",sourceGUID="A1"}),swing(99,{sourceName="Test3",sourceGUID="A3"}),
    swing(98,{sourceName="Stranger",sourceGUID="Z9"}),swing(97,boss)}
F.refresh(true);F.open("Deaths")
local v=F.sections.Deaths.frame
local d=v.detail
assert(d.rows[1].name.text=="近战攻击 · Test1" and d.rows[2].name.text=="近战攻击 · Test3" and d.rows[3].name.text=="近战攻击 · Stranger")
F.db.hideNames=true;F.draw()
local s=F.current
local own,other=F.displayName(s,s.stats.Deaths.rows[1]),"成员 "..s.alias.A3
assert(own:find("^成员 %d+$") and own~=other)
assert(d.rows[1].name.text=="近战攻击 · "..own and d.rows[2].name.text=="近战攻击 · "..other)
assert(d.rows[3].name.text=="近战攻击" and not d.rows[3].tip:find("来自",1,true) and d.rows[4].name.text=="近战攻击 · 月蚀女祭司")
for i=1,4 do assert(not d.rows[i].tip:find("Test",1,true) and not d.rows[i].tip:find("Stranger",1,true)) end
assert(not v.rows[1].tip:find("Test",1,true) and v.rows[1].tip:find(own,1,true))
F.db.hideNames=nil
