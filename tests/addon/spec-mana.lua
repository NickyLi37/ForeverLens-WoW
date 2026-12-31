-- The mana tab: personal recordings and the import from the companion app.

-- CASE A readable bar gives the curve, its three figures and what the rises were made of
setup();F.db.glance="off"
manaPull("Warden");session(1,"Warden",178,20);finish("Warden",0);advance(3)
F.open("Overview");click(F.ui.report.mana)
local v=F.pages.mana.frame.mine
local c,p=v.live,F.personalMana.latest
assert(c.shown and not v.veiled and v.fight==p and p.name=="Warden" and p.clock=="21:42")
-- Two potions, a rune and three procs were told apart. The rest of the rises has no name.
assert(p.rise==7480 and p.other==7480-2160-1050-600)
assert(c.figures[1].value.text=="13%" and c.figures[1].unit.text=="02:41" and c.figures[1].label.text=="最低蓝量")
assert(c.figures[2].value.text=="16%" and c.figures[2].label.text=="阵亡时")
assert(c.figures[3].value.text=="14" and c.figures[3].unit.text=="秒" and c.figures[3].label.text=="低于 20%")
assert(c.sum.label.text=="法力回升总计" and c.sum.value.text=="7,480")
local parts={}
for i,part in ipairs(c.parts) do if part.key.shown then parts[i]=part.key.name.text.." "..part.key.value.text end end
assert(table.concat(parts,"|")=="药水 2,160|符文 1,050|刹那洞见 600|未归因 3,670")
-- The bars of the parts fill the track from end to end.
local first,last=c.parts[1].bar,c.parts[4].bar
assert(first.x==c.track.x and math.abs(last.x+last.w-c.track.x-c.track.w)<.01)
local d=v.sheet
local function row(i)
    local b=d.rows[i]
    return table.concat({b.name.text,b.count.text,b.time.text,b.note.shown and b.note.text or "",b.net.text,b.last.text},"|")
end
assert(row(1)=="特效法力药水|2|00:37 · 02:42|耗蓝校正 ≈2,760|2,160|2/2")
assert(row(2)=="黑暗符文|1|01:23||1,050|1/1")
assert(row(3)=="刹那洞见 · 坚贞 4 件|4|00:19 · 00:50 · 01:13 · 02:12||600|3/4")
-- What happened while a buff was up is no figure of the buff, and it cannot be matched.
assert(row(4)=="激活|1|01:17 起 20 秒|期间回升 2,890 · 未归因 1,840|—|—")
assert(row(5)=="蓝龙光环|1|01:00 起 15 秒|期间回升 472 · 未归因 272|—|—")
assert(row(6)=="开战装备 · 每 5 秒回蓝|—|每 5 秒恢复 20 点法力||—|—" and not d.rows[7].shown)
assert(d.rows[6].tip:find("坚贞 3 件  +8",1,true))
assert(d.net.text=="同期净增" and d.last.text=="匹配次数" and F.pages.mana.frame.aside.caption.text=="")
assert(d.rows[3].tip:find("02:12  没有对得上的回升",1,true) and d.rows[1].tip:find("理论回蓝  2,700–4,500",1,true))

-- CASE Mana distinguishes the druid four-piece effect, fixed set MP5 and unobserved triggers
local m=manaSurface()
m.class="DRUID"
m.gear={[1]=226773,[5]=226776,[6]=226772,[8]=226774}
setup();start("Hydra");advance(4);finish("Hydra",1);advance(1)
local record=F.personalMana.latest
local set=manaRow(27782)
assert(not record.set and #record.rows==2 and set.count==0 and not set.low and not manaRow(450554))
assert(F.personalMana.label(set,record)=="自然的慷慨 · 狂野之心 4 件")
assert(record.rows[2].mp5==8 and record.rows[2].fixed=="狂野之心 3 件")
start("Hydra");advance(2);manaCast(27782,"gain");advance(1);finish("Hydra",1);advance(1)
assert(manaRow(27782).count==1 and manaRow(27782).low==200)
m.gear[8]=226772
start("Hydra");advance(3);finish("Hydra",1);advance(1)
assert(not manaRow(27782) and F.personalMana.latest.rows[1].mp5==8)

-- CASE Insight is visible for ten seconds, and a simultaneous Spirit boost blocks both estimates
local m=manaSurface()
m.allowBuffs=true
setup();start("Warden");advance(1)
m.buffs[1299796]={spellId=1299796,duration=10,expirationTime=Clock+10}
fire("UNIT_AURA","player")
advance(10);m.buffs={};fire("UNIT_AURA","player")
advance(5);finish("Warden",1);advance(1)
local insight=manaRow(1299796)
assert(insight.count==1 and insight.seconds==10 and insight.low==0 and insight.high==313 and not insight.net)
assert(F.personalMana.label(insight,F.personalMana.latest)=="洞察")
start("Warden");advance(1)
m.buffs[1299796]={spellId=1299796,duration=10,expirationTime=Clock+10}
m.buffs[23684]={spellId=23684,duration=15,expirationTime=Clock+15}
fire("UNIT_AURA","player");advance(16);m.buffs={};fire("UNIT_AURA","player")
finish("Warden",1);advance(1)
assert(not manaRow(1299796).low and not manaRow(23684).high)

-- CASE Visible mana talent receipts without a known amount never get a fabricated value
local m=manaSurface()
setup();start("Hydra")
local talents={1317007,1310908,1310925,1311077,408511,1323420,29442,29077}
for _,id in ipairs(talents) do advance(1);manaCast(id) end
advance(2);finish("Hydra",1);advance(1)
for _,id in ipairs(talents) do
    local s=manaRow(id)
    assert(s.count==1 and not s.net and not s.low and not s.high)
end

-- CASE A hidden bar shows what was used and when, and never a zero
setup();F.showDemo();F.personalMana.openReport("me")
local v=F.pages.mana.frame.mine
local c,d=v.veiled,v.sheet
assert(c.shown and not v.live and v.fight==F.current.personal)
assert(c.reason.text=="这一场蓝条被客户端隐藏" and c.caution.text=="部分触发可能不可见，横线不代表零")
local tiles={}
for i,b in ipairs(c.tiles) do if b.shown then tiles[i]=b.name.text..(b.about.shown and "≈" or " ")..b.count.text end end
assert(table.concat(tiles,"|")=="激活 1|药水 1|符文≈1|刹那洞见 3|蓝龙光环 1" and not c.more.shown)
assert(d.last.text=="理论回蓝 · 未计蓝量上限" and d.net.text=="")
for i=1,7 do
    local b=d.rows[i]
    assert(b.shown and not b.net.shown and b.last.text~="0" and b.count.text~="0" and not b.last.text:find("/",1,true),i)
end
-- The rune is known only from the bags. Its row says so.
assert(d.rows[3].about.shown and d.rows[3].aside.text=="背包里少了 1 个" and d.rows[3].tip:find("没有读到施法",1,true))
assert(d.rows[5].name.text=="强效智慧祝福" and d.rows[5].count.text=="—" and d.rows[5].time.text=="00:00 起 77 秒")

-- CASE A potion that fills the bar counts as matched and says that its figure is only the part that fitted
local m=manaSurface()
m.allowPower=true;m.power=4650
setup();start("Warden");advance(1)
manaCast(17531);m.power=5000;fire("UNIT_POWER_UPDATE","player","MANA")
advance(1);m.power=2000;fire("UNIT_POWER_UPDATE","player","MANA")
advance(130);manaCast(17531);m.power=4000;fire("UNIT_POWER_UPDATE","player","MANA")
advance(1);finish("Warden",1);advance(1)
local s=manaRow(17531)
assert(s.net==2350 and s.matched==2 and s.capped==1 and s.low==2700 and s.high==4500)
SlashCmdList.FOREVERLENS("mana")
local b=F.pages.mana.frame.mine.sheet.rows[1]
assert(b.note.shown and b.note.text=="触顶 1 次" and b.last.text=="2/2" and b.tip:find("只能读到补满的那一部分",1,true))

-- CASE Regeneration reported point by point does not fill the record, and a full one keeps what it has
local m=manaSurface()
m.allowPower=true
setup();start("Warden")
for i=1,6000 do
    advance(.05);m.power=m.power+1;fire("UNIT_POWER_FREQUENT","player","MANA")
    if i%2000==0 then m.power=1200;fire("UNIT_POWER_FREQUENT","player","MANA") end
end
advance(1);manaCast(17531);m.power=m.power+1800;fire("UNIT_POWER_UPDATE","player","MANA")
advance(1);finish("Warden",1);advance(1)
local p=F.personalMana.latest
assert(not p.gaps and not p.hidden and manaRow(17531).net==1800 and p.rise==7800 and p.other==6000)
-- A bar that jumps on every reading does fill it. The first potion stays, the time says where it ends.
m.power=1200;start("Warden");advance(1)
manaCast(17531);m.power=3000;fire("UNIT_POWER_UPDATE","player","MANA")
advance(1)
for i=1,4200 do
    advance(.05);m.power=m.power+(i%2==0 and 100 or -100);fire("UNIT_POWER_FREQUENT","player","MANA")
end
local stop=Clock
manaCast(27869);m.power=m.power+1000;fire("UNIT_POWER_UPDATE","player","MANA")
advance(1);finish("Warden",1);advance(1)
p=F.personalMana.latest
assert(not p.hidden and manaRow(17531).net==1800 and not manaRow(27869))
assert(#p.gaps==1 and p.gaps[1].why=="full" and p.gaps[1].at>200 and p.gaps[1].at<stop and p.level and not p.last)
SlashCmdList.FOREVERLENS("mana")
local v=F.pages.mana.frame
assert(v.aside.caption.text==F.time(p.gaps[1].at).." 之后没有再记录" and v.mine.live.figures[2].value.text=="—")

-- CASE A tick of regeneration beside a potion proves nothing, a second gain does and the row says why
local m=manaSurface()
m.allowPower=true
setup();start("Warden");advance(1)
manaCast(17531);m.power=3000;fire("UNIT_POWER_UPDATE","player","MANA")
advance(.1);m.power=3018;fire("UNIT_POWER_UPDATE","player","MANA")
advance(1);finish("Warden",1);advance(1)
assert(manaRow(17531).net==1800 and F.personalMana.latest.other==18)
local reasons={}
for _,mode in ipairs({"gain","cast","none"}) do
    m.power=1200;start("Warden");advance(1)
    if mode=="cast" then manaCast(133,"bolt") end
    manaCast(17531,"potion")
    if mode~="none" then m.power=m.power+1700;fire("UNIT_POWER_UPDATE","player","MANA") end
    if mode=="gain" then advance(.05);m.power=m.power+600;fire("UNIT_POWER_UPDATE","player","MANA") end
    advance(1);finish("Warden",1);advance(1)
    local s=manaRow(17531)
    assert(not s.net and s.matched==0 and #s.missed==1 and s.missed[1].why==mode,mode)
    SlashCmdList.FOREVERLENS("mana")
    local b=F.pages.mana.frame.mine.sheet.rows[1]
    assert(b.last.text=="0/1" and b.net.text=="—" and b.tip:find(b.note.text,1,true))
    reasons[#reasons+1]=b.note.text
end
assert(table.concat(reasons,"|")=="同时有其他回蓝|同时在施法|没有对得上的回升")

-- CASE A partial record says which gap it has and when, several stand in the tooltip
local m=manaSurface()
m.allowPower=true;m.items={[13444]=5,[13443]=5}
setup();F.db.foldAway=false;start("Warden");advance(10)
m.max=5200;fire("UNIT_MAXPOWER","player","MANA");m.max=5400;fire("UNIT_MAXPOWER","player","MANA")
advance(10);m.power=1300;fire("UNIT_POWER_UPDATE","player","MANA")
advance(1);finish("Warden",1);advance(1)
SlashCmdList.FOREVERLENS("mana")
local v=F.pages.mana.frame
-- Both changes were one moment.
assert(#F.personalMana.latest.gaps==1 and F.personalMana.latest.rise==100)
assert(v.aside.caption.text=="00:10 法力上限变化，前后 0.2 秒未计" and not v.aside.tip)
start("Warden");advance(10)
m.max=5000;fire("UNIT_MAXPOWER","player","MANA")
advance(20)
for _,id in ipairs({13444,13443}) do m.items[id]=4;m.cooldowns[id]=Clock end
fire("BAG_UPDATE_DELAYED")
advance(1);finish("Warden",1);advance(1)
assert(v.aside.caption.text=="记录不完整")
assert(v.aside.tip=="00:10 法力上限变化，前后 0.2 秒未计\n00:30 同时少了几种消耗品，未计入")
-- A whole record needs no such line.
start("Warden");advance(10);finish("Warden",1);advance(1)
assert(v.aside.caption.text=="" and not v.aside.tip)

-- CASE Mana that a resurrection gives back is no gain, and a pull can begin dead
local m=manaSurface()
m.allowPower=true
local dead=true
function UnitIsDeadOrGhost() return dead end
setup();m.power=0;start("Warden");advance(5)
dead=false;m.power=1000;fire("PLAYER_ALIVE")
advance(.2);m.power=2000;fire("UNIT_POWER_UPDATE","player","MANA")
advance(2);m.power=2100;fire("UNIT_POWER_UPDATE","player","MANA")
advance(3);dead=true;m.power=0;fire("PLAYER_DEAD");fire("UNIT_POWER_UPDATE","player","MANA")
advance(4);dead=false;fire("PLAYER_ALIVE")
-- The client reports the new level a moment after the player stands.
advance(.3);m.power=1500;fire("UNIT_POWER_UPDATE","player","MANA")
advance(2);m.power=1550;fire("UNIT_POWER_UPDATE","player","MANA")
advance(1);finish("Warden",0);advance(1)
local p=F.personalMana.latest
assert(p.rise==150 and p.other==150 and #p.deaths==1 and not p.fallen)
-- The curve pauses while the player is dead.
local pauses=0
for _,r in ipairs(p.level) do if not r.share then pauses=pauses+1 end end
assert(pauses==1 and p.level[1].at>=5 and p.low==.3)

-- CASE The Alchemist's Stone adds a fifth to potions as its text says, and nothing to runes
local m=manaSurface()
m.allowPower=true;m.gear={[13]=13503};m.max=9000
setup()
for _,rise in ipairs({1620,2700,2701}) do
    m.power=1200;start("Warden");advance(1)
    manaCast(17531);m.power=m.power+rise;fire("UNIT_POWER_UPDATE","player","MANA")
    advance(60);manaCast(27869);m.power=m.power+1500;fire("UNIT_POWER_UPDATE","player","MANA")
    advance(1);finish("Warden",1);advance(1)
    local s,rune=manaRow(17531),manaRow(27869)
    assert(s.low==1620 and s.high==2700 and s.net==(rise<=2700 and rise or nil),rise)
    assert(rune.low==900 and rune.high==1500 and rune.net==1500)
end

-- CASE An Innervate without a named target counts only while no readable aura says otherwise
local m=manaSurface()
setup()
local function pull(target,up,reads)
    m.buffs,m.allowBuffs={},reads
    start("Warden");advance(1)
    fire("UNIT_SPELLCAST_SENT","player",target,"i"..Clock,29166)
    manaCast(29166,"i"..Clock)
    if up then m.buffs[29166]={spellId=29166,duration=20,expirationTime=Clock+20} end
    advance(1);fire("UNIT_AURA","player");advance(up==nil and 40 or 5)
    finish("Warden",1);advance(1)
    return manaRow(29166)
end
-- Read and not there: it went to somebody else.
assert(not pull("",false,true) and not pull(nil,false,false))
-- Read and there: an ordinary buff.
local s=pull("",true,true)
assert(s.count==1 and not s.guess and not s.expected and s.low)
-- Nothing to read until it had run out: it stays a guess without a figure.
s=pull("",nil,false)
assert(s.count==1 and s.guess and s.expected and s.seconds==20 and not s.low)
SlashCmdList.FOREVERLENS("mana")
local v=F.pages.mana.frame.mine
local b=v.sheet.rows[1]
assert(b.about.shown and b.time.text=="00:01 起 ≈20 秒" and b.last.text=="—" and b.tip:find("也可能给了别人",1,true))
assert(v.veiled.tiles[1].about.shown)
-- A named self keeps its figure, a named other never appears.
s=pull("Caster",nil,false)
assert(s.count==1 and not s.guess and s.low)
assert(not pull("Other",nil,false))

-- CASE Sources that cannot be matched show a dash, never none of six
local m=manaSurface()
m.allowPower=true;m.allowBuffs=true;m.class="WARLOCK"
setup();start("Warden");advance(1)
for i=1,6 do manaCast(1454,"tap"..i);m.power=m.power+400;fire("UNIT_POWER_UPDATE","player","MANA");advance(2) end
manaCast(1317007,"litany")
m.buffs[408510]={spellId=408510,duration=600,expirationTime=Clock+600};fire("UNIT_AURA","player")
advance(3);finish("Warden",1);advance(1)
SlashCmdList.FOREVERLENS("mana")
local rows,seen=F.pages.mana.frame.mine.sheet.rows,{}
for _,b in ipairs(rows) do
    if b.shown then
        seen[b.name.text]=b.count.text
        assert(b.last.text=="—" and b.net.text=="—",b.name.text)
    end
end
assert(seen["生命分流"]=="6" and seen["圣光连祷"]=="1" and seen["水之护盾"]=="1")
assert(rows[1].tip:find("算在「未归因」里",1,true) and F.personalMana.latest.other==2400)

-- CASE A buff that was up all along has a time and no figure of the whole fight
local m=manaSurface()
m.allowPower=true;m.allowBuffs=true
setup()
m.buffs[25894]={spellId=25894,duration=3600,expirationTime=Clock+3000}
start("Warden");advance(2)
m.buffs[29166]={spellId=29166,duration=20,expirationTime=Clock+20};fire("UNIT_AURA","player")
advance(2);m.power=1700;fire("UNIT_POWER_UPDATE","player","MANA")
advance(18);m.buffs[29166]=nil;fire("UNIT_AURA","player")
advance(40);m.power=2100;fire("UNIT_POWER_UPDATE","player","MANA")
advance(1);finish("Warden",1);advance(1)
local blessing,innervate=manaRow(25894),manaRow(29166)
assert(blessing.steady and not blessing.during and not blessing.duringOther and blessing.seconds==63)
assert(not innervate.steady and innervate.during==500)
SlashCmdList.FOREVERLENS("mana")
local v=F.pages.mana.frame.mine
-- It would shade the whole strip, so only the other one does.
assert(v.live.strip.bands[1].name.text=="激活" and not v.live.strip.bands[2].bed.shown)
for _,b in ipairs(v.sheet.rows) do
    if b.shown and b.name.text=="强效智慧祝福" then assert(b.time.text=="00:00 起 63 秒" and not b.note.shown) end
end
-- "All along" means the time alive.
function UnitIsDeadOrGhost() return false end
start("Warden");advance(30);fire("PLAYER_DEAD");m.buffs={};advance(40);fire("PLAYER_ALIVE")
advance(1);m.buffs[25894]={spellId=25894,duration=3600,expirationTime=Clock+3600};fire("UNIT_AURA","player")
advance(29);finish("Warden",1);advance(1)
assert(manaRow(25894).steady and manaRow(25894).seconds==59)

-- CASE Every use keeps its time: the row shows what fits, the tooltip and the strip have all
local m=manaSurface()
setup();start("Warden")
for i=1,24 do advance(5);manaCast(450554,"proc"..i) end
advance(5);finish("Warden",1);advance(1)
local s=manaRow(450554)
assert(s.count==24 and #s.times==24 and s.times[24]==120)
SlashCmdList.FOREVERLENS("mana")
local v=F.pages.mana.frame.mine
local b,strip=v.sheet.rows[1],v.veiled.strip
assert(b.time.text:find("^00:05 · 00:10 · ") and b.time.text:find(" %+%d+$") and b.tip:find("02:00",1,true))
local shown=select(2,b.time.text:gsub("%d%d:%d%d",""))
assert(tonumber(b.time.text:match("%+(%d+)$"))+shown==24)
local ticks=0
for _,tick in ipairs(strip.ticks) do if tick.shown then ticks=ticks+1 end end
assert(ticks==24)

-- CASE The curve and the ticks reach the end of the fight, however many readings and uses there were
local m=manaSurface()
m.allowPower=true;m.max=9000;m.power=9000
setup();F.db.glance="off";start("Warden")
-- A cast every 1.4 seconds with a tick of regeneration right behind it, and a proc on each.
for i=1,120 do
    m.power=m.power-70;fire("UNIT_POWER_UPDATE","player","MANA");manaCast(450554,"proc"..i)
    advance(.1);m.power=m.power+20;fire("UNIT_POWER_UPDATE","player","MANA")
    advance(1.3)
end
session(1,"Warden",168,20);finish("Warden",1);advance(5)
F.personalMana.openReport("me")
local v=F.pages.mana.frame.mine
local strip=v.live.strip
assert(#v.fight.level<=#strip.runs and #v.fight.level>50)
local run,tick
for _,r in ipairs(strip.runs) do if r.top.shown then run=r.top end end
for _,t in ipairs(strip.ticks) do if t.shown then tick=t end end
assert(math.abs(run.x+run.w-788)<1 and tick.x>770 and strip.ticks[1].x<10)
assert(manaRow(450554).count==120 and v.sheet.rows[1].count.text=="120")

-- CASE A record with more breaks than the strip has runs still comes to an end
local m=manaSurface()
m.allowPower=true;m.max=9000;m.power=9000
function UnitIsDeadOrGhost() return false end
setup();F.db.glance="off";start("Warden")
for i=1,120 do
    fire("PLAYER_DEAD");advance(.4);fire("PLAYER_ALIVE");advance(.7)
    m.power=9000-i*20;fire("UNIT_POWER_UPDATE","player","MANA");advance(.4)
end
session(1,"Warden",180,20);finish("Warden",1)
-- An endless loop would freeze the client. Here it only fails the scenario.
debug.sethook(function() error("the curve is thinned forever") end,"",5e7)
advance(3)
debug.sethook()
assert(F.personalMana.latest and #F.personalMana.latest.deaths==120)
F.personalMana.openReport("me");assert(F.pages.mana.frame.mine.live.shown)

-- CASE An import that holds only buffs has no figure to add up
setup();SlashCmdList.FOREVERLENS("mana team")
local v=F.pages.mana.frame.team
v.input:SetText("FLM1,Boss,21:05:06,54,0,2;P,Heal,1487,1;B,29166,Innervate,20.0,1,0,3000,3750;P,Mage,1482,1;B,29166,Innervate,12.0,1,1,-,-;END")
click(v.load)
assert(v.sum.amount.text=="—" and v.sum.waste.text=="—" and v.detail.amount.text=="—")
assert(v.rows[2].cells[1].text=="—" and v.rows[2].bar.w<=1)
click(v.rows[2]);assert(v.detail.rows[1].title.shown and v.detail.rows[2].note.text=="≈12 秒" and v.detail.rows[2].tip:find("缺开始或结束",1,true))

-- CASE Uses that stand too close share an icon with their number and keep their own ticks
local m=manaSurface()
setup();F.db.foldAway=false;start("Warden");advance(10)
for i=1,3 do manaCast(20353,"judge"..i);advance(1) end
manaCast(17531);advance(100);finish("Warden",1);advance(1)
SlashCmdList.FOREVERLENS("mana")
local strip=F.pages.mana.frame.mine.veiled.strip
assert(strip.marks[1].count.text=="3" and strip.marks[1].plate.shown and strip.marks[2].count.text=="" and not strip.marks[3].shown)
assert(strip.marks[1].tip=="00:10  智慧审判\n00:11  智慧审判\n00:12  智慧审判")
assert(strip.marks[2].x-strip.marks[1].x>=18 and strip.ticks[4].shown and not strip.ticks[5].shown)
-- Different sources in the first seconds stand side by side from the edge, and in the last ones before it.
start("Warden");manaCast(17531);advance(1);manaCast(27869);advance(100)
manaCast(20353);advance(1);manaCast(450554);finish("Warden",1);advance(1)
assert(strip.marks[1].x==-8 and strip.marks[2].x==10 and strip.marks[4].x==780 and strip.marks[3].x==762)

-- CASE The strip of time keeps names apart and gives overlapping buffs one order for the pointer
setup();F.showDemo();F.personalMana.openReport("me")
local v=F.pages.mana.frame.mine
local fight,strip=v.fight,v.veiled.strip
fight.deaths={36}
fight.rows={{id=29166,count=1,seconds=20,spans={{from=30,length=20}}},{id=23684,count=1,seconds=15,spans={{from=33,length=15}}},
    {id=16191,count=1,seconds=12,spans={{from=80,length=12}}}}
F.draw()
-- The death took the room of the first two names. Neither runs into it.
local death,one,two,three=strip.deaths[1],strip.bands[1],strip.bands[2],strip.bands[3]
assert(death.label.text=="00:36 阵亡" and one.name.text=="" and two.name.text=="" and three.name.text=="法力之潮")
assert(one.icon.tex.shown and one.icon.x+12<=death.skull.x-6)
assert(one.spot.tip=="激活\n00:30–00:50" and two.spot.level>one.spot.level)
assert(two.spot.x>one.spot.x and two.spot.x<one.spot.x+one.spot.w)

-- CASE A scale label gives way when the curve runs through it
setup();F.db.glance="off"
manaPull("Warden");session(1,"Warden",178,20);finish("Warden",0);advance(3)
F.personalMana.openReport("me")
local v=F.pages.mana.frame.mine
local fifty,twenty=v.live.strip.levels[1],v.live.strip.levels[2]
assert(fifty.shown and fifty.x==4 and twenty.shown and twenty.x==4)
v.fight.level,v.fight.deaths={{at=0,share=.62},{at=60,share=.4}},{};F.draw()
assert(fifty.shown and fifty.x>700 and twenty.x==4)
v.fight.level={{at=0,share=.62}};F.draw()
assert(not fifty.shown and twenty.shown)

-- CASE Every item that gives mana has a word for its kind, the two herbs too
local kinds={[17531]="药水",[27869]="符文",[10058]="法力宝石",[15701]="草药",[18832]="草药",
    [15822]="药水",[24360]="药水",[21955]="草药"}
for id,kind in pairs(kinds) do
    local word,ours=F.personalMana.short({id=id})
    assert(word==kind and ours==true,tostring(id))
end
for _,open in ipairs({true,false}) do
    local m=manaSurface();m.allowPower=open
    if not F.db then setup() end
    for i,id in ipairs({15701,18832}) do
        start("Warden");advance(20);manaCast(id);advance(20)
        session((open and 0 or 10)+i,"Warden",40,20);finish("Warden",0);advance(3)
        F.personalMana.openReport("me")
        local v=F.pages.mana.frame.mine
        assert(v:IsVisible() and v.fight.rows[1].id==id)
        local row=v.fight.rows[1]
        if id==15701 then assert(row.low==394 and row.high==456)
        else assert(row.low==900 and row.high==1500) end
    end
end

-- CASE Periodic consumables record uses, never a lump sum or a second use for the aura
local m=manaSurface()
m.gear={[13]=13503}
m.allowBuffs=true
setup();start("Warden")
for _,id in ipairs({15822,24360,21955}) do
    advance(3);manaCast(id)
    m.buffs[id]={spellId=id,duration=10,expirationTime=Clock+10}
    fire("UNIT_AURA","player")
    advance(2);m.buffs={};fire("UNIT_AURA","player")
end
advance(5);finish("Warden",1);advance(1)
for _,id in ipairs({15822,24360,21955}) do
    local s=manaRow(id)
    assert(s.count==1 and not s.net and not s.low and not s.high)
end

-- CASE English words of the legend stay whole, and a source joins the others before its name is a stump
setup();F.db.glance="off"
manaPull("Warden");session(1,"Warden",178,20);finish("Warden",0);advance(3)
F.personalMana.openReport("me")
local v=F.pages.mana.frame.mine
local p,c=v.fight,v.live
local function legend()
    local parts={}
    for _,part in ipairs(c.parts) do
        local name=part.key.name
        local whole=name.w>=F.kit.measure(name.text,12)
        if part.key.shown then
            assert(whole or name.w>=40)
            parts[#parts+1]=name.text..(whole and " " or "… ")..part.key.value.text
        end
    end
    return table.concat(parts,"|")
end
-- The rune at 01:23 has the colour of its part. The fourth tick is the last proc before it.
local function tint(tex) return table.concat(tex.fill,",") end
assert(legend()=="Potion 2,160|Rune 1,050|Sudden Insight… 600|Unattributed 3,670")
assert(tint(c.strip.ticks[5])==tint(c.parts[2].bar) and tint(c.strip.ticks[4])==tint(c.parts[3].bar))
p.rise,p.other=p.rise*8,p.other*8
for _,s in ipairs(p.rows) do if s.net then s.net=s.net*8 end end
F.draw()
assert(legend()=="Potion 17,280|Other sources 13,200|Unattributed 29,360")
assert(tint(c.strip.ticks[5])==tint(c.parts[2].bar) and tint(c.strip.ticks[4])==tint(c.parts[2].bar))

-- CASE The mana page follows the header and says why a fight has no record
setup();F.db.glance="off"
local m=manaSurface()
start("Warden");advance(20);manaCast(17531);session(1,"Warden",20,20);finish("Warden",0);advance(5)
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(9);session(2,"Guard",9,20)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(5)
start("Hydra");advance(30);manaCast(27869);session(3,"Hydra",30,20);finish("Hydra",1);advance(5)
F.open("Overview");click(F.ui.report.mana)
local v,older=F.pages.mana.frame.mine,F.ui.report.older
assert(F.current.id==3 and v.fight.name=="Hydra" and v.sheet.shown and not v.none.shown)
click(older)
assert(#F.history==2 and not F.cache[2] and not older.enabled)
assert(F.current.id==1 and v.fight.name=="Warden" and v.sheet.rows[1].name.text=="特效法力药水" and v.veiled.shown)
-- After a reload the meter may still have the fight. The record is gone.
table.remove(F.personalMana.fights,2);F.draw()
assert(not v.fight and v.none.text:find("^没有这一场的回蓝记录。") and F.ui.report.mana.line.shown)
click(F.ui.report.newer)
assert(v.fight.name=="Hydra")

-- CASE Every way in opens the half the player chose last, until a new record or another wish
local m=manaSurface()
setup();F.db.foldAway=false;F.db.glance="off"
local cmd=SlashCmdList.FOREVERLENS
start("Warden");advance(20);manaCast(17531);session(1,"Warden",20,20);finish("Warden",0);advance(5)
F.open("Overview");click(F.ui.report.mana)
local v=F.pages.mana.frame
local function half() return v.team and v.team.shown and "team" or v.mine and v.mine.shown and "me" end
assert(half()=="me")
click(v.modes.items[2]);assert(half()=="team")
click(F.ui.report.tabs.Overview);click(F.ui.report.mana);assert(half()=="team")
cmd("mana");assert(half()=="team")
cmd("mana me");assert(half()=="me")
cmd("mana team");F.personalMana.openReport();assert(half()=="team")
start("Warden");advance(20);manaCast(17531);session(2,"Warden",20,20);finish("Warden",0);advance(5)
assert(half()=="me" and v.mine.fight==F.personalMana.latest)
-- A class without mana has only the import, unless it asks.
m.class="ROGUE";m.max=0
cmd("mana");assert(half()=="team")
cmd("mana me");assert(half()=="me")
cmd("mana");assert(half()=="team")

-- CASE A list longer than the page scrolls and starts at its top for the next fight
setup();F.db.foldAway=false;F.showDemo();F.personalMana.openReport("me")
local v=F.pages.mana.frame.mine
local rows={}
for i=1,14 do rows[i]={id=17531+i,count=1,times={i}} end
v.fight.rows=rows;F.draw()
assert(v.sheet.rows[8].shown and v.sheet.thumbs[8].bar.shown and not v.sheet.thumbs[6].bar.shown)
wheel(v.sheet,-1)
assert(v.skip==1 and v.sheet.rows[1].tip:find("#17533",1,true))
for _=1,30 do wheel(v.sheet,-1) end
assert(v.skip==6 and v.sheet.rows[8].tip:find("#17545",1,true))
-- More sources than tiles: the last mark counts the rest and names them.
local more=v.veiled.more
local tiles=0
for _,b in ipairs(v.veiled.tiles) do if b.shown then tiles=tiles+1 end end
assert(more.shown and more.caption.text=="+"..14-tiles and select(2,more.tip:gsub("\n",""))==13-tiles)
local m=manaSurface()
click(F.ui.state)
start("Warden");advance(20);manaCast(17531);session(1,"Warden",20,20);finish("Warden",0);advance(5)
F.personalMana.openReport("me")
assert(v.skip==0 and v.sheet.rows[1].name.text=="特效法力药水" and not more.shown)
start("Warden");advance(20);manaCast(17531);session(2,"Warden",20,20);finish("Warden",0);advance(5)
for _,fight in ipairs(F.personalMana.fights) do fight.rows=rows end
F.draw();wheel(v.sheet,-1);assert(v.skip==1)
click(F.ui.report.older);assert(v.fight==F.personalMana.fights[2] and v.skip==0)

-- CASE Without any source the page says so instead of leaving a bare table
local m=manaSurface()
setup();F.db.foldAway=false;start("Warden");advance(20);session(1,"Warden",20,20);finish("Warden",0);advance(5)
SlashCmdList.FOREVERLENS("mana")
local v=F.pages.mana.frame.mine
assert(#v.fight.rows==0 and v.sheet.empty.shown and v.sheet.empty.text=="没有看到回蓝来源" and not v.sheet.rows[1].shown)
-- The words of the card move to where the counts would be.
assert(v.veiled.caution.x==16 and v.veiled.caution.align=="LEFT")
start("Warden");advance(20);manaCast(17531);session(2,"Warden",20,20);finish("Warden",0);advance(5)
assert(not v.sheet.empty.shown and v.veiled.caution.x>400 and v.veiled.caution.align=="RIGHT")

-- CASE A refused import says what is wrong with it and keeps the last good one
setup();F.open("mana");SlashCmdList.FOREVERLENS("mana team")
local v=F.pages.mana.frame.team
local good="FLM1,Boss,21:05:06,54,0,1;P,Heal,1487,2;S,17531,Potion,1610,190,1;B,29166,Innervate,20.0,1,0,3000,3750;END"
local function try(text)
    v.input:SetText(text);click(v.load)
    assert(v.input.text=="" and v.prompt.shown)
    return v.error,v.prompt.text
end
assert(select(2,try("hello")):find("这不是回蓝数据",1,true) and v.guide.shown)
assert(not try("\n "..good.."\r\n") and v.imported and v.total==1610)
local kept=v.imported
for why,list in pairs({
    other={"FLM2"..good:sub(5),"https://example.org"},
    cut={good:sub(1,-5),good:sub(1,40),good..(" "):rep(3)..";EN"},
    text={good:gsub("Heal","He\255al"),good:gsub("Heal","\228\189"),good:gsub("Heal","\192\175"),good:gsub("Heal","\237\160\128"),
        good:gsub("Heal","A|cff00ff00B"),(good:gsub("Heal","He\nal"))},
    damaged={good:gsub("1610","16l0"),good:gsub("1610,190","1610"),good:gsub(",54,",",540000,"),good:gsub("20.0,1","60.0,1"),
        good:gsub("3000,3750","3750,3000"),(good:gsub("1487,2","1487,3"))},
}) do
    for i,text in ipairs(list) do
        if type(text)=="string" then assert(try(text)==why and v.imported==kept,why..i) end
    end
end
-- Characters of every length are fine.
assert(not try((good:gsub("Heal","Zoé治疗𠮷한"))) and v.imported.rows[1].name=="Zoé治疗𠮷한")
-- Typing again takes the message away, and leaving the page forgets it.
try("hello");v.input:SetText("x");assert(not v.error)
try("hello");F.open("settings");F.closeMenu();SlashCmdList.FOREVERLENS("mana me");SlashCmdList.FOREVERLENS("mana team")
assert(not v.error and v.prompt.text=="在此粘贴回蓝数据")
-- The button of an empty box leads into it.
click(v.load);assert(v.input.focused)

-- CASE A pasted report cannot be read in its box while names are hidden
setup();SlashCmdList.FOREVERLENS("mana team")
local v=F.pages.mana.frame.team
local text="FLM1,Boss,21:05:06,54,0,2;P,Heal,1487,1;S,17531,Potion,1610,190,1;P,Mage,1482,1;S,17531,Potion,1200,0,1;END"
v.input:SetText(text)
assert(v.input.alpha==1 and not v.prompt.shown)
F.db.hideNames=true;F.draw()
assert(v.input.alpha==0 and v.prompt.shown and v.prompt.text=="已粘贴，点「导入回蓝」")
v.input:SetText("");assert(v.input.alpha==1 and v.prompt.text=="在此粘贴回蓝数据")
v.input:SetText(text);assert(v.input.alpha==0)
click(v.load)
assert(v.imported and v.rows[1].name.text=="成员 1" and v.rows[2].name.text=="成员 2" and v.detail.name.text=="成员 1")
for _,o in ipairs(UIObjects) do
    if o.shown and o.kind=="text" and o.text then assert(not o.text:find("Heal",1,true) and not o.text:find("Mage",1,true)) end
    assert(not (o.tip and (o.tip:find("Heal",1,true) or o.tip:find("Mage",1,true))))
end
F.db.hideNames=nil;F.draw()
assert(v.rows[1].name.text=="Heal")

-- CASE The mana page takes no text in combat and shows the last record as it is
local m=manaSurface()
setup();F.db.foldAway=false;F.db.glance="off"
start("Warden");advance(20);manaCast(17531);session(1,"Warden",20,20);finish("Warden",0);advance(5)
F.open("mana")
local v=F.pages.mana.frame
start("Hydra")
assert(v.mine.shown and v.mine.fight.name=="Warden" and v.aside.caption.text=="")
SlashCmdList.FOREVERLENS("mana team")
local t=v.team
assert(t.later.shown and t.later.text=="脱战后可以导入" and not t.box.shown and not t.load.shown and not t.clear.shown)
t.input:SetText("FLM1");F.draw();assert(t.input.text=="")
advance(20);finish("Hydra",1);advance(5)
assert(v.mine.shown and v.mine.fight.name=="Hydra" and Violations==0)

-- CASE Redrawing the mana page creates nothing
setup();F.db.glance="off"
manaPull("Warden");session(1,"Warden",178,20);finish("Warden",0);advance(3)
F.personalMana.openReport("me")
local v=F.pages.mana.frame
local record=v.mine.fight
SlashCmdList.FOREVERLENS("mana team")
v.team.input:SetText("FLM1,Boss,21:05:06,54,0,1;P,Heal,1487,1;S,17531,Potion,1610,190,1;END");click(v.team.load)
click(v.modes.items[1])
record.hidden,record.level=true,nil;F.draw()
local made=#UIObjects
record.rows={}
for i=1,30 do record.rows[i]={id=17000+i,count=9,times={1,2,3,4,50,60,70,80,90},seconds=nil} end
record.rows[31]={id=29166,count=30,seconds=60,spans={}}
for i=1,30 do record.rows[31].spans[i]={from=i*5,length=2} end
record.deaths={10,20,30,40,50}
record.gaps={{why="max",at=3},{why="full",at=90}}
F.draw()
record.hidden,record.level,record.low,record.lowAt,record.under,record.last=nil,{},.1,50,3,.2
for i=1,170 do record.level[i]={at=i,share=i%10/10} end
F.draw()
for _=1,30 do wheel(v.mine.sheet,-1) end
click(v.modes.items[2]);click(v.team.detail.rows[1]);click(v.team.sum);click(v.modes.items[1])
assert(#UIObjects==made and Violations==0)

-- CASE English mana pages have no Chinese on them
local function clean(view)
    for _,o in ipairs(UIObjects) do
        for _,text in ipairs({o.text or "",o.tip or ""}) do
            assert(not text:find("[\228-\233][\128-\191][\128-\191]"),view..": "..text)
        end
    end
end
setup();F.db.glance="off"
manaPull("Warden");session(1,"Warden",178,20);finish("Warden",0);advance(3)
F.personalMana.openReport("me");clean("bar")
local v=F.pages.mana.frame
local record=v.mine.fight
assert(v.mine.live.sum.label.text=="Total rises" and v.mine.sheet.rows[1].note.text=="Adjusted ≈2,760")
record.gaps={{why="max",at=3},{why="full",at=90},{why="twin",at=40}}
record.rows={{id=29166,count=1,seconds=20,expected=true,guess=true,spans={{from=1,length=20}}},
    {id=17531,count=2,times={3,130},low=2700,high=4500,matched=0,missed={{at=3,why="gain"},{at=130,why="cast"}},inferred=2},
    {id=450554,count=0},{id=18371,slot=13,count=0,mp5=6}}
F.draw();clean("bar with gaps")
record.hidden,record.level=true,nil
F.draw();clean("no bar")
record.rows={};F.draw();clean("no source")
click(v.modes.items[2]);clean("import")
for _,text in ipairs({"hello","FLM1,Boss","FLM1,\1;END","FLM1,Boss;END"}) do
    v.team.input:SetText(text);click(v.team.load);assert(v.team.error);clean(text)
end
v.team.input:SetText("FLM1,Boss,21:05:06,54,0,1;P,Heal,1487,2;S,17531,Potion,1610,190,1;B,29166,Innervate,20.0,1,1,-,-;END")
click(v.team.load);assert(v.team.data);clean("imported")
F.db.hideNames=true;v.team.input:SetText("FLM1");clean("pasted")
F.current=nil;F.personalMana.latest=nil;click(v.modes.items[1]);clean("nothing yet")
