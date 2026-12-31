-- The client's own damage meter: its option, and the skills of every member of a boss fight.
-- CASE A damage meter that is off is switched on at login, said once, and the game's own window hears nothing of it
MeterOption,MeterWindow="0",false
Enum.DamageMeterVisibility={Always=0,InCombat=1,Hidden=2,InGroup=3}
HUD_EDIT_MODE_MENU,HUD_EDIT_MODE_DAMAGE_METER_LABEL="编辑模式","伤害统计"
HUD_EDIT_MODE_SETTING_DAMAGE_METER_VISIBILITY,HUD_EDIT_MODE_SETTING_DAMAGE_METER_VISIBILITY_HIDDEN="可见性","隐藏"
setup()
-- The settings of a character can arrive after the world. Until then the client's word counts for nothing.
assert(MeterOption=="0" and #Chats==0)
fire("CVAR_UPDATE","damageMeterEnabled","0")
fire("VARIABLES_LOADED");advance(2)
assert(MeterOption=="1" and not MeterWindow and CVarCallbackRegistry.hears and F.db.gameMeter and F.meterOn())
assert(#Chats==1 and Chats[1]:find("已开启游戏自带的伤害统计，战报的数字来自它。它的窗口下次登录后出现，不想看就在「编辑模式 > 伤害统计 > 可见性」里选「隐藏」。",1,true),Chats[1])
-- Another option is none of its business, and neither is a second look.
fire("CVAR_UPDATE","nameplateShowEnemies","0")
start("Eclipse");advance(30);finish("Eclipse",0);advance(12)
local said=0
for _,line in ipairs(Chats) do if line:find("游戏自带的伤害统计",1,true) then said=said+1 end end
assert(said==1 and MeterOption=="1" and ForeverLensAccount.meter)
F.open("report")
assert(F.sections.Start.frame.checks[1].value.text=="已开启" and not F.sections.Start.frame.checks[1].fix.shown)

-- CASE The next character gets the damage meter without another word, and a client without the place names none
MeterOption="0"
ForeverLensAccount={seen=true,meter=true}
setup();fire("VARIABLES_LOADED");advance(2)
assert(MeterOption=="1" and #Chats==0)
F.account.meter=nil
MeterOption="0"
F.setMeter(true)
assert(MeterOption=="1" and #Chats==1 and Chats[1]:find("已开启游戏自带的伤害统计，战报的数字来自它。$"))

-- CASE The damage meter is never switched on in a fight, but right after it
MeterOption="0"
Combat=true
setup();fire("VARIABLES_LOADED");advance(3)
assert(MeterOption=="0" and Violations==0)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(1)
assert(MeterOption=="1" and #Chats==1)

-- CASE Whoever switches the damage meter off in the game's options keeps it off, and the addon says so
MeterOption="0"
setup();fire("VARIABLES_LOADED");advance(2)
assert(MeterOption=="1" and F.db.gameMeter)
F.open("report")
local v=F.sections.Start.frame
start("Eclipse");advance(5)
meterOption("0")
assert(F.db.gameMeter==false and not MeterWindow)
finish("Eclipse",0);advance(30);fire("PLAYER_ENTERING_WORLD",false,false);advance(30)
assert(MeterOption=="0" and F.db.gameMeter==false)
F.current=nil;F.refresh(true);F.open("report")
assert(v.checks[1].value.text=="未开启" and v.checks[1].fix.caption.text=="开启" and v.checks[1].fix.enabled)
-- The next login finds the option off and the switch as well.
local saved,account=ForeverLensDB,ForeverLensAccount
assert(F.setup(saved,account).gameMeter==false)
-- One click brings it back, and the player can do the same in the game's options.
click(v.checks[1].fix)
assert(MeterOption=="1" and F.db.gameMeter and v.checks[1].value.text=="已开启" and not v.checks[1].fix.shown)
meterOption("0");assert(F.db.gameMeter==false)
meterOption("1");assert(F.db.gameMeter and MeterWindow)

-- CASE A no to the damage meter holds on the other characters of the account, also on one with settings of its own
MeterOption="0"
setup();fire("VARIABLES_LOADED");advance(2)
assert(MeterOption=="1" and #Chats==1)
meterOption("0");F.db.foldAway=false
fire("PLAYER_LOGOUT")
local account=ForeverLensAccount
assert(account.meter and account.settings.gameMeter==false)
-- The settings of 1.6.1 know neither of the two switches. Their own choices stay.
local other=F.setup({auto=true,notify=false,light=true,glance="wipe",pulls={}},account)
assert(other.gameMeter==false and other.foldAway==false and other.auto and other.notify==false and other.light and other.glance=="wipe")
-- What this character chooses from then on is its own, whatever another one said.
other.gameMeter=true
assert(F.setup(other,account).gameMeter)
-- An account on which nobody has said anything gets the meter on every character.
account.settings.gameMeter=nil
assert(F.setup({auto=true,pulls={}},account).gameMeter and F.setup({auto=true,pulls={}},{seen=true}).gameMeter)

-- CASE A second character with settings of its own logs in after the no, and the damage meter stays off without a word
ForeverLensAccount={seen=true,meter=true,settings={gameMeter=false,notify=true}}
ForeverLensDB={auto=true,notify=true,glance="boss",pulls={}}
MeterOption="0"
setup();fire("VARIABLES_LOADED");advance(30)
start("Eclipse");advance(30);finish("Eclipse",0);advance(12)
assert(MeterOption=="0" and F.db.gameMeter==false)
for _,line in ipairs(Chats) do assert(not line:find("伤害统计",1,true),line) end
F.current=nil;F.refresh(true);F.open("report")
local c=F.sections.Start.frame.checks[1]
assert(c.value.text=="未开启" and c.fix.caption.text=="开启")
click(c.fix)
assert(MeterOption=="1" and F.db.gameMeter)

-- CASE The switch in the settings only stops the addon, and a refused change says where the option is
MeterOption="0"
ForeverLensDB={gameMeter=false,pulls={}}
setup();fire("VARIABLES_LOADED");advance(30)
assert(MeterOption=="0" and #Chats==0)
F.open("settings")
local s=F.ui.settings.switches.gameMeter
assert(not s.on)
click(s)
assert(MeterOption=="1" and s.on)
click(s)
assert(MeterOption=="1" and not s.on)
MeterOption="0";MeterStuck=true
click(s)
assert(MeterOption=="0" and F.db.gameMeter and Chats[#Chats]:find("这项设置没能改动，请在「选项 > 高级选项 > 伤害统计」里勾选「启用伤害统计」。",1,true))
-- A client without the option has nothing to switch and shows its meter as it is.
MeterOption,MeterStuck=nil,false
local told=#Chats
F.setMeter(true);F.watchMeter()
F.current=nil;F.refresh(true);F.open("report")
assert(F.meterOn()==nil and #Chats==told and F.sections.Start.frame.checks[1].value.text=="已开启")

-- CASE A fight without numbers says that the meter was off, on its page and on the card
MeterOption="0"
ForeverLensDB={gameMeter=false,pulls={}}
setup();fire("VARIABLES_LOADED");advance(2)
start("月蚀女祭司");advance(60);finish("月蚀女祭司",0);advance(12)
local card=F.ui.glance
assert(card.shown and words(card.box.head)=="这一场没有统计" and card.box.advice.text=="打这一场时伤害统计没有开启")
click(card.open)
local v=F.sections.Start.frame
assert(started():find("(muted help)\n这一场没有统计\n打这一场时伤害统计没有开启\n> 刷新统计\n伤害统计: 未开启 > 开启\n",1,true),started())
-- Switched on now, that fight stays without numbers and the reason stays true.
click(v.checks[1].fix)
assert(MeterOption=="1" and v.note.text=="打这一场时伤害统计没有开启" and v.checks[1].value.text=="已开启")
-- A client that says no while the option is off: the option is the reason, and the button is for it.
MeterOption,Available="0",false
F.db.gameMeter=false
start("月蚀女祭司");advance(60);finish("月蚀女祭司",0);advance(12);F.open("report")
assert(started():find("(gold alert)\n读不到伤害统计\n游戏自带的伤害统计没有开启\n> \n伤害统计: 未开启 > 开启\n",1,true),started())

-- CASE The report page is not ready while the damage meter is off, also when the client calls the meter available
ForeverLensDB={gameMeter=false};MeterOption="0"
setup();F.open("report")
local v=F.sections.Start.frame
assert(not F.hint and started():find("(gold alert)\n伤害统计未开启\n战报的数字来自它。\n",1,true) and started():find("\n伤害统计: 未开启 > 开启\n",1,true),started())
click(v.checks[1].fix)
assert(MeterOption=="1" and started():find("(green check)\n已就绪\n",1,true),started())
assert(Violations==0)

-- CASE The first page and the list of fights say that the damage meter is off, and turn it on
MeterOption,Available="0",false
ForeverLensDB={gameMeter=false,pulls={}}
setup();fire("VARIABLES_LOADED");advance(2)
local cmd=SlashCmdList.FOREVERLENS
local off="游戏自带的伤害统计没有开启"
F.open("home")
local h=F.pages.home.frame.hero
assert(h.title.text=="读不到伤害统计" and h.note.text==off and h.main.caption.text=="开启" and h.main.enabled and h.more.caption.text=="看示例战报")
F.open("evening")
local v=F.pages.evening.frame
local e=v.blank
assert(e.title.text=="读不到伤害统计" and e.note.text==off and e.main.caption.text=="开启" and e.more.caption.text=="看示例战报")
cmd("status");assert(Chats[#Chats]:find(off,1,true))
-- A client that refuses keeps the button, and the chat says where the option is.
MeterStuck=true;click(e.main)
assert(MeterOption=="0" and e.main.caption.text=="开启" and Chats[#Chats]:find("里勾选「启用伤害统计」",1,true))
MeterStuck,Available=false,true;click(e.main)
assert(MeterOption=="1" and F.db.gameMeter and not F.hint and e.title.text=="还没有首领战记录" and e.main.caption.text=="看示例战报")
-- With fights in the list the reason stands below them, and the step beside it.
start("月蚀女祭司");advance(60);session(1,"月蚀女祭司",60,10);finish("月蚀女祭司",0);advance(12)
F.open("evening")
assert(v.count.text=="共 1 场" and v.demo.caption.text=="看示例战报")
meterOption("0");Available=false;F.refresh(true)
assert(v.count.text==off and v.demo.shown and v.demo.enabled and v.demo.caption.text=="开启" and v.demo.w==F.kit.measure("开启",12)+16)
-- The card of a fight without numbers does not say that the meter is off. There the step names it.
start("月蚀女祭司");advance(60);finish("月蚀女祭司",0);advance(12);F.open("home")
assert(h.title.text=="月蚀女祭司" and h.main.caption.text=="首领战记录" and h.more.caption.text=="开启伤害统计" and h.more.enabled)
-- The same when the client calls its meter available and only the option is off.
Available=true;F.refresh(true)
assert(not F.hint and h.more.caption.text=="开启伤害统计")
click(h.more)
assert(MeterOption=="1" and h.title.text=="月蚀女祭司" and h.more.caption.text=="刷新统计")
meterOption("0");Available=false;F.refresh(true);F.open("evening")
Available=true;click(v.demo)
assert(MeterOption=="1" and v.count.text=="共 2 场" and v.demo.caption.text=="看示例战报" and F.ui.view=="evening" and not F.demo)
-- With the option on, the client's own reason counts, and none is not the title once more.
Available=false;F.refresh(true)
assert(v.count.text=="Unavailable" and v.demo.caption.text=="看示例战报")
click(v.demo);assert(F.demo)
F.leaveDemo();F.db.pulls={};F.history={};F.current=nil
C_DamageMeter.IsDamageMeterAvailable=function() return false end
F.refresh(true)
F.open("home");assert(h.title.text=="读不到伤害统计" and h.note.text=="" and h.main.caption.text=="刷新统计")
F.open("evening");assert(e:IsVisible() and e.title.text=="读不到伤害统计" and e.note.text=="" and e.main.caption.text=="刷新统计")

-- CASE Everybody's skills are read right after a boss fight, a few members in a frame, and stay when the client forgets it
setup()
local source,after=C_DamageMeter.GetCombatSessionSourceFromID,C_Timer.After
local step,most,steps,order=0,0,0,{}
C_DamageMeter.GetCombatSessionSourceFromID=function(sid,k,g,c) step=step+1;order[#order+1]=k..g;return source(sid,k,g,c) end
C_Timer.After=function(delay,fn) after(delay,function()
    step=0;fn()
    -- The first read of a fight takes what the overview needs. The rest comes in portions.
    if delay==0 and step>0 then most,steps=math.max(most,step),steps+1 end
end) end
start("Eclipse");advance(180);session(1,"Eclipse",180,40);finish("Eclipse",0);advance(1.5)
assert(most==8 and steps>=20,most.." "..steps)
-- The player's own come first.
local own={}
for i,call in ipairs(order) do if call:match("^%dA2$") then own[#own+1]=i end end
assert(#own==7 and own[7]<=41+1+7)
local s=F.current
local done,all=F.breakdown(s)
assert(done==all and all==40*7)
Sessions,Data,Details={},{},{}
fire("DAMAGE_METER_RESET");advance(8)
s=F.current
local calls=ApiCalls
for _,key in ipairs(F.broken) do for _,row in ipairs(s.stats[key].rows) do assert(#F.details(s,key,row)==2,key) end end
F.open("DamageDone")
local d=F.sections.Ranking.frame.detail
click(F.sections.Ranking.frame.rows[7])
assert(words(d.who)=="Test7" and d.rows[1].name.text=="近战攻击" and d.rows[1].share.text=="60.0%" and d.rows[1].icon.tex.shown and d.rows[1].bar.shown)
assert(ApiCalls==calls)

-- CASE The next pull interrupts the reading of the skills, and it goes on after that fight
setup()
start("Eclipse");advance(60);session(1,"Eclipse",60,40);finish("Eclipse",0)
-- The client lists them late. The next pull comes before.
Lag=GetTime()+20;advance(3)
start("Eclipse");advance(30)
assert(F.breakdown(F.cache[1])==0 and Violations==0)
session(2,"Eclipse",30,40);finish("Eclipse",0);advance(12)
for id=1,2 do
    local done,all=F.breakdown(F.cache[id])
    assert(done==all and all==280,id)
end

-- CASE Skills that the client gives late are asked for again, and the open page takes them in by itself
setup()
start("Eclipse");advance(60);session(1,"Eclipse",60,10)
Lag=GetTime()+5
finish("Eclipse",0);advance(1)
F.open("DamageDone")
local d=F.sections.Ranking.frame.detail
assert(words(d.who)=="Test1" and not d.rows[1].shown and d.empty.text=="正在读取技能…" and not d.again.shown)
local calls=ApiCalls
F.draw();F.draw()
assert(ApiCalls==calls)
advance(12)
assert(d.rows[1].shown and d.rows[1].share.text=="60.0%" and d.empty.text=="" and not d.again.shown)
-- A later read that comes back empty takes nothing away.
Lag=GetTime()+60
fire("DAMAGE_METER_COMBAT_SESSION_UPDATED");advance(1);click(F.ui.report.reload);advance(5)
assert(d.rows[1].shown and d.rows[1].share.text=="60.0%")

-- CASE A client that never gives skills says so and offers one more try, without being asked for ever
setup()
start("Eclipse");advance(60);session(1,"Eclipse",60,10)
local held=Details[1]
Details[1]={}
finish("Eclipse",0);advance(60)
local calls=ApiCalls
advance(60)
assert(ApiCalls==calls)
F.open("DamageDone")
local d=F.sections.Ranking.frame.detail
assert(d.empty.text=="游戏没有给出技能" and d.again.shown and d.again.caption.text=="再读一次" and not d.figureHeads[1].shown and not d.figureHeads[2].shown)
Details[1]=held
click(d.again)
assert(d.rows[1].shown and d.rows[1].share.text=="60.0%" and not d.again.shown and d.empty.text=="" and d.figureHeads[1].shown and d.figureHeads[2].shown)
-- With the option off that is the reason, and the step.
Details[1]={}
click(F.ui.report.reload);advance(60)
F.db.gameMeter=false;MeterOption="0"
for _,row in ipairs(F.current.stats.DamageDone.rows) do row.entries,row.tries=nil,6 end
F.draw()
assert(d.empty.text=="游戏自带的伤害统计没有开启" and d.again.caption.text=="开启")
click(d.again)
assert(MeterOption=="1" and F.db.gameMeter)

-- CASE Members whose GUID the client keeps to itself are found through the group
setup()
start("Eclipse");advance(60);session(1,"Eclipse",60,8)
Data[1][0].combatSources[3].name="Test3-Farshore"
hideGUIDs(1)
formGroup({"Test1","Test2","Test3-Farshore","Test4","Test5","Test6","Test6-Farshore"},2)
finish("Eclipse",0);advance(12)
F.open("DamageDone")
local r=F.sections.Ranking.frame
local d=r.detail
for i,known in ipairs({true,true,true,true,true,false,false,false}) do
    click(r.rows[i])
    assert(d.rows[1].shown==known and d.empty.text==(known and "" or "游戏没有说明这是谁，读不到技能") and not d.again.shown,i)
end
assert(words(d.who)=="Test8" and Violations==0)

-- CASE The player's own line stays in the window of a long list until it is reached
setup()
start("Eclipse");advance(60);session(1,"Eclipse",60,40)
for _,metric in pairs(Data[1]) do for i,src in ipairs(metric.combatSources) do src.isLocalPlayer=i==30 end end
finish("Eclipse",0);advance(12)
F.open("DamageDone")
local r=F.sections.Ranking.frame
assert(r.rows[19].name.text=="Test19" and r.rows[20].name.text=="Test30" and r.rows[20].rank.text=="30" and r.rows[20].me.shown)
click(r.rows[20])
assert(words(r.detail.who)=="Test30 我" and r.rows[20].chosen.shown and F.ui.offset==0)
wheel(r,-1)
assert(r.rows[1].name.text=="Test4" and r.rows[20].name.text=="Test30")
for i=1,4 do wheel(r,-1) end
assert(F.ui.offset==15 and r.rows[15].name.text=="Test30" and r.rows[20].name.text=="Test35")
-- Whoever is asked for by name is never covered by it.
F.kit.jump("DamageDone",F.current.stats.DamageDone.rows[20])
assert(F.ui.offset==1 and r.rows[19].name.text=="Test20" and r.rows[19].chosen.shown and r.rows[20].name.text=="Test30")

-- CASE After a wipe the player finds his own fight on the first page and on the card, whatever his place
setup()
Zone,InstanceID="raid",2981
local boss=F.encounters[3341]
local function wiped(id,size,own,change)
    start(boss.name);advance(300);session(id,boss.name,300,size)
    local d=Data[id]
    d[9]={totalAmount=0,combatSources={}}
    for i,time in ipairs({41,52,54,55,96}) do
        d[9].combatSources[i]={name="Test"..(i==5 and own or i),sourceGUID="A"..(i==5 and own or i),classFilename="MAGE",deathTimeSeconds=time,totalAmount=0,deathRecapID=1000+i}
        Recaps[1000+i]={{event="SPELL_DAMAGE",timestamp=100,spellId=1294728,spellName="星辰坠落",amount=90,overkill=10,currentHP=90,sourceName=boss.name}}
    end
    for k,metric in pairs(d) do for _,src in ipairs(metric.combatSources) do src.isLocalPlayer=k~=10 and src.name=="Test"..own end end
    if change then change(d) end
    finish(boss.name,0);advance(12)
end
local function line(b) return b.label.text.." "..words(b.value)..(b.row and " >" or "") end
local function read(m)
    local list={}
    for _,set in ipairs(m.lines) do for _,b in ipairs(set) do if b:IsVisible() then list[#list+1]=line(b) end end end
    return table.concat(list,"\n")
end
for id,size in ipairs({20,40}) do
    wiped(id,size,14)
    local s,c=F.current,F.ui.glance
    local rate=K and "" or F.kit.pace(s.stats.DamageDone.rows[14].rate)
    local want="秒伤 第 14 名 "..rate.." >\n可躲避 星辰坠落 +1 "..F.fmt(s.stats.AvoidableDamageTaken.rows[14].amount).." >\n阵亡 星辰坠落 01:36 >\n打断 "..F.whole(s.stats.Interrupts.rows[14].amount).." >\n驱散 "..F.whole(s.stats.Dispels.rows[14].amount).." >"
    assert(c.shown and read(c.mine)==want,read(c.mine))
    F.open("Overview")
    local l=F.sections.Overview.frame.layouts.wipe
    assert(read(l.mine)==want and l.mine.head:IsVisible())
    -- The healers give way. Everything stays above the foot of the column, and the way to all of them stays.
    assert(l.healing.more.caption.text=="全部 "..size.." 人" and l.tallies[2].y+24<=l.cols.h and l.healing.head.y>=l.mine.lines[4][1].y+20)
    -- Every line leads to its page with the player selected.
    for i,to in ipairs({{l.mine.lines[1][1],"DamageDone"},{l.mine.lines[2][1],"DamageTaken"},{l.mine.lines[3][1],"Deaths"},{l.mine.lines[4][1],"Actions"},{l.mine.head,"DamageDone"}}) do
        F.open("Overview");click(to[1])
        assert(F.tab==to[2] and F.ui.focus.person==s.stats.DamageDone.rows[14].person,i)
        if to[2]=="DamageTaken" then assert(F.ui.variant.DamageTaken=="AvoidableDamageTaken") end
        if to[2]=="Deaths" then assert(words(F.sections.Deaths.frame.detail.who):find("^Test14 我 01:36")) end
    end
    F.ui.root:Hide()
    F.tab="Overview";c:Show();F.draw();click(c.mine.lines[2][1])
    assert(F.ui.root.shown and F.tab=="DamageTaken" and F.ui.variant.DamageTaken=="AvoidableDamageTaken" and words(F.sections.Ranking.frame.detail.who)=="Test14 我")
    F.ui.root:Hide()
end
-- A healer is measured by the healing. Whoever did nothing wrong reads zero, not a dash.
wiped(3,20,18,function(d)
    d[0].combatSources[18].totalAmount=10
    d[8].combatSources={d[8].combatSources[1]}
    table.remove(d[9].combatSources)
    d[5].combatSources={};d[5].totalAmount=0
end)
local text=read(F.ui.glance.mine)
assert(text:find("^秒疗 第 18 名 [%d.k]+ >\n可躲避 0\n阵亡 0\n打断 0 >\n驱散 [%d,]+ >$"),text)
-- Both counts are on one page. The line has one arrow, and either half leads there.
local m=F.ui.glance.mine
assert(not m.lines[4][1].arrow.shown and m.lines[4][2].arrow.shown)
click(m.lines[4][1])
assert(F.tab=="Actions" and F.ui.root.shown)
F.ui.root:Hide()
-- A party has a table with everybody in it.
F.ui.glance:Hide()
Zone,InstanceID="party",329
start("Baron");advance(100);session(4,"Baron",100,5);finish("Baron",0);advance(12)
assert(F.ui.glance.shown and not F.ui.glance.mine.head.shown and not F.ui.glance.mine.lines[1][1].shown and not F.ui.glance.rules[3].shown)
assert(Violations==0)

-- CASE The player's own lines give no sum to a single ability and no single death to somebody who fell twice
setup()
Zone,InstanceID="raid",2981
local boss=F.encounters[3341]
local names=C_Spell.GetSpellName
-- One mechanic of the game can have several spells under one name.
C_Spell.GetSpellName=function(id) return (id==1291107 or id==1291138) and "雪崩之浪" or id==1271351 and "月光印记" or names(id) end
-- "hits" is what the player took of the 7,000 that could have been avoided, "falls" when he died and to what.
local function wiped(id,hits,falls)
    start(boss.name);advance(300);session(id,boss.name,300,20)
    for _,metric in pairs(Data[id]) do for _,src in ipairs(metric.combatSources) do src.isLocalPlayer=src.name=="Test14" end end
    local spells={}
    for i,hit in ipairs(hits) do spells[i]={spellID=hit[1],totalAmount=hit[2]} end
    Details[id][8].A14={combatSpells=spells}
    local rows={{name="Test1",sourceGUID="A1",classFilename="MAGE",deathTimeSeconds=41,totalAmount=0,deathRecapID=id*100}}
    Recaps[id*100]={{event="SPELL_DAMAGE",timestamp=100,spellId=1294728,spellName="星辰坠落",amount=90,overkill=10,currentHP=90}}
    for i,fall in ipairs(falls) do
        rows[i+1]={name="Test14",sourceGUID="A14",classFilename=fall[4] or "MAGE",isLocalPlayer=true,deathTimeSeconds=fall[1],totalAmount=0,deathRecapID=id*100+i}
        Recaps[id*100+i]={{event="SPELL_DAMAGE",timestamp=100,spellId=fall[2],amount=90,overkill=fall[3],currentHP=fall[3]>0 and 80 or 200}}
    end
    Data[id][9]={totalAmount=0,combatSources=rows}
    finish(boss.name,0);advance(12)
end
-- The second and the third line, as they read on the card, on the page and on the card of the member.
local function read(line,want,tip)
    local c=F.ui.glance
    F.open("Overview")
    local page=F.sections.Overview.frame.layouts.wipe.mine
    F.open("DamageDone")
    K=F.kit
    K.jump("DamageDone",F.current.stats.DamageDone.rows[14])
    local member=F.sections.Ranking.frame.detail
    assert(words(member.who)=="Test14 我")
    for i,b in ipairs({c.mine.lines[line][1],page.lines[line][1],member.figures[line==2 and "AvoidableDamageTaken" or "Deaths"]}) do
        assert(b.label.text.." "..words(b.value)==want and b.tip==tip and b.row,i..": "..b.label.text.." "..words(b.value).." / "..tostring(b.tip))
        assert(b.label.w>=K.measure(b.label.text,12) and b.value.total<=b.room-b.label.w,i)
    end
    F.ui.root:Hide()
end
wiped(1,{{1294728,2600},{1271351,2400},{777,2000}},{{62,1271351,10},{250,1294728,10}})
read(2,"可躲避 星辰坠落 +2 7,000","星辰坠落  2,600\n月光印记  2,400\nSpell 777  2,000")
read(3,"阵亡 ×2 月光印记 01:02","01:02  ·  月光印记\n04:10  ·  星辰坠落")
-- Two spells of one mechanic are one, and then the sum is its own.
wiped(2,{{1291107,3000},{1291138,4000}},{{62,1271351,10}})
read(2,"可躲避 雪崩之浪 7,000")
read(3,"阵亡 月光印记 01:02")
-- What the game names no ability for is one of the others.
wiped(3,{{1294728,4200}},{{62,1271351,10},{170,1271351,10},{250,1294728,10}})
read(2,"可躲避 星辰坠落 +1 7,000","星辰坠落  4,200\n其他  2,800")
read(3,"阵亡 ×3 月光印记 01:02","01:02  ·  月光印记\n02:50  ·  月光印记\n04:10  ·  星辰坠落")
-- A record that may be a feigned death is not counted beside one that is certain.
wiped(4,{{1294728,7000}},{{62,1271351,10,"HUNTER"},{250,1294728,0,"HUNTER"}})
read(2,"可躲避 星辰坠落 7,000")
read(3,"阵亡 月光印记 01:02")

-- CASE One's own death stays in the window of a long list of deaths, framed only where it belongs to the first cluster
setup()
Zone,InstanceID="raid",2981
local boss=F.encounters[3341]
start(boss.name);advance(300);session(1,boss.name,300,40)
Data[1][9]={totalAmount=0,combatSources={}}
for i=1,30 do
    Data[1][9].combatSources[i]={name="Test"..i,sourceGUID="A"..i,classFilename="MAGE",deathTimeSeconds=i<=16 and 100+i*.4 or 160+i*4,totalAmount=0,deathRecapID=2000+i,isLocalPlayer=i==25}
    Recaps[2000+i]={{event="SPELL_DAMAGE",timestamp=100,spellId=1294728,spellName="星辰坠落",amount=90,overkill=10,currentHP=90,sourceName=boss.name}}
end
finish(boss.name,0);advance(12)
F.open("Deaths")
local v=F.sections.Deaths.frame
local r=v.roll
assert(r.rows[11].name.text=="Test11" and r.rows[12].name.text=="Test25" and r.rows[12].me.shown)
local frame=r.frame.bed[1]
assert(#F.current.review.group==16 and frame.shown and frame.y+frame.h>=r.rows[11].y+r.rows[11].h and frame.y+frame.h<=r.rows[12].y)
click(r.rows[12])
assert(words(v.detail.who):find("^Test25 我") and r.rows[12].chosen.shown and F.ui.offset==0)
for i=1,5 do wheel(v,-1) end
assert(F.ui.offset==15 and r.rows[10].name.text=="Test25" and r.rows[12].name.text=="Test27")

-- CASE /fl lab says what the client's damage meter does, also while its option is off
setup()
local function lab(order)
    for _,row in ipairs(F.lab.rows) do
        if row.order==order then local text,tone=row.fn();return (text or "—")..(tone and " "..tone or "") end
    end
end
formGroup({"Test1","Test2","Test3","Test4","Test5","Test6","Test7","Test8","Test9","Test10"},2)
assert(lab(200)=="damageMeterEnabled = 1 · 默认 0 green" and lab(210)=="true green" and lab(220)=="0" and lab(230)=="—" and lab(240)=="—" and lab(250)=="—")
start("Eclipse");advance(60);session(1,"Eclipse",60,10);finish("Eclipse",0);advance(12)
assert(lab(220)=="1 · 最新 #1 green" and lab(230)=="2 green" and lab(250)=="70 / 70 green")
-- The client hands over the list and keeps what is in it to itself.
local real=Details[1][0].A2
Details[1][0].A2={combatSpells={{spellID=SECRET,totalAmount=SECRET}}}
assert(lab(230)=="1 · 数值保密 gold")
Details[1][0].A2={combatSpells=SECRET}
assert(lab(230)=="保密 gold")
Details[1][0].A2=nil
assert(lab(230)=="0")
Details[1][0].A2=real
-- The player switches the option off. One fight leaves a segment, the next one none.
meterOption("0");advance(1)
assert(lab(200)=="damageMeterEnabled = 0 · 默认 0 gold" and F.db.gameMeter==false)
start("Eclipse");advance(60);session(2,"Eclipse",60,10);finish("Eclipse",0);advance(12)
assert(lab(240)=="1 场，其中 1 场有统计 green")
start("Eclipse");advance(60);finish("Eclipse",0);advance(12)
assert(lab(240)=="2 场，其中 1 场有统计 green")
-- With it on again nothing more is counted.
meterOption("1");advance(1)
start("Eclipse");advance(60);session(3,"Eclipse",60,10);finish("Eclipse",0);advance(12)
assert(lab(240)=="2 场，其中 1 场有统计 green" and Violations==0)
-- In a fight nobody is asked for anything. The page itself lists the rows and names no player.
F.leaveDemo();SlashCmdList.FOREVERLENS("lab")
start("Eclipse");F.draw()
assert(lab(230)=="战斗中" and Violations==0)
finish("Eclipse",0);advance(12)
for _,line in ipairs(F.ui.lab.live.rows) do assert(not (line.value.text or ""):find("Test")) end
MeterOption=nil
assert(lab(200)=="这个客户端没有 damageMeterEnabled red")
