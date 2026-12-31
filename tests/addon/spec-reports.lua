-- The report pages, the fight list and what they are built on: pulls, deaths, chat.
-- CASE The evening's pulls outlive the client's segments, count attempts and name nobody
local clock=1767441600 -- a day in January
function time() return clock end
setup()
local P=F.pulls
Zone,InstanceID="raid",2981
local function pull(id,name,seconds,won,wall)
    Combat=true;fire("PLAYER_REGEN_DISABLED")
    fire("ENCOUNTER_START",id,name,15,20)
    advance(seconds);clock=clock+seconds;WallClock=wall
    fire("ENCOUNTER_END",id,name,15,20,won and 1 or 0)
    Combat=false;fire("PLAYER_REGEN_ENABLED")
    advance(8);clock=clock+60
end
pull(3341,"月蚀女祭司",100,false,"20:00")
pull(3341,"月蚀女祭司",140,false,"20:10")
pull(3343,"追踪者静风",90,true,"20:20")
pull(3341,"月蚀女祭司",200,true,"20:30")
assert(#F.db.pulls==4 and F.db.pulls[1].n==1 and F.db.pulls[4].n==4)
local count,before,record=P.attempt(4)
assert(count==3 and before.n==2 and record.result=="kill" and record.length==200 and record.at=="20:30" and record.map==2981)
assert(P.attempt(1)==1 and select(2,P.attempt(1))==nil and P.attempt(99)==nil)
-- A meter reset and a new instance empty the client's list. The evening stays.
Sessions={}
fire("DAMAGE_METER_RESET")
assert(#F.db.pulls==4)
local night,current=P.tonight()
assert(#night==4 and current)
local bosses=P.bosses(night)
assert(#bosses==2 and bosses[1].encounter==3341 and bosses[1].kills==1 and bosses[1].wipes==2 and #bosses[1].pulls==3 and bosses[1].pulls[1].n==1)
assert(bosses[2].name=="追踪者静风" and bosses[2].boss==F.encounters[3343])
-- An evening goes past midnight. Four hours without a pull begin another one.
clock=clock+3*3600
assert(select(2,P.tonight()))
pull(3341,"月蚀女祭司",50,false,"00:40")
assert(P.attempt(5)==4 and #P.tonight()==5)
clock=clock+5*3600
assert(not select(2,P.tonight()) and #P.tonight()==5)
pull(3341,"月蚀女祭司",50,false,"19:40")
assert(P.attempt(6)==1 and #P.tonight()==1)
-- The last visit is the evening before: what fell, and where the raid was held up.
local visit=P.visit(2981)
assert(visit.kills==2 and not visit.stuck and visit.bosses[3341].wipes==3)
assert(P.visit(3052)==nil and P.visit(nil)==nil)
-- An unknown boss keeps the client's name for it, a known one takes the catalogue's.
pull(99999,"没见过的首领",30,false,"19:50")
assert(F.db.pulls[7].name=="没见过的首领" and not F.db.pulls[6].name and select(2,P.boss(F.db.pulls[7]))=="没见过的首领")

-- CASE Deaths of a pull are noted without names, late rows correct them and an empty reset counts for nothing
function time() return 1767441600 end
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
start(name);finish(name,0)
assert(#F.db.pulls==0)
start(name);advance(70)
session(21,name,70,9)
finish(name,0);advance(8)
local r=F.db.pulls[#F.db.pulls]
assert(#F.db.pulls==1 and r.encounter==3341 and r.result=="wipe" and F.current.pull==r.n and F.current.result=="wipe")
assert(r.deaths==3 and r.deaths==#F.current.stats.Deaths.rows and r.first==F.current.review.first.time and r.spell==F.current.review.first.lastHit.spell)
-- Three of twenty in eight seconds are the start of the collapse.
assert(r.fell==62 and r.fell==F.current.review.group[1].time and r.spell==1294728)
for _,value in pairs(r) do assert(type(value)~="string" or not value:find("Test")) end
-- Loading keeps the known fields only, in order, and drops what is too old or broken.
local list=F.pulls.load({{n=3,encounter=3341,result="wipe",who="Test1",when=1767441600,at="20:00"},{n=2,encounter=3341,result="kill",when=1767441600-30*86400},
    {n=1,encounter=3341,result="lost"},"x",{n=4,encounter=3341,result="kill",at="|cffff0000"}})
assert(#list==2 and list[1].n==3 and list[1].who==nil and list[1].at=="20:00" and list[2].n==4 and list[2].at==nil)
assert(#F.pulls.load(nil)==0 and #F.pulls.load("x")==0)

-- CASE What was read of a pull stays after members have left and the interface was reloaded
local clock=1767441600
function time() return clock end
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local function wipe(id,seconds,first,count)
    start(name);advance(seconds);clock=clock+seconds
    session(id,name,seconds,20)
    local rows=Data[id][9].combatSources
    for i=1,count do
        rows[i]={sourceGUID="A"..i+2,name="Test"..i+2,classFilename="MAGE",totalAmount=1,amountPerSecond=0,deathRecapID=100*id+i,deathTimeSeconds=first+i*.5}
        Recaps[100*id+i]=Recaps[1]
    end
    finish(name,0);advance(12);clock=clock+60
end
-- A reload forgets what was read. The client still has the segments.
local function reload()
    for id in pairs(F.kept) do F.kept[id]=nil end
    for id in pairs(F.cache) do F.cache[id]=nil end
    F.current=nil
    F.refresh(true)
end
wipe(1,100,60,6);wipe(2,110,80,6)
local before={}
for i,r in ipairs(F.db.pulls) do before[i]={};for key,value in pairs(r) do before[i][key]=value end end
assert(before[1].group==6 and before[1].hits==6 and before[1].cause==1294728 and before[1].till==63 and before[1].before==0)
local gone={}
for i=1,20 do if i~=2 then gone[#gone+1]="A"..i end end
for step=1,2 do
    if step==1 then leave("A3","A4","A5") else for _,who in ipairs(gone) do leave(who) end end
    reload()
    F.open("Overview")
    for i=1,#F.history do
        F.select(i)
        -- Nobody knows any more who they were. It were still six.
        assert(#F.current.review.group==6 and F.verdict(F.current).count=="6 人阵亡")
    end
    for i,r in ipairs(F.db.pulls) do for key,value in pairs(before[i]) do assert(r[key]==value,key) end end
    local c=F.pulls.compare(2)
    assert(c.fell=="01:20" and c.before=="01:00")
end
-- The client may also forget what hit them. The record keeps the spell.
for id in pairs(Recaps) do Recaps[id]=nil end
reload()
assert(F.db.pulls[2].cause==1294728 and F.db.pulls[2].deaths==6)
-- More deaths than before are news, whatever else is missing.
wipe(3,120,70,4)
assert(F.db.pulls[3].deaths==4)
local rows=Data[3][9].combatSources
rows[5]={sourceGUID="A9",name="Test9",classFilename="MAGE",totalAmount=1,amountPerSecond=0,deathRecapID=399,deathTimeSeconds=60}
Recaps[399]={{event="SPELL_DAMAGE",timestamp=1,spellId=5,amount=9,currentHP=9}}
F.refresh(true)
assert(F.db.pulls[3].deaths==5 and F.db.pulls[3].first==60 and F.db.pulls[3].before==1)

-- CASE A reset without a hit is no attempt, for the count, the comparison and the evening
local clock=1767441600
function time() return clock end
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local function pull(id,seconds,quiet)
    start(name);advance(seconds);clock=clock+seconds+60
    session(id,name,seconds,20)
    if quiet then for _,meta in ipairs(F.metrics) do if quiet==true or meta.key=="Deaths" then Data[id][meta.index].combatSources={} end end end
    finish(name,0);advance(12)
end
pull(1,100);pull(2,6,true);pull(3,110)
assert(#F.db.pulls==3 and F.db.pulls[2].reset and not F.db.pulls[1].reset and not F.db.pulls[3].reset)
assert(F.pulls.attempt(2)==nil and F.pulls.compare(2)==nil)
local count,previous=F.pulls.attempt(3)
assert(count==2 and previous.n==1 and F.pulls.compare(3).before==F.pulls.compare(1).fell)
local bosses=F.pulls.bosses(F.pulls.tonight())
assert(#bosses==1 and #bosses[1].pulls==2 and bosses[1].wipes==2)
-- One hit, or one death, and it was an attempt.
pull(4,6,"deaths")
assert(not F.db.pulls[4].reset and F.pulls.attempt(4)==3)
-- The mark is saved, and nothing else in its place.
local list=F.pulls.load({{n=1,encounter=3341,result="wipe",reset=true,when=clock},{n=2,encounter=3341,result="wipe",reset="Test1",when=clock}})
assert(list[1].reset==true and list[2].reset==nil)

-- CASE An evening bears the date of its first pull, and a clock set right again does not join two evenings
local function record(n,when,result) return {n=n,encounter=3341,result=result or "wipe",map=2981,when=when} end
local clock=1767441600
function time() return clock end
setup()
F.db.pulls={record(1,clock-7*86400),record(2,clock-7*86400+7200,"kill")}
assert(F.pulls.visit(2981).when==clock-7*86400)
-- Yesterday the clock was two days ahead.
F.db.pulls={record(1,clock+86400),record(2,clock+86400+600),record(3,clock)}
assert(F.pulls.attempt(3)==1 and #F.pulls.tonight()==1 and F.pulls.attempt(2)==2)

-- CASE Somebody who was raised and fell again before the collapse is one person
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
start(name);advance(100)
session(1,name,100,20)
local rows=Data[1][9].combatSources
for i,d in ipairs({{7,20},{7,40},{3,80},{4,81},{5,82}}) do
    rows[i]={sourceGUID="A"..d[1],name="Test"..d[1],classFilename="MAGE",totalAmount=1,amountPerSecond=0,deathRecapID=100+i,deathTimeSeconds=d[2]}
    Recaps[100+i]=Recaps[1]
end
finish(name,0);advance(12)
local v=F.verdict(F.current)
assert(F.current.review.before==1 and v.earlier=="此前 1 人阵亡 · 00:20" and v.count=="3 人阵亡")
-- The card counts people as well. Whoever fell twice is one of them.
assert(#F.current.stats.Deaths.rows==5 and F.ui.glance.shown and F.ui.glance.count.text=="共 4 人")

-- CASE A short pull that the meter has no segment for is no attempt either
local clock=1767441600
function time() return clock end
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local function pull(id,seconds,quiet)
    start(name);advance(seconds);clock=clock+seconds+60
    if not quiet then session(id,name,seconds,20) end
    finish(name,0);advance(12)
end
pull(1,100);pull(2,4,true);pull(3,120)
assert(#F.db.pulls==3 and F.db.pulls[2].reset and F.pulls.attempt(2)==nil)
local count,previous=F.pulls.attempt(3)
assert(count==2 and previous.n==1)
-- As short, but somebody hit something. The numbers count it as soon as they are read.
start(name);advance(6);session(4,name,6,20)
fire("ENCOUNTER_END",3341,name,15,20,0)
assert(F.db.pulls[4].reset and F.pulls.attempt(4)==nil)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(12)
assert(not F.db.pulls[4].reset and F.pulls.attempt(4)==3)
-- A long one without a segment was an attempt all the same.
pull(5,60,true)
assert(not F.db.pulls[5].reset and F.pulls.attempt(5)==4)

-- CASE A meter emptied on the way counts from there, so its times are moved for the evening and compared with nothing
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local function fell(id,from)
    local rows={}
    for i=1,6 do
        rows[i]={sourceGUID="A"..i,name="Test"..i,classFilename="MAGE",totalAmount=1,amountPerSecond=0,deathRecapID=id*100+i,deathTimeSeconds=from+i}
        Recaps[id*100+i]={{event="SPELL_DAMAGE",timestamp=1,spellId=1294728,amount=9,currentHP=9}}
    end
    Data[id][9].combatSources=rows
end
start(name);advance(120);session(1,name,120,20);fell(1,60);finish(name,0);advance(12)
start(name);advance(60)
Sessions,Data,Details={},{},{}
fire("DAMAGE_METER_RESET");advance(60)
session(0,name,60,20);fell(0,40);finish(name,0);advance(12)
local record=F.db.pulls[2]
assert(record.skipped==60 and record.fell==101 and record.till==106 and record.first==101 and record.length==120)
local c=F.pulls.compare(2)
assert(c.count==2 and not c.fell and not c.before and F.recall(record).when=="01:41–01:46")
start(name);advance(130);session(3,name,130,20);fell(3,110);finish(name,0);advance(12)
c=F.pulls.compare(3)
assert(c.fell=="01:51" and c.before=="01:41")
-- A macro that empties the meter at the pull takes nothing away.
Sessions,Data,Details={},{},{}
start(name);advance(1);fire("DAMAGE_METER_RESET");advance(100)
session(0,name,100,20);fell(0,50);finish(name,0);advance(12)
assert(not F.db.pulls[4].skipped and F.db.pulls[4].fell==51 and F.pulls.compare(4).fell=="00:51")
-- What survives a login has both numbers, or neither.
local list=F.pulls.load({{n=1,encounter=3341,result="wipe",deaths=6,group=6,fell=51,cause=1294728,skipped=60},{n=2,encounter=3341,result="wipe",deaths=6,group=6,hits=3,skipped="x"}})
assert(not list[1].cause and list[1].skipped==60 and not list[2].hits and not list[2].skipped)
assert(F.recall(list[1]).count=="6 人阵亡" and not F.recall(list[1]).cause and F.recall(list[2]).when)

-- CASE One line goes to the group's own channel, then every sending button waits three seconds
setup()
local S,sent=F.share,{}
SendChatMessage=function(text,to) sent[#sent+1]=to..":"..text end
assert(S.channel()==nil and not S.ready("x") and S.send("x","RAID")==false and #sent==0)
IsInRaid=function() return true end
IsInGroup=function(kind) return kind==nil end
assert(S.channel()=="RAID" and S.label("RAID")=="发到团队" and S.label("PARTY")=="发到小队" and S.label("INSTANCE_CHAT")=="发到副本")
assert(not S.ready(nil) and S.ready("x"))
-- The button said party a moment ago. The line does not go somewhere else.
assert(S.send("x","PARTY")==false and #sent==0)
local rested
assert(S.send("x","RAID",function() rested=true end)==true and sent[1]=="RAID:x")
assert(not S.ready("y") and S.send("y","RAID")==false and #sent==1)
advance(3.1)
assert(rested and S.ready("y"))
-- The client takes no line of more than 255 bytes. tests/localization.test.mjs measures the answers in every language.
assert(S.ready(("x"):rep(255)) and not S.ready(("x"):rep(256)) and S.send(("x"):rep(256),"RAID")==false)
Combat=true
assert(not S.ready("y") and S.send("y","RAID")==false and #sent==1)

-- CASE The verdict gives span, count, shared cause, who fell before and the answer, and compares attempts by the first deaths
function time() return 1767441600 end
setup()
local name="月蚀女祭司"
Zone,InstanceID="raid",2981
local function wipe(id,deaths,seconds)
    start(name);advance(seconds)
    session(id,name,seconds,9)
    local rows=Data[id][9].combatSources
    for i=#rows,1,-1 do rows[i]=nil end
    for i,d in ipairs(deaths) do
        rows[i]={sourceGUID="A"..i,name="Test"..i,classFilename="MAGE",isLocalPlayer=i==2,totalAmount=1,amountPerSecond=0,specIconID=SECRET,
            deathRecapID=100*id+i,deathTimeSeconds=d[1]}
        Recaps[100*id+i]={{event="SPELL_DAMAGE",timestamp=100,spellId=d[2],spellName=d[3],amount=90,overkill=10,currentHP=80,
            sourceName="Eclipse Nub",sourceGUID="Creature-0-1-1-1-250000-0A",hideCaster=false}}
    end
    finish(name,0);advance(8)
end
wipe(31,{{41,6603,"近战攻击"},{52,1294728,"星辰坠落"},{54,1294728,"星辰坠落"},{55,1294728,"星辰坠落"}},80)
local v=F.verdict(F.current)
assert(v.tone=="red" and v.when=="00:52–00:55" and v.count=="3 人阵亡" and v.cause=="3 人死于 星辰坠落" and v.hit.spell==1294728)
assert(v.earlier=="此前 1 人阵亡 · 00:41" and v.advice=="星辰坠落锁定落点后，全团朝同一侧挪开。" and not v.who)
local c=F.pulls.compare(F.current.pull)
assert(c.count==1 and c.tonight and c.fell=="00:52" and not c.before and not c.previous)
wipe(32,{{77,1294728,"星辰坠落"},{79,1294728,"星辰坠落"},{81,6603,"近战攻击"},{90,6603,"近战攻击"}},104)
v=F.verdict(F.current);c=F.pulls.compare(F.current.pull)
assert(v.when=="01:17–01:21" and v.count=="3 人阵亡" and v.cause=="2 人死于 星辰坠落" and not v.earlier)
assert(c.count==2 and c.fell=="01:17" and c.before=="00:52" and c.previous.result=="wipe")
-- One death is told with its name for the page to draw, two scattered ones have no shared cause.
wipe(33,{{66,1294728,"星辰坠落"}},100)
v=F.verdict(F.current)
assert(v.tone=="gold" and v.when=="01:06" and v.count=="1 人阵亡" and v.cause=="星辰坠落" and v.who.name=="Test1" and v.advice)
assert(not F.pulls.compare(F.current.pull).fell and F.pulls.compare(F.current.pull).before=="01:17")
wipe(34,{},100)
v=F.verdict(F.current)
assert(v.count=="无人阵亡" and not v.when and not v.cause and not v.advice and v.tone=="green")

-- CASE Every total of the sample equals its parts, and its deaths are hits the same members took
setup()
F.showDemo()
local s,people=F.current,{}
local function sum(rows)
    local total=0
    for _,row in ipairs(rows) do total=total+row.amount end
    return total
end
-- What each member is listed with under a metric, by spell.
local function dealt(key,who)
    local list={}
    for _,row in ipairs(s.stats[key].rows) do
        if row.person==who then for _,e in ipairs(row.entries) do list[e.spell]=(list[e.spell] or 0)+e.amount end end
    end
    return list
end
for _,meta in ipairs(F.metrics) do
    local data=s.stats[meta.key]
    assert(data.total==(meta.key=="Deaths" and #data.rows or sum(data.rows)),meta.key)
    for i,row in ipairs(data.rows) do
        if meta.key~="Deaths" then
            assert(row.amount==sum(row.entries),meta.key)
            assert(i==1 or data.rows[i-1].amount>=row.amount,meta.key)
            assert(not row.rate or math.abs(row.rate*s.duration-row.amount)<.01,meta.key)
        end
        if not row.enemy then people[row.person]=true end
    end
end
local count=0
for _ in pairs(people) do count=count+1 end
assert(count==20 and s.people==20 and s.size==20)
-- The enemies took what the members dealt. What could be avoided is a part of what was taken.
assert(s.stats.EnemyDamageTaken.total==s.stats.DamageDone.total)
for _,row in ipairs(s.stats.AvoidableDamageTaken.rows) do
    for spell,amount in pairs(dealt("AvoidableDamageTaken",row.person)) do assert(dealt("DamageTaken",row.person)[spell]==amount,row.name) end
end
local falls=s.stats.Deaths.rows
assert(#falls==17 and s.result=="wipe")
for i,row in ipairs(falls) do
    assert(row.time<=s.duration and (i==1 or falls[i-1].time<=row.time),row.name)
    local taken,had={},nil
    for n=#row.entries,1,-1 do
        local e=row.entries[n]
        -- Health never exceeds the maximum and only healing brings it back.
        assert(e.hp<=row.top and e.hp>0 and (n==1)==(e.fatal or false),row.name)
        assert(not had or e.hp>=had,row.name)
        had=F.healthAfter(e)
        taken[e.spell]=(taken[e.spell] or 0)+e.amount
    end
    assert(had==0 and row.lastHit==row.entries[1],row.name)
    for spell,amount in pairs(taken) do assert(amount<=dealt("DamageTaken",row.person)[spell],row.name) end
end
-- It is the third attempt of an evening. The page says so, and that the raid stood longer than before.
F.open("Overview")
local strip=F.sections.Overview.frame.layouts.wipe.strip
assert(words(strip.right)=="今晚第 3 次 · 集中减员 01:17 · 上一次 00:52" and F.ui.report.sub.text=="海加尔峰  ·  20 人  ·  用时 01:44  ·  20:30  ·  第 3 次")

-- CASE Every spell of a mechanic finds its answer, in its own fight only, and a death is read before it is blamed
setup()
local carded,later=0,0
for id,boss in pairs(F.encounters) do
    local first={}
    for spell,how in pairs(boss.advice or {}) do
        carded=carded+1
        first[how]=(first[how] or 0)+1
        assert(F.advice({encounter=id},spell),boss.name.." "..spell)
        assert(F.advice({encounter=1},spell)==nil,boss.name.." "..spell)
    end
    for _,n in pairs(first) do later=later+n-1 end
end
-- Many cards name more than one spell. The second and the third have the same answer as the first.
assert(carded>300 and later>100)
-- Two hits say how to read the death. The dispel is not blamed for damage that comes with the curse.
assert(F.advice({encounter=3346},1289435):find("不能据此断定漏驱",1,true) and F.advice({encounter=3490},1293002):find("暗影渐深",1,true))
assert(F.advice({encounter=3346},nil)==nil and F.advice({encounter=3346},0)==nil)

-- CASE A death by plain hits tells how fast it went and what was healed, for that member alone
setup()
local s={encounter=3341,result="wipe",stats={}}
local function swing(delta,amount,hp,more)
    local e={hit=true,melee=true,spell=6603,name="近战攻击",delta=delta,amount=amount,hp=hp,share=hp and hp/10000}
    for key,value in pairs(more or {}) do e[key]=value end
    return e
end
local function told(entries,top)
    entries[1].fatal=true
    return F.lesson(s,{lastHit=entries[1],entries=entries,top=top})
end
-- From good health to none in three seconds. The hit before that is another story.
local text,own=told({swing(0,3000,3000),swing(1.5,3500,6500),swing(3,2500,9000),swing(5.5,1000,10000)},10000)
assert(text=="受击 3 次，共 9,000，历时 3.0 秒，期间没有治疗。" and own)
-- Health that went without an event of its own is not healing.
text=told({swing(0,3000,1500),swing(1.5,3500,5000),swing(3,2500,9000)},10000)
assert(text=="受击 3 次，共 9,000，历时 3.0 秒，期间没有治疗。")
text=told({swing(0,5000,5000),swing(1.5,3500,6500),swing(3,2500,9000)},10000)
assert(text=="受击 3 次，共 11,000，历时 3.0 秒，期间治疗 2,000。")
-- A heal can be an event of its own. What came in before the first of these hits is not between them.
local function heal(delta,amount,hp) return {heal=true,spell=2061,name="快速治疗",delta=delta,amount=amount,hp=hp,share=hp/10000} end
text=told({swing(0,3000,3000),heal(1,1500,1500),swing(1.5,3500,5000),heal(2,2500,2500)},10000)
assert(text=="受击 2 次，共 6,500，历时 1.5 秒，期间治疗 1,500。")
text=told({swing(0,3000,3500),heal(1,1500,1500),swing(1.5,3500,5000)},10000)
assert(text=="受击 2 次，共 6,500，历时 1.5 秒，期间治疗 2,000。")
-- Without the health nobody can say that there was none.
assert(told({swing(0,3000),swing(1.5,3500),swing(3,2500)},10000)=="受击 3 次，共 9,000，历时 3.0 秒。")
assert(told({swing(0,3000,3000),swing(1.5,3500),swing(3,2500,9000)},10000)=="受击 3 次，共 9,000，历时 3.0 秒。")
assert(told({swing(0,9100,9100)},10000)=="最后一击 9,100，占生命上限的 91%。" and told({swing(0,9100,9100)})==nil)
-- Nothing is said where the recap says nothing, and nothing about a death that is not certain.
assert(told({swing(nil,3000,3000),swing(nil,3500,6500)},10000)==nil and told({swing(0,nil,nil)},10000)==nil)
local open=swing(0,3000,3000,{fatal=true})
assert(F.lesson(s,{unconfirmed=true,lastHit=open,entries={open},top=10000})==nil and F.lesson(s,{entries={}})==nil)
-- The answer to a spell is for everyone.
local star={hit=true,fatal=true,spell=1294728,name="星辰坠落",amount=10,hp=10}
text,own=F.lesson(s,{lastHit=star,entries={star},top=10000})
assert(text:find("星辰坠落",1,true) and not own)

-- CASE The handle of a list can be dragged to its end, follows the wheel's own steps and leaves the window alone
local x,y,asked=0,500,0
function GetCursorPosition() asked=asked+1;return x,y end
setup()
raidSession(1,60,40)
F.refresh(true)
F.open("DamageDone")
local v=F.sections.Ranking.frame
local t=v.thumb
-- A button of its own takes the mouse, so the window below does not move with it.
assert(t.grip.kind=="Button" and t.grip:IsVisible() and t.grip.w>=9 and t.grip.h==t.h and t.spare==20)
local down,up=t.grip.scripts.OnMouseDown,t.grip.scripts.OnMouseUp
down(t.grip,"RightButton");assert(not t.grip.scripts.OnUpdate)
down(t.grip,"LeftButton")
local move=t.grip.scripts.OnUpdate
move();assert(F.ui.offset==0)
-- The bar has half of the track to go for twenty rows, three of them a step.
y=y-(t.h-t.size)/2;move()
assert(F.ui.offset>=9 and F.ui.offset<=12 and v.rows[1].index==F.ui.offset+1)
y=0;move()
assert(F.ui.offset==20 and v.rows[20].index==40 and math.abs(t.bar.y+t.bar.h-(t.y+t.h))<.01)
y=700;move()
assert(F.ui.offset==0)
-- Letting go ends it, and so does a page that closes.
up(t.grip,"LeftButton");assert(not t.grip.scripts.OnUpdate)
down(t.grip,"LeftButton");t.grip.scripts.OnHide(t.grip);assert(not t.grip.scripts.OnUpdate)
-- What cannot scroll has no handle. A client that hides the pointer changes nothing.
GetCursorPosition=function() return SECRET,SECRET end
down(t.grip,"LeftButton");assert(not t.grip.scripts.OnUpdate)
raidSession(2,60,12)
F.refresh(true);F.select(1);F.open("DamageDone")
assert(not t.grip.shown and not t.bar.shown)

-- CASE Somebody who shares a first name with a member of another realm keeps the own line and the own mark
setup()
Enum.DamageMeterType.EnemyDamageTaken=10
local guid="Creature-0-1-1-1-10184-01"
local function hit(name,amount) return {spellID=133,totalAmount=amount,combatSpellDetails={unitName=name,amount=amount,unitClassFilename="MAGE"}} end
raidSession(1,60,3)
local rows=Data[1][0].combatSources
rows[1].name,rows[2].name,rows[3].name="Bob","Ann","Ann-East"
Data[1][10]={totalAmount=300,combatSources={{name="Boss",sourceGUID=guid,sourceCreatureID=10184,totalAmount=300}}}
Details[1][10]={[guid]={combatSpells={hit("Ann",200),hit("Bob",100)}}}
F.refresh(true)
local list=F.details(F.current,"EnemyDamageTaken",F.current.stats.EnemyDamageTaken.rows[1])
assert(#list==2 and list[1].name=="Ann" and list[1].person=="A2" and list[1].mine and list[2].person=="A1")
-- With hidden names the own line is still the own one.
F.db.hideNames=true
assert(F.displayName(F.current,list[1])==F.displayName(F.current,F.current.stats.DamageDone.rows[2]))
F.db.hideNames=nil
-- Both hit it: each has the exact name.
raidSession(2,60,3)
rows=Data[2][0].combatSources
rows[1].name,rows[2].name,rows[3].name="Bob","Ann","Ann-East"
Data[2][10]={totalAmount=300,combatSources={{name="Boss",sourceGUID=guid,sourceCreatureID=10184,totalAmount=300}}}
Details[2][10]={[guid]={combatSpells={hit("Ann",200),hit("Ann-East",100)}}}
F.refresh(true);F.select(1)
list=F.details(F.current,"EnemyDamageTaken",F.current.stats.EnemyDamageTaken.rows[1])
assert(#list==2 and list[1].person=="A2" and list[2].person=="A3")

-- CASE Who hit even the smallest targets of a boss fight is read with the fight and outlives its segment
setup()
Zone,InstanceID="raid",2981
Enum.DamageMeterType.EnemyDamageTaken=10
local asked={}
local source=C_DamageMeter.GetCombatSessionSourceFromID
C_DamageMeter.GetCombatSessionSourceFromID=function(sid,k,...) asked[k]=(asked[k] or 0)+1;return source(sid,k,...) end
local function foes(id,count)
    Data[id][10],Details[id][10]={combatSources={}},{}
    for i=1,count do
        local guid="Creature-0-1-1-1-"..(20000+i).."-0A"
        Data[id][10].combatSources[i]={name="Foe "..i,sourceGUID=guid,sourceCreatureID=20000+i,totalAmount=(10-i)*100}
        Details[id][10][guid]={combatSpells={{spellID=133,totalAmount=(10-i)*100,combatSpellDetails={unitName="Test1",amount=(10-i)*100,unitClassFilename="MAGE"}}}}
    end
end
local name="月蚀女祭司"
start(name);advance(90)
session(1,name,90,20);foes(1,5)
finish(name,0);advance(8)
assert(asked[10]==5 and asked[8]==20)
-- Complete enemy and avoidable breakdowns are cached across reads.
F.refresh(true)
assert(asked[10]==5 and asked[8]==20)
-- One more hit, one more question.
Data[1][8].combatSources[1].totalAmount=Data[1][8].combatSources[1].totalAmount+5
F.refresh(true)
assert(asked[10]==5 and asked[8]==21)
-- The client has moved on. Even the smallest targets still say who hit them, and so do the avoidable hits.
Sessions,Data[1],Details[1]={},nil,nil
session(2,"Trash",30,5);foes(2,3)
F.refresh(true)
assert(asked[10]==5 and #F.history==1 and not F.cache[2])
F.select(1)
local s=F.current
assert(s.name==name)
local enemies=s.stats.EnemyDamageTaken.rows
for i=1,5 do assert(F.details(s,"EnemyDamageTaken",enemies[i])[1].name=="Test1") end
assert(asked[7]>=20 and #F.details(s,"DamageTaken",s.stats.DamageTaken.rows[20])==2)
local list=F.hazards(s)
assert(#list==3 and list[1].people==20 and list[3].name=="其他" and list[3].amount==5)
-- Opening the boss report still uses the cached targets. The trash segment is never read.
F.select(1)
assert(asked[10]==5)
F.open("EnemyDamageTaken")
assert(asked[10]==5 and F.current.name==name)

-- CASE What could be avoided is told by ability, with the members it hit and what no ability accounts for
setup()
raidSession(1,60,5)
local function hits(who,...)
    local list={}
    for i,one in ipairs({...}) do list[i]={spellID=one[1],totalAmount=one[2]} end
    Details[1][8]["A"..who]={combatSpells=list}
end
local names={[501]="Fire",[502]="Fire",[503]="Void",[504]="Spikes"}
C_Spell.GetSpellName=function(id) return names[id] or "Spell "..id end
local rows=Data[1][8].combatSources
for i,amount in ipairs({900,500,400,300,200}) do rows[i].totalAmount=amount end
-- One mechanic, two spells. A member hit by both is one member.
hits(1,{501,500},{502,300});hits(2,{502,500});hits(3,{503,400});hits(4,{504,100},{501,200});hits(5)
F.refresh(true)
local list=F.hazards(F.current)
assert(#list==4)
assert(list[1].name=="Fire" and list[1].amount==1500 and list[1].people==3 and list[1].spell==501)
assert(list[2].name=="Void" and list[2].amount==400 and list[2].people==1 and list[3].name=="Spikes")
assert(list[4].name=="其他" and list[4].amount==300 and not list[4].people)
local total=0
for _,e in ipairs(list) do total=total+e.amount end
assert(total==F.current.stats.AvoidableDamageTaken.total)

-- CASE The overview of a wipe begins with the deaths, keeps the first cluster in view and counts whom it leaves out
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local function wiped(id,times,change)
    local s=F.sample()
    local rows=s.stats.Deaths.rows
    for i=#rows,#times+1,-1 do rows[i]=nil end
    for i,time in ipairs(times) do rows[i].time=time end
    start(name);advance(s.duration)
    feed(id,name,s)
    if change then change(Data[id]) end
    finish(name,0);advance(8)
    F.open("Overview")
    local v=F.sections.Overview.frame
    assert(v.which=="wipe" and v.layouts.wipe.shown and not (v.layouts.kill and v.layouts.kill.shown))
    -- A link that leads to more says to how many. No arrow stands alone.
    local l=v.layouts.wipe
    for _,more in ipairs({l.more,l.damage.more,l.healing.more,l.enemies.more,l.avoid.more}) do assert(not more.shown or more.caption.text:find("%d")) end
    return l
end
local function order(l)
    local list={}
    for _,b in ipairs(l.roll.rows) do if b.shown then list[#list+1]=b.time.text end end
    return table.concat(list," ")
end
-- Six fell before the collapse. The three of the collapse are on the page, and as many before them as fit.
local l=wiped(1,{10,20,30,40,50,60,80,81,82,90,91})
assert(order(l)=="00:20 00:30 00:40 00:50 01:00 01:20 01:21 01:22")
assert(l.more.shown and l.more.caption.text=="还有 3 条" and words(l.head.figures)=="11 / 20 人")
local framed=l.roll.frame.bed[1]
assert(framed.shown and framed.y<l.roll.rows[6].y and framed.y+framed.h>l.roll.rows[8].y+l.roll.rows[8].h and framed.y>=l.roll.rows[5].y+l.roll.rows[5].h)
assert(words(l.strip.line):find("^此前 6 人阵亡 · 最早 00:10 01:20–01:22 3 人阵亡") or words(l.strip.line):find("此前 6 人阵亡",1,true))
local marks=0
for _,mark in ipairs(l.lane.marks) do if mark.shown then marks=marks+1 end end
assert(marks==11 and l.lane.band.shown)
-- Whoever is clicked is the one the next page shows.
click(l.roll.rows[7])
assert(F.tab=="Deaths" and F.sections.Deaths.frame.roll.rows[F.ui.selected-F.ui.offset].time.text=="01:21")
-- Nine or fewer need no such line.
l=wiped(2,{80,81,82,90,91,92,93,94,95})
assert(order(l)=="01:20 01:21 01:22 01:30 01:31 01:32 01:33 01:34 01:35" and not l.more.shown)
-- The rankings step back beside it: the first eight, the way to all, and what took the damage.
assert(l.damage.rows[8].shown and l.damage.more.caption.text=="全部 20 人" and l.damage.rows[1].rank.text=="1")
assert(words(l.strip.right)=="今晚第 2 次 · 集中减员 01:20 · 上一次 01:20")
assert(l.healing.rows[4].shown and not l.healing.rows[5].shown and l.enemies.rows[2].shown and not l.enemies.rows[3].shown)
assert(l.enemies.rows[1].cells[2].text=="80%" and l.enemies.rows[2].cells[2].text=="20%")
-- What could be avoided is told by ability and names nobody.
assert(l.avoid.rows[1].name.text=="星辰坠落" and l.avoid.rows[1].cells[1].text=="18 人" and not l.avoid.rows[2].shown)
assert(words(l.tallies[1].line)=="雾行 3 · 渡鸦 2" and words(l.tallies[2].figures)=="10")
click(l.avoid.head);assert(F.ui.report.tabs.DamageTaken.line.shown and F.ui.variant.DamageTaken=="AvoidableDamageTaken")
-- An empty list says why, a missing one says so.
l=wiped(3,{80,81,82,90},function(d) d[2]=nil;d[8]=nil;d[10]=nil;d[5].combatSources={};d[6]=nil end)
assert(words(l.healing.head.figures)=="—" and l.healing.note.text=="无数据" and not l.healing.rows[1].shown)
assert(l.avoid.note.text=="无数据" and l.enemies.note.text=="游戏未提供这场的怪物承伤。")
assert(words(l.tallies[1].figures)=="0" and words(l.tallies[1].line)=="" and words(l.tallies[2].figures)=="无数据")

-- CASE A kill, or a fight nobody knows the end of, begins with the roster, and forty members scroll
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
start(name);advance(200)
session(1,name,200,40)
finish(name,1);advance(8)
F.open("Overview")
local v=F.sections.Overview.frame
local k=v.layouts.kill
assert(v.which=="kill" and k.shown and not v.layouts.wipe)
assert(k.damage.rows[20].rank.text=="20" and k.thumb.bar.shown and not k.damage.more.shown)
wheel(k,-1);assert(k.damage.rows[20].rank.text=="23")
for _=1,9 do wheel(k,-1) end
assert(k.damage.rows[20].rank.text=="40" and k.damage.rows[1].rank.text=="21")
wheel(k,1);assert(k.damage.rows[1].rank.text=="18")
assert(words(k.head.figures)=="3 / 40 人" and k.falls[3].shown and not k.falls[4].shown and not k.more.shown and k.none.text=="")
assert(k.absorbs.head.shown and k.absorbs.rows[1].shown)
-- Nobody died and nobody absorbed: a 0 has said the first, and the second needs no heading.
start(name);advance(150)
session(2,name,150,12)
Data[2][9].combatSources,Data[2][4].combatSources={},{}
finish(name,1);advance(8)
F.open("Overview")
assert(words(k.head.figures)=="0 / 12 人" and k.none.text=="" and not k.lane.line.shown and not k.falls[1].shown)
assert(not k.absorbs.head.shown and k.absorbs.note.text=="" and not k.absorbs.rows[1].shown)
-- The place in the longer list is not kept for the shorter one.
assert(k.damage.rows[1].rank.text=="1" and k.damage.rows[12].shown and not k.damage.rows[13].shown and not k.thumb.bar.shown)
-- Deaths that cannot be read are not none.
start(name);advance(150)
session(3,name,150,12);Data[3][9]=nil
finish(name,1);advance(8)
F.open("Overview")
assert(words(k.head.figures)=="—" and k.none.text=="无数据")
-- More deaths than fit: six of them, and the number of the others.
start(name);advance(150)
session(4,name,150,20)
local rows=Data[4][9].combatSources
for i=4,11 do
    rows[i]={sourceGUID="A"..i,name="Test"..i,classFilename="MAGE",totalAmount=1,amountPerSecond=0,deathRecapID=400+i,deathTimeSeconds=60+i}
    Recaps[400+i]=Recaps[1]
end
finish(name,1);advance(8)
F.open("Overview")
local shown=0
for _,b in ipairs(k.falls) do if b.shown then shown=shown+1 end end
for _,more in ipairs({k.damage.more,k.healing.more,k.absorbs.more,k.enemies.more,k.avoid.more,k.interrupts.more,k.dispels.more}) do
    assert(not more.shown or more.caption.text:find("%d"))
end
assert(shown>=2 and shown<=6 and k.more.shown and k.more.caption.text==string.format("还有 %d 条",11-shown))
click(k.more);assert(F.tab=="Deaths")
-- A fight without a result.
raidSession(5,60,9)
F.refresh(true);F.select(1);F.open("Overview")
assert(F.current.result==nil and v.which=="kill" and k.shown)

-- CASE The line under the healers always stands for several, because a row is no taller than that line
setup()
Zone,InstanceID="raid",2981
local name=F.encounters[3341].name
local id=0
-- "own" says whether the player's own lines stand above the healers of a wipe. Returns how many are listed.
local function healers(count,own,kill)
    id=id+1
    start(name);advance(300);session(id,name,300,20)
    for _,metric in pairs(Data[id]) do for _,src in ipairs(metric.combatSources) do src.isLocalPlayer=own and src.name=="Test14" end end
    local list=Data[id][2].combatSources
    for i=#list,count+1,-1 do list[i]=nil end
    finish(name,kill and 1 or 0);advance(12)
    F.open("Overview")
    local v=F.sections.Overview.frame
    local l,shown=v.layouts[v.which],0
    assert(v.which==(kill and "kill" or "wipe") and #F.current.stats.HealingDone.rows==count)
    for _,b in ipairs(l.healing.rows) do if b.shown then shown=shown+1 end end
    local told=v.which.." with "..count.." healers: "..shown
    assert(l.healing.more.shown==(shown<count) and shown~=count-1,told)
    -- Whatever stands below them keeps its place on the page.
    local last=kill and l.enemies.head or l.tallies[2]
    assert(last.y+last.h<=(kill and l or l.cols).h and l.avoid.rows[2].shown,told)
    return shown
end
for count=1,20 do
    healers(count,true);healers(count,false);healers(count,true,true)
end
assert(healers(4,true)==4 and healers(5,true)==3 and healers(9,false)==9 and healers(10,false)==8)

-- CASE The answer to a hit goes to the group as that sentence alone, waits, and can be copied when it did not go out
setup()
local sent,answer={},nil
SendChatMessage=function(text,to) sent[#sent+1]=to..":"..text;return answer end
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local s=F.sample()
start(name);advance(s.duration)
feed(1,name,s)
finish(name,0);advance(8)
F.open("Overview")
local b=F.sections.Overview.frame.layouts.wipe.strip.send
local line="星辰坠落锁定落点后，全团朝同一侧挪开。"
-- Alone there is nobody to tell.
assert(b.shown and not b.enabled)
local raid,party=true,true
IsInRaid=function() return raid end
IsInGroup=function(kind) return kind==nil and party end
b.scripts.OnEvent(b);assert(b.enabled and b.caption.text=="发到团队")
click(b)
assert(#sent==1 and sent[1]=="RAID:"..line and not b.enabled)
advance(3.1);assert(b.enabled)
raid=false;b.scripts.OnEvent(b);assert(b.caption.text=="发到小队")
click(b);assert(sent[2]=="PARTY:"..line)
advance(3.1)
-- The client refuses it. The same sentence is marked in a box, ready to be copied.
answer=false
click(b)
local box=F.menus.clip.frame
assert(F.ui.menu=="clip" and box.shown and box.edit.text==line and box.edit.selected==line)
box.edit.scripts.OnEscapePressed(box.edit);assert(not F.ui.menu)
C_ChatInfo.SendChatMessage=function() error("blocked") end
advance(3.1);F.draw();click(b);assert(F.ui.menu=="clip" and box.edit.text==line)
F.closeMenu();F.draw()
-- The page of the deaths has the same button. What one member took is not for the group.
C_ChatInfo.SendChatMessage,answer=nil,nil
F.open("Deaths")
local v=F.sections.Deaths.frame
local d=v.detail
assert(d.answer.advice.text==line and d.answer.send.shown and d.answer.send.enabled)
click(d.answer.send);assert(sent[#sent]=="PARTY:"..line and not d.answer.send.enabled)
advance(3.1)
local n
for i,row in ipairs(F.current.stats.Deaths.rows) do if row.lastHit.melee then n=i;break end end
F.ui.selected=n;F.ui.focus=nil;F.ui.revealing=true;F.draw()
assert(d.answer.shown and d.answer.advice.text:find("受击 %d 次") and not d.answer.send.shown and not d.answer.guide.shown)
-- Nobody sends from the sample, and nobody in combat.
F.showDemo();F.open("Overview");assert(b.shown and not b.enabled)
F.leaveDemo();F.open("Overview");assert(b.enabled)
Combat=true;fire("PLAYER_REGEN_DISABLED");F.draw();assert(not b.enabled)
Combat=false;fire("PLAYER_REGEN_ENABLED")
local before=#sent
Combat=true;b.scripts.OnClick(b,"LeftButton");Combat=false
assert(#sent==before and not F.ui.menu)

-- CASE The evening keeps every attempt, says of a lost report what its record knows, and goes on where a report opens
local clock=1767441600+20*3600
function time() return clock end
function date(form,at) return at and os.date("!"..form,at) or WallClock end
local starfall=1294728
local function record(n,encounter,result,ago,more)
    local r={n=n,encounter=encounter,result=result,map=2981,size=20,length=100,when=clock-ago,at=os.date("!%H:%M",clock-ago)}
    for key,value in pairs(more or {}) do r[key]=value end
    return r
end
ForeverLensDB={pulls={
    record(1,3337,"kill",7200,{length=240,deaths=0}),
    record(2,3341,"wipe",3600,{deaths=18,first=41,spell=starfall,fell=52,till=59,group=6,cause=starfall,hits=5,before=2}),
    record(3,3341,"wipe",3000,{deaths=1,first=70,spell=6603}),
    record(4,3341,"wipe",2400,{length=6,reset=true,deaths=0}),
    record(5,3341,"wipe",1800),
}}
Zone,InstanceID="raid",2981
setup()
local name=F.encounters[3341].name
local s=F.sample()
start(name);advance(s.duration);clock=clock+s.duration
feed(1,name,s);WallClock="20:01"
finish(name,0);advance(8)
F.open("evening")
local v=F.pages.evening.frame
-- Blocks from the oldest to the newest. A reset is none of them. Only the last one has a report.
assert(listed()==name.." 未击杀 wwwW\n"..F.encounters[3337].name.." 击杀 04:00 k",listed())
assert(words(v.summary)=="首领 已击杀 1 · 未击杀 1 开怪 5 次 首领战 11 分钟",words(v.summary))
assert(F.ui.pageSub.text=="1 月 4 日 周日  ·  海加尔峰  ·  20 人",F.ui.pageSub.text)
-- The newest one is chosen: its number, its hour, the span of the collapse and the answer to it.
assert(v.title.text==name and v.fight.index==1 and v.when.text:find("^第 4 次  ·  ") and v.toll.text=="共阵亡 17 次")
assert(words(v.told)=="01:17–01:21 · 3 人阵亡 · 3 人死于 星辰坠落",words(v.told))
assert(v.advice.shown and v.advice.text:gsub("\n",""):find("^星辰坠落锁定落点后") and v.open.caption.text=="查看第 4 次的战报" and v.deaths.shown and not v.gone.shown)
-- The table has the newest on top: number, hour, result, length, collapse, the first death.
local function row(n)
    local list={}
    for i,cell in ipairs(v.rows[n].cells) do list[i]=cell.text end
    return table.concat(list," ").." "..words(v.rows[n].first)
end
assert(row(1):find("^4 %d%d:%d%d 未击杀 01:44 01:17 01:17 · 星辰坠落$"),row(1))
assert(row(2):find("^3 %d%d:%d%d 未击杀 01:40 — —$") and row(3):find("^2 %d%d:%d%d 未击杀 01:40 — 01:10 · 近战攻击$"),row(2)..row(3))
assert(row(4):find("^1 %d%d:%d%d 未击杀 01:40 00:52 00:41 · 星辰坠落$") and not v.rows[5].shown)
-- The report of an older attempt is gone, its record is not. Two of three things say so: the hollow block and the line.
local oldest=v.bosses[1].blocks[1]
assert(oldest.bed.shown and not v.bosses[1].blocks[4].bed.shown and oldest.tip:find("战报打不开了",1,true))
click(oldest)
assert(v.fight.r.n==2 and v.rows[4].chosen.shown and v.gone.shown and not v.open.shown and not v.deaths.shown)
-- There is no room for those before them. How many fell in all is said above.
assert(words(v.told)=="00:52–00:59 · 6 人阵亡 · 5 人死于 星辰坠落",words(v.told))
assert(v.toll.text=="共阵亡 18 次" and v.bosses[1].under.shown and v.bosses[1].under.x>=oldest.x and v.bosses[1].under.x+v.bosses[1].under.w<=oldest.x+oldest.w)
click(oldest);assert(F.ui.view=="evening" and v.fight.r.n==2)
-- One death alone, and a pull whose deaths nobody read.
click(v.rows[3]);assert(words(v.told):find("^01:10 · 1 人阵亡") and v.toll.text=="")
click(v.rows[2]);assert(words(v.told)=="没有读到这一场的阵亡。" and v.toll.text=="" and not v.advice.shown)
-- The other boss: a kill nobody died in.
click(v.bosses[2]);assert(v.title.text==F.encounters[3337].name and words(v.told)=="无人阵亡" and v.fight.r.n==1 and not v.rows[2].shown)
-- Back to the last attempt. The second click opens it, and the deaths have a way of their own.
click(v.bosses[1].blocks[4]);assert(F.ui.view=="evening" and v.fight.index==1)
click(v.bosses[1].blocks[4]);assert(F.ui.view=="report" and F.tab=="Overview" and F.ui.report.sub.text:find("第 4 次",1,true))
F.open("evening");click(v.deaths);assert(F.ui.view=="report" and F.tab=="Deaths")
-- Whoever comes back begins at the fight of the report, not at what was looked at before.
F.open("evening");click(v.bosses[2]);click(F.ui.nav.report);F.open("evening")
assert(v.boss.encounter==nil and v.boss.name==name and v.fight.index==1)

-- CASE A list that is longer than its window never ends with the name of an instance, and an attempt that is chosen comes into view
local clock=1767441600+20*3600
function time() return clock end
setup()
-- Two instances with two bosses each, a third and a fourth with one, and sixteen attempts at the first boss of all.
local list,zones={},{}
for id,boss in pairs(F.encounters) do
    local key=boss.zone.key
    if not zones[key] then zones[key]={key=key};zones[#zones+1]=zones[key] end
    table.insert(zones[key],id)
end
table.sort(zones,function(a,b) return a.key<b.key end)
local function add(encounter,result,times)
    for i=1,times do
        local n=#list+1
        list[n]={n=n,encounter=encounter,result=result,length=60+n,when=clock-7200+n*60,at="18:"..(10+n),deaths=1,first=50}
    end
end
local wide={}
for _,z in ipairs(zones) do table.sort(z);if #z>=3 then wide[#wide+1]=z end end
add(wide[1][1],"wipe",16)
for _,id in ipairs({wide[2][1],wide[3][1],wide[4][1],wide[4][2],wide[1][2],wide[1][3]}) do add(id,"kill",1) end
F.db.pulls=list
F.open("evening")
local v=F.pages.evening.frame
local seen=0
for _=0,12 do
    local lines={}
    for line in (listed().."\n"):gmatch("(.-)\n") do lines[#lines+1]=line end
    assert(not lines[#lines]:find("^%["),listed())
    if lines[1]:find("^%[") then seen=seen+1 end
    -- Nothing stands below the rule at the foot.
    for _,b in ipairs(v.bosses) do assert(not b.shown or b.y+b.h<=v.list.h+2) end
    for _,b in ipairs(v.small) do assert(not b.shown or b.y+b.h<=v.list.h+2) end
    wheel(v.list,-1)
end
assert(seen>0)
local boss
for _,b in ipairs(v.bosses) do if b.shown and b.name.text==F.encounters[wide[1][1]].name then boss=b end end
-- Twelve blocks and the number of those before them.
assert(boss and boss.plus.text=="+4" and boss.blocks[12].shown and boss.tries.text=="开怪 16 次" and boss.blocks[1].fight.r.n==5)
click(boss.blocks[1])
local found
for _,b in ipairs(v.rows) do if b.shown and b.chosen.shown then found=b end end
assert(found and found.fight.r.n==5 and v.scroll.bar.shown)
-- The table scrolls through all sixteen of them.
for _=1,20 do wheel(v.card,1) end
assert(v.rows[1].fight.r.n==16)
for _=1,20 do wheel(v.card,-1) end
local last
for _,b in ipairs(v.rows) do if b.shown then last=b end end
assert(last.fight.r.n==1 and last.y+last.h<=v.card.h)
-- Looking around makes nothing new, once every page has been seen.
click(F.ui.nav.report);F.open("evening")
for i=1,4 do click(v.filter.items[i]) end
click(v.filter.items[1])
local made=#UIObjects
for _,b in ipairs(v.bosses) do if b.shown then click(b) end end
for i=1,4 do click(v.filter.items[i]);wheel(v.list,-1);wheel(v.list,1) end
click(F.ui.nav.report);F.open("evening")
assert(#UIObjects==made and Violations==0)

-- CASE The frame around the first cluster scrolls with the deaths, and a feigned death of one's own has its card
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local s=F.sample()
for i,row in ipairs(s.stats.Deaths.rows) do row.time=i<=9 and i*5 or 50+i*2 end
start(name);advance(s.duration)
feed(1,name,s)
finish(name,0);advance(8)
F.open("Deaths")
local v=F.sections.Deaths.frame
local rows,frame=v.roll.rows,v.roll.frame.bed[1]
local group=F.current.review.group
local from,to
for i,row in ipairs(F.current.stats.Deaths.rows) do if row==group[1] then from=i elseif row==group[#group] then to=i end end
assert(from==10 and to==14)
-- Every row stands on the page, and the frame holds those of the cluster and no other.
local function framed()
    local inside=0
    for i,b in ipairs(rows) do
        if b.shown then
            assert(b.y+b.h<=v.rule.y,i)
            local held=frame.shown and b.y>=frame.y and b.y+b.h<=frame.y+frame.h
            assert(held==(b.index>=from and b.index<=to),b.index)
            inside=inside+(held and 1 or 0)
        end
    end
    return inside
end
-- It is closed at the foot of the list as well, where the cluster goes on below.
assert(framed()==3 and v.thumb.bar.shown and rows[12].index==12)
wheel(v,-1);assert(rows[1].index==4 and framed()==5)
wheel(v,-1);assert(rows[1].index==6 and rows[12].index==17 and framed()==5)
for _=1,3 do wheel(v,1) end;assert(rows[1].index==1)
-- The chosen death is the tall mark on the line of the fight, wherever the list stands.
click(rows[7])
local tall=0
for i,mark in ipairs(v.lane.marks) do if mark.shown and mark.h>14 then tall=tall+1;assert(i==7) end end
assert(tall==1 and rows[7].cap.shown and not rows[6].cap.shown)
-- A hunter's record that may be a trick: the player's own, with every word the line can have.
raidSession(2,90,9)
local row=Data[2][9].combatSources[2]
row.classFilename="HUNTER"
Recaps[2][1].currentHP,Recaps[2][1].overkill=400,-1
F.refresh(true);F.select(1);F.open("Deaths")
click(rows[2])
assert(words(v.detail.who)=="Test2 我 01:04 待核实 · 可能是假死",words(v.detail.who))

-- CASE Only output has a first and a last, and a short list has room for taller rows
setup()
Enum.DamageMeterType.EnemyDamageTaken=10
local s=F.sample()
Zone,InstanceID="raid",2981
feed(1,"月蚀女祭司",s)
F.refresh(true);F.open("DamageDone")
local v
local function ranks(key)
    F.kit.visit(key)
    v=F.sections.Ranking.frame
    local list={}
    for _,b in ipairs(v.rows) do if b.shown then list[#list+1]=b.rank.text end end
    return table.concat(list," "):gsub("%s+$","")
end
assert(ranks("DamageDone")=="1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20" and v.rows[1].tall==20)
assert(ranks("HealingDone")=="1 2 3 4" and v.rows[1].tall==40 and v.rows[2].y==v.rows[1].y+40)
assert(ranks("Absorbs")=="1 2")
for _,key in ipairs({"DamageTaken","AvoidableDamageTaken","EnemyDamageTaken"}) do assert(ranks(key)=="",key) end
-- Every row stays in its place and every part of it in the row, however tall it is.
for count=1,20 do
    raidSession(1+count,60,count)
    F.refresh(true);F.select(1);ranks("DamageDone")
    local last=v.rows[count]
    assert(last.shown and last.y+last.h<=v.h and last.tall>=20,count)
    for _,part in ipairs({last.name,last.rank,last.cells[1],last.cells[2],last.cells[3]}) do assert(part.y+part.h<=last.h+.01,count) end
    assert(last.name.x+last.name.w<=last.start and last.start+last.reach<=last.cells[1].x)
end

-- CASE A party that wiped has the verdict over its table, and without a length nobody has a rate
setup()
Zone,InstanceID="party",329
local boss=F.encounters[484]
Combat=true;fire("PLAYER_REGEN_DISABLED");fire("ENCOUNTER_START",484,boss.name,1,5)
advance(80)
session(1,boss.name,80,5)
fire("ENCOUNTER_END",484,boss.name,1,5,0)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
F.open("Overview")
local v=F.sections.Overview.frame
local p=v.layouts.party
local t=p.table
assert(v.which=="party" and p.strip.shown and words(p.strip.line)=="01:02–01:06 · 3 人阵亡 · 3 人死于 Starfall")
assert(words(p.strip.right):find("今晚第 1 次",1,true) and t.y>=p.strip.h)
local last=t.rows[5]
assert(last.shown and not t.rows[6].shown and t.y+t.totals[1].y+t.totals[1].h<=v.h)
assert(t.rows[1].cells[7].text.text=="1" and t.rows[1].cells[7].note.text=="01:02" and t.rows[4].cells[7].text.text=="0" and t.totals[7].text=="3")
assert(t.heads[1].caption.text=="秒伤" and t.totals[1].text=="188" and t.totals[5].text=="15,000")
-- The strip belongs to a wipe. After a kill the table begins at the top.
Combat=true;fire("PLAYER_REGEN_DISABLED");fire("ENCOUNTER_START",484,boss.name,1,5)
advance(80)
session(2,boss.name,80,5)
fire("ENCOUNTER_END",484,boss.name,1,5,1)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
F.open("Overview")
assert(v.which=="party" and not p.strip.shown and t.y<10 and t.rows[1].h>=52)
-- The client did not say how long it was. The sums are known, what they are for each second is not.
F.current.duration=nil;F.draw()
assert(t.heads[1].caption.text=="秒伤" and t.totals[1].text=="—" and t.totals[3].text~="—")
-- Nobody healed. The column keeps its name, and nothing is nothing for any length.
Data[2][2].combatSources={}
F.refresh(true);F.select(1)
assert(t.heads[2].caption.text=="秒疗" and t.totals[2].text=="0" and t.rows[1].cells[2].text.text=="0")
F.current.duration=nil;F.draw()
assert(t.heads[2].caption.text=="秒疗" and t.totals[2].text=="0")

-- CASE Hidden names stay hidden on every page of a fight, in every list, card and tooltip
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local s=F.sample()
local people={}
for _,row in ipairs(s.stats.DamageDone.rows) do people[#people+1]=row.name end
local function seen(where)
    for _,o in ipairs(UIObjects) do
        if o:IsVisible() then
            for _,text in ipairs({o.text or "",type(o.tip)=="string" and o.tip or ""}) do
                for _,who in ipairs(people) do assert(not text:find(who,1,true),where..": "..text) end
            end
        end
    end
end
local function look(where)
    for _,tab in ipairs(F.tabs) do
        F.open(tab);seen(where.." "..tab)
        if tab=="HealingDone" or tab=="DamageTaken" then variant(tab,2);seen(where.." "..tab.." 2");variant(tab,1) end
    end
    F.open("evening");seen(where.." evening")
end
start(name);advance(s.duration);feed(1,name,s);finish(name,0);advance(8)
F.open("Overview")
F.db.hideNames=true
look("wipe")
start(name);advance(s.duration);feed(2,name,s);finish(name,1);advance(8)
look("kill")
-- Six people have the one table.
local few=F.sample()
for _,data in pairs(few.stats) do
    local kept={}
    for _,row in ipairs(data.rows) do if row.enemy or few.alias[row.person]<=6 then kept[#kept+1]=row end end
    data.rows=kept
end
start(name);advance(few.duration);feed(3,name,few);finish(name,0);advance(8)
F.open("Overview");assert(F.sections.Overview.frame.which=="party")
look("party")
-- With names shown the same pages have them, so the check above looks in the right places.
F.db.hideNames=nil
assert(not pcall(look,"shown"))

-- CASE Going through the pages of two fights makes no new frames once each has been seen
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
for id=1,3 do
    local s=F.sample()
    start(name);advance(s.duration);feed(id,name,s);finish(name,id==2 and 1 or 0);advance(8)
end
local function tour()
    for i=1,3 do
        F.select(i)
        for _,tab in ipairs(F.tabs) do
            F.open(tab)
            if tab=="HealingDone" or tab=="DamageTaken" then variant(tab,2);variant(tab,1) end
        end
        for _,key in ipairs({"Ranking","Deaths"}) do
            local v=F.sections[key].frame
            wheel(v,-1);wheel(v.detail,-1);wheel(v,1)
        end
        F.open("evening")
    end
end
tour()
local made=#UIObjects
tour()
assert(#UIObjects==made and Violations==0)

-- CASE The evening fills in by itself while the fights from before a reload are read again
local clock=1767441600+20*3600
function time() return clock end
function date(form,at) return at and os.date("!"..form,at) or WallClock end
local name="月蚀女祭司"
Pulled[name]=true
local fights,pulls={},{}
for i=1,16 do
    session(i,name,90+i,20)
    fights[i]={id=i,name=name,length=90+i,result="wipe",encounter=3341,size=20,pull=i}
    pulls[i]={n=i,encounter=3341,result="wipe",map=2981,size=20,length=90+i,when=clock-3600+i*300,at="19:0"..i}
end
ForeverLensDB,ForeverLensAccount={fights=fights,pulls=pulls},{seen=true}
Zone,InstanceID="raid",2981
fire("ADDON_LOADED","ForeverLens");fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",false,true)
F.open("evening")
local v=F.pages.evening.frame
local function known()
    local n,all=0,0
    for _,b in ipairs(v.rows) do if b.shown then all,n=all+1,n+(b.cells[5].text=="01:02" and 1 or 0) end end
    return n,all
end
assert(known()==0 and words(v.told)=="没有读到这一场的阵亡。")
-- One a second, the oldest first, because the client drops that one next.
for _=1,16 do wheel(v.card,-1) end
advance(4);local some=known();advance(1);assert(some>0 and known()==some+1)
advance(20)
local n,all=known()
assert(n==all and n>=6 and words(v.told)=="01:02–01:06 · 3 人阵亡 · 3 人死于 星辰坠落")

-- CASE A saved pull never says that nobody fell when the list was incomplete, undated or unconfirmed
setup()
Zone,InstanceID="raid",2981
local name="月蚀女祭司"
local function pull(id,change)
    start(name);advance(100)
    session(id,name,100,20)
    change(Data[id][9].combatSources)
    finish(name,0);advance(8)
    local r=F.db.pulls[#F.db.pulls]
    F.open("evening")
    local v=F.pages.evening.frame
    assert(v.fight.r==r)
    return r,words(v.told),v
end
local function undated(rows) for _,row in ipairs(rows) do row.deathTimeSeconds=nil end end
local r,told,v=pull(1,undated)
assert(r.deaths==3 and not r.first and told=="阵亡记录不完整" and v.toll.text=="共阵亡 3 次" and v.deaths.shown)
-- A hunter's record that may be a trick is neither a death nor none.
r,told,v=pull(2,function(rows)
    rows[2],rows[3]=nil,nil
    rows[1].classFilename="HUNTER"
    Recaps[1][1].currentHP,Recaps[1][1].overkill=400,-1
end)
assert(r.deaths==0 and r.pending==1 and told=="1 条阵亡记录待核实" and v.toll.text=="" and v.deaths.shown)
assert(F.recall(r).tone=="gold" and F.verdict(F.current).count==told)
-- The confirmation comes later and stays. A list with holes after it changes nothing.
Recaps[1][1].currentHP,Recaps[1][1].overkill=90,10
F.refresh(true)
assert(r.deaths==1 and not r.pending and r.first==62 and words(v.told):find("^01:02 · 1 人阵亡"))
Data[2][9].combatSources[1]=SECRET
F.refresh(true)
assert(r.deaths==1 and not r.pending and r.first==62)
-- What cannot be read is not known, and no death at all is.
r,told,v=pull(3,function(rows) for i=1,3 do rows[i]=SECRET end end)
assert(not r.deaths and told=="没有读到这一场的阵亡。")
r,told,v=pull(4,function(rows) for i=3,1,-1 do rows[i]=nil end end)
assert(r.deaths==0 and not r.pending and told=="无人阵亡" and F.recall(r).tone=="green" and not v.deaths.shown)
local saved=F.pulls.load({{n=1,encounter=3341,result="wipe",deaths=0,pending=1,when=time()}})
assert(saved[1].pending==1)

-- CASE English pages of a fight and of the evening have no Chinese on them
C_Spell.GetSpellName=function(id) return "Spell "..id end
setup()
Zone,InstanceID="raid",2981
local boss=F.encounters[3341]
local function clean(where)
    for _,o in ipairs(UIObjects) do
        if o:IsVisible() then
            for _,text in ipairs({o.text or "",type(o.tip)=="string" and o.tip or ""}) do
                assert(not text:find("[\228-\233][\128-\191][\128-\191]") and not text:find("，",1,true) and not text:find("。",1,true),where..": "..text)
            end
        end
    end
end
local function look(where)
    for _,key in ipairs(F.tabs) do
        F.open(key);clean(where.." "..key)
        if key=="HealingDone" or key=="DamageTaken" then variant(key,2);clean(where.." "..key.." 2");variant(key,1) end
    end
    F.open("evening");clean(where.." evening")
end
F.showDemo();look("sample");F.leaveDemo()
local s=F.sample()
start(boss.name);advance(s.duration);feed(1,boss.name,s);finish(boss.name,0);advance(8)
look("wipe")
-- Nothing to list, nothing to read, a feigned death, a reset and a lost report.
start(boss.name);advance(90);session(2,boss.name,90,7)
Data[2][2],Data[2][8],Data[2][5].combatSources=nil,nil,{}
local row=Data[2][9].combatSources[1]
row.classFilename="HUNTER";Recaps[1][1].currentHP,Recaps[1][1].overkill=400,-1
finish(boss.name,1);advance(8)
look("gaps")
start(boss.name);advance(5);session(3,boss.name,5,5)
for _,meta in ipairs(F.metrics) do Data[3][meta.index].combatSources={} end
finish(boss.name,0);advance(8)
session(4,"Someone",40,3);F.refresh(true);F.select(1)
look("party")
-- A pull of which only the record is left, and one that nobody could read.
table.insert(F.db.pulls,1,{n=.6,encounter=3341,result="wipe",length=50,when=time()-500,at="19:10"})
table.insert(F.db.pulls,1,{n=.5,encounter=3341,result="wipe",length=60,when=time()-600,at="19:00",deaths=2,first=30,spell=5})
F.open("evening")
local v=F.pages.evening.frame
for _,b in ipairs(v.bosses[1].blocks) do if b.shown then click(b);clean("attempt") end end
assert(v.bosses[1].blocks[1].bed.shown)
click(v.bosses[1].blocks[1]);assert(v.gone.shown);clean("lost")
F.ui.clip="x";F.toggleMenu("clip");clean("copy box")

-- CASE A fight that cannot be read keeps the evening open, says so and can be tried again after a refresh
setup()
Zone,InstanceID="raid",2981
local boss=F.encounters[3341]
for id=1,2 do
    start(boss.name);advance(80+id);session(id,boss.name,80+id,20);finish(boss.name,0);advance(8)
end
F.open("evening")
local v=F.pages.evening.frame
local older=entry(2)
local function tone() return table.concat(v.count.color," ",1,3) end
local plain=tone()
assert(v.count.text=="共 2 场")
-- The client lists the older fight and gives nothing for it.
local kept=Data[1];Data[1]={};F.cache[1]=nil;F.kept[1]=nil
click(older);click(older)
assert(F.ui.view=="evening" and v.count.text:find("暂时读不出来",1,true) and v.count.text:find("刷新统计",1,true) and tone()~=plain)
assert(not v.open.enabled and not v.deaths.enabled and v.fight.index==2)
-- The refresh takes the notice away. Without the numbers the next try ends the same way.
click(v.reload)
assert(v.count.text=="共 2 场" and v.demo.shown and tone()==plain and v.fight.index==2 and v.open.enabled)
click(v.open)
assert(F.ui.view=="evening" and tone()~=plain)
Data[1]=kept
click(v.reload);click(v.open)
assert(F.ui.view=="report" and F.index==2)
F.open("evening");pick(1);assert(F.ui.view=="report" and F.index==1)
-- A notice stands beside the way to the sample, has the line to itself, or two of them.
F.open("evening")
local function said(n) F.hint=string.rep("统计",n);F.draw();return v.demo.shown and "beside" or v.count.h>30 and "double" or "alone" end
assert(said(6)=="beside" and v.count.w<v.demo.x)
assert(said(14)=="alone" and v.count.w==392 and F.kit.measure(v.count.text,12)>v.demo.x)
assert(said(30)=="double" and v.count.w==392)

-- CASE A column of the deaths without a single value has no heading
setup()
Zone,InstanceID="raid",2981
local boss=F.encounters[3341]
local function pull(id,change)
    start(boss.name);advance(90);session(id,boss.name,90,20)
    for i,row in ipairs(Data[id][9].combatSources) do
        row.deathRecapID=id*100+i
        local recap={}
        for n,e in ipairs(Recaps[i]) do recap[n]={};for k,value in pairs(e) do recap[n][k]=value end end
        Recaps[id*100+i]=recap
        change(row,recap)
    end
    finish(boss.name,0);advance(8);F.open("Deaths")
end
local function heads()
    local list={}
    local v=F.sections.Deaths.frame
    for _,label in ipairs(v.heads) do list[#list+1]=label.shown and label.text or "-" end
    list[#list+1]="|"
    for i=3,1,-1 do local label=v.detail.heads[i];list[#list+1]=label:IsVisible() and label.text or "-" end
    return table.concat(list," ")
end
pull(1,function() end)
assert(heads()=="时间 成员 最后一击 受击前生命 | 数值 期间治疗 受击前生命",heads())
-- One of them is enough.
pull(2,function(row,recap) if row.name~="Test3" then for _,e in ipairs(recap) do e.currentHP=nil end end end)
assert(heads()=="时间 成员 最后一击 受击前生命 | 数值 - -",heads())
click(F.sections.Deaths.frame.roll.rows[3]);assert(heads()=="时间 成员 最后一击 受击前生命 | 数值 期间治疗 受击前生命",heads())
pull(3,function(row,recap) for _,e in ipairs(recap) do e.currentHP=nil end end)
assert(heads()=="时间 成员 最后一击 - | 数值 - -",heads())
pull(4,function(row) Recaps[row.deathRecapID]={} end)
assert(heads()=="时间 成员 - - | - - -",heads())
pull(5,function() Data[5][9].combatSources={} end)
assert(heads()=="- - - - | - - -",heads())

-- CASE Enemy view distinguishes adds by NPC and stable GUID, remembers the group and sums just one dimension
setup()
Enum.DamageMeterType.EnemyDamageTaken=10
raidSession(1,100,3)
local sources={}
Data[1][10]={combatSources=sources,totalAmount=1760}
Details[1][10]={}
local function add(name,npc,suffix,value,member,spell)
    local id="Creature-0-1-2-3-"..npc.."-"..suffix
    sources[#sources+1]={name=name, sourceGUID=id, sourceCreatureID=npc, totalAmount=value}
    Details[1][10][id]={combatSpells={{spellID=spell,totalAmount=value,combatSpellDetails={unitName=member,amount=value}}}}
end
add("Boss",92,"0A",1000,"Test1",511)
add("Guard",90,"02",240,"Test2",133)
add("Guard",90,"01",120,"Test2",116)
add("Guard",91,"01",400,"Test1",133)
F.refresh(true)
local s=F.current
local data,units=F.enemyView(s),F.enemyView(s,false,true)
assert(data.total==1760 and #data.rows==3 and #units.rows==4 and units.canSplit)
local g=data.rows[3]
assert(g.npc==90 and g.label=="Guard · NPC 90 ×2" and g.amount==360)
assert(units.rows[3].label=="Guard · NPC 90 #2" and units.rows[4].label=="Guard · NPC 90 #1")
assert(not sources[2].label and s.people==3)
local members,byUnit,both=F.enemyParts(s,g,false)
assert(byUnit and both and #members.rows==1 and members.sum==360 and members.rows[1].mine)
local skills=F.enemyParts(s,g,true)
assert(skills.sum==360 and #skills.rows==2 and skills.rows[1].amount==240 and skills.rows[2].amount==120)
F.open("DamageDone")
local v=F.sections.Ranking.frame
assert(v.openEnemies.shown)
click(v.openEnemies)
assert(F.tab=="EnemyDamageTaken" and v.split.shown and v.canSplit and not F.ui.enemyTaken)
click(v.rows[3]); click(v.split)
assert(v.count==4 and v.selectedEnemy.label=="Guard · NPC 90 #2")
click(v.rows[4]);click(v.toTeam);click(v.toEnemy)
assert(F.ui.enemySplit and v.selectedEnemy==units.rows[4])
click(v.split)
assert(v.selectedEnemy==g and v.rows[3].chosen.shown)
click(v.detail.skills)
assert(v.detail.rows[1].total.text=="240" and v.detail.rows[2].total.text=="120")
click(v.detail.members)
assert(v.detail.rows[1].total.text=="360" and not v.detail.rows[2].shown)
F.db.hideNames=true;F.draw()
assert(v.detail.rows[1].name.text==F.me and not v.detail.rows[1].tip:find("Test2"))
click(v.toTeam)
assert(not v.canSplit and F.ui.enemyTaken and v.rows[1].name.text=="未归属来源")
tab("DamageTaken")
assert(v.openEnemies.shown)
click(v.openEnemies)
assert(F.tab=="EnemyDamageTaken" and F.ui.enemyTaken)
tab("HealingDone")
assert(not v.openEnemies.shown and not v.toEnemy.shown and not v.split.shown and not v.detail.skills.shown)

-- CASE Enemy view aggregates hostile names and conserves victims without inventing spawn identities
setup()
raidSession(1,45,3)
Enum.DamageMeterType.EnemyDamageTaken=10
Data[1][10]={combatSources={{name="Elite",sourceCreatureID=100,totalAmount=100}}}
local function hit(id,name,n,part,flags)
    local unit=flags or {isMob=true}
    unit.unitName,unit.amount=name,part or n
    return {spellID=id,totalAmount=n,combatSpellDetails=unit}
end
Details[1][7].A1.combatSpells={hit(1,"Elite",1000),hit(1,"Archer",1200,600),hit(1,"Test2",300),
    hit(2,"Unknown player",100,nil,{unitClassFilename="MAGE"}),hit(1,"Cat",100,nil,{isPet=true}),
    hit(1,SECRET,200),hit(2,"Wrong",100,105)}
Details[1][7].A2.combatSpells={hit(1,"Elite",500),{spellID=0,totalAmount=1500,creatureName="Archer"}}
Details[1][7].A3.combatSpells={hit(1,"Elite",2000)}
F.refresh(true)
local s=F.current
local incoming=F.enemyView(s,true,true)
assert(incoming.total==6000 and #incoming.rows==3 and not incoming.canSplit)
local a,b,other=(unpack or table.unpack)(incoming.rows)
assert(a.name=="Archer" and a.amount==2100 and b.name=="Elite" and b.amount==1500)
assert(other.unknown and other.amount==2400)
assert(a.members.rows[1].mine and a.members.rows[1].amount==1500 and a.abilities.rows[1].spell==0)
assert(#b.members.rows==2 and #b.abilities.rows==1 and b.abilities.sum==1500)
assert(other.members.sum==2400 and other.abilities.sum==1400 and other.abilities.rows[3].rest)
F.open("EnemyDamageTaken")
local v=F.sections.Ranking.frame
assert(v.selectedEnemy.name=="Elite" and not v.canSplit)
click(v.toTeam)
assert(F.ui.enemyTaken and v.selectedEnemy==b and F.ui.selected==2)
click(v.rows[1]); click(v.detail.skills)
assert(v.detail.rows[1].name.text=="近战攻击" and v.detail.rows[1].total.text=="1,500")
F.db.hideNames=true;click(v.detail.members)
assert(v.detail.rows[1].name.text==F.me and v.detail.rows[2].name.text=="成员 1")
Combat=true
local calls=ApiCalls
click(v.toEnemy);click(v.toTeam)
assert(ApiCalls==calls and not v.canSplit)
Combat=false

-- CASE Enemy view keeps conflicting spawns from cancelling gaps in the same group
setup()
session(1,"Boss",45,3)
Enum.DamageMeterType.EnemyDamageTaken=10
local first,second="Creature-0-1-2-3-11-01","Creature-0-1-2-3-11-02"
Data[1][10]={combatSources={{name="Guard",sourceGUID=first,totalAmount=100},{name="Guard",sourceGUID=second,totalAmount=100}}}
local function detail(n,m)
    return {combatSpells={{spellID=133,totalAmount=n,combatSpellDetails={unitName="Test2",amount=m}}}}
end
Details[1][10]={[first]=detail(130,70),[second]=detail(70,130)}
local function strike(name)
    return {spellID=133,totalAmount=1000,creatureName="Guard",combatSpellDetails={unitClassFilename="MAGE",unitName=name,amount=800}}
end
Details[1][7].A1.combatSpells={strike("Test1"),strike("Test3")}
local s=F.snapshot({id=1,name="Boss"})
local g=F.enemyView(s).rows[1]
local members=F.enemyParts(s,g,false)
local skills=F.enemyParts(s,g,true)
assert(g.amount==200 and g.partial and members.sum==70 and skills.sum==70)
assert(members.rows[2].rest and members.rows[2].amount==130 and skills.rows[2].rest and skills.rows[2].amount==130)
local incoming=F.enemyView(s,true)
assert(incoming.rows[1].name=="Guard" and incoming.rows[1].amount==800)

-- CASE Enemy view does not query ambiguous creature IDs, lose partial amounts or latch a combat read
setup()
session(1,"Boss",30,2)
Enum.DamageMeterType.EnemyDamageTaken=10
Data[1][10]={combatSources={{name="Guard",sourceCreatureID=500,totalAmount=125},{name="Guard",sourceCreatureID=500,totalAmount=68}}}
local s=F.snapshot({id=1,name="Boss"})
local data=F.enemyView(s)
assert(data.partial and not data.canSplit and #data.rows==1 and data.rows[1].amount==193)
local calls=ApiCalls
local list=F.enemyParts(s,data.rows[1])
assert(#list.rows==0 and ApiCalls==calls)
Combat=true
local locked=F.enemyView(s,true)
assert(not s.enemyIncoming and locked.rows[1].unknown and calls==ApiCalls)
Combat=false
Details[1][7].A1.combatSpells={{spellID=1,totalAmount=2000,creatureName="Shadow"}}
assert(F.enemyView(s,true).rows[1].name=="Shadow")
assert(s.enemyIncoming.rows[2].unknown and s.enemyIncoming.rows[2].amount==1000)

-- CASE Enemy import reads both sides of one selected spawn separately, rejects unsafe or partial pastes and survives no meter
setup()
local text="FLE1,模拟首领,00:00:45,31,0;E,守卫 #2,70001,1,5400,500,780;N,2,2;P,1482,Hero,500,0;P,1485,Friend,0,780;S,75,自动射击,500,0;S,99009,猛击,0,780;END"
local data=assert(F.parseEnemy(text))
assert(data.out.amount==500 and data.taken.amount==780 and data.npc==70001 and data.units==1)
assert(data.out.members.rows[1].class=="MAGE" and data.taken.abilities.rows[1].spell==99009)
for _,bad in ipairs({SECRET,123,text..";END",text:sub(1,-4),text:gsub(",500,0;",",501,0;",1),text:gsub(",780;END",",781;END"),
    text:gsub("Hero","|Hitem:123"),text:gsub("Hero",string.char(255)),text:gsub(";N,2,2",";N,3,2"),text:gsub("5400","32000"),
    text:gsub("hero","bad"):gsub("Hero","a,b"),text:gsub("1482","-1"),text:gsub("00:00:45","25:00:00"),string.rep("a",33000)}) do
    assert(not F.parseEnemy(bad))
end
SlashCmdList.FOREVERLENS("enemies import")
local p=F.pages.enemyImport.frame
assert(F.ui.view=="enemyImport" and p.help.shown and not p.out.shown and p.box.shown)
local old=F.current
p.input:SetText(text);p.input.scripts.OnEnterPressed()
assert(F.current==old and p.data and p.data.target=="守卫 #2")
assert(p.out.rows[1].name.text=="Hero" and p.taken.rows[1].name.text=="Friend" and p.input:GetText()=="")
click(p.taken.skills)
assert(p.taken.rows[1].name.text=="猛击" and p.out.rows[1].name.text=="Hero")
F.db.hideNames=true;F.draw()
assert(p.out.rows[1].name.text=="成员 1" and not p.out.rows[1].tip:find("Hero"))
local kept=p.data
p.input:SetText("FLE1,broken");click(p.load)
assert(p.data==kept and p.bad and p.input:GetText()=="")
Combat=true;F.draw()
assert(not F.parseEnemy(text) and not p.box.shown and p.locked.shown and p.data==kept)
Combat=false;F.draw();click(p.remove)
assert(p.help.shown and not p.data and not p.out.shown and p.out.snapshot==nil)
p.input:SetText((text:gsub(",31,0;",",31,1;"):gsub("70001,1","70001,10")))
click(p.load)
assert(p.data.units==10 and p.data.demo and words(p.title):find("×10",1,true))
click(p.back)
assert(F.ui.view=="report" and F.current==old)
